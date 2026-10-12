'use strict';
// =============================================================
// Conexão com o servidor. O Beast Arena é um jogo online: o aparelho
// não guarda progresso nem decide nada; toda ação vira um pedido ao
// servidor, que confere, decide e devolve o estado atualizado.
// Aqui fica só o token da sessão (localStorage).
// =============================================================

const TOKEN_KEY = 'beastArena.token';

class NetError extends Error {
  // kind: 'offline' (sem conexão) | 'auth' (sessão inválida) | 'server' (recusado/erro)
  // need: o que oferecer junto com o aviso ('link': vincular a conta Google, conta de convidado); data: a resposta
  constructor(kind, message, status, data) {
    super(message);
    this.kind = kind;
    this.status = status || 0;
    this.need = (data && data.need) || null;
    this.data = data || null;
  }
}

const Net = {
  token: null,

  init() {
    try { this.token = localStorage.getItem(TOKEN_KEY); } catch (e) { this.token = null; }
    // progresso local de versões antigas (sem servidor) não vale mais
    try { localStorage.removeItem('beastArena.save.v1'); } catch (e) { /* ignora */ }
  },
  setToken(t) {
    this.token = t || null;
    try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignora */ }
  },

  async call(method, path, body) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.token) headers.Authorization = 'Bearer ' + this.token;
    if (typeof GAME_VERSION !== 'undefined') headers['X-Game-Version'] = GAME_VERSION;   // o servidor recusa outra versão (v0.45)
    let r;
    try {
      r = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', credentials: 'omit' });
    } catch (e) {
      throw new NetError('offline', 'Sem conexão com o servidor. O Beast Arena precisa de internet para jogar.');
    }
    let json = null;
    try { json = await r.json(); } catch (e) { /* resposta sem JSON */ }
    // 401 = a sessão deste aparelho acabou (no login, é só o código que venceu; no vínculo, é a sessão mesmo)
    if (r.status === 401 && (!path.startsWith('api/auth/') || path.startsWith('api/auth/google/link'))) {
      this.setToken(null);
      throw new NetError('auth', (json && json.error) || 'Sessão expirada. Entre de novo.', 401);
    }
    // 426 = o jogo foi atualizado (v0.45): a tela inicial baixa a versão nova antes de deixar jogar
    if (r.status === 426) {
      if (typeof Updater !== 'undefined') Updater.outdated();
      throw new NetError('update', (json && json.error) || 'O jogo foi atualizado.', 426);
    }
    if (!r.ok) {
      if (!json && r.status >= 500) throw new NetError('offline', 'O servidor não respondeu. Tente de novo em instantes.', r.status);
      throw new NetError('server', (json && json.error) || 'Erro ' + r.status + ' no servidor.', r.status, json);
    }
    return json || {};
  },

  config() { return this.call('GET', 'api/config'); },
  showcase() { return this.call('GET', 'api/showcase'); },
  me() { return this.call('GET', 'api/me'); },
  // entrar com a conta Google (v0.40): a página vai para o servidor, que leva à página da Google; a volta
  // traz ?auth=<código de uso único>, trocado pela sessão em googleFinish (Game.boot)
  googleStart(mode) { location.href = 'api/auth/google/start' + (mode ? '?mode=' + encodeURIComponent(mode) : ''); },
  async googleFinish(code) { const r = await this.call('POST', 'api/auth/google/finish', { code }); this.setToken(r.token); return r; },
  // jogar como convidado (v0.40): conta nova, sem a conta Google, até vincular uma
  async guest() { const r = await this.call('POST', 'api/auth/guest', {}); this.setToken(r.token); return r; },
  // vincular a conta Google ao convidado: um bilhete de uso único (com a sessão) e a ida à Google com ele; a volta
  // traz ?auth=<código>&modo=vincular, entregue em linkFinish (com a sessão do convidado)
  async linkStart() {
    const r = await this.call('POST', 'api/auth/google/link-ticket', {});
    location.href = 'api/auth/google/start?mode=link&ticket=' + encodeURIComponent(r.ticket);
  },
  linkFinish(code) { return this.call('POST', 'api/auth/google/link', { code }); },
  // entrar sem Google, pelo nome de usuário: só no modo dev (o servidor de produção nem tem a rota)
  async devLogin(username) { const r = await this.call('POST', 'api/auth/dev', { username }); this.setToken(r.token); return r; },
  async logout() { try { await this.call('POST', 'api/auth/logout', {}); } catch (e) { /* sai mesmo sem resposta */ } this.setToken(null); },
  // comando do jogo: o servidor devolve { ok, ...resposta, state }
  cmd(name, args) { return this.call('POST', 'api/cmd', { cmd: name, args: args || {} }); },
};
