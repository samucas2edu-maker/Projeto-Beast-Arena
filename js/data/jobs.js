'use strict';
// =============================================================
// Profissões (v0.20). Todo treinador pode aprender e levar ao nível 10
// as 11 profissões (todas começam no nível 1).
//  Coleta: Mineiro (picareta), Lenhador (machado), Fazendeiro (enxada) e
//   Pescador (vara de pesca) coletam os recursos espalhados pelos mapas;
//   o Caçador (bumerangue) extrai recursos de cada selvagem vencido,
//   docilizado ou não.
//  Fabricação: Cozinheiro, Fabricante de Poções, Joalheiro, Domador,
//   Alfaiate e Ferreiro fazem receitas conhecidas na bancada da Oficina
//   das Profissões (na vila).
// Regras (o servidor confere tudo; a tela só mostra):
//  - XP de coleta: coletando; XP de fabricação: fabricando.
//  - Ferramenta nível N coleta recursos até o nível N, e só se usa ferramenta
//    até o nível da profissão (a melhor que dá para usar entra sozinha). Receita
//    também só até o nível da profissão.
//  - Recurso = profissão + nível (1 a 10, do mapa) + raridade (Comum a Lendário).
//    Há recurso lendário de nível 1 e comum de nível 10.
//  - Coletar leva de 1 a 60 s (raridade e nível) e gasta energia por recurso.
// Os itens das profissões entram em ITEMS (bolsa, venda, trocas, Mercado e
// recompensas), com ids por tipo: r_ recurso, t_ ferramenta, rc_ receita,
// f_ comida, j_ joia, sl_ sela, sk_ skin.
// =============================================================

const JOB_MAX = 10;
const JOBS = {
  miner:      { name: 'Mineiro', kind: 'gather', tool: 'Picareta', color: '#b8c4d0', desc: 'Extrai minérios e encontra pedras preciosas nas rochas dos mapas.' },
  lumberjack: { name: 'Lenhador', kind: 'gather', tool: 'Machado', color: '#d09a5a', desc: 'Corta madeira e coleta galhos, resinas e cernes.' },
  farmer:     { name: 'Fazendeiro', kind: 'gather', tool: 'Enxada', color: '#9bd14f', desc: 'Colhe grãos, palhas, vegetais, ervas, fibras e flores.' },
  trapper:    { name: 'Caçador', kind: 'gather', tool: 'Bumerangue', color: '#e0874a', desc: 'Extrai couro, lã, carne, ossos e pelagens de cada selvagem vencido (docilizado ou não).' },
  fisher:     { name: 'Pescador', kind: 'gather', tool: 'Vara de Pesca', color: '#4aa8ff', desc: 'Pesca peixes e coleta algas e pérolas na água.' },
  cook:       { name: 'Cozinheiro', kind: 'craft', color: '#ff9f43', desc: 'Prepara comidas que curam, revivem ou dão bônus de atributos nas lutas que não são PvP.' },
  alchemist:  { name: 'Fabricante de Poções', kind: 'craft', color: '#c08bff', desc: 'Fabrica as poções de docilização (e duas que só ele sabe fazer).' },
  jeweler:    { name: 'Joalheiro', kind: 'craft', color: '#ffd43b', desc: 'Cria joias que o treinador usa: docilidade dos monstros enfrentados, regeneração fora da luta e mais.' },
  tamer:      { name: 'Domador', kind: 'craft', color: '#7dffb0', desc: 'Faz selas: a montaria corre mais no mapa, pode dar atributos e algumas nadam (água funda).' },
  tailor:     { name: 'Alfaiate', kind: 'craft', color: '#ff9ed2', desc: 'Costura skins para o personagem; algumas dão pequenos atributos.' },
  smith:      { name: 'Ferreiro', kind: 'craft', color: '#a6b0b8', desc: 'Forja as ferramentas das profissões de coleta.' },
};
const JOB_IDS = Object.keys(JOBS);
const GATHER_JOB_IDS = JOB_IDS.filter((j) => JOBS[j].kind === 'gather');
const CRAFT_JOB_IDS = JOB_IDS.filter((j) => JOBS[j].kind === 'craft');
// profissões com recursos no mapa (o Caçador coleta depois das lutas)
const NODE_JOB_IDS = ['miner', 'lumberjack', 'farmer', 'fisher'];

// raridade dos recursos: chance de aparecer (weight), tempo de coleta no nível 1 (s), energia, XP,
// quantos jogadores diferentes podem coletar o mesmo recurso (max) e o preço de venda por nível
const JOB_RARITY_IDS = ['comum', 'incomum', 'raro', 'epico', 'lendario'];
const JOB_RARITY = {
  comum:    { name: 'Comum',    color: '#d6dde4', weight: 60, time: 1.5, energy: 1, xp: 1,   max: 5, sell: 3 },
  incomum:  { name: 'Incomum',  color: '#6dff8b', weight: 25, time: 3,   energy: 1, xp: 1.6, max: 4, sell: 6 },
  raro:     { name: 'Raro',     color: '#4aa8ff', weight: 10, time: 6,   energy: 2, xp: 2.6, max: 3, sell: 15 },
  epico:    { name: 'Épico',    color: '#c08bff', weight: 4,  time: 12,  energy: 3, xp: 4.5, max: 2, sell: 40 },
  lendario: { name: 'Lendário', color: '#ffb13b', weight: 1,  time: 30,  energy: 5, xp: 9,   max: 1, sell: 120 },
};

// números das profissões (tools/sim-ritmo.js: do nível 1 ao 10 em ~100 h de jogo de graça e ~50 h pagando;
// tools/sim-profissoes.js: energia, recursos e fabricações de cada nível)
const JOB_TUNING = {
  xpNext: { mult: 220, exp: 2.4 },      // XP do nível N para o N+1: 220 x N^2,4 (arredondado de 10 em 10)
  gatherXp: { base: 8, perLevel: 0.3 }, // XP de coleta: 8 x (1 + 0,3 x (nível - 1)) x XP da raridade
  craftXp: 1,                           // XP de fabricação = o XP de coletar os ingredientes x 1 (recipeXp)
  trapperXp: 0.38,                      // Caçador: XP de coleta x 0,38 por recurso extraído (luta não gasta energia)
  gray: { from: 2, step: 0.3, min: 0.1 },// recurso/receita mais de 2 níveis abaixo da profissão: -30% de XP por nível
  timeGrowth: 1,                        // do nível 1 ao 10 o tempo de coleta dobra
  respawnSec: 30,                       // coletado por completo: outro recurso toma o lugar 30 s depois
  lifeSec: [480, 720],                  // recurso que ninguém terminou some depois de 8 a 12 min (e outro nasce)
  spacing: 3,                           // distância mínima (células) entre dois recursos
  deepFishing: 0.25,                    // pesca em água funda (só com montaria que nada), se o mapa tiver
  recipeDrop: { wild: 0.03, regional: 0.4, global: 1 },
  craftMax: 20,                         // fabricar até 20 de uma vez
  toolPrice: 60,                        // ferramenta nível 1, na Oficina (ouro)
  recipePrice: 30,                      // receita da Oficina: 30 x nível² de ouro
};
function jobXpToNext(lv) {
  if (lv >= JOB_MAX) return 0;
  return Math.round(JOB_TUNING.xpNext.mult * Math.pow(lv, JOB_TUNING.xpNext.exp) / 10) * 10;
}
// segundos para coletar um recurso (1 a 60), com o bônus de coleta mais rápida do treinador
function gatherSeconds(lv, rarity, speedBonus) {
  const r = JOB_RARITY[rarity];
  const t = r.time * (1 + (lv - 1) / (JOB_MAX - 1) * JOB_TUNING.timeGrowth) * (1 - clamp(speedBonus || 0, 0, 0.5));
  return clamp(Math.round(t * 10) / 10, 1, 60);
}
// energia por recurso: só a raridade (o nível não muda; quem sobe de nível ganha mais XP por recurso)
const gatherEnergy = (lv, rarity) => JOB_RARITY[rarity].energy;
const gatherXp = (lv, rarity) => Math.round(JOB_TUNING.gatherXp.base * (1 + JOB_TUNING.gatherXp.perLevel * (lv - 1)) * JOB_RARITY[rarity].xp);
// XP de coleta em média num recurso do nível (a raridade sorteada como no mapa)
function avgGatherXp(lv) {
  let w = 0, xp = 0;
  for (const r of JOB_RARITY_IDS) { w += JOB_RARITY[r].weight; xp += JOB_RARITY[r].weight * gatherXp(lv, r); }
  return xp / w;
}
// Caçador: XP por recurso extraído de um monstro vencido
const trapperXp = (lv, rarity) => Math.max(1, Math.round(gatherXp(lv, rarity) * JOB_TUNING.trapperXp));
// quantas coletas da profissão rendem, em média, uma unidade deste recurso (raridade e categorias dela)
function resCost(id) {
  const d = JOB_ITEMS[id];
  let w = 0;
  for (const r of JOB_RARITY_IDS) w += JOB_RARITY[r].weight;
  return JOB_RES_POOL[d.job][d.rarity].length * w / JOB_RARITY[d.rarity].weight;
}
// XP de fabricar uma receita uma vez: o XP de coletar os ingredientes (resCost coletas de cada um, no
// nível dele) x JOB_TUNING.craftXp. Ingrediente raro rende mais; fica guardado em JOB_RECIPES[id].xp.
function recipeXp(r) {
  let xp = 0;
  for (const [id, q] of Object.entries(r.cost)) xp += q * resCost(id) * avgGatherXp(JOB_ITEMS[id].lv);
  return Math.max(1, Math.round(xp * JOB_TUNING.craftXp));
}
// recurso ou receita bem abaixo do nível da profissão rende menos XP
function jobGrayMult(jobLv, itemLv) {
  const d = jobLv - itemLv - JOB_TUNING.gray.from;
  return d > 0 ? Math.max(JOB_TUNING.gray.min, 1 - JOB_TUNING.gray.step * d) : 1;
}
// nível do que o Caçador extrai de um monstro (nível 1-3 -> 1 ... 28-30 -> 10)
// nível do recurso que o Caçador extrai de um monstro (v0.23: 5 níveis de monstro por nível; do 46 em diante, o 10)
const resLevelOfMonster = (level) => clamp(Math.ceil((level || 1) / 5), 1, JOB_MAX);
function jobLevel(p, job) {
  const j = p && p.jobs && Object.prototype.hasOwnProperty.call(p.jobs, job) ? p.jobs[job] : null;
  return j && Number.isInteger(j.lv) ? clamp(j.lv, 1, JOB_MAX) : 1;
}
// soma XP numa profissão (job já conferido); devolve o nível antes e depois
function addJobXp(p, job, n) {
  if (!p.jobs) p.jobs = {};
  if (!p.jobs[job]) p.jobs[job] = { lv: 1, xp: 0 };
  const j = p.jobs[job];
  const before = j.lv;
  j.xp += Math.max(0, Math.round(n));
  while (j.lv < JOB_MAX && j.xp >= jobXpToNext(j.lv)) { j.xp -= jobXpToNext(j.lv); j.lv++; }
  if (j.lv >= JOB_MAX) j.xp = 0;
  return { before, after: j.lv };
}

