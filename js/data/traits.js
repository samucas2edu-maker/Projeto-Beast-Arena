'use strict';
// =============================================================
// Traços de personalidade e traços de vínculo.
// Cada traço tem:
//  - efeitos reais na luta (fx), lidos pelo motor (battle.js);
//  - um jeito de lutar (ai), somado a AI_BASE;
//  - funções com que combina (roles): no traço PRINCIPAL de um monstro
//    dessa função, os efeitos valem 50% a mais (Afinidade).
// Desde a v0.43 cada monstro tem um traço natural (este) e até 2 traços de batalha (BATTLE_TRAITS, mais abaixo).
// Os traços de vínculo surgem de lutar junto muitas vezes (desde a v0.43, traços de batalha de um par).
// =============================================================

// CÉREBRO (v0.18): o traço principal decide o jeito de lutar (brain: o comportamento marcante de cada um, lido pelo
// motor em js/battle.js com this.tw(f, traço)); desde a v0.43 é o único traço de personalidade (o natural). A tática da região (TACTICS) é só o quanto
// o monstro acerta na execução. Chefes lutam só com os comportamentos deles (sem cérebro).
// Parâmetros de IA (valores somados a AI_BASE):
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
    brain: 'Vai no inimigo mais perto e gasta a energia assim que pode, sempre preferindo golpes de dano.',
    desc: '+12% de dano causado e +6% de dano recebido.',
    fx: { dmg: 0.12, dmgTaken: 0.06 },
    ai: { approach: 0.5, keepDist: -20, hold: -0.3, prop: -0.02, heal: -0.4, flee: -0.1, focusLow: 0.2, defensive: -0.5 },
  },
  defensive: {
    name: 'Defensivo', color: '#5fa8ff', roles: ['tank'],
    brain: 'Quando vê um golpe anunciado vindo, ergue a defesa antes dele (escudo, Enraizar, contra-ataque); depois revida em quem o acertou.',
    desc: '-10% de dano recebido e 25% de chance de revidar golpes corpo a corpo; esquiva de ataques anunciados (se for rápido o bastante).',
    fx: { dmgTaken: -0.1, counter: 0.25 },
    ai: { approach: -0.25, keepDist: 35, hold: 0.1, dodge: 0.5, heal: 0.2, flee: 0.1, protect: 0.1, defensive: 1.2 },
  },
  agitated: {
    name: 'Agitado', color: '#ffb84d', roles: ['striker', 'controller'],
    brain: 'Não para quieto: muda de posição e de alvo o tempo todo e usa muito o cenário.',
    desc: '+10% de velocidade de movimento e objetos do cenário rendem 50% mais.',
    fx: { move: 0.1, propBonus: 0.5 },
    ai: { approach: 0.1, hold: -0.1, prop: 0.45, heal: -0.1 },
  },
  caretaker: {
    name: 'Cuidador', color: '#6dff8b', roles: ['support'],
    brain: 'Cura o mais ferido antes de tudo e guarda energia para isso; larga o que estiver fazendo para salvar um aliado quase caindo.',
    desc: '+25% de cura e escudos. Quando um aliado fica com menos de 30% de vida, ganha 25 de energia (a cada 8 s).',
    fx: { heal: 0.25, careEnergy: 25 },
    ai: { approach: -0.3, keepDist: 50, hold: 0.3, heal: 2.2, flee: 0.1, protect: 0.4 },
  },
  cowardly: {
    name: 'Covarde', color: '#c9c9c9', roles: ['ranged'],
    brain: 'Fica longe de quem o ameaça (bate e recua), foge quando está ferido e prefere atacar quem não está olhando para ele.',
    desc: 'Esquiva de golpes (+8% contra ataques básicos e foge de ataques anunciados, se for rápido) e +25% de velocidade com menos de metade da vida, mas -10% de dano.',
    fx: { evade: 0.08, lowHpMove: 0.25, dmg: -0.1 },
    ai: { approach: -0.45, keepDist: 80, hold: -0.05, dodge: 0.45, heal: 0.3, flee: 0.3, protect: -0.2, focusLow: 0.3 },
  },
  strategist: {
    name: 'Estrategista', color: '#c08bff', roles: ['controller', 'ranged'],
    brain: 'Guarda o controle (atordoar, silenciar, apavorar) para quando um inimigo começa a conjurar e sempre tenta interromper; procura reações de elemento.',
    desc: 'Reações elementais que causa são 35% mais fortes e começa com +15 de energia.',
    fx: { reaction: 0.35, startEnergy: 15 },
    ai: { approach: -0.1, keepDist: 40, hold: 0.45, heal: 0.1, flee: 0.05, strat: 0.9, focusLow: 0.5 },
  },
  protector: {
    name: 'Protetor', color: '#ffd43b', roles: ['tank', 'support'],
    brain: 'Fica colado no aliado mais frágil, entre ele e o perigo, e ataca quem o ameaça.',
    desc: 'Recebe 15% do dano dos aliados ao lado dele no lugar deles e tem +5% de Defesa.',
    fx: { guard: 0.15, def: 0.05 },
    ai: { approach: 0.0, heal: 0.3, flee: -0.1, protect: 0.9, defensive: 0.3 },
  },
  leader: {
    name: 'Líder', color: '#ff9f43', roles: ['tank', 'support'],
    brain: 'Escolhe o alvo da equipe (os aliados vão nele) e usa os buffs de equipe primeiro.',
    desc: 'Enquanto está de pé, os aliados causam +8% de dano e recuperam energia 10% mais rápido (vale só o melhor líder da equipe).',
    fx: { leaderDmg: 0.08, leaderRegen: 0.1 },
    ai: { approach: 0.1, hold: 0.1, protect: 0.3, strat: 0.2 },
  },
  hunter: {
    name: 'Caçador', color: '#e0445a', roles: ['striker', 'ranged'],
    brain: 'Persegue o inimigo com menos vida até derrubá-lo, com finalizações e investidas.',
    desc: '+30% de dano em alvos com menos de 40% de vida.',
    fx: { execute: 0.3 },
    ai: { approach: 0.25, focusLow: 1.1, hold: -0.1 },
  },
  stubborn: {
    name: 'Teimoso', color: '#a08c6a', roles: ['tank', 'striker'],
    brain: 'Não troca de alvo até ele cair, nem com Provocação.',
    desc: 'Controles (atordoar, petrificar, silenciar, prender, apavorar) duram 35% menos e empurrões são 50% mais fracos. Nunca foge.',
    fx: { ccReduce: 0.35, knockResist: 0.5, noFlee: 1 },
    ai: { approach: 0.2, flee: -0.3 },
  },
  vengeful: {
    name: 'Vingativo', color: '#c0304a', roles: ['striker', 'tank'],
    brain: 'Vai atrás de quem derrubou um aliado (e de quem acabou de ferir um).',
    desc: 'Quando um aliado cai, fica 10 s com +35% de dano e +20% de velocidade.',
    fx: { avenge: 0.35 },
    ai: { approach: 0.2 },
  },
  loner: {
    name: 'Solitário', color: '#7b8fa6', roles: ['striker', 'ranged'],
    brain: 'Luta longe do grupo: vai atrás de inimigos isolados, que ninguém da equipe está atacando, e chega pelo outro lado.',
    desc: '+18% de dano e -12% de dano recebido quando nenhum aliado está por perto.',
    fx: { loner: 0.18 },
    ai: { approach: 0.1, keepDist: 10, protect: -0.3 },
  },
  trickster: {
    name: 'Brincalhão', color: '#ff7eb6', roles: ['controller'],
    brain: 'Usa o cenário, empurrões, puxões e trocas de lugar.',
    desc: '15% de chance, ao acertar, de deixar o alvo Lento, Enfraquecido ou Cego por 2 s.',
    fx: { trick: 0.15 },
    ai: { prop: 0.25, hold: -0.05 },
  },
  patient: {
    name: 'Paciente', color: '#6ec6ff', roles: ['support', 'controller', 'ranged'],
    brain: 'Guarda energia para a especial mais forte e espera o melhor momento (golpe em área só com vários inimigos dentro).',
    desc: 'Habilidades especiais com +20% de poder e +10% de energia por segundo.',
    fx: { special: 0.2, regen: 0.1 },
    ai: { hold: 0.55, approach: -0.1, keepDist: 20 },
  },
  reckless: {
    name: 'Impetuoso', color: '#ff8c1a', roles: ['striker'],
    brain: 'Prefere golpes rápidos a conjurações longas e avança mesmo ferido; nunca espera.',
    desc: '+20% de velocidade de ataque e +10% de movimento, mas -12% de vida máxima.',
    fx: { atkSpd: 0.2, move: 0.1, hp: -0.12 },
    ai: { approach: 0.6, hold: -0.4, keepDist: -15, defensive: -0.4 },
  },
  resilient: {
    name: 'Resiliente', color: '#9be15d', roles: ['tank', 'support'],
    brain: 'Com pouca vida não foge: se defende e se cura.',
    desc: 'Com menos de 30% de vida recebe 30% menos dano; uma vez por luta, um golpe fatal o deixa com 1 de vida.',
    fx: { lastStand: 0.3 },
    ai: { flee: -0.05, defensive: 0.3 },
  },
};
const TRAIT_IDS = Object.keys(TRAITS);
// traço principal que combina com a função do monstro: efeitos x1,5
const TRAIT_AFFINITY = 1.5;

