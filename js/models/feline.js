'use strict';
// =============================================================
// FELINOS — 5 bases: Gato, Leão, Guepardo, Esfinge (sentada),
// Gatuno (bípede). Cabeça = rosto/orelhas/juba; braços = patas
// dianteiras; pernas = patas traseiras e cauda.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, flame, drop, spike, bolt, rockPlate, quadLegs,
    flameFan, ember, bubble, waterSail, zigSpike, spark, rockCluster, moss, ik2, handTarget, shoulderAt, casting, clawsAlong } = Models.kit;

  const stripePat = (s, y0) => (x, y, z) => Math.sin(z * 1.35 / s) > 0.55 && y > y0 * s;
  const spotPat = (s) => (x, y, z) => Math.sin(x * 2.1 / s + 1.3) * Math.sin(z * 2.3 / s) * Math.sin(y * 1.9 / s + 0.7) > 0.3;
  const rosettePat = (s) => (x, y, z) => Math.abs(Math.sin(x * 1.9 / s + 0.6) * Math.sin(y * 2.0 / s) * Math.sin(z * 1.8 / s + 1.2)) > 0.42;

  // ---------------- patas ----------------
  // braços: 0 garras retráteis · 1 patas macias (luvas brancas fofas) · 2 garras de sabre (longas, pata escura) ·
  //         3 patas listradas (listras no corpo + faixas nas patas) · 4 garras místicas (patas e garras luminosas)
  function paw(B, P, x, y, z, k, g, sd) {
    switch (P.arms) {
      case 1:
        B.E(x, y + 0.2, z + 0.2, 2.2 * k, 1.35 * k, 2.3 * k, M.white, { k: 0.8, g });
        spike(B, x, y + 0.9 * k, z - 0.6 * k, x + sd * 0.6 * k, y + 0.4 * k, z - 2.4 * k, 0.9 * k, M.white, { g });
        break;
      case 2:
        B.E(x, y, z, 1.5 * k, 0.95 * k, 1.7 * k, M.dark, { k: 0.7, g });
        for (const d of [-0.7, 0, 0.7]) B.C(x + d * k, y + 0.1, z + 1.2 * k, x + d * 1.2 * k, y - 0.7 * k, z + 4.0 * k, 0.55 * k, 0.1, M.claw, { k: 0, g });
        break;
      case 4:
        B.E(x, y, z, 1.6 * k, 1.0 * k, 1.8 * k, M.glow, { k: 0.7, g });
        for (const d of [-0.7, 0, 0.7]) B.C(x + d * k, y + 0.1, z + 1.2 * k, x + d * 1.3 * k, y - 0.5 * k, z + 3.4 * k, 0.45 * k, 0.1, M.glow, { k: 0, g });
        break;
      default:
        B.E(x, y, z, 1.5 * k, 0.95 * k, 1.7 * k, M.body, { k: 0.7, g });
        for (const d of [-0.6, 0, 0.6]) B.C(x + d * k, y - 0.2 * k, z + 1.2 * k, x + d * k, y - 0.7 * k, z + 1.9 * k, 0.35 * k, 0.12, M.claw, { k: 0, g });
        break;
    }
  }
  function frontLeg(B, P, g, hip, fz, fy, k, sd) {
    const r = (P.arms === 1 ? 1.5 : 1.35) * k, [x, y, z] = hip;
    B.C(x, y, z, x, 1.3 * k + fy, fz + 0.5 * k, r, r * 0.9, M.body, { k: 1.1, g });
    if (P.arms === 3) for (const t of [0.35, 0.7]) B.T(x, lerp(y, 1.3 * k + fy, t), lerp(z, fz + 0.5 * k, t), r * 1.02, 0.45 * k, M.dark, { k: 0.2, g });
    if (P.arms === 2) B.C(x, lerp(y, 1.3 * k + fy, 0.5), lerp(z, fz + 0.5 * k, 0.5), x, 1.3 * k + fy, fz + 0.5 * k, r * 1.06, r, M.dark, { k: 0.3, g });
    paw(B, P, x, 0.9 * k + fy, fz + 1.0 * k, k, g, sd || 1);
  }
  function armLimb(B, P, g, sh, el, hd, k, sd) {
    const r = 1.2 * k;
    B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], r * 1.1, r, M.body, { k: 0.9, g });
    B.C(el[0], el[1], el[2], hd[0], hd[1], hd[2], r, r * 0.9, P.arms === 2 ? M.dark : M.body, { k: 0.7, g });
    if (P.arms === 3) B.T(lerp(el[0], hd[0], 0.5), lerp(el[1], hd[1], 0.5), lerp(el[2], hd[2], 0.5), r * 1.02, 0.45 * k, M.dark, { k: 0.2, g });
    const handMat = P.arms === 1 ? M.white : P.arms === 4 ? M.glow : P.arms === 2 ? M.dark : M.body;
    const hs = P.arms === 1 ? 1.75 : 1.3;
    B.E(hd[0], hd[1], hd[2], hs * k, hs * k, hs * k, handMat, { k: 0.5, g });
    if (P.arms === 0 || P.arms === 2 || P.arms === 4) {
      const L = P.arms === 2 ? 3.2 : P.arms === 4 ? 2.4 : 1.4;
      clawsAlong(B, el, hd, 3, L * k, 0.36 * k, P.arms === 4 ? M.glow : M.claw, g, 1.1 * k, 0.35);
    }
  }
  // pernas: 0 saltadoras (ancas altas, cauda curta enrolada) · 1 cauda longa · 2 patas silenciosas (pés fofos brancos) ·
  //         3 cauda felpuda · 4 pernas potentes (grossas, faixas escuras, cauda grossa com tufo)
  const legTh = (P) => (P.legs === 0 ? 1.35 : P.legs === 4 ? 1.45 : 1);
  function hindFoot(B, P, x, y, z, k, g) {
    if (P.legs === 2) B.E(x, y + 0.2, z, 2.0 * k, 1.25 * k, 2.2 * k, M.white, { k: 0.8, g });
    else B.E(x, y, z, 1.4 * k, 0.9 * k, 1.7 * k, M.body, { k: 0.6, g });
  }
  function hindLeg(B, P, g, hip, fz, fy, k) {
    const th = legTh(P) * k, [x, y, z] = hip;
    const hipUp = P.legs === 0 ? 1.0 : 0;
    B.E(x, y + hipUp, z, 2.0 * th, 2.9 * th, 2.7 * th, M.body, { k: 1.5, g: G.body });
    B.C(x, y - 2.2 * k, z + 0.6, x, 1.3 * k + fy, fz + 1 * k, 1.3 * th, 1.15 * k, M.body, { k: 1.0, g });
    if (P.legs === 4) B.T(x, 2.4 * k + fy, fz + 0.9 * k, 1.35 * th, 0.5 * k, M.dark, { k: 0.2, g });
    hindFoot(B, P, x, 0.9 * k + fy, fz + 1.5 * k, k, g);
  }
  function bipedLeg(B, P, sd, g, hip, sw) {
    const th = legTh(P), [x, y, z] = hip;
    const ph = sd * sw, lift = Math.max(0, ph) * 1.1;
    const knee = [x * 1.06, y - 2.8, z + 1.8 + ph], ank = [x * 1.1, 2.8 + lift, z - 1.0 + ph * 1.4], ft = [x * 1.1, 0.9 + lift, z + 1.4 + ph * 1.8];
    B.E(x, y, z, 1.9 * th, 2.6 * th, 2.3 * th, M.body, { k: 1.3, g: G.body });
    B.C(x, y - 1.0, z, knee[0], knee[1], knee[2], 1.4 * th, 1.1, M.body, { k: 0.9, g });
    B.C(knee[0], knee[1], knee[2], ank[0], ank[1], ank[2], 1.1, 0.9, M.body, { k: 0.7, g });
    B.C(ank[0], ank[1], ank[2], ft[0], ft[1], ft[2] - 0.5, 0.9, 0.9, M.body, { k: 0.5, g });
    if (P.legs === 4) B.T(ank[0], ank[1], ank[2], 1.2, 0.45, M.dark, { k: 0.2, g });
    hindFoot(B, P, ft[0], ft[1], ft[2], 1, g);
  }
  // cauda relativa a T.o; a ponta recebe a parte especial
  function tail(B, P, el, T, pose) {
    const sway = (pose.walk || 0) * 1.0;
    let tip;
    B.push(T.o, T.yaw || 0, T.pitch || 0, 0, T.k || 1);
    if (T.wrap) {                                                   // enrolada no chão (esfinge)
      const r = P.legs === 3 ? 1.9 : P.legs === 4 ? 1.5 : 1.1, ext = P.legs === 1 ? 1.35 : 1;
      const pts = [[0, 0, 0], [4.4 * ext, -0.8, 1.0], [5.6 * ext, -1.0, 4.0 * ext], [4.2 * ext, -0.8, 7.0 * ext]];
      B.limb(pts, r, r * 0.75, M.body, { k: 0.9, g: G.tail });
      B.E(pts[3][0], pts[3][1], pts[3][2], 1.3, 1.3, 1.3, M.mark, { k: 0.6, g: G.tail });
      tip = [pts[3][0], pts[3][1] + 1.0, pts[3][2]];
    } else switch (P.legs) {
      case 0: // curta e enrolada
        B.limb([[0, 1, 0], [sway, 3.4, -2.2], [sway * 1.2, 4.6, -0.8]], 1.1, 0.9, M.body, { k: 0.8, g: G.tail });
        B.E(sway * 1.2, 4.8, -0.6, 1.2, 1.2, 1.2, M.mark, { k: 0.8, g: G.tail });
        tip = [sway * 1.2, 5.6, -0.6];
        break;
      case 1: // longa, subindo e curvando
        B.limb([[0, 1, 0], [sway, 3.8, -3], [sway * 1.4, 8, -3.4], [sway * 1.8, 10.5, -1.8]], 1.1, 0.8, M.body, { k: 0.8, g: G.tail });
        B.E(sway * 1.8, 10.4, -1.8, 1.1, 1.3, 1.1, M.mark, { k: 0.8, g: G.tail });
        tip = [sway * 1.8, 11.2, -1.8];
        break;
      case 3: // felpuda
        B.E(sway, 4.6, -2.2, 2.6, 4.8, 2.6, M.body, { k: 1.3, g: G.tail, rot: [0, 30, 0] });
        B.E(sway * 1.5, 8.4, -3.6, 1.9, 1.9, 1.9, M.mark, { k: 1.0, g: G.tail });
        tip = [sway * 1.5, 9.4, -3.6];
        break;
      case 4: // grossa com tufo
        B.limb([[0, 1, 0], [sway, 3.2, -2.4], [sway * 1.4, 5.4, -3.6]], 1.6, 1.3, M.body, { k: 0.9, g: G.tail });
        B.E(sway * 1.5, 6.0, -3.8, 1.8, 2.0, 1.8, M.mark, { k: 0.9, g: G.tail });
        tip = [sway * 1.5, 7.2, -3.8];
        break;
      default: // 2: média, com anéis
        B.limb([[0, 1, 0], [sway, 3.5, -2.6], [sway * 1.5, 6.8, -3.2]], 1.1, 0.75, M.body, { k: 0.8, g: G.tail });
        for (const t of [0.45, 0.8]) B.T(sway * t * 1.5, 1 + t * 5.8, -t * 3.2, 1.0, 0.4, M.dark, { k: 0.2, g: G.tail, rot: [0, 35, 0] });
        B.E(sway * 1.5, 7.0, -3.2, 1.1, 1.3, 1.1, M.mark, { k: 0.8, g: G.tail });
        tip = [sway * 1.5, 7.8, -3.2];
        break;
    }
    if (T.tuft && !T.wrap) B.E(tip[0], tip[1] - 0.8, tip[2], 1.7, 1.9, 1.7, M.mark, { k: 0.8, g: G.tail });
    tailSpecial(B, el, tip);
    B.pop();
  }
  function quadrupede(B, P, pose, d) {
    quadLegs({ fx: d.fx, fz: d.fz, hx: d.hx, hz: d.hz, stride: 2 * d.k }, pose, (x, z0, fz, fy, g, sd, front) => {
      if (front) frontLeg(B, P, g, [x, d.by - 0.6, z0], fz, fy, d.k, sd);
      else hindLeg(B, P, g, [x, d.by - 0.3, z0], fz, fy, d.k);
    });
  }
  const bodyOpt = (P, s, by, extra) => Object.assign({ g: G.body }, P.arms === 3 ? { mat2: M.body2, pat: stripePat(s, by * 0.95) } : {}, extra || {});

  // ---------------- bases ----------------
  // Gato (v0.28): corpo de gato de verdade, esguio, de lombo comprido e pernas à mostra; a cabeça fica à frente do peito,
  // no alto do pescoço (não em cima do corpo) e a cauda sobe em curva
  function baseGato(B, mon, pose, P) {
    const s = B.s, lean = (pose.atk || 0) * 1.8, by = 6.2 + (-Math.abs(pose.walk || 0) * 0.3);
    B.E(0, by + 0.3, 1.6 + lean * 0.3, 3.2, 3.5, 3.1, M.body, bodyOpt(P, s, by));                  // peito
    B.E(0, by + 0.7, -1.7, 2.7, 2.9, 3.3, M.body, Object.assign(bodyOpt(P, s, by), { k: 2.0 }));     // lombo
    B.E(0, by + 0.5, -3.9, 2.9, 3.0, 2.5, M.body, { k: 2.0, g: G.body });                            // quadril
    B.E(0, by - 1.4, 0.8, 2.3, 1.8, 3.0, M.belly, { k: 1.2, g: G.body });                            // barriga
    const hy = by + 5.3, hz = 5.4 + lean;
    B.C(0, by + 1.6, 2.6, 0, hy - 2.6, hz - 1.8, 2.5, 2.3, M.body, { k: 1.4, g: G.body });
    B.E(0, by + 1.2, 3.8 + lean * 0.3, 1.9, 2.2, 1.2, M.belly, { k: 1.0, g: G.body });              // peito claro
    quadrupede(B, P, pose, { by, fx: 2.1, fz: 2.3, hx: 2.3, hz: -4.1, k: 1.0 });
    return { head: { c: [0, hy, hz], k: 1.0 }, tail: { o: [0, by + 0.8, -5.9], k: 1.05 }, back: [0, by + 2.8, -1.4], spots: [[1.6, by + 2.4, 0.2], [-1.4, by + 2.4, -2.6]] };
  }

  function baseLeao(B, mon, pose, P) {
    const s = B.s, lean = (pose.atk || 0) * 2, by = 6.2 + (-Math.abs(pose.walk || 0) * 0.3);
    B.E(0, by, -1.0, 5.0, 4.6, 5.2, M.body, bodyOpt(P, s, by));
    B.E(0, by + 0.9, 2.4 + lean * 0.4, 5.4, 5.2, 4.6, M.body, { k: 2.6, g: G.body });     // ombros largos
    B.E(0, by - 1.1, 2.2, 3.4, 2.6, 2.8, M.belly, { k: 1.2, g: G.body });
    const hy = by + 6.8, hz = 5.0 + lean;
    B.C(0, by + 1.8, 3.4, 0, hy - 3.4, hz - 1.8, 3.8, 3.4, M.body, { k: 1.8, g: G.body });
    for (let i = 0; i < 11; i++) {                                                      // juba emoldurando a cabeça
      const a = (i / 10) * Math.PI * 1.4 - Math.PI * 0.7, ux = Math.sin(a), uy = Math.cos(a);
      B.C(ux * 4.6, hy - 0.8 + uy * 4.4, hz - 2.8, ux * 8.2, hy - 1.0 + uy * 7.0, hz - 4.0, 2.4, 0.6, M.mark, { k: 0.8, g: G.ear });
    }
    quadrupede(B, P, pose, { by, fx: 3.0, fz: 2.8, hx: 3.2, hz: -4.0, k: 1.35 });
    return { head: { c: [0, hy, hz], k: 1.35 }, tail: { o: [0, by + 0.4, -6.0], k: 1.05, tuft: true }, back: [0, by + 3.4, -1.0], spots: [[2.2, by + 3.0, 0], [-1.8, by + 2.6, -2.6]] };
  }

  // Guepardo (v0.28): o felino corredor, alto e magro, de peito fundo, cintura fina e pernas compridas, com manchas
  // redondas e grandes (legíveis em pixel, nada de ruído) e as "lágrimas" escuras no rosto ficam com a cabeça
  const cheetahSpots = (s) => (x, y, z) => {
    const u = x / s, v = y / s, w = z / s;
    return Math.sin(u * 1.25 + 0.6) * Math.sin(w * 1.15 + 0.3) * Math.sin(v * 1.2 + 1.1) > 0.42;
  };
  function baseGuepardo(B, mon, pose, P) {
    const s = B.s, lean = (pose.atk || 0) * 2.0, by = 7.6 + (-Math.abs(pose.walk || 0) * 0.3);
    const spot = { mat2: M.dark, pat: cheetahSpots(s) };
    B.E(0, by + 0.2, 1.4 + lean * 0.3, 3.0, 3.6, 3.0, M.body, Object.assign({ g: G.body }, spot));           // peito fundo
    B.E(0, by + 0.8, -2.2, 2.2, 2.4, 3.6, M.body, Object.assign({ k: 2.0, g: G.body }, spot));              // cintura fina
    B.E(0, by + 0.6, -4.8, 2.6, 2.7, 2.3, M.body, Object.assign({ k: 2.0, g: G.body }, spot));              // quadril
    B.E(0, by - 1.6, 0.8, 2.0, 1.6, 2.6, M.belly, { k: 1.0, g: G.body });
    const hy = by + 5.0, hz = 5.6 + lean;
    B.C(0, by + 1.6, 2.6, 0, hy - 2.4, hz - 1.6, 2.1, 1.9, M.body, { k: 1.3, g: G.body });
    quadrupede(B, P, pose, { by, fx: 1.9, fz: 2.4, hx: 2.1, hz: -5.0, k: 0.92 });
    return { head: { c: [0, hy, hz], k: 0.92 }, tail: { o: [0, by + 0.8, -6.8], pitch: 14, k: 1.0 }, back: [0, by + 2.8, -2.4], spots: [[1.3, by + 2.4, 0.4], [-1.2, by + 2.2, -3.8]] };
  }

  // Esfinge (v0.28): sentada como as esfinges de pedra: o peito erguido, as patas da frente retas até o chão (com as
  // mãos à frente), as ancas dobradas dos lados, a cauda dando a volta pela frente e um colar largo de ouro no peito
  function baseEsfinge(B, mon, pose, P) {
    const s = B.s, lean = (pose.atk || 0) * 1.4, w = pose.walk || 0;
    const th = legTh(P);
    B.E(0, 6.6, -1.2, 3.3, 4.4, 2.8, M.body, bodyOpt(P, s, 4, { rot: [0, -18, 0] }));               // tronco erguido
    B.E(0, 2.9, -2.6, 3.6, 2.5, 3.4, M.body, { k: 1.8, g: G.body });                                 // assento
    B.E(0, 7.2, 1.0 + lean * 0.3, 2.6, 3.2, 1.6, M.belly, { k: 1.3, g: G.body });                   // peito claro
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.hl : G.hr;
      B.E(sd * 3.0, 3.3, -2.4, 2.1 * th, 3.0 * th, 3.6 * th, M.body, { k: 1.0, g: G.body });           // ancas dobradas
      B.E(sd * 3.3, 0.9, 0.4, 1.4, 0.9, 2.2, M.body, { k: 0.6, g });                                 // pés traseiros
      // patas da frente retas, à frente do peito (o lugar onde as esfinges de pedra apoiam as mãos)
      frontLeg(B, P, sd > 0 ? G.fl : G.fr, [sd * 1.9, 6.0, 2.4], 4.4 + w * sd * 0.7, Math.max(0, w * sd) * 0.8, 1.1, sd);
    }
    // colar largo de ouro (usekh) caindo no peito, com uma pedra do elemento no meio
    B.T(0, 8.4, 0.4 + lean * 0.3, 2.5, 0.65, M.metal, { k: 0.2, g: G.deco, rot: [0, 28, 0] });
    B.E(0, 7.6, 2.6 + lean * 0.3, 0.7, 0.8, 0.5, M.core, { k: 0, g: G.deco });
    const hy = 12.2, hz = 2.4 + lean;
    B.C(0, 8.6, 0.4, 0, hy - 3.0, hz - 1.4, 2.5, 2.3, M.body, { k: 1.4, g: G.body });
    return { head: { c: [0, hy, hz], k: 1.02 }, tail: { o: [0, 1.6, -5.2], wrap: true, k: 1 }, back: [0, 9.2, -2.6], spots: [[1.6, 7.8, -2.2], [-1.4, 6.0, -3.0]] };
  }

  // Gatuno: o felino de pé; golpeia com a mão (garras) e conjura com as duas mãos à frente (Models.kit.handTarget)
  function baseGatuno(B, mon, pose, P) {
    const s = B.s, lean = (pose.atk || 0) * 0.6, sw = pose.walk || 0;
    const hipY = 6.0 + (-Math.abs(pose.walk || 0) * 0.3);
    B.E(0, hipY + 2.4, 0, 2.9, 3.0, 2.5, M.body, bodyOpt(P, s, hipY + 1));
    B.E(0, hipY + 5.6, 0.4 + lean * 0.3, 3.7, 3.4, 2.9, M.body, { k: 1.8, g: G.body });
    B.E(0, hipY + 5.2, 2.4 + lean * 0.3, 2.4, 2.6, 1.2, M.belly, { k: 1.2, g: G.body });
    for (const sd of [1, -1]) bipedLeg(B, P, sd, sd > 0 ? G.hl : G.hr, [sd * 2.1, hipY, -0.4], sw);
    for (const sd of [1, -1]) {
      const swing = -sd * sw * 1.4;
      const sh = shoulderAt(pose, sd, [sd * 3.6, hipY + 6.8, 0.4 + lean * 0.3], 1.8), rest = [sd * 4.4, hipY + 1.6, 2.6 + swing];
      const { el, hand } = ik2(sh, handTarget(pose, sd, sh, rest, 6.4, { strikeY: -0.6, castY: -0.45 }), 3.5, 3.1, [sd * 0.8, -0.3, -0.6]);
      armLimb(B, P, sd > 0 ? G.armL : G.armR, sh, el, hand, 1.05, sd);
    }
    if (casting(pose)) B.E(0, hipY + 4.0, 7.2, 1.1, 1.1, 1.1, M.glow, { k: 0, g: G.deco });
    const hy = hipY + 10.6, hz = 1.8 + lean;
    B.C(0, hipY + 7.2, 0.8, 0, hy - 3.0, hz - 1.2, 2.4, 2.2, M.body, { k: 1.4, g: G.body });
    return { head: { c: [0, hy + 0.4, hz], k: 1.18 }, tail: { o: [0, hipY + 0.6, -2.2], k: 1.05 }, back: [0, hipY + 6.6, -2.4], spots: [[1.6, hipY + 6.0, 2.0], [-1.4, hipY + 2.8, 1.8]] };
  }

  const BASES = [baseGato, baseLeao, baseGuepardo, baseEsfinge, baseGatuno];

  // ---------------- cabeça ----------------
  // 0 pantera (orelhas pequenas escuras, rosetas) · 1 juba de leão · 2 lince (orelhas altas com pincéis, costeletas) ·
  // 3 dentes de sabre (presas longas, sobrancelha pesada) · 4 olhos místicos (terceiro olho, marcas e orbes luminosos)
  function head(B, P, h, el, pal) {
    const s = B.s;
    B.push(h.c, 0, 0, 0, h.k);
    if (P.head === 1) for (let i = 0; i < 12; i++) {                         // juba em raios
      const a = (i / 12) * Math.PI * 2, ux = Math.sin(a), uy = Math.cos(a);
      B.C(ux * 3.6, uy * 3.4 - 0.4, -1.6, ux * 7.4, uy * 7.0 - 0.6, -2.8, 2.6, 0.7, M.mark, { k: 0.7, g: G.ear });
    }
    // pantera: cabeça lisa, só o alto mais escuro (as rosetas miúdas viravam sujeira em pixel)
    B.E(0, 0, 0, 5.0, 4.6, 4.5, M.body, Object.assign({ k: 1.3, g: G.head }, P.head === 0 ? { mat2: M.body2, pat: (x, y, z) => y > 1.9 * s && z < 2.6 * s } : {}));
    B.E(0, -1.6, 3.6, 2.4, 1.6, 1.7, M.belly, { k: 1.1, g: G.head });
    B.E(0, -0.8, 4.8, 0.8, 0.6, 0.6, M.pink, { k: 0, g: G.head });
    for (const sd of [1, -1]) {
      if (P.head === 0) {                                                    // orelhas pequenas e redondas, escuras
        B.E(sd * 3.4, 3.6, -0.8, 1.8, 2.0, 1.0, M.dark, { k: 0.8, g: G.ear });
      } else if (P.head === 2) {                                             // lince
        B.C(sd * 3.0, 3.0, -0.6, sd * 4.2, 9.2, -1.3, 2.1, 0.3, M.body, { k: 0.8, g: G.ear });
        B.C(sd * 3.1, 3.4, -0.1, sd * 4.0, 7.8, -0.7, 1.0, 0.2, M.pink, { k: 0, g: G.ear });
        B.C(sd * 4.2, 9.0, -1.3, sd * 4.6, 12.0, -1.6, 0.7, 0.2, M.dark, { k: 0, g: G.ear });   // pincel
        spike(B, sd * 4.2, -1.4, 1.0, sd * 7.4, -3.6, 0.0, 1.8, M.white, { g: G.head });         // costeleta
      } else {
        B.C(sd * 3.1, 3, -0.6, sd * 3.9, 7.3, -1.2, 1.9, 0.3, M.body, { k: 0.8, g: G.ear });
        B.C(sd * 3.2, 3.4, -0.1, sd * 3.8, 6.7, -0.6, 0.9, 0.2, M.pink, { k: 0, g: G.ear });
      }
    }
    if (P.head === 3) {                                                      // sabre
      for (const sd of [1, -1]) B.C(sd * 1.2, -2.2, 4.0, sd * 1.4, -7.2, 4.4, 0.75, 0.2, M.claw, { k: 0, g: G.head });
      B.E(0, 2.2, 2.6, 4.2, 0.9, 2.0, M.dark, { k: 0.4, g: G.head });
    }
    if (P.head === 4) {                                                      // místico
      for (const sd of [1, -1]) {
        B.E(sd * 7.2, 2.4, -0.6, 1.4, 1.4, 1.4, M.glow, { k: 0, g: G.deco });
        B.C(sd * 1.6, 2.6, 3.4, sd * 3.8, 3.4, 2.6, 0.4, 0.3, M.glow, { k: 0, g: G.head });
      }
      B.eye(0, 2.6, 4.0, 0, 0.25, 1, eyePattern('big', s, 0, 0));
    }
    const ep = eyePattern(P.head === 4 ? 'glow' : P.head === 0 ? 'slit' : P.head === 3 ? 'angry' : 'normal', s, pal[M.glow].ramp[4], P.head === 0 ? packRgba(214, 190, 60, 255) : 0);
    B.headEyes(0, 0, 0, 5.0, 4.6, 4.5, 28, -0.2, ep);
    B.mouth(0, -2.7, 4.2, mouthPattern(P.head === 1 || P.head === 3 ? 'fangs' : 'cat', s), 0.5);
    headSpecial(B, el);
    B.pop();
  }

  // ---------------- parte especial (define o elemento) ----------------
  // Água "Pelagem Aquática": barbatanas d'água no lugar dos tufos das orelhas, vela d'água no dorso e cauda em nadadeira.
  // Eletricidade "Juba Elétrica": juba de espetos em zigue-zague em volta da cabeça, faíscas e raio na cauda.
  // Fogo "Manchas Ígneas": manchas de brasa no corpo, chama grande na ponta da cauda e chaminhas nas orelhas.
  // Terra "Manchas de Pedra": placas de pedra salientes no corpo, pedra na testa e pedras na ponta da cauda.
  function headSpecial(B, el) {
    switch (el) {
      case 'water': for (const sd of [1, -1]) B.E(sd * 5.8, 3.0, -1.8, 0.7, 3.4, 2.6, M.water, { k: 0.4, g: G.deco, rot: [0, sd * 20, sd * -35] }); break;
      case 'electric':
        for (let i = 0; i < 9; i++) {
          const a = lerp(-2.4, 2.4, i / 8), ux = Math.sin(a), uy = Math.cos(a);
          zigSpike(B, ux * 3.8, uy * 3.6 - 0.4, -2.0, ux * 8.2, uy * 7.8 - 0.2, -3.2, 1.25, { dir: i % 2 ? 1 : -1 });
        }
        for (const sd of [1, -1]) spark(B, sd * 5.4, -1.6, 2.2, 1.4);
        break;
      case 'fire': for (const sd of [1, -1]) flame(B, sd * 3.9, 7.0, -1.2, 3.4, 1.1, { lean: sd * 0.6, back: 0.5 }); break;
      default: rockPlate(B, 0, 3.6, 1.0, 3.6, 1.3, 2.8, [18, 0, 0], M.stone); for (const sd of [1, -1]) rockPlate(B, sd * 4.4, 1.2, -0.4, 1.3, 1.5, 1.5, [0, 0, sd * 30], M.rock); moss(B, 0.6, 4.7, 0.6, 1.4); break;
    }
  }
  function bodySpecial(B, el, K) {
    const pts = K.spots.concat([[-K.spots[0][0] * 0.9, K.spots[0][1] - 0.4, K.spots[0][2] - 2.2], [K.back[0] + 0.6, K.back[1] + 0.6, K.back[2] - 1.0]]);
    switch (el) {
      case 'fire': for (const [x, y, z] of pts) ember(B, x, y, z, 1.35); break;
      case 'water': waterSail(B, K.back[0], K.back[1] - 0.6, K.back[2], 5.2, 7.0, { ribs: 4 }); break;
      case 'earth':
        for (const [x, y, z] of pts) rockPlate(B, x * 1.1, y + 0.4, z, 2.3, 1.5, 2.4, [x > 0 ? 20 : -20, 30, x > 0 ? 25 : -20], x > 0 ? M.stone : M.rock);
        moss(B, K.back[0], K.back[1] + 1.2, K.back[2], 1.6);
        break;
      default: break;
    }
  }
  function tailSpecial(B, el, tip) {
    const [x, y, z] = tip;
    switch (el) {
      case 'fire': flameFan(B, x, y - 1.4, z, 1.35, 3, { h: 3.6, back: 0.4 }); break;
      case 'electric': bolt(B, x - 0.9, y - 1.0, z, 6.4, 1, G.tail, 1.0); break;
      case 'water': for (const sd of [1, -1]) B.E(x + sd * 1.6, y + 0.8, z, 0.5, 2.6, 1.6, M.water, { k: 0.4, g: G.tail, rot: [0, 0, sd * -40] }); break;
      default: rockCluster(B, x, y - 1.6, z, 1.3, 3, { spread: 0.8 }); break;
    }
  }

  function feline(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const K = (BASES[P.body] || baseGato)(B, mon, pose, P);
    tail(B, P, mon.element, K.tail, pose);
    head(B, P, K.head, mon.element, pal);
    bodySpecial(B, mon.element, K);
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
