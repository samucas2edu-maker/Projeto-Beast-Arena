'use strict';
// =============================================================
// MONTARIAS (selas do Domador): criaturas feitas à mão para serem montadas, sem nada do gerador de
// monstros (partes, famílias, cores sorteadas, olhos de criatura). Cada uma tem modelo, cores, sela,
// arreio e passos próprios (dados das selas em js/data/jobs.js, campo mount.model):
//  - correndo: ciclo de RUN quadros (galope, trote, corrida de duas pernas, nado, voo...); o mapa avança
//    o quadro pela distância andada (gait.stride = células por ciclo);
//  - parada: respira e pisca; na água funda (as que nadam) rema com só o lombo e a cabeça de fora; as
//    que voam nunca pousam (v0.49): as aladas batem as asas no lugar (flaps/hoverPose) e as que flutuam
//    (o Dragão Celeste e o Peixe-Voador) pairam no próprio quadro parado;
//  - a sela é o assento do treinador: cada quadro sabe onde fica o assento (o treinador sobe e desce
//    com o passo). Montaria e treinador são desenhados à parte (a montaria uma vez para todo mundo que
//    tem a mesma sela) e juntados pela profundidade de cada pixel: o pescoço passa na frente das pernas
//    do treinador e o treinador na frente da garupa (ride).
// Mesma câmera do personagem (js/avatar.js), 8 direções. Unidade = 1 pixel; olha para +z; chão em y = 0.
// =============================================================

