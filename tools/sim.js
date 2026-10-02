// =============================================================
// Simulador headless do Beast Arena (Node).
// Carrega os scripts do jogo (sem DOM) e roda batalhas aleatórias
// para verificar erros, valores inválidos e balanceamento.
//
// Uso:  node tools/sim.js [numBatalhas] [nível]
// =============================================================
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = [
  'js/util.js',
  'js/data/elements.js',
  'js/data/traits.js',
  'js/data/abilities.js',
  'js/data/families.js',
  'js/data/racial.js',
  'js/data/biomes.js',
  'js/data/items.js',
  'js/monster.js',
  'js/battle.js',
];
for (const f of FILES) {
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
}

const N = parseInt(process.argv[2] || '300', 10);
const LEVEL = parseInt(process.argv[3] || '8', 10);

const errors = [];
const invalid = [];
let timeouts = 0;
let totalTime = 0;
const famWins = {}, famGames = {};
const traitWins = {}, traitGames = {};
const reactions = {};
const abilityUses = {};
let crits = 0, joints = 0, dodges = 0, props = 0, kos = 0;

function checkFighter(b, f, where) {
  for (const k of ['x', 'y', 'hp', 'energy', 'kx', 'ky', 'vx', 'vy']) {
    if (!Number.isFinite(f[k])) invalid.push(`${where}: ${f.name}.${k}=${f[k]} (seed ${b.seed})`);
  }
}

const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const seed = (i * 2654435761) >>> 0;
  const rng = makeRng(seed);
  const biome = rng.pick(BIOME_IDS);
  const sizeA = rng.int(1, 3), sizeB = rng.int(1, 3);
  const teamA = [], teamB = [];
  for (let k = 0; k < sizeA; k++) teamA.push(generateMonster({ level: LEVEL, rng }));
  for (let k = 0; k < sizeB; k++) teamB.push(generateMonster({ level: LEVEL, rng }));
  const bonds = {};
  if (sizeA >= 2 && rng.chance(0.5)) {
    const key = teamA[0].id < teamA[1].id ? teamA[0].id + '|' + teamA[1].id : teamA[1].id + '|' + teamA[0].id;
    bonds[key] = rng.pick(['companions', 'lovers']);
  }
  let b;
  try {
    b = new Battle({ teamA, teamB, biome, seed, headless: true, introTime: 0, bonds });
    let steps = 0;
    const limit = Math.ceil((MAX_FIGHT_TIME + 5) / SIM_DT);
    while (b.state !== 'ended' && steps < limit) {
      b.update(SIM_DT);
      steps++;
      if (steps % 60 === 0) for (const f of b.fighters) checkFighter(b, f, 't=' + b.fightTime.toFixed(1));
    }
    if (b.state !== 'ended') throw new Error('batalha não terminou');
  } catch (e) {
    errors.push(`seed ${seed} biome ${biome}: ${e.stack.split('\n').slice(0, 4).join(' | ')}`);
    continue;
  }
  if (b.endReason === 'time') timeouts++;
  totalTime += b.fightTime;
  for (const f of b.realFighters()) {
    const fam = f.family;
    famGames[fam] = (famGames[fam] || 0) + 1;
    if (f.side === b.winner) famWins[fam] = (famWins[fam] || 0) + 1;
    const tr = f.traits[0];
    traitGames[tr] = (traitGames[tr] || 0) + 1;
    if (f.side === b.winner) traitWins[tr] = (traitWins[tr] || 0) + 1;
  }
  for (const k in b.stats.reactions) reactions[k] = (reactions[k] || 0) + b.stats.reactions[k];
  for (const k in b.stats.abilityUses) abilityUses[k] = (abilityUses[k] || 0) + b.stats.abilityUses[k];
  crits += b.stats.crits; joints += b.stats.joint; dodges += b.stats.dodges; props += b.stats.propUses; kos += b.stats.kos;
}
const ms = Date.now() - t0;

console.log(`\n=== ${N} batalhas (nível ${LEVEL}) em ${ms} ms ===`);
console.log(`Erros: ${errors.length}   Valores inválidos: ${invalid.length}   Tempo esgotado: ${timeouts}`);
errors.slice(0, 10).forEach((e) => console.log('  ERRO ' + e));
invalid.slice(0, 10).forEach((e) => console.log('  INVÁLIDO ' + e));
const done = N - errors.length;
console.log(`Duração média: ${(totalTime / Math.max(1, done)).toFixed(1)} s`);
console.log(`Por batalha -> críticos ${(crits / done).toFixed(1)}, ataques conjuntos ${(joints / done).toFixed(2)}, esquivas ${(dodges / done).toFixed(1)}, usos de cenário ${(props / done).toFixed(2)}, nocautes ${(kos / done).toFixed(1)}`);
console.log('Reações:', JSON.stringify(reactions));
console.log('\nVitórias por família:');
for (const k of Object.keys(famGames).sort()) console.log(`  ${k.padEnd(11)} ${String(famGames[k]).padStart(4)} lutas  ${((famWins[k] || 0) / famGames[k] * 100).toFixed(0)}%`);
console.log('Vitórias por traço principal:');
for (const k of Object.keys(traitGames).sort()) console.log(`  ${k.padEnd(11)} ${String(traitGames[k]).padStart(4)} lutas  ${((traitWins[k] || 0) / traitGames[k] * 100).toFixed(0)}%`);
const unused = Object.keys(ABILITIES).filter((id) => ABILITIES[id].slot !== 'passive' && !abilityUses[id]);
console.log('\nHabilidades nunca usadas:', unused.length ? unused.join(', ') : 'nenhuma');
const top = Object.entries(abilityUses).sort((a, b) => b[1] - a[1]);
console.log('Usos por habilidade:', top.map(([k, v]) => `${k}:${v}`).join('  '));
process.exitCode = errors.length || invalid.length ? 1 : 0;
