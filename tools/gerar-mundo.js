// =============================================================
// Gera o conteúdo PROVISÓRIO do mundo em conteudo/ (vila + 8 regiões,
// NPCs, diálogos, missões e duas arenas de exemplo). Serve só para o
// jogo ficar jogável enquanto os mapas, NPCs e a história de verdade
// são criados (no editor tools/editor-mapas.html ou à mão).
//
//   node tools/gerar-mundo.js            cria só os arquivos que faltam
//   node tools/gerar-mundo.js --forcar   sobrescreve TUDO (cuidado!)
//
// Tudo que sai daqui leva "placeholder": true (aparece como PROVISÓRIO).
// =============================================================
'use strict';
const fs = require('fs');
const path = require('path');
const { loadShared } = require('../server/shared');
const { stringifyContent, CONTENT_DIR } = require('../server/content');

const G = loadShared();
const FORCE = process.argv.includes('--forcar');
const OUT = CONTENT_DIR;
const written = [], kept = [];
function save(rel, data) {
  const file = path.join(OUT, rel);
  if (fs.existsSync(file) && !FORCE) { kept.push(rel); return; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, stringifyContent(data));
  written.push(rel);
}

// ---------------- grade ----------------
function grid(W, H, ch) { return Array.from({ length: H }, () => Array(W).fill(ch)); }
const rows = (g) => g.map((r) => r.join(''));

const SIDES = { e: 'e', w: 'w', n: 'n', s: 's' };
const OPP = { e: 'w', w: 'e', n: 's', s: 'n' };
// meio de cada lado e célula de chegada (2 para dentro)
function exitInfo(W, H, side) {
  const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
  switch (side) {
    case 'e': return { portal: { x: W - 1, y: cy - 1, w: 1, h: 3 }, arrive: [W - 3, cy], mouth: [W - 1, cy] };
    case 'w': return { portal: { x: 0, y: cy - 1, w: 1, h: 3 }, arrive: [2, cy], mouth: [0, cy] };
    case 'n': return { portal: { x: cx - 1, y: 0, w: 3, h: 1 }, arrive: [cx, 2], mouth: [cx, 0] };
    case 's': return { portal: { x: cx - 1, y: H - 1, w: 3, h: 1 }, arrive: [cx, H - 3], mouth: [cx, H - 1] };
  }
  return null;
}

// ---------------- regiões ----------------
const REGIONS = [
  // id, bioma, nome, saídas { lado: mapa }
  ['vila', 'forest', 'Vila Inicial', { e: 'bosque', w: 'rio', n: 'montanha', s: 'ruinas' }],
  ['bosque', 'forest', 'Bosque Verdejante', { w: 'vila', e: 'pantano' }],
  ['pantano', 'swamp', 'Pântano Sombrio', { w: 'bosque' }],
  ['rio', 'river', 'Rio Cristalino', { e: 'vila', w: 'planicie' }],
  ['planicie', 'plains', 'Planície Tempestuosa', { e: 'rio' }],
  ['montanha', 'mountain', 'Montanha Rochosa', { s: 'vila', n: 'vulcao' }],
  ['vulcao', 'volcano', 'Cratera Vulcânica', { s: 'montanha' }],
  ['ruinas', 'ruins', 'Ruínas Assombradas', { n: 'vila', s: 'santuario' }],
  ['santuario', 'sanctuary', 'Santuário Celeste', { n: 'ruinas' }],
];
const NAMES = Object.fromEntries(REGIONS.map((r) => [r[0], r[2]]));
const BORDER = {
  forest: { objs: ['tree', 'tree', 'pine'] }, river: { objs: ['tree', 'tree', 'bush'] }, swamp: { objs: ['deadTree', 'deadTree', 'bush'] },
  mountain: { terrain: 'c' }, volcano: { terrain: 'c' }, plains: { objs: ['bush', 'tree', 'bush'] },
  ruins: { objs: ['pillar', 'tombstone', 'deadTree'] }, sanctuary: { terrain: 'v' },
};
const DECOR = {
  forest: [['tree', 4], ['pine', 2], ['bush', 3], ['rock', 2], ['flowers', 4], ['stump', 1], ['mushroom', 1]],
  river: [['tree', 3], ['bush', 3], ['rock', 2], ['flowers', 3], ['reeds', 2]],
  swamp: [['deadTree', 3], ['reeds', 4], ['mushroom', 3], ['bush', 2], ['rock', 1]],
  mountain: [['rock', 4], ['bigRock', 2], ['pine', 2], ['crystal', 1]],
  plains: [['bush', 3], ['rod', 1], ['rock', 2], ['flowers', 4], ['tree', 1]],
  volcano: [['volcanic', 3], ['rock', 3], ['bigRock', 1], ['crystal', 1]],
  ruins: [['pillar', 2], ['tombstone', 3], ['deadTree', 2], ['bush', 1], ['rock', 1]],
  sanctuary: [['pillar', 3], ['crystal', 2], ['statue', 1], ['flowers', 3]],
};

