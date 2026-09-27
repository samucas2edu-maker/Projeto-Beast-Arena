'use strict';
// =============================================================
// AVES — 5 bases: Pássaro, Pinguim, Avestruz, Águia, Beija-flor.
// Cabeça = bico/rosto; braços = asas; pernas = pernas e cauda.
// =============================================================
(() => {
  const { M, G, eyePattern, builder, spike, elementCrest } = Models.kit;

  // ---------------- bases ----------------
  function basePassaro(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.6;
    const legH = P.legs === 1 ? 7 : 3.6;
    const by = legH + 5 + (-Math.abs(pose.walk || 0) * 0.4);
    const bw = 5, bh = 5.2, bd = 4.8;
    B.E(0, by, 0, bw, bh, bd, M.body, { g: G.body });
    B.E(0, by - 0.8, 2.2, bw * 0.7, bh * 0.72, bd * 0.6, M.belly, { k: 1.2, g: G.body });
    return {
      head: { c: [0, by + bh + 2.8, 1.4 + lean], k: 1.15 },
      wings: { at: (sd) => [sd * bw, by, 0], k: 1 },
      legs: { hip: (sd) => [sd * 1.8, by - bh * 0.7, 0.4], k: 1 },
      tail: { o: [0, by, -4.6], k: 1 },
      hover: 0,
    };
  }

  function basePinguim(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.2, wad = (pose.walk || 0) * 6;
    const legH = P.legs === 1 ? 5 : 1.6;
    const by = legH + 6.6 + (-Math.abs(pose.walk || 0) * 0.3);
    B.E(0, by, 0, 4.8, 6.9, 4.4, M.body, { g: G.body, rot: [0, 0, wad] });
    B.E(0, by - 0.8, 1.9, 3.8, 5.8, 3.0, M.white, { k: 1.4, g: G.body, rot: [0, 0, wad] });
    return {
      head: { c: [0, by + 6.8, 0.8 + lean * 0.6], k: 1.1 },
      wings: { at: (sd) => [sd * 4.4, by + 2.8, -0.2], roll: (sd) => sd * -100, k: 0.78 },
      legs: { hip: (sd) => [sd * 1.8, legH + 1.4, 0.8], k: 1.05 },
      tail: { o: [0, by - 5.4, -3.8], k: 0.7 },
      hover: 0,
    };
  }

  function baseAvestruz(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.6;
    const legH = P.legs === 1 ? 8.4 : 6.4;
    const by = legH + 3.4 + (-Math.abs(pose.walk || 0) * 0.5);
    B.E(0, by, -0.6, 5.2, 4.4, 5.4, M.body, { g: G.body });
    B.E(0, by + 1.4, -3.8, 4.4, 3.6, 3.2, M.mark, { k: 1.6, g: G.body });             // plumagem fofa traseira
    B.limb([[0, by + 1.6, 3.4], [0, by + 4.4, 4.4 + lean * 0.5], [0, by + 6.8, 4.2 + lean]], 2.2, 1.7, M.body, { k: 1.0, g: G.head });   // pescoço
    return {
      head: { c: [0, by + 8.8, 4.8 + lean], k: 1.05 },
      wings: { at: (sd) => [sd * 4.6, by + 0.8, -0.4], k: 0.82 },
      legs: { hip: (sd) => [sd * 2.3, by - 2.4, 0.2], k: 1.4, thigh: true },
      tail: { o: [0, by + 2.4, -6.0], k: 0.9 },
      hover: 0,
    };
  }

  function baseAguia(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.8;
    const legH = P.legs === 1 ? 5.6 : 3.4;
    const by = legH + 5.4 + (-Math.abs(pose.walk || 0) * 0.4);
    B.E(0, by, -0.4, 5.2, 5.4, 6.4, M.body, { g: G.body, rot: [0, 42, 0] });           // corpo quase horizontal
    B.E(0, by + 1.2, 3.2, 4.2, 4.4, 2.8, M.belly, { k: 1.4, g: G.body });              // peito largo
    for (let i = 0; i < 7; i++) {                                                       // colar de penas
      const a = (i / 6 - 0.5) * Math.PI * 1.1;
      B.C(Math.sin(a) * 3.2, by + 4.6, 3.6 + Math.cos(a) * 1.2, Math.sin(a) * 4.4, by + 2.4, 3.4 + Math.cos(a) * 1.8, 1.0, 0.2, M.mark, { k: 0.5, g: G.body });
    }
    return {
      head: { c: [0, by + 7.0, 4.8 + lean], k: 1.2, eyes: 'angry' },
      wings: { at: (sd) => [sd * 4.4, by + 2.6, -1.2], roll: (sd) => sd * 30, k: 1.3 },
      legs: { hip: (sd) => [sd * 2.2, by - 4.0, 0.6], k: 1.25, thigh: true },
      tail: { o: [0, by - 1.8, -6.0], pitch: 22, k: 1.5 },
      hover: 0,
    };
  }

  function baseBeijaFlor(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.6, wig = pose.walk || 0;
    const hov = 7 + Math.abs(wig) * 0.8;
    const by = hov + 5;
    B.E(0, by, 0, 3.2, 4.6, 3.0, M.body, { g: G.body, rot: [0, -28, 0] });            // corpo fino inclinado
    B.E(0, by - 0.4, 1.2, 2.3, 3.4, 1.6, M.belly, { k: 1.0, g: G.body, rot: [0, -28, 0] });
    return {
      head: { c: [0, by + 5.6, 1.8 + lean], k: 1.1, beak: 1.5 },
      wings: { at: (sd) => [sd * 2.4, by + 2.8, -1.6], roll: (sd) => sd * (62 + wig * sd * 22), k: 1.7 },
      legs: { hip: (sd) => [sd * 1.1, by - 4.0, 0.6], k: 0.7, tucked: true },
      tail: { o: [0, by - 4.4, -2.2], pitch: 48, k: 0.85 },
      hover: hov,
    };
  }

  const BASES = [basePassaro, basePinguim, baseAvestruz, baseAguia, baseBeijaFlor];

  // ---------------- partes ----------------
  function head(B, P, h, el, pal) {
    const s = B.s;
    B.push(h.c, 0, 0, 0, h.k);
    B.E(0, 0, 0, 4.4, 4.2, 4.2, M.body, { k: 1.4, g: G.head });
    if (P.head === 4) {
      B.E(0, -0.2, 2.6, 3.4, 3.1, 1.9, M.belly, { k: 0.8, g: G.head });
      for (const sd of [1, -1]) spike(B, sd * 2.8, 3, -0.4, sd * 3.8, 6, -1.2, 1.1, M.body, { g: G.ear });
    }
    if (P.head === 3) for (let i = -1; i <= 1; i++) B.E(i * 1.2, 4.6 - Math.abs(i) * 0.8, -1.6 - Math.abs(i) * 0.4, 0.7, 2.4, 1.1, M.mark, { k: 0.6, g: G.ear, rot: [0, 0, i * 20] });
    const bk = h.beak || 1, bz = (z) => 3.6 + (z - 3.6) * bk;
    switch (P.head) {
      case 1: B.C(0, -0.4, 3.6, 0, -1.3, bz(5.8), 1.35, 0.6, M.beak, { k: 0.3, g: G.head }); B.C(0, -1.3, bz(5.8), 0, -2.8, bz(5.6), 0.6, 0.18, M.beak, { k: 0.3, g: G.head }); break;
      case 2: B.C(0, -0.6, 3.6, 0, -1.6, bz(9.4), 1.1, 0.3, M.beak, { k: 0.3, g: G.head }); break;
      case 4: B.C(0, -0.8, 3.8, 0, -1.8, bz(5), 0.8, 0.2, M.beak, { k: 0.3, g: G.head }); break;
      default: B.C(0, -0.5, 3.6, 0, -1.1, bz(6.4), 1.3, 0.25, M.beak, { k: 0.3, g: G.head }); break;
    }
    const style = P.head === 4 ? 'big' : P.head === 1 ? 'angry' : h.eyes || 'normal';
    B.headEyes(0, 0, 0, 4.4, 4.2, 4.2, P.head === 4 ? 24 : 32, 0.2, eyePattern(style, s, pal[M.glow].ramp[4], 0));
    elementCrest(B, el, 0, 3.6, -0.8, 0.9);
    B.pop();
  }

  function wings(B, P, Wk, pose) {
    const flap = pose.walk ? pose.walk * 10 : 0;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.wingL : G.wingR;
      B.push(Wk.at(sd), 0, 0, Wk.roll ? Wk.roll(sd) : 0, Wk.k || 1);
      switch (P.arms) {
        case 0: B.E(sd * 0.2, 0.4, -0.4, 1.1, 3.4, 2.8, M.body2, { k: 0.6, g, rot: [0, 0, sd * (12 + flap)] }); break;
        case 1:
          B.E(sd * 3.6, 2.2, -0.8, 1.0, 3.6, 4.8, M.body2, { k: 0.8, g, rot: [0, 0, sd * (-62 - flap)] });
          B.E(sd * 6.6, 3.8, -1, 0.7, 2.2, 3.6, M.mark, { k: 0.5, g, rot: [0, 0, sd * (-66 - flap)] });
          break;
        case 2:
          B.C(0, 1.2, -0.6, sd * 6.4, -3.4, -2.8, 2.4, 0.2, M.body2, { k: 0.6, g });
          B.C(sd * 3.4, -1.2, -1.8, sd * 6.4, -3.4, -2.8, 0.7, 0.12, M.metal, { k: 0, g });
          break;
        case 3: for (let i = 0; i < 3; i++) B.E(sd * (1.4 + i * 0.7), 1.6 - i * 1.6, -0.4 - i * 0.6, 0.8, 3.2, 1.8, i === 1 ? M.mark : M.body2, { k: 0.4, g, rot: [0, 0, sd * (25 + i * 15 + flap)] }); break;
        default:
          B.E(sd * 2.6, 4.2, -1.4, 1.0, 5.4, 3.6, M.body2, { k: 0.8, g, rot: [sd * 10, 0, sd * (-24 - flap)] });
          B.C(sd * 3.6, 8.6, -1.8, sd * 4.4, 10, -2.2, 1.1, 0.3, M.mark, { k: 0.4, g });
          break;
      }
      B.pop();
    }
  }

  function legs(B, P, L, pose) {
    const sw = pose.walk || 0;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.fl : G.fr;
      const [hx, hy, hz] = L.hip(sd);
      const lift = L.tucked ? 0 : Math.max(0, sd * sw) * 0.8;
      const fx = hx * 1.05;
      const fz = hz + 0.4 + (L.tucked ? 0.8 : sd * sw * 1.6);
      const footY = L.tucked ? hy - 2.6 * L.k : lift;
      const ay = footY + 0.8;                                            // tornozelo
      const kx = hx, ky = lerp(hy, ay, 0.45), kz = hz + 1.0 * L.k;         // joelho
      const th = (P.legs === 0 ? 0.95 : P.legs === 1 ? 0.55 : 0.62) * L.k;
      if (L.thigh) B.E(hx, hy + 0.6, hz, 1.9, 2.4, 2.0, M.body, { k: 1.2, g: G.body });
      B.C(hx, hy, hz, kx, ky, kz, th * 1.1, th, M.beak, { k: 0.5, g });
      B.C(kx, ky, kz, fx, ay, fz, th, th * 0.85, M.beak, { k: 0.4, g });
      const tk = Math.min(1.2, L.k);
      if (P.legs === 0) for (const d of [-0.8, 0, 0.8]) B.C(fx + d * 0.6 * tk, ay, fz, fx + d * tk, footY + 0.3, fz + 2 * tk, 0.45 * tk, 0.2, M.dark, { k: 0, g });
      else if (P.legs === 3) B.E(fx, footY + 0.5, fz + 1 * tk, 1.6 * tk, 0.4, 1.8 * tk, M.beak, { k: 0.3, g });
      else for (const d of [-0.9, 0, 0.9]) B.C(fx, ay - 0.2, fz, fx + d * tk, footY + 0.3, fz + 1.7 * tk, 0.35 * tk, 0.2, M.beak, { k: 0, g });
    }
  }

  function tail(B, P, T) {
    B.push(T.o, 0, T.pitch || 0, 0, T.k || 1);
    if (P.legs === 2) {
      for (let i = -2; i <= 2; i++) B.E(i * 2.4, 4 + (2 - Math.abs(i)) * 1.4, 0, 1.3, 4.4, 0.6, i % 2 ? M.body2 : M.mark, { k: 0.6, g: G.tail, rot: [0, 0, -i * 16] });
      for (let i = -2; i <= 2; i++) B.E(i * 2.9, 6.4 + (2 - Math.abs(i)) * 1.7, -0.3, 0.7, 0.7, 0.3, M.acc, { k: 0, g: G.tail });
    } else if (P.legs === 4) {
      for (const sd of [1, -1]) B.limb([[sd * 1, -1, 1.0], [sd * 2.6, -3, -2.4], [sd * 4, -6, -4.6]], 0.9, 0.5, M.mark, { k: 0.6, g: G.tail });
    } else {
      B.E(0, -0.4, 0, 2.4, 1.0, 3.6, M.mark, { k: 0.8, g: G.tail, rot: [0, 30, 0] });
    }
    B.pop();
  }

  function bird(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const K = (BASES[P.body] || basePassaro)(B, mon, pose, P);
    tail(B, P, K.tail);
    wings(B, P, K.wings, pose);
    legs(B, P, K.legs, pose);
    head(B, P, K.head, mon.element, pal);
    B.hover = K.hover;
    return B;
  }

  const SCALE = [1.02, 1.0, 0.92, 1.0, 1.0];
  Models.register('bird', {
    build: bird,
    scale: (mon) => SCALE[mon.parts.body] || 1.02,
    yaw: () => ({ front: 26, side: 90, back: 154 }),
    hovers: (mon) => mon.parts.body === 4,
  });
})();
