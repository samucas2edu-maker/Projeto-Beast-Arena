// =============================================================
// Constrói os mapas de conteudo/mapas/ a partir das PLANTAS em texto
// de tools/plantas/<id>.txt. A planta é o mapa desenhado letra por
// letra (terreno e objetos numa grade) mais uma segunda grade de marcas
// (chegada, NPCs, portais, áreas de monstros, chefes). Formato no fim
// deste arquivo e em CONTEUDO.md.
//
//   node tools/construir-mapas.js              todas as plantas
//   node tools/construir-mapas.js vila bosque  só essas
//   node tools/construir-mapas.js --forcar     sobrescreve mesmo mapa editado no editor
//
// O mapa gerado guarda "plantaHash". Se alguém mudar o mapa pelo editor
// (tools/editor-mapas.html), o arquivo deixa de bater com o hash e o
// construtor NÃO sobrescreve (a não ser com --forcar): assim nenhuma
// mudança feita à mão se perde sem querer.
// =============================================================
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { loadShared } = require('../server/shared');
const { stringifyContent, loadContent, CONTENT_DIR } = require('../server/content');

const G = loadShared();
const DIR = path.join(__dirname, 'plantas');
const FORCE = process.argv.includes('--forcar');
const ONLY = process.argv.slice(2).filter((a) => !a.startsWith('--'));

// ---------------- legenda padrão ----------------
// terreno: as mesmas letras do "ground" (g G d s p m b w l c v; f x nos interiores)
// objetos: um símbolo por tipo; objeto grande = o símbolo preenche o pé inteiro (casa 4x2 = bloco 4x2 de H)
const OBJ = {
  T: 'tree', P: 'pine', Y: 'palm', X: 'deadTree', B: 'bush', R: 'rock', O: 'bigRock', K: 'crystal', I: 'pillar',
  U: 'tombstone', C: 'crate', Q: 'barrel', F: 'fence', L: 'lamp', S: 'sign', W: 'well', H: 'house', M: 'bigHouse',
  N: 'tent', E: 'statue', Z: 'rod', V: 'volcanic', J: 'reeds', '*': 'flowers', '&': 'mushroom', '!': 'stump',
  '#': 'coliseum', $: 'bell', '%': 'windmill', A: 'altar', '[': 'stall', 8: 'machine', '^': 'campfire', '=': 'logs',
  0: 'cart', ')': 'boat', '|': 'torch', ':': 'crops', '?': 'scarecrow', ';': 'mailbox', 1: 'banner', 2: 'ferrolhoBanner',
  3: 'cage', '~': 'lilypad', ',': 'bones',
  // móveis dos estabelecimentos
  '-': 'counter', '+': 'shelf', 5: 'bed', D: 'labTable', 6: 'plant', _: 'rug', 7: 'weapons',
  // Oficina das Profissões
  4: 'workbench',
  // estabelecimentos da vila, cada um com o seu desenho: h Casa de Cura (hospital), a lAboratório, e Empório
  h: 'clinic', a: 'lab', e: 'shop',
  // praça: u chafariz (a bacia), n canteiro, i banco
  u: 'fountain', n: 'planter', i: 'bench',
  // pedreira (minério de nível 1 na vila)
  q: 'quarry',
};
// chão embaixo de alguns objetos (os outros pegam o terreno mais comum em volta)
const UNDER = { '~': 'w', ')': 'w', ':': 'd' };

function fail(file, msg) { throw new Error(path.basename(file) + ': ' + msg); }

