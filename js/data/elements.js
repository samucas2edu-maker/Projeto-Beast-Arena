'use strict';
// =============================================================
// Elementos, status e reações elementais.
// Fonte: "Beast Arena.txt" — 4 elementos e as 6 interações do
// documento, mais 3 (assim todo elemento dispara alguma reação).
// Elemento NÃO dá vantagem de dano entre tipos; ele habilita os
// efeitos especiais (marcas e reações) das habilidades elementais,
// a Ressonância (aliados do mesmo elemento) e os Ataques Combinados
// (dois aliados de elementos diferentes atacando juntos).
// =============================================================

const ELEMENTS = {
  water:    { id: 'water',    name: 'Água',         color: '#4aa8ff', light: '#a9dcff', dark: '#1f4f96', hue: 208, status: 'wet' },
  electric: { id: 'electric', name: 'Eletricidade', color: '#ffd43b', light: '#fff3a6', dark: '#a37a00', hue: 50,  status: 'charged' },
  fire:     { id: 'fire',     name: 'Fogo',         color: '#ff6b35', light: '#ffc27a', dark: '#9c2a0c', hue: 18,  status: null },
  earth:    { id: 'earth',    name: 'Terra',        color: '#b5835a', light: '#e0bf8f', dark: '#5e3d1f', hue: 30,  status: 'earthed' },
};
const ELEMENT_IDS = ['water', 'electric', 'fire', 'earth'];

// Força dos efeitos (v0.17: buffs e debuffs mais fortes). O motor (js/battle.js) e os textos usam
// estes números: mudou aqui, muda a luta e a descrição.
//  atk/move = multiplicador da vel. de ataque/movimento · dmg = do dano causado · taken = do dano recebido
//  def = multiplicador das defesas · steal = roubo de vida · dodge = esquiva · miss = chance de errar
//  heal = multiplicador da cura recebida
const STATUS_TUNING = {
  hasted:     { atk: 1.35, move: 1.25 },
  enraged:    { dmg: 1.4, atk: 1.3, move: 1.2 },
  fortified:  { taken: 0.5 },
  taunting:   { taken: 0.7 },
  vampiric:   { steal: 0.35 },
  evasive:    { dodge: 0.5 },
  weakened:   { dmg: 0.7 },
  marked:     { taken: 1.35 },
  armorBreak: { def: 0.2, taken: 1.12 },
  slowed:     { move: 0.55 },
  blinded:    { miss: 0.5 },
  grievous:   { heal: 0.4 },
  exposed:    { taken: 1.15 },
  tired:      { mult: 0.65 },
  energized:  { regen: 1.6 },
  // danos ao longo do tempo (v0.18)
  poisoned:   { pct: 0.005, cap: 0.05, bossCap: 0.025, max: 10, dur: 4 },   // Veneno: % da vida ATUAL por dose por segundo, até o teto
  toxin:      { dps: 0.35, max: 10, dur: 4.5 },   // Toxina: dano FIXO por dose por segundo (no nível 1; cresce com o nível de quem aplica)
  withering:  { start: 0.01, end: 0.05 },   // Definhando: % da vida por segundo, subindo do começo ao fim
};
const stUp = (v) => '+' + Math.round((v - 1) * 100) + '%';
const stDown = (v) => '-' + Math.round((1 - v) * 100) + '%';

