'use strict';
// =============================================================
// Arte dos mapas do mundo (exploração), no mesmo estilo "pintado" das
// arenas: chão com textura e bordas orgânicas entre terrenos, água com
// margem, lava, penhascos com face frontal, nuvens do santuário,
// sombras dos objetos e objetos desenhados (árvores, casas, cercas...).
// O chão de cada mapa vira um canvas só (cacheado); os objetos são
// sprites desenhados junto com os personagens, ordenados pela altura
// na tela (quem está mais embaixo fica na frente).
// =============================================================

const WorldArt = (() => {
  const T = WORLD_TILE;
  const S = Scenery;
  const C = S.C;
  const groundCache = new Map();
  const spriteCache = new Map();

  const FIXED = {
    sand: ['#a88c58', '#bda06a', '#cfb47c', '#dfc690', '#ecd8a8'].map(C),
    mud: ['#2a1f15', '#36281b', '#443322', '#53402b', '#634e36'].map(C),
    water: ['#16355e', '#1d4474', '#24568c', '#2e69a3', '#3c80b9', '#5d9fd0', '#9fd0ee', '#e2f6ff'].map(C),
    lava: ['#3a0e05', '#6a1c07', '#a8320b', '#dc5412', '#f7801f', '#ffb13b', '#ffe07a', '#fff6c8'].map(C),
    wood: ['#2f1f12', '#4a311b', '#6a4827', '#8d6235', '#ae7c45', '#c9975b'].map(C),
    sky: ['#9ec0e2', '#b2cfea', '#c5dcf1', '#d8e8f6', '#eaf3fb', '#ffffff'].map(C),
    rail: ['#2a1a10', '#5a3a20', '#8a5a30'].map(C),
    // (v0.32) gelo, lodo tóxico e o abismo do Vazio (com a pedra violeta por baixo das ilhas)
    ice: ['#7c9cbc', '#94b4d0', '#adc9e0', '#c6dcec', '#ddecf6', '#f2f9fd'].map(C),
    toxic: ['#0e1a0a', '#16280e', '#1f3812', '#294a16', '#365e1a', '#5a9a24', '#a8ec5a', '#e2ffb0'].map(C),
    abyss: ['#030208', '#07050f', '#0c0918', '#120e22', '#1a142e', '#3a2e58', '#8a74c8', '#ffffff'].map(C),
    voidRock: ['#1a1428', '#241c38', '#2e2446', '#3a2e56', '#463866', '#544476'].map(C),
  };
  // paredes dos interiores: topo escuro e reboco claro na face (a face combina com o piso da sala: reboco branco
  // com faixa verde-água na Casa de Cura, chapas de aço com um cano de cobre no Laboratório)
  const WALL = ['#1e1712', '#2c221a', '#7a5c44', '#9c7a5c', '#b89878', '#d2b692'].map(C);
  const WCLIN = ['#1d5c56', '#287c74', '#379e93', '#5cc2b4', '#d2d8d6', '#e4e8e7', '#f3f6f5'].map(C);
  const WLAB = ['#22272e', '#343b45', '#4f5a68', '#626e7e', '#76838f', '#a6b0b8'].map(C);
  const WCU = ['#80441a', '#ac6228', '#d48a44'].map(C);
  // pisos: azulejo branco e verde-água (Casa de Cura) e ladrilho xadrez de aço (Laboratório)
  const TILE = ['#9eacb2', '#b4c0c6', '#cfe8e2', '#dff0ec', '#edf3f4', '#fafcfc'].map(C);
  const CHECK = ['#2c313a', '#464e5a', '#58616f', '#6a7482', '#7d8795', '#949eac'].map(C);
  // praça da vila: calçada portuguesa (calcário claro, basalto) e o mosaico do sol (ouro e terracota)
  const LIME = ['#9e978a', '#bdb6a7', '#d3cdbf', '#e3ded2', '#efebe2', '#faf8f2'].map(C);
  const LIME_LIGHT = [LIME[3], LIME[4], LIME[4], LIME[5]];
  const BASALT = ['#1e1e24', '#2a2a31', '#34343c', '#4a4a54'].map(C);
  const SUN_GOLD = ['#c88a28', '#dca63a', '#ebbf55', '#f8dc86'].map(C);
  const SUN_RED = ['#9c4222', '#b8552c', '#cc6a3a', '#e48a58'].map(C);
  const PAVE = {
    ruins: ['#2a2733', '#3a3746', '#4b4758', '#5d596b', '#716d80', '#8a86a0'],
    sanctuary: ['#a39c8a', '#bdb6a2', '#d2cbb7', '#e3ddca', '#f1ecdc', '#fbf8ef'],
    volcano: ['#1e1817', '#2c2422', '#3b3130', '#4b3f3d', '#5c4f4c', '#6e605c'],
    default: ['#4e4a44', '#625d56', '#78726a', '#8e887e', '#a49e93', '#bab4a8'],
  };
  const STRAIGHT = new Set(['p', 'o', 'r', 'b', 'c', 'v', 'f', 't', 'k', 'x', 'j']);   // bordas retas (construído / relevo)
  // sombra larga no chão / sem sombra (enfeites rentes ao chão)
  const BUILDINGS = new Set(['house', 'bigHouse', 'clinic', 'lab', 'shop', 'tent', 'coliseum', 'bell', 'stall', 'machine', 'altar']);
  const FLAT = new Set(['flowers', 'reeds', 'mushroom', 'fence', 'lilypad', 'bones', 'crops', 'rug']);

  // ---------------- cor ----------------
  function shadeCol(c, k) {
    const r = c & 255, g = (c >>> 8) & 255, bl = (c >>> 16) & 255;
    return packRgba(Math.min(255, Math.round(r * k)), Math.min(255, Math.round(g * k)), Math.min(255, Math.round(bl * k)), 255);
  }
  // mistura duas cores (t = 0: a primeira; 1: a segunda)
  function mixCol(a, b, t) {
    const ar = a & 255, ag = (a >>> 8) & 255, ab = (a >>> 16) & 255;
    return packRgba(Math.round(ar + ((b & 255) - ar) * t), Math.round(ag + (((b >>> 8) & 255) - ag) * t), Math.round(ab + (((b >>> 16) & 255) - ab) * t), 255);
  }
  // escurece pixels já pintados dentro de uma elipse (sombra no chão)
  function shadowEllipse(b, cx, cy, rx, ry, k) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        if (x < 0 || y < 0 || x >= b.w || y >= b.h) continue;
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        const d = nx * nx + ny * ny;
        if (d > 1 || (d > 0.78 && hash2(x, y, 77) < 0.5)) continue;
        const i = y * b.w + x;
        b.px[i] = shadeCol(b.px[i], k);
      }
    }
  }

  // ---------------- chão ----------------
  // (v0.49.1: com o bioma, porque a área da Caçada aos Soberanos tem o chão da região do chefe de cada dia)
  function mapKey(map) { return map.id + '|' + map.biome + '|' + hashString(map.ground.join('') + '|' + JSON.stringify(map.objects)); }

  function ground(map) {
    const key = mapKey(map);
    if (groundCache.has(key)) return groundCache.get(key);
    const W = map.width, H = map.height, PW = W * T, PH = H * T;
    const P = S.PAL[map.biome] || S.PAL.forest;
    const sd = hashString(map.id) % 100000;
    const b = S.buf(PW, PH);
    const GR = S.smoothRamp(P.grass, 9), SH = S.smoothRamp(P.shade, 9), PA = S.smoothRamp(P.patch, 6), PS = S.smoothRamp(P.patchShade, 5);
    const CAN = S.smoothRamp(P.canopy, 10);
    const PV = (PAVE[map.biome] || PAVE.default).map(C);
    const row = (y) => map.ground[y < 0 ? 0 : y >= H ? H - 1 : y];
    const at = (x, y) => row(y)[x < 0 ? 0 : x >= W ? W - 1 : x];
    // células de borda (algum vizinho diferente): só nelas a fronteira é "tremida"
    const edge = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = at(x, y);
      for (let j = -1; j <= 1 && !edge[y * W + x]; j++) for (let i = -1; i <= 1; i++) if (at(x + i, y + j) !== t) { edge[y * W + x] = 1; break; }
    }
    // 1) terreno de cada pixel (fronteiras orgânicas)
    const tp = new Uint8Array(PW * PH);
    const TID = {};
    TERRAIN_IDS.forEach((t, i) => { TID[t] = i; });
    for (let py = 0; py < PH; py++) {
      const cy = py >> 4;
      for (let px = 0; px < PW; px++) {
        const cx = px >> 4;
        let t = row(cy)[cx];
        if (edge[cy * W + cx] && !STRAIGHT.has(t)) {
          const jx = px + (S.vnoise(px, py, 5, sd + 1) - 0.5) * 11, jy = py + (S.vnoise(px, py, 5, sd + 2) - 0.5) * 11;
          const u = at(Math.floor(jx / T), Math.floor(jy / T));
          if (!STRAIGHT.has(u)) t = u;
        }
        tp[py * PW + px] = TID[t];
      }
    }
    const tAt = (x, y) => TERRAIN_IDS[tp[(y < 0 ? 0 : y >= PH ? PH - 1 : y) * PW + (x < 0 ? 0 : x >= PW ? PW - 1 : x)]];
    // pontes: a direção das tábuas vale para a ponte inteira (mais larga que alta = anda na horizontal)
    const bridgeH = new Uint8Array(W * H);
    {
      const seen = new Uint8Array(W * H);
      for (let y0 = 0; y0 < H; y0++) for (let x0 = 0; x0 < W; x0++) {
        if (at(x0, y0) !== 'b' || seen[y0 * W + x0]) continue;
        const cells = [[x0, y0]];
        seen[y0 * W + x0] = 1;
        let x1 = x0, x2 = x0, y1 = y0, y2 = y0;
        for (let i = 0; i < cells.length; i++) {
          const [x, y] = cells[i];
          x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[ny * W + nx] || at(nx, ny) !== 'b') continue;
            seen[ny * W + nx] = 1; cells.push([nx, ny]);
          }
        }
        const horiz = x2 - x1 > y2 - y1 ? 1 : x2 - x1 < y2 - y1 ? 0 : (at(x0, y0 - 1) === 'w' || at(x0, y0 + 1) === 'w' ? 1 : 0);
        for (const [x, y] of cells) bridgeH[y * W + x] = horiz;
      }
    }
    // praça (calçada portuguesa 'o' e mosaico do sol 'r'): pedrinhas de ~4 px com rejunte de areia e, uma célula
    // para dentro da borda, uma onda preta (como em Copacabana); cada região de 'r' é uma elipse com o sol (raios de
    // ouro e terracota) centrada no retângulo dela, e o resto do retângulo é calçada. A borda não é reta: a praça
    // se desfaz em degradê na terra em volta (as pedrinhas rareiam e se sujam de terra, faltam algumas e outras se
    // soltam por cima da terra e da grama), para não parecer um bloco colado no chão
    const plazaT = (t) => t === 'o' || t === 'r';
    const dirtCol = (px, py) => {
      const v = 0.55 + (S.vnoise(px, py, 2.6, sd + 7) - 0.5) * 0.55 + (hash2(px, py, sd + 8) - 0.5) * 0.2;
      return hash2(px, py, sd + 9) < 0.018 ? PS[1] : PA[clamp(Math.floor(v * 6), 0, 5)];
    };
    const grassVal = (px, py) => (S.fbm(px, py, 15, sd + 3) - 0.5) * 1.0 + (S.vnoise(px, py, 3.1, sd + 4) - 0.5) * 0.8 + (hash2(px, py, sd + 5) - 0.5) * 0.22;
    const grassCol = (px, py) => GR[clamp(Math.round(4.2 + grassVal(px, py) * 7), 0, 8)];
    const nearPlaza = new Uint8Array(W * H);   // células da praça e até 2 em volta (só nelas a transição é calculada)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!plazaT(at(x, y))) continue;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        const nx = x + i, ny = y + j;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H) nearPlaza[ny * W + nx] = 1;
      }
    }
    // pixel do outro lado da borda da praça mais perto (procura até 2 células): [distância (negativa dentro), x, y]
    const plazaNear = (x, y) => {
      const cx = x >> 4, cy = y >> 4, inside = plazaT(at(cx, cy));
      let best = 40, bx = x, by = y;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
        if (plazaT(at(cx + i, cy + j)) === inside) continue;
        const x0 = (cx + i) * T, y0 = (cy + j) * T;
        const nx = clamp(x, x0, x0 + T - 1), ny = clamp(y, y0, y0 + T - 1);
        const d = Math.sqrt((nx - x) * (nx - x) + (ny - y) * (ny - y));
        if (d < best) { best = d; bx = nx; by = ny; }
      }
      return [inside ? -best : best, bx, by];
    };
    // o que aparece onde falta pedra: a terra batida (a mesma de fora, sem degrau de cor na beira) e, onde o chão de
    // fora mais perto é grama, a grama entrando entre as pedras (até uns 12 px para dentro)
    const holeCol = (px, py) => {
      const [d, bx, by] = plazaNear(px, py);
      const ua = TERRAIN[tAt(bx, by)].art;
      return (ua === 'grass' || ua === 'tall') && -d < 3 + S.vnoise(px, py, 4, sd + 63) * 12 ? grassCol(px, py) : dirtCol(px, py);
    };
    // pedrinha (col, row) com centro (qx, qy): 0 = não tem; 1 a 2 = tem, mais suja de terra quanto mais perto de fora.
    // A borda tremida (ruído) e o sorteio por pedra fazem o degradê: cheia a 11 px para dentro da borda tremida,
    // nenhuma a 11 px para fora dela.
    const FRINGE = 11;
    const DIRT_TINT = PA[3], GROUT_DIRT = mixCol(LIME[1], PA[2], 0.55);
    const stoneState = (col, row, qx, qy) => {
      const s = plazaNear(qx, qy)[0] + (S.vnoise(qx, qy, 9, sd + 60) - 0.5) * 26 + (S.vnoise(qx, qy, 3, sd + 61) - 0.5) * 8;
      if (s <= -FRINGE) return 1;
      if (s >= FRINGE) return 0;
      const f = (FRINGE - s) / (2 * FRINGE);
      return hash2(col, row, sd + 62) < f * f * (3 - 2 * f) ? 1 + (1 - f) : 0;
    };
    const stoneMask = new Uint8Array(PW * PH);   // pedras soltas fora da praça (os acabamentos da terra não passam por cima)
    const sunBox = new Map();
    {
      const seen = new Uint8Array(W * H);
      for (let y0 = 0; y0 < H; y0++) for (let x0 = 0; x0 < W; x0++) {
        if (at(x0, y0) !== 'r' || seen[y0 * W + x0]) continue;
        const cells = [[x0, y0]];
        seen[y0 * W + x0] = 1;
        let x1 = x0, x2 = x0, y1 = y0, y2 = y0;
        for (let i = 0; i < cells.length; i++) {
          const [x, y] = cells[i];
          x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[ny * W + nx] || at(nx, ny) !== 'r') continue;
            seen[ny * W + nx] = 1; cells.push([nx, ny]);
          }
        }
        for (const [x, y] of cells) sunBox.set(y * W + x, [x1, y1, x2, y2]);
      }
    }
    // cada pedrinha tem uma cor só: o desenho (onda, anéis, raios) é decidido no centro dela. Volta null onde não há
    // pedra (perto da borda): quem chama pinta a terra embaixo (dentro da praça) ou o chão de fora (pedra solta)
    const cube = (px, py, palAt) => {
      const row = py >> 2, off = (hash2(row, 0, sd + 50) * 4) | 0;
      const lx = (px + off) & 3, ly = py & 3, col = (px + off) >> 2;
      let qx = col * 4 - off + 2, qy = row * 4 + 2;
      const st = nearPlaza[(py >> 4) * W + (px >> 4)] ? stoneState(col, row, qx, qy) : 1;
      if (!st) return null;
      const dirt = st - 1;
      if (lx === 0 || ly === 0) return dirt > 0.5 ? null : dirt > 0.2 ? GROUT_DIRT : LIME[1];   // rejunte: areia; na borda, terra
      if (!plazaT(at(qx >> 4, qy >> 4))) { qx = px; qy = py; }
      const pal = plazaT(at(px >> 4, py >> 4)) ? palAt(qx, qy) : LIME_LIGHT, h = hash2(col, row, sd + 51);
      const c = lx === 1 && ly === 1 ? pal[pal.length - 1] : pal[h < 0.18 ? 0 : h < 0.75 ? 1 : Math.min(2, pal.length - 1)];
      return dirt > 0.04 ? mixCol(c, DIRT_TINT, dirt * 0.5) : c;
    };
    const edgeDist = (px, py) => {   // distância até a borda da praça e a coordenada ao longo dela
      const cx = px >> 4, cy = py >> 4, lx = px & 15, ly = py & 15;
      const open = (dx, dy) => !plazaT(at(cx + dx, cy + dy));
      const dl = open(-1, 0) ? lx : open(-2, 0) ? 16 + lx : 99, dr = open(1, 0) ? 15 - lx : open(2, 0) ? 31 - lx : 99;
      const du = open(0, -1) ? ly : open(0, -2) ? 16 + ly : 99, dd = open(0, 1) ? 15 - ly : open(0, 2) ? 31 - ly : 99;
      const d = Math.min(dl, dr, du, dd);
      return [d, d === dl || d === dr ? py : px];
    };
    // calçada: uma onda preta (como em Copacabana) correndo a uma célula da borda, por dentro do degradê
    const calcadaPal = (x, y) => {
      const [d, a] = edgeDist(x, y);
      if (d < 24 && Math.abs(d - (16 + 3 * Math.sin(a * Math.PI / 14))) < 2.2) return BASALT;
      return LIME_LIGHT;
    };
    // mosaico do sol: anel de basalto, anel claro, anel dourado e 16 raios pontudos de ouro e terracota
    const sunPal = (x, y) => {
      const box = sunBox.get((y >> 4) * W + (x >> 4));
      if (!box) return calcadaPal(x, y);
      const ccx = (box[0] + box[2] + 1) * 8, ccy = (box[1] + box[3] + 1) * 8;
      const u = (x + 0.5 - ccx) / ((box[2] - box[0] + 1) * 8 - 1), v = (y + 0.5 - ccy) / ((box[3] - box[1] + 1) * 8 - 1);
      const r = Math.sqrt(u * u + v * v);
      if (r > 1) return calcadaPal(x, y);
      if (r > 0.92) return BASALT;
      if (r > 0.86) return LIME_LIGHT;
      if (r > 0.76) return SUN_GOLD;
      if (r < 0.3) return SUN_GOLD;
      const t = (Math.atan2(v, u) + Math.PI) / (Math.PI / 8), sec = Math.floor(t) & 15, frac = t - Math.floor(t);
      if (Math.abs(frac - 0.5) * 2 < Math.min(1, (0.8 - r) / 0.4)) return sec & 1 ? SUN_RED : SUN_GOLD;
      return LIME_LIGHT;
    };
    // 2) cor de cada pixel
    for (let py = 0; py < PH; py++) {
      for (let px = 0; px < PW; px++) {
        const k = py * PW + px;
        const t = TERRAIN_IDS[tp[k]];
        const art = TERRAIN[t].art;
        let c;
        switch (art) {
          case 'grass': case 'tall': {
            const g = grassVal(px, py);
            if (art === 'tall') {
              // capim alto: lâminas verticais de 4 px, claras na ponta, com sombra entre elas
              const off = (hash2(px, 0, sd + 7) * 4) | 0;
              const seg = (py + off) >> 2, tip = ((py + off) & 3) === 0;
              const h = hash2(px, seg, sd + 6);
              let k = 2.6 + g * 4;
              if (h < 0.5) k += tip ? 3.6 : 1.8;
              c = h > 0.88 ? SH[clamp(Math.round(4 + g * 2), 0, 8)] : GR[clamp(Math.round(k), 0, 8)];
            } else c = GR[clamp(Math.round(4.2 + g * 7), 0, 8)];
            break;
          }
          case 'dirt': c = dirtCol(px, py); break;
          case 'sand': {
            const v = 0.55 + (S.vnoise(px, py, 3, sd + 10) - 0.5) * 0.5 + (hash2(px, py, sd + 11) - 0.5) * 0.25;
            c = FIXED.sand[clamp(Math.floor(v * 5), 0, 4)];
            break;
          }
          case 'mud': {
            const v = S.vnoise(px, py, 3.4, sd + 12) * 0.7 + hash2(px, py, sd + 13) * 0.3;
            c = FIXED.mud[clamp(Math.floor(v * 5), 0, 4)];
            if (hash2(px, py, sd + 14) < 0.02) c = FIXED.mud[4];
            break;
          }
          case 'paving': {
            // lajotas de 8x8 em fileiras desencontradas
            const r = py >> 3, off = (r & 1) * 4, col = (px + off) >> 3;
            const lx = (px + off) & 7, ly = py & 7;
            const tone = hash2(col, r, sd + 15);
            if (lx === 0 || ly === 0) c = PV[hash2(px, py, sd + 16) < 0.2 ? 2 : 1];
            else c = PV[clamp(2 + Math.floor(tone * 2.6) + (ly === 1 || lx === 1 ? 1 : 0) - (ly === 7 ? 1 : 0), 0, 5)];
            if (hash2(col, r, sd + 17) < 0.07 && lx > 1 && ly > 1) c = PV[1];   // lajota gasta
            break;
          }
          case 'bridge': {
            const cx = px >> 4, cy = py >> 4;
            const vert = bridgeH[cy * W + cx] === 1;   // anda na horizontal: tábuas em pé
            const a = vert ? px : py, bb = vert ? py : px;
            const plank = a >> 2;
            if ((a & 3) === 3) c = FIXED.wood[0];
            else c = FIXED.wood[clamp(2 + Math.floor(hash2(plank, bb >> 3, sd + 18) * 3) + ((a & 3) === 0 ? 1 : 0), 0, 5)];
            // corrimão nas bordas compridas que dão para fora (água, lava, vazio)
            const ly = vert ? py & 15 : px & 15;
            const out = (t) => t !== 'b' && !TERRAIN[t].walk;
            const wA = vert ? out(at(cx, cy - 1)) : out(at(cx - 1, cy)), wB = vert ? out(at(cx, cy + 1)) : out(at(cx + 1, cy));
            if ((wA && ly < 2) || (wB && ly > 13)) c = FIXED.rail[ly < 2 ? (ly === 0 ? 0 : 2) : (ly === 15 ? 0 : 1)];
            break;
          }
          case 'water': {
            const v = S.vnoise(px, py, 7, sd + 19) * 0.6 + S.vnoise(px, py, 2.2, sd + 20) * 0.3;
            c = FIXED.water[clamp(2 + Math.floor(v * 2.4), 0, 7)];
            if (hash2(px >> 1, py, sd + 21) < 0.012) c = FIXED.water[6];       // brilhos
            break;
          }
          case 'lava': {
            const w = S.worley(px, py, 7, sd + 22);
            const e = w.d2 - w.d1;
            c = e < 1.1 ? FIXED.lava[e < 0.5 ? 6 : 5] : FIXED.lava[clamp(1 + Math.floor(w.id * 2.5 + S.vnoise(px, py, 3, sd + 23) * 1.5), 0, 4)];
            break;
          }
          case 'cliff': {
            const w = S.worley(px, py, 9, sd + 24, 1.3);
            const top = w.oy < -1.6;
            let tt = top ? 0.72 + (-w.ox / 9) * 0.2 : 0.38 + (-w.ox / 9) * 0.25 + (w.id - 0.5) * 0.14;
            if (w.d2 - w.d1 < 1) tt = 0.08;
            c = CAN[clamp(Math.floor(tt * 10), 0, 9)];
            break;
          }
          case 'floor': {
            // tábuas corridas de 4 px na horizontal, emendas desencontradas
            const row = py >> 2, ly = py & 3;
            const off = (hash2(row, 0, sd + 40) * 24) | 0;
            const seg = Math.floor((px + off) / 24), lx = (px + off) % 24;
            const tone = hash2(seg, row, sd + 41);
            if (ly === 3 || lx === 0) c = FIXED.wood[1];
            else c = FIXED.wood[clamp(2 + Math.floor(tone * 2.4) + (ly === 0 ? 1 : 0), 0, 5)];
            if (hash2(px, py, sd + 42) < 0.02) c = FIXED.wood[2];
            break;
          }
          case 'tile': {
            // azulejos de 8x8, brancos e verde-água alternados, com rejunte claro
            const lx = px & 7, ly = py & 7, odd = ((px >> 3) + (py >> 3)) & 1;
            if (lx === 0 || ly === 0) c = TILE[1];
            else c = TILE[odd ? 2 + (lx === 1 || ly === 1 ? 1 : 0) : 4 + (lx === 1 || ly === 1 ? 1 : 0)];
            if (hash2(px >> 3, py >> 3, sd + 46) < 0.08 && lx > 2 && ly > 2 && lx + ly < 8) c = TILE[odd ? 3 : 5];
            break;
          }
          case 'calcada': case 'sun': {
            c = cube(px, py, art === 'sun' ? sunPal : calcadaPal);
            if (c === null) c = holeCol(px, py);   // pedra que faltou: terra batida (ou a grama entrando)
            break;
          }
          case 'checker': {
            // ladrilho xadrez de aço com rebites nos cantos
            const lx = px & 7, ly = py & 7, odd = ((px >> 3) + (py >> 3)) & 1;
            if (lx === 0 || ly === 0) c = CHECK[0];
            else c = CHECK[odd ? 2 + (lx === 1 || ly === 1 ? 1 : 0) : 4 + (lx === 1 || ly === 1 ? 1 : 0)];
            if ((lx === 2 || lx === 6) && (ly === 2 || ly === 6)) c = CHECK[odd ? 1 : 3];
            break;
          }
          case 'wall': {
            // parede vista de cima e de frente: onde embaixo não é parede aparece a face (reboco com rodapé); a face
            // combina com o piso da sala (azulejo: Casa de Cura; ladrilho xadrez: Laboratório)
            const cx = px >> 4, cy = py >> 4, ly = py & 15;
            const below = cy + 1 < H ? at(cx, cy + 1) : 'x';
            const face = below !== 'x';
            if (face && below === 't') {
              if (ly >= 13) c = WCLIN[ly === 15 ? 0 : 1];
              else if (ly <= 1) c = WALL[1];
              else if (ly === 9 || ly === 10) c = WCLIN[ly === 9 ? 3 : 2];
              else c = WCLIN[clamp(5 + Math.floor((S.vnoise(px, py, 3, sd + 43) - 0.5) * 1.4) - (ly > 11 ? 1 : 0), 4, 6)];
            } else if (face && below === 'k') {
              const sx = px & 7;
              if (ly >= 13) c = WLAB[ly === 15 ? 0 : 1];
              else if (ly <= 1) c = WALL[1];
              else if (ly === 4 || ly === 5) c = WCU[ly === 4 ? 2 : 1];
              else c = sx === 0 ? WLAB[1] : WLAB[clamp(3 + (sx === 1 ? 1 : 0) - (ly > 10 ? 1 : 0), 2, 4)];
              if ((sx === 2 || sx === 6) && (ly === 2 || ly === 11)) c = WLAB[5];
            } else if (face) {
              if (ly >= 13) c = FIXED.wood[ly === 15 ? 0 : 2];
              else if (ly <= 1) c = WALL[1];
              else c = WALL[clamp(3 + Math.floor((S.vnoise(px, py, 3, sd + 43) - 0.5) * 1.6 + (hash2(px, py, sd + 44) - 0.5) * 0.6) - (ly > 10 ? 1 : 0), 2, 5)];
            } else c = WALL[hash2(px >> 1, py >> 1, sd + 45) < 0.2 ? 0 : 1];
            break;
          }
          case 'ice': {
            // lago congelado: gelo claro com veios brancos, rachaduras finas e bolhas presas
            const v = 0.55 + (S.vnoise(px, py, 9, sd + 80) - 0.5) * 0.5 + (S.vnoise(px, py, 2.5, sd + 81) - 0.5) * 0.25;
            c = FIXED.ice[clamp(Math.floor(v * 6), 0, 5)];
            const w = S.worley(px, py, 14, sd + 82);
            if (w.d2 - w.d1 < 0.7) c = FIXED.ice[1];
            else if (Math.abs(((px + py * 0.6) % 23) - 4) < 0.6 && hash2(px >> 3, py >> 3, sd + 83) < 0.5) c = FIXED.ice[5];
            if (hash2(px, py, sd + 84) < 0.006) c = FIXED.ice[5];
            break;
          }
          case 'toxic': {
            // lodo tóxico: verde borbulhando (bolhas claras com aro escuro)
            // lodo escuro e grosso, com veios de brilho verde e bolhas (aro escuro, miolo claro)
            const v = S.vnoise(px, py, 6, sd + 85) * 0.65 + S.vnoise(px, py, 2, sd + 86) * 0.35;
            c = FIXED.toxic[clamp(1 + Math.floor(v * 3.4), 0, 4)];
            if (Math.abs(S.vnoise(px, py, 9, sd + 94) - 0.5) < 0.035) c = FIXED.toxic[5];
            const w = S.worley(px, py, 7, sd + 87);
            if (w.id < 0.22 && w.d1 < 1.3) c = FIXED.toxic[w.d1 < 0.6 ? 7 : 6];
            else if (w.id < 0.22 && w.d1 < 1.9) c = FIXED.toxic[0];
            break;
          }
          case 'abyss': {
            // o Vazio: escuridão com estrelas paradas e uma névoa violeta funda
            const v = S.vnoise(px, py, 22, sd + 88) * 0.7 + S.vnoise(px, py, 6, sd + 89) * 0.3;
            c = FIXED.abyss[clamp(Math.floor(v * 4.6), 0, 4)];
            const st = hash2(px, py, sd + 90);
            if (st < 0.004) c = FIXED.abyss[7];
            else if (st < 0.012) c = FIXED.abyss[6];
            else if (st < 0.02) c = FIXED.abyss[5];
            break;
          }
          case 'void': {
            const w = S.worley(px, py, 12, sd + 25, 1.2);
            const r1 = w.d1 / 12;
            const cloud = r1 < 0.62 + (S.vnoise(px, py, 5, sd + 26) - 0.5) * 0.3;
            const tt = cloud ? 3 + (-w.ox * 0.5 - w.oy * 0.8) / 12 * 3 + (1 - r1) * 1.5 : 0.6 + py / PH * 1.4;
            c = FIXED.sky[clamp(Math.floor(tt), 0, 5)];
            break;
          }
          default: c = GR[4];
        }
        // pedras que se soltaram da praça, por cima da terra e da grama em volta
        if (nearPlaza[(py >> 4) * W + (px >> 4)] && (art === 'grass' || art === 'tall' || art === 'dirt' || art === 'sand')) {
          const sc = cube(px, py, null);
          if (sc !== null) { c = sc; stoneMask[k] = 1; }
        }
        b.px[k] = c;
      }
    }
    // 3) acabamentos das fronteiras
    for (let py = 0; py < PH; py++) {
      for (let px = 0; px < PW; px++) {
        const k = py * PW + px;
        const t = TERRAIN_IDS[tp[k]];
        const art = TERRAIN[t].art;
        if (art === 'water') {
          // barranco: terra logo acima da água faz sombra; espuma na borda
          let land = 0;
          for (let j = 1; j <= 3; j++) if (TERRAIN[tAt(px, py - j)].walk && tAt(px, py - j) !== 'b') { land = j; break; }
          if (land === 1) b.px[k] = FIXED.water[7];
          else if (land) b.px[k] = FIXED.water[land === 2 ? 0 : 1];
          else if (TERRAIN[tAt(px - 1, py)].walk || TERRAIN[tAt(px + 1, py)].walk || TERRAIN[tAt(px, py + 1)].walk) b.px[k] = FIXED.water[hash2(px, py, sd + 27) < 0.5 ? 6 : 5];
        } else if ((art === 'dirt' || art === 'sand' || art === 'mud') && !stoneMask[k]) {
          // contorno mais escuro onde encosta na grama
          const n = tAt(px - 1, py), s2 = tAt(px + 1, py), u = tAt(px, py - 1), d = tAt(px, py + 1);
          if ([n, s2, u, d].some((q) => TERRAIN[q].art === 'grass' || TERRAIN[q].art === 'tall')) b.px[k] = art === 'dirt' ? PS[2] : art === 'sand' ? FIXED.sand[1] : FIXED.mud[0];
        } else if (art === 'lava') {
          if (!['lava'].includes(TERRAIN[tAt(px, py - 1)].art) || !['lava'].includes(TERRAIN[tAt(px, py + 1)].art) || !['lava'].includes(TERRAIN[tAt(px - 1, py)].art) || !['lava'].includes(TERRAIN[tAt(px + 1, py)].art)) b.px[k] = FIXED.lava[0];
        } else if (art === 'cliff') {
          // face da frente do penhasco (onde embaixo não é penhasco) e sombra no chão
          const cx = px >> 4, cy = py >> 4, ly = py & 15;
          if (at(cx, cy + 1) !== 'c' && ly >= 9) {
            const f = (ly - 9) / 6;
            b.px[k] = CAN[clamp(Math.floor(3.4 - f * 2.2 + (hash2(px >> 1, cy, sd + 28) - 0.5) * 1.6), 0, 9)];
            if (hash2(px, cy, sd + 29) < 0.14) b.px[k] = CAN[0];
          }
        } else if (art === 'void') {
          // ilha flutuante: pedra por baixo da borda do chão
          for (let j = 1; j <= 6; j++) {
            const up = tAt(px, py - j);
            if (TERRAIN[up].walk) { b.px[k] = C(['#6d6758', '#7d776a', '#8d8778', '#9d9786', '#aba594', '#b8b2a0'][clamp(j - 1 + (hash2(px, py, sd + 30) < 0.3 ? 1 : 0), 0, 5)]); break; }
            if (up !== 'v') break;
          }
        } else if (art === 'abyss') {
          // (v0.32) ilha do Vazio: a pedra violeta pendurada por baixo, mais funda e irregular
          const depth = 5 + Math.floor(S.vnoise(px, 0, 6, sd + 91) * 7);
          for (let j = 1; j <= depth; j++) {
            const up = tAt(px, py - j);
            if (TERRAIN[up].walk) { b.px[k] = FIXED.voidRock[clamp(5 - Math.floor(j * 5 / depth) + (hash2(px, py, sd + 92) < 0.25 ? -1 : 0), 0, 5)]; break; }
            if (up !== 'j') break;
          }
        } else if (art === 'toxic') {
          // borda do lodo: espuma clara e o barranco escuro em cima
          let land = 0;
          for (let j = 1; j <= 2; j++) if (TERRAIN[tAt(px, py - j)].walk) { land = j; break; }
          if (land === 1) b.px[k] = FIXED.toxic[0];
          else if (land === 2) b.px[k] = FIXED.toxic[1];
          else if (TERRAIN[tAt(px - 1, py)].walk || TERRAIN[tAt(px + 1, py)].walk || TERRAIN[tAt(px, py + 1)].walk) b.px[k] = FIXED.toxic[hash2(px, py, sd + 93) < 0.5 ? 6 : 5];
        } else if ((art === 'grass' || art === 'tall') && TERRAIN[tAt(px, py + 1)].art === 'cliff' && false) {
          // (reservado)
        }
      }
    }
    // sombra projetada ao pé dos penhascos
    for (let py = 0; py < PH; py++) for (let px = 0; px < PW; px++) {
      const k = py * PW + px;
      if (TERRAIN[TERRAIN_IDS[tp[k]]].walk && (tAt(px, py - 1) === 'c' || tAt(px, py - 2) === 'c') && hash2(px, py, sd + 31) < 0.85) b.px[k] = shadeCol(b.px[k], 0.72);
      else if (TERRAIN[TERRAIN_IDS[tp[k]]].walk && (tAt(px, py - 1) === 'x' || tAt(px, py - 2) === 'x' || tAt(px, py - 3) === 'x')) b.px[k] = shadeCol(b.px[k], 0.8);
      else if (TERRAIN[TERRAIN_IDS[tp[k]]].walk && (tAt(px - 1, py) === 'x' || tAt(px + 1, py) === 'x')) b.px[k] = shadeCol(b.px[k], 0.86);
    }
    // 4) tufos e flores (só na grama)
    const rng = makeRng(sd + 32);
    const TF = P.tuft.map(C);
    const FL = P.flowers.map(C);
    const nT = Math.floor(W * H * (map.biome === 'sanctuary' ? 0.25 : P.snow || P.stars || P.crystals ? 0.45 : 1.1));
    for (let i = 0; i < nT; i++) {
      const x = rng.int(2, PW - 6), y = rng.int(4, PH - 2);
      const t = tAt(x, y);
      if (TERRAIN[t].art !== 'grass' && TERRAIN[t].art !== 'tall') continue;
      if (tAt(x + 4, y) !== t || tAt(x, y - 3) !== t) continue;
      S.drawTuft(b, x, y, TF, rng);
    }
    for (let i = 0; i < Math.floor(W * H * 0.18); i++) {
      const x = rng.int(3, PW - 4), y = rng.int(3, PH - 4);
      if (TERRAIN[tAt(x, y)].art !== 'grass') continue;
      S.put(b, x, y - 1, FL[0]); S.put(b, x - 1, y, FL[0]); S.put(b, x, y, FL[1]); S.put(b, x + 1, y, FL[2]); S.put(b, x, y + 1, FL[2]);
    }
    // pedrinhas na terra
    for (let i = 0; i < Math.floor(W * H * 0.3); i++) {
      const x = rng.int(1, PW - 2), y = rng.int(1, PH - 2);
      if (TERRAIN[tAt(x, y)].art !== 'dirt') continue;
      S.put(b, x, y, PS[0]); S.put(b, x + 1, y, PA[5]);
    }
    // 5) sombras dos objetos
    for (const o of map.objects) {
      const def = WORLD_OBJECTS[o[0]];
      if (!def) continue;
      const [fw] = def.foot;
      const cx = o[1] * T + fw * T / 2, cy = o[2] * T + T - 3;
      const big = ['tree', 'pine', 'palm', 'deadTree', 'windmill'].includes(o[0]);
      if (BUILDINGS.has(o[0])) shadowEllipse(b, cx + 6, cy + 1, fw * T / 2 + 4, 5, 0.7);
      else if (!FLAT.has(o[0])) shadowEllipse(b, cx + (big ? 2 : 1), cy, big ? 10 : fw * 6, big ? 4.5 : 3, big ? 0.66 : 0.74);
    }
    const canvas = S.toCanvas(b);
    groundCache.set(key, canvas);
    if (groundCache.size > 4) groundCache.delete(groundCache.keys().next().value);
    return canvas;
  }

  // ---------------- objetos ----------------
  // sprite: { canvas, w, h, ax, ay } — (ax, ay) = canto inferior esquerdo da área ocupada
  function mk(W, H) { return S.buf(W, H); }
  function rampOf(hexes, n) { return S.smoothRamp(hexes, n); }

  function crown(b, cx, cy, rx, ry, seed, CAN) {
    for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry + 2); y++) {
      for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        const d2 = nx * nx + ny * ny;
        const bump = (S.vnoise(x, y, 2.2, seed) - 0.5) * 0.5 + (hash2(x, y, seed + 9) - 0.5) * 0.18;
        if (d2 > 1 + bump) continue;
        const nz = Math.sqrt(Math.max(0, 1 - d2));
        const light = -0.45 * nx - 0.7 * ny + 0.45 * nz;
        const v = S.vnoise(x, y, 1.6, seed + 3) * 0.55 + hash2(x, y, seed + 4) * 0.25 + light * 0.45;
        S.put(b, x, y, CAN[clamp(Math.floor(1.2 + v * 7.4 - (d2 > 0.8 ? 1.4 : 0)), 0, CAN.length - 1)]);
      }
    }
  }
  function trunk(b, x0, yTop, yBot, w, TR) {
    for (let y = yTop; y <= yBot; y++) for (let i = 0; i < w; i++) S.put(b, x0 + i, y, TR[i === 0 ? 2 : i === w - 1 ? 0 : 1]);
  }
  function box(b, x0, y0, w, h, c) { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) S.put(b, x, y, c); }
  // chama (fogueira, tocha): gota com núcleo claro; base em (cx, by), altura h, meia largura w
  function flame(b, cx, by, h, w, seed) {
    const F = FIXED.lava;
    for (let y = 0; y < h; y++) {
      const f = y / h;
      const half = w * (1 - f) * (0.78 + 0.22 * Math.sin(f * 3.2 + 0.4)) + (hash2(y, 3, seed) - 0.5) * 0.7;
      for (let x = Math.floor(cx - half - 1); x <= Math.ceil(cx + half + 1); x++) {
        const d = Math.abs(x + 0.5 - cx) / Math.max(0.55, half);
        if (d > 1) continue;
        S.put(b, x, by - y, F[clamp(Math.round(7.4 - d * 2.8 - f * 3.2), 3, 7)]);
      }
    }
  }
  const GOLD = ['#4a2e08', '#7a4e10', '#b07818', '#e0a830', '#f6d060', '#fff2b0'];
  const METALS = ['#1e2226', '#2e343a', '#454d55', '#5d6770', '#7d8890', '#a6b0b8'];
  const STONE_OF = (biome) => (biome === 'sanctuary' ? ['#8d8778', '#aaa494', '#c8c2b0', '#e2dccb', '#f6f2e6']
    : biome === 'volcano' ? ['#1e1817', '#2c2422', '#3b3130', '#4b3f3d', '#6e605c']
      : biome === 'ruins' ? ['#2e2c38', '#474556', '#63607a', '#827f98', '#a6a3b8']
        : ['#46464e', '#5e5e68', '#7a7a86', '#9a9aa6', '#bcbcc6']);

  // ---------------- construções: casas dos moradores e estabelecimentos ----------------
  // Cada estabelecimento tem o seu desenho (dá para saber o que é de longe) e as casas têm 4 estilos (parede,
  // telhado e detalhes); objectVariants (js/data/world.js) não repete o estilo no mesmo mapa.
  const pal = (hexes) => hexes.map(C);
  const GLASS = ['#4d7d99', '#86bcd8', '#d6f0fa'];
  // trapézio de telhado: de yTop (cumeeira, recuada inset px de cada lado) a yBot (beiral, de x0 a x1)
  function roofShape(b, x0, x1, yTop, yBot, inset, fn) {
    for (let y = yTop; y <= yBot; y++) {
      const f = (y - yTop) / Math.max(1, yBot - yTop), ins = Math.round((1 - f) * inset);
      for (let x = x0 + ins; x <= x1 - ins; x++) { const c = fn(x, y, f, x - x0 - ins, x1 - ins - x); if (c != null) S.put(b, x, y, c); }
    }
  }
  // janela retangular com caixilho, reflexo e cruz
  function windowRect(b, x, y, w, h, frame, opt = {}) {
    const G = pal(opt.glass || GLASS);
    box(b, x - 1, y - 1, w + 2, h + 2, frame);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) S.put(b, x + i, y + j, i + j < 3 ? G[2] : j < h / 2 ? G[1] : G[0]);
    if (opt.cross !== false) { box(b, x + (w >> 1), y, 1, h, frame); box(b, x, y + (h >> 1), w, 1, frame); }
  }
  // janela de arco (topo redondo)
  function windowArch(b, x, y, w, h, frame) {
    const G = pal(GLASS), r = w / 2, cx = x + r, cy = y + r;
    for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
      const px = x + i, py = y + j;
      const inArc = py >= cy || (px + 0.5 - cx) ** 2 + (py + 0.5 - cy) ** 2 <= (r + 1) ** 2;
      if (!inArc) continue;
      const inner = i >= 0 && i < w && j >= 0 && j < h && (py >= cy || (px + 0.5 - cx) ** 2 + (py + 0.5 - cy) ** 2 <= r * r);
      S.put(b, px, py, inner ? (i + (j - 2) < 3 ? G[2] : j < h / 2 ? G[1] : G[0]) : frame);
    }
    box(b, x + (w >> 1), y + 1, 1, h - 1, frame); box(b, x, y + Math.round(h * 0.55), w, 1, frame);
  }
  // floreira embaixo da janela
  function flowerBox(b, x, y, w, boxCol, flowers, seed) {
    box(b, x, y + 1, w, 2, boxCol); box(b, x, y + 2, w, 1, shadeCol(boxCol, 0.7));
    for (let i = 0; i < w; i++) {
      const h = hash2(x + i, y, seed);
      S.put(b, x + i, y, C(h < 0.55 ? '#3f7f30' : '#5aa840'));
      if (h > 0.6) S.put(b, x + i, y - 1, flowers[(hash2(i, x, seed) * flowers.length) | 0]);
    }
  }
  // fumaça da chaminé (bolhas que sobem e se desfazem para a direita)
  function smoke(b, x, y, tint) {
    const R = pal(tint || ['#6e6a66', '#8e8a84', '#b4b0aa', '#d8d4ce', '#f2f0ec']);
    [[x, y - 3, 3], [x + 3, y - 8, 2.6], [x + 7, y - 12, 2.1]].forEach(([cx, cy, r], i) => S.dome(b, cx, cy, r, r * 0.85, i < 2 ? R : R.slice(1).concat([R[4]]), {}));
  }
  // coração com a cruz (o sinal da Casa de Cura)
  function heartSign(b, cx, cy, r) {
    const RD = pal(['#7a1424', '#c22a3e', '#e8465a', '#ff8a96']);
    for (let y = Math.floor(cy - r * 1.3); y <= Math.ceil(cy + r * 1.2); y++) for (let x = Math.floor(cx - r * 1.4); x <= Math.ceil(cx + r * 1.4); x++) {
      const nx = (x + 0.5 - cx) / r, ny = -(y + 0.5 - cy) / r + 0.18;
      if (Math.pow(nx * nx + ny * ny - 1, 3) - nx * nx * ny * ny * ny > 0) continue;
      S.put(b, x, y, RD[clamp(Math.round(2 - nx * 0.9 + ny * 0.7), 0, 3)]);
    }
    const W = C('#ffffff');
    box(b, cx - 1, cy - 3, 2, 6, W); box(b, cx - 3, cy - 1, 6, 2, W);
  }

  // ----- casas dos moradores: 0 enxaimel (reboco e vigas, telha de barro), 1 pedra (ardósia), 2 toras (telhado de
  // tabuinhas com musgo, alpendre), 3 taipa (sapê) -----
  function paintHome(b, ax, ay, fw, style, biome, seed) {
    const Wd = fw * T, big = fw > 4;
    const wallH = big ? 28 : 22, yW = ay - wallH, roofH = big ? 30 : 24, yR = yW - roofH;
    const cx = ax + Wd / 2;
    const WD = FIXED.wood;
    const wins = big ? [ax + 8, ax + 22, ax + Wd - 30, ax + Wd - 16] : [ax + 7, ax + Wd - 15];
    const wy = yW + (big ? 8 : 6);
    let chim = null;   // [x, cor] da chaminé
    if (style === 0) {
      // reboco claro com vigas de madeira escura (postes, travessa no meio e mãos-francesas)
      const PL = pal(['#b8ae9c', '#d2c8b4', '#e4dbc8', '#f1e9d8']), TB = pal(['#2e1c10', '#4a2e1a', '#6a4426']);
      for (let y = yW; y < ay; y++) for (let x = ax; x < ax + Wd; x++) S.put(b, x, y, PL[clamp(2 + Math.round((S.vnoise(x, y, 3, seed) - 0.5) * 1.6) - (y > ay - 4 ? 1 : 0), 0, 3)]);
      const mid = yW + Math.round(wallH * 0.48);
      for (let x = ax; x < ax + Wd; x += 16) for (let y = yW; y < ay; y++) { S.put(b, x, y, TB[2]); S.put(b, x + 1, y, TB[1]); }
      for (let y = yW; y < ay; y++) { S.put(b, ax + Wd - 2, y, TB[2]); S.put(b, ax + Wd - 1, y, TB[0]); }
      box(b, ax, yW, Wd, 2, TB[1]); box(b, ax, mid, Wd, 2, TB[2]); box(b, ax, mid + 1, Wd, 1, TB[0]);
      for (let x0 = ax + 2; x0 < ax + Wd - 4; x0 += 16) for (let i = 0; i < 13; i++) {   // mãos-francesas embaixo
        const x = x0 + i, y = ay - 1 - Math.round(i * (ay - mid - 3) / 13);
        if (y > mid + 1) { S.put(b, x, y, TB[1]); S.put(b, x, y - 1, TB[2]); }
      }
      // telhado de telha de barro: fileiras de capas arredondadas
      const TC = pal(['#4a1a10', '#7a2c1a', '#a4402a', '#c25a3a', '#dc7a54']);
      roofShape(b, ax - 3, ax + Wd + 2, yR, yW + 2, 4, (x, y, f) => {
        const row = Math.floor((y - yR) / 5), ly = (y - yR) % 5, lx = (x + (row & 1) * 3) % 6;
        if (y >= yW + 1) return TC[0];
        let k = clamp(Math.round(1.6 + f * 1.4 + (hash2(x >> 1, row, seed) - 0.5) * 0.9 + (lx < 3 ? 0.6 : -0.3)), 1, 4);
        if (ly === 4 || (ly === 3 && (lx === 0 || lx === 5))) k = 0;
        return TC[k];
      });
      box(b, ax + 1, yR - 1, Wd - 2, 2, TC[4]);
      chim = [ax + Wd - 15, pal(['#5a2a1e', '#8a4430', '#a85a40'])];
    } else if (style === 1) {
      // pedras irregulares (a cor da pedra é a do bioma) e hera subindo pelo canto
      const ST = STONE_OF(biome).map(C);
      for (let y = yW; y < ay; y++) for (let x = ax; x < ax + Wd; x++) {
        const w = S.worley(x, y * 1.4, 4.2, seed + 3);
        let c = ST[clamp(Math.round(1.8 + (w.id - 0.5) * 1.8 - (w.oy) * 0.12), 1, 4)];
        if (w.d2 - w.d1 < 0.9) c = ST[0];
        S.put(b, x, y, c);
      }
      for (let y = yW; y < ay; y++) S.put(b, ax + Wd - 1, y, ST[0]);
      const IV = pal(['#1e4a1e', '#2e6a2a', '#4a9a3a', '#7ac85a']);
      for (let i = 0; i < 70; i++) {   // hera: cachos de folhas no canto esquerdo, mais densa embaixo
        const y = ay - 1 - Math.floor(Math.pow(hash2(i, 1, seed), 0.7) * (wallH + 4)), x = ax + Math.floor(hash2(i, 2, seed) * hash2(i, 3, seed) * 14);
        S.put(b, x, y, IV[1 + ((hash2(i, 4, seed) * 3) | 0)]); S.put(b, x + 1, y, IV[0]);
      }
      // ardósia: placas retangulares desencontradas
      const SL = pal(['#1a222c', '#28323e', '#364454', '#4a5a6e', '#62768c']);
      roofShape(b, ax - 3, ax + Wd + 2, yR, yW + 2, 3, (x, y, f) => {
        const row = Math.floor((y - yR) / 4), ly = (y - yR) % 4, lx = (x + (row & 1) * 4) % 8;
        if (y >= yW + 1) return SL[0];
        if (ly === 3 || lx === 0) return SL[1];
        return SL[clamp(Math.round(2 + f * 0.8 + (hash2((x + (row & 1) * 4) >> 3, row, seed) - 0.5) * 1.6), 2, 4)];
      });
      box(b, ax + 1, yR - 1, Wd - 2, 2, SL[3]);
      chim = [ax + 9, STONE_OF(biome).slice(1).map(C)];
    } else if (style === 2) {
      // toras deitadas (as pontas aparecem nos cantos)
      const LG = pal(['#3a2412', '#5a3a1c', '#7a5028', '#9a6a36', '#b88448']);
      for (let y = yW; y < ay; y++) {
        const ly = (y - yW) % 4;
        for (let x = ax; x < ax + Wd; x++) S.put(b, x, y, LG[ly === 3 ? 0 : ly === 0 ? 3 : clamp(2 + Math.round((hash2(x >> 3, (y - yW) >> 2, seed) - 0.5) * 1.4), 1, 3)]);
      }
      for (let y = yW + 1; y < ay; y += 4) for (const x0 of [ax - 2, ax + Wd - 1]) {
        S.dome(b, x0 + 1.5, y + 1, 2, 1.8, pal(['#5a3a1c', '#9a6a36', '#c8a06a', '#e0c08a', '#e0c08a']), {});
        S.put(b, x0 + 1, y + 1, LG[1]);
      }
      // tabuinhas de madeira com musgo
      const SH = pal(['#2e2012', '#4a361e', '#66502c', '#82683a', '#9c8048']), MS = pal(['#2e4a1a', '#426a24', '#5a8a30']);
      roofShape(b, ax - 3, ax + Wd + 2, yR, yW + 2, 4, (x, y, f) => {
        const row = Math.floor((y - yR) / 4), ly = (y - yR) % 4;
        const sw = 3 + ((hash2(x >> 2, row, seed) * 3) | 0), lx = (x + row * 5) % sw;
        if (y >= yW + 1) return SH[0];
        if (ly === 3 || lx === 0) return SH[1];
        if (S.fbm(x, y, 6, seed + 9) > 0.62) return MS[clamp(Math.round(1 + f + (hash2(x, y, seed) - 0.5)), 0, 2)];
        return SH[clamp(Math.round(2.2 + f * 1.2 + (hash2(x >> 2, row, seed + 1) - 0.5)), 2, 4)];
      });
      box(b, ax + 1, yR - 1, Wd - 2, 2, SH[4]);
      chim = [ax + Wd - 13, pal(['#2e343a', '#454d55', '#5d6770'])];
    } else {
      // taipa cor de barro e sapê (palha grossa, beiral arredondado)
      const AD = pal(['#8a5a2a', '#a8723a', '#c48c4c', '#d8a462', '#e6b878']);
      for (let y = yW; y < ay; y++) for (let x = ax; x < ax + Wd; x++) S.put(b, x, y, AD[clamp(Math.round(2.6 + (S.vnoise(x, y, 4, seed) - 0.5) * 1.8 - (y > ay - 3 ? 1.2 : 0) - (x > ax + Wd - 3 ? 1 : 0)), 0, 4)]);
      const TH = pal(['#4a3612', '#6e521c', '#927028', '#b48e38', '#d0aa4c', '#e6c468']);
      roofShape(b, ax - 4, ax + Wd + 3, yR + 1, yW + 3, 6, (x, y, f, dl, dr) => {
        const dy = y - yR - 1, rc = 8;   // cumeeira arredondada (cantos de raio rc)
        if (dy < rc && Math.min(dl, dr) < Math.round(rc - Math.sqrt(rc * rc - (rc - dy) * (rc - dy)))) return null;
        const strand = hash2(x, (y - yR) >> 2, seed);
        let k = clamp(Math.round(2.4 + f * 1.4 + (strand - 0.5) * 2.2), 0, 5);
        if (y >= yW + 2 - (hash2(x >> 1, 7, seed) < 0.4 ? 1 : 0)) k = Math.max(0, k - 2);
        return TH[k];
      });
      for (let x = ax - 3; x <= ax + Wd + 2; x++) if (hash2(x, 3, seed) < 0.5) S.put(b, x, yW + 4, TH[1]);   // fiapos do beiral
    }
    // porta
    const dw = big ? 12 : 10, dh = big ? 17 : 15, dx = Math.round(cx - dw / 2);
    if (style === 1) {
      // porta de arco, carvalho escuro com cravos
      const OK = pal(['#2a1a0e', '#4a2e18', '#6a4424']), JAMB = STONE_OF(biome).map(C)[0];
      for (let y = ay - dh - 1; y < ay; y++) for (let x = dx - 1; x <= dx + dw; x++) {
        const r = dw / 2 + 1, ccx = dx + dw / 2, ccy = ay - dh + r - 1;
        if (y < ccy && (x + 0.5 - ccx) ** 2 + (y + 0.5 - ccy) ** 2 > r * r) continue;
        const edge = x === dx - 1 || x === dx + dw || (y < ccy && (x + 0.5 - ccx) ** 2 + (y + 0.5 - ccy) ** 2 > (r - 1) ** 2);
        S.put(b, x, y, edge ? JAMB : OK[(x - dx) % 4 === 0 ? 0 : (x - dx) < dw / 2 ? 2 : 1]);
      }
      for (const yy of [ay - dh + 5, ay - 4]) for (let x = dx + 1; x < dx + dw - 1; x += 3) S.put(b, x, yy, C('#8a8f96'));
      S.put(b, dx + dw - 3, ay - dh / 2, C('#c8ccd2'));
    } else {
      const DC = style === 3 ? pal(['#16304e', '#24507e', '#3a6ea6']) : style === 2 ? pal(['#3a2412', '#5a3a1c', '#7a5028']) : [WD[0], WD[1], WD[2]];
      box(b, dx - 1, ay - dh - 1, dw + 2, dh + 1, style === 3 ? C('#6a4a2a') : WD[0]);
      box(b, dx, ay - dh, dw, dh, DC[2]);
      for (let x = dx + 2; x < dx + dw; x += 3) for (let y = ay - dh; y < ay; y++) S.put(b, x, y, DC[1]);
      box(b, dx, ay - dh, 1, dh, DC[0]);
      S.put(b, dx + dw - 2, ay - dh / 2, C('#ffd46a'));
    }
    // janelas
    const GL = pal(GLASS);
    for (const wx of wins) {
      if (style === 3 && !big) {
        // janela redonda na taipa
        const r = 4.5, ccx = wx + 4, ccy = wy + 4;
        for (let y = Math.floor(ccy - r - 1); y <= ccy + r + 1; y++) for (let x = Math.floor(ccx - r - 1); x <= ccx + r + 1; x++) {
          const d = Math.sqrt((x + 0.5 - ccx) ** 2 + (y + 0.5 - ccy) ** 2);
          if (d > r + 1) continue;
          S.put(b, x, y, d > r ? C('#6a4a2a') : GL[y < ccy - 1 ? (x < ccx - 1 ? 2 : 1) : 0]);
        }
        box(b, wx + 4, wy - 1, 1, 10, C('#6a4a2a')); box(b, wx - 1, wy + 4, 10, 1, C('#6a4a2a'));
        continue;
      }
      windowRect(b, wx, wy, 8, 7, style === 2 ? pal(['#3a2412'])[0] : style === 1 ? C('#3a2a1c') : WD[0]);
      if (style === 0) flowerBox(b, wx - 1, wy + 9, 10, WD[2], pal(['#e8503a', '#ff8a6a', '#fff0b0']), seed + wx);
      if (style === 1) {   // venezianas verdes abertas
        const SV = pal(['#1e4a2a', '#2e6a3a', '#3f8a4a']);
        for (const sx of [wx - 5, wx + 9]) { box(b, sx, wy - 1, 4, 9, SV[1]); for (let y = wy; y < wy + 7; y += 2) box(b, sx, y, 4, 1, SV[2]); box(b, sx + (sx < wx ? 0 : 3), wy - 1, 1, 9, SV[0]); }
      }
    }
    // alpendre da cabana de toras: telhadinho, dois esteios, banco e lampião
    if (style === 2) {
      const PW = pal(['#3a2412', '#5a3a1c', '#7a5028', '#9a6a36']);
      box(b, dx - 6, ay - dh - 5, dw + 12, 3, PW[2]); box(b, dx - 6, ay - dh - 5, dw + 12, 1, PW[3]); box(b, dx - 6, ay - dh - 3, dw + 12, 1, PW[0]);
      for (const px of [dx - 5, dx + dw + 3]) box(b, px, ay - dh - 2, 2, dh + 2, PW[1]);
      box(b, ax + 3, ay - 6, 9, 2, PW[3]); box(b, ax + 4, ay - 4, 1, 4, PW[0]); box(b, ax + 10, ay - 4, 1, 4, PW[0]);
      box(b, dx + dw + 6, ay - dh + 2, 3, 4, C('#ffd46a')); box(b, dx + dw + 6, ay - dh + 1, 3, 1, C('#2e343a')); S.put(b, dx + dw + 7, ay - dh + 3, C('#fff6c8'));
    }
    // vasos de barro na porta da casa de taipa
    if (style === 3) for (const px of [dx - 6, dx + dw + 2]) {
      S.dome(b, px + 2, ay - 2.5, 2.6, 2.4, pal(['#5a2e1a', '#8a4a2a', '#b86a3a', '#d8905a', '#d8905a']), {});
      S.dome(b, px + 2, ay - 6, 2.4, 2.2, pal(['#1e4a1e', '#2e6a2a', '#4a9a3a', '#7ac85a', '#7ac85a']), {});
    }
    // chaminé com fumaça
    if (chim) {
      const [hx, CH] = chim;
      box(b, hx, yR - 7, 6, 10, CH[1]); box(b, hx, yR - 7, 1, 10, CH[2]); box(b, hx - 1, yR - 9, 8, 2, CH[0]);
      smoke(b, hx + 3, yR - 10);
    }
  }

  // ----- Casa de Cura: reboco branco, telhado verde-água, frontão com o coração e a cruz, porta de vidro sob a
  // marquise, janelas de arco com floreiras e canteiros de ervas -----
  function paintClinic(b, ax, ay, seed) {
    const Wd = 6 * T, wallH = 30, yW = ay - wallH, cx = ax + Wd / 2;
    const PL = pal(['#9c968a', '#bdb7aa', '#d9d4c8', '#ebe7dd', '#f8f6f0']);
    const TE = pal(['#123a37', '#1d5c56', '#287c74', '#379e93', '#5cc2b4', '#a2e4d8']);
    // parede de reboco, rodapé verde-água e base de pedra clara
    for (let y = yW; y < ay; y++) for (let x = ax; x < ax + Wd; x++) {
      let k = clamp(Math.round(3 + (S.vnoise(x, y, 4, seed) - 0.5) * 1.2 + (hash2(x, y, seed) - 0.5) * 0.4), 2, 4);
      if (x > ax + Wd - 3) k = 2;
      S.put(b, x, y, PL[k]);
    }
    box(b, ax, ay - 4, Wd, 4, C('#8a9098')); box(b, ax, ay - 4, Wd, 1, C('#a6acb4')); box(b, ax, ay - 1, Wd, 1, C('#5e646c'));
    box(b, ax, ay - 7, Wd, 2, TE[2]); box(b, ax, ay - 7, Wd, 1, TE[3]);
    box(b, ax, yW, Wd, 3, TE[2]); box(b, ax, yW, Wd, 1, TE[4]); box(b, ax, yW + 2, Wd, 1, TE[1]);
    // pilastras brancas nos cantos e dos lados da entrada
    for (const px of [ax, ax + Wd - 4, cx - 18, cx + 15]) { box(b, px, yW + 3, 3, ay - 7 - yW - 3, PL[4]); box(b, px + 2, yW + 3, 1, ay - 7 - yW - 3, PL[2]); }
    // janelas de arco com floreiras (duas de cada lado)
    for (const wx of [ax + 6, ax + 23, ax + Wd - 15, ax + Wd - 32]) {
      windowArch(b, wx, yW + 7, 9, 12, TE[2]);
      flowerBox(b, wx - 1, yW + 21, 11, TE[1], pal(['#ff8fb8', '#ffffff', '#ffd0e0']), seed + wx);
    }
    // telhado de quatro águas, telhas verde-água, beiral com friso branco
    const yR = yW - 24;
    roofShape(b, ax - 3, ax + Wd + 2, yR, yW + 1, 9, (x, y, f, dl, dr) => {
      const row = Math.floor((y - yR) / 4), ly = (y - yR) % 4, lx = (x + (row & 1) * 3) % 6;
      if (y === yW + 1) return PL[4];
      if (y === yW) return TE[0];
      if (ly === 3 || lx === 0) return TE[1];
      if (dl < 2) return TE[4];                // aresta iluminada das águas laterais
      if (dr < 2) return TE[1];
      return TE[clamp(Math.round(4 - f * 1.6 + (ly === 0 ? 0.5 : 0) + (hash2(x >> 1, row, seed) - 0.5) * 0.8), 2, 5)];
    });
    box(b, ax + 7, yR - 1, Wd - 14, 2, TE[5]);
    for (const kx of [ax + 14, ax + Wd - 24]) {   // claraboias
      box(b, kx - 1, yR + 6, 12, 7, TE[0]);
      for (let j = 0; j < 5; j++) for (let i = 0; i < 10; i++) S.put(b, kx + i, yR + 7 + j, i + j < 3 ? C('#e6f6fc') : j < 2 ? C('#9cc8de') : C('#6ea4c0'));
      box(b, kx + 5, yR + 7, 1, 5, TE[1]);
    }
    // frontão sobre a entrada com o sinal (coração com a cruz num disco branco)
    const half = 22, yApex = yW - 26;
    for (let y = yApex; y <= yW + 2; y++) {
      const hw = Math.round(half * (y - yApex) / (yW + 2 - yApex));
      for (let x = cx - hw; x < cx + hw; x++) {
        const edge = x < cx - hw + 2 || x >= cx + hw - 2;
        S.put(b, x, y, edge ? TE[x < cx ? 3 : 2] : PL[clamp(Math.round(3.4 + (hash2(x, y, seed + 3) - 0.5) * 0.6) - (x > cx + hw - 6 ? 1 : 0), 2, 4)]);
      }
    }
    box(b, cx - 1, yApex - 4, 2, 4, TE[1]); S.dome(b, cx, yApex - 5, 1.8, 1.8, [TE[2], TE[3], TE[4], TE[5], TE[5]], {});
    const sy = yW - 9;
    for (let y = sy - 8; y <= sy + 8; y++) for (let x = cx - 8; x <= cx + 8; x++) {
      const d = Math.sqrt((x + 0.5 - cx) ** 2 + (y + 0.5 - sy) ** 2);
      if (d <= 8) S.put(b, x, y, d > 6.8 ? TE[1] : d > 6 ? TE[3] : C('#ffffff'));
    }
    heartSign(b, cx, sy, 4.4);
    // marquise sobre a porta, dois esteios brancos e luminárias
    const mq = ay - 26;
    box(b, cx - 15, mq, 30, 3, TE[3]); box(b, cx - 15, mq, 30, 1, TE[5]); box(b, cx - 15, mq + 2, 30, 1, TE[1]); box(b, cx - 15, mq + 3, 30, 1, PL[1]);
    for (const px of [cx - 14, cx + 12]) { box(b, px, mq + 3, 2, ay - 4 - mq - 3, PL[4]); S.put(b, px + 1, mq + 3, PL[2]); }
    for (const lx of [cx - 11, cx + 9]) { box(b, lx, mq + 6, 2, 3, C('#ffe9a0')); box(b, lx, mq + 5, 2, 1, TE[1]); S.put(b, lx, mq + 6, C('#fffbe0')); }
    // porta dupla de vidro com caixilho verde-água e degrau
    const dy0 = ay - 22;
    box(b, cx - 9, dy0 - 1, 18, 19, TE[1]);
    for (let y = dy0; y < ay - 4; y++) for (let x = cx - 8; x < cx + 8; x++) {
      const lx = x - (cx - 8), lyy = y - dy0;
      S.put(b, x, y, lx === 7 || lx === 8 ? TE[2] : lyy > 11 ? TE[3] : (lx % 8) + lyy < 5 ? C('#e6f6fc') : lyy < 6 ? C('#9cc8de') : C('#6ea4c0'));
    }
    S.put(b, cx - 2, dy0 + 9, C('#f6d060')); S.put(b, cx + 1, dy0 + 9, C('#f6d060'));
    box(b, cx - 11, ay - 4, 22, 2, C('#c4c8ce')); box(b, cx - 11, ay - 4, 22, 1, C('#e2e6ea'));
    // canteiros de ervas dos dois lados da entrada
    for (const px of [cx - 27, cx + 19]) {
      box(b, px, ay - 4, 8, 4, C('#9a5a3a')); box(b, px, ay - 4, 8, 1, C('#c07a50'));
      for (let i = 0; i < 8; i++) {
        const h = 2 + ((hash2(px + i, 1, seed) * 3) | 0);
        for (let y = 0; y < h; y++) S.put(b, px + i, ay - 5 - y, C(y === h - 1 && hash2(i, px, seed) < 0.4 ? '#ff8fb8' : (i + y) & 1 ? '#3f8a30' : '#5aaa40'));
      }
    }
  }

  // ----- Laboratório: blocos de pedra azulada com frisos de cobre, cúpula de vidro com um brilho verde dentro,
  // chaminé de metal soltando fumaça verde, antena, placa com a hélice de DNA, escotilha de líquido borbulhando
  // e uma janela com frascos -----
  function paintLab(b, ax, ay, seed) {
    const Wd = 4 * T, wallH = 26, yW = ay - wallH, cx = ax + Wd / 2;
    const ST = pal(['#2a3140', '#38414f', '#4a5568', '#5e6b82', '#76859e', '#98a8c0']);
    const CU = pal(['#4e2810', '#80441a', '#ac6228', '#d48a44', '#f2bc78']);
    const MT = METALS.map(C);
    const GN = pal(['#0e3a24', '#1d6a3a', '#2ea658', '#5cdc84', '#b6ffce']);
    const PU = pal(['#3a1e5a', '#6a3e9a', '#9a6ad0', '#caa2f2']);
    // blocos de pedra (fiadas desencontradas), base escura
    for (let y = yW; y < ay; y++) {
      const row = Math.floor((y - yW) / 5), ly = (y - yW) % 5;
      for (let x = ax; x < ax + Wd; x++) {
        const lx = (x - ax + (row & 1) * 5) % 10, blk = Math.floor((x - ax + (row & 1) * 5) / 10);
        let k = clamp(Math.round(2.6 + (hash2(blk, row, seed) - 0.5) * 1.6), 2, 4);
        if (ly === 0) k = Math.min(5, k + 1);
        if (ly === 4 || lx === 0) k = 0;
        S.put(b, x, y, ST[k]);
      }
    }
    box(b, ax, ay - 3, Wd, 3, ST[1]); box(b, ax, ay - 1, Wd, 1, ST[0]);
    box(b, ax, yW, Wd, 2, CU[3]); box(b, ax, yW + 1, Wd, 1, CU[1]);
    for (let x = ax + 2; x < ax + Wd; x += 5) S.put(b, x, yW + 1, CU[4]);
    // cano de cobre descendo pelo canto direito
    for (let y = yW + 2; y < ay - 3; y++) { S.put(b, ax + Wd - 4, y, CU[3]); S.put(b, ax + Wd - 3, y, CU[1]); }
    for (let y = yW + 6; y < ay - 3; y += 7) box(b, ax + Wd - 5, y, 4, 1, CU[4]);
    // porta de aço com rebites e escotilha
    box(b, cx - 7, ay - 19, 14, 19, CU[1]);
    for (let y = ay - 18; y < ay; y++) for (let x = cx - 6; x < cx + 6; x++) S.put(b, x, y, MT[x < cx - 4 ? 4 : x > cx + 3 ? 2 : 3]);
    for (let y = ay - 17; y < ay; y += 3) { S.put(b, cx - 5, y, MT[5]); S.put(b, cx + 4, y, MT[5]); }
    box(b, cx - 6, ay - 9, 12, 1, MT[1]);
    S.dome(b, cx, ay - 14, 2.6, 2.6, [GN[1], GN[2], GN[3], GN[4], GN[4]], {});
    // placa com a hélice de DNA
    box(b, cx - 10, yW + 2, 20, 7, CU[1]); box(b, cx - 9, yW + 3, 18, 5, ST[0]);
    for (let i = 0; i < 16; i++) {
      const x = cx - 8 + i, s = Math.sin(i * Math.PI / 4), a = yW + 5 + Math.round(s * 1.6), bb = yW + 5 - Math.round(s * 1.6);
      if (i % 2 === 0 && Math.abs(s) < 0.95) for (let y = Math.min(a, bb) + 1; y < Math.max(a, bb); y++) S.put(b, x, y, C('#e6f0f6'));
      S.put(b, x, a, GN[3]); S.put(b, x, bb, PU[3]);
    }
    // escotilha redonda com líquido verde borbulhando
    const ex = ax + 11, ey = yW + 13;
    for (let y = ey - 7; y <= ey + 7; y++) for (let x = ex - 7; x <= ex + 7; x++) {
      const d = Math.sqrt((x + 0.5 - ex) ** 2 + (y + 0.5 - ey) ** 2);
      if (d > 6.6) continue;
      let c;
      if (d > 5) c = CU[clamp(Math.round(3 - (x - ex) * 0.25 - (y - ey) * 0.25), 1, 4)];
      else if (y > ey - 1) c = GN[clamp(Math.round(3 - (y - ey) * 0.35), 1, 3)];
      else c = (x - ex) + (y - ey) < -5 ? C('#cfeef6') : ST[1];
      S.put(b, x, y, c);
    }
    for (const [bx, by] of [[ex - 2, ey + 2], [ex + 1, ey], [ex + 2, ey + 3], [ex - 1, ey - 1]]) S.put(b, bx, by, GN[4]);
    // janela com frascos
    const jx = ax + Wd - 20, jy = yW + 9;
    box(b, jx - 1, jy - 1, 12, 11, CU[2]);
    box(b, jx, jy, 10, 9, C('#18323e'));
    for (let i = 0; i < 4; i++) box(b, jx + 2 - (i >> 1), jy + 5 + i, 3 + (i >> 1) * 2, 1, C(i < 2 ? '#ffb15a' : '#ff8a3a'));
    box(b, jx + 3, jy + 3, 1, 2, C('#cfeef6'));
    box(b, jx + 7, jy + 3, 2, 6, PU[2]); box(b, jx + 7, jy + 2, 2, 1, C('#e6f0f6'));
    box(b, jx, jy + 9, 10, 1, CU[1]);
    S.put(b, jx + 1, jy, C('#cfeef6')); S.put(b, jx, jy + 1, C('#cfeef6'));
    // teto plano de chapas de zinco, com mureta na frente
    const yR = yW - 12;
    for (let y = yR; y < yW; y++) for (let x = ax - 1; x <= ax + Wd; x++) S.put(b, x, y, (x - ax) % 8 === 0 ? MT[3] : MT[clamp(4 - (y - yR > 7 ? 1 : 0) + (hash2(x >> 3, y >> 2, seed) < 0.2 ? 1 : 0), 3, 5)]);
    box(b, ax - 1, yW - 2, Wd + 2, 2, ST[4]); box(b, ax - 1, yW - 2, Wd + 2, 1, ST[5]);
    box(b, ax - 1, yR, Wd + 2, 1, MT[5]);
    // cúpula de vidro com nervuras e um brilho verde lá dentro
    const dcx = ax + 21, dby = yW - 4, dr = 14;
    for (let y = dby - dr; y <= dby; y++) for (let x = dcx - dr; x <= dcx + dr; x++) {
      const nx = (x + 0.5 - dcx) / dr, ny = (y + 0.5 - dby) / dr, d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      const nz = Math.sqrt(Math.max(0, 1 - d2));
      let c = pal(['#24505e', '#357a8c', '#5aa8ba', '#94d8e6', '#e4fbff'])[clamp(Math.round(1.6 - nx * 1.2 - ny * 0.6 + nz * 0.6), 0, 4)];
      if (ny > -0.45 && Math.abs(nx) < 0.38) c = d2 < 0.12 ? GN[4] : GN[2];   // o que cresce lá dentro
      if (Math.abs(nx) < 0.04 || Math.abs(Math.abs(nx) - 0.55) < 0.06 || Math.abs(ny + 0.5) < 0.05) c = MT[3];
      S.put(b, x, y, c);
    }
    box(b, dcx - dr - 1, dby, 2 * dr + 3, 2, CU[2]); box(b, dcx - dr - 1, dby, 2 * dr + 3, 1, CU[4]);
    S.put(b, dcx - 6, dby - 9, C('#ffffff')); S.put(b, dcx - 5, dby - 10, C('#ffffff'));
    // antena com luz vermelha
    for (let y = yW - 24; y < yW - 6; y++) S.put(b, ax + 40, y, MT[4]);
    box(b, ax + 38, yW - 16, 5, 1, MT[3]);
    S.put(b, ax + 40, yW - 25, C('#ff4a3a')); S.put(b, ax + 39, yW - 25, C('#ff9a8a')); S.put(b, ax + 40, yW - 26, C('#ffd0c8'));
    // chaminé de metal com cintas de cobre e fumaça esverdeada
    const hx = ax + Wd - 15;
    box(b, hx, yW - 30, 6, 26, MT[3]); box(b, hx, yW - 30, 1, 26, MT[4]); box(b, hx + 5, yW - 30, 1, 26, MT[2]);
    for (const yy of [yW - 22, yW - 12]) box(b, hx, yy, 6, 2, CU[2]);
    box(b, hx - 1, yW - 32, 8, 2, MT[4]); box(b, hx - 1, yW - 31, 8, 1, MT[2]);
    smoke(b, hx + 3, yW - 32, ['#3e6a4e', '#5e9472', '#86c49c', '#bce8cc', '#eafff2']);
  }

  // ----- Empório: fachada de loja (sobe acima do telhado) com a tabuleta pintada (moeda, poção e saco), toldo
  // listrado sobre duas vitrines com mercadorias, porta de madeira, placa da moeda pendurada, barril de maçãs e
  // sacas de grão na frente -----
  function paintShop(b, ax, ay, seed) {
    const Wd = 4 * T, wallH = 24, yW = ay - wallH, cx = ax + Wd / 2;
    const WB = pal(['#4a2a12', '#6a3e1c', '#8a5428', '#a86c36', '#c48a4a', '#dca866']);
    const GD = GOLD.map(C);
    // telhado vermelho escuro atrás da fachada
    const yF = yW - 17;
    roofShape(b, ax + 4, ax + Wd - 5, yF - 8, yF + 2, 3, (x, y, f) => {
      const row = Math.floor((y - yF + 8) / 3);
      return pal(['#4a1a14', '#6e2a1e', '#8e3a28'])[(y - yF + 8) % 3 === 2 ? 0 : (x + row) % 5 === 0 ? 0 : 1 + (f > 0.5 ? 1 : 0)];
    });
    // tábuas na vertical (paredes) e na horizontal (fachada)
    for (let y = yW; y < ay; y++) for (let x = ax; x < ax + Wd; x++) {
      const bd = (x - ax) >> 2;
      S.put(b, x, y, (x - ax) % 4 === 0 ? WB[1] : WB[clamp(Math.round(3 + (hash2(bd, 0, seed) - 0.5) * 1.6 + (hash2(x, y >> 2, seed) - 0.5) * 0.4), 2, 4)]);
    }
    for (let y = yF; y < yW; y++) for (let x = ax - 1; x <= ax + Wd; x++) {
      const row = (y - yF) >> 2;
      S.put(b, x, y, (y - yF) % 4 === 3 ? WB[1] : WB[clamp(Math.round(3.4 + (hash2(row, (x + row * 7) >> 4, seed + 1) - 0.5) * 1.4), 2, 5)]);
    }
    // topo da fachada: cornija com o centro mais alto
    box(b, ax - 2, yF - 2, Wd + 4, 2, WB[5]); box(b, ax - 2, yF, Wd + 4, 1, WB[0]);
    box(b, cx - 13, yF - 6, 26, 4, WB[3]); box(b, cx - 14, yF - 7, 28, 2, WB[5]); box(b, cx - 13, yF - 3, 26, 1, WB[1]);
    // tabuleta: moeda, poção e saco pintados
    box(b, cx - 21, yF + 2, 42, 12, WB[0]); box(b, cx - 20, yF + 3, 40, 10, C('#efe2bf')); box(b, cx - 20, yF + 12, 40, 1, C('#cdbb92'));
    S.dome(b, cx - 12, yF + 8, 3.6, 3.6, [GD[1], GD[2], GD[3], GD[4], GD[5]], {}); box(b, cx - 12, yF + 6, 1, 4, GD[1]);
    box(b, cx - 1, yF + 4, 2, 2, C('#e6f0f6')); S.dome(b, cx, yF + 9, 3.2, 3, pal(['#6a1424', '#b02a3a', '#e8465a', '#ff9aa6', '#ffffff']), {});
    S.dome(b, cx + 12, yF + 9, 3.6, 3.2, pal(['#4a2e14', '#7a5028', '#a87a44', '#d0a464', '#e8c48a']), {}); box(b, cx + 11, yF + 5, 3, 1, C('#7a5028'));
    // toldo listrado (vermelho e creme) com a barra recortada
    const AW = pal(['#c83c3c', '#f2ead8']), AS = pal(['#922a2a', '#d4c8b0']);
    for (let y = yW + 1; y <= yW + 6; y++) for (let x = ax - 2; x <= ax + Wd + 1; x++) {
      const st = Math.floor((x - ax + 2) / 4) & 1;
      if (y === yW + 6 && ((x - ax + 2) & 3) === 3) continue;
      S.put(b, x, y, y === yW + 1 ? shadeCol(AW[st], 1.08) : y >= yW + 5 ? AS[st] : AW[st]);
    }
    box(b, ax, yW + 7, Wd, 1, WB[1]);
    // vitrines com mercadorias
    const vit = (vx, goods) => {
      box(b, vx - 1, yW + 8, 18, 12, WB[0]);
      box(b, vx, yW + 9, 16, 10, C('#33505e'));
      box(b, vx, yW + 14, 16, 1, WB[2]);
      goods(vx);
      S.put(b, vx + 1, yW + 9, C('#cfeef6')); S.put(b, vx, yW + 10, C('#cfeef6')); S.put(b, vx + 2, yW + 9, C('#9cc8de'));
    };
    vit(ax + 3, (vx) => {
      [['#e8465a', 1], ['#4aa8ff', 5], ['#6dff8b', 9], ['#c08bff', 13]].forEach(([col, i]) => { box(b, vx + i, yW + 11, 2, 3, C(col)); S.put(b, vx + i, yW + 10, C('#e6f0f6')); });
      for (let i = 0; i < 5; i++) S.dome(b, vx + 2 + i * 3, yW + 17, 1.3, 1.3, pal(['#7a1414', '#c22a2a', '#e84a3a', '#ff9a7a', '#ffffff']), {});
    });
    vit(ax + Wd - 19, (vx) => {
      S.dome(b, vx + 4, yW + 16.5, 3, 2.4, pal(['#4a2e14', '#7a5028', '#a87a44', '#d0a464', '#e8c48a']), {});
      S.dome(b, vx + 11, yW + 17, 3.4, 1.8, pal(['#7a4a14', '#b8782a', '#d89e46', '#f0c070', '#ffe0a0']), {});
      box(b, vx + 3, yW + 11, 4, 3, C('#f0c040')); S.put(b, vx + 3, yW + 11, C('#fff0a0'));
      S.dome(b, vx + 11, yW + 12, 2, 2, GD.slice(1), {});
    });
    // porta de madeira com vidro e maçaneta
    box(b, cx - 7, ay - 18, 14, 18, WB[0]);
    box(b, cx - 6, ay - 17, 12, 17, WB[3]);
    for (let y = ay - 17; y < ay; y++) S.put(b, cx, y, WB[1]);
    box(b, cx - 5, ay - 15, 4, 5, C('#86bcd8')); box(b, cx + 1, ay - 15, 4, 5, C('#86bcd8'));
    S.put(b, cx - 5, ay - 15, C('#d6f0fa')); S.put(b, cx + 1, ay - 15, C('#d6f0fa'));
    S.put(b, cx - 2, ay - 8, GD[4]); S.put(b, cx + 1, ay - 8, GD[4]);
    // placa da moeda pendurada num braço de ferro
    const MT = METALS.map(C);
    box(b, ax + Wd - 1, yW + 2, 8, 1, MT[1]); box(b, ax + Wd + 2, yW + 3, 1, 2, MT[2]); box(b, ax + Wd + 5, yW + 3, 1, 2, MT[2]);
    S.dome(b, ax + Wd + 4, yW + 9, 4.2, 4.2, [GD[0], GD[2], GD[3], GD[4], GD[5]], {});
    box(b, ax + Wd + 3, yW + 7, 2, 4, GD[1]); box(b, ax + Wd + 2, yW + 8, 4, 2, GD[1]);
    // barril de maçãs e sacas de grão na frente
    for (let y = ay - 9; y < ay; y++) for (let x = ax + 1; x <= ax + 8; x++) {
      const nx = (x - 4.5 - ax) / 4;
      S.put(b, x, y, y === ay - 7 || y === ay - 3 ? C(nx < 0 ? '#8a9098' : '#4e545c') : WB[clamp(Math.floor(3.4 - nx * 1.6), 0, 5)]);
    }
    for (let i = 0; i < 6; i++) S.dome(b, ax + 2.5 + (i % 3) * 2.2, ay - 10 - (i >> 1 & 1) - (i > 2 ? 1 : 0), 1.3, 1.2, pal(['#7a1414', '#c22a2a', '#e84a3a', '#ff9a7a', '#ffffff']), {});
    for (const [sx, sy] of [[ax + Wd - 9, ay - 1], [ax + Wd - 4, ay - 1], [ax + Wd - 7, ay - 5]]) {
      S.dome(b, sx, sy - 2.5, 3, 2.8, pal(['#6a5a3a', '#8e7c54', '#b4a074', '#d4c294', '#e8dab0']), {});
      box(b, sx - 1, sy - 6, 2, 1, C('#6a5a3a'));
    }
  }

  function paint(type, variant, biome) {
    const P = S.PAL[biome] || S.PAL.forest;
    const seed = hashString(type + '|' + variant + '|' + biome);
    const rng = makeRng(seed);
    const TR = P.trunk.map(C);
    const CAN = rampOf(P.canopy, 10);
    const WD = FIXED.wood;
    let b, ax, ay;
    switch (type) {
      case 'tree': {
        b = mk(30, 38); ax = 7; ay = 34;
        trunk(b, 13, 22, 33, 4, TR);
        crown(b, 15 + rng.range(-1, 1), 14, 12 + rng.range(-1, 1), 11, seed, CAN.slice(1));
        crown(b, 10, 18, 6, 5, seed + 5, CAN.slice(0, 8));
        crown(b, 20, 17, 6, 5, seed + 6, CAN.slice(1, 9));
        break;
      }
      case 'pine': {
        b = mk(24, 40); ax = 4; ay = 36;
        trunk(b, 10, 28, 35, 4, TR);
        const G2 = CAN.slice(0, 7);
        for (let layer = 0; layer < 4; layer++) {
          const yb = 30 - layer * 7, hw = 10 - layer * 2.2, hgt = 11;
          for (let y = yb - hgt; y <= yb; y++) {
            const f = (y - (yb - hgt)) / hgt;
            const half = hw * f;
            for (let x = Math.floor(12 - half); x <= Math.ceil(12 + half); x++) {
              const nx = (x - 12) / (half + 0.01);
              const v = 0.55 - nx * 0.35 - f * 0.25 + (hash2(x, y, seed + layer) - 0.5) * 0.35;
              S.put(b, x, y, G2[clamp(Math.floor(v * 6 + 1), 0, 6)]);
            }
          }
        }
        break;
      }
      case 'palm': {
        b = mk(30, 40); ax = 7; ay = 36;
        for (let y = 12; y <= 35; y++) { const x = Math.round(14 + Math.sin(y * 0.12) * 2); S.put(b, x, y, TR[2]); S.put(b, x + 1, y, TR[1]); S.put(b, x + 2, y, TR[0]); }
        for (let a = 0; a < 6; a++) {
          const ang = (a / 6) * Math.PI * 2;
          for (let r = 0; r < 12; r++) { const x = 15 + Math.cos(ang) * r, y = 12 + Math.sin(ang) * r * 0.55 + r * r * 0.03; S.put(b, x, y, CAN[clamp(6 - (r >> 2), 0, 9)]); S.put(b, x, y + 1, CAN[2]); }
        }
        break;
      }
      case 'deadTree': {
        b = mk(26, 34); ax = 5; ay = 30;
        S.deadTree(b, 12, 30, TR, rng);
        S.deadTree(b, 13, 30, TR, makeRng(seed + 1));
        break;
      }
      case 'stump': {
        b = mk(18, 16); ax = 1; ay = 13;
        S.dome(b, 9, 9, 5, 3, [TR[0], TR[1], TR[2], WD[4], WD[5]].map((x) => x), {});
        for (let y = 9; y <= 12; y++) for (let x = 4; x <= 14; x++) if (Math.abs(x - 9) <= 5) S.put(b, x, y, x < 7 ? TR[2] : x > 11 ? TR[0] : TR[1]);
        S.dome(b, 9, 8, 5, 2.4, [WD[2], WD[3], WD[4], WD[5], WD[5]], {});
        S.put(b, 9, 8, WD[1]); S.put(b, 8, 8, WD[2]);
        break;
      }
      case 'flowers': {
        b = mk(16, 14); ax = 0; ay = 14;
        const FL = P.flowers.map(C);
        for (let i = 0; i < 5; i++) {
          const x = rng.int(2, 13), y = rng.int(4, 11);
          S.put(b, x, y + 1, C('#3a6a2a')); S.put(b, x, y + 2, C('#2e5a22'));
          S.put(b, x, y - 1, FL[i % 3]); S.put(b, x - 1, y, FL[i % 3]); S.put(b, x + 1, y, FL[(i + 1) % 3]); S.put(b, x, y, C('#fff4b0'));
        }
        break;
      }
      case 'fence': {
        const horiz = variant === 'h' || variant === 'x';
        b = mk(18, 22); ax = 1; ay = 18;
        if (horiz || variant === 'x') {
          for (const y of [8, 12]) for (let x = 0; x <= 17; x++) { S.put(b, x, y, WD[3]); S.put(b, x, y + 1, WD[1]); }
        }
        if (!horiz || variant === 'x') for (let y = 0; y <= 18; y++) { S.put(b, 8, y, WD[3]); S.put(b, 9, y, WD[1]); }
        for (const x of horiz ? [1, 15] : [8]) { for (let y = 5; y <= 17; y++) { S.put(b, x, y, WD[4]); S.put(b, x + 1, y, WD[2]); } S.put(b, x, 4, WD[5]); S.put(b, x + 1, 4, WD[3]); }
        break;
      }
      case 'lamp': {
        b = mk(12, 34); ax = -2; ay = 30;
        const M = ['#1e2226', '#3a4148', '#5d6770'].map(C);
        for (let y = 10; y <= 29; y++) { S.put(b, 5, y, M[2]); S.put(b, 6, y, M[1]); }
        box(b, 4, 29, 4, 2, M[0]);
        box(b, 3, 3, 6, 7, M[0]);
        box(b, 4, 4, 4, 5, C('#ffd46a'));
        S.put(b, 4, 4, C('#fff6c8')); S.put(b, 5, 4, C('#fff6c8'));
        box(b, 2, 2, 8, 1, M[1]);
        break;
      }
      case 'sign': {
        b = mk(18, 24); ax = 1; ay = 20;
        for (let y = 10; y <= 19; y++) { S.put(b, 8, y, WD[3]); S.put(b, 9, y, WD[1]); }
        box(b, 2, 3, 14, 8, WD[3]);
        box(b, 2, 3, 14, 1, WD[5]); box(b, 2, 10, 14, 1, WD[0]); box(b, 2, 3, 1, 8, WD[1]); box(b, 15, 3, 1, 8, WD[0]);
        for (const y of [5, 7]) for (let x = 4; x <= 13; x++) if (hash2(x, y, seed) < 0.7) S.put(b, x, y, WD[0]);
        break;
      }
      case 'barrel': {
        b = mk(16, 20); ax = 0; ay = 16;
        for (let y = 5; y <= 15; y++) for (let x = 3; x <= 12; x++) {
          const nx = (x - 7.5) / 5;
          const c = WD[clamp(Math.floor(3.4 - nx * 1.6 - (x === 3 ? 1 : 0)), 0, 5)];
          S.put(b, x, y, (y === 7 || y === 13) ? C(nx < 0 ? '#8a9098' : '#4e545c') : c);
        }
        S.dome(b, 7.5, 5, 5, 1.8, [WD[1], WD[2], WD[3], WD[4], WD[5]], {});
        break;
      }
      case 'well': {
        b = mk(34, 36); ax = 1; ay = 32;
        const ST = ['#4a4a44', '#66665e', '#82827a', '#a09f96', '#bcbbb2'].map(C);
        // anel de pedra
        for (let y = 18; y <= 30; y++) for (let x = 3; x <= 30; x++) {
          const nx = (x - 16.5) / 13.5, ny = (y - 24) / 6.5;
          if (nx * nx + ny * ny > 1) continue;
          const inner = (nx * nx) / 0.55 + ((y - 22.5) / 3.6) ** 2 < 1;
          if (inner) { S.put(b, x, y, y < 22 ? C('#10202c') : FIXED.water[1]); continue; }
          const brick = ((x + (y >> 2) * 3) >> 2) + (y >> 2) * 7;
          S.put(b, x, y, ((x + (y >> 2) * 3) & 3) === 0 || (y & 3) === 0 ? ST[0] : ST[clamp(1 + Math.floor(hash2(brick, 0, seed) * 3) - (y > 27 ? 1 : 0), 0, 4)]);
        }
        // telhadinho
        for (const x of [5, 27]) for (let y = 6; y <= 22; y++) { S.put(b, x, y, WD[3]); S.put(b, x + 1, y, WD[1]); }
        for (let y = 1; y <= 8; y++) for (let x = 2 + (8 - y); x <= 31 - (8 - y) * 0 && x <= 31; x++) {
          if (x < 2 + Math.max(0, 5 - y) || x > 31 - Math.max(0, 5 - y)) continue;
          S.put(b, x, y, (y & 1) ? C('#7a2e22') : C('#9a3e2c'));
        }
        box(b, 2, 8, 30, 1, C('#4a1a12'));
        break;
      }
      case 'house': case 'bigHouse': {
        const fw = type === 'bigHouse' ? 6 : 4;
        b = mk(fw * T + 10, fw > 4 ? 88 : 76);
        ax = 4; ay = b.h - 3;
        paintHome(b, ax, ay, fw, (variant | 0) % 4, biome, seed);
        break;
      }
      case 'clinic': {
        b = mk(6 * T + 8, 68); ax = 4; ay = 65;
        paintClinic(b, ax, ay, seed);
        break;
      }
      case 'lab': {
        b = mk(4 * T + 8, 77); ax = 4; ay = 74;
        paintLab(b, ax, ay, seed);
        break;
      }
      case 'shop': {
        b = mk(4 * T + 16, 54); ax = 4; ay = 51;
        paintShop(b, ax, ay, seed);
        break;
      }
      case 'tent': {
        const Wd = 3 * T;
        b = mk(Wd + 2, 44); ax = 1; ay = 40;
        const CL = [['#8a2a2a', '#b83a3a', '#d85a4a'], ['#2a4a8a', '#3a64b8', '#5a84d8']][(variant | 0) % 2].map(C);
        for (let y = 8; y < 40; y++) {
          const f = (y - 8) / 32, half = 4 + f * (Wd / 2 - 3);
          for (let x = Math.floor(Wd / 2 - half); x <= Math.ceil(Wd / 2 + half); x++) {
            const stripe = Math.floor((x - Wd / 2) / 5) & 1;
            S.put(b, x + 1, y, CL[x < Wd / 2 ? 2 - stripe : 1 - stripe]);
          }
        }
        for (let y = 22; y < 40; y++) { const half = (y - 22) * 0.35; for (let x = Math.floor(Wd / 2 - half); x <= Math.ceil(Wd / 2 + half); x++) S.put(b, x + 1, y, C('#1e1414')); }
        for (let y = 2; y < 10; y++) S.put(b, Wd / 2 + 1, y, WD[1]);
        break;
      }
      case 'statue': {
        const Wd = 2 * T;
        b = mk(Wd + 2, 44); ax = 1; ay = 40;
        const ST = (biome === 'sanctuary' ? ['#8d8778', '#aaa494', '#c8c2b0', '#e2dccb', '#f6f2e6'] : ['#46464e', '#5e5e68', '#7a7a86', '#9a9aa6', '#bcbcc6']).map(C);
        box(b, 3, 30, Wd - 4, 10, ST[1]); box(b, 3, 30, Wd - 4, 2, ST[3]); box(b, 3, 38, Wd - 4, 2, ST[0]);
        box(b, 6, 26, Wd - 10, 4, ST[2]);
        // figura: monstro estilizado de pedra
        S.dome(b, Wd / 2 + 1, 18, 8, 8, ST, {});
        S.dome(b, Wd / 2 + 1, 8, 5.5, 5, ST, {});
        S.dome(b, Wd / 2 - 3, 3, 1.6, 2.6, ST, {}); S.dome(b, Wd / 2 + 5, 3, 1.6, 2.6, ST, {});
        S.put(b, Wd / 2 - 1, 8, ST[0]); S.put(b, Wd / 2 + 3, 8, ST[0]);
        break;
      }
      case 'coliseum': {
        // arena redonda vista em 3/4: aro com arquibancada e areia, muralha curva com arcos e o portão
        const Wd = 8 * T, wallH = 30, ry = 15;
        b = mk(Wd + 4, 86); ax = 2; ay = 84;
        const SS = ['#5e4a36', '#7a6248', '#977c5c', '#b39871', '#cdb389', '#e3cda3'].map(C);
        const cx = ax + Wd / 2, rx = Wd / 2 - 1, cy = ay - wallH - ry;
        const arc = (x) => { const u = (x + 0.5 - cx) / rx; return Math.abs(u) > 1 ? null : Math.sqrt(1 - u * u); };
        // de cima: borda do aro, degraus (com público) e a areia
        for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) {
          const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, r = Math.sqrt(nx * nx + ny * ny);
          if (r > 1) continue;
          let c;
          if (r > 0.9) c = SS[ny < 0 ? 5 : 4];
          else if (r > 0.58) {
            const step = Math.floor((r - 0.58) / 0.32 * 4);
            c = SS[1 + (step & 1) + (ny < 0 ? 1 : 0)];
            if (hash2(x, y, seed) < 0.18) c = C(['#c83c3c', '#3c6cc8', '#e8c84a', '#f0f0e8', '#5aa05a'][(hash2(x, y, seed + 1) * 5) | 0]);
          } else c = r > 0.54 ? FIXED.sand[0] : FIXED.sand[clamp(2 + Math.floor(S.vnoise(x, y, 3, seed) * 2.4), 0, 4)];
          S.put(b, x, y, c);
        }
        // muralha da frente: fiadas de pedra, o meio da curva mais claro
        for (let x = cx - rx; x <= cx + rx; x++) {
          const s = arc(x);
          if (s == null) continue;
          const top = Math.floor(cy + ry * s), bot = top + wallH;
          const lit = Math.cos(((x + 0.5 - cx) / rx) * 1.35);
          for (let y = top; y < bot; y++) {
            const row = Math.floor((bot - y) / 5), bx = x + (row & 1) * 4;
            let k = clamp(Math.round(1 + lit * 2.6 + (hash2(bx >> 3, row, seed + 2) - 0.5) * 0.9), 0, 5);
            if ((bot - y) % 5 === 0 || bx % 8 === 0) k = Math.max(0, k - 2);
            S.put(b, x, y, SS[k]);
          }
          S.put(b, x, top, SS[5]);
          S.put(b, x, bot - 1, SS[0]);
        }
        // ameias
        for (let x = cx - rx + 4; x <= cx + rx - 4; x += 6) { const s = arc(x); if (s == null) continue; const t = Math.floor(cy + ry * s); box(b, x, t - 2, 3, 2, SS[4]); box(b, x, t - 2, 3, 1, SS[5]); }
        // arcos (dois andares) seguindo a curva da base
        const arch = (x0, yb, w, h) => {
          const r = w / 2, ccx = x0 + r, ccy = yb - h + r;
          for (let y = yb - h; y < yb; y++) for (let x = x0; x < x0 + w; x++) {
            if (y < ccy && ((x + 0.5 - ccx) ** 2 + (y + 0.5 - ccy) ** 2) > r * r) continue;
            S.put(b, x, y, x === x0 || (y < ccy + 1 && ((x + 0.5 - ccx) ** 2 + (y + 1.5 - ccy) ** 2) > r * r) ? C('#3a2c20') : C('#1e1712'));
          }
        };
        const gateW = 20;
        for (let x = cx - rx + 7; x + 9 <= cx + rx - 5; x += 14) {
          if (Math.abs(x + 4.5 - cx) < gateW / 2 + 7) continue;
          const s = arc(x + 4); if (s == null) continue;
          const bot = Math.floor(cy + ry * s) + wallH;
          arch(x, bot - 2, 9, 12);
          arch(x + 1, bot - 17, 7, 9);
        }
        // portão com grade e a placa das espadas cruzadas
        arch(cx - gateW / 2, ay, gateW, 19);
        for (let y = ay - 13; y < ay; y++) for (const x of [cx - 6, cx - 1, cx + 4]) S.put(b, x, y, C('#5a4a3a'));
        for (let x = cx - gateW / 2 + 1; x < cx + gateW / 2 - 1; x++) S.put(b, x, ay - 9, C('#5a4a3a'));
        box(b, cx - 9, ay - 27, 18, 6, C('#7a2e22')); box(b, cx - 9, ay - 27, 18, 1, C('#d06c48')); box(b, cx - 9, ay - 22, 18, 1, C('#4a1a12'));
        for (let i = 0; i < 5; i++) { S.put(b, cx - 3 + i, ay - 26 + i, C('#f6d060')); S.put(b, cx + 1 - i, ay - 26 + i, C('#e0e4e8')); }
        // estandartes pendurados e bandeiras no alto
        for (const [fx, col] of [[cx - 44, ['#8a2a2a', '#c83c3c']], [cx - 28, ['#8a6a1a', '#e8c84a']], [cx + 24, ['#8a6a1a', '#e8c84a']], [cx + 40, ['#2a4a8a', '#3c64c8']]]) {
          const s = arc(fx); if (s == null) continue;
          const t = Math.floor(cy + ry * s) + 1;
          for (let y = t; y < t + 11; y++) for (let x = fx; x < fx + 5; x++) if (!(y > t + 8 && x === fx + 2)) S.put(b, x, y, C(col[x === fx ? 0 : 1]));
        }
        for (const u of [-0.72, 0, 0.72]) {
          const fx = Math.round(cx + u * rx), fy = Math.floor(cy - ry * Math.sqrt(1 - u * u));
          for (let y = fy - 13; y <= fy; y++) S.put(b, fx, y, WD[1]);
          for (let y = 0; y < 5; y++) for (let x = 1; x <= 8 - y; x++) S.put(b, fx + x, fy - 13 + y, C(u === 0 ? (y < 2 ? '#e8c84a' : '#c8a030') : (y < 2 ? '#e85a4a' : '#b83a3a')));
        }
        break;
      }
      case 'bell': {
        // o Sino da Alvorada: duas colunas, viga, telhadinho dourado e o sino rachado (sem badalo)
        const Wd = 3 * T;
        b = mk(Wd + 4, 82); ax = 2; ay = 78;
        const MB = STONE_OF(biome === 'sanctuary' ? 'sanctuary' : 'ruins').map(C);
        const GD = GOLD.map(C);
        box(b, ax, ay - 8, Wd, 8, MB[1]); box(b, ax, ay - 8, Wd, 2, MB[3]); box(b, ax, ay - 1, Wd, 1, MB[0]);
        box(b, ax + 3, ay - 12, Wd - 6, 4, MB[2]); box(b, ax + 3, ay - 12, Wd - 6, 1, MB[4]);
        for (const x0 of [ax + 5, ax + Wd - 12]) {
          for (let y = ay - 62; y < ay - 12; y++) for (let i = 0; i < 7; i++) S.put(b, x0 + i, y, MB[i === 0 ? 1 : i === 6 ? 0 : i < 3 ? 4 : 3]);
          box(b, x0 - 1, ay - 15, 9, 3, MB[2]); box(b, x0 - 1, ay - 64, 9, 3, MB[3]);
        }
        box(b, ax + 2, ay - 68, Wd - 4, 5, WD[2]); box(b, ax + 2, ay - 68, Wd - 4, 1, WD[4]); box(b, ax + 2, ay - 64, Wd - 4, 1, WD[0]);
        for (let y = ay - 78; y < ay - 67; y++) {
          const f = (y - (ay - 78)) / 11, half = 5 + f * (Wd / 2);
          for (let x = Math.floor(ax + Wd / 2 - half); x <= Math.ceil(ax + Wd / 2 + half); x++) S.put(b, x, y, (y - (ay - 78)) % 3 === 2 ? GD[1] : GD[2 + (((x - ax) >> 2) & 1)]);
        }
        box(b, ax + Wd / 2 - 1, ay - 81, 3, 3, GD[4]);
        const bx = ax + Wd / 2, top = ay - 60, bot = ay - 27;
        box(b, bx - 2, top - 3, 5, 3, GD[1]);
        for (let y = top; y <= bot; y++) {
          // perfil de sino: coroa arredondada, cintura e boca aberta
          const f = (y - top) / (bot - top), half = f < 0.12 ? 3 + Math.sqrt(f / 0.12) * 3.2 : 6 + 1.2 * (f - 0.12) + 4.6 * Math.pow(Math.max(0, f - 0.5) / 0.5, 2);
          for (let x = Math.floor(bx - half); x <= Math.ceil(bx + half); x++) {
            const nx = (x + 0.5 - bx) / half;
            if (Math.abs(nx) > 1) continue;
            let k = clamp(Math.round(3.4 - nx * 2.3), 0, 5);
            if (y >= bot - 1) k = Math.max(0, k - 2);
            if (y === Math.round(top + (bot - top) * 0.72)) k = Math.min(5, k + 1);   // friso
            S.put(b, x, y, GD[k]);
          }
        }
        let crx = bx + 3;
        for (let y = top + 7; y < bot - 2; y++) { S.put(b, crx, y, GD[0]); if ((y & 3) === 1) crx += hash2(y, 1, seed) < 0.5 ? -1 : 1; }
        break;
      }
      case 'windmill': {
        b = mk(58, 84); ax = 13; ay = 80;
        const WL = ['#8a8070', '#a89c88', '#c8bca4', '#e2d8c0', '#f4ecd8'].map(C);
        const hubX = 29, hubY = 30;
        for (let y = 34; y < ay; y++) {
          const f = (y - 34) / (ay - 34), half = 8 + f * 6.5;
          for (let x = Math.floor(hubX - half); x <= Math.ceil(hubX + half); x++) {
            const nx = (x + 0.5 - hubX) / half;
            if (Math.abs(nx) > 1) continue;
            let k = clamp(Math.round(2.7 - nx * 1.9), 0, 4);
            if ((y - 34) % 7 === 6) k = Math.max(0, k - 1);
            S.put(b, x, y, WL[k]);
          }
        }
        box(b, hubX - 4, ay - 13, 9, 13, WD[0]); box(b, hubX - 3, ay - 12, 7, 12, WD[2]); S.put(b, hubX + 2, ay - 6, C('#ffd46a'));
        box(b, hubX - 2, 49, 5, 6, WD[0]); box(b, hubX - 1, 50, 3, 4, C('#9fd0ee'));
        S.dome(b, hubX, 34, 10.5, 7, ['#5a1e16', '#7a2e22', '#9a3e2c', '#b85438', '#d06c48'].map(C), {});
        for (const a of [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4]) {
          const dx = Math.cos(a), dy = Math.sin(a);
          for (let r = 3; r <= 25; r += 0.5) for (let w = -3; w <= 3; w += 0.5) {
            const x = hubX + dx * r - dy * w, y = hubY + dy * r + dx * w;
            const frame = Math.abs(w) >= 2.75 || Math.abs(w) < 0.5 || (r % 5) < 0.6;
            S.put(b, x, y, frame ? WD[1] : C(w < 0 ? '#ece6d6' : '#cfc8b6'));
          }
        }
        S.dome(b, hubX, hubY, 2.6, 2.6, [WD[0], WD[1], WD[2], WD[3], WD[4]], {});
        break;
      }
      case 'stall': {
        const Wd = 2 * T;
        b = mk(Wd + 6, 44); ax = 3; ay = 40;
        const v = (variant | 0) % 4;
        const AW = [['#b83a3a', '#f0ece0'], ['#2e5a8a', '#f0ece0'], ['#3a7a3a', '#e8d470'], ['#7a3a8a', '#f0ece0']][v].map(C);
        const GO = [['#e8503a', '#ffb13b', '#7ec850'], ['#5fd4c4', '#c08bff', '#ffcc4d'], ['#e8c84a', '#d8783a', '#8a5a30'], ['#f0a0c0', '#9fd0ee', '#ffe07a']][v].map(C);
        box(b, ax, ay - 13, Wd, 13, WD[2]); box(b, ax, ay - 13, Wd, 2, WD[4]); box(b, ax, ay - 1, Wd, 1, WD[0]);
        for (let x = ax + 3; x < ax + Wd; x += 6) for (let y = ay - 11; y < ay - 1; y++) S.put(b, x, y, WD[1]);
        for (let i = 0; i < 7; i++) { const g = GO[i % 3]; S.dome(b, ax + 3.5 + i * 4, ay - 14.5, 1.9, 1.6, [shadeCol(g, 0.55), shadeCol(g, 0.75), g, g, C('#ffffff')], {}); }
        for (const x of [ax + 1, ax + Wd - 3]) for (let y = ay - 34; y < ay - 13; y++) { S.put(b, x, y, WD[3]); S.put(b, x + 1, y, WD[1]); }
        for (let y = ay - 38; y <= ay - 31; y++) for (let x = ax - 3; x < ax + Wd + 3; x++) {
          const stripe = Math.floor((x - ax + 3) / 4) & 1;
          if (y === ay - 31 && ((x - ax + 3) & 3) === 3) continue;
          S.put(b, x, y, shadeCol(AW[stripe], y < ay - 36 ? 1 : y === ay - 31 ? 0.72 : 0.86));
        }
        break;
      }
      case 'altar': {
        const Wd = 2 * T;
        b = mk(Wd + 4, 36); ax = 2; ay = 32;
        const MB = STONE_OF(biome).map(C);
        const CR = ['#123a4a', '#1f6f86', '#2fa3c0', '#6fd8ee', '#c8f6ff', '#ffffff'].map(C);
        box(b, ax + 2, ay - 12, Wd - 4, 12, MB[2]); box(b, ax + 2, ay - 2, Wd - 4, 2, MB[1]); box(b, ax + Wd - 3, ay - 12, 1, 12, MB[1]);
        box(b, ax, ay - 16, Wd, 4, MB[3]); box(b, ax, ay - 16, Wd, 1, MB[4]); box(b, ax, ay - 13, Wd, 1, MB[1]);
        for (let x = ax + 7; x < ax + Wd - 6; x += 6) for (let y = ay - 10; y < ay - 3; y++) S.put(b, x, y, MB[1]);
        const gx = ax + Wd / 2;
        for (let y = 0; y < 13; y++) {
          const half = y < 5 ? y * 0.75 : (12 - y) * 0.35 + 1.2;
          for (let x = Math.floor(gx - half); x <= Math.ceil(gx + half - 1); x++) S.put(b, x, ay - 29 + y, CR[clamp(Math.round(4.2 - (x + 0.5 - gx) * 0.7 - y * 0.12), 1, 5)]);
        }
        break;
      }
      case 'machine': {
        const Wd = 2 * T;
        b = mk(Wd + 6, 52); ax = 3; ay = 48;
        const MT = METALS.map(C);
        const OR = ['#8a3c10', '#d8641a', '#f6923a'].map(C);
        for (let y = ay - 25; y < ay; y++) for (let x = ax; x < ax + Wd; x++) {
          let c = MT[clamp(Math.round(3.6 - ((x - ax) / Wd) * 2), 1, 5)];
          if (y === ay - 25) c = MT[5];
          if (x === ax || x === ax + Wd - 1) c = MT[1];
          if (y >= ay - 4) c = (((x + y) >> 2) & 1) ? OR[1] : MT[0];
          S.put(b, x, y, c);
        }
        for (const x of [ax + 2, ax + Wd - 3]) for (let y = ay - 22; y < ay - 5; y += 4) S.put(b, x, y, MT[5]);
        const gx = ax + 11, gy = ay - 14;
        for (let y = gy - 8; y <= gy + 8; y++) for (let x = gx - 8; x <= gx + 8; x++) {
          const dx = x + 0.5 - gx, dy = y + 0.5 - gy, r = Math.sqrt(dx * dx + dy * dy);
          if (r > (Math.cos(Math.atan2(dy, dx) * 8) > 0.2 ? 7.6 : 6.2)) continue;
          S.put(b, x, y, r < 1.8 ? MT[0] : r < 3 ? MT[5] : MT[clamp(Math.round(3.6 - dx * 0.16 - dy * 0.2), 2, 5)]);
        }
        const lx = ax + Wd - 11, ly = ay - 17;
        box(b, lx, ly, 7, 6, OR[1]); box(b, lx, ly, 7, 1, OR[2]); box(b, lx + 3, ly + 2, 1, 2, MT[0]);
        for (const [x, y] of [[lx + 1, ly - 1], [lx + 1, ly - 2], [lx + 2, ly - 3], [lx + 3, ly - 3], [lx + 4, ly - 3], [lx + 5, ly - 2], [lx + 5, ly - 1]]) S.put(b, x, y, OR[0]);
        box(b, ax + Wd - 9, ay - 38, 5, 13, MT[2]); box(b, ax + Wd - 10, ay - 39, 7, 2, MT[4]); box(b, ax + Wd - 9, ay - 38, 1, 13, MT[4]);
        for (const [x, y, r] of [[ax + Wd - 6, ay - 42, 3], [ax + Wd - 3, ay - 46, 2.2]]) S.dome(b, x, y, r, r * 0.85, ['#5a5a5a', '#7a7a7a', '#9a9a9a', '#bababa', '#dadada'].map(C), {});
        S.put(b, ax + 4, ay - 26, C('#ff4a3a')); S.put(b, ax + 5, ay - 26, C('#ffb0a0'));
        break;
      }
      case 'campfire': {
        b = mk(20, 28); ax = 2; ay = 20;
        const ST = ['#3a3834', '#55524c', '#76726a', '#9a958a'].map(C);
        for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; S.dome(b, 10 + Math.cos(a) * 6.5, 15.5 + Math.sin(a) * 2.6, 1.8, 1.4, ST, {}); }
        for (let i = -4; i <= 4; i++) { S.put(b, 10 + i, 16 - Math.round(i * 0.4), WD[1]); S.put(b, 10 + i, 15 + Math.round(i * 0.4), WD[3]); }
        flame(b, 10, 15, 12, 3.8, seed);
        break;
      }
      case 'logs': {
        const Wd = 2 * T;
        b = mk(Wd + 4, 26); ax = 2; ay = 22;
        const BK = ['#2a1a0e', '#4a3018', '#6a4624', '#8a5e32', '#a87a44'].map(C);   // casca
        const RG = ['#8d6235', '#b88a52', '#d8b27a', '#ecd0a0'].map(C);             // anéis do corte
        const log = (x0, x1, cy, r) => {
          for (let x = x0; x <= x1; x++) for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
            const ny = (y + 0.5 - cy) / r;
            if (Math.abs(ny) > 1) continue;
            let k = clamp(Math.round(2.6 - ny * 1.8), 0, 4);
            if (hash2(x >> 2, y, seed) < 0.22) k = Math.max(0, k - 1);          // veios da casca
            S.put(b, x, y, BK[k]);
          }
          for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(x0 - r * 0.7); x <= x0 + r * 0.7; x++) {
            const nx = (x + 0.5 - x0) / (r * 0.7), ny = (y + 0.5 - cy) / r, d = Math.sqrt(nx * nx + ny * ny);
            if (d > 1) continue;
            S.put(b, x, y, d > 0.82 ? BK[1] : RG[[3, 2, 3, 1, 2, 0][Math.floor(d * 6)]]);
          }
        };
        log(ax + 5, ax + Wd - 1, ay - 9, 3.6);
        log(ax + 2, ax + Wd - 4, ay - 4, 3.8);
        log(ax + 8, ax + Wd - 6, ay - 12, 3.2);
        break;
      }
      case 'cart': {
        const Wd = 2 * T;
        b = mk(Wd + 6, 30); ax = 2; ay = 26;
        for (let y = ay - 18; y < ay - 6; y++) for (let x = ax + 1; x < ax + Wd - 1; x++) S.put(b, x, y, (y - (ay - 18)) % 4 === 3 ? WD[1] : WD[x > ax + Wd - 5 ? 2 : 3]);
        box(b, ax + 1, ay - 19, Wd - 2, 1, WD[5]);
        if ((variant | 0) % 2) for (let i = 0; i < 6; i++) S.dome(b, ax + 5 + i * 4, ay - 19.5, 2.3, 1.8, STONE_OF('mountain').map(C), {});
        else for (let x = ax + 3; x < ax + Wd - 3; x++) for (let y = ay - 24; y < ay - 18; y++) if (hash2(x, y, seed) < 0.85 - (ay - 18 - y) * 0.13) S.put(b, x, y, C(hash2(x, y, seed + 1) < 0.5 ? '#e8c84a' : '#c8a030'));
        for (const wx of [ax + 7, ax + Wd - 8]) {
          for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
            const r = Math.sqrt(x * x + y * y);
            if (r > 5.2) continue;
            S.put(b, wx + x, ay - 5 + y, r > 4.1 ? WD[0] : (x === 0 || y === 0 || Math.abs(x) === Math.abs(y)) ? WD[1] : WD[3]);
          }
          S.put(b, wx, ay - 5, C('#8a9098'));
        }
        for (let x = ax + Wd - 1; x < ax + Wd + 4; x++) { S.put(b, x, ay - 9, WD[2]); S.put(b, x, ay - 8, WD[0]); }
        break;
      }
      case 'boat': {
        const Wd = 2 * T;
        b = mk(Wd + 8, 20); ax = 4; ay = 16;
        const cx = ax + Wd / 2, cy = ay - 7, hx = Wd / 2 + 2;
        for (let y = cy - 7; y <= cy + 7; y++) for (let x = cx - hx - 1; x <= cx + hx + 1; x++) {
          const nx = (x + 0.5 - cx) / hx, ny = (y + 0.5 - cy) / 6;
          if (Math.pow(Math.abs(nx), 1.7) + ny * ny > 1) continue;
          const inner = Math.pow(Math.abs(nx), 1.7) / 0.72 + (ny * ny) / 0.42 < 1;
          S.put(b, x, y, inner ? WD[ny < 0 ? 1 : 2] : WD[clamp(Math.round(4.2 - ny * 1.6), 2, 5)]);
        }
        box(b, cx - 1, cy - 3, 3, 7, WD[4]); box(b, cx - 1, cy - 3, 1, 7, WD[5]);
        for (let i = 0; i < 13; i++) S.put(b, cx + 2 + i, cy + 4 + (i >> 2), WD[3]);
        for (const [x, y] of [[ax - 3, cy + 2], [ax - 2, cy + 3], [ax + Wd + 2, cy + 3], [ax + Wd + 3, cy + 2]]) S.put(b, x, y, FIXED.water[6]);
        break;
      }
      case 'torch': {
        b = mk(12, 32); ax = -2; ay = 28;
        const M = METALS.map(C);
        for (let y = 12; y <= 28; y++) { S.put(b, 5, y, WD[3]); S.put(b, 6, y, WD[1]); }
        box(b, 3, 10, 6, 3, M[2]); box(b, 3, 10, 6, 1, M[4]); box(b, 4, 13, 4, 1, M[0]);
        flame(b, 6, 10, 9, 2.7, seed);
        break;
      }
      case 'crops': {
        b = mk(16, 18); ax = 0; ay = 16;
        const SO = ['#2e1f12', '#3e2a18', '#4e3620', '#5e442a'].map(C);
        for (let y = 2; y < 16; y++) for (let x = 0; x < 16; x++) S.put(b, x, y, (y === 2 || y === 8 || y === 15) ? SO[0] : SO[clamp(1 + Math.floor(hash2(x, y, seed) * 2.4), 0, 3)]);
        const kind = (variant | 0) % 4;
        for (const row of [5, 12]) for (let i = 0; i < 3; i++) {
          const px = 3 + i * 5, py = row + (i & 1);
          if (kind === 0) S.dome(b, px, py, 2.6, 2.2, ['#1f4d16', '#306a18', '#4f8a1c', '#7ab030', '#a8d050'].map(C), {});
          else if (kind === 1) { S.dome(b, px, py + 1, 1.5, 1.2, ['#8a3a10', '#b85a1c', '#e08a2a', '#f6b94c', '#ffd070'].map(C), {}); for (let k = -1; k <= 1; k++) S.put(b, px + k, py - 1 - (k === 0 ? 1 : 0), C('#4f8a1c')); }
          else if (kind === 2) S.dome(b, px, py, 2.4, 1.9, ['#6a2a08', '#a8480c', '#d86c18', '#f09030', '#ffc060'].map(C), {});
          else for (let k = 0; k < 6; k++) S.put(b, px + (k % 3) - 1, py - (k >> 1), C(k & 1 ? '#e8c84a' : '#c8a030'));
        }
        break;
      }
      case 'scarecrow': {
        b = mk(22, 34); ax = 3; ay = 30;
        for (let y = 8; y <= 30; y++) { S.put(b, 10, y, WD[3]); S.put(b, 11, y, WD[1]); }
        for (let x = 2; x <= 19; x++) { S.put(b, x, 14, WD[3]); S.put(b, x, 15, WD[1]); }
        const PL = ['#8a2a2a', '#b83a3a'].map(C);
        for (let y = 13; y <= 22; y++) for (let x = 6; x <= 15; x++) S.put(b, x, y, PL[((x >> 1) + (y >> 1)) & 1]);
        for (let y = 13; y <= 16; y++) for (const x of [3, 4, 5, 16, 17, 18]) S.put(b, x, y, PL[(x + y) & 1]);
        for (const x of [1, 2, 19, 20]) { S.put(b, x, 15, C('#e8c84a')); S.put(b, x, 16, C('#c8a030')); }
        S.dome(b, 10.5, 9, 4, 3.8, ['#8a7040', '#a88c58', '#c8aa70', '#dcc090', '#ecd8b0'].map(C), {});
        S.put(b, 9, 9, C('#2a1a10')); S.put(b, 12, 9, C('#2a1a10')); for (let x = 9; x <= 12; x++) S.put(b, x, 11, C('#5a3a20'));
        for (let x = 4; x <= 17; x++) S.put(b, x, 6, C(x & 1 ? '#e8c84a' : '#d0ac40'));
        box(b, 7, 2, 8, 4, C('#e0bc48')); box(b, 7, 2, 8, 1, C('#f0d060')); box(b, 7, 5, 8, 1, C('#8a2a2a'));
        break;
      }
      case 'mailbox': {
        b = mk(12, 26); ax = -2; ay = 24;
        for (let y = 12; y <= 24; y++) { S.put(b, 5, y, WD[3]); S.put(b, 6, y, WD[1]); }
        const BL = ['#1e3a6a', '#2e5a9a', '#4a7ac8', '#7aa0e0'].map(C);
        for (let y = 4; y < 12; y++) for (let x = 1; x < 11; x++) S.put(b, x, y, y === 4 ? BL[3] : BL[clamp(2 - (x > 8 ? 1 : 0) - (y > 10 ? 1 : 0), 0, 3)]);
        box(b, 1, 7, 10, 1, C('#f0ece0'));
        box(b, 10, 1, 1, 6, C('#8a2a2a')); box(b, 10, 1, 2, 2, C('#e85a4a'));
        break;
      }
      case 'banner': case 'ferrolhoBanner': {
        b = mk(16, 38); ax = 1; ay = 34;
        const fer = type === 'ferrolhoBanner';
        const base = (fer ? ['#2e343a', '#454d55'] : [['#8a2a2a', '#c83c3c'], ['#2a4a8a', '#3c64c8'], ['#2e6a2e', '#4a9a46'], ['#6a3a7a', '#9a5ab0']][(variant | 0) % 4]).map(C);
        const trim = (fer ? ['#d8641a', '#f6923a'] : ['#c8a030', '#f0d060']).map(C);
        const pole = fer ? METALS.map(C) : WD;
        for (let y = 2; y <= 34; y++) { S.put(b, 2, y, pole[3]); S.put(b, 3, y, pole[1]); }
        S.put(b, 2, 1, trim[1]); S.put(b, 3, 1, trim[0]);
        for (let y = 4; y < 23; y++) for (let x = 4; x < 14; x++) {
          if (y > 18 && Math.abs(x + 0.5 - 9) < (y - 18) * 1.3) continue;
          S.put(b, x, y, y < 6 ? trim[0] : base[x < 6 ? 0 : 1]);
        }
        if (fer) {
          box(b, 7, 11, 5, 4, trim[0]); box(b, 7, 11, 5, 1, trim[1]); S.put(b, 9, 12, base[0]);
          for (const [x, y] of [[8, 10], [8, 9], [9, 8], [10, 9], [10, 10]]) S.put(b, x, y, trim[1]);
        } else for (let j = -3; j <= 3; j++) for (let i = -3 + Math.abs(j); i <= 3 - Math.abs(j); i++) S.put(b, 9 + i, 11 + j, Math.abs(i) + Math.abs(j) === 3 - 0 ? trim[0] : trim[1]);   // losango
        break;
      }
      case 'cage': {
        b = mk(18, 26); ax = 1; ay = 22;
        const MT = METALS.map(C);
        for (let y = 6; y < 20; y++) for (let x = 3; x < 15; x++) S.put(b, x, y, C('#161210'));
        S.put(b, 7, 13, C('#ffe07a')); S.put(b, 11, 13, C('#ffe07a'));
        for (let x = 3; x <= 14; x += 3) for (let y = 6; y < 20; y++) { S.put(b, x, y, MT[4]); S.put(b, x + 1, y, MT[2]); }
        box(b, 2, 4, 14, 2, MT[3]); box(b, 2, 4, 14, 1, MT[5]); box(b, 2, 12, 14, 1, MT[3]);
        box(b, 2, 20, 14, 3, MT[2]); box(b, 2, 20, 14, 1, MT[4]);
        break;
      }
      case 'lilypad': {
        b = mk(16, 14); ax = 0; ay = 14;
        const LP = ['#1a4a22', '#276a30', '#3a8a40', '#5aa85a', '#86c878'].map(C);
        const pad = (pcx, pcy, r, notch) => {
          for (let y = Math.floor(pcy - r * 0.6); y <= pcy + r * 0.6; y++) for (let x = Math.floor(pcx - r); x <= pcx + r; x++) {
            const nx = (x + 0.5 - pcx) / r, ny = (y + 0.5 - pcy) / (r * 0.6);
            if (nx * nx + ny * ny > 1 || Math.abs(Math.atan2(ny, nx) - notch) < 0.35) continue;
            S.put(b, x, y, LP[clamp(Math.round(2.6 - nx * 0.8 - ny * 1.2), 0, 4)]);
          }
        };
        pad(5, 8, 4.6, 0.6); pad(11, 5, 3.6, 2.4);
        if ((variant | 0) % 2 === 0) { S.dome(b, 11, 4, 1.7, 1.3, ['#a83a6a', '#d0508a', '#f080b0', '#ffb0d0', '#fff0f6'].map(C), {}); S.put(b, 11, 4, C('#ffe07a')); }
        break;
      }
      case 'bones': {
        b = mk(16, 10); ax = 0; ay = 10;
        const BN = ['#8a8270', '#b8b09a', '#dcd4c0', '#f4eee0'].map(C);
        S.dome(b, 5, 4, 3, 2.6, [BN[0], BN[1], BN[2], BN[3], BN[3]], {});
        S.put(b, 4, 4, C('#2a241c')); S.put(b, 6, 4, C('#2a241c')); S.put(b, 5, 6, BN[0]);
        for (let i = 0; i < 7; i++) { S.put(b, 9 + i, 5 + (i >> 1), BN[2]); S.put(b, 9 + i, 8 - (i >> 1), BN[1]); }
        break;
      }
      // ---------- móveis dos estabelecimentos (interiores) ----------
      case 'counter': {
        const Wd = 3 * T;
        b = mk(Wd + 2, 30); ax = 1; ay = 28;
        box(b, ax, ay - 12, Wd, 12, WD[2]); box(b, ax, ay - 1, Wd, 1, WD[0]);
        for (let x = ax + 3; x < ax + Wd - 4; x += 9) { box(b, x, ay - 10, 7, 7, WD[3]); box(b, x, ay - 10, 7, 1, WD[1]); box(b, x + 6, ay - 10, 1, 7, WD[1]); }
        box(b, ax - 1, ay - 17, Wd + 2, 5, WD[4]); box(b, ax - 1, ay - 17, Wd + 2, 1, WD[5]); box(b, ax - 1, ay - 13, Wd + 2, 1, WD[1]);
        // sineta, livro de contas e um frasco no tampo
        S.dome(b, ax + 7, ay - 18, 2.4, 2.2, GOLD.slice(1).map(C), {});
        box(b, ax + 18, ay - 20, 9, 3, C('#7a2e2e')); box(b, ax + 18, ay - 20, 9, 1, C('#b84a4a')); box(b, ax + 19, ay - 18, 7, 1, C('#f0e6d0'));
        box(b, ax + Wd - 9, ay - 23, 4, 6, C('#5fd4c4')); box(b, ax + Wd - 8, ay - 25, 2, 2, C('#c9f0ff')); box(b, ax + Wd - 9, ay - 23, 1, 6, C('#9ff5e8'));
        break;
      }
      case 'shelf': {
        const Wd = 2 * T;
        b = mk(Wd + 2, 40); ax = 1; ay = 38;
        box(b, ax, ay - 34, Wd, 34, WD[1]); box(b, ax + 2, ay - 32, Wd - 4, 31, WD[0]);
        const ITEMS = [['#b84a4a', '#3a7ab8', '#e0a830', '#5a9a4a'], ['#5fd4c4', '#c08bff', '#ff9f43', '#6dff8b'], ['#8a6a3a', '#b8b09a', '#7a2e2e', '#2e5a8a'], ['#e8503a', '#ffcc4d', '#9fd0ee', '#b58cff']][(variant | 0) % 4].map(C);
        for (let k = 0; k < 3; k++) {
          const y0 = ay - 30 + k * 10;
          box(b, ax + 1, y0 + 8, Wd - 2, 2, WD[3]); box(b, ax + 1, y0 + 8, Wd - 2, 1, WD[4]);
          let x = ax + 3;
          while (x < ax + Wd - 4) {
            const w = 2 + (hash2(x, k, seed) * 3 | 0), h = 5 + (hash2(k, x, seed + 1) * 3 | 0);
            const c = ITEMS[(hash2(x, k, seed + 2) * 4) | 0];
            if (k === 1 && hash2(x, 9, seed) < 0.5) { S.dome(b, x + 1.5, y0 + 6, 1.8, 2.2, [shadeCol(c, 0.5), shadeCol(c, 0.75), c, c, C('#ffffff')], {}); x += 4; continue; }
            box(b, x, y0 + 8 - h, w, h, c); box(b, x, y0 + 8 - h, 1, h, shadeCol(c, 1.25));
            x += w + (hash2(x, k, seed + 3) < 0.3 ? 2 : 0);
          }
        }
        box(b, ax, ay - 35, Wd, 2, WD[3]); box(b, ax, ay - 35, Wd, 1, WD[5]);
        break;
      }
      case 'bed': {
        b = mk(T + 2, 2 * T + 8); ax = 1; ay = 2 * T + 6;
        const MT = METALS.map(C), SH = ['#9fb8c8', '#c8dce8', '#e6f0f6', '#ffffff'].map(C), BL = ['#2e5a8a', '#3f74aa', '#5a92c8'].map(C);
        box(b, ax, ay - 28, T, 26, MT[3]); box(b, ax, ay - 3, 2, 3, MT[1]); box(b, ax + T - 2, ay - 3, 2, 3, MT[1]);
        box(b, ax + 1, ay - 27, T - 2, 24, SH[2]);
        box(b, ax + 2, ay - 26, T - 4, 6, SH[3]); box(b, ax + 2, ay - 21, T - 4, 1, SH[0]);
        for (let y = ay - 18; y < ay - 4; y++) for (let x = ax + 1; x < ax + T - 1; x++) S.put(b, x, y, BL[y === ay - 18 ? 2 : (x + y) % 5 === 0 ? 0 : 1]);
        box(b, ax - 1, ay - 32, T + 2, 5, MT[2]); box(b, ax - 1, ay - 32, T + 2, 1, MT[5]);
        break;
      }
      case 'labTable': {
        const Wd = 2 * T;
        b = mk(Wd + 2, 34); ax = 1; ay = 32;
        const MT = METALS.map(C);
        box(b, ax + 1, ay - 10, 2, 10, MT[1]); box(b, ax + Wd - 3, ay - 10, 2, 10, MT[1]);
        box(b, ax, ay - 14, Wd, 4, C('#e8e8ee')); box(b, ax, ay - 14, Wd, 1, C('#ffffff')); box(b, ax, ay - 11, Wd, 1, MT[3]);
        // frascos, tubo de ensaio e um alambique com líquidos coloridos
        const LQ = ['#6dff8b', '#c08bff', '#ff6b35', '#4aa8ff'].map(C);
        S.dome(b, ax + 6, ay - 17, 3.4, 3.2, [shadeCol(LQ[0], 0.5), shadeCol(LQ[0], 0.75), LQ[0], LQ[0], C('#ffffff')], {});
        box(b, ax + 5, ay - 23, 3, 4, C('#c9f0ff'));
        box(b, ax + 13, ay - 22, 2, 8, LQ[1]); box(b, ax + 13, ay - 24, 2, 2, C('#e6f0f6'));
        box(b, ax + 17, ay - 21, 2, 7, LQ[2]); box(b, ax + 17, ay - 23, 2, 2, C('#e6f0f6'));
        S.dome(b, ax + 25, ay - 18, 4, 3.8, [shadeCol(LQ[3], 0.5), shadeCol(LQ[3], 0.75), LQ[3], LQ[3], C('#ffffff')], {});
        for (let i = 0; i < 6; i++) S.put(b, ax + 25 - i, ay - 22 - (i >> 1), C('#c8dce8'));
        break;
      }
      case 'plant': {
        b = mk(T, 28); ax = 0; ay = 26;
        const PT = ['#5a2e1a', '#8a4a2a', '#b86a3a', '#d8905a'].map(C);
        for (let y = ay - 8; y < ay; y++) { const half = 4 - (ay - 1 - y) * 0.2; for (let x = Math.floor(8 - half); x < Math.ceil(8 + half); x++) S.put(b, x, y, PT[clamp(Math.round(2.4 - (x - 8) * 0.35), 0, 3)]); }
        box(b, 3, ay - 9, 10, 2, PT[3]);
        crown(b, 8, ay - 15, 6, 6.5, seed, CAN);
        break;
      }
      case 'rug': {
        const Wd = 3 * T, Hd = 2 * T;
        b = mk(Wd, Hd); ax = 0; ay = Hd;
        const RG = [['#6a1e24', '#9a2e34', '#c8a040', '#f0d890'], ['#1e3a6a', '#2e5a9a', '#c8a040', '#f0d890'], ['#2e5a2e', '#3f7a3f', '#d8b050', '#f0e0a0'], ['#4a2a6a', '#6a3e9a', '#c8a040', '#f0d890']][(variant | 0) % 4].map(C);
        for (let y = 2; y < Hd - 2; y++) for (let x = 2; x < Wd - 2; x++) {
          const bx = Math.min(x - 2, Wd - 3 - x), by = Math.min(y - 2, Hd - 3 - y), e = Math.min(bx, by);
          let c = e < 2 ? RG[0] : e < 3 ? RG[2] : RG[1];
          if (e >= 4 && ((Math.abs(x - Wd / 2) + Math.abs(y - Hd / 2)) | 0) % 6 === 0) c = RG[2];
          if (e >= 4 && Math.abs(x - Wd / 2) + Math.abs(y - Hd / 2) < 4) c = RG[3];
          S.put(b, x, y, c);
        }
        for (let x = 3; x < Wd - 3; x += 2) { S.put(b, x, 1, RG[3]); S.put(b, x, Hd - 2, RG[3]); }
        break;
      }
      case 'weapons': {
        const Wd = 2 * T;
        b = mk(Wd + 2, 38); ax = 1; ay = 36;
        const MT = METALS.map(C);
        box(b, ax + 1, ay - 4, Wd - 2, 4, WD[1]); box(b, ax + 1, ay - 4, Wd - 2, 1, WD[3]);
        box(b, ax + 2, ay - 26, 2, 22, WD[2]); box(b, ax + Wd - 4, ay - 26, 2, 22, WD[2]); box(b, ax + 1, ay - 26, Wd - 2, 2, WD[3]);
        // espada, lança e escudo redondo
        box(b, ax + 8, ay - 30, 2, 20, MT[4]); box(b, ax + 8, ay - 30, 1, 20, MT[5]); box(b, ax + 6, ay - 11, 6, 2, GOLD.map(C)[2]); box(b, ax + 8, ay - 9, 2, 4, WD[1]);
        box(b, ax + 14, ay - 34, 1, 30, WD[3]); for (let i = 0; i < 4; i++) box(b, ax + 13 + (i === 0 || i === 3 ? 1 : 0), ay - 37 + i, i === 0 || i === 3 ? 1 : 3, 1, MT[5]);
        S.dome(b, ax + 23, ay - 15, 6, 6.4, [C('#5a1e1e'), C('#8a2e2e'), C('#b84a4a'), GOLD.map(C)[3], GOLD.map(C)[5]], {});
        break;
      }
      case 'fountain': {
        // chafariz da praça: bacia redonda de pedra clara com a água e os reflexos, coluna com uma taça, jatos caindo
        // na bacia e o sol dourado no alto (Vila Alvorada)
        b = mk(4 * T + 8, 64); ax = 4; ay = 62;
        const SN = pal(['#7c776c', '#9e988a', '#bdb7a8', '#d7d1c3', '#ebe6da', '#f8f5ee']);
        const WA = pal(['#1d4474', '#24568c', '#2e69a3', '#3c80b9', '#5d9fd0', '#9fd0ee', '#e2f6ff']);
        const GDc = GOLD.map(C);
        const cx = ax + 2 * T, cy = ay - 19, rx = 31, ry = 12;
        // parede da frente da bacia
        for (let x = cx - rx; x <= cx + rx; x++) {
          const u = (x + 0.5 - cx) / rx;
          if (Math.abs(u) > 1) continue;
          const yt = Math.round(cy + ry * Math.sqrt(1 - u * u));
          for (let y = yt; y < yt + 7; y++) {
            let k = clamp(Math.round(3.2 - u * 1.6 - (y - yt) * 0.15), 1, 5);
            if (y === yt + 6) k = 0;
            if (y === yt + 2) k = Math.max(0, k - 1);
            S.put(b, x, y, SN[k]);
          }
        }
        // borda e água com anéis de reflexo
        for (let y = cy - ry - 1; y <= cy + ry + 1; y++) for (let x = cx - rx - 1; x <= cx + rx + 1; x++) {
          const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
          if (u * u + v * v > 1) continue;
          const ui = (x + 0.5 - cx) / (rx - 4), vi = (y + 0.5 - cy) / (ry - 3), di = Math.sqrt(ui * ui + vi * vi);
          if (di > 1) { S.put(b, x, y, SN[v < 0 ? 5 : u > 0.5 ? 3 : 4]); continue; }
          let k = clamp(Math.round(2.4 + vi * 1.2 - ui * 0.4), 1, 4);
          if (Math.abs(di - 0.62) < 0.05 || Math.abs(di - 0.86) < 0.04) k = 5;
          if (vi < -0.62) k = Math.max(0, k - 1);
          S.put(b, x, y, WA[k]);
        }
        // coluna e taça de cima
        const top = cy - 24;
        for (let y = top; y <= cy; y++) for (let x = cx - 3; x <= cx + 3; x++) S.put(b, x, y, SN[x < cx - 1 ? 5 : x > cx + 1 ? 2 : 4]);
        box(b, cx - 5, cy - 2, 11, 3, SN[3]); box(b, cx - 5, cy - 2, 11, 1, SN[5]);
        for (let y = top - 5; y <= top + 5; y++) for (let x = cx - 12; x <= cx + 12; x++) {
          const u = (x + 0.5 - cx) / 12, v = (y + 0.5 - top) / 4.4;
          if (u * u + v * v > 1) continue;
          S.put(b, x, y, v > 0.25 ? SN[clamp(Math.round(3 - u * 1.4), 1, 5)] : u * u + v * v < 0.5 ? WA[v < -0.2 ? 5 : 4] : SN[5]);
        }
        // jatos caindo da taça na bacia, com respingos
        for (const side of [-1, 1]) for (let i = 0; i <= 20; i++) {
          const t = i / 20, x = Math.round(cx - 0.5 + side * (10 + 12 * t)), y = Math.round(top + 1 - 6 * t + 29 * t * t);
          S.put(b, x, y, WA[6]); S.put(b, x, y + 1, WA[5]);
        }
        for (const [x, y] of [[cx - 23, cy - 1], [cx + 22, cy - 1], [cx - 21, cy], [cx + 20, cy], [cx - 24, cy + 1], [cx + 23, cy + 1]]) S.put(b, x, y, WA[6]);
        // o sol dourado no alto
        const sy = top - 10;
        box(b, cx - 1, sy + 3, 2, 3, SN[2]);
        for (let a = 0; a < 8; a++) {
          const ang = a * Math.PI / 4;
          S.put(b, Math.round(cx - 0.5 + Math.cos(ang) * 5.6), Math.round(sy + Math.sin(ang) * 5.2), GDc[4]);
        }
        S.dome(b, cx - 0.5, sy, 3.4, 3.2, [GDc[1], GDc[2], GDc[3], GDc[4], GDc[5]], {});
        break;
      }
      case 'planter': {
        // canteiro elevado da praça: borda de pedra, grama com flores e uma árvore (0: copa redonda e flores rosa;
        // 1: cipreste podado e flores amarelas)
        b = mk(3 * T + 4, 58); ax = 2; ay = 54;
        const v = (variant | 0) % 2, Wd = 3 * T, cx = ax + Wd / 2;
        const SN = pal(['#6a655b', '#8e887b', '#b0aa9b', '#cdc7b8', '#e4dfd2']);
        const GR = pal(['#2a5a22', '#3a7a2e', '#4e9a3a', '#6ab84c']);
        const FL = v ? pal(['#ffcc4d', '#ff9f43', '#fff4b0']) : pal(['#ff8fb8', '#ffffff', '#ff5a8a']);
        box(b, ax, ay - 30, Wd, 24, SN[3]);                                  // borda de cima e dos lados
        box(b, ax, ay - 30, Wd, 1, SN[4]); box(b, ax + Wd - 1, ay - 30, 1, 24, SN[1]);
        for (let y = ay - 28; y < ay - 8; y++) for (let x = ax + 3; x < ax + Wd - 3; x++) {
          const h = hash2(x, y, seed);
          S.put(b, x, y, h < 0.06 ? C('#5a3a20') : GR[clamp(Math.round(2 + (S.vnoise(x, y, 3, seed) - 0.5) * 2.4 - (y < ay - 25 ? 1 : 0)), 0, 3)]);
          if (h > 0.93) { S.put(b, x, y, FL[(hash2(y, x, seed) * 3) | 0]); S.put(b, x, y + 1, GR[0]); }
        }
        box(b, ax, ay - 8, Wd, 2, SN[4]);                                     // borda da frente e a face de pedra
        for (let y = ay - 6; y < ay; y++) for (let x = ax; x < ax + Wd; x++) {
          const row = (y - ay + 6) >> 1, bx = (x - ax + (row & 1) * 4) >> 3;
          S.put(b, x, y, ((x - ax + (row & 1) * 4) & 7) === 0 || y === ay - 1 ? SN[0] : SN[clamp(2 + Math.round((hash2(bx, row, seed) - 0.5) * 1.4), 1, 3)]);
        }
        if (v === 0) {
          S.dome(b, cx + 1, ay - 15.5, 6, 1.6, [GR[0], GR[0], GR[1], GR[1], GR[1]], {});
          for (let y = ay - 30; y < ay - 15; y++) { S.put(b, cx - 1, y, C('#5a3a20')); S.put(b, cx, y, C('#6e4a2a')); }
          crown(b, cx, ay - 37, 11, 9.5, seed, CAN);
        } else {
          S.dome(b, cx + 1, ay - 16.5, 5, 1.5, [GR[0], GR[0], GR[1], GR[1], GR[1]], {});
          for (let y = ay - 52; y < ay - 17; y++) {
            const f = (y - (ay - 52)) / 35, half = 1 + Math.sin(f * Math.PI) * 6.5;
            for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half); x++) {
              const nx = (x + 0.5 - cx) / half;
              S.put(b, x, y, CAN[clamp(Math.round(5 - nx * 2.6 - f * 1.2 + (hash2(x, y >> 1, seed) - 0.5) * 1.6), 0, 9)]);
            }
          }
        }
        break;
      }
      case 'bench': {
        // banco da praça: assento e encosto de tábuas, pés e braços de ferro
        b = mk(2 * T + 4, 26); ax = 2; ay = 22;
        const IR = pal(['#1a1c20', '#2e3238', '#454b54']);
        for (const lx of [ax + 2, ax + 2 * T - 4]) {
          box(b, lx, ay - 16, 2, 16, IR[1]); S.put(b, lx, ay - 16, IR[2]);
          box(b, lx - 1, ay - 1, 4, 1, IR[0]);
          box(b, lx - 1, ay - 9, 4, 1, IR[2]);
        }
        for (const [y, h] of [[ay - 15, 2], [ay - 12, 2]]) { box(b, ax, y, 2 * T, h, WD[3]); box(b, ax, y, 2 * T, 1, WD[4]); }
        box(b, ax - 1, ay - 9, 2 * T + 2, 3, WD[3]); box(b, ax - 1, ay - 9, 2 * T + 2, 1, WD[5]); box(b, ax - 1, ay - 7, 2 * T + 2, 1, WD[1]);
        for (let x = ax + 5; x < ax + 2 * T - 3; x += 6) S.put(b, x, ay - 8, WD[2]);
        break;
      }
      case 'quarry': {
        // pedreira (minério da vila): rocha cinza com a frente cortada em degraus, veios de cobre nas faces,
        // blocos cortados no chão e a picareta cravada no degrau de cima
        const Wd = 3 * T;
        b = mk(Wd + 8, 62); ax = 4; ay = 58;
        const RK = pal(['#2c2b29', '#46443f', '#64615a', '#858177', '#a9a598', '#cfcbbf']);
        const CU = pal(['#5a2a12', '#94481e', '#c8692c', '#ec9a4e', '#ffd09a']);
        const PT = pal(['#2b6e55', '#48a383']);
        const MTq = METALS.map(C);
        S.groundShadow(b, ax + Wd / 2 + 2, ay - 2, Wd * 0.52, 4);
        // a massa de rocha natural (atrás e dos lados)
        S.stoneFacets(b, ax + 11, ay - 22, 11, 13, seed + 1, RK, false, 6.5);
        S.stoneFacets(b, ax + 25, ay - 34, 16, 15, seed + 2, RK, false, 7);
        S.stoneFacets(b, ax + 39, ay - 24, 11, 14, seed + 3, RK, false, 6.5);
        // degraus cortados: tampo claro (visto de cima) e face reta com marcas do cinzel e veios de cobre
        const steps = [[ax + 13, ax + 37, ay - 41, 4, 7], [ax + 9, ax + 41, ay - 30, 4, 7], [ax + 6, ax + 44, ay - 19, 4, 8]];
        steps.forEach(([x0, x1, yt, tread, rise], L) => {
          for (let y = yt; y < yt + tread + rise; y++) {
            const j0 = Math.round((hash2(y >> 1, L, seed + 4) - 0.5) * 3), j1 = Math.round((hash2(y >> 1, L, seed + 5) - 0.5) * 3);
            for (let x = x0 + j0; x <= x1 + j1; x++) {
              let c;
              if (y < yt + tread) {
                const h = hash2(x, y, seed + 6 + L);
                c = y === yt + tread - 1 ? RK[5] : h < 0.12 ? RK[3] : h > 0.93 ? RK[5] : RK[4];
              } else {
                const yy = y - yt - tread;
                const h = hash2(x >> 1, y, seed + 9 + L);
                c = yy === rise - 1 ? RK[1] : x <= x0 + j0 + 1 ? RK[1] : x >= x1 + j1 - 1 ? RK[2] : ((x - x0 + L * 2) % 6 === 0 && yy > 1 && yy < rise - 2) ? RK[2] : h < 0.15 ? RK[2] : RK[3];
                // um veio de cobre atravessando a face na diagonal (com um leve zigue-zague)
                const v = x - x0 - yy * 1.3 - L * 9 - 5 - (yy % 3 === 1 ? 1 : 0);
                if (v >= 0 && v < 2 && yy < rise - 1 && x > x0 + j0 + 1 && x < x1 + j1 - 1) c = CU[v < 1 ? 3 : 2];
              }
              S.put(b, x, y, c);
            }
          }
          // pepitas de cobre (com brilho) e pátina verde nas faces
          for (let i = 0; i < 3; i++) {
            const x = x0 + 14 + L * 3 + i * 7 + ((hash2(i, L, seed + 12) * 3) | 0), y = yt + tread + 2 + ((hash2(L, i, seed + 13) * (rise - 4)) | 0);
            if (i === 2) { S.put(b, x, y, PT[1]); S.put(b, x + 1, y, PT[0]); S.put(b, x, y + 1, PT[0]); continue; }
            S.put(b, x, y, CU[4]); S.put(b, x + 1, y, CU[2]); S.put(b, x, y + 1, CU[2]); S.put(b, x + 1, y + 1, CU[0]);
          }
        });
        // pedras naturais da frente dos lados (a borda do corte)
        S.stoneFacets(b, ax + 5, ay - 9, 6, 7, seed + 14, RK, false, 5);
        S.stoneFacets(b, ax + Wd - 3, ay - 11, 7, 9, seed + 15, RK, false, 5);
        S.darkBase(b, ax + 5, ay - 2, 5, seed + 16);
        S.darkBase(b, ax + Wd - 3, ay - 2, 6, seed + 17);
        // blocos cortados no chão (tampo, frente e lado) e pedaços de cobre
        const block = (x, y, w, h, d) => {
          box(b, x + 1, y - h - d, w, d, RK[5]);
          box(b, x, y - h, w, h, RK[3]); box(b, x, y - h, w, 1, RK[4]); box(b, x, y - 1, w, 1, RK[1]);
          for (let i = 0; i < d; i++) box(b, x + w + i - (i < d - 1 ? 0 : 0), y - h - i, 1, h, RK[i === d - 1 ? 1 : 2]);
        };
        block(ax + 13, ay - 1, 9, 5, 2);
        block(ax + 15, ay - 6, 6, 4, 2);
        block(ax + 27, ay - 1, 7, 4, 2);
        for (const [x, y] of [[ax + 37, ay - 3], [ax + 40, ay - 1], [ax + 24, ay - 1]]) S.dome(b, x, y - 1, 1.8, 1.4, [CU[0], CU[1], CU[2], CU[3], CU[4]], {});
        // picareta cravada no degrau de cima: a ponta da esquerda enterrada na pedra, cabo para cima e para a direita
        const px0 = ax + 20, py0 = ay - 34;
        for (let i = 0; i < 12; i++) { S.put(b, px0 + 4 + Math.round(i * 0.6), py0 - 4 - i, WD[i % 4 === 0 ? 3 : 4]); S.put(b, px0 + 5 + Math.round(i * 0.6), py0 - 4 - i, WD[1]); }
        for (let i = -4; i <= 6; i++) {
          const x = px0 + 4 + i, y = py0 - 5 + Math.round(i * 0.5) + Math.round(i * i * 0.06);
          S.put(b, x, y, MTq[i === 6 ? 5 : 4]); S.put(b, x, y + 1, MTq[1]);
        }
        box(b, px0 + 3, py0 - 6, 3, 3, MTq[2]); S.put(b, px0 + 3, py0 - 6, MTq[5]);
        break;
      }
      case 'cabinet': {
        // armário de remédios (Casa de Cura): branco, portas de vidro com frascos, gavetas e a cruz verde no alto
        const Wd = 2 * T;
        b = mk(Wd + 2, 40); ax = 1; ay = 38;
        const WH = pal(['#8e989e', '#c0c8cc', '#e0e6e8', '#f6f9fa']);
        box(b, ax, ay - 32, Wd, 32, WH[2]); box(b, ax, ay - 32, Wd, 1, WH[3]); box(b, ax + Wd - 1, ay - 32, 1, 32, WH[1]); box(b, ax, ay - 1, Wd, 1, WH[0]);
        const LQ = ['#e8465a', '#4aa8ff', '#5fd4a0', '#ffcc4d', '#c08bff', '#ff9f43'];
        [ax + 2, ax + Wd / 2 + 1].forEach((dx, d) => {
          box(b, dx, ay - 30, Wd / 2 - 3, 19, C('#cfe6ee'));
          for (let k = 0; k < 2; k++) {
            const y0 = ay - 30 + k * 10;
            box(b, dx, y0 + 9, Wd / 2 - 3, 1, WH[1]);
            for (let i = 0; i < 3; i++) {
              const col = C(LQ[(i + k * 3 + d * 2) % 6]), x = dx + 1 + i * 4;
              if ((i + k + d) % 3 === 0) { S.dome(b, x + 1, y0 + 6.5, 1.8, 2, [shadeCol(col, 0.55), shadeCol(col, 0.8), col, col, C('#ffffff')], {}); S.put(b, x + 1, y0 + 3, C('#e6f0f6')); }
              else { box(b, x, y0 + 4, 2, 5, col); S.put(b, x, y0 + 3, C('#ffffff')); S.put(b, x + 1, y0 + 4, shadeCol(col, 0.7)); }
            }
          }
          S.put(b, dx, ay - 30, C('#ffffff')); S.put(b, dx + 1, ay - 30, C('#ffffff')); S.put(b, dx, ay - 29, C('#ffffff'));
        });
        box(b, ax + Wd / 2 - 1, ay - 31, 1, 20, WH[1]);
        box(b, ax + 2, ay - 9, Wd - 4, 7, WH[1]); box(b, ax + 3, ay - 8, Wd / 2 - 4, 5, WH[3]); box(b, ax + Wd / 2 + 1, ay - 8, Wd / 2 - 4, 5, WH[3]);
        S.put(b, ax + Wd / 4, ay - 6, C('#7d8890')); S.put(b, ax + 3 * Wd / 4, ay - 6, C('#7d8890'));
        const gx = ax + Wd / 2;
        box(b, gx - 4, ay - 38, 8, 7, WH[3]); box(b, gx - 4, ay - 32, 8, 1, WH[1]);
        box(b, gx - 1, ay - 37, 2, 5, C('#2ea658')); box(b, gx - 3, ay - 35, 6, 2, C('#2ea658'));
        break;
      }
      case 'tank': {
        // tanque de cultivo (Laboratório): cilindro de vidro com líquido verde, bolhas e uma criaturinha dormindo
        b = mk(T + 2, 40); ax = 1; ay = 38;
        const MT = METALS.map(C), GN = pal(['#0e3a24', '#1d6a3a', '#2ea658', '#5cdc84', '#b6ffce']);
        box(b, ax + 1, ay - 6, 14, 6, MT[2]); box(b, ax + 1, ay - 6, 14, 1, MT[4]); box(b, ax + 1, ay - 1, 14, 1, MT[0]);
        S.put(b, ax + 4, ay - 3, C('#ff4a3a')); S.put(b, ax + 7, ay - 3, C('#6dff8b'));
        for (let y = ay - 30; y < ay - 6; y++) for (let x = ax + 2; x < ax + 14; x++) {
          const nx = (x + 0.5 - (ax + 8)) / 6;
          let c = GN[clamp(Math.round(2.6 - nx * 1.2 - (y < ay - 27 ? 1 : 0)), 1, 4)];
          if (y < ay - 28) c = C('#9cc8de');   // ar em cima do líquido
          if (x === ax + 2 || x === ax + 13) c = C('#5a8a9a');
          if (x === ax + 4 && y > ay - 28) c = GN[4];
          S.put(b, x, y, c);
        }
        S.dome(b, ax + 8, ay - 15, 3.4, 4.2, pal(['#0a2a18', '#123a22', '#1a4e2c', '#26663a', '#26663a']), {});
        S.dome(b, ax + 8, ay - 21, 2.6, 2.4, pal(['#0a2a18', '#123a22', '#1a4e2c', '#26663a', '#26663a']), {});
        S.put(b, ax + 9, ay - 21, C('#b6ffce'));
        for (const [bx, by] of [[ax + 5, ay - 12], [ax + 11, ay - 18], [ax + 6, ay - 24], [ax + 10, ay - 9]]) S.put(b, bx, by, GN[4]);
        box(b, ax + 1, ay - 33, 14, 3, MT[3]); box(b, ax + 1, ay - 33, 14, 1, MT[5]); box(b, ax + 1, ay - 31, 14, 1, MT[1]);
        for (const tx of [ax + 4, ax + 11]) box(b, tx, ay - 38, 2, 5, MT[tx < ax + 8 ? 4 : 2]);
        break;
      }
      case 'goods': {
        // prateleira de mercadorias (Empório): poções, sacos de grão, pães e queijos, com etiquetas de preço
        const Wd = 2 * T;
        b = mk(Wd + 2, 40); ax = 1; ay = 38;
        box(b, ax, ay - 34, Wd, 34, WD[2]); box(b, ax + 2, ay - 32, Wd - 4, 31, WD[0]);
        for (let k = 0; k < 3; k++) {
          const y0 = ay - 30 + k * 10;
          box(b, ax + 1, y0 + 8, Wd - 2, 2, WD[4]); box(b, ax + 1, y0 + 8, Wd - 2, 1, WD[5]);
          for (let i = 0; i < 4; i++) {
            const x = ax + 4 + i * 7;
            if (k === 0) { const col = C(['#e8465a', '#4aa8ff', '#6dff8b', '#c08bff'][i]); S.dome(b, x + 1, y0 + 5.5, 2.2, 2.4, [shadeCol(col, 0.5), shadeCol(col, 0.78), col, col, C('#ffffff')], {}); box(b, x + 1, y0 + 1, 1, 2, C('#c9a46a')); }
            else if (k === 1) S.dome(b, x + 1.5, y0 + 5, 3, 3, pal(i & 1 ? ['#4a2e14', '#7a5028', '#a87a44', '#d0a464', '#e8c48a'] : ['#6a5a3a', '#8e7c54', '#b4a074', '#d4c294', '#e8dab0']), {});
            else if (i & 1) S.dome(b, x + 1.5, y0 + 6, 3, 1.8, pal(['#7a4a14', '#b8782a', '#d89e46', '#f0c070', '#ffe0a0']), {});
            else S.dome(b, x + 1.5, y0 + 5.5, 2.6, 2.4, pal(['#8a6a10', '#c8a020', '#f0c840', '#ffe070', '#fff2b0']), {});
            S.put(b, x + 3, y0 + 9, C('#f2ead8'));   // etiqueta
          }
        }
        box(b, ax, ay - 35, Wd, 2, WD[3]); box(b, ax, ay - 35, Wd, 1, WD[5]);
        break;
      }
      // bancada das profissões (Oficina, na vila): mesa grossa com bigorna, martelo, picareta,
      // um peixe, minério, um frasco e um rolo de tecido (um pouco de cada profissão)
      case 'workbench': {
        const Wd = 3 * T;
        b = mk(Wd + 4, 40); ax = 2; ay = 36;
        const MT = METALS.map(C);
        // pernas e tampo
        for (const lx of [ax + 2, ax + Wd / 2 - 1, ax + Wd - 5]) { box(b, lx, ay - 11, 3, 11, WD[1]); box(b, lx, ay - 11, 1, 11, WD[3]); }
        box(b, ax + 2, ay - 4, Wd - 4, 2, WD[0]);
        box(b, ax, ay - 16, Wd, 5, WD[3]); box(b, ax, ay - 16, Wd, 1, WD[5]); box(b, ax, ay - 12, Wd, 1, WD[1]);
        for (let x = ax + 6; x < ax + Wd - 2; x += 11) box(b, x, ay - 15, 1, 3, WD[2]);
        // bigorna
        box(b, ax + 5, ay - 21, 12, 3, MT[3]); box(b, ax + 5, ay - 21, 12, 1, MT[5]); box(b, ax + 2, ay - 20, 4, 2, MT[4]);
        box(b, ax + 8, ay - 18, 6, 2, MT[2]);
        // martelo deitado
        box(b, ax + 19, ay - 18, 9, 1, WD[1]); box(b, ax + 18, ay - 20, 3, 4, MT[4]); box(b, ax + 18, ay - 20, 3, 1, MT[5]);
        // frasco e rolo de tecido
        S.dome(b, ax + 32, ay - 19, 2.8, 2.8, ['#3a1e5a', '#6a3e9a', '#c08bff', '#c08bff', '#ffffff'].map(C), {});
        box(b, ax + 31, ay - 24, 2, 3, C('#c9f0ff'));
        for (let y = ay - 20; y < ay - 16; y++) for (let x = ax + 37; x < ax + 44; x++) S.put(b, x, y, C(y === ay - 20 ? '#ffc8e4' : (x + y) % 3 ? '#ff9ed2' : '#d870a8'));
        // minério e peixe
        S.dome(b, ax + 25, ay - 17.5, 2.2, 1.6, ['#454d55', '#5d6770', '#9aa4ae', '#e8c060', '#fff2b0'].map(C), {});
        for (let i = 0; i < 7; i++) { S.put(b, ax + 38 + i, ay - 15, C(i === 0 ? '#2e5a8a' : '#7fb8e0')); S.put(b, ax + 38 + i, ay - 14, C('#4a86b8')); }
        S.put(b, ax + 37, ay - 16, C('#4a86b8')); S.put(b, ax + 37, ay - 13, C('#4a86b8'));
        // picareta encostada na ponta
        for (let i = 0; i < 16; i++) S.put(b, ax + Wd - 1 - (i >> 2), ay - 2 - i, WD[i % 5 === 0 ? 1 : 2]);
        for (let i = -4; i <= 4; i++) S.put(b, ax + Wd - 5 + i, ay - 19 + Math.round(i * i * 0.18), MT[i === 0 ? 5 : 4]);
        break;
      }
      default: {
        // objetos das arenas (pedras, arbustos, cristais...) servem também no mundo
        const map = { bush: 'bush', rock: 'rock', bigRock: 'bigRock', crystal: 'crystal', pillar: 'pillar', tombstone: 'tombstone', crate: 'crate', volcanic: 'volcanic', rod: 'rod', reeds: 'reeds', mushroom: 'mushroom' };
        const pr = S.prop(map[type] || 'rock', variant | 0, biome);
        const def = WORLD_OBJECTS[type];
        const fw = def ? def.foot[0] : 1;
        // centro da base do objeto = meio da(s) célula(s), um pouco abaixo do centro
        return { canvas: pr.canvas, w: pr.w, h: pr.h, ax: pr.ax - fw * T / 2, ay: pr.ay + (T - 12) };
      }
    }
    return { canvas: S.toCanvas(b), w: b.w, h: b.h, ax, ay };
  }
  function sprite(type, variant, biome) {
    const k = type + '|' + variant + '|' + biome;
    let s = spriteCache.get(k);
    if (!s) { s = paint(type, variant, biome); spriteCache.set(k, s); }
    return s;
  }
  // lista dos objetos do mapa já com sprite e chave de ordenação (y da base na tela)
  function objectsOf(map) {
    const W = map.width;
    const fenceAt = new Set(map.objects.filter((o) => o[0] === 'fence').map((o) => o[1] + ',' + o[2]));
    const variants = objectVariants(map);   // estilos das construções sem repetir no mapa (js/data/world.js)
    return map.objects.map((o, i) => {
      const [type, x, y] = o;
      const def = WORLD_OBJECTS[type] || { foot: [1, 1] };
      let variant = variants[i];
      if (type === 'fence') {
        const h = fenceAt.has((x - 1) + ',' + y) || fenceAt.has((x + 1) + ',' + y);
        const v = fenceAt.has(x + ',' + (y - 1)) || fenceAt.has(x + ',' + (y + 1));
        variant = h && v ? 'x' : v ? 'v' : 'h';
      }
      const sp = sprite(type, variant, map.biome);
      const low = def.block === false;
      const sort = low && def.foot[1] > 1 ? (y - def.foot[1] + 1) * T - 4 : (y + 1) * T - (low ? 12 : 3);
      return { i, type, x, y, sp, px: x * T - sp.ax, py: (y + 1) * T - sp.ay, sort, fw: def.foot[0], fh: def.foot[1], W };
    });
  }

  // mini-mapa (1 pixel por célula) para a interface
  function minimap(map) {
    const c = document.createElement('canvas');
    c.width = map.width; c.height = map.height;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(map.width, map.height);
    const px = new Uint32Array(img.data.buffer);
    const P = S.PAL[map.biome] || S.PAL.forest;
    const COL = { grass: C(P.grass[3]), tall: C(P.shade[4]), dirt: C(P.patch[1]), sand: FIXED.sand[3], paving: C('#9a968c'), mud: FIXED.mud[3], bridge: FIXED.wood[3], water: FIXED.water[3], lava: FIXED.lava[4], cliff: C(P.canopy[3]), void: FIXED.sky[2], floor: FIXED.wood[4], tile: TILE[4], checker: CHECK[3], calcada: LIME[4], sun: SUN_GOLD[2], wall: WALL[1] };
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) px[y * map.width + x] = COL[TERRAIN[map.ground[y][x]].art] || COL.grass;
    for (const o of map.objects) {
      const def = WORLD_OBJECTS[o[0]];
      if (!def || def.block === false) continue;
      for (let j = 0; j < def.foot[1]; j++) for (let i = 0; i < def.foot[0]; i++) {
        const x = o[1] + i, y = o[2] - j;
        if (x >= 0 && y >= 0 && x < map.width && y < map.height) px[y * map.width + x] = (BUILDINGS.has(o[0]) || o[0] === 'well' || o[0] === 'windmill') ? C('#b8543a') : C(P.canopy[2]);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  // ---------------- recursos das profissões ----------------
  // sprite do recurso no chão: Mineiro (rocha com veios/pedras na cor da raridade), Lenhador (toras e um galho
  // com folhas), Fazendeiro (touceira com espigas/flores). O Pescador é desenhado na hora (ondas na água).
  // { canvas, w, h } com a base no meio de baixo
  const nodeCache = new Map();
  function node(job, rar, biome, variant) {
    const k = job + '|' + rar + '|' + biome + '|' + (variant | 0);
    let sp = nodeCache.get(k);
    if (sp) return sp;
    const R = C((JOB_RARITY[rar] || JOB_RARITY.comum).color);
    const RL = shadeCol(R, 1.35), RD = shadeCol(R, 0.6);
    const seed = hashString(k);
    const rare = JOB_RARITY_IDS.indexOf(rar);
    let b;
    if (job === 'miner') {
      b = mk(18, 16);
      const ST = STONE_OF(biome).map(C);
      S.dome(b, 9, 12, 7.5, 5.5, [ST[0], ST[1], ST[2], ST[3], ST[4]], {});
      S.dome(b, 5, 13, 3.6, 2.6, [ST[0], ST[1], ST[2], ST[3], ST[4]], {});
      // veios e pedras na cor da raridade
      const n = 3 + rare;
      for (let i = 0; i < n; i++) {
        const x = 4 + Math.floor(hash2(i, 1, seed) * 10), y = 8 + Math.floor(hash2(i, 2, seed) * 5);
        S.put(b, x, y, R); S.put(b, x + 1, y, RL); S.put(b, x, y + 1, RD);
      }
      if (rare >= 2) {   // cristal saindo da rocha
        for (let i = 0; i < 6; i++) { S.put(b, 11, 3 + i, i < 2 ? RL : R); S.put(b, 12, 4 + i, RD); }
        for (let i = 0; i < 4; i++) { S.put(b, 8, 6 + i, i < 1 ? RL : R); S.put(b, 9, 7 + i, RD); }
      }
    } else if (job === 'lumberjack') {
      b = mk(20, 16);
      const BK = ['#2a1a0e', '#4a3018', '#6a4624', '#8a5e32', '#a87a44'].map(C);
      const RG = ['#8d6235', '#b88a52', '#d8b27a', '#ecd0a0'].map(C);
      const log = (x0, x1, cy, r) => {
        for (let x = x0; x <= x1; x++) for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
          const ny = (y + 0.5 - cy) / r;
          if (Math.abs(ny) <= 1) S.put(b, x, y, BK[clamp(Math.round(2.6 - ny * 1.8), 0, 4)]);
        }
        for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(x0 - r * 0.7); x <= x0 + r * 0.7; x++) {
          const nx = (x + 0.5 - x0) / (r * 0.7), ny = (y + 0.5 - cy) / r, d = Math.sqrt(nx * nx + ny * ny);
          if (d <= 1) S.put(b, x, y, d > 0.8 ? BK[1] : RG[[3, 2, 3, 1, 2, 0][Math.floor(d * 6)]]);
        }
      };
      log(4, 16, 12, 2.6);
      log(6, 14, 8.5, 2.3);
      // galho com folhas (as folhas brilham na cor da raridade nos raros)
      for (let i = 0; i < 7; i++) S.put(b, 13 + (i >> 1), 6 - i, BK[2]);
      const LF = rare >= 2 ? [RD, R, RL] : ['#2e6a2a', '#4a9a3a', '#7ac85a'].map(C);
      S.dome(b, 16, 1.5, 2.6, 1.8, [LF[0], LF[0], LF[1], LF[2], LF[2]], {});
      S.dome(b, 13, 3, 2, 1.5, [LF[0], LF[0], LF[1], LF[2], LF[2]], {});
      if (rare >= 1) { S.put(b, 9, 7, R); S.put(b, 10, 7, RL); }   // resina/cerne na ponta
    } else {
      // Fazendeiro: touceira de folhas com espigas e flores
      b = mk(18, 18);
      const LF = ['#2a5a22', '#3f7f30', '#5aa840', '#86d060'].map(C);
      S.dome(b, 9, 15, 7, 3, [LF[0], LF[1], LF[2], LF[3], LF[3]], {});
      const n = 5 + (variant | 0) % 3;
      for (let i = 0; i < n; i++) {
        const x = 3 + Math.round((i + 0.5) / n * 12), h = 6 + Math.floor(hash2(i, 3, seed) * 6);
        for (let y = 0; y < h; y++) S.put(b, x + (y > h - 3 && i % 2 ? 1 : 0), 14 - y, LF[y % 3 === 0 ? 1 : 2]);
        const tx = x + (i % 2 ? 1 : 0), ty = 14 - h;
        // espiga (comum) ou flor (raridade)
        if (rare === 0) { S.put(b, tx, ty, C('#f0d070')); S.put(b, tx, ty - 1, C('#e8c050')); S.put(b, tx + 1, ty, C('#c8a030')); }
        else { S.put(b, tx, ty, R); S.put(b, tx - 1, ty, RD); S.put(b, tx + 1, ty, RD); S.put(b, tx, ty - 1, RL); S.put(b, tx, ty + 1, RD); }
      }
    }
    sp = { canvas: S.toCanvas(b), w: b.w, h: b.h };
    nodeCache.set(k, sp);
    return sp;
  }

  return { ground, sprite, objectsOf, minimap, node, FIXED };
})();
