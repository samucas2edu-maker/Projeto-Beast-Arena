'use strict';
// =============================================================
// CRIATURAS MÍTICAS — 5 bases: Dragão, Grifo, Unicórnio, Quimera,
// Fênix (bípede). Cabeça = dragão/águia/unicórnio/três cabeças/leão (v0.28: focinho de dragão com a mandíbula, bico
// curvo de águia, focinho de cavalo com orelhas, focinho de leão; cabeças um pouco menores);
// braços = asas ou patas dianteiras; pernas = patas traseiras e cauda.
// =============================================================
(() => {
  const { M, G, eyePattern, builder, flame, spike, bolt, rockPlate, gaitState, bodyMotion, legChain, drawLeg,
    flameFan, ember, bubble, zigSpike, spark, rockCluster, moss, featherWing, membraneWing, headSteady, tailLag, wingGlide } = Models.kit;

  // o passo de cada corpo de quatro patas (v0.48, Models.kit.gaitState), só de quem anda (os de asas voam): o Dragão e a
  // Quimera em quatro tempos, pesados; o Grifo e o Unicórnio no trote (o Unicórnio erguendo bem os joelhos). A Fênix
  // anda de pé
  const GAIT = [
    { gait: 'walk', stride: 3.8, lift: 1.8, bob: 0.35, pitch: 1.0, roll: 2.0, nod: 0.6 },              // Dragão
    { gait: 'trot', stride: 3.6, lift: 1.8, bob: 0.35, pitch: 1.0, roll: 1.2 },                        // Grifo
    { gait: 'trot', stride: 4.2, lift: 2.6, bob: 0.4, pitch: 1.0, roll: 0.8, nod: 0.5 },               // Unicórnio
    { gait: 'walk', stride: 3.8, lift: 1.8, bob: 0.4, pitch: 1.0, roll: 2.4, nod: 0.7 },              // Quimera
    null,                                                                                             // Fênix
  ];
  const pt = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  // ---------------- membros ----------------
  // dianteira (v0.48): braço, antebraço e metacarpo (Models.kit.legChain), a pata (ou o casco) inclinando com o osso;
  // o tufo branco dos cascos fica na quartela
  function frontLeg(B, P, g, c, k) {
    const legR = (P.arms === 2 ? 1.9 : 1.55) * k;
    drawLeg(B, c, [legR * 1.15, legR, legR * 0.8, legR * 0.74], M.body, g, { k: 1.1 });
    if (P.arms === 3) {                                                   // cascos com tufo branco
      const m = pt(c.ank, c.foot, 0.45);
      B.E(m[0], m[1] + 0.2 * k, m[2], 1.7 * k, 1.0 * k, 1.7 * k, M.white, { k: 0.8, g });
      B.at(c.foot, 0, c.tilt, 0, 1, () => B.E(0, -0.1 * k, 0.3 * k, 1.6 * k, 1.05 * k, 1.6 * k, M.dark, { k: 0.4, g }));
    } else {
      const L = P.arms === 2 ? 4.2 : 2.8, r = P.arms === 2 ? 0.6 : 0.38;
      B.at(c.foot, 0, c.tilt, 0, 1, () => {
        B.E(0, 0, 0.5 * k, 1.6 * k, 0.95 * k, 1.8 * k, P.arms === 2 ? M.metal : M.body, { k: 0.6, g });
        for (const d of [-0.6, 0, 0.6]) B.C(d * k, -0.2 * k, 1.7 * k, d * 1.2 * k, 0.2 - 0.9 * k, (L - 0.5) * k, r * k, 0.12, M.claw, { k: 0, g });
      });
    }
  }
  // traseira (v0.48): a anca no corpo, coxa, canela e metatarso (o joelho para a frente e o jarrete para trás)
  function hindLeg(B, P, g, hip, c, k) {
    B.E(hip[0], hip[1], hip[2], 2.3 * k, 3.0 * k, 2.8 * k, M.body, { k: 1.5, g: G.body });
    drawLeg(B, c, [1.5 * k, 1.2 * k, 0.9 * k, 0.82 * k], M.body, g, { k: 1.0 });
    B.at(c.foot, 0, c.tilt, 0, 1, () => {
      if (P.legs === 4) B.E(0, -0.1 * k, 0.4 * k, 1.5 * k, 1.0 * k, 1.5 * k, M.dark, { k: 0.4, g });
      else B.E(0, 0, 0.5 * k, 1.55 * k, 0.95 * k, 1.8 * k, M.body, { k: 0.6, g });
    });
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
  // asas: 0 de dragão (membrana entre os dedos) · 1 emplumadas (brancas, a parte de baixo e as pontas na cor de marcação) ·
  // 4 rúnicas (de luz). Giram no ombro, no ritmo da batida (pose.wing, ver Models.kit.wingArm): a de dragão desce com os
  // dedos abertos e a membrana esticada até o flanco e sobe com o punho na frente e os dedos fechados; as de penas
  // dobram em Z na subida.
  const DRAGON_WING = { L: [3.0, 3.6], fingers: [7.2, 6.4, 5.2, 3.8], spread: 104, r: 0.85, mr: 0.85 };
  const FEATHER_WING = { L: [2.4, 3.0, 2.0], p1: 3.6, p2: 6.2, n1: 6, n2: 5, w: 1.45, r: 1.15, fan: 80, nTip: 3 };
  const RUNE_WING = { L: [2.4, 3.0, 2.0], p1: 4.4, p2: 5.4, n1: 4, n2: 3, w: 1.6, r: 0.8, fan: 66, th: 0.8 };
  const WING_K = 1.35;                                                   // asas grandes: do tamanho do corpo
  function wings(B, P, W, pose) {
    if (!(P.arms === 0 || P.arms === 1 || P.arms === 4)) return;
    const a = pose.wing || wingGlide;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.wingL : G.wingR;
      B.push(W.at(sd), 0, 0, 0, (W.k || 1) * WING_K);
      if (P.arms === 0) {
        membraneWing(B, sd, [0, 0, 0], a, Object.assign({}, DRAGON_WING, { g, mat: M.body, skin: M.mark, thumb: M.claw, flank: [sd * 0.4, -2.8, -4.6] }));
      } else if (P.arms === 1) {
        featherWing(B, sd, [0, 0, 0], a, Object.assign({}, FEATHER_WING, { g, mat: M.white, feather: M.white, tipMat: M.mark, under: M.mark }));
      } else {
        featherWing(B, sd, [0, 0, 0], a, Object.assign({}, RUNE_WING, { g, mat: M.glow, feather: M.glow }));
      }
      B.pop();
    }
  }
  // sway = o balanço (no passo de quatro patas, a cauda atrasada de Models.kit.gaitState; de pé, o passo)
  function tail(B, P, T, pose, el, sway) {
    B.push(T.o, 0, (T.pitch || 0) + tailLag(pose, 9), 0, T.k || 1);
    const tips = [[sway * 2.2, 3.4 - T.y, -9.0], [sway * 1.6, 8.6, -4.2], [sway * 3, 3.2 - T.y, -9.8], [sway, 4.4, -9.4], [sway * 1.4, -5.0, -3.4]];
    switch (P.legs) {
      case 1: B.limb([[0, 1, 0], [sway, 3, -3], [sway * 1.5, 6, -4]], 1.0, 0.7, M.body, { k: 0.8, g: G.tail }); B.E(sway * 1.6, 6.8, -4.2, 2.0, 2.3, 2.0, M.mark, { k: 0.8, g: G.tail }); break;
      case 2: B.limb([[0, 0, 0], [sway, -2, -3.6], [sway * 2, 2 - T.y, -6.4], [sway * 3, 2.4 - T.y, -9.6]], 2, 0.8, M.body, { k: 0.9, g: G.tail }); break;
      case 3: for (let i = -1; i <= 1; i++) { B.E(i * 2.0 + sway, 3.4 - Math.abs(i), -4.4, 1.2, 1.5, 5.6, i === 0 ? M.white : M.mark, { k: 0.6, g: G.tail, rot: [i * 18, -35, 0] }); B.E(i * 3.0 + sway * 1.6, 6.6 - Math.abs(i) * 1.6, -8.4, 1.1, 1.1, 1.1, M.body2, { k: 0.4, g: G.tail }); } break;
      case 4: B.limb([[0, 1.2, 0], [sway * 0.6, -1, -2.6], [sway, -3.4, -3.6], [sway * 1.4, -5.2, -3.2]], 2.2, 1.2, M.body2, { k: 0.8, g: G.tail }); break;
      default:
        B.limb([[0, 0, 0], [sway, -1.2, -3.8], [sway * 2, 2.4 - T.y, -7]], 2.0, 0.8, M.body, { k: 0.9, g: G.tail });
        B.E(sway * 2.2, 2.9 - T.y, -8.6, 0.5, 1.9, 2.0, M.mark, { k: 0.4, g: G.tail, rot: [0, 0, 45] });   // ponta em pá
        break;
    }
    tailSpecial(B, el, tips[P.legs] || tips[0]);
    B.pop();
  }
  // as quatro patas (v0.48): o ombro e o quadril andam com o corpo (mo.at) e a pata fica no chão no apoio (st.legs). Em
  // voo (pose.fly) as patas vão dobradas junto do corpo: as da frente com o punho fechado, as de trás esticadas para trás
  function quadrupede(B, P, st, mo, pose, d) {
    const tuck = pose.fly ? 2.8 : 0;
    [[d.fx, d.fz, G.fl, true], [-d.fx, d.fz, G.fr, true], [d.hx, d.hz, G.hl, false], [-d.hx, d.hz, G.hr, false]].forEach(([x, z, g, front], i) => {
      const k = front ? d.fk || d.k : d.k;
      const L = tuck ? { dz: front ? 1.0 : -2.0, dy: front ? tuck : tuck * 0.7, flex: 1, heel: 0 } : st.legs[i];
      const foot = [x * (front ? 1.03 : 1), 0.9 * k + L.dy, z + (front ? 0.5 : 0.9) * k + L.dz];
      if (front) {
        const sh = mo.at([x, d.by - 0.6, z]), h = sh[1] - 0.9 * k;
        frontLeg(B, P, g, legChain(sh, foot, [h * 0.44, h * 0.4, h * 0.24], true, L), k);
      } else {
        const hip = mo.at([x, d.by - 0.3, z]), top = [hip[0], hip[1] - k, hip[2]], h = top[1] - 0.9 * k;
        hindLeg(B, P, g, hip, legChain(top, foot, [h * 0.46, h * 0.46, h * 0.38], false, L), k);
      }
    });
  }
  // a cabeça fica mais parada que o corpo (sobe e desce menos, não inclina junto) e acena no passo
  const headOf = (st, h) => Object.assign(h, { c: [h.c[0], h.c[1] + st.head, h.c[2]], pitch: st.nod * 6 - st.pitch * 0.8 });

  // ---------------- bases ----------------
  function baseDragao(B, P, pose, lean, st, parts) {
    const by = 7.4;   // v0.48: mais alto, as pernas à mostra
    const mo = bodyMotion(st, [0, by, -1]);
    mo.body(B, () => {
      B.E(0, by, -1.2, 5.4, 5.0, 5.8, M.body, { g: G.body });
      B.E(0, by + 0.8, 2.6 + lean * 0.4, 5.4, 5.2, 4.4, M.body, { k: 2.4, g: G.body });
      for (let i = 0; i < 4; i++) B.E(0, by - 3.6, 2.6 - i * 2.0, 2.8, 0.55, 0.85, M.belly, { k: 0.4, g: G.body });
      for (let i = 0; i < 5; i++) spike(B, 0, by + 4.6 - Math.abs(i - 1) * 0.3, 1.4 - i * 2.0, 0, by + 6.8 - Math.abs(i - 1) * 0.5, 0.6 - i * 2.0, 1.2, M.mark, { k: 0.6, g: G.body });
      B.limb([[0, by + 2.4, 3.6], [0, by + 4.8, 5.2 + lean * 0.5], [0, by + 6.4, 5.6 + lean]], 3.2, 2.8, M.body, { k: 1.6, g: G.body });
      for (let i = 0; i < 3; i++) B.E(0, by + 2.6 + i * 1.6, 6.4 + i * 0.5 + lean * (0.3 + i * 0.25), 2.0, 0.6, 0.8, M.belly, { k: 0.4, g: G.body });   // placas do pescoço
      for (let i = 0; i < 2; i++) spike(B, 0, by + 7.0 + i * 1.4, 3.4 + i * 0.9 + lean * 0.6, 0, by + 8.8 + i * 1.4, 2.4 + i * 0.9 + lean * 0.6, 0.9, M.mark, { k: 0.5, g: G.body });
      parts({ head: headOf(st, { c: [0, by + 8.6, 6.8 + lean], k: 1.18, neck: [0, by + 4.4, 5.0] }), wings: { at: (sd) => [sd * 4.0, by + 3.4, -1.4], k: 1.0 }, tail: { o: [0, by, -6.6], y: by, k: 1.0 }, back: { o: [0, by + 4.6, -1.6], k: 1 }, chest: [0, by + 1.6, 6.2 + lean * 0.4] });
    });
    quadrupede(B, P, st, mo, pose, { by, fx: 3.3, fz: 3.0, hx: 3.6, hz: -4.4, k: 1.22 });
  }
  function baseGrifo(B, P, pose, lean, st, parts) {
    const by = 7.6;
    const mo = bodyMotion(st, [0, by, -1]);
    mo.body(B, () => {
      B.E(0, by, -1.4, 4.8, 4.4, 5.4, M.body, { g: G.body, rot: [0, -10, 0] });
      B.E(0, by + 1.8, 3.2 + lean * 0.4, 4.2, 4.8, 2.8, M.white, { k: 2.0, g: G.body });                            // peito de penas
      for (let i = -2; i <= 2; i++) spike(B, i * 1.4, by - 1.4, 4.6, i * 1.6, by - 3.8, 4.4, 1.0, M.white, { k: 0.6, g: G.body });
      for (const sd of [1, -1]) B.E(sd * 4.6, by + 2.4, -2.0, 0.6, 2.8, 4.6, M.mark, { k: 0.6, g: sd > 0 ? G.wingL : G.wingR, rot: [0, -14, sd * -10] });   // asas dobradas
      B.C(0, by + 3.2, 3.2, 0, by + 5.2, 4.4 + lean * 0.5, 3.2, 2.9, M.white, { k: 1.6, g: G.body });
      parts({ head: headOf(st, { c: [0, by + 7.4, 5.6 + lean], k: 1.18, neck: [0, by + 3.4, 3.4] }), wings: { at: (sd) => [sd * 4.0, by + 3.8, -1.4], k: 1.05 }, tail: { o: [0, by + 0.6, -7.6], y: by, k: 1 }, back: { o: [0, by + 4.2, -2.4], k: 0.9 }, chest: [0, by + 2.0, 6.0 + lean * 0.4] });
    });
    quadrupede(B, P, st, mo, pose, { by, fx: 2.9, fz: 2.8, hx: 3.1, hz: -4.2, k: 1.15 });
  }
  // Unicórnio (v0.48): pernas compridas de cavalo (o corpo mais alto), no trote de joelhos altos, a crina balançando
  function baseUnicornio(B, P, pose, lean, st, parts) {
    const by = 9.0, mane = -st.tail * 0.3;
    const mo = bodyMotion(st, [0, by, -1]);
    mo.body(B, () => {
      B.E(0, by, -1.4, 4.0, 4.2, 5.4, M.body, { g: G.body });
      B.E(0, by + 0.6, 2.8 + lean * 0.3, 3.8, 4.2, 3.4, M.body, { k: 2.0, g: G.body });
      B.limb([[0, by + 2.6, 3.6], [0, by + 5.4, 4.8 + lean * 0.5], [0, by + 7.2, 5.0 + lean]], 2.8, 2.4, M.body, { k: 1.4, g: G.body });
      for (let i = 0; i < 6; i++) B.E((i % 2 ? 0.5 : -0.5) + mane * (i / 5), by + 3.0 + i * 1.15, 2.2 + i * 0.32 + lean * 0.6 - (i % 2) * 0.4, 1.15, 1.9, 1.7, M.acc, { k: 0.6, g: G.deco });   // crina esvoaçante
      parts({ head: headOf(st, { c: [0, by + 8.9, 6.2 + lean], k: 1.1, neck: [0, by + 3.2, 3.6] }), wings: { at: (sd) => [sd * 3.4, by + 3.2, -1.4], k: 0.95 }, tail: { o: [0, by + 1.2, -7.6], y: by, k: 0.9 }, back: { o: [0, by + 3.8, -2.0], k: 0.85 }, chest: [0, by + 1.0, 6.4 + lean * 0.3] });
    });
    quadrupede(B, P, st, mo, pose, { by, fx: 2.5, fz: 3.0, hx: 2.7, hz: -4.6, k: 0.98 });
  }
  function baseQuimera(B, P, pose, lean, st, parts) {
    const by = 7.6;
    const mo = bodyMotion(st, [0, by, -1]);
    mo.body(B, () => {
      B.E(0, by, -1.2, 5.0, 4.6, 5.4, M.body, { g: G.body });
      B.E(0, by + 0.9, 2.5 + lean * 0.4, 5.4, 5.4, 4.4, M.body, { k: 2.6, g: G.body });
      // cabeça de cabra nas costas
      B.C(0, by + 3.8, -2.6, 0, by + 7.2, -3.4, 1.9, 1.6, M.body2, { k: 1.2, g: G.neck2 });
      B.E(0, by + 8.6, -2.8, 2.4, 2.2, 2.9, M.body2, { k: 1.0, g: G.neck2 });
      B.E(0, by + 7.9, -0.4, 1.3, 1.1, 1.6, M.belly, { k: 0.8, g: G.neck2 });
      for (const sd of [1, -1]) B.limb([[sd * 1.4, by + 10.2, -3.2], [sd * 3.6, by + 11.2, -5.2], [sd * 3.8, by + 9.4, -6.4]], 0.8, 0.3, M.horn, { k: 0.4, g: G.neck2 });
      B.headEyes(0, by + 8.6, -2.8, 2.4, 2.2, 2.9, 40, 0.4, eyePattern('normal', B.s, 0, 0));
      B.C(0, by + 2.0, 3.6, 0, by + 4.2, 4.8 + lean * 0.5, 3.6, 3.2, M.body, { k: 1.8, g: G.body });
      parts({ head: headOf(st, { c: [0, by + 6.9, 5.8 + lean], k: 1.18, neck: [0, by + 2.4, 3.4] }), wings: { at: (sd) => [sd * 4.2, by + 3.4, -1.0], k: 1 }, tail: { o: [0, by + 0.4, -7.8], y: by, k: 1 }, back: { o: [0, by + 4.2, 0.2], k: 0.85 }, chest: [0, by + 1.4, 6.4 + lean * 0.4] });
    });
    quadrupede(B, P, st, mo, pose, { by, fx: 3.1, fz: 3.0, hx: 3.3, hz: -4.2, k: 1.2 });
  }
  function baseFenix(B, P, pose, lean, st, parts) {
    const sw = pose.walk || 0, bob = pose.walk ? 0.4 : 0;
    const hipY = 6.2 + bob;
    B.E(0, hipY + 3.8, 0, 4.4, 5.4, 4.2, M.body, { g: G.body, rot: [0, 18, 0] });
    B.E(0, hipY + 3.4, 2.6 + lean * 0.3, 3.2, 4.2, 1.8, M.belly, { k: 1.4, g: G.body });
    for (let i = -2; i <= 2; i++) B.C(i * 1.4, hipY + 6.8, -1.4, i * 2.0, hipY + 9.2, -3.6, 1.0, 0.3, M.acc, { k: 0.6, g: G.body });   // plumas nas costas
    for (const sd of [1, -1]) birdLeg(B, P, sd, sd > 0 ? G.hl : G.hr, [sd * 1.9, hipY, 0.2], sw);
    B.C(0, hipY + 7.0, 1.4, 0, hipY + 10.0, 3.0 + lean * 0.5, 2.3, 1.8, M.body, { k: 1.2, g: G.body });
    parts({ head: { c: [0, hipY + 11.0, 3.8 + lean], k: 1.1, neck: [0, hipY + 7.0, 1.6] }, sway: sw, wings: { at: (sd) => [sd * 3.8, hipY + 5.8, -0.8], k: 1.05 }, tail: { o: [0, hipY + 1.4, -3.4], pitch: 12, y: hipY, k: 0.95 }, back: { o: [0, hipY + 7.6, -2.6], k: 0.85 }, chest: [0, hipY + 4.2, 4.2 + lean * 0.3], biped: true });
  }
  const BASES = [baseDragao, baseGrifo, baseUnicornio, baseQuimera, baseFenix];

  // ---------------- cabeça ----------------
  // 0 dragão (chifres varridos e barbatanas) · 1 águia (penacho branco para trás) · 2 unicórnio (chifre dourado e crina) ·
  // 3 três cabeças · 4 leão alado (juba em raios)
  function headAt(B, P, x, y, z, sc, g, s, pal, main, el) {
    B.E(x, y, z, 4.4 * sc, 4.1 * sc, 4.2 * sc, P.head === 1 ? M.white : M.body, { k: 1.3, g });
    const nostrils = (ny, nz, w) => { for (const sd of [1, -1]) B.E(x + sd * w * sc, y + ny * sc, z + nz * sc, 0.38 * sc, 0.3 * sc, 0.25 * sc, M.dark, { k: 0, g: G.deco }); };
    switch (P.head) {
      case 0: // dragão: focinho comprido com a mandíbula, ventas, sobrancelhas bravas, chifres varridos e barbatanas
        B.E(x, y - 0.9 * sc, z + 4.0 * sc, 2.6 * sc, 1.6 * sc, 3.2 * sc, M.body, { k: 1.0, g });
        B.E(x, y - 2.5 * sc, z + 3.4 * sc, 2.2 * sc, 0.9 * sc, 2.8 * sc, M.belly, { k: 0.6, g: G.neck2 });
        nostrils(-0.4, 7.0, 0.9);
        for (const sd of [1, -1]) {
          B.E(x + sd * 1.9 * sc, y + 1.9 * sc, z + 3.1 * sc, 1.5 * sc, 0.5 * sc, 1.0 * sc, M.body2, { k: 0.3, g: G.deco, rot: [0, 0, sd * -18] });
          if (el !== 'electric') B.limb([[x + sd * 2 * sc, y + 3 * sc, z - 1.4 * sc], [x + sd * 3.2 * sc, y + 5.6 * sc, z - 4.0 * sc], [x + sd * 3.4 * sc, y + 5.4 * sc, z - 6.8 * sc]], 1.0 * sc, 0.2 * sc, M.horn, { k: 0.3, g });
          B.E(x + sd * 4.4 * sc, y + 0.4 * sc, z - 1.0 * sc, 0.4 * sc, 2.2 * sc, 1.8 * sc, M.mark, { k: 0.4, g: G.ear, rot: [0, sd * 25, sd * -30] });
          spike(B, x + sd * 2.0 * sc, y - 2.6 * sc, z + 1.6 * sc, x + sd * 2.8 * sc, y - 4.0 * sc, z + 0.6 * sc, 0.5 * sc, M.horn, { g: G.deco });
        }
        break;
      case 1: // águia: bico curvo amarelo (com o gancho), sobrancelha brava e o penacho para trás
        B.C(x, y - 0.2 * sc, z + 3.2 * sc, x, y - 1.0 * sc, z + 6.0 * sc, 1.6 * sc, 0.7 * sc, M.beak, { k: 0.3, g });
        B.C(x, y - 1.0 * sc, z + 6.0 * sc, x, y - 2.6 * sc, z + 6.4 * sc, 0.7 * sc, 0.15 * sc, M.beak, { k: 0.2, g });
        B.C(x, y - 1.8 * sc, z + 3.4 * sc, x, y - 2.0 * sc, z + 5.0 * sc, 0.9 * sc, 0.3 * sc, M.beak, { k: 0.2, g: G.neck2 });
        for (const sd of [1, -1]) B.E(x + sd * 1.8 * sc, y + 1.6 * sc, z + 3.0 * sc, 1.5 * sc, 0.45 * sc, 0.9 * sc, M.white, { k: 0.3, g: G.deco, rot: [0, 0, sd * -15] });
        for (let i = -1; i <= 1; i++) spike(B, x + i * 1.2 * sc, y + 2.4 * sc, z - 2.0 * sc, x + i * 2.0 * sc, y + 4.0 * sc, z - 6.4 * sc, 1.0 * sc, M.white, { g: G.ear });
        break;
      case 2: // unicórnio: focinho de cavalo com ventas, orelhas em ponta, chifre dourado em espiral e a crina
        B.E(x, y - 1.5 * sc, z + 3.8 * sc, 2.3 * sc, 2.1 * sc, 3.4 * sc, M.body, { k: 1.1, g });
        B.E(x, y - 2.0 * sc, z + 6.0 * sc, 1.9 * sc, 1.5 * sc, 1.2 * sc, M.belly, { k: 0.6, g });
        nostrils(-1.6, 7.0, 0.8);
        for (const sd of [1, -1]) B.C(x + sd * 2.0 * sc, y + 3.0 * sc, z - 0.6 * sc, x + sd * 2.6 * sc, y + 5.6 * sc, z - 1.2 * sc, 0.9 * sc, 0.15 * sc, M.body, { k: 0.4, g: G.ear });
        if (el !== 'electric') {
          B.C(x, y + 3.6 * sc, z + 1.4 * sc, x, y + 10 * sc, z + 3.4 * sc, 1.0 * sc, 0.12 * sc, M.metal, { k: 0.3, g });
          for (const t of [0.25, 0.5, 0.75]) B.T(x, y + (3.6 + 6.4 * t) * sc, z + (1.4 + 2.0 * t) * sc, (1.0 - t * 0.8) * sc, 0.25 * sc, M.horn, { k: 0, g, rot: [0, 0, -18] });
        }
        for (let i = 0; i < 4; i++) B.E(x, y + (2 - i * 1.4) * sc, z - 3.4 * sc, 1.3 * sc, 1.8 * sc, 1.8 * sc, M.mark, { k: 0.6, g });
        break;
      case 4: // leão alado: a juba em raios, o focinho com o nariz e as orelhas redondas
        for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2, ux = Math.sin(a), uy = Math.cos(a); B.C(x + ux * 3.4 * sc, y + uy * 3.2 * sc, z - 1.4 * sc, x + ux * 6.6 * sc, y + uy * 6.2 * sc, z - 2.4 * sc, 2.0 * sc, 0.6 * sc, M.mark, { k: 0.6, g: G.ear }); }
        B.E(x, y - 1.3 * sc, z + 3.4 * sc, 2.4 * sc, 1.7 * sc, 1.9 * sc, M.belly, { k: 1, g });
        B.E(x, y - 0.5 * sc, z + 5.1 * sc, 0.9 * sc, 0.6 * sc, 0.5 * sc, M.dark, { k: 0.2, g: G.deco });
        for (const sd of [1, -1]) B.E(x + sd * 3.0 * sc, y + 3.2 * sc, z - 0.2 * sc, 1.2 * sc, 1.2 * sc, 0.7 * sc, M.body, { k: 0.5, g: G.deco });
        break;
      default: B.E(x, y - 1.2 * sc, z + 3.2 * sc, 2.2 * sc, 1.6 * sc, 2.4 * sc, M.belly, { k: 1, g }); nostrils(-0.8, 5.4, 0.7); break;
    }
    B.headEyes(x, y, z, 4.4 * sc, 4.1 * sc, 4.2 * sc, 32, 0.2 * sc, eyePattern(P.head === 1 || P.head === 0 ? 'angry' : 'normal', s * sc, pal[M.glow].ramp[4], pal[M.core].ramp[4]));
    if (main) headSpecial(B, el, x, y, z, sc, g);
  }
  function heads(B, P, h, s, pal, el) {
    const [hx, hy, hz] = h.c, k = h.k;
    if (P.head === 3) {
      const necks = [[-4.4 * k, hy - 0.6 * k, hz - 1.2 * k, G.neck2], [0, hy + 1.6 * k, hz, G.head], [4.4 * k, hy - 0.6 * k, hz - 1.2 * k, G.neck3]];
      for (const [x, y, z, g] of necks) { B.C(x * 0.3, h.neck[1], h.neck[2], x, y - 2 * k, z - 1, 1.9 * k, 1.6 * k, M.body, { k: 1.4, g }); headAt(B, P, x, y, z, 0.62 * k, g, s, pal, g === G.head, el); }
    } else headAt(B, P, hx, hy, hz, k, G.head, s, pal, true, el);
  }

  // ---------------- parte especial (define o elemento) ----------------
  // Água "Pérola do Oceano": pérola grande na testa com concha, barbatanas d'água e bolhas.
  // Eletricidade "Chifres de Tempestade": chifres em forma de raio e faíscas ao longo das costas.
  // Fogo "Coração de Magma": núcleo de magma brilhando no peito e crista de chamas nas costas.
  // Terra "Escamas de Montanha": cordilheira de picos de pedra (com neve) ao longo da espinha.
  function headSpecial(B, el, x, y, z, sc, g) {
    switch (el) {
      case 'water':
        B.E(x, y + 3.2 * sc, z + 2.6 * sc, 2.4 * sc, 1.6 * sc, 1.0 * sc, M.shell, { k: 0.4, g: G.deco });
        B.E(x, y + 3.6 * sc, z + 3.2 * sc, 1.7 * sc, 1.7 * sc, 1.7 * sc, M.pearl, { k: 0, g: G.deco });
        for (const sd of [1, -1]) B.E(x + sd * 5.0 * sc, y + 1.0 * sc, z - 1.4 * sc, 0.5 * sc, 2.8 * sc, 2.2 * sc, M.water, { k: 0.4, g: G.deco, rot: [0, sd * 20, sd * -30] });
        break;
      case 'electric':
        for (const sd of [1, -1]) zigSpike(B, x + sd * 2.0 * sc, y + 2.8 * sc, z - 1.0 * sc, x + sd * 4.4 * sc, y + 10.0 * sc, z - 3.4 * sc, 1.3 * sc, { dir: sd });
        break;
      case 'fire': flameFan(B, x, y + 2.6 * sc, z - 2.8 * sc, 1.3 * sc, 4, { ax: 0, az: 1, h: 3.4, back: 1.2, span: 2.4 }); break;
      default: // crista de picos de pedra da testa para a nuca, o do meio com neve
        for (let i = 0; i < 3; i++) {
          const zz = z + (0.8 - i * 2.4) * sc, h = (i === 1 ? 4.6 : 3.4) * sc;
          B.C(x, y + 3.2 * sc - i * 0.4 * sc, zz, x, y + 3.2 * sc + h - i * 0.6 * sc, zz - 1.0 * sc, 1.5 * sc, 0.3, i === 1 ? M.stone : M.rock, { k: 0.4, g: G.deco });
        }
        B.C(x, y + 6.4 * sc, z - 1.8 * sc, x, y + 7.4 * sc, z - 2.6 * sc, 0.8 * sc, 0.2, M.white, { k: 0.2, g: G.deco });
        break;
    }
  }
  function deco(B, el, P, K) {
    const [cx, cy, cz] = K.chest, nk = K.head.neck;
    switch (el) {
      case 'water': bubble(B, cx + 1.4, cy + 0.6, cz + 1.0, 1.1); bubble(B, cx - 1.6, cy + 2.8, cz + 0.4, 0.8); break;
      case 'electric': spark(B, cx, cy + 0.6, cz + 0.8, 1.7); break;
      case 'fire':
        B.E(cx, cy, cz, 2.8, 2.8, 1.8, M.magma, { k: 0.4, g: G.deco });
        B.E(cx, cy + 0.1, cz + 0.9, 2.0, 2.0, 1.2, M.flameCore, { k: 0, g: G.deco });
        for (const d of [-1, 1]) B.C(cx + d * 0.6, cy - 1.6, cz + 1.4, cx + d * 2.0, cy - 2.6, cz + 1.0, 0.4, 0.2, M.flame, { k: 0, g: G.deco });   // rachaduras
        flame(B, nk[0], nk[1] + 1.6, nk[2] - 1.0, 4.2, 1.5, { back: 1.4 });
        break;
      default:
        rockPlate(B, cx, cy + 0.8, cz, 2.8, 2.0, 1.2, [10, 0, 0], M.rock);
        for (const sd of [1, -1]) rockPlate(B, cx + sd * 2.6, cy - 0.6, cz - 1.0, 1.6, 1.8, 1.4, [10, sd * 25, sd * 20], M.stone);
        moss(B, cx, cy + 2.6, cz - 0.2, 1.3);
        break;
    }
  }
  function tailSpecial(B, el, tip) {
    const [x, y, z] = tip;
    switch (el) {
      case 'fire': flameFan(B, x, y - 0.6, z, 1.3, 3, { h: 3.6, back: 1.0 }); break;
      case 'electric': bolt(B, x - 1.0, y - 0.8, z, 6.0, 1, G.tail, 1.0); break;
      case 'water': bubble(B, x, y + 1.2, z, 1.4); bubble(B, x + 1.2, y + 3.6, z + 0.6, 0.9); break;
      default: rockCluster(B, x, y - 1.2, z, 1.5, 3, { spread: 0.8 }); break;
    }
  }

  function mythic(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const lean = (pose.atk || 0) * 1.8;
    const st = gaitState(pose, GAIT[P.body] || {});
    // as asas, a cauda, as cabeças e o enfeite entram com o corpo (no quadrúpede, dentro do corpo andando)
    (BASES[P.body] || baseDragao)(B, P, pose, lean, st, (K) => {
      if (pose.wing) K.head.c = [K.head.c[0], K.head.c[1] + headSteady(pose), K.head.c[2]];   // em voo a cabeça fica mais parada
      wings(B, P, K.wings, pose);
      tail(B, P, K.tail, pose, mon.element, K.sway != null ? K.sway : st.tail * 0.9);
      // no passo a cabeça acena em volta do próprio centro (Models.kit.gaitState)
      const hc = K.head.c, hp = K.head.pitch || 0;
      if (hp) { B.push(hc, 0, hp, 0, 1); B.push([-hc[0], -hc[1], -hc[2]]); }
      heads(B, P, K.head, B.s, pal, mon.element);
      if (hp) { B.pop(); B.pop(); }
      deco(B, mon.element, P, K);
    });
    return B;
  }

  const SCALE = [0.9, 0.95, 0.92, 0.95, 0.95];
  Models.register('mythic', {
    build: mythic,
    gait: (mon) => GAIT[mon.parts.body] || null,
    scale: (mon) => SCALE[mon.parts.body] || 0.95,
    yaw: (mon) => (mon.parts.body === 4 ? { front: 26, side: 90, back: 154 } : null),
    hovers: () => false,
    // voam os que têm asas (braços 0, 1 e 4)
    flies: (mon) => mon.parts.arms === 0 || mon.parts.arms === 1 || mon.parts.arms === 4,
  });
})();
