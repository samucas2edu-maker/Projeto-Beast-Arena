'use strict';
// =============================================================
// Geração procedural de monstros, atributos por nível, experiência,
// mutação de partes e geração de encontros (selvagens e treinadores).
// =============================================================

function rollColors(rng, fam) {
  const pal = fam.palette;
  const h = rng.pick(pal.hues) + rng.range(-12, 12);
  const s = rng.range(pal.sat[0], pal.sat[1]);
  const l = rng.range(pal.light[0], pal.light[1]);
  // cor secundária (barriga/detalhes/roupa)
  const h2 = (h + rng.pick([0, 20, -20, 180, 150, 40])) % 360;
  const s2 = clamp(s * rng.range(0.6, 1.1), 0.1, 0.9);
  const l2 = clamp(l + rng.range(0.08, 0.2), 0.3, 0.9);
  // cor de detalhes (chifres, bicos, garras)
  const h3 = rng.pick([40, 35, 45, 20, 0, 200]);
  return { h, s, l, h2, s2, l2, h3 };
}

function makeName(rng, familyId, element) {
  const pre = rng.pick(NAME_PREFIX[element] || ['Mon']);
  const suf = rng.pick(FAMILIES[familyId].suffix);
  return capitalize(pre) + suf.toLowerCase();
}

function speciesName(mon) {
  // criatura única de chefe: o nome dela na frente ("Dragão da Tormenta · Criatura Mítica de Eletricidade")
  const bm = typeof bossModelOf === 'function' ? bossModelOf(mon) : null;
  return (bm ? bm.name + ' · ' : '') + FAMILIES[mon.family].name + ' de ' + ELEMENTS[mon.element].name;
}

// ---------- Perfeição de nascença (v0.45; chances da v0.46) ----------
// O quão perto do máximo da raça o monstro nasceu (monsterPerfection, mais embaixo). Pedido do dono do jogo na v0.46:
// a nota com chances fixas — D (0 a 19%) 30%, C (20 a 39%) 35%, B (40 a 59%) 30%, A (60 a 79%) 4,5%, S (80 a 99%)
// 0,4% e SS (100%: todo atributo e o crescimento no máximo da raça) 0,1%. O nascimento sorteia a nota, a perfeição
// dentro da faixa dela e quanto cada atributo fica acima ou abaixo dela (birthStats). A perfeição média é ~32%
// (PERFECTION_MEAN): para o monstro típico continuar com os atributos de antes (as lutas e os chefes não mudam), a
// faixa de nascença de cada atributo (birthRange) e a do crescimento subiram, com a média no mesmo lugar.
const PERFECTION_GRADES = [
  { id: 'SS', min: 100, max: 100, odds: 0.001, name: 'Perfeito', color: '#ff7ad9' },
  { id: 'S', min: 80, max: 100, odds: 0.004, name: 'Excepcional', color: '#ffd34d' },
  { id: 'A', min: 60, max: 80, odds: 0.045, name: 'Excelente', color: '#c58cff' },
  { id: 'B', min: 40, max: 60, odds: 0.3, name: 'Bom', color: '#59b8ff' },
  { id: 'C', min: 20, max: 40, odds: 0.35, name: 'Comum', color: '#7fd67f' },
  { id: 'D', min: 0, max: 20, odds: 0.3, name: 'Fraco', color: '#9aa3ad' },
];
for (const g of PERFECTION_GRADES) {
  g.top = g.max >= 100 && g.min < 100 ? 99 : Math.max(g.min, g.max - 1);   // a maior % da nota (só a SS mostra 100%)
  g.rarity = String(Math.round(g.odds * 1000) / 10).replace('.', ',') + '% dos monstros nascem assim';
}
// a perfeição média de quem nasce (cada nota vale o meio da faixa dela): ~0,32
const PERFECTION_MEAN = PERFECTION_GRADES.reduce((s, g) => s + g.odds * (g.min + g.max) / 200, 0);

