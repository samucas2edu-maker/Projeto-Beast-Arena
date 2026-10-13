'use strict';
// =============================================================
// Tela inicial (v0.41, pedido do dono do jogo: "uma tela inicial melhor"; só na tela, nada aqui decide coisa alguma).
// Uma cena de pixel art que cobre a tela inteira, ampliada por número inteiro: o amanhecer (o céu em faixas
// pontilhadas, as últimas estrelas, nuvens, pássaros e estrelas cadentes), o sol nascendo atrás do Coliseu (a Beast
// Arena, com a luz passando pelos arcos, bandeiras e tochas), montanhas com neve, morros de pinheiros e, no penhasco
// da frente, monstros de verdade, animados como no mapa: a vitrine que o servidor gera (Net.showcase) ou, para quem já
// joga, a equipe dele com o próprio personagem no meio. Vaga-lumes e pétalas por cima.
// O que fica parado é desenhado uma vez por tamanho, em duas camadas (o céu atrás; montanhas, Coliseu, morros e
// penhasco na frente), e a cada quadro só o que mexe, entre elas e por cima. O logotipo tem letras próprias (grossas,
// com contorno, degradê dourado e um brilho que passa), numa linha (tela larga) ou em duas (celular em pé).
// Screens.title (js/game.js) monta a página; TitleArt.mount anima a cena e o logotipo enquanto a tela existir.
// =============================================================

