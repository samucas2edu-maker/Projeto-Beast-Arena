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
// Em produção, rode atrás de um proxy com HTTPS (nginx, Caddy, Render, Fly...).
// =============================================================

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { openDb } = require('./db');
const { createAuth, HttpError } = require('./auth');
const { createGame } = require('./game');
const { loadShared } = require('./shared');

const ROOT = path.join(__dirname, '..');
const VERSION = require('../package.json').version;
const MAX_BODY = 64 * 1024;

// ---------------- arquivos do cliente (lista de permissão) ----------------
const PUBLIC_FILES = new Set(['/index.html', '/manifest.webmanifest', '/sw.js']);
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
  };
}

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
  const db = openDb(cfg.dbPath);
  const G = loadShared();
  const auth = createAuth(db);
  const game = createGame({ db, G, dev: cfg.dev });
  const limits = {
    auth: limiter(10 * 60e3, cfg.authLimit || 30),     // cadastro/login por IP
    cmd: limiter(10e3, cfg.cmdLimit || 60),              // comandos por conta
    pub: limiter(60e3, cfg.pubLimit || 120),             // rotas públicas por IP
  };
  // limpeza de hora em hora: sessões vencidas e batalhas encerradas há mais de 30 dias
  const cleanup = setInterval(() => { auth.cleanup(); db.deleteOldBattles(Date.now() - 30 * 86400e3); }, 3600e3);
  cleanup.unref();

  const security = (res, tools) => {
    res.setHeader('Content-Security-Policy', tools ? CSP_TOOLS : CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  };
  const sendJson = (res, status, obj) => {
    const body = JSON.stringify(obj);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) });
    res.end(body);
  };
  const clientIp = (req) => {
    if (cfg.trustProxy && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim();
    return req.socket.remoteAddress || '?';
  };
  // lê o corpo JSON (até MAX_BODY). Corpo grande demais é descartado até o fim e só
  // então respondido com 413 (responder no meio do envio derrubaria a conexão do aparelho)
  const readJson = (req) => new Promise((resolve, reject) => {
    const isJson = /^application\/json\b/i.test(req.headers['content-type'] || '');
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (isJson && size <= MAX_BODY) chunks.push(c);
    });
    req.on('end', () => {
      if (!isJson) return reject(new HttpError(415, 'Envie JSON.'));
      if (size > MAX_BODY) return reject(new HttpError(413, 'Pedido grande demais.'));
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch (e) { reject(new HttpError(400, 'JSON inválido.')); }
    });
    req.on('error', reject);
  });
  const bearer = (req) => {
    const h = req.headers.authorization || '';
    return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
  };

  async function api(req, res, url) {
    const route = req.method + ' ' + url.pathname;
    if (route === 'GET /api/config') return sendJson(res, 200, { version: VERSION, dev: cfg.dev });
    if (route === 'GET /api/showcase') {
      if (!limits.pub(clientIp(req))) throw new HttpError(429, 'Muitos pedidos. Espere um pouco.');
      return sendJson(res, 200, { monsters: game.showcase() });
    }
    if (route === 'POST /api/auth/register' || route === 'POST /api/auth/login') {
      if (!limits.auth(clientIp(req))) throw new HttpError(429, 'Muitas tentativas. Espere alguns minutos.');
      const body = await readJson(req);
      const r = route.endsWith('register') ? await auth.register(body.username, body.password) : await auth.login(body.username, body.password);
      return sendJson(res, 200, { token: r.token, account: { username: r.account.username } });
    }
    if (route === 'POST /api/auth/logout') { auth.logout(bearer(req)); return sendJson(res, 200, { ok: true }); }
    // daqui em diante: só com sessão válida
    const account = auth.accountForToken(bearer(req));
    if (!account) throw new HttpError(401, 'Sessão expirada. Entre de novo.');
    if (route === 'GET /api/me') return sendJson(res, 200, { account: { username: account.username }, state: db.loadPlayer(account.id) });
    if (route === 'POST /api/cmd') {
      if (!limits.cmd(account.id)) throw new HttpError(429, 'Muitos pedidos. Espere um pouco.');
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
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Não encontrado');
      return;
    }
    security(res, tools);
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
    if (!url.pathname.startsWith('/api/')) { serveStatic(req, res, url); return; }
    security(res, false);
    try {
      await api(req, res, url);
    } catch (e) {
      if (e instanceof HttpError) sendJson(res, e.status, { ok: false, error: e.message });
      else {
        const ref = crypto.randomBytes(4).toString('hex');
        console.error('[erro ' + ref + ']', req.method, url.pathname, e);
        sendJson(res, 500, { ok: false, error: 'Erro no servidor (ref. ' + ref + ').' });
      }
    }
  });
  server.headersTimeout = 20e3;
  server.requestTimeout = 30e3;
  server.on('close', () => { clearInterval(cleanup); db.close(); });
  return { server, cfg, db, game, G };
}

if (require.main === module) {
  const cfg = parseArgs(process.argv.slice(2), process.env);
  const { server } = createServer(cfg);
  server.listen(cfg.port, cfg.host, () => {
    console.log('Beast Arena v' + VERSION + ' no ar: http://localhost:' + cfg.port + (cfg.dev ? '  (modo dev: Arena de Testes e tools/ liberados)' : ''));
    console.log('Banco: ' + cfg.dbPath);
  });
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

module.exports = { createServer, parseArgs };
