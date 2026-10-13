'use strict';
// =============================================================
// Itens, loja e economia.
// Docilização: chance = docilidade do monstro x eficácia da poção
// ("cada monstro e cada poção tem uma porcentagem de chance").
// =============================================================

const POTIONS = {
  // tutorial (v0.41, pedido do dono do jogo): todo treinador começa com uma, para ver como a docilização funciona no
  // primeiro monstro. Docila com certeza (sure) e é presa à conta (bound: não se vende, não se troca, não vai ao Mercado,
  // não está em loja nenhuma e não é prêmio do conteúdo)
  apprentice: { name: 'Poção do Aprendiz', efficacy: 1.00, price: 0, sure: true, bound: true, color: '#8dffb0', desc: 'Presente do tutorial: docila com certeza (100%) um monstro selvagem vencido, para você ver como a docilização funciona.' },
  // v0.42 (pedido do dono do jogo: "mais variedade de poções de captura e preços condizentes com cada estágio do jogo"):
  // uma escada de poções, cada uma mais forte e mais cara que a anterior. A loja só oferece cada uma quando o monstro mais
  // forte do jogador chega ao nível dela (level) e cada uma é feita para um estágio: até o nível upTo a eficácia é a cheia
  // e, contra selvagens acima dele, cai POTION_STAGE.perLevel por nível (até POTION_STAGE.min dela). Mais as especiais,
  // fracas no geral e fortes no caso delas (vsPack: monstro de bando; vsRare: raças raras, Míticos e Deuses). Tudo pela
  // mesma conta no servidor e na tela (potionEfficacy)
  docile:  { name: 'Poção Dócil',    efficacy: 0.65, price: 50,   level: 1,  upTo: 19, color: '#7dd3fc', desc: 'Poção básica de docilização (eficácia 65%), boa até o nível 19.' },
  serene:  { name: 'Poção Serena',   efficacy: 0.85, price: 150,  level: 12, upTo: 31, color: '#a78bfa', desc: 'Poção refinada (eficácia 85%), boa até o nível 31.' },
  harmony: { name: 'Poção Harmonia', efficacy: 1.00, price: 400,  level: 26, upTo: 50, color: '#fcd34d', desc: 'Poção forte (eficácia 100%), boa até o nível 50.' },
  ethereal: { name: 'Poção Etérea',  efficacy: 1.10, price: 900,  level: 38, upTo: 74, color: '#b8f1ff', desc: 'Destilada nas Ruínas (eficácia 110%), boa até o nível 74.' },
  astral:  { name: 'Poção Astral',   efficacy: 1.20, price: 2000, level: 51, color: '#c9a7ff', desc: 'A mais forte da loja (eficácia 120%), boa em qualquer nível.' },
  pack:    { name: 'Poção do Bando', efficacy: 0.80, vsPack: 1.5, price: 350, level: 14, upTo: 50, color: '#ffb36b', desc: 'Feita para bandos: eficácia 80% e, num monstro de bando, 120% (×1,5). Boa até o nível 50.' },
  divine:  { name: 'Poção Divina',   efficacy: 0.80, vsRare: 1.8, price: 1200, level: 30, color: '#fff2b0', desc: 'Para os raros: eficácia 80% e, em Deuses e Criaturas Míticas, 144% (×1,8). Boa em qualquer nível.' },
  // só o Fabricante de Poções faz (craft: não estão à venda nas lojas; js/data/jobs.js): continuam as melhores (v0.42)
  radiant: { name: 'Poção Radiante', efficacy: 1.25, price: 0, craft: true, color: '#ffe08a', desc: 'Só o Fabricante de Poções faz (nível 6): eficácia 125%, melhor que a Astral da loja.' },
  primordial: { name: 'Poção Primordial', efficacy: 1.40, price: 0, craft: true, color: '#ff8af0', desc: 'Só o Fabricante de Poções faz (nível 9): eficácia 140%, a melhor para monstros selvagens.' },
  // v0.40 (pedido do dono do jogo): as poções que se compram com cristais (dinheiro de verdade) não dependem de sorte:
  // docilizam com certeza (sure), com as regras de sempre (selvagem vencido, nível máximo de docilização; chefe só com
  // a dele). crystalOnly: só na Loja de Cristais (nunca na loja de ouro da vila, nas missões nem no Fabricante)
  harmonySure: { name: 'Poção Harmonia Garantida', efficacy: 1.00, price: 0, sure: true, crystalOnly: true, color: '#fff0a8', desc: 'Docilização garantida (100%) de um monstro selvagem vencido (do bando também). Só na Loja de Cristais.' },
  // especiais: as únicas que docilizam um chefe, logo depois de vencê-lo (uma tentativa por vitória)
  sovereign: { name: 'Poção Soberana', efficacy: 1.00, price: 600, color: '#ff9d5c', boss: 'regional', desc: 'Única poção capaz de docilizar um Soberano (Boss Regional) logo depois de vencê-lo. Uma tentativa por vitória.' },
  celestial: { name: 'Poção Celeste', efficacy: 1.00, price: 2500, color: '#9ff0ff', boss: 'global', desc: 'Única poção capaz de docilizar um Boss Global logo depois de vencê-lo. Uma tentativa por vitória.' },
  // as garantidas de chefe (Loja de Cristais, v0.40)
  sovereignSure: { name: 'Poção Soberana Garantida', efficacy: 1.00, price: 0, sure: true, crystalOnly: true, color: '#ffc46b', boss: 'regional', desc: 'Docilização garantida (100%) de um Soberano (Boss Regional) logo depois de vencê-lo. Uma por vitória. Só na Loja de Cristais.' },
  celestialSure: { name: 'Poção Celeste Garantida', efficacy: 1.00, price: 0, sure: true, crystalOnly: true, color: '#d6fbff', boss: 'global', desc: 'Docilização garantida (100%) de um Boss Global logo depois de vencê-lo. Uma por vitória. Só na Loja de Cristais.' },
};
const POTION_IDS = ['apprentice', 'docile', 'serene', 'harmony', 'ethereal', 'astral', 'pack', 'divine', 'radiant', 'primordial', 'harmonySure', 'sovereign', 'celestial', 'sovereignSure', 'celestialSure'];
const WILD_POTION_IDS = POTION_IDS.filter((id) => !POTIONS[id].boss);   // as que servem para monstros selvagens
// eficácia da poção neste selvagem (v0.42): a base; nas especiais, o bônus do caso delas (opts.pack: luta contra bando);
// e, acima do estágio da poção (upTo), a queda por nível (potionStageMult)
const RARE_RARITIES = ['rare', 'legendary'];
const POTION_STAGE = { perLevel: 0.08, min: 0.1 };
function potionStageMult(id, level) {
  const P = POTIONS[id];
  if (!P || !P.upTo || !((level || 1) > P.upTo)) return 1;
  return Math.max(POTION_STAGE.min, 1 - POTION_STAGE.perLevel * ((level || 1) - P.upTo));
}
const isRareWild = (wild) => !!(wild && FAMILIES[wild.family] && RARE_RARITIES.includes(FAMILIES[wild.family].rarity));
function potionEfficacy(id, wild, opts) {
  const P = POTIONS[id];
  if (!P) return 0;
  let e = P.efficacy;
  if (P.vsPack && opts && opts.pack) e *= P.vsPack;
  if (P.vsRare && isRareWild(wild)) e *= P.vsRare;
  return e * potionStageMult(id, wild && wild.level);
}
// a loja só oferece a poção quando o monstro mais forte do jogador chega ao nível dela (v0.42)
const potionShopLevel = (id) => (POTIONS[id] && POTIONS[id].level) || 1;
// as poções de um tipo de chefe ('regional' ou 'global'): a comum (chance) e a garantida (Loja de Cristais)
function bossPotions(type) {
  return {
    chance: POTION_IDS.find((id) => POTIONS[id].boss === type && !POTIONS[id].sure) || null,
    sure: POTION_IDS.find((id) => POTIONS[id].boss === type && POTIONS[id].sure) || null,
  };
}

