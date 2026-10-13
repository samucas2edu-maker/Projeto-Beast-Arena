// =============================================================
// Testes da economia (v0.10): DNA (ganhos, mutação e melhorias),
// cristais (Loja de Cristais, bônus, extrato, recompensas), Mercado de
// Jogadores e compras com dinheiro (Google Play e modo de teste).
// Tudo decidido no servidor; os testes conferem o que de fato aconteceu.
// Uso: node tools/test-economia.js
// =============================================================
'use strict';
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { startServer, clientCode, scoreboard, sleep, fakeGoogle, googleFlow, ROOT } = require('./test-lib');

// "Google Play" de mentira: OAuth (confere a assinatura do JWT com a chave pública da conta de
// serviço), compras de produtos, confirmação e estornos. O comportamento vem do token.
function fakePlay() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const F = { acks: [], voided: [], tokenCalls: 0, badJwt: 0, key: pem, server: null, base: null };
  F.server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const send = (st, obj) => { res.writeHead(st, { 'Content-Type': 'application/json' }); res.end(obj ? JSON.stringify(obj) : ''); };
      const u = new URL(req.url, 'http://x');
      if (u.pathname === '/token') {
        F.tokenCalls++;
        const jwt = new URLSearchParams(body).get('assertion') || '';
        const [h, c, sig] = jwt.split('.');
        const ok = sig && crypto.verify('RSA-SHA256', Buffer.from(h + '.' + c), publicKey, Buffer.from(sig, 'base64url'));
        const claims = ok ? JSON.parse(Buffer.from(c, 'base64url').toString()) : {};
        if (!ok || claims.scope !== 'https://www.googleapis.com/auth/androidpublisher') { F.badJwt++; return send(401, { error: 'invalid_grant' }); }
        return send(200, { access_token: 'tok-acesso', expires_in: 3600 });
      }
      if (req.headers.authorization !== 'Bearer tok-acesso') return send(401, { error: 'unauthorized' });
      const m = /^\/androidpublisher\/v3\/applications\/com\.teste\.beast\/purchases\/products\/([^/]+)\/tokens\/([^/:]+)(:acknowledge)?$/.exec(u.pathname);
      if (m) {
        const token = decodeURIComponent(m[2]);
        F.productCalls = (F.productCalls || 0) + 1;
        if (m[3]) {
          if (F.ackFail) return send(500, { error: { code: 500 } });
          F.acks.push(token);
          (F.ackedState = F.ackedState || {})[token] = 1;
          return send(200, {});
        }
        const acked = (F.ackedState && F.ackedState[token]) || 0;
        const consumed = (F.consumed && F.consumed[token]) || 0;
        // o estado pode mudar no meio do teste (Pix ou boleto aprovado, pagamento cancelado)
        // a hora da compra (v0.47: a promoção vale por ela); F.timeOf[token] troca
        const bought = String((F.timeOf && F.timeOf[token]) || Date.now());
        if (F.productStateOf && F.productStateOf[token] != null) {
          return send(200, { purchaseState: F.productStateOf[token], consumptionState: consumed, acknowledgementState: acked, orderId: 'GPA.' + token, quantity: 1, purchaseTimeMillis: bought });
        }
        if (token.startsWith('ok-')) return send(200, { purchaseState: 0, consumptionState: consumed, acknowledgementState: acked, orderId: 'GPA.' + token, quantity: 1, purchaseTimeMillis: bought });
        if (token.startsWith('pend-')) return send(200, { purchaseState: 2, orderId: 'GPA.' + token });
        if (token.startsWith('canc-')) return send(200, { purchaseState: 1 });
        return send(404, { error: { code: 404 } });
      }
      const ms = /^\/androidpublisher\/v3\/applications\/com\.teste\.beast\/purchases\/subscriptionsv2\/tokens\/([^/]+)$/.exec(u.pathname);
      if (ms) {
        const token = decodeURIComponent(ms[1]);
        F.subCalls = (F.subCalls || 0) + 1;
        const exp = (F.subExpiry && F.subExpiry[token]) || Date.now() + 30 * 86400e3;
        if (token.startsWith('sub-')) return send(200, { subscriptionState: (F.subStateOf && F.subStateOf[token]) || (exp > Date.now() ? 'SUBSCRIPTION_STATE_ACTIVE' : 'SUBSCRIPTION_STATE_EXPIRED'), acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING', latestOrderId: 'GPA.' + token, lineItems: [{ productId: 'assinatura_mensal', expiryTime: new Date(exp).toISOString() }] });
        if (token.startsWith('subexp-')) return send(200, { subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED', lineItems: [{ productId: 'assinatura_mensal', expiryTime: new Date(Date.now() - 86400e3).toISOString() }] });
        // primeiro pagamento da assinatura esperando a aprovação (Pix, boleto)
        if (token.startsWith('subpend-')) {
          const st = (F.subStateOf && F.subStateOf[token]) || 'SUBSCRIPTION_STATE_PENDING';
          return send(200, { subscriptionState: st, acknowledgementState: (F.ackedState && F.ackedState[token]) ? 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' : 'ACKNOWLEDGEMENT_STATE_PENDING', latestOrderId: 'GPA.' + token, lineItems: [{ productId: 'assinatura_mensal', expiryTime: new Date(exp).toISOString() }] });
        }
        return send(404, { error: { code: 404 } });
      }
      const ma = /^\/androidpublisher\/v3\/applications\/com\.teste\.beast\/purchases\/subscriptions\/([^/]+)\/tokens\/([^/:]+):acknowledge$/.exec(u.pathname);
      if (ma) {
        if (F.ackFail) return send(500, { error: { code: 500 } });
        F.acks.push(decodeURIComponent(ma[2]));
        (F.ackedState = F.ackedState || {})[decodeURIComponent(ma[2])] = 1;
        return send(200, {});
      }
      // reembolso pedido pela equipe (v0.51): orders/<pedido>:refund?revoke=true; F.refundFail = status para recusar
      const mr = /^\/androidpublisher\/v3\/applications\/com\.teste\.beast\/orders\/([^/:]+):refund$/.exec(u.pathname);
      if (mr) {
        if (F.refundFail) return send(F.refundFail, { error: { code: F.refundFail, message: 'The current user has insufficient permissions to perform the requested operation.' } });
        (F.refunds = F.refunds || []).push({ orderId: decodeURIComponent(mr[1]), revoke: u.searchParams.get('revoke') === 'true' });
        return send(200, {});
      }
      if (u.pathname === '/androidpublisher/v3/applications/com.teste.beast/purchases/voidedpurchases') {
        // como a de verdade: startTime não pode ser de mais de 30 dias atrás
        F.voidedStart = Number(u.searchParams.get('startTime'));
        if (!(F.voidedStart > Date.now() - 30 * 86400e3)) return send(400, { error: { code: 400, message: 'startTime fora dos últimos 30 dias' } });
        return send(200, { voidedPurchases: F.voided });
      }
      return send(404, {});
    });
  });
  return new Promise((r) => F.server.listen(0, '127.0.0.1', () => { F.base = 'http://127.0.0.1:' + F.server.address().port; r(F); }));
}

const sb = scoreboard();
const { check, section } = sb;

(async () => {
  const T = await startServer({ dev: true });
  const G = T.G;
  try {
    // ---------------- motor: melhorias com DNA não mudam lutas sem melhorias ----------------
    section('Melhorias no motor (atributos e habilidades)');
    {
      const rng = G.makeRng(77);
      const a = [G.generateMonster({ family: 'canine', level: 20, rng }), G.generateMonster({ family: 'bird', level: 20, rng })];
      const b = [G.generateMonster({ family: 'reptile', level: 20, rng })];
      const setup = { teamA: a, teamB: b, biome: 'forest', mode: 'test', seed: 1234, bonds: {} };
      const sum = (s) => G.battleChecksum(G.runToEnd(new G.Battle(Object.assign(JSON.parse(JSON.stringify(s)), { headless: true }))));
      const base = sum(setup);
      const withEmpty = JSON.parse(JSON.stringify(setup));
      withEmpty.teamA[0].genes = {}; withEmpty.teamA[0].partLv = {};
      check('genes vazios e partes em 1 estrela dão a mesma luta', sum(withEmpty) === base);
      const up = JSON.parse(JSON.stringify(setup));
      up.teamA[0].genes = { str: 5 }; up.teamA[0].partLv = { arms: 4, body: 3, special: 5 };
      check('com melhorias a luta muda', sum(up) !== base);
      const m = JSON.parse(JSON.stringify(a[0]));
      const st0 = G.computeStats(m);
      m.genes = { hp: 5 };
      check('reforço de vida: +20% (5 níveis)', Math.abs(G.computeStats(m).hp - Math.min(st0.hp * 1.2, G.familyStatDef('canine', 'hp').cap)) < 1e-9);
      m.level = 100;
      m.genes = { def: 5 };
      check('reforço nunca passa do teto da família', G.computeStats(m).def <= G.familyStatDef('canine', 'def').cap + 1e-12);
      m.partLv = { head: 3 };
      const ab = G.monsterAbilities(m).special1, orig = G.ABILITIES[m.abilities.special1];
      check('cabeça em 3 estrelas: especial com mais poder e menos custo', (orig.power ? Math.abs(ab.power - orig.power * (1 + 2 * G.PART_LV.power)) < 1e-9 : true) && ab.cost < orig.cost && ab.lv === 3 && ab.id === orig.id);
      check('parte em 1 estrela: a mesma habilidade de sempre', G.monsterAbilities(m).special2 === G.ABILITIES[m.abilities.special2]);
      m.partLv = { head: 3, body: 5 };
      const pas = G.monsterAbilities(m).passive, po = G.ABILITIES[m.abilities.passive];
      const num = Object.keys(po.mods || {}).find((k) => typeof po.mods[k] === 'number');
      check('corpo em 5 estrelas: os números da passiva crescem', pas.lv === 5 && (!num || pas.mods[num] !== po.mods[num]) && po.mods === G.ABILITIES[m.abilities.passive].mods);
      // aprimoramentos antigos (até a v0.14) viram estrelas: aprimoramento + 1
      const old = G.migratePartLv({ abRanks: { basic: 3, special1: 1 } });
      check('aprimoramentos antigos viram estrelas (basic 3 -> braços 4★, special1 1 -> cabeça 2★)', !old.abRanks && old.partLv.arms === 4 && old.partLv.head === 2 && !('legs' in old.partLv));
      check('sem migrar, a leitura já entende o formato antigo', G.partLv({ abRanks: { special2: 2 } }, 'legs') === 3);
      const dirty = G.cleanUpgrades({ genes: { hp: 99, str: -2, zzz: 3 }, partLv: { arms: 9, head: 0, zzz: 4, body: 2 } });
      check('limpeza de melhorias vindas de fora', dirty.genes.hp === G.GENE_MAX && !('str' in dirty.genes) && !('zzz' in dirty.genes) && dirty.partLv.arms === G.PART_LV_MAX && !('head' in dirty.partLv) && !('zzz' in dirty.partLv) && dirty.partLv.body === 2);
      // o aparelho calcula igual
      const C = clientCode();
      const rep = C.replay(up);
      check('aparelho reproduz a luta com melhorias igual ao servidor', C.battleChecksum(rep) === sum(up));
    }

    // ---------------- DNA: lutas, libertar, laboratório ----------------
    section('DNA');
    const A = await T.newPlayer('ana_eco', 'Ana Eco');
    const B = await T.newPlayer('bia_eco', 'Bia Eco');
    let st = await T.state(A);
    check('conta nova começa com 0 cristais e 0 DNA', st.crystals === 0 && st.dna === 0);
    T.grant('ana_eco', (p) => { for (const id of p.team) { const m = p.monsters[id]; m.level = 60; m.hpFrac = 1; m.ko = false; } });
    await T.online(A);
    const bosque = T.content().maps.bosque;
    await T.teleport(A, 'bosque', bosque.spawn[0], bosque.spawn[1]);
    let r = null;
    for (let i = 0; i < 5 && !(r && r.json && r.json.result && r.json.result.winner === 0); i++) r = await T.fightNearest(A);
    const rw = r && r.json && r.json.result ? r.json.result.rewards : null;
    check('vitória contra selvagem dá DNA', rw && rw.won && rw.dna > 0 && r.json.state.dna === rw.dna, JSON.stringify(rw && { dna: rw.dna, st: r.json.state.dna }));
    st = await T.state(A);
    // libertar: dá DNA
    T.grant('ana_eco', (p) => {
      const base = p.monsters[p.team[0]];
      for (let i = 1; i <= 2; i++) { const m = JSON.parse(JSON.stringify(base)); m.id = base.id + '_c' + i; m.name = 'Clone' + i; m.level = 10; m.dnaSpent = 100; p.monsters[m.id] = m; p.reserve.push(m.id); }
    });
    st = await T.state(A);
    const clone1 = st.monsters[st.reserve[0]];
    const expectRelease = G.releaseDna(clone1);
    r = await T.cmd(A.token, 'monster.release', { id: clone1.id });
    check('libertar dá DNA (base + metade do investido)', r.status === 200 && r.json.dna === expectRelease && r.json.state.dna === st.dna + expectRelease && expectRelease === 8 + 2 * 10 + 50);
    // laboratório: longe recusa
    const monId = st.team[0];
    r = await T.cmd(A.token, 'lab.gene', { id: monId, stat: 'hp' });
    check('melhoria longe do laboratório: recusada', r.status === 409);
    const spot = T.npcSpot('cientista');
    await T.teleport(A, spot.map, spot.x, spot.y);
    T.grant('ana_eco', (p) => { p.dna = 0; });
    r = await T.cmd(A.token, 'lab.gene', { id: monId, stat: 'hp' });
    check('sem DNA: recusado', r.status === 409 && /DNA/.test(r.json.error));
    T.grant('ana_eco', (p) => { p.dna = 100000; });
    r = await T.cmd(A.token, 'lab.gene', { id: monId, stat: 'naoexiste' });
    check('atributo inventado: recusado', r.status === 400);
    st = await T.state(A);
    const hpCost = G.geneCost(st.monsters[monId], 'hp');
    r = await T.cmd(A.token, 'lab.gene', { id: monId, stat: 'hp' });
    check('reforço de atributo cobra DNA e marca o nível', r.status === 200 && r.json.state.monsters[monId].genes.hp === 1 && r.json.state.dna === 100000 - hpCost && r.json.state.monsters[monId].dnaSpent === hpCost);
    for (let i = 0; i < 4; i++) r = await T.cmd(A.token, 'lab.gene', { id: monId, stat: 'hp' });
    r = await T.cmd(A.token, 'lab.gene', { id: monId, stat: 'hp' });
    check('reforço além do máximo: recusado', r.status === 409 && (await T.state(A)).monsters[monId].genes.hp === G.GENE_MAX);
    // traços (v0.43): um natural (o cérebro) e até 2 de batalha (aprendidos lutando); cadeado de graça
    st = await T.state(A);
    const fam = T.content && G.FAMILIES[st.monsters[monId].family];
    const allowed = Object.keys(fam.traitWeights);
    const t0 = st.monsters[monId].traits[0];
    const newT = allowed.find((t) => t !== t0);
    check('o monstro tem um traço natural só (v0.43)', st.monsters[monId].traits.length === 1);
    r = await T.cmd(A.token, 'lab.trait', { id: monId, trait: 'voador' });
    check('traço inventado: recusado', r.status === 400);
    r = await T.cmd(A.token, 'lab.trait', { id: monId, trait: t0 });
    check('mesmo traço: recusado', r.status === 409);
    r = await T.cmd(A.token, 'trait.lock', { id: monId, slot: 'n', lock: true });
    check('trancar o natural é de graça', r.status === 200 && r.json.state.monsters[monId].natLock === true && r.json.state.dna === st.dna);
    r = await T.cmd(A.token, 'lab.trait', { id: monId, trait: newT });
    check('natural trancado: não muda no Laboratório', r.status === 409 && /trancado/.test(r.json.error || ''));
    await T.cmd(A.token, 'trait.lock', { id: monId, slot: 'n', lock: false });
    r = await T.cmd(A.token, 'lab.trait', { id: monId, trait: newT });
    check('troca do traço natural (cobra DNA)', r.status === 200 && r.json.state.monsters[monId].traits.length === 1 && r.json.state.monsters[monId].traits[0] === newT && r.json.state.dna < st.dna);
    r = await T.cmd(A.token, 'lab.btrait', { id: monId, slot: 0, trait: 'veteran' });
    check('traço de batalha que o monstro não aprendeu: recusado', r.status === 400);
    T.grant('ana_eco', (p) => { const m = p.monsters[monId]; m.learned = ['veteran', 'executioner', 'medic']; m.btraits = [{ id: 'veteran', at: 1 }, { id: 'executioner', at: 2 }]; });
    r = await T.cmd(A.token, 'lab.btrait', { id: monId, slot: 0, trait: 'executioner' });
    check('o mesmo traço nos dois espaços: recusado', r.status === 409);
    st = await T.state(A);
    r = await T.cmd(A.token, 'lab.btrait', { id: monId, slot: 0, trait: 'medic' });
    check('pôr um traço aprendido num espaço cobra DNA', r.status === 200 && r.json.state.monsters[monId].btraits[0].id === 'medic' && r.json.state.dna === st.dna - G.traitCost(st.monsters[monId]));
    r = await T.cmd(A.token, 'trait.lock', { id: monId, slot: 1, lock: true });
    check('trancar um traço de batalha', r.status === 200 && r.json.state.monsters[monId].btraits[1].lock === true);
    r = await T.cmd(A.token, 'lab.btrait', { id: monId, slot: 1, trait: 'veteran' });
    check('espaço trancado: não muda', r.status === 409);
    await T.cmd(A.token, 'trait.lock', { id: monId, slot: 1, lock: false });
    r = await T.cmd(A.token, 'lab.btrait', { id: monId, slot: 1, trait: null });
    check('esvaziar um espaço', r.status === 200 && r.json.state.monsters[monId].btraits.length === 1);
    r = await T.cmd(A.token, 'trait.lock', { id: monId, slot: 1, lock: true });
    check('trancar um espaço vazio: recusado', r.status === 409);
    r = await T.cmd(A.token, 'lab.btrait', { id: monId, slot: 5, trait: 'veteran' });
    check('espaço inventado: recusado', r.status === 400);
    r = await T.cmd(A.token, 'lab.btrait', { id: monId, slot: 1, trait: '__proto__' });
    check('traço com nome estranho: recusado', r.status === 400);
    // níveis das partes (1 a 5 estrelas, por tipo de parte)
    r = await T.cmd(A.token, 'lab.part', { id: monId, slot: 'wings' });
    check('parte que não existe: recusada', r.status === 400);
    r = await T.cmd(A.token, 'lab.part', { id: monId, slot: '__proto__' });
    check('... nome estranho: recusado', r.status === 400);
    st = await T.state(A);
    r = await T.cmd(A.token, 'lab.part', { id: monId, slot: 'head' });
    check('subir a cabeça para 2 estrelas: cobra o DNA do nível', r.status === 200 && r.json.state.monsters[monId].partLv.head === 2 && r.json.state.dna === st.dna - G.partLvCost(st.monsters[monId], 'head'));
    r = await T.cmd(A.token, 'lab.part', { id: monId, slot: 'body' });
    check('o corpo (passiva) também sobe', r.status === 200 && r.json.state.monsters[monId].partLv.body === 2);
    r = await T.cmd(A.token, 'lab.part', { id: monId, slot: 'special' });
    check('a parte especial (elemento) também sobe', r.status === 200 && r.json.state.monsters[monId].partLv.special === 2);
    for (let i = 0; i < 4; i++) r = await T.cmd(A.token, 'lab.part', { id: monId, slot: 'head' });
    check('além de 5 estrelas: recusado', r.status === 409 && (await T.state(A)).monsters[monId].partLv.head === G.PART_LV_MAX);
    // mutação da cabeça: o nível é do TIPO de parte, então a cabeça nova já chega com as 5 estrelas
    st = await T.state(A);
    const head = (st.monsters[monId].parts.head + 1) % G.FAMILIES[st.monsters[monId].family].parts.head.length;
    const mutCost = G.mutationCost(st.monsters[monId], 'head');
    r = await T.cmd(A.token, 'lab.mutate', { id: monId, slot: 'head', idx: head });
    // (a primeira mutação também dá a conquista "Mutação!", que devolve 30 DNA)
    check('mutação cobra DNA e a cabeça nova mantém as estrelas da cabeça', r.status === 200 && r.json.state.stats.dnaSpent === st.stats.dnaSpent + mutCost
      && r.json.state.dna === st.dna - mutCost + 30 && r.json.state.monsters[monId].parts.head === head && r.json.state.monsters[monId].partLv.head === G.PART_LV_MAX,
      JSON.stringify({ status: r.status, err: r.json.error, dna: r.json.state && r.json.state.dna, before: st.dna, mutCost, lv: r.json.state && r.json.state.monsters[monId].partLv }));

    // montar a build: a mutação escolhe a habilidade do novo leque; e dá para trocar dentro do leque (lab.skill)
    st = await T.state(A);
    {
      const m0 = st.monsters[monId], fam0 = G.FAMILIES[m0.family];
      const legs = (m0.parts.legs + 1) % fam0.parts.legs.length;
      const pool0 = fam0.parts.legs[legs].pool;
      const want = pool0[pool0.length - 1];
      const notIn = Object.keys(G.ABILITIES).find((x) => G.ABILITIES[x].slot === 'special' && !pool0.includes(x));
      r = await T.cmd(A.token, 'lab.mutate', { id: monId, slot: 'legs', idx: legs, ability: notIn });
      check('mutação com habilidade fora do novo leque: recusada', r.status === 400);
      r = await T.cmd(A.token, 'lab.mutate', { id: monId, slot: 'legs', idx: legs, ability: want });
      check('mutação com a habilidade escolhida do novo leque (sem sorteio)', r.status === 200 && r.json.state.monsters[monId].parts.legs === legs && r.json.state.monsters[monId].abilities.special2 === want);
      const m1 = r.json.state.monsters[monId];
      const pool = G.partPool(m1, 'head');
      const other = pool.find((x) => x !== m1.abilities.special1);
      const outside = Object.keys(G.ABILITIES).find((x) => G.ABILITIES[x].slot === 'special' && !pool.includes(x));
      r = await T.cmd(A.token, 'lab.skill', { id: monId, slot: 'head', ability: outside });
      check('trocar para uma habilidade fora do leque da parte: recusado', r.status === 400);
      r = await T.cmd(A.token, 'lab.skill', { id: monId, slot: 'head', ability: '__proto__' });
      check('... nome estranho: recusado', r.status === 400);
      r = await T.cmd(A.token, 'lab.skill', { id: monId, slot: 'special', ability: other });
      check('... parte especial (não tem habilidade): recusado', r.status === 400);
      r = await T.cmd(A.token, 'lab.skill', { id: monId, slot: 'head', ability: m1.abilities.special1 });
      check('... a habilidade que já usa: recusado', r.status === 409);
      st = await T.state(A);
      r = await T.cmd(A.token, 'lab.skill', { id: monId, slot: 'head', ability: other });
      check('trocar a habilidade no leque: cobra DNA, troca e as estrelas da cabeça continuam', r.status === 200 && r.json.state.monsters[monId].abilities.special1 === other
        && r.json.state.stats.dnaSpent === st.stats.dnaSpent + G.skillCost(st.monsters[monId]) && r.json.state.monsters[monId].partLv.head === G.PART_LV_MAX,
        JSON.stringify({ status: r.status, err: r.json.error }));
      check('a função mostrada é a da build nova', G.monsterRole(r.json.state.monsters[monId]) === G.monsterRole(Object.assign({}, st.monsters[monId], { abilities: Object.assign({}, st.monsters[monId].abilities, { special1: other }) })));
      // missões diárias: o servidor conta o que aconteceu (usar o Laboratório) e dá a energia uma vez por dia
      const lab = G.dailyMissionView(r.json.state, Date.now()).find((x) => x.id === 'laboratorio');
      check('missão diária: usar o Laboratório conta', lab && lab.n === 1 && !lab.got, JSON.stringify(lab));
      r = await T.cmd(A.token, 'daily.missions');
      check('lista das missões diárias (6, a do Laboratório cumprida)', r.status === 200 && r.json.missions.length === G.DAILY_MISSIONS.length && r.json.missions.find((x) => x.id === 'laboratorio').n === 1 && r.json.buy && r.json.energy);
      r = await T.cmd(A.token, 'daily.mission', { id: 'coliseu' });
      check('missão não cumprida: sem prêmio', r.status === 409);
      r = await T.cmd(A.token, 'daily.mission', { id: '__proto__' });
      check('missão que não existe: recusada', r.status === 400);
      T.grant('ana_eco', (p) => { p.energy = { v: 100, t: Date.now() }; });
      r = await T.cmd(A.token, 'daily.mission', { id: 'laboratorio' });
      const labR = G.DAILY_MISSIONS.find((x) => x.id === 'laboratorio').reward.energy;
      check('pegar o prêmio: +' + labR + ' de energia', r.status === 200 && r.json.state.energy.v === 100 + labR && r.json.missions.find((x) => x.id === 'laboratorio').got);
      r = await T.cmd(A.token, 'daily.mission', { id: 'laboratorio' });
      check('... só uma vez por dia', r.status === 409);
      T.grant('ana_eco', (p) => { p.dailyMissions.day = '2000-01-01'; });
      r = await T.cmd(A.token, 'daily.missions');
      check('no dia seguinte as missões recomeçam', r.status === 200 && r.json.missions.every((x) => x.n === 0 && !x.got));
    }

    // ---------------- cristais: Loja de Cristais ----------------
    section('Loja de Cristais');
    T.grant('ana_eco', (p) => { p.crystals = 0; });   // (as conquistas de nível já deram alguns)
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'boostXp' });
    check('sem cristais: recusado', r.status === 409);
    r = await T.cmd(A.token, 'crystals.buy', { offer: '__proto__' });
    check('oferta inventada: recusada', r.status === 400);
    T.grant('ana_eco', (p) => { p.crystals = 1000; });
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'boostGold' });
    check('bônus de ouro: cobra e ativa 20 vitórias', r.status === 200 && r.json.state.crystals === 1000 - G.CRYSTAL_SHOP.boostGold.price && r.json.state.boosts.gold.wins === 20);
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'boostGold' });
    check('comprar de novo soma vitórias', r.status === 200 && r.json.state.boosts.gold.wins === 40);
    // vitória com bônus: ouro x1,5 e uma vitória a menos
    await T.teleport(A, 'bosque', bosque.spawn[0], bosque.spawn[1]);
    T.grant('ana_eco', (p) => { for (const id in p.monsters) { p.monsters[id].hpFrac = 1; p.monsters[id].ko = false; } });
    r = null;
    for (let i = 0; i < 5 && !(r && r.json && r.json.result && r.json.result.winner === 0); i++) r = await T.fightNearest(A);
    const rb = r && r.json && r.json.result ? r.json.result.rewards : null;
    // (pode ser um bando: o ouro usa a média de nível de todos os inimigos, como no servidor, e rende ECONOMY.packMult, v0.42)
    const enemies = r && r.json && r.json.battle ? r.json.battle.setup.teamB : null;
    const avgLv = enemies ? enemies.reduce((s, m) => s + m.level, 0) / enemies.length : 0;
    const packMult = r && r.json && r.json.battle && r.json.battle.setup.mode === 'pack' ? G.ECONOMY.packMult : 1;
    const goldBase = enemies ? G.battleGold(avgLv, 'wild') * G.ECONOMY.wildAlphaMult * packMult : 0;
    check('bônus de ouro aplicado na vitória (+50%)', rb && rb.won && rb.gold === Math.round(goldBase * 1.5) && rb.boosts.includes('gold'), JSON.stringify(rb && { gold: rb.gold, base: goldBase }));
    check('bônus desconta uma vitória', r && r.json.state.boosts.gold.wins === 39);
    // cura imediata
    T.grant('ana_eco', (p) => { const m = p.monsters[p.team[0]]; m.ko = true; m.hpFrac = 0; });
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'heal' });
    check('cura imediata revive e cura', r.status === 200 && Object.values(r.json.state.monsters).every((m) => !m.ko && m.hpFrac === 1));
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'heal' });
    check('cura sem ninguém ferido: recusada (não cobra)', r.status === 409);
    // Soberanos prontos
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'bossReset' });
    check('sem Soberano em espera: recusado', r.status === 409);
    T.grant('ana_eco', (p) => { p.bossAt = { rei_do_bosque: Date.now() - 1000 }; });
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'bossReset' });
    check('zera a espera dos Soberanos', r.status === 200 && !Object.keys(r.json.state.bossAt || {}).length);
    // Recarga de Energia (fórmula dos jogos chineses): +120 por compra, preço crescente no dia, até 8 por dia
    const EB = G.ENERGY.buy;
    T.grant('ana_eco', (p) => { p.energy = { v: 200, t: Date.now() }; p.crystals = Math.max(p.crystals, 1000); p.energyBuy = null; });
    let cr0 = (await T.state(A)).crystals;
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'energy' });
    check('Recarga de Energia: +' + EB.amount + ' (passa do teto) pelo primeiro preço (' + EB.prices[0] + ')', r.status === 200 && r.json.state.energy.v === 200 + EB.amount && r.json.state.crystals === cr0 - EB.prices[0], r.json.state && r.json.state.energy.v);
    const paid = [EB.prices[0]];
    for (let i = 1; i < EB.prices.length; i++) {
      cr0 = r.json.state.crystals;
      T.grant('ana_eco', (p) => { p.energy = { v: 100, t: Date.now() }; });
      r = await T.cmd(A.token, 'crystals.buy', { offer: 'energy' });
      paid.push(r.status === 200 ? cr0 - r.json.state.crystals : -1);
    }
    check('o preço sobe ao longo do dia (' + EB.prices.join(', ') + ')', paid.join(',') === EB.prices.join(','), paid.join(','));
    const crAfter = r.json.state.crystals;
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'energy' });
    check('no máximo ' + EB.prices.length + ' recargas por dia (a seguinte não cobra)', r.status === 409 && (await T.state(A)).crystals === crAfter);
    T.grant('ana_eco', (p) => { p.energyBuy.day = '2000-01-01'; });
    check('no dia seguinte o preço volta ao começo', G.energyBuyInfo(await T.state(A), Date.now()).price === EB.prices[0]);
    T.grant('ana_eco', (p) => { p.energy = { v: G.ENERGY.cap, t: Date.now() }; });
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'energy' });
    check('energia no limite (' + G.ENERGY.cap + '): recarga recusada', r.status === 409);
    // a fórmula: +1 a cada 6 min (240 por dia) até o teto de um dia inteiro; missões diárias dão mais um dia
    const perDay = Math.round(24 * 60 / G.ENERGY.regenMinutes);
    check('energia: +1 a cada 6 min, ' + perDay + ' por dia, teto de um dia inteiro', G.ENERGY.regenMinutes === 6 && perDay === 240 && G.ENERGY.max === perDay);
    check('missões diárias somam mais um dia de energia (o dobro da base)', G.DAILY_MISSIONS.reduce((a, m) => a + (m.reward.energy || 0), 0) === perDay);
    // poções especiais (v0.40): por cristais, só as garantidas; nada comprado com cristais depende de sorte
    check('Loja de Cristais: nenhuma poção na sorte (as de chefe são as garantidas, 100%)', ['harmony3', 'sovereign', 'celestial'].every((k) => !G.CRYSTAL_SHOP[k])
      && Object.values(G.CRYSTAL_SHOP).every((o) => !o.goods || !o.goods.potions || Object.keys(o.goods.potions).every((id) => G.POTIONS[id].sure)));
    check('garantidas: a Soberana custa 1.000 cristais (v0.50, pedido do dono do jogo; era 250) e a Celeste, 2.700', G.CRYSTAL_SHOP.sovereignSure.price === 1000 && G.CRYSTAL_SHOP.celestialSure.price === 2700
      && G.POTIONS.sovereignSure.boss === 'regional' && G.POTIONS.celestialSure.boss === 'global' && !G.WILD_POTION_IDS.includes('sovereignSure') && !G.WILD_POTION_IDS.includes('celestialSure'));
    // Harmonia Garantida: o custo médio de antes (a Harmonia custava 8 cristais cada: 3 por 24) no selvagem mais difícil
    // em que ela vale: mesmo nível do seu monstro mais forte e docilidade no piso (refeito com as fórmulas do jogo)
    const minTame = G.tameChance({ docility: 0, level: G.MAX_LEVEL }, G.MAX_LEVEL, G.POTIONS.harmony.efficacy, 0);
    const harmonyFair = Math.ceil(8 / minTame - 1e-9);
    check('Harmonia Garantida: 8 cristais / a menor chance com a Harmonia (' + minTame.toFixed(3) + ') = ' + harmonyFair + ' cristais', harmonyFair === 250
      && G.CRYSTAL_SHOP.harmonySure.price === harmonyFair && G.docilityChance({ docility: 0, level: 1 }) === 0.02 && G.tameLevelMult(50, 50) === G.TAME_LEVEL.same
      && G.WILD_POTION_IDS.includes('harmonySure') && !G.POTIONS.harmonySure.boss, String(G.CRYSTAL_SHOP.harmonySure.price));
    T.grant('ana_eco', (p) => { p.crystals = Math.max(p.crystals, 3000); });
    st = await T.state(A);
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'celestialSure' });
    check('Poção Celeste Garantida por cristais', r.status === 200 && r.json.state.potions.celestialSure === (st.potions.celestialSure || 0) + 1 && r.json.state.crystals === st.crystals - G.CRYSTAL_SHOP.celestialSure.price);
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'celestial' });
    check('a Poção Celeste comum (na sorte) não se compra com cristais', r.status === 400);
    T.grant('ana_eco', (p) => { p.crystals = Math.max(p.crystals, 3000); });   // (o resto da seção ainda gasta cristais)
    st = await T.state(A);
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'harmonySure' });
    check('Poção Harmonia Garantida por cristais', r.status === 200 && r.json.state.potions.harmonySure === (st.potions.harmonySure || 0) + 1 && r.json.state.crystals === st.crystals - G.CRYSTAL_SHOP.harmonySure.price);
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'harmony3' });
    check('as Poções Harmonia comuns (na sorte) não se compram mais com cristais', r.status === 400);
    // tinta
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'dye', monster: monId, hue: 13 });
    check('tom fora da lista: recusado', r.status === 400);
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'dye', monster: 'm-de-outro', hue: G.DYE_HUES[3] });
    check('tinta em monstro que não é seu: recusada', r.status === 404);
    const hue = G.DYE_HUES.find((h) => h !== Math.round(st.monsters[monId].colors.h));
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'dye', monster: monId, hue });
    check('tinta muda a cor principal', r.status === 200 && r.json.state.monsters[monId].colors.h === hue);
    // criatura única (chefe docilizado): as cores são só dela; a tinta não muda nada, então é recusada (sem cobrar)
    T.grant('ana_eco', (p) => { p.monsters[monId].model = 'rei_do_bosque'; });
    st = await T.state(A);
    r = await T.cmd(A.token, 'crystals.buy', { offer: 'dye', monster: monId, hue: G.DYE_HUES.find((h) => h !== hue) });
    check('tinta em criatura única (chefe): recusada, sem gastar cristais', r.status === 409 && /criatura única/.test(r.json.error) && (await T.state(A)).crystals === st.crystals);
    T.grant('ana_eco', (p) => { delete p.monsters[monId].model; });
    // cosméticos: comprar com cristais, usar, tirar (só aparência)
    T.grant('ana_eco', (p) => { p.crystals = Math.max(p.crystals, 400); });
    r = await T.cmd(A.token, 'cosmetic.buy', { id: 'naoexiste' });
    check('cosmético inválido: recusado', r.status === 400);
    r = await T.cmd(A.token, 'cosmetic.buy', { id: 'nomeAssinante' });
    check('exclusivo de assinante não se compra', r.status === 409);
    r = await T.cmd(A.token, 'cosmetic.equip', { kind: 'nameColor', id: 'nomeDourado' });
    check('usar cosmético que não tem: recusado', r.status === 409);
    st = await T.state(A);
    r = await T.cmd(A.token, 'cosmetic.buy', { id: 'nomeDourado' });
    check('comprar a cor do nome (cristais saem)', r.status === 200 && r.json.state.crystals === st.crystals - G.COSMETICS.nomeDourado.price && r.json.state.cosmetics.owned.nomeDourado);
    r = await T.cmd(A.token, 'cosmetic.buy', { id: 'nomeDourado' });
    check('não compra o mesmo duas vezes', r.status === 409);
    r = await T.cmd(A.token, 'cosmetic.equip', { kind: 'aura', id: 'nomeDourado' });
    check('cosmético no lugar errado: recusado', r.status === 400);
    A.c.drain();
    r = await T.cmd(A.token, 'cosmetic.equip', { kind: 'nameColor', id: 'nomeDourado' });
    const up = await A.c.waitFor((x) => x.t === '+' && x.nc === G.COSMETICS.nomeDourado.color, 3000);
    check('usar: o nome muda de cor no mundo na hora', r.status === 200 && !!up);
    A.c.drain();
    r = await T.cmd(A.token, 'cosmetic.buy', { id: 'auraChamas' });
    const auraUp = await A.c.waitFor((x) => x.t === '+' && x.au === 'auraChamas', 3000);
    check('comprou a aura: já fica em uso (v0.30) e todos no mapa a veem embaixo do treinador', r.status === 200 && r.json.state.cosmetics.aura === 'auraChamas' && !!auraUp);
    r = await T.cmd(A.token, 'cosmetic.equip', { kind: 'aura', id: null });
    const auraOff = await A.c.waitFor((x) => x.t === '+' && !x.au, 3000);
    check('tirar a aura: some do mapa', r.status === 200 && !r.json.state.cosmetics.aura && !!auraOff);
    r = await T.cmd(A.token, 'cosmetic.equip', { kind: 'aura', id: 'auraChamas' });
    check('aura comprada e em uso', r.status === 200 && r.json.state.cosmetics.aura === 'auraChamas');
    {
      const pos = T.world.presence(A.id);
      if (!pos || T.content().maps[pos.map].safe) await T.teleport(A, 'bosque', T.content().maps.bosque.spawn[0], T.content().maps.bosque.spawn[1]);
      await T.cmd(A.token, 'dev.heal');
      const fb = await T.fightNearest(A);
      const setup = fb && fb.json && fb.json.battle && fb.json.battle.setup;
      check('na luta, a aura vai com os monstros do dono (só visual)', !!setup && setup.teamA.every((m) => setup.auras && setup.auras[m.id] === 'auraChamas'));
      await T.cmd(A.token, 'encounter.leave');
    }
    // extrato
    r = await T.cmd(A.token, 'crystals.log');
    check('extrato registra os gastos com o motivo', r.status === 200 && r.json.log.length >= 7 && r.json.log.some((e) => e.delta === -G.CRYSTAL_SHOP.dye.price && /Tinta/.test(e.reason)));
    check('extrato não aparece no progresso', !('_ledger' in r.json.state));
    // recompensas com cristais: conquista
    st = await T.state(A);
    check('conquista "Primeira vitória" deu cristais (extrato)', (await T.cmd(A.token, 'crystals.log')).json.log.some((e) => e.delta === 5 && /Primeira vitória/.test(e.reason)));
    // carta com cristais e DNA (anexos)
    T.game.sendMail(A.id, { subject: 'Presente', body: 'Teste', attach: { crystals: 7, dna: 9 } });
    r = await T.cmd(A.token, 'mail.list');
    const mail = r.json.mail[0];
    r = await T.cmd(A.token, 'mail.claim', { id: mail.id });
    check('carta com cristais e DNA', r.status === 200 && r.json.state.crystals === st.crystals + 7 && r.json.state.dna === st.dna + 9);

    // ---------------- Mercado de Jogadores ----------------
    section('Mercado de Jogadores');
    const done = { step: 9, n: 0, done: true, started: 1, finished: 1 };
    T.grant('ana_eco', (p) => { p.quests.primeiros_passos = done; p.gold = 20000; p.dna = 5000; p.crystals = 0; });
    r = await T.cmd(B.token, 'market.create', { kind: 'gold', side: 'sell', qty: 1000, price: 3 });
    check('antes do prólogo: não vende no mercado', r.status === 409 && /prólogo/.test(r.json.error));
    r = await T.cmd(B.token, 'market.book', { kind: 'gold' });
    check('antes do prólogo: pode olhar', r.status === 200 && r.json.open === false);
    T.grant('bia_eco', (p) => { p.quests.primeiros_passos = done; p.crystals = 200; p.gold = 0; p.dna = 0; });
    for (const bad of [{ kind: 'pedra', side: 'sell', qty: 1000, price: 3 }, { kind: 'gold', side: 'dar', qty: 1000, price: 3 }, { kind: 'gold', side: 'sell', qty: 50, price: 3 },
      { kind: 'gold', side: 'sell', qty: 1000, price: 0 }, { kind: 'gold', side: 'sell', qty: 1000.5, price: 3 }, { kind: 'gold', side: 'sell', qty: 1000, price: 1e9 }]) {
      r = await T.cmd(A.token, 'market.create', bad);
      if (r.status !== 400) break;
    }
    check('ofertas malformadas: recusadas', r.status === 400);
    r = await T.cmd(A.token, 'market.create', { kind: 'gold', side: 'sell', qty: 99999, price: 3 });
    check('vender ouro que não tem: recusado', r.status === 409);
    r = await T.cmd(A.token, 'market.create', { kind: 'gold', side: 'sell', qty: 5000, price: 12 });
    const offGold = r.json.offer;
    check('lote de ouro à venda: o ouro fica guardado', r.status === 200 && r.json.state.gold === 15000 && offGold.unit === 12 / 5000 * 1000);
    r = await T.cmd(A.token, 'market.fill', { id: offGold.id });
    check('aceitar a própria oferta: recusado', r.status === 409);
    r = await T.cmd(B.token, 'market.book', { kind: 'gold' });
    check('a oferta aparece no livro (com o nome de quem vende)', r.status === 200 && r.json.sells.some((o) => o.id === offGold.id && o.seller === 'Ana Eco' && !o.mine));
    r = await T.cmd(B.token, 'market.fill', { id: offGold.id });
    let sa = await T.state(A);
    check('compra de ouro: paga cristais e leva o lote', r.status === 200 && r.json.state.crystals === 188 && r.json.state.gold === 5000);
    check('quem vendeu recebe os cristais menos a taxa', sa.crystals === 12 - G.marketFee(12) && sa.stats.marketSales === 1);
    r = await T.cmd(B.token, 'market.fill', { id: offGold.id });
    check('a mesma oferta não fecha duas vezes', r.status === 404);
    r = await T.cmd(A.token, 'mail.list');
    check('quem vendeu recebe uma carta do Mercado', r.json.mail.some((x) => x.sender === 'Mercado de Jogadores' && /Vendido/.test(x.subject)));
    // pedido de compra de DNA: os cristais ficam guardados
    r = await T.cmd(B.token, 'market.create', { kind: 'dna', side: 'buy', qty: 1000, price: 30 });
    const offDna = r.json.offer;
    check('pedido de compra de DNA guarda os cristais', r.status === 200 && r.json.state.crystals === 158);
    r = await T.cmd(A.token, 'market.fill', { id: offDna.id });
    sa = await T.state(A);
    let sbb = await T.state(B);
    check('atender o pedido: entrega o DNA e recebe os cristais menos a taxa', r.status === 200 && sa.dna === 4000 && sa.crystals === 12 - G.marketFee(12) + 30 - G.marketFee(30) && sbb.dna === 1000);
    // monstro à venda
    // (o vendido é do nível 12; v0.46, trava das trocas: ninguém vende nem compra monstro 5 ou mais níveis acima do seu
    // maior monstro docilizado com poção, m.caught)
    T.grant('ana_eco', (p) => { const base = p.monsters[p.team[0]]; const m = JSON.parse(JSON.stringify(base)); m.id = 'mVenda1'; m.name = 'Vendido'; m.level = 12; m.xp = 0; p.monsters[m.id] = m; p.reserve.push(m.id); for (const id of Object.keys(p.monsters)) delete p.monsters[id].caught; });
    T.grant('bia_eco', (p) => { for (const id of Object.keys(p.monsters)) delete p.monsters[id].caught; });
    r = await T.cmd(A.token, 'market.create', { kind: 'monster', monster: 'mVenda1', price: 50 });
    check('trava das trocas: vender monstro 5+ níveis acima do seu maior docilizado com poção, recusado', r.status === 409 && /não pode ser vendido/.test(r.json.error) && /até o nível 4,/.test(r.json.error), r.json.error);
    T.grant('ana_eco', (p) => { p.monsters.mVenda1.caught = true; });
    r = await T.cmd(A.token, 'market.create', { kind: 'monster', monster: 'mVenda1', price: 50 });
    const offMon = r.json.offer;
    check('monstro à venda sai da coleção', r.status === 200 && !r.json.state.monsters.mVenda1 && offMon.monster.name === 'Vendido');
    r = await T.cmd(B.token, 'market.monsters', { family: offMon.monster.family });
    check('busca de monstros por família (com o limite de troca de quem busca)', r.status === 200 && r.json.offers.some((o) => o.id === offMon.id) && r.json.levelMax === 4);
    r = await T.cmd(B.token, 'market.monsters', { family: 'dragao' });
    check('família inventada: recusada', r.status === 400);
    r = await T.cmd(B.token, 'market.fill', { id: offMon.id });
    check('... e comprar monstro 5+ níveis acima do seu maior docilizado também (os cristais ficam)', r.status === 409 && /acima do que você pode receber: até o nível 4,/.test(r.json.error), r.json.error);
    T.grant('bia_eco', (p) => { const b = JSON.parse(JSON.stringify(p.monsters[p.team[0]])); b.id = 'mBiaDocil'; b.level = 8; b.xp = 0; b.caught = true; p.monsters[b.id] = b; p.reserve.push(b.id); });
    const crB = (await T.state(B)).crystals;
    r = await T.cmd(B.token, 'market.fill', { id: offMon.id });
    check('compra de monstro: vai para a coleção de quem comprou', r.status === 200 && Object.values(r.json.state.monsters).some((m) => m.name === 'Vendido') && r.json.state.crystals === crB - 50);
    check('... sem a marca de docilizado (não foi quem comprou que docilizou)', r.status === 200 && Object.values(r.json.state.monsters).some((m) => m.name === 'Vendido' && !m.caught));
    // cancelar devolve
    r = await T.cmd(A.token, 'market.create', { kind: 'gold', side: 'sell', qty: 1000, price: 5 });
    const offC = r.json.offer;
    const goldBefore = r.json.state.gold;
    r = await T.cmd(B.token, 'market.cancel', { id: offC.id });
    check('cancelar oferta de outro: recusado', r.status === 404);
    r = await T.cmd(A.token, 'market.cancel', { id: offC.id });
    check('cancelar devolve o que estava guardado', r.status === 200 && r.json.state.gold === goldBefore + 1000);
    // limite de ofertas abertas
    for (let i = 0; i < 10; i++) r = await T.cmd(A.token, 'market.create', { kind: 'gold', side: 'sell', qty: 100, price: 1 });
    r = await T.cmd(A.token, 'market.create', { kind: 'gold', side: 'sell', qty: 100, price: 1 });
    check('limite de ofertas abertas por jogador', r.status === 409 && /ofertas abertas/.test(r.json.error));
    // oferta vencida volta ao dono
    const goldNow = (await T.state(A)).gold;
    T.db.raw.prepare("UPDATE market_offers SET expires = 1 WHERE account_id = ? AND status = 'open'").run(A.id);
    r = await T.cmd(A.token, 'market.mine');
    check('ofertas vencidas voltam para o dono', r.status === 200 && r.json.open.length === 0 && r.json.state.gold === goldNow + 1000 && r.json.closed.some((o) => o.status === 'expired'));
    // monstro único (Boss Global) não vai ao mercado
    T.grant('ana_eco', (p) => { const base = p.monsters[p.team[0]]; const m = JSON.parse(JSON.stringify(base)); m.id = 'mUnico'; m.origin = { boss: 'hidra_do_brejo', type: 'global' }; p.monsters[m.id] = m; p.reserve.push(m.id); });
    r = await T.cmd(A.token, 'market.create', { kind: 'monster', monster: 'mUnico', price: 999 });
    check('monstro único não pode ser vendido', r.status === 409);

    // ---------------- troca direta com cristais e DNA ----------------
    section('Troca com cristais e DNA');
    await T.online(B);
    const cells = T.freeCells('vila', 10);
    await T.teleport(A, 'vila', cells[0][0], cells[0][1]);
    await T.teleport(B, 'vila', cells[1][0], cells[1][1]);
    T.grant('ana_eco', (p) => { p.crystals = 100; p.dna = 500; });
    const a1 = await T.state(A), b1 = await T.state(B);
    A.c.drain(); B.c.drain();
    A.c.send({ t: 'trade.request', id: B.c.me });
    await B.c.waitFor((x) => x.t === 'trade.request');
    B.c.send({ t: 'trade.accept' });
    await A.c.waitFor((x) => x.t === 'trade' && x.trade);
    A.c.send({ t: 'trade.offer', crystals: 999 });
    let m = await A.c.waitFor((x) => x.t === 'err');
    check('oferecer cristais que não tem: recusado', m && /cristais/.test(m.text));
    A.c.send({ t: 'trade.offer', crystals: 40, dna: 200 });
    m = await B.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.them.offer.crystals === 40);
    check('o outro vê os cristais, o DNA e a taxa', m && m.trade.them.offer.dna === 200 && m.trade.them.offer.fee === G.marketFee(40));
    A.c.send({ t: 'trade.ready' }); B.c.send({ t: 'trade.ready' });
    await A.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.phase === 'confirm');
    A.c.send({ t: 'trade.confirm' }); B.c.send({ t: 'trade.confirm' });
    await A.c.waitFor((x) => x.t === 'trade.done');
    const a2 = await T.state(A), b2 = await T.state(B);
    check('troca: cristais saem de um e chegam no outro menos a taxa', a2.crystals === a1.crystals - 40 && b2.crystals === b1.crystals + 40 - G.marketFee(40));
    check('troca: DNA passa inteiro', a2.dna === a1.dna - 200 && b2.dna === b1.dna + 200);
    r = await T.cmd(B.token, 'crystals.log');
    check('extrato mostra a troca', r.json.log.some((e) => /troca com Ana Eco/.test(e.reason) && e.delta === 40 - G.marketFee(40)));

    // ---------------- compras de teste (servidor dev) ----------------
    section('Compras com dinheiro: modo de teste');
    r = await T.cmd(B.token, 'store.products');
    check('catálogo dos pacotes (sem Play configurada, com modo de teste)', r.status === 200 && r.json.play === false && r.json.test === true && r.json.packs.some((k) => k.id === 'cristais_60' && k.crystals === 60));
    const crB0 = (await T.state(B)).crystals;
    r = await T.cmd(B.token, 'store.test', { product: 'cristais_330' });
    check('compra de teste entrega os cristais (com bônus)', r.status === 200 && r.json.state.crystals === crB0 + 330 && r.json.state.stats.crystalsBought === 330);
    const stP = await T.state(B);
    r = await T.cmd(B.token, 'store.test', { product: 'pacote_inicial' });
    // v0.40: compra com dinheiro não traz poção (docilizar depende de sorte): as 5 Serenas e a Soberana viraram o ouro
    // do preço delas na loja da vila (5 × 100 + 600 = 1.100 pelos preços da v0.40, somados aos 1.000 de antes; o pacote vendido fica igual)
    const pk = T.content().packs.pacote_inicial;
    // (uma conquista que abra no mesmo comando também dá prêmio: entra na conta)
    const stP1 = r.json.state || {};
    const achP = Object.keys(stP1.achievements || {}).filter((id) => !(stP.achievements || {})[id]).map((id) => T.content().achievements[id].rewards || {});
    const achSum = (k) => achP.reduce((a, x) => a + (x[k] || 0), 0);
    check('pacote inicial: cristais, ouro (2.100, com o das poções de antes) e DNA, sem poção', r.status === 200 && pk.rewards.gold === 2100 && !pk.rewards.potions
      && stP1.crystals === stP.crystals + 200 + achSum('crystals') && stP1.gold === stP.gold + 2100 + achSum('gold') && stP1.dna === stP.dna + 200 + achSum('dna')
      && G.POTION_IDS.every((id) => (stP1.potions[id] || 0) === (stP.potions[id] || 0) + achP.reduce((a, x) => a + ((x.potions || {})[id] || 0), 0)),
      JSON.stringify(r.json.state ? { gold: stP1.gold - stP.gold, dna: stP1.dna - stP.dna, crystals: stP1.crystals - stP.crystals, ach: achP } : r.json));
    r = await T.cmd(B.token, 'store.test', { product: 'pacote_inicial' });
    check('pacote inicial só uma vez por conta', r.status === 409);
    // v0.46: o Pacote do Apoiador Oficial (R$ 90): o título e o traje que mostra a perfeição dos monstros no mapa
    r = await T.cmd(B.token, 'store.test', { product: 'pacote_apoiador' });
    check('pacote do apoiador: o Traje de Apoiador Oficial e o título Apoiador Oficial', r.status === 200 && r.json.state.items.sk_apoiador === 1 && r.json.state.titles.includes('Apoiador Oficial'), JSON.stringify(r.json.error || ''));
    r = await T.cmd(B.token, 'store.test', { product: 'pacote_apoiador' });
    check('pacote do apoiador só uma vez por conta', r.status === 409);
    r = await T.cmd(B.token, 'store.test', { product: 'nao_existe' });
    check('pacote inventado: recusado', r.status === 404);
    r = await T.cmd(B.token, 'store.test', { product: 'passe_30_dias' });
    check('passe de 30 dias ativado', r.status === 200 && r.json.state.pass && r.json.state.pass.until > Date.now() + 29 * 86400e3);
    const crPass = r.json.state.crystals;
    r = await T.cmd(B.token, 'store.pass');
    check('passe: cristais do dia', r.status === 200 && r.json.state.crystals === crPass + 30);
    r = await T.cmd(B.token, 'store.pass');
    check('passe: uma vez por dia', r.status === 409);
    r = await T.cmd(B.token, 'store.history');
    check('histórico de compras do jogador', r.status === 200 && r.json.purchases.length === 4 && r.json.purchases.every((x) => x.provider === 'teste' && x.status === 'credited'));
    r = await T.cmd(B.token, 'crystals.log');
    check('extrato mostra as compras', r.json.log.some((e) => /compra: Bolsa de Cristais/.test(e.reason) && e.delta === 330));
    r = await T.req('GET', '/.well-known/assetlinks.json');
    check('sem app Android configurado: assetlinks 404', r.status === 404);
    r = await T.req('POST', '/api/store/play', { productId: 'cristais_60', token: 'ok-token-9999' }, B.token);
    check('sem Play configurada: compra pela Play recusada', r.status === 503);

    // v0.47 (pedido do dono do jogo: a loja mais à vista e os pacotes mais atraentes): os selos saem do servidor
    section('Loja em destaque (v0.47): selos, o que vem e as ofertas do canto do mapa');
    {
      r = await T.cmd(B.token, 'store.products');
      const K = Object.fromEntries(r.json.packs.map((k) => [k.id, k]));
      const lojaC = T.content().packs;
      check('bônus dos pacotes de cristais (o bônus sobre a base) e o melhor preço por cristal só no Tesouro',
        K.cristais_330.bonusPct === 10 && K.cristais_700.bonusPct === 17 && K.cristais_1500.bonusPct === 25 && K.cristais_60.bonusPct == null
        && r.json.packs.filter((k) => k.bestRate).map((k) => k.id).join() === 'cristais_1500', JSON.stringify(r.json.packs.map((k) => [k.id, k.bonusPct, k.bestRate])));
      const pct = (k) => Math.floor(lojaC[k.id].value / lojaC[k.id].priceNum * 10) * 10;
      const withValue = r.json.packs.filter((k) => lojaC[k.id].value != null);
      check('"% de valor" = o valor em reais ÷ o preço, para baixo de 10 em 10 (só nos pacotes com "value")',
        withValue.length >= 5 && withValue.every((k) => k.valuePct === pct(k) && k.valuePct > 100) && r.json.packs.filter((k) => lojaC[k.id].value == null).every((k) => k.valuePct == null)
        && K.pacote_inicial.valuePct === 210 && K.passe_temporada.valuePct === 290, JSON.stringify(withValue.map((k) => [k.id, k.valuePct])));
      check('seções da Loja: cristais, passes e especiais', ['cristais_60', 'cristais_330', 'cristais_700', 'cristais_1500'].every((id) => K[id].cat === 'crystals')
        && ['passe_temporada', 'passe_pesca', 'assinatura_mensal', 'passe_30_dias'].every((id) => K[id].cat === 'passes') && K.pacote_inicial.cat === 'special' && K.pacote_apoiador.cat === 'special');
      const pass = T.content().pass, premCrystals = pass.tiers.reduce((a, t) => a + ((t.premium && t.premium.crystals) || 0), 0);
      check('o que vem no Passe de Temporada: a trilha premium inteira somada (com a Grande Fênix) e o +50% de XP',
        K.passe_temporada.contents.rewards.crystals === premCrystals && K.passe_temporada.contents.rewards.items.sl_grande_fenix === 1 && K.passe_temporada.contents.perks.some((t) => /\+50% de XP/.test(t)));
      check('o que vem na assinatura (o que não é prêmio vai em perks) e no Pacote do Apoiador (o traje e o título)',
        K.assinatura_mensal.contents.perks.length >= 5 && K.pacote_apoiador.contents.rewards.items.sk_apoiador === 1 && K.pacote_apoiador.contents.rewards.titles.includes('Apoiador Oficial'));
      check('o festival tem prazo (o fim da edição) e o passe também (o fim da temporada)', K.passe_pesca.limited === true && K.passe_pesca.until > Date.now() && K.passe_temporada.until > Date.now() && !K.passe_temporada.limited);
      // as ofertas do canto: só o que este jogador pode comprar agora (B já comprou o inicial e o do apoiador e tem o passe de 30 dias)
      const fB = r.json.featured;
      check('ofertas do canto: no máximo 4, sem o que o jogador já comprou ou já tem ativo', fB.length <= 4 && fB.length >= 1 && !fB.includes('pacote_inicial') && !fB.includes('pacote_apoiador') && !fB.includes('passe_30_dias')
        && fB.every((id) => lojaC[id].featured), JSON.stringify(fB));
      const novo = await T.newPlayer('vitrine_nova', 'Vitrine Nova');
      r = await T.cmd(novo.token, 'store.products');
      check('jogador novo: o Pacote Inicial é a primeira oferta do canto (a ordem é a de "featured")', r.json.featured[0] === 'pacote_inicial'
        && r.json.featured.every((id, i, a) => i === 0 || lojaC[a[i - 1]].featured <= lojaC[id].featured), JSON.stringify(r.json.featured));
      // "Mais comprado": jogadores diferentes que compraram nos últimos 30 dias (pelo menos 3); a tela só recebe o selo
      const buyers = () => Object.fromEntries(T.db.raw.prepare("SELECT product_id, COUNT(DISTINCT account_id) AS n FROM purchases WHERE status = 'credited' GROUP BY product_id").all().map((x) => [x.product_id, x.n]));
      const bestNow = async (pl) => (await T.cmd(pl.token, 'store.products')).json.packs.filter((k) => k.best).map((k) => k.id).sort().join();
      const expected = () => { const b = buyers(); const top = Math.max(0, ...Object.values(b)); return top >= 3 ? Object.keys(b).filter((id) => b[id] === top).sort().join() : ''; };
      const comp = [];
      for (let i = 0; i < 3; i++) {
        comp.push(await T.newPlayer('comprador_' + i, 'Comprador ' + i));
        await T.cmd(comp[i].token, 'store.test', { product: 'cristais_60' });
        if (i === 1) check('com 2 compradores ainda não há "Mais comprado" (pelo menos 3)', buyers().cristais_60 === 2 && (await bestNow(novo)) === expected());
      }
      const b3 = await bestNow(novo);
      check('com 3 compradores diferentes, "Mais comprado" no pacote que mais gente comprou (a conta é a do banco)', b3 === expected() && b3.split(',').includes('cristais_60'), b3 + ' x ' + expected());
      r = await T.cmd(novo.token, 'store.products');
      check('a tela não recebe quantos compraram (só o selo)', !JSON.stringify(r.json).includes('"sales"') && r.json.packs.every((k) => !('n' in k) && !('buyers' in k)));
    }

    section('Passe de Temporada');
    {
      r = await T.cmd(B.token, 'pass.info');
      const P0 = r.json && r.json.pass;
      check('passe da temporada atual: 30 níveis, começa do zero, sem premium', r.status === 200 && P0.tiers.length === 30 && P0.xp === 0 && !P0.premium && P0.season >= 1 && P0.end > Date.now());
      r = await T.cmd(B.token, 'pass.claim', { tier: 0, track: 'free' });
      check('prêmio de nível ainda não alcançado: recusado', r.status === 409);
      // pontos por jogar: a recompensa diária dá pontos
      T.grant('bia_eco', (p) => { p.daily.last = null; });
      r = await T.cmd(B.token, 'daily.claim');
      check('recompensa diária dá pontos de passe', r.status === 200 && r.json.state.seasonPass.xp === P0.xpTable.daily);
      T.grant('bia_eco', (p) => { p.seasonPass.xp = 250; });
      r = await T.cmd(B.token, 'pass.claim', { tier: 1, track: 'free' });
      const freeR = T.content().pass.tiers[1].free;
      check('nível alcançado: pega o prêmio grátis', r.status === 200 && r.json.got.length > 0 && r.json.pass.claimed.free.includes(1), JSON.stringify(freeR));
      r = await T.cmd(B.token, 'pass.claim', { tier: 1, track: 'free' });
      check('não pega o mesmo prêmio duas vezes', r.status === 409);
      r = await T.cmd(B.token, 'pass.claim', { tier: 1, track: 'premium' });
      check('trilha premium sem o passe premium: recusada', r.status === 409);
      r = await T.cmd(B.token, 'pass.claim', { tier: 99, track: 'free' });
      check('nível inexistente: recusado', r.status === 400);
      r = await T.cmd(B.token, 'store.test', { product: 'passe_temporada' });
      check('comprar o premium libera a trilha premium', r.status === 200 && r.json.state.seasonPass.premium === true);
      const crBefore = r.json.state.crystals;
      r = await T.cmd(B.token, 'pass.claim', { tier: 1, track: 'premium' });
      check('com o premium: pega o prêmio premium', r.status === 200 && r.json.pass.claimed.premium.includes(1));
      r = await T.cmd(B.token, 'store.test', { product: 'passe_temporada' });
      check('comprar de novo na mesma temporada vira cristais', r.status === 200 && r.json.state.crystals === crBefore + (r.json.state.crystals - crBefore) && r.json.state.crystals >= crBefore + 150);
      T.grant('bia_eco', (p) => { p.seasonPass.xp = 3000; });
      r = await T.cmd(B.token, 'pass.claim', { tier: 29, track: 'premium' });
      check('último nível premium: cosmético exclusivo e título', r.status === 200 && r.json.state.cosmetics.owned.auraTemporada && r.json.state.titles.includes('Campeão da Temporada'));
      r = await T.cmd(B.token, 'cosmetic.equip', { kind: 'aura', id: 'auraTemporada' });
      check('o exclusivo do passe pode ser usado', r.status === 200);
      // v0.30: pegar tudo de uma vez (os dois lados, só os alcançados e não pegos; cada um no extrato com o nível)
      r = await T.cmd(B.token, 'pass.info');
      const left = r.json.pass.claimable;
      const before = r.json.state.gold, crB = r.json.state.crystals;
      check('o passe diz quantos prêmios esperam (pegar tudo)', left === 30 * 2 - 3, String(left));
      r = await T.cmd(B.token, 'pass.claimAll');
      const tiers = T.content().pass.tiers;
      const goldAll = tiers.reduce((a, t, i) => a + ((i !== 1 && t.free && t.free.gold) || 0) + ((i !== 1 && i !== 29 && t.premium && t.premium.gold) || 0), 0);
      check('pegar tudo: todos os prêmios alcançados de uma vez, com o total para a tela', r.status === 200 && r.json.n === left && r.json.pass.claimable === 0
        && r.json.state.gold === before + goldAll && r.json.total.gold === goldAll && r.json.state.crystals > crB, JSON.stringify(r.json.total || r.json).slice(0, 200));
      r = await T.cmd(B.token, 'pass.claimAll');
      check('... e de novo: nada para pegar (recusado)', r.status === 409);
      r = await T.cmd(B.token, 'crystals.log');
      check('... cada prêmio entra no extrato com o seu nível', r.json.log.some((e) => /passe de temporada: nível 30/.test(e.reason)) && r.json.log.some((e) => /passe de temporada: nível 5/.test(e.reason)));
      T.grant('bia_eco', (p) => { p.seasonPass.season = 0; });
      r = await T.cmd(B.token, 'pass.info');
      check('na virada da temporada o passe recomeça', r.status === 200 && r.json.pass.xp === 0 && !r.json.pass.premium && !r.json.pass.claimed.free.length);
    }

    section('Assinatura mensal (modo de teste)');
    {
      r = await T.cmd(B.token, 'store.test', { product: 'assinatura_mensal' });
      const st = r.json.state;
      check('assinatura ativa por 30 dias', r.status === 200 && st.sub && st.sub.until > Date.now() + 29 * 86400e3);
      check('assinante: teto de energia maior (' + G.ENERGY.sub.max + ') e recuperação mais rápida', G.energyInfo(st, Date.now()).max === G.ENERGY.sub.max && G.ENERGY.sub.max > G.ENERGY.max && G.energyInfo(st, Date.now()).per < G.ENERGY.regenMinutes * 60000);
      r = await T.cmd(B.token, 'cosmetic.equip', { kind: 'nameColor', id: 'nomeAssinante' });
      check('assinante usa o Nome de Assinante', r.status === 200);
      r = await T.cmd(B.token, 'world.places');
      check('viagem rápida grátis para assinantes', r.status === 200 && r.json.free === true);
      T.grant('bia_eco', (p) => { p.daily.last = null; });
      const cr0 = (await T.state(B)).crystals;
      r = await T.cmd(B.token, 'daily.claim');
      check('assinante ganha +' + G.SUBSCRIPTION.dailyCrystals + ' cristais na recompensa diária', r.status === 200 && r.json.state.crystals >= cr0 + G.SUBSCRIPTION.dailyCrystals && r.json.got.some((x) => /assinatura/.test(x)));
      T.grant('bia_eco', (p) => { p.sub.until = Date.now() - 1000; });
      const st2 = await T.state(B);
      check('assinatura vencida: benefícios acabam', G.energyInfo(st2, Date.now()).max === G.ENERGY.max && !G.cosmeticOn(st2, 'nameColor', Date.now()));
      r = await T.cmd(B.token, 'cosmetic.equip', { kind: 'nameColor', id: 'nomeAssinante' });
      check('sem assinatura, o Nome de Assinante não pode ser usado', r.status === 409);
    }

    section('Traços de batalha aprendidos lutando (v0.43)');
    {
      const bosque = T.content().maps.bosque;
      await T.teleport(A, 'bosque', bosque.spawn[0], bosque.spawn[1]);
      const goal = G.BATTLE_TRAITS.veteran.goal.n;
      const prep = (fn) => T.grant('ana_eco', (p) => { for (const id of p.team) { const m = p.monsters[id]; m.hpFrac = 1; m.ko = false; m.deeds = { battles: goal - 1 }; fn(m); } });
      const fight = async () => { let rr = null; for (let i = 0; i < 6 && !(rr && rr.status === 200 && rr.json.result); i++) rr = await T.fightNearest(A); return rr; };
      // espaço vazio: o traço entra nele
      prep((m) => { m.learned = []; m.btraits = []; });
      r = await fight();
      let stT = await T.state(A);
      const nt = r && r.json && r.json.result && r.json.result.rewards ? r.json.result.rewards.newTraits || [] : [];
      const fought = r && r.json && r.json.battle ? r.json.battle.setup.teamA.map((m) => m.id).filter((id) => stT.monsters[id]) : [];
      check('a luta soma os feitos e ensina o traço da meta cumprida (Veterano), que entra no espaço vazio', fought.length > 0
        && fought.every((id) => stT.monsters[id].learned.includes('veteran') && stT.monsters[id].btraits.some((bt) => bt.id === 'veteran') && stT.monsters[id].deeds.battles >= goal)
        && nt.some((x) => x.trait === 'veteran' && x.equipped), JSON.stringify(nt));
      // espaços cheios: entra no lugar do mais antigo destrancado (o trancado fica)
      prep((m) => { m.learned = ['executioner', 'medic']; m.btraits = [{ id: 'executioner', at: 1 }, { id: 'medic', at: 2, lock: true }]; });
      r = await fight();
      stT = await T.state(A);
      check('espaços cheios: o novo entra no lugar do mais antigo destrancado; o trancado fica', fought.length > 0
        && fought.every((id) => { const b = stT.monsters[id].btraits.map((x) => x.id).sort().join(); return b === 'medic,veteran'; }), JSON.stringify([r && r.status, fought.map((id) => stT.monsters[id].btraits.map((x) => x.id) + '|' + stT.monsters[id].learned)]));
      // os dois trancados: fica só aprendido
      prep((m) => { m.learned = ['executioner', 'medic']; m.btraits = [{ id: 'executioner', at: 1, lock: true }, { id: 'medic', at: 2, lock: true }]; });
      r = await fight();
      stT = await T.state(A);
      check('os dois espaços trancados: o traço novo fica só aprendido', fought.length > 0
        && fought.every((id) => stT.monsters[id].learned.includes('veteran') && stT.monsters[id].btraits.map((x) => x.id).sort().join() === 'executioner,medic'), JSON.stringify([r && r.status, fought.map((id) => stT.monsters[id].btraits.map((x) => x.id) + '|' + stT.monsters[id].learned)]));
      // cada traço se aprende uma vez só (trocado no Laboratório, não volta sozinho)
      prep((m) => { m.learned = ['veteran']; m.btraits = []; });
      r = await fight();
      stT = await T.state(A);
      // (um vínculo pode surgir nessa luta: os do par entram no espaço vazio; o Veterano, não)
      check('traço já aprendido não volta sozinho (fica para o Laboratório)', fought.length > 0 && fought.every((id) => !stT.monsters[id].btraits.some((bt) => bt.id === 'veteran')));
      // jogo salvo antes da v0.43: 2 traços de personalidade e vínculos viram 1 natural e traços de batalha do par
      const [a1, b1] = stT.team;
      T.grant('ana_eco', (p) => {
        p.v = 2;
        p.monsters[a1].traits = ['aggressive', 'protector'];
        for (const id of [a1, b1]) { delete p.monsters[id].learned; delete p.monsters[id].btraits; delete p.monsters[id].deeds; }
        const key = a1 < b1 ? a1 + '|' + b1 : b1 + '|' + a1;
        p.bonds[key] = { count: 9, type: 'companions' };
      });
      stT = await T.state(A);
      const ma = stT.monsters[a1], mb = stT.monsters[b1];
      check('jogo de antes da v0.43: fica só o traço natural e o vínculo vira traço de batalha dos dois, em uso',
        ma.traits.length === 1 && ma.traits[0] === 'aggressive' && ma.learned.includes('companions:' + b1) && mb.learned.includes('companions:' + a1)
        && ma.btraits.some((bt) => bt.id === 'companions' && bt.partner === b1) && mb.btraits.some((bt) => bt.id === 'companions' && bt.partner === a1), JSON.stringify({ ma: ma.btraits, mb: mb.btraits }));
    }

    section('Recompensas pelo nível e docilização até o nível 90 (v0.36)');
    {
      // equipe forte (nível 100) no abismo do Vazio (selvagens do 91 ao 100): vence, ganha pelo nível e dociliza no 90
      T.grant('ana_eco', (p) => {
        delete p.sub; p.boosts = {};
        for (const id in p.monsters) { const m = p.monsters[id]; m.level = 100; m.xp = 0; m.hpFrac = 1; m.ko = false; }
        p.potions.harmony = 60;
      });
      const vz = T.content().maps.vazio;
      await T.teleport(A, 'vazio', vz.spawn[0], vz.spawn[1]);
      const inst = () => T.world._debug.channels.get('vazio').find((i) => i.n === T.world.presence(A.id).channel);
      // o selvagem de nível mais baixo acima do 90 que não mora na água (a equipe do 100 fica uns níveis acima: vence quase
      // sempre, mesmo com os bandos e as curas da v0.42)
      const pick = () => [...inst().monsters.values()].filter((x) => x.state !== 'fight' && !x.lockedBy && x.mon.level > G.CAPTURE_MAX_LEVEL && !G.familyAquatic(x.mon.family))
        .sort((a, b) => a.mon.level - b.mon.level)[0];
      let tamed = null, wildLevel = 0, wins = 0, crOk = true, potOk = true, battles = [], nearZero = 1, sure = null, appr = null;
      for (let k = 0; k < 10 && !tamed; k++) {
        T.grant('ana_eco', (p) => { for (const id in p.monsters) { p.monsters[id].hpFrac = 1; p.monsters[id].ko = false; } });
        const w = pick();
        if (!w) break;
        await T.teleport(A, 'vazio', w.x, w.y);
        await sleep(120);
        A.c.drain();
        A.c.send({ t: 'engage', id: w.id });
        const e = await A.c.waitFor((x) => x.t === 'enc' || x.t === 'err', 20000);
        if (!e || e.t !== 'enc') continue;
        const st0 = await T.state(A);
        const team = st0.team.slice();
        r = await T.cmd(A.token, 'battle.start', { encounterId: e.encounter.id, monsterIds: team });
        if (r.status !== 200 || r.json.result.winner !== 0) continue;
        wins++;
        const rw = r.json.result.rewards, st1 = r.json.state;
        // o que de fato aconteceu: os cristais da vitória (chance pelo nível) e as poções que caíram estão no progresso
        // (as conquistas que abriram no mesmo comando também dão cristais e poções: entram na conta)
        const ach = Object.keys(st1.achievements || {}).filter((id) => !(st0.achievements || {})[id]).map((id) => T.content().achievements[id].rewards || {});
        const achCr = ach.reduce((a, x) => a + (x.crystals || 0), 0);
        if (st1.crystals - st0.crystals !== (rw.crystals || 0) + achCr) crOk = false;
        const lv = r.json.battle.setup.teamB.reduce((a, m) => a + m.level, 0) / r.json.battle.setup.teamB.length;
        battles.push({ lv, gold: rw.gold, dna: rw.dna, crystals: rw.crystals || 0, potions: rw.dropPotions || null, ach: achCr });
        const potIds = new Set(Object.keys(rw.dropPotions || {}).concat(...ach.map((x) => Object.keys(x.potions || {}))));
        for (const id of potIds) {
          const n = ((rw.dropPotions || {})[id] || 0) + ach.reduce((a, x) => a + ((x.potions || {})[id] || 0), 0);
          if ((st1.potions[id] || 0) !== (st0.potions[id] || 0) + n) potOk = false;
        }
        wildLevel = r.json.battle.setup.teamB[0].level;
        // v0.40: dociliza (o líder, se for bando) com a Harmonia Garantida (Loja de Cristais), que não passa pelo sorteio.
        // Para provar, a chance fica praticamente zero: o registro da luta passa a dizer que a equipe era do nível 1 (o
        // selvagem fica uns 90 níveis acima, e cada nível acima corta a chance pela metade). Sem a poção, recusado; com
        // ela, dociliza na primeira tentativa
        const bid = r.json.battle.id;
        const rec = T.db.loadBattle(bid);
        rec.setup.teamA.forEach((m) => { m.level = 1; });
        T.db.saveBattle(rec);
        nearZero = G.tameChance(rec.setup.teamB[0], 1, G.POTIONS.harmony.efficacy, 1);
        // a Poção do Aprendiz (tutorial, v0.41) também docila com certeza, uma vez (na primeira vitória daqui)
        if (!appr) {
          T.grant('ana_eco', (p) => { p.potions.apprentice = 1; });
          const d = await T.cmd(A.token, 'battle.docilize', { battleId: bid, potion: 'apprentice', pick: 0 });
          appr = { status: d.status, success: !!(d.json && d.json.success), chance: d.json && d.json.chance, left: d.json && d.json.state ? d.json.state.potions.apprentice : null };
          continue;
        }
        T.grant('ana_eco', (p) => { p.potions.harmonySure = 0; });
        const no = await T.cmd(A.token, 'battle.docilize', { battleId: bid, potion: 'harmonySure', pick: 0 });
        T.grant('ana_eco', (p) => { p.potions.harmonySure = 1; });
        const d = await T.cmd(A.token, 'battle.docilize', { battleId: bid, potion: 'harmonySure', pick: 0 });
        sure = { noPotion: no.status, status: d.status, success: !!(d.json && d.json.success), chance: d.json && d.json.chance, left: d.json && d.json.state ? d.json.state.potions.harmonySure : null };
        if (d.status === 200 && d.json.success) tamed = d.json.monster;
        else await T.cmd(A.token, 'battle.release', { battleId: bid });
      }
      check('Poção do Aprendiz (tutorial, v0.41): dociliza na primeira mesmo com a chance praticamente zero (e é gasta)',
        !!appr && appr.status === 200 && appr.success && appr.chance === 1 && appr.left === 0 && nearZero < 1e-20, JSON.stringify({ appr, nearZero }));
      check('Harmonia Garantida: sem ela, recusado; com ela, dociliza na primeira mesmo com a chance praticamente zero (e é gasta)',
        !!sure && sure.noPotion === 409 && sure.status === 200 && sure.success && sure.chance === 1 && sure.left === 0 && nearZero < 1e-20, JSON.stringify({ sure, nearZero }));
      check('vitória no abismo do Vazio: ouro e DNA pelo nível (bem mais que no começo do jogo)', battles.length > 0 && battles.every((b) => b.gold >= Math.round(G.battleGold(b.lv, 'wild') * G.ECONOMY.wildAlphaMult * 0.99) && b.gold > 20 * G.battleGold(1, 'wild') && b.dna >= G.battleDna(91, 'wild')),
        JSON.stringify(battles));
      check('cristais das vitórias (chance pelo nível) e poções que caíram: o que veio no resultado está no progresso', wins > 0 && crOk && potOk, JSON.stringify(battles));
      check('docilizado acima do 90: vem no nível ' + G.CAPTURE_MAX_LEVEL + ', com a XP zerada (atributos do ' + G.CAPTURE_MAX_LEVEL + ')', !!tamed && wildLevel > G.CAPTURE_MAX_LEVEL && tamed.level === G.CAPTURE_MAX_LEVEL && tamed.xp === 0,
        JSON.stringify({ wildLevel, level: tamed && tamed.level, xp: tamed && tamed.xp }));
      if (tamed) {
        const st2 = await T.state(A);
        const mine = st2.monsters[tamed.id];
        const at90 = G.computeStats(mine), at95 = G.computeStats(mine, wildLevel);
        check('... e é assim que fica na equipe: os atributos são os do ' + G.CAPTURE_MAX_LEVEL + ' (menores que os do nível em que lutou)', !!mine && mine.level === G.CAPTURE_MAX_LEVEL && at90.hp < at95.hp && at90.str <= at95.str);
      }
      await T.teleport(A, 'bosque', bosque.spawn[0], bosque.spawn[1]);
    }

    section('Ritmo: XP dividida, curva e XP de quem paga');
    {
      const E = G.ECONOMY;
      check('XP dividida: sozinho 100%, 2 monstros 81% cada, 3 monstros 75% cada', G.xpShare(100, 1) === 100 && G.xpShare(100, 2) === 81.25 && G.xpShare(100, 3) === 75);
      // v0.36 (pedido do dono do jogo): a curva é em vitórias por nível contra um Alfa do mesmo nível com a equipe de 3
      // (calibrada em tools/sim-ritmo.js; v0.37: 1→20 em 4 h, 20→40 em 8 h, 40→60 em 12 h, 60→80 em 20 h, 80→90 em 30 h, 90→100 em 60 h)
      const mono = Array.from({ length: G.MAX_LEVEL - 2 }, (_, i) => i + 1).every((l) => G.xpToNext(l + 1) > G.xpToNext(l));
      check('curva de XP: cada nível pede mais que o anterior; o 100 é o máximo', mono && G.xpToNext(G.MAX_LEVEL) === Infinity);
      check('curva de XP: XP do próximo nível = vitórias por nível x a XP de vencer um Alfa do mesmo nível (equipe de 3)',
        [1, 7, 20, 33, 60, 85, 90, 99].every((l) => G.xpToNext(l) === Math.max(1, Math.round(G.xpWinsAt(l) * G.xpShare(G.xpForEnemy(l) * E.wildAlphaMult, 3)))));
      // v0.37: o dono do jogo pediu o dobro do tempo (1→20 em 4 h ... 90→100 em 60 h): o dobro das vitórias por nível
      check('curva de XP: os primeiros níveis passam em poucas vitórias (até o 20: no máximo 9 por nível)', [1, 5, 10, 15, 19].every((l) => G.xpWinsAt(l) <= 9) && G.xpWinsAt(1) <= 2);
      check('curva de XP: do 90 em diante é muito farm (do 90 ao 91, mais de 4x as vitórias do 80 ao 81; e cresce até o 99)',
        G.xpWinsAt(90) > 4 * G.xpWinsAt(80) && G.xpWinsAt(99) > 2.5 * G.xpWinsAt(90), [80, 90, 99].map((l) => G.xpWinsAt(l)).join(' / '));
      const now = Date.now();
      const both = G.paidXpParts({ sub: { until: now + 1e6 } }, now, true), none = G.paidXpParts({ sub: { until: now - 1 } }, now, false);
      check('passe premium e assinatura: +50% cada; juntos, o dobro', both.pass === G.PAID_XP.pass && both.sub === G.PAID_XP.sub && G.PAID_XP.pass + G.PAID_XP.sub === 1 && none.pass === 0 && none.sub === 0);
      // vitória na natureza com o passe premium e a assinatura: o dobro de XP (o servidor confere o passe da temporada)
      await T.cmd(A.token, 'pass.info');
      // equipe: o mais fraco no nível 3 (contra o bosque, 1 a 7, a XP pela diferença de nível nunca zera) e os outros
      // no 60 (vitória certa)
      T.grant('ana_eco', (p) => {
        p.sub = { until: Date.now() + 3600e3 }; p.seasonPass.premium = true;
        for (const id in p.monsters) { p.monsters[id].hpFrac = 1; p.monsters[id].ko = false; }
        p.team.forEach((id, i) => { p.monsters[id].level = i === 0 ? 3 : 60; p.monsters[id].xp = 0; });
      });
      await T.teleport(A, 'bosque', bosque.spawn[0], bosque.spawn[1]);
      r = null;
      for (let i = 0; i < 6 && !(r && r.json && r.json.result && r.json.result.winner === 0); i++) r = await T.fightNearest(A);
      const rw = r && r.json && r.json.result ? r.json.result.rewards : null;
      const setup = r && r.json && r.json.battle ? r.json.battle.setup : null;
      if (rw && rw.won && setup) {
        const packN = setup.mode === 'pack' ? setup.teamB.length : 1;
        // XP pela diferença de nível: cada inimigo comparado ao mais fraco que lutou (aqui o de nível 3)
        const tmin = Math.min(...setup.teamA.map((m) => m.level));
        const lvSum = setup.teamB.reduce((s, m) => s + G.xpForEnemy(m.level) * G.levelXpMult(tmin, m.level), 0) / packN;
        // o bando rende ECONOMY.packMult Alfa (v0.42; sem isto o teste falhava quando o encontro sorteado era um bando)
        const packMult = setup.mode === 'pack' ? E.packMult : 1;
        const share = G.xpShare(lvSum * E.wildAlphaMult * packMult, rw.xp.length) * 2;
        check('vitória com passe premium + assinatura: o dobro de XP para cada monstro', tmin === 3 && share > 0 && rw.xp.length > 0 && rw.xp.every((x) => x.amount === Math.round(share) || x.amount === Math.round(share * E.xpKoMult)), JSON.stringify({ xp: rw.xp.map((x) => x.amount), share }));
        check('o resultado diz quais bônus de XP valeram', rw.xpBonus && rw.xpBonus.pass === G.PAID_XP.pass && rw.xpBonus.sub === G.PAID_XP.sub && rw.xpBonus.boost === 0, JSON.stringify(rw.xpBonus));
      } else check('vitória na natureza para conferir o XP de quem paga', false, JSON.stringify(r && r.json && r.json.result && r.json.result.winner));
      // passe de outra temporada não vale
      T.grant('ana_eco', (p) => { delete p.sub; p.seasonPass.season = 0; p.seasonPass.premium = true; });
      const st = await T.state(A);
      check('passe premium de outra temporada não dá bônus (o passe recomeça)', st.seasonPass && st.seasonPass.season > 0 && !st.seasonPass.premium);
    }
  } catch (e) {
    check('sem erro inesperado', false, e.stack);
  } finally {
    T.close();
  }

  // ---------------- aparelho: a compra pela Play em js/store.js (Chrome e Play de mentira) ----------------
  section('Aparelho: compra pela Google Play (js/store.js)');
  {
    const sent = [], consumed = [];
    let details = null;
    const ctx = vm.createContext({
      console, Intl,
      window: { getDigitalGoodsService: async () => ({ consume: async (t) => { consumed.push(t); }, getDetails: async () => [], listPurchases: async () => [] }) },
      PaymentRequest: class { async show() { return { details, complete: async () => {} }; } },
      Net: { token: 'sessao', call: async (method, url, body) => { sent.push(Object.assign({ url }, body)); return { ok: true, credited: 'Punhado de Cristais' }; } },
      Game: {}, Screens: {}, UI: {},
    });
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/store.js'), 'utf8') + '\nthis.Store = Store;', ctx, { filename: 'js/store.js' });
    const Store = ctx.Store;
    details = { token: 'tok-0123456789', purchaseToken: 'tok-0123456789' };
    let res = await Store.buyPlay({ id: 'cristais_60' });
    check('compra: o token vai para o servidor conferir e o pacote é consumido depois', res.credited && sent[0] && sent[0].url === 'api/store/play' && sent[0].token === 'tok-0123456789' && sent[0].productId === 'cristais_60' && consumed[0] === 'tok-0123456789');
    details = { token: 'tok-antigo-0001' };
    res = await Store.buyPlay({ id: 'cristais_60' });
    check('Chrome que só manda o campo antigo (token): também funciona', sent[1] && sent[1].token === 'tok-antigo-0001');
    details = {};
    let err = null;
    try { await Store.buyPlay({ id: 'cristais_60' }); } catch (e) { err = e; }
    check('sem token: avisa e não manda nada ao servidor', err && /Google Play/.test(err.message) && sent.length === 2);
    details = { purchaseToken: 'tok-assinatura-0001' };
    await Store.buyPlay({ id: 'assinatura_mensal', subscription: { days: 30 } });
    check('assinatura não é consumida (a Google renova com o mesmo token)', !consumed.includes('tok-assinatura-0001'));
  }

  // ---------------- Google Play (com uma Play de mentira) ----------------
  const F = await fakePlay();
  const FG = await fakeGoogle();   // o login com o Google (a exclusão de conta pela web passa por ele)
  const RTDN = 'segredo-dos-avisos-0123456789';
  // v0.47: duas promoções valendo desde ontem (o Tesouro de Cristais e o Passe de Temporada): a entrega é pela hora da compra
  const promoStart = new Date(Date.now() - 86400e3).toISOString().slice(0, 10);
  const P = await startServer(Object.assign({ dev: false, androidPackage: 'com.teste.beast', androidCerts: ['AA:BB:CC'], rtdnToken: RTDN,
    legalName: 'Estúdio <Teste>', legalEmail: 'contato@teste.invalid',
    payments: { test: false, play: { packageName: 'com.teste.beast', serviceAccount: { client_email: 'loja@teste.iam', private_key: F.key, token_uri: F.base + '/token' }, apiBase: F.base } } }, FG.opts), (dir) => {
    const f = path.join(dir, 'loja.json'), loja = JSON.parse(fs.readFileSync(f, 'utf8'));
    loja.pacotes.cristais_1500.promo = { name: 'Semana do Tesouro', start: promoStart, days: 7, extra: { crystals: 150, gold: 500 } };
    loja.pacotes.passe_temporada.promo = { name: 'Passe em festa', start: promoStart, days: 7, extra: { crystals: 40 } };
    fs.writeFileSync(f, JSON.stringify(loja));
  });
  try {
    section('Compras com dinheiro: Google Play');
    const C1 = await P.newPlayer('carla_play', 'Carla Play');
    const D1 = await P.newPlayer('davi_play', 'Davi Play');
    const play = (pl, body) => P.req('POST', '/api/store/play', body, pl.token);
    let r = await P.cmd(C1.token, 'store.test', { product: 'cristais_60' });
    check('fora do modo de teste não existe compra simulada', r.status === 404);
    r = await P.cmd(C1.token, 'store.products');
    check('catálogo diz que a Play está configurada', r.json.play === true && r.json.test === false);
    r = await play(C1, { productId: 'cristais_60', token: 'ok-token-0001' });
    check('compra confirmada na Play: entrega os cristais', r.status === 200 && r.json.credited === 'Punhado de Cristais' && r.json.state.crystals === 60, JSON.stringify(r.json));
    check('login na Google com JWT assinado (RS256) aceito', F.tokenCalls === 1 && F.badJwt === 0);
    await sleep(100);
    check('compra confirmada ("acknowledge") na Play', F.acks.includes('ok-token-0001'));
    r = await play(C1, { productId: 'cristais_60', token: 'ok-token-0001' });
    check('o mesmo token não entrega de novo', r.status === 200 && r.json.already === true && (await P.state(C1)).crystals === 60);
    r = await play(D1, { productId: 'cristais_60', token: 'ok-token-0001' });
    check('token de outra conta: recusado', r.status === 409);
    r = await play(C1, { productId: 'cristais_700', token: 'pend-token-0002' });
    check('pagamento pendente: não entrega ainda', r.status === 200 && r.json.pending === true && (await P.state(C1)).crystals === 60);
    r = await play(C1, { productId: 'cristais_700', token: 'canc-token-0003' });
    check('compra cancelada: recusada', r.status === 409);
    r = await play(C1, { productId: 'cristais_700', token: 'inventado-0004' });
    check('token que a Play não conhece: recusado', r.status === 400);
    r = await play(C1, { productId: 'nao_existe', token: 'ok-token-0005' });
    check('produto que não está no catálogo: recusado', r.status === 404);
    r = await play(C1, { productId: 'cristais_60', token: 'x' });
    check('token malformado: recusado', r.status === 400);
    r = await P.req('POST', '/api/store/play', { productId: 'cristais_60', token: 'ok-token-0006' });
    check('sem sessão: recusado', r.status === 401);
    const row = P.db.purchaseByToken('play', 'ok-token-0001');
    check('compra registrada com o número do pedido da Play', row && row.order_id === 'GPA.ok-token-0001' && row.status === 'credited' && row.crystals === 60);
    // estorno: a Play avisa e os cristais saem (gastar antes não adianta: o saldo fica negativo)
    P.grant('carla_play', (p) => { p.crystals = 10; });
    F.voided.push({ purchaseToken: 'ok-token-0001', orderId: 'GPA.ok-token-0001', voidedTimeMillis: String(Date.now()), voidedReason: 7 });
    const nv = await P.game.checkVoided();
    const stC = await P.state(C1);
    check('estorno: compra marcada e cristais retirados (saldo pode ficar negativo)', nv === 1 && P.db.purchaseByToken('play', 'ok-token-0001').status === 'voided' && stC.crystals === -50);
    check('a primeira leitura dos estornos não pede mais de 30 dias para trás (a Google recusa)', F.voidedStart > Date.now() - 30 * 86400e3 && F.voidedStart < Date.now() - 29 * 86400e3);
    r = await P.cmd(C1.token, 'crystals.buy', { offer: 'heal' });
    check('com saldo negativo não dá para gastar cristais', r.status === 409);
    check('segunda leitura dos estornos não tira de novo', (await P.game.checkVoided()) === 0 && (await P.state(C1)).crystals === -50);
    check('a leitura seguinte começa de uma hora antes da anterior', F.voidedStart > Date.now() - 2 * 3600e3);
    // servidor parado mais de 30 dias: a data guardada ficou velha demais para a Google
    P.db.setKv('play.voidedSince', Date.now() - 40 * 86400e3);
    let errVoided = null;
    try { await P.game.checkVoided(); } catch (e) { errVoided = e; }
    check('depois de mais de 30 dias parado, a leitura dos estornos continua funcionando', !errVoided && F.voidedStart > Date.now() - 30 * 86400e3 && P.db.getKv('play.voidedSince') > Date.now() - 2 * 3600e3, errVoided && errVoided.message);
    r = await P.cmd(C1.token, 'mail.list');
    check('carta explicando o estorno', r.json.mail.some((m) => /estornada/.test(m.subject)));

    section('Assinatura mensal pela Google Play');
    {
      const E1 = await P.newPlayer('eva_play', 'Eva Play');
      r = await play(E1, { productId: 'assinatura_mensal', token: 'subexp-token-0001' });
      check('assinatura vencida/cancelada: recusada', r.status === 409);
      // a Google devolve a mesma validade até a próxima renovação
      F.subExpiry = { 'sub-token-0002': Date.now() + 30 * 86400e3 };
      r = await play(E1, { productId: 'assinatura_mensal', token: 'sub-token-0002' });
      const until = r.json && r.json.state && r.json.state.sub && r.json.state.sub.until;
      check('assinatura conferida na Play: vale até a data da Google', r.status === 200 && r.json.subscription === true && until > Date.now() + 29 * 86400e3, JSON.stringify(r.json).slice(0, 200));
      await sleep(100);
      check('assinatura confirmada ("acknowledge") na Play', F.acks.includes('sub-token-0002'));
      r = await play(D1, { productId: 'assinatura_mensal', token: 'sub-token-0002' });
      check('o token da assinatura de outra conta: recusado', r.status === 409);
      const calls = F.subCalls;
      r = await play(E1, { productId: 'assinatura_mensal', token: 'sub-token-0002' });
      check('ao abrir o jogo o aparelho manda de novo: reconfere na Google sem entregar de novo', r.status === 200 && r.json.already === true && r.json.subscription === true && !r.json.credited && F.subCalls === calls + 1 && P.db.purchasesOfProduct('play', 'assinatura_mensal').length === 1);
      r = await P.cmd(E1.token, 'store.products');
      check('a loja mostra a assinatura ativa', r.json.sub && r.json.sub.until === until);
      // perto de vencer: o servidor pergunta de novo à Google (renovou com o mesmo token)
      F.subExpiry = { 'sub-token-0002': Date.now() + 60 * 86400e3 };
      P.grant('eva_play', (p) => { p.sub.until = Date.now() + 3600e3; p.sub.checked = 0; });
      const n = await P.game.refreshSubs();
      const st2 = await P.state(E1);
      check('renovação: a validade é atualizada pela Google', n === 1 && st2.sub.until > Date.now() + 59 * 86400e3);
      // cancelou a renovação: vale até o fim do período pago
      F.subExpiry = { 'sub-token-0002': Date.now() + 5 * 3600e3 };
      F.subStateOf = { 'sub-token-0002': 'SUBSCRIPTION_STATE_CANCELED' };
      P.grant('eva_play', (p) => { p.sub.until = Date.now() + 3600e3; p.sub.checked = 0; });
      await P.game.refreshSubs();
      const st3 = await P.state(E1);
      check('cancelada: continua valendo até o fim do período pago', P.G.subActive(st3, Date.now()) && st3.sub.until > Date.now() + 4 * 3600e3);
      F.subExpiry = { 'sub-token-0002': Date.now() - 1000 };
      F.subStateOf = { 'sub-token-0002': 'SUBSCRIPTION_STATE_EXPIRED' };
      P.grant('eva_play', (p) => { p.sub.until = Date.now() + 3600e3; p.sub.checked = 0; });
      await P.game.refreshSubs();
      check('vencida: deixa de valer', !P.G.subActive(await P.state(E1), Date.now()));
      // estorno com a assinatura revogada: a leitura dos estornos pergunta à Google e encerra na hora
      F.subStateOf = {};
      F.subExpiry = { 'sub-token-0002': Date.now() + 20 * 86400e3 };
      r = await play(E1, { productId: 'assinatura_mensal', token: 'sub-token-0002' });
      check('assinou de novo com o mesmo token: volta a valer', r.status === 200 && P.G.subActive(r.json.state, Date.now()));
      F.subExpiry = { 'sub-token-0002': Date.now() - 1000 };
      F.subStateOf = { 'sub-token-0002': 'SUBSCRIPTION_STATE_EXPIRED' };
      F.voided.push({ purchaseToken: 'sub-token-0002', voidedReason: 1 });
      const nv2 = await P.game.checkVoided();
      check('estorno da assinatura: deixa de valer na hora (sem esperar o fim do mês)', nv2 === 1 && !P.G.subActive(await P.state(E1), Date.now()) && P.db.purchaseByToken('play', 'sub-token-0002').status === 'credited');
    }

    // (v0.51, revisão de segurança) o estorno tira tudo o que a compra deu, a assinatura é de uma conta só e o pacote de
    // uma compra por conta não é entregue duas vezes
    section('Google Play (v0.51): estorno completo, assinatura de uma conta só e pacote de uma compra por conta');
    {
      const voidNow = async (token) => { F.voided.push({ purchaseToken: token, orderId: 'GPA.' + token, voidedTimeMillis: String(Date.now()), voidedReason: 1 }); return P.game.checkVoided(); };
      // a mesma assinatura mandada de 4 contas ao mesmo tempo: antes, as 4 ganhavam
      const S = [];
      for (const nm of ['Sara', 'Sergio', 'Silvia', 'Saulo']) S.push(await P.newPlayer(nm.toLowerCase() + '_play', nm + ' Play'));
      F.subExpiry = Object.assign(F.subExpiry || {}, { 'sub-token-0301': Date.now() + 30 * 86400e3 });
      F.subStateOf = {};
      const rs = await Promise.all(S.map((pl) => play(pl, { productId: 'assinatura_mensal', token: 'sub-token-0301' })));
      const subsOn = (await Promise.all(S.map((pl) => P.state(pl)))).filter((st) => P.G.subActive(st, Date.now())).length;
      check('a mesma assinatura mandada de 4 contas ao mesmo tempo: só uma ganha', rs.filter((x) => x.status === 200).length === 1 && rs.filter((x) => x.status === 409).length === 3 && subsOn === 1,
        rs.map((x) => x.status).join(',') + ' · ativas: ' + subsOn);
      // Pacote Inicial: cristais, ouro e DNA saem; o que já foi gasto deixa o saldo negativo
      const H1 = await P.newPlayer('heitor_play', 'Heitor Play');
      const h0 = await P.state(H1);
      r = await play(H1, { productId: 'pacote_inicial', token: 'ok-token-0401' });
      check('(o Pacote Inicial chegou)', r.status === 200 && r.json.credited, JSON.stringify(r.json).slice(0, 160));
      P.grant('heitor_play', (p) => { p.gold = h0.gold + 100; });   // gastou 2000 de ouro
      check('estorno do Pacote Inicial: a compra fica estornada', (await voidNow('ok-token-0401')) >= 1 && P.db.purchaseByToken('play', 'ok-token-0401').status === 'voided');
      let hs = await P.state(H1);
      check('... saem os cristais, o ouro e o DNA dele (o ouro já gasto deixa o saldo negativo)', hs.crystals === h0.crystals && hs.dna === h0.dna && hs.gold === h0.gold + 100 - 2100, JSON.stringify({ c: hs.crystals, g: hs.gold, d: hs.dna, g0: h0.gold }));
      let mail = (await P.cmd(H1.token, 'mail.list')).json.mail.find((m) => m.subject === 'Compra estornada');
      check('... e a carta diz o que saiu e que o saldo negativo volta a ser gasto quando chegar a zero', mail && /2100 de ouro/.test(mail.body) && /200 de DNA/.test(mail.body) && /saldo negativo/.test(mail.body), mail && mail.body);
      r = await play(H1, { productId: 'pacote_inicial', token: 'ok-token-0402' });
      check('estornado, o pacote de uma compra por conta pode ser comprado de novo', r.status === 200 && r.json.credited);
      r = await play(H1, { productId: 'pacote_inicial', token: 'ok-token-0403' });
      const hs2 = await P.state(H1);
      check('o segundo pacote de uma compra por conta (outro comprovante): recusado e nada é entregue', r.status === 409 && /uma compra por conta/.test(r.json.error) && hs2.crystals === hs.crystals + 200 && !P.db.purchaseByToken('play', 'ok-token-0403'), r.json && r.json.error);
      r = await play(H1, { productId: 'pacote_inicial', token: 'pend-token-0404' });
      check('... nem fica pendente (Pix)', r.status === 409 && !P.db.purchaseByToken('play', 'pend-token-0404'));
      // Pacote do Apoiador: o traje (equipado) e o título (em uso) saem
      const I1 = await P.newPlayer('iris_play', 'Iris Play');
      r = await play(I1, { productId: 'pacote_apoiador', token: 'ok-token-0405' });
      r = await P.cmd(I1.token, 'jobs.equip', { item: 'sk_apoiador' });
      r = await P.cmd(I1.token, 'char.title', { title: 'Apoiador Oficial' });
      check('(traje do Apoiador equipado e o título em uso)', r.status === 200 && (await P.state(I1)).gear.skin === 'sk_apoiador' && P.db.characterByAccount(P.accId('iris_play')).title === 'Apoiador Oficial');
      await voidNow('ok-token-0405');
      let is = await P.state(I1);
      check('estorno do Pacote do Apoiador: o traje sai do equipamento e o título sai (e deixa de estar em uso)', !is.gear.skin && !is.items.sk_apoiador && !is.titles.includes('Apoiador Oficial') && P.db.characterByAccount(P.accId('iris_play')).title === null);
      // Passe de Temporada: o premium fecha e os prêmios premium já pegos saem (a Grande Fênix montada, as moedas, a aura)
      const J1 = await P.newPlayer('joao_play', 'Joao Play');
      const j0 = await P.state(J1);
      r = await play(J1, { productId: 'passe_temporada', token: 'ok-token-0406' });
      P.grant('joao_play', (p) => { p.seasonPass.xp = 1e6; });
      r = await P.cmd(J1.token, 'pass.claimAll');
      const tiers = P.content().pass.tiers;
      const freeGold = tiers.reduce((s, t) => s + ((t.free && t.free.gold) || 0), 0);
      const freeCrystals = tiers.reduce((s, t) => s + ((t.free && t.free.crystals) || 0), 0);
      r = await P.cmd(J1.token, 'jobs.equip', { item: 'sl_grande_fenix' });
      let js = await P.state(J1);
      check('(o passe premium pego inteiro, com a Grande Fênix montada)', js.seasonPass.premium && js.seasonPass.claimed.premium.length > 0 && js.gear.sela === 'sl_grande_fenix' && js.gear.mounted === true);
      await voidNow('ok-token-0406');
      js = await P.state(J1);
      check('estorno do Passe de Temporada: o premium fecha e a lista de prêmios premium pegos zera', js.seasonPass.premium === false && js.seasonPass.claimed.premium.length === 0 && js.seasonPass.claimed.free.length > 0);
      check('... a Grande Fênix sai (desmontado) e o que a trilha premium deu também', !js.gear.sela && js.gear.mounted === false && !js.items.sl_grande_fenix
        && js.gold === j0.gold + freeGold && js.crystals === j0.crystals + freeCrystals && !(js.paidClaims || []).length, JSON.stringify({ g: js.gold, c: js.crystals, g0: j0.gold + freeGold, c0: j0.crystals + freeCrystals }));
      // Passe de 30 Dias: os dias que sobravam e os cristais do dia já pegos saem
      const K1 = await P.newPlayer('kai_play', 'Kai Play');
      const k0 = await P.state(K1);
      r = await play(K1, { productId: 'passe_30_dias', token: 'ok-token-0407' });
      r = await P.cmd(K1.token, 'store.pass');
      check('(o passe de 30 dias e os cristais do dia)', r.status === 200 && (await P.state(K1)).crystals === k0.crystals + 300 + 30);
      await voidNow('ok-token-0407');
      const ks = await P.state(K1);
      check('estorno do Passe de 30 Dias: saem os cristais da compra e os do dia já pegos, e o passe acaba', ks.crystals === k0.crystals && !(ks.pass && ks.pass.until > Date.now() + 1000), JSON.stringify({ c: ks.crystals, c0: k0.crystals }));
      // reembolso pelo painel da equipe (v0.51): a Google devolve o dinheiro do pedido (e encerra o acesso) e o jogo tira o que ele deu
      const ADM = await P.newPlayer('lia_play', 'Lia Play');
      P.db.setRole(ADM.id, 'admin');
      const L1 = await P.newPlayer('luca_play', 'Luca Play');
      const l0 = await P.state(L1);
      r = await play(L1, { productId: 'cristais_330', token: 'ok-token-0501' });
      const pur = P.db.purchaseByToken('play', 'ok-token-0501');
      F.refundFail = 403;
      r = await P.req('POST', '/api/mod/refund', { purchase: pur.id, reason: 'compra repetida' }, ADM.token);
      check('reembolso pelo painel com a Google recusando (sem permissão): avisa o que falta e nada muda', r.status === 502 && /Gerenciar pedidos e assinaturas/.test(r.json.error) && P.db.purchaseByToken('play', 'ok-token-0501').status === 'credited'
        && (await P.state(L1)).crystals === l0.crystals + P.content().packs.cristais_330.crystals, JSON.stringify(r.json && r.json.error));
      F.refundFail = 0;
      r = await P.req('POST', '/api/mod/refund', { purchase: pur.id, reason: 'compra repetida' }, ADM.token);
      check('reembolso pelo painel: a Google recebe o pedido (com o acesso encerrado) e o jogo tira os cristais', r.status === 200 && r.json.purchase.status === 'voided' && (F.refunds || []).some((x) => x.orderId === 'GPA.ok-token-0501' && x.revoke)
        && (await P.state(L1)).crystals === l0.crystals, JSON.stringify(r.json && r.json.error));
      r = await P.req('POST', '/api/mod/refund', { purchase: pur.id }, L1.token);
      check('quem não é administrador não reembolsa (404)', r.status === 404);
      check('a leitura dos estornos depois não tira de novo', (await voidNow('ok-token-0501')) >= 0 && (await P.state(L1)).crystals === l0.crystals);
    }

    section('Google Play: pagamentos pendentes (Pix, boleto), confirmação e avisos em tempo real (v0.39)');
    {
      const G1 = await P.newPlayer('gabi_play', 'Gabi Play');
      const K = P.content().packs;
      const mails = async (pl) => (await P.cmd(pl.token, 'mail.list')).json.mail;
      // a compra pendente fica guardada com a conta
      r = await play(G1, { productId: 'cristais_700', token: 'pend-token-0101' });
      let row = P.db.purchaseByToken('play', 'pend-token-0101');
      check('pendente: guardada com a conta, sem entregar', r.json.pending === true && row && row.status === 'pending' && row.account_id === P.accId('gabi_play') && row.crystals === 0 && (await P.state(G1)).crystals === 0);
      r = await P.cmd(G1.token, 'store.products');
      check('a loja mostra o pagamento pendente (e o pacote fica "pendente", sem comprar de novo)', r.json.pending.length === 1 && r.json.pending[0].product === 'cristais_700' && r.json.pending[0].name === K.cristais_700.name
        && r.json.packs.find((k) => k.id === 'cristais_700').waiting === true && r.json.packs.filter((k) => k.waiting).length === 1);
      r = await play(D1, { productId: 'cristais_700', token: 'pend-token-0101' });
      check('pendente de outra conta: recusada', r.status === 409);
      r = await play(G1, { productId: 'cristais_60', token: 'pend-token-0101' });
      check('o mesmo token com outro produto: recusado', r.status === 409);
      check('pendente não conta como comprado (uma vez por conta)', P.db.countPurchases(P.accId('gabi_play'), 'cristais_700') === 0);
      // de hora em hora: ainda pendente, nada muda
      check('conferência de hora em hora: ainda pendente, nada muda', (await P.game.checkPending()) === 0 && P.db.purchaseByToken('play', 'pend-token-0101').status === 'pending');
      // o Pix caiu: o servidor entrega sozinho, mesmo com o jogador fora do jogo, confirma na Play e manda carta
      F.productStateOf = { 'pend-token-0101': 0 };
      const n1 = await P.game.checkPending();
      row = P.db.purchaseByToken('play', 'pend-token-0101');
      check('aprovado: entregue pelo servidor (sem o aparelho) e confirmado na Play', n1 === 1 && row.status === 'credited' && row.crystals === K.cristais_700.crystals && (await P.state(G1)).crystals === K.cristais_700.crystals && F.acks.includes('pend-token-0101') && row.acked > 0);
      check('carta avisando que o pagamento foi aprovado', (await mails(G1)).some((m) => /Pagamento confirmado/.test(m.subject)));
      check('a segunda conferência não entrega de novo', (await P.game.checkPending()) === 0 && (await P.state(G1)).crystals === K.cristais_700.crystals);
      r = await play(G1, { productId: 'cristais_700', token: 'pend-token-0101' });
      check('o aparelho manda de novo depois: já entregue (só consome)', r.status === 200 && r.json.already === true && (await P.state(G1)).crystals === K.cristais_700.crystals);
      // aprovado e mandado pelo aparelho antes da conferência: entrega na hora, uma vez
      r = await play(G1, { productId: 'cristais_60', token: 'pend-token-0102' });
      F.productStateOf['pend-token-0102'] = 0;
      r = await play(G1, { productId: 'cristais_60', token: 'pend-token-0102' });
      check('pendente aprovado e reenviado pelo aparelho: entrega uma vez', r.status === 200 && r.json.credited === K.cristais_60.name && (await P.state(G1)).crystals === K.cristais_700.crystals + K.cristais_60.crystals && (await P.game.checkPending()) === 0);
      // o boleto venceu: a compra é cancelada e o jogador é avisado
      r = await play(G1, { productId: 'cristais_330', token: 'pend-token-0103' });
      F.productStateOf['pend-token-0103'] = 1;
      await P.game.checkPending();
      check('pendente cancelado: marcado e com carta, sem entregar', P.db.purchaseByToken('play', 'pend-token-0103').status === 'canceled' && (await mails(G1)).some((m) => /não concluído/.test(m.subject)) && (await P.state(G1)).crystals === K.cristais_700.crystals + K.cristais_60.crystals);
      r = await P.cmd(G1.token, 'store.products');
      check('a loja não mostra mais pendentes', r.json.pending.length === 0 && !r.json.packs.some((k) => k.waiting));

      // confirmação que falhou na hora (a rede caiu): o servidor tenta de novo
      F.ackFail = true;
      r = await play(G1, { productId: 'cristais_60', token: 'ok-token-0104' });
      await sleep(100);
      check('confirmação falhou: a compra fica sem confirmar (acked vazio)', r.json.credited && !P.db.purchaseByToken('play', 'ok-token-0104').acked && !F.acks.includes('ok-token-0104'));
      check('enquanto a Play falha, a nova tentativa não marca nada', (await P.game.retryAcks()) === 0 && !P.db.purchaseByToken('play', 'ok-token-0104').acked);
      F.ackFail = false;
      check('de hora em hora: confirma de novo e registra', (await P.game.retryAcks()) === 1 && F.acks.includes('ok-token-0104') && P.db.purchaseByToken('play', 'ok-token-0104').acked > 0);
      F.ackFail = true;
      r = await play(G1, { productId: 'cristais_60', token: 'ok-token-0105' });
      await sleep(100);
      F.ackFail = false;
      (F.consumed = F.consumed || {})['ok-token-0105'] = 1;
      const acksBefore = F.acks.length;
      check('consumida no aparelho conta como confirmada (sem confirmar de novo)', (await P.game.retryAcks()) === 1 && F.acks.length === acksBefore && P.db.purchaseByToken('play', 'ok-token-0105').acked > 0);
      check('nada mais para confirmar', (await P.game.retryAcks()) === 0);

      // assinatura com o primeiro pagamento pendente
      const H1 = await P.newPlayer('hugo_play', 'Hugo Play');
      r = await play(H1, { productId: 'assinatura_mensal', token: 'subpend-token-0106' });
      check('assinatura pendente: guardada, sem valer ainda', r.status === 200 && r.json.pending === true && P.db.purchaseByToken('play', 'subpend-token-0106').status === 'pending' && !P.G.subActive(await P.state(H1), Date.now()));
      F.subStateOf = Object.assign(F.subStateOf || {}, { 'subpend-token-0106': 'SUBSCRIPTION_STATE_ACTIVE' });
      F.subExpiry = Object.assign(F.subExpiry || {}, { 'subpend-token-0106': Date.now() + 30 * 86400e3 });
      check('aprovada: a assinatura passa a valer sozinha, com carta e confirmação', (await P.game.checkPending()) === 1 && P.G.subActive(await P.state(H1), Date.now()) && P.db.purchaseByToken('play', 'subpend-token-0106').status === 'credited'
        && F.acks.includes('subpend-token-0106') && (await mails(H1)).some((m) => /Pagamento confirmado/.test(m.subject)));
      r = await play(H1, { productId: 'assinatura_mensal', token: 'subpend-token-0106' });
      check('o aparelho reenvia a assinatura aprovada: reconfere sem entregar de novo', r.status === 200 && r.json.already === true && r.json.subscription === true);

      // avisos em tempo real (RTDN): o Pub/Sub chama com o segredo na URL
      const notify = (msg, token, raw) => P.req('POST', '/api/play/rtdn' + (token === null ? '' : '?token=' + encodeURIComponent(token || RTDN)),
        raw !== undefined ? raw : { message: { data: Buffer.from(JSON.stringify(msg)).toString('base64'), messageId: '1' }, subscription: 'projects/x/subscriptions/y' });
      r = await notify({ testNotification: { version: '1.0' } }, 'errado');
      check('aviso com o segredo errado: rota desconhecida', r.status === 404);
      r = await notify({ testNotification: { version: '1.0' } }, null);
      check('aviso sem o segredo: rota desconhecida', r.status === 404);
      r = await notify({ packageName: 'com.teste.beast', testNotification: { version: '1.0' } });
      check('aviso de teste da Play: aceito', r.status === 200 && r.json.test === true);
      r = await notify(null, undefined, { message: { data: '%%%' } });
      check('aviso ilegível: aceito sem fazer nada (o Pub/Sub não repete)', r.status === 200 && r.json.ok === true && !r.json.settled);
      r = await notify({ packageName: 'com.outro.app', oneTimeProductNotification: { notificationType: 1, purchaseToken: 'pend-token-0107', sku: 'cristais_60' } });
      check('aviso de outro app: ignorado', r.status === 200 && /outro app/.test(r.json.ignored));
      r = await notify({ packageName: 'com.teste.beast', oneTimeProductNotification: { notificationType: 1, purchaseToken: 'ok-token-desconhecido-0108', sku: 'cristais_60' } });
      check('compra que o aparelho ainda não mandou: fica para ele (sem conta a quem entregar)', r.status === 200 && /desconhecida/.test(r.json.ignored) && !P.db.purchaseByToken('play', 'ok-token-desconhecido-0108'));
      // pendente aprovado: o aviso entrega na hora
      r = await play(H1, { productId: 'cristais_60', token: 'pend-token-0109' });
      F.productStateOf['pend-token-0109'] = 0;
      const calls = F.productCalls;
      r = await notify({ packageName: 'com.teste.beast', eventTimeMillis: String(Date.now()), oneTimeProductNotification: { version: '1.0', notificationType: 1, purchaseToken: 'pend-token-0109', sku: 'cristais_60' } });
      check('aviso de compra aprovada: entregue na hora, conferindo na Google', r.status === 200 && r.json.settled === 1 && F.productCalls > calls && (await P.state(H1)).crystals === K.cristais_60.crystals);
      r = await notify({ packageName: 'com.teste.beast', oneTimeProductNotification: { notificationType: 1, purchaseToken: 'pend-token-0109', sku: 'cristais_60' } });
      check('o mesmo aviso de novo: não entrega duas vezes', r.status === 200 && (await P.state(H1)).crystals === K.cristais_60.crystals);
      // reembolso avisado na hora (sem esperar a leitura de hora em hora)
      r = await notify({ packageName: 'com.teste.beast', voidedPurchaseNotification: { purchaseToken: 'pend-token-0109', orderId: 'GPA.pend-token-0109', productType: 2, refundType: 1 } });
      check('aviso de reembolso: os cristais saem na hora', r.status === 200 && r.json.voided === 1 && (await P.state(H1)).crystals === 0 && P.db.purchaseByToken('play', 'pend-token-0109').status === 'voided'
        && /aviso da Play/.test(P.db.purchaseByToken('play', 'pend-token-0109').note));
      // renovação ou cancelamento da assinatura: reconfere a validade na Google
      F.subExpiry['subpend-token-0106'] = Date.now() + 60 * 86400e3;
      r = await notify({ packageName: 'com.teste.beast', subscriptionNotification: { version: '1.0', notificationType: 2, purchaseToken: 'subpend-token-0106', subscriptionId: 'assinatura_mensal' } });
      check('aviso de renovação: a validade é atualizada pela Google', r.status === 200 && r.json.rechecked === 1 && (await P.state(H1)).sub.until > Date.now() + 59 * 86400e3);
      F.subStateOf['subpend-token-0106'] = 'SUBSCRIPTION_STATE_EXPIRED';
      F.subExpiry['subpend-token-0106'] = Date.now() - 1000;
      r = await notify({ packageName: 'com.teste.beast', subscriptionNotification: { version: '1.0', notificationType: 12, purchaseToken: 'subpend-token-0106', subscriptionId: 'assinatura_mensal' } });
      check('aviso de assinatura revogada: deixa de valer na hora', r.status === 200 && !P.G.subActive(await P.state(H1), Date.now()));
      // a Google fora do ar: o aviso volta com erro para o Pub/Sub repetir mais tarde
      r = await play(H1, { productId: 'cristais_60', token: 'pend-token-0110' });
      F.productStateOf['pend-token-0110'] = 0;
      const base = F.base;
      F.server.close();
      await new Promise((ok) => setTimeout(ok, 50));
      const down = await notify({ packageName: 'com.teste.beast', oneTimeProductNotification: { notificationType: 1, purchaseToken: 'pend-token-0110', sku: 'cristais_60' } });
      await new Promise((ok) => F.server.listen(Number(base.split(':').pop()), '127.0.0.1', ok));
      check('Google fora do ar: o aviso não se perde (fica pendente para a próxima conferência)', down.status === 200 && P.db.purchaseByToken('play', 'pend-token-0110').status === 'pending');
      check('na próxima conferência, entregue', (await P.game.checkPending()) === 1 && P.db.purchaseByToken('play', 'pend-token-0110').status === 'credited');
    }

    section('Promoção com data (v0.47): vale pela hora da compra na Google Play e o estorno tira tudo');
    {
      const H2 = await P.newPlayer('helo_promo', 'Helo Promo');
      const play2 = (body) => P.req('POST', '/api/store/play', body, H2.token);
      let rr = await P.cmd(H2.token, 'store.products');
      const KP = Object.fromEntries(rr.json.packs.map((k) => [k.id, k]));
      check('a loja mostra a promoção (nome, até quando, o prêmio a mais) e as promoções vêm primeiro nas ofertas do canto',
        KP.cristais_1500.promo && KP.cristais_1500.promo.name === 'Semana do Tesouro' && KP.cristais_1500.promo.extra.crystals === 150 && KP.cristais_1500.limited === true
        && rr.json.featured.slice(0, 2).every((id) => KP[id].promo) && !KP.cristais_60.promo, JSON.stringify(rr.json.featured));
      rr = await play2({ productId: 'cristais_1500', token: 'ok-token-0201' });
      const row1 = P.db.purchaseByToken('play', 'ok-token-0201');
      check('comprou na data da promoção: os cristais a mais (contados na compra) e o ouro', rr.status === 200 && row1.crystals === 1650 && row1.grant.promo === 'Semana do Tesouro' && row1.grant.promoCrystals === 150
        && (await P.cmd(H2.token, 'crystals.log')).json.log.some((e) => /promoção: Semana do Tesouro/.test(e.reason) && e.delta === 150), JSON.stringify(row1 && row1.grant));
      F.timeOf = { 'ok-token-0202': Date.parse(promoStart + 'T00:00:00Z') - 3600e3 };
      rr = await play2({ productId: 'cristais_1500', token: 'ok-token-0202' });
      const row2 = P.db.purchaseByToken('play', 'ok-token-0202');
      check('comprou antes da promoção começar (a hora da Google Play): sem o prêmio a mais', rr.status === 200 && row2.crystals === 1500 && !row2.grant.promo);
      // o Passe de Temporada na promoção: liberado e com os cristais a mais; o estorno tira os dois (o premium sai mesmo com cristais na compra)
      rr = await play2({ productId: 'passe_temporada', token: 'ok-token-0203' });
      const row3 = P.db.purchaseByToken('play', 'ok-token-0203');
      const st3 = await P.state(H2);
      check('passe comprado na promoção: premium liberado e os cristais da promoção', rr.status === 200 && st3.seasonPass.premium === true && row3.crystals === 40 && row3.grant.promoCrystals === 40);
      const cr3 = st3.crystals;
      F.voided.push({ purchaseToken: 'ok-token-0203', orderId: 'GPA.ok-token-0203', voidedTimeMillis: String(Date.now()), voidedReason: 7 });
      await P.game.checkVoided();
      const st4 = await P.state(H2);
      check('estorno do passe da promoção: o premium sai e os cristais da promoção também', st4.seasonPass.premium === false && st4.crystals === cr3 - 40 && P.db.purchaseByToken('play', 'ok-token-0203').status === 'voided');
    }

    section('Google Play: app, privacidade e exclusão de conta');
    r = await P.req('GET', '/.well-known/assetlinks.json');
    check('Digital Asset Links do app (TWA)', r.status === 200 && r.json[0].target.package_name === 'com.teste.beast' && r.json[0].target.sha256_cert_fingerprints[0] === 'AA:BB:CC');
    for (const page of ['/privacidade.html', '/termos.html', '/excluir-conta.html', '/js/excluir-conta.js']) {
      const res = await fetch(P.base + page);
      check('página pública ' + page, res.status === 200);
    }
    {
      const priv = await (await fetch(P.base + '/privacidade.html')).text();
      const terms = await (await fetch(P.base + '/termos.html')).text();
      const del = await (await fetch(P.base + '/excluir-conta.html')).text();
      check('páginas legais com o responsável e o contato do servidor (sem marcadores, nome escapado)', [priv, terms, del].every((t) => !/\{\{|\[responsável|\[e-mail/.test(t) && t.includes('contato@teste.invalid'))
        && priv.includes('Estúdio &lt;Teste&gt;') && terms.includes('Estúdio &lt;Teste&gt;'));
      check('as páginas legais se ligam (privacidade, termos, exclusão)', priv.includes('termos.html') && priv.includes('excluir-conta.html') && terms.includes('privacidade.html') && del.includes('termos.html'));
      const r2 = await fetch(P.base + '/privacidade.html', { headers: { 'If-None-Match': (await fetch(P.base + '/privacidade.html')).headers.get('etag') } });
      check('página legal com cache (304 quando não mudou)', r2.status === 304);
    }
    // excluir pela web (v0.40): entra com a conta Google, vê de quem é a conta e confirma
    P.linkGoogle('carla_play', '7007007');
    let g = await googleFlow(P.base, FG, { sub: '7007007', mode: 'delete' });
    r = await P.req('POST', '/api/auth/google/delete', { code: g.code });
    check('excluir pela web: entra com a conta Google e vê de quem é a conta', g.page === '/excluir-conta.html' && r.status === 200 && r.json.found === true && r.json.name === 'Carla Play', JSON.stringify(r.json));
    r = await P.req('POST', '/api/auth/google/delete', { code: 'codigo-inventado-0123456789abcdefghijklmnop', confirm: true });
    check('excluir pela web com código inventado: recusado', r.status === 400 && !!P.db.accountByName('carla_play'));
    r = await P.req('POST', '/api/auth/google/delete', { code: g.code, confirm: true });
    check('excluir a conta pela web', r.status === 200 && !P.db.accountByName('carla_play'));
    const left = P.db.purchaseByToken('play', 'ok-token-0001');
    check('a compra continua registrada, sem dono', left && left.account_id === null);
    g = await googleFlow(P.base, FG, { sub: '7007007' });
    r = await P.req('POST', '/api/auth/google/finish', { code: g.code });
    check('a conta excluída não volta: a mesma conta Google entra numa conta nova, vazia', r.status === 200 && r.json.created === true
      && (await P.req('GET', '/api/me', undefined, r.json.token)).json.character === null);
  } catch (e) {
    check('sem erro inesperado (Play)', false, e.stack);
  } finally {
    P.close();
    F.server.close();
    FG.close();
  }
  console.log('\n' + sb.pass + ' passaram, ' + sb.fail + ' falharam');
  process.exit(sb.fail ? 1 : 0);
})();