const TitleArt = (() => {
  const P = (ctx, c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  // ruído fixo (a paisagem é sempre a mesma para o mesmo tamanho; só o que mexe é sorteado)
  const rnd = (i, s) => {
    let h = Math.imul((i | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(((s | 0) + 0x27d4eb2f) | 0, 0xc2b2ae35);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  };
  const noise = (x, s) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f), a = rnd(i, s); return a + (rnd(i + 1, s) - a) * u; };
  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mk = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, w); c.height = Math.max(1, h);
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    return { c, x };
  };
  // pontilhado ordenado (Bayer 4x4): a passagem de uma cor para a outra, sem degradê liso
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const dith = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

  // ---------------- cores ----------------
  // o céu do alto ao horizonte: a noite indo embora e o amanhecer subindo
  const SKY = ['#0a0f2e', '#0f143b', '#171a4a', '#211f58', '#2f2563', '#432b6b', '#5a3270', '#763970', '#943f6d',
    '#b24a67', '#cc5c5f', '#e17457', '#f08f52', '#f9ab57', '#ffc56a'].map(rgb);
  const GLOW = rgb('#ffd890');
  const C = {
    sun: '#fff3c4', sunRim: '#ffd77a',
    farMt: '#46316f', farRim: '#7b4f8c', snow: '#f6dcea', snowDk: '#b996cb',
    nearMt: '#2e2557', nearRim: '#5b3f79',
    hill: '#2a2a50', hillRim: '#4c3d6c',
    wall: '#3a2b4f', wallDk: '#2a1f3c', wallRim: '#8c5a76', cornice: '#5e4872', corniceDk: '#221933',
    seat: '#2a1f39', seatLn: '#3b2d4c', backRim: '#ef9f72', backWall: '#4a3458',
    arch: ['#fff0b4', '#ffd27e', '#f4a865', '#d27a5c', '#93506a'],
    gate: '#ffe3a0', bars: '#6a3826', pole: '#24192f',
    flags: ['#e2483f', '#43d6d0', '#ffcc4d'],
    pineFar: '#20304a', pineFarRim: '#2f4562', pineNear: '#152331', pineNearRim: '#24394c',
    grassLit: '#b5e07c', grass: '#62a04c', grassMid: '#45813f', grassDk: '#2e5c33',
    rock: ['#4b3d54', '#40344a', '#362b40', '#2b2234', '#211a29', '#17121d'], rockHi: '#5d4d66', root: '#2b4a2f',
    flowers: ['#ffd1e0', '#fff1a0', '#a8dcff', '#ffffff'],
    fly: '#fff3a0', petal: ['#ffc4d6', '#ff9fbb'], bird: '#1b1431',
  };

  // ---------------- o logotipo ----------------
  // letras próprias, 10 pixels de altura e traço de 2 (o E tem 7 de largura; as outras, 8)
  const GLYPHS = {
    B: ['#######.', '########', '##....##', '##...##.', '######..', '#######.', '##....##', '##....##', '########', '#######.'],
    E: ['#######', '#######', '##.....', '##.....', '######.', '######.', '##.....', '##.....', '#######', '#######'],
    A: ['...##...', '..####..', '.##..##.', '##....##', '##....##', '########', '########', '##....##', '##....##', '##....##'],
    S: ['.######.', '########', '##......', '##......', '#######.', '.#######', '......##', '......##', '########', '.######.'],
    T: ['########', '########', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...', '...##...'],
    R: ['#######.', '########', '##....##', '##....##', '########', '#######.', '##..###.', '##...###', '##....##', '##....##'],
    N: ['##....##', '###...##', '####..##', '##.##.##', '##.##.##', '##..####', '##..####', '##...###', '##....##', '##....##'],
  };
  const GH = 10, GAP = 2, SPACE = 5, LINE_GAP = 4, PAD = 3;
  // degradê do dourado, linha a linha da letra (de cima para baixo)
  const FILL = ['#fff6c8', '#ffec90', '#ffdf62', '#ffd244', '#ffc432', '#ffb128', '#fb9d20', '#f2881b', '#e47417', '#d66215'];
  const LOGO = { hi: '#fffbe8', lo: '#b4470f', line: '#2a1205', outer: '#5c170d', shadow: 'rgba(6,3,12,0.62)' };
  // percorre o texto: cada letra com a sua posição (a mesma conta mede e desenha)
  const walkText = (t, fn) => {
    let x = 0;
    for (const ch of t) {
      if (ch === ' ') { x += SPACE + GAP; continue; }
      const g = GLYPHS[ch];
      if (!g) continue;
      if (fn) fn(g, x);
      x += g[0].length + GAP;
    }
    return x - GAP;
  };
  // monta o logotipo parado: { c (canvas), w, h, fill: [[x, y], ...] (para o brilho), edge: [[x, y], ...] (para as faíscas) }
  function buildLogo(lines) {
    const lw = Math.max(...lines.map((t) => walkText(t)));
    const w = lw + PAD * 2, h = lines.length * GH + (lines.length - 1) * LINE_GAP + PAD * 2 + 1;
    const m = new Uint8Array(w * h);
    lines.forEach((t, li) => {
      const x0 = PAD + Math.floor((lw - walkText(t)) / 2), y0 = PAD + li * (GH + LINE_GAP);
      walkText(t, (g, x) => {
        for (let r = 0; r < GH; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c] === '#') m[(y0 + r) * w + x0 + x + c] = 1;
      });
    });
    const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? m[y * w + x] : 0);
    // contorno: 1 pixel escuro em volta (8 vizinhos) e mais um, vinho, por fora (4 vizinhos)
    const ring = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (at(x, y)) continue;
      for (let dy = -1; dy <= 1 && !ring[y * w + x]; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy)) { ring[y * w + x] = 1; break; }
    }
    const outer = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (at(x, y) || ring[y * w + x]) continue;
      const near = (xx, yy) => xx >= 0 && yy >= 0 && xx < w && yy < h && ring[yy * w + xx];
      if (near(x - 1, y) || near(x + 1, y) || near(x, y - 1) || near(x, y + 1)) outer[y * w + x] = 1;
    }
    const { c, x: ctx } = mk(w, h + 2);
    // sombra (o contorno de fora, 2 pixels para baixo)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) || ring[y * w + x] || outer[y * w + x]) P(ctx, LOGO.shadow, x, y + 2);
    const fill = [], edge = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (outer[k]) P(ctx, LOGO.outer, x, y);
      else if (ring[k]) P(ctx, LOGO.line, x, y);
      else if (m[k]) {
        const row = ((y - PAD) % (GH + LINE_GAP) + GH + LINE_GAP) % (GH + LINE_GAP);
        let col = FILL[Math.min(GH - 1, row)];
        if (!at(x, y - 1)) col = LOGO.hi;           // chanfro de cima, aceso
        else if (!at(x, y + 1)) col = LOGO.lo;      // chanfro de baixo, na sombra
        P(ctx, col, x, y);
        fill.push([x, y]);
        if (!at(x, y - 1) || !at(x - 1, y) || !at(x + 1, y)) edge.push([x, y]);
      }
    }
    return { c, w, h: h + 2, fill, edge };
  }

  // ---------------- a cena: medidas ----------------
  // vw/vh: a tela em px; st: o palco (onde os monstros ficam de pé), em px da tela: { x0, x1, y, top }
  function plan(vw, vh, st) {
    const s = Math.max(2, Math.min(6, Math.floor(Math.min(vw, vh * 1.2) / 220)));
    const W = Math.ceil(vw / s), H = Math.ceil(vh / s);
    const gy = Math.max(Math.round(H * 0.3), Math.min(H - 8, Math.round(st.y / s)));
    const top = Math.round(st.top / s);   // o pé do logotipo
    const x0 = Math.max(0, Math.min(W - 40, Math.round(st.x0 / s))), x1 = Math.max(x0 + 40, Math.min(W, Math.round(st.x1 / s)));
    const cx = Math.round((x0 + x1) / 2);
    // o Coliseu fica num morro do vale, logo acima da cabeça dos monstros (que ficam de pé no penhasco), no maior
    // tamanho que cabe entre eles e o logotipo; o horizonte passa um pouco acima do pé dele
    const by = gy - 40;
    const cw = Math.max(40, Math.min(116, Math.round((x1 - x0) * 0.4), Math.round((by - top - 6) / 0.42)));
    const ch = Math.round(cw * 0.42);
    const hz = by - Math.max(4, Math.round(ch * 0.2));
    const sunR = Math.max(9, Math.round(cw * 0.17));
    return { s, W, H, gy, x0, x1, cx, cw, ch, by, hz, sun: { x: Math.round(cx + cw * 0.28), y: hz - Math.round(sunR * 0.35), r: sunR }, glowR: Math.max(W, H) * 0.62 };
  }

  // ---------------- a cena: o fundo (céu, brilho e sol) ----------------
  function buildBack(L) {
    const { c, x } = mk(L.W, L.H);
    const rows = Math.min(L.H, L.hz + 4);
    const img = x.createImageData(L.W, rows), d = img.data, n = SKY.length;
    for (let y = 0; y < rows; y++) {
      const f = Math.pow(Math.min(1, y / (L.hz + 1)), 1.3) * (n - 1), i0 = Math.min(n - 1, Math.floor(f)), fr = f - i0;
      for (let xx = 0; xx < L.W; xx++) {
        const th = dith(xx, y);
        const col = SKY[fr > th ? Math.min(n - 1, i0 + 1) : i0];
        // o brilho do sol: 5 degraus pontilhados em volta dele
        const dx = (xx - L.sun.x) / L.glowR, dy = (y - L.sun.y) / (L.glowR * 0.62);
        const g = 1 - Math.sqrt(dx * dx + dy * dy);
        const a = g > 0 ? Math.min(5, Math.floor(g * g * 6 + th)) * 0.1 : 0;
        const k = (y * L.W + xx) * 4;
        d[k] = col[0] + (GLOW[0] - col[0]) * a; d[k + 1] = col[1] + (GLOW[1] - col[1]) * a; d[k + 2] = col[2] + (GLOW[2] - col[2]) * a; d[k + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    // o sol nascendo (metade dele ainda atrás das montanhas)
    disc(x, L.sun.x, L.sun.y, L.sun.r + 2, 'rgba(255,224,150,0.35)');
    disc(x, L.sun.x, L.sun.y, L.sun.r, C.sunRim);
    disc(x, L.sun.x, L.sun.y, L.sun.r - 2, C.sun);
    return c;
  }
  function disc(ctx, cx, cy, r, col) {
    ctx.fillStyle = col;
    for (let y = -r; y <= r; y++) {
      const hw = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)));
      ctx.fillRect(cx - hw, cy + y, hw * 2 + 1, 1);
    }
  }

  // ---------------- a cena: a frente (montanhas, Coliseu, morros e penhasco) ----------------
  // cordilheira: cristas pontudas (ruído "dobrado"), a encosta virada para o sol mais clara e neve nos picos
  function ridge(ctx, L, o) {
    const ys = [];
    for (let xx = 0; xx <= L.W; xx++) {
      const u = xx / o.scale;
      const v = (1 - Math.abs(noise(u, o.seed) * 2 - 1)) * 0.78 + noise(u * 3.3, o.seed + 9) * 0.22;
      ys.push(Math.round(o.base - o.amp * v));
    }
    const snowAt = o.base - o.amp * 0.66;
    for (let xx = 0; xx < L.W; xx++) {
      const top = ys[xx];
      P(ctx, o.col, xx, top, 1, o.base - top + 2);
      const lit = xx < L.sun.x ? ys[xx + 1] > top : xx > 0 && ys[xx - 1] > top;
      if (lit) P(ctx, o.rim, xx, top, 1, 2 + (rnd(xx, o.seed + 3) < 0.4 ? 1 : 0));
      if (o.snow && top < snowAt) {
        const sh = Math.round((snowAt - top) * 0.7) + 1 + (rnd(xx, o.seed + 5) < 0.35 ? 1 : 0);
        P(ctx, lit ? C.snow : C.snowDk, xx, top, 1, sh);
      }
    }
  }
  // pinheiros: um triângulo em camadas, com a luz do sol na beira de um lado
  function pine(ctx, x, base, h, col, rim, litRight) {
    for (let r = 0; r < h; r++) {
      const tier = r % 4;
      const hw = Math.floor(r * 0.42) - (tier === 0 && r > 3 ? 1 : 0);
      P(ctx, col, x - hw, base - h + r, hw * 2 + 1, 1);
      if (hw > 0 && rim) P(ctx, rim, litRight ? x + hw : x - hw, base - h + r, 1, 1);
    }
    P(ctx, col, x, base, 1, 2);
  }
  function pines(ctx, L, o) {
    let xx = -3;
    let i = 0;
    while (xx < L.W + 3) {
      const r = rnd(i++, o.seed);
      const mid = Math.abs(xx - L.cx) < L.cw * 0.62;   // na frente do Coliseu, os pinheiros ficam baixos
      const hMax = mid ? o.hMid : o.hMax;
      const h = Math.max(4, Math.round(o.hMin + (hMax - o.hMin) * r));
      if (!(mid && o.skipMid)) pine(ctx, xx, o.base + Math.round(rnd(i, o.seed + 1) * 2), h, o.col, o.rim, xx < L.sun.x);
      xx += Math.max(2, Math.round(h * 0.5 + rnd(i, o.seed + 2) * 3));
    }
  }
  // o Coliseu: um tambor visto um pouco de cima (a borda de trás e as arquibancadas aparecem por cima da da frente),
  // três andares de arcos com a luz do sol passando por eles (mais forte perto do sol), o portão com grade e tochas
  function coliseum(ctx, L) {
    const R = L.cw / 2, cx = L.cx, by = L.by, ch = L.ch;
    const k = Math.max(2, Math.round(L.cw * 0.045));
    const t0 = Math.round(ch * 0.38), t1 = Math.round(ch * 0.33);
    const e = (u) => Math.sqrt(Math.max(0, 1 - u * u));
    L.flags = []; L.torches = [];
    // o morro embaixo dele: um pouco mais claro que o vale em volta, com a beira acesa só no alto
    const hw = Math.round(L.cw * 0.8);
    for (let xx = cx - hw; xx <= cx + hw; xx++) {
      const u = Math.abs(xx - cx) / hw;
      const top = Math.round(by + 1 - e(Math.min(1, u)) * 2 + u * u * 7);
      for (let y = top; y < L.gy + 2; y++) P(ctx, valCol(L, xx, y, 1), xx, y);
      if (u < 0.75) P(ctx, C.hillRim, xx, top, 1, 1);
    }
    for (let xx = Math.round(cx - R); xx <= Math.round(cx + R); xx++) {
      const u = (xx - cx) / R;
      if (Math.abs(u) > 1) continue;
      const ev = e(u), dk = Math.round(ev * k);
      const top = by - ch + dk, back = by - ch - dk, bot = by + dk;
      // por cima: a borda de trás (acesa pelo sol) e as arquibancadas na sombra
      if (back < top) {
        P(ctx, C.backRim, xx, back, 1, 1);
        P(ctx, C.backWall, xx, back + 1, 1, Math.max(0, Math.min(2, top - back - 1)));
        for (let y = back + 3; y < top; y++) P(ctx, (y - back) % 2 ? C.seat : C.seatLn, xx, y, 1, 1);
      }
      // a parede da frente, com a luz de trás nas beiradas
      const rim = Math.abs(u) > 0.9;
      P(ctx, rim ? C.wallRim : C.wall, xx, top, 1, bot - top + 1);
      P(ctx, C.cornice, xx, top, 1, 1);
      // cornijas entre os andares (acompanham a curva)
      const c1 = bot - t0, c2 = c1 - t1;
      P(ctx, C.cornice, xx, c1, 1, 1); P(ctx, C.corniceDk, xx, c1 + 1, 1, 1);
      P(ctx, C.cornice, xx, c2, 1, 1); P(ctx, C.corniceDk, xx, c2 + 1, 1, 1);
      P(ctx, C.wallDk, xx, bot, 1, 1);
    }
    // os arcos de cada andar: mais estreitos nas beiradas (é redondo), com a luz que vem de trás
    const archCol = (x) => {
      const dd = Math.abs(x - L.sun.x) / (L.cw * 0.55);
      return C.arch[Math.min(C.arch.length - 1, Math.floor(dd * 1.6))];
    };
    const tiers = [{ y1: 0, h: t0 }, { y1: t0, h: t1 }, { y1: t0 + t1, h: ch - t0 - t1, attic: true }];
    const N = Math.max(7, Math.round(L.cw / 6.5)) | 1;
    for (let ti = 0; ti < tiers.length; ti++) {
      const T = tiers[ti];
      for (let i = 0; i < N; i++) {
        const u = ((i + 0.5) / N) * 2 - 1, th = u * 1.32, x = cx + R * Math.sin(th), cs = Math.cos(th);
        if (cs < 0.2) continue;
        const aw = Math.max(1, Math.round((T.attic ? 1.6 : 3.3) * cs));
        const dk = Math.round(e((x - cx) / R) * k);
        const bot = by + dk - T.y1 - 2, ah = T.attic ? Math.max(1, T.h - 4) : T.h - 3;
        const ax = Math.round(x - aw / 2);
        // o portão (no meio do andar de baixo) é maior e tem grade
        if (ti === 0 && i === (N - 1) / 2) {
          const gw = Math.max(5, Math.round(L.cw * 0.085)) | 1, gx = Math.round(x - gw / 2);
          P(ctx, C.gate, gx, bot - T.h + 3, gw, T.h - 1);
          P(ctx, C.wall, gx, bot - T.h + 3, 1, 1); P(ctx, C.wall, gx + gw - 1, bot - T.h + 3, 1, 1);
          for (let gxi = gx + 1; gxi < gx + gw; gxi += 2) P(ctx, C.bars, gxi, bot - T.h + 4, 1, T.h - 2);
          L.torches.push({ x: gx - 2, y: bot - T.h + 3 }, { x: gx + gw + 1, y: bot - T.h + 3 });
          continue;
        }
        P(ctx, archCol(x), ax, bot - ah + 1, aw, ah);
        if (aw >= 3) { P(ctx, C.wall, ax, bot - ah + 1, 1, 1); P(ctx, C.wall, ax + aw - 1, bot - ah + 1, 1, 1); }
        // bandeiras no alto (de vez em quando, nas colunas do andar de cima)
        if (T.attic && i % 3 === 1 && cs > 0.45) {
          const fy = by - ch + dk;
          P(ctx, C.pole, Math.round(x), fy - 6, 1, 6);
          L.flags.push({ x: Math.round(x) + 1, y: fy - 6, c: C.flags[(i / 3 | 0) % C.flags.length], ph: i });
        }
      }
    }
  }
  // o penhasco da frente: a grama no alto (acesa por trás, na borda), a pedra em camadas escurecendo para baixo,
  // raízes penduradas e florzinhas
  function ledge(ctx, L) {
    const img = ctx.getImageData(0, 0, L.W, L.H), d = img.data;
    const put = (x, y, col) => { if (x < 0 || y < 0 || x >= L.W || y >= L.H) return; const k = (y * L.W + x) * 4; d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255; };
    const G = { lit: rgb(C.grassLit), g: rgb(C.grass), m: rgb(C.grassMid), dk: rgb(C.grassDk) }, RK = C.rock.map(rgb), HI = rgb(C.rockHi), RT = rgb(C.root);
    L.edge = [];
    for (let xx = 0; xx < L.W; xx++) {
      const top = L.gy - 4 + Math.round((noise(xx / 7, 41) - 0.5) * 3 + (noise(xx / 23, 43) - 0.5) * 2);
      L.edge.push(top);
      put(xx, top, G.lit);
      for (let y = top + 1; y < top + 3; y++) put(xx, y, G.g);
      for (let y = top + 3; y < top + 7; y++) put(xx, y, dith(xx, y) < 0.3 ? G.g : G.m);
      for (let y = top + 7; y < top + 9; y++) put(xx, y, G.dk);
      for (let y = top + 9; y < L.H; y++) {
        const f = (y - top - 9) / Math.max(1, L.H - top - 9);
        const band = Math.floor((y + Math.round(noise(xx / 9, 47) * 4)) / 5);
        let i = Math.min(RK.length - 1, Math.floor(f * RK.length + (rnd(band, 49) - 0.5) * 0.8));
        if (i < 0) i = 0;
        const edgeRow = (y + Math.round(noise(xx / 9, 47) * 4)) % 5 === 0;
        put(xx, y, edgeRow && f < 0.6 && rnd(xx * 31 + y, 51) < 0.55 ? HI : RK[i]);
      }
      // raízes e capim pendurados na beira
      if (rnd(xx, 53) < 0.12) { const n = 2 + Math.floor(rnd(xx, 54) * 6); for (let y = 0; y < n; y++) put(xx, top + 9 + y, RT); }
    }
    ctx.putImageData(img, 0, 0);
    for (let xx = 1; xx < L.W - 1; xx += 1) if (rnd(xx, 57) < 0.08) P(ctx, C.flowers[Math.floor(rnd(xx, 58) * C.flowers.length)], xx, L.edge[xx] + 2 + Math.floor(rnd(xx, 59) * 4));
    // tufos de capim por cima da borda (mexem com o vento: ver tufts)
    L.tufts = [];
    for (let xx = 0; xx < L.W; xx += 3 + Math.floor(rnd(xx, 61) * 4)) L.tufts.push({ x: xx, y: L.edge[Math.min(L.W - 1, xx)], h: 2 + Math.floor(rnd(xx, 62) * 3), ph: rnd(xx, 63) * 6 });
  }
  const VAL = ['#463a6c', '#3a2f5f', '#332b58', '#2c2850', '#262447', '#21213f'], VAL_RGB = VAL.map(rgb);
  // a cor do vale na altura y (lighter = quantos degraus mais claro: o morro do Coliseu)
  function valCol(L, xx, y, lighter) {
    const f = (y - L.hz - 2) / Math.max(8, (L.gy - L.hz) * 0.24) + 1 - lighter;
    return VAL[Math.max(0, Math.min(VAL.length - 1, Math.floor(f + dith(xx, y) * 0.999)))];
  }
  function buildFront(L) {
    const { c, x } = mk(L.W, L.H);
    const amp = Math.max(22, Math.round(L.hz * 0.36));
    ridge(x, L, { base: L.hz + 1, amp, scale: Math.max(20, L.W / 6.5), seed: 11, col: C.farMt, rim: C.farRim, snow: true });
    // névoa quente no pé das montanhas
    for (let y = L.hz - 7; y <= L.hz + 1; y++) for (let xx = 0; xx < L.W; xx++) if (dith(xx, y) < (y - (L.hz - 8)) / 18) P(x, 'rgba(255,170,120,0.55)', xx, y);
    ridge(x, L, { base: L.hz + 2, amp: Math.round(amp * 0.5), scale: Math.max(14, L.W / 9), seed: 23, col: C.nearMt, rim: C.nearRim });
    // o vale: mais claro (névoa) perto do horizonte, mais escuro embaixo, em degraus pontilhados
    {
      const y0 = L.hz + 2, img = x.getImageData(0, y0, L.W, L.H - y0), d = img.data;
      for (let y = y0; y < L.H; y++) for (let xx = 0; xx < L.W; xx++) {
        const col = VAL_RGB[VAL.indexOf(valCol(L, xx, y, 0))], k = ((y - y0) * L.W + xx) * 4;
        d[k] = col[0]; d[k + 1] = col[1]; d[k + 2] = col[2]; d[k + 3] = 255;
      }
      x.putImageData(img, 0, y0);
    }
    pines(x, L, { base: L.by + 4, hMin: 4, hMax: 10, hMid: 5, seed: 31, col: C.pineFar, rim: C.pineFarRim, skipMid: true });
    coliseum(x, L);
    pines(x, L, { base: L.gy - 3, hMin: 7, hMax: Math.max(12, Math.round((L.gy - L.by) * 0.75)), hMid: Math.max(4, L.gy - L.by - 12), seed: 37, col: C.pineNear, rim: C.pineNearRim });
    ledge(x, L);
    return c;
  }

  // ---------------- o que mexe ----------------
  // nuvem de pixel: uma base reta embaixo e bolhas redondas por cima (a do meio maior); o lado de baixo aceso pelo sol
  function cloudSprite(w, h, seed, far) {
    const { c, x } = mk(w, h);
    const body = far ? '#6b4a88' : '#55397a', top = far ? '#80609a' : '#67498c', under = far ? '#f0907a' : '#e0786c', edge = '#ffbb86';
    const hb = Math.max(2, Math.round(h * 0.38)), cy = h - hb;
    const n = 3 + Math.floor(rnd(1, seed) * 3);
    const rEnd = Math.max(2, Math.round(cy * 0.55));
    const bumps = [];
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const r = Math.min(cy, Math.max(2, Math.round(cy * (0.55 + 0.45 * (1 - Math.abs(u * 2 - 1))) * (0.85 + rnd(i, seed + 2) * 0.3))));
      bumps.push({ x: Math.round(rEnd + (w - 1 - 2 * rEnd) * u), r });
    }
    const x0 = bumps[0].x - rEnd, x1 = bumps[n - 1].x + rEnd;
    const inside = (xx, y) => {
      if (y < 0 || y >= h || xx < 0 || xx >= w) return false;
      if (y >= cy) { const cut = y === h - 1 ? 1 : 0; return xx >= x0 + cut && xx <= x1 - cut; }
      return bumps.some((b) => { const dx = xx - b.x, dy = y - cy; return dx * dx + dy * dy <= b.r * b.r; });
    };
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
      if (!inside(xx, y)) continue;
      P(x, y >= h - 1 ? edge : y >= h - 3 ? under : !inside(xx, y - 1) ? top : body, xx, y);
    }
    return c;
  }
  function makeDyn(L) {
    const area = L.W * L.H;
    const stars = [];
    const nStars = Math.round(L.W * L.hz / 140);
    for (let i = 0; i < nStars; i++) stars.push({ x: Math.floor(Math.random() * L.W), y: Math.floor(Math.pow(Math.random(), 1.7) * L.hz * 0.62), ph: Math.random() * 6.3, sp: 0.6 + Math.random() * 1.8, big: Math.random() < 0.08 });
    const clouds = [];
    const nC = Math.max(3, Math.round(L.W / 70));
    for (let i = 0; i < nC; i++) {
      const far = i % 2 === 0;
      const w = Math.round((far ? 20 : 30) + Math.random() * (far ? 16 : 22)), h = Math.round(w * (0.42 + Math.random() * 0.1));
      clouds.push({ spr: cloudSprite(w, h, i * 17 + 3, far), x0: Math.random() * (L.W + w), y: Math.round(L.hz * (far ? 0.42 + Math.random() * 0.3 : 0.18 + Math.random() * 0.3)), v: (far ? 0.9 : 1.8) + Math.random(), w });
    }
    const flies = [];
    const nF = Math.max(10, Math.min(46, Math.round(area / 2600)));
    for (let i = 0; i < nF; i++) flies.push({ x: Math.random() * L.W, y: L.hz + Math.random() * (L.H - L.hz), vy: 1.5 + Math.random() * 3, ph: Math.random() * 6.3, sp: 1 + Math.random() * 1.6 });
    const petals = [];
    for (let i = 0; i < Math.max(5, Math.round(L.W / 32)); i++) petals.push({ x: Math.random() * L.W, y: Math.random() * L.H, vx: -(4 + Math.random() * 5), vy: 5 + Math.random() * 5, ph: Math.random() * 6.3, c: C.petal[i % 2] });
    return { stars, clouds, flies, petals, birds: null, birdAt: 3 + Math.random() * 5, shoot: null, shootAt: 2 + Math.random() * 6 };
  }
  // raios de sol saindo de trás do Coliseu (girando devagar)
  function rays(ctx, L, t) {
    const n = 9, len = L.glowR * 0.9;
    ctx.save();
    ctx.globalAlpha = 0.09 + 0.03 * Math.sin(t * 0.7);
    ctx.fillStyle = '#ffe2a8';
    for (let i = 0; i < n; i++) {
      const a = Math.PI + (i + 0.5) / n * Math.PI + Math.sin(t * 0.11 + i) * 0.035;
      const w = 0.045 + 0.02 * Math.sin(t * 0.5 + i * 1.7);
      ctx.beginPath();
      ctx.moveTo(L.sun.x, L.sun.y);
      ctx.lineTo(L.sun.x + Math.cos(a - w) * len, L.sun.y + Math.sin(a - w) * len);
      ctx.lineTo(L.sun.x + Math.cos(a + w) * len, L.sun.y + Math.sin(a + w) * len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  // a bandeira tremulando: 3 quadros de 5x3
  const FLAG = [['####.', '#####', '###..'], ['#####', '####.', '##...'], ['###..', '#####', '####.']];
  function skyLife(ctx, L, D, t, dt) {
    // estrelas (somem perto do amanhecer)
    for (const s of D.stars) {
      const fade = 1 - s.y / (L.hz * 0.62);
      const a = fade * (0.45 + 0.55 * Math.max(0, Math.sin(t * s.sp + s.ph)));
      if (a <= 0.05) continue;
      ctx.globalAlpha = Math.min(1, a);
      P(ctx, s.big && a > 0.7 ? '#ffffff' : '#d8e4ff', s.x, s.y);
      if (s.big && a > 0.75) { ctx.globalAlpha = a * 0.5; P(ctx, '#cfe0ff', s.x - 1, s.y); P(ctx, '#cfe0ff', s.x + 1, s.y); P(ctx, '#cfe0ff', s.x, s.y - 1); P(ctx, '#cfe0ff', s.x, s.y + 1); }
    }
    ctx.globalAlpha = 1;
    // estrela cadente de vez em quando
    D.shootAt -= dt;
    if (!D.shoot && D.shootAt <= 0) { D.shoot = { x: L.W * (0.15 + Math.random() * 0.7), y: 2 + Math.random() * L.hz * 0.25, dir: Math.random() < 0.5 ? -1 : 1, t: 0 }; D.shootAt = 7 + Math.random() * 9; }
    if (D.shoot) {
      const s = D.shoot;
      s.t += dt;
      const p = s.t / 0.7;
      if (p >= 1) D.shoot = null;
      else for (let i = 0; i < 7; i++) {
        ctx.globalAlpha = (1 - i / 7) * (1 - p * 0.6);
        P(ctx, i ? '#cfe0ff' : '#ffffff', s.x + s.dir * (p * 34 - i), s.y + (p * 34 - i) * 0.45);
      }
      ctx.globalAlpha = 1;
    }
    rays(ctx, L, t);
    for (const c of D.clouds) {
      const span = L.W + c.w;
      const x = ((c.x0 + t * c.v) % span + span) % span - c.w;
      ctx.drawImage(c.spr, Math.round(x), c.y);
    }
  }
  function frontLife(ctx, L, D, t, dt) {
    // pássaros atravessando o céu (um bando de vez em quando)
    D.birdAt -= dt;
    if (!D.birds && D.birdAt <= 0) {
      const dir = Math.random() < 0.5 ? 1 : -1, y = Math.round(L.hz * (0.3 + Math.random() * 0.4)), n = 3 + Math.floor(Math.random() * 4);
      D.birds = { dir, x: dir > 0 ? -12 : L.W + 12, y, list: Array.from({ length: n }, (_, i) => ({ dx: -dir * (i * 4 + (i % 2) * 2), dy: (i % 2) * 3 - Math.floor(i / 2), ph: Math.random() * 6 })) };
      D.birdAt = 14 + Math.random() * 12;
    }
    if (D.birds) {
      const b = D.birds;
      b.x += b.dir * 9 * dt;
      for (const q of b.list) {
        const x = Math.round(b.x + q.dx), y = b.y + q.dy + Math.round(Math.sin(t * 2 + q.ph));
        const up = Math.sin(t * 9 + q.ph) > 0;
        P(ctx, C.bird, x, y);
        P(ctx, C.bird, x - 1, y + (up ? -1 : 0)); P(ctx, C.bird, x + 1, y + (up ? -1 : 0));
      }
      if ((b.dir > 0 && b.x > L.W + 30) || (b.dir < 0 && b.x < -30)) D.birds = null;
    }
    // bandeiras e tochas do Coliseu
    for (const f of L.flags || []) {
      const fr = FLAG[Math.floor(t * 5 + f.ph) % FLAG.length];
      for (let r = 0; r < fr.length; r++) for (let cc = 0; cc < fr[r].length; cc++) if (fr[r][cc] === '#') P(ctx, f.c, f.x + cc, f.y + r);
    }
    for (const tc of L.torches || []) {
      const fl = Math.sin(t * 13 + tc.x) > 0;
      ctx.globalAlpha = 0.28; P(ctx, '#ffb04a', tc.x - 1, tc.y - 3, 3, 4); ctx.globalAlpha = 1;
      P(ctx, '#e0482a', tc.x, tc.y - 1);
      P(ctx, fl ? '#ffe9a0' : '#ff9a3a', tc.x, tc.y - 2);
      if (fl) P(ctx, '#ff9a3a', tc.x, tc.y - 3);
      P(ctx, C.pole, tc.x, tc.y, 1, 2);
    }
    // tufos de capim mexendo com o vento
    for (const tf of L.tufts || []) {
      const lean = Math.sin(t * 1.6 + tf.ph + tf.x * 0.05) > 0.35 ? 1 : 0;
      for (let i = 0; i < tf.h; i++) P(ctx, i === tf.h - 1 ? C.grassLit : C.grass, tf.x + (i >= tf.h - 1 ? lean : 0), tf.y - 1 - i);
      P(ctx, C.grass, tf.x - 1, tf.y - 1);
      if (tf.h > 3) P(ctx, C.grassLit, tf.x + 1 + lean, tf.y - 2);
    }
  }
  function fireflies(ctx, L, D, t, dt) {
    for (const f of D.flies) {
      f.y -= f.vy * dt;
      if (f.y < L.hz - 6) { f.y = L.H + 2; f.x = Math.random() * L.W; }
      const x = f.x + Math.sin(t * 0.8 + f.ph) * 3, a = Math.pow(Math.max(0, Math.sin(t * f.sp + f.ph)), 2);
      if (a < 0.08) continue;
      ctx.globalAlpha = a * 0.35;
      P(ctx, '#ffe58a', x - 1, f.y - 1, 3, 3);
      ctx.globalAlpha = a;
      P(ctx, C.fly, x, f.y);
    }
    ctx.globalAlpha = 1;
  }
  function petals(ctx, L, D, t, dt) {
    for (const p of D.petals) {
      p.x += (p.vx + Math.sin(t * 1.3 + p.ph) * 3) * dt;
      p.y += p.vy * dt;
      if (p.y > L.H + 2 || p.x < -3) { p.y = -2 - Math.random() * 20; p.x = Math.random() * (L.W + 40); }
      const flat = Math.sin(t * 4 + p.ph) > 0;
      P(ctx, p.c, p.x, p.y, flat ? 2 : 1, flat ? 1 : 2);
    }
  }

  // ---------------- monstros e personagem no penhasco ----------------
  // dois grupos olhando para o meio (o Coliseu ao fundo, entre eles); quem voa paira por cima do grupo
  function place(L, mons, avatar) {
    const out = [];
    const gap = avatar ? 34 : Math.max(22, Math.round(L.cw * 0.5));
    const sides = [[], []];
    mons.forEach((m, i) => sides[i % 2].push(m));
    sides.forEach((list, si) => {
      const dir = si === 0 ? -1 : 1;
      let edge = L.cx + dir * gap / 2;
      list.forEach((mon, j) => {
        const view = dir < 0 ? 'fr' : 'fl';
        const f = MonsterSprites.frame(mon, view, 'idle');
        const l = f.left - f.ax, r = f.right - f.ax, w = r - l;
        const x = Math.round(dir < 0 ? edge - r : edge - l);
        if ((dir < 0 && x + l < L.x0 - 6) || (dir > 0 && x + r > L.x1 + 6)) return;
        const fly = Models.flies(mon);
        const back = j % 2 === 1;
        const y = L.gy + (back ? -3 : 1);
        out.push({ mon, view, x, y, fly, hover: !fly && Models.hovers(mon), ph: Math.random() * 7, sw: Math.max(5, w * (Models.hovers(mon) ? 0.27 : 0.36)) });
        edge = dir < 0 ? x + l + Math.round(w * (back ? 0.3 : 0.2)) : x + r - Math.round(w * (back ? 0.3 : 0.2));
      });
    });
    if (avatar) out.push({ avatar, x: L.cx, y: L.gy + 2, ph: Math.random() * 3 });
    out.sort((a, b) => a.y - b.y);
    return out;
  }
  // a sombra do próprio modelo (v0.49, js/shadows.js); enquanto ela não fica pronta, a mancha de meia-largura rx
  function shade(ctx, sh, x, y, rx, a) {
    if (sh) Shadows.draw(ctx, sh, x, y);
    else if (sh === undefined) Shadows.draw(ctx, Shadows.blob(rx), x, y, a);
  }
  function drawActors(ctx, L, list, now, reduce) {
    const tick = Math.floor(now / 250);
    for (const m of list) {
      if (m.avatar) {
        const f = Avatar.get(m.avatar, 's', reduce ? 'idle' : Avatar.idlePose(now, m.ph));
        shade(ctx, Shadows.avatar(m.avatar, 's'), m.x, m.y, 6, 1);
        ctx.drawImage(f.canvas, m.x - f.ax, m.y - f.ay);
        continue;
      }
      let pose = 'idle';
      if (!reduce) pose = m.fly ? MonsterSprites.flapPose(now / 620 + m.ph) : (tick + Math.round(m.ph * 7)) % 19 === 0 ? 'blink' : (tick + Math.round(m.ph)) % 4 < 2 ? 'idle' : 'breath';
      const f = MonsterSprites.get(m.mon, m.view, pose);
      const lift = m.fly ? 9 + (reduce ? 0 : Math.round(Math.sin(now / 520 + m.ph) * 1.5)) : m.hover ? 2 + (reduce ? 0 : Math.round(Math.sin(now / 700 + m.ph))) : 0;
      shade(ctx, Shadows.monster(m.mon, m.view), m.x, m.y, m.sw, m.fly ? 0.6 : 1);
      ctx.drawImage(f.canvas, m.x - f.ax, m.y - lift - f.ay);
    }
  }

  // ---------------- montagem ----------------
  let run = null;
  // root: o elemento da tela (some = para); scene: o canvas do fundo; logo: o canvas do logotipo; stage: o elemento do
  // palco (o espaço livre onde os monstros ficam); o: { mons, avatar, logoBox (o elemento que limita o logotipo) }
  function mount(root, scene, logoCv, stage, o = {}) {
    stop();
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const st = { root, scene, logoCv, stage, o, reduce, L: null, back: null, front: null, D: null, actors: [], logo: null, lines: null, raf: 0, last: 0, t: 0, shine: 2.2, sparks: [] };
    const sctx = scene.getContext('2d'), lctx = logoCv.getContext('2d');
    const fit = () => {
      const vw = window.innerWidth, vh = window.innerHeight;
      // o logotipo: duas linhas no celular em pé, uma na tela larga; o maior que cabe, ampliado por número inteiro
      const lines = vw < 640 && vh > vw ? ['BEAST', 'ARENA'] : ['BEAST ARENA'];
      if (!st.logo || st.lines.join() !== lines.join()) { st.logo = buildLogo(lines); st.lines = lines; }
      const box = o.logoBox ? o.logoBox.getBoundingClientRect() : { width: vw };
      const maxW = Math.min(box.width || vw, vw) - 8, maxH = vh * (lines.length > 1 ? (vh < 700 ? 0.19 : 0.22) : 0.17);
      const ls = Math.max(2, Math.min(9, Math.floor(Math.min(maxW / st.logo.w, maxH / st.logo.h))));
      logoCv.width = st.logo.w; logoCv.height = st.logo.h;
      logoCv.style.width = st.logo.w * ls + 'px'; logoCv.style.height = st.logo.h * ls + 'px';
      lctx.imageSmoothingEnabled = false;
      // a cena: depois do logotipo (o palco depende da altura dele)
      const r = stage.getBoundingClientRect();
      const L = plan(vw, vh, { x0: r.left, x1: r.right, y: r.bottom, top: r.top });
      scene.width = L.W; scene.height = L.H;
      scene.style.width = L.W * L.s + 'px'; scene.style.height = L.H * L.s + 'px';
      sctx.imageSmoothingEnabled = false;
      st.L = L;
      st.back = buildBack(L);
      st.front = buildFront(L);
      st.D = makeDyn(L);
      st.actors = place(L, o.mons || [], o.avatar || null);
      draw(performance.now(), 0);
    };
    const drawLogo = (dt) => {
      const lg = st.logo;
      lctx.clearRect(0, 0, lg.w, lg.h);
      lctx.drawImage(lg.c, 0, 0);
      if (st.reduce) return;
      // o brilho que passa pelas letras de tempos em tempos
      st.shine -= dt;
      if (st.shine < 0) {
        const p = -st.shine / 0.9;
        if (p >= 1) st.shine = 4 + Math.random() * 2;
        else {
          const bx = -lg.h + p * (lg.w + lg.h * 2);
          lctx.fillStyle = '#ffffff';
          for (const [x, y] of lg.fill) { const v = x + y * 0.7 - bx; if (v >= 0 && v < 3) { lctx.globalAlpha = v < 1 || v >= 2 ? 0.5 : 0.85; lctx.fillRect(x, y, 1, 1); } }
          lctx.globalAlpha = 1;
        }
      }
      // faíscas na beira das letras
      if (Math.random() < dt * 1.6 && lg.edge.length) { const [x, y] = lg.edge[Math.floor(Math.random() * lg.edge.length)]; st.sparks.push({ x, y, t: 0 }); }
      st.sparks = st.sparks.filter((s) => (s.t += dt) < 0.6);
      for (const s of st.sparks) {
        const a = 1 - Math.abs(s.t / 0.3 - 1), r = a > 0.6 ? 2 : 1;
        lctx.globalAlpha = a; lctx.fillStyle = '#ffffff';
        lctx.fillRect(s.x, s.y, 1, 1);
        for (let i = 1; i <= r; i++) { lctx.fillRect(s.x - i, s.y, 1, 1); lctx.fillRect(s.x + i, s.y, 1, 1); lctx.fillRect(s.x, s.y - i, 1, 1); lctx.fillRect(s.x, s.y + i, 1, 1); }
        lctx.globalAlpha = 1;
      }
    };
    const draw = (now, dt) => {
      const L = st.L;
      if (!L) return;
      const t = st.t;
      sctx.drawImage(st.back, 0, 0);
      skyLife(sctx, L, st.D, t, dt);
      sctx.drawImage(st.front, 0, 0);
      frontLife(sctx, L, st.D, t, dt);
      if (!st.reduce) fireflies(sctx, L, st.D, t, dt);
      drawActors(sctx, L, st.actors, now, st.reduce);
      if (!st.reduce) petals(sctx, L, st.D, t, dt);
      drawLogo(dt);
    };
    const loop = (now) => {
      if (!root.isConnected) { stop(); return; }
      st.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - st.last) / 1000);
      if (dt < 1 / 31) return;   // ~30 quadros por segundo bastam (e poupam a bateria)
      st.last = now;
      st.t += dt;
      MonsterSprites.pump(4);
      Avatar.pump(2);
      Shadows.pump(2);
      draw(now, dt);
    };
    st.resize = () => { clearTimeout(st.rt); st.rt = setTimeout(() => { if (root.isConnected) fit(); }, 120); };
    window.addEventListener('resize', st.resize);
    run = st;
    fit();
    st.last = performance.now();
    if (!reduce) st.raf = requestAnimationFrame(loop);
    // os monstros chegam depois (a vitrine vem do servidor): só troca quem está no penhasco
    st.setActors = (mons, avatar) => { o.mons = mons; o.avatar = avatar || o.avatar || null; if (st.L) { st.actors = place(st.L, o.mons, o.avatar); draw(performance.now(), 0); } };
    return st;
  }
  function stop() {
    if (!run) return;
    cancelAnimationFrame(run.raf);
    clearTimeout(run.rt);
    window.removeEventListener('resize', run.resize);
    run = null;
  }
  return { mount, stop, buildLogo, plan, buildBack, buildFront, place, makeDyn, GLYPHS };
})();
