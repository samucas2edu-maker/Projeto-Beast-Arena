'use strict';
// =============================================================
// Locais (biomas): quem aparece em cada lugar e como é a arena.
// Regras do documento respeitadas nas tabelas de spawn, ex.:
//  - Peixe de Água é muito comum no rio; elétrico/terra menos comuns;
//    peixe de fogo é impossível no rio (peso 0).
//  - Nenhum peixe aparece na montanha (família ausente).
// =============================================================

// Objetos interativos do cenário
//  solid     : bloqueia movimento e projéteis
//  throwable : pode ser erguido/arremessado (peso -> dano)
//  hp        : pode ser destruído
//  use       : interação ao encostar ('heal' | 'energy')
//  cover     : dá esquiva contra projéteis a quem está dentro
//  explosive : explode ao ser atingido (dano de fogo em área)
//  rod       : para-raios (descargas periódicas eletrizam ao redor)
//  burn      : pega fogo com o chão em chamas (some e espalha o fogo)
//  totem     : totem de habilidade (dispara sozinho no inimigo mais perto)
// (v0.14) objetos com comportamento próprio:
//  shotBlock : bloqueia projéteis sem bloquear a passagem (dá para passar por cima)
//  shots     : bloqueia esse número de projéteis (ou pancadas) e quebra
//  breakInto : ao quebrar deixa uma área especial ({ zone, r, dur }; ver ZONE_DEFS)
//  explosive : explode ao ser atingido ({ power, radius, element, stun, flames }); fuse: o fogo do chão também detona
//  vent      : jorra de tempos em tempos em quem está em cima ({ every, radius, power, stun })
//  puff      : solta esporos em quem encosta ou o atinge ({ r, dur, cd })
//  topple    : ao quebrar, desaba em linha para o lado oposto ao golpe ({ len, width, power, stun })
//  thorny    : quem passa por dentro Sangra (s)
const PROP_DEFS = {
  rock:      { name: 'Pedra', label: 'uma Pedra', radius: 15, solid: true,  throwable: true,  weight: 1.0, power: 16, hp: 60 },
  bigRock:   { name: 'Rochedo', label: 'um Rochedo', radius: 21, solid: true,  throwable: false, hp: 0 },
  crate:     { name: 'Caixote', label: 'um Caixote', radius: 12,  solid: true,  throwable: true,  weight: 0.7, power: 12, hp: 25, drop: 'fruit', burn: 'O caixote pegou fogo!' },
  bush:      { name: 'Arbusto', label: 'um Arbusto', radius: 17, solid: false, cover: 0.35, burn: 'O arbusto pegou fogo!' },
  crystal:   { name: 'Cristal', label: 'um Cristal', radius: 9,  solid: false, use: 'energy', amount: 35 },
  fruit:     { name: 'Abóbora', label: 'uma Abóbora', radius: 9,  solid: false, use: 'heal', amount: 0.25 },
  mushroom:  { name: 'Cogumelo Brilhante', label: 'um Cogumelo Brilhante', radius: 8, solid: false, use: 'energy', amount: 25 },
  tombstone: { name: 'Lápide', label: 'uma Lápide', radius: 11,  solid: true,  throwable: false, hp: 0 },
  pillar:    { name: 'Pilar', label: 'um Pilar', radius: 12,  solid: true,  throwable: false, hp: 0 },
  volcanic:  { name: 'Rocha Vulcânica', label: 'uma Rocha Vulcânica', radius: 13,  solid: true,  throwable: true,  weight: 1.1, power: 18, hp: 20, explosive: { power: 22, radius: 38 } },
  rod:       { name: 'Para-raios', label: 'um Para-raios', radius: 8,  solid: true,  throwable: false, hp: 0, rod: { every: 7, radius: 36, power: 8 } },
  reeds:     { name: 'Juncos', label: 'uns Juncos', radius: 14, solid: false, cover: 0.3, burn: 'Os juncos pegaram fogo!' },
  // erguida pela habilidade Muralha: some sozinha depois de alguns segundos
  wall:      { name: 'Muralha', label: 'a Muralha', radius: 10, solid: true, throwable: false, hp: 40, temp: true },
  // erguido pela habilidade Totem Elemental (variante = elemento): some sozinho, pode ser destruído
  totem:     { name: 'Totem', label: 'um Totem', radius: 8, solid: true, throwable: false, hp: 30, temp: true, totem: true },
  // (v0.14)
  lowWall:   { name: 'Mureta', label: 'uma Mureta', radius: 13, solid: false, shotBlock: true },
  barricade: { name: 'Barricada', label: 'uma Barricada', radius: 13, solid: true, shots: 3, burn: 'A barricada pegou fogo!' },
  sandbags:  { name: 'Sacos de Areia', label: 'uns Sacos de Areia', radius: 14, solid: true, shots: 5, breakInto: { zone: 'sand', r: 26, dur: 10 } },
  waterBarrel:{ name: "Barril d'Água", label: "um Barril d'Água", radius: 10, solid: true, throwable: true, weight: 0.9, power: 10, hp: 12, breakInto: { zone: 'puddle', r: 30, dur: 12 } },
  oilBarrel: { name: 'Barril de Óleo', label: 'um Barril de Óleo', radius: 10, solid: true, throwable: true, weight: 0.9, power: 10, hp: 12, breakInto: { zone: 'oil', r: 30, dur: 14 } },
  powderKeg: { name: 'Barril de Pólvora', label: 'um Barril de Pólvora', radius: 10, solid: true, throwable: true, weight: 0.8, power: 10, hp: 1, fuse: true,
               explosive: { power: 30, radius: 48, element: 'fire', flames: 26 } },
  unstableCrystal: { name: 'Cristal Instável', label: 'um Cristal Instável', radius: 10, solid: true, throwable: true, weight: 0.6, power: 10, hp: 1,
               explosive: { power: 20, radius: 42, element: 'electric', stun: 0.6 } },
  termiteMound: { name: 'Cupinzeiro', label: 'um Cupinzeiro', radius: 13, solid: true, hp: 30, breakInto: { zone: 'pit', r: 20, dur: Infinity } },
  hive:      { name: 'Colmeia', label: 'uma Colmeia', radius: 9, solid: true, throwable: true, weight: 0.4, power: 6, hp: 8, breakInto: { zone: 'swarm', r: 40, dur: 6 } },
  sacredUrn: { name: 'Ânfora Sagrada', label: 'uma Ânfora Sagrada', radius: 10, solid: true, hp: 15, breakInto: { zone: 'mist', r: 42, dur: 7 } },
  geyser:    { name: 'Gêiser', label: 'um Gêiser', radius: 12, solid: false, vent: { every: 6, radius: 22, power: 14, stun: 0.5 } },
  sporeShroom:{ name: 'Cogumelo de Esporos', label: 'um Cogumelo de Esporos', radius: 10, solid: false, puff: { r: 38, dur: 4, cd: 10 } },
  crackedPillar:{ name: 'Pilar Rachado', label: 'um Pilar Rachado', radius: 12, solid: true, hp: 45, topple: { len: 76, width: 16, power: 26, stun: 0.8 } },
  thornBush: { name: 'Arbusto Espinhoso', label: 'um Arbusto Espinhoso', radius: 15, solid: false, cover: 0.3, thorny: 2, burn: 'O arbusto espinhoso pegou fogo!' },
};

