'use strict';
// =============================================================
// Famílias (biologias) de monstros e atributos.
// Cada família tem 5 corpos, 5 cabeças, 5 braços, 5 pernas/caudas
// e 4 partes especiais (que definem o elemento). O CORPO é a base do
// monstro (ex.: peixe, enguia, polvo, tubarão, baleia) — cada um tem
// silhueta e esqueleto próprios (js/models/). As partes definem quais
// habilidades o monstro pode ter (a FUNÇÃO sai da build: ROLES):
//   braços -> ataque básico | corpo -> passiva
//   cabeça -> especial 1    | pernas/cauda -> especial 2
// Cada parte oferece um "leque" (pool) de habilidades; na natureza a
// habilidade é sorteada (mesma biologia, habilidades diferentes) e no
// Laboratório o jogador escolhe qual usar. Os leques misturam funções:
// um corpo de tanque pode levar cabeça, braços e cauda de suporte ou de dano.
// =============================================================

// ---------- Atributos ----------
// Valor no nível L = base + crescimento * (L - 1), nunca acima do teto.
// A base de nível 1 é sorteada em [base*(1-spread), teto - crescimento*100]
// => ex. do documento: teto 50% e +0,25%/nível => nível 1 no máx. 25%.
// O crescimento por nível é contido de propósito: 10 níveis a mais deixam um monstro
// ~20% mais forte, menos do que vale uma equipe bem montada (funções, traços, elementos).
const STAT_DEFS = {
  hp:      { name: 'Vida',                     short: 'VIDA', base: 100,  spread: 0.18, growth: 1.8,    cap: 380,  fmt: 'int' },
  enRegen: { name: 'Energia por segundo',      short: 'EN/S', base: 10,   spread: 0.22, growth: 0.02,   cap: 13,   fmt: 'dec1' },
  castSpd: { name: 'Velocidade de conjuração', short: 'CONJ', base: 0.10, spread: 0.9,  growth: 0.0008, cap: 0.3,  fmt: 'pct', hardMax: 0.6 },
  atkSpd:  { name: 'Velocidade de ataque',     short: 'ATQ/S',base: 0.9,  spread: 0.22, growth: 0.0015, cap: 1.25, fmt: 'dec2' },
  moveSpd: { name: 'Velocidade de movimento',  short: 'MOV',  base: 55,   spread: 0.18, growth: 0.04,   cap: 75,   fmt: 'int' },
  elem:    { name: 'Elemento',                 short: 'ELEM', base: 14,   spread: 0.22, growth: 0.22,   cap: 50,   fmt: 'int' },
  str:     { name: 'Força',                    short: 'FOR',  base: 14,   spread: 0.22, growth: 0.22,   cap: 50,   fmt: 'int' },
  def:     { name: 'Defesa',                   short: 'DEF',  base: 0.12, spread: 0.4,  growth: 0.0006, cap: 0.26, fmt: 'pct', hardMax: 0.6 },
  edef:    { name: 'Defesa elemental',         short: 'DEF.E',base: 0.12, spread: 0.4,  growth: 0.0006, cap: 0.26, fmt: 'pct', hardMax: 0.6 },
  crit:    { name: 'Criticidade',              short: 'CRIT', base: 0.06, spread: 0.4,  growth: 0.0003, cap: 0.18, fmt: 'pct', hardMax: 0.45 },
};
const STAT_KEYS = Object.keys(STAT_DEFS);

const MAX_LEVEL = 100;

function fmtStat(key, v) {
  const d = STAT_DEFS[key];
  if (!d) return String(v);
  switch (d.fmt) {
    case 'int': return String(Math.round(v));
    case 'dec1': return v.toFixed(1);
    case 'dec2': return v.toFixed(2);
    case 'pct': return (v * 100).toFixed(1) + '%';
    default: return String(v);
  }
}

// Prefixos de nome por elemento
const NAME_PREFIX = {
  water:    ['Aqua', 'Maré', 'Bolha', 'Hidro', 'Onda', 'Gota', 'Coral', 'Espuma'],
  electric: ['Volt', 'Faís', 'Trovo', 'Raio', 'Ampe', 'Zap', 'Íon', 'Estalo'],
  fire:     ['Brasa', 'Chama', 'Pira', 'Igni', 'Fagu', 'Lava', 'Tocha', 'Cinza'],
  earth:    ['Pedra', 'Lodo', 'Terra', 'Rocha', 'Musgo', 'Areia', 'Barro', 'Grani'],
};

// spawn: peso de aparecimento na natureza (multiplica o peso da família no mapa ou no local):
// Criaturas Míticas e Deuses são bem mais raros que os outros
const RARITY = {
  common:    { name: 'Comum',    color: '#b8c4cc', spawn: 1 },
  uncommon:  { name: 'Incomum',  color: '#5fd4c4', spawn: 0.75 },
  rare:      { name: 'Rara',     color: '#c08bff', spawn: 0.2 },
  legendary: { name: 'Lendária', color: '#ffcc4d', spawn: 0.05 },
};