// Sorteios de nascença: tamanho (normal em volta do da raça, cortado em 3 desvios e em 0,7 a 1,5), crescimento por
// nível (×0,94 a ×1,14 do da raça, média ×1,00; antes da v0.46, ×0,9 a ×1,1) e docilidade (a da raça ±0,08)
const SIZE_SPREAD = 0.12;
const GROWTH_RANGE = [1 - 0.2 * PERFECTION_MEAN, 1.2 - 0.2 * PERFECTION_MEAN];
const DOCILITY_SPREAD = 0.08;
function familySizeRange(familyId) {
  const b = FAMILIES[familyId].sizeBias;
  return { lo: Math.max(0.7, b - 3 * SIZE_SPREAD), hi: Math.min(1.5, b + 3 * SIZE_SPREAD) };
}
// Faixa de nascença da base (nível 1) de um atributo (v0.46): a do sorteio de antes (familyStatDef: lo a hi) subida
// até a perfeição média cair no meio dela (a média dos atributos não muda), sem passar do que deixa o teto no nível
// 100 (maxBase: aí só o mínimo sobe). { lo, hi, d }
const BIRTH_RANGES = {};   // (guardadas: os dados das raças não mudam com o jogo rodando)
function birthRange(familyId, k) {
  const key = familyId + '|' + k;
  if (BIRTH_RANGES[key]) return BIRTH_RANGES[key];
  const d = familyStatDef(familyId, k), mid = (d.lo + d.hi) / 2, M = PERFECTION_MEAN;
  const hi = Math.min(d.hi + (0.5 - M) * (d.hi - d.lo), d.maxBase);
  return (BIRTH_RANGES[key] = { lo: Math.min(hi, (mid - M * hi) / (1 - M)), hi, d });
}
// Faixa de cada atributo que a raça pode ter num nível, sem reforço de DNA: a base de nascença (birthRange) mais o
// crescimento por nível (GROWTH_RANGE), sempre até o teto; e as faixas de tamanho, peso, crescimento e docilidade.
function familyRanges(familyId, level) {
  const fam = FAMILIES[familyId];
  const L = clamp(Math.round(level || 1), 1, MAX_LEVEL);
  const out = {};
  for (const k of STAT_KEYS) {
    const { lo, hi, d } = birthRange(familyId, k);
    out[k] = { lo: Math.min(lo + d.growth * GROWTH_RANGE[0] * (L - 1), d.cap), hi: Math.min(hi + d.growth * GROWTH_RANGE[1] * (L - 1), d.cap), cap: d.cap };
  }
  const sz = familySizeRange(familyId);
  out.size = sz;
  out.weight = { lo: fam.baseWeight * sz.lo * sz.lo * 0.85, hi: fam.baseWeight * sz.hi * sz.hi * 1.15 };
  out.growth = { lo: GROWTH_RANGE[0], hi: GROWTH_RANGE[1] };
  out.docility = { lo: clamp(fam.docility - DOCILITY_SPREAD, 0.03, 0.9), hi: clamp(fam.docility + DOCILITY_SPREAD, 0.03, 0.9) };
  return out;
}

function generateMonster(opts = {}) {
  const rng = opts.rng || makeRng(randomSeed());
  const familyId = opts.family && FAMILIES[opts.family] ? opts.family : rng.pick(FAMILY_IDS);
  const fam = FAMILIES[familyId];

  const parts = {};
  for (const slot of ['body', 'head', 'arms', 'legs']) {
    const given = opts.parts && opts.parts[slot];
    parts[slot] = given != null ? given : rng.int(0, fam.parts[slot].length - 1);
  }
  let element = opts.element && ELEMENTS[opts.element] ? opts.element : null;
  if (!element && opts.biome) element = rng.weighted(biomeElementWeights(opts.biome, familyId));
  if (!element) element = rng.pick(ELEMENT_IDS);
  parts.special = fam.parts.special.findIndex((s) => s.element === element);

  const abilities = {
    basic: rng.pick(fam.parts.arms[parts.arms].pool),
    passive: rng.pick(fam.parts.body[parts.body].pool),
    special1: rng.pick(fam.parts.head[parts.head].pool),
    special2: rng.pick(fam.parts.legs[parts.legs].pool),
  };

  // atributos de nascença (v0.46): a nota de perfeição pelas chances do dono do jogo (birthStats); são os mesmos
  // sorteios de antes (um por atributo e o do crescimento), então o resto do nascimento não muda com a mesma semente
  const u = [];
  for (let i = 0; i <= STAT_KEYS.length; i++) u.push(rng());
  // (v0.51) a nota escolhida (presente da equipe): o primeiro número cai dentro da faixa dela; sem grade, nada muda
  if (opts.grade) u[0] = gradeRoll(opts.grade, u[0]);
  const { baseStats, growthMult } = birthStats(familyId, u);
  const sizeR = familySizeRange(familyId);
  const size = clamp(rng.normal(fam.sizeBias, SIZE_SPREAD), sizeR.lo, sizeR.hi);
  // "O tamanho influencia diretamente no peso"
  const weight = fam.baseWeight * size * size * rng.range(0.85, 1.15);

  // o traço natural (v0.43: um só; os outros dois espaços são dos traços de batalha, que se aprendem lutando)
  let traits;
  if (opts.traits && opts.traits.length) traits = opts.traits.slice(0, 1);
  else {
    traits = [rng.weighted(fam.traitWeights)];
    // (antes da v0.43 aqui se sorteava um segundo traço de personalidade: o sorteio continua, sem uso, para os monstros
    // gerados com a mesma semente continuarem iguais)
    if (rng.chance(0.3)) rng.weighted(fam.traitWeights);
  }

  const level = clamp(Math.round(opts.level || 1), 1, MAX_LEVEL);
  return {
    id: uid('m'),
    name: makeName(rng, familyId, element),
    family: familyId,
    element,
    parts,
    abilities,
    baseStats,
    growthMult,
    size: round2(size),
    weight: round1(weight),
    traits,
    docility: clamp(fam.docility + rng.range(-DOCILITY_SPREAD, DOCILITY_SPREAD), 0.03, 0.9),
    colors: rollColors(rng, fam),
    level,
    xp: 0,
    hpFrac: 1,
    ko: false,
    battles: 0,
    wins: 0,
  };
}

// Atributos no nível atual — sempre respeitando o teto da família.
// Reforço com DNA (mon.genes[k] = 1..5) multiplica o atributo, mas o teto continua valendo.
function computeStats(mon, level) {
  const L = level || mon.level;
  const g = mon.genes || null;
  const out = {};
  for (const k of STAT_KEYS) {
    const d = familyStatDef(mon.family, k);
    let v = mon.baseStats[k] + d.growth * (mon.growthMult || 1) * (L - 1);
    if (g && g[k] > 0) v *= 1 + GENE_STEP * Math.min(g[k], GENE_MAX);
    out[k] = Math.min(v, d.cap);
  }
  out.size = mon.size;
  out.weight = mon.weight;
  return out;
}

