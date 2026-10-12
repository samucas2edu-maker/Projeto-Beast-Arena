// =============================================================
// Simulador da economia: um jogador que segue a história (capítulos 1
// a 13) com uma equipe de 3 monstros, e o que ele ganha e gasta de XP,
// ouro, DNA e cristais. Serve para balancear as recompensas por batalha
// (js/data/items.js › ECONOMY e a curva de XP em js/monster.js) e as
// recompensas das missões e chefes (conteudo/).
//
// Modelo (por capítulo, na região dele):
//  - vence os treinadores do mapa uma vez e o Soberano (2 tentativas);
//  - luta contra selvagens até a equipe chegar ao topo da faixa de níveis
//    da região (o Soberano do capítulo fica mais ou menos nesse nível), nas
//    áreas que ainda rendem XP (v0.24: XP pela diferença de nível, levelXpMult;
//    pickZone fica com as áreas de pelo menos 70% da XP da melhor);
//  - dociliza 2 monstros (v0.42: com a poção do estágio, a mais forte da loja que já abriu) e liberta 2 que sobraram;
//  - faz a missão principal e as secundárias da região;
//  - joga 1 hora por dia (recompensa diária).
// Tempo: selvagem 1,8 min por vitória (o Alfa vale por 3: luta mais longa e algumas derrotas
// com idas à Curandeira), treinador 1,5 min, chefe 2,5 min por tentativa, cada poção 0,5 min,
// 10 min por capítulo andando e conversando.
//
// Alvos usados na calibração (tempo do modelo; no jogo de verdade, com derrotas, idas à
// Curandeira e exploração, conte ~1,5x):
//   v0.23: as regiões são uma escada do 1 ao 50 (cada uma começa onde a anterior termina; o Soberano
//   no topo) e a história leva ao 50: ~12 a 14 h de modelo (~18 a 21 h de jogo; antes o 50 chegava no
//   mesmo tempo, farmando o Santuário) · cada capítulo de ~1 a 2,5 h, sem capítulo vazio
//   ouro: dá para docilizar sempre; a Poção Soberana (600) cabe a partir do cap. 3–4
//   DNA: no fim da história (nível 50), ~25–35% das melhorias possíveis de uma equipe de 3
//   cristais grátis: ~500–700 na história; depois, pouco (diária ~20 por semana + prêmios do Coliseu):
//   o resto vem do Mercado (vendendo ouro, DNA e monstros para quem compra cristais)
//   v0.32: a história continua até o 88 (capítulos 9 a 13: Colina Nevada, Laboratório Destruído, Núcleo da Terra,
//   O Paraíso e O Vazio; a Baleia Celeste e A Verdade em grupo): ~25 h de modelo (~37 h de jogo, até 2x a de antes)
//   v0.36 (recompensas pelo nível, pedido do dono do jogo): ouro, DNA e cristais das lutas sobem com o nível do inimigo
//   (battleGold, battleDna, winCrystals: os cristais com chance por vitória), os drops ficam mais raros (dropRates; aqui
//   vendidos pelo preço de venda) e as missões pagam pelo nível delas (questLevelRewards, com XP; cada missão no capítulo
//   da região do nível dela, como em tools/sim-ritmo.js). Alvos: ouro dá para docilizar sempre; DNA no fim da história
//   (nível ~88) ~90–130% do que custa melhorar TUDO numa equipe de 3; cristais grátis na história ~1100–1600 (os das
//   lutas são ~1/5 disso), e farmando do 90 ao 100 ~10–20 por hora
//   v0.37 (o dono do jogo pediu o dobro do tempo para subir de nível): a história tem o dobro de lutas, então o DNA de
//   cada luta caiu pela metade (dnaWild) e os cristais das missões principais um pouco, para os mesmos alvos no fim da
//   história (DNA ~90–130%, cristais ~1100–1600); o ouro por luta não mudou (não tem teto)
//   v0.42 (poções por estágio, pedido do dono do jogo): cada poção da loja abre num nível e vale inteira até o estágio dela
//   (upTo; acima, cai rápido). Alvo: docilizar com a poção do estágio custa de ~1,5 a ~6 vitórias de ouro (a coluna
//   "poções": o ouro por docilização e quantas vitórias de um Alfa do nível do capítulo ele vale), subindo com a jornada;
//   no Vazio, mais (os monstros de lá passam do nível da equipe e a docilização pela diferença de nível pesa)
//
// Uso: node tools/sim-economia.js [sementes]
// =============================================================
'use strict';
const { loadShared } = require('../server/shared');
const { loadContent } = require('../server/content');

