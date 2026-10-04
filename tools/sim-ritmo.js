// =============================================================
// Simulador do ritmo de progressão (v0.21): quantas horas de jogo levam
//  - um monstro do nível 1 ao 100, e
//  - uma profissão do nível 1 ao 10,
// para quem joga de graça e para quem paga (Passe de Temporada premium e
// assinatura: PAID_XP em js/data/items.js).
// Uso: npm run sim-ritmo (ou node tools/sim-ritmo.js [sementes])
//
// ALVOS (pedidos do projeto; conferir depois de mexer na curva de XP, no XP
// das lutas, na divisão do XP, nas missões, em JOB_TUNING ou nas receitas):
//   monstro, em horas BATALHANDO, de graça (pedidos do dono do jogo: v0.36, e na v0.37 o dobro do tempo):
//     1 -> 20 ~4 h · 20 -> 40 ~8 h · 40 -> 60 ~12 h · 60 -> 80 ~20 h · 80 -> 90 ~30 h · 90 -> 100 ~60 h
//     (somando: 20 em 4 h, 40 em 12 h, 60 em 24 h, 80 em 44 h, 90 em 74 h e 100 em 134 h de batalha; com o tempo de
//     andar e conversar da história, ~138 h de jogo). Pagando (passe + assinatura, o dobro de XP): ~metade
//   história:          de graça até ~75 h de jogo (v0.37: o dobro da v0.36, que era ~38 h, junto com a curva)
//   profissão 1 -> 10: de graça ~100 h em média · pagando ~50 h
// v0.24 (XP pela diferença de nível, levelXpMult): inimigo 5 ou mais níveis abaixo do monstro
// mais fraco da luta não dá XP. Desde a v0.32 a escada das regiões vai até o 100 (Colina Nevada
// 51-58 ... o abismo do Vazio, 91-100). Desde a v0.36 a curva é em "vitórias por nível" (ECONOMY.xpCurve.wins) e as
// missões dão XP pelo nível delas (questLevelRewards).
//
// Modelo do monstro (o caminho de quem joga com a equipe de 3, todos no mesmo nível):
//  - a história (os 13 capítulos) como em tools/sim-economia.js: selvagens até o
//    topo da região (nas áreas que ainda rendem XP: pickZone), treinadores uma vez,
//    o chefe do capítulo (o Soberano; no Paraíso e no Vazio, o Boss Global, em grupo,
//    enfrentado 2 níveis abaixo dele e com a espera do grupo) e as missões do capítulo
//    (cada missão no capítulo da região do nível dela, com a XP no fim do capítulo); o
//    tempo do modelo vezes 1,5 (derrotas, idas à Curandeira, exploração) vira horas de
//    jogo. Horas BATALHANDO: as lutas (selvagens, treinadores, chefes, docilizar); o
//    resto (andar e conversar pela história, juntar o grupo) só conta nas horas de jogo.
//    No Vazio a história usa só a margem e as ilhas (até o 90);
//  - depois da história: farmar os Alfas da área que mais rende (o abismo do Vazio,
//    dentro do teto das lutas), 1 minuto de jogo por vitória (andar, a luta em 2x,
//    os menus), até o 100.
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
const STORY = ['bosque', 'rio', 'pantano', 'montanha', 'planicie', 'vulcao', 'ruinas', 'santuario', 'colina', 'laboratorio_destruido', 'nucleo', 'paraiso', 'vazio'];
const STORY_MAX_H = 75;      // v0.37: a história acompanha a curva de XP (o dobro da v0.36, que era ~38 h)
const MIN = { wild: 1.8, trainer: 1.5, boss: 2.5, potion: 0.5, chapter: 10, group: 10 };   // minutos do modelo (sim-economia; group: juntar o grupo do Boss Global)
const REAL = 1.5;          // modelo -> horas de jogo (como em sim-economia)
const FARM_MIN = 1.0;      // minutos de jogo por vitória farmando depois da história
const GATHER_WALK_S = 85;  // segundos por recurso fora a espera (andar, procurar um livre, trocar de mapa, concorrência)
const WIN_MIN = 1.0;       // Caçador: minutos por vitória
const PACK_SHARE = 0.25;   // um em cada quatro selvagens nasce em bando (PACK_CHANCE em server/world.js)
const PACK_AVG = Object.entries(G.PACK_SIZES).reduce((s, [n, w]) => s + n * w, 0) / Object.values(G.PACK_SIZES).reduce((s, w) => s + w, 0);
const PAID = 1 + G.PAID_XP.pass + G.PAID_XP.sub;   // passe premium + assinatura
// as faixas de nível e as horas BATALHANDO de cada uma (de graça), pedidas pelo dono do jogo (v0.36; v0.37: o dobro)
const BANDS = [[1, 20, 4], [20, 40, 8], [40, 60, 12], [60, 80, 20], [80, 90, 30], [90, 100, 60]];
const fmt = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const pad = (v, n) => String(v).padStart(n);

