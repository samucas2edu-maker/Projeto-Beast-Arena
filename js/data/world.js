'use strict';
// =============================================================
// Mundo: definições usadas pelos DOIS lados (servidor e aparelho).
// Os mapas em si ficam em conteudo/mapas/*.json (o servidor os
// carrega, confere e envia ao aparelho quando o jogador entra).
//
// Um mapa é uma grade de células de WORLD_TILE px:
//  - ground: uma linha de texto por fileira, 1 letra por célula (TERRAIN)
//  - objects: [tipo, x, y] (WORLD_OBJECTS); x,y = célula do "pé" do objeto
// Andar: 8 direções, sem cortar quina de obstáculo. Quem decide o
// caminho é o servidor (o aparelho só pede "quero ir para x,y").
// =============================================================

const WORLD_TILE = 16;          // px de arte por célula
const WORLD_SPEED = 4.2;        // células por segundo (jogadores)
const MONSTER_SPEED = 2.2;      // células por segundo (monstros passeando)
const BOSS_SPEED = 1.1;         // chefes passeiam na metade da velocidade (são enormes)
const TALK_RANGE = 1;           // distância (em células, Chebyshev) para falar com NPC
const ENGAGE_RANGE = 2;         // distância para enfrentar um monstro do mapa (peixe na água: da margem, até aqui)
const BOSS_RANGE = 4;           // distância para entrar na sala do chefe (e continuar nela)
const BOSS_ROAM = 5;            // o chefe passeia até 5 células de onde ele mora
const MAX_PATH = 90;            // passos por pedido de movimento
const CHANNEL_COOLDOWN = 60;    // segundos entre duas trocas de canal (v0.41, pedido do dono do jogo; o servidor confere)
// Músicas (v0.37, js/songs.js): cada área tem a do mapa, a da luta e a do chefe. As áreas são as regiões (os biomas,
// a música que o mapa toca sem o campo "music") e estas, que um mapa escolhe pelo campo "music"
const MUSIC_AREAS = ['vila', 'desafios'];
// Ilha dos Desafios (v0.37): grupo mínimo para entrar e lutar, e até onde do líder (células) quem é do grupo entra na luta
const CHALLENGE_PLAYERS = 2;
const CHALLENGE_NEAR = 6;

// Terrenos (letra na grade). walk: dá para andar. art: estilo de pintura (js/worldart.js)
const TERRAIN = {
  g: { name: 'Grama', walk: true, art: 'grass' },
  G: { name: 'Grama alta', walk: true, art: 'tall' },
  d: { name: 'Terra', walk: true, art: 'dirt' },
  s: { name: 'Areia', walk: true, art: 'sand' },
  p: { name: 'Calçamento', walk: true, art: 'paving' },
  o: { name: 'Calçada portuguesa', walk: true, art: 'calcada' },      // praça da vila (onda preta; a beira se desfaz no chão em volta)
  r: { name: 'Mosaico do Sol', walk: true, art: 'sun' },              // o sol no meio da praça (elipse na região)
  m: { name: 'Lama', walk: true, art: 'mud' },
  b: { name: 'Ponte', walk: true, art: 'bridge' },
  w: { name: 'Água', walk: false, art: 'water' },
  l: { name: 'Lava', walk: false, art: 'lava' },
  c: { name: 'Penhasco', walk: false, art: 'cliff' },
  v: { name: 'Vazio (nuvens)', walk: false, art: 'void' },
  // interiores (estabelecimentos da vila). A face da parede combina com o piso da sala (js/worldart.js)
  f: { name: 'Piso de madeira', walk: true, art: 'floor' },
  t: { name: 'Piso de azulejo', walk: true, art: 'tile' },             // Casa de Cura
  k: { name: 'Piso de ladrilho xadrez', walk: true, art: 'checker' },  // Laboratório
  x: { name: 'Parede', walk: false, art: 'wall' },
  // (v0.32) gelo (lago congelado: anda por cima), lodo tóxico (poças do laboratório) e o abismo do Vazio
  z: { name: 'Gelo', walk: true, art: 'ice' },
  y: { name: 'Lodo tóxico', walk: false, art: 'toxic' },
  j: { name: 'Abismo', walk: false, art: 'abyss' },
};
const TERRAIN_IDS = Object.keys(TERRAIN);