// Habilidades do monstro com o nível das partes (mon.partLv, 1 a 5 estrelas; ver PART_LV em js/data/items.js).
// Na 1ª estrela é o mesmo objeto de ABILITIES (lutas iguais); acima, uma cópia com mais poder, efeitos que
// duram mais, escudos e curas em % da vida maiores e menos custo de energia.
function leveledAbility(ab, lv) {
  if (!ab || !(lv > 1)) return ab;
  const s = Math.min(lv, PART_LV_MAX) - 1;
  const kp = 1 + PART_LV.power * s, ke = 1 + PART_LV.effect * s, kc = 1 - PART_LV.cost * s;
  const o = Object.assign({}, ab, { lv: s + 1 });
  if (ab.power) o.power = ab.power * kp;
  if (ab.shield) o.shield = ab.shield * kp;
  if (ab.tickHeal) o.tickHeal = ab.tickHeal * kp;
  if (ab.cost) o.cost = ab.cost * kc;
  for (const k of ['duration', 'shieldPct', 'healPct', 'lifesteal']) if (ab[k]) o[k] = ab[k] * ke;
  const scaleIn = (obj, keys, k) => { const c = Object.assign({}, obj); for (const x of keys) if (typeof c[x] === 'number') c[x] *= k; return c; };
  if (ab.apply) o.apply = scaleIn(ab.apply, ['dur', 'dur2', 'stun', 'healPct'], ke);
  if (ab.hit) o.hit = scaleIn(ab.hit, ['dur', 'dur2', 'stun', 'shieldPct', 'healAlly', 'selfDur', 'allyDur', 'allyShield', 'allyEnergy'], ke);
  if (ab.plague) o.plague = Object.assign({}, ab.plague, { dur: ab.plague.dur * ke, pct: ab.plague.pct * kp });
  if (ab.ground) o.ground = Object.assign({}, ab.ground, { dur: ab.ground.dur * ke });
  if (ab.webZone) o.webZone = Object.assign({}, ab.webZone, { dur: ab.webZone.dur * ke });
  return o;
}
// passiva: +6% por estrela nos números dela (os modificadores "sim/não" não mudam)
//  add = soma (0,12 de Defesa -> 0,1488 na 5ª) · mult = o bônus do multiplicador (1,15 -> 1,186)
//  down = o corte do multiplicador (recarga 0,7 -> 0,628) · period = intervalo (8 s -> 6,45 s)
const PASSIVE_LV_SCALE = {
  defAdd: 'add', edefAdd: 'add', markResist: 'add', regenPct: 'add', evadeProj: 'add', lowHpAtkSpd: 'add', lowHpDmg: 'add',
  hpMult: 'mult', weightMult: 'mult', thorns: 'add', elemMult: 'mult', statusDurMult: 'mult', regenMult: 'mult', reactionEnergy: 'add',
  lowHpCrit: 'add', chaseMove: 'add', ignorePhys: 'add', allyKoDmg: 'add', allyKoDef: 'add', moveMult: 'mult', evadeAdd: 'add',
  dodgeAdd: 'add', dodgeCd: 'down', reactionResist: 'add', auraEnergy: 'add', auraHeal: 'add', unstable: 'add', critAdd: 'add',
  rangeMult: 'mult', atkSpdMult: 'mult', ccReduce: 'add', propBonus: 'add', propUse: 'add', guard: 'add', guardDef: 'add',
  tauntAura: 'add', tauntPulse: 'period', healAura: 'add', healPower: 'add', koHeal: 'add', koEnergy: 'add', execute: 'add',
  farDmg: 'add', ccMult: 'mult', drainHit: 'add', lifesteal: 'add', rescueHeal: 'add', rescueCd: 'period', steps: 'add', packDmg: 'add', terrain: 'add',
};
function leveledPassive(ab, lv) {
  if (!ab || !ab.mods || !(lv > 1)) return ab;
  const k = 1 + PART_LV.passive * (Math.min(lv, PART_LV_MAX) - 1);
  const mods = Object.assign({}, ab.mods);
  for (const key in mods) {
    const v = mods[key], how = PASSIVE_LV_SCALE[key];
    if (typeof v !== 'number' || !how) continue;
    mods[key] = how === 'add' ? v * k : how === 'mult' ? 1 + (v - 1) * k : how === 'down' ? 1 - (1 - v) * k : v / k;
  }
  return Object.assign({}, ab, { mods, lv: Math.min(lv, PART_LV_MAX) });
}
// Chefe na luta de chefe (mon.boss): as habilidades do kit dele valem na versão de chefe (bossVersion, em
// js/data/bosses.js); docilizado, na versão equilibrada.
function monsterAbilities(mon) {
  const pick = (id) => { const ab = ABILITIES[id]; return mon.boss && ab && ab.bossVer ? bossVersion(ab) : ab; };
  return {
    basic: leveledAbility(pick(mon.abilities.basic), partLv(mon, 'arms')),
    passive: leveledPassive(pick(mon.abilities.passive), partLv(mon, 'body')),
    special1: leveledAbility(pick(mon.abilities.special1), partLv(mon, 'head')),
    special2: leveledAbility(pick(mon.abilities.special2), partLv(mon, 'legs')),
  };
}

