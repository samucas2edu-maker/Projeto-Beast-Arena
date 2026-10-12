'use strict';
// =============================================================
// Visual das habilidades na luta (só na tela: nada aqui mexe na luta nem usa a semente da luta).
// O motor avisa quando uma habilidade sai (fx 'skill', em executeAbility) e quando ela acerta
// (fx 'skillHit', em applyAbilityHit); projéteis, áreas e zonas guardam a habilidade (p.ab, a.ab, z.ab).
// Aqui cada habilidade vira o que ela é, pela receita dela (SKILL_FX, pelo id da base: a versão de cada
// raça e a de chefe usam a da base) e pelo elemento de quem usa: o Sopro de fogo é um cone de chamas;
// o de água, um jato com gotas; o elétrico, raios em leque; o de terra, areia e pedras. Também desenha o
// que está acontecendo no corpo (queimando, envenenado, Toxina, Definhando, sangrando, atordoado...) e a
// energia se juntando em quem conjura. Tudo em pixel art, na escala da arena (RS, js/scenery.js).
// =============================================================

// rampas de cor (do começo ao fim da vida da partícula)
const SFX_RAMP = {
  fire: ['#fff6c2', '#ffd84a', '#ff9a2a', '#ff5a1f', '#c23a1a', '#6a4a44'],
  ember: ['#fff6c2', '#ffb13b', '#ff5a1f', '#a8321a'],
  water: ['#ffffff', '#c8f2ff', '#6fd0ff', '#2f8fe0'],
  foam: ['#ffffff', '#e6fbff', '#a9dcff'],
  electric: ['#ffffff', '#fffbd0', '#fff36b', '#ffd43b'],
  earth: ['#d8b880', '#9a7442', '#6a4c26', '#3e2a14'],
  dust: ['#e2d6b8', '#b8a88a', '#8a7c62'],
  smoke: ['#a49a92', '#7a7068', '#58504a'],
  toxin: ['#e0fff8', '#7ff0dc', '#3fd6c0', '#1f9a8a'],
  venom: ['#efffc0', '#a8e05a', '#6fb23a', '#3f7a22'],
  poison: ['#f4dcff', '#c47ae8', '#8a4ab0', '#4e2a66'],
  acid: ['#f8ffc0', '#d8ec5a', '#a8c02a', '#6a7a1a'],
  ink: ['#5a4e6a', '#352b44', '#1c1626', '#0e0a14'],
  wither: ['#efe6ff', '#b89cf0', '#8a6ad0', '#4a3480'],
  ghost: ['#f6f8ff', '#d4dcff', '#a8b4f4', '#8a7ae0'],
  holy: ['#ffffff', '#fffbe0', '#fff1a8', '#ffd86a'],
  heal: ['#f0fff4', '#b8ffca', '#6dff8b', '#2fbf5f'],
  blood: ['#ffc0c0', '#ff5a5a', '#d0202e', '#7a0e18'],
  psy: ['#fff0ff', '#ffb8e8', '#ff8ad0', '#c08bff'],
  frost: ['#ffffff', '#e6f8ff', '#b8e6ff', '#7fc4f0'],
  wind: ['#ffffff', '#f0faf6', '#d4ece4', '#b4d4ca'],
  gold: ['#fffbe0', '#ffe27a', '#ffcc3a', '#d8961a'],
  rage: ['#ffe0d0', '#ff8a5a', '#ff3b2a', '#a8141a'],
  shadow: ['#8a7aa8', '#5a4a78', '#382c50', '#1c1630'],
  leaf: ['#e6ffb0', '#b4ea6a', '#7fc43f', '#4a8a24'],
  sound: ['#ffffff', '#f2f6fa', '#d8e2ea', '#b4c2cc'],
  sand: ['#f0dca8', '#c8a060', '#966e38', '#64461e'],
  spark: ['#ffffff', '#fff8c0', '#ffe066'],
  silk: ['#ffffff', '#f4ecd8', '#e0d4b8'],
  bone: ['#ffffff', '#f0ead8', '#d8ceb4'],
  energy: ['#fffbe0', '#fff36b', '#ffd43b', '#e0a020'],
};
const SFX_EL = { fire: 'fire', water: 'water', electric: 'electric', earth: 'earth' };
const sfxRamp = (el) => SFX_RAMP[SFX_EL[el] || 'sound'];
// cor de destaque do elemento (para o que não é partícula)
const sfxElCol = (el, k) => (ELEMENTS[el] ? (k === 'light' ? ELEMENTS[el].light : k === 'dark' ? ELEMENTS[el].dark : ELEMENTS[el].color) : '#e8f1f2');

// glifos pequenos (pixel a pixel)
const SFX_GLYPH = {
  note: ['.##', '.#.', '##.', '##.'],
  note2: ['.###', '.#.#', '##.#', '##..'],
  feather: ['...#', '..##', '.##.', '#...'],
  bubble: ['.#.', '#.#', '.#.'],
  plus: ['.#.', '###', '.#.'],
  heart: ['#.#', '###', '.#.'],
  star: ['#.#', '.#.', '#.#'],
  leaf: ['.#', '##', '#.'],
  skull: ['###', '#.#', '###', '.#.'],
  mute: ['#.#', '.#.', '#.#'],
  ask: ['##.', '..#', '.#.', '...', '.#.'],
  rune: ['###', '#.#', '.#.', '#.#'],
  scale: ['.#.', '###', '#.#'],
  spine: ['#', '#', '#'],
  petal: ['#.', '.#'],
  chev: ['.#.', '#.#'],
  bolt: ['.#', '#.', '.#', '#.'],
  drop: ['.#.', '###', '.#.'],
  zz: ['###', '.#.', '###'],
};
function sfxGlyph(ctx, g, x, y, flip) {
  const G = SFX_GLYPH[g];
  if (!G) return;
  const w = G[0].length;
  for (let j = 0; j < G.length; j++) for (let i = 0; i < w; i++) if (G[j][i] === '#') ctx.fillRect(x + (flip ? w - 1 - i : i), y + j, 1, 1);
}
// linha de pixels (Bresenham), sem borrão
function sfxLine(ctx, x0, y0, x1, y1, w) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, n = 0;
  const s = w || 1, o = s > 1 ? -((s - 1) >> 1) : 0;
  for (;;) {
    ctx.fillRect(x0 + o, y0 + o, s, s);
    if ((x0 === x1 && y0 === y1) || ++n > 600) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
// raio quebrado (zigue-zague) entre dois pontos
function sfxBolt(ctx, x0, y0, x1, y1, jag, segs, w, glow) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  segs = segs || Math.max(3, Math.round(l / 6));
  const pts = [[x0, y0]];
  for (let i = 1; i <= segs; i++) {
    const k = i / segs, off = i === segs ? 0 : (Math.random() - 0.5) * 2 * jag;
    pts.push([x0 + dx * k + nx * off, y0 + dy * k + ny * off]);
  }
  const core = ctx.fillStyle;
  if (glow !== false) {
    // brilho azulado por fora: o raio aparece em chão claro e escuro
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * 0.55; ctx.fillStyle = typeof glow === 'string' ? glow : '#5ab4ff';
    for (let i = 1; i < pts.length; i++) sfxLine(ctx, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], (w || 1) + 2);
    ctx.globalAlpha = a; ctx.fillStyle = core;
  }
  for (let i = 1; i < pts.length; i++) sfxLine(ctx, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], w);
}
// arco (parte de uma elipse) em pixels
function sfxArc(ctx, cx, cy, rx, ry, a0, a1, dashed) {
  const n = Math.max(6, Math.floor((rx + ry) * Math.abs(a1 - a0) * 0.9));
  for (let i = 0; i <= n; i++) {
    if (dashed && i % 3 === 2) continue;
    const a = a0 + (a1 - a0) * (i / n);
    ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1);
  }
}
// fatia de elipse cheia (cone no chão)
function sfxWedge(ctx, cx, cy, r, ang, half, squash) {
  const n = Math.max(6, Math.round(r * half * 1.2));
  ctx.beginPath(); ctx.moveTo(Math.round(cx), Math.round(cy));
  for (let i = 0; i <= n; i++) { const a = ang - half + (2 * half) * (i / n); ctx.lineTo(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * (squash || 1))); }
  ctx.closePath(); ctx.fill();
}
const sfxRand = (a, b) => a + Math.random() * (b - a);
// receita de uma habilidade (por id ou objeto): a versão de cada raça usa a da base; a de chefe, a da habilidade de origem
function sfxBaseId(ab) {
  const o = typeof ab === 'string' ? ABILITIES[ab] : ab;
  if (o && o.vfxBase) return abilityBaseId(o.vfxBase);
  return abilityBaseId(typeof ab === 'string' ? ab : ab.id);
}
const sfxPick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const SkillFx = {
  MAX: 900,
  // ---------------- estado (um por tela de luta) ----------------
  st(r) { return r.sfx || (r.sfx = { parts: [], effs: [], seen: new WeakSet(), aoes: new Map(), last: 0, dt: 1 / 60, t: 0 }); },

  // ---------------- partículas ----------------
  // o: x, y (px da tela) e espalhamento (jx, jy ou rx/ry numa elipse), direção (ang ± spread) e velocidade (v0..v1),
  // gravidade g, arrasto drag, vida life (±), rampa c, tamanho sz (shrink: diminui com a vida), forma shape
  // ('px', 'spark', 'drop', 'ring', 'line' ou um glifo de SFX_GLYPH), wob (balanço lateral), len (rastro da faísca)
  emit(r, n, o) {
    const S = this.st(r), L = S.parts;
    const cnt = n < 1 ? (Math.random() < n ? 1 : 0) : Math.round(n);
    for (let i = 0; i < cnt; i++) {
      if (L.length >= this.MAX) L.splice(0, L.length - this.MAX + 1);
      let x = o.x, y = o.y;
      if (o.rx) { const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()); x += Math.cos(a) * o.rx * d; y += Math.sin(a) * (o.ry != null ? o.ry : o.rx * 0.62) * d; }
      if (o.jx) x += (Math.random() - 0.5) * 2 * o.jx;
      if (o.jy) y += (Math.random() - 0.5) * 2 * o.jy;
      if (o.x2 != null) { const k = Math.random(); x += (o.x2 - o.x) * k; y += (o.y2 - o.y) * k; }
      const ang = (o.ang != null ? o.ang : -Math.PI / 2) + (Math.random() - 0.5) * 2 * (o.spread != null ? o.spread : Math.PI);
      const v = sfxRand(o.v0 != null ? o.v0 : 10, o.v1 != null ? o.v1 : 30);
      L.push({ x, y, vx: Math.cos(ang) * v + (o.vx || 0), vy: Math.sin(ang) * v + (o.vy || 0), g: o.g || 0, drag: o.drag || 0, t: 0,
        life: (o.life || 0.5) * sfxRand(0.65, 1.15), c: o.c || SFX_RAMP.sound, sz: o.sz || 1, shrink: !!o.shrink, shape: o.shape || 'px',
        wob: o.wob || 0, ph: Math.random() * 6, len: o.len || 0.035, flip: o.flip != null ? o.flip : Math.random() < 0.5, grow: o.grow || 0, tx: o.tx, ty: o.ty, home: o.home || 0 });
    }
  },
  stepParts(S, dt) {
    const L = S.parts;
    let j = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.t += dt;
      if (p.t >= p.life) continue;
      if (p.home && p.tx != null) {
        // vai para um ponto (energia voltando para quem roubou, motas se juntando em quem conjura)
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy) || 1;
        p.vx += (dx / d) * p.home * dt; p.vy += (dy / d) * p.home * dt;
        if (d < 3) { p.t = p.life; continue; }
      }
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; }
      p.vy += p.g * dt;
      p.x += p.vx * dt + (p.wob ? Math.sin((p.t + p.ph) * p.wob) * 0.35 : 0);
      p.y += p.vy * dt;
      L[j++] = p;
    }
    L.length = j;
  },
  drawParts(ctx, S) {
    for (const p of S.parts) {
      const k = p.t / p.life, R = p.c;
      ctx.fillStyle = R[Math.min(R.length - 1, Math.floor(k * R.length))];
      ctx.globalAlpha = k < 0.65 ? 1 : Math.max(0, (1 - k) / 0.35);
      const x = Math.round(p.x), y = Math.round(p.y);
      switch (p.shape) {
        case 'px': {
          const s = p.shrink ? Math.max(1, Math.round(p.sz * (1 - k * 0.8))) : p.sz;
          ctx.fillRect(x - (s >> 1), y - (s >> 1), s, s);
          break;
        }
        case 'spark': sfxLine(ctx, p.x - p.vx * p.len, p.y - p.vy * p.len, p.x, p.y); break;
        case 'drop': ctx.fillRect(x, y, p.sz, p.sz + 1); break;
        case 'line': ctx.fillRect(x - p.sz, y, p.sz * 2 + 1, 1); break;
        case 'vline': ctx.fillRect(x, y - p.sz, 1, p.sz * 2 + 1); break;
        case 'ring': { const rr = p.sz + p.grow * k; pxRing(ctx, x, y, rr, rr * 0.62, false); break; }
        default: sfxGlyph(ctx, p.shape, x - 1, y - 1, p.flip);
      }
    }
    ctx.globalAlpha = 1;
  },

  // ---------------- explosões por elemento (o que sai quando algo acerta) ----------------
  elBurst(r, x, y, el, n, s) {
    s = s || 1; n = n || 10;
    switch (el) {
      case 'fire':
        this.emit(r, n, { x, y, jx: 3 * s, jy: 2 * s, ang: -Math.PI / 2, spread: 1.1, v0: 14 * s, v1: 40 * s, g: -35, drag: 2, life: 0.5, c: SFX_RAMP.fire, sz: 3, shrink: true });
        this.emit(r, n * 0.6, { x, y, spread: Math.PI, v0: 30 * s, v1: 75 * s, g: 50, life: 0.5, c: SFX_RAMP.ember, shape: 'spark' });
        break;
      case 'water':
        this.emit(r, n, { x, y, ang: -Math.PI / 2, spread: 1.3, v0: 30 * s, v1: 70 * s, g: 170, life: 0.55, c: SFX_RAMP.water, shape: 'drop' });
        this.emit(r, 1, { x, y: y + 4, spread: 0, v0: 0, v1: 0, life: 0.35, c: SFX_RAMP.foam, shape: 'ring', sz: 2, grow: 7 * s });
        break;
      case 'electric':
        this.emit(r, n, { x, y, spread: Math.PI, v0: 50 * s, v1: 120 * s, drag: 7, life: 0.28, c: SFX_RAMP.electric, shape: 'spark', len: 0.05 });
        this.flashAt(r, x, y, 0.12, '#fffbd0', 3 * s);
        break;
      case 'earth':
        this.emit(r, n * 0.6, { x, y, ang: -Math.PI / 2, spread: 1.2, v0: 30 * s, v1: 65 * s, g: 190, life: 0.6, c: SFX_RAMP.earth, sz: 2 });
        this.emit(r, n * 0.6, { x, y: y + 2, jx: 4 * s, spread: Math.PI, v0: 6, v1: 22 * s, drag: 3, g: -6, life: 0.65, c: SFX_RAMP.dust, sz: 2 });
        break;
      default:
        this.emit(r, n, { x, y, spread: Math.PI, v0: 20 * s, v1: 50 * s, drag: 4, life: 0.35, c: SFX_RAMP.sound, shape: 'spark' });
    }
  },
  // clarão rápido (cruz de luz)
  flashAt(r, x, y, life, col, size) {
    this.shape(r, life, (ctx, k) => {
      const s = Math.round((size || 4) * (1 - k * 0.5));
      ctx.fillStyle = col || '#ffffff';
      ctx.fillRect(Math.round(x) - s, Math.round(y), s * 2 + 1, 1);
      ctx.fillRect(Math.round(x), Math.round(y) - s, 1, s * 2 + 1);
      ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
    });
  },
  // forma desenhada por um tempo (efeito curto sem partículas)
  shape(r, life, draw, under) { this.st(r).effs.push({ t: 0, life, drawFn: draw, under: !!under }); },

  // ---------------- posições na tela ----------------
  // caixa do corpo (centro, raios, topo e pé); sem o lutador, o ponto guardado
  body(r, f, fbx, fby) {
    if (f && !f.dead) { try { return r.bodyBox(f); } catch (e) { /* sem quadro ainda */ } }
    return { x: fbx, y: fby - 8, rx: 6, ry: 6, top: fby - 16, foot: fby, w: 10, h: 14 };
  },
  // boca/mãos de quem usa, virada para o alvo
  mouth(bb, tx) { const dir = tx >= bb.x ? 1 : -1; return { x: bb.x + dir * bb.rx * 0.45, y: bb.top + bb.h * 0.38, dir }; },
};

// ---------------- desenhos de apoio ----------------
const SFX_TAU = Math.PI * 2;
// marcas de garra (n riscos paralelos que crescem na diagonal)
function sfxClaws(ctx, x, y, k, dir, n, core, edge, L) {
  L = L || 12;
  const len = L * Math.min(1, k / 0.3);
  for (let i = 0; i < n; i++) {
    const ox = (i - (n - 1) / 2) * 3;
    const x0 = x + ox - dir * L * 0.5, y0 = y - L * 0.5, x1 = x0 + dir * len, y1 = y0 + len;
    ctx.fillStyle = edge; sfxLine(ctx, x0 + 1, y0, x1 + 1, y1);
    ctx.fillStyle = core; sfxLine(ctx, x0, y0, x1, y1);
  }
}
// mandíbulas fechando (dentes em cima e embaixo)
function sfxJaws(ctx, x, y, k, col, w) {
  w = w || 5;
  const gap = Math.round((1 - Math.min(1, k / 0.35)) * 5);
  ctx.fillStyle = '#2a1018';
  ctx.fillRect(x - w - 1, y - 7 - gap, w * 2 + 3, 1); ctx.fillRect(x - w - 1, y + 3 + gap, w * 2 + 3, 1);
  ctx.fillStyle = col;
  for (let i = -w; i <= w; i += 2) {
    ctx.fillRect(x + i, y - 6 - gap, 1, 2); ctx.fillRect(x + i, y - 4 - gap, 1, 1);
    ctx.fillRect(x + i, y + 1 + gap, 1, 2); ctx.fillRect(x + i, y + gap, 1, 1);
  }
}
// estrela de impacto (raios que crescem) e anel
function sfxStar(ctx, x, y, k, col, size, rays) {
  const s = Math.round((size || 5) * (0.4 + k * 0.8));
  ctx.fillStyle = col;
  rays = rays || 8;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * SFX_TAU + 0.2, l = i % 2 ? s * 0.6 : s;
    sfxLine(ctx, x + Math.cos(a) * l * 0.4, y + Math.sin(a) * l * 0.4, x + Math.cos(a) * l, y + Math.sin(a) * l);
  }
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y - 1, 3, 3);
}
// meia-lua de corte
function sfxCrescent(ctx, x, y, R, a0, a1, k, core, edge, thick) {
  const span = (a1 - a0) * Math.min(1, k / 0.3);
  for (let t = 0; t < (thick || 2); t++) {
    ctx.fillStyle = t === 0 ? core : edge;
    sfxArc(ctx, x, y, R - t, R * 0.8 - t, a0, a0 + span);
  }
}
// anéis concêntricos que se abrem (som, onda de choque)
function sfxRings(ctx, x, y, R, k, n, col, squash, dashed) {
  ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const kk = (k * 1.2 - i * 0.18);
    if (kk <= 0 || kk > 1) continue;
    const rr = R * kk;
    pxRing(ctx, x, y, rr, rr * (squash || 0.62), dashed);
  }
}
// raio ondulado (feixe psíquico, de vida, de alma)
function sfxWaveBeam(ctx, x0, y0, x1, y1, t, amp, freq, cols) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  const n = Math.round(l);
  for (let i = 0; i <= n; i++) {
    const k = i / n, w = Math.sin(k * freq + t) * amp * Math.sin(k * Math.PI);
    ctx.fillStyle = cols[i % cols.length];
    ctx.fillRect(Math.round(x0 + dx * k + nx * w), Math.round(y0 + dy * k + ny * w), 1, 1);
  }
}
// raio reto com miolo (cor por fora, claro por dentro)
function sfxBeam(ctx, x0, y0, x1, y1, outer, inner, w) {
  ctx.fillStyle = outer; sfxLine(ctx, x0, y0, x1, y1, w || 3);
  ctx.fillStyle = inner; sfxLine(ctx, x0, y0, x1, y1, 1);
}
// tipos de fx genéricos do motor para golpes corpo a corpo (a receita desenha o golpe dela no lugar)
const SFX_MELEE = ['slash', 'bite', 'impactStar', 'whip', 'burst'];

const SKILL_FX = {};
function sfxDef(ids, rec) { for (const id of ids.split(/\s+/)) if (id) SKILL_FX[id] = rec; }

