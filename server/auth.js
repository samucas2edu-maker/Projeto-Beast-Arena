'use strict';
// =============================================================
// Contas e sessões.
// - Desde a v0.40 (pedido do dono do jogo) a conta do jogo é a conta Google:
//   o banco guarda só o identificador dela (google_sub), nunca senha, e-mail
//   ou nome (o login em si fica em server/google.js). Cada conta tem um nome
//   de usuário interno, sorteado ("jogador_" + 6 letras), que a equipe usa nas
//   ferramentas e em ADMIN_USERS; para os jogadores vale o nome do personagem.
// - Conta de convidado (v0.40): dá para começar a jogar sem a conta Google.
//   O convidado só tem a sessão guardada no aparelho; vinculando uma conta
//   Google, a conta passa a ser dela (e volta em qualquer aparelho). Até
//   vincular: sem compras com dinheiro, sem conversar (chat, sussurro, grupo),
//   sem trocas e sem Mercado; e convidado sem jogar há 90 dias é apagado.
// - Sessão = token aleatório de 256 bits entregue ao aparelho; o banco
//   guarda apenas o SHA-256 do token (vazar o banco não vaza sessões). A
//   sessão se renova com o uso: 30 dias para quem tem conta Google e 120 para
//   o convidado (mais que os 90 dias: o convidado não tem outro jeito de entrar).
// - Entrar sem Google (pelo nome de usuário) só existe nos testes e no modo
//   dev sem proxy: quem decide é server/index.js.
// =============================================================

const crypto = require('crypto');
const { nameKey } = require('./names');

const DAY = 86400e3;
const SESSION_DAYS = 30;
const GUEST_SESSION_DAYS = 120;
const GUEST_DAYS = 90;            // convidado sem vínculo e sem jogar há tanto tempo é apagado
const SEEN_EVERY = 3600e3;        // o último acesso é gravado no máximo de hora em hora

const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
// nome de usuário das contas: "jogador_" + 6 letras/números fáceis de ler (sem 0/o, 1/l/i)
const NAME_ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
function newUsername() {
  const b = crypto.randomBytes(6);
  let s = 'jogador_';
  for (let i = 0; i < 6; i++) s += NAME_ABC[b[i] % NAME_ABC.length];
  return s;
}
// a conta não tem senha: o campo (obrigatório no banco desde a primeira versão) leva uma marca que não é hash de nada
const NO_PASSWORD = 'google';

// need: o que o aparelho deve oferecer junto com o aviso ('link': vincular a conta Google)
class HttpError extends Error {
  constructor(status, message, need) { super(message); this.status = status; if (need) this.need = need; }
}
// conta de convidado tentando o que só vale com a conta Google vinculada (comprar, conversar, negociar)
const linkNeeded = (what) => new HttpError(403, 'Vincule sua conta Google para ' + what + '.', 'link');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
// banimento "para sempre" (ano 3000)
const FOREVER = 32503680000000;
const fmtDate = (t) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
// mensagem para conta suspensa (ou null se pode entrar)
function banMessage(acc, now = Date.now()) {
  if (!acc || !acc.banned_until || acc.banned_until <= now) return null;
  return (acc.banned_until >= FOREVER ? 'Esta conta foi banida.' : 'Esta conta está suspensa até ' + fmtDate(acc.banned_until) + '.') + (acc.ban_reason ? ' Motivo: ' + acc.ban_reason : '');
}
// quanto dura (e até quanto se renova) a sessão da conta
const sessionMs = (acc) => (acc && acc.guest ? GUEST_SESSION_DAYS : SESSION_DAYS) * DAY;