// Função na equipe: sai da BUILD (as 4 habilidades, os traços e os reforços de DNA), não do corpo.
// Cada peça puxa para uma ou mais funções (BUILD_ROLE, TRAITS[].roles, GENE_ROLE); vale a maior soma.
// Pesos: habilidades 1 (ataque básico 0,8) e o traço natural 0,8 (dividido entre as funções dele).
const BUILD_SLOT_WEIGHT = { basic: 0.8, passive: 1, special1: 1, special2: 1 };
function roleScores(mon) {
  const sc = { tank: 0, support: 0, striker: 0, ranged: 0, controller: 0 };
  if (!mon || !mon.abilities) return sc;
  for (const slot in BUILD_SLOT_WEIGHT) {
    const r = BUILD_ROLE[mon.abilities[slot]];
    if (r) for (const k in r) sc[k] += r[k] * BUILD_SLOT_WEIGHT[slot];
  }
  {
    const t = TRAITS[(mon.traits || [])[0]];
    if (t && t.roles.length) for (const r of t.roles) sc[r] += 0.8 / t.roles.length;
  }
  if (mon.genes) for (const k in mon.genes) {
    const g = GENE_ROLE[k];
    if (g && mon.genes[k] > 0) for (const r in g) sc[r] += g[r] * Math.min(mon.genes[k], GENE_MAX);
  }
  return sc;
}
function monsterRole(mon) {
  if (!mon || !mon.abilities) return null;
  const sc = roleScores(mon);
  let best = null, bestV = 0;
  for (const r of ROLE_ORDER) if (sc[r] > bestV + 1e-9) { best = r; bestV = sc[r]; }
  return best;
}

// De onde vem a esquiva do monstro (vazio = não esquiva): passivas ágeis e especiais evasivas
// (DODGE_ABILITIES) e traços que esquivam (ai.dodge ou fx.evade). A velocidade ainda pesa na luta.
function dodgeSources(mon) {
  const out = [];
  if (!mon || !mon.abilities) return out;
  for (const slot of ['passive', 'special1', 'special2']) {
    const id = mon.abilities[slot];
    if (DODGE_ABILITIES.includes(id) && ABILITIES[id]) out.push(ABILITIES[id].name);
  }
  for (const tid of mon.traits || []) {
    const t = TRAITS[tid];
    if (t && ((t.ai && t.ai.dodge > 0) || (t.fx && t.fx.evade > 0))) out.push(t.name);
  }
  return out;
}

// Sinergia de uma equipe (a mesma conta do motor de batalha, para as telas):
// formação (funções diferentes), ressonância (elementos iguais) e ataques combinados possíveis.
function teamSynergy(mons) {
  const list = (mons || []).filter(Boolean);
  const roles = [...new Set(list.map(monsterRole).filter(Boolean))];
  const formation = list.length >= 2 ? formationOf(roles) : null;
  const counts = {};
  for (const m of list) counts[m.element] = (counts[m.element] || 0) + 1;
  const resonance = Object.keys(counts).filter((el) => counts[el] >= 2).map((el) => ({ element: el, trio: counts[el] >= 3 }));
  const els = Object.keys(counts);
  const combos = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) combos.push(comboKey(els[i], els[j]));
  const reactions = REACTIONS.filter((r) => els.includes(r.trigger) && els.some((e) => ELEMENTS[e].status === r.on && (e !== r.trigger))).map((r) => r.id);
  return { roles, formation, resonance, combos, reactions };
}

// Pesos de aparecimento com a raridade da família (RARITY[..].spawn): Criaturas Míticas e Deuses
// aparecem bem menos que o peso do mapa ou do local sozinho diria
function spawnWeights(weights) {
  const out = {};
  for (const f of Object.keys(weights || {})) {
    const fam = FAMILIES[f];
    if (!fam) continue;
    out[f] = weights[f] * ((RARITY[fam.rarity] && RARITY[fam.rarity].spawn) || 1);
  }
  return out;
}

// Troca o traço principal por um que combina com a função (como no Laboratório), se a família tiver
function withAffinityTrait(mon) {
  const role = monsterRole(mon);
  const fam = FAMILIES[mon.family];
  if (!role || !fam || hasAffinity(mon.traits, role)) return mon;
  const opts = Object.keys(fam.traitWeights).filter((t) => TRAITS[t] && TRAITS[t].roles.includes(role))
    .sort((a, b) => fam.traitWeights[b] - fam.traitWeights[a]);
  if (opts.length) mon.traits = [opts[0]];
  return mon;
}

// Nota de uma equipe para quem monta com estratégia: funções que se completam (Formação),
// traços que combinam com a função, reações, ataques combinados e ressonância
function teamPlanScore(team) {
  const syn = teamSynergy(team);
  let s = syn.formation === 'full' ? 4 : syn.formation === 'partial' ? 1.5 : 0;
  s += syn.roles.length * 0.5 + syn.reactions.length * 0.6 + syn.combos.length * 0.3 + syn.resonance.length * 0.4;
  for (const m of team) if (hasAffinity(m.traits, monsterRole(m))) s += 0.6;
  return s;
}

