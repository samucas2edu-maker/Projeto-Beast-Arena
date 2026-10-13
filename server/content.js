'use strict';
// =============================================================
// Conteúdo do mundo (pasta conteudo/): mapas exploráveis, arenas de
// batalha, NPCs, diálogos, missões e a configuração do mundo.
// Tudo é conferido aqui ao ligar o servidor (e pelos testes): um
// erro de digitação num arquivo vira uma mensagem clara em vez de um
// bug no jogo. Formatos descritos em CONTEUDO.md.
//
//   mapas/<id>.json     mapa explorável (andar, NPCs, portais, monstros)
//   arenas/<id>.json    arena de batalha desenhada (só o palco da luta)
//   npcs.json           quem é cada NPC (nome, aparência, papel, diálogo)
//   dialogos/<id>.json  árvore de falas com condições e efeitos
//   missoes.json        missões (história e secundárias)
//   bosses.json         chefes: Bosses Regionais (solo) e Globais (em grupo)
//   itens.json          itens de história (chaves, cartas...)
//   conquistas.json     conquistas e títulos
//   filtro.json         palavras proibidas no chat e nos nomes
//   mundo.json          mapa inicial, ponto de retorno, lotação, recompensa diária, Coliseu
//   eventos.json        eventos com data (v0.31: o Festival da Pesca) e as trilhas de prêmios deles
// =============================================================

const fs = require('fs');
const path = require('path');
const { QUEST_ACTS } = require('./story');

const DIR = path.join(__dirname, '..', 'conteudo');
const ID_RE = /^[a-z0-9_]{1,40}$/;
const DIRS8 = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
const ROLES = ['healer', 'shop', 'lab', 'trainer', 'pvp', 'jobs'];
const OPEN_UI = ['shop', 'lab', 'team', 'pvp', 'jobs', 'craft'];
// learn: aprender a receita; craft: fabricar a receita (count vezes); gather: coletar count recursos com a profissão;
// quest: terminar outra missão (v0.29, tutorial das profissões). "npc" (opcional) nessas: quem fica com o "!"
const GOALS = ['talk', 'defeat', 'docilize', 'visit', 'trainer', 'collect', 'learn', 'craft', 'gather', 'quest', 'do'];
// objetivos de conquista e contadores (p.stats) que elas podem usar
const ACH_GOALS = ['stat', 'dexTamed', 'dexFamilies', 'familyComplete', 'level', 'monsters', 'trainers', 'quests'];
const STATS = ['battles', 'wins', 'losses', 'docilized', 'trainerWins', 'bossWins', 'pvpWins', 'pvpLosses', 'rankedWins', 'rankedLosses', 'questsDone', 'goldEarned', 'itemsSold', 'duels', 'trades',
  'crystalsEarned', 'crystalsSpent', 'dnaEarned', 'dnaSpent', 'released', 'mutations', 'upgrades', 'marketSales', 'marketBuys', 'gathered', 'crafted', 'extracted',
  'hunts', 'huntKinds'];   // (v0.33) Caçadas aos Soberanos vencidas e quantos chefes diferentes já foram caçados
const ITEM_KINDS = ['quest', 'material', 'token'];
// tipos de evento (conteudo/eventos.json): o que cada um tem de especial fica em server/events.js
const EVENT_KINDS = ['pesca'];

