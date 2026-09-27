'use strict';
// =============================================================
// FELINOS — 5 bases: Gato, Leão, Guepardo, Esfinge (sentada),
// Gatuno (bípede). Cabeça = rosto/orelhas/juba; braços = patas
// dianteiras; pernas = patas traseiras e cauda.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, flame, spike, rockPlate, quadLegs } = Models.kit;

  const stripePat = (s, y0) => (x, y, z) => Math.sin(z * 1.35 / s) > 0.55 && y > y0 * s;
  const spotPat = (s) => (x, y, z) => Math.sin(x * 2.1 / s + 1.3) * Math.sin(z * 2.3 / s) * Math.sin(y * 1.9 / s + 0.7) > 0.3;

  // ---------------- patas ----------------
  function frontLeg(B, P, g, hip, fz, fy, k) {
    const r = 1.35 * k, [x, y, z] = hip;
    B.C(x, y, z, x, 1.3 * k + fy, fz + 0.5 * k, r, r * 0.9, M.body, { k: 1.1, g });
    B.E(x, 0.9 * k + fy, fz + 1.0 * k, 1.5 * k, 0.95 * k, 1.7 * k, P.arms === 4 ? M.glow : M.body, { k: 0.7, g });
    if (P.arms === 0 || P.arms === 2) for (const d of [-0.6, 0, 0.6]) B.C(x + d * k, 0.7 * k + fy, fz + 2.2 * k, x + d * k, 0.2 + fy, fz + (P.arms === 2 ? 3.4 : 2.7) * k, 0.35 * k, 0.12, M.claw, { k: 0, g });
  }
  function armLimb(B, P, g, sh, el, hd, k) {
    const r = 1.2 * k;
    B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], r * 1.1, r, M.body, { k: 0.9, g });
    B.C(el[0], el[1], el[2], hd[0], hd[1], hd[2], r, r * 0.9, M.body, { k: 0.7, g });
    B.E(hd[0], hd[1], hd[2], 1.3 * k, 1.3 * k, 1.3 * k, P.arms === 4 ? M.glow : M.body, { k: 0.5, g });
    if (P.arms === 0 || P.arms === 2) for (const d of [-0.5, 0, 0.5]) B.C(hd[0] + d * k, hd[1] - 0.4 * k, hd[2] + 0.9 * k, hd[0] + d * k, hd[1] - (P.arms === 2 ? 2.2 : 1.4) * k, hd[2] + 1.8 * k, 0.32 * k, 0.1, M.claw, { k: 0, g });
  }
  const legTh = (P) => (P.legs === 0 || P.legs === 4 ? 1.3 : 1);
  function hindLeg(B, P, g, hip, fz, fy, k) {
    const th = legTh(P) * k, [x, y, z] = hip;
    B.E(x, y, z, 2.0 * th, 2.9 * th, 2.7 * th, M.body, { k: 1.5, g: G.body });
    B.C(x, y - 2.2 * k, z + 0.6, x, 1.3 * k + fy, fz + 1 * k, 1.3 * th, 1.15 * k, M.body, { k: 1.0, g });
    B.E(x, 0.9 * k + fy, fz + 1.5 * k, 1.4 * k, 0.9 * k, 1.7 * k, M.body, { k: 0.6, g });
  }
  function bipedLeg(B, P, sd, g, hip, sw) {
    const th = legTh(P), [x, y, z] = hip;
    const ph = sd * sw, lift = Math.max(0, ph) * 1.1;
    const knee = [x * 1.06, y - 2.8, z + 1.8 + ph], ank = [x * 1.1, 2.8 + lift, z - 1.0 + ph * 1.4], ft = [x * 1.1, 0.9 + lift, z + 1.4 + ph * 1.8];
    B.E(x, y, z, 1.9 * th, 2.6 * th, 2.3 * th, M.body, { k: 1.3, g: G.body });
    B.C(x, y - 1.0, z, knee[0], knee[1], knee[2], 1.4 * th, 1.1, M.body, { k: 0.9, g });
    B.C(knee[0], knee[1], knee[2], ank[0], ank[1], ank[2], 1.1, 0.9, M.body, { k: 0.7, g });
    B.C(ank[0], ank[1], ank[2], ft[0], ft[1], ft[2] - 0.5, 0.9, 0.9, M.body, { k: 0.5, g });
    B.E(ft[0], ft[1], ft[2], 1.3, 0.85, 1.7, M.body, { k: 0.5, g });
  }
  // cauda relativa a T.o; tip = ponta (para a chama)
  function tail(B, P, el, T, pose) {
    const sway = (pose.walk || 0) * 1.0;
    let tip;
    B.push(T.o, T.yaw || 0, T.pitch || 0, 0, T.k || 1);
    if (T.wrap) {                                                   // enrolada no chão (esfinge)
      const r = P.legs === 3 ? 1.9 : 1.1, ext = P.legs === 1 ? 1.35 : 1;
      const pts = [[0, 0, 0], [4.4 * ext, -0.8, 1.0], [5.6 * ext, -1.0, 4.0 * ext], [4.2 * ext, -0.8, 7.0 * ext]];
      B.limb(pts, r, r * 0.75, M.body, { k: 0.9, g: G.tail });
      tip = pts[3];
    } else switch (P.legs) {
      case 1: B.limb([[0, 1, 0], [sway, 3.8, -3], [sway * 1.4, 8, -3.4], [sway * 1.8, 10.5, -1.8]], 1.1, 0.8, M.body, { k: 0.8, g: G.tail }); tip = [sway * 1.8, 11, -1.8]; break;
      case 3: B.E(sway, 4.4, -2, 2.2, 4.4, 2.2, M.body, { k: 1.3, g: G.tail, rot: [0, 30, 0] }); tip = [sway * 1.5, 7.6, -3.2]; break;
      default: B.limb([[0, 1, 0], [sway, 3.5, -2.6], [sway * 1.5, 6.8, -3.2]], 1.1, 0.75, M.body, { k: 0.8, g: G.tail }); tip = [sway * 1.5, 7.6, -3.2]; break;
    }
    if (T.tuft && !T.wrap && P.legs !== 3) B.E(tip[0], tip[1] - 0.6, tip[2], 1.4, 1.6, 1.4, M.body2, { k: 0.8, g: G.tail });
    if (el === 'fire') flame(B, tip[0], tip[1] - 0.2, tip[2], 4, 1.4, { back: 0.4 });
    B.pop();
  }
  function quadrupede(B, P, pose, d) {
    quadLegs({ fx: d.fx, fz: d.fz, hx: d.hx, hz: d.hz, stride: 2 * d.k }, pose, (x, z0, fz, fy, g, sd, front) => {
      if (front) frontLeg(B, P, g, [x, d.by - 0.6, z0], fz, fy, d.k);
      else hindLeg(B, P, g, [x, d.by - 0.3, z0], fz, fy, d.k);
    });
  }
  const bodyOpt = (P, s, by, extra) => Object.assign({ g: G.body }, P.arms === 3 ? { mat2: M.body2, pat: stripePat(s, by * 0.95) } : {}, extra || {});

  // ---------------- bases ----------------
  function baseGato(B, mon, pose, P) {
    const s = B.s, lean = pose.atk ? 2 : 0, by = 7.2 + (pose.walk ? 0.35 : 0);
    const bw = 4.0, bh = 3.7, bl = 6.4;
    B.E(0, by, -1.4, bw, bh, bl, M.body, bodyOpt(P, s, by));
    B.E(0, by + 0.5, 2.8 + lean * 0.4, bw * 0.95, bh * 1.05, bh, M.body, { k: 2.2, g: G.body });
    B.E(0, by - 1.3, 1.2, bw * 0.6, bh * 0.5, bl * 0.6, M.belly, { k: 1.2, g: G.body });
    const hy = by + 6.8, hz = 5.2 + lean;
    B.C(0, by + 1.5, 3.8, 0, hy - 2.6, hz - 1.2, 2.8, 2.6, M.body, { k: 1.6, g: G.body });
    quadrupede(B, P, pose, { by, fx: bw * 0.55, fz: 3.4, hx: bw * 0.62, hz: -4.9, k: 1 });
    return { head: { c: [0, hy, hz], k: 1 }, tail: { o: [0, by, -bl - 0.6], k: 1 }, back: [0, by + bh * 0.72, -1.2], spots: [[1.8, by + bh * 0.7, 0], [-1.4, by + bh * 0.6, -3]] };
  }

  function baseLeao(B, mon, pose, P) {
    const s = B.s, lean = pose.atk ? 2 : 0, by = 8.6 + (pose.walk ? 0.35 : 0);
    const bw = 4.8, bh = 4.4, bl = 6.6;
    B.E(0, by, -1.4, bw, bh, bl, M.body, bodyOpt(P, s, by));
    B.E(0, by + 0.9, 2.8 + lean * 0.4, bw * 1.12, bh * 1.2, bh * 1.05, M.body, { k: 2.6, g: G.body });   // ombros largos
    B.E(0, by - 1.1, 2.4, bw * 0.7, bh * 0.6, bl * 0.5, M.belly, { k: 1.2, g: G.body });
    const hy = by + 7.4, hz = 5.8 + lean;
    B.C(0, by + 2.0, 4.2, 0, hy - 2.8, hz - 1.4, 3.6, 3.2, M.body, { k: 1.8, g: G.body });
    for (let i = 0; i < 10; i++) {                                                      // juba curta emoldurando a cabeça
      const a = (i / 9) * Math.PI * 1.3 - Math.PI * 0.65, ux = Math.sin(a), uy = Math.cos(a);
      B.C(ux * 3.6, hy - 0.6 + uy * 3.4, hz - 2.4, ux * 6.4, hy - 0.8 + uy * 5.4, hz - 3.6, 1.9, 0.5, M.body2, { k: 0.8, g: G.ear });
    }
    quadrupede(B, P, pose, { by, fx: bw * 0.6, fz: 3.6, hx: bw * 0.64, hz: -5.2, k: 1.25 });
    return { head: { c: [0, hy, hz], k: 1.1 }, tail: { o: [0, by + 0.4, -bl - 0.6], k: 1.05, tuft: true }, back: [0, by + bh * 0.75, -1.4], spots: [[2.2, by + bh * 0.7, 0], [-1.8, by + bh * 0.6, -3.2]] };
  }

  function baseGuepardo(B, mon, pose, P) {
    const s = B.s, lean = pose.atk ? 2.2 : 0, by = 9.8 + (pose.walk ? 0.35 : 0);
    B.E(0, by, 1.4 + lean * 0.3, 3.3, 3.8, 3.8, M.body, { g: G.body, mat2: M.dark, pat: spotPat(s) });   // peito fundo
    B.E(0, by + 0.6, -3.6, 2.6, 2.6, 4.8, M.body, { k: 2.2, g: G.body, mat2: M.dark, pat: spotPat(s) }); // lombo longo e fino
    B.E(0, by - 1.4, 1.6, 2.2, 2.0, 2.6, M.belly, { k: 1.2, g: G.body });
    const hy = by + 5.8, hz = 5.8 + lean;
    B.C(0, by + 1.6, 3.4, 0, hy - 2.2, hz - 1.0, 2.2, 2.0, M.body, { k: 1.4, g: G.body });
    quadrupede(B, P, pose, { by, fx: 2.0, fz: 2.8, hx: 2.3, hz: -6.4, k: 0.82 });
    return { head: { c: [0, hy, hz], k: 0.84 }, tail: { o: [0, by + 0.4, -8.4], pitch: 12, k: 0.95 }, back: [0, by + 3.0, -2.8], spots: [[1.4, by + 2.6, 0.4], [-1.2, by + 2.2, -4.2]] };
  }

  function baseEsfinge(B, mon, pose, P) {
    const s = B.s, lean = pose.atk ? 1.6 : 0;
    const th = legTh(P);
    B.E(0, 7.4, -0.8, 4.2, 5.8, 3.9, M.body, bodyOpt(P, s, 5, { rot: [0, -32, 0] }));   // tronco sentado (inclinado para trás)
    B.E(0, 8.8, 1.8 + lean * 0.3, 3.4, 4.4, 2.4, M.belly, { k: 1.4, g: G.body });
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.hl : G.hr;
      B.E(sd * 3.1, 3.4, -2.2, 2.4 * th, 3.2 * th, 3.6 * th, M.body, { k: 1.4, g: G.body });   // coxas dobradas
      B.E(sd * 3.0, 0.9, 1.4, 1.5, 0.9, 2.0, M.body, { k: 0.6, g });                          // pés traseiros
      frontLeg(B, P, sd > 0 ? G.fl : G.fr, [sd * 2.1, 8.2, 2.6], 3.2 + (pose.walk || 0) * sd * 0.6, 0, 1);
    }
    const hy = 14.8, hz = 2.8 + lean;
    B.C(0, 10.4, 1.4, 0, hy - 2.6, hz - 1.0, 2.9, 2.7, M.body, { k: 1.6, g: G.body });
    return { head: { c: [0, hy, hz], k: 1 }, tail: { o: [0, 2.4, -4.8], wrap: true, k: 1 }, back: [0, 11.2, -2.6], spots: [[1.8, 9.6, -2.0], [-1.6, 7.4, -3.0]] };
  }

  function baseGatuno(B, mon, pose, P) {
    const s = B.s, lean = pose.atk ? 1.6 : 0, sw = pose.walk || 0;
    const hipY = 8.2 + (pose.walk ? 0.4 : 0);
    B.E(0, hipY + 2.6, 0, 2.9, 3.2, 2.5, M.body, bodyOpt(P, s, hipY + 1));
    B.E(0, hipY + 6.4, 0.4 + lean * 0.3, 3.7, 3.6, 2.9, M.body, { k: 1.8, g: G.body });
    B.E(0, hipY + 6.0, 2.4 + lean * 0.3, 2.4, 2.8, 1.2, M.belly, { k: 1.2, g: G.body });
    for (const sd of [1, -1]) bipedLeg(B, P, sd, sd > 0 ? G.hl : G.hr, [sd * 2.1, hipY, -0.4], sw);
    for (const sd of [1, -1]) {
      const swing = -sd * sw * 1.4 + (pose.atk && sd > 0 ? 2.8 : 0);
      armLimb(B, P, sd > 0 ? G.armL : G.armR, [sd * 3.6, hipY + 7.6, 0.4], [sd * 4.8, hipY + 4.4, 1.4 + swing * 0.5], [sd * 4.6, hipY + 1.4, 2.6 + swing], 1);
    }
    const hy = hipY + 11.8, hz = 1.8 + lean;
    B.C(0, hipY + 8.0, 0.8, 0, hy - 2.6, hz - 1.0, 2.2, 2.0, M.body, { k: 1.4, g: G.body });
    return { head: { c: [0, hy, hz], k: 0.98 }, tail: { o: [0, hipY + 0.6, -2.2], k: 1 }, back: [0, hipY + 7.4, -2.4], spots: [[1.6, hipY + 6.8, 2.0], [-1.4, hipY + 3.0, 1.8]] };
  }

  const BASES = [baseGato, baseLeao, baseGuepardo, baseEsfinge, baseGatuno];

  // ---------------- cabeça e elemento ----------------
  function head(B, P, h, el, pal) {
    const s = B.s;
    B.push(h.c, 0, 0, 0, h.k);
    if (P.head === 1) B.E(0, -0.2, -1.3, 6.6, 6.3, 4.6, M.body2, { k: 1, g: G.ear });
    B.E(0, 0, 0, 5.0, 4.6, 4.5, M.body, { k: 1.3, g: G.head });
    B.E(0, -1.6, 3.6, 2.4, 1.6, 1.7, M.belly, { k: 1.1, g: G.head });
    B.E(0, -0.8, 4.8, 0.8, 0.6, 0.6, M.pink, { k: 0, g: G.head });
    if (P.head === 3) for (const sd of [1, -1]) B.C(sd * 1.1, -2.4, 4, sd * 1.2, -5.4, 4.3, 0.55, 0.18, M.claw, { k: 0, g: G.head });
    for (const sd of [1, -1]) {
      const eh = P.head === 2 ? 5.2 : 4.3;
      B.C(sd * 3.1, 3, -0.6, sd * 3.9, 3 + eh, -1.2, 1.9, 0.3, M.body, { k: 0.8, g: G.ear });
      B.C(sd * 3.2, 3.4, -0.1, sd * 3.8, 2.4 + eh, -0.6, 0.9, 0.2, M.pink, { k: 0, g: G.ear });
      if (P.head === 2) {
        B.C(sd * 3.9, 3 + eh, -1.2, sd * 4.1, 5 + eh, -1.3, 0.5, 0.15, M.dark, { k: 0, g: G.ear });
        B.E(sd * 4.6, -1.4, 1.2, 1.2, 1.4, 1.0, M.body, { k: 0.8, g: G.head });
      }
    }
    if (P.head === 4) B.E(0, 2.6, 3.6, 0.9, 1.1, 0.5, M.core, { k: 0, g: G.head });
    const ep = eyePattern(P.head === 4 ? 'glow' : 'slit', s, pal[M.glow].ramp[4], packRgba(214, 190, 60, 255));
    B.headEyes(0, 0, 0, 5.0, 4.6, 4.5, 30, 0.5, ep);
    if (P.head === 1 || P.head === 3) B.mouth(0, -2.7, 4.2, mouthPattern('fangs', s));
    if (el === 'electric') for (let i = -1; i <= 1; i++) spike(B, i * 1.8, 2.2, -3, i * 2.6, 5, -5.6, 1.1, M.acc);
    if (el === 'water') B.E(0, 3.6, -1.2, 0.7, 1.6, 1.6, M.acc, { k: 0.6, g: G.head });
    B.pop();
  }
  function bodyDeco(B, el, K) {
    if (el === 'fire') for (const [x, y, z] of K.spots) B.E(x, y, z, 1, 0.5, 1.3, M.acc, { k: 0, g: G.body });
    else if (el === 'water') B.E(K.back[0], K.back[1], K.back[2], 0.8, 2.2, 3.4, M.acc, { k: 0.8, g: G.body });
    else if (el === 'earth') for (const [x, y, z] of K.spots) rockPlate(B, x * 0.9, y + 0.2, z + 0.5, 1.4, 0.8, 1.6, [x > 0 ? 20 : -20, 0, x > 0 ? 20 : -15]);
  }

  function feline(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const K = (BASES[P.body] || baseGato)(B, mon, pose, P);
    tail(B, P, mon.element, K.tail, pose);
    head(B, P, K.head, mon.element, pal);
    bodyDeco(B, mon.element, K);
    return B;
  }

  const SCALE = [1, 0.95, 0.95, 0.98, 0.92];
  Models.register('feline', {
    build: feline,
    scale: (mon) => SCALE[mon.parts.body] || 1,
    yaw: (mon) => (mon.parts.body === 4 ? { front: 22, side: 90, back: 158 } : mon.parts.body === 3 ? { front: 26, side: 90, back: 154 } : null),
    hovers: () => false,
  });
})();
