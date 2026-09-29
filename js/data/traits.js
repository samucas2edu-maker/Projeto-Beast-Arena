'use strict';
// =============================================================
// Traços de personalidade e traços de vínculo.
// Cada traço tem:
//  - efeitos reais na luta (fx), lidos pelo motor (battle.js);
//  - um jeito de lutar (ai), somado a AI_BASE;
//  - funções com que combina (roles): no traço PRINCIPAL de um monstro
//    dessa função, os efeitos valem 50% a mais (Afinidade).
// O segundo traço vale metade (efeitos e jeito de lutar).
// Os traços de vínculo surgem de lutar junto muitas vezes.
// =============================================================

// Parâmetros de IA (valores somados a AI_BASE; o traço secundário conta 50%):
//  approach   : vontade de ir para cima do alvo (0..1+)
//  keepDist   : distância extra que tenta manter do alvo (px)
//  hold       : chance de segurar energia em vez de usar ataque básico
//  dodge      : chance de reagir a ataques anunciados esquivando (só traços evasivos)
//  evade      : esquiva contra ataques básicos (só traços evasivos)
//  prop       : tendência a usar objetos do cenário
//  heal       : peso de habilidades de cura/suporte
//  flee       : fração de vida em que passa a fugir
//  protect    : tendência a proteger o aliado mais fraco
//  strat      : tendência a explorar reações elementais
//  focusLow   : tendência a focar o inimigo com menos vida
//  defensive  : peso de habilidades defensivas
// dodge e evade começam em 0: esquivar não é de todo monstro (só traços evasivos, passivas ágeis
// e habilidades evasivas; a velocidade ainda pesa — ver battle.js, agilityOf)
const AI_BASE = { approach: 0.7, keepDist: 20, hold: 0.3, dodge: 0, evade: 0, prop: 0.05, heal: 1.0, flee: 0.1, protect: 0.2, strat: 0.3, focusLow: 0.3, defensive: 1.0 };

