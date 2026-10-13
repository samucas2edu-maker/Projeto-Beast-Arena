'use strict';
// =============================================================
// Coliseu: PvP assíncrono, ranking e temporadas (tudo decidido aqui).
//  - cada jogador escolhe uma EQUIPE DE DEFESA (até 3 monstros); outros
//    jogadores enfrentam essa equipe quando quiserem. A luta é simulada no
//    servidor com as duas equipes de vida cheia (a vida real não muda).
//  - o SERVIDOR escolhe os oponentes (perto da sua pontuação): ninguém
//    escolhe contra quem lutar, o que dificulta combinar resultados
//  - pontuação estilo Elo; cada luta gasta energia (ENERGY.cost.pvp); no máximo 3 ataques por dia
//    contra a mesma pessoa; histórico de ataques e defesas com replay
//  - temporadas: no fim, prêmios pelo correio (por faixa e pódio) e a
//    pontuação volta metade do caminho até 1000
// Com poucos jogadores, "Gladiadores" do Coliseu completam a lista de
// oponentes (equipes geradas aqui, do nível da sua equipe; valem menos pontos).
// =============================================================

const DAY = 86400e3;
const START = 1000;               // pontuação inicial
const K_PLAYER = 32;              // quanto uma luta mexe na pontuação
const K_BOT = 16;                 // contra Gladiadores vale metade
const BOT_CAP = 1250;             // vitórias contra Gladiadores não levam além da faixa Ouro
const DEF_FACTOR = 0.5;           // quem defende ganha/perde metade (estava fora do jogo)
const SAME_TARGET = 3;            // ataques por dia contra a mesma pessoa
const OFFERS = 3;                 // oponentes oferecidos por busca
const OFFER_TTL = 10 * 60e3;      // a lista vale 10 minutos
const SEARCH_COOLDOWN = 3000;
const MIN_FIGHTS = 5;             // lutas na temporada para ganhar o prêmio
const SEASON_DAYS = 28;
const TIERS = [
  { id: 'bronze', name: 'Bronze', min: 0, reward: { gold: 100, crystals: 5 } },
  { id: 'prata', name: 'Prata', min: 1100, reward: { gold: 300, crystals: 15, potions: { serene: 1 } } },
  { id: 'ouro', name: 'Ouro', min: 1250, reward: { gold: 600, crystals: 30, potions: { serene: 2 } } },
  { id: 'diamante', name: 'Diamante', min: 1400, reward: { gold: 1200, crystals: 60, potions: { harmony: 1 } } },
  { id: 'mestre', name: 'Mestre', min: 1600, reward: { gold: 2500, crystals: 120, potions: { harmony: 2 } }, title: 'Mestre do Coliseu' },
];
const BOT_NAMES = ['Gladiador Magnus', 'Gladiadora Ayla', 'Gladiador Darius', 'Gladiadora Keiko', 'Gladiador Nasser', 'Gladiadora Svetlana', 'Gladiador Bastian', 'Gladiadora Zahra'];
const tierOf = (rating) => { let t = TIERS[0]; for (const x of TIERS) if (rating >= x.min) t = x; return t; };
// ouro de uma vitória: contra jogador, 25 + 2 por nível médio da defesa vencida; contra Gladiador, 15 + 1 por nível
const winGold = (player, avgLevel) => Math.round((player ? 25 : 15) + (avgLevel || 0) * (player ? 2 : 1));
const expected = (ra, rb) => 1 / (1 + Math.pow(10, (rb - ra) / 400));
// a faixa de uma pontuação e quanto falta para a próxima (v0.50: a tela desenha a barra até ela)
function standing(rating) {
  const tier = tierOf(rating), next = TIERS.find((t) => t.min > rating) || null;
  return { tier: tier.name, tierId: tier.id, next: next ? { id: next.id, name: next.name, min: next.min, need: Math.max(1, Math.ceil(next.min - rating)), from: tier.min } : null };
}