// Zonas fixas do mapa ("espaços interativos")
//  water  : Molhado; lento para não-peixes; peixes nadam +25% mais rápido
//  mud    : Enlameado; -35% de movimento
//  lava   : dano de fogo periódico (pode causar reações)
//  storm  : Eletrizado + choques leves
//  spring : fonte curativa (+1,5% de vida a cada 0,5s)
// (v0.14) áreas deixadas por objetos quebrados e explosões (temp: só aparecem durante a luta):
//  puddle : poça d'água (Molhado; atrasa quem não é peixe) | sand : areia (Enlameado e Lento)
//  oil    : óleo (escorrega: Lento; o fogo incendeia) | pit : buraco (quem cai fica atordoado; sai devagar)
//  swarm  : enxame de abelhas (envenena todos) | mist : névoa sagrada (cura todos)
//  toxic  : esporos (envenena todos e corta a cura) | flames : chamas (fere e faz pegar fogo)
const ZONE_DEFS = {
  water:  { name: 'Água',          element: 'water',    harmful: false },
  mud:    { name: 'Lama',          element: 'earth',    harmful: true },
  lava:   { name: 'Lava',          element: 'fire',     harmful: true },
  storm:  { name: 'Campo Elétrico',element: 'electric', harmful: true },
  spring: { name: 'Fonte Sagrada', element: null,       harmful: false },
  pit:    { name: 'Buraco',        element: null,       harmful: true },
  oil:    { name: 'Óleo',          element: null,       harmful: true },
  sand:   { name: 'Areia',         element: 'earth',    harmful: true },
  puddle: { name: 'Poça',          element: 'water',    harmful: false, temp: true },
  swarm:  { name: 'Enxame',        element: null,       harmful: true,  temp: true },
  mist:   { name: 'Névoa Sagrada', element: null,       harmful: false, temp: true },
  toxic:  { name: 'Esporos',       element: null,       harmful: true,  temp: true },
  flames: { name: 'Chamas',        element: 'fire',     harmful: true,  temp: true },
};

