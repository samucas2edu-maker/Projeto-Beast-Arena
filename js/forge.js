'use strict';
// =============================================================
// Forja de sprites: cada monstro é montado como um pequeno modelo
// 3D (formas arredondadas que se fundem, estilo "massinha") e
// renderizado direto em pixel art: sombreamento em faixas,
// contorno preto de 1 px e olhos desenhados pixel a pixel.
// Assim o mesmo monstro pode ser visto de frente, de costas e de
// lado, e ganhar poses (caminhada, ataque).
// Unidade do modelo = 1 pixel do sprite. Chão em y = 0; o monstro
// olha para +z (frente).
// =============================================================

const Forge = (() => {
  const FAR = 400;
  const LIGHT = (() => { const v = [-0.5, 0.82, 0.55]; const l = Math.hypot(...v); return v.map((x) => x / l); })();
  // câmera: inclinação em graus (27 = 3/4 levemente de cima, como os sprites da referência; os personagens
  // usam uma câmera mais de frente para o rosto aparecer). DW = direção do raio, VIEW = direção para a câmera.
  function camera(pitchDeg) {
    const a = pitchDeg * Math.PI / 180, SP = Math.sin(a), CP = Math.cos(a);
    const VIEW = [0, SP, CP];
    const hv = [LIGHT[0] + VIEW[0], LIGHT[1] + VIEW[1], LIGHT[2] + VIEW[2]], hl = Math.hypot(...hv);
    return { SP, CP, DW: [0, -SP, -CP], VIEW, HALF: hv.map((x) => x / hl) };
  }
  const CAM = camera(27);

  // ---------------- materiais ----------------
  // rampa: [contorno, profundo, sombra, base, luz, brilho]
  function ramp(h, s, l, o = {}) {
    const c = (hh, ss, ll) => { const r = hslToRgb(hh, clamp(ss, 0, 1), clamp(ll, 0, 1)); return packRgba(r[0], r[1], r[2], 255); };
    return {
      ramp: [
        c(mixHue(h, 250, 0.3), s * 0.55, 0.07),
        c(mixHue(h, 255, 0.24), s * 1.02, l * 0.42),
        c(mixHue(h, 250, 0.13), s * 1.04, l * 0.7),
        c(h, s, l),
        c(mixHue(h, 55, 0.12), s * 0.92, l + (1 - l) * 0.4),
        c(mixHue(h, 55, 0.2), s * 0.5, l + (1 - l) * 0.78),
      ],
      shiny: !!o.shiny, emissive: !!o.emissive, flat: !!o.flat,
    };
  }
  function rampHex(hex, o) { const [r, g, b] = hexToRgb(hex); const [h, s, l] = rgbToHsl(r, g, b); return ramp(h, s, l, o); }

  // ---------------- primitivas ----------------
  // rotação a partir de ângulos (graus): yaw (y), pitch (x), roll (z)
  function rotMat(yaw = 0, pitch = 0, roll = 0) {
    const a = yaw * Math.PI / 180, b = pitch * Math.PI / 180, c = roll * Math.PI / 180;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
    // M = Ry(a) * Rx(b) * Rz(c)  (local -> modelo); guardamos a transposta (modelo -> local)
    const m = [
      ca * cc + sa * sb * sc, -ca * sc + sa * sb * cc, sa * cb,
      cb * sc, cb * cc, -sb,
      -sa * cc + ca * sb * sc, sa * sc + ca * sb * cc, ca * cb,
    ];
    return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  }

  function base(o, mat) {
    return { mat, k: o.k != null ? o.k : 1.2, g: o.g || 0, mat2: o.mat2 != null ? o.mat2 : -1, pat: o.pat || null };
  }
  function ell(cx, cy, cz, rx, ry, rz, mat, o = {}) {
    const p = Object.assign(base(o, mat), { t: 0, cx, cy, cz, rx, ry, rz });
    p.i2 = [1 / (rx * rx), 1 / (ry * ry), 1 / (rz * rz)];
    p.i4 = [p.i2[0] * p.i2[0], p.i2[1] * p.i2[1], p.i2[2] * p.i2[2]];
    p.m = o.m || (o.rot ? rotMat(o.rot[0], o.rot[1], o.rot[2]) : null);   // o.m: matriz modelo->local pronta (encaixes)
    p.bc = [cx, cy, cz]; p.br = Math.max(rx, ry, rz);
    return p;
  }
  function cone(ax, ay, az, bx, by, bz, r1, r2, mat, o = {}) {
    const p = Object.assign(base(o, mat), { t: 1, ax, ay, az, r1, r2 });
    p.bax = bx - ax; p.bay = by - ay; p.baz = bz - az;
    p.l2 = p.bax * p.bax + p.bay * p.bay + p.baz * p.baz || 1e-6;
    p.rr = r1 - r2; p.a2 = p.l2 - p.rr * p.rr; p.il2 = 1 / p.l2;
    p.bc = [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2];
    p.br = Math.sqrt(p.l2) / 2 + Math.max(r1, r2);
    return p;
  }
  function box(cx, cy, cz, hx, hy, hz, r, mat, o = {}) {
    const p = Object.assign(base(o, mat), { t: 2, cx, cy, cz, hx: hx - r, hy: hy - r, hz: hz - r, r });
    p.m = o.m || (o.rot ? rotMat(o.rot[0], o.rot[1], o.rot[2]) : null);
    p.bc = [cx, cy, cz]; p.br = Math.hypot(hx, hy, hz);
    return p;
  }
  function torus(cx, cy, cz, R, r, mat, o = {}) {
    const p = Object.assign(base(o, mat), { t: 3, cx, cy, cz, R, r });
    p.m = o.m || (o.rot ? rotMat(o.rot[0], o.rot[1], o.rot[2]) : null);
    p.bc = [cx, cy, cz]; p.br = R + r;
    return p;
  }

  function sdf(p, x, y, z) {
    switch (p.t) {
      case 0: {
        let px = x - p.cx, py = y - p.cy, pz = z - p.cz;
        if (p.m) { const m = p.m; const qx = m[0] * px + m[1] * py + m[2] * pz, qy = m[3] * px + m[4] * py + m[5] * pz, qz = m[6] * px + m[7] * py + m[8] * pz; px = qx; py = qy; pz = qz; }
        const k0 = Math.sqrt(px * px * p.i2[0] + py * py * p.i2[1] + pz * pz * p.i2[2]);
        const k1 = Math.sqrt(px * px * p.i4[0] + py * py * p.i4[1] + pz * pz * p.i4[2]);
        return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(p.rx, p.ry, p.rz);
      }
      case 1: {
        const pax = x - p.ax, pay = y - p.ay, paz = z - p.az;
        const yy = pax * p.bax + pay * p.bay + paz * p.baz;
        const zz = yy - p.l2;
        const qx = pax * p.l2 - p.bax * yy, qy = pay * p.l2 - p.bay * yy, qz = paz * p.l2 - p.baz * yy;
        const x2 = qx * qx + qy * qy + qz * qz;
        const y2 = yy * yy * p.l2, z2 = zz * zz * p.l2;
        const k = Math.sign(p.rr) * p.rr * p.rr * x2;
        if (Math.sign(zz) * p.a2 * z2 > k) return Math.sqrt(x2 + z2) * p.il2 - p.r2;
        if (Math.sign(yy) * p.a2 * y2 < k) return Math.sqrt(x2 + y2) * p.il2 - p.r1;
        return (Math.sqrt(x2 * p.a2 * p.il2) + yy * p.rr) * p.il2 - p.r1;
      }
      case 2: {
        let px = x - p.cx, py = y - p.cy, pz = z - p.cz;
        if (p.m) { const m = p.m; const qx = m[0] * px + m[1] * py + m[2] * pz, qy = m[3] * px + m[4] * py + m[5] * pz, qz = m[6] * px + m[7] * py + m[8] * pz; px = qx; py = qy; pz = qz; }
        const qx = Math.abs(px) - p.hx, qy = Math.abs(py) - p.hy, qz = Math.abs(pz) - p.hz;
        const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
        return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, Math.max(qy, qz)), 0) - p.r;
      }
      case 3: {
        let px = x - p.cx, py = y - p.cy, pz = z - p.cz;
        if (p.m) { const m = p.m; const qx = m[0] * px + m[1] * py + m[2] * pz, qy = m[3] * px + m[4] * py + m[5] * pz, qz = m[6] * px + m[7] * py + m[8] * pz; px = qx; py = qy; pz = qz; }
        const qx = Math.sqrt(px * px + pz * pz) - p.R;
        return Math.sqrt(qx * qx + py * py) - p.r;
      }
    }
    return 1e9;
  }

  function sceneDist(list, n, x, y, z) {
    let d = sdf(list[0], x, y, z);
    for (let i = 1; i < n; i++) {
      const p = list[i];
      const di = sdf(p, x, y, z);
      const k = p.k;
      if (k > 0) {
        const h = Math.max(k - Math.abs(d - di), 0) / k;
        d = Math.min(d, di) - h * h * k * 0.25;
      } else if (di < d) d = di;
    }
    return d;
  }

  // ---------------- renderização ----------------
  // yaw em graus: 0 = de frente, 180 = de costas, 90 = de lado (olhando para a direita)
  // opt.sx / opt.sy: "squash & stretch" (escala no espaço do modelo, a partir do chão).
  // O raio é levado de volta ao modelo original, então luz, contorno e olhos continuam corretos.
  // opt.pitch: inclinação da câmera em graus (padrão 27).
  function render(model, yawDeg, opt) {
    const prims = model.prims;
    const cam = opt && opt.pitch != null ? camera(opt.pitch) : CAM;
    const { SP, CP, DW, VIEW, HALF } = cam;
    const SX = (opt && opt.sx) || 1, SY = (opt && opt.sy) || 1, SZ = (opt && opt.sz) || SX;
    const scaled = SX !== 1 || SY !== 1 || SZ !== 1;
    const smin = Math.min(SX, SY, SZ), smax = Math.max(SX, SY, SZ);
    const a = yawDeg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    // mundo -> modelo: Ry(-a)
    const toM = (x, y, z) => [x * ca - z * sa, y, x * sa + z * ca];
    const toW = (x, y, z) => [x * ca + z * sa, y, -x * sa + z * ca];
    const dm = toM(DW[0], DW[1], DW[2]);
    const dmu = scaled ? [dm[0] / SX, dm[1] / SY, dm[2] / SZ] : dm;   // direção do raio no modelo sem escala
    // projeção de cada primitiva (esfera envolvente) na tela
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const proj = prims.map((p) => {
      const w = scaled ? toW(p.bc[0] * SX, p.bc[1] * SY, p.bc[2] * SZ) : toW(p.bc[0], p.bc[1], p.bc[2]);
      const sx = w[0], sy = -(w[1] * CP - w[2] * SP);
      const tc = FAR + (w[0] * DW[0] + w[1] * DW[1] + w[2] * DW[2]);
      const R = (p.br + Math.max(0, p.k) + 0.6) * smax;
      minX = Math.min(minX, sx - R); maxX = Math.max(maxX, sx + R);
      minY = Math.min(minY, sy - R); maxY = Math.max(maxY, sy + R);
      return { sx, sy, tc, R };
    });
    minX = Math.floor(minX) - 2; minY = Math.floor(minY) - 2;
    const W = Math.ceil(maxX) + 2 - minX, H = Math.ceil(maxY) + 2 - minY;
    const N = W * H;
    const col = new Uint32Array(N), dep = new Float32Array(N).fill(Infinity);
    const matb = new Int16Array(N).fill(-1), grp = new Int16Array(N).fill(-1), band = new Int8Array(N).fill(-1);
    const local = new Array(prims.length);
    const mats = model.mats;
    // corte no chão (modelo caído: as pernas somem por baixo do corpo, como dobradas)
    const clipY = model.clipY != null ? model.clipY : null;
    const dist = clipY === null ? sceneDist : (list, n, x, y, z) => Math.max(sceneDist(list, n, x, y, z), clipY - y);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const X = minX + i + 0.5, Y = minY + j + 0.5;
        let n = 0, t0 = Infinity, t1 = -Infinity;
        for (let q = 0; q < prims.length; q++) {
          const pr = proj[q];
          const dx = X - pr.sx, dy = Y - pr.sy;
          if (dx * dx + dy * dy > pr.R * pr.R) continue;
          local[n++] = prims[q];
          if (pr.tc - pr.R < t0) t0 = pr.tc - pr.R;
          if (pr.tc + pr.R > t1) t1 = pr.tc + pr.R;
        }
        if (!n) continue;
        // origem do raio no mundo -> modelo
        const ow = [X, -Y * CP + SP * FAR, Y * SP + CP * FAR];
        let om = toM(ow[0], ow[1], ow[2]);
        if (scaled) om = [om[0] / SX, om[1] / SY, om[2] / SZ];
        let t = t0, hit = false, px = 0, py = 0, pz = 0;
        for (let s = 0; s < 90 && t < t1; s++) {
          px = om[0] + dmu[0] * t; py = om[1] + dmu[1] * t; pz = om[2] + dmu[2] * t;
          const d = dist(local, n, px, py, pz);
          if (d < 0.03) { hit = true; break; }
          t += Math.max(d * 0.9 * smin, 0.02);
        }
        if (!hit) continue;
        // material = primitiva mais próxima
        let best = 0, bd = Infinity;
        for (let q = 0; q < n; q++) { const dq = sdf(local[q], px, py, pz); if (dq < bd) { bd = dq; best = q; } }
        const bp = local[best];
        let mi = bp.mat;
        if (bp.pat && bp.mat2 >= 0 && bp.pat(px, py, pz)) mi = bp.mat2;
        // normal (tetraedro)
        const e = 0.3;
        const f1 = dist(local, n, px + e, py - e, pz - e), f2 = dist(local, n, px - e, py - e, pz + e);
        const f3 = dist(local, n, px - e, py + e, pz - e), f4 = dist(local, n, px + e, py + e, pz + e);
        let nx = f1 - f2 - f3 + f4, ny = -f1 - f2 + f3 + f4, nz = -f1 + f2 - f3 + f4;
        if (scaled) { nx /= SX; ny /= SY; nz /= SZ; }   // normal no espaço escalado
        const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        const nw = toW(nx, ny, nz);
        const m = mats[mi];
        let b;
        if (m.emissive) {
          const f = nw[0] * VIEW[0] + nw[1] * VIEW[1] + nw[2] * VIEW[2];
          b = f > 0.75 ? 5 : f > 0.45 ? 4 : 3;
        } else if (m.flat) {
          b = 3;
        } else {
          const dif = Math.max(0, nw[0] * LIGHT[0] + nw[1] * LIGHT[1] + nw[2] * LIGHT[2]);
          const I = 0.3 + 0.78 * dif;
          b = I >= 0.97 ? 4 : I >= 0.62 ? 3 : I >= 0.4 ? 2 : 1;
          if (m.shiny) {
            const sp = Math.pow(Math.max(0, nw[0] * HALF[0] + nw[1] * HALF[1] + nw[2] * HALF[2]), 18);
            if (sp > 0.55) b = 5;
          }
        }
        const idx = j * W + i;
        band[idx] = b; matb[idx] = mi; grp[idx] = bp.g; dep[idx] = t;
        col[idx] = m.ramp[b];
      }
    }
    // suaviza fronteiras entre faixas de sombra (maioria dos vizinhos 3x3 do mesmo material)
    {
      const nb = new Int8Array(band);
      for (let j = 1; j < H - 1; j++) {
        for (let i = 1; i < W - 1; i++) {
          const k = j * W + i;
          if (matb[k] < 0 || band[k] === 5 || mats[matb[k]].emissive) continue;
          const cnt = [0, 0, 0, 0, 0, 0];
          let same = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const q = k + dy * W + dx;
            if (matb[q] !== matb[k]) continue;
            same++;
            cnt[band[q]]++;
          }
          if (same < 6) continue;
          let bestB = band[k], bestC = cnt[band[k]];
          for (let b2 = 1; b2 <= 4; b2++) if (cnt[b2] > bestC + 1) { bestC = cnt[b2]; bestB = b2; }
          nb[k] = bestB;
        }
      }
      for (let k = 0; k < N; k++) if (matb[k] >= 0 && nb[k] !== band[k]) { band[k] = nb[k]; col[k] = mats[matb[k]].ramp[band[k]]; }
    }
    // limpeza: pixels isolados de uma faixa viram a faixa vizinha
    for (let j = 1; j < H - 1; j++) {
      for (let i = 1; i < W - 1; i++) {
        const k = j * W + i;
        if (matb[k] < 0) continue;
        const nb = [k - 1, k + 1, k - W, k + W];
        if (nb.some((q) => matb[q] !== matb[k])) continue;
        const b0 = band[nb[0]];
        if (b0 !== band[k] && nb.every((q) => band[q] === b0)) { band[k] = b0; col[k] = mats[matb[k]].ramp[b0]; }
      }
    }
    // linhas internas: onde uma parte passa na frente de outra
    const line = new Uint8Array(N);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const k = j * W + i;
        if (matb[k] < 0) continue;
        const nbs = [i > 0 ? k - 1 : -1, i < W - 1 ? k + 1 : -1, j > 0 ? k - W : -1, j < H - 1 ? k + W : -1];
        for (const q of nbs) {
          if (q < 0 || matb[q] < 0) continue;
          if (dep[q] - dep[k] > (model.lineDepth || 3.2) && grp[q] !== grp[k]) line[q] = 1;
        }
      }
    }
    for (let k = 0; k < N; k++) if (line[k]) col[k] = mats[matb[k]].ramp[0];
    // olhos e detalhes desenhados em pixel
    if (model.decals) drawDecals(model, col, dep, matb, W, H, minX, minY, toW, [SX, SY, SZ], cam);
    // contorno externo (preto levemente tingido); opt.depth: devolve também a profundidade de cada pixel
    // (o contorno fica com a do pixel vizinho), para juntar dois desenhos pela profundidade (montaria + treinador)
    const out = new Uint32Array(col);
    const keep = !!(opt && opt.depth);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const k = j * W + i;
        if (matb[k] >= 0) continue;
        let q = -1;
        if (i > 0 && matb[k - 1] >= 0) q = k - 1;
        else if (i < W - 1 && matb[k + 1] >= 0) q = k + 1;
        else if (j > 0 && matb[k - W] >= 0) q = k - W;
        else if (j < H - 1 && matb[k + W] >= 0) q = k + W;
        if (q >= 0) { out[k] = mats[matb[q]].ramp[0]; if (keep) dep[k] = dep[q]; }
      }
    }
    // área opaca (para sombra/posicionamento)
    let top = H, bottom = 0, left = W, right = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (out[j * W + i] >>> 24) { top = Math.min(top, j); bottom = Math.max(bottom, j); left = Math.min(left, i); right = Math.max(right, i); }
    const res = { buf: out, w: W, h: H, ax: -minX, ay: -minY, top, bottom, left, right };
    if (keep) res.dep = dep;
    return res;
  }
  // (v0.49) a pegada do modelo no chão, para a sombra (js/shadows.js): em cada célula (x, z) do chão (de step em step
  // pixels), a altura da parte mais baixa do modelo em cima dela (Infinity: nada em cima). Um raio de baixo para cima,
  // a mesma distância do desenho (sceneDist). top: a altura do modelo; low: o ponto mais baixo do corpo (quem voa ou
  // flutua fica com ele acima do chão)
  function footprint(model, step = 1) {
    const prims = model.prims;
    if (!prims || !prims.length) return null;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, top = 0;
    const R = prims.map((p) => p.br + Math.max(0, p.k) + 0.6);
    prims.forEach((p, q) => {
      minX = Math.min(minX, p.bc[0] - R[q]); maxX = Math.max(maxX, p.bc[0] + R[q]);
      minZ = Math.min(minZ, p.bc[2] - R[q]); maxZ = Math.max(maxZ, p.bc[2] + R[q]);
      top = Math.max(top, p.bc[1] + p.br);
    });
    // (com folga em volta: a sombra se espalha um pouco além do corpo)
    const x0 = Math.floor(minX) - 3 * step, z0 = Math.floor(minZ) - 3 * step;
    const w = Math.max(1, Math.ceil((maxX - x0) / step) + 3), h = Math.max(1, Math.ceil((maxZ - z0) / step) + 3);
    const out = new Float32Array(w * h).fill(Infinity);
    const local = new Array(prims.length);
    let lowest = Infinity;
    for (let j = 0; j < h; j++) {
      const z = z0 + (j + 0.5) * step;
      for (let i = 0; i < w; i++) {
        const x = x0 + (i + 0.5) * step;
        let n = 0, y0 = Infinity, y1 = -Infinity;
        for (let q = 0; q < prims.length; q++) {
          const p = prims[q], dx = x - p.bc[0], dz = z - p.bc[2];
          if (dx * dx + dz * dz > R[q] * R[q]) continue;
          local[n++] = p;
          if (p.bc[1] - R[q] < y0) y0 = p.bc[1] - R[q];
          if (p.bc[1] + R[q] > y1) y1 = p.bc[1] + R[q];
        }
        if (!n) continue;
        let y = Math.max(y0, -2);
        for (let s = 0; s < 80 && y < y1; s++) {
          const d = sceneDist(local, n, x, y, z);
          if (d < 0.05) { const v = Math.max(0, y); out[j * w + i] = v; if (v < lowest) lowest = v; break; }
          y += Math.max(d * 0.9, 0.05);
        }
      }
    }
    return { x0, z0, step, w, h, low: out, top, lowest: lowest === Infinity ? 0 : lowest };
  }
  // profundidade (no desenho) de um ponto do modelo: a mesma conta do raio (para juntar desenhos)
  function depthOf(x, y, z, yawDeg, pitchDeg) {
    const cam = pitchDeg != null ? camera(pitchDeg) : CAM;
    const a = yawDeg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const w = [x * ca + z * sa, y, -x * sa + z * ca];
    return { sx: w[0], sy: -(w[1] * cam.CP - w[2] * cam.SP), t: FAR + w[0] * cam.DW[0] + w[1] * cam.DW[1] + w[2] * cam.DW[2] };
  }

  // Olhos, boca etc. (padrões de pixels) projetados a partir de âncoras 3D
  function drawDecals(model, col, dep, matb, W, H, minX, minY, toW, S, cam) {
    const { SP, CP, DW, VIEW } = cam;
    for (const d of model.decals) {
      const w = toW(d.x * S[0], d.y * S[1], d.z * S[2]);
      const nw = toW(d.nx / S[0], d.ny / S[1], d.nz / S[2]);
      const nl = Math.hypot(nw[0], nw[1], nw[2]) || 1;
      nw[0] /= nl; nw[1] /= nl; nw[2] /= nl;
      const facing = nw[0] * VIEW[0] + nw[1] * VIEW[1] + nw[2] * VIEW[2];
      if (facing < (d.minFacing != null ? d.minFacing : 0.2)) continue;
      const sx = w[0], sy = -(w[1] * CP - w[2] * SP);
      const tc = FAR + (w[0] * DW[0] + w[1] * DW[1] + w[2] * DW[2]);
      const ci = Math.floor(sx - minX), cj = Math.floor(sy - minY);
      if (ci < 0 || cj < 0 || ci >= W || cj >= H) continue;
      const k = cj * W + ci;
      if (matb[k] < 0 || Math.abs(dep[k] - tc) > 2.2) continue;
      // de lado, a pupila olha para a frente do monstro
      const side = Math.abs(nw[0]) > 0.55 ? Math.sign(nw[0]) : 0;
      const P = d.pattern(side);
      const ox = ci - Math.floor(P.w / 2) + (P.dx || 0), oy = cj - Math.floor(P.h / 2) + (P.dy || 0);
      for (let y = 0; y < P.h; y++) {
        for (let x = 0; x < P.w; x++) {
          const c = P.px[y * P.w + x];
          if (!c) continue;
          const ii = ox + x, jj = oy + y;
          if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
          const kk = jj * W + ii;
          if (matb[kk] < 0) continue;
          col[kk] = c;
        }
      }
    }
  }

  // Converte o resultado em canvas
  function toCanvas(r) {
    const c = document.createElement('canvas');
    c.width = r.w; c.height = r.h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(r.w, r.h);
    new Uint32Array(img.data.buffer).set(r.buf);
    ctx.putImageData(img, 0, 0);
    return c;
  }

  return { ramp, rampHex, ell, cone, box, torus, render, footprint, toCanvas, rotMat, depthOf, FAR };
})();