function createPvp(H) {
  const { db, G, fail } = H;
  const world = H.world;
  const now = () => Date.now();
  const C = () => H.C();
  const seasonDays = () => (C().world.pvp && C().world.pvp.seasonDays) || SEASON_DAYS;

  // ---------------- estado ----------------
  function init(p) {
    if (!p.pvp) p.pvp = { defense: [], day: null, used: 0, offers: null, searchAt: 0 };
  }
  const defenseOf = (p) => (p && p.pvp ? p.pvp.defense.filter((id) => p.monsters[id]).map((id) => p.monsters[id]) : []);
  function season() {
    let s = db.getKv('pvp.season');
    if (!s) { s = { n: 1, start: now(), end: now() + seasonDays() * DAY }; db.setKv('pvp.season', s); }
    return s;
  }
  // linha do ranking (cria com 1000 se precisar)
  function ratingRow(id, create) {
    const s = season();
    let r = db.ratingOf(id);
    if (r && r.season !== s.n) r = Object.assign(r, { season: s.n, rating: START + (r.rating - START) * 0.5, wins: 0, losses: 0 });
    if (!r && create) r = { account_id: id, season: s.n, rating: START, wins: 0, losses: 0, best: START, defense: 0 };
    return r;
  }
  // está no ranking: lutou, tem defesa ou já teve a defesa atacada
  const participates = (r) => !!r && (r.wins + r.losses > 0 || !!r.defense || r.rating !== START);
  const publicMon = (m) => Object.assign({ name: m.name, family: m.family, parts: m.parts, element: m.element, size: m.size, colors: m.colors, level: m.level, traits: m.traits },
    m.model ? { model: m.model } : null, m.tint ? { tint: m.tint } : null);
  const fresh = (m) => Object.assign(H.clone(m), { hpFrac: 1, ko: false });

  // Gladiadores do Coliseu (sem conta): equipe gerada da semente, do nível da equipe de quem procura
  function botTeam(o) {
    const rng = G.makeRng(o.seed);
    const fams = rng.shuffle(G.FAMILY_IDS.filter((f) => f !== 'god')).slice(0, 3);
    return fams.map((family) => H.clone(G.generateMonster({ family, level: o.level, rng })));
  }
  function botOffer(p, rating) {
    const seed = H.newSeed();
    const rng = G.makeRng(seed ^ 0x5bd1e995);
    const lv = Math.max(1, Math.min(G.MAX_LEVEL, Math.round(H.teamMons(p).reduce((s, m) => s + m.level, 0) / Math.max(1, p.team.length))));
    return { kind: 'bot', seed, level: lv, name: rng.pick(BOT_NAMES), rating: Math.max(0, Math.round(rating + rng.int(-60, 60))), look: G.lookFromSeed(seed) };
  }

  // ---------------- temporada ----------------
  // fim da temporada: prêmios pelo correio e pontuação volta metade do caminho até 1000
  function rollover(force) {
    const s = season();
    if (!force && now() < s.end) return null;
    const summary = db.tx(() => {
      const rows = db.seasonRatings(s.n);
      const ranked = rows.filter((r) => r.wins + r.losses >= MIN_FIGHTS).sort((a, b) => b.rating - a.rating);
      ranked.forEach((r, i) => {
        const tier = tierOf(r.rating);
        const attach = H.clone(tier.reward);
        attach.titles = [];
        if (tier.title) attach.titles.push(tier.title);
        if (i === 0) attach.titles.push('Campeão da Temporada ' + s.n);
        else if (i < 3) attach.titles.push('Pódio da Temporada ' + s.n);
        H.progress.sendMail(r.account_id, {
          sender: 'Coliseu', subject: 'Fim da Temporada ' + s.n,
          body: 'A Temporada ' + s.n + ' do Coliseu terminou! Você ficou em ' + (i + 1) + 'º lugar, na faixa ' + tier.name + ' (' + Math.round(r.rating) + ' pontos). Aqui está o seu prêmio.',
          attach,
        });
      });
      const t = now();
      for (const r of rows) {
        const nr = START + (r.rating - START) * 0.5;
        db.saveRating({ account_id: r.account_id, season: s.n + 1, rating: nr, wins: 0, losses: 0, best: nr, defense: r.defense }, t);
      }
      db.setKv('pvp.season', { n: s.n + 1, start: t, end: t + seasonDays() * DAY });
      return { season: s.n, rewarded: ranked.length, champion: ranked.length ? ranked[0].account_id : null };
    });
    world.announce('A Temporada ' + s.n + ' do Coliseu terminou! Os prêmios foram enviados pelo correio. Boa sorte na Temporada ' + (s.n + 1) + '!');
    return summary;
  }

  // ---------------- comandos ----------------
  function checkTeam(p, ids) {
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > H.MAX_TEAM || new Set(ids).size !== ids.length) fail(400, 'Escolha de 1 a 3 monstros.');
    for (const id of ids) H.own(p, id);
    return ids.slice();
  }
  const logView = (me, rows) => rows.map((l) => {
    const attacking = l.attacker === me;
    return {
      at: l.created, attacking, won: l.winner === me,
      other: attacking ? (l.defender_name || '?') : (l.attacker_name || '?'),
      delta: Math.round(attacking ? l.delta_a : l.delta_d), bot: attacking && l.defender === 0, replay: l.battle_id || null,
    };
  });

  function register(Cmd) {
    Cmd['pvp.info'] = (ctx) => {
      const p = H.need(ctx);
      const s = season();
      const r = ratingRow(ctx.account.id, false);
      const rating = r ? r.rating : START;
      const played = participates(r);
      // (v0.50, pedido do dono do jogo: "as recompensas mais visíveis e intuitivas") o prêmio de cada faixa, quanto falta
      // para a próxima, quantas lutas ainda faltam para o prêmio da temporada e quanto rende uma vitória
      const avg = Math.round(H.teamMons(p).reduce((sum, m) => sum + m.level, 0) / Math.max(1, H.teamMons(p).length));
      return {
        pvp: Object.assign({
          season: { n: s.n, end: s.end },
          rating: Math.round(rating), best: Math.round(r ? r.best : START), wins: r ? r.wins : 0, losses: r ? r.losses : 0,
          rank: played ? db.rankAbove(s.n, rating) + 1 : null,
          energy: Object.assign({ cost: G.ENERGY.cost.pvp }, H.progress.energyOf(p)),
          defense: defenseOf(p).map((m) => m.id),
          log: logView(ctx.account.id, db.pvpLogOf(ctx.account.id, 15)),
          tiers: TIERS.map((t) => ({ id: t.id, name: t.name, min: t.min, reward: t.reward, title: t.title || null })), minFights: MIN_FIGHTS,
          fights: r ? r.wins + r.losses : 0,
          perWin: { player: winGold(true, avg), bot: winGold(false, avg), level: avg, pass: (C().pass && C().pass.xp.pvp) || 0, botCap: tierOf(BOT_CAP).name },
          offers: offersView(p, rating), offersLeft: offersLeft(p),
        }, standing(rating)),
      };
    };
    Cmd['pvp.ranking'] = (ctx) => {
      const s = season();
      const top = db.topRatings(s.n, 50).map((r, i) => ({ pos: i + 1, name: r.name, title: r.title, look: r.look, rating: Math.round(r.rating), wins: r.wins, losses: r.losses, tier: tierOf(r.rating).name, tierId: tierOf(r.rating).id, me: r.id === ctx.account.id }));
      const mine = ratingRow(ctx.account.id, false);
      const played = participates(mine);
      return { ranking: top, season: { n: s.n, end: s.end }, me: played ? { pos: db.rankAbove(s.n, mine.rating) + 1, rating: Math.round(mine.rating) } : null };
    };
    Cmd['pvp.defense'] = (ctx, a) => {
      const p = H.need(ctx);
      const ids = a.monsters == null ? [] : a.monsters;
      if (!Array.isArray(ids) || ids.length > H.MAX_TEAM || new Set(ids).size !== ids.length) fail(400, 'Escolha até 3 monstros.');
      for (const id of ids) H.own(p, id);
      p.pvp.defense = ids.slice();
      const r = ratingRow(ctx.account.id, true);
      r.defense = ids.length ? 1 : 0;
      db.saveRating(r, now());
      ctx.dirty = true;
      return { defense: p.pvp.defense };
    };
    // oponentes escolhidos pelo servidor (perto da sua pontuação)
    Cmd['pvp.search'] = (ctx) => {
      const p = H.need(ctx);
      H.needRole(ctx, 'pvp', 'a Mestra do Coliseu, no Saguão do Coliseu (na vila),');
      const t = now();
      if (t - (p.pvp.searchAt || 0) < SEARCH_COOLDOWN) fail(429, 'Espere um pouco para procurar de novo.');
      p.pvp.searchAt = t;
      const me = ctx.account.id;
      const r = ratingRow(me, false);
      const rating = r ? r.rating : START;
      const found = [], seen = new Set();
      // teto das lutas (LEVEL_CAP): só oponentes que pelo menos o seu monstro mais forte pode enfrentar
      const myBest = Math.max(1, ...Object.values(p.monsters).map((m) => m.level || 1));
      for (const w of [100, 250, 600, 100000]) {
        for (const c of db.pvpCandidates(me, rating - w, rating + w, rating, 12)) {
          if (seen.has(c.id)) continue;
          seen.add(c.id);
          if (db.recentAttack(me, c.id, t - DAY) >= SAME_TARGET) continue;
          const acc = db.accountFull(c.id);
          if (!acc || (acc.banned_until && acc.banned_until > t)) continue;
          const dp = db.loadPlayer(c.id);
          const def = defenseOf(dp);
          // defesa sumiu (monstros trocados/libertados): sai da lista de oponentes
          if (!def.length) { const row = db.ratingOf(c.id); if (row) { row.defense = 0; db.saveRating(row, t); } continue; }
          if (G.levelCapIssue([{ level: myBest }], def)) continue;
          found.push({ kind: 'player', id: c.id, rating: c.rating });
        }
        if (found.length >= 8) break;
      }
      // sorteia entre os mais próximos; completa com Gladiadores
      const pick = [];
      const pool = found.slice(0, 8);
      while (pick.length < OFFERS && pool.length) pick.push(pool.splice(Math.floor(H.rand() * pool.length), 1)[0]);
      while (pick.length < OFFERS) pick.push(botOffer(p, rating));
      pick.sort((a, b) => b.rating - a.rating);
      p.pvp.offers = { at: t, list: pick };
      ctx.dirty = true;
      return { offers: offersView(p, rating), offersLeft: OFFER_TTL };
    };
    Cmd['pvp.fight'] = (ctx, a) => {
      const p = H.need(ctx);
      H.needFightOver(ctx);   // a luta de antes ainda está na tela (v0.45: contra jogador, sem pular nem acelerar)
      H.needRole(ctx, 'pvp', 'a Mestra do Coliseu, no Saguão do Coliseu (na vila),');
      H.progress.needEnergy(p, G.ENERGY.cost.pvp, 'lutar no Coliseu');
      const i = H.int(a.index, 'Oponente', 0, OFFERS - 1);
      const offers = p.pvp.offers;
      if (!offers || now() - offers.at > OFFER_TTL || !offers.list[i]) fail(409, 'Procure oponentes de novo.');
      const ids = checkTeam(p, a.monsters);
      const o = offers.list[i];
      const me = ctx.account.id;
      let teamB, bondsB = {}, defRow = null, defName = o.name, defLook = o.look || null, defP = null;
      if (o.kind === 'player') {
        if (db.recentAttack(me, o.id, now() - DAY) >= SAME_TARGET) fail(409, 'Você já enfrentou esse jogador demais hoje.');
        const dp = H.upgrade(db.loadPlayer(o.id));
        defP = dp;
        const def = defenseOf(dp);
        if (!def.length) {
          offers.list[i] = null;
          ctx.dirty = true;
          ctx.keepOnFail = true;
          fail(409, 'Esse oponente mudou a defesa. Procure de novo.');
        }
        teamB = def.map(fresh);
        bondsB = H.battleBonds(dp, def.map((m) => m.id));
        defRow = ratingRow(o.id, true);
        const c = db.characterByAccount(o.id);
        defName = c ? c.name : '?';
        defLook = c ? c.look : null;
      } else {
        // (v0.51) o Gladiador luta pelo menos no nível do monstro mais forte que entra na luta: antes era o nível da equipe
        // ativa na hora de procurar, e com um monstro fraco na equipe os fortes da reserva venciam sempre
        const top = Math.max(...ids.map((id) => p.monsters[id].level || 1));
        teamB = botTeam(top > o.level ? Object.assign({}, o, { level: Math.min(G.MAX_LEVEL, top) }) : o);
      }
      // teto das lutas: os monstros do oponente no máximo 10 níveis acima do seu monstro mais fraco (LEVEL_CAP)
      H.levelCapFail(ids.map((id) => p.monsters[id]), teamB);
      const pvpCfg = C().world.pvp || {};
      const arena = H.arenaLayout(pvpCfg.arena || null);
      const setup = H.clone({
        teamA: ids.map((id) => fresh(p.monsters[id])), teamB, biome: arena ? arena.biome : (pvpCfg.biome || 'plains'), mode: 'pvp',
        bonds: Object.assign({}, H.battleBonds(p, ids), bondsB), seed: H.newSeed(), trainerName: defName,
        arena, arenaSeed: arena ? arena.bgSeed : undefined, auras: H.auraMap([[p, ids], [defP, (teamB || []).map((m) => m.id)]]),
      });
      const b = H.simulate(setup);
      H.watchFight(me, b.time);
      const won = b.winner === 0;
      // pontuação
      const mine = ratingRow(me, true);
      const oppRating = defRow ? defRow.rating : o.rating;
      const K = defRow ? K_PLAYER : K_BOT;
      let dA = Math.round(K * ((won ? 1 : 0) - expected(mine.rating, oppRating)));
      if (dA === 0) dA = won ? 1 : -1;
      // Gladiadores completam a lista quando há poucos jogadores: não servem para subir até o topo
      if (!defRow && dA > 0) dA = Math.max(0, Math.min(dA, Math.floor(BOT_CAP - mine.rating)));
      const before = mine.rating;
      mine.rating = Math.max(0, mine.rating + dA);
      mine.best = Math.max(mine.best, mine.rating);
      if (won) mine.wins++; else mine.losses++;
      db.saveRating(mine, now());
      let dD = 0;
      if (defRow) {
        dD = -Math.round(dA * DEF_FACTOR);
        defRow.rating = Math.max(0, defRow.rating + dD);
        defRow.best = Math.max(defRow.best, defRow.rating);
        db.saveRating(defRow, now());
      }
      // progresso de quem atacou
      if (won) p.stats.pvpWins++; else p.stats.pvpLosses++;
      let gold = 0;
      if (won) {
        gold = winGold(!!defRow, teamB.reduce((s, m) => s + m.level, 0) / teamB.length);
        H.progress.gainGold(p, gold);
      }
      H.progress.spendEnergy(p, G.ENERGY.cost.pvp, 'lutar no Coliseu');
      H.progress.dailyTask(p, 'pvp');   // missão diária
      const passGot = won ? H.progress.passXp(p, 'pvp') : 0;
      offers.list[i] = null;
      const res = H.outcome(b);
      const rec = {
        id: H.newId('b'), accountId: me, kind: 'pvp', status: 'done', setup, defender: defRow ? o.id : null,
        names: { a: (H.character(ctx) || {}).name, b: defName }, result: { winner: res.winner, checksum: res.checksum }, created: now(),
      };
      db.insertBattle(rec, rec.created);
      db.insertPvpLog({ attacker: me, defender: defRow ? o.id : 0, defenderName: defRow ? null : defName, winner: won ? me : (defRow ? o.id : 0), deltaA: dA, deltaD: dD, battleId: rec.id }, now());
      ctx.dirty = true;
      const myName = (H.character(ctx) || {}).name;
      if (defRow) ctx.after = () => world.pushTo(o.id, { t: 'pvp.defense', attacker: myName, won: !won, delta: dD });
      return {
        battle: { id: rec.id, setup },
        result: Object.assign(res, { pvp: Object.assign({ won, before: Math.round(before), after: Math.round(mine.rating), delta: dA, gold, opponent: { name: defName, look: defLook, bot: !defRow },
          beforeTier: tierOf(before).id, wins: mine.wins, losses: mine.losses, fights: mine.wins + mine.losses, minFights: MIN_FIGHTS,
          passXp: passGot || undefined, pass: passGot && H.season ? H.season.progressOf(p) : undefined }, standing(mine.rating)) }),
        offers: offersView(p, mine.rating), offersLeft: offersLeft(p), energy: Object.assign({ cost: G.ENERGY.cost.pvp }, H.progress.energyOf(p)),
      };
    };
    // assistir de novo uma luta do Coliseu (quem atacou ou quem defendeu)
    Cmd['pvp.replay'] = (ctx, a) => {
      const id = H.str(a.id, 'Luta', 40);
      const rec = db.loadBattle(id);
      if (!rec || rec.kind !== 'pvp' || (rec.accountId !== ctx.account.id && rec.defender !== ctx.account.id)) fail(404, 'Luta não encontrada.');
      return { battle: { id: rec.id, setup: rec.setup }, result: rec.result, names: rec.names, side: rec.accountId === ctx.account.id ? 0 : 1 };
    };
  }
  // quanto a lista de oponentes ainda vale (a tela a guarda esse tempo)
  const offersLeft = (p) => (p.pvp.offers ? Math.max(0, OFFER_TTL - (now() - p.pvp.offers.at)) : 0);
  // cada oponente com o que ele vale (v0.50): os pontos da vitória e da derrota (a mesma conta do pvp.fight) e o ouro
  function offersView(p, rating) {
    const offers = p.pvp.offers;
    if (!offers || now() - offers.at > OFFER_TTL) return [];
    const mine = rating != null ? rating : START;
    const worth = (oppRating, bot, team) => {
      const K = bot ? K_BOT : K_PLAYER, E = expected(mine, oppRating);
      let win = Math.max(1, Math.round(K * (1 - E)));
      if (bot) win = Math.max(0, Math.min(win, Math.floor(BOT_CAP - mine)));
      return { win, loss: Math.min(-1, Math.round(-K * E)), gold: winGold(!bot, team.reduce((s, m) => s + m.level, 0) / Math.max(1, team.length)) };
    };
    return offers.list.map((o, i) => {
      if (!o) return null;
      if (o.kind === 'bot') {
        const team = botTeam(o);
        return Object.assign({ i, name: o.name, title: 'Gladiador do Coliseu', look: o.look, rating: o.rating, tier: tierOf(o.rating).name, tierId: tierOf(o.rating).id, bot: true, team: team.map(publicMon) }, worth(o.rating, true, team));
      }
      const c = db.characterByAccount(o.id);
      const dp = db.loadPlayer(o.id);
      const team = defenseOf(dp);
      return Object.assign({ i, name: c ? c.name : '?', title: c ? c.title : null, look: c ? c.look : null, rating: Math.round(o.rating), tier: tierOf(o.rating).name, tierId: tierOf(o.rating).id, bot: false, team: team.map(publicMon) }, worth(o.rating, false, team));
    });
  }

  return {
    init, register, rollover, season, tierOf,
    READ_ONLY: ['pvp.info', 'pvp.ranking', 'pvp.replay'],
    TIERS,
  };
}

module.exports = { createPvp, tierOf, TIERS };
