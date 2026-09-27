'use strict';
// =============================================================
// Elementos, status e reações elementais.
// Fonte: "Beast Arena.txt" — 4 elementos e 6 interações.
// Elemento NÃO dá vantagem de dano entre tipos; ele só habilita
// os efeitos especiais (status/reações) das habilidades elementais.
// =============================================================

const ELEMENTS = {
  water:    { id: 'water',    name: 'Água',         color: '#4aa8ff', light: '#a9dcff', dark: '#1f4f96', hue: 208, status: 'wet' },
  electric: { id: 'electric', name: 'Eletricidade', color: '#ffd43b', light: '#fff3a6', dark: '#a37a00', hue: 50,  status: 'charged' },
  fire:     { id: 'fire',     name: 'Fogo',         color: '#ff6b35', light: '#ffc27a', dark: '#9c2a0c', hue: 18,  status: null },
  earth:    { id: 'earth',    name: 'Terra',        color: '#b5835a', light: '#e0bf8f', dark: '#5e3d1f', hue: 30,  status: 'earthed' },
};
const ELEMENT_IDS = ['water', 'electric', 'fire', 'earth'];

// Status. kind: 'mark' = marca elemental (habilita reações),
// 'debuff' = negativo (removível por limpeza), 'cc' = controle,
// 'buff' = positivo.
const STATUS_DEFS = {
  wet:        { name: 'Molhado',        kind: 'mark',   color: '#4aa8ff', icon: 'drop',   desc: 'Marca de Água. Reage com Eletricidade e Fogo.' },
  charged:    { name: 'Eletrizado',     kind: 'mark',   color: '#ffd43b', icon: 'bolt',   desc: 'Marca de Eletricidade. Reage com Fogo.' },
  earthed:    { name: 'Enlameado',      kind: 'mark',   color: '#b5835a', icon: 'rock',   desc: 'Marca de Terra. Reage com Fogo, Água e Eletricidade.' },
  tired:      { name: 'Cansado',        kind: 'debuff', color: '#9aa7b8', icon: 'tired',  desc: '-30% vel. de movimento, de ataque e recarga de energia.' },
  petrified:  { name: 'Petrificado',    kind: 'cc',     color: '#a8a29a', icon: 'stone',  desc: 'Não pode se mover nem agir.' },
  silenced:   { name: 'Silenciado',     kind: 'debuff', color: '#c08bff', icon: 'mute',   desc: 'Não pode usar habilidades especiais.' },
  armorBreak: { name: 'Defesa Reduzida',kind: 'debuff', color: '#ff9f43', icon: 'crack',  desc: 'Defesa e Defesa Elemental reduzidas pela metade.' },
  burning:    { name: 'Queimando',      kind: 'debuff', color: '#ff6b35', icon: 'flame',  desc: 'Recebe dano de fogo ao longo do tempo.' },
  bleeding:   { name: 'Sangrando',      kind: 'debuff', color: '#e0445a', icon: 'blood',  desc: 'Recebe dano físico ao longo do tempo.' },
  stunned:    { name: 'Atordoado',      kind: 'cc',     color: '#fff07a', icon: 'stars',  desc: 'Não pode se mover nem agir.' },
  slowed:     { name: 'Lento',          kind: 'debuff', color: '#7fb3d5', icon: 'slow',   desc: '-35% vel. de movimento.' },
  weakened:   { name: 'Enfraquecido',   kind: 'debuff', color: '#b38bd9', icon: 'down',   desc: '-20% de dano causado.' },
  hasted:     { name: 'Acelerado',      kind: 'buff',   color: '#7dffb0', icon: 'up',     desc: '+25% vel. de ataque e +20% vel. de movimento.' },
  fortified:  { name: 'Enraizado',      kind: 'buff',   color: '#c9a86b', icon: 'shield', desc: '-35% de dano recebido e imune a empurrões.' },
  enraged:    { name: 'Enfurecido',     kind: 'buff',   color: '#ff3b3b', icon: 'rage',   desc: '+35% de dano, +25% vel. de ataque e +20% vel. de movimento.' },
  stealth:    { name: 'Oculto',         kind: 'buff',   color: '#8a8aa8', icon: 'eye',    desc: 'Não pode ser alvo. Próximo ataque é crítico.' },
  regen:      { name: 'Regenerando',    kind: 'buff',   color: '#6dff8b', icon: 'plus',   desc: 'Recupera vida ao longo do tempo.' },
  trailing:   { name: 'Rastro',         kind: 'buff',   color: '#ffffff', icon: 'up',     desc: 'Deixa um rastro elemental e se move mais rápido.' },
};

const NEGATIVE_STATUS = Object.keys(STATUS_DEFS).filter((k) => ['mark', 'debuff', 'cc'].includes(STATUS_DEFS[k].kind));

// Reações: `trigger` = elemento do golpe; `on` = marca que o alvo possui.
// Todas as reações aplicáveis disparam e consomem a marca correspondente.
const REACTIONS = [
  { id: 'electrocute', name: 'Eletrocutar', trigger: 'electric', on: 'wet',
    desc: 'Eletricidade em alvo Molhado: o ataque elétrico causa o dobro de dano.' },
  { id: 'steam', name: 'Vapor Exaustivo', trigger: 'fire', on: 'wet',
    desc: 'Fogo em alvo Molhado: o alvo fica Cansado (-30% movimento, ataque e energia).' },
  { id: 'magma', name: 'Magma', trigger: 'fire', on: 'earthed',
    desc: 'Fogo em alvo com Terra: o dano dobra, mas é aplicado ao longo de 4 segundos.' },
  { id: 'petrify', name: 'Petrificar', trigger: 'water', on: 'earthed',
    desc: 'Água em alvo com Terra: o alvo é Petrificado por um tempo.' },
  { id: 'overload', name: 'Sobrecarga', trigger: 'fire', on: 'charged',
    desc: 'Fogo em alvo Eletrizado: o alvo fica Silenciado (sem habilidades especiais).' },
  { id: 'fracture', name: 'Fratura', trigger: 'electric', on: 'earthed',
    desc: 'Eletricidade em alvo com Terra: defesas do alvo reduzidas.' },
];

// Parâmetros de balanceamento das reações e marcas
const ELEMENT_TUNING = {
  markDuration: 5,        // s que uma marca elemental dura
  tiredDuration: 4,
  tiredMult: 0.7,         // -30%
  petrifyDuration: 2,
  silenceDuration: 3,
  armorBreakDuration: 5,
  magmaDuration: 4,       // "dobro de dano ao longo de 4 segundos"
  electrocuteMult: 2,
};

function reactionsFor(element, targetStatuses) {
  if (!element) return [];
  return REACTIONS.filter((r) => r.trigger === element && targetStatuses.some((s) => s.id === r.on));
}
