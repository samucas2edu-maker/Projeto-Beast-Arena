// =============================================================
// Simulador das profissões (v0.20): quanto tempo, energia e quantos
// recursos levam para maximizar cada profissão, e onde há recurso de
// cada nível nos mapas (conteudo/recursos.json).
// Uso: npm run sim-profissoes
//
// Alvos (conferir depois de mexer em JOB_TUNING, JOB_RARITY, receitas
// ou recursos.json):
//  - coleta: do nível 1 ao 10 com uns 8 a 20 dias de energia natural
//    (240 por dia; as missões diárias dão mais 240, então na prática
//    metade disso para quem faz as diárias);
//  - fabricação: do nível 1 ao 10 com algumas centenas de fabricações e
//    milhares de recursos (é o que movimenta o Mercado);
//  - todo nível de recurso (1 a 10) de cada profissão de coleta aparece
//    em pelo menos um mapa;
//  - a espera de coleta fica entre 1 e 60 s (lendário de nível 10 = 60 s).
// =============================================================
'use strict';
const { loadShared } = require('../server/shared');
const { loadContent } = require('../server/content');

const G = loadShared();
const C = loadContent(G);
const T = G.JOB_TUNING, R = G.JOB_RARITY, RIDS = G.JOB_RARITY_IDS;
const pad = (v, n) => String(v).padStart(n);
const fmt = (v, d = 0) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const line = (s) => console.log(s);

line('\n=== XP para subir de nível (150 x N^1,8) ===');
let tot = 0;
const need = [];
for (let lv = 1; lv < G.JOB_MAX; lv++) { tot += G.jobXpToNext(lv); need[lv] = G.jobXpToNext(lv); line('  ' + pad(lv, 2) + ' -> ' + pad(lv + 1, 2) + ': ' + pad(G.jobXpToNext(lv), 6) + ' XP   (total ' + pad(tot, 6) + ')'); }

line('\n=== Espera de coleta (s) por nível e raridade ===');
line('  nível ' + RIDS.map((r) => pad(R[r].name, 9)).join(''));
for (let lv = 1; lv <= G.JOB_MAX; lv++) line('  ' + pad(lv, 5) + ' ' + RIDS.map((r) => pad(fmt(G.gatherSeconds(lv, r, 0), 1), 9)).join(''));

line('\n=== Energia e XP por recurso (nível do recurso = nível da profissão) ===');
line('  nível ' + RIDS.map((r) => pad(R[r].name.slice(0, 6) + ' E/XP', 13)).join(''));
for (let lv = 1; lv <= G.JOB_MAX; lv++) line('  ' + pad(lv, 5) + ' ' + RIDS.map((r) => pad(G.gatherEnergy(lv, r) + '/' + G.gatherXp(lv, r), 13)).join(''));

// média ponderada pela chance de cada raridade nascer
const W = RIDS.reduce((s, r) => s + R[r].weight, 0);
const avg = (fn) => RIDS.reduce((s, r) => s + fn(r) * R[r].weight / W, 0);
line('\n=== Coleta: do nível 1 ao 10 (recursos do mesmo nível, raridade sorteada como no mapa) ===');
let energy = 0, secs = 0, gathers = 0;
for (let lv = 1; lv < G.JOB_MAX; lv++) {
  const xp = avg((r) => G.gatherXp(lv, r)), en = avg((r) => G.gatherEnergy(lv, r)), sec = avg((r) => G.gatherSeconds(lv, r, 0));
  const n = need[lv] / xp;
  gathers += n; energy += n * en; secs += n * (sec + 8);   // +8 s andando até o próximo recurso
  line('  nível ' + pad(lv, 2) + ': ' + pad(fmt(n), 5) + ' coletas · ' + pad(fmt(n * en), 6) + ' de energia · ' + fmt(xp / en, 1) + ' XP por energia');
}
const perDay = 24 * 60 / G.ENERGY.regenMinutes;
line('  TOTAL: ' + fmt(gathers) + ' coletas, ' + fmt(energy) + ' de energia (' + fmt(energy / perDay, 1) + ' dias de energia natural; '
  + fmt(energy / (perDay * 2), 1) + ' dias com as missões diárias), ~' + fmt(secs / 3600, 1) + ' h coletando');
line('  (Caçador: XP vem das lutas, sem energia; um bando de 4 rende ~' + fmt(4 * avg((r) => G.gatherXp(5, r))) + ' XP no nível 5)');

line('\n=== Fabricação: do nível 1 ao 10 (a receita mais barata de cada nível) ===');
for (const job of G.CRAFT_JOB_IDS) {
  let crafts = 0, res = 0;
  const parts = [];
  for (let lv = 1; lv < G.JOB_MAX; lv++) {
    const list = G.JOB_RECIPE_IDS.map((id) => G.JOB_RECIPES[id]).filter((r) => r.job === job && r.lv === lv);
    if (!list.length) { parts.push('-'); continue; }
    const best = list.reduce((a, b) => (G.craftXp(b.lv, b.xp) / Object.values(b.cost).reduce((s, q) => s + q, 0) > G.craftXp(a.lv, a.xp) / Object.values(a.cost).reduce((s, q) => s + q, 0) ? b : a));
    const per = Object.values(best.cost).reduce((s, q) => s + q, 0);
    const n = Math.ceil(need[lv] / G.craftXp(best.lv, best.xp));
    crafts += n; res += n * per;
    parts.push(n);
  }
  line('  ' + G.JOBS[job].name.padEnd(22) + ' fabricações por nível: ' + parts.join(' ') + '  · total ' + crafts + ' fabricações, ~' + fmt(res) + ' recursos');
}

line('\n=== Recursos por mapa (conteudo/recursos.json) ===');
const byJob = {};
for (const j of G.NODE_JOB_IDS) byJob[j] = Array(G.JOB_MAX + 1).fill(0);
for (const [mapId, rc] of Object.entries(C.resources)) {
  const wsum = rc.jobs.reduce((s, [, w]) => s + w, 0);
  const span = rc.levels[1] - rc.levels[0] + 1;
  line('  ' + mapId.padEnd(18) + ' níveis ' + rc.levels.join('-').padEnd(5) + ' · ' + pad(rc.count, 2) + ' ao mesmo tempo · ' + rc.jobs.map(([j, w]) => G.JOBS[j].name + ' ' + fmt(rc.count * w / wsum, 1)).join(', ')
    + (rc.cells.deep.length ? ' · água funda' : ''));
  for (const [j, w] of rc.jobs) for (let lv = rc.levels[0]; lv <= rc.levels[1]; lv++) byJob[j][lv] += rc.count * w / wsum / span;
}
line('\n  recursos de cada nível ao mesmo tempo (soma de todos os mapas, por canal):');
line('  ' + 'profissão'.padEnd(12) + Array.from({ length: G.JOB_MAX }, (_, i) => pad('nv' + (i + 1), 6)).join(''));
let holes = 0;
for (const j of G.NODE_JOB_IDS) {
  line('  ' + G.JOBS[j].name.padEnd(12) + byJob[j].slice(1).map((v) => pad(v ? fmt(v, 1) : '—', 6)).join(''));
  holes += byJob[j].slice(1).filter((v) => !v).length;
}
line(holes ? '\n  ATENÇÃO: ' + holes + ' níveis sem recurso em nenhum mapa' : '\n  Todo nível de cada profissão aparece em algum mapa.');
line('  Lendário: ' + fmt(100 * R.lendario.weight / W, 1) + '% dos recursos (na água funda, ' + fmt(5, 0) + '%).');
