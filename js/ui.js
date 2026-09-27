'use strict';
// =============================================================
// Interface: helpers de DOM, modais, toasts e componentes
// reutilizáveis (cards e fichas de monstros).
// =============================================================

// Cria elementos: el('div', {class:'x', onclick: fn}, [filhos | texto])
function el(tag, attrs, children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else if (k === 'html') node.innerHTML = v;
      else if (k === 'text') node.textContent = v;
      else node.setAttribute(k, v === true ? '' : v);
    }
  }
  if (children != null) {
    const list = Array.isArray(children) ? children : [children];
    for (const c of list) {
      if (c == null || c === false) continue;
      node.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
  }
  return node;
}

const UI = {
  screenEl: null,
  topbarEl: null,

  init() {
    this.screenEl = document.getElementById('screen');
    this.topbarEl = document.getElementById('topbar');
  },

  setScreen(node, opts = {}) {
    if (typeof BattleView !== 'undefined' && !opts.keepBattle) BattleView.stop();
    this.closeAllModals();
    this.screenEl.innerHTML = '';
    this.screenEl.classList.toggle('full', !!opts.full);
    this.screenEl.appendChild(node);
    window.scrollTo(0, 0);
  },

  // ---------- Modais ----------
  modal(content, opts = {}) {
    const root = document.getElementById('modal-root');
    const box = el('div', { class: 'modal' + (opts.narrow ? ' narrow' : '') });
    const overlay = el('div', { class: 'overlay' }, box);
    if (opts.title) {
      box.appendChild(el('div', { class: 'modal-head' }, [
        el('h2', null, opts.title),
        opts.closable === false ? null : el('button', { class: 'btn small', onclick: () => close() }, 'Fechar'),
      ]));
    }
    box.appendChild(content);
    const close = () => {
      if (!overlay.parentNode) return;
      overlay.remove();
      document.removeEventListener('keydown', onKey);
      if (opts.onClose) opts.onClose();
    };
    const onKey = (e) => { if (e.key === 'Escape' && opts.closable !== false) close(); };
    if (opts.closable !== false) {
      overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
      document.addEventListener('keydown', onKey);
    }
    root.appendChild(overlay);
    return { close, box };
  },

  closeAllModals() {
    const root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
  },

  confirm(text, okLabel = 'Confirmar', danger = false) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => { if (done) return; done = true; m.close(); resolve(v); };
      const body = el('div', null, [
        el('p', null, text),
        el('div', { class: 'btn-row', style: { marginTop: '12px', justifyContent: 'flex-end' } }, [
          el('button', { class: 'btn', onclick: () => finish(false) }, 'Cancelar'),
          el('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => finish(true) }, okLabel),
        ]),
      ]);
      const m = this.modal(body, { title: 'Confirmar', narrow: true, onClose: () => { if (!done) { done = true; resolve(false); } } });
    });
  },

  prompt(text, value = '', maxLen = 14) {
    return new Promise((resolve) => {
      let done = false;
      const input = el('input', { type: 'text', value, maxlength: String(maxLen), style: { width: '100%' } });
      const finish = (v) => { if (done) return; done = true; m.close(); resolve(v); };
      const body = el('div', null, [
        el('p', null, text),
        input,
        el('div', { class: 'btn-row', style: { marginTop: '12px', justifyContent: 'flex-end' } }, [
          el('button', { class: 'btn', onclick: () => finish(null) }, 'Cancelar'),
          el('button', { class: 'btn primary', onclick: () => finish(input.value.trim() || null) }, 'OK'),
        ]),
      ]);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(input.value.trim() || null); });
      const m = this.modal(body, { title: 'Nome', narrow: true, onClose: () => { if (!done) { done = true; resolve(null); } } });
      setTimeout(() => { input.focus(); input.select(); }, 30);
    });
  },

  toast(text, kind) {
    const root = document.getElementById('toast-root');
    const t = el('div', { class: 'toast' + (kind ? ' ' + kind : '') }, text);
    root.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  },

  // ---------- Componentes ----------
  elementBadge(element) {
    return el('span', { class: 'el el-' + element }, ELEMENTS[element].name);
  },

  traitBadges(mon, bonds) {
    const box = el('div', { class: 'traits' });
    mon.traits.forEach((t, i) => {
      const tr = TRAITS[t];
      if (!tr) return;
      box.appendChild(el('span', { class: 'trait', style: { color: tr.color }, title: tr.desc }, tr.name + (i > 0 ? ' (2º)' : '')));
    });
    if (bonds) {
      for (const b of bonds) {
        const bt = BOND_TRAITS[b.type];
        box.appendChild(el('span', { class: 'trait', style: { color: bt.color }, title: bt.desc + ' Parceiro: ' + b.partnerName }, bt.name));
      }
    }
    return box;
  },

  hpBar(frac, ko) {
    const f = ko ? 0 : clamp(frac, 0, 1);
    return el('div', { class: 'bar hp' + (f < 0.25 ? ' low' : f < 0.5 ? ' mid' : '') }, el('i', { style: { width: (f * 100).toFixed(1) + '%' } }));
  },

  spriteBox(mon, scale = 2, cls = 'sprite-box') {
    const box = el('div', { class: cls });
    box.appendChild(this.portrait(mon, scale, cls === 'sprite-big' ? 196 : scale >= 1.5 ? 84 : 48));
    return box;
  },

  // Retrato: o monstro sobre um pedaço de chão no estilo das arenas (size = lado em px de tela)
  portrait(mon, scale, size) {
    const f = MonsterSprites.frame(mon, 'fr', 'idle');
    const N = Math.floor(size / scale);
    const base = document.createElement('canvas');
    base.width = N; base.height = N;
    const b = base.getContext('2d');
    b.drawImage(Scenery.groundTile(N, N, 1 + (hashString(mon.name || '') % 24)), 0, 0);
    const gx = Math.round(N / 2), gy = N - Math.max(4, Math.round(N * 0.1));
    b.fillStyle = 'rgba(18,40,20,0.36)';
    pxEllipse(b, gx, gy + 1, Math.max(5, (f.right - f.left) * 0.36), 2.2);
    b.drawImage(f.canvas, gx - f.ax, gy - f.ay);
    const c = document.createElement('canvas');
    c.width = N * scale; c.height = N * scale;
    c.className = 'sprite portrait';
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(base, 0, 0, N * scale, N * scale);
    return c;
  },

  monsterCard(mon, opts = {}) {
    const fam = FAMILIES[mon.family];
    const card = el('div', {
      class: 'mcard' + (mon.ko && !opts.ignoreKo ? ' ko' : '') + (opts.selected ? ' selected' : ''),
      onclick: opts.onclick || (() => UI.monsterDetail(mon, opts.detailOpts || {})),
      title: opts.title || '',
    });
    const scale = mon.size > 1.25 ? 1.5 : 2;
    card.appendChild(this.spriteBox(mon, scale));
    const info = el('div', { class: 'info' }, [
      el('div', { class: 'name' }, [mon.name + ' ', el('span', { class: 'lv' }, 'Nv ' + mon.level)]),
      el('div', { class: 'sub' }, [this.elementBadge(mon.element), ' ' + fam.name]),
      opts.hideHp ? null : this.hpBar(mon.hpFrac, mon.ko),
      this.traitBadges(mon, opts.bonds),
      opts.extra || null,
    ]);
    card.appendChild(info);
    return card;
  },

  statTable(mon) {
    const st = computeStats(mon);
    const t = el('table', { class: 'stat-table' });
    for (const k of STAT_KEYS) {
      const d = familyStatDef(mon.family, k);
      const v = st[k];
      const frac = clamp(v / d.cap, 0, 1);
      t.appendChild(el('tr', null, [
        el('td', { title: STAT_DEFS[k].name }, STAT_DEFS[k].name),
        el('td', { class: 'v' }, fmtStat(k, v)),
        el('td', null, el('div', { class: 'bar en' }, el('i', { style: { width: (frac * 100).toFixed(1) + '%', background: '#5fd4c4' } }))),
        el('td', { class: 'cap', title: 'Teto da família (' + FAMILIES[mon.family].plural + ') e ganho por nível' }, 'teto ' + fmtStat(k, d.cap)),
      ]));
    }
    t.appendChild(el('tr', null, [el('td', null, 'Tamanho'), el('td', { class: 'v' }, mon.size.toFixed(2) + 'x'), el('td', { colspan: '2', class: 'cap' }, 'maior = recebe e causa mais críticos')]));
    t.appendChild(el('tr', null, [el('td', null, 'Peso'), el('td', { class: 'v' }, mon.weight.toFixed(1) + ' kg'), el('td', { colspan: '2', class: 'cap' }, 'mais peso = difícil de empurrar/arremessar')]));
    return t;
  },

  abilityBlock(ab, slotLabel, element, partLabel) {
    const box = el('div', { class: 'ab' });
    box.appendChild(el('div', { class: 'ab-head' }, [
      el('span', { class: 'ab-name' }, abilityName(ab, element)),
      el('span', { class: 'ab-slot' }, slotLabel + (partLabel ? ' · ' + partLabel : '')),
    ]));
    if (ab.slot !== 'passive') box.appendChild(el('div', { class: 'ab-meta' }, abilitySummary(ab)));
    box.appendChild(el('div', { class: 'ab-desc' }, ab.desc));
    const ct = critText(ab);
    if (ct) box.appendChild(el('div', { class: 'ab-crit' }, 'Crítico: ' + (ab.dmg && ab.power > 0 ? '+25% de dano e ' : '') + ct + '.'));
    return box;
  },

  abilityList(mon) {
    const ab = monsterAbilities(mon);
    return el('div', { class: 'ab-list' }, [
      this.abilityBlock(ab.basic, 'ATAQUE BÁSICO', mon.element, partName(mon, 'arms')),
      this.abilityBlock(ab.passive, 'PASSIVA', mon.element, partName(mon, 'body')),
      this.abilityBlock(ab.special1, 'ESPECIAL', mon.element, partName(mon, 'head')),
      this.abilityBlock(ab.special2, 'ESPECIAL', mon.element, partName(mon, 'legs')),
    ]);
  },

  // Ficha completa do monstro
  monsterDetail(mon, opts = {}) {
    const fam = FAMILIES[mon.family];
    const rar = RARITY[fam.rarity];
    const left = el('div', { class: 'left' });
    const big = el('div', { class: 'sprite-big' });
    big.appendChild(this.portrait(mon, mon.size > 1.3 ? 3 : 4, 196));
    left.appendChild(big);
    left.appendChild(el('div', { class: 'tiny' }, speciesName(mon)));
    left.appendChild(el('div', { class: 'tiny', style: { color: rar.color } }, rar.name));
    left.appendChild(this.elementBadge(mon.element));
    if (opts.showDocility) left.appendChild(el('div', { class: 'small' }, 'Docilidade: ' + fmtPct(docilityChance(mon))));
    const xpNeed = xpToNext(mon.level);
    left.appendChild(el('div', { style: { width: '100%' } }, [
      el('div', { class: 'small' }, 'Nível ' + mon.level + (mon.level < MAX_LEVEL ? ' · XP ' + mon.xp + '/' + xpNeed : ' (máximo)')),
      el('div', { class: 'bar xp' }, el('i', { style: { width: (mon.level < MAX_LEVEL ? clamp(mon.xp / xpNeed, 0, 1) * 100 : 100) + '%' } })),
    ]));
    if (opts.owned) {
      left.appendChild(el('div', { style: { width: '100%' } }, [el('div', { class: 'small' }, mon.ko ? 'Nocauteado' : 'Vida ' + Math.round(mon.hpFrac * 100) + '%'), this.hpBar(mon.hpFrac, mon.ko)]));
      left.appendChild(el('div', { class: 'small muted' }, 'Batalhas: ' + (mon.battles || 0) + ' · Vitórias: ' + (mon.wins || 0)));
    }
    const right = el('div', null);
    right.appendChild(el('h3', null, 'Traços'));
    const traits = el('div', { style: { marginBottom: '8px' } });
    mon.traits.forEach((t) => {
      const tr = TRAITS[t];
      traits.appendChild(el('div', { class: 'small' }, [el('span', { class: 'trait', style: { color: tr.color } }, tr.name), ' ' + tr.desc]));
    });
    (opts.bonds || []).forEach((b) => {
      const bt = BOND_TRAITS[b.type];
      traits.appendChild(el('div', { class: 'small' }, [el('span', { class: 'trait', style: { color: bt.color } }, bt.name), ' com ' + b.partnerName + ': ' + bt.desc]));
    });
    (opts.bondProgress || []).forEach((b) => {
      traits.appendChild(el('div', { class: 'small muted' }, 'Lutou ' + b.count + 'x ao lado de ' + b.partnerName + (b.count < BOND_TUNING.battlesToBond ? ' (vínculo possível a partir de ' + BOND_TUNING.battlesToBond + ')' : ' (vínculo pode surgir a qualquer momento)')));
    });
    right.appendChild(traits);
    right.appendChild(el('h3', null, 'Atributos (nível ' + mon.level + ')'));
    right.appendChild(this.statTable(mon));
    right.appendChild(el('h3', { style: { marginTop: '12px' } }, 'Habilidades'));
    right.appendChild(this.abilityList(mon));
    right.appendChild(el('h3', { style: { marginTop: '12px' } }, 'Biologia'));
    right.appendChild(el('div', { class: 'small' }, PART_SLOTS.map((s) => PART_SLOT_NAMES[s] + ': ' + partName(mon, s)).join(' · ')));
    right.appendChild(el('div', { class: 'small muted', style: { marginTop: '4px' } }, fam.desc));

    const body = el('div', null, [el('div', { class: 'detail' }, [left, right])]);
    if (opts.actions && opts.actions.length) {
      body.appendChild(el('div', { class: 'btn-row', style: { marginTop: '12px', justifyContent: 'flex-end' } }, opts.actions.map((a) =>
        el('button', { class: 'btn ' + (a.cls || ''), onclick: () => { if (a.close !== false) m.close(); a.fn(); }, disabled: a.disabled || null }, a.label))));
    }
    const m = this.modal(body, { title: mon.name + '  ·  Nv ' + mon.level });
    return m;
  },

  logoCanvas(scale = 6) {
    const text = 'BEAST ARENA';
    const w = PixelFont.measure(text) + 4;
    const c = el('canvas', { class: 'logo-canvas' });
    c.width = w * scale; c.height = 14 * scale;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const tmp = document.createElement('canvas');
    tmp.width = w; tmp.height = 14;
    const t = tmp.getContext('2d');
    PixelFont.draw(t, text, 2, 4, '#3a2410', { shadow: null });
    PixelFont.draw(t, text, 1, 3, '#ffcc4d', { shadow: null });
    ctx.drawImage(tmp, 0, 0, w * scale, 14 * scale);
    return c;
  },
};
