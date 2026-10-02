'use strict';
// =============================================================
// FANTASMAS (flutuam) — 5 bases (v0.28): Lençol, Névoa, Armadura Vazia, Esqueleto, Noiva Fantasma.
// Cada corpo desenha o tronco e diz onde fica o rosto (face: centro, raios e tipo: lençol, névoa, elmo, crânio,
// noiva), os ombros e a cintura, de onde sai a parte de baixo. As partes se encaixam em qualquer corpo:
//  cabeça = o rosto (Máscara Sorridente, Crânio, Cabeça Lanterna = lanterna de abóbora, Capuz Vazio, Olho Único);
//  braços = mãos que golpeiam e conjuram (etéreas, correntes, garras sombrias, braços de névoa, mãos de osso);
//  pernas = a parte de baixo (cauda em espiral, rastro de névoa, nuvem, correntes arrastadas, véu rasgado).
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, spike, flame, drop, bolt, rockPlate, flameFan, ember, bubble, zigSpike, spark,
    rockCluster, moss, pat, K, W, R, v3, ik2, handTarget, shoulderAt, casting, clawsAlong } = Models.kit;

  // ---------------- bases ----------------
  // Lençol: a cúpula é a cabeça e o pano desce abrindo em sino até a barra (a parte de baixo faz a barra)
  function baseLencol(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 0.5, sway = (pose.walk || 0) * 1.0;
    const cy = 11.2 - Math.abs(pose.walk || 0) * 0.4;
    if (P.head !== 2) B.E(0, cy + 1.0, lean * 0.5, 4.8, 5.0, 4.5, M.body, { g: G.body });                    // cúpula
    B.C(0, cy - 0.6, lean * 0.4, sway * 0.4, cy - 6.2, -0.3, 4.4, 6.4, M.body, { k: 2.4, g: G.body });      // sino
    // barra ondulada: as pontas do lençol balançam com o andar
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2, x = Math.sin(a) * 5.9, z = Math.cos(a) * 5.5 - 0.3, len = 1.6 + (i % 2) * 1.1;
      B.C(x + sway * 0.4, cy - 6.0, z, x * 1.08 + sway * (0.7 + (i % 3) * 0.25), cy - 6.0 - len, z * 1.08 - 0.3, 1.7, 0.4, M.body, { k: 0.9, g: G.body });
    }
    for (const sd of [1, -1]) B.E(sd * 4.8, cy - 2.6, 0.2, 1.7, 2.6, 2.2, M.body, { k: 1.6, g: G.body }); // dobras dos braços
    return {
      face: { c: [0, cy + 1.0, lean * 0.5], r: [4.7, 4.9, 4.4], kind: 'sheet' },
      arm: { sh: (sd) => [sd * 4.6, cy - 1.0, 0.8 + lean * 0.4], rest: (sd) => [sd * 7.2, cy + 0.4, 2.6], L: [2.8, 2.6], sleeve: M.body, k: 1 },
      lower: { o: [sway * 0.4, cy - 6.4, -0.3], r: 5.8, k: 1, sheet: true },
      aura: { c: [0, cy - 1, 0], k: 1 }, hover: 3.0,
    };
  }
  // Névoa: um redemoinho de fumaça em volta de um núcleo (o rosto fica nele), fiapos que giram e se desfazem
  function baseNevoa(B, mon, pose) {
    const lean = (pose.atk || 0) * 0.5, ph = (pose.walk || 0) * 0.5;
    const cy = 11.0 - Math.abs(pose.walk || 0) * 0.4;
    B.E(0, cy, lean * 0.5, 4.2, 4.1, 3.9, M.body, { g: G.body });                                            // núcleo
    for (let i = 0; i < 7; i++) {                                                                              // anel de fumaça inclinado
      const a = (i / 7) * Math.PI * 2 + ph, r = 4.4 + (i % 2) * 0.8, sz = 2.0 + ((i * 5) % 3) * 0.45;
      B.E(Math.cos(a) * r, cy - 1.0 + Math.sin(a) * 1.6, Math.sin(a) * r * 0.7 - 0.6, sz, sz * 0.85, sz, M.body, { k: 1.6, g: G.body });
    }
    for (const [x, y, z, r] of [[-1.6, 4.2, -0.6, 2.4], [1.8, 4.6, -0.8, 2.1], [0.2, 5.6, -1.4, 1.8]]) B.E(x, cy + y, z, r, r * 0.9, r, M.body, { k: 1.8, g: G.body });
    // fiapos que giram para trás e somem
    for (const sd of [1, -1]) {
      const p0 = [sd * 4.6, cy + 1.6, -1.2], p1 = [sd * 7.0, cy + 3.6 + sd * ph, -3.0], p2 = [sd * 6.6, cy + 6.2, -4.8], p3 = [sd * 4.8, cy + 6.8 + ph * sd, -5.6];
      B.limb([p0, p1, p2, p3], 1.2, 0.2, M.body, { k: 0.8, g: G.deco });
    }
    return {
      face: { c: [0, cy, lean * 0.5], r: [4.2, 4.1, 3.9], kind: 'mist' },
      arm: { sh: (sd) => [sd * 4.6, cy - 0.6, 0.6 + lean * 0.4], rest: (sd) => [sd * 6.4, cy - 3.0, 2.0], L: [2.4, 2.4], sleeve: M.body, k: 0.95 },
      lower: { o: [0, cy - 3.6, -0.3], r: 4.0, k: 0.95 },
      aura: { c: [0, cy, 0], k: 1.05 }, hover: 3.2,
    };
  }
  // Armadura Vazia: uma armadura que flutua sem ninguém dentro: peitoral, ombreiras com friso, cinto e um tabardo
  // rasgado; o elmo é a cabeça e a luz de dentro vaza pelo pescoço e pelas juntas
  function baseArmadura(B, mon, pose) {
    const lean = (pose.atk || 0) * 0.5, sw = pose.walk || 0;
    const cy = 10.0 - Math.abs(pose.walk || 0) * 0.4;
    B.E(0, cy + 2.0, lean * 0.5, 4.0, 2.9, 2.7, M.steel, { k: 0.6, g: G.body });                            // peitoral, largo nos ombros
    B.E(0, cy - 0.6, lean * 0.4, 3.1, 2.0, 2.3, M.steel, { k: 1.0, g: G.body });                            // barriga, mais fina
    for (const y of [0.6, -0.9]) B.T(0, cy + y, lean * 0.4, 3.0 + y * 0.3, 0.32, M.dark, { k: 0, g: G.deco }); // gomos das placas
    B.X(0, cy + 2.2, 2.5 + lean * 0.5, 0.35, 2.0, 0.6, 0.2, M.metal, { k: 0, g: G.deco });                  // friso do peito
    B.X(0, cy - 2.6, lean * 0.3, 2.8, 1.1, 2.1, 0.6, M.steel, { k: 0.6, g: G.body });                       // cintura
    B.T(0, cy - 1.8, lean * 0.4, 3.0, 0.55, M.dark, { k: 0.2, g: G.body });                                  // cinto
    B.X(0, cy - 1.8, 2.3 + lean * 0.4, 0.8, 0.6, 0.4, 0.2, M.metal, { k: 0, g: G.deco });                   // fivela
    for (const sd of [1, -1]) {
      B.E(sd * 4.7, cy + 3.8, lean * 0.4, 2.8, 2.0, 2.8, M.steel, { k: 0.5, g: G.body });                    // ombreiras em camadas
      B.E(sd * 5.2, cy + 2.6, lean * 0.4, 2.4, 1.3, 2.5, M.steel, { k: 0.3, g: G.body });
      B.T(sd * 4.8, cy + 3.0, lean * 0.4, 2.6, 0.35, M.metal, { k: 0, g: G.deco });
    }
    // tabardo: pano na frente e atrás, de barra rasgada
    for (const fz of [1, -1]) {
      B.X(sw * 0.3, cy - 4.4, fz * 2.2 + lean * 0.3, 2.2, 2.2, 0.35, 0.2, M.cloth, { k: 0.2, g: G.deco, rot: [0, fz * sw * 6, 0] });
      for (const dx of [-1.4, 0, 1.4]) B.C(dx + sw * 0.3, cy - 6.4, fz * 2.2 + lean * 0.3, dx * 1.1 + sw * 0.8, cy - 7.8 - Math.abs(dx) * 0.3, fz * 2.4, 0.75, 0.15, M.cloth, { k: 0.3, g: G.deco });
    }
    B.E(0, cy + 4.4, lean * 0.4, 2.0, 0.9, 1.8, M.dark, { k: 0, g: G.deco });                                // gola (o vazio)
    B.E(0, cy + 4.8, lean * 0.4, 1.3, 0.6, 1.2, M.glow, { k: 0, g: G.deco });                                // a luz de dentro
    return {
      face: { c: [0, cy + 7.2, lean * 0.6], r: [2.9, 3.1, 2.9], kind: 'helm' },
      arm: { sh: (sd) => [sd * 4.6, cy + 2.4, lean * 0.4], rest: (sd) => [sd * 5.4, cy - 2.6, 1.6], L: [3.0, 2.8], vambrace: true, k: 1 },
      lower: { o: [0, cy - 3.6, 0], r: 3.4, k: 0.9 },
      aura: { c: [0, cy + 1, 0], k: 1 }, hover: 2.6,
    };
  }
  // Esqueleto: crânio, costelas, coluna e bacia de osso com um coração de luz; da bacia para baixo, só fantasma
  function baseEsqueleto(B, mon, pose) {
    const lean = (pose.atk || 0) * 0.5;
    const cy = 10.4 - Math.abs(pose.walk || 0) * 0.4;
    B.limb([[0, cy - 5.4, -1.4], [0, cy - 1, -1.8], [0, cy + 4.6, -1.0]], 0.8, 0.65, M.bone, { k: 0.4, g: G.body });   // coluna
    for (let i = 0; i < 4; i++) {                                                                              // costelas
      const y = cy + 3.2 - i * 1.8, w = 3.3 - i * 0.25;
      for (const sd of [1, -1]) B.limb([[0, y, -1.5], [sd * w, y - 0.4, 0.2], [sd * (w - 0.9), y - 0.9, 2.4], [sd * 0.6, y - 1.1, 3.0]], 0.5, 0.42, M.bone, { k: 0.3, g: G.body });
    }
    B.C(0, cy + 3.6, 2.9, 0, cy - 1.8, 3.1, 0.55, 0.45, M.bone, { k: 0.3, g: G.body });                    // esterno
    B.C(-4.0, cy + 5.0, -0.4, 4.0, cy + 5.0, -0.4, 0.5, 0.5, M.bone, { k: 0.3, g: G.body });                // clavículas
    B.E(0, cy - 5.6, -0.6, 3.0, 1.5, 2.1, M.bone, { k: 0.6, g: G.body });                                   // bacia
    B.E(0, cy + 0.8, 0.4, 1.4, 1.6, 1.2, M.glow, { k: 0, g: G.deco });                                      // coração fantasma
    B.C(0, cy + 4.6, -0.9, 0, cy + 6.4, 0.0 + lean * 0.4, 0.55, 0.5, M.bone, { k: 0.3, g: G.body });       // pescoço
    return {
      face: { c: [0, cy + 8.6, 0.6 + lean * 0.6], r: [3.0, 3.1, 3.0], kind: 'skull' },
      arm: { sh: (sd) => [sd * 4.2, cy + 4.6, -0.2 + lean * 0.4], rest: (sd) => [sd * 5.2, cy - 1.2, 1.6], L: [3.0, 2.8], bone: true, k: 0.95 },
      lower: { o: [0, cy - 6.4, -0.6], r: 3.2, k: 0.85 },
      aura: { c: [0, cy + 1, 0], k: 1 }, hover: 2.8,
    };
  }
  // Noiva Fantasma: um vestido de noiva que flutua: corpete de cintura fina com botões de pérola, gola alta de renda,
  // mangas bufantes, faixa na cintura com laço atrás, saia em sino com babados de renda e o véu longo saindo do alto da
  // cabeça, esvoaçando para trás (balança no andar). A cabeça é um rosto pálido com grinalda de pérolas
  function baseNoiva(B, mon, pose) {
    const lean = (pose.atk || 0) * 0.5, sw = pose.walk || 0, s = B.s;
    const cy = 10.2 - Math.abs(sw) * 0.4, z = lean * 0.5;
    // corpete e cintura (botões de pérola na frente)
    B.E(0, cy + 1.6, z, 2.8, 2.9, 2.1, M.body, { k: 0.8, g: G.body });
    B.E(0, cy - 0.8, z * 0.8, 2.0, 1.7, 1.6, M.body, { k: 1.0, g: G.body });
    for (let i = 0; i < 3; i++) B.E(0, cy + 2.4 - i * 1.3, z + 2.0 - i * 0.12, 0.38, 0.38, 0.3, M.white, { k: 0, g: G.deco });
    // gola alta de renda (com o pescoço por dentro) e decote de renda
    B.C(0, cy + 3.6, z, 0, cy + 5.2, z - 0.2, 1.3, 1.9, M.white, { k: 0.3, g: G.deco, mat2: M.body, pat: (x, y) => Math.abs(Math.sin(y * 3.2 / s)) < 0.25 });
    B.C(0, cy + 4.0, z + 0.2, 0, cy + 6.0, z * 1.2 + 0.3, 0.75, 0.7, M.body, { k: 0.3, g: G.body });
    B.T(0, cy + 3.4, z + 0.1, 2.3, 0.35, M.white, { k: 0, g: G.deco });
    // mangas bufantes, com punho de renda (o braço sai delas)
    for (const sd of [1, -1]) {
      B.E(sd * 3.4, cy + 2.9, z * 0.8, 1.9, 1.7, 1.8, M.body, { k: 0.8, g: G.body });
      B.T(sd * 3.9, cy + 1.6, z * 0.8, 1.1, 0.3, M.white, { k: 0, g: G.deco, rot: [0, 0, sd * 30] });
    }
    // faixa na cintura e o laço atrás
    B.T(0, cy - 1.7, z * 0.8, 2.15, 0.45, M.cloth, { k: 0, g: G.deco });
    for (const sd of [1, -1]) B.E(sd * 1.0, cy - 1.4, z * 0.8 - 2.2, 1.1, 0.75, 0.45, M.cloth, { k: 0.2, g: G.deco, rot: [0, 0, sd * -20] });
    for (const sd of [1, -1]) B.C(sd * 0.5, cy - 1.9, z * 0.8 - 2.2, sd * 1.0 + sw * 0.4, cy - 4.6, z * 0.8 - 3.0, 0.4, 0.2, M.cloth, { k: 0, g: G.deco });
    // saia em sino com dois babados de renda (balança no andar)
    B.C(0, cy - 1.8, z * 0.8, sw * 0.4, cy - 6.4, -0.3, 2.3, 4.8, M.body, { k: 2.0, g: G.body });
    for (const [y, R] of [[-4.0, 3.55], [-6.3, 4.75]]) B.T(sw * 0.4 * (-y / 6.4), cy + y, -0.3 + z * 0.4, R, 0.42, M.white, { k: 0.2, g: G.deco });
    // véu: do alto da cabeça para trás e para baixo, em folhas finas que se abrem (esvoaça com o andar)
    const hc = [0, cy + 7.6, 0.4 + lean * 0.6];
    const vp = [[hc[0], hc[1] + 1.8, hc[2] - 2.1], [sw * 0.4, hc[1] - 0.8, hc[2] - 3.8], [sw * 0.9, cy + 1.2, -4.6 - Math.abs(sw) * 0.4], [sw * 1.6, cy - 3.8, -5.6 - Math.abs(sw) * 0.6]];
    const vw = [1.5, 2.3, 2.9, 3.3];
    for (let i = 0; i < vp.length - 1; i++) {
      const a = vp[i], b = vp[i + 1], u = v3.norm(v3.sub(b, a)), n = v3.norm(v3.cross([1, 0, 0], u)), xa = v3.cross(u, n);
      const m = v3.mix(a, b, 0.5), half = v3.len(v3.sub(b, a)) * 0.62;
      B.E(m[0], m[1], m[2], (vw[i] + vw[i + 1]) * 0.5, half, 0.35, M.white, { k: 0.6, g: G.deco, axes: [xa, u, n] });
    }
    return {
      face: { c: hc, r: [2.7, 3.0, 2.6], kind: 'bride' },
      arm: { sh: (sd) => [sd * 3.6, cy + 2.6, z * 0.8], rest: (sd) => [sd * 5.2, cy - 2.2, 1.8], L: [2.7, 2.5], sleeve: M.body, k: 0.95 },
      lower: { o: [sw * 0.4, cy - 6.6, -0.3], r: 4.7, k: 1, sheet: true },
      aura: { c: [0, cy, 0], k: 1 }, hover: 3.0,
    };
  }

  const BASES = [baseLencol, baseNevoa, baseArmadura, baseEsqueleto, baseNoiva];

  // ---------------- rosto (cabeça) ----------------
  // a base da cabeça depende do corpo (no lençol e na névoa o corpo já é a cabeça; a armadura tem elmo, o esqueleto
  // tem crânio e a noiva, o rosto pálido com grinalda) e a parte de cabeça põe o rosto: máscara, crânio, lanterna de abóbora, capuz ou olho
  function face(B, P, F, pal) {
    const s = B.s, [cx, cy, cz] = F.c, [rx, ry, rz] = F.r, fz = cz + rz * 0.86;
    const glowC = pal[M.glow].ramp[4], fireC = pal[M.flameCore].ramp[4];
    const kind = P.head === 2 ? 'pumpkin' : F.kind;
    // base
    if (kind === 'helm') {
      B.X(cx, cy, cz, rx, ry, rz, rx * 0.55, M.steel, { k: 0.5, g: G.head });                               // elmo
      B.C(cx, cy + ry * 0.6, cz - rz * 0.9, cx, cy + ry * 1.9, cz - rz * 1.6, 0.7, 0.25, M.cloth, { k: 0.4, g: G.deco }); // plumacho
      if (P.head !== 3) B.X(cx, cy + 0.1, cz + rz * 0.95, rx * 0.72, ry * 0.2, 0.3, 0.12, M.dark, { k: 0, g: G.head }); // viseira
    } else if (kind === 'skull') {
      B.E(cx, cy + 0.3, cz, rx, ry, rz, M.bone, { k: 1.0, g: G.head });
      B.E(cx, cy - ry * 0.75, cz + rz * 0.35, rx * 0.66, ry * 0.32, rz * 0.6, M.bone, { k: 0.6, g: G.head });  // mandíbula
    } else if (kind === 'bride') {
      B.E(cx, cy, cz, rx, ry, rz, M.body, { k: 1.0, g: G.head });                                            // rosto pálido
      if (P.head !== 3) for (let i = 0; i < 7; i++) {                                                         // grinalda de pérolas
        const a = (i / 6 - 0.5) * 2.6;
        B.E(cx + Math.sin(a) * rx * 0.86, cy + ry * 0.66 + Math.cos(a) * 0.35, cz + Math.cos(a) * rz * 0.42 - 0.5, 0.55, 0.55, 0.55, M.white, { k: 0, g: G.deco });
      }
    } else if (kind === 'pumpkin') {
      // lanterna de abóbora: gomos, talo e o rosto entalhado com a luz de dentro
      const pr = Math.max(rx, ry) * 0.92;
      B.E(cx, cy, cz, pr * 1.06, pr * 0.86, pr, M.pumpkin, { k: 0.8, g: G.head, mat2: M.pumpkinDk, pat: (x, y, z) => Math.abs(Math.sin(Math.atan2(x - cx * s, z - cz * s) * 4)) < 0.16 });
      B.C(cx, cy + pr * 0.8, cz, cx + 0.5, cy + pr * 1.3, cz - 0.3, 0.6, 0.4, M.wood, { k: 0.2, g: G.deco });
      B.C(cx + 0.5, cy + pr * 1.3, cz - 0.3, cx + 1.4, cy + pr * 1.1, cz + 0.3, 0.4, 0.2, M.leaf, { k: 0.2, g: G.deco });
      const Y = fireC;
      for (const sd of [1, -1]) B.eye(cx + sd * pr * 0.38, cy + pr * 0.18, cz + pr * 0.9, sd * 0.3, 0.1, 1, () => pat(['..Y..', '.YYY.', 'YYYYY'], { Y }), 0.2, true);
      B.eye(cx, cy - pr * 0.38, cz + pr * 0.92, 0, -0.1, 1, () => pat(['Y.Y.Y.Y', 'YYYYYYY', '.Y.Y.Y.'], { Y }), 0.2, true);
      return;
    }
    switch (P.head) {
      case 0: {   // Máscara Sorridente: máscara branca de teatro, olhos fechados de riso e um sorriso enorme
        B.E(cx, cy, fz - 0.4, rx * 0.74, ry * 0.8, 0.9, M.white, { k: 0.4, g: G.head });
        for (const sd of [1, -1]) {
          B.eye(cx + sd * rx * 0.33, cy + ry * 0.2, fz + 0.4, sd * 0.2, 0.05, 1, () => pat(['.KK.', 'K..K'], { K }), 0.2);
          B.E(cx + sd * rx * 0.45, cy - ry * 0.12, fz + 0.2, 0.55, 0.4, 0.2, M.pink, { k: 0, g: G.head });
        }
        B.mouth(cx, cy - ry * 0.36, fz + 0.4, () => pat(['K.....K', 'KRRRRRK', '.KKKKK.'], { K, R }), 0.3);
        break;
      }
      case 1: {   // Crânio: rosto de caveira com as órbitas acesas
        if (kind !== 'skull') {
          B.E(cx, cy, fz - 0.6, rx * 0.72, ry * 0.78, 1.0, M.bone, { k: 0.5, g: G.head });
          B.E(cx, cy - ry * 0.55, fz - 0.6, rx * 0.5, ry * 0.25, 0.8, M.bone, { k: 0.4, g: G.head });
        }
        for (const sd of [1, -1]) B.eye(cx + sd * rx * 0.34, cy + ry * 0.12, fz + 0.3, sd * 0.15, 0.05, 1, eyePattern('void', 1.3, glowC, 0), 0.2, false, sd);
        B.eye(cx, cy - ry * 0.18, fz + 0.4, 0, 0, 1, () => pat(['K', 'K'], { K }), 0.2, true);
        B.mouth(cx, cy - ry * 0.52, fz + 0.2, mouthPattern('teeth', s), 0.3);
        break;
      }
      case 3: {   // Capuz Vazio: capuz escuro e pontudo; dentro, o vazio e dois olhos acesos
        B.E(cx, cy + 0.3, cz - 0.2, rx * 1.08, ry * 1.06, rz * 1.04, M.cloth2, { k: 0.8, g: G.head });
        B.C(cx, cy + ry * 0.7, cz - rz * 0.4, cx, cy + ry * 1.7, cz - rz * 1.2, rx * 0.6, 0.2, M.cloth2, { k: 0.6, g: G.head });
        B.E(cx, cy - 0.1, fz - 0.2, rx * 0.68, ry * 0.72, 0.9, M.dark, { k: 0.3, g: G.head });
        for (const sd of [1, -1]) B.eye(cx + sd * rx * 0.28, cy + 0.1, fz + 0.6, sd * 0.1, 0, 1, eyePattern('glow', 1.2, glowC, 0), 0.2, false, sd);
        break;
      }
      case 4: {   // Olho Único: um olho enorme de verdade (íris colorida, pupila e pálpebra)
        const er = Math.min(rx, ry) * 0.62;
        B.E(cx, cy + 0.2, fz - er * 0.4, er, er, er * 0.8, M.white, { k: 0.3, g: G.head });
        B.E(cx, cy + 0.2, fz + er * 0.32, er * 0.55, er * 0.55, 0.4, M.acc, { k: 0, g: G.head });
        B.E(cx, cy + 0.2, fz + er * 0.5, er * 0.26, er * 0.3, 0.3, M.dark, { k: 0, g: G.head });
        B.T(cx, cy + er * 0.6 + 0.2, fz - er * 0.3, er * 0.9, 0.45, M.body2, { k: 0.4, g: G.head, rot: [0, 60, 0] });
        break;
      }
      default: break;
    }
  }

  // ---------------- braços ----------------
  // mão de cada parte; o braço (manga do lençol, braçadeira da armadura, osso, névoa) golpeia e conjura com
  // Models.kit.handTarget, o ombro acompanha (shoulderAt) e o cotovelo dobra para fora (ik2)
  function arms(B, P, A, pose, pal) {
    const k = A.k || 1, L1 = A.L[0], L2 = A.L[1];
    let castAt = null;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      const sh = shoulderAt(pose, sd, A.sh(sd), 1.4);
      const tgt = handTarget(pose, sd, sh, A.rest(sd), (L1 + L2) * 0.96, { strikeY: -0.3, castY: -0.2 });
      const { el, hand } = ik2(sh, tgt, L1, L2, [sd * 0.8, -0.4, -0.5]);
      if (sd < 0) castAt = v3.add(v3.mix(hand, [0, hand[1], hand[2]], 0.9), [0, 0, 1.4]);
      const u = v3.norm(v3.sub(hand, el));
      // braço
      if (P.arms === 3) {   // braços de névoa: longos, ondulados, terminando em ponta
        const mid = v3.add(v3.mix(sh, el, 0.5), [0, 0.6, 0]), tip = v3.add(hand, v3.mul(u, 2.4));
        B.limb([sh, mid, el, hand, tip], 1.5 * k, 0.25, M.body, { k: 0.9, g });
        continue;
      }
      if (A.bone || P.arms === 4) {   // osso: úmero e antebraço finos com juntas
        B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], 0.45 * k, 0.4 * k, M.bone, { k: 0.2, g });
        B.E(el[0], el[1], el[2], 0.55 * k, 0.55 * k, 0.55 * k, M.bone, { k: 0.2, g });
        B.C(el[0], el[1], el[2], hand[0], hand[1], hand[2], 0.4 * k, 0.35 * k, M.bone, { k: 0.2, g });
      } else if (A.vambrace) {      // armadura: braço de ferro com cotoveleira
        B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], 0.95 * k, 0.85 * k, M.steel, { k: 0.4, g });
        B.E(el[0], el[1], el[2], 1.05 * k, 1.0 * k, 1.05 * k, M.steel, { k: 0.3, g });
        B.C(el[0], el[1], el[2], hand[0], hand[1], hand[2], 1.0 * k, 0.9 * k, M.steel, { k: 0.4, g });
      } else if (P.arms !== 0) {    // manga do lençol / braço de névoa curto
        B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], 1.3 * k, 1.0 * k, A.sleeve || M.body, { k: 0.8, g });
        B.C(el[0], el[1], el[2], hand[0], hand[1], hand[2], 1.0 * k, 0.75 * k, A.sleeve || M.body, { k: 0.6, g });
      } else {                      // mãos etéreas: só um fiapo liga a mão ao corpo
        B.C(sh[0], sh[1], sh[2], hand[0], hand[1], hand[2], 0.7 * k, 0.25 * k, M.body, { k: 0.5, g: G.deco });
      }
      // mão
      switch (P.arms) {
        case 0:   // luva redonda de fantasma, com polegar
          B.E(hand[0], hand[1], hand[2], 1.5 * k, 1.4 * k, 1.5 * k, M.body, { k: 0.4, g });
          { const th = v3.add(hand, [sd * 1.0 * k, 0.8 * k, 0.6 * k]); B.E(th[0], th[1], th[2], 0.55 * k, 0.75 * k, 0.55 * k, M.body, { k: 0.3, g }); }
          break;
        case 1: { // correntes: algema no punho e elos pendurados (no golpe, a corrente vai à frente)
          B.T(hand[0], hand[1], hand[2], 1.0 * k, 0.4 * k, M.dark, { k: 0, g, rot: [0, 90, 0] });
          const dir = pose && pose.atk > 0 && sd < 0 ? v3.norm(v3.add(u, [0, -0.2, 0])) : [0, -1, 0.15];
          for (let i = 1; i <= 4; i++) { const c = v3.add(hand, v3.mul(dir, i * 1.05 * k)); B.T(c[0], c[1], c[2], 0.6 * k, 0.24 * k, M.steel, { k: 0, g, rot: [i % 2 ? 90 : 0, 90, 0] }); }
          break;
        }
        case 2:   // garras sombrias: mão escura com garras compridas na direção do golpe
          B.E(hand[0], hand[1], hand[2], 1.2 * k, 1.1 * k, 1.2 * k, M.dark, { k: 0.4, g });
          clawsAlong(B, el, hand, 3, 2.4 * k, 0.42 * k, M.dark, g, 1.4 * k, 0.25);
          break;
        case 4:   // mão de osso: dedos ossudos
          B.E(hand[0], hand[1], hand[2], 0.8 * k, 0.7 * k, 0.8 * k, M.bone, { k: 0.2, g });
          clawsAlong(B, el, hand, 3, 1.8 * k, 0.28 * k, M.bone, g, 1.1 * k, 0.4);
          break;
        default: break;
      }
    }
    if (casting(pose) && castAt) B.E(castAt[0], castAt[1], castAt[2], 1.2, 1.2, 1.2, M.glow, { k: 0, g: G.deco });
  }

  // ---------------- parte de baixo ----------------
  // 0 cauda em espiral · 1 rastro de névoa · 2 nuvem (base flutuante) · 3 correntes arrastadas · 4 véu rasgado
  function lower(B, P, L, pose) {
    const sway = (pose.walk || 0) * 1.2, k = L.k || 1, r = L.r;
    B.push(L.o, 0, 0, 0, k);
    switch (P.legs) {
      case 0: {   // cauda em espiral: a barra afunila e enrola
        if (L.sheet) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; B.C(Math.sin(a) * r * 0.9, 0.2, Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.75, -1.4, Math.cos(a) * r * 0.7, 1.4, 0.4, M.body, { k: 0.8, g: G.tail }); }
        B.limb([[0, 0.6, 0], [sway * 0.4, -2.4, -0.8], [sway * 0.6 + 2.2, -4.4, -0.6], [sway * 0.8 + 3.4, -3.4, 1.2], [sway * 0.8 + 2.2, -2.2, 1.8]], r * 0.62, 0.35, M.body, { k: 1.2, g: G.tail });
        break;
      }
      case 1: {   // rastro de névoa: afunila e escorre para trás em fiapos
        B.C(0, 0.4, 0, sway * 0.4, -2.6, -2.2, r * 0.75, r * 0.4, M.body, { k: 1.4, g: G.tail });
        for (const d of [-1, 0, 1]) B.limb([[d * r * 0.3, -2.0, -2.0], [d * r * 0.5 + sway * 0.6, -3.4, -4.6], [d * r * 0.7 + sway, -3.6, -7.2]], 1.0, 0.15, M.body, { k: 0.6, g: G.tail });
        break;
      }
      case 2: {   // base flutuante: uma nuvem embaixo
        B.C(0, 0.4, 0, 0, -1.6, 0, r * 0.8, r * 0.55, M.body, { k: 1.2, g: G.tail });
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; B.E(Math.cos(a) * r * 0.75 + sway * 0.3, -2.6 + (i % 2) * 0.4, Math.sin(a) * r * 0.7, r * 0.42, r * 0.32, r * 0.42, M.white, { k: 1.4, g: G.tail }); }
        B.E(0, -2.4, 0, r * 0.7, r * 0.3, r * 0.7, M.white, { k: 1.2, g: G.tail });
        break;
      }
      case 3: {   // correntes arrastadas: elos até o chão e uma bola de ferro
        B.C(0, 0.4, 0, sway * 0.3, -2.4, -0.6, r * 0.75, r * 0.35, M.body, { k: 1.4, g: G.tail });
        for (const sd of [1, -1]) {
          for (let i = 0; i < 5; i++) B.T(sd * (r * 0.5 + i * 0.35) + sway * (0.3 + i * 0.1), -1.2 - i * 1.25, 0.6 + i * 0.25, 0.65, 0.26, M.steel, { k: 0, g: G.deco, rot: [0, 0, i % 2 ? 90 : 0] });
          if (sd > 0) B.E(r * 0.5 + 2.2 + sway, -7.6, 1.8, 1.7, 1.7, 1.7, M.dark, { k: 0, g: G.deco });
        }
        break;
      }
      default: {  // véu rasgado: tiras de pano esfiapadas penduradas em volta
        for (let i = 0; i < 9; i++) {
          const a = i / 9 * Math.PI * 2, x = Math.cos(a) * r * 0.85, z = Math.sin(a) * r * 0.8;
          spike(B, x, 0.4, z, x * 1.1 + sway * (0.5 + (i % 3) * 0.2), -3.2 - (i % 3) * 1.4, z * 1.1, 1.3, M.body, { k: 0.7, g: G.tail });
        }
        break;
      }
    }
    B.pop();
  }

  // ---------------- parte especial (define o elemento) ----------------
  // Água "Lágrimas Fantasmas": lágrimas escorrendo do rosto e gotas em volta.
  // Eletricidade "Aura Estática": anel elétrico em volta do corpo, raios e faíscas na cabeça.
  // Fogo "Fogo-Fátuo": chamas-fantasma (fogo-fátuo) girando em volta e uma coroa de chamas.
  // Terra "Poeira Tumular": lápide flutuando ao lado, pedrinhas e poeira em volta.
  function special(B, el, K, pose) {
    const ph = (pose.walk || 0) * 0.4;
    const [hx, hy, hz] = K.face.c, [frx, fry, frz] = K.face.r, [ax, ay, az] = K.aura.c, ak = K.aura.k;
    switch (el) {
      case 'water':
        for (const sd of [1, -1]) {
          const ex = hx + sd * frx * 0.34, ey = hy, ez = hz + frz * 0.9;
          B.limb([[ex, ey - 0.4, ez], [ex + sd * 0.2, ey - 2.4, ez + 0.2], [ex, ey - 4.2, ez - 0.2]], 0.45, 0.35, M.water, { k: 0.2, g: G.deco });
          drop(B, ex, ey - 5.2, ez - 0.2, 0.7);
        }
        for (const [x, y, z, r] of [[-7.4, 3.0, -0.4, 1.3], [7.2, 1.2, -0.8, 1.1], [-6.2, -4.6, 1.2, 0.9]]) drop(B, ax + x * ak, ay + y * ak, az + z, r);
        break;
      case 'electric':
        // faíscas girando em volta, ligadas por raios curtos
        for (let i = 0; i < 4; i++) {
          const a = i / 4 * Math.PI * 2 + 0.5 + ph, x = ax + Math.cos(a) * 6.6 * ak, z = az + Math.sin(a) * 3.0, y = ay + 0.8 + Math.sin(a * 2) * 1.6;
          spark(B, x, y, z, 1.3);
          if (i % 2 === 0) bolt(B, x - 0.4, y - 2.6, z, 3.4, i ? 1 : -1);
        }
        for (const i of [-1, 0, 1]) zigSpike(B, hx + i * frx * 0.4, hy + fry * 0.8, hz - 0.4, hx + i * frx * 0.75, hy + fry * 1.9 - Math.abs(i) * 0.8, hz - 1.4, 0.9, { dir: i || 1 });
        break;
      case 'fire':
        for (let i = 0; i < 3; i++) {
          const a = i / 3 * Math.PI * 2 + 0.4 + ph, x = ax + Math.cos(a) * 7.6 * ak, z = az + Math.sin(a) * 3.2, y = ay + 1.0 + (i - 1) * 2.2;
          flame(B, x, y - 1.4, z, 4.4, 1.4, { back: 0.4 });
          B.E(x, y - 0.4, z + 0.4, 0.9, 0.9, 0.9, M.flameCore, { k: 0, g: G.deco });
        }
        flameFan(B, hx, hy + fry * 0.85, hz - 0.6, 1.2, 3, { h: 3.2, back: 0.8 });
        break;
      default: {
        const gx = ax - 8.0 * ak, gy = ay - 1.0, gz = az - 1.2;
        B.X(gx, gy, gz, 1.8, 3.2, 0.7, 0.6, M.stone, { k: 0, g: G.deco, rot: [0, 20, -8] });                     // lápide
        B.X(gx, gy + 1.0, gz + 0.1, 1.2, 0.35, 0.75, 0.1, M.dark, { k: 0, g: G.deco, rot: [0, 20, -8] });
        moss(B, gx, gy + 3.2, gz, 1.2);
        for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.8; B.E(ax + Math.cos(a) * 5.4 * ak, ay - 6.0, az + Math.sin(a) * 3.2, 1.4, 1.0, 1.3, M.rock, { k: 0.8, g: G.deco }); }
        rockCluster(B, ax + 5.8 * ak, ay + 3.4, az - 0.6, 0.9, 3, { spread: 1.4 });
        break;
      }
    }
  }

  function ghost(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const K = (BASES[P.body] || baseLencol)(B, mon, pose, P);
    face(B, P, K.face, pal);
    arms(B, P, K.arm, pose, pal);
    lower(B, P, K.lower, pose);
    special(B, mon.element, K, pose);
    B.hover = K.hover;
    return B;
  }

  const SCALE = [1.05, 1.0, 1.0, 1.0, 1.0];
  Models.register('ghost', {
    build: ghost,
    scale: (mon) => SCALE[mon.parts.body] || 1.05,
    yaw: () => ({ front: 18, side: 90, back: 162 }),
    hovers: () => true,
  });
})();