// ---------------- recursos ----------------
const METALS = ['Cobre', 'Estanho', 'Ferro', 'Prata', 'Ouro', 'Platina', 'Cobalto', 'Mithril', 'Adamantita', 'Oricalco'];
const WOODS = ['Pinho', 'Bétula', 'Salgueiro', 'Carvalho', 'Cedro', 'Nogueira', 'Mogno', 'Ébano', 'Pau-ferro', 'Sequoia Celeste'];
const GRAINS = ['Trigo', 'Milho', 'Arroz', 'Cevada', 'Aveia', 'Centeio', 'Sorgo', 'Quinoa', 'Painço Dourado', 'Grão Celeste'];
const GEMS = ['Quartzo', 'Ágata', 'Jade', 'Ametista', 'Topázio', 'Granada', 'Safira', 'Esmeralda', 'Rubi', 'Diamante'];
const GRADE_M = ['Rústico', 'Macio', 'Firme', 'Resistente', 'Robusto', 'Selvagem', 'Antigo', 'Espectral', 'Celeste', 'Primordial'];
const GRADE_F = ['Rústica', 'Macia', 'Firme', 'Resistente', 'Robusta', 'Selvagem', 'Antiga', 'Espectral', 'Celeste', 'Primordial'];
// categorias: cada uma é de uma profissão e de uma raridade, com um nome por nível
const RES_CATS = {
  // Mineiro: minérios (comuns) e pedras preciosas (raras)
  minerio:   { job: 'miner', rarity: 'comum', color: '#9aa4ae', use: 'ferramentas, joias e selas', names: METALS.map((m) => 'Minério de ' + m) },
  pepita:    { job: 'miner', rarity: 'incomum', color: '#e8c060', use: 'joias e ferramentas melhores', names: METALS.map((m) => 'Pepita de ' + m) },
  gema:      { job: 'miner', rarity: 'raro', color: '#7fd4ff', use: 'joias e poções especiais', names: GEMS.slice() },
  gemaRara:  { job: 'miner', rarity: 'epico', color: '#c08bff', use: 'as melhores joias e poções', names: ['Opala', 'Turmalina', 'Água-marinha', 'Olho-de-Gato', 'Pedra-do-Sol', 'Alexandrita', 'Pedra-da-Lua', 'Tanzanita', 'Espinélio Negro', 'Diamante Estelar'] },
  minLend:   { job: 'miner', rarity: 'lendario', color: '#ffb13b', use: 'peças lendárias (e vale muito no Mercado)', names: ['Âmbar Ancestral', 'Cristal Cantante', 'Geodo Encantado', 'Coração da Montanha', 'Pedra do Trovão', 'Obsidiana Viva', 'Cristal Espectral', 'Pedra Celeste', 'Fragmento de Tormenta', 'Estrela Caída'] },
  // Lenhador
  galhos:    { job: 'lumberjack', rarity: 'comum', color: '#a87a4a', use: 'ferramentas', names: WOODS.map((w) => 'Galhos de ' + w) },
  tora:      { job: 'lumberjack', rarity: 'incomum', color: '#c08a52', use: 'ferramentas e selas', names: WOODS.map((w) => 'Tora de ' + w) },
  resina:    { job: 'lumberjack', rarity: 'raro', color: '#e8a838', use: 'poções', names: WOODS.map((w) => 'Resina de ' + w) },
  cerne:     { job: 'lumberjack', rarity: 'epico', color: '#8a5a30', use: 'ferramentas avançadas e a Poção Celeste', names: WOODS.map((w) => 'Cerne de ' + w) },
  madLend:   { job: 'lumberjack', rarity: 'lendario', color: '#ffb13b', use: 'peças lendárias (e vale muito no Mercado)', names: ['Bolota Dourada', 'Galho Sempre Florido', 'Raiz Ancestral do Lodo', 'Tronco Petrificado', 'Galho Fulminado', 'Lenho de Brasa', 'Madeira Fantasma', 'Galho Sagrado', 'Âmago da Tormenta', 'Semente do Mundo'] },
  // Fazendeiro
  grao:      { job: 'farmer', rarity: 'comum', color: '#e8d070', use: 'comidas', names: GRAINS.slice() },
  palha:     { job: 'farmer', rarity: 'comum', color: '#d8c890', use: 'enxadas e poções simples', names: GRAINS.map((g) => 'Palha de ' + g) },
  vegetal:   { job: 'farmer', rarity: 'incomum', color: '#f08a3a', use: 'comidas', names: ['Cenoura', 'Batata', 'Repolho', 'Abóbora', 'Pimentão', 'Berinjela', 'Alcachofra', 'Aspargo', 'Trufa Dourada', 'Raiz-Estrela'] },
  erva:      { job: 'farmer', rarity: 'incomum', color: '#7ed36a', use: 'poções e comidas de bônus', names: ['Hortelã', 'Camomila', 'Sálvia', 'Alecrim', 'Lavanda', 'Arruda', 'Erva-Prata', 'Mandrágora', 'Ginseng Real', 'Erva-Lunar'] },
  fibra:     { job: 'farmer', rarity: 'raro', color: '#f0ece0', use: 'skins e varas de pesca', names: ['Algodão', 'Linho', 'Juta', 'Cânhamo', 'Sisal', 'Rami', 'Paina', 'Seda Vegetal', 'Fibra Dourada', 'Fio Celeste'] },
  flor:      { job: 'farmer', rarity: 'epico', color: '#ff7ad0', use: 'poções avançadas e corantes de skins', names: ['Margarida Prateada', 'Papoula Rubra', 'Girassol Dourado', 'Orquídea Azul', 'Lírio de Cristal', 'Lótus Sagrado', 'Rosa Negra', 'Flor-de-Cera Lunar', 'Flor-de-Fogo', 'Flor-da-Aurora'] },
  fazLend:   { job: 'farmer', rarity: 'lendario', color: '#ffb13b', use: 'peças lendárias (e vale muito no Mercado)', names: ['Semente Dourada', 'Trevo de Quatro Folhas', 'Lírio Eterno do Pântano', 'Edelvais da Montanha', 'Espiga do Trovão', 'Flor de Magma', 'Rosa Espectral', 'Flor Celeste', 'Orquídea da Tormenta', 'Semente da Aurora'] },
  // Caçador (depois das lutas)
  couro:     { job: 'trapper', rarity: 'comum', color: '#a8683a', use: 'selas, skins e bumerangues', names: GRADE_M.map((a) => 'Couro ' + a) },
  la:        { job: 'trapper', rarity: 'comum', color: '#f2ead8', use: 'skins, selas e varas de pesca', names: GRADE_F.map((a) => 'Lã ' + a) },
  carne:     { job: 'trapper', rarity: 'incomum', color: '#e05a5a', use: 'comidas', names: GRADE_F.map((a) => 'Carne ' + a) },
  osso:      { job: 'trapper', rarity: 'raro', color: '#e8e0c8', use: 'bumerangues', names: GRADE_M.map((a) => 'Osso ' + a) },
  pelagem:   { job: 'trapper', rarity: 'epico', color: '#c8a070', use: 'selas avançadas', names: GRADE_F.map((a) => 'Pelagem ' + a) },
  cacLend:   { job: 'trapper', rarity: 'lendario', color: '#ffb13b', use: 'peças lendárias (e vale muito no Mercado)', names: ['Presa de Ouro', 'Escama Cristalina', 'Couro Ancestral do Lodo', 'Chifre de Granito', 'Pena do Trovão', 'Couro de Salamandra', 'Véu Espectral', 'Pluma Celeste', 'Escama da Tormenta', 'Coração Primordial'] },
  // Pescador
  peixe:     { job: 'fisher', rarity: 'comum', color: '#7fb8e0', use: 'comidas', names: ['Lambari', 'Tilápia', 'Bagre', 'Truta', 'Carpa', 'Robalo', 'Salmão', 'Dourado', 'Peixe-Espada', 'Peixe-Celeste'] },
  alga:      { job: 'fisher', rarity: 'incomum', color: '#5fc48a', use: 'poções', names: ['Alga Verde', 'Alga Parda', 'Alga do Lodo', 'Alga Vermelha', 'Kelp', 'Alga Luminosa', 'Alga Fantasma', 'Alga Dourada', 'Alga Abissal', 'Alga Celeste'] },
  perola:    { job: 'fisher', rarity: 'raro', color: '#f6f0ff', use: 'colares e poções de chefe', names: ['Concha Lisa', 'Concha Rajada', 'Pérola de Rio', 'Pérola Branca', 'Pérola Rosada', 'Pérola Negra', 'Pérola Fantasma', 'Pérola Dourada', 'Pérola Abissal', 'Pérola Celeste'] },
  peixeRaro: { job: 'fisher', rarity: 'epico', color: '#ff8a5a', use: 'comidas que revivem e a Poção Celeste', names: ['Carpa Koi', 'Enguia Elétrica', 'Baiacu Real', 'Pirarucu', 'Peixe-Lanterna', 'Peixe-Brasa', 'Peixe-Fantasma', 'Arraia Celeste', 'Peixe-Dragão', 'Leviatã Mirim'] },
  pesLend:   { job: 'fisher', rarity: 'lendario', color: '#ffb13b', use: 'peças lendárias (e vale muito no Mercado)', names: ['Peixe-Sol da Alvorada', 'Escama de Sereia', 'Bagre Ancestral', 'Truta de Cristal', 'Enguia do Trovão', 'Carpa de Lava', 'Carpa Espectral', 'Koi Celeste', 'Serpente da Tormenta', 'Leviatã Dourado'] },
};
const RES_CAT_IDS = Object.keys(RES_CATS);
const resId = (cat, lv) => 'r_' + cat + '_' + lv;
// o que pode sair de um recurso de cada profissão e raridade (sorteio igual entre as categorias)
const JOB_RES_POOL = {};
for (const j of GATHER_JOB_IDS) {
  JOB_RES_POOL[j] = {};
  for (const r of JOB_RARITY_IDS) JOB_RES_POOL[j][r] = RES_CAT_IDS.filter((c) => RES_CATS[c].job === j && RES_CATS[c].rarity === r);
}

