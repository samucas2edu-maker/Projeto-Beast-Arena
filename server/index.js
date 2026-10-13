'use strict';
// =============================================================
// Servidor do Beast Arena: entrega o jogo (arquivos do cliente) e a API.
//
//   node server/index.js            (produção: sem ferramentas de teste)
//   node server/index.js --dev      (Arena de Testes e tools/ liberados)
//
// Opções (linha de comando ou variáveis de ambiente):
//   --port=8080  PORT      porta HTTP
//   --host=...   HOST      interface (padrão 0.0.0.0: acessível na rede local)
//   --db=...     DB_PATH   arquivo SQLite (padrão data/beast-arena.db)
//   --trust-proxy TRUST_PROXY=1  atrás de proxy HTTPS (usa X-Forwarded-For)
//   --content=... CONTENT_DIR   pasta do conteúdo do mundo (padrão conteudo/)
//   --admins=ana,bia ADMIN_USERS  contas que viram administradoras: o nome de usuário ou, desde a v0.47.1, o nome do
//                                 personagem (o cargo fica gravado: depois do primeiro início, a variável pode sair)
//   --backups=...  BACKUP_DIR  pasta das cópias de segurança do banco (padrão data/backups)
//   Entrar com a conta Google (v0.40, server/google.js): GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET (o
//   cliente OAuth "Aplicativo da Web" do Google Cloud) e, opcional, GOOGLE_REDIRECT_URI (o endereço de
//   volta cadastrado nele; sem ela, vale o endereço com que o aparelho chegou + /api/auth/google/callback)
//   Google Play (PLAY_STORE.md): PLAY_PACKAGE, PLAY_SERVICE_ACCOUNT(_FILE), ANDROID_PACKAGE,
//   ANDROID_CERT_SHA256, PLAY_RTDN_TOKEN (avisos em tempo real), CONTATO_EMAIL e RESPONSAVEL
//   (preenchem a política de privacidade e os termos)
// Em produção, rode atrás de um proxy com HTTPS (nginx, Caddy, Render, Fly...).
// Entrar sem Google (pelo nome de usuário, POST /api/auth/dev) só existe no modo dev sem proxy
// (--dev sem --trust-proxy) e nos testes (opção devLogin, que não vem de variável nem da linha de comando).
// Conta de convidado (POST /api/auth/guest, v0.40): joga sem a conta Google até vincular uma
// (POST /api/auth/google/link-ticket e o login com mode=link); sem vínculo, nada de compras, conversa,
// trocas e Mercado, e o convidado sem jogar há 90 dias é apagado (de hora em hora).
//
// Rotas: /api/... (HTTP, pedidos e respostas), /ws (WebSocket do mundo em
// tempo real), /api/health (monitoramento) e os arquivos do jogo.
// =============================================================

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { openDb } = require('./db');
const { createAuth, HttpError, linkNeeded, banMessage, GUEST_DAYS, DAY } = require('./auth');
const { createGoogleAuth } = require('./google');
const { createGame } = require('./game');
const { loadShared } = require('./shared');
const { loadContent, stringifyContent, CONTENT_DIR, ID_RE } = require('./content');
const { createWorld } = require('./world');
const { createBackups } = require('./backup');
const { nameKey } = require('./names');

const ROOT = path.join(__dirname, '..');
const VERSION = require('../package.json').version;
const MAX_BODY = 64 * 1024;

