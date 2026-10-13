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
const VOIDED_BACK = 30 * DAY - 3600e3; // estornos: a Google não aceita startTime de mais de 30 dias atrás
// o segundo pacote de uma compra por conta (v0.51): não é entregue nem confirmado na Play, que devolve o dinheiro
const ONCE_TEXT = (pack) => 'O "' + pack.name + '" é de uma compra por conta e você já tem o seu: esta compra não foi entregue, e a Google Play devolve o dinheiro em até 3 dias.';
// a Loja em destaque (v0.47): "Mais comprado" = o pacote com mais compradores diferentes nos últimos 30 dias (com pelo
// menos 3; as contas ficam no servidor, a tela só recebe o selo); até 4 ofertas giram no canto do mapa
const BEST_DAYS = 30, BEST_MIN = 3, SALES_MS = 10 * 60e3, FEATURED_MAX = 4;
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
    // reembolso pedido pela equipe (v0.51): a Google devolve o dinheiro do pedido e, com revoke, encerra o acesso na hora
    // (a assinatura para de renovar). Precisa da permissão "Gerenciar pedidos e assinaturas" da conta de serviço
    refund: (orderId) => call('POST', '/orders/' + encodeURIComponent(orderId) + ':refund?revoke=true'),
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
  let sales = null;   // { t, best: [ids] } (v0.47: "Mais comprado"; refeito a cada 10 min ou depois de uma compra)

  // promoção do pacote valendo na hora t (v0.47: conteudo/loja.json › promo; null fora da data)
  const promoAt = (pack, t) => (pack.promo && t >= pack.promo.startAt && t < pack.promo.endAt ? pack.promo : null);
  // entrega um pacote (dentro da transação, no progresso p); qty > 1 só se a Play mandar. boughtAt: a hora da compra
  // (a da Google Play; a promoção vale para quem comprou na data dela, mesmo com o Pix aprovado depois)
  function grantPack(p, pack, qty, reason, boughtAt) {
    const got = [];
    const n = Math.max(1, Math.min(10, qty || 1));
    // given (v0.51): o que os prêmios do pacote e da promoção entregaram de fato (o estorno tira exatamente isso)
    const given = {};
    let crystals = pack.crystals * n;
    if (crystals) { H.progress.gainCrystals(p, crystals, reason, 'bought'); got.push('+' + crystals + ' cristais'); }
    for (let i = 0; i < n; i++) if (pack.rewards) H.progress.applyRewards(p, pack.rewards, got, reason, given);
    // a promoção: os cristais a mais contam na compra (um estorno tira também); o resto, no formato de sempre
    const promo = promoAt(pack, boughtAt || Date.now());
    let promoCrystals = 0;
    if (promo) {
      const ex = promo.extra;
      if (ex.crystals) { promoCrystals = ex.crystals * n; H.progress.gainCrystals(p, promoCrystals, 'promoção: ' + promo.name, 'bought'); crystals += promoCrystals; got.push('+' + promoCrystals + ' cristais da promoção'); }
      const rest = Object.assign({}, ex);
      delete rest.crystals;
      if (Object.keys(rest).length) for (let i = 0; i < n; i++) H.progress.applyRewards(p, rest, got, 'promoção: ' + promo.name, given);
    }
    if (pack.pass) {
      const now = Date.now();
      const from = p.pass && p.pass.until > now ? p.pass.until : now;
      p.pass = { until: from + pack.pass.days * n * DAY, daily: pack.pass.daily, last: p.pass && p.pass.until > now ? p.pass.last : null };
      got.push('passe até ' + dayOf(p.pass.until));
    }
    // Passe de Temporada premium: uma vez por temporada (comprou de novo: vira cristais)
    let refund = 0, unlocked = false;
    if (pack.seasonPass) {
      if (H.season.unlockPremium(p)) { unlocked = true; got.push('Passe de Temporada premium liberado'); }
      else { refund = SEASON_REFUND; H.progress.gainCrystals(p, refund, 'passe já liberado: compensação', 'bought'); got.push('+' + refund + ' cristais (o passe desta temporada já estava liberado)'); }
    }
    // premium de um evento (v0.31): uma vez por edição; já liberado ou fora da data, vira cristais
    if (pack.eventPass) {
      if (H.events.unlockPremium(p, pack.eventPass)) { unlocked = true; got.push(pack.name + ' liberado'); }
      else { refund += SEASON_REFUND; H.progress.gainCrystals(p, SEASON_REFUND, 'premium do evento já liberado (ou fora da data): compensação', 'bought'); got.push('+' + SEASON_REFUND + ' cristais (o premium deste evento já estava liberado ou o evento acabou)'); }
    }
    return { got, crystals: crystals + refund, refund, promo: promo ? promo.name : undefined, promoCrystals, given, unlocked };
  }
  // assinatura: p.sub = { until, product, token } (conferida na Google; o modo de teste só simula)
  function setSub(p, pack, until, token) {
    p.sub = { until, product: pack.id, token, checked: Date.now() };
    return 'Assinatura ativa até ' + dayOf(until) + '.';
  }
  // registra e entrega (uma vez por token); p já carregado (e gravado por quem chamou). Compra que
  // estava pendente (Pix, boleto) é a mesma linha, que passa a entregue
  function credit(p, accountId, provider, pack, token, orderId, qty, boughtAt) {
    const dup = db.purchaseByToken(provider, token);
    if (dup && !(dup.status === 'pending' && dup.account_id === accountId && dup.product_id === pack.id)) return { already: true, status: dup.status };
    // (v0.51) pacote de uma compra por conta: o segundo não é entregue (sem a confirmação, a Google devolve o dinheiro)
    if (pack.once && db.countPurchases(accountId, pack.id) > 0) return { once: true };
    const { got, crystals, refund, promo, promoCrystals, given, unlocked } = grantPack(p, pack, qty, 'compra: ' + pack.name, boughtAt);
    const season = pack.seasonPass && p.seasonPass ? p.seasonPass.season : undefined;
    const eventPass = pack.eventPass && !refund ? { id: pack.eventPass, n: H.events.editionNow(pack.eventPass) } : undefined;
    // promoCrystals: os cristais da promoção (o estorno separa o que era compensação do passe já liberado)
    // given e unlocked (v0.51): o que os prêmios entregaram de fato e se esta compra liberou o premium (o estorno tira tudo)
    const grant = { crystals, rewards: pack.rewards, pass: pack.pass, qty: qty || 1, seasonPass: season, eventPass, promo, promoCrystals: promoCrystals || undefined,
      given: Object.keys(given).length ? given : undefined, unlocked: unlocked || undefined, at: Date.now() };
    sales = null;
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

  // ---------------- a vitrine (v0.47, pedido do dono do jogo: a loja mais à vista e as ofertas mais atraentes) ----------------
  // Todo selo que a tela mostra sai daqui, das regras e das compras de verdade (nada de selo inventado): o bônus de
  // cristais, o "% de valor" (conteudo/loja.json › value, pela conta do PLAY_STORE.md), o melhor preço por cristal, o
  // "Mais comprado" (compradores diferentes), o prazo (o fim do evento, da temporada ou da promoção) e o que vem
  const crystalOnly = (k) => k.crystals > 0 && !k.rewards && !k.pass && !k.seasonPass && !k.subscription && !k.eventPass && !k.once;
  function bestSellers(now) {
    if (sales && now - sales.t < SALES_MS) return sales.best;
    // em produção só as compras da Google Play; no modo de teste, as de teste também
    const rows = db.salesSince(now - BEST_DAYS * DAY, testMode ? ['play', 'teste'] : ['play']).filter((r) => has(packs(), r.product_id));
    const top = rows.reduce((m, r) => Math.max(m, r.n), 0);
    sales = { t: now, best: top >= BEST_MIN ? rows.filter((r) => r.n === top).map((r) => r.product_id) : [] };
    return sales.best;
  }
  // soma prêmios no formato de sempre (o que vem num pacote ou numa trilha premium inteira)
  function addRw(acc, r) {
    if (!r) return acc;
    for (const k of ['gold', 'crystals', 'dna', 'energy']) if (r[k]) acc[k] = (acc[k] || 0) + r[k];
    for (const k of ['items', 'potions']) if (r[k]) { acc[k] = acc[k] || {}; for (const [id, n] of Object.entries(r[k])) acc[k][id] = (acc[k][id] || 0) + n; }
    for (const k of ['titles', 'cosmetics']) if (r[k]) { acc[k] = acc[k] || []; for (const x of r[k]) if (!acc[k].includes(x)) acc[k].push(x); }
    return acc;
  }
  // o que vem no pacote: os prêmios (somados, com as trilhas premium inteiras) e o que não é prêmio (perks)
  function contentsOf(k) {
    const rw = {}, perks = [];
    if (k.crystals) rw.crystals = k.crystals;
    addRw(rw, k.rewards);
    if (k.pass) perks.push('+' + k.pass.daily + ' cristais por dia durante ' + k.pass.days + ' dias (' + (k.pass.daily * k.pass.days) + ' no total), pegos na Loja');
    if (k.seasonPass) {
      const c = H.C().pass, tiers = c ? c.tiers.filter((t) => t.premium) : [];
      for (const t of tiers) addRw(rw, t.premium);
      perks.push('A trilha premium do Passe de Temporada: ' + tiers.length + ' prêmios a mais, um por nível (somados aqui)');
      perks.push('+' + Math.round(G.PAID_XP.pass * 100) + '% de XP para os monstros e as profissões até o fim da temporada');
    }
    if (k.eventPass && has(H.C().events, k.eventPass)) {
      const ev = H.C().events[k.eventPass], tiers = ev.tiers.filter((t) => t.premium);
      for (const t of tiers) addRw(rw, t.premium);
      perks.push('A trilha premium do ' + ev.name + ': ' + tiers.length + ' prêmios a mais (somados aqui), nesta edição');
    }
    if (k.subscription) {
      perks.push('+' + Math.round(G.PAID_XP.sub * 100) + '% de XP para os monstros e as profissões');
      perks.push('Energia máxima ' + G.ENERGY.sub.max + ' (em vez de ' + G.ENERGY.max + '), recuperando ' + Math.round((G.ENERGY.sub.regenMult - 1) * 100) + '% mais rápido');
      perks.push('Viagem rápida grátis');
      perks.push('+' + G.SUBSCRIPTION.dailyCrystals + ' cristais na recompensa diária');
      perks.push('O Nome de Assinante (a cor do seu nome no mundo)');
      perks.push('Renova sozinha a cada ' + k.subscription.days + ' dias pela Google Play; cancele quando quiser');
    }
    return { rewards: rw, perks };
  }

  function register(Cmd) {
    // catálogo para a tela (o preço de verdade vem da Play no aparelho)
    Cmd['store.products'] = (ctx) => {
      const p = H.need(ctx);
      const now = Date.now();
      // pagamentos esperando a aprovação da Google (Pix, boleto): o pacote fica "pendente" (a Play também não
      // deixa comprar de novo o que está pendente; no pacote "uma vez por conta", evita pagar duas vezes)
      const pend = db.pendingOf(ctx.account.id, now - PENDING_DAYS * DAY);
      const all = Object.values(packs());
      // o melhor preço por cristal entre os pacotes só de cristais (pelo preço de referência, em reais)
      const crys = all.filter((k) => crystalOnly(k) && k.priceNum);
      const rate = (k) => k.crystals / k.priceNum;
      const bestRate = crys.length > 1 ? crys.reduce((a, b) => (rate(b) > rate(a) ? b : a)) : null;
      const best = bestSellers(now), season = H.season.current(now);
      const list = all.map((k) => {
        const ed = k.eventPass && has(H.C().events, k.eventPass) ? H.events.edition(H.C().events[k.eventPass], now) : null;
        const promo = promoAt(k, now);
        const ends = [promo && promo.endAt, ed && ed.end, k.seasonPass && season && season.end].filter(Boolean);
        return { id: k.id, name: k.name, desc: k.desc, crystals: k.crystals, bonus: k.bonus, once: k.once, pass: k.pass, price: k.price,
          seasonPass: k.seasonPass || undefined, subscription: k.subscription || undefined, eventPass: k.eventPass || undefined,
          inactive: k.eventPass ? !ed : undefined,
          bought: k.once ? db.countPurchases(ctx.account.id, k.id) > 0 : k.seasonPass ? !!(p.seasonPass && p.seasonPass.premium && season && p.seasonPass.season === season.n)
            : k.eventPass ? H.events.premiumOn(p, k.eventPass) : false,
          waiting: pend.some((r) => r.product_id === k.id) || undefined,
          // v0.47: a seção da Loja e os selos
          cat: crystalOnly(k) ? 'crystals' : k.seasonPass || k.eventPass || k.pass || k.subscription ? 'passes' : 'special',
          bonusPct: crystalOnly(k) && k.base && k.bonus ? Math.round(k.bonus / k.base * 100) : undefined,
          bestRate: (bestRate && bestRate.id === k.id) || undefined,
          value: k.value || undefined,
          valuePct: k.value && k.priceNum ? Math.floor(k.value / k.priceNum * 10) * 10 : undefined,
          best: best.includes(k.id) || undefined,
          until: ends.length ? Math.min(...ends) : undefined,
          limited: !!(promo || ed) || undefined,
          promo: promo ? { name: promo.name, until: promo.endAt, extra: promo.extra } : undefined,
          contents: contentsOf(k) };
      });
      // as ofertas do canto do mapa: as promoções e as que o dono escolheu ("featured"), só as que este jogador pode
      // comprar agora (nada já comprado, fora da data, pendente, nem assinatura ou passe que ele já tem)
      const subOn = G.subActive(p, now), passOn = !!(p.pass && p.pass.until > now);
      const can = (x) => !(((x.once || x.seasonPass || x.eventPass) && x.bought) || (x.subscription && subOn) || (x.pass && passOn) || x.inactive || x.waiting);
      const featured = list.filter((x) => can(x) && (x.promo || packs()[x.id].featured))
        .sort((a, b) => (b.promo ? 1 : 0) - (a.promo ? 1 : 0) || (packs()[a.id].featured || 99) - (packs()[b.id].featured || 99))
        .slice(0, FEATURED_MAX).map((x) => x.id);
      return {
        play: !!play, test: testMode, packs: list, featured,
        pass: p.pass && p.pass.until > now ? { until: p.pass.until, daily: p.pass.daily, ready: p.pass.last !== dayOf(now) } : null,
        sub: subOn ? { until: p.sub.until, product: p.sub.product } : null,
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
        sales = null;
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
    // (v0.51) pacote de uma compra por conta que ele já tem: não entrega nem guarda (a Play deixa comprar de novo porque o
    // aparelho consome a compra); sem a confirmação, a Google devolve o dinheiro em até 3 dias
    if (pack.once && !known && db.countPurchases(account.id, pack.id) > 0) fail(409, ONCE_TEXT(pack));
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
      const res = credit(p, account.id, 'play', pack, token, pp.orderId || null, pp.quantity || 1, Number(pp.purchaseTimeMillis) || Date.now());
      if (res.already) return res;
      if (res.once) fail(409, ONCE_TEXT(pack));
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
    // (v0.51) a assinatura é de uma conta só, conferido de novo aqui dentro da transação: antes, pedidos ao mesmo tempo
    // de várias contas com o mesmo comprovante passavam todos pela conferência de antes da consulta à Google e cada
    // conta ganhava a assinatura
    if (row && row.account_id !== accountId) fail(409, 'Essa compra pertence a outra conta.');
    const first = !row || row.status === 'pending';
    if (!row) db.insertPurchase({ accountId, provider: 'play', productId: pack.id, token, orderId: st.sp.latestOrderId || null, status: 'credited', grant: { subscription: true } }, Date.now());
    else if (row.status === 'pending') db.creditPending(row.id, { orderId: st.sp.latestOrderId || null, grant: { subscription: true }, crystals: 0 }, Date.now());
    if (first) sales = null;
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
      const c = credit(p, pur.account_id, 'play', pack, pur.token, pp.orderId || null, pp.quantity || 1, Number(pp.purchaseTimeMillis) || pur.created);
      if (c.already) return null;
      if (c.once) return c;
      H.progress.check(p);
      db.savePlayer(pur.account_id, p, Date.now());
      return c;
    });
    if (!res) return false;
    // (v0.51) o segundo pacote de uma compra por conta (aprovado depois): não entrega e não confirma (a Google devolve)
    if (res.once) {
      db.setPurchaseStatus(pur.id, 'canceled', Date.now(), 'pacote de uma compra por conta: já entregue antes');
      mail('Compra não entregue', ONCE_TEXT(pack));
      return false;
    }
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
    return voidCredited(v.purchaseToken, note || 'estorno (motivo ' + (v.voidedReason != null ? v.voidedReason : '?') + ')', 'play');
  }
  // tira da conta o que uma compra entregue deu (v0.51, pedido do dono do jogo: o reembolso tira "tudo o que a compra
  // deu"; até a v0.50 saíam só os cristais). Uma vez por compra (vira 'voided'); devolve 1 se mudou algo
  function voidCredited(token, note, provider) {
    let after = null;
    const n = db.tx(() => {
      const cur = db.purchaseByToken(provider, token);
      if (!cur || cur.status !== 'credited') return 0;
      db.setPurchaseStatus(cur.id, 'voided', Date.now(), String(note).slice(0, 200));
      if (!cur.account_id) return 1;
      const p = H.upgrade(db.loadPlayer(cur.account_id));
      if (!p || p.phase !== 'playing') return 1;
      const r = takeBackPurchase(p, cur);
      db.savePlayer(cur.account_id, p, Date.now());
      const name = has(packs(), cur.product_id) ? packs()[cur.product_id].name : cur.product_id;
      const negative = p.crystals < 0 || p.gold < 0 || p.dna < 0;
      H.progress.sendMail(cur.account_id, { sender: 'Beast Arena', subject: 'Compra estornada',
        body: 'A compra "' + name + '" foi estornada ou reembolsada, então saiu da sua conta o que ela deu' + (r.lines.length ? ': ' + r.lines.join(', ') : '') + '.'
          + (negative ? ' O que já tinha sido gasto deixou o saldo negativo: cristais, ouro ou DNA voltam a ser gastos quando o saldo chegar a zero.' : '') });
      after = { id: cur.account_id, p, fx: r.fx };
      return 1;
    });
    // o que mudou no mundo: a cor do nome e a aura, a montaria e o traje, o título
    if (after) {
      try {
        if (after.fx.cosmetics && H.pushCosmetics) H.pushCosmetics(after.id, after.p);
        if (after.fx.gear && H.jobs) H.jobs.pushGear(after.id, after.p);
        if (after.fx.title) { const ch = db.characterByAccount(after.id); if (ch) H.world.refreshCharacter(after.id, ch); }
      } catch (e) { console.error('[estorno] avisar o mundo', e.message); }
    }
    return n;
  }
  // reembolso pelo painel da equipe (v0.51, pedido do dono do jogo: "reembolsar compras para jogadores específicos"): pede
  // à Google para devolver o dinheiro (e encerrar o acesso) e tira do jogo, na hora, o que a compra deu. A compra de teste
  // (sem dinheiro) só sai do jogo. Quem chama confere o cargo (administrador) e registra no histórico da moderação
  async function refundPurchase(id, why) {
    const pur = db.purchaseById(id);
    if (!pur) fail(404, 'Compra não encontrada.');
    if (pur.status !== 'credited') fail(409, 'Só dá para reembolsar compra entregue (esta está "' + pur.status + '").');
    if (pur.provider === 'play') {
      if (!play) fail(503, 'As compras pela Google Play não estão configuradas neste servidor.');
      if (!pur.order_id) fail(409, 'Essa compra não tem o número do pedido da Google: reembolse pelo Play Console (Gestão de pedidos).');
      let r;
      try { r = await play.refund(pur.order_id); } catch (e) { fail(502, 'Não deu para falar com a Google agora. Tente de novo em instantes.'); }
      if (r.status < 200 || r.status >= 300) {
        const msg = r.json && r.json.error && r.json.error.message;
        fail(502, 'A Google recusou o reembolso (' + r.status + (msg ? ': ' + String(msg).slice(0, 160) : '') + ')'
          + (r.status === 401 || r.status === 403 ? '. A conta de serviço precisa da permissão "Gerenciar pedidos e assinaturas" no Play Console.' : '.'));
      }
    }
    const note = 'reembolso pela equipe' + (why ? ': ' + why : '');
    // assinatura: acaba na hora (a Google, com revoke, também para de renovar)
    if (pur.grant && pur.grant.subscription) {
      db.tx(() => {
        db.setPurchaseStatus(pur.id, 'voided', Date.now(), note.slice(0, 200));
        const p = pur.account_id ? H.upgrade(db.loadPlayer(pur.account_id)) : null;
        if (p && p.sub && p.sub.token === pur.token) { p.sub.until = Date.now(); db.savePlayer(pur.account_id, p, Date.now()); }
        if (pur.account_id) H.progress.sendMail(pur.account_id, { sender: 'Beast Arena', subject: 'Assinatura reembolsada', body: 'A sua assinatura foi reembolsada e terminou agora.' });
      });
    } else voidCredited(pur.token, note, pur.provider);
    sales = null;
    return db.purchaseById(id);
  }
  // o que sai num estorno: os cristais da compra (os do pacote, da promoção e da compensação), os prêmios que ela entregou
  // (grant.given; nas compras de antes da v0.51, os prêmios do pacote), os dias que sobravam do Passe de 30 Dias e os
  // cristais do dia já pegos desde a compra e, se ela liberou um premium (do passe ou de um evento), o premium e os prêmios
  // dele já pegos (p.paidClaims)
  function takeBackPurchase(p, cur) {
    const gr = cur.grant || {};
    const reason = 'estorno: ' + cur.product_id;
    const lines = [], fx = { title: false, cosmetics: false, gear: false };
    const merge = (r) => { lines.push(...r.lines); fx.title = fx.title || r.title; fx.cosmetics = fx.cosmetics || r.cosmetics; fx.gear = fx.gear || r.gear; };
    if (cur.crystals > 0) { H.progress.revokeCrystals(p, cur.crystals, reason); lines.push(cur.crystals + ' cristais'); }
    let given = gr.given || null;
    if (!given && gr.rewards) { given = {}; for (let i = 0; i < (gr.qty || 1); i++) H.progress.mergeGiven(given, gr.rewards); }
    if (given) merge(H.progress.revokeRewards(p, given, reason, cur.account_id));
    if (gr.pass && p.pass) {
      const days = gr.pass.days * (gr.qty || 1);
      p.pass.until = Math.max(Date.now(), p.pass.until - days * DAY);
      const daily = Math.min(db.ledgerGainSince(cur.account_id, 'passe: cristais do dia', gr.at || cur.credited || cur.created), gr.pass.daily * days);
      if (daily > 0) { H.progress.revokeCrystals(p, daily, reason + ' (cristais do dia)'); lines.push(daily + ' cristais do dia do passe'); }
      lines.push('os dias que sobravam do passe');
    }
    const paidCrystals = cur.crystals - (gr.promoCrystals || 0);
    if (gr.seasonPass && (gr.unlocked || !paidCrystals)) {
      if (p.seasonPass && p.seasonPass.season === gr.seasonPass) { p.seasonPass.premium = false; p.seasonPass.claimed.premium = []; }
      merge(H.progress.revokeRewards(p, H.progress.takePaid(p, 'pass:' + gr.seasonPass), reason, cur.account_id));
      lines.push('o Passe de Temporada premium');
    }
    const ep = gr.eventPass;
    if (ep) {
      if (p.events && p.events[ep.id] && p.events[ep.id].n === ep.n) { p.events[ep.id].premium = false; p.events[ep.id].claimed.premium = []; }
      merge(H.progress.revokeRewards(p, H.progress.takePaid(p, 'event:' + ep.id + ':' + ep.n), reason, cur.account_id));
      lines.push('o premium do evento');
    }
    return { lines, fx };
  }
  // estornos/reembolsos da Google Play: tira os cristais entregues (de hora em hora). Pede no máximo
  // VOIDED_BACK para trás: 30 dias exatos já chegam à Google mais velhos que isso (até a v0.50.1 o registro
  // mostrava "respondeu 400" de hora em hora, e a data guardada nunca andava); vale também depois de o
  // servidor ficar parado mais de 30 dias. O motivo que a Google der vai junto no erro
  async function checkVoided() {
    if (!play) return 0;
    const since = Math.max(db.getKv('play.voidedSince') || 0, Date.now() - VOIDED_BACK);
    const r = await play.voided(since);
    if (r.status !== 200 || !r.json) {
      const why = r.json && r.json.error && r.json.error.message;
      throw new Error('voidedpurchases respondeu ' + r.status + (why ? ': ' + String(why).slice(0, 200) : ''));
    }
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

  return { register, verifyPlay, checkVoided, refreshSubs, checkPending, retryAcks, rtdn, refundPurchase, play: !!play, testMode, READ_ONLY: ['store.products', 'store.history'] };
}

module.exports = { createPayments, createPlayApi, playConfig };
