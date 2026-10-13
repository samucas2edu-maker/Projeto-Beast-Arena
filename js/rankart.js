'use strict';
// =============================================================
// Emblemas dos ranques (v0.50, só na tela): pixel art de 32x32 montada aqui, ampliada por número inteiro.
// Um escudo com o símbolo do ranque e, subindo, os enfeites: a pata (Bronze, Prata e Ouro), asas que crescem a cada
// ranque (da Prata ao Guardião), louros (Ouro, Platina e Diamante), a joia (Platina), o diamante (Diamante), o elmo
// (Guardião), a coroa e a borda dourada (Mestre) e, na Besta, o crânio de chifres com olhos em brasa no meio das
// chamas. 'colocacao' (o escudo vazio com "?") é o de quem está nas partidas de colocação e 'gladiador' (as espadas
// cruzadas), o do Gladiador da Arena. O Coliseu usa os mesmos (Bronze, Prata, Ouro, Diamante e Mestre).
// grid(id) devolve os pixels (o teste confere), emblem(id, px) o canvas.
// =============================================================

const RankArt = (() => {
  const N = 32;
  const TIERS = ['bronze', 'prata', 'ouro', 'platina', 'diamante', 'guardiao', 'mestre', 'besta'];
  const OUT = '#100a08';   // contorno
  // b: o escudo, l: o claro, d: o escuro, f: o campo de dentro, s: o símbolo; wing: o tamanho das asas (0 = sem)
  const SPEC = {
    bronze:   { b: '#b06a34', l: '#e4a066', d: '#6e3e1a', f: '#4a2812', s: '#f0c08a', sym: 'paw', wing: 0 },
    prata:    { b: '#9aa8b4', l: '#eef4fa', d: '#5a6874', f: '#2e3844', s: '#f4f8fc', sym: 'paw', wing: 1 },
    ouro:     { b: '#e0a828', l: '#fff0a0', d: '#9a6a10', f: '#5a3c06', s: '#fff6c8', sym: 'paw', wing: 1, laurel: true },
    platina:  { b: '#3cc0b0', l: '#c8fff4', d: '#1e7a70', f: '#0e3c38', s: '#e8fffb', sym: 'gem', wing: 2, laurel: true },
    diamante: { b: '#3a8ef0', l: '#c8ecff', d: '#1e4aa8', f: '#0e2258', s: '#f0fbff', sym: 'diamond', wing: 3, laurel: true },
    guardiao: { b: '#8a4ad0', l: '#dcc0ff', d: '#4a2280', f: '#220c40', s: '#f4ecff', sym: 'helm', wing: 4 },
    mestre:   { b: '#3a2a70', l: '#8a78d0', d: '#1e143c', f: '#120a26', s: '#d8b8ff', sym: 'gem', wing: 4, crown: true, trim: '#ffcc4d', wingGold: true },
    besta:    { b: '#3a1418', l: '#a8323a', d: '#1a080a', f: '#0c0304', s: '#e8dcc0', sym: 'skull', horns: true, flames: true },
    colocacao: { b: '#6a7480', l: '#b8c2cc', d: '#3a424c', f: '#232a32', s: '#d8e0e8', sym: 'question', wing: 0 },
    gladiador: { b: '#8a6a4a', l: '#d8b890', d: '#4a3420', f: '#2a1c10', s: '#e8eef4', sym: 'swords', wing: 0 },
  };
  const GOLD = { l: '#fff0a0', b: '#ffcc4d', d: '#b08010' };

  // ---------------- a grade de pixels ----------------
  const make = () => new Array(N * N).fill(null);
  const put = (G, x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N && c) G[y * N + x] = c; };
  const at = (G, x, y) => (x >= 0 && y >= 0 && x < N && y < N ? G[y * N + x] : null);
  const sym = (G, x, y, c) => { put(G, x, y, c); put(G, N - 1 - x, y, c); };   // espelhado no meio (entre 15 e 16)
  const row = (G, y, x0, x1, c) => { for (let x = x0; x <= x1; x++) put(G, x, y, c); };

  // o escudo: meia-largura por linha (centro em 15,5)
  const SH0 = 7, SH1 = 27;
  const shieldHw = (y) => (y < SH0 || y > SH1 ? -1 : y === SH0 ? 7.5 : y <= 17 ? 8.5 : 8.5 - (y - 17) * 0.8);
  const inShield = (x, y, inset = 0) => { const hw = shieldHw(y) - inset; return hw >= 0.5 && Math.abs(x - 15.5) <= hw && (inset === 0 || (y >= SH0 + inset && shieldHw(y - inset) >= 0)); };

  function shield(G, S) {
    for (let y = SH0; y <= SH1; y++) {
      for (let x = 0; x < N; x++) {
        if (!inShield(x, y)) continue;
        const edge = !inShield(x - 1, y) || !inShield(x + 1, y) || !inShield(x, y - 1) || !inShield(x, y + 1);
        const inner = inShield(x, y, 2);
        let c;
        if (edge) c = S.trim ? (x < 16 && y < 18 ? GOLD.l : GOLD.d) : (x < 16 || y === SH0 ? S.l : S.d);
        else if (inner) c = y < 11 ? S.d : S.f;
        else c = S.trim && !inShield(x, y, 1) ? GOLD.b : (x < 16 ? S.b : S.d);
        put(G, x, y, c);
      }
    }
    // brilho no canto de cima
    put(G, 9, 9, S.l); put(G, 10, 9, S.l); put(G, 9, 10, S.l);
  }
  // linha de pixels (Bresenham)
  function line(G, x0, y0, x1, y1, c, mirror) {
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, x = x0, y = y0;
    for (;;) {
      if (!at(G, x, y)) (mirror ? sym : put)(G, x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    }
  }
  // asas abertas dos dois lados do escudo: penas em leque, as de cima mais longas e erguidas
  function wings(G, S) {
    const w = S.wing;
    if (!w) return;
    const main = S.wingGold ? GOLD.b : S.l, shade = S.wingGold ? GOLD.d : S.b, tip = S.wingGold ? GOLD.l : '#ffffff';
    const n = 2 + w;
    for (let i = n - 1; i >= 0; i--) {
      const y = 11 + i * 2 - (w > 2 ? 1 : 0);
      const len = 3 + w - Math.floor(i * 0.7);
      const rise = Math.max(-1, Math.round(len * 0.55) - i);
      const x1 = 7 - len, y1 = y - rise;
      line(G, 7, y, x1, y1, i === 0 ? main : shade, true);
      line(G, 7, y + 1, x1 + 1, y1 + 1, i % 2 ? main : shade, true);
      sym(G, x1, y1, tip);
    }
  }
  function laurel(G) {
    const pts = [[6, 19], [6, 21], [7, 23], [8, 25], [10, 27], [12, 28]];
    for (const [x, y] of pts) {
      sym(G, x, y, GOLD.d);
      sym(G, x - 1, y - 1, GOLD.b); sym(G, x - 1, y, GOLD.l);
      sym(G, x + 1, y + 1, GOLD.b);
    }
  }
  function crown(G) {
    row(G, 5, 10, 21, GOLD.b); row(G, 6, 10, 21, GOLD.d);
    for (const x of [10, 13, 15]) { sym(G, x, 4, GOLD.b); sym(G, x, 3, GOLD.l); }
    sym(G, 15, 2, GOLD.l); sym(G, 10, 2, GOLD.l);
    sym(G, 12, 5, '#ff4a5a'); sym(G, 15, 5, '#7ee0ff');
  }
  // chifres curvos, grossos na base e finos na ponta
  function horns(G) {
    const pts = [[9, 8], [8, 7], [7, 6], [6, 5], [5, 4], [4, 3], [4, 2], [3, 1], [3, 0]];
    pts.forEach(([x, y], i) => {
      sym(G, x, y, i % 3 === 2 ? '#a89878' : '#e8dcc0');
      if (i < 6) sym(G, x + 1, y, '#a89878');
      if (i < 3) sym(G, x + 2, y, '#7a6a50');
    });
  }
  function flames(G) {
    const cols = ['#e0303a', '#ff7a1a', '#ffd43b'];
    // línguas de fogo atrás do escudo (dos lados e embaixo)
    const tongues = [[3, 12, 6], [2, 16, 7], [3, 20, 6], [5, 24, 5], [8, 27, 4], [11, 29, 3]];
    for (const [x, y, h] of tongues) {
      for (let k = 0; k < h; k++) {
        const c = cols[Math.min(2, Math.floor(k / 2))];
        sym(G, x + (k > h - 2 ? 1 : 0), y - k, c);
        if (k < h - 2) sym(G, x + 1, y - k, cols[Math.min(2, Math.floor(k / 2) + 1)]);
      }
    }
  }
  // o símbolo no meio do escudo
  function symbol(G, S) {
    const c = S.s, sh = S.b;
    if (S.sym === 'paw') {
      row(G, 18, 14, 17, c); row(G, 19, 13, 18, c); row(G, 20, 12, 19, c); row(G, 21, 12, 19, c); row(G, 22, 13, 18, sh);
      for (const [x, y] of [[11, 15], [13, 13], [17, 13], [19, 15]]) { put(G, x, y, c); put(G, x + 1, y, c); put(G, x, y + 1, c); put(G, x + 1, y + 1, c); put(G, x, y + 2, sh); put(G, x + 1, y + 2, sh); }
    } else if (S.sym === 'gem') {
      const hw = [0.5, 1.5, 2.5, 3.5, 4.5, 4.5, 3.5, 2.5, 1.5, 0.5];
      hw.forEach((h, k) => { for (let x = 0; x < N; x++) if (Math.abs(x - 15.5) <= h) put(G, x, 13 + k, x < 16 ? (k < 5 ? '#ffffff' : c) : (k < 5 ? c : sh)); });
      put(G, 14, 15, '#ffffff');
    } else if (S.sym === 'diamond') {
      row(G, 13, 12, 19, c); row(G, 14, 11, 20, '#ffffff'); row(G, 15, 10, 21, c);
      for (let k = 0; k < 7; k++) for (let x = 11 + k; x <= 20 - k; x++) put(G, x, 16 + k, x < 16 ? c : sh);
      put(G, 13, 14, S.b); put(G, 18, 14, S.b); row(G, 15, 13, 13, '#ffffff');
    } else if (S.sym === 'helm') {
      // o elmo do guardião, de frente: penacho, cúpula, a fresta da viseira e o queixo
      row(G, 9, 15, 16, '#ff6a7a'); row(G, 10, 14, 17, '#ff4a5a'); row(G, 11, 14, 17, '#c0283a');
      row(G, 12, 13, 18, '#ffffff');
      for (let y = 13; y <= 15; y++) row(G, y, 12, 19, c);
      row(G, 16, 12, 19, S.f); put(G, 15, 16, c); put(G, 16, 16, c);
      row(G, 17, 12, 19, c); row(G, 18, 12, 19, sh); put(G, 13, 18, S.f); put(G, 18, 18, S.f);
      row(G, 19, 13, 18, sh); row(G, 20, 14, 17, sh);
      for (let y = 12; y <= 20; y++) if (y !== 16) put(G, 15, y, y < 16 ? '#ffffff' : c);
    } else if (S.sym === 'skull') {
      for (let y = 12; y <= 17; y++) row(G, y, y === 12 ? 13 : 11, y === 12 ? 18 : 20, c);
      row(G, 18, 12, 19, c); row(G, 19, 13, 18, '#a89878');
      for (const x of [12, 18]) { put(G, x, 15, '#ff3a1a'); put(G, x + 1, 15, '#ff3a1a'); put(G, x, 16, '#ff7a1a'); put(G, x + 1, 16, '#ffd43b'); }
      put(G, 15, 17, S.f); put(G, 16, 17, S.f);
      for (const x of [13, 15, 16, 18]) { put(G, x, 20, c); put(G, x, 21, x === 13 || x === 18 ? c : null); }
      row(G, 20, 14, 14, S.f); row(G, 20, 17, 17, S.f);
    } else if (S.sym === 'question') {
      row(G, 12, 14, 17, c); put(G, 13, 13, c); put(G, 18, 13, c); put(G, 18, 14, c); put(G, 17, 15, c); put(G, 16, 16, c); put(G, 15, 17, c); put(G, 15, 18, c);
      put(G, 15, 20, c); put(G, 16, 20, c); put(G, 15, 21, sh); put(G, 16, 21, sh);
    } else if (S.sym === 'swords') {
      for (let k = 0; k < 9; k++) { put(G, 11 + k, 12 + k, c); put(G, 20 - k, 12 + k, c); }
      for (const [x, y] of [[12, 19], [11, 20], [19, 19], [20, 20]]) put(G, x, y, '#ffcc4d');
      put(G, 10, 22, '#8a5a2a'); put(G, 21, 22, '#8a5a2a');
    }
  }
  // contorno escuro em volta de tudo (4 vizinhos)
  function outline(G) {
    const add = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (at(G, x, y)) continue;
      if (at(G, x - 1, y) || at(G, x + 1, y) || at(G, x, y - 1) || at(G, x, y + 1)) add.push([x, y]);
    }
    for (const [x, y] of add) put(G, x, y, OUT);
  }

  const grids = new Map();
  function grid(id) {
    const key = Object.prototype.hasOwnProperty.call(SPEC, id) ? id : 'colocacao';
    if (grids.has(key)) return grids.get(key);
    const S = SPEC[key], G = make();
    if (S.flames) flames(G);
    shield(G, S);
    wings(G, S);
    if (S.laurel) laurel(G);
    if (S.crown) crown(G);
    if (S.horns) horns(G);
    symbol(G, S);
    outline(G);
    grids.set(key, G);
    return G;
  }
  // o emblema num canvas de px (ampliação inteira: o maior múltiplo de 32 que cabe; px mínimo 32)
  const base = new Map();
  function baseCanvas(id) {
    if (base.has(id)) return base.get(id);
    const G = grid(id), cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const g = cv.getContext('2d');
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = G[y * N + x]; if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); } }
    base.set(id, cv);
    return cv;
  }
  function emblem(id, px) {
    const k = Math.max(1, Math.floor((px || N) / N));
    const cv = document.createElement('canvas');
    cv.width = cv.height = N * k;
    cv.className = 'rank-emblem';
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(baseCanvas(id), 0, 0, N * k, N * k);
    return cv;
  }
  // as cores de cada ranque (a tela usa no texto e nas barras)
  const color = (id) => (SPEC[id] ? (SPEC[id].trim || SPEC[id].l) : SPEC.colocacao.l);
  return { N, TIERS, SPEC, grid, emblem, color };
})();