// Objetos do mapa. foot: [largura, altura] em células bloqueadas a partir do pé
// (x..x+w-1, y-h+1..y). block:false = enfeite que não bloqueia.
const WORLD_OBJECTS = {
  tree:      { name: 'Árvore', foot: [1, 1] },
  pine:      { name: 'Pinheiro', foot: [1, 1] },
  deadTree:  { name: 'Árvore seca', foot: [1, 1] },
  palm:      { name: 'Palmeira', foot: [1, 1] },
  bush:      { name: 'Arbusto', foot: [1, 1] },
  rock:      { name: 'Pedra', foot: [1, 1] },
  bigRock:   { name: 'Rochedo', foot: [2, 2] },
  crystal:   { name: 'Cristal', foot: [1, 1] },
  pillar:    { name: 'Pilar', foot: [1, 1] },
  tombstone: { name: 'Lápide', foot: [1, 1] },
  crate:     { name: 'Caixote', foot: [1, 1] },
  barrel:    { name: 'Barril', foot: [1, 1] },
  fence:     { name: 'Cerca', foot: [1, 1] },
  lamp:      { name: 'Poste', foot: [1, 1] },
  sign:      { name: 'Placa', foot: [1, 1] },
  well:      { name: 'Poço', foot: [2, 1] },
  house:     { name: 'Casa', foot: [4, 2] },
  bigHouse:  { name: 'Casarão', foot: [6, 3] },
  tent:      { name: 'Tenda', foot: [3, 2] },
  statue:    { name: 'Estátua', foot: [2, 1] },
  // praça da vila
  fountain:  { name: 'Chafariz', foot: [4, 2] },
  planter:   { name: 'Canteiro', foot: [3, 2] },
  bench:     { name: 'Banco', foot: [2, 1] },
  // pedreira: rocha cortada em degraus com veios de cobre (minério de nível 1 na vila)
  quarry:    { name: 'Pedreira', foot: [3, 2] },
  rod:       { name: 'Para-raios', foot: [1, 1] },
  volcanic:  { name: 'Rocha vulcânica', foot: [1, 1] },
  reeds:     { name: 'Juncos', foot: [1, 1], block: false },
  flowers:   { name: 'Flores', foot: [1, 1], block: false },
  mushroom:  { name: 'Cogumelos', foot: [1, 1], block: false },
  stump:     { name: 'Toco', foot: [1, 1] },
  // construções e marcos
  // estabelecimentos da vila: cada um com o seu desenho (o pé é o da casa ou do casarão)
  clinic:    { name: 'Casa de Cura', foot: [6, 3] },
  lab:       { name: 'Laboratório', foot: [4, 2] },
  shop:      { name: 'Empório', foot: [4, 2] },
  coliseum:  { name: 'Coliseu', foot: [8, 4] },
  bell:      { name: 'Sino da Alvorada', foot: [3, 2] },
  windmill:  { name: 'Moinho', foot: [2, 2] },
  stall:     { name: 'Barraca de feira', foot: [2, 1] },
  altar:     { name: 'Altar', foot: [2, 1] },
  machine:   { name: 'Máquina da Ferrolho', foot: [2, 2] },
  // acampamentos, vila e trabalho
  campfire:  { name: 'Fogueira', foot: [1, 1] },
  logs:      { name: 'Toras', foot: [2, 1] },
  cart:      { name: 'Carroça', foot: [2, 1] },
  boat:      { name: 'Barco', foot: [2, 1] },
  torch:     { name: 'Tocha', foot: [1, 1] },
  crops:     { name: 'Plantação', foot: [1, 1] },
  scarecrow: { name: 'Espantalho', foot: [1, 1] },
  mailbox:   { name: 'Caixa do correio', foot: [1, 1] },
  banner:    { name: 'Bandeira', foot: [1, 1] },
  ferrolhoBanner: { name: 'Bandeira da Ferrolho', foot: [1, 1] },
  cage:      { name: 'Jaula', foot: [1, 1] },
  // enfeites que não bloqueiam
  lilypad:   { name: 'Vitória-régia', foot: [1, 1], block: false },
  bones:     { name: 'Ossos', foot: [1, 1], block: false },
  // móveis dos estabelecimentos (interiores)
  counter:   { name: 'Balcão', foot: [3, 1] },
  shelf:     { name: 'Estante', foot: [2, 1] },
  bed:       { name: 'Leito', foot: [1, 2] },
  labTable:  { name: 'Bancada', foot: [2, 1] },
  plant:     { name: 'Vaso de planta', foot: [1, 1] },
  rug:       { name: 'Tapete', foot: [3, 2], block: false },
  weapons:   { name: 'Suporte de armas', foot: [2, 1] },
  cabinet:   { name: 'Armário de remédios', foot: [2, 1] },   // Casa de Cura
  tank:      { name: 'Tanque de cultivo', foot: [1, 1] },     // Laboratório
  goods:     { name: 'Prateleira de mercadorias', foot: [2, 1] },   // Empório
  // Oficina das Profissões (na vila)
  workbench: { name: 'Bancada das Profissões', foot: [3, 1] },
};
const WORLD_OBJECT_IDS = Object.keys(WORLD_OBJECTS);

