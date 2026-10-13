'use strict';
// =============================================================
// Social: tudo decidido e conferido no servidor.
//  - amigos (pedido, aceitar, remover; quem está online e onde)
//  - bloquear (some o chat, sussurros e convites da pessoa) e denunciar
//  - perfil público de um jogador
//  - sussurro (mensagem privada), grupo de até 4 com chat próprio
//  - troca entre jogadores próximos: cada um oferece monstros, ouro,
//    poções e itens; os dois marcam "pronto" e depois "confirmar"; a
//    troca acontece numa transação só, conferindo tudo de novo
//  - duelo amistoso: convite para qualquer jogador do mesmo mapa; luta simulada
//    no servidor com as equipes dos dois, sem XP, sem prêmio e sem mexer na vida
//    dos monstros; a vitória aparece no chat de todo mundo e o placar entre os
//    dois fica guardado (vitórias, derrotas e empates contra cada jogador)
//  - "Não perturbe": quem liga não recebe convites de duelo nem sussurros
//  - conta de convidado (v0.40): lê o chat, mas só fala (mapa, grupo,
//    sussurro) e troca depois de vincular a conta Google
// =============================================================

const { nameKey } = require('./names');

const MAX_FRIENDS = 100;
const MAX_PENDING = 30;
const PARTY_MAX = 4;
const INVITE_MS = 90e3;
// convites (grupo, troca e duelo; v0.51): até INVITE_BURST a cada INVITE_WINDOW por quem convida (antes dava para mandar
// uma rajada de janelas, ~20 por segundo)
const INVITE_BURST = 12, INVITE_WINDOW = 30e3;
const TRADE_RANGE = 3;
const REPORT_REASONS = ['ofensa', 'spam', 'trapaca', 'nome', 'outro'];

