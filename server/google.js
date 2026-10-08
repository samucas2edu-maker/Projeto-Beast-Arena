'use strict';
// =============================================================
// Entrar com a conta Google (v0.40, pedido do dono do jogo).
// Fluxo de autorização do OAuth 2.0 com PKCE, feito todo no servidor:
// nenhuma página do jogo carrega script da Google (a CSP continua só 'self').
// - Só o escopo "openid": a Google devolve o identificador da conta ("sub",
//   que nunca muda); nada de e-mail, nome ou foto.
// - start: sorteia state, nonce e o verificador do PKCE, guarda aqui (na
//   memória, por 10 minutos: o servidor é uma réplica só) e prende o pedido
//   ao navegador com um cookie HttpOnly; o aparelho vai para a página da Google.
// - callback: confere o state e o cookie, troca o código pelo id_token direto
//   com a Google (HTTPS, com o segredo do cliente) e confere emissor,
//   destinatário (aud), validade e nonce. A assinatura do id_token não é
//   conferida: ele veio direto da Google, por HTTPS e sem intermediário, caso
//   em que a própria Google diz que não precisa (documentação do OpenID
//   Connect, "Obtain user information from the ID token").
// - O resultado volta para a página num código de uso único e curto (nunca a
//   sessão na URL); a página troca o código pela sessão num POST.
// - Vincular (convidado, v0.40): a ida à Google é uma navegação, sem o
//   cabeçalho da sessão; então o aparelho pede antes um bilhete de uso único
//   (2 minutos, preso à conta) e o leva no endereço. O código da volta fica
//   preso à mesma conta e só vale para ela, com a sessão dela.
// =============================================================

const crypto = require('crypto');

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const COOKIE = 'ba_google';
const COOKIE_PATH = '/api/auth/google';
const FLOW_MS = 10 * 60e3;                                 // tempo para escolher a conta na página da Google
const CODE_MS = { login: 2 * 60e3, delete: 10 * 60e3, link: 2 * 60e3 };    // código de uso único (excluir: dá tempo de ler e confirmar)
const TICKET_MS = 2 * 60e3;                                // bilhete para começar o vínculo (convidado)
const MAX_PENDING = 5000;                                  // pedidos guardados de uma vez (o limite por IP vem antes)
// para onde cada tipo de pedido volta (o vínculo volta para o jogo, com modo=vincular)
const PAGES = { login: '/', delete: '/excluir-conta.html', link: '/' };
const SUB_RE = /^[0-9A-Za-z_-]{1,255}$/;

const rnd = (n) => crypto.randomBytes(n).toString('base64url');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();

// valor de um cookie do cabeçalho
function cookieOf(header, name) {
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

// o conteúdo (claims) do id_token, sem conferir a assinatura (veja acima)
function decodeJwt(t) {
  if (typeof t !== 'string' || t.length > 8192) return null;
  const parts = t.split('.');
  if (parts.length !== 3) return null;
  try {
    const c = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return c && typeof c === 'object' && !Array.isArray(c) ? c : null;
  } catch (e) { return null; }
}

// o que está errado no id_token (null = tudo certo)
function claimsProblem(c, { clientId, nonce, now }) {
  if (!c) return 'token ilegível';
  if (!ISSUERS.includes(c.iss)) return 'emissor';
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!aud.includes(clientId) || (aud.length > 1 && c.azp !== clientId)) return 'destinatário';
  if (typeof c.exp !== 'number' || c.exp * 1000 < now - 60e3) return 'vencido';
  if (typeof c.iat === 'number' && c.iat * 1000 > now + 5 * 60e3) return 'emitido no futuro';
  if (typeof c.nonce !== 'string' || c.nonce !== nonce) return 'nonce';
  if (typeof c.sub !== 'string' || !SUB_RE.test(c.sub)) return 'identificador';
  return null;
}