Object.assign(SkillFx, {
  // fx do motor que a receita da habilidade substitui (esse genérico não é desenhado)
  covers(fx) {
    if (fx.type === 'reaction') return !!(fx.rid && SFX_REACT[fx.rid]);
    if (fx.type === 'combo') return !!(fx.key && SFX_COMBO[fx.key]);
    if (!fx.ab) return false;
    const rec = SKILL_FX[sfxBaseId(fx.ab)];
    return !!(rec && rec.replaces && rec.replaces.includes(fx.type));
  },
  baseOf(ab) { return ab ? sfxBaseId(ab) : null; },
  // fx genérico substituído: a receita pode desenhá-lo do jeito dela (ex.: os saltos da Descarga em Cadeia)
  drawCovered(r, ctx, fx) {
    if (!fx.ab) return;   // (reação e combo: o desenho é todo de partículas e formas, feitas no step)
    const rec = SKILL_FX[sfxBaseId(fx.ab)];
    if (!rec || !rec.fxDraw) return;
    try { rec.fxDraw(fx, ctx, clamp(fx.t / fx.dur, 0, 1), r); } catch (err) { if (typeof window !== 'undefined' && window.SFX_DEBUG) console.error('skillfx', err); /* só visual */ }
    ctx.globalAlpha = 1;
  },

  // ---------------- quadro: eventos novos, efeitos, partículas, corpo, áreas ----------------
  step(r, b, dt) {
    const S = this.st(r);
    S.dt = dt; S.t += dt;
    for (const fx of b.fx) {
      const ty = fx.type;
      if ((ty !== 'skill' && ty !== 'skillHit' && ty !== 'reaction' && ty !== 'combo') || S.seen.has(fx)) continue;
      S.seen.add(fx);
      try {
        if (ty === 'skill') this.onSkill(r, b, fx);
        else if (ty === 'skillHit') this.onHit(r, b, fx);
        else if (ty === 'reaction') this.onReaction(r, b, fx);
        else this.onCombo(r, b, fx);
      } catch (err) { if (typeof window !== 'undefined' && window.SFX_DEBUG) console.error('skillfx', err); /* visual: nunca derruba a luta */ }
    }
    if (dt > 0) {
      for (const e of S.effs) { e.t += dt; if (e.rec && e.rec.tick && e.t < e.life) { try { e.rec.tick(e, r, dt, b); } catch (err) { if (typeof window !== 'undefined' && window.SFX_DEBUG) console.error('skillfx', err); e.t = e.life; } } }
      S.effs = S.effs.filter((e) => e.t < e.life);
      this.stepParts(S, dt);
      this.stepBodies(r, b, dt);
      this.stepAreas(r, b, dt, S);
    }
  },
  onSkill(r, b, fx) {
    const base = this.baseOf(fx.ab), rec = SKILL_FX[base];
    if (!rec) return;
    const f = fx.f, tgt = fx.tgt && fx.tgt !== f ? fx.tgt : null;
    const bb = this.body(r, f, px(fx.x), px(fx.y));
    const tb = tgt ? this.body(r, tgt, px(fx.tx), px(fx.ty)) : bb;
    const m = this.mouth(bb, tgt ? tb.x : bb.x + (f && f.facing ? f.facing : 1));
    const e = { rec, base, ab: fx.ab, el: fx.el, f, tgt, x: px(fx.x), y: px(fx.y), bb, tb, mx: m.x, my: m.y, dir: m.dir,
      tx: px(fx.tx), ty: px(fx.ty), ang: Math.atan2(fx.ty - fx.y, fx.tx - fx.x), t: 0, life: rec.life || 0.6 };
    if (rec.start) rec.start(e, r, b);
    if (rec.tick || rec.draw) this.st(r).effs.push(e);
  },
  onHit(r, b, fx) {
    const base = this.baseOf(fx.ab), rec = SKILL_FX[base];
    const tgt = fx.tgt, src = fx.src;
    const tb = this.body(r, tgt, px(fx.x), px(fx.y));
    const sb = src && !src.dead ? this.body(r, src, px(src.x), px(src.y)) : null;
    const dir = sb ? (tb.x >= sb.x ? 1 : -1) : 1;
    const h = { ab: fx.ab, base, el: fx.el, crit: fx.crit, basic: fx.basic, src, tgt, x: Math.round(tb.x), y: Math.round(tb.y), tb, sb, dir,
      sx: sb ? Math.round(sb.x) : Math.round(tb.x) - dir * 20, sy: sb ? Math.round(sb.y) : Math.round(tb.y) };
    if (rec && rec.hit) rec.hit(h, r, b);
    if (fx.crit) {
      // crítico: estrela dourada que gira no alvo
      this.shape(r, 0.35, (ctx, k) => { sfxStar(ctx, h.x + 3, h.y - 6, k, '#ffe066', 6, 4); });
      this.emit(r, 5, { x: h.x, y: h.y - 4, spread: Math.PI, v0: 30, v1: 70, drag: 5, life: 0.3, c: SFX_RAMP.gold, shape: 'spark' });
    }
  },
  // reação de elemento: o desenho dela (SFX_REACT) no alvo; Ataque Combinado: o dele (SFX_COMBO) na área
  onReaction(r, b, fx) {
    const fn = SFX_REACT[fx.rid];
    if (!fn) return;
    const bb = this.body(r, fx.tgt, px(fx.x), px(fx.y) + 4);
    const sb = fx.src && !fx.src.dead ? this.body(r, fx.src, px(fx.src.x), px(fx.src.y)) : null;
    fn(this, r, { x: Math.round(bb.x), y: Math.round(bb.y), foot: Math.round(bb.foot), bb, sb });
  },
  onCombo(r, b, fx) {
    const fn = SFX_COMBO[fx.key];
    if (fn) fn(this, r, px(fx.x), px(fx.y), (fx.r || 50) * RS);
  },
  // camada de baixo (no chão, antes dos lutadores) e de cima (depois de tudo)
  drawGround(r, ctx, b) { this.drawLayer(r, ctx, b, true); },
  draw(r, ctx, b) {
    this.aoeTop(r, ctx, b);
    this.drawLayer(r, ctx, b, false);
    this.drawStatusMarks(r, ctx, b);
    this.drawParts(ctx, this.st(r));
  },
  drawLayer(r, ctx, b, under) {
    const S = this.st(r);
    for (const e of S.effs) {
      const k = Math.min(1, e.t / e.life);
      if (e.drawFn) {
        if (e.under !== under) continue;
        ctx.globalAlpha = k > 0.6 ? Math.max(0, (1 - k) / 0.4) : 1;
        e.drawFn(ctx, k, e);
      } else if (e.rec) {
        const fn = under ? e.rec.ground : e.rec.draw;
        if (!fn) continue;
        ctx.globalAlpha = 1;
        try { fn(e, ctx, k, r, b); } catch (err) { if (typeof window !== 'undefined' && window.SFX_DEBUG) console.error('skillfx', err); e.t = e.life; }
      }
    }
    ctx.globalAlpha = 1;
  },

  // ---------------- projéteis: cada habilidade com o seu desenho e rastro ----------------
  projectile(r, ctx, p, b) {
    const base = p.ab ? this.baseOf(p.ab) : null;
    const rec = base && SKILL_FX[base];
    if (!rec || !rec.proj) return false;
    const S = this.st(r);
    try { rec.proj(ctx, p, px(p.x), px(p.y) - 1, S.dt, r, this.elOf(p, b)); } catch (err) { if (typeof window !== 'undefined' && window.SFX_DEBUG) console.error('skillfx', err); return false; }
    ctx.globalAlpha = 1;
    return true;
  },
  elOf(p, b) { return p.element || (p.src && p.src.element) || null; },

  // ---------------- áreas com atraso (meteoro, chuva, raízes, teia...) ----------------
  // no chão (antes dos lutadores): só a mancha que cresce; o contorno e o que cai vêm por cima (aoeTop), senão os
  // alvos grandes escondem o aviso
  aoe(r, ctx, a, b) {
    const base = a.ab ? this.baseOf(a.ab) : null;
    const rec = base && SKILL_FX[base];
    if (!rec || !rec.aoe) return false;
    const k = clamp(a.t / Math.max(0.01, a.delay), 0, 1), R = a.r * RS;
    ctx.globalAlpha = 0.16 + 0.26 * k;
    ctx.fillStyle = rec.mark ? rec.mark(a) : a.element ? sfxElCol(a.element) : '#ffffff';
    pxEllipse(ctx, px(a.x), px(a.y), R * k, R * 0.62 * k);
    ctx.globalAlpha = 1;
    return true;
  },
  aoeTop(r, ctx, b) {
    for (const a of b.aoes) {
      const base = a.ab ? this.baseOf(a.ab) : null, rec = base && SKILL_FX[base];
      if (!rec || !rec.aoe) continue;
      try { rec.aoe(a, ctx, clamp(a.t / Math.max(0.01, a.delay), 0, 1), px(a.x), px(a.y), a.r * RS, r, b); } catch (err) { if (typeof window !== 'undefined' && window.SFX_DEBUG) console.error('skillfx', err); }
      ctx.globalAlpha = 1;
    }
  },
  stepAreas(r, b, dt, S) {
    const now = new Set();
    for (const a of b.aoes) {
      now.add(a.id);
      if (!S.aoes.has(a.id)) S.aoes.set(a.id, a);
    }
    for (const [id, a] of S.aoes) {
      if (now.has(id)) continue;
      S.aoes.delete(id);
      // a área caiu: o impacto de cada habilidade
      const base = a.ab ? this.baseOf(a.ab) : null, rec = base && SKILL_FX[base];
      if (rec && rec.land) { try { rec.land(a, px(a.x), px(a.y), a.r * RS, r, b); } catch (err) { if (typeof window !== 'undefined' && window.SFX_DEBUG) console.error('skillfx', err); /* só visual */ } }
    }
    // zonas das habilidades: cada uma solta o que é (redemoinho, tempestade, esporos, luz...)
    for (const z of b.zones) {
      if (!z.ab || z.done) continue;
      const base = this.baseOf(z.ab), rec = SKILL_FX[base];
      if (rec && rec.zone) { try { rec.zone(z, px(z.x), px(z.y), z.r * RS, dt, r, b); } catch (err) { if (typeof window !== 'undefined' && window.SFX_DEBUG) console.error('skillfx', err); /* só visual */ } }
    }
    // objetos com dono (totem): faíscas do elemento
    for (const p of b.props) if (p.type === 'totem' && p.element && !p.gone) this.emit(r, 6 * dt, { x: px(p.x), y: px(p.y) - 12, jx: 2, spread: Math.PI, v0: 8, v1: 20, life: 0.4, c: sfxRamp(p.element), shape: p.element === 'electric' ? 'spark' : 'px' });
  },

  // ---------------- no corpo: danos ao longo do tempo, energia, controle ----------------
  stepBodies(r, b, dt) {
    for (const f of b.fighters) {
      if (f.dead || f.ko || f.isClone) continue;
      // quem conjura junta energia (a cor do elemento nas habilidades do elemento; a da categoria nas outras)
      if (f.cast && f.cast.kind === 'special' && f.cast.total > 0.12) {
        const bb = this.body(r, f, px(f.x), px(f.y));
        const ab = f.cast.ab, base = this.baseOf(ab), rec = SKILL_FX[base];
        const ramp = rec && rec.charge ? rec.charge(f) : ab.dmg === 'elemental' || ab.kind === 'zone' || ab.kind === 'vortex' ? sfxRamp(f.element) : this.catRamp(ab);
        const a = Math.random() * SFX_TAU, d = bb.rx + 8;
        this.emit(r, 28 * dt, { x: bb.x + Math.cos(a) * d, y: bb.y + Math.sin(a) * d * 0.7, spread: 0, v0: 0, v1: 0, life: 0.45, c: ramp, sz: 1, tx: bb.x, ty: bb.y, home: 260 });
      }
      for (const s of f.statuses) {
        const fx = SFX_STATUS[s.id];
        if (!fx) continue;
        const rate = typeof fx.rate === 'function' ? fx.rate(s) : fx.rate;
        if (Math.random() < rate * dt) {
          const bb = this.body(r, f, px(f.x), px(f.y));
          fx.emit(this, r, bb, s);
        }
      }
    }
  },
  // marcas que acompanham o corpo enquanto o efeito dura (estrelas do atordoado, raízes, mira do Marcado...)
  drawStatusMarks(r, ctx, b) {
    const t = this.st(r).t;
    for (const f of b.fighters) {
      if (f.dead || f.ko || f.isClone) continue;
      const stun = b.hasStatus(f, 'stunned'), root = b.hasStatus(f, 'rooted'), mark = b.hasStatus(f, 'marked'), conf = b.hasStatus(f, 'confused'), fear = b.hasStatus(f, 'feared');
      if (!stun && !root && !mark && !conf && !fear) continue;
      const bb = this.body(r, f, px(f.x), px(f.y));
      if (stun) {
        // estrelinhas girando em volta da cabeça
        for (let i = 0; i < 3; i++) {
          const a = t * 6 + (i / 3) * SFX_TAU, x = Math.round(bb.x + Math.cos(a) * (bb.rx * 0.7 + 2)), y = Math.round(bb.top - 2 + Math.sin(a) * 2);
          ctx.fillStyle = Math.sin(a) > 0 ? '#ffe066' : '#fff6c2'; sfxGlyph(ctx, 'star', x - 1, y - 1);
        }
      }
      if (conf) {
        ctx.fillStyle = '#ff9ad5';
        for (let i = 0; i < 2; i++) { const a = -t * 4 + i * Math.PI; sfxGlyph(ctx, 'ask', Math.round(bb.x + Math.cos(a) * (bb.rx * 0.6 + 2)) - 1, Math.round(bb.top - 6 + Math.sin(a) * 2)); }
      }
      if (fear) {
        // gotas de suor frio
        ctx.fillStyle = '#c9d8ff';
        const y = Math.round(bb.top + ((t * 14) % 6));
        ctx.fillRect(Math.round(bb.x + bb.rx * 0.5), y, 1, 2); ctx.fillRect(Math.round(bb.x - bb.rx * 0.6), y + 2, 1, 2);
      }
      if (root) {
        // raízes subindo pelos pés
        ctx.fillStyle = '#7a5a34';
        for (let i = -2; i <= 2; i++) { const x = Math.round(bb.x + i * bb.rx * 0.35), h = 3 + ((i + 3) % 3); ctx.fillRect(x, bb.foot - h, 1, h); ctx.fillRect(x + (i % 2 ? 1 : -1), bb.foot - h - 1, 1, 1); }
        ctx.fillStyle = '#7fc43f'; ctx.fillRect(Math.round(bb.x - 1), bb.foot - 5, 1, 1); ctx.fillRect(Math.round(bb.x + bb.rx * 0.5), bb.foot - 4, 1, 1);
      }
      if (mark) {
        // mira vermelha girando no alvo marcado
        const R = bb.rx + 3, a0 = t * 2.5;
        ctx.fillStyle = '#ff4d4d';
        for (let i = 0; i < 4; i++) sfxArc(ctx, bb.x, bb.y, R, R * 0.8, a0 + i * Math.PI / 2, a0 + i * Math.PI / 2 + 0.6);
        ctx.fillRect(Math.round(bb.x) - 1, Math.round(bb.y), 3, 1); ctx.fillRect(Math.round(bb.x), Math.round(bb.y) - 1, 1, 3);
      }
    }
  },
  // cor da categoria (cura, escudo, buff, debuff, controle, defesa, dano) para quem não usa elemento
  catRamp(ab) {
    switch (typeof abilityCat === 'function' ? abilityCat(ab) : 'damage') {
      case 'heal': return SFX_RAMP.heal;
      case 'shield': return SFX_RAMP.frost;
      case 'buff': return SFX_RAMP.gold;
      case 'debuff': return SFX_RAMP.wither;
      case 'control': return SFX_RAMP.psy;
      case 'defense': return SFX_RAMP.sand;
      default: return SFX_RAMP.sound;
    }
  },
});

// o que cada efeito no corpo solta (por segundo)
const SFX_STATUS = {
  burning: { rate: 14, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.y, rx: bb.rx * 0.7, ry: bb.ry * 0.6, ang: -Math.PI / 2, spread: 0.3, v0: 10, v1: 22, g: -20, life: 0.45, c: SFX_RAMP.fire, sz: 2, shrink: true }); } },
  poisoned: { rate: (s) => 3 + (s.stacks || 1) * 0.8, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.y, rx: bb.rx * 0.6, ry: bb.ry * 0.5, ang: -Math.PI / 2, spread: 0.3, v0: 6, v1: 14, life: 0.8, c: SFX_RAMP.venom, shape: 'bubble', wob: 6 }); } },
  toxin: { rate: (s) => 2 + (s.stacks || 1) * 0.9, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.y + bb.ry * 0.2, rx: bb.rx * 0.7, ry: bb.ry * 0.4, ang: Math.PI / 2, spread: 0.2, v0: 4, v1: 10, g: 70, life: 0.6, c: SFX_RAMP.toxin, shape: 'drop' }); } },
  withering: { rate: 9, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.y, rx: bb.rx * 0.7, ry: bb.ry * 0.6, ang: -Math.PI / 2, spread: 0.4, v0: 8, v1: 18, g: -6, life: 0.9, c: SFX_RAMP.wither, sz: 1, wob: 5 }); } },
  bleeding: { rate: 5, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.y, rx: bb.rx * 0.5, ry: bb.ry * 0.4, ang: Math.PI / 2, spread: 0.3, v0: 4, v1: 10, g: 110, life: 0.55, c: SFX_RAMP.blood, shape: 'drop' }); } },
  plague: { rate: 6, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.top + 2, rx: bb.rx, ry: 3, spread: Math.PI, v0: 6, v1: 16, drag: 1, life: 0.9, c: ['#d8ff9a', '#9bd14f', '#5a7a2a'], sz: 1, wob: 14 }); } },
  wet: { rate: 3, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.y, rx: bb.rx * 0.6, ry: bb.ry * 0.5, ang: Math.PI / 2, spread: 0.2, v0: 2, v1: 6, g: 90, life: 0.5, c: SFX_RAMP.water, shape: 'drop' }); } },
  charged: { rate: 5, emit(S, r, bb) { S.emit(r, 2, { x: bb.x, y: bb.y, rx: bb.rx * 0.8, ry: bb.ry * 0.7, spread: Math.PI, v0: 20, v1: 50, drag: 8, life: 0.18, c: SFX_RAMP.electric, shape: 'spark' }); } },
  earthed: { rate: 2, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.foot - 1, jx: bb.rx, spread: 0.6, ang: -Math.PI / 2, v0: 4, v1: 10, g: 20, life: 0.5, c: SFX_RAMP.dust, sz: 1 }); } },
  energized: { rate: 6, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.y, rx: bb.rx * 0.8, ry: bb.ry * 0.7, spread: Math.PI, v0: 15, v1: 35, drag: 6, life: 0.22, c: SFX_RAMP.energy, shape: 'spark' }); } },
  hasted: { rate: 7, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.y, rx: bb.rx, ry: bb.ry * 0.6, ang: 0, spread: Math.PI, v0: 1, v1: 3, life: 0.3, c: SFX_RAMP.wind, shape: 'line', sz: 2 }); } },
  regen: { rate: 3, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.y, rx: bb.rx * 0.7, ry: bb.ry * 0.5, ang: -Math.PI / 2, spread: 0.2, v0: 8, v1: 14, life: 0.8, c: SFX_RAMP.heal, shape: 'plus' }); } },
  slowed: { rate: 3, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.foot - 2, jx: bb.rx, spread: 0.3, ang: -Math.PI / 2, v0: 2, v1: 5, life: 0.7, c: SFX_RAMP.frost, sz: 1 }); } },
  weakened: { rate: 2.5, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.top, jx: bb.rx * 0.6, ang: Math.PI / 2, spread: 0.1, v0: 8, v1: 12, life: 0.6, c: SFX_RAMP.wither, shape: 'chev', flip: false }); } },
  armorBreak: { rate: 3, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.y, rx: bb.rx * 0.6, ry: bb.ry * 0.5, spread: Math.PI, v0: 10, v1: 25, g: 90, life: 0.45, c: ['#ffd0a0', '#ffae5c', '#c8742a'], sz: 1 }); } },
  enraged: { rate: 8, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.y, rx: bb.rx * 0.8, ry: bb.ry * 0.6, ang: -Math.PI / 2, spread: 0.3, v0: 10, v1: 20, g: -10, life: 0.4, c: SFX_RAMP.rage, sz: 1 }); } },
  fortified: { rate: 3, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.foot - 1, jx: bb.rx * 0.9, ang: -Math.PI / 2, spread: 0.1, v0: 3, v1: 6, life: 0.6, c: SFX_RAMP.earth, shape: 'vline', sz: 1 }); } },
  blinded: { rate: 3, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.top + 3, jx: bb.rx * 0.5, ang: -Math.PI / 2, spread: 0.6, v0: 3, v1: 8, life: 0.6, c: SFX_RAMP.ink, sz: 1 }); } },
  silenced: { rate: 2, emit(S, r, bb) { S.emit(r, 1, { x: bb.x, y: bb.top - 3, jx: 3, ang: -Math.PI / 2, spread: 0.2, v0: 5, v1: 9, life: 0.7, c: SFX_RAMP.psy, shape: 'mute' }); } },
  tired: { rate: 1.5, emit(S, r, bb) { S.emit(r, 1, { x: bb.x + bb.rx * 0.6, y: bb.top - 2, ang: -Math.PI / 2 + 0.4, spread: 0.2, v0: 6, v1: 9, life: 0.9, c: ['#e8f1f2', '#b8c4cc'], shape: 'zz' }); } },
};