// Equipe montada com estratégia (treinadores das regiões avançadas): cada uma das n vagas sorteia
// `choices` candidatos com gen(i) e fica a combinação com a melhor nota. Com 1 candidato por vaga,
// é a equipe sorteada de sempre. Os sorteios seguem uma ordem fixa: mesmo rng, mesma equipe.
function planTeam(n, choices, gen) {
  const k = Math.max(1, choices | 0);
  const cands = [];
  for (let i = 0; i < n; i++) { const c = []; for (let j = 0; j < k; j++) c.push(gen(i)); cands.push(c); }
  if (k === 1) return cands.map((c) => c[0]);
  let best = null, bs = -Infinity;
  const total = Math.pow(k, n);
  for (let t = 0; t < total; t++) {
    let x = t;
    const team = cands.map((c) => { const m = c[x % k]; x = Math.floor(x / k); return m; });
    const sc = teamPlanScore(team);
    if (sc > bs) { bs = sc; best = team; }
  }
  return best;
}
// quantos candidatos por vaga o treinador compara, pelo nível de dificuldade da região (0 a 3)
const TRAINER_PLAN = [1, 3, 5, 8];

function partName(mon, slot) {
  // criatura única (chefe): partes com nome próprio, que não se trocam
  const bm = typeof bossModelOf === 'function' ? bossModelOf(mon) : null;
  if (bm) return bm.parts[slot] || '?';
  const fam = FAMILIES[mon.family];
  const p = fam.parts[slot][mon.parts[slot]];
  return p ? p.name : '?';
}

function docilityChance(mon) {
  return clamp(mon.docility - 0.002 * (mon.level - 1), 0.02, 0.95);
}
// Docilização pela diferença de nível (v0.34, só selvagens; chefe tem a regra dele): o selvagem comparado ao monstro de
// nível mais alto de quem lutou. No mesmo nível a chance vale ×1,6 e cada nível abaixo soma 0,1 (até ×2,2); cada nível
// acima corta pela metade (1 acima ×0,8, 2 acima ×0,4, 3 acima ×0,2...): docilizar monstro de nível mais alto que a
// equipe para pular etapas fica bem difícil.
const TAME_LEVEL = { same: 1.6, perBelow: 0.1, max: 2.2, perAbove: 0.5 };
function tameLevelMult(wildLevel, topLevel) {
  const d = (wildLevel || 1) - (topLevel || 1);
  return d <= 0 ? Math.min(TAME_LEVEL.max, TAME_LEVEL.same + TAME_LEVEL.perBelow * -d) : TAME_LEVEL.same * Math.pow(TAME_LEVEL.perAbove, d);
}
// Nível máximo de docilização (v0.36, pedido do dono do jogo): monstro vencido acima dele (o abismo do Vazio vai ao 100)
// vem nesse nível, com a XP zerada e os atributos desse nível (computeStats sai do nível): do 91 em diante, só subindo
// com XP. Vale para selvagens, bandos e chefes; a chance de docilizar continua a do nível de verdade (tameChance)
const CAPTURE_MAX_LEVEL = 90;
const capturedLevel = (level) => Math.max(1, Math.min(Math.round(level || 1), CAPTURE_MAX_LEVEL));
// Trava das trocas (v0.46, pedido do dono do jogo: "um jogador jamais poderá receber ou entregar um monstro que seja
// de 5 ou mais níveis maior que o seu monstro de maior nível já capturado de forma natural, sem trocas, apenas
// utilizando poções"). m.caught marca o monstro que o dono de agora docilizou com poção (selvagem, chefe ou caçada);
// a troca e o Mercado tiram a marca de quem recebe. Vale na troca e no Mercado, para quem entrega e para quem recebe.
const TRADE_LEVEL_GAP = 5;
// o nível do maior monstro que o jogador docilizou ele mesmo (0 se nenhum)
function caughtTop(p) {
  let top = 0;
  const ms = (p && p.monsters) || {};
  for (const id of Object.keys(ms)) { const m = ms[id]; if (m && m.caught && m.level > top) top = m.level; }
  return top;
}
// o nível mais alto de monstro que ele pode receber ou entregar
const tradeLevelMax = (p) => caughtTop(p) + TRADE_LEVEL_GAP - 1;
// a chance final de docilizar um selvagem (o servidor sorteia com ela; a tela mostra a mesma conta): docilidade do monstro
// × diferença de nível × eficácia da poção × (1 + joias, montaria e petisco), até 99%
function tameChance(wild, topLevel, efficacy, bonus) {
  return Math.min(0.99, docilityChance(wild) * tameLevelMult(wild.level, topLevel) * efficacy * (1 + (bonus || 0)));
}
// docilizou? A poção garantida (sure, v0.40: só da Loja de Cristais) não depende de sorte; as outras, o sorteio do
// servidor (roll em [0, 1)) contra a chance. Vale para selvagens e chefes
function tameSucceeds(potion, chance, roll) {
  return !!(potion && potion.sure) || roll < chance;
}

