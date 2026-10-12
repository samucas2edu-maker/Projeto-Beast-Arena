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
// Laboratório o jogador escolhe qual usar. Os leques ficam nas duas funções
// da raça (RACE_FUNCS: primária e secundária); o Humanoide faz quase tudo.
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
// quanto a vida cresce com o nível (1 no nível 1): valores fixos que precisam valer igual em qualquer nível (dose de
// Toxina, redução de dano fixa) crescem nesta mesma conta, sem depender de Força nem de Elemento
function levelHpScale(level) { const d = STAT_DEFS.hp; return (d.base + d.growth * (Math.max(1, level || 1) - 1)) / d.base; }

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
// (v0.17: +24% / -24%, para planejar a equipe continuar valendo com curas mais fracas; contra chefes vale 1,5x,
//  os mesmos +36% de antes)
const FORMATION = {
  bossMult: 1.5,
  full:    { name: 'Formação Completa', dmg: 0.24, dmgTaken: -0.24, desc: 'Tanque, Suporte e alguém de dano (Atacante, Atirador ou Controlador): +24% de dano e -24% de dano recebido para todos.' },
  partial: { name: 'Formação Parcial', dmg: 0.06, dmgTaken: -0.06, desc: 'Duas das três partes (tanque, suporte, dano): +6% de dano e -6% de dano recebido para todos.' },
};
const DAMAGE_ROLES = ['striker', 'ranged', 'controller'];
function formationOf(roles) {
  const n = (roles.includes('tank') ? 1 : 0) + (roles.includes('support') ? 1 : 0) + (roles.some((r) => DAMAGE_ROLES.includes(r)) ? 1 : 0);
  return n >= 3 ? 'full' : n >= 2 ? 'partial' : null;
}

// ---------- Funções das raças (v0.18) ----------
// Cada raça tem uma função primária e uma secundária (o Humanoide é versátil): os atributos, os leques das partes e
// as versões das habilidades da raça (js/data/racial.js) puxam para elas. A função de cada monstro (ROLES) continua
// saindo da build; a raça diz no que ela é boa (e o que não faz: as fraquezas). roles: as funções de build (ROLES)
// que a função da raça monta (o teste confere que cada raça monta as duas com os próprios leques).
const RACE_FUNCS = {
  buffDebuff:    { name: 'Suporte de buffs e debuffs', roles: ['support'], desc: 'fortalece os aliados e enfraquece os inimigos; conjura e recupera energia muito rápido, mas cura pouco (a cura escala com Elemento)' },
  fixedDot:      { name: 'Dano ao longo do tempo fixo', roles: DAMAGE_ROLES, desc: 'Toxina: dano fixo por dose, que não escala com Força nem Elemento; sem deixar as doses caírem, no fim da luta elas somam muito dano' },
  critShooter:   { name: 'Atirador crítico', roles: ['ranged'], desc: 'dano à distância que depende de golpes críticos' },
  speedSupport:  { name: 'Suporte de velocidade', roles: ['support'], desc: 'acelera o ataque, o movimento e a energia da equipe' },
  shieldFighter: { name: 'Lutador com escudos', roles: ['striker', 'tank'], desc: 'dano moderado e aguenta moderadamente com escudos em si mesmo' },
  poison:        { name: 'Venenos', roles: DAMAGE_ROLES, desc: 'dano ao longo do tempo pela vida ATUAL do alvo, até 5% por segundo (em chefes, 2,5%)' },
  drainFighter:  { name: 'Lutador com roubo de vida', roles: ['striker'], desc: 'dano moderado e aguenta moderadamente roubando vida' },
  stunControl:   { name: 'Controlador de atordoar e silenciar', roles: ['controller'], desc: 'interrompe e trava os inimigos' },
  critAssassin:  { name: 'Assassino crítico', roles: ['striker'], desc: 'derruba alvos com golpes críticos' },
  speedAssassin: { name: 'Assassino de velocidade de ataque', roles: ['striker'], desc: 'muitos golpes por segundo; sofre com a redução de dano fixa dos tanques' },
  dotAssassin:   { name: 'Assassino de dano ao longo do tempo', roles: DAMAGE_ROLES, desc: 'mata com danos ao longo do tempo fortes (Definhar, Praga) e a Colheita' },
  fearControl:   { name: 'Controlador de medo e lentidão', roles: ['controller'], desc: 'apavora (o alvo foge dele) e deixa os inimigos lentos' },
  healer:        { name: 'Curandeiro completo', roles: ['support'], desc: 'cura em grupo e cura de um aliado só' },
  tank:          { name: 'Tanque', roles: ['tank'], desc: 'segura o dano e protege a equipe' },
  tankKiller:    { name: 'Assassino de tanques', roles: DAMAGE_ROLES, desc: 'ignora a Defesa na maior parte das habilidades' },
  mage:          { name: 'Mago', roles: ['ranged', 'controller'], desc: 'dano elemental forte e em área' },
  debuffSupport: { name: 'Suporte de debuffs', roles: ['support', 'controller'], desc: 'enfraquece os inimigos (Defesa Reduzida, Enfraquecido, Cego, marcas)' },
  versatile:     { name: 'Versátil', roles: ['tank', 'support', 'striker', 'ranged', 'controller'], desc: 'tem uma habilidade para quase cada função' },
};

