'use strict';
// =============================================================
// Caminhos no mapa (A*, 8 direções, sem cortar quina de obstáculo). Arquivo compartilhado (v0.33):
// quem decide o caminho de jogadores e monstros é o servidor (server/world.js, por server/path.js);
// o aparelho roda o MESMO A* só para começar a andar na hora em que o jogador pede, enquanto a
// resposta do servidor não chega (js/world.js: previsão), e se ajusta ao caminho que o servidor manda.
// =============================================================

const PathFind = (() => {
  const SQ2 = Math.SQRT2;
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ2], [1, -1, SQ2], [-1, 1, SQ2], [-1, -1, SQ2]];

  // fila de prioridade (heap binário) de índices de célula
  class Heap {
    constructor() { this.items = []; this.keys = []; }
    get size() { return this.items.length; }
    push(item, key) {
      const a = this.items, k = this.keys;
      let i = a.length;
      a.push(item); k.push(key);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (k[p] <= key) break;
        a[i] = a[p]; k[i] = k[p]; i = p;
      }
      a[i] = item; k[i] = key;
    }
    pop() {
      const a = this.items, k = this.keys;
      const top = a[0];
      const item = a.pop(), key = k.pop();
      if (a.length) {
        let i = 0;
        const n = a.length;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= n) break;
          if (c + 1 < n && k[c + 1] < k[c]) c++;
          if (k[c] >= key) break;
          a[i] = a[c]; k[i] = k[c]; i = c;
        }
        a[i] = item; k[i] = key;
      }
      return top;
    }
  }

  const octile = (ax, ay, bx, by) => {
    const dx = Math.abs(ax - bx), dy = Math.abs(ay - by);
    return (dx > dy ? dx : dy) + (SQ2 - 1) * (dx < dy ? dx : dy);
  };

  // walk(x, y) -> true se dá para pisar. near: aceita chegar a até `near` células
  // (Chebyshev) do destino (para falar com um NPC ou chegar perto de um monstro).
  // Devolve [[x, y], ...] a partir da origem, ou null.
  function findPath(W, H, walk, sx, sy, tx, ty, opts = {}) {
    const near = opts.near || 0;
    const maxLen = opts.maxLen || 90;
    const maxNodes = opts.maxNodes || 6000;
    const goal = (x, y) => Math.max(Math.abs(x - tx), Math.abs(y - ty)) <= near && walk(x, y);
    if (!walk(sx, sy)) return null;
    if (goal(sx, sy)) return [[sx, sy]];
    const N = W * H;
    const g = new Float64Array(N).fill(Infinity);
    const from = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const open = new Heap();
    const s = sy * W + sx;
    g[s] = 0;
    open.push(s, octile(sx, sy, tx, ty));
    let expanded = 0;
    while (open.size) {
      const cur = open.pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % W, cy = (cur - cx) / W;
      if (goal(cx, cy)) {
        const out = [];
        for (let c = cur; c !== -1; c = from[c]) out.push([c % W, Math.floor(c / W)]);
        out.reverse();
        return out.length - 1 <= maxLen ? out : null;
      }
      if (++expanded > maxNodes) return null;
      for (const [dx, dy, cost] of DIRS) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || !walk(nx, ny)) continue;
        // diagonal só se as duas células vizinhas estiverem livres (não corta quina)
        if (dx && dy && (!walk(cx + dx, cy) || !walk(cx, cy + dy))) continue;
        const ni = ny * W + nx;
        if (closed[ni]) continue;
        const ng = g[cur] + cost;
        if (ng < g[ni]) {
          g[ni] = ng;
          from[ni] = cur;
          open.push(ni, ng + octile(nx, ny, tx, ty) * 1.0001);
        }
      }
    }
    return null;
  }

  // célula livre mais próxima (busca em anéis) — para reposicionar quem ficou num lugar bloqueado
  function nearestWalkable(W, H, walk, x, y, maxR = 12) {
    if (x >= 0 && y >= 0 && x < W && y < H && walk(x, y)) return [x, y];
    for (let r = 1; r <= maxR; r++) {
      for (let j = -r; j <= r; j++) {
        for (let i = -r; i <= r; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          const nx = x + i, ny = y + j;
          if (nx >= 0 && ny >= 0 && nx < W && ny < H && walk(nx, ny)) return [nx, ny];
        }
      }
    }
    return null;
  }

  return { findPath, nearestWalkable, octile };
})();
