'use strict';
// =============================================================
// Moderação (tudo no servidor):
//  - cargos: jogador, moderador ("mod") e administrador ("admin")
//    (tools/admin.js ou a variável ADMIN_USERS dão o primeiro admin)
//  - filtro de palavras (conteudo/filtro.json): esconde no chat e
//    proíbe em nomes de personagem e de monstro
//  - silenciar, expulsar, banir (por horas ou para sempre), avisar,
//    renomear personagem com nome ofensivo, anúncio para todos
//  - denúncias dos jogadores chegam aos moderadores online e ficam
//    numa fila para analisar; tudo fica registrado (mod_log)
// Comandos: HTTP "mod.*" (painel de moderação) e chat "/..." (no mundo).
// Quem não é moderador recebe "Comando desconhecido" (nem sabe que existem).
// =============================================================

const { banMessage, fmtDate, FOREVER } = require('./auth');
const { nameKey } = require('./names');

const ROLES = ['player', 'mod', 'admin'];
const MOD_MAX_BAN_H = 24 * 7;      // moderador bane até 7 dias; admin, para sempre
const LEET = { 4: 'a', '@': 'a', 3: 'e', 1: 'i', '!': 'i', 0: 'o', 5: 's', $: 's', 7: 't' };

// ---------------- filtro de palavras ----------------
const baseForm = (w) => String(w).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[4@3!105$7]/g, (c) => LEET[c] || c);
const collapse = (w) => w.replace(/(.)\1+/g, '$1');
function makeFilter(words) {
  const exact = new Set(), loose = new Set();
  for (const w of words) { const b = baseForm(w).replace(/[^a-z]/g, ''); if (b) { exact.add(b); loose.add(collapse(b)); } }
  const bad = (token) => {
    const b = baseForm(token).replace(/[^a-z]/g, '');
    if (!b) return false;
    const c = collapse(b);
    const forms = [b, c];
    if (b.length > 3 && b.endsWith('s')) forms.push(b.slice(0, -1), collapse(b.slice(0, -1)));
    return forms.some((f) => exact.has(f) || loose.has(f));
  };
  return {
    // texto com as palavras proibidas trocadas por ***
    clean: (text) => text.replace(/[\p{L}\p{N}@$!]+/gu, (w) => (bad(w) ? '*'.repeat(w.length) : w)),
    // nome aceitável? (palavra proibida sozinha ou o nome todo junto)
    nameOk: (name) => !String(name).split(/[\s_'-]+/).some(bad) && !bad(nameKey(name)),
    size: exact.size,
  };
}

function createModeration(H) {
  const { db, fail, world } = H;
  const C = () => H.C();
  const now = () => Date.now();
  let filterSrc = null, filter = makeFilter([]);
  const F = () => {
    const words = C().filter || [];
    if (words !== filterSrc) { filterSrc = words; filter = makeFilter(words); }
    return filter;
  };

  // ---------------- apoio ----------------
  const roleOf = (accountId) => { const a = db.accountFull(accountId); return a ? a.role : 'player'; };
  const isStaff = (role) => role === 'mod' || role === 'admin';
  const isMod = (s) => !!s && isStaff(s.role);
  function staffCtx(ctx, adminOnly) {
    const role = roleOf(ctx.account.id);
    if (!isStaff(role) || (adminOnly && role !== 'admin')) fail(404, 'Comando desconhecido.');
    return role;
  }
  function target(name) {
    if (typeof name !== 'string' || name.length > 40) fail(400, 'Nome inválido.');
    const c = db.characterByKey(nameKey(name));
    if (!c) fail(404, 'Não existe jogador com esse nome.');
    return c;
  }
  const log = (actor, action, targetId, detail) => db.insertModLog(actor, action, targetId, detail || null, now());
  const reasonOf = (v) => (v == null || v === '' ? '' : H.str(v, 'Motivo', 200));
  // moderador não mexe em outro moderador/admin (só admin mexe)
  function canAct(actorRole, targetId) {
    const tr = roleOf(targetId);
    if (isStaff(tr) && actorRole !== 'admin') fail(403, 'Só um administrador pode fazer isso com alguém da equipe.');
  }
  // avisa a equipe online (cargo lido do banco: vale também para quem foi promovido pelo tools/admin.js)
  function notifyMods(text) {
    for (const a of db.staff()) { const s = world.sessionOf(a.id); if (s) world.sendTo(s, { t: 'sys', text: '[Moderação] ' + text }); }
  }

  // ---------------- ações ----------------
  function mute(actor, actorRole, c, minutes, reason) {
    canAct(actorRole, c.id);
    const until = now() + minutes * 60e3;
    db.setMute(c.id, until);
    log(actor, 'silenciar', c.id, minutes + ' min' + (reason ? ' · ' + reason : ''));
    const s = world.sessionOf(c.id);
    if (s) { s.mutedUntil = until; world.sendTo(s, { t: 'sys', text: 'Você foi silenciado por ' + minutes + ' minuto(s).' + (reason ? ' Motivo: ' + reason : '') }); }
    return until;
  }
  function unmute(actor, c) {
    db.setMute(c.id, null);
    log(actor, 'dessilenciar', c.id);
    const s = world.sessionOf(c.id);
    if (s) { s.mutedUntil = 0; world.sendTo(s, { t: 'sys', text: 'Você pode falar de novo.' }); }
  }
  function kick(actor, actorRole, c, reason) {
    canAct(actorRole, c.id);
    log(actor, 'expulsar', c.id, reason);
    world.kick(c.id, 'kick', 'Você foi desconectado por um moderador.' + (reason ? ' Motivo: ' + reason : ''));
  }
  function ban(actor, actorRole, c, hours, reason) {
    canAct(actorRole, c.id);
    if (actorRole !== 'admin' && (hours === 0 || hours > MOD_MAX_BAN_H)) fail(403, 'Moderadores podem suspender por até ' + MOD_MAX_BAN_H + ' horas.');
    const until = hours === 0 ? FOREVER : now() + hours * 3600e3;
    db.setBan(c.id, until, reason || null);
    db.deleteOtherSessions(c.id, null);
    log(actor, 'banir', c.id, (hours === 0 ? 'para sempre' : hours + ' h') + (reason ? ' · ' + reason : ''));
    world.kick(c.id, 'ban', banMessage({ banned_until: until, ban_reason: reason }));
    return until;
  }
  function unban(actor, c) {
    db.setBan(c.id, null, null);
    log(actor, 'desbanir', c.id);
  }
  function warn(actor, c, text) {
    log(actor, 'avisar', c.id, text);
    const s = world.sessionOf(c.id);
    if (s) world.sendTo(s, { t: 'sys', text: 'Aviso da moderação: ' + text });
    H.progress.sendMail(c.id, { sender: 'Moderação', subject: 'Aviso da moderação', body: text });
  }
  // nome ofensivo: troca por outro (validado como na criação)
  function rename(actor, actorRole, c, to) {
    canAct(actorRole, c.id);
    const { name, key } = H.cleanCharName(to);
    const other = db.characterByKey(key);
    if (other && other.id !== c.id) fail(409, 'Esse nome já está em uso.');
    db.renameCharacter(c.id, name, key);
    log(actor, 'renomear', c.id, c.name + ' → ' + name);
    const s = world.sessionOf(c.id);
    if (s) world.kick(c.id, 'rename', 'Seu personagem foi renomeado pela moderação para "' + name + '". Entre de novo.');
    return name;
  }
  function playerInfo(c) {
    const a = db.accountFull(c.id);
    const s = world.sessionOf(c.id);
    const m = s && world.mapInfo(s);
    const t = now();
    return {
      name: c.name, title: c.title, role: a.role, created: a.created, lastLogin: a.last_login, online: !!s, map: m ? m.name + ' (canal ' + m.channel + ')' : null,
      mutedUntil: a.muted_until && a.muted_until > t ? a.muted_until : null,
      bannedUntil: a.banned_until && a.banned_until > t ? a.banned_until : null, banReason: a.ban_reason || null,
      reports: db.reportsAgainst(c.id, 20).map((r) => ({ id: r.id, reason: r.reason, status: r.status, created: r.created, by: r.reporter_name })),
      log: db.modLogFor(c.id, 20),
    };
  }

  // ---------------- presentes, registros, ficha e ajustes (v0.51) ----------------
  // Pedido do dono do jogo: "comandos de administrador para os administradores e comandos de moderador para moderadores,
  // como ver logs, dar conteúdos para os players, reembolsar compras para jogadores específicos, gerar monstros para
  // jogadores específicos e afins". Moderador: registros, ficha, quem está online e levar à vila. Administrador: o resto
  // (presentes, monstros, retirar, reembolsar e os erros do servidor). Tudo fica no histórico da moderação
  const has = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const RECORD_KINDS = ['cristais', 'compras', 'trocas', 'mercado', 'moderacao'];
  const GIFT_MAX = { gold: 1e6, crystals: 100000, dna: 1e6 };
  const potionName = (id) => (has(H.G.POTIONS, id) ? H.G.POTIONS[id].name : id);
  // um anexo de presente vindo do painel, conferido peça por peça (nada vai para a carta sem existir no jogo)
  function giftAttach(a) {
    const G = H.G, attach = {};
    const num = (v, what, max) => (v == null || v === '' || v === 0 ? 0 : H.int(v, what, 1, max));
    for (const [k, what] of [['gold', 'Ouro'], ['crystals', 'Cristais'], ['dna', 'DNA']]) { const n = num(a[k], what, GIFT_MAX[k]); if (n) attach[k] = n; }
    const en = num(a.energy, 'Energia', G.ENERGY.cap);
    if (en) attach.energy = en;
    for (const [k, what, ok] of [['items', 'Itens', (id) => !!H.progress.itemDef(id)], ['potions', 'Poções', (id) => has(G.POTIONS, id)]]) {
      if (a[k] == null) continue;
      if (typeof a[k] !== 'object' || Array.isArray(a[k]) || Object.keys(a[k]).length > 20) fail(400, what + ' inválidos.');
      for (const [id, n] of Object.entries(a[k])) {
        if (!ok(id)) fail(400, (k === 'items' ? 'Item desconhecido: ' : 'Poção desconhecida: ') + id);
        (attach[k] = attach[k] || {})[id] = H.int(n, 'Quantidade', 1, 999);
      }
    }
    if (a.titles != null) {
      if (!Array.isArray(a.titles) || a.titles.length > 10) fail(400, 'Títulos inválidos.');
      if (a.titles.length) attach.titles = a.titles.map((t) => H.str(t, 'Título', 40));
    }
    if (a.cosmetics != null) {
      if (!Array.isArray(a.cosmetics) || a.cosmetics.length > 20) fail(400, 'Visuais inválidos.');
      if (a.cosmetics.length) attach.cosmetics = a.cosmetics.map((id) => (has(G.COSMETICS, id) ? id : fail(400, 'Visual desconhecido: ' + id)));
    }
    if (a.monsters != null) {
      if (!Array.isArray(a.monsters) || a.monsters.length > 6) fail(400, 'Até 6 monstros por carta.');
      if (a.monsters.length) attach.monsters = a.monsters.map(giftMonster);
    }
    return attach;
  }
  // monstro de presente, feito aqui no servidor: raça, nível, elemento (ou sorteado) e a nota de perfeição (ou sorteada
  // pelas chances de nascença). A nota escolhida usa o mesmo sorteio do nascimento (birthStats), com o primeiro número
  // dentro da faixa dela: os atributos ficam como os de um monstro que nasceu com essa nota
  function giftMonster(sp) {
    const G = H.G;
    if (!sp || typeof sp !== 'object' || Array.isArray(sp)) fail(400, 'Monstro inválido.');
    const family = H.oneOf(sp.family, G.FAMILY_IDS, 'Raça');
    const level = H.int(sp.level, 'Nível', 1, G.MAX_LEVEL);
    const element = sp.element == null || sp.element === '' ? null : H.oneOf(sp.element, G.ELEMENT_IDS, 'Elemento');
    const grade = sp.grade == null || sp.grade === '' ? null : H.oneOf(sp.grade, G.PERFECTION_GRADES.map((g) => g.id), 'Nota');
    const name = sp.name == null || sp.name === '' ? null : H.cleanName(sp.name);
    const m = G.generateMonster({ family, level, element: element || undefined, grade: grade || undefined, rng: G.makeRng(H.newSeed()) });
    if (name) m.name = name;
    delete m.caught;   // não foi docilizado pelo dono: não conta na trava das trocas
    m.gift = Date.now();
    return m;
  }
  // o anexo em texto curto (histórico da moderação)
  function attachText(t) {
    const out = [];
    if (t.gold) out.push(t.gold + ' ouro');
    if (t.crystals) out.push(t.crystals + ' cristais');
    if (t.dna) out.push(t.dna + ' DNA');
    if (t.energy) out.push(t.energy + ' energia');
    for (const [id, n] of Object.entries(t.items || {})) out.push(n + 'x ' + H.progress.itemName(id));
    for (const [id, n] of Object.entries(t.potions || {})) out.push(n + 'x ' + potionName(id));
    for (const x of t.titles || []) out.push('título ' + x);
    for (const x of t.cosmetics || []) out.push(H.G.COSMETICS[x] ? H.G.COSMETICS[x].name : x);
    for (const m of t.monsters || []) out.push(m.name + ' nv ' + m.level + ' (' + H.G.monsterPerfection(m).grade.id + ')');
    return out.join(', ').slice(0, 300);
  }
  // o que uma oferta de troca levava (o registro guarda os ids dos monstros, que mudam de dono)
  function offerText(o) {
    if (!o) return '';
    const out = [];
    if (o.monsters && o.monsters.length) out.push(o.monsters.length + (o.monsters.length > 1 ? ' monstros' : ' monstro'));
    if (o.gold) out.push(o.gold + ' ouro');
    if (o.crystals) out.push(o.crystals + ' cristais');
    if (o.dna) out.push(o.dna + ' DNA');
    for (const [id, n] of Object.entries(o.items || {})) out.push(n + 'x ' + H.progress.itemName(id));
    for (const [id, n] of Object.entries(o.potions || {})) out.push(n + 'x ' + potionName(id));
    return out.join(', ') || 'nada';
  }
  const packName = (id) => { const k = (H.C().packs || {})[id]; return k ? k.name : id; };
  function records(c, kind, role) {
    if (kind === 'cristais') return db.ledgerOf(c.id, 100);
    if (kind === 'compras') {
      // o número do pedido na Google (e o reembolso) só para administradores
      return db.purchasesOf(c.id, 50).map((r) => ({ id: r.id, provider: r.provider, product: r.product_id, name: packName(r.product_id), status: r.status,
        crystals: r.crystals, created: r.created, credited: r.credited, voided: r.voided, order: role === 'admin' ? r.order_id : undefined }));
    }
    if (kind === 'trocas') {
      return db.tradesOf(c.id, 30).map((t) => {
        const mine = t.a === c.id;
        return { id: t.id, created: t.created, with: (mine ? t.b_name : t.a_name) || '?', gave: offerText(mine ? t.data.a : t.data.b), got: offerText(mine ? t.data.b : t.data.a) };
      });
    }
    if (kind === 'mercado') {
      return db.marketLogOf(c.id, 30).map((l) => {
        const sold = l.seller === c.id;
        const what = l.kind === 'monster' ? (l.monster ? l.monster.name + ' (nível ' + l.monster.level + ')' : 'monstro')
          : (l.item && l.item.startsWith('p:') ? potionName(l.item.slice(2)) : l.item ? H.progress.itemName(l.item) : l.kind) + ' x' + l.qty;
        return { id: l.id, created: l.created, sold, with: (sold ? l.buyer_name : l.seller_name) || '?', what, price: l.price, fee: l.fee };
      });
    }
    return db.modLogFor(c.id, 50);
  }
  function inspect(c) {
    const G = H.G;
    const p = H.upgrade(db.loadPlayer(c.id));
    if (!p || p.phase !== 'playing') fail(409, c.name + ' ainda não começou a jogar.');
    const t = now();
    const mon = (m) => {
      const pf = G.monsterPerfection(m);
      return { id: m.id, name: m.name, family: m.family, element: m.element, level: m.level, grade: pf.grade.id, pct: pf.pct,
        team: p.team.includes(m.id), gift: !!m.gift, admin: !!m.admin, caught: !!m.caught };
    };
    return {
      name: c.name, gold: p.gold, crystals: p.crystals, dna: p.dna, energy: H.progress.energyOf(p).v,
      sub: G.subActive(p, t) ? p.sub.until : null, pass: p.pass && p.pass.until > t ? p.pass.until : null,
      seasonPremium: !!(p.seasonPass && p.seasonPass.premium),
      monsters: Object.values(p.monsters).map(mon).sort((x, y) => (y.team - x.team) || (y.level - x.level)),
      items: p.items, potions: p.potions, titles: p.titles, cosmetics: Object.keys((p.cosmetics && p.cosmetics.owned) || {}), gear: G.gearOf(p),
      stats: { wins: p.stats.wins || 0, docilized: p.stats.docilized || 0, trades: p.stats.trades || 0, maxLevel: p.stats.maxLevel || 0 },
    };
  }
  // de volta à chegada do mapa inicial (a vila): grava a posição e, se está no jogo, leva na hora
  function unstuck(actor, actorRole, c) {
    const W = H.C().world, map = H.C().maps[W.startMap];
    db.tx(() => {
      const p = H.upgrade(db.loadPlayer(c.id));
      if (!p || p.phase !== 'playing') fail(409, c.name + ' ainda não começou a jogar.');
      p.world = { map: map.id, x: map.spawn[0], y: map.spawn[1], channel: 1 };
      db.savePlayer(c.id, p, now());
    });
    const online = world.teleport(c.id, map.id, map.spawn[0], map.spawn[1]);
    log(actor, 'levar à vila', c.id, online ? 'no jogo' : 'fora do jogo (vale na próxima vez)');
    const s = world.sessionOf(c.id);
    if (s) world.sendTo(s, { t: 'sys', text: 'A equipe levou você de volta para ' + map.name + '.' });
    return { online, map: map.name };
  }
  // tira da conta (administrador): moedas, energia, itens, poções, títulos, visuais e monstros
  function take(ctx, c, a) {
    const G = H.G;
    const reason = reasonOf(a.reason);
    const g = {};
    const num = (v, what, max) => (v == null || v === '' || v === 0 ? 0 : H.int(v, what, 1, max));
    for (const [k, what, max] of [['gold', 'Ouro', 1e9], ['crystals', 'Cristais', 1e7], ['dna', 'DNA', 1e9], ['energy', 'Energia', 999]]) { const n = num(a[k], what, max); if (n) g[k] = n; }
    for (const [k, what, ok] of [['items', 'Itens', (id) => !!H.progress.itemDef(id)], ['potions', 'Poções', (id) => has(G.POTIONS, id)]]) {
      if (a[k] == null) continue;
      if (typeof a[k] !== 'object' || Array.isArray(a[k]) || Object.keys(a[k]).length > 30) fail(400, what + ' inválidos.');
      for (const [id, n] of Object.entries(a[k])) { if (!ok(id)) fail(400, what + ': ' + id + ' não existe.'); (g[k] = g[k] || {})[id] = H.int(n, 'Quantidade', 1, 99999); }
    }
    for (const k of ['titles', 'cosmetics']) {
      if (a[k] == null) continue;
      if (!Array.isArray(a[k]) || a[k].length > 30) fail(400, 'Lista inválida.');
      if (a[k].length) g[k] = a[k].map((x) => H.str(x, k === 'titles' ? 'Título' : 'Visual', 40));
    }
    const monIds = a.monsters == null ? [] : Array.isArray(a.monsters) && a.monsters.length <= 30 && new Set(a.monsters).size === a.monsters.length ? a.monsters : fail(400, 'Monstros inválidos.');
    let out = null;
    db.tx(() => {
      const p = H.upgrade(db.loadPlayer(c.id));
      if (!p || p.phase !== 'playing') fail(409, c.name + ' ainda não começou a jogar.');
      const gone = [];
      for (const id of monIds) {
        const m = typeof id === 'string' && has(p.monsters, id) ? p.monsters[id] : fail(404, 'Monstro não encontrado: ' + id);
        if (Object.keys(p.monsters).length <= 1) fail(409, c.name + ' precisa ficar com pelo menos 1 monstro.');
        delete p.monsters[id];
        p.team = p.team.filter((x) => x !== id);
        p.reserve = p.reserve.filter((x) => x !== id);
        for (const k of Object.keys(p.bonds || {})) if (k.split('|').includes(id)) delete p.bonds[k];
        if (!p.team.length && p.reserve.length) p.team.push(p.reserve.shift());
        gone.push('o monstro ' + m.name + ' (nível ' + m.level + ')');
      }
      const r = H.progress.revokeRewards(p, g, 'retirado pela equipe' + (reason ? ': ' + reason : ''), c.id);
      const lines = r.lines.concat(gone);
      if (!lines.length) fail(409, 'Nada para tirar: ' + c.name + ' não tem o que foi pedido.');
      db.savePlayer(c.id, p, now());
      out = { lines, fx: r, p };
    });
    log(ctx.account.id, 'retirar', c.id, out.lines.join(', ').slice(0, 280) + (reason ? ' · ' + reason : ''));
    H.progress.sendMail(c.id, { sender: 'Equipe Beast Arena', subject: 'Ajuste na sua conta', body: 'A equipe retirou da sua conta: ' + out.lines.join(', ') + '.' + (reason ? ' Motivo: ' + reason : '') });
    // o que mudou no mundo: a cor do nome e a aura, a montaria e o traje, o título
    ctx.after = () => {
      if (out.fx.cosmetics && H.pushCosmetics) H.pushCosmetics(c.id, out.p);
      if (out.fx.gear && H.jobs) H.jobs.pushGear(c.id, out.p);
      if (out.fx.title) { const ch = db.characterByAccount(c.id); if (ch) world.refreshCharacter(c.id, ch); }
    };
    return out.lines;
  }

  // ---------------- comandos HTTP (painel de moderação) ----------------
  function register(Cmd) {
    Cmd['mod.reports'] = (ctx, a) => {
      staffCtx(ctx);
      const status = a.status == null ? 'open' : H.oneOf(a.status, ['open', 'resolved', 'dismissed'], 'Situação');
      return { reports: db.listReports(status).map((r) => ({ id: r.id, reason: r.reason, created: r.created, status: r.status, note: r.note, reporter: r.reporter_name, target: r.target_name, context: r.context ? JSON.parse(r.context) : null })) };
    };
    Cmd['mod.resolve'] = (ctx, a) => {
      staffCtx(ctx);
      const id = H.int(a.id, 'Denúncia', 1, 1e12);
      const status = H.oneOf(a.status, ['resolved', 'dismissed'], 'Situação');
      const note = a.note == null ? '' : H.str(a.note, 'Nota', 300);
      if (!db.reportById(id)) fail(404, 'Denúncia não encontrada.');
      db.updateReport(id, status, ctx.account.id, now(), note);
      log(ctx.account.id, status === 'resolved' ? 'denúncia resolvida' : 'denúncia arquivada', db.reportById(id).target, '#' + id + (note ? ' · ' + note : ''));
      return {};
    };
    Cmd['mod.player'] = (ctx, a) => { staffCtx(ctx); return { player: playerInfo(target(a.name)) }; };
    Cmd['mod.mute'] = (ctx, a) => {
      const role = staffCtx(ctx);
      const until = mute(ctx.account.id, role, target(a.name), H.int(a.minutes, 'Minutos', 1, 60 * 24 * 30), reasonOf(a.reason));
      return { until };
    };
    Cmd['mod.unmute'] = (ctx, a) => { staffCtx(ctx); unmute(ctx.account.id, target(a.name)); return {}; };
    Cmd['mod.kick'] = (ctx, a) => { const role = staffCtx(ctx); kick(ctx.account.id, role, target(a.name), reasonOf(a.reason)); return {}; };
    Cmd['mod.ban'] = (ctx, a) => {
      const role = staffCtx(ctx);
      const until = ban(ctx.account.id, role, target(a.name), H.int(a.hours, 'Horas', 0, 24 * 365), reasonOf(a.reason));
      return { until };
    };
    Cmd['mod.unban'] = (ctx, a) => { staffCtx(ctx); unban(ctx.account.id, target(a.name)); return {}; };
    Cmd['mod.warn'] = (ctx, a) => { staffCtx(ctx); warn(ctx.account.id, target(a.name), H.str(a.text, 'Aviso', 300)); return {}; };
    Cmd['mod.rename'] = (ctx, a) => { const role = staffCtx(ctx); return { name: rename(ctx.account.id, role, target(a.name), a.to) }; };
    Cmd['mod.log'] = (ctx) => { staffCtx(ctx); return { log: db.listModLog(100) }; };
    // só administrador
    Cmd['mod.role'] = (ctx, a) => {
      staffCtx(ctx, true);
      const c = target(a.name);
      const role = H.oneOf(a.role, ROLES, 'Cargo');
      if (c.id === ctx.account.id) fail(409, 'Você não pode mudar o próprio cargo.');
      db.setRole(c.id, role);
      log(ctx.account.id, 'cargo', c.id, role);
      const s = world.sessionOf(c.id);
      if (s) { s.role = role; world.sendTo(s, { t: 'sys', text: role === 'player' ? 'Você não faz mais parte da equipe.' : 'Você agora é ' + (role === 'admin' ? 'administrador' : 'moderador') + '. Use /mod no chat.' }); }
      return {};
    };
    Cmd['mod.announce'] = (ctx, a) => {
      staffCtx(ctx, true);
      const text = H.str(a.text, 'Anúncio', 200);
      log(ctx.account.id, 'anúncio', null, text);
      world.announce(text);
      return {};
    };
    // presente/compensação pelo correio para um jogador (anexos no formato das recompensas). Desde a v0.51 (pedido do dono
    // do jogo: "dar conteúdos para os players, gerar monstros para jogadores específicos") vale de tudo: ouro, cristais,
    // DNA, energia, itens, poções, títulos, visuais e monstros gerados aqui (raça, nível, elemento e nota de perfeição),
    // que chegam presos à conta (m.gift: não se trocam nem vão ao Mercado)
    Cmd['mod.mail'] = (ctx, a) => {
      staffCtx(ctx, true);
      const c = target(a.name);
      const subject = H.str(a.subject, 'Assunto', 80);
      const body = a.body == null ? '' : H.str(a.body, 'Texto', 2000);
      const attach = giftAttach(a);
      H.progress.sendMail(c.id, { sender: 'Equipe Beast Arena', subject, body, attach });
      log(ctx.account.id, 'correio', c.id, subject + (Object.keys(attach).length ? ' · ' + attachText(attach) : ''));
      return { attach };
    };
    // ---------------- registros, ficha e ajustes (v0.51) ----------------
    // os registros de um jogador: o extrato de cristais, as compras, as trocas, o Mercado e a moderação
    Cmd['mod.records'] = (ctx, a) => {
      const role = staffCtx(ctx);
      const c = target(a.name);
      const kind = H.oneOf(a.kind, RECORD_KINDS, 'Registro');
      return { name: c.name, kind, records: records(c, kind, role) };
    };
    // a ficha: moedas, energia, monstros (com a nota de perfeição), Bolsa, títulos, visuais e equipamento
    Cmd['mod.inspect'] = (ctx, a) => { staffCtx(ctx); return { player: inspect(target(a.name)) }; };
    // quem está no mundo agora
    Cmd['mod.online'] = (ctx) => {
      staffCtx(ctx);
      return { online: world.onlineList().map((o) => ({ name: o.name, map: o.map, channel: o.channel, since: o.since, party: o.party, status: o.status })).sort((x, y) => x.name.localeCompare(y.name)) };
    };
    // preso num lugar (num canto do mapa, num estabelecimento): de volta à chegada da vila, no jogo ou na próxima vez
    Cmd['mod.unstuck'] = (ctx, a) => ({ moved: unstuck(ctx.account.id, staffCtx(ctx), target(a.name)) });
    // só administrador: tirar o que foi dado por engano ou o que veio de trapaça (moedas podem ficar negativas, como num
    // estorno; o que está equipado sai do equipamento)
    Cmd['mod.take'] = (ctx, a) => {
      staffCtx(ctx, true);
      const c = target(a.name);
      return { taken: take(ctx, c, a) };
    };
    // só administrador: os erros e avisos recentes do servidor
    Cmd['mod.errors'] = (ctx) => { staffCtx(ctx, true); return { log: H.serverLog().slice(0, 200) }; };
    // a conta de teste do administrador (v0.47.1): tudo liberado na própria conta, de uma vez (unlockAll)
    Cmd['mod.unlockAll'] = (ctx, a) => {
      staffCtx(ctx, true);
      if (a.confirm !== true) fail(400, 'Confirme para liberar tudo nesta conta.');
      const p = H.need(ctx);
      const notes = unlockAll(p);
      ctx.dirty = true;
      log(ctx.account.id, 'liberar tudo', ctx.account.id, 'conta de teste do administrador');
      // a cor do nome e a aura que entraram em uso vão para o mundo
      ctx.after = () => H.pushCosmetics(ctx.account.id, p);
      return { notes };
    };
  }

  // ---------------- liberar tudo na conta do administrador (v0.47.1) ----------------
  // Pedido do dono do jogo: "torne a conta Samu admin, liberando todos os recursos do jogo, um monstro perfeito de cada
  // raça level 90 e todos os itens do jogo". Só administrador e só na própria conta (painel de Moderação › Admin), com
  // registro no mod_log. Repetir completa o que faltar: nada passa dos números de UNLOCK e os monstros não se repetem.
  // A história fica onde está: os mapas abrem para esta conta (p.adminUnlock: portais abertos, viagem rápida para todo
  // lugar e a Caçada aos Soberanos) sem concluir missão nenhuma, e ficam de fora o item e a receita da missão do barco.
  // Os monstros dados aqui (m.admin) não se trocam nem vão ao Mercado (não vazam para os jogadores).
  const UNLOCK = { gold: 1000000, crystals: 100000, dna: 100000, stack: 99, level: 90 };
  const REASON = 'administração: liberar tudo';
  const num = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  // todos os títulos que o conteúdo dá: os prêmios (missões, passe, eventos, loja, mundo, chefes) e as conquistas
  function allTitles() {
    const out = new Set();
    const walk = (o, depth) => {
      if (!o || typeof o !== 'object' || depth > 16) return;
      if (Array.isArray(o)) { for (const x of o) walk(x, depth + 1); return; }
      for (const [k, v] of Object.entries(o)) {
        if (k === 'titles' && Array.isArray(v)) { for (const t of v) if (typeof t === 'string' && t) out.add(t); } else walk(v, depth + 1);
      }
    };
    const c = C();
    for (const k of ['quests', 'world', 'bosses', 'packs', 'pass', 'events', 'achievements', 'dialogues', 'npcs']) walk(c[k], 0);
    for (const a of Object.values(c.achievements || {})) if (a && typeof a.title === 'string' && a.title) out.add(a.title);
    return [...out];
  }
  // o que cada item recebe: os de pilha 99; os de equipar e as receitas 1 (os anéis 2, um para cada dedo)
  const itemWant = (d) => (d.kind === 'jewel' ? (d.slot === 'anel' ? 2 : 1) : ['tool', 'saddle', 'skin', 'recipe'].includes(d.kind) ? 1 : UNLOCK.stack);
  // item que só faz sentido na missão (o casco do barco e a receita dele): fica de fora para a história não pular
  const questOnly = (d) => d.kind === 'quest' || (d.kind === 'recipe' && Object.prototype.hasOwnProperty.call(H.G.JOB_RECIPES, d.recipe) && !!H.G.JOB_RECIPES[d.recipe].quest);
  function unlockAll(p) {
    const G = H.G, prog = H.progress, c = C(), t = now(), notes = [];
    // moedas e energia
    if (p.gold < UNLOCK.gold) prog.gainGold(p, UNLOCK.gold - p.gold);
    if (p.crystals < UNLOCK.crystals) prog.gainCrystals(p, UNLOCK.crystals - p.crystals, REASON, 'transfer');
    if (p.dna < UNLOCK.dna) prog.gainDna(p, UNLOCK.dna - p.dna);
    prog.gainEnergy(p, G.ENERGY.cap);
    notes.push('Ouro, cristais e DNA no mínimo em ' + num(UNLOCK.gold) + ', ' + num(UNLOCK.crystals) + ' e ' + num(UNLOCK.dna) + '; energia em ' + p.energy.v + '.');
    // todos os itens e todas as poções
    let items = 0;
    for (const id of G.ITEM_IDS) {
      const d = G.ITEMS[id];
      if (questOnly(d)) continue;
      const want = itemWant(d), have = prog.count(p, id);
      if (have < want) prog.addItem(p, id, want - have);
      items++;
    }
    for (const id of G.POTION_IDS) if (!((p.potions[id] || 0) >= UNLOCK.stack)) p.potions[id] = UNLOCK.stack;
    notes.push(items + ' itens na Bolsa (' + UNLOCK.stack + ' de cada um que empilha) e ' + UNLOCK.stack + ' de cada uma das ' + G.POTION_IDS.length + ' poções.');
    // títulos e visuais (a cor de assinante continua só com a assinatura em dia)
    const titles = allTitles();
    for (const tt of titles) prog.grantTitle(p, tt);
    if (!p.cosmetics || typeof p.cosmetics !== 'object') p.cosmetics = { owned: {} };
    if (!p.cosmetics.owned) p.cosmetics.owned = {};
    let looks = 0;
    for (const id of G.COSMETIC_IDS) {
      const cs = G.COSMETICS[id];
      if (cs.exclusive === 'sub') continue;
      if (!p.cosmetics.owned[id]) p.cosmetics.owned[id] = t;
      if (!G.cosmeticOn(p, cs.kind, t)) p.cosmetics[cs.kind] = id;
      looks++;
    }
    notes.push(titles.length + ' títulos e ' + looks + ' visuais (cores de nome e auras).');
    // profissões no nível máximo e todas as receitas aprendidas
    for (const j of G.JOB_IDS) p.jobs[j] = { lv: G.JOB_MAX, xp: 0 };
    let recipes = 0;
    for (const r of Object.values(G.JOB_RECIPES)) if (!r.quest) { if (!Object.prototype.hasOwnProperty.call(p.recipes, r.id)) p.recipes[r.id] = t; recipes++; }
    notes.push('As ' + G.JOB_IDS.length + ' profissões no nível ' + G.JOB_MAX + ' e ' + recipes + ' receitas aprendidas.');
    // Passe de Temporada premium e o premium dos eventos que estão acontecendo
    const pass = H.season.unlockPremium(p) || !!(p.seasonPass && p.seasonPass.premium);
    let evs = 0;
    for (const id of Object.keys(c.events || {})) if (H.events.unlockPremium(p, id) || H.events.premiumOn(p, id)) evs++;
    if (pass || evs) notes.push((pass ? 'Passe de Temporada premium' : '') + (pass && evs ? ' e ' : '') + (evs ? 'o premium de ' + evs + (evs > 1 ? ' eventos' : ' evento') + ' de agora' : '') + '.');
    // um monstro perfeito (SS, 100%: todo atributo e o crescimento no máximo da raça) de cada raça, no nível 90
    const given = new Set(Object.values(p.monsters).filter((m) => m && m.admin).map((m) => m.family));
    const rng = G.makeRng(H.newSeed());
    const made = [];
    G.FAMILY_IDS.forEach((fam, i) => {
      if (given.has(fam)) return;
      const m = G.generateMonster({ family: fam, level: UNLOCK.level, element: G.ELEMENT_IDS[i % G.ELEMENT_IDS.length], rng });
      for (const k of G.STAT_KEYS) m.baseStats[k] = G.birthRange(fam, k).hi;
      m.growthMult = G.GROWTH_RANGE[1];
      m.id = H.newId('m');
      m.admin = t;
      H.addMonster(p, m);
      prog.tamed(p, m);
      prog.leveled(p, m);
      made.push(m);
    });
    if (made.length) notes.push(made.length + (made.length > 1 ? ' monstros perfeitos (SS, 100%) no nível ' : ' monstro perfeito (SS, 100%) no nível ') + UNLOCK.level + ', um de cada raça (na equipe e na reserva).');
    // os mapas: todos conhecidos (viagem rápida) e os portais abertos para esta conta, sem mexer na história
    if (!p.maps) p.maps = {};
    for (const [id, mp] of Object.entries(c.maps)) if (!mp.private && !p.maps[id]) p.maps[id] = t;
    p.adminUnlock = t;
    notes.push('Todos os mapas abertos (portais e viagem rápida) e a Caçada aos Soberanos liberada; as missões continuam onde estavam.');
    return notes;
  }

  // ---------------- mundo: fala, silêncio e comandos de chat ----------------
  function attach() {
    world.onSay((s, text) => {
      if (s.mutedUntil && s.mutedUntil > now()) {
        world.sendTo(s, { t: 'err', text: 'Você está silenciado até ' + fmtDate(s.mutedUntil) + '.' });
        return false;
      }
      return F().clean(text);
    });
    const help = '/silenciar nome minutos [motivo] · /dessilenciar nome · /expulsar nome [motivo] · /banir nome horas [motivo] (0 = para sempre, só admin) · /desbanir nome · /aviso nome texto · /quem nome · /vila nome (leva de volta à vila) · /online · /anuncio texto (admin)';
    // nomes podem ter espaço: tenta "Ana Clara", depois "Ana"
    function splitName(rest) {
      const words = rest.trim().split(/\s+/);
      for (let n = Math.min(3, words.length); n >= 1; n--) {
        const c = db.characterByKey(nameKey(words.slice(0, n).join(' ')));
        if (c) return { c, rest: words.slice(n) };
      }
      return null;
    }
    world.onCommand((s, text) => {
      const m = text.match(/^\/(\S+)\s*(.*)$/);
      if (!m) return false;
      const cmd = m[1].toLowerCase(), rest = m[2];
      const known = ['mod', 'silenciar', 'dessilenciar', 'expulsar', 'banir', 'desbanir', 'aviso', 'quem', 'anuncio', 'anúncio', 'vila', 'online'];
      if (!known.includes(cmd)) return false;
      const role = roleOf(s.accountId);
      s.role = role;
      if (!isStaff(role)) return false;           // "Comando desconhecido" para quem não é da equipe
      const say = (t) => world.sendTo(s, { t: 'info', text: t });
      if (cmd === 'mod') { say(help); return true; }
      // (v0.51) quem está no mundo agora
      if (cmd === 'online') {
        const list = world.onlineList();
        say(list.length + ' no mundo: ' + list.slice(0, 40).map((o) => o.name + (o.map ? ' (' + o.map + ')' : '')).join(', ') + (list.length > 40 ? '...' : ''));
        return true;
      }
      if (cmd === 'anuncio' || cmd === 'anúncio') {
        if (role !== 'admin') { say('Só administradores fazem anúncios.'); return true; }
        const t = world.cleanText(rest);
        if (t) { log(s.accountId, 'anúncio', null, t); world.announce(t); }
        return true;
      }
      const tg = splitName(rest);
      if (!tg) { say('Jogador não encontrado. ' + help); return true; }
      const reason = (list) => world.cleanText(list.join(' ')).slice(0, 200);
      try {
        switch (cmd) {
          case 'silenciar': {
            const min = parseInt(tg.rest[0], 10);
            if (!(min >= 1 && min <= 43200)) { say('Use /silenciar nome minutos [motivo]'); break; }
            mute(s.accountId, role, tg.c, min, reason(tg.rest.slice(1)));
            say(tg.c.name + ' silenciado por ' + min + ' min.');
            break;
          }
          case 'dessilenciar': unmute(s.accountId, tg.c); say(tg.c.name + ' pode falar de novo.'); break;
          case 'expulsar': kick(s.accountId, role, tg.c, reason(tg.rest)); say(tg.c.name + ' foi desconectado.'); break;
          case 'banir': {
            const h = parseInt(tg.rest[0], 10);
            if (!(h >= 0 && h <= 8760)) { say('Use /banir nome horas [motivo] (0 = para sempre)'); break; }
            ban(s.accountId, role, tg.c, h, reason(tg.rest.slice(1)));
            say(tg.c.name + (h === 0 ? ' banido.' : ' suspenso por ' + h + ' h.'));
            break;
          }
          case 'desbanir': unban(s.accountId, tg.c); say(tg.c.name + ' pode entrar de novo.'); break;
          case 'vila': { const r = unstuck(s.accountId, role, tg.c); say(tg.c.name + (r.online ? ' foi levado para ' : ' vai entrar em ') + r.map + '.'); break; }
          case 'aviso': {
            const t = reason(tg.rest);
            if (!t) { say('Use /aviso nome texto'); break; }
            warn(s.accountId, tg.c, t);
            say('Aviso enviado para ' + tg.c.name + '.');
            break;
          }
          case 'quem': {
            const i = playerInfo(tg.c);
            say(i.name + ' · ' + (i.online ? 'online em ' + i.map : 'offline') + ' · cargo ' + i.role + ' · denúncias ' + i.reports.length
              + (i.mutedUntil ? ' · silenciado até ' + fmtDate(i.mutedUntil) : '') + (i.bannedUntil ? ' · suspenso' : ''));
            break;
          }
        }
      } catch (e) { say(e.status ? e.message : 'Erro ao executar o comando.'); if (!e.status) console.error('[moderação]', e); }
      return true;
    });
    world.onHello((s, account) => { s.role = account.role || 'player'; s.mutedUntil = account.muted_until || 0; });
  }

  return {
    register, attach, notifyMods, isMod, roleOf, packName,
    isStaffId: (accountId) => isStaff(roleOf(accountId)),
    nameOk: (n) => F().nameOk(n),
    clean: (t) => F().clean(t),
    READ_ONLY: ['mod.reports', 'mod.player', 'mod.log', 'mod.records', 'mod.inspect', 'mod.online', 'mod.errors'],
  };
}

module.exports = { createModeration, makeFilter, ROLES };
