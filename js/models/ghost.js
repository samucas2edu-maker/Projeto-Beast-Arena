'use strict';
// =============================================================
// FANTASMAS (flutuam) — 5 bases: Lençol, Névoa, Armadura Vazia,
// Esqueleto, Espectro Serpente. Cabeça = rosto (máscara, crânio,
// lanterna, capuz, olho único); braços = mãos/correntes/garras;
// pernas = parte de baixo (cauda espiral, rastro, base, correntes, véu).
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, spike, elementBits, yawOf, pitchOf } = Models.kit;

  // ---------------- bases ----------------
  function baseLencol(B, mon, pose) {
    const lean = (pose.atk || 0) * 1.4, sway = (pose.walk || 0) * 1.2;
    const cy = 10.6 + (-Math.abs(pose.walk || 0) * 0.5), hy = cy + 2.6;
    B.C(0, hy - 1.6, lean * 0.7, sway * 0.4, cy - 3.6, -0.6, 5.3, 3.8, M.body, { k: 2.2, g: G.body });   // manto
    return { head: { c: [0, hy, lean], k: 1, mat: M.body }, arms: { at: (sd) => [sd * 6.4, cy, 0], k: 1 }, lower: { o: [0, cy - 4.6, 0], k: 1 }, aura: { c: [0, cy, 0], k: 1 }, hover: 3.4 };
  }

  function baseNevoa(B, mon, pose) {
    const lean = (pose.atk || 0) * 1.4, sway = (pose.walk || 0) * 1.2;
    const cy = 10.4 + (-Math.abs(pose.walk || 0) * 0.5), hy = cy + 2.6;
    const puffs = [[-3.9, -1.2, 0.2, 3.1], [3.9, -1.0, 0, 3.1], [-2.3, 3.2, -0.8, 2.9], [2.5, 3.1, -0.6, 2.8], [-2.8, -4.6, -0.2, 2.8], [2.9, -4.9, 0.3, 2.6], [0.2, -6.6, -0.4, 2.4], [0, -3.2, -2.0, 3.4]];
    puffs.forEach(([x, y, z, r], i) => B.E(x + sway * (i % 2 ? 0.3 : -0.3), hy + y, z + lean, r, r * 0.9, r, M.body, { k: 1.8, g: G.body }));
    return { head: { c: [0, hy, lean], k: 0.96, mat: M.body }, arms: { at: (sd) => [sd * 6.8, cy - 0.4, 0], k: 0.95 }, lower: { o: [0, cy - 7.2, 0], k: 0.85 }, aura: { c: [0, cy, 0], k: 1.05 }, hover: 3.2 };
  }

  function baseArmadura(B, mon, pose) {
    const lean = (pose.atk || 0) * 1.4, sw = pose.walk || 0;
    const cy = 9.8 + (-Math.abs(pose.walk || 0) * 0.5);
    B.X(0, cy + 1.0, lean * 0.5, 4.6, 4.2, 3.2, 1.6, M.steel, { k: 0.8, g: G.body, rot: [0, 8, 0] });   // peitoral
    B.C(0, cy + 4.2, 3.0 + lean * 0.5, 0, cy - 2.0, 3.4 + lean * 0.5, 0.5, 0.5, M.steel, { k: 0.4, g: G.deco });
    for (const sd of [1, -1]) {
      B.E(sd * 5.0, cy + 3.8, lean * 0.4, 2.6, 2.0, 2.6, M.steel, { k: 0.6, g: G.body });           // ombreiras
      B.T(sd * 5.0, cy + 2.6, lean * 0.4, 2.3, 0.4, M.metal, { k: 0, g: G.deco });
      B.X(sd * 2.6, cy - 4.4, 0.8 + lean * 0.4, 1.8, 1.8, 0.6, 0.4, M.steel, { k: 0.3, g: G.body, rot: [0, sw * sd * 8, sd * 8] });   // escarcelas
    }
    B.T(0, cy - 2.8, lean * 0.4, 4.2, 0.8, M.dark, { k: 0.4, g: G.body });                            // cinturão
    B.E(0, cy + 5.4, lean * 0.4, 2.2, 1.0, 2.0, M.glow, { k: 0, g: G.deco });                           // brilho no colarinho
    return { head: { c: [0, cy + 10.2, lean], k: 0.95, mat: M.body }, arms: { at: (sd) => [sd * 6.4, cy + 1.2, 0], k: 0.95 }, lower: { o: [0, cy - 5.8, 0], k: 0.9 }, aura: { c: [0, cy + 1, 0], k: 1 }, hover: 2.6 };
  }

  function baseEsqueleto(B, mon, pose) {
    const lean = (pose.atk || 0) * 1.4;
    const cy = 10.2 + (-Math.abs(pose.walk || 0) * 0.5);
    B.limb([[0, cy - 5.6, -1.6], [0, cy - 1, -1.9], [0, cy + 4.8, -1.2]], 0.85, 0.7, M.bone, { k: 0.4, g: G.body });   // coluna
    for (let i = 0; i < 4; i++) {                                                                        // costelas
      const y = cy + 3.4 - i * 1.9, w = 3.5 - i * 0.25;
      for (const sd of [1, -1]) B.limb([[0, y, -1.6], [sd * w, y - 0.5, 0.2], [sd * (w - 1.0), y - 1.0, 2.6], [sd * 0.7, y - 1.2, 3.3]], 0.55, 0.45, M.bone, { k: 0.3, g: G.body });
    }
    B.C(0, cy + 3.8, 3.2, 0, cy - 2.0, 3.4, 0.6, 0.5, M.bone, { k: 0.3, g: G.body });                   // esterno
    B.C(-4.2, cy + 5.2, -0.4, 4.2, cy + 5.2, -0.4, 0.55, 0.55, M.bone, { k: 0.3, g: G.body });          // clavículas
    B.E(0, cy - 5.8, -0.6, 3.2, 1.6, 2.2, M.bone, { k: 0.6, g: G.body });                               // bacia
    B.E(0, cy + 1.2, 0.4, 1.4, 1.6, 1.2, M.glow, { k: 0, g: G.deco });                                  // coração fantasma
    return { head: { c: [0, cy + 10.4, lean], k: 1.02, mat: M.bone }, arms: { at: (sd) => [sd * 6.0, cy + 4.4, 0], k: 0.9 }, lower: { o: [0, cy - 7.2, -0.6], k: 0.85 }, aura: { c: [0, cy + 1, 0], k: 1 }, hover: 2.8 };
  }

  function baseSerpente(B, mon, pose) {
    const lean = (pose.atk || 0) * 1.4, ph = (pose.walk || 0) * 0.35;
    const cy = 11.4 + (-Math.abs(pose.walk || 0) * 0.4);
    B.E(0, cy + 1.0, lean * 0.5, 4.2, 4.4, 3.6, M.body, { g: G.body });                               // tronco
    const pts = [];
    for (let i = 0; i < 9; i++) {                                                                        // cauda em espiral no ar
      const t = i / 8, a = t * Math.PI * 2.1 + ph, rad = 4.8 * (1 - t * 0.35);
      pts.push({ x: Math.sin(a) * rad, y: cy - 2.2 - t * 7.2, z: -1.8 - Math.cos(a) * rad * 0.8, r: lerp(3.6, 0.8, t) });
    }
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; B.C(a.x, a.y, a.z, b.x, b.y, b.z, a.r, b.r, M.body, { k: 1.2, g: G.seg + (i % 6) }); }
    const n = pts.length;
    return {
      head: { c: [0, cy + 7.6, 0.6 + lean], k: 1.05, mat: M.body },
      arms: { at: (sd) => [sd * 5.8, cy + 1.6, 0.6], k: 0.85 },
      lower: { o: [pts[n - 1].x, pts[n - 1].y, pts[n - 1].z], yaw: yawOf(pts[n - 1], pts[n - 2]) + 180, k: 0.62 },
      aura: { c: [0, cy + 1, 0], k: 1 }, hover: 3.0,
    };
  }

  const BASES = [baseLencol, baseNevoa, baseArmadura, baseEsqueleto, baseSerpente];

  // ---------------- partes ----------------
  function head(B, P, h, pal) {
    const s = B.s;
    B.push(h.c, 0, 0, 0, h.k);
    B.E(0, 0, 0, 5.6, 5.5, 5.2, h.mat, { g: G.body });
    switch (P.head) {
      case 0: B.E(0, 0.2, 3.6, 3.9, 3.4, 1.4, M.white, { k: 0.4, g: G.head }); B.headEyes(0, 0.2, 3.9, 3.9, 3.4, 1.5, 32, 0.5, eyePattern('normal', s, 0, 0)); B.mouth(0, -1.6, 4.8, mouthPattern('smile', s), 0.4); break;
      case 1: B.E(0, 0.6, 3.4, 3.6, 3.2, 1.8, M.claw, { k: 0.4, g: G.head }); B.E(0, -2.2, 3.2, 2.3, 1.2, 1.4, M.claw, { k: 0.4, g: G.head }); B.headEyes(0, 0.6, 3.9, 3.6, 3.2, 1.8, 34, 0.4, eyePattern('void', s, pal[M.glow].ramp[4], 0)); B.mouth(0, -2.1, 4.6, mouthPattern('teeth', s), 0.4); break;
      case 2: B.headEyes(0, 0, 0, 5.6, 5.5, 5.2, 28, 0.6, eyePattern('glow', s, pal[M.glow].ramp[4], 0)); B.C(0, 5.2, -0.6, 0.6, 7.4, 0.4, 0.3, 0.3, M.stone, { k: 0, g: G.deco }); B.X(0.9, 8.8, 0.9, 1.3, 1.7, 1.3, 0.3, M.metal, { k: 0, g: G.deco }); B.E(0.9, 8.8, 1.6, 0.9, 1.1, 0.8, M.core, { k: 0, g: G.deco }); break;
      case 3: B.E(0, 1.2, -1, 6.2, 6.3, 5.8, M.dark, { k: 0.4, g: G.head }); B.E(0, -0.2, 3.8, 3.7, 3.3, 1.2, M.dark, { k: 0, g: G.head }); B.headEyes(0, -0.2, 4.1, 3.7, 3.3, 1.2, 30, 0.2, eyePattern('glow', s, pal[M.glow].ramp[4], 0)); break;
      case 4: B.E(0, 0.2, 3.8, 3.1, 2.9, 1.4, M.white, { k: 0.3, g: G.head }); B.eye(0, 0.2, 5.1, 0, 0.1, 1, eyePattern('big', 1.35, 0, 0)); break;
      default: B.headEyes(0, 0, 0, 5.6, 5.5, 5.2, 30, 0.8, eyePattern('big', s, 0, 0)); B.mouth(0, -1.8, 4.6, mouthPattern('open', s), 0.45); break;
    }
    B.pop();
  }

  function arms(B, P, A, pose, lean) {
    const ap = (pose.walk || 0) * 1.2;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      B.push(A.at(sd), 0, 0, 0, A.k || 1);
      switch (P.arms) {
        case 0: B.E(sd * 1.2, -0.6 + ap * sd, 2.2 + lean, 1.5, 1.4, 1.4, M.body, { k: 0, g }); break;
        case 1: B.limb([[sd * -1.6, 0, 0.6], [sd * 0.8, -2.4, 1.4], [sd * 0.4, -5.6, 1.6]], 0.4, 0.4, M.stone, { k: 0, g: G.deco }); break;
        case 2:
          B.E(sd * 0.8, -0.6 + ap * sd, 2.2 + lean, 1.5, 1.4, 1.4, M.dark, { k: 0, g });
          for (let i = -1; i <= 1; i++) spike(B, sd * 1.8, -0.6 + i + ap * sd, 2.8 + lean, sd * 3.4, -1.4 + i * 1.4 + ap * sd, 3.6 + lean, 0.45, M.dark, { g });
          break;
        case 3: B.limb([[sd * -2.0, 0.4, 0.8], [sd * 2, -1.8 + ap * sd, 2], [sd * 2.6, -4.8 + ap * sd, 2.6]], 1.5, 0.6, M.body, { k: 1, g }); break;
        default:
          B.C(sd * -1.2, 0.4, 1, sd * 0.8, -1.6 + ap * sd, 2.4 + lean, 0.35, 0.35, M.claw, { k: 0, g });
          for (let i = -1; i <= 1; i++) B.C(sd * 0.8, -1.6 + ap * sd, 2.4 + lean, sd * 1.8, -2.4 + i * 0.9 + ap * sd, 3.0 + lean, 0.28, 0.2, M.claw, { k: 0, g });
          break;
      }
      B.pop();
    }
  }

  function lower(B, P, L, pose) {
    const sway = (pose.walk || 0) * 1.2;
    B.push(L.o, L.yaw || 0, L.pitch || 0, 0, L.k || 1);
    switch (P.legs) {
      case 0: B.limb([[sway * 0.4, 1, -0.6], [sway + 1.6, -2.2, -1.6], [sway * 1.4 + 4, -3, -1], [sway * 1.4 + 5, -1.2, 0.4]], 3.2, 0.6, M.body, { k: 1.6, g: G.tail }); break;
      case 1:
        B.E(sway * 0.6, -0.6, -0.4, 3.0, 2.2, 2.8, M.body, { k: 1.6, g: G.tail });
        B.E(sway * 1.2 + 0.6, -3.4, -0.8, 1.9, 1.5, 1.8, M.body, { k: 0.4, g: G.tail });
        B.E(sway * 1.8 + 0.2, -5.4, -0.6, 1.1, 0.9, 1.1, M.body, { k: 0, g: G.tail });
        break;
      case 3:
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.6; B.E(Math.cos(a) * 2.8 + sway * 0.4, -0.4, Math.sin(a) * 2.8 - 0.6, 1.6, 1.8, 1.6, M.body, { k: 1.2, g: G.tail }); }
        B.limb([[2, -0.6, 0.6], [4 + sway, -2.6, 1.2], [5.6 + sway, -4.4, 1.6]], 0.38, 0.38, M.stone, { k: 0, g: G.deco });
        B.E(6.2 + sway, -5.4, 1.8, 1.7, 1.7, 1.7, M.dark, { k: 0, g: G.deco });
        break;
      case 4: for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; spike(B, Math.cos(a) * 2.8 + sway * 0.4, 0.6, Math.sin(a) * 2.8 - 0.6, Math.cos(a) * 3.6 + sway, -3.4 - (i % 2) * 1.8, Math.sin(a) * 3.6 - 0.6, 1.5, M.body, { k: 1.2, g: G.tail }); } break;
      default: for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; B.E(Math.cos(a) * 2.9 + sway * 0.4, -0.2, Math.sin(a) * 2.9 - 0.6, 1.7, 2.0, 1.7, M.body, { k: 1.4, g: G.tail }); } break;
    }
    B.pop();
  }

  function ghost(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const lean = (pose.atk || 0) * 1.4;
    const K = (BASES[P.body] || baseLencol)(B, mon, pose);
    head(B, P, K.head, pal);
    arms(B, P, K.arms, pose, lean);
    lower(B, P, K.lower, pose);
    B.push(K.aura.c, 0, 0, 0, K.aura.k);
    elementBits(B, mon.element, [[-7.6, 5.0, -0.6], [7.4, 3.8, -1], [-6.8, -4.4, 1], [6.6, -5.2, 1]]);
    B.pop();
    B.hover = K.hover;
    return B;
  }

  const SCALE = [1.05, 1.0, 1.0, 1.0, 1.0];
  Models.register('ghost', {
    build: ghost,
    scale: (mon) => SCALE[mon.parts.body] || 1.05,
    yaw: () => ({ front: 18, side: 90, back: 162 }),
    hovers: () => true,
  });
})();