const G = loadShared();
const C = loadContent(G);
const E = G.ECONOMY;
const SEEDS = +(process.argv[2] || 20);
const STORY = ['bosque', 'rio', 'pantano', 'montanha', 'planicie', 'vulcao', 'ruinas', 'santuario', 'colina', 'laboratorio_destruido', 'nucleo', 'paraiso', 'vazio'];
const MIN = { wild: 1.8, trainer: 1.5, boss: 2.5, potion: 0.5, chapter: 10, group: 10 };   // group: juntar o grupo do Boss Global
const DAY_MIN = 60;   // 1 hora de jogo por dia
// as poções de docilização da loja de ouro (v0.42: a escada por estágio; nem as do Fabricante, nem as da Loja de Cristais)
const SHOP_POTIONS = ['docile', 'serene', 'harmony', 'ethereal', 'astral'];

// XP pela diferença de nível (v0.24): a XP média de um Alfa da área para uma equipe de nível L, e a escolha da área
// (as de pelo menos 70% da melhor, pesadas pelo número de monstros; dentro do teto das lutas)
const zoneXp = (L, l) => { let s = 0; for (let lv = l[0]; lv <= l[1]; lv++) s += G.xpForEnemy(lv) * G.levelXpMult(L, lv); return s / (l[1] - l[0] + 1); };
function pickZone(rng, zones, L) {
  const ok = zones.filter(([l]) => l[0] <= L + G.LEVEL_CAP);
  const best = Math.max(...ok.map(([l]) => zoneXp(L, l)));
  const good = ok.filter(([l]) => zoneXp(L, l) >= 0.7 * best);
  return rng.weighted(good.length ? good : ok);
}

// as missões de cada capítulo (v0.36): cada uma no capítulo da primeira região cuja faixa chega ao nível dela
const bandTop = (mapId) => Math.max(...C.maps[mapId].spawns.map((z) => z.levels[1]));
const QUESTS_OF = STORY.map(() => []);
for (const q of Object.values(C.quests)) { const i = STORY.findIndex((id) => bandTop(id) >= q.level); QUESTS_OF[i < 0 ? STORY.length - 1 : i].push(q); }

// quanto custa melhorar tudo num monstro (atributos, habilidades), no nível dado
function maxUpgradeCost(level) {
  const m = { level, genes: {}, partLv: {} };
  let total = 0;
  for (const k of G.STAT_KEYS) for (let r = 0; r < G.GENE_MAX; r++) { m.genes[k] = r; total += G.geneCost(m, k); }
  for (const k of G.PART_LV_SLOTS) for (let l = 1; l < G.PART_LV_MAX; l++) { m.partLv[k] = l; total += G.partLvCost(m, k); }
  return total;
}

