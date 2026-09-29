'use strict';
// =============================================================
// Tela de batalha: loop de simulação + renderização, controles
// (pausar, velocidade, detalhes, pular), registro de eventos e a
// animação da poção de docilização.
// =============================================================

// celular em pé: a arena ocupa pelo menos esta fração da altura da tela (o resto é HUD, controles e painel)
const PORTRAIT_ARENA = 0.42;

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
  potionAnim: null,
  tab: 'list',   // aba aberta no celular: 'list' (Lutadores) ou 'log' (Registro)

  start(battle, opts = {}) {
    this.stop();
    this.battle = battle;
    this.opts = opts;
    this.notified = false;
    this.paused = false;
    this.lastSeq = 0;
    this.potionAnim = null;

    const canvas = el('canvas', { width: String(RW), height: String(RH), 'aria-label': 'Arena de batalha' });
    this.canvas = canvas;
    this.logEl = el('div', { class: 'battle-log', 'aria-live': 'polite' });
    this.listEl = el('div', { class: 'fighter-list' });
    this.pauseBtn = el('button', { class: 'btn small', onclick: () => this.togglePause(), title: 'Espaço' }, 'Pausar');
    this.speedBtns = [1, 2, 4].map((s) => el('button', { class: 'btn small' + (this.speed === s ? ' active' : ''), onclick: () => this.setSpeed(s), title: 'Teclas 1, 2 e 3' }, s + 'x'));
    this.detailBtn = el('button', { class: 'btn small' + (this.showDetails ? ' active' : ''), onclick: () => this.toggleDetails(), title: 'Tecla D: próxima habilidade e energia de cada monstro' }, 'Detalhes');
    this.skipBtn = el('button', { class: 'btn small', onclick: () => this.skip(), title: 'Resolve a luta na hora' }, 'Pular');
    this.controlsEl = el('div', { class: 'battle-controls' }, [this.pauseBtn, ...this.speedBtns, this.detailBtn, this.skipBtn]);
    this.titleEl = el('div', { class: 'battle-title tiny gold-text' }, opts.title || '');
    // painel: no computador mostra Registro e Lutadores juntos; no celular vira duas abas
    this.tabBtns = {
      list: el('button', { class: 'btn small', onclick: () => this.setTab('list') }, 'Lutadores'),
      log: el('button', { class: 'btn small', onclick: () => this.setTab('log') }, 'Registro'),
    };
    this.secs = {
      log: el('section', { class: 'bs-sec bs-log' }, [el('h3', null, 'Registro'), this.logEl]),
      list: el('section', { class: 'bs-sec bs-list' }, [el('h3', null, 'Lutadores'), this.listEl]),
    };
    const side = el('div', { class: 'battle-side' }, [el('div', { class: 'bs-tabs' }, [this.tabBtns.list, this.tabBtns.log]), this.secs.log, this.secs.list]);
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
      enemyLook: opts.enemyLook,
      side: opts.side || 0,
    });
    this.endSound = false;
    Sound.music(opts.music || (battle.mode === 'boss' ? 'boss' : 'battle'));
    this.fitCanvas();
    this._onResize = () => this.fitCanvas();
    this._onKey = (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (document.querySelector('#modal-root .overlay')) return;
      if (e.code === 'Space') { e.preventDefault(); this.togglePause(); }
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
    for (const k of ['list', 'log']) {
      this.secs[k].classList.toggle('active', k === t);
      this.tabBtns[k].classList.toggle('active', k === t);
    }
    if (t === 'log') this.logEl.scrollTop = this.logEl.scrollHeight;
  },

  setSpeed(s) {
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
    if (!b || b.state === 'ended') return;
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
      this.acc += dt * this.speed;
      let steps = 0;
      while (this.acc >= SIM_DT && steps < 400) { b.update(SIM_DT); this.acc -= SIM_DT; steps++; }
      if (steps >= 400) this.acc = 0;
    }
    this.renderer.render();
    if (this.potionAnim) this.drawPotion(now);
    this.updateLog();
    this.listT -= dt;
    if (this.listT <= 0) { this.listT = 0.25; this.renderFighterList(); }
    if (b.state === 'ended') this.skipBtn.disabled = true;
    if (b.state === 'ended' && !this.endSound) {
      this.endSound = true;
      Sound.music(null);
      Sound.play(b.winner === (this.opts.side || 0) ? 'win' : 'lose');
    }
    if (b.state === 'ended' && b.endT > 1.3 && !this.notified) {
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

  renderFighterList() {
    const b = this.battle;
    if (!b || !this.listEl) return;
    this.listEl.innerHTML = '';
    const names = this.opts.sideNames || null;
    const mine = this.opts.side || 0;
    for (const side of [0, 1]) {
      const label = names ? names[side] + (side === mine && b.mode !== 'boss' ? ' (você)' : '')
        : side === 0 ? 'SUA EQUIPE' : (b.mode === 'wild' ? 'SELVAGEM' : b.mode === 'trainer' ? 'OPONENTE' : b.mode === 'boss' ? 'CHEFE' : 'LADO B');
      this.listEl.appendChild(el('div', { class: 'tiny', style: { color: side === 0 ? '#5fd4ff' : '#ff6b6b', margin: side ? '8px 0 4px' : '0 0 4px' } }, label));
      for (const f of b.realFighters(side)) {
        const traits = f.traits.map((t) => el('span', { class: 'trait', style: { color: TRAITS[t].color } }, TRAITS[t].name));
        const sts = f.statuses.filter((s) => s.id !== 'trailing').map((s) => el('span', { class: 'chip', style: { color: STATUS_DEFS[s.id].color }, title: STATUS_DEFS[s.id].desc }, STATUS_DEFS[s.id].name));
        const intent = f.ko ? 'nocauteado' : b.state === 'ended' ? '' : f.cast ? 'conjurando ' + abilityName(f.cast.ab, f.element) : f.intent ? 'próxima: ' + abilityName(f.intent, f.element) + ' (' + Math.floor(f.energy) + '/' + Math.round(f.intent.cost) + ')' : '';
        const role = f.role ? el('span', { class: 'role', style: { color: ROLES[f.role].color, borderColor: ROLES[f.role].color }, title: ROLES[f.role].desc }, ROLES[f.role].name) : null;
        this.listEl.appendChild(el('div', { class: 'fl' }, [
          el('span', { style: { color: ELEMENTS[f.element].color } }, '■'),
          el('b', { style: { fontWeight: 'normal', color: f.alpha || f.boss ? '#ffb13b' : null } }, f.name + (f.alpha ? ' (Alfa)' : '')),
          el('span', { class: 'muted' }, 'Nv ' + f.level),
          role,
          ...traits,
          el('span', { class: 'muted' }, intent),
          ...sts,
        ]));
      }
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