// Efeitos (fx) que o motor entende (valores do traço principal; o segundo vale metade):
//  dmg / dmgTaken : dano causado / recebido (+0.1 = +10%)
//  counter        : chance de revidar um golpe corpo a corpo
//  move / atkSpd / hp / def / evade : velocidade de movimento / de ataque / vida / defesa / esquiva
//  propBonus      : objetos do cenário rendem mais
//  heal           : cura e escudos que faz
//  careEnergy     : energia ganha quando um aliado fica com menos de 30% de vida (a cada 8 s)
//  lowHpMove      : velocidade extra com menos de metade da vida
//  reaction       : reações elementais que causa ficam mais fortes
//  startEnergy    : energia a mais no começo
//  guard          : fração do dano de aliados próximos que ele recebe no lugar deles
//  leaderDmg / leaderRegen : aura para os aliados (só vale o melhor líder)
//  execute        : dano extra em alvos com menos de 40% de vida
//  ccReduce / knockResist / noFlee : controles mais curtos / empurrões mais fracos / não foge
//  avenge         : dano extra (e +20% de velocidade) por 10 s quando um aliado cai
//  loner          : dano extra e dano recebido menor sem aliados por perto
//  trick          : chance de deixar o alvo Lento, Enfraquecido ou Cego ao acertar
//  special / regen : poder das especiais / energia por segundo
//  lastStand      : menos dano com menos de 30% de vida (e um golpe fatal o deixa com 1 de vida, uma vez)
const TRAITS = {
  aggressive: {
    name: 'Agressivo', color: '#ff5d5d', roles: ['striker'],
    desc: '+12% de dano causado e +6% de dano recebido. Vai para cima e gasta energia em ataques básicos sem pensar duas vezes.',
    fx: { dmg: 0.12, dmgTaken: 0.06 },
    ai: { approach: 0.5, keepDist: -20, hold: -0.3, prop: -0.02, heal: -0.4, flee: -0.1, focusLow: 0.2, defensive: -0.5 },
  },
  defensive: {
    name: 'Defensivo', color: '#5fa8ff', roles: ['tank'],
    desc: '-10% de dano recebido e 25% de chance de revidar golpes corpo a corpo. Luta de forma reativa e esquiva de ataques anunciados (se for rápido o bastante).',
    fx: { dmgTaken: -0.1, counter: 0.25 },
    ai: { approach: -0.25, keepDist: 35, hold: 0.1, dodge: 0.5, heal: 0.2, flee: 0.1, protect: 0.1, defensive: 1.2 },
  },
  agitated: {
    name: 'Agitado', color: '#ffb84d', roles: ['striker', 'controller'],
    desc: '+10% de velocidade de movimento e objetos do cenário rendem 50% mais. Usa muito o cenário (arremessa pedras, come frutas, quebra cristais).',
    fx: { move: 0.1, propBonus: 0.5 },
    ai: { approach: 0.1, hold: -0.1, prop: 0.45, heal: -0.1 },
  },
  caretaker: {
    name: 'Cuidador', color: '#6dff8b', roles: ['support'],
    desc: '+25% de cura e escudos. Quando um aliado fica com menos de 30% de vida, ganha 25 de energia (a cada 8 s). Fica perto de quem precisa.',
    fx: { heal: 0.25, careEnergy: 25 },
    ai: { approach: -0.3, keepDist: 50, hold: 0.3, heal: 2.2, flee: 0.1, protect: 0.4 },
  },
  cowardly: {
    name: 'Covarde', color: '#c9c9c9', roles: ['ranged'],
    desc: 'Esquiva de golpes (+8% contra ataques básicos e foge de ataques anunciados, se for rápido) e +25% de velocidade com menos de metade da vida, mas -10% de dano. Mantém distância e foge quando está muito ferido.',
    fx: { evade: 0.08, lowHpMove: 0.25, dmg: -0.1 },
    ai: { approach: -0.45, keepDist: 80, hold: -0.05, dodge: 0.45, heal: 0.3, flee: 0.3, protect: -0.2, focusLow: 0.3 },
  },
  strategist: {
    name: 'Estrategista', color: '#c08bff', roles: ['controller', 'ranged'],
    desc: 'Reações elementais que causa são 35% mais fortes e começa com +15 de energia. Guarda energia, foca alvos enfraquecidos e procura reações.',
    fx: { reaction: 0.35, startEnergy: 15 },
    ai: { approach: -0.1, keepDist: 40, hold: 0.45, heal: 0.1, flee: 0.05, strat: 0.9, focusLow: 0.5 },
  },
  protector: {
    name: 'Protetor', color: '#ffd43b', roles: ['tank', 'support'],
    desc: 'Recebe 15% do dano dos aliados ao lado dele no lugar deles e tem +5% de Defesa. Fica perto do aliado mais fraco e ataca quem o ameaça.',
    fx: { guard: 0.15, def: 0.05 },
    ai: { approach: 0.0, heal: 0.3, flee: -0.1, protect: 0.9, defensive: 0.3 },
  },
  leader: {
    name: 'Líder', color: '#ff9f43', roles: ['tank', 'support'],
    desc: 'Enquanto está de pé, os aliados causam +8% de dano e recuperam energia 10% mais rápido (vale só o melhor líder da equipe).',
    fx: { leaderDmg: 0.08, leaderRegen: 0.1 },
    ai: { approach: 0.1, hold: 0.1, protect: 0.3, strat: 0.2 },
  },
  hunter: {
    name: 'Caçador', color: '#e0445a', roles: ['striker', 'ranged'],
    desc: '+30% de dano em alvos com menos de 40% de vida. Persegue e finaliza os feridos.',
    fx: { execute: 0.3 },
    ai: { approach: 0.25, focusLow: 1.1, hold: -0.1 },
  },
  stubborn: {
    name: 'Teimoso', color: '#a08c6a', roles: ['tank', 'striker'],
    desc: 'Controles (atordoar, petrificar, silenciar, prender, apavorar) duram 35% menos e empurrões são 50% mais fracos. Nunca foge.',
    fx: { ccReduce: 0.35, knockResist: 0.5, noFlee: 1 },
    ai: { approach: 0.2, flee: -0.3 },
  },
  vengeful: {
    name: 'Vingativo', color: '#c0304a', roles: ['striker', 'tank'],
    desc: 'Quando um aliado cai, fica 10 s com +35% de dano e +20% de velocidade. Persegue quem o acertou por último.',
    fx: { avenge: 0.35 },
    ai: { approach: 0.2 },
  },
  loner: {
    name: 'Solitário', color: '#7b8fa6', roles: ['striker', 'ranged'],
    desc: '+18% de dano e -12% de dano recebido quando nenhum aliado está por perto. Prefere flanquear sozinho.',
    fx: { loner: 0.18 },
    ai: { approach: 0.1, keepDist: 10, protect: -0.3 },
  },
  trickster: {
    name: 'Brincalhão', color: '#ff7eb6', roles: ['controller'],
    desc: '15% de chance, ao acertar, de deixar o alvo Lento, Enfraquecido ou Cego por 2 s. Adora truques e o cenário.',
    fx: { trick: 0.15 },
    ai: { prop: 0.25, hold: -0.05 },
  },
  patient: {
    name: 'Paciente', color: '#6ec6ff', roles: ['support', 'controller', 'ranged'],
    desc: 'Habilidades especiais com +20% de poder e +10% de energia por segundo. Guarda energia para o momento certo.',
    fx: { special: 0.2, regen: 0.1 },
    ai: { hold: 0.55, approach: -0.1, keepDist: 20 },
  },
  reckless: {
    name: 'Impetuoso', color: '#ff8c1a', roles: ['striker'],
    desc: '+20% de velocidade de ataque e +10% de movimento, mas -12% de vida máxima. Nunca espera.',
    fx: { atkSpd: 0.2, move: 0.1, hp: -0.12 },
    ai: { approach: 0.6, hold: -0.4, keepDist: -15, defensive: -0.4 },
  },
  resilient: {
    name: 'Resiliente', color: '#9be15d', roles: ['tank', 'support'],
    desc: 'Com menos de 30% de vida recebe 30% menos dano; uma vez por luta, um golpe fatal o deixa com 1 de vida.',
    fx: { lastStand: 0.3 },
    ai: { flee: -0.05, defensive: 0.3 },
  },
};
const TRAIT_IDS = Object.keys(TRAITS);
// traço principal que combina com a função do monstro: efeitos x1,5
const TRAIT_AFFINITY = 1.5;