// ---------------- ferramentas ----------------
const toolId = (job, lv) => 't_' + job + '_' + lv;
// as ferramentas de cada profissão (as de cada nível e, desde a v0.30, as reforçadas e as de mestre do Ferreiro),
// da de nível mais alto para a mais baixa; montado no fim do arquivo, quando todos os itens existem
const TOOLS_OF = {};
const ownsItem = (p, id) => !!(p && p.items && Object.prototype.hasOwnProperty.call(p.items, id) && p.items[id] > 0);
// a melhor ferramenta da profissão que o treinador pode usar (nível <= nível da profissão): { id, lv, fx } ou null
// (a de nível mais alto; no mesmo nível, a reforçada ou a de mestre)
function bestTool(p, job) {
  const max = jobLevel(p, job);
  for (const t of TOOLS_OF[job] || []) if (t.lv <= max && ownsItem(p, t.id)) return { id: t.id, lv: t.lv, fx: ITEMS[t.id].fx || null };
  return null;
}
// a ferramenta que coleta um recurso deste nível: entre as que alcançam, a de melhor efeito (mestre > reforçada > comum)
function toolFor(p, job, nodeLv) {
  const max = jobLevel(p, job);
  let best = null;
  for (const t of TOOLS_OF[job] || []) {
    if (t.lv > max || t.lv < nodeLv || !ownsItem(p, t.id)) continue;
    if (!best || t.rank > best.rank || (t.rank === best.rank && t.lv < best.lv)) best = t;
  }
  return best ? { id: best.id, lv: best.lv, fx: ITEMS[best.id].fx || null } : null;
}
// a ferramenta mais forte que ele tem, mesmo acima do nível da profissão (para explicar a recusa)
function topToolOwned(p, job) {
  for (const t of TOOLS_OF[job] || []) if (ownsItem(p, t.id)) return { id: t.id, lv: t.lv };
  return null;
}

// ---------------- efeitos do treinador (joias, montaria e skin) ----------------
// regen: fração da vida por minuto (monstros fora da luta, sem nocaute); os outros: + fração
const TRAINER_FX = {
  docility:    { name: 'docilidade dos monstros enfrentados', max: 0.5, fmt: 'pct' },
  regen:       { name: 'regeneração fora da luta', max: 0.03, fmt: 'perMin' },
  gatherSpeed: { name: 'coleta mais rápida', max: 0.5, fmt: 'pct' },
  jobXp:       { name: 'XP de profissão', max: 1, fmt: 'pct' },
  dropRate:    { name: 'chance de materiais dos monstros', max: 1, fmt: 'pct' },
  moveSpeed:   { name: 'velocidade no mapa', max: 1, fmt: 'pct' },
  // (v0.46) o colar Visão do Outro Mundo e o Traje de Apoiador Oficial: a perfeição dos monstros no mapa, em cima do
  // nível (o servidor manda só para quem tem; sem isso, a perfeição só aparece depois de vencer a luta)
  sight:       { name: 'perfeição dos monstros no mapa', max: 1, fmt: 'flag' },
};
const TRAINER_FX_IDS = Object.keys(TRAINER_FX);
function fxText(fx) {
  const out = [];
  for (const k of TRAINER_FX_IDS) {
    const v = fx && fx[k];
    if (!v) continue;
    const d = TRAINER_FX[k];
    if (d.fmt === 'flag') { out.push('mostra a ' + d.name + ', em cima do nível'); continue; }
    out.push(d.fmt === 'perMin' ? '+' + String(Math.round(v * 1000) / 10).replace('.', ',') + '% da vida por minuto (' + d.name + ')' : '+' + Math.round(v * 100) + '% de ' + d.name);
  }
  // água funda (v0.29) e voo (v0.33): o barco navega, as que nadam atravessam nadando e as que voam passam por cima de
  // tudo (as que nadam e voam, v0.49: o Peixe-Voador e o Dragão Celeste, nadam na água funda e voam no resto)
  if (fx && fx.boat) out.push('navega na água funda (em terra, você anda a pé)');
  else if (fx && fx.fly) out.push(fx.swim ? 'voa por cima de árvores, casas e outros obstáculos e nada na água funda' : 'voa por cima de árvores, casas, água funda e outros obstáculos');
  else if (fx && fx.swim) out.push('atravessa a água funda nadando');
  return out.join(', ');
}

// ---------------- comidas (Cozinheiro) ----------------
// use.heal / use.revive: um monstro (como os consumíveis da loja); use.healTeam: toda a equipe;
// use.food: bônus de atributos nas próximas use.battles lutas que não são PvP (só um bônus por vez)
const FOOD_STATS = { str: 'Força', elem: 'Elemento', def: 'Defesa', hp: 'Vida', spd: 'Velocidade de ataque' };
const FOOD_STAT_IDS = Object.keys(FOOD_STATS);
const BOOST_NAMES = { xp: 'experiência', gold: 'ouro', dna: 'DNA' };
// a cor de cada Tinta do Domador (matiz de DYE_HUES)
const DYE_NAMES = { 0: 'vermelho', 25: 'laranja', 45: 'dourado', 80: 'verde-limão', 125: 'verde', 160: 'verde-água', 190: 'ciano', 215: 'azul', 245: 'anil', 275: 'roxo', 305: 'magenta', 335: 'rosa' };
function foodText(use) {
  if (!use) return '';
  if (use.food) return Object.keys(use.food).map((k) => '+' + Math.round(use.food[k] * 100) + '% de ' + FOOD_STATS[k]).join(', ') + ' nas próximas ' + use.battles + ' lutas que não são PvP';
  if (use.energy) return '+' + use.energy + ' de energia (passa do teto, até ' + ENERGY.cap + ')';
  if (use.boost) return '+' + Math.round((use.boost.mult - 1) * 100) + '% de ' + BOOST_NAMES[use.boost.kind] + ' nas próximas ' + use.boost.wins + ' vitórias (não soma com um bônus mais forte)';
  if (use.treat) return '+' + Math.round(use.treat.bonus * 100) + '% de docilidade nas próximas ' + use.treat.tries + ' tentativas de docilizar um selvagem (soma com as joias)';
  if (use.dye != null) return 'pinta a cor principal de um monstro de ' + (DYE_NAMES[use.dye] || 'outra cor') + ' (a secundária acompanha; criaturas únicas não mudam)';
  if (use.reviveTeam) return 'revive ' + (use.reviveTeam >= 1 ? 'com a vida cheia' : 'com ' + Math.round(use.reviveTeam * 100) + '% da vida') + ' os nocauteados da equipe e cura os outros até isso';
  if (use.healTeam) return 'cura ' + Math.round(use.healTeam * 100) + '% da vida de toda a equipe (não revive)';
  if (use.revive) return 'revive um monstro nocauteado com ' + Math.round(use.revive * 100) + '% da vida';
  if (use.heal) return 'cura ' + Math.round(use.heal * 100) + '% da vida de um monstro (não revive)';
  return '';
}

// ---------------- avatar: skins (Alfaiate) ----------------
// (as opções só de skin ficam no fim de AVATAR_OPTIONS: AVATAR_SKIN_OPTS em js/data/avatar.js)
const avIdx = (k, name) => AVATAR_OPTIONS[k].indexOf(name);
function effectiveLook(base, skinId) {
  const sk = skinId && Object.prototype.hasOwnProperty.call(ITEMS, skinId) ? ITEMS[skinId] : null;
  return sk && sk.kind === 'skin' ? Object.assign({}, base, sk.look) : base;
}

// ---------------- o que cada profissão de fabricação faz ----------------
const JOB_ITEMS = {};
const JOB_RECIPES = {};
const R = (cat, lv) => resId(cat, lv);
function recipe(id, job, lv, out, cost, opts) {
  if (JOB_RECIPES[id]) throw new Error('receita repetida: ' + id);
  JOB_RECIPES[id] = Object.assign({ id, job, lv, out, cost, xp: 0, shop: false }, opts || {});
}
// ingredientes mais variados conforme o nível
const plus = (cost, lv, extra) => { for (const [from, cat, n] of extra) if (lv >= from) cost[R(cat, lv)] = (cost[R(cat, lv)] || 0) + n; return cost; };