// opts: { clientId, clientSecret } (GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET) e, só nos testes,
// authUrl/tokenUrl (uma Google de mentira) e ticketMs (bilhete do vínculo que vence logo)
function createGoogleAuth(opts = {}) {
  const clientId = opts.clientId || null, clientSecret = opts.clientSecret || null;
  const authUrl = opts.authUrl || AUTH_URL, tokenUrl = opts.tokenUrl || TOKEN_URL;
  const ticketMs = opts.ticketMs || TICKET_MS;
  const flows = new Map();   // state -> { bind (hash do cookie), nonce, verifier, mode, redirect, accountId, expires }
  const codes = new Map();   // hash do código de uso único -> { sub, mode, accountId, expires }
  const tickets = new Map(); // hash do bilhete do vínculo -> { accountId, expires }
  const prune = (map, now) => {
    for (const [k, v] of map) if (v.expires < now) map.delete(k);
    while (map.size >= MAX_PENDING) map.delete(map.keys().next().value);   // os mais antigos primeiro
  };
  const cookie = (value, maxAge, secure) => COOKIE + '=' + value + '; Path=' + COOKIE_PATH + '; Max-Age=' + maxAge + '; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : '');
  // a página da volta; o vínculo volta para o jogo marcado (modo=vincular), para a página saber o que fazer
  const back = (mode, params) => (PAGES[mode] || PAGES.login) + '?' + new URLSearchParams(Object.assign({}, params, mode === 'link' ? { modo: 'vincular' } : null)).toString();
  // guarda um código de uso único: devolve o código (só o hash fica aqui)
  const keep = (entry, now) => {
    prune(codes, now);
    const one = rnd(32);
    codes.set(sha(one).toString('hex'), Object.assign({ expires: now + CODE_MS[entry.mode] }, entry));
    return one;
  };

  return {
    on: !!(clientId && clientSecret),
    PAGES,
    back,

    // bilhete de uso único para começar o vínculo da conta (convidado): o aparelho leva no endereço
    ticket(accountId) {
      const now = Date.now();
      prune(tickets, now);
      const t = rnd(32);
      tickets.set(sha(t).toString('hex'), { accountId, expires: now + ticketMs });
      return t;
    },
    // a conta do bilhete (e o gasta); null se inventado, vencido ou já usado
    useTicket(t) {
      if (typeof t !== 'string' || t.length < 20 || t.length > 100) return null;
      const k = sha(t).toString('hex');
      const e = tickets.get(k);
      if (!e) return null;
      tickets.delete(k);
      return e.expires >= Date.now() ? e.accountId : null;
    },

    // começa o login (mode 'login', 'delete' ou 'link', este com a conta do bilhete): { location (a página da
    // Google), cookie }
    start(mode, redirect, secure, accountId) {
      const now = Date.now();
      prune(flows, now);
      const state = rnd(24), bind = rnd(32), nonce = rnd(24), verifier = rnd(48);
      flows.set(state, { bind: sha(bind), nonce, verifier, mode: PAGES[mode] ? mode : 'login', redirect, accountId: accountId || null, expires: now + FLOW_MS });
      const q = new URLSearchParams({
        client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: 'openid', state, nonce,
        code_challenge: sha(verifier).toString('base64url'), code_challenge_method: 'S256', prompt: 'select_account',
      });
      return { location: authUrl + '?' + q.toString(), cookie: cookie(bind, FLOW_MS / 1000, secure) };
    },

    // a Google mandou o navegador de volta: { location (a página do jogo com ?auth=<código> ou
    // ?auth_erro=<motivo>), cookie (apaga o do pedido) }
    async callback(params, cookieHeader, secure) {
      const now = Date.now();
      const clear = cookie('', 0, secure);
      const state = params.get('state');
      const flow = state ? flows.get(state) : null;
      if (flow) flows.delete(state);   // cada pedido vale uma vez
      const fail = (mode, why) => ({ location: back(mode, { auth_erro: why }), cookie: clear });
      if (!flow || flow.expires < now) return fail('login', 'sessao');
      const bind = cookieOf(cookieHeader, COOKIE);
      if (!bind || !crypto.timingSafeEqual(sha(bind), flow.bind)) return fail(flow.mode, 'sessao');
      if (params.get('error')) return fail(flow.mode, params.get('error') === 'access_denied' ? 'cancelado' : 'google');
      const code = params.get('code');
      if (!code || code.length > 2048) return fail(flow.mode, 'google');
      let claims = null;
      try {
        const r = await fetch(tokenUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: flow.redirect, grant_type: 'authorization_code', code_verifier: flow.verifier }).toString(),
          signal: AbortSignal.timeout(10e3),
        });
        const j = await r.json().catch(() => null);
        if (!r.ok || !j) {
          console.warn('[google] a Google recusou a troca do código (' + r.status + (j && typeof j.error === 'string' ? ': ' + j.error.slice(0, 60) : '') + ')');
          return fail(flow.mode, 'google');
        }
        claims = decodeJwt(j.id_token);
      } catch (e) {
        console.warn('[google] sem resposta da Google: ' + e.message);
        return fail(flow.mode, 'google');
      }
      const problem = claimsProblem(claims, { clientId, nonce: flow.nonce, now: Date.now() });
      if (problem) {
        console.warn('[google] id_token recusado: ' + problem);
        return fail(flow.mode, 'google');
      }
      const one = keep({ sub: claims.sub, mode: flow.mode, accountId: flow.accountId }, now);
      return { location: back(flow.mode, { auth: one }), cookie: clear };
    },

    // a conta Google do código de uso único (null se inválido, vencido ou de outro tipo de pedido).
    // peek: só olha, sem gastar o código (a exclusão pela web mostra a conta antes de confirmar)
    take(code, mode, peek) {
      if (typeof code !== 'string' || code.length < 20 || code.length > 100) return null;
      const k = sha(code).toString('hex');
      const e = codes.get(k);
      if (!e || e.mode !== mode || e.expires < Date.now()) return null;
      if (!peek) codes.delete(k);
      return e.sub;
    },
    // o código do vínculo: a conta Google, só para a conta que pediu o vínculo (de outra conta, o código nem
    // é gasto: quem pediu ainda consegue usar)
    takeLink(code, accountId) {
      if (typeof code !== 'string' || code.length < 20 || code.length > 100) return null;
      const k = sha(code).toString('hex');
      const e = codes.get(k);
      if (!e || e.mode !== 'link' || e.expires < Date.now() || e.accountId !== accountId) return null;
      codes.delete(k);
      return e.sub;
    },
    // um código de entrar para uma conta Google que acabou de provar ser de quem pediu (o vínculo com uma conta
    // Google que já tem conta no jogo: o aparelho pode trocar para ela)
    issue(sub) { return keep({ sub, mode: 'login', accountId: null }, Date.now()); },
  };
}

module.exports = { createGoogleAuth, decodeJwt, claimsProblem, cookieOf, COOKIE, COOKIE_PATH };
