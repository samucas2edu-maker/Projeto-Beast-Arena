'use strict';
// =============================================================
// Eventos (v0.31) — tudo decidido aqui (calendário e prêmios em conteudo/eventos.json; espécies e o
// mini game em js/data/events.js, o mesmo arquivo do aparelho).
//  - calendário: cada evento começa em "start", dura "days" e volta a cada "every" dias; cada edição
//    tem a sua trilha (pontos, prêmios pegos e premium recomeçam)
//  - Festival da Pesca: a Minhoca Dourada cai na coleta de pesca (onGather, chamado na transação da
//    coleta em server/jobs.js), com mais chance nos recursos mais raros. Com ela, o mini game: o
//    servidor gasta a minhoca e sorteia a fisgada (peixe, tamanho, tesouro e a semente); o aparelho
//    joga e manda só os toques; o servidor joga de novo (fishGameRun), confere que não terminou antes
//    do tempo do jogo e entrega os pontos (e o prêmio do tesouro). Nada do resultado vem do aparelho.
//  - prêmios no formato de sempre (progress.applyRewards); premium só pela compra conferida
//    (pacote com "eventPass" em conteudo/loja.json, server/payments.js)
//  - Caçada aos Soberanos (v0.35): depois de vencer A Verdade pela primeira vez, a lista também traz a
//    caçada, sem data (sempre ativa), com o chefe de hoje (o mesmo para todos; server/bosses.js)
// =============================================================

const DAY = 86400e3;
const WORM = 'minhoca_dourada';
// prêmio do baú do tesouro (o servidor sorteia, com o gerador dele: H.rand)
const TREASURE = [
  [45, (rand) => ({ gold: 80 + Math.floor(rand() * 121) })],
  [30, () => ({ items: { [WORM]: 1 } })],
  [15, () => ({ crystals: 3 })],
  [10, () => ({ dna: 40 })],
];