// Ferreiro: as ferramentas (nível 1 também à venda na Oficina). Os ingredientes de todas as receitas
// cobrem cada recurso comum, incomum, raro e épico em todos os níveis (o teste confere): nada coletado
// fica sem uso. Os lendários entram nas obras-primas (mais abaixo).
const SMITH_COST = {
  miner:      (lv) => plus({ [R('minerio', lv)]: 4, [R('tora', lv)]: 2 }, lv, [[4, 'pepita', 1], [7, 'cerne', 1]]),
  lumberjack: (lv) => plus({ [R('minerio', lv)]: 3, [R('tora', lv)]: 2, [R('cerne', lv)]: 1 }, lv, [[4, 'pepita', 1]]),
  farmer:     (lv) => plus({ [R('minerio', lv)]: 3, [R('galhos', lv)]: 2, [R('palha', lv)]: 2 }, lv, [[4, 'pepita', 1], [7, 'cerne', 1]]),
  trapper:    (lv) => plus({ [R('tora', lv)]: 2, [R('couro', lv)]: 2, [R('osso', lv)]: 1 }, lv, [[7, 'cerne', 1]]),
  fisher:     (lv) => plus({ [R('galhos', lv)]: 3, [R('la', lv)]: 1, [R('fibra', lv)]: 1 }, lv, [[4, 'minerio', 1], [7, 'cerne', 1]]),
};
for (const job of GATHER_JOB_IDS) {
  for (let lv = 1; lv <= JOB_MAX; lv++) {
    const id = toolId(job, lv);
    JOB_ITEMS[id] = {
      name: JOBS[job].tool + ' de ' + METALS[lv - 1], kind: 'tool', job, lv, sell: 5 * lv * lv, color: '#c8d0d8',
      price: lv === 1 ? JOB_TUNING.toolPrice : 0,
      desc: 'Ferramenta de ' + JOBS[job].name + ' nível ' + lv + ': ' + (job === 'trapper' ? 'extrai recursos de selvagens' : 'coleta recursos') + ' até o nível ' + lv + '. Só funciona com ' + JOBS[job].name + ' nível ' + lv + ' ou mais.',
    };
    recipe('tool_' + job + '_' + lv, 'smith', lv, { item: id, n: 1 }, SMITH_COST[job](lv), { shop: true });
  }
}

// Cozinheiro
const HEAL_FOODS = ['Lambari Assado', 'Tilápia Grelhada', 'Ensopado de Bagre', 'Truta na Brasa', 'Caldeirada de Carpa', 'Robalo ao Forno', 'Salmão Defumado', 'Dourado Recheado', 'Peixe-Espada Real', 'Banquete Celeste'];
const BUFF_FOODS = [
  ['Espetinho de Carne', { str: 1 }], ['Guisado Reforçado', { def: 1 }], ['Torta de Carne', { hp: 1 }], ['Sopa de Ervas Arcanas', { elem: 1 }],
  ['Salada Energética', { spd: 0.6 }], ['Assado do Caçador', { str: 1 }], ['Ensopado de Ferro', { def: 1 }], ['Torta do Banquete', { hp: 1 }],
  ['Caldo Místico', { elem: 1 }], ['Festim do Campeão', { str: 0.6, elem: 0.6, def: 0.6, hp: 0.6, spd: 0.3 }],
];
for (let lv = 1; lv <= JOB_MAX; lv++) {
  const heal = Math.min(1, Math.round((0.35 + 0.07 * (lv - 1)) * 100) / 100);
  const hid = 'f_cura_' + lv;
  JOB_ITEMS[hid] = { name: HEAL_FOODS[lv - 1], kind: 'consumable', job: 'cook', lv, use: { heal: lv === JOB_MAX ? 1 : heal }, sell: 4 * lv, color: '#ffb36b' };
  recipe('cura_' + lv, 'cook', lv, { item: hid, n: 2 }, { [R('peixe', lv)]: 2, [R('grao', lv)]: 1, [R('vegetal', lv)]: 1 }, { shop: true });
  const [bname, shape] = BUFF_FOODS[lv - 1];
  const mag = Math.round((0.05 + 0.01 * (lv - 1)) * 100) / 100;
  const food = {};
  for (const [k, w] of Object.entries(shape)) food[k] = Math.round(mag * w * 100) / 100;
  const bid = 'f_bonus_' + lv;
  JOB_ITEMS[bid] = { name: bname, kind: 'consumable', job: 'cook', lv, use: { food, battles: 5 + Math.floor((lv - 1) / 3) }, sell: 8 * lv, color: '#ff7f50' };
  recipe('bonus_' + lv, 'cook', lv, { item: bid, n: 1 }, { [R('carne', lv)]: 2, [R('vegetal', lv)]: 1, [R('erva', lv)]: 1 });
}
const REVIVE_FOODS = ['Caldo Revigorante', 'Sopa Quente da Vó', 'Ensopado da Coragem', 'Mingau de Ervas', 'Sopa da Vida', 'Caldo do Guerreiro', 'Ensopado Ancestral', 'Caldo de Fênix Mirim', 'Banquete da Fênix', 'Néctar da Aurora'];
for (let lv = 1; lv <= JOB_MAX; lv++) {
  const id = 'f_revive_' + lv;
  const v = Math.min(1, Math.round((0.3 + 0.078 * (lv - 1)) * 100) / 100);
  JOB_ITEMS[id] = { name: REVIVE_FOODS[lv - 1], kind: 'consumable', job: 'cook', lv, use: { revive: v }, sell: 12 * lv, color: '#ffd43b' };
  recipe('revive_' + lv, 'cook', lv, { item: id, n: 1 }, { [R('peixeRaro', lv)]: 1, [R('vegetal', lv)]: 2, [R('carne', lv)]: 1 });
}
for (const [lv, name, v] of [[5, 'Panelão da Vila', 0.4], [8, 'Caldeirão Festivo', 0.6], [10, 'Banquete dos Heróis', 1]]) {
  const id = 'f_equipe_' + lv;
  JOB_ITEMS[id] = { name, kind: 'consumable', job: 'cook', lv, use: { healTeam: v }, sell: 10 * lv, color: '#ffcf6b' };
  recipe('equipe_' + lv, 'cook', lv, { item: id, n: 1 }, { [R('peixe', lv)]: 3, [R('carne', lv)]: 2, [R('vegetal', lv)]: 2, [R('grao', lv)]: 2 });
}

// Fabricante de Poções: as poções de docilização (POTIONS em js/data/items.js; Radiante e Primordial só ele faz)
const ALCH = [
  [1, 'docile', 2, { alga: 2, erva: 1, resina: 1 }],
  [2, 'docile', 4, { alga: 3, erva: 2, resina: 1 }],
  [3, 'serene', 1, { alga: 2, erva: 1, resina: 1 }],
  [4, 'serene', 2, { alga: 3, erva: 2, resina: 1 }],
  [5, 'harmony', 1, { alga: 2, erva: 2, resina: 1, flor: 1 }],
  [6, 'harmony', 2, { alga: 3, erva: 3, resina: 1, flor: 1 }],
  [7, 'harmony', 3, { alga: 4, erva: 3, resina: 2, flor: 1 }],
  [8, 'sovereign', 1, { alga: 2, flor: 1, gema: 1, perola: 1, resina: 2 }],
  [9, 'sovereign', 2, { alga: 2, flor: 2, gema: 2, perola: 1, resina: 2 }],
  [10, 'celestial', 1, { alga: 2, resina: 1, flor: 2, gemaRara: 1, peixeRaro: 1, cerne: 1 }],
];
for (const [lv, pot, n, c] of ALCH) {
  const cost = {};
  for (const [cat, q] of Object.entries(c)) cost[R(cat, lv)] = q;
  recipe('pocao_' + pot + '_' + lv, 'alchemist', lv, { potion: pot, n }, cost, { shop: true });
}
recipe('pocao_radiant_6', 'alchemist', 6, { potion: 'radiant', n: 1 }, { [R('erva', 6)]: 2, [R('flor', 6)]: 1, [R('gema', 6)]: 1, [R('alga', 6)]: 2 });
recipe('pocao_primordial_9', 'alchemist', 9, { potion: 'primordial', n: 1 }, { [R('erva', 9)]: 2, [R('flor', 9)]: 2, [R('gemaRara', 9)]: 1, [R('perola', 9)]: 1 });

// Joalheiro: um anel e um colar por nível (o treinador usa 1 colar e 2 anéis)
const JEWEL_ADJ = { docility: 'Sereno', regen: 'Vital', gatherSpeed: 'Ágil', jobXp: 'Sábio', dropRate: 'Próspero' };
const JEWEL_PLAN = [
  [['docility', 0.02], ['regen', 0.004]],
  [['gatherSpeed', 0.04], ['jobXp', 0.04]],
  [['docility', 0.03], ['dropRate', 0.08]],
  [['regen', 0.006], ['gatherSpeed', 0.05]],
  [['jobXp', 0.06], ['docility', 0.04]],
  [['dropRate', 0.12], ['regen', 0.008]],
  [['gatherSpeed', 0.07], ['jobXp', 0.08]],
  [['docility', 0.05], ['dropRate', 0.15]],
  [['regen', 0.01], ['gatherSpeed', 0.09]],
  [['jobXp', 0.1], ['docility', 0.06]],
];
for (let lv = 1; lv <= JOB_MAX; lv++) {
  const [[ak, av], [ck, cv]] = JEWEL_PLAN[lv - 1];
  const aid = 'j_anel_' + lv, cid = 'j_colar_' + lv;
  JOB_ITEMS[aid] = { name: 'Anel ' + JEWEL_ADJ[ak] + ' de ' + METALS[lv - 1], kind: 'jewel', slot: 'anel', job: 'jeweler', lv, fx: { [ak]: av }, sell: 20 * lv, color: '#ffd43b' };
  JOB_ITEMS[cid] = { name: 'Colar ' + JEWEL_ADJ[ck] + ' de ' + GEMS[lv - 1], kind: 'jewel', slot: 'colar', job: 'jeweler', lv, fx: { [ck]: cv }, sell: 24 * lv, color: '#9fe8ff' };
  recipe('anel_' + lv, 'jeweler', lv, { item: aid, n: 1 }, { [R('minerio', lv)]: 2, [R('pepita', lv)]: 1, [R('gema', lv)]: 1 }, { shop: true });
  recipe('colar_' + lv, 'jeweler', lv, { item: cid, n: 1 }, { [R('pepita', lv)]: 2, [R('perola', lv)]: 1, [R('gemaRara', lv)]: 1 });
}