// ---------------- monstro ----------------
// XP pela diferença de nível (v0.24): a XP média de um Alfa da área para uma equipe de nível L (só os que o teto das
// lutas deixa enfrentar)
const zoneXp = (L, l) => { let s = 0, n = 0; for (let lv = l[0]; lv <= Math.min(l[1], L + G.LEVEL_CAP); lv++) { s += G.xpForEnemy(lv) * G.levelXpMult(L, lv); n++; } return n ? s / n : 0; };
// o jogador prefere as áreas que rendem: entre as do mapa (dentro do teto das lutas), as de pelo menos 70% da
// XP da melhor, pesadas pelo número de monstros
function pickZone(rng, zones, L) {
  const ok = zones.filter(([l]) => l[0] <= L + G.LEVEL_CAP);
  const best = Math.max(...ok.map(([l]) => zoneXp(L, l)));
  const good = ok.filter(([l]) => zoneXp(L, l) >= 0.7 * best);
  return rng.weighted(good.length ? good : ok);
}
// todas as áreas de selvagens do mundo (para o farm de depois da história); a Ilha dos Desafios (v0.37) fica de fora: só
// em grupo, com energia por luta e bandos muito mais fortes (é para cristais e DNA, não para subir de nível sozinho)
const ALL_ZONES = Object.values(C.maps).filter((m) => !m.challenge).flatMap((m) => (m.spawns || []).map((z) => z.levels));
// o chefe que fecha cada capítulo: o Soberano da região ou, no Paraíso e no Vazio, o Boss Global (em grupo; v0.32)
const bossOf = (mapId) => Object.values(C.bosses).find((b) => b.type === 'regional' && b.map === mapId) || Object.values(C.bosses).find((b) => b.type === 'global' && b.map === mapId) || null;
// as missões de cada capítulo (v0.36): cada uma no capítulo da primeira região cuja faixa chega ao nível dela
const bandTop = (mapId) => Math.max(...C.maps[mapId].spawns.map((z) => z.levels[1]));
const QUESTS_OF = STORY.map(() => []);
for (const q of Object.values(C.quests)) { const i = STORY.findIndex((id) => bandTop(id) >= q.level); QUESTS_OF[i < 0 ? STORY.length - 1 : i].push(q); }
// do 1 ao 5 (os iniciais já vêm no 5): as vitórias de cada nível contra um Alfa do mesmo nível, em minutos de batalha
const PRE_MIN = (() => { let w = 0; for (let l = 1; l < 5; l++) w += G.xpWinsAt(l); return w * MIN.wild * REAL; })();
function story(seed, mult) {
  const rng = G.makeRng(seed);
  // minutes: tempo do modelo (tudo); battle: só as lutas (selvagens, treinadores, chefes, docilizar)
  const st = { L: 5, xp: 0, minutes: 0, battle: 0, marks: {}, chapters: {} };
  const fight = (m) => { st.minutes += m; st.battle += m; };
  const gain = (each) => {
    st.xp += each * mult;
    while (st.L < G.MAX_LEVEL && st.xp >= G.xpToNext(st.L)) { st.xp -= G.xpToNext(st.L); st.L++; st.marks[st.L] = { battle: (st.battle * REAL + PRE_MIN) / 60, play: (st.minutes * REAL + PRE_MIN) / 60 }; }
  };
  STORY.forEach((mapId, ch) => {
    const map = C.maps[mapId];
    const boss = bossOf(mapId);
    // as áreas da história: no Vazio, só as da margem e das ilhas (o abismo, do 91 ao 100, é o farm de depois)
    const all = map.spawns.map((z) => [z.levels, z.max || 1]);
    const zones = boss && boss.type === 'global' ? all.filter(([l]) => l[1] <= boss.mon.level) : all;
    const lo = Math.min(...zones.map(([l]) => l[0])), hi = Math.max(...zones.map(([l]) => l[1]));
    // sobe até o topo da região (o Soberano fica no topo); o Boss Global, em grupo, se enfrenta 2 níveis abaixo dele
    const target = !boss ? hi : boss.type === 'regional' ? Math.max(hi, boss.mon.level) : Math.min(hi, boss.mon.level - 2);
    st.minutes += MIN.chapter;
    for (const n of Object.values(C.npcs)) {
      if (n.map !== mapId || !n.trainer) continue;
      const team = n.trainer.team ? n.trainer.team.map((m) => m.level) : [lo, lo + 1];
      gain(G.xpShare(team.reduce((s, lv) => s + G.xpForEnemy(lv) * G.levelXpMult(st.L, lv), 0) * E.xpTrainerMult, 3));
      fight(MIN.trainer);
    }
    let guard = 0;
    while (st.L < target && guard++ < 20000) {
      const l = pickZone(rng, zones, st.L);
      const lv = rng.int(l[0], Math.min(l[1], st.L + G.LEVEL_CAP));
      gain(G.xpShare(G.xpForEnemy(lv) * G.levelXpMult(st.L, lv) * E.wildAlphaMult, 3));
      fight(MIN.wild);
    }
    fight(2 * (MIN.wild + 2 * MIN.potion));   // docilizar 2
    // o chefe (XP como em server/bosses.js: x4 o Soberano, x6 o Global; o Global se espera juntar o grupo)
    if (boss) {
      gain(G.xpShare(G.xpForEnemy(boss.mon.level) * G.levelXpMult(st.L, boss.mon.level) * (boss.type === 'global' ? 6 : 4), 3));
      fight(2 * MIN.boss);
      if (boss.type === 'global') st.minutes += MIN.group;
    }
    // as missões do capítulo (v0.36): a XP pelo nível de cada uma, para cada monstro da equipe
    for (const q of QUESTS_OF[ch]) gain(G.questLevelRewards(q.level, q.main).xp);
    st.chapters[mapId] = { L: st.L, h: (st.minutes * REAL + PRE_MIN) / 60, b: (st.battle * REAL + PRE_MIN) / 60 };
  });
  return { L: st.L, xp: st.xp, hours: (st.minutes * REAL + PRE_MIN) / 60, battle: (st.battle * REAL + PRE_MIN) / 60, marks: st.marks, chapters: st.chapters };
}
// depois da história: farmar a área que mais rende (o fundo do Vazio) até o 100, FARM_MIN minutos por vitória
function farm(L0, xp0, mult, rng) {
  let L = L0, xp = xp0, min = 0;
  const marks = {};
  for (let guard = 0; L < G.MAX_LEVEL && guard < 2e6; guard++) {
    const best = ALL_ZONES.filter((z) => z[0] <= L + G.LEVEL_CAP).reduce((a, b) => (zoneXp(L, b) > zoneXp(L, a) ? b : a));
    if (!(zoneXp(L, best) > 0)) break;   // nenhuma área dá XP: o teto
    const lv = rng.int(best[0], Math.min(best[1], L + G.LEVEL_CAP));
    xp += G.xpShare(G.xpForEnemy(lv) * G.levelXpMult(L, lv) * E.wildAlphaMult, 3) * mult;
    min += FARM_MIN;
    while (L < G.MAX_LEVEL && xp >= G.xpToNext(L)) { xp -= G.xpToNext(L); L++; marks[L] = min / 60; }
  }
  return { L, hours: min / 60, marks };
}
function monster(mult, seeds = SEEDS) {
  const runs = [];
  for (let s = 1; s <= seeds; s++) {
    const st = story(s * 7919, mult);
    const f = farm(st.L, st.xp, mult, G.makeRng(s * 104729));
    // marcas por nível: horas de batalha e de jogo até chegar nele
    const marks = Object.assign({}, st.marks);
    for (const [k, v] of Object.entries(f.marks)) marks[k] = { battle: st.battle + v, play: st.hours + v };
    runs.push({ storyH: st.hours, storyB: st.battle, storyL: st.L, top: f.L, total: st.hours + f.hours, battle: st.battle + f.hours, chapters: st.chapters, marks });
  }
  const avg = (fn) => runs.reduce((s, r) => s + fn(r), 0) / runs.length;
  // a marca de um nível (horas de batalha ou de jogo); o 1 vale 0
  const mark = (L, k = 'battle') => (L <= 1 ? 0 : runs.every((r) => r.marks[L] != null) ? avg((r) => r.marks[L][k]) : null);
  return { storyH: avg((r) => r.storyH), storyB: avg((r) => r.storyB), storyL: avg((r) => r.storyL), top: Math.min(...runs.map((r) => r.top)),
    total: avg((r) => r.total), battle: avg((r) => r.battle),
    chapter: (id) => ({ L: avg((r) => r.chapters[id].L), h: avg((r) => r.chapters[id].h) }), mark,
    bands: BANDS.map(([a, b, want]) => ({ a, b, want, h: mark(b) != null && mark(a) != null ? mark(b) - mark(a) : null })) };
}
const bandOk = (x, paid) => x.h != null && Math.abs(x.h - x.want / (paid ? 2 : 1)) <= Math.max(0.5, 0.15 * x.want / (paid ? 2 : 1));

