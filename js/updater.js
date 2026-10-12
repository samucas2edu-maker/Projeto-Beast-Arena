'use strict';
// =============================================================
// Atualização do jogo (v0.45, pedido do dono do jogo: "na tela inicial sempre aconteça uma verificação de versão
// do jogo para ver se precisa atualizar, e já ir atualizando o jogo automaticamente, mas enquanto isso o jogador
// não pode jogar, tem que esperar atualizar"). Só tela.
// A tela inicial confere a versão do servidor (GET /api/config) ao abrir, ao voltar ao app, a cada minuto parada
// nela e antes de entrar no jogo. Versão diferente: baixa os arquivos do jogo novo (a lista sai do index.html novo,
// sem guardar nada além do cache normal do navegador), mostra o progresso e recarrega. Até a versão bater, os botões
// de jogar ficam travados (Updater.gate). O servidor também recusa o mundo para a versão velha (bye 'version'), que
// traz de volta para cá.
// =============================================================

const Updater = {
  state: 'idle',        // idle | checking | ok | updating | reloading | failed
  server: null,         // a versão do servidor
  checkedAt: 0,         // quando conferiu por último (ms)
  progress: 0,          // 0 a 1, baixando a versão nova
  why: '',              // falhou: o motivo
  stuck: false,         // recarregou várias vezes e a versão não bateu: espera o jogador tentar de novo
  subs: new Set(),
  watching: false,
  retryT: null,
  FRESH: 30e3,          // conferida há menos que isso: entra sem perguntar de novo
  EVERY: 60e3,          // parado na tela inicial: confere de novo
  RETRY: 5e3,           // sem conexão: tenta de novo sozinho
  MAX_TRIES: 3,         // recarregadas seguidas sem a versão bater (em 10 min) antes de pedir ajuda
  KEY: 'beastArena.update',

  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); },
  emit() { for (const fn of [...this.subs]) { try { fn(this); } catch (e) { console.error(e); } } },
  set(state, extra) { this.state = state; Object.assign(this, extra || {}); this.emit(); },
  ready() { return this.state === 'ok'; },
  busy() { return this.state === 'updating' || this.state === 'reloading'; },

  // o servidor disse a versão dele (o começo do jogo já perguntou): igual, pode jogar; diferente, atualiza já
  note(version) {
    this.server = typeof version === 'string' ? version : null;
    this.checkedAt = Date.now();
    if (!this.server || this.server === GAME_VERSION) { this.clearTries(); this.set('ok', { why: '', stuck: false }); return true; }
    this.update();
    return false;
  },
  // confere agora. force: mesmo que tenha conferido há pouco; quiet: sem travar os botões enquanto pergunta (a
  // conferência de cada minuto)
  async check(force, quiet) {
    if (this.busy()) return false;
    if (!force && this.state === 'ok' && Date.now() - this.checkedAt < this.FRESH) return true;
    if (!quiet || this.state !== 'ok') this.set('checking');
    let cfg;
    try { cfg = await Net.config(); } catch (e) {
      if (quiet && this.state === 'ok') return true;
      this.fail('Sem conexão para conferir a versão do jogo. Tentando de novo...');
      return false;
    }
    return this.note(cfg && cfg.version);
  },
  // os botões de jogar: só com a versão conferida (e igual à do servidor)
  async gate(fn) {
    if (await this.check(false)) return fn();
    return undefined;
  },
  fail(why, stuck) {
    clearTimeout(this.retryT);
    this.set('failed', { why, stuck: !!stuck });
    if (!stuck) this.retryT = setTimeout(() => { if (this.state === 'failed' && this.onTitle()) this.check(true); }, this.RETRY);
  },
  // "Tentar de novo" (depois de várias recarregadas sem a versão bater)
  retry() { this.clearTries(); this.check(true); },
  // o servidor recusou esta versão (o mundo, bye 'version', ou um comando, 426): sai do jogo para a tela inicial,
  // que atualiza antes de deixar voltar
  outdated() {
    if (this.busy()) return;
    try { if (typeof World !== 'undefined') World.stop(); } catch (e) { /* já parou */ }
    if (typeof Screens !== 'undefined' && Screens.current !== 'title') Screens.title();
    this.check(true);
  },

  // baixa o jogo novo e recarrega
  async update() {
    if (this.busy()) return;
    clearTimeout(this.retryT);
    if (this.triesOf() >= this.MAX_TRIES) { this.fail('O jogo não conseguiu se atualizar sozinho. Feche o jogo e abra de novo.', true); return; }
    this.set('updating', { progress: 0, why: '', stuck: false });
    try {
      const res = await fetch('index.html', { cache: 'no-store' });
      if (!res.ok) throw new Error('index.html ' + res.status);
      const files = this.filesOf(await res.text());
      const total = files.length;
      let done = 0;
      const worker = async () => {
        while (files.length) {
          const f = files.shift();
          const r = await fetch(f, { cache: 'reload' });
          if (!r.ok) throw new Error(f + ' ' + r.status);
          await r.arrayBuffer();
          done++;
          this.set('updating', { progress: done / total });
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      // o service worker novo também (ele não guarda o jogo, só a página sem internet)
      try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch (e) { /* sem service worker */ }
      this.addTry();
      this.set('reloading', { progress: 1 });
      setTimeout(() => location.reload(), 350);
    } catch (e) {
      console.error('[atualizar]', e);
      this.state = 'idle';
      this.fail('Não deu para baixar a versão nova. Tentando de novo...');
    }
  },
  // os arquivos do jogo pelo index.html: a página, os scripts e as folhas de estilo (só caminhos deste site)
  filesOf(html) {
    const out = new Set(['index.html']);
    for (const m of String(html).matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) out.add(m[1]);
    for (const m of String(html).matchAll(/<link\b([^>]*)>/g)) {
      if (!/\brel="stylesheet"/.test(m[1])) continue;
      const h = /\bhref="([^"]+)"/.exec(m[1]);
      if (h) out.add(h[1]);
    }
    return [...out].filter((f) => /^[a-z0-9_][a-z0-9_./-]*$/i.test(f) && !f.includes('..') && !f.includes('//'));
  },

  // recarregadas seguidas para a mesma versão do servidor (na aba; somem em 10 min)
  triesOf() {
    try {
      const t = JSON.parse(sessionStorage.getItem(this.KEY) || 'null');
      return t && t.v === this.server && Date.now() - t.at < 600e3 ? t.n : 0;
    } catch (e) { return 0; }
  },
  addTry() { try { sessionStorage.setItem(this.KEY, JSON.stringify({ v: this.server, n: this.triesOf() + 1, at: Date.now() })); } catch (e) { /* sem sessionStorage */ } },
  clearTries() { try { sessionStorage.removeItem(this.KEY); } catch (e) { /* sem sessionStorage */ } },

  onTitle() { return typeof Screens !== 'undefined' && Screens.current === 'title'; },
  // a tela inicial aberta: confere a cada minuto e ao voltar ao app (do fundo, de outro app)
  watch() {
    if (this.watching) return;
    this.watching = true;
    setInterval(() => { if (this.onTitle() && document.visibilityState === 'visible') this.check(true, true); }, this.EVERY);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && this.onTitle()) this.check(true, true); });
  },

  // o quadro da tela inicial: conferindo, atualizando (com a barra), recarregando ou sem conexão; pronto, some.
  // Trava os botões de `locks` enquanto a versão não está conferida
  panel(locks) {
    const box = el('div', { class: 'ts-update', role: 'status', 'aria-live': 'polite' });
    const paint = () => {
      if (!box.isConnected && box.dataset.on) { off(); return; }
      box.dataset.on = '1';
      const ok = this.ready();
      for (const b of locks) if (b) { b.disabled = !ok; b.classList.toggle('locked', !ok); }
      box.className = 'ts-update ' + this.state;
      box.innerHTML = '';
      if (ok || this.state === 'idle') return;
      const pct = Math.round(this.progress * 100);
      const text = this.state === 'checking' ? 'Conferindo a versão do jogo...'
        : this.state === 'updating' ? 'Atualizando para a versão ' + (this.server || '') + '... ' + pct + '%'
          : this.state === 'reloading' ? 'Versão ' + (this.server || '') + ' baixada. Abrindo o jogo...'
            : this.why || 'Não deu para conferir a versão.';
      box.appendChild(el('div', { class: 'ts-update-text' }, text));
      if (this.state === 'updating' || this.state === 'reloading') box.appendChild(el('div', { class: 'bar ts-update-bar' }, [el('i', { style: { width: (this.state === 'reloading' ? 100 : pct) + '%' } })]));
      if (this.state === 'checking') box.appendChild(el('div', { class: 'bar ts-update-bar busy' }, [el('i')]));
      if (this.state === 'updating') box.appendChild(el('div', { class: 'ts-update-note' }, 'Espere a atualização terminar para jogar.'));
      if (this.state === 'failed') box.appendChild(el('button', { class: 'btn small', type: 'button', onclick: () => this.retry() }, 'Tentar de novo'));
    };
    const off = this.on(paint);
    // a tela já nasce travada até a primeira conferência
    if (this.state === 'idle') this.check(true);
    paint();
    this.watch();
    return box;
  },
};
