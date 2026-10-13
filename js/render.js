'use strict';
// =============================================================
// Renderização da batalha em 288x216 (pixels grandes, estilo da
// referência). A simulação continua em 480x360; tudo é convertido
// pela escala RS (0,6).
// Vista (setView): no computador e no celular deitado, a arena inteira
// com o HUD por cima. No celular em pé, a arena é recortada dos lados
// (uma câmera segue os lutadores) para ficar alta na tela, e o HUD vai
// para faixas acima e abaixo dela.
// =============================================================

const px = (v) => Math.round(v * RS);

// Ícones de status 5x5
const STATUS_ICONS = {
  drop: ['..#..', '.###.', '#####', '#####', '.###.'],
  bolt: ['...#.', '..#..', '.###.', '..#..', '.#...'],
  rock: ['.##..', '####.', '#####', '.####', '..##.'],
  flame: ['..#..', '.##..', '.###.', '#####', '.###.'],
  tired: ['####.', '..#..', '.#...', '####.', '.....'],
  stone: ['#####', '#.#.#', '#####', '#.#.#', '#####'],
  mute: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  crack: ['#..#.', '.#..#', '..#..', '#..#.', '.#..#'],
  blood: ['..#..', '.###.', '.###.', '#####', '.###.'],
  stars: ['#.#.#', '.###.', '#####', '.###.', '#.#.#'],
  slow: ['..#..', '..#..', '#.#.#', '.###.', '..#..'],
  down: ['..#..', '..#..', '#.#.#', '.###.', '..#..'],
  up: ['..#..', '.###.', '#.#.#', '..#..', '..#..'],
  shield: ['#####', '#####', '#####', '.###.', '..#..'],
  rage: ['.###.', '.###.', '..#..', '.....', '..#..'],
  eye: ['.....', '.###.', '##.##', '.###.', '.....'],
  plus: ['..#..', '..#..', '#####', '..#..', '..#..'],
  poison: ['.###.', '#.#.#', '#####', '.###.', '.#.#.'],
  blind: ['#....', '.###.', '##.##', '.###.', '....#'],
  fear: ['.###.', '#.#.#', '#####', '#.#.#', '#.#.#'],
  root: ['#.#.#', '.###.', '..#..', '.###.', '#.#.#'],
  target: ['.###.', '#...#', '#.#.#', '#...#', '.###.'],
  taunt: ['..#..', '..#..', '..#..', '.....', '..#..'],
  expose: ['#.#.#', '.....', '#.#.#', '.....', '#.#.#'],
  guard: ['#####', '#.#.#', '#####', '.#.#.', '..#..'],
  wing: ['#....', '##...', '###..', '.###.', '..###'],
  swords: ['#...#', '.#.#.', '..#..', '.###.', '#...#'],
  mirror: ['#####', '#...#', '#.#.#', '#...#', '#####'],
  wound: ['#...#', '.#.#.', '..#..', '.###.', '#####'],
  confuse: ['.###.', '#...#', '..##.', '.....', '..#..'],
  skull: ['.###.', '#.#.#', '#####', '.###.', '.#.#.'],
  fang: ['#####', '#.#.#', '#...#', '.#.#.', '.#.#.'],
  cocoon: ['.###.', '#.#.#', '##.##', '#.#.#', '.###.'],
};
// zonas do ambiente desenhadas como nuvens/efeitos (sem arte de chão)
const ENV_STYLED = { swarm: 1, mist: 1, toxic: 1 };

// Categoria visual de uma habilidade (cura, escudo, buff, debuff, controle, defesa, dano): cor e ícone
const AB_CATS = {
  heal:    { color: '#6dff8b', icon: 'plus' },
  shield:  { color: '#9fd8ff', icon: 'shield' },
  buff:    { color: '#ffd43b', icon: 'up' },
  debuff:  { color: '#c9a0ff', icon: 'down' },
  control: { color: '#ff9ad5', icon: 'stars' },
  defense: { color: '#e8c98a', icon: 'guard' },
  damage:  { color: '#ffffff', icon: 'swords' },
};
function abilityCat(ab) {
  const k = ab.kind, t = ab.tags || [];
  if (k === 'shieldAlly' || k === 'cocoon' || t.includes('shield')) return 'shield';
  if (k === 'heal' || k === 'healAoe' || k === 'purify' || k === 'hot' || t.includes('heal') || t.includes('revive')) return 'heal';
  if (t.includes('cc') || (t.includes('control') && !t.includes('damage') && !t.includes('debuff'))) return 'control';
  if (t.includes('debuff') || t.includes('mark')) return 'debuff';
  if (k === 'buffAllies' || k === 'selfBuff' || k === 'energyGift' || t.includes('buff')) return 'buff';
  if (t.includes('defensive') || t.includes('guard') || t.includes('taunt') || t.includes('wall')) return 'defense';
  return 'damage';
}
// ícone 5x5 ampliado (s = tamanho do "pixel")
function drawIconBig(ctx, icon, x, y, color, s) {
  const P = STATUS_ICONS[icon];
  if (!P) return;
  ctx.fillStyle = 'rgba(8,16,20,0.8)';
  ctx.fillRect(x - 1, y - 1, 5 * s + 2, 5 * s + 2);
  ctx.fillStyle = color;
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (P[j][i] === '#') ctx.fillRect(x + i * s, y + j * s, s, s);
}
// seta (^ ou v) de 7x4 px com sombra, para buffs e debuffs
function drawChevron(ctx, x, y, up, color) {
  for (const [pass, col] of [[1, '#081014'], [0, color]]) {
    ctx.fillStyle = col;
    for (let j = 0; j < 4; j++) {
      const d = up ? j : 3 - j;
      ctx.fillRect(x + 3 - d, y + j + pass, 1, 1);
      ctx.fillRect(x + 3 + d, y + j + pass, 1, 1);
    }
  }
}

function drawIcon(ctx, icon, x, y, color) {
  const P = STATUS_ICONS[icon];
  if (!P) return;
  ctx.fillStyle = 'rgba(8,16,20,0.75)';
  ctx.fillRect(x - 1, y - 1, 7, 7);
  ctx.fillStyle = color;
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (P[j][i] === '#') ctx.fillRect(x + i, y + j, 1, 1);
}

// cores do HUD (amostradas do vídeo de referência)
const HUD = { panel: '#1f3a42', border: '#2b4c51', outline: '#081014', text: '#c0d4be', muted: '#7f9a94', hp: '#40c898', hpLight: '#8ff0c8', hpBg: '#0d1c20', en: '#e8c95a', enemy: '#e07a6a', enemyLight: '#ffb4a4' };

// elipse cheia em pixels
function pxEllipse(ctx, cx, cy, rx, ry) {
  if (typeof PX !== 'undefined') { cx = PX.snap(cx); cy = PX.snap(cy); } else { cx = Math.round(cx); cy = Math.round(cy); }
  const R = Math.max(1, Math.round(ry));
  for (let dy = -R; dy <= R; dy++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / (ry || 1)) * (dy / (ry || 1)))));
    ctx.fillRect(cx - half, cy + dy, half * 2 + 1, 1);
  }
}
// contorno de elipse (pontilhado opcional)
function pxRing(ctx, cx, cy, rx, ry, dashed) {
  const n = Math.max(16, Math.floor((rx + ry) * 1.6));
  for (let i = 0; i < n; i++) {
    if (dashed && i % 4 >= 2) continue;
    const a = (i / n) * Math.PI * 2;
    ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1);
  }
}

// Aura (cosmético, v0.30): anel do chão com brilho, pontos girando nas cores da aura e faíscas que sobem.
// layer 'back' = a parte de trás do anel e o brilho (embaixo de quem tem a aura); 'front' = a parte da frente e
// as faíscas (por cima). Na luta e no mapa, o mesmo desenho. seed desencontra uma aura da outra.
function drawAuraRing(ctx, auraId, cx, cy, rx, ry, t, seed, layer) {
  const aura = typeof COSMETICS !== 'undefined' && COSMETICS[auraId] && COSMETICS[auraId].kind === 'aura' ? COSMETICS[auraId] : null;
  if (!aura) return;
  const cols = aura.colors, s = ((seed || 0) * 0.618) % 1;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2 + s * 6.28);
  ctx.save();
  if (layer !== 'front') {
    // brilho no chão
    ctx.globalAlpha = 0.24 + 0.14 * pulse;
    ctx.fillStyle = cols[0];
    pxEllipse(ctx, cx, cy, rx + 1, ry + 0.8);
    ctx.globalAlpha = 0.3 + 0.12 * pulse;
    ctx.fillStyle = cols[1 % cols.length];
    pxEllipse(ctx, cx, cy, Math.max(2, rx * 0.55), Math.max(1, ry * 0.55));
  }
  // anel: traços de 2 pixels girando (os de trás com a camada de trás, os da frente com a da frente)
  const n = Math.max(22, Math.round(rx * 2.2));
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + t * 1.3 + s * 6.28;
    const front = Math.sin(a) > 0;
    if ((layer === 'front') !== front) continue;
    ctx.globalAlpha = 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 6 + i * 1.9));
    ctx.fillStyle = cols[i % cols.length];
    ctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), i % 3 ? 2 : 1, i % 4 ? 1 : 2);
  }
  // faíscas subindo do anel (na frente)
  if (layer !== 'back') {
    for (let k = 0; k < 9; k++) {
      const ph = (t * 0.8 + k / 9 + s) % 1;
      const a = (k * 2.39 + s * 6.28) % (Math.PI * 2);
      const x = cx + Math.cos(a) * rx * 0.85, y = cy + Math.sin(a) * ry - ph * (10 + rx * 0.6);
      ctx.globalAlpha = (1 - ph) * 0.9;
      ctx.fillStyle = cols[(k + 1) % cols.length];
      ctx.fillRect(Math.round(x), Math.round(y), 1, k % 2 ? 2 : 1);
    }
  }
  ctx.restore();
}

class BattleRenderer {
  constructor(canvas, battle, opts = {}) {
    this.canvas = canvas;
    canvas.width = RW; canvas.height = RH;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.opts = opts;
    this.showDetails = !!opts.showDetails;
    this.playerTrainerSeed = opts.playerTrainerSeed || 7;
    this.enemyTrainerSeed = opts.enemyTrainerSeed != null ? opts.enemyTrainerSeed : null;
    // aparência do personagem do jogador e do NPC treinador (js/avatar.js)
    this.playerLook = opts.playerLook || null;
    // (v0.50) luta contra Boss Global: os treinadores de todo o grupo, lado a lado (antes só o de quem olhava)
    this.playerLooks = Array.isArray(opts.playerLooks) && opts.playerLooks.length > 1 ? opts.playerLooks.slice(0, 6) : null;
    this.enemyLook = opts.enemyLook || null;
    // vista: vw = largura visível da arena (px do render); top/bot = faixas do HUD; camX = câmera
    this.vw = RW; this.top = 0; this.bot = 0; this.bands = false; this.camX = 0; this.camT = null;
    this.setBattle(battle);
  }

  setBattle(b) {
    this.battle = b;
    this.bg = Scenery.background(b.biomeId, b.arenaSeed);
    this.fs = new Map();
    // só a vista inicial de cada um fica pronta agora; o resto é renderizado aos poucos (MonsterSprites.pump)
    MonsterSprites.warmBattle(b.fighters.map((f) => ({ mon: f.mon, view: f.side === 0 ? 'br' : 'fl' })));
    if (this.bands) this.setView(this.vw, true);
  }

  // ---------------- vista (tamanho do canvas, câmera, faixas do HUD) ----------------
  // vw: quanto da largura da arena aparece (RW = tudo); bands: HUD fora da arena (faixas em cima e embaixo)
  setView(vw, bands) {
    vw = clamp(Math.round(vw), 160, RW);
    let top = 0, bot = 0;
    if (bands) {
      const b = this.battle;
      const n = Math.max(1, b.realFighters(0).length, b.realFighters(1).length);
      top = 7 + (n > 3 ? 7 : 11) * n;   // painel das equipes (ver drawTeamPanel) com margens
      bot = 13;                          // barra de baixo (local, tempo, poções)
    }
    const changed = vw !== this.vw || top !== this.top || bot !== this.bot || !!bands !== this.bands;
    this.vw = vw; this.top = top; this.bot = bot; this.bands = !!bands;
    if (changed || this.canvas.width !== vw || this.canvas.height !== top + RH + bot) {
      this.canvas.width = vw; this.canvas.height = top + RH + bot;
      this.ctx.imageSmoothingEnabled = false;   // mudar o tamanho do canvas zera o contexto
      this.camT = null;                          // câmera vai direto para a luta
    }
  }
  get viewW() { return this.canvas.width; }
  get viewH() { return this.canvas.height; }

  // câmera (só quando a arena está recortada): centraliza os lutadores de pé, sem sair da arena
  updateCamera(b) {
    const span = RW - this.vw;
    if (span <= 0) { this.camX = 0; return; }
    let lo = Infinity, hi = -Infinity;
    for (const pass of [0, 1]) {   // de pé primeiro; se todos caíram, enquadra os nocauteados
      for (const f of b.fighters) {
        if (f.dead || (!pass && f.ko)) continue;
        const x = px(f.x);
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      }
      if (lo !== Infinity) break;
    }
    const target = lo === Infinity ? span / 2 : clamp((lo + hi) / 2 - this.vw / 2, 0, span);
    const now = performance.now();
    if (this.camT == null) this.camX = target;
    else this.camX += (target - this.camX) * (1 - Math.exp(-Math.min(0.1, (now - this.camT) / 1000) * 3.5));
    this.camT = now;
  }
  // coordenadas da arena -> canvas (para quem desenha por cima, como a poção de docilizar)
  worldTransform(ctx) { ctx.translate(-Math.round(this.camX), this.top); }

