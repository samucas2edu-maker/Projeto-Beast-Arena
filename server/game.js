'use strict';
// =============================================================
// Regras autoritativas do jogo.
// O aparelho só PEDE ("lutar com estes monstros contra este encontro",
// "usar esta poção"); o servidor confere tudo, sorteia, simula a luta,
// aplica as recompensas e grava. Nada que o aparelho envia é aceito
// como resultado. Cada comando roda inteiro numa transação do banco.
//
// Comandos independem do transporte (hoje HTTP; o mundo em tempo real
// vai chamar os mesmos comandos por WebSocket).
// =============================================================

const crypto = require('crypto');
const { HttpError } = require('./auth');

const MAX_TEAM = 3;
const STARTER_REROLLS = 3;      // quantas vezes dá para sortear outros monstros iniciais
const SANDBOX_MAX_SIMS = 200;
// nomes de monstros: letras (com acento), números, espaço, hífen e apóstrofo
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} '-]{0,13}$/u;

function createGame({ db, G, dev }) {
  const E = G.ECONOMY;
  const rand = () => crypto.randomBytes(4).readUInt32LE(0) / 4294967296;     // [0, 1)
  const newSeed = () => crypto.randomBytes(4).readUInt32LE(0);
  const newId = (prefix) => prefix + crypto.randomBytes(9).toString('base64url');
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const fail = (status, msg) => { throw new HttpError(status, msg); };

  // ---------------- validação de argumentos ----------------
  const str = (v, what, max = 64) => {
    if (typeof v !== 'string' || !v || v.length > max) fail(400, what + ' inválido.');
    return v;
  };
  const int = (v, what, lo, hi) => {
    if (!Number.isInteger(v) || v < lo || v > hi) fail(400, what + ' inválido.');
    return v;
  };
  const oneOf = (v, list, what) => {
    if (!list.includes(v)) fail(400, what + ' inválido.');
    return v;
  };
  const cleanName = (v) => {
    if (typeof v !== 'string') fail(400, 'Nome inválido.');
    const n = v.normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!NAME_RE.test(n)) fail(400, 'Nome: de 1 a 14 letras, números, espaço, hífen ou apóstrofo.');
    return n;
  };

  // ---------------- jogador ----------------
  const need = (ctx) => {
    if (!ctx.p || ctx.p.phase !== 'playing') fail(409, 'Escolha seu primeiro monstro antes.');
    return ctx.p;
  };
  // só chaves próprias: um id como "__proto__" não pode alcançar Object.prototype
  const has = (obj, key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
  const own = (p, id) => {
    if (!has(p.monsters, id)) fail(404, 'Monstro não encontrado na sua coleção.');
    return p.monsters[id];
  };
  const teamMons = (p) => p.team.map((id) => p.monsters[id]).filter(Boolean);
  function addMonster(p, m) {
    if (m.hpFrac == null) m.hpFrac = 1;
    p.monsters[m.id] = m;
    if (p.team.length < MAX_TEAM) { p.team.push(m.id); return 'team'; }
    p.reserve.push(m.id);
    return 'reserve';
  }
  const bondKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  function battleBonds(p, ids) {
    const out = {};
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const bd = p.bonds[bondKey(ids[i], ids[j])];
        if (bd && bd.type) out[bondKey(ids[i], ids[j])] = bd.type;
      }
    }
    return out;
  }
  function newPlayer(starter) {
    const p = {
      phase: 'playing', created: Date.now(), gold: E.startGold, potions: clone(E.startPotions),
      monsters: {}, team: [], reserve: [], bonds: {}, trainersBeaten: {},
      stats: { battles: 0, wins: 0, losses: 0, docilized: 0 },
      trainerSeed: newSeed() % 100000, encounter: null,
    };
    addMonster(p, starter);
    return p;
  }
  function starterOptions() {
    const rng = G.makeRng(newSeed());
    const fams = rng.shuffle(['fish', 'bird', 'canine', 'feline', 'reptile']).slice(0, 3);
    const els = rng.shuffle(G.ELEMENT_IDS.slice());
    return fams.map((f, i) => clone(G.generateMonster({ family: f, level: 5, element: els[i], rng })));
  }

  // ---------------- batalhas ----------------
  // A luta roda com as mesmas opções que o aparelho usa para reproduzi-la
  function simulate(setup) {
    return G.runToEnd(new G.Battle(Object.assign(clone(setup), { headless: true })));
  }
  // estado no fim da última luta registrada (luta inicial + revanches)
  function replay(rec) {
    const b = simulate(rec.setup);
    for (let i = 0; i < rec.refights; i++) { b.refight(E.refightHpFrac); G.runToEnd(b); }
    return b;
  }
  const outcome = (b) => ({
    winner: b.winner, endReason: b.endReason, checksum: G.battleChecksum(b),
    fighters: b.realFighters().map((f) => ({ uid: f.uid, side: f.side, ko: f.ko, hpFrac: f.maxHp > 0 ? G.clamp(f.hp / f.maxHp, 0, 1) : 0 })),
  });
  // vida e nocaute continuam depois da luta
  function persistHp(p, b) {
    for (const f of b.realFighters(0)) {
      const m = p.monsters[f.uid];
      if (!m) continue;
      m.ko = f.ko;
      m.hpFrac = f.ko ? 0 : G.clamp(f.hp / f.maxHp, 0.01, 1);
    }
  }
  // recompensas da vitória (uma vez por batalha; revanches não dão de novo)
  function reward(p, rec, b) {
    const won = b.winner === 0;
    p.stats.battles++;
    if (won) p.stats.wins++; else p.stats.losses++;
    const parts = rec.participants.map((id) => p.monsters[id]).filter(Boolean);
    for (const m of parts) { m.battles = (m.battles || 0) + 1; if (won) m.wins = (m.wins || 0) + 1; }
    // vínculos: lutar junto muitas vezes
    const newBonds = [];
    for (let i = 0; i < parts.length; i++) {
      for (let j = i + 1; j < parts.length; j++) {
        const key = bondKey(parts[i].id, parts[j].id);
        const bd = p.bonds[key] || (p.bonds[key] = { count: 0, type: null });
        bd.count++;
        if (!bd.type && bd.count >= G.BOND_TUNING.battlesToBond && rand() < G.BOND_TUNING.bondChancePerBattle) {
          bd.type = rand() < 0.5 ? 'companions' : 'lovers';
          newBonds.push({ a: parts[i].name, b: parts[j].name, type: bd.type });
        }
      }
    }
    const out = { won, gold: 0, xp: null, firstWin: false, newBonds };
    if (!won) return out;
    const enemies = rec.setup.teamB;
    const lvSum = enemies.reduce((s, m) => s + E.xpBase + E.xpPerLevel * m.level, 0);
    const beatenBefore = rec.trainerId && p.trainersBeaten[rec.trainerId];
    const share = G.xpShare(lvSum * (rec.kind === 'trainer' ? E.xpTrainerMult : 1), parts.length);
    out.xp = parts.map((m) => {
      const f = b.realFighters(0).find((x) => x.uid === m.id);
      const amount = Math.round(share * (f && f.ko ? E.xpKoMult : 1));
      const before = m.level;
      const r = G.addXp(m, amount);
      return { id: m.id, name: m.name, amount, before, after: m.level, gained: r.levelsGained };
    });
    const avgLv = enemies.reduce((s, m) => s + m.level, 0) / enemies.length;
    let gold = rec.kind === 'trainer'
      ? (E.goldTrainerBase + E.goldTrainerPerLevel * avgLv) * enemies.length
      : E.goldWildBase + E.goldWildPerLevel * avgLv;
    if (beatenBefore) gold *= E.rematchGoldMult;
    out.gold = Math.round(gold);
    p.gold += out.gold;
    if (rec.trainerId) { out.firstWin = !beatenBefore; p.trainersBeaten[rec.trainerId] = true; }
    return out;
  }
  function ownBattle(ctx, id) {
    str(id, 'Batalha', 40);
    const rec = db.loadBattle(id);
    if (!rec || rec.accountId !== ctx.account.id) fail(404, 'Batalha não encontrada.');
    return rec;
  }
  function checkFighters(p, ids) {
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > MAX_TEAM || new Set(ids).size !== ids.length) fail(400, 'Escolha de 1 a 3 monstros.');
    for (const id of ids) {
      const m = own(p, id);
      if (!p.team.includes(id)) fail(409, m.name + ' não está na equipe ativa.');
      if (m.ko || !(m.hpFrac > 0)) fail(409, m.name + ' está nocauteado. Cure na Base.');
    }
  }
  const checkBiome = (b) => oneOf(b, G.BIOME_IDS, 'Local');

  // ---------------- Arena de Testes (só no modo de desenvolvimento) ----------------
  function sandboxTeam(p, cfg, rng) {
    if (!cfg || typeof cfg !== 'object') fail(400, 'Configuração inválida.');
    const size = int(cfg.size, 'Tamanho', 1, 3);
    if (cfg.source === 'mine') {
      if (!p || p.phase !== 'playing') fail(409, 'Você ainda não tem equipe.');
      return teamMons(p).slice(0, size).map((m) => Object.assign(clone(m), { hpFrac: 1, ko: false }));
    }
    const level = int(cfg.level, 'Nível', 1, G.MAX_LEVEL);
    const family = cfg.family === 'any' ? null : oneOf(cfg.family, G.FAMILY_IDS, 'Família');
    const element = cfg.element === 'any' ? null : oneOf(cfg.element, G.ELEMENT_IDS, 'Elemento');
    const trait = cfg.trait === 'any' ? null : oneOf(cfg.trait, G.TRAIT_IDS, 'Traço');
    const out = [];
    for (let i = 0; i < size; i++) out.push(clone(G.generateMonster({ rng, level, family, element, traits: trait ? [trait] : null })));
    return out;
  }
  function sandboxBonds(A, bond) {
    if (bond === 'none' || A.length < 2) return {};
    oneOf(bond, ['companions', 'lovers'], 'Vínculo');
    return { [bondKey(A[0].id, A[1].id)]: bond };
  }
  // equipes da Arena de Testes vêm do aparelho (só valem ali): confere o formato
  function sandboxTeamArg(list) {
    if (!Array.isArray(list) || list.length < 1 || list.length > MAX_TEAM) fail(400, 'Equipe inválida.');
    return list.map((m) => {
      if (!m || typeof m !== 'object' || !G.FAMILY_IDS.includes(m.family) || !G.ELEMENT_IDS.includes(m.element)) fail(400, 'Monstro inválido.');
      const fam = G.FAMILIES[m.family];
      const okParts = m.parts && G.PART_SLOTS.every((s) => Number.isInteger(m.parts[s]) && fam.parts[s][m.parts[s]]);
      const okAbs = m.abilities && ['basic', 'passive', 'special1', 'special2'].every((k) => has(G.ABILITIES, m.abilities[k]));
      const okStats = m.baseStats && G.STAT_KEYS.every((k) => Number.isFinite(m.baseStats[k]));
      if (!okParts || !okAbs || !okStats || !Array.isArray(m.traits) || !m.traits.every((t) => G.TRAIT_IDS.includes(t))) fail(400, 'Monstro inválido.');
      return Object.assign(clone(m), { hpFrac: 1, ko: false });
    });
  }

  // ---------------- comandos ----------------
  const C = {};

  C['state'] = () => ({});

  // escolha do monstro inicial (3 opções sorteadas pelo servidor)
  C['starter.options'] = (ctx, a) => {
    if (ctx.p && ctx.p.phase === 'playing') fail(409, 'Você já tem um jogo em andamento.');
    if (!ctx.p) { ctx.p = { phase: 'starter', starter: { options: starterOptions(), rerolls: 0 } }; ctx.dirty = true; }
    else if (a.reroll) {
      if (ctx.p.starter.rerolls >= STARTER_REROLLS) fail(409, 'Você já sorteou o máximo de vezes.');
      ctx.p.starter = { options: starterOptions(), rerolls: ctx.p.starter.rerolls + 1 };
      ctx.dirty = true;
    }
    return { options: ctx.p.starter.options, rerollsLeft: STARTER_REROLLS - ctx.p.starter.rerolls };
  };
  C['starter.choose'] = (ctx, a) => {
    if (!ctx.p || ctx.p.phase !== 'starter') fail(409, 'Não há escolha de monstro inicial pendente.');
    const m = clone(ctx.p.starter.options[int(a.index, 'Opção', 0, 2)]);
    if (a.name != null && a.name !== '') m.name = cleanName(a.name);
    ctx.p = newPlayer(m);
    ctx.dirty = true;
    return { monster: m };
  };
  C['account.reset'] = (ctx) => {
    db.deletePlayer(ctx.account.id);
    ctx.p = null;
    return {};
  };

  C['base.heal'] = (ctx) => {
    const p = need(ctx);
    for (const id in p.monsters) { p.monsters[id].hpFrac = 1; p.monsters[id].ko = false; }
    ctx.dirty = true;
    return {};
  };

  C['team.move'] = (ctx, a) => {
    const p = need(ctx);
    own(p, a.id);
    if (a.to === 'reserve') {
      if (!p.team.includes(a.id)) fail(409, 'Esse monstro não está na equipe.');
      if (p.team.length <= 1) fail(409, 'A equipe precisa de pelo menos 1 monstro.');
      p.team = p.team.filter((x) => x !== a.id);
      p.reserve.push(a.id);
    } else if (a.to === 'team') {
      if (!p.reserve.includes(a.id)) fail(409, 'Esse monstro não está na reserva.');
      if (p.team.length >= MAX_TEAM) fail(409, 'A equipe já tem 3 monstros.');
      p.reserve = p.reserve.filter((x) => x !== a.id);
      p.team.push(a.id);
    } else fail(400, 'Destino inválido.');
    ctx.dirty = true;
    return {};
  };
  C['team.swap'] = (ctx, a) => {
    const p = need(ctx);
    own(p, a.inId); own(p, a.outId);
    if (!p.reserve.includes(a.inId) || !p.team.includes(a.outId)) fail(409, 'Troca inválida.');
    p.team = p.team.map((x) => (x === a.outId ? a.inId : x));
    p.reserve = p.reserve.filter((x) => x !== a.inId);
    p.reserve.push(a.outId);
    ctx.dirty = true;
    return {};
  };
  C['monster.rename'] = (ctx, a) => {
    const p = need(ctx);
    own(p, a.id).name = cleanName(a.name);
    ctx.dirty = true;
    return {};
  };
  C['monster.release'] = (ctx, a) => {
    const p = need(ctx);
    own(p, a.id);
    if (Object.keys(p.monsters).length <= 1) fail(409, 'Você não pode ficar sem monstros.');
    delete p.monsters[a.id];
    p.team = p.team.filter((x) => x !== a.id);
    p.reserve = p.reserve.filter((x) => x !== a.id);
    for (const k of Object.keys(p.bonds)) if (k.split('|').includes(a.id)) delete p.bonds[k];
    if (!p.team.length && p.reserve.length) p.team.push(p.reserve.shift());
    ctx.dirty = true;
    return {};
  };

  C['shop.buy'] = (ctx, a) => {
    const p = need(ctx);
    const po = G.POTIONS[oneOf(a.potion, G.POTION_IDS, 'Poção')];
    const n = int(a.qty, 'Quantidade', 1, 10);
    const cost = po.price * n;
    if (p.gold < cost) fail(409, 'Ouro insuficiente.');
    p.gold -= cost;
    p.potions[a.potion] = (p.potions[a.potion] || 0) + n;
    ctx.dirty = true;
    return { bought: n };
  };

  C['lab.mutate'] = (ctx, a) => {
    const p = need(ctx);
    const m = own(p, a.id);
    const slot = oneOf(a.slot, G.PART_SLOTS, 'Parte');
    const opts = G.FAMILIES[m.family].parts[slot];
    const idx = int(a.idx, 'Opção de parte', 0, opts.length - 1);
    if (m.parts[slot] === idx) fail(409, 'O monstro já tem essa parte.');
    const cost = G.mutationCost(m, slot);
    if (p.gold < cost) fail(409, 'Ouro insuficiente.');
    p.gold -= cost;
    G.mutatePart(m, slot, idx, G.makeRng(newSeed()));
    ctx.dirty = true;
    return { monster: m, cost };
  };

  // encontro selvagem: o servidor sorteia o monstro e guarda o encontro
  C['wild.explore'] = (ctx, a) => {
    const p = need(ctx);
    const biome = checkBiome(a.biome);
    if (!teamMons(p).some((m) => !m.ko)) fail(409, 'Todos os monstros da equipe estão nocauteados. Cure-os na Base!');
    db.closeOpenBattles(ctx.account.id);
    const wild = clone(G.generateWild(biome, G.makeRng(newSeed())));
    p.encounter = { id: newId('e'), kind: 'wild', biome, monster: wild, created: Date.now() };
    ctx.dirty = true;
    return { encounter: p.encounter };
  };
  C['wild.flee'] = (ctx) => {
    const p = need(ctx);
    p.encounter = null;
    ctx.dirty = true;
    return {};
  };

  C['trainers.list'] = (ctx, a) => {
    const p = need(ctx);
    const biome = checkBiome(a.biome);
    return {
      trainers: [0, 1, 2].map((i) => {
        const info = clone(G.trainerInfo(biome, i));
        return { info, team: clone(G.generateTrainerTeam(biome, i)), beaten: !!p.trainersBeaten[info.id] };
      }),
    };
  };

  // luta decidida aqui; o aparelho recebe a montagem + semente para reproduzi-la
  C['battle.start'] = (ctx, a) => {
    const p = need(ctx);
    checkFighters(p, a.monsterIds);
    let enemies, biome, trainer = null;
    if (a.kind === 'wild') {
      const enc = p.encounter;
      if (!enc || enc.id !== a.encounterId) fail(409, 'Esse encontro não existe mais. Explore de novo.');
      enemies = [enc.monster];
      biome = enc.biome;
      p.encounter = null;
    } else if (a.kind === 'trainer') {
      biome = checkBiome(a.biome);
      trainer = G.trainerInfo(biome, int(a.idx, 'Treinador', 0, 2));
      enemies = G.generateTrainerTeam(biome, a.idx);
    } else fail(400, 'Tipo de batalha inválido.');
    db.closeOpenBattles(ctx.account.id);
    const ids = a.monsterIds.slice();
    const setup = clone({
      teamA: ids.map((id) => p.monsters[id]), teamB: enemies, biome, mode: a.kind,
      bonds: battleBonds(p, ids), seed: newSeed(), trainerName: trainer ? trainer.fullName : null,
    });
    const b = simulate(setup);
    const rec = {
      id: newId('b'), accountId: ctx.account.id, kind: a.kind, biome, trainerId: trainer ? trainer.id : null,
      participants: ids, setup, refights: 0, created: Date.now(),
    };
    persistHp(p, b);
    const rewards = reward(p, rec, b);
    rec.status = rewards.won && a.kind === 'wild' ? 'docilize' : 'done';
    db.insertBattle(rec, rec.created);
    ctx.dirty = true;
    return { battle: { id: rec.id, setup }, result: Object.assign(outcome(b), { rewards, canDocilize: rec.status === 'docilize' }) };
  };

  // docilização: o sorteio é do servidor; se o monstro recusar, a revanche também
  C['battle.docilize'] = (ctx, a) => {
    const p = need(ctx);
    const rec = ownBattle(ctx, a.battleId);
    if (rec.kind !== 'wild' || rec.status !== 'docilize') fail(409, 'Não há monstro para docilizar nesta batalha.');
    const potion = oneOf(a.potion, G.POTION_IDS, 'Poção');
    if (!(p.potions[potion] > 0)) fail(409, 'Você não tem essa poção.');
    p.potions[potion]--;
    ctx.dirty = true;
    const wild = rec.setup.teamB[0];
    const chance = G.docilityChance(wild) * G.POTIONS[potion].efficacy;
    if (rand() < chance) {
      const mon = Object.assign(clone(wild), { hpFrac: E.refightHpFrac, ko: false, xp: 0, battles: 0, wins: 0 });
      if (p.monsters[mon.id]) mon.id = newId('m');
      const where = addMonster(p, mon);
      p.stats.docilized++;
      rec.status = 'docilized';
      db.saveBattle(rec);
      return { success: true, monster: mon, where };
    }
    // recusou: volta a lutar com 15% da vida (mesma arena, mesmo estado)
    const b = replay(rec);
    b.refight(E.refightHpFrac);
    G.runToEnd(b);
    rec.refights++;
    persistHp(p, b);
    rec.status = b.winner === 0 ? 'docilize' : 'escaped';
    db.saveBattle(rec);
    return { success: false, refight: Object.assign(outcome(b), { canDocilize: rec.status === 'docilize' }) };
  };
  C['battle.release'] = (ctx, a) => {
    need(ctx);
    const rec = ownBattle(ctx, a.battleId);
    if (rec.status === 'docilize') { rec.status = 'released'; db.saveBattle(rec); }
    return {};
  };

  // ---------- Arena de Testes: gera e simula no servidor, não mexe no progresso ----------
  C['dev.sandbox.teams'] = (ctx, a) => {
    const rng = G.makeRng(newSeed());
    return { A: sandboxTeam(ctx.p, a.A, rng), B: sandboxTeam(ctx.p, a.B, rng) };
  };
  C['dev.sandbox.watch'] = (ctx, a) => {
    const A = sandboxTeamArg(a.A), B = sandboxTeamArg(a.B);
    return { setup: { teamA: A, teamB: B, biome: checkBiome(a.biome), mode: 'test', bonds: sandboxBonds(A, a.bond), seed: newSeed() } };
  };
  C['dev.sandbox.simulate'] = (ctx, a) => {
    const n = int(a.n, 'Quantidade', 1, SANDBOX_MAX_SIMS);
    const biome = checkBiome(a.biome);
    const fixed = !a.fresh ? { A: sandboxTeamArg(a.teamA), B: sandboxTeamArg(a.teamB) } : null;
    const rng = G.makeRng(newSeed());
    const res = { n: 0, winsA: 0, time: 0, timeouts: 0, reactions: {}, crits: 0, joint: 0, dodges: 0, props: 0, uses: {}, fresh: !!a.fresh, famWins: {}, famGames: {} };
    for (let i = 0; i < n; i++) {
      const A = fixed ? clone(fixed.A) : sandboxTeam(ctx.p, a.A, rng);
      const B = fixed ? clone(fixed.B) : sandboxTeam(ctx.p, a.B, rng);
      const b = G.simulateBattle({ teamA: A, teamB: B, biome, seed: rng.int(1, 2e9), bonds: sandboxBonds(A, a.bond) });
      res.n++;
      if (b.winner === 0) res.winsA++;
      if (b.endReason === 'time') res.timeouts++;
      res.time += b.fightTime;
      for (const k in b.stats.reactions) res.reactions[k] = (res.reactions[k] || 0) + b.stats.reactions[k];
      for (const k in b.stats.abilityUses) res.uses[k] = (res.uses[k] || 0) + b.stats.abilityUses[k];
      res.crits += b.stats.crits; res.joint += b.stats.joint; res.dodges += b.stats.dodges; res.props += b.stats.propUses;
      for (const f of b.realFighters()) {
        res.famGames[f.family] = (res.famGames[f.family] || 0) + 1;
        if (f.side === b.winner) res.famWins[f.family] = (res.famWins[f.family] || 0) + 1;
      }
    }
    return { sim: res };
  };
  for (const k of Object.keys(C)) if (k.startsWith('dev.')) C[k].dev = true;
  // comandos que só leem (não precisam de transação de escrita)
  const READ_ONLY = new Set(['state', 'trainers.list', 'dev.sandbox.teams', 'dev.sandbox.watch', 'dev.sandbox.simulate']);

  return {
    // executa um comando para a conta; devolve { ...resposta, state }
    run(account, cmd, args) {
      const h = Object.prototype.hasOwnProperty.call(C, cmd) ? C[cmd] : null;
      if (!h || (h.dev && !dev)) fail(404, 'Comando desconhecido.');
      const argv = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
      const exec = () => {
        const ctx = { account, p: db.loadPlayer(account.id), dirty: false };
        const out = h(ctx, argv) || {};
        if (ctx.dirty && ctx.p) db.savePlayer(account.id, ctx.p, Date.now());
        out.state = ctx.p;
        return out;
      };
      return READ_ONLY.has(cmd) ? exec() : db.tx(exec);
    },
    // monstros da tela inicial (só enfeite, mas também gerados aqui)
    showcase() {
      const rng = G.makeRng(newSeed());
      const out = [];
      for (let i = 0; i < 6; i++) out.push(clone(G.generateMonster({ family: G.FAMILY_IDS[(i * 3 + Math.floor(rng() * 11)) % G.FAMILY_IDS.length], level: 1, rng })));
      return out;
    },
  };
}

module.exports = { createGame };