// Domador: selas. Cada sela traz a sua montaria, uma criatura própria (modelo em js/models/mounts.js, nada do
// gerador de monstros): speed = +velocidade no mapa; swim = atravessa a água funda nadando; fly = voa por
// cima de tudo (v0.29: montaria que nada ou voa anda na água; v0.33: quem voa passa por cima dos obstáculos; v0.49:
// o Peixe-Voador e o Dragão Celeste, que sempre apareceram no ar, voam de verdade e continuam nadando na água)
const SADDLES = [
  { key: 'lobo', lv: 1, name: 'Sela de Lobo Cinzento', speed: 0.15 },
  { key: 'lagarto', lv: 2, name: 'Sela de Lagarto Corredor', speed: 0.2 },
  { key: 'ave', lv: 3, name: 'Sela de Ave Corredora', speed: 0.25, fx: { gatherSpeed: 0.03 } },
  { key: 'lince', lv: 4, name: 'Sela de Lince', speed: 0.3 },
  { key: 'tartaruga', lv: 5, name: 'Sela de Tartaruga do Rio', speed: 0.15, swim: true },
  { key: 'loboAlfa', lv: 6, name: 'Sela de Lobo Alfa', speed: 0.35, fx: { docility: 0.03 } },
  { key: 'tigre', lv: 7, name: 'Sela de Tigre de Guerra', speed: 0.4, fx: { dropRate: 0.05 } },
  { key: 'peixeVoador', lv: 8, name: 'Sela de Peixe-Voador', speed: 0.35, swim: true, fly: true, fx: { gatherSpeed: 0.05 } },
  { key: 'grifo', lv: 9, name: 'Sela de Grifo', speed: 0.5, fly: true, fx: { jobXp: 0.05 } },
  { key: 'dragao', lv: 10, name: 'Sela de Dragão Celeste', speed: 0.6, swim: true, fly: true, fx: { docility: 0.03, jobXp: 0.05 } },
];
for (const s of SADDLES) {
  const id = 'sl_' + s.key;
  const fx = Object.assign({ moveSpeed: s.speed }, s.fx || {});
  JOB_ITEMS[id] = { name: s.name, kind: 'saddle', job: 'tamer', lv: s.lv, fx, mount: { model: s.key, swim: !!s.swim, fly: !!s.fly }, sell: 30 * s.lv, color: '#7dffb0' };
  recipe('sela_' + s.key, 'tamer', s.lv, { item: id, n: 1 },
    plus({ [R('couro', s.lv)]: 3, [R('la', s.lv)]: 2, [R('tora', s.lv)]: 2, [R('minerio', s.lv)]: 1, [R('pelagem', s.lv)]: 1 }, s.lv, [[9, 'osso', 1]]), { shop: true });
}
// Barco de Madeira (v0.29): a montaria da missão-tutorial das profissões ("O Barco de Madeira", da Artesã
// Iolanda). A missão ensina a coletar, aprender a receita e fabricar o casco na bancada; o barco vem no fim
// dela (não se fabrica direto, não se compra e não cai). Navega na água funda; em terra, o treinador anda a
// pé (a tela só desenha o barco na água). bound: preso à conta (não se vende, não se troca, nem no Mercado).
JOB_ITEMS.sl_barco = {
  name: 'Barco de Madeira', kind: 'saddle', lv: 1, fx: {}, mount: { model: 'barco', swim: true, fly: false, boat: true }, sell: 0, bound: true, color: '#d8a25e',
  desc: 'Montaria da missão O Barco de Madeira (Artesã Iolanda). Navega na água funda: lagos e rios fundos, peixes longe da margem, pesca em água funda e a Dama das Águas no meio do lago. Em terra você anda a pé. Toque em Montar nele, na Bolsa; depois o botão da montaria, no canto do mapa, monta e desce. Preso à conta: não se vende nem se troca.',
};
JOB_ITEMS.casco_barco = {
  name: 'Casco de Barco', kind: 'quest', lv: 1, sell: 0, bound: true, color: '#c08a52',
  desc: 'O casco que você fez na bancada da Oficina. Leve à Artesã Iolanda para ela terminar o seu Barco de Madeira.',
};
recipe('casco_barco', 'tamer', 1, { item: 'casco_barco', n: 1 }, { [R('galhos', 1)]: 2, [R('minerio', 1)]: 1 }, { quest: 'oficina_barco' });

// Alfaiate: skins (look: o que muda na aparência; fx: pequenos atributos de algumas)
const SKINS = [
  { key: 'aprendiz', lv: 1, name: 'Traje de Aprendiz', look: { outfit: 'avental', hat: 'faixa', color: 6, color2: 1, hatColor: 7 } },
  { key: 'lenhador', lv: 2, name: 'Roupa de Lenhador', fx: { gatherSpeed: 0.02 }, look: { outfit: 'jaqueta', hat: 'gorro', color: 0, color2: 3, hatColor: 1 } },
  { key: 'minerador', lv: 3, name: 'Macacão de Minerador', look: { outfit: 'macacao', hat: 'capacete', color: 1, color2: 0, hatColor: 4 } },
  { key: 'fazendeiro', lv: 4, name: 'Traje de Fazendeiro', fx: { jobXp: 0.03 }, look: { outfit: 'macacao', hat: 'palha', color: 2, color2: 1, hatColor: 4 } },
  { key: 'viajante', lv: 5, name: 'Roupa de Viajante', fx: { moveSpeed: 0.04 }, look: { outfit: 'manto', hat: 'capuz', color: 6, color2: 1, hatColor: 7 } },
  { key: 'cacador', lv: 6, name: 'Gibão de Caçador', fx: { dropRate: 0.05 }, look: { outfit: 'gibao', hat: 'chapeu', color: 6, color2: 4, hatColor: 7 } },
  { key: 'pescador', lv: 7, name: 'Traje de Pescador', fx: { gatherSpeed: 0.04 }, look: { outfit: 'gibao', hat: 'palha', color: 5, color2: 3, hatColor: 4 } },
  { key: 'nobre', lv: 8, name: 'Traje Nobre', look: { outfit: 'nobre', hat: 'nenhum', color: 4, color2: 5, hatColor: 4 } },
  { key: 'andarilho', lv: 9, name: 'Manto do Andarilho', fx: { moveSpeed: 0.06 }, look: { outfit: 'manto', hat: 'capuz', color: 8, color2: 5, hatColor: 5 } },
  { key: 'real', lv: 10, name: 'Traje Real', fx: { jobXp: 0.05, moveSpeed: 0.05 }, look: { outfit: 'nobre', hat: 'coroa', color: 0, color2: 2, hatColor: 4 } },
];
for (const s of SKINS) {
  const id = 'sk_' + s.key;
  const look = Object.assign({}, s.look, { outfit: avIdx('outfit', s.look.outfit), hat: avIdx('hat', s.look.hat) });
  JOB_ITEMS[id] = { name: s.name, kind: 'skin', job: 'tailor', lv: s.lv, look, fx: s.fx || {}, sell: 25 * s.lv, color: '#ff9ed2' };
  recipe('skin_' + s.key, 'tailor', s.lv, { item: id, n: 1 }, { [R('la', s.lv)]: 3, [R('fibra', s.lv)]: 1, [R('couro', s.lv)]: 1, [R('flor', s.lv)]: 1 }, { shop: true });
}

