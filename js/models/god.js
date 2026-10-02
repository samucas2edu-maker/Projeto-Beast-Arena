'use strict';
// =============================================================
// DEUSES — 5 bases (v0.28), cada uma num jeito de ser divino:
//  Corpo Divino = anjo guerreiro (couraça e saiote de placas de ouro; atrás, um leque de asas de lâminas de luz);
//  Corpo de Colosso = titã caído: armadura escura enorme com o núcleo aceso, ombreiras com espinhos de osso e asas de
//    membrana abertas;
//  Corpo Seráfico = ofanim, o anjo bíblico: um olho gigante de pálpebras de ouro dentro de anéis que giram, cheios de
//    olhinhos, com seis asas em volta;
//  Árvore Sagrada = ente (Treant): tronco-torso de casca, rosto com barba de musgo, galhada com a copa, braços de galho
//    e raízes;
//  Corpo Estelar = anjo caído das estrelas: corpete de céu noturno, asas rasgadas do vazio e planetinhas em volta.
// Cabeça = coroa solar, máscara divina (elmo de ouro com viseira em T e asas), três faces, auréola, olhar onisciente;
// braços = braços múltiplos, mãos de luz, asas seráficas (voa), braços dourados (com a espada de luz), mãos sábias
// (mangas largas e cajado); pernas = base flutuante, lótus sagrada, túnica esvoaçante, pernas titânicas, cauda de cometa.
// Golpe e conjuração com as mãos (Models.kit.handTarget/shoulderAt/ik2).
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, spike, bolt, flameRing, bubble, spark, rockCluster, featherWing, membraneWing,
    headSteady, wingGlide, v3, ik2, handTarget, shoulderAt, casting, clawsAlong, rot3, mulv, pat } = Models.kit;
  const DEG = Math.PI / 180;

  const barkPat = (s) => (x, y, z) => Math.sin(x * 2.6 / s + Math.sin(y * 0.9 / s) * 1.4) > 0.55;
  const starPat = (s) => (x, y, z) => Math.sin(x * 3.1 / s + 1.3) * Math.sin(y * 2.9 / s + 0.4) * Math.sin(z * 3.3 / s + 2.1) > 0.62;
  // asas que não batem (enfeite das bases): meio abertas e erguidas
  const DEMON_WING = { ph: -1, up: 40, fold: 0.42, sweep: -16, lag: -6, aoa: 10, bob: 0, pitch: 0, flap: 0 };
  const FALLEN_WING = { ph: -1, up: 34, fold: 0.22, sweep: -14, lag: -4, aoa: 8, bob: 0, pitch: 0, flap: 0 };

  // lâmina achatada (pena de luz, espada, crista do elmo): da raiz p na direção d, comprimento len, meia largura w e meia
  // espessura th; nrm = normal aproximada do plano da lâmina
  function blade(B, p, d, len, w, th, mat, g, nrm, k) {
    d = v3.norm(d);
    const n0 = nrm || [0, 0, 1];
    let n = v3.sub(n0, v3.mul(d, v3.dot(n0, d)));
    n = v3.len(n) > 1e-6 ? v3.norm(n) : v3.norm(v3.cross(d, [0.3, 1, 0.2]));
    const c = v3.add(p, v3.mul(d, len * 0.5));
    B.E(c[0], c[1], c[2], len * 0.5, w, th, mat, { k: k != null ? k : 0.3, g, axes: [d, v3.cross(n, d), n] });
  }

  // ---------------- bases ----------------
  // Corpo Divino: leque de asas de lâminas brancas (três por lado), das costas para os lados e para cima; abrem no golpe e
  // sobem na preparação
  function lightWings(B, ty, lean, pose) {
    const a = pose.atk || 0, open = a > 0 ? a * 8 : 0, lift = (a < 0 ? -a * 10 : 0) + (pose.walk || 0) * 4;
    for (const sd of [1, -1]) {
      const root = [sd * 1.6, ty + 3.8, -1.8 + lean * 0.2];
      [[54, 8.4, 1.15], [30, 9.6, 1.2], [8, 8.2, 1.1]].forEach(([ang, len, w], i) => {
        const r = (ang + lift - open * (i - 1) * 0.6) * DEG;
        blade(B, v3.add(root, [sd * 0.4 * i, -0.7 * i, -0.15 * i]), [sd * Math.cos(r), Math.sin(r), -0.22], len, w, 0.34, M.white, G.seg + i, [0, 0.15, 1]);
      });
    }
  }
  function baseDivino(B, P, ty, lean, pose) {
    const z = lean * 0.3;
    B.E(0, ty + 2.5, z, 2.9, 2.7, 2.1, M.metal, { g: G.body });                                             // couraça de ouro
    B.E(0, ty + 2.2, 1.6 + z, 1.6, 1.6, 0.7, M.metal, { k: 0.6, g: G.body });                                // peito em relevo
    B.E(0, ty + 3.5, 1.95 + z, 0.6, 0.6, 0.4, M.core, { k: 0, g: G.deco });                                  // gema
    B.E(0, ty + 0.3, 0, 2.1, 1.7, 1.7, M.white, { k: 1.2, g: G.body });                                      // cintura de pano
    B.T(0, ty - 0.5, 0, 2.05, 0.42, M.metal, { k: 0.2, g: G.deco });                                          // cinto
    for (const sd of [1, -1]) {
      B.E(sd * 3.0, ty + 3.9, z, 1.6, 1.15, 1.6, M.metal, { k: 0.4, g: G.deco });                            // ombreira em duas placas
      B.E(sd * 3.35, ty + 3.05, z + 0.1, 1.3, 0.8, 1.35, M.metal, { k: 0.3, g: G.deco });
      B.X(sd * 1.1, ty - 1.8, 1.25, 0.95, 1.3, 0.3, 0.22, M.metal, { k: 0.2, g: G.deco, rot: [sd * 10, 0, sd * 8] });   // placas do saiote
    }
    if (P.arms !== 2) lightWings(B, ty, lean, pose);
    B.C(0, ty + 4.2, z, 0, ty + 5.4, 0.2 + z, 0.95, 0.85, M.skin, { k: 0.6, g: G.body });                   // pescoço
    return { head: { c: [0, ty + 7.3, 0.4 + lean * 0.4], k: 0.95, hair: M.white }, sh: (sd) => [sd * 3.2, ty + 3.4, z],
      rest: (sd) => [sd * 4.3, ty - 1.2, 1.4], L: [2.8, 2.6], armK: 1, wing: (sd) => [sd * 1.5, ty + 4.6, -2.2],
      lower: { y: ty - 1.0, r: 2.2, mat: M.white } };
  }
  function baseColosso(B, P, ty, lean) {
    const z = lean * 0.3;
    B.X(0, ty + 2.4, z, 4.5, 3.4, 3.0, 1.8, M.void, { k: 1, g: G.body });                                   // couraça escura
    B.E(0, ty + 2.6, 2.3 + z, 2.8, 2.2, 1.0, M.void, { k: 0.6, g: G.body });                                // peitoral
    B.E(0, ty + 2.8, 3.05 + z, 0.95, 1.15, 0.5, M.core, { k: 0, g: G.deco });                              // núcleo aceso
    for (const [dx, dy] of [[2.0, 1.4], [-1.8, 1.7], [1.6, -1.5], [-2.1, -1.1]])                              // rachaduras de luz
      B.C(dx * 0.35, ty + 2.8 + dy * 0.35, 3.0 + z, dx, ty + 2.8 + dy, 2.6 + z, 0.3, 0.12, M.core, { k: 0, g: G.deco });
    B.E(0, ty - 0.5, 0, 3.2, 2.1, 2.3, M.skin, { k: 1.2, g: G.body });                                       // ventre
    B.T(0, ty - 1.3, 0, 3.3, 0.6, M.void, { k: 0.2, g: G.deco });                                             // cinturão
    for (const sd of [1, -1]) {
      B.E(sd * 5.0, ty + 4.2, z, 2.6, 2.0, 2.6, M.void, { k: 0.8, g: G.deco });                              // ombreiras enormes
      for (let i = 0; i < 3; i++) spike(B, sd * (4.4 + i * 1.0), ty + 5.6 - i * 0.5, z - 0.4 - i * 0.7, sd * (5.0 + i * 1.9), ty + 9.2 - i * 1.5, z - 1.6 - i * 0.9, 0.85, M.bone, { g: G.deco });
      if (P.arms !== 2) membraneWing(B, sd, [sd * 2.6, ty + 5.0, -2.6], DEMON_WING, { g: sd > 0 ? G.wingL : G.wingR, L: [3.4, 4.0],
        fingers: [6.0, 5.2, 4.0], spread: 84, r: 0.8, mr: 0.8, sag: 0.38, mat: M.dark, skin: M.void, thumb: M.bone });
    }
    return { head: { c: [0, ty + 6.6, 0.8 + lean * 0.4], k: 0.9, hair: null }, sh: (sd) => [sd * 5.0, ty + 3.4, z],
      rest: (sd) => [sd * 6.0, ty - 2.0, 1.8], L: [3.4, 3.2], armK: 1.25, wing: (sd) => [sd * 2.4, ty + 5.2, -2.6],
      lower: { y: ty - 2.0, r: 3.2, mat: M.void } };
  }
  // ofanim: o olho é o corpo (pisca: a íris some e fica a linha da pálpebra); dois anéis de ouro cruzados, com olhinhos,
  // giram em volta (cada pose gira um pouco) e seis asas abrem atrás
  function baseSerafico(B, P, ty, lean, pose) {
    const spin = (pose.walk || 0) * 16 + (pose.atk || 0) * 14 + (pose.wing && pose.wing.ph >= 0 ? pose.wing.ph * 60 : 0);
    const oc = [0, ty + 3.6, lean * 0.3];
    B.E(oc[0], oc[1], oc[2], 3.6, 3.6, 3.6, M.white, { g: G.body });
    if (pose.blink) B.X(oc[0], oc[1], oc[2] + 3.4, 2.4, 0.3, 0.4, 0.1, M.dark, { k: 0, g: G.deco });
    else {
      B.E(oc[0], oc[1], oc[2] + 2.9, 2.1, 2.1, 0.9, M.acc, { k: 0, g: G.deco });                            // íris
      B.E(oc[0], oc[1], oc[2] + 3.55, 1.0, 1.25, 0.45, M.dark, { k: 0, g: G.deco });                        // pupila
      B.E(oc[0] - 0.7, oc[1] + 0.75, oc[2] + 3.75, 0.38, 0.38, 0.22, M.white, { k: 0, g: G.deco });        // brilho
    }
    const RINGS = [[6.2, [44 + spin, 90, 0]], [6.2, [-44 + spin * 0.7, 90, 0]]];
    RINGS.forEach(([R, rot], ri) => {
      B.T(oc[0], oc[1], oc[2], R, 0.55, M.metal, { k: 0, g: G.seg + ri, rot });
      const Rm = rot3(rot[0], rot[1], rot[2]);
      for (let i = 0; i < 3; i++) {                                                                            // olhinhos nos anéis
        const a = (i / 3 + 0.08 + ri * 0.17) * Math.PI * 2, p = mulv(Rm, [Math.cos(a) * R, 0, Math.sin(a) * R]);
        const e = v3.add(oc, p), q = v3.add(e, v3.mul(v3.norm(v3.add(v3.norm(p), [0, 0, 1.2])), 0.6));
        B.E(e[0], e[1], e[2], 0.85, 0.85, 0.85, M.white, { k: 0, g: G.seg + 2 + ri });
        B.E(q[0], q[1], q[2], 0.42, 0.42, 0.42, M.dark, { k: 0, g: G.seg + 2 + ri });
      }
    });
    if (P.arms !== 2) for (const sd of [1, -1]) {                                                              // seis asas
      [[52, 6.4], [10, 7.2], [-34, 5.8]].forEach(([ang, len], j) => {
        const a0 = (ang + (pose.walk || 0) * 5 - (pose.atk || 0) * 6) * DEG;
        const root = [oc[0] + sd * Math.cos(a0) * 2.8, oc[1] + Math.sin(a0) * 2.8, oc[2] - 2.4];
        for (let f = 0; f < 3; f++) {
          const fa = a0 + (f - 1) * 0.3;
          blade(B, root, [sd * Math.cos(fa), Math.sin(fa), -0.2], len - Math.abs(f - 1) * 1.2, 1.0, 0.32, M.white, G.seg + 6 + ((j * 3 + f) % 4));
        }
      });
    }
    return { head: { c: oc, k: 1, kind: 'orb', r: 3.6 }, sh: (sd) => [sd * 3.8, ty + 2.2, 0.8], rest: (sd) => [sd * 5.8, ty + 0.4, 2.4],
      L: [2.2, 2.2], armK: 0.9, wing: (sd) => [sd * 2.6, ty + 4.8, -2.6], lower: { y: ty + 0.4, r: 2.0, mat: M.metal } };
  }
  // Árvore Sagrada: um ente (Treant), a árvore que anda. Tronco de casca grossa como torso (fino na cintura, largo no
  // peito), curvado para a frente, com nós de madeira, musgo e um galhinho brotando em cada ombro; a cabeça é o alto do
  // tronco, com a testa de casca pesada, o nariz de nó, os olhos acesos e a barba de musgo; no alto e atrás da cabeça, um
  // cabelo de folhas, e dela sobe a galhada (dois galhos com tufos de folhas, flores e frutos de luz nas pontas); os
  // braços são galhos nodosos com dedos de graveto e, do pé do tronco, saem raízes (penduradas quando flutua). As folhas
  // balançam no passo.
  function baseArvore(B, P, ty, lean, pose) {
    const s = B.s, w = pose.walk || 0, sw = w * 0.5 + lean * 0.4, z = lean * 0.5;
    const bark = { mat2: M.dark, pat: barkPat(s) }, sx = (y) => sw * (y - 5) * 0.14;
    B.C(0, ty - 3.6, -0.3, 0, ty + 3.0, 0.2 + z, 2.3, 3.2, M.wood, Object.assign({ k: 1.2, g: G.body }, bark));          // tronco-torso
    for (const sd of [1, -1]) {
      B.E(sd * 3.2, ty + 3.0, z * 0.8, 1.9, 1.7, 1.9, M.wood, Object.assign({ k: 1.0, g: G.body }, bark));                 // ombros (nós)
      B.E(sd * 3.4, ty + 4.4, z * 0.8 - 0.2, 1.5, 0.55, 1.5, M.moss, { k: 0.4, g: G.deco });                              // musgo
      B.limb([[sd * 3.8, ty + 3.8, -0.4], [sd * 5.0, ty + 5.4, -0.8]], 0.4, 0.2, M.wood, { k: 0.3, g: G.deco });          // galhinho brotando
      B.E(sd * 5.2 + sx(5.8), ty + 5.8, -0.8, 0.9, 0.6, 0.9, M.leaf, { k: 0.3, g: G.deco });
    }
    const hz = 1.0 + z;                                                                                                   // cabeça um pouco à frente (curvado)
    B.E(0, ty + 6.0, hz, 2.6, 2.9, 2.4, M.wood, Object.assign({ k: 1.4, g: G.body }, bark));                              // cabeça
    B.E(0, ty + 7.1, hz + 1.7, 2.7, 0.75, 1.0, M.wood, { k: 0.3, g: G.head });                                           // testa de casca
    B.C(0, ty + 6.6, hz + 2.2, 0, ty + 5.3, hz + 3.3, 0.6, 0.42, M.wood, { k: 0.2, g: G.head });                         // nariz de nó
    for (const [x, len] of [[-1.5, 1.8], [-0.75, 2.6], [0, 3.1], [0.75, 2.6], [1.5, 1.8]])                                // barba de musgo
      B.C(x, ty + 4.6, hz + 1.7, x * 1.1 + sw * 0.3, ty + 4.5 - len, hz + 2.1 - z * 0.2, 0.7, 0.2, M.moss, { k: 0.5, g: G.deco });
    // cabelo de folhas no alto e atrás da cabeça (cada tufo um grupo: linhas entre eles) e a galhada com tufos nas pontas
    B.E(sx(9.4), ty + 9.4, hz - 1.4, 3.0, 1.7, 2.6, M.leaf, { k: 0.8, g: G.seg });
    B.E(sx(8.2), ty + 8.2, hz - 3.0, 2.8, 2.2, 1.8, M.leaf, { k: 0.8, g: G.seg + 1 });
    for (const sd of [1, -1]) {
      B.limb([[sd * 1.4, ty + 8.0, hz - 1.0], [sd * 2.8 + sx(10.4), ty + 10.4, hz - 1.6], [sd * 4.0 + sx(12.4), ty + 12.4, hz - 2.0]], 0.7, 0.3, M.wood, { k: 0.5, g: G.body });
      B.limb([[sd * 2.6 + sx(10.0), ty + 10.0, hz - 1.6], [sd * 1.8 + sx(12.2), ty + 12.2, hz - 2.2]], 0.4, 0.2, M.wood, { k: 0.3, g: G.body });
      B.E(sd * 4.2 + sx(12.6), ty + 12.6, hz - 2.0, 2.3, 1.8, 2.0, M.leaf, { k: 0.8, g: G.seg + 2 });
      B.E(sd * 1.8 + sx(12.6), ty + 12.6, hz - 2.4, 1.7, 1.5, 1.7, M.leaf, { k: 0.8, g: G.seg + (sd > 0 ? 0 : 1) });
    }
    for (const [x, y, zz] of [[-4.6, 13.4, -1.0], [3.4, 13.2, -1.0], [1.4, 9.8, 0.6], [-5.2, 6.0, -1.8]])
      B.E(x + sx(y), ty + y, hz + zz, 0.65, 0.65, 0.65, M.pink, { k: 0, g: G.deco });                                       // flores
    for (const [x, y, zz] of [[4.4, 11.6, -0.6], [-3.6, 11.8, -0.8], [-1.4, 9.6, 0.4]])
      B.E(x + sx(y), ty + y, hz + zz, 0.6, 0.75, 0.6, M.holy, { k: 0, g: G.deco });                                         // frutos de luz
    // raízes no pé do tronco (penduradas quando flutua solto; a lótus, a túnica e as pernas titânicas cobrem)
    if (P.legs === 0 || P.legs === 4) for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4, cx = Math.sin(a), cz = Math.cos(a), ww = w * (i % 2 ? 0.4 : -0.4);
      B.limb([[cx * 1.6, ty - 3.2, cz * 1.5 - 0.3], [cx * 2.8 + ww, ty - 4.6, cz * 2.6 - 0.3], [cx * 3.2 + ww * 1.6, ty - 6.4, cz * 3.0 - 0.3]], 0.75, 0.2, M.wood, { k: 0.5, g: G.tail });
    }
    return { head: { c: [0, ty + 6.0, hz + 0.85], k: 0.9, kind: 'tree', r: 2.4, top: [sx(10.6), ty + 10.6, hz - 1.4] },
      sh: (sd) => [sd * 3.6, ty + 3.0, z * 0.8], rest: (sd) => [sd * 5.4, ty - 1.4, 1.6], L: [3.0, 2.8], armK: 1.05, wood: true,
      wing: (sd) => [sd * 1.6, ty + 3.2, -2.4], lower: { y: ty - 3.6, r: 2.6, mat: M.wood } };
  }
  function baseEstelar(B, P, ty, lean) {
    const s = B.s, z = lean * 0.3;
    B.E(0, ty + 2.4, z, 2.6, 2.8, 2.0, M.void, { g: G.body, mat2: M.holy, pat: starPat(s) });                // corpete de céu noturno
    B.E(0, ty + 0.1, 0, 2.0, 1.7, 1.7, M.void, { k: 1.4, g: G.body, mat2: M.holy, pat: starPat(s) });
    B.E(0, ty + 3.9, 1.0 + z, 1.6, 0.9, 1.0, M.skin, { k: 0.6, g: G.body });                                  // colo
    for (const sd of [1, -1]) {
      B.E(sd * 2.8, ty + 3.8, z - 0.2, 1.5, 1.15, 1.5, M.void, { k: 0.6, g: G.deco });                       // ombros
      spike(B, sd * 2.4, ty + 4.6, z - 0.9, sd * 3.4, ty + 7.8, z - 1.9, 0.85, M.void, { g: G.deco });       // gola alta
      spike(B, sd * 3.2, ty + 4.2, z - 0.6, sd * 4.8, ty + 6.4, z - 1.4, 0.7, M.void, { g: G.deco });
      // asas rasgadas do vazio (enfeite)
      if (P.arms !== 2) membraneWing(B, sd, [sd * 2.2, ty + 4.8, -2.2], FALLEN_WING, { g: sd > 0 ? G.wingL : G.wingR, L: [3.4, 4.2],
        fingers: [7.4, 6.4, 5.2, 3.8], spread: 100, r: 0.66, mr: 0.76, sag: 0.6, mat: M.dark, skin: M.void });
    }
    B.E(0, ty + 2.6, 2.05 + z, 0.3, 1.5, 0.3, M.holy, { k: 0, g: G.deco });                                  // estrela no peito
    B.E(0, ty + 2.6, 2.05 + z, 1.5, 0.3, 0.3, M.holy, { k: 0, g: G.deco });
    for (const [x, y, zz, r] of [[-7.4, 6.6, -1.2, 0.95], [7.6, -1.4, -0.8, 1.15], [-6.0, -3.6, 1.4, 0.75]]) B.E(x, ty + y, zz, r, r, r, M.acc, { k: 0, g: G.deco });   // planetinhas
    return { head: { c: [0, ty + 6.9, 0.4 + lean * 0.4], k: 0.98, hair: M.void }, sh: (sd) => [sd * 3.0, ty + 3.4, z], rest: (sd) => [sd * 4.2, ty - 1.2, 1.4],
      L: [2.6, 2.4], armK: 0.95, wing: (sd) => [sd * 1.4, ty + 4.4, -2.2], lower: { y: ty - 1.1, r: 2.3, mat: M.void } };
  }
  const BASES = [baseDivino, baseColosso, baseSerafico, baseArvore, baseEstelar];

  // ---------------- cabeça ----------------
  // 0 coroa solar · 1 máscara divina (elmo de ouro: máscara com viseira em T e asas no elmo) · 2 três faces ·
  // 3 auréola · 4 olhar onisciente (o terceiro olho na testa, os outros fechados)
  function faceFeatures(B, P, s, pal, x, y, z, rr, tree) {
    const glowC = pal[M.glow].ramp[4];
    switch (P.head) {
      case 1:
        B.E(x, y, z - rr * 0.35, rr * 0.95, rr * 1.0, rr * 0.75, M.metal, { k: 0.3, g: G.head });
        B.X(x, y + rr * 0.12, z + rr * 0.42, rr * 0.7, rr * 0.17, 0.32, 0.1, M.dark, { k: 0, g: G.deco });
        B.X(x, y - rr * 0.28, z + rr * 0.42, rr * 0.17, rr * 0.48, 0.32, 0.1, M.dark, { k: 0, g: G.deco });
        for (const sd of [1, -1]) B.eye(x + sd * rr * 0.36, y + rr * 0.12, z + rr * 0.56, sd * 0.1, 0, 1, () => pat(['GG'], { G: glowC }), 0.2);
        break;
      case 2: case 4:
        B.headEyes(x, y, z - rr * 0.95, rr, rr, rr, 26, -rr * 0.12, eyePattern('closed', s, 0, 0));
        if (P.head === 4) B.eye(x, y + rr * 0.55, z + rr * 0.05, 0, 0.3, 1, eyePattern('big', 1.3, 0, 0));
        B.mouth(x, y - rr * 0.6, z, mouthPattern('smile', s), 0.5);
        break;
      default:
        B.headEyes(x, y, z - rr * 0.95, rr, rr, rr, 26, -rr * 0.08, tree ? eyePattern('glow', s, pal[M.holy].ramp[4], 0) : eyePattern('normal', s, 0, 0));
        B.mouth(x, y - rr * 0.6, z, mouthPattern(tree ? 'smile' : 'cat', s), 0.5);
    }
  }
  function head(B, P, h, el, pal) {
    const s = B.s;
    if (h.kind) { headOther(B, P, h, el, pal); return; }
    B.push(h.c, 0, 0, 0, h.k);
    if (h.hair != null && P.head !== 1) {                                                                     // cabelo comprido
      B.E(0, 0.7, -1.0, 3.6, 3.8, 3.2, h.hair, { k: 1.0, g: G.ear });
      B.C(0, -0.4, -2.0, 0, -6.4, -3.0, 2.9, 1.3, h.hair, { k: 1.0, g: G.ear });
      for (const sd of [1, -1]) B.C(sd * 2.7, 0.6, 0.7, sd * 3.0, -3.6, -0.1, 1.0, 0.5, h.hair, { k: 0.8, g: G.ear });
      B.E(0, 2.5, 1.2, 2.9, 1.1, 1.9, h.hair, { k: 0.6, g: G.ear });                                         // franja
    }
    B.E(0, 0, 0, 3.2, 3.4, 3.1, M.skin, { k: 1, g: G.head });
    switch (P.head) {
      case 0: // coroa solar: aro de ouro e raios de sol
        B.T(0, 2.5, -0.2, 2.8, 0.45, M.metal, { k: 0.1, g: G.deco, rot: [0, -8, 0] });
        for (let i = 0; i < 7; i++) { const a = Math.PI * (0.14 + 0.72 * i / 6); spike(B, Math.cos(a) * 2.5, 2.7 + Math.sin(a) * 0.5, -0.4, Math.cos(a) * 4.6, 3.4 + Math.sin(a) * 3.4, -0.9, 0.75, M.metal); }
        break;
      case 1: // máscara divina: elmo de ouro com crista e asas (a máscara e a viseira em faceFeatures)
        B.E(0, 0.5, -0.3, 3.45, 3.6, 3.35, M.metal, { k: 0.4, g: G.ear });
        B.C(0, 3.4, 0.2, 0, 5.2, -2.2, 0.85, 0.25, M.metal, { k: 0.4, g: G.deco });
        for (const sd of [1, -1]) for (let i = 0; i < 3; i++) {
          const a = (58 - i * 22) * DEG;
          blade(B, [sd * 2.9, 1.2 - i * 0.5, -0.9 - i * 0.3], [sd * Math.cos(a) * 0.8, Math.sin(a), -0.55], 4.8 - i * 0.9, 0.8, 0.3, M.white, G.seg + 12 + i, [sd, 0, 0.3]);
        }
        break;
      case 2: // três faces: um rosto de cada lado
        for (const sd of [1, -1]) { B.E(sd * 3.3, -0.2, -0.9, 2.3, 2.7, 2.3, M.skin, { k: 1, g: G.ear }); B.eye(sd * 5.3, 0.2, -0.5, sd, 0.1, 0.4, eyePattern('closed', s, 0, 0)); }
        B.T(0, 2.4, -0.4, 3.0, 0.4, M.metal, { k: 0.1, g: G.deco });
        break;
      case 3: // auréola de luz, flutuando acima da cabeça
        B.T(0, 5.0, -0.6, 2.7, 0.6, M.holy, { k: 0, g: G.deco, rot: [0, 22, 0] });
        break;
      case 4: // olhar onisciente: diadema
        B.T(0, 1.9, 0, 3.1, 0.38, M.metal, { k: 0.1, g: G.deco, rot: [0, 12, 0] });
        break;
    }
    faceFeatures(B, P, s, pal, 0, 0, 3.0, 3.2);
    headSpecial(B, el);
    B.pop();
  }
  // ofanim e árvore: a cabeça é o olho (ou o rosto no tronco); a parte de cabeça enfeita em volta ou no alto da copa
  function headOther(B, P, h, el, pal) {
    const s = B.s, [x, y, z] = h.c, r = h.r, orb = h.kind === 'orb';
    const top = h.top || [x, y + r + 0.4, z];
    if (!orb) faceFeatures(B, P, s, pal, x, y, z + r * 0.6, r, true);
    switch (P.head) {
      case 0: // coroa solar: raios em volta do olho; na árvore, uma coroa no alto da copa
        if (orb) for (let i = 0; i < 8; i++) { const a = Math.PI * (0.08 + 0.84 * i / 7); spike(B, x + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, z - 0.4, x + Math.cos(a) * 5.2, y + Math.sin(a) * 5.2, z - 0.8, 0.6, M.metal); }
        else {
          B.T(top[0], top[1] + 1.0, top[2], 2.4, 0.45, M.metal, { k: 0.1, g: G.deco, rot: [0, -10, 0] });
          for (let i = 0; i < 5; i++) { const a = Math.PI * (0.2 + 0.6 * i / 4); spike(B, top[0] + Math.cos(a) * 2.2, top[1] + 1.2, top[2], top[0] + Math.cos(a) * 3.6, top[1] + 3.6 + Math.sin(a) * 1.2, top[2] - 0.4, 0.6, M.metal); }
        }
        break;
      case 1: // máscara divina: no olho, a viseira de ouro em volta da íris
        if (orb) B.T(x, y, z + r * 0.78, 2.0, 0.42, M.metal, { k: 0, g: G.deco, rot: [0, 90, 0] });
        break;
      case 2: // três faces: um olho fechado de cada lado
        for (const sd of [1, -1]) {
          const ex = x + sd * r * (orb ? 1.0 : 0.95);
          B.E(ex, y + 0.2, z - 0.2, 1.5, 1.8, 1.0, orb ? M.white : M.wood, { k: 0.4, g: G.deco });
          B.eye(ex + sd * 1.0, y + 0.4, z - 0.2, sd, 0, 0.3, eyePattern('closed', s, 0, 0));
        }
        break;
      case 3: // auréola sobre o olho / sobre a copa
        B.T(top[0], top[1] + (orb ? 3.0 : 2.4), top[2] - 0.4, orb ? 2.6 : 2.4, 0.55, M.holy, { k: 0, g: G.deco, rot: [0, 22, 0] });
        break;
      case 4: // olhar onisciente: cílios de ouro no olho; na árvore, o terceiro olho no tronco (faceFeatures)
        if (orb) for (let i = 0; i < 7; i++) { const a = Math.PI * (0.2 + 0.6 * i / 6); spike(B, x + Math.cos(a) * 3.0, y + Math.sin(a) * 3.0 + 0.6, z + 1.6, x + Math.cos(a) * 4.4, y + Math.sin(a) * 4.4 + 0.8, z + 1.2, 0.3, M.dark); }
        break;
    }
    B.push(orb ? [x, y, z] : [top[0], top[1] - 3.2, top[2]], 0, 0, 0, 1);
    headSpecial(B, el);
    B.pop();
  }

  // ---------------- braços ----------------
  // 0 braços múltiplos (dois pares) · 1 mãos de luz (flutuam, sem braço) · 2 asas seráficas (voa; bracinhos) ·
  // 3 braços dourados (manoplas e a espada de luz) · 4 mãos sábias (mangas largas e um cajado). Golpe e conjuração com as mãos.
  const SERAPH_WING = { L: [2.6, 3.2, 2.2], p1: 4.4, p2: 6.6, n1: 7, n2: 6, w: 1.4, r: 1.1, fan: 84, nTip: 4 };
  function arms(B, P, K, pose) {
    const k = K.armK || 1, [L1, L2] = K.L;
    let castAt = null;
    const pairs = P.arms === 0 ? 2 : 1;
    for (let pr = 0; pr < pairs; pr++) for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      const sh0 = K.sh(sd), base = pr ? [sh0[0] * 0.85, sh0[1] - 2.6, sh0[2]] : sh0;
      const sh = pr ? base : shoulderAt(pose, sd, base, 1.2 * k);
      const rest0 = K.rest(sd), rest = pr ? [rest0[0] * 0.9, rest0[1] - 0.6, rest0[2] + 1.6] : rest0;
      const tgt = pr ? [sd * 1.4, base[1] - 0.6, base[2] + 3.0] : handTarget(pose, sd, sh, rest, (L1 + L2) * k * 0.95, { strikeY: -0.2, castY: -0.1 });
      const { el, hand } = ik2(sh, tgt, L1 * k, L2 * k, [sd * 0.7, -0.4, -0.5]);
      if (!pr && sd < 0) castAt = [hand[0] * 0.15, hand[1], hand[2] + 1.6];
      const armMat = K.wood ? M.wood : P.arms === 3 ? M.metal : M.skin, ar = (P.arms === 3 ? 1.15 : 0.9) * k;
      if (P.arms === 1) {                                     // mãos de luz: punho de ouro e a mão acesa, sem braço
        B.T(hand[0], hand[1], hand[2] - 0.6, 0.9 * k, 0.32 * k, M.metal, { k: 0, g, rot: [0, 90, 0] });
        B.E(hand[0], hand[1], hand[2], 1.5 * k, 1.5 * k, 1.5 * k, M.holy, { k: 0, g });
        continue;
      }
      if (P.arms === 4) {                                     // mãos sábias: manga larga
        B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], ar, ar * 1.2, K.wood ? M.wood : M.white, { k: 0.6, g });
        B.C(el[0], el[1], el[2], hand[0], hand[1], hand[2], ar * 1.3, ar * 1.7, K.wood ? M.wood : M.white, { k: 0.5, g });
      } else {
        B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], ar, ar * 0.9, armMat, { k: 0.6, g });
        B.C(el[0], el[1], el[2], hand[0], hand[1], hand[2], ar * 0.9, ar * 0.85, armMat, { k: 0.5, g });
        const bc = v3.mix(el, hand, 0.7);
        if (P.arms !== 3 && !K.wood) B.T(bc[0], bc[1], bc[2], ar * 0.95, 0.3 * k, M.metal, { k: 0, g, rot: [0, 90, 0] });   // bracelete
        if (K.wood) { B.E(el[0], el[1], el[2], ar * 1.25, ar * 1.2, ar * 1.25, M.wood, { k: 0.3, g }); B.E(el[0], el[1] + ar, el[2], 0.9 * k, 0.4 * k, 0.9 * k, M.moss, { k: 0, g: G.deco }); }   // nó do cotovelo
      }
      const hr = (P.arms === 3 ? 1.35 : 1.05) * k;
      B.E(hand[0], hand[1], hand[2], hr, hr, hr, P.arms === 3 ? M.metal : K.wood ? M.wood : M.skin, { k: 0.3, g });
      if (K.wood && P.arms !== 3) clawsAlong(B, el, hand, 3, 1.9 * k, 0.34 * k, M.wood, g, 1.2 * k, 0.3);           // dedos de graveto
      if (P.arms === 3 && sd < 0 && !pr) sword(B, hand, pose, k);
      if (P.arms === 4 && sd > 0) {                           // cajado na mão esquerda
        B.C(hand[0], hand[1] - 5.0, hand[2] + 0.4, hand[0], hand[1] + 4.6, hand[2] - 0.2, 0.35, 0.35, M.metal, { k: 0, g: G.deco });
        B.E(hand[0], hand[1] + 5.4, hand[2] - 0.2, 1.0, 1.0, 1.0, M.core, { k: 0, g: G.deco });
        B.T(hand[0], hand[1] + 5.4, hand[2] - 0.2, 1.3, 0.25, M.metal, { k: 0, g: G.deco, rot: [0, 90, 0] });
      }
    }
    if (P.arms === 2) seraphWings(B, K, pose);
    if (casting(pose) && castAt) B.E(castAt[0], castAt[1], castAt[2], 1.3, 1.3, 1.3, M.holy, { k: 0, g: G.deco });
  }
  // espada de luz (Braços Dourados, na mão da frente): erguida em guarda; no golpe aponta para o alvo e na conjuração sobe
  function sword(B, hand, pose, k) {
    const a = pose && !(pose.ko > 0) ? pose.atk || 0 : 0, guard = [0.25, 1, 0.55];
    const d = v3.norm(a > 0 ? v3.mix(guard, [0.05, -0.1, 1], Math.min(1, a)) : a < 0 ? v3.mix(guard, [0, 1, 0.12], Math.min(1, -a)) : guard);
    let cx = v3.cross(d, [0, 0, 1]);
    if (v3.len(cx) < 0.3) cx = v3.cross(d, [0, 1, 0]);
    cx = v3.norm(cx);
    const cg = v3.add(hand, v3.mul(d, 0.9 * k)), pm = v3.add(hand, v3.mul(d, -1.1 * k));
    B.C(pm[0], pm[1], pm[2], cg[0], cg[1], cg[2], 0.32 * k, 0.32 * k, M.metal, { k: 0, g: G.deco });       // cabo
    B.E(pm[0], pm[1], pm[2], 0.5 * k, 0.5 * k, 0.5 * k, M.core, { k: 0, g: G.deco });                         // pomo
    const c1 = v3.add(cg, v3.mul(cx, 1.4 * k)), c2 = v3.add(cg, v3.mul(cx, -1.4 * k));
    B.C(c1[0], c1[1], c1[2], c2[0], c2[1], c2[2], 0.42 * k, 0.42 * k, M.metal, { k: 0, g: G.deco });       // guarda
    blade(B, cg, d, 6.8 * k, 0.62 * k, 0.42 * k, M.holy, G.seg + 15, [1, 0, 0], 0.1);                        // lâmina de luz
  }
  // Asas Seráficas: asas de penas brancas com as pontas douradas, presas nas costas; giram no ombro no ritmo da batida
  // (pose.wing, Models.kit.featherWing)
  function seraphWings(B, K, pose) {
    const a = pose.wing || wingGlide, k = K.armK;
    for (const sd of [1, -1]) {
      B.push(K.wing(sd), 0, 0, 0, k * 1.45);
      featherWing(B, sd, [0, 0, 0], a, Object.assign({}, SERAPH_WING, { g: sd > 0 ? G.wingL : G.wingR, mat: M.white, feather: M.white, tipMat: M.metal }));
      B.pop();
    }
  }

  // ---------------- pernas ----------------
  function lower(B, P, L, pose, base) {
    const y = L.y, r = L.r, mat = L.mat, w = pose.walk || 0;
    switch (P.legs) {
      case 1: { // lótus sagrada: a flor de lótus flutuando embaixo do deus, que desce para dentro dela: três anéis de pétalas
        //          rosadas de miolo branco (as de fora abertas, quase deitadas, as de dentro em pé), o miolo de ouro, duas folhas
        //          redondas e o brilho divino embaixo; no andar a flor balança de leve
        const s = B.s, ly = base + 0.4, sw = w * 0.25;
        B.C(0, y + 0.6, 0, sw, ly + 1.2, 0, r * 0.95, r * 0.6, mat, { k: 1.2, g: G.tail });                       // o corpo desce na flor
        B.E(sw, ly + 0.6, 0, 2.0, 0.6, 2.0, M.metal, { k: 0.3, g: G.tail });                                      // miolo de ouro
        const heart = (R) => (x, yy, z) => Math.hypot(x / s - sw, z / s) < R;
        //          pétalas: n, raio da base, comprimento, meia largura, inclinação (graus da vertical), giro, miolo branco até
        for (const [n, r0, len, wd, tilt, a0, R, gi] of [[8, 1.3, 4.6, 1.7, 74, 0, 3.0, 0], [8, 1.0, 4.0, 1.45, 50, Math.PI / 8, 2.4, 3], [6, 0.6, 3.0, 1.1, 22, 0, 1.2, 6]]) {
          const t = tilt * DEG;
          for (let i = 0; i < n; i++) {
            const a = a0 + (i / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
            const u = [ca * Math.sin(t), Math.cos(t), sa * Math.sin(t)], side = [-sa, 0, ca], nn = v3.cross(u, side);
            const c = [sw + ca * r0 + u[0] * len * 0.5, ly + u[1] * len * 0.5, sa * r0 + u[2] * len * 0.5];
            B.E(c[0], c[1], c[2], wd, len * 0.5, 0.32, M.pink, { k: 0.3, g: G.seg + gi + (i % 3), axes: [side, u, nn], mat2: M.white, pat: heart(R) });
          }
        }
        for (const sd of [1, -1]) B.E(sd * 3.8 + sw, ly - 0.9, sd * 1.2, 3.3, 0.24, 2.5, M.leaf, { k: 0.2, g: G.deco, rot: [sd * 25, 0, 0] });   // folhas
        B.T(sw, ly - 1.5, 0, 3.6, 0.42, M.holy, { k: 0, g: G.deco });                                            // brilho divino
        B.E(sw, ly - 1.7, 0, 2.2, 0.35, 2.2, M.holy, { k: 0, g: G.deco });
        break;
      }
      case 3: // pernas titânicas: coxa, joelheira e bota de ouro
        for (const sd of [1, -1]) {
          const gg = sd > 0 ? G.fl : G.fr, ph = w * sd;
          B.C(sd * r * 0.6, y + 0.4, 0, sd * r * 0.75, 3.2 + Math.max(0, ph), ph * 1.4, 1.9, 1.6, mat, { k: 0.6, g: gg });
          B.E(sd * r * 0.75, 3.6 + Math.max(0, ph), ph * 1.4 + 0.8, 1.3, 1.2, 1.0, M.metal, { k: 0.3, g: gg });
          B.C(sd * r * 0.75, 3.2 + Math.max(0, ph), ph * 1.4, sd * r * 0.8, 1.1 + Math.max(0, ph), ph * 1.6 + 0.4, 1.6, 1.4, M.metal, { k: 0.5, g: gg });
          B.E(sd * r * 0.8, 0.9 + Math.max(0, ph), ph * 1.6 + 1.0, 1.8, 0.9, 2.3, M.metal, { k: 0.4, g: gg });
        }
        break;
      case 4: // cauda de cometa: o corpo vira uma cauda de luz
        B.limb([[0, y + 0.6, 0], [w * 0.6, y - 2.6, -2.0], [w * 1.2 + 0.6, y - 4.2, -5.4], [w * 1.6 + 1.6, y - 4.4, -8.6]], r * 1.05, 0.5, M.holy, { k: 1.0, g: G.tail });
        for (const [dx, dy, dz] of [[1.6, -3.4, -4.0], [-1.4, -3.0, -6.0], [2.4, -4.6, -7.6]]) spark(B, dx + w, y + dy, dz, 0.8, G.tail);
        break;
      case 2: { // túnica esvoaçante: comprida até perto do chão, com pregas, barra de ouro e a ponta solta
        const hem = 1.5, hr = r * 1.5, hx = w * 0.4;
        B.C(0, y + 0.6, 0, hx, hem, -0.3, r * 0.95, hr, mat, { k: 1.0, g: G.tail });
        for (let i = 0; i < 5; i++) {                                                                           // pregas
          const a = (i / 5) * Math.PI * 2 + 0.6;
          B.C(Math.sin(a) * r * 0.8, y, Math.cos(a) * r * 0.8, Math.sin(a) * hr * 0.98 + hx, hem + 0.2, Math.cos(a) * hr * 0.98 - 0.3, 0.45, 0.6, mat, { k: 0.5, g: G.tail });
        }
        B.T(hx, hem + 0.3, -0.3, hr * 0.97, 0.42, M.metal, { k: 0.2, g: G.deco });
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + w * 0.3, x = Math.sin(a) * hr, z = Math.cos(a) * hr - 0.3;
          spike(B, x + hx, hem + 0.2, z, x * 1.12 + w * (0.8 + (i % 3) * 0.3), 0.2 - (i % 2) * 0.2, z * 1.1 - 0.4, 0.8, mat, { k: 0.6, g: G.tail });
        }
        break;
      }
      default: // base flutuante: o corpo afina e um anel de luz brilha embaixo
        B.C(0, y + 0.6, 0, 0, base + 0.6, 0, r * 1.05, 0.9, mat, { k: 1.2, g: G.tail });
        B.T(0, base - 0.6, 0, 3.6, 0.5, M.holy, { k: 0, g: G.tail });
        B.E(0, base - 0.8, 0, 2.2, 0.4, 2.2, M.holy, { k: 0, g: G.tail });
        break;
    }
  }

  // ---------------- parte especial (define o elemento) ----------------
  // Água "Cálice das Marés": cálice dourado sobre a cabeça transbordando água, anel de marés.
  // Eletricidade "Coroa de Raios": coroa de raios em volta da cabeça.
  // Fogo "Halo Solar": anel de fogo atrás da cabeça, com chamas para fora.
  // Terra "Orbe Terrestre": um pequeno planeta de terra e musgo flutuando ao lado, com anel de pedras.
  function headSpecial(B, el) {
    switch (el) {
      case 'water':
        B.C(0, 4.6, -0.4, 0, 6.4, -0.4, 0.45, 0.45, M.metal, { k: 0, g: G.deco });
        B.C(0, 6.2, -0.4, 0, 8.0, -0.4, 0.8, 2.2, M.metal, { k: 0.3, g: G.deco });
        B.E(0, 8.1, -0.4, 1.9, 0.6, 1.9, M.water, { k: 0.2, g: G.deco });
        for (const sd of [1, -1]) B.limb([[sd * 1.8, 8.0, -0.4], [sd * 3.0, 6.8, -0.2], [sd * 3.4, 4.8, 0.2]], 0.6, 0.3, M.water, { k: 0.2, g: G.deco });
        break;
      case 'electric':
        for (let i = 0; i < 4; i++) { const a = lerp(-0.9, 0.9, i / 3); bolt(B, Math.sin(a) * 3.0, 2.8 + Math.cos(a) * 1.0, -1.0, 5.0 - Math.abs(i - 1.5) * 0.8, i < 2 ? -1 : 1, G.deco, 0.95); }
        break;
      case 'fire':
        B.T(0, 1.0, -3.2, 4.4, 0.55, M.flameCore, { k: 0, g: G.deco, rot: [0, 90, 0] });
        flameRing(B, 0, 1.0, -3.4, 4.6, 10, 0.85, { a0: -Math.PI * 0.92, a1: Math.PI * 0.92, len: 1.9, back: 0.05 });
        break;
      default: break;
    }
  }
  function bodySpecial(B, el, K) {
    const [hx, hy, hz] = K.head.c;
    switch (el) {
      case 'earth': {
        const ox = hx + 8.2, oy = hy - 2.0, oz = hz - 0.6;
        B.E(ox, oy, oz, 2.5, 2.5, 2.5, M.water, { k: 0, g: G.deco, mat2: M.moss, pat: (x, y, z) => Math.sin(x * 1.1) * Math.cos(z * 1.3) + Math.sin(y * 0.9) * 0.6 > 0.2 });
        B.T(ox, oy, oz, 3.8, 0.5, M.rock, { k: 0, g: G.deco, rot: [0, 25, 20] });
        rockCluster(B, ox - 2.8, oy - 1.4, oz, 0.6, 2, { spread: 1.2 });
        break;
      }
      case 'water': B.T(hx, hy - 6.6, hz - 0.6, 6.6, 0.5, M.water, { k: 0, g: G.deco, rot: [0, 0, 10] }); bubble(B, hx + 6.4, hy - 5.6, hz - 0.6, 1.1); break;
      case 'electric': spark(B, hx - 6.4, hy - 3.0, hz, 1.5); spark(B, hx + 6.2, hy - 5.2, hz, 1.2); break;
      default: break;
    }
  }

  function god(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const lean = (pose.atk || 0) * 0.5;
    const bobv = pose.walk ? Math.abs(pose.walk) * 0.6 : 0;
    const base = P.legs === 1 ? 4.4 : P.legs === 3 ? 6.4 : 4;
    const ty = base + 6 + bobv;
    const K = (BASES[P.body] || baseDivino)(B, P, ty, lean, pose);
    if (pose.wing && !K.head.kind) K.head.c = [K.head.c[0], K.head.c[1] + headSteady(pose), K.head.c[2]];   // em voo a cabeça fica mais parada
    lower(B, P, K.lower, pose, base);
    arms(B, P, K, pose);
    head(B, P, K.head, mon.element, pal);
    bodySpecial(B, mon.element, K);
    B.hover = P.legs === 3 ? 0 : 3;
    return B;
  }

  const SCALE = [1.0, 0.9, 0.98, 0.92, 0.98];
  Models.register('god', {
    build: god,
    scale: (mon) => SCALE[mon.parts.body] || 1,
    yaw: () => ({ front: 16, side: 90, back: 164 }),
    hovers: (mon) => mon.parts.legs !== 3,   // só as Pernas Titânicas pisam no chão (a Lótus Sagrada flutua)
    // Asas Seráficas: voa (pousado na lótus, não: as asas ficam abertas, paradas)
    flies: (mon) => mon.parts.arms === 2 && mon.parts.legs !== 1,
  });
})();
