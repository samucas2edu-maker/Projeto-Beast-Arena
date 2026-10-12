// =============================================================
// Apoio aos testes do servidor: sobe um servidor com banco em memória
// e uma CÓPIA do conteúdo do mundo, e imita aparelhos (HTTP + WebSocket).
// Usado por tools/test-sistemas.js.
// =============================================================
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const vm = require('vm');
const http = require('http');
const crypto = require('crypto');
const { createServer } = require('../server/index.js');

const ROOT = path.join(__dirname, '..');
const VERSION = require('../package.json').version;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LOOK = { skin: 1, hair: 0, hairColor: 0, hat: 1, hatColor: 0, outfit: 0, color: 0, color2: 0, eyes: 0 };

// placar dos testes
function scoreboard() {
  const sb = { pass: 0, fail: 0 };
  sb.check = (name, cond, info) => {
    if (cond) { sb.pass++; console.log('  ok   ' + name); }
    else { sb.fail++; console.log('  FALHA ' + name + (info ? '  -> ' + info : '')); }
    return !!cond;
  };
  sb.section = (t) => console.log('\n' + t);
  return sb;
}

// "aparelho": o código compartilhado carregado à parte, como o navegador faria
function clientCode() {
  const ctx = vm.createContext({ console });
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const shared = ['js/util.js', 'js/data/elements.js', 'js/data/traits.js', 'js/data/abilities.js', 'js/data/families.js', 'js/data/racial.js', 'js/data/biomes.js', 'js/data/items.js', 'js/data/abtext.js', 'js/data/bosses.js', 'js/data/world.js', 'js/monster.js', 'js/battle.js'];
  for (const f of shared) {
    if (!html.includes(f)) throw new Error('index.html não carrega ' + f);
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  const C = vm.runInContext('({ Battle, runToEnd, battleChecksum, SIM_DT, ECONOMY, WORLD_SPEED, pathTimes })', ctx);
  // reproduz uma luta como o aparelho: com visual e alguns quadros extras depois do fim
  C.replay = (setup, refights, pick) => {
    const b = new C.Battle(JSON.parse(JSON.stringify(setup)));
    C.runToEnd(b);
    for (let k = 0; k < 80; k++) b.update(C.SIM_DT);
    for (let i = 0; i < (refights || 0); i++) {
      b.refight(C.ECONOMY.refightHpFrac, setup.mode === 'pack' ? pick || 0 : undefined);
      C.runToEnd(b);
      for (let k = 0; k < 150; k++) b.update(C.SIM_DT);
    }
    return b;
  };
  return C;
}

// "Google" de mentira para o login (v0.40): a página de autorização é só o endereço (o teste lê os
// parâmetros e faz o papel da pessoa escolhendo a conta, F.approve) e /token troca o código por um
// id_token montado aqui, conferindo o segredo do cliente, o endereço de volta e o PKCE como a Google
async function fakeGoogle() {
  const F = { issued: new Map(), tokenCalls: 0, fail: 0, base: null, server: null, clientId: 'cliente-teste.apps.googleusercontent.com', secret: 'segredo-do-cliente-de-teste' };
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  F.server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const send = (st, obj) => { res.writeHead(st, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
      if (req.method !== 'POST' || req.url !== '/token') return send(404, { error: 'not_found' });
      F.tokenCalls++;
      if (F.fail) return send(F.fail, { error: 'backend_error' });
      const p = new URLSearchParams(body);
      const it = F.issued.get(p.get('code'));
      F.issued.delete(p.get('code'));
      const pkce = crypto.createHash('sha256').update(p.get('code_verifier') || '').digest('base64url');
      if (!it || p.get('client_id') !== F.clientId || p.get('client_secret') !== F.secret || p.get('grant_type') !== 'authorization_code'
        || p.get('redirect_uri') !== it.redirect || pkce !== it.challenge) return send(400, { error: 'invalid_grant' });
      const now = Math.floor(Date.now() / 1000);
      const claims = Object.assign({ iss: 'https://accounts.google.com', azp: F.clientId, aud: F.clientId, sub: it.sub, iat: now, exp: now + 3600, nonce: it.nonce }, it.claims || {});
      send(200, { access_token: 'tok-google', expires_in: 3599, scope: 'openid', token_type: 'Bearer', id_token: b64({ alg: 'RS256', kid: 'teste', typ: 'JWT' }) + '.' + b64(claims) + '.assinatura' });
    });
  });
  await new Promise((r) => F.server.listen(0, '127.0.0.1', r));
  F.base = 'http://127.0.0.1:' + F.server.address().port;
  // opções do servidor do jogo para usar esta Google
  F.opts = { googleClientId: F.clientId, googleClientSecret: F.secret, googleAuthUrl: F.base + '/auth', googleTokenUrl: F.base + '/token' };
  // a pessoa escolheu a conta (sub) na página da Google: o código que a Google mandaria na volta
  // (auth: o endereço da página que o jogo mandou abrir; claims: o que mudar no id_token)
  F.approve = (auth, sub, claims) => {
    const u = new URL(auth);
    const code = 'cod-' + crypto.randomBytes(12).toString('hex');
    F.issued.set(code, { sub, claims, nonce: u.searchParams.get('nonce'), challenge: u.searchParams.get('code_challenge'), redirect: u.searchParams.get('redirect_uri') });
    return code;
  };
  F.close = () => F.server.close();
  return F;
}

