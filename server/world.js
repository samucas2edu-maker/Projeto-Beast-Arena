'use strict';
// =============================================================
// Mundo em tempo real (WebSocket em /ws).
//
// Os jogadores se veem e interagem nos mapas; o servidor controla
// tudo o que acontece no mundo:
//  - posição: o aparelho só pede "quero ir para x,y"; o servidor
//    calcula o caminho (A*), guarda o horário de partida e avisa a
//    todos do mapa. Onde cada um está é sempre conta do servidor.
//  - instâncias (canais): cada mapa tem 1 ou mais cópias com lotação
//    máxima; jogadores e monstros de um canal não veem os de outro.
//  - monstros no mapa (estilo Wakfu): áreas com população máxima,
//    reaparecimento com tempo, passeio dentro da área. Tocar num
//    monstro leva o jogador até ele e começa o encontro; enquanto a
//    luta acontece o monstro fica "em combate" (ninguém mais pega).
//  - portais entre mapas, chat do mapa com limites e emotes.
//  - chefes: ficam parados no mapa; quem toca num deles anda até lá.
//    Regional (Soberano) é solo e a luta começa na hora; Global só em
//    grupo, com sala de espera do grupo (até 3 monstros por jogador,
//    6 no total) e uma luta só, simulada para todos.
// Batalhas são decididas em server/game.js (e server/bosses.js).
// =============================================================

const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { findPath, nearestWalkable } = require('./path');
const { publicMap, publicNpc } = require('./content');
const { nameKey } = require('./names');
const { banMessage } = require('./auth');

const TICK_MS = 100;
const PATH_GAP = 80;               // pedidos de caminho de um jogador: um a cada 80 ms (o que chega antes espera a vez)
const NEAR_AHEAD = 300;           // NPC ao alcance: conta onde o jogador estará daqui a 300 ms (o aparelho anda na frente)
const HELLO_TIMEOUT = 8000;
const PING_EVERY = 25e3;
const LOCK_MS = 5 * 60e3;         // monstro "em combate" sem notícia do jogador: volta a ficar livre
const FIGHT_MS = 8 * 60e3;        // jogador marcado "em combate" por no máximo isso
const RESERVE_MS = 3500;          // folga para chegar até o monstro depois do caminho
const EMPTY_CHANNEL_MS = 5 * 60e3;
const EMPTY_PRIVATE_MS = 60e3;       // cópia de estabelecimento vazia: fecha depois de 1 min
const CHAT_MAX = 140;
const CHAT_HISTORY = 20;
// (v0.50, pedido do dono do jogo: "precisamos trabalhar melhor na interface do chat e no chat em geral") o Mundo:
// um canal com todos os jogadores do jogo, com as últimas falas para quem entra e uma fala a cada WORLD_SLOW por pessoa
const WORLD_CHAT_HISTORY = 30;
const WORLD_SLOW = 8000;
const RECALL_COOLDOWN = 20e3;
const BOSS_HOLD = 15000;          // alguém foi enfrentá-lo: fica parado esperando (ms)
const BOSS_MIN_GAP = 3000;        // intervalo mínimo entre duas lutas de chefe do mesmo jogador
const PACK_CHANCE = 0.25;         // chance de nascer um bando (3 a 6) no lugar de um monstro sozinho (área: "packs")
const CHALLENGE_GAP = 3000;       // Ilha dos Desafios: folga depois da luta do grupo antes da próxima (ms)
const HUNT_BOSS = 'cacada';       // (v0.49.1) o chefe do dia na área da Caçada aos Soberanos
const HUNT_ROAM = 2;              // ... passeia pouco: fica no círculo de pedra
const DAY_MS = 86400e3;

