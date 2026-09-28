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
  };
  const PAVE = {
    ruins: ['#2a2733', '#3a3746', '#4b4758', '#5d596b', '#716d80', '#8a86a0'],
    sanctuary: ['#a39c8a', '#bdb6a2', '#d2cbb7', '#e3ddca', '#f1ecdc', '#fbf8ef'],
    volcano: ['#1e1817', '#2c2422', '#3b3130', '#4b3f3d', '#5c4f4c', '#6e605c'],
    default: ['#4e4a44', '#625d56', '#78726a', '#8e887e', '#a49e93', '#bab4a8'],
  };
  const STRAIGHT = new Set(['p', 'b', 'c', 'v']);   // bordas retas (construído / relevo)

  // ---------------- cor ----------------
  function shadeCol(c, k) {
    const r = c & 255, g = (c >>> 8) & 255, bl = (c >>> 16) & 255;
    return packRgba(Math.round(r * k), Math.round(g * k), Math.round(bl * k), 255);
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
  function mapKey(map) { return map.id + '|' + hashString(map.ground.join('') + '|' + JSON.stringify(map.objects)); }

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
    // 2) cor de cada pixel
    for (let py = 0; py < PH; py++) {
      for (let px = 0; px < PW; px++) {
        const k = py * PW + px;
        const t = TERRAIN_IDS[tp[k]];
        const art = TERRAIN[t].art;
        let c;
        switch (art) {
          case 'grass': case 'tall': {
            const g = (S.fbm(px, py, 15, sd + 3) - 0.5) * 1.0 + (S.vnoise(px, py, 3.1, sd + 4) - 0.5) * 0.8 + (hash2(px, py, sd + 5) - 0.5) * 0.22;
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
          case 'dirt': {
            const v = 0.55 + (S.vnoise(px, py, 2.6, sd + 7) - 0.5) * 0.55 + (hash2(px, py, sd + 8) - 0.5) * 0.2;
            c = hash2(px, py, sd + 9) < 0.018 ? PS[1] : PA[clamp(Math.floor(v * 6), 0, 5)];
            break;
          }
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
            const vert = at(cx, cy - 1) === 'w' || at(cx, cy + 1) === 'w';   // água em cima/embaixo: anda na horizontal
            const a = vert ? px : py, bb = vert ? py : px;
            const plank = a >> 2;
            if ((a & 3) === 3) c = FIXED.wood[0];
            else c = FIXED.wood[clamp(2 + Math.floor(hash2(plank, bb >> 3, sd + 18) * 3) + ((a & 3) === 0 ? 1 : 0), 0, 5)];
            // corrimão do lado da água
            const ly = vert ? py & 15 : px & 15;
            const wA = vert ? at(cx, cy - 1) === 'w' : at(cx - 1, cy) === 'w', wB = vert ? at(cx, cy + 1) === 'w' : at(cx + 1, cy) === 'w';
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
        } else if (art === 'dirt' || art === 'sand' || art === 'mud') {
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
        } else if ((art === 'grass' || art === 'tall') && TERRAIN[tAt(px, py + 1)].art === 'cliff' && false) {
          // (reservado)
        }
      }
    }
    // sombra projetada ao pé dos penhascos
    for (let py = 0; py < PH; py++) for (let px = 0; px < PW; px++) {
      const k = py * PW + px;
      if (TERRAIN[TERRAIN_IDS[tp[k]]].walk && (tAt(px, py - 1) === 'c' || tAt(px, py - 2) === 'c') && hash2(px, py, sd + 31) < 0.85) b.px[k] = shadeCol(b.px[k], 0.72);
    }
    // 4) tufos e flores (só na grama)
    const rng = makeRng(sd + 32);
    const TF = P.tuft.map(C);
    const FL = P.flowers.map(C);
    const nT = Math.floor(W * H * (map.biome === 'sanctuary' ? 0.25 : 1.1));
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
      const big = ['tree', 'pine', 'palm', 'deadTree'].includes(o[0]);
      if (o[0] === 'house' || o[0] === 'bigHouse' || o[0] === 'tent') shadowEllipse(b, cx + 6, cy + 1, fw * T / 2 + 4, 5, 0.7);
      else if (!['flowers', 'reeds', 'mushroom', 'fence'].includes(o[0])) shadowEllipse(b, cx + (big ? 2 : 1), cy, big ? 10 : fw * 6, big ? 4.5 : 3, big ? 0.66 : 0.74);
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
        const big = type === 'bigHouse';
        const fw = big ? 6 : 4, fh = big ? 3 : 2;
        const Wd = fw * T, wallH = big ? 30 : 22, roofH = big ? 30 : 24;
        const Hh = fh * T + wallH + roofH - fh * T + 8;
        b = mk(Wd + 2, Hh + 4);
        ax = 1; ay = Hh;
        const roofs = [['#7a2e22', '#9a3e2c', '#b85438', '#d06c48'], ['#24466e', '#2e5a8a', '#3a70a6', '#5a8ec2'], ['#2e5a2e', '#3a6e38', '#4a8446', '#66a05c'], ['#5a3a20', '#6e4a2a', '#8a5e36', '#a67444']];
        const R = roofs[(variant | 0) % roofs.length].map(C);
        const WL = (biome === 'ruins' || biome === 'sanctuary' ? ['#8a8676', '#a39e8e', '#bcb7a6', '#d2cdbc', '#e6e1d0'] : ['#8a6a48', '#a88560', '#c8a47a', '#dcbc92', '#ecd4ae']).map(C);
        const yBase = ay, yWallTop = yBase - wallH;
        // parede da frente
        for (let y = yWallTop; y < yBase; y++) for (let x = 1; x <= Wd; x++) {
          const beam = x === 1 || x === Wd || (x - 1) % 16 === 0;
          let c = WL[clamp(2 + (hash2(x >> 2, y >> 1, seed) < 0.3 ? 1 : 0) - (y > yBase - 3 ? 1 : 0), 0, 4)];
          if ((y - yWallTop) % 5 === 4) c = WL[1];
          if (beam) c = WD[x === Wd ? 0 : 2];
          S.put(b, x, y, c);
        }
        box(b, 1, yBase - 2, Wd, 2, C('#4a4036'));        // base
        // porta
        const dw = 10, dx = Math.floor((Wd - dw) / 2) + 1, dh = big ? 18 : 15;
        box(b, dx - 1, yBase - dh - 1, dw + 2, dh + 1, WD[0]);
        box(b, dx, yBase - dh, dw, dh, WD[2]);
        for (let y = yBase - dh; y < yBase; y++) S.put(b, dx + dw / 2, y, WD[1]);
        S.put(b, dx + dw - 2, yBase - dh / 2, C('#ffd46a'));
        // janelas
        const wins = big ? [10, Wd - 20, 10 + (Wd - 40) / 2 + 20] : [7, Wd - 15];
        for (const wx of wins.slice(0, big ? 2 : 2)) {
          const wy = yWallTop + (big ? 8 : 6);
          box(b, wx - 1, wy - 1, 10, 9, WD[0]);
          box(b, wx, wy, 8, 7, C('#9fd0ee'));
          box(b, wx, wy, 3, 2, C('#e2f6ff'));
          box(b, wx + 3, wy, 1, 7, WD[1]); box(b, wx, wy + 3, 8, 1, WD[1]);
        }
        // telhado (visto de frente e de cima)
        const yRoofTop = yWallTop - roofH;
        for (let y = yRoofTop; y <= yWallTop + 2; y++) {
          const f = (y - yRoofTop) / (roofH + 2);
          const inset = Math.round((1 - f) * 3);
          for (let x = 1 - 1 + inset; x <= Wd + 1 - inset; x++) {
            const row = Math.floor((y - yRoofTop) / 4);
            const shingle = ((x + (row & 1) * 3) % 6 === 0);
            let c = R[clamp(Math.floor(1 + f * 2.2 + (hash2(x >> 1, row, seed) - 0.5) * 0.8), 0, 3)];
            if ((y - yRoofTop) % 4 === 3 || shingle) c = R[0];
            if (y >= yWallTop + 1) c = R[0];
            S.put(b, x, y, c);
          }
        }
        box(b, 3, yRoofTop - 1, Wd - 4, 2, R[3]);                // cumeeira
        if (!big || variant % 2 === 0) {                          // chaminé
          const cxm = Wd - 14;
          box(b, cxm, yRoofTop - 8, 6, 10, C('#6a4a3a'));
          box(b, cxm - 1, yRoofTop - 9, 8, 2, C('#4a3228'));
        }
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
    return map.objects.map((o, i) => {
      const [type, x, y] = o;
      const def = WORLD_OBJECTS[type] || { foot: [1, 1] };
      let variant = hash2(x, y, 5) * 4 | 0;
      if (type === 'house' || type === 'bigHouse' || type === 'tent') variant = (x * 7 + y * 3) % 4;
      if (type === 'fence') {
        const h = fenceAt.has((x - 1) + ',' + y) || fenceAt.has((x + 1) + ',' + y);
        const v = fenceAt.has(x + ',' + (y - 1)) || fenceAt.has(x + ',' + (y + 1));
        variant = h && v ? 'x' : v ? 'v' : 'h';
      }
      const sp = sprite(type, variant, map.biome);
      const low = def.block === false;
      return { i, type, x, y, sp, px: x * T - sp.ax, py: (y + 1) * T - sp.ay, sort: (y + 1) * T - (low ? 12 : 3), fw: def.foot[0], fh: def.foot[1], W };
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
    const COL = { grass: C(P.grass[3]), tall: C(P.shade[4]), dirt: C(P.patch[1]), sand: FIXED.sand[3], paving: C('#9a968c'), mud: FIXED.mud[3], bridge: FIXED.wood[3], water: FIXED.water[3], lava: FIXED.lava[4], cliff: C(P.canopy[3]), void: FIXED.sky[2] };
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) px[y * map.width + x] = COL[TERRAIN[map.ground[y][x]].art] || COL.grass;
    for (const o of map.objects) {
      const def = WORLD_OBJECTS[o[0]];
      if (!def || def.block === false) continue;
      for (let j = 0; j < def.foot[1]; j++) for (let i = 0; i < def.foot[0]; i++) {
        const x = o[1] + i, y = o[2] - j;
        if (x >= 0 && y >= 0 && x < map.width && y < map.height) px[y * map.width + x] = ['house', 'bigHouse', 'tent', 'well'].includes(o[0]) ? C('#b8543a') : C(P.canopy[2]);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  return { ground, sprite, objectsOf, minimap, FIXED };
})();
