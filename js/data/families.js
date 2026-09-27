'use strict';
// =============================================================
// Famílias (biologias) de monstros e atributos.
// Cada família tem 5 corpos, 5 cabeças, 5 braços, 5 pernas/caudas
// e 4 partes especiais (que definem o elemento). O CORPO é a base do
// monstro (ex.: peixe, enguia, polvo, tubarão, baleia) — cada um tem
// silhueta e esqueleto próprios (js/models/). As partes definem
// quais habilidades o monstro pode ter:
//   braços -> ataque básico | corpo -> passiva
//   cabeça -> especial 1    | pernas/cauda -> especial 2
// Cada parte oferece um "leque" (pool) de habilidades; a habilidade
// final é sorteada — mesma biologia pode gerar habilidades diferentes.
// =============================================================

// ---------- Atributos ----------
// Valor no nível L = base + crescimento * (L - 1), nunca acima do teto.
// A base de nível 1 é sorteada em [base*(1-spread), teto - crescimento*100]
// => ex. do documento: teto 50% e +0,25%/nível => nível 1 no máx. 25%.
const STAT_DEFS = {
  hp:      { name: 'Vida',                     short: 'VIDA', base: 100,  spread: 0.18, growth: 8,      cap: 1150, fmt: 'int' },
  enRegen: { name: 'Energia por segundo',      short: 'EN/S', base: 10,   spread: 0.22, growth: 0.06,   cap: 20,   fmt: 'dec1' },
  castSpd: { name: 'Velocidade de conjuração', short: 'CONJ', base: 0.10, spread: 0.9,  growth: 0.002,  cap: 0.5,  fmt: 'pct', hardMax: 0.6 },
  atkSpd:  { name: 'Velocidade de ataque',     short: 'ATQ/S',base: 0.9,  spread: 0.22, growth: 0.004,  cap: 1.6,  fmt: 'dec2' },
  moveSpd: { name: 'Velocidade de movimento',  short: 'MOV',  base: 55,   spread: 0.18, growth: 0.12,   cap: 95,   fmt: 'int' },
  elem:    { name: 'Elemento',                 short: 'ELEM', base: 14,   spread: 0.22, growth: 1.0,    cap: 130,  fmt: 'int' },
  str:     { name: 'Força',                    short: 'FOR',  base: 14,   spread: 0.22, growth: 1.0,    cap: 130,  fmt: 'int' },
  def:     { name: 'Defesa',                   short: 'DEF',  base: 0.12, spread: 0.4,  growth: 0.002,  cap: 0.45, fmt: 'pct', hardMax: 0.6 },
  edef:    { name: 'Defesa elemental',         short: 'DEF.E',base: 0.12, spread: 0.4,  growth: 0.002,  cap: 0.45, fmt: 'pct', hardMax: 0.6 },
  crit:    { name: 'Criticidade',              short: 'CRIT', base: 0.06, spread: 0.4,  growth: 0.0008, cap: 0.3,  fmt: 'pct', hardMax: 0.45 },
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

const RARITY = {
  common:    { name: 'Comum',    color: '#b8c4cc' },
  uncommon:  { name: 'Incomum',  color: '#5fd4c4' },
  rare:      { name: 'Rara',     color: '#c08bff' },
  legendary: { name: 'Lendária', color: '#ffcc4d' },
};

// Helpers para declarar partes
const P = (name, pool) => ({ name, pool });
const S = (name, element) => ({ name, element });

const FAMILIES = {
  fish: {
    name: 'Peixe', plural: 'Peixes', rarity: 'common', docility: 0.50,
    desc: 'Nadadores ágeis. Nadam mais rápido em zonas de água.',
    stats: { hp: 0.9, enRegen: 1.1, atkSpd: 1.1, moveSpd: 1.15, elem: 1.15, str: 0.9, def: 0.8, edef: 1.1 },
    sizeBias: 0.95, baseWeight: 30, floats: true,
    traitWeights: { agitated: 3, defensive: 3, cowardly: 2, aggressive: 2, strategist: 1, caretaker: 1, protector: 1 },
    palette: { hues: [190, 200, 170, 25, 330, 45, 210], sat: [0.5, 0.75], light: [0.45, 0.6], tint: 0.35 },
    suffix: ['guelra', 'barbo', 'peixe', 'nado', 'bagre', 'lingo', 'scama', 'dume'],
    parts: {
      body:    [P('Corpo de Peixe', ['agility', 'adaptive']), P('Corpo de Enguia', ['slippery', 'conduit']), P('Corpo de Polvo', ['regeneration', 'adaptive']),
                P('Corpo de Tubarão', ['hunter', 'thorns']), P('Corpo de Baleia', ['heavyBody', 'thickHide'])],
      head:    [P('Cabeça Bocuda', ['fierceBite', 'jet']), P('Cabeça Lanterna', ['hypnoGaze', 'mindBeam']), P('Cabeça Serrilhada', ['headbutt', 'fierceBite']),
                P('Cabeça Bigoduda', ['breath', 'elementalStorm']), P('Cabeça Martelo', ['headbutt', 'sonicScream'])],
      arms:    [P('Nadadeiras Curtas', ['finSlap', 'elementalTouch']), P('Nadadeiras-Asa', ['finSlap', 'elementalBolt']), P('Nadadeiras Espinhosas', ['sting', 'finSlap']),
                P('Nadadeiras Véu', ['elementalBolt', 'elementalTouch']), P('Nadadeiras-Lâmina', ['bladeArm', 'sting'])],
      legs:    [P('Cauda Bifurcada', ['dive', 'charge']), P('Cauda Leque', ['tailSwipe', 'agileRetreat']), P('Cauda Chicote', ['whirl', 'tailSwipe']),
                P('Cauda Dupla', ['elementalTrail', 'dive']), P('Cauda Remo', ['dive', 'stomp'])],
      special: [S('Barbatana de Bolhas', 'water'), S('Antenas Voltaicas', 'electric'), S('Crista Flamejante', 'fire'), S('Placas de Rocha', 'earth')],
    },
  },

  bird: {
    name: 'Ave', plural: 'Aves', rarity: 'common', docility: 0.50,
    desc: 'Muito rápidas e com alta criticidade, mas frágeis.',
    stats: { hp: 0.8, enRegen: 1.1, atkSpd: 1.2, moveSpd: 1.35, str: 0.95, def: 0.7, edef: 0.9, crit: 1.4 },
    sizeBias: 0.85, baseWeight: 12, floats: false,
    traitWeights: { cowardly: 3, agitated: 3, aggressive: 2, strategist: 2, defensive: 1, caretaker: 1, protector: 1 },
    palette: { hues: [0, 30, 50, 200, 280, 120, 210, 340], sat: [0.45, 0.75], light: [0.45, 0.62], tint: 0.3 },
    suffix: ['bico', 'pena', 'asa', 'piu', 'garça', 'gavi', 'ruja', 'falco'],
    parts: {
      body:    [P('Corpo de Pássaro', ['agility', 'lightFrame']), P('Corpo de Pinguim', ['thickHide', 'slippery']), P('Corpo de Avestruz', ['heavyBody', 'hotBlood']),
                P('Corpo de Águia', ['keenEyes', 'hunter']), P('Corpo de Beija-flor', ['lightFrame', 'conduit'])],
      head:    [P('Bico Curto', ['sonicScream', 'jet']), P('Bico Adunco', ['drillPeck', 'fierceBite']), P('Bico Longo', ['drillPeck', 'jet']),
                P('Cabeça Crista', ['sonicScream', 'warCry']), P('Cabeça de Coruja', ['hypnoGaze', 'mindBeam'])],
      arms:    [P('Asas Pequenas', ['peck', 'wingBuffet']), P('Asas Largas', ['wingBuffet', 'elementalBolt']), P('Asas-Lâmina', ['bladeArm', 'wingBuffet']),
                P('Asas Plumadas', ['elementalBolt', 'peck']), P('Asas de Rapina', ['claw', 'peck'])],
      legs:    [P('Garras de Rapina', ['swoop', 'grabThrow']), P('Pernas Longas', ['charge', 'agileRetreat']), P('Cauda em Leque', ['elementalTrail', 'agileRetreat']),
                P('Patas Palmadas', ['dive', 'swoop']), P('Cauda de Fita', ['swoop', 'whirl'])],
      special: [S('Plumas Gotejantes', 'water'), S('Crista Relampejante', 'electric'), S('Penas de Brasa', 'fire'), S('Plumagem de Pedra', 'earth')],
    },
  },

  reptile: {
    name: 'Réptil', plural: 'Répteis', rarity: 'common', docility: 0.45,
    desc: 'Resistentes e com muita defesa, porém lentos.',
    stats: { hp: 1.2, enRegen: 0.9, atkSpd: 0.9, moveSpd: 0.85, str: 1.1, elem: 0.95, def: 1.4, crit: 0.8 },
    sizeBias: 1.1, baseWeight: 80, floats: false,
    traitWeights: { defensive: 4, aggressive: 2, protector: 2, strategist: 1, agitated: 1, caretaker: 1, cowardly: 1 },
    palette: { hues: [100, 80, 140, 30, 160, 60], sat: [0.35, 0.6], light: [0.38, 0.52], tint: 0.3 },
    suffix: ['garto', 'sauro', 'cobra', 'casco', 'draco', 'caré', 'guana'],
    parts: {
      body:    [P('Corpo de Lagarto', ['agility', 'regeneration']), P('Corpo de Tartaruga', ['shell', 'heavyBody']), P('Corpo de Serpente', ['slippery', 'hunter']),
                P('Corpo de Crocodilo', ['thickHide', 'ironWill']), P('Corpo de Dinossauro', ['heavyBody', 'hotBlood'])],
      head:    [P('Focinho de Lagarto', ['fierceBite', 'breath']), P('Mandíbula de Crocodilo', ['fierceBite', 'headbutt']), P('Gola de Babados', ['roar', 'breath']),
                P('Cabeça Chifruda', ['headbutt', 'roar']), P('Capuz de Naja', ['hypnoGaze', 'jet'])],
      arms:    [P('Garras Curtas', ['claw', 'punch']), P('Patas Escamosas', ['claw', 'elementalTouch']), P('Braços Espinhosos', ['sting', 'claw']),
                P('Garras Largas', ['claw', 'bladeArm']), P('Membros Atarracados', ['punch', 'pebbleToss'])],
      legs:    [P('Cauda Grossa', ['tailSwipe', 'fortify']), P('Cauda de Clava', ['tailSwipe', 'stomp']), P('Cauda Espinhosa', ['whirl', 'tailSwipe']),
                P('Pernas Robustas', ['crushingLeap', 'charge']), P('Corpo Enrolado', ['grabThrow', 'fortify'])],
      special: [S('Vela Aquática', 'water'), S('Espinhos Condutores', 'electric'), S('Chifres de Magma', 'fire'), S('Placas de Granito', 'earth')],
    },
  },

  canine: {
    name: 'Canino', plural: 'Caninos', rarity: 'common', docility: 0.45,
    desc: 'Equilibrados, rápidos e fortes. Lutam bem em matilha.',
    stats: { atkSpd: 1.25, moveSpd: 1.2, str: 1.15, elem: 0.85, def: 0.9, edef: 0.9, crit: 1.1 },
    sizeBias: 1.0, baseWeight: 40, floats: false,
    traitWeights: { aggressive: 3, protector: 3, agitated: 2, defensive: 1, caretaker: 1, strategist: 1, cowardly: 1 },
    palette: { hues: [25, 30, 35, 210, 0, 45], sat: [0.2, 0.55], light: [0.4, 0.6], tint: 0.3 },
    suffix: ['lobo', 'uivo', 'faro', 'cão', 'raposo', 'lupo', 'stim'],
    parts: {
      body:    [P('Corpo de Lobo', ['agility', 'braveHeart']), P('Corpo de Buldogue', ['heavyBody', 'ironWill']), P('Corpo de Galgo', ['lightFrame', 'hunter']),
                P('Corpo Felpudo', ['thickHide', 'scavenger']), P('Corpo de Lobisomem', ['hotBlood', 'regeneration'])],
      head:    [P('Focinho de Lobo', ['fierceBite', 'warCry']), P('Orelhas de Raposa', ['duplicate', 'breath']), P('Cabeça de Buldogue', ['fierceBite', 'headbutt']),
                P('Juba de Hiena', ['roar', 'fierceBite']), P('Focinho Farejador', ['breath', 'warCry'])],
      arms:    [P('Patas Dianteiras', ['claw', 'punch']), P('Garras Afiadas', ['claw', 'bladeArm']), P('Patas Largas', ['punch', 'claw']),
                P('Patas Ágeis', ['claw', 'elementalTouch']), P('Patas com Esporões', ['sting', 'claw'])],
      legs:    [P('Pernas de Corrida', ['charge', 'agileRetreat']), P('Cauda Felpuda', ['elementalTrail', 'tailSwipe']), P('Patas Traseiras Fortes', ['crushingLeap', 'charge']),
                P('Cauda de Raposa', ['ambush', 'charge']), P('Cauda Curta', ['stomp', 'charge'])],
      special: [S('Pelagem Orvalhada', 'water'), S('Pelos Estáticos', 'electric'), S('Juba Flamejante', 'fire'), S('Couraça de Barro', 'earth')],
    },
  },

  feline: {
    name: 'Felino', plural: 'Felinos', rarity: 'common', docility: 0.40,
    desc: 'Caçadores letais: muito críticos e velozes, mas pouco resistentes.',
    stats: { hp: 0.9, atkSpd: 1.3, moveSpd: 1.3, str: 1.1, elem: 0.9, def: 0.8, edef: 0.85, crit: 1.6 },
    sizeBias: 0.95, baseWeight: 35, floats: false,
    traitWeights: { aggressive: 3, agitated: 3, strategist: 2, cowardly: 1, defensive: 1, caretaker: 1, protector: 1 },
    palette: { hues: [35, 30, 45, 260, 0, 20], sat: [0.3, 0.65], light: [0.38, 0.6], tint: 0.3 },
    suffix: ['gato', 'miau', 'felis', 'lince', 'tera', 'leo', 'onça'],
    parts: {
      body:    [P('Corpo de Gato', ['agility', 'keenEyes']), P('Corpo de Leão', ['braveHeart', 'heavyBody']), P('Corpo de Guepardo', ['lightFrame', 'hunter']),
                P('Corpo de Esfinge', ['ironWill', 'elementalAura']), P('Corpo de Gatuno', ['slippery', 'hotBlood'])],
      head:    [P('Cabeça de Pantera', ['fierceBite', 'hypnoGaze']), P('Juba de Leão', ['roar', 'fierceBite']), P('Orelhas de Lince', ['duplicate', 'fierceBite']),
                P('Presas de Sabre', ['fierceBite', 'headbutt']), P('Olhos Místicos', ['hypnoGaze', 'mindBeam'])],
      arms:    [P('Garras Retráteis', ['claw', 'bladeArm']), P('Patas Macias', ['claw', 'punch']), P('Garras de Sabre', ['bladeArm', 'claw']),
                P('Patas Listradas', ['claw', 'elementalTouch']), P('Garras Místicas', ['elementalBolt', 'claw'])],
      legs:    [P('Pernas Saltadoras', ['crushingLeap', 'ambush']), P('Cauda Longa', ['whirl', 'tailSwipe']), P('Patas Silenciosas', ['ambush', 'shadowStep']),
                P('Cauda Felpuda', ['agileRetreat', 'ambush']), P('Pernas Potentes', ['charge', 'crushingLeap'])],
      special: [S('Pelagem Aquática', 'water'), S('Juba Elétrica', 'electric'), S('Manchas Ígneas', 'fire'), S('Manchas de Pedra', 'earth')],
    },
  },

  ghost: {
    name: 'Fantasma', plural: 'Fantasmas', rarity: 'uncommon', docility: 0.30,
    desc: 'Etéreos: muito Elemento e Defesa Elemental, pouca força física.',
    stats: { hp: 0.8, enRegen: 1.2, castSpd: 1.4, str: 0.6, elem: 1.35, def: 0.6, edef: 1.4 },
    sizeBias: 0.95, baseWeight: 5, floats: true,
    traitWeights: { cowardly: 3, strategist: 3, agitated: 2, defensive: 1, caretaker: 1, aggressive: 1, protector: 1 },
    palette: { hues: [260, 200, 180, 290, 230], sat: [0.25, 0.5], light: [0.7, 0.85], tint: 0.2 },
    suffix: ['sombro', 'spectro', 'tasma', 'alma', 'vulto', 'eco'],
    parts: {
      body:    [P('Corpo de Lençol', ['ethereal', 'slippery']), P('Corpo de Névoa', ['ethereal', 'regeneration']), P('Armadura Vazia', ['shell', 'ironWill']),
                P('Corpo de Esqueleto', ['thorns', 'lightFrame']), P('Espectro Serpente', ['elementalAura', 'conduit'])],
      head:    [P('Máscara Sorridente', ['hypnoGaze', 'curse']), P('Crânio', ['curse', 'drain']), P('Cabeça Lanterna', ['mindBeam', 'elementalStorm']),
                P('Capuz Vazio', ['drain', 'duplicate']), P('Olho Único', ['mindBeam', 'telekinesis'])],
      arms:    [P('Mãos Etéreas', ['spectralOrb', 'elementalTouch']), P('Correntes', ['chainLash', 'spectralOrb']), P('Garras Sombrias', ['claw', 'spectralOrb']),
                P('Braços de Névoa', ['elementalTouch', 'spectralOrb']), P('Mãos Esqueléticas', ['chainLash', 'claw'])],
      legs:    [P('Cauda Espiralada', ['shadowStep', 'agileRetreat']), P('Rastro de Névoa', ['elementalTrail', 'shadowStep']), P('Base Flutuante', ['ambush', 'agileRetreat']),
                P('Correntes Arrastadas', ['grabThrow', 'whirl']), P('Véu Rasgado', ['shadowStep', 'ambush'])],
      special: [S('Lágrimas Fantasmas', 'water'), S('Aura Estática', 'electric'), S('Fogo-Fátuo', 'fire'), S('Poeira Tumular', 'earth')],
    },
  },

  god: {
    name: 'Deus', plural: 'Deuses', rarity: 'legendary', docility: 0.08,
    desc: 'Seres divinos raríssimos, fortes em tudo. Muito difíceis de docilizar.',
    stats: { hp: 1.3, enRegen: 1.2, castSpd: 1.3, str: 1.2, elem: 1.3, def: 1.2, edef: 1.3, crit: 1.2 },
    sizeBias: 1.2, baseWeight: 120, floats: true,
    traitWeights: { caretaker: 3, strategist: 3, protector: 3, defensive: 1, aggressive: 1, agitated: 1, cowardly: 0 },
    palette: { hues: [45, 40, 50, 200, 280], sat: [0.5, 0.8], light: [0.6, 0.75], tint: 0.25 },
    suffix: ['deus', 'divo', 'numen', 'sacro', 'leste', 'dolo'],
    parts: {
      body:    [P('Corpo Divino', ['divinePresence', 'regeneration']), P('Corpo de Colosso', ['heavyBody', 'thickHide']), P('Corpo Seráfico', ['divinePresence', 'elementalAura']),
                P('Árvore Sagrada', ['regeneration', 'ironWill']), P('Corpo Estelar', ['conduit', 'adaptive'])],
      head:    [P('Coroa Solar', ['healingLight', 'blessing']), P('Máscara Divina', ['meteor', 'telekinesis']), P('Três Faces', ['soothingSong', 'hypnoGaze']),
                P('Cabeça com Auréola', ['blessing', 'healingLight']), P('Olhar Onisciente', ['meteor', 'mindBeam'])],
      arms:    [P('Braços Múltiplos', ['punch', 'elementalBolt']), P('Mãos de Luz', ['elementalTouch', 'elementalBolt']), P('Asas Seráficas', ['wingBuffet', 'elementalBolt']),
                P('Braços Dourados', ['punch', 'bladeArm']), P('Mãos Sábias', ['elementalBolt', 'spectralOrb'])],
      legs:    [P('Base Flutuante', ['fortify', 'elementalTrail']), P('Pedestal', ['stomp', 'fortify']), P('Túnica Esvoaçante', ['agileRetreat', 'elementalTrail']),
                P('Pernas Titânicas', ['crushingLeap', 'stomp']), P('Cauda de Cometa', ['elementalTrail', 'charge'])],
      special: [S('Cálice das Marés', 'water'), S('Coroa de Raios', 'electric'), S('Halo Solar', 'fire'), S('Orbe Terrestre', 'earth')],
    },
  },

  aberration: {
    name: 'Aberração', plural: 'Aberrações', rarity: 'uncommon', docility: 0.30,
    desc: 'Criaturas deformadas: muita vida e força, lentas e imprevisíveis.',
    stats: { hp: 1.35, enRegen: 0.9, castSpd: 0.9, atkSpd: 0.9, moveSpd: 0.8, str: 1.2, elem: 1.1, crit: 0.9 },
    sizeBias: 1.2, baseWeight: 110, floats: false,
    traitWeights: { aggressive: 4, agitated: 3, strategist: 1, defensive: 1, cowardly: 1, caretaker: 0.5, protector: 0.5 },
    palette: { hues: [290, 320, 90, 150, 10, 270], sat: [0.35, 0.6], light: [0.4, 0.55], tint: 0.25 },
    suffix: ['aberro', 'muta', 'gosma', 'tacle', 'olho', 'cria'],
    parts: {
      body:    [P('Massa Pulsante', ['regeneration', 'unstable']), P('Corpo de Aranha', ['hunter', 'agility']), P('Corpo de Verme', ['shell', 'heavyBody']),
                P('Corpo de Gosma', ['slippery', 'regeneration']), P('Olho Gigante', ['keenEyes', 'unstable'])],
      head:    [P('Olhos Múltiplos', ['hypnoGaze', 'mindBeam']), P('Bocarra', ['fierceBite', 'drain']), P('Pedúnculos Oculares', ['quillVolley', 'hypnoGaze']),
                P('Cabeça Bulbosa', ['drain', 'telekinesis']), P('Mandíbulas Laterais', ['fierceBite', 'quillVolley'])],
      arms:    [P('Tentáculos', ['tentacleLash', 'whip']), P('Pinças', ['claw', 'punch']), P('Braços Desiguais', ['punch', 'tentacleLash']),
                P('Ferrões', ['sting', 'tentacleLash']), P('Garras Tortas', ['claw', 'bladeArm'])],
      legs:    [P('Base de Tentáculos', ['grabThrow', 'whirl']), P('Patas de Aranha', ['crushingLeap', 'ambush']), P('Corpo Rastejante', ['elementalTrail', 'stomp']),
                P('Pernas Dobradas', ['charge', 'crushingLeap']), P('Cauda Serrilhada', ['tailSwipe', 'whirl'])],
      special: [S('Bolsas de Muco', 'water'), S('Nódulos Elétricos', 'electric'), S('Glândulas de Fogo', 'fire'), S('Crostas Minerais', 'earth')],
    },
  },

  elemental: {
    name: 'Elemental', plural: 'Elementais', rarity: 'uncommon', docility: 0.28,
    desc: 'Energia pura: Elemento altíssimo e recarga de energia rápida.',
    stats: { enRegen: 1.35, castSpd: 1.2, atkSpd: 0.85, moveSpd: 0.9, str: 0.8, elem: 1.4, edef: 1.3, crit: 0.9 },
    sizeBias: 1.05, baseWeight: 90, floats: true,
    traitWeights: { strategist: 3, aggressive: 2, agitated: 2, defensive: 2, protector: 1, caretaker: 1, cowardly: 1 },
    palette: { hues: [0], sat: [0.55, 0.8], light: [0.45, 0.6], tint: 0.9 },
    suffix: ['golem', 'núcleo', 'crista', 'orbe', 'mente', 'essa'],
    parts: {
      body:    [P('Núcleo Orbital', ['elementalAura', 'conduit']), P('Corpo de Golem', ['shell', 'heavyBody']), P('Corpo de Vórtice', ['agility', 'adaptive']),
                P('Monólito', ['ironWill', 'thickHide']), P('Aglomerado de Cristais', ['thorns', 'elementalAura'])],
      head:    [P('Cabeça Cristal', ['mindBeam', 'meteor']), P('Chama Viva', ['breath', 'elementalStorm']), P('Olhos Brilhantes', ['jet', 'telekinesis']),
                P('Cabeça Bruta', ['headbutt', 'roar']), P('Coroa Rúnica', ['elementalStorm', 'meteor'])],
      arms:    [P('Punhos Flutuantes', ['punch', 'pebbleToss']), P('Braços de Energia', ['elementalBolt', 'elementalTouch']), P('Lâminas Cristalinas', ['bladeArm', 'elementalBolt']),
                P('Braços de Pedra', ['punch', 'pebbleToss']), P('Tentáculos Elementais', ['whip', 'elementalTouch'])],
      legs:    [P('Base Rodopiante', ['whirl', 'elementalTrail']), P('Pernas de Pedra', ['stomp', 'fortify']), P('Fragmentos Flutuantes', ['agileRetreat', 'elementalTrail']),
                P('Cauda de Energia', ['elementalTrail', 'charge']), P('Base Sólida', ['fortify', 'stomp'])],
      special: [S('Essência Aquática', 'water'), S('Essência Voltaica', 'electric'), S('Essência Ígnea', 'fire'), S('Essência Telúrica', 'earth')],
    },
  },

  humanoid: {
    name: 'Humanoide', plural: 'Humanoides', rarity: 'uncommon', docility: 0.38,
    desc: 'Versáteis e equilibrados, com boa velocidade de conjuração.',
    stats: { enRegen: 1.05, castSpd: 1.2 },
    sizeBias: 1.0, baseWeight: 60, floats: false,
    traitWeights: { aggressive: 2, defensive: 2, agitated: 2, caretaker: 2, cowardly: 2, strategist: 2, protector: 2 },
    palette: { hues: [25, 30, 100, 200, 0, 280], sat: [0.25, 0.55], light: [0.45, 0.65], tint: 0.15 },
    suffix: ['monge', 'guerro', 'blin', 'xamã', 'bruto', 'dante'],
    parts: {
      body:    [P('Corpo de Aventureiro', ['braveHeart', 'agility']), P('Corpo de Anão', ['ironWill', 'thickHide']), P('Corpo de Ogro', ['heavyBody', 'hotBlood']),
                P('Corpo de Goblin', ['scavenger', 'slippery']), P('Corpo de Centauro', ['agility', 'keenEyes'])],
      head:    [P('Capuz Místico', ['healingLight', 'telekinesis']), P('Elmo com Chifres', ['headbutt', 'warCry']), P('Máscara Tribal', ['roar', 'duplicate']),
                P('Cabeça de Sábio', ['soothingSong', 'blessing']), P('Faixa de Lutador', ['warCry', 'sonicScream'])],
      arms:    [P('Punhos Enfaixados', ['punch', 'pebbleToss']), P('Braços com Lâminas', ['bladeArm', 'claw']), P('Mãos Místicas', ['elementalBolt', 'elementalTouch']),
                P('Braços Fortes', ['punch', 'whip']), P('Mãos Ágeis', ['pebbleToss', 'bladeArm'])],
      legs:    [P('Pernas de Corredor', ['charge', 'agileRetreat']), P('Pernas de Lutador', ['crushingLeap', 'whirl']), P('Pés Leves', ['ambush', 'shadowStep']),
                P('Pernas Firmes', ['fortify', 'stomp']), P('Botas Pesadas', ['stomp', 'grabThrow'])],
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
    traitWeights: { protector: 3, aggressive: 3, strategist: 2, defensive: 2, caretaker: 1, agitated: 1, cowardly: 0.5 },
    palette: { hues: [0, 45, 210, 280, 130, 20], sat: [0.5, 0.75], light: [0.45, 0.6], tint: 0.3 },
    suffix: ['dragão', 'grifo', 'mera', 'fênix', 'hidra', 'córnio'],
    parts: {
      body:    [P('Corpo de Dragão', ['thickHide', 'heavyBody']), P('Corpo de Grifo', ['agility', 'keenEyes']), P('Corpo de Unicórnio', ['regeneration', 'divinePresence']),
                P('Corpo de Quimera', ['unstable', 'braveHeart']), P('Corpo de Fênix', ['regeneration', 'elementalAura'])],
      head:    [P('Cabeça de Dragão', ['breath', 'fierceBite']), P('Cabeça de Águia', ['drillPeck', 'sonicScream']), P('Chifre de Unicórnio', ['healingLight', 'telekinesis']),
                P('Três Cabeças', ['breath', 'quillVolley']), P('Cabeça de Leão Alado', ['roar', 'fierceBite'])],
      arms:    [P('Asas de Dragão', ['wingBuffet', 'claw']), P('Asas Emplumadas', ['wingBuffet', 'elementalBolt']), P('Garras Majestosas', ['claw', 'bladeArm']),
                P('Cascos', ['punch', 'wingBuffet']), P('Asas Rúnicas', ['elementalBolt', 'elementalTouch'])],
      legs:    [P('Patas de Dragão', ['crushingLeap', 'stomp']), P('Patas de Leão', ['charge', 'crushingLeap']), P('Cauda de Serpente', ['tailSwipe', 'grabThrow']),
                P('Cauda de Fênix', ['elementalTrail', 'swoop']), P('Cascos Galopantes', ['charge', 'stomp'])],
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