function createEvents(H) {
  const { G, fail } = H;
  const has = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const defs = () => H.C().events || {};
  const progress = () => H.progress;

  // ---------------- calendário ----------------
  // edição de agora: { n, start, end } (n começa em 1) ou null fora da data
  function edition(ev, t = Date.now()) {
    if (!ev || !Number.isFinite(ev.startAt) || t < ev.startAt) return null;
    const len = ev.days * DAY;
    if (!ev.every) return t < ev.startAt + len ? { n: 1, start: ev.startAt, end: ev.startAt + len } : null;
    const k = Math.floor((t - ev.startAt) / (ev.every * DAY));
    const start = ev.startAt + k * ev.every * DAY;
    return t < start + len ? { n: k + 1, start, end: start + len } : null;
  }
  // quando começa a próxima edição (null: não volta)
  function nextStart(ev, t = Date.now()) {
    if (t < ev.startAt) return ev.startAt;
    if (!ev.every) return null;
    return ev.startAt + (Math.floor((t - ev.startAt) / (ev.every * DAY)) + 1) * ev.every * DAY;
  }
  const evOf = (id) => (typeof id === 'string' && has(defs(), id) ? defs()[id] : fail(404, 'Evento desconhecido.'));
  // a parte do jogador no evento (recomeça a cada edição)
  function sync(p, ev, t = Date.now()) {
    const ed = edition(ev, t);
    if (!ed) return null;
    if (!p.events || typeof p.events !== 'object' || Array.isArray(p.events)) p.events = {};
    const e = p.events[ev.id];
    if (!e || e.n !== ed.n || !e.claimed) p.events[ev.id] = { n: ed.n, pts: 0, premium: false, claimed: { free: [], premium: [] }, fish: null };
    return ed;
  }
  function needActive(p, id) {
    const ev = evOf(id);
    const ed = sync(p, ev);
    if (!ed) fail(409, ev.name + ' não está acontecendo agora.');
    return { ev, ed, e: p.events[ev.id] };
  }
  const tierOf = (ev, pts) => Math.min(Math.floor(pts / ev.pointsPerTier), ev.tiers.length);
  function claimable(ev, e) {
    const out = [];
    for (let i = 0; i < tierOf(ev, e.pts); i++) {
      for (const track of ['free', 'premium']) {
        if (!ev.tiers[i][track] || e.claimed[track].includes(i)) continue;
        if (track === 'premium' && !e.premium) continue;
        out.push([i, track]);
      }
    }
    return out;
  }
  function addPoints(ev, e, n) {
    const before = e.pts;
    e.pts = Math.min(ev.tiers.length * ev.pointsPerTier, e.pts + Math.max(0, n | 0));
    return e.pts - before;
  }
  const worms = (p) => progress().count(p, WORM);

  // ---------------- o que a tela recebe ----------------
  function summary(p, ev, ed) {
    const e = p.events[ev.id];
    return {
      id: ev.id, name: ev.name, kind: ev.kind, desc: ev.desc, active: true, start: ed.start, end: ed.end, edition: ed.n,
      pts: e.pts, perTier: ev.pointsPerTier, tier: tierOf(ev, e.pts), tiers: ev.tiers.length, premium: e.premium, claimable: claimable(ev, e).length,
      worms: ev.kind === 'pesca' ? worms(p) : undefined,
    };
  }
  function view(p, ev, ed) {
    const e = p.events[ev.id];
    const lv = G.jobLevel(p, 'fisher');
    return Object.assign(summary(p, ev, ed), {
      tiersList: ev.tiers.map((t) => ({ free: t.free || null, premium: t.premium || null })), claimed: e.claimed, product: ev.product,
      worm: ev.worm, fishLv: lv, bar: G.fishBarSize(lv), log: p.fishLog || {}, open: e.fish ? sessionOut(e.fish) : null,
    });
  }
  const sessionOut = (s) => ({ id: s.id, seed: s.seed, fish: s.fish, frac: s.frac, treasure: s.treasure, lv: s.lv, t0: s.t0 });
  function rollTreasure() {
    let x = H.rand() * TREASURE.reduce((a, [w]) => a + w, 0);
    for (const [w, f] of TREASURE) { x -= w; if (x < 0) return f(H.rand); }
    return TREASURE[0][1](H.rand);
  }

  // ---------------- ganchos ----------------
  // coleta de pesca terminada (dentro da transação da coleta): a minhoca do festival, pela raridade do recurso
  function onGather(p, node) {
    if (!node || node.job !== 'fisher') return null;
    for (const ev of Object.values(defs())) {
      if (ev.kind !== 'pesca' || !ev.worm || !sync(p, ev)) continue;
      if (H.rand() < (ev.worm[node.rar] || 0)) {
        progress().addItem(p, WORM, 1);
        return { item: WORM, n: 1, event: ev.id, name: ev.name };
      }
    }
    return null;
  }
  // premium liberado pela compra (server/payments.js); fora da data não libera (a compra vira cristais)
  function unlockPremium(p, id) {
    const ev = has(defs(), id) ? defs()[id] : null;
    if (!ev || !sync(p, ev)) return false;
    const e = p.events[id];
    if (e.premium) return false;
    e.premium = true;
    return true;
  }
  function premiumOn(p, id) {
    const ev = has(defs(), id) ? defs()[id] : null;
    const ed = ev && edition(ev);
    return !!(ed && p.events && p.events[id] && p.events[id].n === ed.n && p.events[id].premium);
  }
  const isActive = (id) => !!(has(defs(), id) && edition(defs()[id]));
  const editionNow = (id) => { const ed = has(defs(), id) ? edition(defs()[id]) : null; return ed ? ed.n : 0; };

  // ---------------- comandos ----------------
  function register(Cmd) {
    // os eventos de agora (e os que começam nos próximos 30 dias)
    Cmd['events.list'] = (ctx) => {
      const p = H.need(ctx);
      const out = [];
      const t = Date.now();
      for (const ev of Object.values(defs())) {
        const ed = sync(p, ev, t);
        if (ed) { out.push(summary(p, ev, ed)); continue; }
        const nx = nextStart(ev, t);
        if (nx && nx - t < 30 * DAY) out.push({ id: ev.id, name: ev.name, kind: ev.kind, desc: ev.desc, active: false, start: nx, end: nx + ev.days * DAY });
      }
      // Caçada aos Soberanos: sempre na lista (primeira), para quem já venceu A Verdade
      const hunt = H.bosses ? H.bosses.huntView(p, H.world.presence(ctx.account.id)) : null;
      if (hunt) {
        out.unshift({ id: 'cacada', name: 'Caçada aos Soberanos', kind: 'cacada', always: true, active: true, hunt,
          desc: 'Todo dia um chefe do vale volta no nível ' + hunt.level + ', o mesmo para todos os jogadores: enfrente-o sozinho, com até ' + hunt.max + ' monstros, e tente docilizá-lo.' });
      }
      ctx.dirty = true;     // a virada de edição recomeça a trilha
      return { events: out };
    };
    Cmd['event.info'] = (ctx, a) => {
      const p = H.need(ctx);
      const { ev, ed } = needActive(p, a.id);
      ctx.dirty = true;
      return { event: view(p, ev, ed) };
    };
    Cmd['event.claim'] = (ctx, a) => {
      const p = H.need(ctx);
      const { ev, ed, e } = needActive(p, a.id);
      const i = H.int(a.tier, 'Nível', 0, ev.tiers.length - 1);
      const track = a.track === 'premium' ? 'premium' : a.track === 'free' ? 'free' : fail(400, 'Trilha inválida.');
      const reward = ev.tiers[i][track];
      if (!reward) fail(404, 'Esse nível não tem prêmio nessa trilha.');
      if (tierOf(ev, e.pts) <= i) fail(409, 'Chegue ao nível ' + (i + 1) + ' do evento primeiro.');
      if (track === 'premium' && !e.premium) fail(409, 'Prêmio da trilha premium do evento.');
      if (e.claimed[track].includes(i)) fail(409, 'Você já pegou esse prêmio.');
      e.claimed[track].push(i);
      const given = {};
      const got = progress().applyRewards(p, reward, null, ev.name + ': nível ' + (i + 1), given);
      // (v0.51) o que a trilha premium deu fica anotado: o estorno da compra do premium tira também isso
      if (track === 'premium') progress().logPaid(p, 'event:' + ev.id + ':' + e.n, given);
      ctx.dirty = true;
      ctx.after = () => H.pushCosmetics && H.pushCosmetics(ctx.account.id, p);
      return { got, notes: [ev.name + ', nível ' + (i + 1) + ': ' + got.join(', ')], event: view(p, ev, ed) };
    };
    Cmd['event.claimAll'] = (ctx, a) => {
      const p = H.need(ctx);
      const { ev, ed, e } = needActive(p, a.id);
      const list = claimable(ev, e);
      if (!list.length) fail(409, 'Nenhum prêmio para pegar agora: pesque mais para subir de nível.');
      const got = [];
      for (const [i, track] of list) {
        e.claimed[track].push(i);
        const given = {};
        got.push(...progress().applyRewards(p, ev.tiers[i][track], null, ev.name + ': nível ' + (i + 1), given));
        if (track === 'premium') progress().logPaid(p, 'event:' + ev.id + ':' + e.n, given);
      }
      ctx.dirty = true;
      ctx.after = () => H.pushCosmetics && H.pushCosmetics(ctx.account.id, p);
      return { n: list.length, got, notes: [list.length + (list.length > 1 ? ' prêmios do evento pegos.' : ' prêmio do evento pego.')], event: view(p, ev, ed) };
    };
    // Festival da Pesca: gasta uma minhoca e sorteia a fisgada (o aparelho recebe a semente para jogar)
    Cmd['event.fish.start'] = (ctx, a) => {
      const p = H.need(ctx);
      const { ev, e } = needActive(p, a.id);
      if (ev.kind !== 'pesca') fail(400, 'Esse evento não tem pesca.');
      if (worms(p) < 1) fail(409, 'Você não tem Minhoca Dourada. Pesque no mapa (coleta de pesca) para achar: os recursos mais raros dão mais chance.');
      if (e.fish && Date.now() - e.fish.t0 < 1500) fail(409, 'Calma: a fisgada anterior ainda está começando.');
      progress().takeItem(p, WORM, 1);
      const r = G.fishRoll(G.makeRng(H.newSeed()));
      e.fish = { id: H.newId('f'), seed: H.newSeed(), fish: r.fish, frac: r.frac, treasure: r.treasure, lv: G.jobLevel(p, 'fisher'), t0: Date.now() };
      ctx.dirty = true;
      return { session: sessionOut(e.fish), worms: worms(p) };
    };
    // fim da fisgada: o servidor joga de novo com os toques e decide
    Cmd['event.fish.finish'] = (ctx, a) => {
      const p = H.need(ctx);
      const { ev, ed, e } = needActive(p, a.id);
      const s = e.fish;
      if (!s || typeof a.session !== 'string' || a.session !== s.id) fail(409, 'Essa fisgada já terminou.');
      const now = Date.now();
      let res;
      if (a.giveUp === true || now - s.t0 > G.FISH_GAME.sessionMs) {
        res = { caught: false, snapped: false, ticks: 0, perfect: false, size: 0, frac: 0, quality: 0, treasure: false, gaveUp: a.giveUp === true, late: a.giveUp !== true };
      } else {
        if (!G.fishTogglesOk(a.toggles)) fail(400, 'Toques inválidos.');
        res = G.fishGameRun(s, a.toggles);
        // o aparelho joga em tempo real: terminar antes do tempo do jogo não vale
        if (now - s.t0 < res.ticks * 1000 / G.FISH_TPS - 300) fail(409, 'Calma: o peixe ainda está lutando.');
      }
      e.fish = null;
      const points = G.fishPoints(s.fish, res);
      let gained = 0, prize = null;
      const got = [];
      if (res.caught) {
        gained = addPoints(ev, e, points.total);
        if (!p.fishLog || typeof p.fishLog !== 'object' || Array.isArray(p.fishLog)) p.fishLog = {};
        const l = p.fishLog[s.fish] || { n: 0, best: 0, q: 0, perfect: 0 };
        l.n++;
        l.best = Math.max(l.best, res.size);
        l.q = Math.max(l.q, res.quality);
        if (res.perfect) l.perfect++;
        p.fishLog[s.fish] = l;
        if (res.treasure) { prize = rollTreasure(); progress().applyRewards(p, prize, got, ev.name + ': tesouro'); }
      }
      ctx.dirty = true;
      return { fish: s.fish, result: res, points, gained, prize, got, event: view(p, ev, ed) };
    };
  }

  return { register, edition, nextStart, sync, onGather, unlockPremium, premiumOn, isActive, editionNow, view, WORM, READ_ONLY: [] };
}

module.exports = { createEvents };
