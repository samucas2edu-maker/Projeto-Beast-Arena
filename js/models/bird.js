'use strict';
// =============================================================
// AVES — 5 bases: Pássaro, Pinguim, Avestruz, Águia, Beija-flor.
// Cabeça = bico/rosto; braços = asas; pernas = pernas e cauda.
// =============================================================
(() => {
  const { M, G, eyePattern, builder, spike, flame, drop, bolt, rockPlate,
    flameFan, ember, bubble, zigSpike, spark, rockCluster, moss, featherWing, headSteady, v3 } = Models.kit;

  // ---------------- bases ----------------
  function basePassaro(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.6;
    const legH = P.legs === 1 ? 7 : 3.6;
    const by = legH + 5 + (-Math.abs(pose.walk || 0) * 0.4);
    const bw = 5, bh = 5.2, bd = 4.8;
    B.E(0, by, 0, bw, bh, bd, M.body, { g: G.body });
    B.E(0, by - 0.8, 2.2, bw * 0.7, bh * 0.72, bd * 0.6, M.belly, { k: 1.2, g: G.body });
    return {
      head: { c: [0, by + bh + 2.8, 1.4 + lean], k: 1.15 },
      wings: { at: (sd) => [sd * bw, by, 0], fly: (sd) => [sd * 3.8, by + 2.2, -0.8], k: 1.35 },
      legs: { hip: (sd) => [sd * 1.8, by - bh * 0.7, 0.4], k: 1 },
      tail: { o: [0, by, -4.6], k: 1 },
      chest: [0, by - 0.4, bd * 0.92],
      hover: 0,
    };
  }

  function basePinguim(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.2, wad = (pose.walk || 0) * 6;
    const legH = P.legs === 1 ? 5 : 1.6;
    const by = legH + 6.6 + (-Math.abs(pose.walk || 0) * 0.3);
    B.E(0, by, 0, 4.8, 6.9, 4.4, M.body, { g: G.body, rot: [0, 0, wad] });
    B.E(0, by - 0.8, 1.9, 3.8, 5.8, 3.0, M.white, { k: 1.4, g: G.body, rot: [0, 0, wad] });
    return {
      head: { c: [0, by + 6.8, 0.8 + lean * 0.6], k: 1.1 },
      wings: { at: (sd) => [sd * 4.4, by + 2.8, -0.2], roll: (sd) => sd * -100, k: 0.78 },
      legs: { hip: (sd) => [sd * 1.8, legH + 1.4, 0.8], k: 1.05 },
      tail: { o: [0, by - 5.4, -3.8], k: 0.7 },
      chest: [0, by + 1.0, 4.0],
      hover: 0,
    };
  }

  function baseAvestruz(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.6;
    const legH = P.legs === 1 ? 8.4 : 6.4;
    const by = legH + 3.4 + (-Math.abs(pose.walk || 0) * 0.5);
    B.E(0, by, -0.6, 5.2, 4.4, 5.4, M.body, { g: G.body });
    B.E(0, by + 1.4, -3.8, 4.4, 3.6, 3.2, M.mark, { k: 1.6, g: G.body });             // plumagem fofa traseira
    B.limb([[0, by + 1.6, 3.4], [0, by + 4.4, 4.4 + lean * 0.5], [0, by + 6.8, 4.2 + lean]], 2.2, 1.7, M.body, { k: 1.0, g: G.head });   // pescoço
    return {
      head: { c: [0, by + 8.8, 4.8 + lean], k: 1.05 },
      wings: { at: (sd) => [sd * 4.6, by + 0.8, -0.4], k: 0.82 },
      legs: { hip: (sd) => [sd * 2.3, by - 2.4, 0.2], k: 1.4, thigh: true },
      tail: { o: [0, by + 2.4, -6.0], k: 0.9 },
      chest: [0, by + 0.6, 4.4],
      hover: 0,
    };
  }

  function baseAguia(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.8;
    const legH = P.legs === 1 ? 5.6 : 3.4;
    const by = legH + 5.4 + (-Math.abs(pose.walk || 0) * 0.4);
    B.E(0, by, -0.4, 5.2, 5.4, 6.4, M.body, { g: G.body, rot: [0, 42, 0] });           // corpo quase horizontal
    B.E(0, by + 1.2, 3.2, 4.2, 4.4, 2.8, M.belly, { k: 1.4, g: G.body });              // peito largo
    for (let i = 0; i < 7; i++) {                                                       // colar de penas
      const a = (i / 6 - 0.5) * Math.PI * 1.1;
      B.C(Math.sin(a) * 3.2, by + 4.6, 3.6 + Math.cos(a) * 1.2, Math.sin(a) * 4.4, by + 2.4, 3.4 + Math.cos(a) * 1.8, 1.0, 0.2, M.mark, { k: 0.5, g: G.body });
    }
    return {
      head: { c: [0, by + 7.0, 4.8 + lean], k: 1.2, eyes: 'angry' },
      wings: { at: (sd) => [sd * 4.4, by + 2.6, -1.2], roll: (sd) => sd * 30, fly: (sd) => [sd * 3.4, by + 3.4, -0.4], k: 1.6 },
      legs: { hip: (sd) => [sd * 2.2, by - 4.0, 0.6], k: 1.25, thigh: true },
      tail: { o: [0, by - 1.8, -6.0], pitch: 22, k: 1.5 },
      chest: [0, by + 1.2, 5.6],
      hover: 0,
    };
  }

  function baseBeijaFlor(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.6, wig = pose.fly ? pose.flap || 0 : pose.walk || 0;
    const hov = 7 + Math.abs(wig) * 0.8;
    const by = hov + 5;
    B.E(0, by, 0, 3.2, 4.6, 3.0, M.body, { g: G.body, rot: [0, -28, 0] });            // corpo fino inclinado
    B.E(0, by - 0.4, 1.2, 2.3, 3.4, 1.6, M.belly, { k: 1.0, g: G.body, rot: [0, -28, 0] });
    return {
      head: { c: [0, by + 5.6, 1.8 + lean], k: 1.1, beak: 1.5 },
      wings: { at: (sd) => [sd * 2.4, by + 2.8, -1.6], roll: (sd) => sd * (62 + wig * sd * 22), fly: (sd) => [sd * 1.7, by + 2.6, -0.6], k: 1.7 },
      legs: { hip: (sd) => [sd * 1.1, by - 4.0, 0.6], k: 0.7, tucked: true },
      tail: { o: [0, by - 4.4, -2.2], pitch: 48, k: 0.85 },
      chest: [0, by - 0.2, 2.6],
      hover: hov,
    };
  }

  const BASES = [basePassaro, basePinguim, baseAvestruz, baseAguia, baseBeijaFlor];

  // ---------------- partes ----------------
  // cabeça: 0 bico curto (bochechas rosadas, topete) · 1 bico adunco (sobrancelha brava) · 2 bico longo (plumas finas para trás) ·
  //         3 crista grande · 4 coruja (disco facial, tufos)
  function head(B, P, h, el, pal) {
    const s = B.s;
    B.push(h.c, 0, 0, 0, h.k);
    B.E(0, 0, 0, 4.4, 4.2, 4.2, M.body, { k: 1.4, g: G.head });
    if (P.head === 4) {
      B.E(0, -0.2, 2.6, 3.6, 3.3, 1.9, M.belly, { k: 0.8, g: G.head });
      for (const sd of [1, -1]) spike(B, sd * 2.8, 3, -0.4, sd * 4.4, 7.0, -1.2, 1.3, M.body, { g: G.ear });
    }
    if (P.head === 3) for (let i = -2; i <= 2; i++) B.E(i * 1.1, 5.6 - Math.abs(i) * 0.9, -1.8 - Math.abs(i) * 0.4, 0.8, 3.2, 1.3, M.mark, { k: 0.6, g: G.ear, rot: [0, 0, i * 16] });
    if (P.head === 0) {
      for (const sd of [1, -1]) B.E(sd * 3.2, -1.4, 2.4, 1.1, 0.8, 0.6, M.pink, { k: 0, g: G.head });
      B.C(0, 3.8, -0.2, 0.6, 6.0, 0.6, 0.9, 0.3, M.mark, { k: 0.4, g: G.ear });
    }
    if (P.head === 1) for (const sd of [1, -1]) spike(B, sd * 1.6, 2.2, 3.0, sd * 3.8, 3.4, -0.6, 0.9, M.dark, { g: G.head });
    if (P.head === 2) for (const sd of [1, -1]) B.limb([[sd * 0.8, 2.8, -2.0], [sd * 1.4, 3.8, -5.2], [sd * 1.8, 3.0, -8.0]], 0.5, 0.2, M.mark, { k: 0.3, g: G.ear });
    const bk = h.beak || 1, bz = (z) => 3.6 + (z - 3.6) * bk;
    switch (P.head) {
      case 1: B.C(0, -0.4, 3.6, 0, -1.3, bz(6.0), 1.45, 0.6, M.beak, { k: 0.3, g: G.head }); B.C(0, -1.3, bz(6.0), 0, -3.2, bz(5.6), 0.6, 0.18, M.beak, { k: 0.3, g: G.head }); break;
      case 2: B.C(0, -0.6, 3.6, 0, -1.6, bz(10.4), 1.1, 0.3, M.beak, { k: 0.3, g: G.head }); break;
      case 4: B.C(0, -0.8, 3.8, 0, -1.8, bz(5), 0.8, 0.2, M.beak, { k: 0.3, g: G.head }); break;
      default: B.C(0, -0.5, 3.6, 0, -1.1, bz(5.8), 1.3, 0.3, M.beak, { k: 0.3, g: G.head }); break;
    }
    const style = P.head === 4 ? 'big' : P.head === 1 ? 'angry' : h.eyes || 'normal';
    B.headEyes(0, 0, 0, 4.4, 4.2, 4.2, P.head === 4 ? 24 : 32, 0.2, eyePattern(style, s, pal[M.glow].ramp[4], 0));
    headSpecial(B, el);
    B.pop();
  }

  // asas: 0 pequenas · 1 largas · 2 asas-lâmina (fio de metal) · 3 plumadas (penas soltas) · 4 de rapina (grandes, erguidas)
  // Em voo (pose.wing, de quem voa: Pássaro, Águia e Beija-flor) cada uma vira uma asa articulada (Models.kit.featherWing):
  // gira no ombro, desce esticada com as primárias em leque e sobe dobrada no cotovelo e no punho. O beija-flor bate na
  // horizontal (a asa varre para a frente e para trás, quase sem subir), como os de verdade parados no ar.
  const FLY_WING = [
    { L: [1.5, 2.0, 1.4], p1: 2.6, p2: 4.2, n1: 4, n2: 3, w: 1.2, r: 1.0, fan: 70 },                          // pequenas
    { L: [1.9, 2.5, 1.7], p1: 3.2, p2: 6.0, n1: 5, n2: 5, w: 1.5, r: 1.2, fan: 78, nTip: 5, hand: true },     // largas
    { L: [2.2, 3.0, 2.6], p1: 5.0, p2: 3.2, n1: 4, n2: 4, w: 1.1, r: 1.0, fan: 40, th: 0.7 },                 // lâmina
    { L: [1.9, 2.5, 1.7], p1: 3.4, p2: 5.4, n1: 7, n2: 6, w: 1.1, r: 1.1, fan: 92, alt: true },               // plumadas
    { L: [2.3, 3.1, 2.1], p1: 4.4, p2: 6.6, n1: 6, n2: 6, w: 1.6, r: 1.3, fan: 72, nTip: 6 },                 // rapina
  ];
  function flyWings(B, P, Wk, pose, el) {
    const a0 = pose.wing, W = FLY_WING[P.arms] || FLY_WING[1];
    const a = P.body === 4 ? Object.assign({}, a0, { up: 26 + a0.flap * 6, sweep: 8 - a0.flap * 46, fold: 0.12, lag: a0.lag * 0.4 }) : a0;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.wingL : G.wingR;
      B.push(Wk.fly(sd), 0, 0, 0, Wk.k || 1);
      const k = featherWing(B, sd, [0, 0, 0], a, Object.assign({}, W, {
        g, mat: P.arms === 2 ? M.body : M.body2, feather: M.body2, feather2: W.alt ? M.mark : null, tipMat: M.mark, under: M.belly,
        handMat: W.hand ? M.mark : null,
      }));
      if (P.arms === 2) {                                                   // fio de metal na borda da frente
        const e = v3.add(k.tip, v3.mul(k.d3, 2.6));
        B.C(k.el[0], k.el[1], k.el[2], k.wr[0], k.wr[1], k.wr[2], 0.55, 0.7, M.steel, { k: 0, g });
        B.C(k.wr[0], k.wr[1], k.wr[2], e[0], e[1], e[2], 0.7, 0.12, M.steel, { k: 0, g });
      }
      wingSpecial(B, el, v3.add(k.tip, v3.mul(k.d3, W.p1 * 0.6)), sd, g);
      B.pop();
    }
  }
  function wings(B, P, Wk, pose, el) {
    if (pose.wing && Wk.fly) { flyWings(B, P, Wk, pose, el); return; }
    const flap = pose.walk ? pose.walk * 10 : 0;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.wingL : G.wingR;
      B.push(Wk.at(sd), 0, 0, Wk.roll ? Wk.roll(sd) : 0, Wk.k || 1);
      let tip;
      switch (P.arms) {
        case 0: B.E(sd * 0.2, 0.4, -0.4, 1.1, 3.4, 2.8, M.body2, { k: 0.6, g, rot: [0, 0, sd * (12 + flap)] }); tip = [sd * 0.8, -2.4, -1.0]; break;
        case 1:
          B.E(sd * 3.6, 2.2, -0.8, 1.0, 3.6, 4.8, M.body2, { k: 0.8, g, rot: [0, 0, sd * (-62 - flap)] });
          B.E(sd * 6.6, 3.8, -1, 0.7, 2.2, 3.6, M.mark, { k: 0.5, g, rot: [0, 0, sd * (-66 - flap)] });
          tip = [sd * 8.4, 4.6, -1.2];
          break;
        case 2:
          B.C(0, 1.2, -0.6, sd * 6.8, -3.6, -2.8, 2.4, 0.2, M.body2, { k: 0.6, g });
          B.C(sd * 2.6, -0.4, -1.6, sd * 6.8, -3.6, -2.8, 0.85, 0.12, M.steel, { k: 0, g });
          tip = [sd * 6.8, -3.6, -2.8];
          break;
        case 3:
          for (let i = 0; i < 4; i++) B.E(sd * (1.4 + i * 0.8), 1.8 - i * 1.5, -0.4 - i * 0.6, 0.8, 3.4, 1.8, i % 2 ? M.mark : M.body2, { k: 0.4, g, rot: [0, 0, sd * (22 + i * 14 + flap)] });
          tip = [sd * 4.6, -4.2, -2.4];
          break;
        default:
          B.E(sd * 2.8, 4.6, -1.4, 1.0, 5.8, 3.8, M.body2, { k: 0.8, g, rot: [sd * 10, 0, sd * (-24 - flap)] });
          B.C(sd * 3.8, 9.2, -1.8, sd * 4.8, 10.8, -2.2, 1.2, 0.3, M.mark, { k: 0.4, g });
          tip = [sd * 4.8, 10.8, -2.2];
          break;
      }
      wingSpecial(B, el, tip, sd, g);
      B.pop();
    }
  }

  // pernas: 0 garras de rapina (calças de penas, garras escuras grandes) · 1 pernas longas · 2 cauda em leque ·
  //         3 patas palmadas (pés grandes) · 4 cauda de fita
  function legs(B, P, L, pose) {
    const sw = pose.walk || 0;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.fl : G.fr;
      const [hx, hy, hz] = L.hip(sd);
      const lift = L.tucked ? 0 : Math.max(0, sd * sw) * 0.8;
      const fx = hx * 1.05;
      const fz = hz + 0.4 + (L.tucked ? 0.8 : sd * sw * 1.6);
      const footY = L.tucked ? hy - 2.6 * L.k : lift;
      const ay = footY + 0.8;                                            // tornozelo
      const kx = hx, ky = lerp(hy, ay, 0.45), kz = hz + 1.0 * L.k;         // joelho
      const th = (P.legs === 0 ? 0.95 : P.legs === 1 ? 0.55 : 0.62) * L.k;
      if (L.thigh || P.legs === 0) B.E(hx, hy + 0.6, hz, (P.legs === 0 ? 2.2 : 1.9), (P.legs === 0 ? 2.6 : 2.4), 2.0, P.legs === 0 ? M.body2 : M.body, { k: 1.2, g: G.body });
      B.C(hx, hy, hz, kx, ky, kz, th * 1.1, th, M.beak, { k: 0.5, g });
      B.C(kx, ky, kz, fx, ay, fz, th, th * 0.85, M.beak, { k: 0.4, g });
      const tk = Math.min(1.2, L.k);
      if (P.legs === 0) for (const d of [-0.9, 0, 0.9]) B.C(fx + d * 0.6 * tk, ay, fz, fx + d * 1.2 * tk, footY + 0.2, fz + 2.6 * tk, 0.6 * tk, 0.15, M.dark, { k: 0, g });
      else if (P.legs === 3) B.E(fx, footY + 0.5, fz + 1.3 * tk, 2.3 * tk, 0.5, 2.5 * tk, M.beak, { k: 0.3, g });
      else for (const d of [-0.9, 0, 0.9]) B.C(fx, ay - 0.2, fz, fx + d * tk, footY + 0.3, fz + 1.7 * tk, 0.35 * tk, 0.2, M.beak, { k: 0, g });
    }
  }

  function tail(B, P, T, el) {
    B.push(T.o, 0, (T.pitch || 0) + (T.flick || 0), 0, T.k || 1);
    let tip;
    if (P.legs === 2) {
      for (let i = -2; i <= 2; i++) B.E(i * 2.4, 4 + (2 - Math.abs(i)) * 1.4, 0, 1.3, 4.4, 0.6, i % 2 ? M.body2 : M.mark, { k: 0.6, g: G.tail, rot: [0, 0, -i * 16] });
      for (let i = -2; i <= 2; i++) B.E(i * 2.9, 6.4 + (2 - Math.abs(i)) * 1.7, -0.3, 0.7, 0.7, 0.3, M.white, { k: 0, g: G.tail });
      tip = [0, 9.8, -0.4];
    } else if (P.legs === 4) {
      for (const sd of [1, -1]) B.limb([[sd * 1, -1, 1.0], [sd * 2.6, -3, -2.4], [sd * 4, -6, -4.6], [sd * 4.8, -8.6, -5.4]], 0.9, 0.5, M.mark, { k: 0.6, g: G.tail });
      tip = [0, -1.0, -2.0];
    } else {
      B.E(0, -0.4, 0, 2.4, 1.0, 3.6, M.mark, { k: 0.8, g: G.tail, rot: [0, 30, 0] });
      tip = [0, 0.4, -2.8];
    }
    tailSpecial(B, el, tip);
    B.pop();
  }

  // ---------------- parte especial (define o elemento) ----------------
  // Água "Plumas Gotejantes": plumas d'água caídas da cabeça terminando em gotas; gotas nas pontas das asas e na cauda.
  // Eletricidade "Crista Relampejante": crista de raios na cabeça, pontas das asas eletrizadas, cauda com faíscas.
  // Fogo "Penas de Brasa": crista de chamas, pontas das asas em brasa e cauda de fogo.
  // Terra "Plumagem de Pedra": peitoral de placas de pedra, crista de pedras e placas nas asas.
  function headSpecial(B, el) {
    switch (el) {
      case 'water':
        for (const sd of [1, -1]) {
          B.limb([[sd * 1.0, 3.6, -1.0], [sd * 2.6, 5.2, -3.4], [sd * 3.8, 3.0, -5.4], [sd * 4.2, 0.2, -5.8]], 1.0, 0.5, M.water, { k: 0.4, g: G.deco });
          drop(B, sd * 4.2, -1.6, -5.8, 1.1);
        }
        break;
      case 'electric': bolt(B, 1.0, 3.2, -0.8, 7.4, 1, G.deco, 1.1); bolt(B, -1.0, 3.0, -1.4, 6.2, -1, G.deco, 1.0); break;
      case 'fire': flameFan(B, 0, 3.4, -0.8, 1.35, 3, { h: 3.8, back: 1.0 }); break;
      default: rockCluster(B, 0, 3.4, -0.6, 1.4, 3, { sz: 0.8, spread: 0.9 }); moss(B, 0, 5.4, -0.6, 1.2); break;
    }
  }
  function wingSpecial(B, el, tip, sd, g) {
    const [x, y, z] = tip;
    switch (el) {
      case 'fire': flame(B, x, y - 1.0, z, 4.0, 1.3, { lean: sd * 0.8, back: 0.6, g }); break;
      case 'water': drop(B, x, y - 1.6, z, 1.2, g); break;
      case 'electric': zigSpike(B, x, y, z, x + sd * 2.6, y + 3.2, z - 0.6, 0.9, { g }); break;
      default: rockPlate(B, x * 0.85, y * 0.85, z, 1.4, 1.2, 1.6, [20, 0, sd * 30], M.stone); break;
    }
  }
  function tailSpecial(B, el, tip) {
    const [x, y, z] = tip;
    switch (el) {
      case 'fire': flameFan(B, x, y - 0.6, z - 0.6, 1.3, 3, { h: 3.4, back: 1.6 }); break;
      case 'electric': spark(B, x, y + 1.4, z - 1.2, 1.8); break;
      case 'water': bubble(B, x, y + 1.6, z - 1.4, 1.4); break;
      default: break;
    }
  }
  function chestSpecial(B, el, c) {
    if (!c) return;
    const [x, y, z] = c;
    if (el === 'earth') {
      rockPlate(B, x, y + 1.2, z, 2.6, 1.3, 1.0, [10, 0, 0], M.rock);
      for (const sd of [1, -1]) rockPlate(B, x + sd * 1.8, y - 1.0, z - 0.4, 1.6, 1.2, 0.9, [10, sd * 20, sd * 15], M.stone);
    } else if (el === 'fire') ember(B, x, y, z, 1.3);
    else if (el === 'electric') spark(B, x, y + 0.4, z + 0.4, 1.4);
  }

  function bird(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const K = (BASES[P.body] || basePassaro)(B, mon, pose, P);
    if (pose.fly) K.legs.tucked = true;                                  // no ar: pernas recolhidas
    if (pose.wing) {
      // em voo: a cabeça compensa o corpo que sobe e desce (fica mais parada) e a cauda abre e fecha no ritmo
      K.head.c = [K.head.c[0], K.head.c[1] + headSteady(pose), K.head.c[2]];
      K.tail.flick = pose.wing.bob * 7;
    }
    tail(B, P, K.tail, mon.element);
    wings(B, P, K.wings, pose, mon.element);
    legs(B, P, K.legs, pose);
    head(B, P, K.head, mon.element, pal);
    chestSpecial(B, mon.element, K.chest);
    B.hover = K.hover;
    return B;
  }

  const SCALE = [1.02, 1.0, 0.92, 1.0, 1.0];
  Models.register('bird', {
    build: bird,
    scale: (mon) => SCALE[mon.parts.body] || 1.02,
    yaw: () => ({ front: 26, side: 90, back: 154 }),
    hovers: (mon) => mon.parts.body === 4,
    // voam: Pássaro, Águia e Beija-flor (Pinguim e Avestruz andam)
    flies: (mon) => mon.parts.body === 0 || mon.parts.body === 3 || mon.parts.body === 4,
  });
})();
