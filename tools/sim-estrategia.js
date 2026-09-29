// =============================================================
// Simulador de estratégia: confere se planejar a equipe vale mais
// que subir de nível, se o Alfa (selvagem) vale por 3 monstros e se
// a tática da IA faz diferença.
//
//  - planejada: escolhida de uma coleção de monstros do mesmo nível
//    (funções diferentes, traço principal com afinidade — trocado no
//    Laboratório —, elementos que reagem ou ressoam)
//  - sem plano: 3 monstros sorteados, como vieram
//  - mal planejada: só dano (sem tanque nem suporte) e traços que não
//    combinam com a função
//
// Alvos usados na calibração (medido na v0.11, nível 20, 200 lutas por caso):
//   planejada x sem plano do mesmo nível ............ 75% ou mais        (77%)
//   planejada x sem plano com +10 níveis ............ 55% ou mais        (59%)
//   planejada x mal planejada com +10 níveis ........ 70% ou mais        (73%)
//   planejada x mal planejada com +20 níveis ........ 50–65% (o nível ainda conta) (63%)
//   referência: sem plano x sem plano com +10 níveis: quem tem mais nível vence ~65% (67%)
//   Alfa x 3 monstros sem plano (dificuldade em curva: cai com o nível do Alfa)
//        nível 0 ~55–60% · nível 2 ~45–50% · nível 3 ~35–40%       (59% · 49% · 35%)
//   Alfa x 3 monstros planejados .................... 80%+ no nível 0 e ~60–65% no 3 (85% · 63% · 64%)
//   Alfa x 1 monstro ................................ 5% ou menos        (1–2%)
//   tática 3 x tática 0 (mesmas equipes) ............ 60% ou mais        (60%)
//
// Uso:  node tools/sim-estrategia.js [lutas por caso] [nível]
// =============================================================
'use strict';
const { loadShared } = require('../server/shared');

const G = loadShared();
const args = process.argv.slice(2);
const N = +(args[0] || 200);
const LEVEL = +(args[1] || 20);
const BIOMES = ['forest', 'river', 'swamp', 'mountain', 'plains', 'volcano'].filter((b) => G.BIOMES[b]);
const clone = (x) => JSON.parse(JSON.stringify(x));

function randomMon(rng, level) {
  const m = G.generateMonster({ level, rng, family: rng.pick(['fish', 'bird', 'reptile', 'canine', 'feline', 'ghost', 'aberration', 'elemental', 'humanoid']) });
  m.id = 'm' + Math.floor(rng() * 1e9);
  return m;
}
// traço principal trocado para um com afinidade com a função (como no Laboratório)
function withAffinity(m) {
  const role = G.monsterRole(m);
  const allowed = Object.keys(G.FAMILIES[m.family].traitWeights).filter((t) => G.TRAITS[t] && G.TRAITS[t].roles.includes(role));
  if (allowed.length && !G.hasAffinity(m.traits, role)) {
    allowed.sort((a, b) => (G.FAMILIES[m.family].traitWeights[b] || 0) - (G.FAMILIES[m.family].traitWeights[a] || 0));
    m.traits = [allowed[0]].concat(m.traits.filter((t) => t !== allowed[0]).slice(0, 1));
  }
  return m;
}
function teamScore(team) {
  const syn = G.teamSynergy(team);
  let s = 0;
  const roles = syn.roles;
  if (roles.includes('tank')) s += 2;
  if (roles.includes('support')) s += 2;
  if (roles.some((r) => r === 'striker' || r === 'ranged')) s += 1.5;
  if (syn.formation === 'full') s += 2; else if (syn.formation === 'partial') s += 0.8;
  s += syn.reactions.length * 0.6 + syn.combos.length * 0.4 + syn.resonance.length * 0.5;
  for (const m of team) s += G.monsterRating(m) / 400;
  return s;
}
function plannedTeam(rng, level, pool = 12) {
  const list = Array.from({ length: pool }, () => withAffinity(randomMon(rng, level)));
  let best = null, bs = -1e9;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) for (let k = j + 1; k < list.length; k++) {
    const t = [list[i], list[j], list[k]];
    const s = teamScore(t);
    if (s > bs) { bs = s; best = t; }
  }
  return best.map(clone);
}
function randomTeam(rng, level, n = 3) { return Array.from({ length: n }, () => randomMon(rng, level)); }
// só dano e traço principal sem afinidade
function badTeam(rng, level) {
  const out = [];
  while (out.length < 3) {
    const m = randomMon(rng, level);
    const role = G.monsterRole(m);
    if (role === 'tank' || role === 'support') continue;
    const bad = Object.keys(G.FAMILIES[m.family].traitWeights).filter((t) => G.TRAITS[t] && !G.TRAITS[t].roles.includes(role));
    if (bad.length) m.traits = [rng.pick(bad)];
    out.push(m);
  }
  return out;
}