function makeRegion(id, biome, name, exits, rng, extra) {
  const W = 40, H = 30;
  const g = grid(W, H, 'g');
  const objects = [];
  const blocked = grid(W, H, false);     // células reservadas (caminho, portais, NPCs)
  const occ = grid(W, H, false);         // já tem objeto
  const put = (t, x, y) => {
    const [fw, fh] = G.WORLD_OBJECTS[t].foot;
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) { const xx = x + i, yy = y - j; if (xx < 0 || yy < 0 || xx >= W || yy >= H || occ[yy][xx] || blocked[yy][xx]) return false; }
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) occ[y - j][x + i] = true;
    objects.push([t, x, y]);
    return true;
  };
  // caminho de terra entre as saídas passando pelo meio
  const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
  const carve = (x, y, ch) => { if (x >= 0 && y >= 0 && x < W && y < H) { if (ch) g[y][x] = ch; blocked[y][x] = true; } };
  const pathTo = (ax, ay, bx, by, ch) => {
    let x = ax, y = ay;
    let guard = 0;
    while ((x !== bx || y !== by) && guard++ < 400) {
      carve(x, y, ch); carve(x + 1, y, ch); carve(x, y + 1, ch);
      const dx = Math.sign(bx - x), dy = Math.sign(by - y);
      if (dx && dy) { if (rng() < 0.5) x += dx; else y += dy; }
      else if (dx) { x += dx; if (rng() < 0.18 && y > 3 && y < H - 4) y += rng() < 0.5 ? -1 : 1; }
      else { y += dy; if (rng() < 0.18 && x > 3 && x < W - 4) x += rng() < 0.5 ? -1 : 1; }
    }
    carve(bx, by, ch);
  };
  const PATH = biome === 'ruins' || biome === 'sanctuary' ? 'p' : biome === 'volcano' || biome === 'mountain' ? 'd' : 'd';
  const portals = [];
  for (const side of Object.keys(exits)) {
    const e = exitInfo(W, H, side);
    pathTo(e.mouth[0], e.mouth[1], cx, cy, PATH);
    const targetSide = OPP[side];
    const t = exitInfo(W, H, targetSide);
    portals.push(Object.assign({}, e.portal, { to: exits[side], tx: t.arrive[0], ty: t.arrive[1], label: NAMES[exits[side]] }));
    for (let yy = e.portal.y; yy < e.portal.y + e.portal.h; yy++) for (let xx = e.portal.x; xx < e.portal.x + e.portal.w; xx++) carve(xx, yy, PATH);
  }
  // clareira central
  for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 3; x <= cx + 3; x++) carve(x, y, null);
  if (extra && extra.features) extra.features(g, blocked, carve, W, H, rng);
  // borda do bioma (2 células), com as bocas das saídas abertas
  const B = BORDER[biome];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const edge = x < 2 || y < 2 || x >= W - 2 || y >= H - 2;
      if (!edge || blocked[y][x]) continue;
      if (B.terrain) g[y][x] = B.terrain;
      else if (g[y][x] !== 'w') put(B.objs[Math.floor(rng() * B.objs.length)], x, y);
    }
  }
  return { W, H, g, objects, blocked, occ, put, portals, cx, cy };
}