// Traços de vínculo (entre dois monstros da mesma equipe)
const BOND_TRAITS = {
  companions: {
    name: 'Companheiros', color: '#5fd4c4',
    desc: 'Têm 5x mais costume de usar habilidades em conjunto (Ataque Conjunto).',
  },
  lovers: {
    name: 'Apaixonados', color: '#ff7eb6',
    desc: 'Sempre que um deles é nocauteado, o outro se enfurece.',
  },
};

const BOND_TUNING = {
  battlesToBond: 6,        // batalhas juntos antes de poder desenvolver um vínculo
  bondChancePerBattle: 0.35,
  jointBaseChance: 0.12,   // chance de um aliado se juntar a uma habilidade de dano (Ataque Conjunto)
  jointKeyMult: 2.5,       // em momentos-chave (alvo com menos de metade da vida, aliado em perigo, alvo conjurando)
  jointCompanionMult: 5,   // "5x mais costume"
  jointMinEnergy: 0.25,    // o parceiro precisa ter ao menos 25% do custo (gasta o que tiver)
  jointDamageBonus: 0.25,
  jointSameElementBonus: 0.5, // mesmo elemento: +50% em vez de +25%
  comboDelay: 0.6,         // s até o Ataque Combinado (elementos diferentes) explodir no alvo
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

// Efeitos somados dos traços (principal x1, ou x1,5 com afinidade; segundo x0,5)
function traitFx(traits, role) {
  const fx = {};
  (traits || []).forEach((tid, i) => {
    const t = TRAITS[tid];
    if (!t || !t.fx) return;
    const w = i === 0 ? (role && t.roles.includes(role) ? TRAIT_AFFINITY : 1) : 0.5;
    for (const k in t.fx) fx[k] = (fx[k] || 0) + t.fx[k] * w;
  });
  return fx;
}
const hasAffinity = (traits, role) => !!(traits && traits[0] && TRAITS[traits[0]] && role && TRAITS[traits[0]].roles.includes(role));
