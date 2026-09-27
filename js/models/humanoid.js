'use strict';
// =============================================================
// HUMANOIDES — 5 bases: Aventureiro, Anão, Ogro, Goblin, Centauro.
// Cabeça = capuz/elmo/máscara/sábio/faixa; braços = mãos e armas;
// pernas = pernas e botas (no centauro, as quatro patas).
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, spike, quadLegs } = Models.kit;

  // ---------------- pernas ----------------
  function bipedLegs(B, P, pose, L) {
    const sw = pose.walk || 0;
    const spread = (P.legs === 1 ? 2.4 : 1.7) * L.spread;
    const legR = (P.legs === 3 ? 1.6 : 1.25) * L.th;
    const legMat = P.legs === 4 ? M.dark : M.cloth2;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.fl : G.fr;
      const fz = sd * sw * 1.8 * L.stride, fy = Math.max(0, sd * sw) * 0.8;
      const bow = L.bow || 0;
      if (bow) B.limb([[sd * spread * 0.7, L.len + 0.6, 0], [sd * (spread + bow), L.len * 0.5, 0.4], [sd * spread, 1.2 + fy, fz]], legR, legR * 0.9, legMat, { k: 0.6, g });
      else B.C(sd * spread * 0.7, L.len + 0.6, 0, sd * spread, 1.2 + fy, fz, legR, legR * 0.9, legMat, { k: 0.6, g });
      const bootMat = P.legs === 4 ? M.dark : P.legs === 2 ? M.skin : M.cloth2;
      const bk = L.foot || 1;
      B.E(sd * spread, 0.9 + fy, fz + 0.7 * bk, (P.legs === 4 ? 1.7 : 1.3) * bk, P.legs === 4 ? 1.3 : 0.9, (P.legs === 4 ? 2.2 : 1.8) * bk, bootMat, { k: 0.5, g });
    }
  }
  function horseLegs(B, P, pose, by) {
    const legR = P.legs === 3 ? 1.3 : 1.0, legMat = P.legs === 2 ? M.skin : M.cloth2;
    quadLegs({ fx: 2.3, fz: 1.2, hx: 2.5, hz: -6.4, stride: 1.9 }, pose, (x, z0, fz, fy, g, sd, front) => {
      if (!front) B.E(x * 0.9, by - 0.6, z0, 2.1, 2.8, 2.6, M.cloth2, { k: 1.4, g: G.body });
      B.limb([[x, by - 1.6, z0], [x * 1.02, 3.6 + fy, z0 + (front ? 0.5 : -0.5)], [x * 1.02, 1.4 + fy, fz + 0.4]], legR * 1.3, legR * 1.0, legMat, { k: 0.8, g });
      B.E(x * 1.02, 0.9 + fy, fz + 0.6, (P.legs === 4 ? 1.5 : 1.2), 0.9, (P.legs === 4 ? 1.7 : 1.3), P.legs === 4 ? M.metal : M.dark, { k: 0.4, g });   // cascos
      if (P.legs === 1) B.E(x * 1.02, 2.0 + fy, fz + 0.2, 1.5, 1.0, 1.5, M.white, { k: 0.6, g });                                  // tufos
    });
  }

  // ---------------- bases ----------------
  // proporções "chibi": cabeça grande, tronco curto, perninhas curtas e grossas
  function baseAventureiro(B, P, pose, lean) {
    const len = 3.6, ty = len + 3.8;
    bipedLegs(B, P, pose, { len, spread: 1.05, th: 1.2, stride: 0.9, foot: 1.1 });
    B.E(0, ty, lean * 0.3, 3.9, 3.9, 3.0, M.cloth, { g: G.body });
    B.E(0, ty + 2.6, lean * 0.3 + 0.6, 2.5, 1.2, 1.8, M.skin, { k: 0.8, g: G.body });
    return { ty, sh: (sd) => [sd * 3.3, ty + 1.7, lean * 0.3], hand: (sd) => [sd * 4.8, ty - 2.6, 0.9], armK: 1.05, head: { c: [0, ty + 7.2, lean * 0.4], k: 1.35 }, chest: [0, ty + 1.2, lean * 0.3 + 3] };
  }
  function baseAnao(B, P, pose, lean) {
    const len = 2.4, ty = len + 4.0;
    bipedLegs(B, P, pose, { len, spread: 1.15, th: 1.35, stride: 0.7, foot: 1.2 });
    B.E(0, ty, lean * 0.3, 4.9, 4.2, 3.7, M.cloth, { g: G.body });
    B.T(0, ty - 1.8, lean * 0.3, 4.6, 0.75, M.dark, { k: 0.4, g: G.body });
    B.X(0, ty - 1.8, lean * 0.3 + 4.2, 0.9, 0.7, 0.4, 0.2, M.metal, { k: 0, g: G.deco });
    B.E(0, ty + 2.9, lean * 0.3 + 0.6, 3.0, 1.3, 2.2, M.skin, { k: 0.8, g: G.body });
    return { ty, sh: (sd) => [sd * 4.3, ty + 1.7, lean * 0.3], hand: (sd) => [sd * 5.8, ty - 2.4, 1.0], armK: 1.1, head: { c: [0, ty + 7.0, lean * 0.4], k: 1.35 }, chest: [0, ty + 1.2, lean * 0.3 + 3.6] };
  }
  function baseOgro(B, P, pose, lean) {
    const len = 3.4, ty = len + 5.2;
    bipedLegs(B, P, pose, { len, spread: 1.45, th: 1.55, stride: 0.8, bow: 1.0, foot: 1.25 });
    B.E(0, len + 1.0, 0.4, 4.4, 1.9, 3.8, M.cloth2, { k: 1.0, g: G.body });                              // tanga
    B.E(0, ty - 1.0, 1.0 + lean * 0.3, 5.6, 5.0, 4.8, M.skin, { g: G.body });                            // barriga
    B.E(0, ty + 2.8, -0.6 + lean * 0.3, 6.0, 3.6, 3.8, M.skin, { k: 2.4, g: G.body });                   // ombros curvados
    return { ty, sh: (sd) => [sd * 5.6, ty + 3.2, -0.4 + lean * 0.3], hand: (sd) => [sd * 7.0, 3.4, 2.2], armK: 1.4, head: { c: [0, ty + 7.0, 2.4 + lean], k: 1.15 }, chest: [0, ty + 2.2, lean * 0.3 + 4.4] };
  }
  function baseGoblin(B, P, pose, lean) {
    const len = 3.0, ty = len + 3.2;
    bipedLegs(B, P, pose, { len, spread: 0.95, th: 0.9, stride: 1.0 });
    B.E(0, ty, 0.4 + lean * 0.3, 2.9, 3.1, 2.4, M.cloth, { g: G.body, rot: [0, 16, 0] });
    const hy = ty + 6.2, hz = 1.2 + lean * 0.5;
    for (const sd of [1, -1]) B.C(sd * 5.2, hy + 0.6, hz - 0.2, sd * 10.2, hy + 2.4, hz - 1.6, 2.0, 0.35, M.skin, { k: 0.6, g: G.ear });   // orelhas pontudas
    return { ty, sh: (sd) => [sd * 2.6, ty + 1.6, 0.6 + lean * 0.3], hand: (sd) => [sd * 3.9, ty - 2.2, 1.6], armK: 0.85, head: { c: [0, hy, hz], k: 1.4 }, chest: [0, ty + 0.6, lean * 0.3 + 2.6] };
  }
  function baseCentauro(B, P, pose, lean) {
    const by = 7.0 + (-Math.abs(pose.walk || 0) * 0.3), sw = pose.walk || 0;
    B.E(0, by, -2.8, 3.8, 3.8, 5.2, M.cloth2, { g: G.body });                                             // corpo de pônei
    horseLegs(B, P, pose, by);
    B.limb([[0, by + 1.8, -7.6], [sw * 0.8, by - 1.2, -9.2], [sw * 1.4, by - 4.0, -9.4]], 1.4, 0.8, M.dark, { k: 0.8, g: G.tail });   // cauda
    const ty = 11.6;
    B.E(0, ty, 2.0 + lean * 0.3, 3.4, 3.8, 2.6, M.cloth, { k: 1.8, g: G.body });
    B.E(0, ty + 2.6, 2.6 + lean * 0.3, 2.3, 1.1, 1.7, M.skin, { k: 0.8, g: G.body });
    return { ty, sh: (sd) => [sd * 3.2, ty + 1.7, 2.0 + lean * 0.3], hand: (sd) => [sd * 4.5, ty - 2.8, 3.2], armK: 0.95, head: { c: [0, ty + 7.0, 2.4 + lean * 0.4], k: 1.3 }, chest: [0, ty + 1.0, lean * 0.3 + 4.6] };
  }
  const BASES = [baseAventureiro, baseAnao, baseOgro, baseGoblin, baseCentauro];

  // ---------------- braços e cabeça ----------------
  function arms(B, P, K, pose, el) {
    const sw = pose.walk || 0;
    const armR = (P.arms === 3 ? 1.5 : P.arms === 4 ? 0.9 : 1.1) * K.armK;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      const swing = -sd * sw * 1.6 + (pose.atk > 0 && sd > 0 ? 2.4 : 0);
      const [sx, sy, sz] = K.sh(sd), h = K.hand(sd);
      const hx = h[0], hy = h[1], hz = h[2] + swing;
      B.C(sx, sy, sz, hx, hy, hz, armR, armR * 0.9, M.skin, { k: 0.7, g });
      let handMat = M.skin;
      if (P.arms === 0) handMat = M.white;
      if (P.arms === 2) handMat = M.glow;
      if (el === 'electric') handMat = M.acc;
      B.E(hx, hy - 0.6, hz, armR * 1.3, armR * 1.3, armR * 1.3, handMat, { k: 0.4, g });
      if (P.arms === 1) spike(B, hx + sd * 0.4, hy + 1.4, hz, hx + sd * 1.2, hy - 1.6, hz + 3.6, 0.7 * K.armK, M.stone, { g });
      if (P.arms === 4 && sd > 0) B.C(hx, hy - 0.8, hz + 0.4, hx + 0.6, hy + 2.8, hz + 2.4, 0.35, 0.15, M.stone, { k: 0, g });
      if (el === 'earth') B.T(hx, hy + 0.8, hz, 1.3 * K.armK, 0.45, M.stone, { k: 0, g: G.deco });
      if (el === 'fire') B.E(lerp(sx, hx, 0.35), lerp(sy, hy, 0.35), lerp(sz, hz, 0.35) + 0.9, 0.5, 1.2, 0.4, M.acc, { k: 0, g: G.deco });
    }
  }
  function head(B, P, h, pal) {
    const s = B.s;
    B.push(h.c, 0, 0, 0, h.k);
    if (P.head === 0) { B.E(0, 0.7, -1.4, 5.4, 5.7, 5.0, M.cloth, { k: 0.6, g: G.ear }); B.C(0, 4.2, -3.6, 0, 5.4, -6.2, 2.2, 0.4, M.cloth, { k: 0.6, g: G.ear }); }
    if (P.head === 4) for (let i = -2; i <= 2; i++) spike(B, i * 1.6, 2.8, -0.8, i * 2.6, 7, -1.6, 1.3, M.dark, { g: G.ear });
    B.E(0, 0, 0, 4.6, 4.5, 4.3, M.skin, { k: 1, g: G.head });
    switch (P.head) {
      case 0: B.E(0, 3.0, 0.9, 4.6, 1.8, 3.8, M.cloth, { k: 0.5, g: G.ear }); B.headEyes(0, 0, 0, 4.6, 4.5, 4.3, 26, -0.4, eyePattern('glow', s, pal[M.glow].ramp[4], 0)); break;
      case 1: B.E(0, 1.8, 0, 4.9, 3.4, 4.6, M.stone, { k: 0.5, g: G.ear }); for (const sd of [1, -1]) B.limb([[sd * 3.8, 2.6, 0], [sd * 6.2, 4.4, -0.6], [sd * 6.4, 7.2, -1]], 1.2, 0.3, M.horn, { k: 0.4, g: G.deco }); B.headEyes(0, 0, 0, 4.6, 4.5, 4.3, 26, -0.8, eyePattern('normal', s, 0, 0)); B.mouth(0, -2.8, 4.0, mouthPattern('smile', s), 0.5); break;
      case 2: B.E(0, -0.2, 2, 3.8, 4.2, 2.8, M.cloth2, { k: 0.4, g: G.head }); B.headEyes(0, 0.4, 2, 3.8, 4.2, 2.8, 26, 0.4, eyePattern('dot', s, 0, 0)); B.mouth(0, -2, 4.6, mouthPattern('teeth', s), 0.4); break;
      case 3: B.headEyes(0, 0, 0, 4.6, 4.5, 4.3, 26, 0, eyePattern('closed', s, 0, 0)); B.C(0, -2, 3, 0, -7, 2.6, 2.6, 0.6, M.white, { k: 0.6, g: G.deco }); for (const sd of [1, -1]) B.E(sd * 1.6, 1.6, 3.6, 1.1, 0.4, 0.4, M.white, { k: 0, g: G.head }); break;
      default: B.T(0, 1.8, 0, 4.4, 0.55, M.acc, { k: 0.2, g: G.deco }); B.headEyes(0, 0, 0, 4.6, 4.5, 4.3, 26, -0.4, eyePattern('angry', s, 0, 0)); B.mouth(0, -2.6, 4.0, mouthPattern('open', s), 0.5); break;
    }
    B.pop();
  }

  function humanoid(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const lean = (pose.atk || 0) * 1.2;
    const K = (BASES[P.body] || baseAventureiro)(B, P, pose, lean);
    arms(B, P, K, pose, mon.element);
    head(B, P, K.head, pal);
    if (mon.element === 'water') B.E(K.chest[0], K.chest[1], K.chest[2], 0.9, 1.1, 0.6, M.acc, { k: 0, g: G.deco });
    return B;
  }

  const SCALE = [1.08, 1.12, 0.95, 1.08, 0.9];
  Models.register('humanoid', {
    build: humanoid,
    scale: (mon) => SCALE[mon.parts.body] || 1.08,
    yaw: (mon) => (mon.parts.body === 4 ? { front: 28, side: 90, back: 152 } : { front: 20, side: 90, back: 160 }),
    hovers: () => false,
  });
})();