// Status. kind: 'mark' = marca elemental (habilita reações),
// 'debuff' = negativo (removível por limpeza), 'cc' = controle,
// 'buff' = positivo.
// dr: grupo de retornos decrescentes (efeito repetido vale menos; ver DR_TUNING)
const STATUS_DEFS = {
  wet:        { name: 'Molhado',        kind: 'mark',   color: '#4aa8ff', icon: 'drop',   desc: 'Marca de Água. Reage com Eletricidade, Fogo e Terra.' },
  charged:    { name: 'Eletrizado',     kind: 'mark',   color: '#ffd43b', icon: 'bolt',   desc: 'Marca de Eletricidade. Reage com Fogo, Água e Terra.' },
  earthed:    { name: 'Enlameado',      kind: 'mark',   color: '#b5835a', icon: 'rock',   desc: 'Marca de Terra. Reage com Fogo, Água e Eletricidade.' },
  tired:      { name: 'Cansado',        kind: 'debuff', color: '#9aa7b8', icon: 'tired',  dr: 'slow', desc: stDown(STATUS_TUNING.tired.mult) + ' vel. de movimento, de ataque e recarga de energia.' },
  petrified:  { name: 'Petrificado',    kind: 'cc',     color: '#a8a29a', icon: 'stone',  dr: 'hard', desc: 'Não pode se mover nem agir. O próximo golpe estilhaça a pedra (+50%).' },
  silenced:   { name: 'Silenciado',     kind: 'debuff', color: '#c08bff', icon: 'mute',   dr: 'silence', desc: 'Não pode usar habilidades especiais.' },
  armorBreak: { name: 'Defesa Reduzida',kind: 'debuff', color: '#ff9f43', icon: 'crack',  desc: 'Defesa e Defesa Elemental ' + stDown(STATUS_TUNING.armorBreak.def) + ' e ' + stUp(STATUS_TUNING.armorBreak.taken) + ' de dano recebido.' },
  burning:    { name: 'Queimando',      kind: 'debuff', color: '#ff6b35', icon: 'flame',  desc: 'Recebe dano de fogo ao longo do tempo.' },
  bleeding:   { name: 'Sangrando',      kind: 'debuff', color: '#e0445a', icon: 'blood',  desc: 'Recebe dano físico ao longo do tempo.' },
  stunned:    { name: 'Atordoado',      kind: 'cc',     color: '#fff07a', icon: 'stars',  dr: 'hard', desc: 'Não pode se mover nem agir.' },
  slowed:     { name: 'Lento',          kind: 'debuff', color: '#7fb3d5', icon: 'slow',   dr: 'slow', desc: stDown(STATUS_TUNING.slowed.move) + ' vel. de movimento.' },
  weakened:   { name: 'Enfraquecido',   kind: 'debuff', color: '#b38bd9', icon: 'down',   desc: stDown(STATUS_TUNING.weakened.dmg) + ' de dano causado.' },
  poisoned:   { name: 'Envenenado',     kind: 'debuff', color: '#8fd14f', icon: 'poison', desc: 'Perde ' + fmtNum(STATUS_TUNING.poisoned.pct * 100, 1) + '% da vida ATUAL por segundo por dose; acumula até ' + STATUS_TUNING.poisoned.max + ' doses (no máximo ' + Math.round(STATUS_TUNING.poisoned.cap * 100) + '% por segundo; em chefes, ' + fmtNum(STATUS_TUNING.poisoned.bossCap * 100, 1) + '%).' },
  toxin:      { name: 'Toxina',         kind: 'debuff', color: '#3fd6c0', icon: 'poison', desc: 'Perde vida com o tempo: dano fixo por dose (não depende de Força nem de Elemento). Cada dose nova renova todas, até ' + STATUS_TUNING.toxin.max + '; se o tempo acabar, perde todas.' },
  withering:  { name: 'Definhando',     kind: 'debuff', color: '#a98ae0', icon: 'skull',  desc: 'Perde vida cada vez mais depressa: de ' + Math.round(STATUS_TUNING.withering.start * 100) + '% a ' + Math.round(STATUS_TUNING.withering.end * 100) + '% da vida por segundo, do começo ao fim do efeito.' },
  blinded:    { name: 'Cego',           kind: 'debuff', color: '#f0e6a8', icon: 'blind',  dr: 'blind', desc: Math.round(STATUS_TUNING.blinded.miss * 100) + '% de chance de errar ataques básicos e golpes corpo a corpo.' },
  feared:     { name: 'Apavorado',      kind: 'cc',     color: '#9a6cff', icon: 'fear',   dr: 'hard', desc: 'Foge de quem o assustou, sem conseguir agir.' },
  rooted:     { name: 'Preso',          kind: 'debuff', color: '#8a6a3a', icon: 'root',   dr: 'root', desc: 'Não pode se mover (mas ataca quem estiver ao alcance).' },
  marked:     { name: 'Marcado',        kind: 'debuff', color: '#ff4d6d', icon: 'target', desc: 'Recebe ' + stUp(STATUS_TUNING.marked.taken) + ' de dano de todos.' },
  taunted:    { name: 'Provocado',      kind: 'debuff', color: '#ff7a3d', icon: 'taunt',  dr: 'taunt', desc: 'Só consegue atacar quem o provocou.' },
  exposed:    { name: 'Exposto',        kind: 'debuff', color: '#ffb0c8', icon: 'expose', desc: 'Recebe ' + stUp(STATUS_TUNING.exposed.taken) + ' de dano (efeito de um Controlador).' },
  hasted:     { name: 'Acelerado',      kind: 'buff',   color: '#7dffb0', icon: 'up',     desc: stUp(STATUS_TUNING.hasted.atk) + ' vel. de ataque e ' + stUp(STATUS_TUNING.hasted.move) + ' vel. de movimento.' },
  energized:  { name: 'Energizado',     kind: 'buff',   color: '#7de8ff', icon: 'bolt',   desc: stUp(STATUS_TUNING.energized.regen) + ' de energia por segundo.' },
  fortified:  { name: 'Enraizado',      kind: 'buff',   color: '#c9a86b', icon: 'shield', desc: stDown(STATUS_TUNING.fortified.taken) + ' de dano recebido e imune a empurrões.' },
  enraged:    { name: 'Enfurecido',     kind: 'buff',   color: '#ff3b3b', icon: 'rage',   desc: stUp(STATUS_TUNING.enraged.dmg) + ' de dano, ' + stUp(STATUS_TUNING.enraged.atk) + ' vel. de ataque e ' + stUp(STATUS_TUNING.enraged.move) + ' vel. de movimento.' },
  stealth:    { name: 'Oculto',         kind: 'buff',   color: '#8a8aa8', icon: 'eye',    desc: 'Não pode ser alvo. Próximo ataque é crítico.' },
  regen:      { name: 'Regenerando',    kind: 'buff',   color: '#6dff8b', icon: 'plus',   desc: 'Recupera vida ao longo do tempo.' },
  trailing:   { name: 'Rastro',         kind: 'buff',   color: '#ffffff', icon: 'up',     desc: 'Deixa um rastro elemental e se move mais rápido.' },
  guarded:    { name: 'Protegido',      kind: 'buff',   color: '#ffd43b', icon: 'guard',  desc: 'Parte do dano recebido vai para quem o protege.' },
  taunting:   { name: 'Provocando',     kind: 'buff',   color: '#ff7a3d', icon: 'taunt',  desc: stDown(STATUS_TUNING.taunting.taken) + ' de dano recebido enquanto provoca.' },
  evasive:    { name: 'Reflexos',       kind: 'buff',   color: '#9fe0ff', icon: 'wing',   desc: '+' + Math.round(STATUS_TUNING.evasive.dodge * 100) + '% de esquiva; esquiva sempre os ataques anunciados.' },
  countering: { name: 'Contra-golpe',   kind: 'buff',   color: '#ffe066', icon: 'swords', desc: 'Esquiva golpes corpo a corpo e revida na hora.' },
  reflecting: { name: 'Espelho',        kind: 'buff',   color: '#c9f0ff', icon: 'mirror', desc: 'Devolve os projéteis a quem os lançou.' },
  phased:     { name: 'Intangível',     kind: 'buff',   color: '#b8b8e8', icon: 'eye',    desc: 'Não pode ser alvo por um instante.' },
  avenging:   { name: 'Vingança',       kind: 'buff',   color: '#b3001b', icon: 'rage',   desc: '+35% de dano e +20% de velocidade depois de ver um aliado cair.' },
  grievous:   { name: 'Ferida Profunda',kind: 'debuff', color: '#c2334d', icon: 'wound',  desc: 'Recebe ' + Math.round((1 - STATUS_TUNING.grievous.heal) * 100) + '% menos cura (e regenera menos).' },
  confused:   { name: 'Confuso',        kind: 'cc',     color: '#ff9ad5', icon: 'confuse', dr: 'hard', desc: 'Anda sem rumo e golpeia quem estiver mais perto, aliado ou inimigo (sem especiais).' },
  plague:     { name: 'Praga',          kind: 'debuff', color: '#9bd14f', icon: 'skull',  desc: 'Perde vida com o tempo; quando acaba (ou o alvo cai), passa para o aliado dele mais perto.' },
  vampiric:   { name: 'Pacto de Sangue',kind: 'buff',   color: '#d0304a', icon: 'fang',   desc: 'Recupera ' + Math.round(STATUS_TUNING.vampiric.steal * 100) + '% do dano que causa.' },
  cocooned:   { name: 'Casulo',         kind: 'buff',   color: '#efe2bf', icon: 'cocoon', desc: 'Dentro de um casulo: não recebe dano nem age; ao sair, recupera vida.' },
  // (v0.32) o ar da arena da Quimera Ômega
  toxic:      { name: 'Intoxicado',     kind: 'debuff', color: '#9cf06a', icon: 'poison', desc: 'O ar da arena envenena: perde vida por segundo por dose, as doses não param de acumular e só acabam purificando (Chuva Curativa, Canção Serena).' },
};

