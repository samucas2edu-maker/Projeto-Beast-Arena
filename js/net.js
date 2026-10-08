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
  constructor(kind, message, status) { super(message); this.kind = kind; this.status = status || 0; }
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
    let r;
    try {
      r = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store', credentials: 'omit' });
    } catch (e) {
      throw new NetError('offline', 'Sem conexão com o servidor. O Beast Arena precisa de internet para jogar.');
    }
    let json = null;
    try { json = await r.json(); } catch (e) { /* resposta sem JSON */ }
    if (r.status === 401 && !path.startsWith('api/auth/')) {
      this.setToken(null);
      throw new NetError('auth', (json && json.error) || 'Sessão expirada. Entre de novo.', 401);
    }
    if (!r.ok) {
      if (!json && r.status >= 500) throw new NetError('offline', 'O servidor não respondeu. Tente de novo em instantes.', r.status);
      throw new NetError('server', (json && json.error) || 'Erro ' + r.status + ' no servidor.', r.status);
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
  // entrar sem Google, pelo nome de usuário: só no modo dev (o servidor de produção nem tem a rota)
  async devLogin(username) { const r = await this.call('POST', 'api/auth/dev', { username }); this.setToken(r.token); return r; },
  async logout() { try { await this.call('POST', 'api/auth/logout', {}); } catch (e) { /* sai mesmo sem resposta */ } this.setToken(null); },
  // comando do jogo: o servidor devolve { ok, ...resposta, state }
  cmd(name, args) { return this.call('POST', 'api/cmd', { cmd: name, args: args || {} }); },
};
