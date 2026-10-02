'use strict';
// =============================================================
// Desenho de um mapa inteiro num canvas (ferramentas: prévia e editor).
// Usa a mesma arte do jogo (js/worldart.js e js/avatar.js).
// =============================================================

const MapView = {
  // opts: { npcs: {id: def}, grid, zones, highlight: [x, y], sel }
  render(map, opts = {}) {
    const T = WORLD_TILE;
    const c = document.createElement('canvas');
    c.width = map.width * T; c.height = map.height * T;
    MapView.draw(c.getContext('2d'), map, opts);
    return c;
  },
  draw(ctx, map, opts = {}) {
    const T = WORLD_TILE;
    ctx.imageSmoothingEnabled = false;
    if (!opts.skipGround) ctx.drawImage(WorldArt.ground(map), 0, 0);
    const items = WorldArt.objectsOf(map).map((o) => ({ sort: o.sort, draw: () => ctx.drawImage(o.sp.canvas, o.px, o.py) }));
    for (const n of map.npcs || []) {
      const def = (opts.npcs || {})[n.id] || {};
      const look = def.look || lookFromSeed(hashString('npc:' + n.id));
      const f = Avatar.frame(look, n.dir || 's', 'idle');
      const fx = n.x * T + 8, fy = n.y * T + 12;
      items.push({ sort: fy, draw: () => {
        ctx.fillStyle = 'rgba(10,20,10,0.35)';
        ctx.fillRect(fx - 5, fy - 1, 10, 2);
        ctx.drawImage(f.canvas, Math.round(fx - f.ax), Math.round(fy - f.ay));
      } });
    }
    items.sort((a, b) => a.sort - b.sort);
    for (const it of items) it.draw();
    if (opts.zones) {
      for (const s of map.spawns || []) {
        const [x0, y0, x1, y1] = s.area;
        ctx.fillStyle = 'rgba(255,90,90,0.16)';
        ctx.fillRect(x0 * T, y0 * T, (x1 - x0 + 1) * T, (y1 - y0 + 1) * T);
        ctx.strokeStyle = 'rgba(255,120,120,0.9)';
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(x0 * T + 0.5, y0 * T + 0.5, (x1 - x0 + 1) * T - 1, (y1 - y0 + 1) * T - 1);
        ctx.setLineDash([]);
        ctx.fillStyle = '#ffd0d0';
        ctx.font = '9px monospace';
        ctx.fillText(s.id + ' · máx ' + s.max + (s.levels ? ' · nv ' + s.levels.join('-') : '') + (s.arena ? ' · arena ' + s.arena : ''), x0 * T + 3, y0 * T + 10);
      }
      for (const p of map.portals || []) {
        ctx.fillStyle = 'rgba(90,200,255,0.3)';
        ctx.fillRect(p.x * T, p.y * T, (p.w || 1) * T, (p.h || 1) * T);
        ctx.strokeStyle = '#7fd8ff';
        ctx.strokeRect(p.x * T + 0.5, p.y * T + 0.5, (p.w || 1) * T - 1, (p.h || 1) * T - 1);
        ctx.fillStyle = '#d8f4ff';
        ctx.font = '9px monospace';
        const label = '» ' + (p.to || '?') + (p.tx != null ? ' (' + p.tx + ',' + p.ty + ')' : '');
        const lx = Math.min(p.x * T + 2, map.width * T - label.length * 5.5 - 2);
        ctx.fillText(label, Math.max(2, lx), p.y * T + (p.y > 1 ? -3 : (p.h || 1) * T + 10));
      }
      if (map.spawn) {
        ctx.strokeStyle = '#ffe07a';
        ctx.lineWidth = 2;
        ctx.strokeRect(map.spawn[0] * T + 2, map.spawn[1] * T + 2, T - 4, T - 4);
        ctx.lineWidth = 1;
      }
    }
    if (opts.grid) {
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      for (let x = 0; x <= map.width; x++) { ctx.moveTo(x * T + 0.5, 0); ctx.lineTo(x * T + 0.5, map.height * T); }
      for (let y = 0; y <= map.height; y++) { ctx.moveTo(0, y * T + 0.5); ctx.lineTo(map.width * T, y * T + 0.5); }
      ctx.stroke();
    }
    if (opts.highlight) {
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(opts.highlight[0] * T + 0.5, opts.highlight[1] * T + 0.5, T - 1, T - 1);
    }
  },
};
