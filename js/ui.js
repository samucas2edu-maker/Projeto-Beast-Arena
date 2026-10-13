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
      else if (k === 'style' && typeof v === 'object') {
        // variáveis do CSS (--cor) só entram por setProperty
        for (const p in v) if (p.startsWith('--')) node.style.setProperty(p, v[p]); else node.style[p] = v[p];
      }
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else if (k === 'text') node.textContent = v;   // (sem opção de HTML: textos de jogadores nunca viram HTML)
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

// Ícones em pixel art (SVG nítido em qualquer tamanho).
// '#' usa a cor do texto (currentColor); outras letras usam a paleta do ícone.
const PIXEL_ICONS = {
  play: ['##.......', '####.....', '######...', '########.', '#########', '########.', '######...', '####.....', '##.......'],
  map: ['..#####..', '.#######.', '###...###', '###...###', '###...###', '.#######.', '..#####..', '...###...', '....#....'],
  team: ['..##.##..', '..##.##..', '#.......#', '##.....##', '##.###.##', '..#####..', '.#######.', '.#######.', '..##.##..'],
  shop: ['...###...', '....#....', '...#.#...', '..#...#..', '.#.....#.', '#########', '#########', '#########', '.#######.'],
  lab: ['##.....##', '.##...##.', '..#####..', '...#.#...', '....#....', '...#.#...', '..#####..', '.##...##.', '##.....##'],
  more: ['.........', '#########', '#########', '.........', '#########', '#########', '.........', '#########', '#########'],
  quest: ['.#######.', '#.......#', '.#.###.#.', '.#.....#.', '.#.###.#.', '.#.....#.', '.#.##..#.', '#.......#', '.#######.'],
  social: ['.##...##.', '####.####', '####.####', '.##...##.', '.........', '###...###', '####.####', '####.####', '####.####'],
  // v0.37: a Bolsa na barra de baixo e os ícones do Menu
  bag: ['..#####..', '.#.....#.', '#########', '##.....##', '###.#.###', '#########', '#########', '#########', '.#######.'],
  home: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.##...##.', '.##.#.##.', '.##.#.##.', '.#######.'],
  gift: ['.##...##.', '..#.#.#..', '#########', '#########', '....#....', '###.#.###', '###.#.###', '###.#.###', '#########'],
  sword: ['.......##', '......###', '.....###.', '....###..', '#..###...', '.####....', '..##.....', '.##.#....', '##...#...'],
  gear: ['...#.#...', '.#######.', '.##...##.', '##.....##', '##.....##', '##.....##', '.##...##.', '.#######.', '...#.#...'],
  help: ['..#####..', '.##...##.', '.......##', '.....###.', '....##...', '....##...', '.........', '....##...', '....##...'],
  person: ['...###...', '..#####..', '..#####..', '...###...', '.........', '.#######.', '#########', '#########', '#########'],
  key: ['..###....', '.#...#...', '.#...#...', '..###....', '...#.....', '...#.....', '...###...', '...#.....', '...##....'],
  // cadeado (v0.43: traço trancado) e cadeado aberto
  lock: ['..#####..', '.#.....#.', '.#.....#.', '#########', '#########', '####.####', '####.####', '#########', '#########'],
  unlock: ['..#####..', '.#.....#.', '.#.......', '#########', '#########', '####.####', '####.####', '#########', '#########'],
  door: ['.#######.', '.#.....#.', '.#.....#.', '.#.....#.', '.#...#.#.', '.#.....#.', '.#.....#.', '.#.....#.', '#########'],
  calendar: ['.#.....#.', '#########', '#########', '#.......#', '#.#.#.#.#', '#.......#', '#.#.#.#.#', '#.......#', '#########'],
  // v0.50: o balão do chat e o globo do Mundo (o canal com todos os jogadores)
  chat: ['.#######.', '#########', '#########', '##.#.#.##', '#########', '.#######.', '...##....', '..##.....', '.##......'],
  globe: ['..#####..', '.#.#.#.#.', '#..#.#..#', '#########', '#..#.#..#', '#########', '#..#.#..#', '.#.#.#.#.', '..#####..'],
  // v0.50: o brasão do Ranqueado (escudo com a coroa de pontas)
  crest: ['#.#.#.#.#', '#########', '##.....##', '##.###.##', '##.###.##', '.##.#.##.', '.##...##.', '..##.##..', '....#....'],
  install: ['....#....', '....#....', '....#....', '..#.#.#..', '...###...', '....#....', '.........', '#.......#', '#########'],
  // v0.45: a seta de voltar do cabeçalho das telas, o martelo (fabricar) e o troféu (conquistas) das abas internas
  craft: ['.#####...', '.######..', '.#####...', '...##....', '...##....', '...##....', '...##....', '...##....', '...##....'],
  trophy: ['#########', '#.#####.#', '#.#####.#', '.#######.', '..#####..', '...###...', '....#....', '...###...', '..#####..'],
  back: ['....#....', '...##....', '..###....', '.########', '#########', '.########', '..###....', '...##....', '....#....'],
  close: ['##.....##', '###...###', '.###.###.', '..#####..', '...###...', '..#####..', '.###.###.', '###...###', '##.....##'],
  // som ligado e desligado (o botão da música na tela inicial, v0.41)
  sound: ['...#.....', '..##...#.', '####.#..#', '####..#.#', '####..#.#', '####.#..#', '..##...#.', '...#.....', '.........'],
  mute: ['...#.....', '..##.....', '####.#..#', '####..##.', '####..##.', '####.#..#', '..##.....', '...#.....', '.........'],
  shield: ['#########', '#.......#', '#.......#', '#.......#', '.#.....#.', '.#.....#.', '..#...#..', '...#.#...', '....#....'],
  arena: ['.#######.', '#.......#', '#.##.##.#', '#.......#', '#.#####.#', '#.......#', '#.##.##.#', '#.......#', '.#######.'],
  // a Loja (v0.47): o selo redondo de oferta, com o "%" (no Menu e no cabeçalho da Loja; o Mercado fica com a sacola)
  offer: { pal: { o: '#7a1a3a', a: '#ff5d8f', w: '#ffffff' },
    rows: ['..ooooo..', '.oaaaaao.', 'oawaaawao', 'oaaaawaao', 'oaaawaaao', 'oaawaaaao', 'oawaaawao', '.oaaaaao.', '..ooooo..'] },
  coin: { pal: { o: '#8a5a10', a: '#ffcc4d', b: '#fff1a8' },
    rows: ['..oooo..', '.oaaaao.', 'oaabbaao', 'oaabbaao', 'oaabbaao', 'oaabbaao', '.oaaaao.', '..oooo..'] },
  potion: { pal: { o: '#cfe7ee', a: '#a78bfa', b: '#ffffff' },
    rows: ['...oo...', '...oo...', '..o..o..', '.o....o.', 'oaaaaaao', 'oaabaaao', 'oaaaaaao', '.oooooo.'] },
  crystal: { pal: { o: '#1d5f8a', a: '#5fd4ff', b: '#e8fbff' },
    rows: ['..oooo..', '.obbaao.', 'obbaaaao', 'oooooooo', '.oaaaao.', '..oaao..', '...oo...', '........'] },
  dna: { pal: { a: '#7ee07e', b: '#5fd4c4', c: '#cfe7ee', x: '#ffffff' },
    rows: ['a.....b', '.acccb.', '..a.b..', '...x...', '..b.a..', '.bccca.', 'b.....a'] },
  bolt: { pal: { o: '#8a5a00', a: '#ffd43b', b: '#fff3a6' },
    rows: ['....ooo.', '...obao.', '..obao..', '.obbbbo.', '.oooabo.', '...oao..', '..oao...', '..oo....'] },
  // estrela do nível das partes (cheia e vazia)
  star: { pal: { o: '#8a5a10', a: '#ffcc4d', b: '#fff1a8' },
    rows: ['...o...', '..obo..', 'oooaooo', 'oaaaaao', '.oaaao.', '.oaoao.', 'oo...oo'] },
  starOff: { pal: { o: '#4d6479', a: '#1c2b3a' },
    rows: ['...o...', '..oao..', 'oooaooo', 'oaaaaao', '.oaaao.', '.oaoao.', 'oo...oo'] },
  // atributos (painel de atributos da ficha e da docilização)
  st_hp: { pal: { o: '#7a1f2e', a: '#ff5a6e', b: '#ffd0d6' },
    rows: ['.oo...oo.', 'oaao.oaao', 'oabaoaaao', 'oaaaaaaao', 'oaaaaaaao', '.oaaaaao.', '..oaaao..', '...oao...', '....o....'] },
  st_regen: { pal: { o: '#0e5a53', a: '#3fc8b8', b: '#eafffb' },
    rows: ['....o....', '...oao...', '..oaaao..', '.oaabaao.', 'oaabbbaao', 'oaaabaaao', 'oaaaaaaao', '.oaaaaao.', '..ooooo..'] },
  st_size: { pal: { a: '#c9b3ff' },
    rows: ['....aaaaa', '.......aa', '......a.a', '.....a..a', 'a...a...a', 'a..a.....', 'a.a......', 'aa.......', 'aaaaa....'] },
  st_weight: { pal: { o: '#39434e', a: '#8d99a6', b: '#dfe6ee' },
    rows: ['...ooo...', '...o.o...', '..ooooo..', '..oaaao..', '.oabaaao.', '.oaaaaao.', 'oaaaaaaao', 'oaaaaaaao', 'ooooooooo'] },
  st_range: { pal: { o: '#d9e2ec', a: '#ff9b3d', b: '#ff4d4d' },
    rows: ['..ooooo..', '.o.....o.', 'o..aaa..o', 'o.a...a.o', 'o.a.b.a.o', 'o.a...a.o', 'o..aaa..o', '.o.....o.', '..ooooo..'] },
  st_evasion: { pal: { a: '#9fe0ff', b: '#e8f8ff' },
    rows: ['.........', '...aaaabb', '.........', 'aaaaabb..', '.........', '..aaaaabb', '.........', 'aaaabb...', '.........'] },
  st_growth: { pal: { o: '#2f6b2f', a: '#7ee07e' },
    rows: ['....o....', '...oao...', '..oaaao..', '.oaaaaao.', 'oooaaaooo', '...oao...', '...oao...', '...oao...', '...ooo...'] },
  st_str: { pal: { a: '#ffb45a', b: '#fff0d8', c: '#b0773a', h: '#7a4a24' },
    rows: ['.......ab', '......aba', '.....aba.', '....aba..', '.c.aba...', '..cba....', '..hcc....', '.h.......', 'h........'] },
  st_elem: { pal: { o: '#26324a', a: '#9fb4ff', b: '#ffffff' },
    rows: ['..ooooo..', '.oaaaaao.', 'oabbaaaao', 'oabaaaaao', 'oaaaaaaao', 'oaaaaaaao', 'oaaaaaaao', '.oaaaaao.', '..ooooo..'] },
  st_def: { pal: { o: '#7a5a10', a: '#f2c14e', b: '#fff1b8' },
    rows: ['ooooooooo', 'oaaaaaaao', 'oabbaaaao', 'oabaaaaao', 'oaaaaaaao', '.oaaaaao.', '.oaaaaao.', '..oaaao..', '...ooo...'] },
  st_edef: { pal: { o: '#1d4a7a', a: '#4f9cff', b: '#d8ecff' },
    rows: ['ooooooooo', 'oaaaaaaao', 'oaabbbaao', 'oabaaabao', 'oabaaabao', '.oabbbao.', '.oaaaaao.', '..oaaao..', '...ooo...'] },
  st_atkSpd: { pal: { a: '#ffd43b' },
    rows: ['.........', 'a...a....', 'aa..aa...', '.aa..aa..', '..aa..aa.', '.aa..aa..', 'aa..aa...', 'a...a....', '.........'] },
  st_castSpd: { pal: { o: '#d9e2ec', a: '#c08bff' },
    rows: ['ooooooooo', '.oaaaaao.', '..oaaao..', '...oao...', '....o....', '...o.o...', '..o.a.o..', '.o.aaa.o.', 'ooooooooo'] },
  st_crit: { pal: { a: '#ff4d4d' },
    rows: ['......a.a', '.....a.a.', '....a.a.a', '...a.a.a.', '..a.a.a..', '.a.a.a...', 'a.a.a....', '.a.a.....', 'a.a......'] },
  st_move: { pal: { o: '#5a3a1a', a: '#d08a4a', b: '#f3c89a' },
    rows: ['...ooo...', '...oao...', '...oao...', '...oao...', '...obaoo.', '..oaaaaao', '.oaaaaaao', '.ooooooo.', '.........'] },
};