function loadContent(G, dir = DIR) {
  const errors = [];
  const warnings = [];
  const rel = (f) => path.relative(path.join(dir, '..'), f).split(path.sep).join('/');
  const readJson = (file) => {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (e) { errors.push(rel(file) + ': ' + (e.code === 'ENOENT' ? 'arquivo não encontrado' : 'JSON inválido (' + e.message + ')')); return null; }
  };
  const listJson = (sub) => {
    const d = path.join(dir, sub);
    if (!fs.existsSync(d)) return [];
    return fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(d, f));
  };
  const own = (obj, k) => obj != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k);
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const isNum = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const isStr = (v, max, min = 1) => typeof v === 'string' && v.length >= min && v.length <= max;

  // ---------------- mundo ----------------
  const worldFile = path.join(dir, 'mundo.json');
  const world = Object.assign({ startMap: null, recallMap: null, instanceCapacity: 40 }, readJson(worldFile) || {});

  // ---------------- arenas (palco das batalhas) ----------------
  const arenas = {};
  const A = G.ARENA;
  for (const f of listJson('arenas')) {
    const a = readJson(f);
    if (!a) continue;
    const id = path.basename(f, '.json');
    const E = (m) => errors.push(rel(f) + ': ' + m);
    if (!ID_RE.test(id)) { E('nome de arquivo inválido (use a-z, 0-9 e _)'); continue; }
    if (a.id !== id) E('"id" deve ser igual ao nome do arquivo ("' + id + '")');
    if (!isStr(a.name, 40)) E('"name" obrigatório (até 40 letras)');
    if (!own(G.BIOMES, a.biome)) E('"biome" desconhecido: ' + a.biome);
    if (a.bgSeed != null && !isInt(a.bgSeed, 0, 2e9)) E('"bgSeed" deve ser inteiro');
    const zones = Array.isArray(a.zones) ? a.zones : (E('"zones" deve ser uma lista'), []);
    zones.forEach((z, i) => {
      if (!isObj(z) || !own(G.ZONE_DEFS, z.type) || G.ZONE_DEFS[z.type].temp) return E('zona ' + i + ': tipo inválido');
      if (!isNum(z.r, 10, 70)) E('zona ' + i + ': raio "r" de 10 a 70');
      if (!isNum(z.x, A.x0, A.x1) || !isNum(z.y, A.y0, A.y1)) E('zona ' + i + ': fora da arena (x ' + A.x0 + '–' + A.x1 + ', y ' + A.y0 + '–' + A.y1 + ')');
    });
    const props = Array.isArray(a.props) ? a.props : (E('"props" deve ser uma lista'), []);
    props.forEach((p, i) => {
      if (!Array.isArray(p) || !own(G.PROP_DEFS, p[0]) || G.PROP_DEFS[p[0]].temp) return E('objeto ' + i + ': tipo inválido (' + (p && p[0]) + ')');
      const [, x, y] = p;
      if (!isNum(x, A.x0 + 10, A.x1 - 10) || !isNum(y, A.y0 + 10, A.y1 - 6)) return E('objeto ' + i + ' (' + p[0] + '): fora da arena');
      if (Math.abs(x - G.ARENA_W / 2) < 115 && (y > A.y1 - 52 || y < A.y0 + 48)) E('objeto ' + i + ' (' + p[0] + '): em cima da entrada das equipes (meio de cima/baixo)');
    });
    if (props.length > 30 || zones.length > 8) E('arena cheia demais (até 30 objetos e 8 zonas)');
    arenas[id] = { id, name: a.name, biome: a.biome, bgSeed: a.bgSeed != null ? a.bgSeed : G.hashString('arena:' + id) % 100000, zones: zones.map((z) => ({ type: z.type, x: z.x, y: z.y, r: z.r })), props: props.map((p) => [p[0], p[1], p[2]]), placeholder: !!a.placeholder };
  }

  // ---------------- itens de história (conteudo/itens.json) ----------------
  const items = {};
  const itemsFile = path.join(dir, 'itens.json');
  const itemsRaw = fs.existsSync(itemsFile) ? readJson(itemsFile) || {} : {};
  for (const id of Object.keys(itemsRaw)) {
    const it = itemsRaw[id];
    const E = (m) => errors.push('conteudo/itens.json › ' + id + ': ' + m);
    if (!ID_RE.test(id)) { E('id inválido'); continue; }
    if (own(G.ITEMS, id)) { E('já existe um item do jogo com esse id (js/data/items.js)'); continue; }
    if (!isObj(it) || !isStr(it.name, 40)) { E('"name" obrigatório (até 40 letras)'); continue; }
    const kind = it.kind || 'quest';
    if (!ITEM_KINDS.includes(kind)) E('"kind": ' + ITEM_KINDS.join(' | '));
    if (it.sell != null && !isInt(it.sell, 0, 100000)) E('"sell": preço de venda (inteiro)');
    if (it.desc != null && !isStr(it.desc, 200, 0)) E('"desc" até 200 letras');
    items[id] = { name: it.name, kind, desc: it.desc || '', sell: kind === 'quest' ? 0 : it.sell || 0, color: isStr(it.color, 9) ? it.color : null, placeholder: !!it.placeholder };
  }
  const itemExists = (id) => own(G.ITEMS, id) || own(items, id);
  // recompensa: { gold, crystals, dna, potions: {}, items: {}, titles: [] } (+ flags nas missões)
  function checkRewards(r, E, allowFlags) {
    if (!isObj(r)) return E('recompensa deve ser um objeto');
    for (const k of Object.keys(r)) {
      const v = r[k];
      if (k === 'gold') { if (!isInt(v, 1, 1000000)) E('gold: de 1 a 1000000'); }
      else if (k === 'crystals') { if (!isInt(v, 1, 10000)) E('crystals: de 1 a 10000'); }
      else if (k === 'dna') { if (!isInt(v, 1, 100000)) E('dna: de 1 a 100000'); }
      else if (k === 'energy') { if (!isInt(v, 1, 300)) E('energy: de 1 a 300'); }
      // as garantidas (crystalOnly, v0.40) são só da Loja de Cristais: nunca prêmio do conteúdo
      else if (k === 'potions') { if (!isObj(v) || !Object.entries(v).every(([id, n]) => G.POTION_IDS.includes(id) && !G.POTIONS[id].crystalOnly && !G.POTIONS[id].bound && isInt(n, 1, 999))) E('potions: { "docile": 3 } (' + G.POTION_IDS.filter((id) => !G.POTIONS[id].crystalOnly && !G.POTIONS[id].bound).join(', ') + '; as garantidas são só da Loja de Cristais e a do Aprendiz só do começo do jogo)'); }
      else if (k === 'items') { if (!isObj(v) || !Object.entries(v).every(([id, n]) => itemExists(id) && isInt(n, 1, 999))) E('items: { "tonic": 2 } com itens existentes'); }
      else if (k === 'titles') { if (!Array.isArray(v) || !v.every((t) => isStr(t, 30))) E('titles: lista de títulos (até 30 letras)'); }
      else if (k === 'cosmetics') { if (!Array.isArray(v) || !v.every((c) => own(G.COSMETICS, c) && G.COSMETICS[c].exclusive !== 'sub')) E('cosmetics: lista de cosméticos (' + G.COSMETIC_IDS.filter((c) => G.COSMETICS[c].exclusive !== 'sub').join(', ') + ')'); }
      else if (k === 'flags' && allowFlags) { if (!Array.isArray(v) || !v.every((x) => ID_RE.test(String(x)))) E('flags: lista de marcadores'); }
      else E('recompensa desconhecida: "' + k + '"');
    }
  }
  // compra com dinheiro (pacotes da loja e trilhas premium) não traz poção (v0.40, pedido do dono do jogo): docilizar
  // depende de sorte, e nada comprado pode depender dela (classificação indicativa e ECA Digital; CLAUDE.md). Dê o ouro
  // do preço da loja da vila no lugar
  function checkPaid(r, E) {
    if (isObj(r) && isObj(r.potions) && Object.keys(r.potions).length) E('poções não entram em compra com dinheiro (docilizar depende de sorte): dê o ouro do preço da loja da vila no lugar');
  }
  // ---------------- conquistas (conteudo/conquistas.json) ----------------
  const achievements = {};
  const achFile = path.join(dir, 'conquistas.json');
  const achRaw = fs.existsSync(achFile) ? readJson(achFile) || {} : {};
  for (const id of Object.keys(achRaw)) {
    const a = achRaw[id];
    const E = (m) => errors.push('conteudo/conquistas.json › ' + id + ': ' + m);
    if (!ID_RE.test(id)) { E('id inválido'); continue; }
    if (!isObj(a) || !isStr(a.name, 40) || !isStr(a.desc, 160)) { E('"name" (até 40) e "desc" (até 160) obrigatórios'); continue; }
    const g = a.goal;
    if (!isObj(g) || !ACH_GOALS.includes(g.type)) { E('"goal.type": ' + ACH_GOALS.join(' | ')); continue; }
    if (g.type === 'stat' && !STATS.includes(g.stat)) E('"goal.stat": ' + STATS.join(', '));
    if (g.type === 'familyComplete') { if (!own(G.FAMILIES, g.family)) E('"goal.family": família válida'); }
    else if (!isInt(g.count, 1, 1e9)) E('"goal.count": número inteiro');
    if (a.rewards != null) checkRewards(a.rewards, E, false);
    if (a.title != null && !isStr(a.title, 30)) E('"title": até 30 letras');
    achievements[id] = { name: a.name, desc: a.desc, goal: Object.assign({}, g), rewards: a.rewards || null, title: a.title || null, hidden: !!a.hidden };
  }

  // ---------------- loja: pacotes comprados com dinheiro (Google Play) ----------------
  // o preço de referência em reais ("R$ 24,99", "R$ 1.234,56", "R$ 19,90 por mês") como número (null: sem preço em reais)
  const priceOf = (t) => {
    const m = typeof t === 'string' ? /R\$\s*(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})/.exec(t) : null;
    return m ? Number(m[1].replace(/\./g, '') + '.' + m[2]) : null;
  };
  // id = id do produto no Play Console (letras minúsculas, números, _ e .)
  const packs = {};
  const shopFile = path.join(dir, 'loja.json');
  const shopRaw = fs.existsSync(shopFile) ? readJson(shopFile) || {} : {};
  if (shopRaw.pacotes != null && !isObj(shopRaw.pacotes)) errors.push('conteudo/loja.json: "pacotes" deve ser um objeto');
  for (const [id, k] of Object.entries(isObj(shopRaw.pacotes) ? shopRaw.pacotes : {})) {
    const E = (m) => errors.push('conteudo/loja.json › ' + id + ': ' + m);
    if (!/^[a-z0-9][a-z0-9_.]{0,39}$/.test(id)) { E('id inválido (use a-z, 0-9, _ e ., como no Play Console)'); continue; }
    if (!isObj(k) || !isStr(k.name, 40) || !isStr(k.desc, 200)) { E('"name" (até 40) e "desc" (até 200) obrigatórios'); continue; }
    if (!isInt(k.crystals || 0, 0, 100000) || !isInt(k.bonus || 0, 0, 100000)) E('"crystals" e "bonus": inteiros de 0 a 100000');
    if (k.rewards != null) { checkRewards(k.rewards, (m) => E('rewards: ' + m), false); checkPaid(k.rewards, (m) => E('rewards: ' + m)); if (isObj(k.rewards) && k.rewards.crystals) E('rewards: use "crystals" do pacote, não dentro de "rewards"'); }
    if (k.pass != null && (!isObj(k.pass) || !isInt(k.pass.days, 1, 90) || !isInt(k.pass.daily, 1, 1000))) E('"pass": { "days": 1 a 90, "daily": 1 a 1000 }');
    if (k.price != null && !isStr(k.price, 30)) E('"price": texto de referência (até 30 letras)');
    if (k.seasonPass != null && k.seasonPass !== true) E('"seasonPass": true (libera o Passe de Temporada premium)');
    if (k.subscription != null && (!isObj(k.subscription) || !isInt(k.subscription.days, 1, 366))) E('"subscription": { "days": 1 a 366 } (assinatura da Google Play)');
    if (k.eventPass != null && !(typeof k.eventPass === 'string' && ID_RE.test(k.eventPass))) E('"eventPass": id do evento (conteudo/eventos.json) cujo premium o pacote libera');
    if (!((k.crystals || 0) + (k.bonus || 0)) && !k.rewards && !k.pass && !k.seasonPass && !k.subscription && !k.eventPass) E('pacote vazio');
    // v0.47 (a Loja em destaque): "value" = quanto o pacote entrega em reais, pela conta do PLAY_STORE.md (decisões,
    // item 5); a Loja mostra o "% de valor" (value ÷ preço). "featured": a ordem nas ofertas do canto do mapa (1 = a
    // primeira). "promo": uma promoção de verdade, com data: quem compra entre "start" e "start" + "days" (pela hora da
    // compra na Google Play) ganha também "extra" (prêmio no formato de sempre, sem poção)
    const price = priceOf(k.price);
    if (k.value != null && !(isNum(k.value, 0.01, 100000) && price)) E('"value": quanto o pacote entrega em reais (número, com "price" em reais)');
    if (k.featured != null && !isInt(k.featured, 1, 99)) E('"featured": a ordem nas ofertas do canto do mapa, de 1 a 99');
    let promo = null;
    if (k.promo != null) {
      const P = k.promo;
      const startAt = isObj(P) && typeof P.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(P.start) ? Date.parse(P.start + 'T00:00:00Z') : NaN;
      if (!isObj(P) || !isStr(P.name, 40) || !Number.isFinite(startAt) || !isInt(P.days, 1, 60) || !isObj(P.extra) || !Object.keys(P.extra).length) {
        E('"promo": { "name": até 40 letras, "start": "AAAA-MM-DD" (UTC), "days": 1 a 60, "extra": o prêmio a mais }');
      } else {
        checkRewards(P.extra, (m) => E('promo.extra: ' + m), false);
        checkPaid(P.extra, (m) => E('promo.extra: ' + m));
        promo = { name: P.name, startAt, endAt: startAt + P.days * 86400e3, extra: Object.assign({}, P.extra) };
      }
    }
    packs[id] = { id, name: k.name, desc: k.desc, crystals: (k.crystals || 0) + (k.bonus || 0), base: k.crystals || 0, bonus: k.bonus || 0,
      rewards: k.rewards || null, once: !!k.once, pass: k.pass ? { days: k.pass.days, daily: k.pass.daily } : null, price: k.price || null,
      seasonPass: k.seasonPass === true, subscription: k.subscription ? { days: k.subscription.days } : null, eventPass: k.eventPass || null,
      priceNum: price, value: k.value != null ? k.value : null, featured: k.featured || null, promo };
  }

  // ---------------- passe de temporada (conteudo/passe.json) ----------------
  let pass = null;
  const passFile = path.join(dir, 'passe.json');
  if (fs.existsSync(passFile)) {
    const P = readJson(passFile) || {};
    const E = (m) => errors.push('conteudo/passe.json: ' + m);
    const startAt = typeof P.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(P.start) ? Date.parse(P.start + 'T00:00:00Z') : NaN;
    if (!isStr(P.name, 40)) E('"name" obrigatório (até 40 letras)');
    if (!isInt(P.days, 7, 120)) E('"days": duração da temporada, de 7 a 120 dias');
    if (!Number.isFinite(startAt)) E('"start": data do início da primeira temporada ("AAAA-MM-DD", UTC)');
    if (!isInt(P.xpPerTier, 10, 10000)) E('"xpPerTier": pontos por nível, de 10 a 10000');
    const KINDS = ['wild', 'trainer', 'boss', 'pvp', 'ranked', 'quest', 'daily'];   // ranked: vitória no Ranqueado (v0.50)
    if (!isObj(P.xp) || !Object.entries(P.xp).every(([k, v]) => KINDS.includes(k) && isInt(v, 0, 1000))) E('"xp": pontos por ' + KINDS.join(', ') + ' (0 a 1000)');
    if (!Array.isArray(P.tiers) || P.tiers.length < 1 || P.tiers.length > 100) E('"tiers": lista de 1 a 100 níveis');
    else P.tiers.forEach((t, i) => {
      if (!isObj(t) || (!t.free && !t.premium)) return E('tiers[' + i + ']: { "free": recompensa, "premium": recompensa }');
      if (t.free) checkRewards(t.free, (m) => E('tiers[' + i + '].free: ' + m), false);
      if (t.premium) { checkRewards(t.premium, (m) => E('tiers[' + i + '].premium: ' + m), false); checkPaid(t.premium, (m) => E('tiers[' + i + '].premium: ' + m)); }
    });
    if (P.product != null && !(own(packs, P.product) && packs[P.product].seasonPass)) E('"product": pacote de conteudo/loja.json com "seasonPass": true');
    pass = { name: P.name, days: P.days, startAt, xpPerTier: P.xpPerTier, xp: Object.assign({}, P.xp || {}), tiers: Array.isArray(P.tiers) ? P.tiers : [], product: P.product || null };
  }

  // ---------------- eventos (conteudo/eventos.json, v0.31) ----------------
  // calendário: começa em "start" (UTC), dura "days" e volta a cada "every" dias (cada edição recomeça a trilha)
  const events = {};
  const evFile = path.join(dir, 'eventos.json');
  const evRaw = fs.existsSync(evFile) ? readJson(evFile) || {} : {};
  if (evRaw.eventos != null && !isObj(evRaw.eventos)) errors.push('conteudo/eventos.json: "eventos" deve ser um objeto');
  for (const [id, ev] of Object.entries(isObj(evRaw.eventos) ? evRaw.eventos : {})) {
    const E = (m) => errors.push('conteudo/eventos.json › ' + id + ': ' + m);
    if (!ID_RE.test(id)) { E('id inválido'); continue; }
    if (!isObj(ev) || !isStr(ev.name, 40) || !isStr(ev.desc, 400)) { E('"name" (até 40) e "desc" (até 400) obrigatórios'); continue; }
    if (!EVENT_KINDS.includes(ev.kind)) E('"kind": ' + EVENT_KINDS.join(' | '));
    const startAt = typeof ev.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ev.start) ? Date.parse(ev.start + 'T00:00:00Z') : NaN;
    if (!Number.isFinite(startAt)) E('"start": data do começo ("AAAA-MM-DD", UTC)');
    if (!isInt(ev.days, 1, 120)) E('"days": duração, de 1 a 120 dias');
    if (ev.every != null && !(isInt(ev.every, 1, 3650) && ev.every >= ev.days)) E('"every": volta a cada tantos dias (pelo menos a duração)');
    if (!isInt(ev.pointsPerTier, 10, 100000)) E('"pointsPerTier": pontos por nível, de 10 a 100000');
    if (!Array.isArray(ev.tiers) || ev.tiers.length < 1 || ev.tiers.length > 100) E('"tiers": lista de 1 a 100 níveis');
    else ev.tiers.forEach((t, i) => {
      if (!isObj(t) || (!t.free && !t.premium)) return E('tiers[' + i + ']: { "free": recompensa, "premium": recompensa }');
      if (t.free) checkRewards(t.free, (m) => E('tiers[' + i + '].free: ' + m), false);
      if (t.premium) { checkRewards(t.premium, (m) => E('tiers[' + i + '].premium: ' + m), false); checkPaid(t.premium, (m) => E('tiers[' + i + '].premium: ' + m)); }
    });
    if (ev.kind === 'pesca' && !(isObj(ev.worm) && G.JOB_RARITY_IDS.every((r) => isNum(ev.worm[r], 0, 1)) && Object.keys(ev.worm).every((r) => G.JOB_RARITY_IDS.includes(r))))
      E('"worm": chance de achar a minhoca por raridade do recurso (' + G.JOB_RARITY_IDS.join(', ') + ', de 0 a 1)');
    if (ev.product != null && !(own(packs, ev.product) && packs[ev.product].eventPass === id)) E('"product": pacote de conteudo/loja.json com "eventPass": "' + id + '"');
    events[id] = { id, name: ev.name, kind: ev.kind, desc: ev.desc, startAt, days: ev.days, every: ev.every || 0, pointsPerTier: ev.pointsPerTier,
      tiers: Array.isArray(ev.tiers) ? ev.tiers : [], product: ev.product || null, worm: ev.kind === 'pesca' && isObj(ev.worm) ? Object.assign({}, ev.worm) : null };
  }
  for (const k of Object.values(packs)) if (k.eventPass && !own(events, k.eventPass)) errors.push('conteudo/loja.json › ' + k.id + ': "eventPass": evento desconhecido (' + k.eventPass + ')');

  // ---------------- filtro de palavras (chat e nomes) ----------------
  const filterFile = path.join(dir, 'filtro.json');
  const filterRaw = fs.existsSync(filterFile) ? readJson(filterFile) || {} : {};
  const filter = [];
  if (filterRaw.palavras != null) {
    if (!Array.isArray(filterRaw.palavras) || filterRaw.palavras.length > 5000 || !filterRaw.palavras.every((w) => isStr(w, 30, 2))) errors.push('conteudo/filtro.json: "palavras": lista de palavras (2 a 30 letras)');
    else filter.push(...filterRaw.palavras);
  }

  // ---------------- Bosses Regionais (conferidos depois dos mapas) ----------------
  const bossesFile = path.join(dir, 'bosses.json');
  const bossesRaw = fs.existsSync(bossesFile) ? readJson(bossesFile) || {} : {};

  // ---------------- missões ----------------
  const questsFile = path.join(dir, 'missoes.json');
  const questsRaw = fs.existsSync(questsFile) ? readJson(questsFile) || {} : {};
  // ---------------- NPCs ----------------
  const npcsFile = path.join(dir, 'npcs.json');
  const npcsRaw = fs.existsSync(npcsFile) ? readJson(npcsFile) || {} : {};
  // ---------------- diálogos ----------------
  const dialogues = {};
  for (const f of listJson('dialogos')) {
    const d = readJson(f);
    if (!d) continue;
    const id = path.basename(f, '.json');
    if (!ID_RE.test(id)) { errors.push(rel(f) + ': nome de arquivo inválido'); continue; }
    dialogues[id] = { file: rel(f), raw: d };
  }
  // ---------------- mapas ----------------
  const maps = {};
  for (const f of listJson('mapas')) {
    const m = readJson(f);
    if (!m) continue;
    const id = path.basename(f, '.json');
    if (!ID_RE.test(id)) { errors.push(rel(f) + ': nome de arquivo inválido'); continue; }
    maps[id] = { file: rel(f), raw: m };
  }

  // ---------------- NPCs: conferência ----------------
  const npcs = {};
  for (const id of Object.keys(npcsRaw)) {
    const n = npcsRaw[id];
    const E = (m) => errors.push('conteudo/npcs.json › ' + id + ': ' + m);
    if (!ID_RE.test(id)) { E('id inválido (use a-z, 0-9 e _)'); continue; }
    if (!isObj(n)) { E('deve ser um objeto'); continue; }
    let trainer = null;
    if (n.trainer != null) {
      const t = n.trainer;
      if (isObj(t) && t.biome != null) {
        if (!own(G.BIOMES, t.biome) || !isInt(t.idx, 0, 2)) E('trainer: "biome" válido e "idx" de 0 a 2');
        else {
          const info = G.trainerInfo(t.biome, t.idx);
          trainer = { key: info.id, biome: t.biome, idx: t.idx, name: info.fullName, seed: info.colorSeed, levels: info.levels, leader: info.leader };
        }
      } else if (isObj(t) && Array.isArray(t.team)) {
        if (t.team.length < 1 || t.team.length > 3) E('trainer.team: de 1 a 3 monstros');
        t.team.forEach((m, i) => {
          if (!isObj(m) || !own(G.FAMILIES, m.family) || !isInt(m.level, 1, G.MAX_LEVEL)) E('trainer.team[' + i + ']: "family" e "level" (1–' + G.MAX_LEVEL + ') obrigatórios');
          if (m.element != null && !G.ELEMENT_IDS.includes(m.element)) E('trainer.team[' + i + ']: elemento inválido');
        });
        if (t.biome != null && !own(G.BIOMES, t.biome)) E('trainer.biome inválido');
        if (t.leader != null && typeof t.leader !== 'boolean') E('trainer.leader: true ou false');
        trainer = { key: 'npc:' + id, team: t.team, seed: isInt(t.seed, 0, 2e9) ? t.seed : G.hashString('npc-team:' + id), biome: t.biome || null, leader: t.leader === true };
      } else E('trainer: use { "biome", "idx" } (treinador gerado) ou { "team": [...] } (equipe escrita)');
      if (trainer && n.arena != null && !own(arenas, n.arena)) E('arena desconhecida: ' + n.arena);
    }
    const name = n.name != null ? n.name : trainer && trainer.name;
    if (!isStr(name, 30)) E('"name" obrigatório (até 30 letras)');
    let look;
    if (n.look != null) { if (!G.validLook(n.look, true)) E('"look" inválido (veja js/data/avatar.js)'); look = n.look; }
    else look = G.lookFromSeed(n.seed != null ? n.seed : trainer && trainer.seed != null ? trainer.seed * 7 + 3 : G.hashString('npc:' + id));
    // catálogo próprio de um vendedor (sem ele: todas as poções e consumíveis com preço)
    let shop = null;
    if (n.shop != null) {
      if (!Array.isArray(n.shop) || !n.shop.length || !n.shop.every((x) => (G.POTION_IDS.includes(x) && !G.POTIONS[x].crystalOnly && !G.POTIONS[x].bound) || (own(G.ITEMS, x) && G.ITEMS[x].price > 0))) E('"shop": lista de poções (as garantidas são só da Loja de Cristais) e itens com preço');
      else shop = n.shop.slice();
    }
    const role = n.role != null ? n.role : trainer ? 'trainer' : null;
    if (role != null && !ROLES.includes(role)) E('"role" deve ser um de: ' + ROLES.join(', '));
    if (role === 'trainer' && !trainer) E('role "trainer" precisa de "trainer"');
    if (n.dialogue != null && !own(dialogues, n.dialogue)) E('diálogo não encontrado: conteudo/dialogos/' + n.dialogue + '.json');
    let lines = null;
    if (n.lines != null) {
      if (!Array.isArray(n.lines) || !n.lines.length || !n.lines.every((l) => isStr(l, 300))) E('"lines": lista de falas (até 300 letras cada)');
      else lines = n.lines.slice();
    }
    if (n.dialogue == null && !lines) E('precisa de "dialogue" ou "lines"');
    npcs[id] = { id, name, look, role, dialogue: n.dialogue || null, lines, trainer, shop, arena: n.arena || null, placeholder: !!n.placeholder, map: null, x: 0, y: 0, dir: 's' };
  }

  // ---------------- condições e efeitos (diálogos) ----------------
  const questIds = new Set(Object.keys(questsRaw));
  const starterIds = new Set(Array.isArray(world.starters) ? world.starters.filter((x) => isObj(x) && typeof x.id === 'string').map((x) => x.id) : []);
  function checkCond(c, E) {
    if (!isObj(c)) return E('condição deve ser um objeto');
    for (const k of Object.keys(c)) {
      const v = c[k];
      switch (k) {
        case 'flag': case 'notFlag': if (!isStr(v, 40) || !ID_RE.test(v)) E(k + ': nome de marcador inválido'); break;
        case 'quest': if (!questIds.has(v)) E('missão desconhecida: ' + v); break;
        case 'state': if (!['none', 'active', 'done'].includes(v)) E('state: none | active | done'); if (c.quest == null) E('"state" precisa de "quest"'); break;
        case 'step': if (!isInt(v, 0, 20) || c.quest == null) E('"step" (número) precisa de "quest"'); break;
        case 'gold': case 'monsters': case 'level': if (!isInt(v, 0, 1e7)) E(k + ': número inteiro'); break;
        case 'beaten': if (!own(npcs, v) || !npcs[v].trainer) E('beaten: NPC treinador desconhecido: ' + v); break;
        case 'selfBeaten': if (typeof v !== 'boolean') E('selfBeaten: true | false (o próprio NPC treinador já foi vencido)'); break;
        case 'item': if (!itemExists(v)) E('item desconhecido: ' + v); break;
        case 'qty': if (!isInt(v, 1, 999) || c.item == null) E('"qty" (número) acompanha "item"'); break;
        case 'title': if (!isStr(v, 30)) E('title: nome do título'); break;
        case 'boss': if (!own(bossesRaw, v)) E('boss desconhecido: ' + v); break;
        case 'all': case 'any': if (!Array.isArray(v) || !v.length) E(k + ': lista de condições'); else v.forEach((x) => checkCond(x, E)); break;
        case 'not': checkCond(v, E); break;
        default: E('condição desconhecida: "' + k + '"');
      }
    }
  }
  function checkEffects(list, E, npcId) {
    if (!Array.isArray(list)) return E('"do" deve ser uma lista de efeitos');
    for (const fx of list) {
      if (!isObj(fx) || Object.keys(fx).length < 1) { E('efeito inválido'); continue; }
      const k = Object.keys(fx)[0];
      const v = fx[k];
      switch (k) {
        case 'flag': if (!ID_RE.test(String(v))) E('flag: nome inválido'); if (fx.value != null && typeof fx.value !== 'boolean') E('flag.value: true/false'); break;
        case 'quest': if (!questIds.has(v)) E('missão desconhecida: ' + v); break;
        case 'gold': if (!isInt(v, 1, 100000)) E('gold: de 1 a 100000'); break;
        case 'dna': if (!isInt(v, 1, 10000)) E('dna: de 1 a 10000'); break;
        case 'potion': if (!G.POTION_IDS.includes(v) || G.POTIONS[v].crystalOnly || G.POTIONS[v].bound || !isInt(fx.qty == null ? 1 : fx.qty, 1, 50)) E('potion: ' + G.POTION_IDS.filter((id) => !G.POTIONS[id].crystalOnly && !G.POTIONS[id].bound).join('/') + ' e "qty" de 1 a 50 (as garantidas são só da Loja de Cristais)'); break;
        case 'item': case 'take': if (!itemExists(v) || !isInt(fx.qty == null ? 1 : fx.qty, 1, 999)) E(k + ': item existente e "qty" de 1 a 999'); break;
        case 'title': if (!isStr(v, 30)) E('title: nome do título (até 30 letras)'); break;
        case 'heal': break;
        case 'monster': if (!starterIds.has(v)) E('monster: monstro inicial desconhecido (mundo.json › starters): ' + v); break;
        case 'open': if (!OPEN_UI.includes(v)) E('open: ' + OPEN_UI.join(' | ')); break;
        case 'battle': if (!npcId || !npcs[npcId] || !npcs[npcId].trainer) E('battle: só em diálogo de NPC treinador'); break;
        case 'teleport':
          if (!isObj(v) || !isStr(v.map, 40)) E('teleport: { "map", "x", "y" }');
          else pendingTeleports.push({ v, E });
          break;
        default: E('efeito desconhecido: "' + k + '"');
      }
    }
  }
  const pendingTeleports = [];

  // quais NPCs usam cada diálogo (para conferir "battle")
  const dlgUsers = {};
  for (const n of Object.values(npcs)) if (n.dialogue) (dlgUsers[n.dialogue] = dlgUsers[n.dialogue] || []).push(n.id);

  for (const id of Object.keys(dialogues)) {
    const { file, raw: d } = dialogues[id];
    const E = (m) => errors.push(file + ': ' + m);
    if (!isObj(d) || !isObj(d.nodes)) { E('precisa de "nodes" (objeto com os nós)'); dialogues[id] = null; continue; }
    const nodeIds = Object.keys(d.nodes);
    const users = dlgUsers[id] || [];
    const trainerCtx = users.length ? users.find((u) => npcs[u].trainer) || null : null;
    const start = typeof d.start === 'string' ? [{ node: d.start }] : Array.isArray(d.start) ? d.start : null;
    if (!start || !start.length) E('"start": nome do primeiro nó ou lista [{ "if": ..., "node": ... }]');
    else start.forEach((s, i) => {
      if (!isObj(s) || !own(d.nodes, s.node)) E('start[' + i + ']: nó desconhecido ' + (s && s.node));
      if (s && s.if != null) checkCond(s.if, (m) => E('start[' + i + ']: ' + m));
    });
    for (const nid of nodeIds) {
      const n = d.nodes[nid];
      const EN = (m) => E('nó "' + nid + '": ' + m);
      if (!ID_RE.test(nid)) EN('nome de nó inválido');
      if (!isObj(n)) { EN('deve ser um objeto'); continue; }
      const texts = Array.isArray(n.text) ? n.text : [n.text];
      if (!texts.length || !texts.every((t) => isStr(t, 600))) EN('"text" obrigatório (até 600 letras; pode ser uma lista de páginas)');
      if (n.do != null) checkEffects(n.do, EN, trainerCtx);
      if (n.next != null && !own(d.nodes, n.next)) EN('next: nó desconhecido ' + n.next);
      if (n.choices != null) {
        if (!Array.isArray(n.choices) || n.choices.length > 6) EN('"choices": lista de até 6 opções');
        else n.choices.forEach((c, i) => {
          const EC = (m) => EN('opção ' + i + ': ' + m);
          if (!isObj(c) || !isStr(c.text, 80)) return EC('"text" obrigatório (até 80 letras)');
          if (c.if != null) checkCond(c.if, EC);
          if (c.do != null) checkEffects(c.do, EC, trainerCtx);
          if (c.next != null && !own(d.nodes, c.next)) EC('next: nó desconhecido ' + c.next);
        });
      }
    }
    dialogues[id] = { id, start: start || [], nodes: d.nodes };
  }

  // ---------------- missões: conferência ----------------
  const quests = {};
  for (const id of Object.keys(questsRaw)) {
    const q = questsRaw[id];
    const E = (m) => errors.push('conteudo/missoes.json › ' + id + ': ' + m);
    if (!ID_RE.test(id)) { E('id inválido'); continue; }
    if (!isObj(q)) { E('deve ser um objeto'); continue; }
    if (!isStr(q.name, 40)) E('"name" obrigatório (até 40 letras)');
    if (q.desc != null && !isStr(q.desc, 400, 0)) E('"desc" até 400 letras');
    if (!Array.isArray(q.steps) || q.steps.length < 1 || q.steps.length > 12) { E('"steps": de 1 a 12 etapas'); continue; }
    q.steps.forEach((s, i) => {
      const ES = (m) => E('etapa ' + i + ': ' + m);
      if (!isObj(s) || !isStr(s.desc, 160)) return ES('"desc" obrigatório (até 160 letras)');
      const g = s.goal;
      if (!isObj(g) || !GOALS.includes(g.type)) return ES('"goal.type": ' + GOALS.join(' | '));
      if (g.type === 'talk' && !own(npcs, g.npc)) ES('NPC desconhecido: ' + g.npc);
      if (g.type === 'trainer' && (!own(npcs, g.npc) || !npcs[g.npc].trainer)) ES('NPC treinador desconhecido: ' + g.npc);
      if (g.type === 'visit' && !own(maps, g.map)) ES('mapa desconhecido: ' + g.map);
      if (g.type === 'collect') {
        if (!itemExists(g.item)) ES('item desconhecido: ' + g.item);
        if (!isInt(g.count, 1, 999)) ES('"count" de 1 a 999');
        if (g.consume != null && typeof g.consume !== 'boolean') ES('"consume": true | false');
      }
      if (g.type === 'learn' || g.type === 'craft') {
        if (!own(G.JOB_RECIPES, g.recipe)) ES('receita desconhecida: ' + g.recipe + ' (js/data/jobs.js)');
        if (g.type === 'craft' && !isInt(g.count, 1, 999)) ES('"count" de 1 a 999');
      }
      if (g.type === 'gather') {
        if (!G.NODE_JOB_IDS.includes(g.job)) ES('"job": ' + G.NODE_JOB_IDS.join(' | '));
        if (!isInt(g.count, 1, 999)) ES('"count" de 1 a 999');
      }
      if (g.type === 'quest' && (!own(questsRaw, g.quest) || g.quest === id)) ES('missão desconhecida: ' + g.quest);
      if (g.type === 'do') {
        // faça uma ação do jogo (v0.44, tutorial): só os comandos que a história conta (QUEST_ACTS em server/story.js)
        if (!own(QUEST_ACTS, g.act)) ES('"act": ' + Object.keys(QUEST_ACTS).join(' | '));
        if (g.count != null && !isInt(g.count, 1, 999)) ES('"count" de 1 a 999');
      }
      if (['learn', 'craft', 'gather', 'quest', 'do'].includes(g.type) && g.npc != null && !own(npcs, g.npc)) ES('NPC desconhecido: ' + g.npc);
      if (g.type === 'defeat' || g.type === 'docilize') {
        if (!isInt(g.count, 1, 999)) ES('"count" de 1 a 999');
        if (g.map != null && !own(maps, g.map)) ES('mapa desconhecido: ' + g.map);
        if (g.family != null && !own(G.FAMILIES, g.family)) ES('família desconhecida: ' + g.family);
        if (g.element != null && !G.ELEMENT_IDS.includes(g.element)) ES('elemento desconhecido: ' + g.element);
        if (g.kind != null && !['wild', 'trainer', 'boss'].includes(g.kind)) ES('kind: wild | trainer | boss');
        if (g.boss != null && (g.type !== 'defeat' || !own(bossesRaw, g.boss))) ES('boss desconhecido: ' + g.boss + ' (só em "defeat")');
      }
    });
    const r = q.rewards || {};
    checkRewards(r, (m) => E('rewards: ' + m), true);
    // nível da missão (v0.36): o prêmio sai dele (questLevelRewards); sem "level", o da região dos mapas da missão
    if (q.level != null && !isInt(q.level, 1, G.MAX_LEVEL)) E('"level": nível da missão (1 a ' + G.MAX_LEVEL + ')');
    quests[id] = { id, name: q.name, desc: q.desc || '', main: !!q.main, placeholder: !!q.placeholder, level: isInt(q.level, 1, G.MAX_LEVEL) ? q.level : null, steps: q.steps.map((s) => ({ desc: s.desc, goal: Object.assign({}, s.goal) })),
      rewards: { gold: r.gold || 0, crystals: r.crystals || 0, dna: r.dna || 0, potions: Object.assign({}, r.potions || {}), items: Object.assign({}, r.items || {}), titles: (r.titles || []).slice(), flags: (r.flags || []).slice() } };
  }

  // ---------------- mapas: conferência ----------------
  const placedNpc = {};
  const okMaps = {};
  for (const id of Object.keys(maps)) {
    const { file, raw: m } = maps[id];
    const E = (msg) => errors.push(file + ': ' + msg);
    if (!isObj(m)) { E('deve ser um objeto'); continue; }
    if (m.id !== id) E('"id" deve ser igual ao nome do arquivo ("' + id + '")');
    if (!isStr(m.name, 40)) E('"name" obrigatório (até 40 letras)');
    if (!own(G.BIOMES, m.biome)) E('"biome" desconhecido: ' + m.biome + ' (use um de: ' + G.BIOME_IDS.join(', ') + ')');
    if (!isInt(m.width, 8, 200) || !isInt(m.height, 8, 200)) { E('"width"/"height" de 8 a 200'); continue; }
    const W = m.width, H = m.height;
    if (!Array.isArray(m.ground) || m.ground.length !== H) { E('"ground": ' + H + ' linhas de texto'); continue; }
    let bad = false;
    m.ground.forEach((row, y) => {
      if (typeof row !== 'string' || row.length !== W) { E('ground linha ' + y + ': deve ter ' + W + ' letras'); bad = true; return; }
      for (let x = 0; x < W; x++) if (!own(G.TERRAIN, row[x])) { E('ground ' + x + ',' + y + ': terreno desconhecido "' + row[x] + '"'); bad = true; break; }
    });
    if (bad) continue;
    const objects = Array.isArray(m.objects) ? m.objects : (E('"objects" deve ser uma lista'), []);
    objects.forEach((o, i) => {
      if (!Array.isArray(o) || !own(G.WORLD_OBJECTS, o[0])) return E('objeto ' + i + ': tipo inválido (' + (o && o[0]) + ')');
      const [fw, fh] = G.WORLD_OBJECTS[o[0]].foot;
      if (!isInt(o[1], 0, W - fw) || !isInt(o[2], fh - 1, H - 1)) E('objeto ' + i + ' (' + o[0] + '): fora do mapa');
    });
    if (m.private != null && typeof m.private !== 'boolean') E('"private": true ou false');
    // Ilha dos Desafios (v0.37): uma cópia por grupo (como os estabelecimentos), mas com monstros
    if (m.challenge != null && typeof m.challenge !== 'boolean') E('"challenge": true ou false');
    if (m.challenge && (!m.private || m.safe)) E('"challenge" (Ilha dos Desafios) é "private": true e sem "safe" (tem monstros)');
    if (m.private && !m.safe && !m.challenge) E('estabelecimento ("private") precisa ser seguro ("safe": true)');
    // música (v0.37): sem o campo, a da região do bioma; com ele, a de uma área de MUSIC_AREAS ou a de outra região
    if (m.music != null && !(G.MUSIC_AREAS.includes(m.music) || own(G.BIOMES, m.music))) E('"music" desconhecida: ' + m.music + ' (use uma de: ' + G.MUSIC_AREAS.concat(G.BIOME_IDS).join(', ') + ')');
    const map = {
      id, file, name: m.name, biome: m.biome, width: W, height: H, safe: !!m.safe, placeholder: !!m.placeholder,
      private: m.private === true, music: m.music || null, challenge: m.challenge === true,
      ground: m.ground.slice(), objects: objects.map((o) => [o[0], o[1], o[2]]),
      spawn: null, portals: [], npcs: [], spawns: [], arena: null, levels: null,
    };
    const walk0 = G.buildWalkGrid(map);
    const walkable = (x, y) => x >= 0 && y >= 0 && x < W && y < H && walk0[y * W + x] === 1;
    // água navegável (barco ou montaria que nada ou voa, v0.29): fora do JSON, só o servidor usa
    Object.defineProperty(map, 'water', { value: G.buildWaterGrid(map) });
    if (!Array.isArray(m.spawn) || !walkable(m.spawn[0], m.spawn[1])) E('"spawn": [x, y] numa célula livre (chegada ao mapa)');
    else map.spawn = [m.spawn[0], m.spawn[1]];
    // NPCs colocados neste mapa ("if": só aparece para quem cumpre a condição)
    for (const [i, n] of (Array.isArray(m.npcs) ? m.npcs : []).entries()) {
      if (!isObj(n) || !own(npcs, n.id)) { E('npc ' + i + ': NPC desconhecido (' + (n && n.id) + ') — cadastre em conteudo/npcs.json'); continue; }
      if (placedNpc[n.id]) { E('npc ' + n.id + ': já colocado em ' + placedNpc[n.id]); continue; }
      if (!walkable(n.x, n.y)) { E('npc ' + n.id + ': célula ' + n.x + ',' + n.y + ' bloqueada ou fora do mapa'); continue; }
      if (n.dir != null && !DIRS8.includes(n.dir)) E('npc ' + n.id + ': dir inválida (' + DIRS8.join(', ') + ')');
      if (n.if != null) checkCond(n.if, (msg) => E('npc ' + n.id + ': if: ' + msg));
      placedNpc[n.id] = id;
      map.npcs.push({ id: n.id, x: n.x, y: n.y, dir: n.dir || 's', if: n.if || null });
    }
    // portais (saídas para outros mapas)
    for (const [i, p] of (Array.isArray(m.portals) ? m.portals : []).entries()) {
      const w = p && p.w != null ? p.w : 1, h = p && p.h != null ? p.h : 1;
      if (!isObj(p) || !isInt(p.x, 0, W - 1) || !isInt(p.y, 0, H - 1) || !isInt(w, 1, W) || !isInt(h, 1, H) || p.x + w > W || p.y + h > H) { E('portal ' + i + ': área inválida'); continue; }
      let free = 0;
      for (let y = p.y; y < p.y + h; y++) for (let x = p.x; x < p.x + w; x++) if (walkable(x, y)) free++;
      if (!free) E('portal ' + i + ': nenhuma célula livre na área');
      if (!isStr(p.to, 40)) E('portal ' + i + ': "to" (mapa de destino) obrigatório');
      // "requires": condição para passar (mesmo formato das condições de diálogo); "lockedText": aviso de fechado
      if (p.requires != null) checkCond(p.requires, (msg) => E('portal ' + i + ': requires: ' + msg));
      if (p.lockedText != null && !isStr(p.lockedText, 120)) E('portal ' + i + ': "lockedText" até 120 letras');
      map.portals.push({ x: p.x, y: p.y, w, h, to: p.to, tx: p.tx, ty: p.ty, label: isStr(p.label, 40) ? p.label : null, requires: p.requires || null, lockedText: p.lockedText || null });
    }
    // áreas de monstros (spawn estilo Wakfu)
    const spawnIds = new Set();
    for (const [i, s] of (Array.isArray(m.spawns) ? m.spawns : []).entries()) {
      const ES = (msg) => E('spawn ' + (s && s.id ? s.id : i) + ': ' + msg);
      if (!isObj(s) || !isStr(s.id, 40) || !ID_RE.test(s.id) || spawnIds.has(s.id)) { ES('"id" único obrigatório'); continue; }
      spawnIds.add(s.id);
      if (map.safe) ES('mapa seguro ("safe") não tem monstros');
      const a = s.area;
      if (!Array.isArray(a) || a.length !== 4 || !isInt(a[0], 0, W - 1) || !isInt(a[1], 0, H - 1) || !isInt(a[2], a[0], W - 1) || !isInt(a[3], a[1], H - 1)) { ES('"area": [x0, y0, x1, y1] dentro do mapa'); continue; }
      // em terra (cells) e na água funda (water: onde nascem os peixes, a raça aquática, v0.29)
      const cells = [], water = [];
      for (let y = a[1]; y <= a[3]; y++) for (let x = a[0]; x <= a[2]; x++) {
        if (walkable(x, y)) cells.push([x, y]);
        else if (map.water[y * W + x]) water.push([x, y]);
      }
      const fams = Object.entries(s.families || (G.BIOMES[m.biome] ? G.BIOMES[m.biome].spawns : {})).filter(([, v]) => v > 0).map(([f]) => f);
      if (fams.some((f) => G.familyAquatic(f)) && !water.length) ES('tem peixes (vivem na água) mas nenhuma água funda ("w") na área: ponha água ou tire os peixes');
      if (fams.some((f) => !G.familyAquatic(f)) && !cells.length) ES('nenhuma célula livre (em terra) na área');
      if (!cells.length && !water.length) ES('nenhuma célula livre na área');
      if (!isInt(s.max, 1, 30)) ES('"max" (população máxima) de 1 a 30');
      const rs = s.respawn || [30, 60];
      if (!Array.isArray(rs) || !isInt(rs[0], 3, 86400) || !isInt(rs[1], rs[0], 86400)) ES('"respawn": [mínimo, máximo] em segundos');
      const lv = s.levels || G.BIOMES[m.biome] && G.BIOMES[m.biome].levels;
      if (!Array.isArray(lv) || !isInt(lv[0], 1, G.MAX_LEVEL) || !isInt(lv[1], lv[0], G.MAX_LEVEL)) ES('"levels": [mínimo, máximo]');
      if (s.families != null && (!isObj(s.families) || !Object.keys(s.families).length || !Object.entries(s.families).every(([k, v]) => own(G.FAMILIES, k) && isNum(v, 0, 1e6)))) ES('"families": { "canine": 10, ... } com famílias válidas');
      if (s.arena != null && !own(arenas, s.arena)) ES('arena desconhecida: ' + s.arena);
      // chance de nascer um bando no lugar de um monstro sozinho (sem informar: PACK_CHANCE do mundo)
      if (s.packs != null && !isNum(s.packs, 0, 1)) ES('"packs": chance de bando de 0 a 1');
      // tamanho dos bandos (v0.37; sem informar: sorteado de 3 a 6 como em todo lugar, PACK_SIZES)
      if (s.packSize != null && (!Array.isArray(s.packSize) || !isInt(s.packSize[0], 3, 6) || !isInt(s.packSize[1], s.packSize[0], 6))) ES('"packSize": [mínimo, máximo] de 3 a 6');
      if (m.challenge && (s.packs !== 1 || Object.keys(s.families || {}).some((f) => !G.PACK_NAMES[f]))) ES('na Ilha dos Desafios todo monstro vem em bando: "packs": 1 e só famílias que andam em bando (sem Míticos e Deuses)');
      map.spawns.push({ id: s.id, area: a.slice(), cells, water, max: s.max, respawn: rs.slice(), levels: lv ? lv.slice() : [1, 1], families: s.families ? Object.assign({}, s.families) : null, arena: s.arena || null, biome: m.biome, packs: s.packs != null ? s.packs : null, packSize: s.packSize ? s.packSize.slice() : null });
    }
    if (m.arena != null && !own(arenas, m.arena)) E('arena desconhecida: ' + m.arena);
    map.arena = m.arena || null;
    // grade final: NPCs ocupam a célula deles (os que só aparecem para alguns não bloqueiam ninguém)
    const grid = Uint8Array.from(walk0);
    for (const n of map.npcs) if (!n.if) grid[n.y * W + n.x] = 0;
    map.grid = grid;
    // por onde voa quem monta uma sela que voa (v0.33): por cima de tudo, menos dos NPCs (fora do JSON, como a água)
    const fly = G.buildFlyGrid(map);
    for (const n of map.npcs) if (!n.if) fly[n.y * W + n.x] = 0;
    Object.defineProperty(map, 'fly', { value: fly });
    okMaps[id] = map;
  }

  // ---------------- chefes: conferência (formato em CONTEUDO.md) ----------------
  // Cada chefe é um monstro único, definido à mão (partes, habilidades, traços e cores: nada sorteado).
  //  "regional": luta solo (o jogador leva a equipe dele, até 3 monstros), cada um na sua instância;
  //  "global": só em grupo (2 a 6 jogadores, 6 monstros no total), um grupo por vez, volta depois de vencido.
  const bosses = {};
  for (const id of Object.keys(bossesRaw)) {
    const b = bossesRaw[id];
    const E = (m) => errors.push('conteudo/bosses.json › ' + id + ': ' + m);
    if (!ID_RE.test(id)) { E('id inválido'); continue; }
    if (!isObj(b) || !isStr(b.name, 30)) { E('"name" obrigatório (até 30 letras)'); continue; }
    if (!BOSS_TYPES.includes(b.type)) { E('"type": "regional" (solo) ou "global" (grupo)'); continue; }
    const map = okMaps[b.map];
    if (!map) { E('mapa desconhecido: ' + b.map); continue; }
    if (map.safe) E('mapa seguro ("safe") não tem chefes');
    // "water": chefe da água (v0.29, a Dama das Águas): mora e passeia na água funda, a mais de BOSS_RANGE células
    // da terra firme. Ninguém o enfrenta da margem: só de barco ou com montaria que nada ou voa
    if (b.water != null && b.water !== true) E('"water": true (chefe da água) ou nada');
    const water = b.water === true;
    const inBounds = Number.isInteger(b.x) && Number.isInteger(b.y) && b.x >= 0 && b.y >= 0 && b.x < map.width && b.y < map.height;
    const inMap = inBounds && (water ? map.water[b.y * map.width + b.x] === 1 : map.grid[b.y * map.width + b.x] === 1);
    if (!inMap) { E('célula ' + b.x + ',' + b.y + (water ? ' não é água funda ou fica fora de ' : ' bloqueada ou fora de ') + b.map); continue; }
    const farWater = water ? waterFar(map, G.BOSS_RANGE + 1) : null;
    if (water && !farWater[b.y * map.width + b.x]) E('chefe da água: a casa (' + b.x + ',' + b.y + ') precisa ficar a mais de ' + G.BOSS_RANGE + ' células da terra firme (senão dá para enfrentá-lo da margem)');
    // criatura única (modelo inteiro, sem biologia de partes, com o kit de habilidades dela): js/data/bosses.js
    const model = b.model != null ? b.model : null;
    if (model != null && !own(G.BOSS_MODELS, model)) { E('"model": ' + G.BOSS_MODEL_IDS.join(' | ')); continue; }
    // regional: monstro sorteado como os normais (família, nível e tamanho daqui); global: fixo, feito à mão
    // criatura única: o tamanho da luta vem do porte dela (pequeno, médio, enorme), se não vier aqui
    if (model && b.monster && typeof b.monster === 'object' && b.monster.size == null) b.monster.size = G.BOSS_PORTES[G.BOSS_MODELS[model].porte].size;
    const mon = b.type === 'global' ? checkBossMonster(G, b.monster, E, model) : checkRegionalMonster(G, b.monster, E);
    if (!mon) continue;
    if (!isNum(b.hp, 1, 80) || !isNum(b.dmg, 0.1, 6) || !isNum(b.cc, 0, 0.9)) E('"hp" (1–80), "dmg" (0.1–6) e "cc" (0–0.9): vida e dano do chefe e quanto os controles duram menos');
    const mechanics = checkMechanics(b.mechanics == null ? [] : b.mechanics, (m) => E('mechanics: ' + m));
    const phases = [];
    if (b.phases != null) {
      if (!Array.isArray(b.phases) || b.phases.length > 3) E('"phases": até 3 fases');
      else b.phases.forEach((ph, i) => {
        const EP = (m) => E('phases[' + i + ']: ' + m);
        if (!isObj(ph) || !isNum(ph.below, 0.05, 0.95)) { EP('"below": fração da vida (0.05–0.95) em que a fase começa'); return; }
        if (ph.mechanics == null && ph.dmg == null) EP('troque "mechanics" e/ou "dmg"');
        if (ph.dmg != null && !isNum(ph.dmg, 0.1, 6)) EP('"dmg" de 0.1 a 6');
        phases.push({ below: ph.below, mechanics: ph.mechanics != null ? checkMechanics(ph.mechanics, EP) : null, dmg: ph.dmg != null ? ph.dmg : null });
      });
    }
    if (!mechanics.length && !phases.some((ph) => ph.mechanics && ph.mechanics.length)) E('o chefe precisa de pelo menos um comportamento ("mechanics") que peça estratégia');
    if (!isStr(b.hint, 200)) E('"hint": dica curta de como enfrentar o chefe (até 200 letras)');
    const capture = b.capture == null ? 0 : b.capture;
    if (!isNum(capture, 0, 1)) E('"capture": chance de docilizar com a poção especial (0–1; use valores bem pequenos)');
    let players = [1, 1], lobby = 0, respawn = [0, 0], cooldown = 0;
    if (b.type === 'regional') {
      cooldown = b.cooldown == null ? 600 : b.cooldown;
      if (!isInt(cooldown, 0, 86400)) E('"cooldown": segundos até poder enfrentar de novo depois de vencer (0–86400)');
      if (b.players != null || b.lobby != null || b.respawn != null) E('chefe regional é solo: sem "players", "lobby" e "respawn"');
    } else {
      players = b.players || [2, 6];
      if (!Array.isArray(players) || !isInt(players[0], 2, 6) || !isInt(players[1], players[0], 6)) E('"players": [mínimo, máximo] de 2 a 6 jogadores');
      lobby = b.lobby == null ? 30 : b.lobby;
      if (!isInt(lobby, 5, 180)) E('"lobby": espera pelo grupo, de 5 a 180 segundos');
      respawn = b.respawn || [600, 1200];
      if (!Array.isArray(respawn) || !isInt(respawn[0], 10, 604800) || !isInt(respawn[1], respawn[0], 604800)) E('"respawn": [mínimo, máximo] em segundos');
      if (b.cooldown != null) E('"cooldown" é só de chefe regional (o global usa "respawn")');
    }
    if (b.rewards != null) checkRewards(b.rewards, (m) => E('rewards: ' + m), false);
    // Caçada aos Soberanos (v0.33): vida e dano do chefe na caçada, que é solo (o Boss Global, feito para grupos, precisa)
    if (b.cacada != null && !(isObj(b.cacada) && isNum(b.cacada.hp, 0.5, 80) && isNum(b.cacada.dmg, 0.05, 6) && Object.keys(b.cacada).every((k) => k === 'hp' || k === 'dmg'))) E('"cacada": { "hp" (0.5–80), "dmg" (0.05–6) }: vida e dano na Caçada aos Soberanos (solo)');
    if (b.type === 'global' && b.cacada == null) E('"cacada": { "hp", "dmg" } obrigatório no Boss Global (na Caçada aos Soberanos ele luta contra uma equipe solo)');
    if (b.arena != null && !own(arenas, b.arena)) E('arena desconhecida: ' + b.arena);
    if (bossAt(bosses, b.map, b.x, b.y)) E('já existe um chefe nessa célula');
    if (Object.values(bosses).some((o) => o.map === b.map)) E('já existe um chefe em ' + b.map + ' (cada área tem o seu)');
    // "mon": o monstro do chefe global, ou a aparência do Soberano no mapa (cada jogador enfrenta um sorteado)
    const look = () => {
      const bm = JSON.parse(JSON.stringify(G.generateMonster({ family: mon.family, level: mon.level, element: mon.element || null, biome: map.biome, rng: G.makeRng(G.hashString('boss:' + id)) })));
      bm.name = b.name; bm.size = mon.size; bm.id = 'boss_' + id;
      return model ? asCreature(G, bm, model) : bm;
    };
    bosses[id] = {
      id, name: b.name, type: b.type, map: b.map, x: b.x, y: b.y, model, water,
      mon: b.type === 'global' ? fixedMonster(G, id, b.name, mon, false, model) : look(),
      captured: b.type === 'global' ? fixedMonster(G, id, b.name, mon, true, model) : null,
      spec: { family: mon.family, element: mon.element || null, level: mon.level, size: mon.size, biome: map.biome },
      hp: b.hp, dmg: b.dmg, cc: b.cc, mechanics, phases, hint: b.hint, capture, cooldown,
      players: Array.isArray(players) ? players.slice() : [2, 6], lobby, respawn: Array.isArray(respawn) ? respawn.slice() : [600, 1200],
      rewards: b.rewards || null, arena: b.arena || null, placeholder: !!b.placeholder,
      summons: Array.isArray(b.summons) ? b.summons.slice() : [],
      cacada: isObj(b.cacada) ? { hp: b.cacada.hp, dmg: b.cacada.dmg } : null,
    };
    const callsEcho = mechanics.concat(...phases.map((ph) => ph.mechanics || [])).some((m) => m.type === 'summon');
    if (b.summons != null && (!Array.isArray(b.summons) || !b.summons.length || b.summons.length > 24 || !b.summons.every((x) => typeof x === 'string'))) E('"summons": lista de 1 a 24 ids de chefes que o Canto dos Ecos chama');
    else if (callsEcho !== (b.summons != null)) E(callsEcho ? 'o comportamento "summon" precisa de "summons" (os chefes que ele chama)' : '"summons" só com o comportamento "summon"');
    // onde o chefe da água pode passear (fora do JSON: só o mundo usa)
    if (farWater) Object.defineProperty(bosses[id], 'farWater', { value: farWater });
    // (x, y) é a casa do chefe: ele passeia por perto (server/world.js), então a célula não fica bloqueada
  }

  // chefes chamados pelo Canto dos Ecos (v0.32): existem, não são quem chama e não chamam outros
  for (const def of Object.values(bosses)) {
    for (const sid of def.summons) {
      const o = own(bosses, sid) ? bosses[sid] : null;
      if (!o) errors.push('conteudo/bosses.json › ' + def.id + ': summons: chefe desconhecido "' + sid + '"');
      else if (sid === def.id || o.summons.length) errors.push('conteudo/bosses.json › ' + def.id + ': summons: "' + sid + '" não pode (é ele mesmo ou também chama ecos)');
    }
  }

  // ---------------- referências entre mapas ----------------
  const walkIn = (map, x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < map.width && y < map.height && map.grid[y * map.width + x] === 1;
  for (const map of Object.values(okMaps)) {
    map.portals.forEach((p, i) => {
      const to = okMaps[p.to];
      if (!to) errors.push(map.file + ': portal ' + i + ': mapa de destino desconhecido "' + p.to + '"');
      else if (!walkIn(to, p.tx, p.ty)) errors.push(map.file + ': portal ' + i + ': chegada ' + p.tx + ',' + p.ty + ' em "' + p.to + '" bloqueada ou fora do mapa');
      else if (to.portals.some((q) => p.tx >= q.x && p.tx < q.x + q.w && p.ty >= q.y && p.ty < q.y + q.h)) errors.push(map.file + ': portal ' + i + ': a chegada em "' + p.to + '" fica em cima de outro portal (ida e volta sem fim)');
    });
    for (const n of map.npcs) Object.assign(npcs[n.id], { map: map.id, x: n.x, y: n.y, dir: n.dir });
    // monstros não aparecem em cima de NPCs nem de chefes
    for (const sp of map.spawns) sp.cells = sp.cells.filter(([x, y]) => map.grid[y * map.width + x] === 1);
    // alcance: tudo que importa precisa ser alcançável a partir da chegada
    if (map.spawn) {
      const W = map.width, seen = new Uint8Array(W * map.height);
      const q = [map.spawn[1] * W + map.spawn[0]];
      seen[q[0]] = 1;
      while (q.length) {
        const c = q.pop(), cx = c % W, cy = (c - cx) / W;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if ((dx || dy) && walkIn(map, nx, ny) && !seen[ny * W + nx] && (!(dx && dy) || (walkIn(map, cx + dx, cy) && walkIn(map, cx, cy + dy)))) { seen[ny * W + nx] = 1; q.push(ny * W + nx); }
        }
      }
      const reach = (x, y) => walkIn(map, x, y) && seen[y * W + x];
      // de barco (ou montaria que nada ou voa): terra alcançável e toda a água ligada a ela
      const wet = (x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < W && y < map.height && map.water[y * W + x] === 1;
      const sail = new Uint8Array(W * map.height);
      {
        const q2 = [];
        for (let i = 0; i < seen.length; i++) if (seen[i]) { sail[i] = 1; q2.push(i); }
        while (q2.length) {
          const c = q2.pop(), cx = c % W, cy = (c - cx) / W;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx, ny = cy + dy, ok = (x, y) => walkIn(map, x, y) || wet(x, y);
            if ((dx || dy) && ok(nx, ny) && !sail[ny * W + nx] && (!(dx && dy) || (ok(cx + dx, cy) && ok(cx, cy + dy)))) { sail[ny * W + nx] = 1; q2.push(ny * W + nx); }
          }
        }
      }
      map.portals.forEach((p, i) => {
        let ok = false;
        for (let y = p.y; y < p.y + p.h && !ok; y++) for (let x = p.x; x < p.x + p.w && !ok; x++) ok = reach(x, y);
        if (!ok) warnings.push(map.file + ': portal ' + i + ' (para ' + p.to + ') não é alcançável a partir do "spawn"');
      });
      for (const n of map.npcs) {
        let ok = false;
        for (let dy = -1; dy <= 1 && !ok; dy++) for (let dx = -1; dx <= 1 && !ok; dx++) ok = (dx || dy) && reach(n.x + dx, n.y + dy);
        if (!ok) warnings.push(map.file + ': NPC ' + n.id + ' não é alcançável a partir do "spawn"');
      }
      for (const s of map.spawns) if (!s.cells.some(([x, y]) => reach(x, y)) && !s.water.some(([x, y]) => sail[y * W + x])) warnings.push(map.file + ': área de monstros ' + s.id + ' não é alcançável a partir do "spawn"');
      for (const b of Object.values(bosses)) {
        if (b.map !== map.id) continue;
        let ok = b.water && sail[b.y * W + b.x] === 1;
        for (let dy = -1; dy <= 1 && !ok; dy++) for (let dx = -1; dx <= 1 && !ok; dx++) ok = (dx || dy) && reach(b.x + dx, b.y + dy);
        if (!ok) warnings.push('conteudo/bosses.json › ' + b.id + ': chefe não é alcançável a partir do "spawn" de ' + map.id + (b.water ? ' (nem de barco)' : ''));
      }
    }
  }
  // ---------------- recursos das profissões (conteudo/recursos.json) ----------------
  // { "<mapa>": { "levels": [mín, máx], "count": quantos ao mesmo tempo, "jobs": { "miner": peso, ... },
  //   "areas": { "fisher": [[x0, y0, x1, y1], ...], ... } } }
  // Os lugares saem do próprio mapa: Mineiro perto de pedras, rochedos, cristais e penhascos; Lenhador perto de
  // árvores; Fazendeiro na grama e na terra; Pescador na água da margem (e na lava); água funda (a 2+ células da
  // margem) e ilhas só de barco ou com montaria que nada ou voa. Tudo alcançável a partir da chegada (a pé ou pela
  // água), longe de portais, NPCs e da chegada. "areas" (opcional) escolhe onde cada profissão nasce: só os lugares
  // dela dentro dos retângulos valem; "rarities" (opcional) troca os pesos das raridades (a vila: só comuns).
  const resources = {};
  const resFile = path.join(dir, 'recursos.json');
  const resRaw = fs.existsSync(resFile) ? readJson(resFile) || {} : {};
  if (!isObj(resRaw)) errors.push('conteudo/recursos.json: deve ser um objeto { "mapa": { ... } }');
  else for (const id of Object.keys(resRaw)) {
    const r = resRaw[id];
    const E = (m) => errors.push('conteudo/recursos.json › ' + id + ': ' + m);
    const map = okMaps[id];
    if (!map) { E('mapa desconhecido'); continue; }
    if (map.private) { E('estabelecimento ("private") não tem recursos'); continue; }
    if (!isObj(r)) { E('deve ser um objeto { "levels", "count", "jobs" }'); continue; }
    if (!Array.isArray(r.levels) || !isInt(r.levels[0], 1, G.JOB_MAX) || !isInt(r.levels[1], r.levels[0], G.JOB_MAX)) { E('"levels": [mínimo, máximo] de 1 a ' + G.JOB_MAX); continue; }
    if (!isInt(r.count, 1, 40)) { E('"count": quantos recursos ao mesmo tempo (1 a 40)'); continue; }
    if (!isObj(r.jobs) || !Object.keys(r.jobs).length || !Object.entries(r.jobs).every(([k, v]) => G.NODE_JOB_IDS.includes(k) && isNum(v, 0.01, 1000))) { E('"jobs": { ' + G.NODE_JOB_IDS.map((j) => '"' + j + '": peso').join(', ') + ' }'); continue; }
    const cells = resourceCells(G, map);
    if (r.areas != null) {
      const okRect = (a) => Array.isArray(a) && a.length === 4 && isInt(a[0], 0, map.width - 1) && isInt(a[1], 0, map.height - 1) && isInt(a[2], a[0], map.width - 1) && isInt(a[3], a[1], map.height - 1);
      if (!isObj(r.areas) || !Object.entries(r.areas).every(([k, list]) => G.NODE_JOB_IDS.includes(k) && Array.isArray(list) && list.length && list.every(okRect))) {
        E('"areas": { "profissão": [[x0, y0, x1, y1], ...] } com retângulos dentro do mapa'); continue;
      }
      for (const [job, list] of Object.entries(r.areas)) {
        const inside = (c) => list.some(([x0, y0, x1, y1]) => c[0] >= x0 && c[0] <= x1 && c[1] >= y0 && c[1] <= y1);
        cells[job] = cells[job].filter(inside);
        if (job === 'fisher') cells.deep = cells.deep.filter(inside);
      }
    }
    const jobs = [];
    for (const [job, w] of Object.entries(r.jobs)) {
      if (cells[job].length || (job === 'fisher' && cells.deep.length)) jobs.push([job, w]);
      else warnings.push('conteudo/recursos.json › ' + id + ': nenhum lugar para ' + G.JOBS[job].name + ' neste mapa (ficou de fora)');
    }
    if (!jobs.length) { E('nenhuma profissão tem lugar neste mapa'); continue; }
    // "rarities" (opcional, v0.29): pesos das raridades neste mapa no lugar dos de JOB_RARITY (e da água funda).
    // A vila (o lugar do tutorial das profissões) só tem recursos comuns
    if (r.rarities != null && (!isObj(r.rarities) || !Object.entries(r.rarities).every(([k, v]) => G.JOB_RARITY_IDS.includes(k) && isNum(v, 0, 1000)) || !Object.values(r.rarities).some((v) => v > 0))) { E('"rarities": { "comum": peso, ... } com raridades de ' + G.JOB_RARITY_IDS.join(', ')); continue; }
    const rc = { levels: r.levels.slice(), count: r.count, jobs, cells, areas: r.areas ? JSON.parse(JSON.stringify(r.areas)) : null, rarities: r.rarities ? Object.assign({}, r.rarities) : null };
    Object.defineProperty(rc, 'cellSet', { value: Object.fromEntries(G.NODE_JOB_IDS.map((j) => [j, new Set(cells[j].map((c) => c[0] + ',' + c[1]))])) });
    Object.defineProperty(rc, 'deepSet', { value: new Set(cells.deep.map((c) => c[0] + ',' + c[1])) });
    resources[id] = rc;
  }

  for (const { v, E } of pendingTeleports) {
    const to = okMaps[v.map];
    if (!to) E('teleport: mapa desconhecido ' + v.map);
    else if (!walkIn(to, v.x, v.y)) E('teleport: célula ' + v.x + ',' + v.y + ' bloqueada ou fora de ' + v.map);
  }
  for (const n of Object.values(npcs)) if (!n.map) warnings.push('conteudo/npcs.json › ' + n.id + ': NPC não colocado em nenhum mapa');

  // ---------------- mundo ----------------
  if (!okMaps[world.startMap]) errors.push('conteudo/mundo.json: "startMap" deve ser um mapa existente');
  else if (okMaps[world.startMap].safe !== true) warnings.push('conteudo/mundo.json: o mapa inicial deveria ser seguro ("safe": true)');
  if (!okMaps[world.recallMap]) errors.push('conteudo/mundo.json: "recallMap" deve ser um mapa existente');
  if (!isInt(world.instanceCapacity, 2, 500)) errors.push('conteudo/mundo.json: "instanceCapacity" de 2 a 500');
  if (world.daily != null) {
    if (!Array.isArray(world.daily) || !world.daily.length || world.daily.length > 31) errors.push('conteudo/mundo.json: "daily": lista de 1 a 31 recompensas (uma por dia seguido)');
    else world.daily.forEach((r, i) => checkRewards(r, (m) => errors.push('conteudo/mundo.json: daily[' + i + ']: ' + m), false));
  }
  if (world.startQuest != null && !own(quests, world.startQuest)) errors.push('conteudo/mundo.json: "startQuest" deve ser uma missão existente');
  // monstros iniciais: iguais para todos; o primeiro vem ao criar o jogo, os outros pelo tutorial (efeito "monster")
  world.starterMons = {};
  if (!Array.isArray(world.starters) || world.starters.length < 1 || world.starters.length > 3) errors.push('conteudo/mundo.json: "starters": lista de 1 a 3 monstros iniciais');
  else world.starters.forEach((sp, i) => {
    const E = (m) => errors.push('conteudo/mundo.json › starters[' + i + ']: ' + m);
    if (!isObj(sp) || !isStr(sp.id, 20) || !ID_RE.test(sp.id)) return E('"id" obrigatório (a-z, 0-9 e _)');
    if (!isStr(sp.name, 14)) E('"name" obrigatório (até 14 letras)');
    const mon = checkBossMonster(G, sp, E);
    if (mon && isStr(sp.name, 14)) world.starterMons[sp.id] = starterMonster(G, sp);
  });
  if (world.market != null) {
    if (!isObj(world.market)) errors.push('conteudo/mundo.json: "market" deve ser um objeto { "requires": { condição } }');
    else if (world.market.requires != null) checkCond(world.market.requires, (m) => errors.push('conteudo/mundo.json: market.requires: ' + m));
  }
  // Caçada aos Soberanos (v0.33): depois de vencer "unlock" pela primeira vez, um chefe por dia no nível "level", por
  // "energy" de energia a tentativa, e o prêmio "rewards" (além de XP, DNA, receita e Caçador, como qualquer chefe)
  if (world.cacada != null) {
    const v = world.cacada;
    const EH = (m) => errors.push('conteudo/mundo.json: cacada: ' + m);
    if (!isObj(v)) EH('deve ser um objeto { "level", "energy", "unlock", "rewards" }');
    else {
      if (!isInt(v.level, 1, G.MAX_LEVEL)) EH('"level": nível dos chefes da caçada (1 a ' + G.MAX_LEVEL + ')');
      if (!isInt(v.energy, 1, 240)) EH('"energy": energia por tentativa (1 a 240)');
      if (!own(bosses, v.unlock)) EH('"unlock": chefe que abre a caçada ao ser vencido pela primeira vez');
      if (v.rewards != null) checkRewards(v.rewards, EH, false);
      // (v0.49.1) a área própria da caçada: um mapa "private" e "safe" (uma cópia por jogador ou grupo, sem monstros),
      // só dela, com a saída (um portal) e o lugar do chefe do dia (x, y) numa célula livre
      const hm = okMaps[v.map];
      if (!hm) EH('"map": a área da caçada (um mapa de conteudo/mapas, "private" e "safe")');
      else {
        if (!hm.private || !hm.safe || hm.challenge) EH('"map": a área da caçada é "private" e "safe" (uma cópia por jogador ou grupo, sem monstros)');
        if (hm.id === world.startMap || hm.id === world.recallMap) EH('"map": a área da caçada não pode ser o mapa inicial nem o da volta');
        if (!hm.portals.length) EH('"map": a área da caçada precisa de uma saída (um portal)');
        if (Object.values(bosses).some((b) => b.map === hm.id)) EH('"map": nenhum chefe de bosses.json mora na área da caçada (lá só fica o chefe do dia)');
        if (!isInt(v.x, 0, hm.width - 1) || !isInt(v.y, 0, hm.height - 1) || hm.grid[v.y * hm.width + v.x] !== 1) EH('"x", "y": o lugar do chefe do dia, numa célula livre de ' + hm.id);
      }
    }
  }
  if (world.pvp != null) {
    const v = world.pvp;
    const EP = (m) => errors.push('conteudo/mundo.json: pvp: ' + m);
    if (!isObj(v)) EP('deve ser um objeto { "arena", "biome", "seasonDays" }');
    else {
      if (v.arena != null && !own(arenas, v.arena)) EP('arena desconhecida: ' + v.arena);
      if (v.biome != null && !own(G.BIOMES, v.biome)) EP('"biome" desconhecido: ' + v.biome);
      if (v.seasonDays != null && !isInt(v.seasonDays, 1, 365)) EP('"seasonDays": duração da temporada em dias (1 a 365)');
    }
  }

  // missão sem "level": o topo da faixa da região dos mapas dela (das etapas, dos NPCs e do chefe), ou 1
  for (const q of Object.values(quests)) {
    if (q.level) continue;
    const top = [];
    for (const st of q.steps) {
      const g = st.goal;
      const mapIds = [g.map, g.npc && placedNpc[g.npc], g.boss && own(bosses, g.boss) ? bosses[g.boss].map : null];
      for (const mid of mapIds) { const mp = mid && okMaps[mid]; const b = mp && G.BIOMES[mp.biome]; if (b) top.push(b.levels[1]); }
    }
    q.level = top.length ? Math.max(...top) : 1;
  }

  if (errors.length) {
    const e = new Error('Conteúdo do mundo com problemas:\n  - ' + errors.join('\n  - '));
    e.errors = errors;
    e.warnings = warnings;
    throw e;
  }
  return { maps: okMaps, arenas, npcs, dialogues, quests, world, items, achievements, bosses, filter, packs, pass, events, resources, warnings };
}