// =============================================================
// Reações de elemento (o golpe de um elemento num alvo marcado por outro; REACTIONS em js/data/elements.js) e
// Ataques Combinados (COMBOS): cada um com o seu desenho, no lugar do anel genérico. h: { x, y, foot, bb, sb }
// =============================================================
const SFX_STONE = ['#f0ead8', '#c8c0ae', '#9a9484', '#6a665c'];
const SFX_MUD = ['#b08a58', '#86643a', '#5e4426', '#3e2a14'];
const SFX_STEAM = ['#ffffff', '#f2f6f8', '#d8e0e4', '#aab4ba'];
const SFX_PLASMA = ['#ffffff', '#ffd8ff', '#e08aff', '#9a4ae0'];
const SFX_REACT = {
  // Eletrocutar (raio em quem está molhado): o choque corre pelo corpo, a água espirra e a descarga pula
  electrocute(S, r, h) {
    S.flashAt(r, h.x, h.y, 0.16, '#ffffff', 7);
    S.shape(r, 0.45, (ctx, k) => {
      ctx.fillStyle = '#fff36b';
      for (let i = 0; i < 5; i++) { const a = i * 1.26 + k * 4; sfxBolt(ctx, h.x, h.y, h.x + Math.cos(a) * (h.bb.rx + 6), h.y + Math.sin(a) * (h.bb.ry + 4), 2, 3, 1); }
    });
    S.emit(r, 12, { x: h.x, y: h.y, rx: h.bb.rx, ry: h.bb.ry, spread: Math.PI, v0: 50, v1: 110, drag: 7, life: 0.3, c: SFX_RAMP.electric, shape: 'spark', len: 0.05 });
    S.emit(r, 10, { x: h.x, y: h.y, ang: -Math.PI / 2, spread: 1.3, v0: 30, v1: 70, g: 170, life: 0.55, c: SFX_RAMP.water, shape: 'drop' });
  },
  // Vapor Exaustivo (fogo em quem está molhado): a água vira uma nuvem de vapor que sobe e cega
  steam(S, r, h) {
    S.emit(r, 22, { x: h.x, y: h.y + 2, rx: h.bb.rx, ry: h.bb.ry * 0.6, ang: -Math.PI / 2, spread: 0.8, v0: 8, v1: 24, drag: 1.2, g: -14, life: 1.2, c: SFX_STEAM, sz: 3, wob: 4 });
    S.emit(r, 8, { x: h.x, y: h.y, spread: Math.PI, v0: 25, v1: 50, drag: 4, life: 0.35, c: SFX_RAMP.ember, shape: 'spark' });
    S.shape(r, 0.9, (ctx, k) => { ctx.fillStyle = '#eef4f6'; ctx.globalAlpha = 0.45 * (1 - k); pxEllipse(ctx, h.x, h.y - k * 8, h.bb.rx + 2 + k * 10, h.bb.ry * 0.7 + k * 6); });
  },
  // Magma (fogo em quem tem terra): a terra derrete, respinga lava e o chão racha em brasa
  magma(S, r, h) {
    S.emit(r, 16, { x: h.x, y: h.y, ang: -Math.PI / 2, spread: 1.1, v0: 30, v1: 80, g: 210, life: 0.75, c: ['#fff1a0', '#ffb13b', '#ff5a1f', '#a8321a', '#4a2416'], sz: 2 });
    S.emit(r, 8, { x: h.x, y: h.foot, jx: h.bb.rx, ang: -Math.PI / 2, spread: 0.3, v0: 8, v1: 18, g: -18, life: 0.9, c: SFX_RAMP.smoke, sz: 2, wob: 3 });
    const cracks = sfxCracks(6, 16);
    S.shape(r, 1.2, (ctx, k) => sfxDrawCracks(ctx, h.x, h.foot, cracks, Math.min(1, k * 3), 1 - k * 0.8, '#ff7a2a'), true);
    S.shape(r, 1.2, (ctx, k) => { ctx.globalAlpha = 0.5 * (1 - k); ctx.fillStyle = '#ff5a1f'; pxEllipse(ctx, h.x, h.foot, 5 + Math.min(1, k * 3) * 6, 3 + Math.min(1, k * 3) * 3); }, true);
  },
  // Petrificar (água em quem tem terra): a lama endurece; lascas de pedra se juntam e fecham uma casca
  petrify(S, r, h) {
    S.emit(r, 16, { x: h.x, y: h.y, rx: h.bb.rx * 2.4, ry: h.bb.ry * 1.8, tx: h.x, ty: h.y, home: 700, spread: Math.PI, v0: 2, v1: 6, life: 0.5, c: SFX_STONE, sz: 2 });
    S.shape(r, 0.8, (ctx, k) => {
      const kk = Math.min(1, k * 2.2), rx = h.bb.rx + 3 + (1 - kk) * 8, ry = h.bb.ry + 3 + (1 - kk) * 6;
      ctx.fillStyle = '#6a665c'; pxRing(ctx, h.x, h.y, rx + 1, ry + 1, false);
      ctx.fillStyle = '#c8c0ae'; pxRing(ctx, h.x, h.y, rx, ry, false);
      if (kk >= 1) { ctx.fillStyle = '#f0ead8'; for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; ctx.fillRect(Math.round(h.x + Math.cos(a) * rx), Math.round(h.y + Math.sin(a) * ry), 1, 1); } }
    });
    S.emit(r, 8, { x: h.x, y: h.foot, jx: h.bb.rx, ang: -Math.PI / 2, spread: 1.2, v0: 6, v1: 16, drag: 2, life: 0.7, c: SFX_RAMP.dust, sz: 2 });
  },
  // Sobrecarga (fogo em quem está eletrizado): a carga explode em volta do alvo (fere quem está perto e silencia)
  overload(S, r, h) {
    const R = ELEMENT_TUNING.overloadRadius * RS;
    S.flashAt(r, h.x, h.y, 0.2, '#fff6c2', 9);
    S.shape(r, 0.5, (ctx, k) => {
      ctx.fillStyle = '#ffd84a'; pxRing(ctx, h.x, h.foot - 1, R * (0.3 + k * 0.7), R * 0.62 * (0.3 + k * 0.7), false);
      ctx.fillStyle = '#ff5a1f'; pxRing(ctx, h.x, h.foot - 1, R * (0.2 + k * 0.55), R * 0.5 * (0.2 + k * 0.55), true);
    }, true);
    S.elBurst(r, h.x, h.y, 'fire', 18, 1.3);
    S.emit(r, 12, { x: h.x, y: h.y, spread: Math.PI, v0: 60, v1: 130, drag: 6, life: 0.3, c: SFX_RAMP.electric, shape: 'spark', len: 0.05 });
    S.emit(r, 6, { x: h.x, y: h.y, rx: R * 0.6, ry: R * 0.4, ang: -Math.PI / 2, spread: 0.5, v0: 6, v1: 14, g: -10, life: 1, c: SFX_RAMP.smoke, sz: 3, wob: 3 });
  },
  // Fratura (raio em quem tem terra): a carapaça racha (defesas pela metade) e solta lascas
  fracture(S, r, h) {
    const cracks = sfxCracks(5, h.bb.rx + 4);
    S.shape(r, 0.9, (ctx, k) => { sfxDrawCracks(ctx, h.x + 1, h.y + 1, cracks, Math.min(1, k * 4), 1 - k, '#3e2a14'); sfxDrawCracks(ctx, h.x, h.y, cracks, Math.min(1, k * 4), 1 - k, '#fff36b'); });
    S.emit(r, 12, { x: h.x, y: h.y, rx: h.bb.rx, ry: h.bb.ry, ang: -Math.PI / 2, spread: 1.4, v0: 25, v1: 60, g: 190, life: 0.6, c: SFX_RAMP.earth, sz: 2 });
    S.emit(r, 6, { x: h.x, y: h.y, spread: Math.PI, v0: 30, v1: 70, drag: 6, life: 0.25, c: SFX_RAMP.electric, shape: 'spark' });
  },
  // Curto-Circuito (água em quem está eletrizado): a água conduz a carga; faíscas em volta do corpo e atordoa
  shortCircuit(S, r, h) {
    S.shape(r, 0.7, (ctx, k) => {
      ctx.fillStyle = '#e6fbff';
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + k * 10, x0 = h.x + Math.cos(a) * (h.bb.rx + 1), y0 = h.y + Math.sin(a) * (h.bb.ry + 1);
        sfxBolt(ctx, x0, y0, x0 + Math.cos(a + 1.7) * 6, y0 + Math.sin(a + 1.7) * 4, 1, 2, 1, '#fff36b');
      }
    });
    S.emit(r, 12, { x: h.x, y: h.y, ang: -Math.PI / 2, spread: 1.5, v0: 20, v1: 55, g: 150, life: 0.5, c: SFX_RAMP.water, shape: 'drop' });
    S.emit(r, 10, { x: h.x, y: h.y, rx: h.bb.rx, ry: h.bb.ry, spread: Math.PI, v0: 15, v1: 40, drag: 5, life: 0.3, c: ['#ffffff', '#c8f2ff', '#fff36b'], shape: 'spark' });
  },
  // Atoleiro (terra em quem está molhado): vira lama; espirra e prende os pés numa poça
  quagmire(S, r, h) {
    S.emit(r, 16, { x: h.x, y: h.foot - 2, jx: h.bb.rx, ang: -Math.PI / 2, spread: 0.9, v0: 25, v1: 60, g: 200, life: 0.65, c: SFX_MUD, sz: 2 });
    S.shape(r, 1.4, (ctx, k) => {
      const g = Math.min(1, k * 3), a = k < 0.7 ? 0.75 : 0.75 * (1 - k) / 0.3;
      ctx.globalAlpha = a; ctx.fillStyle = '#5e4426'; pxEllipse(ctx, h.x, h.foot, (h.bb.rx + 4) * g, (h.bb.rx + 4) * 0.45 * g);
      ctx.fillStyle = '#86643a'; pxRing(ctx, h.x, h.foot, (h.bb.rx + 4) * g, (h.bb.rx + 4) * 0.45 * g, false);
      ctx.fillStyle = '#b08a58'; for (let i = 0; i < 4; i++) { const an = i * 1.57 + k * 2; ctx.fillRect(Math.round(h.x + Math.cos(an) * (h.bb.rx * 0.6) * g), Math.round(h.foot + Math.sin(an) * 2 * g), 1, 1); }
    }, true);
  },
  // Aterramento (terra em quem está eletrizado): a carga escoa pelo chão e volta como energia para quem atacou
  grounding(S, r, h) {
    S.shape(r, 0.4, (ctx) => { ctx.fillStyle = '#fff36b'; sfxBolt(ctx, h.x, h.y - 2, h.x + 1, h.foot + 2, 2, 3, 1); });
    S.emit(r, 10, { x: h.x, y: h.foot, jx: h.bb.rx, ang: -Math.PI / 2, spread: 1, v0: 6, v1: 16, drag: 2, life: 0.6, c: SFX_RAMP.dust, sz: 2 });
    if (h.sb) S.emit(r, 14, { x: h.x, y: h.y, rx: h.bb.rx, ry: h.bb.ry, tx: Math.round(h.sb.x), ty: Math.round(h.sb.y), home: 520, spread: Math.PI, v0: 10, v1: 25, life: 1, c: SFX_RAMP.energy, shape: 'spark' });
  },
};
const SFX_COMBO = {
  // Tempestade Elétrica (raio + água): nuvem baixa, chuva e raios caindo na área
  'electric+water'(S, r, x, y, R) {
    S.shape(r, 1, (ctx, k) => { ctx.globalAlpha = 0.6 * (1 - k); ctx.fillStyle = '#3a4660'; pxEllipse(ctx, x, y - 30, R * 0.9, 6); ctx.fillStyle = '#56648a'; pxEllipse(ctx, x - 4, y - 32, R * 0.6, 4); });
    S.emit(r, 34, { x, y: y - 30, rx: R * 0.9, ry: 3, ang: Math.PI / 2 + 0.15, spread: 0.05, v0: 140, v1: 180, life: 0.22, c: SFX_RAMP.water, shape: 'spark', len: 0.03 });
    for (let i = 0; i < 4; i++) {
      const ox = (Math.random() - 0.5) * R * 1.4, oy = (Math.random() - 0.5) * R * 0.6, d = i * 0.09;
      S.shape(r, 0.3 + d, (ctx, k) => { if (k < d / (0.3 + d)) return; ctx.globalAlpha = 1; ctx.fillStyle = '#fffbd0'; sfxBolt(ctx, x + ox * 0.6, y - 30, x + ox, y + oy, 4, 6, 1); });
    }
    S.emit(r, 16, { x, y, rx: R, ry: R * 0.6, spread: Math.PI, v0: 30, v1: 80, drag: 6, life: 0.3, c: SFX_RAMP.electric, shape: 'spark' });
  },
  // Névoa Escaldante (fogo + água): uma nuvem grande de vapor quente que fica na área
  'fire+water'(S, r, x, y, R) {
    S.emit(r, 36, { x, y: y - 4, rx: R, ry: R * 0.55, ang: -Math.PI / 2, spread: 1, v0: 6, v1: 20, drag: 1, g: -10, life: 1.6, c: SFX_STEAM, sz: 3, wob: 3 });
    S.emit(r, 10, { x, y, rx: R * 0.6, ry: R * 0.4, spread: Math.PI, v0: 20, v1: 45, drag: 4, life: 0.4, c: SFX_RAMP.ember, shape: 'spark' });
    S.shape(r, 1.1, (ctx, k) => { ctx.globalAlpha = 0.4 * (1 - k); ctx.fillStyle = '#f2f6f8'; pxEllipse(ctx, x, y - 6 - k * 6, R * (0.6 + k * 0.5), R * 0.4 * (0.6 + k * 0.5)); });
  },
  // Areia Movediça (terra + água): o chão vira um redemoinho de lama que puxa para o meio
  'earth+water'(S, r, x, y, R) {
    S.shape(r, 1.2, (ctx, k) => {
      const g = Math.min(1, k * 3), a = k < 0.75 ? 0.8 : 0.8 * (1 - k) / 0.25;
      ctx.globalAlpha = a; ctx.fillStyle = '#5e4426'; pxEllipse(ctx, x, y, R * g, R * 0.6 * g);
      ctx.fillStyle = '#86643a';
      for (let i = 0; i < 3; i++) sfxArc(ctx, x, y, R * g * (0.35 + i * 0.25), R * 0.6 * g * (0.35 + i * 0.25), k * 9 + i * 2, k * 9 + i * 2 + 2.4);
    }, true);
    S.emit(r, 18, { x, y, rx: R, ry: R * 0.6, tx: x, ty: y, home: 220, ang: -Math.PI / 2, spread: 1.2, v0: 6, v1: 16, life: 0.9, c: SFX_MUD, sz: 2 });
    S.emit(r, 10, { x, y, rx: R * 0.4, ry: R * 0.2, ang: -Math.PI / 2, spread: 0.7, v0: 25, v1: 50, g: 180, life: 0.5, c: SFX_RAMP.water, shape: 'drop' });
  },
  // Plasma (raio + fogo): uma bola de plasma explode no alvo, com arcos (muito dano e silêncio)
  'electric+fire'(S, r, x, y, R) {
    const cy = y - 8;
    S.flashAt(r, x, cy, 0.22, '#ffffff', 11);
    S.shape(r, 0.6, (ctx, k) => {
      const rr = 3 + k * R * 0.55;
      ctx.globalAlpha = 1 - k; ctx.fillStyle = '#9a4ae0'; pxEllipse(ctx, x, cy, rr, rr * 0.8);
      ctx.fillStyle = '#e08aff'; pxEllipse(ctx, x, cy, rr * 0.65, rr * 0.5);
      ctx.fillStyle = '#ffffff'; pxEllipse(ctx, x, cy, rr * 0.3, rr * 0.25);
      ctx.fillStyle = '#fff36b'; for (let i = 0; i < 4; i++) { const a = i * 1.57 + k * 5; sfxBolt(ctx, x, cy, x + Math.cos(a) * rr * 1.5, cy + Math.sin(a) * rr * 1.1, 2, 3, 1, '#e08aff'); }
    });
    S.emit(r, 20, { x, y: cy, spread: Math.PI, v0: 50, v1: 120, drag: 5, life: 0.4, c: SFX_PLASMA, shape: 'spark', len: 0.05 });
    S.emit(r, 10, { x, y: cy, spread: Math.PI, v0: 20, v1: 50, drag: 3, g: -10, life: 0.6, c: SFX_RAMP.fire, sz: 2, shrink: true });
  },
  // Magnetismo (terra + raio): anéis que se fecham e lascas de metal puxadas para o alvo (defesas reduzidas)
  'earth+electric'(S, r, x, y, R) {
    const R2 = R * 1.9;
    S.shape(r, 0.8, (ctx, k) => {
      for (let i = 0; i < 3; i++) { const kk = 1 - ((k * 1.3 + i * 0.25) % 1); ctx.fillStyle = i % 2 ? '#b5835a' : '#ffd43b'; pxRing(ctx, x, y, R2 * kk, R2 * 0.6 * kk, true); }
    }, true);
    S.emit(r, 22, { x, y: y - 4, rx: R2, ry: R2 * 0.6, tx: x, ty: y - 4, home: 650, spread: Math.PI, v0: 2, v1: 8, life: 0.7, c: ['#ffffff', '#c8ccd4', '#8a909a', '#5a5e66'], sz: 1 });
    S.emit(r, 10, { x, y: y - 4, spread: Math.PI, v0: 25, v1: 60, drag: 6, life: 0.3, c: SFX_RAMP.electric, shape: 'spark' });
  },
  // Erupção (terra + fogo): o chão se abre em gêiseres de lava e pedras (deixa os inimigos queimando)
  'earth+fire'(S, r, x, y, R) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.4, gx = Math.round(x + Math.cos(a) * R * 0.55), gy = Math.round(y + Math.sin(a) * R * 0.35);
      S.emit(r, 9, { x: gx, y: gy, jx: 2, ang: -Math.PI / 2, spread: 0.25, v0: 60, v1: 110, g: 230, life: 0.7, c: ['#fff1a0', '#ffb13b', '#ff5a1f', '#a8321a'], sz: 2 });
    }
    S.emit(r, 10, { x, y, rx: R * 0.7, ry: R * 0.4, ang: -Math.PI / 2, spread: 1, v0: 30, v1: 70, g: 200, life: 0.7, c: SFX_RAMP.earth, sz: 2 });
    const cracks = sfxCracks(7, R);
    S.shape(r, 1.2, (ctx, k) => sfxDrawCracks(ctx, x, y, cracks, Math.min(1, k * 3), 1 - k * 0.7, '#ff7a2a'), true);
    S.emit(r, 8, { x, y, rx: R * 0.6, ry: R * 0.35, ang: -Math.PI / 2, spread: 0.4, v0: 8, v1: 20, g: -12, life: 1.1, c: SFX_RAMP.smoke, sz: 3, wob: 3 });
  },
};

// =============================================================
// Receitas (pelo id da habilidade base)
//  start(e, r) ao sair · tick(e, r, dt) enquanto dura · draw/ground(e, ctx, k) formas por cima/no chão
//  hit(h, r) no acerto · proj(ctx, p, x, y, dt, r, el) o projétil · aoe/land a área com atraso e o impacto
//  zone(z, x, y, R, dt, r) a zona enquanto dura · charge(f) a cor da energia juntando · replaces: fx genéricos que somem
// =============================================================
const SFX = SkillFx;
const sfxSpan = (dir, s) => (dir > 0 ? [-s, s] : [Math.PI - s, Math.PI + s]);
// posição ao vivo do alvo (ou a guardada)
const sfxTgt = (e, r) => (e.tgt && !e.tgt.dead && !e.tgt.ko ? SFX.body(r, e.tgt, px(e.tgt.x), px(e.tgt.y)) : e.tb);
const sfxSrc = (e, r) => (e.f && !e.f.dead && !e.f.ko ? SFX.body(r, e.f, px(e.f.x), px(e.f.y)) : e.bb);
// rachaduras no chão (linhas que saem do centro)
function sfxCracks(n, R) {
  const out = [];
  for (let i = 0; i < n; i++) {
    let a = (i / n) * SFX_TAU + Math.random() * 0.6, d = 0;
    const pts = [[0, 0]];
    while (d < R) { d += sfxRand(3, 6); a += sfxRand(-0.5, 0.5); pts.push([Math.cos(a) * Math.min(d, R), Math.sin(a) * Math.min(d, R) * 0.62]); }
    out.push(pts);
  }
  return out;
}
function sfxDrawCracks(ctx, x, y, cracks, grow, alpha, col) {
  ctx.globalAlpha = Math.max(0, alpha); ctx.fillStyle = col;
  for (const pts of cracks) {
    const n = Math.max(1, Math.round((pts.length - 1) * grow));
    for (let i = 0; i < n; i++) sfxLine(ctx, x + pts[i][0], y + pts[i][1], x + pts[i + 1][0], y + pts[i + 1][1]);
  }
  ctx.globalAlpha = 1;
}
function sfxOrb(ctx, x, y, R, outer, inner, core) {
  ctx.fillStyle = outer; pxEllipse(ctx, x, y, R, R);
  if (R > 1) { ctx.fillStyle = inner; pxEllipse(ctx, x, y, R - 1, R - 1); }
  ctx.fillStyle = core; ctx.fillRect(x - 1, y - 1, 1, 1);
}
// arco de partículas de um ponto a outro (glob, teia, semente)
function sfxLob(ctx, x0, y0, x1, y1, k, hgt, draw) {
  const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * hgt;
  draw(ctx, Math.round(x), Math.round(y));
}

// ---------------- golpes corpo a corpo ----------------
sfxDef('claw', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.3, (ctx, k) => sfxClaws(ctx, h.x, h.y - 2, k, h.dir, 3, '#ffffff', '#ff7a7a'));
  SFX.emit(r, 4, { x: h.x, y: h.y, ang: -Math.PI / 2, spread: 1.2, v0: 20, v1: 45, g: 140, life: 0.4, c: SFX_RAMP.blood });
} });
sfxDef('quickClaws', { replaces: SFX_MELEE, hit(h, r) {
  const fl = Math.random() < 0.5 ? 1 : -1;
  SFX.shape(r, 0.18, (ctx, k) => sfxClaws(ctx, h.x + fl * 2, h.y - 3, k, h.dir * fl, 2, '#ffffff', '#ffc0c0', 7));
  SFX.emit(r, 2, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 30, v1: 60, drag: 6, life: 0.16, c: SFX_RAMP.spark, shape: 'spark' });
} });
sfxDef('punch', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.25, (ctx, k) => sfxStar(ctx, h.x - h.dir * 2, h.y - 2, k, '#fff1c8', 6));
  SFX.emit(r, 5, { x: h.x, y: h.tb.foot - 1, jx: 4, spread: Math.PI, v0: 8, v1: 24, drag: 3, g: -10, life: 0.45, c: SFX_RAMP.dust, sz: 2 });
} });
sfxDef('finSlap', { replaces: SFX_MELEE, hit(h, r) {
  const [a0, a1] = sfxSpan(h.dir, 1.3);
  SFX.shape(r, 0.25, (ctx, k) => sfxCrescent(ctx, h.x - h.dir * 4, h.y - 2, 8, a0, a1, k, '#e6fbff', '#4aa8ff', 2));
  SFX.emit(r, 9, { x: h.x, y: h.y - 2, ang: -Math.PI / 2 + h.dir * 0.6, spread: 0.9, v0: 30, v1: 70, g: 170, life: 0.5, c: SFX_RAMP.water, shape: 'drop' });
} });
sfxDef('sting', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.22, (ctx, k) => {
    const L = 10 * Math.min(1, k / 0.3);
    ctx.fillStyle = '#5a4a3a'; sfxLine(ctx, h.x - h.dir * 10, h.y - 3, h.x - h.dir * 10 + h.dir * L, h.y - 2, 2);
    ctx.fillStyle = '#f0e8d8'; sfxLine(ctx, h.x - h.dir * 10, h.y - 4, h.x - h.dir * 10 + h.dir * L, h.y - 3);
    if (k > 0.3) sfxStar(ctx, h.x, h.y - 3, k, '#ff9a9a', 4, 4);
  });
  SFX.emit(r, 3, { x: h.x, y: h.y - 2, ang: Math.PI / 2, spread: 0.6, v0: 10, v1: 25, g: 120, life: 0.45, c: SFX_RAMP.blood, shape: 'drop' });
} });
sfxDef('peck', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.2, (ctx, k) => {
    ctx.fillStyle = '#ffd86a';
    for (const o of [-2, 2]) { const L = 6 * Math.min(1, k / 0.25); sfxLine(ctx, h.x - h.dir * 7, h.y - 3 + o, h.x - h.dir * 7 + h.dir * L, h.y - 3 + o * 0.4); }
  });
  SFX.emit(r, 2, { x: h.x, y: h.y - 4, spread: Math.PI, v0: 15, v1: 30, g: 40, drag: 2, life: 0.7, c: SFX_RAMP.bone, shape: 'feather', wob: 8 });
} });
sfxDef('whip tentacleLash chainLash', { replaces: SFX_MELEE, hit(h, r) {
  const B = h.base, chain = B === 'chainLash', tent = B === 'tentacleLash';
  const col = chain ? '#b8b8c8' : tent ? '#b46ad8' : '#d8b88a', sx = h.sx + h.dir * 4, sy = h.sy - 2;
  SFX.shape(r, 0.3, (ctx, k) => {
    const g = Math.min(1, k / 0.3), ex = sx + (h.x - sx) * g, ey = sy + (h.y - 2 - sy) * g, cx = (sx + ex) / 2, cy = Math.min(sy, ey) - 9;
    ctx.fillStyle = col;
    for (let i = 0; i <= 18; i++) {
      if (chain && i % 3 === 2) continue;
      const t = i / 18, bx = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * ex, by = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ey;
      ctx.fillRect(Math.round(bx), Math.round(by), i > 4 ? 2 : 1, tent && i % 4 === 0 ? 3 : 2);
    }
    if (k > 0.25) sfxStar(ctx, Math.round(ex), Math.round(ey), k, '#ffffff', 5, 6);
  });
  if (tent) SFX.emit(r, 6, { x: h.x, y: h.y - 2, ang: -Math.PI / 2, spread: 1.2, v0: 20, v1: 50, g: 150, life: 0.5, c: SFX_RAMP.poison, shape: 'drop' });
  if (h.ab.dmg === 'elemental') SFX.elBurst(r, h.x, h.y - 2, h.el, 6, 0.6);
} });
sfxDef('elementalTouch', { replaces: SFX_MELEE, hit(h, r) {
  SFX.elBurst(r, h.x, h.y - 2, h.el, 11, 0.8);
  SFX.shape(r, 0.22, (ctx, k) => sfxStar(ctx, h.x, h.y - 2, k, sfxElCol(h.el, 'light'), 5, 6));
} });
sfxDef('wingBuffet', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.35, (ctx, k) => {
    ctx.fillStyle = '#eaf6f2';
    for (let i = 0; i < 3; i++) { const off = k * 12 + i * 3; sfxArc(ctx, h.x - h.dir * 10 + h.dir * off, h.y - 4 + (i - 1) * 3, 4, 3, h.dir > 0 ? -1 : Math.PI - 1, h.dir > 0 ? 1 : Math.PI + 1); }
  });
  SFX.emit(r, 3, { x: h.x - h.dir * 4, y: h.y - 4, ang: h.dir > 0 ? 0 : Math.PI, spread: 0.6, v0: 20, v1: 45, g: 20, drag: 2, life: 0.8, c: SFX_RAMP.bone, shape: 'feather', wob: 8 });
} });
sfxDef('bladeArm', { replaces: SFX_MELEE, hit(h, r) {
  const [a0, a1] = sfxSpan(h.dir, 1.3);
  SFX.shape(r, 0.25, (ctx, k) => sfxCrescent(ctx, h.x - h.dir * 3, h.y - 3, 10, a0, a1, k, '#ffffff', '#7fdcff', 2));
  SFX.emit(r, 3, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 30, v1: 70, drag: 6, life: 0.2, c: SFX_RAMP.spark, shape: 'spark' });
} });
sfxDef('mercyStrike', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.42, (ctx, k) => {
    const L = 9 * Math.min(1, k / 0.25), x = h.x, y = h.y - 2;
    ctx.fillStyle = '#7a0e18'; sfxLine(ctx, x - L + 1, y - L, x + L + 1, y + L, 2); sfxLine(ctx, x + L + 1, y - L, x - L + 1, y + L, 2);
    ctx.fillStyle = '#ff5050'; sfxLine(ctx, x - L, y - L, x + L, y + L); sfxLine(ctx, x + L, y - L, x - L, y + L);
  });
  SFX.emit(r, 8, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 25, v1: 60, g: 130, life: 0.5, c: SFX_RAMP.blood });
} });
sfxDef('shieldBash', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.3, (ctx, k) => {
    const x = Math.round(h.x - h.dir * 6), y = Math.round(h.y - 7), g = Math.round(Math.min(1, k / 0.2) * 2);
    ctx.fillStyle = '#2a2a38'; ctx.fillRect(x - 3 - g, y - 1, 7 + g * 2, 8);
    ctx.fillStyle = '#c9a86b'; ctx.fillRect(x - 2 - g, y, 5 + g * 2, 5); ctx.fillRect(x - 1 - g, y + 5, 3 + g * 2, 1);
    ctx.fillStyle = '#fff1c8'; ctx.fillRect(x - 1, y + 1, 1, 2);
    ctx.fillStyle = '#fff1c8'; pxRing(ctx, h.x, h.y, 4 + k * 9, (4 + k * 9) * 0.6, true);
  });
  SFX.emit(r, 4, { x: h.x, y: h.tb.foot - 1, jx: 4, spread: Math.PI, v0: 8, v1: 20, drag: 3, g: -10, life: 0.4, c: SFX_RAMP.dust, sz: 2 });
} });
SFX.lifeDrain = function (r, h, n) {
  if (!h.sb) return;
  this.emit(r, n, { x: h.x, y: h.y - 2, rx: 4, ry: 3, spread: Math.PI, v0: 10, v1: 30, life: 1, c: SFX_RAMP.blood, sz: 1, tx: h.sx, ty: h.sy - 2, home: 340 });
};
sfxDef('fierceBite vampBite venomFang corrosiveBite', { replaces: SFX_MELEE, hit(h, r) {
  const B = h.base, col = B === 'venomFang' ? '#efffc0' : B === 'corrosiveBite' ? '#f8ffc0' : '#ffffff';
  SFX.shape(r, 0.32, (ctx, k) => sfxJaws(ctx, h.x, h.y - 1, k, col, B === 'fierceBite' ? 6 : 5));
  if (B === 'fierceBite') SFX.emit(r, 6, { x: h.x, y: h.y, ang: -Math.PI / 2, spread: 1.4, v0: 20, v1: 50, g: 140, life: 0.45, c: SFX_RAMP.blood });
  if (B === 'vampBite') SFX.lifeDrain(r, h, 7);
  if (B === 'venomFang') {
    SFX.emit(r, 6, { x: h.x, y: h.y + 1, rx: 4, ry: 2, ang: Math.PI / 2, spread: 0.3, v0: 6, v1: 14, g: 120, life: 0.6, c: SFX_RAMP.venom, shape: 'drop' });
    SFX.emit(r, 4, { x: h.x, y: h.y - 2, rx: 4, ry: 3, ang: -Math.PI / 2, spread: 0.4, v0: 8, v1: 16, life: 0.7, c: SFX_RAMP.venom, shape: 'bubble', wob: 6 });
  }
  if (B === 'corrosiveBite') {
    SFX.emit(r, 7, { x: h.x, y: h.y - 2, rx: 5, ry: 4, ang: -Math.PI / 2, spread: 0.5, v0: 6, v1: 16, life: 0.7, c: SFX_RAMP.acid, shape: 'bubble', wob: 6 });
    SFX.emit(r, 4, { x: h.x, y: h.y - 4, ang: -Math.PI / 2, spread: 0.6, v0: 8, v1: 16, g: -10, life: 0.6, c: SFX_RAMP.smoke, sz: 2 });
  }
} });
sfxDef('vampTouch', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.25, (ctx, k) => sfxClaws(ctx, h.x, h.y - 2, k, h.dir, 2, '#ffd0d0', '#c01a2a', 8));
  SFX.lifeDrain(r, h, 5);
} });
sfxDef('drillPeck', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.3, (ctx, k) => {
    ctx.fillStyle = '#ffd86a';
    for (let i = 0; i < 12; i++) { const a = i * 0.9 + k * 22, d = 8 - i * 0.55; ctx.fillRect(Math.round(h.x - h.dir * d), Math.round(h.y - 3 + Math.sin(a) * 2.5), 1, 1); }
  });
  SFX.emit(r, 6, { x: h.x, y: h.y - 2, ang: h.dir > 0 ? 0 : Math.PI, spread: 0.8, v0: 30, v1: 70, g: 160, life: 0.4, c: ['#ffd0a0', '#ffae5c', '#8a6a3a'] });
} });
sfxDef('headbutt', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.3, (ctx, k) => sfxStar(ctx, h.x - h.dir * 3, h.y - 4, k, '#fff1c8', 7));
  SFX.emit(r, 3, { x: h.x, y: h.tb.top, ang: -Math.PI / 2, spread: 0.8, v0: 15, v1: 30, g: 60, life: 0.6, c: SFX_RAMP.gold, shape: 'star' });
} });
sfxDef('jellySting', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.22, (ctx, k) => {
    const L = 8 * Math.min(1, k / 0.3);
    ctx.fillStyle = '#c8fff4'; sfxLine(ctx, h.x - h.dir * 8, h.y - 1, h.x - h.dir * 8 + h.dir * L, h.y - 3);
    ctx.fillStyle = '#3fd6c0'; ctx.fillRect(h.x - 1, h.y - 3, 2, 2);
  });
  SFX.emit(r, 3, { x: h.x, y: h.y - 2, rx: 3, ry: 2, ang: -Math.PI / 2, spread: 0.4, v0: 8, v1: 16, life: 0.7, c: SFX_RAMP.toxin, shape: 'bubble', wob: 6 });
  SFX.emit(r, 3, { x: h.x, y: h.y, ang: Math.PI / 2, spread: 0.4, v0: 5, v1: 12, g: 90, life: 0.5, c: SFX_RAMP.toxin, shape: 'drop' });
} });
sfxDef('chillTouch', { replaces: SFX_MELEE, hit(h, r) {
  SFX.emit(r, 4, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 10, v1: 30, drag: 3, life: 0.6, c: SFX_RAMP.frost, shape: 'plus' });
  SFX.emit(r, 3, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 10, v1: 30, drag: 3, life: 0.6, c: SFX_RAMP.frost, shape: 'star' });
  SFX.emit(r, 4, { x: h.x, y: h.y, rx: 5, ry: 3, ang: -Math.PI / 2, spread: 0.5, v0: 3, v1: 8, life: 0.8, c: ['#ffffff', '#e6f8ff', '#b8e6ff'], sz: 2 });
} });
sfxDef('piercingStinger', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.25, (ctx, k) => {
    const g = Math.min(1, k / 0.25), x0 = h.x - h.dir * 10, x1 = h.x + h.dir * (6 + 10 * g);
    ctx.fillStyle = '#8a6ad0'; sfxLine(ctx, x0, h.y - 2, x1, h.y - 2, 2);
    ctx.fillStyle = '#ffffff'; sfxLine(ctx, x0, h.y - 2, x1, h.y - 2); ctx.fillRect(Math.round(x1), h.y - 3, 1, 3);
  });
  SFX.emit(r, 5, { x: h.x + h.dir * 4, y: h.y - 2, ang: h.dir > 0 ? 0 : Math.PI, spread: 0.5, v0: 30, v1: 70, g: 150, life: 0.35, c: ['#ffd0a0', '#c8a878', '#8a7a5a'] });
} });