const ECONOMY = {
  startGold: 150,
  startPotions: { docile: 5, serene: 1, harmony: 0, apprentice: 1 },
  // v0.36 (pedido do dono do jogo): as recompensas sobem com o nível do monstro vencido e o da missão: maiores (ouro, DNA
  // e XP crescem mais rápido que o nível) e mais raras (cristais com chance que sobe com o nível: winCrystals; drops
  // melhores: dropRates). Ouro e DNA de vencer um inimigo: [base, por nível, por nível²] (o Alfa vale x2: wildAlphaMult;
  // o treinador, por monstro da equipe dele: battleGold, battleDna). Calibrado com tools/sim-economia.js
  goldWild: [12, 2, 0.025], goldTrainer: [30, 8, 0.1],
  rematchGoldMult: 0.5,
  rematchXpMult: 0.5,     // revanche contra treinador: metade da XP (o farm de verdade é na natureza)
  xpBase: 12, xpPerLevel: 7, xpLevelSq: 0.3,  // XP de vencer um inimigo: base + porNível x nível + quad x nível²
  // XP para o próximo nível (v0.36): as "vitórias por nível" contra um Alfa do mesmo nível com a equipe de 3, numa reta
  // entre os pontos [nível, vitórias], vezes a XP de uma dessas vitórias (alphaWinXp em js/monster.js). Calibrado com
  // tools/sim-ritmo.js para as horas de batalha pedidas pelo dono do jogo; na v0.37 ele pediu o dobro do tempo: 1→20 em
  // 4 h, 20→40 em 8 h, 40→60 em 12 h, 60→80 em 20 h, 80→90 em 30 h e 90→100 em 60 h (do 90 em diante é muito farm)
  xpCurve: { wins: [[1, 2], [20, 8.9], [40, 11.4], [60, 17.7], [80, 29], [90, 159], [100, 568]] },
  xpSplit: 0.625,         // XP dividida (xpShare): cada monstro além do primeiro soma 62,5% (sozinho 100%, 2: 81% cada, 3: 75% cada)
  xpTrainerMult: 1.3,
  wildAlphaMult: 2,       // selvagem (Alfa, vale por 3): XP, ouro e DNA da vitória x2
  packMult: 1.4,          // bando (v0.42, bem mais difícil que o Alfa): XP, ouro e DNA de 1,4 Alfa (cada vitória leva ~1,5 vez o tempo)
  // Ilha dos Desafios (v0.37, pedido do dono do jogo: "dão cristais e bastante DNA"): cada jogador que vence leva a XP,
  // o ouro e os achados de um bando, o DNA dele vezes dnaMult e cristais garantidos (server/challenge.js)
  challenge: { dnaMult: 8, crystals: 6 },
  xpKoMult: 0.5,          // participantes nocauteados recebem metade
  refightHpFrac: 0.15,    // documento: volta ao combate com 15% da vida do monstro
  // DNA: ganho ao vencer (por inimigo, [base, por nível, por nível²]) e ao libertar monstros; gasto no Laboratório
  // (v0.37: metade do da v0.36, porque a história tem o dobro de lutas com a curva de XP dobrada; tools/sim-economia.js)
  dnaWild: [1, 0.055, 0.00028],
  dnaTrainerMult: 1.5,
  // cristais nas vitórias (v0.36): chance por luta = (nível do inimigo - from) x perLevel, até max (treinador: x trainerMult;
  // chefe: x bossMult); quantidade: 1 mais 1 a cada "per" níveis (winCrystals; o servidor sorteia)
  crystalWin: { from: 5, perLevel: 0.0016, max: 0.16, per: 50, trainerMult: 2, bossMult: 3 },
  dnaReleaseBase: 8, dnaReleasePerLevel: 2,
  dnaReleaseBossMult: 3,  // chefe docilizado vale mais
  dnaReleaseRefund: 0.5,  // libertar devolve metade do DNA investido em melhorias
  bossDna: { regional: [25, 1], global: [60, 2] },   // DNA de vencer um chefe: base + por nível dele
  bossFirstCrystals: { regional: [10, 0.4], global: [30, 0.6] },   // cristais na primeira vitória contra cada chefe: base + por nível dele
  // missões (v0.36): o prêmio sai do nível da missão (missoes.json › level; questLevelRewards): XP para cada monstro da
  // equipe ativa (em frações do nível da missão: xpToNext), ouro e DNA [base, por nível, por nível²] e cristais
  // [base, por nível]; a principal (capítulos e tutoriais) rende mais que a secundária. Itens, poções e títulos são
  // os da missão
  quest: {
    main: { xp: 0.5, gold: [100, 40, 0.3], dna: [20, 5, 0.02], crystals: [6, 0.42] },
    side: { xp: 0.2, gold: [40, 12, 0.1], dna: [10, 1.5, 0], crystals: [2, 0.12] },
  },
  mutationBaseCost: 50,   // mutação (trocar parte do corpo e escolher a habilidade do novo leque), em DNA (custos fixos: melhorar cedo ou tarde custa igual)
  skillBase: 30, skillPerLevel: 0,   // trocar a habilidade dentro do leque da parte atual (montar a build)
  mutationPerLevel: 0,
  mutationSpecialMult: 2, // trocar a parte especial muda o elemento: custa o dobro
  geneBase: 40, genePerLevel: 0,        // reforço de atributo: 40 x nível do reforço (tudo num atributo: 600)
  traitBase: 150, traitPerLevel: 0,     // reprogramar um traço
  partLvBase: 32, partLvPerLevel: 0,    // nível da parte do corpo: 32 x estrela atual (1★ -> 2★: 32 ... 4★ -> 5★: 128; tudo numa parte: 320)
};