// ---------- Experiência ----------
// XP de cada monstro da equipe de 3 ao vencer um Alfa deste nível (a unidade da curva de XP)
function alphaWinXp(level) { return xpShare(xpForEnemy(level) * ECONOMY.wildAlphaMult, 3); }
// vitórias por nível (ECONOMY.xpCurve.wins: reta entre os pontos [nível, vitórias])
function xpWinsAt(level) {
  const k = ECONOMY.xpCurve.wins;
  if (level <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (level <= k[i][0]) { const [a, wa] = k[i - 1], [b, wb] = k[i]; return wa + (wb - wa) * (level - a) / (b - a); }
  }
  return k[k.length - 1][1];
}
// XP para passar do nível L ao seguinte (v0.36): vitórias por nível x a XP de uma vitória contra um Alfa do mesmo nível
// com a equipe de 3. Os primeiros níveis passam em poucas vitórias; do 90 em diante, muito farm (tools/sim-ritmo.js)
function xpToNext(level) {
  if (level >= MAX_LEVEL) return Infinity;
  return Math.max(1, Math.round(xpWinsAt(level) * alphaWinXp(level)));
}

function addXp(mon, amount) {
  const before = mon.level;
  if (mon.level >= MAX_LEVEL) return { levelsGained: 0 };
  mon.xp += Math.round(amount);
  while (mon.level < MAX_LEVEL && mon.xp >= xpToNext(mon.level)) {
    mon.xp -= xpToNext(mon.level);
    mon.level += 1;
  }
  if (mon.level >= MAX_LEVEL) mon.xp = 0;
  return { levelsGained: mon.level - before };
}

// Divide XP entre participantes: cada monstro além do primeiro soma ECONOMY.xpSplit (levar menos
// monstros = um pouco mais de XP para cada; sozinho 100%, 2: 81% cada, 3: 75% cada)
function xpShare(total, participants) {
  const n = Math.max(1, participants || 1);
  return total * (1 + ECONOMY.xpSplit * (n - 1)) / n;
}

// ---------- Mutação ----------
// Troca a parte; a habilidade dela é a escolhida (ability, do leque da nova parte) ou, sem escolha, sorteada.
function mutatePart(mon, slot, idx, rng, ability) {
  const fam = FAMILIES[mon.family];
  if (!fam.parts[slot] || !fam.parts[slot][idx]) return false;
  mon.parts[slot] = idx;
  if (slot === 'special') {
    mon.element = fam.parts.special[idx].element;
  } else {
    const abSlot = SLOT_ABILITY[slot];
    const pool = fam.parts[slot][idx].pool;
    mon.abilities[abSlot] = ability && pool.includes(ability) ? ability : (rng || makeRng(randomSeed())).pick(pool);
  }
  return true;
}
// funções-chave que o monstro cobre com as habilidades que usa agora (para a ficha, o painel do chefe e a luta de chefe)
function monsterKeys(mon) {
  const out = [];
  if (!mon || !mon.abilities) return out;
  for (const id of Object.values(mon.abilities)) for (const k of abilityKeys(id)) if (!out.includes(k)) out.push(k);
  return KEY_IDS.filter((k) => out.includes(k));
}
// habilidade fora do leque da parte (monstro salvo antes dos leques da v0.16): troca pela do leque que mais puxa para
// a função atual do monstro (criatura única de chefe não muda). Devolve quantas trocou.
// habilidade que saiu de um leque e deixou uma sucessora no lugar (v0.42: a Canção Serena da Cabeça Martelo dos peixes
// virou o Purificar): o monstro salvo fica com a sucessora
const ABILITY_SUCCESSOR = { soothingSong: 'purify' };
function fitPools(mon) {
  if (!mon || !mon.abilities || !mon.parts || mon.model) return 0;
  const role = monsterRole(mon);
  let n = 0;
  for (const slot of ['body', 'head', 'arms', 'legs']) {
    const key = SLOT_ABILITY[slot], pool = partPool(mon, slot);
    if (!pool.length || pool.includes(mon.abilities[key])) continue;
    // habilidade que virou versão de raça (v0.17): fica a versão da mesma habilidade
    const base = abilityBaseId(mon.abilities[key]);
    const own = typeof raceAbility === 'function' ? raceAbility(base, mon.family) : null;
    if (own && pool.includes(own)) { mon.abilities[key] = own; n++; continue; }
    const succ = ABILITY_SUCCESSOR[base] && (typeof raceAbility === 'function' ? raceAbility(ABILITY_SUCCESSOR[base], mon.family) : ABILITY_SUCCESSOR[base]);
    if (succ && pool.includes(succ)) { mon.abilities[key] = succ; n++; continue; }
    let best = pool[0], bv = -1;
    for (const a of pool) { const v = (BUILD_ROLE[a] || {})[role] || 0; if (v > bv) { bv = v; best = a; } }
    mon.abilities[key] = best;
    n++;
  }
  return n;
}
// Leque da parte atual de um espaço do corpo (body, head, arms, legs): as habilidades que o monstro pode escolher ali
function partPool(mon, slot) {
  // criatura única (chefe): o leque de cada parte é só a habilidade do kit dela
  if (typeof bossModelOf === 'function' && bossModelOf(mon)) { const ab = SLOT_ABILITY[slot] && mon.abilities ? mon.abilities[SLOT_ABILITY[slot]] : null; return ab ? [ab] : []; }
  const fam = mon && FAMILIES[mon.family];
  const p = fam && fam.parts[slot] && mon.parts ? fam.parts[slot][mon.parts[slot]] : null;
  return p ? p.pool.slice() : [];
}

