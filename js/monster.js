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
function mutatePart(mon, slot, idx, rng) {
  rng = rng || makeRng(randomSeed());
  const fam = FAMILIES[mon.family];
  if (!fam.parts[slot] || !fam.parts[slot][idx]) return false;
  mon.parts[slot] = idx;
  if (slot === 'special') {
    mon.element = fam.parts.special[idx].element;
  } else {
    const abSlot = SLOT_ABILITY[slot];
    mon.abilities[abSlot] = rng.pick(fam.parts[slot][idx].pool);
  }
  return true;
}

// ---------- Encontros ----------
function generateWild(biomeId, rng) {
  rng = rng || makeRng(randomSeed());
  const b = BIOMES[biomeId];
  const family = rng.weighted(b.spawns);
  const level = rng.int(b.levels[0], b.levels[1]);
  return generateMonster({ family, level, biome: biomeId, rng });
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
  const team = [];
  for (let i = 0; i < info.size; i++) {
    const family = rng.weighted(b.spawns);
    const level = rng.int(info.levels[0], info.levels[1]);
    team.push(generateMonster({ family, level, biome: biomeId, rng }));
  }
  return team;
}

// Poder aproximado (só para exibição)
function monsterRating(mon) {
  const s = computeStats(mon);
  return Math.round(s.hp * 0.15 + (s.str + s.elem) * 0.9 + s.atkSpd * 25 + s.moveSpd * 0.3 + s.enRegen * 2 + (s.def + s.edef) * 60 + s.crit * 80);
}