const NEGATIVE_STATUS = Object.keys(STATUS_DEFS).filter((k) => ['mark', 'debuff', 'cc'].includes(STATUS_DEFS[k].kind));

// Retornos decrescentes ("efeitos negativos repetidos valem menos"):
//  - controle forte (atordoar, petrificar, apavorar): depois que acaba, o alvo fica imune a outro
//    controle forte por alguns segundos (chefes e Alfas por mais tempo); enquanto dura, não se renova;
//  - os outros grupos (lentidão, silêncio, prender, cegar, provocar): repetidos em até "window" s
//    do anterior valem metade, depois um quarto, depois nada (até a janela passar).
const DR_TUNING = { hardImmune: 3, alphaImmune: 4.5, bossImmune: 6, window: 4, steps: [1, 0.5, 0.25, 0] };

// Reações: `trigger` = elemento do golpe; `on` = marca que o alvo possui.
// Todas as reações aplicáveis disparam e consomem a marca correspondente.
const REACTIONS = [
  { id: 'electrocute', name: 'Eletrocutar', trigger: 'electric', on: 'wet',
    desc: 'Eletricidade em alvo Molhado: o golpe causa o dobro de dano e a descarga salta para os outros inimigos Molhados por perto.' },
  { id: 'steam', name: 'Vapor Exaustivo', trigger: 'fire', on: 'wet',
    desc: 'Fogo em alvo Molhado: o alvo fica Cansado (-30% movimento, ataque e energia) e Cego pelo vapor.' },
  { id: 'magma', name: 'Magma', trigger: 'fire', on: 'earthed',
    desc: 'Fogo em alvo com Terra: o dano dobra, mas é aplicado ao longo de 4 segundos, e fica uma poça de lava no chão.' },
  { id: 'petrify', name: 'Petrificar', trigger: 'water', on: 'earthed',
    desc: 'Água em alvo com Terra: o alvo é Petrificado; o próximo golpe nele estilhaça a pedra (+50% de dano).' },
  { id: 'overload', name: 'Sobrecarga', trigger: 'fire', on: 'charged',
    desc: 'Fogo em alvo Eletrizado: o alvo fica Silenciado e perde energia; a explosão fere quem está perto dele.' },
  { id: 'fracture', name: 'Fratura', trigger: 'electric', on: 'earthed',
    desc: 'Eletricidade em alvo com Terra: defesas do alvo reduzidas pela metade.' },
  { id: 'shortCircuit', name: 'Curto-Circuito', trigger: 'water', on: 'charged',
    desc: 'Água em alvo Eletrizado: a água conduz a carga, o alvo leva um choque e fica Atordoado.' },
  { id: 'quagmire', name: 'Atoleiro', trigger: 'earth', on: 'wet',
    desc: 'Terra em alvo Molhado: vira lama; o alvo fica Preso (sem se mover) e depois Lento.' },
  { id: 'grounding', name: 'Aterramento', trigger: 'earth', on: 'charged',
    desc: 'Terra em alvo Eletrizado: a carga escoa para quem atacou (+energia) e o alvo perde energia.' },
];

