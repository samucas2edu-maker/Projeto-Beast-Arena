'use strict';
// =============================================================
// HUMANOIDES — 5 bases: Aventureiro, Anão, Ogro, Goblin, Centauro (v0.28: retrabalhados, com cinto, alça e cachecol,
// barba trançada, presas, narigão e aljava). Cabeça = capuz/elmo/máscara/sábio/faixa; braços = mãos e armas, que
// golpeiam e conjuram com as mãos; pernas = pernas e botas (no centauro, as quatro patas).
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, spike, rockPlate, flameFan, bubble, spark, moss, gaitState, bodyMotion, legChain, drawLeg,
    v3, ik2, handTarget, shoulderAt, casting } = Models.kit;

  // o passo do Centauro (v0.48, Models.kit.gaitState): o passo em quatro tempos do cavalo, o tronco de gente indo junto
  // com o corpo de cavalo. Os outros andam de pé
  const CENTAUR_GAIT = { gait: 'walk', stride: 3.6, lift: 2.0, bob: 0.35, pitch: 0.8, roll: 1.4, nod: 0.5 };
  const pt = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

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
  // as quatro patas do Centauro (v0.48): pernas de cavalo de três ossos (Models.kit.legChain: o joelho da dianteira e o
  // jarrete da traseira dobrando no balanço), o casco inclinando com a quartela; o quadril anda com o corpo (mo.at)
  function horseLegs(B, P, st, mo, by) {
    const legR = P.legs === 3 ? 1.35 : 1.0, legMat = P.legs === 2 ? M.skin : M.cloth2;
    [[2.3, 1.2, G.fl, true], [-2.3, 1.2, G.fr, true], [2.5, -6.4, G.hl, false], [-2.5, -6.4, G.hr, false]].forEach(([x, z, g, front], i) => {
      const L = st.legs[i], foot = [x * 1.02, 0.9 + L.dy, z + 0.4 + L.dz];
      if (!front) { const q = mo.at([x * 0.9, by - 0.6, z]); B.E(q[0], q[1], q[2], 2.1, 2.8, 2.6, M.cloth2, { k: 1.4, g: G.body }); }   // anca
      const top = mo.at([x, by - 1.6, z]), h = top[1] - foot[1];
      const c = legChain(top, foot, front ? [h * 0.44, h * 0.38, h * 0.24] : [h * 0.42, h * 0.42, h * 0.34], front, L, front ? { carpus: 10 } : { hock: 22 });
      drawLeg(B, c, [legR * 1.3, legR * 1.12, legR * 0.95, legR * 0.9], legMat, g, { k: 0.8 });
      B.at(c.foot, 0, c.tilt, 0, 1, () => B.E(0, 0, 0.2, P.legs === 4 ? 1.6 : 1.2, P.legs === 4 ? 1.2 : 0.9, P.legs === 4 ? 1.8 : 1.3, P.legs === 4 ? M.steel : M.dark, { k: 0.4, g }));   // cascos
      if (P.legs === 0) B.C(c.ank[0], c.ank[1], c.ank[2], c.foot[0], c.foot[1], c.foot[2], legR * 1.08, legR * 1.02, M.white, { k: 0.3, g });   // meias brancas
      if (P.legs === 1) { const m = pt(c.ank, c.foot, 0.3); B.T(m[0], m[1], m[2], legR * 1.08, 0.4, M.cloth, { k: 0.1, g }); }                 // faixas
      if (P.legs === 2) { const m = pt(c.ank, c.foot, 0.7); B.E(m[0], m[1], m[2], 1.6, 1.1, 1.6, M.white, { k: 0.6, g }); }                     // tufos
      if (P.legs === 3) B.E(c.ank[0], c.ank[1] + 0.2, c.ank[2] + (front ? 0.6 : -0.6), legR * 1.1, legR * 1.0, legR * 0.8, M.metal, { k: 0.3, g });   // joelheiras
    });
  }

  // ---------------- bases ----------------
  // proporções "chibi" (v0.28: a cabeça um pouco menor e o tronco mais alto, para os braços e o golpe aparecerem); cada
  // corpo tem o seu jeito: o aventureiro com cinto, alça, bolsinha e cachecol; o anão com a barba ruiva trançada, o
  // cinturão e as ombreiras de metal; o ogro com a barriga, o cinto de corda, a ombreira de espinhos e as presas; o goblin
  // corcunda com o colete rasgado, as orelhas enormes e o narigão; o centauro com a couraça de couro e a aljava nas costas
  function baseAventureiro(B, P, pose, lean, st, parts) {
    const len = 4.0, ty = len + 4.0, z = lean * 0.3;
    bipedLegs(B, P, pose, { len, spread: 1.05, th: 1.2, stride: 0.9, foot: 1.1 });
    B.E(0, ty, z, 3.5, 3.9, 2.7, M.cloth, { g: G.body });                                                // túnica
    B.T(0, ty - 2.2, z, 3.15, 0.55, M.wood, { k: 0.2, g: G.deco });                                      // cinto
    B.X(0, ty - 2.2, z + 2.95, 0.7, 0.6, 0.3, 0.15, M.metal, { k: 0, g: G.deco });                        // fivela
    B.E(2.3, ty - 2.8, z + 1.7, 0.95, 0.95, 0.75, M.wood, { k: 0.3, g: G.deco });                         // bolsinha
    B.C(2.5, ty + 2.6, z + 1.4, -2.3, ty - 1.4, z + 2.1, 0.4, 0.4, M.wood, { k: 0.1, g: G.deco });       // alça
    B.T(0, ty + 3.3, z - 0.1, 2.2, 0.85, M.mark, { k: 0.3, g: G.deco });                                  // cachecol
    B.limb([[-0.8, ty + 3.0, z - 2.0], [-1.6 + (pose.walk || 0) * 0.6, ty + 1.4, z - 3.6], [-2.0 + (pose.walk || 0), ty - 0.6, z - 4.4]], 0.8, 0.45, M.mark, { k: 0.4, g: G.deco });
    parts({ ty, sh: (sd) => [sd * 3.2, ty + 2.2, z], hand: (sd) => [sd * 4.4, ty - 2.2, 1.2], L: [2.6, 2.5], armK: 1.0,
      head: { c: [0, ty + 7.2, lean * 0.4], k: 1.02 }, chest: [0, ty + 1.2, z + 2.7] });
  }
  function baseAnao(B, P, pose, lean, st, parts) {
    const len = 2.6, ty = len + 4.2, z = lean * 0.3;
    bipedLegs(B, P, pose, { len, spread: 1.15, th: 1.35, stride: 0.7, foot: 1.2 });
    B.E(0, ty, z, 4.6, 4.0, 3.6, M.cloth, { g: G.body });
    B.T(0, ty - 1.8, z, 4.4, 0.75, M.wood, { k: 0.4, g: G.body });                                       // cinturão
    B.X(0, ty - 1.8, z + 4.0, 1.1, 0.85, 0.4, 0.2, M.metal, { k: 0, g: G.deco });                         // fivela grande
    for (const sd of [1, -1]) B.E(sd * 3.9, ty + 2.6, z, 1.9, 1.3, 2.0, M.steel, { k: 0.5, g: G.deco });   // ombreiras
    if (P.head !== 3) {                                                                                     // barba ruiva trançada
      B.E(0, ty + 2.6, z + 2.6, 2.7, 2.4, 1.5, M.rust, { k: 0.8, g: G.ear });
      B.C(0, ty + 1.2, z + 3.4, (pose.walk || 0) * 0.3, ty - 1.6, z + 3.8, 1.2, 0.5, M.rust, { k: 0.6, g: G.ear });
      B.T((pose.walk || 0) * 0.2, ty - 0.6, z + 3.6, 0.85, 0.3, M.metal, { k: 0, g: G.deco, rot: [0, 90, 0] });
    }
    parts({ ty, sh: (sd) => [sd * 4.2, ty + 1.8, z], hand: (sd) => [sd * 5.4, ty - 2.2, 1.2], L: [2.5, 2.4], armK: 1.1,
      head: { c: [0, ty + 6.9, lean * 0.4], k: 1.04 }, chest: [0, ty + 0.6, z + 3.5] });
  }
  function baseOgro(B, P, pose, lean, st, parts) {
    const len = 3.4, ty = len + 5.4, z = lean * 0.3;
    bipedLegs(B, P, pose, { len, spread: 1.45, th: 1.55, stride: 0.8, bow: 1.0, foot: 1.25 });
    B.E(0, len + 1.0, 0.4, 4.4, 1.9, 3.8, M.cloth2, { k: 1.0, g: G.body });                              // tanga
    B.E(0, ty - 1.0, 1.0 + z, 5.6, 5.0, 4.8, M.skin, { g: G.body });                                     // barriga
    B.E(0, ty - 1.4, 5.7 + z, 0.5, 0.6, 0.3, M.body2, { k: 0, g: G.deco });                              // umbigo
    B.T(0, ty - 3.8, 0.9 + z, 5.0, 0.6, M.wood, { k: 0.3, g: G.deco });                                   // cinto de corda
    B.E(0, ty + 2.8, -0.6 + z, 6.0, 3.6, 3.8, M.skin, { k: 2.4, g: G.body });                            // ombros curvados
    B.E(5.6, ty + 4.0, -0.4 + z, 2.6, 1.5, 2.6, M.steel, { k: 0.5, g: G.deco });                          // ombreira de espinhos
    for (let i = 0; i < 3; i++) B.C(4.6 + i * 1.0, ty + 5.0, -0.8 + z + i * 0.4, 5.0 + i * 1.3, ty + 7.6 - i * 0.4, -1.2 + z + i * 0.4, 0.6, 0.12, M.steel, { k: 0.2, g: G.deco });
    parts({ ty, sh: (sd) => [sd * 5.6, ty + 3.2, -0.4 + z], hand: (sd) => [sd * 6.8, ty - 4.4, 2.4], L: [3.4, 3.2], armK: 1.4,
      head: { c: [0, ty + 6.3, 2.6 + lean], k: 0.92, tusks: true }, chest: [0, ty + 2.2, z + 4.4] });
  }
  function baseGoblin(B, P, pose, lean, st, parts) {
    const len = 3.0, ty = len + 3.4, z = lean * 0.3;
    bipedLegs(B, P, pose, { len, spread: 0.95, th: 0.9, stride: 1.0 });
    B.E(0, ty, 0.4 + z, 2.9, 3.2, 2.4, M.cloth, { g: G.body, rot: [0, 16, 0] });                         // colete
    for (const [x, d] of [[-1.6, 1.4], [0.2, 2.0], [1.8, 1.2]]) B.C(x, ty - 2.0, 1.6 + z, x * 1.1, ty - 2.0 - d, 1.8 + z, 0.8, 0.1, M.cloth, { k: 0.4, g: G.body });   // barra rasgada
    B.T(0, ty - 1.6, 0.4 + z, 2.7, 0.42, M.wood, { k: 0.2, g: G.deco });
    B.E(-2.0, ty - 2.2, 1.6 + z, 0.8, 0.8, 0.6, M.wood, { k: 0.3, g: G.deco });                           // bolsinha
    const hy = ty + 5.7, hz = 1.2 + lean * 0.5;
    for (const sd of [1, -1]) {                                                                             // orelhas enormes
      B.C(sd * 4.2, hy + 0.6, hz - 0.2, sd * 8.6, hy + 2.0, hz - 1.4, 1.7, 0.35, M.skin, { k: 0.6, g: G.ear });
      B.C(sd * 4.8, hy + 0.7, hz + 0.3, sd * 7.7, hy + 1.7, hz - 0.5, 0.75, 0.2, M.pink, { k: 0, g: G.ear });
    }
    parts({ ty, sh: (sd) => [sd * 2.6, ty + 1.8, 0.6 + z], hand: (sd) => [sd * 3.8, ty - 2.0, 1.8], L: [2.2, 2.0], armK: 0.85,
      head: { c: [0, hy, hz], k: 1.06, nose: true }, chest: [0, ty + 0.6, z + 2.6] });
  }
  function baseCentauro(B, P, pose, lean, st, parts) {
    const by = 8.0, sw = st.tail;   // v0.48: mais alto, as pernas de cavalo à mostra
    const mo = bodyMotion(st, [0, by, -2.6]);
    horseLegs(B, P, st, mo, by);
    mo.body(B, () => {
      B.E(0, by, -2.8, 3.8, 3.8, 5.2, M.cloth2, { g: G.body });                                             // corpo de cavalo
      B.E(0, by + 1.6, 0.8, 3.0, 3.2, 2.8, M.cloth2, { k: 1.6, g: G.body });                                // o peito, subindo para o tronco
      B.limb([[0, by + 1.8, -7.6], [sw * 0.8, by - 1.2, -9.2], [sw * 1.4, by - 4.0, -9.4]], 1.4, 0.8, M.dark, { k: 0.8, g: G.tail });   // cauda
      const ty = by + 4.8, z = 2.0 + lean * 0.3;
      B.E(0, ty, z, 3.2, 3.8, 2.5, M.cloth, { k: 1.8, g: G.body });
      B.E(0, ty + 0.4, z + 0.6, 2.9, 2.8, 2.2, M.wood, { k: 0.6, g: G.deco });                               // couraça de couro
      B.E(3.0, ty + 2.6, z, 1.6, 1.1, 1.7, M.wood, { k: 0.4, g: G.deco });                                  // ombreira
      B.C(-2.0, ty - 1.6, z - 2.6, 1.8, ty + 4.4, z - 3.0, 0.95, 1.15, M.wood, { k: 0.2, g: G.deco });       // aljava nas costas
      for (const [dx, dz] of [[0, 0], [0.6, 0.5], [-0.5, 0.4]]) {
        B.C(1.8 + dx, ty + 4.4, z - 3.0 + dz, 2.4 + dx, ty + 6.4, z - 3.2 + dz, 0.2, 0.2, M.wood, { k: 0, g: G.deco });
        B.C(2.4 + dx, ty + 6.4, z - 3.2 + dz, 2.6 + dx, ty + 7.2, z - 3.3 + dz, 0.5, 0.1, M.white, { k: 0, g: G.deco });   // penas das flechas
      }
      parts({ ty, sh: (sd) => [sd * 3.1, ty + 1.8, z], hand: (sd) => [sd * 4.3, ty - 2.4, 3.4], L: [2.5, 2.4], armK: 0.95, sw: -st.tail * 0.5,
        head: { c: [0, ty + 6.9, 2.4 + lean * 0.4], k: 1.0 }, chest: [0, ty + 1.0, lean * 0.3 + 4.5] });
    });
  }
  const BASES = [baseAventureiro, baseAnao, baseOgro, baseGoblin, baseCentauro];

  // ---------------- braços e cabeça ----------------
  // 0 punhos enfaixados · 1 braços com lâminas (a lâmina sai do antebraço, para a frente) · 2 mãos místicas (luz e
  // orbes) · 3 braços fortes (bíceps e punhos grandes) · 4 mãos ágeis (luvas escuras e a adaga na mão da frente).
  // Braço de dois ossos (ombro, cotovelo, mão): no golpe a mão da frente vai até o alvo na altura do peito e a outra
  // recua; na conjuração as duas vêm para a frente, abertas, com a luz do elemento entre elas.
  function arms(B, P, K, pose, el) {
    const sw = K.sw != null ? K.sw : pose.walk || 0, ak = K.armK, [L1, L2] = K.L.map((v) => v * ak);
    const armR = (P.arms === 3 ? 1.5 : P.arms === 4 ? 0.9 : 1.05) * ak;
    let castAt = null;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      const sh = shoulderAt(pose, sd, K.sh(sd), 1.2 * ak), r0 = K.hand(sd);
      const rest = [r0[0], r0[1], r0[2] - sd * sw * 1.6];
      const tgt = handTarget(pose, sd, sh, rest, (L1 + L2) * 0.97, { strikeY: -0.32, castY: -0.25 });
      const { el: elb, hand } = ik2(sh, tgt, L1, L2, [sd * 0.6, -0.5, -0.6]);
      if (sd < 0) castAt = [hand[0] * 0.2, hand[1] + 0.4, hand[2] + 1.8];
      // ponto ao longo do braço (0 = ombro, 0,5 = cotovelo, 1 = mão)
      const at = (t) => (t < 0.5 ? v3.mix(sh, elb, t * 2) : v3.mix(elb, hand, t * 2 - 1));
      B.C(sh[0], sh[1], sh[2], elb[0], elb[1], elb[2], armR, armR * 0.92, M.skin, { k: 0.7, g });
      B.C(elb[0], elb[1], elb[2], hand[0], hand[1], hand[2], armR * 0.92, armR * 0.86, M.skin, { k: 0.6, g });
      const u = v3.norm(v3.sub(hand, elb));
      let handMat = M.skin, hs = 1.3;
      switch (P.arms) {
        case 0:
          for (const t of [0.66, 0.84]) { const q = at(t); B.C(q[0] - u[0] * 0.3, q[1] - u[1] * 0.3, q[2] - u[2] * 0.3, q[0] + u[0] * 0.3, q[1] + u[1] * 0.3, q[2] + u[2] * 0.3, armR * 1.08, armR * 1.08, M.white, { k: 0.1, g }); }
          handMat = M.white; hs = 1.45;
          break;
        case 1: {                                                                                             // lâmina do antebraço
          const b0 = at(0.62), tip = v3.add(hand, v3.mul(u, 4.0 * ak));
          B.C(b0[0], b0[1] + 0.5 * ak, b0[2], tip[0], tip[1] + 0.2 * ak, tip[2], 0.85 * ak, 0.12, M.steel, { k: 0, g });
          break;
        }
        case 2:
          handMat = M.glow; hs = 1.5;
          for (const d of [0, 1]) B.E(hand[0] + sd * (1.4 + d * 0.6) * ak, hand[1] + (1.4 + d * 1.8) * ak, hand[2] + (0.6 - d * 1.4) * ak, 0.72 * ak, 0.72 * ak, 0.72 * ak, M.glow, { k: 0, g: G.deco });
          break;
        case 3: {                                                                                             // bíceps
          const q = at(0.26);
          B.E(q[0] + sd * 0.3, q[1] + 0.2, q[2], armR * 1.35, armR * 1.25, armR * 1.3, M.skin, { k: 0.8, g });
          hs = 1.6;
          break;
        }
        default:
          handMat = M.dark; hs = 1.25;
          if (sd < 0) {                                                                                     // adaga na mão da frente
            const tip = v3.add(hand, v3.mul(v3.norm(v3.add(u, [0, 0.5, 0.3])), 3.6 * ak));
            B.C(hand[0], hand[1], hand[2], tip[0], tip[1], tip[2], 0.48 * ak, 0.1, M.steel, { k: 0, g });
          }
          break;
      }
      B.E(hand[0], hand[1], hand[2], armR * hs, armR * hs, armR * hs, handMat, { k: 0.4, g });
      armSpecial(B, el, at, hand, armR, sd, g, ak);
    }
    if (casting(pose) && castAt) B.E(castAt[0], castAt[1], castAt[2], 1.3, 1.3, 1.3, M.glow, { k: 0, g: G.deco });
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
    if (P.head === 0) { B.E(0, 0.6, -1.2, 5.1, 5.3, 4.8, M.cloth, { k: 0.6, g: G.ear }); B.C(0, 3.8, -3.4, 0, 5.0, -6.0, 2.0, 0.4, M.cloth, { k: 0.6, g: G.ear }); }
    if (P.head === 4) for (let i = -2; i <= 2; i++) spike(B, i * 1.6, 2.8, -0.8, i * 2.6, 7, -1.6, 1.3, M.dark, { g: G.ear });
    B.E(0, 0, 0, 4.6, 4.5, 4.3, M.skin, { k: 1, g: G.head });
    if (h.tusks && P.head !== 2) for (const sd of [1, -1]) B.C(sd * 1.7, -2.6, 3.4, sd * 2.1, -0.4, 4.6, 0.62, 0.12, M.claw, { k: 0, g: G.deco });   // presas do ogro
    if (h.nose && P.head !== 2) B.C(0, -0.4, 3.8, 0, -1.4, 6.6, 0.95, 0.2, M.skin, { k: 0.4, g: G.head });                                         // narigão do goblin
    switch (P.head) {
      case 0: B.E(0, 3.0, 0.9, 4.6, 1.8, 3.8, M.cloth, { k: 0.5, g: G.ear }); B.headEyes(0, 0, 0, 4.6, 4.5, 4.3, 26, -0.4, eyePattern('glow', s, pal[M.glow].ramp[4], 0)); break;
      case 1: B.E(0, 1.8, 0, 4.9, 3.4, 4.6, M.steel, { k: 0.5, g: G.ear }); B.X(0, 0.2, 4.2, 0.45, 1.6, 0.4, 0.15, M.steel, { k: 0, g: G.ear }); for (const sd of [1, -1]) B.limb([[sd * 3.8, 2.6, 0], [sd * 6.2, 4.4, -0.6], [sd * 6.4, 7.2, -1]], 1.2, 0.3, M.horn, { k: 0.4, g: G.deco }); B.headEyes(0, 0, 0, 4.6, 4.5, 4.3, 26, -0.8, eyePattern('normal', s, 0, 0)); B.mouth(0, -2.8, 4.0, mouthPattern('smile', s), 0.5); break;
      case 2: B.E(0, -0.2, 2, 3.8, 4.2, 2.8, M.wood, { k: 0.4, g: G.head, mat2: M.mark, pat: (x, y) => Math.abs(Math.sin(y * 1.6 / s)) > 0.93 }); for (const [x, c] of [[-1.6, M.mark], [0, M.acc], [1.6, M.mark]]) B.E(x, 4.6 + (x ? 0 : 0.8), -0.6, 0.55, 2.0, 0.3, c, { k: 0.2, g: G.deco, rot: [0, 0, x * -12] }); B.headEyes(0, 0.4, 2, 3.8, 4.2, 2.8, 26, 0.4, eyePattern('dot', s, 0, 0)); B.mouth(0, -2, 4.6, mouthPattern('teeth', s), 0.4); break;
      case 3: B.headEyes(0, 0, 0, 4.6, 4.5, 4.3, 26, 0, eyePattern('closed', s, 0, 0)); B.C(0, -2, 3, 0, -7, 2.6, 2.6, 0.6, M.white, { k: 0.6, g: G.deco }); for (const sd of [1, -1]) B.E(sd * 1.6, 1.6, 3.6, 1.1, 0.4, 0.4, M.white, { k: 0, g: G.head }); break;
      default: B.T(0, 1.8, 0, 4.4, 0.55, M.acc, { k: 0.2, g: G.deco }); B.headEyes(0, 0, 0, 4.6, 4.5, 4.3, 26, -0.4, eyePattern('angry', s, 0, 0)); B.mouth(0, -2.6, 4.0, mouthPattern('open', s), 0.5); break;
    }
    B.pop();
  }

  function humanoid(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const lean = (pose.atk || 0) * 1.2;
    const st = gaitState(pose, P.body === 4 ? CENTAUR_GAIT : {});
    // os braços, a cabeça e o enfeite entram com o corpo (no Centauro, dentro do corpo de cavalo andando)
    (BASES[P.body] || baseAventureiro)(B, P, pose, lean, st, (K) => {
      arms(B, P, K, pose, mon.element);
      head(B, P, K.head, pal, mon.element);
      bodySpecial(B, mon.element, K);
    });
    return B;
  }

  const SCALE = [1.08, 1.12, 0.95, 1.08, 0.9];
  Models.register('humanoid', {
    build: humanoid,
    gait: (mon) => (mon.parts.body === 4 ? CENTAUR_GAIT : null),
    scale: (mon) => SCALE[mon.parts.body] || 1.08,
    yaw: (mon) => (mon.parts.body === 4 ? { front: 28, side: 90, back: 152 } : { front: 20, side: 90, back: 160 }),
    hovers: () => false,
  });
})();
