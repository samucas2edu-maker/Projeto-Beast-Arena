'use strict';
// =============================================================
// Banner da Caçada aos Soberanos (v0.35, só na tela): pixel art num canvas pequeno, ampliado por número inteiro
// (festivalCanvas, em js/events.js). Cada um dos 17 chefes tem a sua cena (THEMES: o céu, o astro, a paisagem ao
// longe, o chão, as partículas e os efeitos da terra dele) e aparece ele mesmo, animado: o mesmo modelo da luta e do
// mapa (MonsterSprites), num tamanho que cabe no banner, com o brilho da cor dele atrás, o título, o nome e o nível.
// O que fica parado (céu, paisagem, chão) é desenhado uma vez por tamanho e guardado; a cada quadro só o que mexe.
// Nada aqui decide coisa alguma: o chefe do dia vem do servidor (hunt.info / events.list).
// Chefe novo ganha a sua cena em THEMES (o teste confere).
// =============================================================

const HuntArt = (() => {
  const P = (ctx, c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  // ruído fixo (a paisagem é sempre a mesma; só as partículas e os efeitos mexem)
  const rnd = (i, s) => {
    let h = Math.imul((i | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(((s | 0) + 0x27d4eb2f) | 0, 0xc2b2ae35);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  };
  // ruído suave (interpolado entre pontos fixos): as rachaduras da lava
  const vnoise = (x, y, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const at = (i, j) => rnd(i * 73 + j * 9973, s);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const hexA = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  };

  // ---------------- as cenas ----------------
  // sky: cores do céu, do alto ao horizonte · hz: horizonte (fração da altura) · orb: astro { kind, x, y (frações), r, c }
  // far: camadas ao longe, na ordem (a de trás primeiro) · floor: chão { kind, c } · part: partículas { kind, c, n }
  // fx: efeitos (rain, lightning, fog, rays, aurora, heat, flicker, shimmer), com as cores deles em bolt, fog, rays,
  // aurora e heat · accent: o brilho atrás do chefe, o contorno de luz (ou rim) e o "CHEFE DE HOJE"
  // pose do chefe: lift (sobe tantos pixels), sink (afunda na água). Os tipos que existem ficam em KINDS (o teste confere)
  const THEMES = {
    rei_do_bosque: { // Bosque Verdejante à noite: lua cheia, pinheiros e vaga-lumes
      sky: ['#081420', '#0c1e2c', '#112a36', '#173840', '#1f4846'], hz: 0.66,
      orb: { kind: 'moon', x: 0.16, y: 0.3, r: 7, c: ['#eef6dc', '#cddcb6', '#7a9a7a'] },
      far: [['ridge', { col: '#15302e', amp: 7, seed: 3 }], ['trees', { col: '#10261f', seed: 5, h: [9, 17] }], ['trees', { col: '#0a1a15', seed: 11, h: [13, 24], low: 3 }]],
      floor: { kind: 'grass', c: ['#3a6a2c', '#24421c', '#5a9a3e', '#16301a'] },
      part: [{ kind: 'fireflies', c: ['#e2ff70', '#9cff5a'], n: 10 }, { kind: 'leaves', c: ['#6aa83a', '#a8c84a'], n: 3 }],
      fx: ['fog'], fog: 'rgba(180,230,190,0.09)', accent: '#8cff6a',
    },
    dama_das_aguas: { // Rio Cristalino: o lago ao luar
      sky: ['#06122a', '#0a1c3a', '#0f284c', '#15365e', '#1d4670'], hz: 0.6,
      orb: { kind: 'moon', x: 0.24, y: 0.34, r: 8, c: ['#f2f8ff', '#d2e4f6', '#6a8ab0'] },
      far: [['ridge', { col: '#0f2a44', amp: 5, seed: 8 }], ['trees', { col: '#0a2036', seed: 9, h: [6, 12], kind: 'round' }]],
      floor: { kind: 'water', c: ['#1a4a78', '#123a62', '#0c2c4e', '#8fd0ff'] },
      part: [{ kind: 'bubbles', c: ['#cfeeff', '#8fd0ff'], n: 8 }],
      fx: ['shimmer'], accent: '#5fd4ff', sink: 9,
    },
    rainha_do_lodo: { // Pântano Sombrio: névoa verde, árvores mortas e bolhas de lodo
      sky: ['#10160c', '#182212', '#223018', '#2e3e1c', '#3c4c20'], hz: 0.62,
      orb: { kind: 'moon', x: 0.8, y: 0.26, r: 5, c: ['#d8f0a0', '#b0d07a', '#5a7a3a'] },
      far: [['ridge', { col: '#1e2a14', amp: 4, seed: 21 }], ['trees', { col: '#141c0e', seed: 22, h: [10, 20], kind: 'dead' }]],
      floor: { kind: 'mire', c: ['#3e5020', '#2a3816', '#5e7a28', '#8aa83a'] },
      part: [{ kind: 'bubbles', c: ['#b6ff4a', '#7fd43b'], n: 10, low: true }, { kind: 'motes', c: ['#c8ff7a'], n: 6 }],
      fx: ['fog'], fog: 'rgba(160,220,90,0.13)', accent: '#a6ff3a',
    },
    colosso_de_pedra: { // Montanha ao entardecer: picos de pedra e poeira
      sky: ['#1a1230', '#2a1a40', '#47284c', '#753a4a', '#ad5c48', '#e08a50'], hz: 0.64,
      orb: { kind: 'sun', x: 0.22, y: 0.92, r: 9, c: ['#ffd28a', '#ffb05a', '#ff8a4a'] },
      far: [['ridge', { col: '#4a2e4a', amp: 14, seed: 31, jag: 1 }], ['ridge', { col: '#2e1e34', amp: 9, seed: 32, jag: 1, low: 2 }]],
      floor: { kind: 'rock', c: ['#6a5e52', '#4a4038', '#8a7c6a', '#2e2620'] },
      part: [{ kind: 'dust', c: ['#e8d0a8', '#c8a880'], n: 10 }],
      fx: [], accent: '#ffb466',
    },
    furia_dos_ceus: { // Planície na tempestade: chuva, raios e o capim dourado
      sky: ['#0c101c', '#121a2a', '#1a2438', '#232f46', '#2d3a52'], hz: 0.7,
      orb: { kind: 'none' },
      far: [['clouds', { col: '#26324a', col2: '#34425c', y: 0.12, n: 6, seed: 41 }], ['ridge', { col: '#1c2a24', amp: 3, seed: 42 }]],
      floor: { kind: 'grass', c: ['#8a8030', '#5e5620', '#b0a448', '#3a3414'] },
      part: [],
      fx: ['rain', 'lightning'], bolt: '#d8f4ff', accent: '#7fd8ff', lift: 4,
    },
    senhor_das_brasas: { // Vulcão: o cone cuspindo lava, o céu vermelho e as brasas subindo
      sky: ['#160404', '#2a0806', '#420e08', '#64180a', '#8e2a0c', '#b8400e'], hz: 0.66,
      orb: { kind: 'none' },
      far: [['volcano', { col: '#2a0e08', col2: '#ff6a1a', x: 0.28, seed: 51 }], ['ridge', { col: '#200a06', amp: 5, seed: 52 }]],
      floor: { kind: 'lava', c: ['#3a1a10', '#24100a', '#ff6a1a', '#ffd06a'] },
      part: [{ kind: 'embers', c: ['#ffb43a', '#ff6a1a', '#ffe08a'], n: 14 }],
      fx: ['heat'], heat: '#ff4a1a', accent: '#ff7a2a',
    },
    rei_espectral: { // Ruínas Esquecidas: colunas quebradas, lua fria e almas vagando
      sky: ['#080816', '#0e0e26', '#141638', '#1a1e4a', '#21285a'], hz: 0.64,
      orb: { kind: 'moon', x: 0.66, y: 0.5, r: 15, c: ['#d8f2f6', '#a8d4de', '#4a7a8a'] },
      far: [['ridge', { col: '#121a34', amp: 4, seed: 61 }], ['columns', { col: '#1c2240', col2: '#2a3254', seed: 62, broken: 1 }]],
      floor: { kind: 'stone', c: ['#3e3e52', '#2a2a3a', '#5a5a74', '#1c1c28'] },
      part: [{ kind: 'wisps', c: ['#9ffff0', '#6ad8ff'], n: 6 }],
      fx: ['fog'], fog: 'rgba(150,230,255,0.10)', accent: '#9ffff0',
    },
    guardia_da_alvorada: { // Santuário da Alvorada: o sol nascendo atrás do templo, raios e brilhos
      sky: ['#2a1848', '#4e2466', '#8a3a6c', '#c85a64', '#ee8a5e', '#ffc472'], hz: 0.66,
      orb: { kind: 'sun', x: 0.66, y: 0.86, r: 14, c: ['#fff6c8', '#ffd86a', '#ffb04a'] },
      far: [['temple', { col: '#6a3a5a', col2: '#9a5a6a', x: 0.3, seed: 71 }]],
      floor: { kind: 'marble', c: ['#e8dcc0', '#c4b48c', '#fff4d8', '#9a8a68'] },
      part: [{ kind: 'sparkles', c: ['#fff6b0', '#ffd86a'], n: 9 }],
      fx: ['rays'], rays: '#ffe8a0', accent: '#ffd86a', lift: 4,
    },
    hidra_do_brejo: { // Covil da Hidra: o brejo fechado e escuro, com olhos e bolhas
      sky: ['#040a08', '#081410', '#0c1c16', '#10241c', '#142c22'], hz: 0.6,
      orb: { kind: 'none' },
      far: [['trees', { col: '#0a1812', seed: 81, h: [14, 26], kind: 'dead' }], ['trees', { col: '#06100c', seed: 82, h: [8, 16], kind: 'dead', low: 2 }]],
      floor: { kind: 'mire', c: ['#1e3a24', '#122a18', '#2e5a34', '#5aa86a'] },
      part: [{ kind: 'bubbles', c: ['#7affb0', '#4ad890'], n: 9, low: true }, { kind: 'eyes', c: ['#ffd84a'], n: 3 }],
      fx: ['fog'], fog: 'rgba(90,200,140,0.12)', accent: '#5affb0',
    },
    tita_de_basalto: { // Caldeira do Titã: colunas de basalto e o lago de magma
      sky: ['#100604', '#1c0c08', '#2c140c', '#3e1c10', '#542612'], hz: 0.6,
      orb: { kind: 'none' },
      far: [['basalt', { col: '#1c1210', col2: '#2e1e18', seed: 91 }]],
      floor: { kind: 'lava', c: ['#2a1612', '#1a0e0a', '#ff7a2a', '#ffe08a'] },
      part: [{ kind: 'embers', c: ['#ffb43a', '#ff8a2a'], n: 12 }],
      fx: ['heat'], heat: '#ff5a1a', accent: '#ff9a3a',
    },
    dragao_da_tormenta: { // Pico da Tormenta: rochas pontudas, raios roxos e chuva
      sky: ['#06081a', '#0c1028', '#141838', '#1c2048', '#242a58'], hz: 0.68,
      orb: { kind: 'none' },
      far: [['clouds', { col: '#1e2246', col2: '#2c3060', y: 0.1, n: 5, seed: 101 }], ['ridge', { col: '#181c3a', amp: 16, seed: 102, jag: 2 }]],
      floor: { kind: 'rock', c: ['#3e3e5a', '#2a2a40', '#5e5e82', '#1a1a2a'] },
      part: [{ kind: 'sparks', c: ['#e0c8ff', '#a87aff'], n: 6 }],
      fx: ['rain', 'lightning'], bolt: '#e8d8ff', accent: '#c08aff', lift: 6,
    },
    arauto_do_eclipse: { // Véu do Eclipse: o sol apagado com a coroa dourada
      sky: ['#08040e', '#120818', '#1c0c24', '#26122e', '#301838'], hz: 0.66,
      orb: { kind: 'eclipse', x: 0.66, y: 0.5, r: 15, c: ['#05030a', '#ffd86a', '#ff9a3a'] },
      far: [['columns', { col: '#1a0e22', col2: '#26162e', seed: 111 }]],
      floor: { kind: 'stone', c: ['#2a1e32', '#1a1222', '#4a3658', '#100a16'] },
      part: [{ kind: 'motes', c: ['#ffd86a', '#a87aff'], n: 10 }],
      fx: [], accent: '#ffd86a',
    },
    tigre_da_nevasca: { // Colina Nevada: aurora, picos brancos e a nevasca
      sky: ['#0c1630', '#142244', '#1e3058', '#2a406c', '#38527e'], hz: 0.64,
      orb: { kind: 'moon', x: 0.8, y: 0.22, r: 5, c: ['#ffffff', '#dceeff', '#7a9ac0'] },
      far: [['ridge', { col: '#4a6488', col2: '#e8f2ff', amp: 13, seed: 121, jag: 1, snow: 1 }], ['ridge', { col: '#34496a', col2: '#c8dcf0', amp: 7, seed: 122, low: 2, snow: 1 }]],
      floor: { kind: 'snow', c: ['#9cb4d6', '#86a0c6', '#c8daf0', '#6a84ac'] },
      part: [{ kind: 'snow', c: ['#ffffff', '#dff0ff'], n: 22 }],
      fx: ['aurora'], aurora: ['#5affc8', '#8a7aff'], accent: '#bfe8ff',
    },
    quimera_omega: { // Laboratório Destruído: tanques quebrados, luzes piscando e faíscas tóxicas
      sky: ['#060a08', '#0c1410', '#121e16', '#18281c', '#1e3222'], hz: 0.62,
      orb: { kind: 'none' },
      far: [['tanks', { col: '#16201c', col2: '#5aff8a', seed: 131 }]],
      floor: { kind: 'metal', c: ['#3a4440', '#262e2c', '#5a6a64', '#9aff6a'] },
      part: [{ kind: 'sparks', c: ['#d8ff6a', '#9aff3a'], n: 8 }, { kind: 'bubbles', c: ['#9aff6a'], n: 4, low: true }],
      fx: ['flicker'], accent: '#9aff3a',
    },
    tartaruga_mundo: { // Núcleo da Terra: a caverna, o núcleo brilhando e veios de magma
      sky: ['#120604', '#1c0a06', '#280e08', '#34140a', '#421a0c'], hz: 0.64,
      orb: { kind: 'core', x: 0.66, y: 0.78, r: 20, c: ['#fff0a0', '#ffb43a', '#ff5a1a'] },
      far: [['cavern', { col: '#1a0a06', seed: 141 }], ['ridge', { col: '#240e08', amp: 6, seed: 142, jag: 1 }]],
      floor: { kind: 'lava', c: ['#3a2216', '#24140c', '#ff8a2a', '#ffe08a'] },
      part: [{ kind: 'embers', c: ['#ffd06a', '#ff8a2a'], n: 12 }],
      fx: ['heat'], heat: '#ff6a1a', accent: '#ff8a2a',
    },
    baleia_celeste: { // O Paraíso: céu claro, ilhas que flutuam e o mar de nuvens
      sky: ['#4a9ae8', '#64aef0', '#80c0f6', '#a0d2fa', '#c4e4fc', '#e4f4ff'], hz: 0.72,
      orb: { kind: 'sun', x: 0.84, y: 0.2, r: 7, c: ['#ffffff', '#fff6c8', '#ffe08a'] },
      far: [['isles', { col: '#5a9a5a', col2: '#8a6a4a', seed: 151 }], ['clouds', { col: '#ffffff', col2: '#e0eeff', y: 0.5, n: 5, seed: 152 }]],
      floor: { kind: 'cloud', c: ['#ffffff', '#e4f0ff', '#c8dcf8', '#b0c8ec'] },
      part: [{ kind: 'sparkles', c: ['#ffffff', '#fff6b0'], n: 8 }],
      fx: ['rays'], rays: '#ffffff', accent: '#ffffff', lift: 12,
    },
    a_verdade: { // O Vazio: o nada estrelado, fendas roxas e a plataforma que sobrou
      sky: ['#020204', '#05040a', '#080610', '#0b0818', '#0e0a20'], hz: 0.7,
      orb: { kind: 'none' },
      far: [['rifts', { col: '#6a3aba', col2: '#c8a8ff', seed: 161 }]],
      floor: { kind: 'void', c: ['#1a1028', '#0e0818', '#8a5aff', '#c8a8ff'] },
      part: [{ kind: 'stars', c: ['#ffffff', '#c8a8ff', '#8ab4ff'], n: 26 }, { kind: 'motes', c: ['#c8a8ff'], n: 6 }],
      fx: [], accent: '#c8a8ff', lift: 6,
    },
  };
  // chefe sem cena própria (não deveria acontecer: o teste confere) fica com a do Bosque
  const themeOf = (id) => THEMES[id] || THEMES.rei_do_bosque;

  // ---------------- o que fica parado ----------------
  function sky(ctx, W, bottom, cols) {
    const n = cols.length, bh = bottom / n;
    for (let y = 0; y < bottom; y++) {
      const f = y / bh, i = Math.min(n - 1, Math.floor(f)), r = f - i;
      for (let x = 0; x < W; x++) P(ctx, cols[i + 1 < n && r > 0.7 && (x + y) % 2 === 0 ? i + 1 : i], x, y);
    }
  }
  function orb(ctx, W, H, hz, o) {
    if (!o || o.kind === 'none' || o.kind === 'eclipse' || o.kind === 'core') return;   // (eclipse e núcleo mexem: dinâmico)
    const cx = Math.round(W * o.x), cy = Math.round(hz * o.y), r = o.r;
    for (let y = -r - 3; y <= r + 3; y++) for (let x = -r - 3; x <= r + 3; x++) {
      const d = Math.hypot(x, y);
      if (cy + y >= hz) continue;
      if (d <= r) {
        let c = d > r - 1.2 ? o.c[1] : o.c[0];
        if (o.kind === 'moon' && rnd(x * 7 + 3, y * 13 + 5) > 0.86 && d < r - 1.5) c = o.c[1];   // crateras
        P(ctx, c, cx + x, cy + y);
      } else if (d <= r + 3 && (x + y) % 2 === 0) P(ctx, hexA(o.c[2], o.kind === 'sun' ? 0.7 : 0.45), cx + x, cy + y);
    }
  }
  // perfil de serra: somas de senos com ruído (jag: picos pontudos)
  function ridge(ctx, W, base, o) {
    const s = o.seed || 0;
    for (let x = 0; x < W; x++) {
      let h = o.amp * (0.55 + 0.3 * Math.sin(x * 0.045 + s) + 0.2 * Math.sin(x * 0.11 + s * 1.7));
      if (o.jag) h += o.jag * 3 * Math.abs(((x + s * 7) % 23) / 11.5 - 1) - o.jag * 1.5;
      h = Math.max(1, Math.round(h + rnd(x, s) * 1.2));
      const top = base - h;
      P(ctx, o.col, x, top, 1, base - top + 1);
      if (o.snow && o.col2) for (let y = top; y < top + Math.max(1, Math.round(h * 0.28)); y++) if ((x + y) % 2 === 0 || y === top) P(ctx, o.col2, x, y);
    }
  }
  function trees(ctx, W, base, o) {
    const [h0, h1] = o.h || [8, 16], s = o.seed || 0;
    for (let x = -6, i = 0; x < W + 6; i++) {
      const w = 5 + Math.floor(rnd(i, s) * 5), h = h0 + Math.floor(rnd(i, s + 1) * (h1 - h0 + 1)), cx = x + Math.floor(w / 2);
      if (o.kind === 'round') {
        for (let y = 0; y < h; y++) { const k = y / h, half = Math.round(Math.sin(k * Math.PI) * w * 0.6); P(ctx, o.col, cx - half, base - h + y, half * 2 + 1, 1); }
      } else if (o.kind === 'dead') {
        P(ctx, o.col, cx, base - h, 1, h + 1);
        for (let b = 0; b < 3; b++) {
          const by = base - h + 2 + Math.floor(rnd(i, s + 5 + b) * (h - 4)), dir = b % 2 ? 1 : -1, len = 2 + Math.floor(rnd(i, s + 9 + b) * 4);
          for (let k = 1; k <= len; k++) P(ctx, o.col, cx + dir * k, by - Math.floor(k / 2));
        }
      } else {
        for (let y = 0; y < h; y++) { const half = Math.round((y / h) * w * 0.55) + (y % 3 === 2 ? 1 : 0); P(ctx, o.col, cx - half, base - h + y, half * 2 + 1, 1); }
        P(ctx, o.col, cx, base - h - 1);
      }
      x += Math.max(3, w - 2 + Math.floor(rnd(i, s + 2) * 3));
    }
  }
  function clouds(ctx, W, H, o) {
    const s = o.seed || 0;
    for (let i = 0; i < o.n; i++) {
      const cx = Math.round(rnd(i, s) * (W + 30)) - 15, cy = Math.round(H * o.y + rnd(i, s + 1) * 10), w = 16 + Math.floor(rnd(i, s + 2) * 18);
      for (let y = -5; y <= 4; y++) {
        const half = Math.round(w / 2 * Math.sqrt(Math.max(0, 1 - (y / 5.5) * (y / 5.5))) + Math.sin(y * 1.7 + i) * 2);
        P(ctx, y < -1 ? o.col2 : o.col, cx - half, cy + y, half * 2, 1);
      }
    }
  }
  function columns(ctx, W, base, o) {
    const s = o.seed || 0;
    for (let x = 4, i = 0; x < W; i++) {
      const h = 16 + Math.floor(rnd(i, s) * 14), broken = o.broken && rnd(i, s + 3) < 0.55, top = base - (broken ? Math.round(h * (0.4 + rnd(i, s + 4) * 0.4)) : h);
      P(ctx, o.col, x, top, 5, base - top + 1);
      P(ctx, o.col2, x + 1, top, 1, base - top);
      if (!broken) { P(ctx, o.col, x - 1, top - 1, 7, 2); P(ctx, o.col, x - 1, base - 1, 7, 2); }
      else for (let k = 0; k < 5; k++) if (rnd(k, i + s) < 0.6) P(ctx, o.col, x + k, top - 1);
      // um arco caído entre duas colunas, às vezes
      if (o.broken && rnd(i, s + 7) < 0.3) for (let k = 0; k < 9; k++) P(ctx, o.col, x + 6 + k, base - 2 - Math.round(Math.sin(k / 8 * Math.PI) * 2), 1, 2);
      x += 14 + Math.floor(rnd(i, s + 1) * 12);
    }
  }
  function temple(ctx, W, base, o) {
    const cx = Math.round(W * o.x), w = 44, h = 22;
    const x0 = cx - w / 2;
    // frontão, colunas e degraus (em contraluz)
    for (let y = 0; y < 7; y++) P(ctx, o.col, x0 - 2 + y * 3, base - h - 7 + y, w + 4 - y * 6, 1);
    P(ctx, o.col, x0 - 3, base - h - 1, w + 6, 2);
    for (let k = 0; k < 6; k++) { P(ctx, o.col, x0 + 1 + k * 8, base - h + 1, 4, h - 3); P(ctx, o.col2, x0 + 2 + k * 8, base - h + 1, 1, h - 3); }
    P(ctx, o.col, x0 - 4, base - 2, w + 8, 1); P(ctx, o.col, x0 - 6, base - 1, w + 12, 2);
    ridge(ctx, W, base, { col: o.col, amp: 3, seed: (o.seed || 0) + 1 });
  }
  function volcano(ctx, W, base, o) {
    const cx = Math.round(W * o.x), h = 30;
    for (let y = 0; y < h; y++) { const half = Math.round(4 + (y / h) * 34); P(ctx, o.col, cx - half, base - h + y, half * 2 + 1, 1); }
    // lava escorrendo pela encosta
    for (let k = 0; k < 2; k++) for (let y = 0; y < h - 2; y++) P(ctx, o.col2, cx - 3 + k * 6 + Math.round(Math.sin(y * 0.4 + k * 2) * 1.5) + (k ? 1 : -1) * Math.round(y * 0.35), base - h + 1 + y);
    P(ctx, '#ffd06a', cx - 4, base - h, 9, 1);
  }
  function basalt(ctx, W, base, o) {
    const s = o.seed || 0;
    for (let x = -2, i = 0; x < W + 2; i++) {
      const w = 4 + Math.floor(rnd(i, s) * 3), h = 10 + Math.floor(rnd(i, s + 1) * 22);
      P(ctx, i % 2 ? o.col : o.col2, x, base - h, w, h + 1);
      P(ctx, o.col2, x, base - h, w, 1);
      P(ctx, '#0c0806', x + w - 1, base - h + 1, 1, h);
      x += w;
    }
  }
  function tanks(ctx, W, base, o) {
    const s = o.seed || 0;
    // canos no alto
    P(ctx, o.col, 0, 6, W, 3); P(ctx, '#0a100c', 0, 9, W, 1);
    for (let x = 6, i = 0; x < W; i++) {
      const h = 18 + Math.floor(rnd(i, s) * 10), w = 9, broken = rnd(i, s + 2) < 0.5;
      P(ctx, o.col, x - 1, base - h - 2, w + 2, 3);
      P(ctx, o.col, x - 1, base - 3, w + 2, 4);
      for (let y = base - h + 1; y < base - 3; y++) for (let k = 0; k < w; k++) {
        if (broken && y < base - h + 6 + (k % 3)) continue;
        P(ctx, k === 0 || k === w - 1 ? o.col : hexA(o.col2, 0.16 + (k === 2 ? 0.14 : 0)), x + k, y);
      }
      if (broken) for (let k = 0; k < w; k += 2) P(ctx, '#9ab4a8', x + k, base - h + 5 + (k % 4 ? 1 : 0));
      P(ctx, o.col, x + 3, 9, 2, base - h - 11);
      x += 24 + Math.floor(rnd(i, s + 1) * 14);
    }
  }
  function cavern(ctx, W, H, o) {
    const s = o.seed || 0;
    for (let x = 0; x < W; x++) {
      const h = 3 + Math.round(4 * Math.sin(x * 0.07 + s) + 2 * Math.sin(x * 0.23 + s * 3) + rnd(x, s) * 2);
      P(ctx, o.col, x, 0, 1, Math.max(1, h));
    }
    for (let i = 0, x = 3; x < W; i++) {
      const len = 4 + Math.floor(rnd(i, s + 1) * 9);
      for (let y = 0; y < len; y++) P(ctx, o.col, x - Math.floor((len - y) / 4), 4 + y, 1 + Math.floor((len - y) / 2.5), 1);
      x += 9 + Math.floor(rnd(i, s + 2) * 12);
    }
  }
  function isles(ctx, W, H, o) {
    const s = o.seed || 0;
    for (let i = 0; i < 3; i++) {
      const cx = Math.round(W * (0.18 + i * 0.3) + rnd(i, s) * 12), cy = Math.round(H * (0.24 + rnd(i, s + 1) * 0.16)), w = 12 + Math.floor(rnd(i, s + 2) * 12);
      for (let y = 0; y < 8; y++) { const half = Math.round((w / 2) * (1 - y / 9)); P(ctx, y < 2 ? o.col : o.col2, cx - half, cy + y, half * 2 + 1, 1); }
      // cachoeira caindo da ilha
      if (i !== 1) for (let y = 3; y < 18; y++) if ((y + i) % 3) P(ctx, 'rgba(255,255,255,0.7)', cx + 2, cy + y);
      P(ctx, '#3a7a3a', cx - 2, cy - 2, 2, 2); P(ctx, '#3a7a3a', cx + 3, cy - 3, 2, 3);
    }
  }
  function rifts(ctx, W, H, o) {
    const s = o.seed || 0;
    for (let i = 0; i < 4; i++) {
      let x = Math.round(rnd(i, s) * W), y = Math.round(rnd(i, s + 1) * H * 0.45);
      for (let k = 0; k < 14; k++) {
        P(ctx, k % 4 === 0 ? o.col2 : o.col, x, y);
        x += rnd(k, s + i * 7) < 0.5 ? 1 : 0; y += 1;
        if (rnd(k, s + i * 11) < 0.25) x -= 1;
      }
    }
  }
  const FAR = { ridge: (ctx, W, H, hz, o) => ridge(ctx, W, hz + (o.low || 0), o), trees: (ctx, W, H, hz, o) => trees(ctx, W, hz + (o.low || 0), o),
    clouds: (ctx, W, H, hz, o) => clouds(ctx, W, H, o), columns: (ctx, W, H, hz, o) => columns(ctx, W, hz, o), temple: (ctx, W, H, hz, o) => temple(ctx, W, hz, o),
    volcano: (ctx, W, H, hz, o) => volcano(ctx, W, hz, o), basalt: (ctx, W, H, hz, o) => basalt(ctx, W, hz, o), tanks: (ctx, W, H, hz, o) => tanks(ctx, W, hz, o),
    cavern: (ctx, W, H, hz, o) => cavern(ctx, W, H, o), isles: (ctx, W, H, hz, o) => isles(ctx, W, H, o), rifts: (ctx, W, H, hz, o) => rifts(ctx, W, H, o) };
  // o chão, do horizonte para baixo
  function floor(ctx, W, H, hz, f) {
    const c = f.c;
    for (let y = hz; y < H; y++) {
      const d = (y - hz) / Math.max(1, H - hz);
      for (let x = 0; x < W; x++) {
        let col = d < 0.12 ? c[0] : c[1];
        switch (f.kind) {
          case 'grass': if (y === hz) col = c[2]; else if (rnd(x, y) > 0.86) col = c[2]; else if (rnd(x + 99, y) > 0.9) col = c[3]; break;
          case 'water': col = d < 0.25 ? c[0] : d < 0.6 ? c[1] : c[2]; break;
          case 'mire': col = rnd(x >> 2, y >> 1) > 0.62 ? c[2] : d < 0.2 ? c[0] : c[1]; if (rnd(x, y) > 0.95) col = c[3]; break;
          case 'rock': if (rnd(x >> 1, y) > 0.8) col = c[2]; else if (rnd(x, y + 7) > 0.9) col = c[3]; break;
          case 'stone': if ((x + (Math.floor((y - hz) / 4) % 2) * 5) % 10 === 0 || (y - hz) % 4 === 0) col = c[3]; else if (rnd(x, y) > 0.88) col = c[2]; break;
          case 'lava': {
            // placas de rocha com rachaduras acesas, maiores perto de quem olha (perspectiva)
            const t = y - hz, u = (x - W * 0.5) / (3 + d * 9), v = t / (1.4 + d * 4.2);
            const n = vnoise(u, v, 5), k = Math.abs(n - 0.5), w = 0.028 + d * 0.03;
            col = k < w * 0.4 ? c[3] : k < w ? c[2] : k < w * 1.8 && (x + y) % 2 === 0 ? '#5a1e0c' : rnd(x, y) > 0.9 ? c[0] : c[1];
            break;
          }
          case 'snow': col = rnd(x, y) > 0.9 ? c[3] : rnd(x + 3, y) > 0.8 ? c[2] : d < 0.2 ? c[2] : c[0]; break;
          case 'marble': col = (x + (Math.floor((y - hz) / 5) % 2) * 6) % 12 === 0 || (y - hz) % 5 === 0 ? c[1] : rnd(x, y) > 0.93 ? c[3] : c[0]; break;
          case 'metal': col = (x % 16 === 0 || (y - hz) % 7 === 0) ? c[1] : ((x % 16 === 2 || x % 16 === 13) && (y - hz) % 7 === 2) ? c[2] : c[0]; break;
          case 'cloud': col = d < 0.3 ? c[0] : rnd(x >> 2, y >> 1) > 0.5 ? c[1] : c[2]; break;
          case 'void': col = y === hz ? c[3] : d < 0.1 && (x + y) % 2 === 0 ? c[2] : rnd(x, y) > 0.94 ? c[3] : d < 0.5 ? c[0] : c[1]; break;
          default: break;
        }
        P(ctx, col, x, y);
      }
    }
    // a borda de cima do chão: nuvens fofas, grama em tufos, neve acumulada
    if (f.kind === 'cloud') for (let x = 0; x < W; x += 1) { const b = Math.round(2 + 2 * Math.sin(x * 0.3) + Math.sin(x * 0.13)); P(ctx, c[0], x, hz - b, 1, b); }
    if (f.kind === 'grass') for (let x = 0; x < W; x += 2) if (rnd(x, 77) > 0.55) P(ctx, c[2], x, hz - 1 - (rnd(x, 78) > 0.7 ? 1 : 0), 1, 2);
    if (f.kind === 'snow') for (let x = 0; x < W; x++) P(ctx, c[2], x, hz - (rnd(x >> 2, 5) > 0.5 ? 1 : 0), 1, 1);
  }

  // o que fica parado, desenhado uma vez por chefe e tamanho
  const bgCache = new Map();
  function background(id, th, W, H) {
    const key = id + '|' + W + '|' + H;
    let c = bgCache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const hz = Math.round(H * th.hz);
    sky(ctx, W, hz + 2, th.sky);
    orb(ctx, W, H, hz, th.orb);
    for (const [kind, o] of th.far) FAR[kind](ctx, W, H, hz, o);
    floor(ctx, W, H, hz, th.floor);
    if (bgCache.size > 24) bgCache.delete(bgCache.keys().next().value);
    bgCache.set(key, c);
    return c;
  }

  // ---------------- o que mexe ----------------
  function dynOrb(ctx, W, hz, o, t) {
    if (!o || (o.kind !== 'eclipse' && o.kind !== 'core')) return;
    const cx = Math.round(W * o.x), cy = Math.round(hz * o.y), r = o.r;
    if (o.kind === 'eclipse') {
      // a coroa: raios dourados que pulsam em volta do disco preto
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * Math.PI * 2 + t * 0.15, len = r + 3 + Math.round(2.5 + 2.5 * Math.sin(t * 2.4 + i * 1.7));
        for (let k = r; k < len; k++) P(ctx, k > len - 2 ? hexA(o.c[2], 0.6) : o.c[1], cx + Math.cos(a) * k, cy + Math.sin(a) * k);
      }
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y); if (d <= r) P(ctx, d > r - 1 ? '#3a2a10' : o.c[0], cx + x, cy + y); }
      P(ctx, '#fff6c8', cx + r - 2, cy - r + 2, 2, 1);   // o diamante do eclipse
    } else {
      // o núcleo da terra: a esfera de magma pulsando atrás da caverna
      const k = 0.5 + 0.5 * Math.sin(t * 1.6);
      for (let y = -r - 4; y <= r + 4; y++) for (let x = -r - 4; x <= r + 4; x++) {
        const d = Math.hypot(x, y);
        if (cy + y >= hz) continue;
        if (d <= r) P(ctx, d < r * 0.45 ? o.c[0] : d < r * 0.8 ? o.c[1] : o.c[2], cx + x, cy + y);
        else if (d <= r + 2 + k * 2 && (x + y) % 2 === 0) P(ctx, hexA(o.c[2], 0.5), cx + x, cy + y);
      }
    }
  }
  // partículas: posição pelo tempo e pelo número de cada uma (sem guardar estado)
  function particles(ctx, W, H, hz, list, t) {
    for (const p of list || []) {
      for (let i = 0; i < p.n; i++) {
        const a = rnd(i, 3), b = rnd(i, 7), c = p.c[i % p.c.length];
        switch (p.kind) {
          case 'fireflies': {
            const x = (a * W + Math.sin(t * 0.7 + i) * 6) % W, y = hz - 6 - b * (hz * 0.5) + Math.sin(t * 1.3 + i * 2) * 3;
            if (Math.sin(t * 3 + i * 1.9) > -0.2) { P(ctx, c, x, y); if (Math.sin(t * 3 + i * 1.9) > 0.7) P(ctx, hexA(c, 0.35), x - 1, y, 3, 1); }
            break;
          }
          case 'leaves': {
            const per = 7 + a * 4, k = ((t + b * per) % per) / per;
            P(ctx, c, (a * W + k * 40 + Math.sin(k * 12) * 4) % W, k * (H + 4) - 2, 2, 1);
            break;
          }
          case 'bubbles': {
            const per = 2.5 + a * 2.5, k = ((t + b * per) % per) / per, x = a * W + Math.sin(t * 2 + i) * 1.5;
            const y = p.low ? H - 2 - k * (H - hz + 4) : hz + 4 - k * (hz * 0.9);
            if (p.low && y < hz - 2) { if (k > 0.98) P(ctx, c, x - 1, y, 3, 1); break; }
            P(ctx, c, x, y); if (i % 3 === 0) P(ctx, hexA(c, 0.5), x + 1, y - 1);
            break;
          }
          case 'motes': {
            const x = (a * W + t * (2 + b * 4)) % W, y = 6 + b * (H - 16) + Math.sin(t + i) * 4;
            if (Math.sin(t * 2 + i * 3) > -0.4) P(ctx, hexA(c, 0.85), x, y);
            break;
          }
          case 'dust': {
            const x = (a * W + t * (8 + b * 10)) % (W + 10) - 5, y = hz - 4 - b * 26 + Math.sin(t * 1.5 + i) * 2;
            P(ctx, hexA(c, 0.6), x, y, 2, 1);
            break;
          }
          case 'embers': {
            const per = 2.4 + a * 2, k = ((t + b * per) % per) / per, x = a * W + Math.sin(t * 3 + i * 2) * 2;
            const y = H - 4 - k * (H * 0.95);
            if (Math.sin(t * 9 + i) > -0.6) P(ctx, k > 0.7 ? hexA(c, 1 - k) : c, x, y);
            break;
          }
          case 'wisps': {
            const x = (a * W + Math.sin(t * 0.6 + i * 2) * 12 + W) % W, y = hz - 10 - b * 24 + Math.sin(t * 1.1 + i) * 5;
            P(ctx, hexA(c, 0.25), x - 2, y - 1, 5, 3); P(ctx, hexA(c, 0.6), x - 1, y, 3, 1); P(ctx, '#ffffff', x, y);
            for (let k = 1; k < 5; k++) P(ctx, hexA(c, 0.4 - k * 0.07), x - Math.cos(t * 0.6 + i * 2) * k * 1.5, y + k * 0.6);
            break;
          }
          case 'sparkles': {
            const x = a * W, y = 8 + b * (H - 20), on = Math.sin(t * 2.5 + i * 2.3);
            if (on > 0.3) { P(ctx, c, x, y); if (on > 0.75) { P(ctx, hexA(c, 0.7), x - 1, y); P(ctx, hexA(c, 0.7), x + 1, y); P(ctx, hexA(c, 0.7), x, y - 1); P(ctx, hexA(c, 0.7), x, y + 1); } }
            break;
          }
          case 'snow': {
            const per = 3 + a * 3, k = ((t + b * per) % per) / per, x = (a * W + k * 50 + Math.sin(t * 2 + i) * 3) % W;
            P(ctx, c, x, k * (H + 2) - 1, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
            break;
          }
          case 'sparks': {
            const per = 1.6 + a * 1.8, k = ((t + b * per) % per) / per;
            if (k > 0.35) break;
            const x0 = a * W, y0 = hz - 8 - b * 30;
            for (let s = 0; s < 4; s++) { const ang = s * 1.7 + i, d = k * 22; P(ctx, c, x0 + Math.cos(ang) * d, y0 + Math.sin(ang) * d + d * d * 0.02); }
            break;
          }
          case 'stars': {
            const on = Math.sin(t * (1 + a * 2) + i * 2.1);
            if (on > -0.3) P(ctx, on > 0.8 ? '#ffffff' : c, a * W, b * (hz - 4));
            if (on > 0.92) { P(ctx, hexA(c, 0.6), a * W - 1, b * (hz - 4)); P(ctx, hexA(c, 0.6), a * W + 1, b * (hz - 4)); }
            break;
          }
          case 'eyes': {
            // olhos que piscam no escuro (o covil da Hidra)
            const x = 8 + a * (W * 0.5), y = hz - 6 - b * 14, blink = Math.sin(t * 0.9 + i * 4) > 0.94;
            if (!blink) { P(ctx, c, x, y); P(ctx, c, x + 3, y); }
            break;
          }
          default: break;
        }
      }
    }
  }
  function effects(ctx, W, H, hz, th, t) {
    for (const fx of th.fx || []) {
      if (fx === 'rain') {
        for (let i = 0; i < 26; i++) {
          const per = 0.6 + rnd(i, 21) * 0.3, k = ((t + rnd(i, 22) * per) % per) / per, x = (rnd(i, 23) * (W + 20) + k * 10) % (W + 20) - 10, y = k * (H + 8) - 6;
          P(ctx, 'rgba(180,210,255,0.45)', x, y, 1, 3);
        }
      } else if (fx === 'lightning') {
        const per = 4.2, k = (t % per) / per;
        if (k < 0.07) {
          // o raio: um caminho em zigue-zague do alto até o horizonte, e a cena toda clareia
          ctx.fillStyle = 'rgba(220,235,255,' + (0.22 * (1 - k / 0.07)).toFixed(3) + ')';
          ctx.fillRect(0, 0, W, H);
          const n = Math.floor(t / per);
          let x = Math.round(W * (0.08 + rnd(n, 31) * 0.45));
          for (let y = 0; y < hz; y++) {
            if (rnd(y, n) < 0.3) x += rnd(y, n + 1) < 0.5 ? -1 : 1;
            P(ctx, th.bolt || '#ffffff', x, y); P(ctx, hexA(th.bolt || '#ffffff', 0.35), x + 1, y);
          }
        }
      } else if (fx === 'fog') {
        for (let i = 0; i < 3; i++) {
          const y = hz - 3 + i * 4, x = ((t * (4 + i * 2) + i * 40) % (W + 60)) - 60;
          ctx.fillStyle = th.fog || 'rgba(255,255,255,0.08)';
          ctx.fillRect(Math.round(x), y, 60, 3);
          ctx.fillRect(Math.round(x - W - 60 > -60 ? x - W - 60 : x + W), y, 60, 3);
        }
      } else if (fx === 'rays') {
        const cx = Math.round(W * th.orb.x), cy = Math.round(hz * th.orb.y);
        ctx.fillStyle = hexA(th.rays || '#ffffff', 0.08 + 0.04 * Math.sin(t * 0.8));
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i - 2) * 0.42 + Math.sin(t * 0.3) * 0.08, len = H * 1.4;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(a - 0.06) * len, cy + Math.sin(a - 0.06) * len);
          ctx.lineTo(cx + Math.cos(a + 0.06) * len, cy + Math.sin(a + 0.06) * len);
          ctx.closePath();
          ctx.fill();
        }
      } else if (fx === 'aurora') {
        for (let x = 0; x < W; x++) {
          const y = 8 + Math.round(5 * Math.sin(x * 0.05 + t * 0.7) + 3 * Math.sin(x * 0.13 - t * 0.4));
          const c = th.aurora[(x >> 4) % 2 ? 1 : 0];
          for (let k = 0; k < 6; k++) if ((x + k) % 2 === 0) P(ctx, hexA(c, 0.32 - k * 0.05), x, y + k);
        }
      } else if (fx === 'heat') {
        // o horizonte esquenta e esfria
        ctx.fillStyle = hexA(th.heat, 0.1 + 0.08 * Math.sin(t * 1.7));
        ctx.fillRect(0, hz - 10, W, 12);
      } else if (fx === 'flicker') {
        // a luz do laboratório falha de vez em quando
        if (Math.sin(t * 7.3) * Math.sin(t * 2.1) > 0.75) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, H); }
        const on = Math.sin(t * 5) > 0;
        P(ctx, on ? '#ff4a4a' : '#5a1a1a', W - 8, 3, 2, 2); P(ctx, on ? '#5a1a1a' : '#ff4a4a', 8, 3, 2, 2);
      }
    }
    // reflexo da lua na água, tremendo
    if (th.floor.kind === 'water' || (th.fx || []).includes('shimmer')) {
      const ox = Math.round(W * (th.orb.x || 0.5));
      for (let y = hz + 1; y < H; y += 2) {
        const half = 4 - Math.round((y - hz) / 6), sh = Math.round(Math.sin(t * 3 + y) * 1.5);
        if (half > 0) P(ctx, hexA(th.floor.c[3], 0.55), ox - half + sh, y, half * 2, 1);
      }
      for (let i = 0; i < 6; i++) { const x = ((i * 37 + t * (5 + i)) % (W + 10)) - 5; P(ctx, hexA(th.floor.c[3], 0.35), x, hz + 3 + (i * 5) % Math.max(4, H - hz - 4), 4, 1); }
    }
    // a lava respira
    if (th.floor.kind === 'lava') {
      ctx.fillStyle = hexA(th.floor.c[2], 0.12 + 0.1 * Math.sin(t * 2.2));
      ctx.fillRect(0, hz, W, H - hz);
    }
  }

  // ---------------- o chefe ----------------
  // cópia do monstro num tamanho que cabe no banner (o mesmo modelo, menor ou maior; tudo no servidor fica igual) e a
  // caixa, em volta da âncora, que os quadros do banner ocupam (quem voa abre as asas muito além do quadro parado e o
  // corpo fica na altura de voo, longe da âncora). Só a vista de frente; respirar entra na fila e chega aos poucos
  const sized = new Map();
  const BOX = { w: 100, h: 60 };
  const boxOf = (fs) => {
    const u = { t: 1e9, b: -1e9, l: 1e9, r: -1e9 };
    for (const f of fs) { u.t = Math.min(u.t, f.top - f.ay); u.b = Math.max(u.b, f.bottom - f.ay); u.l = Math.min(u.l, f.left - f.ax); u.r = Math.max(u.r, f.right - f.ax); }
    return u;
  };
  const poseBox = (m) => boxOf(Models.flies(m) ? MonsterSprites.FLY.map((p) => MonsterSprites.frame(m, 'fr', p)) : [MonsterSprites.still(m, 'fr')]);
  function bannerMon(mon) {
    const key = JSON.stringify([mon.id, mon.model || mon.family, mon.size, mon.parts, mon.element, mon.colors || null, mon.tint || null]);
    let s = sized.get(key);
    if (s) return s;
    // mede no tamanho de sempre (o quadro parado, o mesmo da ficha; já perto do tamanho do banner) e ajusta pela caixa
    // dos quadros do banner até caber. O desenho cresce um pouco mais rápido que o tamanho (~ tamanho^1,3): daí a raiz
    let m = mon, box = boxOf([MonsterSprites.still(mon, 'fr')]), ok = !Models.flies(mon);
    for (let i = 0; i < 4; i++) {
      const k = Math.min(BOX.h / Math.max(8, box.b - box.t), BOX.w / Math.max(8, box.r - box.l));
      if (ok && k > 0.95 && k <= 1.04) break;
      m = Object.assign({}, mon, { size: Math.round(m.size * Math.pow(k, 1 / 1.3) * 100) / 100 });
      box = poseBox(m);
      ok = true;
    }
    s = { mon: m, box };
    if (sized.size > 40) sized.delete(sized.keys().next().value);
    sized.set(key, s);
    return s;
  }
  // brilho atrás do chefe (círculos pontilhados na cor dele)
  const glowCache = new Map();
  function glow(color, r) {
    const key = color + r;
    let c = glowCache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = r * 2 + 1;
    const g = c.getContext('2d');
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y) / r;
      if (d > 1) continue;
      const a = d < 0.45 ? 0.3 : d < 0.7 ? 0.2 : d < 0.88 ? 0.12 : 0.06;
      if (d > 0.7 && (x + y) % 2 !== 0) continue;
      g.fillStyle = hexA(color, a);
      g.fillRect(x + r, y + r, 1, 1);
    }
    glowCache.set(key, c);
    return c;
  }
  // contorno de luz na cor da cena em volta do chefe (separa o chefe escuro do fundo escuro): 1 pixel forte e 1 fraco,
  // guardado no próprio quadro (como as variantes de MonsterSprites)
  const RING1 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const RING2 = [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  function rim(f, color) {
    const key = 'rim' + color;
    if (f[key]) return f[key];
    const c = document.createElement('canvas');
    c.width = f.w + 4; c.height = f.h + 4;
    const g = c.getContext('2d');
    const ring = (offs, alpha) => {
      const tc = document.createElement('canvas');
      tc.width = c.width; tc.height = c.height;
      const tg = tc.getContext('2d');
      for (const [dx, dy] of offs) tg.drawImage(f.canvas, 2 + dx, 2 + dy);
      tg.globalCompositeOperation = 'source-in';
      tg.fillStyle = color;
      tg.fillRect(0, 0, tc.width, tc.height);
      g.globalAlpha = alpha;
      g.drawImage(tc, 0, 0);
      g.globalAlpha = 1;
    };
    ring(RING2, 0.3);
    ring(RING1, 0.85);
    f[key] = c;
    return c;
  }
  // s: o que bannerMon devolveu ({ mon, box }); cx: o centro do chefe; gy: a linha do chão
  const TOP = 14;   // abaixo da faixa do título
  function drawBoss(ctx, s, th, cx, gy, t, H) {
    MonsterSprites.pump(4);
    if (typeof Shadows !== 'undefined') Shadows.pump(2);
    const mon = s.mon, box = s.box, bw = box.r - box.l, bh = box.b - box.t;
    const fly = Models.flies(mon), hover = Models.hovers(mon);
    const pose = fly ? MonsterSprites.flapPose(t * 1.4) : (t % 1.6 < 0.8 ? 'idle' : 'breath');
    const f = MonsterSprites.get(mon, 'fr', pose);
    // a âncora: no chão (quem voa, com a batida inteira um pouco acima dele), sem subir na faixa do título nem passar
    // do pé do banner; centrado pela caixa
    let y = fly ? gy - 3 - (th.lift || 0) - box.b : gy - (th.lift || 0) + (th.sink || 0);
    y = Math.max(y, TOP - box.t);
    if (!th.sink) y = Math.min(y, H - 1 - box.b);
    y += fly || hover ? Math.round(Math.sin(t * 2) * 1.5) : 0;
    const x = Math.round(cx - (box.l + box.r) / 2);
    // brilho na cor do chefe, pulsando
    const R = Math.min(46, Math.round(Math.max(bw, bh) * 0.6));
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 2.2);
    ctx.drawImage(glow(th.accent, R), cx - R, Math.round(y + (box.t + box.b) / 2 - R));
    ctx.globalAlpha = 1;
    // sombra no chão (quem afunda na água não tem; a de quem voa é menor)
    if (!th.sink) {
      // (v0.49) a sombra do próprio modelo (js/shadows.js), embaixo da origem dele (x); até ficar pronta, a mancha
      const rx = Math.max(6, bw * (fly ? 0.22 : 0.36));
      if (typeof Shadows === 'undefined') { ctx.fillStyle = 'rgba(0,0,0,0.35)'; pxEllipse(ctx, cx, gy + 1, rx, 2); }
      else {
        const sh = Shadows.monster(mon, 'fr');
        if (sh) Shadows.draw(ctx, sh, x, gy);
        else if (sh === undefined) Shadows.draw(ctx, Shadows.blob(rx), cx, gy, fly ? 0.6 : 1);
      }
    }
    const ov = Models.overlay(mon), og = ov && Models.overlayGeo(mon, (MonsterSprites.POSES[pose] || {}).sq);
    const o = og ? { cx: x, cy: y + og.dy, r: og.r, t } : null;
    if (o) ov(ctx, Object.assign({ layer: 'back' }, o));
    ctx.drawImage(rim(f, th.rim || th.accent), Math.round(x - f.ax) - 2, Math.round(y - f.ay) - 2);
    ctx.drawImage(f.canvas, Math.round(x - f.ax), Math.round(y - f.ay));
    if (o) ov(ctx, Object.assign({ layer: 'front' }, o));
    // na água: a parte de baixo fica embaixo d'água (faixas da água por cima, meio transparentes)
    if (th.sink) {
      const wy = gy - 2;
      for (let yy = wy; yy < gy + th.sink + 2; yy++) {
        ctx.fillStyle = hexA(yy === wy ? th.floor.c[3] : th.floor.c[1], yy === wy ? 0.8 : 0.72);
        ctx.fillRect(Math.round(cx - bw / 2 - 3), yy, Math.round(bw + 6), 1);
      }
      for (let k = 0; k < 3; k++) { const w = 6 + k * 5 + Math.round(Math.sin(t * 3 + k) * 2); P(ctx, hexA(th.floor.c[3], 0.6 - k * 0.15), cx - w, wy + k * 2, w * 2, 1); }
    }
  }

  // ---------------- texto ----------------
  function waveTitle(ctx, text, x, y, t, color, outline) {
    let i = 0;
    for (const ch of text) {
      const dy = Math.round(Math.sin(t * 3.2 + i * 0.5) * 0.8);
      PixelFont.draw(ctx, ch, x, y + dy, color, { outline, shadow: null });
      x += PixelFont.measure(ch) + 1;
      i++;
    }
  }
  // quebra o nome em linhas que caibam em maxW (palavra com hífen que não cabe se parte depois do hífen)
  function wrap(text, maxW, small) {
    const words = [], lines = [];
    for (const w of text.toUpperCase().split(' ')) {
      if (PixelFont.measure(w, 1, small) > maxW && w.includes('-')) { const ps = w.split('-'); ps.forEach((x, i) => words.push(i < ps.length - 1 ? x + '-' : x)); }
      else words.push(w);
    }
    let cur = '';
    for (const w of words) {
      const test = cur ? cur + (cur.endsWith('-') ? '' : ' ') + w : w;
      if (PixelFont.measure(test, 1, small) <= maxW || !cur) cur = test;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function plate(ctx, x, y, w, h, fill, line) {
    ctx.fillStyle = fill; ctx.fillRect(x + 1, y, w - 2, h); ctx.fillRect(x, y + 1, w, h - 2);
    if (line) { ctx.fillStyle = line; ctx.fillRect(x + 1, y, w - 2, 1); ctx.fillRect(x + 1, y + h - 1, w - 2, 1); ctx.fillRect(x, y + 1, 1, h - 2); ctx.fillRect(x + w - 1, y + 1, 1, h - 2); }
  }

  // ---------------- o banner ----------------
  // hunt: o que o servidor mandou (hunt.info / events.list): { boss: { id, name, type, mon, mapName }, level, done }
  function banner(ctx, W, H, t, hunt) {
    const boss = hunt.boss, th = themeOf(boss.id);
    const hz = Math.round(H * th.hz);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(background(boss.id, th, W, H), 0, 0);
    dynOrb(ctx, W, hz, th.orb, t);
    particles(ctx, W, H, hz, (th.part || []).filter((p) => p.kind === 'stars' || p.kind === 'eyes'), t);
    // o chefe, à direita, em pé no chão (ou no ar, ou na água)
    const cx = W - 54, gy = Math.min(H - 6, hz + Math.round((H - hz) * 0.55));
    drawBoss(ctx, bannerMon(boss.mon), th, cx, gy, t, H);
    particles(ctx, W, H, hz, (th.part || []).filter((p) => p.kind !== 'stars' && p.kind !== 'eyes'), t);
    effects(ctx, W, H, hz, th, t);
    // a coluna do texto, à esquerda, sobre uma sombra que some para a direita
    const colW = Math.max(58, cx - 44);
    for (let x = 0; x < colW + 18; x++) {
      const a = x < colW - 10 ? 0.5 : 0.5 * (1 - (x - colW + 10) / 28);
      if (a <= 0) break;
      ctx.fillStyle = 'rgba(6,4,14,' + a.toFixed(3) + ')';
      ctx.fillRect(x, 13, 1, H - 13);
    }
    ctx.fillStyle = 'rgba(6,4,14,0.55)';
    ctx.fillRect(0, 0, W, 13);
    const ink = '#1a0e06', gold = '#ffd86a';
    waveTitle(ctx, 'CAÇADA AOS SOBERANOS', 4, 3, t, gold, ink);
    let y = 17;
    PixelFont.draw(ctx, 'CHEFE DE HOJE', 5, y, th.accent === '#ffffff' ? '#e8f4ff' : th.accent, { small: true, outline: '#000000' });
    y += 8;
    // o nome em até 3 linhas na fonte grande (se não couber, na pequena)
    const maxW = colW - 4;
    let lines = wrap(boss.name, maxW, false), small = false;
    if (lines.length > 3 || lines.some((l) => PixelFont.measure(l) > maxW)) { lines = wrap(boss.name, maxW, true); small = true; }
    for (const l of lines.slice(0, 3)) {
      PixelFont.draw(ctx, l, 5, y, '#ffffff', { outline: '#000000', small });
      y += small ? 7 : 10;
    }
    // nível da caçada numa plaquinha dourada e o tipo do chefe (o mapa fica no cartão, embaixo do banner)
    const lv = 'NV ' + hunt.level, lw = PixelFont.measure(lv) + 8;
    plate(ctx, 4, y + 1, lw, 11, '#2a1a08', gold);
    PixelFont.draw(ctx, lv, 8, y + 3, gold, { shadow: null });
    PixelFont.draw(ctx, boss.type === 'global' ? 'BOSS GLOBAL' : 'SOBERANO', 5, y + 16, '#dfe8f6', { small: true, outline: '#000000' });
    // feita hoje: uma faixa verde no canto
    if (hunt.done) {
      const txt = 'FEITA HOJE', w = PixelFont.measure(txt, 1, true) + 8;
      plate(ctx, W - w - 3, 16, w, 9, '#123a1c', '#6dff8b');
      PixelFont.draw(ctx, txt, W - w + 1, 18, '#6dff8b', { small: true, shadow: null });
    }
  }

  // o que cada cena pode usar (o teste confere que toda cena só usa o que existe)
  const KINDS = { far: Object.keys(FAR), orb: ['none', 'moon', 'sun', 'eclipse', 'core'],
    floor: ['grass', 'water', 'mire', 'rock', 'stone', 'lava', 'snow', 'marble', 'metal', 'cloud', 'void'],
    part: ['fireflies', 'leaves', 'bubbles', 'motes', 'dust', 'embers', 'wisps', 'sparkles', 'snow', 'sparks', 'stars', 'eyes'],
    fx: ['rain', 'lightning', 'fog', 'rays', 'aurora', 'heat', 'flicker', 'shimmer'] };

  return { THEMES, KINDS, themeOf, banner, bannerMon };
})();