// Parâmetros de balanceamento das reações e marcas
const ELEMENT_TUNING = {
  markDuration: 5,        // s que uma marca elemental dura
  tiredDuration: 4,
  tiredMult: STATUS_TUNING.tired.mult,
  petrifyDuration: 2,
  petrifyShatter: 0.5,    // próximo golpe no petrificado: +50%
  silenceDuration: 3,
  armorBreakDuration: 5,
  magmaDuration: 4,       // "dobro de dano ao longo de 4 segundos"
  magmaPool: 3,           // s da poça de lava
  electrocuteMult: 2,
  electrocuteChain: 0.6,  // fração do dano que salta para outros Molhados
  chainRadius: 80,
  steamBlind: 2,
  overloadDrain: 25,      // energia perdida
  overloadBlast: 0.5,     // fração do dano na explosão ao redor
  overloadRadius: 40,
  shortCircuitStun: 0.9,
  quagmireRoot: 1.6,
  quagmireSlow: 3,
  groundingEnergy: 25,
};

// Ressonância: 2 ou mais monstros do mesmo elemento na equipe dão um bônus à equipe inteira
// (3 do mesmo elemento: bônus x1,75). É a alternativa a misturar elementos para ter reações.
const RESONANCE = {
  water:    { name: 'Maré',        desc: '+15% de cura recebida e +8% de vida', heal: 0.15, hp: 0.08 },
  electric: { name: 'Estática',    desc: '+12% de velocidade de ataque e +8% de energia por segundo', atkSpd: 0.12, regen: 0.08 },
  fire:     { name: 'Chama Viva',  desc: '+12% de dano', dmg: 0.12 },
  earth:    { name: 'Rocha Firme', desc: '-12% de dano recebido', dmgTaken: -0.12 },
};
const RESONANCE_TRIO = 1.75;