function createSocial(H) {
  const { db, fail, world, G } = H;
  const has = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const str = (...a) => H.str(...a);
  const now = () => Date.now();

  // ---------------- apoio ----------------
  // personagem pelo nome digitado (sem acento/maiúscula)
  function charByName(name) {
    if (typeof name !== 'string' || name.length > 40) fail(400, 'Nome inválido.');
    const c = db.characterByKey(nameKey(name));
    if (!c) fail(404, 'Não existe jogador com esse nome.');
    return c;
  }
  const blockedEither = (a, b) => db.isBlocked(a, b) || db.isBlocked(b, a);
  // pode mandar mais um convite (v0.51)? Um de cada tipo por vez para a mesma pessoa, enquanto o anterior espera a
  // resposta, e no máximo INVITE_BURST seguidos (pending: o convite que está com o outro, { from, at })
  function inviteOk(s, o, pending, what) {
    const t = now();
    if (pending && pending.from === s.accountId && t - pending.at < INVITE_MS) { world.sendTo(s, { t: 'err', text: o.char.name + ' ainda não respondeu ao seu ' + what + '.' }); return false; }
    const recent = (s.inviteTimes || []).filter((x) => t - x < INVITE_WINDOW);
    if (recent.length >= INVITE_BURST) { s.inviteTimes = recent; world.sendTo(s, { t: 'err', text: 'Muitos convites seguidos: espere um pouco.' }); return false; }
    recent.push(t);
    s.inviteTimes = recent;
    return true;
  }
  const onlineInfo = (id) => {
    const s = world.sessionOf(id);
    const m = s && world.mapInfo(s);
    return { online: !!s, map: m ? m.name : null };
  };

  // ---------------- comandos (HTTP) ----------------
  function register(Cmd) {
    Cmd['friend.request'] = (ctx, a) => {
      H.need(ctx);
      const me = ctx.account.id;
      const other = charByName(a.name);
      if (other.id === me) fail(400, 'Você não pode ser amigo de si mesmo.');
      if (blockedEither(me, other.id)) fail(409, 'Não é possível adicionar esse jogador.');
      const row = db.friendRow(me, other.id);
      if (row && row.status === 'accepted') fail(409, 'Vocês já são amigos.');
      if (row && row.a === me) fail(409, 'Pedido já enviado. Espere a resposta.');
      if (db.countFriends(me) >= MAX_FRIENDS) fail(409, 'Sua lista de amigos está cheia.');
      if (row) {
        // o outro já tinha pedido: aceitar direto
        db.acceptFriend(other.id, me);
        world.pushTo(other.id, { t: 'friend', kind: 'accepted', name: H.character(ctx).name });
        return { status: 'accepted', name: other.name };
      }
      const pending = db.friendsOf(me).filter((f) => f.status === 'pending' && !f.incoming).length;
      if (pending >= MAX_PENDING) fail(409, 'Muitos pedidos esperando resposta.');
      db.insertFriend(me, other.id, now());
      world.pushTo(other.id, { t: 'friend', kind: 'request', name: H.character(ctx).name });
      return { status: 'pending', name: other.name };
    };
    Cmd['friend.accept'] = (ctx, a) => {
      H.need(ctx);
      const me = ctx.account.id;
      const other = charByName(a.name);
      const row = db.friendRow(me, other.id);
      if (!row || row.status !== 'pending' || row.b !== me) fail(404, 'Não há pedido de amizade desse jogador.');
      if (db.countFriends(me) >= MAX_FRIENDS) fail(409, 'Sua lista de amigos está cheia.');
      db.acceptFriend(other.id, me);
      world.pushTo(other.id, { t: 'friend', kind: 'accepted', name: H.character(ctx).name });
      return { name: other.name };
    };
    Cmd['friend.remove'] = (ctx, a) => {
      const me = ctx.account.id;
      const other = charByName(a.name);
      const row = db.friendRow(me, other.id);
      if (!row) fail(404, 'Esse jogador não está na sua lista.');
      db.deleteFriend(me, other.id);
      return {};
    };
    Cmd['friend.list'] = (ctx) => {
      const me = ctx.account.id;
      const list = db.friendsOf(me).map((f) => Object.assign(f, f.status === 'accepted' ? onlineInfo(f.id) : { online: false, map: null }));
      for (const f of list) delete f.id;
      return { friends: list.filter((f) => f.status === 'accepted'), incoming: list.filter((f) => f.incoming), outgoing: list.filter((f) => f.status === 'pending' && !f.incoming) };
    };

    Cmd['block.add'] = (ctx, a) => {
      const me = ctx.account.id;
      const other = charByName(a.name);
      if (other.id === me) fail(400, 'Você não pode bloquear a si mesmo.');
      db.insertBlock(me, other.id, now());
      db.deleteFriend(me, other.id);
      world.setBlocked(me, new Set(db.blockedIds(me)));
      return { name: other.name };
    };
    Cmd['block.remove'] = (ctx, a) => {
      const me = ctx.account.id;
      const other = charByName(a.name);
      db.deleteBlock(me, other.id);
      world.setBlocked(me, new Set(db.blockedIds(me)));
      return {};
    };
    Cmd['block.list'] = (ctx) => ({ blocked: db.blocksOf(ctx.account.id).map((b) => ({ name: b.name })) });

    Cmd['report.player'] = (ctx, a) => {
      const me = ctx.account.id;
      const other = charByName(a.name);
      if (other.id === me) fail(400, 'Denúncia inválida.');
      if (!REPORT_REASONS.includes(a.reason)) fail(400, 'Motivo inválido.');
      if (db.recentReport(me, other.id, now() - 3600e3) > 0) fail(429, 'Você já denunciou esse jogador há pouco. A equipe vai analisar.');
      const note = a.note == null ? '' : str(a.note, 'Descrição', 300);
      const s = world.sessionOf(me);
      const chat = s ? world.recentChat(s, other.id) : [];
      const id = db.insertReport(me, other.id, a.reason, JSON.stringify({ note, chat, map: s ? world.mapInfo(s) : null }), now());
      if (H.moderation) H.moderation.notifyMods('Nova denúncia contra ' + other.name + ' (' + a.reason + ').');
      return { id };
    };

    // perfil público (o que qualquer jogador pode ver)
    Cmd['char.profile'] = (ctx, a) => {
      const c = charByName(a.name);
      const p = H.upgrade(db.loadPlayer(c.id));
      const r = db.ratingOf(c.id);
      const top = p && p.phase === 'playing'
        ? Object.values(p.monsters).sort((x, y) => y.level - x.level).slice(0, 3).map((m) => Object.assign({ name: m.name, family: m.family, parts: m.parts, element: m.element, size: m.size, colors: m.colors, level: m.level, traits: m.traits }, m.model ? { model: m.model } : null, m.tint ? { tint: m.tint } : null))
        : [];
      return {
        profile: {
          name: c.name, title: c.title, look: c.look, online: !!world.sessionOf(c.id),
          monsters: p && p.monsters ? Object.keys(p.monsters).length : 0, top,
          achievements: p && p.achievements ? Object.keys(p.achievements).length : 0,
          dex: p ? H.progress.dexTamedCount(p) : 0,
          pvp: r && r.wins + r.losses > 0 ? { rating: Math.round(r.rating), wins: r.wins, losses: r.losses } : null,
          friend: (() => { const row = db.friendRow(ctx.account.id, c.id); return row ? row.status : null; })(),
          blocked: db.isBlocked(ctx.account.id, c.id),
          // placar dos duelos de quem olha contra esse jogador
          duel: c.id === ctx.account.id ? null : db.duelRecord(ctx.account.id, c.id),
        },
      };
    };
    // "Não perturbe": sem convites de duelo nem sussurros (conferido no servidor, na hora de cada pedido)
    Cmd['social.dnd'] = (ctx, a) => {
      const p = H.need(ctx);
      if (typeof a.on !== 'boolean') fail(400, 'Opção inválida.');
      p.dnd = a.on;
      ctx.dirty = true;
      ctx.after = () => world.setDnd(ctx.account.id, a.on);
      return { dnd: p.dnd };
    };
    // "Ocultar meus monstros para outros jogadores" (v0.46): os monstros da equipe continuam seguindo o treinador na
    // tela do dono, mas o mundo não manda a fila aos outros (world.setFollowers, depois do comando)
    Cmd['social.hideTeam'] = (ctx, a) => {
      const p = H.need(ctx);
      if (typeof a.on !== 'boolean') fail(400, 'Opção inválida.');
      p.hideTeam = a.on;
      ctx.dirty = true;
      return { hideTeam: p.hideTeam };
    };
  }

  // =============================================================
  // tempo real (WebSocket)
  // =============================================================
  const parties = new Map();       // id -> { id, leader, members: [accountId] }
  const trades = new Map();        // id -> troca em andamento
  let seq = 1;
  const send = (s, msg) => world.sendTo(s, msg);
  const err = (s, text) => send(s, { t: 'err', text });
  const info = (s, text) => send(s, { t: 'info', text });
  // em luta, em troca ou assistindo a um duelo (o duelo é simulado na hora, mas a luta passa na tela de quem duela)
  const busy = (s) => s.status === 'fight' || !!s.tradeId || (s.duelUntil || 0) > now();

  // ---------------- sussurro ----------------
  function whisper(s, name, raw) {
    const text = world.cleanText(raw);
    if (!text) return;
    const o = world.sessionByName(name);
    if (!o || o === s) { err(s, (o ? 'Você não pode sussurrar para si mesmo.' : (name + ' não está online.'))); return; }
    if ((o.blocked && o.blocked.has(s.accountId)) || (s.blocked && s.blocked.has(o.accountId))) { err(s, 'Não foi possível enviar a mensagem.'); return; }
    if (o.dnd) { err(s, o.char.name + ' está em "Não perturbe" e não recebe sussurros agora.'); return; }
    if (!world.chatBudget(s)) return;
    const final = world.passSay(s, text);
    if (final == null) return;
    const at = now();
    send(o, { t: 'whisper', from: s.char.name, text: final, at });
    send(s, { t: 'whisper', to: o.char.name, text: final, at });
    o.lastWhisper = s.char.name;
  }

  // ---------------- grupo ----------------
  function partyView(p) {
    return {
      id: p.id, leader: (world.sessionOf(p.leader) || {}).char ? world.sessionOf(p.leader).char.name : '?',
      members: p.members.map((id) => { const o = world.sessionOf(id); const m = o && world.mapInfo(o); return { name: o ? o.char.name : '?', map: m ? m.name : null, channel: m ? m.channel : null, leader: id === p.leader }; }),
    };
  }
  function partySync(p) {
    const v = p ? partyView(p) : null;
    for (const id of p.members) { const o = world.sessionOf(id); if (o) send(o, { t: 'party', party: v }); }
  }
  function partyLeave(s, quiet) {
    const p = s.partyId && parties.get(s.partyId);
    s.partyId = null;
    if (!p) return;
    p.members = p.members.filter((id) => id !== s.accountId);
    if (!quiet) send(s, { t: 'party', party: null });
    world.rehome(s.accountId);      // dentro de um estabelecimento: volta para a cópia só dele
    if (p.members.length <= 1) {
      for (const id of p.members) { const o = world.sessionOf(id); if (o) { o.partyId = null; send(o, { t: 'party', party: null }); info(o, 'O grupo acabou.'); world.rehome(id); } }
      parties.delete(p.id);
      return;
    }
    if (p.leader === s.accountId) p.leader = p.members[0];
    partySync(p);
  }
  function partySay(s, raw) {
    const p = s.partyId && parties.get(s.partyId);
    if (!p) { err(s, 'Você não está em um grupo.'); return; }
    const text = world.cleanText(raw);
    if (!text || !world.chatBudget(s)) return;
    const final = world.passSay(s, text);
    if (final == null) return;
    const msg = { t: 'say', ch: 'party', name: s.char.name, text: final, at: now() };
    for (const id of p.members) { const o = world.sessionOf(id); if (o) send(o, msg); }
  }

  // ---------------- troca ----------------
  const emptyOffer = () => ({ monsters: [], gold: 0, crystals: 0, dna: 0, potions: {}, items: {} });
  function tradeOther(tr, id) { return tr.a === id ? tr.b : tr.a; }
  function tradeView(tr, me) {
    const other = tradeOther(tr, me);
    const os = world.sessionOf(other);
    return {
      id: tr.id, phase: tr.ready[tr.a] && tr.ready[tr.b] ? 'confirm' : 'offer',
      you: { offer: tr.shown[me], ready: tr.ready[me], confirm: tr.confirm[me] },
      them: { name: os ? os.char.name : '?', offer: tr.shown[other], ready: tr.ready[other], confirm: tr.confirm[other] },
    };
  }
  function tradeSync(tr) {
    for (const id of [tr.a, tr.b]) { const o = world.sessionOf(id); if (o) send(o, { t: 'trade', trade: tradeView(tr, id) }); }
  }
  function tradeCancel(tr, why) {
    if (!trades.has(tr.id)) return;
    trades.delete(tr.id);
    for (const id of [tr.a, tr.b]) {
      const o = world.sessionOf(id);
      if (o) { o.tradeId = null; send(o, { t: 'trade', trade: null, why: why || 'Troca cancelada.' }); }
    }
  }
  // trava das trocas (v0.46; G.tradeLevelMax em js/monster.js): ninguém entrega nem recebe monstro de 5 ou mais níveis
  // acima do seu maior monstro docilizado com poção. Devolvem o motivo da recusa (ou null)
  const caughtTxt = (top) => (top ? 'do nível ' + top : 'nenhum ainda');
  function levelGive(p, m) {
    const max = H.G.tradeLevelMax(p);
    return m.level > max ? m.name + ' (nível ' + m.level + ') não pode ser entregue: você só troca monstros até o nível ' + max + ', ' + (H.G.TRADE_LEVEL_GAP - 1) + ' acima do seu maior monstro docilizado com poção (' + caughtTxt(H.G.caughtTop(p)) + ').' : null;
  }
  function levelTake(p, name, m) {
    const max = H.G.tradeLevelMax(p);
    return m.level > max ? m.name + ' (nível ' + m.level + ') está acima do que ' + name + ' pode receber: até o nível ' + max + ' (' + (H.G.TRADE_LEVEL_GAP - 1) + ' acima do maior monstro que ' + name + ' docilizou com poção).' : null;
  }
  // confere uma oferta contra o progresso atual do jogador; devolve a oferta "limpa" e o que o outro vê
  function checkOffer(p, a) {
    const off = emptyOffer();
    const ids = Array.isArray(a.monsters) ? a.monsters : [];
    if (ids.length > 6 || new Set(ids).size !== ids.length) fail(400, 'Até 6 monstros por troca.');
    for (const id of ids) {
      const m = H.own(p, id);
      if (m.origin && m.origin.type === 'global') fail(409, m.name + ' é único: não pode ser trocado.');
      // (v0.47.1) os monstros perfeitos da conta de teste do administrador não vão para os jogadores
      if (m.admin) fail(409, m.name + ' é da conta de teste da administração: não pode ser trocado.');
      // (v0.51) presente da equipe (painel da moderação): preso à conta
      if (m.gift) fail(409, m.name + ' foi um presente da equipe e é preso à conta: não pode ser trocado.');
      off.monsters.push(id);
    }
    if (Object.keys(p.monsters).length - ids.length < 1) fail(409, 'Você precisa ficar com pelo menos 1 monstro.');
    for (const id of ids) { const why = levelGive(p, p.monsters[id]); if (why) fail(409, why); }
    const gold = a.gold == null ? 0 : a.gold;
    if (!Number.isInteger(gold) || gold < 0 || gold > 10000000) fail(400, 'Ouro inválido.');
    if (gold > p.gold) fail(409, 'Você não tem esse ouro.');
    off.gold = gold;
    // cristais e DNA também podem ser trocados (cristais pagam a taxa do mercado, como no Mercado de Jogadores)
    const crystals = a.crystals == null ? 0 : a.crystals;
    if (!Number.isInteger(crystals) || crystals < 0 || crystals > 1000000) fail(400, 'Cristais inválidos.');
    if (crystals > p.crystals) fail(409, 'Você não tem esses cristais.');
    if (crystals > 0) {
      const req = (H.C().world.market || {}).requires || null;
      if (req && !H.story.test(p, req)) fail(409, 'Trocar cristais só depois do prólogo (Primeiros passos).');
    }
    off.crystals = crystals;
    const dna = a.dna == null ? 0 : a.dna;
    if (!Number.isInteger(dna) || dna < 0 || dna > 10000000) fail(400, 'DNA inválido.');
    if (dna > p.dna) fail(409, 'Você não tem esse DNA.');
    off.dna = dna;
    for (const [k, list] of [['potions', a.potions], ['items', a.items]]) {
      if (list == null) continue;
      if (typeof list !== 'object' || Array.isArray(list) || Object.keys(list).length > 20) fail(400, 'Oferta inválida.');
      for (const [id, n] of Object.entries(list)) {
        if (!Number.isInteger(n) || n < 1 || n > 9999) fail(400, 'Quantidade inválida.');
        if (k === 'potions') { if (!has(H.G.POTIONS, id) || !(p.potions[id] >= n)) fail(409, 'Você não tem essas poções.'); if (H.G.POTIONS[id].bound) fail(409, H.G.POTIONS[id].name + ' é presa à conta: não se troca.'); }
        else {
          const def = H.progress.itemDef(id);
          if (!def || def.kind === 'quest' || def.bound) fail(400, 'Esse item não pode ser trocado.');
          if (H.progress.count(p, id) < n) fail(409, 'Você não tem esses itens.');
        }
        off[k][id] = n;
      }
    }
    const shown = { monsters: off.monsters.map((id) => H.clone(p.monsters[id])), gold: off.gold, crystals: off.crystals, dna: off.dna, fee: H.G.marketFee(off.crystals), potions: off.potions, items: Object.fromEntries(Object.entries(off.items).map(([id, n]) => [id, { qty: n, name: H.progress.itemName(id) }])) };
    return { off, shown, print: off.monsters.map((id) => monsterPrint(p.monsters[id])).join('|') };
  }
  // a impressão de um monstro oferecido (v0.51): na hora da troca ele tem de ser o mesmo que o outro conferiu (antes dava
  // para pintar, renomear ou mudar no Laboratório depois da confirmação do outro). Só a vida e o nocaute mudam sozinhos
  const monsterPrint = (m) => JSON.stringify(Object.assign({}, m, { hpFrac: undefined, ko: undefined }));
  function removeMonster(p, id) {
    delete p.monsters[id];
    p.team = p.team.filter((x) => x !== id);
    p.reserve = p.reserve.filter((x) => x !== id);
    for (const k of Object.keys(p.bonds)) if (k.split('|').includes(id)) delete p.bonds[k];
    if (!p.team.length && p.reserve.length) p.team.push(p.reserve.shift());
  }
  // os dois confirmaram: tudo numa transação, conferindo de novo
  function tradeExecute(tr) {
    let states;
    try {
      states = db.tx(() => {
        const pa = H.upgrade(db.loadPlayer(tr.a)), pb = H.upgrade(db.loadPlayer(tr.b));
        if (!pa || !pb || pa.phase !== 'playing' || pb.phase !== 'playing') fail(409, 'Troca cancelada.');
        const ca = checkOffer(pa, tr.offer[tr.a]), cb = checkOffer(pb, tr.offer[tr.b]);
        // (v0.51) os monstros têm de ser os que o outro conferiu: mudou algum, os dois conferem de novo (nada é gravado)
        const changed = [[tr.a, ca], [tr.b, cb]].filter(([id, c]) => c.print !== (tr.print[id] || ''));
        if (changed.length) throw Object.assign(new Error('a oferta mudou'), { tradeChanged: changed });
        const oa = ca.off, ob = cb.off;
        const nameA = (db.characterByAccount(tr.a) || {}).name || '?', nameB = (db.characterByAccount(tr.b) || {}).name || '?';
        // (v0.46) quem recebe: nada 5 ou mais níveis acima do maior monstro que ele docilizou (antes de mexer em nada)
        for (const [from, to, off, toName] of [[pa, pb, oa, nameB], [pb, pa, ob, nameA]]) {
          for (const id of off.monsters) { const why = levelTake(to, toName, from.monsters[id]); if (why) fail(409, why); }
        }
        const move = (from, to, off, toName, fromName) => {
          for (const id of off.monsters) {
            const m = from.monsters[id];
            removeMonster(from, id);
            delete m.caught;   // (v0.46) quem recebe não o docilizou
            if (to.monsters[m.id]) m.id = H.newId('m');
            H.addMonster(to, m);
            H.progress.seen(to, m);
          }
          from.gold -= off.gold; to.gold += off.gold;
          from.dna -= off.dna; to.dna += off.dna;
          if (off.crystals > 0) {
            H.progress.spendCrystals(from, off.crystals, 'troca com ' + toName);
            H.progress.gainCrystals(to, off.crystals - H.G.marketFee(off.crystals), 'troca com ' + fromName, 'transfer');
          }
          for (const [id, n] of Object.entries(off.potions)) { from.potions[id] -= n; to.potions[id] = (to.potions[id] || 0) + n; }
          for (const [id, n] of Object.entries(off.items)) { H.progress.takeItem(from, id, n); H.progress.addItem(to, id, n); }
        };
        move(pa, pb, oa, nameB, nameA);
        move(pb, pa, ob, nameA, nameB);
        pa.stats.trades++; pb.stats.trades++;
        // missões de juntar itens e conquistas (como depois de qualquer comando)
        const notesA = [], notesB = [];
        H.story.event(pa, { type: 'items' }, notesA, null);
        H.story.event(pb, { type: 'items' }, notesB, null);
        notesA.push(...H.progress.check(pa));
        notesB.push(...H.progress.check(pb));
        db.savePlayer(tr.a, pa, now());
        db.savePlayer(tr.b, pb, now());
        db.insertTrade(tr.a, tr.b, { a: oa, b: ob }, now());
        return { [tr.a]: { state: pa, notes: notesA }, [tr.b]: { state: pb, notes: notesB } };
      });
    } catch (e) {
      if (e.tradeChanged) {
        for (const [id, c] of e.tradeChanged) { tr.offer[id] = c.off; tr.shown[id] = c.shown; tr.print[id] = c.print; }
        for (const id of [tr.a, tr.b]) { tr.ready[id] = false; tr.confirm[id] = false; }
        tradeSync(tr);
        const who = e.tradeChanged.map(([id]) => (db.characterByAccount(id) || {}).name || '?').join(' e ');
        for (const id of [tr.a, tr.b]) { const o = world.sessionOf(id); if (o) info(o, 'Um monstro oferecido por ' + who + ' mudou depois da conferência: confiram a troca de novo.'); }
        return;
      }
      tradeCancel(tr, e.status ? e.message : 'Troca cancelada por um erro.');
      if (!e.status) console.error('[troca]', e);
      return;
    }
    trades.delete(tr.id);
    for (const id of [tr.a, tr.b]) {
      const o = world.sessionOf(id);
      if (o) { o.tradeId = null; send(o, { t: 'trade.done', state: states[id].state, notes: states[id].notes }); }
      world.refreshVisibility(id, states[id].state);
    }
  }

  // ---------------- duelo amistoso ----------------
  // o placar entre dois jogadores fica no banco (tabela duels: db.duelRecord/addDuel), fora do progresso que vai ao aparelho
  // equipe do duelo: a equipe ativa, de vida cheia (o duelo não mexe na vida dos monstros)
  const duelTeam = (p) => p.team.slice(0, H.MAX_TEAM).map((id) => Object.assign(H.clone(p.monsters[id]), { hpFrac: 1, ko: false }));
  // teto das lutas nos dois sentidos (LEVEL_CAP): cada lado só enfrenta até 10 níveis acima do seu monstro mais fraco
  function duelCapIssue(pMe, pOther, otherName) {
    const A = duelTeam(pMe), B = duelTeam(pOther);
    let i = G.levelCapIssue(A, B);
    if (i) return 'A equipe de ' + otherName + ' é forte demais para a sua: tem um monstro de nível ' + i.max + ' e o seu mais fraco tem nível ' + i.min + ' (cada monstro enfrenta até ' + G.LEVEL_CAP + ' níveis acima dele).';
    i = G.levelCapIssue(B, A);
    if (i) return 'A sua equipe é forte demais para a de ' + otherName + ': o seu monstro mais forte tem nível ' + i.max + ' e o mais fraco de ' + otherName + ', nível ' + i.min + ' (cada monstro enfrenta até ' + G.LEVEL_CAP + ' níveis acima dele).';
    return null;
  }
  function duel(sa, sb) {
    const map = H.C().maps[sa.inst.mapId];
    let res;
    try {
      res = db.tx(() => {
        const pa = H.upgrade(db.loadPlayer(sa.accountId)), pb = H.upgrade(db.loadPlayer(sb.accountId));
        if (!pa || !pb || pa.phase !== 'playing' || pb.phase !== 'playing') fail(409, 'Duelo cancelado.');
        const cap = duelCapIssue(pa, pb, sb.char.name);
        if (cap) fail(409, cap);
        const A = duelTeam(pa), B = duelTeam(pb);
        const arena = H.arenaLayout(map.arena);
        const setup = H.clone({
          teamA: A, teamB: B, biome: arena ? arena.biome : map.biome, mode: 'duel', seed: H.newSeed(),
          bonds: Object.assign({}, H.battleBonds(pa, pa.team.slice(0, 3)), H.battleBonds(pb, pb.team.slice(0, 3))),
          trainerName: sb.char.name, arena, arenaSeed: arena ? arena.bgSeed : undefined,
          auras: H.auraMap([[pa, A.map((m) => m.id)], [pb, B.map((m) => m.id)]]),
        });
        const b = H.simulate(setup);
        pa.stats.duels++; pb.stats.duels++;
        // placar entre os dois (sem XP e sem mexer na vida dos monstros: só o placar e a estatística mudam)
        db.addDuel(sa.accountId, sb.accountId, b.winner === 0 ? sa.accountId : b.winner === 1 ? sb.accountId : null, now());
        const recA = db.duelRecord(sa.accountId, sb.accountId), recB = db.duelRecord(sb.accountId, sa.accountId);
        db.savePlayer(sa.accountId, pa, now());
        db.savePlayer(sb.accountId, pb, now());
        return { setup, result: H.outcome(b), recA, recB, winner: b.winner, secs: b.fightTime };
      });
    } catch (e) {
      err(sa, e.status ? e.message : 'Duelo cancelado.'); err(sb, e.status ? e.message : 'Duelo cancelado.');
      if (!e.status) console.error('[duelo]', e);
      return;
    }
    const battle = { id: 'd' + (seq++), setup: res.setup };
    // tempo da luta na tela de quem duela: até lá nenhum dos dois duela nem troca de novo (e o chat não vira uma
    // enxurrada de vitórias); a vitória vai para o chat de todos só no fim, sem estragar a surpresa
    const watch = typeof H.duelWatchMs === 'number' ? H.duelWatchMs : (Math.min(180, Math.max(10, res.secs || 0)) + 6) * 1000;
    sa.duelUntil = sb.duelUntil = now() + watch;
    send(sa, { t: 'duel', battle, result: res.result, side: 0, opponent: { name: sb.char.name, look: sb.char.look }, record: res.recA });
    send(sb, { t: 'duel', battle, result: res.result, side: 1, opponent: { name: sa.char.name, look: sa.char.look }, record: res.recB });
    // vitória: aparece no chat de todo mundo (menos de quem bloqueou um dos dois)
    if (res.winner === 0 || res.winner === 1) {
      const [win, lose, rec] = res.winner === 0 ? [sa.char.name, sb.char.name, res.recA] : [sb.char.name, sa.char.name, res.recB];
      const text = win + ' venceu ' + lose + ' num duelo! Placar entre os dois: ' + rec.w + ' a ' + rec.l + (rec.d ? ' (' + rec.d + (rec.d > 1 ? ' empates)' : ' empate)') : '') + '.';
      const t = setTimeout(() => world.news(text, [sa.accountId, sb.accountId]), watch);
      if (t.unref) t.unref();
    }
  }

  // ---------------- conta de convidado (v0.40) ----------------
  // lê o chat, mas só fala (mapa, grupo e sussurro) e troca depois de vincular a conta Google; o aparelho recebe o
  // aviso com need: 'link' e oferece o vínculo
  const guest = (s) => !!(s && s.account && s.account.guest);
  const needLink = (s, what) => send(s, { t: 'err', text: 'Vincule sua conta Google para ' + what + '.', need: 'link' });

  // ---------------- mensagens ----------------
  function attach() {
    // toda fala de jogador passa por aqui (world.passSay: chat do mapa, do Mundo, do grupo e sussurro)
    world.onSay((s) => {
      if (!guest(s)) return undefined;
      needLink(s, 'conversar');
      return false;
    });
    world.handle('whisper', (s, a) => { if (typeof a.to === 'string') whisper(s, a.to, a.text); });
    world.handle('party.say', (s, a) => partySay(s, a.text));
    world.handle('party.invite', (s, a) => {
      const o = typeof a.name === 'string' ? world.sessionByName(a.name) : null;
      if (!o || o === s) { err(s, 'Esse jogador não está online.'); return; }
      if (o.partyId) { err(s, o.char.name + ' já está em um grupo.'); return; }
      if ((o.blocked && o.blocked.has(s.accountId)) || (s.blocked && s.blocked.has(o.accountId))) { err(s, 'Não foi possível convidar.'); return; }
      // (v0.51) "Não perturbe" vale também para o convite de grupo (que chega de qualquer mapa)
      if (o.dnd) { err(s, o.char.name + ' está em "Não perturbe" e não recebe convites agora.'); return; }
      const p = s.partyId && parties.get(s.partyId);
      if (p && p.members.length >= PARTY_MAX) { err(s, 'O grupo está cheio (máximo ' + PARTY_MAX + ').'); return; }
      if (!inviteOk(s, o, o.partyInvite, 'convite de grupo')) return;
      // o convite é para o grupo de quem convidou; sem grupo ainda, ele nasce quando alguém aceitar
      o.partyInvite = { from: s.accountId, at: now() };
      send(o, { t: 'party.invite', from: s.char.name });
      info(s, 'Convite enviado para ' + o.char.name + '.');
    });
    world.handle('party.accept', (s) => {
      const inv = s.partyInvite;
      s.partyInvite = null;
      const from = inv && now() - inv.at < INVITE_MS ? world.sessionOf(inv.from) : null;
      if (!from) { err(s, 'O convite expirou.'); return; }
      // entra no grupo em que quem convidou está agora (se saiu do grupo, não leva ninguém para lá)
      let p = from.partyId ? parties.get(from.partyId) : null;
      if (p && p.members.includes(s.accountId)) return;
      if (p && p.members.length >= PARTY_MAX) { err(s, 'O grupo está cheio.'); return; }
      if (s.partyId) partyLeave(s, true);
      if (!p) {
        p = { id: 'g' + (seq++), leader: from.accountId, members: [from.accountId] };
        parties.set(p.id, p);
        from.partyId = p.id;
      }
      p.members.push(s.accountId);
      s.partyId = p.id;
      partySync(p);
      // quem está num estabelecimento passa para a cópia do grupo (e passa a ver os outros)
      world.rehome(from.accountId);
      world.rehome(s.accountId);
    });
    world.handle('party.decline', (s) => {
      const inv = s.partyInvite;
      s.partyInvite = null;
      const o = inv && world.sessionOf(inv.from);
      if (o) info(o, s.char.name + ' recusou o convite.');
    });
    world.handle('party.leave', (s) => partyLeave(s));
    world.handle('party.kick', (s, a) => {
      const p = s.partyId && parties.get(s.partyId);
      if (!p || p.leader !== s.accountId) { err(s, 'Só o líder pode tirar alguém do grupo.'); return; }
      const o = typeof a.name === 'string' ? world.sessionByName(a.name) : null;
      if (!o || o.partyId !== p.id || o === s) return;
      partyLeave(o);
      info(o, 'Você saiu do grupo.');
    });

    world.handle('trade.request', (s, a) => {
      if (guest(s)) { needLink(s, 'trocar'); return; }
      const o = world.sessionByEntity(s, a.id);
      if (!o || o === s) { err(s, 'Esse jogador não está aqui.'); return; }
      if (guest(o)) { err(s, o.char.name + ' ainda joga como convidado e só pode trocar depois de vincular a conta Google.'); return; }
      if (world.distance(s, o) > TRADE_RANGE) { err(s, 'Chegue mais perto para trocar.'); return; }
      if (busy(s) || busy(o)) { err(s, 'Não dá para trocar agora.'); return; }
      if ((o.blocked && o.blocked.has(s.accountId)) || (s.blocked && s.blocked.has(o.accountId))) { err(s, 'Não foi possível pedir a troca.'); return; }
      if (!inviteOk(s, o, o.tradeInvite, 'pedido de troca')) return;
      o.tradeInvite = { from: s.accountId, at: now() };
      send(o, { t: 'trade.request', from: s.char.name });
      info(s, 'Pedido de troca enviado.');
    });
    world.handle('trade.accept', (s) => {
      const inv = s.tradeInvite;
      s.tradeInvite = null;
      if (guest(s)) { needLink(s, 'trocar'); return; }
      const o = inv && now() - inv.at < INVITE_MS && world.sessionOf(inv.from);
      if (!o) { err(s, 'O pedido de troca expirou.'); return; }
      if (guest(o)) { err(s, o.char.name + ' ainda joga como convidado e só pode trocar depois de vincular a conta Google.'); return; }
      if (world.distance(s, o) > TRADE_RANGE + 1) { err(s, 'Vocês se afastaram.'); return; }
      if (busy(s) || busy(o)) { err(s, 'Não dá para trocar agora.'); return; }
      const tr = { id: 't' + (seq++), a: o.accountId, b: s.accountId, offer: {}, shown: {}, print: {}, ready: {}, confirm: {}, created: now() };
      for (const id of [tr.a, tr.b]) { tr.offer[id] = emptyOffer(); tr.shown[id] = { monsters: [], gold: 0, crystals: 0, dna: 0, fee: 0, potions: {}, items: {} }; tr.print[id] = ''; tr.ready[id] = false; tr.confirm[id] = false; }
      trades.set(tr.id, tr);
      s.tradeId = tr.id; o.tradeId = tr.id;
      tradeSync(tr);
    });
    world.handle('trade.decline', (s) => {
      const inv = s.tradeInvite;
      s.tradeInvite = null;
      const o = inv && world.sessionOf(inv.from);
      if (o) info(o, s.char.name + ' recusou a troca.');
    });
    const myTrade = (s) => { const tr = s.tradeId && trades.get(s.tradeId); if (!tr) err(s, 'Nenhuma troca em andamento.'); return tr; };
    world.handle('trade.offer', (s, a) => {
      const tr = myTrade(s);
      if (!tr) return;
      let r;
      try {
        r = checkOffer(H.upgrade(db.loadPlayer(s.accountId)), a);
        // (v0.46) e se o outro pode receber cada monstro (a troca confere de novo na hora)
        const otherId = tradeOther(tr, s.accountId), o = world.sessionOf(otherId);
        const po = r.off.monsters.length ? H.upgrade(db.loadPlayer(otherId)) : null;
        if (po) for (const m of r.shown.monsters) { const why = levelTake(po, o ? o.char.name : 'o outro jogador', m); if (why) fail(409, why); }
      } catch (e) { err(s, e.status ? e.message : 'Oferta inválida.'); return; }
      tr.offer[s.accountId] = r.off;
      tr.shown[s.accountId] = r.shown;
      tr.print[s.accountId] = r.print;
      for (const id of [tr.a, tr.b]) { tr.ready[id] = false; tr.confirm[id] = false; }   // mudou a oferta: todos conferem de novo
      tradeSync(tr);
    });
    world.handle('trade.ready', (s) => {
      const tr = myTrade(s);
      if (!tr) return;
      tr.ready[s.accountId] = true;
      tradeSync(tr);
    });
    world.handle('trade.confirm', (s) => {
      const tr = myTrade(s);
      if (!tr) return;
      if (!tr.ready[tr.a] || !tr.ready[tr.b]) { err(s, 'Os dois precisam marcar "pronto" antes.'); return; }
      tr.confirm[s.accountId] = true;
      if (tr.confirm[tr.a] && tr.confirm[tr.b]) tradeExecute(tr);
      else tradeSync(tr);
    });
    world.handle('trade.cancel', (s) => { const tr = s.tradeId && trades.get(s.tradeId); if (tr) tradeCancel(tr, s.char.name + ' cancelou a troca.'); });

    // convite de duelo: qualquer jogador no mesmo mapa (não precisa chegar perto)
    world.handle('duel.invite', (s, a) => {
      const o = world.sessionByEntity(s, a.id);
      if (!o || o === s) { err(s, 'Esse jogador não está neste mapa.'); return; }
      if ((o.blocked && o.blocked.has(s.accountId)) || (s.blocked && s.blocked.has(o.accountId))) { err(s, 'Não foi possível desafiar.'); return; }
      if (o.dnd) { err(s, o.char.name + ' está em "Não perturbe" e não recebe convites de duelo agora.'); return; }
      if (busy(s) || busy(o)) { err(s, 'Não dá para duelar agora.'); return; }
      let pMe, pOther;
      try { pMe = H.upgrade(db.loadPlayer(s.accountId)); pOther = H.upgrade(db.loadPlayer(o.accountId)); } catch (e) { err(s, 'Não foi possível desafiar.'); return; }
      if (!pMe || !pOther || pMe.phase !== 'playing' || pOther.phase !== 'playing') { err(s, 'Não foi possível desafiar.'); return; }
      const cap = duelCapIssue(pMe, pOther, o.char.name);
      if (cap) { err(s, cap); return; }
      if (!inviteOk(s, o, o.duelInvite, 'desafio')) return;
      o.duelInvite = { from: s.accountId, at: now() };
      send(o, { t: 'duel.invite', from: s.char.name, record: db.duelRecord(o.accountId, s.accountId) });
      info(s, 'Desafio enviado para ' + o.char.name + '.');
    });
    world.handle('duel.accept', (s) => {
      const inv = s.duelInvite;
      s.duelInvite = null;
      const o = inv && now() - inv.at < INVITE_MS && world.sessionOf(inv.from);
      if (!o) { err(s, 'O desafio expirou.'); return; }
      if (o.inst !== s.inst) { err(s, o.char.name + ' saiu deste mapa: o desafio acabou.'); return; }
      if (busy(s) || busy(o)) { err(s, 'Não dá para duelar agora.'); return; }
      duel(o, s);
    });
    world.handle('duel.decline', (s) => {
      const inv = s.duelInvite;
      s.duelInvite = null;
      const o = inv && world.sessionOf(inv.from);
      if (o) info(o, s.char.name + ' recusou o duelo.');
    });

    // comandos de chat: /w nome texto · /r texto · /g texto · /m texto (o Mundo, v0.50) · /ajuda
    world.onCommand((s, text) => {
      const m = text.match(/^\/(\S+)\s*(.*)$/);
      if (!m) return false;
      const cmd = m[1].toLowerCase(), rest = m[2];
      if (cmd === 'w' || cmd === 's' || cmd === 'sussurro') {
        // nomes podem ter espaço: tenta "Ana", "Ana Clara"... entre quem está online
        const words = rest.split(' ');
        for (let n = Math.min(3, words.length - 1); n >= 1; n--) {
          const name = words.slice(0, n).join(' ');
          if (world.sessionByName(name)) { whisper(s, name, words.slice(n).join(' ')); return true; }
        }
        err(s, 'Use /w nome mensagem (o jogador precisa estar online).');
        return true;
      }
      if (cmd === 'r') { if (s.lastWhisper) whisper(s, s.lastWhisper, rest); else err(s, 'Ninguém sussurrou para você ainda.'); return true; }
      if (cmd === 'g' || cmd === 'grupo') { partySay(s, rest); return true; }
      if (cmd === 'm' || cmd === 'mundo') { world.say(s, rest, 'world'); return true; }
      if (cmd === 'ajuda' || cmd === 'help') {
        info(s, '/w nome mensagem: sussurro · /r mensagem: responder · /g mensagem: chat do grupo · /m mensagem: o Mundo (todos os jogadores)' + (H.moderation && H.moderation.isStaffId(s.accountId) ? ' · /mod: comandos de moderação' : ''));
        return true;
      }
      return false;
    });

    world.onEnter((s) => {
      const p = s.partyId && parties.get(s.partyId);
      if (p) partySync(p);
      const tr = s.tradeId && trades.get(s.tradeId);
      if (tr) tradeCancel(tr, 'Troca cancelada: alguém mudou de mapa.');
    });
    world.onEnd((s) => {
      const tr = s.tradeId && trades.get(s.tradeId);
      if (tr) tradeCancel(tr, 'Troca cancelada: ' + s.char.name + ' saiu.');
      partyLeave(s, true);
    });
  }

  // o líder de um grupo (a Ilha dos Desafios: só ele começa as lutas)
  const leaderOf = (partyId) => { const p = partyId && parties.get(partyId); return p ? p.leader : null; };
  return { register, attach, removeMonster, leaderOf, READ_ONLY: ['friend.list', 'block.list', 'char.profile'], _debug: { parties, trades } };
}

module.exports = { createSocial, REPORT_REASONS };