function decorate(R, biome, rng, density) {
  const { W, H, g } = R;
  const bag = DECOR[biome];
  const total = bag.reduce((s, [, w]) => s + w, 0);
  const n = Math.floor(W * H * density);
  for (let i = 0; i < n; i++) {
    const x = 2 + Math.floor(rng() * (W - 4)), y = 2 + Math.floor(rng() * (H - 4));
    if (!'gGdms'.includes(g[y][x])) continue;
    // não encosta no caminho (mantém tudo alcançável)
    let near = false;
    for (let j = -1; j <= 1 && !near; j++) for (let k = -1; k <= 1 && !near; k++) { const yy = y + j, xx = x + k; if (yy >= 0 && xx >= 0 && yy < H && xx < W && R.blocked[yy][xx]) near = true; }
    if (near) continue;
    let r = rng() * total, t = bag[0][0];
    for (const [id, w] of bag) { if ((r -= w) <= 0) { t = id; break; } }
    R.put(t, x, y);
  }
}

// ---------------- conteúdo ----------------
const rngOf = (s) => G.makeRng(G.hashString('mundo-provisorio:' + s));
const maps = {};
const npcs = {};
const dialogs = {};

// ----- Vila -----
{
  const rng = rngOf('vila');
  const R = makeRegion('vila', 'forest', 'Vila Inicial', REGIONS[0][3], rng, {
    features(g, blocked, carve, W, H) {
      const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
      // praça calçada
      for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 7; x <= cx + 7; x++) carve(x, y, 'p');
    },
  });
  const { cx, cy } = R;
  const houses = [
    ['bigHouse', cx - 12, cy - 5, 'curandeira', [cx - 9, cy - 4]],
    ['house', cx + 8, cy - 6, 'vendedor', [cx + 10, cy - 5]],
    ['house', cx + 8, cy + 8, 'cientista', [cx + 10, cy + 5]],
    ['house', cx - 11, cy + 8, null, null],
  ];
  // casas: liberadas da reserva só onde vão ficar
  for (const [t, x, y] of houses) {
    const [fw, fh] = G.WORLD_OBJECTS[t].foot;
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) { R.blocked[y - j][x + i] = false; R.g[y - j][x + i] = 'g'; }
    R.put(t, x, y);
    for (let i = 0; i < fw; i++) { R.blocked[y + 1][x + i] = true; R.g[y + 1][x + i] = 'd'; }   // calçada na frente
  }
  R.objects.push(['well', cx - 1, cy]);
  for (let i = -1; i <= 0; i++) R.occ[cy][cx + i] = true;
  for (const [x, y] of [[cx - 7, cy - 4], [cx + 7, cy - 4], [cx - 7, cy + 4], [cx + 7, cy + 4]]) { R.blocked[y][x] = false; R.put('lamp', x, y); R.blocked[y][x] = true; }
  decorate(R, 'forest', rng, 0.045);
  const npcList = [
    { id: 'guia', x: cx + 2, y: cy + 1, dir: 's' },
    { id: 'curandeira', x: cx - 9, y: cy - 3, dir: 's' },
    { id: 'vendedor', x: cx + 10, y: cy - 4, dir: 's' },
    { id: 'cientista', x: cx + 10, y: cy + 5, dir: 'n' },
    { id: 'morador_1', x: cx - 4, y: cy + 3, dir: 'e' },
    { id: 'morador_2', x: cx + 5, y: cy - 2, dir: 'w' },
    { id: 'coliseu', x: cx - 6, y: cy - 2, dir: 'e' },
  ];
  maps.vila = {
    id: 'vila', name: 'Vila Inicial', biome: 'forest', placeholder: true, safe: true, width: R.W, height: R.H,
    spawn: [cx, cy + 2], ground: rows(R.g), objects: R.objects, portals: R.portals, npcs: npcList, spawns: [],
  };
}