// ---------- Encontros ----------
function generateWild(biomeId, rng) {
  rng = rng || makeRng(randomSeed());
  const b = BIOMES[biomeId];
  const family = rng.weighted(spawnWeights(b.spawns));
  const level = rng.int(b.levels[0], b.levels[1]);
  return generateMonster({ family, level, biome: biomeId, rng });
}

// Bandos selvagens: de 3 a 6 monstros da mesma família, com um líder (o primeiro).
// Nome coletivo por família (Criaturas Míticas e Deuses não andam em bando).
const PACK_NAMES = { fish: 'Cardume', bird: 'Revoada', reptile: 'Ninhada', canine: 'Matilha', feline: 'Clã', ghost: 'Legião', aberration: 'Enxame', elemental: 'Aglomerado', humanoid: 'Tribo' };
const PACK_SIZES = { 3: 40, 4: 30, 5: 20, 6: 10 };
function packSize(rng) { return +rng.weighted(PACK_SIZES); }
// o líder no nível sorteado; os outros no mesmo nível ou um abaixo
function generatePack(opts) {
  const rng = opts.rng || makeRng(randomSeed());
  const n = clamp(Math.round(opts.n || packSize(rng)), 3, 6);
  const out = [];
  for (let i = 0; i < n; i++) {
    const level = i === 0 ? opts.level : Math.max(1, opts.level - rng.int(0, 1));
    out.push(generateMonster({ family: opts.family, level, biome: opts.biome, rng }));
  }
  return out;
}

function trainerInfo(biomeId, idx) {
  const seed = hashString('trainer:' + biomeId + ':' + idx);
  const rng = makeRng(seed);
  const b = BIOMES[biomeId];
  const [name, gender] = rng.pick(TRAINER_NAMES);
  const titles = rng.pick(TRAINER_TITLES[biomeId] || [['Treinador', 'Treinadora']]);
  const title = gender === 'f' ? titles[1] : titles[0];
  const size = idx === 0 ? rng.int(1, 2) : idx === 1 ? 2 : 3;
  const [lo, hi] = b.levels;
  const lvlLo = idx === 2 ? Math.max(lo, hi - 2) : lo + idx;
  const lvlHi = idx === 2 ? hi : Math.min(hi, lo + 2 + idx * 2);
  return { id: biomeId + ':' + idx, seed, title, name, fullName: title + ' ' + name, size, levels: [lvlLo, lvlHi], leader: idx === 2, colorSeed: rng.int(0, 9999) };
}

function generateTrainerTeam(biomeId, idx) {
  const info = trainerInfo(biomeId, idx);
  const rng = makeRng(info.seed ^ 0x5bd1e995);
  const b = BIOMES[biomeId];
  // nas regiões avançadas (e com o líder) o treinador escolhe a equipe com estratégia
  const tier = Math.min(3, regionTier(biomeId) + (info.leader ? 1 : 0));
  return planTeam(info.size, TRAINER_PLAN[tier], () => {
    const family = rng.weighted(spawnWeights(b.spawns));
    const level = rng.int(info.levels[0], info.levels[1]);
    const m = generateMonster({ family, level, biome: biomeId, rng });
    return tier >= 2 ? withAffinityTrait(m) : m;
  });
}