// Obras-primas: receitas raras que usam os recursos lendários (a Oficina não vende: caem de monstros e
// chefes, vêm de missões e eventos, ou do Mercado). Fora delas, o lendário vale muito na venda.
const MASTERPIECES = [
  { key: 'anel_fortuna', job: 'jeweler', lv: 4, cost: { minLend: 1, pepita: 2, gema: 1 },
    item: { id: 'j_anel_fortuna', name: 'Anel da Fortuna', kind: 'jewel', slot: 'anel', fx: { dropRate: 0.15, docility: 0.03 }, sell: 400, color: '#ffb13b' } },
  { key: 'banquete_lendario', job: 'cook', lv: 4, cost: { pesLend: 1, fazLend: 1, carne: 2 },
    item: { id: 'f_lendario', name: 'Banquete Lendário', kind: 'consumable', use: { food: { str: 0.08, elem: 0.08, def: 0.08, hp: 0.08 }, battles: 8 }, sell: 300, color: '#ffb13b' } },
  { key: 'sela_unicornio', job: 'tamer', lv: 7, cost: { cacLend: 1, madLend: 1, couro: 3, pelagem: 1 },
    item: { id: 'sl_unicornio', name: 'Sela de Unicórnio', kind: 'saddle', fx: { moveSpeed: 0.5, docility: 0.04, gatherSpeed: 0.05 }, sell: 900, color: '#ffb13b',
      mount: { model: 'unicornio', swim: false, fly: false } } },
  { key: 'traje_artesao', job: 'tailor', lv: 7, cost: { fazLend: 1, cacLend: 1, la: 3, fibra: 1 },
    item: { id: 'sk_artesao', name: 'Traje do Mestre Artesão', kind: 'skin', fx: { gatherSpeed: 0.06, jobXp: 0.06 }, sell: 700, color: '#ffb13b',
      look: { outfit: 'gibao', hat: 'capacete', color: 4, color2: 1, hatColor: 4 } } },
  { key: 'colar_vinculo', job: 'jeweler', lv: 10, cost: { minLend: 1, pesLend: 1, gemaRara: 1 },
    item: { id: 'j_colar_vinculo', name: 'Colar do Vínculo', kind: 'jewel', slot: 'colar', fx: { docility: 0.08, regen: 0.012 }, sell: 1500, color: '#ffb13b' } },
  // (v0.46, pedido do dono do jogo) o colar do nível mais alto do Joalheiro: vê a perfeição dos monstros no mapa
  { key: 'colar_visao', job: 'jeweler', lv: 10, cost: { minLend: 1, pesLend: 1, gemaRara: 2, perola: 1 },
    item: { id: 'j_colar_visao', name: 'Visão do Outro Mundo', kind: 'jewel', slot: 'colar', fx: { sight: 1, docility: 0.03 }, sell: 1800, color: '#c58cff' } },
  { key: 'sela_fenix', job: 'tamer', lv: 10, cost: { madLend: 1, cacLend: 1, pelagem: 2, couro: 3 },
    item: { id: 'sl_fenix', name: 'Sela de Fênix', kind: 'saddle', fx: { moveSpeed: 0.7, jobXp: 0.08, dropRate: 0.08 }, sell: 1800, color: '#ffb13b',
      mount: { model: 'fenix', swim: false, fly: true } } },
];
for (const m of MASTERPIECES) {
  const it = Object.assign({ job: m.job, lv: m.lv, masterpiece: true }, m.item);
  if (it.kind === 'skin') it.look = Object.assign({}, it.look, { outfit: avIdx('outfit', it.look.outfit), hat: avIdx('hat', it.look.hat) });
  const id = it.id;
  delete it.id;
  JOB_ITEMS[id] = it;
  const cost = {};
  for (const [cat, q] of Object.entries(m.cost)) cost[R(cat, m.lv)] = q;
  recipe(m.key, m.job, m.lv, { item: id, n: 1 }, cost);
}