// Cores do cenário (pixel art procedural). levels: a faixa da região (v0.23: uma escada do 1 ao 50, cada região
// começa onde a anterior termina; treinadores gerados e encontros sem mapa saem daqui; as áreas de cada mapa têm a
// sua parte da faixa em conteudo/mapas, e o Soberano fica no topo)
const BIOMES = {
  forest: {
    name: 'Bosque Verdejante', levels: [1, 7], order: 1,
    desc: 'Floresta tranquila com clareiras. Ótimo lugar para começar.',
    ground: { base: '#5d8f3b', dark: '#4a7a2e', light: '#77a84a', patch: '#b08f58', patchDark: '#94764a', speck: ['#8fbf5a', '#3f6b27', '#d7c16b'] },
    border: 'trees', borderColors: ['#2f5a24', '#3d6e2c', '#24461c', '#4f8236'],
    patches: 0.42,
    props: { rock: 3, bush: 3, crate: 1, fruit: 1, crystal: 1, barricade: 1, thornBush: 1, hive: 0.5, waterBarrel: 0.5 }, propCount: [7, 10],
    zones: [],
    spawns: {
      canine: 25, feline: 20, bird: 20, reptile: 15, humanoid: 10, aberration: 4, elemental: 4, mythic: 0.6,
    },
    elements: { default: { earth: 45, water: 20, electric: 15, fire: 20 } },
  },
  river: {
    name: 'Rio Cristalino', levels: [8, 13], order: 2,
    desc: 'Margens de um rio limpo. Peixes de água por toda parte.',
    ground: { base: '#6a9a45', dark: '#57853a', light: '#86b35a', patch: '#d8c38a', patchDark: '#bca772', speck: ['#9ccc68', '#4b7a31', '#f0e2a8'] },
    border: 'trees', borderColors: ['#2f6b3a', '#3b7d45', '#255a2f', '#4d8f52'],
    patches: 0.3,
    props: { rock: 3, reeds: 3, bush: 1, fruit: 1, crate: 1, waterBarrel: 1, sandbags: 1, lowWall: 0.5 }, propCount: [7, 10],
    zones: [{ type: 'water', count: [2, 3], size: [26, 40] }],
    spawns: { fish: 45, bird: 20, reptile: 20, canine: 10, elemental: 5 },
    elements: {
      default: { water: 45, earth: 25, electric: 20, fire: 10 },
      fish: { water: 70, electric: 15, earth: 15, fire: 0 }, // peixe de fogo: impossível no rio
    },
  },
  swamp: {
    name: 'Pântano Sombrio', levels: [14, 19], order: 3,
    desc: 'Lama, juncos e névoa. Aberrações e fantasmas espreitam.',
    ground: { base: '#4f5e36', dark: '#414f2c', light: '#667a45', patch: '#5c4a33', patchDark: '#4a3b28', speck: ['#788a4f', '#34402a', '#8a7a4a'] },
    border: 'deadTrees', borderColors: ['#2c3322', '#3a4229', '#22281b', '#4a4f33'],
    patches: 0.5,
    props: { reeds: 3, mushroom: 2, rock: 2, bush: 1, crate: 1, sporeShroom: 1.5, hive: 0.5, oilBarrel: 0.5 }, propCount: [7, 10],
    zones: [{ type: 'mud', count: [2, 3], size: [24, 36] }, { type: 'water', count: [1, 1], size: [22, 30] }],
    spawns: { aberration: 25, ghost: 18, reptile: 22, fish: 15, humanoid: 10, bird: 8 },
    elements: {
      default: { earth: 40, water: 35, electric: 15, fire: 10 },
      fish: { water: 55, earth: 35, electric: 10, fire: 0 },
    },
  },
  mountain: {
    name: 'Montanha Rochosa', levels: [20, 25], order: 4,
    desc: 'Encostas pedregosas cheias de rochas para arremessar.',
    ground: { base: '#8a8378', dark: '#766f65', light: '#a39c90', patch: '#6f6a60', patchDark: '#5d5850', speck: ['#b8b2a6', '#5a554d', '#e8e6e0'] },
    border: 'cliffs', borderColors: ['#5c574f', '#6d675e', '#4a463f', '#7d776c'],
    patches: 0.35,
    props: { rock: 5, bigRock: 2, crystal: 1, crate: 1, unstableCrystal: 0.7, powderKeg: 0.7, lowWall: 0.7, termiteMound: 0.5 }, propCount: [8, 11],
    zones: [],
    // Nenhum peixe aparece na montanha
    spawns: { bird: 25, reptile: 20, canine: 20, elemental: 15, humanoid: 10, mythic: 4 },
    elements: { default: { earth: 50, electric: 20, fire: 20, water: 10 } },
  },
  plains: {
    name: 'Planície Tempestuosa', levels: [26, 31], order: 5,
    desc: 'Campos abertos atingidos por raios. Para-raios eletrizam quem chega perto.',
    ground: { base: '#9a9a4a', dark: '#85853d', light: '#b3b35e', patch: '#7d7a55', patchDark: '#69674a', speck: ['#c9c978', '#6d6d33', '#e8e39a'] },
    border: 'grass', borderColors: ['#6b6b30', '#7b7b38', '#5a5a28', '#8a8a44'],
    patches: 0.3,
    props: { rod: 2, rock: 2, bush: 2, crystal: 1, fruit: 1, termiteMound: 1, thornBush: 0.7, barricade: 0.7, unstableCrystal: 0.5 }, propCount: [7, 9],
    zones: [{ type: 'storm', count: [1, 2], size: [22, 30] }],
    spawns: { canine: 22, feline: 22, bird: 20, elemental: 16, humanoid: 12, mythic: 3 },
    elements: { default: { electric: 50, earth: 20, fire: 15, water: 15 } },
  },
  volcano: {
    name: 'Cratera Vulcânica', levels: [32, 37], order: 6,
    desc: 'Rios de lava e rochas que explodem ao serem atingidas.',
    ground: { base: '#3d3433', dark: '#2f2827', light: '#524645', patch: '#5a3a2e', patchDark: '#4a2e25', speck: ['#6b5a55', '#221c1b', '#ff8a3d'] },
    border: 'cliffs', borderColors: ['#2a2221', '#3a2e2c', '#1e1817', '#4a3b38'],
    patches: 0.35,
    props: { volcanic: 3, rock: 2, bigRock: 1, crystal: 1, powderKeg: 1, geyser: 1, oilBarrel: 0.5 }, propCount: [7, 9],
    zones: [{ type: 'lava', count: [2, 3], size: [20, 32] }],
    spawns: { elemental: 25, reptile: 25, aberration: 18, canine: 10, mythic: 7, humanoid: 8 },
    elements: {
      default: { fire: 55, earth: 30, electric: 10, water: 5 },
      reptile: { fire: 60, earth: 35, electric: 5, water: 0 },
    },
  },
  ruins: {
    name: 'Ruínas Assombradas', levels: [38, 43], order: 7,
    desc: 'Um cemitério antigo entre colunas quebradas. Fantasmas vagam por aqui.',
    ground: { base: '#5a566b', dark: '#4a475a', light: '#6d6980', patch: '#7a7568', patchDark: '#66625a', speck: ['#8a86a0', '#3a3848', '#a09a8a'] },
    border: 'ruins', borderColors: ['#3a3848', '#48455a', '#2c2a38', '#5a566b'],
    patches: 0.45,
    props: { tombstone: 4, pillar: 2, bush: 1, crystal: 1, crate: 1, crackedPillar: 1.5, sacredUrn: 0.7, lowWall: 0.7 }, propCount: [8, 11],
    zones: [],
    spawns: { ghost: 35, aberration: 20, humanoid: 20, feline: 12, god: 1.2, mythic: 3 },
    elements: { default: { earth: 30, water: 25, electric: 25, fire: 20 } },
  },
  sanctuary: {
    name: 'Santuário Celeste', levels: [44, 50], order: 8,
    desc: 'Templo acima das nuvens com uma fonte sagrada. Dizem que deuses aparecem aqui.',
    ground: { base: '#d8d2c0', dark: '#c4bda8', light: '#ece7d8', patch: '#e6d9a8', patchDark: '#d2c592', speck: ['#f5f1e6', '#b8b09a', '#f0d890'] },
    border: 'clouds', borderColors: ['#e8eef5', '#d5dfea', '#c2cfdd', '#f5f8fb'],
    patches: 0.3,
    props: { pillar: 4, crystal: 2, fruit: 1, sacredUrn: 1, unstableCrystal: 0.7, crackedPillar: 0.7 }, propCount: [7, 9],
    zones: [{ type: 'spring', count: [1, 1], size: [24, 28] }],
    spawns: { mythic: 25, god: 8, humanoid: 25, elemental: 20, bird: 20 },
    elements: { default: { electric: 25, water: 25, fire: 25, earth: 25 } },
  },
  // ---------- v0.32: a escada continua do 51 ao 100 ----------
  snow: {
    name: 'Colina Nevada', levels: [51, 58], order: 9,
    desc: 'Encostas de neve funda, pinheiros e lagos congelados. O vento corta e as nevascas chegam sem aviso.',
    ground: { base: '#e6edf3', dark: '#cbd6e1', light: '#f7fafc', patch: '#9aa6b2', patchDark: '#7e8a96', speck: ['#ffffff', '#b8c6d4', '#8fd8ff'] },
    border: 'trees', borderColors: ['#1f3a36', '#2c4f48', '#dfe9f1', '#f5f9fc'],
    patches: 0.32,
    props: { rock: 3, bigRock: 1, crystal: 2, unstableCrystal: 0.8, crate: 1, lowWall: 0.8, waterBarrel: 0.5, barricade: 0.5 }, propCount: [7, 10],
    zones: [],
    spawns: { canine: 24, feline: 20, bird: 16, elemental: 14, humanoid: 12, mythic: 6, aberration: 4 },
    elements: { default: { water: 50, electric: 20, earth: 20, fire: 10 } },
  },
  lab: {
    name: 'Laboratório Destruído', levels: [59, 66], order: 10,
    desc: 'Um complexo de pesquisa em ruínas, tomado por mato e poças tóxicas. Os experimentos fugiram.',
    ground: { base: '#5a6150', dark: '#474d3f', light: '#6f7762', patch: '#5c6470', patchDark: '#474e58', speck: ['#9cf06a', '#3a4034', '#c8d0d8'] },
    border: 'ruins', borderColors: ['#2c3138', '#3c434c', '#20242a', '#58616e'],
    patches: 0.4,
    props: { crate: 2, oilBarrel: 1.5, waterBarrel: 1, powderKeg: 1, unstableCrystal: 1, barricade: 1, lowWall: 1, sporeShroom: 0.8, pillar: 0.6 }, propCount: [8, 11],
    zones: [{ type: 'oil', count: [1, 2], size: [22, 30] }],
    spawns: { aberration: 34, humanoid: 18, elemental: 16, reptile: 12, canine: 8, ghost: 8, mythic: 4 },
    elements: { default: { electric: 40, earth: 25, fire: 20, water: 15 } },
  },
  core: {
    name: 'Núcleo da Terra', levels: [67, 74], order: 11,
    desc: 'Cavernas no fundo do mundo: rios de magma, cristais do tamanho de casas e um calor que não acaba.',
    ground: { base: '#3a3036', dark: '#2a2228', light: '#4c4048', patch: '#5a3a3a', patchDark: '#452c2c', speck: ['#b98cff', '#1c1619', '#ff8a3d'] },
    border: 'cliffs', borderColors: ['#1e181c', '#2c2329', '#141013', '#3e3239'],
    patches: 0.36,
    props: { crystal: 3, volcanic: 2, bigRock: 1.5, rock: 2, unstableCrystal: 1.2, geyser: 1, crackedPillar: 0.8, powderKeg: 0.5 }, propCount: [8, 11],
    zones: [{ type: 'lava', count: [2, 3], size: [20, 30] }],
    spawns: { elemental: 28, reptile: 22, aberration: 16, mythic: 12, canine: 8, ghost: 8, god: 1 },
    elements: {
      default: { fire: 40, earth: 40, electric: 15, water: 5 },
      elemental: { fire: 45, earth: 45, electric: 10, water: 0 },
    },
  },
  paradise: {
    name: 'O Paraíso', levels: [75, 82], order: 12,
    desc: 'Jardins de luz acima de todas as nuvens. Os ecos dos antigos guardiões ainda cantam aqui.',
    ground: { base: '#a8d48a', dark: '#90c074', light: '#c4e6a4', patch: '#efe2b0', patchDark: '#d8c890', speck: ['#fff6c8', '#ffffff', '#f6c8e0'] },
    border: 'clouds', borderColors: ['#fff8e6', '#f6ecd0', '#e8dcb8', '#ffffff'],
    patches: 0.3,
    props: { pillar: 2, sacredUrn: 2, crystal: 2, fruit: 1.5, bush: 1, crackedPillar: 0.8, hive: 0.4 }, propCount: [7, 9],
    zones: [{ type: 'spring', count: [1, 2], size: [22, 28] }],
    spawns: { god: 14, mythic: 22, bird: 22, humanoid: 18, elemental: 14, fish: 6, feline: 6 },
    elements: { default: { water: 30, electric: 25, fire: 25, earth: 20 } },
  },
  void: {
    name: 'O Vazio', levels: [83, 100], order: 13,
    desc: 'Ilhas de pedra soltas no nada, entre estrelas que não piscam. Quanto mais fundo, mais antigo o que vive ali.',
    ground: { base: '#2c2440', dark: '#201a30', light: '#3c3254', patch: '#4a3e66', patchDark: '#382e50', speck: ['#e9d8ff', '#140f20', '#8fd8ff'] },
    border: 'clouds', borderColors: ['#1a1428', '#241c38', '#120e1c', '#34284e'],
    patches: 0.34,
    props: { crystal: 3, pillar: 1.5, crackedPillar: 1.5, unstableCrystal: 1.5, bigRock: 1, sacredUrn: 0.6 }, propCount: [7, 10],
    zones: [{ type: 'storm', count: [1, 2], size: [20, 28] }],
    spawns: { mythic: 26, ghost: 22, god: 8, aberration: 16, elemental: 16, humanoid: 10, feline: 4 },
    elements: { default: { electric: 35, water: 25, fire: 20, earth: 20 } },
  },
};
const BIOME_IDS = Object.keys(BIOMES).sort((a, b) => BIOMES[a].order - BIOMES[b].order);

