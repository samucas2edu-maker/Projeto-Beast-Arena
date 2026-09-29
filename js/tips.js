'use strict';
// =============================================================
// Tutorial na tela: um balão com destaque no elemento certo (TIPS em
// js/data/tips.js). Cada dica aparece uma vez por conta: o servidor
// guarda as vistas (tips.seen). Uma de cada vez; as outras esperam.
// =============================================================

const Tips = {
  queue: [],
  open: null,

  seen(id) { return !Game.s || !!(Game.s.tips && Game.s.tips[id]); },
  waiting(id) { return (this.open && this.open.id === id) || this.queue.some((q) => q.id === id); },
  // mostra a dica se ainda não foi vista (target opcional: seletor ou elemento).
  // "after": só depois de outra dica (vista, aberta ou na fila antes desta).
  maybe(id, target) {
    const def = TIPS[id];
    if (!Game.s || !def || this.seen(id) || this.waiting(id)) return;
    if (def.after && !this.seen(def.after) && !this.waiting(def.after)) return;
    this.queue.push({ id, target: target || def.target || null, screen: Screens.current });
    if (!this.open) setTimeout(() => this.next(), 350);
  },
  next() {
    if (this.open) return;
    // na ordem do tutorial (a ordem de TIPS), não na ordem em que foram pedidas
    this.queue.sort((a, b) => TIP_IDS.indexOf(a.id) - TIP_IDS.indexOf(b.id));
    const t = this.queue.shift();
    if (!t) return;
    // já vista, ou a pessoa mudou de tela antes de a dica abrir: fica para a próxima vez
    if (this.seen(t.id) || t.screen !== Screens.current) { this.next(); return; }
    this.show(t);
  },
  show(t) {
    const def = TIPS[t.id];
    const node = typeof t.target === 'string' ? document.querySelector(t.target) : t.target;
    const r = node && node.getBoundingClientRect ? node.getBoundingClientRect() : null;
    const visible = r && r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
    // pausa a luta enquanto a dica está aberta
    const wasPaused = typeof BattleView !== 'undefined' && BattleView.battle ? BattleView.paused : true;
    if (!wasPaused) BattleView.togglePause();
    const layer = el('div', { class: 'tip-layer' + (visible ? '' : ' dim') });
    if (visible) {
      const pad = 6;
      layer.appendChild(el('div', { class: 'tip-hole', style: { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' } }));
    }
    const close = (all) => {
      layer.remove();
      this.open = null;
      if (!wasPaused && BattleView.battle && BattleView.paused) BattleView.togglePause();
      if (!Game.s.tips) Game.s.tips = {};
      if (all) for (const id of TIP_IDS) Game.s.tips[id] = 1; else Game.s.tips[t.id] = 1;
      if (all) this.queue.length = 0;
      Net.cmd('tips.seen', all ? { all: true } : { id: t.id }).catch(() => { /* marca de novo na próxima vez */ });
      setTimeout(() => this.next(), 250);
    };
    const bubble = el('div', { class: 'tip-bubble', role: 'dialog', 'aria-label': def.title }, [
      el('b', { class: 'tip-title' }, def.title),
      el('p', null, def.text),
      el('div', { class: 'btn-row' }, [
        el('button', { class: 'btn small', onclick: () => close(true) }, 'Pular dicas'),
        el('button', { class: 'btn primary', onclick: () => close(false) }, 'Entendi'),
      ]),
    ]);
    layer.appendChild(bubble);
    document.body.appendChild(layer);
    // balão abaixo do destaque (ou acima, se não couber); sem destaque, perto da parte de baixo
    const bh = bubble.offsetHeight, vh = window.innerHeight;
    let top;
    if (visible) top = r.bottom + 14 + bh < vh - 8 ? r.bottom + 14 : Math.max(8, r.top - 14 - bh);
    else top = Math.max(8, vh - bh - (document.body.classList.contains('has-tabbar') ? 90 : 24));
    bubble.style.top = top + 'px';
    this.open = t;
  },
  // Configurações › Rever as dicas
  async reset() {
    await Game.cmd('tips.reset');
    UI.toast('As dicas vão aparecer de novo.', 'ok');
  },
};