// ---------- Melhorias com DNA (valem no servidor, no aparelho e no motor de batalha) ----------
// Reforço de atributo: cada nível dá +4% no atributo (até 5 níveis), sem passar do teto da família.
const GENE_STEP = 0.04;
const GENE_MAX = 5;
// Nível das partes do corpo: 1 a 5 estrelas, com DNA. Vale para o TIPO de parte (cabeça, braços, pernas/cauda,
// corpo e parte especial) e não para uma parte específica: trocar a cabeça mantém o nível da cabeça.
// A cada estrela acima da 1ª:
//  - braços, cabeça e pernas (ataque básico e especiais): +6% de poder, +5% na duração dos efeitos e nos escudos
//    e curas em % da vida, -4% de energia. Debuffs, buffs e esquivas (que não escalam com Força nem com Elemento)
//    também melhoram: é por aí que as raças de pouca Força e pouco Elemento (os Peixes, por exemplo) crescem;
//  - corpo (passiva): +6% nos números da passiva;
//  - parte especial (elemento): as marcas elementais que o monstro aplica duram +8% e os efeitos das reações
//    que ele causa (durações, energia) ficam 6% mais fortes.
const PART_LV_MAX = 5;
const PART_LV = { power: 0.06, effect: 0.05, cost: 0.04, passive: 0.06, mark: 0.08, reaction: 0.06 };
const PART_LV_SLOTS = ['head', 'arms', 'legs', 'body', 'special'];
// aprimoramentos da v0.14 e antes (mon.abRanks: 0 a 3 por habilidade) contam como estrelas (aprimoramento + 1)
const LEGACY_RANK_OF = { arms: 'basic', head: 'special1', legs: 'special2' };