// ---------------- recursos: lugares de cada profissão num mapa ----------------
const MINE_NEAR = new Set(['rock', 'bigRock', 'crystal', 'volcanic', 'pillar', 'quarry']);
const WOOD_NEAR = new Set(['tree', 'pine', 'deadTree', 'palm', 'stump', 'logs']);
const FARM_GROUND = new Set(['g', 'G', 'd', 'm']);
// água funda longe da terra firme (v0.29): 1 nas células de água ("w") a pelo menos `margin` células (Chebyshev)
// de qualquer célula onde se anda a pé. Lá mora e passeia o chefe da água: da margem ninguém chega nele
function waterFar(map, margin) {
  const W = map.width, H = map.height, dist = new Int32Array(W * H).fill(-1), q = [];
  for (let i = 0; i < W * H; i++) if (map.grid[i] === 1) { dist[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const c = q[h], cx = c % W, cy = (c - cx) / W;
    if (dist[c] >= margin) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx, ny = cy + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < W && ny < H && dist[ny * W + nx] < 0) { dist[ny * W + nx] = dist[c] + 1; q.push(ny * W + nx); }
    }
  }
  const far = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (map.water[i] && (dist[i] < 0 || dist[i] >= margin)) far[i] = 1;
  }
  return far;
}
function resourceCells(G, map) {
  const W = map.width, H = map.height;
  const walk = (x, y) => x >= 0 && y >= 0 && x < W && y < H && map.grid[y * W + x] === 1;
  const ground = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? map.ground[y][x] : null);
  // o que tem em cada célula (objetos ocupam o pé inteiro)
  const objAt = new Map();
  for (const o of map.objects) {
    const [fw, fh] = G.WORLD_OBJECTS[o[0]].foot;
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) objAt.set((o[1] + i) + ',' + (o[2] - j), o[0]);
  }
  // alcance: a pé (a partir da chegada) e nadando (água também)
  const flood = (ok) => {
    const seen = new Uint8Array(W * H);
    if (!map.spawn) return seen;
    const q = [map.spawn[1] * W + map.spawn[0]];
    seen[q[0]] = 1;
    while (q.length) {
      const c = q.pop(), cx = c % W, cy = (c - cx) / W;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy;
        if ((dx || dy) && ok(nx, ny) && !seen[ny * W + nx] && (!(dx && dy) || (ok(cx + dx, cy) && ok(cx, cy + dy)))) { seen[ny * W + nx] = 1; q.push(ny * W + nx); }
      }
    }
    return seen;
  };
  const onFoot = flood(walk);
  const swimOk = (x, y) => walk(x, y) || (x >= 0 && y >= 0 && x < W && y < H && map.water[y * W + x] === 1);
  const swimming = flood(swimOk);
  // em terra: a pé, ou numa ilha (v0.29: só de barco ou com montaria que nada ou voa)
  const reach = (x, y) => walk(x, y) && (onFoot[y * W + x] === 1 || swimming[y * W + x] === 1);
  // longe de portais, NPCs e da chegada (não atrapalha quem passa)
  const avoid = new Set();
  const mark = (x, y, r) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) avoid.add((x + dx) + ',' + (y + dy)); };
  for (const p of map.portals) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) mark(x, y, 1);
  for (const n of map.npcs) mark(n.x, n.y, 1);
  if (map.spawn) mark(map.spawn[0], map.spawn[1], 2);
  const around = (x, y, fn) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && fn(x + dx, y + dy)) return true; return false; };
  const out = { miner: [], lumberjack: [], farmer: [], fisher: [], deep: [] };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const key = x + ',' + y;
    if (avoid.has(key)) continue;
    const t = ground(x, y);
    if (reach(x, y) && !objAt.has(key)) {
      if (around(x, y, (ax, ay) => MINE_NEAR.has(objAt.get(ax + ',' + ay)) || ground(ax, ay) === 'c')) out.miner.push([x, y]);
      if (around(x, y, (ax, ay) => WOOD_NEAR.has(objAt.get(ax + ',' + ay)))) out.lumberjack.push([x, y]);
      if (FARM_GROUND.has(t)) out.farmer.push([x, y]);
    } else if ((t === 'w' || t === 'l') && !objAt.has(key)) {
      // margem: pesca de pé, de uma célula vizinha alcançável; água funda: só nadando (2+ células da margem)
      if (around(x, y, reach)) out.fisher.push([x, y]);
      else if (t === 'w' && swimming[y * W + x] && !around(x, y, walk)) out.deep.push([x, y]);
    }
  }
  return out;
}
// ---------------- chefes: monstro fixo e comportamentos ----------------
const BOSS_TYPES = ['regional', 'global'];
// versão capturada: global com atributos e crescimento 20% acima da média da família; o Soberano
// (regional, sorteado) 10% acima do que ele sorteou; os dois com tamanho de monstro normal
const CAPTURED_BONUS = { global: 1.2, regional: 1.1 };
const CAPTURED_MAX_SIZE = 1.5;
// campos de cada comportamento: [mínimo, máximo] (ver bossMech em js/battle.js)
const MECHS = {
  charge: { every: [4, 60], cast: [0.8, 8], power: [0.05, 2], first: [1, 60], resist: [1, 4] },
  pulse: { every: [2, 60], power: [0.01, 1], first: [1, 60] },
  regen: { power: [0.001, 0.1] },
  shell: { power: [0.05, 0.9] },
  enrage: { after: [0, 200], every: [1, 60], step: [0.01, 2], max: [1, 6] },
  thorns: { power: [0.05, 1] },
  ethereal: { power: [0.1, 0.9] },
  unstoppable: {},
  noheal: { every: [3, 60], dur: [1, 30], power: [0.3, 1], first: [0.5, 60] },
  silence: { every: [3, 60], dur: [0.5, 8], first: [0.5, 60] },
  hunt: { every: [4, 60], cast: [0.4, 3], power: [0.05, 2], first: [1, 60] },
  // (v0.32: as provas pedidas pelo dono do jogo para os chefes do 51 ao 100)
  hitshield: { every: [6, 90], hits: [3, 200], dur: [2, 30], power: [0.1, 0.99], stun: [0, 5], first: [1, 90] },
  toxic: { every: [0.3, 10], power: [0.0005, 0.05], max: [1, 100], first: [0, 30] },
  flee: { speed: [0.5, 3] },
  crush: { every: [3, 60], cast: [0.4, 5], power: [0.1, 5], first: [1, 60] },
  summon: { every: [5, 120], hp: [0.05, 1], dmg: [0.05, 1.5], first: [1, 120] },
  chaos: { every: [3, 60], min: [0, 5], max: [0.1, 10], spike: [0, 1], huge: [1, 30], power: [0.01, 3], cast: [0.3, 5], shield: [1, 6], first: [1, 60] },
};
const MECH_REQUIRED = { charge: ['every', 'cast', 'power'], pulse: ['every', 'power'], regen: ['power'], shell: ['power'], enrage: ['after', 'every', 'step', 'max'],
  thorns: ['power'], ethereal: ['power'], unstoppable: [], noheal: ['every', 'dur'], silence: ['every', 'dur'], hunt: ['every', 'power'],
  hitshield: ['every', 'hits', 'dur'], toxic: ['every', 'power'], flee: ['speed'], crush: ['every', 'power'], summon: ['every', 'hp', 'dmg'], chaos: ['every', 'min', 'max', 'spike', 'huge', 'power'] };