// Variante do desenho de cada objeto do mapa (a mesma no aparelho e nas ferramentas). As construções que se repetem
// (casas, casarões, tendas, barracas) ganham estilos diferentes pela ordem em que aparecem no mapa: duas só se
// repetem depois de usar todos os estilos (OBJECT_STYLES; casa e casarão dividem a sequência; o teste confere a
// vila). As casas começam pelo estilo do bioma (HOME_STYLE_OF: 0 enxaimel, 1 pedra, 2 toras, 3 taipa com sapê);
// o resto sai da posição.
const OBJECT_STYLES = { house: 4, bigHouse: 4, tent: 2, stall: 4, planter: 2 };
const HOME_STYLE_OF = { forest: 3, river: 2, swamp: 2, mountain: 1, plains: 3, volcano: 1, ruins: 1, sanctuary: 0, snow: 2, lab: 1, core: 1, paradise: 0, void: 1 };
function objectVariants(map) {
  const n = {}, base = hashString(String(map.id || ''));
  return map.objects.map(([type, x, y]) => {
    const styles = OBJECT_STYLES[type];
    if (styles) {
      const home = type === 'house' || type === 'bigHouse', key = home ? 'home' : type;
      const k = n[key] || 0;
      n[key] = k + 1;
      return ((home && HOME_STYLE_OF[map.biome] != null ? HOME_STYLE_OF[map.biome] : base) + k) % styles;
    }
    if (type === 'crops') return ((y >> 1) + (x >> 3)) % 4;   // canteiros inteiros com a mesma planta
    return hash2(x, y, 5) * 4 | 0;
  });
}

// Emotes (balão sobre o personagem)
const EMOTES = {
  wave: 'Oi!', happy: ':)', sad: ':(', love: '<3', wow: '!', think: '...', gg: 'GG', lol: 'haha',
};
const EMOTE_IDS = Object.keys(EMOTES);

// Grade de passagem de um mapa: 1 = livre, 0 = bloqueado (terreno ou objeto)
// água por onde se navega (v0.29: barco ou montaria que nada ou voa): água funda ("w") sem objeto que bloqueie
// (tronco morto, rocha, barco ancorado); vitórias-régias e juncos não bloqueiam
function buildWaterGrid(map) {
  const W = map.width, H = map.height;
  const grid = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map.ground[y][x] === 'w') grid[y * W + x] = 1;
  for (const o of map.objects) {
    const def = WORLD_OBJECTS[o[0]];
    if (!def || def.block === false) continue;
    const [fw, fh] = def.foot;
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
      const x = o[1] + i, y = o[2] - j;
      if (x >= 0 && y >= 0 && x < W && y < H) grid[y * W + x] = 0;
    }
  }
  return grid;
}
// por onde voa quem está montado numa sela que voa (v0.33): por cima de tudo (objetos, água, lava, penhascos, nuvens,
// paredes em ruínas), sem sair do mapa; quem usa marca os NPCs (servidor: os que todos veem; aparelho: os visíveis).
// Dentro dos estabelecimentos (mapas "private") ninguém voa: a grade é a de andar. A Ilha dos Desafios também é
// "private" (uma cópia por grupo), mas é ao ar livre: lá se voa (v0.49; antes as montarias que voam ficavam presas
// nos obstáculos dela)
function buildFlyGrid(map) {
  if (map.private && !map.challenge) return buildWalkGrid(map);
  return new Uint8Array(map.width * map.height).fill(1);
}
function buildWalkGrid(map) {
  const W = map.width, H = map.height;
  const grid = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const row = map.ground[y];
    for (let x = 0; x < W; x++) {
      const t = TERRAIN[row[x]];
      grid[y * W + x] = t && t.walk ? 1 : 0;
    }
  }
  for (const o of map.objects) {
    const def = WORLD_OBJECTS[o[0]];
    if (!def || def.block === false) continue;
    const [fw, fh] = def.foot;
    for (let j = 0; j < fh; j++) {
      for (let i = 0; i < fw; i++) {
        const x = o[1] + i, y = o[2] - j;
        if (x >= 0 && y >= 0 && x < W && y < H) grid[y * W + x] = 0;
      }
    }
  }
  return grid;
}