function createWorld({ db, auth, G, version, clientIp, originOk, connLimit, channelCooldown }) {
  let C = null;                       // conteúdo (server/content.js); trocado em reload()
  const sessions = new Map();         // accountId -> sessão
  const channels = new Map();         // mapId -> [instância]
  let hooks = { engage: null, visit: null, bossCheck: null, bossFight: null, visibility: null, huntBoss: null, huntExit: null };
  // extensões (social, bosses, moderação): mensagens novas e ganchos
  const handlers = {};            // tipo de mensagem -> fn(sessão, mensagem)
  const endHooks = [];            // sessão saiu do jogo
  const enterHooks = [];          // sessão entrou num mapa
  const sayHooks = [];            // antes de publicar uma fala: false = barra; string = texto novo
  const worldChat = [];           // (v0.50) as últimas falas do Mundo { name, text, at, acc }
  const commandHooks = [];        // fala começando com "/": true = tratado
  const helloHooks = [];          // sessão entrou no jogo (antes de entrar no mapa)
  const byName = new Map();       // chave do nome -> sessão
  // troca de canal (v0.41): uma a cada CHANNEL_COOLDOWN segundos por conta (vale também depois de reconectar)
  let chanCool = (channelCooldown != null ? channelCooldown : G.CHANNEL_COOLDOWN) * 1000;
  const chanAt = new Map();       // accountId -> quando trocou de canal pela última vez (ms)
  let tickTimer = null, pingTimer = null;
  let wss = null;
  const rand = () => crypto.randomBytes(4).readUInt32LE(0) / 4294967296;
  const newId = (p) => p + crypto.randomBytes(6).toString('base64url');
  const randInt = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));

  // ---------------- movimento (servidor manda) ----------------
  // entidade: { x, y, path, times, t0, speed } — path[0] é onde ela está em t0 (ms). Jogador andando pelo analógico
  // (movimento livre, v0.45): free, com a posição de verdade em fx, fy (com fração), a direção em fa (-1: parado) e
  // x, y = a célula arredondada (a que o resto do servidor confere)
  function setPath(e, path, at) {
    e.free = false;
    e.path = path.length > 1 ? path : null;
    e.times = e.path ? G.pathTimes(path, e.speed) : null;
    e.t0 = at;
    e.x = path[0][0]; e.y = path[0][1];
  }
  const elapsed = (e, t) => (t - e.t0) / 1000;
  // de onde sai um caminho novo: se está no meio de um passo, termina o passo primeiro; andando pelo analógico, da
  // célula em que está, quando o relógio do movimento deixar e depois de chegar ao meio dela (onStick)
  function nextStart(e, t) {
    if (e.free) return { x: e.x, y: e.y, at: Math.max(t, e.clk || 0) + Math.hypot(e.fx - e.x, e.fy - e.y) / e.speed * 1000 };
    if (!e.path) return { x: e.x, y: e.y, at: t };
    const el = elapsed(e, t), T = e.times, n = e.path.length;
    if (el >= T[n - 1]) { const l = e.path[n - 1]; return { x: l[0], y: l[1], at: t }; }
    if (el <= 0) return { x: e.path[0][0], y: e.path[0][1], at: e.t0 };
    let i = 0;
    while (i + 1 < n && T[i + 1] <= el) i++;
    return { x: e.path[i + 1][0], y: e.path[i + 1][1], at: e.t0 + T[i + 1] * 1000 };
  }
  // célula ocupada agora (para conferir distâncias)
  function cellAt(e, t) {
    if (!e.path) return [e.x, e.y];
    const el = elapsed(e, t), T = e.times, n = e.path.length;
    if (el >= T[n - 1]) return e.path[n - 1];
    if (el <= 0) return e.path[0];
    let i = 0;
    while (i + 1 < n && T[i + 1] <= el) i++;
    return (el - T[i]) / (T[i + 1] - T[i]) < 0.5 ? e.path[i] : e.path[i + 1];
  }
  // terminou o caminho? fixa a posição final
  function settle(e, t) {
    if (!e.path || elapsed(e, t) < e.times[e.times.length - 1]) return false;
    const l = e.path[e.path.length - 1];
    e.x = l[0]; e.y = l[1]; e.path = null; e.times = null;
    return true;
  }
  // posição agora, com fração (no meio de um passo de caminho, inclusive)
  function posOf(e, t) {
    if (e.free) return [e.fx, e.fy];
    if (!e.path) return [e.x, e.y];
    const el = elapsed(e, t), T = e.times, n = e.path.length;
    if (el >= T[n - 1]) return e.path[n - 1].slice();
    if (el <= 0) return e.path[0].slice();
    let i = 0;
    while (i + 1 < n && T[i + 1] <= el) i++;
    const f = (el - T[i]) / (T[i + 1] - T[i]), A = e.path[i], B = e.path[i + 1];
    return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f];
  }
  const r3 = (v) => Math.round(v * 1000) / 1000;
  // o que o aparelho recebe: posição de partida + resto do caminho (ou, andando pelo analógico, a posição e a direção)
  function motionOut(e, t) {
    if (e.free) return { x: r3(e.fx), y: r3(e.fy), a: e.fa };
    const s = nextStart(e, t);
    if (!e.path || elapsed(e, t) >= e.times[e.times.length - 1]) return { x: s.x, y: s.y };
    const el = elapsed(e, t);
    let i = 0;
    while (i + 1 < e.path.length && e.times[i + 1] <= el) i++;
    const rest = e.path.slice(el <= 0 ? 0 : i + 1);
    return { x: rest[0][0], y: rest[0][1], p: rest.length > 1 ? rest : undefined };
  }

  const walker = (map) => (x, y) => x >= 0 && y >= 0 && x < map.width && y < map.height && map.grid[y * map.width + x] === 1;
  const isWater = (map, x, y) => x >= 0 && y >= 0 && x < map.width && y < map.height && map.water[y * map.width + x] === 1;
  // jogador com montaria que atravessa a água funda (s.water: nada, voa ou navega, v0.29) também anda nela; com
  // montaria que voa (s.fly, v0.33) passa por cima de tudo (objetos, água, lava, penhascos, nuvens...) menos dos
  // NPCs, sem sair do mapa; dentro dos estabelecimentos ninguém voa (map.fly é a grade de andar)
  const walkerFor = (s, map) => {
    if (s && s.fly) return (x, y) => x >= 0 && y >= 0 && x < map.width && y < map.height && map.fly[y * map.width + x] === 1;
    const base = walker(map);
    return s && s.water ? (x, y) => base(x, y) || isWater(map, x, y) : base;
  };
  // por onde passeia cada um: peixes (raça aquática) só na água funda; os outros, em terra
  const stepperFor = (map, family) => (G.familyAquatic(family) ? (x, y) => isWater(map, x, y) : walker(map));
  const WATER_HOW = 'só de barco ou com uma montaria que nada ou voa (a Artesã Iolanda, na vila, ensina a fazer um Barco de Madeira)';
  // não há caminho a pé, mas haveria pela água? (para explicar que precisa de barco ou de montaria que nada ou voa)
  const viaWater = (s, map, from, tx, ty, near) => !s.water
    && !!findPath(map.width, map.height, walkerFor({ water: true }, map), from.x, from.y, tx, ty, { near, maxLen: G.MAX_PATH });
  const waterText = (what) => 'Só dá para chegar ' + what + ' pela água: ' + WATER_HOW + '.';
  const inPortal = (map, x, y) => map.portals.find((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) || null;

  // ---------------- instâncias (canais) ----------------
  function channelsOf(mapId) {
    let list = channels.get(mapId);
    if (!list) { list = []; channels.set(mapId, list); }
    return list;
  }
  function newInstance(mapId) {
    const list = channelsOf(mapId);
    let n = 1;
    while (list.some((i) => i.n === n)) n++;
    const inst = { mapId, n, players: new Map(), monsters: new Map(), spawns: new Map(), bosses: new Map(), nodes: new Map(), nodeDue: [], chat: [], emptySince: Date.now() };
    list.push(inst);
    list.sort((a, b) => a.n - b.n);
    fillSpawns(inst, Date.now(), true);
    fillNodes(inst, Date.now(), true);
    for (const d of Object.values(C.bosses || {})) {
      if (d.map !== mapId) continue;
      inst.bosses.set(d.id, { def: d, state: 'idle', lobby: null, respawnAt: 0, until: 0, won: false,
        ent: { x: d.x, y: d.y, path: null, times: null, t0: Date.now(), speed: G.BOSS_SPEED }, nextWander: Date.now() + randInt(2000, 6000), holdUntil: 0 });
    }
    const hb = isHuntArea(mapId) ? huntBossState(Date.now()) : null;
    if (hb) inst.bosses.set(HUNT_BOSS, hb);
    return inst;
  }
  // ---------------- a área da Caçada aos Soberanos (v0.49.1) ----------------
  // O mapa de mundo.json › cacada.map (privado: uma cópia por jogador ou grupo). O chefe do dia (o mesmo para todos,
  // server/bosses.js: huntBoss) fica no lugar dele (cacada x, y) e passeia pouco; é só para ver e tocar (o painel da
  // caçada; a luta é o comando hunt.fight): ninguém entra na "sala" dele. À meia-noite UTC vira o chefe do dia
  // seguinte. O mapa vai para o aparelho com o chão e a música da terra do chefe de hoje (enterMap), e a saída leva de
  // volta para onde o jogador estava quando veio (enterPortal → hooks.huntExit)
  const isHuntArea = (mapId) => !!(C.world.cacada && C.world.cacada.map === mapId);
  function huntBossOf(t) {
    if (!hooks.huntBoss) return null;
    try { return hooks.huntBoss(t); } catch (e) { console.error('[mundo] chefe da caçada', e); return null; }
  }
  function huntBossState(t) {
    const h = huntBossOf(t);
    if (!h) return null;
    const c = C.world.cacada;
    return { def: { id: HUNT_BOSS, name: h.name, type: h.type, map: c.map, x: c.x, y: c.y, hunt: true, roam: HUNT_ROAM, players: [1, 1] },
      hunt: h, dayN: Math.floor(t / DAY_MS), state: 'idle', lobby: null, respawnAt: 0, until: 0, won: false,
      ent: { x: c.x, y: c.y, path: null, times: null, t0: t, speed: G.BOSS_SPEED }, nextWander: t + randInt(2000, 6000), holdUntil: 0 };
  }
  // tamanho do grupo de um jogador (quem está online: quem sai do jogo sai do grupo, server/social.js); sem grupo, 1
  function partySize(s) {
    if (!s.partyId) return 1;
    let n = 0;
    for (const o of sessions.values()) if (o.partyId === s.partyId) n++;
    return n;
  }
  // estabelecimentos (mapas "private": Casa de Cura, Laboratório...): uma cópia para cada grupo, ou
  // para cada jogador sem grupo. Lá dentro só se veem os do mesmo grupo (fogem da multidão da vila).
  const privKey = (s) => (s.partyId ? 'g:' + s.partyId : 'a:' + s.accountId);
  function pickInstance(mapId, prefer, s) {
    const cap = C.world.instanceCapacity;
    const list = channelsOf(mapId);
    if (C.maps[mapId].private && s) {
      const key = privKey(s);
      return list.find((i) => i.key === key) || Object.assign(newInstance(mapId), { key });
    }
    const want = list.find((i) => i.n === prefer && i.players.size < cap);
    return want || list.find((i) => i.players.size < cap) || newInstance(mapId);
  }
  const mapOf = (inst) => C.maps[inst.mapId];

  function broadcast(inst, msg, except, filter) {
    const data = JSON.stringify(msg);
    for (const s of inst.players.values()) if (s !== except && (!filter || filter(s))) sendRaw(s, data);
  }
  function sendRaw(s, data) { if (s.ws.readyState === 1) s.ws.send(data); }
  const send = (s, msg) => sendRaw(s, JSON.stringify(msg));

  // ---------------- monstros do mapa ----------------
  // bando: o líder anda no mapa com até 2 companheiros atrás (o resto fica subentendido no número)
  // s: quem vai receber (v0.46: com o colar Visão do Outro Mundo ou o Traje de Apoiador, s.sight, vem a perfeição)
  function monsterPublic(m, s) {
    const x = m.mon;
    const out = { id: m.id, mon: { family: x.family, parts: x.parts, element: x.element, size: x.size, colors: x.colors, level: x.level, name: x.name }, st: m.state === 'fight' ? 'fight' : '' };
    if (m.pack) out.pack = { n: m.pack.length + 1, name: G.PACK_NAMES[x.family] || 'Bando', looks: m.pack.slice(0, 2).map(monLook) };
    if (s && s.sight) out.pf = perfOf(m);
    return out;
  }
  // a perfeição que o mapa mostra (v0.46): { p: %, g: nota }; no bando, a do melhor (n: quantos); calculada uma vez
  function perfOf(m) {
    if (!m.pf) {
      let best = null;
      for (const x of [m.mon].concat(m.pack || [])) { const q = G.monsterPerfection(x); if (!best || q.pct > best.p) best = { p: q.pct, g: q.grade.id }; }
      m.pf = best;
    }
    return m.pf;
  }
  // monstro novo no mapa: quem vê a perfeição recebe a mensagem com ela
  function broadcastMonster(inst, m, t) {
    const base = Object.assign({ t: 'm+' }, monsterPublic(m), motionOut(m, t));
    const plain = JSON.stringify(base);
    let withPf = null;
    for (const s of inst.players.values()) sendRaw(s, s.sight ? withPf || (withPf = JSON.stringify(Object.assign({}, base, { pf: perfOf(m) }))) : plain);
  }
  function spawnMonster(inst, area, t) {
    const map = mapOf(inst);
    const rng = G.makeRng(crypto.randomBytes(4).readUInt32LE(0));
    // Criaturas Míticas e Deuses bem mais raros (raridade da família). Peixes nascem só na água funda da
    // área e os outros só em terra (v0.29): família sem lugar na área fica de fora do sorteio
    const all = area.families || G.BIOMES[area.biome].spawns;
    const fits = {};
    for (const f of Object.keys(all)) if ((G.familyAquatic(f) ? area.water : area.cells).length) fits[f] = all[f];
    const family = rng.weighted(G.spawnWeights(Object.keys(fits).length ? fits : all));
    const cells = G.familyAquatic(family) && area.water.length ? area.water : area.cells;
    const cell = cells[randInt(0, cells.length - 1)];
    const level = rng.int(area.levels[0], area.levels[1]);
    // às vezes nasce um bando (3 a 6 da mesma família, com um líder); Míticas e Deuses andam sozinhos
    const isPack = !!G.PACK_NAMES[family] && rng() < (area.packs != null ? area.packs : PACK_CHANCE);
    const n = isPack && area.packSize ? rng.int(area.packSize[0], area.packSize[1]) : undefined;   // (Ilha dos Desafios: bandos grandes)
    const members = isPack ? JSON.parse(JSON.stringify(G.generatePack({ family, level, biome: map.biome, rng, n }))) : null;
    const mon = members ? members[0] : JSON.parse(JSON.stringify(G.generateMonster({ family, level, biome: map.biome, rng })));
    const m = { id: newId('w'), area, mon, pack: members ? members.slice(1) : null, x: cell[0], y: cell[1], path: null, times: null, t0: t, speed: G.MONSTER_SPEED, state: 'idle', lockedBy: null, lockUntil: 0, reservedBy: null, reserveUntil: 0, nextWander: t + randInt(1500, 6000) };
    inst.monsters.set(m.id, m);
    return m;
  }
  function fillSpawns(inst, t, initial) {
    const map = mapOf(inst);
    for (const area of map.spawns) {
      let st = inst.spawns.get(area.id);
      if (!st) { st = { count: 0, due: [] }; inst.spawns.set(area.id, st); }
      if (initial) {
        while (st.count < area.max) { spawnMonster(inst, area, t); st.count++; }
      } else {
        // reaparece um de cada vez, no horário sorteado quando o anterior saiu
        while (st.due.length && st.due[0] <= t && st.count < area.max) {
          st.due.shift();
          const m = spawnMonster(inst, area, t);
          st.count++;
          broadcastMonster(inst, m, t);
        }
      }
    }
  }
  function removeMonster(inst, m, t) {
    if (!inst.monsters.delete(m.id)) return;
    const st = inst.spawns.get(m.area.id);
    if (st) {
      st.count--;
      st.due.push(t + randInt(m.area.respawn[0], m.area.respawn[1]) * 1000);
      st.due.sort((a, b) => a - b);
    }
    broadcast(inst, { t: 'm-', id: m.id });
  }
  function wander(inst, m, t) {
    const map = mapOf(inst);
    const walk = stepperFor(map, m.mon.family);
    const a = m.area.area;
    const inArea = (x, y) => x >= a[0] && x <= a[2] && y >= a[1] && y <= a[3] && walk(x, y);
    for (let tries = 0; tries < 6; tries++) {
      const tx = m.x + randInt(-4, 4), ty = m.y + randInt(-3, 3);
      if ((tx === m.x && ty === m.y) || !inArea(tx, ty)) continue;
      const path = findPath(map.width, map.height, inArea, m.x, m.y, tx, ty, { maxLen: 10, maxNodes: 300 });
      if (!path || path.length < 2) continue;
      setPath(m, path, t);
      broadcast(inst, { t: 'mmv', id: m.id, p: path });
      m.nextWander = t + (m.times[m.times.length - 1] * 1000) + randInt(2500, 9000);
      return;
    }
    m.nextWander = t + randInt(3000, 8000);
  }
  function setMonsterState(inst, m, state) {
    m.state = state;
    broadcast(inst, { t: 'mst', id: m.id, st: state === 'fight' ? 'fight' : '' });
  }
  function stopMonster(inst, m, t) {
    const s = nextStart(m, t);
    if (!m.path) return;
    setPath(m, [[s.x, s.y]], s.at);
    broadcast(inst, { t: 'mmv', id: m.id, p: [[s.x, s.y]] });
  }

  // ---------------- recursos das profissões (v0.20) ----------------
  // Cada canal tem os seus (conteudo/recursos.json: níveis do mapa, quantos ao mesmo tempo e o peso de cada
  // profissão). Recurso: { job, lv, rar, item, x, y, max, by (quem já coletou), busy (coletando agora) }.
  // Cada jogador coleta um recurso uma vez; quando max jogadores coletaram, ele some e, 30 s depois, outro
  // recurso sorteado nasce no lugar. Recurso que ninguém termina some depois de 8 a 12 min (e outro nasce).
  const DEEP_RARITY = { comum: 20, incomum: 30, raro: 30, epico: 15, lendario: 5 };   // água funda: mais raros
  const resConf = (mapId) => (C.resources && Object.prototype.hasOwnProperty.call(C.resources, mapId) ? C.resources[mapId] : null);
  function nodePublic(n, s) {
    return { id: n.id, job: n.job, lv: n.lv, rar: n.rar, item: n.item, x: n.x, y: n.y, left: n.max - n.by.size - n.busy.size, max: n.max, deep: n.deep || undefined, done: s && n.by.has(s.accountId) ? true : undefined };
  }
  const weightedPick = (pairs) => {
    let x = rand() * pairs.reduce((sum, [, w]) => sum + w, 0);
    for (const [k, w] of pairs) { x -= w; if (x < 0) return k; }
    return pairs[pairs.length - 1][0];
  };
  function freeCell(inst, list) {
    const sp = G.JOB_TUNING.spacing;
    for (let tries = 0; tries < 12 && list.length; tries++) {
      const c = list[randInt(0, list.length - 1)];
      let ok = true;
      for (const o of inst.nodes.values()) if (G.cellDist(o.x, o.y, c[0], c[1]) < sp) { ok = false; break; }
      if (ok) return c;
    }
    return null;
  }
  // profissões na ordem de quem está mais atrasado em relação ao peso dela (v0.29: cada profissão sempre com a
  // sua parte dos recursos do mapa; empate: sorteio pelo peso)
  function jobsByNeed(inst, rc) {
    const total = rc.jobs.reduce((a, [, w]) => a + w, 0), have = {};
    for (const n of inst.nodes.values()) have[n.job] = (have[n.job] || 0) + 1;
    const gap = (j, w) => Math.round((w / total * rc.count - (have[j] || 0)) * 1000);
    const left = rc.jobs.slice(), out = [];
    while (left.length) {
      const best = Math.max(...left.map(([j, w]) => gap(j, w)));
      const tied = left.filter(([j, w]) => gap(j, w) === best);
      const j = weightedPick(tied);
      out.push(j);
      left.splice(left.findIndex(([x]) => x === j), 1);
    }
    return out;
  }
  // sorteia um recurso (cell: nasce neste lugar, se alguma profissão do mapa servir para ele)
  function spawnNode(inst, t, cell) {
    const rc = resConf(inst.mapId);
    if (!rc) return null;
    let job = null, deep = false, at = null;
    if (cell) {
      const key = cell[0] + ',' + cell[1];
      const fits = rc.jobs.filter(([j]) => rc.cellSet[j].has(key) || (j === 'fisher' && rc.deepSet.has(key)));
      if (fits.length) { job = weightedPick(fits); at = cell; deep = job === 'fisher' && rc.deepSet.has(key); }
    }
    if (!job) {
      for (const j of jobsByNeed(inst, rc)) {
        const d = j === 'fisher' && rc.cells.deep.length > 0 && (!rc.cells.fisher.length || rand() < G.JOB_TUNING.deepFishing);
        const c = freeCell(inst, d ? rc.cells.deep : rc.cells[j]);
        if (c) { job = j; deep = d; at = c; break; }
      }
    }
    if (!at) return null;
    const lv = randInt(rc.levels[0], rc.levels[1]);
    // raridades: as do mapa ("rarities" em recursos.json; a vila só tem comuns), as da água funda ou as normais
    const W = rc.rarities || (deep ? DEEP_RARITY : null);
    const rar = weightedPick(G.JOB_RARITY_IDS.map((r) => [r, W ? (W[r] || 0) : G.JOB_RARITY[r].weight]));
    const cats = G.JOB_RES_POOL[job][rar];
    const n = {
      id: newId('n'), job, lv, rar, item: G.resId(cats[randInt(0, cats.length - 1)], lv), x: at[0], y: at[1], deep,
      max: G.JOB_RARITY[rar].max, by: new Set(), busy: new Set(),
      until: t + randInt(G.JOB_TUNING.lifeSec[0], G.JOB_TUNING.lifeSec[1]) * 1000,
    };
    inst.nodes.set(n.id, n);
    return n;
  }
  function fillNodes(inst, t, initial) {
    const rc = resConf(inst.mapId);
    if (!rc) return;
    if (initial) { for (let i = 0; i < rc.count * 3 && inst.nodes.size < rc.count; i++) spawnNode(inst, t, null); return; }
    inst.nodeDue.sort((a, b) => a.at - b.at);
    while (inst.nodeDue.length && inst.nodeDue[0].at <= t) {
      const due = inst.nodeDue.shift();
      if (inst.nodes.size >= rc.count) continue;
      const n = spawnNode(inst, t, due.cell) || spawnNode(inst, t, null);
      if (n) for (const s of inst.players.values()) send(s, Object.assign({ t: 'n+' }, nodePublic(n, s)));
    }
  }
  // o recurso some (todo coletado: outro nasce no mesmo lugar; vencido: em outro lugar)
  function removeNode(inst, n, t, samePlace) {
    if (!inst.nodes.delete(n.id)) return;
    inst.nodeDue.push({ at: t + G.JOB_TUNING.respawnSec * 1000, cell: samePlace ? [n.x, n.y] : null });
    for (const id of n.busy) { const s = inst.players.get(id); if (s && s.gather && s.gather.id === n.id) stopGather(s, 'O recurso acabou.'); }
    broadcast(inst, { t: 'n-', id: n.id });
  }
  const nodeUpdate = (inst, n) => broadcast(inst, { t: 'nst', id: n.id, left: n.max - n.by.size - n.busy.size });
  const nodeInfo = (n) => ({ job: n.job, lv: n.lv, rar: n.rar, item: n.item });
  // perto o bastante para coletar (água: da margem; a célula do recurso pode ser de água)
  const nearNode = (s, n, t) => { const c = cellAt(s.ent, t); return G.cellDist(c[0], c[1], n.x, n.y) <= 1; };
  function onGather(s, a) {
    const t = Date.now();
    if (!pathBudget(s, t, onGather, a)) return;
    const n = typeof a.id === 'string' ? s.inst.nodes.get(a.id) : null;
    if (s.gather) stopGather(s, null);
    if (!n) { send(s, { t: 'err', text: 'Esse recurso não está mais aqui.' }); return; }
    if (n.by.has(s.accountId)) { send(s, { t: 'err', text: 'Você já coletou este recurso. Cada jogador coleta um recurso uma vez: procure outro.' }); return; }
    if (n.by.size + n.busy.size >= n.max) { send(s, { t: 'err', text: 'Esse recurso já está com o máximo de coletores (' + n.max + ').' }); return; }
    if (s.status === 'fight') setStatus(s, '');
    s.pendingEngage = null;
    s.pendingBoss = null;
    try { hooks.gatherCheck(s.account, nodeInfo(n)); }
    catch (e) { send(s, { t: 'err', text: e.status ? e.message : 'Não foi possível coletar.' }); if (!e.status) console.error('[mundo] coleta', e); return; }
    if (nearNode(s, n, t)) { startGather(s, n, t); resync(s, t, reqNo(a)); return; }   // resync: a tela pode ter previsto outro passo
    const map = mapOf(s.inst);
    const from = nextStart(s.ent, t);
    const path = findPath(map.width, map.height, walkerFor(s, map), from.x, from.y, n.x, n.y, { near: 1, maxLen: G.MAX_PATH });
    if (!path) { send(s, { t: 'err', text: viaWater(s, map, from, n.x, n.y, 1) ? waterText('até esse recurso') : 'Não dá para chegar até esse recurso.' }); return; }
    setPath(s.ent, path, from.at);
    broadcast(s.inst, { t: 'mv', id: s.id, p: path, n: reqNo(a) });
    s.pendingGather = n.id;
    if (!s.ent.path) tryGather(s, t);
  }
  function tryGather(s, t) {
    const n = s.pendingGather && s.inst.nodes.get(s.pendingGather);
    s.pendingGather = null;
    if (!n) { send(s, { t: 'err', text: 'Esse recurso não está mais aqui.' }); return; }
    if (!nearNode(s, n, t)) { send(s, { t: 'err', text: 'Chegue mais perto do recurso.' }); return; }
    startGather(s, n, t);
  }
  function startGather(s, n, t) {
    if (n.by.has(s.accountId) || n.by.size + n.busy.size >= n.max) { send(s, { t: 'err', text: 'Alguém chegou antes: esse recurso já está com o máximo de coletores.' }); return; }
    let need;
    try { need = hooks.gatherCheck(s.account, nodeInfo(n)); }
    catch (e) { send(s, { t: 'err', text: e.status ? e.message : 'Não foi possível coletar.' }); if (!e.status) console.error('[mundo] coleta', e); return; }
    n.busy.add(s.accountId);
    // os outros veem o golpe certo: a profissão, o recurso (para onde virar e mirar) e o nível da ferramenta
    s.gather = { id: n.id, job: n.job, until: t + need.ms, x: n.x, y: n.y, tl: need.tool ? need.tool.lv : 1 };
    s.status = 'gather';
    broadcast(s.inst, { t: 'st', id: s.id, st: 'gather', job: n.job, nx: n.x, ny: n.y, tl: s.gather.tl });
    send(s, { t: 'gather.start', id: n.id, ms: need.ms, energy: need.energy });
    nodeUpdate(s.inst, n);
  }
  // a espera acabou: o jogo entrega o recurso (tudo conferido de novo)
  function finishGather(s, t) {
    const g = s.gather;
    s.gather = null;
    const inst = s.inst;
    const n = inst.nodes.get(g.id);
    if (s.status === 'gather') { s.status = ''; broadcast(inst, { t: 'st', id: s.id, st: '' }); }
    if (!n) { send(s, { t: 'gather.stop', text: 'O recurso acabou.' }); return; }
    n.busy.delete(s.accountId);
    let r;
    try { r = hooks.gather(s.account, nodeInfo(n)); }
    catch (e) {
      send(s, { t: 'gather.stop', text: e.status ? e.message : 'Não foi possível coletar.' });
      if (!e.status) console.error('[mundo] coleta', e);
      nodeUpdate(inst, n);
      return;
    }
    n.by.add(s.accountId);
    send(s, Object.assign({ t: 'gather.done', id: n.id }, r));
    if (n.by.size >= n.max) removeNode(inst, n, t, true);
    else nodeUpdate(inst, n);
  }
  // coleta interrompida (andou, lutou, mudou de mapa...): libera a vaga
  function stopGather(s, text) {
    const g = s.gather;
    if (!g) return;
    s.gather = null;
    const n = s.inst && s.inst.nodes.get(g.id);
    if (n) { n.busy.delete(s.accountId); nodeUpdate(s.inst, n); }
    if (s.status === 'gather') { s.status = ''; if (s.inst) broadcast(s.inst, { t: 'st', id: s.id, st: '' }); }
    send(s, { t: 'gather.stop', text: text || null });
  }

  // ---------------- chefes ----------------
  // Regional (Soberano): solo. Cada jogador enfrenta o seu, na hora (sem sala); o chefe fica no mapa para os outros.
  // Global: só em grupo. A sala é do grupo que chegou primeiro (um grupo por vez); começa quando todos do grupo
  // que estão no canal entram, ou quando a espera acaba. Vencido, some e volta depois de um tempo.
  // aparência para o mapa (criatura única de chefe: o modelo dela)
  const monLook = (x) => Object.assign({ family: x.family, parts: x.parts, element: x.element, size: x.size, colors: x.colors, level: x.level, name: x.name },
    x.model ? { model: x.model } : null, x.tint ? { tint: x.tint } : null);
  // Soberano (regional): cada jogador vê o SEU, sorteado e guardado por jogador (o mesmo do painel e da luta);
  // Boss Global: o mesmo para todos. Guardado na sessão até a luta (vencer sorteia o próximo)
  function bossLookFor(s, d) {
    if (!s || d.type !== 'regional' || !hooks.bossLook) return d.mon;
    if (!s.bossLooks) s.bossLooks = new Map();
    let look = s.bossLooks.get(d.id);
    if (!look) {
      try { look = hooks.bossLook(s.account, d); }
      catch (e) { console.error('[mundo] aparência do chefe', e); }
      look = look ? monLook(look) : null;
      if (look) s.bossLooks.set(d.id, look);
    }
    return look || d.mon;
  }
  function bossPublic(bs, s) {
    const d = bs.def;
    return Object.assign({
      id: d.id, name: d.name, type: d.type, mon: monLook(d.hunt ? bs.hunt.mon : bossLookFor(s, d)), st: bs.state, players: d.players,
      lobby: bs.state === 'lobby' ? { names: bs.lobby.members.map((m) => m.name), endsAt: bs.lobby.endsAt } : null,
      respawnAt: bs.state === 'dead' ? bs.respawnAt : 0,
    }, d.hunt ? { hunt: true } : null, motionOut(bs.ent, Date.now()));
  }
  // cada jogador recebe o chefe com a aparência dele (o Soberano de cada um é diferente)
  const bossUpdate = (inst, bs) => { for (const o of inst.players.values()) send(o, Object.assign({ t: 'boss' }, bossPublic(bs, o))); };
  const nearBoss = (s, bs, t, extra) => { const c = cellAt(s.ent, t), b = cellAt(bs.ent, t); return G.cellDist(c[0], c[1], b[0], b[1]) <= G.BOSS_RANGE + (extra || 0); };
  // os chefes também passeiam (mais devagar), perto de onde moram; param quando alguém vai enfrentá-los. O chefe
  // da água (bosses.json "water": a Dama das Águas) passeia só na água funda longe da margem (d.farWater, de
  // server/content.js): ninguém o alcança a pé, só de barco ou com montaria que nada ou voa (v0.29)
  function bossWander(inst, bs, t) {
    const map = mapOf(inst), d = bs.def, e = bs.ent;
    const walk = d.water ? (x, y) => !!(d.farWater && d.farWater[y * map.width + x]) : walker(map);
    const roam = d.roam != null ? d.roam : G.BOSS_ROAM;   // (v0.49.1) o chefe da caçada passeia menos
    const ok = (x, y) => x >= 0 && y >= 0 && x < map.width && y < map.height && walk(x, y) && Math.abs(x - d.x) <= roam && Math.abs(y - d.y) <= roam;
    for (let tries = 0; tries < 6; tries++) {
      const tx = e.x + randInt(-3, 3), ty = e.y + randInt(-2, 2);
      if ((tx === e.x && ty === e.y) || !ok(tx, ty)) continue;
      const path = findPath(map.width, map.height, ok, e.x, e.y, tx, ty, { maxLen: 8, maxNodes: 200 });
      if (!path || path.length < 2) continue;
      setPath(e, path, t);
      broadcast(inst, { t: 'bmv', id: d.id, p: path });
      bs.nextWander = t + e.times[e.times.length - 1] * 1000 + randInt(3000, 8000);
      return;
    }
    bs.nextWander = t + randInt(3000, 7000);
  }
  function stopBoss(inst, bs, t, hold) {
    if (hold) bs.holdUntil = t + hold;
    const e = bs.ent;
    if (!e.path) return;
    const s = nextStart(e, t);
    setPath(e, [[s.x, s.y]], s.at);
    broadcast(inst, { t: 'bmv', id: bs.def.id, p: [[s.x, s.y]] });
  }
  // lista de ids (a quantidade e os monstros são conferidos em server/bosses.js); qualquer coisa estranha vira lista vazia
  const bossMonsters = (a) => (Array.isArray(a.monsters) && a.monsters.length <= 6 && a.monsters.every((x) => typeof x === 'string' && x.length <= 64) ? a.monsters.slice() : []);
  // por que este jogador não pode entrar agora (null = pode)
  function bossBlock(s, bs) {
    const d = bs.def;
    if (d.type === 'regional') return null;
    if (!s.partyId) return 'Boss Global só se enfrenta em grupo (de ' + d.players[0] + ' a ' + d.players[1] + ' jogadores).';
    if (bs.state === 'fight') return 'O chefe está enfrentando outro grupo. Espere a próxima vez.';
    if (bs.state === 'dead') return 'O chefe foi derrotado e ainda não voltou.';
    if (bs.state === 'lobby') {
      if (bs.lobby.party !== s.partyId) return 'Outro grupo está diante do chefe. Espere a vez de vocês.';
      if (bs.lobby.members.length >= d.players[1] && !bs.lobby.members.some((m) => m.accountId === s.accountId)) return 'A sala do chefe está cheia.';
    }
    return null;
  }
  function onBossJoin(s, a) {
    const t = Date.now();
    if (!pathBudget(s, t, onBossJoin, a)) return;
    const bs = typeof a.id === 'string' ? s.inst.bosses.get(a.id) : null;
    if (!bs) { send(s, { t: 'err', text: 'Esse chefe não está aqui.' }); return; }
    // o chefe da área da caçada (v0.49.1) não tem sala: a luta é pelo painel da caçada (hunt.fight)
    if (bs.def.hunt) { send(s, { t: 'err', text: 'Toque no chefe para abrir o painel da caçada.' }); return; }
    // cada luta de chefe é uma simulação inteira: no máximo uma a cada BOSS_MIN_GAP por jogador
    if (s.bossBusyUntil && t < s.bossBusyUntil) { send(s, { t: 'err', text: 'Espere um pouco antes de enfrentar outro chefe.' }); return; }
    const why = bossBlock(s, bs);
    if (why) { send(s, { t: 'err', text: why }); return; }
    const monsters = bossMonsters(a);
    if (s.bossId && s.bossId !== bs.def.id) bossLeave(s);
    try { hooks.bossCheck(s.account, bs.def, monsters); }
    catch (e) { send(s, { t: 'err', text: e.status ? e.message : 'Não foi possível entrar.' }); if (!e.status) console.error('[mundo] chefe', e); return; }
    if (s.status === 'fight') setStatus(s, '');
    s.pendingEngage = null;
    s.pendingGather = null;
    if (s.gather) stopGather(s, null);
    stopBoss(s.inst, bs, t, BOSS_HOLD);     // o chefe espera quem vem enfrentá-lo
    if (nearBoss(s, bs, t)) { bossJoin(s, bs, monsters); resync(s, t, reqNo(a)); return; }
    // longe: anda até o chefe e entra quando chegar
    const map = mapOf(s.inst);
    const from = nextStart(s.ent, t);
    const path = findPath(map.width, map.height, walkerFor(s, map), from.x, from.y, bs.ent.x, bs.ent.y, { near: 1, maxLen: G.MAX_PATH });
    if (!path) { send(s, { t: 'err', text: viaWater(s, map, from, bs.ent.x, bs.ent.y, 1) ? waterText('até ' + bs.def.name) : 'Não dá para chegar até o chefe.' }); return; }
    setPath(s.ent, path, from.at);
    broadcast(s.inst, { t: 'mv', id: s.id, p: path, n: reqNo(a) });
    s.pendingBoss = { id: bs.def.id, monsters };
    if (!s.ent.path) tryBossJoin(s, t);
  }
  function tryBossJoin(s, t) {
    const pb = s.pendingBoss;
    s.pendingBoss = null;
    const bs = pb && s.inst.bosses.get(pb.id);
    if (!bs) return;
    const why = bossBlock(s, bs);
    if (why) { send(s, { t: 'err', text: why }); return; }
    if (!nearBoss(s, bs, t)) { send(s, { t: 'err', text: 'Chegue mais perto do chefe.' }); return; }
    try { hooks.bossCheck(s.account, bs.def, pb.monsters); }
    catch (e) { send(s, { t: 'err', text: e.status ? e.message : 'Não foi possível entrar.' }); return; }
    bossJoin(s, bs, pb.monsters);
  }
  function bossJoin(s, bs, monsters) {
    if (bs.def.type === 'regional') { bossSolo(s, bs, monsters); return; }
    const t = Date.now();
    if (bs.state === 'idle') { stopBoss(s.inst, bs, t); bs.state = 'lobby'; bs.lobby = { endsAt: t + bs.def.lobby * 1000, members: [], party: s.partyId }; }
    const ex = bs.lobby.members.find((m) => m.accountId === s.accountId);
    if (ex) ex.monsters = monsters;
    else bs.lobby.members.push({ accountId: s.accountId, monsters, name: s.char.name });
    s.bossId = bs.def.id;
    bossUpdate(s.inst, bs);
    // (v0.50) do grupo, quem está neste mapa mas em outro canal não aparece nesta sala: avisa quem entrou
    const away = [];
    for (const o of sessions.values()) if (o !== s && o.partyId === s.partyId && o.inst && o.inst.mapId === s.inst.mapId && o.inst !== s.inst) away.push(o.char.name + ' (canal ' + o.inst.n + ')');
    if (away.length) send(s, { t: 'info', text: 'Do seu grupo, ' + away.join(', ') + (away.length > 1 ? ' estão' : ' está') + ' em outro canal deste mapa: troquem para o mesmo canal para lutarem juntos.' });
    // todos do grupo que estão neste canal entraram (ou a sala encheu): começa já
    const here = [...s.inst.players.values()].filter((o) => o.partyId === bs.lobby.party).length;
    if (bs.lobby.members.length >= Math.min(bs.def.players[1], Math.max(bs.def.players[0], here))) bossStart(s.inst, bs);
  }
  // Soberano: a luta é só deste jogador e começa na hora
  function bossSolo(s, bs, monsters) {
    let r = null;
    try { r = hooks.bossFight(bs.def, s.inst.mapId, [{ accountId: s.accountId, monsterIds: monsters }]); }
    catch (e) { console.error('[mundo] luta do chefe', e); }
    const mine = r && r.members[s.accountId];
    if (!mine) { send(s, { t: 'err', text: 'A luta contra o chefe não pôde começar.' }); return; }
    s.bossBusyUntil = Date.now() + BOSS_MIN_GAP;
    setStatus(s, 'fight');
    send(s, { t: 'boss.fight', battle: { id: newId('boss'), setup: r.setup }, result: r.result, won: r.won, boss: bs.def.name, bossId: bs.def.id, type: bs.def.type, yours: mine.monsterIds, rewards: mine.rewards, notes: mine.notes, newTraits: mine.newTraits, state: mine.state });
    api.refreshVisibility(s.accountId, mine.state);
    // vencido, o Soberano dá lugar a outro (sorteado agora): o mapa deste jogador passa a mostrar o próximo
    if (r.won) {
      if (s.bossLooks) s.bossLooks.delete(bs.def.id);
      send(s, Object.assign({ t: 'boss' }, bossPublic(bs, s)));
    }
  }
  function bossLeave(s) {
    const id = s.bossId;
    s.bossId = null;
    s.pendingBoss = null;
    const bs = id && s.inst && s.inst.bosses.get(id);
    if (!bs || bs.state !== 'lobby') return;
    bs.lobby.members = bs.lobby.members.filter((m) => m.accountId !== s.accountId);
    if (!bs.lobby.members.length) { bs.state = 'idle'; bs.lobby = null; }
    bossUpdate(s.inst, bs);
  }
  // fim da espera (Boss Global): uma luta só, simulada no servidor, para quem do grupo continua perto
  function bossStart(inst, bs) {
    const t = Date.now();
    const d = bs.def;
    const all = bs.lobby.members;
    const party = bs.lobby.party;
    bs.lobby = null;
    const members = [];
    for (const m of all) {
      const o = inst.players.get(m.accountId);
      if (o && o.bossId === d.id) o.bossId = null;
      if (o && o.bossId === null && o.partyId === party && nearBoss(o, bs, t, 2)) members.push(m);
      else if (o) send(o, { t: 'err', text: o.partyId !== party ? 'Você saiu do grupo e ficou fora da luta.' : 'Você se afastou do chefe e ficou fora da luta.' });
    }
    const failStart = (text) => {
      bs.state = 'idle';
      bossUpdate(inst, bs);
      for (const m of members) { const o = inst.players.get(m.accountId); if (o) send(o, { t: 'err', text }); }
    };
    if (members.length < d.players[0]) { failStart('Jogadores insuficientes para enfrentar o chefe (mínimo ' + d.players[0] + ').'); return; }
    let r = null;
    try { r = hooks.bossFight(d, inst.mapId, members.map((m) => ({ accountId: m.accountId, monsterIds: m.monsters }))); }
    catch (e) { console.error('[mundo] luta do chefe', e); }
    if (!r) { failStart('A luta contra o chefe não pôde começar.'); return; }
    bs.state = 'fight';
    bs.won = r.won;
    bs.until = t + Math.ceil(r.duration * 1000) + 3000;
    bossUpdate(inst, bs);
    const battle = { id: newId('boss'), setup: r.setup };
    // (v0.50) quem está na luta e com quais monstros: a tela desenha todos os treinadores do grupo e diz de quem é cada
    // monstro (antes só o de quem olhava aparecia, e cada um parecia lutar sozinho)
    const group = members.map((m) => { const o = inst.players.get(m.accountId), mine = r.members[m.accountId];
      return o && mine ? { name: o.char.name, look: o.char.look, ids: mine.monsterIds } : null; }).filter(Boolean);
    for (const m of members) {
      const o = inst.players.get(m.accountId);
      const mine = r.members[m.accountId];
      if (!o || !mine) continue;
      o.bossBusyUntil = t + BOSS_MIN_GAP;
      setStatus(o, 'fight');
      send(o, { t: 'boss.fight', battle, result: r.result, won: r.won, boss: d.name, bossId: d.id, type: d.type, yours: mine.monsterIds, group, rewards: mine.rewards, notes: mine.notes, newTraits: mine.newTraits, state: mine.state });
      api.refreshVisibility(m.accountId, mine.state);
    }
  }
  function bossTick(inst, t) {
    for (const bs of inst.bosses.values()) {
      // (v0.49.1) o chefe da área da caçada: à meia-noite UTC vira o chefe do dia seguinte (todos no mapa recebem)
      if (bs.def.hunt && Math.floor(t / DAY_MS) !== bs.dayN) {
        const h = huntBossOf(t);
        bs.dayN = Math.floor(t / DAY_MS);
        if (h) { bs.hunt = h; bs.def.name = h.name; bs.def.type = h.type; bossUpdate(inst, bs); }
      }
      if (bs.state === 'lobby' && t >= bs.lobby.endsAt) bossStart(inst, bs);
      else if (bs.state === 'fight' && t >= bs.until) {
        if (bs.won) { bs.state = 'dead'; bs.respawnAt = t + randInt(bs.def.respawn[0], bs.def.respawn[1]) * 1000; }
        else bs.state = 'idle';
        bossUpdate(inst, bs);
      } else if (bs.state === 'dead' && t >= bs.respawnAt) {
        // volta para casa
        setPath(bs.ent, [[bs.def.x, bs.def.y]], t);
        bs.state = 'idle';
        bossUpdate(inst, bs);
      } else if (bs.state === 'idle') {
        settle(bs.ent, t);
        if (inst.players.size && !bs.ent.path && t >= bs.nextWander && t >= bs.holdUntil) bossWander(inst, bs, t);
      }
    }
  }

  // ---------------- jogadores ----------------
  // spd: velocidade (montaria e skin; o aparelho anima com ela); mt: montaria (o modelo da criatura, js/models/mounts.js);
  // sw/fl: anda na água funda / voa por cima dos obstáculos (o aparelho prevê o passo com a mesma grade);
  // job/gn: profissão e recurso [x, y, nível da ferramenta] de quem está coletando agora
  function playerPublic(s, t) {
    return Object.assign({ id: s.id, name: s.char.name, look: s.char.look, title: s.char.title || null, st: s.status || '', nc: s.nc || undefined,
      spd: s.spd && s.spd !== 1 ? s.spd : undefined, mt: s.mount || undefined, sw: s.water || undefined, fl: s.fly || undefined, au: s.aura || undefined, job: s.gather ? s.gather.job : undefined,
      gn: s.gather ? [s.gather.x, s.gather.y, s.gather.tl] : undefined, fo: !s.foHide && s.fo && s.fo.length ? s.fo : undefined }, motionOut(s.ent, t));
  }
  // ---------------- os monstros da equipe atrás do treinador (v0.46) ----------------
  // Pedido do dono do jogo: os monstros da equipe ativa andam em fila atrás do treinador; o nocauteado que continua na
  // equipe não aparece. Vai só a aparência (nada de atributos), na ordem da equipe, até MAX_FOLLOWERS. p.hideTeam
  // ("Ocultar meus monstros para outros jogadores"): os outros não recebem; o dono sempre vê os dele.
  const MAX_FOLLOWERS = 3;
  function followersOf(p) {
    const out = [];
    const ms = (p && p.monsters) || {};
    for (const id of (p && Array.isArray(p.team) ? p.team : [])) {
      const m = typeof id === 'string' && Object.prototype.hasOwnProperty.call(ms, id) ? ms[id] : null;
      if (!m || m.ko || !G.FAMILIES[m.family]) continue;
      out.push(Object.assign({ family: m.family, parts: m.parts, element: m.element, size: m.size, colors: m.colors }, m.model ? { model: m.model } : null, m.tint ? { tint: m.tint } : null));
      if (out.length >= MAX_FOLLOWERS) break;
    }
    return out;
  }
  // a equipe (ou a preferência) mudou: o dono recebe a fila dele e os outros, a fila (ou nada, se ele esconde)
  function setFollowers(s, p) {
    const fo = followersOf(p), hide = !!(p && p.hideTeam);
    const key = JSON.stringify(fo) + (hide ? '|h' : '');
    if (s.foKey === key) return;
    const was = s.foKey !== undefined;
    s.foKey = key; s.fo = fo; s.foHide = hide;
    if (!was || !s.inst) return;
    send(s, { t: 'fo', id: s.id, fo });
    broadcast(s.inst, { t: 'fo', id: s.id, fo: hide ? [] : fo }, s);
  }
  // aparência e velocidade do equipamento do treinador (server/jobs.js: gearView)
  function applyGear(s, v) {
    if (v.baseLook) s.baseLook = v.baseLook;
    s.spd = v.spd || 1;
    s.water = !!v.water;
    s.fly = !!v.fly;
    s.mount = v.mount || null;
    s.skin = v.skin || null;
    // (v0.46) passou a ver (ou deixou de ver) a perfeição dos monstros: a do mapa de agora vai (ou sai) de uma vez
    const sight = !!v.sight;
    if (sight !== !!s.sight) {
      s.sight = sight;
      if (s.inst) send(s, { t: 'mpf', pf: sight ? Object.fromEntries([...s.inst.monsters.values()].map((m) => [m.id, perfOf(m)])) : null });
    }
    if (s.char) s.char.look = lookOf(s);
    if (!s.inst || !s.ent) return;
    // para no próximo passo (o resto do caminho tinha a velocidade antiga) e sai da água (ou pousa, se voava por cima
    // de um obstáculo) se não nada (ou não voa) mais
    const t = Date.now(), map = mapOf(s.inst);
    let moved = false;
    if (s.ent.path) {
      const from = nextStart(s.ent, t);
      setPath(s.ent, [[from.x, from.y]], from.at);
      s.pendingEngage = null; s.pendingBoss = null; s.pendingGather = null;
      moved = true;
    }
    s.ent.speed = G.WORLD_SPEED * s.spd;
    const walk = walkerFor(s, map);
    if (!walk(s.ent.x, s.ent.y)) {
      const pos = nearestWalkable(map.width, map.height, walk, s.ent.x, s.ent.y);
      if (pos) { setPath(s.ent, [[pos[0], pos[1]]], t); moved = true; }
    }
    broadcast(s.inst, Object.assign({ t: '+' }, playerPublic(s, t)));
    // os aparelhos param o personagem no mesmo lugar (o caminho antigo acabou)
    if (moved) broadcast(s.inst, { t: 'mv', id: s.id, p: [[s.ent.x, s.ent.y]] });
  }
  // aparência no mapa: a do personagem com a skin por cima
  const lookOf = (s) => (s.skin && s.baseLook ? Object.assign({}, s.baseLook, s.skin) : s.baseLook || (s.char && s.char.look));
  // as últimas falas do canal para quem chega (sem as de quem ele bloqueou)
  const publicChat = (inst, s) => inst.chat.filter((c) => !(s.blocked && s.blocked.has(c.acc))).map((c) => ({ name: c.name, text: c.text, at: c.at }));
  function enterMap(s, mapId, x, y, prefer) {
    const t = Date.now();
    // Ilha dos Desafios (v0.37): só grupos de 2 ou mais jogadores. Sem grupo (o grupo acabou, voltou ao jogo sozinho...),
    // a Capitã leva de volta pelo barco (o portal da ilha)
    let back = null;
    if (C.maps[mapId].challenge && partySize(s) < G.CHALLENGE_PLAYERS && C.maps[mapId].portals.length) {
      const pt = C.maps[mapId].portals[0];
      back = C.maps[mapId].name;
      mapId = pt.to; x = pt.tx; y = pt.ty;
    }
    const map = C.maps[mapId];
    const inst = pickInstance(mapId, prefer, s);
    const pos = nearestWalkable(map.width, map.height, walkerFor(s, map), x, y) || map.spawn;
    s.ent = { x: pos[0], y: pos[1], path: null, times: null, t0: t, speed: G.WORLD_SPEED * (s.spd || 1) };
    s.inst = inst;
    s.pendingEngage = null;
    s.pendingBoss = null;
    s.pendingGather = null;
    inst.players.set(s.accountId, s);
    // o que este jogador vê (NPCs que dependem da história, portais fechados)
    s.vis = visibilityFor(s, map, null);
    // a área da caçada (v0.49.1) vai com o chão e a música da terra do chefe de hoje
    let pub = publicMap(map, C.npcs, s.vis);
    const hunt = isHuntArea(mapId) ? inst.bosses.get(HUNT_BOSS) : null;
    if (hunt) pub = Object.assign(pub, { biome: hunt.hunt.biome, music: hunt.hunt.music, hunt: true });
    send(s, {
      t: 'map', map: pub, channel: inst.n, channels: map.private ? 1 : channelsOf(mapId).filter((i) => !i.key).length, you: s.id,
      players: [...inst.players.values()].filter((o) => o !== s).map((o) => playerPublic(o, t)),
      monsters: [...inst.monsters.values()].map((m) => Object.assign(monsterPublic(m, s), motionOut(m, t))),
      bosses: [...inst.bosses.values()].map((bs) => bossPublic(bs, s)),
      nodes: [...inst.nodes.values()].map((n) => nodePublic(n, s)),
      me: Object.assign(playerPublic(s, t), s.fo && s.fo.length ? { fo: s.fo } : null), chat: publicChat(inst, s), now: t,
    });
    broadcast(inst, Object.assign({ t: '+' }, playerPublic(s, t)), s);
    if (back) send(s, { t: 'note', notes: [back + ': só grupos de ' + G.CHALLENGE_PLAYERS + ' ou mais jogadores ficam na ilha. O barco trouxe você de volta.'] });
    for (const f of enterHooks) { try { f(s); } catch (e) { console.error('[mundo] entrada', e); } }
    if (hooks.visit) {
      try {
        const notes = hooks.visit(s.account, mapId);
        if (notes && notes.length) { send(s, { t: 'note', notes, refresh: true }); api.refreshVisibility(s.accountId, null); }
      }
      catch (e) { console.error('[mundo] visita', e); }
    }
  }
  // p: progresso já carregado (ou null: carrega do banco)
  function visibilityFor(s, map, p) {
    const needs = map.npcs.some((n) => n.if) || map.portals.some((pt) => pt.requires);
    if (!needs || !hooks.visibility) return { hidden: new Set(), locked: map.portals.map(() => false), key: '' };
    let v;
    try { v = hooks.visibility(s.account, map, p); }
    catch (e) { console.error('[mundo] visibilidade', e); v = { hidden: [], locked: map.portals.map(() => false) }; }
    return { hidden: new Set(v.hidden), locked: v.locked, key: v.hidden.join(',') + '|' + v.locked.map(Number).join('') };
  }
  function leaveMap(s) {
    const inst = s.inst;
    if (!inst) return;
    if (s.bossId || s.pendingBoss) bossLeave(s);
    if (s.gather) stopGather(s, null);
    s.pendingGather = null;
    inst.players.delete(s.accountId);
    if (!inst.players.size) inst.emptySince = Date.now();
    broadcast(inst, { t: '-', id: s.id });
    for (const m of inst.monsters.values()) if (m.reservedBy === s.accountId) { m.reservedBy = null; m.reserveUntil = 0; }
    s.inst = null;
  }
  // posição fica salva no progresso do jogador (volta ao mesmo lugar ao reconectar)
  function savePosition(s) {
    if (!s.inst || !s.ent) return;
    const c = cellAt(s.ent, Date.now());
    const pos = { map: s.inst.mapId, x: c[0], y: c[1], channel: s.inst.n };
    try {
      db.tx(() => {
        const p = db.loadPlayer(s.accountId);
        if (p && p.phase === 'playing') { p.world = pos; db.savePlayer(s.accountId, p, Date.now()); }
      });
    } catch (e) { console.error('[mundo] salvar posição', e); }
  }
  function transfer(s, mapId, x, y) {
    savePositionTo(s, mapId, x, y);
    s.status = '';
    leaveMap(s);
    enterMap(s, mapId, x, y, 1);
  }
  function savePositionTo(s, mapId, x, y) {
    try {
      db.tx(() => {
        const p = db.loadPlayer(s.accountId);
        if (p && p.phase === 'playing') { p.world = { map: mapId, x, y, channel: 1 }; db.savePlayer(s.accountId, p, Date.now()); }
      });
    } catch (e) { console.error('[mundo] salvar posição', e); }
  }
  function setStatus(s, st) {
    if ((s.status || '') === st) return;
    s.status = st;
    s.fightUntil = st === 'fight' ? Date.now() + FIGHT_MS : 0;
    if (s.inst) broadcast(s.inst, { t: 'st', id: s.id, st });
  }

  // ---------------- pedidos do aparelho ----------------
  // pedidos de caminho: no máximo um a cada 80 ms por jogador (o A* é o trabalho mais caro). Desde a v0.33 o pedido
  // que chega cedo demais não se perde: o último espera a vez e roda assim que der (o aparelho já começou a andar pelo
  // que pediu e conta com a resposta; um pedido perdido deixava o personagem num lugar e o servidor em outro)
  function pathBudget(s, t, fn, a) {
    const wait = PATH_GAP - (t - (s.lastPathReq || 0));
    if (wait <= 0) { s.lastPathReq = t; s.pathLater = null; return true; }
    s.pathLater = { fn, a, inst: s.inst };
    if (!s.pathTimer) {
      s.pathTimer = setTimeout(() => {
        s.pathTimer = null;
        const q = s.pathLater;
        s.pathLater = null;
        // trocou de mapa (ou saiu do jogo) enquanto esperava: o pedido era para o lugar de antes
        if (!q || q.inst !== s.inst || !s.inst || sessions.get(s.accountId) !== s) return;
        try { q.fn(s, q.a); } catch (e) { console.error('[mundo] caminho', e); }
      }, wait);
    }
    return false;
  }
  // número do pedido do aparelho (volta no "mv" para ele saber a que pedido o caminho responde)
  const reqNo = (a) => (Number.isInteger(a.n) && a.n >= 0 && a.n <= 2147483647 ? a.n : undefined);
  // pedido recusado: o aparelho já tinha começado a andar pelo que previu; manda onde o personagem está de verdade
  function resync(s, t, n) {
    const e = s.ent;
    if (e.free) { send(s, { t: 'mv', id: s.id, x: e.fx, y: e.fy, a: e.fa, fix: n }); return; }
    const o = motionOut(e, t);
    send(s, { t: 'mv', id: s.id, p: o.p || [[o.x, o.y]], n });
  }
  function onGo(s, a) {
    const t = Date.now();
    if (!pathBudget(s, t, onGo, a)) return;
    const map = mapOf(s.inst);
    if (!Number.isInteger(a.x) || !Number.isInteger(a.y) || a.x < 0 || a.y < 0 || a.x >= map.width || a.y >= map.height) return;
    if (s.status === 'fight') setStatus(s, '');
    s.pendingEngage = null;
    s.pendingBoss = null;
    s.pendingGather = null;
    if (s.gather) stopGather(s, null);       // andar interrompe a coleta
    const walk = walkerFor(s, map);
    const from = nextStart(s.ent, t);
    // destino bloqueado (árvore, NPC...): vai até o lado
    const near = walk(a.x, a.y) ? 0 : 1;
    const path = findPath(map.width, map.height, walk, from.x, from.y, a.x, a.y, { near, maxLen: G.MAX_PATH });
    if (!path) { send(s, { t: 'err', text: viaWater(s, map, from, a.x, a.y, near) ? waterText('lá') : 'Não dá para chegar lá.' }); resync(s, t, reqNo(a)); return; }
    setPath(s.ent, path, from.at);
    broadcast(s.inst, { t: 'mv', id: s.id, p: path, n: reqNo(a) });
  }
  // chegou num portal (no fim de um caminho ou andando pelo analógico): passa para o outro mapa, se puder (true: passou)
  function enterPortal(s, map, portal) {
    // a saída da área da caçada (v0.49.1): de volta para onde o jogador estava quando veio (server/bosses.js: huntExit)
    if (isHuntArea(map.id) && hooks.huntExit) {
      let to = null;
      try { to = hooks.huntExit(s.accountId); } catch (e) { console.error('[mundo] saída da caçada', e); }
      if (to && C.maps[to.map]) { transfer(s, to.map, to.x, to.y); return true; }
    }
    // portal com requisito: confere o progresso de agora (não o que o aparelho acha)
    if (portal.requires) {
      const v = visibilityFor(s, map, null);
      s.vis = v;
      if (v.locked[map.portals.indexOf(portal)]) { send(s, { t: 'err', text: portal.lockedText || 'O caminho está fechado por enquanto.' }); return false; }
    }
    if (C.maps[portal.to].challenge && partySize(s) < G.CHALLENGE_PLAYERS) { send(s, { t: 'err', text: challengeOnlyText(C.maps[portal.to]) }); return false; }
    transfer(s, portal.to, portal.tx, portal.ty);
    return true;
  }

  // ---------------- movimento livre (v0.45: o analógico e as setas) ----------------
  // O aparelho anda na hora, na direção do dedo, e manda os passos que deu ({ t: 'stk', n, k: [[direção, passos]...],
  // x, y }: FREE_TICK ms cada passo; x, y onde ele terminou; x0, y0 de onde começou, só no primeiro envio de cada vez
  // que começa a andar assim). O servidor dá os mesmos passos com a mesma conta (G.freeMove) e confere o relógio: o
  // relógio do movimento (e.clk) é até quando o personagem já andou; cada passo o avança FREE_TICK ms e ele não pode
  // passar de agora + FREE_LEAD (a folga para a rede), e parado ele espera no máximo FREE_BUDGET ms (o que dá para
  // andar de uma vez depois de parar). Andar por um caminho (toque, monstro, recurso, chefe) também gasta o relógio:
  // quem sai de um caminho pelo analógico começa de onde o caminho passou na hora em que passou, e o caminho de quem
  // estava andando pelo analógico começa quando o relógio deixa. Então ninguém anda mais rápido do que pode, de um
  // jeito ou de outro. Se cortou passos ou o fim não bate com o do aparelho, manda onde o personagem está de verdade
  // ('mv' com fix: o número do envio). Quem vê de fora recebe a posição e a direção a cada envio (o aparelho dele
  // continua o movimento entre um e outro)
  const FREE_BUDGET = 600;     // ms
  const FREE_LEAD = 200;       // ms
  const FREE_SNAP = 0.75;      // células: o aparelho (que anda na frente) diz de onde saiu do caminho; até isso fora dele
  const FREE_TOL = 0.05;       // diferença tolerada entre onde o aparelho e o servidor terminaram (células)
  // dá para ir de um ponto ao outro em linha reta? (cada quarto de célula do caminho tem que dar para pisar)
  function lineOk(walk, x0, y0, x1, y1) {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 4);
    for (let i = 1; i <= n; i++) {
      const f = i / n;
      if (!walk(Math.round(x0 + (x1 - x0) * f), Math.round(y0 + (y1 - y0) * f))) return false;
    }
    return walk(Math.round(x1), Math.round(y1));
  }
  // o ponto do caminho (ou da célula parada) mais perto de (x, y): { x, y, d (distância), at (quando passou por ali, ms) }
  function pathNear(e, x, y) {
    if (!e.path) return { x: e.x, y: e.y, d: Math.hypot(x - e.x, y - e.y), at: e.t0 };
    const P = e.path, T = e.times;
    let best = null;
    for (let i = 0; i + 1 < P.length; i++) {
      const ax = P[i][0], ay = P[i][1], vx = P[i + 1][0] - ax, vy = P[i + 1][1] - ay;
      const f = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
      const px = ax + vx * f, py = ay + vy * f, d = Math.hypot(x - px, y - py);
      if (!best || d < best.d - 1e-9) best = { x: px, y: py, d, at: e.t0 + (T[i] + (T[i + 1] - T[i]) * f) * 1000 };
    }
    return best;
  }
  // onde estará daqui a `ahead` ms (só para conferir alcance de conversa): pelo caminho ou, andando pelo analógico,
  // seguindo na direção de agora
  function cellAhead(s, ahead) {
    const e = s.ent, t = Date.now();
    if (!e.free) return cellAt(e, t + ahead);
    if (!(ahead > 0) || e.fa < 0) return [e.x, e.y];
    const walk = walkerFor(s, mapOf(s.inst));
    let x = e.fx, y = e.fy;
    for (let i = Math.floor(ahead / G.FREE_TICK); i > 0; i--) { const q = G.freeMove(x, y, e.fa, e.speed, walk); x = q[0]; y = q[1]; }
    return [Math.round(x), Math.round(y)];
  }
  function onStick(s, a) {
    const t = Date.now();
    const k = Array.isArray(a.k) ? a.k : null;
    if (!k || k.length > 40) return;
    let total = 0;
    for (const seg of k) {
      if (!Array.isArray(seg) || seg.length !== 2 || !Number.isInteger(seg[0]) || seg[0] < 0 || seg[0] >= G.FREE_DIR_N || !Number.isInteger(seg[1]) || seg[1] < 1 || seg[1] > 60) return;
      total += seg[1];
    }
    if (total > 60) return;
    const num = (v) => typeof v === 'number' && Number.isFinite(v);
    const map = mapOf(s.inst), e = s.ent, walk = walkerFor(s, map);
    let fix = false;
    const wasFree = e.free;
    if (!e.free) {
      // sem o ponto de partida, o envio é de uma vez de antes (o servidor levou o personagem para outro lugar depois:
      // outro mapa, um caminho, desceu da montaria na água): fica de lado; o aparelho recomeça com o lugar novo
      if (!num(a.x0) || !num(a.y0)) return;
      // começa a andar pelo analógico: de onde o aparelho diz que saiu, se for no caminho do servidor (ou perto, em
      // linha reta), contando o relógio a partir de quando o caminho passou ali; senão, de onde o servidor o tem agora
      const near = pathNear(e, a.x0, a.y0);
      let sx, sy, at;
      if (near.d <= FREE_SNAP && near.at <= t + FREE_LEAD && lineOk(walk, near.x, near.y, a.x0, a.y0)) {
        sx = a.x0; sy = a.y0; at = near.at + near.d / e.speed * 1000;
      } else {
        const cur = posOf(e, t);
        sx = cur[0]; sy = cur[1]; at = Math.min(t, e.path ? e.t0 + e.times[e.times.length - 1] * 1000 : e.t0);
        fix = true;
      }
      e.clk = Math.max(e.clk || 0, at);
      e.path = null; e.times = null; e.t0 = t;
      e.free = true; e.fx = sx; e.fy = sy; e.fa = -1;
      e.x = Math.round(sx); e.y = Math.round(sy);
    }
    // o pedido mais novo vale: o caminho que havia (e o que ia fazer no fim dele) e um pedido de caminho esperando a
    // vez ficam para trás
    if (total || !wasFree) { s.pendingEngage = null; s.pendingBoss = null; s.pendingGather = null; s.pathLater = null; }
    if (total) {
      if (s.status === 'fight') setStatus(s, '');
      if (s.gather) stopGather(s, null);       // andar interrompe a coleta
    }
    const start = Math.max(e.clk || 0, t - FREE_BUDGET);
    const allowed = Math.max(0, Math.floor((t + FREE_LEAD - start) / G.FREE_TICK));
    let used = 0;
    run: for (const [d, c] of k) {
      for (let i = 0; i < c; i++) {
        if (used >= allowed) { fix = true; break run; }
        const p = G.freeMove(e.fx, e.fy, d, e.speed, walk);
        e.fx = p[0]; e.fy = p[1];
        used++;
        const cx = Math.round(e.fx), cy = Math.round(e.fy);
        if (cx === e.x && cy === e.y) continue;
        e.x = cx; e.y = cy;
        const portal = inPortal(map, cx, cy);
        if (portal && enterPortal(s, map, portal)) return;     // passou para o outro mapa
      }
    }
    e.clk = start + used * G.FREE_TICK;
    e.fa = a.end ? -1 : k.length ? k[k.length - 1][0] : e.fa;
    if (num(a.x) && num(a.y) && Math.max(Math.abs(a.x - e.fx), Math.abs(a.y - e.fy)) > FREE_TOL) fix = true;
    if (fix) send(s, { t: 'mv', id: s.id, x: e.fx, y: e.fy, a: e.fa, fix: reqNo(a) });
    broadcast(s.inst, { t: 'mv', id: s.id, x: r3(e.fx), y: r3(e.fy), a: e.fa }, s);
  }

  function onEngage(s, a) {
    const t = Date.now();
    if (!pathBudget(s, t, onEngage, a)) return;
    const inst = s.inst, map = mapOf(inst);
    const m = typeof a.id === 'string' ? inst.monsters.get(a.id) : null;
    if (!m) { send(s, { t: 'err', text: 'Esse monstro não está mais aqui.' }); return; }
    if (s.bossId) { send(s, { t: 'err', text: 'Você está na sala do chefe. Saia dela antes.' }); return; }
    s.pendingBoss = null;
    if (m.state === 'fight') { send(s, { t: 'err', text: 'Esse monstro já está em combate.' }); return; }
    if (m.reservedBy && m.reservedBy !== s.accountId && m.reserveUntil > t) { send(s, { t: 'err', text: 'Outro jogador está indo enfrentar esse monstro.' }); return; }
    if (map.challenge) { const why = challengeBlock(s, t); if (why) { send(s, { t: 'err', text: why }); return; } }
    if (s.status === 'fight') setStatus(s, '');
    s.pendingGather = null;
    if (s.gather) stopGather(s, null);
    // o monstro para de passear e espera
    stopMonster(inst, m, t);
    const mc = [m.x, m.y];
    const from = nextStart(s.ent, t);
    const walk = walkerFor(s, map);
    // do lado do monstro; se não der (peixe na água), de até ENGAGE_RANGE células (da margem)
    const path = findPath(map.width, map.height, walk, from.x, from.y, mc[0], mc[1], { near: 1, maxLen: G.MAX_PATH })
      || findPath(map.width, map.height, walk, from.x, from.y, mc[0], mc[1], { near: G.ENGAGE_RANGE, maxLen: G.MAX_PATH });
    if (!path) { send(s, { t: 'err', text: viaWater(s, map, from, mc[0], mc[1], 1) ? waterText('até esse monstro') : 'Não dá para chegar até esse monstro.' }); return; }
    setPath(s.ent, path, from.at);
    broadcast(inst, { t: 'mv', id: s.id, p: path, n: reqNo(a) });
    const dur = s.ent.times ? s.ent.times[s.ent.times.length - 1] * 1000 : 0;
    m.reservedBy = s.accountId;
    m.reserveUntil = from.at + dur + RESERVE_MS;
    m.nextWander = m.reserveUntil;
    s.pendingEngage = m.id;
    if (!s.ent.path) tryEngage(s, t);
  }
  // chegou perto do monstro: o jogo cria o encontro (server/game.js)
  function tryEngage(s, t) {
    const inst = s.inst;
    const m = inst.monsters.get(s.pendingEngage);
    s.pendingEngage = null;
    if (!m || m.state === 'fight') { send(s, { t: 'err', text: 'Esse monstro não está mais disponível.' }); return; }
    const me = cellAt(s.ent, t);
    const mc = cellAt(m, t);
    if (G.cellDist(me[0], me[1], mc[0], mc[1]) > G.ENGAGE_RANGE) { send(s, { t: 'err', text: 'O monstro se afastou.' }); m.reservedBy = null; return; }
    if (mapOf(inst).challenge) { challengeFight(s, m, t); return; }
    let r;
    try { r = hooks.engage(s.account, { id: m.id, mon: m.mon, pack: m.pack ? [m.mon].concat(m.pack) : null, map: inst.mapId, biome: mapOf(inst).biome, arena: m.area.arena || mapOf(inst).arena || null, spawn: m.area.id }); }
    catch (e) { m.reservedBy = null; send(s, { t: 'err', text: e.status ? e.message : 'Não foi possível começar o encontro.' }); if (!e.status) console.error('[mundo] encontro', e); return; }
    m.reservedBy = null;
    m.lockedBy = s.accountId;
    m.lockUntil = t + LOCK_MS;
    setMonsterState(inst, m, 'fight');
    setStatus(s, 'fight');
    send(s, { t: 'enc', encounter: r.encounter, state: r.state });
  }
  // ---------------- Ilha dos Desafios (v0.37; a luta em server/challenge.js) ----------------
  const challengeOnlyText = (map) => map.name + ': a Capitã Marisol só leva grupos de ' + G.CHALLENGE_PLAYERS + ' ou mais jogadores (monte um grupo no menu Social).';
  // só o líder começa as lutas, e uma luta do grupo de cada vez (a anterior ainda passa na tela de todos)
  function challengeBlock(s, t) {
    if (partySize(s) < G.CHALLENGE_PLAYERS) return challengeOnlyText(mapOf(s.inst));
    if (!hooks.partyLeader || hooks.partyLeader(s.partyId) !== s.accountId) return 'Na Ilha dos Desafios, só o líder do grupo começa as lutas.';
    if (s.inst.challengeUntil && t < s.inst.challengeUntil) return 'Esperem a luta do grupo terminar antes da próxima.';
    return null;
  }
  // o líder chegou ao bando: lutam os do grupo neste canal que estão perto dele (o líder primeiro), numa luta só,
  // simulada no servidor; cada um recebe a montagem, o resultado e o que ganhou
  function challengeFight(s, m, t) {
    const inst = s.inst;
    m.reservedBy = null;
    const why = challengeBlock(s, t);
    if (why) { send(s, { t: 'err', text: why }); return; }
    const me = cellAt(s.ent, t);
    const group = [...inst.players.values()].filter((o) => o.partyId === s.partyId && !(o.duelUntil && t < o.duelUntil));
    const near = group.filter((o) => { const c = cellAt(o.ent, t); return G.cellDist(c[0], c[1], me[0], me[1]) <= G.CHALLENGE_NEAR; });
    near.sort((a, b) => (a === s ? -1 : b === s ? 1 : 0));
    if (near.length < G.CHALLENGE_PLAYERS) {
      const far = group.filter((o) => !near.includes(o)).map((o) => o.char.name);
      send(s, { t: 'err', text: 'A luta na Ilha dos Desafios precisa de ' + G.CHALLENGE_PLAYERS + ' jogadores do grupo perto de você (até ' + G.CHALLENGE_NEAR + ' passos)' + (far.length ? ': ' + far.join(', ') + (far.length > 1 ? ' estão longe.' : ' está longe.') : '.') });
      return;
    }
    let r;
    try { r = hooks.challengeFight(near.map((o) => o.accountId), { id: m.id, pack: [m.mon].concat(m.pack || []), map: inst.mapId, biome: mapOf(inst).biome, arena: m.area.arena || mapOf(inst).arena || null }); }
    catch (e) { send(s, { t: 'err', text: e.status ? e.message : 'A luta do grupo não pôde começar.' }); if (!e.status) console.error('[mundo] luta da ilha', e); return; }
    // o bando vencido some (volta depois); se o grupo perdeu, ele fica livre de novo
    if (r.won) removeMonster(inst, m, t);
    else { setMonsterState(inst, m, 'idle'); m.nextWander = t + 3000; }
    inst.challengeUntil = t + Math.ceil(r.duration * 1000) + CHALLENGE_GAP;
    const battle = { id: newId('ilha'), setup: r.setup };
    const pack = { name: G.PACK_NAMES[m.mon.family] || 'Bando', n: (m.pack ? m.pack.length : 0) + 1, level: m.mon.level };
    for (const o of group) {
      const mine = r.members[o.accountId];
      if (!mine) {
        const reason = r.out[o.accountId] || (near.includes(o) ? null : 'longe do líder');
        send(o, { t: 'note', notes: ['O grupo enfrentou um bando sem você' + (reason ? ' (' + reason + ')' : '') + '. Fique perto do líder para entrar na próxima luta.'] });
        continue;
      }
      setStatus(o, 'fight');
      send(o, { t: 'challenge.fight', battle, result: r.result, won: r.won, pack, leader: s.char.name, yours: mine.monsterIds, rewards: mine.rewards, notes: mine.notes, newTraits: mine.newTraits, state: mine.state });
      api.refreshVisibility(o.accountId, mine.state);
    }
  }
  const CTRL_RE = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿]/g;
  // caracteres de preenchimento que aparecem em branco (v0.51: o Hangul Filler e parecidos deixavam a fala vazia)
  const BLANK_RE = /[\u00ad\u034f\u115f\u1160\u17b4\u17b5\u180e\u2800\u3164\uffa0]/g;
  const cleanText = (v) => (typeof v === 'string' ? v.normalize('NFC').replace(CTRL_RE, '').replace(BLANK_RE, '').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX) : '');
  // limite de fala (vale para chat do mapa, grupo e sussurro)
  function chatBudget(s) {
    const t = Date.now();
    s.chatTimes = s.chatTimes.filter((x) => t - x < 10e3);
    if (s.chatTimes.length >= 5) { send(s, { t: 'err', text: 'Calma! Espere um pouco para falar de novo.' }); return false; }
    s.chatTimes.push(t);
    return true;
  }
  // ganchos de fala (silenciado? palavrão?): devolve o texto final ou null
  function passSay(s, text) {
    for (const f of sayHooks) {
      const r = f(s, text);
      if (r === false) return null;
      if (typeof r === 'string') text = r;
    }
    return text;
  }
  function onSay(s, a) {
    const text = cleanText(a.text);
    if (!text) return;
    if (text[0] === '/') {
      for (const f of commandHooks) { try { if (f(s, text)) return; } catch (e) { console.error('[mundo] comando', e); return; } }
      send(s, { t: 'err', text: 'Comando desconhecido. Use /ajuda.' });
      return;
    }
    speak(s, text, a.ch === 'world' ? 'world' : 'map');
  }
  // uma fala no mapa (quem está no mesmo mapa e canal) ou no Mundo (todos os jogadores do jogo, v0.50)
  function speak(s, text, ch) {
    if (!text) return;
    const t = Date.now();
    if (ch === 'world') {
      const wait = (s.worldChatT || 0) + WORLD_SLOW - t;
      if (wait > 0) { send(s, { t: 'err', text: 'No Mundo, uma mensagem a cada ' + WORLD_SLOW / 1000 + ' segundos: espere mais ' + Math.ceil(wait / 1000) + ' s.', chatWait: Math.ceil(wait / 1000) }); return; }
    }
    if (text === s.lastChat && t - s.lastChatT < 6e3) return;
    if (!chatBudget(s)) return;
    text = passSay(s, text);
    if (text == null) return;
    s.lastChat = text; s.lastChatT = t;
    // quem bloqueou quem fala não recebe
    const heard = (o) => !(o.blocked && o.blocked.has(s.accountId));
    if (ch === 'world') {
      s.worldChatT = t;
      worldChat.push({ name: s.char.name, text, at: t, acc: s.accountId });
      if (worldChat.length > WORLD_CHAT_HISTORY) worldChat.shift();
      const data = JSON.stringify({ t: 'say', ch: 'world', name: s.char.name, text, at: t });
      for (const o of sessions.values()) if (heard(o)) sendRaw(o, data);
      return;
    }
    const msg = { t: 'say', id: s.id, name: s.char.name, text, at: t };
    s.inst.chat.push({ name: s.char.name, text, at: t, acc: s.accountId });
    if (s.inst.chat.length > CHAT_HISTORY) s.inst.chat.shift();
    broadcast(s.inst, msg, null, heard);
  }
  // as últimas falas do Mundo para quem entra no jogo (sem as de quem ele bloqueou)
  const worldChatFor = (s) => worldChat.filter((c) => !(s.blocked && s.blocked.has(c.acc))).map((c) => ({ name: c.name, text: c.text, at: c.at }));
  function onEmote(s, a) {
    if (!G.EMOTE_IDS.includes(a.e)) return;
    const t = Date.now();
    if (t - (s.lastEmote || 0) < 1500) return;
    s.lastEmote = t;
    broadcast(s.inst, { t: 'emo', id: s.id, e: a.e });
  }
  function onChannel(s, a) {
    if (mapOf(s.inst).private) { send(s, { t: 'err', text: 'Aqui dentro não há canais: só você e o seu grupo.' }); return; }
    const list = channelsOf(s.inst.mapId);
    if (!Number.isInteger(a.n) || a.n < 1 || a.n > list.length + 1 || a.n === s.inst.n) return;
    if (s.status === 'fight') { send(s, { t: 'err', text: 'Termine o combate antes de trocar de canal.' }); return; }
    const now = Date.now();
    const wait = Math.ceil(((chanAt.get(s.accountId) || 0) + chanCool - now) / 1000);
    if (wait > 0) { send(s, { t: 'err', text: 'Espere ' + wait + ' s para trocar de canal de novo.', chanWait: wait }); return; }
    const target = list.find((i) => i.n === a.n);
    if (target && target.players.size >= C.world.instanceCapacity) { send(s, { t: 'err', text: 'Esse canal está cheio.' }); return; }
    if (chanAt.size > 5000) for (const [id, at] of chanAt) if (now - at > chanCool) chanAt.delete(id);
    chanAt.set(s.accountId, now);
    const c = cellAt(s.ent, now);
    const mapId = s.inst.mapId;
    leaveMap(s);
    const inst = target || newInstance(mapId);
    enterMap(s, mapId, c[0], c[1], inst.n);
  }

  // ---------------- conexão ----------------
  function onConnection(ws, req) {
    const s = { ws, id: newId('p'), accountId: null, account: null, char: null, inst: null, ent: null, status: '', chatTimes: [], bucket: 40, bucketT: Date.now(), ip: clientIp(req) };
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    const helloTimer = setTimeout(() => { if (!s.accountId) ws.close(4000, 'hello'); }, HELLO_TIMEOUT);
    ws.on('message', (data, isBinary) => {
      // limite de mensagens por conexão (balde que enche 20 por segundo, até 40)
      const t = Date.now();
      s.bucket = Math.min(40, s.bucket + (t - s.bucketT) / 50);
      s.bucketT = t;
      if (--s.bucket < 0) { ws.close(4008, 'rate'); return; }
      if (isBinary) { ws.close(4003, 'binary'); return; }
      let a;
      try { a = JSON.parse(data.toString('utf8')); } catch (e) { ws.close(4003, 'json'); return; }
      if (!a || typeof a !== 'object' || typeof a.t !== 'string') return;
      try {
        if (!s.accountId) { if (a.t === 'hello') { clearTimeout(helloTimer); hello(s, a); } else ws.close(4001, 'hello'); return; }
        if (!s.inst) return;
        switch (a.t) {
          case 'go': onGo(s, a); break;
          case 'stk': onStick(s, a); break;
          case 'engage': onEngage(s, a); break;
          case 'say': onSay(s, a); break;
          case 'emote': onEmote(s, a); break;
          case 'channel': onChannel(s, a); break;
          case 'boss.join': onBossJoin(s, a); break;
          case 'boss.leave': bossLeave(s); break;
          case 'gather': onGather(s, a); break;
          case 'gather.stop': stopGather(s, null); break;
          case 'idle': if (s.status === 'fight') setStatus(s, ''); break;   // voltou da tela de luta
          case 'ping': send(s, { t: 'pong', c: typeof a.c === 'number' ? a.c : 0, now: Date.now() }); break;
          default: if (Object.prototype.hasOwnProperty.call(handlers, a.t)) handlers[a.t](s, a); break;
        }
      } catch (e) {
        console.error('[mundo] mensagem', a && a.t, e);
      }
    });
    ws.on('close', () => {
      clearTimeout(helloTimer);
      if (!s.accountId) return;
      if (sessions.get(s.accountId) === s) {
        savePosition(s);
        endSession(s);
      }
    });
    ws.on('error', () => { /* 'close' vem em seguida */ });
  }
  // a sessão sai do jogo (desconectou, foi derrubada ou entrou em outro aparelho)
  function endSession(s) {
    for (const f of endHooks) { try { f(s); } catch (e) { console.error('[mundo] saída', e); } }
    leaveMap(s);
    if (sessions.get(s.accountId) === s) sessions.delete(s.accountId);
    if (s.char && byName.get(nameKey(s.char.name)) === s) byName.delete(nameKey(s.char.name));
  }
  function bye(ws, reason, text) {
    try { ws.send(JSON.stringify({ t: 'bye', reason, text })); } catch (e) { /* já caiu */ }
    ws.close(4100, reason);
  }
  function hello(s, a) {
    if (a.v !== version) return bye(s.ws, 'version', 'O jogo foi atualizado. Recarregando...');
    const account = typeof a.token === 'string' && a.token.length < 200 ? auth.accountForToken(a.token) : null;
    if (!account) return bye(s.ws, 'auth', 'Sessão expirada. Entre de novo.');
    const ban = banMessage(account);
    if (ban) return bye(s.ws, 'ban', ban);
    const ch = db.characterByAccount(account.id);
    if (!ch) return bye(s.ws, 'setup', 'Crie seu personagem primeiro.');
    const p = db.loadPlayer(account.id);
    if (!p || p.phase !== 'playing') return bye(s.ws, 'setup', 'Comece o jogo (equipe inicial) antes de entrar no mundo.');
    const old = sessions.get(account.id);
    if (old) {
      savePosition(old);
      endSession(old);
      bye(old.ws, 'other', 'Sua conta entrou no jogo em outro aparelho.');
    }
    s.accountId = account.id;
    s.account = account;
    s.since = Date.now();   // (v0.51) desde quando está no mundo (a lista de quem está online, no painel da equipe)
    s.char = { name: ch.name, look: ch.look, title: ch.title || null };
    s.blocked = new Set(db.blockedIds(account.id));
    s.dnd = !!p.dnd;   // "Não perturbe": sem convites de duelo nem sussurros (server/social.js)
    setFollowers(s, p);   // (v0.46) os monstros da equipe atrás dele
    for (const f of helloHooks) { try { f(s, account); } catch (e) { console.error('[mundo] entrada no jogo', e); } }
    sessions.set(account.id, s);
    byName.set(nameKey(ch.name), s);
    send(s, { t: 'welcome', you: s.id, name: ch.name, now: Date.now(), world: worldChatFor(s), worldSlow: WORLD_SLOW });
    const w = p.world;
    const ok = w && C.maps[w.map] && Number.isInteger(w.x) && Number.isInteger(w.y);
    const mapId = ok ? w.map : C.world.startMap;
    const map = C.maps[mapId];
    enterMap(s, mapId, ok ? w.x : map.spawn[0], ok ? w.y : map.spawn[1], ok ? w.channel : 1);
  }

  // ---------------- relógio do mundo ----------------
  function tick() {
    const t = Date.now();
    for (const [mapId, list] of channels) {
      for (const inst of list.slice()) {
        // canal extra vazio há um tempo: fecha
        if (!inst.players.size) {
          if (inst.key ? t - inst.emptySince > EMPTY_PRIVATE_MS : inst.n > 1 && t - inst.emptySince > EMPTY_CHANNEL_MS) { list.splice(list.indexOf(inst), 1); continue; }
        }
        const map = mapOf(inst);
        if (!map) continue;
        for (const s of [...inst.players.values()]) {
          if (s.status === 'fight' && s.fightUntil && t > s.fightUntil) setStatus(s, '');
          if (s.gather && t >= s.gather.until) finishGather(s, t);
          if (!settle(s.ent, t)) continue;
          if (s.pendingEngage) { tryEngage(s, t); continue; }
          if (s.pendingBoss) { tryBossJoin(s, t); continue; }
          if (s.pendingGather) { tryGather(s, t); continue; }
          const portal = inPortal(map, s.ent.x, s.ent.y);
          if (portal) enterPortal(s, map, portal);
        }
        bossTick(inst, t);
        // recursos: o que ninguém terminou vence e dá lugar a outro (mesmo sem ninguém vendo)
        for (const n of inst.nodes.values()) if (t > n.until && !n.busy.size) removeNode(inst, n, t, false);
        fillNodes(inst, t, false);
        if (!inst.players.size) continue;        // ninguém vendo: monstros ficam parados
        for (const m of inst.monsters.values()) {
          settle(m, t);
          if (m.state === 'fight') {
            if (t > m.lockUntil) { m.lockedBy = null; setMonsterState(inst, m, 'idle'); m.nextWander = t + 3000; }
            continue;
          }
          if (m.reservedBy && t > m.reserveUntil) m.reservedBy = null;
          if (!m.path && !m.reservedBy && t >= m.nextWander) wander(inst, m, t);
        }
        fillSpawns(inst, t, false);
      }
      void mapId;
    }
  }

  // ---------------- API para o resto do servidor ----------------
  const api = {
    // espera entre trocas de canal, em segundos (testes)
    setChannelCooldown(sec) { chanCool = Math.max(0, sec) * 1000; },
    // liga o WebSocket no servidor HTTP (caminho /ws)
    attach(server) {
      wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false, clientTracking: true });
      wss.on('connection', onConnection);
      server.on('upgrade', (req, socket, head) => {
        let url;
        try { url = new URL(req.url, 'http://localhost'); } catch (e) { socket.destroy(); return; }
        if (url.pathname !== '/ws') { socket.destroy(); return; }
        // só páginas do próprio jogo (v0.51: um site de fora não abre conexões no navegador de quem o visita)
        if (originOk && !originOk(req)) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
        if (connLimit && !connLimit(clientIp(req))) { socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n'); return; }
        wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
      });
      tickTimer = setInterval(() => { try { tick(); } catch (e) { console.error('[mundo] tick', e); } }, TICK_MS);
      tickTimer.unref();
      pingTimer = setInterval(() => {
        for (const ws of wss.clients) {
          if (!ws.isAlive) { ws.terminate(); continue; }
          ws.isAlive = false;
          try { ws.ping(); } catch (e) { /* ignora */ }
        }
      }, PING_EVERY);
      pingTimer.unref();
    },
    setContent(content) {
      const first = !C;
      C = content;
      if (first) return;
      // conteúdo recarregado (editor no modo dev): reenvia os mapas e recria os monstros
      for (const [mapId, list] of channels) {
        for (const inst of list) {
          const players = [...inst.players.values()];
          for (const s of players) leaveMap(s);
          list.splice(list.indexOf(inst), 1);
          if (!C.maps[mapId]) { for (const s of players) enterMap(s, C.world.startMap, C.maps[C.world.startMap].spawn[0], C.maps[C.world.startMap].spawn[1], 1); continue; }
          for (const s of players) { const c = cellAt(s.ent, Date.now()); enterMap(s, mapId, c[0], c[1], inst.n); }
        }
      }
    },
    setHooks(h) { hooks = Object.assign(hooks, h); },
    // o grupo do jogador mudou: dentro de um estabelecimento, passa para a cópia do grupo novo
    rehome(accountId) {
      const s = sessions.get(accountId);
      if (!s || !s.inst || !mapOf(s.inst).private || s.inst.key === privKey(s)) return false;
      const c = cellAt(s.ent, Date.now());
      const mapId = s.inst.mapId;
      leaveMap(s);
      enterMap(s, mapId, c[0], c[1], 1);
      return true;
    },
    // tamanho do grupo de uma conta (quem está online); sem grupo ou fora do jogo, 1
    partySize(accountId) { const s = sessions.get(accountId); return s ? partySize(s) : 1; },
    // onde o jogador está agora (só com o mundo aberto)
    // ahead: onde estará daqui a tantos ms, pelo caminho que o servidor já deu ou na direção do analógico (só para
    // conferir alcance de conversa)
    presence(accountId, ahead) {
      const s = sessions.get(accountId);
      if (!s || !s.inst) return null;
      const c = cellAhead(s, ahead > 0 ? Math.min(ahead, 1000) : 0);
      return { map: s.inst.mapId, x: c[0], y: c[1], channel: s.inst.n };
    },
    // NPC ao alcance (mesmo mapa, até TALK_RANGE células). O aparelho anda pela previsão dele e chega um pouco antes
    // do servidor (v0.33): conta onde o jogador estará daqui a NEAR_AHEAD ms pelo caminho que o servidor deu
    nearNpc(accountId, npcId, range) {
      const pos = api.presence(accountId, NEAR_AHEAD);
      const npc = C.npcs[npcId];
      if (!pos || !npc || npc.map !== pos.map) return false;
      const s = sessions.get(accountId);
      if (s && s.vis && s.vis.hidden.has(npcId)) return false;     // NPC que este jogador ainda não vê
      return G.cellDist(pos.x, pos.y, npc.x, npc.y) <= (range || G.TALK_RANGE) + 0;
    },
    nearRole(accountId, role) {
      const pos = api.presence(accountId, NEAR_AHEAD);
      if (!pos) return null;
      const map = C.maps[pos.map];
      const s = sessions.get(accountId);
      for (const n of map.npcs) {
        const d = C.npcs[n.id];
        if (s && s.vis && s.vis.hidden.has(n.id)) continue;
        if (d.role === role && G.cellDist(pos.x, pos.y, n.x, n.y) <= G.TALK_RANGE + 1) return d;
      }
      return null;
    },
    // descer (ou trocar) de uma montaria que voa por cima de um obstáculo (v0.33): com o andar de depois (how: { water,
    // fly }), dá para ficar onde está ou pousar a até `reach` células? (o mundo leva o personagem para lá: applyGear)
    canLand(accountId, how, reach) {
      const s = sessions.get(accountId);
      if (!s || !s.inst || !s.ent) return true;
      const map = mapOf(s.inst), c = cellAt(s.ent, Date.now());
      return !!nearestWalkable(map.width, map.height, walkerFor(how, map), c[0], c[1], reach || 0);
    },
    // o progresso mudou (missão, marcador...): NPCs e portais que dependem da história se atualizam
    refreshVisibility(accountId, p) {
      const s = sessions.get(accountId);
      if (s && p) setFollowers(s, p);   // (v0.46) a fila de monstros atrás do treinador
      if (!s || !s.inst) return;
      const map = mapOf(s.inst);
      const v = visibilityFor(s, map, p);
      if (s.vis && v.key === s.vis.key) return;
      s.vis = v;
      send(s, { t: 'vis', npcs: map.npcs.filter((n) => !v.hidden.has(n.id)).map((n) => publicNpc(n, C.npcs)), locked: v.locked });
    },
    // o encontro deste jogador ainda vale? (monstro do mapa travado para ele)
    holdsMonster(accountId, monsterId) {
      for (const list of channels.values()) for (const inst of list) {
        const m = inst.monsters.get(monsterId);
        if (m) return m.state === 'fight' && m.lockedBy === accountId;
      }
      return false;
    },
    // luta começou (ou o jogador saiu do encontro): atualiza monstro e estado no mapa
    battleStarted(accountId) {
      const s = sessions.get(accountId);
      if (s) setStatus(s, 'fight');
    },
    // a luta acabou fora do mapa (partida do Ranqueado, v0.50): volta a ficar livre para duelo, troca e fila
    battleOver(accountId) {
      const s = sessions.get(accountId);
      if (s && s.status === 'fight') setStatus(s, '');
    },
    monsterDefeated(accountId, monsterId) {
      const t = Date.now();
      for (const list of channels.values()) for (const inst of list) {
        const m = inst.monsters.get(monsterId);
        if (m && m.lockedBy === accountId) removeMonster(inst, m, t);
      }
    },
    releaseMonster(accountId, monsterId) {
      for (const list of channels.values()) for (const inst of list) {
        const m = inst.monsters.get(monsterId);
        if (m && m.lockedBy === accountId) { m.lockedBy = null; setMonsterState(inst, m, 'idle'); m.nextWander = Date.now() + 2500; }
      }
      const s = sessions.get(accountId);
      if (s && s.status === 'fight') setStatus(s, '');
    },
    teleport(accountId, mapId, x, y) {
      const s = sessions.get(accountId);
      if (!s || !s.inst) {
        // fora do mundo agora: fica gravado para a próxima conexão
        return false;
      }
      transfer(s, mapId, x, y);
      return true;
    },
    canRecall(accountId) {
      const s = sessions.get(accountId);
      if (!s) return true;
      return Date.now() - (s.lastRecall || 0) > RECALL_COOLDOWN;
    },
    markRecall(accountId) { const s = sessions.get(accountId); if (s) s.lastRecall = Date.now(); },
    // mensagem qualquer para um jogador conectado (correio novo, convite, luta...)
    pushTo(accountId, msg) {
      const s = sessions.get(accountId);
      if (s) send(s, msg);
      return !!s;
    },
    isOnline: (accountId) => sessions.has(accountId),
    // quem está no mundo agora (v0.51, painel da equipe): o personagem, o mapa, o canal e desde quando
    onlineList: () => [...sessions.values()].filter((s) => s.char).map((s) => ({
      accountId: s.accountId, name: s.char.name, map: s.inst && C.maps[s.inst.mapId] ? C.maps[s.inst.mapId].name : null, channel: s.inst ? s.inst.n : null,
      since: s.since || null, party: !!s.partyId, status: s.status || '' })),
    notify(accountId, notes, refresh) {
      const s = sessions.get(accountId);
      if (s && notes && notes.length) send(s, { t: 'note', notes, refresh: !!refresh });
    },
    kick(accountId, reason, text) {
      const s = sessions.get(accountId);
      if (!s) return;
      savePosition(s);
      endSession(s);
      bye(s.ws, reason, text);
    },
    // ---------- extensões ----------
    handle(type, fn) { handlers[type] = fn; },
    onEnd(fn) { endHooks.push(fn); },
    onEnter(fn) { enterHooks.push(fn); },
    onSay(fn) { sayHooks.push(fn); },
    onCommand(fn) { commandHooks.push(fn); },
    onHello(fn) { helloHooks.push(fn); },
    sessionOf: (accountId) => sessions.get(accountId) || null,
    sessionByName: (name) => byName.get(nameKey(name)) || null,
    allSessions: () => sessions.values(),
    sendTo: (s, msg) => send(s, msg),
    chatBudget, cleanText, passSay,
    // fala no mapa ou no Mundo (o comando /m de server/social.js usa)
    say: (s, text, ch) => speak(s, cleanText(text), ch === 'world' ? 'world' : 'map'),
    // distância em células entre dois jogadores (mesmo mapa e canal), senão Infinity
    distance(a, b) {
      if (!a.inst || a.inst !== b.inst) return Infinity;
      const t = Date.now(), p = cellAt(a.ent, t), q = cellAt(b.ent, t);
      return G.cellDist(p[0], p[1], q[0], q[1]);
    },
    // jogador do mesmo canal pelo id de entidade (o que o aparelho conhece)
    sessionByEntity(s, entityId) {
      if (!s.inst || typeof entityId !== 'string') return null;
      for (const o of s.inst.players.values()) if (o.id === entityId) return o;
      return null;
    },
    mapInfo: (s) => (s.inst ? { id: s.inst.mapId, name: C.maps[s.inst.mapId].name, channel: s.inst.n } : null),
    // falas recentes de uma conta no canal de quem denuncia e no Mundo (contexto da denúncia)
    recentChat(s, accountId) {
      const here = s.inst ? s.inst.chat.filter((c) => c.acc === accountId).map((c) => ({ text: c.text, at: c.at })) : [];
      const world = worldChat.filter((c) => c.acc === accountId).map((c) => ({ text: c.text, at: c.at, ch: 'world' }));
      return here.concat(world).sort((a, b) => a.at - b.at);
    },
    announce(text) { for (const s of sessions.values()) send(s, { t: 'sys', text }); },
    // notícia no chat de todo mundo (ex.: vitória num duelo), sem alerta na tela;
    // quem bloqueou alguém citado (about: contas) não recebe
    news(text, about) {
      const at = Date.now();
      for (const s of sessions.values()) {
        if (about && s.blocked && about.some((id) => s.blocked.has(id))) continue;
        send(s, { t: 'news', text, at });
      }
    },
    setDnd(accountId, on) { const s = sessions.get(accountId); if (s) s.dnd = !!on; },
    // convidado que vinculou a conta Google (v0.40): chat, sussurros e trocas liberados na hora, sem reconectar
    setGuest(accountId, guest) { const s = sessions.get(accountId); if (s && s.account) s.account.guest = guest ? 1 : 0; },
    setBlocked(accountId, set) { const s = sessions.get(accountId); if (s) s.blocked = set; },
    // personagem mudou (nome/aparência): atualiza para quem está vendo
    // cor do nome (cosmético): todos no canal veem na hora
    setNameColor(accountId, color) {
      const s = sessions.get(accountId);
      if (!s) return;
      s.nc = color || null;
      if (s.inst) broadcast(s.inst, Object.assign({ t: '+' }, playerPublic(s, Date.now())));
    },
    // cosméticos em uso (v0.30): cor do nome e aura embaixo do treinador, que todos no mapa veem
    setCosmetics(accountId, color, aura) {
      const s = sessions.get(accountId);
      if (!s) return;
      s.nc = color || null;
      s.aura = aura || null;
      if (s.inst) broadcast(s.inst, Object.assign({ t: '+' }, playerPublic(s, Date.now())));
    },
    refreshCharacter(accountId, ch) {
      const s = sessions.get(accountId);
      if (!s) return;
      s.baseLook = ch.look;
      s.char = { name: ch.name, look: ch.look, title: ch.title || null };
      s.char.look = lookOf(s);
      if (s.inst) broadcast(s.inst, Object.assign({ t: '+' }, playerPublic(s, Date.now())));
    },
    // equipamento do treinador mudou (server/jobs.js): montaria, skin e velocidade no mapa
    setGear(accountId, v) { const s = sessions.get(accountId); if (s) applyGear(s, v); },
    applyGear,
    stats() {
      let inst = 0, monsters = 0;
      for (const list of channels.values()) { inst += list.length; for (const i of list) monsters += i.monsters.size; }
      return { online: sessions.size, instances: inst, monsters };
    },
    // desligamento: grava a posição de todos e avisa os aparelhos
    shutdown(text) {
      clearInterval(tickTimer); clearInterval(pingTimer);
      for (const s of sessions.values()) { savePosition(s); try { send(s, { t: 'bye', reason: 'restart', text: text || 'O servidor está reiniciando. Volte em instantes.' }); s.ws.close(1012, 'restart'); } catch (e) { /* ignora */ } }
      sessions.clear();
      if (wss) wss.close();
    },
    // chefes de um mapa (canal 1 por padrão): estado atual
    bossState(mapId, bossId, channel) {
      const inst = channelsOf(mapId).find((i) => i.n === (channel || 1));
      const bs = inst && inst.bosses.get(bossId);
      return bs ? bossPublic(bs) : null;
    },
    // testes
    _debug: { sessions, channels, tick },
  };
  return api;
}

module.exports = { createWorld };
