'use strict';
// =============================================================
// ELEMENTAIS (v0.28) — o corpo É o elemento, numa forma que se reconhece de longe:
//  Núcleo Orbital: fogo = bola de fogo com chamas subindo em volta; água = aglomerado de bolhas d'água; eletricidade =
//    bola de plasma soltando raios; terra = asteroide com crateras, musgo e pedrinhas em órbita.
//  Corpo de Golem: magma (rocha escura rachada de lava e fogo nos ombros), água (corpo d'água com espuma e a onda nas
//    costas), tempestade (metal com bobinas de cobre e o raio entre os ombros) e pedra (blocos com musgo e cristais).
//  Corpo de Vórtice: tornado de fogo, tromba d'água, redemoinho de areia (anéis girando com línguas do elemento) e,
//    na eletricidade, a nuvem de trovões com raios caindo.
//  Monólito (o rosto esculpido nele): obelisco de obsidiana com runas de lava e fogo no alto, pilar de gelo pingando,
//    torre de tesla com bobinas e menir de pedra com musgo.
//  Aglomerado de Cristais: cristais de fogo, de gelo, de energia e um geodo de ametistas.
// Cabeça = cabeça cristal, chama viva, olhos brilhantes, cabeça bruta e coroa rúnica, feitas do elemento; nos corpos
// redondos o rosto fica no corpo e a cabeça vira enfeite (crista, chama, sobrancelha de pedra, coroa);
// braços = punhos flutuantes, braços de energia, lâminas cristalinas, braços de pedra e tentáculos, do elemento;
// pernas = base rodopiante, raízes elementais, fragmentos flutuantes, cauda de energia e base sólida (ilha flutuante):
// todo elemental flutua, e o andar é uma onda no ar (o corpo sobe e desce, as partes balançam juntas), sem passadas.
// Carinha malvada (olhos bravos e presas); golpe e conjuração com os braços: o punho voa até o alvo, a lâmina corta,
// o braço de pedra soca e o tentáculo chicoteia.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, flame, bolt, rockPlate, flameFan, flameRing, ember, bubble, drop, waveCrest,
    zigSpike, spark, crystal, moss, v3, ik2, casting } = Models.kit;

  // o que cada elemento usa: corpo, claro (miolo do fogo, espuma, faísca, musgo), quente (o brilho), sólido (rocha de
  // magma, gelo, metal, pedra), cristal e a ponta dos cristais
  const KIT = {
    fire: { body: M.body, lite: M.flameCore, hot: M.flame, solid: M.magma, crys: M.body, tip: M.flameCore },
    water: { body: M.water, lite: M.foam, hot: M.foam, solid: M.glass, crys: M.glass, tip: M.foam },
    electric: { body: M.volt, lite: M.spark, hot: M.spark, solid: M.steel, crys: M.volt, tip: M.spark },
    earth: { body: M.rock, lite: M.moss, hot: M.crystal, solid: M.stone, crys: M.crystal, tip: M.crystal },
  };
  // língua do elemento (chama, jorro d'água com espuma, raio, cristal) de (x, y, z) para cima, com h de altura
  function tongue(B, el, x, y, z, h, w, o = {}) {
    const g = o.g != null ? o.g : G.deco, lx = o.lean || 0, bk = o.back || 0;
    switch (el) {
      case 'fire': flame(B, x, y, z, h, w, { lean: lx, back: bk, g }); break;
      case 'water':
        B.C(x, y, z, x + lx, y + h, z - bk, w, 0.25, M.water, { k: 0.5, g });
        B.E(x + lx * 0.8, y + h * 0.8, z - bk * 0.8, w * 0.5, w * 0.5, w * 0.5, M.foam, { k: 0, g });
        break;
      case 'electric': zigSpike(B, x, y, z, x + lx, y + h, z - bk, w * 0.8, { g, mat: M.volt }); break;
      default: crystal(B, x, y, z, x + lx, y + h, z - bk, w * 0.9, M.crystal, g); break;
    }
  }

  // ---------------- bases ----------------
  function baseNucleo(B, P, pose, cy, lean, el) {
    const s = B.s, z = lean, R = 4.6, spin = (pose.walk || 0) * 0.5 + (pose.atk || 0) * 0.3;
    switch (el) {
      case 'fire': // bola de fogo: mais clara embaixo (o fogo mais quente) e as chamas subindo em volta
        B.E(0, cy, z, R, R, R, M.body, { g: G.body, mat2: M.flameCore, pat: (x, y) => y / s < cy - R * 0.42 + Math.sin(x * 1.4 / s) * 0.5 });
        flameRing(B, 0, cy + 0.4, z - 1.2, R - 0.6, 9, 1.3, { a0: -2.0, a1: 2.0, len: 2.8, back: 0.35 });
        flameFan(B, 0, cy + R - 1.4, z - 0.8, 1.6, 3, { h: 3.4, back: 0.6 });
        break;
      case 'water': // aglomerado de água: bolhas grandes grudadas (com o brilho), gotas voando em volta
        B.E(0, cy, z, R * 0.85, R * 0.85, R * 0.85, M.water, { g: G.body });
        [[2.6, 1.8, 0.4, 2.6], [-2.8, 1.2, 0.2, 2.4], [0.6, -2.6, 0.8, 2.4], [-1.4, 3.0, -1.0, 2.2], [2.6, -1.6, -1.8, 2.0]].forEach(([x, y, zz, r]) => {
          B.E(x, cy + y, z + zz, r, r, r, M.water, { k: 1.6, g: G.body });
          B.E(x - r * 0.35, cy + y + r * 0.45, z + zz + r * 0.6, r * 0.32, r * 0.22, r * 0.2, M.foam, { k: 0, g: G.deco });
        });
        for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.6 + spin; drop(B, Math.cos(a) * (R + 2.6), cy + Math.sin(a * 2) * 2, z + Math.sin(a) * 2.4, 0.7); }
        break;
      case 'electric': // bola de plasma: veias de luz e raios saindo dela
        B.E(0, cy, z, R, R, R, M.volt, { g: G.body, mat2: M.spark, pat: (x, y, zz) => Math.abs(Math.sin(x * 1.7 / s + Math.sin(y * 1.3 / s) * 1.6) + Math.sin(zz * 1.5 / s)) < 0.22 });
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2 + 0.3 + spin, d = v3.norm([Math.cos(a), Math.sin(a), -0.3]);
          const p = v3.add([0, cy, z], v3.mul(d, R - 0.4)), t = v3.add([0, cy, z], v3.mul(d, R + 3.4));
          zigSpike(B, p[0], p[1], p[2], t[0], t[1], t[2], 0.62, { mat: M.spark, dir: i % 2 ? 1 : -1 });
        }
        break;
      default: // asteroide: pedra com crateras e musgo no alto, pedrinhas em órbita
        B.E(0, cy, z, R, R * 0.9, R * 0.95, M.rock, { g: G.body, mat2: M.moss, pat: (x, y) => y / s > cy + R * 0.45 + Math.sin(x * 1.1 / s) * 0.6 });
        for (const [x, y, r] of [[3.4, 2.2, 0.9], [-3.6, -1.6, 1.1], [2.6, -3.0, 0.8]]) {
          const zz = Math.sqrt(Math.max(0.2, R * R - x * x - y * y));
          B.E(x, cy + y, z + zz - 0.25, r, r, 0.45, M.stone, { k: 0, g: G.deco });                       // crateras
        }
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + spin; rockPlate(B, Math.cos(a) * (R + 2.8), cy + Math.sin(a) * 1.4, z + Math.sin(a) * (R + 2.8) * 0.5, 0.8, 0.7, 0.75, [a * 50, a * 30, 15], i % 2 ? M.stone : M.rock); }
        break;
    }
    return { core: { c: [0, cy, z], r: R }, top: [0, cy + R + 0.6, z], face: 'core', arms: { c: [0, cy, 0], x: 7.4, k: 1 }, legsY: cy };
  }
  function baseGolem(B, P, pose, cy, lean, el) {
    const s = B.s, z = lean * 0.3;
    const mat = { fire: M.magma, water: M.water, electric: M.steel, earth: M.stone }[el];
    const vein = { fire: M.flameCore, water: M.foam, electric: M.spark, earth: M.moss }[el];
    const crack = el === 'water' ? (x, y, zz) => Math.sin(x * 2.2 / s) * Math.sin(y * 2.6 / s) * Math.sin(zz * 2.0 / s) > 0.55
      : (x, y) => Math.abs(Math.sin(x * 1.3 / s + y * 0.7 / s) + Math.sin(y * 1.9 / s) * 0.4) < 0.16;
    B.X(0, cy + 0.6, z, 4.6, 4.2, 3.3, 1.4, mat, { k: 1, g: G.body, mat2: vein, pat: crack });
    for (const sd of [1, -1]) B.X(sd * 5.2, cy + 3.2, z * 0.5, 2.2, 2.0, 2.2, 0.6, mat, { k: 0.6, g: G.deco, mat2: vein, pat: crack });
    B.E(0, cy + 1.2, 3.0 + z, 1.6, 1.6, 0.9, KIT[el].lite, { k: 0, g: G.deco });                           // núcleo
    switch (el) {
      case 'fire': for (const sd of [1, -1]) { flame(B, sd * 5.2, cy + 4.8, -0.2, 3.2, 1.2, { back: 0.4 }); flame(B, sd * 4.2, cy + 4.6, -1.2, 2.4, 0.9, { back: 0.6 }); } break;
      case 'water': for (const sd of [1, -1]) B.E(sd * 5.2, cy + 5.0, 0, 2.3, 0.8, 2.3, M.foam, { k: 0.6, g: G.deco }); waveCrest(B, 0, cy + 4.2, -3.6, 1.3); break;
      case 'electric':
        for (const dy of [-1.4, 1.4]) B.T(0, cy + dy, z, 5.0, 0.45, M.rust, { k: 0, g: G.deco });
        zigSpike(B, -4.8, cy + 5.6, -0.6, 4.8, cy + 5.6, -0.6, 0.5, { mat: M.spark });
        break;
      default: for (const sd of [1, -1]) moss(B, sd * 5.2, cy + 5.0, 0, 1.8); for (const sd of [1, -1]) crystal(B, sd * 1.6, cy + 3.6, -3.0, sd * 2.6, cy + 7.6, -4.4, 1.0); break;
    }
    return { core: { c: [0, cy + 1.0, z], r: 4.2 }, top: [0, cy + 6.8, z], face: 'top', arms: { c: [0, cy + 1.2, 0], x: 8.0, k: 1.2 }, legsY: cy };
  }
  function baseVortice(B, P, pose, cy, lean, el) {
    const tw = (pose.walk || 0) * 0.8 + (pose.atk || 0) * 0.5;
    if (el === 'electric') {   // nuvem de trovões: a nuvem escura no alto, raios caindo dela e um redemoinho embaixo
      const C = [0, cy + 3.4, lean];
      [[0, 0.6, 0, 4.0, 3.2, 3.4], [-3.8, -0.2, -0.4, 3.0, 2.5, 2.8], [3.9, 0.0, -0.2, 3.1, 2.6, 2.8], [-1.9, 2.6, -0.8, 2.6, 2.2, 2.4], [2.1, 2.8, -1.0, 2.6, 2.2, 2.4], [0, -1.8, 0.4, 3.4, 1.8, 2.6]]
        .forEach(([x, y, z, rx, ry, rz], i) => B.E(C[0] + x + (i % 2 ? tw : -tw) * 0.3, C[1] + y, C[2] + z, rx, ry, rz, M.cloud, { k: 1.2, g: i < 3 || i === 5 ? G.body : G.seg + i }));
      bolt(B, -2.6, cy - 4.4, 1.0, 5.0, -1); bolt(B, 2.0, cy - 5.4, 0.6, 5.6, 1); bolt(B, -0.2, cy - 3.2, -1.6, 3.8, 1);
      for (const [y, R] of [[cy - 3.0, 2.6], [cy - 4.8, 1.6]]) B.T(tw * 0.4, y, 0, R, 0.5, M.cloud, { k: 0.4, g: G.tail, rot: [tw * 20, 10, 0] });
      return { core: { c: [C[0], C[1] - 0.4, C[2] + 0.6], r: 3.6 }, top: [0, C[1] + 4.6, C[2] - 0.6], face: 'core', arms: { c: [0, cy + 2.6, 0], x: 8.4, k: 0.9 }, legsY: cy - 1.8 };
    }
    // tornado de fogo, tromba d'água, redemoinho de areia: um funil de anéis listrados (o elemento e o claro dele) que
    // afina e entorta para baixo, cada anel com a língua do elemento para o lado
    const mat = { fire: M.body, water: M.water, earth: M.rock }[el], lite = { fire: M.flameCore, water: M.foam, earth: M.bone }[el];
    for (let i = 0; i < 7; i++) {
      const t = i / 6, y = cy + 5.0 - i * 1.75, r = lerp(5.8, 1.5, t), ox = Math.sin(t * 2.4 + tw) * 1.1, oz = lean * (1 - t);
      B.T(ox, y, oz, r, lerp(1.0, 0.6, t), i % 2 ? lite : mat, { k: 0.5, g: G.seg + i, rot: [i * 40 + tw * 30, 12, 0] });
      if (i < 5) { const a = i * 1.9 + tw; tongue(B, el, ox + Math.cos(a) * r, y, oz + Math.sin(a) * r, 2.2 - i * 0.25, 0.8, { lean: -Math.sin(a) * 1.4, back: -Math.cos(a) * 1.4 }); }
    }
    B.E(0, cy + 3.4, lean, 3.0, 2.6, 3.0, el === 'fire' ? M.flameCore : el === 'water' ? M.water : M.rock, { k: 0.4, g: G.body });
    if (el === 'earth') for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + tw; rockPlate(B, Math.cos(a) * 6.6, cy + 1 + i * 1.2, Math.sin(a) * 4.6, 0.6, 0.5, 0.55, [a * 50, 20, 10], M.stone); }
    return { core: { c: [0, cy + 3.4, lean], r: 3.0 }, top: [0, cy + 8.6, lean], face: 'core', arms: { c: [0, cy + 2.4, 0], x: 7.8, k: 0.9 }, legsY: cy - 1.4 };
  }
  // monólito: o rosto esculpido na frente; obelisco de obsidiana (fogo), pilar de gelo (água), torre de tesla
  // (eletricidade) e menir (terra)
  function baseMonolito(B, P, pose, cy, lean, el) {
    const s = B.s, z = lean * 0.3, y0 = cy;
    const mat = { fire: M.magma, water: M.glass, electric: M.steel, earth: M.stone }[el], rune = { fire: M.flameCore, water: M.foam, electric: M.spark, earth: M.moss }[el];
    B.X(0, y0 + 1.2, z, 3.4, 7.0, 2.2, 0.7, mat, { k: 0, g: G.body, mat2: rune, pat: (x, y, zz) => zz > 1.6 * s && y < (y0 - 0.6) * s && Math.abs(Math.sin(y * 1.1 / s)) < 0.2 && Math.abs(x / s) < 2.2 });
    B.X(0, y0 + 9.0, z, 2.2, 1.4, 1.7, 0.4, mat, { k: 0, g: G.deco, rot: [45, 0, 0] });                   // ponta
    switch (el) {
      case 'fire': flameFan(B, 0, y0 + 9.6, z - 0.4, 1.4, 3, { h: 3.4, back: 0.6 }); break;
      case 'water':
        for (const [x, y] of [[-3.2, 3.6], [3.3, 1.2], [-2.4, -2.6]]) drop(B, x, y0 + y - 1.6, z + 1.0, 0.65);
        for (const sd of [1, -1]) crystal(B, sd * 3.0, y0 - 5.2, 0.4, sd * 4.4, y0 - 1.8, -0.4, 1.0, M.glass);
        break;
      case 'electric':
        for (const dy of [-3.4, -0.6, 2.2]) B.T(0, y0 + dy, z, 3.9, 0.55, M.rust, { k: 0, g: G.deco });
        B.E(0, y0 + 11.2, z, 1.5, 1.5, 1.5, M.spark, { k: 0, g: G.deco });
        zigSpike(B, 0.8, y0 + 11.6, z, 3.6, y0 + 13.8, z - 0.6, 0.5, { mat: M.spark }); zigSpike(B, -0.8, y0 + 11.4, z, -3.4, y0 + 13.2, z - 0.4, 0.5, { mat: M.spark, dir: -1 });
        break;
      default: moss(B, 0, y0 + 8.2, z + 0.4, 2.0); moss(B, -2.6, y0 - 3.6, z + 1.8, 1.4); break;
    }
    for (const [x, y, zz] of [[-5.2, 5.6, -0.6], [5.0, -1.8, 0.4], [4.4, 7.8, -1.4]]) B.X(x, y0 + y, zz, 0.9, 0.9, 0.9, 0.2, mat, { k: 0, g: G.deco, rot: [30, 20, 10] });
    return { core: { c: [0, y0 + 4.6, z + 2.25], r: 2.8 }, top: [0, y0 + 11.2, z], face: 'flat', arms: { c: [0, cy + 2.4, 0], x: 6.8, k: 0.95 }, legsY: cy - 1.0 };
  }
  // aglomerado de cristais: cristais de fogo, de gelo, de energia ou um geodo de ametistas saindo do miolo
  function baseCristais(B, P, pose, cy, lean, el) {
    const tw = (pose.walk || 0) * 0.4, X = KIT[el];
    B.E(0, cy, lean, 3.4, 3.6, 3.2, el === 'earth' ? M.rock : el === 'water' ? M.water : X.lite, { g: G.body });
    const dirs = [[0, 1, 0, 10.2], [0.8, 0.6, 0, 8.6], [-0.8, 0.6, 0, 8.6], [0.55, -0.1, 0.8, 7.0], [-0.55, -0.1, 0.8, 7.0], [0.6, 0.45, -0.7, 8.0], [-0.6, 0.45, -0.7, 8.0], [0.3, -0.85, 0.3, 6.4], [-0.3, -0.85, 0.2, 6.0]];
    dirs.forEach(([dx, dy, dz, L], i) => {
      const tx = dx * L + (i % 2 ? tw : -tw), ty = cy + dy * L, tz = dz * L + lean;
      B.C(dx * 1.6, cy + dy * 1.6, dz * 1.6 + lean, tx, ty, tz, 1.75, 0.2, X.crys, { k: 0.3, g: G.seg + (i % 6) });
      B.C(dx * (L - 2.2) + (i % 2 ? tw : -tw), cy + dy * (L - 2.2), dz * (L - 2.2) + lean, tx, ty, tz, 0.62, 0.12, X.tip, { k: 0, g: G.seg + (i % 6) });
    });
    if (el === 'electric') { spark(B, 4.6, cy + 6.6, 0, 1.0); spark(B, -5.2, cy + 3.4, 0.4, 0.8); }
    return { core: { c: [0, cy, lean], r: 3.3 }, top: [0, cy + 8.6, lean], face: 'core', arms: { c: [0, cy, 0], x: 7.8, k: 1 }, legsY: cy };
  }
  const BASES = [baseNucleo, baseGolem, baseVortice, baseMonolito, baseCristais];

  // ---------------- cabeça ----------------
  // carinha malvada: olhos bravos (ou acesos, sem pupila) e o sorriso com presas
  function evilFace(B, c, r, glowEyes, s, glowC, flat) {
    const eyes = glowEyes ? eyePattern('glow', s * 1.25, glowC, 0) : eyePattern('angry', s * 1.25, 0, 0);
    if (flat) {
      for (const sd of [1, -1]) B.eye(c[0] + sd * r * 0.42, c[1] + r * 0.2, c[2] + 0.12, 0, 0, 1, eyes, undefined, false, sd);
      B.eye(c[0], c[1] - r * 0.42, c[2] + 0.12, 0, 0, 1, mouthPattern('fangs', s * 1.25), 0.4, true);
      return;
    }
    B.headEyes(c[0], c[1], c[2], r, r, r, 26, r * 0.18, eyes);
    B.mouth(c[0], c[1] - r * 0.34, c[2] + r * 0.94, mouthPattern('fangs', s * 1.25), 0.5);
  }
  function head(B, P, K, el, pal) {
    const s = B.s, X = KIT[el], glowC = pal[M.glow].ramp[4], [cx, cy, cz] = K.core.c, r = K.core.r, [tx, ty, tz] = K.top;
    const onBody = K.face !== 'top' || P.head === 2 || P.head === 4;
    if (onBody) evilFace(B, K.core.c, r, P.head === 2 || P.head === 0, s, glowC, K.face === 'flat');
    switch (P.head) {
      case 0: // cabeça cristal: crista de cristais (no corpo redondo) ou a cabeça de cristal com olhos acesos
        if (onBody) for (const [dx, h] of [[-1.6, 3.2], [0, 4.4], [1.6, 3.0]]) crystal(B, tx + dx * 0.8, ty - 1.4, tz - 0.6, tx + dx * 1.8, ty - 1.4 + h, tz - 1.4, 1.1, X.crys);
        else {
          B.X(tx, ty, tz, 2.4, 2.4, 2.4, 0.3, X.crys, { g: G.head, rot: [45, 30, 0], k: 0.4 });
          B.headEyes(tx, ty, tz, 2.8, 2.8, 2.8, 24, 0, eyePattern('glow', s, glowC, 0));
        }
        break;
      case 1: // chama viva: a língua do elemento subindo (cabelo de fogo, jorro, raio, cristal) ou a cabeça em forma de chama
        if (onBody) { tongue(B, el, tx, ty - 1.8, tz - 0.8, 6.0, 2.2, { back: 1.2 }); tongue(B, el, tx - 1.8, ty - 2.2, tz - 0.6, 3.6, 1.3, { lean: -1.2, back: 0.8 }); tongue(B, el, tx + 1.8, ty - 2.2, tz - 0.6, 3.6, 1.3, { lean: 1.2, back: 0.8 }); }
        else {
          tongue(B, el, tx, ty - 3.4, tz, 9, 3.6, { g: G.head });
          B.headEyes(tx, ty - 1.0, tz + 0.4, 3, 2.6, 2.6, 26, 0, eyePattern('angry', s, 0, 0));
        }
        break;
      case 3: // cabeça bruta: sobrancelha e queixo de pedra (no corpo) ou o bloco com olhos acesos
        if (onBody) {
          const fz = K.face === 'flat' ? cz + 0.5 : cz + r * 0.82;
          B.X(cx, cy + r * 0.62, fz, r * 0.95, r * 0.24, 0.7, 0.2, X.solid, { k: 0.2, g: G.deco, rot: [0, -12, 0] });
          B.X(cx, cy - r * 0.86, fz - 0.2, r * 0.7, r * 0.26, 0.7, 0.25, X.solid, { k: 0.2, g: G.deco });
        } else {
          B.X(tx, ty - 0.4, tz, 3.4, 2.6, 3, 0.6, X.solid, { g: G.head, k: 0.6 });
          B.headEyes(tx, ty - 0.4, tz, 3.4, 2.6, 3, 28, 0.2, eyePattern('glow', s, glowC, 0));
        }
        break;
      case 4: // coroa rúnica: runas acesas flutuando em roda no alto
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; B.X(tx + Math.cos(a) * 3.6, ty + 1.2, Math.sin(a) * 3.6 + tz, 0.8, 0.8, 0.8, 0.2, X.lite, { k: 0, g: G.deco, rot: [0, i * 60, 45] }); }
        break;
      default: break;
    }
  }

  // ---------------- braços ----------------
  // punho flutuante do elemento (o de fogo arrasta a chama, mais comprida no golpe)
  function fist(B, el, p, r, g, st) {
    switch (el) {
      case 'fire': B.E(p[0], p[1], p[2], r, r, r, M.body, { k: 0, g }); flame(B, p[0], p[1] + r * 0.2, p[2] - r * 0.5, r * 2.0, r * 0.75, { back: r * (0.8 + st * 1.8), g }); break;
      case 'water': B.E(p[0], p[1], p[2], r, r, r, M.water, { k: 0, g }); B.E(p[0] - r * 0.35, p[1] + r * 0.45, p[2] + r * 0.55, r * 0.32, r * 0.22, r * 0.2, M.foam, { k: 0, g }); break;
      case 'electric': B.E(p[0], p[1], p[2], r, r, r, M.volt, { k: 0, g }); spark(B, p[0], p[1], p[2] + r * 0.4, r * 1.25, g); break;
      default: rockPlate(B, p[0], p[1], p[2], r, r * 0.9, r, [20, 30, 10], M.rock); break;
    }
  }
  function arms(B, P, A, pose, lean, el) {
    const atk = pose.ko > 0 ? 0 : pose.atk || 0, wob = pose.walk || 0, X = KIT[el];
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR, lead = sd < 0;
      const st = atk > 0 ? Math.min(1, atk) * (lead ? 1 : 0.3) : 0, cs = atk < 0 ? Math.min(1, -atk) : 0;
      B.push(A.c, 0, 0, 0, A.k);
      const x = sd * A.x / A.k, sh = [sd * 3.8, 1.6, 0];
      const hand = v3.mix(v3.mix([x, -wob * 0.5, 1 + lean - Math.abs(wob) * 0.3], [sd * 1.6, 0.4, 8.4 / A.k + lean], st), [sd * 2.6, 3.4, 4.6], cs);
      switch (P.arms) {
        case 0: fist(B, el, hand, 1.9, g, st); break;                                                         // punhos flutuantes
        case 1: {                                                                                             // braços de energia
          const mid = v3.add(v3.mix(sh, hand, 0.5), [sd * 0.8, 2.0 - st * 1.6, 0]);
          B.limb([sh, mid, hand], 0.8, 0.6, X.lite, { k: 0.4, g });
          B.E(hand[0], hand[1], hand[2], 1.25, 1.25, 1.25, X.hot, { k: 0, g });
          break;
        }
        case 2: {                                                                                             // lâminas cristalinas
          const d = v3.norm(v3.mix([sd * 0.25, -1, 0.35], [0, -0.1, 1], st)), base = v3.sub(hand, v3.mul(d, 2.6));
          const t = v3.add(hand, v3.mul(d, 3.4));
          B.C(sh[0], sh[1], sh[2], base[0], base[1], base[2], 0.75, 0.6, X.crys, { k: 0.3, g });
          B.C(base[0], base[1], base[2], t[0], t[1], t[2], 1.5, 0.15, X.crys, { k: 0.2, g });
          B.C(hand[0], hand[1], hand[2], t[0], t[1], t[2], 0.5, 0.1, X.tip, { k: 0, g });
          break;
        }
        case 3: {                                                                                             // braços de pedra (do elemento)
          const { el: elb, hand: h } = ik2(sh, hand, 3.0, 2.9, [sd, -0.4, -0.6]);
          B.C(sh[0], sh[1], sh[2], elb[0], elb[1], elb[2], 1.6, 1.4, X.solid, { k: 0.8, g });
          B.C(elb[0], elb[1], elb[2], h[0], h[1], h[2], 1.4, 1.3, X.solid, { k: 0.6, g });
          B.X(h[0], h[1], h[2], 1.8, 1.8, 1.8, 0.5, X.solid, { k: 0.4, g });
          break;
        }
        default: {                                                                                            // tentáculos do elemento
          const mid = v3.add(v3.mix(sh, hand, 0.4), [sd * 1.4, 2.4 * (1 - st), 0]);
          B.limb([[sd * 4.2, 1, 0], mid, v3.add(v3.mix(mid, hand, 0.6), [sd * 0.6, -0.4, 0]), hand], 1.2, 0.45, X.body, { k: 0.8, g });
          B.E(hand[0], hand[1], hand[2], 0.7, 0.7, 0.7, X.lite, { k: 0, g });
          break;
        }
      }
      B.pop();
    }
    if (casting(pose)) B.E(A.c[0], A.c[1] + 3.4, A.c[2] + 4.6 * A.k + lean, 1.5, 1.5, 1.5, X.hot, { k: 0, g: G.deco });   // o elemento juntando
  }

  // ---------------- pernas ----------------
  // Todo elemental flutua (nada toca o chão): a parte de baixo fica solta embaixo do corpo e, no andar, ondula junto com
  // ele (pose.walk: walkA em cima, walkB embaixo), balançando como um pêndulo, sem passadas.
  function legs(B, P, cy, pose, el) {
    const wob = pose.walk || 0, X = KIT[el];
    switch (P.legs) {
      case 0: for (let i = 0; i < 3; i++) B.T(0, cy - 6 - i * 1.6, 0, 3.4 - i * 1, 0.55, M.acc, { k: 0, g: G.tail, rot: [wob * 12 * (i + 1), 0, 0] }); break;
      case 1: { // raízes elementais: raízes do próprio elemento penduradas embaixo do corpo, cada uma com um galhinho e a
        //          ponta acesa (lava com veios de fogo e a gota em brasa, fios d'água pingando espuma, raios que se ramificam,
        //          raízes de pedra com cristais na ponta); no andar balançam juntas, arrastadas para trás
        const s = B.s, sw = wob * 0.7, n = 5;
        const mat = { fire: M.magma, water: M.water, earth: M.rock }[el];
        const vein = el === 'fire' ? { mat2: M.flameCore, pat: (x, y) => Math.abs(Math.sin(x * 2.4 / s + y * 1.3 / s)) < 0.2 } : el === 'earth' ? { mat2: M.moss, pat: (x, y, z) => Math.sin(x * 3.1 / s) * Math.sin(z * 2.7 / s + y * 0.8 / s) > 0.55 } : {};
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + 0.5, rx = Math.sin(a), rz = Math.cos(a), cl = i % 2 ? 1 : -1;
          const p0 = [rx * 1.5, cy - 3.0, rz * 1.3], p1 = [rx * 2.9, cy - 5.0, rz * 2.4 - sw * 0.4], p2 = [rx * 3.7, cy - 7.1, rz * 3.0 - sw * 0.9];
          const p3 = [rx * 3.4 + rz * 0.8 * cl, cy - 8.9, rz * 2.8 - rx * 0.8 * cl - sw * 1.3];
          const tw = [p1[0] + rx * 1.6 + rz * 0.8 * cl, p1[1] - 1.5, p1[2] + rz * 1.3 - rx * 0.8 * cl - sw * 0.5];
          if (el === 'electric') {   // raios: cada raiz é um raio que se ramifica
            zigSpike(B, p0[0], p0[1], p0[2], p3[0], p3[1], p3[2], 0.55, { mat: M.volt, dir: cl, g: G.tail });
            zigSpike(B, p1[0], p1[1], p1[2], tw[0], tw[1], tw[2], 0.36, { mat: M.spark, dir: -cl, g: G.tail });
          } else {
            B.limb([p0, p1, p2, p3], 1.1, 0.22, mat, Object.assign({ k: 0.6, g: G.tail }, vein));
            B.C(p1[0], p1[1], p1[2], tw[0], tw[1], tw[2], 0.5, 0.14, mat, Object.assign({ k: 0.3, g: G.tail }, vein));
          }
          B.E(p3[0], p3[1] - 0.35, p3[2], 0.42, 0.55, 0.42, X.tip, { k: 0, g: G.deco });                            // a ponta acesa
        }
        break;
      }
      case 2: for (const [x, z] of [[-2.4, 1], [2.4, 1], [0, -2]]) B.C(x, cy - 5.6, z, x * 1.1, cy - 9.2, z - wob * 0.7, 1.2, 0.2, X.crys, { k: 0, g: G.tail }); break;
      case 3: B.limb([[0, cy - 4, 0], [wob, cy - 7, -1.6], [wob * 2 + 1.2, cy - 9, -1], [wob * 2 + 0.6, cy - 10, 0.6]], 3, 0.5, X.body, { k: 1.2, g: G.tail }); break;
      default: { // base sólida: um pedaço de chão do elemento (rocha de magma, gelo, metal ou pedra) flutuando embaixo do
        //          corpo, de ponta para baixo, com pedrinhas soltas caindo dela; no andar balança como um barco
        const by = cy - 4.6, tilt = wob * 6;
        B.E(0, by, 0, 4.4, 0.9, 3.8, X.solid, { k: 0.6, g: G.tail, rot: [tilt, 0, 0] });
        B.C(0, by - 0.2, 0, wob * 0.4, by - 4.6, 0, 3.9, 0.5, X.solid, { k: 0.8, g: G.tail });
        for (const [x, z, r] of [[-2.6, 1.2, 0.9], [2.2, -1.4, 0.8], [0.6, 2.4, 0.7]]) rockPlate(B, x * 0.9, by - 2.0, z * 0.8, r, r * 0.8, r, [30, 20, 10], X.solid);
        B.E(0, by + 0.75, 0, 3.6, 0.3, 3.0, X.lite, { k: 0, g: G.deco, rot: [tilt, 0, 0] });                          // a superfície (musgo, espuma, faísca, brasa)
        for (const [x, y, z, r] of [[-1.4, -5.0, 0.6, 0.6], [1.2, -5.8, -0.4, 0.45]]) B.E(x + wob * 0.3, by + y, z, r, r, r, X.solid, { k: 0, g: G.deco });
        break;
      }
    }
  }

  // ---------------- parte especial (define o elemento) ----------------
  // O corpo já é o elemento; a essência só põe uns pedacinhos em volta: bolhas (água), faíscas e um raio
  // (eletricidade), brasas (fogo) e pedrinhas (terra).
  function special(B, el, K, pose) {
    const [cx, cy, cz] = K.core.c, r = K.core.r, spin = (pose.walk || 0) * 0.6;
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + 0.9 + spin, x = cx + Math.cos(a) * (r + 4.4), y = cy + 1.0 + Math.sin(a) * 2.0, z = cz + Math.sin(a) * (r + 2) * 0.5;
      if (el === 'water') bubble(B, x, y, z, 1.0 - (i % 2) * 0.3);
      else if (el === 'electric') spark(B, x, y, z, 0.9);
      else if (el === 'fire') ember(B, x, y, z, 0.9);
      else rockPlate(B, x, y, z, 0.8, 0.7, 0.75, [a * 40, a * 70, 10], i % 2 ? M.stone : M.rock);
    }
  }

  function elemental(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size), el = mon.element in KIT ? mon.element : 'fire';
    const lean = (pose.atk || 0) * 1.4, wob = pose.walk || 0;
    // flutua acima do chão (o vórtice e o monólito, que descem mais, um pouco mais alto); no andar o corpo sobe e desce
    // numa onda (walkA no alto, walkB embaixo), sem passadas
    const cy = 12.0 + (P.body === 2 ? 1.6 : P.body === 3 ? 1.0 : 0) + wob * 0.5;
    const K = (BASES[P.body] || baseNucleo)(B, P, pose, cy, lean, el);
    legs(B, P, K.legsY, pose, el);
    head(B, P, K, el, pal);
    arms(B, P, K.arms, pose, lean, el);
    special(B, el, K, pose);
    B.hover = 3.2;
    return B;
  }

  const SCALE = [1.12, 1.05, 1.08, 1.02, 0.98];
  Models.register('elemental', {
    build: elemental,
    scale: (mon) => SCALE[mon.parts.body] || 1.12,
    yaw: () => ({ front: 18, side: 90, back: 162 }),
    hovers: () => true,   // todo elemental flutua (também com Raízes Elementais e Base Sólida)
  });
})();