// =============================================================
// Traços de batalha (v0.43, pedido do dono do jogo: "cada monstro só pode ter 3 traços, 2 obtidos através de
// comportamentos e 1 que já vem com ele de natureza; todos podem ser trancados e modificados no laboratório" e "mais
// variedade de traços de batalha: Apaixonado e Companheiro não são o suficiente").
//  - o traço NATURAL é o de personalidade (m.traits[0], o cérebro): vem com o monstro e só muda no Laboratório;
//  - os DE BATALHA (BTRAIT_SLOTS espaços, m.btraits) nascem do que o monstro faz nas lutas: o servidor soma os feitos
//    de cada um (m.deeds: DEED_KEYS, de f.stats e do tipo da luta) e, quando um feito chega à meta (goal), o monstro
//    aprende o traço (m.learned, para sempre) e ele entra num espaço vazio ou no lugar do mais antigo destrancado;
//    trancado (lock) nunca sai sozinho. No Laboratório o jogador tranca e destranca (de graça) e escolhe qual aprendido
//    usar em cada espaço (DNA). Os vínculos (Companheiros, Apaixonados) são de um par (p.bonds): o par aprende junto
//    e o vínculo vale na luta se pelo menos um dos dois o usa.
// Efeitos pelo mesmo vocabulário (fx) dos traços de personalidade, sem afinidade e sem mexer no cérebro; vsBoss e
// vsPack (dano em chefes e em bandos) só existem aqui. Monstro sem traço de batalha luta como sempre.
// =============================================================
const BTRAIT_SLOTS = 2;
// os feitos que o servidor soma por monstro (healed, tanked e shielded em vezes a vida máxima dele; ccTime em segundos)
const DEED_KEYS = ['battles', 'kos', 'healed', 'tanked', 'shielded', 'interrupts', 'ccTime', 'clutch', 'bosses', 'packs', 'long', 'dodges', 'reactions'];
const BATTLE_TRAITS = {
  veteran:     { name: 'Veterano', color: '#c9a66b', goal: { deed: 'battles', n: 50 }, how: 'lutar 50 batalhas',
    desc: '+6% de vida máxima e +3% de Defesa.', fx: { hp: 0.06, def: 0.03 } },
  executioner: { name: 'Carrasco', color: '#ff5d5d', goal: { deed: 'kos', n: 30 }, how: 'derrubar 30 inimigos',
    desc: '+15% de dano em alvos com menos de 40% de vida.', fx: { execute: 0.15 } },
  medic:       { name: 'Socorrista', color: '#7dffb0', goal: { deed: 'healed', n: 15 }, how: 'curar o equivalente a 15 vezes a própria vida',
    desc: 'Curas e escudos que faz 12% mais fortes.', fx: { heal: 0.12 } },
  bulwark:     { name: 'Baluarte', color: '#8fb3ff', goal: { deed: 'tanked', n: 25 }, how: 'receber o equivalente a 25 vezes a própria vida em dano',
    desc: '-6% de dano recebido.', fx: { dmgTaken: -0.06 } },
  shieldbearer: { name: 'Escudeiro', color: '#9fe0ff', goal: { deed: 'shielded', n: 10 }, how: 'dar escudos que somam 10 vezes a própria vida',
    desc: 'Recebe 8% do dano dos aliados ao lado dele no lugar deles e tem +2% de Defesa.', fx: { guard: 0.08, def: 0.02 } },
  interceptor: { name: 'Interceptador', color: '#ffd166', goal: { deed: 'interrupts', n: 20 }, how: 'interromper 20 conjurações',
    desc: 'Começa a luta com +12 de energia.', fx: { startEnergy: 12 } },
  controller:  { name: 'Mestre do Controle', color: '#c49bff', goal: { deed: 'ccTime', n: 120 }, how: 'somar 120 s de controle nos inimigos',
    desc: '8% de chance, ao acertar, de deixar o alvo Lento, Enfraquecido ou Cego por 2 s.', fx: { trick: 0.08 } },
  survivor:    { name: 'Sobrevivente', color: '#9be15d', goal: { deed: 'clutch', n: 5 }, how: 'vencer 5 lutas de pé com menos de 20% da vida',
    desc: 'Com menos de 30% de vida recebe 15% menos dano; uma vez por luta, um golpe fatal o deixa com 1 de vida.', fx: { lastStand: 0.15 } },
  giantSlayer: { name: 'Matador de Gigantes', color: '#ff9d5c', goal: { deed: 'bosses', n: 3 }, how: 'vencer 3 lutas contra chefes',
    desc: '+10% de dano em chefes.', fx: { vsBoss: 0.1 } },
  packHunter:  { name: 'Caçador de Bandos', color: '#ffb36b', goal: { deed: 'packs', n: 15 }, how: 'vencer 15 bandos',
    desc: '+10% de dano em monstros de bando.', fx: { vsPack: 0.1 } },
  tireless:    { name: 'Incansável', color: '#5fd4c4', goal: { deed: 'long', n: 15 }, how: 'lutar 15 batalhas de mais de 60 s',
    desc: '+6% de energia por segundo.', fx: { regen: 0.06 } },
  swift:       { name: 'Ligeiro', color: '#b8f1ff', goal: { deed: 'dodges', n: 40 }, how: 'esquivar 40 golpes',
    desc: '+6% de velocidade de movimento e +4% de velocidade de ataque.', fx: { move: 0.06, atkSpd: 0.04 } },
  elementalist: { name: 'Elementalista', color: '#ff8af0', goal: { deed: 'reactions', n: 40 }, how: 'causar 40 reações de elemento',
    desc: 'Reações elementais que causa são 18% mais fortes.', fx: { reaction: 0.18 } },
  // vínculos (de um par): o par aprende junto depois de lutar junto (BOND_TUNING)
  companions:  { name: 'Companheiros', color: '#5fd4c4', bond: true, how: 'lutar muitas vezes ao lado do mesmo monstro',
    desc: 'Com o parceiro: 5x mais costume de usar habilidades em conjunto (Ataque Conjunto).' },
  lovers:      { name: 'Apaixonados', color: '#ff7eb6', bond: true, how: 'lutar muitas vezes ao lado do mesmo monstro',
    desc: 'Se o parceiro for nocauteado, se enfurece.' },
};
const BATTLE_TRAIT_IDS = Object.keys(BATTLE_TRAITS);
// o traço de batalha que um espaço guarda: { id } ou, num vínculo, { id, partner } (o id do outro monstro do par)
const btraitKey = (bt) => (bt ? bt.id + (bt.partner ? ':' + bt.partner : '') : '');
// efeitos somados dos traços de batalha em uso (sem afinidade; os vínculos agem pelo par, não por fx)
function battleTraitFx(btraits) {
  const fx = {};
  for (const bt of (btraits || []).slice(0, BTRAIT_SLOTS)) {
    const t = bt && BATTLE_TRAITS[bt.id];
    if (!t || !t.fx) continue;
    for (const k in t.fx) fx[k] = (fx[k] || 0) + t.fx[k];
  }
  return fx;
}
// texto do traço de batalha (efeito e como se aprende)
function battleTraitText(id) { const t = BATTLE_TRAITS[id]; return t ? t.desc + ' Aprende ao ' + t.how + '.' : ''; }
// o quanto falta para cada traço de batalha que o monstro ainda não aprendeu (para a ficha e o Laboratório)
function deedProgress(mon) {
  const d = (mon && mon.deeds) || {}, learned = new Set(((mon && mon.learned) || []).map((k) => String(k).split(':')[0]));
  const out = [];
  for (const id of BATTLE_TRAIT_IDS) {
    const t = BATTLE_TRAITS[id];
    if (!t.goal) continue;
    out.push({ id, have: Math.min(t.goal.n, Math.floor(d[t.goal.deed] || 0)), need: t.goal.n, done: learned.has(id) });
  }
  return out;
}

