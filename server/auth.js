'use strict';
// =============================================================
// Contas e sessões.
// - Desde a v0.40 (pedido do dono do jogo) a conta do jogo é a conta Google:
//   o banco guarda só o identificador dela (google_sub), nunca senha, e-mail
//   ou nome (o login em si fica em server/google.js). Cada conta tem um nome
//   de usuário interno, sorteado ("jogador_" + 6 letras), que a equipe usa nas
//   ferramentas e em ADMIN_USERS; para os jogadores vale o nome do personagem.
// - Sessão = token aleatório de 256 bits entregue ao aparelho; o banco
//   guarda apenas o SHA-256 do token (vazar o banco não vaza sessões).
// - Entrar sem Google (pelo nome de usuário) só existe nos testes e no modo
//   dev sem proxy: quem decide é server/index.js.
// =============================================================

const crypto = require('crypto');
const { nameKey } = require('./names');

const SESSION_DAYS = 30;

const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
// nome de usuário das contas Google: "jogador_" + 6 letras/números fáceis de ler (sem 0/o, 1/l/i)
const NAME_ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
function newUsername() {
  const b = crypto.randomBytes(6);
  let s = 'jogador_';
  for (let i = 0; i < 6; i++) s += NAME_ABC[b[i] % NAME_ABC.length];
  return s;
}
// a conta não tem senha: o campo (obrigatório no banco desde a primeira versão) leva uma marca que não é hash de nada
const NO_PASSWORD = 'google';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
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

function createAuth(db) {
  function newSession(accountId) {
    const token = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();
    db.insertSession(hashToken(token), accountId, now, now + SESSION_DAYS * 86400e3);
    return token;
  }
  // entra numa conta (conta suspensa não entra): { token, account, created }
  function enter(acc, created) {
    const ban = banMessage(db.accountFull(acc.id));
    if (ban) throw new HttpError(403, ban);
    db.touchLogin(acc.id, Date.now());
    return { token: newSession(acc.id), account: { id: acc.id, username: acc.username }, created: !!created };
  }

  return {
    // a conta da conta Google (criada na primeira vez que ela entra)
    google(sub) {
      const acc = db.accountByGoogle(sub);
      if (acc) return enter(acc, false);
      for (let i = 0; i < 8; i++) {
        const username = newUsername();
        if (db.accountByName(username)) continue;
        try { return enter({ id: db.insertGoogleAccount(username, NO_PASSWORD, Date.now(), sub), username }, true); }
        catch (e) {
          if (!String(e.message).includes('UNIQUE')) throw e;
          // a mesma conta Google entrou duas vezes ao mesmo tempo: fica a que chegou primeiro
          const again = db.accountByGoogle(sub);
          if (again) return enter(again, false);
        }
      }
      throw new HttpError(500, 'Não deu para criar a conta agora. Tente de novo.');
    },
    accountByGoogle: (sub) => db.accountByGoogle(sub) || null,

    // entrar sem Google, pelo nome de usuário (cria a conta se não existir): só nos testes e no modo dev
    dev(username) {
      if (typeof username !== 'string' || !USERNAME_RE.test(username)) throw new HttpError(400, 'Nome de usuário: 3 a 16 letras (sem acento), números ou _.');
      const acc = db.accountByName(username);
      if (acc) return enter(acc, false);
      let id;
      try { id = db.insertAccount(username, NO_PASSWORD, Date.now()); }
      catch (e) {
        if (String(e.message).includes('UNIQUE')) throw new HttpError(409, 'Esse nome de usuário já existe.');
        throw e;
      }
      return enter({ id, username }, true);
    },

    // apagar a conta pelo jogo (tudo: personagem, monstros, correio, amigos...): confirma digitando o nome
    // do personagem (sem diferenciar acento e maiúscula) ou, sem personagem, o nome de usuário
    deleteAccount(account, confirm, charName) {
      const typed = typeof confirm === 'string' && confirm.length <= 40 ? confirm.trim() : '';
      const ok = !!typed && (charName ? nameKey(typed) === nameKey(charName) : typed.toLowerCase() === String(account.username).toLowerCase());
      if (!ok) throw new HttpError(400, charName ? 'Para confirmar, digite o nome do personagem.' : 'Para confirmar, digite o nome de usuário.');
      db.deleteAccount(account.id);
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

module.exports = { createAuth, HttpError, banMessage, fmtDate, FOREVER, USERNAME_RE };