// Consultas do layout de celular (as mesmas do CSS)
const MOBILE_QUERY = '(max-width: 820px), (max-height: 520px)';
// celular deitado: pouca altura e bem mais largo que alto (v0.50.1: "orientation: landscape" também valia para o celular
// em pé com o teclado aberto, que deixa a página mais larga que alta, e a barra de abas ficava espremida)
const MOBILE_LANDSCAPE_QUERY = '(max-height: 520px) and (min-aspect-ratio: 4/3)';

const UI = {
  screenEl: null,
  topbarEl: null,
  tabbarEl: null,
  _modals: [],

  init() {
    this.screenEl = document.getElementById('screen');
    this.topbarEl = document.getElementById('topbar');
    this.tabbarEl = document.getElementById('tabbar');
    this._mq = window.matchMedia ? window.matchMedia(MOBILE_QUERY) : null;
    this._mqLand = window.matchMedia ? window.matchMedia(MOBILE_LANDSCAPE_QUERY) : null;
    this._coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
    this.initBack();
    // v0.41 (pedido do dono do jogo): ao escolher uma opção numa tela que se redesenha (o Laboratório, ao tocar numa
    // parte), a tela "pulava" para cima ou para baixo. Guarda o que foi tocado e onde ele estava; o desenho seguinte da
    // mesma tela deixa essa mesma opção no mesmo lugar (setScreen)
    document.addEventListener('click', (e) => {
      const t = e.target && e.target.closest ? e.target.closest(this.ANCHOR_SEL) : null;
      if (!t || !this.screenEl.contains(t)) { this._anchor = null; return; }
      this._anchor = { sig: this.anchorSig(t), top: t.getBoundingClientRect().top, at: Date.now(), screen: typeof Screens !== 'undefined' ? Screens.current : null };
    }, true);
  },
  // o que conta como opção tocada e como reconhecê-la de novo depois do redesenho (sem os estados de seleção)
  ANCHOR_SEL: 'button, .part-opt, .mcard, .trait-opt, [data-anchor], .item-row, .sub-tabs .btn',
  anchorSig(t) {
    const cls = String(t.className || '').split(/\s+/).filter((c) => c && !/^(active|selected|chosen|current|on)$/.test(c)).sort().join('.');
    return t.tagName + '|' + cls + '|' + (t.getAttribute('data-anchor') || (t.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80));
  },
  // depois de redesenhar: a mesma opção volta para a mesma altura da tela (a mais perto de onde estava, se houver várias)
  restoreAnchor(y) {
    const a = this._anchor;
    this._anchor = null;
    if (!a || Date.now() - a.at > 2000 || (typeof Screens !== 'undefined' && a.screen !== Screens.current)) return null;
    let best = null, bestD = Infinity;
    for (const n of this.screenEl.querySelectorAll(this.ANCHOR_SEL)) {
      if (this.anchorSig(n) !== a.sig) continue;
      const top = n.getBoundingClientRect().top + (window.scrollY || 0);
      const d = Math.abs(top - (y + a.top));
      if (d < bestD) { bestD = d; best = top; }
    }
    return best == null ? null : Math.max(0, Math.round(best - a.top));
  },

  // layout de celular (tela estreita ou celular deitado)?
  isMobile() { return !!(this._mq && this._mq.matches); },
  // celular deitado (arena ao lado dos controles)?
  isMobileLandscape() { return !!(this._mqLand && this._mqLand.matches); },
  // tela de toque como entrada principal?
  isTouch() { return !!(this._coarse && this._coarse.matches); },

  setScreen(node, opts = {}) {
    if (typeof BattleView !== 'undefined' && !opts.keepBattle) BattleView.stop();
    const y = window.scrollY || 0;   // trocar o conteúdo encolhe a página e perderia a posição
    // v0.37: depois de uma ação (comprar, vender, mover um monstro da equipe...), a mesma tela redesenhada fica onde
    // estava, sem voltar ao topo (Game.act marca a tela em keepScrollOf)
    const k = this._keep;
    this._keep = null;
    const keep = !opts.battle && !opts.world && (opts.keepScroll || (k && typeof Screens !== 'undefined' && k.screen === Screens.current && Date.now() < k.until));
    this.closeAllModals();
    this.screenEl.innerHTML = '';
    this.screenEl.classList.toggle('full', !!opts.full);
    this.screenEl.appendChild(node);
    document.body.classList.toggle('in-battle', !!opts.battle);
    document.body.classList.toggle('in-world', !!opts.world);
    document.body.classList.toggle('in-title', !!opts.title);   // a tela inicial (v0.41): a cena cobre a tela toda
    if (!opts.world && typeof WorldView !== 'undefined') WorldView.unmount();
    document.body.classList.toggle('has-tabbar', !opts.battle && !!this.tabbarEl && !this.tabbarEl.classList.contains('hidden'));
    // mesma tela redesenhada: a opção tocada fica no mesmo lugar (v0.41); sem ela, a mesma altura de antes
    const ay = keep ? this.restoreAnchor(y) : null;
    if (!keep) this._anchor = null;
    const to = ay != null ? ay : keep ? y : 0;
    window.scrollTo(0, to);
    if (keep && to > 0) this.holdScroll(to);
    this.armBack();
  },
  // a tela que acabou de ser marcada por uma ação (Game.act): o próximo desenho dela mantém a rolagem
  keepScrollOf(screen) { this._keep = screen ? { screen, until: Date.now() + 6000 } : null; },
  // telas que carregam depois de aparecer ("Carregando..." e o conteúdo em seguida) crescem aos poucos: a rolagem volta
  // para a mesma altura assim que a página tiver altura para isso (por 2,5 s, ou até o jogador rolar por conta própria)
  holdScroll(y) {
    if (this._holdStop) this._holdStop();
    const until = Date.now() + 2500;
    const apply = () => {
      if (Date.now() > until) { stop(); return; }
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if ((window.scrollY || 0) < y - 2 && max >= y - 2) window.scrollTo(0, y);
    };
    const obs = typeof MutationObserver !== 'undefined' ? new MutationObserver(apply) : null;
    const stop = () => {
      if (obs) obs.disconnect();
      clearTimeout(timer);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('wheel', stop);
      if (this._holdStop === stop) this._holdStop = null;
    };
    const timer = setTimeout(stop, 2600);
    if (obs) obs.observe(this.screenEl, { childList: true, subtree: true });
    window.addEventListener('touchstart', stop, { passive: true });
    window.addEventListener('wheel', stop, { passive: true });
    this._holdStop = stop;
  },

  // esconde cabeçalho e barra de abas (tela inicial, escolha do monstro inicial)
  hideChrome() {
    this.topbarEl.classList.add('hidden');
    this.tabbarEl.classList.add('hidden');
    document.body.classList.remove('has-tabbar');
  },

  icon(name, size, palOver) {
    const def = PIXEL_ICONS[name];
    if (!def) return null;
    const rows = Array.isArray(def) ? def : def.rows;
    const pal = Object.assign({}, Array.isArray(def) ? {} : def.pal, palOver || null);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    const w = rows[0].length, h = rows.length;
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    if (size) { svg.setAttribute('width', String(size)); svg.setAttribute('height', String(Math.round(size * h / w))); }
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('class', 'px-icon');
    svg.setAttribute('aria-hidden', 'true');
    rows.forEach((row, y) => {
      // pixels vizinhos da mesma cor viram um retângulo só
      for (let x = 0; x < w;) {
        const ch = row[x];
        let n = 1;
        while (x + n < w && row[x + n] === ch) n++;
        if (ch !== '.') {
          const r = document.createElementNS(NS, 'rect');
          r.setAttribute('x', String(x)); r.setAttribute('y', String(y));
          r.setAttribute('width', String(n)); r.setAttribute('height', '1');
          r.setAttribute('fill', ch === '#' ? 'currentColor' : pal[ch] || 'currentColor');
          svg.appendChild(r);
        }
        x += n;
      }
    });
    return svg;
  },

  // ícone de um item (js/itemicons.js): ref = id do item, 'p:<poção>', 'cs:<oferta>', 'cos:<cosmético>',
  // 'job:<profissão>' ou moeda ('gold', 'crystals', 'dna', 'energy', 'xp', 'title'); size 16, 32 ou 48
  itemIcon(ref, size, opts) { return typeof ItemIcons !== 'undefined' ? ItemIcons.icon(ref, size, opts) : null; },
  // o que tem num prêmio ({ gold, crystals, dna, energy, potions, items, titles, cosmetics }), na ordem de sempre
  rewardParts(r) {
    if (!r) return [];
    const out = [];
    if (r.gold) out.push({ ref: 'gold', n: r.gold, name: 'ouro' });
    if (r.crystals) out.push({ ref: 'crystals', n: r.crystals, name: r.crystals > 1 ? 'cristais' : 'cristal' });
    if (r.dna) out.push({ ref: 'dna', n: r.dna, name: 'DNA' });
    if (r.energy) out.push({ ref: 'energy', n: r.energy, name: 'de energia' });
    if (r.xp) out.push({ ref: 'xp', n: r.xp, name: 'XP (cada monstro da equipe)' });
    for (const [id, n] of Object.entries(r.potions || {})) out.push({ ref: 'p:' + id, n, name: POTIONS[id] ? POTIONS[id].name : id, x: true });
    for (const [id, n] of Object.entries(r.items || {})) out.push({ ref: id, n, name: ITEMS[id] ? ITEMS[id].name : id, x: true });
    for (const t of r.titles || []) out.push({ ref: 'title', name: 'título "' + t + '"' });
    for (const c of r.cosmetics || []) out.push({ ref: 'cos:' + c, name: COSMETICS[c] ? COSMETICS[c].name : c });
    // (v0.51) monstros de presente da equipe, pelo correio
    for (const m of r.monsters || []) out.push({ ref: 'monster', name: m.name + ' (nível ' + m.level + ')' });
    return out;
  },
  // prêmio em fichinhas com ícone ("[ícone] 3x Elixir"); size 16 (no texto) ou 32
  rewardChips(r, size) {
    const parts = this.rewardParts(r);
    if (!parts.length) return null;
    return el('span', { class: 'rw-chips' + (size >= 32 ? ' big' : '') }, parts.map((p) => el('span', { class: 'rw-chip' }, [
      this.itemIcon(p.ref, size || 16),
      el('span', null, p.n != null ? (p.x ? p.n + 'x ' : '+' + fmtInt(p.n) + ' ') + p.name : p.name),
    ])));
  },

  // pontos do Passe de Temporada que uma vitória rendeu e onde o jogador está (toque: abre o passe)
  passGain(n, pass) {
    const where = pass ? (pass.tier >= pass.tiers ? ' · passe completo' : ' · nível ' + pass.tier + ' (' + pass.xp % pass.per + '/' + pass.per + ' para o ' + (pass.tier + 1) + ')') : '';
    return el('div', { class: 'rw-line small pass-gain' }, [this.itemIcon('pass', 16), 'Passe de Temporada: ', el('b', { class: 'gold-text' }, '+' + n + ' pontos'), where]);
  },

  // ---------- Botão "voltar" (Android / navegador) ----------
  // Uma entrada extra no histórico faz o "voltar" chegar aqui em vez de sair do jogo:
  // fecha a folha aberta, volta ao mapa ou (na tela principal) pede um segundo toque para sair.
  initBack() {
    this._guarded = false;
    if (!window.history || !history.pushState) return;
    window.addEventListener('popstate', () => this.onBack());
  },
  armBack() {
    if (this._guarded || !window.history || !history.pushState) return;
    try { history.pushState({ beastArena: 1 }, ''); this._guarded = true; } catch (e) { /* ignora */ }
  },
  onBack() {
    this._guarded = false;
    const top = this._modals[this._modals.length - 1];
    if (top) {
      if (top.closable) top.close();
      this.armBack();
      return;
    }
    if (typeof Screens !== 'undefined' && Screens.back && Screens.back()) { this.armBack(); return; }
    this.toast('Toque em voltar de novo para sair do jogo.');
  },

  // ---------- Modais (no celular viram folhas que sobem da borda) ----------
  modal(content, opts = {}) {
    const root = document.getElementById('modal-root');
    const closable = opts.closable !== false;
    const box = el('div', { class: 'modal' + (opts.narrow ? ' narrow' : '') + (opts.cls ? ' ' + opts.cls : ''), role: 'dialog', 'aria-modal': 'true' });
    const overlay = el('div', { class: 'overlay' + (opts.cls ? ' ' + opts.cls + '-overlay' : '') }, box);
    if (opts.title) {
      box.appendChild(el('div', { class: 'modal-head' }, [
        el('h2', null, opts.title),
        closable ? el('button', { class: 'btn small', onclick: () => close() }, 'Fechar') : null,
      ]));
    }
    box.appendChild(content);
    const entry = { closable, close: () => close() };
    const close = () => {
      if (!overlay.parentNode) return;
      overlay.remove();
      this._modals = this._modals.filter((m) => m !== entry);
      document.body.classList.toggle('has-modal', this._modals.length > 0);
      document.removeEventListener('keydown', onKey);
      if (opts.onClose) opts.onClose();
    };
    const onKey = (e) => { if (e.key === 'Escape' && closable) close(); };
    if (closable) {
      overlay.addEventListener('pointerdown', (e) => { if (e.target === overlay) close(); });
      document.addEventListener('keydown', onKey);
    }
    root.appendChild(overlay);
    this._modals.push(entry);
    document.body.classList.add('has-modal');
    this.armBack();
    // a dica aberta apontava para algo que esta janela cobre: ela espera a janela fechar (js/tips.js)
    if (typeof Tips !== 'undefined' && Tips.onModal) Tips.onModal();
    return { close, box };
  },

  closeAllModals() {
    // fechar pela função de cada um solta os atalhos de teclado e resolve confirmações pendentes
    for (const m of this._modals.slice()) m.close();
    this._modals = [];
    document.body.classList.remove('has-modal');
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

  toast(text, kind, ms = 2600) {
    const root = document.getElementById('toast-root');
    const t = el('div', { class: 'toast' + (kind ? ' ' + kind : ''), role: 'status' }, text);
    root.appendChild(t);
    while (root.childNodes.length > 3) root.removeChild(root.firstChild);
    setTimeout(() => t.remove(), ms);
  },

  // ---------- Componentes ----------
  // v0.37 (pedido do dono do jogo: telas com muito texto): o texto só aparece quando o jogador toca para ler.
  // fold(cabeça, corpo): a cabeça fica sempre à vista; tocar nela abre o corpo (montado só na primeira vez que abre:
  // função ou nós). opts: { open, cls }
  fold(head, body, opts = {}) {
    const d = el('details', { class: 'fold' + (opts.cls ? ' ' + opts.cls : '') });
    d.appendChild(el('summary', null, head));
    let built = false;
    const build = () => {
      if (built) return;
      built = true;
      const c = typeof body === 'function' ? body() : body;
      d.appendChild(el('div', { class: 'fold-body' }, c));
    };
    d.addEventListener('toggle', () => { if (d.open) build(); });
    if (opts.open) { d.open = true; build(); }
    return d;
  },
  // "?" pequeno ao lado de um título: tocar mostra (e esconde) a explicação logo abaixo do painel
  hint(text, label) {
    const p = el('p', { class: 'small muted hint-text hidden' }, text);
    const b = el('button', { type: 'button', class: 'hint-btn', 'aria-expanded': 'false', title: label || 'Como funciona', onclick: (ev) => {
      ev.stopPropagation();
      const open = p.classList.toggle('hidden') === false;
      b.setAttribute('aria-expanded', String(open));
      // o texto vai para logo depois da linha do título (o pai do botão)
      const row = b.closest('.panel-head') || b.parentNode;
      if (open && p.parentNode !== row.parentNode) row.parentNode.insertBefore(p, row.nextSibling);
    } }, '?');
    return b;
  },
  // Cabeçalho das telas (v0.45, pedido do dono do jogo: "interface bem mais bonita, intuitiva e polida, separando os
  // menus"): o ícone da tela, o título e, nas telas de dentro (loja, laboratório, configurações...), a seta de voltar
  // para a aba de onde ela veio (Screens.parentOf). As abas de baixo não têm seta: a barra leva a qualquer lugar.
  // opts: { icon, sub (linha embaixo do título), hint (o "?" com a explicação), back (false: sem seta; função: o que a
  // seta faz), right (nós à direita) }
  screenHead(title, opts = {}) {
    const S = typeof Screens !== 'undefined' ? Screens : null;
    const icon = opts.icon || (S && S.ICON_OF && S.ICON_OF[S.current]) || null;
    const back = opts.back === false ? null : typeof opts.back === 'function' ? opts.back : S && S.parentOf ? S.parentOf(S.current) : null;
    // abas no lugar do título, ao lado da seta (v0.50.1: Coliseu e Ranqueado, Screens.arenaHead): opts.tabs =
    // [[id, rótulo, ícone]], opts.tab = a de agora e opts.onTab(id); o título continua para quem lê a tela em voz alta
    const tabs = Array.isArray(opts.tabs) && opts.tabs.length ? el('div', { class: 'sh-tabs', role: 'tablist' }, opts.tabs.map(([id, label, ic]) => {
      const on = id === opts.tab;
      return el('button', { class: 'sh-tab' + (on ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': on ? 'true' : 'false', onclick: () => { if (!on) opts.onTab(id); } },
        [ic ? this.icon(ic, 16) : null, el('span', null, label)]);
    })) : null;
    return el('header', { class: 'screen-head' + (tabs ? ' with-tabs' : '') }, [
      back ? el('button', { class: 'sh-back', type: 'button', 'aria-label': 'Voltar', title: 'Voltar', onclick: back }, this.icon('back', 16)) : null,
      icon && !tabs ? el('span', { class: 'sh-ico', 'aria-hidden': 'true' }, this.icon(icon, 20)) : null,
      tabs ? el('h1', { class: 'sr-only' }, title) : null,
      tabs || el('div', { class: 'sh-text' }, [el('h1', null, title), opts.sub ? el('div', { class: 'sh-sub' }, opts.sub) : null]),
      opts.hint ? this.hint(opts.hint) : null,
      opts.right || null,
    ]);
  },
  // lista vazia: um ícone, uma frase e, se houver, o que fazer (v0.45)
  emptyState(icon, text, action) {
    return el('div', { class: 'empty-state' }, [icon ? el('span', { class: 'es-ico', 'aria-hidden': 'true' }, this.icon(icon, 28)) : null, el('p', null, text), action || null]);
  },
  // "Como funciona": a explicação de uma tela, fechada até o jogador tocar
  howTo(text, label) {
    return this.fold(el('span', { class: 'how-head' }, [el('span', { class: 'hint-btn as-text' }, '?'), ' ' + (label || 'Como funciona')]), () => el('p', { class: 'small muted' }, text), { cls: 'how' });
  },

  elementBadge(element) {
    return el('span', { class: 'el el-' + element }, ELEMENTS[element].name);
  },

  // de onde vem a função: as peças da build que mais puxam para ela (até 3)
  roleWhy(mon, role) {
    const out = [];
    const ab = mon.abilities || {};
    for (const slot of ['passive', 'special1', 'special2', 'basic']) {
      const r = BUILD_ROLE[ab[slot]];
      if (r && r[role] > 0) out.push([r[role] * (BUILD_SLOT_WEIGHT[slot] || 1), abilityName(ABILITIES[ab[slot]], mon.element)]);
    }
    (mon.traits || []).forEach((t, i) => { if (TRAITS[t] && TRAITS[t].roles.includes(role)) out.push([(i === 0 ? 0.8 : 0.4) / TRAITS[t].roles.length, TRAITS[t].name]); });
    return out.sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1]);
  },
  // esquiva: de onde vem (ou que não esquiva)
  dodgeLine(mon) {
    const src = dodgeSources(mon);
    return src.length
      ? el('div', { class: 'small', style: { marginBottom: '8px' } }, [el('b', { style: { color: '#9fe0ff' } }, 'Esquiva: '), src.join(', ') + '. Quanto mais rápido, mais esquiva (monstro lento quase não esquiva).'])
      : el('div', { class: 'small muted', style: { marginBottom: '8px' } }, 'Não esquiva: não tem biologia, traço nem habilidade de esquiva (ex.: Agilidade, Sexto Sentido, Covarde, Defensivo, Recuo Ágil, Passo Fantasma).');
  },

  // selo da função (sai da build)
  roleBadge(mon) {
    const r = monsterRole(mon);
    if (!r) return null;
    return el('span', { class: 'role', style: { color: ROLES[r].color, borderColor: ROLES[r].color }, title: ROLES[r].desc }, ROLES[r].name);
  },

  // Funções-chave (o que responde a cada prova dos chefes): selos que se tocam; o quadro explica a função e diz
  // quais raças a têm (cada raça tem poucas, então toda raça tem fraquezas)
  // onShow(k): avisa qual função foi tocada (tela que se redesenha sozinha guarda e mostra de novo com info.pick)
  keyInfoBox(onShow) {
    const info = el('div', { class: 'stp-info hidden', role: 'status' });
    info.chips = [];
    info.pick = (k) => { const c = info.chips.find((x) => x.dataset.k === k); if (c) info.show(k, c); };
    info.show = (k, chip) => {
      const K = KEY_FUNCTIONS[k];
      if (onShow) onShow(k);
      for (const c of info.chips) c.setAttribute('aria-pressed', c === chip ? 'true' : 'false');
      info.textContent = '';
      info.classList.remove('hidden');
      info.appendChild(el('b', null, K.name));
      info.appendChild(document.createTextNode(': ' + K.desc + '. Raças que têm: ' + familiesWithKey(k).map((f) => FAMILIES[f].plural).join(', ') + '.'));
    };
    return info;
  },
  keyChips(keys, info, off) {
    return el('span', { class: 'kf-row' }, keys.map((k) => {
      const K = KEY_FUNCTIONS[k];
      const b = el('button', { type: 'button', class: 'kf' + (off ? ' off' : ''), 'aria-pressed': 'false', 'data-k': k, style: off ? null : { color: K.color, borderColor: K.color },
        onclick: (ev) => { ev.stopPropagation(); if (info) info.show(k, b); } }, K.name);
      if (info) info.chips.push(b);
      return b;
    }));
  },
  // funções da raça (primária e secundária; o Humanoide é versátil); brief: só os nomes (o que fazem fica no title)
  raceFuncs(familyId, brief) {
    const fu = (FAMILIES[familyId] && FAMILIES[familyId].funcs) || [];
    const out = [];
    fu.forEach((x, i) => {
      const R = RACE_FUNCS[x];
      if (i) out.push(' · ');
      out.push(el('span', { class: 'rf' + (i ? ' sec' : ''), title: R.desc }, [el('b', null, R.name),
        brief ? null : el('span', { class: 'muted' }, ' (' + (fu.length > 1 ? (i ? 'secundária' : 'primária') + ': ' : '') + R.desc + ')')]));
    });
    return el('span', { class: 'race-funcs' }, out);
  },
  // ficha: funções, forças e fraquezas da raça e o que a build de agora leva
  keyBox(mon) {
    const fam = FAMILIES[mon.family];
    const info = this.keyInfoBox();
    const box = el('div', { class: 'small kf-box' });
    const mine = monsterKeys(mon);
    if (!mon.model) {
      box.appendChild(el('div', null, [el('b', null, 'Funções da raça (' + fam.plural + '): '), this.raceFuncs(mon.family)]));
      box.appendChild(el('div', null, [el('b', null, 'Forças contra os chefes: '), this.keyChips(fam.keys, info)]));
      box.appendChild(el('div', null, [el('b', null, 'Fraquezas: '), this.keyChips(familyWeaknesses(mon.family), info, true)]));
    }
    box.appendChild(el('div', null, [el('b', null, (mon.model ? 'Esta criatura leva' : 'Esta build leva') + ': '), mine.length ? this.keyChips(mine, info) : el('span', { class: 'muted' }, 'nenhuma')]));
    box.appendChild(info);
    return box;
  },

  // Sinergia de uma equipe: formação, ressonância, reações e ataques combinados possíveis
  synergyBox(mons) {
    const list = mons.filter(Boolean);
    const syn = teamSynergy(list);
    const box = el('div', { class: 'synergy small' });
    const line = (label, text, color) => box.appendChild(el('div', null, [el('b', { style: { color: color || null } }, label + ': '), text]));
    line('Funções', syn.roles.map((r) => ROLES[r].name).join(', ') || '—');
    const has = { tank: syn.roles.includes('tank'), support: syn.roles.includes('support'), dmg: syn.roles.some((r) => DAMAGE_ROLES.includes(r)) };
    const missing = [!has.tank && 'um Tanque', !has.support && 'um Suporte', !has.dmg && 'alguém de dano'].filter(Boolean);
    if (list.length < 2) line('Formação', 'lutando sozinho, sem formação.', '#8aa3b5');
    else if (syn.formation === 'full') line(FORMATION.full.name, FORMATION.full.desc.split(': ')[1], '#6dff8b');
    else if (syn.formation === 'partial') line(FORMATION.partial.name, '+' + Math.round(FORMATION.partial.dmg * 100) + '% de dano e -' + Math.round(FORMATION.partial.dmg * 100) + '% de dano recebido. Falta ' + missing.join(' e ') + ' para a Formação Completa (+' + Math.round(FORMATION.full.dmg * 100) + '%).', '#ffcc4d');
    else line('Formação', 'nenhuma. Tanque + Suporte + dano dão +18% de dano e -18% de dano recebido.', '#ff9f7a');
    for (const r of syn.resonance) line('Ressonância ' + RESONANCE[r.element].name, RESONANCE[r.element].desc + (r.trio ? ' (tripla: x1,75)' : ''), ELEMENTS[r.element].color);
    if (syn.reactions.length) line('Reações', syn.reactions.map((id) => REACTIONS.find((x) => x.id === id).name).join(', '), '#c08bff');
    if (syn.combos.length) line('Ataques Combinados', syn.combos.map((k) => COMBOS[k].name).join(', '), '#5fd4c4');
    return box;
  },

  // os 3 traços (v0.43): o natural (o jeito de lutar) e os de batalha em uso
  traitBadges(mon) {
    const box = el('div', { class: 'traits' });
    const role = monsterRole(mon);
    const t0 = (mon.traits || [])[0], tr = TRAITS[t0];
    if (tr) {
      const aff = hasAffinity(mon.traits, role);
      box.appendChild(el('span', { class: 'trait' + (aff ? ' aff' : ''), style: { color: tr.color }, title: traitText(t0) + (aff ? ' (Afinidade com a função: efeitos x1,5.)' : '') }, tr.name + (aff ? ' +' : '')));
    }
    for (const bt of mon.btraits || []) {
      const d = BATTLE_TRAITS[bt.id];
      if (d) box.appendChild(el('span', { class: 'trait btrait', style: { color: d.color }, title: this.btraitLabel(bt) + ': ' + d.desc }, d.name));
    }
    return box;
  },
  // nome do traço de batalha com o parceiro, nos vínculos
  btraitLabel(bt) {
    const d = BATTLE_TRAITS[bt.id];
    if (!d) return '';
    const partner = bt.partner && typeof Game !== 'undefined' ? Game.mon(bt.partner) : null;
    return d.name + (bt.partner ? ' (com ' + (partner ? partner.name : 'outro monstro') + ')' : '');
  },
  // o quanto falta para os traços de batalha que o monstro ainda não aprendeu
  traitGoals(mon) {
    const unit = { battles: 'lutas', kos: 'abates', healed: 'vezes a vida curada', tanked: 'vezes a vida em dano recebido', shielded: 'vezes a vida em escudos',
      interrupts: 'interrupções', ccTime: 's de controle', clutch: 'vitórias com pouca vida', bosses: 'chefes vencidos', packs: 'bandos vencidos', long: 'lutas longas',
      dodges: 'esquivas', reactions: 'reações' };
    const list = el('div', { class: 'trait-goals' });
    for (const g of deedProgress(mon)) {
      const d = BATTLE_TRAITS[g.id];
      list.appendChild(el('div', { class: 'trait-goal' + (g.done ? ' done' : '') }, [
        el('span', { class: 'trait', style: { color: d.color } }, d.name),
        el('span', { class: 'small muted' }, g.done ? 'aprendido' : g.have + '/' + g.need + ' ' + unit[d.goal.deed]),
        el('div', { class: 'bar xp' }, el('i', { style: { width: Math.round((g.done ? 1 : g.have / g.need) * 100) + '%' } })),
      ]));
    }
    return list;
  },
  // os 3 espaços de traço com o cadeado (v0.43): trancar e destrancar é de graça e vale em qualquer lugar (onLock)
  traitSlots(mon, opts = {}) {
    const box = el('div', { class: 'trait-slots' });
    const lockBtn = (slot, locked) => (opts.onLock ? el('button', { class: 'btn small trait-lock' + (locked ? ' on' : ''), title: locked ? 'Destrancar' : 'Trancar',
      'aria-label': locked ? 'Destrancar' : 'Trancar', onclick: () => opts.onLock(slot, !locked) }, [this.icon(locked ? 'lock' : 'unlock', 14)]) : (locked ? this.icon('lock', 14) : null));
    const row = (label, name, color, text, slot, locked) => el('div', { class: 'trait-slot' }, [
      el('div', { style: { flex: 1 } }, [el('div', { class: 'tiny muted' }, label), name ? this.fold(el('span', { class: 'trait', style: { color } }, name), () => el('p', { class: 'small' }, text)) : el('span', { class: 'small muted' }, 'vazio')]),
      slot != null ? lockBtn(slot, locked) : null,
    ]);
    const t0 = (mon.traits || [])[0], tr = TRAITS[t0];
    box.appendChild(row('Natural (o jeito de lutar)', tr ? tr.name : null, tr ? tr.color : null, tr ? traitText(t0) : '', tr ? 'n' : null, !!mon.natLock));
    for (let i = 0; i < BTRAIT_SLOTS; i++) {
      const bt = (mon.btraits || [])[i], d = bt && BATTLE_TRAITS[bt.id];
      box.appendChild(row('De batalha ' + (i + 1), d ? this.btraitLabel(bt) : null, d ? d.color : null, d ? battleTraitText(bt.id) : '', d ? i : null, !!(bt && bt.lock)));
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
    const f = MonsterSprites.still(mon, 'fr');
    const N = Math.floor(size / scale);
    const base = document.createElement('canvas');
    base.width = N; base.height = N;
    const b = base.getContext('2d');
    b.drawImage(Scenery.groundTile(N, N, 1 + (hashString(mon.name || '') % 24)), 0, 0);
    const gx = Math.round(N / 2), gy = N - Math.max(4, Math.round(N * 0.1));
    // a mancha da sombra nova (v0.49, js/shadows.js: os mesmos tons, escurecendo o chão) no retrato parado
    const rx = Math.max(5, (f.right - f.left) * 0.36);
    if (typeof Shadows !== 'undefined') Shadows.draw(b, Shadows.blob(rx), gx, gy);
    else { b.fillStyle = 'rgba(18,40,20,0.36)'; pxEllipse(b, gx, gy + 1, rx, 2.2); }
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
      class: 'mcard' + (mon.ko && !opts.ignoreKo ? ' ko' : '') + (opts.selected ? ' selected' : '') + (opts.locked ? ' locked' : ''),
      onclick: opts.onclick || (() => UI.monsterDetail(mon, opts.detailOpts || {})),
      title: opts.title || '',
    });
    const scale = mon.size > 1.25 ? 1.5 : 2;
    const sb = this.spriteBox(mon, scale);
    // (v0.46) a perfeição de selvagem e de inimigo só aparece depois de vencer a luta (hidePf: um "?" no lugar)
    const pb = opts.hidePf ? (mon.baseStats && !mon.boss ? el('span', { class: 'pf-badge pf-unknown', title: opts.pfBoss ? 'Perfeição: vença o chefe para ver' : 'Perfeição: vença a luta para ver', 'aria-label': 'Perfeição escondida até vencer a luta' }, '?') : null) : this.perfectionBadge(mon);
    if (pb) sb.appendChild(pb);
    card.appendChild(sb);
    const info = el('div', { class: 'info' }, [
      el('div', { class: 'name' }, [mon.name + ' ', el('span', { class: 'lv' }, 'Nv ' + mon.level)]),
      el('div', { class: 'sub' }, [this.elementBadge(mon.element), ' ' + fam.name, ' ', this.roleBadge(mon)]),
      opts.hideHp ? null : this.hpBar(mon.hpFrac, mon.ko),
      this.traitBadges(mon),
      opts.extra || null,
    ]);
    card.appendChild(info);
    return card;
  },

  // ---------- Trava das trocas (v0.46, tradeLevelMax em js/monster.js) ----------
  tradeRule(s) {
    const top = caughtTop(s), max = tradeLevelMax(s);
    return 'Trocas e Mercado: só monstros até o nível ' + max + ', ' + (TRADE_LEVEL_GAP - 1) + ' acima do seu maior monstro docilizado com poção (' + (top ? 'nível ' + top : 'nenhum ainda') + '). Quem recebe também precisa ter docilizado um monstro perto do nível dele; monstro que veio de troca ou do Mercado não conta.';
  },

  // a linha "Limite de troca: até o nível N" com o "?" que explica a trava
  tradeLimit(s) {
    return el('div', { class: 'trade-limit small' }, [el('span', null, 'Limite de troca: monstros até o nível ' + tradeLevelMax(s)), this.hint(this.tradeRule(s), 'A trava das trocas')]);
  },

  // ---------- Perfeição (v0.45, monsterPerfection em js/monster.js) ----------
  // o selo no canto do retrato (nota e %), em toda lista de monstros (equipe, reserva, bando vencido, inimigos, troca,
  // Mercado), e o quadro da ficha e da docilização (com cada atributo ao tocar)
  PERFECTION_TEXT: 'A perfeição é a média de quão perto do máximo da raça cada atributo deste monstro chega no nível 100 (sem DNA). Vem do nascimento (a base de cada atributo e o crescimento) e não muda com o nível nem no Laboratório: serve para decidir se vale docilizar ou guardar um monstro.',
  // as notas, cada uma com a faixa e a chance de nascer nela (v0.46)
  perfectionGradesText() {
    return PERFECTION_GRADES.map((g) => g.id + ' ' + (g.min === g.top ? g.min + '%' : g.min + ' a ' + g.top + '%') + ' (' + g.name.toLowerCase() + ', ' + g.rarity.split(' ')[0] + ')').join(' · ');
  },
  perfectionBadge(mon) {
    if (!mon || !mon.baseStats || mon.boss) return null;
    const p = monsterPerfection(mon);
    return el('span', { class: 'pf-badge' + (p.grade.id === 'SS' ? ' pf-ss' : ''), style: { '--pf': p.grade.color }, title: 'Perfeição ' + p.pct + '% · ' + p.grade.name, 'aria-label': 'Perfeição ' + p.pct + '%, nota ' + p.grade.id }, [el('b', null, p.grade.id), p.pct + '%']);
  },
  // a perfeição escondida (v0.46, pedido do dono do jogo): de selvagem ou inimigo, só depois de vencer a luta. De chefe
  // (v0.50, pedido do dono do jogo: "o jogador não deve saber antes de derrotar o boss qual é seu nível de perfeição nem
  // com itens nem por menus"): só no resultado da vitória, e nenhum item mostra
  perfectionHidden(boss, text) {
    return el('div', { class: 'pf-block pf-unknown' }, [el('div', { class: 'pf-head' }, [
      el('span', { class: 'pf-grade' }, '?'),
      el('div', { class: 'pf-main' }, [el('div', { class: 'pf-title' }, 'Perfeição escondida'), el('div', { class: 'pf-sub' }, text || (boss
        ? 'Vença o chefe para ver: a perfeição aparece no resultado da vitória (nenhum item mostra a de um chefe).'
        : 'Vença a luta para ver (o colar Visão do Outro Mundo e o Traje de Apoiador Oficial mostram no mapa).'))]),
    ])]);
  },
  perfectionBlock(mon) {
    if (!mon || !mon.baseStats) return null;
    const p = monsterPerfection(mon), fam = FAMILIES[mon.family];
    return el('div', { class: 'pf-block' + (p.grade.id === 'SS' ? ' pf-ss' : ''), style: { '--pf': p.grade.color } }, [
      el('div', { class: 'pf-head' }, [
        el('span', { class: 'pf-grade' }, p.grade.id),
        el('div', { class: 'pf-main' }, [el('div', { class: 'pf-title' }, 'Perfeição ' + p.pct + '%'), el('div', { class: 'pf-sub' }, p.grade.name + ': ' + p.grade.rarity)]),
      ]),
      el('div', { class: 'bar pf-bar' }, el('i', { style: { width: p.pct + '%' } })),
      this.fold(el('b', null, 'Atributos no nível 100'), () => [
        el('p', { class: 'small muted' }, this.PERFECTION_TEXT + ' Cada atributo entre o mínimo (0%) e o máximo (100%) que ' + fam.plural.toLowerCase() + ' podem ter no nível 100:'),
        el('div', { class: 'pf-stats' }, STAT_KEYS.map((k) => el('div', { class: 'pf-stat' }, [el('span', { class: 'pf-k' }, STAT_DEFS[k].short), el('span', { class: 'bar' }, el('i', { style: { width: Math.round(p.stats[k] * 100) + '%' } })), el('span', { class: 'pf-v' }, Math.round(p.stats[k] * 100) + '%')]))),
        el('p', { class: 'small muted' }, 'Notas: ' + this.perfectionGradesText() + '.'),
      ], { cls: 'detail-more pf-more' }),
    ]);
  },

  // Painel de atributos (como o painel de atributos dos MOBAs): ícone e número em duas colunas, os secundários
  // em cima e os principais embaixo. opts.ranges: embaixo de cada número, a faixa que a raça pode ter no nível do
  // monstro (sem DNA) e onde ele está nela. Tocar num atributo explica o que ele faz e mostra o valor em luta
  // (fighterPreview: a mesma conta do motor, com passiva, traços e tamanho).
  statPanel(mon, opts = {}) {
    const fam = FAMILIES[mon.family];
    const st = computeStats(mon);
    const pv = fighterPreview(mon);
    const rg = familyRanges(mon.family, mon.level);
    const n = (v, d) => (d ? v.toFixed(d) : String(Math.round(v))).replace('.', ',');
    const p1 = (v) => n(v * 100, 1), p0 = (v) => n(v * 100);
    const px = (v) => Math.round(v) + ' px';
    const spd = sizeSpeed(mon.size);
    const src = dodgeSources(mon);
    const E = ELEMENTS[mon.element];
    const lvTxt = ' em luta';
    // f: número (sem unidade); u: unidade; pre: antes do número; rg: faixa da raça; gene: reforço de DNA
    const S = {
      hp: { icon: 'st_hp', name: 'Vida', v: st.hp, f: n, rg: rg.hp, gene: 'hp',
        info: () => 'Vida máxima.' + (Math.round(pv.hp) !== Math.round(st.hp) ? ' ' + n(pv.hp) + lvTxt + ' (com a passiva e os traços).' : '') },
      enRegen: { icon: 'st_regen', name: 'Energia por segundo', v: st.enRegen, f: (v) => n(v, 1), u: '/s', rg: rg.enRegen, gene: 'enRegen',
        info: () => 'Energia que recupera por segundo: a barra vai de 0 a 100 e as especiais gastam energia. ' + n(pv.regen, 1) + '/s' + lvTxt + '.' },
      size: { icon: 'st_size', name: 'Tamanho', v: mon.size, f: (v) => n(v, 2), rg: rg.size,
        info: () => 'Escala do corpo (1,00 = normal): o corpo tem ' + px(pv.radius) + ' de raio. Maior causa e recebe mais críticos (+10% de crítico a cada 1,0 acima de 1), anda mais devagar (movimento ×' + n(spd, 2) + ') e alcança mais longe, porque golpes corpo a corpo e áreas em volta de si contam da borda do corpo. O peso vem daqui: peso da raça × tamanho² (±15%).' },
      weight: { icon: 'st_weight', name: 'Peso', v: mon.weight, f: (v) => n(v, 1), u: ' kg', rg: rg.weight,
        info: () => 'Quanto mais pesado, menos é empurrado e arremessado (× √(50 ÷ peso)): um empurrão que leva um alvo de 50 kg a ' + px(knockDistance(110, 15, 50)) + ' leva este monstro a ' + px(knockDistance(110, 15, pv.weight)) + '.' + (Math.abs(pv.weight - mon.weight) > 0.05 ? ' ' + n(pv.weight, 1) + ' kg' + lvTxt + ' (passiva).' : '') },
      range: { icon: 'st_range', name: 'Alcance do ataque básico', v: pv.basicRange, f: n, u: ' px', rg: null,
        info: () => (pv.basicShot ? 'Ataque básico à distância: mira a até ' + px(pv.basicRange) + ' (o tiro vai 30 px além).' : 'Ataque básico corpo a corpo: ' + px(pv.basicRange) + ' da borda do corpo (' + px(pv.basicRange + pv.radius) + ' do centro).') + ' Vem dos braços (a habilidade do ataque básico).' },
      evasion: { icon: 'st_evasion', name: 'Esquiva', v: pv.evasion, f: p0, u: '%', rg: null,
        info: () => src.length ? 'Chance de esquivar de ataques básicos: ' + p1(pv.evasion) + '%. Vem de ' + src.join(', ') + ', vezes a agilidade (a velocidade: ×' + n(pv.agility, 2) + ').'
          : 'Não esquiva: só esquiva quem tem fonte (passiva ágil, traço evasivo ou habilidade evasiva). Com fonte, a velocidade multiplica (agilidade ×' + n(pv.agility, 2) + ').' },
      growth: { icon: 'st_growth', name: 'Crescimento', v: mon.growthMult || 1, f: (v) => n(v, 2), pre: '×', rg: rg.growth,
        info: () => 'Quanto os atributos crescem a cada nível, comparado ao crescimento da raça. Sorteado ao nascer; não muda.' },
      docility: { icon: 'potion', name: 'Docilidade', v: mon.docility || 0, f: p0, u: '%', rg: rg.docility,
        info: () => 'Sorteada ao nascer. A chance de aceitar a docilização é a docilidade menos 0,2% por nível acima do 1 (agora ' + p1(docilityChance(mon)) + '%), vezes a diferença de nível com o seu monstro mais forte na luta e a eficácia da poção. ' + UI.TAME_RULE },
      str: { icon: 'st_str', name: 'Força', v: st.str, f: n, rg: rg.str, gene: 'str',
        info: () => 'Dano físico: poder × (0,5 + Força ÷ 30); com ' + n(st.str) + ', ×' + n(dmgMult(st.str), 2) + '. Também empurra e arremessa mais longe (× √(Força ÷ 15)).' },
      elem: { icon: 'st_elem', name: 'Elemento', v: st.elem, f: n, rg: rg.elem, gene: 'elem', pal: { o: E.dark, a: E.color, b: E.light },
        info: () => 'Dano elemental (' + E.name + '), curas e zonas: poder × (0,5 + Elemento ÷ 30); com ' + n(pv.elem) + ', ×' + n(dmgMult(pv.elem), 2) + '.' + (Math.abs(pv.elem - st.elem) > 0.05 ? ' ' + n(pv.elem) + lvTxt + ' (passiva).' : '') },
      def: { icon: 'st_def', name: 'Defesa', v: st.def, f: p1, u: '%', rg: rg.def, gene: 'def',
        info: () => 'Reduz o dano físico recebido: ' + p1(pv.def) + '%' + lvTxt + ' (no máximo 80%).' },
      edef: { icon: 'st_edef', name: 'Defesa elemental', v: st.edef, f: p1, u: '%', rg: rg.edef, gene: 'edef',
        info: () => 'Reduz o dano elemental recebido: ' + p1(pv.edef) + '%' + lvTxt + ' (no máximo 80%).' },
      atkSpd: { icon: 'st_atkSpd', name: 'Velocidade de ataque', v: st.atkSpd, f: (v) => n(v, 2), u: '/s', rg: rg.atkSpd, gene: 'atkSpd',
        info: () => 'Ataques básicos por segundo: ' + n(pv.atkSpd, 2) + lvTxt + ' (um a cada ' + n(1 / pv.atkSpd, 2) + ' s), com o ataque básico e a passiva.' },
      castSpd: { icon: 'st_castSpd', name: 'Velocidade de conjuração', v: st.castSpd, f: p1, u: '%', rg: rg.castSpd, gene: 'castSpd',
        info: () => 'Encurta a conjuração das especiais: tempo × (1 − ' + p1(pv.castSpd) + '%); uma de 0,6 s leva ' + n(0.6 * (1 - pv.castSpd), 2) + ' s. No máximo 60%.' },
      crit: { icon: 'st_crit', name: 'Criticidade', v: st.crit, f: p1, u: '%', rg: rg.crit, gene: 'crit',
        info: () => 'Chance de crítico (+25% de dano e o efeito de crítico da habilidade): ' + p1(pv.crit) + '%' + lvTxt + ' (o tamanho soma +10% a cada 1,0 acima de 1).' },
      moveSpd: { icon: 'st_move', name: 'Velocidade de movimento', v: st.moveSpd, f: n, rg: rg.moveSpd, gene: 'moveSpd',
        info: () => 'Em px por segundo: ' + n(pv.move) + ' px/s' + lvTxt + ' (tamanho ×' + n(spd, 2) + '). Mais rápido também esquiva melhor, se tiver fonte de esquiva.' },
    };
    const TOP = ['hp', 'enRegen', 'size', 'weight', 'range', 'evasion', 'growth', 'docility'];
    const BOTTOM = ['str', 'elem', 'def', 'edef', 'atkSpd', 'castSpd', 'crit', 'moveSpd'];
    const txt = (d, v) => (d.pre || '') + d.f(v) + (d.u || '');
    const info = el('div', { class: 'stp-info hidden', role: 'status' });
    const cells = {};
    const show = (k) => {
      const d = S[k];
      for (const c of Object.values(cells)) c.setAttribute('aria-pressed', 'false');
      cells[k].setAttribute('aria-pressed', 'true');
      info.textContent = '';
      info.classList.remove('hidden');
      const gl = d.gene ? geneLevel(mon, d.gene) : 0;
      const range = d.rg ? 'Faixa da raça (' + fam.plural + (STAT_DEFS[k] ? ', nível ' + mon.level : '') + '): ' + (d.pre || '') + d.f(d.rg.lo) + '–' + d.f(d.rg.hi) + (d.u || '') + (d.rg.cap != null ? ' · teto no nível ' + MAX_LEVEL + ': ' + d.f(d.rg.cap) + (d.u || '') : '') + '. ' : '';
      info.appendChild(el('b', null, d.name + ': ' + txt(d, d.v)));
      info.appendChild(document.createTextNode(' · ' + range + d.info() + (gl ? ' Reforço de DNA: +' + Math.round(GENE_STEP * gl * 100) + '% (' + gl + ' de ' + GENE_MAX + ').' : '')));
    };
    const cell = (k) => {
      const d = S[k];
      const gl = d.gene ? geneLevel(mon, d.gene) : 0;
      const kids = [this.icon(d.icon, 18, d.pal), el('span', { class: 'stp-v' }, [txt(d, d.v), gl ? el('span', { class: 'stp-dna' }, '+'.repeat(gl)) : null])];
      if (opts.ranges && d.rg) {
        const span = d.rg.hi - d.rg.lo;
        const frac = span > 1e-9 ? (d.v - d.rg.lo) / span : 1;
        kids.push(el('span', { class: 'stp-r' }, (d.pre || '') + d.f(d.rg.lo) + '–' + d.f(d.rg.hi) + (d.u || '')));
        kids.push(el('span', { class: 'stp-bar' + (frac > 1.001 ? ' over' : '') }, el('i', { style: { width: (clamp(frac, 0, 1) * 100).toFixed(0) + '%' } })));
      } else if (opts.ranges) kids.push(el('span', { class: 'stp-r' }, '—'));
      const c = el('button', { class: 'stp-c', type: 'button', 'aria-pressed': 'false', title: d.name, 'aria-label': d.name + ': ' + txt(d, d.v), onclick: () => show(k) }, kids);
      cells[k] = c;
      return c;
    };
    return el('div', { class: 'stp' }, [
      el('div', { class: 'stp-grid' }, TOP.map(cell)),
      el('div', { class: 'stp-sep' }),
      el('div', { class: 'stp-grid' }, BOTTOM.map(cell)),
      info,
      el('div', { class: 'stp-legend' }, (opts.ranges ? 'Embaixo de cada número: a faixa da raça (' + fam.plural + ') no nível ' + mon.level + ' e onde este monstro está nela. ' : '') + 'Toque num atributo para ver o que ele faz.'),
    ]);
  },

  // diferença de nível (LEVEL_GAP): o que um monstro causa e recebe contra um inimigo de outro nível ('' se igual)
  levelGapText(myLevel, enemyLevel) {
    const out = levelGapMult(myLevel, enemyLevel), inc = levelGapMult(enemyLevel, myLevel);
    if (out === 1) return '';
    const pc = (v) => (v >= 1 ? '+' : '−') + Math.round(Math.abs(v - 1) * 100) + '%';
    return 'causa ' + pc(out) + ' · recebe ' + pc(inc);
  },
  // fraco demais para enfrentar um inimigo deste nível? (teto das lutas, LEVEL_CAP)
  tooWeak(m, enemyLevel) { return (m.level || 1) + LEVEL_CAP < enemyLevel; },
  // XP pela diferença de nível (levelXpMult, a mesma conta do servidor): o quanto rende vencer estes inimigos com uma
  // equipe cujo monstro mais fraco tem nível teamMin (1 = inteira; pesada pela XP de cada inimigo, como no servidor)
  xpLevelMult(teamMin, enemies) {
    let raw = 0, got = 0;
    for (const e of enemies) { const x = xpForEnemy(e.level || 1); raw += x; got += x * levelXpMult(teamMin, e.level || 1); }
    return raw > 0 ? Math.round(got / raw * 100) / 100 : 1;
  },
  // o aviso (antes da luta) e a explicação (no resultado); '' quando a XP vem inteira
  xpLevelText(mult, teamMin, after) {
    if (mult >= 1) return '';
    if (mult <= 0) return (after ? 'Sem experiência: o inimigo estava ' : 'Esta vitória não dá experiência: o inimigo está ') + Math.round(1 / XP_LEVEL.below) + ' ou mais níveis abaixo do seu monstro mais fraco na luta (nível ' + teamMin + ').';
    return (after ? 'Experiência ' : 'Experiência desta vitória: ') + '−' + Math.round((1 - mult) * 100) + '% pela diferença de nível com o seu monstro mais fraco na luta (nível ' + teamMin + ').';
  },
  XP_LEVEL_RULE: 'Experiência pela diferença de nível (comparada ao seu monstro mais fraco na luta): cada nível que o inimigo estiver abaixo tira ' + Math.round(XP_LEVEL.below * 100) + '% (' + Math.round(1 / XP_LEVEL.below) + ' ou mais abaixo: nada); até ' + XP_LEVEL.freeAbove + ' acima vem inteira e, depois disso, cada nível tira ' + Math.round(XP_LEVEL.above * 100) + '%.',
  LEVEL_RULE: 'Diferença de nível: cada nível acima do alvo dá +10% de dano e cada nível abaixo, −5% (até 10 níveis). Cada monstro só enfrenta inimigos até ' + LEVEL_CAP + ' níveis acima dele.',
  // docilização pela diferença de nível (tameLevelMult, a mesma conta do servidor): o selvagem contra o monstro mais
  // forte de quem lutou
  tameLevelText(wildLevel, top) {
    const d = (wildLevel || 1) - (top || 1), k = '×' + fmtNum(tameLevelMult(wildLevel, top));
    if (d > 0) return d + (d === 1 ? ' nível acima' : ' níveis acima') + ' do seu monstro mais forte na luta (nível ' + top + '): ' + k + ', bem mais difícil';
    if (d === 0) return 'mesmo nível do seu monstro mais forte na luta: ' + k + ', mais fácil';
    return -d + (d === -1 ? ' nível abaixo' : ' níveis abaixo') + ' do seu monstro mais forte na luta (nível ' + top + '): ' + k + ', mais fácil';
  },
  TAME_RULE: 'Docilizar pela diferença de nível (comparada ao seu monstro mais forte na luta): no mesmo nível a chance vale ×' + fmtNum(TAME_LEVEL.same) + ' e cada nível abaixo soma ' + fmtNum(TAME_LEVEL.perBelow) + ' (até ×' + fmtNum(TAME_LEVEL.max) + '); cada nível acima a multiplica por ' + fmtNum(TAME_LEVEL.perAbove) + (TAME_LEVEL.perAbove === 0.5 ? ' (corta pela metade)' : '') + '.',
  // nível máximo de docilização (v0.36): acima dele o monstro vem nesse nível, com os atributos dele
  CAPTURE_RULE: 'Docilizado, nenhum monstro passa do nível ' + CAPTURE_MAX_LEVEL + ': quem estiver acima vem no ' + CAPTURE_MAX_LEVEL + ', com os atributos do ' + CAPTURE_MAX_LEVEL + ' (dali para cima, só com experiência).',
  // XP dividida entre quem lutou (xpShare): o texto sai da conta do jogo
  XP_SPLIT_TEXT: 'sozinho, o monstro leva toda a experiência; com 2, cada um leva ' + Math.round(xpShare(100, 2)) + '%; com 3, ' + Math.round(xpShare(100, 3)) + '%',
  // bônus de XP de quem paga (PAID_XP): b = o que o servidor aplicou numa vitória ({ pass, sub }) ou, sem b,
  // o de agora (passe premium da temporada e assinatura em dia). Devolve as partes em texto ([] se nenhum).
  paidXpText(b) {
    if (!b) {
      const s = Game.s || {};
      b = paidXpParts(s, Date.now(), !!(s.seasonPass && s.seasonPass.premium));
    }
    const out = [];
    if (b.pass > 0) out.push('Passe premium +' + Math.round(b.pass * 100) + '%');
    if (b.sub > 0) out.push('Assinatura +' + Math.round(b.sub * 100) + '%');
    return out;
  },

  // estrelas do nível de uma parte (1 a 5)
  stars(lv, size = 12) {
    const out = [];
    for (let i = 0; i < PART_LV_MAX; i++) out.push(this.icon(i < lv ? 'star' : 'starOff', size));
    return el('span', { class: 'stars', title: lv + ' de ' + PART_LV_MAX + ' estrelas', 'aria-label': lv + ' de ' + PART_LV_MAX + ' estrelas' }, out);
  },

  // "+4 / 4,3 / 4,6 / 4,8 / 5%": um número por estrela (o da estrela atual em destaque); o prefixo e a unidade
  // aparecem uma vez só, antes do primeiro e depois do último
  starVals(vals, cur, pre, unit) {
    const out = pre ? [pre] : [];
    if (vals.length === 1) return out.concat(el('b', null, vals[0] + (unit || '')));
    vals.forEach((v, i) => {
      if (i) out.push(el('span', { class: 'abx-sep' }, ' / '));
      out.push(el(i === cur ? 'b' : 'span', { class: i === cur ? 'abx-cur' : 'abx-oth' }, v));
    });
    if (unit) out.push(unit);
    return out;
  },

  // Ficha da habilidade (estilo das fichas de MOBA): cabeçalho com custo, conjuração e alcance; texto com as
  // palavras-chave destacadas; coluna de valores por estrela da parte (1★ a 5★, a atual em destaque) com o
  // escalonamento pela Força ou pelo Elemento. opts: { lv (estrela da parte), stats (atributos atuais) }
  abilityBlock(ab, slotLabel, element, partLabel, opts = {}) {
    const d = abilityDetail(ab, { element, lv: opts.lv != null ? opts.lv : ab.lv || 1, stats: opts.stats || null });
    const cur = d.lv - 1;
    const leveled = (vals, pre, unit) => this.starVals(vals, cur, pre, unit);
    const head = el('div', { class: 'abx-head' }, [
      el('div', { class: 'abx-title' }, [
        el('span', { class: 'abx-name' }, d.name),
        opts.showStars !== false ? this.stars(d.lv) : null,
        el('span', { class: 'abx-slot' }, slotLabel + (partLabel ? ' · ' + partLabel : '')),
        // ver a habilidade em ação (js/abdemo.js): o próprio monstro usando, antes de escolher ou comprar
        opts.demo !== false && typeof AbilityDemo !== 'undefined' ? el('button', { class: 'btn small abx-play', title: 'Ver ' + d.name + ' em ação',
          onclick: () => this.abilityDemoModal(ab, { mon: opts.mon || null, el: element, star: d.lv }) }, [this.icon('play', 10), ' Ver em ação']) : null,
      ]),
      el('div', { class: 'abx-meta' }, d.head.map((h) => el('span', { class: h.wide ? 'abx-wide' : null }, [el('i', null, h.k + ': '), ...(h.vals ? leveled(h.vals, h.pre, h.unit) : [h.v]),
        h.now ? el('span', { class: 'abx-hnow' }, ' (' + h.now + ')') : null]))),
    ]);
    const text = el('div', { class: 'abx-text' }, [
      el('p', null, d.text.map((s) => (s.kw ? el('b', { class: 'abx-kw', style: { color: s.c } }, s.t) : s.t))),
      d.crit ? el('p', { class: 'abx-crit' }, 'No crítico: ' + d.crit) : null,
      d.elemNote ? el('p', { class: 'abx-note' }, 'Dano elemental: usa o elemento do monstro, deixa a marca dele no alvo (Água: Molhado · Eletricidade: Eletrizado · Terra: Enlameado) e pode causar reações.') : null,
      d.scaling === 'nenhum' ? el('p', { class: 'abx-note' }, 'Não escala com Força nem com Elemento: cresce com as estrelas da parte (duração dos efeitos e energia). Boa escolha para raças de pouca Força e pouco Elemento.') : null,
    ]);
    const hasLv = d.rows.some((r) => r.vals && r.vals.length > 1) || d.head.some((h) => h.vals);
    const vals = d.rows.length ? el('div', { class: 'abx-vals' }, [
      hasLv ? el('div', { class: 'abx-legend' }, 'Valores por estrela da parte: 1★ / 2★ / 3★ / 4★ / 5★ (atual: ' + d.lv + '★)') : null,
      ...d.rows.map((r) => el('div', { class: 'abx-row' }, [
        el('div', { class: 'abx-k', style: r.c ? { color: r.c } : null }, r.k + ':'),
        el('div', { class: 'abx-v' }, r.vals ? [
          ...leveled(r.vals, r.pre, r.unit),
          r.scale ? el('span', { class: 'abx-sc' }, [' (+', ...leveled(r.scale.vals, null, '%'), ' da ' + r.scale.stat + ')']) : null,
        ] : [r.v]),
        r.now ? el('div', { class: 'abx-now' }, '≈ ' + r.now + ' com ' + r.scale.stat + ' ' + r.nowStat + ' (antes da defesa do alvo)') : null,
        r.nowText ? el('div', { class: 'abx-now' }, r.nowText) : null,
        r.note ? el('div', { class: 'abx-now' }, r.note) : null,
      ])),
    ]) : null;
    return el('div', { class: 'abx' }, [head, el('div', { class: 'abx-body' }, [text, vals])]);
  },

  // Demonstração da habilidade (js/abdemo.js): o monstro (o.mon; sem ele, um da raça) usando a habilidade numa
  // mini-luta contra alvos de treino, com o desenho da luta. Só na tela: nada vai para o servidor. o: { mon, el, star }
  abilityDemo(ab, o = {}) {
    const base = ABILITIES[ab.id] || ab;
    const elem = o.el || (o.mon && o.mon.element) || null;
    const star = o.star || 1;
    const host = el('div', { class: 'abdemo-stage' });
    const demo = AbilityDemo.mount(host, ab.id, { mon: o.mon || null, el: elem, star });
    let crit = false;
    const critBtn = el('button', { class: 'btn small', 'aria-pressed': 'false', title: 'Mostrar o golpe crítico',
      onclick: () => { crit = !crit; critBtn.setAttribute('aria-pressed', String(crit)); critBtn.textContent = crit ? 'Crítico: sim' : 'Crítico: não'; demo.set({ crit }); } }, 'Crítico: não');
    const who = o.mon ? o.mon.name : 'Um monstro da raça';
    const lines = [who + ' usando ' + abilityName(base, elem) + ' (' + star + (star > 1 ? ' estrelas' : ' estrela') + (elem && ELEMENTS[elem] ? ', ' + ELEMENTS[elem].name : '') + ') contra alvos de treino.'];
    if (base.slot === 'passive') lines.push('Passiva: troca de golpes; o efeito aparece no corpo ou no golpe.');
    return el('div', { class: 'abdemo' }, [host,
      el('p', { class: 'tiny muted abdemo-cap' }, lines.join(' ')),
      el('div', { class: 'btn-row abdemo-bar' }, [el('button', { class: 'btn small', onclick: () => demo.replay() }, 'Repetir'), base.slot !== 'passive' ? critBtn : null]),
    ]);
  },
  abilityDemoModal(ab, o = {}) {
    const elem = o.el || (o.mon && o.mon.element) || null;
    this.modal(this.abilityDemo(ab, o), { title: abilityName(ABILITIES[ab.id] || ab, elem) + ' em ação', narrow: true });
  },

  // Ficha da parte especial: o elemento e o que as estrelas dela dão
  elementPartBlock(mon, partLabel) {
    const d = elementPartDetail(mon);
    const E = ELEMENTS[mon.element];
    const cur = d.lv - 1;
    return el('div', { class: 'abx' }, [
      el('div', { class: 'abx-head' }, el('div', { class: 'abx-title' }, [
        el('span', { class: 'abx-name', style: { color: E.color } }, E.name), this.stars(d.lv), el('span', { class: 'abx-slot' }, 'PARTE ESPECIAL' + (partLabel ? ' · ' + partLabel : '')),
      ])),
      el('div', { class: 'abx-body' }, [
        el('div', { class: 'abx-text' }, el('p', null, ['Define o elemento do monstro: as habilidades elementais usam ', el('b', { class: 'abx-kw', style: { color: E.color } }, E.name),
          '. Cada estrela deixa as marcas elementais que ele aplica mais longas e os efeitos das reações que ele causa mais fortes (durações e energia; o dano dobrado das reações não muda).'])),
        el('div', { class: 'abx-vals' }, [el('div', { class: 'abx-legend' }, 'Valores por estrela da parte: 1★ / 2★ / 3★ / 4★ / 5★ (atual: ' + d.lv + '★)'),
          ...d.rows.map((r) => el('div', { class: 'abx-row' }, [el('div', { class: 'abx-k', style: { color: r.c } }, r.k + ':'),
            el('div', { class: 'abx-v' }, this.starVals(r.vals, cur, r.pre, r.unit))]))]),
      ]),
    ]);
  },

  // atributos do monstro para os valores "neste monstro" das fichas de habilidade (a mesma conta do motor)
  abilityStats(mon) {
    const pv = fighterPreview(mon);
    return { str: pv.str, elem: pv.elem, castSpd: pv.castSpd, atkSpd: pv.atkSpdNoBasic, size: mon.size, rangeMult: pv.rangeMult };
  },

  // v0.37: cada habilidade numa linha (categoria, nome, estrelas e o tipo); tocar abre a ficha completa
  abilityRow(ab, slotLabel, element, partLabel, opts = {}) {
    const cat = typeof abilityCat === 'function' ? AB_CATS[abilityCat(ab)] : null;
    const lv = opts.lv != null ? opts.lv : 1;
    const head = [el('span', { class: 'ab-cat', style: { background: cat ? cat.color : '#ffffff' } }), el('span', { class: 'ab-name' }, abilityName(ab, element)),
      opts.showStars !== false ? this.stars(lv, 10) : null, el('span', { class: 'ab-slot' }, slotLabel)];
    return this.fold(head, () => this.abilityBlock(ab, slotLabel, element, partLabel, opts), { cls: 'ab-row', open: !!opts.open });
  },
  elementPartRow(mon, partLabel) {
    const E = ELEMENTS[mon.element];
    const head = [el('span', { class: 'ab-cat', style: { background: E.color } }), el('span', { class: 'ab-name', style: { color: E.color } }, E.name), this.stars(partLv(mon, 'special'), 10), el('span', { class: 'ab-slot' }, 'ELEMENTO')];
    return this.fold(head, () => this.elementPartBlock(mon, partLabel), { cls: 'ab-row' });
  },
  // o: { noStats } (v0.50, o monstro do oponente no Ranqueado, sem os atributos de nascença): as fichas sem os valores
  // "neste monstro" e a demonstração com um monstro de treino
  abilityList(mon, o = {}) {
    const ab = monsterAbilities(mon);
    const stats = o.noStats ? null : this.abilityStats(mon), who = o.noStats ? null : mon;
    return el('div', { class: 'ab-list compact' }, [
      this.abilityRow(ab.basic, 'BÁSICO', mon.element, partName(mon, 'arms'), { lv: partLv(mon, 'arms'), stats, mon: who }),
      this.abilityRow(ab.passive, 'PASSIVA', mon.element, partName(mon, 'body'), { lv: partLv(mon, 'body'), stats, mon: who }),
      this.abilityRow(ab.special1, 'ESPECIAL', mon.element, partName(mon, 'head'), { lv: partLv(mon, 'head'), stats, mon: who }),
      this.abilityRow(ab.special2, 'ESPECIAL', mon.element, partName(mon, 'legs'), { lv: partLv(mon, 'legs'), stats, mon: who }),
      this.elementPartRow(mon, partName(mon, 'special')),
    ]);
  },
  // selos que se tocam para ler: items = [{ label, color, off, text (texto ou função) }]; o texto aparece embaixo
  chipRow(items) {
    const info = el('div', { class: 'chip-info hidden', role: 'status' });
    const chips = [];
    const row = el('div', { class: 'mini-chips' }, items.filter(Boolean).map((it) => {
      const b = el('button', { type: 'button', class: 'mini-chip' + (it.off ? ' off' : ''), 'aria-pressed': 'false', style: it.color ? { color: it.color, borderColor: it.color } : null,
        onclick: () => {
          const open = b.getAttribute('aria-pressed') !== 'true';
          for (const c of chips) c.setAttribute('aria-pressed', 'false');
          info.textContent = '';
          info.classList.toggle('hidden', !open);
          if (!open) return;
          b.setAttribute('aria-pressed', 'true');
          const t = typeof it.text === 'function' ? it.text() : it.text;
          if (Array.isArray(t)) for (const x of t) info.appendChild(typeof x === 'string' ? document.createTextNode(x) : x);
          else info.appendChild(typeof t === 'string' ? document.createTextNode(t) : t);
        } }, it.label);
      chips.push(b);
      return b;
    }));
    return el('div', null, [row, info]);
  },
  // resumo da ficha: função, esquiva, traços e vínculos em selos (o que cada um faz aparece ao tocar)
  summaryChips(mon, opts = {}) {
    const role = monsterRole(mon);
    const src = dodgeSources(mon);
    const items = [];
    if (role) items.push({ label: ROLES[role].name, color: ROLES[role].color,
      text: () => ['Função (sai da build): ' + ROLES[role].desc + ' Vem de: ' + this.roleWhy(mon, role).join(', ') + '. ',
        mon.model ? 'Criatura única: as habilidades não mudam, mas traços e reforços do Laboratório mexem na função.' : 'Troque habilidades, traços e reforços no Laboratório para mudar a função.'] });
    items.push(src.length ? { label: 'Esquiva', color: '#9fe0ff', text: 'Esquiva: ' + src.join(', ') + '. Quanto mais rápido, mais esquiva (monstro lento quase não esquiva).' }
      : { label: 'Sem esquiva', off: true, text: 'Não esquiva: não tem biologia, traço nem habilidade de esquiva (ex.: Agilidade, Sexto Sentido, Covarde, Defensivo, Recuo Ágil, Passo Fantasma).' });
    {
      const t0 = (mon.traits || [])[0], tr = TRAITS[t0];
      const aff = !!tr && hasAffinity(mon.traits, role);
      if (tr) items.push({ label: tr.name + (aff ? ' +' : ''), color: tr.color, text: () => [el('b', null, tr.name + ' (natural): '), tr.desc,
        aff ? ' Afinidade com ' + ROLES[role].name + ': efeitos x1,5.' : '', ' Jeito de lutar: ' + tr.brain] });
    }
    // traços de batalha (v0.43): aprendidos lutando
    for (const bt of mon.btraits || []) {
      const d = BATTLE_TRAITS[bt.id];
      if (d) items.push({ label: d.name, color: d.color, text: () => [el('b', null, this.btraitLabel(bt) + ': '), battleTraitText(bt.id) + (bt.lock ? ' (trancado)' : '')] });
    }
    // (v0.46) docilizado com poção pelo dono: é o que conta na trava das trocas
    if (opts.owned && mon.caught) items.push({ label: 'Docilizado por você', color: '#8fe3a8', text: () => 'Você docilizou este monstro com poção: o nível dele conta para o seu limite de troca. ' + this.tradeRule(Game.s) });
    if ((opts.bondProgress || []).length) items.push({ label: 'Vínculos', off: true, text: opts.bondProgress.map((b) => 'Lutou ' + b.count + 'x ao lado de ' + b.partnerName
      + (b.count < BOND_TUNING.battlesToBond ? ' (vínculo possível a partir de ' + BOND_TUNING.battlesToBond + ')' : ' (vínculo pode surgir a qualquer momento)')).join(' · ') });
    return this.chipRow(items);
  },

  // Ficha completa do monstro (v0.37, mais enxuta: as ações logo embaixo do retrato, um resumo em selos que se tocam,
  // os atributos e as habilidades em linhas que abrem ao tocar; funções-chave e biologia também fechadas)
  monsterDetail(mon, opts = {}) {
    const fam = FAMILIES[mon.family];
    const rar = RARITY[fam.rarity];
    const left = el('div', { class: 'left' });
    const big = el('div', { class: 'sprite-big' });
    big.appendChild(this.portrait(mon, mon.size > 1.3 ? 3 : 4, 196));
    left.appendChild(big);
    left.appendChild(el('div', { class: 'tiny' }, speciesName(mon)));
    left.appendChild(el('div', { class: 'tiny', style: { color: rar.color } }, rar.name));
    if (mon.origin) left.appendChild(el('div', { class: 'tiny gold-text' }, (mon.model ? 'Criatura única · ' : mon.origin.type === 'global' ? 'Único · ' : '') + (mon.origin.type === 'global' ? 'Boss Global docilizado' : 'Soberano docilizado')));
    // (v0.47.1) dado pelo "Liberar tudo" da administração: não se troca nem vai ao Mercado
    if (mon.admin) left.appendChild(el('div', { class: 'tiny gold-text' }, 'Conta de teste da administração'));
    // (v0.51) presente da equipe pelo correio: preso à conta
    if (mon.gift) left.appendChild(el('div', { class: 'tiny gold-text' }, 'Presente da equipe · preso à conta'));
    left.appendChild(this.elementBadge(mon.element));
    if (opts.showDocility) left.appendChild(el('div', { class: 'small' }, 'Docilidade: ' + fmtPct(docilityChance(mon))));
    const xpNeed = xpToNext(mon.level);
    left.appendChild(el('div', { style: { width: '100%' } }, [
      el('div', { class: 'small' }, 'Nível ' + mon.level + (mon.level < MAX_LEVEL ? ' · XP ' + mon.xp + '/' + xpNeed : ' (máximo)')),
      el('div', { class: 'bar xp' }, el('i', { style: { width: (mon.level < MAX_LEVEL ? clamp(mon.xp / xpNeed, 0, 1) * 100 : 100) + '%' } })),
    ]));
    if (!mon.boss) left.appendChild(opts.hidePf ? this.perfectionHidden(opts.pfBoss, opts.pfText) : this.perfectionBlock(mon));
    if (opts.owned) {
      left.appendChild(el('div', { style: { width: '100%' } }, [el('div', { class: 'small' }, mon.ko ? 'Nocauteado' : 'Vida ' + Math.round(mon.hpFrac * 100) + '%'), this.hpBar(mon.hpFrac, mon.ko)]));
      left.appendChild(el('div', { class: 'small muted' }, 'Batalhas: ' + (mon.battles || 0) + ' · Vitórias: ' + (mon.wins || 0)));
    }
    // as ações (colocar na equipe, trocar, renomear, libertar) logo à vista: antes ficavam no fim da ficha
    if (opts.actions && opts.actions.length) {
      left.appendChild(el('div', { class: 'btn-row detail-actions' }, opts.actions.map((a) =>
        el('button', { class: 'btn small ' + (a.cls || ''), onclick: () => { if (a.close !== false) m.close(); a.fn(); }, disabled: a.disabled || null }, a.label))));
    }
    const right = el('div', null);
    right.appendChild(this.summaryChips(mon, opts));
    // os 3 traços com o cadeado e as metas dos de batalha (v0.43)
    if (opts.owned && !mon.boss) {
      right.appendChild(el('h3', null, 'Traços'));
      right.appendChild(this.traitSlots(mon, { onLock: typeof Game !== 'undefined' ? (slot, lock) => Game.act(async () => {
        await Game.cmd('trait.lock', { id: mon.id, slot, lock });
        UI.toast(lock ? 'Traço trancado: não sai sozinho nem muda no Laboratório.' : 'Traço destrancado.', 'ok');
        m.close();
        this.monsterDetail(Game.mon(mon.id) || mon, opts);
      }) : null }));
      right.appendChild(this.fold(el('b', null, 'Metas dos traços de batalha'), () => [
        el('p', { class: 'small muted' }, 'Os traços de batalha se aprendem lutando: cada um tem uma meta. Aprendido, entra num espaço vazio ou no lugar do mais antigo destrancado (o trancado nunca sai sozinho). No Laboratório você escolhe qual usar.'),
        this.traitGoals(mon)], { cls: 'detail-more' }));
    }
    right.appendChild(el('h3', null, 'Atributos (nível ' + mon.level + ')'));
    // (a faixa da raça mostra onde cada atributo está: com a perfeição escondida, só os números). noStats (v0.50, o
    // monstro do oponente no Ranqueado): só a build, os atributos aparecem na luta
    right.appendChild(opts.noStats ? el('p', { class: 'small muted' }, opts.noStats) : this.statPanel(mon, { ranges: !opts.hidePf }));
    right.appendChild(el('h3', { style: { marginTop: '12px' } }, 'Habilidades'));
    right.appendChild(this.abilityList(mon, { noStats: !!opts.noStats }));
    right.appendChild(this.fold(el('b', null, 'Funções-chave contra chefes'), () => this.keyBox(mon), { cls: 'detail-more' }));
    right.appendChild(this.fold(el('b', null, 'Biologia'), () => [
      el('div', { class: 'small' }, PART_SLOTS.map((sl) => PART_SLOT_NAMES[sl] + ': ' + partName(mon, sl)).join(' · ')),
      el('div', { class: 'small muted', style: { marginTop: '4px' } }, fam.desc),
    ], { cls: 'detail-more' }));

    const body = el('div', null, [el('div', { class: 'detail' }, [left, right])]);
    const m = this.modal(body, { title: mon.name + '  ·  Nv ' + mon.level });
    return m;
  },

  logoCanvas(scale = 6) {
    // v0.41: o mesmo logotipo da tela inicial (js/titleart.js), parado
    if (typeof TitleArt !== 'undefined') {
      const lg = TitleArt.buildLogo(['BEAST ARENA']);
      const s = Math.max(1, Math.round(scale * 0.62));
      const c = el('canvas', { class: 'logo-canvas', role: 'img', 'aria-label': 'Beast Arena' });
      c.width = lg.w; c.height = lg.h;
      c.getContext('2d').drawImage(lg.c, 0, 0);
      c.style.width = lg.w * s + 'px'; c.style.height = lg.h * s + 'px';
      return c;
    }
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
