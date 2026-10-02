'use strict';
// =============================================================
// Contas e sessões.
// - Senha guardada só como hash scrypt (com sal aleatório); a comparação
//   é em tempo constante.
// - Sessão = token aleatório de 256 bits entregue ao aparelho; o banco
//   guarda apenas o SHA-256 do token (vazar o banco não vaza sessões).
// =============================================================

const crypto = require('crypto');
const { promisify } = require('util');

const scrypt = promisify(crypto.scrypt);
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
const SESSION_DAYS = 30;

const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function validateCredentials(username, password) {
  if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
    throw new HttpError(400, 'Nome de usuário: 3 a 16 letras (sem acento), números ou _.');
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
    throw new HttpError(400, 'A senha precisa ter de 6 a 72 caracteres.');
  }
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password.normalize('NFC'), salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}

async function verifyPassword(password, stored) {
  const [alg, N, r, p, saltB64, keyB64] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(keyB64, 'base64');
  const key = await scrypt(password.normalize('NFC'), Buffer.from(saltB64, 'base64'), expected.length, { N: +N, r: +r, p: +p });
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
// banimento "para sempre" (ano 3000)
const FOREVER = 32503680000000;
const fmtDate = (t) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
// mensagem para conta suspensa (ou null se pode entrar)
function banMessage(acc, now = Date.now()) {
  if (!acc || !acc.banned_until || acc.banned_until <= now) return null;
  return (acc.banned_until >= FOREVER ? 'Esta conta foi banida.' : 'Esta conta está suspensa até ' + fmtDate(acc.banned_until) + '.') + (acc.ban_reason ? ' Motivo: ' + acc.ban_reason : '');
}
// código de recuperação: 16 letras/números fáceis de ler (sem 0/O, 1/I)
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newRecoveryCode() {
  const b = crypto.randomBytes(16);
  let out = '';
  for (let i = 0; i < 16; i++) out += CODE_ABC[b[i] % CODE_ABC.length] + (i % 4 === 3 && i < 15 ? '-' : '');
  return out;
}
const normCode = (c) => String(c).toUpperCase().replace(/[^A-Z0-9]/g, '');

function createAuth(db) {
  // hash de uma senha qualquer: login de usuário inexistente leva o mesmo tempo
  const dummyHash = hashPassword('senha-que-nao-existe');

  function newSession(accountId) {
    const token = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();
    db.insertSession(hashToken(token), accountId, now, now + SESSION_DAYS * 86400e3);
    return token;
  }

  return {
    async register(username, password) {
      validateCredentials(username, password);
      if (db.accountByName(username)) throw new HttpError(409, 'Esse nome de usuário já existe.');
      const hash = await hashPassword(password);
      let id;
      try { id = db.insertAccount(username, hash, Date.now()); }
      catch (e) {
        if (String(e.message).includes('UNIQUE')) throw new HttpError(409, 'Esse nome de usuário já existe.');
        throw e;
      }
      return { token: newSession(id), account: { id, username } };
    },

    async login(username, password) {
      if (typeof username !== 'string' || typeof password !== 'string' || username.length > 32 || password.length > 72) {
        throw new HttpError(400, 'Usuário ou senha inválidos.');
      }
      const acc = db.accountByName(username);
      const ok = await verifyPassword(password, acc ? acc.pass_hash : await dummyHash);
      if (!acc || !ok) throw new HttpError(401, 'Usuário ou senha incorretos.');
      const ban = banMessage(db.accountFull(acc.id));
      if (ban) throw new HttpError(403, ban);
      db.touchLogin(acc.id, Date.now());
      return { token: newSession(acc.id), account: { id: acc.id, username: acc.username } };
    },

    // ---------- segurança da conta ----------
    async changePassword(account, oldPass, newPass, token) {
      if (typeof oldPass !== 'string' || oldPass.length > 72) throw new HttpError(400, 'Senha atual inválida.');
      validateCredentials(account.username, newPass);
      const acc = db.accountByName(account.username);
      if (!acc || !(await verifyPassword(oldPass, acc.pass_hash))) throw new HttpError(401, 'A senha atual está incorreta.');
      db.setPassword(acc.id, await hashPassword(newPass));
      // as outras sessões (outros aparelhos) saem
      db.deleteOtherSessions(acc.id, hashToken(token));
    },
    // novo código de recuperação (mostrado uma vez só); o banco guarda só o hash
    async newRecovery(account, password) {
      if (typeof password !== 'string' || password.length > 72) throw new HttpError(400, 'Senha inválida.');
      const acc = db.accountByName(account.username);
      if (!acc || !(await verifyPassword(password, acc.pass_hash))) throw new HttpError(401, 'Senha incorreta.');
      const code = newRecoveryCode();
      db.setRecovery(acc.id, await hashPassword(normCode(code)));
      return code;
    },
    // esqueceu a senha: usuário + código de recuperação => senha nova (o código vale uma vez)
    async recover(username, code, newPass) {
      if (typeof username !== 'string' || username.length > 32 || typeof code !== 'string' || code.length > 40) throw new HttpError(400, 'Dados inválidos.');
      validateCredentials(username, newPass);
      const acc = db.accountByName(username);
      const stored = acc ? db.recoveryHash(acc.id) : null;
      const ok = await verifyPassword(normCode(code), stored || await dummyHash);
      if (!acc || !stored || !ok) throw new HttpError(401, 'Usuário ou código de recuperação incorretos.');
      db.setPassword(acc.id, await hashPassword(newPass));
      db.setRecovery(acc.id, null);
      db.deleteOtherSessions(acc.id, null);
      const ban = banMessage(db.accountFull(acc.id));
      if (ban) throw new HttpError(403, ban);
      return { token: newSession(acc.id), account: { id: acc.id, username: acc.username } };
    },
    // apagar a conta pela página da web (usuário e senha); devolve o id apagado
    async deleteByLogin(username, password) {
      if (typeof username !== 'string' || username.length > 40 || typeof password !== 'string' || password.length > 72) throw new HttpError(400, 'Dados inválidos.');
      const acc = db.accountByName(username.trim());
      const ok = await verifyPassword(password, acc ? acc.pass_hash : await dummyHash);
      if (!acc || !ok) throw new HttpError(401, 'Usuário ou senha incorretos.');
      db.deleteAccount(acc.id);
      return acc.id;
    },
    // apagar a conta (tudo: personagem, monstros, correio, amigos...)
    async deleteAccount(account, password) {
      if (typeof password !== 'string' || password.length > 72) throw new HttpError(400, 'Senha inválida.');
      const acc = db.accountByName(account.username);
      if (!acc || !(await verifyPassword(password, acc.pass_hash))) throw new HttpError(401, 'Senha incorreta.');
      db.deleteAccount(acc.id);
    },

    // conta dona do token (ou null se inválido/expirado)
    accountForToken(token) {
      if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
      const s = db.sessionByHash(hashToken(token));
      if (!s || s.expires < Date.now()) return null;
      return db.accountById(s.account_id) || null;
    },

    logout(token) { if (typeof token === 'string') db.deleteSession(hashToken(token)); },
    cleanup() { db.deleteExpiredSessions(Date.now()); },
  };
}

module.exports = { createAuth, HttpError, validateCredentials, banMessage, fmtDate, FOREVER, hashPassword };