function checkMechanics(list, E) {
  if (!Array.isArray(list) || list.length > 4) { E('lista de até 4 comportamentos'); return []; }
  const out = [];
  list.forEach((m, i) => {
    const EM = (t) => E('[' + i + '] ' + t);
    if (!m || typeof m !== 'object' || !Object.prototype.hasOwnProperty.call(MECHS, m.type)) { EM('"type": ' + Object.keys(MECHS).join(' | ')); return; }
    const spec = MECHS[m.type];
    for (const k of Object.keys(m)) {
      if (k === 'type') continue;
      if (k === 'name') { if (typeof m.name !== 'string' || !m.name.length || m.name.length > 30) EM('"name" até 30 letras'); continue; }
      if (!Object.prototype.hasOwnProperty.call(spec, k)) { EM('campo desconhecido em ' + m.type + ': ' + k); continue; }
      const [lo, hi] = spec[k];
      if (typeof m[k] !== 'number' || !Number.isFinite(m[k]) || m[k] < lo || m[k] > hi) EM(m.type + '.' + k + ' de ' + lo + ' a ' + hi);
    }
    for (const k of MECH_REQUIRED[m.type]) if (m[k] == null) EM(m.type + ' precisa de "' + k + '"');
    if (m.type === 'charge' && m.cast >= m.every) EM('charge: "cast" menor que "every"');
    if (m.type === 'hunt' && m.cast != null && m.cast >= m.every) EM('hunt: "cast" menor que "every"');
    if ((m.type === 'noheal' || m.type === 'silence' || m.type === 'hitshield') && m.dur >= m.every) EM(m.type + ': "dur" menor que "every"');
    if ((m.type === 'crush' || m.type === 'chaos') && m.cast != null && m.cast >= m.every) EM(m.type + ': "cast" menor que "every"');
    if ((m.type === 'hitshield' || m.type === 'toxic') && ['hits', 'max'].some((k) => m[k] != null && !Number.isInteger(m[k]))) EM(m.type + ': "hits" e "max" inteiros');
    if (m.type === 'chaos' && m.min > m.max) EM('chaos: "min" até "max"');
    out.push(JSON.parse(JSON.stringify(m)));
  });
  return out;
}
// { family, element, level, size, parts: { body, head, arms, legs }, abilities: { basic, passive, special1, special2 }, traits, colors }
function checkBossMonster(G, mon, E, model) {
  const own = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  if (!mon || typeof mon !== 'object' || !own(G.FAMILIES, mon.family) || !Number.isInteger(mon.level) || mon.level < 1 || mon.level > G.MAX_LEVEL) { E('"monster": { "family", "level" (1–' + G.MAX_LEVEL + ') } obrigatórios'); return null; }
  let ok = true;
  const bad = (m) => { E('monster.' + m); ok = false; };
  const fam = G.FAMILIES[mon.family];
  if (!G.ELEMENT_IDS.includes(mon.element)) bad('element: ' + G.ELEMENT_IDS.join(' | '));
  if (!num(mon.size, 0.7, 3)) bad('size de 0.7 a 3');
  // criatura única: sem partes, habilidades nem cores (vêm do modelo e do kit dela)
  if (model) {
    const tr0 = mon.traits;
    if (!Array.isArray(tr0) || tr0.length !== 1 || !tr0.every((t) => own(G.TRAITS, t))) bad('traits: o traço natural, 1 de ' + G.TRAIT_IDS.join(', ') + ' (v0.43: os de batalha se aprendem lutando)');
    const extra = Object.keys(mon).filter((k) => !['family', 'element', 'level', 'size', 'traits'].includes(k));
    if (extra.length) bad('criatura única ("model"): só "family", "element", "level", "size" e "traits" (' + extra.join(', ') + ' vêm do modelo)');
    return ok ? mon : null;
  }
  const parts = mon.parts || {};
  const abs = mon.abilities || {};
  const SLOT = { arms: 'basic', body: 'passive', head: 'special1', legs: 'special2' };
  for (const slot of ['body', 'head', 'arms', 'legs']) {
    const i = parts[slot];
    if (!Number.isInteger(i) || i < 0 || i >= fam.parts[slot].length) { bad('parts.' + slot + ': 0 a ' + (fam.parts[slot].length - 1)); continue; }
    const pool = fam.parts[slot][i].pool;
    const ab = abs[SLOT[slot]];
    if (!pool.includes(ab)) bad('abilities.' + SLOT[slot] + ': ' + fam.parts[slot][i].name + ' dá ' + pool.join(' ou '));
  }
  const tr = mon.traits;
  if (!Array.isArray(tr) || tr.length !== 1 || !tr.every((t) => own(G.TRAITS, t))) bad('traits: o traço natural, 1 de ' + G.TRAIT_IDS.join(', ') + ' (v0.43: os de batalha se aprendem lutando)');
  const c = mon.colors || {};
  if (!['h', 'h2', 'h3'].every((k) => num(c[k], 0, 360)) || !['s', 'l', 's2', 'l2'].every((k) => num(c[k], 0, 1))) bad('colors: { h, h2, h3 (0–360), s, l, s2, l2 (0–1) }');
  return ok ? mon : null;
}
// Canto dos Ecos (v0.32): a versão de cada chefe da lista que o chefe chama, no nível dele, um pouco menor e sempre igual
// (semente fixa); vai na montagem da luta (mon.boss.summons) para o servidor e o aparelho chamarem o mesmo eco
// level: o nível dos ecos (o do chefe que chama; na Caçada aos Soberanos, o da caçada)
function bossSummonSpecs(G, bosses, def, lv) {
  const level = lv || def.mon.level;
  return (def.summons || []).filter((id) => bosses[id]).map((id) => {
    const o = bosses[id];
    let mon;
    if (o.type === 'regional') {
      const sp = o.spec;
      mon = G.generateMonster({ family: sp.family, element: sp.element, level, biome: sp.biome, rng: G.makeRng(G.hashString('eco:' + def.id + ':' + id)) });
      if (o.model) asCreature(G, mon, o.model);
    } else mon = JSON.parse(JSON.stringify(o.mon));
    Object.assign(mon, { id: 'eco_' + id, name: o.name, level, size: Math.round((o.spec.size || mon.size) * 0.8 * 100) / 100, xp: 0 });
    delete mon.tint; delete mon.boss; delete mon.origin;
    const mechanics = o.mechanics.length ? o.mechanics : ((o.phases.find((ph) => ph.mechanics && ph.mechanics.length) || {}).mechanics || []);
    return { id, name: o.name, mon, hp: o.hp, dmg: o.dmg, cc: o.cc, mechanics: JSON.parse(JSON.stringify(mechanics)) };
  });
}
// o chefe na Caçada aos Soberanos (v0.33): vida e dano de "cacada" (sem ele, os de sempre), os comportamentos de sempre
// e os ecos do Canto no nível da caçada, com a mesma proporção de vida e dano (as fases que trocam o dano também).
// Usado pelo servidor (server/bosses.js) e pelo simulador (tools/sim-chefes.js --cacada)
function huntBossSpec(G, bosses, def, level) {
  const hu = def.cacada || {}, kh = (hu.hp || def.hp) / def.hp, kd = (hu.dmg || def.dmg) / def.dmg;
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const spec = { hp: r3(def.hp * kh), dmg: r3(def.dmg * kd), cc: def.cc, mechanics: def.mechanics,
    phases: def.phases.map((ph) => (ph.dmg ? Object.assign({}, ph, { dmg: r3(ph.dmg * kd) }) : ph)) };
  if (def.summons && def.summons.length) spec.summons = bossSummonSpecs(G, bosses, def, level).map((sm) => Object.assign(sm, { hp: r3(sm.hp * kh), dmg: r3(sm.dmg * kd) }));
  return spec;
}
// criatura única: modelo inteiro e o kit de habilidades do chefe (a biologia de partes não vale para ela)
function asCreature(G, m, model) {
  const kit = G.BOSS_MODELS[model].kit;
  m.model = model;
  m.abilities = { basic: kit[0], passive: kit[1], special1: kit[2], special2: kit[3] };
  return m;
}
// tamanho do chefe docilizado: o do porte da criatura (perto dos monstros da equipe, só que grande)
const tamedSize = (G, model, size) => (model ? G.BOSS_PORTES[G.BOSS_MODELS[model].porte].tamed : Math.min(size, CAPTURED_MAX_SIZE));
// o monstro do chefe (e a versão capturada): sempre o mesmo, sem sorteio
function fixedMonster(G, id, name, spec, captured, model) {
  const fam = G.FAMILIES[spec.family];
  const baseStats = {};
  for (const k of G.STAT_KEYS) {
    const d = G.familyStatDef(spec.family, k);
    baseStats[k] = Math.round((d.lo + d.hi) / 2 * CAPTURED_BONUS.global * 10000) / 10000;
  }
  const size = captured ? tamedSize(G, model, spec.size) : spec.size;
  const sp = spec.parts || { body: 0, head: 0, arms: 0, legs: 0 };
  const ab = spec.abilities || {};
  const mon = {
    id: 'boss_' + id, name, family: spec.family, element: spec.element,
    parts: { body: sp.body, head: sp.head, arms: sp.arms, legs: sp.legs, special: fam.parts.special.findIndex((s) => s.element === spec.element) },
    abilities: { basic: ab.basic, passive: ab.passive, special1: ab.special1, special2: ab.special2 },
    baseStats, growthMult: CAPTURED_BONUS.global, size, weight: G.round1(fam.baseWeight * size * size),
    traits: spec.traits.slice(), docility: 0.05, colors: Object.assign({ h: 0, s: 0.5, l: 0.5, h2: 0, s2: 0.5, l2: 0.6, h3: 40 }, spec.colors || {}),
    level: spec.level, xp: 0, hpFrac: 1, ko: false, battles: 0, wins: 0,
  };
  if (model) asCreature(G, mon, model);
  if (captured) mon.origin = { boss: id, type: 'global' };
  return mon;
}
// monstro inicial (igual para todos): atributos no meio da faixa da família, sem sorteio
function starterMonster(G, spec) {
  const fam = G.FAMILIES[spec.family];
  const baseStats = {};
  for (const k of G.STAT_KEYS) {
    const d = G.familyStatDef(spec.family, k);
    baseStats[k] = Math.round((d.lo + d.hi) / 2 * 10000) / 10000;
  }
  return {
    id: 'st_' + spec.id, name: spec.name, family: spec.family, element: spec.element,
    parts: { body: spec.parts.body, head: spec.parts.head, arms: spec.parts.arms, legs: spec.parts.legs, special: fam.parts.special.findIndex((s) => s.element === spec.element) },
    abilities: { basic: spec.abilities.basic, passive: spec.abilities.passive, special1: spec.abilities.special1, special2: spec.abilities.special2 },
    baseStats, growthMult: 1, size: spec.size, weight: G.round1(fam.baseWeight * spec.size * spec.size),
    traits: spec.traits.slice(), docility: fam.docility, colors: Object.assign({}, spec.colors),
    level: spec.level, xp: 0, hpFrac: 1, ko: false, battles: 0, wins: 0, starter: spec.id,
  };
}
// o Soberano vencido que se deixou docilizar: 10% melhor que o monstro que ele era, tamanho normal
function capturedRegional(G, id, bossMon) {
  const m = JSON.parse(JSON.stringify(bossMon));
  for (const k of Object.keys(m.baseStats)) m.baseStats[k] = Math.round(m.baseStats[k] * CAPTURED_BONUS.regional * 10000) / 10000;
  m.growthMult = Math.round((m.growthMult || 1) * CAPTURED_BONUS.regional * 10000) / 10000;
  const size = tamedSize(G, m.model, m.size);
  m.weight = G.round1(m.weight * (size / m.size) * (size / m.size));
  m.size = size;
  Object.assign(m, { xp: 0, hpFrac: 1, ko: false, battles: 0, wins: 0, origin: { boss: id, type: 'regional' } });
  delete m.boss;
  return m;
}
// Soberano: { family, element?, level, size } (o resto é sorteado a cada novo Soberano)
function checkRegionalMonster(G, mon, E) {
  if (!mon || typeof mon !== 'object' || !Object.prototype.hasOwnProperty.call(G.FAMILIES, mon.family) || !Number.isInteger(mon.level) || mon.level < 1 || mon.level > G.MAX_LEVEL) { E('"monster": { "family", "level" (1–' + G.MAX_LEVEL + ') } obrigatórios'); return null; }
  if (mon.element != null && !G.ELEMENT_IDS.includes(mon.element)) { E('monster.element: ' + G.ELEMENT_IDS.join(' | ')); return null; }
  if (typeof mon.size !== 'number' || !(mon.size >= 0.7 && mon.size <= 3)) { E('monster.size de 0.7 a 3'); return null; }
  const extra = Object.keys(mon).filter((k) => !['family', 'element', 'level', 'size'].includes(k));
  if (extra.length) { E('monster: o Soberano é sorteado, só "family", "element", "level" e "size" (' + extra.join(', ') + ' não)'); return null; }
  return mon;
}

