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
  return FAMILIES[mon.family].name + ' de ' + ELEMENTS[mon.element].name;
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

  const baseStats = {};
  for (const k of STAT_KEYS) {
    const d = familyStatDef(familyId, k);
    baseStats[k] = rng.range(d.lo, d.hi);
  }
  const growthMult = rng.range(0.9, 1.1);
  const size = clamp(rng.normal(fam.sizeBias, 0.12), 0.7, 1.5);
  // "O tamanho influencia diretamente no peso"
  const weight = fam.baseWeight * size * size * rng.range(0.85, 1.15);

  let traits;
  if (opts.traits && opts.traits.length) traits = opts.traits.slice(0, 2);
  else {
    traits = [rng.weighted(fam.traitWeights)];
    if (rng.chance(0.3)) {
      const t2 = rng.weighted(fam.traitWeights);
      if (t2 && t2 !== traits[0]) traits.push(t2);
    }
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
    docility: clamp(fam.docility + rng.range(-0.08, 0.08), 0.03, 0.9),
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

// Habilidades do monstro. Aprimoradas com DNA (mon.abRanks[slot] = 1..3) viram uma cópia com mais
// poder e menos custo de energia; sem aprimoramento é o mesmo objeto de ABILITIES (lutas iguais).
function rankedAbility(ab, rank) {
  if (!ab || !(rank > 0)) return ab;
  const r = Math.min(rank, AB_RANK_MAX);
  return Object.assign({}, ab, {
    power: ab.power ? ab.power * (1 + AB_RANK_POWER * r) : ab.power,
    cost: ab.cost ? ab.cost * (1 - AB_RANK_COST * r) : ab.cost,
    rank: r,
  });
}
function monsterAbilities(mon) {
  const rk = mon.abRanks || null;
  return {
    basic: rankedAbility(ABILITIES[mon.abilities.basic], rk && rk.basic),
    passive: ABILITIES[mon.abilities.passive],
    special1: rankedAbility(ABILITIES[mon.abilities.special1], rk && rk.special1),
    special2: rankedAbility(ABILITIES[mon.abilities.special2], rk && rk.special2),
  };
}

// Função na equipe: sai da BUILD (as 4 habilidades, os traços e os reforços de DNA), não do corpo.
// Cada peça puxa para uma ou mais funções (BUILD_ROLE, TRAITS[].roles, GENE_ROLE); vale a maior soma.
// Pesos: habilidades 1 (ataque básico 0,8), traço principal 0,8 e segundo 0,4 (divididos entre as funções dele).
const BUILD_SLOT_WEIGHT = { basic: 0.8, passive: 1, special1: 1, special2: 1 };
function roleScores(mon) {
  const sc = { tank: 0, support: 0, striker: 0, ranged: 0, controller: 0 };
  if (!mon || !mon.abilities) return sc;
  for (const slot in BUILD_SLOT_WEIGHT) {
    const r = BUILD_ROLE[mon.abilities[slot]];
    if (r) for (const k in r) sc[k] += r[k] * BUILD_SLOT_WEIGHT[slot];
  }
  (mon.traits || []).forEach((tid, i) => {
    const t = TRAITS[tid];
    if (!t || !t.roles.length) return;
    const w = (i === 0 ? 0.8 : 0.4) / t.roles.length;
    for (const r of t.roles) sc[r] += w;
  });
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
  if (opts.length) mon.traits = [opts[0]].concat(mon.traits.filter((t) => t !== opts[0]).slice(0, 1));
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
  const fam = FAMILIES[mon.family];
  const p = fam.parts[slot][mon.parts[slot]];
  return p ? p.name : '?';
}

function docilityChance(mon) {
  return clamp(mon.docility - 0.002 * (mon.level - 1), 0.02, 0.95);
}

// ---------- Experiência ----------
// XP para passar do nível L ao seguinte: mult x L^exp + add (ECONOMY.xpCurve; ver tools/sim-economia.js)
function xpToNext(level) {
  if (level >= MAX_LEVEL) return Infinity;
  const c = ECONOMY.xpCurve;
  return Math.round(c.mult * Math.pow(level, c.exp) + c.add);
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

// Divide XP entre participantes (levar menos monstros = mais XP para cada)
function xpShare(total, participants) {
  return total * 1.4 / (participants + 0.4);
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
// Leque da parte atual de um espaço do corpo (body, head, arms, legs): as habilidades que o monstro pode escolher ali
function partPool(mon, slot) {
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

// Poder aproximado (só para exibição)
function monsterRating(mon) {
  const s = computeStats(mon);
  return Math.round(s.hp * 0.15 + (s.str + s.elem) * 0.9 + s.atkSpd * 25 + s.moveSpd * 0.3 + s.enRegen * 2 + (s.def + s.edef) * 60 + s.crit * 80);
}