function run(seed) {
  const rng = G.makeRng(seed);
  const st = { L: 5, xp: [0, 0, 0], gold: E.startGold, dna: 0, crystals: 0, battleCrystals: 0, minutes: 0, wins: 0, docilized: 0, trainerWins: 0, bossWins: 0, questsDone: 0, trainers: 0, released: 0, goldSpent: 0, potionTries: {} };
  const achDone = new Set();
  const rows = [];
  const giveRewards = (r) => { if (!r) return; st.gold += r.gold || 0; st.dna += r.dna || 0; st.crystals += r.crystals || 0; if (r.xp) gainXp(r.xp); };
  // cristais de uma vitória (sorteio com a chance do nível, como no servidor)
  const winCr = (lv, kind) => { const w = G.winCrystals(lv, kind); if (rng() < w.chance) { st.crystals += w.n; st.battleCrystals += w.n; } };
  // o que um selvagem deixa cair, vendido (valor esperado pelo nível: material, essência e consumível; a poção fica)
  const dropGold = (lv) => { const d = G.dropRates(lv), tw = Object.values(d.consumables).reduce((a, b) => a + b, 0);
    return d.material * 8 + d.essence * 25 + d.consumable * Object.entries(d.consumables).reduce((a, [id, w]) => a + w / tw * G.ITEMS[id].sell, 0); };
  // XP para os 3 monstros da equipe (todos no mesmo nível)
  const gainXp = (each) => {
    st.xp[0] += each;
    while (st.xp[0] >= G.xpToNext(st.L)) { st.xp[0] -= G.xpToNext(st.L); st.L++; }
  };
  const checkAch = () => {
    for (const [id, a] of Object.entries(C.achievements)) {
      if (achDone.has(id)) continue;
      const g = a.goal;
      const v = g.type === 'stat' ? st[g.stat] || 0 : g.type === 'level' ? st.L : g.type === 'trainers' ? st.trainers : g.type === 'quests' ? st.questsDone : g.type === 'monsters' ? 3 + st.docilized - st.released : 0;
      if (v >= (g.count || Infinity)) { achDone.add(id); giveRewards(a.rewards); }
    }
  };
  let prevMinutes = 0, dailyGiven = 0;
  const daily = C.world.daily || [];
  STORY.forEach((mapId, ch) => {
    const map = C.maps[mapId];
    // o chefe do capítulo: o Soberano ou, no Paraíso e no Vazio, o Boss Global (v0.32; no Vazio, a história fica nas
    // áreas até o nível dele: o abismo, do 91 ao 100, é o farm de depois)
    const boss = Object.values(C.bosses).find((b) => b.type === 'regional' && b.map === mapId) || Object.values(C.bosses).find((b) => b.type === 'global' && b.map === mapId);
    const all = map.spawns.map((z) => [z.levels, z.max || 1]);
    const zones = boss && boss.type === 'global' ? all.filter(([l]) => l[1] <= boss.mon.level) : all;
    const lo = Math.min(...zones.map(([l]) => l[0])), hi = Math.max(...zones.map(([l]) => l[1]));
    const target = !boss ? hi : boss.type === 'regional' ? Math.max(hi, boss.mon.level) : Math.min(hi, boss.mon.level - 2);
    const c0 = { gold: st.gold, dna: st.dna, crystals: st.crystals, minutes: st.minutes, wild: 0, spent: st.goldSpent };
    st.minutes += MIN.chapter;
    // treinadores do mapa (uma vez cada)
    for (const n of Object.values(C.npcs)) {
      if (n.map !== mapId || !n.trainer) continue;
      const team = n.trainer.team ? n.trainer.team.map((m) => m.level) : [lo, lo + 1];
      const total = team.reduce((s, lv) => s + G.xpForEnemy(lv) * G.levelXpMult(st.L, lv), 0) * E.xpTrainerMult;
      gainXp(G.xpShare(total, 3));
      const avg = team.reduce((s, x) => s + x, 0) / team.length;
      st.gold += Math.round(G.battleGold(avg, 'trainer') * team.length);
      st.dna += team.reduce((s, lv) => s + G.battleDna(lv, 'trainer'), 0);
      winCr(avg, 'trainer');
      st.trainerWins++; st.trainers++; st.wins++;
      st.minutes += MIN.trainer;
    }
    // selvagens até o topo da faixa (nas áreas que rendem XP)
    let guard = 0;   // (segurança contra laço infinito se os números ficarem absurdos)
    while (st.L < target && guard++ < 20000) {
      const l = pickZone(rng, zones, st.L);
      const lv = rng.int(l[0], Math.min(l[1], st.L + G.LEVEL_CAP));
      gainXp(G.xpShare(G.xpForEnemy(lv) * G.levelXpMult(st.L, lv) * E.wildAlphaMult, 3));
      st.gold += G.battleGold(lv, 'wild') * E.wildAlphaMult;
      st.gold += Math.round(dropGold(lv));   // o que caiu, vendido
      st.dna += G.battleDna(lv, 'wild') * E.wildAlphaMult;
      winCr(lv, 'wild');
      st.wins++; c0.wild++;
      st.minutes += MIN.wild;
    }
    // docilizar 2 e libertar 2 (v0.42: com a poção do estágio, a mais forte da loja no nível dele entre as que já abriram
    // para a equipe; a chance é a do servidor, tameChance com potionEfficacy)
    for (let i = 0; i < 2; i++) {
      const lv = rng.int(lo, hi);
      const wild = { family: 'canine', docility: 0.45, level: lv };
      const chanceOf = (id) => G.tameChance(wild, st.L, G.potionEfficacy(id, wild), 0);
      const pot = SHOP_POTIONS.filter((id) => G.potionShopLevel(id) <= st.L).sort((a, b) => chanceOf(b) - chanceOf(a) || G.POTIONS[a].price - G.POTIONS[b].price)[0];
      const chance = chanceOf(pot), price = G.POTIONS[pot].price;
      let tries = 0;
      do { tries++; } while (rng() >= chance && tries < 30);
      st.potionTries[pot] = (st.potionTries[pot] || 0) + tries;
      st.gold -= tries * price; st.goldSpent += tries * price;
      st.minutes += tries * MIN.potion + MIN.wild;
      st.docilized++;
      st.dna += G.releaseDna({ level: lv });
      st.released++;
    }
    // o chefe (2 tentativas, a segunda vence; o Global em grupo, x6 de XP)
    if (boss) {
      const glob = boss.type === 'global';
      gainXp(G.xpShare(G.xpForEnemy(boss.mon.level) * G.levelXpMult(st.L, boss.mon.level) * (glob ? 6 : 4), 3));
      giveRewards(boss.rewards);
      st.dna += E.bossDna[boss.type][0] + E.bossDna[boss.type][1] * boss.mon.level;
      st.crystals += Math.round(E.bossFirstCrystals[boss.type][0] + E.bossFirstCrystals[boss.type][1] * boss.mon.level);
      st.bossWins++; st.wins++;
      st.minutes += 2 * MIN.boss + (glob ? MIN.group : 0);
    }
    // missões do capítulo (v0.36: cada uma no capítulo da região do nível dela): o prêmio pelo nível (questLevelRewards,
    // com XP) mais o que o conteúdo der
    for (const q of QUESTS_OF[ch]) {
      const lv = G.questLevelRewards(q.level, q.main);
      giveRewards({ xp: lv.xp, gold: lv.gold + (q.rewards.gold || 0), dna: lv.dna + (q.rewards.dna || 0), crystals: lv.crystals + (q.rewards.crystals || 0) });
      st.questsDone++;
    }
    // recompensa diária (1 hora por dia)
    const days = Math.floor(st.minutes / DAY_MIN);
    while (dailyGiven < days && daily.length) { giveRewards(daily[dailyGiven % daily.length]); dailyGiven++; }
    checkAch();
    rows.push({ id: mapId, level: st.L, target, wild: c0.wild, min: st.minutes - c0.minutes, total: st.minutes, gold: st.gold - c0.gold, goldBal: st.gold, dna: st.dna - c0.dna, dnaTotal: st.dna, crystals: st.crystals,
      spent: st.goldSpent - c0.spent, perWin: G.battleGold(target, 'wild') * E.wildAlphaMult });
    prevMinutes = st.minutes;
  });
  return { rows, st };
}