const dnaCost = (base, perLevel, mon, mult) => Math.round((base + perLevel * mon.level) * (mult || 1));
// XP de vencer um inimigo deste nível (dividida entre quem lutou: xpShare)
function xpForEnemy(level) { return ECONOMY.xpBase + ECONOMY.xpPerLevel * level + ECONOMY.xpLevelSq * level * level; }
// XP pela diferença de nível (v0.24): o nível do inimigo comparado ao do monstro MAIS FRACO da equipe que lutou.
// Inimigo abaixo dele: -20% por nível (5 ou mais abaixo: nada); acima: tudo até 5 níveis e -10% por nível depois disso
// (o teto das lutas, LEVEL_CAP, não deixa passar de 10 acima: -50%). Vale para cada inimigo vencido (bando, treinador, chefe)
const XP_LEVEL = { below: 0.2, freeAbove: 5, above: 0.1 };
function levelXpMult(teamMin, enemyLevel) {
  const d = enemyLevel - teamMin;
  const m = d < 0 ? 1 + XP_LEVEL.below * d : d > XP_LEVEL.freeAbove ? 1 - XP_LEVEL.above * (d - XP_LEVEL.freeAbove) : 1;
  return Math.max(0, Math.round(m * 100) / 100);
}
function mutationCost(mon, slot) {
  return dnaCost(ECONOMY.mutationBaseCost, ECONOMY.mutationPerLevel, mon, slot === 'special' ? ECONOMY.mutationSpecialMult : 1);
}
const geneLevel = (mon, key) => (mon.genes && Number.isInteger(mon.genes[key]) ? mon.genes[key] : 0);
function partLv(mon, slot) {
  let v = mon && mon.partLv ? mon.partLv[slot] : null;
  if (v == null && mon && mon.abRanks && LEGACY_RANK_OF[slot] && Number.isInteger(mon.abRanks[LEGACY_RANK_OF[slot]])) v = mon.abRanks[LEGACY_RANK_OF[slot]] + 1;
  return Number.isInteger(v) ? Math.max(1, Math.min(v, PART_LV_MAX)) : 1;
}
// troca os aprimoramentos antigos pelas estrelas (servidor, ao carregar o progresso)
function migratePartLv(mon) {
  if (!mon || !mon.abRanks) return mon;
  const lv = {};
  for (const slot of PART_LV_SLOTS) { const v = partLv(mon, slot); if (v > 1) lv[slot] = v; }
  delete mon.abRanks;
  if (Object.keys(lv).length) mon.partLv = lv;
  return mon;
}
// custo do PRÓXIMO nível (null = já no máximo)
function geneCost(mon, key) {
  const r = geneLevel(mon, key);
  return r >= GENE_MAX ? null : dnaCost(ECONOMY.geneBase, ECONOMY.genePerLevel, mon, r + 1);
}
function partLvCost(mon, slot) {
  const l = partLv(mon, slot);
  return l >= PART_LV_MAX ? null : dnaCost(ECONOMY.partLvBase, ECONOMY.partLvPerLevel, mon, l);
}
function traitCost(mon) { return dnaCost(ECONOMY.traitBase, ECONOMY.traitPerLevel, mon); }
function skillCost(mon) { return dnaCost(ECONOMY.skillBase, ECONOMY.skillPerLevel, mon); }
// DNA de libertar um monstro (+ metade do que foi investido nele)
function releaseDna(mon) {
  const base = dnaCost(ECONOMY.dnaReleaseBase, ECONOMY.dnaReleasePerLevel, mon, mon.origin ? ECONOMY.dnaReleaseBossMult : 1);
  return base + Math.floor((mon.dnaSpent || 0) * ECONOMY.dnaReleaseRefund);
}
// [base, por nível, por nível²] no nível L
const levelPoly = (c, L) => c[0] + (c[1] || 0) * L + (c[2] || 0) * L * L;
// ouro de vencer um inimigo deste nível (v0.36: cresce mais rápido que o nível; o Alfa vale x2 no servidor)
function battleGold(level, kind) { return levelPoly(kind === 'trainer' ? ECONOMY.goldTrainer : ECONOMY.goldWild, level); }
// DNA de vencer um inimigo
function battleDna(level, kind) {
  return Math.max(1, Math.round(levelPoly(ECONOMY.dnaWild, level) * (kind === 'trainer' ? ECONOMY.dnaTrainerMult : 1)));
}
// cristais de uma vitória (v0.36): a chance e a quantidade sobem com o nível do inimigo (kind: 'wild' | 'trainer' | 'boss');
// o servidor sorteia com a chance, a tela só mostra
function winCrystals(level, kind) {
  const c = ECONOMY.crystalWin;
  const mult = kind === 'trainer' ? c.trainerMult : kind === 'boss' ? c.bossMult : 1;
  return { chance: Math.min(1, Math.min(c.max, Math.max(0, ((level || 1) - c.from) * c.perLevel)) * mult), n: 1 + Math.floor((level || 1) / c.per) };
}
// o prêmio de uma missão pelo nível dela (v0.36): XP para cada monstro da equipe ativa, ouro, DNA e cristais; main: a
// missão principal (capítulos e tutoriais). Os itens, as poções e os títulos são os da missão (missoes.json)
function questLevelRewards(level, main) {
  const q = ECONOMY.quest[main ? 'main' : 'side'];
  const L = Math.max(1, Math.min(Math.round(level || 1), MAX_LEVEL));
  return { xp: Math.round(q.xp * xpToNext(Math.min(L, MAX_LEVEL - 1))), gold: Math.round(levelPoly(q.gold, L)), dna: Math.round(levelPoly(q.dna, L)), crystals: Math.round(levelPoly(q.crystals, L)) };
}
// deixa só melhorias válidas (monstros vindos de fora: Arena de Testes)
function cleanUpgrades(mon) {
  const g = {}, r = {};
  for (const k of STAT_KEYS) { const v = geneLevel(mon, k); if (v > 0) g[k] = Math.min(v, GENE_MAX); }
  for (const k of PART_LV_SLOTS) { const v = partLv(mon, k); if (v > 1) r[k] = v; }
  if (Object.keys(g).length) mon.genes = g; else delete mon.genes;
  delete mon.abRanks;
  if (Object.keys(r).length) mon.partLv = r; else delete mon.partLv;
  return mon;
}