// Helpers para declarar partes (cada parte oferece um leque de habilidades)
const P = (name, pool) => ({ name, pool });
const S = (name, element) => ({ name, element });

const FAMILIES = {
  fish: {
    name: 'Peixe', plural: 'Peixes', rarity: 'common', docility: 0.50,
    // funções da raça (v0.18): primária e secundária (RACE_FUNCS; o Humanoide é versátil)
    funcs: ['buffDebuff', 'fixedDot'],
    desc: 'Nadadores ágeis de reflexos rápidos: conjuram e recuperam energia muito depressa, mas têm pouca Força e pouco Elemento (curam pouco). Fortalecem a equipe, enfraquecem os inimigos e aplicam Toxina, um dano fixo que eles não deixam cair. Nadam mais rápido em zonas de água.',
    // arquétipo: conjuração e movimento altos, energia rápida; Força e Elemento baixos
    stats: { hp: 0.9, enRegen: 1.2, castSpd: 1.45, atkSpd: 1.1, moveSpd: 1.25, elem: 0.8, str: 0.8, def: 0.8, edef: 1.1 },
    sizeBias: 0.95, baseWeight: 30, floats: true,
    // vive na água (v0.29): no mapa, nasce e passeia só na água funda das áreas (server/world.js)
    aquatic: true,
    traitWeights: { agitated: 3, defensive: 3, cowardly: 2, aggressive: 2, trickster: 2, strategist: 1, caretaker: 1, protector: 1, patient: 1, loner: 1 },
    palette: { hues: [190, 200, 170, 25, 330, 45, 210], sat: [0.5, 0.75], light: [0.45, 0.6], tint: 0.35 },
    suffix: ['guelra', 'barbo', 'peixe', 'nado', 'bagre', 'lingo', 'scama', 'dume'],
    parts: {
      body:    [P('Corpo de Peixe', ['agility', 'toxinGlands']), P('Corpo de Enguia', ['conduit', 'disruptor']),
                P('Corpo de Polvo', ['regeneration', 'terrainAffinity']), P('Corpo de Tubarão', ['packInstinct', 'hunter']),
                P('Corpo de Baleia', ['heavyBody', 'thickHide'])],
      head:    [P('Cabeça Bocuda', ['inkSpray', 'jet']), P('Cabeça Lanterna', ['blindingFlash', 'mindBeam']),
                P('Cabeça Serrilhada', ['urchinVolley', 'markPrey']), P('Cabeça Bigoduda', ['curse', 'vortex']),
                P('Cabeça Martelo', ['currentHymn', 'purify'])],
      arms:    [P('Nadadeiras Curtas', ['finSlap', 'suckerFin']), P('Nadadeiras-Asa', ['wingBuffet', 'numbingFin']),
                P('Nadadeiras Espinhosas', ['jellySting', 'stingrayBarb']), P('Nadadeiras Véu', ['tentacleLash', 'dazzleFin']),
                P('Nadadeiras-Lâmina', ['bladeArm', 'exposeCut'])],
      legs:    [P('Cauda Bifurcada', ['energyGift', 'wave']), P('Cauda Leque', ['warCry', 'phantomStep']),
                P('Cauda Chicote', ['caltrops', 'tailSwipe']), P('Cauda Dupla', ['smokeScreen', 'elementalTrail']),
                P('Cauda Remo', ['bloodPact', 'agileRetreat'])],
      special: [S('Barbatana de Bolhas', 'water'), S('Antenas Voltaicas', 'electric'), S('Crista Flamejante', 'fire'), S('Placas de Rocha', 'earth')],
    },
  },

  bird: {
    name: 'Ave', plural: 'Aves', rarity: 'common', docility: 0.50,
    // funções da raça (v0.18): primária e secundária (RACE_FUNCS; o Humanoide é versátil)
    funcs: ['critShooter', 'speedSupport'],
    desc: 'Muito rápidas, frágeis e de criticidade alta: atiram de longe com críticos fortes e aceleram a equipe (ataque, movimento e energia).',
    stats: { hp: 0.8, enRegen: 1.1, atkSpd: 1.2, moveSpd: 1.35, str: 0.95, def: 0.7, edef: 0.9, crit: 1.4 },
    sizeBias: 0.85, baseWeight: 12, floats: false,
    traitWeights: { cowardly: 3, agitated: 3, aggressive: 2, strategist: 2, reckless: 2, trickster: 1, hunter: 1, defensive: 1, caretaker: 1, protector: 1 },
    palette: { hues: [0, 30, 50, 200, 280, 120, 210, 340], sat: [0.45, 0.75], light: [0.45, 0.62], tint: 0.3 },
    suffix: ['bico', 'pena', 'asa', 'piu', 'garça', 'gavi', 'ruja', 'falco'],
    parts: {
      body:    [P('Corpo de Pássaro', ['agility', 'keenEyes']), P('Corpo de Pinguim', ['thickHide', 'slippery']),
                P('Corpo de Avestruz', ['lightFrame', 'elementalSteps']), P('Corpo de Águia', ['sniper', 'predator']),
                P('Corpo de Beija-flor', ['conduit', 'airCurrents'])],
      head:    [P('Bico Curto', ['dawnSong', 'jet']), P('Bico Adunco', ['drillPeck', 'stickyBomb']), P('Bico Longo', ['snipe', 'featherStorm']),
                P('Cabeça Crista', ['tailwind', 'warCry']), P('Cabeça de Coruja', ['blindingFlash', 'markPrey'])],
      arms:    [P('Asas Pequenas', ['peck', 'swiftFeather']), P('Asas Largas', ['wingBuffet', 'updraft']), P('Asas-Lâmina', ['bladeArm', 'razorFeather']),
                P('Asas Plumadas', ['featherDart', 'windFeather']), P('Asas de Rapina', ['pebbleToss', 'raptorTalons'])],
      legs:    [P('Garras de Rapina', ['swoop', 'grabThrow']), P('Pernas Longas', ['agileRetreat', 'charge']),
                P('Cauda em Leque', ['energyGift', 'reflexes']), P('Patas Palmadas', ['wave', 'elementalTrail']),
                P('Cauda de Fita', ['phantomStep', 'duplicate'])],
      special: [S('Plumas Gotejantes', 'water'), S('Crista Relampejante', 'electric'), S('Penas de Brasa', 'fire'), S('Plumagem de Pedra', 'earth')],
    },
  },

  reptile: {
    name: 'Réptil', plural: 'Répteis', rarity: 'common', docility: 0.45,
    // funções da raça (v0.18): primária e secundária (RACE_FUNCS; o Humanoide é versátil)
    funcs: ['shieldFighter', 'poison'],
    desc: 'Resistentes e lentos: lutam na linha de frente com dano moderado, aguentam com escudos em si mesmos e envenenam (o veneno tira vida pela vida atual do alvo).',
    stats: { hp: 1.2, enRegen: 0.9, atkSpd: 0.9, moveSpd: 0.85, str: 1.1, elem: 0.95, def: 1.4, crit: 0.8 },
    sizeBias: 1.1, baseWeight: 80, floats: false,
    traitWeights: { defensive: 4, stubborn: 3, patient: 2, aggressive: 2, protector: 2, resilient: 2, strategist: 1, agitated: 1, caretaker: 1, cowardly: 1 },
    palette: { hues: [100, 80, 140, 30, 160, 60], sat: [0.35, 0.6], light: [0.38, 0.52], tint: 0.3 },
    suffix: ['garto', 'sauro', 'cobra', 'casco', 'draco', 'caré', 'guana'],
    parts: {
      body:    [P('Corpo de Lagarto', ['regeneration', 'agility']), P('Corpo de Tartaruga', ['shell', 'reactiveScales']),
                P('Corpo de Serpente', ['toxicBody', 'slippery']), P('Corpo de Crocodilo', ['thickHide', 'ironWill']),
                P('Corpo de Dinossauro', ['hotBlood', 'predator'])],
      head:    [P('Focinho de Lagarto', ['breath', 'scaleArmor']), P('Mandíbula de Crocodilo', ['fierceBite', 'deathRoll']),
                P('Gola de Babados', ['blindingFlash', 'venomCloud']), P('Cabeça Chifruda', ['headbutt', 'taunt']),
                P('Capuz de Naja', ['venomFang', 'hypnoGaze'])],
      arms:    [P('Garras Curtas', ['claw', 'venomClaw']), P('Patas Escamosas', ['punch', 'armoredBlow']), P('Braços Espinhosos', ['sting', 'spineRake']),
                P('Garras Largas', ['poisonSpit', 'stickyTongue']), P('Membros Atarracados', ['shieldBash', 'heavyPaw'])],
      legs:    [P('Cauda Grossa', ['tailSwipe', 'fortify']), P('Cauda de Clava', ['stomp', 'quake']),
                P('Cauda Espinhosa', ['whirl', 'caltrops']), P('Pernas Robustas', ['crushingLeap', 'charge']),
                P('Corpo Enrolado', ['grabThrow', 'counterStance'])],
      special: [S('Vela Aquática', 'water'), S('Espinhos Condutores', 'electric'), S('Chifres de Magma', 'fire'), S('Placas de Granito', 'earth')],
    },
  },

  canine: {
    name: 'Canino', plural: 'Caninos', rarity: 'common', docility: 0.45,
    // funções da raça (v0.18): primária e secundária (RACE_FUNCS; o Humanoide é versátil)
    funcs: ['drainFighter', 'stunControl'],
    desc: 'Rápidos e fortes, lutam em matilha: dano moderado que se sustenta roubando vida, e controle que atordoa e silencia.',
    stats: { atkSpd: 1.25, moveSpd: 1.2, str: 1.15, elem: 0.85, def: 0.9, edef: 0.9, crit: 1.1 },
    sizeBias: 1.0, baseWeight: 40, floats: false,
    traitWeights: { aggressive: 3, protector: 3, leader: 3, hunter: 2, agitated: 2, vengeful: 1, defensive: 1, caretaker: 1, strategist: 1, cowardly: 1 },
    palette: { hues: [25, 30, 35, 210, 0, 45], sat: [0.2, 0.55], light: [0.4, 0.6], tint: 0.3 },
    suffix: ['lobo', 'uivo', 'faro', 'cão', 'raposo', 'lupo', 'stim'],
    parts: {
      body:    [P('Corpo de Lobo', ['bloodthirst', 'packInstinct']), P('Corpo de Buldogue', ['heavyBody', 'ironWill']),
                P('Corpo de Galgo', ['lightFrame', 'agility']), P('Corpo Felpudo', ['braveHeart', 'disruptor']),
                P('Corpo de Lobisomem', ['hotBlood', 'regeneration'])],
      head:    [P('Focinho de Lobo', ['fierceBite', 'vampBite']), P('Orelhas de Raposa', ['silenceSeal', 'hypnoGaze']),
                P('Cabeça de Buldogue', ['headbutt', 'roar']), P('Juba de Hiena', ['frenzy', 'bloodPact']),
                P('Focinho Farejador', ['silencingHowl', 'markPrey'])],
      arms:    [P('Patas Dianteiras', ['vampTouch', 'thirstyClaw']), P('Garras Afiadas', ['bladeArm', 'rendClaws']), P('Patas Largas', ['punch', 'pinDown']),
                P('Patas Ágeis', ['claw', 'throatStrike']), P('Patas com Esporões', ['spurKick', 'trip'])],
      legs:    [P('Pernas de Corrida', ['charge', 'agileRetreat']), P('Cauda Felpuda', ['tailSwipe', 'reap']),
                P('Patas Traseiras Fortes', ['crushingLeap', 'quake']), P('Cauda de Raposa', ['ambush', 'phantomStep']),
                P('Cauda Curta', ['stomp', 'grabThrow'])],
      special: [S('Pelagem Orvalhada', 'water'), S('Pelos Estáticos', 'electric'), S('Juba Flamejante', 'fire'), S('Couraça de Barro', 'earth')],
    },
  },

  feline: {
    name: 'Felino', plural: 'Felinos', rarity: 'common', docility: 0.40,
    // funções da raça (v0.18): primária e secundária (RACE_FUNCS; o Humanoide é versátil)
    funcs: ['critAssassin', 'speedAssassin'],
    desc: 'Caçadores letais, velozes e pouco resistentes: derrubam com críticos fortes ou com muitos golpes por segundo (que sofrem com a redução de dano fixa dos tanques).',
    stats: { hp: 0.9, atkSpd: 1.3, moveSpd: 1.3, str: 1.1, elem: 0.9, def: 0.8, edef: 0.85, crit: 1.6 },
    sizeBias: 0.95, baseWeight: 35, floats: false,
    traitWeights: { aggressive: 3, hunter: 3, agitated: 2, loner: 2, strategist: 2, trickster: 1, cowardly: 1, defensive: 1, caretaker: 1, protector: 1 },
    palette: { hues: [35, 30, 45, 260, 0, 20], sat: [0.3, 0.65], light: [0.38, 0.6], tint: 0.3 },
    suffix: ['gato', 'miau', 'felis', 'lince', 'tera', 'leo', 'onça'],
    parts: {
      body:    [P('Corpo de Gato', ['lethalInstinct', 'agility']), P('Corpo de Leão', ['hotBlood', 'packInstinct']),
                P('Corpo de Guepardo', ['lightFrame', 'predator']), P('Corpo de Esfinge', ['sixthSense', 'hunter']),
                P('Corpo de Gatuno', ['slippery', 'scavenger'])],
      head:    [P('Cabeça de Pantera', ['precisePounce', 'mercyStrike']), P('Juba de Leão', ['frenzy', 'roar']),
                P('Orelhas de Lince', ['markPrey', 'reflexes']), P('Presas de Sabre', ['fierceBite', 'saberThrust']),
                P('Olhos Místicos', ['hypnoGaze', 'huntRhythm'])],
      arms:    [P('Garras Retráteis', ['quickClaws', 'preciseSwipe']), P('Patas Macias', ['weakSpot', 'twinClaws']), P('Garras de Sabre', ['bladeArm', 'deepCut']),
                P('Patas Listradas', ['rhythmClaws', 'finishingSwipe']), P('Garras Místicas', ['claw', 'mesmerClaw'])],
      legs:    [P('Pernas Saltadoras', ['crushingLeap', 'acroLeap']), P('Cauda Longa', ['flurry', 'whirl']),
                P('Patas Silenciosas', ['ambush', 'shadowStep']), P('Cauda Felpuda', ['phantomStep', 'agileRetreat']),
                P('Pernas Potentes', ['charge', 'sprintStrike'])],
      special: [S('Pelagem Aquática', 'water'), S('Juba Elétrica', 'electric'), S('Manchas Ígneas', 'fire'), S('Manchas de Pedra', 'earth')],
    },
  },

  ghost: {
    name: 'Fantasma', plural: 'Fantasmas', rarity: 'uncommon', docility: 0.30,
    // funções da raça (v0.18): primária e secundária (RACE_FUNCS; o Humanoide é versátil)
    funcs: ['dotAssassin', 'fearControl'],
    desc: 'Etéreos, de muito Elemento e pouca força física: matam com danos ao longo do tempo (Definhar, Praga, Colheita) e controlam com medo, que faz o alvo fugir deles, e lentidão.',
    stats: { hp: 0.8, enRegen: 1.2, castSpd: 1.4, str: 0.6, elem: 1.35, def: 0.6, edef: 1.4 },
    sizeBias: 0.95, baseWeight: 5, floats: true,
    traitWeights: { cowardly: 3, strategist: 3, trickster: 3, vengeful: 2, agitated: 2, patient: 1, defensive: 1, caretaker: 1, aggressive: 1, protector: 1 },
    palette: { hues: [260, 200, 180, 290, 230], sat: [0.25, 0.5], light: [0.7, 0.85], tint: 0.2 },
    suffix: ['sombro', 'spectro', 'tasma', 'alma', 'vulto', 'eco'],
    parts: {
      body:    [P('Corpo de Lençol', ['ethereal', 'disruptor']), P('Corpo de Névoa', ['elementalAura', 'sixthSense']),
                P('Armadura Vazia', ['ironWill', 'shell']), P('Corpo de Esqueleto', ['lightFrame', 'regeneration']),
                P('Noiva Fantasma', ['direPresence', 'elementalSteps'])],
      head:    [P('Máscara Sorridente', ['confusion', 'dreadLaugh']), P('Crânio', ['soulHarvest', 'plague']),
                P('Cabeça Lanterna', ['blindingFlash', 'wither']), P('Capuz Vazio', ['drain', 'curse']),
                P('Olho Único', ['hypnoGaze', 'terror'])],
      arms:    [P('Mãos Etéreas', ['chillTouch', 'witherTouch']), P('Correntes', ['chainLash', 'shackles']), P('Garras Sombrias', ['shadowRake', 'acidSpit']),
                P('Braços de Névoa', ['spectralOrb', 'chillMist']), P('Mãos Esqueléticas', ['reaperTouch', 'wailBolt'])],
      legs:    [P('Cauda Espiralada', ['vortex', 'shadowStep']), P('Rastro de Névoa', ['smokeScreen', 'elementalTrail']),
                P('Base Flutuante', ['phantomStep', 'mirror']), P('Correntes Arrastadas', ['hook', 'grabThrow']),
                P('Véu Rasgado', ['ambush', 'duplicate'])],
      special: [S('Lágrimas Fantasmas', 'water'), S('Aura Estática', 'electric'), S('Fogo-Fátuo', 'fire'), S('Poeira Tumular', 'earth')],
    },
  },

  god: {
    name: 'Deus', plural: 'Deuses', rarity: 'legendary', docility: 0.08,
    // funções da raça (v0.18): primária e secundária (RACE_FUNCS; o Humanoide é versátil)
    funcs: ['healer', 'tank'],
    desc: 'Seres divinos raríssimos, fortes em tudo: curam a equipe (em grupo e um aliado só) e seguram a linha de frente. Muito difíceis de docilizar.',
    stats: { hp: 1.3, enRegen: 1.2, castSpd: 1.3, str: 1.2, elem: 1.3, def: 1.2, edef: 1.3, crit: 1.2 },
    sizeBias: 1.2, baseWeight: 120, floats: true,
    traitWeights: { caretaker: 3, strategist: 3, protector: 3, leader: 3, patient: 2, resilient: 2, defensive: 1, aggressive: 1, agitated: 1 },
    palette: { hues: [45, 40, 50, 200, 280], sat: [0.5, 0.8], light: [0.6, 0.75], tint: 0.25 },
    suffix: ['deus', 'divo', 'numen', 'sacro', 'leste', 'dolo'],
    parts: {
      body:    [P('Corpo Divino', ['divinePresence', 'generousHeart']), P('Corpo de Colosso', ['heavyBody', 'shell']),
                P('Corpo Seráfico', ['healingAura', 'guardian']), P('Árvore Sagrada', ['regeneration', 'thickHide']),
                P('Corpo Estelar', ['imposing', 'ironWill'])],
      head:    [P('Coroa Solar', ['healingLight', 'sanctuary']), P('Máscara Divina', ['taunt', 'barrier']),
                P('Três Faces', ['soothingSong', 'lifeGift']), P('Cabeça com Auréola', ['blessing', 'graceHalo']),
                P('Olhar Onisciente', ['healRain', 'energyGift'])],
      arms:    [P('Braços Múltiplos', ['shieldBash', 'thousandHands']), P('Mãos de Luz', ['lifePulse', 'holyTouch']),
                P('Asas Seráficas', ['wingBuffet', 'wardWing']), P('Braços Dourados', ['elementalTouch', 'challengeStrike']),
                P('Mãos Sábias', ['energyTouch', 'cleansingTouch'])],
      legs:    [P('Base Flutuante', ['rejuvenate', 'garden']), P('Lótus Sagrada', ['fortify', 'stoneWall']),
                P('Túnica Esvoaçante', ['cocoon', 'swap']), P('Pernas Titânicas', ['guardAlly', 'stomp']),
                P('Cauda de Cometa', ['dome', 'elementalTrail'])],
      special: [S('Cálice das Marés', 'water'), S('Coroa de Raios', 'electric'), S('Halo Solar', 'fire'), S('Orbe Terrestre', 'earth')],
    },
  },

  aberration: {
    name: 'Aberração', plural: 'Aberrações', rarity: 'uncommon', docility: 0.30,
    // funções da raça (v0.18): primária e secundária (RACE_FUNCS; o Humanoide é versátil)
    funcs: ['tank', 'tankKiller'],
    desc: 'Criaturas deformadas de muita vida, lentas e imprevisíveis: aguentam a linha de frente e furam tanques, ignorando a Defesa na maior parte das habilidades.',
    stats: { hp: 1.35, enRegen: 0.9, castSpd: 0.9, atkSpd: 0.9, moveSpd: 0.8, str: 1.2, elem: 1.1, crit: 0.9 },
    sizeBias: 1.2, baseWeight: 110, floats: false,
    traitWeights: { aggressive: 4, reckless: 3, agitated: 3, vengeful: 2, stubborn: 1, strategist: 1, defensive: 1, cowardly: 1, caretaker: 0.5, protector: 0.5 },
    palette: { hues: [290, 320, 90, 150, 10, 270], sat: [0.35, 0.6], light: [0.4, 0.55], tint: 0.25 },
    suffix: ['aberro', 'muta', 'gosma', 'tacle', 'olho', 'cria'],
    parts: {
      body:    [P('Massa Pulsante', ['regeneration', 'thorns']), P('Corpo de Aranha', ['chitinPlates', 'disruptor']),
                P('Corpo de Verme', ['heavyBody', 'adaptive']), P('Corpo de Gosma', ['slippery', 'toxicBody']),
                P('Olho Gigante', ['imposing', 'unstable'])],
      head:    [P('Olhos Múltiplos', ['taunt', 'markPrey']), P('Bocarra', ['corrosiveBite', 'hook']),
                P('Pedúnculos Oculares', ['curse', 'quillVolley']), P('Cabeça Bulbosa', ['drain', 'roar']),
                P('Mandíbulas Laterais', ['frenzy', 'web'])],
      arms:    [P('Tentáculos', ['tentacleLash', 'whip']), P('Pinças', ['shieldBash', 'crusherClaw']), P('Braços Desiguais', ['lopsidedBlow', 'slimeSlap']),
                P('Ferrões', ['piercingStinger', 'sting']), P('Garras Tortas', ['claw', 'corrodeClaw'])],
      legs:    [P('Base de Tentáculos', ['grabThrow', 'rootSnare']), P('Patas de Aranha', ['trap', 'ambush']),
                P('Corpo Rastejante', ['guardAlly', 'stomp']), P('Pernas Dobradas', ['fortify', 'quake']),
                P('Cauda Serrilhada', ['counterStance', 'whirl'])],
      special: [S('Bolsas de Muco', 'water'), S('Nódulos Elétricos', 'electric'), S('Glândulas de Fogo', 'fire'), S('Crostas Minerais', 'earth')],
    },
  },

  elemental: {
    name: 'Elemental', plural: 'Elementais', rarity: 'uncommon', docility: 0.28,
    // funções da raça (v0.18): primária e secundária (RACE_FUNCS; o Humanoide é versátil)
    funcs: ['mage', 'debuffSupport'],
    desc: 'Energia pura, de Elemento altíssimo e energia rápida: dano elemental forte em área e efeitos que enfraquecem os inimigos.',
    stats: { enRegen: 1.35, castSpd: 1.2, atkSpd: 0.85, moveSpd: 0.9, str: 0.8, elem: 1.4, edef: 1.3, crit: 0.9 },
    sizeBias: 1.05, baseWeight: 90, floats: true,
    traitWeights: { strategist: 3, patient: 3, stubborn: 2, aggressive: 2, agitated: 2, defensive: 2, protector: 1, caretaker: 1, cowardly: 1 },
    palette: { hues: [0], sat: [0.55, 0.8], light: [0.45, 0.6], tint: 0.9 },
    suffix: ['golem', 'núcleo', 'crista', 'orbe', 'mente', 'essa'],
    parts: {
      body:    [P('Núcleo Orbital', ['elementalAura', 'conduit']), P('Corpo de Golem', ['adaptive', 'heavyBody']),
                P('Corpo de Vórtice', ['disruptor', 'elementalSteps']), P('Monólito', ['ironWill', 'thickHide']),
                P('Aglomerado de Cristais', ['unstable', 'terrainAffinity'])],
      head:    [P('Cabeça Cristal', ['meteor', 'chainBolt']), P('Chama Viva', ['channelBreath', 'detonate']),
                P('Olhos Brilhantes', ['mindBeam', 'blindingFlash']), P('Cabeça Bruta', ['erosion', 'curse']),
                P('Coroa Rúnica', ['elementalStorm', 'elementRain'])],
      arms:    [P('Punhos Flutuantes', ['elementalTouch', 'erodeTouch']), P('Braços de Energia', ['elementalBolt', 'drainSpark']),
                P('Lâminas Cristalinas', ['scatterShot', 'crystalShard']), P('Braços de Pedra', ['pebbleToss', 'seismicFist']),
                P('Tentáculos Elementais', ['whip', 'sapLash'])],
      legs:    [P('Base Rodopiante', ['vortex', 'mirror']), P('Raízes Elementais', ['rootSnare', 'quake']),
                P('Fragmentos Flutuantes', ['totem', 'energyGift']), P('Cauda de Energia', ['wave', 'elementalTrail']),
                P('Base Sólida', ['stoneWall', 'sporeCloud'])],
      special: [S('Essência Aquática', 'water'), S('Essência Voltaica', 'electric'), S('Essência Ígnea', 'fire'), S('Essência Telúrica', 'earth')],
    },
  },

  humanoid: {
    name: 'Humanoide', plural: 'Humanoides', rarity: 'uncommon', docility: 0.38,
    // funções da raça (v0.18): primária e secundária (RACE_FUNCS; o Humanoide é versátil)
    funcs: ['versatile'],
    desc: 'Versáteis e equilibrados, com boa velocidade de conjuração: têm uma habilidade para quase cada função (cura, escudo, buff, tanque, dano corpo a corpo e à distância, controle).',
    stats: { enRegen: 1.05, castSpd: 1.2 },
    sizeBias: 1.0, baseWeight: 60, floats: false,
    traitWeights: { aggressive: 2, defensive: 2, agitated: 2, caretaker: 2, cowardly: 2, strategist: 2, protector: 2, leader: 2, hunter: 2, stubborn: 2, vengeful: 2, loner: 2, trickster: 2, patient: 2, reckless: 2, resilient: 2 },
    palette: { hues: [25, 30, 100, 200, 0, 280], sat: [0.25, 0.55], light: [0.45, 0.65], tint: 0.15 },
    suffix: ['monge', 'guerro', 'blin', 'xamã', 'bruto', 'dante'],
    parts: {
      body:    [P('Corpo de Aventureiro', ['healingAura', 'generousHeart']), P('Corpo de Anão', ['ironWill', 'shell']),
                P('Corpo de Ogro', ['hotBlood', 'bloodthirst']), P('Corpo de Goblin', ['scavenger', 'disruptor']),
                P('Corpo de Centauro', ['keenEyes', 'sniper'])],
      head:    [P('Capuz Místico', ['healingLight', 'barrier']), P('Elmo com Chifres', ['taunt', 'headbutt']),
                P('Máscara Tribal', ['snipe', 'silenceSeal']), P('Cabeça de Sábio', ['blessing', 'curse']),
                P('Faixa de Lutador', ['mercyStrike', 'flurry'])],
      arms:    [P('Punhos Enfaixados', ['shieldBash', 'punch']), P('Braços com Lâminas', ['bladeArm', 'vampTouch']),
                P('Mãos Místicas', ['lifePulse', 'elementalBolt']), P('Braços Fortes', ['whip', 'warHammer']), P('Mãos Ágeis', ['pebbleToss', 'bolas'])],
      legs:    [P('Pernas de Corredor', ['agileRetreat', 'charge']), P('Pernas de Lutador', ['whirl', 'counterStance']),
                P('Pés Leves', ['shadowStep', 'ambush']), P('Pernas Firmes', ['rejuvenate', 'garden']),
                P('Botas Pesadas', ['guardAlly', 'fortify'])],
      special: [S('Amuleto das Águas', 'water'), S('Luvas Voltaicas', 'electric'), S('Tatuagens Ígneas', 'fire'), S('Braceletes de Pedra', 'earth')],
    },
  },

  mythic: {
    name: 'Criatura Mítica', plural: 'Criaturas Míticas', rarity: 'rare', docility: 0.15,
    // funções da raça (v0.18): primária e secundária (RACE_FUNCS; o Humanoide é versátil)
    funcs: ['critShooter', 'mage'],
    desc: 'Lendas vivas, fortes, grandes e pesadas: atiram de longe com críticos fortes e lançam magias poderosas. Raras e difíceis de docilizar.',
    stats: { hp: 1.25, enRegen: 1.1, castSpd: 1.1, atkSpd: 1.05, moveSpd: 1.1, str: 1.25, elem: 1.25, def: 1.2, edef: 1.2, crit: 1.35 },
    // Exemplo literal do documento: teto de Defesa 50% e +0,25% por nível
    statOverrides: { def: { cap: 0.5, growth: 0.0025 } },
    sizeBias: 1.25, baseWeight: 150, floats: false,
    traitWeights: { protector: 3, aggressive: 3, leader: 3, resilient: 2, strategist: 2, defensive: 2, vengeful: 1, caretaker: 1, agitated: 1, cowardly: 0.5 },
    palette: { hues: [0, 45, 210, 280, 130, 20], sat: [0.5, 0.75], light: [0.45, 0.6], tint: 0.3 },
    suffix: ['dragão', 'grifo', 'mera', 'fênix', 'hidra', 'córnio'],
    parts: {
      body:    [P('Corpo de Dragão', ['thickHide', 'elementalAura']), P('Corpo de Grifo', ['keenEyes', 'sniper']),
                P('Corpo de Unicórnio', ['regeneration', 'conduit']), P('Corpo de Quimera', ['unstable', 'lethalInstinct']),
                P('Corpo de Fênix', ['elementalSteps', 'hotBlood'])],
      head:    [P('Cabeça de Dragão', ['breath', 'channelBreath']), P('Cabeça de Águia', ['snipe', 'sonicScream']),
                P('Chifre de Unicórnio', ['chainBolt', 'elementRain']), P('Três Cabeças', ['quillVolley', 'stickyBomb']),
                P('Cabeça de Leão Alado', ['featherStorm', 'meteor'])],
      arms:    [P('Asas de Dragão', ['wingBuffet', 'dragonSpark']), P('Asas Emplumadas', ['featherDart', 'prismFeather']),
                P('Garras Majestosas', ['claw', 'royalTalon']), P('Cascos', ['elementalTouch', 'hoofKick']), P('Asas Rúnicas', ['elementalBolt', 'scatterShot'])],
      legs:    [P('Patas de Dragão', ['rockfall', 'stomp']), P('Patas de Leão', ['crushingLeap', 'charge']), P('Cauda de Serpente', ['wave', 'totem']),
                P('Cauda de Fênix', ['elementalTrail', 'dive']), P('Cascos Galopantes', ['swoop', 'agileRetreat'])],
      special: [S('Pérola do Oceano', 'water'), S('Chifres de Tempestade', 'electric'), S('Coração de Magma', 'fire'), S('Escamas de Montanha', 'earth')],
    },
  },
};
const FAMILY_IDS = Object.keys(FAMILIES);
// raça que vive na água (v0.29: os Peixes): no mapa, nasce e passeia só na água funda
const familyAquatic = (f) => !!(typeof f === 'string' && Object.prototype.hasOwnProperty.call(FAMILIES, f) && FAMILIES[f].aquatic);
// forças de cada raça nas provas dos chefes: as respostas (funções-chave) que os leques dela oferecem; as outras são
// as fraquezas (familyWeaknesses). Saem dos leques, não de uma lista à parte (v0.18).
for (const F of Object.values(FAMILIES)) {
  const ks = new Set();
  for (const slot of ['body', 'head', 'arms', 'legs']) for (const p of F.parts[slot]) for (const id of p.pool) for (const k of abilityKeys(id)) ks.add(k);
  F.keys = KEY_IDS.filter((k) => ks.has(k));
}
// fraquezas da raça: as funções-chave que ela não tem (KEY_IDS em js/data/abilities.js)
function familyWeaknesses(familyId) {
  const f = FAMILIES[familyId];
  return f ? KEY_IDS.filter((k) => !f.keys.includes(k)) : [];
}
// raças que têm uma função-chave (para dizer ao jogador quem responde a cada prova)
function familiesWithKey(key) { return FAMILY_IDS.filter((id) => FAMILIES[id].keys.includes(key)); }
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