// ---------------- projéteis ----------------
sfxDef('elementalBolt scatterShot', {
  proj(ctx, p, x, y, dt, r, el) {
    const small = SFX.baseOf(p.ab) === 'scatterShot', R0 = small ? 1 : 2, back = Math.atan2(-p.dy, -p.dx);
    switch (el) {
      case 'fire':
        SFX.emit(r, (small ? 25 : 70) * dt, { x, y, ang: back, spread: 0.5, v0: 8, v1: 22, g: -30, life: 0.32, c: SFX_RAMP.fire, sz: small ? 2 : 3, shrink: true });
        if (!small) for (let i = 3; i >= 1; i--) { ctx.fillStyle = i > 2 ? '#c23a1a' : '#ff5a1f'; pxEllipse(ctx, Math.round(x - p.dx * i * 2.2), Math.round(y - p.dy * i * 2.2), Math.max(1, 3 - i * 0.7), Math.max(1, 3 - i * 0.7)); }
        sfxOrb(ctx, x, y, small ? 1 : 3, '#ff5a1f', '#ffb13b', '#fff6c2'); break;
      case 'water':
        SFX.emit(r, (small ? 15 : 36) * dt, { x, y, ang: back, spread: 0.6, v0: 5, v1: 15, g: 100, life: 0.35, c: SFX_RAMP.water, shape: 'drop' });
        sfxOrb(ctx, x, y, small ? 1 : 3, '#1f5a9c', '#6fd0ff', '#ffffff'); ctx.fillStyle = '#e6fbff'; ctx.fillRect(x - 1, y - 2, 2, 1); break;
      case 'electric':
        SFX.emit(r, (small ? 20 : 45) * dt, { x, y, spread: Math.PI, v0: 25, v1: 55, drag: 8, life: 0.15, c: SFX_RAMP.electric, shape: 'spark' });
        ctx.fillStyle = '#fff36b';
        for (let i = 0; i < 2; i++) { const a = Math.random() * SFX_TAU; sfxBolt(ctx, x, y, x + Math.cos(a) * (R0 + 5), y + Math.sin(a) * (R0 + 5), 1.5, 2); }
        sfxOrb(ctx, x, y, small ? 1 : 3, '#e0a020', '#fff36b', '#ffffff'); break;
      case 'earth': {
        SFX.emit(r, (small ? 10 : 22) * dt, { x, y, ang: back, spread: 0.6, v0: 3, v1: 10, drag: 2, life: 0.4, c: SFX_RAMP.dust });
        const s = small ? 1 : 3, sp = Math.floor(performance.now() / 90) % 2;
        ctx.fillStyle = '#5a4426'; ctx.fillRect(x - s, y - s + 1, s * 2 + 1, s * 2);
        ctx.fillStyle = '#8a6a3a'; ctx.fillRect(x - s + 1, y - s, s * 2 - 1, s * 2);
        ctx.fillStyle = '#d8b880'; ctx.fillRect(x - s + 1 + sp, y - s + sp, 1, 1);
        break;
      }
      default: sfxOrb(ctx, x, y, R0, '#c8d0e0', '#ffffff', '#ffffff');
    }
  },
  hit(h, r) { SFX.elBurst(r, h.x, h.y - 2, h.el, SFX.baseOf(h.ab) === 'scatterShot' ? 5 : 10, 0.7); },
});
sfxDef('spectralOrb', {
  proj(ctx, p, x, y, dt, r) {
    SFX.emit(r, 35 * dt, { x, y, ang: Math.atan2(-p.dy, -p.dx), spread: 0.7, v0: 4, v1: 12, life: 0.5, c: SFX_RAMP.ghost, wob: 10 });
    sfxOrb(ctx, x, y, 3, '#8a7ae0', '#d4dcff', '#ffffff');
    ctx.fillStyle = '#3a2860'; ctx.fillRect(x - 1, y - 1, 1, 1); ctx.fillRect(x + 1, y - 1, 1, 1);
  },
  hit(h, r) {
    SFX.emit(r, 10, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 15, v1: 40, drag: 3, life: 0.6, c: SFX_RAMP.ghost, wob: 8 });
    SFX.shape(r, 0.35, (ctx, k) => { ctx.fillStyle = '#c8d4ff'; pxRing(ctx, h.x, h.y - 2, 3 + k * 8, (3 + k * 8) * 0.7, false); });
  },
});
sfxDef('lifePulse', {
  proj(ctx, p, x, y, dt, r) {
    SFX.emit(r, 25 * dt, { x, y, ang: Math.atan2(-p.dy, -p.dx), spread: 0.5, v0: 4, v1: 10, life: 0.4, c: SFX_RAMP.heal });
    sfxOrb(ctx, x, y, 2, '#2fbf5f', '#6dff8b', '#f0fff4');
    ctx.fillStyle = '#ffffff'; sfxGlyph(ctx, 'plus', x - 1, y - 5);
  },
  hit(h, r) { SFX.emit(r, 6, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 15, v1: 30, drag: 3, life: 0.5, c: SFX_RAMP.heal, shape: 'plus' }); },
});
sfxDef('acidSpit poisonSpit', {
  proj(ctx, p, x, y, dt, r) {
    const R = SFX.baseOf(p.ab) === 'acidSpit' ? SFX_RAMP.acid : SFX_RAMP.venom;
    SFX.emit(r, 30 * dt, { x, y: y + 1, ang: Math.PI / 2, spread: 0.4, v0: 2, v1: 8, g: 120, life: 0.35, c: R, shape: 'drop' });
    ctx.fillStyle = R[3]; ctx.fillRect(x - 2, y - 1, 4, 3);
    ctx.fillStyle = R[1]; ctx.fillRect(x - 1, y - 2, 3, 3);
    ctx.fillStyle = R[0]; ctx.fillRect(x, y - 1, 1, 1);
  },
  hit(h, r) {
    const R = SFX.baseOf(h.ab) === 'acidSpit' ? SFX_RAMP.acid : SFX_RAMP.venom;
    SFX.emit(r, 8, { x: h.x, y: h.y - 2, ang: -Math.PI / 2, spread: 1.4, v0: 20, v1: 45, g: 150, life: 0.5, c: R, shape: 'drop' });
    SFX.emit(r, 4, { x: h.x, y: h.y - 2, rx: 4, ry: 3, ang: -Math.PI / 2, spread: 0.4, v0: 6, v1: 14, life: 0.7, c: R, shape: 'bubble', wob: 6 });
  },
});
sfxDef('jet', {
  proj(ctx, p, x, y, dt, r, el) {
    el = el || 'water';
    const R = sfxRamp(el), L = 8, back = Math.atan2(-p.dy, -p.dx);
    for (let i = L; i >= 0; i--) {
      ctx.fillStyle = R[Math.min(R.length - 1, Math.floor((i / L) * R.length))];
      const w = i < 3 ? 2 : 1;
      ctx.fillRect(Math.round(x - p.dx * i * 1.6), Math.round(y - p.dy * i * 1.6) - (w >> 1), w, w);
    }
    if (el === 'fire') SFX.emit(r, 45 * dt, { x, y, ang: -Math.PI / 2, spread: 0.5, v0: 5, v1: 15, g: -30, life: 0.25, c: SFX_RAMP.fire, sz: 2, shrink: true });
    else if (el === 'electric') { ctx.fillStyle = '#fffbd0'; sfxBolt(ctx, x - p.dx * 13, y - p.dy * 13, x, y, 2, 3); }
    else if (el === 'earth') SFX.emit(r, 30 * dt, { x, y, ang: back, spread: 0.4, v0: 5, v1: 15, g: 60, life: 0.3, c: SFX_RAMP.sand });
    else SFX.emit(r, 35 * dt, { x, y, ang: back, spread: 0.5, v0: 5, v1: 15, g: 120, life: 0.3, c: SFX_RAMP.water, shape: 'drop' });
  },
  hit(h, r) { SFX.elBurst(r, h.x, h.y - 2, h.el || 'water', 9, 0.7); },
});
sfxDef('snipe', {
  start(e, r) { SFX.flashAt(r, e.mx, e.my, 0.12, '#fff6c2', 4); },
  proj(ctx, p, x, y) {
    ctx.fillStyle = '#ffe066';
    for (let i = 0; i < 12; i++) { ctx.globalAlpha = 1 - i / 13; ctx.fillRect(Math.round(x - p.dx * i * 1.6), Math.round(y - p.dy * i * 1.6), 1, 1); }
    ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y, 2, 1);
  },
  hit(h, r) {
    SFX.shape(r, 0.25, (ctx, k) => sfxStar(ctx, h.x, h.y - 3, k, '#ffe066', 6, 4));
    SFX.emit(r, 6, { x: h.x, y: h.y - 3, spread: Math.PI, v0: 30, v1: 70, drag: 6, life: 0.25, c: SFX_RAMP.spark, shape: 'spark' });
  },
});
sfxDef('featherDart featherStorm', {
  proj(ctx, p, x, y, dt, r, el) {
    const ang = Math.atan2(p.dy, p.dx), cx = Math.cos(ang), cy = Math.sin(ang), big = SFX.baseOf(p.ab) === 'featherStorm' ? 1.4 : 1;
    ctx.fillStyle = '#f4f0e6'; sfxLine(ctx, x - cx * 4 * big, y - cy * 4 * big, x, y);
    ctx.fillStyle = '#c8c0b0'; sfxLine(ctx, x - cx * 4 * big - cy * 1.5, y - cy * 4 * big + cx * 1.5, x - cx - cy, y - cy + cx);
    ctx.fillStyle = el ? sfxElCol(el) : '#ffe066'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    SFX.emit(r, 10 * dt, { x, y, ang: ang + Math.PI, spread: 0.3, v0: 4, v1: 8, life: 0.3, c: SFX_RAMP.wind });
  },
  hit(h, r) { SFX.emit(r, 3, { x: h.x, y: h.y - 3, spread: Math.PI, v0: 12, v1: 30, g: 30, drag: 2, life: 0.8, c: SFX_RAMP.bone, shape: 'feather', wob: 8 }); },
});
sfxDef('quillVolley urchinVolley', {
  proj(ctx, p, x, y) {
    const ur = SFX.baseOf(p.ab) === 'urchinVolley', ang = Math.atan2(p.dy, p.dx), cx = Math.cos(ang), cy = Math.sin(ang);
    ctx.fillStyle = ur ? '#241c30' : '#efe8d6'; sfxLine(ctx, x - cx * 4, y - cy * 4, x, y);
    ctx.fillStyle = ur ? '#3fd6c0' : '#ffffff'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  },
  hit(h, r) {
    if (SFX.baseOf(h.ab) === 'urchinVolley') SFX.emit(r, 2, { x: h.x, y: h.y - 2, rx: 3, ry: 2, ang: -Math.PI / 2, spread: 0.4, v0: 6, v1: 12, life: 0.6, c: SFX_RAMP.toxin, shape: 'bubble', wob: 6 });
    else SFX.emit(r, 3, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 15, v1: 30, g: 100, life: 0.4, c: SFX_RAMP.blood });
  },
});
sfxDef('pebbleToss', {
  proj(ctx, p, x, y) {
    const sp = Math.floor(performance.now() / 80) % 2;
    ctx.fillStyle = '#5a4a30'; ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = '#8a7a5a'; ctx.fillRect(x - 1 + sp, y - 1, 2, 2);
    ctx.fillStyle = '#d8c8a0'; ctx.fillRect(x - 1 + sp, y - 1, 1, 1);
  },
  hit(h, r) { SFX.emit(r, 5, { x: h.x, y: h.y - 2, ang: -Math.PI / 2, spread: 1.2, v0: 25, v1: 50, g: 180, life: 0.45, c: SFX_RAMP.earth }); },
});
// Telecinese sem objeto por perto: orbe psíquico
sfxDef('psyOrb', {
  proj(ctx, p, x, y, dt, r) {
    SFX.emit(r, 20 * dt, { x, y, ang: Math.atan2(-p.dy, -p.dx), spread: 0.6, v0: 4, v1: 10, life: 0.4, c: SFX_RAMP.psy });
    sfxOrb(ctx, x, y, 3, '#c08bff', '#ff9ad5', '#ffffff');
    ctx.fillStyle = '#ffe8ff'; pxRing(ctx, x, y, 4 + (performance.now() / 60) % 3, 3, true);
  },
  hit(h, r) { SFX.shape(r, 0.35, (ctx, k) => sfxRings(ctx, h.x, h.y - 2, 12, k, 2, '#ff9ad5', 0.8)); },
});
sfxDef('telekinesis', { hit(h, r) { SFX.shape(r, 0.35, (ctx, k) => sfxRings(ctx, h.x, h.y - 2, 12, k, 2, '#ff9ad5', 0.8)); SFX.emit(r, 6, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 20, v1: 45, g: 160, life: 0.45, c: SFX_RAMP.earth }); } });
// Onda: uma crista do elemento varrendo o chão
sfxDef('wave', {
  proj(ctx, p, x, y, dt, r, el) {
    const w = Math.round((p.radius || 14) * RS) + 1, R = sfxRamp(el), nx = -p.dy, ny = p.dx, t = performance.now() / 70;
    for (let i = -w; i <= w; i++) {
      const bx = Math.round(x + nx * i - p.dx * Math.abs(i) * 0.35), by = Math.round(y + 2 + ny * i - p.dy * Math.abs(i) * 0.35);
      const tall = el === 'fire' ? 3 + Math.round((Math.sin(t + i * 1.7) + 1) * 1.5) : el === 'water' ? 4 - Math.round(Math.abs(i) / w * 2) : el === 'electric' ? 2 : 3;
      ctx.fillStyle = R[Math.abs(i) < 2 ? 1 : 2]; ctx.fillRect(bx, by - tall, 1, tall + 1);
      ctx.fillStyle = R[0]; ctx.fillRect(bx, by - tall, 1, 1);
      if (el === 'electric' && Math.random() < 0.25) { ctx.fillStyle = '#ffffff'; ctx.fillRect(bx, by - tall - 1 - Math.round(Math.random() * 2), 1, 1); }
      if (el === 'earth' && Math.abs(i) % 3 === 0) { ctx.fillStyle = '#5a4426'; ctx.fillRect(bx, by - tall - 1, 2, 1); }
    }
    const opt = { x, y: y + 1, x2: x + nx * w * 2, y2: y + 1 + ny * w * 2 };
    opt.x -= nx * w; opt.y -= ny * w; opt.x2 -= nx * w; opt.y2 -= ny * w;
    if (el === 'fire') SFX.emit(r, 70 * dt, Object.assign(opt, { ang: -Math.PI / 2, spread: 0.4, v0: 8, v1: 20, g: -25, life: 0.35, c: SFX_RAMP.fire, sz: 2, shrink: true }));
    else if (el === 'water') SFX.emit(r, 60 * dt, Object.assign(opt, { ang: -Math.PI / 2, spread: 0.8, v0: 15, v1: 35, g: 140, life: 0.4, c: SFX_RAMP.foam, shape: 'drop' }));
    else if (el === 'electric') SFX.emit(r, 50 * dt, Object.assign(opt, { spread: Math.PI, v0: 20, v1: 45, drag: 8, life: 0.15, c: SFX_RAMP.electric, shape: 'spark' }));
    else SFX.emit(r, 45 * dt, Object.assign(opt, { ang: -Math.PI / 2, spread: 0.9, v0: 10, v1: 30, g: 150, life: 0.4, c: SFX_RAMP.earth, sz: 2 }));
  },
  hit(h, r) { SFX.elBurst(r, h.x, h.y - 2, h.el, 8, 0.7); },
});

// ---------------- cones ----------------
// sai da boca de quem usa, abrindo no ângulo da habilidade (o mesmo do acerto)
function sfxConeInit(e) {
  e.len = ((e.ab.range || 60) + (e.f ? e.f.radius : 10)) * RS;
  e.half = (e.ab.angle || 50) * Math.PI / 360;
}
function sfxConeEmit(r, e, dt) {
  const v = e.len / 0.3, base = { x: e.mx, y: e.my, ang: e.ang, spread: e.half * 0.85 };
  switch (e.el) {
    case 'fire':
      SFX.emit(r, 280 * dt, Object.assign({}, base, { v0: v * 0.75, v1: v * 1.2, g: -25, drag: 0.6, life: 0.34, c: SFX_RAMP.fire, sz: 3, shrink: true }));
      SFX.emit(r, 40 * dt, Object.assign({}, base, { v0: v * 0.6, v1: v * 1.1, g: 30, life: 0.4, c: SFX_RAMP.ember, shape: 'spark' }));
      break;
    case 'water':
      SFX.emit(r, 220 * dt, Object.assign({}, base, { v0: v * 0.6, v1: v * 1.05, g: 90, life: 0.34, c: SFX_RAMP.water, shape: 'drop' }));
      SFX.emit(r, 70 * dt, Object.assign({}, base, { spread: e.half * 0.5, v0: v * 0.8, v1: v * 1.1, life: 0.3, c: SFX_RAMP.foam, sz: 2, shrink: true }));
      break;
    case 'electric':
      SFX.emit(r, 110 * dt, Object.assign({}, base, { v0: v * 0.8, v1: v * 1.25, drag: 1.5, life: 0.25, c: SFX_RAMP.electric, shape: 'spark', len: 0.04 }));
      break;
    case 'earth':
      // rajada de pedras e cascalho escuros, com poeira
      SFX.emit(r, 150 * dt, Object.assign({}, base, { v0: v * 0.7, v1: v * 1.15, drag: 0.6, life: 0.36, c: ['#a07c48', '#7a5a30', '#5a3e1e', '#3e2a14'], sz: 2 }));
      SFX.emit(r, 55 * dt, Object.assign({}, base, { v0: v * 0.75, v1: v * 1.1, g: 110, life: 0.42, c: ['#e0c088', '#6a4c26', '#4a3418', '#3e2a14'], sz: 3 }));
      SFX.emit(r, 40 * dt, Object.assign({}, base, { v0: v * 0.45, v1: v * 0.85, drag: 1.4, g: -6, life: 0.6, c: ['#b0a080', '#8a7a5e', '#6a5c46'], sz: 4, shrink: true }));
      break;
    default:
      SFX.emit(r, 120 * dt, Object.assign({}, base, { v0: v * 0.6, v1: v, life: 0.3, c: SFX_RAMP.sound }));
  }
}
sfxDef('breath channelBreath', {
  life: 0.5, replaces: ['cone'],
  charge(f) { return sfxRamp(f.element); },
  start(e) { sfxConeInit(e); if (e.base === 'channelBreath') e.life = (e.ab.duration || 1.6) + 0.5; },
  tick(e, r, dt) {
    const chan = e.base === 'channelBreath', a = e.f && e.f.action;
    e.on = chan ? !!(a && a.type === 'channel' && !e.f.ko) : e.t < 0.32;
    if (!e.on) return;
    if (chan) {
      e.ang = a.ang;
      const bb = SFX.body(r, e.f, px(e.f.x), px(e.f.y)), m = SFX.mouth(bb, bb.x + Math.cos(a.ang) * 10);
      e.mx = m.x; e.my = m.y; e.x = bb.x; e.y = bb.foot;
    }
    sfxConeEmit(r, e, dt);
  },
  ground(e, ctx) {
    if (!e.on) return;
    ctx.globalAlpha = e.el === 'fire' ? 0.2 : 0.13; ctx.fillStyle = sfxElCol(e.el);
    sfxWedge(ctx, e.x, e.y, e.len * 0.95, e.ang, e.half);
    ctx.globalAlpha = 1;
  },
  draw(e, ctx) {
    if (!e.on || e.el !== 'electric' || Math.random() < 0.2) return;
    // raios em leque
    for (let i = 0; i < 4; i++) {
      const a = e.ang + (Math.random() - 0.5) * 2 * e.half * 0.9, L = e.len * sfxRand(0.6, 1.05);
      ctx.fillStyle = i ? '#fff36b' : '#ffffff';
      sfxBolt(ctx, e.mx, e.my, e.mx + Math.cos(a) * L, e.my + Math.sin(a) * L, 3, 5, i ? 1 : 2);
    }
  },
  hit(h, r) { if (Math.random() < 0.5) SFX.elBurst(r, h.x, h.y - 2, h.el, 4, 0.5); },
});
sfxDef('sonicScream', {
  life: 0.55, replaces: ['cone'],
  start(e, r) { sfxConeInit(e); SFX.emit(r, 6, { x: e.mx, y: e.my, ang: e.ang, spread: e.half, v0: 40, v1: 90, drag: 4, life: 0.4, c: SFX_RAMP.sound, shape: 'spark' }); },
  draw(e, ctx, k) {
    for (let i = 0; i < 4; i++) {
      const kk = k * 1.3 - i * 0.14;
      if (kk <= 0 || kk > 1) continue;
      const R = e.len * kk;
      ctx.globalAlpha = 1 - kk * 0.8; ctx.fillStyle = i % 2 ? '#d8e2ea' : '#ffffff';
      sfxArc(ctx, e.mx, e.my, R, R * 0.85, e.ang - e.half, e.ang + e.half);
      sfxArc(ctx, e.mx, e.my, R - 1, R * 0.85 - 1, e.ang - e.half * 0.7, e.ang + e.half * 0.7);
    }
  },
  hit(h, r) { SFX.shape(r, 0.3, (ctx, k) => { ctx.fillStyle = '#ffffff'; for (const s of [-1, 1]) sfxArc(ctx, h.x + s * 3, h.y - 3, 3 + k * 3, 4 + k * 3, s > 0 ? -1 : Math.PI - 1, s > 0 ? 1 : Math.PI + 1); }); },
});
sfxDef('inkSpray', {
  life: 1.7, replaces: ['cone'],
  start(e) {
    sfxConeInit(e);
    e.splats = [];
    for (let i = 0; i < 8; i++) {
      const a = e.ang + (Math.random() - 0.5) * 2 * e.half * 0.8, d = e.len * sfxRand(0.4, 1);
      e.splats.push({ x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d * 0.9, s: sfxRand(1.5, 3.4), at: 0.1 + (d / e.len) * 0.22 });
    }
  },
  tick(e, r, dt) { if (e.t < 0.3) SFX.emit(r, 140 * dt, { x: e.mx, y: e.my, ang: e.ang, spread: e.half * 0.8, v0: e.len / 0.35 * 0.6, v1: e.len / 0.35, g: 40, life: 0.32, c: SFX_RAMP.ink, sz: 2 }); },
  ground(e, ctx) {
    for (const s of e.splats) {
      if (e.t < s.at) continue;
      ctx.globalAlpha = Math.min(1, (e.life - e.t) / 0.5) * 0.85;
      ctx.fillStyle = '#1c1626'; pxEllipse(ctx, s.x, s.y, s.s, s.s * 0.6);
      ctx.fillStyle = '#4a4058'; ctx.fillRect(Math.round(s.x - s.s * 0.4), Math.round(s.y - 1), 1, 1);
    }
    ctx.globalAlpha = 1;
  },
  hit(h, r) { SFX.emit(r, 6, { x: h.x, y: h.y - 4, rx: 4, ry: 3, ang: Math.PI / 2, spread: 0.4, v0: 4, v1: 10, g: 60, life: 0.7, c: SFX_RAMP.ink, sz: 2 }); },
});