// Dificuldade estratégica da região (0 a 3): tática da IA de selvagens e treinadores e comportamentos
// do Alfa (ver js/battle.js). Cresce com a história — inimigos mais espertos, não só com mais números.
function regionTier(biomeId) {
  const o = BIOMES[biomeId] ? BIOMES[biomeId].order : 1;
  return o <= 2 ? 0 : o <= 4 ? 1 : o <= 6 ? 2 : 3;   // (do Santuário em diante: 3, a tática mais esperta)
}
// o bando caça junto (v0.42): tática e comportamentos (uivo, cerco, emboscada) de uma região acima, até 3
function packTierOf(tier) { return Math.min(3, (tier | 0) + 1); }

// Nomes de treinadores NPC
// [nome, gênero] — o título concorda com o gênero do nome
const TRAINER_NAMES = [['Yuki', 'f'], ['Omar', 'm'], ['Freya', 'f'], ['Luca', 'm'], ['Amina', 'f'], ['Sven', 'm'], ['Kai', 'm'], ['Elif', 'f'], ['Mila', 'f'], ['Rohan', 'm'],
  ['Noor', 'f'], ['Emil', 'm'], ['Anya', 'f'], ['Tariq', 'm'], ['Keala', 'f'], ['Dmitri', 'm'], ['Kofi', 'm'], ['Zuri', 'f'], ['Hugo', 'm'], ['Aiko', 'f']];
