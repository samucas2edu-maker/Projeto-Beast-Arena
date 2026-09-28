'use strict';
// =============================================================
// HUMANOIDES — 5 bases: Aventureiro, Anão, Ogro, Goblin, Centauro.
// Cabeça = capuz/elmo/máscara/sábio/faixa; braços = mãos e armas;
// pernas = pernas e botas (no centauro, as quatro patas).
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, spike, quadLegs, flame, drop, bolt, rockPlate,
    flameFan, ember, bubble, spark, rockCluster, moss } = Models.kit;

  // ---------------- pernas ----------------
  // 0 corredor (meias listradas, tênis branco) · 1 lutador (calça larga, faixas no tornozelo, pés descalços) ·
  // 2 pés leves (descalços, tornozeleiras com asinhas) · 3 pernas firmes (grossas, joelheiras de metal) · 4 botas pesadas
  function bipedLegs(B, P, pose, L) {
    const sw = pose.walk || 0;
    const spread = (P.legs === 1 ? 2.4 : 1.7) * L.spread;
    const legR = (P.legs === 3 ? 1.65 : P.legs === 0 ? 1.1 : 1.25) * L.th;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.fl : G.fr;
      const fz = sd * sw * 1.8 * L.stride, fy = Math.max(0, sd * sw) * 0.8;
      const hip = [sd * spread * 0.7, L.len + 0.6, 0], ft = [sd * spread, 1.2 + fy, fz];
      const knee = [lerp(hip[0], ft[0], 0.5) + sd * (L.bow || 0), lerp(hip[1], ft[1], 0.5), lerp(hip[2], ft[2], 0.5) + 0.3];
      const legMat = P.legs === 2 ? M.skin : M.cloth2;
      if (L.bow) B.limb([hip, knee, ft], legR, legR * 0.9, legMat, { k: 0.6, g });
      else B.C(hip[0], hip[1], hip[2], ft[0], ft[1], ft[2], legR, legR * 0.9, legMat, { k: 0.6, g });
      const bk = L.foot || 1, fx = ft[0], fyy = 0.9 + fy;
      switch (P.legs) {
        case 0:
          B.C(knee[0], knee[1], knee[2], ft[0], ft[1], ft[2], legR * 1.06, legR, M.mark, { k: 0.3, g });
          B.T(lerp(knee[0], ft[0], 0.45), lerp(knee[1], ft[1], 0.45), lerp(knee[2], ft[2], 0.45), legR * 1.08, 0.35, M.white, { k: 0.1, g });
          B.E(fx, fyy, fz + 0.9 * bk, 1.4 * bk, 0.95, 2.1 * bk, M.white, { k: 0.5, g });
          break;
        case 1:
          B.E(knee[0], knee[1] + 0.4, knee[2], legR * 1.9, Math.max(1.6, L.len * 0.42), legR * 1.8, M.cloth2, { k: 0.8, g });
          B.T(ft[0], ft[1] + 0.3, ft[2], legR * 1.0, 0.4, M.white, { k: 0.1, g });
          B.E(fx, fyy, fz + 0.7 * bk, 1.25 * bk, 0.8, 1.8 * bk, M.skin, { k: 0.5, g });
          break;
        case 2:
          B.T(ft[0], ft[1] + 0.4, ft[2], legR * 1.05, 0.35, M.metal, { k: 0.1, g });
          B.E(ft[0] + sd * 1.0, ft[1] + 1.4, ft[2] - 1.2, 0.35, 1.3, 1.9, M.white, { k: 0.3, g, rot: [0, sd * 20, sd * -35] });   // asinha
          B.E(fx, fyy, fz + 0.7 * bk, 1.2 * bk, 0.75, 1.8 * bk, M.skin, { k: 0.5, g });
          break;
        case 3:
          B.E(knee[0], knee[1], knee[2] + legR * 0.7, legR * 1.1, legR * 1.1, legR * 0.8, M.metal, { k: 0.3, g });
          B.E(fx, fyy + 0.1, fz + 0.8 * bk, 1.6 * bk, 1.1, 2.1 * bk, M.dark, { k: 0.5, g });
          break;
        default:
          B.C(lerp(knee[0], ft[0], 0.3), lerp(knee[1], ft[1], 0.3), lerp(knee[2], ft[2], 0.3), ft[0], ft[1], ft[2], legR * 1.45, legR * 1.3, M.dark, { k: 0.4, g });
          B.E(fx, fyy + 0.3, fz + 0.9 * bk, 2.0 * bk, 1.5, 2.7 * bk, M.dark, { k: 0.5, g });
          B.E(fx, fyy + 0.2, fz + 2.6 * bk, 1.3 * bk, 0.9, 0.9, M.steel, { k: 0.3, g });
          break;
      }
    }
  }
  function horseLegs(B, P, pose, by) {
    const legR = P.legs === 3 ? 1.35 : 1.0, legMat = P.legs === 2 ? M.skin : M.cloth2;
    quadLegs({ fx: 2.3, fz: 1.2, hx: 2.5, hz: -6.4, stride: 1.9 }, pose, (x, z0, fz, fy, g, sd, front) => {
      if (!front) B.E(x * 0.9, by - 0.6, z0, 2.1, 2.8, 2.6, M.cloth2, { k: 1.4, g: G.body });
      B.limb([[x, by - 1.6, z0], [x * 1.02, 3.6 + fy, z0 + (front ? 0.5 : -0.5)], [x * 1.02, 1.4 + fy, fz + 0.4]], legR * 1.3, legR * 1.0, legMat, { k: 0.8, g });
      B.E(x * 1.02, 0.9 + fy, fz + 0.6, (P.legs === 4 ? 1.6 : 1.2), P.legs === 4 ? 1.2 : 0.9, (P.legs === 4 ? 1.8 : 1.3), P.legs === 4 ? M.steel : M.dark, { k: 0.4, g });   // cascos
      if (P.legs === 0) B.C(x * 1.02, 2.8 + fy, fz + 0.2, x * 1.02, 1.4 + fy, fz + 0.4, legR * 1.1, legR * 1.05, M.white, { k: 0.3, g });   // meias brancas
      if (P.legs === 1) B.T(x * 1.02, 3.2 + fy, fz + 0.3, legR * 1.1, 0.4, M.cloth, { k: 0.1, g });                                           // faixas
      if (P.legs === 2) B.E(x * 1.02, 2.0 + fy, fz + 0.2, 1.6, 1.1, 1.6, M.white, { k: 0.6, g });                                             // tufos
      if (P.legs === 3) B.E(x * 1.02, 3.6 + fy, z0 + (front ? 1.2 : -1.0), legR * 1.1, legR * 1.0, legR * 0.8, M.metal, { k: 0.3, g });      // joelheiras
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
  // 0 punhos enfaixados · 1 braços com lâminas · 2 mãos místicas (luz e orbes) · 3 braços fortes (bíceps e punhos grandes) ·
  // 4 mãos ágeis (luvas escuras e adaga)
  function arms(B, P, K, pose, el) {
    const sw = pose.walk || 0;
    const armR = (P.arms === 3 ? 1.6 : P.arms === 4 ? 0.9 : 1.1) * K.armK, ak = K.armK;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      const swing = -sd * sw * 1.6 + (pose.atk > 0 && sd > 0 ? 2.4 : 0);
      const [sx, sy, sz] = K.sh(sd), h = K.hand(sd);
      const hx = h[0], hy = h[1], hz = h[2] + swing;
      const at = (t) => [lerp(sx, hx, t), lerp(sy, hy, t), lerp(sz, hz, t)];
      B.C(sx, sy, sz, hx, hy, hz, armR, armR * 0.9, M.skin, { k: 0.7, g });
      let handMat = M.skin, hs = 1.3;
      switch (P.arms) {
        case 0:
          for (const t of [0.6, 0.78]) { const q = at(t); B.T(q[0], q[1], q[2], armR * 1.08, 0.42 * ak, M.white, { k: 0.1, g }); }
          handMat = M.white; hs = 1.45;
          break;
        case 1:
          B.C(hx + sd * 0.5 * ak, hy + 2.6 * ak, hz - 0.6, hx + sd * 1.0 * ak, hy - 4.6 * ak, hz + 3.0 * ak, 0.85 * ak, 0.12, M.steel, { k: 0, g });
          break;
        case 2:
          handMat = M.glow; hs = 1.55;
          for (const d of [0, 1]) B.E(hx + sd * (1.6 + d * 0.6) * ak, hy + (1.4 + d * 1.8) * ak, hz + (1.2 - d * 1.6) * ak, 0.75 * ak, 0.75 * ak, 0.75 * ak, M.glow, { k: 0, g: G.deco });
          break;
        case 3: {
          const q = at(0.28);
          B.E(q[0] + sd * 0.4, q[1], q[2], armR * 1.45, armR * 1.35, armR * 1.4, M.skin, { k: 0.8, g });
          hs = 1.7;
          break;
        }
        default:
          handMat = M.dark; hs = 1.25;
          if (sd > 0) { B.C(hx, hy - 0.6, hz + 0.6, hx + 0.4, hy + 2.8 * ak, hz + 3.2 * ak, 0.45 * ak, 0.1, M.steel, { k: 0, g }); B.E(hx, hy - 0.6, hz + 0.4, 0.5, 0.5, 0.9, M.cloth2, { k: 0, g }); }
          break;
      }
      B.E(hx, hy - 0.6, hz, armR * hs, armR * hs, armR * hs, handMat, { k: 0.4, g });
      armSpecial(B, el, at, [hx, hy - 0.6, hz], armR, sd, g, ak);
    }
  }
  // ---------------- parte especial (define o elemento) ----------------
  // Água "Amuleto das Águas": amuleto grande com gema d'água no peito, capa d'água nas costas e gotas flutuando.
  // Eletricidade "Luvas Voltaicas": manoplas elétricas enormes com punhos e faíscas.
  // Fogo "Tatuagens Ígneas": tatuagens luminosas nos braços e cabelo em chamas.
  // Terra "Braceletes de Pedra": braceletes de pedra nos antebraços e ombreiras de rocha.
  function armSpecial(B, el, at, hand, armR, sd, g, ak) {
    const [hx, hy, hz] = hand;
    switch (el) {
      case 'electric':
        B.E(hx, hy + 0.2, hz, armR * 2.0, armR * 1.9, armR * 2.0, M.volt, { k: 0.4, g });
        { const q = at(0.7); B.T(q[0], q[1], q[2], armR * 1.6, 0.6 * ak, M.volt, { k: 0.2, g }); }
        spark(B, hx + sd * 2.4 * ak, hy + 1.2, hz + 1.0, 1.3 * ak);
        break;
      case 'earth': {
        const a = at(0.55), b = at(0.86);
        B.C(a[0], a[1], a[2], b[0], b[1], b[2], armR * 2.0, armR * 1.9, M.stone, { k: 0.3, g });
        const sh = at(0.02);
        rockPlate(B, sh[0] + sd * 1.0, sh[1] + 1.2, sh[2], 2.5 * ak, 1.6 * ak, 2.4 * ak, [0, 0, sd * -25], M.rock);
        moss(B, sh[0] + sd * 1.0, sh[1] + 2.6, sh[2], 1.1 * ak);
        break;
      }
      case 'fire':
        for (const t of [0.3, 0.55]) { const q = at(t); B.E(q[0] + sd * armR * 0.7, q[1], q[2] + armR * 0.3, 0.35, 0.9 * ak, 0.7, M.flame, { k: 0, g }); }
        break;
      default: break;
    }
  }
  function bodySpecial(B, el, K) {
    const [cx, cy, cz] = K.chest;
    switch (el) {
      case 'water':
        B.T(cx, cy + 0.4, cz, 1.4, 0.35, M.metal, { k: 0.1, g: G.deco, rot: [0, 90, 0] });
        B.E(cx, cy + 0.4, cz + 0.2, 1.1, 1.3, 0.7, M.water, { k: 0, g: G.deco });
        B.E(0, K.ty - 0.4, cz - 4.4, 3.8, 5.0, 0.8, M.water, { k: 0.8, g: G.deco });   // capa d'água
        B.T(0, K.ty - 1.4, 0.4, 5.6, 0.6, M.water, { k: 0, g: G.deco });                  // anel d'água em volta da cintura
        for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; bubble(B, Math.cos(a) * 5.6, K.ty - 1.4, 0.4 + Math.sin(a) * 5.6, 1.0); }
        break;
      case 'electric': spark(B, cx, cy + 0.6, cz + 0.4, 1.4); break;
      case 'fire': B.E(cx + 0.8, cy + 0.6, cz + 0.2, 0.35, 1.3, 0.6, M.flame, { k: 0, g: G.deco }); B.E(cx - 0.9, cy - 0.6, cz + 0.2, 0.35, 1.0, 0.6, M.flame, { k: 0, g: G.deco }); break;
      default: break;
    }
  }
  function head(B, P, h, pal, el) {
    const s = B.s;
    B.push(h.c, 0, 0, 0, h.k);
    if (el === 'fire') flameFan(B, 0, 4.4, -0.8, 1.35, 3, { h: 3.6, back: 1.0 });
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
    head(B, P, K.head, pal, mon.element);
    bodySpecial(B, mon.element, K);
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
