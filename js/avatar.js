'use strict';
// =============================================================
// Personagem do jogador (e dos NPCs): modelo 3D em pixel art feito
// pela Forja a partir da aparência escolhida (js/data/avatar.js).
// 8 direções (s, se, e, ne, n, nw, w, sw) e poses de caminhada.
// Os quadros são renderizados sob demanda e guardados em cache.
// =============================================================

const Avatar = (() => {
  const DIRS = ['s', 'se', 'e', 'ne', 'n', 'nw', 'w', 'sw'];
  const YAW = { s: 0, se: 45, e: 90, ne: 135, n: 180, nw: -135, w: -90, sw: -45 };
  const POSES = ['idle', 'walkA', 'pass', 'walkB'];
  const cache = new Map();

  const key = (look) => AVATAR_KEYS.map((k) => look[k]).join('.');
  const opt = (k, look) => AVATAR_OPTIONS[k][clamp(look[k] | 0, 0, AVATAR_OPTIONS[k].length - 1)];

  // modelo: unidade = 1 pixel do sprite; chão em y = 0; frente = +z
  function build(look, pose) {
    const walk = pose === 'walkA' ? 1 : pose === 'walkB' ? -1 : 0;
    const bob = pose === 'pass' ? 0.5 : 0;
    const E = (x, y, z, rx, ry, rz, m, o) => Forge.ell(x, y + bob, z, rx, ry, rz, m, Object.assign({ k: 0.9 }, o || {}));
    const Cn = (ax, ay, az, bx, by, bz, r1, r2, m, o) => Forge.cone(ax, ay + bob, az, bx, by + bob, bz, r1, r2, m, Object.assign({ k: 0.8 }, o || {}));
    const skin = opt('skin', look), hairC = opt('hairColor', look), c1 = opt('color', look), c2 = opt('color2', look);
    const hair = AVATAR_OPTIONS.hair[look.hair], hat = AVATAR_OPTIONS.hat[look.hat], outfit = AVATAR_OPTIONS.outfit[look.outfit];
    // materiais: 0 pele, 1 roupa, 2 calça, 3 chapéu, 4 cabelo, 5 sapato, 6 detalhe
    const hatC = opt('hatColor', look);
    const mats = [
      Forge.ramp(...skin), Forge.ramp(...c1), Forge.ramp(...c2), Forge.ramp(...hatC),
      Forge.ramp(...hairC), Forge.ramp(0, 0, 0.14),
      // detalhe (faixa do boné, cinto, gola): contraste com a cor principal
      Forge.ramp(c1[0], clamp(c1[1] * 0.6, 0, 1), c1[2] > 0.6 ? c1[2] - 0.45 : clamp(c1[2] + 0.35, 0, 0.95)),
    ];
    const prims = [];
    const dress = outfit === 'vestido';
    const longSleeve = outfit === 'jaqueta' || outfit === 'tunica';
    for (const sd of [1, -1]) {
      const sw = walk * sd;                     // perna que vai para a frente
      const fz = sw * 1.5, fy = sw > 0 ? 0.5 : 0;
      if (!dress) prims.push(Cn(sd * 1.2, 4.6, 0, sd * 1.3, 1.3 + fy, fz, 1.2, 1.1, 2, { g: sd > 0 ? 1 : 2 }));    // pernas
      else prims.push(Cn(sd * 1.1, 3, 0, sd * 1.2, 1.3 + fy, fz, 0.9, 0.85, 0, { g: sd > 0 ? 1 : 2 }));
      prims.push(E(sd * 1.3, 0.8 + fy, 0.5 + fz, 1.3, 0.9, 1.7, 5, { g: sd > 0 ? 1 : 2 }));                          // sapatos
      const az = -sw * 1.3;                                                                                       // braços balançam ao contrário
      prims.push(Cn(sd * 2.7, 8.8, 0, sd * 3.3, 5.4, 0.8 + az, 1, 0.9, longSleeve ? 1 : 0, { g: sd > 0 ? 3 : 4 }));
      if (!longSleeve) prims.push(E(sd * 2.8, 8.4, 0, 1.25, 1.1, 1.2, 1, { g: sd > 0 ? 3 : 4 }));             // manga curta
      prims.push(E(sd * 3.4, 5 , 0.9 + az, 1, 1, 1, 0, { g: sd > 0 ? 3 : 4 }));                                  // mãos
    }
    // tronco
    if (dress) prims.push(Cn(0, 8.4, 0, 0, 2.2, 0, 2.6, 4.1, 1, { g: 0 }));
    prims.push(E(0, 7.2, 0, 3.1, 3.1, 2.4, 1, { g: 0 }));
    if (outfit === 'tunica') { prims.push(Cn(0, 6.4, 0, 0, 3.4, 0, 3.2, 3.6, 1, { g: 0 })); prims.push(E(0, 5.6, 0, 3.3, 0.7, 2.6, 6, { g: 0, k: 0.3 })); }
    if (outfit === 'jaqueta') prims.push(E(0, 7.6, 1.3, 1.3, 2.4, 1.2, 6, { g: 0, k: 0.3 }));    // camiseta por baixo
    // cabeça
    prims.push(E(0, 12.8, 0.6, 4.4, 4.1, 4.0, 0, { g: 5 }));
    // cabelo
    if (hair === 'curto') prims.push(E(0, 14, -1.4, 4.6, 3.6, 3.4, 4, { g: 5 }));
    else if (hair === 'espetado') {
      prims.push(E(0, 14.2, -1.2, 4.6, 3.4, 3.4, 4, { g: 5 }));
      for (const [x, z] of [[-2.4, 0.6], [0, 1.2], [2.4, 0.6], [-1.3, -1.8], [1.3, -1.8]]) prims.push(Cn(x * 0.9, 15.6, z, x * 1.25, 19, z * 1.2, 1.6, 0.3, 4, { g: 5, k: 0.5 }));
    } else if (hair === 'longo') {
      prims.push(E(0, 14, -1.4, 4.7, 3.7, 3.5, 4, { g: 5 }));
      prims.push(E(0, 10.2, -2.6, 4.2, 4.2, 2.2, 4, { g: 5 }));
    } else if (hair === 'rabo') {
      prims.push(E(0, 14, -1.4, 4.6, 3.6, 3.4, 4, { g: 5 }));
      prims.push(Cn(0, 14.6, -4.2, 0, 9.8, -5.4, 1.6, 0.9, 4, { g: 5 }));
    } else if (hair === 'coque') {
      prims.push(E(0, 14, -1.4, 4.6, 3.6, 3.4, 4, { g: 5 }));
      prims.push(E(0, 17.6, -1.6, 2.1, 2, 2.1, 4, { g: 5 }));
    }
    // chapéu
    if (hat === 'bone') {
      prims.push(E(0, 16.6, -0.4, 4.6, 2.4, 4.3, 3, { g: 6 }));
      prims.push(E(0, 16.9, 2, 3.1, 1.5, 2.2, 6, { g: 6, k: 0.5 }));
      prims.push(E(0, 15.7, 3.7, 3.5, 0.55, 1.8, 3, { g: 6, k: 0.4 }));
    } else if (hat === 'gorro') {
      prims.push(E(0, 16.2, -0.2, 4.7, 3.1, 4.4, 3, { g: 6 }));
      prims.push(E(0, 14.4, 0, 4.8, 0.9, 4.5, 6, { g: 6, k: 0.4 }));
      prims.push(E(0, 19.4, -0.6, 1.2, 1.2, 1.2, 6, { g: 6 }));
    } else if (hat === 'faixa') {
      prims.push(E(0, 15.2, 0.4, 4.7, 0.9, 4.3, 3, { g: 6, k: 0.4 }));
    } else if (hat === 'chapeu') {
      prims.push(E(0, 15.6, 0.4, 7.2, 0.6, 7, 3, { g: 6, k: 0.4 }));
      prims.push(E(0, 17.4, 0.2, 3.9, 2.2, 3.8, 3, { g: 6 }));
      prims.push(E(0, 16.2, 0.2, 4, 0.6, 3.9, 6, { g: 6, k: 0.3 }));
    }
    const eye = opt('eyes', look);
    const er = hslToRgb(eye[0], eye[1], eye[2]);
    const K = packRgba(er[0], er[1], er[2], 255);
    const pattern = () => ({ w: 1, h: 2, px: [K, K] });
    const decals = [1, -1].map((sd) => ({ x: sd * 1.5, y: 12.4 + bob, z: 4.4, nx: sd * 0.32, ny: 0.05, nz: 0.95, pattern }));
    return { prims, mats, decals };
  }

  function frame(look, dir = 's', pose = 'idle') {
    const k = key(look) + '|' + dir + '|' + pose;
    let f = cache.get(k);
    if (f) return f;
    let r;
    try { r = Forge.render(build(look, pose), YAW[dir] != null ? YAW[dir] : 0); }
    catch (e) { console.error('Falha ao desenhar personagem', e); r = { buf: new Uint32Array(1), w: 1, h: 1, ax: 0, ay: 0, top: 0, bottom: 0, left: 0, right: 0 }; }
    f = { canvas: Forge.toCanvas(r), w: r.w, h: r.h, ax: r.ax, ay: r.ay, top: r.top, bottom: r.bottom };
    cache.set(k, f);
    if (cache.size > 1500) cache.delete(cache.keys().next().value);
    return f;
  }
  // ângulo livre (treinadores na arena de batalha)
  function frameYaw(look, yaw) {
    const k = key(look) + '|yaw' + yaw;
    let f = cache.get(k);
    if (f) return f;
    const r = Forge.render(build(look, 'idle'), yaw);
    f = { canvas: Forge.toCanvas(r), w: r.w, h: r.h, ax: r.ax, ay: r.ay, top: r.top, bottom: r.bottom };
    cache.set(k, f);
    return f;
  }
  // quadro pronto ou o parado da mesma direção (o resto é feito aos poucos)
  const queue = [];
  function get(look, dir, pose) {
    const k = key(look) + '|' + dir + '|' + pose;
    const f = cache.get(k);
    if (f) return f;
    if (pose !== 'idle' && !queue.some((q) => q.k === k)) queue.push({ k, look, dir, pose });
    return frame(look, dir, 'idle');
  }
  function pump(ms) {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < ms) {
      const q = queue.shift();
      if (!cache.has(q.k)) frame(q.look, q.dir, q.pose);
    }
    return queue.length;
  }
  // direção pela diferença de posição (tela: y para baixo = sul)
  function dirOf(dx, dy) {
    if (!dx && !dy) return null;
    const a = Math.atan2(dy, dx) * 180 / Math.PI;     // 0 = leste, 90 = sul
    const idx = ((Math.round(a / 45) % 8) + 8) % 8;
    return ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'][idx];
  }
  // retrato para a interface (canvas ampliado)
  function portrait(look, scale = 3, dir = 's') {
    const f = frame(look, dir, 'idle');
    const c = document.createElement('canvas');
    c.width = f.w * scale; c.height = f.h * scale;
    c.className = 'avatar-portrait';
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(f.canvas, 0, 0, f.w * scale, f.h * scale);
    return c;
  }
  return { build, frame, frameYaw, get, pump, dirOf, portrait, DIRS, POSES, YAW };
})();
