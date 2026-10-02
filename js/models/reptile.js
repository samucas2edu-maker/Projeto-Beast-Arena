'use strict';
// =============================================================
// RÉPTEIS — 5 bases: Lagarto, Tartaruga, Serpente, Crocodilo,
// Dinossauro (bípede). Cabeça = focinho/mandíbula/gola/chifres/capuz;
// braços = patas dianteiras; pernas = patas traseiras e cauda.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, pat, R, builder, spike, rockPlate, quadLegs, flame, bolt,
    flameFan, ember, bubble, waterSail, zigSpike, spark, rockCluster, moss, v3, ik2, handTarget, casting } = Models.kit;
  let EL = 'water';   // elemento do monstro em montagem (para a ponta da cauda)

  // ---------------- peças compartilhadas ----------------
  // braços: 0 garras curtas · 1 patas escamosas (placas) · 2 braços espinhosos · 3 garras largas · 4 membros atarracados
  const legRof = (P) => (P.arms === 4 ? 2.3 : P.arms === 1 ? 1.9 : 1.55);
  function frontLeg(B, P, sd, g, hip, foot, lift, k, splay) {
    const legR = legRof(P) * k;
    const [x, y, z] = hip, fz = foot, xo = x * splay;
    const footY = P.arms === 4 ? 1.3 * k : 1.2 * k;
    B.C(x * 0.9, y, z, xo, footY + lift, fz + 0.6 * k, legR, legR * 0.9, M.body, { k: 1.0, g });
    if (P.arms === 4) B.E(xo, 0.9 * k + lift, fz + 0.8 * k, legR * 1.15, 1.0 * k, legR * 1.15, M.dark, { k: 0.5, g });
    else B.E(xo, 0.9 * k + lift, fz + 1 * k, legR * 1.15, 0.9 * k, legR * 1.3, M.body, { k: 0.6, g });
    if (P.arms === 1) for (const t of [0.15, 0.55]) rockPlate(B, lerp(x * 0.9, xo, t) + sd * 1.0 * k, lerp(y, footY, t) + 0.8, lerp(z, fz, t), 1.8 * k, 1.1 * k, 1.8 * k, [0, 0, sd * 40], M.body2);
    const cl = (P.arms === 3 ? 3.2 : P.arms === 4 ? 0.6 : 1) * k;
    if (P.arms !== 4) for (const d of [-0.75, 0, 0.75]) B.C(xo + d * k, 0.7 * k + lift, fz + 2.1 * k, xo + d * 1.4 * k, 0.2 + lift, fz + 2.1 * k + cl, (P.arms === 3 ? 0.7 : 0.4) * k, 0.12, M.claw, { k: 0, g });
    if (P.arms === 2) for (let i = 0; i < 3; i++) spike(B, lerp(x * 0.9, xo, 0.1 + i * 0.25), lerp(y, footY, 0.1 + i * 0.25) + 0.4, z - 0.4, lerp(x * 0.9, xo, 0.1 + i * 0.25) + sd * 3.8 * k, lerp(y, footY, 0.1 + i * 0.25) + 2.6 * k, z - 2.4 * k, 1.0 * k, M.horn, { g });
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
  function hindLeg(B, P, sd, g, hip, foot, lift, k, splay) {
    const th = hindTh(P) * k;
    const [x, y, z] = hip, xo = x * splay;
    B.E(x * 0.95, y + 1.6 * k, z, 2.2 * th, 2.6 * th, 2.6 * th, M.body, { k: 1.4, g: G.body });
    B.C(x, y, z + 0.3, xo, 1.2 * k + lift, foot + 0.8 * k, 1.5 * th, 1.3 * k, M.body, { k: 0.9, g });
    B.E(xo, 0.9 * k + lift, foot + 1.4 * k, 1.6 * k * (P.legs === 3 ? 1.2 : 1), 0.9 * k, 1.8 * k, P.legs === 3 ? M.dark : M.body, { k: 0.6, g });
    if (P.legs === 3) for (const d of [-0.7, 0, 0.7]) B.C(xo + d * k, 0.7 * k + lift, foot + 2.6 * k, xo + d * 1.3 * k, 0.2 + lift, foot + 4.0 * k, 0.5 * k, 0.12, M.claw, { k: 0, g });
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

  // quadrúpede baixo (lagarto e crocodilo)
  function quadBody(B, P, pose, d) {
    const by = d.by, sw = (pose.walk || 0), sway = sw * 1.1;
    if (P.legs === 4) B.T(0, 1.6 * d.k, d.hz + 2, 5.2 * d.k, 1.8 * d.k, M.body, { k: 1, g: G.tail });
    quadLegs({ fx: d.fx, fz: d.fz, hx: d.hx, hz: d.hz, stride: 2 * d.k }, pose, (x, z0, fz, fy, g, sd, front) => {
      if (front) frontLeg(B, P, sd, g, [x, by - 0.4, z0], fz, fy, d.k, d.splay);
      else if (P.legs !== 4) hindLeg(B, P, sd, g, [x, by - 1.8, z0], fz, fy, d.k, d.splay);
    });
    if (P.legs !== 4) {
      const tz = d.tz;
      tail(B, P, [[0, by, tz], [sway, by - 1.4, tz - d.tl * 0.5], [sway * 2, 1.6, tz - d.tl]], d.tr, 1.0, d.k);
    }
  }

  // ---------------- bases ----------------
  function baseLagarto(B, mon, pose, P) {
    const s = B.s, lean = (pose.atk || 0) * 1.8, bob = -Math.abs(pose.walk || 0) * 0.25;
    const bw = 5.4, bh = 3.8, bl = 5.6, by = 4.4 + bob;
    B.E(0, by, -1, bw, bh, bl, M.body, { g: G.body, mat2: M.mark, pat: (x, y) => Math.abs(x / s) < 1.1 && y > (by + bh * 0.62) * s });
    B.E(0, by - 1.2, 0.6, bw * 0.72, bh * 0.55, bl * 0.72, M.belly, { k: 1.1, g: G.body });
    quadBody(B, P, pose, { by, fx: bw * 0.72, fz: 2.8, hx: bw * 0.74, hz: -3.6, splay: 1.25, k: 1.1, tz: -bl + 0.6, tl: 6.5, tr: 2.6 });
    return {
      head: { c: [0, by + 4.2, bl + 0.4 + lean], k: 1.35 },
      back: { o: [0, by + bh, -1], k: 1 },
    };
  }

  function baseTartaruga(B, mon, pose, P) {
    const s = B.s, lean = (pose.atk || 0) * 1.4, bob = pose.walk ? 0.2 : 0;
    const by = 4.6 + bob, sw = pose.walk || 0;
    B.E(0, by + 1.4, -0.6, 6.6, 4.8, 7.2, M.shell, { k: 0.5, g: G.deco, mat2: M.shellLine, pat: shellPat(s, -0.6) });
    B.T(0, by - 1.0, -0.6, 6.5, 0.9, M.belly, { k: 0.4, g: G.deco });
    B.E(0, by - 1.7, -0.4, 5.6, 1.5, 6.4, M.belly, { k: 0.8, g: G.body });
    B.C(0, by - 0.6, 5.0, 0, by + 0.2, 6.6 + lean, 1.9, 1.7, M.body, { k: 1.0, g: G.body });   // pescoço
    const tuck = P.legs === 4;   // "Corpo Enrolado": recolhida no casco
    quadLegs({ fx: 5.0, fz: 3.6, hx: 5.0, hz: -4.2, stride: 1.4 }, pose, (x, z0, fz, fy, g, sd, front) => {
      if (tuck) { B.E(x * 1.05, by - 1.8, z0, 1.4, 1.0, 1.4, M.body, { k: 0.6, g }); return; }
      if (front) frontLeg(B, P, sd, g, [x, by - 1.2, z0], fz, fy, 0.9, 1.12);
      else hindLeg(B, P, sd, g, [x, by - 2.0, z0], fz, fy, 0.85, 1.1);
    });
    if (!tuck) tail(B, P, [[0, by - 1.4, -6.6], [sw, 1.6, -9.2]], 1.3, 0.5, 0.7);
    return {
      head: { c: [0, by + 1.6, 8.0 + lean], k: 1.2 },
      back: { o: [0, by + 6.1, -0.8], k: 0.9 },
    };
  }

  // Serpente (v0.28): uma naja de verdade. O corpo fica enrolado no chão numa espiral (as voltas de fora embaixo, as de
  // dentro subindo por cima delas, cada volta com o seu contorno), com manchas escuras no lombo; de dentro da espiral o
  // pescoço sobe em S, de ventre claro, e a cabeça olha para a frente. A ponta da cauda sai da volta de fora. Andar: a
  // espiral gira um pouco e o pescoço balança; golpe: o bote (o pescoço estica para a frente e para baixo); preparação: o
  // pescoço recua e empina.
  function baseSerpente(B, mon, pose, P) {
    const s = B.s, a = pose.atk || 0, lunge = Math.max(0, a), rear = Math.max(0, -a), w = pose.walk || 0;
    const thick = P.legs === 0 ? 1.16 : 1, turns = P.legs === 4 ? 1.8 : 1.3, cz = -1.2;
    const N = P.legs === 4 ? 20 : 16, coil = [];
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const ang = (t - 1) * turns * Math.PI * 2 + w * 0.3 * (1 - t);
      const R = lerp(P.legs === 4 ? 7.6 : 7.0, 2.5, Math.pow(t, 0.85));
      const r = lerp(0.45, 1.95, Math.pow(t, 0.55)) * thick;
      coil.push({ x: Math.sin(ang) * R, y: r * 0.92 + Math.max(0, t - 0.4) * (P.legs === 4 ? 5.2 : 3.6), z: cz + Math.cos(ang) * R, r });
    }
    // manchas escuras no lombo (só por cima: de lado continua a cor do corpo)
    const blot = (x, y, z) => y > 1.5 * s && Math.sin(x * 1.7 / s + 0.4) * Math.sin(z * 1.6 / s + 1.1) > 0.36;
    for (let i = 0; i < N - 1; i++) {
      const p = coil[i], q = coil[i + 1];
      B.C(p.x, p.y, p.z, q.x, q.y, q.z, p.r, q.r, M.body, { k: 0.55, g: G.seg + (Math.floor(i / 5) % 4), mat2: M.body2, pat: blot });
    }
    // pescoço em S saindo da espiral, de ventre claro na frente
    const c0 = coil[N - 1], sway = w * 0.7;
    const neck = [[c0.x, c0.y, c0.z], [sway * 0.5, c0.y + 3.4 + rear * 0.4, c0.z + 0.9 + lunge * 1.4 - rear * 0.5],
      [sway, c0.y + 6.6 + rear * 0.9 - lunge * 1.4, c0.z + 0.1 + lunge * 3.0 - rear * 1.4], [sway * 0.4, c0.y + 9.0 + rear * 1.3 - lunge * 2.8, c0.z + 1.3 + lunge * 4.6 - rear * 1.8]];
    B.limb(neck, 1.95 * thick, 1.45 * thick, M.body, { k: 0.9, g: G.body });
    for (let i = 0; i < neck.length - 1; i++) {
      const p = neck[i], q = neck[i + 1], r0 = lerp(1.95, 1.45, i / 3) * thick;
      B.C(p[0], p[1], p[2] + r0 * 0.5, q[0], q[1], q[2] + r0 * 0.45, r0 * 0.66, r0 * 0.6, M.belly, { k: 0.5, g: G.body });
    }
    // ponta da cauda: as variações da parte de pernas/cauda (anéis, clava, espinhos, perninhas, volta a mais)
    const t0 = coil[0], t1 = coil[1];
    if (P.legs === 0) for (const i of [2, 4, 6]) { const p = coil[i]; B.E(p.x, p.y, p.z, p.r * 1.12, p.r * 1.12, p.r * 0.5, M.mark, { k: 0.2, g: G.tail, rot: [Math.atan2(coil[i + 1].x - p.x, coil[i + 1].z - p.z) * 180 / Math.PI, 0, 0] }); }
    if (P.legs === 1) {
      B.E(t0.x, t0.y + 0.6, t0.z, 1.7, 1.5, 1.7, M.horn, { k: 0.4, g: G.tail });
      for (const [dx, dy, dz] of [[1, 0.2, 0], [-1, 0.2, 0], [0, 1, 0], [0, 0.2, 1]]) spike(B, t0.x + dx * 1.3, t0.y + 0.6 + dy * 1.3, t0.z + dz * 1.3, t0.x + dx * 2.6, t0.y + 0.6 + dy * 2.6, t0.z + dz * 2.6, 0.55, M.horn, { g: G.tail });
    }
    if (P.legs === 2) for (let i = 3; i < N - 3; i += 2) { const p = coil[i]; spike(B, p.x, p.y + p.r * 0.7, p.z, p.x * 1.05, p.y + p.r + 1.8, p.z, 0.55 + p.r * 0.18, M.horn, { g: G.tail }); }
    if (P.legs === 3) for (const sd of [1, -1]) hindLeg(B, P, sd, sd > 0 ? G.hl : G.hr, [sd * 3.6, 2.6, cz + 1.6], cz + 2.2 + sd * w * 1.2, 0, 0.72, 1.18);
    tailTip(B, [t0.x + (t0.x - t1.x) * 0.3, t0.y + 0.2, t0.z + (t0.z - t1.z) * 0.3], 0.75);
    const top = neck[3];
    return {
      head: { c: [top[0], top[1] + 1.4, top[2] + 1.5], k: 0.92 },
      arms: { at: (sd) => [neck[1][0] + sd * 1.7, neck[1][1] + 0.9, neck[1][2] + 1.5], k: 0.9 },
      back: { o: [neck[2][0], neck[2][1] - 0.2, neck[2][2] - 1.2], pitch: -78, k: 0.62 },
    };
  }

  function baseCrocodilo(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 2, bob = pose.walk ? 0.2 : 0;
    const bw = 5.8, bh = 3.2, bl = 6.8, by = 3.6 + bob;
    B.E(0, by, -1.2, bw, bh, bl, M.body, { g: G.body });
    B.E(0, by - 1.0, 0, bw * 0.8, bh * 0.5, bl * 0.8, M.belly, { k: 1.0, g: G.body });
    for (let i = 0; i < 5; i++) for (const sd of [1, -1]) B.E(sd * 1.7, by + bh * 0.9, 3.4 - i * 2.3, 0.9, 0.6, 0.9, M.mark, { k: 0.4, g: G.body });
    quadBody(B, P, pose, { by: by + 0.6, fx: bw * 0.78, fz: 3.4, hx: bw * 0.8, hz: -4.2, splay: 1.35, k: 0.9, tz: -bl + 1, tl: 8, tr: 2.8 });
    return {
      head: { c: [0, by + 2.0, bl + 1.0 + lean], k: 1.25, snout: 1.15 },
      back: { o: [0, by + bh + 0.3, -1.8], k: 1.05 },
    };
  }

  function baseDinossauro(B, mon, pose, P) {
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
    return {
      head: { c: [0, by + 5.8, 5.4 + lean], k: 1.4 },
      arms: { at: (sd) => [sd * 3.0, by + 1.6, 3.6 + lean * 0.4], k: 0.85 },
      back: { o: [0, by + 4.0, -1.6], pitch: 15, k: 1 },
    };
  }

  const BASES = [baseLagarto, baseTartaruga, baseSerpente, baseCrocodilo, baseDinossauro];

  // ---------------- cabeça ----------------
  // 0 lagarto (papo colorido + cristinha) · 1 crocodilo (focinho longo com dentes) · 2 gola de babados ·
  // 3 chifruda (três chifres) · 4 capuz de naja (capuz com "óculos")
  function head(B, P, h, el, pal) {
    const s = B.s;
    B.push(h.c, 0, 0, 0, h.k);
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
    const K = (BASES[P.body] || baseLagarto)(B, mon, pose, P);
    if (K.arms) for (const sd of [1, -1]) arm(B, P, sd, sd > 0 ? G.armL : G.armR, K.arms.at(sd), K.arms.k, pose);
    head(B, P, K.head, mon.element, pal);
    back(B, mon.element, K.back);
    return B;
  }

  const SCALE = [0.98, 0.98, 0.95, 0.92, 0.92];
  Models.register('reptile', {
    build: reptile,
    scale: (mon) => SCALE[mon.parts.body] || 0.98,
    yaw: (mon) => (mon.parts.body === 2 || mon.parts.body === 4 ? { front: 26, side: 90, back: 154 } : null),
    hovers: () => false,
  });
})();
