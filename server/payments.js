'use strict';
// =============================================================
// Compras com dinheiro (pacotes de cristais) — pensadas para a Google Play.
//
// O jogo vai para a Play Store como app (TWA). Na Play, item digital tem
// que ser vendido pelo Google Play Billing: o aparelho pede a compra pela
// Digital Goods API + Payment Request (js/store.js) e manda para cá o
// "purchaseToken". O SERVIDOR confere o token na Google Play (Android
// Publisher API, com uma conta de serviço) e só então entrega o pacote —
// uma única vez por token (tabela purchases, UNIQUE). Estornos e
// reembolsos (voided purchases) tiram de volta os cristais entregues
// (o saldo pode ficar negativo e bloqueia gastos até voltar a zero).
//
// Sem configuração da Play: modo de teste (servidor dev ou STORE_TEST=1)
// simula a compra sem dinheiro; fora dele, os pacotes só aparecem no app.
// Catálogo: conteudo/loja.json (id do pacote = id do produto no Play Console).
//
// Variáveis: PLAY_PACKAGE (nome do pacote Android), PLAY_SERVICE_ACCOUNT_FILE
// (JSON da conta de serviço) ou PLAY_SERVICE_ACCOUNT (o JSON em texto).
// Nenhuma dependência nova: o token OAuth é assinado aqui (RS256).
// =============================================================

const crypto = require('crypto');
const fs = require('fs');

const DAY = 86400e3;
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';

// cliente mínimo da Android Publisher API (compras de produtos e estornos)
function createPlayApi({ packageName, serviceAccount, apiBase, tokenUrl }) {
  const base = (apiBase || 'https://androidpublisher.googleapis.com').replace(/\/$/, '');
  const oauthUrl = tokenUrl || serviceAccount.token_uri || 'https://oauth2.googleapis.com/token';
  let cached = null;
  const b64u = (x) => Buffer.from(x).toString('base64url');
  async function accessToken() {
    if (cached && cached.exp > Date.now() + 60e3) return cached.token;
    const iat = Math.floor(Date.now() / 1000);
    const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = b64u(JSON.stringify({ iss: serviceAccount.client_email, scope: SCOPE, aud: oauthUrl, iat, exp: iat + 3600 }));
    const sig = crypto.createSign('RSA-SHA256').update(head + '.' + claims).sign(serviceAccount.private_key);
    const r = await fetch(oauthUrl, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + head + '.' + claims + '.' + b64u(sig),
    });
    if (!r.ok) throw new Error('Google OAuth respondeu ' + r.status);
    const j = await r.json();
    cached = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
    return cached.token;
  }
  async function call(method, path) {
    const r = await fetch(base + '/androidpublisher/v3/applications/' + encodeURIComponent(packageName) + path, {
      method, headers: { Authorization: 'Bearer ' + (await accessToken()), 'Content-Type': 'application/json' }, body: method === 'POST' ? '{}' : undefined,
    });
    const text = await r.text();
    let json = null;
    try { json = text ? JSON.parse(text) : {}; } catch (e) { json = null; }
    return { status: r.status, json };
  }
  const prod = (productId, token) => '/purchases/products/' + encodeURIComponent(productId) + '/tokens/' + encodeURIComponent(token);
  return {
    // ProductPurchase: purchaseState 0 = paga, 1 = cancelada, 2 = pendente
    product: (productId, token) => call('GET', prod(productId, token)),
    acknowledge: (productId, token) => call('POST', prod(productId, token) + ':acknowledge'),
    voided: (startTime) => call('GET', '/purchases/voidedpurchases?type=0&maxResults=1000&startTime=' + Math.floor(startTime)),
  };
}

// configuração a partir das variáveis de ambiente (ou opções de teste)
function playConfig(env, opts) {
  if (opts && opts.play) return opts.play;
  const pkg = env.PLAY_PACKAGE || env.ANDROID_PACKAGE;
  let sa = null;
  try {
    if (env.PLAY_SERVICE_ACCOUNT) sa = JSON.parse(env.PLAY_SERVICE_ACCOUNT);
    else if (env.PLAY_SERVICE_ACCOUNT_FILE) sa = JSON.parse(fs.readFileSync(env.PLAY_SERVICE_ACCOUNT_FILE, 'utf8'));
  } catch (e) { console.error('[play] conta de serviço inválida:', e.message); sa = null; }
  if (!pkg || !sa || !sa.client_email || !sa.private_key) return null;
  return { packageName: pkg, serviceAccount: sa, apiBase: env.PLAY_API_BASE || null, tokenUrl: env.PLAY_TOKEN_URL || null };
}