// ----- regiões -----
const FEATURES = {
  river(g, blocked, carve, W, H, rng) {
    // rio de cima a baixo com duas pontes
    let x = Math.floor(W * 0.62);
    for (let y = 0; y < H; y++) {
      for (let k = 0; k < 3; k++) { const xx = x + k; if (xx > 1 && xx < W - 2) g[y][xx] = blocked[y][xx] ? 'b' : 'w'; }
      if (rng() < 0.3) x += rng() < 0.5 ? -1 : 1;
      x = Math.max(8, Math.min(W - 10, x));
    }
    for (let y = 2; y < H - 2; y++) for (let xx = 2; xx < W - 2; xx++) if (g[y][xx] === 'g' && (g[y][xx - 1] === 'w' || g[y][xx + 1] === 'w') && rng() < 0.45) g[y][xx] = 's';
  },
  swamp(g, blocked, carve, W, H, rng) {
    for (let i = 0; i < 9; i++) {
      const px = 4 + Math.floor(rng() * (W - 8)), py = 4 + Math.floor(rng() * (H - 8)), r = 1 + Math.floor(rng() * 3);
      const ch = rng() < 0.45 ? 'w' : 'm';
      for (let y = py - r; y <= py + r; y++) for (let x = px - r - 1; x <= px + r + 1; x++) if (x > 1 && y > 1 && x < W - 2 && y < H - 2 && !blocked[y][x] && (x - px) ** 2 / (r + 1) ** 2 + (y - py) ** 2 / r ** 2 <= 1) g[y][x] = ch;
    }
  },
  volcano(g, blocked, carve, W, H, rng) {
    for (let i = 0; i < 6; i++) {
      const px = 5 + Math.floor(rng() * (W - 10)), py = 5 + Math.floor(rng() * (H - 10)), r = 1 + Math.floor(rng() * 2);
      for (let y = py - r; y <= py + r; y++) for (let x = px - r - 1; x <= px + r + 1; x++) if (!blocked[y][x] && (x - px) ** 2 / (r + 1) ** 2 + (y - py) ** 2 / r ** 2 <= 1) g[y][x] = 'l';
    }
  },
  sanctuary(g, blocked, carve, W, H) {
    const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
    for (let y = cy - 5; y <= cy + 5; y++) for (let x = cx - 8; x <= cx + 8; x++) if (!blocked[y][x]) g[y][x] = 'p';
  },
  plains(g, blocked, carve, W, H, rng) {
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (!blocked[y][x] && rng() < 0.18) g[y][x] = 'G';
  },
  forest(g, blocked, carve, W, H, rng) {
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (!blocked[y][x] && rng() < 0.1) g[y][x] = 'G';
  },
};
for (const [id, biome, name, exits] of REGIONS.slice(1)) {
  const rng = rngOf(id);
  const R = makeRegion(id, biome, name, exits, rng, { features: FEATURES[biome] });
  decorate(R, biome, rng, biome === 'mountain' || biome === 'volcano' ? 0.05 : 0.06);
  const b = G.BIOMES[biome];
  // chegada: a entrada que vem da vila (ou da região anterior)
  const fromSide = Object.keys(exits).find((s) => exits[s] === 'vila') || Object.keys(exits)[0];
  const spawn = exitInfo(R.W, R.H, fromSide).arrive;
  // três áreas de monstros longe das saídas
  const areas = [[4, 4, 14, 11], [24, 4, 35, 11], [6, 18, 16, 25], [24, 18, 35, 25]];
  const spawns = [];
  const picks = rng.shuffle(areas.slice()).slice(0, 3);
  picks.forEach((a, i) => {
    const lv = b.levels;
    const lo = i === 2 ? Math.max(lv[0], lv[1] - 2) : lv[0] + i;
    spawns.push({ id: 'area_' + (i + 1), area: a, max: i === 0 ? 5 : 4, respawn: [25, 60], levels: [lo, Math.min(lv[1], lo + 3)] });
  });
  // treinadores (os mesmos 3 de cada local de antes) perto do caminho
  const npcList = [];
  // lugares para NPCs: células livres a até 3 do caminho (nunca em cima dele), sem objeto
  const spots = [];
  for (let y = 3; y < R.H - 3; y++) for (let x = 3; x < R.W - 3; x++) {
    if (R.blocked[y][x] || R.occ[y][x] || !'gGdsp'.includes(R.g[y][x])) continue;
    let near = false;
    for (let j = -3; j <= 3 && !near; j++) for (let i = -3; i <= 3 && !near; i++) { const yy = y + j, xx = x + i; if (yy >= 0 && xx >= 0 && yy < R.H && xx < R.W && R.blocked[yy][xx] && 'dp'.includes(R.g[yy][xx])) near = true; }
    if (near) spots.push([x, y]);
  }
  const used = [];
  for (let idx = 0; idx < 3; idx++) {
    let best = null;
    for (let tries = 0; tries < 600 && !best; tries++) {
      const s = spots[Math.floor(rng() * spots.length)];
      if (!s) break;
      const minD = tries < 300 ? 8 : 5;
      if (used.some((u) => Math.abs(u[0] - s[0]) + Math.abs(u[1] - s[1]) < minD)) continue;
      if (Math.abs(s[0] - spawn[0]) + Math.abs(s[1] - spawn[1]) < 4) continue;
      best = s;
    }
    if (!best) continue;
    used.push(best);
    R.occ[best[1]][best[0]] = true;
    const nid = 'treinador_' + id + '_' + idx;
    npcList.push({ id: nid, x: best[0], y: best[1], dir: 's' });
    npcs[nid] = { trainer: { biome, idx }, dialogue: 'treinador', placeholder: true };
  }
  if (id === 'bosque') { spawns[0].arena = 'clareira_do_bosque'; spawns[0].id = 'clareira'; }
  if (id === 'rio') npcs['treinador_rio_2'].arena = 'margem_do_rio';
  maps[id] = {
    id, name, biome, placeholder: true, width: R.W, height: R.H, spawn,
    ground: rows(R.g), objects: R.objects, portals: R.portals, npcs: npcList, spawns,
  };
}