// os erros e avisos recentes do servidor (v0.51, painel da equipe: só administradores veem), na memória: os últimos
// LOG_KEEP, do mais novo para o mais velho. O servidor nunca escreve segredos no registro (chaves, senhas, sessões)
const LOG_KEEP = 200;
const recentLog = [];
for (const level of ['error', 'warn']) {
  const orig = console[level].bind(console);
  console[level] = (...args) => {
    try {
      const text = args.map((a) => (a instanceof Error ? (a.stack || a.message) : typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
      recentLog.push({ at: Date.now(), level, text: text.slice(0, 2000) });
      if (recentLog.length > LOG_KEEP) recentLog.shift();
    } catch (e) { /* o registro continua no console */ }
    orig(...args);
  };
}
const serverLog = () => recentLog.slice().reverse();

// ---------------- arquivos do cliente (lista de permissão) ----------------
const PUBLIC_FILES = new Set(['/index.html', '/manifest.webmanifest', '/sw.js', '/privacidade.html', '/termos.html', '/excluir-conta.html']);
// páginas legais (Google Play, v0.39): o responsável e o e-mail de contato vêm das variáveis RESPONSAVEL e
// CONTATO_EMAIL (fora do repositório), postos no lugar de {{RESPONSAVEL}} e {{CONTATO}}
const LEGAL_PAGES = new Set(['/privacidade.html', '/termos.html', '/excluir-conta.html']);
const escHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const PUBLIC_DIRS = ['/css/', '/js/', '/fonts/', '/icons/'];
const DEV_DIRS = ['/tools/'];
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; "
  + "connect-src 'self'; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
// páginas de ferramentas (só no modo dev) têm scripts embutidos
const CSP_TOOLS = CSP.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'");

function parseArgs(argv, env) {
  const arg = (name) => { const a = argv.find((x) => x === '--' + name || x.startsWith('--' + name + '=')); return a == null ? null : a.includes('=') ? a.split('=').slice(1).join('=') : true; };
  return {
    port: parseInt(arg('port') || env.PORT || '8080', 10),
    host: arg('host') || env.HOST || '0.0.0.0',
    dbPath: arg('db') || env.DB_PATH || path.join(ROOT, 'data', 'beast-arena.db'),
    dev: !!arg('dev') || env.BEAST_DEV === '1',
    trustProxy: !!arg('trust-proxy') || env.TRUST_PROXY === '1',
    contentDir: arg('content') || env.CONTENT_DIR || CONTENT_DIR,
    admins: String(arg('admins') || env.ADMIN_USERS || '').split(',').map((x) => x.trim()).filter(Boolean),
    backupDir: arg('backups') || env.BACKUP_DIR || null,
    // app Android (TWA) na Google Play: pacote e impressões digitais do certificado (Digital Asset Links)
    androidPackage: env.ANDROID_PACKAGE || env.PLAY_PACKAGE || null,
    androidCerts: String(env.ANDROID_CERT_SHA256 || '').split(',').map((x) => x.trim()).filter(Boolean),
    // avisos em tempo real da Google Play (RTDN): o Pub/Sub chama /api/play/rtdn?token=<este segredo>
    rtdnToken: env.PLAY_RTDN_TOKEN || null,
    // quem responde pelo jogo nas páginas legais (política de privacidade, termos, exclusão de conta)
    legalName: env.RESPONSAVEL || null,
    legalEmail: env.CONTATO_EMAIL || null,
    // entrar com a conta Google (o segredo só vem da variável e nunca vai para o registro)
    googleClientId: env.GOOGLE_CLIENT_ID || null,
    googleClientSecret: env.GOOGLE_CLIENT_SECRET || null,
    googleRedirect: env.GOOGLE_REDIRECT_URI || null,
  };
}

const GOOGLE_CALLBACK = '/api/auth/google/callback';

// limite simples por chave (IP ou conta) em janela de tempo
function limiter(windowMs, max) {
  const hits = new Map();
  const t = setInterval(() => { const now = Date.now(); for (const [k, e] of hits) if (now - e.start > windowMs) hits.delete(k); }, windowMs);
  t.unref();
  return (key) => {
    const now = Date.now();
    let e = hits.get(key);
    if (!e || now - e.start > windowMs) { e = { start: now, n: 0 }; hits.set(key, e); }
    return ++e.n <= max;
  };
}

function createServer(opts = {}) {
  const cfg = Object.assign(parseArgs([], {}), opts);
  if (cfg.googleRedirect) {
    let u = null;
    try { u = new URL(cfg.googleRedirect); } catch (e) { u = null; }
    if (!u || !/^https?:$/.test(u.protocol) || u.pathname !== GOOGLE_CALLBACK || u.search || u.hash) {
      throw new Error('GOOGLE_REDIRECT_URI inválida: use o endereço do jogo + ' + GOOGLE_CALLBACK + ' (por exemplo https://www.beast-arena.com' + GOOGLE_CALLBACK + ').');
    }
  }
  const G = loadShared();
  // conteúdo do mundo conferido antes de tudo: com erro, o servidor nem liga
  let content = loadContent(G, cfg.contentDir);
  for (const w of content.warnings) console.warn('[conteúdo] aviso: ' + w);
  const db = openDb(cfg.dbPath);
  const auth = createAuth(db);
  // entrar com a conta Google (server/google.js); googleAuthUrl/googleTokenUrl/googleTicketMs só nos testes (uma Google
  // de mentira e o bilhete do vínculo que vence logo)
  const google = createGoogleAuth({ clientId: cfg.googleClientId, clientSecret: cfg.googleClientSecret, authUrl: cfg.googleAuthUrl, tokenUrl: cfg.googleTokenUrl, ticketMs: cfg.googleTicketMs });
  // entrar sem Google, pelo nome de usuário: nos testes (opção devLogin, que só vem do código) e no modo
  // dev sem proxy (npm run dev no computador ou na rede de casa). Com TRUST_PROXY=1 (produção) nunca
  const devLogin = cfg.devLogin === true || (!!cfg.dev && !cfg.trustProxy);
  const limits = {
    auth: limiter(10 * 60e3, cfg.authLimit || 30),     // começar o login com o Google (e o de teste) e apagar conta, por IP
    cmd: limiter(10e3, cfg.cmdLimit || 60),              // comandos por conta
    pub: limiter(60e3, cfg.pubLimit || 120),             // rotas públicas por IP
    ws: limiter(60e3, cfg.wsLimit || 30),                // conexões do mundo por IP
  };
  // o IP de quem pediu (os limites por IP). Atrás do proxy (TRUST_PROXY), o que o próprio proxy viu: o X-Real-IP (a
  // Railway põe nele o IP de quem se conectou a ela) ou o último endereço do X-Forwarded-For (o que o proxy acrescenta).
  // O primeiro endereço do X-Forwarded-For quem escreve é quem pede: até a v0.50 era ele, e trocá-lo a cada pedido
  // furava todos os limites (criar convidados, entrar, conexões do mundo)
  const lastOf = (h) => String(h || '').split(',').map((x) => x.trim()).filter(Boolean).pop() || '';
  const clientIp = (req) => {
    if (cfg.trustProxy) {
      const ip = lastOf(req.headers['x-real-ip']) || lastOf(req.headers['x-forwarded-for']);
      if (ip) return ip;
    }
    return req.socket.remoteAddress || '?';
  };
  // a conexão do mundo só aceita páginas do próprio jogo (v0.51): com o cabeçalho Origin, o endereço dele tem de ser o
  // do pedido (o aparelho, o app e o navegador mandam o do jogo); sem Origin (programas, os testes), vale
  const originOk = (req) => {
    const o = req.headers.origin;
    if (!o) return true;
    let u;
    try { u = new URL(String(o)); } catch (e) { return false; }
    const here = requestOrigin(req);
    return !!here && u.host.toLowerCase() === here.host.toLowerCase();
  };
  const world = createWorld({ db, auth, G, version: VERSION, clientIp, originOk, connLimit: limits.ws, channelCooldown: cfg.channelCooldown });
  world.setContent(content);
  const game = createGame({ db, G, dev: cfg.dev, content: () => content, world, payments: cfg.payments || null, duelWatchMs: cfg.duelWatchMs, fightWatchMs: cfg.fightWatchMs, rankedTimes: cfg.rankedTimes, serverLog });
  // administradores iniciais (ADMIN_USERS): o nome de usuário vale para as contas que já existem e para as que forem
  // criadas; o nome do personagem (v0.47.1, pedido do dono do jogo: "torne a conta Samu admin"), só para o personagem
  // que já existe quando o servidor liga e só enquanto o servidor não tem nenhum administrador (v0.51: o primeiro;
  // depois, um nome de personagem que deixou de existir e outro jogador escolheu não vira administrador num
  // reinício). O cargo fica gravado no banco: depois, a variável pode sair
  const isAdminName = (u) => cfg.admins.some((x) => x.toLowerCase() === String(u).toLowerCase());
  const firstAdmin = !db.staff().some((a) => a.role === 'admin');
  for (const u of cfg.admins) {
    const byName = db.accountByName(u), ch = byName || !firstAdmin ? null : db.characterByKey(nameKey(u));
    const a = byName ? db.accountById(byName.id) : ch ? db.accountById(ch.id) : null;
    if (!a) {
      if (!byName && !firstAdmin) console.log('[admin] ADMIN_USERS: "' + u + '" não é um nome de usuário; o nome do personagem só vale para o primeiro administrador (o cargo já fica no banco: a variável pode sair)');
      continue;
    }
    // o registro diz quem virou administrador (a conferir no painel do servidor: nome de usuário e personagem)
    if (a.role !== 'admin') { const c = db.characterByAccount(a.id); console.log('[admin] conta ' + a.username + (c ? ' (personagem ' + c.name + ')' : '') + ' agora é administradora (ADMIN_USERS)'); }
    db.setRole(a.id, 'admin');
  }
  world.setHooks({ engage: game.engage, visit: game.visit, bossCheck: game.bossCheck, bossFight: game.bossFight, bossLook: game.bossLook, visibility: game.visibility, gatherCheck: game.gatherCheck, gather: game.gather,
    challengeFight: game.challengeFight, partyLeader: game.partyLeader, huntBoss: game.huntBoss, huntExit: game.huntExit });
  const started = Date.now();
  // cópias de segurança do banco (uma por dia; em memória, nenhuma)
  const backups = cfg.dbPath === ':memory:' ? null
    : createBackups(db, { dir: cfg.backupDir || path.join(path.dirname(cfg.dbPath), 'backups'), keep: parseInt(process.env.BACKUP_KEEP || '7', 10) || 7 });
  // convidados sem vínculo e sem jogar há 90 dias (GUEST_DAYS): apagados como na exclusão de conta (quem está no
  // mundo agora fica para a próxima vez). now: só os testes mudam (o relógio de mentira)
  const purgeGuests = (now = Date.now()) => {
    let n = 0;
    for (const a of db.staleGuests(now - GUEST_DAYS * DAY, 500)) {
      if (world.isOnline(a.id)) continue;
      db.tx(() => db.deleteAccount(a.id));
      n++;
    }
    return n;
  };
  // de hora em hora: sessões vencidas, batalhas encerradas há mais de 30 dias, cartas antigas
  // já resolvidas (90 dias), convidados parados há 90 dias, o fim de temporada do Coliseu e do Ranqueado e a cópia de segurança do dia
  const hourly = () => {
    try { auth.cleanup(); db.deleteOldBattles(Date.now() - 30 * 86400e3); db.deleteOldMail(Date.now() - 90 * 86400e3); db.deleteOldModeration(Date.now() - 180 * 86400e3); }
    catch (e) { console.error('[limpeza]', e); }
    try {
      const n = purgeGuests();
      if (n) console.log('[limpeza] ' + n + (n > 1 ? ' contas de convidado apagadas' : ' conta de convidado apagada') + ' (sem vínculo com a conta Google e sem jogar há ' + GUEST_DAYS + ' dias)');
    } catch (e) { console.error('[limpeza] convidados', e); }
    game.hourly();
    if (backups) {
      try { const f = backups.maybe(); if (f) console.log('[cópia] banco copiado para ' + f); }
      catch (e) { console.error('[cópia] falhou', e); }
    }
  };
  const cleanup = setInterval(hourly, 3600e3);
  cleanup.unref();
  setTimeout(hourly, 5000).unref();

  const security = (res, tools) => {
    res.setHeader('Content-Security-Policy', tools ? CSP_TOOLS : CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    // atrás do proxy HTTPS (produção): o navegador só volta por HTTPS durante um ano (v0.51)
    if (cfg.trustProxy) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  };
  const sendJson = (res, status, obj) => {
    const body = JSON.stringify(obj);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) });
    res.end(body);
  };
  // manda o navegador para outro endereço (o login com o Google é feito de navegações, não de fetch)
  const redirect = (res, location, cookie) => {
    const head = { Location: location, 'Cache-Control': 'no-store', 'Content-Length': 0 };
    if (cookie) head['Set-Cookie'] = cookie;
    res.writeHead(302, head);
    res.end();
  };
  // o endereço com que o aparelho chegou (atrás do proxy, o protocolo e o nome vêm do X-Forwarded-Proto e do
  // X-Forwarded-Host, quando o proxy manda: o último valor, o que o proxy pôs, v0.51); null se o nome for estranho
  const requestOrigin = (req) => {
    const host = (cfg.trustProxy && lastOf(req.headers['x-forwarded-host'])) || String(req.headers.host || '');
    if (!/^([a-z0-9-]+\.)*[a-z0-9-]+(:\d{1,5})?$/i.test(host) && !/^\[[0-9a-f:.]+\](:\d{1,5})?$/i.test(host)) return null;
    const fwd = cfg.trustProxy ? lastOf(req.headers['x-forwarded-proto']).toLowerCase() : '';
    try { return new URL((fwd === 'https' || fwd === 'http' ? fwd : 'http') + '://' + host); } catch (e) { return null; }
  };
  // editor de conteúdo: só pedidos feitos neste computador, direto (sem proxy) e para "localhost"
  // (o Host confere contra "DNS rebinding": um site malicioso apontando o próprio nome para 127.0.0.1)
  const isLoopback = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
    && !req.headers['x-forwarded-for'] && !cfg.trustProxy
    && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(String(req.headers.host || ''));
  // lê o corpo JSON (até `max`) (até MAX_BODY). Corpo grande demais é descartado até o fim e só
  // então respondido com 413 (responder no meio do envio derrubaria a conexão do aparelho)
  const readJson = (req, max = MAX_BODY) => new Promise((resolve, reject) => {
    const isJson = /^application\/json\b/i.test(req.headers['content-type'] || '');
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (isJson && size <= max) chunks.push(c);
    });
    req.on('end', () => {
      if (!isJson) return reject(new HttpError(415, 'Envie JSON.'));
      if (size > max) return reject(new HttpError(413, 'Pedido grande demais.'));
      let v;
      try { v = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); }
      catch (e) { return reject(new HttpError(400, 'JSON inválido.')); }
      // só objetos (v0.51: "null" passava e dava erro 500 dentro das rotas, com o registro cheio)
      if (!v || typeof v !== 'object' || Array.isArray(v)) return reject(new HttpError(400, 'JSON inválido.'));
      resolve(v);
    });
    req.on('error', reject);
  });
  const bearer = (req) => {
    const h = req.headers.authorization || '';
    return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
  };

  // ---------- ferramentas de conteúdo (só modo dev e só neste computador) ----------
  // O editor de mapas/arenas (tools/) lê e grava os arquivos de conteudo/ por aqui;
  // depois de gravar, o servidor confere tudo de novo e o mundo recarrega na hora.
  const KINDS = { maps: 'mapas', arenas: 'arenas' };
  async function devContent(req, res, url) {
    if (!cfg.dev || !isLoopback(req)) throw new HttpError(404, 'Rota desconhecida.');
    // NPCs (um arquivo só): leitura para os editores
    if (url.pathname === '/api/dev/content/npcs' && req.method === 'GET') {
      const f = path.join(cfg.contentDir, 'npcs.json');
      // looks: aparência final de cada NPC (inclusive a sorteada dos treinadores)
      const looks = {};
      for (const [id, n] of Object.entries(content.npcs)) looks[id] = n.look;
      return sendJson(res, 200, { data: fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}, looks });
    }
    // chefes: aparência de cada um para o gerador de monstros (tools/gerador.html: família, elemento, nível e tamanho)
    if (url.pathname === '/api/dev/content/bosses' && req.method === 'GET') {
      const data = {};
      for (const [id, b] of Object.entries(content.bosses)) {
        const sp = b.spec || {};
        data[id] = { name: b.name, type: b.type, model: b.model || null, family: sp.family, element: sp.element || null, level: sp.level, size: sp.size, biome: sp.biome || null };
      }
      return sendJson(res, 200, { data });
    }
    if (url.pathname === '/api/dev/content/check' && req.method === 'GET') {
      try { const c = loadContent(G, cfg.contentDir); return sendJson(res, 200, { ok: true, warnings: c.warnings }); }
      catch (e) { return sendJson(res, 200, { ok: false, problems: e.errors || [e.message], warnings: e.warnings || [] }); }
    }
    const m = url.pathname.match(/^\/api\/dev\/content\/(maps|arenas)(?:\/([a-z0-9_]{1,40}))?$/);
    if (!m) throw new HttpError(404, 'Rota desconhecida.');
    const dir = path.join(cfg.contentDir, KINDS[m[1]]);
    if (req.method === 'GET' && !m[2]) {
      const list = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort() : [];
      return sendJson(res, 200, { list });
    }
    if (!m[2] || !ID_RE.test(m[2])) throw new HttpError(400, 'Nome inválido.');
    const file = path.join(dir, m[2] + '.json');
    if (req.method === 'GET') {
      if (!fs.existsSync(file)) throw new HttpError(404, 'Não encontrado.');
      return sendJson(res, 200, { data: JSON.parse(fs.readFileSync(file, 'utf8')) });
    }
    if (req.method === 'POST') {
      const body = await readJson(req, 2 * 1024 * 1024);
      if (!body || typeof body.data !== 'object' || body.data.id !== m[2]) throw new HttpError(400, 'Dados inválidos (o "id" precisa ser igual ao nome).');
      const old = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, stringifyContent(body.data));
      try { content = loadContent(G, cfg.contentDir); }
      catch (e) {
        // conteúdo ficou inválido: desfaz a gravação e devolve os problemas
        if (old != null) fs.writeFileSync(file, old); else fs.unlinkSync(file);
        return sendJson(res, 422, { ok: false, error: 'O conteúdo ficou com problemas; nada foi gravado.', problems: e.errors || [e.message] });
      }
      world.setContent(content);
      return sendJson(res, 200, { ok: true, warnings: content.warnings });
    }
    throw new HttpError(405, 'Método não permitido.');
  }

  async function api(req, res, url) {
    const route = req.method + ' ' + url.pathname;
    if (route === 'GET /api/config') return sendJson(res, 200, { version: VERSION, dev: cfg.dev, google: google.on, devLogin });
    if (route === 'GET /api/health') return sendJson(res, 200, Object.assign({ ok: true, version: VERSION, uptime: Math.round((Date.now() - started) / 1000) }, world.stats()));
    if (url.pathname.startsWith('/api/dev/')) return devContent(req, res, url);
    if (route === 'GET /api/showcase') {
      if (!limits.pub(clientIp(req))) throw new HttpError(429, 'Muitos pedidos. Espere um pouco.');
      return sendJson(res, 200, { monsters: game.showcase() });
    }
    // ---------- entrar com a conta Google (server/google.js) ----------
    // a página navega para cá (link, nunca fetch nem formulário) e o servidor leva à página da Google
    // (mode: login, delete ou link — este, o vínculo do convidado, com o bilhete de uso único da conta)
    if (route === 'GET /api/auth/google/start') {
      const m = url.searchParams.get('mode');
      const mode = m === 'delete' || m === 'link' ? m : 'login';
      const errBack = (why) => google.back(mode, { auth_erro: why });
      if (!google.on) return redirect(res, errBack('config'));
      const origin = requestOrigin(req);
      let back, secure;
      if (cfg.googleRedirect) {
        // com GOOGLE_REDIRECT_URI, o pedido começa no mesmo endereço da volta (o cookie do pedido é de um endereço
        // só); uma vez só (canon=1): se o proxy esconder o endereço, segue em frente em vez de ficar indo e voltando
        const canon = new URL(cfg.googleRedirect);
        if ((!origin || origin.host !== canon.host) && !url.searchParams.has('canon')) {
          const q = new URLSearchParams(url.search);
          q.set('canon', '1');
          return redirect(res, canon.origin + url.pathname + '?' + q.toString());
        }
        back = cfg.googleRedirect;
        secure = canon.protocol === 'https:';
      } else {
        if (!origin) return redirect(res, errBack('config'));
        back = origin.origin + GOOGLE_CALLBACK;
        secure = origin.protocol === 'https:';
      }
      if (!limits.auth(clientIp(req))) return redirect(res, errBack('limite'));
      // vincular (convidado): o bilhete diz de qual conta é o pedido (gasto aqui, depois do endereço canônico)
      let linkAcc = null;
      if (mode === 'link') {
        linkAcc = google.useTicket(url.searchParams.get('ticket'));
        if (!linkAcc) return redirect(res, errBack('vinculo'));
      }
      const s = google.start(mode, back, secure, linkAcc);
      return redirect(res, s.location, s.cookie);
    }
    if (route === 'GET ' + GOOGLE_CALLBACK) {
      if (!limits.pub(clientIp(req))) return redirect(res, '/?auth_erro=limite');
      const origin = requestOrigin(req);
      const secure = cfg.googleRedirect ? new URL(cfg.googleRedirect).protocol === 'https:' : !!origin && origin.protocol === 'https:';
      const r = await google.callback(url.searchParams, req.headers.cookie, secure);
      return redirect(res, r.location, r.cookie);
    }
    // a página troca o código de uso único da volta pela sessão (a conta nasce na primeira vez)
    if (route === 'POST /api/auth/google/finish') {
      if (!limits.pub(clientIp(req))) throw new HttpError(429, 'Muitos pedidos. Espere um pouco.');
      const body = await readJson(req);
      const sub = google.take(body.code, 'login');
      if (!sub) throw new HttpError(400, 'O login com o Google expirou. Tente de novo.');
      const r = auth.google(sub);
      if (r.created && isAdminName(r.account.username)) db.setRole(r.account.id, 'admin');
      return sendJson(res, 200, { token: r.token, account: { username: r.account.username, guest: false }, created: r.created });
    }
    // jogar como convidado (sem a conta Google, até vincular uma): conta nova com sessão de 120 dias
    if (route === 'POST /api/auth/guest') {
      if (!limits.auth(clientIp(req))) throw new HttpError(429, 'Muitas tentativas. Espere alguns minutos.');
      await readJson(req);
      const r = auth.guest();
      if (isAdminName(r.account.username)) db.setRole(r.account.id, 'admin');
      return sendJson(res, 200, { token: r.token, account: { username: r.account.username, guest: true }, created: true });
    }
    // excluir a conta pela página da web (exigência da Google Play: sem precisar do app): depois de entrar
    // com a conta Google, a página mostra qual conta do jogo é (sem confirm) e só então exclui (confirm: true)
    if (route === 'POST /api/auth/google/delete') {
      if (!limits.pub(clientIp(req))) throw new HttpError(429, 'Muitos pedidos. Espere um pouco.');
      const body = await readJson(req);
      const confirm = body.confirm === true;
      const sub = google.take(body.code, 'delete', !confirm);
      if (!sub) throw new HttpError(400, 'O login com o Google expirou. Entre de novo.');
      const acc = auth.accountByGoogle(sub);
      if (!confirm) {
        const ch = acc ? db.characterByAccount(acc.id) : null;
        return sendJson(res, 200, { ok: true, found: !!acc, name: ch ? ch.name : null });
      }
      if (!acc) throw new HttpError(404, 'Nenhuma conta do Beast Arena está ligada a essa conta Google.');
      db.deleteAccount(acc.id);
      world.kick(acc.id, 'deleted', 'Conta apagada.');
      return sendJson(res, 200, { ok: true });
    }
    // entrar sem Google, pelo nome de usuário: só nos testes e no modo dev sem proxy (nunca em produção)
    if (route === 'POST /api/auth/dev') {
      if (!devLogin) throw new HttpError(404, 'Rota desconhecida.');
      if (!limits.auth(clientIp(req))) throw new HttpError(429, 'Muitas tentativas. Espere alguns minutos.');
      const body = await readJson(req);
      const r = auth.dev(body.username);
      if (r.created && isAdminName(r.account.username)) db.setRole(r.account.id, 'admin');
      return sendJson(res, 200, { token: r.token, account: { username: r.account.username, guest: r.account.guest }, created: r.created });
    }
    if (route === 'POST /api/auth/logout') { auth.logout(bearer(req)); return sendJson(res, 200, { ok: true }); }
    // avisos em tempo real da Google Play (RTDN, pelo Google Cloud Pub/Sub): sem sessão, mas com o segredo
    // na URL. O aviso só diz qual compra mudou; o servidor confere tudo na Google (server/payments.js).
    // Responde 2xx (senão o Pub/Sub repete o aviso): se a Google falhar na hora, a compra continua
    // pendente e a conferência de hora em hora resolve; só um erro inesperado volta como 5xx
    if (route === 'POST /api/play/rtdn') {
      const given = String(url.searchParams.get('token') || '');
      const ok = cfg.rtdnToken && given.length === cfg.rtdnToken.length
        && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(cfg.rtdnToken));
      if (!ok) throw new HttpError(404, 'Rota desconhecida.');
      if (!limits.pub(clientIp(req))) throw new HttpError(429, 'Muitos pedidos. Espere um pouco.');
      const body = await readJson(req);
      let msg = null;
      try {
        const data = body && body.message && typeof body.message.data === 'string' ? body.message.data : '';
        msg = JSON.parse(Buffer.from(data, 'base64').toString('utf8'));
      } catch (e) { msg = null; }
      try {
        return sendJson(res, 200, Object.assign({ ok: true }, await game.playNotify(msg)));
      } catch (e) {
        if (e instanceof HttpError && e.status < 500) return sendJson(res, 200, { ok: true, ignored: e.message });
        throw e;
      }
    }
    // daqui em diante: só com sessão válida (e conta não suspensa)
    const account = auth.accountForToken(bearer(req));
    if (!account) throw new HttpError(401, 'Sessão expirada. Entre de novo.');
    const ban = banMessage(account);
    if (ban) throw new HttpError(403, ban);
    // o progresso vai pelo mesmo caminho dos comandos (campos novos preenchidos, como as dicas já vistas)
    if (route === 'GET /api/me') return sendJson(res, 200, { account: { username: account.username, role: account.role, guest: !!account.guest }, character: db.characterByAccount(account.id), state: game.run(account, 'state').state });
    // vincular a conta Google (convidado): o bilhete de uso único para começar (a ida à Google é uma navegação,
    // sem o cabeçalho da sessão; o aparelho leva o bilhete no endereço de /api/auth/google/start?mode=link)
    if (route === 'POST /api/auth/google/link-ticket') {
      await readJson(req);
      if (!account.guest) throw new HttpError(409, 'Esta conta já está vinculada a uma conta Google.');
      if (!google.on) throw new HttpError(503, 'O login com o Google ainda não está configurado neste servidor.');
      if (!limits.auth(clientIp(req))) throw new HttpError(429, 'Muitas tentativas. Espere alguns minutos.');
      return sendJson(res, 200, { ticket: google.ticket(account.id) });
    }
    // a volta do vínculo: liga a conta Google a este convidado. Se ela já é de outra conta do jogo, as duas não se
    // juntam: o aparelho recebe um código para entrar nela, se a pessoa quiser trocar (o convidado fica sem vínculo)
    if (route === 'POST /api/auth/google/link') {
      if (!limits.pub(clientIp(req))) throw new HttpError(429, 'Muitos pedidos. Espere um pouco.');
      const body = await readJson(req);
      if (!account.guest) throw new HttpError(409, 'Esta conta já está vinculada a uma conta Google.');
      const sub = google.takeLink(body.code, account.id);
      if (!sub) throw new HttpError(400, 'O vínculo com o Google expirou. Tente de novo.');
      const r = auth.link(account, sub);
      if (r.conflict) {
        const ch = db.characterByAccount(r.conflict.id);
        return sendJson(res, 409, {
          ok: false, error: 'Essa conta Google já está ligada a ' + (ch ? 'outro personagem: ' + ch.name : 'outra conta do jogo') + '.',
          conflict: { name: ch ? ch.name : null }, switchCode: google.issue(sub),
        });
      }
      world.setGuest(account.id, false);
      return sendJson(res, 200, { ok: true, linked: true });
    }
    // apagar a conta pelo jogo: digita o nome do personagem para confirmar
    if (route === 'POST /api/account/delete') {
      if (!limits.auth(clientIp(req))) throw new HttpError(429, 'Muitas tentativas. Espere alguns minutos.');
      const body = await readJson(req);
      const ch = db.characterByAccount(account.id);
      auth.deleteAccount(account, body.confirm, ch ? ch.name : null);
      world.kick(account.id, 'deleted', 'Conta apagada.');
      return sendJson(res, 200, { ok: true });
    }
    // compra na Google Play: o aparelho manda o token, o servidor confere e entrega (convidado: só depois de vincular)
    if (route === 'POST /api/store/play') {
      if (!limits.cmd(account.id)) throw new HttpError(429, 'Muitos pedidos. Espere um pouco.');
      const body = await readJson(req);
      if (account.guest) throw linkNeeded('comprar');
      return sendJson(res, 200, Object.assign({ ok: true }, await game.verifyPlay(account, body)));
    }
    // reembolso pelo painel da equipe (v0.51, só administrador): a Google devolve o dinheiro e o jogo tira o que a compra deu
    if (route === 'POST /api/mod/refund') {
      if (!limits.cmd(account.id)) throw new HttpError(429, 'Muitos pedidos. Espere um pouco.');
      const body = await readJson(req);
      return sendJson(res, 200, Object.assign({ ok: true }, await game.modRefund(account, body)));
    }
    if (route === 'POST /api/cmd') {
      if (!limits.cmd(account.id)) throw new HttpError(429, 'Muitos pedidos. Espere um pouco.');
      // aparelho com outra versão do jogo (v0.45): não joga até atualizar (a tela inicial baixa a versão nova)
      const gv = req.headers['x-game-version'];
      if (typeof gv === 'string' && gv !== VERSION) throw new HttpError(426, 'O jogo foi atualizado. Atualizando...');
      const body = await readJson(req);
      if (typeof body.cmd !== 'string' || body.cmd.length > 40) throw new HttpError(400, 'Comando inválido.');
      return sendJson(res, 200, Object.assign({ ok: true }, game.run(account, body.cmd, body.args)));
    }
    throw new HttpError(404, 'Rota desconhecida.');
  }

  function serveStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return; }
    let p;
    try { p = decodeURIComponent(url.pathname); } catch (e) { p = null; }
    if (p === '/') p = '/index.html';
    const tools = cfg.dev && p && DEV_DIRS.some((d) => p.startsWith(d));
    const allowed = p && !p.includes('\0') && !p.includes('..') && !p.includes('\\')
      && (PUBLIC_FILES.has(p) || PUBLIC_DIRS.some((d) => p.startsWith(d)) || tools);
    const file = allowed ? path.join(ROOT, p) : null;
    let st = null;
    if (file && file.startsWith(ROOT + path.sep)) { try { st = fs.statSync(file); } catch (e) { st = null; } }
    if (!st || !st.isFile() || !MIME[path.extname(file)]) {
      security(res, false);
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Não encontrado');
      return;
    }
    security(res, tools);
    if (LEGAL_PAGES.has(p)) {
      const html = fs.readFileSync(file, 'utf8')
        .replace(/\{\{RESPONSAVEL\}\}/g, escHtml(cfg.legalName || '[responsável: defina RESPONSAVEL no servidor]'))
        .replace(/\{\{CONTATO\}\}/g, escHtml(cfg.legalEmail || '[e-mail: defina CONTATO_EMAIL no servidor]'));
      const tag = '"' + crypto.createHash('sha1').update(html).digest('base64url').slice(0, 16) + '"';
      const head = { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache', ETag: tag };
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); res.end(); return; }
      head['Content-Length'] = Buffer.byteLength(html);
      res.writeHead(200, head);
      res.end(req.method === 'HEAD' ? undefined : html);
      return;
    }
    const etag = '"' + st.size.toString(36) + '-' + Math.floor(st.mtimeMs).toString(36) + '"';
    // sempre revalida: a versão do jogo no aparelho acompanha a do servidor
    const headers = { 'Content-Type': MIME[path.extname(file)], 'Cache-Control': 'no-cache', ETag: etag };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); res.end(); return; }
    headers['Content-Length'] = st.size;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch (e) { res.writeHead(400); res.end(); return; }
    // Digital Asset Links: prova para o Android que o app (TWA) e este site são do mesmo dono
    if (url.pathname === '/.well-known/assetlinks.json') {
      if (!cfg.androidPackage || !cfg.androidCerts.length) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Não configurado'); return; }
      return sendJson(res, 200, [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: cfg.androidPackage, sha256_cert_fingerprints: cfg.androidCerts } }]);
    }
    if (!url.pathname.startsWith('/api/')) { serveStatic(req, res, url); return; }
    security(res, false);
    try {
      await api(req, res, url);
    } catch (e) {
      if (e instanceof HttpError) sendJson(res, e.status, Object.assign({ ok: false, error: e.message }, e.need ? { need: e.need } : null));
      else {
        const ref = crypto.randomBytes(4).toString('hex');
        console.error('[erro ' + ref + ']', req.method, url.pathname, e);
        sendJson(res, 500, { ok: false, error: 'Erro no servidor (ref. ' + ref + ').' });
      }
    }
  });
  server.headersTimeout = 20e3;
  server.requestTimeout = 30e3;
  world.attach(server);
  let closed = false;
  server.on('close', () => { if (closed) return; closed = true; clearInterval(cleanup); game.close(); world.shutdown(); db.close(); });
  // desligamento gracioso: para de aceitar conexões, grava a posição de todos e fecha o banco
  const shutdown = (done) => {
    world.shutdown();
    server.close(() => done && done());
    setTimeout(() => { server.closeAllConnections && server.closeAllConnections(); }, 3000).unref();
  };
  return { server, cfg, db, game, G, world, shutdown, backups, content: () => content, google, devLogin, purgeGuests };
}

