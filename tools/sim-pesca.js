'use strict';
// =============================================================
// Simulador da pesca (Festival da Pesca, v0.49): quantos peixes de cada raridade saem por nível de Pescador, com
// pilotos que jogam como pessoas no celular (veem o peixe com atraso e erram a altura). Uso: npm run sim-pesca
// [amostras por espécie, padrão 40].
//
// Histórico (pedidos do dono do jogo): o original (Stardew Valley) quase não deixava pescar no celular; a v0.41
// ("muito difícil") deixou fácil demais (do Pescador 4 em diante o piloto de celular pegava 100% de tudo, até o
// lendário); a v0.49 ("ficou fácil demais, temos que achar um equilíbrio melhor") ficou no meio-termo.
//
// Alvos da v0.49 (piloto "celular": 1/3 de segundo de atraso, erra a altura em até 40 unidades):
//   Pescador 1:  comuns ~95%+, incomuns ~70-90%, raros ~40-60%, épicos ~35-55%, lendários ~0-15%
//   Pescador 4:  ainda escapam raros (< 90%) e lendários (< 50%)
//   Pescador 10: incomuns ~90%+, raros ~70-85%, épicos ~60-80%, lendários ~30-60%
// Quem joga com atenção (piloto "atento": 1/6 de segundo) pega bem mais; o "lento" (1/2 segundo), um pouco menos.
// =============================================================
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ctx = vm.createContext({ console });
vm.runInContext('var ITEMS = {}; var ITEM_IDS = [];', ctx);
for (const f of ['js/util.js', 'js/data/events.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
const { FISH_GAME, FISH_SPECIES, FISH_IDS, fishGame, fishBarSize, makeRng } = vm.runInContext('({ FISH_GAME, FISH_SPECIES, FISH_IDS, fishGame, fishBarSize, makeRng })', ctx);

const N = Math.max(4, parseInt(process.argv[2], 10) || 40);
const RARS = ['comum', 'incomum', 'raro', 'epico', 'lendario'];
const LEVELS = [1, 4, 7, 10];
// pilotos: delay = quadros de atraso (60 por segundo), err = erro na altura do peixe (unidades da coluna de água)
const PILOTS = [
  { id: 'atento', name: 'atento (1/6 s de atraso)', delay: 10, err: 40 },
  { id: 'celular', name: 'celular (1/3 s, o do teste)', delay: 21, err: 80 },
  { id: 'lento', name: 'lento (1/2 s)', delay: 30, err: 100 },
];

// o piloto: segura quando vê o peixe acima do meio da barra (e um pouco antes, se a barra já está caindo rápido)
function pilot(seed, delay, err) {
  const rng = makeRng(seed), hist = [];
  return (g) => {
    hist.push({ pos: g.pos, bar: g.bar, barH: g.barH, sp: g.barSpeed });
    const s = hist[Math.max(0, hist.length - delay)], c = s.pos + 24 + (rng() - 0.5) * err, mid = s.bar + s.barH / 2;
    return g.t < 4 || c < mid - 4 || (c < mid + 10 && s.sp > 1.2);   // o primeiro toque fisga (v0.41)
  };
}
function caught(fish, seed, lv, ctl) {
  const g = fishGame({ seed, fish, frac: (seed % 1000) / 1000, treasure: false, lv });
  while (!g.done) g.step(ctl(g));
  return g.caught;
}
function rate(rar, lv, P) {
  let ok = 0, n = 0;
  for (const id of FISH_IDS.filter((x) => FISH_SPECIES[x].rar === rar)) {
    for (let k = 0; k < N; k++) { n++; if (caught(id, 333 + k * 977, lv, pilot(k + 1, P.delay, P.err))) ok++; }
  }
  return ok / n;
}

const pct = (v) => String(Math.round(v * 100)).padStart(3) + '%';
console.log('Pesca (v0.49): barra ' + FISH_GAME.barBase + ' + ' + FISH_GAME.barPerLv + ' por nível de Pescador (no 10: ' + fishBarSize(10) + '), medida começa em '
  + FISH_GAME.catchStart + ', +' + FISH_GAME.catchIn + ' com o peixe na barra, -' + FISH_GAME.catchOut + ' fora; peixe com ' + FISH_GAME.diffMult + ' da dificuldade');
console.log(N + ' fisgadas por espécie; ' + FISH_IDS.length + ' espécies\n');
const res = {};
for (const P of PILOTS) {
  console.log('Piloto ' + P.name);
  console.log('             ' + RARS.map((r) => r.padStart(9)).join(''));
  res[P.id] = {};
  for (const lv of LEVELS) {
    res[P.id][lv] = {};
    for (const r of RARS) res[P.id][lv][r] = rate(r, lv, P);
    console.log('  Pescador ' + String(lv).padStart(2) + RARS.map((r) => pct(res[P.id][lv][r]).padStart(9)).join(''));
  }
  console.log('');
}
// os alvos (com o piloto de celular)
const C = res.celular, ok = [];
const want = (label, cond) => { ok.push(cond); console.log((cond ? '  ok   ' : '  FORA ') + label); };
console.log('Alvos (piloto de celular):');
want('Pescador 1: comuns 95%+', C[1].comum >= 0.95);
want('Pescador 1: incomuns 70-90%', C[1].incomum >= 0.7 && C[1].incomum <= 0.9);
want('Pescador 1: raros 40-60%', C[1].raro >= 0.4 && C[1].raro <= 0.6);
want('Pescador 1: épicos 35-55%', C[1].epico >= 0.35 && C[1].epico <= 0.55);
want('Pescador 1: lendários até 15%', C[1].lendario <= 0.15);
want('Pescador 4: ainda escapam raros (< 90%) e lendários (< 50%)', C[4].raro < 0.9 && C[4].lendario < 0.5);
want('Pescador 10: incomuns 90%+', C[10].incomum >= 0.9);
want('Pescador 10: raros 70-85%', C[10].raro >= 0.7 && C[10].raro <= 0.85);
want('Pescador 10: épicos 60-80%', C[10].epico >= 0.6 && C[10].epico <= 0.8);
want('Pescador 10: lendários 30-60%', C[10].lendario >= 0.3 && C[10].lendario <= 0.6);
want('quem joga com atenção pega mais que o celular, e o celular mais que o lento (nos raros e lendários do Pescador 10)',
  res.atento[10].raro >= C[10].raro && C[10].raro >= res.lento[10].raro - 0.05 && res.atento[10].lendario >= C[10].lendario);
console.log(ok.every(Boolean) ? '\nTudo nos alvos.' : '\nAlgum alvo ficou fora: ajuste FISH_GAME (js/data/events.js) e rode de novo.');
