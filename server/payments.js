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
const SEASON_REFUND = 150;          // passe premium comprado de novo na mesma temporada: vira cristais
// estados em que a assinatura ainda vale (cancelada = não renova, mas vale até o fim do período pago)
const SUB_OK = ['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED'];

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
    // SubscriptionPurchaseV2: subscriptionState, lineItems[].expiryTime (a renovação mantém o mesmo token)
    subscription: (token) => call('GET', '/purchases/subscriptionsv2/tokens/' + encodeURIComponent(token)),
    ackSubscription: (productId, token) => call('POST', '/purchases/subscriptions/' + encodeURIComponent(productId) + '/tokens/' + encodeURIComponent(token) + ':acknowledge'),
    // type=1: produtos e assinaturas
    voided: (startTime) => call('GET', '/purchases/voidedpurchases?type=1&maxResults=1000&startTime=' + Math.floor(startTime)),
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
  const { db, fail, G } = H;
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
    // Passe de Temporada premium: uma vez por temporada (comprou de novo: vira cristais)
    let refund = 0;
    if (pack.seasonPass) {
      if (H.season.unlockPremium(p)) got.push('Passe de Temporada premium liberado');
      else { refund = SEASON_REFUND; H.progress.gainCrystals(p, refund, 'passe já liberado: compensação', 'bought'); got.push('+' + refund + ' cristais (o passe desta temporada já estava liberado)'); }
    }
    // premium de um evento (v0.31): uma vez por edição; já liberado ou fora da data, vira cristais
    if (pack.eventPass) {
      if (H.events.unlockPremium(p, pack.eventPass)) got.push(pack.name + ' liberado');
      else { refund += SEASON_REFUND; H.progress.gainCrystals(p, SEASON_REFUND, 'premium do evento já liberado (ou fora da data): compensação', 'bought'); got.push('+' + SEASON_REFUND + ' cristais (o premium deste evento já estava liberado ou o evento acabou)'); }
    }
    return { got, crystals: crystals + refund };
  }
  // assinatura: p.sub = { until, product, token } (conferida na Google; o modo de teste só simula)
  function setSub(p, pack, until, token) {
    p.sub = { until, product: pack.id, token, checked: Date.now() };
    return 'Assinatura ativa até ' + dayOf(until) + '.';
  }
  // registra e entrega (uma vez por token); p já carregado (e gravado por quem chamou)
  function credit(p, accountId, provider, pack, token, orderId, qty) {
    const dup = db.purchaseByToken(provider, token);
    if (dup) return { already: true, status: dup.status };
    const { got, crystals } = grantPack(p, pack, qty, 'compra: ' + pack.name);
    const season = pack.seasonPass && p.seasonPass ? p.seasonPass.season : undefined;
    const eventPass = pack.eventPass && !crystals ? { id: pack.eventPass, n: H.events.editionNow(pack.eventPass) } : undefined;
    db.insertPurchase({ accountId, provider, productId: pack.id, token, orderId, status: 'credited', grant: { crystals, rewards: pack.rewards, pass: pack.pass, qty: qty || 1, seasonPass: season, eventPass }, crystals }, Date.now());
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
          seasonPass: k.seasonPass || undefined, subscription: k.subscription || undefined, eventPass: k.eventPass || undefined,
          inactive: k.eventPass ? !H.events.isActive(k.eventPass) : undefined,
          bought: k.once ? db.countPurchases(ctx.account.id, k.id) > 0 : k.seasonPass ? !!(p.seasonPass && p.seasonPass.premium && H.season.current() && p.seasonPass.season === H.season.current().n)
            : k.eventPass ? H.events.premiumOn(p, k.eventPass) : false })),
        pass: p.pass && p.pass.until > Date.now() ? { until: p.pass.until, daily: p.pass.daily, ready: p.pass.last !== dayOf(Date.now()) } : null,
        sub: G.subActive(p, Date.now()) ? { until: p.sub.until, product: p.sub.product } : null,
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
      if (pack.subscription) {
        const now = Date.now();
        const token = 'teste-' + H.newId('');
        db.insertPurchase({ accountId: ctx.account.id, provider: 'teste', productId: pack.id, token, status: 'credited', grant: { subscription: true } }, now);
        const note = setSub(p, pack, Math.max(now, (p.sub && p.sub.until) || 0) + pack.subscription.days * DAY, token);
        ctx.dirty = true;
        return { credited: pack.name, notes: ['Compra de teste: ' + pack.name + '. ' + note] };
      }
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
    const known = db.purchaseByToken('play', token);
    if (known && known.account_id !== account.id) fail(409, 'Essa compra pertence a outra conta.');
    // assinatura: sempre pergunta à Google (a renovação mantém o mesmo token)
    if (pack.subscription) return verifySub(account, pack, token, known);
    // já entregue? (o aparelho manda de novo quando não conseguiu consumir): responde sem consultar a Google
    if (known) return { already: true, status: known.status };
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

  // assinatura na Google Play: estado e validade de um token (a renovação mantém o mesmo token)
  async function subState(pack, token) {
    const r = await play.subscription(token);
    if (r.status === 404 || r.status === 400 || r.status === 410) fail(400, 'A Google Play não reconhece essa assinatura.');
    if (r.status !== 200 || !r.json) fail(502, 'Não deu para conferir a assinatura agora. Tente de novo em instantes.');
    const sp = r.json;
    const item = (sp.lineItems || []).find((li) => li.productId === pack.id);
    if (!item) fail(400, 'Essa compra não é desta assinatura.');
    const exp = Date.parse(item.expiryTime);
    const now = Date.now();
    const active = SUB_OK.includes(sp.subscriptionState) && exp > now;
    return { sp, active, until: active ? exp : Math.min(Number.isFinite(exp) ? exp : now, now) };
  }
  // o aparelho manda o token ao comprar e a cada abertura do jogo (known: já registrado nesta conta)
  async function verifySub(account, pack, token, known) {
    const st = await subState(pack, token);
    if (!st.active && !known) fail(409, 'Essa assinatura não está ativa.');
    const out = db.tx(() => {
      const p = H.upgrade(db.loadPlayer(account.id));
      if (!p || p.phase !== 'playing') fail(409, 'Crie seu personagem antes de assinar.');
      const first = !db.purchaseByToken('play', token);
      if (first) db.insertPurchase({ accountId: account.id, provider: 'play', productId: pack.id, token, orderId: st.sp.latestOrderId || null, status: 'credited', grant: { subscription: true } }, Date.now());
      // um token antigo não apaga outra assinatura que ainda vale por mais tempo
      const now = Date.now();
      if (!G.subActive(p, now) || p.sub.token === token || st.until >= p.sub.until) setSub(p, pack, st.until, token);
      const note = G.subActive(p, now) ? 'Assinatura ativa até ' + dayOf(p.sub.until) + '.' : 'Essa assinatura não está mais ativa.';
      const notes = H.progress.check(p);
      db.savePlayer(account.id, p, now);
      return Object.assign(first ? { credited: pack.name } : { already: true }, { subscription: true, state: p, notes: [note].concat(notes) });
    });
    if (st.sp.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING') play.ackSubscription(pack.id, token).catch((e) => console.error('[play] confirmar assinatura', e.message));
    return out;
  }
  // de hora em hora: reconfere as assinaturas perto de vencer (ou vencidas há pouco) — renovou? foi cancelada?
  async function refreshSubs() {
    if (!play) return 0;
    let n = 0;
    for (const pack of Object.values(packs()).filter((k) => k.subscription)) {
      for (const pur of db.purchasesOfProduct('play', pack.id)) {
        const now = Date.now();
        const p0 = pur.account_id ? db.loadPlayer(pur.account_id) : null;
        if (!p0 || !p0.sub || p0.sub.token !== pur.token) continue;
        if (p0.sub.until > now + DAY || p0.sub.until < now - 7 * DAY || (p0.sub.checked && now - p0.sub.checked < 3600e3)) continue;
        if (await recheckSub(pack, pur)) n++;
      }
    }
    return n;
  }
  // pergunta à Google como está a assinatura e grava a validade (só se ainda for a assinatura em uso)
  async function recheckSub(pack, pur) {
    let st;
    try { st = await subState(pack, pur.token); } catch (e) { return false; }
    return db.tx(() => {
      const p = H.upgrade(db.loadPlayer(pur.account_id));
      if (!p || !p.sub || p.sub.token !== pur.token) return false;
      p.sub.until = st.until;
      p.sub.checked = Date.now();
      db.savePlayer(pur.account_id, p, Date.now());
      return true;
    });
  }

  // estornos/reembolsos da Google Play: tira os cristais entregues (de hora em hora)
  async function checkVoided() {
    if (!play) return 0;
    const since = db.getKv('play.voidedSince') || Date.now() - 30 * DAY;
    const r = await play.voided(since);
    if (r.status !== 200 || !r.json) throw new Error('voidedpurchases respondeu ' + r.status);
    let n = 0;
    const subs = [];
    for (const v of r.json.voidedPurchases || []) {
      // assinatura estornada: a Google diz se ela foi revogada (o token segue o mesmo nas renovações)
      const sub = db.purchaseByToken('play', v.purchaseToken);
      if (sub && sub.grant && sub.grant.subscription) {
        if (sub.account_id && has(packs(), sub.product_id) && !subs.includes(sub.token)) subs.push(sub.token);
        continue;
      }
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
        if (pur.grant && pur.grant.seasonPass && p.seasonPass && p.seasonPass.season === pur.grant.seasonPass && !pur.crystals) p.seasonPass.premium = false;
        const ep = pur.grant && pur.grant.eventPass;
        if (ep && p.events && p.events[ep.id] && p.events[ep.id].n === ep.n) p.events[ep.id].premium = false;
        db.savePlayer(pur.account_id, p, Date.now());
        H.progress.sendMail(pur.account_id, { sender: 'Beast Arena', subject: 'Compra estornada', body: 'A compra "' + pur.product_id + '" foi estornada ou reembolsada pela Google Play, então os ' + pur.crystals + ' cristais dela foram retirados da sua conta.' });
      });
    }
    for (const token of subs) {
      const pur = db.purchaseByToken('play', token);
      if (await recheckSub(packs()[pur.product_id], pur)) n++;
    }
    db.setKv('play.voidedSince', Date.now() - 3600e3);
    return n;
  }

  return { register, verifyPlay, checkVoided, refreshSubs, play: !!play, testMode, READ_ONLY: ['store.products', 'store.history'] };
}

module.exports = { createPayments, createPlayApi, playConfig };
