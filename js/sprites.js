'use strict';
// =============================================================
// Sprites dos monstros: quadros renderizados pela Forja a partir
// do modelo 3D de cada monstro (ver forge.js e models.js).
// Vistas: fr/fl (frente 3/4 p/ direita/esquerda), br/bl (costas),
// sr/sl (lado). Cada pose = pose do modelo + "squash & stretch".
// Só o quadro parado é renderizado na hora; os demais entram numa
// fila e são feitos aos poucos (pump), sem travar a animação.
// =============================================================

const MonsterSprites = (() => {
  const cache = new Map();
  const VIEWS = { fr: ['front', 1], fl: ['front', -1], br: ['back', 1], bl: ['back', -1], sr: ['side', 1], sl: ['side', -1] };
  // p = pose do modelo (walk / atk / blink); sq = [largura, altura] (squash & stretch)
  const POSES = {
    idle:   { p: {} },
    breath: { p: {}, sq: [1.04, 0.95] },                      // respiração (achata um pouco)
    blink:  { p: { blink: true } },                           // piscada
    walkA:  { p: { walk: 1 } },
    walkB:  { p: { walk: -1 } },
    walkC:  { p: { walk: 2 } },                               // só quem rasteja (4º quadro da onda; ver SLITHER)
    pass:   { p: {}, sq: [0.97, 1.04] },                      // passagem do passo (corpo sobe)
    windup: { p: { atk: -1 }, sq: [1.08, 0.91] },             // preparação do golpe
    atk:    { p: { atk: 1 }, sq: [0.94, 1.07] },              // golpe (estica para frente)
    hurt:   { p: { atk: -0.6, blink: true }, sq: [1.05, 0.93] },
    jump:   { p: { walk: 0.5 }, sq: [0.92, 1.1] },
    land:   { p: {}, sq: [1.12, 0.87] },
    // desmaio: o próprio modelo desaba (pernas cedem, barriga no chão, cabeça tomba), olhos fechados
    ko1:    { p: { ko: 0.4, atk: -0.5, blink: true } },
    ko2:    { p: { ko: 0.75, atk: -0.3, blink: true }, sq: [1.04, 0.97] },
    ko3:    { p: { ko: 1, blink: true }, sq: [1.06, 0.9] },
  };
  // voo (quem bate asas, Models.flies): os quadros do ciclo da batida (Models.flightPose), sem estica-e-achata do
  // sprite inteiro: quem sobe e desce é o corpo, dentro do modelo. Quem voa não usa os quadros de passo.
  const FLY = [];
  for (let i = 0; i < Models.FLY_FRAMES; i++) { FLY.push('fly' + i); POSES['fly' + i] = { p: { flyPh: i / Models.FLY_FRAMES } }; }
  // o passo de quatro patas (v0.48): os quadros do ciclo (Models.gaitState), sem estica-e-achata do sprite inteiro (quem
  // sobe e desce é o corpo, dentro do modelo, com as patas paradas no chão)
  const QUAD = [];
  for (let i = 0; i < Models.STEP_FRAMES; i++) { QUAD.push('step' + i); POSES['step' + i] = { p: { walkPh: i / Models.STEP_FRAMES } }; }
  const STEP = ['walkA', 'walkB', 'pass'];
  const SLITHER = ['pass', 'walkA', 'walkC', 'walkB'];       // quem rasteja: os 4 quadros da onda
  const fase = (ph) => (((ph % 1) + 1) % 1);
  // quadro do ciclo de voo para a fase ph (em batidas: cada 1 é uma batida inteira)
  const flapPose = (ph) => FLY[Math.floor(fase(ph) * FLY.length) % FLY.length];
  // quadro do passo para a fase ph (em ciclos: cada 1 é um ciclo inteiro do passo): quem anda em quatro patas pelos 8
  // quadros do ciclo, quem rasteja pela onda, os outros pelos 4 de sempre (walkA, passagem, walkB, passagem)
  function stepPose(mon, ph) {
    if (Models.quad(mon)) return QUAD[Math.floor(fase(ph) * QUAD.length) % QUAD.length];
    const i = Math.floor(fase(ph) * 4) % 4;
    return Models.slithers(mon) ? SLITHER[i] : ['walkA', 'pass', 'walkB', 'pass'][i];
  }
  // ordem da fila de segundo plano (o que aparece primeiro na luta vem antes)
  const WARM_ORDER = ['breath', 'walkA', 'walkB', 'pass', 'atk', 'hurt', 'windup', 'blink', 'jump', 'land', 'ko1', 'ko2', 'ko3'];
  const ALL_ORDER = ['breath'].concat(FLY, QUAD, WARM_ORDER.slice(1), 'walkC');

  function monKey(mon) {
    const c = mon.colors || {}, t = mon.tint;
    return [mon.model || mon.family, mon.parts.body, mon.parts.head, mon.parts.arms, mon.parts.legs, mon.element, mon.size,
      round2(c.h || 0), round2(c.s || 0), round2(c.l || 0), round2(c.h2 || 0), round2(c.l2 || 0), round2(c.h3 || 0),
      t ? t.v + ',' + t.h + ',' + t.s + ',' + t.l : ''].join('|');
  }
  const keyOf = (mon, view, pose) => monKey(mon) + '|' + view + '|' + pose;

  function frame(mon, view = 'fr', pose = 'idle') {
    const k = keyOf(mon, view, pose);
    let f = cache.get(k);
    if (f) return f;
    const [v, sign] = VIEWS[view] || VIEWS.fr;
    const yaw = Models.viewYaw(mon, v) * sign;
    const P = POSES[pose] || POSES.idle;
    let r;
    try {
      r = Forge.render(Models.build(mon, P.p), yaw, P.sq ? { sx: P.sq[0], sy: P.sq[1] } : undefined);
    } catch (e) {
      console.error('Falha ao renderizar sprite', mon.family, e);
      r = { buf: new Uint32Array(1), w: 1, h: 1, ax: 0, ay: 0, top: 0, bottom: 0, left: 0, right: 0 };
    }
    f = { canvas: Forge.toCanvas(r), w: r.w, h: r.h, ax: r.ax, ay: r.ay, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    cache.set(k, f);
    if (cache.size > 2400) cache.delete(cache.keys().next().value);
    return f;
  }

  // ---------------- fila de segundo plano ----------------
  const queue = [];
  const queued = new Set();
  function enqueue(mon, view, pose, urgent) {
    const k = keyOf(mon, view, pose);
    if (cache.has(k)) return;
    const item = { mon, view, pose, k };
    if (queued.has(k)) {
      if (!urgent) return;
      const i = queue.findIndex((q) => q.k === k);
      if (i > 0) { queue.splice(i, 1); queue.unshift(item); }
      return;
    }
    queued.add(k);
    if (urgent) queue.unshift(item); else queue.push(item);
  }
  // quadro pronto ou, se ainda não existe, o substituto mais próximo (e o pedido vai para a frente da fila)
  function get(mon, view = 'fr', pose = 'idle') {
    const f = cache.get(keyOf(mon, view, pose));
    if (f) return f;
    enqueue(mon, view, pose, true);
    return frame(mon, view, 'idle');
  }
  // renderiza quadros da fila por até `ms` milissegundos
  function pump(ms) {
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const t0 = now();
    while (queue.length && now() - t0 < ms) {
      const q = queue.shift();
      queued.delete(q.k);
      if (!cache.has(q.k)) frame(q.mon, q.view, q.pose);
    }
    return queue.length;
  }
  // quadros parados na hora (todas as vistas); o resto vai para a fila. Quem voa troca os passos pelo ciclo de voo e quem
  // anda em quatro patas, pelos 8 quadros do passo
  const posesOf = (mon) => (Models.flies(mon) ? ['breath'].concat(FLY, WARM_ORDER.filter((p) => p !== 'breath' && !STEP.includes(p)))
    : Models.quad(mon) ? ['breath'].concat(QUAD, WARM_ORDER.filter((p) => p !== 'breath' && !STEP.includes(p)))
      : Models.slithers(mon) ? WARM_ORDER.concat('walkC') : WARM_ORDER);
  function warm(mon) {
    for (const v in VIEWS) frame(mon, v, 'idle');
    for (const p of posesOf(mon)) for (const v in VIEWS) enqueue(mon, v, p, false);
  }
  // início de batalha: na hora só a vista em que cada um começa; depois as outras vistas
  // paradas de todos e então as poses, pose por pose (todos ficam prontos juntos).
  // Num celular cada quadro leva ~20-50 ms: isso tira ~1 s de espera antes da luta.
  function warmBattle(list) {
    for (const { mon, view } of list) frame(mon, view, 'idle');
    for (const { mon } of list) for (const v in VIEWS) enqueue(mon, v, 'idle', false);
    const own = list.map(({ mon }) => new Set(posesOf(mon)));
    for (const p of ALL_ORDER) list.forEach(({ mon }, i) => { if (own[i].has(p)) for (const v in VIEWS) enqueue(mon, v, p, false); });
  }
  // tudo de uma vez (ferramentas / testes)
  function prewarm(mon) {
    for (const v in VIEWS) for (const p of ['idle'].concat(posesOf(mon))) frame(mon, v, p);
  }

  // variantes: branco (acerto), cinza, apagado (nocaute), pedra (petrificado)
  function variant(f, kind) {
    if (f[kind]) return f[kind];
    const c = document.createElement('canvas');
    c.width = f.w; c.height = f.h;
    const ctx = c.getContext('2d');
    ctx.drawImage(f.canvas, 0, 0);
    const img = ctx.getImageData(0, 0, f.w, f.h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const g = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      if (kind === 'flash') { d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; }
      else if (kind === 'gray') { const v = g * 0.72; d[i] = v; d[i + 1] = v; d[i + 2] = v * 1.06; }
      // apagado (nocaute): perde parte da cor sem escurecer
      else if (kind === 'faded') { d[i] = d[i] * 0.35 + g * 0.65 + 10; d[i + 1] = d[i + 1] * 0.35 + g * 0.65 + 10; d[i + 2] = d[i + 2] * 0.35 + g * 0.65 + 16; }
      else if (kind === 'stone') { const v = g * 0.5 + 72; d[i] = v; d[i + 1] = v * 0.97; d[i + 2] = v * 0.9; }
    }
    ctx.putImageData(img, 0, 0);
    f[kind] = c;
    return c;
  }

  // quadro parado com a camada própria do monstro (v0.32: os anéis de A Verdade) desenhada num instante fixo, para as
  // telas paradas (cartas, fichas, retratos); a luta e o mapa desenham a camada a cada quadro. Sem camada: o quadro
  function still(mon, view = 'fr') {
    const f = frame(mon, view, 'idle');
    const ov = Models.overlay(mon), og = ov && Models.overlayGeo(mon);
    if (!og) return f;
    if (f.still) return f.still;
    const Rm = Math.ceil(og.r * 2.45) + 3;
    const L = Math.max(f.ax, Rm), R = Math.max(f.w - f.ax, Rm), T = Math.max(f.ay, Math.ceil(Rm - og.dy)), D = Math.max(f.h - f.ay, Math.ceil(og.dy + Rm), 1);
    const c = document.createElement('canvas');
    c.width = L + R; c.height = T + D;
    const ctx = c.getContext('2d');
    const o = { cx: L, cy: T + og.dy, r: og.r, t: 0.9 };
    ov(ctx, Object.assign({ layer: 'back' }, o));
    ctx.drawImage(f.canvas, L - f.ax, T - f.ay);
    ov(ctx, Object.assign({ layer: 'front' }, o));
    f.still = { canvas: c, w: c.width, h: c.height, ax: L, ay: T,
      top: Math.min(T - f.ay + f.top, Math.floor(T + og.dy - Rm)), bottom: Math.max(T - f.ay + f.bottom, Math.ceil(T + og.dy + Rm)),
      left: Math.min(L - f.ax + f.left, L - Rm), right: Math.max(L - f.ax + f.right, L + Rm) };
    return f.still;
  }

  return { frame, get, still, pump, warm, warmBattle, prewarm, variant, flapPose, stepPose, posesOf, monKey, VIEWS, POSES, FLY, QUAD, pending: () => queue.length };
})();

// Canvas ampliado para a interface (cards, fichas, tela inicial)
function monsterCanvas(mon, scale = 2, cls) {
  const f = MonsterSprites.still(mon, 'fr');
  const c = document.createElement('canvas');
  c.width = f.w * scale; c.height = f.h * scale;
  c.className = cls || 'sprite';
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(f.canvas, 0, 0, f.w * scale, f.h * scale);
  return c;
}