const bossAt = (bosses, map, x, y) => Object.values(bosses).some((b) => b.map === map && b.x === x && b.y === y);

// Mapa como o aparelho recebe (sem a grade calculada nem dados internos).
// vis: o que este jogador vê ({ hidden: Set de NPCs escondidos, locked: [portal fechado?] })
function publicMap(map, npcs, vis) {
  return {
    id: map.id, name: map.name, biome: map.biome, width: map.width, height: map.height, safe: map.safe, placeholder: map.placeholder,
    private: map.private || undefined, music: map.music || undefined, challenge: map.challenge || undefined,
    ground: map.ground, objects: map.objects,
    portals: map.portals.map((p, i) => ({ x: p.x, y: p.y, w: p.w, h: p.h, label: p.label, locked: !!(vis && vis.locked[i]) })),
    npcs: map.npcs.filter((n) => !(vis && vis.hidden.has(n.id))).map((n) => publicNpc(n, npcs)),
  };
}
// pass: NPC que só alguns veem ("if") não ocupa a célula no servidor (ninguém esbarra numa parede invisível); o
// aparelho usa isso para prever o passo com a mesma grade (v0.33)
function publicNpc(n, npcs) {
  const d = npcs[n.id];
  return { id: n.id, name: d.name, look: d.look, role: d.role, x: n.x, y: n.y, dir: n.dir, pass: n.if ? true : undefined };
}

