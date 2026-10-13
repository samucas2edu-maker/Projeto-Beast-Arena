'use strict';
// =============================================================
// Tela do mundo: desenha o mapa (câmera seguindo o personagem),
// jogadores, NPCs e monstros, e trata o toque:
//  - joystick (ligado por padrão; o lugar é escolhido pelo jogador): anda na direção do dedo
//  - tocar no chão (com o joystick desligado): anda até lá (o servidor calcula o caminho)
//  - tocar num NPC: vai até ele e conversa
//  - tocar num monstro: vai até ele e começa o encontro
//  - tocar num jogador: cartão com o nome (e acenar)
//  - tocar num recurso das profissões: vai até ele e coleta (barra de progresso)
// Pixel art ampliada por número inteiro (nítida em qualquer tela).
// =============================================================

const WorldView = {
  root: null, canvas: null, ctx: null, hud: {},
  VW: 240, VH: 160, scale: 3,
  camX: 0, camY: 0, camInit: false,
  // câmera em frações de pixel (v0.46, pedido do dono do jogo: "ao andar na diagonal a tela está tremendo"): o canvas
  // tem K pixels por pixel do mundo e a câmera anda em passos de 1/K (camFX/camFY); o desenho usa a parte inteira
  // (camX/camY) e o quadro inteiro desliza a fração (subX/subY). O meu treinador e a fila dele ficam em frações de
  // pixel (scr), sempre no mesmo lugar da tela; antes, a câmera andava 1 pixel do mundo por vez (6 pixels do celular)
  // e, na diagonal, x e y andavam em quadros diferentes (zigue-zague)
  K: 1, camFX: 0, camFY: 0, subX: 0, subY: 0,
  K_MAX: 3,
  // posição na tela (px do mundo): em frações de 1/K (sub: o meu treinador e a fila dele) ou em pixels inteiros
  scr(v, sub) { return sub ? Math.round(v * this.K) / this.K : Math.round(v); },
  raf: 0, last: 0,
  marker: null,
  fx: [],
  lines: [],
  keys: new Set(),
  bubbles: new Map(),

  MON_VIEW: { se: 'fr', e: 'sr', ne: 'br', nw: 'bl', w: 'sl', sw: 'fl' },
  ICONS: {
    plus: ['..#..', '..#..', '#####', '..#..', '..#..'],
    coin: ['.###.', '##.##', '#.#.#', '##.##', '.###.'],
    flask: ['.###.', '..#..', '.#.#.', '#####', '.###.'],
    swords: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
    bang: ['.##.', '.##.', '.##.', '....', '.##.'],
    lock: ['.###.', '#...#', '#####', '##.##', '#####'],
    crown: ['#.#.#', '#####', '#####'],
    star: ['..#..', '.###.', '#####', '.###.', '..#..'],
    arena: ['#...#', '##.##', '.###.', '##.##', '#...#'],
    paw: ['.#.#.', '#...#', '.###.', '#####', '.###.'],
    // ferramentas das profissões (quem está coletando) e a bancada da Oficina
    miner: ['.###.', '#.#.#', '..#..', '..#..', '..#..'],
    lumberjack: ['##...', '###..', '.##..', '...#.', '....#'],
    farmer: ['##...', '.#...', '..#..', '...#.', '....#'],
    fisher: ['....#', '...#.', '..#.#', '.#..#', '#...#'],
    trapper: ['####.', '#....', '#....', '#....', '.....'],
    anvil: ['#####', '.###.', '..#..', '.###.', '#####'],
  },

  // ---------------- montar / desmontar ----------------
  mount() {
    this.unmount();
    const root = el('div', { class: 'world' });
    const canvas = el('canvas', { class: 'world-canvas', 'aria-label': 'Mapa do mundo' });
    root.appendChild(canvas);
    const hud = el('div', { class: 'world-hud' });
    this.hud = {
      mapName: el('div', { class: 'wh-map' }),
      // a missão acompanhada (a Caçada aos Soberanos abre o painel dela)
      quest: el('button', { class: 'wh-quest hidden', onclick: () => { const q = Game.trackedQuest(); if (q && q.daily) Screens.huntPanel(); else Screens.quests(); } }),
      party: el('button', { class: 'wh-party hidden', onclick: () => Screens.social('party') }),
      channel: el('button', { class: 'wh-chan', onclick: () => this.channelPicker(), title: 'Trocar de canal' }),
      net: el('span', { class: 'wh-net', title: 'Conexão' }),
      banner: el('div', { class: 'wh-banner hidden' }),
      chatlog: el('div', { class: 'wh-chatlog' }),
      bubbles: el('div', { class: 'wh-bubbles' }),
    };
    hud.appendChild(this.hud.bubbles);
    hud.appendChild(el('div', { class: 'wh-top' }, [
      el('div', { class: 'wh-left' }, [this.hud.mapName, this.hud.quest, this.hud.party]),
      el('div', { class: 'wh-right' }, [this.hud.channel, this.hud.net]),
    ]));
    // a Loja (v0.47, pedido do dono do jogo: "deixar a loja em um lugar mais chamativo" e "que essas ofertas
    // apareçam na tela do jogador e fiquem em um canto, para que ele apenas clique e seja levado para uma tela
    // mostrando os itens e dando a ele a opção de comprar"): o botão da Loja à direita, embaixo do canal, e as ofertas
    // do momento embaixo dele, uma de cada vez (as do servidor: store.products › featured)
    this.hud.shopBadge = el('i', { class: 'wh-badge hidden', title: 'Promoção na Loja' });
    this.hud.shopBtn = el('button', { class: 'wh-btn wh-shop-btn', 'aria-label': 'Loja: ofertas, passes e cristais', onclick: () => Screens.store() }, [
      el('span', { class: 'wh-shop-ico', 'aria-hidden': 'true' }, UI.itemIcon('pack:cristais_1500', 32, { bare: true })), el('span', { class: 'wh-shop-lbl' }, 'LOJA'), this.hud.shopBadge]);
    this.hud.offerBtn = el('button', { class: 'wh-offer hidden', onclick: () => this.offerTap() });
    hud.appendChild(el('div', { class: 'wh-side' }, [this.hud.shopBtn, this.hud.offerBtn]));
    hud.appendChild(this.hud.banner);
    // convidado (v0.40): lê o chat, mas só fala depois de vincular a conta Google (o servidor confere e a tela oferece o vínculo)
    const chatInput = el('input', { type: 'text', class: 'wh-input hidden', maxlength: '140', enterkeyhint: 'send', autocomplete: 'off',
      placeholder: Game.isGuest() ? 'Convidado: vincule sua conta Google para conversar' : 'Mensagem (/w nome: sussurro · /g: grupo · /r: responder)' });
    chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = chatInput.value.trim(); if (t) World.say(t); chatInput.value = ''; this.toggleChat(false); }
      else if (e.key === 'Escape') this.toggleChat(false);
    });
    this.hud.input = chatInput;
    // botão da montaria (v0.32.1): um toque monta, outro desce; fica ao lado do botão do menu
    this.hud.mountBtn = el('button', { class: 'wh-btn wh-mount-btn hidden', onclick: () => this.mountTap() });
    this.mountKey = null;
    this.hud.corner = el('div', { class: 'wh-corner' }, [this.hud.mountBtn, this.menuEl()]);
    hud.appendChild(el('div', { class: 'wh-bottom' }, [this.hud.chatlog, this.hud.corner]));
    // joystick (ligado por padrão): no centro do pé do mapa ou onde o jogador escolheu (placeJoy)
    this.hud.joyKnob = el('canvas', { class: 'wh-joy-knob', width: '18', height: '18' });
    this.hud.joy = el('div', { class: 'wh-joy hidden', 'aria-label': 'Joystick: arraste para andar' }, [el('canvas', { class: 'wh-joy-base', width: '40', height: '40' }), this.hud.joyKnob]);
    this.joyArt();
    this.hud.joy.addEventListener('pointerdown', (e) => this.joyDown(e));
    this.hud.joy.addEventListener('pointermove', (e) => this.joyDrag(e));
    this.hud.joy.addEventListener('pointerup', (e) => this.joyUp(e));
    this.hud.joy.addEventListener('pointercancel', (e) => this.joyUp(e));
    this.hud.joy.addEventListener('contextmenu', (e) => e.preventDefault());
    hud.appendChild(this.hud.joy);
    hud.appendChild(chatInput);
    root.appendChild(hud);
    this.root = root; this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camInit = false;
    this.fx = [];
    this.lines = [];
    // toque / clique
    let down = null;
    canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; if (this.menuOpen) this.toggleMenu(false); });
    canvas.addEventListener('pointerup', (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (moved < 14 && performance.now() - down.t < 700) this.tap(e.clientX, e.clientY);
      down = null;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this._onKey = (e) => this.onKey(e);
    this._onKeyUp = (e) => this.onKeyUp(e);
    window.addEventListener('keydown', this._onKey);
    window.addEventListener('keyup', this._onKeyUp);
    this._onResize = () => this.fit();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    this.last = performance.now();
    const loop = (t) => {
      if (!this.root) return;
      this.raf = requestAnimationFrame(loop);
      this.frame(t);
    };
    this.raf = requestAnimationFrame(loop);
    setTimeout(() => {
      this.fit();
      // Configurações › ligar o joystick ou "Mudar posição": o editor abre já no mapa
      if (this.pendingJoyEdit && this.root) { this.pendingJoyEdit = false; this.joyEdit(); }
    }, 0);
    this.refreshHud();
    this.applyJoystick();
    this.offerT = performance.now();   // a primeira oferta fica os 6 s dela
    this.refreshShop();
    if (typeof Store !== 'undefined' && Store.load) Store.load().catch(() => {});
    return root;
  },
  unmount() {
    if (!this.root) return;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this._onKey);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    this.root = null;
    this.bubbles.clear();
    this.keys.clear();
    this.joy = null; this.joyEditing = null;
    World.stick(-1);           // saiu do mapa: o personagem para (e o servidor fica sabendo)
    this.menuOpen = false;
  },
  isMounted() { return !!this.root && this.root.isConnected; },

  // canvas do tamanho da área livre, com ampliação inteira (pixels nítidos)
  fit() {
    if (!this.root) return;
    const top = UI.topbarEl && !UI.topbarEl.classList.contains('hidden') ? UI.topbarEl.getBoundingClientRect().bottom : 0;
    const tab = UI.tabbarEl && !UI.tabbarEl.classList.contains('hidden') && getComputedStyle(UI.tabbarEl).display !== 'none' ? UI.tabbarEl.getBoundingClientRect().top : window.innerHeight;
    const h = Math.max(120, Math.floor(tab - top));
    const w = Math.max(160, window.innerWidth);
    this.root.style.top = Math.round(top) + 'px';
    this.root.style.height = h + 'px';
    const dpr = window.devicePixelRatio || 1;
    const short = Math.min(w, h) * dpr;
    // ~11 células no lado menor do celular; mais no computador
    const cells = UI.isMobile() ? 11.5 : 14;
    this.scale = Math.max(1, Math.round(short / (cells * WORLD_TILE)));
    this.VW = Math.ceil(w * dpr / this.scale);
    this.VH = Math.ceil(h * dpr / this.scale);
    // K: quantas partes de cada pixel do mundo a câmera anda (o maior divisor da ampliação até K_MAX: cada parte é
    // um número inteiro de pixels do aparelho, então os pixels continuam nítidos)
    this.K = 1;
    for (let k = Math.min(this.K_MAX, this.scale); k >= 1; k--) if (this.scale % k === 0) { this.K = k; break; }
    this.canvas.width = this.VW * this.K; this.canvas.height = this.VH * this.K;
    this.canvas.style.width = (this.VW * this.scale / dpr) + 'px';
    this.canvas.style.height = (this.VH * this.scale / dpr) + 'px';
    this.ctx.imageSmoothingEnabled = false;
    this.camInit = false;
    this.placeJoy();
  },

  // ---------------- HUD ----------------
  refreshHud() {
    if (!this.root) return;
    const m = World.map;
    const h = this.hud;
    h.mapName.innerHTML = '';
    if (m) {
      h.mapName.appendChild(document.createTextNode(m.name));
      if (m.placeholder) h.mapName.appendChild(el('span', { class: 'tag-prov' }, 'PROVISÓRIO'));
      if (m.hunt) h.mapName.appendChild(el('span', { class: 'tag-safe tag-hunt', title: 'A área da Caçada aos Soberanos: só você e o seu grupo se veem aqui' }, 'CAÇADA'));
      else if (m.private) h.mapName.appendChild(el('span', { class: 'tag-safe', title: 'Aqui dentro só você e o seu grupo se veem' }, 'SÓ O GRUPO'));
      else if (m.safe) h.mapName.appendChild(el('span', { class: 'tag-safe' }, 'SEGURO'));
    } else h.mapName.textContent = 'Conectando...';
    h.channel.textContent = 'Canal ' + World.channel;
    h.channel.classList.toggle('hidden', !m || !!m.private);
    const st = World.status;
    h.net.className = 'wh-net ' + (st === 'online' ? 'ok' : st === 'reconnecting' || st === 'connecting' ? 'wait' : 'bad');
    h.net.title = st === 'online' ? 'Conectado' + (World.rtt ? ' (' + World.rtt + ' ms)' : '') : 'Sem conexão';
    const text = st === 'connecting' ? 'Entrando no mundo...' : st === 'reconnecting' ? 'Conexão perdida. Reconectando...' : st === 'closed' ? (World.bye && World.bye.text) || 'Desconectado do mundo.' : '';
    h.banner.classList.toggle('hidden', !text);
    h.banner.innerHTML = '';
    if (text) {
      h.banner.appendChild(document.createTextNode(text));
      if (st === 'closed') h.banner.appendChild(el('button', { class: 'btn small', onclick: () => { World.start(); } }, 'Reconectar'));
    }
    this.refreshQuest();
    this.refreshParty();
    this.refreshChat();
    this.refreshMount();
  },
  // ---------------- a Loja no mapa (v0.47) ----------------
  OFFER_MS: 6000,          // cada oferta fica 6 s no canto e dá lugar à próxima
  // o selo (promoção, 1 por conta, selos da Loja) e as ofertas do momento: só as que dá para comprar aqui (no app da
  // Google Play ou no servidor de teste; no navegador, só o botão da Loja)
  refreshShop() {
    const h = this.hud;
    if (!this.root || !h || !h.offerBtn) return;
    const r = typeof Store !== 'undefined' && Store.cache ? Store.cache.r : null;
    h.shopBadge.classList.toggle('hidden', !(r && r.packs.some((k) => k.promo)));
    this.offerIds = r && Store.mode(r) !== 'none' ? (r.featured || []).filter((id) => r.packs.some((k) => k.id === id)) : [];
    this.offerIdx = this.offerIds.length ? (this.offerIdx || 0) % this.offerIds.length : 0;
    this.renderOffer();
  },
  nextOffer() {
    if (typeof Store !== 'undefined' && Store.cache && Date.now() - Store.cache.t > Store.CACHE_MS) Store.load().catch(() => {});
    if (!this.offerIds || this.offerIds.length < 2) return;
    this.offerIdx = (this.offerIdx + 1) % this.offerIds.length;
    this.renderOffer(true);
  },
  // o cartão da oferta: a arte, o selo principal, quanto falta (se acaba) e os pontinhos das outras
  renderOffer(swap) {
    const b = this.hud && this.hud.offerBtn;
    if (!b) return;
    const r = typeof Store !== 'undefined' && Store.cache ? Store.cache.r : null;
    const id = this.offerIds && this.offerIds[this.offerIdx];
    const k = r && id ? r.packs.find((x) => x.id === id) : null;
    b.innerHTML = '';
    b.className = 'wh-offer' + (k ? '' : ' hidden') + (k && k.promo ? ' promo' : '') + (swap ? ' swap' : '');
    if (!k) return;
    const now = Date.now(), tag = Store.tags(k, now)[0];
    b.setAttribute('aria-label', 'Oferta: ' + k.name + (tag ? ' (' + tag[1] + ')' : '') + '. Toque para ver e comprar.');
    b.title = k.name;
    b.appendChild(el('span', { class: 'wh-offer-art' }, Store.art(k, 32)));
    const [main, sub] = tag ? Store.shortTag(k, tag) : ['OFERTA', null];
    b.appendChild(el('span', { class: 'wh-offer-tag ' + (tag ? tag[0] : 'deal') }, [main, sub ? el('small', null, sub) : null]));
    if (k.until && (k.limited || k.until - now < 7 * 86400e3)) b.appendChild(el('span', { class: 'wh-offer-time' }, fmtLeft(k.until - now)));
    if (this.offerIds.length > 1) b.appendChild(el('span', { class: 'wh-offer-dots', 'aria-hidden': 'true' }, this.offerIds.map((_, j) => el('i', { class: j === this.offerIdx ? 'on' : '' }))));
    if (swap) setTimeout(() => b.classList.remove('swap'), 400);
  },
  // tocar na oferta abre a janela dela, com as outras do canto para passar (‹ ›)
  offerTap() {
    const id = this.offerIds && this.offerIds[this.offerIdx];
    if (id) Screens.offer(id, this.offerIds);
    this.offerT = performance.now();   // enquanto o jogador olha, a do canto não troca
  },

  // quadro do grupo: quem está junto e em qual mapa
  refreshParty() {
    const h = this.hud.party;
    if (!h) return;
    const p = World.party;
    h.classList.toggle('hidden', !p);
    if (!p) return;
    h.innerHTML = '';
    h.appendChild(el('b', null, 'Grupo (' + p.members.length + ')'));
    const me = Game.character ? Game.character.name : '';
    for (const m of p.members) {
      if (m.name === me) continue;
      h.appendChild(el('span', { class: m.map ? '' : 'off' }, (m.leader ? '★ ' : '') + m.name + (m.map ? ' · ' + m.map : ' · fora do jogo')));
    }
  },
  chatLine(c) {
    const cls = 'wh-line' + (c.me ? ' me' : '') + (c.kind ? ' ' + c.kind : '');
    if (c.kind === 'whisper') return el('div', { class: cls }, [el('b', null, (c.out ? 'Para ' : 'De ') + c.name + ': '), c.text]);
    if (c.kind === 'party') return el('div', { class: cls }, [el('b', null, '[Grupo] ' + c.name + ': '), c.text]);
    if (c.kind === 'sys') return el('div', { class: cls }, [el('b', null, '[Aviso] '), c.text]);
    if (c.kind === 'news') return el('div', { class: cls }, [el('b', null, '[Duelo] '), c.text]);
    return el('div', { class: cls }, [el('b', null, c.name + ': '), c.text]);
  },
  chatHistory() {
    const list = el('div', { class: 'chat-history' }, World.chat.length ? World.chat.slice().reverse().map((c) => this.chatLine(c)) : el('p', { class: 'muted' }, 'Nenhuma mensagem ainda.'));
    const reply = World.lastWhisper ? el('button', { class: 'btn small', onclick: () => { m.close(); this.toggleChat(true, '/w ' + World.lastWhisper + ' '); } }, 'Responder a ' + World.lastWhisper) : null;
    const m = UI.modal(el('div', null, [list, el('div', { class: 'btn-row', style: { marginTop: '10px' } }, [
      el('button', { class: 'btn small primary', onclick: () => { m.close(); this.toggleChat(true); } }, 'Escrever'), reply,
    ])]), { title: 'Conversas', narrow: true });
  },
  refreshQuest() {
    const q = Game.trackedQuest();
    const h = this.hud.quest;
    if (!h) return;
    h.classList.toggle('hidden', !q);
    if (!q) return;
    h.innerHTML = '';
    h.appendChild(el('b', null, q.name));
    h.appendChild(el('span', null, q.stepDesc + (q.count ? ' (' + q.n + '/' + q.count + ')' : '')));
    // para onde ir (a seta dourada no mapa aponta para lá)
    const g = q.guide;
    if (g && (g.x != null || g.here)) h.appendChild(el('span', { class: 'quest-guide' }, g.here ? 'Aqui: ' + g.label : g.portal ? 'Siga a seta: ' + g.label.replace(/^Para /, 'para ') + (g.to ? ' (' + g.to + ')' : '') : 'Siga a seta: ' + g.label));
    Tips.maybe('missao');
  },
  refreshChat() {
    const box = this.hud.chatlog;
    if (!box) return;
    box.innerHTML = '';
    const now = Date.now();
    const recent = World.chat.filter((c) => !c.old && now - c.at < (c.kind === 'whisper' || c.kind === 'sys' || c.kind === 'news' ? 40000 : 20000)).slice(-4);
    for (const c of recent) box.appendChild(this.chatLine(c));
  },
  toggleChat(on, prefill) {
    const inp = this.hud.input;
    if (!inp) return;
    const show = on != null ? on : inp.classList.contains('hidden');
    inp.classList.toggle('hidden', !show);
    if (prefill != null) inp.value = prefill;
    if (show) setTimeout(() => { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }, 20); else inp.blur();
  },
  emotePicker() {
    const body = el('div', { class: 'emote-grid' }, EMOTE_IDS.map((id) => el('button', { class: 'btn', onclick: () => { World.emote(id); m.close(); } }, EMOTES[id])));
    const m = UI.modal(body, { title: 'Emotes', narrow: true });
  },
  channelPicker() {
    const n = World.channels;
    const items = [];
    // espera entre trocas de canal (v0.41): os botões ficam desligados e o aviso conta o tempo
    const wait = World.chanWait();
    for (let i = 1; i <= n + 1; i++) {
      items.push(el('button', { class: 'btn block' + (i === World.channel ? ' active' : ''), disabled: i === World.channel || wait > 0 || null, onclick: () => { m.close(); World.setChannel(i); } }, i <= n ? 'Canal ' + i : 'Abrir canal ' + i));
    }
    const note = el('p', { class: 'small muted' }, 'Cada canal é uma cópia deste mapa com outros jogadores e monstros. Dá para trocar de canal uma vez a cada ' + CHANNEL_COOLDOWN + ' segundos.');
    const waitEl = wait > 0 ? el('p', { class: 'small warn-text chan-wait' }, '') : null;
    const m = UI.modal(el('div', { class: 'menu-list' }, [note, waitEl].concat(items).filter(Boolean)), { title: 'Canais', narrow: true });
    if (waitEl) {
      const tick = () => {
        const w = World.chanWait();
        if (!waitEl.isConnected) return;
        if (w <= 0) { m.close(); WorldView.channelPicker(); return; }
        waitEl.textContent = 'Você trocou de canal há pouco: espere ' + w + ' s.';
        setTimeout(tick, 500);
      };
      tick();
    }
  },

  // ---------------- entrada ----------------
  toWorld(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (clientX - r.left) / r.width * this.VW + this.camFX, y: (clientY - r.top) / r.height * this.VH + this.camFY };
  },
  entRect(e) {
    const T = WORLD_TILE;
    const fx = e.x * T + 8, fy = e.y * T + 12;
    let f;
    if (e.kind === 'monster' || e.kind === 'boss') f = MonsterSprites.frame(e.mon, 'fr', 'idle');
    else f = Avatar.frame(e.look, 's', 'idle');
    const w = Math.max(16, f.w) + (e.pack ? 12 : 0), h = Math.max(22, f.h);
    return { x0: fx - w / 2, x1: fx + w / 2, y0: fy - f.ay - 2 - (e.pack ? 4 : 0) - (e.lift || 0), y1: fy + 4, sort: fy, hh: h };
  },
  tap(cx, cy) {
    if (!World.map || World.status !== 'online') return;
    const p = this.toWorld(cx, cy);
    let best = null;
    for (const e of World.ents.values()) {
      if (e.me || (e.kind === 'boss' && e.st === 'dead')) continue;
      const r = this.entRect(e);
      if (p.x < r.x0 || p.x > r.x1 || p.y < r.y0 || p.y > r.y1) continue;
      const pri = (e.kind === 'boss' ? 4 : e.kind === 'monster' ? 3 : e.kind === 'npc' ? 2 : 1) * 10000 + r.sort;
      if (!best || pri > best.pri) best = { e, pri };
    }
    // recurso das profissões: a célula dele (ou o desenho, um pouco acima)
    const tx = Math.floor(p.x / WORLD_TILE), ty = Math.floor(p.y / WORLD_TILE);
    const node = World.nodeAt(tx, ty) || World.nodeAt(tx, ty + 1);
    if (node && (!best || best.e.kind === 'player')) { this.tapNode(node); return; }
    // o próprio personagem (v0.48): o cartão "Você", com a troca de título
    const me = World.me();
    if (!best && me) {
      const r = this.entRect(me);
      if (p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1) { Screens.selfMenu(); return; }
    }
    if (best) {
      const e = best.e;
      if (e.kind === 'boss') { if (e.hunt) Screens.huntPanel(); else Screens.bossPanel(e.bossId); return; }   // (v0.49.1) o da caçada: o painel dela
      if (e.kind === 'monster') {
        if (e.st === 'fight') { UI.toast('Esse monstro já está em combate.', 'warn'); return; }
        if (World.map.safe) return;
        Game.engage(e);
      } else if (e.kind === 'npc') {
        this.marker = { x: e.x, y: e.y, t: performance.now(), npc: true };
        World.talkTo(e);
      } else this.playerCard(e);
      return;
    }
    // com o joystick ligado, tocar no chão não anda (NPCs, monstros, recursos e jogadores continuam no toque)
    if (this.joyOn()) return;
    const x = Math.floor(p.x / WORLD_TILE), y = Math.floor(p.y / WORLD_TILE);
    if (x < 0 || y < 0 || x >= World.map.width || y >= World.map.height) return;
    this.marker = { x, y, t: performance.now(), bad: !World.isWalkable(x, y) };
    World.go(x, y);
  },
  onKey(e) {
    if (!this.isMounted() || UI._modals.length || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
    if (this.joyEditing) { if (e.key === 'Escape') this.joyEditEnd(false); return; }
    const k = e.key.toLowerCase();
    if (k === 'enter') { this.toggleChat(true); e.preventDefault(); return; }
    if (this.MOVE_KEYS.includes(k)) {
      e.preventDefault();
      if (this.keys.has(k)) return;
      this.keys.add(k);
      this.joyTick();          // já começa a andar (sem esperar o próximo quadro)
    }
  },
  // setas e WASD andam como o joystick (v0.33; livres em 8 direções desde a v0.45): segurar anda, soltar para na hora
  MOVE_KEYS: ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'],
  onKeyUp(e) {
    if (!this.keys.delete(e.key.toLowerCase())) return;
    this.joyTick();
  },

  // ---------------- joystick (v0.31; ligado por padrão desde a v0.31.1, desliga nas Configurações) ----------------
  // Com ele ligado, tocar no chão não anda. Desde a v0.45 o personagem anda livre na direção exata do dedo (não mais
  // em trechos de células em 8 direções): a cada quadro a direção vai para World.stick, que dá os passos na hora e os
  // manda ao servidor (que confere); voltar o dedo ao meio (zona morta) ou soltar para na hora.
  JOY_R: 40, JOY_DEAD: 0.3,
  joy: null,
  joyOn() { return !!Settings.v.joystick; },
  applyJoystick() {
    if (!this.root || !this.hud.joy) return;
    const on = this.joyOn();
    this.hud.joy.classList.toggle('hidden', !on);
    this.root.classList.toggle('with-joy', on);
    if (!on) { this.joyRelease(); if (this.joyEditing) this.joyEditEnd(false); }
    this.placeJoy();
  },

  // ---------------- lugar do joystick (v0.31.1) ----------------
  // Quem joga escolhe onde ele fica (ao ligar nas Configurações e em Configurações › Mudar posição): arrasta no
  // próprio mapa ou toca onde quer. Fica guardado no aparelho (Settings.v.joyPos: o centro em frações da área do
  // mapa, para valer em pé e deitado); sem escolha, fica no centro do pé do mapa, logo acima da aba Diário. Nunca
  // sai do mapa nem cobre o botão do menu e o alto da tela (nome do mapa, missão, grupo, canal).
  JOY_SIZE: 120, JOY_GAP: 8,
  joyEditing: null, pendingJoyEdit: false, joyAt: null,
  joyArea() {
    const r = this.root && this.root.isConnected ? this.root.getBoundingClientRect() : null;
    return r && r.width > 0 && r.height > 0 ? r : null;
  },
  // o lugar padrão: centro do pé do mapa, alinhado com a aba Diário (a do meio da barra de abas do celular)
  joyDefault(area) {
    let x = area.width / 2;
    const tab = UI.tabbarEl && UI.tabbarEl.querySelector('button[aria-label="Diário"]');
    const tr = tab ? tab.getBoundingClientRect() : null;
    if (tr && tr.width > 0) x = tr.left + tr.width / 2 - area.left;
    return { x, y: area.height - this.JOY_GAP - this.JOY_SIZE / 2 };
  },
  // o centro pedido, preso dentro do mapa e afastado do que não pode ficar coberto (sai pelo lado mais perto)
  joyFit(area, x, y) {
    const R = this.JOY_SIZE / 2, g = this.JOY_GAP, W = area.width, H = area.height;
    const inX = (v) => clamp(v, R + g, Math.max(R + g, W - R - g)), inY = (v) => clamp(v, R + g, Math.max(R + g, H - R - g));
    const free = (o, cx, cy) => cx + R <= o.l || cx - R >= o.r || cy + R <= o.t || cy - R >= o.b;
    x = inX(x); y = inY(y);
    const h = this.hud;
    const boxes = [h.menuBtn, h.mountBtn, h.mapName, h.quest, h.party, h.channel, h.net, h.shopBtn, h.offerBtn].map((n) => {
      if (!n || n.classList.contains('hidden')) return null;
      const r = n.getBoundingClientRect();
      return r.width > 0 && r.height > 0 ? { l: r.left - area.left - g, t: r.top - area.top - g, r: r.right - area.left + g, b: r.bottom - area.top + g } : null;
    }).filter(Boolean);
    for (let pass = 0; pass < 2; pass++) {
      for (const o of boxes) {
        if (free(o, x, y)) continue;
        const opts = [[inX(o.l - R), y], [inX(o.r + R), y], [x, inY(o.t - R)], [x, inY(o.b + R)]].filter(([cx, cy]) => free(o, cx, cy));
        if (!opts.length) continue;
        opts.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y));
        [x, y] = opts[0];
      }
    }
    return { x, y };
  },
  // põe o joystick no lugar (o do editor, o escolhido ou o padrão). O chat do canto de baixo não fica embaixo dele:
  // fica mais estreito, à esquerda do joystick, se sobra espaço (celular deitado), senão sobe para cima dele
  placeJoy(pos) {
    const j = this.hud.joy, area = this.joyArea();
    if (!j || !area) return;
    const want = pos !== undefined ? pos : this.joyEditing ? this.joyEditing.pos : Settings.v.joyPos;
    const p = want ? { x: want.x * area.width, y: want.y * area.height } : this.joyDefault(area);
    const c = this.joyFit(area, p.x, p.y), R = this.JOY_SIZE / 2;
    this.joyAt = c;
    j.style.left = Math.round(c.x - R) + 'px';
    j.style.top = Math.round(c.y - R) + 'px';
    let lift = 0, chatW = 0;
    const cl = this.hud.chatlog;
    if (this.joyOn() && cl) {
      const left = cl.getBoundingClientRect().left - area.left, right = left + Math.min(420, window.innerWidth * 0.64);
      if (c.x - R < right && c.x + R > left && c.y + R > area.height - 160) {
        const room = Math.floor(c.x - R - 12 - left);
        if (room >= 200) chatW = room; else lift = Math.max(0, Math.round(area.height - (c.y - R)));
      }
    }
    this.root.style.setProperty('--joy-lift', lift + 'px');
    if (chatW) this.root.style.setProperty('--joy-chat-w', chatW + 'px'); else this.root.style.removeProperty('--joy-chat-w');
  },
  // o editor: o mapa escurece, o joystick fica em destaque e vai para onde o dedo levar
  joyEdit() {
    if (!this.root || !this.hud.joy || this.joyEditing) return;
    if (!this.joyOn()) Settings.set('joystick', true);
    this.toggleMenu(false);
    this.joyRelease();
    this.joyEditing = { pos: Settings.v.joyPos, drag: null };
    const preset = (side) => {
      const a = this.joyArea();
      if (!a || !this.joyEditing) return;
      if (side === 'center') { this.joyEditing.pos = null; this.placeJoy(); return; }
      // Esquerda e Direita no pé do mapa, como o Centro (a Direita ao lado dos botões do canto: montaria e menu)
      const R = this.JOY_SIZE / 2, g = this.JOY_GAP, mb = this.hud.corner ? this.hud.corner.getBoundingClientRect() : null;
      const xr = mb && mb.width > 0 ? mb.left - a.left - g - R : a.width - R - g;
      const c = this.joyFit(a, side === 'left' ? R + g : xr, a.height - g - R);
      this.joyEditing.pos = { x: Math.round(c.x / a.width * 1e4) / 1e4, y: Math.round(c.y / a.height * 1e4) / 1e4 };
      this.placeJoy();
    };
    const layer = el('div', { class: 'wh-joy-edit' }, [
      el('div', { class: 'wh-joy-card', role: 'dialog', 'aria-label': 'Posição do joystick' }, [
        el('b', null, 'POSIÇÃO DO JOYSTICK'),
        el('p', null, 'Arraste o joystick ou toque no mapa onde você quer que ele fique.'),
        el('div', { class: 'wh-joy-btns' }, [
          el('div', { class: 'btn-row' }, [
            el('button', { class: 'btn small', onclick: () => preset('left') }, 'Esquerda'),
            el('button', { class: 'btn small', onclick: () => preset('center') }, 'Centro'),
            el('button', { class: 'btn small', onclick: () => preset('right') }, 'Direita'),
          ]),
          el('div', { class: 'btn-row' }, [
            el('button', { class: 'btn small', onclick: () => this.joyEditEnd(false) }, 'Cancelar'),
            el('button', { class: 'btn small primary', onclick: () => this.joyEditEnd(true) }, 'Pronto'),
          ]),
        ]),
      ]),
    ]);
    // tocar no mapa (fora do quadro) leva o joystick para lá e já vai arrastando
    layer.addEventListener('pointerdown', (e) => { if (e.target === layer) this.joyEditDown(e, true); });
    layer.addEventListener('pointermove', (e) => this.joyEditMove(e));
    layer.addEventListener('pointerup', (e) => this.joyEditUp(e));
    layer.addEventListener('pointercancel', (e) => this.joyEditUp(e));
    this.hud.joyEdit = layer;
    this.hud.joy.parentNode.insertBefore(layer, this.hud.joy);
    this.root.classList.add('joy-editing');
    this.placeJoy();
  },
  joyEditDown(e, jump) {
    const ed = this.joyEditing, area = this.joyArea();
    if (!ed || !area) return;
    e.preventDefault();
    const px = e.clientX - area.left, py = e.clientY - area.top, c = this.joyAt || { x: px, y: py };
    ed.drag = { id: e.pointerId, dx: jump ? 0 : c.x - px, dy: jump ? 0 : c.y - py };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* sem captura: segue pelos eventos do próprio elemento */ }
    this.joyEditMove(e);
  },
  joyEditMove(e) {
    const ed = this.joyEditing, area = this.joyArea();
    if (!ed || !ed.drag || e.pointerId !== ed.drag.id || !area) return;
    const c = this.joyFit(area, e.clientX - area.left + ed.drag.dx, e.clientY - area.top + ed.drag.dy);
    ed.pos = { x: Math.round(c.x / area.width * 1e4) / 1e4, y: Math.round(c.y / area.height * 1e4) / 1e4 };
    this.placeJoy();
  },
  joyEditUp(e) {
    const ed = this.joyEditing;
    if (ed && ed.drag && e.pointerId === ed.drag.id) ed.drag = null;
  },
  // Pronto: guarda no aparelho. Cancelar (ou Esc): volta para o lugar de antes
  joyEditEnd(save) {
    const ed = this.joyEditing;
    if (!ed) return;
    this.joyEditing = null;
    if (this.hud.joyEdit) { this.hud.joyEdit.remove(); this.hud.joyEdit = null; }
    if (this.root) this.root.classList.remove('joy-editing');
    if (save) {
      Settings.set('joyPos', ed.pos);
      UI.toast('Joystick no lugar novo. Para mudar de novo: Configurações › Mudar posição.', 'ok');
    } else this.placeJoy();
  },
  // desenho (pixel art ampliada pelo CSS): aro com as quatro setas e a bola dourada
  joyArt() {
    const base = this.hud.joy.querySelector('.wh-joy-base').getContext('2d');
    const P = (ctx, c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
      const d = Math.hypot(x + 0.5 - 20, y + 0.5 - 20);
      if (d <= 19.5 && d > 17.5) P(base, '#0b1118', x, y);
      else if (d <= 17.5 && d > 15.5) P(base, 'rgba(255,246,216,0.55)', x, y);
      else if (d <= 15.5) P(base, d > 9 ? 'rgba(14,22,33,0.5)' : 'rgba(14,22,33,0.32)', x, y);
    }
    // setas (centradas no meio do aro: 40 é par, o centro fica entre os pixels 19 e 20)
    for (let k = 0; k < 3; k++) {
      for (let i = 19 - k; i <= 20 + k; i++) {
        P(base, '#fff6d8', i, 6 + k); P(base, '#fff6d8', i, 33 - k);      // cima e baixo
        P(base, '#fff6d8', 6 + k, i); P(base, '#fff6d8', 33 - k, i);      // esquerda e direita
      }
    }
    const k = this.hud.joyKnob.getContext('2d');
    for (let y = 0; y < 18; y++) for (let x = 0; x < 18; x++) {
      const d = Math.hypot(x + 0.5 - 9, y + 0.5 - 9);
      if (d > 8.6) continue;
      const lit = Math.hypot(x + 0.5 - 6.5, y + 0.5 - 6);
      P(k, d > 7.4 ? '#1a140c' : lit < 2.2 ? '#fff6d8' : lit < 5 ? '#ffd76a' : d > 6 ? '#8a6424' : '#c9a045', x, y);
    }
  },
  joyDown(e) {
    if (this.joyEditing) { this.joyEditDown(e, false); return; }
    e.preventDefault();
    const r = this.hud.joy.getBoundingClientRect();
    this.joy = { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2, vx: 0, vy: 0, dir: null };
    try { this.hud.joy.setPointerCapture(e.pointerId); } catch (err) { /* sem captura: segue pelos eventos do próprio joystick */ }
    this.joyDrag(e);
  },
  joyDrag(e) {
    if (this.joyEditing) { this.joyEditMove(e); return; }
    const j = this.joy;
    if (!j || e.pointerId !== j.id) return;
    let dx = e.clientX - j.cx, dy = e.clientY - j.cy;
    const d = Math.hypot(dx, dy), R = this.JOY_R;
    if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    this.hud.joyKnob.style.transform = 'translate(' + Math.round(dx) + 'px, ' + Math.round(dy) + 'px)';
    j.vx = dx / R; j.vy = dy / R;
    // a direção exata do dedo, com uma zona morta no meio (voltar o dedo para o meio para como soltar)
    j.dir = Math.hypot(j.vx, j.vy) >= this.JOY_DEAD;
    this.joyTick();
  },
  joyUp(e) {
    if (this.joyEditing) { this.joyEditUp(e); return; }
    if (!this.joy || (e && e.pointerId !== this.joy.id)) return;
    this.joyRelease();
  },
  joyRelease() {
    const had = !!this.joy;
    this.joy = null;
    if (this.hud.joyKnob) this.hud.joyKnob.style.transform = '';
    if (had) this.joyTick();
  },
  // a direção pedida agora: o dedo no joystick ou as setas/WASD do teclado ({ vx, vy }; nenhuma: null)
  joyDir() {
    if (this.joy && this.joy.dir) return this.joy;
    let dx = 0, dy = 0;
    for (const k of this.keys) {
      if (k === 'arrowup' || k === 'w') dy = -1;
      if (k === 'arrowdown' || k === 's') dy = 1;
      if (k === 'arrowleft' || k === 'a') dx = -1;
      if (k === 'arrowright' || k === 'd') dx = 1;
    }
    return dx || dy ? { dir: [dx, dy], vx: dx, vy: dy } : null;
  },
  // a cada quadro (e na hora em que o dedo ou a tecla mudam): a direção vai para o movimento livre (World.stick).
  // Janela aberta (conversa, loja...) ou o editor do joystick: o personagem fica parado
  joyTick() {
    if (!World.map) return;
    const j = this.joyDir();
    World.stick(j && !this.joyEditing && !UI._modals.length ? freeDirOf(j.vx, j.vy) : -1);
  },

  // ---------------- botão da montaria (v0.32.1) ----------------
  // Montar era confuso (equipar a sela na Bolsa e depois montar em Profissões › Equipamento). Agora este botão, no
  // canto do mapa, monta e desce com um toque: a sela equipada; sem sela equipada, a única da bolsa (com mais de uma,
  // escolhe-se qual). Aparece para quem tem alguma sela. O servidor decide (jobs.mount / jobs.equip, que já monta) e
  // recusa descer ou trocar por uma sela que não entra na água estando na água.
  mountState() {
    const s = Game.s;
    if (!s) return null;
    const g = gearOf(s);
    const bag = Object.keys(s.items || {}).filter((id) => s.items[id] > 0 && Object.prototype.hasOwnProperty.call(ITEMS, id) && ITEMS[id].kind === 'saddle');
    if (!g.sela && !bag.length) return null;
    return { sela: g.sela, mounted: g.mounted, bag };
  },
  refreshMount() {
    const b = this.hud && this.hud.mountBtn;
    if (!b) return;
    const st = this.mountState();
    const key = st ? (st.sela || '') + '|' + st.mounted + '|' + st.bag.join(',') : '';
    if (key === this.mountKey) return;
    this.mountKey = key;
    b.classList.toggle('hidden', !st);
    b.innerHTML = '';
    if (st) {
      const id = st.sela || st.bag[0], d = ITEMS[id];
      b.classList.toggle('on', !!st.mounted);
      const pic = d.mount && typeof Mounts !== 'undefined' && Mounts.def(d.mount.model) ? Mounts.portrait(d.mount.model) : UI.itemIcon(id, 32);
      b.appendChild(el('span', { class: 'wh-mount-pic' }, pic));
      b.appendChild(el('span', { class: 'wh-mount-lbl' }, st.mounted ? 'Descer' : 'Montar'));
      const what = st.sela ? d.name : st.bag.length > 1 ? 'escolher a sela' : d.name;
      b.setAttribute('aria-label', (st.mounted ? 'Descer da montaria (' : 'Montar (') + what + ')');
      b.title = st.mounted ? 'Descer da montaria' : 'Montar: ' + what;
    }
    this.placeJoy();
  },
  // o tutorial mostra o botão na primeira vez que ele aparece (e, com o barco, como navegar)
  mountTips() {
    if (Screens.current !== 'world' || !this.hud.mountBtn || this.hud.mountBtn.classList.contains('hidden')) return;
    if (document.querySelector('#modal-root .overlay')) return;   // com uma janela aberta o botão fica escondido: depois
    Tips.maybe('montaria');
    const st = this.mountState();
    if (st && (st.sela === 'sl_barco' || st.bag.includes('sl_barco'))) Tips.maybe('barco');
  },
  mountTap() {
    const st = this.mountState();
    if (!st) return;
    if (this.menuOpen) this.toggleMenu(false);
    if (st.sela) return this.mountDo('jobs.mount', { on: !st.mounted });
    if (st.bag.length === 1) return this.mountDo('jobs.equip', { item: st.bag[0] });
    Screens.saddlePicker();
  },
  mountDo(cmd, args) {
    return Game.act(async () => {
      await Game.cmd(cmd, args);
      Sound.play('ui');
      this.mountKey = null;
      this.refreshMount();
      const g = gearOf(Game.s);
      UI.toast(g.mounted ? 'Montado: ' + ITEMS[g.sela].name + '.' : 'Você desceu da montaria.', 'ok', 1600);
    });
  },

  // ---------------- menu do canto (v0.31): Eventos, Chat, Emotes e Log num botão só ----------------
  menuOpen: false,
  MENU_ICONS: {
    // 9x9: # = cor do ícone, o = contorno escuro
    menu: ['.ooooooo.', 'o#######o', 'o#.#.#.#o', 'o#######o', '.oo###oo.', '...o#o...', '....o....', '.........', '.........'],
    close: ['o.......o', '.o#...#o.', '..o#.#o..', '...o#o...', '..o#.#o..', '.o#...#o.', 'o.......o', '.........', '.........'],
    events: ['....o....', '...o#o...', 'oooo#oooo', 'o#######o', '.o#####o.', '..o###o..', '.o##o##o.', '.o#o.o#o.', '.oo...oo.'],
    chat: ['ooooooooo', 'o#######o', 'o#ooooo#o', 'o#######o', 'o#ooo###o', 'o#######o', 'ooo#ooooo', '..o#o....', '..oo.....'],
    emote: ['..ooooo..', '.o#####o.', 'o##o#o##o', 'o#######o', 'o#o###o#o', 'o##ooo##o', '.o#####o.', '..ooooo..', '.........'],
    log: ['ooooooo..', 'o#####o..', 'o#ooo#o..', 'o#####o..', 'o#ooo#o..', 'o#####o..', 'o#ooo#o..', 'o#####o..', 'ooooooo..'],
  },
  menuIcon(name, color) {
    const rows = this.MENU_ICONS[name];
    const c = el('canvas', { class: 'wh-mi', width: '9', height: '9' });
    const ctx = c.getContext('2d');
    rows.forEach((r, y) => [...r].forEach((ch, x) => {
      if (ch === '.') return;
      ctx.fillStyle = ch === 'o' ? '#0b1118' : color;
      ctx.fillRect(x, y, 1, 1);
    }));
    return c;
  },
  menuEl() {
    const items = [
      ['events', 'Eventos', '#ffd43b', () => Screens.events()],
      ['chat', 'Chat', '#9ff5e8', () => this.toggleChat()],
      ['emote', 'Emotes', '#ffe27a', () => this.emotePicker()],
      ['log', 'Log', '#d6dde4', () => this.chatHistory()],
    ];
    const list = el('div', { class: 'wh-menu-list' }, items.map(([id, label, color, fn], i) => {
      const b = el('button', { class: 'wh-mbtn', style: { '--i': String(items.length - 1 - i) }, 'aria-label': label, onclick: () => { this.toggleMenu(false); fn(); } },
        [this.menuIcon(id, color), el('span', null, label)]);
      if (id === 'events') {
        this.hud.eventsBadge = el('i', { class: 'wh-badge hidden' });
        b.appendChild(this.hud.eventsBadge);
      }
      return b;
    }));
    this.hud.menuBadge = el('i', { class: 'wh-badge hidden' });
    this.hud.menuBtn = el('button', { class: 'wh-btn wh-menu-btn', 'aria-label': 'Menu: eventos, chat, emotes e histórico', 'aria-expanded': 'false', onclick: () => this.toggleMenu() },
      [this.menuIcon('menu', '#fff6d8'), this.hud.menuBadge]);
    this.hud.menu = el('div', { class: 'wh-menu' }, [list, this.hud.menuBtn]);
    return this.hud.menu;
  },
  toggleMenu(on) {
    if (!this.hud.menu) return;
    this.menuOpen = on != null ? on : !this.menuOpen;
    this.hud.menu.classList.toggle('open', this.menuOpen);
    this.hud.menuBtn.setAttribute('aria-expanded', this.menuOpen ? 'true' : 'false');
    this.hud.menuBtn.replaceChild(this.menuIcon(this.menuOpen ? 'close' : 'menu', '#fff6d8'), this.hud.menuBtn.firstChild);
    if (this.hud.corner) this.hud.corner.classList.toggle('menu-open', this.menuOpen);
  },
  // aviso no botão: algum evento com prêmio para pegar ou com o que fazer (o servidor manda em events.list)
  refreshEventsBadge() {
    if (!this.hud.menuBadge) return;
    const on = typeof Game !== 'undefined' && Game.eventsAlert && Game.eventsAlert();
    this.hud.menuBadge.classList.toggle('hidden', !on);
    this.hud.eventsBadge.classList.toggle('hidden', !on);
  },
  // tocar em outro jogador: ações sociais (perfil, sussurro, grupo, troca, duelo...)
  playerCard(e) { Screens.playerMenu(e); },
  // tocar num recurso: confere o que dá para conferir aqui (o servidor decide) e pede a coleta
  tapNode(n) {
    const name = (ITEMS[n.item] && ITEMS[n.item].name) || 'Recurso';
    const rar = JOB_RARITY[n.rar] || JOB_RARITY.comum;
    if (n.done) { UI.toast('Você já coletou este ' + name + ' (' + rar.name + ', nível ' + n.lv + '). Cada jogador coleta um recurso uma vez: procure outro.', 'warn'); return; }
    if (World.gather && World.gather.id === n.id) return;
    this.marker = { x: n.x, y: n.y, t: performance.now() };
    Game.gatherNode(n);
  },

  // ---------------- quadro ----------------
  frame(t) {
    const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    this.joyTick();            // antes de andar: o passo deste quadro já vai na direção de agora
    World.update(dt);
    if (!(t - (this.mountCheckT || 0) < 300)) { this.mountCheckT = t; this.refreshMount(); this.mountTips(); }
    if (!(t - (this.offerT || 0) < this.OFFER_MS)) { this.offerT = t; this.nextOffer(); }
    Avatar.pump(4);
    MonsterSprites.pump(4);
    Mounts.pump(4);
    if (typeof Shadows !== 'undefined') Shadows.pump(3);   // as sombras (v0.49)
    this.draw(t);
  },
  // cada passada de um chefe andando por perto sacode a tela (mais forte quanto mais perto; até ~9 células)
  bossQuake(t) {
    const me = World.me();
    if (!me) return;
    for (const e of World.ents.values()) {
      if (e.kind !== 'boss' || !e.path || e.st === 'dead' || (e.mon && (Models.hovers(e.mon) || Models.flies(e.mon)))) continue;   // quem voa ou flutua não pisa
      const step = Math.floor(e.walkPh);
      if (step === e.lastStep) continue;
      e.lastStep = step;
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      if (d > 9) continue;
      const amp = 0.8 + 2.6 * (1 - d / 9);
      if (amp >= this.quakeLeft(t)) { this.shakeAmp = amp; this.shakeT = t; }
      if (d < 3.5) Sound.vibrate(12);
    }
  },
  quakeLeft(t) { return this.shakeAmp ? this.shakeAmp * Math.max(0, 1 - (t - this.shakeT) / 220) : 0; },
  follow(t) {
    const me = World.me();
    const m = World.map;
    if (!me || !m) return;
    const T = WORLD_TILE, MW = m.width * T, MH = m.height * T;
    // alvo a partir da posição do jogador já arredondada como no desenho (scr, em frações de 1/K): andando, o jogador
    // fica parado na tela e só o mundo rola, em passos de 1/K pixel, x e y juntos (v0.46)
    const sn = (v) => this.scr(v, true);
    let tx = sn(me.x * T + 8) - sn(this.VW / 2), ty = sn(me.y * T + 4) - sn(this.VH / 2);
    tx = MW <= this.VW ? Math.round((MW - this.VW) / 2) : clamp(tx, 0, MW - this.VW);
    ty = MH <= this.VH ? Math.round((MH - this.VH) / 2) : clamp(ty, 0, MH - this.VH);
    if (!this.camInit) { this.cx = tx; this.cy = ty; this.camInit = true; }
    // longe (portal, teletransporte): desliza até lá; perto: acompanha exatamente
    if (Math.abs(tx - this.cx) > 24 || Math.abs(ty - this.cy) > 24) { this.cx += (tx - this.cx) * 0.2; this.cy += (ty - this.cy) * 0.2; }
    else { this.cx = tx; this.cy = ty; }
    let fx = sn(this.cx), fy = sn(this.cy);
    const k = t != null ? this.quakeLeft(t) : 0;
    if (k > 0.35) { fx += Math.round((Math.random() - 0.5) * k); fy += Math.round((Math.random() - 0.5) * 2 * k); }
    this.camFX = fx; this.camFY = fy;
    this.camX = Math.floor(fx + 1e-9); this.camY = Math.floor(fy + 1e-9);
    this.subX = Math.max(0, fx - this.camX); this.subY = Math.max(0, fy - this.camY);
  },
  draw(t) {
    const ctx = this.ctx, K = this.K || 1;
    const m = World.map;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = m && m.biome === 'sanctuary' ? '#b2cfea' : '#0b1118';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!m) return;
    this.bossQuake(t);
    this.follow(t);
    // o quadro inteiro na escala K, deslizado pela fração da câmera; letras e elipses arredondam para 1/K
    ctx.setTransform(K, 0, 0, K, -Math.round(this.subX * K), -Math.round(this.subY * K));
    PX.sub = K;
    try { this.drawScene(t); } finally { PX.sub = 1; ctx.setTransform(1, 0, 0, 1, 0, 0); }
  },
  drawScene(t) {
    const ctx = this.ctx, VW = this.VW, VH = this.VH, T = WORLD_TILE;
    const m = World.map;
    const cx = this.camX, cy = this.camY;
    const g = WorldArt.ground(m);
    const sx = Math.max(0, cx), sy = Math.max(0, cy);
    // (+1: a fração da câmera mostra mais uma coluna e uma linha)
    const sw = Math.min(g.width - sx, VW + 1 - (sx - cx)), sh = Math.min(g.height - sy, VH + 1 - (sy - cy));
    if (sw > 0 && sh > 0) ctx.drawImage(g, sx, sy, sw, sh, sx - cx, sy - cy, sw, sh);
    this.drawWater(ctx, m, t);
    this.drawFishing(ctx, t);
    this.drawPortals(ctx, m, t);
    this.drawMarker(ctx, t);
    // objetos + personagens ordenados pela base
    const items = [];
    for (const o of World.objs) {
      if (o.px - cx > VW || o.px + o.sp.w - cx < 0 || o.py - cy > VH || o.py + o.sp.h - cy < 0) continue;
      items.push({ s: o.sort, o });
    }
    for (const n of World.nodes.values()) {
      if (n.job === 'fisher') continue;   // pesca: ondas na água (drawFishing)
      if (n.x * T - cx > VW + 16 || n.x * T - cx < -32 || n.y * T - cy > VH + 16 || n.y * T - cy < -32) continue;
      items.push({ s: n.y * T + 10, n });
    }
    for (const e of World.ents.values()) {
      // quem voa numa sela alada (andando ou parado em cima de um obstáculo) passa por cima de tudo (v0.33)
      items.push({ s: this.airborne(e) ? 1e6 + e.y * T : e.y * T + 12, e });
      // bando: os companheiros (até 2) entram na ordem de desenho pela posição deles
      if (e.pack) for (let i = 0; i < e.pack.looks.length; i++) { const q = World.packFollower(e, i); items.push({ s: q.y * T + 12 - 0.1, fl: { e, i, q } }); }
      // (v0.46) os monstros da equipe em fila atrás do treinador (os dos outros jogadores, se não estiverem ocultos)
      if (e.kind === 'player' && e.fo && (e.me || !Settings.v.hideOthersTeams)) for (const q of this.followers(e)) items.push({ s: q.y * T + 12 - 0.05, tf: q });
    }
    items.sort((a, b) => a.s - b.s);
    for (const it of items) {
      if (it.o) ctx.drawImage(it.o.sp.canvas, it.o.px - cx, it.o.py - cy);
      else if (it.n) this.drawNode(ctx, it.n, t);
      else if (it.fl) this.drawFollower(ctx, it.fl, t);
      else if (it.tf) this.drawTeamFollower(ctx, it.tf, t);
      else this.drawEnt(ctx, it.e, t);
    }
    this.drawLines(ctx, t);
    this.drawFx(ctx, t);
    this.labels = [];
    this.drawPortalLabels(ctx, m);
    for (const it of items) if (it.e) this.drawTags(ctx, it.e, t);
    this.drawNodeTags(ctx, t);
    this.drawGatherBar(ctx, t);
    this.placeBubbles(t);
    this.drawQuestGuide(ctx, t);
  },
  // ---------------- seta da missão (v0.30) ----------------
  // o servidor diz o próximo ponto da missão acompanhada (quests.log › guide): o alvo, se está neste mapa, ou o
  // portal do caminho até ele. À vista: uma seta pulando em cima do ponto; fora de vista: na borda, apontando.
  drawQuestGuide(ctx, t) {
    const q = typeof Game !== 'undefined' ? Game.trackedQuest() : null;
    const g = q && q.guide, me = World.me();
    if (!g || g.x == null || !me || !World.map || World.gather) return;
    const T = WORLD_TILE;
    const dist = Math.hypot(g.x - me.x, g.y - me.y);
    if (dist < 1.6) return;   // chegou
    const tx = g.x * T + 8 - this.camX, ty = g.y * T + 8 - this.camY;
    const M = 12, top = 30;   // margens (em cima fica o quadro da missão)
    const bob = Math.round(Math.sin(t / 170) * 2);
    if (tx > M && tx < this.VW - M && ty > top && ty < this.VH - M) {
      // à vista: anel no chão e a seta pulando em cima
      const k = (t / 700) % 1;
      ctx.globalAlpha = 0.85 * (1 - k);
      ctx.fillStyle = '#ffd43b';
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ctx.fillRect(Math.round(tx + Math.cos(a) * (4 + k * 7)), Math.round(ty + 3 + Math.sin(a) * (2 + k * 3)), 1, 1); }
      ctx.globalAlpha = 1;
      // acima do nome do NPC (ou logo acima do portal)
      const sp = this.guideSprite(4);
      ctx.drawImage(sp, Math.round(tx) - 8, Math.round(ty) - (g.portal ? 28 : 56) + bob);
      return;
    }
    // fora de vista: na borda, na direção do ponto
    const cxs = this.VW / 2, cys = (this.VH + top) / 2;
    const ang = Math.atan2(ty - cys, tx - cxs);
    const hx = this.VW / 2 - M, hy = (this.VH - top) / 2 - M;
    const kx = Math.abs(Math.cos(ang)) > 1e-6 ? hx / Math.abs(Math.cos(ang)) : 1e9, ky = Math.abs(Math.sin(ang)) > 1e-6 ? hy / Math.abs(Math.sin(ang)) : 1e9;
    const r = Math.min(kx, ky);
    const ax = Math.round(cxs + Math.cos(ang) * (r - Math.abs(bob))), ay = Math.round(cys + Math.sin(ang) * (r - Math.abs(bob)));
    const dir = ((Math.round(ang / (Math.PI * 2) * 16) % 16) + 16) % 16;
    ctx.drawImage(this.guideSprite(dir), ax - 8, ay - 8);
    // o nome do ponto (portal ou alvo) e a distância em células, numa plaquinha por dentro da seta
    const label = (g.portal ? g.label.replace(/^Para /, '') : g.label) + ' (' + Math.round(dist) + ')';
    const w = PixelFont.measure(label, 1, true) + 6;
    const lx = Math.round(clamp(ax - Math.cos(ang) * 18, w / 2 + 2, this.VW - w / 2 - 2)), ly = Math.round(clamp(ay - Math.sin(ang) * 16, top + 6, this.VH - 10));
    ctx.fillStyle = 'rgba(10, 16, 24, 0.78)';
    ctx.fillRect(Math.round(lx - w / 2), ly - 2, Math.round(w), 9);
    PixelFont.draw(ctx, label, lx, ly, '#ffe066', { align: 'center', small: true, outline: null, shadow: null });
  },
  // seta em pixel art numa de 16 direções (feita uma vez): dourada, clara em cima, contorno escuro
  guideSprite(dir) {
    if (!this._guideSp) this._guideSp = {};
    if (this._guideSp[dir]) return this._guideSp[dir];
    const S = 17, H = 8;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const g = c.getContext('2d');
    const a = dir / 16 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const inside = (x, y) => {
      const u = x * ca + y * sa, v = -x * sa + y * ca;
      if (u >= 0 && u <= 6.6) return Math.abs(v) <= (6.6 - u) * 0.85 + 0.3;
      return u >= -6.2 && u < 0 && Math.abs(v) <= 1.6;
    };
    const f = new Uint8Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (inside(x - H, y - H)) f[y * S + x] = 1;
    const at = (x, y) => x >= 0 && y >= 0 && x < S && y < S && f[y * S + x] === 1;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (at(x, y)) g.fillStyle = !at(x, y - 1) ? '#fff3a6' : !at(x, y + 1) ? '#c8901a' : '#ffd43b';
      else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) g.fillStyle = '#1a1408';
      else continue;
      g.fillRect(x, y, 1, 1);
    }
    this._guideSp[dir] = c;
    return c;
  },
  // ---------------- recursos das profissões ----------------
  // brilho no chão na cor da raridade (pulsa mais nos raros); já coletado por mim: apagado
  nodeGlow(ctx, n, t, x, y) {
    const rar = JOB_RARITY[n.rar] || JOB_RARITY.comum, ri = JOB_RARITY_IDS.indexOf(n.rar);
    if (n.done) return;
    const k = (Math.sin(t / (420 - ri * 50) + n.x) + 1) / 2;
    ctx.globalAlpha = 0.18 + ri * 0.05 + k * 0.12;
    ctx.fillStyle = rar.color;
    pxEllipse(ctx, x, y, 6 + ri + k, 2.4 + k * 0.6);
    ctx.globalAlpha = 1;
    // brilhos subindo nos raros, épicos e lendários
    if (ri >= 2) for (let i = 0; i < ri; i++) {
      const ph = ((t / 900 + i / ri + hash2(n.x, n.y, i)) % 1);
      ctx.globalAlpha = 1 - ph;
      ctx.fillStyle = i % 2 ? '#ffffff' : rar.color;
      ctx.fillRect(Math.round(x - 5 + hash2(n.x, i, n.y) * 10), Math.round(y - 2 - ph * 14), 1, 1);
    }
    ctx.globalAlpha = 1;
  },
  drawNode(ctx, n, t) {
    const T = WORLD_TILE;
    const x = Math.round(n.x * T + 8 - this.camX), y = Math.round(n.y * T + 13 - this.camY);
    this.nodeGlow(ctx, n, t, x, y);
    const sp = WorldArt.node(n.job, n.rar, World.map.biome, n.x * 7 + n.y);
    const born = n.born ? clamp((performance.now() - n.born) / 500, 0, 1) : 1;
    // golpe da ferramenta: o recurso treme um instante
    const hit = n.hitT && t - n.hitT < 160 ? (Math.floor((t - n.hitT) / 40) % 2 ? 1 : -1) : 0;
    ctx.globalAlpha = (n.done ? 0.4 : 1) * born;
    ctx.drawImage(sp.canvas, x - Math.round(sp.w / 2) + hit, y - sp.h + 2);
    ctx.globalAlpha = 1;
  },
  // pesca: círculos na água (na lava, bolhas) e um peixe pulando de vez em quando; água funda tem borda tracejada
  drawFishing(ctx, t) {
    const T = WORLD_TILE, m = World.map;
    for (const n of World.nodes.values()) {
      if (n.job !== 'fisher') continue;
      const x = Math.round(n.x * T + 8 - this.camX), y = Math.round(n.y * T + 9 - this.camY);
      if (x < -20 || y < -20 || x > this.VW + 20 || y > this.VH + 20) continue;
      const rar = JOB_RARITY[n.rar] || JOB_RARITY.comum;
      const lava = m.ground[n.y] && m.ground[n.y][n.x] === 'l';
      ctx.globalAlpha = n.done ? 0.35 : 1;
      for (let i = 0; i < 2; i++) {
        const ph = ((t / 1400 + i * 0.5 + (n.x * 0.37) % 1) % 1);
        const r = 2 + ph * 6;
        ctx.globalAlpha = (n.done ? 0.3 : 0.9) * (1 - ph);
        ctx.fillStyle = i ? rar.color : (lava ? '#fff0b0' : '#e2f6ff');
        for (let a = 0; a < 12; a++) { const an = a / 12 * Math.PI * 2; ctx.fillRect(Math.round(x + Math.cos(an) * r), Math.round(y + Math.sin(an) * r * 0.45), 1, 1); }
      }
      // peixe pulando (a cada ~3 s)
      const jp = ((t / 3000 + hash2(n.x, n.y, 3)) % 1);
      if (!n.done && jp < 0.16) {
        const f = jp / 0.16, jx = x - 4 + f * 8, jy = y - Math.sin(f * Math.PI) * 7;
        ctx.globalAlpha = 1;
        ctx.fillStyle = lava ? '#ff8a3a' : rar.color;
        ctx.fillRect(Math.round(jx) - 1, Math.round(jy), 3, 1);
        ctx.fillRect(Math.round(jx) + (f < 0.5 ? -2 : 2), Math.round(jy) - 1, 1, 1);
      }
      ctx.globalAlpha = 1;
      if (n.deep) {   // água funda: só com montaria que nada
        ctx.fillStyle = '#9ff5ff';
        for (let a = 0; a < 16; a += 2) { const an = a / 16 * Math.PI * 2 + t / 2000; ctx.fillRect(Math.round(x + Math.cos(an) * 9), Math.round(y + Math.sin(an) * 4), 1, 1); }
      }
    }
  },
  // nível do recurso (na cor da raridade) quando o jogador está perto
  drawNodeTags(ctx) {
    const me = World.me();
    if (!me) return;
    const T = WORLD_TILE;
    for (const n of World.nodes.values()) {
      if (n.done || Math.max(Math.abs(n.x - me.x), Math.abs(n.y - me.y)) > 7) continue;
      const x = Math.round(n.x * T + 8 - this.camX), y = Math.round(n.y * T - 9 - this.camY);
      if (x < -10 || y < -10 || x > this.VW + 10 || y > this.VH + 10) continue;
      const rar = JOB_RARITY[n.rar] || JOB_RARITY.comum;
      const txt = 'NV' + n.lv;
      // não cobre o nome de quem está por perto (nem o recurso que estou coletando)
      const w = PixelFont.measure(txt, 1, true) + 10;
      if ((World.gather && World.gather.id === n.id) || this.labels.some((l) => Math.abs(l.x - x) < (l.w + w) / 2 && Math.abs(l.y - y) < 8)) continue;
      this.labels.push({ x, y, w });
      PixelFont.draw(ctx, txt, x + 3, y, rar.color, { align: 'center', small: true, outline: '#0b1118', shadow: null });
      this.icon(ctx, n.job, x - PixelFont.measure(txt, 1, true) / 2 - 5, y, '#e8f1f2');
    }
  },
  // coleta deste jogador: barra acima da cabeça (o tempo vem do servidor)
  drawGatherBar(ctx) {
    const g = World.gather, me = World.me();
    if (!g || !me) return;
    const T = WORLD_TILE, n = World.nodes.get(g.id);
    const f = clamp((performance.now() - g.at) / g.ms, 0, 1);
    // acima do nome (o nome fica 7 px acima da cabeça; montado, mais alto)
    const fr = Avatar.frame(me.look, 's', 'idle');
    const x = this.scr(me.x * T + 8 - this.camX, true), y = this.scr(me.y * T + 12 - this.camY, true) - fr.ay + fr.top - 13 - (me.lift || 0);
    const w = 22;
    ctx.fillStyle = '#0b1118'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
    ctx.fillStyle = '#2a3440'; ctx.fillRect(x - w / 2, y, w, 3);
    ctx.fillStyle = n ? (JOB_RARITY[n.rar] || JOB_RARITY.comum).color : '#ffe07a';
    ctx.fillRect(x - w / 2, y, Math.round(w * f), 3);
    const left = Math.max(0, Math.ceil((g.ms - (performance.now() - g.at)) / 1000));
    PixelFont.draw(ctx, left + 'S', x, y - 8, '#ffffff', { align: 'center', small: true, outline: '#0b1118', shadow: null });
  },
  drawWater(ctx, m, t) {
    // brilhos na água e na lava (animação leve por cima do chão)
    const T = WORLD_TILE, cx = this.camX, cy = this.camY;
    const x0 = Math.max(0, Math.floor(cx / T)), y0 = Math.max(0, Math.floor(cy / T));
    const x1 = Math.min(m.width - 1, Math.ceil((cx + this.VW) / T)), y1 = Math.min(m.height - 1, Math.ceil((cy + this.VH) / T));
    const ph = Math.floor(t / 260);
    for (let y = y0; y <= y1; y++) {
      const row = m.ground[y];
      for (let x = x0; x <= x1; x++) {
        const ch = row[x];
        if (ch !== 'w' && ch !== 'l') continue;
        const h = hash2(x, y, ph);
        if (ch === 'w') {
          if (h > 0.35) continue;
          ctx.fillStyle = h < 0.12 ? '#e2f6ff' : '#9fd0ee';
          const px = x * T + ((h * 97) | 0) % 14, py = y * T + ((h * 53) | 0) % 14;
          ctx.fillRect(px - cx, py - cy, h < 0.2 ? 2 : 1, 1);
        } else {
          if (h > 0.5) continue;
          ctx.fillStyle = h < 0.2 ? '#fff6c8' : '#ffb13b';
          ctx.fillRect(x * T + ((h * 97) | 0) % 15 - cx, y * T + ((h * 53) | 0) % 15 - cy, 1, 1);
        }
      }
    }
  },
  drawPortals(ctx, m, t) {
    const T = WORLD_TILE, cx = this.camX, cy = this.camY;
    for (const p of m.portals) {
      const edgeX = p.x === 0 ? -1 : p.x + p.w >= m.width ? 1 : 0;
      const edgeY = p.y === 0 ? -1 : p.y + p.h >= m.height ? 1 : 0;
      const k = (Math.sin(t / 300) + 1) / 2;
      if (p.locked) {
        // caminho fechado (a história ainda não liberou): vermelho parado com cadeado
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = '#ff7a6a';
        ctx.fillRect(p.x * T - cx, p.y * T - cy, p.w * T, p.h * T);
        ctx.globalAlpha = 1;
        this.icon(ctx, 'lock', Math.round((p.x + p.w / 2) * T - cx - 2), Math.round((p.y + p.h / 2) * T - cy - 2), '#ffd0c4');
        continue;
      }
      ctx.globalAlpha = 0.25 + k * 0.25;
      ctx.fillStyle = '#7fe8ff';
      ctx.fillRect(p.x * T - cx, p.y * T - cy, p.w * T, p.h * T);
      ctx.globalAlpha = 1;
      // setas apontando para fora
      const mx = (p.x + p.w / 2) * T - cx, my = (p.y + p.h / 2) * T - cy;
      const off = Math.round(k * 2);
      ctx.fillStyle = '#eaffff';
      for (let i = -1; i <= 1; i++) {
        const ax = mx + edgeX * off + (edgeY ? i * 5 : 0), ay = my + edgeY * off + (edgeX ? i * 5 : 0);
        if (edgeX) { ctx.fillRect(ax + edgeX * 1, ay, 1, 1); ctx.fillRect(ax, ay - 1, 1, 3); ctx.fillRect(ax - edgeX, ay - 2, 1, 5); }
        else if (edgeY) { ctx.fillRect(ax, ay + edgeY, 1, 1); ctx.fillRect(ax - 1, ay, 3, 1); ctx.fillRect(ax - 2, ay - edgeY, 5, 1); }
      }
    }
  },
  // nome do destino de cada saída, encostado nela (depois dos objetos: árvores não cobrem)
  drawPortalLabels(ctx, m) {
    const T = WORLD_TILE, cx = this.camX, cy = this.camY;
    for (const p of m.portals) {
      if (!p.label) continue;
      const edgeX = p.x === 0 ? -1 : p.x + p.w >= m.width ? 1 : 0;
      const edgeY = p.y === 0 ? -1 : p.y + p.h >= m.height ? 1 : 0;
      const top = p.y * T - cy, bottom = (p.y + p.h) * T - cy, mx = (p.x + p.w / 2) * T - cx;
      let lx = mx, ly = top - 9, align = 'center';
      if (edgeX === -1) { lx = p.x * T - cx + 2; align = 'left'; }
      else if (edgeX === 1) { lx = (p.x + p.w) * T - cx - 2; align = 'right'; }
      else if (edgeY === -1) ly = bottom + 3;
      ctx.globalAlpha = 0.92;
      PixelFont.draw(ctx, p.label, lx, ly, p.locked ? '#ffb4a4' : '#eaffff', { align, small: true, outline: p.locked ? '#2a0e0e' : '#0b2430', shadow: null });
      ctx.globalAlpha = 1;
      this.labels.push({ x: align === 'left' ? lx + PixelFont.measure(p.label, 1, true) / 2 : align === 'right' ? lx - PixelFont.measure(p.label, 1, true) / 2 : lx, y: ly, w: PixelFont.measure(p.label, 1, true) + 4 });
    }
  },
  drawMarker(ctx, t) {
    const mk = this.marker;
    if (!mk) return;
    const age = (t - mk.t) / 1000;
    if (age > 1.2) { this.marker = null; return; }
    const T = WORLD_TILE;
    const x = mk.x * T + 8 - this.camX, y = mk.y * T + 11 - this.camY;
    const r = 3 + age * 5;
    ctx.globalAlpha = 1 - age / 1.2;
    ctx.fillStyle = mk.bad ? '#ff7a6a' : '#ffe07a';
    for (let a = 0; a < 8; a++) { const an = a / 8 * Math.PI * 2; ctx.fillRect(Math.round(x + Math.cos(an) * r), Math.round(y + Math.sin(an) * r * 0.5), 1, 1); }
    ctx.globalAlpha = 1;
  },
  drawEnt(ctx, e, t) {
    const T = WORLD_TILE;
    const fx = this.scr(e.x * T + 8 - this.camX, e.me), fy = this.scr(e.y * T + 12 - this.camY, e.me);
    if (fx < -40 || fy < -10 || fx > this.VW + 40 || fy > this.VH + 60) return;
    const moving = World.moving(e);
    if (e.kind === 'boss') {
      if (e.st === 'dead') return;
      // chefe: enorme, com uma aura pulsando no chão (vermelha; azul na sala de espera). Passeia devagar
      // (passadas pesadas: quem está perto sente a tela tremer, ver bossQuake)
      if (e.dir === 'e' || e.dir === 'ne' || e.dir === 'se') e.hx = 1; else if (e.dir === 'w' || e.dir === 'nw' || e.dir === 'sw') e.hx = -1;
      const hx = e.hx || 1;
      const view = !moving ? 'fr' : e.dir === 's' ? (hx > 0 ? 'fr' : 'fl') : e.dir === 'n' ? (hx > 0 ? 'br' : 'bl') : this.MON_VIEW[e.dir] || 'fr';
      const fly = Models.flies(e.mon);
      const pose = fly ? this.flapPose(t, 1.5, 0) : moving ? this.stepOf(e.mon, e.walkPh) : (t / 1000) % 1.6 < 0.8 ? 'idle' : 'breath';
      const f = MonsterSprites.get(e.mon, view, pose);
      const base = MonsterSprites.frame(e.mon, view, 'idle');
      const rx = Math.max(8, (base.right - base.left) * (Models.hovers(e.mon) ? 0.34 : 0.45));
      const k = (Math.sin(t / 260) + 1) / 2;
      ctx.globalAlpha = 0.25 + k * 0.2;
      ctx.fillStyle = e.st === 'lobby' ? '#5fd4ff' : '#ff4d3a';
      pxEllipse(ctx, fx, fy + 1, rx + 3 + k * 2, 3.5 + k);
      ctx.globalAlpha = e.st === 'fight' ? 0.55 : 1;
      // chefe da água (a Dama das Águas): o corpo enrolado embaixo d'água, só o pescoço e a cabeça de fora
      if (this.onWater(e)) this.drawInWater(ctx, f, base, fx, fy, t, 0, Models.slithers(e.mon) ? 0.16 : 0.3, e.st === 'fight' ? 0.55 : 1);
      else {
        this.monShadow(ctx, e.mon, view, fx, fy, base);
        // (v0.32) os anéis de A Verdade em volta do olho, girando pelo tempo (iguais para qualquer lado que ele olhe)
        const ov = Models.overlay(e.mon), og = ov && Models.overlayGeo(e.mon, (MonsterSprites.POSES[pose] || {}).sq);
        const ovo = og ? { cx: fx, cy: fy + og.dy, r: og.r, t: t / 1000, alpha: ctx.globalAlpha } : null;
        if (ovo) ov(ctx, Object.assign({ layer: 'back' }, ovo));
        ctx.drawImage(f.canvas, fx - f.ax, fy - f.ay);
        if (ovo) ov(ctx, Object.assign({ layer: 'front' }, ovo));
      }
      ctx.globalAlpha = 1;
      return;
    }
    if (e.kind === 'monster') {
      if (e.dir === 'e' || e.dir === 'ne' || e.dir === 'se') e.hx = 1; else if (e.dir === 'w' || e.dir === 'nw' || e.dir === 'sw') e.hx = -1;
      const hx = e.hx || 1;
      const view = e.dir === 's' ? (hx > 0 ? 'fr' : 'fl') : e.dir === 'n' ? (hx > 0 ? 'br' : 'bl') : this.MON_VIEW[e.dir] || 'fr';
      const fly = Models.flies(e.mon);
      const pose = fly ? this.flapPose(t, 2.4, e.walkPh) : moving ? this.stepOf(e.mon, e.walkPh) : ((t / 1000 + e.walkPh) % 1.4 < 0.7 ? 'idle' : 'breath');
      const f = MonsterSprites.get(e.mon, view, pose);
      const base = MonsterSprites.frame(e.mon, view, 'idle');
      const born = e.born ? clamp((performance.now() - e.born) / 600, 0, 1) : 1;
      ctx.globalAlpha = (e.st === 'fight' ? 0.55 : 1) * born;
      // peixe (raça aquática) na água funda: nadando, com o corpo meio embaixo d'água
      if (this.onWater(e)) this.drawInWater(ctx, f, base, fx, fy, t, e.walkPh, 0.3, ctx.globalAlpha);
      else {
        this.monShadow(ctx, e.mon, view, fx, fy, base);
        ctx.drawImage(f.canvas, fx - f.ax, fy - f.ay);
      }
      ctx.globalAlpha = 1;
      return;
    }
    // parado: respira e pisca (cada personagem numa fase própria, para não piscarem juntos)
    if (e.idlePh == null) e.idlePh = (hashString(String(e.id)) % 997) / 997 * 3.7;
    e.lift = 0;
    // coletando: o golpe da profissão (ferramenta na mão, virado para o recurso)
    const ws = e.st === 'gather' && !moving ? this.workState(e, t) : null;
    if (ws) { e.dir = this.gatherDir(e); this.workTick(e, ws, t); }
    // aura (cosmético em uso, v0.30): anel brilhando embaixo do treinador, que todos veem
    const ride = e.mt && typeof Mounts !== 'undefined' && Mounts.def(e.mt) && !(Mounts.def(e.mt).boat && !this.onWater(e));
    const auraR = ride ? Math.max(9, Mounts.def(e.mt).shadow + 2) : 8;
    if (e.au) drawAuraRing(ctx, e.au, fx, fy + 1, auraR, 3, t / 1000, hashString(String(e.id)) % 97, 'back');
    // montado: a montaria e o treinador juntos (o barco só aparece na água: em terra, o treinador anda a pé)
    if (ride) { this.drawMount(ctx, e, t, fx, fy, ws); if (e.au) drawAuraRing(ctx, e.au, fx, fy + 1, auraR, 3, t / 1000, hashString(String(e.id)) % 97, 'front'); return; }
    const pose = moving ? ['walkA', 'passA', 'walkB', 'passB'][Math.floor(e.walkPh * 2) & 3] : ws ? this.workPose(e, ws) : Avatar.idlePose(t, e.idlePh);
    const f = Avatar.get(e.look, e.dir, pose);
    this.avatarShadow(ctx, e.look, e.dir, fx, fy);
    ctx.drawImage(f.canvas, fx - f.ax, fy - f.ay);
    if (e.au) drawAuraRing(ctx, e.au, fx, fy + 1, auraR, 3, t / 1000, hashString(String(e.id)) % 97, 'front');
    if (ws && ws.tool === 'rod') this.castLine(e, ws, t, fx, fy, pose);
  },
  // ---------------- trabalho das profissões (só na tela) ----------------
  // picareta, machado e enxada: preparar (fase 0) -> golpe (1, o impacto no fim da preparação) -> voltar (2);
  // period = um golpe (ms), a = fim da preparação, b = duração do golpe (frações). A vara de pesca lança,
  // espera com a linha na água e, no fim da espera (o meu jogador), puxa o peixe.
  WORK: {
    miner: { tool: 'pick', period: 780, a: 0.44, b: 0.24 },
    lumberjack: { tool: 'axe', period: 840, a: 0.46, b: 0.22 },
    farmer: { tool: 'hoe', period: 960, a: 0.4, b: 0.3 },
    fisher: { tool: 'rod' },
  },
  // para onde olha quem coleta: para o recurso, mas sempre de lado ou na diagonal (de frente ou de costas o golpe
  // some atrás do corpo); olhando para o oeste a ferramenta vai na mão esquerda, do lado da câmera
  gatherDir(e) {
    const g = e.gat, d = Avatar.dirOf(g.x - Math.round(e.x), g.y - Math.round(e.y)) || e.dir;
    return d === 's' || d === 'n' ? d + (g.west ? 'w' : 'e') : d;
  },
  workPose(e, ws, ride) {
    const left = e.dir === 'w' || e.dir === 'sw' || e.dir === 'nw';
    const pose = (ride ? 'ride.' : '') + 'work.' + ws.tool + '.' + ws.phase + '.' + ws.tier + (left ? '.l' : '');
    // as 3 fases desta direção ficam prontas logo no começo (a fila da tela faz aos poucos)
    const wk = ws.tool + ws.tier + e.dir + (ride ? 'r' : '');
    if (e.gat && e.gat.warm !== wk) {
      e.gat.warm = wk;
      for (let i = 0; i < 3; i++) {
        const p = (ride ? 'ride.' : '') + 'work.' + ws.tool + '.' + i + '.' + ws.tier + (left ? '.l' : '');
        if (ride) Avatar.getRaw(e.look, e.dir, p); else Avatar.get(e.look, e.dir, p);
      }
    }
    return pose;
  },
  workState(e, t) {
    const W = this.WORK[e.job];
    if (!W || !e.gat) return null;
    const me = e.me && World.gather ? World.gather : null;
    const tier = me && Game.s ? (bestTool(Game.s, e.job) || { lv: e.gat.tl }).lv : e.gat.tl;
    const el = Math.max(0, t - e.gat.t0);
    if (W.tool === 'rod') {
      const left = me ? me.ms - (t - me.at) : Infinity;
      const pull = left < 620;
      return { tool: 'rod', tier, phase: pull ? 2 : el < 360 ? 0 : 1, el, cast: el >= 360, pull, hits: el >= 560 ? 1 : 0 };
    }
    const cyc = el / W.period, f = cyc - Math.floor(cyc);
    return { tool: W.tool, tier, phase: f < W.a ? 0 : f < W.a + W.b ? 1 : 2, hits: Math.floor(cyc - W.a) + 1 };
  },
  // impactos: lascas e faíscas saem do recurso, que treme; o som só do meu
  workTick(e, ws, t) {
    if (!e.gat || ws.hits <= e.gat.hits) return;
    e.gat.hits = ws.hits;
    const T = WORLD_TILE, x = e.gat.x * T + 8, y = e.gat.y * T + 9;
    const n = World.nodeAt(e.gat.x, e.gat.y);
    if (n) n.hitT = t;
    const R = (a, b) => a + Math.random() * (b - a);
    const add = (o) => this.fx.push(Object.assign({ x, y, t: performance.now(), g: 0, s: 1 }, o));
    if (e.job === 'miner') {
      for (let i = 0; i < 4; i++) add({ vx: R(-55, 55), vy: R(-95, -40), g: 120, life: R(160, 280), c: i % 2 ? '#fff6b0' : '#ffd84a' });
      for (let i = 0; i < 3; i++) add({ vx: R(-35, 35), vy: R(-70, -35), g: 340, life: R(380, 520), c: i % 2 ? '#9aa4ae' : '#6c7480', s: 2 });
    } else if (e.job === 'lumberjack') {
      for (let i = 0; i < 4; i++) add({ y: y - 4, vx: R(-50, 50), vy: R(-80, -30), g: 320, life: R(380, 560), c: i % 2 ? '#e2b47a' : '#a87a4a', s: i % 2 ? 2 : 1 });
      if (Math.random() < 0.7) add({ y: y - 12, vx: R(-14, 14), vy: R(-10, 6), g: 30, life: R(800, 1100), c: '#7ed36a', s: 2 });
    } else if (e.job === 'farmer') {
      for (let i = 0; i < 5; i++) add({ y: y + 1, vx: R(-45, 45), vy: R(-75, -30), g: 330, life: R(360, 520), c: i % 2 ? '#7a5434' : '#a0784c', s: i < 2 ? 2 : 1 });
      add({ y: y - 3, vx: R(-20, 20), vy: R(-60, -40), g: 200, life: 500, c: '#9bd14f', s: 1 });
    } else if (e.job === 'fisher') {
      for (let i = 0; i < 6; i++) add({ vx: Math.cos(i) * 26, vy: R(-40, -15), g: 160, life: R(260, 380), c: '#e2f6ff' });
    }
    if (e.me) Sound.play({ miner: 'mine', lumberjack: 'chop', farmer: 'dig', fisher: 'cast' }[e.job] || 'hit');
  },
  // pesca: linha da ponta da vara até a boia (que balança na água); puxando, a boia vem para perto
  castLine(e, ws, t, ax, ay, pose, base) {
    if (!ws.cast || !e.gat) return;
    const tip = Avatar.tipOf(e.dir, pose);
    if (!tip) return;
    const T = WORLD_TILE;
    const bx = e.gat.x * T + 8 - this.camX, by = e.gat.y * T + 9 - this.camY;
    const o = base || [ax, ay];
    this.lines.push({ x1: o[0] + tip[0], y1: o[1] + tip[1], x2: bx, y2: by, pull: ws.pull, el: ws.el, t });
  },
  drawLines(ctx, t) {
    for (const L of this.lines) {
      // a boia: balança; mergulha de vez em quando (beliscada); puxando, desliza para a vara
      const k = L.pull ? 0.35 : 0;
      const dip = !L.pull && Math.sin(t / 900 + L.x2) > 0.93 ? 2 : 0;
      const bx = Math.round(lerp(L.x2, L.x1, k)), by = Math.round(lerp(L.y2, L.y1, k) + Math.sin(t / 320) * (L.pull ? 0 : 1) + dip);
      // linha com barriga (curva) da ponta até a boia
      const mx = (L.x1 + bx) / 2, my = Math.max(L.y1, by) + (L.pull ? 1 : 4);
      const n = Math.max(6, Math.round(Math.hypot(bx - L.x1, by - L.y1)));
      ctx.fillStyle = 'rgba(236,236,226,0.85)';
      for (let i = 0; i <= n; i++) {
        const u = i / n, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
        ctx.fillRect(Math.round(a * L.x1 + b * mx + c * bx), Math.round(a * L.y1 + b * my + c * by), 1, 1);
      }
      // anéis na água em volta da boia
      const ph = ((t / 1300) + (L.x2 % 7) / 7) % 1;
      ctx.globalAlpha = 0.7 * (1 - ph);
      ctx.fillStyle = '#e2f6ff';
      const r = 2 + ph * 5;
      for (let a = 0; a < 10; a++) { const an = a / 10 * Math.PI * 2; ctx.fillRect(Math.round(bx + Math.cos(an) * r), Math.round(by + 1 + Math.sin(an) * r * 0.45), 1, 1); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#10141c'; ctx.fillRect(bx - 1, by - 2, 3, 4);
      ctx.fillStyle = '#ff4a3a'; ctx.fillRect(bx, by - 1, 1, 1);
      ctx.fillStyle = '#f4f4ec'; ctx.fillRect(bx, by, 1, 1);
    }
    this.lines = [];
  },
  // coletou (o meu): o recurso salta do lugar até o treinador; na pesca, o peixe pula da água
  onGathered(m) {
    const me = World.me(), n = World.nodes.get(m.id);
    if (!me || !n) return;
    const T = WORLD_TILE, rar = JOB_RARITY[n.rar] || JOB_RARITY.comum;
    const x = n.x * T + 8, y = n.y * T + 8, tx = me.x * T + 8, ty = me.y * T - 6 - (me.lift || 0);
    const now = performance.now();
    this.fx.push({ x, y, vx: (tx - x) / 0.5, vy: (ty - y) / 0.5 - 90, g: 360, t: now, life: 500, c: n.job === 'fisher' ? '#7fb8e0' : rar.color, s: 3 });
    if (n.job === 'fisher') {
      for (let i = 0; i < 8; i++) this.fx.push({ x, y, vx: Math.cos(i * 0.8) * 34, vy: -30 - Math.random() * 40, g: 200, t: now, life: 420, c: '#e2f6ff', s: 1 });
      Sound.play('splash');
    }
  },
  // montaria (sela do Domador): criatura própria (js/models/mounts.js) com o treinador sentado, desenhados à
  // parte e juntados pela profundidade. Correndo, o quadro anda com a distância (gait.stride células por
  // ciclo); parada, respira e pisca; na água funda nada com só o lombo de fora (e rema devagar parada); as
  // aladas voam baixo enquanto andam
  // a célula de agora é água funda?
  onWater(e) {
    const m = World.map, cx = Math.round(e.x), cy = Math.round(e.y);
    return !!(m && m.ground[cy] && m.ground[cy][cx] === 'w');
  },
  // dá para pisar na célula de agora? (fora: água, objeto, lava, penhasco, nuvens... onde só se fica voando)
  onGround(e) {
    const m = World.map, cx = Math.round(e.x), cy = Math.round(e.y);
    return !!(m && World.walk && cx >= 0 && cy >= 0 && cx < m.width && cy < m.height && World.walk[cy * m.width + cx] === 1);
  },
  // montado numa sela que voa: no ar o tempo todo, andando ou parado (v0.33: por cima dos objetos; v0.49, pedido do dono
  // do jogo: parada em chão firme ela pousava), menos a que também nada quando está na água funda (nadando)
  airborne(e) {
    if (e.kind !== 'player' || !e.fl || !e.mt || typeof Mounts === 'undefined') return false;
    const d = Mounts.def(e.mt);
    return !!(d && d.fly && !(d.swim && this.onWater(e)));
  },
  drawMount(ctx, e, t, fx, fy, ws) {
    const d = Mounts.def(e.mt), moving = World.moving(e);
    const water = this.onWater(e);
    const wet = !!(d.swim && water);
    // quem voa nunca pousa (v0.49, pedido do dono do jogo: "montarias que voam não devem andar no chão"): as aladas
    // paradas batem as asas no lugar (Mounts.hoverPose), em chão firme, na água ou em cima de um obstáculo (árvore,
    // pedra, casa, penhasco: aí sem sombra, que cairia por cima dele); as que flutuam pairam no quadro parado
    const overObstacle = !water && !!d.fly && !this.onGround(e);
    const hovering = !wet && (Mounts.flaps(e.mt) || (water && !!(d.fly || d.hover)));
    const cells = e.walkPh / 2;
    let mpose, rpose;
    const idle = Avatar.idlePose(t, e.idlePh);
    // o barco parado rema devagar (swimI = os remos descansando, na metade do tempo)
    if (wet) mpose = !moving && d.boat && (t / 2600 + e.idlePh) % 2 < 1 ? 'swimI' : 'swim' + ((Math.floor((moving ? cells / d.gait.stride : t / 2600 + e.idlePh) * Mounts.SWIM) % Mounts.SWIM) + Mounts.SWIM) % Mounts.SWIM;
    else if (moving) mpose = 'run' + ((Math.floor(cells / d.gait.stride * Mounts.RUN) % Mounts.RUN) + Mounts.RUN) % Mounts.RUN;
    else if (hovering) mpose = Mounts.hoverPose(t, e.idlePh);
    else {
      const s2 = t / 1000 + e.idlePh * 1.7;
      mpose = s2 % 4.9 < 0.14 ? 'blink' : idle === 'breath' ? 'breath' : 'idle';
    }
    if (ws) rpose = this.workPose(e, ws, true);
    else rpose = moving ? 'ride' : idle === 'idle' ? 'ride' : 'ride.' + idle;
    // os passos da direção de agora ficam prontos antes de precisar (montado e parado)
    if (!moving && e._warm !== e.mt + e.dir + wet) {
      e._warm = e.mt + e.dir + wet;
      if (wet) for (let i = 0; i < Mounts.SWIM; i++) Mounts.get(e.mt, e.dir, 'swim' + i);
      else for (let i = 0; i < Mounts.RUN; i++) Mounts.get(e.mt, e.dir, 'run' + i);
    }
    const f = Mounts.ride(e.look, e.mt, e.dir, mpose, rpose);
    const flying = !wet && !!(d.fly || d.hover);   // no ar (as que flutuam, também paradas)
    if (wet) {
      // linha da água: anéis em volta (mais largos andando: a esteira)
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#e2f6ff';
      const r = d.shadow + (moving ? 2 : 0);
      for (let a = 0; a < 16; a++) { const an = a / 16 * Math.PI * 2 + t / 700; ctx.fillRect(Math.round(fx + Math.cos(an) * r), Math.round(fy + Math.sin(an) * 2), 1, 1); }
      if (moving) for (let i = 0; i < 4; i++) { const ph = ((t / 500 + i / 4) % 1); ctx.globalAlpha = 0.6 * (1 - ph); ctx.fillRect(Math.round(fx - Math.cos(i) * (r + ph * 6)), Math.round(fy + 1 + ph * 2), 2, 1); }
      ctx.globalAlpha = 1;
    } else if (!overObstacle) {
      // a sombra fica no chão (em cima de um obstáculo, ela cairia por cima dele: sem sombra). v0.49: a do modelo da
      // montaria (js/shadows.js); quem voa bate as asas no ar, com a sombra do voo (mais clara)
      const sh = typeof Shadows !== 'undefined' ? Shadows.mount(e.mt, e.dir, Mounts.flaps(e.mt) ? 'run0' : 'idle') : null;
      if (sh !== null && sh !== undefined) Shadows.draw(ctx, sh, fx, fy);
      else if (typeof Shadows !== 'undefined') Shadows.draw(ctx, Shadows.blob(flying ? d.shadow * 0.75 : d.shadow), fx, fy, flying ? 0.6 : 1);
      else { ctx.fillStyle = flying ? 'rgba(12,24,12,0.22)' : 'rgba(12,24,12,0.35)'; pxEllipse(ctx, fx, fy + 1, flying ? d.shadow * 0.75 : d.shadow, flying ? 1.8 : 2.4); }
    }
    ctx.drawImage(Mounts.canvasOf(f), fx - f.ax, fy - f.ay);
    // o nome sobe para ficar em cima da cabeça de quem monta (pela cabeça do treinador, não pelo topo do quadro, que
    // pula com as asas batendo: v0.49, quem voa bate as asas o tempo todo)
    const fa = Avatar.frame(e.look, 's', 'idle'), rf = Avatar.getRaw(e.look, e.dir, rpose);
    e.lift = Math.max(0, (f.ay - f.tipAt[1]) + (rf.ay - rf.top) - (fa.ay - fa.top));
    if (ws && ws.tool === 'rod') this.castLine(e, ws, t, fx, fy, rpose, [fx - f.ax + f.tipAt[0], fy - f.ay + f.tipAt[1]]);
  },
  // voadores: batida de asas contínua (hz batidas por segundo; ph desencontra um do outro), quadros do ciclo de voo
  flapPose(t, hz, ph) { return MonsterSprites.flapPose(t / 1000 * hz + (ph || 0)); },
  // quadro do passo de um monstro andando no mapa (walkPh sobe 2 por célula andada): os de quatro patas pela passada de
  // cada um (v0.48: Models.stepLength, a pata parada no chão acompanha o chão), os outros num ciclo por célula
  stepOf(mon, walkPh) { return MonsterSprites.stepPose(mon, Models.quad(mon) ? walkPh * WORLD_TILE / 2 / Models.stepLength(mon) : walkPh / 2); },
  // ---------------- a fila de monstros da equipe atrás do treinador (v0.46) ----------------
  // distância (px) que dois da fila precisam para um não ficar por cima do outro, pela direção entre eles (ux, uy: de
  // quem vem atrás para quem vai na frente, na tela): de lado contam as larguras; para cima ou para baixo, a altura de
  // quem fica mais embaixo na tela (o que aparece na frente). FO_GAP: o espaço que sobra entre os dois (v0.47, pedido
  // do dono do jogo, "estão ficando um pouco longe uns dos outros": era 4 px e a busca em passos largos somava até 2)
  FO_GAP: 1,
  foNeed(a, b, ux, uy) {
    const M = this.FO_GAP, w = a.hw + b.hw + M, H = (uy > 0 ? a.h : b.h) + M;
    const ax = Math.abs(ux), ay = Math.abs(uy);
    return Math.min(ax > 1e-3 ? w / ax : Infinity, ay > 1e-3 ? H / ay : Infinity);
  },
  // meia largura e altura (px) de quem anda na fila: o treinador (montado ou a pé) ou um monstro (de frente ou de lado)
  foSize(e, look) {
    if (!look) {
      const md = e.mt && typeof Mounts !== 'undefined' ? Mounts.def(e.mt) : null;
      const fa = Avatar.frame(e.look, 's', 'idle');
      return { hw: md ? md.shadow + 2 : 7, h: (fa.ay - fa.top) + (md ? 8 : 0) };
    }
    const f1 = MonsterSprites.frame(look, 'fr', 'idle'), f2 = MonsterSprites.frame(look, 'sr', 'idle');
    return { hw: Math.max(f1.right - f1.left, f2.right - f2.left) / 2 + 0.5, h: Math.max(f1.ay - f1.top, f2.ay - f2.top) };
  },
  // onde cada monstro da fila está agora: pelo rastro do treinador, no primeiro ponto em que ele já não fica por cima
  // do da frente (o espaço muda devagar quando a fila vira, para ninguém dar pulos); andando, vira para onde anda
  followers(e) {
    const out = [];
    if (!e.fo || !e.ftr) return out;
    const T = WORLD_TILE, now = performance.now(), dt = clamp((now - (e.foT || now)) / 1000, 0, 0.1);
    e.foT = now;
    if (!e.fgap || e.fgap.length !== e.fo.length) {
      e.fgap = e.fo.map(() => null); e.fprev = e.fo.map(() => null); e.fph = e.fo.map((_, i) => i * 1.3);
      e.fdir = e.fo.map(() => e.dir || 's'); e.fhx = e.fo.map(() => 1);
    }
    let S = 0, ax = e.x, ay = e.y, prev = this.foSize(e, null);
    for (let i = 0; i < e.fo.length; i++) {
      const look = e.fo[i], size = this.foSize(e, look);
      // o primeiro ponto do rastro em que ele não fica por cima do da frente: passos de 0,12 célula e, achado, volta
      // em passos de 0,03 (meio pixel) até o mais perto que ainda serve. Nenhum serve (o rastro dobrou sobre si, como
      // quando o treinador chega num mapa e anda para o lado da fila): o ponto mais longe do da frente
      const room = (g) => {
        const b = World.trailAt(e, S + g);
        const dx = (ax - b.x) * T, dy = (ay - b.y) * T, d = Math.hypot(dx, dy);
        return d > 1e-6 ? d / this.foNeed(prev, size, dx / d, dy / d) : 0;
      };
      let want = -1, far = 0.4, farR = -1;
      for (let g = 0.4; g <= 4; g += 0.12) {
        const r = room(g);
        if (r >= 1) { want = g; break; }
        if (r > farR) { farR = r; far = g; }
      }
      if (want < 0) want = far;
      else while (want > 0.4 && room(want - 0.03) >= 1) want -= 0.03;
      e.fgap[i] = e.fgap[i] == null ? want : e.fgap[i] + (want - e.fgap[i]) * Math.min(1, dt * 10);
      S += e.fgap[i];
      const q = World.trailAt(e, S);
      const pv = e.fprev[i], moved = pv ? Math.hypot(q.x - pv.x, q.y - pv.y) : 0;
      e.fprev[i] = { x: q.x, y: q.y };
      // as passadas (e a batida das asas) no ritmo de um monstro andando no mapa, MONSTER_SPEED (v0.49.1, pedido do dono
      // do jogo: "estão andando em um ritmo acelerado demais, eles deveriam andar com a velocidade de animação padrão
      // independente da velocidade do jogador"): a fila anda na velocidade do treinador (a pé, quase o dobro de um
      // monstro; montado, mais ainda), mas as pernas não aceleram junto. Mais devagar que isso, pela distância andada
      e.fph[i] += Math.min(moved, dt * MONSTER_SPEED) * 2;
      if (moved > 0.002 && (q.dx || q.dy)) {
        const nd = Avatar.dirOf(Math.sign(Math.round(q.dx * 10)), Math.sign(Math.round(q.dy * 10)));
        if (nd) e.fdir[i] = nd;
        if (q.dx > 0.01) e.fhx[i] = 1; else if (q.dx < -0.01) e.fhx[i] = -1;
      }
      out.push({ e, i, look, x: q.x, y: q.y, dir: e.fdir[i], hx: e.fhx[i], moving: moved > 0.002, ph: e.fph[i] });
      ax = q.x; ay = q.y; prev = size;
    }
    return out;
  },
  drawTeamFollower(ctx, q, t) {
    const T = WORLD_TILE, look = q.look;
    const fx = this.scr(q.x * T + 8 - this.camX, q.e.me), fy = this.scr(q.y * T + 12 - this.camY, q.e.me);
    if (fx < -48 || fy < -10 || fx > this.VW + 48 || fy > this.VH + 72) return;
    const hx = q.hx || 1;
    const view = q.dir === 's' ? (hx > 0 ? 'fr' : 'fl') : q.dir === 'n' ? (hx > 0 ? 'br' : 'bl') : this.MON_VIEW[q.dir] || 'fr';
    const pose = Models.flies(look) ? this.flapPose(t, 2.4, q.ph) : q.moving ? this.stepOf(look, q.ph) : ((t / 1000 + q.ph) % 1.4 < 0.7 ? 'idle' : 'breath');
    const f = MonsterSprites.get(look, view, pose);
    const base = MonsterSprites.frame(look, view, 'idle');
    const alpha = q.e.st === 'fight' ? 0.55 : 1;
    ctx.globalAlpha = alpha;
    if (this.onWater(q)) this.drawInWater(ctx, f, base, fx, fy, t, q.ph, 0.3, alpha);
    else {
      this.monShadow(ctx, look, view, fx, fy, base);
      ctx.drawImage(f.canvas, fx - f.ax, fy - f.ay);
    }
    ctx.globalAlpha = 1;
  },
  // companheiro do bando: mesmo passo e direção do líder, um pouco mais escuro (fica em segundo plano)
  drawFollower(ctx, fl, t) {
    const e = fl.e, look = e.pack.looks[fl.i], q = fl.q, T = WORLD_TILE;
    if (!look) return;
    const fx = Math.round(q.x * T + 8 - this.camX), fy = Math.round(q.y * T + 12 - this.camY);
    if (fx < -40 || fy < -10 || fx > this.VW + 40 || fy > this.VH + 60) return;
    const hx = e.hx || 1;
    const view = e.dir === 's' ? (hx > 0 ? 'fr' : 'fl') : e.dir === 'n' ? (hx > 0 ? 'br' : 'bl') : this.MON_VIEW[e.dir] || 'fr';
    const ph = e.walkPh + 0.7 + fl.i * 1.3;
    const pose = Models.flies(look) ? this.flapPose(t, 2.4, ph) : e.path ? this.stepOf(look, ph) : ((t / 1000 + ph) % 1.4 < 0.7 ? 'idle' : 'breath');
    const f = MonsterSprites.get(look, view, pose);
    const base = MonsterSprites.frame(look, view, 'idle');
    const born = e.born ? clamp((performance.now() - e.born) / 600, 0, 1) : 1;
    ctx.globalAlpha = (e.st === 'fight' ? 0.45 : 0.9) * born;
    if (this.onWater(q)) this.drawInWater(ctx, f, base, fx, fy, t, ph, 0.3, ctx.globalAlpha);
    else {
      this.monShadow(ctx, look, view, fx, fy, base);
      ctx.drawImage(f.canvas, fx - f.ax, fy - f.ay);
    }
    ctx.globalAlpha = 1;
  },
  // ---------------- sombras (v0.49, js/shadows.js) ----------------
  // a do próprio modelo (mais escura onde o corpo encosta no chão, clara onde ele passa alto ou voa), escurecendo o
  // chão; enquanto ela não fica pronta, a mancha do tamanho do quadro parado (base). Páginas sem js/shadows.js: a elipse
  monShadow(ctx, mon, view, fx, fy, base) {
    const floats = Models.hovers(mon);
    const rx = Math.max(5, (base.right - base.left) * (floats ? 0.26 : 0.34));
    if (typeof Shadows === 'undefined') { ctx.fillStyle = 'rgba(12,24,12,0.35)'; pxEllipse(ctx, fx, fy + 1, rx, 2.2); return; }
    const sh = Shadows.monster(mon, view);
    Shadows.draw(ctx, sh === undefined ? Shadows.blob(rx, floats ? 0.36 : 0.42) : sh, fx, fy, sh === undefined && floats ? 0.6 : 1);
  },
  avatarShadow(ctx, look, dir, fx, fy) {
    if (typeof Shadows === 'undefined') { ctx.fillStyle = 'rgba(12,24,12,0.35)'; pxEllipse(ctx, fx, fy + 1, 6, 2); return; }
    const sh = Shadows.avatar(look, dir);
    Shadows.draw(ctx, sh === undefined ? Shadows.blob(6) : sh, fx, fy);
  },
  // na água funda (v0.29: peixes, bandos de peixes e a Dama das Águas): quem flutua desce até a barriga encostar
  // na água; a parte de baixo (sink: fração da altura) fica embaixo da linha da água, apagada e azulada, com anéis
  // em volta da linha. f: o quadro de agora; base: o quadro parado (tamanho estável); alpha: transparência do corpo
  drawInWater(ctx, f, base, fx, fy, t, ph, sink, alpha) {
    const H = base.bottom - base.top + 1;
    const gap = Math.max(0, f.ay - f.bottom - 1);
    const bob = Math.round(Math.sin(t / 420 + (ph || 0) * 1.7));
    const dy = gap + Math.round(H * sink) + bob;
    const y0 = fy - f.ay + dy;                                   // topo do quadro, já afundado
    const cut = clamp(fy + 1 - y0, 0, f.h);                     // linhas do quadro acima da linha da água
    const half = Math.max(5, Math.round((base.right - base.left) * 0.42));
    // por baixo d'água: o corpo apagado e a sombra azul-escura
    ctx.save();
    ctx.globalAlpha = 0.28 * alpha;
    ctx.fillStyle = '#0b2a48';
    pxEllipse(ctx, fx, fy + 2, half, 2.4);
    ctx.globalAlpha = 0.22 * alpha;
    if (cut < f.h) ctx.drawImage(f.canvas, 0, cut, f.w, f.h - cut, fx - f.ax, y0 + cut, f.w, f.h - cut);
    // por cima: o que fica fora d'água
    ctx.globalAlpha = alpha;
    if (cut > 0) ctx.drawImage(f.canvas, 0, 0, f.w, cut, fx - f.ax, y0, f.w, cut);
    // anéis na linha da água
    ctx.globalAlpha = 0.7 * alpha;
    ctx.fillStyle = '#e2f6ff';
    const n = 10 + Math.round(half / 2);
    for (let a = 0; a < n; a++) {
      const an = a / n * Math.PI * 2 + t / 900 + (ph || 0);
      if (Math.sin(an) < -0.2 && (a & 1)) continue;             // atrás do corpo, mais falhado
      ctx.fillRect(Math.round(fx + Math.cos(an) * half), Math.round(fy + 1 + Math.sin(an) * 2), 1, 1);
    }
    const r2 = half + 2 + ((t / 600 + (ph || 0)) % 1) * 4;     // anel que se abre devagar
    ctx.globalAlpha = 0.35 * alpha * (1 - ((t / 600 + (ph || 0)) % 1));
    for (let a = 0; a < 14; a++) { const an = a / 14 * Math.PI * 2; ctx.fillRect(Math.round(fx + Math.cos(an) * r2), Math.round(fy + 1 + Math.sin(an) * 2.6), 1, 1); }
    ctx.restore();
  },
  icon(ctx, name, x, y, color) {
    const rows = this.ICONS[name];
    ctx.fillStyle = '#10141c';
    for (let j = -1; j <= rows.length; j++) for (let i = -1; i <= rows[0].length; i++) {
      const on = (a, b) => rows[b] && rows[b][a] === '#';
      if (!on(i, j) && (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1))) ctx.fillRect(x + i, y + j, 1, 1);
    }
    ctx.fillStyle = color;
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') ctx.fillRect(x + i, y + j, 1, 1); });
  },
  // teto das lutas (LEVEL_CAP): o nível mais alto que a equipe (sem nocaute) consegue enfrentar; monstros e chefes
  // acima dele aparecem com o nível em vermelho (o servidor confere de novo ao abordar e ao começar a luta)
  faceCap() { return this.teamLevels().v; },
  teamLevels() {
    const now = performance.now();
    if (!this._cap || now - this._cap.at > 1000) {
      const lv = Game.teamMons().filter((m) => !m.ko).map((m) => m.level || 1);
      this._cap = { at: now, lv, v: lv.length ? Math.max(...lv) + LEVEL_CAP : 0 };
    }
    return this._cap;
  },
  // cor do nível de monstros e chefes no mapa: vermelho = forte demais (teto das lutas); cinza = não dá XP a nenhum
  // monstro da equipe; apagado = XP menor mesmo escolhendo bem quem luta (levelXpMult, pela melhor escolha possível)
  levelColor(level, normal) {
    const { lv, v } = this.teamLevels();
    if (level > v) return '#ff6a5a';
    const can = lv.filter((l) => l + LEVEL_CAP >= level);
    if (!can.length) return normal;
    const best = Math.max(...can.map((l) => levelXpMult(l, level)));
    return best <= 0 ? '#8a94a0' : best < 1 ? '#c9bfa8' : normal;
  },
  drawTags(ctx, e, t) {
    const T = WORLD_TILE;
    const fx = this.scr(e.x * T + 8 - this.camX, e.me), fy = this.scr(e.y * T + 12 - this.camY, e.me);
    if (fx < -60 || fy < -20 || fx > this.VW + 60 || fy > this.VH + 60) return;
    if (e.kind === 'boss') {
      if (e.st === 'dead') return;
      const f = MonsterSprites.frame(e.mon, 'fr', 'idle');
      const top = fy - f.ay + f.top - 7;
      const left = e.st === 'lobby' && e.lobby ? Math.max(0, Math.ceil((e.lobby.endsAt - Date.now()) / 1000)) : 0;
      const info = e.st === 'lobby' ? 'SALA ' + (e.lobby ? e.lobby.names.length : 0) + '/' + e.players[1] + ' - ' + left + 'S' : e.st === 'fight' ? 'EM COMBATE' : (e.hunt ? 'CAÇADA NV' : e.type === 'global' ? 'GLOBAL NV' : 'CHEFE NV') + e.level;
      PixelFont.draw(ctx, info, fx, top, e.st === 'lobby' ? '#9ff5ff' : this.levelColor(e.level, '#ffcc4d'), { align: 'center', small: true, outline: '#2a0e0e', shadow: null });
      PixelFont.draw(ctx, e.name, fx, top - 8, e.type === 'global' ? '#d9b8ff' : '#ffb09a', { align: 'center', small: true, outline: '#2a0e0e', shadow: null });
      this.icon(ctx, e.st === 'fight' ? 'swords' : 'crown', fx - 2, top - (e.st === 'fight' ? 15 : 12), '#ffcc4d');
      this.labels.push({ x: fx, y: top, w: PixelFont.measure(info, 1, true) + 4 }, { x: fx, y: top - 8, w: PixelFont.measure(e.name, 1, true) + 4 });
      return;
    }
    if (e.kind === 'monster') {
      const f = MonsterSprites.frame(e.mon, 'fr', 'idle');
      const top = fy - f.ay + f.top - 6;
      // famílias raras (Criaturas Míticas) e lendárias (Deuses): nível na cor da raridade e uma estrela
      const fam = FAMILIES[e.mon.family];
      const rar = fam && RARITY[fam.rarity];
      const rare = !!(rar && rar.spawn < 0.5);
      if (e.pack) {
        // bando: pegada + número de monstros, antes do nível (uma linha só)
        const lv = 'NV' + e.level, n = String(e.pack.n);
        const w = 7 + PixelFont.measure(n, 1, true) + 3 + PixelFont.measure(lv, 1, true);
        const x0 = fx - Math.round(w / 2);
        this.icon(ctx, 'paw', x0, top, '#ffcc4d');
        PixelFont.draw(ctx, n, x0 + 7, top, '#ffcc4d', { small: true, outline: '#2a0e0e', shadow: null });
        PixelFont.draw(ctx, lv, x0 + 7 + PixelFont.measure(n, 1, true) + 3, top, this.levelColor(e.level, '#ffd0c4'), { small: true, outline: '#2a0e0e', shadow: null });
      } else PixelFont.draw(ctx, 'NV' + e.level, fx, top, this.levelColor(e.level, rare ? rar.color : '#ffd0c4'), { align: 'center', small: true, outline: '#2a0e0e', shadow: null });
      // (v0.46) com o colar Visão do Outro Mundo ou o Traje de Apoiador: a perfeição em cima do nível (no bando, a do
      // melhor); sem eles o servidor nem manda, e ela só aparece depois de vencer a luta
      let iy = top - 8;
      if (e.pf) {
        const g = PERFECTION_GRADES.find((x) => x.id === e.pf.g);
        PixelFont.draw(ctx, e.pf.g + ' ' + e.pf.p + '%', fx, iy, g ? g.color : '#ffffff', { align: 'center', small: true, outline: '#1a1030', shadow: null });
        iy -= 8;
      }
      if (e.st === 'fight') this.icon(ctx, 'swords', fx - 2, iy, '#ffcc4d');
      else if (rare) this.icon(ctx, 'star', fx - 2, iy - (Math.floor(t / 400) % 2), rar.color);
      return;
    }
    const f = Avatar.frame(e.look, 's', 'idle');
    // (v0.49, pedido do dono do jogo: "ao selecionar um título ele deve ser exibido globalmente abaixo do nome") o título
    // em uso vai embaixo do nome, em dourado, para todos no mapa (o servidor manda a troca na hora: "+", char.title)
    const title = e.kind === 'player' && e.title ? String(e.title) : null;
    const LH = 8, lines = title ? 2 : 1;
    let top = fy - f.ay + f.top - 7 - (e.lift || 0) - (lines - 1) * LH;
    // placas vizinhas não se sobrepõem: a da frente sobe (o nome e o título juntos)
    const nw = PixelFont.measure(e.name, 1, true) + 4, tw = title ? PixelFont.measure(title, 1, true) + 16 : 0, w = Math.max(nw, tw);
    for (let tries = 0; tries < 4; tries++) {
      const hit = this.labels.find((l) => Math.abs(l.x - fx) < (l.w + w) / 2 && l.y < top + lines * LH && l.y + LH > top);
      if (!hit) break;
      top = hit.y - lines * LH;
    }
    this.labels.push({ x: fx, y: top, w: nw });
    const col = e.nc || (e.me ? '#ffe07a' : e.kind === 'npc' ? '#9ff5e8' : '#ffffff');
    PixelFont.draw(ctx, e.name, fx, top, col, { align: 'center', small: true, outline: '#0b1118', shadow: null });
    if (title) { this.labels.push({ x: fx, y: top + LH, w: tw }); this.drawTitle(ctx, title, fx, top + LH); }
    let iy = top - 8;
    if (e.kind === 'npc') {
      const target = Game.questTargets();
      const ic = target.has(e.npcId) ? ['bang', '#ffcc4d'] : e.role === 'healer' ? ['plus', '#6dff8b'] : e.role === 'shop' ? ['coin', '#ffcc4d'] : e.role === 'lab' ? ['flask', '#b58cff'] : e.role === 'pvp' ? ['arena', '#ff9a7a'] : e.role === 'jobs' ? ['anvil', '#ffd43b'] : null;
      if (ic) {
        this.icon(ctx, ic[0], fx - 2, iy + (ic[0] === 'bang' ? Math.floor(t / 300) % 2 : 0), ic[1]);
        this.labels.push({ x: fx, y: iy, w: 8 });
        iy -= 7;
      }
    }
    if (e.st === 'fight') this.icon(ctx, 'swords', fx - 2, iy, '#ffcc4d');
    // coletando: a ferramenta da profissão balançando (o meu tem a barra de progresso)
    if (e.st === 'gather' && e.job && this.ICONS[e.job] && !(e.me && World.gather)) this.icon(ctx, e.job, fx - 2, iy - (Math.floor(t / 220) % 2), '#e8f1f2');
    if (e.emote && performance.now() < e.emote.until) {
      const txt = EMOTES[e.emote.id] || '';
      const w = PixelFont.measure(txt, 1, true) + 6;
      const by = iy - 8;
      ctx.fillStyle = '#10141c'; ctx.fillRect(fx - w / 2 - 1, by - 1, w + 2, 9);
      ctx.fillStyle = '#fff6d8'; ctx.fillRect(fx - w / 2, by, w, 7);
      PixelFont.draw(ctx, txt, fx, by + 1, '#3a2a10', { align: 'center', small: true, shadow: null });
    }
  },
  // o título embaixo do nome (v0.49): em dourado, entre dois losangos (5x5 com contorno escuro)
  TITLE_COL: '#f6c453', TITLE_DARK: '#2a1a08',
  drawTitle(ctx, title, x, y) {
    const w = PixelFont.measure(title, 1, true);
    PixelFont.draw(ctx, title, x, y, this.TITLE_COL, { align: 'center', small: true, outline: this.TITLE_DARK, shadow: null });
    const dx = x - Math.round(w / 2);
    for (const sx of [dx - 5, dx + w + 4]) {
      const cx = PX.snap(sx), cy = PX.snap(y + 2);
      ctx.fillStyle = this.TITLE_DARK;
      for (const [a, b] of [[0, -2], [-1, -1], [1, -1], [-2, 0], [2, 0], [-1, 1], [1, 1], [0, 2]]) ctx.fillRect(cx + a, cy + b, 1, 1);
      ctx.fillStyle = this.TITLE_COL;
      for (const [a, b] of [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]]) ctx.fillRect(cx + a, cy + b, 1, 1);
    }
  },
  // balões de fala em HTML (texto legível, com acentos) posicionados sobre o canvas
  placeBubbles() {
    const layer = this.hud.bubbles;
    if (!layer) return;
    const now = performance.now();
    const r = this.canvas.getBoundingClientRect();
    const k = r.width / this.VW;
    const seen = new Set();
    for (const e of World.ents.values()) {
      if (!e.bubble || now > e.bubble.until) { if (e.bubble && now > e.bubble.until) e.bubble = null; continue; }
      seen.add(e.id);
      let b = this.bubbles.get(e.id);
      if (!b || b.text !== e.bubble.text) {
        if (b) b.node.remove();
        const node = el('div', { class: 'wbubble' }, e.bubble.text);
        layer.appendChild(node);
        b = { node, text: e.bubble.text };
        this.bubbles.set(e.id, b);
      }
      const T = WORLD_TILE;
      const x = (e.x * T + 8 - this.camFX) * k, y = (e.y * T - 19 - this.camFY) * k;
      b.node.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%, -100%)';
    }
    for (const [id, b] of this.bubbles) if (!seen.has(id)) { b.node.remove(); this.bubbles.delete(id); }
  },
  // fumacinha quando um monstro some do mapa
  poof(e) {
    for (let i = 0; i < 10; i++) this.fx.push({ x: e.x * WORLD_TILE + 8, y: e.y * WORLD_TILE + 6, vx: (Math.random() - 0.5) * 30, vy: -Math.random() * 20, t: performance.now(), life: 500 + Math.random() * 300 });
  },
  // partículas: fumaça dos monstros e o que sai da coleta (lascas, faíscas, terra, respingos); g = gravidade
  drawFx(ctx) {
    const now = performance.now();
    this.fx = this.fx.filter((p) => now - p.t < p.life);
    for (const p of this.fx) {
      const a = (now - p.t) / 1000;
      ctx.globalAlpha = Math.min(1, 1.6 * (1 - (now - p.t) / p.life));
      ctx.fillStyle = p.c || '#f0f4f8';
      const sz = p.s || 2;
      ctx.fillRect(Math.round(p.x + p.vx * a - this.camX), Math.round(p.y + p.vy * a + 0.5 * (p.g || 0) * a * a - this.camY), sz, sz);
    }
    ctx.globalAlpha = 1;
  },
  // pré-aquece os sprites de quem está no mapa (quadro parado já; o resto aos poucos)
  warm() {
    for (const e of World.ents.values()) {
      if (e.kind === 'monster' || e.kind === 'boss') MonsterSprites.frame(e.mon, 'fr', 'idle');
      else { Avatar.frame(e.look, e.dir || 's', 'idle'); if (e.mt && Mounts.def(e.mt)) Mounts.get(e.mt, e.dir || 's', Mounts.flaps(e.mt) ? 'run0' : 'idle'); }
    }
  },
};
