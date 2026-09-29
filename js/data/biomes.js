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
const PROP_DEFS = {
  rock:      { name: 'Pedra', label: 'uma Pedra', radius: 15, solid: true,  throwable: true,  weight: 1.0, power: 16, hp: 60 },
  bigRock:   { name: 'Rochedo', label: 'um Rochedo', radius: 21, solid: true,  throwable: false, hp: 0 },
  crate:     { name: 'Caixote', label: 'um Caixote', radius: 12,  solid: true,  throwable: true,  weight: 0.7, power: 12, hp: 25, drop: 'fruit' },
  bush:      { name: 'Arbusto', label: 'um Arbusto', radius: 17, solid: false, cover: 0.35 },
  crystal:   { name: 'Cristal', label: 'um Cristal', radius: 9,  solid: false, use: 'energy', amount: 35 },
  fruit:     { name: 'Abóbora', label: 'uma Abóbora', radius: 9,  solid: false, use: 'heal', amount: 0.25 },
  mushroom:  { name: 'Cogumelo Brilhante', label: 'um Cogumelo Brilhante', radius: 8, solid: false, use: 'energy', amount: 25 },
  tombstone: { name: 'Lápide', label: 'uma Lápide', radius: 11,  solid: true,  throwable: false, hp: 0 },
  pillar:    { name: 'Pilar', label: 'um Pilar', radius: 12,  solid: true,  throwable: false, hp: 0 },
  volcanic:  { name: 'Rocha Vulcânica', label: 'uma Rocha Vulcânica', radius: 13,  solid: true,  throwable: true,  weight: 1.1, power: 18, hp: 20, explosive: { power: 22, radius: 38 } },
  rod:       { name: 'Para-raios', label: 'um Para-raios', radius: 8,  solid: true,  throwable: false, hp: 0, rod: { every: 7, radius: 36, power: 8 } },
  reeds:     { name: 'Juncos', label: 'uns Juncos', radius: 14, solid: false, cover: 0.3 },
  // erguida pela habilidade Muralha: some sozinha depois de alguns segundos
  wall:      { name: 'Muralha', label: 'a Muralha', radius: 10, solid: true, throwable: false, hp: 40, temp: true },
};

// Zonas fixas do mapa ("espaços interativos")
//  water  : Molhado; lento para não-peixes; peixes nadam +25% mais rápido
//  mud    : Enlameado; -35% de movimento
//  lava   : dano de fogo periódico (pode causar reações)
//  storm  : Eletrizado + choques leves
//  spring : fonte curativa (+1,5% de vida a cada 0,5s)
const ZONE_DEFS = {
  water:  { name: 'Água',          element: 'water',    harmful: false },
  mud:    { name: 'Lama',          element: 'earth',    harmful: true },
  lava:   { name: 'Lava',          element: 'fire',     harmful: true },
  storm:  { name: 'Campo Elétrico',element: 'electric', harmful: true },
  spring: { name: 'Fonte Sagrada', element: null,       harmful: false },
};