// JSON legível para os arquivos de conteúdo: uma fileira do mapa por linha,
// listas curtas numa linha só (fica fácil de ler e de comparar no git)
function stringifyContent(data) {
  const prim = (v) => v === null || typeof v !== 'object';
  const inline = (v) => {
    if (prim(v)) return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(inline).join(', ') + ']';
    const ks = Object.keys(v).filter((k) => v[k] !== undefined);
    return ks.length ? '{ ' + ks.map((k) => JSON.stringify(k) + ': ' + inline(v[k])).join(', ') + ' }' : '{}';
  };
  const fmt = (v, ind) => {
    if (prim(v)) return JSON.stringify(v);
    const pad = '  '.repeat(ind + 1), end = '  '.repeat(ind);
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      if (v.every(prim)) {
        const one = '[' + v.map((x) => JSON.stringify(x)).join(', ') + ']';
        const strings = v.every((x) => typeof x === 'string');
        if (!strings ? one.length <= 100 : one.length <= 80) return one;
        return '[\n' + v.map((x) => pad + JSON.stringify(x)).join(',\n') + '\n' + end + ']';
      }
      return '[\n' + v.map((x) => pad + fmt(x, ind + 1)).join(',\n') + '\n' + end + ']';
    }
    const keys = Object.keys(v).filter((k) => v[k] !== undefined);
    if (!keys.length) return '{}';
    // objeto pequeno (mesmo com objetos/listas curtos dentro) numa linha só
    const one = inline(v);
    if (one.length <= 100) return one;
    return '{\n' + keys.map((k) => pad + JSON.stringify(k) + ': ' + fmt(v[k], ind + 1)).join(',\n') + '\n' + end + '}';
  };
  return fmt(data, 0) + '\n';
}

module.exports = { fixedMonster, starterMonster, capturedRegional, asCreature, bossSummonSpecs, huntBossSpec, checkMechanics, BOSS_TYPES, CAPTURED_BONUS, loadContent, publicMap, publicNpc, stringifyContent, waterFar, CONTENT_DIR: DIR, ID_RE };
