'use strict';
// =============================================================
// CANINOS — 5 bases: Lobo, Buldogue, Galgo, Felpudo, Lobisomem.
// Cabeça = focinho/orelhas; braços = patas dianteiras (braços no
// lobisomem); pernas = patas traseiras e cauda.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, flame, drop, spike, bolt, rockPlate, gaitState, bodyMotion, legChain, drawLeg,
    flameFan, flameRing, bubble, zigSpike, spark, rockCluster, moss, ik2, handTarget, shoulderAt, casting, clawsAlong } = Models.kit;

  // o passo de cada corpo de quatro patas (v0.48, Models.kit.gaitState): o trote, a passada (o quanto a pata anda no
  // apoio), a altura do pé e o quanto o corpo sobe, desce e balança. O Lobisomem anda de pé (sem passo de quatro patas)
  const GAIT = [
    { gait: 'trot', stride: 3.4, lift: 1.6, bob: 0.35, roll: 1.4 },             // Lobo
    { gait: 'trot', stride: 2.4, lift: 1.1, bob: 0.3, roll: 3.2 },              // Buldogue: passo curto, gingando
    { gait: 'trot', stride: 4.0, lift: 1.8, bob: 0.4, roll: 1.0, pitch: 1.6 },  // Galgo: passada longa
    { gait: 'trot', stride: 2.2, lift: 1.0, bob: 0.45, roll: 2.4 },             // Felpudo: pulinhos
    null,                                                                       // Lobisomem
  ];

  // ---------------- patas ----------------
  // braços: 0 patas comuns · 1 garras grandes em pata escura · 2 patas largas ("luvas") ·
  //         3 patas ágeis com "meias" coloridas e tufo · 4 esporões de osso no cotovelo
  const armR = (P) => (P.arms === 2 ? 1.8 : P.arms === 3 ? 1.1 : 1.45);
  function paw(B, P, x, y, z, k, g) {
    switch (P.arms) {
      case 1:
        B.E(x, y, z, 1.6 * k, 1.0 * k, 1.7 * k, M.dark, { k: 0.7, g });
        for (const d of [-0.8, 0, 0.8]) B.C(x + d * k, y, z + 1.1 * k, x + d * 1.3 * k, y - 0.6 * k, z + 3.6 * k, 0.62 * k, 0.12, M.claw, { k: 0, g });
        break;
      case 2: B.E(x, y + 0.25, z + 0.3, 2.9 * k, 1.55 * k, 2.8 * k, M.belly, { k: 0.8, g }); break;
      case 3: B.E(x, y, z, 1.3 * k, 0.9 * k, 1.55 * k, M.mark, { k: 0.6, g }); break;
      default: B.E(x, y, z, 1.6 * k, 0.95 * k, 1.8 * k, M.belly, { k: 0.7, g }); break;
    }
  }
  // dianteira (v0.48): braço, antebraço e metacarpo (Models.kit.legChain: o cotovelo para trás e o punho que fecha no
  // balanço), a pata inclinando com o osso; a luva, a meia com o tufo, os esporões e a munhequeira ficam nos ossos
  function frontLeg(B, P, sd, g, c, k) {
    const r = armR(P) * k;
    drawLeg(B, c, [r * 1.25, r, r * 0.82, r * 0.74], M.body, g, { k: 1.1, mat2: P.arms === 1 ? M.dark : M.body, mat3: P.arms === 1 ? M.dark : P.arms === 3 ? M.mark : M.body });
    if (P.arms === 3) spike(B, c.ank[0], c.ank[1] + 0.3 * k, c.ank[2] - 0.3 * k, c.ank[0] + sd * 0.8 * k, c.ank[1] - 0.6 * k, c.ank[2] - 2.4 * k, 0.95 * k, M.white, { g });   // tufo
    if (P.arms === 4) {
      spike(B, c.hip[0] * 1.05, c.hip[1] + 0.6 * k, c.hip[2] - 0.6, c.hip[0] * 1.35, c.hip[1] + 4.2 * k, c.hip[2] - 3.0 * k, 1.1 * k, M.horn, { g });   // esporão no ombro
      spike(B, c.knee[0] * 1.06, c.knee[1], c.knee[2] - 0.4 * k, c.knee[0] * 1.3, c.knee[1] + 0.8 * k, c.knee[2] - 2.8 * k, 0.8 * k, M.horn, { g });   // esporão no cotovelo
      B.T(lerp(c.ank[0], c.foot[0], 0.3), lerp(c.ank[1], c.foot[1], 0.3), lerp(c.ank[2], c.foot[2], 0.3), r * 0.92, 0.5 * k, M.dark, { k: 0.2, g });   // munhequeira
    }
    B.at(c.foot, 0, c.tilt, 0, 1, () => paw(B, P, 0, 0, 0.45 * k, k, g));
  }
  function armLimb(B, P, sd, g, sh, el, hd, k) {
    const r = armR(P) * k;
    B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], r * 1.15, r, M.body, { k: 1.0, g });
    B.C(el[0], el[1], el[2], hd[0], hd[1], hd[2], r, r * 0.92, P.arms === 3 ? M.mark : M.body, { k: 0.8, g });
    const handMat = P.arms === 1 ? M.dark : P.arms === 3 ? M.mark : M.belly, hs = P.arms === 2 ? 1.65 : 1.2;
    B.E(hd[0], hd[1], hd[2], r * hs, r * (hs + 0.05), r * hs, handMat, { k: 0.6, g });
    if (P.arms === 1) clawsAlong(B, el, hd, 3, 2.4 * k, 0.5 * k, M.claw, g, 1.3 * k, 0.35);
    if (P.arms === 3) spike(B, el[0], el[1] - 0.5, el[2] - 0.4, el[0] + sd * 1.8 * k, el[1] - 1.4 * k, el[2] - 2.0 * k, 0.8 * k, M.belly, { g });
    if (P.arms === 4) {
      spike(B, el[0], el[1], el[2] - 0.6 * k, el[0] + sd * 1.0 * k, el[1] + 1.4 * k, el[2] - 3.6 * k, 0.9 * k, M.horn, { g });
      B.T(lerp(el[0], hd[0], 0.7), lerp(el[1], hd[1], 0.7), lerp(el[2], hd[2], 0.7), r * 1.05, 0.45 * k, M.dark, { k: 0.2, g });
    }
  }
  // pernas: 0 corrida (finas, cauda em foice) · 1 cauda felpuda enrolada · 2 traseiras fortes (botas escuras) ·
  //         3 cauda de raposa longa · 4 cauda curta (pompom)
  const hindTh = (P) => (P.legs === 2 ? 1.45 : P.legs === 0 ? 0.86 : 1);
  // traseira (v0.48): a anca no corpo, coxa, canela e metatarso (o joelho para a frente e o jarrete para trás), as botas
  // escuras das traseiras fortes no jarrete e na pata
  function hindLeg(B, P, sd, g, hip, c, k) {
    const th = hindTh(P) * k, big = P.legs === 2;
    B.E(hip[0], hip[1], hip[2], 2.1 * th, 2.8 * th, 2.6 * th, M.body, { k: 1.5, g: G.body });              // anca
    drawLeg(B, c, [1.45 * th, 1.05 * k * (big ? 1.25 : 1), 0.82 * k * (big ? 1.2 : 1), 0.76 * k], M.body, g, { k: 1.0, mat3: big ? M.dark : M.body });
    B.at(c.foot, 0, c.tilt, 0, 1, () => B.E(0, 0, 0.5 * k, (big ? 1.85 : 1.45) * k, (big ? 1.1 : 0.9) * k, (big ? 2.1 : 1.75) * k, big ? M.dark : M.belly, { k: 0.6, g }));
  }
  function bipedLeg(B, P, sd, g, hip, sw) {
    const th = hindTh(P), [x, y, z] = hip;
    const ph = sd * sw, lift = Math.max(0, ph) * 1.1;
    const knee = [x * 1.08, y - 3.0, z + 2.0 + ph], ank = [x * 1.12, 3.0 + lift, z - 1.0 + ph * 1.4], ft = [x * 1.12, 0.9 + lift, z + 1.6 + ph * 1.8];
    B.E(x, y, z, 2.3 * th, 3.0 * th, 2.6 * th, M.body, { k: 1.4, g: G.body });
    B.C(x, y - 1.2, z, knee[0], knee[1], knee[2], 1.7 * th, 1.4, M.body, { k: 1.0, g });
    B.C(knee[0], knee[1], knee[2], ank[0], ank[1], ank[2], 1.4, 1.1, M.body, { k: 0.8, g });
    B.C(ank[0], ank[1], ank[2], ft[0], ft[1], ft[2] - 0.6, 1.1, 1.0, M.body, { k: 0.6, g });
    const big = P.legs === 2;
    B.E(ft[0], ft[1], ft[2], big ? 1.9 : 1.5, big ? 1.1 : 0.9, big ? 2.2 : 1.9, big ? M.dark : M.belly, { k: 0.6, g });
  }
  // cauda: sway = o balanço (no passo de quatro patas, a cauda atrasada de Models.kit.gaitState; de pé, o passo)
  function tail(B, P, el, T, sway) {
    B.push(T.o, 0, T.pitch || 0, 0, T.k || 1);
    let tip;
    switch (P.legs) {
      case 1:   // felpuda: grande, enrolada por cima das costas
        B.E(sway * 0.4, 3.0, -1.4, 2.3, 3.0, 2.3, M.body, { k: 1.2, g: G.tail });
        B.E(sway * 0.8, 6.4, -1.2, 2.8, 2.6, 2.6, M.body, { k: 1.4, g: G.tail });
        B.E(sway, 7.9, 1.4, 2.4, 2.1, 2.4, M.body, { k: 1.4, g: G.tail });
        B.E(sway, 7.2, 3.4, 1.7, 1.6, 1.6, M.mark, { k: 1.0, g: G.tail });
        tip = [sway, 8.4, 3.2];
        break;
      case 2:   // traseiras fortes: cauda média e reta
        B.limb([[0, 1.4, 0], [sway, 3.0, -2.6], [sway * 1.4, 4.2, -5.0]], 1.5, 1.0, M.body, { k: 0.9, g: G.tail });
        B.E(sway * 1.4, 4.3, -5.2, 1.2, 1.2, 1.3, M.mark, { k: 0.8, g: G.tail });
        tip = [sway * 1.4, 4.8, -5.6];
        break;
      case 3:   // raposa: longa, cheia, para trás, ponta branca grande
        B.E(sway * 0.8, 2.4, -4.4, 2.5, 2.6, 4.4, M.body, { k: 1.4, g: G.tail, rot: [0, 18, 0] });
        B.E(sway * 1.5, 1.2, -8.6, 2.0, 2.1, 2.4, M.white, { k: 1.2, g: G.tail });
        tip = [sway * 1.5, 1.8, -10.2];
        break;
      case 4:   // curta: toco com pompom
        B.E(sway * 0.3, 1.8, -0.6, 1.9, 1.9, 1.8, M.mark, { k: 1, g: G.tail });
        tip = [sway * 0.3, 3.0, -1.2];
        break;
      default:  // corrida: fina, em foice para cima
        B.limb([[0, 1.4, 0], [sway, 4.6, -1.8], [sway * 1.4, 7.6, -1.4], [sway * 1.2, 9.0, 0.6]], 1.2, 0.7, M.body, { k: 0.9, g: G.tail });
        B.E(sway * 1.2, 9.0, 0.7, 1.0, 1.2, 1.1, M.mark, { k: 0.8, g: G.tail });
        tip = [sway * 1.2, 9.6, 0.8];
        break;
    }
    tailSpecial(B, el, tip);
    B.pop();
  }

  // ---------------- bases ----------------
  // as quatro patas (v0.48): o ombro e o quadril andam com o corpo (mo.at) e a pata fica no chão no apoio (st.legs); os
  // ossos saem da altura de cada um até a pata: a dianteira quase reta, a traseira em "Z" (Models.kit.legChain)
  function quadrupede(B, P, st, mo, d) {
    const k = d.k, pawY = 0.9 * k;
    [[d.fx, d.fz, G.fl, 1, true], [-d.fx, d.fz, G.fr, -1, true], [d.hx, d.hz, G.hl, 1, false], [-d.hx, d.hz, G.hr, -1, false]].forEach(([x, z, g, sd, front], i) => {
      const L = st.legs[i], fx = x * (d.splay || (front ? 1.03 : 1));
      const foot = [fx, pawY + L.dy, z + (front ? 0.5 : 0.7) * k + L.dz];
      if (front) {
        const sh = mo.at([x, d.by - 0.6, z]), h = sh[1] - pawY;
        frontLeg(B, P, sd, g, legChain(sh, foot, [h * 0.44, h * 0.4, h * 0.24], true, L), k);
      } else {
        const hip = mo.at([x, d.by - 0.4, z]), top = [hip[0], hip[1] - k, hip[2]], h = top[1] - pawY;
        hindLeg(B, P, sd, g, hip, legChain(top, foot, [h * 0.46, h * 0.46, h * 0.38], false, L), k);
      }
    });
  }
  // a cabeça e o resto que vem depois do tronco (parts) entram com o corpo andando; a cabeça fica mais parada que ele
  // (sobe e desce menos, não inclina junto) e acena no passo
  const headOf = (st, c, k) => ({ c: [c[0], c[1] + st.head, c[2]], k, pitch: st.nod * 6 - st.pitch * 0.8 });

  // Lobo (v0.28): de pé nas quatro patas, com pernas de verdade, peito fundo e lombo comprido, o pescoço com uma juba
  // de pelo (a gola clara na frente) e a cabeça à frente do peito, não por cima do corpo
  function baseLobo(B, mon, pose, P, st, parts) {
    const lean = (pose.atk || 0) * 1.6, by = 8.3;   // v0.48: mais alto, as pernas à mostra
    const mo = bodyMotion(st, [0, by, -1]);
    mo.body(B, () => {
      B.E(0, by + 0.3, 1.6 + lean * 0.3, 3.7, 4.0, 3.5, M.body, { g: G.body });                       // peito fundo
      B.E(0, by + 0.7, -1.9, 3.0, 3.2, 3.4, M.body, { k: 2.0, g: G.body });                            // lombo
      B.E(0, by + 0.5, -4.4, 3.2, 3.3, 2.7, M.body, { k: 2.0, g: G.body });                            // quadril
      B.E(0, by - 1.6, 1.0, 2.5, 2.0, 3.0, M.belly, { k: 1.2, g: G.body });                            // barriga
      const hy = by + 5.6, hz = 6.2 + lean;
      B.C(0, by + 1.8, 2.8, 0, hy - 2.6, hz - 2.0, 2.8, 2.5, M.body, { k: 1.4, g: G.body });            // pescoço
      // juba: tufos de pelo em volta do pescoço, a gola clara no peito
      for (let i = 0; i < 9; i++) {
        const a = (i / 8 - 0.5) * 3.6, x = Math.sin(a) * 3.0, y = by + 3.4 + Math.cos(a) * 1.6;
        spike(B, x, y, 3.2 + lean * 0.4, x * 1.45, y - 0.6, 1.2 + lean * 0.3, 1.25, Math.abs(a) < 0.9 ? M.belly : M.body, { k: 0.7, g: G.body });
      }
      B.E(0, by + 1.4, 4.2 + lean * 0.4, 2.3, 2.6, 1.4, M.belly, { k: 1.2, g: G.body });
      parts({ head: headOf(st, [0, hy, hz], 0.92), tail: { o: [0, by + 0.9, -6.6], pitch: 12, k: 1.05 }, back: { o: [0, by + 3.4, -1.6], k: 0.9 }, chest: [0, by + 0.6, 5.0 + lean * 0.4] });
    });
    quadrupede(B, P, st, mo, { by, fx: 2.3, fz: 2.4, hx: 2.5, hz: -4.5, k: 1.02 });
  }

  // Buldogue (v0.28): baixo, largo e musculoso: peito enorme e ombros salientes na frente, cintura fina, patas curtas e
  // abertas (tortas para fora) e a cabeça larga, baixa, quase saindo do peito
  function baseBuldogue(B, mon, pose, P, st, parts) {
    const lean = (pose.atk || 0) * 1.4, by = 7.0;
    const mo = bodyMotion(st, [0, by, -0.5]);
    mo.body(B, () => {
      B.E(0, by + 0.7, 1.4 + lean * 0.3, 4.6, 3.9, 3.6, M.body, { g: G.body });                       // peito largo
      for (const sd of [1, -1]) B.E(sd * 3.4, by + 1.6, 1.8 + lean * 0.3, 2.2, 2.5, 2.4, M.body, { k: 1.6, g: G.body });   // ombros
      B.E(0, by + 0.4, -2.4, 3.2, 3.1, 3.0, M.body, { k: 2.2, g: G.body });                            // cintura e quadril
      B.E(0, by - 0.9, 1.7, 3.3, 2.0, 2.8, M.belly, { k: 1.2, g: G.body });                            // peito claro
      const hy = by + 3.7, hz = 5.9 + lean;
      B.C(0, by + 1.6, 2.4, 0, hy - 1.6, hz - 2.2, 3.4, 3.1, M.body, { k: 1.4, g: G.body });            // pescoço curto e grosso
      parts({ head: headOf(st, [0, hy, hz], 0.94), tail: { o: [0, by + 0.8, -5.0], k: 0.85 }, back: { o: [0, by + 3.6, -1.0], k: 1.0 }, chest: [0, by + 0.6, 5.0 + lean * 0.4] });
    });
    quadrupede(B, P, st, mo, { by, fx: 3.7, fz: 2.6, hx: 2.9, hz: -3.6, k: 1.25, splay: 1.16 });
  }

  function baseGalgo(B, mon, pose, P, st, parts) {
    const lean = (pose.atk || 0) * 2, by = 9.0;
    const mo = bodyMotion(st, [0, by, -1]);
    mo.body(B, () => {
      B.E(0, by, 1.4 + lean * 0.3, 3.6, 4.2, 3.6, M.body, { g: G.body });                 // peito fundo
      B.E(0, by + 0.8, -2.0, 2.6, 2.8, 3.2, M.body, { k: 2.0, g: G.body });              // cintura fina
      B.E(0, by + 0.5, -4.4, 3.0, 3.2, 2.4, M.body, { k: 2.0, g: G.body });              // quadril
      B.E(0, by - 1.6, 1.6, 2.4, 2.2, 2.6, M.belly, { k: 1.2, g: G.body });
      const hy = by + 7.2, hz = 5.4 + lean;
      B.C(0, by + 2.2, 3.0, 0, hy - 3.0, hz - 1.6, 2.4, 2.1, M.body, { k: 1.4, g: G.body });   // pescoço longo
      parts({ head: headOf(st, [0, hy, hz], 1.12), tail: { o: [0, by + 0.6, -6.4], pitch: 25, k: 0.95 }, back: { o: [0, by + 3.0, -2.0], k: 0.85 }, chest: [0, by + 0.4, 4.8 + lean * 0.3] });
    });
    quadrupede(B, P, st, mo, { by, fx: 2.3, fz: 2.6, hx: 2.5, hz: -4.6, k: 1.0 });
  }

  function baseFelpudo(B, mon, pose, P, st, parts) {
    const lean = (pose.atk || 0) * 1.4, by = 6.6;
    const mo = bodyMotion(st, [0, by, -0.6]);
    mo.body(B, () => {
      B.E(0, by, -0.6, 6.2, 6.0, 6.2, M.body, { g: G.body });                            // bola de pelo
      for (let i = 0; i < 16; i++) {                                                       // tufos
        const a = i / 16 * Math.PI * 2, e = (i % 4 - 1.5) * 0.35;
        const nx = Math.cos(a) * Math.cos(e), ny = Math.sin(e) + 0.1, nz = Math.sin(a) * Math.cos(e);
        B.C(nx * 5.4, by + ny * 5.2, -0.6 + nz * 5.4, nx * 7.0, by + ny * 6.6 + 0.4, -0.6 + nz * 7.0, 1.5, 0.3, M.body, { k: 1.0, g: G.body });
      }
      B.E(0, by + 0.8, 4.6, 4.4, 3.6, 2.0, M.belly, { k: 1.6, g: G.body });                // peito fofo
      parts({ head: headOf(st, [0, by + 4.2, 4.2 + lean], 1.25), tail: { o: [0, by + 2.8, -6.0], k: 1.0 }, back: { o: [0, by + 5.6, -1.4], k: 0.9 }, chest: [0, by + 0.4, 6.2] });
    });
    quadrupede(B, P, st, mo, { by: by - 3.2, fx: 2.8, fz: 2.4, hx: 3.0, hz: -2.8, k: 0.92 });
  }

  // Lobisomem: o canino de pé; golpeia com a mão (garras) e conjura com as duas mãos à frente (Models.kit.handTarget)
  function baseLobisomem(B, mon, pose, P, st, parts) {
    const lean = (pose.atk || 0) * 0.6, sw = pose.walk || 0, bob = pose.walk ? 0.3 : 0;
    const hipY = 6.2 + bob;
    B.E(0, hipY + 2.4, 0, 3.8, 3.4, 3.0, M.body, { g: G.body });                         // abdômen
    B.E(0, hipY + 6.0, 0.8 + lean * 0.3, 5.0, 4.6, 3.8, M.body, { k: 2.0, g: G.body, rot: [0, 14, 0] });   // peitoral largo
    B.E(0, hipY + 5.6, 3.4 + lean * 0.3, 3.3, 3.4, 1.6, M.belly, { k: 1.4, g: G.body });  // pelo do peito
    for (let i = -2; i <= 2; i++) spike(B, i * 1.4, hipY + 8.6, -1.6, i * 1.8, hipY + 10.0, -3.6, 1.3, M.mark, { k: 0.8, g: G.body });   // juba nas costas
    for (const sd of [1, -1]) bipedLeg(B, P, sd, sd > 0 ? G.hl : G.hr, [sd * 2.6, hipY, -0.4], sw);
    for (const sd of [1, -1]) {
      const sidesw = -sd * sw * 1.4;
      const sh = shoulderAt(pose, sd, [sd * 4.8, hipY + 7.6, 0.8 + lean * 0.3], 2.0), rest = [sd * 5.8, hipY + 1.8, 3.0 + sidesw];
      const { el, hand } = ik2(sh, handTarget(pose, sd, sh, rest, 7.0, { strikeY: -0.58, castY: -0.45 }), 3.8, 3.4, [sd * 0.8, -0.3, -0.6]);
      armLimb(B, P, sd, sd > 0 ? G.armL : G.armR, sh, el, hand, 1.1);
    }
    if (casting(pose)) B.E(0, hipY + 4.6, 8.4, 1.2, 1.2, 1.2, M.glow, { k: 0, g: G.deco });
    const hy = hipY + 11.4, hz = 3.0 + lean;
    B.C(0, hipY + 8.2, 1.4, 0, hy - 3.2, hz - 1.4, 3.0, 2.8, M.body, { k: 1.6, g: G.body });
    parts({ head: { c: [0, hy + 0.4, hz], k: 1.15 }, tail: { o: [0, hipY + 0.8, -2.6], pitch: 10, k: 1.05 }, back: { o: [0, hipY + 7.0, -2.8], pitch: -35, k: 1 }, chest: [0, hipY + 5.6, 4.6 + lean * 0.3], sway: sw * 0.8 });
  }

  const BASES = [baseLobo, baseBuldogue, baseGalgo, baseFelpudo, baseLobisomem];

  // ---------------- cabeça ----------------
  // 0 lobo (orelhas altas + tufos) · 1 raposa (orelhonas, bochechas brancas) · 2 buldogue (orelhas caídas, coleira de cravos) ·
  // 3 hiena (orelhas redondas, moicano, pintas) · 4 farejador (orelhas compridas caídas, focinho longo)
  const hyenaPat = (s) => (x, y, z) => Math.sin(x * 2.3 / s + 1.1) * Math.sin(z * 2.1 / s) * Math.sin(y * 2.2 / s + 0.4) > 0.3;
  function head(B, P, h, el, pal) {
    const s = B.s;
    B.push(h.c, 0, h.pitch || 0, 0, h.k);
    const hw = P.head === 2 ? 5.9 : P.head === 1 ? 4.9 : 5.3;
    B.E(0, 0, 0, hw, 5.0, 4.7, M.body, Object.assign({ k: 1.4, g: G.head }, P.head === 3 ? { mat2: M.dark, pat: hyenaPat(s) } : {}));
    const snL = [2.0, 1.7, 1.2, 1.8, 3.4][P.head] || 2, snW = [2.5, 2.0, 3.5, 2.6, 2.2][P.head] || 2.5;
    B.E(0, -1.7, 3.4 + snL * 0.25, snW, 1.9, snL, P.head === 1 ? M.white : M.belly, { k: 1.2, g: G.head });
    B.E(0, -1.0, 3.7 + snL * 0.95, P.head === 4 ? 1.6 : 1.1, P.head === 4 ? 1.1 : 0.9, 0.8, M.dark, { k: 0, g: G.head });   // nariz
    for (const sd of [1, -1]) {
      switch (P.head) {
        case 0:
          B.C(sd * 2.9, 3.2, -0.9, sd * 3.9, 9.0, -1.5, 2.0, 0.3, M.body, { k: 0.8, g: G.ear });
          B.C(sd * 3.0, 3.6, -0.3, sd * 3.8, 7.8, -0.9, 0.9, 0.2, M.pink, { k: 0, g: G.ear });
          spike(B, sd * 4.2, -1.2, 1.0, sd * 6.8, -3.0, -0.2, 1.5, M.belly, { g: G.head });
          break;
        case 1:
          B.C(sd * 2.6, 3.0, -0.6, sd * 6.4, 9.8, -1.4, 3.0, 0.35, M.body, { k: 0.8, g: G.ear });
          B.C(sd * 2.9, 3.6, 0.1, sd * 6.0, 8.6, -0.8, 1.5, 0.2, M.belly, { k: 0, g: G.ear });
          B.E(sd * 3.4, -2.0, 2.2, 1.8, 1.6, 1.6, M.white, { k: 0.8, g: G.head });
          break;
        case 2:
          B.E(sd * 5.5, 1.2, -0.6, 1.5, 2.7, 2.1, M.mark, { k: 0.7, g: G.ear, rot: [0, 0, sd * 35] });
          B.E(sd * 2.0, -2.9, 3.6, 1.7, 1.5, 1.5, M.belly, { k: 0.8, g: G.head });
          break;
        case 3:
          B.E(sd * 3.6, 4.4, -1.0, 2.1, 2.1, 1.0, M.body, { k: 0.8, g: G.ear });
          B.E(sd * 3.7, 4.5, -0.3, 1.1, 1.1, 0.5, M.dark, { k: 0, g: G.ear });
          break;
        default:
          B.E(sd * 5.3, -2.6, 0.2, 1.6, 5.2, 1.8, M.mark, { k: 0.8, g: G.ear, rot: [0, 0, sd * 10] });
          break;
      }
    }
    if (P.head === 2) {   // coleira com cravos
      B.T(0, -4.7, -1.0, 4.1, 0.95, M.dark, { k: 0.3, g: G.deco });
      for (let i = -2; i <= 2; i++) { const a = i * 0.6; spike(B, Math.sin(a) * 4.5, -4.7, -1.0 + Math.cos(a) * 4.5, Math.sin(a) * 5.9, -4.7, -1.0 + Math.cos(a) * 5.9, 0.6, M.metal, { g: G.deco }); }
    }
    if (P.head === 3) for (let i = 0; i < 5; i++) spike(B, 0, 3.8 - i * 1.0, -1.0 - i * 1.3, 0, 8.0 - i * 1.3, -2.6 - i * 1.6, 1.6, M.mark, { k: 0.8, g: G.head });   // moicano
    const ep = eyePattern(P.head === 3 || P.head === 2 ? 'angry' : 'normal', s, pal[M.glow].ramp[4], pal[M.core].ramp[4]);
    B.headEyes(0, 0, 0, hw, 5.0, 4.7, 30, -0.2, ep);
    B.mouth(0, -3.0, 3.4 + snL * 0.75, mouthPattern(P.head === 2 ? 'teeth' : P.head === 0 || P.head === 3 ? 'fangs' : 'open', s), 0.5);
    headSpecial(B, el);
    B.pop();
  }

  // ---------------- parte especial (define o elemento) ----------------
  // Água "Pelagem Orvalhada": gola de nadadeiras d'água, orvalho (bolhas) nas costas, gota na cauda.
  // Eletricidade "Pelos Estáticos": tufos em zigue-zague na cabeça e no dorso, faíscas nas bochechas, raio na cauda.
  // Fogo "Juba Flamejante": juba de chamas em volta da cabeça e chama na ponta da cauda.
  // Terra "Couraça de Barro": elmo de pedra com musgo, placas de rocha no dorso e nos ombros, pedras na cauda.
  function headSpecial(B, el) {
    switch (el) {
      case 'fire': flameRing(B, 0, 0.4, -2.6, 5.0, 9, 1.35, { a0: -2.45, a1: 2.45, len: 3.3 }); break;
      case 'electric':
        for (const i of [-1, 0, 1]) zigSpike(B, i * 1.9, 3.6, -1.4, i * 3.6, 10.4 - Math.abs(i) * 1.8, -3.0, 1.25, { dir: i || 1 });
        for (const sd of [1, -1]) spark(B, sd * 5.0, -1.6, 2.4, 1.4);
        break;
      case 'water':
        for (let i = 0; i < 9; i++) {
          const a = lerp(-2.5, 2.5, i / 8), ux = Math.sin(a), uy = -Math.cos(a);
          B.C(ux * 3.8, -1.8 + uy * 2.8, -2.0, ux * 7.6, -1.6 + uy * 5.6, -2.8, 1.8, 0.55, M.water, { k: 0.4, g: G.deco });
        }
        for (const [x, y, z, r] of [[-2.2, 5.0, -0.2, 1.1], [0.2, 6.0, -0.8, 1.35], [2.4, 5.0, -0.2, 1.0]]) B.E(x, y, z, r, r, r, M.water, { k: 0, g: G.deco });   // orvalho
        break;
      default:
        rockPlate(B, 0, 4.0, 0.4, 3.8, 1.5, 3.2, [12, 0, 0], M.rock);
        for (const sd of [1, -1]) rockPlate(B, sd * 3.6, 3.2, -0.6, 1.5, 1.4, 1.7, [20, 0, sd * 25], M.stone);
        moss(B, 0.4, 5.5, 0.0, 1.8);
        break;
    }
  }
  function backSpecial(B, el, K) {
    B.push(K.back.o, 0, K.back.pitch || 0, 0, K.back.k);
    switch (el) {
      case 'water': for (let i = 0; i < 4; i++) bubble(B, (i % 2 ? 1 : -1) * 1.2, 1.2 + (i % 2) * 1.0, 2.2 - i * 1.8, 1.6 - i * 0.15); break;
      case 'electric': for (let i = 0; i < 3; i++) zigSpike(B, 0, 0, 2.2 - i * 2.4, 0, 5.2 - i * 0.5, 1.0 - i * 2.6, 1.05, { dir: i % 2 ? -1 : 1 }); break;
      case 'earth':
        rockPlate(B, 0, 0.7, 0.8, 3.8, 1.5, 3.1, [8, 0, 0], M.rock);
        rockPlate(B, 0, 0.9, -2.8, 3.2, 1.4, 2.5, [-10, 0, 0], M.stone);
        for (const sd of [1, -1]) rockPlate(B, sd * 3.5, -0.9, 2.6, 1.7, 1.9, 2.3, [0, 0, sd * 30], M.rock);
        moss(B, 0.8, 2.1, 0.6, 1.4);
        break;
      default: break;
    }
    B.pop();
  }
  function tailSpecial(B, el, tip) {
    const [x, y, z] = tip;
    switch (el) {
      case 'fire': flameFan(B, x, y - 0.8, z, 1.2, 3, { h: 3.4, back: 0.5 }); break;
      case 'electric': bolt(B, x - 0.9, y - 0.6, z, 6.2, 1, G.tail, 1.0); break;
      case 'water': drop(B, x, y + 0.2, z, 1.6, G.tail); break;
      default: rockCluster(B, x, y - 1.2, z, 1.4, 3, { spread: 0.8 }); break;
    }
  }

  function canine(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const st = gaitState(pose, GAIT[P.body] || {});
    // a cauda, a cabeça e o enfeite das costas entram com o corpo (no quadrúpede, dentro do corpo andando)
    (BASES[P.body] || baseLobo)(B, mon, pose, P, st, (K) => {
      tail(B, P, mon.element, K.tail, K.sway != null ? K.sway : st.tail * 0.9);
      head(B, P, K.head, mon.element, pal);
      backSpecial(B, mon.element, K);
    });
    return B;
  }

  const SCALE = [1, 1, 0.95, 1, 0.88];
  Models.register('canine', {
    build: canine,
    gait: (mon) => GAIT[mon.parts.body] || null,
    scale: (mon) => SCALE[mon.parts.body] || 1,
    yaw: (mon) => (mon.parts.body === 4 ? { front: 22, side: 90, back: 158 } : null),
    hovers: () => false,
  });
})();