// Traços de vínculo (entre dois monstros da mesma equipe): desde a v0.43 são traços de batalha de par (acima)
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

// texto do traço: os efeitos e o jeito de lutar
function traitText(id) { const t = TRAITS[id]; return t ? t.desc + ' Na luta: ' + t.brain : ''; }

// o cérebro do monstro: o traço natural (v0.43: um só; antes da v0.43 havia um segundo traço de personalidade, que
// valia a metade e saiu com os traços de batalha)
function brainOf(traits) {
  const w = {};
  const tid = (traits || [])[0];
  if (TRAITS[tid]) w[tid] = 1;
  return w;
}

function traitAi(traits) {
  const ai = Object.assign({}, AI_BASE);
  const t = TRAITS[(traits || [])[0]];
  if (t) for (const k in t.ai) ai[k] = (ai[k] || 0) + t.ai[k];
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

// Efeitos do traço natural (x1, ou x1,5 com afinidade) somados aos dos traços de batalha em uso (v0.43)
function traitFx(traits, role, btraits) {
  const fx = {};
  const t = TRAITS[(traits || [])[0]];
  if (t && t.fx) {
    const w = role && t.roles.includes(role) ? TRAIT_AFFINITY : 1;
    for (const k in t.fx) fx[k] = (fx[k] || 0) + t.fx[k] * w;
  }
  const b = battleTraitFx(btraits);
  for (const k in b) fx[k] = (fx[k] || 0) + b[k];
  return fx;
}
const hasAffinity = (traits, role) => !!(traits && traits[0] && TRAITS[traits[0]] && role && TRAITS[traits[0]].roles.includes(role));