// ---------------- em volta de quem usa ----------------
sfxDef('roar', {
  life: 0.6, replaces: ['ring'],
  start(e, r) {
    e.R = ((e.ab.radius || 60) + (e.f ? e.f.radius : 10)) * RS;
    SFX.emit(r, 10, { x: e.x, y: e.y, rx: 6, ry: 3, spread: Math.PI, v0: 20, v1: 50, drag: 3, life: 0.5, c: SFX_RAMP.dust, sz: 2 });
  },
  draw(e, ctx, k) {
    sfxRings(ctx, e.x, e.y - 2, e.R, k, 3, '#ffe0c0', 0.62);
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * SFX_TAU + 0.3, d0 = 5 + k * 10, d1 = d0 + 4;
      sfxLine(ctx, e.mx + Math.cos(a) * d0, e.my + Math.sin(a) * d0 * 0.7, e.mx + Math.cos(a) * d1, e.my + Math.sin(a) * d1 * 0.7);
    }
  },
  hit(h, r) { SFX.emit(r, 1, { x: h.x, y: h.tb.top - 2, ang: Math.PI / 2, spread: 0.1, v0: 8, v1: 10, life: 0.6, c: SFX_RAMP.wither, shape: 'chev', flip: false }); },
});
sfxDef('blindingFlash', {
  life: 0.5, replaces: ['flash', 'ring'],
  start(e, r) { e.R = ((e.ab.radius || 60) + 10) * RS; SFX.emit(r, 14, { x: e.bb.x, y: e.bb.y, spread: Math.PI, v0: 40, v1: 90, drag: 5, life: 0.35, c: SFX_RAMP.holy, shape: 'spark' }); },
  draw(e, ctx, k) {
    const R = e.R * Math.min(1, k * 2.2);
    ctx.globalAlpha = Math.max(0, 0.55 - k * 0.6); ctx.fillStyle = '#fffbe0'; pxEllipse(ctx, e.bb.x, e.bb.y, R, R * 0.7);
    ctx.globalAlpha = Math.max(0, 1 - k); ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 8; i++) { const a = (i / 8) * SFX_TAU, L = 6 + k * 18 * (i % 2 ? 0.6 : 1); sfxLine(ctx, e.bb.x + Math.cos(a) * 3, e.bb.y + Math.sin(a) * 3, e.bb.x + Math.cos(a) * L, e.bb.y + Math.sin(a) * L * 0.8); }
  },
  hit(h, r) { SFX.emit(r, 3, { x: h.x, y: h.tb.top + 3, jx: 3, ang: -Math.PI / 2, spread: 0.6, v0: 3, v1: 8, life: 0.7, c: SFX_RAMP.ink }); },
});
// rastro de giro (cauda, foice, giro de lâminas): o arco mais forte na ponta
function sfxSweep(ctx, x, y, R, head, len, core, edge) {
  const n = Math.max(10, Math.round(R * len * 0.9));
  for (let i = 0; i < n; i++) {
    const t = i / n, a = head - len * (1 - t);
    ctx.globalAlpha = 0.25 + 0.75 * t; ctx.fillStyle = t > 0.75 ? core : edge;
    ctx.fillRect(Math.round(x + Math.cos(a) * R), Math.round(y + Math.sin(a) * R * 0.6), 2, 1);
  }
  ctx.globalAlpha = 1;
}
sfxDef('tailSwipe reap', {
  life: 0.42, replaces: ['ring'],
  start(e, r) {
    e.R = ((e.ab.radius || 40) + (e.f ? e.f.radius : 10)) * RS;
    if (e.base === 'tailSwipe') SFX.emit(r, 9, { x: e.x, y: e.y, rx: e.R * 0.8, ry: e.R * 0.5, spread: Math.PI, v0: 10, v1: 25, drag: 3, g: -8, life: 0.5, c: SFX_RAMP.dust, sz: 2 });
  },
  draw(e, ctx, k) {
    const reap = e.base === 'reap', g = Math.min(1, k / 0.6), head = (e.dir > 0 ? -Math.PI * 0.6 : -Math.PI * 0.4) + e.dir * SFX_TAU * g;
    sfxSweep(ctx, e.x, e.y - 3, e.R, head, Math.min(2.6, 0.5 + g * 3) * e.dir, reap ? '#ff5050' : '#ffffff', reap ? '#7a0e18' : '#d8c8a8');
  },
  hit(h, r) {
    if (SFX.baseOf(h.ab) === 'reap') { SFX.lifeDrain(r, h, 4); SFX.emit(r, 3, { x: h.x, y: h.y, spread: Math.PI, v0: 15, v1: 35, g: 120, life: 0.4, c: SFX_RAMP.blood }); }
    else SFX.emit(r, 3, { x: h.x, y: h.y, spread: Math.PI, v0: 15, v1: 35, g: 80, life: 0.35, c: SFX_RAMP.dust });
  },
});
sfxDef('stomp', {
  life: 0.7, replaces: ['ring'],
  start(e, r) {
    e.R = ((e.ab.radius || 40) + (e.f ? e.f.radius : 10)) * RS; e.cracks = sfxCracks(6, e.R);
    for (let i = 0; i < 8; i++) { const a = Math.random() * SFX_TAU; SFX.elBurst(r, e.x + Math.cos(a) * e.R * 0.8, e.y + Math.sin(a) * e.R * 0.5, e.el, 2, 0.5); }
  },
  ground(e, ctx, k) { sfxDrawCracks(ctx, e.x, e.y, e.cracks, Math.min(1, k * 4), 1 - k, '#2a1e12'); },
  draw(e, ctx, k) { sfxRings(ctx, e.x, e.y, e.R, k, 2, sfxElCol(e.el, 'light'), 0.62); },
});
sfxDef('silencingHowl', {
  life: 0.7, replaces: ['ring'],
  start(e) { e.R = ((e.ab.radius || 75) + 10) * RS; },
  draw(e, ctx, k) {
    sfxRings(ctx, e.x, e.y - 3, e.R, k, 3, '#c08bff', 0.62);
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.35, d0 = 4 + k * 8; sfxLine(ctx, e.mx + Math.cos(a) * d0, e.my + Math.sin(a) * d0, e.mx + Math.cos(a) * (d0 + 4), e.my + Math.sin(a) * (d0 + 4)); }
  },
  hit(h, r) { SFX.emit(r, 1, { x: h.x, y: h.tb.top - 3, ang: -Math.PI / 2, spread: 0.1, v0: 6, v1: 9, life: 0.9, c: SFX_RAMP.psy, shape: 'mute' }); },
});

// ---------------- áreas à distância (o que cai e o impacto) ----------------
// a origem de quem lançou (para o que voa até a área)
const sfxOrigin = (a) => (a.src && !a.src.dead ? { x: px(a.src.x), y: px(a.src.y) - 10 } : { x: px(a.x), y: px(a.y) - 60 });
function sfxMark(ctx, x, y, R, k, col) {
  // aviso por cima dos lutadores: contorno tracejado duplo (escuro por fora, na cor por dentro), fechando sobre a área
  const a = 0.7 + 0.3 * Math.sin(performance.now() / 50), rr = R * (1.25 - 0.25 * k);
  ctx.globalAlpha = a * 0.75; ctx.fillStyle = '#1a1410'; pxRing(ctx, x, y + 1, rr + 1, (rr + 1) * 0.62, true);
  ctx.globalAlpha = a; ctx.fillStyle = col; pxRing(ctx, x, y, rr, rr * 0.62, true); pxRing(ctx, x, y, rr - 1, (rr - 1) * 0.62, true);
  ctx.globalAlpha = 1;
}
sfxDef('meteor', {
  charge(f) { return sfxRamp(f.element); },
  aoe(a, ctx, k, x, y, R, r) {
    const el = a.element, S = SFX.st(r);
    sfxMark(ctx, x, y, R, k, sfxElCol(el));
    if (el === 'electric') {
      // nuvem de tempestade se juntando em cima; o raio cai no fim
      ctx.globalAlpha = 0.5 + 0.4 * k; ctx.fillStyle = '#3a3f5a'; pxEllipse(ctx, x, y - 70, 8 + k * 8, 3 + k * 2);
      ctx.fillStyle = '#5a6080'; pxEllipse(ctx, x - 3, y - 72, 5 + k * 5, 2 + k);
      if (Math.random() < 0.15 + k * 0.3) { ctx.globalAlpha = 1; ctx.fillStyle = '#fff36b'; sfxBolt(ctx, x + sfxRand(-6, 6), y - 68, x + sfxRand(-10, 10), y - 58, 2, 3); }
      ctx.globalAlpha = 1;
      return;
    }
    const fy = y - (1 - k) * 95, fx = x + (1 - k) * 26;
    if (el === 'fire') { SFX.emit(r, 90 * S.dt, { x: fx, y: fy, ang: -Math.PI / 2 - 0.4, spread: 0.4, v0: 10, v1: 25, g: -20, life: 0.4, c: SFX_RAMP.fire, sz: 3, shrink: true }); sfxOrb(ctx, Math.round(fx), Math.round(fy), 4, '#c23a1a', '#ff9a2a', '#fff6c2'); }
    else if (el === 'water') { SFX.emit(r, 40 * S.dt, { x: fx, y: fy, ang: -Math.PI / 2 - 0.4, spread: 0.5, v0: 5, v1: 15, g: 80, life: 0.4, c: SFX_RAMP.water, shape: 'drop' }); sfxOrb(ctx, Math.round(fx), Math.round(fy), 4, '#1f5a9c', '#6fd0ff', '#ffffff'); }
    else { SFX.emit(r, 40 * S.dt, { x: fx, y: fy, ang: -Math.PI / 2 - 0.4, spread: 0.5, v0: 5, v1: 15, drag: 2, life: 0.5, c: SFX_RAMP.dust, sz: 2 }); ctx.fillStyle = '#4a3820'; ctx.fillRect(Math.round(fx) - 4, Math.round(fy) - 3, 9, 7); ctx.fillStyle = '#8a6a3a'; ctx.fillRect(Math.round(fx) - 3, Math.round(fy) - 4, 7, 7); ctx.fillStyle = '#c8a878'; ctx.fillRect(Math.round(fx) - 2, Math.round(fy) - 3, 2, 2); }
  },
  land(a, x, y, R, r) {
    const el = a.element;
    if (el === 'electric') SFX.shape(r, 0.3, (ctx, k) => { ctx.fillStyle = k < 0.5 ? '#ffffff' : '#fff36b'; sfxBolt(ctx, x, y - 75, x, y, 5, 8, 2); ctx.fillStyle = '#fffbd0'; sfxBolt(ctx, x, y - 75, x + sfxRand(-6, 6), y - 10, 4, 6); });
    SFX.elBurst(r, x, y - 2, el, 26, 1.4);
    if (el === 'water') SFX.emit(r, 1, { x, y, spread: 0, v0: 0, v1: 0, life: 0.5, c: SFX_RAMP.foam, shape: 'ring', sz: 3, grow: R });
    const cr = sfxCracks(5, R * 0.8);
    SFX.shape(r, 0.9, (ctx, k) => { sfxDrawCracks(ctx, x, y, cr, Math.min(1, k * 5), 1, el === 'fire' ? '#5a1a0a' : '#2a1e12'); ctx.globalAlpha = 1; sfxRings(ctx, x, y, R * 1.1, Math.min(1, k * 2), 1, sfxElCol(el, 'light'), 0.62); }, true);
  },
});
sfxDef('rockfall', {
  mark: () => '#8a7a5a',
  aoe(a, ctx, k, x, y, R, r) {
    sfxMark(ctx, x, y, R, k, '#8a7a5a');
    for (let i = 0; i < 3; i++) {
      const kk = clamp(k * 1.25 - i * 0.12, 0, 1), fy = y - (1 - kk) * (90 + i * 16), fx2 = x + (i - 1) * 8, s = 3 - (i % 2);
      ctx.fillStyle = '#4a3820'; ctx.fillRect(fx2 - s - 1, Math.round(fy) - s, s * 2 + 3, s * 2 + 1);
      ctx.fillStyle = '#8a7a5a'; ctx.fillRect(fx2 - s, Math.round(fy) - s - 1, s * 2 + 1, s * 2 + 1);
      ctx.fillStyle = '#d8c8a0'; ctx.fillRect(fx2 - s, Math.round(fy) - s - 1, 2, 1);
    }
  },
  land(a, x, y, R, r) {
    SFX.emit(r, 16, { x, y: y - 2, rx: R * 0.6, ry: R * 0.4, ang: -Math.PI / 2, spread: 1.2, v0: 25, v1: 60, g: 200, life: 0.6, c: SFX_RAMP.earth, sz: 2 });
    SFX.emit(r, 14, { x, y, rx: R * 0.7, ry: R * 0.45, spread: Math.PI, v0: 8, v1: 25, drag: 2, g: -8, life: 0.8, c: SFX_RAMP.dust, sz: 3, shrink: true });
  },
});
sfxDef('rootSnare', {
  mark: () => '#6b5033',
  aoe(a, ctx, k, x, y, R) {
    sfxMark(ctx, x, y, R, k, '#6b5033');
    if (k > 0.5) { ctx.fillStyle = '#7a5a34'; for (let i = 0; i < 5; i++) { const an = (i / 5) * SFX_TAU, bx = Math.round(x + Math.cos(an) * R * 0.5), by = Math.round(y + Math.sin(an) * R * 0.3); ctx.fillRect(bx, by - Math.round((k - 0.5) * 6), 1, Math.round((k - 0.5) * 6) + 1); } }
  },
  land(a, x, y, R, r) {
    const roots = [];
    for (let i = 0; i < 9; i++) { const an = Math.random() * SFX_TAU, d = Math.sqrt(Math.random()) * R * 0.8; roots.push({ x: x + Math.cos(an) * d, y: y + Math.sin(an) * d * 0.6, h: sfxRand(6, 12), lean: sfxRand(-0.4, 0.4) }); }
    SFX.shape(r, 1, (ctx, k) => {
      const g = Math.min(1, k / 0.25);
      for (const q of roots) {
        const hgt = q.h * g;
        ctx.fillStyle = '#5a3a1e'; sfxLine(ctx, q.x, q.y, q.x + q.lean * hgt, q.y - hgt, 2);
        ctx.fillStyle = '#8a6a3a'; sfxLine(ctx, q.x, q.y, q.x + q.lean * hgt, q.y - hgt);
        ctx.fillStyle = '#7fc43f'; ctx.fillRect(Math.round(q.x + q.lean * hgt), Math.round(q.y - hgt), 1, 1);
      }
    });
    SFX.emit(r, 8, { x, y, rx: R * 0.6, ry: R * 0.4, ang: -Math.PI / 2, spread: 0.6, v0: 10, v1: 25, g: 40, life: 0.8, c: SFX_RAMP.leaf, shape: 'leaf' });
  },
});
sfxDef('web', {
  mark: () => '#eef0f4',
  aoe(a, ctx, k, x, y, R, r) {
    sfxMark(ctx, x, y, R, k, '#eef0f4');
    const o = sfxOrigin(a);
    sfxLob(ctx, o.x, o.y, x, y - 4, k, 26, (c2, bx, by) => {
      c2.fillStyle = '#3a3448'; c2.fillRect(bx - 3, by - 2, 7, 5); c2.fillRect(bx - 2, by - 3, 5, 7);
      c2.fillStyle = '#ffffff'; c2.fillRect(bx - 2, by - 1, 5, 3); c2.fillRect(bx - 1, by - 2, 3, 5);
      c2.fillStyle = '#c8c0d8'; c2.fillRect(bx - 1, by, 3, 1); c2.fillRect(bx, by - 1, 1, 3);
    });
  },
  land(a, x, y, R, r) {
    SFX.shape(r, 0.45, (ctx, k) => {
      ctx.fillStyle = '#ffffff';
      const rr = R * Math.min(1, k * 2.5);
      for (let i = 0; i < 8; i++) { const an = (i / 8) * SFX_TAU; sfxLine(ctx, x, y, x + Math.cos(an) * rr, y + Math.sin(an) * rr * 0.62); }
      pxRing(ctx, x, y, rr * 0.5, rr * 0.31, false); pxRing(ctx, x, y, rr * 0.85, rr * 0.53, false);
    });
  },
});
sfxDef('venomCloud', {
  mark: () => '#8fd14f',
  aoe(a, ctx, k, x, y, R, r) {
    sfxMark(ctx, x, y, R, k, '#8fd14f');
    const o = sfxOrigin(a);
    sfxLob(ctx, o.x, o.y, x, y - 4, k, 30, (c2, bx, by) => { c2.fillStyle = '#3f7a22'; c2.fillRect(bx - 2, by - 1, 5, 4); c2.fillStyle = '#a8e05a'; c2.fillRect(bx - 1, by - 2, 3, 4); c2.fillStyle = '#efffc0'; c2.fillRect(bx, by - 1, 1, 1); });
    if (Math.random() < 0.5) SFX.emit(r, 1, { x: o.x + (x - o.x) * k, y: o.y + (y - 4 - o.y) * k - Math.sin(k * Math.PI) * 30, ang: Math.PI / 2, spread: 0.3, v0: 2, v1: 6, g: 90, life: 0.4, c: SFX_RAMP.venom, shape: 'drop' });
  },
  land(a, x, y, R, r) {
    SFX.emit(r, 22, { x, y: y - 3, rx: R * 0.5, ry: R * 0.3, spread: Math.PI, v0: 10, v1: 35, drag: 2.5, g: -6, life: 1.2, c: ['#d8ff9a', '#a8e05a', '#6fb23a', '#3f7a22'], sz: 4, shrink: true });
    SFX.emit(r, 10, { x, y: y - 2, rx: R * 0.6, ry: R * 0.4, ang: -Math.PI / 2, spread: 0.5, v0: 6, v1: 16, life: 1, c: SFX_RAMP.venom, shape: 'bubble', wob: 6 });
  },
});
sfxDef('erosion', {
  mark: () => '#a07c48',
  aoe(a, ctx, k, x, y, R, r) {
    sfxMark(ctx, x, y, R, k, '#c8a868');
    // areia girando e fechando sobre a área
    const S = SFX.st(r);
    const cols = ['#3e2a14', '#7a5a30', '#c8a060', '#5a3e1e'];
    for (let i = 0; i < 22; i++) {
      const an = S.t * 6 + i * 0.45, rr = R * (1 - k * 0.6) * (0.35 + (i % 3) * 0.28);
      ctx.fillStyle = cols[i % 4]; ctx.fillRect(Math.round(x + Math.cos(an) * rr), Math.round(y - 4 + Math.sin(an) * rr * 0.55), 2, 2);
    }
  },
  land(a, x, y, R, r) {
    SFX.emit(r, 18, { x, y: y - 3, rx: R * 0.4, ry: R * 0.3, spread: Math.PI, v0: 20, v1: 45, drag: 2.5, life: 0.7, c: SFX_RAMP.sand, sz: 2 });
    const cr = sfxCracks(7, R * 0.9);
    SFX.shape(r, 0.9, (ctx, k) => sfxDrawCracks(ctx, x, y, cr, Math.min(1, k * 4), 1, '#5a4426'), true);
  },
  hit(h, r) { SFX.emit(r, 5, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 15, v1: 35, g: 120, life: 0.45, c: ['#ffd0a0', '#ffae5c', '#c8742a'] }); },
});
// chuva do elemento: cada gota cai do alto e explode no chão
sfxDef('elementRain', {
  charge(f) { return sfxRamp(f.element); },
  aoe(a, ctx, k, x, y, R, r) {
    const el = a.element;
    ctx.globalAlpha = 0.15 + 0.3 * k; ctx.fillStyle = sfxElCol(el); pxRing(ctx, x, y, R, R * 0.62, true); ctx.globalAlpha = 1;
    if (k < 0.55) return;
    const kk = (k - 0.55) / 0.45, fy = Math.round(y - (1 - kk) * 75);
    if (el === 'fire') { sfxOrb(ctx, x, fy, 2, '#c23a1a', '#ff9a2a', '#fff6c2'); ctx.fillStyle = '#ffb13b'; ctx.fillRect(x, fy - 5, 1, 3); }
    else if (el === 'water') { ctx.fillStyle = '#2f8fe0'; ctx.fillRect(x - 1, fy - 3, 3, 5); ctx.fillStyle = '#ffffff'; ctx.fillRect(x, fy - 2, 1, 2); }
    else if (el === 'electric') { ctx.fillStyle = '#fff36b'; sfxBolt(ctx, x, fy - 14, x, fy, 2, 3); }
    else { ctx.fillStyle = '#5a4426'; ctx.fillRect(x - 2, fy - 2, 4, 4); ctx.fillStyle = '#bfa165'; ctx.fillRect(x - 1, fy - 2, 2, 2); }
  },
  land(a, x, y, R, r) { SFX.elBurst(r, x, y - 1, a.element, 9, 0.8); },
});
sfxDef('stickyBomb', {
  charge(f) { return sfxRamp(f.element); },
  aoe(a, ctx, k, x, y, R, r) {
    const el = a.element, on = Math.floor(performance.now() / (220 - k * 170)) % 2 === 0;
    ctx.globalAlpha = 0.18 + 0.3 * k; ctx.fillStyle = sfxElCol(el); pxRing(ctx, x, y, R, R * 0.62, true); ctx.globalAlpha = 1;
    const t = a.target && !a.target.dead ? SFX.body(r, a.target, px(a.target.x), px(a.target.y)) : { x, y: y - 10 };
    const bx = Math.round(t.x), by = Math.round(t.y);
    ctx.fillStyle = '#1a1410'; ctx.fillRect(bx - 3, by - 3, 7, 7);
    ctx.fillStyle = sfxElCol(el); ctx.fillRect(bx - 2, by - 2, 5, 5);
    ctx.fillStyle = on ? '#ffffff' : sfxElCol(el, 'light'); ctx.fillRect(bx - 1, by - 1, 3, 3);
    if (on) { ctx.fillStyle = sfxElCol(el, 'light'); pxRing(ctx, bx, by, 5 + k * 3, 5 + k * 3, false); }
  },
  land(a, x, y, R, r) {
    SFX.elBurst(r, x, y - 4, a.element, 22, 1.3);
    SFX.shape(r, 0.4, (ctx, k) => { ctx.fillStyle = sfxElCol(a.element, 'light'); sfxRings(ctx, x, y, R, k, 2, sfxElCol(a.element, 'light'), 0.62); sfxStar(ctx, x, y - 6, k, '#ffffff', 9); });
  },
});

// ---------------- raios e olhares ----------------
sfxDef('mindBeam', { life: 0.45, replaces: ['beam'],
  draw(e, ctx, k, r) {
    const t = sfxTgt(e, r);
    ctx.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1;
    sfxWaveBeam(ctx, e.mx, e.my, t.x, t.y, e.t * 30, 2.5, 16, ['#ff9ad5', '#ffd8f0', '#c08bff']);
    ctx.globalAlpha = 1; sfxRings(ctx, t.x, t.y, 10, k, 2, '#ff9ad5', 0.8);
  } });
sfxDef('drain', { life: 0.9, replaces: ['beam'],
  tick(e, r, dt) { if (e.t < 0.55) { const t = sfxTgt(e, r), s = sfxSrc(e, r); SFX.emit(r, 50 * dt, { x: t.x, y: t.y, rx: 3, ry: 3, spread: Math.PI, v0: 10, v1: 25, life: 0.9, c: SFX_RAMP.blood, tx: s.x, ty: s.y, home: 420 }); } },
  draw(e, ctx, k, r) { if (k > 0.6) return; const t = sfxTgt(e, r), s = sfxSrc(e, r); ctx.globalAlpha = 0.75; sfxWaveBeam(ctx, t.x, t.y, s.x, s.y, -e.t * 25, 1.5, 12, ['#ff5a5a', '#ffc0c0']); ctx.globalAlpha = 1; } });
sfxDef('curse', { life: 0.9, replaces: ['beam'],
  draw(e, ctx, k, r) {
    const t = sfxTgt(e, r);
    if (k < 0.3) { ctx.fillStyle = '#8a6ad0'; sfxLine(ctx, e.mx, e.my, t.x, t.y); }
    const R = 9 - k * 3, a0 = e.t * 4;
    ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; ctx.fillStyle = '#c08bff';
    for (let i = 0; i < 5; i++) { const a = a0 + (i / 5) * SFX_TAU; sfxGlyph(ctx, 'rune', Math.round(t.x + Math.cos(a) * R) - 1, Math.round(t.y - 2 + Math.sin(a) * R * 0.5) - 2); }
    ctx.fillStyle = '#6a4aa8'; pxRing(ctx, t.x, t.foot, 6, 2.5, true); ctx.globalAlpha = 1;
  },
  hit(h, r) { SFX.emit(r, 6, { x: h.x, y: h.y, spread: Math.PI, v0: 15, v1: 30, g: 90, life: 0.5, c: ['#ffd0a0', '#c08bff', '#6a4aa8'] }); } });
