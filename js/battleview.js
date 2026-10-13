'use strict';
// =============================================================
// Tela de batalha: loop de simulação + renderização, controles
// (pausar, velocidade, detalhes, pular), registro de eventos e a
// animação da poção de docilização.
// =============================================================

// celular em pé: a arena ocupa pelo menos esta fração da altura da tela (o resto é HUD, controles e painel)
const PORTRAIT_ARENA = 0.42;

// ícone de um status para a aba Lutadores: o mesmo desenho 5x5 da arena (STATUS_ICONS), num quadrinho
// escuro, em SVG nítido. Montado uma vez por status e copiado a cada uso.
const _statusIconSvg = {};
function statusIconEl(id) {
  if (!_statusIconSvg[id]) {
    const def = STATUS_DEFS[id];
    const rows = STATUS_ICONS[def.icon] || STATUS_ICONS.plus;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 7 7');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('class', 'px-icon');
    svg.setAttribute('aria-hidden', 'true');
    const rect = (x, y, w, h, fill) => {
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', String(x)); r.setAttribute('y', String(y));
      r.setAttribute('width', String(w)); r.setAttribute('height', String(h));
      r.setAttribute('fill', fill);
      svg.appendChild(r);
    };
    rect(0, 0, 7, 7, '#081014');
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length;) {
        if (row[x] !== '#') { x++; continue; }
        let n = 1;
        while (x + n < row.length && row[x + n] === '#') n++;
        rect(x + 1, y + 1, n, 1, def.color);
        x += n;
      }
    });
    _statusIconSvg[id] = svg;
  }
  return _statusIconSvg[id].cloneNode(true);
}

// Estatísticas da luta (aba ao vivo e no fim): em cada categoria, quem fez mais, com barra; o melhor fica em destaque.
// Os números vêm de f.stats, que o motor só conta (não mudam a luta). Dano ao longo do tempo também entra no dano causado.
const BATTLE_STATS = [
  ['dmgDealt', 'Dano causado', '#ff9a5c', true],
  ['dmgTaken', 'Dano recebido', '#ff6b6b', true],
  ['healed', 'Cura', '#6dff8b', true],
  ['shieldGiven', 'Escudo', '#9fd8ff'],
  ['dotDealt', 'Dano ao longo do tempo', '#b4ff6a'],
  ['ccTime', 'Controle aplicado', '#ff9ad5', false, (v) => fmtNum(v, 1) + ' s'],
  ['interrupts', 'Interrupções', '#ffd43b'],
  ['kos', 'Abates', '#e8f1f2'],
];
function battleStatsEl(b, side) {
  const all = b.realFighters(0).concat(b.realFighters(1));
  const mine = side || 0;
  const box = el('div', { class: 'bstats' });
  for (const [key, label, color, always, fmt] of BATTLE_STATS) {
    const rows = all.map((f) => ({ f, v: f.stats[key] || 0 })).filter((r) => r.v > 0.05).sort((a, c) => c.v - a.v);
    if (!rows.length && !always) continue;
    const top = rows.length ? rows[0].v : 1;
    const cat = el('div', { class: 'bst-cat' }, el('div', { class: 'bst-head' }, label));
    if (!rows.length) cat.appendChild(el('div', { class: 'bst-none muted' }, 'ninguém ainda'));
    rows.forEach((r, i) => {
      const val = fmt ? fmt(r.v) : fmtInt(Math.round(r.v));
      cat.appendChild(el('div', { class: 'bst-row' + (i === 0 ? ' best' : '') + (r.f.side === mine ? ' mine' : ' foe') }, [
        el('span', { class: 'bst-name' }, r.f.name),
        el('span', { class: 'bst-bar' }, el('i', { style: { width: Math.max(3, Math.round(r.v / top * 100)) + '%', background: color } })),
        el('span', { class: 'bst-val' }, val),
      ]));
    });
    box.appendChild(cat);
  }
  return box;
}