// ---------- Funções (saem da BUILD) ----------
// A função é o papel do monstro na equipe e sai da BUILD: as habilidades escolhidas
// (partes do corpo e leques, no Laboratório), os traços e os reforços de DNA — ver
// BUILD_ROLE (js/data/abilities.js) e monsterRole (js/monster.js). O corpo sugere um
// caminho (o leque dele), mas qualquer monstro pode virar tanque, suporte ou dano.
// A função NÃO dá atributos: o que o monstro faz vem das próprias peças da build.
// Ela conta para a Formação (equipe com funções diferentes), para a afinidade do
// traço principal e para o jeito de a IA lutar (proteger, curar, finalizar...).
const ROLES = {
  tank: {
    name: 'Tanque', color: '#5fa8ff', icon: 'shield',
    desc: 'Build de proteção: provoca, segura o dano dos aliados e aguenta a linha de frente (ex.: Guardião, Presença Imponente, Provocar, Proteger Aliado, Couraça).',
  },
  support: {
    name: 'Suporte', color: '#6dff8b', icon: 'plus',
    desc: 'Build de apoio: cura, escudos, energia e bênçãos para a equipe (ex.: Aura Curativa, Presença Divina, Luz Curativa, Barreira, Pulso de Vida).',
  },
  striker: {
    name: 'Atacante', color: '#ff5d5d', icon: 'sword',
    desc: 'Build de dano corpo a corpo: golpes fortes, investidas e finalizações (ex.: Predador, Sangue Quente, Mordida Feroz, Golpe de Misericórdia).',
  },
  ranged: {
    name: 'Atirador', color: '#ffd43b', icon: 'bow',
    desc: 'Build de dano à distância: disparos e golpes de longe (ex.: Atirador de Elite, Olhos Afiados, Rajada, Tiro Certeiro).',
  },
  controller: {
    name: 'Controlador', color: '#c08bff', icon: 'swirl',
    desc: 'Build de controle: atordoa, silencia, prende e enfraquece (ex.: Perturbador, Olhar Hipnótico, Maldição, Vórtice).',
  },
};
const ROLE_IDS = Object.keys(ROLES);
// ordem de desempate quando duas funções empatam na build
const ROLE_ORDER = ['tank', 'support', 'controller', 'ranged', 'striker'];
// reforços de DNA também puxam a build (cada nível de reforço num atributo)
const GENE_ROLE = {
  hp: { tank: 0.08 }, def: { tank: 0.08 }, edef: { tank: 0.08 }, str: { striker: 0.08 }, crit: { striker: 0.05, ranged: 0.03 },
  atkSpd: { striker: 0.06 }, elem: { ranged: 0.05, controller: 0.03 }, castSpd: { controller: 0.05, support: 0.03 }, enRegen: { support: 0.06 },
  moveSpd: { striker: 0.03 },
};
// Formação: a trindade tanque + suporte + dano (Atacante, Atirador ou Controlador) na mesma equipe.
// Contra chefes vale o dobro (bossMult): lá, planejar a equipe decide a luta.
const FORMATION = {
  bossMult: 2,
  full:    { name: 'Formação Completa', dmg: 0.18, dmgTaken: -0.18, desc: 'Tanque, Suporte e alguém de dano (Atacante, Atirador ou Controlador): +18% de dano e -18% de dano recebido para todos.' },
  partial: { name: 'Formação Parcial', dmg: 0.04, dmgTaken: -0.04, desc: 'Duas das três partes (tanque, suporte, dano): +4% de dano e -4% de dano recebido para todos.' },
};
const DAMAGE_ROLES = ['striker', 'ranged', 'controller'];
function formationOf(roles) {
  const n = (roles.includes('tank') ? 1 : 0) + (roles.includes('support') ? 1 : 0) + (roles.some((r) => DAMAGE_ROLES.includes(r)) ? 1 : 0);
  return n >= 3 ? 'full' : n >= 2 ? 'partial' : null;
}

// Helpers para declarar partes (cada parte oferece um leque de habilidades)
const P = (name, pool) => ({ name, pool });
const S = (name, element) => ({ name, element });