// ---------------- v0.30: mais 10 receitas para cada profissão de fabricação ----------------
// Todas com efeito de verdade, decidido no servidor: comidas, energia, elixires, petiscos e tintas em
// server/progress.js (item.use) e na docilização (server/game.js); joias e skins pelo trainerFx; as
// ferramentas reforçadas e de mestre na coleta (toolFor em server/jobs.js). Ingredientes do nível da receita.
const costOf = (lv, c) => { const out = {}; for (const [cat, q] of Object.entries(c)) out[R(cat, lv)] = q; return out; };
const buffMag = (lv) => Math.round((0.05 + 0.01 * (lv - 1)) * 100) / 100;
// Cozinheiro: pratos de dois atributos, curas da equipe e caldos que revivem a equipe toda
const COOK_PLUS = [
  { key: 'pao_ervas', lv: 1, name: 'Pão de Ervas', use: { healTeam: 0.2 }, cost: { grao: 2, erva: 1 }, shop: true },
  { key: 'espetinho_apimentado', lv: 2, name: 'Espetinho Apimentado', duo: { str: 0.7, spd: 0.5 }, cost: { carne: 2, vegetal: 1 }, shop: true },
  { key: 'sopa_raizes', lv: 3, name: 'Sopa de Raízes', use: { healTeam: 0.3 }, cost: { vegetal: 2, grao: 1, peixe: 1 }, shop: true },
  { key: 'guisado_coragem', lv: 4, name: 'Guisado da Coragem', duo: { hp: 0.7, def: 0.7 }, cost: { carne: 2, vegetal: 1, erva: 1 }, shop: true },
  { key: 'caldo_restaurador', lv: 5, name: 'Caldo Restaurador', use: { reviveTeam: 0.25 }, cost: { peixe: 2, erva: 2, carne: 1 } },
  { key: 'peixe_arcano', lv: 6, name: 'Peixe ao Molho Arcano', duo: { elem: 0.7, spd: 0.5 }, cost: { peixe: 2, erva: 1, alga: 1 }, shop: true },
  { key: 'torta_viajante', lv: 7, name: 'Torta do Viajante', duo: { str: 0.7, hp: 0.7 }, cost: { carne: 2, grao: 2, vegetal: 1 } },
  { key: 'sopa_herois', lv: 8, name: 'Sopa dos Heróis', use: { reviveTeam: 0.5 }, cost: { peixeRaro: 1, carne: 2, erva: 2 } },
  { key: 'banquete_elemental', lv: 9, name: 'Banquete Elemental', duo: { elem: 0.7, def: 0.7 }, cost: { peixe: 2, carne: 2, erva: 1, alga: 1 } },
  { key: 'ceia_aurora', lv: 10, name: 'Ceia da Aurora', use: { reviveTeam: 1 }, cost: { peixeRaro: 2, carne: 2, vegetal: 2, erva: 1 } },
];
for (const c of COOK_PLUS) {
  let use = c.use;
  if (c.duo) {
    const food = {};
    for (const [k, w] of Object.entries(c.duo)) food[k] = Math.round(buffMag(c.lv) * w * 100) / 100;
    use = { food, battles: 5 + Math.floor((c.lv - 1) / 3) };
  }
  JOB_ITEMS['f_' + c.key] = { name: c.name, kind: 'consumable', job: 'cook', lv: c.lv, use, sell: (use.food ? 9 : use.reviveTeam ? 15 : 6) * c.lv, color: '#ffb36b' };
  recipe(c.key, 'cook', c.lv, { item: 'f_' + c.key, n: c.use && c.use.healTeam ? 2 : 1 }, costOf(c.lv, c.cost), { shop: !!c.shop });
}
// Fabricante de Poções: energia guardada num frasco (os ingredientes custam mais energia para coletar do que ele
// devolve: é um jeito de guardar, não de ganhar) e elixires de experiência, ouro e DNA por vitórias
const ALCH_PLUS = [
  { key: 'gota_energia', lv: 1, name: 'Gota de Energia', use: { energy: 15 }, cost: { alga: 2, erva: 1 }, color: '#ffe066', shop: true },
  { key: 'tonico_saber', lv: 2, name: 'Tônico do Saber', use: { boost: { kind: 'xp', mult: 1.2, wins: 10 } }, cost: { erva: 2, alga: 1, palha: 2 }, color: '#c08bff', shop: true },
  { key: 'tonico_fortuna', lv: 3, name: 'Tônico da Fortuna', use: { boost: { kind: 'gold', mult: 1.25, wins: 10 } }, cost: { alga: 2, resina: 1, grao: 1 }, color: '#ffcc4d', shop: true },
  { key: 'frasco_energia', lv: 4, name: 'Frasco de Energia', use: { energy: 30 }, cost: { alga: 2, erva: 2, resina: 1 }, color: '#ffe066', shop: true },
  { key: 'tonico_genetico', lv: 5, name: 'Tônico Genético', use: { boost: { kind: 'dna', mult: 1.25, wins: 10 } }, cost: { alga: 2, erva: 1, gema: 1 }, color: '#7ee07e' },
  { key: 'essencia_saber', lv: 6, name: 'Essência do Saber', use: { boost: { kind: 'xp', mult: 1.3, wins: 15 } }, cost: { erva: 3, resina: 1, flor: 1 }, color: '#c08bff' },
  { key: 'elixir_energia', lv: 7, name: 'Elixir de Energia', use: { energy: 50 }, cost: { alga: 3, erva: 2, resina: 1, flor: 1 }, color: '#ffe066', shop: true },
  { key: 'essencia_fortuna', lv: 8, name: 'Essência da Fortuna', use: { boost: { kind: 'gold', mult: 1.4, wins: 15 } }, cost: { alga: 2, resina: 2, pepita: 1, perola: 1 }, color: '#ffcc4d' },
  { key: 'essencia_genetica', lv: 9, name: 'Essência Genética', use: { boost: { kind: 'dna', mult: 1.4, wins: 15 } }, cost: { alga: 2, erva: 2, gemaRara: 1 }, color: '#7ee07e' },
  { key: 'elixir_sabios', lv: 10, name: 'Elixir dos Sábios', use: { boost: { kind: 'xp', mult: 1.5, wins: 20 } }, cost: { erva: 3, flor: 2, gemaRara: 1, cerne: 1 }, color: '#c08bff' },
];
for (const a of ALCH_PLUS) {
  JOB_ITEMS['e_' + a.key] = { name: a.name, kind: 'consumable', job: 'alchemist', lv: a.lv, use: a.use, sell: 10 * a.lv, color: a.color };
  recipe(a.key, 'alchemist', a.lv, { item: 'e_' + a.key, n: 1 }, costOf(a.lv, a.cost), { shop: !!a.shop });
}
// Joalheiro: joias de dois efeitos (e a primeira joia de velocidade no mapa)
const JEWEL_PLUS = [
  { key: 'viajante', lv: 1, slot: 'anel', name: 'Anel do Viajante de Cobre', fx: { moveSpeed: 0.03 }, shop: true },
  { key: 'coletor', lv: 2, slot: 'colar', name: 'Colar do Coletor de Ágata', fx: { gatherSpeed: 0.03, jobXp: 0.02 }, shop: true },
  { key: 'domador', lv: 3, slot: 'anel', name: 'Anel do Domador de Ferro', fx: { docility: 0.02, regen: 0.003 }, shop: true },
  { key: 'sorte', lv: 4, slot: 'colar', name: 'Colar da Sorte de Ametista', fx: { dropRate: 0.08, moveSpeed: 0.02 } },
  { key: 'mestre', lv: 5, slot: 'anel', name: 'Anel do Mestre de Ouro', fx: { jobXp: 0.05, gatherSpeed: 0.03 }, shop: true },
  { key: 'pastor', lv: 6, slot: 'colar', name: 'Colar do Pastor de Granada', fx: { regen: 0.007, docility: 0.02 } },
  { key: 'cacador', lv: 7, slot: 'anel', name: 'Anel do Caçador de Cobalto', fx: { dropRate: 0.1, docility: 0.02 } },
  { key: 'vento', lv: 8, slot: 'colar', name: 'Colar do Vento de Esmeralda', fx: { moveSpeed: 0.06, gatherSpeed: 0.04 } },
  { key: 'guardiao', lv: 9, slot: 'anel', name: 'Anel do Guardião de Adamantita', fx: { regen: 0.009, jobXp: 0.05 } },
  { key: 'sabio', lv: 10, slot: 'colar', name: 'Colar do Sábio de Diamante', fx: { jobXp: 0.1, dropRate: 0.1 } },
];
for (const j of JEWEL_PLUS) {
  const id = 'j_' + j.slot + '_' + j.key;
  JOB_ITEMS[id] = { name: j.name, kind: 'jewel', slot: j.slot, job: 'jeweler', lv: j.lv, fx: j.fx, sell: (j.slot === 'anel' ? 26 : 30) * j.lv, color: j.slot === 'anel' ? '#ffd43b' : '#9fe8ff' };
  recipe('joia_' + j.key, 'jeweler', j.lv, { item: id, n: 1 },
    costOf(j.lv, j.slot === 'anel' ? { minerio: 2, pepita: 2, gema: 1 } : { pepita: 2, perola: 1, gema: 1, gemaRara: 1 }), { shop: !!j.shop });
}
// Domador: petiscos de docilização (próximas tentativas contra selvagens) e tintas para os monstros
const TREATS = [[1, 'Petisco Crocante', 0.05, 3], [3, 'Petisco de Carne Seca', 0.08, 3], [5, 'Petisco Recheado', 0.12, 4], [7, 'Petisco Gourmet', 0.16, 4], [9, 'Petisco do Domador', 0.2, 5]];
for (const [lv, name, bonus, tries] of TREATS) {
  JOB_ITEMS['pt_' + lv] = { name, kind: 'consumable', job: 'tamer', lv, use: { treat: { bonus, tries } }, sell: 8 * lv, color: '#d08a4a' };
  recipe('petisco_' + lv, 'tamer', lv, { item: 'pt_' + lv, n: 2 }, costOf(lv, lv >= 5 ? { carne: 2, grao: 1, erva: 1, peixe: 1 } : { carne: 2, grao: 1, erva: 1 }), { shop: lv <= 5 });
}
const DYES = [[2, 'Tinta Vermelha', 0], [4, 'Tinta Verde', 125], [6, 'Tinta Azul', 215], [8, 'Tinta Roxa', 275], [10, 'Tinta Dourada', 45]];
for (const [lv, name, hue] of DYES) {
  JOB_ITEMS['tn_' + lv] = { name, kind: 'consumable', job: 'tamer', lv, use: { dye: hue }, sell: 12 * lv, color: rgbToHex(...hslToRgb(hue, 0.6, 0.5)) };
  recipe('tinta_' + lv, 'tamer', lv, { item: 'tn_' + lv, n: 1 }, costOf(lv, { vegetal: 2, resina: 1, alga: 1 }), { shop: lv <= 6 });
}
// Alfaiate: dez trajes novos (com as roupas e acessórios que já existem, em cores e efeitos próprios)
const SKINS_PLUS = [
  { key: 'alquimista', lv: 1, name: 'Jaleco do Alquimista', fx: { jobXp: 0.02 }, look: { outfit: 'jaleco', hat: 'oculos', color: 7, color2: 3, hatColor: 5 }, shop: true },
  { key: 'cozinheiro', lv: 2, name: 'Avental do Cozinheiro', fx: { regen: 0.002 }, look: { outfit: 'avental', hat: 'touca', color: 7, color2: 0, hatColor: 0 }, shop: true },
  { key: 'treino', lv: 3, name: 'Armadura de Treino', fx: { docility: 0.01 }, look: { outfit: 'armadura', hat: 'elmo', color: 1, color2: 0, hatColor: 2 }, shop: true },
  { key: 'festa', lv: 4, name: 'Vestido de Festa', fx: { moveSpeed: 0.03 }, look: { outfit: 'vestido', hat: 'laco', color: 9, color2: 2, hatColor: 1 }, shop: true },
  { key: 'domador', lv: 5, name: 'Túnica do Domador', fx: { docility: 0.02 }, look: { outfit: 'tunica', hat: 'chapeu', color: 2, color2: 1, hatColor: 7 } },
  { key: 'explorador', lv: 6, name: 'Jaqueta de Explorador', fx: { gatherSpeed: 0.04, moveSpeed: 0.02 }, look: { outfit: 'jaqueta', hat: 'bone', color: 6, color2: 4, hatColor: 3 }, shop: true },
  { key: 'erudito', lv: 7, name: 'Manto do Erudito', fx: { jobXp: 0.05 }, look: { outfit: 'manto', hat: 'capuz', color: 4, color2: 3, hatColor: 6 } },
  { key: 'guardiao', lv: 8, name: 'Armadura do Guardião', fx: { regen: 0.005, docility: 0.02 }, look: { outfit: 'armadura', hat: 'elmo', color: 3, color2: 5, hatColor: 4 } },
  { key: 'mestre_cacador', lv: 9, name: 'Gibão do Mestre Caçador', fx: { dropRate: 0.08, gatherSpeed: 0.03 }, look: { outfit: 'gibao', hat: 'chapeu', color: 8, color2: 1, hatColor: 7 } },
  { key: 'celestial', lv: 10, name: 'Traje Celestial', fx: { jobXp: 0.06, regen: 0.006, moveSpeed: 0.04 }, look: { outfit: 'nobre', hat: 'coroa', color: 7, color2: 3, hatColor: 4 } },
];
for (const sk of SKINS_PLUS) {
  const look = Object.assign({}, sk.look, { outfit: avIdx('outfit', sk.look.outfit), hat: avIdx('hat', sk.look.hat) });
  JOB_ITEMS['sk_' + sk.key] = { name: sk.name, kind: 'skin', job: 'tailor', lv: sk.lv, look, fx: sk.fx, sell: 28 * sk.lv, color: '#ff9ed2' };
  const armor = sk.look.outfit === 'armadura';
  recipe('skin_' + sk.key, 'tailor', sk.lv, { item: 'sk_' + sk.key, n: 1 },
    costOf(sk.lv, armor ? { minerio: 2, couro: 2, la: 1, fibra: 1 } : { la: 3, fibra: 1, couro: 1, flor: 1 }), { shop: !!sk.shop });
}
// Ferreiro: ferramentas reforçadas (nível 4) e de mestre (nível 8) de cada profissão de coleta: coletam mais
// rápido e dão mais XP de profissão quando são a ferramenta usada (o Caçador ganha só a XP)
const TOOL_PLUS = [
  { lv: 4, suf: 'r', rank: 1, adj: ['Reforçado', 'Reforçada'], fx: { gatherSpeed: 0.08 }, trap: { jobXp: 0.06 }, extra: { gema: 1 } },
  { lv: 8, suf: 'm', rank: 2, adj: ['de Mestre', 'de Mestre'], fx: { gatherSpeed: 0.12, jobXp: 0.06 }, trap: { jobXp: 0.1 }, extra: { gemaRara: 1, pepita: 2 } },
];
for (const job of GATHER_JOB_IDS) {
  for (const t of TOOL_PLUS) {
    const id = toolId(job, t.lv) + t.suf, tool = JOBS[job].tool;
    const fem = /a$/.test(tool);
    const fx = job === 'trapper' ? t.trap : t.fx;
    JOB_ITEMS[id] = {
      name: tool + ' ' + t.adj[fem ? 1 : 0] + ' de ' + METALS[t.lv - 1], kind: 'tool', job, lv: t.lv, rank: t.rank, fx, sell: 8 * t.lv * t.lv, color: '#e0e8f0', price: 0,
      desc: 'Ferramenta de ' + JOBS[job].name + ' nível ' + t.lv + (job === 'trapper' ? ': extrai recursos de selvagens' : ': coleta recursos') + ' até o nível ' + t.lv + ' com ' + fxText(fx)
        + ' quando é a usada (a melhor que alcança o recurso entra sozinha). Só funciona com ' + JOBS[job].name + ' nível ' + t.lv + ' ou mais.',
    };
    const cost = SMITH_COST[job](t.lv);
    for (const [cat, q] of Object.entries(t.extra)) cost[R(cat, t.lv)] = (cost[R(cat, t.lv)] || 0) + q;
    recipe('tool_' + job + '_' + t.lv + t.suf, 'smith', t.lv, { item: id, n: 1 }, cost, { shop: t.rank === 1 });
  }
}

