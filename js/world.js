'use strict';
// =============================================================
// Mundo em tempo real no aparelho: conexão WebSocket com o servidor
// e o espelho do que está no mapa (jogadores, NPCs, monstros).
// O aparelho não decide nada aqui: pede "quero ir para x,y" / "quero
// enfrentar este monstro" e anima os caminhos que o servidor mandar.
// Desde a v0.33 o próprio passo é previsto: o aparelho roda o mesmo A*
// do servidor (js/path.js) e começa a andar na hora; quando o caminho
// do servidor chega, continua dele a partir de onde já está.
// Desde a v0.45 o analógico (e as setas) anda livre, na direção exata
// do dedo: o aparelho dá os passos na hora e manda ao servidor, que dá
// os mesmos passos com a mesma conta (freeMove) e confere o relógio.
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
  seq: 0,                 // número do último pedido de movimento (go ou passos do analógico); o servidor devolve no "mv"
  seqAck: 0,              // o último que o servidor já respondeu
  stk: null,              // andando pelo analógico (v0.45): ver freeStart
  predAt: 0,
  meId: null,
  channel: 1,
  channels: 1,
  ents: new Map(),        // id -> entidade (jogador, NPC, monstro ou chefe)
  nodes: new Map(),       // id -> recurso das profissões { job, lv, rar, item, x, y, left, max, deep, done }
  gather: null,           // coleta em andamento deste jogador { id, ms, at, energy }
  pendingGather: null,    // indo até um recurso (o servidor começa a coleta ao chegar)
  chat: [],               // últimas mensagens, em ordem: { kind: map|world|party|whisper|sys|news|place, name, text, at, me, out, with }
  myName: '',             // o nome do meu personagem (para marcar as minhas falas)
  chatPlace: null,        // mapa e canal do chat do Mapa (ao mudar, as falas do lugar de antes saem)
  worldSlow: 8000,        // no Mundo, uma fala a cada tanto (o servidor manda; js/chat.js mostra a espera)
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
        this.myName = m.name || '';
        if (m.worldSlow) this.worldSlow = m.worldSlow;
        // (v0.50) as últimas falas do Mundo: entram no lugar das que a tela tinha (sem repetir ao reconectar)
        this.chatHistory('world', m.world, m.now);
        this.retries = 0;
        this.setStatus('online');
        clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => { this.sentAt = performance.now(); this.send({ t: 'ping', c: this.sentAt }); }, 15000);
        break;
      case 'map': this.loadMap(m); if (typeof Screens !== 'undefined' && Screens.current === 'world') this.idle(); break;
      case '+': this.upsertPlayer(m); break;
      case '-': this.ents.delete(m.id); break;
      // caminho (p) ou, andando pelo analógico, a posição e a direção (x, y, a); para este jogador, só quando o
      // servidor corrige onde ele está (fix: o número do envio)
      case 'mv':
        if (m.id === this.meId) { if (m.p) this.syncMe(m.p, m.n); else this.freeFix(m); }
        else if (m.p) this.setPath(m.id, m.p); else this.setFree(m.id, m.x, m.y, m.a);
        break;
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
      // (v0.46) a fila de monstros da equipe de um jogador mudou (equipe, nocaute, cura ou "ocultar meus monstros")
      case 'fo': { const e = this.ents.get(m.id); if (e && e.kind === 'player') e.fo = this.foOf(m.fo); break; }
      // (v0.46) passou a ver (ou deixou de ver) a perfeição dos monstros no mapa: o colar ou o traje de apoiador
      case 'mpf': for (const e of this.ents.values()) if (e.kind === 'monster') e.pf = this.pfOf(m.pf && m.pf[e.id]); break;
      case 'm-': {
        const e = this.ents.get(m.id);
        if (e) { this.ents.delete(m.id); this.emit('poof', e); }
        break;
      }
      case 'say': {
        // ch: 'party' (grupo), 'world' (o Mundo, v0.50) ou nenhum (o mapa: balão em cima de quem falou)
        const kind = m.ch === 'party' || m.ch === 'world' ? m.ch : 'map';
        if (kind === 'map') {
          const e = this.ents.get(m.id);
          if (e && Settings.v.bubbles) e.bubble = { text: m.text, until: performance.now() + 5000 + m.text.length * 60 };
        }
        this.pushChat({ kind, name: m.name, text: m.text, me: kind === 'map' ? m.id === this.meId : m.name === this.myName });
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
        this.pushChat({ kind: 'whisper', name: m.from || m.to, with: m.from || m.to, out: !m.from, text: m.text });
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
      case 'ranked': this.emit('ranked', m); break;   // (v0.50) a partida do Ranqueado (js/ranked.js)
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
    Object.assign(e, { bossId: b.id, name: b.name, type: b.type, mon: b.mon, level: b.mon.level, st: b.st, lobby: b.lobby, respawnAt: b.respawnAt, players: b.players, hunt: !!b.hunt });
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
  // (v0.50) a mensagem nova vai para o fim da lista; cada canal guarda até CHAT_KEEP (o Mundo cheio não apaga os sussurros)
  CHAT_KEEP: 120,
  pushChat(entry) {
    entry.at = Date.now();
    entry.kind = entry.kind || 'map';
    this.chat.push(entry);
    this.trimChat(entry.kind);
    this.emit('chat', entry);
  },
  trimChat(kind) {
    let n = 0;
    for (const c of this.chat) if (c.kind === kind) n++;
    for (let i = 0; n > this.CHAT_KEEP && i < this.chat.length; i++) if (this.chat[i].kind === kind) { this.chat.splice(i--, 1); n--; }
  },
  // as falas que o servidor guardou (as do Mundo na entrada, as do mapa ao chegar): trocam as desse canal, nos
  // horários da tela (now: o relógio do servidor), e ficam marcadas old (não aparecem no canto do mapa)
  // (header: a linha de onde se está, antes das falas do lugar)
  chatHistory(kind, list, now, header) {
    const skew = typeof now === 'number' ? now - Date.now() : 0;
    const old = (list || []).map((c) => ({ kind, name: c.name, text: c.text, at: (c.at || 0) - skew, old: true, me: c.name === this.myName }));
    if (header) old.unshift({ kind: 'place', text: header, at: (old.length ? Math.min(...old.map((c) => c.at)) : Date.now()) - 1 });
    this.chat = this.chat.filter((c) => c.kind !== kind && (!header || c.kind !== 'place')).concat(old).sort((a, b) => a.at - b.at);
    this.trimChat(kind);
    this.emit('chat', null);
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
    this.stk = null;                   // nem os passos do analógico (recomeça do lugar novo)
    this.ents.clear();
    for (const n of m.map.npcs) this.addNpc(n);
    this.upsertPlayer(m.me);
    for (const p of m.players) this.upsertPlayer(p);
    for (const mo of m.monsters) this.addMonster(mo);
    for (const b of m.bosses || []) this.upsertBoss(b);
    // (v0.49.1) na área da Caçada aos Soberanos o treinador chega olhando para o chefe do dia: a fila da equipe começa
    // atrás dele, no caminho, e não entre ele e o chefe
    if (first && m.map.hunt) {
      const me = this.me(), b = this.bosses()[0];
      if (me && b) { const nd = Avatar.dirOf(Math.sign(b.x - me.x), Math.sign(b.y - me.y)); if (nd) me.dir = nd; }
    }
    this.nodes = new Map((m.nodes || []).map((n) => [n.id, this.nodeOf(n)]));
    this.gather = null;
    this.pendingGather = null;
    // (v0.50) o chat do Mapa é o do lugar: mudou de mapa ou de canal, saem as falas de antes e entram as de lá (os sussurros,
    // o grupo e o Mundo continuam); a lista ganha a linha de onde se está
    const place = m.map.id + ':' + m.channel;
    if (place !== this.chatPlace) {
      this.chatPlace = place;
      this.chatHistory('map', m.chat, m.now, m.map.name + (m.map.private ? ' · só você e o seu grupo' : m.channels > 1 ? ' · canal ' + m.channel : ''));
    }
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
    e.fo = this.foOf(p.fo);   // (v0.46) os monstros da equipe que seguem o treinador
    e.me = p.id === this.meId;
    if (e.me) { if (p.p) this.syncMe(p.p); else if (!e.path && !this.predicting() && !this.stk) { e.x = p.x; e.y = p.y; } }
    else if (p.p) this.setPath(p.id, p.p);
    else if (typeof p.a === 'number') this.setFree(p.id, p.x, p.y, p.a);
    else if (!e.path && !e.fr) { e.x = p.x; e.y = p.y; }
  },
  // coleta de um jogador (o recurso [x, y, nível da ferramenta]): marca o começo do golpe e de que lado ele fica
  // (west: recurso bem ao norte ou ao sul é golpeado na diagonal do lado para onde o personagem já olhava;
  // a tela vira para o recurso quando ele para de andar: WorldView.gatherDir)
  setGather(e, gn) {
    if (!gn || !Number.isInteger(gn[0]) || !Number.isInteger(gn[1])) { e.gat = null; return; }
    e.gat = { x: gn[0], y: gn[1], tl: clamp(gn[2] | 0, 1, JOB_MAX), t0: performance.now(), hits: 0, west: e.dir === 'w' || e.dir === 'sw' || e.dir === 'nw' };
  },
  addMonster(m) {
    const e = { id: m.id, kind: 'monster', mon: m.mon, name: m.mon.name, level: m.mon.level, x: m.x, y: m.y, path: null, k: 0, speed: MONSTER_SPEED, dir: 's', walkPh: Math.random() * 4, st: m.st || '', born: performance.now(),
      pf: this.pfOf(m.pf) };
    // bando: o líder e até 2 companheiros seguindo o rastro dele (só visual; n = tamanho do bando)
    if (m.pack && Array.isArray(m.pack.looks)) { e.pack = { n: m.pack.n | 0, name: String(m.pack.name || ''), looks: m.pack.looks.slice(0, 2) }; e.trail = [{ x: m.x, y: m.y }]; }
    this.ents.set(m.id, e);
    if (m.p) this.setPath(m.id, m.p);
  },
  // a perfeição que o servidor mandou (só para quem vê: v0.46) { p: %, g: nota } ou null
  pfOf(v) {
    return v && Number.isInteger(v.p) && v.p >= 0 && v.p <= 100 && PERFECTION_GRADES.some((g) => g.id === v.g) ? { p: v.p, g: v.g } : null;
  },
  // caminho novo: começa na célula que o servidor diz; longe demais = teletransporta
  setPath(id, p) {
    const e = this.ents.get(id);
    if (!e || !Array.isArray(p) || !p.length) return;
    if (Math.abs(e.x - p[0][0]) + Math.abs(e.y - p[0][1]) > 3) { e.x = p[0][0]; e.y = p[0][1]; }
    e.path = p;
    e.k = 0;
    e.fr = null;
  },
  // outro jogador andando pelo analógico (v0.45): onde o servidor o tem e para onde vai (a: direção, -1 parado); a
  // tela continua o movimento até o próximo envio (freeFollow)
  setFree(id, x, y, a) {
    const e = this.ents.get(id);
    if (!e || typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return;
    e.path = null;
    e.fr = { x, y, a: Number.isInteger(a) && a >= 0 && a < FREE_DIR_N ? a : -1, at: performance.now() };
    if (Math.hypot(e.x - x, e.y - y) > 3) { e.x = x; e.y = y; }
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
  // a grade com que o servidor anda com este jogador (a pé, na água ou voando); e: outro jogador
  walkFn(e) {
    const m = this.map, me = e || this.me();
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
    // o servidor levou o personagem por conta própria (desceu da montaria na água...): os passos do analógico que
    // ainda não chegaram lá ficam de lado (ele os recusa) e, segurando o dedo, recomeça daqui
    if (this.stk) { const st = this.stk; this.stk = null; e.x = st.sx; e.y = st.sy; }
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
    this.freeEnd();
    this.pendingTalk = null;
    const n = this.seq + 1;
    if (!this.send({ t: 'go', x, y, n })) return false;
    this.seq = n;
    this.predAt = performance.now();
    this.predict(x, y);
    return true;
  },
  // pedidos que o aparelho não prevê (o servidor leva o personagem): o caminho que vier deles vale, mesmo com uma
  // previsão de antes sem resposta; levam um número, como o go, para a resposta de um pedido já trocado por outro
  // (o analógico, um toque...) ficar de lado
  sendPath(msg) {
    this.freeEnd();
    this.pendingTalk = null;
    msg.n = this.seq + 1;
    if (!this.send(msg)) return false;
    this.seq = this.seqAck = msg.n;
    return true;
  },
  engage(id) { return this.sendPath({ t: 'engage', id }); },
  talkTo(npc) {
    // anda até o lado do NPC; ao chegar, a tela abre a conversa (perto: pela célula em que o servidor o tem)
    this.freeEnd();
    this.pendingTalk = npc.npcId;
    const me = this.me();
    if (me && !me.path && Math.max(Math.abs(Math.round(me.x) - npc.x), Math.abs(Math.round(me.y) - npc.y)) <= TALK_RANGE) { this.emit('arrived', this.pendingTalk); this.pendingTalk = null; return; }
    this.go(npc.x, npc.y);
    this.pendingTalk = npc.npcId;
  },
  say(text, ch) { return this.send(ch === 'world' ? { t: 'say', text, ch } : { t: 'say', text }); },
  partySay(text) { return this.send({ t: 'party.say', text }); },
  whisper(to, text) { return this.send({ t: 'whisper', to, text }); },
  emote(id) { return this.send({ t: 'emote', e: id }); },
  // chefe: entra na sala de espera com um monstro (o servidor leva o personagem até lá)
  bossJoin(id, monsters) { this.pendingBoss = id; return this.sendPath({ t: 'boss.join', id, monsters }); },
  bossLeave() { this.pendingBoss = null; return this.send({ t: 'boss.leave' }); },
  // recurso: anda até ele e coleta (ferramenta, nível, energia e distância conferidos no servidor)
  gatherAt(id) { this.pendingGather = id; return this.sendPath({ t: 'gather', id }); },
  setChannel(n) { return this.send({ t: 'channel', n }); },
  // segundos até poder trocar de canal de novo (v0.41; o servidor confere)
  chanWait() { return Math.max(0, Math.ceil(((this.chanAt || 0) + CHANNEL_COOLDOWN * 1000 - Date.now()) / 1000)); },
  // voltou para a tela do mundo (depois de uma luta, loja...): tira a marca "em combate"
  idle() { return this.send({ t: 'idle' }); },

  // ---------------- analógico e setas: movimento livre (v0.45) ----------------
  // Antes o joystick pedia trechos de 3 células numa de 8 direções: virar esperava o passo de agora acabar, girar o
  // dedo em círculo dava um octógono torto e a diagonal (passo inteiro no tempo de um reto) andava 41% mais rápido.
  // Agora o personagem anda na direção exata do dedo (FREE_DIR_N direções), sempre na mesma velocidade, e para na
  // hora ao soltar. Os passos são de FREE_TICK ms (freeMove, a mesma conta do servidor); a cada FREE_SEND ms (e ao
  // soltar) vão ao servidor ({ t: 'stk', n, k: [[direção, passos]...], x, y }), que dá os mesmos passos e confere o
  // relógio; se ele corrigir (fix: o número do envio), a tela refaz dali os passos mandados depois (freeFix).
  // stk: { d (direção de agora, -1 parado), sx, sy (onde está), px, py (antes do último passo: a tela desenha entre os
  // dois), acc, last (relógio dos passos), k (passos ainda não mandados), ticks, log ([{ n, k }] mandados), n0 (número
  // do primeiro envio), start ([x, y] de onde começou: vai no primeiro envio), ended, sentAt, ox, oy (resto de uma
  // correção, que some aos poucos) }
  // a direção deste quadro (0 a FREE_DIR_N - 1; -1: soltou ou nenhuma)
  stick(d) {
    const me = this.me();
    if (!me || !this.map || this.status !== 'online') { if (d < 0) this.freeEnd(); return; }
    if (d < 0) {
      const st = this.stk;
      if (st && st.d >= 0) { st.d = -1; this.freeFlush(true); }
      return;
    }
    if (!this.stk) this.freeStart(me);
    this.stk.d = d;
  },
  // começa de onde o personagem está (no meio de um caminho, inclusive: o resto dele fica para trás)
  freeStart(me) {
    const x = me.x, y = me.y, now = performance.now();
    me.path = null;
    this.pendingTalk = null;
    this.stk = { d: -1, sx: x, sy: y, px: x, py: y, acc: 0, last: now, k: [], ticks: 0, log: [], n0: this.seq + 1, start: [x, y], ended: false, sentAt: now, ox: 0, oy: 0 };
  },
  // manda os passos dados desde o último envio (end: parou)
  freeFlush(end) {
    const st = this.stk;
    if (!st || (!st.k.length && (!end || st.ended) && !st.start)) return;
    const n = this.seq + 1;
    const msg = { t: 'stk', n, k: st.k, x: st.sx, y: st.sy };
    if (st.start) { msg.x0 = st.start[0]; msg.y0 = st.start[1]; }
    if (end) msg.end = 1;
    const k = st.k;
    st.k = []; st.ticks = 0; st.sentAt = performance.now();
    if (!this.send(msg)) return;       // sem conexão: a volta manda o mapa de novo e tudo recomeça de lá
    this.seq = n; this.seqAck = n;
    st.start = null;
    st.ended = !!end;
    st.log.push({ n, k });
    if (st.log.length > 60) st.log.shift();
  },
  // sai do movimento livre (um caminho vai começar: toque, monstro, recurso, chefe, NPC): manda o que faltava
  freeEnd() {
    const st = this.stk;
    if (!st) return;
    this.freeFlush(true);
    this.stk = null;
    const me = this.me();
    if (me) { me.x = st.sx; me.y = st.sy; }
  },
  // os passos deste quadro (no relógio do aparelho, não no dt da tela, que tem teto)
  freeUpdate(e, dt) {
    const st = this.stk, now = performance.now();
    st.acc = Math.min(st.acc + (now - st.last), 250);
    st.last = now;
    if (st.acc >= FREE_TICK) {
      const walk = this.walkFn();
      while (st.acc >= FREE_TICK) {
        st.acc -= FREE_TICK;
        st.px = st.sx; st.py = st.sy;
        if (st.d < 0) continue;
        const q = freeMove(st.sx, st.sy, st.d, e.speed, walk);
        if (q[0] === st.sx && q[1] === st.sy) continue;      // encostado na parede: não anda nem conta
        st.sx = q[0]; st.sy = q[1];
        const last = st.k[st.k.length - 1];
        if (last && last[0] === st.d && last[1] < 60) last[1]++; else st.k.push([st.d, 1]);
        st.ended = false;
        if (++st.ticks >= 50 || st.k.length >= 40) this.freeFlush(false);
      }
    }
    if (st.k.length && now - st.sentAt >= FREE_SEND) this.freeFlush(false);
    // desenha entre os dois últimos passos (anda liso em qualquer taxa de quadros) mais o resto de uma correção
    const f = st.acc / FREE_TICK, keep = Math.exp(-dt / 0.08);
    st.ox *= keep; st.oy *= keep;
    const x = st.px + (st.sx - st.px) * f + st.ox, y = st.py + (st.sy - st.py) * f + st.oy;
    const moved = Math.hypot(x - e.x, y - e.y);
    e.x = x; e.y = y;
    if (st.d >= 0) { const v = FREE_DIRS[st.d], nd = Avatar.dirOf(v[0], v[1]); if (nd) e.dir = nd; }
    if (moved > 1e-4) { e.walkPh += moved * 2; e.mvT = now; }
  },
  // o servidor diz onde o personagem está de verdade (fix: depois de qual envio). Andando pelo analógico, refaz dali
  // os passos mandados depois e os ainda não mandados (a tela vai para lá aos poucos); parado, vai para lá
  freeFix(m) {
    const e = this.me(), st = this.stk;
    if (!e || typeof m.x !== 'number' || typeof m.y !== 'number' || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    const n = typeof m.fix === 'number' ? m.fix : null;
    if (st) {
      if (n == null || n < st.n0) return;            // é de antes destes passos (ou o servidor ainda não os viu)
      const walk = this.walkFn();
      let x = m.x, y = m.y;
      const steps = (k) => { for (const [d, c] of k) for (let i = 0; i < c; i++) { const q = freeMove(x, y, d, e.speed, walk); x = q[0]; y = q[1]; } };
      for (const L of st.log) if (L.n > n) steps(L.k);
      steps(st.k);
      const dx = x - st.sx, dy = y - st.sy;
      st.sx = x; st.sy = y; st.px += dx; st.py += dy;
      if (Math.hypot(dx, dy) < 2) { st.ox -= dx; st.oy -= dy; } else { st.ox = 0; st.oy = 0; st.px = x; st.py = y; }
      return;
    }
    if (n == null ? this.predicting() : n !== this.seq) return;   // um pedido mais novo vai responder
    if (n != null) this.seqAck = n;
    e.path = null;
    e.x = m.x; e.y = m.y;
  },
  // outro jogador andando pelo analógico: continua na direção dele a partir do que o servidor mandou (até o próximo
  // envio; no máximo 2,5 envios sem notícia) e chega lá aos poucos
  freeFollow(e, dt) {
    const f = e.fr, now = performance.now();
    let tx = f.x, ty = f.y;
    if (f.a >= 0) {
      const walk = this.walkFn(e);
      for (let i = Math.floor(Math.min(now - f.at, FREE_SEND * 2.5) / FREE_TICK); i > 0; i--) { const q = freeMove(tx, ty, f.a, e.speed, walk); tx = q[0]; ty = q[1]; }
    }
    const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
    if (d > 3) { e.x = tx; e.y = ty; return; }
    const k = 1 - Math.exp(-dt * 14);
    e.x += dx * k; e.y += dy * k;
    if (f.a >= 0) { const v = FREE_DIRS[f.a], nd = Avatar.dirOf(v[0], v[1]); if (nd) e.dir = nd; }
    if (d * k > 1e-4) { e.walkPh += d * k * 2; e.mvT = now; }
    if (f.a < 0 && d < 0.01) { e.x = tx; e.y = ty; e.fr = null; }   // parou e chegou: fica
  },
  // andando agora (caminho, analógico ou outro jogador andando livre): a tela anima as passadas
  moving(e) { return !!e.path || (!!e.mvT && performance.now() - e.mvT < 120); },

  // ---------------- a fila de monstros atrás do treinador (v0.46) ----------------
  // Pedido do dono do jogo: os monstros da equipe ativa andam em fila atrás do treinador, com um espaço entre eles. O
  // servidor manda só a aparência (fo, sem os nocauteados); a tela guarda o rastro do treinador (ftr, do ponto mais
  // antigo ao mais novo) e cada monstro anda por ele a uma distância do da frente (WorldView.followers)
  FO_MAX: 3,
  FO_TRAIL: 7,         // células de rastro guardadas (a fila inteira cabe nelas)
  foOf(list) {
    if (!Array.isArray(list)) return null;
    const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
    const out = [];
    for (const x of list.slice(0, this.FO_MAX)) {
      if (!x || typeof x !== 'object' || !own(FAMILIES, x.family) || !own(ELEMENTS, x.element) || !x.parts || typeof x.parts !== 'object' || !x.colors || typeof x.colors !== 'object') continue;
      const look = { family: x.family, parts: x.parts, element: x.element, size: Number.isFinite(x.size) ? clamp(x.size, 0.5, 3) : 1, colors: x.colors };
      if (typeof BOSS_MODELS !== 'undefined' && own(BOSS_MODELS, x.model)) look.model = x.model;
      if (x.tint && typeof bossTintOk === 'function' && bossTintOk(x.tint)) look.tint = x.tint;
      out.push(look);
    }
    return out.length ? out : null;
  },
  trailTick(e) {
    if (!e.fo) { e.ftr = null; return; }
    const tr = e.ftr;
    if (!tr) { e.ftr = this.trailStart(e); return; }
    const last = tr[tr.length - 1], d = Math.hypot(e.x - last.x, e.y - last.y);
    if (d > 4) { e.ftr = this.trailStart(e); e.fgap = null; return; }   // teleporte: a fila recomeça atrás dele
    if (d < 0.1) return;
    tr.push({ x: e.x, y: e.y });
    let len = 0;
    for (let k = tr.length - 1; k > 0; k--) {
      len += Math.hypot(tr[k].x - tr[k - 1].x, tr[k].y - tr[k - 1].y);
      if (len > this.FO_TRAIL) { tr.splice(0, k - 1); break; }
    }
  },
  // ao aparecer: a fila numa linha reta atrás do treinador (ou para o lado que estiver livre), já com espaço
  trailStart(e) {
    const V = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0], se: [1, 1], sw: [-1, 1], ne: [1, -1], nw: [-1, -1] };
    const f = V[e.dir] || [0, 1];
    const m = this.map;
    const free = (x, y) => !!m && x >= 0 && y >= 0 && x < m.width && y < m.height && (this.walk[y * m.width + x] === 1 || this.water[y * m.width + x] === 1);
    let best = null, bestRun = -1;
    for (const [dx, dy] of [[-f[0], -f[1]], [f[1], -f[0]], [-f[1], f[0]], f]) {
      const n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
      let run = 0;
      while (run < this.FO_TRAIL && free(Math.round(e.x + ux * (run + 1)), Math.round(e.y + uy * (run + 1)))) run++;
      if (run > bestRun) { best = [ux, uy]; bestRun = run; }
      if (run >= 5) break;   // (atrás dele, se couber a fila; senão, o lado mais livre)
    }
    const out = [];
    for (let k = Math.max(0, bestRun); k > 0; k -= 0.5) out.push({ x: e.x + best[0] * k, y: e.y + best[1] * k });
    out.push({ x: e.x, y: e.y });
    return out;
  },
  // o ponto do rastro a S células do treinador (dx, dy: para onde se anda ali)
  trailAt(e, S) {
    const tr = e.ftr || [];
    let acc = 0, px = e.x, py = e.y;
    for (let k = tr.length - 1; k >= 0; k--) {
      const q = tr[k], d = Math.hypot(q.x - px, q.y - py);
      if (d > 1e-6 && acc + d >= S) { const f = (S - acc) / d; return { x: px + (q.x - px) * f, y: py + (q.y - py) * f, dx: px - q.x, dy: py - q.y }; }
      acc += d; px = q.x; py = q.y;
    }
    return { x: px, y: py, dx: 0, dy: 0 };
  },

  // ---------------- animação ----------------
  update(dt) {
    for (const e of this.ents.values()) if (e.kind === 'player') this.trailTick(e);
    for (const e of this.ents.values()) {
      if (e.me && this.stk) { this.freeUpdate(e, dt); continue; }
      if (e.fr) { this.freeFollow(e, dt); continue; }
      if (!e.path) continue;
      // reto ou na diagonal, na mesma velocidade (v0.45; o passo na diagonal leva √2 do tempo do reto, como no
      // servidor, pathTimes): a distância que falta até a célula é a de verdade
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