// ----- NPCs da vila -----
Object.assign(npcs, {
  guia: { name: 'Guia Elias', look: { skin: 2, hair: 3, hairColor: 2, hat: 4, hatColor: 7, outfit: 3, color: 2, color2: 1, eyes: 2 }, dialogue: 'guia', placeholder: true },
  curandeira: { name: 'Curandeira Amara', role: 'healer', look: { skin: 1, hair: 2, hairColor: 5, hat: 0, hatColor: 0, outfit: 2, color: 7, color2: 2, eyes: 1 }, dialogue: 'curandeira', placeholder: true },
  vendedor: { name: 'Vendedor Kenji', role: 'shop', look: { skin: 3, hair: 0, hairColor: 1, hat: 1, hatColor: 2, outfit: 1, color: 3, color2: 1, eyes: 0 }, dialogue: 'vendedor', placeholder: true },
  cientista: { name: 'Cientista Nadia', role: 'lab', look: { skin: 0, hair: 1, hairColor: 5, hat: 0, hatColor: 0, outfit: 1, color: 7, color2: 0, eyes: 1 }, dialogue: 'cientista', placeholder: true },
  morador_1: { name: 'Jardineira Hana', lines: ['Dizem que no Bosque aparecem monstros bem mansinhos. Ótimo para começar!', 'Cuidado com a Cratera Vulcânica: lá as rochas explodem!'], placeholder: true },
  morador_2: { name: 'Ravi', lines: ['Um dia eu vou ter um monstro Mítico!', 'Você já viu um peixe de fogo? Eu não. Dizem que no rio é impossível.'], placeholder: true },
  coliseu: { name: 'Mestra Soraya', role: 'pvp', look: { skin: 2, hair: 4, hairColor: 3, hat: 0, hatColor: 0, outfit: 3, color: 1, color2: 5, eyes: 2 }, dialogue: 'coliseu', placeholder: true },
});
dialogs.coliseu = {
  start: 'oi',
  nodes: {
    oi: {
      text: 'Bem-vindo ao Coliseu, {player}! Aqui você enfrenta a equipe de defesa de outros domadores e sobe no ranking da temporada.',
      choices: [{ text: 'Entrar no Coliseu', do: [{ open: 'pvp' }] }, { text: 'Como funciona?', next: 'ajuda' }, { text: 'Até mais!' }],
    },
    ajuda: {
      text: [
        'Escolha uma equipe de DEFESA: outros domadores lutam contra ela mesmo quando você não está jogando.',
        'Cada luta gasta 10 de energia. Vencer dá pontos e perder tira. Os oponentes são escolhidos pelo Coliseu, perto da sua pontuação.',
        'No fim de cada temporada, quem lutou pelo menos 5 vezes recebe um prêmio pelo correio, conforme a faixa: Bronze, Prata, Ouro, Diamante ou Mestre.',
      ],
      next: 'oi',
    },
  },
};