// distância em células (8 direções)
const cellDist = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

// duração de cada passo de um caminho (o toque no chão e a ida até NPCs, monstros e recursos): a diagonal leva raiz de
// 2, para a velocidade na tela ser a mesma em qualquer direção (v0.45, pedido do dono do jogo: "o personagem parece
// acelerar quando andamos na diagonal"; na v0.41 o passo diagonal tinha passado a levar o tempo do reto, e andava
// 41% mais rápido). A tela anda igual (js/world.js, update)
function pathTimes(path, speed) {
  const out = [0];
  let t = 0;
  for (let i = 1; i < path.length; i++) {
    const diag = path[i][0] !== path[i - 1][0] && path[i][1] !== path[i - 1][1];
    t += (diag ? Math.SQRT2 : 1) / speed;
    out.push(t);
  }
  return out;
}

// ---------- Movimento livre (v0.45: o analógico e as setas/WASD) ----------
// Pedido do dono do jogo: "girando o analógico para fazer um círculo, o personagem nunca completa uma movimentação
// circular". O analógico pedia trechos de casa em casa em 8 direções e só virava ao terminar o passo; agora anda na
// direção do dedo (FREE_DIR_N direções), na mesma velocidade em qualquer uma, e para na hora ao soltar. O aparelho anda
// na hora e manda ao servidor, a cada FREE_SEND ms, os passos que deu (FREE_TICK ms cada, com a direção de cada um); o
// servidor dá os mesmos passos com esta mesma conta (freeMove: só + e *, igual em qualquer navegador), confere o
// relógio (ninguém anda mais do que o tempo deixa) e, se o fim não bater, corrige o aparelho (server/world.js, onStick).
// A posição é em células, com fração (o meio da célula é o número inteiro); a célula ocupada é a arredondada.
const FREE_TICK = 20;             // ms por passo da simulação (o aparelho e o servidor dão os mesmos passos)
const FREE_DIR_N = 64;            // direções do analógico
const FREE_SEND = 100;            // ms entre dois envios ao servidor enquanto anda
const FREE_DIRS = Array.from({ length: FREE_DIR_N }, (_, i) => {
  const a = i * 2 * Math.PI / FREE_DIR_N, c = dcos(a), s = dsin(a);
  return [Math.abs(c) < 1e-12 ? 0 : c, Math.abs(s) < 1e-12 ? 0 : s];
});
// a direção (0 a FREE_DIR_N - 1) de um vetor de tela (x para a direita, y para baixo)
const freeDirOf = (vx, vy) => ((Math.round(datan2(vy, vx) / (2 * Math.PI / FREE_DIR_N)) % FREE_DIR_N) + FREE_DIR_N) % FREE_DIR_N;
// pode passar de (x, y) para (nx, ny)? A célula nova (arredondada) tem que dar para pisar e, entrando nela na diagonal,
// as duas do lado também (não corta quina, como o A*)
function freeOk(x, y, nx, ny, walk) {
  const cx = Math.round(x), cy = Math.round(y), tx = Math.round(nx), ty = Math.round(ny);
  if (tx === cx && ty === cy) return true;
  if (!walk(tx, ty)) return false;
  return tx === cx || ty === cy || (walk(tx, cy) && walk(cx, ty));
}
// um passo (FREE_TICK ms) na direção d, a `speed` células por segundo; encostando numa parede, desliza por ela
function freeMove(x, y, d, speed, walk) {
  const v = FREE_DIRS[d], step = speed * FREE_TICK / 1000;
  const nx = x + v[0] * step, ny = y + v[1] * step;
  if (freeOk(x, y, nx, ny, walk)) return [nx, ny];
  if (v[0] !== 0 && freeOk(x, y, nx, y, walk)) return [nx, y];
  if (v[1] !== 0 && freeOk(x, y, x, ny, walk)) return [x, ny];
  return [x, y];
}
