// =============================================================
// Simulador de estratégia: confere se planejar a equipe vale mais
// que subir de nível, se o Alfa (selvagem) vale por 3 monstros e se
// a tática da IA faz diferença.
//
//  - planejada: escolhida de uma coleção de monstros do mesmo nível e
//    montada no Laboratório como um jogador faria: cada um recebe uma
//    função (tanque, suporte, dano) e, em cada parte, a habilidade do
//    leque que mais serve a ela, mais o traço principal com afinidade
//    (a função sai da build, não do corpo); elementos que reagem ou ressoam
//  - sem plano: 3 monstros sorteados, como vieram
//  - mal planejada: só dano (sem tanque nem suporte) e traços que não
//    combinam com a função
//
// Metas do projeto para os selvagens (Alfa e bando) contra 3 monstros de jogador (v0.34, pedido do dono do jogo: os
// selvagens estavam fracos demais; agora o Alfa vale mesmo por 3 monstros, como uma equipe sem plano do mesmo nível):
//                    10 níveis abaixo   mesmo nível   10 níveis acima
//   sem plano         (o nível decide)      ~50%           ~95%
//   planejada         (o nível decide)      ~80%           ~99%
//   (tabela inteira nas regiões 1 e 2; a região 0 fica um pouco mais fácil e a 3 um pouco mais difícil; com 5 níveis
//   de diferença, só referência). Metas antigas (v0.13): sem plano ~60% · 75% · 95%, planejada ~75% · 95% · 99%.
// Equipe contra equipe (treinador, nível 20, 200 lutas por caso):
//   planejada x sem plano do mesmo nível ............ 75% ou mais
//   planejada x sem plano com +10 níveis ............ 55% ou mais
//   planejada x mal planejada com +10 níveis ........ ~65–70%
//   planejada x mal planejada com +20 níveis ........ ~40–50% (o nível conta)
//   tática 3 x tática 0 (mesmas equipes) ............ 60% ou mais
// Medido na v0.13: 77% · 62% · 67% · 40% · tática 60%; selvagens (regiões 1 e 2, média):
//   sem plano 51% · 75% · 96%, planejada 81% · 93% · 98%; no mesmo nível, região 0 86%/96% e região 3 69%/91%
// Medido na v0.14 (habilidades e objetos novos; regiões 1 e 2, média):
//   Alfa:  sem plano 53% · 74% · 95%, planejada 77% · 91% · 99%
//   Bando (3 a 6, sorteado como no mundo): sem plano 51% · 72% · 97%, planejada 78% · 92% · 99%
//   (cada tamanho de bando no mesmo nível: sem plano 72–78%, planejada 89–93%; PACK em js/battle.js)
// Medido na v0.16 (curas reequilibradas: Luz Curativa mais fraca; Canção Serena, Chuva Curativa, Renovar e Barreira
//   mais fortes; 100 lutas por caso): equipe x equipe 79% · 62% · 65% · 48% · tática 61%;
//   Alfa:  sem plano 55% · 73% · 97%, planejada 80% · 93% · 99%
//   Bando: sem plano 59% · 73% · 97%, planejada 82% · 90% · 100%
// Medido na v0.16 com as funções-chave por raça (leques só com as funções da raça) e o Alfa com 2,85 de vida
//   (era 3,0; 150 lutas por caso): equipe x equipe 75% · 59% · 59% · 41% · tática 59%;
//   Alfa:  sem plano 53% · 71% · 96,5%, planejada 77% · 91,5% · 98,5%
//   Bando: sem plano 53,5% · 75% · 95,5%, planejada 80% · 91% · 99%
// Medido na v0.17 (curas mais fracas por categoria, escudos maiores e temporários, buffs e debuffs mais fortes,
//   versões de cada raça e Formação Completa +24%; 100 lutas por caso): equipe x equipe 78% · 61% · 70% · 51% ·
//   tática 54% (300 lutas; abaixo dos 60%: com curas mais fracas, curar na hora certa vale menos, e reforçar o
//   foco da IA não muda isso); Alfa: sem plano 60,5% · 72% · 97%, planejada 85,5% · 90,5% · 99%;
//   Bando: sem plano 55% · 70,5% · 96%, planejada 79,5% · 91,5% · 98% (com a Formação em +18%, a planejada
//   perdia para a mal planejada com +10 níveis: 51%)
// Medido na v0.18 (raças com função primária e secundária, traços ditando a IA e o Cerco do bando em +6% por
//   membro; 100 lutas por caso): equipe x equipe 79% · 59% · 66% · 43% · tática 62% (a tática agora é a execução
//   do cérebro de cada traço); Alfa: sem plano 58% · 77% · 96%, planejada 79,5% · 90% · 99,5%;
//   Bando: sem plano 49% · 76% · 92,5%, planejada 83,5% · 92,5% · 97,5% (o bando 2 sem plano, 10 níveis abaixo,
//   fica em ~44%: o líder escolhe o alvo e o bando foca)
// Medido na v0.19 (diferença de nível universal: +10% de dano por nível acima do alvo e −5% por nível abaixo, até
//   10, em toda luta e para os dois lados; SEM recalibrar; 200 lutas por caso; diferenças intermediárias com 100):
//   no mesmo nível nada muda; com 10 níveis de diferença o nível decide (quem está acima causa o dobro e recebe a
//   metade). Equipe x equipe: planejada x sem plano 78% no mesmo nível, 57% contra +2 níveis, 34% contra +4, 17%
//   contra +6, 5% contra +8 e 2% contra +10 (a estratégia vale uns 2 a 3 níveis); planejada x mal planejada 2% com
//   +10 e 0% com +20; tática 59%. Alfa (regiões 1 e 2, média), 10 · 8 · 6 · 4 · 2 níveis abaixo / igual / 10 acima:
//   sem plano 9,5% · 16,5% · 29,5% · 31,5% · 55% / 76% / 99,5%; planejada 18% · 31,5% · 45% · 61% · 80% / 92,5% / 100%.
//   Bando: sem plano 3% / 77,5% / 99%, planejada 10,5% / 89,5% / 100%. As metas de "10 níveis abaixo" ficaram fora
//   de alcance com a regra nova; o teto das lutas (LEVEL_CAP) proíbe mais de 10 níveis abaixo.
// Medido na v0.34 (Alfa e bando 30% mais fortes: vida ×1,3, dano ×1,14; 200 lutas por caso; regiões 1 e 2, média),
//   10 · 5 níveis abaixo / igual / 5 · 10 acima:
//   Alfa:  sem plano 5,5% · 19% / 54% / 88,5% · 98,5%, planejada 10,5% · 31,5% / 75,5% / 96% · 100%
//          (região 0: 62% e 87%; região 3: 37% e 77%)
//   Bando: sem plano 0,5% · 9,5% / 52% / 89,5% · 98,5%, planejada 4,5% · 25,5% / 79,5% / 96,5% · 99,5%
//   Antes (v0.33, os mesmos casos): Alfa sem plano 11% · 29% / 77% / 96,5% · 98,5%, planejada 16% · 50% / 90% / 99,5% · 100%
//   (região 0: 79% e 94%; região 3: 64% e 87%); Bando sem plano 3,5% · 23,5% / 73% / 94% · 99%, planejada 10% · 52,5% /
//   91,5% / 98% · 99,5%. Equipe contra equipe não muda (planejada x sem plano 78%; tática 59%). Com um só ajuste (vida
//   e dano juntos) a planejada fica uns 5 pontos abaixo da meta quando a sem plano chega nela: contra o Alfa o plano
//   rende um pouco menos que contra outra equipe.
// Bandos na v0.42 (pedido do dono do jogo: "batalhas contra grupos de monstros estão muito fáceis"): bem mais difíceis que
//   o Alfa. Metas no mesmo nível (regiões 1 e 2, média): sem plano ~25%, planejada ~60% (o Alfa: ~50% e ~80%); com 10
//   níveis a mais, ~90% e ~98%; a região 0 um pouco mais fácil. O bando caça junto: tática e comportamentos de uma região
//   acima (G.packTierOf no servidor), vida ×1,2 e dano ×1,1 (PACK), e rende 1,4 Alfa (ECONOMY.packMult: com a luta mais
//   longa e mais derrotas, cada vitória leva ~1,5 vez o tempo e a XP por minuto fica perto da do Alfa).
//   Medido (100 lutas por caso, no mesmo nível, sem plano / planejada): região 0 40% / 77%, região 1 29% / 64%, região 2
//   21% / 58%, região 3 30% / 61%; +5 níveis 83–72% / 97–91%; +10 níveis 93–98% / 98–99%; −5 níveis 1–3% / 15%. Cada
//   tamanho (3 a 6) fica na mesma faixa. Antes (v0.41, os mesmos casos): região 0 60% / 83%, região 1 53% / 82%, região 2
//   48% / 82%, região 3 48% / 72%. Com as curas mais caras da v0.42 (e o Purificar separado da Canção Serena), o Alfa
//   ficou onde estava: 55/87, 63/72, 48/76, 39/76 (v0.41: 57/88, 58/72, 53/73, 37/75); equipe contra equipe 76% e
//   tática 60%; a Ilha dos Desafios 24% / 52% (o CHALLENGE desceu na mesma proporção que o PACK subiu)
// O nível pesa pela diferença de nível no dano (LEVEL_GAP/levelGapMult em js/battle.js): universal desde a v0.19.
// Ilha dos Desafios (v0.37, pedido do dono do jogo: "os monstros são muito mais difíceis"): bandos de 5 ou 6 do nível 100
//   com CHALLENGE (js/battle.js: vida e dano de cada membro multiplicados) contra um grupo de 2 jogadores (3+3 monstros do
//   nível 100). Metas: sem plano ~20%, planejada ~55% (no continente, no mesmo nível, ~50% e ~80%). Medido na v0.37 (vida
//   ×3,5 e dano ×2,8; 150 lutas por caso): sem plano 24%, planejada 54% (sem o CHALLENGE, os 6 monstros venciam 100%;
//   vida ×2,4 e dano ×2: 60% e 85%; ×3 e ×2,5: 35% e 73%; ×4 e ×3: 13% e 47%)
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
// Laboratório: em cada parte, a habilidade do leque que mais puxa para a função (sem trocar partes)
function buildFor(m, role) {
  for (const slot of ['body', 'head', 'arms', 'legs']) {
    const ab = G.SLOT_ABILITY[slot];
    let best = m.abilities[ab], bv = (G.BUILD_ROLE[best] || {})[role] || 0;
    for (const a of G.partPool(m, slot)) { const v = (G.BUILD_ROLE[a] || {})[role] || 0; if (v > bv + 1e-9) { best = a; bv = v; } }
    m.abilities[ab] = best;
  }
  return withAffinity(m);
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
// as 3 funções da trindade; o dano pode ser Atacante, Atirador ou Controlador (o que a build alcançar melhor)
const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
function builtAs(m, want) {
  if (want !== 'damage') return buildFor(clone(m), want);
  let best = null, bv = -1;
  for (const r of ['striker', 'ranged', 'controller']) { const b = buildFor(clone(m), r); const v = G.roleScores(b)[r]; if (v > bv) { bv = v; best = b; } }
  return best;
}
function plannedTeam(rng, level, pool = 12) {
  const list = Array.from({ length: pool }, () => randomMon(rng, level));
  const roles = ['tank', 'support', 'damage'];
  const cache = new Map();
  const get = (idx, want) => { const k = idx + ':' + want; if (!cache.has(k)) cache.set(k, builtAs(list[idx], want)); return cache.get(k); };
  let best = null, bs = -1e9;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) for (let k = j + 1; k < list.length; k++) {
    for (const pm of PERMS) {
      const t = [get(i, roles[pm[0]]), get(j, roles[pm[1]]), get(k, roles[pm[2]])];
      const s = teamScore(t);
      if (s > bs) { bs = s; best = t; }
    }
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
rate('planejada x mal planejada (+10 níveis)', (i) => { const r = G.makeRng(17 + i * 7); return fight(plannedTeam(r, LEVEL), badTeam(r, LEVEL + 10), 2900 + i); }, '~65–70%');
rate('planejada x mal planejada (+20 níveis)', (i) => { const r = G.makeRng(23 + i * 7); return fight(plannedTeam(r, LEVEL), badTeam(r, LEVEL + 20), 3400 + i); }, '~40–50%');
rate('sem plano x sem plano (+10 níveis)', (i) => { const r = G.makeRng(19 + i * 7); return fight(randomTeam(r, LEVEL), randomTeam(r, LEVEL + 10), 3900 + i); }, '(referência)');
console.log('');
const wild = (r) => [randomMon(r, LEVEL)];
const TARGET = { u: { '-10': '(o nível decide)', '-5': '(referência)', 0: '~50%', 5: '(referência)', 10: '~95%' }, p: { '-10': '(o nível decide)', '-5': '(referência)', 0: '~80%', 5: '(referência)', 10: '~99%' } };
const alfa = (tier, mode, dl) => rate('Alfa ' + tier + ' x 3 ' + (mode === 'p' ? 'planejados' : 'sem plano') + ' (' + (dl > 0 ? '+' + dl : dl) + ' níveis)', (i) => {
  const r = G.makeRng((mode === 'p' ? 29 : 23) + i * 7 + tier + dl * 3);
  const team = mode === 'p' ? plannedTeam(r, LEVEL + dl) : randomTeam(r, LEVEL + dl);
  return fight(team, wild(r), (mode === 'p' ? 5900 : 4900) + i, { mode: 'wild', alpha: tier, tactics: [3, tier] });
}, TARGET[mode][dl]);
for (const tier of [1, 2]) for (const mode of ['u', 'p']) for (const dl of [-10, -5, 0, 5, 10]) alfa(tier, mode, dl);
for (const tier of [0, 3]) for (const mode of ['u', 'p']) alfa(tier, mode, 0);
// Bandos (v0.42): bem mais difíceis que o Alfa (PACK em js/battle.js; caçam com a tática e os comportamentos de uma
// região acima, G.packTierOf, como o servidor); tamanho sorteado como no mundo. "Bando 1" = bando da região de nível 1
const PACK_TARGET = { u: { '-10': '(o nível decide)', '-5': '(referência)', 0: '~25%', 5: '(referência)', 10: '~90%' }, p: { '-10': '(o nível decide)', '-5': '(referência)', 0: '~60%', 5: '(referência)', 10: '~98%' } };
const bando = (tier, mode, dl) => rate('Bando ' + tier + ' x 3 ' + (mode === 'p' ? 'planejados' : 'sem plano') + ' (' + (dl > 0 ? '+' + dl : dl) + ' níveis)', (i) => {
  const r = G.makeRng((mode === 'p' ? 29 : 23) + i * 7 + tier + dl * 3 + 1000);
  const team = mode === 'p' ? plannedTeam(r, LEVEL + dl) : randomTeam(r, LEVEL + dl);
  const B = G.generatePack({ family: r.pick(Object.keys(G.PACK_NAMES)), level: LEVEL, rng: r });
  B.forEach((m) => { m.id = 'p' + Math.floor(r() * 1e9); });
  const pt = G.packTierOf(tier);
  return fight(team, B, (mode === 'p' ? 5900 : 4900) + i, { mode: 'pack', pack: pt, tactics: [3, pt] });
}, PACK_TARGET[mode][dl]);
for (const tier of [1, 2]) for (const mode of ['u', 'p']) for (const dl of [-10, -5, 0, 5, 10]) bando(tier, mode, dl);
for (const tier of [0, 3]) for (const mode of ['u', 'p']) bando(tier, mode, 0);
// Ilha dos Desafios (v0.37): o grupo de 2 jogadores (6 monstros do 100) contra um bando de 5 ou 6 do 100 da ilha
const ILHA_FAMS = ['bird', 'reptile', 'canine', 'feline', 'ghost', 'aberration', 'elemental', 'humanoid'];
const ilha = (mode) => rate('Ilha: bando 5–6 x 6 ' + (mode === 'p' ? 'planejados (2 equipes)' : 'sem plano') + ' (nível 100)', (i) => {
  const r = G.makeRng((mode === 'p' ? 77 : 55) + i * 13);
  const A = mode === 'p' ? plannedTeam(r, 100).concat(plannedTeam(r, 100)) : randomTeam(r, 100, 6);
  A.forEach((m, j) => { m.id = 'a' + i + '_' + j; });
  const B = G.generatePack({ family: r.pick(ILHA_FAMS), level: 100, rng: r, n: r.int(5, 6) });
  B.forEach((m, j) => { m.id = 'b' + i + '_' + j; });
  return fight(A, B, 4000 + i, { mode: 'pack', pack: 3, tactics: [3, 3], challenge: 1 });
}, mode === 'p' ? '~55%' : '~20%');
ilha('u'); ilha('p');
rate('Alfa 2 x 1 monstro (mesmo nível)', (i) => { const r = G.makeRng(31 + i * 7); return fight(randomTeam(r, LEVEL, 1), wild(r), 6900 + i, { mode: 'wild', alpha: 2, tactics: [3, 2] }); }, '(referência)');
console.log('');
rate('tática 3 x tática 0 (mesmas equipes, sem plano)', (i) => { const r = G.makeRng(41 + i * 7); const A = randomTeam(r, LEVEL); const B = clone(A).map((m) => Object.assign(m, { id: m.id + 'b' })); return fight(A, B, 8900 + i, { tactics: [3, 0] }); }, '60%+');
rate('tática 3 x tática 2 (mesmas equipes, sem plano)', (i) => { const r = G.makeRng(43 + i * 7); const A = randomTeam(r, LEVEL); const B = clone(A).map((m) => Object.assign(m, { id: m.id + 'b' })); return fight(A, B, 9900 + i, { tactics: [3, 2] }); }, '(referência)');