// ----- diálogos (provisórios) -----
dialogs.curandeira = {
  start: 'oi',
  nodes: {
    oi: { text: 'Olá, {player}! Seus monstros parecem cansados. Quer que eu cuide deles? É de graça.', choices: [
      { text: 'Sim, por favor!', do: [{ heal: true }], next: 'curados' },
      { text: 'Agora não, obrigado.' },
    ] },
    curados: { text: 'Prontinho! Todos estão novinhos em folha. Volte sempre que precisar.' },
  },
};
dialogs.vendedor = {
  start: 'oi',
  nodes: {
    oi: { text: 'Bem-vindo à loja, {player}! Tenho poções de docilização fresquinhas.', choices: [
      { text: 'Ver as poções', do: [{ open: 'shop' }] },
      { text: 'Até mais!' },
    ] },
  },
};
dialogs.cientista = {
  start: 'oi',
  nodes: {
    oi: { text: ['Bem-vindo ao meu laboratório!', 'Aqui eu troco partes do corpo dos seus monstros. Cada parte muda uma habilidade — e a parte especial muda o elemento.'], choices: [
      { text: 'Quero fazer uma mutação', do: [{ open: 'lab' }] },
      { text: 'Talvez depois.' },
    ] },
  },
};
dialogs.treinador = {
  start: [{ if: { selfBeaten: true }, node: 'revanche' }, { node: 'desafio' }],
  nodes: {
    desafio: { text: 'Eu sou {npc}! Quer testar a sua equipe contra a minha?', choices: [
      { text: 'Vamos lutar!', do: [{ battle: true }] },
      { text: 'Agora não.' },
    ] },
    revanche: { text: 'Você me venceu da última vez, {player}... Quer uma revanche? (revanches dão menos ouro)', choices: [
      { text: 'Revanche!', do: [{ battle: true }] },
      { text: 'Fica para outro dia.' },
    ] },
  },
};
dialogs.guia = {
  start: [
    { if: { quest: 'primeiros_passos', state: 'none' }, node: 'boas_vindas' },
    { if: { quest: 'primeiros_passos', state: 'active' }, node: 'andamento' },
    { if: { quest: 'explorador', state: 'none' }, node: 'explorar' },
    { if: { quest: 'explorador', state: 'active' }, node: 'explorando' },
    { node: 'fim' },
  ],
  nodes: {
    boas_vindas: { text: [
      '[História provisória] Olá, {player}! Eu sou o {npc}, e cuido de quem está começando por aqui.',
      'Monstros selvagens andam pelos mapas. Toque em um para enfrentá-lo e, se vencer, tente docilizá-lo com uma poção.',
      'Que tal começar pelo Bosque Verdejante, a leste da vila? Vença 2 monstros de lá e docilize 1 monstro. Depois volte aqui.',
    ], choices: [
      { text: 'Pode deixar!', do: [{ quest: 'primeiros_passos' }] },
      { text: 'Onde eu curo meus monstros?', next: 'cura' },
    ] },
    cura: { text: 'A Curandeira Amara, na casa grande a oeste da praça, cura sua equipe de graça. A loja e o laboratório ficam a leste.', next: 'boas_vindas' },
    andamento: { text: 'O Bosque Verdejante fica a leste da vila. Boa sorte, {player}!' },
    explorar: { text: [
      'Muito bem, {player}! Você já é um treinador de verdade.',
      'O mundo é grande: há um rio a oeste, montanhas ao norte e ruínas ao sul. Visite os três e volte para me contar!',
    ], choices: [
      { text: 'Partiu explorar!', do: [{ quest: 'explorador' }] },
      { text: 'Depois.' },
    ] },
    explorando: { text: 'Rio a oeste, Montanha ao norte e Ruínas ao sul. Estou esperando suas histórias!' },
    fim: { text: '[Fim da história provisória] Obrigado por testar, {player}! A história de verdade vem aí.' },
  },
};

