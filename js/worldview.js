'use strict';
// =============================================================
// Tela do mundo: desenha o mapa (câmera seguindo o personagem),
// jogadores, NPCs e monstros, e trata o toque:
//  - tocar no chão: anda até lá (o servidor calcula o caminho)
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
  raf: 0, last: 0,
  marker: null,
  fx: [],
  keys: new Set(), keyT: 0,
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
      quest: el('button', { class: 'wh-quest hidden', onclick: () => Screens.quests() }),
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
    hud.appendChild(this.hud.banner);
    const chatInput = el('input', { type: 'text', class: 'wh-input hidden', maxlength: '140', placeholder: 'Mensagem (/w nome: sussurro · /g: grupo · /r: responder)', enterkeyhint: 'send', autocomplete: 'off' });
    chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = chatInput.value.trim(); if (t) World.say(t); chatInput.value = ''; this.toggleChat(false); }
      else if (e.key === 'Escape') this.toggleChat(false);
    });
    this.hud.input = chatInput;
    hud.appendChild(el('div', { class: 'wh-bottom' }, [
      this.hud.chatlog,
      el('div', { class: 'wh-actions' }, [
        el('button', { class: 'wh-btn', onclick: () => this.chatHistory(), 'aria-label': 'Histórico do chat' }, 'Log'),
        el('button', { class: 'wh-btn', onclick: () => this.emotePicker(), 'aria-label': 'Emotes' }, ':)'),
        el('button', { class: 'wh-btn', onclick: () => this.toggleChat(), 'aria-label': 'Conversar' }, 'Chat'),
      ]),
    ]));
    hud.appendChild(chatInput);
    root.appendChild(hud);
    this.root = root; this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camInit = false;
    this.fx = [];
    // toque / clique
    let down = null;
    canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    canvas.addEventListener('pointerup', (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (moved < 14 && performance.now() - down.t < 700) this.tap(e.clientX, e.clientY);
      down = null;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this._onKey = (e) => this.onKey(e);
    this._onKeyUp = (e) => this.keys.delete(e.key.toLowerCase());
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
    setTimeout(() => this.fit(), 0);
    this.refreshHud();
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
    this.canvas.width = this.VW; this.canvas.height = this.VH;
    this.canvas.style.width = (this.VW * this.scale / dpr) + 'px';
    this.canvas.style.height = (this.VH * this.scale / dpr) + 'px';
    this.ctx.imageSmoothingEnabled = false;
    this.camInit = false;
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
      if (m.private) h.mapName.appendChild(el('span', { class: 'tag-safe', title: 'Aqui dentro só você e o seu grupo se veem' }, 'SÓ O GRUPO'));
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
    for (let i = 1; i <= n + 1; i++) {
      items.push(el('button', { class: 'btn block' + (i === World.channel ? ' active' : ''), disabled: i === World.channel || null, onclick: () => { m.close(); World.setChannel(i); } }, i <= n ? 'Canal ' + i : 'Abrir canal ' + i));
    }
    const m = UI.modal(el('div', { class: 'menu-list' }, [el('p', { class: 'small muted' }, 'Cada canal é uma cópia deste mapa com outros jogadores e monstros.')].concat(items)), { title: 'Canais', narrow: true });
  },

  // ---------------- entrada ----------------
  toWorld(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (clientX - r.left) / r.width * this.VW + this.camX, y: (clientY - r.top) / r.height * this.VH + this.camY };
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
    if (best) {
      const e = best.e;
      if (e.kind === 'boss') { Screens.bossPanel(e.bossId); return; }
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
    const x = Math.floor(p.x / WORLD_TILE), y = Math.floor(p.y / WORLD_TILE);
    if (x < 0 || y < 0 || x >= World.map.width || y >= World.map.height) return;
    this.marker = { x, y, t: performance.now(), bad: !World.isWalkable(x, y) };
    World.go(x, y);
  },
  onKey(e) {
    if (!this.isMounted() || UI._modals.length || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
    const k = e.key.toLowerCase();
    if (k === 'enter') { this.toggleChat(true); e.preventDefault(); return; }
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { this.keys.add(k); e.preventDefault(); }
  },
  keyMove(t) {
    if (!this.keys.size || t - this.keyT < 140) return;
    const me = World.me();
    if (!me) return;
    let dx = 0, dy = 0;
    for (const k of this.keys) {
      if (k === 'arrowup' || k === 'w') dy = -1;
      if (k === 'arrowdown' || k === 's') dy = 1;
      if (k === 'arrowleft' || k === 'a') dx = -1;
      if (k === 'arrowright' || k === 'd') dx = 1;
    }
    if (!dx && !dy) return;
    this.keyT = t;
    const bx = me.path ? me.path[me.path.length - 1][0] : Math.round(me.x), by = me.path ? me.path[me.path.length - 1][1] : Math.round(me.y);
    if (me.path && Math.hypot(bx - me.x, by - me.y) > 1.2) return;   // ainda longe do fim do passo
    World.go(bx + dx, by + dy);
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
    World.update(dt);
    this.keyMove(t);
    Avatar.pump(4);
    MonsterSprites.pump(4);
    this.draw(t);
  },
  // cada passada de um chefe andando por perto sacode a tela (mais forte quanto mais perto; até ~9 células)
  bossQuake(t) {
    const me = World.me();
    if (!me) return;
    for (const e of World.ents.values()) {
      if (e.kind !== 'boss' || !e.path || e.st === 'dead' || (e.mon && Models.hovers(e.mon))) continue;   // quem voa não pisa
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
    // alvo em pixels inteiros a partir da posição do jogador JÁ arredondada (a mesma do desenho): andando,
    // o jogador fica parado na tela e só o mundo rola. Antes, câmera e jogador eram arredondados cada um
    // por conta própria e o jogador ia e voltava 1 px (na diagonal, nos dois eixos: a tela "tremia").
    let tx = Math.round(me.x * T + 8) - Math.round(this.VW / 2), ty = Math.round(me.y * T + 4) - Math.round(this.VH / 2);
    tx = MW <= this.VW ? Math.round((MW - this.VW) / 2) : clamp(tx, 0, MW - this.VW);
    ty = MH <= this.VH ? Math.round((MH - this.VH) / 2) : clamp(ty, 0, MH - this.VH);
    if (!this.camInit) { this.cx = tx; this.cy = ty; this.camInit = true; }
    // longe (portal, teletransporte): desliza até lá; perto: acompanha exatamente
    if (Math.abs(tx - this.cx) > 24 || Math.abs(ty - this.cy) > 24) { this.cx += (tx - this.cx) * 0.2; this.cy += (ty - this.cy) * 0.2; }
    else { this.cx = tx; this.cy = ty; }
    this.camX = Math.round(this.cx); this.camY = Math.round(this.cy);
    const k = t != null ? this.quakeLeft(t) : 0;
    if (k > 0.35) { this.camX += Math.round((Math.random() - 0.5) * k); this.camY += Math.round((Math.random() - 0.5) * 2 * k); }
  },
  draw(t) {
    const ctx = this.ctx, VW = this.VW, VH = this.VH, T = WORLD_TILE;
    const m = World.map;
    ctx.fillStyle = m && m.biome === 'sanctuary' ? '#b2cfea' : '#0b1118';
    ctx.fillRect(0, 0, VW, VH);
    if (!m) return;
    this.bossQuake(t);
    this.follow(t);
    const cx = this.camX, cy = this.camY;
    const g = WorldArt.ground(m);
    const sx = Math.max(0, cx), sy = Math.max(0, cy);
    const sw = Math.min(g.width - sx, VW - (sx - cx)), sh = Math.min(g.height - sy, VH - (sy - cy));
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
      items.push({ s: e.y * T + 12, e });
      // bando: os companheiros (até 2) entram na ordem de desenho pela posição deles
      if (e.pack) for (let i = 0; i < e.pack.looks.length; i++) { const q = World.packFollower(e, i); items.push({ s: q.y * T + 12 - 0.1, fl: { e, i, q } }); }
    }
    items.sort((a, b) => a.s - b.s);
    for (const it of items) {
      if (it.o) ctx.drawImage(it.o.sp.canvas, it.o.px - cx, it.o.py - cy);
      else if (it.n) this.drawNode(ctx, it.n, t);
      else if (it.fl) this.drawFollower(ctx, it.fl, t);
      else this.drawEnt(ctx, it.e, t);
    }
    this.drawFx(ctx, t);
    this.labels = [];
    this.drawPortalLabels(ctx, m);
    for (const it of items) if (it.e) this.drawTags(ctx, it.e, t);
    this.drawNodeTags(ctx, t);
    this.drawGatherBar(ctx, t);
    this.placeBubbles(t);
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
    ctx.globalAlpha = (n.done ? 0.4 : 1) * born;
    ctx.drawImage(sp.canvas, x - Math.round(sp.w / 2), y - sp.h + 2);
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
    const x = Math.round(me.x * T + 8 - this.camX), y = Math.round(me.y * T + 12 - this.camY) - fr.ay + fr.top - 13 - (me.lift || 0);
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
    const fx = Math.round(e.x * T + 8 - this.camX), fy = Math.round(e.y * T + 12 - this.camY);
    if (fx < -40 || fy < -10 || fx > this.VW + 40 || fy > this.VH + 60) return;
    const moving = !!e.path;
    if (e.kind === 'boss') {
      if (e.st === 'dead') return;
      // chefe: enorme, com uma aura pulsando no chão (vermelha; azul na sala de espera). Passeia devagar
      // (passadas pesadas: quem está perto sente a tela tremer, ver bossQuake)
      if (e.dir === 'e' || e.dir === 'ne' || e.dir === 'se') e.hx = 1; else if (e.dir === 'w' || e.dir === 'nw' || e.dir === 'sw') e.hx = -1;
      const hx = e.hx || 1;
      const view = !moving ? 'fr' : e.dir === 's' ? (hx > 0 ? 'fr' : 'fl') : e.dir === 'n' ? (hx > 0 ? 'br' : 'bl') : this.MON_VIEW[e.dir] || 'fr';
      const fly = Models.flies(e.mon);
      const pose = fly ? this.flapPose(t, 1.5, 0) : moving ? (Models.slithers(e.mon) ? SLITHER : ['walkA', 'pass', 'walkB', 'pass'])[Math.floor(e.walkPh * 2) & 3] : (t / 1000) % 1.6 < 0.8 ? 'idle' : 'breath';
      const f = MonsterSprites.get(e.mon, view, pose);
      const base = MonsterSprites.frame(e.mon, view, 'idle');
      const rx = Math.max(8, (base.right - base.left) * (Models.hovers(e.mon) ? 0.34 : 0.45));
      const k = (Math.sin(t / 260) + 1) / 2;
      ctx.globalAlpha = 0.25 + k * 0.2;
      ctx.fillStyle = e.st === 'lobby' ? '#5fd4ff' : '#ff4d3a';
      pxEllipse(ctx, fx, fy + 1, rx + 3 + k * 2, 3.5 + k);
      ctx.globalAlpha = e.st === 'fight' ? 0.55 : 1;
      ctx.fillStyle = 'rgba(12,24,12,0.4)';
      pxEllipse(ctx, fx, fy + 1, rx, 2.6);
      ctx.drawImage(f.canvas, fx - f.ax, fy - f.ay);
      ctx.globalAlpha = 1;
      return;
    }
    if (e.kind === 'monster') {
      if (e.dir === 'e' || e.dir === 'ne' || e.dir === 'se') e.hx = 1; else if (e.dir === 'w' || e.dir === 'nw' || e.dir === 'sw') e.hx = -1;
      const hx = e.hx || 1;
      const view = e.dir === 's' ? (hx > 0 ? 'fr' : 'fl') : e.dir === 'n' ? (hx > 0 ? 'br' : 'bl') : this.MON_VIEW[e.dir] || 'fr';
      const fly = Models.flies(e.mon);
      const pose = fly ? this.flapPose(t, 2.4, e.walkPh) : moving ? ['walkA', 'pass', 'walkB', 'pass'][Math.floor(e.walkPh * 2) & 3] : ((t / 1000 + e.walkPh) % 1.4 < 0.7 ? 'idle' : 'breath');
      const f = MonsterSprites.get(e.mon, view, pose);
      const base = MonsterSprites.frame(e.mon, view, 'idle');
      const born = e.born ? clamp((performance.now() - e.born) / 600, 0, 1) : 1;
      ctx.globalAlpha = (e.st === 'fight' ? 0.55 : 1) * born;
      ctx.fillStyle = 'rgba(12,24,12,0.35)';
      pxEllipse(ctx, fx, fy + 1, Math.max(5, (base.right - base.left) * (Models.hovers(e.mon) ? 0.26 : 0.34)), 2.2);
      ctx.drawImage(f.canvas, fx - f.ax, fy - f.ay);
      ctx.globalAlpha = 1;
      return;
    }
    // parado: respira e pisca (cada personagem numa fase própria, para não piscarem juntos)
    if (e.idlePh == null) e.idlePh = (hashString(String(e.id)) % 997) / 997 * 3.7;
    e.lift = 0;
    if (e.mt) { this.drawMount(ctx, e, t, fx, fy); return; }
    const pose = moving ? ['walkA', 'passA', 'walkB', 'passB'][Math.floor(e.walkPh * 2) & 3] : e.st === 'gather' ? this.workPose(t, e.idlePh) : Avatar.idlePose(t, e.idlePh);
    const f = Avatar.get(e.look, e.dir, pose);
    ctx.fillStyle = 'rgba(12,24,12,0.35)';
    pxEllipse(ctx, fx, fy + 1, 6, 2);
    ctx.drawImage(f.canvas, fx - f.ax, fy - f.ay);
  },
  // coletando: um passo de trabalho (balança o corpo no ritmo da ferramenta)
  workPose(t, ph) { return ['walkA', 'idle', 'walkB', 'idle'][Math.floor(t / 220 + (ph || 0)) & 3]; },
  // montaria (sela do Domador): a criatura anda e o treinador vai sentado em cima; na água, só o
  // lombo aparece (nadando)
  drawMount(ctx, e, t, fx, fy) {
    const look = e.mt, moving = !!e.path;
    if (e.dir === 'e' || e.dir === 'ne' || e.dir === 'se') e.hx = 1; else if (e.dir === 'w' || e.dir === 'nw' || e.dir === 'sw') e.hx = -1;
    const hx = e.hx || 1;
    const view = e.dir === 's' ? (hx > 0 ? 'fr' : 'fl') : e.dir === 'n' ? (hx > 0 ? 'br' : 'bl') : this.MON_VIEW[e.dir] || 'fr';
    const fly = Models.flies(look);
    const pose = fly ? this.flapPose(t, 2, e.idlePh) : moving ? ['walkA', 'pass', 'walkB', 'pass'][Math.floor(e.walkPh) & 3] : ((t / 1000 + e.idlePh) % 1.6 < 0.8 ? 'idle' : 'breath');
    const f = MonsterSprites.get(look, view, pose);
    const base = MonsterSprites.frame(look, view, 'idle');
    const m = World.map;
    const cx = Math.round(e.x), cy = Math.round(e.y);
    const wet = !fly && m && m.ground[cy] && m.ground[cy][cx] === 'w';
    const body = base.ay - base.top;
    if (wet) {
      // nadando: corta a parte de baixo e desenha a linha da água
      const cut = Math.round(body * 0.3);
      const hgt = f.ay - cut;
      if (hgt > 0) ctx.drawImage(f.canvas, 0, 0, f.canvas.width, hgt, fx - f.ax, fy - f.ay, f.canvas.width, hgt);
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = '#e2f6ff';
      const r = Math.max(6, (base.right - base.left) * 0.4);
      for (let a = 0; a < 14; a++) { const an = a / 14 * Math.PI * 2 + t / 600; ctx.fillRect(Math.round(fx + Math.cos(an) * r), Math.round(fy - cut + Math.sin(an) * 1.6), 1, 1); }
      ctx.globalAlpha = 1;
      e.lift = Math.round(body * 0.62) - Math.round(cut * 0.5);
    } else {
      ctx.fillStyle = 'rgba(12,24,12,0.35)';
      pxEllipse(ctx, fx, fy + 1, Math.max(6, (base.right - base.left) * (Models.hovers(look) ? 0.26 : 0.36)), 2.2);
      ctx.drawImage(f.canvas, fx - f.ax, fy - f.ay);
      e.lift = Math.round(body * 0.62);
    }
    // o treinador, sentado (sem passo de caminhada; balança um pouco com a montaria)
    const bob = moving ? (Math.floor(e.walkPh * 2) & 1) : 0;
    const a = Avatar.get(e.look, e.dir, e.st === 'gather' ? this.workPose(t, e.idlePh) : Avatar.idlePose(t, e.idlePh));
    ctx.drawImage(a.canvas, fx - a.ax, fy - a.ay - e.lift + bob);
  },
  // voadores: batida de asas contínua (hz batidas por segundo; ph desencontra um do outro)
  flapPose(t, hz, ph) { return ['walkA', 'pass', 'walkB', 'pass'][Math.floor((t / 1000 * hz + (ph || 0)) * 4) & 3]; },
  // companheiro do bando: mesmo passo e direção do líder, um pouco mais escuro (fica em segundo plano)
  drawFollower(ctx, fl, t) {
    const e = fl.e, look = e.pack.looks[fl.i], q = fl.q, T = WORLD_TILE;
    if (!look) return;
    const fx = Math.round(q.x * T + 8 - this.camX), fy = Math.round(q.y * T + 12 - this.camY);
    if (fx < -40 || fy < -10 || fx > this.VW + 40 || fy > this.VH + 60) return;
    const hx = e.hx || 1;
    const view = e.dir === 's' ? (hx > 0 ? 'fr' : 'fl') : e.dir === 'n' ? (hx > 0 ? 'br' : 'bl') : this.MON_VIEW[e.dir] || 'fr';
    const ph = e.walkPh + 0.7 + fl.i * 1.3;
    const pose = Models.flies(look) ? this.flapPose(t, 2.4, ph) : e.path ? ['walkA', 'pass', 'walkB', 'pass'][Math.floor(ph * 2) & 3] : ((t / 1000 + ph) % 1.4 < 0.7 ? 'idle' : 'breath');
    const f = MonsterSprites.get(look, view, pose);
    const base = MonsterSprites.frame(look, view, 'idle');
    const born = e.born ? clamp((performance.now() - e.born) / 600, 0, 1) : 1;
    ctx.globalAlpha = (e.st === 'fight' ? 0.45 : 0.9) * born;
    ctx.fillStyle = 'rgba(12,24,12,0.3)';
    pxEllipse(ctx, fx, fy + 1, Math.max(4, (base.right - base.left) * 0.3), 1.8);
    ctx.drawImage(f.canvas, fx - f.ax, fy - f.ay);
    ctx.globalAlpha = 1;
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
  faceCap() {
    const now = performance.now();
    if (!this._cap || now - this._cap.at > 1000) {
      const lv = Game.teamMons().filter((m) => !m.ko).map((m) => m.level || 1);
      this._cap = { at: now, v: lv.length ? Math.max(...lv) + LEVEL_CAP : 0 };
    }
    return this._cap.v;
  },
  drawTags(ctx, e, t) {
    const T = WORLD_TILE;
    const fx = Math.round(e.x * T + 8 - this.camX), fy = Math.round(e.y * T + 12 - this.camY);
    if (fx < -60 || fy < -20 || fx > this.VW + 60 || fy > this.VH + 60) return;
    if (e.kind === 'boss') {
      if (e.st === 'dead') return;
      const f = MonsterSprites.frame(e.mon, 'fr', 'idle');
      const top = fy - f.ay + f.top - 7;
      const left = e.st === 'lobby' && e.lobby ? Math.max(0, Math.ceil((e.lobby.endsAt - Date.now()) / 1000)) : 0;
      const info = e.st === 'lobby' ? 'SALA ' + (e.lobby ? e.lobby.names.length : 0) + '/' + e.players[1] + ' - ' + left + 'S' : e.st === 'fight' ? 'EM COMBATE' : (e.type === 'global' ? 'GLOBAL NV' : 'CHEFE NV') + e.level;
      PixelFont.draw(ctx, info, fx, top, e.st === 'lobby' ? '#9ff5ff' : e.level > this.faceCap() ? '#ff6a5a' : '#ffcc4d', { align: 'center', small: true, outline: '#2a0e0e', shadow: null });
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
        PixelFont.draw(ctx, lv, x0 + 7 + PixelFont.measure(n, 1, true) + 3, top, e.level > this.faceCap() ? '#ff6a5a' : '#ffd0c4', { small: true, outline: '#2a0e0e', shadow: null });
      } else PixelFont.draw(ctx, 'NV' + e.level, fx, top, e.level > this.faceCap() ? '#ff6a5a' : rare ? rar.color : '#ffd0c4', { align: 'center', small: true, outline: '#2a0e0e', shadow: null });
      if (e.st === 'fight') this.icon(ctx, 'swords', fx - 2, top - 8, '#ffcc4d');
      else if (rare) this.icon(ctx, 'star', fx - 2, top - 8 - (Math.floor(t / 400) % 2), rar.color);
      return;
    }
    const f = Avatar.frame(e.look, 's', 'idle');
    let top = fy - f.ay + f.top - 7 - (e.lift || 0);
    // nomes vizinhos não se sobrepõem: o da frente sobe um pouco
    const w = PixelFont.measure(e.name, 1, true) + 4;
    for (let tries = 0; tries < 4; tries++) {
      const hit = this.labels.find((l) => Math.abs(l.x - fx) < (l.w + w) / 2 && Math.abs(l.y - top) < 8);
      if (!hit) break;
      top = hit.y - 8;
    }
    this.labels.push({ x: fx, y: top, w });
    const col = e.nc || (e.me ? '#ffe07a' : e.kind === 'npc' ? '#9ff5e8' : '#ffffff');
    PixelFont.draw(ctx, e.name, fx, top, col, { align: 'center', small: true, outline: '#0b1118', shadow: null });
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
      const x = (e.x * T + 8 - this.camX) * k, y = (e.y * T - 19 - this.camY) * k;
      b.node.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%, -100%)';
    }
    for (const [id, b] of this.bubbles) if (!seen.has(id)) { b.node.remove(); this.bubbles.delete(id); }
  },
  // fumacinha quando um monstro some do mapa
  poof(e) {
    for (let i = 0; i < 10; i++) this.fx.push({ x: e.x * WORLD_TILE + 8, y: e.y * WORLD_TILE + 6, vx: (Math.random() - 0.5) * 30, vy: -Math.random() * 20, t: performance.now(), life: 500 + Math.random() * 300 });
  },
  drawFx(ctx) {
    const now = performance.now();
    this.fx = this.fx.filter((p) => now - p.t < p.life);
    for (const p of this.fx) {
      const a = (now - p.t) / 1000;
      ctx.globalAlpha = 1 - (now - p.t) / p.life;
      ctx.fillStyle = '#f0f4f8';
      ctx.fillRect(Math.round(p.x + p.vx * a - this.camX), Math.round(p.y + p.vy * a - this.camY), 2, 2);
    }
    ctx.globalAlpha = 1;
  },
  // pré-aquece os sprites de quem está no mapa (quadro parado já; o resto aos poucos)
  warm() {
    for (const e of World.ents.values()) {
      if (e.kind === 'monster' || e.kind === 'boss') MonsterSprites.frame(e.mon, 'fr', 'idle');
      else { Avatar.frame(e.look, e.dir || 's', 'idle'); if (e.mt) MonsterSprites.frame(e.mt, 'fr', 'idle'); }
    }
  },
};