// ---------------- leitura da planta ----------------
function parse(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r/g, '');
  const head = {}, sec = {};
  let cur = null;
  for (const line of text.split('\n')) {
    const m = /^==\s*(\w+)\s*==\s*$/.exec(line);
    if (m) { cur = m[1]; sec[cur] = []; continue; }
    if (cur) { sec[cur].push(line); continue; }
    if (/^\s*(#|$)/.test(line)) continue;
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (!kv) fail(file, 'cabeçalho: linha inválida "' + line + '"');
    head[kv[1]] = kv[2].trim();
  }
  const grid = (name) => {
    const rows = (sec[name] || []).filter((r, i, a) => r.trim() !== '' || (i > 0 && i < a.length - 1 && a.slice(i).some((x) => x.trim())));
    while (rows.length && !rows[rows.length - 1].trim()) rows.pop();
    return rows;
  };
  const ter = grid('terreno');
  if (!ter.length) fail(file, 'falta a seção == terreno ==');
  const W = Math.max(...ter.map((r) => r.length));
  ter.forEach((r, y) => { if (r.length !== W) fail(file, 'terreno linha ' + y + ': ' + r.length + ' letras (esperado ' + W + ')'); });
  let marks = grid('marcas');
  if (!marks.length) marks = ter.map(() => '.'.repeat(W));
  if (marks.length !== ter.length) fail(file, 'marcas: ' + marks.length + ' linhas (esperado ' + ter.length + ')');
  marks = marks.map((r, y) => { if (r.length > W) fail(file, 'marcas linha ' + y + ': maior que o terreno'); return r.padEnd(W, '.'); });
  let legend = {};
  const lj = (sec.legenda || []).join('\n').trim();
  if (lj) { try { legend = JSON.parse(lj); } catch (e) { fail(file, 'legenda: JSON inválido (' + e.message + ')'); } }
  return { file, head, ter, marks, legend, W, H: ter.length };
}

// ---------------- montagem ----------------
function build(pl, entrances) {
  const { file, head, marks, legend, W, H } = pl;
  const id = head.id || path.basename(file, '.txt');
  const objs = Object.assign({}, OBJ, legend.objetos || {});
  const under = Object.assign({}, UNDER, legend.chao || {});
  const fill = head.fill || 'g';
  const isTerrain = (ch) => Object.prototype.hasOwnProperty.call(G.TERRAIN, ch);
  // objeto pequeno (1x1) embaixo de uma marca de lugar (NPC, chegada, portal...) sai, com aviso
  const pointDefs = Object.assign({ '@': 'chegada' }, legend.marcas || {});
  const rows = pl.ter.map((r) => r.split(''));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = pointDefs[marks[y][x]];
    const ch = rows[y][x];
    const type = d && !d.area && !isTerrain(ch) ? objs[ch] : null;
    if (!type || !G.WORLD_OBJECTS[type] || G.WORLD_OBJECTS[type].foot[0] !== 1 || G.WORLD_OBJECTS[type].foot[1] !== 1) continue;
    const cnt = {};
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = rows[y + j] && rows[y + j][x + i]; if (c && isTerrain(c)) cnt[c] = (cnt[c] || 0) + 1; }
    rows[y][x] = (Object.entries(cnt).sort((a, b) => b[1] - a[1])[0] || [fill])[0];
    console.log('  aviso: ' + path.basename(file) + ': ' + type + ' em ' + x + ',' + y + ' tirado de baixo da marca "' + marks[y][x] + '"');
  }
  const ter = rows.map((r) => r.join(''));
  const ground = ter.map((r) => r.split(''));
  const objects = [];
  const used = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = ter[y][x];
    if (isTerrain(ch) || used[y * W + x]) continue;
    const type = objs[ch];
    if (!type || !G.WORLD_OBJECTS[type]) fail(file, 'símbolo desconhecido "' + ch + '" em ' + x + ',' + y);
    const [fw, fh] = G.WORLD_OBJECTS[type].foot;
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
      if (x + i >= W || y + j >= H || ter[y + j][x + i] !== ch || used[(y + j) * W + x + i]) fail(file, type + ' em ' + x + ',' + y + ': o pé (' + fw + 'x' + fh + ') precisa estar inteiro com "' + ch + '"');
      used[(y + j) * W + x + i] = 1;
    }
    objects.push({ type, x, y: y + fh - 1, ch, cells: [x, y, fw, fh] });
  }
  // chão embaixo dos objetos: o terreno mais comum em volta (ou o da legenda)
  const around = (x, y) => {
    for (const r of [1, 2, 3]) {
      const cnt = {};
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const xx = x + i, yy = y + j;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const c = ter[yy][xx];
        if (isTerrain(c)) cnt[c] = (cnt[c] || 0) + 1;
      }
      const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
      if (best) return best[0];
    }
    return fill;
  };
  for (const o of objects) {
    const [x0, y0, fw, fh] = o.cells;
    const t = under[o.ch] || around(x0 + (fw >> 1), y0 + (fh >> 1));
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) ground[y0 + j][x0 + i] = t;
  }
  // marcas
  const defs = Object.assign({ '@': 'chegada' }, legend.marcas || {});
  const cellsOf = {};
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = marks[y][x];
    if (ch === '.' || ch === ' ') continue;
    if (!defs[ch]) fail(file, 'marca sem definição "' + ch + '" em ' + x + ',' + y + ' (defina em "marcas" da legenda)');
    (cellsOf[ch] = cellsOf[ch] || []).push([x, y]);
  }
  const rect = (cs) => {
    const xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  const out = {
    id, name: head.name || id, biome: head.biome || 'forest', music: head.music || undefined, width: W, height: H, spawn: null,
    safe: head.safe === 'true' || undefined, private: head.private === 'true' || undefined, challenge: head.challenge === 'true' || undefined, arena: head.arena || undefined, planta: 'tools/plantas/' + path.basename(file),
    ground: null, objects: objects.map((o) => [o.type, o.x, o.y]), portals: [], npcs: [], spawns: [],
  };
  const bosses = [];
  const portalsLater = [];
  for (const [ch, cs] of Object.entries(cellsOf)) {
    const d = defs[ch];
    const one = () => { if (cs.length !== 1) fail(file, 'marca "' + ch + '" deve aparecer uma vez só (está em ' + cs.length + ' células)'); return cs[0]; };
    if (d === 'chegada') { out.spawn = one(); continue; }
    if (d.entrada && !d.portal) { entrances[id + ':' + d.entrada] = one(); continue; }
    if (d.npc) { const [x, y] = one(); out.npcs.push(Object.assign({ id: d.npc, x, y, dir: d.dir || 's' }, d.if ? { if: d.if } : {})); continue; }
    if (d.chefe) { const [x, y] = one(); bosses.push({ id: d.chefe, map: id, x, y }); continue; }
    if (d.area) {
      const r = rect(cs);
      out.spawns.push(Object.assign({ id: d.area, area: r }, pick(d, ['max', 'respawn', 'levels', 'families', 'arena', 'packs', 'packSize'])));
      continue;
    }
    if (d.portal) {
      const r = rect(cs);
      if ((r[2] - r[0] + 1) * (r[3] - r[1] + 1) !== cs.length) fail(file, 'portal "' + ch + '": as células precisam formar um retângulo cheio');
      portalsLater.push({ ch, d, r });
      continue;
    }
    fail(file, 'marca "' + ch + '": tipo desconhecido (use npc, portal, area, entrada, chefe)');
  }
  if (!out.spawn) fail(file, 'falta a chegada "@" nas marcas');
  out.ground = ground.map((r) => r.join(''));
  return { id, out, bosses, portalsLater, file };
}
function pick(o, keys) { const r = {}; for (const k of keys) if (o[k] !== undefined) r[k] = o[k]; return r; }