sfxDef('markPrey', { life: 0.8, replaces: ['beam'],
  draw(e, ctx, k, r) {
    const t = sfxTgt(e, r), g = Math.min(1, k / 0.4), R = 16 - g * 8;
    ctx.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1; ctx.fillStyle = '#ff4d4d';
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4 + (1 - g) * 1.5; sfxArc(ctx, t.x, t.y, R, R * 0.85, a - 0.35, a + 0.35); }
    ctx.fillRect(Math.round(t.x) - 1, Math.round(t.y), 3, 1); ctx.fillRect(Math.round(t.x), Math.round(t.y) - 1, 1, 3);
    if (k > 0.4) { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(t.x), Math.round(t.top) - 9, 1, 3); ctx.fillRect(Math.round(t.x), Math.round(t.top) - 5, 1, 1); }
    ctx.globalAlpha = 1;
  } });
sfxDef('silenceSeal', { life: 0.85, replaces: ['beam'],
  draw(e, ctx, k, r) {
    const t = sfxTgt(e, r), g = Math.min(1, k / 0.35), R = 11 - g * 5, cy = Math.round(t.top - 5 + g * 2), s = Math.round(R * 0.5);
    if (k < 0.25) { ctx.fillStyle = '#8a6ad0'; sfxLine(ctx, e.mx, e.my, t.x, cy); }
    ctx.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
    ctx.fillStyle = '#c08bff'; pxRing(ctx, t.x, cy, R, R * 0.8, false);
    ctx.fillStyle = '#ffffff'; sfxLine(ctx, t.x - s, cy - s, t.x + s, cy + s); sfxLine(ctx, t.x + s, cy - s, t.x - s, cy + s);
    ctx.globalAlpha = 1;
  } });
sfxDef('detonate', { life: 0.3, replaces: ['beam'],
  draw(e, ctx, k, r) { if (k > 0.5) return; const t = sfxTgt(e, r); ctx.fillStyle = sfxElCol(e.el, 'light'); sfxLine(ctx, e.mx, e.my, t.x, t.y); },
  hit(h, r) { SFX.elBurst(r, h.x, h.y - 2, h.el, 16, 1.1); SFX.shape(r, 0.35, (ctx, k) => sfxStar(ctx, h.x, h.y - 2, k, '#ffb13b', 9)); } });
sfxDef('plague', { life: 0.5, replaces: ['beam'],
  draw(e, ctx, k, r) { if (k > 0.6) return; const t = sfxTgt(e, r); sfxWaveBeam(ctx, e.mx, e.my, t.x, t.y, e.t * 20, 1.5, 10, ['#9bd14f', '#d8ff9a']); },
  hit(h, r) {
    SFX.emit(r, 14, { x: h.x, y: h.y - 2, rx: 5, ry: 4, spread: Math.PI, v0: 8, v1: 20, drag: 1, life: 1.1, c: ['#d8ff9a', '#9bd14f', '#5a7a2a'], wob: 14 });
    SFX.emit(r, 6, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 6, v1: 14, drag: 2, g: -4, life: 0.9, c: ['#b4c86a', '#7a8a3a', '#4a5a2a'], sz: 3, shrink: true });
  } });
sfxDef('wither', { life: 0.8, replaces: ['beam'],
  draw(e, ctx, k, r) {
    if (k > 0.55) return;
    const t = sfxTgt(e, r), s = sfxSrc(e, r);
    ctx.globalAlpha = 1 - k / 0.55;
    for (let i = 0; i < 3; i++) sfxWaveBeam(ctx, s.x, s.y - 2, t.x, t.y, e.t * 14 + i * 2.1, 3 + i, 9 + i * 3, i % 2 ? ['#4a3480', '#8a6ad0'] : ['#b89cf0', '#4a3480']);
    ctx.globalAlpha = 1;
  },
  hit(h, r) { SFX.emit(r, 10, { x: h.x, y: h.y, rx: 5, ry: 5, ang: -Math.PI / 2, spread: 0.5, v0: 8, v1: 20, life: 1, c: SFX_RAMP.wither, wob: 6 }); } });
sfxDef('soulHarvest', { life: 0.5, replaces: ['beam'],
  draw(e, ctx, k, r) { if (k > 0.8) return; const t = sfxTgt(e, r), [a0, a1] = sfxSpan(-e.dir, 1.4); sfxCrescent(ctx, t.x + e.dir * 4, t.y - 4, 11, a0, a1, Math.min(1, k / 0.5), '#ffffff', '#8a7ae0', 3); },
  hit(h, r) {
    SFX.emit(r, 10, { x: h.x, y: h.y, rx: 5, ry: 5, ang: -Math.PI / 2, spread: 0.6, v0: 10, v1: 25, life: 1.4, c: SFX_RAMP.ghost, wob: 8, tx: h.sx, ty: h.sy - 2, home: 140 });
    SFX.emit(r, 1, { x: h.x, y: h.y - 4, ang: -Math.PI / 2, spread: 0.2, v0: 10, v1: 14, life: 0.9, c: SFX_RAMP.ghost, shape: 'skull' });
  } });
sfxDef('hypnoGaze', { life: 0.7, replaces: ['beam'],
  draw(e, ctx, k, r) {
    const t = sfxTgt(e, r);
    for (let i = 0; i < 4; i++) {
      const kk = (k * 1.6 + i * 0.22) % 1, x = e.mx + (t.x - e.mx) * kk, y = e.my + (t.y - e.my) * kk, R = 2 + kk * 5;
      ctx.globalAlpha = 1 - kk * 0.6; ctx.fillStyle = i % 2 ? '#ff9ad5' : '#c08bff'; pxRing(ctx, Math.round(x), Math.round(y), R, R * 1.1, false);
    }
    ctx.globalAlpha = 1;
  },
  hit(h, r) { SFX.shape(r, 0.8, (ctx, k) => { ctx.fillStyle = '#ff9ad5'; for (let i = 0; i < 14; i++) { const a = i * 0.7 + k * 12, d = i * 0.6; ctx.fillRect(Math.round(h.x + Math.cos(a) * d), Math.round(h.tb.top - 6 + Math.sin(a) * d * 0.5), 1, 1); } }); } });
sfxDef('terror', { life: 0.6, replaces: ['beam'],
  draw(e, ctx, k, r) { const t = sfxTgt(e, r); ctx.globalAlpha = 1 - k; sfxWaveBeam(ctx, e.mx, e.my, t.x, t.y, e.t * 30, 2, 20, ['#5a4a78', '#1c1630']); ctx.globalAlpha = 1; },
  hit(h, r) {
    SFX.shape(r, 0.9, (ctx, k) => { const y = Math.round(h.tb.top - 9 - k * 6); ctx.fillStyle = '#1c1630'; ctx.fillRect(h.x - 2, y - 1, 5, 6); ctx.fillStyle = '#efe6ff'; sfxGlyph(ctx, 'skull', h.x - 1, y); });
    SFX.emit(r, 8, { x: h.x, y: h.y, spread: Math.PI, v0: 20, v1: 40, drag: 3, life: 0.5, c: SFX_RAMP.shadow });
  } });
sfxDef('confusion', { life: 0.6, replaces: ['beam'],
  draw(e, ctx, k, r) { const t = sfxTgt(e, r); ctx.fillStyle = '#ff9ad5'; for (let i = 0; i < 3; i++) { const kk = (k * 2 + i / 3) % 1; ctx.fillRect(Math.round(e.mx + (t.x - e.mx) * kk), Math.round(e.my + (t.y - e.my) * kk + Math.sin(kk * 12) * 3), 2, 2); } },
  hit(h, r) { SFX.emit(r, 6, { x: h.x, y: h.tb.top - 2, spread: Math.PI, v0: 10, v1: 20, drag: 2, life: 0.8, c: SFX_RAMP.psy, shape: 'star' }); } });
sfxDef('chainBolt', { replaces: ['zap'], charge(f) { return sfxRamp(f.element); },
  // cada salto: um raio quebrado da cor do elemento, com brilho por fora
  fxDraw(fx, ctx, k) {
    const el = fx.el, R = sfxRamp(el);
    ctx.globalAlpha = k < 0.5 ? 1 : (1 - k) * 2;
    ctx.fillStyle = R[1];
    sfxBolt(ctx, px(fx.x1), px(fx.y1), px(fx.x2), px(fx.y2), 4, 7, 1, sfxElCol(el));
    ctx.fillStyle = '#ffffff'; sfxBolt(ctx, px(fx.x1), px(fx.y1), px(fx.x2), px(fx.y2), 2, 5, 1, false);
    ctx.globalAlpha = 1;
  },
  hit(h, r) { SFX.elBurst(r, h.x, h.y - 2, h.el, 7, 0.7); } });

// ---------------- movimentos ----------------
sfxDef('shadowStep', { life: 0.35,
  start(e, r) { SFX.emit(r, 12, { x: e.x, y: e.y - 8, rx: 5, ry: 6, spread: Math.PI, v0: 5, v1: 18, drag: 2, g: -10, life: 0.6, c: SFX_RAMP.shadow, sz: 2 }); },
  draw(e, ctx, k, r) { const s = sfxSrc(e, r); ctx.globalAlpha = (1 - k) * 0.8; ctx.fillStyle = '#5a4a78'; for (let i = 0; i < 12; i++) { const t = i / 12; ctx.fillRect(Math.round(e.x + (s.x - e.x) * t), Math.round(e.y - 8 + (s.y - e.y + 8) * t), 1, 1); } ctx.globalAlpha = 1; },
  hit(h, r) { const [a0, a1] = sfxSpan(h.dir, 1.3); SFX.shape(r, 0.25, (ctx, k) => sfxCrescent(ctx, h.x - h.dir * 3, h.y - 3, 10, a0, a1, k, '#d8c8ff', '#3a2c50', 2)); } });
sfxDef('precisePounce', { life: 0.4, replaces: SFX_MELEE.concat(['smoke']),
  draw(e, ctx, k, r) { const s = sfxSrc(e, r); ctx.globalAlpha = 1 - k; ctx.fillStyle = '#ffe066'; for (let i = 0; i <= 16; i++) { const t = i / 16; ctx.fillRect(Math.round(e.x + (s.x - e.x) * t), Math.round(e.y - 8 + (s.y - e.y) * t - Math.sin(t * Math.PI) * 14), 1, 1); } ctx.globalAlpha = 1; },
  hit(h, r) { SFX.shape(r, 0.35, (ctx, k) => sfxClaws(ctx, h.x, h.y - 2, k, h.dir, 3, '#ffffff', '#ffe066', 13)); SFX.emit(r, 6, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 30, v1: 70, drag: 5, life: 0.3, c: SFX_RAMP.gold, shape: 'spark' }); } });
sfxDef('charge', { life: 0.9,
  tick(e, r, dt) {
    const a = e.f && e.f.action;
    if (!(a && a.type === 'dash')) { if (e.t > 0.05) e.t = Math.max(e.t, e.life - 0.01); return; }
    const bb = sfxSrc(e, r);
    SFX.emit(r, 60 * dt, { x: bb.x, y: bb.foot - 1, jx: 3, spread: Math.PI, v0: 4, v1: 14, drag: 3, g: -6, life: 0.5, c: SFX_RAMP.dust, sz: 2 });
    SFX.emit(r, 30 * dt, { x: bb.x - e.dir * bb.rx, y: bb.y, jy: bb.ry * 0.8, ang: e.dir > 0 ? Math.PI : 0, spread: 0.1, v0: 30, v1: 50, life: 0.15, c: SFX_RAMP.wind, shape: 'line', sz: 2 });
  },
  hit(h, r) { SFX.shape(r, 0.3, (ctx, k) => sfxStar(ctx, h.x - h.dir * 3, h.y - 3, k, '#fff1c8', 8)); SFX.emit(r, 8, { x: h.x, y: h.tb.foot, jx: 5, spread: Math.PI, v0: 10, v1: 30, drag: 3, g: -8, life: 0.5, c: SFX_RAMP.dust, sz: 2 }); } });
sfxDef('dive', { life: 1.6, replaces: ['splash'],
  start(e, r) {
    SFX.emit(r, 12, { x: e.x, y: e.y - 2, ang: -Math.PI / 2, spread: 0.9, v0: 30, v1: 60, g: 170, life: 0.6, c: SFX_RAMP.water, shape: 'drop' });
    SFX.emit(r, 1, { x: e.x, y: e.y, spread: 0, v0: 0, v1: 0, life: 0.5, c: SFX_RAMP.foam, shape: 'ring', sz: 2, grow: 9 });
  },
  tick(e, r, dt) {
    const a = e.f && e.f.action;
    if (a && a.type === 'dive') { e.wasIn = true; SFX.emit(r, 14 * dt, { x: px(e.f.x), y: px(e.f.y) - 1, jx: 3, ang: -Math.PI / 2, spread: 0.3, v0: 4, v1: 10, life: 0.4, c: SFX_RAMP.foam, shape: 'bubble' }); }
    else if (e.wasIn) {
      e.wasIn = false;
      const x = px(e.f.x), y = px(e.f.y);
      SFX.emit(r, 16, { x, y: y - 2, ang: -Math.PI / 2, spread: 0.8, v0: 35, v1: 75, g: 170, life: 0.6, c: SFX_RAMP.water, shape: 'drop' });
      SFX.emit(r, 1, { x, y, spread: 0, v0: 0, v1: 0, life: 0.5, c: SFX_RAMP.foam, shape: 'ring', sz: 3, grow: 12 });
      e.t = Math.max(e.t, e.life - 0.6);
    }
  } });
sfxDef('crushingLeap', {
  mark: () => '#1a1410',
  aoe(a, ctx, k, x, y, R) { sfxMark(ctx, x, y, R, k, '#ffffff'); },
  land(a, x, y, R, r) {
    const cr = sfxCracks(6, R);
    SFX.shape(r, 0.8, (ctx, k) => sfxDrawCracks(ctx, x, y, cr, Math.min(1, k * 5), 1, '#2a1e12'), true);
    SFX.shape(r, 0.35, (ctx, k) => sfxRings(ctx, x, y, R, k, 2, '#fff1c8', 0.62));
    SFX.emit(r, 16, { x, y, rx: R * 0.6, ry: R * 0.4, spread: Math.PI, v0: 15, v1: 35, drag: 2, g: -8, life: 0.7, c: SFX_RAMP.dust, sz: 3, shrink: true });
    SFX.emit(r, 8, { x, y: y - 2, rx: R * 0.4, ry: R * 0.3, ang: -Math.PI / 2, spread: 1, v0: 25, v1: 55, g: 190, life: 0.5, c: SFX_RAMP.earth, sz: 2 });
  } });
sfxDef('swoop', { life: 1.4,
  tick(e, r, dt) {
    const a = e.f && e.f.action;
    if (!(a && a.type === 'swoop')) { if (e.t > 0.1) e.t = Math.max(e.t, e.life - 0.01); return; }
    const bb = sfxSrc(e, r);
    SFX.emit(r, 40 * dt, { x: bb.x, y: bb.y, jy: bb.ry * 0.6, spread: Math.PI, v0: 1, v1: 4, life: 0.25, c: SFX_RAMP.wind, shape: 'line', sz: 2 });
    if (Math.random() < 3 * dt) SFX.emit(r, 1, { x: bb.x, y: bb.y, spread: Math.PI, v0: 5, v1: 15, g: 20, drag: 2, life: 0.9, c: SFX_RAMP.bone, shape: 'feather', wob: 8 });
  },
  hit(h, r) { const [a0, a1] = sfxSpan(h.dir, 1.2); SFX.shape(r, 0.25, (ctx, k) => sfxCrescent(ctx, h.x - h.dir * 3, h.y - 3, 9, a0, a1, k, '#ffffff', '#c8e0d8', 2)); SFX.emit(r, 3, { x: h.x, y: h.y - 3, spread: Math.PI, v0: 12, v1: 30, g: 30, drag: 2, life: 0.8, c: SFX_RAMP.bone, shape: 'feather', wob: 8 }); } });
sfxDef('agileRetreat', { life: 0.6,
  start(e, r) { SFX.emit(r, 8, { x: e.x, y: e.y - 1, jx: 3, spread: Math.PI, v0: 6, v1: 18, drag: 3, g: -6, life: 0.5, c: SFX_RAMP.dust, sz: 2 }); },
  tick(e, r, dt) { const a = e.f && e.f.action; if (!(a && a.type === 'retreat')) return; const bb = sfxSrc(e, r); SFX.emit(r, 60 * dt, { x: bb.x, y: bb.y, jy: bb.ry * 0.6, spread: Math.PI, v0: 1, v1: 3, life: 0.2, c: SFX_RAMP.wind, shape: 'line', sz: 3 }); } });
sfxDef('phantomStep', { replaces: ['smoke'], start(e, r) { SFX.emit(r, 14, { x: e.x, y: e.y - 8, rx: 5, ry: 7, spread: Math.PI, v0: 4, v1: 14, drag: 2, g: -10, life: 0.7, c: SFX_RAMP.ghost, sz: 2, wob: 8 }); } });
sfxDef('swap', { replaces: ['smoke'],
  start(e, r) {
    for (const [x, y] of [[e.x, e.y], [e.tx, e.ty]]) {
      SFX.emit(r, 10, { x, y: y - 8, rx: 5, ry: 7, spread: Math.PI, v0: 6, v1: 16, drag: 2, life: 0.6, c: SFX_RAMP.psy });
      SFX.emit(r, 1, { x, y: y - 6, spread: 0, v0: 0, v1: 0, life: 0.4, c: SFX_RAMP.psy, shape: 'ring', sz: 2, grow: 9 });
    }
  } });
sfxDef('grabThrow', { replaces: SFX_MELEE, hit(h, r) { SFX.shape(r, 0.3, (ctx, k) => sfxStar(ctx, h.x, h.y - 2, k, '#fff1c8', 6)); SFX.emit(r, 8, { x: h.x, y: h.tb.foot, jx: 5, spread: Math.PI, v0: 10, v1: 30, drag: 3, g: -8, life: 0.6, c: SFX_RAMP.dust, sz: 2 }); } });
sfxDef('flurry', { replaces: SFX_MELEE,
  hit(h, r) {
    const fl = Math.random() < 0.5 ? 1 : -1, [a0, a1] = sfxSpan(h.dir * fl, 1.1);
    SFX.shape(r, 0.18, (ctx, k) => sfxCrescent(ctx, h.x - h.dir * 2, h.y - 3 + fl * 2, 7, a0, a1, k, '#ffffff', '#ffd0a0', 1));
    SFX.emit(r, 2, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 25, v1: 50, drag: 6, life: 0.15, c: SFX_RAMP.spark, shape: 'spark' });
  } });
sfxDef('whirl', { life: 1.6, replaces: SFX_MELEE,
  tick(e, r, dt) {
    const a = e.f && e.f.action;
    if (!(a && a.type === 'spin')) { e.on = false; if (e.t > 0.05) e.t = Math.max(e.t, e.life - 0.01); return; }
    e.on = true;
    const bb = sfxSrc(e, r);
    e.cx = bb.x; e.cy = bb.foot - 3; e.R = ((e.ab.radius || 40) + 10) * RS;
    SFX.emit(r, 30 * dt, { x: bb.x, y: bb.foot, rx: e.R * 0.7, ry: e.R * 0.4, spread: Math.PI, v0: 5, v1: 15, drag: 3, g: -6, life: 0.4, c: SFX_RAMP.dust, sz: 2 });
  },
  draw(e, ctx) { if (!e.on) return; const head = e.t * 18; sfxSweep(ctx, e.cx, e.cy, e.R, head, 2.2, '#ffffff', '#c8d0e0'); sfxSweep(ctx, e.cx, e.cy, e.R * 0.85, head + Math.PI, 2.2, '#ffffff', '#c8d0e0'); },
  hit(h, r) { SFX.emit(r, 3, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 25, v1: 50, drag: 6, life: 0.15, c: SFX_RAMP.spark, shape: 'spark' }); } });
sfxDef('counterStance', { life: 0.5, replaces: ['shield'],
  start(e, r) { SFX.emit(r, 8, { x: e.bb.x, y: e.bb.y, rx: e.bb.rx, ry: e.bb.ry, spread: Math.PI, v0: 10, v1: 25, drag: 4, life: 0.4, c: SFX_RAMP.gold, shape: 'spark' }); },
  draw(e, ctx, k, r) {
    const bb = sfxSrc(e, r), L = 5 * Math.min(1, k / 0.3), y = Math.round(bb.top - 7), x = Math.round(bb.x);
    ctx.fillStyle = '#5a3a08'; sfxLine(ctx, x - L - 1, y - L, x + L - 1, y + L, 2); sfxLine(ctx, x + L + 1, y - L, x - L + 1, y + L, 2);
    ctx.fillStyle = '#ffe066'; sfxLine(ctx, x - L, y - L, x + L, y + L); sfxLine(ctx, x + L, y - L, x - L, y + L);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - L, y - L, 1, 1); ctx.fillRect(x + L, y - L, 1, 1);
    ctx.globalAlpha = 1 - k; ctx.fillStyle = '#ffe066'; pxRing(ctx, bb.x, bb.foot, bb.rx + 4 + k * 3, (bb.rx + 4 + k * 3) * 0.4, false); ctx.globalAlpha = 1;
  } });
sfxDef('hook', { hit(h, r) { SFX.emit(r, 4, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 25, v1: 50, drag: 6, life: 0.2, c: SFX_RAMP.spark, shape: 'spark' }); } });

// ---------------- buffs, curas e escudos ----------------
// aliados que pegaram um efeito de equipe (no raio da habilidade)
function sfxAllies(e, b, R) {
  const out = [];
  if (!b || !e.f) return out;
  for (const a of b.fighters) if (a.side === e.f.side && !a.isClone && !a.ko && !a.dead && dhypot(a.x - e.f.x, a.y - e.f.y) <= R) out.push(a);
  return out;
}
sfxDef('warCry', { life: 0.7, replaces: ['ring'],
  start(e, r, b) {
    for (const a of sfxAllies(e, b, e.ab.radius || 140)) {
      const bb = SFX.body(r, a, px(a.x), px(a.y));
      SFX.emit(r, 3, { x: bb.x, y: bb.y, rx: bb.rx * 0.6, ry: 2, ang: -Math.PI / 2, spread: 0.1, v0: 14, v1: 20, life: 0.7, c: SFX_RAMP.rage, shape: 'chev', flip: false });
    }
  },
  draw(e, ctx, k) {
    sfxRings(ctx, e.x, e.y - 2, 40, k, 3, '#ff9a5c', 0.62);
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.4, d0 = 4 + k * 9; sfxLine(ctx, e.mx + Math.cos(a) * d0, e.my + Math.sin(a) * d0, e.mx + Math.cos(a) * (d0 + 3), e.my + Math.sin(a) * (d0 + 3)); }
  } });
sfxDef('bloodPact', { life: 0.8, replaces: ['ring'],
  start(e, r, b) { e.allies = sfxAllies(e, b, e.ab.radius || 140); },
  tick(e, r, dt) {
    if (e.t > 0.4) return;
    for (const a of e.allies) { if (a.dead) continue; const bb = SFX.body(r, a, px(a.x), px(a.y)); SFX.emit(r, 14 * dt, { x: bb.x, y: bb.y, rx: bb.rx * 0.6, ry: bb.ry * 0.5, ang: -Math.PI / 2, spread: 0.4, v0: 6, v1: 14, life: 0.7, c: SFX_RAMP.blood, shape: 'drop' }); }
  },
  draw(e, ctx, k, r) {
    const s = sfxSrc(e, r);
    ctx.globalAlpha = 1 - k;
    for (const a of e.allies) { if (a === e.f || a.dead) continue; const bb = SFX.body(r, a, px(a.x), px(a.y)); sfxWaveBeam(ctx, s.x, s.y, bb.x, bb.y, e.t * 20, 1.5, 10, ['#ff5a5a', '#7a0e18']); }
    ctx.globalAlpha = 1; sfxRings(ctx, s.x, s.foot, 14, k, 2, '#ff5a5a', 0.5);
  } });
sfxDef('currentHymn', { life: 1, replaces: ['ring'],
  start(e, r, b) { e.allies = sfxAllies(e, b, e.ab.radius || 140); },
  tick(e, r, dt) {
    if (e.t > 0.7) return;
    const s = sfxSrc(e, r);
    SFX.emit(r, 18 * dt, { x: s.x, y: s.y - 4, jx: 7, ang: -Math.PI / 2, spread: 0.5, v0: 12, v1: 20, life: 1.1, c: ['#ffffff', '#e6fbff', '#6fd0ff', '#2f8fe0'], shape: Math.random() < 0.5 ? 'note' : 'note2', wob: 6 });
    for (const a of e.allies) { if (a.dead) continue; const bb = SFX.body(r, a, px(a.x), px(a.y)); SFX.emit(r, 8 * dt, { x: bb.x, y: bb.y, rx: bb.rx, ry: bb.ry * 0.6, spread: Math.PI, v0: 3, v1: 8, g: 40, life: 0.5, c: SFX_RAMP.water, shape: 'drop' }); }
  },
  draw(e, ctx, k, r) {
    // a correnteza girando em volta de quem canta
    const s = sfxSrc(e, r), R = 12, a0 = e.t * 7;
    for (let i = 0; i < 16; i++) { const a = a0 + (i / 16) * SFX_TAU; ctx.globalAlpha = (1 - k) * (i % 4 === 0 ? 1 : 0.6); ctx.fillStyle = i % 4 === 0 ? '#ffffff' : '#6fd0ff'; ctx.fillRect(Math.round(s.x + Math.cos(a) * R), Math.round(s.foot - 2 + Math.sin(a) * R * 0.4), 2, 1); }
    ctx.globalAlpha = 1;
  } });
