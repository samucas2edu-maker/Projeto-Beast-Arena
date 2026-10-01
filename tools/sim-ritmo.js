// =============================================================
// Simulador do ritmo de progressão (v0.21): quantas horas de jogo levam
//  - um monstro do nível 1 ao 100, e
//  - uma profissão do nível 1 ao 10,
// para quem joga de graça e para quem paga (Passe de Temporada premium e
// assinatura: PAID_XP em js/data/items.js).
// Uso: npm run sim-ritmo (ou node tools/sim-ritmo.js [sementes])
//
// ALVOS (pedidos do projeto; conferir depois de mexer na curva de XP, no XP
// das lutas, na divisão do XP, em JOB_TUNING ou nas receitas):
//   monstro 1 -> 100:  de graça ~70 h (7 dias de ~10 h) · pagando ~35 h (4 dias)
//   profissão 1 -> 10: de graça ~100 h em média · pagando ~50 h
//
// Modelo do monstro (o caminho de quem joga com a equipe de 3):
//  - a história (capítulos 1 a 8) como em tools/sim-economia.js: selvagens até o
//    topo da região, treinadores uma vez, o Soberano; o tempo do modelo vezes 1,5
//    (derrotas, idas à Curandeira, exploração) vira horas de jogo. Desde a v0.23
//    as regiões são uma escada do 1 ao 50 e a história leva ao 50;
//  - depois da história: farmar os selvagens mais fortes do Santuário (os Alfas
//    da área mais alta, 48 a 50), 1 minuto de jogo por vitória (andar, a luta em 2x,
//    os menus);
//  - variante "um monstro sozinho": a partir de 10 níveis acima dos selvagens, o
//    monstro farma sozinho (XP inteira para ele; o resto do caminho igual).
// Modelo da profissão:
//  - coleta: 85 s por recurso andando até um livre (cada jogador coleta cada
//    recurso uma vez; acabaram os do mapa, troca de mapa ou espera nascerem
//    outros) e com a concorrência, mais a espera do recurso (gatherSeconds), no
//    nível da profissão e com a raridade sorteada como no mapa; a energia é a
//    soma do gatherEnergy (de graça: ~10 dias de energia = 100 h de jogo em dias
//    de ~10 h);
//  - Caçador: 1 vitória por minuto, Alfa (1 monstro) ou bando (PACK_SIZES: média 4);
//  - fabricação: quem coleta os próprios ingredientes (cada ingrediente custa
//    o tempo de coletá-lo: resCost) e a receita de mais XP por minuto do nível.
// =============================================================
'use strict';
const { loadShared } = require('../server/shared');
const { loadContent } = require('../server/content');

const G = loadShared();
const C = loadContent(G);
const E = G.ECONOMY;
const SEEDS = +(process.argv[2] || 20);
const STORY = ['bosque', 'rio', 'pantano', 'montanha', 'planicie', 'vulcao', 'ruinas', 'santuario'];
const MIN = { wild: 1.8, trainer: 1.5, boss: 2.5, potion: 0.5, chapter: 10 };   // minutos do modelo (sim-economia)
const REAL = 1.5;          // modelo -> horas de jogo (como em sim-economia)
const FARM_MIN = 1.0;      // minutos de jogo por vitória farmando depois da história
const GATHER_WALK_S = 85;  // segundos por recurso fora a espera (andar, procurar um livre, trocar de mapa, concorrência)
const WIN_MIN = 1.0;       // Caçador: minutos por vitória
const PACK_SHARE = 0.25;   // um em cada quatro selvagens nasce em bando (PACK_CHANCE em server/world.js)
const PACK_AVG = Object.entries(G.PACK_SIZES).reduce((s, [n, w]) => s + n * w, 0) / Object.values(G.PACK_SIZES).reduce((s, w) => s + w, 0);
const PAID = 1 + G.PAID_XP.pass + G.PAID_XP.sub;   // passe premium + assinatura
const fmt = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const pad = (v, n) => String(v).padStart(n);

