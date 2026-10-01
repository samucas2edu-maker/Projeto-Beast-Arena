'use strict';
// =============================================================
// Modelos 3D dos monstros — núcleo.
// O CORPO é a base do monstro: cada um dos 5 corpos de uma família
// é um esqueleto/silhueta próprio (ex.: peixe, enguia, polvo,
// tubarão, baleia). A base desenha o tronco e devolve "encaixes"
// (cabeça, braços, pernas/cauda, parte especial) onde as outras
// partes são montadas — por isso qualquer combinação funciona.
// Cada família fica em js/models/<família>.js e se registra aqui.
// Unidades = pixels no tamanho 1.0 (multiplicadas pelo tamanho).
// O monstro olha para +z; chão em y = 0.
// =============================================================

const Models = (() => {
  const { ell, cone, box, torus, ramp, rampHex, rotMat } = Forge;

  // índices de material
  const M = { body: 0, belly: 1, dark: 2, claw: 3, acc: 4, core: 5, pink: 6, white: 7, body2: 8, horn: 9, metal: 10, stone: 11, cloth: 12, glow: 13, skin: 14, beak: 15, cloth2: 16, flame: 17, flameCore: 18, shell: 19, shellLine: 20, bone: 21, wood: 22, leaf: 23, steel: 24, mark: 25,
    // materiais fixos das partes de elemento (não dependem do elemento do monstro)
    water: 26, foam: 27, volt: 28, spark: 29, rock: 30, moss: 31, crystal: 32, pearl: 33, magma: 34 };
  // grupos (linhas internas aparecem entre grupos diferentes)
  const G = { body: 0, head: 1, fl: 2, fr: 3, hl: 4, hr: 5, tail: 6, ear: 7, wingL: 8, wingR: 9, deco: 10, armL: 11, armR: 12, neck2: 13, neck3: 14, seg: 20 };

  // ---------------- pelagens naturais por família ----------------
  const COATS = {
    fish: [[205, 0.68, 0.52], [186, 0.6, 0.47], [18, 0.76, 0.55], [46, 0.78, 0.54], [345, 0.6, 0.55], [268, 0.42, 0.52], [150, 0.48, 0.44], [222, 0.34, 0.36]],
    bird: [[2, 0.66, 0.5], [26, 0.74, 0.52], [48, 0.76, 0.55], [205, 0.58, 0.55], [118, 0.42, 0.45], [282, 0.42, 0.5], [26, 0.42, 0.4], [210, 0.1, 0.56]],
    reptile: [[108, 0.48, 0.42], [84, 0.44, 0.42], [158, 0.42, 0.4], [30, 0.44, 0.42], [44, 0.42, 0.55], [200, 0.28, 0.45], [2, 0.5, 0.42]],
    canine: [[27, 0.5, 0.45], [34, 0.46, 0.62], [17, 0.6, 0.47], [214, 0.1, 0.54], [40, 0.58, 0.55], [228, 0.16, 0.3], [30, 0.24, 0.78]],
    feline: [[33, 0.62, 0.53], [23, 0.72, 0.5], [44, 0.48, 0.62], [262, 0.18, 0.25], [210, 0.07, 0.78], [14, 0.48, 0.4], [192, 0.2, 0.5]],
    ghost: [[258, 0.42, 0.78], [200, 0.46, 0.8], [168, 0.38, 0.78], [294, 0.34, 0.77], [228, 0.3, 0.73]],
    god: [[45, 0.72, 0.66], [40, 0.3, 0.86], [200, 0.55, 0.7], [274, 0.44, 0.7], [0, 0, 0.9]],
    aberration: [[290, 0.44, 0.46], [322, 0.5, 0.5], [84, 0.44, 0.44], [160, 0.4, 0.42], [10, 0.45, 0.52], [250, 0.3, 0.4]],
    humanoid: [[28, 0.45, 0.64], [24, 0.42, 0.46], [98, 0.38, 0.46], [200, 0.2, 0.56], [6, 0.44, 0.5], [280, 0.24, 0.52]],
    mythic: [[2, 0.64, 0.48], [44, 0.7, 0.55], [212, 0.55, 0.48], [274, 0.44, 0.48], [136, 0.44, 0.42], [18, 0.72, 0.52], [210, 0.08, 0.86]],
  };
  const EL_ACC = { water: '#3d8fe0', electric: '#f5c518', fire: '#f2602a', earth: '#a8743f' };
  const EL_CORE = { water: '#a6e6ff', electric: '#fff27a', fire: '#ffd84a', earth: '#9fb07a' };
  const EL_BODY = { water: [205, 0.62, 0.52], electric: [48, 0.8, 0.55], fire: [16, 0.78, 0.52], earth: [32, 0.42, 0.44] };

  function pickCoat(mon) {
    const c = mon.colors || { h: 0, l: 0.5 };
    const list = COATS[mon.family];
    if (!list) return EL_BODY[mon.element];
    const idx = Math.abs(Math.floor(c.h * 7.31 + c.l * 97.3 + (c.s || 0) * 13.7)) % list.length;
    return list[idx];
  }

  // rampa com cores explícitas: [contorno, profundo, sombra, base, luz, brilho]
  function rampList(hexes, o = {}) {
    return { ramp: hexes.map((hx) => { const [r, g, b] = hexToRgb(hx); return packRgba(r, g, b, 255); }), shiny: !!o.shiny, emissive: !!o.emissive, flat: !!o.flat };
  }

  function tintRgb(h, s, l, towardHex, amt) {
    const a = hslToRgb(h, s, l), b = hexToRgb(towardHex);
    const m = mixRgb(a, b, amt);
    return rgbToHsl(m[0], m[1], m[2]);
  }

  // cor de marcação: 2ª cor forte do monstro (orelhas, pontas de cauda, nadadeiras, cristas...),
  // escolhida entre pares harmônicos conforme a faixa de matiz da pelagem
  function markColor(h, s, c) {
    const pick = Math.abs(Math.floor((c.h2 || 0) * 1.9 + (c.l2 || 0) * 13)) % 2;
    if (s < 0.22) return pick ? [22, 0.72, 0.56] : [185, 0.55, 0.5];
    const hh = ((h % 360) + 360) % 360;
    if (hh < 20 || hh >= 330) return pick ? [48, 0.85, 0.6] : [210, 0.55, 0.55];
    if (hh < 45) return pick ? [52, 0.85, 0.62] : [8, 0.6, 0.45];
    if (hh < 70) return pick ? [18, 0.75, 0.52] : [200, 0.6, 0.52];
    if (hh < 170) return pick ? [48, 0.85, 0.62] : [335, 0.6, 0.62];
    if (hh < 250) return pick ? [45, 0.9, 0.62] : [15, 0.75, 0.56];
    return pick ? [50, 0.85, 0.62] : [330, 0.6, 0.62];
  }

  function palette(mon) {
    const el = ELEMENTS[mon.element];
    const c = mon.colors || { h: 30, s: 0.5, l: 0.5, h2: 40, s2: 0.4, l2: 0.7, h3: 40 };
    let [h, s, l] = pickCoat(mon);
    const elemAmt = mon.family === 'elemental' ? 0.0 : 0.12;
    [h, s, l] = tintRgb(h, s, l, EL_ACC[mon.element], elemAmt);
    const mats = [];
    mats[M.body] = ramp(h, s, l);
    // barriga/focinho: creme claro puxado para a cor secundária
    const bh = mon.family === 'fish' || mon.family === 'reptile' ? mixHue(45, c.h2, 0.2) : mixHue(38, c.h2, 0.25);
    mats[M.belly] = ramp(bh, clamp(0.3 + (c.s2 || 0.4) * 0.3, 0.2, 0.55), clamp(0.8 + (c.l2 - 0.7) * 0.2, 0.72, 0.88));
    mats[M.dark] = ramp(mixHue(h, 240, 0.5), 0.25, 0.14);
    mats[M.claw] = rampHex('#efe8d6');
    mats[M.acc] = rampHex(EL_ACC[mon.element]);
    mats[M.core] = rampHex(EL_CORE[mon.element], { emissive: mon.element !== 'earth' });
    mats[M.pink] = rampHex('#e8849c');
    mats[M.white] = rampHex('#f2f4f6');
    mats[M.body2] = ramp(mixHue(h, 240, 0.08), clamp(s * 1.05, 0, 1), clamp(l - 0.16, 0.14, 0.7));
    mats[M.horn] = ramp(mixHue(40, c.h3 || 40, 0.3), 0.3, 0.76);
    mats[M.metal] = rampHex('#e8b94a', { shiny: true });
    mats[M.stone] = rampHex('#8f9489');
    mats[M.cloth] = ramp(c.h2 || 200, clamp((c.s2 || 0.4) + 0.25, 0.3, 0.8), clamp((c.l2 || 0.6) - 0.2, 0.34, 0.55));
    mats[M.glow] = rampHex(el.light, { emissive: true });
    mats[M.skin] = ramp(h, s, l);
    mats[M.beak] = rampHex('#f0a830');
    mats[M.cloth2] = ramp(mixHue(c.h2 || 200, 40, 0.5), 0.4, 0.3);
    // fogo saturado (o emissivo usa as faixas 3-5: vermelho-alaranjado -> laranja -> dourado)
    mats[M.flame] = rampList(['#4a0d05', '#9c1c0c', '#dc3a16', '#ff5a1a', '#ff8a22', '#ffbe3a'], { emissive: true });
    mats[M.flameCore] = rampList(['#5a2e05', '#b8620e', '#ffa62a', '#ffcc3a', '#ffe36e', '#fff1a8'], { emissive: true });
    mats[M.shell] = ramp(mixHue(38, c.h3 || 40, 0.2), 0.42, 0.42);
    mats[M.shellLine] = ramp(30, 0.35, 0.25);
    mats[M.bone] = rampHex('#e9e1c8');
    mats[M.wood] = rampHex('#7a5534');
    mats[M.leaf] = ramp(mixHue(110, h, 0.15), 0.5, 0.42);
    mats[M.steel] = rampHex('#a9b3bd', { shiny: true });
    mats[M.mark] = ramp(...markColor(h, s, c));
    mats[M.water] = rampList(['#0b2748', '#1b5596', '#2b7fcc', '#48a6ee', '#8fd0ff', '#e6f7ff'], { shiny: true });
    mats[M.foam] = rampList(['#274a66', '#7fa8c6', '#bcdcf0', '#e4f4ff', '#f6fcff', '#ffffff']);
    mats[M.volt] = rampList(['#3a2c05', '#8a6a0c', '#d4a514', '#f5cc1c', '#ffe45c', '#fff6b0']);
    mats[M.spark] = rampList(['#5a4a05', '#c7a212', '#ffdc2e', '#fff06a', '#fff9b8', '#ffffff'], { emissive: true });
    mats[M.rock] = rampList(['#2a1d12', '#4f3a26', '#735638', '#94724c', '#b8966a', '#d8bf94']);
    mats[M.moss] = rampList(['#152610', '#2f4f1c', '#46702a', '#5f8f36', '#86b450', '#b8d884']);
    mats[M.crystal] = rampList(['#2a1648', '#5a3a96', '#8a64c8', '#b08ee6', '#d8c2ff', '#f6efff'], { shiny: true });
    mats[M.pearl] = rampList(['#4a4038', '#a0948a', '#d2c8bc', '#f0e9e0', '#fffaf2', '#ffffff'], { shiny: true });
    mats[M.magma] = rampList(['#140806', '#2e1510', '#44221a', '#5a3024', '#7a4230', '#9a5a40']);
    return mats;
  }

  // ---------------- olhos e boca (padrões de pixels) ----------------
  const K = packRgba(22, 16, 30, 255), W = packRgba(252, 252, 248, 255), R = packRgba(206, 52, 62, 255);
  function pat(rows, map) {
    const h = rows.length, w = rows[0].length, px = new Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = map[rows[y][x]] || 0;
    return { w, h, px };
  }
  // íris colorida (uma por monstro) e piscar: definidos a cada montagem em build()
  const IRIS = ['#f0a82e', '#e0483c', '#3aae5a', '#3f8fe6', '#9a5ae0', '#e8c43a', '#2fb5a8', '#c0602a'].map((hx) => { const [r, g, b] = hexToRgb(hx); return packRgba(r, g, b, 255); });
  const CUR = { iris: IRIS[0], blink: false, root: null };
  function irisOf(mon) { const c = mon.colors || {}; return IRIS[Math.abs(Math.floor((c.h3 || 0) * 3.7 + (c.s2 || 0) * 11 + (c.l2 || 0) * 7)) % IRIS.length]; }
  const mirror = (rows) => rows.map((r) => r.split('').reverse().join(''));
  // olhos no estilo das criaturas de jogo: grandes, com contorno, brilho e íris colorida.
  // O padrão recebe (lado da vista, lado do olho): sobrancelhas "bravas" espelham em cada olho.
  function eyePattern(style, s, glow, iris) {
    const map = { K, W, G: glow, Y: iris || CUR.iris, I: iris || CUR.iris, R };
    const big = s >= 1.15;
    return (side, eye) => {
      let rows;
      switch (style) {
        case 'glow': rows = big ? ['GG', 'GG', 'GG'] : ['GG', 'GG']; break;
        case 'dot': rows = big ? ['KK', 'KK'] : ['K', 'K']; break;
        case 'closed': rows = big ? ['KKK'] : ['KK']; break;
        case 'slit':
          if (side) rows = side > 0 ? ['KKK', 'WKY', 'YKY', 'KKK'] : ['KKK', 'YKW', 'YKY', 'KKK'];
          else rows = big ? ['.KKK.', 'KWKYK', 'KYKYK', '.KKK.'] : ['KKK', 'WKY', 'KKK'];
          break;
        case 'hslit': rows = big ? ['.KKK.', 'KYYYK', 'KKKKK', 'KYYYK', '.KKK.'] : ['KKK', 'YYY', 'KKK']; break;
        case 'angry': {
          let r = side ? ['KK.', 'KKK', 'WKK', 'KIK', '.KK'] : big ? ['KK..', '.KKK', 'KWKK', 'KIIK', '.KK.'] : ['K..', 'KKK', 'WKI', 'KKK'];
          if (side < 0 || (!side && eye < 0)) r = mirror(r);
          rows = r;
          break;
        }
        case 'big': rows = side ? (side > 0 ? ['.W.', 'WWK', 'WKK'] : ['.W.', 'KWW', 'KKW']) : (big ? ['.WW.', 'WWKK', 'WKKK', '.KK.'] : ['WWK', 'WKK', '.K.']); break;
        case 'void': rows = big ? ['KKK', 'KGK', 'KKK'] : ['KK', 'GK']; break;
        case 'small': rows = ['K']; break;
        default: {   // 'normal' / 'cute'
          let r = side ? ['.KK', 'KWK', 'KII', '.KK'] : big ? ['.KK.', 'KWKK', 'KIIK', '.KK.'] : ['KKK', 'WKI', 'KII'];
          if (side < 0) r = mirror(r);
          rows = r;
        }
      }
      return pat(rows, map);
    };
  }
  const closedEye = (p) => { const w = Math.max(2, Math.min(4, p.w)); return pat(['K'.repeat(w)], { K }); };
  function mouthPattern(style, s) {
    const map = { K, W, R };
    return () => {
      switch (style) {
        case 'fangs': return pat(s >= 1.2 ? ['KKKK', 'W..W'] : ['KKK', 'W.W'], map);
        case 'open': return pat(s >= 1.2 ? ['KKKK', 'KRRK', '.KK.'] : ['KKK', 'KRK'], map);
        case 'teeth': return pat(['KKKK', 'WKWK'], map);
        case 'bigteeth': return pat(['KKKKK', 'WKWKW', 'KWKWK'], map);
        case 'smile': return pat(['K..K', '.KK.'], map);
        case 'cat': return pat(['K.K', '.K.'], map);
        case 'w': return pat(['K.K.K', '.K.K.'], map);
        case 'maw': return pat(['KKKKK', 'KWKWK', 'KRRRK', '.KKK.'], map);
        default: return pat(s >= 1.2 ? ['KKK'] : ['KK'], map);
      }
    };
  }

  // ---------------- matrizes 3x3 (linha-maior) ----------------
  function mul3(a, b) {
    return [
      a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
      a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
      a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
    ];
  }
  const tr3 = (a) => [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
  const mulv = (a, v) => [a[0] * v[0] + a[1] * v[1] + a[2] * v[2], a[3] * v[0] + a[4] * v[1] + a[5] * v[2], a[6] * v[0] + a[7] * v[1] + a[8] * v[2]];
  // rotação local -> modelo: Ry(yaw) * Rx(pitch) * Rz(roll) (graus). Forge.rotMat devolve a transposta.
  const rot3 = (yaw, pitch, roll) => tr3(rotMat(yaw, pitch, roll));

  // ---------------- construtor com escala e encaixes ----------------
  // B.push(origem, yaw, pitch, roll, escala) abre um encaixe: tudo desenhado até o B.pop()
  // fica relativo a ele (posição, rotação e tamanho). Os padrões (pat) usam coordenadas do modelo.
  function builder(s) {
    const prims = [], decals = [];
    // encaixe-raiz (desmaio: o modelo inteiro tomba e afunda; ver build)
    let F = CUR.root ? { o: CUR.root.o.slice(), R: CUR.root.R, k: 1 } : { o: [0, 0, 0], R: null, k: 1 };
    const stack = [];
    const P = (x, y, z) => {
      if (!F.R) return [(F.o[0] + x * F.k) * s, (F.o[1] + y * F.k) * s, (F.o[2] + z * F.k) * s];
      const v = mulv(F.R, [x * F.k, y * F.k, z * F.k]);
      return [(F.o[0] + v[0]) * s, (F.o[1] + v[1]) * s, (F.o[2] + v[2]) * s];
    };
    const opt = (o) => {
      const out = Object.assign({}, o || {});
      out.k = (o && o.k != null ? o.k : 1.2) * s * F.k;
      delete out.rot;
      return out;
    };
    const rotOf = (o) => {
      const Rl = o && o.rot ? rot3(o.rot[0], o.rot[1], o.rot[2]) : null;
      const Rm = F.R ? (Rl ? mul3(F.R, Rl) : F.R) : Rl;
      return Rm ? tr3(Rm) : null;
    };
    const B = {
      prims, decals, s,
      push(o, yaw = 0, pitch = 0, roll = 0, k = 1) {
        stack.push(F);
        const Rn = yaw || pitch || roll ? rot3(yaw, pitch, roll) : null;
        let oo;
        if (F.R) { const v = mulv(F.R, [o[0] * F.k, o[1] * F.k, o[2] * F.k]); oo = [F.o[0] + v[0], F.o[1] + v[1], F.o[2] + v[2]]; }
        else oo = [F.o[0] + o[0] * F.k, F.o[1] + o[1] * F.k, F.o[2] + o[2] * F.k];
        F = { o: oo, R: F.R ? (Rn ? mul3(F.R, Rn) : F.R) : Rn, k: F.k * k };
      },
      pop() { F = stack.pop(); },
      at(o, yaw, pitch, roll, k, fn) { B.push(o, yaw, pitch, roll, k); fn(); B.pop(); },
      // ponto local do encaixe atual -> modelo (sem o tamanho s)
      world(x, y, z) { const p = P(x, y, z); return [p[0] / s, p[1] / s, p[2] / s]; },
      E(x, y, z, rx, ry, rz, mat, o) {
        const c = P(x, y, z), kk = s * F.k;
        prims.push(ell(c[0], c[1], c[2], rx * kk, ry * kk, rz * kk, mat, Object.assign(opt(o), { m: rotOf(o) })));
      },
      C(ax, ay, az, bx, by, bz, r1, r2, mat, o) {
        const a = P(ax, ay, az), b = P(bx, by, bz), kk = s * F.k;
        prims.push(cone(a[0], a[1], a[2], b[0], b[1], b[2], r1 * kk, r2 * kk, mat, opt(o)));
      },
      X(x, y, z, hx, hy, hz, r, mat, o) {
        const c = P(x, y, z), kk = s * F.k;
        prims.push(box(c[0], c[1], c[2], hx * kk, hy * kk, hz * kk, r * kk, mat, Object.assign(opt(o), { m: rotOf(o) })));
      },
      T(x, y, z, Rr, r, mat, o) {
        const c = P(x, y, z), kk = s * F.k;
        prims.push(torus(c[0], c[1], c[2], Rr * kk, r * kk, mat, Object.assign(opt(o), { m: rotOf(o) })));
      },
      limb(pts, r0, r1, mat, o) {
        for (let i = 0; i < pts.length - 1; i++) {
          const ra = lerp(r0, r1, i / (pts.length - 1)), rb = lerp(r0, r1, (i + 1) / (pts.length - 1));
          B.C(pts[i][0], pts[i][1], pts[i][2], pts[i + 1][0], pts[i + 1][1], pts[i + 1][2], ra, rb, mat, o);
        }
      },
      eye(x, y, z, nx, ny, nz, patFn, minFacing, isMouth, eyeSd) {
        const p = P(x, y, z);
        let n = [nx, ny, nz];
        if (F.R) n = mulv(F.R, n);
        const l = Math.hypot(n[0], n[1], n[2]) || 1;
        let pf = (side) => patFn(side, eyeSd || 0);
        if (CUR.blink && !isMouth) { const base = pf; pf = (side) => closedEye(base(side)); }
        decals.push({ x: p[0], y: p[1], z: p[2], nx: n[0] / l, ny: n[1] / l, nz: n[2] / l, pattern: pf, minFacing });
      },
      // olhos na superfície de uma cabeça elipsoide; ang = ângulo lateral (graus a partir da frente)
      headEyes(hx, hy, hz, rx, ry, rz, ang, dy, patFn, only) {
        const a = ang * Math.PI / 180;
        for (const sd of only ? [only] : [1, -1]) {
          const nx = Math.sin(a) * sd, nz = Math.cos(a);
          const yy = dy / ry;
          const f = Math.sqrt(Math.max(0.05, 1 - yy * yy));
          B.eye(hx + nx * rx * f * 0.98, hy + dy, hz + nz * rz * f * 0.98, nx, yy * 0.8 + 0.1, nz, patFn, undefined, false, sd);
        }
      },
      mouth(x, y, z, patFn, minFacing) { B.eye(x, y, z, 0, 0.1, 1, patFn, minFacing != null ? minFacing : 0.55, true); },
    };
    return B;
  }

  // ---------------- enfeites elementais ----------------
  // As partes especiais (que definem o elemento) usam estas peças grandes, com materiais fixos:
  // fogo = M.flame/M.flameCore, água = M.water/M.foam, eletricidade = M.volt/M.spark, terra = M.rock/M.stone/M.moss/M.crystal.
  function flame(B, x, y, z, h, w, o = {}) {
    const g = o.g != null ? o.g : G.deco;
    B.C(x, y, z, x + (o.lean || 0), y + h, z - (o.back || 0), w, 0.2, M.flame, { k: o.k != null ? o.k : 0.6, g });
    B.C(x, y + 0.2, z + w * 0.55, x + (o.lean || 0) * 0.5, y + h * 0.55, z - (o.back || 0) * 0.5 + w * 0.5, w * 0.58, 0.15, M.flameCore, { k: 0, g });
  }
  function drop(B, x, y, z, r, g) {
    const gg = g != null ? g : G.deco;
    B.E(x, y, z, r, r, r, M.water, { k: 0, g: gg });
    B.C(x, y + r * 0.5, z, x, y + r * 2.2, z, r * 0.7, 0.12, M.water, { k: 0.6, g: gg });
  }
  function spike(B, x, y, z, tx, ty, tz, r, mat, o = {}) {
    B.C(x, y, z, tx, ty, tz, r, 0.15, mat, Object.assign({ k: 0.6, g: G.deco }, o));
  }
  // raio em zigue-zague de altura h (dir = lado para onde abre)
  function bolt(B, x, y, z, h, dir = 1, g, width) {
    const q = h / 4.8, w = (width || 0.85) * Math.max(1, q * 0.9), gg = g != null ? g : G.deco;
    B.C(x, y, z, x + 1.9 * dir * q, y + h * 0.42, z, w, w * 0.9, M.volt, { k: 0.15, g: gg });
    B.C(x + 1.9 * dir * q, y + h * 0.42, z, x - 0.4 * dir * q, y + h * 0.6, z, w * 0.9, w * 0.8, M.volt, { k: 0.15, g: gg });
    B.C(x - 0.4 * dir * q, y + h * 0.6, z, x + 1.5 * dir * q, y + h, z, w * 0.8, 0.2, M.volt, { k: 0.15, g: gg });
  }
  function rockPlate(B, x, y, z, w, h, d, rot, mat) {
    B.X(x, y, z, w, h, d, Math.min(w, h, d) * 0.45, mat != null ? mat : M.stone, { k: 0.5, g: G.deco, rot: rot || [0, 0, 0] });
  }
  // --- fogo ---
  // leque de chamas: n línguas ao longo do eixo (ax, az), altura em "sino", pontas abrindo para fora
  function flameFan(B, x, y, z, size, n, o = {}) {
    const ax = o.ax != null ? o.ax : 1, az = o.az != null ? o.az : 0;
    const span = (o.span != null ? o.span : 2.6) * size;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      const h = size * (o.h != null ? o.h : 3.2) * (1 - Math.abs(t) * (o.taper != null ? o.taper : 0.75));
      const flare = t * size * (o.flare != null ? o.flare : 2.2);
      flame(B, x + ax * t * span, y - Math.abs(t) * 0.5 * size, z + az * t * span, h, size * (o.w != null ? o.w : 1.0),
        { lean: ax * flare, back: (o.back != null ? o.back : 0.6) * size - az * flare, g: o.g, k: 0.25 });
    }
  }
  // anel (juba/auréola) de chamas em volta de (cx, cy, cz), no plano de frente; ângulo 0 = para cima
  function flameRing(B, cx, cy, cz, R, n, size, o = {}) {
    const a0 = o.a0 != null ? o.a0 : -2.3, a1 = o.a1 != null ? o.a1 : 2.3, g = o.g != null ? o.g : G.deco;
    for (let i = 0; i < n; i++) {
      const a = n === 1 ? (a0 + a1) / 2 : lerp(a0, a1, i / (n - 1));
      const ux = Math.sin(a), uy = Math.cos(a);
      const len = size * (o.len != null ? o.len : 3) * (i % 2 ? 0.72 : 1);
      const bx = cx + ux * R, by = cy + uy * R;
      const tx = cx + ux * (R + len), ty = cy + uy * (R + len) + len * 0.35, tz = cz - len * (o.back != null ? o.back : 0.25);
      B.C(bx, by, cz, tx, ty, tz, size, 0.2, M.flame, { k: 0.6, g });
      B.C(bx, by, cz + size * 0.5, lerp(bx, tx, 0.55), lerp(by, ty, 0.55), lerp(cz, tz, 0.55) + size * 0.5, size * 0.55, 0.15, M.flameCore, { k: 0, g });
    }
  }
  // brasa: mancha luminosa
  function ember(B, x, y, z, r, g) {
    B.E(x, y, z, r, r, r, M.flame, { k: 0, g: g != null ? g : G.deco });
    B.E(x, y + r * 0.15, z + r * 0.35, r * 0.6, r * 0.6, r * 0.6, M.flameCore, { k: 0, g: g != null ? g : G.deco });
  }
  // --- água ---
  function bubble(B, x, y, z, r, g) { B.E(x, y, z, r, r, r, M.water, { k: 0, g: g != null ? g : G.deco }); }
  // fila de bolhas subindo (diminuem para cima)
  function bubbles(B, x, y, z, n, r, o = {}) {
    for (let i = 0; i < n; i++) bubble(B, x + Math.sin(i * 2.1) * r * 0.8 + (o.dx || 0) * i, y + i * r * 2.3, z + (o.dz || 0) * i, r * (1 - i * 0.17), o.g);
  }
  // vela/barbatana de água: membrana fina (x) de altura h e comprimento len (ao longo de z), com raios de espuma
  function waterSail(B, x, y, z, h, len, o = {}) {
    const g = o.g != null ? o.g : G.deco, n = o.ribs != null ? o.ribs : 4;
    B.E(x, y + h * 0.45, z, o.th || 0.55, h * 0.55, len * 0.5, M.water, { k: 0.8, g });
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      B.C(x, y, z + t * len * 0.75, x, y + h * (1.02 - Math.abs(t) * 0.85), z + t * len * 0.8 - h * 0.12, 0.5, 0.2, M.foam, { k: 0, g });
    }
  }
  // crista de onda: sobe e enrola para a frente (dir = +1) com espuma na ponta
  function waveCrest(B, x, y, z, size, o = {}) {
    const g = o.g != null ? o.g : G.deco, d = o.dir || 1;
    const pts = [[x, y, z - d * 1.2 * size], [x, y + 1.8 * size, z - d * 0.6 * size], [x, y + 3.0 * size, z + d * 0.6 * size], [x, y + 2.6 * size, z + d * 1.7 * size], [x, y + 1.5 * size, z + d * 1.9 * size]];
    B.limb(pts, 1.1 * size, 0.35 * size, M.water, { k: 0.6, g });
    B.E(pts[3][0], pts[3][1] + 0.35 * size, pts[3][2], 0.75 * size, 0.6 * size, 0.75 * size, M.foam, { k: 0, g });
  }
  // --- eletricidade ---
  // espeto em zigue-zague (pelo estático, juba elétrica)
  function zigSpike(B, x, y, z, tx, ty, tz, r, o = {}) {
    const g = o.g != null ? o.g : G.deco, mat = o.mat != null ? o.mat : M.volt;
    const dx = tx - x, dy = ty - y, dz = tz - z, l = Math.hypot(dx, dy, dz) || 1;
    let px = -dy / l, py = dx / l;
    const pl = Math.hypot(px, py);
    if (pl < 0.35) { px = 1; py = 0; } else { px /= pl; py /= pl; }
    const kk = 0.36 * l * (o.dir || 1);
    const a = [x + dx * 0.36 + px * kk, y + dy * 0.36 + py * kk, z + dz * 0.36];
    const b = [x + dx * 0.6 - px * kk, y + dy * 0.6 - py * kk, z + dz * 0.6];
    B.C(x, y, z, a[0], a[1], a[2], r, r * 0.85, mat, { k: 0.12, g });
    B.C(a[0], a[1], a[2], b[0], b[1], b[2], r * 0.85, r * 0.7, mat, { k: 0.12, g });
    B.C(b[0], b[1], b[2], tx, ty, tz, r * 0.7, 0.15, mat, { k: 0.12, g });
  }
  // antena com bulbo luminoso
  function antenna(B, x, y, z, pts, r, bulb, g) {
    const gg = g != null ? g : G.deco, all = [[x, y, z]].concat(pts), e = all[all.length - 1];
    B.limb(all, r, r * 0.7, M.dark, { k: 0.3, g: gg });
    B.E(e[0], e[1], e[2], bulb, bulb, bulb, M.spark, { k: 0, g: gg });
  }
  // faísca em cruz
  function spark(B, x, y, z, r, g) {
    const gg = g != null ? g : G.deco, w = Math.max(0.32, r * 0.3);
    B.C(x - r, y, z, x + r, y, z, w, w, M.spark, { k: 0, g: gg });
    B.C(x, y - r, z, x, y + r, z, w, w, M.spark, { k: 0, g: gg });
  }
  // --- terra ---
  // aglomerado de pedras (alterna terra e pedra) em volta de (x, y, z)
  function rockCluster(B, x, y, z, size, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (o.phase != null ? o.phase : 0.6);
      const rr = n === 1 ? 0 : size * (o.spread != null ? o.spread : 1.1);
      const s = size * (0.75 + 0.2 * ((i * 5) % 3));
      rockPlate(B, x + Math.cos(a) * rr * (o.sx != null ? o.sx : 1), y + s * 0.35, z + Math.sin(a) * rr * (o.sz != null ? o.sz : 1), s, s * 0.78, s * 0.92,
        [((i * 37) % 50) - 25, (i * 53) % 90, ((i * 29) % 40) - 20], o.mat != null ? o.mat : i % 2 ? M.stone : M.rock);
    }
  }
  function crystal(B, x, y, z, tx, ty, tz, r, mat, g) { B.C(x, y, z, tx, ty, tz, r, 0.12, mat != null ? mat : M.crystal, { k: 0.2, g: g != null ? g : G.deco }); }
  // leque de cristais pontudos ao longo de (ax, az)
  function crystalCluster(B, x, y, z, size, n, o = {}) {
    const ax = o.ax != null ? o.ax : 1, az = o.az != null ? o.az : 0;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      const h = size * (o.h != null ? o.h : 3) * (1 - Math.abs(t) * 0.55);
      crystal(B, x + ax * t * size * 1.4, y, z + az * t * size * 1.4, x + ax * t * size * 3.0, y + h, z + az * t * size * 3.0 - (o.back || 0) * size, size * 0.8, o.mat, o.g);
    }
  }
  function moss(B, x, y, z, r, g) { B.E(x, y, z, r * 1.2, r * 0.6, r, M.moss, { k: 0.4, g: g != null ? g : G.deco }); }
  // decoração elemental genérica num ponto (topo da cabeça, costas, ponta da cauda); size = escala
  function elementCrest(B, el, x, y, z, size, o = {}) {
    switch (el) {
      case 'fire': flameFan(B, x, y, z, size * 1.2, 3, { h: 3.4, back: 0.8 }); break;
      case 'electric': bolt(B, x + 1.1 * size, y, z, 5.4 * size, 1); bolt(B, x - 1.1 * size, y, z, 5.4 * size, -1); break;
      case 'water': waveCrest(B, x, y, z, size * 1.1); break;
      default: rockCluster(B, x, y, z, size * 1.2, 3, { sz: 0.7 }); break;
    }
  }
  // enfeites espalhados (brasas, gotas, raios, pedrinhas) — aura dos flutuantes
  function elementBits(B, el, pts, size = 1) {
    for (const [x, y, z] of pts) {
      if (el === 'fire') flame(B, x, y, z, 3.4 * size, 1.15 * size);
      else if (el === 'water') bubble(B, x, y, z, 1.1 * size);
      else if (el === 'electric') bolt(B, x - 0.6 * size, y - 1.6 * size, z, 3.8 * size, 1);
      else rockPlate(B, x, y, z, 1.2 * size, 0.95 * size, 1.1 * size, [30, 20, 10], M.rock);
    }
  }

  // ---------------- esqueletos compartilhados ----------------
  // pernas de quadrúpede com balanço de caminhada; cb(x, zQuadril, zPé, elevaçãoDoPé, grupo, lado, dianteira)
  function quadLegs(o, pose, cb) {
    const sw = pose.walk || 0;
    const L = [
      [o.fx, o.fz, G.fl, sw, 1, true], [-o.fx, o.fz, G.fr, -sw, -1, true],
      [o.hx, o.hz, G.hl, -sw, 1, false], [-o.hx, o.hz, G.hr, sw, -1, false],
    ];
    const st = o.stride != null ? o.stride : 2.0;
    // em voo (pose.fly): patas dobradas junto do corpo, as da frente para a frente e as de trás esticadas para trás
    const tuck = pose.fly ? (o.tuck != null ? o.tuck : 2.8) : 0;
    for (const [x, z, g, ph, side, front] of L) cb(x, z, z + ph * st + (tuck ? (front ? 1.0 : -2.0) : 0), Math.max(0, ph) * 1.0 + (front ? tuck : tuck * 0.7), g, side, front);
  }
  // cadeia serpenteante: pontos ao longo de z com onda lateral; devolve [{x,y,z,r}]
  function spine(n, o) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const amp = (o.amp0 != null ? o.amp0 : 0) + (o.amp || 2) * t;
      pts.push({
        x: Math.sin(t * (o.waves || 1.4) * Math.PI * 2 + (o.phase || 0)) * amp,
        y: lerp(o.y0, o.y1, t) + (o.lift ? Math.sin(t * Math.PI) * o.lift : 0) + (o.vamp ? Math.sin(t * (o.vwaves || 1) * Math.PI * 2 + (o.vphase || 0)) * o.vamp * t : 0),
        z: lerp(o.z0, o.z1, t),
        r: lerp(o.r0, o.r1, Math.pow(t, o.taper || 1)),
      });
    }
    return pts;
  }
  function drawSpine(B, pts, mat, o = {}) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      B.C(a.x, a.y, a.z, b.x, b.y, b.z, a.r, b.r, mat, { k: o.k != null ? o.k : 1.0, g: o.gi ? G.seg + (i % 6) : (o.g != null ? o.g : G.body), mat2: o.mat2, pat: o.pat });
    }
  }
  // direção (yaw em graus) de a -> b no plano xz, para orientar encaixes
  const yawOf = (a, b) => Math.atan2(b.x - a.x, b.z - a.z) * 180 / Math.PI;
  const pitchOf = (a, b) => -Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)) * 180 / Math.PI;

  // ---------------- registro das famílias ----------------
  // def: { build(mon, pose, pal) -> B (com B.hover), yaw(mon) -> {front, side, back}, scale(mon) -> nº, hovers(mon) -> bool,
  //        flies(mon) -> bool (voa com asas; opcional flyAlt(mon)), slithers(mon) -> bool (rasteja: 4 quadros de onda) }
  const DEFS = {};
  function register(id, def) { DEFS[id] = def; }

  const DEFAULT_YAW = { front: 32, side: 90, back: 148 };
  const SPRITE_SCALE = 1.18;

  // criatura única (chefe, mon.model): modelo inteiro próprio em vez da biologia de partes da família
  const defOf = (mon) => (mon.model && DEFS['boss:' + mon.model]) || DEFS[mon.family] || DEFS.canine;
  function famScale(mon) {
    const d = defOf(mon);
    return d && d.scale ? d.scale(mon) : 1;
  }
  // ponto mais baixo de cada peça (aproximado; unidades já com o tamanho)
  function primBottom(p) {
    switch (p.t) {
      case 0: return p.cy - p.ry;
      case 1: return Math.min(p.ay - p.r1, p.ay + p.bay - p.r2);
      case 2: return p.cy - p.hy - p.r;
      default: return p.cy - (p.m ? p.R + p.r : p.r);
    }
  }
  // voadores (asas de verdade: aves que voam, míticos alados, deuses com asas, chefes alados): ficam no ar,
  // com as pernas recolhidas e as asas batendo (pose.fly; pose.flap = -1..1 no lugar do passo). O modelo inteiro
  // sobe FLY_ALT; a âncora continua no chão, então a sombra fica embaixo (render.js). Quem já flutua não sobe mais.
  const FLY_ALT = 9;
  function flies(mon) {
    const d = defOf(mon);
    return !!(d && d.flies && d.flies(mon));
  }
  function build(mon, pose) {
    const d = defOf(mon);
    const pal = d.palette ? d.palette(mon, palette(mon)) : palette(mon);
    CUR.iris = irisOf(mon);
    CUR.blink = !!(pose && pose.blink);
    const m2 = Object.assign({}, mon, { size: mon.size * famScale(mon) * SPRITE_SCALE });
    const fly = flies(mon), down = !!(pose && pose.ko > 0);
    if (fly) pose = Object.assign({}, pose, { fly: 1, flap: (pose && pose.walk) || 0, walk: 0 });
    const lift = fly && !down && !(d.hovers && d.hovers(mon)) ? (d.flyAlt ? d.flyAlt(mon) : FLY_ALT) : 0;
    CUR.root = lift ? { o: [0, lift, 0], R: null } : null;
    let B = d.build(m2, pose || {}, pal);
    CUR.root = null;
    let clipY = null;
    if (down) {
      // desmaio (nocaute): as pernas cedem e o corpo desaba de barriga no chão, tombando para a frente (a cabeça
      // cai) e um pouco de lado. O modelo inteiro afunda até a barriga encostar no chão; o que passa do chão
      // não é desenhado (as pernas ficam como dobradas por baixo). Quem flutua cai no chão do mesmo jeito.
      let belly = Infinity, top = 0;
      for (const p of B.prims) {
        if (p.g === G.body) belly = Math.min(belly, primBottom(p));
        top = Math.max(top, p.bc[1] + p.br * 0.5);
      }
      if (belly === Infinity) belly = 0;
      const k = Math.min(1, pose.ko), drop = (Math.max(0, belly) + top * 0.12) / B.s * k;
      const R = rot3(0, 30 * k, 13 * k);
      CUR.root = { o: [0, -drop, 0], R };
      B = d.build(m2, pose, pal);
      CUR.root = null;
      clipY = 0;
    }
    return { prims: B.prims, decals: B.decals, mats: pal, hover: ((B.hover || 0) + lift) * m2.size, clipY };
  }
  function viewYaw(mon, view) {
    const d = defOf(mon);
    const v = (d && d.yaw && d.yaw(mon)) || DEFAULT_YAW;
    return v[view];
  }
  // rasteja (serpente inteira no chão): o passo é uma onda que corre pelo corpo, em 4 quadros (walk 0, 1, 2, -1)
  function slithers(mon) {
    const d = defOf(mon);
    return !!(d && d.slithers && d.slithers(mon));
  }
  // fora do chão (flutua ou voa): sombra menor, balanço no ar e sem passadas pesadas
  function hovers(mon) {
    const d = defOf(mon);
    return !!(d && ((d.hovers && d.hovers(mon)) || (d.flies && d.flies(mon))));
  }

  const kit = {
    M, G, K, W, R, pat, eyePattern, mouthPattern, builder, rampList, flame, drop, spike, bolt, rockPlate, elementCrest, elementBits,
    flameFan, flameRing, ember, bubble, bubbles, waterSail, waveCrest, zigSpike, antenna, spark, rockCluster, crystal, crystalCluster, moss,
    quadLegs, spine, drawSpine, yawOf, pitchOf, rot3, mulv,
  };
  return { build, viewYaw, hovers, flies, slithers, palette, register, kit, M, G, eyePattern, mouthPattern, DEFS };
})();