// Cores do cenário (pixel art procedural)
const BIOMES = {
  forest: {
    name: 'Bosque Verdejante', levels: [1, 5], order: 1,
    desc: 'Floresta tranquila com clareiras. Ótimo lugar para começar.',
    ground: { base: '#5d8f3b', dark: '#4a7a2e', light: '#77a84a', patch: '#b08f58', patchDark: '#94764a', speck: ['#8fbf5a', '#3f6b27', '#d7c16b'] },
    border: 'trees', borderColors: ['#2f5a24', '#3d6e2c', '#24461c', '#4f8236'],
    patches: 0.42,
    props: { rock: 3, bush: 3, crate: 1, fruit: 1, crystal: 1 }, propCount: [6, 9],
    zones: [],
    spawns: {
      canine: 25, feline: 20, bird: 20, reptile: 15, humanoid: 10, aberration: 4, elemental: 4, mythic: 0.6,
    },
    elements: { default: { earth: 45, water: 20, electric: 15, fire: 20 } },
  },
  river: {
    name: 'Rio Cristalino', levels: [2, 7], order: 2,
    desc: 'Margens de um rio limpo. Peixes de água por toda parte.',
    ground: { base: '#6a9a45', dark: '#57853a', light: '#86b35a', patch: '#d8c38a', patchDark: '#bca772', speck: ['#9ccc68', '#4b7a31', '#f0e2a8'] },
    border: 'trees', borderColors: ['#2f6b3a', '#3b7d45', '#255a2f', '#4d8f52'],
    patches: 0.3,
    props: { rock: 3, reeds: 3, bush: 1, fruit: 1, crate: 1 }, propCount: [6, 9],
    zones: [{ type: 'water', count: [2, 3], size: [26, 40] }],
    spawns: { fish: 45, bird: 20, reptile: 20, canine: 10, elemental: 5 },
    elements: {
      default: { water: 45, earth: 25, electric: 20, fire: 10 },
      fish: { water: 70, electric: 15, earth: 15, fire: 0 }, // peixe de fogo: impossível no rio
    },
  },
  swamp: {
    name: 'Pântano Sombrio', levels: [4, 9], order: 3,
    desc: 'Lama, juncos e névoa. Aberrações e fantasmas espreitam.',
    ground: { base: '#4f5e36', dark: '#414f2c', light: '#667a45', patch: '#5c4a33', patchDark: '#4a3b28', speck: ['#788a4f', '#34402a', '#8a7a4a'] },
    border: 'deadTrees', borderColors: ['#2c3322', '#3a4229', '#22281b', '#4a4f33'],
    patches: 0.5,
    props: { reeds: 3, mushroom: 2, rock: 2, bush: 1, crate: 1 }, propCount: [6, 9],
    zones: [{ type: 'mud', count: [2, 3], size: [24, 36] }, { type: 'water', count: [1, 1], size: [22, 30] }],
    spawns: { aberration: 25, ghost: 18, reptile: 22, fish: 15, humanoid: 10, bird: 8 },
    elements: {
      default: { earth: 40, water: 35, electric: 15, fire: 10 },
      fish: { water: 55, earth: 35, electric: 10, fire: 0 },
    },
  },
  mountain: {
    name: 'Montanha Rochosa', levels: [6, 12], order: 4,
    desc: 'Encostas pedregosas cheias de rochas para arremessar.',
    ground: { base: '#8a8378', dark: '#766f65', light: '#a39c90', patch: '#6f6a60', patchDark: '#5d5850', speck: ['#b8b2a6', '#5a554d', '#e8e6e0'] },
    border: 'cliffs', borderColors: ['#5c574f', '#6d675e', '#4a463f', '#7d776c'],
    patches: 0.35,
    props: { rock: 5, bigRock: 2, crystal: 1, crate: 1 }, propCount: [7, 10],
    zones: [],
    // Nenhum peixe aparece na montanha
    spawns: { bird: 25, reptile: 20, canine: 20, elemental: 15, humanoid: 10, mythic: 4 },
    elements: { default: { earth: 50, electric: 20, fire: 20, water: 10 } },
  },
  plains: {
    name: 'Planície Tempestuosa', levels: [8, 14], order: 5,
    desc: 'Campos abertos atingidos por raios. Para-raios eletrizam quem chega perto.',
    ground: { base: '#9a9a4a', dark: '#85853d', light: '#b3b35e', patch: '#7d7a55', patchDark: '#69674a', speck: ['#c9c978', '#6d6d33', '#e8e39a'] },
    border: 'grass', borderColors: ['#6b6b30', '#7b7b38', '#5a5a28', '#8a8a44'],
    patches: 0.3,
    props: { rod: 2, rock: 2, bush: 2, crystal: 1, fruit: 1 }, propCount: [6, 8],
    zones: [{ type: 'storm', count: [1, 2], size: [22, 30] }],
    spawns: { canine: 22, feline: 22, bird: 20, elemental: 16, humanoid: 12, mythic: 3 },
    elements: { default: { electric: 50, earth: 20, fire: 15, water: 15 } },
  },
  volcano: {
    name: 'Cratera Vulcânica', levels: [10, 18], order: 6,
    desc: 'Rios de lava e rochas que explodem ao serem atingidas.',
    ground: { base: '#3d3433', dark: '#2f2827', light: '#524645', patch: '#5a3a2e', patchDark: '#4a2e25', speck: ['#6b5a55', '#221c1b', '#ff8a3d'] },
    border: 'cliffs', borderColors: ['#2a2221', '#3a2e2c', '#1e1817', '#4a3b38'],
    patches: 0.35,
    props: { volcanic: 3, rock: 2, bigRock: 1, crystal: 1 }, propCount: [6, 8],
    zones: [{ type: 'lava', count: [2, 3], size: [20, 32] }],
    spawns: { elemental: 25, reptile: 25, aberration: 18, canine: 10, mythic: 7, humanoid: 8 },
    elements: {
      default: { fire: 55, earth: 30, electric: 10, water: 5 },
      reptile: { fire: 60, earth: 35, electric: 5, water: 0 },
    },
  },
  ruins: {
    name: 'Ruínas Assombradas', levels: [12, 20], order: 7,
    desc: 'Um cemitério antigo entre colunas quebradas. Fantasmas vagam por aqui.',
    ground: { base: '#5a566b', dark: '#4a475a', light: '#6d6980', patch: '#7a7568', patchDark: '#66625a', speck: ['#8a86a0', '#3a3848', '#a09a8a'] },
    border: 'ruins', borderColors: ['#3a3848', '#48455a', '#2c2a38', '#5a566b'],
    patches: 0.45,
    props: { tombstone: 4, pillar: 2, bush: 1, crystal: 1, crate: 1 }, propCount: [7, 10],
    zones: [],
    spawns: { ghost: 35, aberration: 20, humanoid: 20, feline: 12, god: 1.2, mythic: 3 },
    elements: { default: { earth: 30, water: 25, electric: 25, fire: 20 } },
  },
  sanctuary: {
    name: 'Santuário Celeste', levels: [18, 30], order: 8,
    desc: 'Templo acima das nuvens com uma fonte sagrada. Dizem que deuses aparecem aqui.',
    ground: { base: '#d8d2c0', dark: '#c4bda8', light: '#ece7d8', patch: '#e6d9a8', patchDark: '#d2c592', speck: ['#f5f1e6', '#b8b09a', '#f0d890'] },
    border: 'clouds', borderColors: ['#e8eef5', '#d5dfea', '#c2cfdd', '#f5f8fb'],
    patches: 0.3,
    props: { pillar: 4, crystal: 2, fruit: 1 }, propCount: [6, 8],
    zones: [{ type: 'spring', count: [1, 1], size: [24, 28] }],
    spawns: { mythic: 25, god: 8, humanoid: 25, elemental: 20, bird: 20 },
    elements: { default: { electric: 25, water: 25, fire: 25, earth: 25 } },
  },
};
const BIOME_IDS = Object.keys(BIOMES).sort((a, b) => BIOMES[a].order - BIOMES[b].order);

// Dificuldade estratégica da região (0 a 3): tática da IA de selvagens e treinadores e comportamentos
// do Alfa (ver js/battle.js). Cresce com a história — inimigos mais espertos, não só com mais números.
function regionTier(biomeId) {
  const o = BIOMES[biomeId] ? BIOMES[biomeId].order : 1;
  return o <= 2 ? 0 : o <= 4 ? 1 : o <= 6 ? 2 : 3;
}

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
};

// Escolhe o elemento de um monstro de uma família neste bioma
function biomeElementWeights(biomeId, familyId) {
  const b = BIOMES[biomeId];
  if (!b) return { water: 25, electric: 25, fire: 25, earth: 25 };
  return b.elements[familyId] || b.elements.default;
}