// o login com o Google inteiro, como o navegador faz (sem seguir os redirecionamentos): start ->
// página da Google (F.approve, ou o erro o.error) -> callback. o: { sub, mode, ticket (vínculo do convidado),
// claims, error, state, cookie }. Devolve para onde o jogo mandou o aparelho de volta: page, code (?auth=),
// err (?auth_erro=) e mode (?modo=, "vincular" na volta do vínculo)
async function googleFlow(base, F, o = {}) {
  const q0 = new URLSearchParams();
  if (o.mode) q0.set('mode', o.mode);
  if (o.ticket) q0.set('ticket', o.ticket);
  const s = await fetch(base + '/api/auth/google/start' + (q0.toString() ? '?' + q0.toString() : ''), { redirect: 'manual' });
  const auth = s.headers.get('location') || '';
  const setCookie = s.headers.get('set-cookie') || '';
  const out = { start: s, auth, setCookie };
  const parse = (loc) => { const u = new URL(loc, base); return Object.assign(out, { back: loc, page: u.pathname, code: u.searchParams.get('auth'), err: u.searchParams.get('auth_erro'), mode: u.searchParams.get('modo') }); };
  if (!auth.startsWith(F.base)) return parse(auth);
  const q = new URLSearchParams({ state: o.state || new URL(auth).searchParams.get('state') });
  if (o.error) q.set('error', o.error);
  else q.set('code', F.approve(auth, o.sub || '100200300', o.claims));
  const cookie = o.cookie !== undefined ? o.cookie : setCookie.split(';')[0];
  const c = await fetch(base + '/api/auth/google/callback?' + q.toString(), { redirect: 'manual', headers: cookie ? { Cookie: cookie } : {} });
  out.callback = c;
  return parse(c.headers.get('location') || '');
}

