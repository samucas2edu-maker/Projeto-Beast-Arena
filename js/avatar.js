'use strict';
// =============================================================
// Personagem do jogador (e dos NPCs): modelo 3D em pixel art feito
// pela Forja a partir da aparência escolhida (js/data/avatar.js).
// Estilo "chibi" das criaturas: cabeça grande, rosto com olhos de
// brilho, franja, corpo curto com ombros, mãos e sapatos bem
// separados. 8 direções (s, se, e, ne, n, nw, w, sw), caminhada,
// respiração e piscada. Os quadros são feitos sob demanda (cache).
// =============================================================

const Avatar = (() => {
  const DIRS = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];
  const YAW = { s: 0, se: 45, e: 90, ne: 135, n: 180, nw: -135, w: -90, sw: -45 };
  const POSES = ['idle', 'walkA', 'passA', 'walkB', 'passB', 'breath', 'blink'];
  const SQUASH = {};
  const PITCH = 15;   // câmera mais de frente que a dos monstros (27°): o rosto aparece
  // respiração: o corpo da cintura para cima desce exatamente 1 pixel na tela (nada muda de formato)
  const BREATH_DY = -1 / Math.cos(PITCH * Math.PI / 180);
  const cache = new Map();

  const key = (look) => AVATAR_KEYS.map((k) => look[k]).join('.');
  const pick = (k, look) => AVATAR_OPTIONS[k][clamp(look[k] | 0, 0, AVATAR_OPTIONS[k].length - 1)];

  // ---------------- materiais ----------------
  // pele: sombras suaves no mesmo tom (a rampa padrão, feita para os monstros, puxa a sombra para o vermelho)
  function skinRamp(h, s, l) {
    const c = (hh, ss, ll) => { const [r, g, b] = hslToRgb(hh, clamp(ss, 0, 1), clamp(ll, 0, 1)); return packRgba(r, g, b, 255); };
    return { ramp: [c(h - 6, s * 0.55, 0.12), c(h - 5, s * 0.95, l * 0.68), c(h - 3, s * 0.95, l * 0.85), c(h, s, l), c(h + 3, s * 0.85, l + (1 - l) * 0.35), c(h + 5, s * 0.5, l + (1 - l) * 0.7)], shiny: false, emissive: false, flat: false };
  }
  const MT = { skin: 0, cloth: 1, pants: 2, hat: 3, hair: 4, shoe: 5, detail: 6, white: 7, dark: 8, metal: 9, gold: 10, leather: 11, lamp: 12, wood: 13, tool: 14, line: 15, khaki: 16, khakiDk: 17, red: 18 };
  // metal da ferramenta por nível (Cobre, Estanho, Ferro, Prata, Ouro, Platina, Cobalto, Mithril, Adamantita, Oricalco)
  const TOOL_METAL = ['#c87533', '#b4b4a2', '#8c939b', '#dde3ea', '#e8b94a', '#eef2f7', '#4c72d8', '#9fe2ff', '#8a52b8', '#ff7a3a'];
  function materials(look, tier) {
    const c1 = pick('color', look);
    const m = [];
    m[MT.skin] = skinRamp(...pick('skin', look));
    m[MT.cloth] = Forge.ramp(...c1);
    m[MT.pants] = Forge.ramp(...pick('color2', look));
    m[MT.hat] = Forge.ramp(...pick('hatColor', look));
    m[MT.hair] = Forge.ramp(...pick('hairColor', look));
    m[MT.shoe] = Forge.ramp(18, 0.32, 0.2);
    // detalhe (gola, cinto, mochila, barra): contraste com a cor principal
    m[MT.detail] = Forge.ramp(c1[0], clamp(c1[1] * 0.6, 0, 1), c1[2] > 0.6 ? c1[2] - 0.45 : clamp(c1[2] + 0.35, 0, 0.95));
    m[MT.white] = Forge.rampHex('#eeeae2');
    m[MT.dark] = Forge.rampHex('#2e2a36');
    m[MT.metal] = Forge.rampHex('#b4bec8', { shiny: true });
    m[MT.gold] = Forge.rampHex('#e8b94a', { shiny: true });
    m[MT.leather] = Forge.ramp(24, 0.48, 0.32);
    m[MT.lamp] = Forge.rampHex('#fff2b0', { emissive: true });
    m[MT.wood] = Forge.rampHex('#8a5a32');
    m[MT.tool] = Forge.rampHex(TOOL_METAL[clamp((tier | 0) - 1, 0, TOOL_METAL.length - 1)], { shiny: tier >= 4 });
    m[MT.line] = Forge.rampHex('#e8e8e0');
    // colete e iscas do pescador (skin do Festival da Pesca)
    m[MT.khaki] = Forge.rampHex('#b9a66c');
    m[MT.khakiDk] = Forge.rampHex('#8a7646');
    m[MT.red] = Forge.rampHex('#e04848');
    return m;
  }

  // ---------------- rosto (padrões de pixels) ----------------
  const px = (r, g, b) => packRgba(r, g, b, 255);
  const K = px(30, 22, 34), W = px(252, 252, 246), P = px(240, 138, 150), M = px(150, 62, 72), R = px(214, 58, 64);
  function pat(rows, map) {
    const h = rows.length, w = rows[0].length, out = new Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = map[rows[y][x]] || 0;
    return { w, h, px: out };
  }
  const mirror = (rows) => rows.map((r) => r.split('').reverse().join(''));
  function irisOf(look) {
    const [h, s, l] = pick('eyes', look);
    const [r, g, b] = hslToRgb(h, clamp(s + 0.15, 0, 1), clamp(l + 0.22, 0, 0.62));
    return px(r, g, b);
  }

  // ---------------- modelo ----------------
  // unidade = 1 pixel do sprite; chão em y = 0; frente = +z
  const HY = 19.4, HZ = 0.4, HR = [5.9, 5.5, 5.3];   // cabeça (centro e raios)
  function onHead(x, y) {
    const dx = x / HR[0], dy = (y - HY) / HR[1];
    const z = HZ + HR[2] * Math.sqrt(Math.max(0.04, 1 - dx * dx - dy * dy));
    const nx = x / (HR[0] * HR[0]), ny = (y - HY) / (HR[1] * HR[1]), nz = (z - HZ) / (HR[2] * HR[2]), l = Math.hypot(nx, ny, nz) || 1;
    return { x, y, z, nx: nx / l, ny: ny / l, nz: nz / l };
  }

  // ciclo de caminhada: walkA (perna direita à frente) -> passA (esquerda passando, joelho erguido) ->
  // walkB (esquerda à frente) -> passB (direita passando). 'pass' (antigo) = passA.
  const CYCLE = { walkA: 1, walkB: -1, passA: 2, pass: 2, passB: -2 };
  // joelho e tornozelo de cada perna (sd = +1 direita, -1 esquerda)
  function legPose(sd, cyc) {
    const x = sd * 1.95;
    if (cyc === 1 || cyc === -1) {
      if (sd * cyc > 0) return { knee: [x, 4.6, 1.6], ank: [x * 1.02, 1.7, 3.1] };      // perna da frente pisando
      return { knee: [x, 4.3, -1.4], ank: [x * 1.02, 2.3, -2.9] };                         // perna de trás, calcanhar erguido
    }
    if (cyc === 2 || cyc === -2) {
      if ((cyc === 2) === (sd < 0)) return { knee: [x, 5.3, 2.0], ank: [x * 1.02, 3.3, 0.2] };   // passando: joelho sobe
      return { knee: [x, 4.5, 0.2], ank: [x * 1.02, 1.7, -0.2] };                                 // apoiada
    }
    return { knee: [x, 4.5, 0.25], ank: [x * 1.02, 1.7, 0.3] };                                    // parado
  }
  // cotovelo e mão: cada braço balança ao contrário da perna do mesmo lado
  function armPose(sd, cyc) {
    const sw = cyc === 1 || cyc === -1 ? -sd * cyc : 0;
    if (sw > 0) return { el: [sd * 4.6, 10.7, 1.4], hd: [sd * 5.0, 9.2, 3.2] };
    if (sw < 0) return { el: [sd * 4.7, 10.5, -1.4], hd: [sd * 5.1, 8.7, -2.8] };
    return { el: [sd * 4.8, 10.4, 0.3], hd: [sd * 5.3, 8.4, 0.8] };
  }
  // cotovelo pelo lugar da mão (dois ossos: braço 2,4 e antebraço 2,2; o cotovelo dobra para fora e para baixo)
  function elbowFor(sh, hd, sd) {
    const L1 = 2.4, L2 = 2.2;
    let d = [hd[0] - sh[0], hd[1] - sh[1], hd[2] - sh[2]];
    let dl = Math.hypot(d[0], d[1], d[2]) || 1e-6;
    if (dl > (L1 + L2) * 0.99) { const k = (L1 + L2) * 0.99 / dl; d = d.map((v) => v * k); dl = (L1 + L2) * 0.99; hd = [sh[0] + d[0], sh[1] + d[1], sh[2] + d[2]]; }
    const u = d.map((v) => v / dl);
    const x = (L1 * L1 - L2 * L2 + dl * dl) / (2 * dl), h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
    const pole = [sd * 0.8, -0.6, -0.2];
    const pd = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2];
    let v = [pole[0] - u[0] * pd, pole[1] - u[1] * pd, pole[2] - u[2] * pd];
    const vl = Math.hypot(v[0], v[1], v[2]) || 1;
    v = v.map((q) => q / vl);
    return { el: [sh[0] + u[0] * x + v[0] * h, sh[1] + u[1] * x + v[1] * h, sh[2] + u[2] * x + v[2] * h], hd };
  }

  // ---------------- poses compostas ----------------
  // 'idle' | 'breath' | 'blink' | 'walkA'... (as de sempre); 'ride' (sentado na montaria) e 'ride.breath'/'ride.blink';
  // 'work.<ferramenta>.<fase>.<nível>[.l]' (coletando: pick, axe, hoe, rod; '.l' = na mão esquerda, para a ferramenta
  // ficar do lado da câmera quando o personagem olha para o oeste) e 'ride.work...' (coletando montado)
  function parsePose(pose) {
    const parts = String(pose || 'idle').split('.');
    const o = { ride: false, base: 'idle', tool: null, phase: 0, tier: 1, left: false };
    let i = 0;
    if (parts[0] === 'ride') { o.ride = true; i = 1; }
    if (parts[i] === 'work') { o.tool = parts[i + 1] || null; o.phase = +parts[i + 2] || 0; o.tier = +parts[i + 3] || 1; o.left = parts[i + 4] === 'l'; }
    else if (parts[i]) o.base = parts[i];
    return o;
  }
  // ferramenta na mão direita (x < 0): onde fica a mão (h), o cabo (d: do punho para a ponta) e a lâmina (u),
  // e quanto o corpo se inclina (lean: para a frente; dip: para baixo). Fases: 0 = preparar (a ferramenta erguida
  // por cima do ombro, com a cabeça dela fora da silhueta), 1 = golpe, 2 = volta.
  const ang = (a, x) => { const r = a * Math.PI / 180; const v = [x || 0, Math.sin(r), Math.cos(r)]; const l = Math.hypot(v[0], v[1], v[2]); return v.map((q) => q / l); };
  const TOOL_POSE = {
    pick: [{ h: [-4.4, 16.2, -0.8], d: ang(122, -0.55), u: ang(34, -0.1), lean: -0.4 },
      { h: [-3.0, 9.9, 3.2], d: ang(-38, 0.05), u: ang(-128), lean: 0.6, dip: 0.6 },
      { h: [-3.8, 11.4, 2.4], d: ang(12, -0.05), u: ang(-78), lean: 0.3, dip: 0.2 }],
    axe: [{ h: [-4.4, 16.0, -0.9], d: ang(124, -0.55), u: ang(36, -0.35), lean: -0.4 },
      { h: [-2.4, 10.8, 3.3], d: ang(-6, 0.5), u: ang(-6, -3.2), lean: 0.6, dip: 0.3 },
      { h: [-3.6, 11.8, 2.0], d: ang(40, 0.15), u: ang(-50, -1.2), lean: 0.2 }],
    hoe: [{ h: [-4.4, 16.2, -0.8], d: ang(128, -0.5), u: ang(38, -0.1), lean: -0.3 },
      { h: [-3.1, 9.7, 3.1], d: ang(-42, 0.05), u: ang(-132), lean: 0.7, dip: 0.7 },
      { h: [-3.6, 10.4, 1.7], d: ang(-56, 0.05), u: ang(-146), lean: 0.4, dip: 0.4 }],
    rod: [{ h: [-4.4, 14.8, 0.2], d: ang(132, -0.2), u: ang(42), lean: -0.3 },
      { h: [-2.4, 11.0, 3.0], d: ang(24, 0.05), u: ang(-66), lean: 0.3 },
      { h: [-2.8, 12.6, 3.0], d: ang(50, -0.15), u: ang(-40), lean: -0.3 }],
  };
  // montado, o golpe no chão desce pelo flanco da montaria (do lado da câmera), por fora do corpo dela
  const TOOL_RIDE = {
    pick: { 1: { h: [-5.2, 9.6, 2.2], d: [-0.45, -0.8, 0.4], u: [0, 0.45, 0.9], lean: 0.6, dip: 0.6 } },
    hoe: { 1: { h: [-5.0, 9.4, 2.0], d: [-0.42, -0.84, 0.34], u: [0, 0.37, 0.93], lean: 0.6, dip: 0.6 } },
  };
  const TOOL_LEN = { pick: 9.6, axe: 9.0, hoe: 11.2, rod: 15.5 };
  // a pose da ferramenta na mão pedida (esquerda: tudo espelhado em x)
  const flipX = (v) => [-v[0], v[1], v[2]];
  const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return v.map((q) => q / l); };
  function toolPose(tool, phase, left, ride) {
    const ph = clamp(phase | 0, 0, 2), R = ride && TOOL_RIDE[tool] && TOOL_RIDE[tool][ph];
    const P = R ? Object.assign({}, R, { d: unit(R.d), u: unit(R.u) }) : TOOL_POSE[tool] && TOOL_POSE[tool][ph];
    if (!P || !left) return P || null;
    return Object.assign({}, P, { h: flipX(P.h), d: flipX(P.d), u: flipX(P.u) });
  }
  // ponta da ferramenta (vara de pesca: onde sai a linha), no modelo do personagem
  function toolTip(tool, phase, left, ride) {
    const P = toolPose(tool, phase, left, ride);
    if (!P) return null;
    const L = TOOL_LEN[tool];
    return [P.h[0] + P.d[0] * (L - 1), P.h[1] + P.d[1] * (L - 1) - (P.dip || 0), P.h[2] + P.d[2] * (L - 1) + (P.lean || 0)];
  }

  function build(look, pose) {
    const PO = parsePose(pose);
    const ride = PO.ride, tool = PO.tool && TOOL_POSE[PO.tool] ? PO.tool : null;
    const TP = tool ? toolPose(tool, PO.phase, PO.left, ride) : null, toolSd = PO.left ? 1 : -1;
    const base = ride || tool ? (PO.base === 'walkA' || PO.base === 'walkB' || PO.base === 'passA' || PO.base === 'passB' || PO.base === 'pass' ? 'idle' : PO.base) : PO.base;
    const cyc = CYCLE[base] || 0;
    const bob = cyc === 2 || cyc === -2 ? 0.8 : 0;
    let up = 0;   // deslocamento da parte de cima (respiração); pernas e pés ficam no lugar
    let lz = 0;   // inclinação da parte de cima para a frente (golpe da ferramenta)
    const prims = [], decals = [];
    const E = (x, y, z, rx, ry, rz, m, o) => prims.push(Forge.ell(x, y + bob + up, z + lz, rx, ry, rz, m, Object.assign({ k: 0.9 }, o || {})));
    const C = (ax, ay, az, bx, by, bz, r1, r2, m, o) => prims.push(Forge.cone(ax, ay + bob + up, az + lz, bx, by + bob + up, bz + lz, r1, r2, m, Object.assign({ k: 0.8 }, o || {})));
    const T = (x, y, z, R, r, m, o) => prims.push(Forge.torus(x, y + bob + up, z + lz, R, r, m, Object.assign({ k: 0.3 }, o || {})));
    const decal = (p, pattern, minFacing) => decals.push({ x: p.x, y: p.y + bob + up, z: p.z + lz, nx: p.nx, ny: p.ny, nz: p.nz, pattern, minFacing });
    const hair = pick('hair', look), hat = pick('hat', look), outfit = pick('outfit', look);
    const skirt = outfit === 'vestido', robe = outfit === 'manto';
    const longSleeve = ['jaqueta', 'tunica', 'jaleco', 'manto', 'gibao', 'nobre', 'colete', 'apoiador'].includes(outfit);
    const sleeveMat = outfit === 'jaleco' ? MT.white : MT.cloth;

    // ---- pernas: coxa + canela + sapato, separadas (vão entre as pernas) e sem se fundir ----
    // montado: pernas abertas por cima do lombo, joelhos para a frente e os pés pendurados nos flancos
    if (ride) for (const sd of [1, -1]) {
      const g = sd > 0 ? 1 : 2;
      const hip = [sd * 1.9, 7.5, 0], knee = [sd * 4.5, 6.9, 2.1], ank = [sd * 4.9, 3.9, 1.6], legMat = skirt ? MT.skin : MT.pants;
      C(hip[0], hip[1], hip[2], knee[0], knee[1], knee[2], 1.3, 1.15, legMat, { g, k: 0.2 });
      C(knee[0], knee[1], knee[2], ank[0], ank[1], ank[2], 1.15, 1.0, legMat, { g, k: 0.2 });
      E(ank[0], ank[1] - 0.55, ank[2] + 0.75, 1.3, 0.95, 1.8, outfit === 'armadura' ? MT.dark : MT.shoe, { g, k: 0.25 });
    }
    if (!ride) for (const sd of [1, -1]) {
      const g = sd > 0 ? 1 : 2, L = legPose(sd, cyc);
      const hip = [sd * 1.85, 7.6, 0], legMat = skirt ? MT.skin : MT.pants;
      C(hip[0], hip[1], hip[2], L.knee[0], L.knee[1], L.knee[2], 1.3, 1.15, legMat, { g, k: 0.2 });
      C(L.knee[0], L.knee[1], L.knee[2], L.ank[0], L.ank[1], L.ank[2], 1.15, 1.0, legMat, { g, k: 0.2 });
      E(L.ank[0], L.ank[1] - 0.55, L.ank[2] + 0.75, 1.35, 0.95, 1.85, outfit === 'armadura' ? MT.dark : MT.shoe, { g, k: 0.25 });
      if (outfit === 'armadura') T(lerp(L.knee[0], L.ank[0], 0.45), lerp(L.knee[1], L.ank[1], 0.45), lerp(L.knee[2], L.ank[2], 0.45), 1.3, 0.45, MT.metal, { g });   // caneleira
    }
    // ---- quadril e tronco (por roupa) ----
    const TY = 10.8;
    if (!robe) E(0, 7.8, 0, 3.1, 1.6, 2.2, skirt ? MT.cloth : MT.pants, { g: 0, k: 0.3 });
    up = (base === 'breath' ? BREATH_DY : 0) - (TP && TP.dip ? TP.dip : 0);
    lz = TP && TP.lean ? TP.lean : 0;
    switch (outfit) {
      case 'jaqueta':
        E(0, TY, 0, 3.6, 3.5, 2.7, MT.cloth, { g: 0 });
        E(0, TY + 0.3, 2.2, 1.3, 2.8, 0.9, MT.white, { g: 0, k: 0.3 });                  // camiseta na abertura
        E(0, 8.1, 0, 3.8, 1.1, 2.9, MT.cloth, { g: 0 });                                   // barra
        E(0, 11.0, -3.1, 2.8, 3.1, 1.7, MT.detail, { g: 8, k: 0.5 });                      // mochila
        E(0, 9.2, -4.1, 2.1, 1.1, 0.8, MT.detail, { g: 8, k: 0.3 });                       // bolso da mochila
        for (const sd of [1, -1]) C(sd * 1.9, 13.6, 1.2, sd * 2.1, 9.8, 2.4, 0.42, 0.42, MT.dark, { g: 0, k: 0 });   // alças
        break;
      case 'vestido':
        E(0, TY + 0.4, 0, 3.2, 3.1, 2.4, MT.cloth, { g: 0 });
        C(0, 9.6, 0, 0, 6.6 - up, 0, 3.0, 3.5, MT.cloth, { g: 9, k: 0.6 });               // saia (acima do joelho: as pernas aparecem)
        T(0, 6.8 - up, 0, 3.2, 0.5, MT.detail, { g: 9 });                                 // barra da saia
        T(0, 9.4, 0, 3.1, 0.6, MT.detail, { g: 0 });                                      // faixa na cintura
        break;
      case 'tunica':
        E(0, TY, 0, 3.4, 3.4, 2.5, MT.cloth, { g: 0 });
        C(0, 9.2, 0, 0, 6.6 - up, 0, 3.3, 3.6, MT.cloth, { g: 9, k: 0.6 });                // barra no meio da coxa
        T(0, 8.8, 0, 3.4, 0.6, MT.detail, { g: 0 });                                      // cinto
        E(0, 8.8, 3.3, 0.8, 0.75, 0.4, MT.gold, { g: 0, k: 0 });                           // fivela
        break;
      case 'jaleco':
        E(0, TY, 0, 3.5, 3.5, 2.6, MT.white, { g: 0 });
        E(0, TY + 0.4, 2.3, 1.2, 2.8, 0.8, MT.cloth, { g: 0, k: 0.3 });                   // camisa na abertura
        C(0, 9.0, 0, 0, 6.4 - up, -0.2, 3.5, 3.7, MT.white, { g: 9, k: 0.6 });            // aba até o meio da coxa
        C(0, 8.6, 3.5, 0, 6.2 - up, 3.8, 0.4, 0.45, MT.pants, { g: 9, k: 0 });            // abertura da aba
        E(-1.9, 11.2, 2.3, 0.9, 0.7, 0.3, MT.detail, { g: 0, k: 0 });                      // bolso
        break;
      case 'avental':
        E(0, TY, 0, 3.4, 3.4, 2.5, MT.cloth, { g: 0 });
        E(0, 9.4, 2.0, 2.8, 3.6, 0.9, MT.white, { g: 8, k: 0.4 });                         // avental
        E(0, 8.0, 2.8, 1.5, 0.9, 0.3, MT.detail, { g: 8, k: 0 });                          // bolso
        T(0, 9.6, 0, 3.4, 0.4, MT.white, { g: 0 });                                        // laço na cintura
        break;
      case 'armadura':
        E(0, TY, 0, 3.5, 3.4, 2.6, MT.cloth, { g: 0 });
        E(0, TY + 0.5, 0.5, 3.7, 2.9, 2.5, MT.metal, { g: 0, k: 0.4 });                    // peitoral
        T(0, 8.4, 0, 3.2, 0.75, MT.dark, { g: 0 });                                        // cinto
        E(0, 8.4, 3.2, 0.8, 0.75, 0.4, MT.gold, { g: 0, k: 0 });
        E(0, 9.6, -3.0, 3.8, 5.4, 0.7, MT.cloth, { g: 8, k: 0.5 });                        // capa
        break;
      case 'manto':
        C(0, 12.6, 0, 0, 5.8 - up, 0, 3.3, 3.7, MT.cloth, { g: 9, k: 0.9 });              // manto até o joelho
        E(0, TY, 0, 3.4, 3.4, 2.5, MT.cloth, { g: 0 });
        C(0, 12.8, 2.5, 0, 6.0 - up, 3.5, 0.6, 0.9, MT.detail, { g: 9, k: 0 });           // faixa da frente
        T(0, 9.2, 0, 3.8, 0.6, MT.detail, { g: 0 });                                       // cinto
        E(0, 9.2, 3.8, 0.8, 0.75, 0.4, MT.gold, { g: 0, k: 0 });                            // fivela
        T(0, 13.6, -0.8, 2.9, 1.1, MT.cloth, { g: 0 });                                     // capuz caído
        break;
      // roupas que só existem como skin (Alfaiate)
      case 'macacao':
        E(0, TY, 0, 3.4, 3.4, 2.5, MT.cloth, { g: 0 });                                   // camisa
        E(0, 9.7, 1.3, 3.1, 3.1, 1.7, MT.pants, { g: 0, k: 0.4 });                        // peitilho do macacão
        for (const sd of [1, -1]) C(sd * 1.7, 13.4, 1.5, sd * 1.6, 10.6, 2.7, 0.45, 0.45, MT.pants, { g: 0, k: 0 });   // alças
        for (const sd of [1, -1]) E(sd * 1.6, 10.9, 2.95, 0.5, 0.5, 0.3, MT.metal, { g: 0, k: 0 });                   // botões
        E(0, 9.6, 3.0, 1.3, 0.85, 0.3, MT.detail, { g: 0, k: 0 });                         // bolso
        break;
      case 'gibao':
        E(0, TY, 0, 3.4, 3.4, 2.5, MT.cloth, { g: 0 });                                   // camisa
        E(0, TY + 0.1, 0.1, 3.7, 3.3, 2.7, MT.leather, { g: 0, k: 0.4 });                 // gibão de couro
        E(0, TY + 0.4, 2.5, 1.0, 2.7, 0.6, MT.cloth, { g: 0, k: 0.3 });                   // camisa na abertura
        T(0, 8.8, 0, 3.5, 0.65, MT.dark, { g: 0 });                                        // cinto
        E(0, 8.8, 3.4, 0.8, 0.75, 0.4, MT.metal, { g: 0, k: 0 });                          // fivela
        E(2.7, 8.3, 2.2, 0.9, 1.1, 0.7, MT.leather, { g: 0, k: 0.2 });                     // bolsinha no cinto
        break;
      case 'nobre':
        E(0, TY, 0, 3.5, 3.5, 2.6, MT.cloth, { g: 0 });
        C(0, 9.4, 0, 0, 6.2 - up, -0.3, 3.5, 3.9, MT.cloth, { g: 9, k: 0.6 });            // casaca até o meio da coxa
        C(0, 13.0, 2.5, 0, 6.4 - up, 3.9, 0.35, 0.45, MT.gold, { g: 9, k: 0 });           // debrum dourado
        E(0, 13.7, 0.4, 3.0, 1.0, 2.4, MT.white, { g: 0, k: 0.3 });                       // gola alta
        for (let i = 0; i < 3; i++) E(0.95, 12.2 - i * 1.3, 2.75, 0.4, 0.4, 0.3, MT.gold, { g: 0, k: 0 });   // botões
        T(0, 9.0, 0, 3.5, 0.5, MT.gold, { g: 0 });                                         // faixa
        break;
      // Pacote do Apoiador Oficial (v0.46): casaca de gala com a capa longa nas costas, a faixa atravessada no peito e a
      // estrela dourada de apoiador
      case 'apoiador':
        E(0, TY, 0, 3.5, 3.5, 2.6, MT.cloth, { g: 0 });
        C(0, 9.4, 0, 0, 6.2 - up, -0.3, 3.5, 3.9, MT.cloth, { g: 9, k: 0.6 });            // casaca até o meio da coxa
        E(0, 9.0, -3.1, 3.9, 6.6, 0.7, MT.detail, { g: 8, k: 0.5 });                       // capa longa
        E(0, 13.4, -2.6, 3.4, 0.9, 0.9, MT.gold, { g: 0, k: 0.3 });                        // presilha da capa
        C(-2.6, 13.4, 2.3, 2.5, 8.9, 2.6, 0.42, 0.42, MT.detail, { g: 0, k: 0 });         // faixa atravessada
        E(1.05, 11.7, 2.95, 0.8, 0.8, 0.35, MT.gold, { g: 0, k: 0 });                      // a estrela de apoiador
        E(0, 13.7, 0.4, 3.0, 1.0, 2.4, MT.white, { g: 0, k: 0.3 });                       // gola alta
        T(0, 9.0, 0, 3.5, 0.5, MT.gold, { g: 0 });                                         // cinto dourado
        break;
      // Festival da Pesca (v0.31): colete cáqui cheio de bolsos por cima da camisa, com uma isca presa no peito
      case 'colete':
        E(0, TY, 0, 3.4, 3.4, 2.5, MT.cloth, { g: 0 });                                   // camisa
        E(0, TY - 0.2, 0, 3.75, 3.2, 2.75, MT.khaki, { g: 0, k: 0.4 });                   // colete
        E(0, TY + 0.3, 2.45, 1.1, 2.9, 0.6, MT.cloth, { g: 0, k: 0.3 });                  // camisa na abertura
        for (const sd of [1, -1]) {
          for (const [y, z] of [[11.6, 2.25], [9.5, 2.5]]) {
            E(sd * 2.05, y, z, 0.95, 0.85, 0.45, MT.khakiDk, { g: 0, k: 0 });             // bolsos
            E(sd * 2.05, y + 0.65, z + 0.1, 1.0, 0.28, 0.45, MT.khaki, { g: 0, k: 0 });   // tampa do bolso
          }
        }
        E(-2.0, 13.0, 2.0, 0.35, 0.55, 0.3, MT.red, { g: 0, k: 0 });                       // isca vermelha e branca
        E(-2.0, 12.4, 2.05, 0.35, 0.35, 0.3, MT.white, { g: 0, k: 0 });
        T(0, 8.6, 0, 3.5, 0.6, MT.dark, { g: 0 });                                         // cinto
        E(0, 8.6, 3.4, 0.8, 0.7, 0.4, MT.metal, { g: 0, k: 0 });                           // fivela
        break;
      default: // camiseta
        E(0, TY, 0, 3.4, 3.4, 2.5, MT.cloth, { g: 0 });
        E(0, 13.3, 1.6, 1.8, 0.7, 0.9, MT.detail, { g: 0, k: 0.3 });                       // gola
        break;
    }
    // ---- braços: braço + antebraço (cotovelo dobra) + mão, afastados do tronco ----
    // montado, as mãos seguram as rédeas na frente; com a ferramenta, a direita segura o cabo e a esquerda equilibra
    for (const sd of [1, -1]) {
      const g = sd > 0 ? 3 : 4, sh = [sd * 3.9, 12.5, 0];
      let A = armPose(sd, cyc);
      if (TP && sd === toolSd) A = elbowFor(sh, [TP.h[0], TP.h[1] + (TP.dip || 0), TP.h[2] - (TP.lean || 0)], sd);
      else if (TP) { const f = PO.phase === 1 ? [4.9, 9.4, 1.8] : PO.phase === 0 ? [4.7, 11.2, -0.8] : [5.0, 9.8, 0.8]; A = elbowFor(sh, [sd * f[0], f[1], f[2]], sd); }
      else if (ride) A = elbowFor(sh, [sd * 2.3, 10.4, 3.0], sd);
      const el = A.el, hd = A.hd;
      const upper = longSleeve || robe ? sleeveMat : MT.cloth, fore = longSleeve || robe ? sleeveMat : MT.skin;
      C(sh[0], sh[1], sh[2], el[0], el[1], el[2], 1.15, 1.05, upper, { g, k: 0.2 });
      if (robe) C(el[0], el[1], el[2], hd[0], hd[1] + 0.3, hd[2], 1.05, 1.7, MT.cloth, { g, k: 0.2 });   // manga larga
      else C(el[0], el[1], el[2], hd[0], hd[1], hd[2], 1.0, 0.9, fore, { g, k: 0.2 });
      if (outfit === 'armadura') E(sd * 4.0, 13.0, 0, 1.9, 1.3, 1.9, MT.metal, { g, k: 0.3 });   // ombreira
      if (outfit === 'nobre' || outfit === 'apoiador') E(sd * 4.0, 13.1, 0, 1.6, 0.8, 1.6, MT.gold, { g, k: 0.3 });       // dragona
      E(hd[0], hd[1] - 0.25, hd[2], 1.15, 1.15, 1.15, MT.skin, { g, k: 0.2 });                  // mão
    }
    // ---- ferramenta (na mão direita, ou na esquerda com '.l'): cabo de madeira e a cabeça de metal do nível dela ----
    if (TP) {
      const L = TOOL_LEN[tool], h = [TP.h[0], TP.h[1] + (TP.dip || 0), TP.h[2] - (TP.lean || 0)], d = TP.d, u = TP.u;
      const at = (k, w) => [h[0] + d[0] * k + (w ? u[0] * w : 0), h[1] + d[1] * k + (w ? u[1] * w : 0), h[2] + d[2] * k + (w ? u[2] * w : 0)];
      const g = 12;
      const a0 = at(-1.2), a1 = at(L - 1);
      if (tool === 'rod') {
        C(a0[0], a0[1], a0[2], a1[0], a1[1], a1[2], 0.56, 0.36, MT.wood, { g, k: 0 });
        const rl = at(0.9, -0.9);
        E(rl[0], rl[1], rl[2], 0.75, 0.75, 0.75, MT.tool, { g, k: 0 });                               // molinete
        E(a1[0], a1[1], a1[2], 0.32, 0.32, 0.32, MT.line, { g, k: 0 });                               // ponteira
      } else {
        C(a0[0], a0[1], a0[2], a1[0], a1[1], a1[2], 0.5, 0.42, MT.wood, { g, k: 0 });
        const hc = at(L - 1.1);
        if (tool === 'pick') {
          // picareta: barra curva com duas pontas
          for (const sg of [1, -1]) {
            const p1 = at(L - 1.1, 1.6 * sg), p2 = at(L - 2.1, 4.0 * sg);
            C(hc[0], hc[1], hc[2], p1[0], p1[1], p1[2], 0.95, 0.78, MT.tool, { g, k: 0.2 });
            C(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], 0.78, 0.2, MT.tool, { g, k: 0.1 });
          }
        } else if (tool === 'axe') {
          // machado: lâmina larga de um lado, cabeça curta do outro
          const b1 = at(L - 1.3, 1.8), b2 = at(L - 1.3, 3.1);
          E(b1[0], b1[1], b1[2], 0.55, 1.9, 1.6, MT.tool, { g, k: 0.3, m: null });
          E(b2[0], b2[1], b2[2], 0.42, 2.4, 1.25, MT.tool, { g, k: 0.3 });
          E(hc[0], hc[1], hc[2], 0.85, 0.85, 0.85, MT.tool, { g, k: 0.2 });
        } else if (tool === 'hoe') {
          // enxada: lâmina chata em ângulo reto na ponta
          const e1 = at(L - 1.2, 2.7);
          C(hc[0], hc[1], hc[2], e1[0], e1[1], e1[2], 0.65, 0.6, MT.tool, { g, k: 0.1 });
          E(e1[0], e1[1], e1[2], 1.9, 0.42, 1.8, MT.tool, { g, k: 0.2 });
        }
      }
    }
    // ---- cabeça ----
    E(0, HY, HZ, HR[0], HR[1], HR[2], MT.skin, { g: 5, k: 1.0 });
    for (const sd of [1, -1]) E(sd * 5.7, HY - 0.8, HZ - 0.4, 0.9, 1.3, 1.0, MT.skin, { g: 5, k: 0.4 });   // orelhas
    // ---- cabelo ----
    const cap = () => E(0, HY + 1.6, HZ - 0.9, 6.3, 5.2, 5.6, MT.hair, { g: 7 });
    const fringe = (n) => { for (let i = 0; i < n; i++) { const x = n === 1 ? 0 : lerp(-2.9, 2.9, i / (n - 1)); E(x, HY + 3.1 - Math.abs(x) * 0.15, HZ + 4.1, 2.4, 1.8, 1.6, MT.hair, { g: 7, k: 0.6 }); } };
    switch (hair) {
      case 'curto': cap(); fringe(3); E(1.2, HY + 6.2, HZ - 0.4, 1.6, 1.2, 1.6, MT.hair, { g: 7, k: 0.5 }); break;
      case 'espetado':
        cap(); fringe(2);
        for (const [x, z, h] of [[-3.0, 1.2, 3.6], [0, 1.8, 4.4], [3.0, 1.2, 3.6], [-1.8, -2.4, 3.8], [1.8, -2.4, 3.8], [0, -4.2, 3.0]]) C(x * 0.9, HY + 4.4, HZ + z * 0.8, x * 1.35, HY + 4.4 + h, HZ + z * 1.2 - 0.8, 1.9, 0.3, MT.hair, { g: 7, k: 0.5 });
        break;
      case 'longo':
        cap(); fringe(3);
        E(0, HY - 3.4, HZ - 2.8, 5.8, 5.4, 2.6, MT.hair, { g: 7, k: 0.8 });
        for (const sd of [1, -1]) E(sd * 5.4, HY - 2.0, HZ + 1.2, 1.5, 4.4, 1.9, MT.hair, { g: 7, k: 0.6 });
        break;
      case 'rabo':
        cap(); fringe(3);
        E(0, HY + 2.6, HZ - 5.4, 1.2, 1.2, 1.0, MT.detail, { g: 7, k: 0.3 });
        C(0, HY + 2.4, HZ - 5.6, 0, HY - 4.4, HZ - 7.4, 2.0, 0.9, MT.hair, { g: 7, k: 0.5 });
        break;
      case 'coque':
        cap(); fringe(3);
        E(0, HY + 6.6, HZ - 2.2, 2.6, 2.4, 2.6, MT.hair, { g: 7, k: 0.5 });
        T(0, HY + 5.4, HZ - 2.0, 1.9, 0.5, MT.detail, { g: 7, rot: [0, 20, 0] });
        break;
      case 'franja':
        E(0, HY + 1.2, HZ - 0.6, 6.4, 5.6, 5.8, MT.hair, { g: 7 });
        E(0, HY + 2.8, HZ + 4.4, 5.2, 1.9, 1.5, MT.hair, { g: 7, k: 0.5 });              // franja reta
        for (const sd of [1, -1]) E(sd * 5.6, HY - 2.2, HZ + 0.8, 1.7, 3.4, 2.4, MT.hair, { g: 7, k: 0.6 });
        break;
      case 'cacheado': {
        // volume redondo de cachos: bolinhas espalhadas numa casca em volta da cabeça (menos no rosto)
        E(0, HY + 2.2, HZ - 1.2, 6.4, 5.6, 5.8, MT.hair, { g: 7 });
        for (let i = 0; i < 16; i++) {
          const th = (i / 16) * Math.PI * 2, el = (i % 4) * 0.42 - 0.2;
          const nx = Math.sin(th) * Math.cos(el), ny = Math.sin(el) + 0.25, nz = Math.cos(th) * Math.cos(el);
          if (nz > 0.55 && ny < 0.5) continue;
          E(nx * 6.4, HY + 2.2 + ny * 5.6, HZ - 1.2 + nz * 5.8, 2.3, 2.3, 2.3, MT.hair, { g: 7, k: 0.7 });
        }
        for (let i = 0; i < 4; i++) E(lerp(-3.3, 3.3, i / 3), HY + 3.0, HZ + 4.1, 1.6, 1.5, 1.4, MT.hair, { g: 7, k: 0.5 });   // cachinhos na testa
        break;
      }
      case 'chiquinhas':
        cap(); fringe(3);
        for (const sd of [1, -1]) {
          E(sd * 5.4, HY + 3.4, HZ - 1.8, 0.9, 0.9, 0.9, MT.detail, { g: 7, k: 0.3 });
          C(sd * 6.0, HY + 3.2, HZ - 2.0, sd * 7.6, HY - 3.2, HZ - 2.6, 2.0, 0.9, MT.hair, { g: 7, k: 0.5 });
        }
        break;
      default: break;   // careca
    }
    // ---- acessório de cabeça ----
    switch (hat) {
      case 'bone':
        E(0, HY + 5.2, HZ - 0.6, 6.0, 2.7, 5.6, MT.hat, { g: 6 });
        E(0, HY + 3.9, HZ + 5.4, 3.8, 0.55, 2.4, MT.hat, { g: 6, k: 0.4 });              // aba
        E(0, HY + 5.6, HZ + 3.9, 1.6, 1.2, 0.8, MT.detail, { g: 6, k: 0.3 });            // emblema
        break;
      case 'gorro':
        E(0, HY + 4.4, HZ - 0.2, 6.6, 3.9, 6.2, MT.hat, { g: 6 });
        T(0, HY + 2.2, HZ, 6.0, 1.05, MT.detail, { g: 6 });                                // barra dobrada
        E(0, HY + 8.6, HZ - 0.6, 1.6, 1.6, 1.6, MT.detail, { g: 6 });                     // pompom
        break;
      case 'faixa':
        T(0, HY + 2.6, HZ, 6.1, 0.8, MT.hat, { g: 6 });
        for (const sd of [1, -1]) C(sd * 0.6, HY + 2.6, HZ - 6.0, sd * 1.8, HY + 0.2, HZ - 7.8, 0.8, 0.3, MT.hat, { g: 6, k: 0.3 });   // pontas do nó
        break;
      case 'chapeu':
        E(0, HY + 3.8, HZ, 9.2, 0.7, 8.8, MT.hat, { g: 6, k: 0.4 });                      // aba larga
        E(0, HY + 5.8, HZ - 0.3, 5.1, 2.8, 4.9, MT.hat, { g: 6 });
        T(0, HY + 4.4, HZ - 0.2, 5.0, 0.6, MT.detail, { g: 6 });                          // fita
        break;
      case 'touca':
        E(0, HY + 5.4, HZ + 0.8, 4.4, 1.9, 3.4, MT.hat, { g: 6, k: 0.5 });
        E(0, HY + 4.6, HZ + 3.6, 3.6, 1.4, 0.8, MT.hat, { g: 6, k: 0.3 });
        break;
      case 'elmo':
        E(0, HY + 2.6, HZ - 0.4, 6.7, 5.1, 6.3, MT.metal, { g: 6 });
        for (let i = 0; i < 4; i++) E(0, HY + 7.6 - i * 0.2, HZ + 2.6 - i * 2.2, 0.8, 1.6, 1.4, MT.hat, { g: 6, k: 0.5 });   // crista
        break;
      case 'laco':
        for (const sd of [1, -1]) E(sd * 2.2, HY + 6.4, HZ - 0.4, 2.1, 1.5, 0.9, MT.hat, { g: 6, k: 0.5, rot: [0, 0, sd * -18] });
        E(0, HY + 6.4, HZ - 0.2, 0.9, 0.9, 0.9, MT.detail, { g: 6, k: 0.3 });
        break;
      // acessórios que só existem como skin (Alfaiate)
      case 'capacete':
        E(0, HY + 3.4, HZ - 0.3, 6.5, 4.4, 6.1, MT.hat, { g: 6 });                         // casco
        E(0, HY + 1.7, HZ + 0.2, 7.1, 0.6, 6.7, MT.hat, { g: 6, k: 0.4 });                 // aba
        E(0, HY + 4.4, HZ + 5.6, 1.6, 1.5, 0.9, MT.metal, { g: 6, k: 0.3 });               // lanterna
        E(0, HY + 4.4, HZ + 6.3, 1.0, 1.0, 0.35, MT.lamp, { g: 6, k: 0 });
        break;
      case 'palha':
        E(0, HY + 3.6, HZ, 10.0, 0.6, 9.6, MT.hat, { g: 6, k: 0.4 });                     // aba bem larga
        E(0, HY + 5.4, HZ - 0.3, 4.8, 2.4, 4.6, MT.hat, { g: 6 });                        // copa
        T(0, HY + 4.3, HZ - 0.2, 4.7, 0.55, MT.detail, { g: 6 });                          // fita
        break;
      case 'capuz':
        E(0, HY + 1.0, HZ - 1.6, 6.9, 6.6, 6.4, MT.hat, { g: 6 });                         // capuz (o rosto fica de fora)
        C(0, HY + 4.6, HZ - 5.2, 0, HY + 2.0, HZ - 8.6, 2.2, 0.4, MT.hat, { g: 6, k: 0.4 });   // ponta caída atrás
        T(0, HY - 4.4, HZ - 0.6, 4.6, 0.9, MT.hat, { g: 6 });                               // gola do capuz
        break;
      // Festival da Pesca (v0.31): chapéu de pescador de aba caída, com a fita e as iscas presas nela
      case 'pescador':
        C(0, HY + 3.6, HZ - 0.3, 0, HY + 6.4, HZ - 0.3, 4.9, 4.2, MT.khaki, { g: 6, k: 0.4 });       // copa (balde)
        E(0, HY + 6.4, HZ - 0.3, 4.2, 0.7, 4.0, MT.khaki, { g: 6, k: 0.3 });                         // tampo
        E(0, HY + 3.3, HZ - 0.3, 7.2, 0.45, 7.0, MT.khaki, { g: 6, k: 0.3 });                        // aba caída
        T(0, HY + 3.0, HZ - 0.3, 6.9, 0.4, MT.khakiDk, { g: 6 });                                     // beirada da aba
        T(0, HY + 4.1, HZ - 0.3, 4.95, 0.5, MT.hat, { g: 6 });                                        // fita (cor do acessório)
        E(4.4, HY + 4.4, HZ + 1.8, 0.65, 0.65, 0.65, MT.red, { g: 6, k: 0 });                       // boia vermelha e branca
        E(4.4, HY + 3.8, HZ + 1.8, 0.55, 0.45, 0.55, MT.white, { g: 6, k: 0 });
        C(-4.3, HY + 4.6, HZ + 2.0, -4.7, HY + 3.4, HZ + 2.5, 0.42, 0.18, MT.gold, { g: 6, k: 0 });   // isca dourada
        break;
      case 'coroa':
        T(0, HY + 5.4, HZ - 0.5, 4.2, 0.8, MT.gold, { g: 6 });                             // aro
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * Math.PI * 2;
          C(Math.sin(a) * 4.1, HY + 5.6, HZ - 0.5 + Math.cos(a) * 4.1, Math.sin(a) * 3.8, HY + 8.0, HZ - 0.5 + Math.cos(a) * 3.8, 0.95, 0.2, MT.gold, { g: 6, k: 0.3 });   // pontas
        }
        E(0, HY + 5.5, HZ + 3.7, 0.75, 0.75, 0.4, MT.hat, { g: 6, k: 0 });                 // pedra (cor do acessório)
        break;
      default: break;
    }
    // ---- rosto (decalques) ----
    const iris = irisOf(look);
    const blink = base === 'blink';
    const eyeRows = blink ? ['KK'] : ['KK', 'KW', 'KI'];
    const eyeSide = blink ? ['K'] : ['K', 'W', 'I'];
    for (const sd of [1, -1]) {
      const p = onHead(sd * 2.3, HY - 0.8);
      decal(p, (side) => (side ? pat(eyeSide, { K, W, I: iris }) : pat(sd > 0 ? eyeRows : mirror(eyeRows), { K, W, I: iris })));
    }
    decal(onHead(0, HY - 3.1), () => pat(['MM'], { M }), 0.55);                                     // boca
    for (const sd of [1, -1]) decal(onHead(sd * 3.8, HY - 2.3), () => pat(['PP'], { P }), 0.45);   // bochechas
    if (hat === 'oculos') {
      const hc = pick('hatColor', look), [fr, fg, fb] = hslToRgb(hc[0], clamp(hc[1], 0.2, 0.8), clamp(hc[2], 0.35, 0.6));
      const F = px(fr, fg, fb);
      for (const sd of [1, -1]) decal(onHead(sd * 2.3, HY - 0.6), (side) => pat(side ? ['FF', 'F.', 'F.', 'F.', 'FF'] : ['FFFF', 'F..F', 'F..F', 'F..F', 'FFFF'], { F }));
    }
    if (hat === 'touca') decal({ x: 0, y: HY + 4.7, z: HZ + 4.5, nx: 0, ny: 0.15, nz: 0.99 }, () => pat(['.R.', 'RRR', '.R.'], { R }), 0.4);
    // lineDepth baixo: contorno interno entre braço/perna e o que está atrás (as partes ficam individuais)
    return { prims, mats: materials(look, PO.tier), decals, lineDepth: 1.3 };
  }

  function render(look, yaw, pose, depth) {
    const o = { pitch: PITCH, depth: !!depth };
    if (SQUASH[pose]) { o.sx = SQUASH[pose][0]; o.sy = SQUASH[pose][1]; }
    try { return Forge.render(build(look, pose), yaw, o); }
    catch (e) { console.error('Falha ao desenhar personagem', e); return { buf: new Uint32Array(1), dep: new Float32Array(1).fill(Infinity), w: 1, h: 1, ax: 0, ay: 0, top: 0, bottom: 0, left: 0, right: 0 }; }
  }
  // ponta da ferramenta na tela (relativa à âncora do quadro): onde sai a linha da vara de pesca
  function tipOf(dir, pose) {
    const PO = parsePose(pose);
    const tp = PO.tool && toolTip(PO.tool, PO.phase, PO.left, PO.ride);
    if (!tp) return null;
    const q = Forge.depthOf(tp[0], tp[1], tp[2], YAW[dir] != null ? YAW[dir] : 0, PITCH);
    return [Math.round(q.sx), Math.round(q.sy)];
  }
  const pack = (r) => ({ canvas: Forge.toCanvas(r), w: r.w, h: r.h, ax: r.ax, ay: r.ay, top: r.top, bottom: r.bottom });

  function frame(look, dir = 's', pose = 'idle') {
    const k = key(look) + '|' + dir + '|' + pose;
    let f = cache.get(k);
    if (f) return f;
    f = pack(render(look, YAW[dir] != null ? YAW[dir] : 0, pose));
    cache.set(k, f);
    if (cache.size > 1500) cache.delete(cache.keys().next().value);
    return f;
  }
  // ângulo livre (treinadores na arena de batalha)
  function frameYaw(look, yaw) {
    const k = key(look) + '|yaw' + yaw;
    let f = cache.get(k);
    if (f) return f;
    f = pack(render(look, yaw, 'idle'));
    cache.set(k, f);
    return f;
  }
  // quadro cru com a profundidade de cada pixel (treinador montado: js/models/mounts.js junta com a montaria)
  const rawCache = new Map();
  function raw(look, dir = 's', pose = 'ride') {
    const k = key(look) + '|' + dir + '|' + pose;
    let f = rawCache.get(k);
    if (f) return f;
    f = render(look, YAW[dir] != null ? YAW[dir] : 0, pose, true);
    f.key = k;
    rawCache.set(k, f);
    if (rawCache.size > 600) rawCache.delete(rawCache.keys().next().value);
    return f;
  }
  const hasRaw = (look, dir, pose) => rawCache.has(key(look) + '|' + dir + '|' + pose);
  // quadro pronto ou o parado da mesma direção (o resto é feito aos poucos)
  const queue = [];
  function get(look, dir, pose) {
    const k = key(look) + '|' + dir + '|' + pose;
    const f = cache.get(k);
    if (f) return f;
    if (pose !== 'idle' && !queue.some((q) => q.k === k)) queue.push({ k, look, dir, pose });
    return frame(look, dir, 'idle');
  }
  // cru (com profundidade) pronto ou o parado montado da mesma direção
  function getRaw(look, dir, pose) {
    const k = key(look) + '|' + dir + '|' + pose;
    const f = rawCache.get(k);
    if (f) return f;
    if (!queue.some((q) => q.k === k)) queue.push({ k, look, dir, pose, raw: true });
    return raw(look, dir, 'ride');
  }
  function pump(ms) {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < ms) {
      const q = queue.shift();
      if (q.raw) { if (!rawCache.has(q.k)) raw(q.look, q.dir, q.pose); }
      else if (!cache.has(q.k)) frame(q.look, q.dir, q.pose);
    }
    return queue.length;
  }
  // pose de quem está parado: respira devagar e pisca de vez em quando (fase própria por personagem)
  function idlePose(t, phase) {
    const s = t / 1000 + (phase || 0);
    if (s % 3.7 < 0.13) return 'blink';
    return s % 1.6 < 0.8 ? 'idle' : 'breath';
  }
  // direção pela diferença de posição (tela: y para baixo = sul)
  function dirOf(dx, dy) {
    if (!dx && !dy) return null;
    const a = Math.atan2(dy, dx) * 180 / Math.PI;     // 0 = leste, 90 = sul
    const idx = ((Math.round(a / 45) % 8) + 8) % 8;
    return ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'][idx];
  }
  // retrato para a interface (canvas ampliado); bust = só cabeça e ombros (conversas)
  function portrait(look, scale = 3, dir = 's', bust = false) {
    const f = frame(look, dir, 'idle');
    const y0 = bust ? Math.max(0, f.top - 1) : 0;
    const y1 = bust ? clamp(Math.round(f.ay - 9), y0 + 1, f.h) : f.h;
    const c = document.createElement('canvas');
    c.width = f.w * scale; c.height = (y1 - y0) * scale;
    c.className = 'avatar-portrait';
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(f.canvas, 0, y0, f.w, y1 - y0, 0, 0, f.w * scale, (y1 - y0) * scale);
    return c;
  }
  return { build, frame, frameYaw, get, raw, getRaw, hasRaw, pump, idlePose, dirOf, portrait, tipOf, toolTip, toolPose, DIRS, POSES, YAW, PITCH, TOOL_METAL, TOOL_LEN };
})();
