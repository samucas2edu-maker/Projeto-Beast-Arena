'use strict';
// =============================================================
// Traços de personalidade (definem a IA em batalha) e traços de
// vínculo (desenvolvidos lutando juntos muitas vezes).
// Os 4 primeiros vêm do documento; os demais seguem o "e por aí vai".
// =============================================================

// Parâmetros de IA (valores somados a AI_BASE; o traço secundário conta 50%):
//  approach   : vontade de ir para cima do alvo (0..1+)
//  keepDist   : distância extra que tenta manter do alvo (px)
//  hold       : chance de segurar energia em vez de usar ataque básico
//  dodge      : chance de reagir a ataques lentos/telegrafados esquivando
//  evade      : chance fixa de evitar ataques básicos corpo a corpo
//  prop       : tendência a usar objetos do cenário
//  heal       : peso de habilidades de cura/suporte
//  flee       : fração de vida em que passa a fugir
//  protect    : tendência a proteger o aliado mais fraco
//  strat      : tendência a explorar reações elementais
//  focusLow   : tendência a focar o inimigo com menos vida
//  defensive  : peso de habilidades defensivas
const AI_BASE = { approach: 0.7, keepDist: 20, hold: 0.3, dodge: 0.3, evade: 0.02, prop: 0.05, heal: 1.0, flee: 0.1, protect: 0.2, strat: 0.3, focusLow: 0.3, defensive: 1.0 };

const TRAITS = {
  aggressive: {
    name: 'Agressivo', color: '#ff5d5d',
    desc: 'Tende a atacar mais e ser linha de frente. Gasta energia em ataques básicos sem pensar duas vezes.',
    ai: { approach: 0.5, keepDist: -20, hold: -0.3, dodge: -0.15, evade: -0.02, prop: -0.02, heal: -0.4, flee: -0.1, focusLow: 0.2, defensive: -0.5 },
  },
  defensive: {
    name: 'Defensivo', color: '#5fa8ff',
    desc: 'Tende a se esquivar mais de ataques e batalhar de forma reativa, contra-atacando quem o ameaça.',
    ai: { approach: -0.25, keepDist: 35, hold: 0.1, dodge: 0.55, evade: 0.12, heal: 0.2, flee: 0.1, protect: 0.1, defensive: 1.2 },
  },
  agitated: {
    name: 'Agitado', color: '#ffb84d',
    desc: 'Tende a utilizar mais os objetos do cenário para se beneficiar na batalha (arremessa pedras, come frutas, quebra cristais).',
    ai: { approach: 0.1, keepDist: 0, hold: -0.1, dodge: 0.05, prop: 0.45, heal: -0.1, strat: 0.0 },
  },
  caretaker: {
    name: 'Cuidador', color: '#6dff8b',
    desc: 'Tende a curar os aliados ou a si mesmo em vez de atacar. Fica perto de quem precisa.',
    ai: { approach: -0.3, keepDist: 50, hold: 0.3, dodge: 0.2, heal: 2.2, flee: 0.1, protect: 0.4 },
  },
  cowardly: {
    name: 'Covarde', color: '#c9c9c9',
    desc: 'Mantém distância dos inimigos e foge quando está muito ferido.',
    ai: { approach: -0.45, keepDist: 80, hold: -0.05, dodge: 0.4, evade: 0.06, heal: 0.3, flee: 0.3, protect: -0.2, focusLow: 0.3 },
  },
  strategist: {
    name: 'Estrategista', color: '#c08bff',
    desc: 'Guarda energia para habilidades especiais, foca alvos enfraquecidos e procura causar reações elementais.',
    ai: { approach: -0.1, keepDist: 40, hold: 0.45, dodge: 0.2, heal: 0.1, flee: 0.05, strat: 0.9, focusLow: 0.5 },
  },
  protector: {
    name: 'Protetor', color: '#ffd43b',
    desc: 'Fica perto do aliado mais fraco e ataca quem o ameaça.',
    ai: { approach: 0.0, keepDist: 0, hold: 0.0, dodge: 0.1, evade: 0.04, heal: 0.3, flee: -0.1, protect: 0.9, defensive: 0.3 },
  },
};
const TRAIT_IDS = Object.keys(TRAITS);

// Traços de vínculo (entre dois monstros da mesma equipe)
const BOND_TRAITS = {
  companions: {
    name: 'Companheiros', color: '#5fd4c4',
    desc: 'Têm 5x mais costume de usar habilidades em conjunto em momentos-chave (Ataque Conjunto).',
  },
  lovers: {
    name: 'Apaixonados', color: '#ff7eb6',
    desc: 'Sempre que um deles é nocauteado, o outro se enfurece.',
  },
};

const BOND_TUNING = {
  battlesToBond: 6,        // batalhas juntos antes de poder desenvolver um vínculo
  bondChancePerBattle: 0.35,
  jointBaseChance: 0.06,   // chance de ataque conjunto em momento-chave (equipe comum)
  jointCompanionMult: 5,   // "5x mais costume" -> Companheiros: 30%
  jointMinEnergy: 0.25,    // o parceiro precisa ter ao menos 25% do custo (gasta o que tiver)
  jointDamageBonus: 0.25,
};

function traitAi(traits) {
  const ai = Object.assign({}, AI_BASE);
  traits.forEach((tid, i) => {
    const t = TRAITS[tid];
    if (!t) return;
    const w = i === 0 ? 1 : 0.5;
    for (const k in t.ai) ai[k] = (ai[k] || 0) + t.ai[k] * w;
  });
  ai.hold = clamp(ai.hold, 0, 0.95);
  ai.dodge = clamp(ai.dodge, 0, 0.95);
  ai.evade = clamp(ai.evade, 0, 0.3);
  ai.prop = clamp(ai.prop, 0, 0.8);
  ai.flee = clamp(ai.flee, 0, 0.5);
  ai.approach = clamp(ai.approach, 0.05, 1.5);
  ai.heal = Math.max(0.1, ai.heal);
  ai.defensive = Math.max(0.1, ai.defensive);
  return ai;
}