// [masculino, feminino]
const TRAINER_TITLES = {
  forest: [['Escoteiro', 'Escoteira'], ['Lenhador', 'Lenhadora'], ['Caçador', 'Caçadora']],
  river: [['Pescador', 'Pescadora'], ['Nadador', 'Nadadora'], ['Barqueiro', 'Barqueira']],
  swamp: [['Bruxo', 'Bruxa'], ['Explorador', 'Exploradora'], ['Herbalista', 'Herbalista']],
  mountain: [['Alpinista', 'Alpinista'], ['Mineiro', 'Mineira'], ['Monge', 'Monja']],
  plains: [['Cavaleiro', 'Cavaleira'], ['Cientista', 'Cientista'], ['Andarilho', 'Andarilha']],
  volcano: [['Ferreiro', 'Ferreira'], ['Vulcanólogo', 'Vulcanóloga'], ['Domador', 'Domadora']],
  ruins: [['Médium', 'Médium'], ['Coveiro', 'Coveira'], ['Arqueólogo', 'Arqueóloga']],
  sanctuary: [['Sacerdote', 'Sacerdotisa'], ['Guardião', 'Guardiã'], ['Oráculo', 'Oráculo']],
  snow: [['Esquiador', 'Esquiadora'], ['Montanhista', 'Montanhista'], ['Observador', 'Observadora']],
  lab: [['Pesquisador', 'Pesquisadora'], ['Engenheiro', 'Engenheira'], ['Sobrevivente', 'Sobrevivente']],
  core: [['Espeleólogo', 'Espeleóloga'], ['Mineiro do Fundo', 'Mineira do Fundo'], ['Forjador', 'Forjadora']],
  paradise: [['Peregrino', 'Peregrina'], ['Arauto', 'Arauta'], ['Jardineiro Celeste', 'Jardineira Celeste']],
  void: [['Andarilho do Vazio', 'Andarilha do Vazio'], ['Vidente', 'Vidente'], ['Último Guardião', 'Última Guardiã']],
};

// Escolhe o elemento de um monstro de uma família neste bioma
function biomeElementWeights(biomeId, familyId) {
  const b = BIOMES[biomeId];
  if (!b) return { water: 25, electric: 25, fire: 25, earth: 25 };
  return b.elements[familyId] || b.elements.default;
}