if (require.main === module) {
  const cfg = parseArgs(process.argv.slice(2), process.env);
  let srv;
  try { srv = createServer(cfg); }
  catch (e) {
    console.error(e.message);
    process.exit(1);
  }
  const { server, shutdown, content } = srv;
  server.listen(cfg.port, cfg.host, () => {
    const c = content();
    console.log('Beast Arena v' + VERSION + ' no ar: http://localhost:' + cfg.port + (cfg.dev ? '  (modo dev: Arena de Testes, editores e tools/ liberados)' : ''));
    console.log('Banco: ' + cfg.dbPath + ' · Mundo: ' + Object.keys(c.maps).length + ' mapas, ' + Object.keys(c.npcs).length + ' NPCs, ' + Object.keys(c.quests).length + ' missões, ' + Object.keys(c.arenas).length + ' arenas');
    if (srv.devLogin) console.warn('[dev] ENTRAR SEM GOOGLE LIGADO: qualquer um que alcance este servidor entra em qualquer conta só com o nome de usuário (POST /api/auth/dev). É só para testes: sem --dev, ou com TRUST_PROXY=1, fica desligado.');
    // produção: o que ainda falta para a Google Play (PLAY_STORE.md)
    if (!cfg.dev) {
      const falta = [];
      if (!srv.google.on) falta.push('GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET (entrar e vincular com a conta Google: sem elas só dá para jogar como convidado, sem comprar nem conversar)');
      if (!cfg.legalName || !cfg.legalEmail) falta.push('RESPONSAVEL e CONTATO_EMAIL (política de privacidade e termos)');
      if (!srv.game.playOn) falta.push('PLAY_PACKAGE e PLAY_SERVICE_ACCOUNT_FILE (compras pela Google Play)');
      if (!cfg.androidPackage || !cfg.androidCerts.length) falta.push('ANDROID_PACKAGE e ANDROID_CERT_SHA256 (o app abrir em tela cheia)');
      if (!cfg.trustProxy) falta.push('TRUST_PROXY=1 (atrás do proxy HTTPS)');
      if (falta.length) console.warn('[lançamento] falta configurar: ' + falta.join('; ') + '. Veja PLAY_STORE.md.');
    }
  });
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    console.log('Desligando: gravando a posição dos jogadores...');
    shutdown(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

module.exports = { createServer, parseArgs };