// =============================================================
// Energia (a fórmula dos jogos chineses de celular): limita as atividades
// especiais — chefes (Soberanos e Bosses Globais) e Coliseu (e, no futuro,
// eventos). Explorar, lutar na natureza e contra treinadores, e a história
// inteira não gastam energia.
//  - recupera sozinha: +1 a cada regenMinutes (6 min = 240 por dia), até o
//    teto natural max (240: um dia inteiro de recuperação);
//  - acima do teto, só por compra, missões diárias e prêmios, até cap;
//  - compra diária com preço crescente em cristais (buy: +120 por compra,
//    o preço sobe ao longo do dia e zera à meia-noite UTC);
//  - missões diárias (DAILY_MISSIONS) dão, somadas, mais um dia de energia
//    (o dobro da base por dia).
// Assinantes: teto maior e recuperação mais rápida.
// =============================================================
const ENERGY = {
  max: 240, regenMinutes: 6, cap: 999,
  cost: { regional: 15, global: 25, pvp: 5, challenge: 30 },   // challenge: cada luta na Ilha dos Desafios, de cada um
  sub: { max: 360, regenMult: 1.5 },
  buy: { amount: 120, prices: [30, 30, 60, 60, 90, 90, 120, 120] },
};
// energia comprada hoje (dia UTC): quantas compras, quantas faltam e o preço da próxima (null: acabou por hoje)
function energyBuyInfo(p, now) {
  const day = new Date(now).toISOString().slice(0, 10);
  const n = p && p.energyBuy && p.energyBuy.day === day ? p.energyBuy.n : 0;
  const prices = ENERGY.buy.prices;
  return { n, left: Math.max(0, prices.length - n), price: n < prices.length ? prices[n] : null, amount: ENERGY.buy.amount };
}
// Missões diárias (zeram à meia-noite UTC): cada uma dá energia; somadas, dão mais um dia de energia (240,
// o mesmo que a recuperação natural do dia). goal = o que conta (o servidor chama progress.dailyTask).
const DAILY_MISSIONS = [
  { id: 'natureza', name: 'Caçada do dia', desc: 'Vença 3 lutas na natureza.', goal: 'wildWin', count: 3, reward: { energy: 40 } },
  { id: 'treinador', name: 'Duelo de treinadores', desc: 'Vença 1 treinador.', goal: 'trainerWin', count: 1, reward: { energy: 40 } },
  { id: 'chefe', name: 'Desafio do chefe', desc: 'Enfrente 1 chefe (Soberano ou Boss Global).', goal: 'bossFight', count: 1, reward: { energy: 40 } },
  { id: 'docilizar', name: 'Mão amiga', desc: 'Tente docilizar 1 monstro.', goal: 'tame', count: 1, reward: { energy: 40 } },
  { id: 'laboratorio', name: 'Pesquisa', desc: 'Use o Laboratório 1 vez (habilidade, mutação, estrelas, traço ou reforço).', goal: 'lab', count: 1, reward: { energy: 40 } },
  { id: 'coliseu', name: 'Arena', desc: 'Lute 1 vez no Coliseu.', goal: 'pvp', count: 1, reward: { energy: 40 } },
];
const DAILY_MISSION_IDS = DAILY_MISSIONS.map((m) => m.id);
// como estão as missões de hoje (servidor e tela fazem a mesma conta; o dia é UTC, e o de ontem não conta)
function dailyMissionView(p, now) {
  const day = new Date(now).toISOString().slice(0, 10);
  const d = p && p.dailyMissions && p.dailyMissions.day === day ? p.dailyMissions : { n: {}, got: {} };
  return DAILY_MISSIONS.map((m) => ({ id: m.id, name: m.name, desc: m.desc, count: m.count, n: Math.min(m.count, (d.n && d.n[m.id]) || 0), got: !!(d.got && d.got[m.id]), energy: m.reward.energy || 0 }));
}
const subActive = (p, now) => !!(p && p.sub && p.sub.until > now);
// Ritmo de quem paga (v0.21; alvos em tools/sim-ritmo.js): o Passe de Temporada premium (na temporada em que
// foi comprado) e a assinatura dão, cada um, +50% de XP para os monstros e para as profissões. Juntos, o
// dobro: um monstro do 1 ao 100 em ~35 h de jogo em vez de ~70 h e uma profissão do 1 ao 10 em ~50 h em vez
// de ~100 h. Os bônus se somam (com o Bônus de XP da Loja de Cristais nas lutas e o XP de profissão do
// equipamento). premium = o passe premium é o da temporada de agora (o servidor confere por season.sync).
const PAID_XP = { pass: 0.5, sub: 0.5 };
function paidXpParts(p, now, premium) {
  return { pass: premium ? PAID_XP.pass : 0, sub: subActive(p, now) ? PAID_XP.sub : 0 };
}
// Assinatura mensal (Google Play, conferida pelo servidor): energia (ENERGY.sub), viagem rápida grátis,
// cristais a mais na recompensa diária e o Nome de Assinante
const SUBSCRIPTION = { dailyCrystals: 10 };
// Viagem rápida: para um lugar já visitado (cristais; grátis para assinantes). A vila é de graça (Voltar à vila).
const TRAVEL = { price: 5 };
// energia agora (o servidor grava { v, t }: valor e desde quando recupera); a tela usa a mesma conta
function energyInfo(p, now) {
  const sub = subActive(p, now);
  const max = sub ? ENERGY.sub.max : ENERGY.max;
  const per = ENERGY.regenMinutes * 60000 / (sub ? ENERGY.sub.regenMult : 1);
  const e = p && p.energy;
  if (!e) return { v: max, max, per, next: 0 };
  if (e.v >= max) return { v: e.v, max, per, next: 0 };
  const n = Math.max(0, Math.floor((now - e.t) / per));
  const v = Math.min(max, e.v + n);
  return { v, max, per, next: v >= max ? 0 : Math.max(0, Math.ceil(e.t + (n + 1) * per - now)) };
}