// ---------- Perfeição (v0.45) ----------
// Pedido do dono do jogo: "um indicador de perfeição para mostrar o quão próximo dos atributos máximos um monstro é",
// para decidir se vale docilizar o monstro que acabou de ser vencido ou libertar um da reserva. É a média de quão
// perto do máximo da raça cada atributo chega no nível 100, sem DNA: o sorteio de nascença (a base de cada atributo,
// birthRange, e o crescimento, GROWTH_RANGE). Não muda com o nível nem com o Laboratório. As notas e as chances de
// cada uma (v0.46) ficam em PERFECTION_GRADES, no começo deste arquivo (o teste confere as proporções).
// de 0 a 1: onde fica no nível 100 (sem DNA) o atributo de base b e crescimento g, entre o mínimo e o máximo da raça
// (r: birthRange). Com tudo no máximo (b = r.hi, g = GROWTH_RANGE[1]) dá exatamente 1.
function potentialAt(r, b, g) {
  const d = r.d, L = MAX_LEVEL;
  const lo = Math.min(r.lo + d.growth * GROWTH_RANGE[0] * (L - 1), d.cap);
  const hi = Math.min(r.hi + d.growth * GROWTH_RANGE[1] * (L - 1), d.cap);
  const v = Math.min(b + d.growth * g * (L - 1), d.cap);
  return hi > lo ? clamp((v - lo) / (hi - lo), 0, 1) : 1;
}
// de 0 a 1: onde o atributo k deste monstro fica, no nível 100 e sem DNA, entre o mínimo e o máximo da raça
function statPotential(mon, k) {
  return potentialAt(birthRange(mon.family, k), (mon.baseStats && mon.baseStats[k]) || 0, mon.growthMult || 1);
}
// { pct: 0 a 100, grade: um de PERFECTION_GRADES, stats: { atributo: 0 a 1 } }. 100% (SS) só com tudo no máximo da
// raça; fora isso, no máximo 99% (S), arredondado para baixo (a nota nunca passa da faixa em que o monstro nasceu)
function monsterPerfection(mon) {
  const stats = {};
  let sum = 0, all = true;
  for (const k of STAT_KEYS) { stats[k] = statPotential(mon, k); sum += stats[k]; if (stats[k] < 1 - 1e-9) all = false; }
  const pct = all ? 100 : Math.min(99, Math.floor(sum / STAT_KEYS.length * 100 + 1e-7));
  return { pct, grade: PERFECTION_GRADES.find((g) => pct >= g.min), stats };
}
// quanto cada atributo pode nascer acima ou abaixo da perfeição do monstro (antes de apertar para caber de 0 a 1)
const BIRTH_SPREAD = 0.2;
// o primeiro número do sorteio de nascença (birthStats) que cai na nota pedida: r (de 0 a 1) diz onde, dentro da faixa
// de chance dela (v0.51, os monstros de presente da equipe)
function gradeRoll(gradeId, r) {
  let acc = 0;
  for (let i = PERFECTION_GRADES.length - 1; i >= 0; i--) {   // a mesma ordem de birthStats: da mais comum à mais rara
    const g = PERFECTION_GRADES[i];
    if (g.id === gradeId) return acc + g.odds * Math.min(Math.max(r, 0), 1) * 0.999;
    acc += g.odds;
  }
  return r;
}
// Atributos de nascença (v0.46): a nota pelas chances de PERFECTION_GRADES, a perfeição dentro da faixa dela e a
// base de cada atributo e o crescimento que dão exatamente essa perfeição. u: STAT_KEYS.length + 1 números de 0 a 1
// (o primeiro escolhe a nota e a perfeição; os outros, quanto cada atributo fica acima ou abaixo dela).
// { baseStats, growthMult, grade }
function birthStats(familyId, u) {
  let acc = 0, g = PERFECTION_GRADES[0], v = 0.5;
  for (let i = PERFECTION_GRADES.length - 1; i >= 0; i--) {   // da mais comum (D) à mais rara (SS)
    const gr = PERFECTION_GRADES[i];
    if (u[0] < acc + gr.odds || i === 0) { g = gr; v = clamp((u[0] - acc) / gr.odds, 0, 1); break; }
    acc += gr.odds;
  }
  const R = STAT_KEYS.map((k) => birthRange(familyId, k));
  const baseStats = {};
  if (g.min >= 100) {   // SS: tudo no máximo da raça
    STAT_KEYS.forEach((k, i) => { baseStats[k] = R[i].hi; });
    return { baseStats, growthMult: GROWTH_RANGE[1], grade: g.id };
  }
  // a perfeição dentro da faixa da nota, longe das bordas (a % mostrada nunca cai na nota do lado)
  const T = (g.min + (g.max - g.min) * (0.005 + 0.99 * v)) / 100;
  // cada atributo um pouco acima ou abaixo dela: desvios de soma zero, apertados para caber de 0 a 1
  const dev = STAT_KEYS.map((k, i) => (u[i + 1] * 2 - 1) * BIRTH_SPREAD);
  const avg = dev.reduce((s, x) => s + x, 0) / dev.length;
  let up = 0, down = 0;
  for (let i = 0; i < dev.length; i++) { dev[i] -= avg; up = Math.max(up, dev[i]); down = Math.max(down, -dev[i]); }
  const sq = Math.min(1, up > 0 ? (1 - T) / up : 1, down > 0 ? T / down : 1);
  const want = dev.map((x) => T + x * sq);
  // a base de cada atributo vai aonde ele foi sorteado e o crescimento, aonde a perfeição foi; os tetos da raça
  // cortam, então tudo desliza junto (delta) até a média dar exatamente a perfeição sorteada (busca binária)
  // (a conta de potentialAt com as faixas de cada atributo no nível 100 calculadas uma vez só)
  const n = STAT_KEYS.length, L1 = MAX_LEVEL - 1, G0 = GROWTH_RANGE[0], G1 = GROWTH_RANGE[1];
  const P = R.map((r) => {
    const d = r.d, lo = Math.min(r.lo + d.growth * G0 * L1, d.cap), hi = Math.min(r.hi + d.growth * G1 * L1, d.cap);
    return { blo: r.lo, bhi: r.hi, gk: d.growth, cap: d.cap, lo, span: hi - lo };
  });
  const at = (q, lo, hi) => (q >= 1 ? hi : q <= 0 ? lo : lo + q * (hi - lo));
  const avgAt = (delta) => {
    const gm = at(T + delta, G0, G1);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const c = P[i], b = at(want[i] + delta, c.blo, c.bhi);
      sum += c.span > 0 ? clamp((Math.min(b + c.gk * gm * L1, c.cap) - c.lo) / c.span, 0, 1) : 1;
    }
    return sum / n;
  };
  let a = -1, b = 1;
  for (let it = 0; it < 48; it++) { const m = (a + b) / 2; if (avgAt(m) < T) a = m; else b = m; }
  const delta = (a + b) / 2;
  STAT_KEYS.forEach((k, i) => { baseStats[k] = at(want[i] + delta, P[i].blo, P[i].bhi); });
  return { baseStats, growthMult: at(T + delta, G0, G1), grade: g.id };
}

// Poder aproximado (só para exibição)
function monsterRating(mon) {
  const s = computeStats(mon);
  return Math.round(s.hp * 0.15 + (s.str + s.elem) * 0.9 + s.atkSpd * 25 + s.moveSpd * 0.3 + s.enRegen * 2 + (s.def + s.edef) * 60 + s.crit * 80);
}