const FAMILIES = {
  fish: {
    name: 'Peixe', plural: 'Peixes', rarity: 'common', docility: 0.50,
    desc: 'Nadadores ágeis. Nadam mais rápido em zonas de água.',
    stats: { hp: 0.9, enRegen: 1.1, atkSpd: 1.1, moveSpd: 1.15, elem: 1.15, str: 0.9, def: 0.8, edef: 1.1 },
    sizeBias: 0.95, baseWeight: 30, floats: true,
    traitWeights: { agitated: 3, defensive: 3, cowardly: 2, aggressive: 2, trickster: 2, strategist: 1, caretaker: 1, protector: 1, patient: 1, loner: 1 },
    palette: { hues: [190, 200, 170, 25, 330, 45, 210], sat: [0.5, 0.75], light: [0.45, 0.6], tint: 0.35 },
    suffix: ['guelra', 'barbo', 'peixe', 'nado', 'bagre', 'lingo', 'scama', 'dume'],
    parts: {
      body:    [P('Corpo de Peixe', ['agility', 'predator']), P('Corpo de Enguia', ['conduit', 'disruptor']), P('Corpo de Polvo', ['regeneration', 'healingAura']),
                P('Corpo de Tubarão', ['hunter', 'hotBlood', 'thickHide']), P('Corpo de Baleia', ['heavyBody', 'guardian', 'healingAura'])],
      head:    [P('Cabeça Bocuda', ['fierceBite', 'jet', 'barrier']), P('Cabeça Lanterna', ['hypnoGaze', 'mindBeam', 'blindingFlash', 'healingLight']), P('Cabeça Serrilhada', ['headbutt', 'fierceBite', 'mercyStrike']),
                P('Cabeça Bigoduda', ['breath', 'elementalStorm', 'vortex']), P('Cabeça Martelo', ['headbutt', 'sonicScream', 'taunt'])],
      arms:    [P('Nadadeiras Curtas', ['finSlap', 'elementalTouch']), P('Nadadeiras-Asa', ['finSlap', 'elementalBolt', 'lifePulse']), P('Nadadeiras Espinhosas', ['sting', 'finSlap']),
                P('Nadadeiras Véu', ['elementalBolt', 'elementalTouch', 'lifePulse']), P('Nadadeiras-Lâmina', ['bladeArm', 'sting'])],
      legs:    [P('Cauda Bifurcada', ['dive', 'charge']), P('Cauda Leque', ['tailSwipe', 'agileRetreat', 'phantomStep']), P('Cauda Chicote', ['whirl', 'tailSwipe']),
                P('Cauda Dupla', ['elementalTrail', 'dive', 'smokeScreen']), P('Cauda Remo', ['dive', 'stomp', 'guardAlly', 'rejuvenate'])],
      special: [S('Barbatana de Bolhas', 'water'), S('Antenas Voltaicas', 'electric'), S('Crista Flamejante', 'fire'), S('Placas de Rocha', 'earth')],
    },
  },

  bird: {
    name: 'Ave', plural: 'Aves', rarity: 'common', docility: 0.50,
    desc: 'Muito rápidas e com alta criticidade, mas frágeis.',
    stats: { hp: 0.8, enRegen: 1.1, atkSpd: 1.2, moveSpd: 1.35, str: 0.95, def: 0.7, edef: 0.9, crit: 1.4 },
    sizeBias: 0.85, baseWeight: 12, floats: false,
    traitWeights: { cowardly: 3, agitated: 3, aggressive: 2, strategist: 2, reckless: 2, trickster: 1, hunter: 1, defensive: 1, caretaker: 1, protector: 1 },
    palette: { hues: [0, 30, 50, 200, 280, 120, 210, 340], sat: [0.45, 0.75], light: [0.45, 0.62], tint: 0.3 },
    suffix: ['bico', 'pena', 'asa', 'piu', 'garça', 'gavi', 'ruja', 'falco'],
    parts: {
      body:    [P('Corpo de Pássaro', ['agility', 'keenEyes']), P('Corpo de Pinguim', ['thickHide', 'imposing']), P('Corpo de Avestruz', ['hotBlood', 'lightFrame']),
                P('Corpo de Águia', ['sniper', 'keenEyes']), P('Corpo de Beija-flor', ['conduit', 'healingAura'])],
      head:    [P('Bico Curto', ['sonicScream', 'jet', 'soothingSong']), P('Bico Adunco', ['drillPeck', 'fierceBite', 'markPrey']), P('Bico Longo', ['drillPeck', 'jet', 'snipe']),
                P('Cabeça Crista', ['sonicScream', 'warCry', 'taunt']), P('Cabeça de Coruja', ['hypnoGaze', 'mindBeam', 'terror'])],
      arms:    [P('Asas Pequenas', ['peck', 'wingBuffet']), P('Asas Largas', ['wingBuffet', 'elementalBolt']), P('Asas-Lâmina', ['bladeArm', 'wingBuffet']),
                P('Asas Plumadas', ['elementalBolt', 'peck', 'lifePulse']), P('Asas de Rapina', ['claw', 'peck'])],
      legs:    [P('Garras de Rapina', ['swoop', 'grabThrow', 'hook']), P('Pernas Longas', ['charge', 'agileRetreat']), P('Cauda em Leque', ['elementalTrail', 'agileRetreat', 'reflexes', 'rejuvenate']),
                P('Patas Palmadas', ['dive', 'swoop', 'guardAlly']), P('Cauda de Fita', ['swoop', 'whirl', 'phantomStep'])],
      special: [S('Plumas Gotejantes', 'water'), S('Crista Relampejante', 'electric'), S('Penas de Brasa', 'fire'), S('Plumagem de Pedra', 'earth')],
    },
  },

  reptile: {
    name: 'Réptil', plural: 'Répteis', rarity: 'common', docility: 0.45,
    desc: 'Resistentes e com muita defesa, porém lentos.',
    stats: { hp: 1.2, enRegen: 0.9, atkSpd: 0.9, moveSpd: 0.85, str: 1.1, elem: 0.95, def: 1.4, crit: 0.8 },
    sizeBias: 1.1, baseWeight: 80, floats: false,
    traitWeights: { defensive: 4, stubborn: 3, patient: 2, aggressive: 2, protector: 2, resilient: 2, strategist: 1, agitated: 1, caretaker: 1, cowardly: 1 },
    palette: { hues: [100, 80, 140, 30, 160, 60], sat: [0.35, 0.6], light: [0.38, 0.52], tint: 0.3 },
    suffix: ['garto', 'sauro', 'cobra', 'casco', 'draco', 'caré', 'guana'],
    parts: {
      body:    [P('Corpo de Lagarto', ['agility', 'hunter', 'regeneration']), P('Corpo de Tartaruga', ['shell', 'guardian', 'healingAura']), P('Corpo de Serpente', ['slippery', 'disruptor']),
                P('Corpo de Crocodilo', ['thickHide', 'ironWill']), P('Corpo de Dinossauro', ['hotBlood', 'predator'])],
      head:    [P('Focinho de Lagarto', ['fierceBite', 'breath']), P('Mandíbula de Crocodilo', ['fierceBite', 'headbutt', 'mercyStrike']), P('Gola de Babados', ['roar', 'breath', 'blindingFlash', 'barrier']),
                P('Cabeça Chifruda', ['headbutt', 'roar', 'taunt', 'warCry']), P('Capuz de Naja', ['hypnoGaze', 'jet', 'silenceSeal'])],
      arms:    [P('Garras Curtas', ['claw', 'punch']), P('Patas Escamosas', ['claw', 'elementalTouch', 'lifePulse']), P('Braços Espinhosos', ['sting', 'claw']),
                P('Garras Largas', ['claw', 'bladeArm']), P('Membros Atarracados', ['punch', 'pebbleToss', 'shieldBash'])],
      legs:    [P('Cauda Grossa', ['tailSwipe', 'fortify', 'guardAlly', 'rejuvenate']), P('Cauda de Clava', ['tailSwipe', 'stomp']), P('Cauda Espinhosa', ['whirl', 'tailSwipe', 'counterStance']),
                P('Pernas Robustas', ['crushingLeap', 'charge']), P('Corpo Enrolado', ['grabThrow', 'fortify', 'hook'])],
      special: [S('Vela Aquática', 'water'), S('Espinhos Condutores', 'electric'), S('Chifres de Magma', 'fire'), S('Placas de Granito', 'earth')],
    },
  },

  canine: {
    name: 'Canino', plural: 'Caninos', rarity: 'common', docility: 0.45,
    desc: 'Equilibrados, rápidos e fortes. Lutam bem em matilha.',
    stats: { atkSpd: 1.25, moveSpd: 1.2, str: 1.15, elem: 0.85, def: 0.9, edef: 0.9, crit: 1.1 },
    sizeBias: 1.0, baseWeight: 40, floats: false,
    traitWeights: { aggressive: 3, protector: 3, leader: 3, hunter: 2, agitated: 2, vengeful: 1, defensive: 1, caretaker: 1, strategist: 1, cowardly: 1 },
    palette: { hues: [25, 30, 35, 210, 0, 45], sat: [0.2, 0.55], light: [0.4, 0.6], tint: 0.3 },
    suffix: ['lobo', 'uivo', 'faro', 'cão', 'raposo', 'lupo', 'stim'],
    parts: {
      body:    [P('Corpo de Lobo', ['braveHeart', 'predator']), P('Corpo de Buldogue', ['heavyBody', 'imposing']), P('Corpo de Galgo', ['lightFrame', 'disruptor']),
                P('Corpo Felpudo', ['healingAura', 'scavenger']), P('Corpo de Lobisomem', ['hotBlood', 'regeneration'])],
      head:    [P('Focinho de Lobo', ['fierceBite', 'warCry', 'markPrey']), P('Orelhas de Raposa', ['duplicate', 'breath', 'trap']), P('Cabeça de Buldogue', ['fierceBite', 'headbutt', 'taunt']),
                P('Juba de Hiena', ['roar', 'fierceBite', 'frenzy']), P('Focinho Farejador', ['breath', 'warCry', 'rejuvenate'])],
      arms:    [P('Patas Dianteiras', ['claw', 'punch']), P('Garras Afiadas', ['claw', 'bladeArm']), P('Patas Largas', ['punch', 'claw', 'shieldBash']),
                P('Patas Ágeis', ['claw', 'elementalTouch', 'lifePulse']), P('Patas com Esporões', ['sting', 'claw'])],
      legs:    [P('Pernas de Corrida', ['charge', 'agileRetreat']), P('Cauda Felpuda', ['elementalTrail', 'tailSwipe', 'guardAlly', 'rejuvenate']), P('Patas Traseiras Fortes', ['crushingLeap', 'charge']),
                P('Cauda de Raposa', ['ambush', 'charge', 'phantomStep']), P('Cauda Curta', ['stomp', 'charge'])],
      special: [S('Pelagem Orvalhada', 'water'), S('Pelos Estáticos', 'electric'), S('Juba Flamejante', 'fire'), S('Couraça de Barro', 'earth')],
    },
  },

  feline: {
    name: 'Felino', plural: 'Felinos', rarity: 'common', docility: 0.40,
    desc: 'Caçadores letais: muito críticos e velozes, mas pouco resistentes.',
    stats: { hp: 0.9, atkSpd: 1.3, moveSpd: 1.3, str: 1.1, elem: 0.9, def: 0.8, edef: 0.85, crit: 1.6 },
    sizeBias: 0.95, baseWeight: 35, floats: false,
    traitWeights: { aggressive: 3, hunter: 3, agitated: 2, loner: 2, strategist: 2, trickster: 1, cowardly: 1, defensive: 1, caretaker: 1, protector: 1 },
    palette: { hues: [35, 30, 45, 260, 0, 20], sat: [0.3, 0.65], light: [0.38, 0.6], tint: 0.3 },
    suffix: ['gato', 'miau', 'felis', 'lince', 'tera', 'leo', 'onça'],
    parts: {
      body:    [P('Corpo de Gato', ['agility', 'hunter']), P('Corpo de Leão', ['imposing', 'ironWill']), P('Corpo de Guepardo', ['lightFrame', 'predator']),
                P('Corpo de Esfinge', ['elementalAura', 'disruptor', 'divinePresence']), P('Corpo de Gatuno', ['slippery', 'sixthSense'])],
      head:    [P('Cabeça de Pantera', ['fierceBite', 'hypnoGaze', 'mercyStrike']), P('Juba de Leão', ['roar', 'fierceBite', 'taunt', 'warCry']), P('Orelhas de Lince', ['duplicate', 'fierceBite', 'markPrey']),
                P('Presas de Sabre', ['fierceBite', 'headbutt', 'mercyStrike']), P('Olhos Místicos', ['hypnoGaze', 'mindBeam', 'silenceSeal', 'healingLight'])],
      arms:    [P('Garras Retráteis', ['claw', 'bladeArm']), P('Patas Macias', ['claw', 'punch']), P('Garras de Sabre', ['bladeArm', 'claw']),
                P('Patas Listradas', ['claw', 'elementalTouch']), P('Garras Místicas', ['elementalBolt', 'claw', 'pebbleToss', 'lifePulse'])],
      legs:    [P('Pernas Saltadoras', ['crushingLeap', 'ambush']), P('Cauda Longa', ['whirl', 'tailSwipe', 'flurry']), P('Patas Silenciosas', ['ambush', 'shadowStep', 'phantomStep']),
                P('Cauda Felpuda', ['agileRetreat', 'ambush', 'reflexes']), P('Pernas Potentes', ['charge', 'crushingLeap', 'counterStance', 'guardAlly'])],
      special: [S('Pelagem Aquática', 'water'), S('Juba Elétrica', 'electric'), S('Manchas Ígneas', 'fire'), S('Manchas de Pedra', 'earth')],
    },
  },

  ghost: {
    name: 'Fantasma', plural: 'Fantasmas', rarity: 'uncommon', docility: 0.30,
    desc: 'Etéreos: muito Elemento e Defesa Elemental, pouca força física.',
    stats: { hp: 0.8, enRegen: 1.2, castSpd: 1.4, str: 0.6, elem: 1.35, def: 0.6, edef: 1.4 },
    sizeBias: 0.95, baseWeight: 5, floats: true,
    traitWeights: { cowardly: 3, strategist: 3, trickster: 3, vengeful: 2, agitated: 2, patient: 1, defensive: 1, caretaker: 1, aggressive: 1, protector: 1 },
    palette: { hues: [260, 200, 180, 290, 230], sat: [0.25, 0.5], light: [0.7, 0.85], tint: 0.2 },
    suffix: ['sombro', 'spectro', 'tasma', 'alma', 'vulto', 'eco'],
    parts: {
      body:    [P('Corpo de Lençol', ['ethereal', 'slippery']), P('Corpo de Névoa', ['healingAura', 'ethereal']), P('Armadura Vazia', ['shell', 'ironWill']),
                P('Corpo de Esqueleto', ['lightFrame', 'predator']), P('Espectro Serpente', ['elementalAura', 'keenEyes'])],
      head:    [P('Máscara Sorridente', ['hypnoGaze', 'curse', 'terror', 'taunt']), P('Crânio', ['curse', 'drain', 'detonate']), P('Cabeça Lanterna', ['mindBeam', 'elementalStorm', 'blindingFlash', 'healingLight']),
                P('Capuz Vazio', ['drain', 'duplicate', 'silenceSeal']), P('Olho Único', ['mindBeam', 'telekinesis', 'markPrey'])],
      arms:    [P('Mãos Etéreas', ['spectralOrb', 'elementalTouch', 'lifePulse']), P('Correntes', ['chainLash', 'spectralOrb']), P('Garras Sombrias', ['claw', 'spectralOrb']),
                P('Braços de Névoa', ['elementalTouch', 'spectralOrb', 'lifePulse']), P('Mãos Esqueléticas', ['chainLash', 'claw', 'shieldBash'])],
      legs:    [P('Cauda Espiralada', ['shadowStep', 'agileRetreat', 'vortex']), P('Rastro de Névoa', ['elementalTrail', 'shadowStep', 'smokeScreen']), P('Base Flutuante', ['ambush', 'agileRetreat', 'phantomStep']),
                P('Correntes Arrastadas', ['grabThrow', 'whirl', 'hook']), P('Véu Rasgado', ['shadowStep', 'ambush', 'mirror', 'barrier'])],
      special: [S('Lágrimas Fantasmas', 'water'), S('Aura Estática', 'electric'), S('Fogo-Fátuo', 'fire'), S('Poeira Tumular', 'earth')],
    },
  },

  god: {
    name: 'Deus', plural: 'Deuses', rarity: 'legendary', docility: 0.08,
    desc: 'Seres divinos raríssimos, fortes em tudo. Muito difíceis de docilizar.',
    stats: { hp: 1.3, enRegen: 1.2, castSpd: 1.3, str: 1.2, elem: 1.3, def: 1.2, edef: 1.3, crit: 1.2 },
    sizeBias: 1.2, baseWeight: 120, floats: true,
    traitWeights: { caretaker: 3, strategist: 3, protector: 3, leader: 3, patient: 2, resilient: 2, defensive: 1, aggressive: 1, agitated: 1 },
    palette: { hues: [45, 40, 50, 200, 280], sat: [0.5, 0.8], light: [0.6, 0.75], tint: 0.25 },
    suffix: ['deus', 'divo', 'numen', 'sacro', 'leste', 'dolo'],
    parts: {
      body:    [P('Corpo Divino', ['divinePresence', 'healingAura']), P('Corpo de Colosso', ['heavyBody', 'guardian']), P('Corpo Seráfico', ['elementalAura', 'sniper']),
                P('Árvore Sagrada', ['regeneration', 'divinePresence']), P('Corpo Estelar', ['conduit', 'adaptive'])],
      head:    [P('Coroa Solar', ['healingLight', 'blessing', 'sanctuary']), P('Máscara Divina', ['meteor', 'telekinesis', 'detonate']), P('Três Faces', ['soothingSong', 'hypnoGaze', 'terror']),
                P('Cabeça com Auréola', ['blessing', 'healingLight', 'barrier']), P('Olhar Onisciente', ['meteor', 'mindBeam', 'chainBolt'])],
      arms:    [P('Braços Múltiplos', ['punch', 'elementalBolt']), P('Mãos de Luz', ['elementalTouch', 'elementalBolt', 'lifePulse']), P('Asas Seráficas', ['wingBuffet', 'elementalBolt']),
                P('Braços Dourados', ['punch', 'bladeArm', 'shieldBash']), P('Mãos Sábias', ['elementalBolt', 'spectralOrb', 'lifePulse'])],
      legs:    [P('Base Flutuante', ['fortify', 'elementalTrail', 'energyGift']), P('Pedestal', ['stomp', 'fortify', 'stoneWall']), P('Túnica Esvoaçante', ['agileRetreat', 'elementalTrail', 'rejuvenate']),
                P('Pernas Titânicas', ['crushingLeap', 'stomp', 'rootSnare']), P('Cauda de Cometa', ['elementalTrail', 'charge'])],
      special: [S('Cálice das Marés', 'water'), S('Coroa de Raios', 'electric'), S('Halo Solar', 'fire'), S('Orbe Terrestre', 'earth')],
    },
  },

  aberration: {
    name: 'Aberração', plural: 'Aberrações', rarity: 'uncommon', docility: 0.30,
    desc: 'Criaturas deformadas: muita vida e força, lentas e imprevisíveis.',
    stats: { hp: 1.35, enRegen: 0.9, castSpd: 0.9, atkSpd: 0.9, moveSpd: 0.8, str: 1.2, elem: 1.1, crit: 0.9 },
    sizeBias: 1.2, baseWeight: 110, floats: false,
    traitWeights: { aggressive: 4, reckless: 3, agitated: 3, vengeful: 2, stubborn: 1, strategist: 1, defensive: 1, cowardly: 1, caretaker: 0.5, protector: 0.5 },
    palette: { hues: [290, 320, 90, 150, 10, 270], sat: [0.35, 0.6], light: [0.4, 0.55], tint: 0.25 },
    suffix: ['aberro', 'muta', 'gosma', 'tacle', 'olho', 'cria'],
    parts: {
      body:    [P('Massa Pulsante', ['regeneration', 'thorns']), P('Corpo de Aranha', ['disruptor', 'agility']), P('Corpo de Verme', ['unstable', 'hotBlood']),
                P('Corpo de Gosma', ['healingAura', 'slippery']), P('Olho Gigante', ['keenEyes', 'unstable'])],
      head:    [P('Olhos Múltiplos', ['hypnoGaze', 'mindBeam', 'blindingFlash']), P('Bocarra', ['fierceBite', 'drain', 'taunt']), P('Pedúnculos Oculares', ['quillVolley', 'hypnoGaze', 'markPrey']),
                P('Cabeça Bulbosa', ['drain', 'telekinesis', 'rejuvenate']), P('Mandíbulas Laterais', ['fierceBite', 'quillVolley', 'frenzy'])],
      arms:    [P('Tentáculos', ['tentacleLash', 'whip', 'lifePulse']), P('Pinças', ['claw', 'punch', 'shieldBash']), P('Braços Desiguais', ['punch', 'tentacleLash']),
                P('Ferrões', ['sting', 'tentacleLash']), P('Garras Tortas', ['claw', 'bladeArm'])],
      legs:    [P('Base de Tentáculos', ['grabThrow', 'whirl', 'hook', 'guardAlly']), P('Patas de Aranha', ['crushingLeap', 'ambush', 'trap']), P('Corpo Rastejante', ['elementalTrail', 'stomp', 'rootSnare', 'sanctuary']),
                P('Pernas Dobradas', ['charge', 'crushingLeap']), P('Cauda Serrilhada', ['tailSwipe', 'whirl', 'counterStance'])],
      special: [S('Bolsas de Muco', 'water'), S('Nódulos Elétricos', 'electric'), S('Glândulas de Fogo', 'fire'), S('Crostas Minerais', 'earth')],
    },
  },

  elemental: {
    name: 'Elemental', plural: 'Elementais', rarity: 'uncommon', docility: 0.28,
    desc: 'Energia pura: Elemento altíssimo e recarga de energia rápida.',
    stats: { enRegen: 1.35, castSpd: 1.2, atkSpd: 0.85, moveSpd: 0.9, str: 0.8, elem: 1.4, edef: 1.3, crit: 0.9 },
    sizeBias: 1.05, baseWeight: 90, floats: true,
    traitWeights: { strategist: 3, patient: 3, stubborn: 2, aggressive: 2, agitated: 2, defensive: 2, protector: 1, caretaker: 1, cowardly: 1 },
    palette: { hues: [0], sat: [0.55, 0.8], light: [0.45, 0.6], tint: 0.9 },
    suffix: ['golem', 'núcleo', 'crista', 'orbe', 'mente', 'essa'],
    parts: {
      body:    [P('Núcleo Orbital', ['elementalAura', 'conduit']), P('Corpo de Golem', ['shell', 'heavyBody']), P('Corpo de Vórtice', ['disruptor', 'adaptive']),
                P('Monólito', ['divinePresence', 'ironWill']), P('Aglomerado de Cristais', ['unstable', 'predator'])],
      head:    [P('Cabeça Cristal', ['mindBeam', 'meteor', 'chainBolt', 'barrier']), P('Chama Viva', ['breath', 'elementalStorm', 'detonate']), P('Olhos Brilhantes', ['jet', 'telekinesis', 'snipe']),
                P('Cabeça Bruta', ['headbutt', 'roar', 'taunt']), P('Coroa Rúnica', ['elementalStorm', 'meteor', 'vortex'])],
      arms:    [P('Punhos Flutuantes', ['punch', 'pebbleToss']), P('Braços de Energia', ['elementalBolt', 'elementalTouch', 'lifePulse']), P('Lâminas Cristalinas', ['bladeArm', 'elementalBolt']),
                P('Braços de Pedra', ['punch', 'pebbleToss', 'shieldBash']), P('Tentáculos Elementais', ['whip', 'elementalTouch'])],
      legs:    [P('Base Rodopiante', ['whirl', 'elementalTrail', 'mirror']), P('Pernas de Pedra', ['stomp', 'fortify', 'stoneWall']), P('Fragmentos Flutuantes', ['agileRetreat', 'elementalTrail', 'energyGift']),
                P('Cauda de Energia', ['elementalTrail', 'charge', 'reflexes']), P('Base Sólida', ['fortify', 'stomp', 'sanctuary'])],
      special: [S('Essência Aquática', 'water'), S('Essência Voltaica', 'electric'), S('Essência Ígnea', 'fire'), S('Essência Telúrica', 'earth')],
    },
  },

  humanoid: {
    name: 'Humanoide', plural: 'Humanoides', rarity: 'uncommon', docility: 0.38,
    desc: 'Versáteis e equilibrados, com boa velocidade de conjuração.',
    stats: { enRegen: 1.05, castSpd: 1.2 },
    sizeBias: 1.0, baseWeight: 60, floats: false,
    traitWeights: { aggressive: 2, defensive: 2, agitated: 2, caretaker: 2, cowardly: 2, strategist: 2, protector: 2, leader: 2, hunter: 2, stubborn: 2, vengeful: 2, loner: 2, trickster: 2, patient: 2, reckless: 2, resilient: 2 },
    palette: { hues: [25, 30, 100, 200, 0, 280], sat: [0.25, 0.55], light: [0.45, 0.65], tint: 0.15 },
    suffix: ['monge', 'guerro', 'blin', 'xamã', 'bruto', 'dante'],
    parts: {
      body:    [P('Corpo de Aventureiro', ['healingAura', 'conduit']), P('Corpo de Anão', ['ironWill', 'guardian']), P('Corpo de Ogro', ['hotBlood', 'braveHeart']),
                P('Corpo de Goblin', ['scavenger', 'disruptor']), P('Corpo de Centauro', ['keenEyes', 'sniper'])],
      head:    [P('Capuz Místico', ['healingLight', 'telekinesis', 'barrier']), P('Elmo com Chifres', ['headbutt', 'warCry', 'taunt']), P('Máscara Tribal', ['roar', 'terror', 'snipe']),
                P('Cabeça de Sábio', ['soothingSong', 'blessing', 'energyGift']), P('Faixa de Lutador', ['warCry', 'sonicScream', 'flurry'])],
      arms:    [P('Punhos Enfaixados', ['punch', 'pebbleToss']), P('Braços com Lâminas', ['bladeArm', 'claw']), P('Mãos Místicas', ['elementalBolt', 'elementalTouch', 'lifePulse']),
                P('Braços Fortes', ['punch', 'whip', 'shieldBash']), P('Mãos Ágeis', ['pebbleToss', 'bladeArm'])],
      legs:    [P('Pernas de Corredor', ['charge', 'agileRetreat', 'hook']), P('Pernas de Lutador', ['crushingLeap', 'whirl', 'counterStance']), P('Pés Leves', ['ambush', 'shadowStep', 'trap']),
                P('Pernas Firmes', ['fortify', 'stomp', 'guardAlly']), P('Botas Pesadas', ['stomp', 'grabThrow', 'stoneWall'])],
      special: [S('Amuleto das Águas', 'water'), S('Luvas Voltaicas', 'electric'), S('Tatuagens Ígneas', 'fire'), S('Braceletes de Pedra', 'earth')],
    },
  },

  mythic: {
    name: 'Criatura Mítica', plural: 'Criaturas Míticas', rarity: 'rare', docility: 0.15,
    desc: 'Lendas vivas: fortes, grandes e pesadas. Raras e difíceis de docilizar.',
    stats: { hp: 1.25, enRegen: 1.1, castSpd: 1.1, atkSpd: 1.05, moveSpd: 1.1, str: 1.25, elem: 1.25, def: 1.2, edef: 1.2, crit: 1.2 },
    // Exemplo literal do documento: teto de Defesa 50% e +0,25% por nível
    statOverrides: { def: { cap: 0.5, growth: 0.0025 } },
    sizeBias: 1.25, baseWeight: 150, floats: false,
    traitWeights: { protector: 3, aggressive: 3, leader: 3, resilient: 2, strategist: 2, defensive: 2, vengeful: 1, caretaker: 1, agitated: 1, cowardly: 0.5 },
    palette: { hues: [0, 45, 210, 280, 130, 20], sat: [0.5, 0.75], light: [0.45, 0.6], tint: 0.3 },
    suffix: ['dragão', 'grifo', 'mera', 'fênix', 'hidra', 'córnio'],
    parts: {
      body:    [P('Corpo de Dragão', ['thickHide', 'heavyBody']), P('Corpo de Grifo', ['keenEyes', 'sixthSense']), P('Corpo de Unicórnio', ['divinePresence', 'regeneration']),
                P('Corpo de Quimera', ['unstable', 'disruptor']), P('Corpo de Fênix', ['hotBlood', 'predator', 'healingAura'])],
      head:    [P('Cabeça de Dragão', ['breath', 'fierceBite', 'taunt']), P('Cabeça de Águia', ['drillPeck', 'sonicScream', 'snipe']), P('Chifre de Unicórnio', ['healingLight', 'telekinesis', 'sanctuary']),
                P('Três Cabeças', ['breath', 'quillVolley', 'chainBolt']), P('Cabeça de Leão Alado', ['roar', 'fierceBite', 'mercyStrike'])],
      arms:    [P('Asas de Dragão', ['wingBuffet', 'claw']), P('Asas Emplumadas', ['wingBuffet', 'elementalBolt']), P('Garras Majestosas', ['claw', 'bladeArm']),
                P('Cascos', ['punch', 'wingBuffet', 'shieldBash']), P('Asas Rúnicas', ['elementalBolt', 'elementalTouch', 'lifePulse'])],
      legs:    [P('Patas de Dragão', ['crushingLeap', 'stomp', 'guardAlly']), P('Patas de Leão', ['charge', 'crushingLeap']), P('Cauda de Serpente', ['tailSwipe', 'grabThrow', 'hook']),
                P('Cauda de Fênix', ['elementalTrail', 'swoop', 'rejuvenate']), P('Cascos Galopantes', ['charge', 'stomp'])],
      special: [S('Pérola do Oceano', 'water'), S('Chifres de Tempestade', 'electric'), S('Coração de Magma', 'fire'), S('Escamas de Montanha', 'earth')],
    },
  },
};
const FAMILY_IDS = Object.keys(FAMILIES);
const PART_SLOTS = ['body', 'head', 'arms', 'legs', 'special'];
const PART_SLOT_NAMES = { body: 'Corpo', head: 'Cabeça', arms: 'Braços', legs: 'Pernas/Cauda', special: 'Parte especial' };
// Qual habilidade cada parte define
const SLOT_ABILITY = { arms: 'basic', body: 'passive', head: 'special1', legs: 'special2' };

// Teto/crescimento/base efetivos de um atributo para uma família
function familyStatDef(familyId, key) {
  const d = STAT_DEFS[key];
  const fam = FAMILIES[familyId];
  const m = (fam.stats && fam.stats[key]) || 1;
  let base = d.base * m, growth = d.growth * m, cap = d.cap * m;
  if (d.hardMax) cap = Math.min(cap, d.hardMax);
  const ov = fam.statOverrides && fam.statOverrides[key];
  if (ov) {
    if (ov.cap != null) cap = ov.cap;
    if (ov.growth != null) growth = ov.growth;
    if (ov.base != null) base = ov.base;
  }
  const lo = base * (1 - d.spread);
  const hiRaw = base * (1 + d.spread);
  const maxBase = cap - growth * MAX_LEVEL; // garante o teto no nível 100
  const hi = Math.max(lo, Math.min(hiRaw, maxBase));
  return { base, growth, cap, lo, hi, maxBase };
}