// =============================================================
// Loja de Cristais ("premium que acelera"): atalhos de progresso,
// conveniências, poções especiais e visual. Os cristais vêm de compras
// na Google Play (pacotes em server/store.js) ou, aos poucos, do jogo
// (conquistas, capítulos, chefes, diária e Coliseu). Ouro e DNA por
// cristais só no Mercado de Jogadores (preço de oferta e procura).
// =============================================================
const CRYSTAL_SHOP = {
  boostXp:    { group: 'boost', name: 'Bônus de XP', price: 40, boost: 'xp', mult: 1.5, wins: 20, desc: '+50% de experiência nas próximas 20 vitórias.' },
  boostGold:  { group: 'boost', name: 'Bônus de Ouro', price: 30, boost: 'gold', mult: 1.5, wins: 20, desc: '+50% de ouro nas próximas 20 vitórias.' },
  boostDna:   { group: 'boost', name: 'Bônus de DNA', price: 40, boost: 'dna', mult: 1.5, wins: 20, desc: '+50% de DNA nas próximas 20 vitórias.' },
  heal:       { group: 'boost', name: 'Cura Imediata', price: 5, desc: 'Cura e revive todos os seus monstros, onde você estiver.' },
  bossReset:  { group: 'boost', name: 'Soberanos Prontos', price: 10, desc: 'Zera a espera para enfrentar os Soberanos (Bosses Regionais) de novo.' },
  // preço crescente ao longo do dia (ENERGY.buy; a tela mostra o de agora por energyBuyInfo)
  energy:     { group: 'boost', name: 'Recarga de Energia', price: 30, energy: 120, desc: '+120 de energia (pode passar do teto). O preço sobe a cada compra no dia: 30, 30, 60, 60, 90, 90, 120 e 120 cristais (até 8 por dia).' },
  // v0.40: nada por cristais depende de sorte (classificação indicativa e ECA Digital: compra com chance conta
  // como item sorteado). As poções daqui são só as garantidas; as de chance (comuns, Harmonia, Soberana e Celeste)
  // continuam na loja de ouro da vila, nas missões e com o Fabricante de Poções.
  // Harmonia Garantida: a chance de docilizar um selvagem varia muito com o monstro, então o preço é o custo médio de
  // antes no caso mais difícil em que ela vale. A Harmonia custava 8 cristais cada (3 por 24) e tem eficácia 1,00; a
  // menor chance com ela é a de um selvagem do mesmo nível do seu monstro mais forte e com a docilidade no piso:
  // docilityChance 0,02 (o piso de js/monster.js; Deus e Criatura Mítica chegam nele) × nível igual 1,6
  // (TAME_LEVEL.same) × 1,00 = 0,032 → 8 / 0,032 = 250 cristais (tools/test-economia.js refaz a conta com as fórmulas).
  // As de chefe: o custo médio de antes, quando a Soberana custava 20 cristais com 8% de chance (20 / 0,08 = 250) e a
  // Celeste 80 com 3% (80 / 0,03 ≈ 2667, para 2700) (capture de conteudo/bosses.json: 0,08 em todos os Soberanos e
  // 0,03 em todos os Globais). Desde a v0.50 (pedido do dono do jogo) a Soberana custa 1.000 cristais.
  harmonySure:   { group: 'goods', name: 'Poção Harmonia Garantida', price: 250, goods: { potions: { harmonySure: 1 } }, desc: 'Docilize com certeza (100%) um monstro selvagem que você venceu.' },
  sovereignSure: { group: 'goods', name: 'Poção Soberana Garantida', price: 1000, goods: { potions: { sovereignSure: 1 } }, desc: 'Docilize com certeza (100%) um Soberano (Boss Regional) logo depois de vencê-lo.' },
  celestialSure: { group: 'goods', name: 'Poção Celeste Garantida', price: 2700, goods: { potions: { celestialSure: 1 } }, desc: 'Docilize com certeza (100%) um Boss Global logo depois de vencê-lo.' },
  rescueKit:  { group: 'goods', name: 'Kit de Resgate', price: 20, goods: { items: { elixir: 5, revive: 2 } }, desc: '5 Elixires e 2 Sementes da Vida.' },
  dye:        { group: 'look', name: 'Tinta de Monstro', price: 30, desc: 'Muda a cor principal de um monstro (escolha entre 12 tons).' },
};
const CRYSTAL_SHOP_IDS = Object.keys(CRYSTAL_SHOP);
// Cosméticos: só aparência, nunca força. nameColor = cor do seu nome no mundo; aura = brilho no chão
// embaixo dos seus monstros na luta (os outros jogadores também veem). Os "exclusive" não se compram:
// vêm da assinatura ('sub', enquanto ela durar) ou do Passe de Temporada ('pass').
const COSMETICS = {
  nomeDourado:   { kind: 'nameColor', name: 'Nome Dourado', color: '#ffd43b', price: 60 },
  nomeCeleste:   { kind: 'nameColor', name: 'Nome Celeste', color: '#7fe8ff', price: 60 },
  nomeRosa:      { kind: 'nameColor', name: 'Nome Rosa', color: '#ff9ed2', price: 60 },
  nomeEsmeralda: { kind: 'nameColor', name: 'Nome Esmeralda', color: '#6dff8b', price: 60 },
  auraChamas:    { kind: 'aura', name: 'Aura de Chamas', colors: ['#ff6b35', '#ffd43b', '#fff3a6'], price: 120 },
  auraMare:      { kind: 'aura', name: 'Aura da Maré', colors: ['#4aa8ff', '#9fd0ee', '#e2f6ff'], price: 120 },
  auraRaios:     { kind: 'aura', name: 'Aura de Raios', colors: ['#ffd43b', '#fff3a6', '#ffffff'], price: 120 },
  auraEstrelas:  { kind: 'aura', name: 'Aura de Estrelas', colors: ['#c08bff', '#ffcc4d', '#ffffff'], price: 150 },
  nomeAssinante: { kind: 'nameColor', name: 'Nome de Assinante', color: '#ff9f43', exclusive: 'sub' },
  auraTemporada: { kind: 'aura', name: 'Aura da Temporada', colors: ['#5fd4c4', '#e8fbff', '#ffd43b'], exclusive: 'pass' },
  // Festival da Pesca (v0.31): só pela trilha premium do evento
  nomeMarinho:     { kind: 'nameColor', name: 'Nome das Marés', color: '#43d6d0', exclusive: 'event' },
  auraProfundezas: { kind: 'aura', name: 'Aura das Profundezas', colors: ['#1a6aa8', '#43d6d0', '#e6f7ff'], exclusive: 'event' },
};
const COSMETIC_IDS = Object.keys(COSMETICS);
const COSMETIC_KINDS = ['nameColor', 'aura'];
// tem o cosmético? (comprado/ganho, ou o de assinante com a assinatura em dia)
function ownsCosmetic(p, id, now) {
  const c = COSMETICS[id];
  if (!c || !p) return false;
  if (c.exclusive === 'sub') return subActive(p, now);
  return !!(p.cosmetics && p.cosmetics.owned && p.cosmetics.owned[id]);
}
// o que está em uso (null se nada, ou se deixou de ter)
function cosmeticOn(p, kind, now) {
  const id = p && p.cosmetics && p.cosmetics[kind];
  return id && COSMETICS[id] && COSMETICS[id].kind === kind && ownsCosmetic(p, id, now) ? id : null;
}
const BOOST_KINDS = ['xp', 'gold', 'dna'];
const BOOST_MAX_WINS = 200;
// tons da Tinta de Monstro (matiz da cor principal)
const DYE_HUES = [0, 25, 45, 80, 125, 160, 190, 215, 245, 275, 305, 335];
// taxa do Mercado de Jogadores e das trocas com cristais (paga por quem recebe os cristais)
const MARKET_FEE = 0.05;
const marketFee = (crystals) => (crystals > 0 ? Math.max(1, Math.ceil(crystals * MARKET_FEE)) : 0);

