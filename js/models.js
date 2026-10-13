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
    water: 26, foam: 27, volt: 28, spark: 29, rock: 30, moss: 31, crystal: 32, pearl: 33, magma: 34,
    // (v0.28) abóbora (lanterna dos fantasmas), carne, vidro, gosma, atadura e ferrugem (aberrações), luz divina (deuses),
    // nuvem de tempestade (elementais) e o roxo do vazio (anjos caídos, sombras)
    pumpkin: 35, pumpkinDk: 36, flesh: 37, glass: 38, goo: 39, bandage: 40, rust: 41, holy: 42, cloud: 43, void: 44 };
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
    mats[M.pumpkin] = rampHex('#e8862a');
    mats[M.pumpkinDk] = rampHex('#a8541a');
    mats[M.flesh] = rampHex('#d98a86');
    mats[M.glass] = rampList(['#123038', '#2f6f7c', '#5fa8b4', '#94d4dc', '#c8f0f4', '#ffffff'], { shiny: true });
    mats[M.goo] = rampList(['#0d2a05', '#2f6b0c', '#5fb81c', '#8ff03a', '#c2ff7a', '#eaffc0'], { emissive: true });
    mats[M.bandage] = rampHex('#e6dcc4');
    mats[M.rust] = rampHex('#9a5a32');
    mats[M.holy] = rampList(['#5a3c08', '#a8780e', '#e0a820', '#f6c840', '#ffe27a', '#fff4c4'], { emissive: true });
    mats[M.cloud] = rampList(['#161c28', '#323c50', '#566278', '#8692a8', '#b6c0d2', '#e6ecf4']);
    mats[M.void] = rampList(['#0a0612', '#1c1030', '#2e1a4a', '#442666', '#5e3a86', '#8a64b0']);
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
      // o.axes = [eixo x, eixo y, eixo z] do elipsoide no encaixe atual (vetores unitários; ex.: o plano de uma asa)
      E(x, y, z, rx, ry, rz, mat, o) {
        const c = P(x, y, z), kk = s * F.k;
        let m = rotOf(o);
        if (o && o.axes) {
          const A = o.axes.map((v) => (F.R ? mulv(F.R, v) : v));
          m = [A[0][0], A[0][1], A[0][2], A[1][0], A[1][1], A[1][2], A[2][0], A[2][1], A[2][2]];
        }
        prims.push(ell(c[0], c[1], c[2], rx * kk, ry * kk, rz * kk, mat, Object.assign(opt(o), { m })));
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

  // ---------------- esqueletos compartilhados: o passo dos quadrúpedes (v0.48) ----------------
  // Pedido do dono do jogo: "todos os monstros (principalmente bosses) e montarias que andam em quatro patas estão com a
  // movimentação amadora e a estética". O passo era duas poses (as pernas inteiras, retas, indo para a frente e para
  // trás). Agora é um ciclo de STEP_FRAMES quadros (step0..step7 em js/sprites.js, pose.walkPh = fase 0..1) com:
  //  - andadura (GAITS): o trote (as diagonais juntas) dos ágeis e o passo em quatro tempos (uma pata de cada vez, três
  //    no chão quase o tempo todo) dos pesados e dos chefes; cada pata na sua fase;
  //  - a pata parada no chão no apoio (o corpo passa por cima: ela vai para trás no ritmo da passada) e, no balanço,
  //    subindo num arco e voltando para a frente;
  //  - pernas de três ossos (legChain): a da frente com o cotovelo para trás e o punho que fecha no balanço (a pata
  //    vira para trás); a de trás com o joelho para a frente e o jarrete para trás (o "Z" dos quadrúpedes);
  //  - o corpo junto (bodyMotion): desce depois de cada apoio e sobe na passagem, inclina, balança o peso de um lado para
  //    o outro; a cabeça fica mais parada que o corpo e a cauda vem atrasada.
  // A passada (stride) é o quanto a pata anda para trás no apoio, em unidades do modelo: a tela avança a fase pela
  // distância andada (stepLength), então as patas não patinam.
  const STEP_FRAMES = 8;
  // offs: a fase de cada pata [fl, fr, hl, hr] (fl e hl do lado +x); a pata pousa quando a fase dela passa por 0, na fase
  // 1 - off do ciclo. duty: quanto do ciclo cada pata fica no chão. low: onde o corpo fica mais baixo (duas vezes por
  // ciclo); roll: quanto ele balança de lado; nod: quanto a cabeça acena
  const GAITS = {
    trot: { offs: [0, 0.5, 0.5, 0], duty: 0.58, low: 0.29, roll: 0.35, lift: 1, nod: 0.4 },          // fl+hr, depois fr+hl
    walk: { offs: [0.75, 0.25, 0, 0.5], duty: 0.74, low: 0.3, roll: 1, lift: 0.8, nod: 1 },           // hl, fl, hr, fr
  };
  const smooth01 = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
  // o estado do passo na fase pose.walkPh (sem ela, parado; as poses antigas walk ±1 viram uma fase do trote). Por pata:
  // dz (o pé à frente da posição de descanso), dy (altura), flex (0 no chão, 1 no meio do balanço), heel (o calcanhar
  // subindo no fim do apoio). O corpo: bob (sobe e desce), pitch (graus, + = a frente desce), roll, yaw (a coluna
  // virando de lado: répteis), head (a cabeça compensa o corpo) e tail (-1..1, a cauda atrasada).
  // o = { gait, stride, lift, bob, pitch, roll, yaw, duty }
  function gaitState(pose, o = {}) {
    const g = GAITS[o.gait] || GAITS.trot;
    const raw = pose && !(pose.ko > 0) ? (pose.walkPh != null ? pose.walkPh : pose.walk ? (pose.walk > 0 ? 0.12 : 0.62) : null) : null;
    const st = { on: raw != null, ph: 0, legs: [], bob: 0, pitch: 0, roll: 0, yaw: 0, head: 0, nod: 0, tail: 0, spec: o };
    if (raw == null) {
      for (let i = 0; i < 4; i++) st.legs.push({ dz: 0, dy: 0, flex: 0, heel: 0, stance: true });
      return st;
    }
    const S = o.stride != null ? o.stride : 3, H = (o.lift != null ? o.lift : 1.5) * g.lift, D = o.duty || g.duty;
    const ph = ((raw % 1) + 1) % 1, TAU = Math.PI * 2;
    st.ph = ph;
    for (let i = 0; i < 4; i++) {
      const p = (((ph + g.offs[i]) % 1) + 1) % 1;
      if (p < D) {
        const u = p / D;
        st.legs.push({ dz: S * (0.5 - u), dy: 0, flex: 0, heel: smooth01((u - 0.7) / 0.3), stance: true });
      } else {
        const u = (p - D) / (1 - D), e = smooth01(u);
        st.legs.push({ dz: S * (e - 0.5), dy: H * Math.sin(Math.PI * u) * (1 - 0.3 * u), flex: Math.sin(Math.PI * Math.min(1, u * 1.15)), heel: 0, stance: false });
      }
    }
    const w = Math.cos(2 * TAU * (ph - g.low));
    st.bob = -(o.bob != null ? o.bob : 0.35) * w;
    st.pitch = (o.pitch != null ? o.pitch : 1.2) * w;
    st.roll = (o.roll != null ? o.roll : 1.6) * g.roll * Math.sin(TAU * (ph - 0.2));
    st.yaw = (o.yaw || 0) * Math.sin(TAU * (ph - 0.25));
    st.head = -st.bob * 0.6;
    st.nod = (o.nod != null ? o.nod : 0.45) * g.nod * w;
    st.tail = Math.sin(TAU * (ph - 0.18));
    return st;
  }
  // o corpo andando: gira em volta do pivô (o meio do tronco) e sobe e desce. at(p) leva um ponto do corpo parado para o
  // corpo andando (os quadris, as âncoras da cabeça e da cauda); body(B, fn) desenha fn() com o corpo andando. O que
  // fica de fora (as patas no chão) continua parado.
  function bodyMotion(st, pivot) {
    const R = st.yaw || st.pitch || st.roll ? rot3(st.yaw, st.pitch, st.roll) : null;
    const at = (p) => {
      const d = [p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]], v = R ? mulv(R, d) : d;
      return [pivot[0] + v[0], pivot[1] + st.bob + v[1], pivot[2] + v[2]];
    };
    const body = (B, fn) => {
      B.push([pivot[0], pivot[1] + st.bob, pivot[2]], st.yaw, st.pitch, st.roll);
      B.push([-pivot[0], -pivot[1], -pivot[2]]);
      fn();
      B.pop(); B.pop();
    };
    return { at, body };
  }
  // perna de três ossos: do quadril ou ombro (hip, já com o corpo andando) até o centro da pata (foot, no chão ou no
  // balanço). L = [de cima, do meio, do pé]: na dianteira, braço, antebraço e metacarpo (o cotovelo dobra para trás; no
  // balanço o punho fecha e a pata vira para trás); na traseira, coxa, canela e metatarso (o joelho para a frente e o
  // jarrete para trás). leg = o estado da pata (gaitState). o.carpus/o.hock = o ângulo do osso do pé parado (graus a
  // partir da vertical), o.fold = quanto ele dobra no balanço, o.pole = para onde a junta do meio aponta (os répteis
  // de pernas abertas: para fora). Os dois ossos de cima nunca encolhem; se não alcançam,
  // esticam um pouco (a pata nunca sai do chão). Devolve as juntas e tilt (graus: + = os dedos para baixo).
  function legChain(hip, foot, L, front, leg, opt) {
    const o = opt || {}, flex = leg ? leg.flex : 0, heel = leg ? leg.heel : 0;
    const base = front ? (o.carpus != null ? o.carpus : 8) : -(o.hock != null ? o.hock : 26);
    const fold = o.fold != null ? o.fold : front ? 92 : 40;
    const ang = front ? base + fold * flex + 24 * heel : base - fold * flex - 16 * heel;
    const a = ang * DEG;
    const ank = [foot[0], foot[1] + Math.cos(a) * L[2], foot[2] + Math.sin(a) * L[2]];
    let l1 = L[0], l2 = L[1];
    const reach = v3.len(v3.sub(ank, hip)), max = (l1 + l2) * 0.985;
    if (reach > max) { const k = reach / max; l1 *= k; l2 *= k; }
    const j = ik2(hip, ank, l1, l2, o.pole || (front ? [0, -0.1, -1] : [0, -0.1, 1]));
    return { hip, knee: j.el, ank: j.hand, foot, tilt: front ? ang - base : base - ang };
  }
  // a perna inteira em três cones: r = [no quadril, no joelho/cotovelo, no jarrete/punho, na pata]; o.mat2/o.mat3 = o
  // material do meio e do pé (meias, luvas, escamas); o.skin = { mat2, pat } (listras, pintas) nos ossos da pelagem
  function drawLeg(B, c, r, mat, g, o = {}) {
    const sk = o.skin || null, m2 = o.mat2 != null ? o.mat2 : mat;
    B.C(c.hip[0], c.hip[1], c.hip[2], c.knee[0], c.knee[1], c.knee[2], r[0], r[1], mat, Object.assign({ k: o.k != null ? o.k : 0.9, g }, sk));
    B.C(c.knee[0], c.knee[1], c.knee[2], c.ank[0], c.ank[1], c.ank[2], r[1], r[2], m2, Object.assign({ k: 0.6, g }, m2 === mat ? sk : null));
    B.C(c.ank[0], c.ank[1], c.ank[2], c.foot[0], c.foot[1], c.foot[2], r[2], r[3], o.mat3 != null ? o.mat3 : m2, { k: 0.45, g });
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

  // ---------------- voo: a batida de asa ----------------
  // ph = fase (0..1) do ciclo, em FLY_FRAMES quadros (poses fly0..fly5 em js/sprites.js), tirada de FLY_KEYS (um
  // quadro-chave por quadro, interpolados em curva fechada). 0 = asas no alto (quase em pé, como as aves de verdade no
  // começo da batida), abertas: começa a DESCIDA (o golpe de força, até FLY_DOWN), com a asa esticada, pronada (o
  // bordo da frente mais baixo: aoa negativo) e varrendo para a frente, a ponta entortando para cima pela resistência
  // do ar (lag > 0). Na SUBIDA (recuperação) a asa dobra em Z (fold: o úmero vai para trás, o antebraço para a frente e
  // a mão para trás, ver wingArm), o punho sobe na frente e a mão vem arrastada para baixo e para trás (lag < 0),
  // supinada (aoa > 0); só abre de novo no alto. O corpo sobe com atraso na descida e afunda na subida (bob, -1..1),
  // empinando de leve (pitch, graus; negativo = focinho para cima); a cabeça compensa (headSteady).
  const DEG = Math.PI / 180;
  const FLY_FRAMES = 6, FLY_DOWN = 0.5, FLY_BOB = 1.1;
  //               fase    elevação dobra varrida atraso ataque
  const FLY_KEYS = [[0 / 6, 70, 0.06, -22, 8, -2],       // no alto: asas erguidas e inclinadas para trás, abertas
    [1 / 6, 36, 0, -8, 20, -10],                           // descendo: esticada, ponta entortada para cima
    [2 / 6, -4, 0, 8, 14, -12],                            // meio da descida: aberta na horizontal
    [3 / 6, -34, 0.18, 18, -6, -2],                        // embaixo e na frente
    [4 / 6, -6, 0.9, 0, -20, 22],                          // subindo: dobrada, o punho na frente, a mão arrastada
    [5 / 6, 46, 0.55, -16, -16, 14]];                      // quase no alto: o punho sobe, a mão ainda atrás
  const FLY_FIELDS = ['up', 'fold', 'sweep', 'lag', 'aoa'];
  function flightPose(ph) {
    ph = ((ph % 1) + 1) % 1;
    const n = FLY_KEYS.length, x = ph * n, i = Math.floor(x) % n, t = x - Math.floor(x);
    const K = (j) => FLY_KEYS[((j % n) + n) % n];
    // Catmull-Rom fechada: passa pelos quadros-chave e muda de velocidade sem tranco
    const cr = (f) => {
      const p0 = K(i - 1)[f], p1 = K(i)[f], p2 = K(i + 1)[f], p3 = K(i + 2)[f];
      return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 + p3 - 3 * p2) * t * t * t);
    };
    const o = { ph };
    FLY_FIELDS.forEach((f, j) => { o[f] = cr(j + 1); });
    o.fold = clamp(o.fold, 0, 1);
    o.bob = -Math.cos((ph - 0.06) * Math.PI * 2);
    o.pitch = -Math.sin(ph * Math.PI * 2) * 3;
    o.flap = clamp((o.up - 18) / 52, -1, 1);
    return o;
  }
  // sem bater (parado no ar, golpe, dano): planando de asas abertas; na preparação do golpe as asas sobem e no golpe
  // descem com força; no nocaute ficam dobradas junto do corpo
  const WING_GLIDE = { ph: -1, up: 14, fold: 0.1, sweep: 4, lag: 8, aoa: -4, bob: 0, pitch: 0, flap: -0.15 };
  const WING_RAISED = { ph: -1, up: 72, fold: 0.3, sweep: -10, lag: 6, aoa: 4, bob: -0.6, pitch: -4, flap: 0.86 };
  const WING_STRIKE = { ph: -1, up: -26, fold: 0, sweep: 16, lag: 14, aoa: -8, bob: 0.7, pitch: 3, flap: -0.86 };
  const WING_FOLDED = { ph: -1, up: -10, fold: 1, sweep: -8, lag: -6, aoa: 24, bob: 0, pitch: 0, flap: -0.58 };
  function mixWing(a, b, t) {
    const o = {};
    for (const k of Object.keys(a)) o[k] = lerp(a[k], b[k], t);
    o.ph = -1;
    return o;
  }
  function wingState(pose) {
    if (pose.ko > 0) return WING_FOLDED;
    if (pose.flyPh != null) return flightPose(pose.flyPh);
    if (pose.atk) return mixWing(WING_GLIDE, pose.atk < 0 ? WING_RAISED : WING_STRIKE, Math.min(1, Math.abs(pose.atk)));
    if (pose.walk) return flightPose(pose.walk > 0 ? 0 : FLY_DOWN);       // poses antigas de passo (walkA/walkB)
    return WING_GLIDE;
  }
  // quanto a cabeça desce para compensar o corpo que sobe (ela fica mais parada que o corpo)
  const headSteady = (pose) => -(pose && pose.wing ? pose.wing.bob : 0) * FLY_BOB * 0.6;
  // a cauda vem atrasada: desce enquanto o corpo sobe e sobe enquanto ele desce (graus de inclinação, até amp; no
  // encaixe da cauda, positivo levanta a ponta)
  const tailLag = (pose, amp) => (pose && pose.wing && pose.wing.ph >= 0 ? -Math.sin((pose.wing.ph - 0.06) * Math.PI * 2) * amp : 0);

  // vetores 3D
  const v3 = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    mix: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
  };
  // asa articulada: ossos de comprimento fixo L = [úmero, antebraço, mão] presos no ombro sh e girando nele. A base do
  // plano da asa sai da elevação (up, em volta do eixo do corpo) e do ângulo de ataque (aoa: o bordo de trás mais baixo
  // que o da frente; negativo = pronada, o bordo da frente mais baixo): S = envergadura (para fora), Cd = corda (para
  // trás) e N = normal (o lado de cima da asa). A varrida (sweep, positiva = para a frente) e a dobra (fold) giram os
  // ossos dentro do plano, entre S e Cd. A dobra é a das aves de verdade, em Z: o úmero vai para trás, o antebraço
  // volta para a frente (o punho é a ponta da frente da asa dobrada) e a mão vai para trás; o atraso (lag) entorta o
  // antebraço e a mão para fora do plano.
  // o.f = dobra máxima [úmero, antebraço, mão] em graus (positivo = para trás); o.base = [elevação, varrida] somadas
  // sempre (jeito da asa); o.amp = amplitude da batida (1 = a de sempre; os chefes enormes batem mais curto e pesado).
  const WING_MID = 18;
  function wingArm(sd, sh, L, a, o = {}) {
    const bs = o.base || [0, 0], amp = o.amp != null ? o.amp : 1;
    const up = (WING_MID + (a.up - WING_MID) * amp + bs[0]) * DEG, sw = a.sweep * amp + bs[1];
    const ce = Math.cos(up), se = Math.sin(up);
    const S = [sd * ce, se, 0], C0 = [0, 0, -1], N0 = [-sd * se, ce, 0];
    const at = ((a.aoa || 0) + (o.aoa || 0)) * DEG, ca = Math.cos(at), sa = Math.sin(at);
    const Cd = [C0[0] * ca - N0[0] * sa, C0[1] * ca - N0[1] * sa, C0[2] * ca - N0[2] * sa];
    const N = [N0[0] * ca + C0[0] * sa, N0[1] * ca + C0[1] * sa, N0[2] * ca + C0[2] * sa];
    const dir = (ang, lift) => {
      const r = ang * DEG, l = (lift || 0) * DEG, cr = Math.cos(r), sr = Math.sin(r), cl = Math.cos(l), sl = Math.sin(l);
      return [(S[0] * cr + Cd[0] * sr) * cl + N[0] * sl, (S[1] * cr + Cd[1] * sr) * cl + N[1] * sl, (S[2] * cr + Cd[2] * sr) * cl + N[2] * sl];
    };
    // a varrida gira a asa inteira dentro do plano dela (como o ombro de verdade): a asa erguida inclina para trás
    // (varrida negativa) e a abaixada vai para a frente (positiva), o caminho da ponta das aves em voo
    const f = clamp(a.fold, 0, 1), F = o.f || [34, -14, 112];
    const a1 = f * F[0] - sw, a2 = f * F[1] - sw, a3 = f * F[2] - sw;
    const d1 = dir(a1, 0), d2 = dir(a2, a.lag * 0.35), d3 = dir(a3, a.lag);
    const el = v3.add(sh, v3.mul(d1, L[0])), wr = v3.add(el, v3.mul(d2, L[1])), tip = v3.add(wr, v3.mul(d3, L[2] || 0));
    return { sh, el, wr, tip, S, Cd, N, d1, d2, d3, a1, a2, a3, sw, dir };
  }
  // asa de penas sobre a asa articulada: o braço coberto de penas, as secundárias saindo do braço e do antebraço para
  // trás (perpendiculares ao osso) e as primárias da mão em leque. Quando a asa dobra, o leque fecha e as penas
  // deitam para trás. o = { L, r (grossura do braço), mat (braço), feather (penas), feather2 (penas alternadas),
  // tipMat (pontas: as nTip primárias de fora), handMat (a mão inteira, outra cor), under (o lado de baixo), n1/p1
  // (primárias: quantas e comprimento), n2/p2 (secundárias: quantas e a corda da asa), w (largura das penas), fan
  // (abertura do leque, graus), th (espessura), g (grupo) }
  function featherWing(B, sd, sh, a, o) {
    const g = o.g, k = wingArm(sd, sh, o.L, a, o), r = o.r || 1.2;
    const fm = (i) => (o.feather2 != null && i % 2 ? o.feather2 : o.feather);
    B.limb([k.sh, k.el, k.wr], r, r * 0.75, o.mat, { k: 0.6, g });
    B.C(k.wr[0], k.wr[1], k.wr[2], k.tip[0], k.tip[1], k.tip[2], r * 0.72, r * 0.42, o.mat, { k: 0.5, g });
    const w = o.w || 1.1, n2 = o.n2 != null ? o.n2 : 4, n1 = o.n1 != null ? o.n1 : 5, th = o.th || 1.0;
    // a superfície da asa: placas achatadas no plano dela, uma do ombro ao punho (o bordo de trás é o das
    // secundárias) e outra na mão; as penas por cima fazem a borda recortada e o leque das primárias
    // (o.under: o lado de baixo com outra cor, mais clara, como as coberteiras de baixo das aves de verdade; é o lado que
    // aparece de lado com a asa no alto)
    const panel = (p0, p1, chord, mat) => {
      const u = v3.norm(v3.sub(p1, p0)), back = v3.norm(v3.sub(k.Cd, v3.mul(u, v3.dot(k.Cd, u))));
      let nn = v3.norm(v3.cross(u, back));
      if (v3.dot(nn, k.N) < 0) nn = v3.mul(nn, -1);
      const half = v3.len(v3.sub(p1, p0)) / 2;
      const c = v3.add(v3.mix(p0, p1, 0.5), v3.mul(back, chord * 0.42));
      const E = (cc, m, t) => B.E(cc[0], cc[1], cc[2], half + chord * 0.12, t, chord * 0.52, m, { k: 0.5, g, axes: [u, nn, back] });
      if (o.under == null) { E(c, mat, th); return; }
      E(v3.add(c, v3.mul(nn, th * 0.45)), mat, th * 0.7);
      E(v3.add(c, v3.mul(nn, -th * 0.45)), o.under, th * 0.7);
    };
    // dobrada, as penas se sobrepõem e deitam para trás (a mão vira um feixe de primárias)
    const fd = clamp(a.fold, 0, 1);
    panel(k.sh, k.wr, (o.p2 || 4.2) * 0.86 * (1 - fd * 0.45), o.feather);
    panel(k.wr, k.tip, (o.p2 || 4.2) * 0.6 * (1 - fd * 0.9), o.handMat != null ? o.handMat : o.feather);
    // pena = lâmina achatada no plano da asa (a ponta arredondada), um pouco para o lado de cima: de baixo aparece o
    // lado claro da placa (o.under)
    const vane = (base, d, len, wid, mat) => {
      const side = v3.norm(v3.cross(k.N, d)), nrm = v3.norm(v3.cross(d, side));
      const c = v3.add(v3.add(base, v3.mul(d, len * 0.5)), v3.mul(nrm, o.under != null ? th * 0.3 : 0));
      B.E(c[0], c[1], c[2], len * 0.5, th * 0.62, wid, mat, { k: 0.35, g, axes: [d, nrm, side] });
    };
    for (let i = 0; i < n2; i++) {
      const t = (i + 0.5) / n2, inner = t < 0.3;
      const base = inner ? v3.mix(k.sh, k.el, t / 0.3) : v3.mix(k.el, k.wr, (t - 0.3) / 0.7);
      // perpendiculares ao osso com a asa aberta; dobrada, deitam para trás ao longo do corpo
      const d = k.dir(lerp((inner ? k.a1 : k.a2) + 92 - 10 * t, 94 + 4 * t - k.sw, fd), a.lag * 0.25);
      vane(base, d, (o.p2 || 4.2) * (0.84 + 0.2 * t), w * 0.8, fm(i));
    }
    const fan = (o.fan != null ? o.fan : 72) * (1 - fd * 0.7);
    for (let i = 0; i < n1; i++) {
      const t = n1 === 1 ? 0 : i / (n1 - 1);
      const base = v3.mix(k.tip, k.wr, t * 0.85);
      const d = k.dir(k.a3 + 4 + t * fan, a.lag * (1.15 - t * 0.5));
      vane(base, d, (o.p1 || 5.6) * (1 - t * 0.3), w * 0.55, i < (o.nTip != null ? o.nTip : 2) && o.tipMat != null ? o.tipMat : fm(i));
    }
    return k;
  }
  // membrana: leque de cones finos de um ponto (punho) até a borda, em arcos entre as pontas (borda recortada; sg = quanto
  // a borda afunda entre duas pontas)
  function membraneFan(B, wrist, tips, mat, g, r, sg = 0.16) {
    for (let i = 0; i < tips.length - 1; i++) {
      const a = tips[i], b = tips[i + 1];
      for (let k = 1; k <= 4; k++) {
        const t = k / 5, sag = Math.sin(t * Math.PI) * sg;
        const p = v3.mix(v3.mix(a, b, t), wrist, sag);
        B.C(wrist[0], wrist[1], wrist[2], p[0], p[1], p[2], r * 0.5, r, mat, { k: 0.9, g });
      }
    }
  }
  // asa de membrana (morcego, dragão): úmero e antebraço, dedos longos saindo do punho em leque e a membrana esticada
  // entre eles e do último dedo até o flanco (o.flank, no corpo); na subida os dedos fecham e a membrana encolhe.
  // o = { L, r, mat (ossos), skin (membrana), fingers: [comprimentos, da frente para trás], spread (graus), flank,
  //       thumb (material da garra do polegar), mr (grossura da membrana), sag (fundo do recorte da borda), g }
  function membraneWing(B, sd, sh, a, o) {
    const g = o.g, k = wingArm(sd, sh, o.L, a, o), r = o.r || 1.4;
    B.limb([k.sh, k.el, k.wr], r, r * 0.66, o.mat, { k: 0.8, g });
    if (o.thumb != null) {
      const d = k.dir(k.a2 - 60, 25), e = v3.add(k.wr, v3.mul(d, r * 2.2));
      B.C(k.wr[0], k.wr[1], k.wr[2], e[0], e[1], e[2], r * 0.55, 0.15, o.thumb, { k: 0.2, g });
    }
    const nf = o.fingers.length, spread = (o.spread != null ? o.spread : 96) * (1 - clamp(a.fold, 0, 1) * 0.72), tips = [];
    const mr = o.mr || 1.2, up = v3.mul(k.N, mr * 0.55);                  // os dedos saltam do lado de cima da membrana
    for (let i = 0; i < nf; i++) {
      const t = nf === 1 ? 0 : i / (nf - 1);
      const d = k.dir(k.a3 - 6 + t * spread, a.lag * (1 - t * 0.6));
      const e = v3.add(k.wr, v3.mul(d, o.fingers[i]));
      tips.push(e);
      const b0 = v3.add(k.wr, up), b1 = v3.add(e, v3.mul(up, 0.4));
      B.C(b0[0], b0[1], b0[2], b1[0], b1[1], b1[2], r * 0.62, r * 0.26, o.mat, { k: 0.3, g });
    }
    membraneFan(B, k.wr, tips, o.skin, g, mr, o.sag != null ? o.sag : 0.32);
    if (o.flank) {
      membraneFan(B, k.wr, [tips[nf - 1], o.flank], o.skin, g, mr);
      membraneFan(B, k.sh, [k.wr, o.flank], o.skin, g, mr * 0.9, 0);            // a parte de dentro, presa no corpo
    }
    return Object.assign(k, { tips });
  }

  // ---------------- mãos: golpe e conjuração (v0.28) ----------------
  // braço de dois ossos (ombro -> cotovelo -> mão) que alcança o alvo; o cotovelo dobra para o lado de hint
  function ik2(sh, tgt, L1, L2, hint) {
    let d = v3.sub(tgt, sh), dl = v3.len(d) || 1e-6;
    const max = (L1 + L2) * 0.995, min = Math.abs(L1 - L2) + 0.05;
    if (dl > max) { d = v3.mul(d, max / dl); dl = max; }
    if (dl < min) { d = v3.mul(d, min / dl); dl = min; }
    const u = v3.mul(d, 1 / dl);
    const a = (L1 * L1 - L2 * L2 + dl * dl) / (2 * dl), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    let n = v3.sub(hint, v3.mul(u, v3.dot(hint, u)));
    const nl = v3.len(n);
    n = nl > 1e-6 ? v3.mul(n, 1 / nl) : [0, -1, 0];
    return { el: v3.add(sh, v3.add(v3.mul(u, a), v3.mul(n, h))), hand: v3.add(sh, d) };
  }
  // Quem tem mãos golpeia e conjura com elas: pose.atk > 0 é o golpe (a mão da frente, lead, vai até o alvo, esticada na
  // altura do peito, e a outra recua), pose.atk < 0 é a conjuração (as duas mãos juntas à frente do peito, abertas para o
  // alvo; no dano, atk -0,6, ficam a meio caminho, como quem se defende). Na altura do peito a mão passa por baixo da
  // cabeça grande e aparece de lado e de frente. No desmaio as mãos voltam ao lugar. rest = a mão parada, reach = o
  // alcance do braço; o.strikeY/o.castY = altura do golpe e da conjuração (em alcances, a partir do ombro). lead = -1: o
  // braço de -x, o que fica perto da câmera com o monstro virado para a direita.
  function handTarget(pose, sd, sh, rest, reach, o = {}) {
    const a = pose && !(pose.ko > 0) ? pose.atk || 0 : 0, lead = o.lead || -1;
    if (a > 0) {
      const t = Math.min(1, a);
      const tgt = sd === lead ? [sh[0] * 0.4, sh[1] + reach * (o.strikeY != null ? o.strikeY : -0.22), sh[2] + reach]
        : [sh[0] * 1.1, sh[1] - reach * 0.45, sh[2] - reach * 0.32];
      return v3.mix(rest, tgt, t);
    }
    if (a < 0) {
      const t = Math.min(1, -a);
      return v3.mix(rest, [sh[0] * 0.28, sh[1] + reach * (o.castY != null ? o.castY : -0.12), sh[2] + reach * 0.88], t);
    }
    return rest;
  }
  // o ombro acompanha: no golpe o da mão que bate vai à frente (o tronco gira) e o outro recua; na conjuração os dois
  // avançam um pouco. Devolve o ombro deslocado (amt = quanto o ombro anda no golpe, em unidades do modelo)
  function shoulderAt(pose, sd, sh, amt, o = {}) {
    const a = pose && !(pose.ko > 0) ? pose.atk || 0 : 0, lead = o.lead || -1;
    if (a > 0) return [sh[0], sh[1], sh[2] + (sd === lead ? amt : -amt * 0.5) * Math.min(1, a)];
    if (a < 0) return [sh[0], sh[1], sh[2] + amt * 0.35 * Math.min(1, -a)];
    return sh;
  }
  // conjurando de verdade (não é o dano nem o desmaio): a magia acende entre as mãos
  const casting = (pose) => !!pose && (pose.atk || 0) < -0.8 && !pose.blink && !(pose.ko > 0);
  // garras (ou dedos) saindo da mão na direção do antebraço (de el para hd): no golpe apontam para o alvo.
  // n garras abertas em leque de largura spread, de comprimento L e grossura r; curve = quanto a ponta desce.
  function clawsAlong(B, el, hd, n, L, r, mat, g, spread = 1, curve = 0.3) {
    const u = v3.norm(v3.sub(hd, el));
    let side = v3.cross(u, [0, 1, 0]);
    side = v3.len(side) > 1e-3 ? v3.norm(side) : [1, 0, 0];
    const down = v3.norm(v3.cross(side, u));
    for (let i = 0; i < n; i++) {
      const d = n === 1 ? 0 : (i / (n - 1) - 0.5) * spread;
      const b0 = v3.add(hd, v3.add(v3.mul(side, d), v3.mul(u, r * 1.4)));
      const t1 = v3.add(v3.add(b0, v3.mul(u, L)), v3.add(v3.mul(side, d * 0.5), v3.mul(down, -L * curve)));
      B.C(b0[0], b0[1], b0[2], t1[0], t1[1], t1[2], r, 0.1, mat, { k: 0, g });
    }
  }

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
  // voadores (asas de verdade: aves que voam, míticos alados, deuses com asas, chefes alados): ficam no ar, com as
  // pernas recolhidas e as asas batendo (pose.fly; pose.wing = estado da batida, ver flightPose; pose.flap = -1..1,
  // a elevação da asa, para quem ainda lê só ela). O modelo inteiro sobe FLY_ALT e sobe e desce com a batida (bob);
  // a âncora continua no chão, então a sombra fica embaixo (render.js). Quem já flutua não sobe mais.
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
    let wing = null;
    if (fly) {
      wing = wingState(pose || {});
      pose = Object.assign({}, pose, { fly: 1, wing, flap: wing.flap, walk: 0 });
    }
    const lift = fly && !down && !(d.hovers && d.hovers(mon)) ? (d.flyAlt ? d.flyAlt(mon) : FLY_ALT) : 0;
    const bob = fly && !down ? wing.bob * FLY_BOB : 0, pitch = fly && !down ? wing.pitch : 0;
    CUR.root = lift || bob || pitch ? { o: [0, lift + bob, 0], R: pitch ? rot3(0, pitch, 0) : null } : null;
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
      // quem rasteja já está deitado: só rola de lado (o próprio modelo baixa o pescoço com pose.ko)
      const R = rot3(0, (d.slithers && d.slithers(mon) ? 0 : 30) * k, 13 * k);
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
  // camada desenhada a cada quadro em volta do sprite, fora do modelo (v0.32: os anéis de A Verdade, que giram pelo
  // tempo e não mudam com a vista): def.overlay(ctx, o) desenha; def.overlayGeo(mon) = { y, r } é o centro (altura) e
  // o raio da peça no modelo. overlayGeo devolve em px do sprite: dy (do pé ao centro, negativo = para cima) e r;
  // sq = o estica-e-achata da pose (MonsterSprites.POSES[pose].sq), para o centro acompanhar o quadro
  function overlay(mon) { const d = defOf(mon); return d && d.overlay ? d.overlay : null; }
  const CAM_CP = Math.cos(27 * Math.PI / 180);
  function overlayGeo(mon, sq) {
    const d = defOf(mon);
    if (!d || !d.overlayGeo) return null;
    const g = d.overlayGeo(mon), S = mon.size * famScale(mon) * SPRITE_SCALE;
    return { dy: -g.y * S * CAM_CP * (sq ? sq[1] : 1), r: g.r * S * (sq ? sq[0] : 1) };
  }
  // fora do chão (flutua ou voa): sombra menor, balanço no ar e sem passadas pesadas
  function hovers(mon) {
    const d = defOf(mon);
    return !!(d && ((d.hovers && d.hovers(mon)) || (d.flies && d.flies(mon))));
  }
  // o passo de quatro patas (v0.48): def.gait(mon) = { gait, stride, lift, ... } (ver gaitState) para os corpos que
  // andam em quatro patas; quem voa ou rasteja não usa
  function gaitOf(mon) {
    const d = defOf(mon);
    return (d && d.gait && d.gait(mon)) || null;
  }
  function quad(mon) { return !!gaitOf(mon) && !flies(mon) && !slithers(mon); }
  // quantos pixels o monstro anda num ciclo do passo: a passada no tamanho dele dividida pelo tempo da pata no chão
  // (assim a pata parada no chão acompanha o chão); quem não anda em quatro patas, 22 (o de sempre)
  function stepLength(mon) {
    const g = quad(mon) ? gaitOf(mon) : null;
    if (!g) return 22;
    const G0 = GAITS[g.gait] || GAITS.trot;
    return Math.max(4, (g.stride != null ? g.stride : 3) * mon.size * famScale(mon) * SPRITE_SCALE / (g.duty || G0.duty));
  }
  // uma pata da frente pousou entre as fases a e b (em ciclos; a tela treme com as passadas dos chefes): no passo de
  // quatro patas, quando cada dianteira pousa; nos outros, nos dois passos do ciclo (fases 0 e 0,5)
  function footfall(mon, a, b) {
    if (!(b > a)) return false;
    const g = quad(mon) ? GAITS[gaitOf(mon).gait] || GAITS.trot : null;
    const lands = g ? [1 - g.offs[0], 1 - g.offs[1]] : [0, 0.5];
    return lands.some((c) => Math.floor(b - c) > Math.floor(a - c));
  }

  const kit = {
    M, G, K, W, R, pat, eyePattern, mouthPattern, builder, rampList, flame, drop, spike, bolt, rockPlate, elementCrest, elementBits,
    flameFan, flameRing, ember, bubble, bubbles, waterSail, waveCrest, zigSpike, antenna, spark, rockCluster, crystal, crystalCluster, moss,
    spine, drawSpine, yawOf, pitchOf, rot3, mulv, gaitState, bodyMotion, legChain, drawLeg, GAITS,
    v3, wingArm, featherWing, membraneWing, membraneFan, headSteady, tailLag, flightPose, FLY_BOB, wingGlide: WING_GLIDE,
    ik2, handTarget, shoulderAt, casting, clawsAlong,
  };
  return { build, viewYaw, hovers, flies, slithers, overlay, overlayGeo, palette, register, kit, M, G, eyePattern, mouthPattern, DEFS, flightPose, FLY_FRAMES,
    STEP_FRAMES, GAITS, gaitOf, quad, stepLength, footfall };
})();
