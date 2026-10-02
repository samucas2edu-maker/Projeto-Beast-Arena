'use strict';
// =============================================================
// ABERRAÇÕES (v0.28) — experiências de laboratório que deram errado: carne remendada (retalhos de cores diferentes,
// costurados com pontos), parafusos e cintas de metal, frascos e mangueiras de mutagênico verde, ataduras, vidro e
// partes que não combinam (um olho enorme e outros pequenos, uma pinça de osso e outra de metal, um braço gigante e
// outro de bebê).
// 5 bases: Massa Pulsante (monte de retalhos com um frasco espetado), Aranha (o abdômen é um pote de vidro com gosma),
// Verme (anéis de cores diferentes, grampo, costura, atadura e uma mangueira), Gosma (a gosma que fugiu de um frasco
// quebrado) e Olho Gigante (olho com veias, pálpebra costurada, moldura de metal e o nervo pendurado; flutua).
// Cabeça = olhos múltiplos (de tamanhos diferentes, um costurado), bocarra (dentes tortos, alguns de metal), pedúnculos
// oculares (um enfaixado), cabeça bulbosa (cérebro num pote de vidro) e mandíbulas laterais (uma é prótese de metal);
// braços = tentáculos (com grampo), pinças desiguais, braços desiguais, ferrões (seringas) e garras tortas (com
// atadura); pernas = base de tentáculos, patas de aranha (duas de metal), corpo rastejante (com rastro de gosma),
// pernas dobradas (uma com tala de metal) e cauda serrilhada (dentes de osso e de metal).
// Golpe e conjuração com os apêndices (Models.kit.handTarget/ik2): a pinça, o punho e as garras vão até o alvo, o
// tentáculo chicoteia esticado e a seringa espeta.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, spike, flame, drop, ember, bubble, zigSpike, spark, rockCluster, crystalCluster,
    v3, ik2, handTarget, casting, clawsAlong } = Models.kit;

  // ---------------- remendos de laboratório ----------------
  // ponto na superfície de um elipsoide (centro c, raios r) na direção d, um pouco para fora
  function onSurf(c, r, d, out = 0.12) {
    const u = v3.norm(d), t = 1 / Math.sqrt((u[0] / r[0]) ** 2 + (u[1] / r[1]) ** 2 + (u[2] / r[2]) ** 2);
    return v3.add(c, v3.mul(u, t + out));
  }
  // costura sobre um elipsoide, da direção d0 à d1: a linha e os pontos atravessados
  function seam(B, c, r, d0, d1, n, g) {
    const pts = [];
    for (let i = 0; i <= n; i++) pts.push(onSurf(c, r, v3.mix(v3.norm(d0), v3.norm(d1), i / n)));
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[i + 1];
      B.C(a[0], a[1], a[2], b[0], b[1], b[2], 0.2, 0.2, M.dark, { k: 0, g });
      const m = v3.mix(a, b, 0.5), u = v3.norm(v3.sub(b, a)), side = v3.mul(v3.norm(v3.cross(u, v3.sub(m, c))), 0.6);
      const p = v3.add(m, side), q = v3.sub(m, side);
      B.C(p[0], p[1], p[2], q[0], q[1], q[2], 0.17, 0.17, M.dark, { k: 0, g });
    }
  }
  // parafuso de metal saindo da carne (dir = para fora)
  function screw(B, p, dir, len, g) {
    const u = v3.norm(dir), t = v3.add(p, v3.mul(u, len)), t2 = v3.add(t, v3.mul(u, 0.4));
    B.C(p[0], p[1], p[2], t[0], t[1], t[2], 0.42, 0.42, M.steel, { k: 0, g });
    B.C(t[0], t[1], t[2], t2[0], t2[1], t2[2], 0.78, 0.78, M.steel, { k: 0, g });
  }
  // frasco espetado: o mutagênico verde embaixo, o vidro em cima e a tampa de metal
  function vial(B, p, dir, len, r, g) {
    const u = v3.norm(dir), m = v3.add(p, v3.mul(u, len * 0.55)), e = v3.add(p, v3.mul(u, len)), cap = v3.add(e, v3.mul(u, 0.55));
    B.C(p[0], p[1], p[2], m[0], m[1], m[2], r, r, M.goo, { k: 0.1, g });
    B.C(m[0], m[1], m[2], e[0], e[1], e[2], r, r, M.glass, { k: 0.1, g });
    B.C(e[0], e[1], e[2], cap[0], cap[1], cap[2], r * 1.12, r * 1.12, M.steel, { k: 0, g });
  }
  // mangueira de mutagênico entre dois pontos, arqueada para cima
  function hose(B, a, b, lift, r, g) {
    const m = v3.add(v3.mix(a, b, 0.5), [0, lift, 0]);
    B.limb([a, v3.add(v3.mix(a, b, 0.25), [0, lift * 0.75, 0]), m, v3.add(v3.mix(a, b, 0.75), [0, lift * 0.75, 0]), b], r, r, M.goo, { k: 0.3, g });
  }
  // cinta (grampo, atadura) em volta de um osso de a para b, no ponto t
  function band(B, a, b, t, r, w, mat, g) {
    const u = v3.norm(v3.sub(b, a)), c = v3.mix(a, b, t), p = v3.sub(c, v3.mul(u, w)), q = v3.add(c, v3.mul(u, w));
    B.C(p[0], p[1], p[2], q[0], q[1], q[2], r, r, mat, { k: 0.1, g });
  }
  const veins = (s, cy) => (x, y) => { const a = Math.atan2(y / s - cy, x / s); return Math.abs(Math.sin(a * 4.5 + Math.hypot(x / s, y / s - cy) * 0.9)) < 0.13; };

  // ---------------- bases ----------------
  function baseMassa(B, P, pose, lean) {
    const cy = P.legs === 1 || P.legs === 3 ? 9 : 7.6, pu = Math.abs(pose.walk || 0) * 0.35 + (pose.breath ? 0.25 : 0), z = lean;
    const C = [0, cy, z], R = [5.4 + pu * 0.4, 5.0 + pu * 0.4, 5.2];
    B.E(C[0], C[1], C[2], R[0], R[1], R[2], M.body, { g: G.body });
    B.E(-3.6, cy + 1.6, z - 0.6, 3.1, 2.9, 2.9, M.flesh, { k: 1.0, g: G.seg });                    // retalho de carne rosada
    B.E(3.5, cy + 2.4, z - 1.0, 3.2 + pu, 3.1 + pu, 3.1, M.body2, { k: 1.0, g: G.seg + 1 });       // tumor que pulsa
    B.E(1.4, cy - 2.6, z + 2.6, 2.2, 1.8, 1.8, M.flesh, { k: 0.8, g: G.seg + 2 });                 // retalho de baixo
    seam(B, C, R, [-0.2, 0.95, 0.25], [-0.85, 0.15, 0.5], 4, G.body);                                // costuras
    seam(B, C, R, [0.5, 0.8, 0.3], [0.95, -0.2, 0.25], 3, G.body);
    vial(B, [1.0, cy + 4.2, z - 1.6], [0.35, 1, -0.25], 3.6, 0.95, G.deco);                          // frasco espetado no alto
    hose(B, [1.6, cy + 7.6, z - 2.6], [-2.6, cy + 3.8, z - 4.0], 1.6, 0.42, G.deco);                 // mangueira até a carne
    screw(B, onSurf(C, R, [-0.95, -0.25, 0.2], -0.1), [-1, -0.1, 0.2], 1.0, G.deco);
    return { face: { c: [0, cy, z], r: R, k: 1 }, arms: { at: (sd) => [sd * 4.6, cy, 0], k: 1 }, legs: { cy, z: 0, floor: 0, k: 1 },
      spots: [[4.8, cy + 2.2, -0.6 + z], [-4.6, cy + 3.0, -1.2 + z], [-1.0, cy + 4.6, -2.8 + z]], cast: [0, cy - 0.6, z + 8.4], hover: 0 };
  }
  // aranha: o abdômen é um pote de vidro com o mutagênico (o líquido embaixo, o vidro em cima), com cintas e a válvula
  function baseAranha(B, P, pose, lean) {
    const cy = P.legs === 1 || P.legs === 3 ? 9 : 7.8, z = lean;
    const C = [0, cy - 0.4, 2.0 + z], R = [4.2, 3.6, 3.8];
    B.E(C[0], C[1], C[2], R[0], R[1], R[2], M.body, { g: G.body });                                   // cefalotórax
    seam(B, C, R, [0, 1, -0.3], [0, 0.6, 0.8], 3, G.body);
    const A = [0, cy + 2.6, -4.6];
    B.E(A[0], A[1] - 0.3, A[2], 4.6, 4.2, 5.0, M.goo, { k: 0.3, g: G.seg });
    B.E(A[0], A[1] + 1.1, A[2] + 0.1, 4.8, 4.3, 5.1, M.glass, { k: 0.3, g: G.seg + 1 });
    for (const dz of [-2.2, 1.8]) B.T(A[0], A[1] - 0.1, A[2] + dz, 4.7 * Math.sqrt(1 - (dz / 5.4) ** 2), 0.5, M.steel, { k: 0, g: G.deco, rot: [0, 90, 0] });
    B.C(A[0], A[1], A[2] - 5.0, A[0], A[1] - 0.2, A[2] - 6.4, 1.1, 1.1, M.steel, { k: 0, g: G.deco });       // válvula
    hose(B, [A[0] + 1.2, A[1] + 3.6, A[2] - 1.4], [C[0] + 1.0, C[1] + 3.0, C[2] - 1.2], 1.4, 0.4, G.deco);
    return { face: { c: C, r: R, k: 0.78 }, arms: { at: (sd) => [sd * 3.6, cy - 0.6, 2.4 + z], k: 0.85 }, legs: { cy: cy - 0.4, z: 0.6, floor: 0, k: 0.95 },
      spots: [[3.4, cy + 4.6, -2.8], [-3.6, cy + 4.0, -3.6], [0, cy + 6.6, -5.4]], cast: [0, cy - 1.2, z + 8.6], hover: 0 };
  }
  // verme: anéis de cores diferentes; um grampo de ferrugem, uma costura e uma atadura nas juntas e uma mangueira nas costas
  function baseVerme(B, P, pose, lean) {
    const sw = (pose.walk || 0) * 0.6;
    const segs = [[0, 3.2, -0.8, 4.4, M.body], [sw * 0.5, 6.6, -1.6, 4.0, M.flesh], [sw, 9.8, -1.0, 3.7, M.body2], [sw * 0.6, 12.8, 0.6 + lean * 0.5, 3.5, M.body]];
    segs.forEach(([x, y, z, r, mat], i) => B.E(x, y, z, r, r * 0.95, r, mat, { k: 1.0, g: G.seg + i }));
    const J = (i) => v3.mix(segs[i], segs[i + 1], 0.5);
    const j0 = J(0), j1 = J(1), j2 = J(2);
    B.T(j0[0], j0[1], j0[2], 3.7, 0.55, M.rust, { k: 0.1, g: G.deco });                               // grampo de ferrugem
    B.T(j1[0], j1[1], j1[2], 3.5, 0.22, M.dark, { k: 0, g: G.deco });                                 // costura em volta
    for (let i = 0; i < 6; i++) { const a = -0.9 + i * 0.36; const x = j1[0] + Math.sin(a) * 3.55, zz = j1[2] + Math.cos(a) * 3.55; B.C(x, j1[1] - 0.6, zz, x, j1[1] + 0.6, zz, 0.17, 0.17, M.dark, { k: 0, g: G.deco }); }
    B.C(j2[0], j2[1] - 0.6, j2[2], j2[0], j2[1] + 0.7, j2[2], 3.45, 3.3, M.bandage, { k: 0.3, g: G.deco }); // atadura
    hose(B, [segs[0][0] + 1.6, segs[0][1] + 1.6, segs[0][2] - 3.8], [segs[3][0] + 1.0, segs[3][1] - 0.6, segs[3][2] - 3.0], -0.4, 0.42, G.deco);
    const top = segs[3];
    B.E(top[0], top[1] + 0.2, top[2] + 2.4, 2.6, 2.4, 1.6, M.belly, { k: 1.2, g: G.head });                // rosto claro
    return { face: { c: [top[0], top[1], top[2] + lean * 0.3], r: [3.5, 3.3, 3.5], k: 0.7 }, arms: { at: (sd) => [sd * 3.6 + sw, 9.6, -0.4], k: 0.8 }, legs: { cy: 3.6, z: -0.8, floor: 0, k: 0.9 },
      spots: [[3.2, 7.6, 0.4], [-3.0, 10.8, 0.6], [2.6, 3.8, 2.8]], cast: [0, 9.4, 6.8 + lean * 0.5], hover: 0 };
  }
  // gosma: a gosma que fugiu de um béquer (o vidro quebrado embaixo, com a escala e os cacos na borda) e escorre por
  // cima dele, com bolhas de mutagênico aceso, um osso e um parafuso boiando
  function baseGosma(B, P, pose, lean) {
    const wob = (pose.walk || 0) * 0.5;
    B.C(0, 0.2, 0, 0, 3.4, 0, 5.8, 6.1, M.glass, { k: 0.2, g: G.tail });                                  // o béquer
    for (let i = 0; i < 8; i++) {                                                                            // cacos da borda
      const a = (i / 8) * Math.PI * 2 + 0.35, h = [2.4, 0.9, 1.7, 0.7, 2.6, 1.2, 0.8, 2.0][i];
      spike(B, Math.cos(a) * 5.9, 3.2, Math.sin(a) * 5.9, Math.cos(a) * 6.2, 3.2 + h, Math.sin(a) * 6.2, 0.8, M.glass, { k: 0.1, g: G.tail });
    }
    for (const y of [1.0, 1.8, 2.6]) B.X(2.4, y, 5.6, y === 1.8 ? 1.0 : 0.6, 0.16, 0.15, 0.05, M.white, { k: 0, g: G.deco, rot: [24, 0, 0] });   // escala
    B.E(0, 5.6 + wob * 0.4, lean * 0.3, 6.4 - wob, 4.2 + wob, 6.0, M.body, { g: G.body });                 // a gosma
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.9; B.C(Math.cos(a) * 5.4, 4.0, Math.sin(a) * 5.4, Math.cos(a) * 6.5, 1.6 + (i % 3) * 0.6, Math.sin(a) * 6.5, 1.0, 0.45, M.body, { k: 0.6, g: G.body }); }   // escorrendo pelo vidro
    for (const [x, y, z, r] of [[-3.4, 7.4, 3.0, 1.0], [3.8, 5.0, 3.6, 0.8], [1.2, 8.6, 1.6, 0.7], [-4.6, 4.6, 2.2, 0.6]]) B.E(x, y, z, r, r, r, M.goo, { k: 0, g: G.deco });   // bolhas de mutagênico
    B.E(-2.2, 8.4, 2.4, 1.2, 0.8, 0.9, M.white, { k: 0, g: G.deco });                                       // brilho
    B.C(-3.6, 6.6, 3.0, -5.4, 9.2, 2.0, 0.45, 0.45, M.bone, { k: 0, g: G.deco });                           // osso boiando
    B.E(-5.4, 9.2, 2.0, 0.75, 0.75, 0.75, M.bone, { k: 0.2, g: G.deco });
    screw(B, [3.4, 8.0, 2.2], [0.4, 1, 0.5], 1.3, G.deco);
    return { face: { c: [0, 6.0, 1.0 + lean], r: [5.6, 3.8, 5.2], k: 0.85 }, arms: { at: (sd) => [sd * 5.6, 5.8, 0.4], k: 0.9 }, legs: { cy: 3.4, z: 0, floor: 0, k: 0.95 },
      spots: [[4.6, 7.0, -1.0], [-4.8, 6.4, -1.4], [0, 9.2, -2.2]], cast: [0, 5.6, 8.6], hover: 0 };
  }
  // olho gigante: o olho com veias, a pálpebra costurada, a moldura de metal com parafusos e o nervo pendurado com fios
  function baseOcular(B, P, pose, lean) {
    const s = B.s, cy = 12.0 + (pose.walk ? Math.abs(pose.walk) * 0.6 : 0), z = lean, bl = pose.blink ? 1 : 0;
    B.E(0, cy, -0.6, 5.4, 5.4, 5.2, M.body, { g: G.body });                                              // a carne atrás
    B.E(0, cy + 0.2, 2.4 + z, 4.6, 4.6, 3.8, M.white, { k: 0.6, g: G.head, mat2: M.pink, pat: veins(s, cy + 0.2) });
    if (!bl) {
      B.E(0, cy + 0.2, 5.6 + z, 2.6, 2.6, 0.9, M.acc, { k: 0, g: G.head });                                // íris
      B.E(0, cy + 0.2, 6.3 + z, 1.3, 1.3, 0.5, M.dark, { k: 0, g: G.head });                               // pupila
    }
    B.E(0, cy + 2.2 - bl * 2.0, 4.2 + z, 4.4, 1.6 + bl * 0.8, 2.4, M.body2, { k: 0.5, g: G.ear });         // pálpebra (fecha ao piscar)
    for (let i = 0; i < 4; i++) { const x = -2.4 + i * 1.6; B.C(x, cy + 2.9 - bl * 2.0, 6.0 + z, x + 0.2, cy + 4.0 - bl * 2.0, 5.2 + z, 0.17, 0.17, M.dark, { k: 0, g: G.ear }); }
    B.T(0, cy + 0.2, 1.2 + z, 5.6, 0.55, M.steel, { k: 0, g: G.deco, rot: [0, 90, 0] });                 // moldura de metal
    for (const [x, y] of [[4.0, 4.0], [-4.0, 4.0], [4.0, -3.6], [-4.0, -3.6]]) screw(B, [x * 0.98, cy + 0.2 + y * 0.98, 1.4 + z], [x, y, 2.0], 0.7, G.deco);
    const nv = [[0, cy - 4.0, -1.6], [0.8, cy - 6.6, -2.8], [-0.4, cy - 8.4, -2.2]];                       // o nervo pendurado
    B.limb(nv, 1.5, 0.7, M.flesh, { k: 0.6, g: G.tail });
    for (const [dx, dz, mat] of [[0.7, 0.5, M.steel], [-0.6, 0.3, M.rust], [0.1, -0.6, M.steel]]) B.C(nv[2][0], nv[2][1], nv[2][2], nv[2][0] + dx, nv[2][1] - 1.8, nv[2][2] + dz, 0.22, 0.18, mat, { k: 0, g: G.tail });
    return { face: { c: [0, cy, z], r: [5.8, 5.8, 5.6], k: 1, bigEye: true }, arms: { at: (sd) => [sd * 4.8, cy - 0.6, 0], k: 0.95 }, legs: { cy: cy - 3.6, z: -0.4, floor: 5.2, k: 0.9 },
      spots: [[4.2, cy + 3.4, 1.4], [-4.4, cy + 2.8, 1.2], [3.2, cy - 3.6, 2.4]], cast: [0, cy - 2.0, z + 9.0], hover: 5 };
  }
  const BASES = [baseMassa, baseAranha, baseVerme, baseGosma, baseOcular];

  // ---------------- cabeça ----------------
  function face(B, P, F) {
    const s = B.s, [rx, ry, rz] = F.r;
    B.push(F.c, 0, 0, 0, F.k);
    const ex = rx / F.k, ey = ry / F.k, ez = rz / F.k, fz = ez * 0.92, C0 = [0, 0, 0], R0 = [ex, ey, ez];
    switch (P.head) {
      case 0: { // olhos múltiplos: um enorme, uns médios, uns pequenos e um costurado
        const EYES = F.bigEye ? [[3.6, 4.2, 0.9], [-4.2, 3.0, 0.7], [-3.4, -4.0, 0.6], [4.4, -2.6, 0.55]]
          : [[-1.7, 1.2, 1.55], [2.2, 2.4, 0.95], [2.9, -0.5, 0.7], [-3.6, -1.4, 0.6], [0.6, -1.4, 0.5]];
        EYES.forEach(([x, y, r], i) => {
          const p = onSurf(C0, R0, [x / ex, y / ey, 0.9], -r * 0.35), nrm = v3.norm(v3.sub(p, C0));
          B.E(p[0], p[1], p[2], r, r, r, M.white, { k: 0.2, g: G.deco });
          const q = v3.add(p, v3.mul(nrm, r * 0.95));
          B.eye(q[0], q[1], q[2], nrm[0], nrm[1], nrm[2], eyePattern(r > 1.2 ? 'normal' : r > 0.8 ? 'normal' : 'dot', r > 1.2 ? 1.4 : 0.8, 0, 0));
        });
        // um olho costurado (fechado com pontos)
        const sp = onSurf(C0, R0, F.bigEye ? [-0.2, -0.85, 0.5] : [-0.75, 0.75, 0.6]), sn = v3.norm(sp);
        B.eye(sp[0], sp[1], sp[2], sn[0], sn[1], sn[2], eyePattern('closed', 1.3, 0, 0));
        for (const dx of [-0.6, 0, 0.6]) B.C(sp[0] + dx, sp[1] - 0.55, sp[2] + 0.1, sp[0] + dx, sp[1] + 0.55, sp[2] + 0.1, 0.16, 0.16, M.dark, { k: 0, g: G.deco });
        break;
      }
      case 1: { // bocarra: rasgada de um lado a outro, dentes tortos (alguns de metal), os cantos costurados
        const my = F.bigEye ? -4.0 : -1.0, mz = F.bigEye ? fz * 0.82 : fz - 0.3, mw = F.bigEye ? 2.8 : ex * 0.62;
        B.E(0, my, mz, mw, 1.25, 1.0, M.dark, { k: 0.2, g: G.deco });
        for (let i = 0; i < 6; i++) {
          const x = -mw * 0.8 + i * mw * 0.32, metal = i === 1 || i === 4;
          B.C(x, my + 1.0, mz + 0.55, x + 0.15, my + (i % 2 ? -0.1 : 0.2), mz + 0.75, 0.42, 0.1, metal ? M.steel : M.claw, { k: 0, g: G.deco });
          if (i < 5) B.C(x + mw * 0.16, my - 1.0, mz + 0.5, x + mw * 0.16, my - 0.1, mz + 0.7, 0.36, 0.1, M.claw, { k: 0, g: G.deco });
        }
        for (const sd of [1, -1]) B.C(sd * (mw + 0.1), my - 0.6, mz, sd * (mw + 0.1), my + 0.6, mz, 0.17, 0.17, M.dark, { k: 0, g: G.deco });
        if (!F.bigEye) {                                                                                     // olhos que não combinam
          B.eye(-2.0, 1.8, fz, -0.2, 0.2, 1, eyePattern('angry', 1.3, 0, 0));
          B.eye(2.2, 2.2, fz - 0.4, 0.25, 0.25, 1, eyePattern('dot', 0.8, 0, 0));
        }
        break;
      }
      case 2: { // pedúnculos oculares: três hastes de alturas diferentes, uma enfaixada; os olhos de tamanhos diferentes
        const base = F.bigEye ? 5.2 : 3;
        [[-2.6, 4.6, 1.0], [0.4, 7.0, 1.6], [3.0, 5.4, 0.8]].forEach(([x, h, r], i) => {
          const a = [x * 0.6, base, 0], m = [x, base + h * 0.55, 0.6], t = [x * 1.1, base + h, 1.0];
          B.limb([a, m, t], 0.55, 0.45, M.body, { k: 0.6, g: G.deco });
          if (i === 0) band(B, a, m, 0.6, 0.75, 0.55, M.bandage, G.deco);
          B.E(t[0], t[1] + r * 0.6, t[2] + 0.2, r * 1.15, r * 1.15, r * 1.15, M.white, { k: 0, g: G.deco });
          B.eye(t[0], t[1] + r * 0.6, t[2] + 0.2 + r * 1.1, 0, 0.1, 1, eyePattern(r > 1.2 ? 'normal' : 'dot', r > 1.2 ? 1.3 : 0.8, 0, 0));
        });
        break;
      }
      case 3: { // cabeça bulbosa: o cérebro num pote de vidro, com aro de metal e parafusos
        const by = F.bigEye ? 5.6 : ey * 0.9;
        B.E(0, by + 0.4, -1.4, 4.5, 3.6, 4.2, M.glass, { k: 0.4, g: G.ear });                              // o vidro (aparece em volta)
        B.E(0, by, -0.3, 3.6, 2.7, 3.4, M.pink, { k: 1.0, g: G.head, mat2: M.flesh, pat: (x, y, z) => Math.sin(x * 2.4 / s + Math.sin(z * 2 / s)) > 0.7 });
        B.T(0, by - 1.6, -0.6, 4.0, 0.55, M.steel, { k: 0.1, g: G.deco });
        for (const a of [0.6, 2.2, 3.8]) screw(B, [Math.cos(a) * 4.0, by - 1.6, -0.6 + Math.sin(a) * 4.0], [Math.cos(a), 0.3, Math.sin(a)], 0.6, G.deco);
        if (!F.bigEye) {
          B.eye(-1.6, 0.6, fz, -0.15, 0.1, 1, eyePattern('dot', 1.2, 0, 0));
          B.eye(1.8, 0.2, fz, 0.15, 0.1, 1, eyePattern('normal', 0.8, 0, 0));
        }
        break;
      }
      default: { // mandíbulas laterais: uma de osso e a outra uma prótese de metal parafusada
        const y0 = F.bigEye ? -3.2 : -1.6, z0 = F.bigEye ? fz * 0.7 : fz - 0.6;
        for (const sd of [1, -1]) {
          const metal = sd > 0, pts = [[sd * 2.2, y0, z0], [sd * 3.8, y0 - 0.8, z0 + 2.0], [sd * 2.0, y0 - 1.6, z0 + 3.4]];
          B.limb(pts, metal ? 0.75 : 0.85, 0.22, metal ? M.steel : M.horn, { k: 0.3, g: G.deco });
          if (metal) screw(B, [sd * 2.6, y0 + 0.2, z0 + 0.4], [sd, 0.2, 0.6], 0.6, G.deco);
        }
        if (!F.bigEye) {
          B.eye(-1.9, 1.4, fz, -0.2, 0.15, 1, eyePattern('normal', 1.3, 0, 0));
          B.eye(1.7, 1.9, fz - 0.3, 0.2, 0.2, 1, eyePattern('dot', 0.8, 0, 0));
        }
        break;
      }
    }
    B.pop();
  }

  // ---------------- braços (apêndices) ----------------
  // garra de duas pontas (pinça): a de cima fixa e a de baixo abre no golpe
  function pincer(B, el, hand, sc, open, mat, g) {
    const u = v3.norm(v3.sub(hand, el));
    let up = v3.sub([0, 1, 0], v3.mul(u, u[1]));
    up = v3.len(up) > 1e-3 ? v3.norm(up) : [0, 0, 1];
    B.E(hand[0], hand[1], hand[2], 1.4 * sc, 1.25 * sc, 1.4 * sc, mat, { k: 0.4, g });
    const jaw = (ang, len, r) => {
      const d = v3.norm(v3.add(v3.mul(u, Math.cos(ang)), v3.mul(up, Math.sin(ang)))), b0 = v3.add(hand, v3.mul(d, 0.8 * sc)), t = v3.add(hand, v3.mul(d, len * sc));
      B.C(b0[0], b0[1], b0[2], t[0], t[1], t[2], r * sc, 0.15, mat, { k: 0.2, g });
    };
    jaw(0.35, 3.2, 0.85);
    jaw(-0.25 - open * 0.75, 2.6, 0.7);
  }
  function arms(B, P, A, pose, lean) {
    const atk = pose.ko > 0 ? 0 : pose.atk || 0, wob = pose.walk || 0;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR, w = wob * sd, lead = sd < 0;
      const st = atk > 0 ? Math.min(1, atk) * (lead ? 1 : 0.3) : 0, cs = atk < 0 ? Math.min(1, -atk) : 0;
      B.push(A.at(sd), 0, 0, 0, A.k || 1);
      const sh = [0, 0.4, 1.0 + lean * 0.4];
      switch (P.arms) {
        case 0: { // tentáculos: o da frente chicoteia esticado até o alvo; na conjuração sobem enrolando; um tem grampo
          const rest = [[0, 1, 1 + lean], [sd * 2.8, 3 + w, 2.4], [sd * 4.4, 0.6, 3.6], [sd * 3.8, -2 + w, 4.6]];
          const hit = [[0, 1, 1 + lean], [sd * 1.4, 1.6, 4.0], [sd * 0.8, 0.8, 7.4], [sd * 0.2, 0.2, 10.4]];
          const up = [[0, 1, 1 + lean], [sd * 2.0, 4.2, 2.0], [sd * 2.6, 7.0, 2.8], [sd * 1.4, 8.2, 4.2]];
          const pts = rest.map((p, i) => v3.mix(v3.mix(p, hit[i], st), up[i], cs));
          B.limb(pts, 1.3, 0.45, M.body2, { k: 0.8, g });
          for (let i = 1; i < 3; i++) { const m = v3.mix(pts[i], pts[i + 1], 0.5); B.E(m[0], m[1] - 0.75, m[2], 0.42, 0.32, 0.42, M.flesh, { k: 0, g }); }   // ventosas
          if (sd > 0) band(B, pts[0], pts[1], 0.75, 1.3, 0.45, M.rust, g);
          break;
        }
        case 1: { // pinças desiguais: a da frente é grande e de osso, a outra pequena e de metal (com o parafuso no cotovelo)
          const big = lead, sc = big ? 1.25 : 0.8, mat = big ? M.horn : M.steel, L = 2.6 * sc;
          const tgt = handTarget(pose, sd, sh, [sd * 2.8, -1.2, 4.4], 2 * L * 0.95, { strikeY: -0.1, castY: 0.15 });
          const { el, hand } = ik2(sh, tgt, L, L, [sd, -0.3, -0.4]);
          B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], 0.95 * sc, 0.85 * sc, mat, { k: 0.5, g });
          B.C(el[0], el[1], el[2], hand[0], hand[1], hand[2], 0.85 * sc, 0.75 * sc, mat, { k: 0.4, g });
          if (!big) B.E(el[0], el[1], el[2], 0.7, 0.7, 0.7, M.rust, { k: 0, g });
          pincer(B, el, hand, sc, st > 0 ? st : cs * 0.6, mat, g);
          break;
        }
        case 2: { // braços desiguais: o da frente enorme (com a costura no ombro) e o outro de bebê
          const big = lead, sc = big ? 1 : 0.42, L1 = (big ? 3.2 : 2.6) * sc, L2 = (big ? 3.0 : 2.4) * sc;
          const tgt = handTarget(pose, sd, sh, big ? [sd * 3.0, -3.0, 3.0] : [sd * 1.2, -0.8, 1.8], (L1 + L2) * 0.95, { strikeY: -0.15, castY: 0.1 });
          const { el, hand } = ik2(sh, tgt, L1, L2, [sd, -0.4, -0.5]);
          const r = big ? 1.9 : 0.55;
          if (big) { B.E(sh[0], sh[1] + 0.3, sh[2], 2.2, 2.0, 2.2, M.flesh, { k: 0.6, g }); B.T(sh[0], sh[1] + 0.3, sh[2], 2.1, 0.2, M.dark, { k: 0, g, rot: [0, 0, 90] }); }
          B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], r, r * 0.88, big ? M.body : M.flesh, { k: 0.6, g });
          B.C(el[0], el[1], el[2], hand[0], hand[1], hand[2], r * 0.88, r * 0.8, big ? M.body : M.flesh, { k: 0.5, g });
          B.E(hand[0], hand[1], hand[2], r * 1.15, r * 1.05, r * 1.15, big ? M.body2 : M.flesh, { k: 0.4, g });
          if (big) clawsAlong(B, el, hand, 3, 1.0, 0.42, M.claw, g, 1.4, 0.3);
          break;
        }
        case 3: { // ferrões: seringas de vidro com o mutagênico e a agulha de metal; o da frente espeta o alvo
          const el = v3.mix(v3.mix([sd * 2.2, 3.4, 1.6], [sd * 1.4, 1.4, 3.8], st), [sd * 1.8, 4.4, 1.2], cs);
          const dir = v3.norm(v3.mix(v3.mix([sd * 0.2, 0.6, 0.8], [0, -0.05, 1], st), [sd * 0.1, 1, 0.25], cs));
          B.limb([[0, 0.4, 0.6 + lean], v3.mix([0, 0.4, 0.6], el, 0.5).map((v, i) => v + (i === 1 ? 0.8 : 0)), el], 1.0, 0.75, M.body2, { k: 0.6, g });
          const b0 = el, b1 = v3.add(el, v3.mul(dir, 1.6)), b2 = v3.add(el, v3.mul(dir, 3.4)), tip = v3.add(b2, v3.mul(dir, 2.4));
          B.C(b0[0], b0[1], b0[2], b1[0], b1[1], b1[2], 0.85, 0.85, M.goo, { k: 0.1, g });
          B.C(b1[0], b1[1], b1[2], b2[0], b2[1], b2[2], 0.85, 0.85, M.glass, { k: 0.1, g });
          B.C(b2[0], b2[1], b2[2], tip[0], tip[1], tip[2], 0.3, 0.08, M.steel, { k: 0, g });
          const pl = v3.sub(el, v3.mul(dir, 0.35));
          B.C(pl[0], pl[1], pl[2], el[0], el[1], el[2], 1.2, 1.2, M.steel, { k: 0, g });
          break;
        }
        default: { // garras tortas: braço ossudo com ataduras e três garras tortas
          const L = 2.5;
          const tgt = handTarget(pose, sd, sh, [sd * 2.4, -2.6, 3.8], 2 * L * 0.95, { strikeY: -0.15, castY: 0.1 });
          const { el, hand } = ik2(sh, tgt, L, L, [sd, -0.3, -0.5]);
          B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], 0.95, 0.8, M.body, { k: 0.6, g });
          B.C(el[0], el[1], el[2], hand[0], hand[1], hand[2], 0.8, 0.75, M.body, { k: 0.5, g });
          band(B, el, hand, 0.35, 0.95, 0.4, M.bandage, g);
          band(B, el, hand, 0.7, 0.9, 0.3, M.bandage, g);
          B.E(hand[0], hand[1], hand[2], 0.95, 0.9, 0.95, M.body2, { k: 0.4, g });
          clawsAlong(B, el, hand, 3, 1.9, 0.4, M.claw, g, 1.3, 0.55);
          break;
        }
      }
      B.pop();
    }
    if (casting(pose) && A.cast) B.E(A.cast[0], A.cast[1], A.cast[2], 1.3, 1.3, 1.3, M.goo, { k: 0, g: G.deco });   // o mutagênico juntando
  }

  // ---------------- pernas ----------------
  function legs(B, P, L, pose) {
    const wob = pose.walk || 0, cy = L.cy, z0 = L.z, f = L.floor, k = L.k;
    switch (P.legs) {
      case 0: // base de tentáculos (um com grampo)
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * Math.PI * 2 + 0.3, x = Math.cos(a) * 3.8 * k, z = Math.sin(a) * 3.8 * k + z0;
          const pts = [[x, cy - 3 * k, z], [x * 1.4 + wob * (i % 2 ? 1 : -1), f + 2.4, z * 1.4], [x * 1.9, f + 0.6, z * 1.9 + 1]];
          B.limb(pts, 1.3 * k, 0.5, M.body2, { k: 0.8, g: G.tail });
          if (i === 1) band(B, pts[0], pts[1], 0.6, 1.25 * k, 0.4, M.rust, G.tail);
        }
        break;
      case 1: // patas de aranha: duas de metal (hastes com juntas)
        for (const sd of [1, -1]) for (let i = 0; i < 3; i++) {
          const z = (2.6 - i * 2.6) * k + z0, ph = (i % 2 ? 1 : -1) * wob * sd, metal = (sd > 0 && i === 1) || (sd < 0 && i === 2);
          const pts = [[sd * 3.6 * k, cy, z], [sd * 7.2 * k, cy + 3 * k + ph, z + ph], [sd * 8.6 * k, f + 0.4, z * 1.3]];
          B.limb(pts, (metal ? 0.42 : 0.6) * k, 0.3, metal ? M.steel : M.dark, { k: 0.3, g: sd > 0 ? G.fl : G.fr });
          if (metal) B.E(pts[1][0], pts[1][1], pts[1][2], 0.7 * k, 0.7 * k, 0.7 * k, M.rust, { k: 0, g: sd > 0 ? G.fl : G.fr });
        }
        break;
      case 2: // corpo rastejante: o pé de lesma e o rastro de gosma
        B.E(0, f + 2.2 * k, z0, 6.4 * k, 2.2 * k, 7 * k, M.body2, { k: 1.4, g: G.tail });
        B.E(wob * 0.4, f + 0.15, z0 - 7.4 * k, 3.0 * k, 0.3, 3.6 * k, M.goo, { k: 0.3, g: G.tail });
        break;
      case 3: // pernas dobradas: uma tem a tala de metal parafusada
        for (const sd of [1, -1]) {
          const gg = sd > 0 ? G.hl : G.hr, pts = [[sd * 3.6 * k, cy - 1, z0 - 1], [sd * 6 * k, cy + 4 * k + wob * sd, z0 - 4 * k], [sd * 6.4 * k, f + 0.6, z0 - 1.4 + wob * sd * 1.6]];
          B.limb(pts, 1.2 * k, 0.6, M.body2, { k: 0.5, g: gg });
          if (sd < 0) {
            for (const off of [0.9, -0.9]) { const a = v3.add(pts[1], [0, -0.4, off * k]), b = v3.add(pts[2], [0, 1.0, off * k * 0.6]); B.C(a[0], a[1], a[2], b[0], b[1], b[2], 0.25, 0.25, M.steel, { k: 0, g: gg }); }
            band(B, pts[1], pts[2], 0.3, 1.0 * k, 0.3, M.steel, gg);
            band(B, pts[1], pts[2], 0.75, 0.8 * k, 0.3, M.steel, gg);
          }
        }
        break;
      default: { // cauda serrilhada: dentes de osso e de metal
        const pts = [[0, cy - 1, z0 - 4 * k], [wob * 1.6, f + 3.4, z0 - 8 * k], [wob * 2.6, f + 2.4, z0 - 11.4 * k]];
        B.limb(pts, 2.4 * k, 0.4, M.body, { k: 1, g: G.tail });
        for (let i = 0; i < 4; i++) spike(B, wob * (0.5 + i * 0.7), f + 4.8 - i * 0.6, z0 - (5.4 + i * 1.8) * k, wob * (0.5 + i * 0.7), f + 7.2 - i * 0.7, z0 - (6.0 + i * 1.8) * k, 0.8, i % 2 ? M.steel : M.horn, { g: G.tail });
        break;
      }
    }
  }

  // ---------------- parte especial (define o elemento) ----------------
  // Água "Bolsas de Muco": bolsas d'água grandes ligadas por uma mangueira, pingando.
  // Eletricidade "Nódulos Elétricos": eletrodos de metal espetados, com faíscas e um raio entre eles.
  // Fogo "Glândulas de Fogo": glândulas em brasa soltando chamas e um bico de metal cuspindo fogo.
  // Terra "Crostas Minerais": cristais e crostas de pedra brotando do corpo.
  function special(B, el, K) {
    const pts = K.spots;
    switch (el) {
      case 'water':
        pts.forEach(([x, y, z], i) => { bubble(B, x, y + 0.4, z, i === 0 ? 2.1 : 1.7); if (i === 0) drop(B, x + 0.4, y - 2.8, z + 0.6, 0.8); });
        B.limb([[pts[0][0], pts[0][1] + 1.8, pts[0][2]], [(pts[0][0] + pts[1][0]) / 2, Math.max(pts[0][1], pts[1][1]) + 4.0, (pts[0][2] + pts[1][2]) / 2 - 1.0], [pts[1][0], pts[1][1] + 1.6, pts[1][2]]], 0.4, 0.4, M.water, { k: 0.3, g: G.deco });
        break;
      case 'electric':
        pts.forEach(([x, y, z]) => {
          const d = v3.norm([x, 1.2, z + 0.5]);
          screw(B, [x, y, z], d, 1.4, G.deco);
          const t = v3.add([x, y, z], v3.mul(d, 2.0));
          spark(B, t[0], t[1], t[2], 1.0);
        });
        zigSpike(B, pts[0][0], pts[0][1] + 1.6, pts[0][2], pts[0][0] + 0.8, pts[0][1] + 5.6, pts[0][2] - 0.6, 0.8);
        zigSpike(B, pts[1][0], pts[1][1] + 1.6, pts[1][2], pts[1][0] - 0.8, pts[1][1] + 5.0, pts[1][2] - 0.6, 0.8, { dir: -1 });
        break;
      case 'fire':
        pts.forEach(([x, y, z], i) => {
          if (i === 2) {                                                                                     // bico de metal cuspindo fogo
            const d = v3.norm([x * 0.3, 0.4, 1]), e = v3.add([x, y, z], v3.mul(d, 1.4));
            B.C(x, y, z, e[0], e[1], e[2], 0.75, 0.55, M.steel, { k: 0, g: G.deco });
            flame(B, e[0], e[1], e[2], 3.2, 1.0, { back: -1.2 });
          } else { ember(B, x, y, z, 1.5); flame(B, x, y + 0.8, z - 0.2, 3.6, 1.1, { back: 0.5 }); }
        });
        break;
      default:
        pts.forEach(([x, y, z], i) => {
          rockCluster(B, x, y - 1.0, z, 1.3, 3, { spread: 0.9 });
          if (i < 2) crystalCluster(B, x, y + 0.2, z, 1.5, 3, { h: 3.6, ax: i ? -0.6 : 0.6, az: 0.4 });
        });
        break;
    }
  }

  function aberration(mon, pose) {
    const P = mon.parts, B = builder(mon.size);
    const lean = (pose.atk || 0) * 1.4;
    const K = (BASES[P.body] || baseMassa)(B, P, pose, lean);
    legs(B, P, K.legs, pose);
    face(B, P, K.face);
    arms(B, P, Object.assign({ cast: K.cast }, K.arms), pose, lean);
    special(B, mon.element, K);
    B.hover = K.hover;
    return B;
  }

  const SCALE = [1.1, 1.0, 1.0, 1.05, 0.95];
  Models.register('aberration', {
    build: aberration,
    scale: (mon) => SCALE[mon.parts.body] || 1.1,
    yaw: () => ({ front: 22, side: 90, back: 158 }),
    hovers: (mon) => mon.parts.body === 4,
  });
})();