// ---------------- monstro ----------------
const farmZone = (() => {
  const zones = C.maps.santuario.spawns.map((z) => z.levels);
  return zones.reduce((a, b) => (b[1] > a[1] ? b : a));
})();
function story(seed, mult) {
  const rng = G.makeRng(seed);
  const st = { L: 5, xp: 0, minutes: 0, marks: {} };
  const gain = (each) => {
    st.xp += each * mult;
    while (st.L < G.MAX_LEVEL && st.xp >= G.xpToNext(st.L)) { st.xp -= G.xpToNext(st.L); st.L++; if (st.L % 10 === 0) st.marks[st.L] = st.minutes * REAL / 60; }
  };
  for (const mapId of STORY) {
    const map = C.maps[mapId];
    const zones = map.spawns.map((z) => [z.levels, z.max || 1]);
    const lo = Math.min(...zones.map(([l]) => l[0])), hi = Math.max(...zones.map(([l]) => l[1]));
    const boss = Object.values(C.bosses).find((b) => b.type === 'regional' && b.map === mapId);
    const target = Math.max(hi, boss ? boss.mon.level : hi);
    st.minutes += MIN.chapter;
    for (const n of Object.values(C.npcs)) {
      if (n.map !== mapId || !n.trainer) continue;
      const team = n.trainer.team ? n.trainer.team.map((m) => m.level) : [lo, lo + 1];
      gain(G.xpShare(team.reduce((s, lv) => s + G.xpForEnemy(lv), 0) * E.xpTrainerMult, 3));
      st.minutes += MIN.trainer;
    }
    let guard = 0;
    while (st.L < target && guard++ < 20000) {
      const l = rng.weighted(zones);
      gain(G.xpShare(G.xpForEnemy(rng.int(l[0], l[1])) * E.wildAlphaMult, 3));
      st.minutes += MIN.wild;
    }
    st.minutes += 2 * (MIN.wild + 2 * MIN.potion);   // docilizar 2
    if (boss) { gain(G.xpShare(G.xpForEnemy(boss.mon.level) * 4, 3)); st.minutes += 2 * MIN.boss; }
  }
  return { L: st.L, xp: st.xp, hours: st.minutes * REAL / 60, marks: st.marks };
}
// depois da história: farmar até o 100 (solo: sozinho a partir de 10 níveis acima dos selvagens)
function farm(L0, xp0, mult, solo, rng) {
  let L = L0, xp = xp0, min = 0;
  const marks = {};
  while (L < G.MAX_LEVEL) {
    const lv = rng.int(farmZone[0], farmZone[1]);
    const alone = solo && L >= farmZone[1] + G.LEVEL_CAP;
    xp += G.xpShare(G.xpForEnemy(lv) * E.wildAlphaMult, alone ? 1 : 3) * mult;
    min += FARM_MIN;
    while (L < G.MAX_LEVEL && xp >= G.xpToNext(L)) { xp -= G.xpToNext(L); L++; if (L % 10 === 0) marks[L] = min / 60; }
  }
  return { hours: min / 60, marks };
}
function monster(mult, solo) {
  const runs = [];
  for (let s = 1; s <= SEEDS; s++) {
    const st = story(s * 7919, mult);
    const f = farm(st.L, st.xp, mult, solo, G.makeRng(s * 104729));
    runs.push({ storyH: st.hours, storyL: st.L, total: st.hours + f.hours, marks: Object.assign({}, st.marks, Object.fromEntries(Object.entries(f.marks).map(([k, v]) => [k, st.hours + v]))) });
  }
  const avg = (fn) => runs.reduce((s, r) => s + fn(r), 0) / runs.length;
  return { storyH: avg((r) => r.storyH), storyL: avg((r) => r.storyL), total: avg((r) => r.total), mark: (L) => avg((r) => (r.marks[L] != null ? r.marks[L] : r.storyH)) };
}

console.log('=== Monstro do nível 1 ao 100 (' + SEEDS + ' jogadores simulados) ===');
console.log('  (história com a equipe de 3, depois farmando os Alfas do Santuário, nível ' + farmZone.join('-') + ', ' + fmt(FARM_MIN, 1) + ' min por vitória)');
const rowsM = [['De graça, equipe de 3', monster(1, false)], ['Pagando, equipe de 3', monster(PAID, false)], ['De graça, um monstro sozinho', monster(1, true)], ['Pagando, um monstro sozinho', monster(PAID, true)]];
console.log('  ' + ''.padEnd(30) + 'história   nv40   nv60   nv80   nv100');
for (const [name, r] of rowsM) {
  console.log('  ' + name.padEnd(30) + pad(fmt(r.storyH) + ' h', 8) + ' (nv' + Math.round(r.storyL) + ')' + [40, 60, 80].map((L) => pad(fmt(r.mark(L), 0), 7)).join('') + pad(fmt(r.total, 0) + ' h', 8));
}
const f2p = rowsM[0][1].total, paid = rowsM[1][1].total;
console.log('  Alvo: de graça ~70 h (' + (Math.abs(f2p - 70) <= 10 ? 'ok' : 'FORA') + ': ' + fmt(f2p, 0) + ' h) · pagando ~35 h (' + (Math.abs(paid - 35) <= 6 ? 'ok' : 'FORA') + ': ' + fmt(paid, 0) + ' h)');
let xpAll = 0;
for (let l = 1; l < G.MAX_LEVEL; l++) xpAll += G.xpToNext(l);
console.log('  XP total do 1 ao 100: ' + Math.round(xpAll).toLocaleString('pt-BR') + ' · vitórias no farm por nível (equipe de 3): '
  + [30, 50, 70, 90, 99].map((L) => 'nv' + L + ' ' + fmt(G.xpToNext(L) / G.xpShare(G.xpForEnemy((farmZone[0] + farmZone[1]) / 2) * E.wildAlphaMult, 3), 1)).join(' · '));