// Ataques Combinados: dois aliados de elementos diferentes num Ataque Conjunto criam um efeito
// a mais no alvo (chave: os dois elementos em ordem alfabética).
const COMBOS = {
  'electric+water': { name: 'Tempestade Elétrica', colors: ['#4aa8ff', '#ffd43b'], desc: 'Choque em área que atordoa os inimigos por um instante.' },
  'fire+water':     { name: 'Névoa Escaldante',    colors: ['#4aa8ff', '#ff6b35'], desc: 'Nuvem de vapor: inimigos dentro ficam Cansados e Cegos.' },
  'earth+water':    { name: 'Areia Movediça',      colors: ['#4aa8ff', '#b5835a'], desc: 'Lamaçal que prende os inimigos dentro dele.' },
  'electric+fire':  { name: 'Plasma',              colors: ['#ffd43b', '#ff6b35'], desc: 'Explosão de plasma: muito dano e silêncio no alvo.' },
  'earth+electric': { name: 'Magnetismo',          colors: ['#b5835a', '#ffd43b'], desc: 'Puxa os inimigos próximos para o alvo e reduz as defesas deles.' },
  'earth+fire':     { name: 'Erupção',             colors: ['#b5835a', '#ff6b35'], desc: 'Erupção de fogo em área que deixa os inimigos Queimando.' },
};
function comboKey(a, b) { return a < b ? a + '+' + b : b + '+' + a; }

function reactionsFor(element, targetStatuses) {
  if (!element) return [];
  return REACTIONS.filter((r) => r.trigger === element && targetStatuses.some((s) => s.id === r.on));
}