const BattleView = {
  battle: null,
  renderer: null,
  raf: 0,
  speed: 1,
  paused: false,
  showDetails: false,
  notified: false,
  lastSeq: 0,
  listT: 0,
  flRows: null,   // linhas da aba Lutadores (uma por monstro)
  potionAnim: null,
  extractAnim: null,     // Caçador: o bumerangue passando pelos vencidos (opts.extract)
  extractPlayed: false,
  tab: 'list',   // aba aberta no celular: 'list' (Lutadores), 'log' (Registro) ou 'stats' (Estatísticas)
  statsT: 0,

  // opts.locked (v0.45, pedido do dono do jogo: "não seja possível pular nem acelerar lutas contra chefes ou contra
  // jogadores para tornar o jogo mais imersivo"): Soberanos, Bosses Globais, a Caçada, o Coliseu e o duelo rodam só na
  // velocidade normal e sem Pular (pausar e Detalhes continuam). Natureza, treinadores, a Ilha e os replays, como antes
  locked: false,
  start(battle, opts = {}) {
    this.stop();
    this.battle = battle;
    this.opts = opts;
    this.locked = !!opts.locked;
    this.notified = false;
    this.paused = false;
    this.lastSeq = 0;
    this.potionAnim = null;
    this.extractAnim = null;
    this.extractPlayed = false;

    const canvas = el('canvas', { width: String(RW), height: String(RH), 'aria-label': 'Arena de batalha' });
    this.canvas = canvas;
    this.logEl = el('div', { class: 'battle-log', 'aria-live': 'polite' });
    this.listEl = el('div', { class: 'fighter-list' });
    this.statsEl = el('div', { class: 'battle-stats' });
    this.flRows = null;
    this.pauseBtn = el('button', { class: 'btn small', onclick: () => this.togglePause(), title: 'Espaço' }, 'Pausar');
    this.speedBtns = [1, 2, 4].map((s) => el('button', { class: 'btn small' + (this.speed === s ? ' active' : ''), onclick: () => this.setSpeed(s), title: 'Teclas 1, 2 e 3' }, s + 'x'));
    this.detailBtn = el('button', { class: 'btn small' + (this.showDetails ? ' active' : ''), onclick: () => this.toggleDetails(), title: 'Tecla D: próxima habilidade e energia de cada monstro' }, 'Detalhes');
    this.skipBtn = el('button', { class: 'btn small', onclick: () => this.skip(), title: 'Resolve a luta na hora' }, 'Pular');
    // luta contra chefe ou jogador (locked): só pausar e os detalhes, sem aviso (v0.49, pedido do dono do jogo: saiu o
    // "Luta épica: sem pular nem acelerar")
    this.controlsEl = el('div', { class: 'battle-controls' + (this.locked ? ' locked' : '') }, this.locked
      ? [this.pauseBtn, this.detailBtn]
      : [this.pauseBtn, ...this.speedBtns, this.detailBtn, this.skipBtn]);
    this.titleEl = el('div', { class: 'battle-title tiny gold-text' }, opts.title || '');
    // painel: no computador mostra Registro e Lutadores juntos; no celular vira duas abas
    this.tabBtns = {
      list: el('button', { class: 'btn small', onclick: () => this.setTab('list') }, 'Lutadores'),
      log: el('button', { class: 'btn small', onclick: () => this.setTab('log') }, 'Registro'),
      stats: el('button', { class: 'btn small', onclick: () => this.setTab('stats') }, 'Estatísticas'),
    };
    this.secs = {
      log: el('section', { class: 'bs-sec bs-log' }, [el('h3', null, 'Registro'), this.logEl]),
      list: el('section', { class: 'bs-sec bs-list' }, [el('h3', null, 'Lutadores'), this.listEl]),
      stats: el('section', { class: 'bs-sec bs-stats' }, [el('h3', null, 'Estatísticas'), this.statsEl]),
    };
    const side = el('div', { class: 'battle-side' }, [el('div', { class: 'bs-tabs' }, [this.tabBtns.list, this.tabBtns.log, this.tabBtns.stats]), this.secs.log, this.secs.list, this.secs.stats]);
    this.wrapEl = el('div', { class: 'battle-wrap' }, [this.titleEl, el('div', { class: 'battle-canvas-box' }, canvas), this.controlsEl,
      el('div', { class: 'battle-hint small muted' }, 'O jogador não controla a luta: os monstros decidem sozinhos pelos seus traços.'), side]);
    UI.setScreen(this.wrapEl, { full: true, keepBattle: true, battle: true });
    if (typeof Tips !== 'undefined') Tips.maybe('luta');
    this.setTab(this.tab);

    this.renderer = new BattleRenderer(canvas, battle, {
      showDetails: this.showDetails,
      rightLabel: opts.rightLabel,
      playerTrainerSeed: opts.playerTrainerSeed,
      enemyTrainerSeed: opts.enemyTrainerSeed,
      playerLook: opts.playerLook,
      playerLooks: opts.playerLooks,   // (v0.50) o grupo inteiro numa luta contra Boss Global
      enemyLook: opts.enemyLook,
      side: opts.side || 0,
    });
    this.endSound = false;
    Sound.music(Music.battleSong(battle, opts));
    this.fitCanvas();
    this._onResize = () => this.fitCanvas();
    this._onKey = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (document.querySelector('#modal-root .overlay')) return;
      if (e.code === 'Space') { e.preventDefault(); this.togglePause(); }
      else if (this.locked) { if (e.key === 'd' || e.key === 'D') this.toggleDetails(); }
      else if (e.key === '1') this.setSpeed(1);
      else if (e.key === '2') this.setSpeed(2);
      else if (e.key === '3') this.setSpeed(4);
      else if (e.key === 'd' || e.key === 'D') this.toggleDetails();
    };
    window.addEventListener('resize', this._onResize);
    document.addEventListener('keydown', this._onKey);
    this.renderFighterList();
    this.last = performance.now();
    this.acc = 0;
    this.raf = requestAnimationFrame((t) => this.loop(t));
  },

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this._onResize) window.removeEventListener('resize', this._onResize);
    if (this._onKey) document.removeEventListener('keydown', this._onKey);
    this._onResize = null; this._onKey = null;
    this.battle = null;
    this.renderer = null;
  },

  // Tamanho da arena na tela
  fitCanvas() {
    if (!this.canvas || !this.renderer) return;
    const r = this.renderer;
    let s;
    if (UI.isMobile() && this.wrapEl) {
      const W = this.wrapEl.clientWidth, H = this.wrapEl.clientHeight;
      if (UI.isMobileLandscape()) {
        // deitado: a arena inteira ocupa a altura; sobra uma coluna para controles e painel
        r.setView(RW, false);
        const side = clamp(W * 0.36, 220, 320);
        s = Math.min((W - side - 10) / RW, (H - 4) / RH);
      } else {
        // em pé: a luta ocupa pelo menos ~42% da altura. Se a arena inteira, na largura da tela, fica mais
        // baixa que isso, ela é recortada dos lados (a câmera segue os lutadores); o HUD vai para faixas
        // acima e abaixo dela, sem cobrir a luta
        const want = (H * PORTRAIT_ARENA) / RH;
        r.setView(W / RW >= want ? RW : Math.max(200, Math.floor((W - 2) / want)), true);
        // (e o painel de Lutadores/Registro fica com pelo menos ~30% da altura: nos tablets a arena não engole tudo)
        const used = (this.controlsEl.offsetHeight || 44) + (this.titleEl.offsetHeight || 10) + Math.max(110, H * 0.3) + 20;
        s = Math.min((W - 2) / r.viewW, (H - used) / r.viewH);
      }
      // celulares têm telas densas (2x ou mais) e qualquer escala fica nítida;
      // nas telas comuns a escala fica inteira em pixels do aparelho
      const dpr = window.devicePixelRatio || 1;
      if (dpr < 2) s = Math.max(1, Math.floor(s * dpr)) / dpr;
    } else {
      r.setView(RW, false);
      const wide = window.innerWidth > 1100;
      const availW = window.innerWidth - (wide ? 340 : 32);
      const top = document.getElementById('topbar');
      const topH = top && !top.classList.contains('hidden') ? top.offsetHeight : 0;
      const availH = window.innerHeight - topH - (wide ? 90 : 130);
      s = Math.min(availW / RW, availH / RH);
      if (s >= 2) s = Math.floor(s);
      else if (s >= 1) s = Math.floor(s * 2) / 2;
    }
    s = Math.max(0.5, s);
    this.canvas.style.width = Math.round(r.viewW * s) + 'px';
    this.canvas.style.height = Math.round(r.viewH * s) + 'px';
  },

  setTab(t) {
    this.tab = t;
    if (!this.secs) return;
    for (const k of ['list', 'log', 'stats']) {
      this.secs[k].classList.toggle('active', k === t);
      this.tabBtns[k].classList.toggle('active', k === t);
    }
    if (t === 'log') this.logEl.scrollTop = this.logEl.scrollHeight;
    if (t === 'stats') this.renderStats();
  },

  // aba Estatísticas: refeita a cada meio segundo enquanto está à vista (no computador fica sempre à vista)
  renderStats() {
    if (!this.battle || !this.statsEl) return;
    const y = this.statsEl.scrollTop;
    this.statsEl.textContent = '';
    this.statsEl.appendChild(battleStatsEl(this.battle, this.opts.side || 0));
    this.statsEl.scrollTop = y;
  },

  // botão das telas de fim de luta: as estatísticas finais num quadro por cima
  statsButton(b, side) {
    return el('button', { class: 'btn', onclick: () => UI.modal(battleStatsEl(b, side || 0), { title: 'Estatísticas da luta', narrow: true }) }, 'Estatísticas');
  },

  setSpeed(s) {
    if (this.locked) return;
    this.speed = s;
    this.speedBtns.forEach((b, i) => b.classList.toggle('active', [1, 2, 4][i] === s));
  },

  togglePause() {
    this.paused = !this.paused;
    this.pauseBtn.textContent = this.paused ? 'Continuar' : 'Pausar';
    this.pauseBtn.classList.toggle('active', this.paused);
  },

  toggleDetails() {
    this.showDetails = !this.showDetails;
    if (this.renderer) this.renderer.showDetails = this.showDetails;
    this.detailBtn.classList.toggle('active', this.showDetails);
  },

  skip() {
    const b = this.battle;
    if (!b || b.state === 'ended' || this.locked) return;
    let n = 0;
    while (b.state !== 'ended' && n < 30000) { b.update(SIM_DT); n++; }
  },

  // A revanche após a docilização falhar
  resume() {
    this.notified = false;
    this.skipBtn.disabled = false;
  },

  loop(now) {
    if (!this.battle) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const b = this.battle;
    if (!this.paused) {
      this.acc += dt * (this.locked ? 1 : this.speed);
      let steps = 0;
      while (this.acc >= SIM_DT && steps < 400) { b.update(SIM_DT); this.acc -= SIM_DT; steps++; }
      if (steps >= 400) this.acc = 0;
    }
    this.renderer.render();
    if (this.potionAnim) this.drawPotion(now);
    if (this.extractAnim) this.drawExtract(now);
    this.updateLog();
    this.listT -= dt;
    if (this.listT <= 0) { this.listT = 0.25; this.renderFighterList(); }
    this.statsT -= dt;
    if (this.statsT <= 0) { this.statsT = 0.5; if (this.secs.stats.offsetParent) this.renderStats(); }
    if (b.state === 'ended') this.skipBtn.disabled = true;
    if (b.state === 'ended' && !this.endSound) {
      this.endSound = true;
      Sound.music(null);
      Sound.play(b.winner === (this.opts.side || 0) ? 'win' : 'lose');
    }
    // a tela final espera a queda do último (e a do chefe, que é mais longa) e o bumerangue do Caçador
    let hold = this.renderer && this.renderer.endHold ? this.renderer.endHold(b) : 1.3;
    if (b.state === 'ended' && this.wantsExtract(b)) {
      if (!this.extractAnim && b.endT > hold - 0.35) this.playExtract();
      hold += 1.3;
    }
    if (b.state === 'ended' && b.endT > hold && !this.notified) {
      this.notified = true;
      if (this.opts.onEnd) this.opts.onEnd(b);
    }
    this.raf = requestAnimationFrame((t) => this.loop(t));
  },

  updateLog() {
    const b = this.battle;
    const fresh = b.log.filter((e) => e.seq > this.lastSeq);
    if (!fresh.length) return;
    const atBottom = this.logEl.scrollTop + this.logEl.clientHeight >= this.logEl.scrollHeight - 30;
    for (const e of fresh) {
      this.lastSeq = e.seq;
      // sons da luta (a tela toca; o motor não sabe de som)
      if (e.cls === 'ko') { Sound.play('ko'); Sound.vibrate(25); }
      else if (e.cls === 'reaction') Sound.play('reaction');
      else if (e.cls === 'joint' || e.cls === 'rage') Sound.play('crit');
      else if (e.cls === 'ability') Sound.play('hit');
      const cls = e.cls === 'ability' ? 's' + e.side : e.cls;
      this.logEl.appendChild(el('div', { class: cls }, [el('span', { class: 't' }, fmtTime(e.t)), e.text]));
    }
    while (this.logEl.childNodes.length > 250) this.logEl.removeChild(this.logEl.firstChild);
    if (atBottom) this.logEl.scrollTop = this.logEl.scrollHeight;
  },

  // Aba Lutadores: os dois lados lado a lado, só com o que muda durante a luta: o que cada monstro
  // faz (conjurando / próxima especial) e os status, em ícones (os mesmos da arena). Vida e energia
  // já aparecem na arena e no topo; nível, função e traços ficam na ficha e na pré-luta. Tocar num
  // monstro mostra o nome e o tempo de cada status. As linhas são montadas uma vez e só o que mudou
  // é trocado (o toque e a rolagem não se perdem com a atualização).
  renderFighterList() {
    const b = this.battle;
    if (!b || !this.listEl) return;
    const all = b.realFighters(0).concat(b.realFighters(1));
    if (!this.flRows || this.flRows.length !== all.length || all.some((f, i) => this.flRows[i].f !== f)) this.buildFighterList();
    for (const row of this.flRows) this.updateFighterRow(row);
  },

  buildFighterList() {
    const b = this.battle;
    const names = this.opts.sideNames || null;
    const mine = this.opts.side || 0;
    const MODE_LABEL = { wild: 'SELVAGEM', pack: 'BANDO', trainer: 'OPONENTE', boss: 'CHEFE' };
    this.flRows = [];
    const cols = [0, 1].map((side) => {
      const label = names ? names[side] + (side === mine && b.mode !== 'boss' ? ' (você)' : '')
        : side === 0 ? 'SUA EQUIPE' : MODE_LABEL[b.mode] || 'LADO B';
      const col = el('div', { class: 'fl-col s' + side }, el('div', { class: 'fl-head tiny' }, label));
      for (const f of b.realFighters(side)) {
        const lead = f.boss ? 'Chefe' : f.alpha ? 'Alfa' : f.pack && f.pack.lead ? 'Líder do bando' : null;
        const row = {
          f, sig: '', open: false,
          sts: el('span', { class: 'fl-sts' }),
          act: el('div', { class: 'fl-act' }),
          info: el('div', { class: 'fl-info hidden' }),
        };
        row.el = el('div', { class: 'fl', onclick: () => { row.open = !row.open; row.sig = ''; this.updateFighterRow(row); } }, [
          el('div', { class: 'fl-top' }, [
            el('span', { class: 'fl-el', style: { color: ELEMENTS[f.element].color }, title: ELEMENTS[f.element].name }, '■'),
            el('span', { class: 'fl-name' + (lead ? ' lead' : ''), title: lead }, f.name),
            // (v0.50) luta em grupo: de quem é cada monstro
            this.opts.owners && this.opts.owners[f.uid] ? el('span', { class: 'fl-owner tiny' }, this.opts.owners[f.uid]) : null,
            row.sts,
          ]),
          row.act,
          row.info,
        ]);
        col.appendChild(row.el);
        this.flRows.push(row);
      }
      return col;
    });
    this.listEl.textContent = '';
    this.listEl.appendChild(el('div', { class: 'fl-cols' }, cols));
  },

  updateFighterRow(row) {
    const f = row.f, b = this.battle;
    // (nocauteado: uma linha só, com o nome riscado e "K.O." como no topo)
    const act = f.ko || b.state === 'ended' ? '' : f.cast ? 'conjurando ' + abilityName(f.cast.ab, f.element)
      : f.intent ? 'próxima: ' + abilityName(f.intent, f.element) : '';
    const sts = f.ko ? [] : f.statuses.filter((s) => s.id !== 'trailing' && STATUS_DEFS[s.id]);
    // só mexe na tela quando algo visível mudou (aberto: também os segundos que faltam)
    const sig = (f.ko ? 'ko|' : '') + act + '|' + sts.map((s) => s.id + (s.stacks > 1 ? '*' + s.stacks : '') + (row.open ? ':' + Math.ceil(s.dur - s.t) : '')).join(',') + (row.open ? '|open' : '');
    if (sig === row.sig) return;
    row.sig = sig;
    row.el.classList.toggle('ko', !!f.ko);
    row.el.classList.toggle('open', row.open);
    row.act.textContent = act;
    row.act.classList.toggle('cast', !!f.cast && !f.ko && b.state !== 'ended');
    row.sts.textContent = '';
    if (f.ko) row.sts.appendChild(el('span', { class: 'fl-ko' }, 'K.O.'));
    for (const s of sts) {
      const d = STATUS_DEFS[s.id];
      row.sts.appendChild(el('span', { class: 'st', title: d.name + ': ' + d.desc }, [statusIconEl(s.id), s.stacks > 1 ? el('i', null, String(s.stacks)) : null]));
    }
    row.info.classList.toggle('hidden', !row.open);
    if (!row.open) return;
    row.info.textContent = '';
    if (!sts.length) row.info.appendChild(el('span', { class: 'muted' }, f.ko ? 'fora da luta' : 'sem status'));
    // (ícone + nome em letra clara: ensina os ícones e não some com as cores escuras)
    for (const s of sts) {
      const d = STATUS_DEFS[s.id];
      const left = Math.ceil(s.dur - s.t);
      row.info.appendChild(el('span', { class: 'fl-st' }, [statusIconEl(s.id), d.name + (s.stacks > 1 ? ' x' + s.stacks : '') + (left > 0 && left < 100 ? ' ' + left + 's' : '')]));
    }
  },

  // ---------- Caçador: o bumerangue extrai recursos dos vencidos ----------
  // opts.extract = o que o servidor já entregou (rewards.extract); a tela só mostra, uma vez por luta
  wantsExtract(b) {
    const ex = this.opts.extract;
    return !this.extractPlayed && !!ex && !!ex.items && Object.keys(ex.items).length > 0 && b.winner === (this.opts.side || 0);
  },
  playExtract() {
    const b = this.battle;
    const targets = b.realFighters(this.opts.side ? 0 : 1).map((f) => ({ x: f.x, y: f.y - 14 })).sort((p, q) => p.x - q.x);
    if (!targets.length) { this.extractPlayed = true; return; }
    const cam = this.renderer ? this.renderer.camX : 0;
    const from = { x: (cam + 11) / RS, y: ARENA.y1 - 40 };
    const pts = [from, ...targets, from];
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const ids = Object.keys(this.opts.extract.items);
    const tool = Game.s && typeof bestTool === 'function' ? bestTool(Game.s, 'trapper') : null;
    this.extractAnim = {
      t0: performance.now(), dur: 1150, pts, len, hit: 0, trail: [],
      colors: ids.map((id) => (ITEMS[id] && ITEMS[id].color) || '#ffd84a'),
      metal: Avatar.TOOL_METAL[((tool && tool.lv) || 1) - 1] || '#c87533',
      n: ids.reduce((s, id) => s + (this.opts.extract.items[id] | 0), 0),
    };
    Sound.play('whirl');
  },
  drawExtract(now) {
    const a = this.extractAnim, b = this.battle, ctx = this.renderer.ctx;
    const k = clamp((now - a.t0) / a.dur, 0, 1);
    // posição no caminho (treinador > vencidos > treinador), em arcos para cima entre um ponto e outro
    const d = k * a.len[a.len.length - 1];
    let i = 1;
    while (i < a.len.length - 1 && a.len[i] < d) i++;
    const seg = Math.max(1e-6, a.len[i] - a.len[i - 1]), u = clamp((d - a.len[i - 1]) / seg, 0, 1);
    const P = a.pts[i - 1], Q = a.pts[i];
    const x = lerp(P.x, Q.x, u), y = lerp(P.y, Q.y, u) - Math.sin(u * Math.PI) * Math.min(26, seg * 0.35);
    // passou por um vencido: brilhos nas cores do que saiu dele
    while (a.hit < a.pts.length - 2 && d >= a.len[a.hit + 1]) {
      const t = a.pts[a.hit + 1];
      for (let j = 0; j < 12; j++) {
        const an = Math.random() * Math.PI * 2, sp = 25 + Math.random() * 45;
        b.particles.push({ x: t.x, y: t.y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 30, life: 0.7, t: 0, color: j % 3 ? a.colors[j % a.colors.length] : '#ffffff', size: 2 });
      }
      Sound.play('coin');
      a.hit++;
    }
    a.trail.push([x, y]);
    if (a.trail.length > 7) a.trail.shift();
    ctx.save();
    this.renderer.worldTransform(ctx);   // mesma câmera da arena
    a.trail.forEach(([tx, ty], j) => { ctx.globalAlpha = 0.12 + j * 0.05; ctx.fillStyle = '#f4f4ec'; ctx.fillRect(Math.round(tx * RS) - 1, Math.round(ty * RS) - 1, 2, 2); });
    ctx.globalAlpha = 1;
    // o bumerangue girando: dois braços em V (contorno escuro e o metal da ferramenta)
    const cx = Math.round(x * RS), cy = Math.round(y * RS), th = (now - a.t0) / 1000 * 24;
    for (const pass of [0, 1]) {
      ctx.fillStyle = pass ? a.metal : '#10141c';
      for (const an of [th, th + 1.9]) {
        for (let r = 0; r <= 7; r++) {
          const px = Math.round(cx + Math.cos(an) * r), py = Math.round(cy + Math.sin(an) * r);
          if (pass) ctx.fillRect(px, py, 2, 2); else ctx.fillRect(px - 1, py - 1, 4, 4);
        }
      }
    }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(cx, cy, 1, 1);
    ctx.restore();
    if (k >= 1) {
      b.texts.push({ x: a.pts[0].x + 20, y: a.pts[0].y - 6, text: '+' + a.n + ' CAÇADOR', color: '#ffd84a', big: false, t: 0, dur: 1.2 });
      this.extractAnim = null;
      this.extractPlayed = true;
    }
  },

  // ---------- Animação da poção de docilização ----------
  playPotion(potionId, success, cb) {
    const b = this.battle;
    const target = b.realFighters(1)[0];
    // sai da mão do treinador, que fica na borda esquerda do que aparece na tela
    const cam = this.renderer ? this.renderer.camX : 0;
    this.potionAnim = {
      t0: performance.now(), dur: 900, color: POTIONS[potionId].color, success, cb,
      fx: (cam + 11) / RS, fy: ARENA.y1 - 40, tx: target.x, ty: target.y - 16, done: false, target,
    };
  },

  drawPotion(now) {
    const a = this.potionAnim;
    const ctx = this.renderer.ctx;
    const k = (now - a.t0) / a.dur;
    if (k < 1) {
      const x = Math.round(lerp(a.fx, a.tx, k) * RS), y = Math.round(lerp(a.fy, a.ty, k) * RS - Math.sin(k * Math.PI) * 38);
      ctx.save();
      this.renderer.worldTransform(ctx);   // mesma câmera da arena
      ctx.fillStyle = '#081014'; ctx.fillRect(x - 2, y - 3, 5, 7);
      ctx.fillStyle = a.color; ctx.fillRect(x - 1, y, 3, 3);
      ctx.fillStyle = '#e8f1f2'; ctx.fillRect(x - 1, y - 2, 3, 1);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y, 1, 1);
      ctx.restore();
      return;
    }
    if (!a.done) {
      a.done = true;
      const b = this.battle;
      for (let i = 0; i < 26; i++) {
        const an = Math.random() * Math.PI * 2, s = 30 + Math.random() * 60;
        b.particles.push({ x: a.tx, y: a.ty, vx: Math.cos(an) * s, vy: Math.sin(an) * s - 40, life: 0.8, t: 0, color: i % 2 ? a.color : '#ffffff', size: 2 });
      }
      b.texts.push({ x: a.tx, y: a.ty - 20, text: a.success ? 'DOCILIZADO!' : 'RECUSOU!', color: a.success ? '#6dff8b' : '#ff6b6b', big: true, t: 0, dur: 1.4 });
      Sound.play(a.success ? 'tame' : 'refuse');
      setTimeout(() => { this.potionAnim = null; if (a.cb) a.cb(); }, 1100);
    }
  },
};