// ---------------- profissões ----------------
const RW = G.JOB_RARITY_IDS.reduce((s, r) => s + G.JOB_RARITY[r].weight, 0);
const avgR = (fn) => G.JOB_RARITY_IDS.reduce((s, r) => s + fn(r) * G.JOB_RARITY[r].weight / RW, 0);
function gathering(mult) {
  let h = 0, energy = 0, n = 0;
  for (let lv = 1; lv < G.JOB_MAX; lv++) {
    const xp = avgR((r) => G.gatherXp(lv, r)) * mult;
    const k = G.jobXpToNext(lv) / xp;
    n += k;
    h += k * (GATHER_WALK_S + avgR((r) => G.gatherSeconds(lv, r, 0))) / 3600;
    energy += k * avgR((r) => G.gatherEnergy(lv, r));
  }
  return { h, energy, n };
}
function trapper(mult) {
  let h = 0, n = 0;
  const perWin = (1 - PACK_SHARE) + PACK_SHARE * PACK_AVG;
  for (let lv = 1; lv < G.JOB_MAX; lv++) {
    const xp = avgR((r) => G.trapperXp(lv, r)) * mult;
    const k = G.jobXpToNext(lv) / xp;
    n += k;
    h += k / perWin * WIN_MIN / 60;
  }
  return { h, n };
}
// fabricação: a receita de mais XP por minuto de coleta em cada nível (quem coleta os próprios ingredientes)
// minutos para coletar os ingredientes (cada coleta tem a raridade sorteada: resCost coletas por unidade)
const gatherSecAvg = (lv) => GATHER_WALK_S + avgR((r) => G.gatherSeconds(lv, r, 0));
const ingredientMinutes = (r) => Object.entries(r.cost).reduce((s, [it, q]) => s + q * G.resCost(it) * gatherSecAvg(G.ITEMS[it].lv), 0) / 60;
function crafting(job, mult) {
  let h = 0, crafts = 0, res = 0, lv = 1, xp = 0;
  while (lv < G.JOB_MAX) {
    const list = G.JOB_RECIPE_IDS.map((id) => G.JOB_RECIPES[id]).filter((r) => r.job === job && r.lv <= lv && G.jobGrayMult(lv, r.lv) === 1);
    if (!list.length) return null;
    const best = list.reduce((a, b) => (b.xp / ingredientMinutes(b) > a.xp / ingredientMinutes(a) ? b : a));
    xp += Math.round(best.xp * mult);
    crafts++;
    res += Object.values(best.cost).reduce((s, q) => s + q, 0);
    h += ingredientMinutes(best) / 60;
    while (lv < G.JOB_MAX && xp >= G.jobXpToNext(lv)) { xp -= G.jobXpToNext(lv); lv++; }
  }
  return { h, crafts, res };
}
const perDay = { free: 24 * 60 / G.ENERGY.regenMinutes + G.DAILY_MISSIONS.reduce((s, m) => s + m.reward.energy, 0), sub: 24 * 60 / G.ENERGY.regenMinutes * G.ENERGY.sub.regenMult + G.DAILY_MISSIONS.reduce((s, m) => s + m.reward.energy, 0) };
console.log('\n=== Profissão do nível 1 ao 10 ===');
console.log('  (coleta: ' + GATHER_WALK_S + ' s por recurso andando e procurando, mais a espera; fabricação: coletando os próprios ingredientes)');
console.log('  ' + ''.padEnd(24) + pad('de graça', 18) + pad('pagando', 18));
const all = { free: [], paid: [] };
const show = (name, a, b, extra) => {
  all.free.push(a.h); all.paid.push(b.h);
  console.log('  ' + name.padEnd(24) + pad(fmt(a.h, 0) + ' h', 18) + pad(fmt(b.h, 0) + ' h', 18) + (extra ? '  ' + extra : ''));
};
const g1 = gathering(1), g2 = gathering(PAID);
show('Coleta (cada uma)', g1, g2, Math.round(g1.n) + ' / ' + Math.round(g2.n) + ' coletas · energia ' + Math.round(g1.energy) + ' (' + fmt(g1.energy / perDay.free, 1) + ' dias) / ' + Math.round(g2.energy) + ' (' + fmt(g2.energy / perDay.sub, 1) + ' dias com a assinatura)');
const t1 = trapper(1), t2 = trapper(PAID);
show('Caçador', t1, t2, Math.round(t1.n) + ' / ' + Math.round(t2.n) + ' extrações (sem energia; as lutas também sobem os monstros)');
for (const job of G.CRAFT_JOB_IDS) {
  const a = crafting(job, 1), b = crafting(job, PAID);
  show(G.JOBS[job].name, a, b, a.crafts + ' / ' + b.crafts + ' fabricações, ~' + Math.round(a.res) + ' / ' + Math.round(b.res) + ' ingredientes');
}
const mf = all.free.reduce((s, x) => s + x, 0) / all.free.length, mp = all.paid.reduce((s, x) => s + x, 0) / all.paid.length;
console.log('  Média: de graça ' + fmt(mf, 0) + ' h (alvo ~100: ' + (Math.abs(mf - 100) <= 15 ? 'ok' : 'FORA') + ') · pagando ' + fmt(mp, 0) + ' h (alvo ~50: ' + (Math.abs(mp - 50) <= 8 ? 'ok' : 'FORA') + ')');
console.log('  Energia por dia: de graça ' + perDay.free + ' (recuperação + missões diárias) · assinante ' + perDay.sub + ' (+ recargas com cristais)');
