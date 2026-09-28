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
      db.touchLogin(acc.id, Date.now());
      return { token: newSession(acc.id), account: { id: acc.id, username: acc.username } };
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

module.exports = { createAuth, HttpError, validateCredentials };
