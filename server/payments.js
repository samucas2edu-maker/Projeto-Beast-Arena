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
// Lançamento (v0.39): pagamento pendente (Pix, boleto) fica guardado com a
// conta (status 'pending') e é entregue quando a Google confirmar: de hora em
// hora (checkPending), quando o aparelho manda de novo ou na hora, pelos
// avisos em tempo real da Play (RTDN, rtdn()). A confirmação na Play
// (acknowledge) fica registrada (acked) e é refeita de hora em hora até
// valer: sem ela, a Google devolve o dinheiro em 3 dias. O aviso da Play só
// diz QUAL compra mudou; o servidor sempre pergunta à Google de novo.
//
// Variáveis: PLAY_PACKAGE (nome do pacote Android), PLAY_SERVICE_ACCOUNT_FILE
// (JSON da conta de serviço) ou PLAY_SERVICE_ACCOUNT (o JSON em texto);
// PLAY_RTDN_TOKEN (segredo da URL dos avisos em tempo real, server/index.js).
// Nenhuma dependência nova: o token OAuth é assinado aqui (RS256).
// =============================================================

const crypto = require('crypto');
const fs = require('fs');

const DAY = 86400e3;
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const SEASON_REFUND = 150;          // passe premium comprado de novo na mesma temporada: vira cristais
const PENDING_DAYS = 14;            // pagamento pendente: conferido de hora em hora por até 14 dias
const ACK_DAYS = 3;                 // a Google devolve o dinheiro de compra não confirmada em 3 dias
// estados em que a assinatura ainda vale (cancelada = não renova, mas vale até o fim do período pago)
const SUB_OK = ['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED'];
const SUB_PENDING = 'SUBSCRIPTION_STATE_PENDING';
const SUB_PENDING_CANCELED = 'SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED';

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
  // registra e entrega (uma vez por token); p já carregado (e gravado por quem chamou). Compra que
  // estava pendente (Pix, boleto) é a mesma linha, que passa a entregue
  function credit(p, accountId, provider, pack, token, orderId, qty) {
    const dup = db.purchaseByToken(provider, token);
    if (dup && !(dup.status === 'pending' && dup.account_id === accountId && dup.product_id === pack.id)) return { already: true, status: dup.status };
    const { got, crystals } = grantPack(p, pack, qty, 'compra: ' + pack.name);
    const season = pack.seasonPass && p.seasonPass ? p.seasonPass.season : undefined;
    const eventPass = pack.eventPass && !crystals ? { id: pack.eventPass, n: H.events.editionNow(pack.eventPass) } : undefined;
    const grant = { crystals, rewards: pack.rewards, pass: pack.pass, qty: qty || 1, seasonPass: season, eventPass };
    let id;
    if (dup) { db.creditPending(dup.id, { orderId, grant, crystals }, Date.now()); id = dup.id; }
    else id = db.insertPurchase({ accountId, provider, productId: pack.id, token, orderId, status: 'credited', grant, crystals }, Date.now());
    return { credited: pack.name, got, id };
  }
  // pagamento ainda não aprovado (Pix, boleto): guarda com a conta para entregar quando a Google confirmar
  function recordPending(accountId, pack, token, orderId) {
    if (db.purchaseByToken('play', token)) return;
    db.insertPurchase({ accountId, provider: 'play', productId: pack.id, token, orderId: orderId || null, status: 'pending', grant: pack.subscription ? { subscription: true } : {} }, Date.now());
  }
  // confirma na Play e registra (sem confirmação a Google devolve o dinheiro em 3 dias; retryAcks tenta de novo)
  async function ackProduct(pack, token, id) {
    try {
      const r = await play.acknowledge(pack.id, token);
      if (r.status >= 200 && r.status < 300) db.setPurchaseAcked(id, Date.now());
      else console.error('[play] confirmar compra: a Google respondeu ' + r.status);
    } catch (e) { console.error('[play] confirmar compra', e.message); }
  }
  async function ackSub(pack, token, id) {
    try {
      const r = await play.ackSubscription(pack.id, token);
      if (r.status >= 200 && r.status < 300) db.setPurchaseAcked(id, Date.now());
      else console.error('[play] confirmar assinatura: a Google respondeu ' + r.status);
    } catch (e) { console.error('[play] confirmar assinatura', e.message); }
  }
  const packOf = (id) => (typeof id === 'string' && has(packs(), id) ? packs()[id] : fail(404, 'Pacote desconhecido.'));

  function register(Cmd) {
    // catálogo para a tela (o preço de verdade vem da Play no aparelho)
    Cmd['store.products'] = (ctx) => {
      const p = H.need(ctx);
      // pagamentos esperando a aprovação da Google (Pix, boleto): o pacote fica "pendente" (a Play também não
      // deixa comprar de novo o que está pendente; no pacote "uma vez por conta", evita pagar duas vezes)
      const pend = db.pendingOf(ctx.account.id, Date.now() - PENDING_DAYS * DAY);
      return {
        play: !!play, test: testMode,
        packs: Object.values(packs()).map((k) => ({ id: k.id, name: k.name, desc: k.desc, crystals: k.crystals, bonus: k.bonus, once: k.once, pass: k.pass, price: k.price,
          seasonPass: k.seasonPass || undefined, subscription: k.subscription || undefined, eventPass: k.eventPass || undefined,
          inactive: k.eventPass ? !H.events.isActive(k.eventPass) : undefined,
          bought: k.once ? db.countPurchases(ctx.account.id, k.id) > 0 : k.seasonPass ? !!(p.seasonPass && p.seasonPass.premium && H.season.current() && p.seasonPass.season === H.season.current().n)
            : k.eventPass ? H.events.premiumOn(p, k.eventPass) : false,
          waiting: pend.some((r) => r.product_id === k.id) || undefined })),
        pass: p.pass && p.pass.until > Date.now() ? { until: p.pass.until, daily: p.pass.daily, ready: p.pass.last !== dayOf(Date.now()) } : null,
        sub: G.subActive(p, Date.now()) ? { until: p.sub.until, product: p.sub.product } : null,
        pending: pend.map((r) => ({ product: r.product_id, name: has(packs(), r.product_id) ? packs()[r.product_id].name : r.product_id, since: r.created })),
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
    if (known && known.product_id !== pack.id) fail(409, 'Essa compra é de outro produto.');
    // assinatura: sempre pergunta à Google (a renovação mantém o mesmo token)
    if (pack.subscription) return verifySub(account, pack, token, known);
    // já entregue? (o aparelho manda de novo quando não conseguiu consumir): responde sem consultar a Google.
    // Pendente: pergunta de novo (o Pix ou o boleto pode ter sido aprovado)
    if (known && known.status !== 'pending') return { already: true, status: known.status };
    const r = await play.product(pack.id, token);
    if (r.status === 404 || r.status === 400 || r.status === 410) fail(400, 'A Google Play não reconhece essa compra.');
    if (r.status !== 200 || !r.json) fail(502, 'Não deu para conferir a compra agora. Tente de novo em instantes.');
    const pp = r.json;
    if (pp.purchaseState === 2) {
      recordPending(account.id, pack, token, pp.orderId);
      return { pending: true };
    }
    if (pp.purchaseState !== 0) {
      if (known) db.setPurchaseStatus(known.id, 'canceled', Date.now(), 'cancelada na Google Play');
      fail(409, 'Essa compra foi cancelada.');
    }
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
    if (!out.already) {
      if (pp.acknowledgementState === 0) ackProduct(pack, token, out.id);
      else db.setPurchaseAcked(out.id, Date.now());
    }
    delete out.id;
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
  // liga a assinatura na conta (dentro da transação de quem chama); a linha pendente passa a entregue
  function activateSub(p, accountId, pack, token, st) {
    const row = db.purchaseByToken('play', token);
    const first = !row || row.status === 'pending';
    if (!row) db.insertPurchase({ accountId, provider: 'play', productId: pack.id, token, orderId: st.sp.latestOrderId || null, status: 'credited', grant: { subscription: true } }, Date.now());
    else if (row.status === 'pending') db.creditPending(row.id, { orderId: st.sp.latestOrderId || null, grant: { subscription: true }, crystals: 0 }, Date.now());
    // um token antigo não apaga outra assinatura que ainda vale por mais tempo
    const now = Date.now();
    if (!G.subActive(p, now) || p.sub.token === token || st.until >= p.sub.until) setSub(p, pack, st.until, token);
    return first;
  }
  // o aparelho manda o token ao comprar e a cada abertura do jogo (known: já registrado nesta conta)
  async function verifySub(account, pack, token, known) {
    const st = await subState(pack, token);
    const state = st.sp.subscriptionState;
    // primeiro pagamento ainda não aprovado (Pix, boleto): guarda e espera a Google
    if (state === SUB_PENDING && (!known || known.status === 'pending')) {
      recordPending(account.id, pack, token, st.sp.latestOrderId);
      return { pending: true, subscription: true };
    }
    if (!st.active && (!known || known.status === 'pending')) {
      if (known && state === SUB_PENDING_CANCELED) db.setPurchaseStatus(known.id, 'canceled', Date.now(), 'pagamento pendente cancelado');
      fail(409, 'Essa assinatura não está ativa.');
    }
    const out = db.tx(() => {
      const p = H.upgrade(db.loadPlayer(account.id));
      if (!p || p.phase !== 'playing') fail(409, 'Crie seu personagem antes de assinar.');
      const first = activateSub(p, account.id, pack, token, st);
      const now = Date.now();
      const note = G.subActive(p, now) ? 'Assinatura ativa até ' + dayOf(p.sub.until) + '.' : 'Essa assinatura não está mais ativa.';
      const notes = H.progress.check(p);
      db.savePlayer(account.id, p, now);
      return Object.assign(first ? { credited: pack.name } : { already: true }, { subscription: true, state: p, notes: [note].concat(notes) });
    });
    const row = db.purchaseByToken('play', token);
    if (st.sp.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING') ackSub(pack, token, row.id);
    else if (row && !row.acked && st.sp.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED') db.setPurchaseAcked(row.id, Date.now());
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

  // pagamentos pendentes (Pix, boleto): pergunta à Google e entrega o que foi aprovado, mesmo com o
  // jogador fora do jogo (ele recebe uma carta). De hora em hora, ou só um token (aviso da Play)
  async function checkPending(onlyToken) {
    if (!play) return 0;
    const rows = onlyToken ? [db.purchaseByToken('play', onlyToken)].filter((r) => r && r.status === 'pending')
      : db.pendingPurchases('play', Date.now() - PENDING_DAYS * DAY);
    let n = 0;
    for (const pur of rows) {
      if (!has(packs(), pur.product_id)) continue;
      if (!pur.account_id) { db.setPurchaseStatus(pur.id, 'canceled', Date.now(), 'conta excluída'); continue; }
      try { if (await settlePending(packs()[pur.product_id], pur)) n++; }
      catch (e) { console.error('[play] pagamento pendente ' + pur.id, e.message); }
    }
    return n;
  }
  async function settlePending(pack, pur) {
    const mail = (subject, text) => H.progress.sendMail(pur.account_id, { sender: 'Beast Arena', subject, body: text });
    const cancel = (note) => {
      db.setPurchaseStatus(pur.id, 'canceled', Date.now(), note);
      mail('Pagamento não concluído', 'A compra "' + pack.name + '" foi cancelada pela Google Play antes de o pagamento ser aprovado, então nada foi entregue.');
      return false;
    };
    if (pack.subscription) {
      let st;
      try { st = await subState(pack, pur.token); } catch (e) { if (e.status === 400) return cancel('a Google não reconhece'); throw e; }
      if (st.sp.subscriptionState === SUB_PENDING) return false;
      if (!st.active) return cancel(st.sp.subscriptionState === SUB_PENDING_CANCELED ? 'pagamento pendente cancelado' : 'assinatura não ativa');
      const ok = db.tx(() => {
        const p = H.upgrade(db.loadPlayer(pur.account_id));
        if (!p || p.phase !== 'playing') return false;
        activateSub(p, pur.account_id, pack, pur.token, st);
        db.savePlayer(pur.account_id, p, Date.now());
        return true;
      });
      if (!ok) return false;
      mail('Pagamento confirmado', 'O pagamento de "' + pack.name + '" foi aprovado pela Google Play. A assinatura vale até ' + dayOf(st.until) + '.');
      if (st.sp.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING') await ackSub(pack, pur.token, pur.id);
      else db.setPurchaseAcked(pur.id, Date.now());
      return true;
    }
    const r = await play.product(pack.id, pur.token);
    if (r.status === 404 || r.status === 400 || r.status === 410) return cancel('a Google não reconhece');
    if (r.status !== 200 || !r.json) throw new Error('a Google respondeu ' + r.status);
    const pp = r.json;
    if (pp.purchaseState === 2) return false;
    if (pp.purchaseState !== 0) return cancel('cancelada na Google Play');
    const res = db.tx(() => {
      const p = H.upgrade(db.loadPlayer(pur.account_id));
      if (!p || p.phase !== 'playing') return null;
      const c = credit(p, pur.account_id, 'play', pack, pur.token, pp.orderId || null, pp.quantity || 1);
      if (c.already) return null;
      H.progress.check(p);
      db.savePlayer(pur.account_id, p, Date.now());
      return c;
    });
    if (!res) return false;
    mail('Pagamento confirmado', 'O pagamento de "' + pack.name + '" foi aprovado pela Google Play e já está na sua conta: ' + res.got.join(', ') + '.');
    if (pp.acknowledgementState === 0) await ackProduct(pack, pur.token, res.id);
    else db.setPurchaseAcked(res.id, Date.now());
    return true;
  }

  // de hora em hora: compras entregues nos últimos 3 dias que a Play ainda não confirmou (a rede caiu na hora)
  async function retryAcks() {
    if (!play) return 0;
    let n = 0;
    for (const pur of db.unackedPurchases('play', Date.now() - ACK_DAYS * DAY)) {
      if (!has(packs(), pur.product_id)) continue;
      const pack = packs()[pur.product_id];
      try {
        if (pack.subscription) {
          const r = await play.subscription(pur.token);
          if (r.status !== 200 || !r.json) continue;
          if (r.json.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED') db.setPurchaseAcked(pur.id, Date.now());
          else await ackSub(pack, pur.token, pur.id);
        } else {
          const r = await play.product(pack.id, pur.token);
          if (r.status !== 200 || !r.json) continue;
          // consumida no aparelho também conta como confirmada
          if (r.json.acknowledgementState === 1 || r.json.consumptionState === 1) db.setPurchaseAcked(pur.id, Date.now());
          else await ackProduct(pack, pur.token, pur.id);
        }
        if (db.purchaseByToken('play', pur.token).acked) n++;
      } catch (e) { console.error('[play] confirmar de novo ' + pur.id, e.message); }
    }
    return n;
  }

  // um estorno/reembolso: tira o que a compra entregou (a assinatura revogada se resolve perguntando à Google)
  async function voidOne(v, note) {
    const pur = db.purchaseByToken('play', v.purchaseToken);
    if (!pur) return 0;
    if (pur.grant && pur.grant.subscription) {
      if (!pur.account_id || !has(packs(), pur.product_id) || pur.status !== 'credited') return 0;
      return (await recheckSub(packs()[pur.product_id], pur)) ? 1 : 0;
    }
    if (pur.status !== 'credited') {
      // pendente que nunca foi entregue: só deixa de esperar
      if (pur.status === 'pending') db.setPurchaseStatus(pur.id, 'canceled', Date.now(), 'estornada antes de aprovada');
      return 0;
    }
    return db.tx(() => {
      const cur = db.purchaseByToken('play', v.purchaseToken);
      if (!cur || cur.status !== 'credited') return 0;
      db.setPurchaseStatus(cur.id, 'voided', Date.now(), note || 'estorno (motivo ' + (v.voidedReason != null ? v.voidedReason : '?') + ')');
      if (!cur.account_id) return 1;
      const p = H.upgrade(db.loadPlayer(cur.account_id));
      if (!p || p.phase !== 'playing') return 1;
      H.progress.revokeCrystals(p, cur.crystals, 'estorno: ' + cur.product_id);
      if (cur.grant && cur.grant.pass && p.pass) p.pass.until = Math.max(Date.now(), p.pass.until - cur.grant.pass.days * (cur.grant.qty || 1) * DAY);
      if (cur.grant && cur.grant.seasonPass && p.seasonPass && p.seasonPass.season === cur.grant.seasonPass && !cur.crystals) p.seasonPass.premium = false;
      const ep = cur.grant && cur.grant.eventPass;
      if (ep && p.events && p.events[ep.id] && p.events[ep.id].n === ep.n) p.events[ep.id].premium = false;
      db.savePlayer(cur.account_id, p, Date.now());
      H.progress.sendMail(cur.account_id, { sender: 'Beast Arena', subject: 'Compra estornada', body: 'A compra "' + cur.product_id + '" foi estornada ou reembolsada pela Google Play, então os ' + cur.crystals + ' cristais dela foram retirados da sua conta.' });
      return 1;
    });
  }
  // estornos/reembolsos da Google Play: tira os cristais entregues (de hora em hora)
  async function checkVoided() {
    if (!play) return 0;
    const since = db.getKv('play.voidedSince') || Date.now() - 30 * DAY;
    const r = await play.voided(since);
    if (r.status !== 200 || !r.json) throw new Error('voidedpurchases respondeu ' + r.status);
    let n = 0;
    const seen = new Set();
    for (const v of r.json.voidedPurchases || []) {
      if (!v || typeof v.purchaseToken !== 'string' || seen.has(v.purchaseToken)) continue;
      seen.add(v.purchaseToken);
      n += await voidOne(v);
    }
    db.setKv('play.voidedSince', Date.now() - 3600e3);
    return n;
  }

  // aviso em tempo real da Google Play (RTDN, pelo Pub/Sub; rota em server/index.js). O aviso só diz QUAL
  // compra mudou: tudo é conferido de novo na Google. Compra que o aparelho ainda não mandou fica para ele
  // (sem a conta não há a quem entregar; sem confirmação, a Google devolve o dinheiro)
  async function rtdn(msg) {
    if (!play) return { ignored: 'play desligada' };
    if (!msg || typeof msg !== 'object') return { ignored: 'aviso inválido' };
    if (msg.packageName && msg.packageName !== cfg.packageName) return { ignored: 'outro app' };
    if (msg.testNotification) { console.log('[play] aviso de teste da Google Play recebido'); return { test: true }; }
    const one = msg.oneTimeProductNotification, sub = msg.subscriptionNotification, voided = msg.voidedPurchaseNotification;
    const token = (one || sub || voided || {}).purchaseToken;
    if (typeof token !== 'string' || token.length < 10 || token.length > 1000) return { ignored: 'sem compra' };
    const pur = db.purchaseByToken('play', token);
    if (!pur) return { ignored: 'compra desconhecida' };
    if (voided) return { voided: await voidOne({ purchaseToken: token }, 'estorno (aviso da Play' + (voided.refundType === 2 ? ', parcial' : '') + ')') };
    if (pur.status === 'pending') return { settled: await checkPending(token) };
    if (sub && pur.status === 'credited' && pur.grant && pur.grant.subscription && has(packs(), pur.product_id)) {
      return { rechecked: (await recheckSub(packs()[pur.product_id], pur)) ? 1 : 0 };
    }
    return { ok: true };
  }

  return { register, verifyPlay, checkVoided, refreshSubs, checkPending, retryAcks, rtdn, play: !!play, testMode, READ_ONLY: ['store.products', 'store.history'] };
}

module.exports = { createPayments, createPlayApi, playConfig };
