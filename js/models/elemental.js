'use strict';
// =============================================================
// ELEMENTAIS (o corpo é do elemento) — 5 bases: Núcleo Orbital,
// Golem, Vórtice, Monólito, Aglomerado de Cristais. Cabeça =
// cristal/chama/olhos/bruta/coroa rúnica; braços = punhos, energia,
// lâminas, pedra, tentáculos; pernas = base (anéis, pernas de pedra...).
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, flame, elementBits, bolt, rockPlate,
    flameFan, ember, bubble, waveCrest, zigSpike, spark, crystalCluster } = Models.kit;

  // ---------------- bases ----------------
  function baseNucleo(B, P, pose, cy, lean) {
    const s = B.s, spin = (pose.walk || 0) * 14;
    B.E(0, cy, lean, 5, 5, 5, M.body, { g: G.body, mat2: M.core, pat: (x, y, z) => Math.abs(y / s - cy - Math.sin(x * 0.9 / s) * 0.8) < 0.45 });
    B.T(0, cy, 0, 7.4, 0.4, M.acc, { k: 0, g: G.deco, rot: [spin, 72, 12] });
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + spin * 0.05; const p = [Math.cos(a) * 7.4, 0, Math.sin(a) * 7.4]; B.E(p[0], cy + p[2] * 0.3, p[2] * 0.95, 0.9, 0.9, 0.9, M.stone, { k: 0, g: G.deco }); }
    return { core: { c: [0, cy, lean], r: 5 }, top: [0, cy + 6.4, lean], arms: { c: [0, cy, 0], x: 7.6, k: 1 }, legsY: cy };
  }
  function baseGolem(B, P, pose, cy, lean) {
    const s = B.s;
    B.X(0, cy + 0.6, lean * 0.3, 4.8, 4.4, 3.4, 1.4, M.stone, { k: 1, g: G.body, mat2: M.body, pat: (x, y) => Math.abs(Math.sin(x * 1.3 / s + y * 0.7 / s)) < 0.12 });
    for (const sd of [1, -1]) B.X(sd * 5.4, cy + 3.2, 0, 2.3, 2.1, 2.3, 0.6, M.stone, { k: 0.6, g: G.body });
    B.E(0, cy + 1.2, 3.1 + lean * 0.3, 1.6, 1.6, 0.9, M.core, { k: 0, g: G.deco });
    return { core: { c: [0, cy + 1.0, lean * 0.3], r: 4.2 }, top: [0, cy + 6.8, lean], arms: { c: [0, cy + 1.2, 0], x: 8.2, k: 1.2 }, legsY: cy };
  }
  function baseVortice(B, P, pose, cy, lean) {
    const tw = (pose.walk || 0) * 0.8;
    for (let i = 0; i < 6; i++) {
      const y = cy + 4.4 - i * 2.0, r = 5.6 - i * 0.8;
      B.T(Math.sin(i * 1.3 + tw) * 0.7, y, lean * (1 - i / 6), r, 1.05 - i * 0.08, M.body, { k: 0.9, g: G.seg + i, rot: [i * 30, 8, 0] });
    }
    B.E(0, cy + 3.2, lean, 3.0, 3.0, 3.0, M.core, { k: 0.4, g: G.body });
    return { core: { c: [0, cy + 3.2, lean], r: 3.0 }, top: [0, cy + 8.4, lean], arms: { c: [0, cy + 2.4, 0], x: 7.8, k: 0.9 }, legsY: cy - 2.4 };
  }
  function baseMonolito(B, P, pose, cy, lean) {
    const s = B.s, bob = pose.walk ? Math.abs(pose.walk) * 0.6 : 0;
    B.X(0, cy + 1.2 + bob, lean * 0.3, 3.4, 7.0, 2.2, 0.7, M.stone, { k: 0, g: G.body, mat2: M.core, pat: (x, y, z) => z > 1.6 * s && Math.abs(Math.sin(y * 1.1 / s)) < 0.18 && Math.abs(x / s) < 2.2 });
    B.X(0, cy + 9.4 + bob, lean * 0.3, 2.0, 1.2, 1.6, 0.4, M.body, { k: 0, g: G.deco, rot: [45, 0, 0] });
    for (const [x, y, z] of [[-5.2, cy + 5.6, -0.6], [5.0, cy - 1.8, 0.4], [4.4, cy + 7.8, -1.4]]) B.X(x, y + bob, z, 0.9, 0.9, 0.9, 0.2, M.stone, { k: 0, g: G.deco, rot: [30, 20, 10] });
    return { core: { c: [0, cy + 3.0 + bob, lean * 0.3 - 0.4], r: 3.2 }, top: [0, cy + 11.4 + bob, lean], arms: { c: [0, cy + 2.4, 0], x: 6.8, k: 0.95 }, legsY: cy - 1.8 };
  }
  function baseCristais(B, P, pose, cy, lean) {
    const tw = (pose.walk || 0) * 0.4;
    B.E(0, cy, lean, 3.2, 3.6, 3.0, M.core, { g: G.body });
    const dirs = [[0, 1, 0, 10.2], [0.8, 0.6, 0, 8.6], [-0.8, 0.6, 0, 8.6], [0.45, 0.2, 0.85, 7.4], [-0.45, 0.2, 0.85, 7.4], [0.6, 0.45, -0.7, 8.0], [-0.6, 0.45, -0.7, 8.0], [0.3, -0.85, 0.3, 6.4], [-0.3, -0.85, 0.2, 6.0]];
    dirs.forEach(([dx, dy, dz, L], i) => {
      const tx = dx * L + (i % 2 ? tw : -tw), ty = cy + dy * L, tz = dz * L + lean;
      B.C(dx * 1.4, cy + dy * 1.4, dz * 1.4 + lean, tx, ty, tz, 1.7, 0.2, M.body, { k: 0.3, g: G.seg + (i % 6) });
      B.C(dx * (L - 2.2) + (i % 2 ? tw : -tw), cy + dy * (L - 2.2), dz * (L - 2.2) + lean, tx, ty, tz, 0.6, 0.12, M.glow, { k: 0, g: G.seg + (i % 6) });
    });
    return { core: { c: [0, cy, lean], r: 3.2 }, top: [0, cy + 8.2, lean], arms: { c: [0, cy, 0], x: 7.8, k: 1 }, legsY: cy };
  }
  const BASES = [baseNucleo, baseGolem, baseVortice, baseMonolito, baseCristais];

  // ---------------- partes ----------------
  function head(B, P, K, lean, pal) {
    const s = B.s, [cx, cy, cz] = K.core.c, r = K.core.r, [tx, ty, tz] = K.top;
    const glow = pal[M.glow].ramp[4];
    switch (P.head) {
      case 0: B.X(tx, ty, tz, 2.4, 2.4, 2.4, 0.3, M.body, { g: G.head, rot: [45, 30, 0], k: 0.4 }); B.headEyes(tx, ty, tz, 2.8, 2.8, 2.8, 24, 0, eyePattern('glow', s, glow, 0)); break;
      case 1: flame(B, tx, ty - 3.4, tz, 9, 3.6, { g: G.head }); B.headEyes(tx, ty - 1.0, tz + 0.4, 3, 2.6, 2.6, 26, 0, eyePattern('normal', s, 0, 0)); break;
      case 3: B.X(tx, ty - 0.4, tz, 3.4, 2.6, 3, 0.6, M.stone, { g: G.head, k: 0.6 }); B.headEyes(tx, ty - 0.4, tz, 3.4, 2.6, 3, 28, 0.2, eyePattern('glow', s, glow, 0)); break;
      case 4:
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; B.X(tx + Math.cos(a) * 4, ty + 1, Math.sin(a) * 4 + tz, 0.8, 0.8, 0.8, 0.2, M.core, { k: 0, g: G.deco, rot: [0, i * 60, 45] }); }
        B.headEyes(cx, cy, cz, r, r, r, 24, r * 0.2, eyePattern('normal', s * 1.1, 0, 0));
        B.mouth(cx, cy - r * 0.3, cz + r * 0.95, mouthPattern('smile', s), 0.5);
        break;
      default:
        B.headEyes(cx, cy, cz, r, r, r, 24, r * 0.2, eyePattern('normal', s * 1.2, 0, 0));
        B.mouth(cx, cy - r * 0.3, cz + r * 0.95, mouthPattern(P.arms === 3 ? 'teeth' : 'open', s), 0.5);
        break;
    }
  }
  function arms(B, P, A, pose, lean) {
    const wob = pose.walk || 0;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      B.push(A.c, 0, 0, 0, A.k);
      const x = sd * A.x / A.k, y = wob * sd * 0.8;
      switch (P.arms) {
        case 0: B.E(x, y, 1 + lean, 1.9, 1.9, 1.9, M.body, { k: 0, g }); break;
        case 1: B.limb([[sd * 4, 2, 0], [x, y + 2, 1], [x + sd, y - 2, 2]], 0.7, 0.5, M.core, { k: 0.4, g }); break;
        case 2: B.C(x, y + 3, 0.6, x + sd * 0.8, y - 4, 1.8, 1.4, 0.2, M.body, { k: 0, g }); break;
        case 3: B.C(sd * 4, 1, 0, x, y - 1.4, 1.4, 1.6, 1.4, M.stone, { k: 0.8, g }); B.X(x, y - 2.6, 1.6, 1.8, 1.8, 1.8, 0.5, M.stone, { k: 0.4, g }); break;
        default: B.limb([[sd * 4.2, 1, 0], [x, y + 2.4, 1.2], [x + sd * 1.4, y - 0.6, 2], [x + sd * 0.6, y - 3.4, 2.6]], 1.2, 0.45, M.body, { k: 0.8, g }); break;
      }
      B.pop();
    }
  }
  function legs(B, P, cy, pose) {
    const wob = pose.walk || 0;
    switch (P.legs) {
      case 0: for (let i = 0; i < 3; i++) B.T(0, cy - 6 - i * 1.6, 0, 3.4 - i * 1, 0.55, M.acc, { k: 0, g: G.tail }); break;
      case 1: for (const sd of [1, -1]) { B.C(sd * 2.2, cy - 4, 0, sd * 2.6, 1.2, wob * sd * 1.6, 1.8, 1.6, M.stone, { k: 0.6, g: sd > 0 ? G.fl : G.fr }); B.X(sd * 2.6, 0.9, wob * sd * 1.6 + 0.4, 1.8, 0.9, 2.2, 0.4, M.stone, { k: 0.3, g: sd > 0 ? G.fl : G.fr }); } break;
      case 2: for (const [x, z] of [[-2.4, 1], [2.4, 1], [0, -2]]) B.C(x, cy - 5.6, z, x * 1.1, cy - 9.2 + Math.abs(wob), z, 1.2, 0.2, M.acc, { k: 0, g: G.tail }); break;
      case 3: B.limb([[0, cy - 4, 0], [wob, cy - 7, -1.6], [wob * 2 + 1.2, cy - 9, -1], [wob * 2 + 0.6, cy - 10, 0.6]], 3, 0.5, M.body, { k: 1.2, g: G.tail }); break;
      default: B.X(0, 1.4, 0, 5, 1.4, 4.4, 0.8, M.stone, { k: 0, g: G.tail }); if (cy > 9) B.C(0, 2.4, 0, 0, cy - 4, 0, 2.6, 2.2, M.stone, { k: 0.8, g: G.tail }); break;
    }
  }

  // ---------------- parte especial (define o elemento) ----------------
  // O corpo já é feito do elemento; cada essência ganha uma forma própria:
  // Água: crista de onda no topo e bolhas orbitando. Eletricidade: anel elétrico, raios e topo em zigue-zague.
  // Fogo: coroa de chamas e brasas orbitando. Terra: pedras orbitando e cristais no topo.
  function special(B, el, K, pose) {
    const [tx, ty, tz] = K.top, [cx, cy, cz] = K.core.c, r = K.core.r;
    const spin = (pose.walk || 0) * 0.6;
    switch (el) {
      case 'water':
        waveCrest(B, tx, ty + 0.2, tz - 1.2, 1.5);
        for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4 + spin; bubble(B, cx + Math.cos(a) * (r + 3.4), cy + Math.sin(a * 2) * 1.6, cz + Math.sin(a) * (r + 2.4) * 0.6, 1.3 - (i % 2) * 0.35); }
        break;
      case 'electric':
        B.T(cx, cy, cz, r + 3.2, 0.5, M.volt, { k: 0, g: G.deco, rot: [20, 0, 15] });
        bolt(B, cx - r - 3.8, cy - 1.6, cz, 5.6, -1); bolt(B, cx + r + 3.6, cy - 3.0, cz, 5.6, 1);
        for (const i of [-1, 0, 1]) zigSpike(B, tx + i * 1.8, ty - 0.8, tz - 0.4, tx + i * 3.0, ty + 5.2 - Math.abs(i) * 1.2, tz - 1.4, 1.0, { dir: i || 1 });
        break;
      case 'fire':
        flameFan(B, tx, ty - 1.0, tz - 0.4, 1.45, 3, { h: 3.8, back: 0.8 });
        for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.9 + spin; ember(B, cx + Math.cos(a) * (r + 3.2), cy + 1.0 + Math.sin(a) * 1.4, cz + Math.sin(a) * (r + 2) * 0.6, 1.1); }
        break;
      default:
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3 + spin; rockPlate(B, cx + Math.cos(a) * (r + 3.4), cy + Math.sin(a * 3) * 1.2, cz + Math.sin(a) * (r + 2.4) * 0.7, 1.3, 1.1, 1.2, [a * 40, a * 70, 10], i % 2 ? M.stone : M.rock); }
        crystalCluster(B, tx, ty - 1.4, tz - 0.4, 1.3, 3, { h: 3.6 });
        break;
    }
  }

  function elemental(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const lean = (pose.atk || 0) * 1.4, wob = pose.walk || 0;
    const cy = 10.4 + (pose.walk ? Math.abs(wob) * 0.6 : 0);
    const K = (BASES[P.body] || baseNucleo)(B, P, pose, cy, lean);
    legs(B, P, K.legsY, pose);
    head(B, P, K, lean, pal);
    arms(B, P, K.arms, pose, lean);
    special(B, mon.element, K, pose);
    B.hover = P.legs === 1 || P.legs === 4 ? 0 : 3.2;
    return B;
  }

  const SCALE = [1.12, 1.05, 1.08, 1.02, 0.98];
  Models.register('elemental', {
    build: elemental,
    scale: (mon) => SCALE[mon.parts.body] || 1.12,
    yaw: () => ({ front: 18, side: 90, back: 162 }),
    hovers: (mon) => mon.parts.legs !== 1 && mon.parts.legs !== 4,
  });
})();