function createPayments(H, opts = {}) {
  const { db, fail } = H;
  const env = opts.env || process.env;
  const cfg = playConfig(env, opts);
  const play = cfg ? createPlayApi(cfg) : null;
  const testMode = !!(opts.test != null ? opts.test : H.dev || env.STORE_TEST === '1');
  const packs = () => H.C().packs || {};
  const has = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const dayOf = (t) => new Date(t).toISOString().slice(0, 10);

  // entrega um pacote (dentro da transação, no progresso p); qty > 1 só se a Play mandar
  function grantPack(p, pack, qty, reason) {
    const got = [];
    const n = Math.max(1, Math.min(10, qty || 1));
    const crystals = pack.crystals * n;
    if (crystals) { H.progress.gainCrystals(p, crystals, reason, 'bought'); got.push('+' + crystals + ' cristais'); }
    for (let i = 0; i < n; i++) if (pack.rewards) H.progress.applyRewards(p, pack.rewards, got, reason);
    if (pack.pass) {
      const now = Date.now();
      const from = p.pass && p.pass.until > now ? p.pass.until : now;
      p.pass = { until: from + pack.pass.days * n * DAY, daily: pack.pass.daily, last: p.pass && p.pass.until > now ? p.pass.last : null };
      got.push('passe até ' + dayOf(p.pass.until));
    }
    return { got, crystals };
  }
  // registra e entrega (uma vez por token); p já carregado (e gravado por quem chamou)
  function credit(p, accountId, provider, pack, token, orderId, qty) {
    const dup = db.purchaseByToken(provider, token);
    if (dup) return { already: true, status: dup.status };
    const { got, crystals } = grantPack(p, pack, qty, 'compra: ' + pack.name);
    db.insertPurchase({ accountId, provider, productId: pack.id, token, orderId, status: 'credited', grant: { crystals, rewards: pack.rewards, pass: pack.pass, qty: qty || 1 }, crystals }, Date.now());
    return { credited: pack.name, got };
  }
  const packOf = (id) => (typeof id === 'string' && has(packs(), id) ? packs()[id] : fail(404, 'Pacote desconhecido.'));

  function register(Cmd) {
    // catálogo para a tela (o preço de verdade vem da Play no aparelho)
    Cmd['store.products'] = (ctx) => {
      const p = H.need(ctx);
      return {
        play: !!play, test: testMode,
        packs: Object.values(packs()).map((k) => ({ id: k.id, name: k.name, desc: k.desc, crystals: k.crystals, bonus: k.bonus, once: k.once, pass: k.pass, price: k.price,
          bought: k.once ? db.countPurchases(ctx.account.id, k.id) > 0 : false })),
        pass: p.pass && p.pass.until > Date.now() ? { until: p.pass.until, daily: p.pass.daily, ready: p.pass.last !== dayOf(Date.now()) } : null,
      };
    };
    // passe de 30 dias: os cristais do dia
    Cmd['store.pass'] = (ctx) => {
      const p = H.need(ctx);
      const now = Date.now();
      if (!p.pass || !(p.pass.until > now)) fail(409, 'Você não tem um passe ativo.');
      if (p.pass.last === dayOf(now)) fail(409, 'Você já pegou os cristais de hoje. Volte amanhã!');
      p.pass.last = dayOf(now);
      H.progress.gainCrystals(p, p.pass.daily, 'passe: cristais do dia', 'bought');
      ctx.dirty = true;
      return { got: p.pass.daily, notes: ['Passe: +' + p.pass.daily + ' cristais.'] };
    };
    // compra simulada (sem dinheiro): só no modo de teste
    Cmd['store.test'] = (ctx, a) => {
      if (!testMode) fail(404, 'Comando desconhecido.');
      const p = H.need(ctx);
      const pack = packOf(a.product);
      if (pack.once && db.countPurchases(ctx.account.id, pack.id) > 0) fail(409, 'Esse pacote é uma vez por conta.');
      const r = credit(p, ctx.account.id, 'teste', pack, 'teste-' + H.newId(''), null, 1);
      ctx.dirty = true;
      return { credited: r.credited, notes: ['Compra de teste: ' + pack.name + ' (' + r.got.join(', ') + ')'] };
    };
    // minhas compras (para o jogador conferir)
    Cmd['store.history'] = (ctx) => ({ purchases: db.purchasesOf(ctx.account.id, 30) });
  }

  // compra feita no app: confere o token na Google Play e entrega (fora do comando: a consulta é assíncrona)
  async function verifyPlay(account, body) {
    if (!play) fail(503, 'Compras pela Google Play não estão configuradas neste servidor.');
    const pack = packOf(body.productId);
    const token = typeof body.token === 'string' && body.token.length >= 10 && body.token.length <= 1000 ? body.token : fail(400, 'Compra inválida.');
    // já entregue? (o aparelho manda de novo quando não conseguiu consumir): responde sem consultar a Google
    const known = db.purchaseByToken('play', token);
    if (known) {
      if (known.account_id !== account.id) fail(409, 'Essa compra pertence a outra conta.');
      return { already: true, status: known.status };
    }
    const r = await play.product(pack.id, token);
    if (r.status === 404 || r.status === 400 || r.status === 410) fail(400, 'A Google Play não reconhece essa compra.');
    if (r.status !== 200 || !r.json) fail(502, 'Não deu para conferir a compra agora. Tente de novo em instantes.');
    const pp = r.json;
    if (pp.purchaseState === 2) return { pending: true };
    if (pp.purchaseState !== 0) fail(409, 'Essa compra foi cancelada.');
    const out = db.tx(() => {
      const p = H.upgrade(db.loadPlayer(account.id));
      if (!p || p.phase !== 'playing') fail(409, 'Crie seu personagem antes de comprar.');
      const res = credit(p, account.id, 'play', pack, token, pp.orderId || null, pp.quantity || 1);
      if (res.already) return res;
      const notes = H.progress.check(p);
      db.savePlayer(account.id, p, Date.now());
      return Object.assign(res, { state: p, notes: ['Compra concluída: ' + pack.name + ' (' + res.got.join(', ') + ')'].concat(notes) });
    });
    // confirma na Play (sem confirmação a Google devolve o dinheiro em 3 dias); o aparelho também consome
    if (!out.already && pp.acknowledgementState === 0) play.acknowledge(pack.id, token).catch((e) => console.error('[play] confirmar compra', e.message));
    return out;
  }

  // estornos/reembolsos da Google Play: tira os cristais entregues (de hora em hora)
  async function checkVoided() {
    if (!play) return 0;
    const since = db.getKv('play.voidedSince') || Date.now() - 30 * DAY;
    const r = await play.voided(since);
    if (r.status !== 200 || !r.json) throw new Error('voidedpurchases respondeu ' + r.status);
    let n = 0;
    for (const v of r.json.voidedPurchases || []) {
      db.tx(() => {
        const pur = db.purchaseByToken('play', v.purchaseToken);
        if (!pur || pur.status === 'voided') return;
        db.setPurchaseStatus(pur.id, 'voided', Date.now(), 'estorno (motivo ' + (v.voidedReason != null ? v.voidedReason : '?') + ')');
        n++;
        if (!pur.account_id) return;
        const p = H.upgrade(db.loadPlayer(pur.account_id));
        if (!p || p.phase !== 'playing') return;
        H.progress.revokeCrystals(p, pur.crystals, 'estorno: ' + pur.product_id);
        if (pur.grant && pur.grant.pass && p.pass) p.pass.until = Math.max(Date.now(), p.pass.until - pur.grant.pass.days * (pur.grant.qty || 1) * DAY);
        db.savePlayer(pur.account_id, p, Date.now());
        H.progress.sendMail(pur.account_id, { sender: 'Beast Arena', subject: 'Compra estornada', body: 'A compra "' + pur.product_id + '" foi estornada ou reembolsada pela Google Play, então os ' + pur.crystals + ' cristais dela foram retirados da sua conta.' });
      });
    }
    db.setKv('play.voidedSince', Date.now() - 3600e3);
    return n;
  }

  return { register, verifyPlay, checkVoided, play: !!play, testMode, READ_ONLY: ['store.products', 'store.history'] };
}

module.exports = { createPayments, createPlayApi, playConfig };