function resolvePortals(b, entrances) {
  for (const { ch, d, r } of b.portalsLater) {
    const key = d.portal + ':' + (d.entrada || '');
    let t = d.entrada ? entrances[key] : null;
    if (!t && Array.isArray(d.chegada)) t = d.chegada;
    if (!t) fail(b.file, 'portal "' + ch + '" para ' + d.portal + ': entrada "' + (d.entrada || '?') + '" não existe (marque { "entrada": "..." } na planta de ' + d.portal + ')');
    b.out.portals.push(Object.assign({ x: r[0], y: r[1], w: r[2] - r[0] + 1, h: r[3] - r[1] + 1, to: d.portal, tx: t[0], ty: t[1] }, pick(d, ['label', 'requires', 'lockedText'])));
  }
  b.out.portals.sort((a, c) => a.y - c.y || a.x - c.x);
  b.out.npcs.sort((a, c) => a.y - c.y || a.x - c.x);
}

const hashOf = (m) => crypto.createHash('sha1').update(JSON.stringify(Object.assign({}, m, { plantaHash: undefined }))).digest('hex').slice(0, 16);

// ---------------- execução ----------------
function main() {
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.txt')).sort().map((f) => path.join(DIR, f));
  const plans = files.map(parse);
  const entrances = {};
  const built = plans.map((p) => build(p, entrances));
  for (const b of built) resolvePortals(b, entrances);
  const written = [], kept = [];
  for (const b of built) {
    if (ONLY.length && !ONLY.includes(b.id)) continue;
    const target = path.join(CONTENT_DIR, 'mapas', b.id + '.json');
    const data = JSON.parse(JSON.stringify(b.out));
    data.plantaHash = hashOf(data);
    if (fs.existsSync(target) && !FORCE) {
      const cur = JSON.parse(fs.readFileSync(target, 'utf8'));
      const edited = cur.plantaHash ? hashOf(cur) !== cur.plantaHash : !cur.placeholder;
      if (edited) { kept.push(b.id + ' (mudado no editor; use --forcar para sobrescrever)'); continue; }
    }
    fs.writeFileSync(target, stringifyContent(data));
    written.push(b.id + ' ' + data.width + 'x' + data.height + ' · ' + data.objects.length + ' objetos · ' + data.npcs.length + ' NPCs · ' + data.portals.length + ' portais · ' + data.spawns.length + ' áreas');
  }
  // posição dos chefes (bosses.json): só x, y e mapa
  const bf = path.join(CONTENT_DIR, 'bosses.json');
  const bosses = JSON.parse(fs.readFileSync(bf, 'utf8'));
  let changed = false;
  for (const b of built) for (const c of b.bosses) {
    if (ONLY.length && !ONLY.includes(b.id)) continue;
    if (!bosses[c.id]) { console.log('  aviso: chefe "' + c.id + '" marcado em ' + b.id + ' não existe em bosses.json'); continue; }
    const e = bosses[c.id];
    if (e.map !== c.map || e.x !== c.x || e.y !== c.y) { Object.assign(e, { map: c.map, x: c.x, y: c.y }); changed = true; }
  }
  if (changed) fs.writeFileSync(bf, stringifyContent(bosses));
  for (const w of written) console.log('  gravado  mapas/' + w);
  for (const k of kept) console.log('  mantido  mapas/' + k);
  if (changed) console.log('  bosses.json: posições dos chefes atualizadas');
  // confere o conteúdo inteiro (o mesmo que o servidor faz ao ligar)
  try {
    const c = loadContent(G);
    console.log('Conteúdo válido: ' + Object.keys(c.maps).length + ' mapas' + (c.warnings.length ? ' · avisos: ' + c.warnings.join(' | ') : ''));
  } catch (e) { console.log('\nCONTEÚDO COM PROBLEMAS:\n' + e.message); process.exitCode = 1; }
}

