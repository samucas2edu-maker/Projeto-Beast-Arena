'use strict';
// =============================================================
// ABERRAÇÕES — 5 bases: Massa Pulsante, Aranha, Verme, Gosma,
// Olho Gigante (flutua). Cabeça = olhos/boca/pedúnculos/cérebro/
// mandíbulas; braços = tentáculos, pinças, ferrões, garras;
// pernas = base de tentáculos, patas de aranha, rastejante etc.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, spike, rockPlate, flame, drop, bolt,
    ember, bubble, zigSpike, spark, rockCluster, crystalCluster, moss } = Models.kit;

  // ---------------- bases ----------------
  function baseMassa(B, P, pose, lean) {
    const cy = P.legs === 1 || P.legs === 3 ? 9 : 7.6;
    const b = (x, y, z, rx, ry, rz, o) => B.E(x, cy + y, z + lean, rx, ry, rz, M.body, Object.assign({ g: G.body }, o));
    b(0, 0, 0, 5.4, 5, 5.2); b(-3.6, 1.6, -0.6, 3.2, 3, 3, { k: 1.8 }); b(3.4, 2.2, -1, 3.4, 3.2, 3.2, { k: 1.8 }); b(0.6, 4, 0.6, 3, 2.6, 2.8, { k: 1.8 });
    return { face: { c: [0, cy, lean], r: [5.4, 5, 5.2], k: 1 }, arms: { at: (sd) => [sd * 4.6, cy, 0], k: 1 }, legs: { cy, z: 0, floor: 0, k: 1 }, spots: [[3.8, cy + 3, 3.2 + lean], [-3.8, cy + 2.6, 2.6 + lean], [2.2, cy - 2.6, 4 + lean]], hover: 0 };
  }
  function baseAranha(B, P, pose, lean) {
    const s = B.s, cy = P.legs === 1 || P.legs === 3 ? 9 : 7.8;
    B.E(0, cy - 0.4, 2.0 + lean, 4.2, 3.6, 3.8, M.body, { g: G.body });                                   // cefalotórax
    B.E(0, cy + 2.4, -4.4, 5.4, 5.0, 5.6, M.body, { k: 1.4, g: G.body, mat2: M.acc, pat: (x, y, z) => Math.abs(x / s) < 1.1 - Math.abs(y / s - (cy + 4.4)) * 0.35 && y > (cy + 2.6) * s && z < -4 * s });   // abdômen com marca
    B.C(0, cy + 0.8, -9.4, 0, cy + 0.2, -10.6, 0.9, 0.4, M.dark, { k: 0.4, g: G.deco });                   // fiandeira
    return { face: { c: [0, cy - 0.4, 2.0 + lean], r: [4.2, 3.6, 3.8], k: 0.78 }, arms: { at: (sd) => [sd * 3.6, cy - 0.6, 2.2], k: 0.85 }, legs: { cy: cy - 0.4, z: 0.6, floor: 0, k: 0.95 }, spots: [[3.4, cy + 4.6, -2.8], [-3.6, cy + 4.0, -3.6], [0, cy + 6.4, -5.4]], hover: 0 };
  }
  function baseVerme(B, P, pose, lean) {
    const s = B.s, sw = (pose.walk || 0) * 0.6;
    const segs = [[0, 3.2, -0.8, 4.4], [sw * 0.5, 6.6, -1.6, 4.0], [sw, 9.8, -1.0, 3.7], [sw * 0.6, 12.8, 0.6 + lean * 0.5, 3.5]];
    segs.forEach(([x, y, z, r], i) => B.E(x, y, z, r, r * 0.95, r, M.body, { k: 1.4, g: G.seg + i, mat2: M.body2, pat: (px, py) => Math.sin(py * 2.1 / s) > 0.78 }));
    const top = segs[3];
    B.E(top[0], top[1] + 0.2, top[2] + 2.4, 2.6, 2.4, 1.6, M.belly, { k: 1.2, g: G.head });                 // boca/rosto claro
    return { face: { c: [top[0], top[1], top[2] + lean * 0.3], r: [3.5, 3.3, 3.5], k: 0.7 }, arms: { at: (sd) => [sd * 3.6 + sw, 9.6, -0.4], k: 0.8 }, legs: { cy: 3.6, z: -0.8, floor: 0, k: 0.9 }, spots: [[3.2, 7.6, 0.4], [-3.0, 10.8, 0.6], [2.6, 3.8, 2.8]], hover: 0 };
  }
  function baseGosma(B, P, pose, lean) {
    const s = B.s, wob = (pose.walk || 0) * 0.5;
    const core = [0.8, 4.6, 2.0];
    B.E(0, 4.4 + wob * 0.4, lean * 0.3, 6.4 - wob, 4.8 + wob, 6.0, M.body, { g: G.body, mat2: M.core, pat: (x, y, z) => Math.hypot(x / s - core[0], y / s - core[1], (z / s - core[2]) * 0.5) < 2.4 });
    B.E(-2.6, 7.4, 1.6, 1.4, 0.9, 1.0, M.white, { k: 0, g: G.deco });                                   // brilho
    for (const [x, y, z, r] of [[3.4, 7.2, 1.8, 0.6], [-3.6, 4.6, 3.8, 0.5], [2.2, 2.8, 5.0, 0.45]]) B.E(x, y, z, r, r, r, M.belly, { k: 0, g: G.deco });   // bolhas
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.5; B.C(Math.cos(a) * 5.6, 1.2, Math.sin(a) * 5.4, Math.cos(a) * 6.8, 0.4, Math.sin(a) * 6.6, 1.1, 0.5, M.body, { k: 0.8, g: G.body }); }   // escorridos
    return { face: { c: [0, 5.2, 1.0 + lean], r: [5.6, 4.2, 5.2], k: 0.85 }, arms: { at: (sd) => [sd * 5.4, 5.0, 0.4], k: 0.9 }, legs: { cy: 3.4, z: 0, floor: 0, k: 0.95 }, spots: [[4.2, 6.6, 2.6], [-4.4, 5.6, 2.0], [0, 8.4, -1.4]], hover: 0 };
  }
  function baseOcular(B, P, pose, lean) {
    const cy = 12.0 + (pose.walk ? Math.abs(pose.walk) * 0.6 : 0);
    B.E(0, cy, 0, 5.8, 5.8, 5.6, M.body, { g: G.body });
    B.E(0, cy + 0.2, 2.8 + lean, 4.3, 4.3, 3.4, M.white, { k: 0.6, g: G.head });
    B.E(0, cy + 0.2, 5.6 + lean, 2.5, 2.5, 0.9, M.acc, { k: 0, g: G.head });
    B.E(0, cy + 0.2, 6.3 + lean, 1.2, 1.2, 0.5, M.dark, { k: 0, g: G.head });
    B.T(0, cy + 0.2, 3.4 + lean, 4.5, 0.7, M.body2, { k: 0.5, g: G.head, rot: [0, 90, 0] });                // pálpebra
    return { face: { c: [0, cy, lean], r: [5.8, 5.8, 5.6], k: 1, bigEye: true }, arms: { at: (sd) => [sd * 4.8, cy - 0.6, 0], k: 0.95 }, legs: { cy: cy - 3.6, z: -0.4, floor: 5.2, k: 0.9 }, spots: [[4.2, cy + 3.4, 1.4], [-4.4, cy + 2.8, 1.2], [3.2, cy - 3.6, 2.4]], hover: 5 };
  }
  const BASES = [baseMassa, baseAranha, baseVerme, baseGosma, baseOcular];

  // ---------------- partes ----------------
  function face(B, P, F, pal) {
    const s = B.s, [rx, ry, rz] = F.r;
    B.push(F.c, 0, 0, 0, F.k);
    const ex = rx / F.k, ey = ry / F.k, ez = rz / F.k;
    const fz = ez * 0.92;
    switch (P.head) {
      case 0: for (const [x, y, z] of [[-2.4, 2, 0], [1.8, 3, -0.4], [3.4, 0, 0], [-0.6, -0.4, 0.4], [-3.6, -1.2, -0.6]]) if (!F.bigEye || Math.hypot(x, y) > 3) B.eye(x, y, fz + z, x * 0.12, 0.1, 1, eyePattern('normal', s, 0, 0)); else B.eye(x * 1.6, y * 1.6 + 1, fz * 0.8, x * 0.2, 0.3, 1, eyePattern('normal', s, 0, 0)); break;
      case 1: B.mouth(0, F.bigEye ? -3.6 : -0.8, fz + 0.4, mouthPattern('maw', s * 1.2), 0.3); if (!F.bigEye) B.headEyes(0, 0, 0, ex, ey, ez, 36, 2.6, eyePattern('angry', s, 0, 0)); break;
      case 2:
        for (const [x, h] of [[-2.6, 5.2], [0.4, 6.6], [3, 5]]) {
          B.limb([[x * 0.6, 3, 0], [x, h, 0.6], [x * 1.1, h + 1.8, 1]], 0.55, 0.45, M.body, { k: 0.6, g: G.deco });
          B.E(x * 1.1, h + 2.4, 1.2, 1.3, 1.3, 1.3, M.white, { k: 0, g: G.deco });
          B.eye(x * 1.1, h + 2.4, 2.4, 0, 0.1, 1, eyePattern('dot', s, 0, 0));
        }
        break;
      case 3: B.E(0, 5.2, -0.4, 4.4, 3.6, 4, M.pink, { k: 1.2, g: G.head, mat2: M.body2, pat: (x, y, z) => Math.sin(x * 2.4 + Math.sin(z * 2)) > 0.75 }); if (!F.bigEye) B.headEyes(0, 0, 0, ex, ey, ez, 24, 1, eyePattern('dot', s, 0, 0)); break;
      default:
        for (const sd of [1, -1]) B.limb([[sd * 2.2, -1.6, fz - 0.6], [sd * 3.6, -2.4, fz + 1.4], [sd * 2, -3.2, fz + 2.8]], 0.8, 0.25, M.horn, { k: 0.3, g: G.deco });
        if (!F.bigEye) B.headEyes(0, 0, 0, ex, ey, ez, 28, 1.6, eyePattern('normal', s, 0, 0));
        break;
    }
    B.pop();
  }

  function arms(B, P, A, pose, lean) {
    const wob = pose.walk || 0;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR, w = wob * sd;
      B.push(A.at(sd), 0, 0, 0, A.k || 1);
      switch (P.arms) {
        case 0: B.limb([[0, 1, 1 + lean], [sd * 2.8, 3 + w, 2.4], [sd * 4.4, 0.6, 3.6], [sd * 3.8, -2 + w, 4.6]], 1.3, 0.45, M.body2, { k: 0.8, g }); break;
        case 1: B.C(sd * 0.2, 0, 1 + lean, sd * 2.4, -1 + w, 3.6, 1, 0.9, M.horn, { k: 0.6, g }); B.E(sd * 3.2, -1 + w, 4.6, 1.8, 1.4, 2.2, M.horn, { k: 0.3, g }); B.C(sd * 3.2, -0.4 + w, 5.2, sd * 3.0, 1.2 + w, 6.8, 0.6, 0.2, M.horn, { k: 0, g }); break;
        case 2:
          if (sd > 0) { B.C(0, 0, 1 + lean, 2.8, -2.6 + w, 3, 2, 1.8, M.body, { k: 0.8, g }); B.E(3.4, -3.4 + w, 3.4, 2.4, 2.4, 2.4, M.body, { k: 0.4, g }); }
          else { B.C(0, 0.6, 1 + lean, -1.8, -0.6 + w, 2.4, 0.8, 0.7, M.body, { k: 0.6, g }); B.E(-2.2, -1 + w, 2.6, 1, 1, 1, M.body, { k: 0.3, g }); }
          break;
        case 3: B.limb([[0, 1, lean], [sd * 2, 4.6 + w, 1], [sd * 3, 7.4, 2.4]], 1, 0.6, M.body2, { k: 0.6, g }); spike(B, sd * 3, 7.4, 2.4, sd * 3.8, 9.8, 4.2, 0.7, M.horn, { g }); break;
        default:
          B.limb([[0, 0, 1 + lean], [sd * 2.2, 1 + w, 2.6], [sd * 2.8, -2.6, 3.8]], 1, 0.8, M.body, { k: 0.6, g });
          for (const d of [-1, 1]) B.C(sd * 2.8, -2.6, 3.8, sd * 2.8 + d * 0.8, -4, 4.8, 0.4, 0.15, M.claw, { k: 0, g });
          break;
      }
      B.pop();
    }
  }

  function legs(B, P, L, pose) {
    const wob = pose.walk || 0, cy = L.cy, z0 = L.z, f = L.floor, k = L.k;
    switch (P.legs) {
      case 0: for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3; const x = Math.cos(a) * 3.8 * k, z = Math.sin(a) * 3.8 * k + z0; B.limb([[x, cy - 3 * k, z], [x * 1.4 + wob * (i % 2 ? 1 : -1), f + 2.4, z * 1.4], [x * 1.9, f + 0.6, z * 1.9 + 1]], 1.3 * k, 0.5, M.body2, { k: 0.8, g: G.tail }); } break;
      case 1: for (const sd of [1, -1]) for (let i = 0; i < 3; i++) { const z = (2.6 - i * 2.6) * k + z0; const ph = (i % 2 ? 1 : -1) * wob * sd; B.limb([[sd * 3.6 * k, cy, z], [sd * 7.2 * k, cy + 3 * k + ph, z + ph], [sd * 8.6 * k, f + 0.4, z * 1.3]], 0.6 * k, 0.35, M.dark, { k: 0.3, g: sd > 0 ? G.fl : G.fr }); } break;
      case 2: B.E(0, f + 2.2 * k, z0, 6.4 * k, 2.2 * k, 7 * k, M.body2, { k: 1.4, g: G.tail }); break;
      case 3: for (const sd of [1, -1]) B.limb([[sd * 3.6 * k, cy - 1, z0 - 1], [sd * 6 * k, cy + 4 * k + wob * sd, z0 - 4 * k], [sd * 6.4 * k, f + 0.6, z0 - 1.4 + wob * sd * 1.6]], 1.2 * k, 0.6, M.body2, { k: 0.5, g: sd > 0 ? G.hl : G.hr }); break;
      default:
        B.limb([[0, cy - 1, z0 - 4 * k], [wob * 1.6, f + 3.4, z0 - 8 * k], [wob * 2.6, f + 2.4, z0 - 11.4 * k]], 2.4 * k, 0.4, M.body, { k: 1, g: G.tail });
        for (let i = 0; i < 3; i++) spike(B, wob * (0.6 + i * 0.8), f + 4.6 - i * 0.6, z0 - (6 + i * 2) * k, wob * (0.6 + i * 0.8), f + 7 - i * 0.6, z0 - (6.6 + i * 2) * k, 0.8, M.horn, { g: G.tail });
        break;
    }
  }

  // ---------------- parte especial (define o elemento) ----------------
  // Água "Bolsas de Muco": bolsas d'água translúcidas grandes, pingando.
  // Eletricidade "Nódulos Elétricos": nódulos luminosos ligados por raios.
  // Fogo "Glândulas de Fogo": glândulas em brasa soltando chamas.
  // Terra "Crostas Minerais": cristais e crostas de pedra brotando do corpo.
  function special(B, el, K) {
    const pts = K.spots;
    switch (el) {
      case 'water': pts.forEach(([x, y, z], i) => { bubble(B, x, y + 0.4, z, i === 0 ? 2.1 : 1.7); if (i === 0) drop(B, x + 0.4, y - 2.8, z + 0.6, 0.8); }); break;
      case 'electric':
        pts.forEach(([x, y, z]) => { B.E(x, y, z, 1.35, 1.35, 1.35, M.spark, { k: 0, g: G.deco }); B.T(x, y, z, 1.6, 0.3, M.volt, { k: 0, g: G.deco, rot: [30, 0, 20] }); });
        zigSpike(B, pts[0][0], pts[0][1] + 1.2, pts[0][2], pts[0][0] + 0.8, pts[0][1] + 5.6, pts[0][2] - 0.6, 0.8);
        zigSpike(B, pts[1][0], pts[1][1] + 1.2, pts[1][2], pts[1][0] - 0.8, pts[1][1] + 5.0, pts[1][2] - 0.6, 0.8, { dir: -1 });
        break;
      case 'fire': pts.forEach(([x, y, z]) => { ember(B, x, y, z, 1.5); flame(B, x, y + 0.8, z - 0.2, 3.6, 1.1, { back: 0.5 }); }); break;
      default:
        pts.forEach(([x, y, z], i) => {
          rockCluster(B, x, y - 1.0, z, 1.3, 3, { spread: 0.9 });
          if (i < 2) crystalCluster(B, x, y + 0.2, z, 1.5, 3, { h: 3.6, ax: i ? -0.6 : 0.6, az: 0.4 });
        });
        break;
    }
  }

  function aberration(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const lean = (pose.atk || 0) * 1.4;
    const K = (BASES[P.body] || baseMassa)(B, P, pose, lean);
    legs(B, P, K.legs, pose);
    face(B, P, K.face, pal);
    arms(B, P, K.arms, pose, lean);
    special(B, mon.element, K);
    B.hover = K.hover;
    return B;
  }

  const SCALE = [1.1, 1.0, 1.0, 1.05, 0.95];
  Models.register('aberration', {
    build: aberration,
    scale: (mon) => SCALE[mon.parts.body] || 1.1,
    yaw: () => ({ front: 22, side: 90, back: 158 }),
    hovers: (mon) => mon.parts.body === 4,
  });
})();
