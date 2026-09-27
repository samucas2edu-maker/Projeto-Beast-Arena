'use strict';
// =============================================================
// Sprites dos monstros: quadros renderizados pela Forja a partir
// do modelo 3D de cada monstro (ver forge.js e models.js).
// Vistas: fr/fl (frente 3/4 p/ direita/esquerda), br/bl (costas),
// sr/sl (lado). Poses: idle, walkA, walkB, atk.
// =============================================================

const MonsterSprites = (() => {
  const cache = new Map();
  const VIEWS = { fr: ['front', 1], fl: ['front', -1], br: ['back', 1], bl: ['back', -1], sr: ['side', 1], sl: ['side', -1] };
  const POSES = { idle: {}, walkA: { walk: 1 }, walkB: { walk: -1 }, atk: { atk: 1 } };

  function monKey(mon) {
    const c = mon.colors || {};
    return [mon.family, mon.parts.body, mon.parts.head, mon.parts.arms, mon.parts.legs, mon.element, mon.size,
      round2(c.h || 0), round2(c.s || 0), round2(c.l || 0), round2(c.h2 || 0), round2(c.l2 || 0), round2(c.h3 || 0)].join('|');
  }

  function frame(mon, view = 'fr', pose = 'idle') {
    const k = monKey(mon) + '|' + view + '|' + pose;
    let f = cache.get(k);
    if (f) return f;
    const [v, sign] = VIEWS[view] || VIEWS.fr;
    const yaw = Models.viewYaw(mon, v) * sign;
    let r;
    try {
      r = Forge.render(Models.build(mon, POSES[pose] || {}), yaw);
    } catch (e) {
      console.error('Falha ao renderizar sprite', mon.family, e);
      r = { buf: new Uint32Array(1), w: 1, h: 1, ax: 0, ay: 0, top: 0, bottom: 0, left: 0, right: 0 };
    }
    f = { canvas: Forge.toCanvas(r), w: r.w, h: r.h, ax: r.ax, ay: r.ay, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    cache.set(k, f);
    if (cache.size > 1200) cache.delete(cache.keys().next().value);
    return f;
  }

  // pré-renderiza todas as vistas/poses (≈ 24 quadros, poucos ms cada)
  function prewarm(mon) {
    for (const v in VIEWS) for (const p in POSES) frame(mon, v, p);
  }

  // variantes: branco (acerto), cinza (nocaute), pedra (petrificado)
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
      else if (kind === 'stone') { const v = g * 0.5 + 72; d[i] = v; d[i + 1] = v * 0.97; d[i + 2] = v * 0.9; }
    }
    ctx.putImageData(img, 0, 0);
    f[kind] = c;
    return c;
  }

  return { frame, prewarm, variant, VIEWS, POSES };
})();

// Canvas ampliado para a interface (cards, fichas, tela inicial)
function monsterCanvas(mon, scale = 2, cls) {
  const f = MonsterSprites.frame(mon, 'fr', 'idle');
  const c = document.createElement('canvas');
  c.width = f.w * scale; c.height = f.h * scale;
  c.className = cls || 'sprite';
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(f.canvas, 0, 0, f.w * scale, f.h * scale);
  return c;
}