if (require.main === module) {
  try { main(); } catch (e) { console.error('Erro: ' + e.message); process.exitCode = 1; }
}
module.exports = { parse, build, OBJ };

/* ---------------------------------------------------------------
Formato da planta (tools/plantas/<id>.txt):

  id: bosque
  name: Bosque Verdejante
  biome: forest
  arena: clareira_do_bosque      (opcional)
  music: vila                    (opcional: a música do mapa; sem ela, a da região do bioma)
  safe: true                     (opcional)
  private: true                  (opcional: uma cópia por grupo, como os estabelecimentos)
  challenge: true                (opcional, com private: a Ilha dos Desafios, só grupos de 2+, lutas em grupo pelo líder)
  fill: g                        (chão padrão embaixo de objetos, se não der para adivinhar)

  == terreno ==
  PPPPPPPPPP        uma letra por célula: terrenos (g G d s p m b w l c v) ou
  PggggTgggP        símbolos de objetos (legenda OBJ acima). Objeto grande:
  PgHHHHgggP        o símbolo preenche o pé inteiro (casa = 4x2 de H).
  ...

  == marcas ==
  ..........        mesma grade; "." = nada. "@" = chegada.
  .1....aaa.        outras marcas: definidas na legenda
  ...

  == legenda ==
  { "marcas": {
      "1": { "npc": "guia", "dir": "s", "if": { "flag": "x" } },
      "a": { "area": "clareira", "max": 5, "respawn": [25, 60], "levels": [1, 4], "families": { "canine": 30 } },
      "b": { "area": "praia", "max": 2, "levels": [100, 100], "packs": 1, "packSize": [5, 6] },   (packs: chance de bando)
      "L": { "portal": "vila", "entrada": "leste", "label": "Vila Alvorada", "requires": {...}, "lockedText": "..." },
      "l": { "entrada": "oeste" },
      "K": { "chefe": "rei_do_bosque" } },
    "objetos": { "k": "crystal" },     (símbolos extras só desta planta)
    "chao": { "T": "G" } }             (chão embaixo de um símbolo)

- Área de monstros e portal: todas as células com a mesma marca; vale o retângulo que as contém.
- Portal leva à "entrada" com aquele nome na planta do outro mapa.
- "chefe": a posição do Boss Regional em bosses.json é atualizada.
--------------------------------------------------------------- */