sfxDef('tailwind', { life: 1, replaces: ['ring'],
  start(e, r, b) { e.allies = sfxAllies(e, b, e.ab.radius || 150); e.wdir = e.f && e.f.side === 1 ? -1 : 1; },
  tick(e, r, dt) {
    if (e.t > 0.8) return;
    for (const a of e.allies) {
      if (a.dead) continue;
      const bb = SFX.body(r, a, px(a.x), px(a.y));
      SFX.emit(r, 30 * dt, { x: bb.x - e.wdir * 14, y: bb.y, jy: bb.ry, ang: e.wdir > 0 ? 0 : Math.PI, spread: 0.05, v0: 60, v1: 90, life: 0.35, c: SFX_RAMP.wind, shape: 'line', sz: 3 });
      if (Math.random() < 2 * dt) SFX.emit(r, 1, { x: bb.x - e.wdir * 10, y: bb.y, ang: e.wdir > 0 ? -0.3 : Math.PI + 0.3, spread: 0.3, v0: 40, v1: 60, drag: 1, life: 0.8, c: SFX_RAMP.leaf, shape: 'leaf', wob: 10 });
    }
  } });
sfxDef('dawnSong', { life: 1, replaces: ['ring'],
  start(e, r, b) { e.allies = sfxAllies(e, b, e.ab.radius || 150); },
  tick(e, r, dt) {
    if (e.t > 0.7) return;
    const s = sfxSrc(e, r);
    SFX.emit(r, 9 * dt, { x: s.x, y: s.y - 4, jx: 5, ang: -Math.PI / 2, spread: 0.6, v0: 10, v1: 18, life: 1, c: SFX_RAMP.gold, shape: 'note', wob: 6 });
    for (const a of e.allies) { if (a.dead) continue; const bb = SFX.body(r, a, px(a.x), px(a.y)); SFX.emit(r, 8 * dt, { x: bb.x, y: bb.y, rx: bb.rx * 0.8, ry: bb.ry * 0.6, spread: Math.PI, v0: 15, v1: 30, drag: 6, life: 0.25, c: SFX_RAMP.energy, shape: 'spark' }); }
  },
  draw(e, ctx, k, r) {
    // sol nascendo atrás de quem canta
    const s = sfxSrc(e, r), g = Math.min(1, k / 0.3);
    ctx.globalAlpha = (1 - k) * 0.8; ctx.fillStyle = '#ffe27a';
    for (let i = 0; i < 7; i++) { const an = Math.PI + (i / 6) * Math.PI, L = (10 + (i % 2) * 5) * g; sfxLine(ctx, s.x + Math.cos(an) * 6, s.top + 2 + Math.sin(an) * 6, s.x + Math.cos(an) * (6 + L), s.top + 2 + Math.sin(an) * (6 + L)); }
    ctx.globalAlpha = 1 - k; ctx.fillStyle = '#fff6c2'; sfxArc(ctx, s.x, s.top + 2, 5, 5, Math.PI, SFX_TAU);
    ctx.globalAlpha = 1;
  } });
sfxDef('frenzy', { life: 0.6, replaces: ['ring'],
  start(e, r) { const bb = e.bb; SFX.emit(r, 18, { x: bb.x, y: bb.y, rx: bb.rx, ry: bb.ry * 0.7, ang: -Math.PI / 2, spread: 0.5, v0: 15, v1: 35, g: -20, life: 0.5, c: SFX_RAMP.rage, sz: 2, shrink: true }); },
  draw(e, ctx, k, r) { const s = sfxSrc(e, r); ctx.fillStyle = '#ff3b2a'; for (let i = 0; i < 8; i++) { const a = (i / 8) * SFX_TAU, d0 = s.rx + 1 + k * 4; sfxLine(ctx, s.x + Math.cos(a) * d0, s.y + Math.sin(a) * d0 * 0.8, s.x + Math.cos(a) * (d0 + 3), s.y + Math.sin(a) * (d0 + 3) * 0.8); } } });
sfxDef('fortify', { life: 0.8, replaces: ['shield'],
  start(e, r) { const bb = e.bb; SFX.emit(r, 8, { x: bb.x, y: bb.foot, jx: bb.rx, spread: Math.PI, v0: 6, v1: 16, drag: 3, g: -6, life: 0.6, c: SFX_RAMP.dust, sz: 2 }); },
  draw(e, ctx, k, r) {
    const s = sfxSrc(e, r), g = Math.min(1, k / 0.3);
    ctx.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1;
    for (let i = 0; i < 6; i++) {
      const an = Math.PI * 0.05 + (i / 5) * Math.PI * 0.9, x = Math.round(s.x + Math.cos(an) * (s.rx + 3)), y = Math.round(s.foot + 1 + Math.sin(an) * 3), hgt = Math.round((5 + (i % 2) * 3) * g);
      ctx.fillStyle = '#22222a'; ctx.fillRect(x - 2, y - hgt - 1, 5, hgt + 1);
      ctx.fillStyle = '#8a8a96'; ctx.fillRect(x - 1, y - hgt, 3, hgt);
      ctx.fillStyle = '#d0d0da'; ctx.fillRect(x - 1, y - hgt, 2, 1); ctx.fillRect(x - 1, y - hgt + 1, 1, 1);
    }
    ctx.globalAlpha = 1;
  } });
sfxDef('reflexes', { replaces: ['ring'],
  start(e, r) {
    const bb = e.bb;
    SFX.emit(r, 12, { x: bb.x, y: bb.y, jy: bb.ry, spread: Math.PI, v0: 1, v1: 3, life: 0.35, c: ['#ffffff', '#c8f0ff', '#9fe0ff'], shape: 'line', sz: 3 });
    SFX.emit(r, 6, { x: bb.x, y: bb.y, rx: bb.rx, ry: bb.ry, spread: Math.PI, v0: 15, v1: 30, drag: 5, life: 0.3, c: SFX_RAMP.frost, shape: 'star' });
  } });
sfxDef('mirror', { life: 0.9, replaces: ['shield'],
  draw(e, ctx, k, r) {
    const s = sfxSrc(e, r), R = s.rx + 4, a0 = e.t * 5;
    ctx.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1;
    for (let i = 0; i < 4; i++) {
      const a = a0 + (i / 4) * SFX_TAU, x = Math.round(s.x + Math.cos(a) * R), y = Math.round(s.y + Math.sin(a) * R * 0.5);
      ctx.fillStyle = '#2a4a6a'; ctx.fillRect(x - 2, y - 5, 5, 10);
      ctx.fillStyle = '#9fd8ff'; ctx.fillRect(x - 1, y - 4, 3, 8);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y - 4, 1, 4); ctx.fillRect(x, y - 4, 1, 1);
    }
    ctx.globalAlpha = 1;
  } });
sfxDef('scaleArmor', { life: 0.8, replaces: ['shield'],
  draw(e, ctx, k, r) {
    const s = sfxSrc(e, r), n = Math.round(10 * Math.min(1, k / 0.4));
    ctx.globalAlpha = k > 0.65 ? (1 - k) / 0.35 : 1;
    for (let i = 0; i < n; i++) { const a = (i / 10) * SFX_TAU, x = Math.round(s.x + Math.cos(a) * (s.rx + 1)), y = Math.round(s.y + Math.sin(a) * (s.ry + 1)); ctx.fillStyle = i % 2 ? '#5a9a2a' : '#9be15d'; sfxGlyph(ctx, 'scale', x - 1, y - 1); }
    ctx.globalAlpha = 1;
  } });
sfxDef('huntRhythm', { life: 0.7, replaces: ['shield'],
  start(e, r) { const bb = e.bb; SFX.emit(r, 10, { x: bb.x, y: bb.y, jy: bb.ry, spread: Math.PI, v0: 1, v1: 3, life: 0.35, c: SFX_RAMP.rage, shape: 'line', sz: 3 }); },
  draw(e, ctx, k, r) { const s = sfxSrc(e, r); for (let i = 0; i < 3; i++) { const kk = (k * 2 + i / 3) % 1; ctx.globalAlpha = 1 - kk; ctx.fillStyle = '#ff5d3b'; pxRing(ctx, s.x, s.foot, 4 + kk * 12, (4 + kk * 12) * 0.4, false); } ctx.globalAlpha = 1; } });
sfxDef('taunt', { life: 0.8, replaces: ['ring'],
  start(e) { e.R = (e.ab.radius || 90) * RS; },
  draw(e, ctx, k, r) {
    const s = sfxSrc(e, r);
    sfxRings(ctx, s.x, s.foot - 2, e.R, k, 2, '#ff7a3d', 0.62);
    // sinal de raiva em cima da cabeça
    const x = Math.round(s.x + s.rx * 0.6), y = Math.round(s.top - 4 - Math.sin(k * Math.PI) * 2);
    ctx.fillStyle = '#ff3b2a';
    for (const [dx, dy] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { ctx.fillRect(x + dx, y + dy, 1, 1); ctx.fillRect(x + dx - Math.sign(dx), y + dy, 1, 1); ctx.fillRect(x + dx, y + dy - Math.sign(dy), 1, 1); }
  } });
sfxDef('healingLight', { start(e, r) { const t = e.tb; SFX.emit(r, 10, { x: t.x, y: t.y, rx: t.rx, ry: t.ry, ang: -Math.PI / 2, spread: 0.3, v0: 10, v1: 22, life: 0.9, c: SFX_RAMP.holy, shape: 'star' }); } });
sfxDef('soothingSong', { life: 0.9, tick(e, r, dt) { if (e.t > 0.6) return; const s = sfxSrc(e, r); SFX.emit(r, 14 * dt, { x: s.x, y: s.y - 4, jx: 6, ang: -Math.PI / 2, spread: 0.6, v0: 10, v1: 18, life: 1, c: SFX_RAMP.heal, shape: Math.random() < 0.5 ? 'note' : 'note2', wob: 6 }); } });
// Purificar (v0.42): bolhas de água limpa sobem de cada aliado por perto e uma faísca clara some no alto
sfxDef('purify', {
  start(e, r, b) {
    for (const a of sfxAllies(e, b, (e.ab && e.ab.radius) || 120)) {
      const bb = SFX.body(r, a, px(a.x), px(a.y));
      SFX.emit(r, 6, { x: bb.x, y: bb.foot - 2, rx: bb.rx, ry: 2, ang: -Math.PI / 2, spread: 0.3, v0: 10, v1: 22, life: 0.9, c: SFX_RAMP.foam, shape: 'bubble', wob: 5 });
      SFX.emit(r, 3, { x: bb.x, y: bb.top + 2, rx: bb.rx * 0.6, ry: 2, ang: -Math.PI / 2, spread: 0.4, v0: 8, v1: 14, life: 0.7, c: SFX_RAMP.water, shape: 'star' });
    }
  } });
sfxDef('rejuvenate', {
  start(e, r, b) {
    for (const a of sfxAllies(e, b, 9999)) {
      if (!b.hasStatus(a, 'regen')) continue;
      const bb = SFX.body(r, a, px(a.x), px(a.y));
      for (let i = 0; i < 6; i++) { const an = (i / 6) * SFX_TAU; SFX.emit(r, 1, { x: bb.x + Math.cos(an) * bb.rx, y: bb.foot - 1 + Math.sin(an) * 2, ang: -Math.PI / 2, spread: 0.2, v0: 12, v1: 20, life: 0.9, c: SFX_RAMP.leaf, shape: 'leaf', wob: 9 }); }
    }
  } });
sfxDef('lifeGift', { start(e, r) { const s = e.bb, t = e.tb; SFX.emit(r, 6, { x: s.x, y: s.y, rx: 3, ry: 3, spread: Math.PI, v0: 10, v1: 25, life: 1.1, c: ['#ffd0e0', '#ff6d8b', '#c0304a'], shape: 'heart', tx: t.x, ty: t.y, home: 300 }); } });
sfxDef('garden', {
  start(e, r, b) {
    for (const p of b.props) {
      if (!p.planted || p.gone || !e.f || p.side !== e.f.side) continue;
      const x = px(p.x), y = px(p.y);
      SFX.emit(r, 6, { x, y: y - 2, rx: 4, ry: 2, ang: -Math.PI / 2, spread: 0.5, v0: 8, v1: 18, life: 0.9, c: ['#ffd0f0', '#ff9ad5', '#ffffff'], shape: 'petal', wob: 8 });
      SFX.emit(r, 4, { x, y: y - 1, ang: -Math.PI / 2, spread: 0.4, v0: 6, v1: 12, life: 0.8, c: SFX_RAMP.leaf, shape: 'leaf' });
    }
  } });
sfxDef('sanctuary', { zone(z, x, y, R, dt, r) { if (Math.random() < 10 * dt) { const a = Math.random() * SFX_TAU, d = Math.sqrt(Math.random()) * R * 0.85; SFX.emit(r, 1, { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.62, ang: -Math.PI / 2, spread: 0, v0: 18, v1: 26, life: 0.8, c: SFX_RAMP.holy, shape: 'vline', sz: 2 }); } } });
sfxDef('healRain', { zone(z, x, y, R, dt, r) { if (Math.random() < 6 * dt) SFX.emit(r, 1, { x, y, rx: R * 0.8, ry: R * 0.5, ang: -Math.PI / 2, spread: 0.2, v0: 6, v1: 12, life: 0.7, c: SFX_RAMP.heal, shape: 'plus' }); } });
sfxDef('blessing', {
  start(e, r) {
    const t = e.tb;
    SFX.emit(r, 8, { x: t.x, y: t.top - 20, jx: 8, ang: Math.PI / 2, spread: 0.3, v0: 10, v1: 20, g: 10, drag: 1, life: 1.2, c: SFX_RAMP.bone, shape: 'feather', wob: 10 });
    SFX.emit(r, 10, { x: t.x, y: t.y, rx: t.rx, ry: t.ry, ang: -Math.PI / 2, spread: 0.3, v0: 8, v1: 20, life: 0.9, c: SFX_RAMP.holy, shape: 'star' });
  } });
sfxDef('barrier', { start(e, r) { const t = e.tb; SFX.emit(r, 8, { x: e.bb.x, y: e.bb.y, rx: 3, ry: 3, spread: Math.PI, v0: 10, v1: 20, life: 0.8, c: SFX_RAMP.frost, shape: 'star', tx: t.x, ty: t.y, home: 400 }); } });
sfxDef('dome', { life: 0.9, replaces: ['ring'],
  start(e) { e.R = (e.ab.radius || 100) * RS; },
  draw(e, ctx, k, r) {
    const s = sfxSrc(e, r), R = e.R * Math.min(1, k / 0.35);
    ctx.globalAlpha = (1 - k) * 0.25; ctx.fillStyle = '#9fd8ff'; pxEllipse(ctx, s.x, s.foot - R * 0.15, R, R * 0.62);
    ctx.globalAlpha = (1 - k) * 0.9; ctx.fillStyle = '#e8f8ff'; sfxArc(ctx, s.x, s.foot, R, R * 0.9, Math.PI, SFX_TAU); pxRing(ctx, s.x, s.foot, R, R * 0.4, true);
    ctx.globalAlpha = 1;
  } });
sfxDef('cocoon', { life: 0.6, replaces: ['shield'],
  draw(e, ctx, k, r) { const t = sfxTgt(e, r), n = Math.round(18 * Math.min(1, k / 0.5)); ctx.fillStyle = '#f4ecd8'; for (let i = 0; i < n; i++) { const a = i * 1.3 + e.t * 10, y = t.foot - (i / 18) * t.h; ctx.fillRect(Math.round(t.x + Math.cos(a) * t.rx * 0.9), Math.round(y), 2, 1); } } });
sfxDef('guardAlly', { life: 0.8,
  draw(e, ctx, k, r) {
    const t = sfxTgt(e, r), y = Math.round(t.top - 6 - Math.sin(Math.min(1, k / 0.3) * Math.PI / 2) * 3), x = Math.round(t.x);
    ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
    ctx.fillStyle = '#7a5a10'; ctx.fillRect(x - 3, y - 1, 7, 7); ctx.fillStyle = '#ffd43b'; ctx.fillRect(x - 2, y, 5, 4); ctx.fillRect(x - 1, y + 4, 3, 1);
    ctx.fillStyle = '#fff6c2'; ctx.fillRect(x - 1, y + 1, 1, 2);
    ctx.globalAlpha = 1;
  } });
sfxDef('energyGift', {
  start(e, r) {
    const s = e.bb, t = e.tb;
    SFX.emit(r, 10, { x: s.x, y: s.y, rx: 3, ry: 3, spread: Math.PI, v0: 15, v1: 35, life: 1, c: SFX_RAMP.energy, sz: 2, shrink: true, tx: t.x, ty: t.y, home: 380 });
    SFX.emit(r, 3, { x: t.x, y: t.y, rx: t.rx, ry: t.ry, spread: Math.PI, v0: 5, v1: 10, life: 0.7, c: SFX_RAMP.energy, shape: 'bolt' });
  } });

// ---------------- zonas e objetos ----------------
sfxDef('vortex', { charge(f) { return sfxRamp(f.element); },
  zone(z, x, y, R, dt, r) {
    for (let i = 0; i < 2; i++) {
      if (Math.random() >= 30 * dt) continue;
      const a = Math.random() * SFX_TAU, sx = x + Math.cos(a) * R, sy = y + Math.sin(a) * R * 0.62;
      SFX.emit(r, 1, { x: sx, y: sy, ang: a + Math.PI / 2 + 0.6, spread: 0.1, v0: 30, v1: 45, life: 0.8, c: sfxRamp(z.element), tx: x, ty: y - 2, home: 160 });
    }
  } });
sfxDef('elementalStorm', { charge(f) { return sfxRamp(f.element); },
  zone(z, x, y, R, dt, r) {
    const el = z.element, at = () => { const a = Math.random() * SFX_TAU, d = Math.sqrt(Math.random()) * R * 0.9; return [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.62]; };
    if (el === 'fire') {
      if (Math.random() < 25 * dt) { const [qx, qy] = at(); SFX.emit(r, 1, { x: qx, y: qy, ang: -Math.PI / 2, spread: 0.3, v0: 12, v1: 25, g: -20, life: 0.6, c: SFX_RAMP.fire, sz: 2, shrink: true }); }
      if (Math.random() < 8 * dt) { const [qx, qy] = at(); SFX.emit(r, 2, { x: qx, y: qy, ang: -Math.PI / 2, spread: 0.6, v0: 20, v1: 40, g: 40, life: 0.6, c: SFX_RAMP.ember, shape: 'spark' }); }
    } else if (el === 'water') {
      if (Math.random() < 40 * dt) { const [qx, qy] = at(); SFX.emit(r, 1, { x: qx, y: qy - 40, ang: Math.PI / 2, spread: 0.05, v0: 140, v1: 160, life: 0.28, c: ['#e6fbff', '#a9dcff', '#6fd0ff'], shape: 'vline', sz: 2 }); }
      if (Math.random() < 10 * dt) { const [qx, qy] = at(); SFX.emit(r, 1, { x: qx, y: qy, spread: 0, v0: 0, v1: 0, life: 0.3, c: SFX_RAMP.foam, shape: 'ring', sz: 1, grow: 3 }); }
    } else if (el === 'electric') {
      if (Math.random() < 3 * dt) {
        const [qx, qy] = at(), ox = sfxRand(-4, 4);
        SFX.shape(r, 0.18, (ctx, k) => { ctx.fillStyle = k < 0.5 ? '#ffffff' : '#fff36b'; sfxBolt(ctx, qx + ox, qy - 50, qx, qy, 4, 6); });
        SFX.emit(r, 5, { x: qx, y: qy, spread: Math.PI, v0: 25, v1: 55, drag: 7, life: 0.2, c: SFX_RAMP.electric, shape: 'spark' });
      }
      if (Math.random() < 12 * dt) { const [qx, qy] = at(); SFX.emit(r, 1, { x: qx, y: qy, spread: Math.PI, v0: 15, v1: 35, drag: 7, life: 0.15, c: SFX_RAMP.electric, shape: 'spark' }); }
    } else {
      if (Math.random() < 35 * dt) { const a = Math.random() * SFX_TAU, d = R * sfxRand(0.3, 1); SFX.emit(r, 1, { x: x + Math.cos(a) * d, y: y - 3 + Math.sin(a) * d * 0.62, ang: a + Math.PI / 2, spread: 0.1, v0: 30, v1: 50, life: 0.5, c: SFX_RAMP.sand }); }
      if (Math.random() < 4 * dt) { const [qx, qy] = at(); SFX.emit(r, 2, { x: qx, y: qy, spread: Math.PI, v0: 6, v1: 15, drag: 2, life: 0.8, c: SFX_RAMP.dust, sz: 3, shrink: true }); }
    }
  } });
sfxDef('smokeScreen ambush', { replaces: ['smoke'],
  start(e, r) { SFX.emit(r, 14, { x: e.x, y: e.y - 6, rx: 8, ry: 5, spread: Math.PI, v0: 6, v1: 18, drag: 2, g: -6, life: 0.9, c: SFX_RAMP.smoke, sz: 3, shrink: true }); },
  zone(z, x, y, R, dt, r) { if (Math.random() < 6 * dt) SFX.emit(r, 1, { x, y: y - 4, rx: R * 0.7, ry: R * 0.4, spread: Math.PI, v0: 3, v1: 8, g: -4, life: 1.2, c: ['#8a8698', '#6e6a7e', '#56526a'], sz: 4, shrink: true }); } });
sfxDef('sporeCloud', { replaces: ['smoke'],
  start(e, r) { SFX.emit(r, 12, { x: e.tx, y: e.ty - 3, rx: 10, ry: 6, spread: Math.PI, v0: 6, v1: 18, drag: 2, life: 1, c: ['#e6ffb0', '#b6d86a', '#9a70c0'], sz: 2, wob: 8 }); },
  zone(z, x, y, R, dt, r) { if (Math.random() < 12 * dt) SFX.emit(r, 1, { x, y: y - 3, rx: R * 0.8, ry: R * 0.5, ang: -Math.PI / 2, spread: 0.8, v0: 3, v1: 8, life: 1.2, c: ['#e6ffb0', '#b6d86a', '#9a70c0'], wob: 10 }); } });
sfxDef('caltrops', { start(e, r) { SFX.emit(r, 12, { x: e.mx, y: e.my, ang: e.ang, spread: 0.6, v0: 40, v1: 80, g: 160, life: 0.5, c: ['#ffffff', '#d8d0c0', '#8a8070'] }); } });
sfxDef('trap', { start(e, r) { SFX.emit(r, 6, { x: e.tx, y: e.ty, rx: 4, ry: 2, spread: Math.PI, v0: 5, v1: 12, drag: 3, life: 0.5, c: SFX_RAMP.dust, sz: 2 }); } });
sfxDef('stoneWall', {
  start(e, r) {
    const x = (e.x + e.tx) / 2, y = (e.y + e.ty) / 2;
    SFX.emit(r, 18, { x, y, rx: 14, ry: 6, spread: Math.PI, v0: 8, v1: 22, drag: 2, g: -8, life: 0.8, c: SFX_RAMP.dust, sz: 3, shrink: true });
    SFX.emit(r, 8, { x, y: y - 2, rx: 10, ry: 4, ang: -Math.PI / 2, spread: 0.8, v0: 25, v1: 50, g: 180, life: 0.5, c: SFX_RAMP.earth, sz: 2 });
  } });
sfxDef('quake', { life: 0.9,
  start(e, r) {
    e.R = ((e.ab.radius || 62) + 10) * RS; e.cracks = sfxCracks(9, e.R);
    SFX.emit(r, 14, { x: e.x, y: e.y - 2, rx: e.R * 0.8, ry: e.R * 0.5, ang: -Math.PI / 2, spread: 1, v0: 25, v1: 55, g: 190, life: 0.6, c: SFX_RAMP.earth, sz: 2 });
    SFX.emit(r, 14, { x: e.x, y: e.y, rx: e.R, ry: e.R * 0.62, spread: Math.PI, v0: 6, v1: 18, drag: 2, g: -6, life: 0.9, c: SFX_RAMP.dust, sz: 3, shrink: true });
  },
  ground(e, ctx, k) { sfxDrawCracks(ctx, e.x, e.y, e.cracks, Math.min(1, k * 4), k > 0.6 ? (1 - k) / 0.4 : 1, '#2a1e12'); } });
sfxDef('totem', { charge(f) { return sfxRamp(f.element); }, start(e, r) { SFX.elBurst(r, e.x + (e.tx - e.x) * 0.65, e.y + (e.ty - e.y) * 0.65 - 4, e.el, 10, 0.8); } });
sfxDef('elementalTrail', { charge(f) { return sfxRamp(f.element); }, start(e, r) { SFX.elBurst(r, e.x, e.y - 3, e.el, 8, 0.6); } });
sfxDef('duplicate', { replaces: ['flash'], start(e, r) { SFX.emit(r, 16, { x: e.x, y: e.y - 8, rx: 10, ry: 6, spread: Math.PI, v0: 10, v1: 30, drag: 3, life: 0.5, c: SFX_RAMP.frost, shape: 'star' }); } });

// ---------------- v0.45: as habilidades novas de cada parte ----------------
// golpes corpo a corpo
sfxDef('suckerFin', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.3, (ctx, k) => { ctx.fillStyle = '#e6fbff'; pxRing(ctx, h.x, h.y - 2, 2 + k * 4, (2 + k * 4) * 0.8, true); ctx.fillStyle = '#4aa8ff'; ctx.fillRect(h.x - 1, h.y - 3, 2, 2); });
  if (h.sb) SFX.emit(r, 4, { x: h.x, y: h.y - 2, rx: 3, ry: 2, spread: Math.PI, v0: 10, v1: 25, life: 0.8, c: SFX_RAMP.energy, shape: 'spark', tx: h.sx, ty: h.sy - 4, home: 320 });
} });
sfxDef('numbingFin', { replaces: SFX_MELEE, hit(h, r) {
  const [a0, a1] = sfxSpan(h.dir, 1.1);
  SFX.shape(r, 0.25, (ctx, k) => sfxCrescent(ctx, h.x - h.dir * 4, h.y - 2, 7, a0, a1, k, '#e6fbff', '#7fa8c8', 2));
  SFX.emit(r, 4, { x: h.x, y: h.tb.top - 1, ang: -Math.PI / 2, spread: 0.6, v0: 6, v1: 12, life: 0.9, c: ['#e8e2ff', '#b0a8d8', '#8a80b0'], shape: 'plus', wob: 4 });
} });
sfxDef('stingrayBarb', { replaces: SFX_MELEE, hit(h, r) {
  SFX.shape(r, 0.24, (ctx, k) => {
    const L = 14 * Math.min(1, k / 0.3);
    ctx.fillStyle = '#3a3048'; sfxLine(ctx, h.x - h.dir * 14, h.y - 2, h.x - h.dir * 14 + h.dir * L, h.y - 2, 2);
    ctx.fillStyle = '#d8d0ff'; sfxLine(ctx, h.x - h.dir * 14, h.y - 3, h.x - h.dir * 14 + h.dir * L, h.y - 3);
    if (k > 0.3) sfxStar(ctx, h.x, h.y - 3, k, '#ffae5c', 4, 4);
  });
  SFX.emit(r, 4, { x: h.x, y: h.y - 2, ang: h.dir > 0 ? 0 : Math.PI, spread: 0.6, v0: 20, v1: 45, g: 120, life: 0.35, c: ['#ffd0a0', '#ffae5c', '#8a6a3a'] });
} });
sfxDef('dazzleFin', { replaces: SFX_MELEE, hit(h, r) {
  SFX.flashAt(r, h.x, h.y - 3, 0.12, '#fffbe0', 4);
  SFX.emit(r, 8, { x: h.x, y: h.y - 3, spread: Math.PI, v0: 20, v1: 50, drag: 5, life: 0.4, c: ['#ffffff', '#ffe8f8', '#c8e8ff', '#ffd8a0'], shape: 'star' });
} });
sfxDef('exposeCut', { replaces: SFX_MELEE, hit(h, r) {
  const [a0, a1] = sfxSpan(h.dir, 1.3);
  SFX.shape(r, 0.28, (ctx, k) => sfxCrescent(ctx, h.x - h.dir * 3, h.y - 3, 9, a0, a1, k, '#ffffff', '#ff9ad5', 2));
  SFX.emit(r, 5, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 15, v1: 35, g: 80, life: 0.5, c: ['#ffffff', '#c8f2ff', '#9ad8ff'], shape: 'drop' });
} });
sfxDef('updraft wardWing', { replaces: SFX_MELEE, hit(h, r) {
  const holy = h.base === 'wardWing';
  SFX.shape(r, 0.35, (ctx, k) => {
    ctx.fillStyle = holy ? '#fff1a8' : '#eaf6f2';
    for (let i = 0; i < 3; i++) { const off = k * 10 + i * 3; sfxArc(ctx, h.x - h.dir * 9 + h.dir * off, h.y - 3 - k * 8 + (i - 1) * 3, 4, 3, -Math.PI + 0.4, -0.4); }
  });
  SFX.emit(r, 4, { x: h.x, y: h.y - 2, ang: -Math.PI / 2, spread: 0.5, v0: 25, v1: 45, drag: 2, life: 0.6, c: holy ? SFX_RAMP.holy : SFX_RAMP.wind, shape: holy ? 'star' : 'line', sz: 2 });
} });
sfxDef('raptorTalons royalTalon', { replaces: SFX_MELEE, hit(h, r) {
  const royal = h.base === 'royalTalon';
  SFX.shape(r, 0.32, (ctx, k) => sfxClaws(ctx, h.x, h.y - 2, k, h.dir, 3, '#ffffff', royal ? '#ffcc3a' : '#c8a070', 11));
  SFX.emit(r, royal ? 5 : 3, { x: h.x, y: h.y - 3, spread: Math.PI, v0: 20, v1: 45, drag: 4, life: 0.35, c: royal ? SFX_RAMP.gold : SFX_RAMP.spark, shape: 'spark' });
} });
sfxDef('venomClaw rendClaws thirstyClaw corrodeClaw', { replaces: SFX_MELEE, hit(h, r) {
  const B = h.base, col = B === 'venomClaw' ? '#a8e05a' : B === 'corrodeClaw' ? '#d8ec5a' : '#ff7a7a';
  SFX.shape(r, 0.3, (ctx, k) => sfxClaws(ctx, h.x, h.y - 2, k, h.dir, 3, '#ffffff', col, 10));
  if (B === 'venomClaw') SFX.emit(r, 4, { x: h.x, y: h.y, ang: Math.PI / 2, spread: 0.4, v0: 5, v1: 12, g: 110, life: 0.5, c: SFX_RAMP.venom, shape: 'drop' });
  else if (B === 'corrodeClaw') SFX.emit(r, 5, { x: h.x, y: h.y - 2, rx: 4, ry: 3, ang: -Math.PI / 2, spread: 0.4, v0: 6, v1: 14, life: 0.7, c: SFX_RAMP.acid, shape: 'bubble', wob: 6 });
  else { SFX.emit(r, 4, { x: h.x, y: h.y, ang: -Math.PI / 2, spread: 1.2, v0: 20, v1: 45, g: 140, life: 0.4, c: SFX_RAMP.blood }); SFX.lifeDrain(r, h, 3); }
} });
sfxDef('armoredBlow heavyPaw warHammer hoofKick seismicFist lopsidedBlow crusherClaw', { replaces: SFX_MELEE, hit(h, r) {
  const B = h.base, big = B === 'warHammer' || B === 'heavyPaw' || B === 'lopsidedBlow';
  SFX.shape(r, 0.3, (ctx, k) => sfxStar(ctx, h.x - h.dir * 3, h.y - 3, k, B === 'armoredBlow' ? '#c8e0a0' : B === 'crusherClaw' ? '#ffae5c' : '#fff1c8', big ? 9 : 7));
  if (B === 'seismicFist') { SFX.elBurst(r, h.x, h.y - 2, h.el, 8, 0.7); SFX.emit(r, 6, { x: h.x, y: h.tb.foot, jx: 5, spread: Math.PI, v0: 8, v1: 22, drag: 3, g: -8, life: 0.5, c: SFX_RAMP.dust, sz: 2 }); }
  else SFX.emit(r, big ? 8 : 5, { x: h.x, y: h.tb.foot - 1, jx: 5, spread: Math.PI, v0: 8, v1: 26, drag: 3, g: -10, life: 0.5, c: SFX_RAMP.dust, sz: 2 });
  if (B === 'lopsidedBlow') SFX.shape(r, 0.3, (ctx, k) => sfxRings(ctx, h.x, h.y, 22 * RS, k, 1, '#ffe0c0', 0.62));
} });
sfxDef('spineRake spurKick weakSpot', { replaces: SFX_MELEE, hit(h, r) {
  const B = h.base;
  SFX.shape(r, 0.24, (ctx, k) => {
    const L = 9 * Math.min(1, k / 0.3), col = B === 'weakSpot' ? '#ffe066' : '#efe8d6';
    ctx.fillStyle = col;
    for (const o of [-3, 0, 3]) { if (B === 'spurKick' && o) continue; sfxLine(ctx, h.x - h.dir * 9, h.y - 3 + o, h.x - h.dir * 9 + h.dir * L, h.y - 3 + o * 0.5); }
    if (k > 0.3) sfxStar(ctx, h.x, h.y - 3, k, col, 4, 4);
  });
  if (B === 'spineRake') SFX.emit(r, 4, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 12, v1: 30, g: 120, life: 0.4, c: SFX_RAMP.blood });
  else SFX.emit(r, 3, { x: h.x, y: h.y - 3, spread: Math.PI, v0: 25, v1: 55, drag: 6, life: 0.2, c: SFX_RAMP.spark, shape: 'spark' });
} });
sfxDef('stickyTongue sapLash shackles', { replaces: SFX_MELEE, hit(h, r) {
  const B = h.base, col = B === 'stickyTongue' ? '#ff7aa8' : B === 'shackles' ? '#b8b8c8' : sfxElCol(h.el, 'light'), sx = h.sx + h.dir * 4, sy = h.sy - 2;
  SFX.shape(r, 0.3, (ctx, k) => {
    const g = Math.min(1, k / 0.25), ex = sx + (h.x - sx) * g, ey = sy + (h.y - 2 - sy) * g;
    ctx.fillStyle = col;
    for (let i = 0; i <= 16; i++) { if (B === 'shackles' && i % 3 === 2) continue; const t = i / 16; ctx.fillRect(Math.round(sx + (ex - sx) * t), Math.round(sy + (ey - sy) * t + Math.sin(t * Math.PI) * -3), 2, B === 'stickyTongue' ? 2 : 1); }
    if (B === 'stickyTongue') { ctx.fillStyle = '#ffb8d0'; ctx.fillRect(Math.round(ex) - 1, Math.round(ey) - 1, 3, 3); }
  });
  if (B === 'sapLash') SFX.elBurst(r, h.x, h.y - 2, h.el, 6, 0.6);
  else if (B === 'shackles') SFX.emit(r, 6, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 8, v1: 20, drag: 3, life: 0.6, c: SFX_RAMP.ghost, wob: 8 });
  else SFX.emit(r, 4, { x: h.x, y: h.y, ang: Math.PI / 2, spread: 0.5, v0: 5, v1: 12, g: 100, life: 0.5, c: ['#ffd0e0', '#ff9ac0', '#d86a90'], shape: 'drop' });
} });
sfxDef('throatStrike pinDown trip challengeStrike', { replaces: SFX_MELEE, hit(h, r) {
  const B = h.base;
  SFX.shape(r, 0.25, (ctx, k) => sfxStar(ctx, h.x - h.dir * 2, h.y - (B === 'trip' ? 0 : 4), k, B === 'challengeStrike' ? '#ff7a3d' : '#fff1c8', 6));
  if (B === 'throatStrike') SFX.emit(r, 1, { x: h.x, y: h.tb.top - 3, ang: -Math.PI / 2, spread: 0.1, v0: 6, v1: 9, life: 0.8, c: SFX_RAMP.psy, shape: 'mute' });
  else if (B === 'challengeStrike') SFX.emit(r, 3, { x: h.x, y: h.tb.top - 2, ang: -Math.PI / 2, spread: 0.6, v0: 10, v1: 18, life: 0.6, c: SFX_RAMP.rage, shape: 'chev' });
  else SFX.emit(r, 6, { x: h.x, y: h.tb.foot - 1, jx: 5, spread: Math.PI, v0: 8, v1: 22, drag: 3, g: -8, life: 0.5, c: SFX_RAMP.dust, sz: 2 });
} });
sfxDef('preciseSwipe finishingSwipe mesmerClaw deepCut', { replaces: SFX_MELEE, hit(h, r) {
  const B = h.base, edge = B === 'mesmerClaw' ? '#c08bff' : B === 'finishingSwipe' ? '#ff5050' : B === 'deepCut' ? '#c01a2a' : '#ffe066';
  SFX.shape(r, 0.3, (ctx, k) => sfxClaws(ctx, h.x, h.y - 2, k, h.dir, 3, '#ffffff', edge, 12));
  if (B === 'mesmerClaw') SFX.emit(r, 3, { x: h.x, y: h.y - 4, spread: Math.PI, v0: 8, v1: 16, drag: 2, life: 0.7, c: SFX_RAMP.psy, shape: 'star' });
  else if (B === 'deepCut') SFX.emit(r, 5, { x: h.x, y: h.y, ang: -Math.PI / 2, spread: 1.3, v0: 20, v1: 50, g: 140, life: 0.45, c: SFX_RAMP.blood });
  else SFX.emit(r, 3, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 25, v1: 55, drag: 6, life: 0.2, c: SFX_RAMP.spark, shape: 'spark' });
} });
sfxDef('twinClaws rhythmClaws thousandHands', { replaces: SFX_MELEE, hit(h, r) {
  const B = h.base, fl = Math.random() < 0.5 ? 1 : -1;
  if (B === 'thousandHands') SFX.shape(r, 0.18, (ctx, k) => { sfxStar(ctx, h.x + fl * 3, h.y - 3, k, '#fff1a8', 4); sfxStar(ctx, h.x - fl * 2, h.y - 6, k, '#ffffff', 3); });
  else SFX.shape(r, 0.18, (ctx, k) => sfxClaws(ctx, h.x + fl * 2, h.y - 3, k, h.dir * fl, 2, '#ffffff', B === 'rhythmClaws' ? '#ffe066' : '#ffc0c0', 7));
  SFX.emit(r, 2, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 30, v1: 60, drag: 6, life: 0.16, c: B === 'thousandHands' ? SFX_RAMP.holy : SFX_RAMP.spark, shape: 'spark' });
} });
sfxDef('witherTouch reaperTouch shadowRake', { replaces: SFX_MELEE, hit(h, r) {
  const B = h.base;
  if (B === 'shadowRake') SFX.shape(r, 0.3, (ctx, k) => sfxClaws(ctx, h.x, h.y - 2, k, h.dir, 3, '#d8c8ff', '#3a2c50', 11));
  else SFX.shape(r, 0.3, (ctx, k) => sfxStar(ctx, h.x, h.y - 3, k, B === 'reaperTouch' ? '#efe6ff' : '#b89cf0', 6, 6));
  SFX.emit(r, 6, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 8, v1: 22, drag: 3, g: -10, life: 0.7, c: B === 'shadowRake' ? SFX_RAMP.shadow : SFX_RAMP.wither, wob: 6 });
} });
sfxDef('holyTouch energyTouch cleansingTouch erodeTouch slimeSlap', { replaces: SFX_MELEE, hit(h, r) {
  const B = h.base;
  if (B === 'slimeSlap') {
    SFX.emit(r, 8, { x: h.x, y: h.y - 2, ang: -Math.PI / 2, spread: 1.3, v0: 20, v1: 45, g: 160, life: 0.5, c: ['#d8ffb0', '#9ad84f', '#6a9a2a'], shape: 'drop' });
    return;
  }
  const ramp = B === 'holyTouch' ? SFX_RAMP.holy : B === 'energyTouch' ? SFX_RAMP.energy : B === 'cleansingTouch' ? SFX_RAMP.foam : sfxRamp(h.el);
  SFX.shape(r, 0.25, (ctx, k) => sfxStar(ctx, h.x, h.y - 2, k, ramp[1], 5, 6));
  if (B === 'erodeTouch') SFX.elBurst(r, h.x, h.y - 2, h.el, 9, 0.8);
  else SFX.emit(r, 6, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 10, v1: 28, drag: 3, life: 0.6, c: ramp, shape: B === 'holyTouch' ? 'plus' : B === 'cleansingTouch' ? 'bubble' : 'spark' });
} });

