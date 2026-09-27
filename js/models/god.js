'use strict';
// =============================================================
// DEUSES — 5 bases: Divino (túnica), Colosso, Seráfico (orbe com
// anéis), Árvore Sagrada, Estelar. Cabeça = coroa/máscara/faces/
// auréola/olho; braços = braços, mãos de luz, asas; pernas = base
// flutuante, pedestal, túnica, pernas titânicas, cauda de cometa.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, flame, drop, spike, bolt } = Models.kit;

  const barkPat = (s) => (x, y, z) => Math.sin(x * 2.6 / s + Math.sin(y * 0.9 / s) * 1.4) > 0.55;

  // ---------------- bases ----------------
  function baseDivino(B, P, ty, lean) {
    B.C(0, ty + 3.4, lean * 0.3, 0, ty - 3, 0, 3.4, 4.4, M.white, { k: 1, g: G.body });
    B.T(0, ty - 0.4, 0, 3.8, 0.55, M.metal, { k: 0.2, g: G.body });
    return { head: { c: [0, ty + 8.6, lean * 0.4], k: 1.25 }, sh: (sd) => [sd * 3.6, ty + 3.4, lean * 0.3], armK: 1, lower: { ty, mat: M.white } };
  }
  function baseColosso(B, P, ty, lean) {
    B.X(0, ty + 1.4, lean * 0.3, 5.8, 5.0, 3.8, 2.2, M.stone, { k: 1, g: G.body });
    B.E(0, ty + 2.4, 2.6 + lean * 0.3, 3.8, 3.0, 1.4, M.metal, { k: 0.8, g: G.body });
    for (const sd of [1, -1]) B.E(sd * 6.0, ty + 4.2, 0, 2.8, 2.2, 2.8, M.stone, { k: 0.8, g: G.body });
    B.T(0, ty - 2.8, 0, 5.0, 0.9, M.metal, { k: 0.3, g: G.body });
    return { head: { c: [0, ty + 8.2, 0.8 + lean * 0.4], k: 1.02 }, sh: (sd) => [sd * 6.2, ty + 3.6, lean * 0.3], armK: 1.25, lower: { ty: ty - 0.6, mat: M.stone } };
  }
  function baseSerafico(B, P, ty, lean, pose) {
    const spin = (pose.walk || 0) * 12;
    B.E(0, ty + 1, 0, 4.6, 4.6, 4.6, M.glow, { g: G.body });
    B.E(0, ty + 1.2, 2.6, 2.0, 2.0, 1.4, M.white, { k: 0.4, g: G.body });
    B.T(0, ty + 1, 0, 7.4, 0.85, M.metal, { k: 0, g: G.deco, rot: [spin, 90, 0] });
    B.T(0, ty + 1, 0, 6.9, 0.8, M.metal, { k: 0, g: G.deco, rot: [70 + spin, 80, 20] });
    return { head: { c: [0, ty + 8.2, lean * 0.4], k: 1.15 }, sh: (sd) => [sd * 4.6, ty + 2.4, 0], armK: 0.95, lower: { ty: ty - 1.6, mat: M.white } };
  }
  function baseArvore(B, P, ty, lean) {
    const s = B.s;
    B.C(0, ty - 3.6, 0, 0, ty + 3.8, 0, 3.6, 3.0, M.wood, { k: 1, g: G.body, mat2: M.dark, pat: barkPat(s) });
    for (const sd of [1, -1]) B.limb([[sd * 2.4, ty + 3, 0], [sd * 5.4, ty + 5.4, -0.6], [sd * 6.4, ty + 7.8, -1.2]], 1.1, 0.6, M.wood, { k: 0.6, g: G.body });
    B.E(0, ty + 8.6, -2.8, 6.6, 4.2, 4.4, M.leaf, { k: 1.4, g: G.deco });
    for (const sd of [1, -1]) B.E(sd * 5.8, ty + 7.6, -1.8, 3.4, 2.8, 3.0, M.leaf, { k: 1.4, g: G.deco });
    for (const [x, y, z] of [[-3.6, ty + 10.8, -1.2], [2.8, ty + 11.4, -2.0], [5.8, ty + 8.8, 0.4], [-6.0, ty + 8.4, 0.2]]) B.E(x, y, z, 0.8, 0.8, 0.8, M.pink, { k: 0, g: G.deco });   // flores
    if (P.legs !== 1 && P.legs !== 3) for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.4; B.C(Math.cos(a) * 1.6, ty - 3.2, Math.sin(a) * 1.6, Math.cos(a) * 4.4, ty - 6.2, Math.sin(a) * 4.4, 1.2, 0.4, M.wood, { k: 0.6, g: G.tail }); }   // raízes
    return { head: { c: [0, ty + 7.2, 2.0 + lean * 0.4], k: 1.1 }, sh: (sd) => [sd * 3.0, ty + 2.6, 0.2], armK: 1, lower: { ty: ty - 0.8, mat: M.wood } };
  }
  function baseEstelar(B, P, ty, lean, pose) {
    const tw = (pose.walk || 0) * 8;
    B.E(0, ty + 1, 0, 3.0, 3.0, 2.2, M.core, { g: G.body });
    for (let i = 0; i < 5; i++) {
      const a = (90 + i * 72 + tw) * Math.PI / 180;
      B.C(Math.cos(a) * 1.6, ty + 1 + Math.sin(a) * 1.6, 0, Math.cos(a) * 8.0, ty + 1 + Math.sin(a) * 8.0, -0.2, 2.9, 0.4, M.metal, { k: 1.0, g: G.body });
    }
    for (const [x, y, z, r] of [[-8.2, ty + 6.4, -1.4, 0.9], [8.4, ty - 2.4, -1.0, 1.1], [-6.2, ty - 5.0, 1.4, 0.7]]) B.E(x, y, z, r, r, r, M.acc, { k: 0, g: G.deco });   // planetinhas
    return { head: { c: [0, ty + 9.2, 0.8 + lean * 0.4], k: 1.15 }, sh: (sd) => [sd * 5.2, ty + 3.2, 0], armK: 0.95, lower: { ty: ty - 1.2, mat: M.white } };
  }
  const BASES = [baseDivino, baseColosso, baseSerafico, baseArvore, baseEstelar];

  // ---------------- partes ----------------
  function lower(B, P, L, pose, base) {
    const ty = L.ty, w = pose.walk || 0;
    switch (P.legs) {
      case 1: B.X(0, 1.6, 0, 5, 1.6, 4, 0.5, M.stone, { k: 0, g: G.tail }); B.X(0, 3.6, 0, 4.2, 0.6, 3.4, 0.3, M.stone, { k: 0, g: G.tail }); break;
      case 3: for (const sd of [1, -1]) { B.C(sd * 2.2, ty - 3, 0, sd * 2.6, 1.4, w * sd * 1.6, 2, 1.8, M.skin, { k: 0.6, g: sd > 0 ? G.fl : G.fr }); B.E(sd * 2.6, 1, w * sd * 1.6 + 0.6, 2, 1, 2.4, M.metal, { k: 0.4, g: sd > 0 ? G.fl : G.fr }); } break;
      case 4: B.limb([[0, ty - 4, 0], [0.6, ty - 7, -2.4], [2, ty - 8.4, -5.4]], 3.4, 0.6, M.glow, { k: 1.2, g: G.tail }); break;
      default: B.C(0, ty - 2, 0, 0, base - 1.4, 0, 4.4, P.legs === 2 ? 6.2 : 1.4, L.mat, { k: 1.2, g: G.tail }); break;
    }
  }
  function arms(B, P, K, ty, pose, lean) {
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      const sh = K.sh(sd), k = K.armK;
      // coordenadas relativas ao ombro (desenho original com o ombro em (sd*3.6, ty+3.4))
      B.push(sh, 0, 0, 0, k);
      const X = (v) => v - sd * 3.6, Y = (v) => v - 3.4;   // v já sem ty
      switch (P.arms) {
        case 0: for (const dy of [0, -2.6]) { B.C(0, dy, 0, X(sd * 6.8), Y(0.6 + dy * 1.2), 1.4, 1, 0.9, M.skin, { k: 0.6, g }); B.E(X(sd * 7), Y(0.2 + dy * 1.2), 1.6, 1.2, 1.2, 1.2, M.skin, { k: 0.3, g }); } break;
        case 1: B.E(X(sd * 7.2), Y(0.6 + (pose.walk || 0) * sd), 2, 1.6, 1.6, 1.6, M.glow, { k: 0, g }); break;
        case 2: B.C(0, 0, 0, X(sd * 5.4), Y(-1), 1, 1, 0.9, M.skin, { k: 0.6, g }); B.E(X(sd * 6.6), Y(5), -2.4, 1, 5.6, 3.8, M.white, { k: 0.8, g: sd > 0 ? G.wingL : G.wingR, rot: [sd * 10, 0, sd * -32] }); break;
        case 3: B.C(0, 0, 0, X(sd * 5.8), Y(-1.2), 1.2, 1.4, 1.2, M.metal, { k: 0.6, g }); B.E(X(sd * 6), Y(-1.8), 1.4, 1.5, 1.5, 1.5, M.metal, { k: 0.3, g }); break;
        default: B.C(0, 0, 0, X(sd * 2), Y(-0.4), 3, 1, 0.9, M.skin, { k: 0.6, g }); break;
      }
      B.pop();
    }
    if (P.arms === 4) { const a = K.sh(1), b = K.sh(-1); B.E((a[0] + b[0]) / 2, a[1] - 3.6 * K.armK, lean * 0.3 + 4 * K.armK, 2 * K.armK, 2 * K.armK, 2 * K.armK, M.core, { k: 0, g: G.deco }); }
  }
  function head(B, P, h, el, pal) {
    const s = B.s;
    B.push(h.c, 0, 0, 0, h.k);
    if (P.head === 2) for (const sd of [1, -1]) { B.E(sd * 3.6, -0.4, -1, 3.2, 3.6, 3.2, M.skin, { k: 1, g: G.ear }); B.eye(sd * 6, -0.2, -0.2, sd, 0.1, 0.6, eyePattern('closed', s, 0, 0)); }
    B.E(0, 0, 0, 4.2, 4.3, 4, M.skin, { k: 1, g: G.head });
    switch (P.head) {
      case 0: for (let i = 0; i < 7; i++) { const a = Math.PI * (0.1 + 0.8 * i / 6); spike(B, Math.cos(a) * 3.4, Math.sin(a) * 3.4, -1.4, Math.cos(a) * 7, Math.sin(a) * 7, -2.4, 0.9, M.metal); } B.headEyes(0, 0, 0, 4.2, 4.3, 4, 26, -0.3, eyePattern('normal', s, 0, 0)); B.mouth(0, -2.4, 3.7, mouthPattern('cat', s), 0.5); break;
      case 1: B.E(0, 0, 1.8, 3.8, 4, 2.6, M.metal, { k: 0.3, g: G.head }); B.headEyes(0, 0.4, 1.8, 3.8, 4, 2.6, 26, 0, eyePattern('glow', s, pal[M.glow].ramp[4], 0)); break;
      case 3: B.T(0, 5.6, -0.6, 3.4, 0.6, M.metal, { k: 0, g: G.deco }); B.headEyes(0, 0, 0, 4.2, 4.3, 4, 26, -0.3, eyePattern('normal', s, 0, 0)); B.mouth(0, -2.4, 3.7, mouthPattern('smile', s), 0.5); break;
      case 4: B.headEyes(0, 0, 0, 4.2, 4.3, 4, 26, -0.4, eyePattern('closed', s, 0, 0)); B.eye(0, 2.2, 3.6, 0, 0.3, 1, eyePattern('big', s, 0, 0)); break;
      default: B.headEyes(0, 0, 0, 4.2, 4.3, 4, 26, -0.3, eyePattern('normal', s, 0, 0)); B.mouth(0, -2.4, 3.7, mouthPattern('cat', s), 0.5); break;
    }
    switch (el) {
      case 'fire': for (let i = 0; i < 5; i++) { const a = Math.PI * (0.15 + 0.7 * i / 4); flame(B, Math.cos(a) * 6.2, -1 + Math.sin(a) * 5, -3, 3, 1, {}); } break;
      case 'electric': for (let i = -1; i <= 1; i++) bolt(B, i * 2.6, 3.4, -1, 4.4, i || 1); break;
      case 'water': drop(B, 6.4, 3, -1.4, 1.5); break;
      default: B.E(6.4, 3.6, -1.4, 1.9, 1.9, 1.9, M.acc, { k: 0, g: G.deco, mat2: M.core, pat: (x, y, z) => Math.sin(x * 2.2) * Math.cos(z * 2.4) > 0.3 }); break;
    }
    B.pop();
  }

  function god(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const lean = (pose.atk || 0) * 1.2;
    const bobv = pose.walk ? Math.abs(pose.walk) * 0.6 : 0;
    const base = P.legs === 1 ? 3.2 : P.legs === 3 ? 6 : 4;
    const ty = base + 6 + bobv;
    const K = (BASES[P.body] || baseDivino)(B, P, ty, lean, pose);
    lower(B, P, K.lower, pose, base);
    arms(B, P, K, ty, pose, lean);
    head(B, P, K.head, mon.element, pal);
    B.hover = P.legs === 1 || P.legs === 3 ? 0 : 3;
    return B;
  }

  const SCALE = [1.0, 0.92, 1.0, 0.95, 0.95];
  Models.register('god', {
    build: god,
    scale: (mon) => SCALE[mon.parts.body] || 1,
    yaw: () => ({ front: 16, side: 90, back: 164 }),
    hovers: (mon) => mon.parts.legs !== 1 && mon.parts.legs !== 3,
  });
})();