// sobe o servidor; prepare(dir) pode mexer na cópia do conteúdo antes. Entra-se pelo login de
// teste (devLogin: POST /api/auth/dev com o nome de usuário), que só existe com essa opção
async function startServer(opts = {}, prepare) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'beast-conteudo-'));
  fs.cpSync(path.join(ROOT, 'conteudo'), dir, { recursive: true });
  if (prepare) prepare(dir);
  const srv = createServer(Object.assign({ port: 0, host: '127.0.0.1', dbPath: ':memory:', dev: true, devLogin: true, authLimit: 1000, cmdLimit: 100000, wsLimit: 1000, contentDir: dir, duelWatchMs: 30, fightWatchMs: 0 }, opts));
  await new Promise((r) => srv.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.server.address().port;
  const T = { srv, db: srv.db, world: srv.world, G: srv.G, game: srv.game, base, dir, content: () => srv.content() };

  T.req = async (method, p, body, token, headers) => {
    const h = Object.assign({}, headers || {});
    if (body !== undefined && !h['Content-Type']) h['Content-Type'] = 'application/json';
    if (token) h.Authorization = 'Bearer ' + token;
    const r = await fetch(base + p, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    let json = null;
    try { json = await r.json(); } catch (e) { /* não é JSON */ }
    return { status: r.status, json, headers: r.headers };
  };
  T.cmd = (token, name, args) => T.req('POST', '/api/cmd', { cmd: name, args: args || {} }, token);
  T.accId = (username) => T.db.accountByName(username).id;
  // mexe no progresso direto no banco (preparação de teste; o aparelho não tem como fazer isso)
  T.grant = (username, fn) => {
    const id = T.accId(username);
    const p = T.db.loadPlayer(id);
    fn(p);
    T.db.savePlayer(id, p, Date.now());
  };
  T.state = async (pl) => (await T.cmd(pl.token, 'state')).json.state;
  // os outros monstros iniciais, como se o tutorial já os tivesse entregado (Guia e Curandeira)
  T.fullTeam = (pl) => T.grant(pl.username, (p) => {
    const W = T.content().world;
    for (const s of W.starters) {
      if (p.given['starter:' + s.id]) continue;
      const m = JSON.parse(JSON.stringify(W.starterMons[s.id]));
      m.id = 'm' + s.id + Math.floor(Math.random() * 1e9).toString(36);
      p.given['starter:' + s.id] = true;
      p.flags['inicial_' + s.id] = true;
      p.monsters[m.id] = m;
      if (p.team.length < 3) p.team.push(m.id); else p.reserve.push(m.id);
    }
  });
  // entra (ou cria a conta) pelo login de teste: { status, json: { token, account, created } }
  T.login = (username) => T.req('POST', '/api/auth/dev', { username });
  // liga uma conta a uma conta Google (preparação de teste, direto no banco)
  T.linkGoogle = (username, sub) => T.db.raw.prepare('UPDATE accounts SET google_sub = ? WHERE id = ?').run(sub, T.accId(username));
  // conta pronta para jogar: conta, personagem e a equipe inicial (desde a v0.41 os três vêm juntos ao
  // começar; T.fullTeam só completa contas antigas; opts.solo ficou sem efeito).
  // (o terceiro parâmetro era a senha, de antes da v0.40: não é mais usado)
  T.newPlayer = async (username, charName, _password, opts) => {
    const r = await T.login(username);
    if (r.status !== 200) throw new Error('conta de ' + username + ': ' + JSON.stringify(r.json));
    const token = r.json.token;
    await T.cmd(token, 'char.create', { name: charName, look: LOOK });
    await T.cmd(token, 'starter.options');
    const s = await T.cmd(token, 'starter.choose', {});
    const pl = { token, username, name: charName, id: T.accId(username), mon: s.json.state.team[0] };
    if (!(opts && opts.solo)) T.fullTeam(pl);
    return pl;
  };
  // aparelho conectado ao mundo
  T.connect = (token, v) => new Promise((resolve) => {
    const ws = new WebSocket(base.replace('http', 'ws') + '/ws');
    const c = { ws, msgs: [], closed: null, me: null, map: null, seen: 0 };
    c.send = (o) => ws.send(typeof o === 'string' ? o : JSON.stringify(o));
    c.waitFor = async (pred, ms = 4000) => {
      const t0 = Date.now();
      let from = c.seen;
      while (Date.now() - t0 < ms) {
        for (let i = from; i < c.msgs.length; i++) if (pred(c.msgs[i])) { c.seen = i + 1; return c.msgs[i]; }
        from = c.msgs.length;
        if (c.closed) return null;
        await sleep(20);
      }
      return null;
    };
    // recebeu alguma mensagem assim desde o último drain?
    c.got = (pred) => c.msgs.slice(c.mark || 0).some(pred);
    c.drain = () => { c.seen = c.msgs.length; c.mark = c.msgs.length; };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      c.msgs.push(m);
      if (m.t === 'map') { c.map = m; c.me = m.you; }
      if (m.t === 'welcome') c.me = m.you;
    };
    ws.onclose = (e) => { c.closed = { code: e.code, reason: e.reason }; };
    ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello', token, v: v || VERSION })); resolve(c); };
    ws.onerror = () => { /* onclose */ };
  });
  // entra no mundo e espera o mapa
  T.online = async (pl) => {
    const c = await T.connect(pl.token);
    await c.waitFor((m) => m.t === 'map');
    pl.c = c;
    return c;
  };
  T.teleport = async (pl, map, x, y) => {
    pl.c.drain();
    const r = await T.cmd(pl.token, 'dev.teleport', { map, x, y });
    const m = await pl.c.waitFor((m) => m.t === 'map' && m.map.id === map);
    return r.status === 200 && !!m;
  };
  // célula livre ao lado de um NPC
  T.npcSpot = (id) => {
    const n = T.content().npcs[id];
    const map = T.content().maps[n.map];
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1]]) {
      const x = n.x + dx, y = n.y + dy;
      if (map.grid[y * map.width + x] === 1) return { map: n.map, x, y };
    }
    return null;
  };
  T.goToNpc = async (pl, id) => { const s = T.npcSpot(id); return T.teleport(pl, s.map, s.x, s.y); };
  // células livres perto do ponto de chegada de um mapa
  T.freeCells = (mapId, n) => {
    const map = T.content().maps[mapId];
    const out = [];
    const [sx, sy] = map.spawn;
    for (let r = 0; r < 12 && out.length < n; r++) {
      for (let dy = -r; dy <= r && out.length < n; dy++) {
        for (let dx = -r; dx <= r && out.length < n; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = sx + dx, y = sy + dy;
          if (x >= 0 && y >= 0 && x < map.width && y < map.height && map.grid[y * map.width + x] === 1) out.push([x, y]);
        }
      }
    }
    return out;
  };
  // luta contra o monstro do mapa mais perto (vence com certeza se a equipe for forte)
  // enfrenta o monstro mais perto; se ele não der (na água longe da margem, reservado, sumiu), o próximo mais perto
  // (os testes não podem depender de onde os monstros nasceram)
  T.fightNearest = async (pl, monsterIds) => {
    let e = null;
    const tried = new Set();
    for (let k = 0; k < 4 && !(e && e.t === 'enc'); k++) {
      await sleep(100);   // o servidor ignora pedidos de caminho a menos de 80 ms um do outro
      const pos = T.world.presence(pl.id);
      const list = [...T.world._debug.channels.get(pos.map).find((i) => i.n === pos.channel).monsters.values()]
        .filter((x) => x.state !== 'fight' && !tried.has(x.id)).sort((a, b) => Math.hypot(a.x - pos.x, a.y - pos.y) - Math.hypot(b.x - pos.x, b.y - pos.y));
      if (!list.length) return null;
      tried.add(list[0].id);
      pl.c.drain();
      pl.c.send({ t: 'engage', id: list[0].id });
      e = await pl.c.waitFor((x) => x.t === 'enc' || x.t === 'err', 20000);
    }
    if (!e || e.t !== 'enc') return null;
    // sem escolher: a equipe ativa de pé (o selvagem é um Alfa, vale por 3)
    const team = monsterIds || (await T.state(pl)).team.filter((id, i, arr) => arr.indexOf(id) === i);
    return T.cmd(pl.token, 'battle.start', { encounterId: e.encounter.id, monsterIds: team });
  };
  T.close = () => {
    try { srv.shutdown(); } catch (e) { /* já fechado */ }
    try { srv.server.close(); } catch (e) { /* já fechado */ }
    fs.rmSync(dir, { recursive: true, force: true });
  };
  return T;
}

module.exports = { startServer, clientCode, scoreboard, sleep, fakeGoogle, googleFlow, LOOK, VERSION, ROOT };
