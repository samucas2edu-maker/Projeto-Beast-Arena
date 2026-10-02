'use strict';
// =============================================================
// Cenário em pixel art "pintado" (estilo da referência):
// chão com textura em aglomerados, sombras das copas, terra de
// borda irregular, tufos, flores, borda de mata densa, objetos
// sem contorno preto (musgo, tufos na base) e zonas (água, lama,
// lava...). Resolução da arena: 288x216 (pixels grandes).
// =============================================================

const RW = 288, RH = 216;          // resolução de renderização
const RS = RW / ARENA_W;            // escala simulação -> tela (0.6)

const Scenery = (() => {
  const colCache = new Map();
  function C(hex) {
    let v = colCache.get(hex);
    if (v == null) { const [r, g, b] = hexToRgb(hex); v = packRgba(r, g, b, 255); colCache.set(hex, v); }
    return v;
  }
  function buf(w, h) { return { w, h, px: new Uint32Array(w * h) }; }
  function put(b, x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < b.w && y < b.h) b.px[y * b.w + x] = c; }
  function get(b, x, y) { return x >= 0 && y >= 0 && x < b.w && y < b.h ? b.px[y * b.w + x] : 0; }
  function toCanvas(b) {
    const c = document.createElement('canvas');
    c.width = b.w; c.height = b.h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(b.w, b.h);
    new Uint32Array(img.data.buffer).set(b.px);
    ctx.putImageData(img, 0, 0);
    return c;
  }
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const bayer = (x, y) => (BAYER[y & 3][x & 3] + 0.5) / 16;

  // tom de uma rampa pela luz (0..1) com pontilhado ordenado nas transições
  function rampAt(ramp, t, x, y, dither = 0.5) {
    const n = ramp.length;
    const f = clamp(t, 0, 0.9999) * n + (bayer(x, y) - 0.5) * dither;
    return ramp[clamp(Math.floor(f), 0, n - 1)];
  }

  // ---------------- paletas por bioma ----------------
  // grass/shade/patch/patchShade: cores-chave (escuro -> claro), interpoladas em rampas suaves.
  // Floresta calibrada com amostras de pixels do vídeo de referência.
  const PAL = {
    forest: {
      grass: ['#7a983f', '#86a243', '#90a946', '#99ae47', '#a3b44a', '#b0bb4e'],
      shade: ['#0d2a26', '#1a4234', '#29573d', '#386840', '#447143', '#517c42'],
      patch: ['#c29c5b', '#d3ad64', '#dcb469', '#e5bc72'],
      patchShade: ['#6a6443', '#77704a', '#847c52', '#91885a'],
      tuft: ['#2c6446', '#3a7a4c', '#568945', '#b3c34f'],
      canopy: ['#0a1c1d', '#12302c', '#1d4536', '#2a5639', '#356240', '#4a743d', '#5f853b', '#7b973a', '#97a940'],
      trunk: ['#2a1f1b', '#46342d', '#65503e'],
      flowers: ['#deab71', '#ecc68c', '#c98f55'],
      border: 'forest', patches: 0.44, shadows: 0.75,
    },
    river: {
      grass: ['#5f9444', '#6c9f49', '#79aa4e', '#86b353', '#95bd5a', '#a6c663'],
      shade: ['#0c2a2c', '#17423a', '#235640', '#316645', '#3d7047', '#4a7c48'],
      patch: ['#b8a06a', '#cab27a', '#d8c088', '#e4cd96'],
      patchShade: ['#5e5a42', '#6d684b', '#7c7655', '#8b845f'],
      tuft: ['#245c46', '#2f704c', '#4c8a4c', '#a8d06a'],
      canopy: ['#081c1e', '#0f2e2c', '#1a4436', '#255a3c', '#316a40', '#447e42', '#5a9244', '#78a84a', '#98be58'],
      trunk: ['#2a1f1b', '#46342d', '#65503e'],
      flowers: ['#f2ead0', '#c8d8f0', '#e8c0d0'],
      border: 'forest', patches: 0.3, shadows: 0.55,
    },
    swamp: {
      grass: ['#45522f', '#4f5c33', '#596738', '#63713d', '#6e7c43', '#7a884a'],
      shade: ['#101812', '#172218', '#1f2c1d', '#283722', '#304027', '#384a2c'],
      patch: ['#4a3b28', '#5a4730', '#6b5638', '#7a6442'],
      patchShade: ['#261e15', '#30261a', '#3a2e20', '#443625'],
      tuft: ['#223020', '#2e3f26', '#4d5f36', '#8a9a52'],
      canopy: ['#0b0f0b', '#121a12', '#1a2418', '#222e1e', '#2b3824', '#36432a', '#434f30', '#535e38', '#666f42'],
      trunk: ['#1a1612', '#2b241c', '#433a2c'],
      flowers: ['#9ff5e8', '#c8c0a0', '#b8d8a0'],
      border: 'deadForest', patches: 0.46, shadows: 0.7,
    },
    mountain: {
      grass: ['#6e685e', '#7a746a', '#878076', '#938c81', '#a0998d', '#aea79a'],
      shade: ['#2e2b28', '#3a3632', '#46423d', '#524d47', '#5d5850', '#686259'],
      patch: ['#66733f', '#738147', '#818f50', '#909d5a'],
      patchShade: ['#3a4228', '#434c2e', '#4d5634', '#57603a'],
      tuft: ['#4a5534', '#5a663c', '#76844a', '#a4b068'],
      canopy: ['#1e1c1a', '#2a2724', '#37332f', '#45403a', '#544e46', '#645d53', '#766e62', '#8a8173', '#a09685'],
      trunk: ['#2a2521', '#3a342e', '#524a42'],
      flowers: ['#e8e4d8', '#c8c4b8', '#d8c8a0'],
      border: 'cliffs', patches: 0.4, shadows: 0.4,
    },
    plains: {
      grass: ['#8a8a3c', '#969642', '#a2a148', '#adab4f', '#b8b556', '#c4c05f'],
      shade: ['#3d4424', '#4a5129', '#575e2f', '#646a34', '#70763a', '#7c8240'],
      patch: ['#a08c58', '#b09c64', '#c0ab70', '#ceb97c'],
      patchShade: ['#5e5236', '#6a5d3d', '#766844', '#82734b'],
      tuft: ['#5a5f28', '#6b7030', '#8a8f3c', '#d0cc6a'],
      canopy: ['#232812', '#2f3518', '#3c431e', '#4a5224', '#59612b', '#697233', '#7b843c', '#8f9646', '#a6aa52'],
      trunk: ['#2a2218', '#3b3024', '#5a4a34'],
      flowers: ['#f0e8a0', '#f2ead0', '#e8c0f0'],
      border: 'tallGrass', patches: 0.32, shadows: 0.35,
    },
    volcano: {
      grass: ['#2e2624', '#362d2b', '#3e3432', '#473c39', '#504440', '#5a4c47'],
      shade: ['#120e0e', '#171212', '#1d1716', '#231c1b', '#29211f', '#2f2624'],
      patch: ['#4a2e25', '#5a3a2e', '#6b4637', '#7a5240'],
      patchShade: ['#2a1b16', '#33211b', '#3c2720', '#452d24'],
      tuft: ['#3a2a24', '#4a3630', '#6a3a28', '#ff8a3d'],
      canopy: ['#0c0909', '#151010', '#1e1817', '#28201f', '#322827', '#3e3230', '#4b3d3a', '#5a4945', '#6e5a55'],
      trunk: ['#1a1414', '#2a2020', '#3a2c2a'],
      flowers: ['#ff8a3d', '#ffb13b', '#ff5a1f'],
      border: 'volcanic', patches: 0.36, shadows: 0.35,
    },
    ruins: {
      grass: ['#4a4756', '#534f60', '#5c586a', '#656174', '#6f6b7e', '#7a7689'],
      shade: ['#1c1a22', '#23212b', '#2b2934', '#33303d', '#3a3745', '#423f4e'],
      patch: ['#4c6838', '#577840', '#638848', '#709852'],
      patchShade: ['#27381f', '#2e4224', '#364c2a', '#3e5630'],
      tuft: ['#2f4024', '#3f552f', '#5a7a42', '#90b068'],
      canopy: ['#121118', '#1a1922', '#23212c', '#2d2b37', '#383542', '#44414f', '#524f5e', '#625e6e', '#75717f'],
      trunk: ['#221f28', '#2e2a36', '#403b48'],
      flowers: ['#c8c0e8', '#e8e4f0', '#a8d8c0'],
      border: 'ruins', patches: 0.42, shadows: 0.5, tiles: 'stone',
    },
    sanctuary: {
      grass: ['#c2bba6', '#ccc5b0', '#d6cfba', '#e0d9c5', '#e8e2cf', '#f0ebdb'],
      shade: ['#8a8676', '#969182', '#a29d8d', '#aea998', '#b9b4a3', '#c4bfad'],
      patch: ['#d4c48c', '#dfcf98', '#e9d9a4', '#f2e3b2'],
      patchShade: ['#a89a6a', '#b2a472', '#bcae7a', '#c6b882'],
      tuft: ['#8a9a6a', '#9aaa78', '#b4c490', '#e8f0c8'],
      canopy: ['#8aa0b8', '#9cb0c6', '#aec0d2', '#c0cfdd', '#d0dce7', '#dee7ef', '#eaf0f6', '#f4f7fa', '#ffffff'],
      trunk: ['#9a9482', '#b0aa96', '#c8c2ae'],
      flowers: ['#f0d890', '#ffffff', '#c8e0f0'],
      border: 'clouds', patches: 0.3, shadows: 0.3, tiles: 'marble',
    },
    // ---------- v0.32 ----------
    // Colina Nevada: neve funda (o "gramado" é neve), pedra e gelo por baixo, pinheiros nevados na borda
    snow: {
      grass: ['#c6d2de', '#d2dde7', '#dde6ee', '#e7eef4', '#f0f5f9', '#fafcfe'],
      shade: ['#5a6e86', '#6a7e96', '#7b8fa6', '#8c9fb4', '#9db0c2', '#aec0cf'],
      patch: ['#7f8a94', '#8f9aa4', '#a0aab3', '#b1bac2'],
      patchShade: ['#4a5560', '#56616c', '#626d78', '#6e7984'],
      tuft: ['#8fa2b4', '#a6b8c8', '#c8d6e2', '#ffffff'],
      canopy: ['#0c1a1c', '#132826', '#1c3632', '#26453e', '#33554b', '#6f8c88', '#a9bec2', '#d3e0e6', '#f3f8fb'],
      trunk: ['#24190f', '#3a2a1a', '#5a4430'],
      flowers: ['#ffffff', '#bfe8ff', '#8fd8ff'],
      border: 'forest', patches: 0.3, shadows: 0.45, snow: true,
    },
    // Laboratório Destruído: piso de chapas e concreto tomado por mato doente, poças tóxicas, muros quebrados
    lab: {
      grass: ['#4b5442', '#555e4a', '#606953', '#6b745c', '#767f65', '#828b6f'],
      shade: ['#161a17', '#1d221e', '#252b25', '#2d342c', '#353d33', '#3d4639'],
      patch: ['#5a616b', '#666d78', '#737a85', '#808792'],
      patchShade: ['#2c3037', '#353a42', '#3e434c', '#474d56'],
      tuft: ['#2f3a26', '#3e4c30', '#5f7040', '#9cf06a'],
      canopy: ['#121417', '#1a1d22', '#23272d', '#2d3239', '#383e46', '#454c55', '#545c66', '#666e79', '#7c848f'],
      trunk: ['#1c1a18', '#2c2824', '#423c36'],
      flowers: ['#9cf06a', '#c8ff8a', '#6ad04a'],
      border: 'ruins', patches: 0.42, shadows: 0.5, tiles: 'metal', toxic: true,
    },
    // Núcleo da Terra: rocha escura e quente, veios de magma e cristais que brilham no escuro
    core: {
      grass: ['#2c2329', '#342a31', '#3c3139', '#453841', '#4e4049', '#584852'],
      shade: ['#0e0a0d', '#130e11', '#181215', '#1d1619', '#221a1e', '#281f23'],
      patch: ['#4a2e2a', '#5a3832', '#6b433a', '#7a4e42'],
      patchShade: ['#28181a', '#301d1f', '#382224', '#40272a'],
      tuft: ['#3a2a34', '#4a3646', '#7a5aa8', '#b98cff'],
      canopy: ['#0a0709', '#120d10', '#1a1417', '#231b20', '#2d2329', '#382c33', '#45373f', '#54434d', '#66525e'],
      trunk: ['#1a1014', '#2a1a20', '#3a2630'],
      flowers: ['#b98cff', '#8fd8ff', '#ff8a3d'],
      border: 'volcanic', patches: 0.36, shadows: 0.35, crystals: true,
    },
    // O Paraíso: relva de luz, flores, mármore claro e nuvens douradas na borda
    paradise: {
      grass: ['#8cc46e', '#98cd78', '#a5d683', '#b2de8e', '#bfe69a', '#cceea8'],
      shade: ['#4f7a52', '#5b875c', '#679466', '#73a070', '#7fac7a', '#8bb884'],
      patch: ['#e2d39e', '#ebdcaa', '#f3e6b8', '#faefc6'],
      patchShade: ['#b4a474', '#beae7e', '#c8b888', '#d2c292'],
      tuft: ['#5f9a5e', '#78b06e', '#a8d88a', '#fff6c8'],
      canopy: ['#d8c88c', '#e2d49e', '#ebdeae', '#f2e7bd', '#f7eecb', '#fbf4d8', '#fdf8e4', '#fffcf0', '#ffffff'],
      trunk: ['#a89a72', '#c0b288', '#d8ca9e'],
      flowers: ['#fff6c8', '#f6c8e0', '#c8e0ff'],
      border: 'clouds', patches: 0.3, shadows: 0.25,
    },
    // O Vazio: pedra violeta solta no nada, poeira de estrelas e a escuridão em volta
    void: {
      grass: ['#2a2240', '#30274a', '#372c54', '#3e325e', '#463868', '#4f3f73'],
      shade: ['#0c0914', '#110d1b', '#161122', '#1b1529', '#201930', '#261d38'],
      patch: ['#3e3456', '#4a3e66', '#564876', '#625386'],
      patchShade: ['#201a30', '#282038', '#302640', '#382c48'],
      tuft: ['#3a2e58', '#4c3c72', '#8a74c8', '#e9d8ff'],
      canopy: ['#05040a', '#0a0814', '#100c1e', '#161128', '#1d1632', '#251c3e', '#2e234a', '#382b58', '#443468'],
      trunk: ['#14101e', '#1e182c', '#2a223c'],
      flowers: ['#e9d8ff', '#8fd8ff', '#ffffff'],
      border: 'clouds', patches: 0.34, shadows: 0.3, stars: true,
    },
  };

  // ---------------- ruído ----------------
  function vnoise(x, y, sc, seed) { return smoothNoise(x, y, sc, seed); }
  function fbm(x, y, sc, seed) { return vnoise(x, y, sc, seed) * 0.6 + vnoise(x, y, sc / 2.3, seed + 17) * 0.28 + vnoise(x, y, sc / 5, seed + 41) * 0.12; }
  const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  // ruído celular (Worley): distâncias ao 1º e 2º pontos e deslocamento até o mais próximo.
  // Devolve um objeto compartilhado: copie os campos antes de chamar de novo.
  const WR = { d1: 0, d2: 0, ox: 0, oy: 0, id: 0 };
  function worley(x, y, cell, seed, sy = 1) {
    const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
    let d1 = 1e9, d2 = 1e9;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const cx = gx + i, cy = gy + j;
        const fx = (cx + 0.1 + 0.8 * hash2(cx, cy, seed)) * cell;
        const fy = (cy + 0.1 + 0.8 * hash2(cx, cy, seed + 1)) * cell;
        const dx = x + 0.5 - fx, dy = (y + 0.5 - fy) * sy, d = dx * dx + dy * dy;
        if (d < d1) { d2 = d1; d1 = d; WR.ox = dx; WR.oy = dy; WR.id = hash2(cx, cy, seed + 2); }
        else if (d < d2) d2 = d;
      }
    }
    WR.d1 = Math.sqrt(d1); WR.d2 = Math.sqrt(d2);
    return WR;
  }
  // rampa suave: interpola as cores-chave em n tons
  function smoothRamp(hexes, n) {
    const rgb = hexes.map(hexToRgb);
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * (rgb.length - 1);
      const k = Math.min(rgb.length - 2, Math.floor(t)), f = t - k;
      const a = rgb[k], c = rgb[k + 1];
      out.push(packRgba(Math.round(a[0] + (c[0] - a[0]) * f), Math.round(a[1] + (c[1] - a[1]) * f), Math.round(a[2] + (c[2] - a[2]) * f), 255));
    }
    return out;
  }
  function mixHex(a, c, t) {
    const A = hexToRgb(a), B = hexToRgb(c);
    return packRgba(Math.round(A[0] + (B[0] - A[0]) * t), Math.round(A[1] + (B[1] - A[1]) * t), Math.round(A[2] + (B[2] - A[2]) * t), 255);
  }

  // ---------------- fundo da arena ----------------
  // Camadas: mata nas laterais/cantos (máscara com lóbulos de folhas), sombra salpicada
  // das copas sobre o chão, grama em manchas suaves, caminhos de terra de borda
  // irregular, tufos, flores e a textura da borda de cada bioma.
  const bgCache = new Map();
  function background(biomeId, seed) {
    const key = biomeId + '|' + seed;
    if (bgCache.has(key)) return bgCache.get(key);
    const P = PAL[biomeId] || PAL.forest;
    const b = buf(RW, RH);
    const N = RW * RH;
    const sd = seed % 100000;
    const rng = makeRng(seed ^ 0x5A17);
    const GR = smoothRamp(P.grass, 9), SH = smoothRamp(P.shade, 9), PA = smoothRamp(P.patch, 5), PS = smoothRamp(P.patchShade, 5);
    const MIX = mixHex(P.grass[P.grass.length - 1], P.patch[1], 0.55), MIXS = mixHex(P.shade[4], P.patchShade[2], 0.5);

    // 1) mata da borda: mdist > 0 dentro (profundidade em px). Copas nas laterais; topo e base
    //    ficam quase todos atrás do HUD; cantos mais cheios.
    const mdist = new Float32Array(N);
    for (let y = 0; y < RH; y++) {
      const corner = 20 * sat(1 - (y - 10) / 50) ** 2 + 12 * sat((y - (RH - 56)) / 56) ** 2;
      const wl = 8 + 13 * fbm(3, y, 20, sd + 31) + corner;
      const wr = 8 + 13 * fbm(3, y, 20, sd + 34) + corner;
      for (let x = 0; x < RW; x++) {
        const m = x < RW / 2 ? wl - x : wr - (RW - 1 - x);
        const mb = 2 + 14 * fbm(x, 5, 22, sd + 32) - (RH - 1 - y);
        const mt = 1 + 12 * fbm(x, 9, 22, sd + 33) - y;
        mdist[y * RW + x] = Math.max(m, mb, mt);
      }
    }

    // 2) sombra das copas: "coroas" grandes ao longo das bordas (algumas avançam bem para dentro),
    //    borda lobada e furos de luz. shadow > 0 = sombra; perto de 0.6 = sombra funda.
    const crowns = [];
    for (let t = 0; t < 2 * (RW + RH); t += 34) {
      if (rng() > 0.55 + P.shadows * 0.45) continue;   // falhas: trechos iluminados junto à mata
      let x, y;
      if (t < RW) { x = t; y = 18 + rng.range(-6, 16); }
      else if (t < RW + RH) { x = RW - rng.range(-8, 26); y = t - RW; }
      else if (t < 2 * RW + RH) { x = 2 * RW + RH - t; y = RH - rng.range(-6, 14); }
      else { x = rng.range(-8, 26); y = 2 * (RW + RH) - t; }
      crowns.push([x + rng.range(-8, 8), y + rng.range(-8, 8), rng.range(20, 36) * (0.8 + P.shadows * 0.4)]);
    }
    const shadow = new Float32Array(N).fill(-1);
    for (const [cx, cy, r] of crowns) {       // só a caixa de cada copa (d < 1.4)
      const R = r * 1.4;
      const xa = Math.max(0, Math.floor(cx - R)), xb = Math.min(RW - 1, Math.ceil(cx + R));
      const ya = Math.max(0, Math.floor(cy - R / 1.25)), yb = Math.min(RH - 1, Math.ceil(cy + R / 1.25));
      for (let y = ya; y <= yb; y++) {
        const dy = (y - cy) * 1.25;
        for (let x = xa; x <= xb; x++) {
          const dx = x - cx, v = 1 - Math.sqrt(dx * dx + dy * dy) / r, k = y * RW + x;
          if (v > -0.4 && v > shadow[k]) shadow[k] = v;
        }
      }
    }
    for (let y = 0; y < RH; y++) {
      for (let x = 0; x < RW; x++) {
        const k = y * RW + x;
        shadow[k] += (fbm(x, y, 16, sd + 5) - 0.5) * 0.5 + (vnoise(x, y, 4.2, sd + 6) - 0.5) * 0.3 + (vnoise(x, y, 2, sd + 4) - 0.5) * 0.12
          + sat(1 + mdist[k] / 8) * 0.5;
      }
    }

    // 3) terra: manchas grandes (caminhos); limiar pelo quantil => cobertura estável
    const dirtF = new Float32Array(N);
    for (let y = 0; y < RH; y++) {
      for (let x = 0; x < RW; x++) {
        const dS = Math.min(x, RW - 1 - x);
        const e = Math.max(sat(1 - dS / 50), sat(1 - (RH - 1 - y) / 36), sat(1 - (y - 26) / 30));
        dirtF[y * RW + x] = fbm(x, y, 36, sd + 9) + (vnoise(x, y, 3, sd + 10) - 0.5) * 0.09 - e * 0.22;
      }
    }
    const thr = Float32Array.from(dirtF).sort()[Math.floor(N * (1 - P.patches * 0.6))];

    // 4) chão
    for (let y = 0; y < RH; y++) {
      for (let x = 0; x < RW; x++) {
        const k = y * RW + x;
        const sv = shadow[k];
        const pen = sv > 0 || (sv > -0.03 && hash2(x, y, sd + 8) < (sv + 0.03) / 0.03);
        const hole = pen && sv < 0.5 && vnoise(x, y, 2.4, sd + 7) > 0.66 + sv * 0.36;  // luz filtrada pelas folhas
        const inSh = pen && !hole;
        const deep = sat(sv / 0.6);
        const g = (fbm(x, y, 15, sd + 1) - 0.5) * 1.0 + (vnoise(x, y, 3.1, sd + 2) - 0.5) * 0.85 + (vnoise(x, y, 1.6, sd + 16) - 0.5) * 0.3 + (hash2(x, y, sd + 3) - 0.5) * 0.2;
        const dv = dirtF[k] - thr;
        let c;
        if (dv > -0.014 && (dv > 0.014 || hash2(x, y, sd + 12) < 0.5 + dv * 30)) {
          if (dv < 0.01 && hash2(x, y, sd + 15) < 0.45) c = inSh ? MIXS : MIX;
          else if (hash2(x, y, sd + 14) < 0.02) c = inSh ? PS[0] : PA[0];
          else {
            const t = 0.55 + (vnoise(x, y, 2.3, sd + 11) - 0.5) * 0.55 + (hash2(x, y, sd + 13) - 0.5) * 0.18 - (dv < 0.03 ? 0.2 : 0);
            c = inSh ? PS[clamp(Math.floor(t * 5 - deep * 1.2), 0, 4)] : PA[clamp(Math.floor(t * 5), 0, 4)];
          }
        } else if (inSh) c = SH[clamp(Math.round(6.6 - deep * 5 + g * 3), 0, 8)];
        else if (hole) c = GR[clamp(Math.round(1.5 + g * 3), 0, 8)];
        else c = GR[clamp(Math.round(4.2 + g * 8), 0, 8)];
        b.px[k] = c;
      }
    }

    // lajotas (ruínas / santuário)
    if (P.tiles) {
      const line = C(P.tiles === 'marble' ? '#b8b09a' : P.tiles === 'metal' ? '#1c2026' : '#2e2b38');
      const hi = C(P.tiles === 'marble' ? '#fbf8ef' : P.tiles === 'metal' ? '#9aa4ae' : '#7a7690');
      for (let ty = 0; ty < RH; ty += 12) {
        for (let tx = ((ty / 12) % 2) * 9; tx < RW; tx += 18) {
          if (hash2(tx, ty, sd + 13) < 0.2) continue;
          for (let i = 0; i < 18; i++) { if (hash2(tx + i, ty, sd + 14) < 0.92) put(b, tx + i, ty, line); }
          for (let j = 0; j < 12; j++) { if (hash2(tx, ty + j, sd + 15) < 0.92) put(b, tx, ty + j, line); }
          put(b, tx + 1, ty + 1, hi); put(b, tx + 2, ty + 1, hi);
        }
      }
    }
    // (v0.32) neve: cristais de gelo que brilham; laboratório: rachaduras no piso e respingos tóxicos; núcleo: veios
    // de magma e lascas de cristal; Vazio: poeira de estrelas
    if (P.snow) {
      for (let i = 0; i < 70; i++) { const x = rng.range(0, RW), y = rng.range(14, RH); put(b, x, y, C(i % 3 ? '#ffffff' : '#bfe8ff')); }
    }
    if (P.toxic) {
      for (let i = 0; i < 18; i++) {
        let x = rng.range(0, RW), y = rng.range(16, RH);
        const len = rng.int(5, 12);
        for (let j = 0; j < len; j++) { put(b, x, y, C('#20242a')); x += rng.range(-1, 1.6); y += rng.range(-0.6, 1); }
      }
      for (let i = 0; i < 9; i++) {
        const cx = rng.range(20, RW - 20), cy = rng.range(30, RH - 16), r = rng.range(2, 5);
        for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r * 1.6); x <= cx + r * 1.6; x++) {
          const dx = (x - cx) / 1.6, dy = y - cy;
          if (dx * dx + dy * dy <= r * r) put(b, x, y, C(dx * dx + dy * dy < r * r * 0.35 ? '#c8ff8a' : hash2(x, y, sd + 70) < 0.5 ? '#6ad04a' : '#4a9a34'));
        }
      }
    }
    if (P.crystals) {
      for (let i = 0; i < 22; i++) {
        let x = rng.range(0, RW), y = rng.range(0, RH);
        const len = rng.int(6, 14);
        for (let j = 0; j < len; j++) { put(b, x, y, j % 4 === 1 ? C('#ffb13b') : C('#7a2410')); x += rng.range(-1, 1.6); y += rng.range(-0.6, 1); }
      }
      for (let i = 0; i < 16; i++) {
        const x = Math.floor(rng.range(6, RW - 6)), y = Math.floor(rng.range(20, RH - 6)), h = rng.int(2, 5), col = i % 2 ? ['#5a3a9a', '#8a64d8', '#d2bcff'] : ['#2a6a8a', '#4ab0d8', '#bff0ff'];
        for (let j = 0; j < h; j++) { put(b, x, y - j, C(col[1])); put(b, x + 1, y - j, C(col[j === h - 1 ? 2 : 0])); }
      }
    }
    if (P.stars) {
      for (let i = 0; i < 90; i++) { const x = rng.range(0, RW), y = rng.range(0, RH); put(b, x, y, C(i % 5 === 0 ? '#ffffff' : i % 2 ? '#8a74c8' : '#5e4f80')); }
    }
    // rachaduras e brasas (vulcão)
    if (biomeId === 'volcano') {
      for (let i = 0; i < 26; i++) {
        let x = rng.range(0, RW), y = rng.range(0, RH);
        const len = rng.int(6, 16);
        for (let j = 0; j < len; j++) {
          put(b, x, y, j % 5 === 2 ? C('#ffb13b') : C('#8a2a10'));
          x += rng.range(-1, 1.6); y += rng.range(-0.6, 1);
        }
      }
    }
    // tufos (menos no meio da terra) — mais escuros na sombra
    const TF = P.tuft.map(C);
    const TFS = P.tuft.map((h, i) => mixHex(h, P.shade[1], i === 3 ? 0.55 : 0.4));
    const nT = biomeId === 'sanctuary' ? 30 : P.snow || P.stars || P.crystals ? 80 : 230;
    for (let i = 0; i < nT; i++) {
      const x = Math.floor(rng.range(3, RW - 7)), y = Math.floor(rng.range(14, RH - 3));
      const k = y * RW + x;
      if (mdist[k] > 1) continue;
      if (dirtF[k] - thr > 0.015 && rng() < 0.85) continue;
      drawTuft(b, x, y, shadow[k] > 0 ? TFS : TF, rng);
    }
    // flores/folhas caídas: mais nas sombras perto da mata (como na referência)
    const FL = P.flowers.map(C);
    for (let i = 0; i < 34; i++) {
      const x = Math.floor(rng.range(4, RW - 4)), y = Math.floor(rng.range(16, RH - 4));
      const k = y * RW + x;
      if (mdist[k] > 0) continue;
      if (shadow[k] < -0.1 && rng() < 0.75) continue;
      put(b, x, y - 1, FL[0]); put(b, x - 1, y, FL[0]); put(b, x, y, FL[1]); put(b, x + 1, y, FL[2]); put(b, x, y + 1, FL[2]);
    }
    // borda de cada bioma
    drawBorder(b, P, sd, rng, mdist, shadow);
    const canvas = toCanvas(b);
    bgCache.set(key, canvas);
    if (bgCache.size > 24) bgCache.delete(bgCache.keys().next().value);
    return canvas;
  }

  // tufos de grama: d = escuro, m = médio, l = claro (vistos da referência: leque em "W")
  const TUFT_SHAPES = [
    ['.d.d.', 'dmdmd'],
    ['d.l.d', '.ddd.'],
    ['.dl.', 'dmmd', '.dd.'],
    ['d..d.', 'md.dm', '.ddd.'],
    ['.d.', 'dmd'],
    ['l.d..', 'dmdd.', '.mddm'],
  ];
  function drawTuft(b, x, y, T, rng) {
    const sh = rng.pick(TUFT_SHAPES);
    const h = sh.length;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < sh[j].length; i++) {
        const ch = sh[j][i];
        if (ch !== '.') put(b, x + i, y - h + 1 + j, ch === 'd' ? T[0] : ch === 'm' ? T[1] : T[2]);
      }
    }
    if (rng() < 0.5) put(b, x + rng.int(0, 2), y - h, T[3]);   // brilho da luz
  }

  // ---------------- bordas (mata, rochedos, ruínas, nuvens...) ----------------
  function drawBorder(b, P, sd, rng, mdist, shadow) {
    const CAN = smoothRamp(P.canopy, 10);
    const TR = P.trunk.map(C);
    const style = P.border;
    // troncos: aparecem nos vãos entre os cachos de folhas
    const trunkM = new Uint8Array(RW * RH);
    if (style === 'forest' || style === 'deadForest') {
      const n = style === 'forest' ? 6 : 8;
      for (let i = 0; i < n; i++) {
        const left = i % 2 === 0;
        const x = left ? rng.range(1, 12) : rng.range(RW - 14, RW - 3);
        const y0 = rng.range(26, RH - 50), len = rng.range(20, 44), lean = rng.range(-0.22, 0.22), w = rng.int(3, 4);
        for (let j = 0; j < len; j++) {
          const cx = Math.round(x + lean * j), yy = Math.round(y0 + j);
          for (let q = 0; q < w; q++) {
            const xx = cx + q;
            if (xx >= 0 && xx < RW && yy >= 0 && yy < RH) trunkM[yy * RW + xx] = q === 0 ? 3 : q === w - 1 ? 1 : 2;
          }
        }
      }
    }
    for (let y = 0; y < RH; y++) {
      for (let x = 0; x < RW; x++) {
        const k = y * RW + x;
        const m = mdist[k];
        if (m < -3.5) continue;
        let c = 0;
        switch (style) {
          case 'forest': case 'deadForest': {
            const mm = m + (vnoise(x, y, 2.3, sd + 29) - 0.5) * 6 + (hash2(x, y, sd + 30) - 0.5) * 1.5;  // silhueta de folhas
            if (mm <= 0) break;
            const w2 = worley(x, y, 2.8, sd + 21);  // tufinhos de folhas
            const b2 = (w2.id - 0.5) * 0.42, l2 = (-w2.ox - w2.oy) / 2.8 * 0.25, e2 = w2.d2 - w2.d1;
            const w1 = worley(x, y, 13, sd + 20, 1.2); // copas (cachos grandes)
            const l1 = (-w1.ox * 0.6 - w1.oy * 0.9) / 13, e1 = w1.d2 - w1.d1, id1 = w1.id;
            if (style === 'deadForest' && id1 < 0.4 && m < 12) break;   // copa rala: clareiras
            if (trunkM[k] && (e1 < 2.2 || mm < 2.5)) { c = TR[trunkM[k] - 1]; break; }
            let t = 0.42 + l1 * 0.7 + b2 + l2;
            if (e1 < 1.4) t -= 0.3;                // vão entre copas
            if (e2 < 0.45) t -= 0.14;              // vão entre tufinhos
            t -= sat((m - 14) / 18) * 0.2;         // miolo da mata mais escuro
            c = CAN[clamp(Math.floor(t * 10), 0, 9)];
            break;
          }
          case 'tallGrass': {
            const w1 = worley(x, y, 5, sd + 20, 0.6);   // touceiras altas
            const mm = m + (0.5 - w1.d1 / 5) * 4;
            if (mm <= 0) break;
            const col = hash2(x, Math.floor(w1.id * 997), sd + 22);
            let t = 0.4 + (-w1.oy / 5) * 0.35 + (col - 0.5) * 0.4;
            if (w1.d2 - w1.d1 < 0.8) t -= 0.3;
            t -= sat((m - 12) / 16) * 0.2;
            c = CAN[clamp(Math.floor(t * 10), 0, 9)];
            break;
          }
          case 'cliffs': case 'volcanic': {
            const w1 = worley(x, y, 10, sd + 20, 1.3);
            const mm = m + (0.55 - w1.d1 / 10) * 5;
            if (mm <= 0) break;
            const e1 = w1.d2 - w1.d1;
            const topFace = w1.oy < -1.8;
            let t = topFace ? 0.74 + (-w1.ox / 10) * 0.2 : 0.36 + (-w1.ox / 10) * 0.25 + (w1.id - 0.5) * 0.14;
            t += (hash2(x, y, sd + 24) - 0.5) * 0.08;
            if (e1 < 1.1) {
              t = 0.06;
              if (style === 'volcanic' && hash2(Math.floor(x / 3), Math.floor(y / 3), sd + 25) < 0.35) { c = C(e1 < 0.6 ? '#ffb13b' : '#e2521c'); break; }
            }
            t -= sat((m - 12) / 16) * 0.2;
            c = CAN[clamp(Math.floor(t * 10), 0, 9)];
            break;
          }
          case 'ruins': {
            const row = Math.floor(y / 5), off = (row % 2) * 4;
            const bx = Math.floor((x + off) / 8);
            const mm = m + (hash2(bx, row, sd + 26) - 0.5) * 7;
            if (mm <= 0) break;
            const mortar = y % 5 === 0 || (x + off) % 8 === 0;
            if (mortar) { c = CAN[1]; break; }
            if (vnoise(x, y, 4, sd + 23) > 0.63) { c = C(P.patch[hash2(x, y, sd + 27) < 0.5 ? 1 : 2]); break; }  // musgo
            const t = 0.42 + (hash2(bx, row, sd + 28) - 0.5) * 0.28 + (y % 5 === 1 ? 0.28 : 0) - ((x + off) % 8 === 7 ? 0.14 : 0);
            c = CAN[clamp(Math.floor(t * 10), 0, 9)];
            break;
          }
          case 'clouds': {
            const w1 = worley(x, y, 9, sd + 20, 1.2);
            const r1 = w1.d1 / 9;
            const mm = m + (0.62 - r1) * 5;
            if (mm <= 0) break;
            const t = 0.5 + (-w1.ox * 0.5 - w1.oy * 0.8) / 9 * 0.7 + Math.sqrt(Math.max(0, 1 - r1 * r1)) * 0.2 - (w1.d2 - w1.d1 < 1 ? 0.15 : 0);
            c = CAN[clamp(Math.floor(t * 10), 0, 9)];
            break;
          }
        }
        if (c) b.px[k] = c;
      }
    }
    if (style === 'deadForest') {
      for (let i = 0; i < 12; i++) {
        const left = i % 2 === 0;
        const x = left ? rng.range(2, 16) : rng.range(RW - 17, RW - 3);
        deadTree(b, Math.floor(x), Math.floor(rng.range(34, RH - 10)), TR, rng);
      }
    }
  }

  function deadTree(b, x, y, tr, rng) {
    const h = rng.int(14, 26);
    for (let j = 0; j < h; j++) { put(b, x, y - j, tr[1]); put(b, x + 1, y - j, tr[0]); }
    for (let k = 0; k < 3; k++) {
      const by = y - rng.int(6, h - 2), dir = rng() < 0.5 ? -1 : 1, len = rng.int(3, 7);
      for (let i = 0; i < len; i++) put(b, x + dir * i, by - Math.floor(i * 0.6), tr[2]);
    }
  }

  // =============================================================
  // Objetos do cenário (sem contorno preto, com musgo e tufos)
  // =============================================================
  const STONE = ['#3a3a2c', '#595d40', '#77764c', '#938358', '#bfa165', '#d9c393'].map(C);
  const MOSS = ['#1a3315', '#306205', '#508206', '#79a402', '#acc401'].map(C);
  const LEAF = ['#15290f', '#264d12', '#3a6f14', '#5a9416', '#86b81c', '#b6d23a'].map(C);
  const WOOD = ['#3b2616', '#5a3a20', '#7e5530', '#a0703c', '#c08a50'].map(C);
  const CRYST = ['#123a4a', '#1f6f86', '#2fa3c0', '#6fd8ee', '#c8f6ff', '#ffffff'].map(C);
  const PUMP = ['#5a2408', '#8a3c10', '#b85a1c', '#e08a2a', '#f6b94c'].map(C);
  const MARBLE = ['#7d776a', '#a39c8a', '#c8c0a8', '#e2dcc8', '#f6f2e6'].map(C);
  const TOMB = ['#2e2c38', '#474556', '#63607a', '#827f98', '#a6a3b8'].map(C);
  const BASALT = ['#120e0e', '#221c1b', '#342a28', '#473a37', '#5a4945'].map(C);
  const METAL = ['#3e464e', '#6d7880', '#9aa6b0', '#c8d2da', '#eef4f8'].map(C);
  const GLOWSH = ['#0f3a38', '#1f8c86', '#3fd0c0', '#9ff5e8', '#e6fffb'].map(C);
  const TUFT = ['#1f4d16', '#306a18', '#4f8a1c', '#8eb302'].map(C);

  // domo iluminado (elipse) com rampa; mask opcional para irregularidade
  function dome(b, cx, cy, rx, ry, ramp, o = {}) {
    const x0 = Math.floor(cx - rx - 1), x1 = Math.ceil(cx + rx + 1), y0 = Math.floor(cy - ry - 1), y1 = Math.ceil(cy + ry + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        const d2 = nx * nx + ny * ny;
        const rough = o.rough ? (hash2(x, y, o.seed || 1) - 0.5) * o.rough : 0;
        if (d2 > 1 + rough) continue;
        const nz = Math.sqrt(Math.max(0, 1 - d2));
        let light = -0.5 * nx - 0.62 * ny + 0.6 * nz;
        if (o.tex) light += (vnoise(x, y, o.tex, o.seed || 2) - 0.5) * 0.6;
        const t = clamp((light + 0.5) / 1.4, 0, 0.999);
        put(b, x, y, rampAt(ramp, t, x, y, o.dither != null ? o.dither : 0.6));
      }
    }
  }
  function mossTop(b, cx, cy, rx, ry, seed, cover = 0.55) {
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny > 1.05) continue;
        const n = vnoise(x, y, 2.4, seed) * 0.7 + hash2(x, y, seed + 1) * 0.3;
        if (ny > -0.1 + (n - 0.5) * 0.9 + (1 - cover)) continue;
        if (!(get(b, x, y) >>> 24)) continue;
        const light = -0.5 * nx - 0.62 * ny + 0.3;
        const t = clamp((light + 0.6) / 1.4 + (n - 0.5) * 0.7, 0, 0.999);
        put(b, x, y, rampAt(MOSS, t, x, y, 0.8));
      }
    }
  }
  function baseTufts(b, cx, cy, w, seed) {
    const rng = makeRng(seed);
    for (let i = 0; i < Math.max(3, Math.floor(w / 3)); i++) {
      const x = Math.floor(cx - w / 2 + rng.range(0, w)), y = Math.floor(cy + rng.range(-1, 1.5));
      put(b, x, y, TUFT[1]); put(b, x, y - 1, TUFT[2]);
      if (rng() < 0.6) put(b, x + (rng() < 0.5 ? -1 : 1), y - 1, TUFT[rng() < 0.5 ? 3 : 2]);
      if (rng() < 0.4) put(b, x, y - 2, TUFT[3]);
    }
  }
  // sombra suave no chão (pixels escuros semitransparentes)
  function groundShadow(b, cx, cy, rx, ry) {
    const sh = packRgba(20, 40, 16, 110);
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;
        if (!(get(b, x, y) >>> 24)) put(b, x, y, sh);
      }
    }
  }

  // paletas amostradas dos objetos do vídeo de referência
  const BUSH = ['#012a14', '#063a14', '#16680f', '#2f7a14', '#5a9a0a', '#85af08', '#a9c41c'].map(C);
  const STONE2 = ['#2e3322', '#4a4d34', '#6b6a48', '#8a8158', '#b5a370', '#d8c392'].map(C);
  const MOSS2 = ['#2f5212', '#4f7a0c', '#7e9e10', '#96b502', '#b3c41a'].map(C);
  const WOOD2 = ['#3d2c17', '#6a4a28', '#996a3a', '#c0924a', '#e2ac65'].map(C);
  // pedras por bioma: paleta, musgo e brasas
  const ROCK_STYLES = {
    moss: { pal: STONE2, moss: 0.4, base: true },
    gray: { pal: ['#2c2b29', '#46443f', '#64615a', '#858177', '#a9a598', '#cfcbbf'].map(C), moss: 0.18, base: true },
    basalt: { pal: ['#0e0b0b', '#1f1918', '#322827', '#4a3d39', '#66554e', '#86736a'].map(C), moss: 0, base: false },   // sem brasas: não confundir com a rocha vulcânica (explosiva)
    ruin: { pal: ['#23212a', '#35323f', '#4a4656', '#625e70', '#7e7a8c', '#a09cae'].map(C), moss: 0.3, base: true },
    marble: { pal: ['#7d776a', '#a39c8a', '#c2bba8', '#d8d2c0', '#ebe6d8', '#fbf8ef'].map(C), moss: 0, base: false },
    // (v0.32) gelo azulado, concreto quebrado e a pedra violeta do Vazio
    ice: { pal: ['#3a5068', '#55708c', '#7894b0', '#a2bcd2', '#cde0ee', '#f2f8fc'].map(C), moss: 0, base: false },
    concrete: { pal: ['#2a2d30', '#3e4247', '#555a60', '#6e747a', '#8a9096', '#a8aeb4'].map(C), moss: 0.15, base: true },
    voidstone: { pal: ['#120e1c', '#211a32', '#33294a', '#473a64', '#5e4f80', '#7e6ea2'].map(C), moss: 0, base: false },
  };
  const ROCK_BY_BIOME = { mountain: 'gray', volcano: 'basalt', ruins: 'ruin', sanctuary: 'marble', snow: 'ice', lab: 'concrete', core: 'basalt', paradise: 'marble', void: 'voidstone' };
  const opaque = (b, x, y) => (get(b, x, y) >>> 24) === 255;

  // massa de folhas: fundo bem escuro + folhinhas médias/claras (mais claras no alto à esquerda)
  function leafMass(b, cx, cy, rx, ry, seed) {
    for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry + 2); y++) {
      for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        const d2 = nx * nx + ny * ny;
        const bump = (vnoise(x, y, 2, seed) - 0.5) * 0.55 + (hash2(x, y, seed + 9) - 0.5) * 0.2;
        if (d2 > 1 + bump) continue;
        const nz = Math.sqrt(Math.max(0, 1 - d2));
        const light = -0.45 * nx - 0.7 * ny + 0.45 * nz;
        const v = vnoise(x, y, 1.5, seed + 3) * 0.6 + hash2(x, y, seed + 4) * 0.4 + light * 0.35 - 0.1;
        let c;
        if (v > 0.78) c = BUSH[light > 0.25 ? 6 : 5];
        else if (v > 0.62) c = BUSH[light > 0.1 ? 5 : 4];
        else if (v > 0.5) c = BUSH[3];
        else if (v > 0.4) c = BUSH[2];
        else c = BUSH[v > 0.28 ? 1 : 0];
        put(b, x, y, c);
      }
    }
  }
  // pedra facetada: cada faceta (célula) com um tom só, arestas escuras
  // (scale: tamanho das facetas; as pedras pequenas usam o padrão, a pedreira da vila usa facetas maiores)
  function stoneFacets(b, cx, cy, rx, ry, seed, pal = STONE2, glow = false, scale = 3.6) {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        const d2 = nx * nx + ny * ny;
        if (d2 > 1 + (hash2(x, y, seed) - 0.5) * 0.2) continue;
        const w = worley(x, y, scale, seed + 7);
        const fx = (x + 0.5 - w.ox - cx) / rx, fy = (y + 0.5 - w.oy - cy) / ry;
        const fz = Math.sqrt(Math.max(0, 1 - fx * fx - fy * fy));
        let t = (-0.55 * fx - 0.75 * fy + 0.45 * fz + (w.id - 0.5) * 0.45 + 0.68) / 1.5;
        if (w.d2 - w.d1 < 0.6) {
          t = Math.min(t, 0.14);
          if (glow && hash2(x >> 1, y >> 1, seed + 8) < 0.3) { put(b, x, y, C(w.d2 - w.d1 < 0.3 ? '#ffb13b' : '#e2521c')); continue; }
        }
        if (d2 > 0.75 && ny > 0.2) t -= 0.14;
        put(b, x, y, pal[clamp(Math.floor(t * pal.length), 0, pal.length - 1)]);
      }
    }
  }
  // musgo por cima do que já foi pintado (mais no alto; borda irregular)
  function mossPatch(b, cx, cy, rx, ry, seed, cover) {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        if (!opaque(b, x, y)) continue;
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        const d2 = nx * nx + ny * ny;
        if (d2 > 1.2) continue;
        const n = vnoise(x, y, 2.2, seed) * 0.7 + hash2(x, y, seed + 1) * 0.3;
        if (n + (0.5 - ny * 0.5) * 0.6 - d2 * 0.35 - 0.16 < 1 - cover) continue;
        const light = -0.5 * nx - 0.7 * ny + (n - 0.5);
        const h = hash2(x, y, seed + 2);
        put(b, x, y, h < 0.14 ? MOSS2[0] : light > 0.45 ? MOSS2[4] : light > 0.05 ? MOSS2[3] : light > -0.35 ? MOSS2[2] : MOSS2[1]);
      }
    }
  }
  // capim escuro com folhas claras na base dos objetos
  function darkBase(b, cx, cy, hw, seed) {
    const rng = makeRng(seed);
    const n = Math.floor(hw * 2.2);
    for (let i = 0; i < n; i++) {
      const x = Math.round(cx + rng.range(-hw, hw)), y = Math.round(cy + rng.range(-1, 1.6));
      const hgt = rng.int(1, 3);
      for (let j = 0; j < hgt; j++) put(b, x, y - j, j === hgt - 1 && rng() < 0.55 ? MOSS2[3] : j === 0 ? MOSS2[0] : MOSS2[1]);
    }
  }

  const propCache = new Map();
  // retorna { canvas, w, h, ax, ay } — (ax, ay) = ponto no chão do centro do objeto
  // biome (opcional): muda o material das pedras (basalto no vulcão, mármore no santuário...)
  function prop(type, variant, biome) {
    const isRock = type === 'rock' || type === 'bigRock';
    const rs = isRock ? ROCK_BY_BIOME[biome] || 'moss' : null;
    const key = type + '|' + variant + (rs && rs !== 'moss' ? '|' + rs : '');
    if (propCache.has(key)) return propCache.get(key);
    const seed = hashString(type + '|' + variant);
    const rng = makeRng(seed);
    let W = 24, H = 22, ax = 12, ay = 18;
    let b;
    switch (type) {
      case 'rock': case 'bigRock': {
        const big = type === 'bigRock';
        W = big ? 34 : 26; H = big ? 28 : 22; ax = W >> 1; ay = H - 4;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, W * 0.44, 3);
        const k = big ? 1.3 : 1;
        const RS2 = ROCK_STYLES[rs];
        stoneFacets(b, ax + 2 * k, ay - 9 * k, 6.5 * k, 5.5 * k, seed + 1, RS2.pal, RS2.glow);
        stoneFacets(b, ax - 3 * k, ay - 7 * k, 6.5 * k, 5.2 * k, seed + 2, RS2.pal, RS2.glow);
        stoneFacets(b, ax + 4 * k, ay - 4.5 * k, 5.5 * k, 4.2 * k, seed + 3, RS2.pal, RS2.glow);
        if (RS2.moss) mossPatch(b, ax, ay - 10 * k, 10 * k, 6 * k, seed + 4, RS2.moss * (variant % 3 === 2 && !big ? 0.65 : 1));
        if (RS2.base) darkBase(b, ax, ay - 1, W * 0.4, seed + 5);
        break;
      }
      case 'crate': {
        W = 21; H = 22; ax = 10; ay = 19;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 10, 2.6);
        const x0 = 2, x1 = 14, yF = 8, yB = 19;
        // tampa (vista de cima, deslocada para a direita)
        for (let y = yF - 4; y < yF; y++) {
          const sh = yF - y;
          for (let x = x0 + sh; x <= x1 + sh; x++) put(b, x, y, (x - sh - x0) % 4 === 3 ? WOOD2[2] : y === yF - 4 ? WOOD2[4] : WOOD2[3]);
        }
        // lado direito (na sombra)
        for (let x = x1 + 1; x <= x1 + 4; x++) {
          const off = x - x1;
          for (let y = yF - off; y <= yB - off; y++) put(b, x, y, y === yB - off || x === x1 + 4 ? WOOD2[0] : (y - yF) % 4 === 3 ? WOOD2[0] : WOOD2[1]);
        }
        // frente: tábuas, moldura, travessa diagonal e pregos
        for (let y = yF; y <= yB; y++) {
          for (let x = x0; x <= x1; x++) {
            const edge = x === x0 || x === x1 || y === yB || y === yF;
            const gap = (y - yF) % 4 === 0 && y !== yF;
            const hl = (y - yF) % 4 === 1;
            let c = edge ? WOOD2[1] : gap ? WOOD2[0] : hl ? WOOD2[3] : WOOD2[2];
            if (!edge && !gap && hash2(x, y, seed) < 0.12) c = WOOD2[hl ? 2 : 1];
            put(b, x, y, c);
          }
        }
        for (let i = 0; i <= 10; i++) {
          const x = x0 + 1 + i, y = yB - 1 - Math.round(i * 0.9);
          put(b, x, y, WOOD2[4]); put(b, x, y + 1, WOOD2[1]);
        }
        for (const [x, y] of [[x0 + 1, yF + 1], [x1 - 1, yF + 1], [x0 + 1, yB - 1], [x1 - 1, yB - 1]]) put(b, x, y, WOOD2[0]);
        // musgo por cima e escorrendo
        mossPatch(b, ax - 1, yF - 2, 9, 5, seed + 3, 0.45);
        for (let i = 0; i < 4; i++) {
          const x = x0 + 1 + rng.int(0, x1 - x0 - 2), len = rng.int(2, 5);
          for (let j = 0; j < len; j++) put(b, x, yF + j, MOSS2[j === len - 1 ? 1 : rng() < 0.5 ? 3 : 2]);
        }
        darkBase(b, ax + 1, ay, 9, seed + 7);
        break;
      }
      case 'bush': case 'reeds': {
        if (type === 'reeds') {
          W = 18; H = 22; ax = 9; ay = 20;
          b = buf(W, H);
          groundShadow(b, ax, ay, 7, 2);
          for (let i = 0; i < 7; i++) {
            const x = 2 + i * 2 + (rng() < 0.5 ? 0 : 1), top = rng.int(4, 10);
            for (let y = ay; y > top; y--) put(b, x + Math.round((ay - y) * (i - 3) * 0.03), y, LEAF[y < top + 4 ? 4 : y > ay - 3 ? 1 : 2 + (i % 2)]);
            if (i % 2 === 0) for (let j = 0; j < 4; j++) put(b, x + Math.round((ay - top) * (i - 3) * 0.03), top + j, WOOD[j === 0 ? 3 : 1]);
          }
          baseTufts(b, ax, ay, 14, seed + 7);
          break;
        }
        W = 26; H = 22; ax = 13; ay = 19;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 12, 3);
        leafMass(b, ax, ay - 8, 11, 8.5, seed);
        if (variant === 1) { // olhinhos no arbusto (como no vídeo), olhando para o centro
          const dk = BUSH[0];
          for (const [ex, dir] of [[ax - 5, 1], [ax + 4, -1]]) {
            const ey = ay - 5;
            put(b, ex, ey, C(dir > 0 ? '#e0701a' : '#f4f0e0')); put(b, ex + 1, ey, C(dir > 0 ? '#f4f0e0' : '#e0701a'));
            put(b, ex - 1, ey, dk); put(b, ex + 2, ey, dk); put(b, ex, ey + 1, dk); put(b, ex + 1, ey + 1, dk); put(b, ex, ey - 1, dk); put(b, ex + 1, ey - 1, dk);
          }
        } else if (variant === 2) {
          for (let i = 0; i < 6; i++) { const x = ax - 7 + rng.int(0, 14), y = ay - 13 + rng.int(0, 8); put(b, x, y, C('#e0445a')); put(b, x, y + 1, C('#8a1830')); }
        }
        break;
      }
      case 'crystal': {
        W = 16; H = 20; ax = 8; ay = 17;
        b = buf(W, H);
        groundShadow(b, ax, ay, 6, 2);
        const shard = (bx, by, h, w, lean) => {
          for (let y = 0; y < h; y++) {
            const ww = Math.max(1, Math.round(w * (1 - y / h * 0.85)));
            for (let x = 0; x < ww; x++) {
              const px = bx + Math.round(lean * y) + x - (ww >> 1), py = by - y;
              const edgeR = x === ww - 1 && ww > 2;
              const t = edgeR ? 0.15 : x < ww / 2 ? 0.72 : 0.42;
              put(b, px, py, CRYST[clamp(Math.floor(t * 5 + (y / h) * 0.9), 1, 4)]);
            }
          }
          put(b, bx + Math.round(lean * (h - 2)), by - h + 2, CRYST[5]);
        };
        darkBase(b, ax, ay, 6, seed + 7);
        shard(ax - 3, ay - 1, 8, 4, -0.3);
        shard(ax + 3, ay - 1, 7, 4, 0.32);
        shard(ax, ay, 13, 5, 0);
        put(b, ax - 1, ay - 8, CRYST[5]); put(b, ax - 1, ay - 7, CRYST[4]); put(b, ax - 1, ay - 3, CRYST[4]);
        darkBase(b, ax, ay + 1, 7, seed + 8);
        break;
      }
      case 'fruit': {
        W = 16; H = 15; ax = 8; ay = 13;
        b = buf(W, H);
        groundShadow(b, ax, ay, 6.5, 2);
        dome(b, ax, ay - 4, 6, 4.4, PUMP, { dither: 0.3 });
        for (const x of [ax - 3, ax, ax + 3]) for (let y = ay - 7; y <= ay - 1; y++) if (get(b, x, y) >>> 24) put(b, x, y, PUMP[1]);
        put(b, ax, ay - 9, WOOD[1]); put(b, ax, ay - 10, WOOD[2]); put(b, ax + 1, ay - 10, LEAF[3]);
        for (const [x, y] of [[ax - 2, ay - 9], [ax + 2, ay - 9], [ax + 3, ay - 8], [ax - 3, ay - 8]]) put(b, x, y, LEAF[rng() < 0.5 ? 3 : 2]);
        baseTufts(b, ax, ay, 12, seed + 7);
        break;
      }
      case 'mushroom': {
        W = 14; H = 14; ax = 7; ay = 12;
        b = buf(W, H);
        groundShadow(b, ax, ay, 5, 1.6);
        for (let y = ay - 5; y <= ay; y++) { put(b, ax, y, MARBLE[3]); put(b, ax - 1, y, MARBLE[2]); }
        dome(b, ax, ay - 7, 5.2, 3.4, GLOWSH, { dither: 0.3 });
        put(b, ax - 2, ay - 8, GLOWSH[4]); put(b, ax + 2, ay - 9, GLOWSH[4]);
        baseTufts(b, ax, ay, 8, seed + 7);
        break;
      }
      case 'tombstone': {
        W = 16; H = 22; ax = 8; ay = 19;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 7, 2.2);
        for (let y = 5; y <= ay; y++) for (let x = 2; x <= 13; x++) {
          const top = y < 9 ? Math.abs(x - 7.5) > Math.sqrt(Math.max(0, 30 - (9 - y) * (9 - y) * 1.6)) : false;
          if (top) continue;
          const t = x < 4 ? 0.85 : x > 11 ? 0.2 : 0.55 + (hash2(x, y, seed) - 0.5) * 0.3;
          put(b, x, y, rampAt(TOMB, t, x, y, 0.4));
        }
        for (let y = 9; y <= 15; y++) put(b, 7, y, TOMB[0]);
        for (let x = 5; x <= 9; x++) put(b, x, 11, TOMB[0]);
        if (variant % 2) mossTop(b, 8, 16, 7, 5, seed + 3, 0.35);
        baseTufts(b, ax, ay, 12, seed + 7);
        break;
      }
      case 'pillar': {
        W = 18; H = 32; ax = 9; ay = 29;
        b = buf(W, H);
        groundShadow(b, ax + 2, ay, 8, 2.4);
        const broken = variant === 3;
        const top = broken ? 11 : 4;
        for (let y = top; y <= ay; y++) for (let x = 4; x <= 13; x++) {
          const fl = (x - 4) % 3 === 2;
          const t = x < 6 ? 0.9 : x > 11 ? 0.25 : fl ? 0.35 : 0.65;
          if (broken && y < top + 2 && hash2(x, y, seed) < 0.5) continue;
          put(b, x, y, rampAt(MARBLE, t, x, y, 0.3));
        }
        for (let x = 2; x <= 15; x++) { put(b, x, ay, MARBLE[1]); put(b, x, ay - 1, MARBLE[2]); put(b, x, ay - 2, MARBLE[3]); }
        if (!broken) for (let x = 2; x <= 15; x++) { put(b, x, top - 1, MARBLE[4]); put(b, x, top, MARBLE[3]); put(b, x, top + 1, MARBLE[1]); }
        break;
      }
      case 'wall': {
        // bloco da Muralha (habilidade): pedra talhada, brotando do chão
        W = 18; H = 22; ax = 9; ay = 19;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 8, 2.2);
        for (let y = 6; y <= ay; y++) for (let x = 2; x <= 15; x++) {
          if (y < 8 && (x < 3 + (8 - y) || x > 14 - (8 - y))) continue;
          const joint = (y - 6) % 5 === 4 || ((x + (Math.floor((y - 6) / 5) % 2) * 3) % 6 === 0);
          const t = x < 5 ? 0.85 : x > 12 ? 0.2 : 0.55 + (hash2(x, y, seed) - 0.5) * 0.25;
          put(b, x, y, joint ? STONE[0] : rampAt(STONE, t, x, y, 0.3));
        }
        for (let i = 0; i < 5; i++) put(b, 3 + rng.int(0, 11), ay - rng.int(0, 1), STONE[0]);
        break;
      }
      case 'volcanic': {
        W = 20; H = 18; ax = 10; ay = 15;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 9, 2.2);
        dome(b, ax, ay - 5, 8, 6, BASALT, { rough: 0.3, tex: 2.5, seed });
        let x = ax - 5, y = ay - 7;
        for (let i = 0; i < 10; i++) { put(b, x, y, C(i % 3 === 1 ? '#ffd84a' : '#ff8a3d')); x += 1; y += rng() < 0.5 ? 1 : (rng() < 0.5 ? -1 : 0); }
        put(b, ax + 2, ay - 9, C('#ffb13b'));
        break;
      }
      case 'rod': {
        W = 12; H = 30; ax = 6; ay = 27;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 5, 1.8);
        for (let y = ay - 3; y <= ay; y++) for (let x = 2; x <= 9; x++) put(b, x, y, rampAt(STONE, x < 4 ? 0.8 : 0.4, x, y, 0.3));
        for (let y = 4; y < ay - 3; y++) { put(b, ax - 1, y, METAL[3]); put(b, ax, y, METAL[2]); put(b, ax + 1, y, METAL[1]); }
        for (const [dx, dy] of [[0, 0], [-1, 1], [0, 1], [1, 1], [0, 2]]) put(b, ax + dx, 1 + dy, C(dy === 0 ? '#fff6c2' : '#ffd43b'));
        break;
      }
      // ---------- (v0.14) objetos novos ----------
      case 'totem': {
        // poste de pedra com a gema do elemento (variante = elemento: água, eletricidade, fogo, terra)
        W = 14; H = 28; ax = 7; ay = 25;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 6, 2);
        for (let y = 8; y <= ay; y++) for (let x = 3; x <= 10; x++) {
          const t = x < 5 ? 0.8 : x > 8 ? 0.2 : 0.5 + (hash2(x, y, seed) - 0.5) * 0.3;
          put(b, x, y, (y - 8) % 6 === 5 ? STONE[0] : rampAt(STONE, t, x, y, 0.3));
        }
        const GEM = [['#1f4f96', '#4aa8ff', '#a9dcff'], ['#a37a00', '#ffd43b', '#fff3a6'], ['#9c2a0c', '#ff6b35', '#ffc27a'], ['#5e3d1f', '#b5835a', '#e0bf8f']][variant % 4].map(C);
        for (let y = 2; y <= 8; y++) { const w = y < 5 ? y - 1 : 9 - y; for (let x = -w; x <= w; x++) put(b, ax + x, y, GEM[x < 0 ? 2 : x > 0 ? 0 : 1]); }
        put(b, ax - 1, 4, GEM[2]);
        for (const [x, y] of [[ax - 2, 13], [ax + 1, 16], [ax - 1, 19]]) { put(b, x, y, GEM[1]); put(b, x + 1, y, GEM[1]); }
        baseTufts(b, ax, ay, 9, seed + 7);
        break;
      }
      case 'lowWall': {
        // mureta: blocos baixos de pedra (dá para passar por cima; bloqueia os tiros)
        W = 30; H = 14; ax = 15; ay = 11;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 14, 2.4);
        for (let y = 3; y <= ay; y++) for (let x = 1; x <= 28; x++) {
          const row = y < 7 ? 0 : 1, joint = y === 7 || (x + row * 4) % 8 === 0;
          const t = y < 5 ? 0.85 : y > 9 ? 0.25 : 0.55 + (hash2(x, y, seed) - 0.5) * 0.25;
          put(b, x, y, joint ? STONE[1] : rampAt(STONE, t, x, y, 0.3));
        }
        if (variant % 2) mossTop(b, 12, 5, 9, 3, seed + 3, 0.5);
        baseTufts(b, ax, ay, 26, seed + 7);
        break;
      }
      case 'barricade': {
        // estacas de madeira cruzadas e amarradas
        W = 26; H = 22; ax = 13; ay = 19;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 12, 2.4);
        const pole = (x0, y0, x1, y1) => {
          const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
          for (let i = 0; i <= n; i++) {
            const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
            put(b, x, y, WOOD2[3]); put(b, x + 1, y, WOOD2[2]); put(b, x, y + 1, WOOD2[1]);
          }
          put(b, x1, y1, WOOD2[4]);
        };
        pole(3, ay - 1, 11, 3); pole(22, ay - 1, 14, 3); pole(6, ay - 1, 20, 6); pole(19, ay - 1, 5, 6);
        for (let x = 2; x <= 23; x++) { put(b, x, 12, WOOD2[1]); put(b, x, 13, WOOD2[2]); }
        for (const x of [7, 13, 18]) { put(b, x, 11, C('#d8c088')); put(b, x, 14, C('#d8c088')); }
        baseTufts(b, ax, ay, 20, seed + 7);
        break;
      }
      case 'sandbags': {
        W = 28; H = 18; ax = 14; ay = 15;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 13, 2.4);
        const SAND = ['#5a4a2a', '#8a7448', '#b09a68', '#d0bc88', '#ece0b8'].map(C);
        for (const [cx, cy] of [[6, 12], [14, 12.5], [22, 12], [10, 7.5], [18, 7.5]]) {
          dome(b, cx, cy, 5.2, 3, SAND, { dither: 0.3 });
          put(b, Math.round(cx - 4), Math.round(cy), SAND[0]); put(b, Math.round(cx + 4), Math.round(cy), SAND[0]);
        }
        break;
      }
      case 'waterBarrel': case 'oilBarrel': case 'powderKeg': {
        W = 16; H = 20; ax = 8; ay = 17;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 7, 2);
        const band = type === 'powderKeg' ? C('#c0302a') : METAL[1];
        const wood = type === 'oilBarrel' ? ['#1c1820', '#2e2834', '#443c4c', '#5c5266', '#7a6e86'].map(C) : WOOD2;
        for (let y = 4; y <= ay - 1; y++) {
          const bulge = Math.round(Math.sin((y - 4) / (ay - 5) * Math.PI) * 1.2);
          for (let x = 3 - bulge; x <= 12 + bulge; x++) {
            const t = x < 5 ? 0.3 : x > 10 ? 0.15 : x < 8 ? 0.8 : 0.55;
            let c = (x - 3) % 3 === 2 ? wood[1] : rampAt(wood, t, x, y, 0.2);
            if (y === 6 || y === ay - 3) c = band;
            put(b, x, y, c);
          }
        }
        // tampa
        for (let x = 4; x <= 11; x++) { put(b, x, 3, wood[3]); put(b, x, 2, wood[4]); }
        if (type === 'waterBarrel') { for (let x = 5; x <= 10; x++) put(b, x, 2, C(x < 8 ? '#a9dcff' : '#4aa8ff')); put(b, 12, 9, C('#4aa8ff')); put(b, 12, 10, C('#a9dcff')); }
        else if (type === 'oilBarrel') { for (const [x, y] of [[6, 9], [7, 9], [9, 12], [10, 12]]) put(b, x, y, C(x % 2 ? '#8a6ad8' : '#4ad8c0')); }
        else {
          // pólvora: faixa vermelha, caveira e pavio
          for (const [x, y] of [[7, 10], [8, 10], [9, 10], [7, 11], [9, 11], [8, 12]]) put(b, x, y, C('#f4ecd8'));
          put(b, 8, 11, C('#241818'));
          put(b, 9, 1, C('#5a3a20')); put(b, 10, 0, C('#ffd84a'));
        }
        break;
      }
      case 'unstableCrystal': {
        W = 16; H = 22; ax = 8; ay = 19;
        b = buf(W, H);
        groundShadow(b, ax, ay, 6, 2);
        const UC = ['#3a1040', '#7a2090', '#c050e0', '#f0a0ff', '#fff0ff'].map(C);
        const shard = (bx, by, h, w, lean) => {
          for (let y = 0; y < h; y++) {
            const ww = Math.max(1, Math.round(w * (1 - y / h * 0.8)));
            for (let x = 0; x < ww; x++) put(b, bx + Math.round(lean * y) + x - (ww >> 1), by - y, UC[clamp(x < ww / 2 ? 3 : 2, 0, 4) - (x === ww - 1 && ww > 2 ? 1 : 0)]);
          }
        };
        shard(ax - 3, ay - 1, 9, 4, -0.35); shard(ax + 3, ay - 1, 8, 4, 0.35); shard(ax, ay, 15, 5, 0);
        // rachaduras que brilham (instável)
        for (const [x, y] of [[ax, ay - 12], [ax - 1, ay - 10], [ax, ay - 8], [ax + 1, ay - 6], [ax - 3, ay - 5], [ax + 3, ay - 4]]) put(b, x, y, C('#ffe45c'));
        put(b, ax - 1, ay - 13, UC[4]);
        darkBase(b, ax, ay + 1, 6, seed + 8);
        break;
      }
      case 'termiteMound': {
        W = 22; H = 28; ax = 11; ay = 25;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 10, 2.4);
        const TER = ['#3a2616', '#5a3c22', '#7e5a34', '#a07a4a', '#c49e6a'].map(C);
        for (let y = 3; y <= ay; y++) {
          const w = Math.round(2 + (y - 3) / (ay - 3) * 7 + Math.sin(y * 0.9 + seed) * 0.8);
          for (let x = -w; x <= w; x++) {
            const t = x < -w * 0.4 ? 0.8 : x > w * 0.5 ? 0.2 : 0.55 + (vnoise(x + 20, y, 2.2, seed) - 0.5) * 0.5;
            put(b, ax + x, y, rampAt(TER, t, ax + x, y, 0.5));
          }
        }
        for (const [x, y] of [[ax - 2, 10], [ax + 3, 15], [ax - 4, 19], [ax + 1, 21]]) { put(b, x, y, TER[0]); put(b, x + 1, y, TER[0]); }
        baseTufts(b, ax, ay, 16, seed + 7);
        break;
      }
      case 'hive': {
        // colmeia num toco
        W = 16; H = 22; ax = 8; ay = 19;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 6, 2);
        for (let y = ay - 5; y <= ay; y++) for (let x = 4; x <= 11; x++) put(b, x, y, rampAt(WOOD, x < 6 ? 0.8 : x > 9 ? 0.2 : 0.5, x, y, 0.3));
        const HON = ['#5a3a08', '#8a5a10', '#c08a1a', '#e8b23a', '#ffe08a'].map(C);
        dome(b, ax, ay - 11, 5.5, 6.5, HON, { dither: 0.2 });
        for (let y = ay - 16; y <= ay - 6; y += 3) for (let x = ax - 5; x <= ax + 5; x++) if (get(b, x, y) >>> 24) put(b, x, y, HON[1]);
        put(b, ax, ay - 9, C('#241808')); put(b, ax + 1, ay - 9, C('#241808'));
        for (const [x, y] of [[2, 5], [13, 3], [12, 8]]) { put(b, x, y, C('#ffd84a')); put(b, x + 1, y, C('#241808')); }
        break;
      }
      case 'sacredUrn': {
        W = 16; H = 22; ax = 8; ay = 19;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 6, 2);
        const URN = ['#5a2a14', '#8a4420', '#b8642c', '#e0944a', '#f6c27a'].map(C);
        dome(b, ax, ay - 6, 5.5, 6, URN, { dither: 0.25 });
        for (let y = ay - 15; y <= ay - 11; y++) for (let x = ax - 2; x <= ax + 2; x++) put(b, x, y, rampAt(URN, x < ax ? 0.8 : 0.4, x, y, 0.3));
        for (let x = ax - 3; x <= ax + 3; x++) put(b, x, ay - 16, URN[4]);
        for (let x = ax - 5; x <= ax + 5; x++) if (get(b, x, ay - 7) >>> 24) put(b, x, ay - 7, C('#ffd45a'));
        put(b, ax, ay - 9, C('#fff6c2')); put(b, ax, ay - 5, C('#fff6c2'));
        break;
      }
      case 'geyser': {
        // anel de pedras com água borbulhando no meio (jorra de tempos em tempos)
        W = 26; H = 14; ax = 13; ay = 8;
        b = buf(W, H);
        for (let y = 2; y <= 13; y++) for (let x = 1; x <= 24; x++) {
          const nx = (x + 0.5 - 13) / 11.5, ny = (y + 0.5 - 8) / 5.5, d2 = nx * nx + ny * ny;
          if (d2 > 1) continue;
          if (d2 > 0.45) put(b, x, y, rampAt(STONE, 0.3 + (1 - ny) * 0.3 + (hash2(x, y, seed) - 0.5) * 0.3, x, y, 0.4));
          else put(b, x, y, C(d2 < 0.15 ? '#eaffff' : d2 < 0.3 ? '#7fd8e8' : '#3a8aa0'));
        }
        break;
      }
      case 'sporeShroom': {
        W = 20; H = 22; ax = 10; ay = 19;
        b = buf(W, H);
        groundShadow(b, ax, ay, 7, 2);
        for (let y = ay - 7; y <= ay; y++) for (let x = ax - 2; x <= ax + 1; x++) put(b, x, y, MARBLE[x < ax ? 3 : 2]);
        const SPO = ['#2a1038', '#4a2060', '#7a3a90', '#a860c0', '#d8a0ea'].map(C);
        dome(b, ax, ay - 10, 8, 5.2, SPO, { dither: 0.3 });
        for (const [x, y] of [[ax - 4, ay - 12], [ax + 2, ay - 13], [ax + 5, ay - 10], [ax - 1, ay - 9]]) { put(b, x, y, C('#f4ecff')); put(b, x + 1, y, C('#e0d0f0')); }
        baseTufts(b, ax, ay, 10, seed + 7);
        break;
      }
      case 'crackedPillar': {
        W = 18; H = 32; ax = 9; ay = 29;
        b = buf(W, H);
        groundShadow(b, ax + 2, ay, 8, 2.4);
        for (let y = 5; y <= ay; y++) for (let x = 4; x <= 13; x++) {
          const fl = (x - 4) % 3 === 2;
          put(b, x, y, rampAt(MARBLE, x < 6 ? 0.9 : x > 11 ? 0.25 : fl ? 0.35 : 0.65, x, y, 0.3));
        }
        for (let x = 2; x <= 15; x++) { put(b, x, ay, MARBLE[1]); put(b, x, ay - 1, MARBLE[2]); put(b, x, 4, MARBLE[3]); }
        // rachadura em zigue-zague de cima a baixo
        let cx = 8;
        for (let y = 5; y <= ay - 2; y++) { cx += y % 3 === 0 ? 1 : y % 3 === 1 ? -1 : 0; put(b, cx, y, C('#3a3630')); if (y % 4 === 0) put(b, cx + 1, y, C('#5a5448')); }
        for (const [x, y] of [[3, ay - 1], [14, ay - 2], [15, ay]]) put(b, x, y, MARBLE[3]);
        break;
      }
      case 'thornBush': {
        W = 26; H = 22; ax = 13; ay = 19;
        b = buf(W, H);
        groundShadow(b, ax + 1, ay, 12, 3);
        leafMass(b, ax, ay - 8, 11, 8.5, seed);
        // escurece e põe espinhos claros
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (!(get(b, x, y) >>> 24) || hash2(x, y, seed + 3) > 0.14) continue;
          put(b, x, y, hash2(x, y, seed + 4) < 0.5 ? C('#e8e0c0') : C('#2a1c10'));
        }
        for (let i = 0; i < 5; i++) { const x = ax - 8 + rng.int(0, 16), y = ay - 13 + rng.int(0, 8); put(b, x, y, C('#b01c3a')); }
        break;
      }
      default: {
        b = buf(W, H);
        dome(b, ax, ay - 6, 8, 6, STONE);
      }
    }
    const canvas = toCanvas(b);
    const out = { canvas, w: W, h: H, ax, ay, flash: null };
    propCache.set(key, out);
    return out;
  }

  // =============================================================
  // Zonas (água, lama, lava, campo elétrico, fonte)
  // =============================================================
  const ZSTYLE = {
    water: { base: '#639a8a', dark: '#417261', deep: '#284d39', light: '#afcba8', rim: '#3a5a2e' },
    mud: { base: '#6b5033', dark: '#553f28', deep: '#3a2a1a', light: '#8a6a45', rim: '#3a2e1c' },
    lava: { base: '#e2521c', dark: '#b8380f', deep: '#6e1e08', light: '#ffd84a', rim: '#2a1a14' },
    storm: { base: '#4a4a7a', dark: '#3a3a66', deep: '#262646', light: '#ffe45c', rim: '#23233a' },
    spring: { base: '#7fd8e8', dark: '#5ab8cc', deep: '#3a8aa0', light: '#eaffff', rim: '#8a9a7a' },
    // (v0.14) chão em chamas, óleo, areia e buraco
    fireGround: { base: '#4a2a1c', dark: '#34201a', deep: '#1c1210', light: '#ff9a3a', rim: '#2a1a14' },
    oil: { base: '#2a2432', dark: '#1c1822', deep: '#110e16', light: '#8a6ad8', rim: '#15121a' },
    sand: { base: '#c8b07a', dark: '#a8905e', deep: '#7e6a44', light: '#e8d8a8', rim: '#6e5c3a' },
    pit: { base: '#1c140e', dark: '#140e0a', deep: '#0a0706', light: '#3a2a1c', rim: '#6a4e30' },
  };
  function zoneStyleOf(z) {
    let t;
    if (z.style === 'quicksand') t = 'mud';
    else if (z.owner) t = z.ground === 'fire' ? 'fireGround' : ({ water: 'water', fire: 'lava', electric: 'storm', earth: 'mud' })[z.element];
    else t = ({ puddle: 'water', flames: 'fireGround' })[z.type] || z.type;
    return { key: t, st: ZSTYLE[t] || ZSTYLE.water };
  }
  // pinta a zona uma vez (a animação dos reflexos é feita pelo renderizador).
  // Estilo da referência: lóbulos em "degraus" (borda de cima escura e irregular em cada
  // lóbulo da frente), ondinhas em traços horizontais e contorno escuro translúcido.
  function zoneCanvas(z) {
    if (z._art) return z._art;
    const { key, st } = zoneStyleOf(z);
    const R = Math.ceil(z.r * RS * 1.4) + 4;
    const W = R * 2;
    const b = buf(W, W);
    const blobs = z.blobs.map((bl) => ({ x: (bl.x - z.x) * RS + R, y: (bl.y - z.y) * RS + R, r: bl.r * RS }));
    // lóbulo da frente em cada pixel (o de centro mais baixo); -1 = fora
    const front = new Int8Array(W * W).fill(-1);
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        let best = -1, by = -1e9;
        for (let i = 0; i < blobs.length; i++) {
          const bl = blobs[i], dx = x + 0.5 - bl.x, dy = y + 0.5 - bl.y;
          if (dx * dx + dy * dy <= bl.r * bl.r && bl.y > by) { by = bl.y; best = i; }
        }
        front[y * W + x] = best;
      }
    }
    const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < W ? front[y * W + x] : -1);
    const m = new Uint8Array(W * W);
    for (let k = 0; k < W * W; k++) m[k] = front[k] >= 0 ? 1 : 0;
    const base = C(st.base), dark = C(st.dark), deep = C(st.deep), light = C(st.light);
    const [rr, rg, rb] = hexToRgb(st.rim);
    const rim = packRgba(rr, rg, rb, 170);
    const sd = z.seed % 991;
    const shallow = key === 'water' || key === 'spring';
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const f = at(x, y);
        if (f < 0) {
          if (at(x, y - 1) >= 0 || at(x + 1, y) >= 0 || at(x - 1, y) >= 0 || at(x, y + 1) >= 0) put(b, x, y, rim);
          continue;
        }
        // degrau no topo de cada lóbulo da frente: 1-3 px, com "dentes" irregulares
        const band = 1 + (hash2(x, 0, sd + 1) < 0.4 ? 1 : 0) + (hash2(x >> 1, 1, sd + 2) < 0.22 ? 1 : 0);
        let edge = 0;
        for (let j = 1; j <= band; j++) if (at(x, y - j) !== f) { edge = j; break; }
        let c = base;
        if (edge === 1) c = deep;
        else if (edge > 1) c = dark;
        else if (at(x, y + 1) < 0) c = shallow ? light : dark;    // beirada de baixo
        else {
          // ondinhas: traços horizontais de 2 a 4 px
          const sx = x + ((y * 3) % 4), seg = sx >> 2, pos = sx & 3;
          const len = 2 + Math.floor(hash2(seg, y, sd + 5) * 3);
          const h = hash2(seg, y, sd + 3);
          if (pos < len && h < 0.2) c = dark;
          else if (pos < len && h > 0.91) c = light;
          else if (vnoise(x, y, 3.2, sd + 4) < 0.13) c = dark;
          if (key === 'lava' && vnoise(x, y, 3, sd + 6) > 0.7) c = light;
          if ((key === 'mud' || key === 'storm' || key === 'sand') && vnoise(x, y, 2.4, sd + 7) > 0.8) c = light;
          if (key === 'fireGround' && vnoise(x, y, 2.2, sd + 6) > 0.74) c = hash2(x, y, sd + 9) < 0.5 ? light : C('#ffd84a');
          if (key === 'oil' && vnoise(x, y, 3.4, sd + 6) > 0.8) c = hash2(x, y, sd + 9) < 0.5 ? light : C('#4ad8c0');
        }
        put(b, x, y, c);
      }
    }
    z._art = { canvas: toCanvas(b), R, st, key, mask: m, W };
    return z._art;
  }

  // =============================================================
  // Ladrilho de chão para os retratos da interface: grama em manchas,
  // sombra salpicada no alto, terreiro de terra sob o monstro e tufos.
  // =============================================================
  const tileCache = new Map();
  function groundTile(w, h, seed = 1) {
    const key = w + 'x' + h + '|' + seed;
    if (tileCache.has(key)) return tileCache.get(key);
    const P = PAL.forest;
    const GR = smoothRamp(P.grass, 9), SH = smoothRamp(P.shade, 9), PA = smoothRamp(P.patch, 5);
    const MIX = mixHex(P.grass[P.grass.length - 1], P.patch[1], 0.55);
    const b = buf(w, h);
    const rng = makeRng(seed);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const g = (fbm(x, y, 15, seed + 1) - 0.5) * 1.0 + (vnoise(x, y, 3.1, seed + 2) - 0.5) * 0.85 + (hash2(x, y, seed + 3) - 0.5) * 0.2;
        const s = 1 - y / (h * 0.42) + (vnoise(x, y, 4, seed + 6) - 0.5) * 0.55;
        const dx = (x + 0.5 - w / 2) / (w * 0.4), dy = (y + 0.5 - h * 0.86) / (h * 0.15);
        const dirt = 1 - (dx * dx + dy * dy) + (vnoise(x, y, 2.5, seed + 9) - 0.5) * 0.6;
        let c;
        if (dirt > 0.12) c = PA[clamp(Math.floor(2.6 + (vnoise(x, y, 2.3, seed + 11) - 0.5) * 2.6), 0, 4)];
        else if (dirt > 0 && hash2(x, y, seed + 12) < 0.5) c = MIX;
        else if (s > 0.3) c = SH[clamp(Math.round(6.4 + g * 3 - (s - 0.3) * 4), 0, 8)];
        else c = GR[clamp(Math.round(4.2 + g * 8), 0, 8)];
        b.px[y * w + x] = c;
      }
    }
    const TF = P.tuft.map(C), TFS = P.tuft.map((hx, i) => mixHex(hx, P.shade[1], i === 3 ? 0.55 : 0.4));
    const n = Math.max(3, Math.floor((w * h) / 80));
    for (let i = 0; i < n; i++) {
      const x = rng.int(0, w - 5), y = rng.int(2, h - 1);
      drawTuft(b, x, y, y < h * 0.4 ? TFS : TF, rng);
    }
    const c = toCanvas(b);
    tileCache.set(key, c);
    if (tileCache.size > 80) tileCache.delete(tileCache.keys().next().value);
    return c;
  }

  // =============================================================
  // Treinadores (renderizados pela Forja, com contorno preto)
  // =============================================================
  const trainerCache = new Map();
  // Proporção "chibi" (cabeça grande com boné, corpo pequeno), como os treinadores da referência.
  function trainer(seed, isPlayer, yaw) {
    const key = (isPlayer ? 'P' : 'N') + seed + '|' + yaw;
    if (trainerCache.has(key)) return trainerCache.get(key);
    const rng = makeRng(seed + 99);
    const s = 1;
    const E = (x, y, z, rx, ry, rz, m, o) => Forge.ell(x * s, y * s, z * s, rx * s, ry * s, rz * s, m, Object.assign({ k: 0.9 * s }, o || {}));
    const Cn = (ax, ay, az, bx, by, bz, r1, r2, m, o) => Forge.cone(ax * s, ay * s, az * s, bx * s, by * s, bz * s, r1 * s, r2 * s, m, Object.assign({ k: 0.8 * s }, o || {}));
    const skinH = rng.pick([[28, 0.55, 0.74], [24, 0.45, 0.58], [20, 0.45, 0.42]]);
    const shirt = isPlayer ? [4, 0.62, 0.45] : [rng.range(0, 360), 0.5, 0.48];
    const hat = isPlayer ? [0, 0, 0.93] : [rng.range(0, 360), 0.55, 0.45];
    const band = isPlayer ? [168, 0.55, 0.45] : [rng.range(0, 360), 0.45, 0.8];
    const hair = isPlayer ? [220, 0.25, 0.14] : rng.pick([[25, 0.4, 0.2], [30, 0.5, 0.35], [40, 0.2, 0.75], [15, 0.6, 0.35], [220, 0.25, 0.14]]);
    const mats = [
      Forge.ramp(...skinH), Forge.ramp(...shirt), Forge.ramp(220, 0.25, 0.22), Forge.ramp(...hat), Forge.ramp(...hair), Forge.ramp(0, 0, 0.14), Forge.ramp(...band),
    ];
    const prims = [];
    for (const sd of [1, -1]) {
      prims.push(Cn(sd * 1.2, 4.6, 0, sd * 1.3, 1.2, 0, 1.2, 1.1, 2, { g: sd > 0 ? 1 : 2 }));          // pernas
      prims.push(E(sd * 1.3, 0.8, 0.5, 1.3, 0.9, 1.7, 5, { g: sd > 0 ? 1 : 2 }));                     // sapatos
      prims.push(Cn(sd * 2.7, 8.8, 0, sd * 3.3, 5.4, 0.8, 1, 0.9, 1, { g: sd > 0 ? 3 : 4 }));         // braços
      prims.push(E(sd * 3.4, 5, 0.9, 1, 1, 1, 0, { g: sd > 0 ? 3 : 4 }));                              // mãos
    }
    prims.push(E(0, 7.2, 0, 3.1, 3.1, 2.4, 1, { g: 0 }));                  // tronco
    prims.push(E(0, 12.8, 0.6, 4.4, 4.1, 4.0, 0, { g: 5 }));              // cabeça
    prims.push(E(0, 14, -1.6, 4.6, 3.6, 3.4, 4, { g: 5 }));               // cabelo (atrás e dos lados)
    prims.push(E(0, 16.6, -0.4, 4.6, 2.4, 4.3, 3, { g: 6 }));             // copa do boné
    prims.push(E(0, 16.9, 2, 3.1, 1.5, 2.2, 6, { g: 6, k: 0.5 }));        // faixa/frente do boné
    prims.push(E(0, 15.7, 3.7, 3.5, 0.55, 1.8, 3, { g: 6, k: 0.4 }));     // aba
    const K = packRgba(22, 16, 30, 255);
    const eye = () => ({ w: 1, h: 2, px: [K, K] });
    const decals = [1, -1].map((sd) => ({ x: sd * 1.5 * s, y: 12.4 * s, z: 4.4 * s, nx: sd * 0.32, ny: 0.05, nz: 0.95, pattern: eye }));
    const r = Forge.render({ prims, mats, decals }, yaw);
    const out = { canvas: Forge.toCanvas(r), w: r.w, h: r.h, ax: r.ax, ay: r.ay };
    trainerCache.set(key, out);
    return out;
  }

  return {
    background, prop, zoneCanvas, zoneStyleOf, trainer, groundTile, PAL, C, buf, put, get, toCanvas,
    // pincéis reaproveitados pela arte do mundo (js/worldart.js)
    vnoise, fbm, worley, smoothRamp, mixHex, rampAt, bayer, drawTuft, stoneFacets, mossPatch, darkBase, groundShadow, deadTree, dome,
  };
})();
