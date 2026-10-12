'use strict';
// =============================================================
// Mundo em tempo real no aparelho: conexão WebSocket com o servidor
// e o espelho do que está no mapa (jogadores, NPCs, monstros).
// O aparelho não decide nada aqui: pede "quero ir para x,y" / "quero
// enfrentar este monstro" e anima os caminhos que o servidor mandar.
// Desde a v0.33 o próprio passo é previsto: o aparelho roda o mesmo A*
// do servidor (js/path.js) e começa a andar na hora; quando o caminho
// do servidor chega, continua dele a partir de onde já está.
// =============================================================

const World = {
  ws: null,
  status: 'off',          // off | connecting | online | reconnecting | closed
  wanted: false,
  retries: 0,
  timer: null,
  bye: null,              // { reason, text } quando o servidor encerrou de propósito
  map: null,              // mapa público (conteudo/mapas, sem dados internos)
  objs: [],               // objetos com sprite (WorldArt.objectsOf)
  walk: null,             // grade de passagem (dicas na tela e previsão do próprio passo; quem decide é o servidor)
  water: null,            // água funda (barco ou montaria que nada ou voa)
  fly: null,              // por onde voa quem monta uma sela que voa (v0.33)
  seq: 0,                 // número do último pedido de caminho previsto (go); o servidor devolve no "mv"
  seqAck: 0,              // o último que o servidor já respondeu
  predAt: 0,
  meId: null,
  channel: 1,
  channels: 1,
  ents: new Map(),        // id -> entidade (jogador, NPC, monstro ou chefe)
  nodes: new Map(),       // id -> recurso das profissões { job, lv, rar, item, x, y, left, max, deep, done }
  gather: null,           // coleta em andamento deste jogador { id, ms, at, energy }
  pendingGather: null,    // indo até um recurso (o servidor começa a coleta ao chegar)
  chat: [],               // últimas mensagens (mapa, grupo, sussurros e avisos)
  party: null,            // grupo atual { id, leader, members: [{ name, map, channel, leader }] }
  trade: null,            // troca em andamento (visão do servidor)
  lastWhisper: null,      // quem sussurrou por último (para responder)
  handlers: {},
  pingT: 0,
  rtt: 0,
  sentAt: 0,

  on(ev, fn) { this.handlers[ev] = fn; },
  emit(ev, data) { const h = this.handlers[ev]; if (h) { try { h(data); } catch (e) { console.error(e); } } },
  me() { return this.ents.get(this.meId) || null; },

  // ---------------- conexão ----------------
  start() {
    this.wanted = true;
    this.bye = null;
    if (!this.ws) this.connect();
  },
  stop() {
    this.wanted = false;
    clearTimeout(this.timer);
    clearInterval(this.pingTimer);
    const ws = this.ws;
    this.ws = null;
    if (ws) { try { ws.close(1000, 'bye'); } catch (e) { /* já fechou */ } }
    this.status = 'off';
    this.map = null;
    this.ents.clear();
    this.nodes.clear();
    this.gather = null;
    this.party = null;
    this.trade = null;
  },
  connect() {
    clearTimeout(this.timer);
    const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
    this.setStatus(this.retries ? 'reconnecting' : 'connecting');
    let ws;
    try { ws = new WebSocket(url); } catch (e) { this.schedule(); return; }
    this.ws = ws;
    ws.onopen = () => { if (this.ws === ws) ws.send(JSON.stringify({ t: 'hello', token: Net.token, v: GAME_VERSION })); };
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      this.handle(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      clearInterval(this.pingTimer);
      if (this.bye || !this.wanted) { this.setStatus(this.wanted ? 'closed' : 'off'); return; }
      this.schedule();
    };
    ws.onerror = () => { /* onclose vem em seguida */ };
  },
  schedule() {
    const d = Math.min(10000, 700 * Math.pow(2, this.retries));
    this.retries++;
    this.setStatus('reconnecting');
    this.timer = setTimeout(() => { if (this.wanted && !this.ws) this.connect(); }, d);
  },
  setStatus(s) { this.status = s; this.emit('status', s); },
  send(msg) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  },

  // ---------------- mensagens do servidor ----------------
  handle(m) {
    switch (m.t) {
      case 'welcome':
        this.meId = m.you;
        this.retries = 0;
        this.setStatus('online');
        clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => { this.sentAt = performance.now(); this.send({ t: 'ping', c: this.sentAt }); }, 15000);
        break;
      case 'map': this.loadMap(m); if (typeof Screens !== 'undefined' && Screens.current === 'world') this.idle(); break;
      case '+': this.upsertPlayer(m); break;
      case '-': this.ents.delete(m.id); break;
      case 'mv': if (m.id === this.meId) this.syncMe(m.p, m.n); else this.setPath(m.id, m.p); break;
      case 'mmv': this.setPath(m.id, m.p); break;
      case 'st': case 'mst': { const e = this.ents.get(m.id); if (e) { e.st = m.st || ''; e.job = m.job || null; this.setGather(e, m.st === 'gather' && Number.isInteger(m.nx) ? [m.nx, m.ny, m.tl] : null); } break; }
      // ---------- recursos das profissões (cada canal tem os seus) ----------
      case 'n+': this.nodes.set(m.id, this.nodeOf(m)); break;
      case 'n-': { const n = this.nodes.get(m.id); if (n) { this.nodes.delete(m.id); this.emit('nodeGone', n); } break; }
      case 'nst': { const n = this.nodes.get(m.id); if (n) n.left = m.left; break; }
      case 'gather.start': this.pendingGather = null; this.gather = { id: m.id, ms: m.ms, at: performance.now(), energy: m.energy }; this.emit('gatherStart', m); break;
      case 'gather.done': { this.gather = null; const n = this.nodes.get(m.id); if (n) n.done = true; this.emit('gathered', m); break; }
      case 'gather.stop': this.gather = null; this.pendingGather = null; if (m.text) this.emit('gatherStop', m); break;
      case 'm+': this.addMonster(m); break;
      case 'm-': {
        const e = this.ents.get(m.id);
        if (e) { this.ents.delete(m.id); this.emit('poof', e); }
        break;
      }
      case 'say': {
        if (m.ch === 'party') { this.pushChat({ kind: 'party', name: m.name, text: m.text }); break; }
        const e = this.ents.get(m.id);
        if (e && Settings.v.bubbles) e.bubble = { text: m.text, until: performance.now() + 5000 + m.text.length * 60 };
        this.pushChat({ name: m.name, text: m.text, me: m.id === this.meId });
        break;
      }
      case 'emo': { const e = this.ents.get(m.id); if (e) e.emote = { id: m.e, until: performance.now() + 2600 }; break; }
      case 'enc': this.emit('encounter', m); break;
      case 'note': this.emit('note', m); break;
      // need 'link': conta de convidado tentando falar ou trocar (v0.40): a tela oferece vincular a conta Google
      case 'err':
        this.pendingTalk = null; this.pendingBoss = null; this.pendingGather = null;
        // troca de canal recusada pela espera (v0.41): a tela passa a saber quanto falta
        if (typeof m.chanWait === 'number') this.chanAt = Date.now() - Math.max(0, CHANNEL_COOLDOWN - m.chanWait) * 1000;
        this.emit(m.need === 'link' ? 'needLink' : 'err', m.text);
        break;
      case 'info': this.emit('info', m.text); break;
      case 'sys': this.pushChat({ kind: 'sys', name: 'Aviso', text: m.text }); this.emit('sys', m.text); break;
      // notícia para todo mundo (vitória num duelo): só no chat, sem alerta
      case 'news': this.pushChat({ kind: 'news', name: 'Duelo', text: m.text }); this.emit('news', m.text); break;
      case 'pong': this.rtt = Math.round(performance.now() - (m.c || 0)); break;
      case 'bye': this.bye = { reason: m.reason, text: m.text }; this.emit('bye', this.bye); break;
      // ---------- social ----------
      case 'whisper':
        if (m.from) this.lastWhisper = m.from;
        this.pushChat({ kind: 'whisper', name: m.from || m.to, out: !m.from, text: m.text });
        if (m.from) this.emit('whisper', m);
        break;
      case 'party': this.party = m.party; this.emit('party', m.party); break;
      case 'party.invite': this.emit('invite', { kind: 'party', from: m.from }); break;
      case 'trade.request': this.emit('invite', { kind: 'trade', from: m.from }); break;
      case 'duel.invite': this.emit('invite', { kind: 'duel', from: m.from, record: m.record || null }); break;
      case 'trade': this.trade = m.trade; this.emit('trade', m); break;
      case 'trade.done': this.trade = null; this.emit('tradeDone', m); break;
      case 'duel': this.emit('duel', m); break;
      case 'friend': this.emit('friend', m); break;
      case 'mail': this.emit('mail', m); break;
      case 'market': this.emit('market', m); break;
      case 'pvp.defense': this.emit('pvpDefense', m); break;
      // ---------- chefes ----------
      case 'boss': this.upsertBoss(m); this.emit('boss', m); break;
      case 'bmv': this.setPath('boss:' + m.id, m.p); break;
      case 'boss.fight': this.pendingBoss = null; this.emit('bossFight', m); break;
      // ---------- Ilha dos Desafios (v0.37): a luta do grupo, decidida no servidor ----------
      case 'challenge.fight': this.emit('challengeFight', m); break;
      // ---------- o que este jogador vê mudou (história): NPCs e portais ----------
      case 'vis': this.applyVis(m); break;
      default: break;
    }
  },
  // chefes também passeiam (mais devagar): 'boss' traz o estado e a posição; 'bmv', só o caminho
  upsertBoss(b) {
    const id = 'boss:' + b.id;
    let e = this.ents.get(id);
    if (!e) { e = { id, kind: 'boss', path: null, k: 0, speed: BOSS_SPEED, dir: 's', walkPh: 0 }; this.ents.set(id, e); }
    const far = e.x == null || Math.abs(e.x - b.x) + Math.abs(e.y - b.y) > 2;
    Object.assign(e, { bossId: b.id, name: b.name, type: b.type, mon: b.mon, level: b.mon.level, st: b.st, lobby: b.lobby, respawnAt: b.respawnAt, players: b.players });
    if (far || !e.path) { e.x = b.x; e.y = b.y; }
    if (b.p) this.setPath(id, b.p);
  },
  applyVis(m) {
    if (!this.map) return;
    for (const [id, e] of this.ents) if (e.kind === 'npc') this.ents.delete(id);
    this.map.npcs = m.npcs;
    this.map.portals.forEach((p, i) => { p.locked = !!m.locked[i]; });
    for (const n of m.npcs) this.addNpc(n);
    this.buildGrids();
    this.emit('vis', m);
  },
  // grades de passagem: a pé, na água e voando. Os NPCs ocupam a célula deles, menos os que só alguns veem (pass: o
  // servidor deixa passar por eles, para não haver parede invisível para quem não os vê)
  buildGrids() {
    const m = this.map, W = m.width;
    this.walk = buildWalkGrid(m);
    this.water = buildWaterGrid(m);   // água navegável (barco ou montaria que nada ou voa)
    this.fly = buildFlyGrid(m);
    for (const n of m.npcs) if (!n.pass) { this.walk[n.y * W + n.x] = 0; this.fly[n.y * W + n.x] = 0; }
  },
  addNpc(n) {
    this.ents.set('npc:' + n.id, { id: 'npc:' + n.id, npcId: n.id, kind: 'npc', name: n.name, look: n.look, role: n.role, x: n.x, y: n.y, path: null, k: 0, speed: 0, dir: n.dir || 's', walkPh: 0, st: '' });
  },
  bosses() { return [...this.ents.values()].filter((e) => e.kind === 'boss'); },
  pushChat(entry) {
    entry.at = Date.now();
    this.chat.push(entry);
    if (this.chat.length > 40) this.chat.shift();
    this.emit('chat', entry);
  },
  loadMap(m) {
    const first = !this.map || this.map.id !== m.map.id;
    if (!first && m.channel !== this.channel) this.chanAt = Date.now();   // trocou de canal: espera para a próxima (v0.41)
    this.map = m.map;
    this.channel = m.channel;
    this.channels = m.channels;
    this.meId = m.you;
    this.objs = WorldArt.objectsOf(m.map);
    // grades de passagem (dica visual e previsão do passo; o servidor confere de novo)
    this.buildGrids();
    this.seqAck = this.seq;            // mapa novo: nenhum pedido de antes vale mais
    this.ents.clear();
    for (const n of m.map.npcs) this.addNpc(n);
    this.upsertPlayer(m.me);
    for (const p of m.players) this.upsertPlayer(p);
    for (const mo of m.monsters) this.addMonster(mo);
    for (const b of m.bosses || []) this.upsertBoss(b);
    this.nodes = new Map((m.nodes || []).map((n) => [n.id, this.nodeOf(n)]));
    this.gather = null;
    this.pendingGather = null;
    if (first) this.chat = (m.chat || []).map((c) => ({ name: c.name, text: c.text, at: c.at, old: true }));
    this.pendingTalk = null;
    this.emit('map', { first });
  },
  nodeOf(n) {
    return { id: n.id, job: n.job, lv: n.lv, rar: n.rar, item: n.item, x: n.x, y: n.y, left: n.left, max: n.max, deep: !!n.deep, done: !!n.done, born: performance.now() };
  },
  upsertPlayer(p) {
    let e = this.ents.get(p.id);
    if (!e) {
      e = { id: p.id, kind: 'player', x: p.x, y: p.y, path: null, k: 0, speed: WORLD_SPEED, dir: 's', walkPh: 0 };
      this.ents.set(p.id, e);
    }
    e.name = p.name;
    e.look = p.look;
    // montaria e skin (equipamento do treinador): velocidade e aparência vêm do servidor
    e.spd = typeof p.spd === 'number' && p.spd > 0 ? p.spd : 1;
    e.speed = WORLD_SPEED * e.spd;
    e.mt = typeof p.mt === 'string' && typeof Mounts !== 'undefined' && Mounts.def(p.mt) ? p.mt : null;   // modelo da montaria
    e.sw = !!p.sw;
    e.fl = !!p.fl;     // voa por cima dos obstáculos (sela que voa, v0.33)
    // aura em uso (cosmético, v0.30): brilha embaixo do treinador para todos
    e.au = typeof p.au === 'string' && typeof COSMETICS !== 'undefined' && COSMETICS[p.au] && COSMETICS[p.au].kind === 'aura' ? p.au : null;
    e.job = p.job || null;
    if (!e.gat || !Array.isArray(p.gn)) this.setGather(e, p.st === 'gather' && Array.isArray(p.gn) ? p.gn : null);
    e.title = p.title || null;
    e.st = p.st || '';
    e.nc = typeof p.nc === 'string' && /^#[0-9a-f]{6}$/i.test(p.nc) ? p.nc : null;   // cor do nome (cosmético)
    e.me = p.id === this.meId;
    if (e.me) { if (p.p) this.syncMe(p.p); else if (!e.path && !this.predicting()) { e.x = p.x; e.y = p.y; } }
    else if (p.p) this.setPath(p.id, p.p); else if (!e.path) { e.x = p.x; e.y = p.y; }
  },
  // coleta de um jogador (o recurso [x, y, nível da ferramenta]): marca o começo do golpe e de que lado ele fica
  // (west: recurso bem ao norte ou ao sul é golpeado na diagonal do lado para onde o personagem já olhava;
  // a tela vira para o recurso quando ele para de andar: WorldView.gatherDir)
  setGather(e, gn) {
    if (!gn || !Number.isInteger(gn[0]) || !Number.isInteger(gn[1])) { e.gat = null; return; }
    e.gat = { x: gn[0], y: gn[1], tl: clamp(gn[2] | 0, 1, JOB_MAX), t0: performance.now(), hits: 0, west: e.dir === 'w' || e.dir === 'sw' || e.dir === 'nw' };
  },
  addMonster(m) {
    const e = { id: m.id, kind: 'monster', mon: m.mon, name: m.mon.name, level: m.mon.level, x: m.x, y: m.y, path: null, k: 0, speed: MONSTER_SPEED, dir: 's', walkPh: Math.random() * 4, st: m.st || '', born: performance.now() };
    // bando: o líder e até 2 companheiros seguindo o rastro dele (só visual; n = tamanho do bando)
    if (m.pack && Array.isArray(m.pack.looks)) { e.pack = { n: m.pack.n | 0, name: String(m.pack.name || ''), looks: m.pack.looks.slice(0, 2) }; e.trail = [{ x: m.x, y: m.y }]; }
    this.ents.set(m.id, e);
    if (m.p) this.setPath(m.id, m.p);
  },
  // caminho novo: começa na célula que o servidor diz; longe demais = teletransporta
  setPath(id, p) {
    const e = this.ents.get(id);
    if (!e || !Array.isArray(p) || !p.length) return;
    if (Math.abs(e.x - p[0][0]) + Math.abs(e.y - p[0][1]) > 3) { e.x = p[0][0]; e.y = p[0][1]; }
    e.path = p;
    e.k = 0;
  },

  // ---------------- previsão do próprio passo (v0.33) ----------------
  // Esperar o caminho do servidor para começar a andar atrasava o treinador (a ida e a volta pela rede: 100 a 300 ms
  // no celular) e, ao soltar o joystick, ele seguia andando. Agora o aparelho calcula o caminho com o mesmo A* e a
  // mesma grade do servidor e anda na hora; o pedido leva um número (n) e o "mv" do servidor volta com ele.
  // Enquanto o último pedido não foi respondido, caminhos mais velhos para este jogador ficam de lado (o servidor vai
  // mandar o novo); a resposta é seguida a partir de onde o personagem já está (a mesma célula, sem voltar). Se o
  // servidor recusa, ele manda onde o personagem está de verdade e a tela vai para lá. Quem decide continua sendo
  // o servidor (conversa, coleta, encontros e portais conferem a posição dele).
  predicting() { return this.seqAck < this.seq && performance.now() - this.predAt < 1500; },
  // a grade com que o servidor anda com este jogador (a pé, na água ou voando)
  walkFn() {
    const m = this.map, me = this.me();
    const g = me && me.fl ? this.fly : this.walk, wet = !!(me && me.sw && !me.fl);
    return (x, y) => x >= 0 && y >= 0 && x < m.width && y < m.height && (g[y * m.width + x] === 1 || (wet && this.water[y * m.width + x] === 1));
  },
  predict(tx, ty) {
    const me = this.me(), m = this.map;
    if (!me || !m) return;
    const from = me.path ? me.path[Math.min(me.k, me.path.length - 1)] : [Math.round(me.x), Math.round(me.y)];
    const walk = this.walkFn();
    const p = PathFind.findPath(m.width, m.height, walk, from[0], from[1], tx, ty, { near: walk(tx, ty) ? 0 : 1, maxLen: MAX_PATH });
    if (!p) return;                    // a grade daqui não acha caminho: espera o do servidor
    me.path = p;
    me.k = 0;
  },
  // o caminho que o servidor deu para este jogador (n: o número do pedido; sem número: o servidor mandou sozinho)
  syncMe(p, n) {
    const e = this.me();
    if (!e || !Array.isArray(p) || !p.length) return;
    if (typeof n === 'number') {
      if (n < this.seq) return;                       // resposta a um pedido que já foi trocado por outro
      this.seqAck = n;
    } else if (this.predicting()) return;             // o servidor ainda vai responder ao último pedido
    // a célula para onde o personagem já está indo, se está no caminho; senão, a célula do caminho mais perto dele
    // (empate: a mais adiante); longe demais (teletransporte), vai direto
    const q = e.path ? e.path[Math.min(e.k, e.path.length - 1)] : null;
    let j = -1;
    if (q) j = p.findIndex((c) => c[0] === q[0] && c[1] === q[1]);
    if (j < 0) {
      let bd = Infinity;
      for (let i = 0; i < p.length; i++) { const d = Math.hypot(p[i][0] - e.x, p[i][1] - e.y); if (d <= bd + 1e-6) { bd = d; j = i; } }
      if (bd > 3) { e.x = p[0][0]; e.y = p[0][1]; j = 0; }
    }
    e.path = p;
    e.k = j;
    if (j === p.length - 1 && e.x === p[j][0] && e.y === p[j][1]) e.path = null;   // já está no fim
  },

  // ---------------- pedidos ----------------
  // anda até x,y: o aparelho já começa a andar pelo caminho previsto e o servidor responde com o dele
  go(x, y) {
    this.pendingTalk = null;
    const n = this.seq + 1;
    if (!this.send({ t: 'go', x, y, n })) return false;
    this.seq = n;
    this.predAt = performance.now();
    this.predict(x, y);
    return true;
  },
  // pedidos que o aparelho não prevê (o servidor leva o personagem): o caminho que vier deles vale, mesmo com uma
  // previsão de antes sem resposta
  engage(id) { this.pendingTalk = null; this.seqAck = this.seq; return this.send({ t: 'engage', id }); },
  talkTo(npc) {
    // anda até o lado do NPC; ao chegar, a tela abre a conversa
    this.pendingTalk = npc.npcId;
    const me = this.me();
    if (me && !me.path && Math.max(Math.abs(me.x - npc.x), Math.abs(me.y - npc.y)) <= TALK_RANGE) { this.emit('arrived', this.pendingTalk); this.pendingTalk = null; return; }
    this.go(npc.x, npc.y);
    this.pendingTalk = npc.npcId;
  },
  say(text) { return this.send({ t: 'say', text }); },
  whisper(to, text) { return this.send({ t: 'whisper', to, text }); },
  emote(id) { return this.send({ t: 'emote', e: id }); },
  // chefe: entra na sala de espera com um monstro (o servidor leva o personagem até lá)
  bossJoin(id, monsters) { this.pendingTalk = null; this.pendingBoss = id; this.seqAck = this.seq; return this.send({ t: 'boss.join', id, monsters }); },
  bossLeave() { this.pendingBoss = null; return this.send({ t: 'boss.leave' }); },
  // recurso: anda até ele e coleta (ferramenta, nível, energia e distância conferidos no servidor)
  gatherAt(id) { this.pendingTalk = null; this.pendingGather = id; this.seqAck = this.seq; return this.send({ t: 'gather', id }); },
  setChannel(n) { return this.send({ t: 'channel', n }); },
  // segundos até poder trocar de canal de novo (v0.41; o servidor confere)
  chanWait() { return Math.max(0, Math.ceil(((this.chanAt || 0) + CHANNEL_COOLDOWN * 1000 - Date.now()) / 1000)); },
  // voltou para a tela do mundo (depois de uma luta, loja...): tira a marca "em combate"
  idle() { return this.send({ t: 'idle' }); },

  // ---------------- animação ----------------
  update(dt) {
    for (const e of this.ents.values()) {
      if (!e.path) continue;
      // em passos (v0.41): reto ou na diagonal, uma célula é um passo, no mesmo tempo (o mesmo de pathTimes no servidor);
      // a distância que falta até a célula é a maior das duas (x ou y)
      let rem = e.speed * dt;
      let moved = 0;
      while (rem > 1e-6 && e.path) {
        const tx = e.path[e.k][0], ty = e.path[e.k][1];
        const dx = tx - e.x, dy = ty - e.y, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (d > 0.02) { const nd = Avatar.dirOf(Math.sign(Math.round(dx * 10)), Math.sign(Math.round(dy * 10))); if (nd) e.dir = nd; }
        if (d <= rem) {
          e.x = tx; e.y = ty; rem -= d; moved += d;
          e.k++;
          if (e.k >= e.path.length) {
            e.path = null;
            if (e.me && this.pendingTalk) { const id = this.pendingTalk; this.pendingTalk = null; this.emit('arrived', id); }
          }
        } else {
          e.x += dx / d * rem; e.y += dy / d * rem; moved += rem; rem = 0;
        }
      }
      e.walkPh += moved * 2;      // 2 ciclos de passo por célula
      if (e.trail) {
        const last = e.trail[e.trail.length - 1];
        if (Math.hypot(e.x - last.x, e.y - last.y) > 0.2) { e.trail.push({ x: e.x, y: e.y }); if (e.trail.length > 16) e.trail.shift(); }
      }
    }
  },
  // posição (em células) do companheiro i do bando: segue o rastro do líder; parado, fica agrupado atrás dele
  packFollower(e, i) {
    const want = 0.45 + i * 0.4;
    let acc = 0, px = e.x, py = e.y;
    for (let k = e.trail.length - 1; k >= 0; k--) {
      const q = e.trail[k], d = Math.hypot(q.x - px, q.y - py);
      if (acc + d >= want && d > 0) { const f = (want - acc) / d; return { x: px + (q.x - px) * f, y: py + (q.y - py) * f, moving: !!e.path }; }
      acc += d; px = q.x; py = q.y;
    }
    // rastro curto (parado): agrupados atrás, um de cada lado
    return { x: e.x + (i ? 0.3 : -0.3), y: e.y - 0.28 + i * 0.06, moving: false };
  },
  // quem está nesta célula (para o toque)
  isWalkable(x, y) {
    const m = this.map;
    if (!m || x < 0 || y < 0 || x >= m.width || y >= m.height) return false;
    if (this.walk[y * m.width + x] === 1) return true;
    const me = this.me();
    if (me && me.fl) return this.fly[y * m.width + x] === 1;       // montaria que voa: por cima dos obstáculos
    return !!(me && me.sw && this.water[y * m.width + x] === 1);   // barco ou montaria que nada ou voa
  },
  nodeAt(x, y) { for (const n of this.nodes.values()) if (n.x === x && n.y === y) return n; return null; },
};