// =============================================================
// Bolsa: itens além das poções de docilização
//  consumable: usado fora da luta num monstro (heal = fração da vida; revive = volta do nocaute)
//  material:   cai dos monstros; vende no Vendedor e pode ser pedido em missões
//  token:      insígnias (bosses, eventos); vendem caro
// Itens de história (chaves, cartas...) ficam em conteudo/itens.json.
// =============================================================
const ITEMS = {
  tonic:       { name: 'Tônico', kind: 'consumable', price: 30, sell: 10, use: { heal: 0.5 }, color: '#7ee07e', desc: 'Recupera metade da vida de um monstro (não revive).' },
  elixir:      { name: 'Elixir', kind: 'consumable', price: 90, sell: 30, use: { heal: 1 }, color: '#5fd4c4', desc: 'Recupera toda a vida de um monstro (não revive).' },
  revive:      { name: 'Semente da Vida', kind: 'consumable', price: 150, sell: 50, use: { revive: 0.5 }, color: '#ffcc4d', desc: 'Revive um monstro nocauteado com metade da vida.' },
  scale:       { name: 'Escama', kind: 'material', sell: 8, color: '#6fb8d8', desc: 'Cai de peixes e répteis.' },
  feather:     { name: 'Pena', kind: 'material', sell: 8, color: '#e8e0c8', desc: 'Cai de aves.' },
  fur:         { name: 'Tufo de Pelo', kind: 'material', sell: 8, color: '#b08850', desc: 'Cai de caninos.' },
  claw:        { name: 'Garra', kind: 'material', sell: 9, color: '#d8d0c0', desc: 'Cai de felinos.' },
  ectoplasm:   { name: 'Ectoplasma', kind: 'material', sell: 12, color: '#a0f0e0', desc: 'Cai de fantasmas.' },
  halo:        { name: 'Fragmento de Auréola', kind: 'material', sell: 30, color: '#fff0a0', desc: 'Cai de deuses. Raro.' },
  oddEye:      { name: 'Olho Esquisito', kind: 'material', sell: 12, color: '#c080e0', desc: 'Cai de aberrações.' },
  core:        { name: 'Núcleo Elemental', kind: 'material', sell: 12, color: '#ff9a5a', desc: 'Cai de elementais.' },
  cloth:       { name: 'Retalho de Tecido', kind: 'material', sell: 8, color: '#8090c0', desc: 'Cai de humanoides.' },
  horn:        { name: 'Chifre Mítico', kind: 'material', sell: 22, color: '#f0d8b0', desc: 'Cai de criaturas míticas.' },
  essWater:    { name: 'Essência de Água', kind: 'material', sell: 25, color: '#4aa8ff', desc: 'Rara. Cai de monstros de Água.' },
  essElectric: { name: 'Essência Elétrica', kind: 'material', sell: 25, color: '#ffd43b', desc: 'Rara. Cai de monstros de Eletricidade.' },
  essFire:     { name: 'Essência de Fogo', kind: 'material', sell: 25, color: '#ff6b35', desc: 'Rara. Cai de monstros de Fogo.' },
  essEarth:    { name: 'Essência de Terra', kind: 'material', sell: 25, color: '#b5835a', desc: 'Rara. Cai de monstros de Terra.' },
  bossToken:   { name: 'Insígnia de Chefe', kind: 'token', sell: 80, color: '#ff8a5a', desc: 'Prova de vitória contra um Boss Regional.' },
};
const ITEM_IDS = Object.keys(ITEMS);
// o que cada monstro selvagem vencido pode deixar cair
const FAMILY_DROP = { fish: 'scale', bird: 'feather', reptile: 'scale', canine: 'fur', feline: 'claw', ghost: 'ectoplasm', god: 'halo', aberration: 'oddEye', elemental: 'core', humanoid: 'cloth', mythic: 'horn' };
const ELEMENT_DROP = { water: 'essWater', electric: 'essElectric', fire: 'essFire', earth: 'essEarth' };
// v0.36: pelo nível do monstro vencido, mais raros quanto mais alto (dropRates): essência e consumível com chance que sobe
// com o nível ([base, por nível]); entre os consumíveis, o Tônico pesa menos e o Elixir e a Semente da Vida mais
// ([base, por nível, mínimo]); e, do nível "from" em diante, a chance de uma poção (v0.42: a do estágio do monstro, a que
// ainda vale inteira nele: a Serena; a Harmonia do 32, a Etérea do 51 e a Astral do 75 em diante)
const DROP_RATES = {
  material: 0.75, essence: [0.08, 0.002], consumable: [0.04, 0.0012],
  consumables: { tonic: [70, -0.7, 10], elixir: [25, 0.25, 0], revive: [5, 0.25, 0] },
  potion: { from: 20, perLevel: 0.0007, max: 0.06, ids: [[1, 'serene'], [32, 'harmony'], [51, 'ethereal'], [75, 'astral']] },   // v0.42: a do estágio (upTo)
};
// as chances de drop de um selvagem deste nível (o servidor sorteia: progress.drops)
function dropRates(level) {
  const R = DROP_RATES, L = level || 1;
  const consumables = {};
  for (const [id, c] of Object.entries(R.consumables)) consumables[id] = Math.max(c[2] || 0, c[0] + c[1] * L);
  let potionId = null;
  for (const [from, id] of R.potion.ids) if (L >= from) potionId = id;
  return {
    material: R.material, essence: Math.min(1, R.essence[0] + R.essence[1] * L), consumable: Math.min(1, R.consumable[0] + R.consumable[1] * L), consumables,
    potion: Math.min(R.potion.max, Math.max(0, (L - R.potion.from) * R.potion.perLevel)), potionId,
  };
}