function fight(A, B, seed, extra = {}) {
  const rng = G.makeRng(seed);
  const b = G.simulateBattle(Object.assign({ teamA: clone(A), teamB: clone(B), biome: rng.pick(BIOMES), seed, mode: 'trainer', tactics: [3, 3] }, extra));
  return b;
}
function rate(name, fn, target) {
  let w = 0, t = 0, time = 0, to = 0;
  for (let i = 0; i < N; i++) {
    const b = fn(i);
    if (b.winner === 0) w++;
    time += b.fightTime; if (b.endReason === 'time') to++;
    t++;
  }
  const pct = Math.round(w / t * 100);
  console.log(name.padEnd(52) + String(pct).padStart(4) + '%  (' + (time / t).toFixed(0) + 's, ' + to + ' por tempo)' + (target ? '   alvo ' + target : ''));
  return pct;
}

console.log('Estratégia x números (nível ' + LEVEL + ', ' + N + ' lutas por caso)\n');
rate('planejada x sem plano (mesmo nível)', (i) => { const r = G.makeRng(11 + i * 7); return fight(plannedTeam(r, LEVEL), randomTeam(r, LEVEL), 900 + i); }, '75%+');
rate('planejada x sem plano (+10 níveis)', (i) => { const r = G.makeRng(13 + i * 7); return fight(plannedTeam(r, LEVEL), randomTeam(r, LEVEL + 10), 1900 + i); }, '55%+');
rate('planejada x mal planejada (+10 níveis)', (i) => { const r = G.makeRng(17 + i * 7); return fight(plannedTeam(r, LEVEL), badTeam(r, LEVEL + 10), 2900 + i); }, '70%+');
rate('planejada x mal planejada (+20 níveis)', (i) => { const r = G.makeRng(23 + i * 7); return fight(plannedTeam(r, LEVEL), badTeam(r, LEVEL + 20), 3400 + i); }, '~50%');
rate('sem plano x sem plano (+10 níveis)', (i) => { const r = G.makeRng(19 + i * 7); return fight(randomTeam(r, LEVEL), randomTeam(r, LEVEL + 10), 3900 + i); }, '(referência)');
console.log('');
const wild = (r, tier) => [randomMon(r, LEVEL)];
for (const tier of [0, 2, 3]) {
  rate('Alfa nível ' + tier + ' x 3 sem plano', (i) => { const r = G.makeRng(23 + i * 7 + tier); return fight(randomTeam(r, LEVEL), wild(r), 4900 + i, { mode: 'wild', alpha: tier, tactics: [3, tier] }); }, '45–60%');
  rate('Alfa nível ' + tier + ' x 3 planejados', (i) => { const r = G.makeRng(29 + i * 7 + tier); return fight(plannedTeam(r, LEVEL), wild(r), 5900 + i, { mode: 'wild', alpha: tier, tactics: [3, tier] }); }, '75%+');
  rate('Alfa nível ' + tier + ' x 1 monstro', (i) => { const r = G.makeRng(31 + i * 7 + tier); return fight(randomTeam(r, LEVEL, 1), wild(r), 6900 + i, { mode: 'wild', alpha: tier, tactics: [3, tier] }); }, '≤15%');
  rate('Alfa nível ' + tier + ' x 2 sem plano', (i) => { const r = G.makeRng(37 + i * 7 + tier); return fight(randomTeam(r, LEVEL, 2), wild(r), 7900 + i, { mode: 'wild', alpha: tier, tactics: [3, tier] }); }, '(referência)');
}
console.log('');
rate('tática 3 x tática 0 (mesmas equipes, sem plano)', (i) => { const r = G.makeRng(41 + i * 7); const A = randomTeam(r, LEVEL); const B = clone(A).map((m) => Object.assign(m, { id: m.id + 'b' })); return fight(A, B, 8900 + i, { tactics: [3, 0] }); }, '65%+');
rate('tática 3 x tática 2 (mesmas equipes, sem plano)', (i) => { const r = G.makeRng(43 + i * 7); const A = randomTeam(r, LEVEL); const B = clone(A).map((m) => Object.assign(m, { id: m.id + 'b' })); return fight(A, B, 9900 + i, { tactics: [3, 2] }); }, '(referência)');