function main() {
  console.log('=== Monstro do nível 1 ao 100 (' + SEEDS + ' jogadores simulados) ===');
  console.log('  (história com a equipe de 3 nas áreas que rendem XP, ' + STORY.length + ' capítulos e as missões; depois, farmando a área que mais rende, ' + fmt(FARM_MIN, 1) + ' min por vitória)');
  console.log('  XP pela diferença de nível (v0.24): inimigo ' + Math.round(1 / G.XP_LEVEL.below) + ' ou mais níveis abaixo do mais fraco da luta não dá XP');
  const res = [['De graça, equipe de 3', monster(1), false], ['Pagando, equipe de 3', monster(PAID), true]];
  console.log('  Horas BATALHANDO em cada faixa (alvo de graça; pagando, a metade):');
  console.log('  ' + ''.padEnd(26) + BANDS.map(([a, b]) => pad(a + '→' + b, 10)).join('') + pad('1→100', 10));
  console.log('  ' + 'alvo (de graça)'.padEnd(26) + BANDS.map(([, , w]) => pad(fmt(w, 0) + ' h', 10)).join('') + pad(BANDS.reduce((s, x) => s + x[2], 0) + ' h', 10));
  for (const [name, r, paid] of res) {
    console.log('  ' + name.padEnd(26) + r.bands.map((x) => pad(x.h == null ? '-' : fmt(x.h, 1) + ' h' + (bandOk(x, paid) ? '' : '!'), 10)).join('') + pad(fmt(r.battle, 0) + ' h', 10));
  }
  const free = res[0][1], paid = res[1][1];
  console.log('  Horas de jogo (com andar e conversar na história): de graça ' + fmt(free.total, 0) + ' h (história ' + fmt(free.storyH, 1) + ' h até o nv' + Math.round(free.storyL) + ', ' + fmt(free.storyB, 1) + ' h batalhando) · pagando ' + fmt(paid.total, 0) + ' h (história ' + fmt(paid.storyH, 1) + ' h)');
  console.log('  Capítulos (de graça): ' + STORY.map((id) => { const c = free.chapter(id); return id + ' nv' + Math.round(c.L) + ' ' + fmt(c.h, 0) + ' h'; }).join(' · '));
  const sh = free.storyH;
  const bandsOk = free.bands.every((x) => bandOk(x, false)) && paid.bands.every((x) => bandOk(x, true));
  console.log('  Alvos: faixas de nível (' + (bandsOk ? 'ok' : 'FORA: "!" acima') + ') · história de graça até ~' + STORY_MAX_H + ' h de jogo (' + (sh <= STORY_MAX_H + 2 ? 'ok' : 'FORA') + ': ' + fmt(sh, 0) + ' h)');
  let xpAll = 0;
  for (let l = 1; l < G.MAX_LEVEL; l++) xpAll += G.xpToNext(l);
  console.log('  XP total do 1 ao 100: ' + Math.round(xpAll).toLocaleString('pt-BR') + ' · vitórias por nível contra um Alfa do mesmo nível (equipe de 3): '
    + [5, 20, 40, 60, 80, 85, 89, 90, 95, 99].map((L) => 'nv' + L + ' ' + fmt(G.xpWinsAt(L), 1)).join(' · '));
}

if (require.main === module) {
  main();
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
    const list = G.JOB_RECIPE_IDS.map((id) => G.JOB_RECIPES[id]).filter((r) => r.job === job && r.lv <= lv && !r.quest && !r.event && G.jobGrayMult(lv, r.lv) === 1);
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
}

module.exports = { monster, BANDS, bandOk, G, E };