// ---------------- v0.31: a Grande Fênix (Passe de Temporada) e os prêmios do Festival da Pesca ----------------
// Grande Fênix: a sela exclusiva do Passe de Temporada premium (o prêmio do nível 1 da trilha premium). Voa, é a
// mais rápida do jogo e junta bônus que nenhuma outra junta. Não se fabrica nem cai: só pelo passe.
// bound: presa à conta (não se vende, não se troca, nem no Mercado).
JOB_ITEMS.sl_grande_fenix = {
  name: 'Sela da Grande Fênix', kind: 'saddle', lv: 1, fx: { moveSpeed: 0.8, jobXp: 0.1, dropRate: 0.1, docility: 0.04, gatherSpeed: 0.05 },
  mount: { model: 'grandeFenix', swim: false, fly: true }, sell: 0, bound: true, exclusive: 'pass', color: '#ffb02e',
};
// Festival da Pesca (o primeiro evento, js/data/events.js): no fim da trilha vêm o traje do Mestre Pescador e a
// receita da sela da Dama das Águas. A receita é do Domador nível 1 com ingredientes de nível 1 (sem requisito
// mínimo); a sela nada na água funda e rasteja em terra. Tudo preso à conta.
JOB_ITEMS.sl_dama = {
  name: 'Sela da Dama das Águas', kind: 'saddle', job: 'tamer', lv: 1, fx: { moveSpeed: 0.45, gatherSpeed: 0.08, jobXp: 0.06 },
  mount: { model: 'dama', swim: true, fly: false }, sell: 0, bound: true, exclusive: 'event', color: '#43d6d0',
};
recipe('sela_dama', 'tamer', 1, { item: 'sl_dama', n: 1 }, { [R('couro', 1)]: 4, [R('la', 1)]: 3, [R('peixe', 1)]: 4, [R('alga', 1)]: 2, [R('perola', 1)]: 1 }, { event: 'festival_pesca' });
JOB_ITEMS.sk_mestre_pescador = {
  name: 'Traje do Mestre Pescador', kind: 'skin', lv: 1, fx: { gatherSpeed: 0.06, jobXp: 0.05 }, sell: 0, bound: true, exclusive: 'event', color: '#7fd4ff',
  look: { outfit: avIdx('outfit', 'colete'), hat: avIdx('hat', 'pescador'), color: 1, color2: 3, hatColor: 1 },
};
// (v0.46, pedido do dono do jogo) o Traje de Apoiador Oficial: só no Pacote do Apoiador Oficial (conteudo/loja.json,
// comprado com dinheiro e conferido na Google Play), com o título Apoiador Oficial. Mostra a perfeição dos monstros no
// mapa, como o colar Visão do Outro Mundo. A roupa (casaca com capa e a estrela no peito) só existe nele.
JOB_ITEMS.sk_apoiador = {
  name: 'Traje de Apoiador Oficial', kind: 'skin', lv: 1, fx: { sight: 1 }, sell: 0, bound: true, exclusive: 'apoiador', color: '#ffd34d',
  look: { outfit: avIdx('outfit', 'apoiador'), hat: avIdx('hat', 'nenhum'), color: 4, color2: 5, hatColor: 4 },
};
for (const id of ['sl_grande_fenix', 'sl_dama', 'sk_mestre_pescador', 'sk_apoiador']) {
  const d = JOB_ITEMS[id];
  const fx = d.kind === 'saddle' ? 'Montaria: ' + fxText(Object.assign({}, d.fx, { swim: d.mount.swim, fly: d.mount.fly })) : 'Skin do personagem: ' + fxText(d.fx);
  d.desc = (d.exclusive === 'pass' ? 'Exclusiva do Passe de Temporada premium. ' : d.exclusive === 'apoiador' ? 'Do Pacote do Apoiador Oficial: obrigado por apoiar o jogo! ' : 'Prêmio do Festival da Pesca. ') + fx + '. Presa à conta: não se vende nem se troca.';
}

// ---------------- recursos e receitas viram itens ----------------
for (const cat of RES_CAT_IDS) {
  const c = RES_CATS[cat], rar = JOB_RARITY[c.rarity];
  for (let lv = 1; lv <= JOB_MAX; lv++) {
    JOB_ITEMS[resId(cat, lv)] = {
      name: c.names[lv - 1], kind: 'resource', job: c.job, lv, rarity: c.rarity, cat, sell: rar.sell * lv, color: c.color,
      desc: rar.name + ' · nível ' + lv + ' · ' + JOBS[c.job].name + '. Usado em ' + c.use + '.',
    };
  }
}
const JOB_RECIPE_IDS = Object.keys(JOB_RECIPES);
const outName = (o) => (o.potion ? POTIONS[o.potion].name : JOB_ITEMS[o.item].name);
for (const id of JOB_RECIPE_IDS) {
  const r = JOB_RECIPES[id];
  r.xp = recipeXp(r);
  r.name = outName(r.out) + (r.out.n > 1 ? ' (' + r.out.n + ')' : '');
  JOB_ITEMS['rc_' + id] = {
    name: 'Receita: ' + r.name, kind: 'recipe', recipe: id, job: r.job, lv: r.lv, sell: 10 * r.lv, color: JOBS[r.job].color,
    price: r.shop ? JOB_TUNING.recipePrice * r.lv * r.lv : 0,
    desc: 'Ensina ' + JOBS[r.job].name + ' (nível ' + r.lv + ') a fazer ' + r.name + ' na bancada da Oficina das Profissões. Use na bolsa para aprender.',
  };
  // receita de missão (quest = id da missão): vem da missão, não se vende, não se troca e não cai de monstros
  if (r.quest) Object.assign(JOB_ITEMS['rc_' + id], { sell: 0, bound: true, desc: JOB_ITEMS['rc_' + id].desc + ' Receita de missão: não se vende nem se troca.' });
  // receita de evento (v0.31): vem só do evento (não cai de monstros, não está na Oficina) e fica presa à conta
  if (r.event) Object.assign(JOB_ITEMS['rc_' + id], { sell: 0, bound: true, desc: JOB_ITEMS['rc_' + id].desc + ' Prêmio do Festival da Pesca, sem nível mínimo: não se vende nem se troca.' });
}
// descrição dos itens fabricados (com os números)
for (const [id, d] of Object.entries(JOB_ITEMS)) {
  if (d.desc) continue;
  const lvTxt = JOBS[d.job].name + ' nível ' + d.lv + '. ';
  if (d.kind === 'consumable') d.desc = lvTxt + foodText(d.use).replace(/^./, (c) => c.toUpperCase()) + '.';
  else if (d.kind === 'jewel') d.desc = lvTxt + (d.slot === 'anel' ? 'Anel' : 'Colar') + ': ' + fxText(d.fx) + '.';
  else if (d.kind === 'saddle') d.desc = lvTxt + 'Montaria: ' + fxText(Object.assign({}, d.fx, { swim: d.mount.swim, fly: d.mount.fly, boat: d.mount.boat })) + '.';
  else if (d.kind === 'skin') d.desc = lvTxt + 'Skin do personagem' + (fxText(d.fx) ? ': ' + fxText(d.fx) : ' (só aparência)') + '.';
  void id;
}
// a Oficina das Profissões vende as ferramentas de nível 1 e as receitas marcadas (as outras caem de
// monstros e chefes, vêm de missões e eventos, ou do Mercado de Jogadores)
const JOB_SHOP_IDS = GATHER_JOB_IDS.map((j) => toolId(j, 1)).concat(JOB_RECIPE_IDS.filter((id) => JOB_RECIPES[id].shop).map((id) => 'rc_' + id));
// itens das profissões entram na lista de itens do jogo
for (const [id, d] of Object.entries(JOB_ITEMS)) {
  if (ITEMS[id]) throw new Error('item repetido: ' + id);
  ITEMS[id] = d;
  ITEM_IDS.push(id);
}
// as ferramentas de cada profissão (bestTool/toolFor): do nível mais alto para o mais baixo, a melhor primeiro
for (const job of GATHER_JOB_IDS) {
  TOOLS_OF[job] = Object.entries(JOB_ITEMS).filter(([, d]) => d.kind === 'tool' && d.job === job)
    .map(([id, d]) => ({ id, lv: d.lv, rank: d.rank || 0 })).sort((a, b) => b.lv - a.lv || b.rank - a.rank);
}

// ---------------- equipamento do treinador ----------------
// p.gear = { colar, anel1, anel2, sela, skin, mounted }: o item equipado sai da bolsa (volta ao tirar)
const GEAR_SLOTS = ['colar', 'anel1', 'anel2', 'sela', 'skin'];
const GEAR_KIND = { colar: 'jewel', anel1: 'jewel', anel2: 'jewel', sela: 'saddle', skin: 'skin' };
function gearOf(p) {
  const g = (p && p.gear) || {};
  const out = { mounted: !!g.mounted };
  for (const s of GEAR_SLOTS) {
    const id = typeof g[s] === 'string' && Object.prototype.hasOwnProperty.call(ITEMS, g[s]) ? g[s] : null;
    const d = id ? ITEMS[id] : null;
    out[s] = d && d.kind === GEAR_KIND[s] && (d.kind !== 'jewel' || d.slot === (s === 'colar' ? 'colar' : 'anel')) ? id : null;
  }
  if (!out.sela) out.mounted = false;
  return out;
}
// como a montaria atravessa a água funda (v0.29): 'boat' (navega), 'swim' (nada), 'fly' (voa por cima) ou
// null (não entra na água)
const mountWater = (m) => (!m ? null : m.boat ? 'boat' : m.swim ? 'swim' : m.fly ? 'fly' : null);
// efeitos somados (com teto); swim: a montaria nada (ou navega: o barco); fly: voa; water: anda na água funda
function trainerFx(p) {
  const g = gearOf(p), out = {};
  const add = (fx) => { for (const k of TRAINER_FX_IDS) if (fx && fx[k]) out[k] = (out[k] || 0) + fx[k]; };
  for (const s of ['colar', 'anel1', 'anel2', 'skin']) if (g[s]) add(ITEMS[g[s]].fx);
  if (g.sela && g.mounted) add(ITEMS[g.sela].fx);
  for (const k of Object.keys(out)) out[k] = Math.round(Math.min(out[k], TRAINER_FX[k].max) * 10000) / 10000;
  const mt = g.sela && g.mounted ? ITEMS[g.sela].mount : null;
  out.swim = !!(mt && mt.swim);
  out.fly = !!(mt && mt.fly);
  out.boat = !!(mt && mt.boat);
  out.water = !!mountWater(mt);
  return out;
}
// montaria em uso (aparência para o mapa) ou null
function mountOf(p) {
  const g = gearOf(p);
  return g.sela && g.mounted ? ITEMS[g.sela].mount : null;
}