  // ---------------- estado visual de cada lutador ----------------
  state(f) {
    let st = this.fs.get(f.id);
    if (!st) {
      const src = f.isClone && f.cloneOf ? this.fs.get(f.cloneOf.id) : null;
      st = { view: src ? src.view : f.side === 0 ? 'br' : 'fl', hx: src ? src.hx : f.side === 0 ? 1 : -1, off: Math.random() * 10,
        atkT: -9, atkDur: 0.2, hitT: -9, landT: -9, koT: null, walkPh: 0 };
      this.fs.set(f.id, st);
    }
    return st;
  }

  updateView(f, b, st) {
    let dx = 0, dy = 0;
    const a = f.action;
    // giro (habilidade) e arremessado: passa por todas as vistas
    if (a && (a.type === 'spin' || a.type === 'thrown')) {
      const ring = ['fr', 'sr', 'br', 'bl', 'sl', 'fl'];
      st.view = ring[Math.floor(b.time * (a.type === 'spin' ? 16 : 11)) % 6];
      return;
    }
    const speed = Math.hypot(f.vx, f.vy);
    if (a && (a.type === 'dash' || a.type === 'swoop' || a.type === 'dive') && a.tgt) { dx = a.tgt.x - f.x; dy = a.tgt.y - f.y; }
    else if (a && a.type === 'leap') { dx = a.tx - a.fx; dy = a.ty - a.fy; }
    else if (a && a.type === 'retreat') { dx = a.dx; dy = a.dy; }
    else if (a && a.type === 'thrown') { dx = a.fx - a.tx; dy = a.fy - a.ty; }
    else if (f.cast && f.cast.tgt && f.cast.tgt !== f) { dx = f.cast.tgt.x - f.x; dy = f.cast.tgt.y - f.y; }
    else if (speed > 12) { dx = f.vx; dy = f.vy; }
    else if (f.target && b.alive(f.target)) { dx = f.target.x - f.x; dy = f.target.y - f.y; }
    if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
    if (Math.abs(dx) > 1) st.hx = dx > 0 ? 1 : -1;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    const cur = st.view[0];
    let kind;
    if (cur === 's') kind = ay > ax * 1.15 ? (dy > 0 ? 'f' : 'b') : 's';
    else kind = ax > ay * 2.4 ? 's' : (dy > 0 ? 'f' : 'b');
    st.view = kind + (st.hx > 0 ? 'r' : 'l');
  }

  // ---------------- animação ----------------
  // Lê o estado da simulação e escolhe a pose (quadro) e o deslocamento do sprite.
  // Os temporizadores da simulação (anim.attack / anim.hit) só diminuem: se subiram, começou um evento novo.
  animate(f, b, st) {
    const t = b.time;
    const dt = st.lastT != null ? clamp(t - st.lastT, 0, 0.1) : 0;
    st.lastT = t;
    const moved = st.px != null ? Math.hypot(f.x - st.px, f.y - st.py) : 0;
    st.px = f.x; st.py = f.y;
    if (f.anim.attack > (st.prevAtk || 0) + 0.001) { st.atkT = t; st.atkDur = Math.max(0.12, f.anim.attack); st.atkDx = f.anim.attackDx; st.atkDy = f.anim.attackDy; }
    st.prevAtk = f.anim.attack;
    if (f.anim.hit > (st.prevHit || 0) + 0.001 && t - st.hitT > 0.3) {
      st.hitT = t;
      const s = f.lastAttacker && f.lastAttacker !== f ? f.lastAttacker : null;
      const dx = s ? f.x - s.x : -st.hx, dy = s ? f.y - s.y : 0, l = Math.hypot(dx, dy) || 1;
      st.hitDx = dx / l; st.hitDy = dy / l;
    }
    st.prevHit = f.anim.hit;
    const z = f.z || 0;
    if ((st.prevZ || 0) > 1.5 && z <= 0.5) st.landT = t;
    st.prevZ = z;

    const out = { pose: 'idle', ox: 0, oy: 0 };
    const a = f.action;
    if (b.hasStatus(f, 'petrified')) return out;
    if (a && a.type === 'thrown') { out.pose = 'hurt'; return out; }
    // golpe: estica e avança na direção do alvo, depois assenta (achata) e volta
    const ae = t - st.atkT;
    if (ae < st.atkDur * 1.5) {
      const k = ae / st.atkDur;
      if (k < 0.75) {
        out.pose = 'atk';
        const e = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.55;
        out.ox = Math.round(st.atkDx * 4 * e); out.oy = Math.round(st.atkDy * 2.5 * e);
      } else out.pose = 'land';
      return out;
    }
    // dano: encolhe, fecha os olhos e recua para longe de quem bateu
    const he = t - st.hitT;
    if (he < 0.24) {
      out.pose = 'hurt';
      const e = 1 - he / 0.24;
      out.ox = Math.round(st.hitDx * 2.5 * e); out.oy = Math.round(st.hitDy * 1.5 * e);
      return out;
    }
    // atordoado: olhos fechados, cambaleando
    if (b.hasStatus(f, 'stunned')) { out.pose = 'blink'; out.ox = Math.round(Math.sin(t * 7) * 1.2); return out; }
    // conjuração: concentra, prepara o golpe e treme no fim
    if (f.cast && f.cast.total > 0.05) {
      const p = f.cast.t / f.cast.total;
      out.pose = p < 0.3 ? 'breath' : 'windup';
      if (p > 0.6) out.ox = Math.floor(t * 24) % 2;
      return out;
    }
    // investidas
    if (a && (a.type === 'dash' || a.type === 'spin' || (a.type === 'swoop' && a.phase === 'out'))) { out.pose = 'atk'; return out; }
    // no ar (salto, recuo) e pouso
    if (z > 1.5) { out.pose = 'jump'; return out; }
    if (t - st.landT < 0.14) { out.pose = 'land'; return out; }
    // voadores: as asas batem o tempo todo (mais rápido quando se deslocam), sem passos no chão; o quadro sai da fase
    // da batida (o corpo sobe e desce junto, dentro do modelo)
    if (Models.flies(f.mon)) {
      const going = Math.hypot(f.vx, f.vy) > 12 || (dt > 0 && moved / dt > 14);
      st.flapPh = (st.flapPh == null ? st.off || 0 : st.flapPh) + (f.boss ? 1.5 : 2.4) * (going ? 1.4 : 1) * dt;
      out.pose = MonsterSprites.flapPose(st.flapPh);
      return out;
    }
    // andando: o ciclo acompanha a distância percorrida (os pés não "patinam"). v0.48: quem anda em quatro patas avança
    // pela passada dele (Models.stepLength: a pata parada no chão acompanha o chão) nos 8 quadros do passo; out.land =
    // uma pata da frente pousou agora (a tela treme com os chefes)
    if (Math.hypot(f.vx, f.vy) > 12 || (dt > 0 && moved / dt > 14)) {
      const rate = Models.quad(f.mon) ? clamp(moved / Models.stepLength(f.mon) / (dt || 1 / 60), 0.5, 4)
        : clamp(moved / 22 / (dt || 1 / 60), 1.3, 3.2);   // ciclos de passo por segundo
      const ph0 = st.walkPh;
      st.walkPh += rate * dt;
      out.land = Models.footfall(f.mon, ph0, st.walkPh);
      out.pose = MonsterSprites.stepPose(f.mon, st.walkPh);
      return out;
    }
    // parado: respira e pisca de vez em quando
    if (st.nextBlink == null) st.nextBlink = t + 1 + Math.random() * 3;
    if (t >= st.nextBlink) {
      if (t - st.nextBlink < 0.13) { out.pose = 'blink'; return out; }
      st.nextBlink = t + 2.2 + Math.random() * 2.8;
    }
    let period = 1.3;
    if (b.hasStatus(f, 'tired')) period = 1.9;
    else if (b.hasStatus(f, 'enraged') || b.hasStatus(f, 'hasted')) period = 0.9;
    out.pose = ((t + st.off) % period) / period < 0.5 ? 'idle' : 'breath';
    return out;
  }

  // ---------------- quadro ----------------
  // relógio visual: o da luta para quando ela acaba; este segue, para a queda final não congelar
  vtime(b) { return b.time + (b.state === 'ended' ? b.endT : 0); }
  // quanto a tela final espera depois do fim (a queda do chefe leva mais tempo)
  endHold(b) { return this.bossDeath ? 3.4 : 1.3; }

  render() {
    const ctx = this.ctx, b = this.battle;
    MonsterSprites.pump(4);   // poses restantes, alguns quadros por vez
    if (typeof Shadows !== 'undefined') Shadows.pump(3);   // e as sombras (v0.49)
    const vt = this.vtime(b), fdt = this.lastVt != null ? clamp(vt - this.lastVt, 0, 0.1) : 0;
    this.lastVt = vt;
    this.stepVfx(fdt);
    // visual das habilidades (js/skillfx.js; as páginas de ferramentas podem não carregá-lo)
    const SK = typeof SkillFx !== 'undefined' ? SkillFx : null;
    if (SK) SK.step(this, b, fdt);
    this.updateCamera(b);
    if (this.bands) { ctx.fillStyle = '#0b141c'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); }
    ctx.save();
    // a arena fica na faixa do meio (o tremor e os textos não invadem o HUD)
    ctx.beginPath(); ctx.rect(0, this.top, this.vw, RH); ctx.clip();
    this.worldTransform(ctx);
    if (b.shake > 0) ctx.translate(Math.round((Math.random() - 0.5) * b.shake * 0.7), Math.round((Math.random() - 0.5) * b.shake * 0.7));
    // passadas do chefe (que anda no chão): a tela treme um pouco (só visual, não mexe na luta)
    if (this.stepShake > 0.2) { ctx.translate(Math.round(Math.cos(vt * 47) * this.stepShake * 0.4), Math.round(Math.sin(vt * 60) * this.stepShake)); this.stepShake *= 0.82; }
    ctx.drawImage(this.bg, 0, 0);
    this.drawZones(ctx, b);
    this.drawAoes(ctx, b);
    if (SK) SK.drawGround(this, ctx, b);
    this.drawTrainers(ctx, b);

