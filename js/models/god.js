'use strict';
// =============================================================
// DEUSES — 5 bases: Divino (túnica), Colosso, Seráfico (orbe com
// anéis), Árvore Sagrada, Estelar. Cabeça = coroa/máscara/faces/
// auréola/olho; braços = braços, mãos de luz, asas; pernas = base
// flutuante, pedestal, túnica, pernas titânicas, cauda de cometa.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, flame, drop, spike, bolt, rockPlate,
    flameRing, bubble, zigSpike, spark, rockCluster, moss, featherWing, headSteady, wingGlide } = Models.kit;

  const barkPat = (s) => (x, y, z) => Math.sin(x * 2.6 / s + Math.sin(y * 0.9 / s) * 1.4) > 0.55;

  // ---------------- bases ----------------
  function baseDivino(B, P, ty, lean) {
    B.C(0, ty + 3.4, lean * 0.3, 0, ty - 3, 0, 3.4, 4.4, M.white, { k: 1, g: G.body });
    B.T(0, ty - 0.4, 0, 3.8, 0.55, M.metal, { k: 0.2, g: G.body });
    return { head: { c: [0, ty + 8.6, lean * 0.4], k: 1.25 }, sh: (sd) => [sd * 3.6, ty + 3.4, lean * 0.3], armK: 1, back: -2.8, lower: { ty, mat: M.white } };
  }
  function baseColosso(B, P, ty, lean) {
    B.X(0, ty + 1.4, lean * 0.3, 5.8, 5.0, 3.8, 2.2, M.stone, { k: 1, g: G.body });
    B.E(0, ty + 2.4, 2.6 + lean * 0.3, 3.8, 3.0, 1.4, M.metal, { k: 0.8, g: G.body });
    for (const sd of [1, -1]) B.E(sd * 6.0, ty + 4.2, 0, 2.8, 2.2, 2.8, M.stone, { k: 0.8, g: G.body });
    B.T(0, ty - 2.8, 0, 5.0, 0.9, M.metal, { k: 0.3, g: G.body });
    return { head: { c: [0, ty + 8.2, 0.8 + lean * 0.4], k: 1.02 }, sh: (sd) => [sd * 6.2, ty + 3.6, lean * 0.3], armK: 1.25, back: -2.8, lower: { ty: ty - 0.6, mat: M.stone } };
  }
  function baseSerafico(B, P, ty, lean, pose) {
    const spin = (pose.walk || 0) * 12;
    B.E(0, ty + 1, 0, 4.6, 4.6, 4.6, M.glow, { g: G.body });
    B.E(0, ty + 1.2, 2.6, 2.0, 2.0, 1.4, M.white, { k: 0.4, g: G.body });
    B.T(0, ty + 1, 0, 7.4, 0.85, M.metal, { k: 0, g: G.deco, rot: [spin, 90, 0] });
    B.T(0, ty + 1, 0, 6.9, 0.8, M.metal, { k: 0, g: G.deco, rot: [70 + spin, 80, 20] });
    return { head: { c: [0, ty + 8.2, lean * 0.4], k: 1.15 }, sh: (sd) => [sd * 4.6, ty + 2.4, 0], armK: 0.95, back: -3.6, lower: { ty: ty - 1.6, mat: M.white } };
  }
  function baseArvore(B, P, ty, lean) {
    const s = B.s;
    B.C(0, ty - 3.6, 0, 0, ty + 3.8, 0, 3.6, 3.0, M.wood, { k: 1, g: G.body, mat2: M.dark, pat: barkPat(s) });
    for (const sd of [1, -1]) B.limb([[sd * 2.4, ty + 3, 0], [sd * 5.4, ty + 5.4, -0.6], [sd * 6.4, ty + 7.8, -1.2]], 1.1, 0.6, M.wood, { k: 0.6, g: G.body });
    B.E(0, ty + 8.6, -2.8, 6.6, 4.2, 4.4, M.leaf, { k: 1.4, g: G.deco });
    for (const sd of [1, -1]) B.E(sd * 5.8, ty + 7.6, -1.8, 3.4, 2.8, 3.0, M.leaf, { k: 1.4, g: G.deco });
    for (const [x, y, z] of [[-3.6, ty + 10.8, -1.2], [2.8, ty + 11.4, -2.0], [5.8, ty + 8.8, 0.4], [-6.0, ty + 8.4, 0.2]]) B.E(x, y, z, 0.8, 0.8, 0.8, M.pink, { k: 0, g: G.deco });   // flores
    if (P.legs !== 1 && P.legs !== 3) for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.4; B.C(Math.cos(a) * 1.6, ty - 3.2, Math.sin(a) * 1.6, Math.cos(a) * 4.4, ty - 6.2, Math.sin(a) * 4.4, 1.2, 0.4, M.wood, { k: 0.6, g: G.tail }); }   // raízes
    return { head: { c: [0, ty + 7.2, 2.0 + lean * 0.4], k: 1.1 }, sh: (sd) => [sd * 3.0, ty + 2.6, 0.2], armK: 1, back: -2.8, lower: { ty: ty - 0.8, mat: M.wood } };
  }
  function baseEstelar(B, P, ty, lean, pose) {
    const tw = (pose.walk || 0) * 8;
    B.E(0, ty + 1, 0, 3.0, 3.0, 2.2, M.core, { g: G.body });
    for (let i = 0; i < 5; i++) {
      const a = (90 + i * 72 + tw) * Math.PI / 180;
      B.C(Math.cos(a) * 1.6, ty + 1 + Math.sin(a) * 1.6, 0, Math.cos(a) * 8.0, ty + 1 + Math.sin(a) * 8.0, -0.2, 2.9, 0.4, M.metal, { k: 1.0, g: G.body });
    }
    for (const [x, y, z, r] of [[-8.2, ty + 6.4, -1.4, 0.9], [8.4, ty - 2.4, -1.0, 1.1], [-6.2, ty - 5.0, 1.4, 0.7]]) B.E(x, y, z, r, r, r, M.acc, { k: 0, g: G.deco });   // planetinhas
    return { head: { c: [0, ty + 9.2, 0.8 + lean * 0.4], k: 1.15 }, sh: (sd) => [sd * 5.2, ty + 3.2, 0], armK: 0.95, back: -1.8, lower: { ty: ty - 1.2, mat: M.white } };
  }
  const BASES = [baseDivino, baseColosso, baseSerafico, baseArvore, baseEstelar];

  // ---------------- partes ----------------
  function lower(B, P, L, pose, base) {
    const ty = L.ty, w = pose.walk || 0;
    switch (P.legs) {
      case 1: B.X(0, 1.6, 0, 5, 1.6, 4, 0.5, M.stone, { k: 0, g: G.tail }); B.X(0, 3.6, 0, 4.2, 0.6, 3.4, 0.3, M.stone, { k: 0, g: G.tail }); break;
      case 3: for (const sd of [1, -1]) { B.C(sd * 2.2, ty - 3, 0, sd * 2.6, 1.4, w * sd * 1.6, 2, 1.8, M.skin, { k: 0.6, g: sd > 0 ? G.fl : G.fr }); B.E(sd * 2.6, 1, w * sd * 1.6 + 0.6, 2, 1, 2.4, M.metal, { k: 0.4, g: sd > 0 ? G.fl : G.fr }); } break;
      case 4: B.limb([[0, ty - 4, 0], [0.6, ty - 7, -2.4], [2, ty - 8.4, -5.4]], 3.4, 0.6, M.glow, { k: 1.2, g: G.tail }); break;
      case 2:
        B.C(0, ty - 2, 0, 0, base - 1.4, 0, 4.4, 6.6, L.mat, { k: 1.2, g: G.tail });
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + w * 0.3; spike(B, Math.cos(a) * 5.6, base - 0.6, Math.sin(a) * 5.6, Math.cos(a) * 7.4, base - 2.6 - (i % 2) * 0.8, Math.sin(a) * 7.4, 1.4, L.mat, { k: 0.6, g: G.tail }); }
        break;
      default:
        B.C(0, ty - 2, 0, 0, base + 0.6, 0, 4.0, 1.2, L.mat, { k: 1.2, g: G.tail });
        B.T(0, base - 0.4, 0, 3.8, 0.8, M.metal, { k: 0, g: G.tail });
        B.E(0, base - 0.6, 0, 2.6, 0.5, 2.6, M.glow, { k: 0, g: G.tail });
        break;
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
        case 2: B.C(0, 0, 0, X(sd * 4.6), Y(0.4), 1.2, 1, 0.8, M.skin, { k: 0.6, g }); B.E(X(sd * 4.8), Y(0.2), 1.4, 1.0, 1.0, 1.0, M.skin, { k: 0.3, g }); break;
        case 3: B.C(0, 0, 0, X(sd * 5.8), Y(-1.2), 1.2, 1.4, 1.2, M.metal, { k: 0.6, g }); B.E(X(sd * 6), Y(-1.8), 1.4, 1.5, 1.5, 1.5, M.metal, { k: 0.3, g }); break;
        default: B.C(0, 0, 0, X(sd * 2), Y(-0.4), 3, 1, 0.9, M.skin, { k: 0.6, g }); break;
      }
      B.pop();
    }
    if (P.arms === 4) { const a = K.sh(1), b = K.sh(-1); B.E((a[0] + b[0]) / 2, a[1] - 3.6 * K.armK, lean * 0.3 + 4 * K.armK, 2 * K.armK, 2 * K.armK, 2 * K.armK, M.core, { k: 0, g: G.deco }); }
    if (P.arms === 2) seraphWings(B, K, pose);
  }
  // Asas Seráficas (braços 2): asas de penas brancas com as pontas douradas, presas nas costas entre as omoplatas
  // (os braços ficam curtos, dos lados). Giram no ombro no ritmo da batida (pose.wing, Models.kit.featherWing).
  const SERAPH_WING = { L: [2.6, 3.2, 2.2], p1: 4.4, p2: 6.6, n1: 7, n2: 6, w: 1.4, r: 1.1, fan: 84, nTip: 4 };
  function seraphWings(B, K, pose) {
    const a = pose.wing || wingGlide, k = K.armK;
    for (const sd of [1, -1]) {
      const sh = K.sh(sd);
      B.push([sd * 1.6 * k, sh[1] + 1.2 * k, (K.back || -3.0) * k], 0, 0, 0, k * 1.45);
      featherWing(B, sd, [0, 0, 0], a, Object.assign({}, SERAPH_WING, { g: sd > 0 ? G.wingL : G.wingR, mat: M.white, feather: M.white, tipMat: M.metal }));
      B.pop();
    }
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
    headSpecial(B, el);
    B.pop();
  }

  // ---------------- parte especial (define o elemento) ----------------
  // Água "Cálice das Marés": cálice dourado sobre a cabeça transbordando água, anel de marés.
  // Eletricidade "Coroa de Raios": coroa de raios em volta da cabeça.
  // Fogo "Halo Solar": disco de sol atrás da cabeça com raios de fogo.
  // Terra "Orbe Terrestre": um pequeno planeta de terra e musgo flutuando ao lado, com anel de pedras.
  function headSpecial(B, el) {
    switch (el) {
      case 'water':
        B.C(0, 5.2, -0.4, 0, 7.4, -0.4, 0.5, 0.5, M.metal, { k: 0, g: G.deco });                         // haste
        B.C(0, 7.4, -0.4, 0, 9.6, -0.4, 1.0, 2.6, M.metal, { k: 0.3, g: G.deco });                       // taça
        B.E(0, 9.8, -0.4, 2.3, 0.7, 2.3, M.water, { k: 0.2, g: G.deco });
        for (const sd of [1, -1]) B.limb([[sd * 2.2, 9.6, -0.4], [sd * 3.6, 8.2, -0.2], [sd * 4.0, 5.8, 0.2]], 0.7, 0.4, M.water, { k: 0.2, g: G.deco });
        break;
      case 'electric': for (let i = 0; i < 5; i++) { const a = lerp(-1.1, 1.1, i / 4); bolt(B, Math.sin(a) * 3.6, 2.6 + Math.cos(a) * 1.4, -0.8, 5.6 - Math.abs(i - 2) * 0.6, i < 2 ? -1 : 1, G.deco, 1.0); } break;
      case 'fire':
        B.E(0, 1.2, -3.4, 6.2, 6.2, 0.6, M.flameCore, { k: 0, g: G.deco });
        flameRing(B, 0, 1.2, -3.6, 6.2, 12, 1.1, { a0: -Math.PI, a1: Math.PI * 0.83, len: 2.4, back: 0.05 });
        break;
      default: break;
    }
  }
  function bodySpecial(B, el, K) {
    const [hx, hy, hz] = K.head.c;
    switch (el) {
      case 'earth': {
        const ox = hx + 9.6, oy = hy - 0.6, oz = hz - 0.6;
        B.E(ox, oy, oz, 4.0, 4.0, 4.0, M.water, { k: 0, g: G.deco, mat2: M.moss, pat: (x, y, z) => Math.sin(x * 1.1) * Math.cos(z * 1.3) + Math.sin(y * 0.9) * 0.6 > 0.2 });
        B.T(ox, oy, oz, 5.8, 0.6, M.rock, { k: 0, g: G.deco, rot: [0, 25, 20] });
        rockCluster(B, ox - 4.2, oy - 1.8, oz, 0.8, 2, { spread: 1.4 });
        break;
      }
      case 'water': B.T(hx, hy - 7.0, hz - 0.6, 7.2, 0.55, M.water, { k: 0, g: G.deco, rot: [0, 0, 10] }); bubble(B, hx + 7.0, hy - 5.8, hz - 0.6, 1.2); break;
      case 'electric': spark(B, hx - 6.6, hy - 3.0, hz, 1.6); spark(B, hx + 6.4, hy - 5.4, hz, 1.3); break;
      default: break;
    }
  }

  function god(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const lean = (pose.atk || 0) * 1.2;
    const bobv = pose.walk ? Math.abs(pose.walk) * 0.6 : 0;
    const base = P.legs === 1 ? 3.2 : P.legs === 3 ? 6 : 4;
    const ty = base + 6 + bobv;
    const K = (BASES[P.body] || baseDivino)(B, P, ty, lean, pose);
    if (pose.wing) K.head.c = [K.head.c[0], K.head.c[1] + headSteady(pose), K.head.c[2]];   // em voo a cabeça fica mais parada
    lower(B, P, K.lower, pose, base);
    arms(B, P, K, ty, pose, lean);
    head(B, P, K.head, mon.element, pal);
    bodySpecial(B, mon.element, K);
    B.hover = P.legs === 1 || P.legs === 3 ? 0 : 3;
    return B;
  }

  const SCALE = [1.0, 0.92, 1.0, 0.95, 0.95];
  Models.register('god', {
    build: god,
    scale: (mon) => SCALE[mon.parts.body] || 1,
    yaw: () => ({ front: 16, side: 90, back: 164 }),
    hovers: (mon) => mon.parts.legs !== 1 && mon.parts.legs !== 3,
    // Asas Seráficas: voa (no pedestal, não)
    flies: (mon) => mon.parts.arms === 2 && mon.parts.legs !== 1,
  });
})();