function createAuth(db) {
  function newSession(acc) {
    const token = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();
    db.insertSession(hashToken(token), acc.id, now, now + sessionMs(acc));
    return token;
  }
  // entra numa conta (conta suspensa não entra): { token, account, created }
  function enter(acc, created) {
    const ban = banMessage(db.accountFull(acc.id));
    if (ban) throw new HttpError(403, ban);
    db.touchLogin(acc.id, Date.now());
    return { token: newSession(acc), account: { id: acc.id, username: acc.username, guest: !!acc.guest }, created: !!created };
  }
  // cria uma conta com um nome de usuário sorteado (insert recebe o nome e devolve o id)
  function createWith(insert) {
    for (let i = 0; i < 8; i++) {
      const username = newUsername();
      if (db.accountByName(username)) continue;
      try { return { id: insert(username), username }; }
      catch (e) { if (!String(e.message).includes('UNIQUE')) throw e; }
    }
    throw new HttpError(500, 'Não deu para criar a conta agora. Tente de novo.');
  }

  return {
    // a conta da conta Google (criada na primeira vez que ela entra)
    google(sub) {
      const acc = db.accountByGoogle(sub);
      if (acc) return enter(acc, false);
      try { return enter(createWith((username) => db.insertGoogleAccount(username, NO_PASSWORD, Date.now(), sub)), true); }
      catch (e) {
        // a mesma conta Google entrou duas vezes ao mesmo tempo: fica a que chegou primeiro
        const again = db.accountByGoogle(sub);
        if (again) return enter(again, false);
        throw e;
      }
    },
    accountByGoogle: (sub) => db.accountByGoogle(sub) || null,

    // conta de convidado: joga sem a conta Google (a sessão no aparelho é o único jeito de voltar a ela)
    guest() {
      return enter(Object.assign(createWith((username) => db.insertGuestAccount(username, NO_PASSWORD, Date.now())), { guest: true }), true);
    },

    // vincular a conta Google a um convidado: { linked: true } ou, se essa conta Google já tem outra conta
    // do jogo, { conflict: { id, username } } (nada muda: as contas não se juntam)
    link(account, sub) {
      const other = db.accountByGoogle(sub);
      if (other && other.id !== account.id) return { conflict: other };
      if (other) return { linked: true };
      try {
        if (!db.linkGoogle(account.id, sub)) throw new HttpError(409, 'Esta conta já está vinculada a uma conta Google.');
      } catch (e) {
        if (!String(e.message).includes('UNIQUE')) throw e;
        // outra conta vinculou a mesma conta Google ao mesmo tempo
        const again = db.accountByGoogle(sub);
        if (again && again.id !== account.id) return { conflict: again };
        throw e;
      }
      return { linked: true };
    },

    // entrar sem Google, pelo nome de usuário (cria a conta se não existir): só nos testes e no modo dev.
    // É conta completa (não é de convidado): faz o papel de uma conta Google nos testes
    dev(username) {
      if (typeof username !== 'string' || !USERNAME_RE.test(username)) throw new HttpError(400, 'Nome de usuário: 3 a 16 letras (sem acento), números ou _.');
      const acc = db.accountByName(username);
      if (acc) return enter(db.accountById(acc.id), false);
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

    // conta dona do token (ou null se inválido/expirado). A sessão se renova com o uso (de dia em dia) e o
    // último acesso é gravado (de hora em hora): é por ele que o convidado parado há 90 dias é apagado
    accountForToken(token) {
      if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
      const h = hashToken(token);
      const s = db.sessionByHash(h);
      const now = Date.now();
      if (!s || s.expires < now) return null;
      const acc = db.accountById(s.account_id);
      if (!acc) return null;
      // renova (no máximo uma vez por dia) e, se a conta deixou de ser convidada, encurta para o prazo dela
      const len = sessionMs(acc);
      if (s.expires - now < len - DAY || s.expires - now > len) db.extendSession(h, now + len);
      if (!acc.last_seen || now - acc.last_seen > SEEN_EVERY) { db.touchSeen(acc.id, now); acc.last_seen = now; }
      return acc;
    },

    logout(token) { if (typeof token === 'string') db.deleteSession(hashToken(token)); },
    cleanup() { db.deleteExpiredSessions(Date.now()); },
  };
}

module.exports = { createAuth, HttpError, linkNeeded, banMessage, fmtDate, FOREVER, USERNAME_RE, GUEST_DAYS, SESSION_DAYS, GUEST_SESSION_DAYS, DAY };
