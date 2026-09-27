'use strict';
// =============================================================
// RÉPTEIS — 5 bases: Lagarto, Tartaruga, Serpente, Crocodilo,
// Dinossauro (bípede). Cabeça = focinho/mandíbula/gola/chifres/capuz;
// braços = patas dianteiras; pernas = patas traseiras e cauda.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, pat, R, builder, spike, rockPlate, quadLegs } = Models.kit;

  // ---------------- peças compartilhadas ----------------
  function frontLeg(B, P, sd, g, hip, foot, lift, k, splay) {
    const legR = (P.arms === 1 || P.arms === 4 ? 1.9 : 1.55) * k;
    const [x, y, z] = hip, fz = foot, xo = x * splay;
    B.C(x * 0.9, y, z, xo, 1.2 * k + lift, fz + 0.6 * k, legR, legR * 0.9, M.body, { k: 1.0, g });
    B.E(xo, 0.9 * k + lift, fz + 1 * k, legR * 1.15, 0.9 * k, legR * 1.3, M.body, { k: 0.6, g });
    const cl = (P.arms === 3 ? 1.5 : 1) * k;
    for (const d of [-0.7, 0, 0.7]) B.C(xo + d * k, 0.7 * k + lift, fz + 2.1 * k, xo + d * 1.2 * k, 0.2 + lift, fz + 2.1 * k + cl, 0.4 * k, 0.12, M.claw, { k: 0, g });
    if (P.arms === 2) spike(B, xo, y - 0.6, z - 0.4, xo + sd * 2 * k, y - 0.2, z - 1.6 * k, 0.7 * k, M.horn, { g });
  }
  // braço que não toca o chão (dinossauro, serpente)
  function arm(B, P, sd, g, sh, k) {
    const legR = (P.arms === 1 || P.arms === 4 ? 1.3 : 1.05) * k;
    const [x, y, z] = sh;
    const el = [x + sd * 0.9 * k, y - 1.8 * k, z + 1.2 * k], hd = [x + sd * 0.7 * k, y - 3.0 * k, z + 2.6 * k];
    B.C(x, y, z, el[0], el[1], el[2], legR, legR * 0.85, M.body, { k: 0.6, g });
    B.C(el[0], el[1], el[2], hd[0], hd[1], hd[2], legR * 0.85, legR * 0.8, M.body, { k: 0.5, g });
    const cl = (P.arms === 3 ? 1.4 : 0.9) * k;
    for (const d of [-0.5, 0.5]) B.C(hd[0] + d * k, hd[1], hd[2], hd[0] + d * 1.3 * k, hd[1] - cl * 0.6, hd[2] + cl, 0.35 * k, 0.1, M.claw, { k: 0, g });
    if (P.arms === 2) spike(B, el[0], el[1] + 0.4, el[2] - 0.6, el[0] + sd * 1.6 * k, el[1] + 0.9, el[2] - 1.6 * k, 0.55 * k, M.horn, { g });
  }
  function hindLeg(B, P, sd, g, hip, foot, lift, k, splay) {
    const th = (P.legs === 3 ? 1.3 : 1) * k;
    const [x, y, z] = hip, xo = x * splay;
    B.E(x * 0.95, y + 1.6 * k, z, 2.2 * th, 2.6 * th, 2.6 * th, M.body, { k: 1.4, g: G.body });
    B.C(x, y, z + 0.3, xo, 1.2 * k + lift, foot + 0.8 * k, 1.5 * th, 1.3 * k, M.body, { k: 0.9, g });
    B.E(xo, 0.9 * k + lift, foot + 1.4 * k, 1.6 * k, 0.9 * k, 1.8 * k, M.body, { k: 0.6, g });
  }
  // cauda: pontos [x,y,z]; variantes da parte "pernas"
  function tail(B, P, pts, r0, r1, k = 1) {
    const rr = P.legs === 0 ? 1.25 : 1;
    B.limb(pts, r0 * rr, r1 * rr, M.body, { k: 1, g: G.tail });
    const e = pts[pts.length - 1], p = pts[pts.length - 2];
    if (P.legs === 1) B.E(e[0], e[1] + 0.4 * k, e[2] + (e[2] - p[2]) * 0.08, 2.3 * k, 2 * k, 2.3 * k, M.horn, { k: 0.4, g: G.tail });
    if (P.legs === 2) {
      for (let i = 1; i <= 3; i++) {
        const t = i / 4, a = Math.floor(t * (pts.length - 1)), f = t * (pts.length - 1) - a;
        const q = [lerp(pts[a][0], pts[a + 1][0], f), lerp(pts[a][1], pts[a + 1][1], f), lerp(pts[a][2], pts[a + 1][2], f)];
        const r = lerp(r0, r1, t);
        spike(B, q[0], q[1] + r * 0.6, q[2], q[0], q[1] + r + 1.8 * k, q[2] - 1.0 * k, 0.9 * k, M.horn, { g: G.tail });
      }
    }
  }
  const shellPat = (s, zc) => (x, y, z) => {
    const a = Math.atan2(z / s - zc, x / s);
    const r = Math.hypot(x / s, (z / s - zc) * 0.9);
    return (r > 2.2 && Math.abs(Math.sin(a * 3)) < 0.14) || Math.abs(r - 2.4) < 0.3 || Math.abs(r - 5.6) < 0.32;
  };

  // quadrúpede baixo (lagarto e crocodilo)
  function quadBody(B, P, pose, d) {
    const by = d.by, sw = (pose.walk || 0), sway = sw * 1.1;
    if (P.legs === 4) B.T(0, 1.6 * d.k, d.hz + 2, 5.2 * d.k, 1.8 * d.k, M.body, { k: 1, g: G.tail });
    quadLegs({ fx: d.fx, fz: d.fz, hx: d.hx, hz: d.hz, stride: 2 * d.k }, pose, (x, z0, fz, fy, g, sd, front) => {
      if (front) frontLeg(B, P, sd, g, [x, by - 0.4, z0], fz, fy, d.k, d.splay);
      else if (P.legs !== 4) hindLeg(B, P, sd, g, [x, by - 1.8, z0], fz, fy, d.k, d.splay);
    });
    if (P.legs !== 4) {
      const tz = d.tz;
      tail(B, P, [[0, by, tz], [sway, by - 1.4, tz - d.tl * 0.5], [sway * 2, 1.6, tz - d.tl]], d.tr, 1.0, d.k);
    }
  }

  // ---------------- bases ----------------
  function baseLagarto(B, mon, pose, P) {
    const s = B.s, lean = (pose.atk || 0) * 1.8, bob = -Math.abs(pose.walk || 0) * 0.25;
    const bw = 5.4, bh = 3.8, bl = 5.6, by = 4.4 + bob;
    B.E(0, by, -1, bw, bh, bl, M.body, { g: G.body, mat2: M.mark, pat: (x, y) => Math.abs(x / s) < 1.1 && y > (by + bh * 0.62) * s });
    B.E(0, by - 1.2, 0.6, bw * 0.72, bh * 0.55, bl * 0.72, M.belly, { k: 1.1, g: G.body });
    quadBody(B, P, pose, { by, fx: bw * 0.72, fz: 2.8, hx: bw * 0.74, hz: -3.6, splay: 1.25, k: 1.1, tz: -bl + 0.6, tl: 6.5, tr: 2.6 });
    return {
      head: { c: [0, by + 4.2, bl + 0.4 + lean], k: 1.35 },
      back: { o: [0, by + bh, -1], k: 1 },
    };
  }

  function baseTartaruga(B, mon, pose, P) {
    const s = B.s, lean = (pose.atk || 0) * 1.4, bob = pose.walk ? 0.2 : 0;
    const by = 4.6 + bob, sw = pose.walk || 0;
    B.E(0, by + 1.4, -0.6, 6.6, 4.8, 7.2, M.shell, { k: 0.5, g: G.deco, mat2: M.shellLine, pat: shellPat(s, -0.6) });
    B.T(0, by - 1.0, -0.6, 6.5, 0.9, M.belly, { k: 0.4, g: G.deco });
    B.E(0, by - 1.7, -0.4, 5.6, 1.5, 6.4, M.belly, { k: 0.8, g: G.body });
    B.C(0, by - 0.6, 5.0, 0, by + 0.2, 6.6 + lean, 1.9, 1.7, M.body, { k: 1.0, g: G.body });   // pescoço
    const tuck = P.legs === 4;   // "Corpo Enrolado": recolhida no casco
    quadLegs({ fx: 5.0, fz: 3.6, hx: 5.0, hz: -4.2, stride: 1.4 }, pose, (x, z0, fz, fy, g, sd, front) => {
      if (tuck) { B.E(x * 1.05, by - 1.8, z0, 1.4, 1.0, 1.4, M.body, { k: 0.6, g }); return; }
      if (front) frontLeg(B, P, sd, g, [x, by - 1.2, z0], fz, fy, 0.9, 1.12);
      else hindLeg(B, P, sd, g, [x, by - 2.0, z0], fz, fy, 0.85, 1.1);
    });
    if (!tuck) tail(B, P, [[0, by - 1.4, -6.6], [sw, 1.6, -9.2]], 1.3, 0.5, 0.7);
    return {
      head: { c: [0, by + 1.6, 8.0 + lean], k: 1.2 },
      back: { o: [0, by + 6.1, -0.8], k: 0.9 },
    };
  }

  function baseSerpente(B, mon, pose, P) {
    const s = B.s, lean = (pose.atk || 0) * 2.2, sw = pose.walk || 0;
    const cr = P.legs === 0 ? 2.5 : 2.1;
    const bellyPat = (x, y, z) => z > 0.6 * s && y > 2.8 * s;
    B.T(0, cr, -1.4, 4.6, cr, M.body, { k: 1, g: G.body });                       // espiral no chão
    B.T(sw * 0.3, cr * 2 + 0.6, -1.6, 3.3, cr * 0.9, M.body, { k: 1.2, g: G.body });
    if (P.legs === 4) B.T(0, cr * 3 + 1.0, -1.8, 2.3, cr * 0.8, M.body, { k: 1.2, g: G.body });   // volta extra
    // corpo erguido em S
    const up = [[0, cr * 2 + 1, 0.6], [sw * 0.5, 8.6, 2.2 + lean * 0.3], [0, 12.0, 2.2 + lean * 0.8]];
    B.limb(up, 2.4, 1.9, M.body, { k: 1.2, g: G.body, mat2: M.belly, pat: bellyPat });
    // ponta da cauda saindo da espiral
    const tip = [[3.6, 1.4, -4.4], [5.8, 1.1, -6.2 + sw], [7.4, 1.8, -7.2 + sw]];
    tail(B, P, tip, 1.5, 0.4, 0.7);
    if (P.legs === 2) for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; spike(B, Math.cos(a) * 4.6, cr * 2, -1.4 + Math.sin(a) * 4.6, Math.cos(a) * 5.2, cr * 2 + 2.2, -1.4 + Math.sin(a) * 5.2, 0.8, M.horn, { g: G.tail }); }
    if (P.legs === 3) for (const sd of [1, -1]) hindLeg(B, P, sd, sd > 0 ? G.hl : G.hr, [sd * 4.2, 2.4, -2.2], -2.2 + sd * sw * 1.4, 0, 0.8, 1.12);   // perninhas sob a espiral
    return {
      head: { c: [0, 13.4, 3.8 + lean], k: 1.3 },
      arms: { at: (sd) => [sd * 1.9, 10.0, 2.8 + lean * 0.5], k: 0.72 },
      back: { o: [0, 9.2, 0.4], pitch: -70, k: 0.72 },
    };
  }

  function baseCrocodilo(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 2, bob = pose.walk ? 0.2 : 0;
    const bw = 5.8, bh = 3.2, bl = 6.8, by = 3.6 + bob;
    B.E(0, by, -1.2, bw, bh, bl, M.body, { g: G.body });
    B.E(0, by - 1.0, 0, bw * 0.8, bh * 0.5, bl * 0.8, M.belly, { k: 1.0, g: G.body });
    for (let i = 0; i < 5; i++) for (const sd of [1, -1]) B.E(sd * 1.7, by + bh * 0.9, 3.4 - i * 2.3, 0.9, 0.6, 0.9, M.mark, { k: 0.4, g: G.body });
    quadBody(B, P, pose, { by: by + 0.6, fx: bw * 0.78, fz: 3.4, hx: bw * 0.8, hz: -4.2, splay: 1.35, k: 0.9, tz: -bl + 1, tl: 8, tr: 2.8 });
    return {
      head: { c: [0, by + 2.0, bl + 1.0 + lean], k: 1.25, snout: 1.15 },
      back: { o: [0, by + bh + 0.3, -1.8], k: 1.05 },
    };
  }

  function baseDinossauro(B, mon, pose, P) {
    const s = B.s, lean = (pose.atk || 0) * 1.8, sw = pose.walk || 0;
    const by = 7.4 + (-Math.abs(pose.walk || 0) * 0.4);
    B.E(0, by, -0.6, 4.8, 4.8, 5.0, M.body, { g: G.body, rot: [0, -20, 0], mat2: M.mark, pat: (x, y) => Math.abs(x / s) < 1.1 && y > (by + 3.2) * s });
    B.E(0, by - 0.8, 1.8, 3.6, 3.4, 3.4, M.belly, { k: 1.4, g: G.body, rot: [0, -20, 0] });
    B.C(0, by + 2.0, 2.8, 0, by + 3.8, 4.4 + lean * 0.5, 3.0, 2.6, M.body, { k: 1.6, g: G.body });   // pescoço
    const th = P.legs === 3 ? 1.3 : 1;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.hl : G.hr;
      const ph = sd * sw, fz = 0.4 + ph * 2.0, lift = Math.max(0, ph) * 1.1;
      const knee = by * 0.45 + lift;
      B.E(sd * 3.2, by - 1.4, -1.0, 2.5 * th, 3.2 * th, 3.0 * th, M.body, { k: 1.4, g: G.body });
      B.C(sd * 3.4, by - 3.0, -0.6, sd * 3.5, knee, -1.8 + ph, 1.8 * th, 1.4, M.body, { k: 0.9, g });
      B.C(sd * 3.5, knee, -1.8 + ph, sd * 3.5, 1.2 + lift, fz, 1.4, 1.2, M.body, { k: 0.6, g });
      B.E(sd * 3.5, 0.9 + lift, fz + 1.0, 1.8, 0.9, 2.2, M.body, { k: 0.6, g });
      for (const d of [-0.7, 0, 0.7]) B.C(sd * 3.5 + d, 0.7 + lift, fz + 2.6, sd * 3.5 + d * 1.2, 0.2 + lift, fz + 3.4, 0.4, 0.12, M.claw, { k: 0, g });
    }
    const tl = [[0, by + 0.2, -4.4], [sw, by - 0.8, -7.8], [sw * 2, by - 2.2, -10.6]];
    if (P.legs === 4) { tail(B, P, tl.slice(0, 2), 2.8, 1.8, 1); B.T(sw * 1.4, by - 2.2, -9.0, 2.4, 1.2, M.body, { k: 0.8, g: G.tail, rot: [90, 90, 0] }); }
    else tail(B, P, tl, 2.8, 0.9, 1);
    return {
      head: { c: [0, by + 5.8, 5.4 + lean], k: 1.4 },
      arms: { at: (sd) => [sd * 3.0, by + 1.6, 3.6 + lean * 0.4], k: 0.85 },
      back: { o: [0, by + 4.0, -1.6], pitch: 15, k: 1 },
    };
  }

  const BASES = [baseLagarto, baseTartaruga, baseSerpente, baseCrocodilo, baseDinossauro];

  // ---------------- cabeça e parte especial ----------------
  function head(B, P, h, el, pal) {
    const s = B.s;
    B.push(h.c, 0, 0, 0, h.k);
    const hw = P.head === 1 ? 4.8 : P.head === 4 ? 3.9 : 4.4;
    if (P.head === 2) B.E(0, 0.8, -1.6, 7.2, 5.4, 1.2, M.acc, { k: 0.8, g: G.ear });
    if (P.head === 4) { B.E(0, 1, -1.6, 6, 5.6, 1.6, M.body2, { k: 0.8, g: G.ear }); B.E(0, 0.6, -1.2, 3.2, 3.6, 1.2, M.belly, { k: 0.2, g: G.ear }); }
    B.E(0, 0, 0, hw, 3.8, 4.6, M.body, { k: 1.4, g: G.head });
    const snL = (P.head === 1 ? 5.2 : 3) * (h.snout || 1);
    B.E(0, -0.8, 3 + snL * 0.4, hw * 0.78, 2.3, snL, M.body, { k: 1.2, g: G.head });
    B.E(0, -2.1, 2.4 + snL * 0.3, hw * 0.65, 0.9, snL * 0.9, M.belly, { k: 0.8, g: G.head });
    for (const sd of [1, -1]) B.E(sd * 1.2, 0.9, 3 + snL * 1.05, 0.35, 0.35, 0.3, M.dark, { k: 0, g: G.head });
    if (P.head === 3) {
      for (const sd of [1, -1]) spike(B, sd * 2.3, 2.8, 0.8, sd * 3.2, 7, 2.4, 1.1, M.horn, { g: G.head });
      spike(B, 0, 0.8, 3 + snL * 0.9, 0, 3.4, 4 + snL * 0.9, 0.8, M.horn, { g: G.head });
    }
    const eyeY = P.head === 1 ? 2.8 : 0.8;
    if (P.head === 1) for (const sd of [1, -1]) B.E(sd * 2.4, 2.6, 0.6, 1.5, 1.4, 1.5, M.body, { k: 0.8, g: G.head });
    const slit = P.head === 1 || P.head === 4;
    B.headEyes(0, 0, 0, hw, 3.8, 4.6, P.head === 1 ? 32 : 38, eyeY, eyePattern(slit ? 'slit' : 'normal', s, pal[M.glow].ramp[4], slit ? packRgba(226, 196, 58, 255) : 0));
    if (P.head === 1) B.mouth(0, -1.7, 3 + snL * 0.95, mouthPattern('teeth', s), 0.4);
    else if (P.head !== 4) B.mouth(0, -1.9, 3 + snL * 0.95, mouthPattern(P.head === 3 ? 'fangs' : P.head === 2 ? 'open' : 'smile', s), 0.45);
    if (P.head === 4) B.mouth(0, -2.6, 3 + snL * 0.9, () => pat(['.R.', '.R.', 'R.R'], { R }), 0.4);
    if (el === 'fire') for (const sd of [1, -1]) { spike(B, sd * 2.4, 2.6, -1.4, sd * 3.6, 6.4, -3, 1.1, M.dark, { g: G.head }); B.E(sd * 3.6, 6.4, -3, 0.7, 0.8, 0.7, M.core, { k: 0, g: G.head }); }
    B.pop();
  }

  function back(B, el, bk) {
    if (el === 'fire') return;   // o fogo fica nos chifres da cabeça
    B.push(bk.o, 0, bk.pitch || 0, 0, bk.k || 1);
    switch (el) {
      case 'water': B.E(0, 1.8, 0, 0.8, 3.2, 5.2, M.acc, { k: 0.8, g: G.deco }); break;
      case 'electric': for (let i = 0; i < 3; i++) { spike(B, 0, -0.4, 2.5 - i * 3, 0, 3.2, 1.6 - i * 3, 1.1, M.acc); B.E(0, 3.3, 1.6 - i * 3, 0.5, 0.5, 0.5, M.core, { k: 0, g: G.deco }); } break;
      default: for (let i = 0; i < 3; i++) rockPlate(B, 0, 0.3, 3 - i * 3.2, 2.2 - i * 0.2, 1.1, 1.4, [0, 0, i % 2 ? 12 : -12]); break;
    }
    B.pop();
  }

  function reptile(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const K = (BASES[P.body] || baseLagarto)(B, mon, pose, P);
    if (K.arms) for (const sd of [1, -1]) arm(B, P, sd, sd > 0 ? G.armL : G.armR, K.arms.at(sd), K.arms.k);
    head(B, P, K.head, mon.element, pal);
    back(B, mon.element, K.back);
    return B;
  }

  const SCALE = [0.98, 0.98, 0.95, 0.92, 0.92];
  Models.register('reptile', {
    build: reptile,
    scale: (mon) => SCALE[mon.parts.body] || 0.98,
    yaw: (mon) => (mon.parts.body === 2 || mon.parts.body === 4 ? { front: 26, side: 90, back: 154 } : null),
    hovers: () => false,
  });
})();
