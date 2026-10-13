'use strict';
// =============================================================
// RÉPTEIS — 5 bases: Lagarto, Tartaruga, Serpente, Crocodilo,
// Dinossauro (bípede). Cabeça = focinho/mandíbula/gola/chifres/capuz;
// braços = patas dianteiras; pernas = patas traseiras e cauda.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, pat, R, builder, spike, rockPlate, flame, bolt, gaitState, bodyMotion, legChain, drawLeg,
    flameFan, ember, bubble, waterSail, zigSpike, spark, rockCluster, moss, drawSpine, v3, ik2, handTarget, casting } = Models.kit;
  let EL = 'water';   // elemento do monstro em montagem (para a ponta da cauda)

  // o passo de cada corpo de quatro patas (v0.48, Models.kit.gaitState): os de pernas abertas andam com as diagonais
  // juntas e a coluna serpenteando de um lado para o outro (yaw), o cotovelo e o joelho para fora; a Tartaruga em quatro
  // tempos, devagar. A Serpente rasteja e o Dinossauro anda de pé (sem passo de quatro patas)
  const GAIT = [
    { gait: 'trot', stride: 3.2, lift: 1.4, bob: 0.2, pitch: 0.4, roll: 1.0, yaw: 8, nod: 0.3 },     // Lagarto
    { gait: 'walk', stride: 2.2, lift: 1.1, bob: 0.15, pitch: 0.4, roll: 1.4, nod: 0.6 },           // Tartaruga
    null,                                                                                           // Serpente
    { gait: 'walk', stride: 3.4, lift: 1.3, bob: 0.2, pitch: 0.4, roll: 1.4, yaw: 6, nod: 0.3 },     // Crocodilo
    null,                                                                                           // Dinossauro
  ];
  const pt = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  // o cotovelo e o joelho das pernas abertas apontam para fora (e um pouco para trás e para a frente)
  const sprawl = (front, sd) => ({ pole: front ? [sd, 0.25, -0.35] : [sd, 0.25, 0.35], hock: 14, carpus: 4, fold: front ? 70 : 30 });

  // ---------------- peças compartilhadas ----------------
  // braços: 0 garras curtas · 1 patas escamosas (placas) · 2 braços espinhosos · 3 garras largas · 4 membros atarracados
  const legRof = (P) => (P.arms === 4 ? 2.3 : P.arms === 1 ? 1.9 : 1.55);
  // dianteira (v0.48): braço, antebraço e a mão (Models.kit.legChain), o cotovelo para fora nas pernas abertas; as
  // placas, os espinhos e as garras seguem os ossos e a mão vira com o pulso
  function frontLeg(B, P, sd, g, c, k) {
    const legR = legRof(P) * k;
    drawLeg(B, c, [legR, legR * 0.94, legR * 0.84, legR * 0.8], M.body, g, { k: 1.0 });
    if (P.arms === 1) for (const [a, b, t] of [[c.hip, c.knee, 0.55], [c.knee, c.ank, 0.5]]) { const m = pt(a, b, t); rockPlate(B, m[0] + sd * 0.8 * k, m[1] + 0.7, m[2], 1.6 * k, 1.0 * k, 1.6 * k, [0, 0, sd * 40], M.body2); }
    if (P.arms === 2) for (const [a, b, t] of [[c.hip, c.knee, 0.3], [c.hip, c.knee, 0.85], [c.knee, c.ank, 0.5]]) { const m = pt(a, b, t); spike(B, m[0], m[1] + 0.4, m[2] - 0.4, m[0] + sd * 3.4 * k, m[1] + 2.4 * k, m[2] - 2.2 * k, 0.95 * k, M.horn, { g }); }
    const cl = (P.arms === 3 ? 3.2 : P.arms === 4 ? 0.6 : 1) * k;
    B.at(c.foot, 0, c.tilt, 0, 1, () => {
      if (P.arms === 4) B.E(0, 0, 0.2 * k, legR * 1.15, 1.0 * k, legR * 1.15, M.dark, { k: 0.5, g });
      else B.E(0, 0, 0.4 * k, legR * 1.15, 0.9 * k, legR * 1.3, M.body, { k: 0.6, g });
      if (P.arms !== 4) for (const d of [-0.75, 0, 0.75]) B.C(d * k, -0.2 * k, 1.5 * k, d * 1.4 * k, 0.2 - 0.9 * k, 1.5 * k + cl, (P.arms === 3 ? 0.7 : 0.4) * k, 0.12, M.claw, { k: 0, g });
    });
  }
  // braço que não toca o chão (dinossauro, serpente): golpeia e conjura com a mão (Models.kit.handTarget), o cotovelo dobra
  // para fora e para trás (ik2) e as garras apontam para onde o antebraço vai
  function arm(B, P, sd, g, sh, k, pose) {
    const legR = (P.arms === 4 ? 1.6 : P.arms === 1 ? 1.3 : 1.05) * k;
    const rest = [sh[0] + sd * 0.7 * k, sh[1] - 3.0 * k, sh[2] + 2.6 * k], L1 = 2.3 * k, L2 = 1.9 * k;
    const tgt = handTarget(pose || {}, sd, sh, rest, (L1 + L2) * 0.95);
    const { el, hand: hd } = ik2(sh, tgt, L1, L2, [sd * 0.7, -0.6, -0.5]);
    B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], legR, legR * 0.85, M.body, { k: 0.6, g });
    B.C(el[0], el[1], el[2], hd[0], hd[1], hd[2], legR * 0.85, legR * 0.8, M.body, { k: 0.5, g });
    if (P.arms === 1) rockPlate(B, el[0] + sd * 0.6 * k, el[1], el[2], 1.0 * k, 0.8 * k, 1.1 * k, [0, 0, sd * 40], M.body2);
    if (P.arms === 4) B.E(hd[0], hd[1], hd[2], legR * 1.1, legR, legR * 1.1, M.dark, { k: 0.4, g });
    const u = v3.norm(v3.sub(hd, el)), side = v3.norm(v3.cross(u, [0, 1, 0]));
    const cl = (P.arms === 3 ? 2.2 : 1.1) * k;
    if (P.arms !== 4) for (const d of [-0.5, 0.5]) {
      const b0 = v3.add(hd, v3.mul(side, d * k)), t1 = v3.add(v3.add(b0, v3.mul(u, cl)), v3.mul(side, d * 0.4 * k));
      B.C(b0[0], b0[1], b0[2], t1[0], t1[1] - cl * 0.25, t1[2], (P.arms === 3 ? 0.5 : 0.35) * k, 0.1, M.claw, { k: 0, g });
    }
    if (P.arms === 2) for (const t of [0, 1]) spike(B, el[0], el[1] + 0.4 - t * 1.2, el[2] - 0.6, el[0] + sd * 2.4 * k, el[1] + 1.0 - t * 1.2, el[2] - 2.0 * k, 0.6 * k, M.horn, { g });
    if (casting(pose) && sd < 0) B.E(tgt[0] * 0.2, tgt[1], tgt[2] + 0.8 * k, 1.0 * k, 1.0 * k, 1.0 * k, M.glow, { k: 0, g: G.deco });
  }
  const hindTh = (P) => (P.legs === 3 ? 1.4 : 1);
  // traseira (v0.48): a anca no corpo, coxa, canela e o pé comprido (o joelho para fora e para a frente nas pernas abertas)
  function hindLeg(B, P, sd, g, haunch, c, k) {
    const th = hindTh(P) * k;
    B.E(haunch[0], haunch[1], haunch[2], 2.2 * th, 2.6 * th, 2.6 * th, M.body, { k: 1.4, g: G.body });
    drawLeg(B, c, [1.5 * th, 1.35 * th, 1.2 * k, 1.1 * k], M.body, g, { k: 0.9 });
    B.at(c.foot, 0, c.tilt, 0, 1, () => {
      B.E(0, 0, 0.6 * k, 1.6 * k * (P.legs === 3 ? 1.2 : 1), 0.9 * k, 1.8 * k, P.legs === 3 ? M.dark : M.body, { k: 0.6, g });
      if (P.legs === 3) for (const d of [-0.7, 0, 0.7]) B.C(d * k, -0.2 * k, 1.8 * k, d * 1.3 * k, 0.2 - 0.9 * k, 3.2 * k, 0.5 * k, 0.12, M.claw, { k: 0, g });
    });
  }
  // cauda: pontos [x,y,z]; variantes da parte "pernas": 0 grossa com anéis · 1 clava · 2 espinhosa · 3 (pernas robustas) · 4 enrolada
  function tail(B, P, pts, r0, r1, k = 1) {
    const rr = P.legs === 0 ? 1.3 : 1;
    B.limb(pts, r0 * rr, r1 * rr, M.body, { k: 1, g: G.tail });
    const e = pts[pts.length - 1], p = pts[pts.length - 2];
    const at = (t) => { const a = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1))), f = t * (pts.length - 1) - a; return [lerp(pts[a][0], pts[a + 1][0], f), lerp(pts[a][1], pts[a + 1][1], f), lerp(pts[a][2], pts[a + 1][2], f)]; };
    if (P.legs === 0) for (const t of [0.35, 0.6, 0.82]) { const q = at(t), r = lerp(r0, r1, t) * rr; B.E(q[0], q[1], q[2], r * 1.08, r * 1.08, r * 0.45, M.mark, { k: 0.2, g: G.tail }); }
    if (P.legs === 1) {
      B.E(e[0], e[1] + 0.4 * k, e[2] + (e[2] - p[2]) * 0.08, 2.8 * k, 2.4 * k, 2.8 * k, M.horn, { k: 0.4, g: G.tail });
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1]]) spike(B, e[0] + dx * 2.2 * k, e[1] + 0.4 * k + dy * 2.0 * k, e[2], e[0] + dx * 3.8 * k, e[1] + 0.4 * k + dy * 3.6 * k, e[2], 0.8 * k, M.horn, { g: G.tail });
    }
    if (P.legs === 2) {
      for (let i = 1; i <= 4; i++) {
        const t = i / 5, q = at(t), r = lerp(r0, r1, t);
        spike(B, q[0], q[1] + r * 0.6, q[2], q[0], q[1] + r + 2.6 * k, q[2] - 1.0 * k, 1.05 * k, M.horn, { g: G.tail });
      }
    }
    tailTip(B, e, k);
  }
  function tailTip(B, e, k) {
    const [x, y, z] = e;
    switch (EL) {
      case 'fire': flameFan(B, x, y, z, 1.1 * k, 3, { h: 3.2, back: 0.9 }); break;
      case 'electric': spark(B, x, y + 1.2 * k, z, 1.6 * k); break;
      case 'water': bubble(B, x, y + 2.0 * k, z, 1.3 * k); break;
      default: break;
    }
  }
  const shellPat = (s, zc) => (x, y, z) => {
    const a = Math.atan2(z / s - zc, x / s);
    const r = Math.hypot(x / s, (z / s - zc) * 0.9);
    return (r > 2.2 && Math.abs(Math.sin(a * 3)) < 0.14) || Math.abs(r - 2.4) < 0.3 || Math.abs(r - 5.6) < 0.32;
  };

  // as quatro patas (v0.48): o ombro e o quadril andam com o corpo (mo.at) e a pata fica no chão no apoio (st.legs); nas
  // pernas abertas (d.splay) a pata fica do lado de fora do ombro e o cotovelo aponta para fora. noHind: sem traseiras
  // (a cauda enrolada do Lagarto e do Crocodilo); tuck: recolhidas no casco (a Tartaruga de corpo enrolado)
  function quadPaws(B, P, st, mo, d) {
    const k = d.k;
    [[d.fx, d.fz, G.fl, 1, true], [-d.fx, d.fz, G.fr, -1, true], [d.hx, d.hz, G.hl, 1, false], [-d.hx, d.hz, G.hr, -1, false]].forEach(([x, z, g, sd, front], i) => {
      const kk = front ? k : d.hk || k;
      if (d.tuck) { const q = mo.at([x * 1.05, d.by - 1.8, z]); B.E(q[0], q[1], q[2], 1.4, 1.0, 1.4, M.body, { k: 0.6, g }); return; }
      if (!front && d.noHind) return;
      const L = st.legs[i], sp = front ? d.splay : d.hsplay || d.splay;
      const foot = [x * sp, 0.9 * kk + L.dy, z + (front ? 0.6 : 0.8) * kk + L.dz];
      if (front) {
        const sh = mo.at([x * 0.9, d.by - (d.fy != null ? d.fy : 0.4), z]), h = sh[1] - foot[1];
        frontLeg(B, P, sd, g, legChain(sh, foot, [Math.max(1.6, h * 0.62), Math.max(1.4, h * 0.56), 0.8 * kk], true, L, sprawl(true, sd)), kk);
      } else {
        const hip = mo.at([x, d.by - (d.hy != null ? d.hy : 1.8), z + 0.3]), h = hip[1] - foot[1];
        const haunch = mo.at([x * 0.95, d.by - (d.hy != null ? d.hy : 1.8) + 1.6 * kk, z]);
        hindLeg(B, P, sd, g, haunch, legChain(hip, foot, [Math.max(1.6, h * 0.62), Math.max(1.4, h * 0.56), 0.9 * kk], false, L, sprawl(false, sd)), kk);
      }
    });
  }
  // quadrúpede baixo (lagarto e crocodilo): o corpo serpenteia (mo), a cauda vem com ele e balança atrasada
  function quadBody(B, P, st, mo, d) {
    const by = d.by, sway = st.tail * 1.2;
    mo.body(B, () => {
      if (P.legs === 4) B.T(0, 1.6 * d.k, d.hz + 2, 5.2 * d.k, 1.8 * d.k, M.body, { k: 1, g: G.tail });
      else tail(B, P, [[0, by, d.tz], [sway * 0.6, by - 1.4, d.tz - d.tl * 0.5], [sway * 1.6, 1.6, d.tz - d.tl]], d.tr, 1.0, d.k);
    });
    quadPaws(B, P, st, mo, Object.assign({ noHind: P.legs === 4 }, d));
  }
  // a cabeça fica mais parada que o corpo (sobe e desce menos, não inclina junto) e acena no passo
  const headOf = (st, h) => Object.assign(h, { c: [h.c[0], h.c[1] + st.head, h.c[2]], pitch: st.nod * 6 - st.pitch * 0.8 });

  // ---------------- bases ----------------
  // Lagarto (v0.48): o corpo um pouco mais alto (as pernas abertas à mostra), serpenteando no passo
  function baseLagarto(B, mon, pose, P, st, parts) {
    const s = B.s, lean = (pose.atk || 0) * 1.8;
    const bw = 5.4, bh = 3.8, bl = 5.6, by = 5.6;
    const mo = bodyMotion(st, [0, by, -1]);
    mo.body(B, () => {
      B.E(0, by, -1, bw, bh, bl, M.body, { g: G.body, mat2: M.mark, pat: (x, y) => Math.abs(x / s) < 1.1 && y > (by + bh * 0.62) * s });
      B.E(0, by - 1.2, 0.6, bw * 0.72, bh * 0.55, bl * 0.72, M.belly, { k: 1.1, g: G.body });
      parts({ head: headOf(st, { c: [0, by + 4.2, bl + 0.4 + lean], k: 1.35 }), back: { o: [0, by + bh, -1], k: 1 } });
    });
    quadBody(B, P, st, mo, { by, fx: bw * 0.72, fz: 2.8, hx: bw * 0.74, hz: -3.6, splay: 1.3, k: 1.1, tz: -bl + 0.6, tl: 6.5, tr: 2.6 });
  }

  // Tartaruga (v0.48): o casco balança devagar de um lado para o outro e as patas curtas e abertas andam uma de cada vez
  function baseTartaruga(B, mon, pose, P, st, parts) {
    const s = B.s, lean = (pose.atk || 0) * 1.4;
    const by = 4.8;
    const tuck = P.legs === 4;   // "Corpo Enrolado": recolhida no casco
    const mo = bodyMotion(st, [0, by, -0.6]);
    mo.body(B, () => {
      B.E(0, by + 1.4, -0.6, 6.6, 4.8, 7.2, M.shell, { k: 0.5, g: G.deco, mat2: M.shellLine, pat: shellPat(s, -0.6) });
      B.T(0, by - 1.0, -0.6, 6.5, 0.9, M.belly, { k: 0.4, g: G.deco });
      B.E(0, by - 1.7, -0.4, 5.6, 1.5, 6.4, M.belly, { k: 0.8, g: G.body });
      B.C(0, by - 0.6, 5.0, 0, by + 0.2, 6.6 + lean, 1.9, 1.7, M.body, { k: 1.0, g: G.body });   // pescoço
      if (!tuck) tail(B, P, [[0, by - 1.4, -6.6], [st.tail * 0.8, 1.6, -9.2]], 1.3, 0.5, 0.7);
      parts({ head: headOf(st, { c: [0, by + 1.6, 8.0 + lean], k: 1.2 }), back: { o: [0, by + 6.1, -0.8], k: 0.9 } });
    });
    quadPaws(B, P, st, mo, { by, fx: 5.0, fz: 3.6, hx: 5.0, hz: -4.2, k: 0.9, hk: 0.85, splay: 1.12, hsplay: 1.1, fy: 1.2, hy: 2.0, tuck });
  }

  // Serpente: rasteja como a Dama das Águas. O corpo longo fica todo no chão em S, com manchas escuras no lombo, e uma
  // onda corre dele até a cauda (pose.walk = fase da onda: 0, 1, 2 e -1 são os quatro quadros do rastejar, ver SLITHER
  // em render.js); a frente se ergue como uma naja, de ventre claro, com a cabeça olhando para a frente. A cauda muda
  // com as pernas: anéis, clava, espinhos no lombo, perninhas ao longo do corpo ou a ponta enrolada no chão. Golpe: o
  // bote (o pescoço estica para a frente e para baixo); preparação: o pescoço recua e empina; desmaio: a frente tomba.
  function baseSerpente(B, mon, pose, P, st, parts) {
    const s = B.s, a = pose.atk || 0, lunge = Math.max(0, a), rear = Math.max(0, -a), w = pose.walk || 0;
    const thick = P.legs === 0 ? 1.16 : 1, curl = P.legs === 4;
    // ---------- corpo deitado em S, da frente (onde o pescoço sobe) até a cauda ----------
    const N = 14, ph = w * Math.PI / 2, z0 = 3.0, z1 = curl ? -11.5 : -15.5, rEnd = curl ? 0.95 : 0.45;
    const body = [];
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const r = lerp(1.95, rEnd, Math.pow(t, 1.15)) * thick;
      const amp = (1.5 + 2.3 * Math.sin(Math.PI * Math.min(1, t * 1.15))) * (1 - t * 0.25);
      body.push({ x: Math.sin(t * 1.3 * Math.PI * 2 - ph) * amp * Math.min(1, t * 4 + 0.15), y: r * 0.92, z: lerp(z0, z1, t), r });
    }
    // manchas escuras no lombo (só por cima: de lado continua a cor do corpo)
    const rAt = (z) => lerp(1.95, rEnd, Math.pow(clamp((z0 - z) / (z0 - z1), 0, 1), 1.15)) * thick;
    const blot = (x, y, z) => y > rAt(z / s) * 1.25 * s && Math.sin(x * 1.7 / s + 0.4) * Math.sin(z * 1.6 / s + 1.1) > 0.3;
    drawSpine(B, body, M.body, { k: 1.0, g: G.body, mat2: M.body2, pat: blot });
    // Corpo Enrolado: a ponta da cauda se enrola no chão numa espiral que continua o S (as voltas de dentro por cima)
    let tip = body;
    if (curl) {
      const e = body[N - 1], p = body[N - 2], dl = Math.hypot(e.x - p.x, e.z - p.z) || 1;
      const d = [(e.x - p.x) / dl, (e.z - p.z) / dl], n = [d[1], -d[0]], R0 = 2.7, M2 = 11, coil = [e];
      const c = [e.x + n[0] * R0, e.z + n[1] * R0];
      for (let i = 1; i <= M2; i++) {
        const t = i / M2, th = t * Math.PI * 2.3, R = R0 * (1 - 0.55 * t), r = lerp(rEnd, 0.42, t) * thick;
        coil.push({ x: c[0] + R * (-n[0] * Math.cos(th) + d[0] * Math.sin(th)), y: r * 0.92 + t * 0.9, z: c[1] + R * (-n[1] * Math.cos(th) + d[1] * Math.sin(th)), r });
      }
      for (let i = 0; i < coil.length - 1; i++) {
        const q0 = coil[i], q1 = coil[i + 1];
        B.C(q0.x, q0.y, q0.z, q1.x, q1.y, q1.z, q0.r, q1.r, M.body, { k: 0.55, g: G.seg + (Math.floor(i / 4) % 3), mat2: M.body2, pat: blot });
      }
      tip = coil;
    }
    // ---------- pescoço erguido (naja): sai da frente do corpo e sobe; preparação recua, golpe avança, desmaio tomba ----------
    const b0 = body[0], sway = w ? Math.sin(ph) * 0.6 : 0, hx = b0.x * 0.25, fall = pose.ko || 0;
    const neck = [[b0.x, b0.y, b0.z],
      [b0.x * 0.7 + sway, lerp(4.4 + rear * 0.3, 2.4, fall), 4.6 + lunge * 0.6 - rear * 0.4 + fall * 1.2],
      [b0.x * 0.4 + sway, lerp(7.6 + rear * 0.9 - lunge * 1.4, 2.6, fall), 5.4 + lunge * 2.4 - rear * 1.2 + fall * 3.0],
      [hx - sway * 0.4, lerp(10.6 + rear * 1.3 - lunge * 2.8, 2.8, fall), 6.0 + lunge * 4.4 - rear * 1.8 + fall * 5.0]];
    B.limb(neck, 1.95 * thick, 1.45 * thick, M.body, { k: 0.9, g: G.body });
    for (let i = 0; i < neck.length - 1; i++) {                                                             // ventre claro
      const p = neck[i], q = neck[i + 1], r0 = lerp(1.95, 1.45, i / 3) * thick;
      B.C(p[0], p[1], p[2] + r0 * 0.5, q[0], q[1], q[2] + r0 * 0.45, r0 * 0.66, r0 * 0.6, M.belly, { k: 0.5, g: G.body });
    }
    // ---------- a cauda: as variações da parte de pernas/cauda ----------
    const yawAt = (i) => Math.atan2(body[i + 1].x - body[i].x, body[i + 1].z - body[i].z) * 180 / Math.PI;
    if (P.legs === 0) for (const i of [7, 9, 11]) { const p = body[i]; B.E(p.x, p.y, p.z, p.r * 1.12, p.r * 1.12, p.r * 0.5, M.mark, { k: 0.2, g: G.tail, rot: [yawAt(i), 0, 0] }); }
    const te = tip[tip.length - 1], tp = tip[tip.length - 2];
    if (P.legs === 1) {
      B.E(te.x, te.y + 0.6, te.z, 1.7, 1.5, 1.7, M.horn, { k: 0.4, g: G.tail });
      for (const [dx, dy, dz] of [[1, 0.2, 0], [-1, 0.2, 0], [0, 1, 0], [0, 0.2, -1]]) spike(B, te.x + dx * 1.3, te.y + 0.6 + dy * 1.3, te.z + dz * 1.3, te.x + dx * 2.6, te.y + 0.6 + dy * 2.6, te.z + dz * 2.6, 0.55, M.horn, { g: G.tail });
    }
    if (P.legs === 2) for (let i = 1; i < N - 2; i += 2) { const p = body[i]; spike(B, p.x, p.y + p.r * 0.7, p.z, p.x, p.y + p.r + 1.5 - i * 0.05, p.z - 1.0, 0.45 + p.r * 0.2, M.horn, { g: G.tail }); }
    if (P.legs === 3) {
      // dois pares de perninhas ao longo do corpo, remando no ritmo da onda
      for (const [i, g0] of [[3, 0], [7, 1]]) {
        const p = body[i], yw = yawAt(i);
        B.push([p.x, 0, p.z], yw, 0, 0, 1);
        for (const sd of [1, -1]) {
          const st = w ? Math.sin(ph + sd * Math.PI / 2 + g0 * Math.PI) : 0, g = sd > 0 ? (g0 ? G.hl : G.fl) : (g0 ? G.hr : G.fr);
          const hip = [sd * p.r * 0.75, p.y - 0.1, 0], fx = sd * (p.r + 1.7), fz = st * 1.1, lift = Math.max(0, st) * 0.5;
          B.C(hip[0], hip[1], hip[2], fx, 0.9 + lift, fz + 0.3, 1.0, 0.75, M.body, { k: 0.8, g });
          B.E(fx, 0.55 + lift, fz + 0.8, 0.95, 0.55, 1.2, M.body, { k: 0.5, g });
          for (const d of [-0.5, 0, 0.5]) B.C(fx + d, 0.45 + lift, fz + 1.6, fx + d * 1.2, 0.15 + lift, fz + 2.4, 0.3, 0.1, M.claw, { k: 0, g });
        }
        B.pop();
      }
    }
    tailTip(B, [te.x + (te.x - tp.x) * 0.3, te.y + 0.2, te.z + (te.z - tp.z) * 0.3], 0.75);
    const top = neck[3];
    parts({
      head: { c: [top[0], top[1] + lerp(1.4, 0.4, fall), top[2] + 1.5], k: 0.92 },
      arms: { at: (sd) => [neck[1][0] + sd * 1.7, neck[1][1] + 0.9, neck[1][2] + 1.5], k: 0.9 },
      back: { o: [neck[2][0], neck[2][1] - 0.2, neck[2][2] - 1.2], pitch: lerp(-74, 0, fall), k: 0.62 },
    });
  }

  // Crocodilo (v0.48): no "passo alto" dos crocodilos, a barriga fora do chão, as patas abertas e a coluna serpenteando
  function baseCrocodilo(B, mon, pose, P, st, parts) {
    const lean = (pose.atk || 0) * 2;
    const bw = 5.8, bh = 3.2, bl = 6.8, by = 4.8;
    const mo = bodyMotion(st, [0, by, -1.2]);
    mo.body(B, () => {
      B.E(0, by, -1.2, bw, bh, bl, M.body, { g: G.body });
      B.E(0, by - 1.0, 0, bw * 0.8, bh * 0.5, bl * 0.8, M.belly, { k: 1.0, g: G.body });
      for (let i = 0; i < 5; i++) for (const sd of [1, -1]) B.E(sd * 1.7, by + bh * 0.9, 3.4 - i * 2.3, 0.9, 0.6, 0.9, M.mark, { k: 0.4, g: G.body });
      parts({ head: headOf(st, { c: [0, by + 2.0, bl + 1.0 + lean], k: 1.25, snout: 1.15 }), back: { o: [0, by + bh + 0.3, -1.8], k: 1.05 } });
    });
    quadBody(B, P, st, mo, { by: by + 0.6, fx: bw * 0.78, fz: 3.4, hx: bw * 0.8, hz: -4.2, splay: 1.4, k: 0.9, tz: -bl + 1, tl: 8, tr: 2.8 });
  }

  function baseDinossauro(B, mon, pose, P, st, parts) {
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
    parts({
      head: { c: [0, by + 5.8, 5.4 + lean], k: 1.4 },
      arms: { at: (sd) => [sd * 3.0, by + 1.6, 3.6 + lean * 0.4], k: 0.85 },
      back: { o: [0, by + 4.0, -1.6], pitch: 15, k: 1 },
    });
  }

  const BASES = [baseLagarto, baseTartaruga, baseSerpente, baseCrocodilo, baseDinossauro];

  // ---------------- cabeça ----------------
  // 0 lagarto (papo colorido + cristinha) · 1 crocodilo (focinho longo com dentes) · 2 gola de babados ·
  // 3 chifruda (três chifres) · 4 capuz de naja (capuz com "óculos")
  function head(B, P, h, el, pal) {
    const s = B.s;
    B.push(h.c, 0, h.pitch || 0, 0, h.k);
    const hw = P.head === 1 ? 4.8 : P.head === 4 ? 3.9 : 4.4;
    if (P.head === 2) {
      B.E(0, 0.8, -1.6, 7.6, 5.8, 1.2, M.mark, { k: 0.8, g: G.ear });
      for (let i = 0; i < 7; i++) { const a = lerp(-1.4, 1.4, i / 6); spike(B, Math.sin(a) * 4.0, 0.8 + Math.cos(a) * 3.2, -1.9, Math.sin(a) * 8.4, 0.8 + Math.cos(a) * 6.6, -2.2, 0.7, M.body2, { g: G.ear }); }
    }
    if (P.head === 4) {
      B.E(0, 1, -1.6, 6.2, 5.8, 1.6, M.body2, { k: 0.8, g: G.ear });
      B.E(0, 0.6, -1.0, 3.2, 3.6, 1.2, M.belly, { k: 0.2, g: G.ear });
      for (const sd of [1, -1]) B.E(sd * 3.6, 2.8, -0.9, 1.0, 1.1, 0.6, M.dark, { k: 0, g: G.ear });   // "óculos"
    }
    B.E(0, 0, 0, hw, 3.8, 4.6, M.body, { k: 1.4, g: G.head });
    const snL = (P.head === 1 ? 5.4 : 3) * (h.snout || 1);
    B.E(0, -0.8, 3 + snL * 0.4, hw * 0.78, 2.3, snL, M.body, { k: 1.2, g: G.head });
    B.E(0, -2.1, 2.4 + snL * 0.3, hw * 0.65, 0.9, snL * 0.9, M.belly, { k: 0.8, g: G.head });
    for (const sd of [1, -1]) B.E(sd * 1.2, 0.9, 3 + snL * 1.05, 0.35, 0.35, 0.3, M.dark, { k: 0, g: G.head });
    if (P.head === 0) {                                                      // papo e cristinha
      B.E(0, -4.0, 2.2, 1.0, 2.6, 2.6, M.mark, { k: 0.6, g: G.ear });
      for (let i = 0; i < 3; i++) spike(B, 0, 3.2 - i * 0.5, 1.4 - i * 1.6, 0, 5.4 - i * 0.7, 0.6 - i * 1.7, 0.8, M.mark, { g: G.head });
    }
    if (P.head === 1) for (const sd of [1, -1]) for (let i = 0; i < 4; i++) B.C(sd * hw * 0.66, -1.9, 3.4 + i * 1.3, sd * hw * 0.7, -3.0, 3.6 + i * 1.3, 0.4, 0.1, M.claw, { k: 0, g: G.head });   // dentes
    if (P.head === 3) {
      for (const sd of [1, -1]) spike(B, sd * 2.3, 2.8, 0.8, sd * 3.6, 8.2, 2.6, 1.3, M.horn, { g: G.head });
      spike(B, 0, 0.8, 3 + snL * 0.9, 0, 4.2, 4 + snL * 0.9, 1.0, M.horn, { g: G.head });
    }
    const eyeY = P.head === 1 ? 2.8 : 0.8;
    if (P.head === 1) for (const sd of [1, -1]) B.E(sd * 2.4, 2.6, 0.6, 1.5, 1.4, 1.5, M.body, { k: 0.8, g: G.head });
    const slit = P.head === 1 || P.head === 4;
    B.headEyes(0, 0, 0, hw, 3.8, 4.6, P.head === 1 ? 32 : 38, eyeY, eyePattern(slit ? 'slit' : 'normal', s, pal[M.glow].ramp[4], slit ? packRgba(226, 196, 58, 255) : 0));
    if (P.head === 1) B.mouth(0, -1.7, 3 + snL * 0.95, mouthPattern('teeth', s), 0.4);
    else if (P.head !== 4) B.mouth(0, -1.9, 3 + snL * 0.95, mouthPattern(P.head === 3 ? 'fangs' : P.head === 2 ? 'open' : 'smile', s), 0.45);
    if (P.head === 4) B.mouth(0, -2.6, 3 + snL * 0.9, () => pat(['.R.', '.R.', 'R.R'], { R }), 0.4);
    headSpecial(B, el);
    B.pop();
  }

  // ---------------- parte especial (define o elemento) ----------------
  // Água "Vela Aquática": vela alta de água no dorso (com raios de espuma) e bolha na cauda.
  // Eletricidade "Espinhos Condutores": fileira de espinhos de metal com pontas elétricas, faíscas no rosto.
  // Fogo "Chifres de Magma": chifres de rocha vulcânica com pontas em chamas, brasas nas costas, chama na cauda.
  // Terra "Placas de Granito": placas altas de granito alternadas no dorso, com musgo.
  function headSpecial(B, el) {
    switch (el) {
      case 'fire':
        for (const sd of [1, -1]) {
          B.limb([[sd * 2.2, 2.4, -0.6], [sd * 4.0, 5.4, -2.0], [sd * 4.6, 8.6, -2.4]], 1.4, 0.5, M.magma, { k: 0.4, g: G.deco });
          flame(B, sd * 4.6, 7.6, -2.4, 3.6, 1.1, { lean: sd * 0.4, back: 0.4 });
          ember(B, sd * 3.2, 4.2, -1.0, 0.6);
        }
        break;
      case 'electric': for (const sd of [1, -1]) spark(B, sd * 4.6, -0.6, 2.4, 1.3); break;
      default: break;
    }
  }
  function back(B, el, bk) {
    B.push(bk.o, 0, bk.pitch || 0, 0, bk.k || 1);
    switch (el) {
      case 'water': waterSail(B, 0, -0.4, -0.6, 8.0, 10.0, { ribs: 5, th: 0.6 }); break;
      case 'electric':
        for (let i = 0; i < 5; i++) {
          const z = 3.6 - i * 1.9, h = 4.6 - Math.abs(i - 2) * 0.8;
          spike(B, 0, -0.4, z, 0, h, z - 0.8, 1.0, M.steel);
          B.E(0, h + 0.2, z - 0.8, 0.75, 0.75, 0.75, M.spark, { k: 0, g: G.deco });
        }
        bolt(B, 0.4, 2.0, -1.0, 4.4, 1);
        break;
      case 'fire': for (const [x, y, z] of [[1.6, 0.4, 1.8], [-1.4, 0.6, -0.6], [1.0, 0.5, -3.0]]) ember(B, x, y, z, 1.2); break;
      default:
        for (let i = 0; i < 5; i++) {
          const z = 3.8 - i * 2.0, h = 4.2 - Math.abs(i - 2) * 0.7, sd = i % 2 ? 1 : -1;
          rockPlate(B, sd * 0.7, h * 0.6, z, 0.9, h, 1.8, [0, 0, sd * 16], i % 2 ? M.stone : M.rock);
        }
        moss(B, 0.2, 1.6, 0.4, 1.3);
        break;
    }
    B.pop();
  }

  function reptile(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    EL = mon.element;
    const st = gaitState(pose, GAIT[P.body] || {});
    // os braços, a cabeça e o enfeite das costas entram com o corpo (no quadrúpede, dentro do corpo andando)
    (BASES[P.body] || baseLagarto)(B, mon, pose, P, st, (K) => {
      if (K.arms) for (const sd of [1, -1]) arm(B, P, sd, sd > 0 ? G.armL : G.armR, K.arms.at(sd), K.arms.k, pose);
      head(B, P, K.head, mon.element, pal);
      back(B, mon.element, K.back);
    });
    return B;
  }

  const SCALE = [0.98, 0.98, 0.95, 0.92, 0.92];
  Models.register('reptile', {
    build: reptile,
    gait: (mon) => GAIT[mon.parts.body] || null,
    scale: (mon) => SCALE[mon.parts.body] || 0.98,
    yaw: (mon) => (mon.parts.body === 2 || mon.parts.body === 4 ? { front: 26, side: 90, back: 154 } : null),
    hovers: () => false,
    slithers: (mon) => mon.parts.body === 2,   // Corpo de Serpente: rasteja como a Dama das Águas (onda em 4 quadros)
  });
})();