    const items = [];
    for (const p of b.props) if (!p.carriedBy && !p.lifted) items.push({ y: p.y, kind: 'prop', o: p });
    for (const f of b.fighters) { if (!f.dead) { const st = this.state(f); this.updateView(f, b, st); items.push({ y: f.y + (f.ko ? -60 : 0), kind: 'fighter', o: f }); } }
    items.sort((a, c) => a.y - c.y);
    for (const f of b.fighters) if (!f.dead) this.drawShadow(ctx, f, b);
    for (const it of items) {
      if (it.kind === 'prop') this.drawProp(ctx, it.o);
      else {
        this.drawFighter(ctx, it.o, b);
        // a frente do anel da aura e as faíscas, por cima do monstro
        const st = this.state(it.o);
        if (st.aura && !it.o.ko && !it.o.dead) drawAuraRing(ctx, st.aura.id, px(it.o.x), px(it.o.y) + 1, st.aura.rx, 4.2, b.time || 0, it.o.id, 'front');
      }
    }
    for (const f of b.fighters) if (f.prop.carrying && !f.isClone && !f.dead) this.drawCarried(ctx, f, b);
    this.drawProjectiles(ctx, b);
    this.drawFx(ctx, b);
    this.drawParticles(ctx, b);
    this.drawVfx(ctx);
    if (SK) SK.draw(this, ctx, b);
    for (const f of b.fighters) this.drawOverhead(ctx, f, b);
    this.drawTexts(ctx, b);
    if (b.mode === 'boss') this.drawBossMood(ctx, b);
    ctx.restore();
    // clarão do golpe final no chefe
    if (this.whiteFlash > 0) {
      ctx.globalAlpha = Math.min(1, this.whiteFlash) * 0.8; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, this.top, this.vw, RH); ctx.globalAlpha = 1;
      this.whiteFlash -= fdt * 4;
    }
    this.drawHud(ctx, b);
    this.drawBanner(ctx, b);
  }

  // ---------------- partículas da tela (poeira, estouros, fumaça): só visual, no relógio visual ----------------
  puff(x, y, n, o) {
    const list = this.vfx || (this.vfx = []);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (o.speed || 20) * (0.4 + Math.random() * 0.6);
      list.push({ x: x + (Math.random() - 0.5) * (o.spread || 0), y: y + (Math.random() - 0.5) * (o.spreadY || 0), vx: Math.cos(a) * sp * (o.flat ? 1.6 : 1),
        vy: o.flat ? Math.sin(a) * sp * 0.35 - (o.lift || 0) : Math.sin(a) * sp - (o.lift || 0), g: o.g || 0, t: 0, life: (o.life || 0.6) * (0.6 + Math.random() * 0.6),
        color: o.colors[Math.floor(Math.random() * o.colors.length)], size: o.size || 1, drag: o.drag || 0 });
    }
  }
  stepVfx(dt) {
    if (!this.vfx || !this.vfx.length || !dt) return;
    for (const p of this.vfx) { p.t += dt; p.vy += p.g * dt; if (p.drag) { p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; } p.x += p.vx * dt; p.y += p.vy * dt; }
    this.vfx = this.vfx.filter((p) => p.t < p.life);
  }
  drawVfx(ctx) {
    if (!this.vfx || !this.vfx.length) return;
    for (const p of this.vfx) {
      ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1) * (p.size > 1 ? 0.8 : 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------- chefe: clima, golpe carregado e apresentação (a barra do chefe é a linha dele no painel, drawTeamPanel) ----------------
  bossOf(b) { return b.mode === 'boss' ? b.fighters.find((f) => f.boss && !f.isClone) || null : null; }
  // o chefe não pisca a cada golpe (a figura enorme ficaria branca a toda hora): pisca quando recebe um efeito,
  // um controle ou efeito negativo novo, ou renovado por um inimigo (zona que só renova o efeito não conta)
  bossEffectFlash(f, b, st) {
    const seen = st.fxSeen || (st.fxSeen = {});
    let got = false;
    for (const s of f.statuses) {
      const kind = STATUS_DEFS[s.id].kind;
      if (kind !== 'cc' && kind !== 'debuff') continue;
      const prev = seen[s.id];
      if (prev == null || (s.t < prev - 1e-6 && !s.noDr && !s.quiet)) got = true;
      seen[s.id] = s.t;
    }
    for (const id in seen) if (!f.statuses.some((s) => s.id === id)) delete seen[id];
    if (got && !(b.time - (st.fxAt == null ? -9 : st.fxAt) < 0.35)) st.fxAt = b.time;
    return st.fxAt == null ? 0 : clamp(1 - (b.time - st.fxAt) / 0.2, 0, 1) * 0.85;
  }
  // vinheta escura nas bordas da arena e, no golpe carregado, a tela avermelha e o nome do golpe aparece
  drawBossMood(ctx, b) {
    if (!this.vignette) {
      const c = document.createElement('canvas');
      c.width = RW; c.height = RH;
      const x = c.getContext('2d');
      const g = x.createRadialGradient(RW / 2, RH / 2, RH * 0.35, RW / 2, RH / 2, RW * 0.62);
      g.addColorStop(0, 'rgba(10,4,16,0)'); g.addColorStop(1, 'rgba(10,4,16,0.55)');
      x.fillStyle = g; x.fillRect(0, 0, RW, RH);
      this.vignette = c;
    }
    ctx.drawImage(this.vignette, 0, 0);
    const f = this.bossOf(b);
    if (!f || f.ko || !f.cast || !f.cast.ab.bossMove) return;
    const p = clamp(f.cast.t / f.cast.total, 0, 1);
    ctx.globalAlpha = 0.08 + 0.18 * p + 0.06 * Math.sin(b.time * 16);
    ctx.fillStyle = '#ff3a1a'; ctx.fillRect(0, 0, RW, RH);
    ctx.globalAlpha = 0.5 + 0.4 * Math.sin(b.time * 14);
    ctx.fillStyle = '#ffb13b';
    const rr = 18 + p * 60;
    pxRing(ctx, px(f.x), px(f.y), rr, rr * 0.55, false);
    ctx.globalAlpha = 1;
    const name = (f.cast.ab.name || '').toUpperCase();
    PixelFont.draw(ctx, name, RW / 2, 76, p > 0.66 && Math.floor(b.time * 10) % 2 ? '#ffffff' : '#ffb13b', { align: 'center', scale: 1, outline: '#2a0a04' });
  }

  // ---------------- zonas ----------------
  drawZones(ctx, b) {
    const t = b.time;
    for (const z of b.zones) {
      if ((z.style && z.style !== 'quicksand') || ENV_STYLED[z.type]) { this.drawStyledZone(ctx, z, t); continue; }
      const art = Scenery.zoneCanvas(z);
      let a = 1;
      if (z.owner || z.duration !== Infinity) a = clamp(Math.min(z.t / 0.25, (z.duration - z.t) / 0.5), 0, 1) * (z.small ? 0.8 : 0.92);
      const zx = px(z.x) - art.R, zy = px(z.y) - art.R;
      ctx.globalAlpha = a;
      ctx.drawImage(art.canvas, zx, zy);
      // animação (reflexos, bolhas, faíscas)
      if (!art.cands) {
        art.cands = [];
        for (let y = 2; y < art.W - 1; y++) for (let x = 1; x < art.W - 3; x++) {
          const k = y * art.W + x;
          if (art.mask[k] && art.mask[k - art.W] && art.mask[k - 2 * art.W] && art.mask[k + 1] && art.mask[k + 2] && art.mask[k + art.W]) art.cands.push([x, y]);
        }
      }
      const n = Math.min(art.cands.length, art.key === 'fireGround' ? Math.max(2, Math.floor(art.cands.length / 14)) : z.small ? 1 : Math.max(2, Math.floor(art.cands.length / 45)));
      ctx.fillStyle = art.st.light;
      for (let i = 0; i < n; i++) {
        const ph = t * 0.7 + i * 1.37 + (z.seed % 13);
        const idx = Math.floor(hash2(i, Math.floor(ph), z.seed % 999) * art.cands.length);
        const [cx, cy] = art.cands[idx];
        const life = ph - Math.floor(ph);
        ctx.globalAlpha = a * Math.sin(life * Math.PI);
        switch (art.key) {
          case 'water': case 'spring': ctx.fillRect(zx + cx, zy + cy, life < 0.5 ? 2 : 3, 1); break;
          case 'lava': ctx.fillRect(zx + cx, zy + cy, 2, 2); break;
          case 'fireGround': {
            // chamas subindo do chão
            const h = 2 + Math.round(life * 3);
            ctx.fillStyle = '#ff8a3a'; ctx.fillRect(zx + cx, zy + cy - h, 1, h);
            ctx.fillStyle = '#ffd84a'; ctx.fillRect(zx + cx, zy + cy - h, 1, 1);
            ctx.fillStyle = art.st.light;
            break;
          }
          case 'storm': ctx.fillRect(zx + cx, zy + cy, 2, 1); ctx.fillRect(zx + cx + 1, zy + cy + 1, 1, 1); ctx.fillRect(zx + cx + 1, zy + cy + 2, 2, 1); break;
          default: ctx.fillRect(zx + cx, zy + cy, 1, 1); break;
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  // zonas de habilidade: santuário (brilho dourado), fumaça e vapor (nuvens), vórtice (redemoinho), armadilha
  drawStyledZone(ctx, z, t) {
    const X = px(z.x), Y = px(z.y), R = z.r * RS;
    const life = clamp(Math.min(z.t / 0.25, (z.duration - z.t) / 0.5), 0, 1);
    switch (z.style) {
      case 'sanctuary': {
        ctx.globalAlpha = 0.18 * life; ctx.fillStyle = '#fff1a8'; pxEllipse(ctx, X, Y, R, R * 0.72);
        ctx.globalAlpha = (0.5 + 0.3 * Math.sin(t * 6)) * life; ctx.fillStyle = '#ffe27a'; pxRing(ctx, X, Y, R, R * 0.72, false);
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 6; i++) {
          const ph = (t * 0.8 + i / 6) % 1, an = i * 1.9 + (z.seed % 7);
          ctx.globalAlpha = Math.sin(ph * Math.PI) * life;
          ctx.fillRect(Math.round(X + Math.cos(an) * R * 0.6), Math.round(Y + Math.sin(an) * R * 0.4 - ph * 12), 1, 2);
        }
        break;
      }
      case 'smoke': case 'steam': {
        const col = z.style === 'smoke' ? '#5e5a70' : '#eef4f6';
        ctx.fillStyle = col;
        for (let i = 0; i < 7; i++) {
          const an = i * 0.9 + t * 0.4 + (z.seed % 5), rr = R * (0.25 + (i % 3) * 0.2);
          ctx.globalAlpha = (z.style === 'smoke' ? 0.42 : 0.3) * life;
          pxEllipse(ctx, X + Math.cos(an) * rr, Y + Math.sin(an) * rr * 0.6 - 4, R * 0.42, R * 0.3);
        }
        break;
      }
      case 'vortex': {
        const col = z.element ? ELEMENTS[z.element].color : '#c9c9e8';
        ctx.fillStyle = col;
        for (let i = 0; i < 18; i++) {
          const k = i / 18, an = k * Math.PI * 4 - t * 7, rr = R * (1 - k) * (0.4 + 0.6 * ((t * 1.5 + k) % 1));
          ctx.globalAlpha = (0.35 + 0.5 * k) * life;
          ctx.fillRect(Math.round(X + Math.cos(an) * rr), Math.round(Y + Math.sin(an) * rr * 0.62), 2, 1);
        }
        ctx.globalAlpha = 0.5 * life; pxRing(ctx, X, Y, R, R * 0.62, true);
        break;
      }
      case 'spores': case 'toxic': {
        // nuvem de esporos (verde e roxa, borbulhando)
        for (let i = 0; i < 8; i++) {
          const an = i * 0.8 + t * 0.35 + (z.seed % 5), rr = R * (0.2 + (i % 3) * 0.22);
          ctx.globalAlpha = 0.28 * life; ctx.fillStyle = i % 3 ? '#8fbf4a' : '#9a70c0';
          pxEllipse(ctx, X + Math.cos(an) * rr, Y + Math.sin(an) * rr * 0.6 - 3, R * 0.36, R * 0.26);
        }
        ctx.fillStyle = '#e6ffb0';
        for (let i = 0; i < 6; i++) { const ph = (t * 0.9 + i / 6) % 1, an = i * 2.3 + (z.seed % 7); ctx.globalAlpha = Math.sin(ph * Math.PI) * life; ctx.fillRect(Math.round(X + Math.cos(an) * R * 0.6), Math.round(Y + Math.sin(an) * R * 0.35 - ph * 10), 1, 1); }
        break;
      }
      case 'caltrops': {
        ctx.globalAlpha = 0.35 * life; ctx.fillStyle = '#6b5a3a'; pxRing(ctx, X, Y, R, R * 0.66, true);
        ctx.fillStyle = '#d8d0c0';
        for (let i = 0; i < 16; i++) {
          const an = hash2(i, 1, z.seed % 997) * Math.PI * 2, rr = Math.sqrt(hash2(i, 2, z.seed % 997)) * R * 0.9;
          const sx = Math.round(X + Math.cos(an) * rr), sy = Math.round(Y + Math.sin(an) * rr * 0.62);
          ctx.globalAlpha = 0.9 * life; ctx.fillRect(sx, sy, 1, 1); ctx.fillRect(sx - 1, sy + 1, 3, 1);
        }
        break;
      }
      case 'web': {
        ctx.fillStyle = '#eef0f4';
        for (let i = 0; i < 8; i++) {
          const an = (i / 8) * Math.PI * 2;
          for (let k2 = 0; k2 < 1; k2 += 0.12) { ctx.globalAlpha = 0.5 * life; ctx.fillRect(Math.round(X + Math.cos(an) * R * k2), Math.round(Y + Math.sin(an) * R * 0.62 * k2), 1, 1); }
        }
        ctx.globalAlpha = 0.45 * life;
        pxRing(ctx, X, Y, R * 0.5, R * 0.31, false); pxRing(ctx, X, Y, R * 0.85, R * 0.53, true);
        break;
      }
      case 'healRain': {
        ctx.globalAlpha = 0.14 * life; ctx.fillStyle = '#9fe8ff'; pxEllipse(ctx, X, Y, R, R * 0.7);
        ctx.globalAlpha = (0.45 + 0.2 * Math.sin(t * 5)) * life; ctx.fillStyle = '#9fe8ff'; pxRing(ctx, X, Y, R, R * 0.7, true);
        ctx.fillStyle = '#d8f6ff';
        for (let i = 0; i < 12; i++) {
          const ph = (t * 1.6 + i / 12) % 1, an = i * 2.1 + (z.seed % 9), rr = R * (0.2 + (i % 4) * 0.2);
          ctx.globalAlpha = life * (1 - ph);
          ctx.fillRect(Math.round(X + Math.cos(an) * rr), Math.round(Y + Math.sin(an) * rr * 0.6 - (1 - ph) * 26), 1, 2);
        }
        break;
      }
      case 'swarm': {
        // enxame de abelhas zanzando
        ctx.globalAlpha = 0.12 * life; ctx.fillStyle = '#e8b23a'; pxEllipse(ctx, X, Y - 4, R, R * 0.6);
        for (let i = 0; i < 14; i++) {
          const an = t * (2 + (i % 3)) + i * 1.7, rr = R * (0.25 + 0.7 * hash2(i, 3, z.seed % 991));
          const bx = Math.round(X + Math.cos(an) * rr), by = Math.round(Y - 6 + Math.sin(an * 1.3) * rr * 0.5);
          ctx.globalAlpha = life; ctx.fillStyle = '#ffd84a'; ctx.fillRect(bx, by, 1, 1); ctx.fillStyle = '#241808'; ctx.fillRect(bx + 1, by, 1, 1);
        }
        break;
      }
      case 'mist': {
        for (let i = 0; i < 7; i++) {
          const an = i * 0.9 + t * 0.3 + (z.seed % 5), rr = R * (0.25 + (i % 3) * 0.2);
          ctx.globalAlpha = 0.22 * life; ctx.fillStyle = i % 2 ? '#fff1c0' : '#f6fbff';
          pxEllipse(ctx, X + Math.cos(an) * rr, Y + Math.sin(an) * rr * 0.6 - 4, R * 0.42, R * 0.3);
        }
        ctx.fillStyle = '#ffe27a';
        for (let i = 0; i < 6; i++) { const ph = (t * 0.8 + i / 6) % 1, an = i * 1.9 + (z.seed % 7); ctx.globalAlpha = Math.sin(ph * Math.PI) * life; ctx.fillRect(Math.round(X + Math.cos(an) * R * 0.6), Math.round(Y + Math.sin(an) * R * 0.4 - ph * 12), 1, 2); }
        break;
      }
      case 'trap': {
        ctx.globalAlpha = 0.55 * life; ctx.fillStyle = '#8a6a3a';
        pxRing(ctx, X, Y, R + 1, (R + 1) * 0.6, true);
        ctx.fillStyle = '#d8c8a8';
        for (let i = 0; i < 6; i++) { const an = (i / 6) * Math.PI * 2; ctx.fillRect(Math.round(X + Math.cos(an) * R * 0.6), Math.round(Y + Math.sin(an) * R * 0.36) - 1, 1, 2); }
        break;
      }
    }
    ctx.globalAlpha = 1;
  }

  drawAoes(ctx, b) {
    const SK = typeof SkillFx !== 'undefined' ? SkillFx : null;
    for (const a of b.aoes) {
      if (SK && a.ab && SK.aoe(this, ctx, a, b)) continue;
      if (a.kind === 'combo') {
        // ataque combinado a caminho: anéis nas duas cores dos elementos
        const C = COMBOS[a.key];
        const k = clamp(a.t / a.delay, 0, 1), cx = px(a.x), cy = px(a.y), r = a.r * RS;
        if (!C) continue;
        ctx.globalAlpha = 0.4 + 0.4 * k;
        ctx.fillStyle = C.colors[0]; pxRing(ctx, cx, cy, r * (1 - k * 0.5), r * 0.72 * (1 - k * 0.5), true);
        ctx.fillStyle = C.colors[1]; pxRing(ctx, cx, cy, r * (0.5 + k * 0.5), r * 0.72 * (0.5 + k * 0.5), false);
        ctx.globalAlpha = 1;
        continue;
      }
      if (a.kind === 'bomb') {
        // carga grudada no alvo: pisca cada vez mais rápido e mostra o raio da explosão
        const k = clamp(a.t / a.delay, 0, 1), cx = px(a.x), cy = px(a.y), r = a.r * RS;
        const col = ELEMENTS[a.element] ? ELEMENTS[a.element].color : '#ff5a4a';
        const on = Math.floor(b.time * (4 + k * 14)) % 2 === 0;
        ctx.globalAlpha = 0.18 + 0.25 * k; ctx.fillStyle = col; pxRing(ctx, cx, cy, r, r * 0.72, true);
        ctx.globalAlpha = 1; ctx.fillStyle = on ? '#ffffff' : col;
        ctx.fillRect(cx - 1, cy - 20, 3, 3);
        ctx.fillStyle = '#241818'; ctx.fillRect(cx, cy - 22, 1, 2);
        continue;
      }
      if (a.kind === 'rain') {
        const k = clamp(a.t / a.delay, 0, 1), cx = px(a.x), cy = px(a.y), r = a.r * RS;
        const col = ELEMENTS[a.element] ? ELEMENTS[a.element].color : '#ffffff';
        ctx.globalAlpha = 0.15 + 0.3 * k; ctx.fillStyle = col; pxRing(ctx, cx, cy, r, r * 0.72, true);
        if (k > 0.55) {
          const fy = cy - (1 - (k - 0.55) / 0.45) * 70;
          ctx.globalAlpha = 1; ctx.fillStyle = col; ctx.fillRect(cx - 1, Math.round(fy) - 3, 3, 4);
          ctx.fillStyle = ELEMENTS[a.element] ? ELEMENTS[a.element].light : '#ffffff'; ctx.fillRect(cx, Math.round(fy) - 2, 1, 2);
        }
        ctx.globalAlpha = 1;
        continue;
      }
      if (a.kind === 'rockfall' || a.kind === 'web') {
        const k = clamp(a.t / a.delay, 0, 1), cx = px(a.x), cy = px(a.y), r = a.r * RS;
        const rock = a.kind === 'rockfall';
        ctx.globalAlpha = 0.2 + 0.3 * k; ctx.fillStyle = rock ? '#8a7a5a' : '#eef0f4'; pxEllipse(ctx, cx, cy, r * k, r * 0.72 * k);
        ctx.globalAlpha = 0.6 + 0.3 * Math.sin(b.time * 20); pxRing(ctx, cx, cy, r, r * 0.72, true);
        if (rock) {
          for (let i = 0; i < 3; i++) {
            const fy = cy - (1 - k) * (80 + i * 20), fx2 = cx + (i - 1) * 7;
            ctx.globalAlpha = 1; ctx.fillStyle = '#77764c'; ctx.fillRect(fx2 - 2, Math.round(fy) - 2, 4, 4);
            ctx.fillStyle = '#bfa165'; ctx.fillRect(fx2 - 2, Math.round(fy) - 2, 2, 1);
          }
        }
        ctx.globalAlpha = 1;
        continue;
      }
      if (a.kind === 'roots') {
        const k = clamp(a.t / a.delay, 0, 1), cx = px(a.x), cy = px(a.y), r = a.r * RS;
        ctx.globalAlpha = 0.25 + 0.3 * k; ctx.fillStyle = '#6b5033'; pxEllipse(ctx, cx, cy, r * k, r * 0.72 * k);
        ctx.globalAlpha = 0.6 + 0.3 * Math.sin(b.time * 20); ctx.fillStyle = '#a0784a'; pxRing(ctx, cx, cy, r, r * 0.72, true);
        ctx.globalAlpha = 1;
        continue;
      }
      const k = clamp(a.t / (a.kind === 'leap' ? 0.6 : a.delay), 0, 1);
      const col = a.kind === 'leap' ? '#ffffff' : '#ff5a4a';
      const cx = px(a.x), cy = px(a.y), rx = a.r * RS, ry = a.r * RS * 0.72;
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.16 + 0.22 * k;
      pxEllipse(ctx, cx, cy, rx * k, ry * k);
      ctx.globalAlpha = 0.55 + 0.4 * Math.sin(b.time * 20);
      pxRing(ctx, cx, cy, rx, ry, true);
      ctx.globalAlpha = 1;
      if (a.kind === 'meteor') {
        const fy = cy - (1 - k) * 90;
        ctx.fillStyle = ELEMENTS[a.element].color;
        ctx.fillRect(cx - 2, Math.round(fy) - 2, 5, 5);
        ctx.fillStyle = ELEMENTS[a.element].light;
        ctx.fillRect(cx - 1, Math.round(fy) - 1, 2, 2);
      }
    }
  }

  drawTrainers(ctx, b) {
    // os treinadores ficam nas bordas do que aparece (com a arena recortada, acompanham a câmera)
    const cam = Math.round(this.camX);
    if (this.playerLooks && typeof Avatar !== 'undefined') {
      // o grupo: um ao lado do outro no canto de baixo (o de trás um pouco acima), da esquerda para a direita
      this.playerLooks.forEach((look, i) => {
        const t = Avatar.frameYaw(look, 38);
        ctx.drawImage(t.canvas, cam + 9 + i * 17 - t.ax, RH - 26 - (i % 2) * 5 - t.ay);
      });
    } else {
      const tp = this.playerLook && typeof Avatar !== 'undefined' ? Avatar.frameYaw(this.playerLook, 38) : Scenery.trainer(this.playerTrainerSeed, true, 38);
      ctx.drawImage(tp.canvas, cam + 9 - tp.ax, RH - 26 - tp.ay);
    }
    if (this.enemyLook || (b.mode === 'trainer' && this.enemyTrainerSeed != null)) {
      const te = this.enemyLook && typeof Avatar !== 'undefined' ? Avatar.frameYaw(this.enemyLook, -38) : Scenery.trainer(this.enemyTrainerSeed, false, -38);
      ctx.drawImage(te.canvas, cam + this.vw - 10 - te.ax, 78 - te.ay);
    }
  }

  // ---------------- sombras e objetos ----------------
  drawShadow(ctx, f, b) {
    const st = this.state(f);
    if (f.action && f.action.type === 'dive') {
      st.aura = null;
      ctx.fillStyle = 'rgba(20,50,60,0.45)';
      pxEllipse(ctx, px(f.x), px(f.y), 5, 2);
      return;
    }
    const view = f.ko ? (st.koView || st.view) : st.view;
    const fr = MonsterSprites.frame(f.mon, view, 'idle');
    const floats = Models.hovers(f.mon) && !f.ko;
    let w = Math.max(5, (fr.right - fr.left) * 0.36);
    if (floats) w *= 0.75;
    if (typeof Shadows !== 'undefined') {
      // (v0.49) a sombra do próprio modelo (js/shadows.js): mais escura onde o corpo encosta no chão, clara onde ele passa
      // alto (asas, quem voa), escurecendo o chão em vez de pintá-lo; no nocaute, passa para a do corpo caído enquanto
      // ele desaba. Até ficar pronta, a mancha do tamanho dele. No salto (z) clareia
      const zk = f.z > 1 ? clamp(1 - f.z / 48, 0.3, 1) : 1, gx = px(f.x), gy = px(f.y);
      const shade = (ko) => { const sh = Shadows.monster(f.mon, view, ko); return sh === undefined ? Shadows.blob(w, floats ? 0.36 : 0.42) : sh; };
      let fall = 0;
      if (f.ko && st.koT != null) { const T = this.koTiming(f); fall = clamp((this.vtime(b) - st.koT - T.stag) / T.fall, 0, 1); }
      const up = f.ko && fall >= 1 ? null : shade(false), down = f.ko ? shade(true) : null;
      if (up) Shadows.draw(ctx, up, gx, gy, zk * (1 - fall));
      if (down) Shadows.draw(ctx, down, gx, gy, fall);
      const ref = f.ko ? down || up : up;
      if (ref && ref.half) w = Math.max(5, ref.half * 0.8);
    } else {
      if (f.z > 1) w *= clamp(1 - f.z / 60, 0.5, 1);
      ctx.fillStyle = floats ? 'rgba(18,40,20,0.26)' : 'rgba(18,40,20,0.36)';
      pxEllipse(ctx, px(f.x), px(f.y) + 1, w, 2.2);
    }
    // aura (cosmético do dono do monstro): anel brilhando no chão e faíscas subindo; só visual
    const aid = !f.ko && !f.dead && !f.isClone && b.opts && b.opts.auras ? b.opts.auras[f.uid] : null;
    st.aura = aid ? { id: aid, rx: w + 4 } : null;
    if (aid) drawAuraRing(ctx, aid, px(f.x), px(f.y) + 1, w + 4, 4.2, b.time || 0, f.id, 'back');
    if (!f.ko && !f.isClone && !f.dead) {
      ctx.fillStyle = f.side === 0 ? 'rgba(120,220,255,0.7)' : 'rgba(255,120,110,0.7)';
      const cx = px(f.x), cy = px(f.y) + 1;
      for (let i = -2; i <= 2; i++) { ctx.fillRect(cx + Math.round(i * w * 0.42), cy + 2 + (Math.abs(i) === 2 ? -1 : 0), 1, 1); }
    }
  }

  drawProp(ctx, p) {
    const art = Scenery.prop(p.type, p.variant, this.battle.biomeId);
    const b = this.battle;
    let x = px(p.x) - art.ax, y = px(p.y) - art.ay;
    // pedra do Desmoronamento ou escombro: cai do alto
    if (p.fallen != null && b.time - p.fallen < 0.25) y -= Math.round((1 - (b.time - p.fallen) / 0.25) * 30);
    ctx.drawImage(art.canvas, x, y);
    if (p.def.shots && p.shots < p.def.shots) {
      // rachaduras conforme os golpes que aguentou
      ctx.fillStyle = '#2a1c10';
      const n = (p.def.shots - p.shots) * 2;
      for (let i = 0; i < n; i++) ctx.fillRect(x + 3 + Math.floor(hash2(i, 1, p.id) * (art.w - 6)), y + 4 + Math.floor(hash2(i, 2, p.id) * (art.h - 8)), 1 + (i % 2), 1);
    }
    if (p.def.vent && p.ventT < 1.4) {
      // o gêiser borbulha antes de jorrar
      ctx.fillStyle = '#eef4f6';
      for (let i = 0; i < 3; i++) { const ph = (b.time * 2 + i / 3) % 1; ctx.globalAlpha = 1 - ph; ctx.fillRect(px(p.x) - 2 + i * 2, px(p.y) - 2 - Math.round(ph * 10), 1, 2); }
      ctx.globalAlpha = 1;
    }
    if (p.def.puff && !(p.puffCd > 0)) {
      ctx.fillStyle = '#e6ffb0';
      ctx.globalAlpha = 0.5 + 0.4 * Math.sin(b.time * 4 + p.id);
      ctx.fillRect(px(p.x) - 1, y + 2, 1, 1); ctx.fillRect(px(p.x) + 3, y + 4, 1, 1);
      ctx.globalAlpha = 1;
    }
    if (p.hitFlash > 0) {
      ctx.globalAlpha = 0.55;
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(art.canvas, x, y);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    if (p.def.rod && p.rodT < 1.2) {
      ctx.fillStyle = Math.floor(p.rodT * 12) % 2 ? '#ffd43b' : '#fff6c2';
      ctx.fillRect(x + art.ax - 1, y, 3, 2);
    }
  }

  drawCarried(ctx, f, b) {
    const p = f.prop.carrying;
    const art = Scenery.prop(p.type, p.variant, b.biomeId);
    const st = this.state(f);
    const fr = MonsterSprites.frame(f.mon, st.view, 'idle');
    const top = px(f.y) - fr.ay + fr.top - px(f.z || 0);
    ctx.drawImage(art.canvas, px(f.x) - art.ax, top - art.h + 5);
  }

  // ---------------- nocaute ----------------
  // Monstro comum: o golpe (piscada), o próprio modelo desaba em 3 quadros (pernas cedem, barriga no chão,
  // cabeça tomba), poeira e um quique no impacto, a cor apaga um pouco (nada de preto) e estrelinhas giram
  // por uns segundos. Chefe: cambaleia com estouros de luz, desaba devagar com tremor forte, poeira e onda
  // de choque, e a fúria sai do corpo em fumaça escura; a faixa de vitória espera a queda (endHold).
  // os tempos do nocaute (o golpe e a queda), em segundos: o chefe cambaleia e desaba devagar
  koTiming(f) { return f.boss ? { stag: 1.0, fall: 0.62 } : { stag: 0.09, fall: 0.27 }; }
  drawKo(ctx, f, b, st, gx, gy) {
    const t = this.vtime(b);
    const boss = !!f.boss;
    if (st.koT == null) {
      st.koT = t; st.koView = st.view; st.koHit = false; st.koStep = 0; st.koAir = null;
      if (boss) { this.bossDeath = { f, t0: t }; this.whiteFlash = 1; this.stepShake = Math.max(this.stepShake || 0, 5); }
      for (const p of ['hurt', 'ko1', 'ko2', 'ko3']) MonsterSprites.get(f.mon, st.koView, p);
    }
    const e = t - st.koT;
    const T = this.koTiming(f);
    let pose, flash = 0, ox = 0, oy = 0;
    if (e < T.stag) {
      pose = boss ? (Math.floor(e / 0.17) % 2 ? 'windup' : 'hurt') : 'hurt';
      if (boss) {
        ox = Math.round(Math.sin(e * 38) * 1.5);
        // estouros de luz saindo do corpo enquanto ele cambaleia
        const burst = [0.08, 0.42, 0.74].findIndex((x, i) => e >= x && st.koStep <= i);
        if (burst >= 0) {
          st.koStep = burst + 1;
          const fr0 = MonsterSprites.get(f.mon, st.koView, 'idle');
          const bx = gx - fr0.ax + fr0.left + Math.random() * (fr0.right - fr0.left), by = gy - fr0.ay + fr0.top + Math.random() * (fr0.bottom - fr0.top) * 0.7;
          this.puff(bx, by, 26, { speed: 55, life: 0.55, colors: ['#ffffff', '#fff2b0', ELEMENTS[f.element].light, ELEMENTS[f.element].color], g: 40 });
          this.stepShake = Math.max(this.stepShake || 0, 3);
        }
      } else flash = 1 - e / T.stag;
    } else {
      const p = clamp((e - T.stag) / T.fall, 0, 1), pp = p * p;   // cai acelerando
      pose = pp < 0.3 ? 'ko1' : pp < 0.72 ? 'ko2' : 'ko3';
      // quem voa ou flutua cai lá do alto (o quadro desmaiado já está no chão)
      if (st.koAir == null) { const f0 = MonsterSprites.frame(f.mon, st.koView, 'idle'); st.koAir = Models.hovers(f.mon) ? Math.max(0, f0.ay - f0.bottom - 1) : 0; }
      oy -= Math.round(st.koAir * (1 - pp));
      const since = e - T.stag - T.fall;
      if (p >= 1 && !st.koHit) {
        st.koHit = true;
        const frk = MonsterSprites.get(f.mon, st.koView, 'ko3'), w = Math.max(6, (frk.right - frk.left) * 0.5);
        this.puff(gx, gy, boss ? 46 : 12, { speed: boss ? 34 : 16, spread: w * 1.4, spreadY: 3, flat: true, lift: boss ? 6 : 3, life: boss ? 1.1 : 0.55, drag: 2.2, size: boss ? 2 : 1, colors: ['#cdbfa3', '#b3a58a', '#e6dcc4'] });
        if (boss) {
          this.stepShake = Math.max(this.stepShake || 0, 8);
          this.bossDeath.ring = { x: gx, y: gy, t0: t, w };
        } else this.stepShake = Math.max(this.stepShake || 0, 1.2);
      }
      if (since > 0 && since < 0.1) oy = -1;
      // chefe: a fúria sai do corpo em fumaça escura subindo
      if (boss && since > 0 && since < 1.8) {
        const frk = MonsterSprites.get(f.mon, st.koView, 'ko3');
        for (let i = since < 0.7 ? 2 : 1; i > 0; i--) {
          const sx = gx - frk.ax + frk.left + Math.random() * (frk.right - frk.left), sy = gy - frk.ay + frk.top + Math.random() * (frk.bottom - frk.top) * 0.5;
          this.puff(sx, sy, 1, { speed: 5, lift: 12 + Math.random() * 12, life: 1.6, drag: 0.6, colors: ['#2a1838', '#3d2452', '#5a3a78', '#6d4a8e'], size: Math.random() < 0.5 ? 3 : 2 });
        }
      }
    }
    const fr = MonsterSprites.get(f.mon, st.koView, pose);
    const dx = gx - fr.ax + ox, dy = gy - fr.ay + oy;
    // onda de choque do chefe no chão
    if (boss && this.bossDeath && this.bossDeath.ring) {
      const R = this.bossDeath.ring, k = clamp((t - R.t0) / 0.55, 0, 1);
      if (k < 1) { ctx.globalAlpha = (1 - k) * 0.8; ctx.fillStyle = '#fff2d0'; pxRing(ctx, R.x, R.y, R.w + k * R.w * 2.2, (R.w + k * R.w * 2.2) * 0.4, false); ctx.globalAlpha = 1; }
    }
    // (v0.32) os anéis de A Verdade param, encolhem e se apagam enquanto o olho cai
    const ov = Models.overlay(f.mon), og = ov && Models.overlayGeo(f.mon);
    const ovo = og ? { cx: gx + ox, cy: gy + oy + og.dy, r: og.r, t: b.time || 0, fall: clamp(e / (T.stag + T.fall + 0.5), 0, 1) } : null;
    if (ovo) ov(ctx, Object.assign({ layer: 'back' }, ovo));
    ctx.drawImage(fr.canvas, dx, dy);
    if (ovo) ov(ctx, Object.assign({ layer: 'front' }, ovo));
    // a cor apaga um pouco (o chefe, acalmado, um pouco mais devagar)
    const fade = clamp((e - T.stag - T.fall * 0.4) / (boss ? 1.4 : 0.6), 0, 1);
    if (fade > 0) { ctx.globalAlpha = fade * 0.55; ctx.drawImage(MonsterSprites.variant(fr, 'faded'), dx, dy); ctx.globalAlpha = 1; }
    if (flash > 0) { ctx.globalAlpha = flash; ctx.drawImage(MonsterSprites.variant(fr, 'flash'), dx, dy); ctx.globalAlpha = 1; }
    // estrelinhas girando sobre a cabeça (monstro comum), somem aos poucos
    const se = e - T.stag - T.fall;
    if (!boss && se > 0 && se < 4.2) {
      const hx = dx + (fr.left + fr.right) / 2, hy = dy + fr.top - 2;
      const a = clamp(se < 3.4 ? 1 : (4.2 - se) / 0.8, 0, 1);
      const orb = Math.max(5, Math.min(9, (fr.right - fr.left) * 0.3));
      for (let i = 0; i < 3; i++) {
        const an = t * 4 + i * 2.094, sx = Math.round(hx + Math.cos(an) * orb), sy = Math.round(hy + Math.sin(an) * orb * 0.36);
        ctx.globalAlpha = a * (Math.sin(an) > 0 ? 1 : 0.55);
        // estrela de 5 px com contorno escuro (aparece na grama e na areia)
        ctx.fillStyle = '#4a3200'; ctx.fillRect(sx - 3, sy - 1, 7, 3); ctx.fillRect(sx - 1, sy - 3, 3, 7);
        ctx.fillStyle = '#ffe066'; ctx.fillRect(sx - 2, sy, 5, 1); ctx.fillRect(sx, sy - 2, 1, 5);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(sx, sy, 1, 1);
      }
      ctx.globalAlpha = 1;
    }
  }

  // ---------------- lutadores ----------------
  drawFighter(ctx, f, b) {
    if (f.dead) return;
    const st = this.state(f);
    const gx = px(f.x), gy = px(f.y);
    if (f.action && f.action.type === 'dive') {
      ctx.fillStyle = '#afcba8';
      const t = b.time * 10;
      for (let i = 0; i < 3; i++) ctx.fillRect(gx - 3 + i * 3, gy - 2 - Math.floor((t + i * 3) % 5), 1, 1);
      return;
    }
    if (f.ko) { this.drawKo(ctx, f, b, st, gx, gy); return; }
    st.koT = null;
    if (!st.koWarm && f.hp < f.maxHp * 0.45 && !f.isClone) { st.koWarm = true; for (const p of ['hurt', 'ko1', 'ko2', 'ko3']) MonsterSprites.get(f.mon, st.view, p); }
    const an = this.animate(f, b, st);
    if (f.boss && an.land) {
      const bm = typeof bossModelOf === 'function' ? bossModelOf(f.mon) : null;
      if (bm && bm.porte !== 'pequeno' && !Models.hovers(f.mon)) this.stepShake = Math.max(this.stepShake || 0, bm.porte === 'enorme' ? 1.6 : 0.9);
    }
    const fr = MonsterSprites.get(f.mon, st.view, an.pose);
    const ox = an.ox, oy = an.oy;
    // quem flutua balança no ar; quem bate asas já sobe e desce no próprio quadro (no ritmo da batida)
    const floats = Models.hovers(f.mon);
    const bob = floats && !Models.flies(f.mon) ? Math.round(Math.sin(b.time * 3 + st.off) * 1.2) : 0;
    const z = px(f.z || 0);
    const dx = gx - fr.ax + ox, dy = gy - fr.ay + oy + bob - z;
    const petrified = b.hasStatus(f, 'petrified');
    const stealth = b.hasStatus(f, 'stealth') || b.hasStatus(f, 'phased');
    const guarded = b.hasStatus(f, 'guarded');
    if (guarded && guarded.src && b.alive(guarded.src)) {
      // ligação com quem o protege
      ctx.strokeStyle = '#ffd43b'; ctx.globalAlpha = 0.45 + 0.2 * Math.sin(b.time * 8); ctx.lineWidth = 1;
      ctx.setLineDash([1, 2]);
      ctx.beginPath(); ctx.moveTo(gx, gy - 6); ctx.lineTo(px(guarded.src.x), px(guarded.src.y) - 6); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    ctx.save();
    let alpha = f.family === 'ghost' ? 0.92 : 1;
    if (stealth) alpha = 0.3;
    if (f.isClone) alpha *= 0.82 + Math.sin(b.time * 28) * 0.12;
    // brilho de conjuração no chão
    if (f.cast && f.cast.total > 0.05) {
      const col = f.cast.ab.dmg === 'elemental' || f.cast.ab.kind === 'zone' ? ELEMENTS[f.element].color : '#ffffff';
      ctx.globalAlpha = (0.28 + 0.2 * Math.sin(b.time * 18)) * alpha;
      ctx.fillStyle = col;
      pxEllipse(ctx, gx, gy, Math.max(6, (fr.right - fr.left) * 0.5), 3);
    }
    // aura (fúria / ataque conjunto / contra-golpe / espelho / Alfa): contorno colorido
    const auraCol = f.jointGlow > 0 ? '#5fd4c4' : b.hasStatus(f, 'enraged') ? '#ff3b3b' : b.hasStatus(f, 'countering') ? '#ffe066'
      : b.hasStatus(f, 'reflecting') ? '#c9f0ff' : b.hasStatus(f, 'evasive') ? '#9fe0ff' : f.alpha ? '#ff8a3a' : f.pack && f.pack.lead ? '#ffcc4d' : null;
    if (auraCol) {
      const calm = (auraCol === '#ff8a3a' || auraCol === '#ffcc4d') && !b.hasStatus(f, 'enraged');
      ctx.globalAlpha = (calm ? 0.3 + 0.15 * Math.sin(b.time * 4) : 0.55 + 0.35 * Math.sin(b.time * 12)) * alpha;
      const tint = this.tinted(fr, auraCol);
      for (const [ax2, ay2] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(tint, dx + ax2, dy + ay2);
    }
    // (v0.32) camada própria em volta do sprite (os anéis de A Verdade): metade de trás antes, metade da frente depois;
    // gira pelo tempo da luta, nunca pela vista do olho
    const ov = Models.overlay(f.mon), og = ov && Models.overlayGeo(f.mon, (MonsterSprites.POSES[an.pose] || {}).sq);
    const ovo = og ? { cx: gx + ox, cy: gy + oy + bob - z + og.dy, r: og.r, t: b.time || 0, alpha: alpha * (petrified ? 0.6 : 1) } : null;
    if (ovo) ov(ctx, Object.assign({ layer: 'back' }, ovo));
    ctx.globalAlpha = alpha;
    ctx.drawImage(petrified ? MonsterSprites.variant(fr, 'stone') : fr.canvas, dx, dy);
    const flash = f.boss ? this.bossEffectFlash(f, b, st) : f.anim.hit > 0 ? Math.min(1, f.anim.hit / 0.15) : 0;
    if (flash > 0) {
      ctx.globalAlpha = flash * alpha;
      ctx.drawImage(MonsterSprites.variant(fr, 'flash'), dx, dy);
    }
    if (ovo) ov(ctx, Object.assign({ layer: 'front' }, ovo));
    ctx.restore();
    if (b.hasStatus(f, 'cocooned')) {
      // casulo de seda envolvendo o monstro
      const h = fr.bottom - fr.top, cy = dy + fr.top + h / 2;
      ctx.fillStyle = '#efe2bf'; ctx.globalAlpha = 0.85; pxEllipse(ctx, gx, cy, (fr.right - fr.left) * 0.5, h * 0.55);
      ctx.fillStyle = '#c8b890'; ctx.globalAlpha = 1;
      for (let i = -2; i <= 2; i++) ctx.fillRect(Math.round(gx - (fr.right - fr.left) * 0.45), Math.round(cy + i * h * 0.18), Math.round((fr.right - fr.left) * 0.9), 1);
      ctx.globalAlpha = 1;
    }
    if (f.shield > 0) {
      // bolha do escudo: translúcida, com borda dupla quando o escudo é grande; pisca no último segundo
      const h = fr.bottom - fr.top, cy = dy + fr.top + h / 2;
      const rx = (fr.right - fr.left) * 0.62 + 1, ry = h * 0.62 + 1;
      const ending = f.shieldT < 1 && Math.sin(b.time * 30) < 0;
      if (!ending) {
        ctx.fillStyle = '#9fd8ff';
        ctx.globalAlpha = 0.16 + 0.05 * Math.sin(b.time * 5);
        pxEllipse(ctx, gx, cy, rx, ry);
        ctx.globalAlpha = 0.7 + 0.2 * Math.sin(b.time * 8);
        ctx.fillStyle = '#c9ecff';
        pxRing(ctx, gx, cy, rx, ry, false);
        if (f.shield >= f.maxHp * 0.2) pxRing(ctx, gx, cy, rx + 1, ry + 1, false);
        ctx.globalAlpha = 0.95; ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(gx - rx * 0.55), Math.round(cy - ry * 0.62), 2, 1);
        ctx.fillRect(Math.round(gx - rx * 0.7), Math.round(cy - ry * 0.45), 1, 1);
      }
      ctx.globalAlpha = 1;
    }
    if (f.cast && f.cast.tgt && f.cast.tgt !== f && !f.cast.tgt.ko && !f.cast.tgt.dead) this.drawReticle(ctx, f.cast.tgt, f.side === 0 ? '#5ff0d8' : '#ff7a6a', b);
  }

  // caixa do corpo na tela (para efeitos em volta do lutador): centro, raios, topo e pé
  bodyBox(f) {
    const st = this.state(f);
    const fr = MonsterSprites.frame(f.mon, st.view, 'idle');
    const top = px(f.y) - fr.ay + fr.top - px(f.z || 0);
    const w = fr.right - fr.left, h = fr.bottom - fr.top;
    return { x: px(f.x), y: top + h / 2, rx: w * 0.62, ry: h * 0.62, top, foot: px(f.y), w, h };
  }

  // silhueta tingida (cache por cor)
  tinted(fr, color) {
    fr.tints = fr.tints || {};
    if (fr.tints[color]) return fr.tints[color];
    const c = document.createElement('canvas');
    c.width = fr.w; c.height = fr.h;
    const x = c.getContext('2d');
    x.drawImage(fr.canvas, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, fr.w, fr.h);
    fr.tints[color] = c;
    return c;
  }

  // mira com cantoneiras e losango (como no vídeo)
  drawReticle(ctx, t, color, b) {
    const st = this.state(t);
    const fr = MonsterSprites.frame(t.mon, st.view, 'idle');
    const gx = px(t.x), gy = px(t.y);
    const x0 = gx - fr.ax + fr.left - 2, x1 = gx - fr.ax + fr.right + 2;
    const y0 = gy - fr.ay + fr.top - 2, y1 = gy + 2;
    const L = 3;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(b.time * 16);
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
      ctx.fillRect(x, y, sx * L, 1);
      ctx.fillRect(x, y, 1, sy * L);
    }
    ctx.fillStyle = '#ff6a3a';
    ctx.fillRect(gx - 1, y1 + 2, 3, 1); ctx.fillRect(gx, y1 + 1, 1, 3);
    ctx.globalAlpha = 1;
  }

  drawOverhead(ctx, f, b) {
    if (f.dead || f.isClone || f.ko) return;
    if (f.action && f.action.type === 'dive') return;
    const st = this.state(f);
    const fr = MonsterSprites.frame(f.mon, st.view, 'idle');
    const top = px(f.y) - fr.ay + fr.top - px(f.z || 0) - 4;
    const w = 14, x = px(f.x) - (w >> 1);
    ctx.fillStyle = HUD.outline;
    ctx.fillRect(x - 1, top - 1, w + 2, 4);
    const hf = clamp(f.hp / f.maxHp, 0, 1);
    ctx.fillStyle = hf > 0.5 ? (f.side === 0 ? HUD.hp : HUD.enemy) : hf > 0.25 ? '#ffc94d' : '#ff4d4d';
    ctx.fillRect(x, top, Math.round(w * hf), 2);
    this.shieldBar(ctx, f, x, top, w, 2);
    ctx.fillStyle = HUD.en;
    ctx.fillRect(x, top + 2, Math.round(w * clamp(f.energy / f.energyMax, 0, 1)), 1);
    if (f.pack && f.pack.lead) {
      // coroa do líder do bando, ao lado da barra de vida
      ctx.fillStyle = HUD.outline; ctx.fillRect(x - 8, top - 2, 7, 5);
      ctx.fillStyle = '#ffcc4d';
      for (const [cx2, cy2] of [[0, 0], [2, 0], [4, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2]]) ctx.fillRect(x - 7 + cx2, top - 1 + cy2, 1, 1);
    }
    if (f.cast && f.cast.total > 0.05) {
      ctx.fillStyle = HUD.outline;
      ctx.fillRect(x - 1, top + 3, w + 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, top + 3, Math.round(w * clamp(f.cast.t / f.cast.total, 0, 1)), 1);
    }
    const icons = f.statuses.filter((s) => STATUS_DEFS[s.id] && s.id !== 'trailing').slice(0, 3);
    icons.forEach((s, i) => drawIcon(ctx, STATUS_DEFS[s.id].icon, x - 2 + i * 7, top - 8, STATUS_DEFS[s.id].color));
    if (this.showDetails && f.intent) {
      const label = abilityName(f.intent, f.element).split(' ')[0] + ' ' + Math.floor(f.energy) + '/' + Math.round(f.intent.cost);
      PixelFont.draw(ctx, label, px(f.x), top - (icons.length ? 15 : 8), f.energy >= f.intent.cost ? '#6dff8b' : '#f4d35e', { align: 'center', small: true, outline: '#081014' });
    }
  }

  // ---------------- projéteis, efeitos, partículas, textos ----------------
  drawProjectiles(ctx, b) {
    for (const p of b.projectiles) {
      const x = px(p.x), y = px(p.y);
      const col = p.element ? ELEMENTS[p.element].color : p.vfx === 'psy' ? '#c08bff' : '#e8e2cf';
      const light = p.element ? ELEMENTS[p.element].light : '#ffffff';
      if (p.prop) {
        const art = Scenery.prop(p.prop.type, p.prop.variant, b.biomeId);
        if ((p.ab.base || p.ab.id) === 'telekinesis' || p.ab.vfx === 'psy') {
          ctx.fillStyle = 'rgba(192,139,255,0.5)';
          ctx.fillRect(x - art.ax - 1, y - art.ay - 4, art.w + 2, art.h + 2);
        }
        ctx.drawImage(art.canvas, x - art.ax, y - art.ay - 3);
        continue;
      }
      // cada habilidade com o seu projétil (js/skillfx.js)
      if (typeof SkillFx !== 'undefined' && SkillFx.projectile(this, ctx, p, b)) continue;
      for (let i = 0; i < p.trail.length; i++) {
        const t = p.trail[i];
        ctx.globalAlpha = (i + 1) / p.trail.length * 0.45;
        ctx.fillStyle = col;
        ctx.fillRect(px(t.x), px(t.y), 1, 1);
      }
      ctx.globalAlpha = 1;
      switch (p.vfx) {
        case 'jet':
          ctx.fillStyle = col;
          for (let i = 0; i < 5; i++) ctx.fillRect(Math.round(x - p.dx * i), Math.round(y - p.dy * i) - 1, 2, 2);
          ctx.fillStyle = light; ctx.fillRect(x, y - 1, 1, 1);
          break;
        case 'pebble':
          ctx.fillStyle = '#77764c'; ctx.fillRect(x - 1, y - 1, 2, 2);
          ctx.fillStyle = '#bfa165'; ctx.fillRect(x - 1, y - 1, 1, 1);
          break;
        case 'quill':
          ctx.fillStyle = '#efe8d6';
          for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(x - p.dx * i), Math.round(y - p.dy * i), 1, 1);
          break;
        case 'snipe':
          ctx.fillStyle = '#fff6c2';
          for (let i = 0; i < 9; i++) { ctx.globalAlpha = 1 - i / 10; ctx.fillRect(Math.round(x - p.dx * i * 1.5), Math.round(y - p.dy * i * 1.5), 1, 1); }
          ctx.globalAlpha = 1;
          break;
        case 'acid':
          ctx.fillStyle = '#8fd14f'; ctx.fillRect(x - 1, y - 2, 3, 3);
          ctx.fillStyle = '#e6ffb0'; ctx.fillRect(x - 1, y - 2, 1, 1);
          break;
        case 'wave': {
          // arco perpendicular à direção, na cor do elemento
          const w = Math.round(p.radius * RS) + 1;
          for (let i = -w; i <= w; i++) {
            const bx = Math.round(x - p.dy * i - p.dx * Math.abs(i) * 0.35), by = Math.round(y + p.dx * i - p.dy * Math.abs(i) * 0.35);
            ctx.fillStyle = Math.abs(i) < 2 ? light : col; ctx.fillRect(bx, by - 1, 1, 3);
          }
          break;
        }
        case 'hook':
          if (p.src && !p.src.dead) {
            ctx.strokeStyle = '#9a9aa8'; ctx.lineWidth = 1; ctx.setLineDash([2, 1]);
            ctx.beginPath(); ctx.moveTo(px(p.src.x), px(p.src.y) - 6); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]);
          }
          ctx.fillStyle = '#d8d8e0'; ctx.fillRect(x - 1, y - 1, 3, 2); ctx.fillStyle = '#ffffff'; ctx.fillRect(x + (p.dx > 0 ? 1 : -1), y - 2, 1, 1);
          break;
        default: {
          ctx.fillStyle = col;
          const r = (p.ab.base || p.ab.id) === 'spectralOrb' ? 2 : 1;
          ctx.fillRect(x - r, y - r - 1, r * 2 + 1, r * 2 + 1);
          ctx.fillStyle = light;
          ctx.fillRect(x - r + 1, y - r, 1, 1);
        }
      }
    }
  }

  drawFx(ctx, b) {
    const SK = typeof SkillFx !== 'undefined' ? SkillFx : null;
    for (const fx of b.fx) {
      // o visual próprio da habilidade substitui este genérico (js/skillfx.js)
      if (SK && (fx.ab || fx.rid || fx.key) && SK.covers(fx)) { SK.drawCovered(this, ctx, fx); continue; }
      const k = clamp(fx.t / fx.dur, 0, 1);
      const a = 1 - k;
      ctx.globalAlpha = a;
      const X = fx.x != null ? px(fx.x) : 0, Y = fx.y != null ? px(fx.y) : 0;
      switch (fx.type) {
        case 'slash': {
          // arco cortante (cor + miolo branco)
          const dir = fx.x0 != null && fx.x0 > fx.x ? -1 : 1;
          const R = 6;
          for (let i = 0; i <= 10; i++) {
            const an = -Math.PI * 0.85 + (i / 10) * Math.PI * 0.7 * (0.4 + k * 1.2);
            const cx = X + Math.cos(an) * R * dir, cy = Y - 4 + Math.sin(an) * R + R * 0.6;
            ctx.fillStyle = fx.color === '#ffffff' ? '#cfe8ff' : fx.color;
            ctx.fillRect(Math.round(cx), Math.round(cy), 2, 1);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(Math.round(cx), Math.round(cy), 1, 1);
          }
          break;
        }
        case 'bite': {
          const g = Math.round((1 - k) * 4);
          ctx.fillStyle = '#ffffff';
          for (let i = -2; i <= 2; i++) { ctx.fillRect(X + i * 2, Y - 6 - g, 1, 2); ctx.fillRect(X + i * 2, Y - 2 + g, 1, 2); }
          break;
        }
        case 'impactStar': case 'flash': {
          const big = fx.type === 'flash' ? 11 : 6;
          const r = Math.round(big * (0.4 + k * 0.8));
          ctx.fillStyle = fx.type === 'flash' ? '#9fe0ff' : '#e8f4ff';
          ctx.fillRect(X - r, Y - 5, r * 2 + 1, 1);
          ctx.fillRect(X, Y - 5 - r, 1, r * 2 + 1);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(X - 1, Y - 6, 3, 3);
          if (fx.type === 'flash') for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillRect(X + sx * Math.round(r * 0.8), Y - 5 + sy * Math.round(r * 0.8), 1, 1);
          break;
        }
        case 'whip': {
          ctx.strokeStyle = fx.color; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(px(fx.x0), px(fx.y0));
          ctx.quadraticCurveTo((px(fx.x0) + X) / 2, Math.min(px(fx.y0), Y) - 8, X, Y); ctx.stroke();
          break;
        }
        case 'burst': case 'impact': case 'reaction': {
          const r = 2 + k * (fx.type === 'reaction' ? 9 : 5);
          ctx.fillStyle = fx.color || '#ffffff';
          for (let i = 0; i < 8; i++) { const an = (i / 8) * Math.PI * 2; ctx.fillRect(Math.round(X + Math.cos(an) * r), Math.round(Y + Math.sin(an) * r), 1, 1); }
          if (fx.type === 'reaction') {
            ctx.fillStyle = fx.color2 || '#ffffff';
            for (let i = 0; i < 8; i++) { const an = (i / 8) * Math.PI * 2 + 0.4; ctx.fillRect(Math.round(X + Math.cos(an) * r * 0.6), Math.round(Y + Math.sin(an) * r * 0.6), 1, 1); }
          }
          break;
        }
        case 'cone': {
          ctx.fillStyle = fx.color;
          ctx.globalAlpha = a * 0.4;
          ctx.beginPath(); ctx.moveTo(X, Y);
          ctx.arc(X, Y, fx.r * RS * (0.4 + k * 0.6), fx.ang - fx.half, fx.ang + fx.half);
          ctx.closePath(); ctx.fill();
          ctx.globalAlpha = a;
          for (let i = 0; i < 8; i++) {
            const an = fx.ang - fx.half + (i / 7) * fx.half * 2;
            const rr = fx.r * RS * (0.3 + k * 0.7) * (0.6 + (i % 3) * 0.2);
            ctx.fillRect(Math.round(X + Math.cos(an) * rr), Math.round(Y + Math.sin(an) * rr), 1, 1);
          }
          break;
        }
        case 'ring': {
          const r = fx.r * RS * (0.3 + k * 0.7);
          ctx.fillStyle = fx.color;
          pxRing(ctx, X, Y, r, r * 0.72, false);
          if (fx.vfx === 'quake' || fx.vfx === 'swipe') pxRing(ctx, X, Y, r * 0.8, r * 0.58, true);
          break;
        }
        case 'beam': {
          ctx.strokeStyle = fx.color;
          ctx.lineWidth = fx.vfx === 'gaze' ? 1 : 2;
          ctx.beginPath(); ctx.moveTo(px(fx.x1), px(fx.y1)); ctx.lineTo(px(fx.x2), px(fx.y2)); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(px(fx.x1), px(fx.y1)); ctx.lineTo(px(fx.x2), px(fx.y2)); ctx.stroke();
          break;
        }
        case 'heal': {
          ctx.fillStyle = '#6dff8b';
          for (let i = 0; i < 3; i++) {
            const x = X - 4 + i * 4, y = Math.round(Y - 12 - k * 10 - (i % 2) * 3);
            ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3);
          }
          break;
        }
        case 'holy': {
          ctx.fillStyle = '#fff4c8';
          ctx.globalAlpha = a * 0.55;
          ctx.fillRect(X - 4, 0, 8, Y);
          ctx.globalAlpha = a;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(X - 1, 0, 2, Y);
          break;
        }
        case 'shield': { ctx.fillStyle = '#c9a86b'; pxRing(ctx, X, Y - 8, 9 + k * 3, 7 + k * 2, false); break; }
        case 'healBig': {
          // cura de alvo único: coluna de luz verde desce sobre o alvo, cruz grande subindo e anel no chão
          const bx = fx.f && !fx.f.dead ? this.bodyBox(fx.f) : null;
          const x = bx ? bx.x : X, foot = bx ? bx.foot : Y, top = bx ? bx.top : Y - 16;
          const y0 = Math.max(0, top - 30), y1 = Math.round(y0 + (foot - y0) * Math.min(1, k * 4));
          const fade = k < 0.5 ? 1 : a * 2;
          ctx.globalAlpha = fade * 0.45; ctx.fillStyle = '#6dff8b'; ctx.fillRect(x - 6, y0, 13, y1 - y0);
          ctx.globalAlpha = fade * 0.9; ctx.fillStyle = '#e8fff0'; ctx.fillRect(x - 1, y0, 3, y1 - y0);
          ctx.globalAlpha = fade; ctx.fillStyle = '#6dff8b';
          pxRing(ctx, x, foot, 8 + k * 8, 3 + k * 3, false); pxRing(ctx, x, foot, 4 + k * 5, 1.5 + k * 2, true);
          // cruz grande sobe da cabeça
          const cy = Math.round(top - 6 - k * 10);
          ctx.fillStyle = '#081014'; ctx.fillRect(x - 5, cy - 2, 11, 5); ctx.fillRect(x - 2, cy - 5, 5, 11);
          ctx.fillStyle = '#6dff8b'; ctx.fillRect(x - 4, cy - 1, 9, 3); ctx.fillRect(x - 1, cy - 4, 3, 9);
          ctx.fillStyle = '#e8fff0'; ctx.fillRect(x - 3, cy, 7, 1); ctx.fillRect(x, cy - 3, 1, 7);
          ctx.fillStyle = '#6dff8b';
          for (let i = 0; i < 3; i++) {
            const sx = x + (i - 1) * 9, sy = Math.round(foot - 4 - ((k * 1.4 + i * 0.3) % 1) * (foot - top + 8));
            ctx.fillRect(sx - 1, sy, 3, 1); ctx.fillRect(sx, sy - 1, 1, 3);
          }
          break;
        }
        case 'healWave': {
          // cura em área: onda verde que se abre de quem cura, com cruzes na borda
          const r = fx.r * RS * (0.2 + k * 0.8);
          ctx.globalAlpha = a * 0.2; ctx.fillStyle = '#6dff8b'; pxEllipse(ctx, X, Y, r, r * 0.62);
          ctx.globalAlpha = a; ctx.fillStyle = '#b8ffc8'; pxRing(ctx, X, Y, r, r * 0.62, false);
          ctx.fillStyle = '#6dff8b';
          for (let i = 0; i < 6; i++) {
            const an = (i / 6) * Math.PI * 2 + k * 1.5, cx = Math.round(X + Math.cos(an) * r), cy = Math.round(Y + Math.sin(an) * r * 0.62 - 3);
            ctx.fillRect(cx - 1, cy, 3, 1); ctx.fillRect(cx, cy - 1, 1, 3);
          }
          break;
        }
        case 'shieldForm': {
          // escudo sendo erguido: a bolha se fecha em volta do alvo, com brilhos correndo pela borda
          if (!fx.f || fx.f.dead) break;
          const bx = this.bodyBox(fx.f), grow = (1 - Math.min(1, k * 2.2)) * 10;
          const rx = bx.rx + 1 + grow, ry = bx.ry + 1 + grow * 0.8;
          ctx.globalAlpha = Math.min(1, a * 1.6) * 0.3; ctx.fillStyle = '#9fd8ff'; pxEllipse(ctx, bx.x, bx.y, rx, ry);
          ctx.globalAlpha = Math.min(1, a * 1.6); ctx.fillStyle = '#e8f8ff'; pxRing(ctx, bx.x, bx.y, rx, ry, false); pxRing(ctx, bx.x, bx.y, rx + 1, ry + 1, true);
          ctx.fillStyle = '#ffffff';
          for (let i = 0; i < 6; i++) {
            const an = (i / 6) * Math.PI * 2 + k * 4;
            ctx.fillRect(Math.round(bx.x + Math.cos(an) * rx) - 1, Math.round(bx.y + Math.sin(an) * ry), 3, 1);
            ctx.fillRect(Math.round(bx.x + Math.cos(an) * rx), Math.round(bx.y + Math.sin(an) * ry) - 1, 1, 3);
          }
          break;
        }
        case 'statusPop': {
          // efeito que pegou: buff = setas subindo; debuff = setas descendo; controle = ícone grande saltando
          if (!fx.f || fx.f.dead || fx.f.ko) break;
          const bx = this.bodyBox(fx.f);
          if (fx.kind === 'cc') {
            const jump = Math.round(Math.abs(Math.sin(k * Math.PI * 2)) * 3);
            ctx.globalAlpha = Math.min(1, a * 2);
            drawIconBig(ctx, fx.icon, bx.x - 5, bx.top - 22 - jump, fx.color, 2);
            break;
          }
          const up = fx.kind === 'buff';
          ctx.globalAlpha = Math.min(1, a * 1.8);
          for (let i = 0; i < 3; i++) {
            const lane = (i - 1) * Math.max(6, Math.round(bx.w * 0.4));
            const ph = (k + i * 0.33) % 1;
            const y = up ? Math.round(bx.foot - 4 - ph * (bx.h + 6)) : Math.round(bx.top - 6 + ph * (bx.h + 2));
            drawChevron(ctx, bx.x + lane - 3, y, up, fx.color);
          }
          drawIcon(ctx, fx.icon, bx.x - 2, Math.round(bx.top - 12 - (up ? k * 5 : 0)), fx.color);
          break;
        }
        case 'poof': case 'smoke': {
          ctx.fillStyle = fx.type === 'smoke' ? '#6a6480' : '#e8e8f0';
          for (let i = 0; i < 6; i++) { const an = (i / 6) * Math.PI * 2, r = 2 + k * 6; ctx.fillRect(Math.round(X + Math.cos(an) * r) - 1, Math.round(Y - 6 + Math.sin(an) * r * 0.7) - 1, 2, 2); }
          break;
        }
        case 'splash': {
          ctx.fillStyle = '#afcba8';
          for (let i = 0; i < 7; i++) { const an = Math.PI + (i / 6) * Math.PI, r = 3 + k * 7; ctx.fillRect(Math.round(X + Math.cos(an) * r), Math.round(Y + Math.sin(an) * r - k * 3), 1, 1); }
          break;
        }
        case 'link': {
          if (!fx.a || !fx.b) break;
          ctx.strokeStyle = fx.color || '#5fd4c4'; ctx.lineWidth = 1;
          ctx.setLineDash([2, 2]);
          ctx.beginPath(); ctx.moveTo(px(fx.a.x), px(fx.a.y) - 12); ctx.lineTo(px(fx.b.x), px(fx.b.y) - 12); ctx.stroke();
          ctx.setLineDash([]);
          break;
        }
        case 'web': {
          ctx.fillStyle = '#eef0f4';
          const r = (fx.r || 24) * RS * (0.5 + k * 0.6);
          for (let i = 0; i < 8; i++) { const an = (i / 8) * Math.PI * 2; for (let j = 1; j <= 4; j++) ctx.fillRect(Math.round(X + Math.cos(an) * r * j / 4), Math.round(Y + Math.sin(an) * r * 0.6 * j / 4), 1, 1); }
          pxRing(ctx, X, Y, r * 0.6, r * 0.36, false);
          break;
        }
        case 'rockHit': {
          ctx.fillStyle = '#c9b28a';
          const r = fx.r * RS * (0.4 + k * 0.8);
          ctx.globalAlpha = a * 0.5; pxEllipse(ctx, X, Y, r, r * 0.62);
          ctx.globalAlpha = a; ctx.fillStyle = '#8a7a5a'; pxRing(ctx, X, Y, r, r * 0.62, true);
          break;
        }
        case 'geyser': {
          // coluna d'água fervendo
          const h = Math.round(Math.sin(Math.min(1, k * 1.6) * Math.PI) * 34);
          ctx.fillStyle = '#a9dcff'; ctx.fillRect(X - 3, Y - h, 7, h);
          ctx.fillStyle = '#eaffff'; ctx.fillRect(X - 1, Y - h, 3, h);
          ctx.fillStyle = '#eef4f6'; ctx.globalAlpha = a * 0.6; pxEllipse(ctx, X, Y - h, 6 + k * 6, 3 + k * 2);
          break;
        }
        case 'topple': {
          // o pilar tomba: a coluna se deita ao longo da linha e levanta poeira
          const x2 = px(fx.x2), y2 = px(fx.y2), kk = Math.min(1, k * 2.2);
          const ex = X + (x2 - X) * kk, ey = Y + (y2 - Y) * kk;
          ctx.globalAlpha = 1; ctx.strokeStyle = '#c8c0a8'; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(X, Y - 3); ctx.lineTo(ex, ey - 3); ctx.stroke();
          ctx.strokeStyle = '#f6f2e6'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X, Y - 5); ctx.lineTo(ex, ey - 5); ctx.stroke();
          if (k > 0.45) { ctx.globalAlpha = a; ctx.fillStyle = '#d8d2c0'; pxEllipse(ctx, (X + x2) / 2, (Y + y2) / 2, Math.abs(x2 - X) / 2 + 6, 4); }
          break;
        }
        case 'explosion': case 'meteorHit': {
          const r = fx.r * RS * (0.3 + k * 0.8);
          ctx.fillStyle = fx.type === 'explosion' ? fx.color || '#ff8a3d' : fx.color;
          ctx.globalAlpha = a * 0.5;
          pxEllipse(ctx, X, Y, r, r * 0.72);
          ctx.globalAlpha = a;
          ctx.fillStyle = fx.type === 'explosion' ? '#ffd84a' : '#ffffff';
          pxRing(ctx, X, Y, r, r * 0.72, false);
          break;
        }
        case 'lightning': {
          ctx.fillStyle = '#fff6c2';
          let x = X, y = 0;
          while (y < Y) { const ny = y + 5, nx = x + (Math.random() - 0.5) * 5; ctx.fillRect(Math.round(Math.min(x, nx)), Math.round(y), Math.max(1, Math.round(Math.abs(nx - x))), 5); x = nx; y = ny; }
          ctx.fillStyle = '#ffd43b';
          pxRing(ctx, X, Y + 8, fx.r * RS * (0.5 + k * 0.5), fx.r * RS * 0.36 * (1 + k * 0.4), true);
          break;
        }
        case 'psyLift': {
          ctx.fillStyle = '#c08bff';
          for (let i = 0; i < 6; i++) { const an = (i / 6) * Math.PI * 2 + k * 3; ctx.fillRect(Math.round(X + Math.cos(an) * 7), Math.round(Y - 4 + Math.sin(an) * 4), 1, 1); }
          break;
        }
        case 'ghost': {
          // rastro da esquiva: a silhueta fica para trás e some
          const f = fx.f;
          if (!f || f.dead) break;
          const st = this.state(f);
          const fr = MonsterSprites.get(f.mon, st.view, Models.quad(f.mon) ? MonsterSprites.stepPose(f.mon, 0.3) : 'pass');
          ctx.globalAlpha = a * 0.55;
          ctx.drawImage(this.tinted(fr, '#9fe0ff'), X - fr.ax, Y - fr.ay - px(fx.z || 0));
          break;
        }
        case 'zap': {
          // raio em zigue-zague entre dois pontos (descarga em cadeia, ricochete, eletrocutar)
          const x1 = px(fx.x1), y1 = px(fx.y1), x2 = px(fx.x2), y2 = px(fx.y2);
          const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 6));
          ctx.fillStyle = fx.color || '#fff6c2';
          let lx = x1, ly = y1;
          for (let i = 1; i <= n; i++) {
            const tt = i / n, jx = i < n ? (Math.random() - 0.5) * 5 : 0, jy = i < n ? (Math.random() - 0.5) * 5 : 0;
            const nx = x1 + (x2 - x1) * tt + jx, ny = y1 + (y2 - y1) * tt + jy;
            const steps = Math.max(1, Math.round(Math.hypot(nx - lx, ny - ly)));
            for (let j = 0; j <= steps; j++) ctx.fillRect(Math.round(lx + (nx - lx) * j / steps), Math.round(ly + (ny - ly) * j / steps), 1, 1);
            lx = nx; ly = ny;
          }
          break;
        }
        case 'chainLine': {
          if (!fx.a || !fx.b) break;
          ctx.strokeStyle = '#b8b8c8'; ctx.lineWidth = 1; ctx.setLineDash([2, 1]);
          ctx.beginPath(); ctx.moveTo(px(fx.a.x), px(fx.a.y) - 6); ctx.lineTo(px(fx.b.x), px(fx.b.y) - 6); ctx.stroke();
          ctx.setLineDash([]);
          break;
        }
        case 'combo': {
          const r = fx.r * RS * (0.4 + k * 0.9);
          const cols = fx.colors || ['#ffffff', '#ffffff'];
          ctx.globalAlpha = a * 0.45; ctx.fillStyle = cols[0]; pxEllipse(ctx, X, Y, r * 0.8, r * 0.58);
          ctx.globalAlpha = a; ctx.fillStyle = cols[1]; pxRing(ctx, X, Y, r, r * 0.72, false);
          ctx.fillStyle = cols[0]; pxRing(ctx, X, Y, r * 0.7, r * 0.5, true);
          ctx.fillStyle = '#ffffff';
          for (let i = 0; i < 10; i++) { const an = (i / 10) * Math.PI * 2 + k * 2; ctx.fillRect(Math.round(X + Math.cos(an) * r * 1.1), Math.round(Y + Math.sin(an) * r * 0.8), 1, 1); }
          break;
        }
        case 'roots': {
          ctx.fillStyle = '#8a6a3a';
          const r = (fx.r || 20) * RS;
          for (let i = 0; i < 9; i++) {
            const an = (i / 9) * Math.PI * 2, rx = Math.round(X + Math.cos(an) * r * 0.7), ry = Math.round(Y + Math.sin(an) * r * 0.5);
            const h = Math.round(2 + (1 - Math.abs(k - 0.4)) * 4);
            ctx.fillRect(rx, ry - h, 1, h);
          }
          ctx.fillStyle = '#b5a06a'; pxRing(ctx, X, Y, r, r * 0.6, true);
          break;
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  drawParticles(ctx, b) {
    for (const p of b.particles) {
      ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(px(p.x), px(p.y), p.size > 1 ? 2 : 1, p.size > 1 ? 2 : 1);
    }
    ctx.globalAlpha = 1;
  }

  drawTexts(ctx, b) {
    for (const t of b.texts) {
      const a = clamp(1 - (t.t / t.dur - 0.6) / 0.4, 0, 1);
      ctx.globalAlpha = a;
      // números pequenos: sombra de 1 px (contorno completo vira um bloco na fonte 3x5); grandes: contorno
      PixelFont.draw(ctx, t.text, px(t.x), px(t.y) - 14, t.color, t.big ? { align: 'center', outline: '#081014' } : { align: 'center', small: true, shadow: '#081014' });
    }
    ctx.globalAlpha = 1;
  }

  // ---------------- HUD ----------------
  // painel translúcido (o cenário aparece por baixo, como na referência)
  panel(ctx, x, y, w, h) {
    const edges = (ex, ey, ew, eh) => {
      ctx.fillRect(ex, ey, ew, 1); ctx.fillRect(ex, ey + eh - 1, ew, 1);
      ctx.fillRect(ex, ey + 1, 1, eh - 2); ctx.fillRect(ex + ew - 1, ey + 1, 1, eh - 2);
    };
    const A = this.hudAlpha || 1;
    ctx.globalAlpha = 0.84 * A;
    ctx.fillStyle = HUD.panel; ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
    ctx.fillStyle = HUD.border; edges(x, y, w, h);
    ctx.fillStyle = HUD.outline; edges(x - 1, y - 1, w + 2, h + 2);
    ctx.globalAlpha = 0.18 * A; ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 1, y + 1, w - 2, 1);
    ctx.globalAlpha = 1;
  }

  drawHud(ctx, b) {
    const W = this.vw;
    const pw = this.bands ? Math.floor((W - 6) / 2) : 139;
    this.drawTeamPanel(ctx, b.realFighters(0), 2, 2, pw, false);
    this.drawTeamPanel(ctx, b.realFighters(1), W - 2 - pw, 2, pw, true);
    const y = this.bands ? this.top + RH + 2 : RH - 12;
    this.panel(ctx, 2, y, W - 4, 10);
    // direita: o rótulo (poções, treinador); tempo antes dele; à esquerda, a última ação ou o local, cortado se não couber
    const rt = this.opts.rightLabel ? this.opts.rightLabel() : '';
    const rw = rt ? PixelFont.measure(rt) : 0;
    if (rt) PixelFont.draw(ctx, rt, W - 6, y + 2, '#ffd87a', { align: 'right', shadow: null });
    const ot = b.overtimeMult();
    let tt, tc = HUD.text;
    if (b.mode === 'boss') {
      // luta de chefe: quanto tempo falta (acabou o tempo, o chefe vence)
      const left = Math.max(0, MAX_FIGHT_TIME - b.fightTime);
      tt = fmtTime(left);
      if (left < 30) tc = '#ff7a6a';
    } else if (ot > 1) { tt = 'FÚRIA X' + ot.toFixed(1); tc = '#ff7a6a'; }
    else tt = fmtTime(b.fightTime);
    const tw = PixelFont.measure(tt);
    const tx = Math.min(W / 2 + 36, W - 6 - (rw ? rw + 8 : 0) - Math.ceil(tw / 2));
    PixelFont.draw(ctx, tt, tx, y + 2, tc, { align: 'center', shadow: null });
    const la = b.lastAction;
    const recent = la && b.time - la.t < 3;
    const left = this.fitText(recent ? la.text : BIOMES[b.biomeId].name, tx - Math.ceil(tw / 2) - 10);
    PixelFont.draw(ctx, left, 6, y + 2, recent ? (la.side === 0 ? '#d8f4ec' : '#ffd0c4') : HUD.muted, { shadow: null });
  }

  // escudo na barra de vida: faixa azul-clara depois da vida (no fim da barra se passar do máximo)
  shieldBar(ctx, f, x, y, w, h) {
    if (!(f.shield > 0) || f.ko) return;
    const sw = Math.max(1, Math.round(w * clamp(f.shield / f.maxHp, 0, 1)));
    const sx = Math.min(x + Math.round(w * clamp(f.hp / f.maxHp, 0, 1)), x + w - sw);
    ctx.fillStyle = '#c9ecff';
    ctx.fillRect(sx, y, sw, h);
  }

  // corta o texto (com "..") para caber em maxW pixels
  fitText(text, maxW, small) {
    if (PixelFont.measure(text, 1, small) <= maxW) return text;
    let t = text;
    while (t.length > 1 && PixelFont.measure(t + '..', 1, small) > maxW) t = t.slice(0, -1);
    return t.trimEnd() + '..';
  }

  drawTeamPanel(ctx, fs, x, y, w, enemy) {
    if (!fs.length) return;
    // mais de 3 lutadores (Boss Global): linhas compactas para não cobrir a arena
    const compact = fs.length > 3;
    const rowH = compact ? 7 : 11;
    const h = 2 + rowH * fs.length;
    // monstro atrás do painel (topo da arena): o painel fica bem transparente para não escondê-lo
    const b = this.battle;
    const behind = !this.bands && b.fighters.some((f) => !f.dead && px(f.x) + 9 > x && px(f.x) - 9 < x + w && px(f.y) - px(f.z || 0) - 24 < y + h + 1);
    const key = enemy ? 'fadeB' : 'fadeA';
    this[key] = (this[key] || 1) + ((behind ? 0.4 : 1) - (this[key] || 1)) * 0.2;
    this.hudAlpha = this[key];
    this.panel(ctx, x, y, w, h);
    ctx.globalAlpha = this.hudAlpha;
    fs.forEach((f, i) => {
      const ry = y + 2 + i * rowH;
      const nameCol = f.ko ? '#5e706c' : f.alpha || f.boss ? '#ffb13b' : HUD.text;
      const hf = clamp(f.hp / f.maxHp, 0, 1);
      const main = hf > 0.5 ? (enemy ? HUD.enemy : HUD.hp) : hf > 0.25 ? '#ffc94d' : '#ff5d5d';
      const light = hf > 0.5 ? (enemy ? HUD.enemyLight : HUD.hpLight) : hf > 0.25 ? '#ffe39a' : '#ffa0a0';
      const hpText = f.ko ? 'K.O.' : String(Math.ceil(f.hp));
      if (compact) {
        ctx.fillStyle = ELEMENTS[f.element].color;
        ctx.fillRect(x + 3, ry, 2, 4);
        PixelFont.draw(ctx, this.fitText(f.name, w - 14 - PixelFont.measure(hpText, 1, true), true), x + 7, ry, nameCol, { shadow: null, small: true });
        PixelFont.draw(ctx, hpText, x + w - 4, ry, f.ko ? '#ff6b6b' : HUD.text, { align: 'right', shadow: null, small: true });
        const bx = x + 3, bw = w - 6;
        ctx.fillStyle = HUD.hpBg;
        ctx.fillRect(bx, ry + 5, bw, 1);
        ctx.fillStyle = main; ctx.fillRect(bx, ry + 5, Math.round(bw * hf), 1);
        this.shieldBar(ctx, f, bx, ry + 5, bw, 1);
        return;
      }
      ctx.fillStyle = ELEMENTS[f.element].color;
      ctx.fillRect(x + 3, ry + 1, 2, 5);
      // nome, nível e vida numa linha; no painel estreito o nível sai e o nome é cortado se preciso
      const room = w - 15 - PixelFont.measure(hpText);
      const lv = 'NV' + f.level;
      const showLv = PixelFont.measure(f.name) + 4 + PixelFont.measure(lv, 1, true) <= room;
      const name = showLv ? f.name : this.fitText(f.name, room);
      PixelFont.draw(ctx, name, x + 7, ry + 1, nameCol, { shadow: null });
      if (showLv) PixelFont.draw(ctx, lv, x + 7 + PixelFont.measure(name) + 4, ry + 3, HUD.muted, { shadow: null, small: true });
      PixelFont.draw(ctx, hpText, x + w - 4, ry + 1, f.ko ? '#ff6b6b' : HUD.text, { align: 'right', shadow: null });
      const bx = x + 3, bw = w - 6;
      ctx.fillStyle = HUD.hpBg;
      ctx.fillRect(bx, ry + 8, bw, 2);
      if (f.boss) {
        // chefe: barra de chefe (vermelha, com as marcas das fases) e, embaixo, a carga do golpe carregado
        ctx.fillStyle = hf > 0.5 ? '#d8423a' : hf > 0.25 ? '#e8742a' : '#ff3a2a'; ctx.fillRect(bx, ry + 8, Math.round(bw * hf), 2);
        ctx.fillStyle = '#ff9a8a'; ctx.fillRect(bx, ry + 8, Math.round(bw * hf), 1);
        for (const ph of (f.boss.phases || [])) { ctx.fillStyle = '#ffe39a'; ctx.fillRect(bx + Math.round(bw * ph.below), ry + 7, 1, 4); }
        const cast = f.cast && f.cast.ab.bossMove ? clamp(f.cast.t / f.cast.total, 0, 1) : 0;
        ctx.fillStyle = cast ? '#ffb13b' : HUD.en;
        ctx.fillRect(bx, ry + 10, Math.round(bw * (cast || clamp(f.energy / f.energyMax, 0, 1))), 1);
        return;
      }
      ctx.fillStyle = main; ctx.fillRect(bx, ry + 8, Math.round(bw * hf), 2);
      ctx.fillStyle = light; ctx.fillRect(bx, ry + 8, Math.round(bw * hf), 1);
      this.shieldBar(ctx, f, bx, ry + 8, bw, 2);
      ctx.fillStyle = HUD.en;
      ctx.fillRect(bx, ry + 10, Math.round(bw * clamp(f.energy / f.energyMax, 0, 1)), 1);
    });
    ctx.globalAlpha = 1;
    this.hudAlpha = 1;
  }

  drawBanner(ctx, b) {
    let text = null, color = '#ffffff';
    const boss = b.state === 'intro' && b.introT > 0.5 ? this.bossOf(b) : null;
    if (boss) {
      // chefe: faixa vermelha com o nome e o porte, e a tela treme na chegada
      const bm = typeof bossModelOf === 'function' ? bossModelOf(boss.mon) : null;
      const cy = this.top + RH / 2;
      const k = clamp((1.6 - b.introT) / 0.3, 0, 1);
      ctx.globalAlpha = 0.78 * k;
      ctx.fillStyle = '#16060a'; ctx.fillRect(0, cy - 22, this.vw, 40);
      ctx.fillStyle = '#8a1a14'; ctx.fillRect(0, cy - 22, this.vw, 1); ctx.fillRect(0, cy + 17, this.vw, 1);
      ctx.globalAlpha = k;
      PixelFont.draw(ctx, this.fitText(boss.name.toUpperCase(), this.vw / 2 - 8), this.vw / 2, cy - 16, '#ffb13b', { align: 'center', scale: 2, outline: '#2a0a04' });
      PixelFont.draw(ctx, 'CHEFE' + (bm ? ' - PORTE ' + BOSS_PORTES[bm.porte].name.toUpperCase() : ''), this.vw / 2, cy + 9, '#ffd8c8', { align: 'center', small: true, shadow: null });
      ctx.globalAlpha = 1;
      if (b.introT > 1.3 && !this.bossRoar) { this.bossRoar = true; this.stepShake = 5; }
      return;
    }
    if (b.state === 'intro') {
      const n = Math.ceil(b.introT / 0.5);
      text = b.introT > 1.5 ? 'PREPARAR' : n >= 3 ? '3' : n === 2 ? '2' : n === 1 ? '1' : 'LUTEM!';
      if (b.introT < 0.5) text = 'LUTEM!';
      color = '#ffd87a';
    } else if (b.state === 'running' && b.fightTime < 0.6) {
      text = 'LUTEM!'; color = '#ffd87a';
    } else if (b.state === 'ended') {
      // a queda do chefe vem antes da faixa (a vitória aparece quando ele já está no chão)
      if (this.bossDeath && this.vtime(b) - this.bossDeath.t0 < 2.4) return;
      // quem assiste pode ser do lado B (duelo, defesa no Coliseu): vitória é do ponto de vista dele
      const won = b.winner === (this.opts.side || 0);
      text = won ? 'VITÓRIA!' : 'DERROTA';
      color = won ? '#8ff0c8' : '#ff7a6a';
    }
    if (!text) return;
    const cy = this.top + RH / 2;
    ctx.fillStyle = 'rgba(8,16,20,0.6)';
    ctx.fillRect(0, cy - 14, this.vw, 24);
    PixelFont.draw(ctx, text, this.vw / 2, cy - 9, color, { align: 'center', scale: 2, shadow: HUD.outline });
  }
}

// Prévia de um local (fundo + zonas + objetos) para o mapa
const ScenePreview = (() => {
  const cache = new Map();
  return function preview(biomeId, seed) {
    const key = biomeId + '|' + seed;
    if (cache.has(key)) return cache.get(key);
    const b = new Battle({ teamA: [], teamB: [], biome: biomeId, seed, headless: true });
    const c = document.createElement('canvas');
    c.width = RW; c.height = RH;
    const r = new BattleRenderer(c, b, {});
    const ctx = r.ctx;
    ctx.drawImage(r.bg, 0, 0);
    r.drawZones(ctx, b);
    b.props.slice().sort((p, q) => p.y - q.y).forEach((p) => r.drawProp(ctx, p));
    cache.set(key, c);
    return c;
  };
})();