const Mounts = (() => {
  const { ell, cone, box, torus, rampHex } = Forge;
  const PITCH = 15;
  const YAW = { s: 0, se: 45, e: 90, ne: 135, n: 180, nw: -135, w: -90, sw: -45 };
  const DIRS = Object.keys(YAW);
  const RUN = 6;          // quadros por ciclo de corrida
  const SWIM = 4;         // quadros por ciclo de nado
  const RIDER_SEAT = 6.3; // altura do fundo do quadril do treinador sentado (js/avatar.js, pose ride)

  // ---------------- matrizes 3x3 (linha-maior) ----------------
  const mul3 = (a, b) => [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
  const tr3 = (a) => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
  const mulv = (a, v) => [a[0] * v[0] + a[1] * v[1] + a[2] * v[2], a[3] * v[0] + a[4] * v[1] + a[5] * v[2], a[6] * v[0] + a[7] * v[1] + a[8] * v[2]];
  const rot3 = (yaw, pitch, roll) => tr3(Forge.rotMat(yaw, pitch, roll));
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const TAU = Math.PI * 2;
  const wrap = (p) => ((p % 1) + 1) % 1;
  const smooth = (k) => k * k * (3 - 2 * k);

  // dois ossos (coxa/canela, braço/antebraço): onde fica a junta, dobrando para o lado do "polo"
  function ik(a, b, l1, l2, pole) {
    let d = sub(b, a), dl = len(d);
    const max = (l1 + l2) * 0.999, min = Math.abs(l1 - l2) + 0.01;
    if (dl > max) { d = mul(d, max / dl); dl = max; b = add(a, d); }
    if (dl < min) dl = min;
    const u = norm(d);
    const x = (l1 * l1 - l2 * l2 + dl * dl) / (2 * dl);
    const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    let v = sub(pole, mul(u, dot(pole, u)));
    if (len(v) < 1e-6) v = [0, 1, 0];
    return { j: add(add(a, mul(u, x)), mul(norm(v), h)), end: b };
  }

  // ---------------- materiais ----------------
  // nomes fixos; cada montaria dá as suas cores (as que faltam vêm de BASE)
  const MAT = ['body', 'body2', 'belly', 'mane', 'mane2', 'dark', 'hoof', 'horn', 'nose', 'leather', 'seat', 'strap', 'metal', 'blanket', 'trim',
    'accent', 'glow', 'flame', 'flameCore', 'shell', 'shell2', 'fin', 'white', 'beak', 'spark', 'water', 'feather', 'feather2', 'plate'];
  const M = {};
  MAT.forEach((k, i) => { M[k] = i; });
  const BASE = {
    body: '#8d96a3', body2: '#6c7480', belly: '#d8dce2', mane: '#5c6470', mane2: '#e8ecf0', dark: '#2a2630', hoof: '#3a3238', horn: '#efe6cf', nose: '#26222a',
    leather: '#8a5432', seat: '#6a3a22', strap: '#3e2416', metal: { c: '#e2c46a', shiny: true }, blanket: '#b8402e', trim: '#f0d890',
    accent: '#e8a23a', glow: { c: '#ffe27a', emissive: true }, white: '#f4f2ec', beak: '#f0a830', spark: { c: '#fff27a', emissive: true },
    flame: { list: ['#4a0d05', '#9c1c0c', '#dc3a16', '#ff5a1a', '#ff8a22', '#ffbe3a'], emissive: true },
    flameCore: { list: ['#5a2e05', '#b8620e', '#ffa62a', '#ffcc3a', '#ffe36e', '#fff1a8'], emissive: true },
    shell: '#4f7a52', shell2: '#c8b25a', fin: '#5aa8e0', water: { list: ['#0b2748', '#1b5596', '#2b7fcc', '#48a6ee', '#8fd0ff', '#e6f7ff'], shiny: true },
    feather: '#c89a5a', feather2: '#f2e2c0', plate: { c: '#b8c2cc', shiny: true },
  };
  const rampList = (hexes, o = {}) => ({ ramp: hexes.map((hx) => { const [r, g, b] = hexToRgb(hx); return packRgba(r, g, b, 255); }), shiny: !!o.shiny, emissive: !!o.emissive, flat: !!o.flat });
  function palette(cols) {
    const src = Object.assign({}, BASE, cols || {});
    return MAT.map((k) => {
      const o = src[k];
      return typeof o === 'string' ? rampHex(o) : o.list ? rampList(o.list, o) : rampHex(o.c, o);
    });
  }

  // ---------------- olhos (pixels): de bicho, pequenos, com brilho ----------------
  const px = (hx) => { const [r, g, b] = hexToRgb(hx); return packRgba(r, g, b, 255); };
  const K = px('#1a1420'), W = px('#fcfcf6');
  function pat(rows, map) {
    const h = rows.length, w = rows[0].length, out = new Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = map[rows[y][x]] || 0;
    return { w, h, px: out };
  }
  // olho de lado (side = ±1) ou de frente; iris = cor; blink = fechado
  function eyePat(iris, blink, style) {
    const I = px(iris);
    return (side) => {
      if (blink) return pat(side ? ['KK'] : ['KK'], { K });
      if (style === 'glow') return pat(side ? ['II', 'II'] : ['II', 'II'], { I });
      if (side) return pat(side > 0 ? ['KW', 'IK'] : ['WK', 'KI'], { K, W, I });
      return pat(['WK', 'KI'], { K, W, I });
    };
  }

  // ---------------- construtor (encaixes com rotação, como em js/models.js) ----------------
  // s = escala da criatura (o modelo é desenhado em unidades próprias e ampliado por s)
  function builder(s = 1) {
    const prims = [], decals = [];
    let F = { o: [0, 0, 0], R: null };
    const stack = [];
    // ponto local -> modelo (em unidades da criatura); W() aplica a escala
    const L = (x, y, z) => {
      if (!F.R) return [F.o[0] + x, F.o[1] + y, F.o[2] + z];
      const v = mulv(F.R, [x, y, z]);
      return [F.o[0] + v[0], F.o[1] + v[1], F.o[2] + v[2]];
    };
    const P = (x, y, z) => { const q = L(x, y, z); return [q[0] * s, q[1] * s, q[2] * s]; };
    const opt = (o) => { const out = Object.assign({ k: 0.6 }, o || {}); out.k *= s; delete out.rot; return out; };
    const rotOf = (o) => {
      const Rl = o && o.rot ? rot3(o.rot[0], o.rot[1], o.rot[2]) : null;
      const Rm = F.R ? (Rl ? mul3(F.R, Rl) : F.R) : Rl;
      return Rm ? tr3(Rm) : null;
    };
    const B = {
      prims, decals, seat: null, tip: null,
      // encaixe: tudo até o pop() fica relativo a ele (posição e rotação, em graus)
      push(o, yaw = 0, pitch = 0, roll = 0) {
        stack.push(F);
        const Rn = yaw || pitch || roll ? rot3(yaw, pitch, roll) : null;
        F = { o: L(o[0], o[1], o[2]), R: F.R ? (Rn ? mul3(F.R, Rn) : F.R) : Rn };
      },
      pop() { F = stack.pop(); },
      L,
      // o.axes = [eixo x, eixo y, eixo z] do elipsoide no encaixe atual (vetores unitários; ex.: o plano de uma asa)
      E(x, y, z, rx, ry, rz, mat, o) {
        const c = P(x, y, z);
        let m = rotOf(o);
        if (o && o.axes) { const A = o.axes.map((v) => (F.R ? mulv(F.R, v) : v)); m = [].concat(A[0], A[1], A[2]); }
        prims.push(ell(c[0], c[1], c[2], rx * s, ry * s, rz * s, mat, Object.assign(opt(o), { m })));
      },
      C(ax, ay, az, bx, by, bz, r1, r2, mat, o) { const a = P(ax, ay, az), b = P(bx, by, bz); prims.push(cone(a[0], a[1], a[2], b[0], b[1], b[2], r1 * s, r2 * s, mat, opt(o))); },
      X(x, y, z, hx, hy, hz, r, mat, o) { const c = P(x, y, z); prims.push(box(c[0], c[1], c[2], hx * s, hy * s, hz * s, r * s, mat, Object.assign(opt(o), { m: rotOf(o) }))); },
      T(x, y, z, R, r, mat, o) { const c = P(x, y, z); prims.push(torus(c[0], c[1], c[2], R * s, r * s, mat, Object.assign(opt(o), { m: rotOf(o) }))); },
      limb(pts, r0, r1, mat, o) {
        for (let i = 0; i < pts.length - 1; i++) {
          const ra = lerp(r0, r1, i / (pts.length - 1)), rb = lerp(r0, r1, (i + 1) / (pts.length - 1));
          B.C(pts[i][0], pts[i][1], pts[i][2], pts[i + 1][0], pts[i + 1][1], pts[i + 1][2], ra, rb, mat, o);
        }
      },
      // olho (padrão de pixels) num ponto, com a normal (para onde olha)
      eye(x, y, z, nx, ny, nz, pattern, minFacing) {
        const p = P(x, y, z);
        let n = [nx, ny, nz];
        if (F.R) n = mulv(F.R, n);
        const l = len(n) || 1;
        decals.push({ x: p[0], y: p[1], z: p[2], nx: n[0] / l, ny: n[1] / l, nz: n[2] / l, pattern, minFacing });
      },
      // assento do treinador (topo da sela)
      setSeat(x, y, z) { B.seat = P(x, y, z); },
    };
    return B;
  }

  // ---------------- peças comuns ----------------
  // sela: manta colorida, assento de couro com arção na frente e patilha atrás, cilha descendo pelos lados.
  // (x, y, z) = topo do lombo; w = meia-largura do lombo ali; o assento do treinador fica no topo da sela.
  function saddle(B, y, z, w, o = {}) {
    const g = 30;
    const tilt = o.tilt || 0;
    B.push([0, y, z], 0, tilt, 0);
    B.E(0, -0.2, 0, w + 0.9, 1.0, (o.len || 3.8) + 0.6, M.blanket, { k: 0.4, g });                 // manta
    B.E(0, -0.5, 0, w + 1.2, 0.6, (o.len || 3.8) + 0.9, M.trim, { k: 0, g });                      // barra da manta
    B.E(0, 0.8, 0, w * 0.62, 0.9, 2.9, M.leather, { k: 0.5, g });                                  // assento
    B.E(0, 1.5, -2.5, w * 0.58, 1.1, 0.75, M.seat, { k: 0.4, g });                                 // patilha (encosto)
    B.C(0, 1.0, 2.4, 0, 2.4, 2.9, 0.75, 0.5, M.seat, { k: 0.3, g });                               // arção (cabeça da sela)
    B.E(0, 2.6, 3.0, 0.6, 0.5, 0.6, M.metal, { k: 0, g });
    for (const sd of [1, -1]) {
      B.C(sd * (w + 0.6), 0, 0.6, sd * (w * 0.9), -(o.girth || 4.2), 0.4, 0.38, 0.32, M.strap, { k: 0, g });   // cilha
      B.E(sd * (w + 0.9), -0.4, 1.2, 0.4, 0.5, 0.4, M.metal, { k: 0, g });                          // fivela
    }
    B.setSeat(0, 1.5, -0.2);
    B.pop();
  }
  // rédeas: do arção até a boca (dois cabos finos)
  function reins(B, from, to, w) {
    for (const sd of [1, -1]) B.C(from[0] + sd * 0.6, from[1], from[2], to[0] + sd * w, to[1], to[2], 0.22, 0.22, M.strap, { k: 0, g: 31 });
  }
  // passada de uma pata: no chão (fase < duty) o pé vai para trás; no ar sobe e volta para a frente. air = o quanto está
  // no ar (0 no chão, 1 no meio do balanço); heel = o calcanhar subindo no fim do apoio (v0.48)
  function foot(p, duty, stride, lift) {
    p = wrap(p);
    if (p < duty) { const k = p / duty; return { dz: lerp(stride / 2, -stride / 2, k), dy: 0, air: 0, heel: smooth(Math.max(0, (k - 0.7) / 0.3)) }; }
    const k = (p - duty) / (1 - duty);
    return { dz: lerp(-stride / 2, stride / 2, smooth(k)), dy: Math.sin(k * Math.PI) * lift, air: Math.sin(Math.PI * Math.min(1, k * 1.15)), heel: 0 };
  }
  // perna de três ossos (v0.48, como Models.kit.legChain): quadril -> cotovelo/joelho -> punho/jarrete -> pé, com os
  // comprimentos de duas juntas (l1, l2: o osso de baixo vira canela e metacarpo). O osso do pé fica quase em pé no chão
  // e, no ar (f.air), dobra: na dianteira o punho fecha e a pata vira para trás, na traseira o jarrete dobra; no fim do
  // apoio o calcanhar sobe (f.heel). r = 3 raios (como em leg) e paw(ft, g) desenha a pata girada com o osso
  function leg3(B, hip, ft, l1, l2, front, f, r, mat, g, o = {}) {
    const L2 = l2 * 0.62, L3 = l2 * 0.38, air = f.air || 0, heel = f.heel || 0;
    const base = front ? 6 : -24, bend = front ? 100 * air + 22 * heel : 36 * air + 14 * heel;
    const a = (base + (front ? bend : -bend)) * Math.PI / 180;
    const ank = [ft[0], ft[1] + Math.cos(a) * L3, ft[2] + Math.sin(a) * L3];
    const k = ik(hip, ank, l1, L2, front ? [0, -0.1, -1] : [0, -0.1, 1]);
    const lo = o.lower != null ? o.lower : mat;
    B.C(hip[0], hip[1], hip[2], k.j[0], k.j[1], k.j[2], r[0], r[1], mat, { k: 0.5, g });
    B.C(k.j[0], k.j[1], k.j[2], k.end[0], k.end[1], k.end[2], r[1], r[2], lo, { k: 0.4, g });
    B.C(k.end[0], k.end[1], k.end[2], ft[0], ft[1], ft[2], r[2], r[2] * 0.92, lo, { k: 0.35, g });
    if (o.paw) {
      B.push(ft, 0, bend, 0); B.push([-ft[0], -ft[1], -ft[2]]);
      o.paw(ft, g);
      B.pop(); B.pop();
    }
    return { j: k.j, ank: k.end, ft };
  }
  // pose da montaria a partir do nome do quadro: idle | breath | blink | run0..run5 | swim0..swim3 | swimI
  function poseOf(name) {
    const p = { name, run: null, swim: null, breath: name === 'breath', blink: name === 'blink' };
    const m = /^(run|swim)(\d)$/.exec(name);
    if (m) p[m[1]] = +m[2] / (m[1] === 'run' ? RUN : SWIM);
    if (name === 'swimI') p.swim = -1;   // boiando parada
    return p;
  }

  // ============================================================
  // LOBO CINZENTO (nível 1): lobo grande e manso, de pelagem cinza-azulada com barriga e juba claras,
  // orelhas em pé e cauda espessa; sela simples de couro com manta vermelha. Galope de lobo.
  // ============================================================
  function wolf(pose, o = {}) {
    const B = builder(o.scale || 1.3);
    const run = pose.run;
    const ph = run != null ? run : 0;
    const moving = run != null;
    // galope: traseiras primeiro, depois as dianteiras (fases de cada pata: fe, fd, te, td)
    const offs = [0.5, 0.6, 0.0, 0.1], duty = 0.42;
    const bob = moving ? Math.sin(ph * TAU * 2 - 0.6) * 0.7 : (pose.breath ? -0.3 : 0);
    const pitch = moving ? Math.sin(ph * TAU + 0.4) * 5 : 0;           // o corpo balança (peito sobe e desce)
    const by = 11.2 + bob;
    const sp = Math.sin(pitch * Math.PI / 180);
    // ---------- pernas grossas, patas escuras ----------
    const legs = [[2.6, 5.8, true], [-2.6, 5.8, true], [2.7, -6.0, false], [-2.7, -6.0, false]];
    legs.forEach(([x, z, front], i) => {
      const f = moving ? foot(ph + offs[i], duty, 6.6, 2.8) : { dz: 0, dy: 0, air: 0, heel: 0 };
      const hip = [x, by - 1.4 + (front ? sp * 6 : -sp * 6), z];
      const ftp = [x * 1.04, 1.0 + f.dy, z + f.dz + (front ? 0.6 : -0.2)];
      const g = 10 + i;
      leg3(B, hip, ftp, front ? 4.6 : 4.8, front ? 5.0 : 5.4, front, f, front ? [1.95, 1.4, 1.15] : [2.35, 1.45, 1.15], M.body, g,
        { paw: (ft) => B.E(ft[0], ft[1] - 0.3, ft[2] + 0.55, 1.4, 0.9, 1.75, M.dark, { k: 0.3, g }) });   // pata
    });
    // ---------- tronco: peito alto, quadril um pouco mais baixo; a linha das costas balança ----------
    B.push([0, by, 0], 0, pitch, 0);
    B.E(0, 0.3, 4.4, 4.4, 4.7, 5.0, M.body, { k: 1.6, g: 0 });              // peito
    B.E(0, -0.1, -4.2, 4.0, 4.2, 5.4, M.body, { k: 1.6, g: 0 });            // quadril
    B.E(0, 2.1, 0.0, 3.4, 2.4, 6.4, M.body2, { k: 1.4, g: 0 });             // lombo mais escuro
    B.E(0, -2.7, 2.2, 3.1, 2.3, 4.8, M.belly, { k: 1.2, g: 0 });            // barriga clara
    // juba do peito: fofa e clara, em tufos
    B.E(0, 1.2, 7.8, 4.0, 4.2, 2.8, M.belly, { k: 1.4, g: 1 });
    for (const [x, y, z] of [[2.2, 3.0, 7.2], [-2.2, 3.0, 7.2], [0, 4.0, 6.2], [3.0, 0.4, 7.8], [-3.0, 0.4, 7.8], [1.4, -1.6, 8.6], [-1.4, -1.6, 8.6]]) B.E(x, y, z, 1.8, 1.7, 1.6, M.belly, { k: 0.8, g: 1 });
    // ---------- cauda espessa (no galope vai para trás; parada, pende com a ponta para cima) ----------
    const tw = moving ? Math.sin(ph * TAU) * 1.3 : (pose.breath ? 0.4 : 0);
    const tail = moving ? [[0, 1.4, -8.8], [tw * 0.5, 2.4, -12.0], [tw, 2.8, -14.8]] : [[0, 1.0, -9.0], [0.3, -1.4, -11.4], [0.5 + tw * 0.4, -0.4, -13.8]];
    B.limb(tail, 1.9, 2.4, M.body2, { k: 0.9, g: 2 });
    const te = tail[2];
    B.E(te[0], te[1], te[2] - 0.7, 2.0, 1.9, 2.2, M.mane2, { k: 0.9, g: 2 });   // ponta branca
    // ---------- sela ----------
    saddle(B, 4.3, -0.4, 3.2, { girth: 5.6 });
    // ---------- pescoço e cabeça ----------
    const hb = moving ? Math.sin(ph * TAU * 2) * 0.5 : (pose.breath ? 0.25 : 0);
    B.push([0, 3.2 + hb, 9.4], 0, -pitch * 0.6 - 4, 0);
    B.C(0, -1.8, -2.0, 0, 1.6, 1.0, 2.9, 2.5, M.body, { k: 1.2, g: 3 });     // pescoço
    B.E(0, 3.6, 2.4, 3.3, 3.0, 3.1, M.body, { k: 1.0, g: 3 });                 // crânio
    B.E(0, 2.4, 5.4, 2.0, 1.7, 2.6, M.body, { k: 0.8, g: 3 });                 // focinho
    B.E(0, 1.6, 5.8, 1.7, 1.1, 2.1, M.belly, { k: 0.6, g: 3 });                // queixo claro
    B.E(0, 3.0, 7.8, 0.85, 0.7, 0.6, M.nose, { k: 0.2, g: 3 });                // nariz
    for (const sd of [1, -1]) {
      B.C(sd * 1.7, 5.9, 1.8, sd * 2.5, 9.6, 1.0, 1.25, 0.25, M.body2, { k: 0.3, g: 4 });   // orelhas em pé
      B.C(sd * 1.65, 6.1, 2.2, sd * 2.25, 8.6, 1.7, 0.65, 0.15, M.belly, { k: 0, g: 4 });
      B.E(sd * 2.3, 2.2, 3.4, 1.4, 1.6, 1.5, M.belly, { k: 0.6, g: 3 });               // bochechas fofas
    }
    const ep = eyePat('#e8a23a', pose.blink);
    for (const sd of [1, -1]) B.eye(sd * 1.9, 4.2, 4.3, sd * 0.8, 0.25, 0.65, ep, 0.15);
    B.E(0, 1.9, 5.6, 2.15, 0.45, 0.5, M.strap, { k: 0, g: 3 });                // focinheira (rédea)
    B.pop();
    B.pop();
    return B;
  }

  // padrões de pelagem (pintas e listras), na coordenada do modelo
  const spots = (k, thr) => (x, y, z) => Math.sin(x * k * 1.3 + 1.7) + Math.sin(y * k * 1.6 + z * k * 0.9) + Math.sin(z * k * 1.15 - x * k * 0.7 + 0.4) > thr;
  const stripes = (k, thr) => (x, y, z) => Math.sin(z * k + Math.sin(y * 0.55 + x * 0.3) * 1.6) > thr;
  // pernas de quadrúpede (dianteiras e traseiras), com a passada do ciclo; legs: [x, z, dianteira], o: comprimentos e raios
  function quadLegs(B, by, sp, legs, ph, moving, gait, o) {
    legs.forEach(([x, z, front], i) => {
      const f = moving ? foot(ph + gait.offs[i], gait.duty, gait.stride, gait.lift) : { dz: 0, dy: 0, air: 0, heel: 0 };
      const hip = [x, by - (o.hipDrop || 1.4) + (front ? sp * Math.abs(z) : -sp * Math.abs(z)), z];
      const ftp = [x * 1.04, (o.footY || 1.0) + f.dy, z + f.dz + (front ? 0.5 : -0.2)];
      const g = 10 + i;
      leg3(B, hip, ftp, front ? o.l1f : o.l1h, front ? o.l2f : o.l2h, front, f, front ? o.rf : o.rh, front && o.matF != null ? o.matF : o.mat, g,
        { lower: o.lower, paw: o.paw ? (ft) => o.paw(ft, g, front, i) : null });
    });
  }

  // ============================================================
  // LAGARTO CORREDOR (nível 2): lagarto que corre em duas pernas fortes, com a cauda longa esticada para trás
  // (equilíbrio), bracinhos, focinho comprido e um leque de espinhos atrás da cabeça. Verde com barriga amarela.
  // ============================================================
  function lizard(pose) {
    const B = builder(1.44);
    const ph = pose.run != null ? pose.run : 0, moving = pose.run != null;
    const bob = moving ? Math.abs(Math.cos(ph * TAU)) * -1.0 + 0.5 : (pose.breath ? -0.3 : 0);
    const by = 10.6 + bob;
    const sway = moving ? Math.sin(ph * TAU) : 0;
    // ---------- pernas (duas, de ave: coxa forte, canela fina, pé com três garras) ----------
    for (const [sd, off, g] of [[1, 0, 10], [-1, 0.5, 11]]) {
      const f = moving ? foot(ph + off, 0.45, 9.0, 3.6) : { dz: 0, dy: 0 };
      const hip = [sd * 2.6, by - 1.2, -1.2];
      const ftp = [sd * 2.9, 0.9 + f.dy, 0.6 + f.dz];
      B.E(hip[0], hip[1] + 0.4, hip[2], 2.2, 2.8, 2.6, M.body, { k: 1.0, g: 0 });              // coxa
      const k = ik(hip, ftp, 4.4, 5.6, [0, 0, 1]);
      B.C(hip[0], hip[1], hip[2], k.j[0], k.j[1], k.j[2], 2.0, 1.2, M.body, { k: 0.5, g });
      B.C(k.j[0], k.j[1], k.j[2], k.end[0], k.end[1], k.end[2], 1.1, 0.75, M.body2, { k: 0.4, g });
      B.E(ftp[0], ftp[1] - 0.3, ftp[2] + 0.8, 1.2, 0.7, 1.9, M.body2, { k: 0.3, g });
      for (const d of [-0.7, 0, 0.7]) B.C(ftp[0] + d, ftp[1] - 0.2, ftp[2] + 2.2, ftp[0] + d * 1.4, ftp[1] - 0.6, ftp[2] + 3.3, 0.38, 0.1, M.horn, { k: 0, g });
    }
    // ---------- tronco horizontal, cauda longa ----------
    B.push([0, by, 0], 0, moving ? Math.sin(ph * TAU * 2) * 2 : 0, 0);
    B.E(0, 0.4, 0.6, 3.4, 3.3, 6.0, M.body, { k: 1.5, g: 0 });
    B.E(0, -1.6, 1.4, 2.7, 2.0, 4.6, M.belly, { k: 1.0, g: 0 });
    for (let i = 0; i < 5; i++) B.E(0, 3.2 - Math.abs(i - 2) * 0.2, 4.4 - i * 2.4, 0.8, 0.9, 0.7, M.body2, { k: 0.4, g: 0 });   // escamas do dorso
    const tail = [];
    for (let i = 0; i < 6; i++) { const t = i / 5; tail.push([sway * 2.2 * t * t, 0.4 - t * 1.6 + (moving ? 0 : -t * 1.2), -5.4 - t * 12.6]); }
    B.limb(tail, 2.4, 0.5, M.body, { k: 0.8, g: 2 });
    for (let i = 1; i < 5; i++) B.E(tail[i][0], tail[i][1] + 1.8 - i * 0.3, tail[i][2], 0.5, 0.8, 0.6, M.body2, { k: 0.2, g: 2 });
    // bracinhos dobrados
    for (const sd of [1, -1]) B.limb([[sd * 2.4, -0.6, 4.8], [sd * 2.8, -2.4, 6.0], [sd * 2.4, -2.8, 7.2]], 0.8, 0.5, M.body, { k: 0.3, g: 12 });
    saddle(B, 3.2, -0.6, 2.8, { girth: 4.6, len: 3.4 });
    // ---------- pescoço e cabeça comprida, leque de espinhos ----------
    B.push([0, 1.6, 5.4], 0, moving ? -6 + Math.sin(ph * TAU * 2) * 3 : -8, 0);
    B.C(0, -0.6, -0.6, 0, 1.8, 2.6, 2.3, 1.9, M.body, { k: 1.0, g: 3 });
    B.E(0, 2.8, 3.6, 2.8, 2.5, 3.0, M.body, { k: 0.9, g: 3 });                 // crânio
    B.E(0, 2.0, 6.8, 2.0, 1.6, 2.9, M.body, { k: 0.7, g: 3 });                 // focinho
    B.E(0, 1.0, 6.4, 1.7, 0.8, 2.6, M.belly, { k: 0.5, g: 3 });                // mandíbula
    for (const sd of [1, -1]) B.E(sd * 0.8, 2.6, 9.4, 0.3, 0.3, 0.2, M.nose, { k: 0, g: 3 });   // narinas
    // leque de espinhos atrás da cabeça (laranja)
    for (let i = 0; i < 5; i++) {
      const a = (i / 4 - 0.5) * 2.4;
      B.C(Math.sin(a) * 1.6, 3.4 + Math.cos(a) * 1.4, 2.0, Math.sin(a) * 4.4, 3.4 + Math.cos(a) * 4.0, 0.2, 0.7, 0.12, M.accent, { k: 0, g: 4 });
    }
    B.E(0, 3.4, 1.9, 2.6, 2.4, 0.5, M.accent, { k: 0.3, g: 4 });
    const ep = eyePat('#ffd84a', pose.blink);
    for (const sd of [1, -1]) B.eye(sd * 2.1, 3.4, 4.6, sd * 0.85, 0.3, 0.45, ep, 0.15);
    B.E(0, 1.7, 6.6, 2.1, 0.4, 0.45, M.strap, { k: 0, g: 3 });
    B.pop();
    B.pop();
    return B;
  }

  // ============================================================
  // AVE CORREDORA (nível 3): ave grande que não voa, de corpo redondo e fofo, pescoço comprido, pernas longas e
  // fortes, penacho vermelho na cabeça e um leque de penas na cauda. Corre balançando a cabeça.
  // ============================================================
  function runnerBird(pose) {
    const B = builder(1.36);
    const ph = pose.run != null ? pose.run : 0, moving = pose.run != null;
    const bob = moving ? -Math.abs(Math.sin(ph * TAU)) * 1.2 + 0.6 : (pose.breath ? -0.3 : 0);
    const by = 13.2 + bob;
    for (const [sd, off, g] of [[1, 0, 10], [-1, 0.5, 11]]) {
      const f = moving ? foot(ph + off, 0.5, 8.0, 3.4) : { dz: 0, dy: 0 };
      const hip = [sd * 2.2, by - 2.4, -0.4];
      const ftp = [sd * 2.4, 0.8 + f.dy, 0.8 + f.dz];
      B.E(hip[0], hip[1] + 0.6, hip[2], 1.9, 2.4, 2.2, M.feather2, { k: 1.0, g: 0 });         // coxa emplumada
      const k = ik(hip, ftp, 5.2, 6.4, [0, 0, -1]);
      B.C(hip[0], hip[1], hip[2], k.j[0], k.j[1], k.j[2], 1.2, 0.8, M.beak, { k: 0.3, g });
      B.C(k.j[0], k.j[1], k.j[2], k.end[0], k.end[1], k.end[2], 0.8, 0.6, M.beak, { k: 0.3, g });
      for (const d of [-0.9, 0, 0.9]) B.C(ftp[0], ftp[1] - 0.1, ftp[2], ftp[0] + d * 1.2, ftp[1] - 0.5, ftp[2] + 2.4 - Math.abs(d) * 0.6, 0.45, 0.2, M.beak, { k: 0.2, g });
      B.C(ftp[0], ftp[1], ftp[2], ftp[0], ftp[1] - 0.4, ftp[2] - 1.4, 0.4, 0.2, M.beak, { k: 0.2, g });
    }
    B.push([0, by, 0], 0, moving ? Math.sin(ph * TAU * 2) * 2 : 0, 0);
    B.E(0, 0, 0, 4.6, 4.5, 5.2, M.body, { k: 1.6, g: 0 });                     // corpo redondo
    B.E(0, -0.6, 3.4, 3.4, 3.4, 2.6, M.feather2, { k: 1.4, g: 0 });            // peito claro
    for (const [x, y, z] of [[0, -2.8, 2.0], [1.8, -2.4, 3.0], [-1.8, -2.4, 3.0]]) B.E(x, y, z, 1.5, 1.4, 1.4, M.feather2, { k: 0.8, g: 0 });   // fofura
    // asinhas dobradas nos lados (batem um pouco correndo)
    const wf = moving ? Math.sin(ph * TAU * 2) * 8 : 0;
    for (const sd of [1, -1]) {
      B.push([sd * 3.6, 0.8, -0.4], sd * 8, 0, sd * (12 + wf));
      B.E(0, 0, 0, 1.0, 2.4, 3.6, M.feather, { k: 0.6, g: 8 + (sd > 0 ? 0 : 1) });
      B.E(0, -1.2, -1.8, 0.8, 1.6, 2.2, M.feather2, { k: 0.4, g: 8 + (sd > 0 ? 0 : 1) });
      B.pop();
    }
    // leque de penas da cauda
    for (let i = 0; i < 5; i++) {
      const a = (i / 4 - 0.5) * 1.6;
      B.C(Math.sin(a) * 1.0, 1.0, -4.2, Math.sin(a) * 3.6, 4.4 - Math.abs(a) * 1.4, -8.6, 1.3, 0.45, i % 2 ? M.feather2 : M.feather, { k: 0.4, g: 2 });
    }
    saddle(B, 4.0, -0.6, 3.0, { girth: 4.8 });
    // ---------- pescoço longo e cabeça ----------
    const nb = moving ? Math.sin(ph * TAU * 2) * 1.2 : (pose.breath ? 0.3 : 0);
    const neck = [[0, 1.8, 3.6], [0, 4.6, 5.6 + nb * 0.4], [0, 7.8, 6.2 + nb], [0, 9.6, 6.6 + nb]];
    B.limb(neck, 2.3, 1.8, M.body, { k: 0.9, g: 3 });
    for (let i = 0; i < 3; i++) B.E(neck[i][0], neck[i][1], neck[i][2] + 1.2, 1.3, 1.4, 0.8, M.feather2, { k: 0.5, g: 3 });
    const h = neck[3];
    B.push(h, 0, moving ? 10 : 0, 0);
    B.E(0, 0.6, 0.6, 2.8, 2.5, 2.9, M.body, { k: 0.8, g: 4 });
    B.C(0, 0.4, 2.6, 0, -0.4, 6.0, 1.3, 0.25, M.beak, { k: 0.3, g: 4 });      // bico
    B.C(0, -0.1, 2.2, 0, -0.6, 4.6, 0.8, 0.2, M.beak, { k: 0.3, g: 4 });
    for (let i = 0; i < 3; i++) B.C(0, 2.2, 0.4 - i * 0.6, 0, 4.6 - i * 0.5, -1.6 - i * 1.2, 0.8, 0.2, M.accent, { k: 0.3, g: 5 });   // penacho
    const ep = eyePat('#3a2a10', pose.blink);
    for (const sd of [1, -1]) B.eye(sd * 2.05, 1.2, 1.4, sd * 0.85, 0.2, 0.45, ep, 0.15);
    B.pop();
    B.pop();
    return B;
  }

  // ============================================================
  // LINCE (nível 4): felino grande de pintas, orelhas com tufos pretos, suíças na cara, patas largas e o
  // rabinho curto. Corre aos saltos.
  // ============================================================
  function lynx(pose) {
    const B = builder(1.32);
    const ph = pose.run != null ? pose.run : 0, moving = pose.run != null;
    const gait = { offs: [0.42, 0.5, 0.0, 0.06], duty: 0.4, stride: 7.2, lift: 3.0 };
    const bob = moving ? Math.sin(ph * TAU * 2 - 0.8) * 0.9 : (pose.breath ? -0.3 : 0);
    const pitch = moving ? Math.sin(ph * TAU + 0.6) * 7 : 0;
    const by = 10.4 + bob, sp = Math.sin(pitch * Math.PI / 180);
    const coat = { pat: spots(1.05, 1.55), mat2: M.body2 };
    quadLegs(B, by, sp, [[2.6, 5.4, true], [-2.6, 5.4, true], [2.8, -5.6, false], [-2.8, -5.6, false]], ph, moving, gait,
      { l1f: 4.4, l2f: 4.8, l1h: 4.6, l2h: 5.2, rf: [2.0, 1.5, 1.3], rh: [2.4, 1.6, 1.3], mat: M.body,
        paw: (ft, g) => { B.E(ft[0], ft[1] - 0.2, ft[2] + 0.6, 1.6, 1.0, 1.9, M.belly, { k: 0.4, g }); } });
    B.push([0, by, 0], 0, pitch, 0);
    B.E(0, 0.2, 3.6, 4.0, 4.2, 4.6, M.body, Object.assign({ k: 1.6, g: 0 }, coat));
    B.E(0, 0.4, -3.8, 4.0, 4.3, 5.0, M.body, Object.assign({ k: 1.6, g: 0 }, coat));
    B.E(0, -2.6, 0.8, 3.2, 2.2, 5.4, M.belly, { k: 1.2, g: 0 });
    // rabinho curto com ponta preta
    B.C(0, 2.2, -8.2, 0, 3.6, -10.6, 1.4, 1.2, M.body, { k: 0.6, g: 2 });
    B.E(0, 3.8, -11.0, 1.2, 1.2, 1.1, M.dark, { k: 0.4, g: 2 });
    saddle(B, 4.4, -0.4, 3.2, { girth: 5.4 });
    // ---------- cabeça redonda de gato, suíças e orelhas com tufo ----------
    const hb = moving ? Math.sin(ph * TAU * 2) * 0.4 : 0;
    B.push([0, 2.8 + hb, 7.8], 0, -pitch * 0.5 - 2, 0);
    B.C(0, -1.4, -1.8, 0, 1.0, 0.6, 2.8, 2.6, M.body, { k: 1.2, g: 3 });
    B.E(0, 2.4, 1.8, 3.3, 3.0, 3.0, M.body, Object.assign({ k: 1.0, g: 3 }, coat));
    B.E(0, 1.4, 4.4, 1.9, 1.4, 1.5, M.belly, { k: 0.7, g: 3 });                // focinho curto
    B.E(0, 2.1, 5.7, 0.7, 0.5, 0.4, M.nose, { k: 0.1, g: 3 });
    for (const sd of [1, -1]) {
      B.E(sd * 2.8, 0.9, 2.2, 1.7, 1.9, 1.5, M.belly, { k: 0.6, g: 3 });        // suíças
      B.C(sd * 3.4, 0.2, 2.0, sd * 4.6, -1.0, 1.2, 0.9, 0.2, M.belly, { k: 0.2, g: 3 });
      B.C(sd * 1.9, 4.6, 1.2, sd * 2.6, 7.2, 0.8, 1.3, 0.35, M.body, { k: 0.3, g: 4 });   // orelha
      B.C(sd * 2.6, 7.0, 0.8, sd * 2.9, 8.8, 0.6, 0.35, 0.12, M.dark, { k: 0, g: 4 });     // tufo preto
    }
    const ep = eyePat('#9ad04a', pose.blink);
    for (const sd of [1, -1]) B.eye(sd * 1.6, 2.9, 4.0, sd * 0.7, 0.2, 0.75, ep, 0.15);
    B.E(0, 1.0, 4.0, 2.3, 0.45, 0.5, M.strap, { k: 0, g: 3 });
    B.pop();
    B.pop();
    return B;
  }

  // ============================================================
  // TARTARUGA DO RIO (nível 5, nada): casco alto em domo com placas e borda dourada, sela presa por cima do
  // casco, pescoço comprido, cabeça de bico e quatro patas-remo. Na água funda só o casco e a cabeça ficam de
  // fora (o resto é cortado na linha da água) e as patas remam.
  // ============================================================
  function turtle(pose) {
    const B = builder(1.34);
    const swim = pose.swim != null, moving = pose.run != null || (swim && pose.swim >= 0);
    const ph = pose.run != null ? pose.run : swim && pose.swim >= 0 ? pose.swim : 0;
    const bob = swim ? Math.sin(ph * TAU) * 0.4 : moving ? -Math.abs(Math.sin(ph * TAU)) * 0.6 + 0.3 : (pose.breath ? -0.25 : 0);
    const by = (swim ? -0.8 : 6.4) + bob;
    const roll = moving && !swim ? Math.sin(ph * TAU) * 3 : swim ? Math.sin(ph * TAU) * 2 : 0;
    // ---------- patas-remo ----------
    const legs = [[4.6, 4.4, true], [-4.6, 4.4, true], [4.4, -4.6, false], [-4.4, -4.6, false]];
    legs.forEach(([x, z, front], i) => {
      const sd = Math.sign(x), g = 10 + i;
      if (swim) {
        // remando: a pata sai para o lado e varre para trás
        const a = Math.sin((ph + (i === 0 || i === 3 ? 0 : 0.5)) * TAU);
        B.C(x, by - 0.6, z, x + sd * 3.4, by - 1.6, z - a * 2.6 + (front ? 1.4 : -1.0), 1.5, 1.0, M.body, { k: 0.4, g });
        B.E(x + sd * 3.8, by - 1.8, z - a * 2.6 + (front ? 1.8 : -1.4), 1.8, 0.5, 1.3, M.body, { k: 0.3, g });
        return;
      }
      const f = moving ? foot(ph + (i === 0 || i === 3 ? 0 : 0.5), 0.6, 3.0, 1.6) : { dz: 0, dy: 0, air: 0 };
      const hip = [x * 0.92, by - 1.2, z];
      const ftp = [x * 1.12, 1.0 + f.dy, z + f.dz];
      // v0.48: as patas abertas de tartaruga, o cotovelo e o joelho para fora e para cima, a pata virando no passo
      const k = ik(hip, [ftp[0], ftp[1] + 0.9, ftp[2]], 2.1, 2.1, [sd, 0.5, front ? -0.2 : 0.2]);
      B.C(hip[0], hip[1], hip[2], k.j[0], k.j[1], k.j[2], 1.9, 1.75, M.body, { k: 0.6, g });
      B.C(k.j[0], k.j[1], k.j[2], k.end[0], k.end[1], k.end[2], 1.75, 1.5, M.body, { k: 0.5, g });
      B.push(ftp, 0, (f.air || 0) * 28, 0); B.push([-ftp[0], -ftp[1], -ftp[2]]);
      B.E(ftp[0], ftp[1], ftp[2] + 0.4, 1.8, 1.1, 2.1, M.body, { k: 0.5, g });
      for (const d of [-0.8, 0, 0.8]) B.E(ftp[0] + d, ftp[1] - 0.4, ftp[2] + 2.2, 0.4, 0.35, 0.5, M.horn, { k: 0, g });
      B.pop(); B.pop();
    });
    B.push([0, by, 0], 0, 0, roll);
    // ---------- casco: domo com placas (padrão) e borda; barriga clara por baixo ----------
    const scutes = (x, y, z) => { const a = Math.atan2(x, z), r = Math.hypot(x, z); return (Math.abs(Math.sin(a * 3)) < 0.18 && r > 3.2 * 1.34) || Math.abs(r - 3.6 * 1.34) < 0.45 * 1.34 || Math.abs(y / 1.34 - by - 3.0) < 0.3; };
    B.E(0, 0.8, 0, 6.4, 4.4, 7.4, M.shell, { k: 0.8, g: 0, pat: scutes, mat2: M.shell2 });
    B.E(0, -0.6, 0, 7.2, 1.3, 8.2, M.shell2, { k: 0.6, g: 0 });                // borda
    B.E(0, -1.4, 0.4, 5.6, 1.6, 6.6, M.belly, { k: 0.8, g: 0 });               // barriga
    // cauda curtinha
    B.C(0, -0.8, -7.6, 0, -1.4, -10.0, 1.0, 0.3, M.body, { k: 0.4, g: 2 });
    // sela por cima do casco (com tiras que descem pelo casco)
    saddle(B, 5.0, -0.4, 3.0, { girth: 4.2, len: 3.4 });
    // ---------- pescoço comprido e cabeça de bico ----------
    const nb = moving ? Math.sin(ph * TAU * 2) * 0.6 : (pose.breath ? 0.3 : 0);
    const neck = [[0, -0.2, 6.6], [0, 1.6 + nb * 0.5, 9.0], [0, 3.4 + nb, 10.6]];
    B.limb(neck, 2.0, 1.7, M.body, { k: 0.8, g: 3 });
    B.push(neck[2], 0, -6, 0);
    B.E(0, 0.8, 1.2, 2.2, 1.9, 2.6, M.body, { k: 0.8, g: 4 });
    B.E(0, 0.0, 3.0, 1.6, 1.0, 1.6, M.beak, { k: 0.5, g: 4 });                  // bico
    B.E(0, 1.8, 1.4, 1.7, 0.6, 1.8, M.body2, { k: 0.4, g: 4 });                 // manchinha na cabeça
    const ep = eyePat('#2a1a10', pose.blink);
    for (const sd of [1, -1]) B.eye(sd * 1.6, 1.3, 2.0, sd * 0.85, 0.25, 0.45, ep, 0.15);
    B.E(0, 0.2, 2.4, 1.95, 0.4, 0.45, M.strap, { k: 0, g: 4 });
    B.pop();
    B.pop();
    if (swim) B.clipY = 0;
    return B;
  }

  // ============================================================
  // LOBO ALFA (nível 6): lobo maior e mais pesado, pelo azul-noite com marcas de raio amarelas nas patas,
  // juba de espinhos elétricos do pescoço às costas, olhos que brilham, testeira de metal e a ponta da
  // cauda em forma de raio. Galope pesado.
  // ============================================================
  function alphaWolf(pose) {
    const B = builder(1.46);
    const ph = pose.run != null ? pose.run : 0, moving = pose.run != null;
    const gait = { offs: [0.5, 0.58, 0.0, 0.08], duty: 0.44, stride: 6.8, lift: 2.8 };
    const bob = moving ? Math.sin(ph * TAU * 2 - 0.6) * 0.7 : (pose.breath ? -0.3 : 0);
    const pitch = moving ? Math.sin(ph * TAU + 0.4) * 5 : 0;
    const by = 11.4 + bob, sp = Math.sin(pitch * Math.PI / 180);
    const bolts = (x, y, z) => Math.abs(Math.sin(y * 1.6 + Math.sin(z * 2.2) * 1.4)) < 0.22;
    quadLegs(B, by, sp, [[2.8, 5.8, true], [-2.8, 5.8, true], [2.9, -6.0, false], [-2.9, -6.0, false]], ph, moving, gait,
      { l1f: 4.6, l2f: 5.0, l1h: 4.8, l2h: 5.4, rf: [2.2, 1.6, 1.3], rh: [2.6, 1.6, 1.3], mat: M.body, lower: M.body,
        paw: (ft, g) => { B.E(ft[0], ft[1] - 0.3, ft[2] + 0.6, 1.5, 0.95, 1.85, M.dark, { k: 0.3, g }); for (const d of [-0.6, 0.6]) B.C(ft[0] + d, ft[1] - 0.4, ft[2] + 2.0, ft[0] + d, ft[1] - 0.8, ft[2] + 2.8, 0.35, 0.1, M.horn, { k: 0, g }); } });
    B.push([0, by, 0], 0, pitch, 0);
    B.E(0, 0.6, 4.4, 4.8, 5.0, 5.0, M.body, { k: 1.6, g: 0 });
    B.E(0, -0.1, -4.2, 4.1, 4.2, 5.4, M.body, { k: 1.6, g: 0, pat: bolts, mat2: M.accent });
    B.E(0, -2.8, 2.0, 3.2, 2.3, 4.8, M.belly, { k: 1.2, g: 0 });
    // juba de espinhos elétricos (do pescoço até o meio das costas)
    for (let i = 0; i < 6; i++) {
      const z = 8.4 - i * 1.8, y = 4.4 - Math.abs(i - 1.5) * 0.25, h = 3.4 - i * 0.35;
      for (const sd of [1, -1]) B.C(sd * 1.6, y, z, sd * 2.6, y + h, z - 1.6, 1.0, 0.15, i % 2 ? M.mane : M.accent, { k: 0.2, g: 1 });
      B.C(0, y + 0.6, z, 0, y + h + 0.8, z - 1.8, 1.1, 0.15, i % 2 ? M.accent : M.mane, { k: 0.2, g: 1 });
    }
    // cauda com ponta de raio
    const tw = moving ? Math.sin(ph * TAU) * 1.2 : 0;
    const tail = moving ? [[0, 1.4, -8.8], [tw * 0.5, 2.4, -12.0], [tw, 2.8, -14.4]] : [[0, 1.0, -9.0], [0.3, -1.2, -11.4], [0.5, -0.2, -13.6]];
    B.limb(tail, 1.9, 1.6, M.body, { k: 0.9, g: 2 });
    const te = tail[2];
    B.C(te[0], te[1], te[2], te[0] + 1.4, te[1] + 2.4, te[2] - 1.0, 1.0, 0.8, M.spark, { k: 0.1, g: 2 });
    B.C(te[0] + 1.4, te[1] + 2.4, te[2] - 1.0, te[0] - 0.6, te[1] + 3.4, te[2] - 2.0, 0.8, 0.6, M.spark, { k: 0.1, g: 2 });
    B.C(te[0] - 0.6, te[1] + 3.4, te[2] - 2.0, te[0] + 0.8, te[1] + 5.6, te[2] - 3.0, 0.6, 0.12, M.spark, { k: 0.1, g: 2 });
    saddle(B, 4.6, -0.6, 3.4, { girth: 5.8 });
    // ---------- cabeça larga com testeira de metal ----------
    const hb = moving ? Math.sin(ph * TAU * 2) * 0.5 : 0;
    B.push([0, 3.4 + hb, 9.6], 0, -pitch * 0.6 - 4, 0);
    B.C(0, -1.8, -2.0, 0, 1.6, 1.0, 3.2, 2.7, M.body, { k: 1.2, g: 3 });
    B.E(0, 3.6, 2.4, 3.5, 3.1, 3.2, M.body, { k: 1.0, g: 3 });
    B.E(0, 2.4, 5.6, 2.2, 1.8, 2.8, M.body, { k: 0.8, g: 3 });
    B.E(0, 1.5, 6.0, 1.8, 1.0, 2.2, M.belly, { k: 0.6, g: 3 });
    B.E(0, 3.0, 8.2, 0.9, 0.75, 0.6, M.nose, { k: 0.2, g: 3 });
    B.C(-0.9, 1.0, 7.4, -0.9, 0.0, 7.4, 0.35, 0.1, M.white, { k: 0, g: 3 });     // presas
    B.C(0.9, 1.0, 7.4, 0.9, 0.0, 7.4, 0.35, 0.1, M.white, { k: 0, g: 3 });
    B.E(0, 5.2, 3.4, 2.4, 0.9, 2.6, M.plate, { k: 0.3, g: 5 });                 // testeira de metal
    B.C(0, 5.6, 4.6, 0, 7.6, 2.2, 0.9, 0.2, M.plate, { k: 0.2, g: 5 });
    for (const sd of [1, -1]) {
      B.C(sd * 1.8, 6.0, 1.6, sd * 2.9, 10.0, 0.4, 1.3, 0.2, M.body2, { k: 0.3, g: 4 });
      B.C(sd * 2.4, 2.2, 3.2, sd * 3.6, 3.4, 0.6, 1.0, 0.2, M.mane, { k: 0.2, g: 4 });   // tufos da bochecha
    }
    const ep = eyePat('#ffe27a', pose.blink, 'glow');
    for (const sd of [1, -1]) B.eye(sd * 2.0, 4.3, 4.6, sd * 0.8, 0.25, 0.6, ep, 0.15);
    B.E(0, 1.8, 5.8, 2.35, 0.45, 0.5, M.strap, { k: 0, g: 3 });
    B.pop();
    B.pop();
    return B;
  }

  // ============================================================
  // TIGRE DE GUERRA (nível 7): tigre enorme de listras pretas, peito e bochechas brancos, armadura de guerra
  // (peitoral e testeira de metal com penacho vermelho) e a ponta da cauda em chama. Galope pesado de felino.
  // ============================================================
  function tiger(pose) {
    const B = builder(1.46);
    const ph = pose.run != null ? pose.run : 0, moving = pose.run != null;
    const gait = { offs: [0.42, 0.5, 0.0, 0.06], duty: 0.42, stride: 7.4, lift: 3.0 };
    const bob = moving ? Math.sin(ph * TAU * 2 - 0.8) * 0.8 : (pose.breath ? -0.3 : 0);
    const pitch = moving ? Math.sin(ph * TAU + 0.6) * 6 : 0;
    const by = 10.8 + bob, sp = Math.sin(pitch * Math.PI / 180);
    const coat = { pat: stripes(0.95, 0.42), mat2: M.dark };
    quadLegs(B, by, sp, [[2.9, 5.4, true], [-2.9, 5.4, true], [3.0, -5.6, false], [-3.0, -5.6, false]], ph, moving, gait,
      { l1f: 4.4, l2f: 4.8, l1h: 4.6, l2h: 5.2, rf: [2.3, 1.8, 1.5], rh: [2.7, 1.8, 1.5], mat: M.body,
        paw: (ft, g) => { B.E(ft[0], ft[1] - 0.2, ft[2] + 0.6, 1.8, 1.05, 2.0, M.belly, { k: 0.4, g }); } });
    B.push([0, by, 0], 0, pitch, 0);
    B.E(0, 0.4, 3.8, 4.6, 4.6, 5.0, M.body, Object.assign({ k: 1.6, g: 0 }, coat));
    B.E(0, 0.2, -4.0, 4.3, 4.4, 5.4, M.body, Object.assign({ k: 1.6, g: 0 }, coat));
    B.E(0, -2.7, 1.2, 3.4, 2.3, 5.4, M.belly, { k: 1.2, g: 0 });
    // peitoral de metal com rebites
    B.E(0, 0.6, 8.0, 3.8, 3.6, 1.6, M.plate, { k: 0.5, g: 1 });
    for (const [x, y] of [[-2.2, 1.6], [0, 2.6], [2.2, 1.6], [-1.6, -0.8], [1.6, -0.8]]) B.E(x, y, 9.4, 0.4, 0.4, 0.3, M.metal, { k: 0, g: 1 });
    // cauda longa listrada com a ponta em chama
    const tw = moving ? Math.sin(ph * TAU) * 1.6 : (pose.breath ? 0.5 : 0);
    const tail = moving ? [[0, 1.6, -8.8], [tw * 0.4, 2.6, -11.6], [tw, 3.6, -14.4], [tw * 1.4, 5.0, -16.4]] : [[0, 1.0, -9.0], [0.4, -0.6, -11.6], [0.8 + tw * 0.3, 0.4, -14.0], [1.2 + tw * 0.6, 2.4, -15.4]];
    B.limb(tail, 1.4, 1.0, M.body, Object.assign({ k: 0.7, g: 2 }, coat));
    const te = tail[3];
    B.C(te[0], te[1], te[2], te[0], te[1] + 3.6, te[2] - 1.2, 1.5, 0.2, M.flame, { k: 0.5, g: 2 });
    B.C(te[0], te[1] + 0.2, te[2] + 0.6, te[0], te[1] + 2.2, te[2] - 0.4, 0.9, 0.15, M.flameCore, { k: 0, g: 2 });
    saddle(B, 4.6, -0.6, 3.4, { girth: 5.6 });
    // ---------- cabeça grande, bochechas brancas, testeira com penacho ----------
    const hb = moving ? Math.sin(ph * TAU * 2) * 0.4 : 0;
    B.push([0, 2.8 + hb, 8.6], 0, -pitch * 0.5 - 2, 0);
    B.C(0, -1.4, -2.0, 0, 1.0, 0.6, 3.2, 3.0, M.body, Object.assign({ k: 1.2, g: 3 }, coat));
    B.E(0, 2.6, 2.0, 3.7, 3.3, 3.3, M.body, Object.assign({ k: 1.0, g: 3 }, coat));
    B.E(0, 1.4, 4.8, 2.2, 1.6, 1.8, M.belly, { k: 0.8, g: 3 });
    B.E(0, 2.2, 6.4, 0.8, 0.6, 0.45, M.nose, { k: 0.1, g: 3 });
    for (const sd of [1, -1]) {
      B.E(sd * 3.0, 1.2, 2.6, 1.9, 2.0, 1.7, M.belly, { k: 0.6, g: 3 });        // bochechas brancas
      B.E(sd * 2.4, 5.4, 1.0, 1.2, 1.2, 0.7, M.body, { k: 0.3, g: 4 });          // orelhas redondas
      B.E(sd * 2.4, 5.4, 1.4, 0.7, 0.7, 0.3, M.dark, { k: 0, g: 4 });
    }
    B.E(0, 4.9, 3.6, 2.4, 0.9, 2.2, M.plate, { k: 0.3, g: 5 });                  // testeira
    for (let i = 0; i < 3; i++) B.C(0, 5.6, 3.0 - i * 0.7, 0, 8.6 - i * 0.4, 1.4 - i * 1.4, 0.9, 0.3, M.accent, { k: 0.3, g: 5 });   // penacho
    const ep = eyePat('#ffcf3a', pose.blink);
    for (const sd of [1, -1]) B.eye(sd * 1.8, 3.1, 4.5, sd * 0.7, 0.2, 0.75, ep, 0.15);
    B.E(0, 1.0, 4.6, 2.6, 0.45, 0.5, M.strap, { k: 0, g: 3 });
    B.pop();
    B.pop();
    return B;
  }

  // asa de penas (Models.kit.featherWing, a mesma dos monstros): voando, gira presa no ombro no ritmo da batida
  // (Models.flightPose com a fase do passo: desce esticada e sobe dobrada em Z, os ossos sempre do mesmo tamanho);
  // parada, fica dobrada junto do corpo. sd = lado
  const WING_REST = { ph: -1, up: -72, fold: 1, sweep: 0, lag: 6, aoa: 0, bob: 0, pitch: 0, flap: -1 };   // de lado, junto do flanco
  function featherWing(B, sd, sh, open, ph, o) {
    const span = o.span || 9, fl = o.feather || 6;
    // dobrada, encosta por fora do flanco (o ombro fica um pouco para fora do corpo)
    Models.kit.featherWing(B, sd, open ? sh : [sh[0] + sd * 0.9, sh[1] + 0.4, sh[2]], open ? Models.flightPose(ph) : WING_REST, {
      g: sd > 0 ? 20 : 21, L: [span * 0.3, span * 0.36, span * 0.24], p1: fl * 0.72, p2: fl * 0.8, n1: o.n || 5, n2: 4, w: o.fw || 1.0,
      r: o.r || 1.3, fan: 74, nTip: 2, mat: o.mat, feather: o.featherMat, tipMat: o.tipMat, f: open ? null : [92, -78, 98],
    });
  }

  // ============================================================
  // PEIXE-VOADOR (nível 8, nada): peixe grande que flutua um palmo acima do chão batendo as nadadeiras como
  // asas; costas azul-escuras, barriga prateada, olhos grandes e cauda em forquilha. Na água funda nada com o
  // dorso de fora.
  // ============================================================
  function flyingFish(pose) {
    const B = builder(1.56);
    const swim = pose.swim != null;
    const moving = pose.run != null || (swim && pose.swim >= 0);
    const ph = pose.run != null ? pose.run : swim && pose.swim >= 0 ? pose.swim : 0;
    const flap = moving ? Math.sin(ph * TAU) : (pose.breath ? 0.35 : -0.15);
    const by = swim ? 1.0 + Math.sin(ph * TAU) * 0.3 : 9.6 + (moving ? Math.sin(ph * TAU) * 0.8 : pose.breath ? 0.6 : 0);
    const sway = moving ? Math.sin(ph * TAU) * 6 : 0;
    B.push([0, by, 0], sway * 0.3, 0, 0);
    B.E(0, 0, 0, 3.4, 3.8, 7.6, M.body, { k: 1.2, g: 0 });
    B.E(0, 1.8, -0.6, 2.4, 2.0, 6.6, M.body2, { k: 1.0, g: 0 });                 // dorso escuro
    B.E(0, -1.6, 0.8, 2.8, 2.2, 6.4, M.belly, { k: 1.0, g: 0 });                 // barriga prateada
    for (let i = 0; i < 4; i++) B.E(0, -0.2, 3.6 - i * 2.4, 3.5, 0.25, 0.35, M.white, { k: 0.2, g: 0 });   // linhas laterais
    // cauda em forquilha (balança)
    B.push([0, 0, -7.0], -sway, 0, 0);
    for (const sg of [1, -1]) B.C(0, 0, -0.2, 0, sg * 3.6, -5.2, 1.4, 0.3, M.fin, { k: 0.4, g: 2 });
    B.E(0, 0, -1.2, 0.7, 1.6, 1.6, M.fin, { k: 0.4, g: 2 });
    B.pop();
    // nadadeiras-asas (batem; abertas para os lados)
    for (const sd of [1, -1]) {
      const g = sd > 0 ? 20 : 21, root = [sd * 3.0, 0.6, 2.6];
      const rays = 4;
      for (let i = 0; i < rays; i++) {
        const t = i / (rays - 1);
        const tip = [sd * (10.6 - t * 2.6), 2.6 + flap * (4.6 - t * 1.6) - t * 1.4, 4.4 - t * 7.0];
        B.C(root[0], root[1], root[2] - t * 1.6, tip[0], tip[1], tip[2], 0.55, 0.2, M.fin, { k: 0.2, g });
        if (i < rays - 1) {
          const tip2 = [sd * (10.6 - (t + 0.33) * 2.6), 2.6 + flap * (4.6 - (t + 0.33) * 1.6) - (t + 0.33) * 1.4, 4.4 - (t + 0.33) * 7.0];
          const mid = mix(tip, tip2, 0.5), mr = mix(root, mid, 0.55);
          B.E(mr[0], mr[1], mr[2] - t * 0.8, 2.0, 0.4, 2.1, M.water, { k: 0.6, g });   // membrana
        }
      }
    }
    // barbatana dorsal atrás da sela
    B.C(0, 3.0, -3.6, 0, 6.0, -6.6, 1.2, 0.2, M.fin, { k: 0.4, g: 1 });
    saddle(B, 3.6, 0.4, 2.8, { girth: 3.8, len: 3.4 });
    // olhos grandes e boca
    const ep = eyePat('#1a3a5a', pose.blink);
    for (const sd of [1, -1]) {
      B.E(sd * 2.6, 1.0, 5.2, 0.9, 1.0, 1.0, M.white, { k: 0.3, g: 3 });
      B.eye(sd * 3.0, 1.0, 5.6, sd * 0.85, 0.15, 0.5, ep, 0.1);
    }
    B.E(0, -0.6, 7.4, 1.2, 0.6, 0.5, M.dark, { k: 0.2, g: 3 });
    B.E(0, -0.2, 6.6, 1.9, 0.4, 0.5, M.strap, { k: 0, g: 3 });
    B.pop();
    if (swim) B.clipY = 0;
    B.hover = !swim;
    return B;
  }

  // ============================================================
  // GRIFO (nível 9): cabeça e asas de águia, corpo de leão. Parado, fica de pé com as asas dobradas; andando,
  // voa baixo batendo as asas, com as patas recolhidas. Patas da frente de ave (garras), de trás de leão.
  // ============================================================
  function griffin(pose) {
    const B = builder(1.5);
    const moving = pose.run != null, ph = moving ? pose.run : 0;
    const fly = moving;
    const alt = fly ? 5.0 + Models.flightPose(ph).bob * 0.8 : 0;            // sobe no fim da descida, afunda na subida
    const by = 10.6 + alt + (pose.breath ? -0.3 : 0);
    const tuck = fly ? 1 : 0;
    // ---------- patas: da frente de águia (amarelas, garras), de trás de leão ----------
    for (const [x, z, front, g] of [[2.4, 4.8, true, 10], [-2.4, 4.8, true, 11], [2.6, -5.6, false, 12], [-2.6, -5.6, false, 13]]) {
      const hip = [x, by - 1.6, z];
      const ftp = tuck ? [x * 1.02, by - 6.4, z + (front ? 1.6 : -3.4)] : [x * 1.04, 1.0, z + (front ? 0.6 : -0.2)];
      if (front) {
        B.E(hip[0], hip[1] + 0.6, hip[2], 1.8, 2.4, 2.0, M.feather2, { k: 0.8, g: 0 });
        const k = ik(hip, ftp, 4.0, 4.6, [0, 0, -1]);
        B.C(hip[0], hip[1], hip[2], k.j[0], k.j[1], k.j[2], 1.4, 0.9, M.feather2, { k: 0.4, g });
        B.C(k.j[0], k.j[1], k.j[2], k.end[0], k.end[1], k.end[2], 0.9, 0.7, M.beak, { k: 0.3, g });
        for (const d of [-0.8, 0, 0.8]) B.C(ftp[0] + d * 0.6, ftp[1], ftp[2], ftp[0] + d, ftp[1] - 0.6, ftp[2] + 1.8, 0.4, 0.12, M.dark, { k: 0, g });
      } else {
        const k = ik(hip, ftp, 4.6, 5.2, [0, 0, 1]);
        B.C(hip[0], hip[1], hip[2], k.j[0], k.j[1], k.j[2], 2.3, 1.5, M.body, { k: 0.5, g });
        B.C(k.j[0], k.j[1], k.j[2], k.end[0], k.end[1], k.end[2], 1.5, 1.2, M.body, { k: 0.4, g });
        B.E(ftp[0], ftp[1] - 0.2, ftp[2] + 0.5, 1.5, 0.95, 1.8, M.body, { k: 0.4, g });
      }
    }
    B.push([0, by, 0], 0, fly ? -6 : 0, 0);
    B.E(0, 0.2, -3.8, 4.0, 4.0, 5.2, M.body, { k: 1.6, g: 0 });                  // ancas de leão
    B.E(0, 0.8, 3.4, 4.2, 4.4, 4.6, M.feather2, { k: 1.6, g: 0 });               // peito emplumado
    for (const [x, y, z] of [[2.2, -1.0, 6.4], [-2.2, -1.0, 6.4], [0, -2.4, 6.0], [0, 1.0, 7.4]]) B.E(x, y, z, 1.7, 1.6, 1.5, M.feather2, { k: 0.8, g: 0 });
    // cauda de leão com tufo
    const tw = fly ? Math.sin(ph * TAU) * 0.8 : 0;
    B.limb([[0, 1.2, -8.6], [tw, 0.4, -11.4], [tw * 1.5, 1.6, -13.8]], 1.0, 0.7, M.body, { k: 0.5, g: 2 });
    B.E(tw * 1.5, 1.8, -14.4, 1.2, 1.4, 1.5, M.dark, { k: 0.5, g: 2 });
    // asas: dobradas ao longo do corpo (parado) ou abertas batendo (voando)
    for (const sd of [1, -1]) featherWing(B, sd, [sd * 3.2, 3.2, 3.2], fly, ph, { span: 13, mat: M.feather, featherMat: M.feather, tipMat: M.feather2, feather: 7.5, fw: 1.2, n: 6 });
    saddle(B, 4.6, -0.6, 3.4, { girth: 5.4 });
    // ---------- cabeça de águia ----------
    B.push([0, 3.6, 7.6], 0, fly ? 4 : -6, 0);
    B.C(0, -1.6, -1.6, 0, 1.0, 0.6, 2.6, 2.4, M.feather2, { k: 1.0, g: 3 });
    B.E(0, 2.6, 1.6, 2.9, 2.7, 2.9, M.feather2, { k: 0.9, g: 3 });
    B.C(0, 2.6, 3.8, 0, 1.6, 6.4, 1.4, 0.5, M.beak, { k: 0.4, g: 3 });           // bico curvo
    B.C(0, 1.6, 6.4, 0, 0.4, 6.4, 0.55, 0.15, M.beak, { k: 0.2, g: 3 });
    for (const sd of [1, -1]) B.C(sd * 1.6, 4.4, 0.2, sd * 2.6, 6.6, -1.6, 0.9, 0.2, M.feather2, { k: 0.3, g: 4 });   // tufos
    B.E(0, 4.4, 1.0, 2.2, 0.8, 1.6, M.feather, { k: 0.3, g: 4 });
    const ep = eyePat('#ffb020', pose.blink);
    for (const sd of [1, -1]) B.eye(sd * 2.1, 3.2, 3.0, sd * 0.8, 0.3, 0.55, ep, 0.15);
    B.E(0, 1.6, 4.4, 1.9, 0.4, 0.45, M.strap, { k: 0, g: 3 });
    B.pop();
    B.pop();
    B.hover = fly;
    return B;
  }

  // ============================================================
  // DRAGÃO CELESTE (nível 10, nada): dragão do oriente de corpo comprido de serpente que flutua ondulando
  // (a onda corre do pescoço para a cauda), quatro patinhas de garras, chifres dourados, crina branca e
  // bigodes longos. Na água funda só as corcovas e a cabeça ficam de fora.
  // ============================================================
  function celestialDragon(pose) {
    const B = builder(1.5);
    const swim = pose.swim != null;
    const moving = pose.run != null || (swim && pose.swim >= 0);
    const ph = pose.run != null ? pose.run : swim && pose.swim >= 0 ? pose.swim : (pose.breath ? 0.12 : 0);
    const by = swim ? 1.8 : 9.0;
    const A = swim ? 2.2 : 1.5;
    // corpo: pontos ao longo de z; a onda sobe/desce e balança de lado (o pescoço sobe na frente)
    const N = 12, pts = [];
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), z = lerp(4.0, -24.0, t);
      const w = Math.sin(t * TAU * 1.1 - ph * TAU);
      const neck = Math.max(0, 0.22 - t) / 0.22;
      pts.push([Math.sin(t * TAU * 0.6 - ph * TAU) * (0.6 + t * 2.4), by + w * A * (0.25 + t) + neck * neck * 4.6, z + neck * 1.6, lerp(3.2, 0.8, Math.pow(t, 1.05))]);
    }
    for (let i = 0; i < N - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      B.C(a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3], M.body, { k: 1.0, g: i < 3 ? 0 : 2 });
      B.C(a[0], a[1] - a[3] * 0.55, a[2] + 0.3, b[0], b[1] - b[3] * 0.55, b[2] + 0.3, a[3] * 0.62, b[3] * 0.62, M.belly, { k: 0.6, g: i < 3 ? 0 : 2 });
      if (i % 2 === 0 && i > 2) B.C(a[0], a[1] + a[3] * 0.8, a[2], a[0], a[1] + a[3] + 2.0, a[2] - 1.8, 1.0, 0.2, M.mane, { k: 0.3, g: 2 });   // crina
    }
    const te = pts[N - 1];
    B.C(te[0], te[1], te[2], te[0], te[1] + 1.8, te[2] - 3.2, 1.3, 0.2, M.mane, { k: 0.3, g: 2 });   // pincel da cauda
    B.C(te[0], te[1], te[2], te[0], te[1] - 1.6, te[2] - 2.8, 1.1, 0.2, M.mane, { k: 0.3, g: 2 });
    // patinhas com garras (penduradas; remam devagar)
    for (const [i, sd, g] of [[2, 1, 10], [2, -1, 11], [7, 1, 12], [7, -1, 13]]) {
      const p0 = pts[i], kk = Math.sin(ph * TAU + i + sd) * 1.2;
      const p1 = [p0[0] + sd * 2.6, p0[1] - 2.8, p0[2] + kk], p2 = [p0[0] + sd * 3.0, p0[1] - 4.8, p0[2] + 1.0 + kk];
      B.limb([[p0[0] + sd * 1.6, p0[1] - 0.6, p0[2]], p1, p2], 1.0, 0.65, M.body, { k: 0.4, g });
      for (const d of [-0.5, 0.5]) B.C(p2[0], p2[1], p2[2], p2[0] + d, p2[1] - 0.6, p2[2] + 1.2, 0.32, 0.1, M.horn, { k: 0, g });
    }
    // sela logo atrás do pescoço
    const sp = pts[3];
    B.push([sp[0], sp[1], sp[2]], 0, 0, 0);
    saddle(B, sp[3] - 0.4, 0, 2.6, { girth: 2.8, len: 3.2 });
    B.pop();
    // ---------- cabeça de dragão (no alto do pescoço) ----------
    const h0 = pts[0];
    B.push([h0[0], h0[1] + 1.4, h0[2] + 1.8], 0, -2 + Math.sin(ph * TAU) * 3, 0);
    B.E(0, 1.2, 0.6, 3.1, 2.8, 3.2, M.body, { k: 0.9, g: 3 });
    B.E(0, 0.6, 4.0, 2.3, 1.8, 3.0, M.body, { k: 0.7, g: 3 });                   // focinho comprido
    B.E(0, -0.6, 3.6, 1.9, 0.9, 2.8, M.belly, { k: 0.5, g: 3 });                 // queixo
    B.E(0, 1.8, 6.6, 1.2, 1.0, 0.8, M.body, { k: 0.4, g: 3 });
    for (const sd of [1, -1]) B.E(sd * 0.7, 2.2, 7.2, 0.3, 0.3, 0.2, M.nose, { k: 0, g: 3 });
    for (const sd of [1, -1]) {
      B.limb([[sd * 1.4, 3.6, -0.4], [sd * 2.4, 6.4, -2.0], [sd * 3.4, 7.8, -3.8]], 0.7, 0.28, M.horn, { k: 0.2, g: 4 });   // chifres
      B.C(sd * 2.2, 6.2, -1.8, sd * 3.8, 6.8, -0.8, 0.4, 0.15, M.horn, { k: 0, g: 4 });
      B.limb([[sd * 1.4, 0.6, 6.2], [sd * 3.4, 0.0, 5.0], [sd * 5.0, -0.8, 2.4], [sd * 5.8, -2.0, 0.0]], 0.35, 0.15, M.mane, { k: 0.1, g: 5 });   // bigodes
      B.C(sd * 1.8, 2.6, -1.4, sd * 2.8, 0.8, -4.2, 1.2, 0.3, M.mane, { k: 0.3, g: 4 });   // crina da nuca
    }
    const ep = eyePat('#ffcf3a', pose.blink);
    for (const sd of [1, -1]) B.eye(sd * 2.3, 2.0, 1.9, sd * 0.8, 0.3, 0.55, ep, 0.15);
    B.E(0, 0.5, 4.4, 2.3, 0.4, 0.45, M.strap, { k: 0, g: 3 });
    B.pop();
    if (swim) B.clipY = 0;
    B.hover = !swim;
    return B;
  }

  // ============================================================
  // UNICÓRNIO (obra-prima): cavalo branco de pernas longas e cascos dourados, chifre espiral dourado, crina e
  // cauda longas em tons pastel (rosa, azul e lilás) que voam no galope.
  // ============================================================
  function unicorn(pose) {
    const B = builder(1.45);
    const ph = pose.run != null ? pose.run : 0, moving = pose.run != null;
    const gait = { offs: [0.55, 0.65, 0.0, 0.1], duty: 0.4, stride: 8.6, lift: 3.4 };
    const bob = moving ? Math.sin(ph * TAU * 2 - 0.5) * 0.8 : (pose.breath ? -0.3 : 0);
    const pitch = moving ? Math.sin(ph * TAU + 0.5) * 5 : 0;
    const by = 13.0 + bob, sp = Math.sin(pitch * Math.PI / 180);
    quadLegs(B, by, sp, [[2.3, 6.4, true], [-2.3, 6.4, true], [2.4, -6.2, false], [-2.4, -6.2, false]], ph, moving, gait,
      { l1f: 5.6, l2f: 6.2, l1h: 5.8, l2h: 6.6, rf: [1.8, 1.1, 0.9], rh: [2.2, 1.2, 0.9], mat: M.body, hipDrop: 1.6, footY: 1.3,
        paw: (ft, g) => { B.C(ft[0], ft[1] + 0.6, ft[2] + 0.2, ft[0], ft[1] - 0.6, ft[2] + 0.4, 1.0, 1.15, M.hoof, { k: 0.2, g }); B.E(ft[0], ft[1] + 1.4, ft[2] + 0.1, 1.1, 0.8, 1.1, M.mane2, { k: 0.4, g }); } });
    B.push([0, by, 0], 0, pitch, 0);
    B.E(0, 0, 0.4, 3.9, 4.0, 8.0, M.body, { k: 1.4, g: 0 });                    // tronco
    B.E(0, 0.6, 5.4, 3.7, 4.0, 3.6, M.body, { k: 1.4, g: 0 });                  // peito
    B.E(0, 0.6, -5.4, 3.9, 4.0, 3.8, M.body, { k: 1.4, g: 0 });                 // anca
    B.E(0, -2.4, 0.6, 2.9, 1.8, 6.0, M.body2, { k: 1.0, g: 0 });                // sombra da barriga
    // cauda longa em mechas (voa para trás no galope)
    const tw = moving ? Math.sin(ph * TAU) * 1.2 : (pose.breath ? 0.3 : 0);
    const tl = moving ? 1 : 0;
    for (let i = 0; i < 4; i++) {
      const m = [M.mane, M.mane2, M.accent, M.mane][i];
      const x0 = (i - 1.5) * 0.5;
      B.limb([[x0, 2.0, -9.0], [x0 + tw * 0.6, 1.0 + tl * 1.2 - i * 0.3, -11.6 - tl * 1.0], [x0 + tw, -1.0 + tl * 2.0 - i * 0.6, -14.0 - tl * 2.4], [x0 + tw * 1.4, -3.4 + tl * 2.6 - i * 0.6, -15.4 - tl * 3.4]], 1.1, 0.4, m, { k: 0.5, g: 2 });
    }
    saddle(B, 4.0, -0.6, 3.0, { girth: 5.0 });
    // ---------- pescoço arqueado, cabeça comprida, crina e chifre ----------
    const hb = moving ? Math.sin(ph * TAU * 2) * 0.6 : (pose.breath ? 0.25 : 0);
    const neck = [[0, 1.6, 6.6], [0, 4.8 + hb * 0.5, 8.6], [0, 8.0 + hb, 9.8]];
    B.limb(neck, 2.6, 2.0, M.body, { k: 1.2, g: 3 });
    for (let i = 0; i < 6; i++) {
      const t = i / 5, q = mix(neck[0], neck[2], t), m = [M.mane, M.mane2, M.accent][i % 3];
      B.C(q[0], q[1] + 1.4, q[2] - 1.0, q[0] + (i % 2 ? 1.4 : -1.4), q[1] + 2.2 - t * 0.6, q[2] - 3.2 - (moving ? 1.2 : 0), 1.1, 0.3, m, { k: 0.4, g: 4 });
    }
    B.push(neck[2], 0, 34, 0);
    B.E(0, 0.6, 0.4, 2.3, 2.4, 2.6, M.body, { k: 0.9, g: 5 });
    B.C(0, 0.2, 1.6, 0, -0.6, 5.2, 1.9, 1.4, M.body, { k: 0.8, g: 5 });          // focinho comprido
    B.E(0, -0.8, 5.0, 1.5, 1.2, 1.2, M.body2, { k: 0.5, g: 5 });
    for (const sd of [1, -1]) {
      B.C(sd * 1.2, 2.4, -0.4, sd * 1.5, 4.4, -1.0, 0.8, 0.25, M.body, { k: 0.3, g: 6 });   // orelhas
      B.E(sd * 0.7, -0.6, 6.0, 0.25, 0.25, 0.2, M.nose, { k: 0, g: 5 });
    }
    // chifre espiral dourado (anéis ao longo do cone)
    B.C(0, 2.6, 1.6, 0, 7.8, 3.6, 0.9, 0.15, M.horn, { k: 0, g: 7 });
    for (let i = 1; i < 5; i++) { const t = i / 5; B.T(0, lerp(2.6, 7.8, t), lerp(1.6, 3.6, t), lerp(0.85, 0.2, t), 0.18, M.metal, { k: 0, g: 7, rot: [0, -20, 0] }); }
    const ep = eyePat('#7a4ad8', pose.blink);
    for (const sd of [1, -1]) B.eye(sd * 1.9, 1.0, 1.6, sd * 0.85, 0.25, 0.45, ep, 0.15);
    B.T(0, -0.4, 3.6, 1.6, 0.3, M.strap, { k: 0, g: 5, rot: [0, 70, 0] });      // cabresto
    B.pop();
    B.pop();
    return B;
  }

  // ============================================================
  // FÊNIX (obra-prima): ave de fogo de penas vermelhas e douradas, asas com as pontas em chama, crista de fogo e
  // a cauda longa de plumas em chama. Parada, fica de pé com as asas dobradas e as chamas tremulando; andando,
  // voa baixo batendo as asas.
  // ============================================================
  function phoenix(pose) {
    const B = builder(1.62);
    const moving = pose.run != null, ph = moving ? pose.run : 0;
    const fly = moving;
    const alt = fly ? 5.6 + Models.flightPose(ph).bob * 0.8 : 0;            // sobe no fim da descida, afunda na subida
    const flick = pose.breath ? 1 : 0;
    const by = 12.0 + alt + (pose.breath ? -0.3 : 0);
    // pernas douradas (de pé) ou recolhidas (voando)
    for (const [sd, g] of [[1, 10], [-1, 11]]) {
      const hip = [sd * 2.0, by - 2.4, 0.2];
      const ftp = fly ? [sd * 2.0, by - 6.2, -2.4] : [sd * 2.2, 0.9, 0.8];
      const k = ik(hip, ftp, 4.6, 5.6, [0, 0, -1]);
      B.C(hip[0], hip[1], hip[2], k.j[0], k.j[1], k.j[2], 1.0, 0.7, M.beak, { k: 0.3, g });
      B.C(k.j[0], k.j[1], k.j[2], k.end[0], k.end[1], k.end[2], 0.7, 0.55, M.beak, { k: 0.3, g });
      for (const d of [-0.9, 0, 0.9]) B.C(ftp[0], ftp[1], ftp[2], ftp[0] + d * 1.1, ftp[1] - 0.5, ftp[2] + 2.0 - Math.abs(d) * 0.4, 0.4, 0.15, M.beak, { k: 0.2, g });
    }
    B.push([0, by, 0], 0, fly ? -8 : 0, 0);
    B.E(0, 0, 0, 3.8, 3.9, 5.0, M.body, { k: 1.4, g: 0 });
    B.E(0, -0.6, 3.0, 3.0, 3.2, 2.6, M.belly, { k: 1.2, g: 0 });                // peito dourado
    // cauda de plumas em chama (longa, ondula)
    for (let i = 0; i < 5; i++) {
      const a = (i / 4 - 0.5) * 1.2, w = Math.sin(ph * TAU * (fly ? 1 : 0) + i) * (fly ? 1.0 : 0.3);
      const p0 = [Math.sin(a) * 0.8, 0.4, -4.4], p1 = [Math.sin(a) * 2.6 + w, -1.0 + Math.cos(a) * 1.2, -9.4], p2 = [Math.sin(a) * 3.6 + w * 1.6, -2.6 + (flick ? 0.6 : 0), -14.2 + Math.abs(a) * 2.4];
      B.limb([p0, p1, p2], 0.9, 0.5, i % 2 ? M.body : M.accent, { k: 0.3, g: 2 });
      B.C(p2[0], p2[1], p2[2], p2[0], p2[1] + 2.6 + flick * 0.8, p2[2] - 1.6, 1.4, 0.2, M.flame, { k: 0.5, g: 2 });
      B.C(p2[0], p2[1] + 0.2, p2[2] + 0.5, p2[0], p2[1] + 1.6 + flick * 0.6, p2[2] - 0.8, 0.8, 0.15, M.flameCore, { k: 0, g: 2 });
    }
    // asas (pontas em chama)
    for (const sd of [1, -1]) featherWing(B, sd, [sd * 3.0, 2.6, 2.0], fly, ph, { span: 13, mat: M.body, featherMat: M.accent, tipMat: M.flame, feather: 7.6, fw: 1.25, n: 6 });
    saddle(B, 3.8, -0.4, 3.0, { girth: 4.8 });
    // ---------- cabeça com crista de fogo ----------
    B.push([0, 4.2, 5.0], 0, fly ? 6 : -4, 0);
    B.C(0, -2.2, -1.4, 0, 1.4, 0.8, 2.4, 2.2, M.body, { k: 0.9, g: 3 });
    B.E(0, 2.6, 1.6, 2.9, 2.6, 2.8, M.body, { k: 0.8, g: 3 });
    B.C(0, 2.4, 3.8, 0, 1.4, 6.6, 1.25, 0.2, M.beak, { k: 0.3, g: 3 });
    for (let i = 0; i < 4; i++) {
      const z = 1.6 - i * 1.0, h = 3.0 + (i % 2) * 1.4 + flick * 0.6;
      B.C(0, 4.0, z, 0, 4.0 + h, z - 1.8, 1.1, 0.2, M.flame, { k: 0.4, g: 4 });
      B.C(0, 4.1, z + 0.4, 0, 4.1 + h * 0.6, z - 0.9, 0.6, 0.15, M.flameCore, { k: 0, g: 4 });
    }
    const ep = eyePat('#ffe27a', pose.blink, 'glow');
    for (const sd of [1, -1]) B.eye(sd * 2.1, 3.0, 3.0, sd * 0.8, 0.25, 0.55, ep, 0.15);
    B.E(0, 1.7, 4.4, 1.8, 0.4, 0.45, M.strap, { k: 0, g: 3 });
    B.pop();
    B.pop();
    B.hover = fly;
    return B;
  }

  // ============================================================
  // BARCO DE MADEIRA (v0.29, missão-tutorial das profissões): não é criatura, é um barquinho a remo de tábuas.
  // Casco aberto (fundo escuro por dentro e a borda de madeira clara em volta), banco no meio onde o treinador
  // senta, dois remos nas forquetas e uma lanterna na proa. Só aparece na água funda (em terra o treinador anda
  // a pé: js/worldview.js): nos quadros de nado os remos remam (a pá entra na água e varre para trás, sai e volta
  // por cima) e o casco joga de leve; parado (swimI), os remos descansam ao longo do casco e ele balança.
  // ============================================================
  function woodenBoat(pose) {
    const B = builder(1.0);
    const swim = pose.swim != null, rowing = swim && pose.swim >= 0;
    const ph = rowing ? pose.swim : 0;
    const bob = swim ? Math.sin((rowing ? ph : 0.15) * TAU) * 0.35 : (pose.breath ? -0.2 : 0);
    const pitch = rowing ? Math.sin(ph * TAU + 0.6) * 2.2 : 0;
    const roll = swim ? Math.sin((rowing ? ph * 2 : 0.3) * TAU) * 1.2 : 0;
    // tábuas: costuras na horizontal (mais escuras)
    const planks = (x, y, z) => Math.abs(Math.sin(y * 2.1 + 0.9)) < 0.2;
    // contorno da borda: meia-largura e altura ao longo do barco (proa em +z, mais alta e fina; popa reta)
    const HALF = 6.2, BOW = 13.2, STERN = -10.4;
    const edge = (z) => {
      const t = z >= 0 ? z / BOW : z / STERN;                 // 0 no meio, 1 nas pontas
      const w = z >= 0 ? HALF * Math.sqrt(Math.max(0, 1 - t * t * t)) : HALF * (1 - 0.45 * t * t);
      const y = 3.3 + (z > 0 ? Math.pow(t, 2.2) * 2.8 : Math.pow(t, 2) * 0.9);
      return [w, y];
    };
    B.push([0, bob, 0], 0, pitch, roll);
    // ---------- casco: fundo largo, proa afinando e subindo, popa reta ----------
    B.X(0, 0.6, -1.0, HALF - 0.9, 2.2, 8.4, 2.0, M.body, { k: 0.5, g: 0, pat: planks, mat2: M.body2 });
    B.C(0, 0.9, 6.0, 0, 3.4, BOW + 0.6, HALF - 1.0, 0.7, M.body, { k: 0.9, g: 0, pat: planks, mat2: M.body2 });
    B.X(0, 1.5, STERN + 0.9, HALF - 1.5, 2.0, 0.9, 0.8, M.body, { k: 0.6, g: 0, pat: planks, mat2: M.body2 });   // popa (espelho)
    B.E(0, -0.4, -0.8, HALF - 1.6, 0.9, 10.2, M.body2, { k: 0.4, g: 0 });                                       // quilha
    // fundo por dentro (escuro) e as cavernas (costelas) que aparecem de cima
    B.X(0, 2.7, -0.6, HALF - 1.7, 0.3, 8.2, 0.4, M.dark, { k: 0.2, g: 1 });
    B.X(0, 2.8, 8.2, HALF - 3.4, 0.3, 2.6, 0.4, M.dark, { k: 0.2, g: 1 });
    for (const z of [-6.0, -3.6, 3.0, 5.6]) B.X(0, 2.95, z, HALF - 1.9, 0.18, 0.28, 0.1, M.body2, { k: 0, g: 1 });
    // borda (amurada) de madeira clara e a faixa pintada logo abaixo, dos dois lados e na popa
    for (const sd of [1, -1]) {
      const pts = [], stripe = [];
      for (let i = 0; i <= 12; i++) {
        const z = STERN + (BOW - STERN) * i / 12;
        const [w, y] = edge(z);
        pts.push([sd * w, y, z]);
        stripe.push([sd * (w + 0.25), y - 1.0, Math.min(z, BOW - 1.2)]);
      }
      for (let i = 0; i < pts.length - 1; i++) {
        B.C(pts[i][0], pts[i][1], pts[i][2], pts[i + 1][0], pts[i + 1][1], pts[i + 1][2], 0.7, 0.7, M.trim, { k: 0.2, g: 2 });
        if (i < pts.length - 2) B.C(stripe[i][0], stripe[i][1], stripe[i][2], stripe[i + 1][0], stripe[i + 1][1], stripe[i + 1][2], 0.5, 0.5, M.accent, { k: 0.2, g: 2 });
      }
    }
    { const [w, y] = edge(STERN); B.C(-w, y, STERN, w, y, STERN, 0.7, 0.7, M.trim, { k: 0.2, g: 2 }); }
    // ---------- bancos ----------
    B.X(0, 3.2, -1.4, HALF - 0.9, 0.42, 1.1, 0.25, M.seat, { k: 0.1, g: 3 });     // do remador
    B.setSeat(0, 3.6, -1.6);
    B.X(0, 3.1, -7.6, HALF - 1.6, 0.38, 0.9, 0.25, M.seat, { k: 0.1, g: 3 });     // da popa
    // ---------- lanterna baixinha na proa (não tapa o treinador de frente) ----------
    const [, by] = edge(BOW - 1.4);
    B.C(0, by - 0.4, BOW - 1.4, 0, by + 1.6, BOW - 0.6, 0.3, 0.26, M.leather, { k: 0, g: 4 });
    B.X(0, by + 0.9, BOW + 0.4, 0.55, 0.65, 0.55, 0.2, M.glow, { k: 0, g: 5 });
    B.E(0, by + 1.65, BOW + 0.4, 0.7, 0.2, 0.7, M.metal, { k: 0, g: 5 });
    // ---------- remos ----------
    // forqueta (pivô) em cada borda; a pá varre de frente para trás na água (remada) e volta por cima (pá deitada)
    for (const sd of [1, -1]) {
      const g = sd > 0 ? 10 : 11;
      const [lw, ly] = edge(-0.4);
      const lock = [sd * lw, ly + 0.2, -0.4];
      B.T(lock[0], lock[1] + 0.35, lock[2], 0.55, 0.22, M.metal, { k: 0, g, rot: [0, 0, 90] });
      let sweep, depth, flat;
      if (rowing) {
        // 4 quadros: no ar lá na frente, entra na água na frente, varre para trás na água, sai atrás
        const c = ph * TAU + Math.PI / 4;
        sweep = Math.sin(c) * 34;                       // ângulo (graus): para a frente (+) ou para trás (-)
        const pull = Math.cos(c) < 0;                   // remada (da frente para trás): a pá na água
        depth = pull ? -1.0 : 1.4 + Math.cos(c) * 0.6;  // na volta, por cima da água
        flat = !pull;
      } else if (swim) { sweep = -24; depth = -0.6; flat = true; }      // parado na água: remos descansando
      else { sweep = -14; depth = 1.4; flat = true; }                   // fora da água (retrato): remos recolhidos
      const r = sweep * Math.PI / 180;
      const out = [Math.cos(r) * sd, 0, Math.sin(r)];                  // direção do remo, da forqueta para fora
      const reach = 8.6, inner = 3.0;
      const blade = [lock[0] + out[0] * reach, depth, lock[2] + out[2] * reach];
      // o punho fica nas mãos do treinador sentado (pose ride: as mãos na frente do peito) e anda ao contrário da pá
      const handle = [sd * 2.6, 7.0, 0.6 - out[2] * inner * 0.5];
      B.C(handle[0], handle[1], handle[2], blade[0], blade[1], blade[2], 0.34, 0.3, M.leather, { k: 0, g });  // cabo do remo
      B.E(handle[0], handle[1], handle[2], 0.45, 0.45, 0.45, M.seat, { k: 0, g });                           // punho
      const d = norm(sub(blade, lock)), ax = norm([d[2], 0, -d[0]]), ay = [d[1] * ax[2] - d[2] * ax[1], d[2] * ax[0] - d[0] * ax[2], d[0] * ax[1] - d[1] * ax[0]];
      B.E(blade[0] + d[0] * 0.8, blade[1] + d[1] * 0.8, blade[2] + d[2] * 0.8, flat ? 1.0 : 0.28, flat ? 0.28 : 1.0, 2.0, M.trim, { k: 0.2, g, axes: [ax, ay, d] });   // pá
    }
    B.pop();
    if (swim) B.clipY = 0;
    return B;
  }

  // ============================================================
  // GRANDE FÊNIX (v0.31, exclusiva do Passe de Temporada premium, no nível 1): a fênix ancestral, bem maior que a
  // da obra-prima. Penas douradas e peito branco-dourado, asas largas que vão do carmim ao ouro com as pontas em
  // fogo azul, coroa de três plumas de fogo com uma auréola de luz atrás da cabeça e a cauda de sete plumas longas
  // com "olhos" de chama nas pontas. Parada, fica de pé com as chamas tremulando; andando, voa baixo batendo as asas.
  // ============================================================
  function greatPhoenix(pose) {
    const B = builder(1.8);
    const moving = pose.run != null, ph = moving ? pose.run : 0;
    const fly = moving;
    const alt = fly ? 6.2 + Models.flightPose(ph).bob * 0.9 : 0;            // sobe no fim da descida, afunda na subida
    const flick = pose.breath ? 1 : 0;
    const by = 12.8 + alt + (pose.breath ? -0.3 : 0);
    // pernas douradas com calças de penas e garras claras (de pé) ou recolhidas (voando)
    for (const [sd, g] of [[1, 10], [-1, 11]]) {
      const hip = [sd * 2.2, by - 2.6, 0.2];
      const ftp = fly ? [sd * 2.2, by - 6.8, -2.8] : [sd * 2.4, 0.9, 0.8];
      const k = ik(hip, ftp, 4.9, 5.9, [0, 0, -1]);
      B.E(hip[0], hip[1] + 0.2, hip[2], 1.7, 2.0, 1.7, M.body, { k: 0.6, g });
      B.C(hip[0], hip[1], hip[2], k.j[0], k.j[1], k.j[2], 1.1, 0.8, M.beak, { k: 0.3, g });
      B.C(k.j[0], k.j[1], k.j[2], k.end[0], k.end[1], k.end[2], 0.8, 0.6, M.beak, { k: 0.3, g });
      for (const d of [-0.9, 0, 0.9]) B.C(ftp[0], ftp[1], ftp[2], ftp[0] + d * 1.2, ftp[1] - 0.5, ftp[2] + 2.2 - Math.abs(d) * 0.4, 0.45, 0.15, M.horn, { k: 0.2, g });
    }
    B.push([0, by, 0], 0, fly ? -8 : 0, 0);
    B.E(0, 0, 0, 4.2, 4.3, 5.6, M.body, { k: 1.5, g: 0 });
    B.E(0, 1.6, -1.2, 3.2, 2.4, 4.6, M.accent, { k: 1.2, g: 0 });              // dorso carmim
    B.E(0, -0.6, 3.4, 3.4, 3.6, 2.9, M.belly, { k: 1.3, g: 0 });               // peito branco-dourado
    for (const [x, y, z] of [[2.0, -1.8, 5.2], [-2.0, -1.8, 5.2], [0, -3.0, 4.6]]) B.E(x, y, z, 1.6, 1.4, 1.4, M.belly, { k: 0.8, g: 0 });
    // cauda de sete plumas longas (as do meio mais compridas) com olhos de chama nas pontas
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 1.5, w = Math.sin(ph * TAU * (fly ? 1 : 0) + i * 0.9) * (fly ? 1.1 : 0.3);
      const L = 1 - Math.abs(i / 6 - 0.5) * 0.5;
      const p0 = [Math.sin(a) * 0.9, 0.4, -4.8], p1 = [Math.sin(a) * 3.2 + w, -1.2 + Math.cos(a) * 1.4, -10.4 * L - 0.6];
      const p2 = [Math.sin(a) * 4.8 + w * 1.6, -2.8 + flick * 0.6, -17.6 * L + Math.abs(a) * 1.6];
      B.limb([p0, p1, p2], 1.0, 0.55, i % 2 ? M.body : M.accent, { k: 0.3, g: 2 });
      B.E(p2[0], p2[1], p2[2], 1.5, 0.5, 1.9, M.flame, { k: 0.4, g: 2 });
      B.E(p2[0], p2[1] + 0.25, p2[2], 0.8, 0.5, 1.0, M.flameCore, { k: 0, g: 2 });
      B.C(p2[0], p2[1], p2[2] - 1.0, p2[0], p2[1] + 2.4 + flick * 0.8, p2[2] - 2.8, 1.0, 0.15, M.flame, { k: 0.4, g: 2 });
    }
    // asas largas (pontas em fogo azul)
    for (const sd of [1, -1]) featherWing(B, sd, [sd * 3.3, 2.9, 2.2], fly, ph, { span: 16, mat: M.body, featherMat: M.accent, tipMat: M.flameCore, feather: 9, fw: 1.35, n: 7 });
    saddle(B, 4.2, -0.4, 3.3, { girth: 5.2 });
    // ---------- cabeça: coroa de três plumas de fogo e a auréola de luz ----------
    B.push([0, 4.6, 5.6], 0, fly ? 6 : -4, 0);
    B.C(0, -2.4, -1.6, 0, 1.4, 0.8, 2.6, 2.4, M.body, { k: 0.9, g: 3 });
    B.E(0, 2.8, 1.8, 3.1, 2.8, 3.0, M.body, { k: 0.8, g: 3 });
    B.E(0, 1.9, 3.1, 2.2, 1.5, 1.9, M.belly, { k: 0.6, g: 3 });               // faces claras
    B.C(0, 2.6, 4.2, 0, 1.4, 7.2, 1.35, 0.2, M.beak, { k: 0.3, g: 3 });       // bico dourado
    for (let i = -1; i <= 1; i++) {
      const h = (i ? 4.0 : 5.8) + flick * 0.7;
      B.C(i * 1.2, 4.4, 1.0 - Math.abs(i) * 0.4, i * 2.1, 4.4 + h, -1.2, 1.05, 0.2, M.flame, { k: 0.4, g: 4 });
      B.C(i * 1.2, 4.5, 1.3 - Math.abs(i) * 0.4, i * 1.7, 4.5 + h * 0.62, -0.3, 0.55, 0.12, M.flameCore, { k: 0, g: 4 });
    }
    B.T(0, 5.4, -1.6, 4.4, 0.4, M.glow, { k: 0, g: 6, rot: [0, 90, 0] });    // auréola atrás da cabeça
    const ep = eyePat('#bfe8ff', pose.blink, 'glow');
    for (const sd of [1, -1]) B.eye(sd * 2.25, 3.2, 3.2, sd * 0.8, 0.25, 0.55, ep, 0.15);
    B.E(0, 1.8, 4.6, 1.9, 0.4, 0.45, M.strap, { k: 0, g: 3 });
    B.pop();
    B.pop();
    B.hover = fly;
    return B;
  }

  // ============================================================
  // DAMA DAS ÁGUAS (v0.31, receita do Festival da Pesca): a serpente marinha dos lagos, agora mansa e de sela.
  // Corpo comprido azul-profundo com faixas turquesa e ventre perolado, deitado em S: em terra anda rastejando
  // (a onda corre da cabeça para a cauda, como a do chefe); o pescoço fica erguido como o de uma naja, com o
  // capelo de barbatanas, véus d'água na nuca e a concha com a pérola na testa. Na água funda nada com as
  // corcovas e o pescoço de fora.
  // ============================================================
  function waterLady(pose) {
    const B = builder(1.42);
    const swim = pose.swim != null;
    const moving = pose.run != null || (swim && pose.swim >= 0);
    const ph = pose.run != null ? pose.run : swim && pose.swim >= 0 ? pose.swim : (pose.breath ? 0.06 : 0);
    const N = 13, pts = [];
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), z = lerp(3.0, -26.0, t);
      const r = lerp(2.9, 0.6, Math.pow(t, 1.1));
      if (swim) {
        // corcovas que sobem e descem (a onda corre para trás)
        const w = Math.sin(t * TAU * 1.2 - ph * TAU);
        pts.push([Math.sin(t * TAU * 0.5 - ph * TAU) * (0.4 + t * 1.6), 0.4 + w * 1.7 * (0.35 + t * 0.65), z, r]);
      } else {
        // deitada em S no chão; andando, o S corre para trás
        const amp = (1.4 + 3.0 * Math.sin(Math.PI * Math.min(1, t * 1.1))) * (moving ? 1 : 0.75);
        pts.push([Math.sin(t * TAU * 0.75 - ph * TAU) * amp * Math.min(1, t * 3 + 0.15), r * 0.95, z, r]);
      }
    }
    const band = (x, y, z) => Math.sin(z * 0.95 + Math.sin(x * 0.4)) > 0.55 && y > 0.6;
    for (let i = 0; i < N - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      B.C(a[0], a[1], a[2], b[0], b[1], b[2], a[3], b[3], M.body, { k: 1.0, g: i < 3 ? 0 : 2, pat: band, mat2: M.accent });
      B.C(a[0], a[1] - a[3] * 0.5, a[2] + 0.3, b[0], b[1] - b[3] * 0.5, b[2] + 0.3, a[3] * 0.62, b[3] * 0.62, M.belly, { k: 0.6, g: i < 3 ? 0 : 2 });
      if (i % 2 === 1 && i > 2 && i < N - 2) B.C(a[0], a[1] + a[3] * 0.7, a[2], a[0], a[1] + a[3] + 1.4, a[2] - 1.1, 0.5, 0.12, M.mane, { k: 0.2, g: 2 });   // barbatana do lombo
    }
    const te = pts[N - 1], tp = pts[N - 2];
    const ty = Math.atan2(te[0] - tp[0], te[2] - tp[2]) * 180 / Math.PI;
    for (const sd of [1, -1]) B.E(te[0] + sd * 1.0, te[1] + 0.4, te[2] - 0.8, 0.35, 1.5, 2.3, M.accent, { k: 0.5, g: 2, rot: [0, ty, sd * 40] });   // leque da cauda
    // sela logo atrás do pescoço
    const sp = pts[2];
    B.push([sp[0], sp[1], sp[2]], 0, 0, 0);
    saddle(B, sp[3] - 0.3, 0, 2.5, { girth: 2.6, len: 3.0 });
    B.pop();
    // ---------- pescoço erguido de naja (balança de leve andando) ----------
    const b0 = pts[0], sway = moving ? Math.sin(ph * TAU) * 0.7 : 0;
    const hb = moving ? Math.sin(ph * TAU * 2) * 0.4 : (pose.breath ? 0.3 : 0);
    const hx = b0[0] * 0.3 + sway * 0.4, hy = (swim ? 10.4 : 12.4) + hb, hz = 7.6;
    const neck = [[b0[0], b0[1], b0[2]], [b0[0] * 0.7 + sway, b0[1] + 2.6, 4.6], [b0[0] * 0.45 + sway, hy - 5.0, 6.2], [hx, hy - 1.6, hz - 1.0]];
    B.limb(neck, 2.6, 2.0, M.body, { k: 1.2, g: 3 });
    for (let i = 1; i < neck.length - 1; i++) {
      const p = neck[i], q = neck[i + 1];
      B.C(p[0], p[1], p[2] + 1.6, q[0], q[1], q[2] + 1.4, 1.15, 0.95, M.belly, { k: 0.8, g: 3 });
    }
    const mid = neck[2];
    for (const sd of [1, -1]) B.E(mid[0] + sd * 2.6, mid[1] + 0.4, mid[2] - 0.6, 0.4, 2.8, 2.4, M.accent, { k: 0.8, g: sd > 0 ? 20 : 21, rot: [sd * -14, 8, sd * 40] });   // capelo
    for (let i = 2; i < neck.length; i++) {
      const p = neck[i];
      B.E(p[0], p[1] + 0.8, p[2] - 2.0, 0.4, 1.9, 1.4, M.accent, { k: 0.8, g: 4, rot: [18, 0, 0] });
      B.C(p[0], p[1] + 0.2, p[2] - 1.6, p[0], p[1] + 2.2, p[2] - 3.6, 0.3, 0.12, M.mane, { k: 0, g: 4 });
    }
    // ---------- cabeça de dragão marinho ----------
    B.E(hx, hy, hz, 2.7, 2.4, 3.1, M.body, { k: 1.2, g: 5, rot: [0, 14, 0] });
    B.E(hx, hy - 1.0, hz + 3.0, 1.9, 1.3, 2.8, M.body, { k: 1.0, g: 5, rot: [0, 18, 0] });     // focinho
    B.E(hx, hy - 2.2, hz + 2.4, 1.6, 0.55, 2.4, M.belly, { k: 0.6, g: 5, rot: [0, 18, 0] });   // queixo
    for (const sd of [1, -1]) {
      B.E(hx + sd * 3.0, hy + 0.6, hz - 1.0, 0.42, 2.6, 2.2, M.accent, { k: 0.6, g: 6, rot: [0, sd * 30, sd * -44] });   // barbatana-orelha
      for (let i = 0; i < 3; i++) B.C(hx + sd * (0.9 + i * 0.6), hy + 1.9, hz - 1.2 - i * 0.6, hx + sd * (2.1 + i * 1.7), hy + 3.2 - i * 2.1, hz - 5.8 - i * 1.1, 0.7, 0.2, M.mane, { k: 0.4, g: 6 });   // véus
      B.C(hx + sd * 1.3, hy - 1.6, hz + 4.9, hx + sd * 2.8, hy - 4.6, hz + 5.6, 0.26, 0.1, M.mane, { k: 0, g: 5 });   // bigodes
    }
    B.E(hx, hy + 2.2, hz + 1.2, 1.7, 0.95, 0.75, M.shell, { k: 0.3, g: 7, rot: [20, 0, 0] });   // concha
    B.E(hx, hy + 2.5, hz + 1.8, 1.1, 1.1, 1.1, M.white, { k: 0, g: 7 });                     // pérola
    const ep = eyePat('#8ffcff', pose.blink, 'glow');
    for (const sd of [1, -1]) B.eye(hx + sd * 2.2, hy + 0.4, hz + 1.6, sd * 0.8, 0.25, 0.55, ep, 0.15);
    B.E(hx, hy - 1.0, hz + 3.4, 2.0, 0.35, 0.4, M.strap, { k: 0, g: 5 });                     // cabresto
    reins(B, [sp[0], sp[1] + sp[3] + 2.0, sp[2] + 2.4], [hx, hy - 1.0, hz + 2.6], 1.6);
    if (swim) B.clipY = 0;
    return B;
  }

  // ---------------- registro ----------------
  // def: { name, build(pose) -> B, colors, gait: { stride (células por ciclo de corrida), kind }, swim, fly,
  //        boat (só aparece na água: o barco), water (fração da altura que afunda nadando), shadow (meia-largura da sombra) }
  const DEFS = {};
  function register(id, def) { DEFS[id] = Object.assign({ mats: palette(def.colors) }, def); }
  register('lobo', { name: 'Lobo Cinzento', build: wolf, colors: {}, gait: { stride: 1.6, kind: 'galope' }, shadow: 9 });
  register('lagarto', { name: 'Lagarto Corredor', build: lizard, gait: { stride: 1.5, kind: 'corrida' }, shadow: 8,
    colors: { body: '#5f9c3c', body2: '#3c6a28', belly: '#e9d47a', accent: '#f07a2a', nose: '#1e2a16', horn: '#f2ead0', blanket: '#e0b03a', trim: '#7a3a1a' } });
  register('ave', { name: 'Ave Corredora', build: runnerBird, gait: { stride: 1.5, kind: 'corrida' }, shadow: 8,
    colors: { body: '#c9984f', feather: '#9a6a34', feather2: '#f3e4c4', beak: '#f0a43a', accent: '#d4402a', blanket: '#3a7ac8', trim: '#f2e6c0' } });
  register('tartaruga', { name: 'Tartaruga do Rio', build: turtle, gait: { stride: 1.3, kind: 'passo' }, swim: true, shadow: 10,
    colors: { body: '#7ea35a', body2: '#4e7038', belly: '#e6d898', shell: '#4f7a3c', shell2: '#d8b65a', beak: '#c8a050', horn: '#ece2c8', blanket: '#3a6ac8', trim: '#f2e2b0' } });
  register('loboAlfa', { name: 'Lobo Alfa', build: alphaWolf, gait: { stride: 1.7, kind: 'galope' }, shadow: 10,
    colors: { body: '#2f3a58', body2: '#1e2538', belly: '#5a6c9c', mane: '#3c4a74', accent: '#ffd84a', dark: '#141826', nose: '#0e1018', horn: '#f2ead0',
      spark: { c: '#fff27a', emissive: true }, plate: { c: '#c8d0dc', shiny: true }, blanket: '#2a2a3a', trim: '#ffd84a', leather: '#3a3a4a', seat: '#2a2a36' } });
  register('tigre', { name: 'Tigre de Guerra', build: tiger, gait: { stride: 1.8, kind: 'galope' }, shadow: 10,
    colors: { body: '#e8862e', body2: '#c8661e', belly: '#f6f0e4', dark: '#2a1a14', nose: '#c86a5a', accent: '#d4302a', plate: { c: '#c0c8d2', shiny: true },
      metal: { c: '#e8c060', shiny: true }, blanket: '#a8261e', trim: '#f0c040' } });
  // v0.49: o Peixe-Voador e o Dragão Celeste, que sempre apareceram no ar, voam de verdade (por cima dos obstáculos) e
  // continuam nadando na água funda
  register('peixeVoador', { name: 'Peixe-Voador', build: flyingFish, gait: { stride: 2.0, kind: 'voo' }, swim: true, fly: true, hover: true, shadow: 8,
    colors: { body: '#3f8fd8', body2: '#25578f', belly: '#eef6ff', fin: '#7fd4ff', water: { list: ['#123a5c', '#2a6aa0', '#4a9ad0', '#7ac4f0', '#b6e4ff', '#eaf8ff'] },
      dark: '#123050', blanket: '#f0c03a', trim: '#2a4a7a' } });
  register('grifo', { name: 'Grifo', build: griffin, gait: { stride: 2.2, kind: 'voo' }, fly: true, shadow: 10,
    colors: { body: '#c99a58', feather: '#7c4c2c', feather2: '#f4efe4', beak: '#f0b030', dark: '#4a2e1a', blanket: '#7a2a8a', trim: '#f0d060' } });
  register('dragao', { name: 'Dragão Celeste', build: celestialDragon, gait: { stride: 2.0, kind: 'ondulação' }, swim: true, fly: true, hover: true, shadow: 10,
    colors: { body: '#3f86d8', belly: '#e8f2ff', mane: '#f4fbff', horn: { c: '#ffd86a', shiny: true }, accent: '#7fe0ff', blanket: '#d03a3a', trim: '#ffd86a' } });
  register('unicornio', { name: 'Unicórnio', build: unicorn, gait: { stride: 2.1, kind: 'galope' }, shadow: 10,
    colors: { body: '#f7f5fc', body2: '#d8d2ea', mane: '#ffb0d8', mane2: '#a8d8ff', accent: '#cdb0ff', hoof: { c: '#e8c060', shiny: true },
      horn: { c: '#ffe08a', shiny: true }, metal: { c: '#ffd86a', shiny: true }, nose: '#b8a8c8', blanket: '#5a7ad8', trim: '#ffd86a', strap: '#c8a040' } });
  register('fenix', { name: 'Fênix', build: phoenix, gait: { stride: 2.2, kind: 'voo' }, fly: true, shadow: 10,
    colors: { body: '#d8321e', belly: '#ffc23a', accent: '#ff7a1a', beak: '#ffd04a', blanket: '#3a1a12', trim: '#ffd04a', leather: '#5a2a14', seat: '#3a1a0e' } });
  register('lince', { name: 'Lince', build: lynx, gait: { stride: 1.6, kind: 'salto' }, shadow: 9,
    colors: { body: '#cba26c', body2: '#7c5636', belly: '#f2e8d6', dark: '#2a1e18', nose: '#c8706a', blanket: '#2e8a5a', trim: '#f0d890' } });
  // v0.31: a Grande Fênix (Passe de Temporada premium) e a Dama das Águas (receita do Festival da Pesca)
  register('grandeFenix', { name: 'Grande Fênix', build: greatPhoenix, gait: { stride: 2.4, kind: 'voo' }, fly: true, shadow: 12,
    colors: { body: '#ffb02e', accent: '#d62a1a', belly: '#fff2c2', beak: { c: '#ffd04a', shiny: true }, horn: '#fff6dc', blanket: '#4a1670', trim: '#ffd84a',
      leather: '#5a2a14', seat: '#3a1a0e', metal: { c: '#ffe08a', shiny: true }, glow: { c: '#fff2a8', emissive: true },
      flameCore: { list: ['#0a1e5a', '#1a4ab8', '#2a86ff', '#5ab8ff', '#a8e4ff', '#f0fbff'], emissive: true } } });
  register('dama', { name: 'Dama das Águas', build: waterLady, gait: { stride: 1.9, kind: 'rastejo' }, swim: true, shadow: 11,
    colors: { body: '#1f5d8c', belly: '#dcebf0', accent: { c: '#43d6d0', shiny: true }, mane: '#7ff0e8', shell: '#e6b8c8', white: { c: '#f6f1ff', shiny: true },
      blanket: '#e6b8c8', trim: '#7ff0e8', leather: '#2a4a6a', seat: '#1a3048', strap: '#123048', metal: { c: '#cfe8ff', shiny: true } } });
  // o barco (v0.29): só na água funda (boat: em terra o treinador anda a pé, a tela não desenha o barco)
  register('barco', { name: 'Barco de Madeira', build: woodenBoat, gait: { stride: 1.6, kind: 'remo' }, swim: true, boat: true, shadow: 10,
    colors: { body: '#b07a48', body2: '#7a5030', dark: '#4e3220', trim: '#e2bb84', accent: '#3d7fb8', seat: '#8a5630', leather: '#6a4426', metal: { c: '#c8ccd2', shiny: true },
      glow: { c: '#ffd77a', emissive: true } } });

  // ---------------- modelo e quadros ----------------
  function build(id, poseName) {
    const d = DEFS[id] || DEFS.lobo;
    const B = d.build(poseOf(poseName || 'idle'));
    return { prims: B.prims, decals: B.decals, mats: d.mats, lineDepth: 2.2, seat: B.seat || [0, 14, 0], clipY: B.clipY != null ? B.clipY : null };
  }
  const cache = new Map();
  const keyOf = (id, dir, pose) => id + '|' + dir + '|' + pose;
  function render(id, dir, pose) {
    const m = build(id, pose);
    const yaw = YAW[dir] != null ? YAW[dir] : 0;
    let r;
    try { r = Forge.render(m, yaw, { pitch: PITCH, depth: true }); }
    catch (e) { console.error('Falha ao desenhar montaria', id, e); r = { buf: new Uint32Array(1), dep: new Float32Array(1).fill(Infinity), w: 1, h: 1, ax: 0, ay: 0, top: 0, bottom: 0, left: 0, right: 0 }; }
    const s = Forge.depthOf(m.seat[0], m.seat[1], m.seat[2], yaw, PITCH);
    r.seat = [Math.round(s.sx), Math.round(s.sy), s.t];
    return r;
  }
  function frame(id, dir = 's', pose = 'idle') {
    const k = keyOf(id, dir, pose);
    let f = cache.get(k);
    if (f) return f;
    f = render(id, dir, pose);
    f.key = k;
    cache.set(k, f);
    if (cache.size > 900) cache.delete(cache.keys().next().value);
    return f;
  }
  // as aladas que voam (Grifo, Fênix e Grande Fênix) não pousam (v0.49, pedido do dono do jogo: "montarias que voam
  // não devem andar no chão"): paradas, batem as asas no lugar com os quadros do voo, num ritmo calmo (HOVER_HZ batidas
  // por segundo; ph desencontra uma da outra); as que flutuam (hover) já pairam no quadro parado
  const HOVER_HZ = 1.4;
  const flaps = (id) => { const d = DEFS[id]; return !!(d && d.fly && !d.hover); };
  const hoverPose = (t, ph) => 'run' + ((Math.floor((t / 1000 + (ph || 0)) * HOVER_HZ * RUN) % RUN) + RUN) % RUN;
  const queue = [];
  // quadro pronto ou, enquanto ele não sai da fila, o mais parecido (quem voa: o primeiro do voo, nunca de pé no chão)
  function get(id, dir, pose) {
    const f = cache.get(keyOf(id, dir, pose));
    if (f) return f;
    if (!queue.some((q) => q.id === id && q.dir === dir && q.pose === pose)) queue.unshift({ id, dir, pose });
    return frame(id, dir, pose.startsWith('swim') ? 'swimI' : pose.startsWith('run') && flaps(id) ? 'run0' : 'idle');
  }
  function pump(ms) {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < ms) {
      const q = queue.shift();
      if (!cache.has(keyOf(q.id, q.dir, q.pose))) frame(q.id, q.dir, q.pose);
    }
    return queue.length;
  }
  const canvasOf = (f) => f.canvas || (f.canvas = Forge.toCanvas(f));

  // ---------------- treinador montado ----------------
  // junta o quadro da montaria (mf) e o do treinador (rf: quadro cru com profundidade, js/avatar.js raw) pelo
  // assento: a origem do treinador fica RIDER_SEAT abaixo do assento; em cada pixel fica o que está mais perto
  // da câmera (o pescoço na frente das pernas do treinador, o treinador na frente da garupa)
  function compose(mf, rf, dir) {
    const yaw = YAW[dir] != null ? YAW[dir] : 0;
    const off = Forge.depthOf(0, -RIDER_SEAT, 0, yaw, PITCH);
    const ox = mf.ax + mf.seat[0] + Math.round(off.sx), oy = mf.ay + mf.seat[1] + Math.round(off.sy);   // origem do treinador no quadro da montaria
    const dShift = (mf.seat[2] - Forge.FAR) + (off.t - Forge.FAR);
    const rx0 = ox - rf.ax, ry0 = oy - rf.ay;
    const x0 = Math.min(0, rx0), y0 = Math.min(0, ry0), x1 = Math.max(mf.w, rx0 + rf.w), y1 = Math.max(mf.h, ry0 + rf.h);
    const W = x1 - x0, H = y1 - y0;
    const buf = new Uint32Array(W * H), dep = new Float32Array(W * H).fill(Infinity);
    for (let j = 0; j < mf.h; j++) for (let i = 0; i < mf.w; i++) {
      const c = mf.buf[j * mf.w + i];
      if (!(c >>> 24)) continue;
      const k = (j - y0) * W + (i - x0);
      buf[k] = c; dep[k] = mf.dep[j * mf.w + i];
    }
    for (let j = 0; j < rf.h; j++) for (let i = 0; i < rf.w; i++) {
      const c = rf.buf[j * rf.w + i];
      if (!(c >>> 24)) continue;
      const k = (ry0 + j - y0) * W + (rx0 + i - x0);
      const t = rf.dep[j * rf.w + i] + dShift;
      if (buf[k] >>> 24 && dep[k] < t - 0.6) continue;    // a montaria está na frente
      buf[k] = c; dep[k] = t;
    }
    let top = H, bottom = 0, left = W, right = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (buf[j * W + i] >>> 24) { if (j < top) top = j; if (j > bottom) bottom = j; if (i < left) left = i; if (i > right) right = i; }
    return { buf, w: W, h: H, ax: mf.ax - x0, ay: mf.ay - y0, top, bottom, left, right, tipAt: [ox - x0, oy - y0] };
  }
  const rideCache = new Map();
  // quadro do treinador montado (montaria id na pose mpose, treinador na pose rpose: 'ride', 'ride.breath', 'ride.work...')
  function ride(look, id, dir, mpose, rpose) {
    const mf = get(id, dir, mpose);
    const rf = Avatar.getRaw(look, dir, rpose);
    const k = mf.key + '#' + rf.key;
    let f = rideCache.get(k);
    if (f) return f;
    f = compose(mf, rf, dir);
    rideCache.set(k, f);
    if (rideCache.size > 400) rideCache.delete(rideCache.keys().next().value);
    return f;
  }

  // ---------------- interface ----------------
  // retrato (bolsa, equipamento): a montaria parada de três quartos, recortada. Quadro que ainda não existe é
  // feito um por vez depois que a lista aparece (a tela abre na hora; cada um custa algumas dezenas de ms)
  const later = [];
  function drainLater() {
    const job = later.shift();
    if (job) job();
    if (later.length) setTimeout(drainLater, 0);
  }
  function portrait(id, scale = 1, dir = 'se', pose) {
    const c = document.createElement('canvas');
    c.className = 'mount-portrait';
    c.width = 1; c.height = 1;
    if (!DEFS[id]) return c;
    if (!pose) pose = flaps(id) ? 'run2' : 'idle';   // quem voa aparece voando (v0.49)
    const paint = () => {
      const f = frame(id, dir, pose);
      const w = f.right - f.left + 1, h = f.bottom - f.top + 1;
      c.width = w * scale; c.height = h * scale;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(canvasOf(f), f.left, f.top, w, h, 0, 0, w * scale, h * scale);
    };
    if (cache.has(keyOf(id, dir, pose))) paint();
    else { later.push(paint); if (later.length === 1) setTimeout(drainLater, 0); }
    return c;
  }
  // o jeito de andar de cada uma, para a ficha da sela
  function blurb(id) {
    const d = DEFS[id];
    if (!d) return '';
    // só o jeito de andar: o que a sela faz na água já está na ficha dela (fxText)
    const how = { galope: 'galopa', corrida: 'corre', passo: 'anda devagar e firme', voo: 'voa baixo', 'ondulação': 'serpenteia no ar', salto: 'corre aos saltos', remo: 'vai a remo', rastejo: 'rasteja serpenteando' }[d.gait.kind] || 'corre';
    return d.name + ': ' + how + (d.hover ? ' e flutua parada' : d.fly ? ' e fica no ar parada' : '') + '.';
  }
  return { DEFS, DIRS, YAW, RUN, SWIM, PITCH, RIDER_SEAT, HOVER_HZ, ids: () => Object.keys(DEFS), def: (id) => DEFS[id] || null, flaps, hoverPose, build, frame, get, pump, canvasOf, poseOf, ik, compose, ride, portrait, blurb, M };
})();