// ----- missões (provisórias) -----
const quests = {
  boas_vindas: {
    name: 'Bem-vindo à Vila', desc: 'Converse com o Guia na praça da vila.', placeholder: true, main: true,
    steps: [{ desc: 'Fale com o Guia Elias na praça', goal: { type: 'talk', npc: 'guia' } }],
    rewards: { potions: { docile: 1 } },
  },
  primeiros_passos: {
    name: 'Primeiros passos', desc: 'O Guia quer ver você em ação no Bosque Verdejante.', placeholder: true, main: true,
    steps: [
      { desc: 'Vença 2 monstros selvagens no Bosque Verdejante', goal: { type: 'defeat', count: 2, map: 'bosque', kind: 'wild' } },
      { desc: 'Docilize 1 monstro', goal: { type: 'docilize', count: 1 } },
      { desc: 'Volte e fale com o Guia Elias', goal: { type: 'talk', npc: 'guia' } },
    ],
    rewards: { gold: 150, potions: { docile: 2 } },
  },
  explorador: {
    name: 'Explorador', desc: 'Conheça as regiões ao redor da vila.', placeholder: true,
    steps: [
      { desc: 'Visite o Rio Cristalino', goal: { type: 'visit', map: 'rio' } },
      { desc: 'Visite a Montanha Rochosa', goal: { type: 'visit', map: 'montanha' } },
      { desc: 'Visite as Ruínas Assombradas', goal: { type: 'visit', map: 'ruinas' } },
      { desc: 'Conte ao Guia Elias o que viu', goal: { type: 'talk', npc: 'guia' } },
    ],
    rewards: { gold: 200, potions: { serene: 1 } },
  },
};

// ----- arenas de exemplo (palco das batalhas; os mapas só apontam para elas) -----
const arenas = {
  clareira_do_bosque: {
    id: 'clareira_do_bosque', name: 'Clareira do Bosque', biome: 'forest', placeholder: true, bgSeed: 4242,
    zones: [],
    props: [['rock', 90, 150], ['rock', 390, 230], ['bush', 120, 250], ['bush', 360, 140], ['fruit', 240, 200], ['crate', 70, 300], ['crystal', 410, 90]],
  },
  margem_do_rio: {
    id: 'margem_do_rio', name: 'Margem do Rio', biome: 'river', placeholder: true, bgSeed: 777,
    zones: [{ type: 'water', x: 240, y: 198, r: 42 }, { type: 'water', x: 96, y: 140, r: 26 }],
    props: [['reeds', 150, 200], ['reeds', 330, 196], ['rock', 400, 270], ['rock', 80, 260], ['fruit', 420, 120]],
  },
};

// ---------------- grava ----------------
save('mundo.json', {
  startMap: 'vila', recallMap: 'vila', instanceCapacity: 40, startQuest: 'boas_vindas',
  daily: [{ gold: 50 }, { potions: { docile: 2 } }, { items: { tonic: 2 } }, { gold: 100 }, { items: { elixir: 1 } }, { potions: { serene: 1 } }, { gold: 200, items: { revive: 1 } }],
  pvp: { biome: 'plains', seasonDays: 28 },
});
for (const id of Object.keys(maps)) save('mapas/' + id + '.json', maps[id]);
save('npcs.json', npcs);
for (const id of Object.keys(dialogs)) save('dialogos/' + id + '.json', Object.assign({ id }, dialogs[id]));
save('missoes.json', quests);
for (const id of Object.keys(arenas)) save('arenas/' + id + '.json', arenas[id]);

console.log('Gravados: ' + (written.length ? written.join(', ') : 'nenhum'));
if (kept.length) console.log('Mantidos (já existiam; use --forcar para sobrescrever): ' + kept.join(', '));
