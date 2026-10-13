'use strict';
// =============================================================
// SOMBRAS (v0.49, pedido do dono do jogo: "vamos trabalhar melhor nas sombras que ficam embaixo dos monstros, dos
// bosses e dos personagens"). Só na tela.
// Antes, toda sombra era uma elipse lisa da largura do quadro (asas e caudas abertas faziam sombras enormes e chatas,
// chefes ficavam em cima de um risco) pintada de verde-escuro por cima do chão (na neve e na lava ela ficava verde).
// Agora a sombra sai do próprio modelo 3D (Forge.footprint): em cada ponto do chão, a altura da parte mais baixa do
// corpo em cima dele. Onde o corpo encosta (patas, pés, barriga baixa) a sombra é mais escura; onde ele passa alto
// (asas abertas, cauda erguida, quem voa ou flutua) ela clareia e some. A pegada é vista pela mesma câmera do sprite
// (girada pela vista e achatada pela inclinação), em 3 tons de pixel art (sem degradê), e escurece o chão
// multiplicando a cor de baixo ('multiply'): a grama fica verde-escura, a areia marrom e a neve azulada.
// O cálculo é feito uma vez por modelo (a vista só gira a pegada) e aos poucos (pump), como os quadros; até ficar
// pronto, uma mancha oval do mesmo jeito (blob).
// =============================================================
const Shadows = (() => {
  const TONE = [26, 34, 62];                   // a cor que multiplica o chão (fria: a luz do sol é quente)
  // os 3 tons: a partir de que ocupação (0 a 1) e com que força
  const STEPS = [{ at: 0.6, a: 0.48 }, { at: 0.3, a: 0.34 }, { at: 0.08, a: 0.21 }];
  // a inclinação com que a sombra é vista: a da câmera dos monstros (27°) para todos. O treinador e as montarias são
  // desenhados com uma câmera mais de frente (15°), que achataria a sombra deles numa risca
  const PITCH = 27;
  const prints = new Map();                    // modelo -> { fp, occ } (null: esperando na fila)
  const shades = new Map();                    // modelo + vista -> sombra pronta (ou null: sem nada no chão)
  const queue = [];

  // ---------------- a pegada ----------------
  // ocupação de cada célula: 1 onde o corpo chega mais perto do chão (patas, pés, barriga baixa), caindo até 0 na
  // altura FADE acima disso (proporcional ao corpo: asas e caudas altas clareiam), suavizada para a borda virar
  // penumbra em vez de recorte. Quem voa ou flutua (o ponto mais baixo do corpo acima do chão): a mesma forma, mais
  // espalhada e mais clara quanto mais alto (alt: a força da sombra inteira)
  function occOf(fp) {
    const { w, h, low } = fp;
    const base = fp.lowest, body = Math.max(4, fp.top - base);
    const fade = clamp(body * 0.62, 7, 120);
    let o = new Float32Array(w * h);
    for (let i = 0; i < o.length; i++) {
      const y = low[i] - base;
      if (y === Infinity) continue;
      o[i] = y < 0.8 ? 1 : clamp(1 - y / fade, 0, 1);
    }
    // a mancha de contato (a luz do céu que o corpo tapa): uma elipse em volta de onde o corpo chega perto do chão,
    // pesada pela ocupação, para ninguém de pernas finas (o treinador, os de patas compridas) ficar sem sombra
    let sw = 0, sx = 0, sz = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = o[j * w + i]; if (v > 0) { sw += v; sx += v * i; sz += v * j; } }
    if (sw > 0) {
      const cx = sx / sw, cz = sz / sw;
      let vx = 0, vz = 0;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = o[j * w + i]; if (v > 0) { vx += v * (i - cx) * (i - cx); vz += v * (j - cz) * (j - cz); } }
      const st = fp.step, rx = Math.max(2 * Math.sqrt(vx / sw) + 1.5 / st, 3.5 / st), rz = Math.max(2 * Math.sqrt(vz / sw) + 1.5 / st, 3.5 / st);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const dx = (i - cx) / rx, dz = (j - cz) / rz, d2 = dx * dx + dz * dz;
        if (d2 < 1) { const k = j * w + i, a = 0.5 * (1 - d2 * d2); if (a > o[k]) o[k] = a; }
      }
    }
    const r = Math.max(1, Math.round((1.6 + base / 5) / fp.step));
    o = blur(o, w, h, r);
    o = blur(o, w, h, r);
    return { o, alt: clamp(1 - base / (body * 0.8), 0.3, 1) };
  }
  // caixa (2r+1) nas duas direções
  function blur(src, w, h, r) {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h), n = 2 * r + 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let s = 0;
      for (let d = -r; d <= r; d++) { const x = i + d; if (x >= 0 && x < w) s += src[j * w + x]; }
      tmp[j * w + i] = s / n;
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let s = 0;
      for (let d = -r; d <= r; d++) { const y = j + d; if (y >= 0 && y < h) s += tmp[y * w + i]; }
      out[j * w + i] = s / n;
    }
    return out;
  }
  // valor da pegada num ponto qualquer (entre as células: bilinear)
  function sample(o, w, h, gx, gy) {
    const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j;
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : o[y * w + x]);
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  }
  // passo da grade: 1 px nos pequenos (o treinador), mais grosso nos grandes (a sombra é suave mesmo): a grade fica com
  // umas 50 células de lado no máximo, e o cálculo, em poucos milissegundos (os chefes enormes passavam de 40 ms)
  function stepOf(model) {
    let ext = 0;
    for (const p of model.prims) ext = Math.max(ext, Math.abs(p.bc[0]) + p.br, Math.abs(p.bc[2]) + p.br);
    return ext <= 20 ? 1 : ext <= 44 ? 2 : ext <= 66 ? 3 : 4;
  }
  function compute(build) {
    const model = build();
    const fp = model && Forge.footprint(model, stepOf(model));
    if (!fp) return { fp: null, occ: null, alt: 1 };
    const { o, alt } = occOf(fp);
    return { fp, occ: o, alt };
  }

  // ---------------- a sombra de uma vista ----------------
  // a pegada vista pela câmera: um ponto (x, z) do chão do modelo vai para a tela em (x·cos + z·sen, (−x·sen + z·cos)·sen(inclinação)),
  // a mesma conta do Forge.render (o chão fica em y = 0); âncora (ax, ay) = onde fica a origem do modelo, como no sprite
  function project(pr, yawDeg, pitchDeg) {
    const { fp, occ } = pr;
    if (!fp) return null;
    const a = yawDeg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), SP = Math.sin(pitchDeg * Math.PI / 180);
    const { x0, z0, step, w, h } = fp, X1 = x0 + w * step, Z1 = z0 + h * step;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, z] of [[x0, z0], [X1, z0], [x0, Z1], [X1, Z1]]) {
      const sx = x * ca + z * sa, sy = (-x * sa + z * ca) * SP;
      minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
    }
    minX = Math.floor(minX); minY = Math.floor(minY);
    const W = Math.max(1, Math.ceil(maxX) - minX), H = Math.max(1, Math.ceil(maxY) - minY);
    const lv = new Uint8Array(W * H);
    let left = W, right = -1;
    for (let j = 0; j < H; j++) {
      const sz = (minY + j + 0.5) / SP;
      for (let i = 0; i < W; i++) {
        const sx = minX + i + 0.5;
        const v = sample(occ, w, h, (sx * ca - sz * sa - x0) / step - 0.5, (sx * sa + sz * ca - z0) / step - 0.5);
        let t = 0;
        for (let q = 0; q < STEPS.length; q++) if (v >= STEPS[q].at) { t = STEPS.length - q; break; }
        if (!t) continue;
        lv[j * W + i] = t;
        if (i < left) left = i;
        if (i > right) right = i;
      }
    }
    if (right < 0) return null;
    return paint(lv, W, H, -minX, -minY, Math.max(-minX - left, right + 1 + minX), pr.alt);
  }
  // os tons (1 a 3) num canvas; alt: a força da sombra inteira (quem voa: mais clara)
  function paint(lv, W, H, ax, ay, half, alt = 1) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data;
    for (let k = 0; k < lv.length; k++) {
      const t = lv[k];
      if (!t) continue;
      d[k * 4] = TONE[0]; d[k * 4 + 1] = TONE[1]; d[k * 4 + 2] = TONE[2]; d[k * 4 + 3] = Math.round(STEPS[STEPS.length - t].a * alt * 255);
    }
    g.putImageData(img, 0, 0);
    return { canvas: c, ax, ay, w: W, h: H, half, alt };
  }

  // ---------------- a fila ----------------
  // pegada pronta, ou null (e o cálculo vai para a fila; urgent: na frente)
  function printOf(key, build, urgent) {
    const pr = prints.get(key);
    if (pr) return pr;
    if (!prints.has(key)) {
      prints.set(key, null);
      const it = { key, build };
      if (urgent) queue.unshift(it); else queue.push(it);
    }
    return null;
  }
  function pump(ms) {
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < ms) {
      const it = queue.shift();
      let pr;
      try { pr = compute(it.build); } catch (e) { console.error('Falha na sombra', it.key, e); pr = { fp: null, occ: null }; }
      prints.set(it.key, pr);
      if (prints.size > 600) { const k = prints.keys().next().value; if (prints.get(k)) prints.delete(k); }
    }
    return queue.length;
  }
  // a sombra de uma vista (cacheada); undefined enquanto a pegada está na fila
  function shadeOf(key, build, yawDeg, pitchDeg, urgent) {
    const vk = key + '#' + Math.round(yawDeg) + '#' + pitchDeg;
    if (shades.has(vk)) return shades.get(vk);
    const pr = printOf(key, build, urgent);
    if (!pr) return undefined;
    const sh = project(pr, yawDeg, pitchDeg);
    shades.set(vk, sh);
    if (shades.size > 1500) shades.delete(shades.keys().next().value);
    return sh;
  }

  // ---------------- quem tem sombra ----------------
  // monstro (luta e mapa): a do quadro parado; ko: a do desmaiado (deitado no chão)
  function monster(mon, view = 'fr', ko) {
    const [v, sign] = MonsterSprites.VIEWS[view] || MonsterSprites.VIEWS.fr;
    const pose = ko ? MonsterSprites.POSES.ko3.p : {};
    return shadeOf('m|' + MonsterSprites.monKey(mon) + (ko ? '|ko' : ''), () => Models.build(mon, pose), Models.viewYaw(mon, v) * sign, PITCH, true);
  }
  // treinador e NPC a pé
  function avatar(look, dir = 's') {
    return shadeOf('a|' + JSON.stringify(look), () => Avatar.build(look, 'idle'), Avatar.YAW[dir] != null ? Avatar.YAW[dir] : 0, PITCH, true);
  }
  // montaria (sem o treinador): parada no chão, ou no ar (pose: o quadro de voo de quem voa)
  function mount(id, dir = 's', pose = 'idle') {
    return shadeOf('t|' + id + '|' + pose, () => Mounts.build(id, pose), Mounts.YAW[dir] != null ? Mounts.YAW[dir] : 0, PITCH, true);
  }
  // mancha oval de meia-largura rx (enquanto a pegada não fica pronta, e onde não há modelo): os mesmos 3 tons
  const blobs = new Map();
  function blob(rx, flat) {
    rx = Math.max(3, Math.round(rx));
    const ry = Math.max(2, Math.round(rx * (flat || 0.42)));
    const k = rx + 'x' + ry;
    let b = blobs.get(k);
    if (b) return b;
    const W = rx * 2 + 1, H = ry * 2 + 1, lv = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const dx = (i - rx) / (rx + 0.5), dy = (j - ry) / (ry + 0.5), r2 = dx * dx + dy * dy;
      lv[j * W + i] = r2 < 0.3 ? 3 : r2 < 0.62 ? 2 : r2 < 1 ? 1 : 0;
    }
    b = paint(lv, W, H, rx, ry, rx);
    blobs.set(k, b);
    return b;
  }
  // desenha a sombra com a âncora em (x, y) (o pé), escurecendo o chão; alpha: mais clara (voo, salto, nascendo)
  function draw(ctx, sh, x, y, alpha) {
    if (!sh || alpha === 0) return;
    const op = ctx.globalCompositeOperation, ga = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'multiply';
    if (alpha != null) ctx.globalAlpha = ga * alpha;
    ctx.drawImage(sh.canvas, PX.snap(x - sh.ax), PX.snap(y - sh.ay));
    ctx.globalCompositeOperation = op;
    ctx.globalAlpha = ga;
  }
  return { monster, avatar, mount, blob, draw, pump, pending: () => queue.length, STEPS, TONE, _project: project, _occ: occOf };
})();