// média de várias sementes
const all = [];
for (let s = 1; s <= SEEDS; s++) all.push(run(s * 7919));
const avg = (f) => all.reduce((s, r) => s + f(r), 0) / all.length;
const n = all[0].rows.length;
const pad = (x, w) => String(x).padStart(w);
console.log('Economia da história (' + SEEDS + ' jogadores simulados, equipe de 3, 1 h por dia)\n');
console.log('capítulo   nível  selvagens   tempo   acumulado    ouro (+cap / saldo)    DNA (+cap / total)   cristais   poções (ouro por docilização / vitórias)');
for (let i = 0; i < n; i++) {
  const r = (f) => avg((x) => f(x.rows[i]));
  const row = all[0].rows[i];
  console.log(row.id.padEnd(10) + pad(Math.round(r((x) => x.level)), 5) + pad(Math.round(r((x) => x.wild)), 10) + pad((r((x) => x.min) / 60).toFixed(1) + ' h', 9)
    + pad((r((x) => x.total) / 60).toFixed(1) + ' h', 11) + pad(Math.round(r((x) => x.gold)), 11) + ' /' + pad(Math.round(r((x) => x.goldBal)), 7)
    + pad(Math.round(r((x) => x.dna)), 13) + ' /' + pad(Math.round(r((x) => x.dnaTotal)), 6) + pad(Math.round(r((x) => x.crystals)), 11)
    + pad(Math.round(r((x) => x.spent) / 2), 10) + ' / ' + (r((x) => x.spent) / 2 / r((x) => x.perWin)).toFixed(1));
}
const lastL = Math.round(avg((x) => x.st.L));
const teamMax = 3 * maxUpgradeCost(lastL);
const dnaPct = avg((x) => x.st.dna) / teamMax * 100, crFree = avg((x) => x.st.crystals);
console.log('\nNo fim da história: nível ' + lastL + ', ' + Math.round(avg((x) => x.st.dna)) + ' DNA ganhos; melhorar TUDO numa equipe de 3 custa ' + teamMax + ' DNA ('
  + Math.round(dnaPct) + '%; alvo 90–130%: ' + (dnaPct >= 90 && dnaPct <= 130 ? 'ok' : 'FORA') + '). Cristais grátis: ' + Math.round(crFree) + ' (alvo 1100–1600: ' + (crFree >= 1100 && crFree <= 1600 ? 'ok' : 'FORA') + '; '
  + Math.round(avg((x) => x.st.battleCrystals)) + ' das lutas). Ouro gasto em poções: ' + Math.round(avg((x) => x.st.goldSpent)) + ' ('
  + SHOP_POTIONS.map((id) => G.POTIONS[id].name + ' ' + Math.round(avg((x) => x.st.potionTries[id] || 0))).join(', ') + ' tentativas).');
// farmando do 90 ao 100 (1 vitória por minuto no abismo do Vazio, 91 a 100): cristais, ouro e DNA por hora
{
  let cr = 0, gold = 0, dna = 0;
  for (let lv = 91; lv <= 100; lv++) { const w = G.winCrystals(lv, 'wild'); cr += w.chance * w.n; gold += G.battleGold(lv, 'wild') * E.wildAlphaMult; dna += G.battleDna(lv, 'wild') * E.wildAlphaMult; }
  const perH = (v) => Math.round(v / 10 * 60);
  console.log('Farmando do 90 ao 100 (1 vitória por minuto no abismo do Vazio): ~' + perH(cr) + ' cristais, ~' + perH(gold) + ' de ouro e ~' + perH(dna) + ' de DNA por hora (alvo de cristais 10–20: ' + (perH(cr) >= 10 && perH(cr) <= 20 ? 'ok' : 'FORA') + ').');
}
console.log('Por semana jogando 1 h por dia depois da história: diária ' + (C.world.daily || []).reduce((s, r) => s + (r.crystals || 0), 0) + ' cristais + Coliseu e conquistas.');
