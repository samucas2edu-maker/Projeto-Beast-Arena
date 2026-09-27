'use strict';
// =============================================================
// CANINOS — 5 bases: Lobo, Buldogue, Galgo, Felpudo, Lobisomem.
// Cabeça = focinho/orelhas; braços = patas dianteiras (braços no
// lobisomem); pernas = patas traseiras e cauda.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, flame, drop, spike, bolt, rockPlate, quadLegs } = Models.kit;

  // ---------------- patas ----------------
  const armR = (P) => (P.arms === 2 ? 1.75 : P.arms === 3 ? 1.15 : 1.45);
  function frontLeg(B, P, sd, g, hip, fz, fy, k) {
    const r = armR(P) * k, [x, y, z] = hip;
    B.C(x, y, z, x * 1.03, 1.3 * k + fy, fz + 0.4, r, r * 0.92, M.body, { k: 1.1, g });
    B.E(x * 1.03, 0.9 * k + fy, fz + 0.9 * k, r * 1.12, 0.95 * k, r * 1.28, P.arms === 2 ? M.body : M.belly, { k: 0.7, g });
    if (P.arms === 1) for (const d of [-0.65, 0, 0.65]) B.E(x * 1.03 + d * k, 0.55 * k + fy, fz + 2.1 * k, 0.42 * k, 0.42 * k, 0.55 * k, M.claw, { k: 0, g });
    if (P.arms === 4) spike(B, x * 1.06, y - 2.4 * k, z - 0.6, x * 1.35, y - 3.1 * k, z - 2.4 * k, 0.6 * k, M.horn, { g });
  }
  function armLimb(B, P, sd, g, sh, el, hd, k) {
    const r = armR(P) * k;
    B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], r * 1.15, r, M.body, { k: 1.0, g });
    B.C(el[0], el[1], el[2], hd[0], hd[1], hd[2], r, r * 0.92, M.body, { k: 0.8, g });
    B.E(hd[0], hd[1], hd[2], r * 1.2, r * 1.25, r * 1.2, P.arms === 2 ? M.body : M.belly, { k: 0.6, g });
    if (P.arms === 1) for (const d of [-0.6, 0, 0.6]) B.C(hd[0] + d * k, hd[1] - 0.6 * k, hd[2] + 0.8 * k, hd[0] + d * 1.2 * k, hd[1] - 1.8 * k, hd[2] + 1.6 * k, 0.4 * k, 0.12, M.claw, { k: 0, g });
    if (P.arms === 4) spike(B, el[0], el[1], el[2] - 0.6 * k, el[0] + sd * 0.8 * k, el[1] + 0.6 * k, el[2] - 2.6 * k, 0.6 * k, M.horn, { g });
  }
  function hindLeg(B, P, g, hip, fz, fy, k) {
    const th = (P.legs === 2 ? 1.25 : 1) * k, [x, y, z] = hip;
    B.E(x, y, z, 2.1 * th, 2.8 * th, 2.6 * th, M.body, { k: 1.5, g: G.body });
    B.C(x, y - 2.0 * k, z + 0.3, x, 1.3 * k + fy, fz + 0.8 * k, 1.35 * th, 1.2 * k, M.body, { k: 1.0, g });
    B.E(x, 0.9 * k + fy, fz + 1.3 * k, 1.45 * k, 0.9 * k, 1.75 * k, M.belly, { k: 0.6, g });
  }
  function bipedLeg(B, P, sd, g, hip, sw) {
    const th = P.legs === 2 ? 1.25 : 1, [x, y, z] = hip;
    const ph = sd * sw, lift = Math.max(0, ph) * 1.1;
    const knee = [x * 1.08, y - 3.0, z + 2.0 + ph], ank = [x * 1.12, 3.0 + lift, z - 1.0 + ph * 1.4], ft = [x * 1.12, 0.9 + lift, z + 1.6 + ph * 1.8];
    B.E(x, y, z, 2.3 * th, 3.0 * th, 2.6 * th, M.body, { k: 1.4, g: G.body });
    B.C(x, y - 1.2, z, knee[0], knee[1], knee[2], 1.7 * th, 1.4, M.body, { k: 1.0, g });
    B.C(knee[0], knee[1], knee[2], ank[0], ank[1], ank[2], 1.4, 1.1, M.body, { k: 0.8, g });
    B.C(ank[0], ank[1], ank[2], ft[0], ft[1], ft[2] - 0.6, 1.1, 1.0, M.body, { k: 0.6, g });
    B.E(ft[0], ft[1], ft[2], 1.5, 0.9, 1.9, M.belly, { k: 0.6, g });
  }
  function tail(B, P, el, T, pose) {
    const sway = (pose.walk || 0) * 0.8;
    B.push(T.o, 0, T.pitch || 0, 0, T.k || 1);
    switch (P.legs) {
      case 1: B.E(sway, 4.4, -2.4, 2.4, 3.9, 2.3, M.body, { k: 1.4, g: G.tail, rot: [0, 35, 0] }); B.E(sway * 1.3, 7.4, -3.8, 1.7, 1.7, 1.6, M.mark, { k: 1.0, g: G.tail }); break;
      case 3: B.E(sway, 4.2, -2.4, 2.6, 4.3, 2.4, M.body, { k: 1.4, g: G.tail, rot: [0, 30, 0] }); B.E(sway * 1.3, 7.9, -4.3, 1.6, 1.7, 1.5, M.white, { k: 1.2, g: G.tail }); break;
      case 4: B.E(0, 1.6, -0.4, 1.6, 1.6, 1.5, M.mark, { k: 1, g: G.tail }); break;
      default: B.limb([[0, 1.4, 0], [sway, 4.2, -2.2], [sway * 1.4, 7, -2.8]], 1.35, 0.9, M.body, { k: 0.9, g: G.tail }); B.E(sway * 1.4, 7.2, -2.8, 1.2, 1.4, 1.2, M.mark, { k: 0.8, g: G.tail }); break;
    }
    if (el === 'fire' && P.legs !== 4) flame(B, sway * 1.4, 6.6, -2.8, 3.4, 1.3, { back: 0.6 });
    B.pop();
  }

  // ---------------- bases ----------------
  function quadrupede(B, P, pose, d) {
    quadLegs({ fx: d.fx, fz: d.fz, hx: d.hx, hz: d.hz, stride: 2 * d.k }, pose, (x, z0, fz, fy, g, sd, front) => {
      if (front) frontLeg(B, P, sd, g, [x, d.by - 0.6, z0], fz, fy, d.k);
      else hindLeg(B, P, g, [x, d.by - 0.4, z0], fz, fy, d.k);
    });
  }

  // proporções "chibi" (estilo criaturas de jogo): cabeça grande, corpo curto e redondo, pernas curtas e grossas
  function baseLobo(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.8, by = 5.4 + (-Math.abs(pose.walk || 0) * 0.3);
    B.E(0, by, -0.8, 4.5, 4.2, 4.6, M.body, { g: G.body });
    B.E(0, by + 0.6, 2.2 + lean * 0.4, 4.4, 4.4, 3.8, M.body, { k: 2.4, g: G.body });
    B.E(0, by - 1.3, 1.4, 3.0, 2.4, 3.0, M.belly, { k: 1.2, g: G.body });
    const hy = by + 6.4, hz = 4.4 + lean;
    B.C(0, by + 1.4, 2.8, 0, hy - 3.4, hz - 1.8, 3.3, 3.0, M.body, { k: 1.8, g: G.body });
    quadrupede(B, P, pose, { by, fx: 2.7, fz: 2.6, hx: 2.9, hz: -3.4, k: 1.18 });
    return { head: { c: [0, hy, hz], k: 1.3 }, tail: { o: [0, by + 0.6, -5.2], k: 1.1 }, back: { o: [0, by + 3.6, -0.8], k: 1 }, chest: [0, by + 0.8, 5.6 + lean * 0.4] };
  }

  function baseBuldogue(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.6, by = 4.6 + (-Math.abs(pose.walk || 0) * 0.3);
    B.E(0, by, -0.6, 5.6, 4.4, 4.4, M.body, { g: G.body });
    B.E(0, by + 0.8, 2.2 + lean * 0.4, 5.9, 4.8, 4.0, M.body, { k: 2.6, g: G.body });
    B.E(0, by - 1.0, 1.8, 4.0, 2.6, 2.8, M.belly, { k: 1.2, g: G.body });
    const hy = by + 5.8, hz = 4.6 + lean;
    B.C(0, by + 1.6, 2.8, 0, hy - 3.4, hz - 1.8, 4.0, 3.6, M.body, { k: 1.8, g: G.body });
    quadrupede(B, P, pose, { by, fx: 3.8, fz: 2.4, hx: 3.9, hz: -3.0, k: 1.35 });
    return { head: { c: [0, hy, hz], k: 1.42 }, tail: { o: [0, by + 0.6, -4.8], k: 0.9 }, back: { o: [0, by + 3.8, -0.8], k: 1.1 }, chest: [0, by + 1.0, 6.0 + lean * 0.4] };
  }

  function baseGalgo(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 2, by = 7.2 + (-Math.abs(pose.walk || 0) * 0.3);
    B.E(0, by, 1.4 + lean * 0.3, 3.6, 4.2, 3.6, M.body, { g: G.body });                 // peito fundo
    B.E(0, by + 0.8, -2.0, 2.6, 2.8, 3.2, M.body, { k: 2.0, g: G.body });              // cintura fina
    B.E(0, by + 0.5, -4.4, 3.0, 3.2, 2.4, M.body, { k: 2.0, g: G.body });              // quadril
    B.E(0, by - 1.6, 1.6, 2.4, 2.2, 2.6, M.belly, { k: 1.2, g: G.body });
    const hy = by + 7.2, hz = 5.4 + lean;
    B.C(0, by + 2.2, 3.0, 0, hy - 3.0, hz - 1.6, 2.4, 2.1, M.body, { k: 1.4, g: G.body });   // pescoço longo
    quadrupede(B, P, pose, { by, fx: 2.3, fz: 2.6, hx: 2.5, hz: -4.6, k: 1.0 });
    return { head: { c: [0, hy, hz], k: 1.12 }, tail: { o: [0, by + 0.6, -6.4], pitch: 25, k: 0.95 }, back: { o: [0, by + 3.0, -2.0], k: 0.85 }, chest: [0, by + 0.4, 4.8 + lean * 0.3] };
  }

  function baseFelpudo(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.4, by = 6.0 + (-Math.abs(pose.walk || 0) * 0.4);
    B.E(0, by, -0.6, 6.2, 6.0, 6.2, M.body, { g: G.body });                            // bola de pelo
    for (let i = 0; i < 16; i++) {                                                       // tufos
      const a = i / 16 * Math.PI * 2, e = (i % 4 - 1.5) * 0.35;
      const nx = Math.cos(a) * Math.cos(e), ny = Math.sin(e) + 0.1, nz = Math.sin(a) * Math.cos(e);
      B.C(nx * 5.4, by + ny * 5.2, -0.6 + nz * 5.4, nx * 7.0, by + ny * 6.6 + 0.4, -0.6 + nz * 7.0, 1.5, 0.3, M.body, { k: 1.0, g: G.body });
    }
    B.E(0, by + 0.8, 4.6, 4.4, 3.6, 2.0, M.belly, { k: 1.6, g: G.body });                // peito fofo
    quadrupede(B, P, pose, { by: by - 3.2, fx: 2.8, fz: 2.4, hx: 3.0, hz: -2.8, k: 0.92 });
    return { head: { c: [0, by + 4.2, 4.2 + lean], k: 1.25 }, tail: { o: [0, by + 2.8, -6.0], k: 1.0 }, back: { o: [0, by + 5.6, -1.4], k: 0.9 }, chest: [0, by + 0.4, 6.2] };
  }

  function baseLobisomem(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.6, sw = pose.walk || 0, bob = pose.walk ? 0.3 : 0;
    const hipY = 6.2 + bob;
    B.E(0, hipY + 2.4, 0, 3.8, 3.4, 3.0, M.body, { g: G.body });                         // abdômen
    B.E(0, hipY + 6.0, 0.8 + lean * 0.3, 5.0, 4.6, 3.8, M.body, { k: 2.0, g: G.body, rot: [0, 14, 0] });   // peitoral largo
    B.E(0, hipY + 5.6, 3.4 + lean * 0.3, 3.3, 3.4, 1.6, M.belly, { k: 1.4, g: G.body });  // pelo do peito
    for (let i = -2; i <= 2; i++) spike(B, i * 1.4, hipY + 8.6, -1.6, i * 1.8, hipY + 10.0, -3.6, 1.3, M.mark, { k: 0.8, g: G.body });   // juba nas costas
    for (const sd of [1, -1]) bipedLeg(B, P, sd, sd > 0 ? G.hl : G.hr, [sd * 2.6, hipY, -0.4], sw);
    for (const sd of [1, -1]) {
      const sidesw = -sd * sw * 1.4 + (pose.atk > 0 && sd > 0 ? 2.6 : 0);
      armLimb(B, P, sd, sd > 0 ? G.armL : G.armR, [sd * 4.8, hipY + 7.6, 0.8], [sd * 6.0, hipY + 4.4, 1.6 + sidesw * 0.5], [sd * 5.8, hipY + 1.8, 3.0 + sidesw], 1.1);
    }
    const hy = hipY + 11.4, hz = 3.0 + lean;
    B.C(0, hipY + 8.2, 1.4, 0, hy - 3.2, hz - 1.4, 3.0, 2.8, M.body, { k: 1.6, g: G.body });
    return { head: { c: [0, hy, hz], k: 1.25 }, tail: { o: [0, hipY + 0.8, -2.6], pitch: 10, k: 1.05 }, back: { o: [0, hipY + 7.0, -2.8], pitch: -35, k: 1 }, chest: [0, hipY + 5.6, 4.6 + lean * 0.3] };
  }

  const BASES = [baseLobo, baseBuldogue, baseGalgo, baseFelpudo, baseLobisomem];

  // ---------------- cabeça e elemento ----------------
  function head(B, P, h, el, pal) {
    const s = B.s;
    B.push(h.c, 0, 0, 0, h.k);
    const hw = P.head === 2 ? 5.8 : P.head === 1 ? 5.0 : 5.3;
    B.E(0, 0, 0, hw, 5.0, 4.7, M.body, { k: 1.4, g: G.head });
    const snL = (P.head === 2 ? 1.6 : P.head === 1 || P.head === 0 ? 2.8 : 2.3) * 0.7;   // focinho curto (estilo fofo)
    const snW = P.head === 2 ? 3.4 : P.head === 1 ? 2.2 : 2.6;
    B.E(0, -1.7, 3.4 + snL * 0.25, snW, 1.9, snL, M.belly, { k: 1.2, g: G.head });
    B.E(0, -1.0, 3.7 + snL * 0.95, P.head === 4 ? 1.4 : 1.1, 0.9, 0.8, M.dark, { k: 0, g: G.head });
    if (P.head === 2) for (const sd of [1, -1]) B.E(sd * 1.8, -2.8, 3.7, 1.5, 1.35, 1.35, M.belly, { k: 0.8, g: G.head });
    for (const sd of [1, -1]) {
      switch (P.head) {
        case 0: B.C(sd * 2.9, 3.2, -0.9, sd * 3.8, 7.8, -1.4, 1.8, 0.3, M.body, { k: 0.8, g: G.ear }); B.C(sd * 3.0, 3.6, -0.3, sd * 3.7, 6.8, -0.8, 0.8, 0.2, M.pink, { k: 0, g: G.ear }); break;
        case 1: B.C(sd * 2.7, 3.2, -0.7, sd * 4.5, 8.0, -1.3, 2.2, 0.35, M.body, { k: 0.8, g: G.ear }); B.C(sd * 2.9, 3.8, 0, sd * 4.3, 7.0, -0.7, 1.05, 0.2, M.belly, { k: 0, g: G.ear }); break;
        case 2: B.E(sd * 5.2, 0.8, -0.4, 1.4, 2.8, 2.0, M.mark, { k: 0.7, g: G.ear, rot: [0, 0, sd * 25] }); break;
        case 3: B.E(sd * 3.4, 4.2, -1.0, 1.9, 1.9, 1.0, M.body, { k: 0.8, g: G.ear }); B.E(sd * 3.5, 4.3, -0.3, 1.0, 1.0, 0.5, M.pink, { k: 0, g: G.ear }); break;
        default: B.E(sd * 5.1, -1.8, 0.3, 1.4, 3.9, 1.6, M.mark, { k: 0.8, g: G.ear, rot: [0, 0, sd * 12] }); break;
      }
    }
    if (P.head === 3) for (let i = -2; i <= 2; i++) spike(B, i * 1.8, 1.2, -3.2, i * 2.6, 3.2, -5.8, 1.6, M.mark, { k: 0.9, g: G.head });
    const ep = eyePattern(P.head === 3 ? 'angry' : 'normal', s, pal[M.glow].ramp[4], pal[M.core].ramp[4]);
    B.headEyes(0, 0, 0, hw, 5.0, 4.7, 30, -0.2, ep);
    B.mouth(0, -3.0, 3.4 + snL * 0.75, mouthPattern(P.head === 2 ? 'teeth' : P.head === 0 ? 'fangs' : 'open', s), 0.5);
    switch (el) {
      case 'fire': flame(B, 0, 3.8, -1.4, 4.6, 1.6, { back: 1.4 }); break;
      case 'electric': for (const sd of [-1, 1]) bolt(B, sd * 1.2, 3.8, -1.6, 4.6, sd); break;
      case 'water': drop(B, 0, 5.4, -1.2, 1.1); break;
      default: rockPlate(B, 0, 4.0, -0.8, 1.7, 0.9, 1.4); break;
    }
    B.pop();
  }
  function bodyDeco(B, el, K) {
    if (el === 'electric') B.E(K.chest[0], K.chest[1], K.chest[2], 1.5, 1.4, 1.2, M.acc, { k: 0, g: G.body });
    else if (el === 'water') B.at(K.back.o, 0, K.back.pitch || 0, 0, K.back.k, () => B.E(0, 0, -0.4, 0.9, 2.4, 3.8, M.acc, { k: 0.8, g: G.body }));
    else if (el === 'earth') B.at(K.back.o, 0, K.back.pitch || 0, 0, K.back.k, () => rockPlate(B, 0, 0.2, 0.2, 2.6, 0.9, 3.0));
  }

  function canine(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const K = (BASES[P.body] || baseLobo)(B, mon, pose, P);
    tail(B, P, mon.element, K.tail, pose);
    head(B, P, K.head, mon.element, pal);
    bodyDeco(B, mon.element, K);
    return B;
  }

  const SCALE = [1, 1, 0.95, 1, 0.88];
  Models.register('canine', {
    build: canine,
    scale: (mon) => SCALE[mon.parts.body] || 1,
    yaw: (mon) => (mon.parts.body === 4 ? { front: 22, side: 90, back: 158 } : null),
    hovers: () => false,
  });
})();
