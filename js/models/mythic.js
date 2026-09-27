'use strict';
// =============================================================
// CRIATURAS MÍTICAS — 5 bases: Dragão, Grifo, Unicórnio, Quimera,
// Fênix (bípede). Cabeça = dragão/águia/unicórnio/três cabeças/leão;
// braços = asas ou patas dianteiras; pernas = patas traseiras e cauda.
// =============================================================
(() => {
  const { M, G, eyePattern, builder, flame, spike, bolt, rockPlate, quadLegs } = Models.kit;

  // ---------------- membros ----------------
  function frontLeg(B, P, g, hip, fz, fy, k) {
    const legR = (P.arms === 2 ? 1.8 : 1.55) * k, [x, y, z] = hip;
    B.C(x, y, z, x, 1.3 * k + fy, fz + 0.5 * k, legR, legR * 0.92, M.body, { k: 1.1, g });
    if (P.arms === 3) B.E(x, 0.9 * k + fy, fz + 0.8 * k, 1.6 * k, 1.0 * k, 1.6 * k, M.dark, { k: 0.4, g });
    else {
      B.E(x, 0.9 * k + fy, fz + 1 * k, 1.6 * k, 0.95 * k, 1.8 * k, M.body, { k: 0.6, g });
      for (const d of [-0.6, 0, 0.6]) B.C(x + d * k, 0.7 * k + fy, fz + 2.2 * k, x + d * k, 0.2 + fy, fz + (P.arms === 2 ? 3.4 : 2.8) * k, 0.38 * k, 0.12, M.claw, { k: 0, g });
    }
  }
  function hindLeg(B, P, g, hip, fz, fy, k) {
    const [x, y, z] = hip;
    B.E(x, y, z, 2.3 * k, 3.0 * k, 2.8 * k, M.body, { k: 1.5, g: G.body });
    B.C(x, y - 2.1 * k, z + 0.4, x, 1.3 * k + fy, fz + 0.9 * k, 1.45 * k, 1.25 * k, M.body, { k: 1.0, g });
    if (P.legs === 4) B.E(x, 0.9 * k + fy, fz + 1.3 * k, 1.5 * k, 1.0 * k, 1.5 * k, M.dark, { k: 0.4, g });
    else B.E(x, 0.9 * k + fy, fz + 1.4 * k, 1.55 * k, 0.95 * k, 1.8 * k, M.body, { k: 0.6, g });
  }
  function birdLeg(B, P, sd, g, hip, sw) {
    const [x, y, z] = hip, ph = sd * sw, lift = Math.max(0, ph) * 0.9;
    const th = P.legs === 1 ? 1.3 : 1;
    const knee = [x * 1.05, y - 2.6, z + 1.4], ank = [x * 1.1, 1.4 + lift, z + 0.2 + ph * 1.6];
    B.E(x, y, z, 2.0 * th, 2.4 * th, 2.2 * th, M.body, { k: 1.2, g: G.body });
    B.C(x, y - 1, z, knee[0], knee[1], knee[2], 1.2 * th, 0.9, P.legs === 1 ? M.body : M.beak, { k: 0.6, g });
    B.C(knee[0], knee[1], knee[2], ank[0], ank[1], ank[2], 0.9, 0.75, P.legs === 1 ? M.body : M.beak, { k: 0.5, g });
    if (P.legs === 4) B.E(ank[0], 0.9 + lift, ank[2] + 0.6, 1.4, 1.0, 1.5, M.dark, { k: 0.4, g });
    else for (const d of [-0.8, 0, 0.8]) B.C(ank[0], 1.0 + lift, ank[2], ank[0] + d, 0.3 + lift, ank[2] + 1.9, 0.4, 0.15, P.legs === 0 ? M.dark : M.beak, { k: 0, g });
  }
  function wings(B, P, W, pose) {
    if (!(P.arms === 0 || P.arms === 1 || P.arms === 4)) return;
    const flap = pose.walk ? Math.abs(pose.walk) * 12 : 0;
    const wingMat = P.arms === 4 ? M.glow : P.arms === 1 ? M.white : M.mark;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.wingL : G.wingR;
      B.push(W.at(sd), 0, 0, 0, W.k || 1);
      B.E(sd * 2.4, 4.0, -1.2, 0.5, 5.6, 4.0, wingMat, { k: 0.6, g, rot: [sd * 22, 0, sd * (-46 - flap)] });
      if (P.arms === 0) { spike(B, sd * -1.0, -0.2, 0, sd * 5.6, 8.0, -2.2, 0.75, M.body, { g }); spike(B, sd * 4.4, 6.6, -1.8, sd * 6.4, 1.2, -3.2, 0.4, M.body, { g }); }
      if (P.arms === 1) B.E(sd * 3.4, 5.6, -1.4, 0.45, 4.2, 3.0, M.mark, { k: 0.5, g, rot: [sd * 22, 0, sd * (-50 - flap)] });
      B.pop();
    }
  }
  function tail(B, P, T, pose) {
    const sway = pose.walk || 0;
    B.push(T.o, 0, T.pitch || 0, 0, T.k || 1);
    switch (P.legs) {
      case 1: B.limb([[0, 1, 0], [sway, 3, -3], [sway * 1.5, 6, -4]], 1.0, 0.7, M.body, { k: 0.8, g: G.tail }); B.E(sway * 1.6, 6.8, -4.2, 1.5, 1.8, 1.5, M.mark, { k: 0.8, g: G.tail }); break;
      case 2: B.limb([[0, 0, 0], [sway, -2, -3.6], [sway * 2, 2 - T.y, -6.4], [sway * 3, 2.4 - T.y, -9.6]], 2, 0.8, M.body, { k: 0.9, g: G.tail }); break;
      case 3: for (let i = -1; i <= 1; i++) B.E(i * 1.8 + sway, 3 - Math.abs(i), -3.6, 1.1, 1.4, 4.4, i === 0 ? M.acc : M.mark, { k: 0.6, g: G.tail, rot: [i * 18, -35, 0] }); break;
      case 4: B.limb([[0, 1.2, 0], [sway * 0.6, -1, -2.6], [sway, -3, -3.4]], 1.8, 1.0, M.body2, { k: 0.8, g: G.tail }); break;
      default: B.limb([[0, 0, 0], [sway, -1.2, -3.8], [sway * 2, 2.4 - T.y, -7]], 2.0, 0.8, M.body, { k: 0.9, g: G.tail }); spike(B, sway * 2, 2.4 - T.y, -7, sway * 2.4, 3.8 - T.y, -9.4, 1.4, M.mark, { g: G.tail }); break;
    }
    B.pop();
  }
  function quadrupede(B, P, pose, d) {
    quadLegs({ fx: d.fx, fz: d.fz, hx: d.hx, hz: d.hz, stride: 2 * d.k }, pose, (x, z0, fz, fy, g, sd, front) => {
      if (front) frontLeg(B, P, g, [x, d.by - 0.6, z0], fz, fy, d.fk || d.k);
      else hindLeg(B, P, g, [x, d.by - 0.3, z0], fz, fy, d.k);
    });
  }

  // ---------------- bases ----------------
  function baseDragao(B, P, pose, lean) {
    const by = 6.2 + (-Math.abs(pose.walk || 0) * 0.4);
    B.E(0, by, -1.2, 5.4, 5.0, 5.8, M.body, { g: G.body });
    B.E(0, by + 0.8, 2.6 + lean * 0.4, 5.4, 5.2, 4.4, M.body, { k: 2.4, g: G.body });
    for (let i = 0; i < 4; i++) B.E(0, by - 3.6, 2.6 - i * 2.0, 2.8, 0.55, 0.85, M.belly, { k: 0.4, g: G.body });
    for (let i = 0; i < 5; i++) spike(B, 0, by + 4.6 - Math.abs(i - 1) * 0.3, 1.4 - i * 2.0, 0, by + 6.8 - Math.abs(i - 1) * 0.5, 0.6 - i * 2.0, 1.2, M.mark, { k: 0.6, g: G.body });
    B.limb([[0, by + 2.4, 3.6], [0, by + 4.8, 5.2 + lean * 0.5], [0, by + 6.4, 5.6 + lean]], 3.2, 2.8, M.body, { k: 1.6, g: G.body });
    quadrupede(B, P, pose, { by, fx: 3.3, fz: 3.0, hx: 3.6, hz: -4.4, k: 1.22 });
    return { head: { c: [0, by + 8.4, 6.6 + lean], k: 1.3, neck: [0, by + 4.4, 5.0] }, wings: { at: (sd) => [sd * 4.0, by + 3.4, -1.4], k: 1.0 }, tail: { o: [0, by, -6.6], y: by, k: 1.0 }, back: { o: [0, by + 4.6, -1.6], k: 1 }, chest: [0, by + 1.6, 6.2 + lean * 0.4] };
  }
  function baseGrifo(B, P, pose, lean) {
    const by = 6.4 + (-Math.abs(pose.walk || 0) * 0.4);
    B.E(0, by, -1.4, 4.8, 4.4, 5.4, M.body, { g: G.body, rot: [0, -10, 0] });
    B.E(0, by + 1.8, 3.2 + lean * 0.4, 4.2, 4.8, 2.8, M.white, { k: 2.0, g: G.body });                            // peito de penas
    for (let i = -2; i <= 2; i++) spike(B, i * 1.4, by - 1.4, 4.6, i * 1.6, by - 3.8, 4.4, 1.0, M.white, { k: 0.6, g: G.body });
    for (const sd of [1, -1]) B.E(sd * 4.6, by + 2.4, -2.0, 0.6, 2.8, 4.6, M.mark, { k: 0.6, g: sd > 0 ? G.wingL : G.wingR, rot: [0, -14, sd * -10] });   // asas dobradas
    B.C(0, by + 3.2, 3.2, 0, by + 5.2, 4.4 + lean * 0.5, 3.2, 2.9, M.white, { k: 1.6, g: G.body });
    quadrupede(B, P, pose, { by, fx: 2.9, fz: 2.8, hx: 3.1, hz: -4.2, k: 1.15 });
    return { head: { c: [0, by + 7.4, 5.4 + lean], k: 1.3, neck: [0, by + 3.4, 3.4] }, wings: { at: (sd) => [sd * 4.0, by + 3.8, -1.4], k: 1.05 }, tail: { o: [0, by + 0.6, -7.6], y: by, k: 1 }, back: { o: [0, by + 4.2, -2.4], k: 0.9 }, chest: [0, by + 2.0, 6.0 + lean * 0.4] };
  }
  function baseUnicornio(B, P, pose, lean) {
    const by = 7.6 + (-Math.abs(pose.walk || 0) * 0.4);
    B.E(0, by, -1.4, 4.0, 4.2, 5.4, M.body, { g: G.body });
    B.E(0, by + 0.6, 2.8 + lean * 0.3, 3.8, 4.2, 3.4, M.body, { k: 2.0, g: G.body });
    B.limb([[0, by + 2.6, 3.6], [0, by + 5.4, 4.8 + lean * 0.5], [0, by + 7.2, 5.0 + lean]], 2.8, 2.4, M.body, { k: 1.4, g: G.body });
    for (let i = 0; i < 5; i++) B.E(0, by + 3.2 + i * 1.3, 2.4 + i * 0.3 + lean * 0.6, 1.1, 1.8, 1.6, M.acc, { k: 0.6, g: G.deco });   // crina
    quadrupede(B, P, pose, { by, fx: 2.5, fz: 3.0, hx: 2.7, hz: -4.6, k: 0.98 });
    return { head: { c: [0, by + 8.8, 6.0 + lean], k: 1.2, neck: [0, by + 3.2, 3.6] }, wings: { at: (sd) => [sd * 3.4, by + 3.2, -1.4], k: 0.95 }, tail: { o: [0, by + 1.2, -7.6], y: by, k: 0.9 }, back: { o: [0, by + 3.8, -2.0], k: 0.85 }, chest: [0, by + 1.0, 6.4 + lean * 0.3] };
  }
  function baseQuimera(B, P, pose, lean) {
    const by = 6.4 + (-Math.abs(pose.walk || 0) * 0.4);
    B.E(0, by, -1.2, 5.0, 4.6, 5.4, M.body, { g: G.body });
    B.E(0, by + 0.9, 2.5 + lean * 0.4, 5.4, 5.4, 4.4, M.body, { k: 2.6, g: G.body });
    // cabeça de cabra nas costas
    B.C(0, by + 3.8, -2.6, 0, by + 7.2, -3.4, 1.9, 1.6, M.body2, { k: 1.2, g: G.neck2 });
    B.E(0, by + 8.6, -2.8, 2.4, 2.2, 2.9, M.body2, { k: 1.0, g: G.neck2 });
    B.E(0, by + 7.9, -0.4, 1.3, 1.1, 1.6, M.belly, { k: 0.8, g: G.neck2 });
    for (const sd of [1, -1]) B.limb([[sd * 1.4, by + 10.2, -3.2], [sd * 3.6, by + 11.2, -5.2], [sd * 3.8, by + 9.4, -6.4]], 0.8, 0.3, M.horn, { k: 0.4, g: G.neck2 });
    B.headEyes(0, by + 8.6, -2.8, 2.4, 2.2, 2.9, 40, 0.4, eyePattern('normal', B.s, 0, 0));
    B.C(0, by + 2.0, 3.6, 0, by + 4.2, 4.8 + lean * 0.5, 3.6, 3.2, M.body, { k: 1.8, g: G.body });
    quadrupede(B, P, pose, { by, fx: 3.1, fz: 3.0, hx: 3.3, hz: -4.2, k: 1.2 });
    return { head: { c: [0, by + 6.8, 5.6 + lean], k: 1.3, neck: [0, by + 2.4, 3.4] }, wings: { at: (sd) => [sd * 4.2, by + 3.4, -1.0], k: 1 }, tail: { o: [0, by + 0.4, -7.8], y: by, k: 1 }, back: { o: [0, by + 4.2, 0.2], k: 0.85 }, chest: [0, by + 1.4, 6.4 + lean * 0.4] };
  }
  function baseFenix(B, P, pose, lean) {
    const sw = pose.walk || 0, bob = pose.walk ? 0.4 : 0;
    const hipY = 6.2 + bob;
    B.E(0, hipY + 3.8, 0, 4.4, 5.4, 4.2, M.body, { g: G.body, rot: [0, 18, 0] });
    B.E(0, hipY + 3.4, 2.6 + lean * 0.3, 3.2, 4.2, 1.8, M.belly, { k: 1.4, g: G.body });
    for (let i = -2; i <= 2; i++) B.C(i * 1.4, hipY + 6.8, -1.4, i * 2.0, hipY + 9.2, -3.6, 1.0, 0.3, M.acc, { k: 0.6, g: G.body });   // plumas nas costas
    for (const sd of [1, -1]) birdLeg(B, P, sd, sd > 0 ? G.hl : G.hr, [sd * 1.9, hipY, 0.2], sw);
    B.C(0, hipY + 7.0, 1.4, 0, hipY + 10.0, 3.0 + lean * 0.5, 2.3, 1.8, M.body, { k: 1.2, g: G.body });
    return { head: { c: [0, hipY + 11.0, 3.6 + lean], k: 1.2, neck: [0, hipY + 7.0, 1.6] }, wings: { at: (sd) => [sd * 3.8, hipY + 5.8, -0.8], k: 1.05 }, tail: { o: [0, hipY + 1.4, -3.4], pitch: 12, y: hipY, k: 0.95 }, back: { o: [0, hipY + 7.6, -2.6], k: 0.85 }, chest: [0, hipY + 4.2, 4.2 + lean * 0.3], biped: true };
  }
  const BASES = [baseDragao, baseGrifo, baseUnicornio, baseQuimera, baseFenix];

  // ---------------- cabeça e elemento ----------------
  function headAt(B, P, x, y, z, sc, g, s, pal) {
    B.E(x, y, z, 4.6 * sc, 4.3 * sc, 4.4 * sc, P.head === 1 ? M.white : M.body, { k: 1.3, g });
    switch (P.head) {
      case 0: B.E(x, y - 1.3 * sc, z + 3.4 * sc, 2.8 * sc, 1.9 * sc, 2.8 * sc, M.body, { k: 1.1, g }); for (const sd of [1, -1]) spike(B, x + sd * 2 * sc, y + 3 * sc, z - 1.4 * sc, x + sd * 3 * sc, y + 5.6 * sc, z - 5 * sc, 0.9 * sc, M.horn, { g }); break;
      case 1: B.C(x, y - 0.2 * sc, z + 3.4 * sc, x, y - 2.4 * sc, z + 6.2 * sc, 1.5 * sc, 0.3 * sc, M.beak, { k: 0.3, g }); break;
      case 2: B.E(x, y - 1.2 * sc, z + 3.6 * sc, 2.4 * sc, 2.2 * sc, 3 * sc, M.body, { k: 1.1, g }); B.C(x, y + 3.6 * sc, z + 1.4 * sc, x, y + 9 * sc, z + 3 * sc, 0.9 * sc, 0.12 * sc, M.metal, { k: 0.3, g }); for (let i = 0; i < 4; i++) B.E(x, y + 2 - i * 1.4, z - 3.4 * sc, 1.2, 1.6, 1.6, M.body2, { k: 0.6, g }); break;
      case 4: B.E(x, y + 0.2, z - 1.2, 6.2 * sc, 6 * sc, 4 * sc, M.mark, { k: 1.0, g: G.ear }); B.E(x, y - 1.2 * sc, z + 3.4 * sc, 2.3 * sc, 1.6 * sc, 1.8 * sc, M.belly, { k: 1, g }); break;
      default: B.E(x, y - 1.2 * sc, z + 3.2 * sc, 2.2 * sc, 1.6 * sc, 2.4 * sc, M.belly, { k: 1, g }); break;
    }
    B.headEyes(x, y, z, 4.6 * sc, 4.3 * sc, 4.4 * sc, 32, 0.1 * sc, eyePattern(P.head === 1 || P.head === 0 ? 'angry' : 'normal', s * sc, pal[M.glow].ramp[4], pal[M.core].ramp[4]));
  }
  function heads(B, P, h, s, pal) {
    const [hx, hy, hz] = h.c, k = h.k;
    if (P.head === 3) {
      const necks = [[-4.4 * k, hy - 0.6 * k, hz - 1.2 * k, G.neck2], [0, hy + 1.6 * k, hz, G.head], [4.4 * k, hy - 0.6 * k, hz - 1.2 * k, G.neck3]];
      for (const [x, y, z, g] of necks) { B.C(x * 0.3, h.neck[1], h.neck[2], x, y - 2 * k, z - 1, 1.9 * k, 1.6 * k, M.body, { k: 1.4, g }); headAt(B, P, x, y, z, 0.62 * k, g, s, pal); }
    } else headAt(B, P, hx, hy, hz, k, G.head, s, pal);
  }
  function deco(B, el, P, K) {
    const [hx, hy, hz] = K.head.c;
    switch (el) {
      case 'water': B.E(hx, hy + (P.head === 3 ? 3 : 4.8) * K.head.k, hz + 1.2, 1.2, 1.2, 1.2, M.core, { k: 0, g: G.deco }); break;
      case 'electric': for (const sd of [1, -1]) bolt(B, hx + sd * 2.2, hy + 3.4 * K.head.k, hz - 1.8, 5 * K.head.k, sd); break;
      case 'fire': B.E(K.chest[0], K.chest[1], K.chest[2], 1.8, 1.8, 1.2, M.core, { k: 0, g: G.body }); B.at(K.back.o, 0, 0, 0, K.back.k, () => flame(B, 0, 0, 0.2, 4.4, 1.6, { back: 1.8 })); break;
      default: B.at(K.back.o, 0, 0, 0, K.back.k, () => { for (let i = 0; i < 3; i++) rockPlate(B, 0, 0, 3.4 - i * 2.8, 2, 1, 1.3, [0, 0, i % 2 ? 14 : -14]); }); break;
    }
  }

  function mythic(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const lean = (pose.atk || 0) * 1.8;
    const K = (BASES[P.body] || baseDragao)(B, P, pose, lean);
    wings(B, P, K.wings, pose);
    tail(B, P, K.tail, pose);
    heads(B, P, K.head, B.s, pal);
    deco(B, mon.element, P, K);
    return B;
  }

  const SCALE = [0.9, 0.95, 0.92, 0.95, 0.95];
  Models.register('mythic', {
    build: mythic,
    scale: (mon) => SCALE[mon.parts.body] || 0.95,
    yaw: (mon) => (mon.parts.body === 4 ? { front: 26, side: 90, back: 154 } : null),
    hovers: () => false,
  });
})();
