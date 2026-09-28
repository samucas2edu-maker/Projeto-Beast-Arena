'use strict';
// =============================================================
// Mundo em tempo real no aparelho: conexão WebSocket com o servidor
// e o espelho do que está no mapa (jogadores, NPCs, monstros).
// O aparelho não decide nada aqui: pede "quero ir para x,y" / "quero
// enfrentar este monstro" e anima os caminhos que o servidor mandar.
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
  walk: null,             // grade de passagem (só para dicas na tela; quem decide é o servidor)
  meId: null,
  channel: 1,
  channels: 1,
  ents: new Map(),        // id -> entidade (jogador, NPC ou monstro)
  chat: [],               // últimas mensagens do mapa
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
      case 'mv': case 'mmv': this.setPath(m.id, m.p); break;
      case 'st': case 'mst': { const e = this.ents.get(m.id); if (e) e.st = m.st || ''; break; }
      case 'm+': this.addMonster(m); break;
      case 'm-': {
        const e = this.ents.get(m.id);
        if (e) { this.ents.delete(m.id); this.emit('poof', e); }
        break;
      }
      case 'say': {
        const e = this.ents.get(m.id);
        if (e) e.bubble = { text: m.text, until: performance.now() + 5000 + m.text.length * 60 };
        this.pushChat({ name: m.name, text: m.text, me: m.id === this.meId });
        break;
      }
      case 'emo': { const e = this.ents.get(m.id); if (e) e.emote = { id: m.e, until: performance.now() + 2600 }; break; }
      case 'enc': this.emit('encounter', m); break;
      case 'note': this.emit('note', m); break;
      case 'err': this.pendingTalk = null; this.emit('err', m.text); break;
      case 'pong': this.rtt = Math.round(performance.now() - (m.c || 0)); break;
      case 'bye': this.bye = { reason: m.reason, text: m.text }; this.emit('bye', this.bye); break;
      default: break;
    }
  },
  pushChat(entry) {
    entry.at = Date.now();
    this.chat.push(entry);
    if (this.chat.length > 40) this.chat.shift();
    this.emit('chat', entry);
  },
  loadMap(m) {
    const first = !this.map || this.map.id !== m.map.id;
    this.map = m.map;
    this.channel = m.channel;
    this.channels = m.channels;
    this.meId = m.you;
    this.objs = WorldArt.objectsOf(m.map);
    // grade de passagem (dica visual; o servidor confere de novo)
    this.walk = buildWalkGrid(m.map);
    for (const n of m.map.npcs) this.walk[n.y * m.map.width + n.x] = 0;
    this.ents.clear();
    for (const n of m.map.npcs) {
      this.ents.set('npc:' + n.id, { id: 'npc:' + n.id, npcId: n.id, kind: 'npc', name: n.name, look: n.look, role: n.role, x: n.x, y: n.y, path: null, k: 0, speed: 0, dir: n.dir || 's', walkPh: 0, st: '' });
    }
    this.upsertPlayer(m.me);
    for (const p of m.players) this.upsertPlayer(p);
    for (const mo of m.monsters) this.addMonster(mo);
    if (first) this.chat = (m.chat || []).map((c) => ({ name: c.name, text: c.text, at: c.at, old: true }));
    this.pendingTalk = null;
    this.emit('map', { first });
  },
  upsertPlayer(p) {
    let e = this.ents.get(p.id);
    if (!e) {
      e = { id: p.id, kind: 'player', x: p.x, y: p.y, path: null, k: 0, speed: WORLD_SPEED, dir: 's', walkPh: 0 };
      this.ents.set(p.id, e);
    }
    e.name = p.name;
    e.look = p.look;
    e.st = p.st || '';
    e.me = p.id === this.meId;
    if (p.p) this.setPath(p.id, p.p); else if (!e.path) { e.x = p.x; e.y = p.y; }
  },
  addMonster(m) {
    const e = { id: m.id, kind: 'monster', mon: m.mon, name: m.mon.name, level: m.mon.level, x: m.x, y: m.y, path: null, k: 0, speed: MONSTER_SPEED, dir: 's', walkPh: Math.random() * 4, st: m.st || '', born: performance.now() };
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

  // ---------------- pedidos ----------------
  go(x, y) { this.pendingTalk = null; return this.send({ t: 'go', x, y }); },
  engage(id) { this.pendingTalk = null; return this.send({ t: 'engage', id }); },
  talkTo(npc) {
    // anda até o lado do NPC; ao chegar, a tela abre a conversa
    this.pendingTalk = npc.npcId;
    const me = this.me();
    if (me && !me.path && Math.max(Math.abs(me.x - npc.x), Math.abs(me.y - npc.y)) <= TALK_RANGE) { this.emit('arrived', this.pendingTalk); this.pendingTalk = null; return; }
    this.send({ t: 'go', x: npc.x, y: npc.y });
    this.pendingTalk = npc.npcId;
  },
  say(text) { return this.send({ t: 'say', text }); },
  emote(id) { return this.send({ t: 'emote', e: id }); },
  setChannel(n) { return this.send({ t: 'channel', n }); },
  // voltou para a tela do mundo (depois de uma luta, loja...): tira a marca "em combate"
  idle() { return this.send({ t: 'idle' }); },

  // ---------------- animação ----------------
  update(dt) {
    for (const e of this.ents.values()) {
      if (!e.path) continue;
      let rem = e.speed * dt;
      let moved = 0;
      while (rem > 1e-6 && e.path) {
        const tx = e.path[e.k][0], ty = e.path[e.k][1];
        const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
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
    }
  },
  // quem está nesta célula (para o toque)
  isWalkable(x, y) {
    const m = this.map;
    return !!m && x >= 0 && y >= 0 && x < m.width && y < m.height && this.walk[y * m.width + x] === 1;
  },
};