// projéteis
sfxDef('swiftFeather razorFeather windFeather prismFeather', {
  proj(ctx, p, x, y, dt, r, el) {
    const B = SFX.baseOf(p.ab), ang = Math.atan2(p.dy, p.dx), cx = Math.cos(ang), cy = Math.sin(ang), L = B === 'swiftFeather' ? 3 : 5;
    ctx.fillStyle = B === 'prismFeather' ? sfxElCol(el, 'light') : B === 'razorFeather' ? '#d8e8ff' : '#f4f0e6';
    sfxLine(ctx, x - cx * L, y - cy * L, x, y);
    if (B === 'razorFeather') { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 3); }
    ctx.fillStyle = B === 'prismFeather' ? sfxElCol(el) : '#ffe066'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    SFX.emit(r, (B === 'windFeather' ? 25 : 10) * dt, { x, y, ang: ang + Math.PI, spread: 0.3, v0: 4, v1: 10, life: 0.3, c: B === 'prismFeather' ? sfxRamp(el) : SFX_RAMP.wind, shape: B === 'windFeather' ? 'line' : null });
  },
  hit(h, r) {
    if (SFX.baseOf(h.ab) === 'prismFeather') SFX.elBurst(r, h.x, h.y - 2, h.el, 6, 0.6);
    else SFX.emit(r, 2, { x: h.x, y: h.y - 3, spread: Math.PI, v0: 12, v1: 30, g: 30, drag: 2, life: 0.8, c: SFX_RAMP.bone, shape: 'feather', wob: 8 });
  },
});
sfxDef('drainSpark crystalShard dragonSpark', {
  proj(ctx, p, x, y, dt, r, el) {
    const B = SFX.baseOf(p.ab), R = sfxRamp(el), back = Math.atan2(-p.dy, -p.dx);
    if (B === 'crystalShard') {
      const ang = Math.atan2(p.dy, p.dx), cx = Math.cos(ang), cy = Math.sin(ang);
      ctx.fillStyle = R[3] || R[2]; sfxLine(ctx, x - cx * 5, y - cy * 5, x, y, 2);
      ctx.fillStyle = '#ffffff'; sfxLine(ctx, x - cx * 4, y - cy * 4, x, y);
    } else sfxOrb(ctx, x, y, B === 'dragonSpark' ? 3 : 2, R[3] || R[2], R[1], '#ffffff');
    SFX.emit(r, (B === 'dragonSpark' ? 40 : 20) * dt, { x, y, ang: back, spread: 0.5, v0: 5, v1: 14, life: 0.3, c: B === 'drainSpark' ? SFX_RAMP.energy : R, shape: B === 'drainSpark' ? 'spark' : null });
  },
  hit(h, r) { SFX.elBurst(r, h.x, h.y - 2, h.el, SFX.baseOf(h.ab) === 'dragonSpark' ? 10 : 6, 0.7); },
});
sfxDef('chillMist wailBolt', {
  proj(ctx, p, x, y, dt, r) {
    const wail = SFX.baseOf(p.ab) === 'wailBolt';
    SFX.emit(r, 30 * dt, { x, y, ang: Math.atan2(-p.dy, -p.dx), spread: 0.8, v0: 3, v1: 10, life: 0.5, c: wail ? SFX_RAMP.ghost : SFX_RAMP.frost, wob: 10, sz: 2 });
    sfxOrb(ctx, x, y, 2, wail ? '#8a7ae0' : '#7fc4f0', wail ? '#d4dcff' : '#e6f8ff', '#ffffff');
    if (wail) { ctx.fillStyle = '#3a2860'; ctx.fillRect(x - 1, y, 3, 1); }
  },
  hit(h, r) { SFX.emit(r, 8, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 10, v1: 30, drag: 3, life: 0.6, c: SFX.baseOf(h.ab) === 'wailBolt' ? SFX_RAMP.ghost : SFX_RAMP.frost, shape: SFX.baseOf(h.ab) === 'wailBolt' ? null : 'plus', wob: 6 }); },
});
sfxDef('bolas', {
  proj(ctx, p, x, y) {
    const a = performance.now() / 60, ox = Math.round(Math.cos(a) * 3), oy = Math.round(Math.sin(a) * 2);
    ctx.fillStyle = '#c8a878'; sfxLine(ctx, x - ox, y - oy, x + ox, y + oy);
    ctx.fillStyle = '#5a4a30'; ctx.fillRect(x - ox - 1, y - oy - 1, 2, 2); ctx.fillRect(x + ox - 1, y + oy - 1, 2, 2);
  },
  hit(h, r) { SFX.emit(r, 5, { x: h.x, y: h.tb.foot - 2, jx: 4, spread: Math.PI, v0: 8, v1: 20, drag: 3, life: 0.4, c: SFX_RAMP.dust, sz: 2 }); },
});

// especiais
sfxDef('deathRoll saberThrust', { replaces: SFX_MELEE, hit(h, r) {
  const roll = h.base === 'deathRoll';
  SFX.shape(r, 0.35, (ctx, k) => sfxJaws(ctx, h.x, h.y - 1, k, roll ? '#ffffff' : '#fff6c2', roll ? 6 : 7));
  if (roll) SFX.shape(r, 0.45, (ctx, k) => { ctx.fillStyle = '#ffffff'; for (let i = 0; i < 6; i++) { const a = k * 9 + i * 1.05; ctx.fillRect(Math.round(h.x + Math.cos(a) * 9), Math.round(h.y - 3 + Math.sin(a) * 5), 1, 1); } });
  SFX.emit(r, 7, { x: h.x, y: h.y, ang: -Math.PI / 2, spread: 1.4, v0: 20, v1: 50, g: 140, life: 0.45, c: SFX_RAMP.blood });
} });
sfxDef('sprintStrike', { life: 0.8,
  tick(e, r, dt) {
    const a = e.f && e.f.action;
    if (!(a && a.type === 'dash')) { if (e.t > 0.05) e.t = Math.max(e.t, e.life - 0.01); return; }
    const bb = sfxSrc(e, r);
    SFX.emit(r, 40 * dt, { x: bb.x - e.dir * bb.rx, y: bb.y, jy: bb.ry * 0.8, ang: e.dir > 0 ? Math.PI : 0, spread: 0.1, v0: 40, v1: 60, life: 0.15, c: SFX_RAMP.gold, shape: 'line', sz: 2 });
  },
  hit(h, r) { SFX.shape(r, 0.32, (ctx, k) => sfxClaws(ctx, h.x, h.y - 2, k, h.dir, 3, '#ffffff', '#ffe066', 13)); SFX.emit(r, 6, { x: h.x, y: h.y - 2, spread: Math.PI, v0: 30, v1: 70, drag: 5, life: 0.3, c: SFX_RAMP.gold, shape: 'spark' }); } });
sfxDef('acroLeap', { life: 0.6,
  start(e, r) { SFX.emit(r, 6, { x: e.x, y: e.y - 1, jx: 3, spread: Math.PI, v0: 6, v1: 18, drag: 3, g: -6, life: 0.5, c: SFX_RAMP.dust, sz: 2 }); },
  tick(e, r, dt) {
    const a = e.f && e.f.action; if (!(a && a.type === 'retreat')) return;
    const bb = sfxSrc(e, r);
    SFX.emit(r, 50 * dt, { x: bb.x, y: bb.y, jy: bb.ry * 0.6, spread: Math.PI, v0: 1, v1: 3, life: 0.2, c: SFX_RAMP.gold, shape: 'line', sz: 2 });
    if (Math.random() < 10 * dt) SFX.emit(r, 1, { x: bb.x, y: bb.top, spread: Math.PI, v0: 6, v1: 12, life: 0.5, c: SFX_RAMP.gold, shape: 'star' });
  } });
sfxDef('dreadLaugh', {
  life: 0.7, replaces: ['ring'],
  start(e) { e.R = ((e.ab.radius || 65) + 10) * RS; },
  draw(e, ctx, k) {
    sfxRings(ctx, e.x, e.y - 3, e.R, k, 3, '#a98ae0', 0.62);
    ctx.fillStyle = '#efe6ff';
    for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + (i - 1.5) * 0.6, d = 6 + k * 12; sfxGlyph(ctx, 'note', Math.round(e.mx + Math.cos(a) * d), Math.round(e.my + Math.sin(a) * d * 0.8)); }
  },
  hit(h, r) { SFX.emit(r, 2, { x: h.x, y: h.tb.top - 2, ang: -Math.PI / 2, spread: 0.4, v0: 8, v1: 14, life: 0.8, c: SFX_RAMP.wither, shape: 'chev' }); } });
sfxDef('graceHalo', {
  start(e, r, b) {
    for (const a of sfxAllies(e, b, 9999)) {
      if (!b.hasStatus(a, 'regen')) continue;
      const bb = SFX.body(r, a, px(a.x), px(a.y));
      SFX.emit(r, 1, { x: bb.x, y: bb.top - 3, spread: 0, v0: 0, v1: 0, life: 0.8, c: SFX_RAMP.holy, shape: 'ring', sz: 2, grow: 5 });
      SFX.emit(r, 5, { x: bb.x, y: bb.top, rx: bb.rx, ry: 2, ang: Math.PI / 2, spread: 0.3, v0: 6, v1: 12, life: 0.9, c: SFX_RAMP.holy, shape: 'star' });
    }
  } });
