'use strict';
// =============================================================
// Chefes (decididos aqui; o mundo, em server/world.js, cuida do
// chefe no mapa, da proximidade e da sala de espera do grupo):
//  - Boss Regional (Soberano): luta solo. O jogador leva até 3
//    monstros da equipe ativa. Cada jogador enfrenta o seu Soberano:
//    um monstro sorteado como os normais (família, nível e tamanho de
//    conteudo/bosses.json), maior e mais forte, guardado até ser
//    vencido (quem perde pode estudar o chefe e voltar preparado).
//    Depois de vencer, espera "cooldown" segundos para lutar de novo.
//  - Boss Global: só em grupo (2 a 6 jogadores). O chefe é fixo,
//    feito à mão. São 6 monstros no total, divididos entre os
//    jogadores (2 → 3+3, 3 → 2+2+2, 4 → 2+2+1+1...).
//  - Os dois têm comportamentos (ver bossMech em js/battle.js) que
//    pedem estratégia; a luta é uma só, simulada aqui, e todos
//    reproduzem a mesma montagem no aparelho.
//  - Vitória: experiência dividida entre os monstros de cada um,
//    recompensa do chefe, conquistas e missões ("defeat" com
//    "kind": "boss"), e uma chance de docilizar o chefe, só com a
//    poção especial (Soberana para regional, Celeste para global),
//    uma tentativa por vitória (boss.docilize).
// =============================================================

const { capturedRegional, asCreature, bossSummonSpecs } = require('./content');

const CAPTURE_MS = 10 * 60e3;   // tempo para tentar docilizar depois de vencer
const MAX_MONSTERS = 3;          // por jogador
const MAX_FIGHTERS = 6;          // por luta

// quantos monstros cada jogador leva num Boss Global (em ordem de entrada na sala)
function shares(n) {
  const base = Math.min(MAX_MONSTERS, Math.floor(MAX_FIGHTERS / n));
  const out = new Array(n).fill(base);
  let rest = Math.min(MAX_FIGHTERS, n * MAX_MONSTERS) - base * n;
  for (let i = 0; rest > 0; i++, rest--) out[i]++;
  return out;
}

function fmtWait(ms) {
  const m = Math.ceil(ms / 60e3);
  return m <= 1 ? '1 minuto' : m + ' minutos';
}

function createBosses(H) {
  const { db, G, fail, E } = H;
  const has = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const C = () => H.C();

  // o Soberano deste jogador: sorteado na primeira vez e guardado até ser vencido
  function sovereign(p, def) {
    if (!p.sovereigns) p.sovereigns = {};
    const sp = def.spec;
    let m = has(p.sovereigns, def.id) ? p.sovereigns[def.id] : null;
    if (!m || m.family !== sp.family || m.level !== sp.level || (sp.element && m.element !== sp.element)) {
      m = H.clone(G.generateMonster({ family: sp.family, element: sp.element, level: sp.level, biome: sp.biome, rng: G.makeRng(H.newSeed()) }));
      m.id = H.newId('b');
      m.tint = G.rollBossTint(G.makeRng(H.newSeed()));
      p.sovereigns[def.id] = m;
    }
    // as cores de cada Soberano (variação e toque próprios); os sorteados antes da v0.17 ganham as suas, tiradas do id
    if (!G.bossTintOk(m.tint)) m.tint = G.rollBossTint(G.makeRng(G.hashString(m.id)));
    m.name = def.name;
    m.size = sp.size;
    // criatura única (modelo e kit do chefe): vale também para Soberanos sorteados antes da v0.15
    if (def.model && (m.model !== def.model || m.abilities.basic !== G.BOSS_MODELS[def.model].kit[0])) asCreature(G, m, def.model);
    return m;
  }

  // aparência do Soberano deste jogador no mapa: a mesma criatura sorteada que ele enfrenta na luta e vê no
  // painel (sorteada e gravada aqui se ainda não existir). Boss Global: fixo, igual para todos (null).
  function lookFor(accountId, def) {
    if (!def || def.type !== 'regional') return null;
    return db.tx(() => {
      const p = H.upgrade(db.loadPlayer(accountId));
      if (!p || p.phase !== 'playing') return null;
      const before = JSON.stringify((p.sovereigns && has(p.sovereigns, def.id)) ? p.sovereigns[def.id] : null);
      const m = sovereign(p, def);
      if (JSON.stringify(m) !== before) db.savePlayer(accountId, p, Date.now());
      return H.clone(m);
    });
  }

  // monstros escolhidos (ids da equipe ativa, sem repetir, sem nocaute)
  function pickTeam(p, ids) {
    if (!Array.isArray(ids) || !ids.length || ids.length > MAX_MONSTERS) fail(400, 'Escolha de 1 a ' + MAX_MONSTERS + ' monstros da equipe.');
    const seen = new Set();
    return ids.map((id) => {
      if (typeof id !== 'string' || seen.has(id) || !has(p.monsters, id)) fail(404, 'Escolha monstros da sua equipe.');
      seen.add(id);
      const m = p.monsters[id];
      if (!p.team.includes(id)) fail(409, m.name + ' não está na equipe ativa.');
      if (m.ko || !(m.hpFrac > 0)) fail(409, m.name + ' está nocauteado. Cure com a Curandeira.');
      return m;
    });
  }

  const cooldownLeft = (p, def) => {
    const last = def.type === 'regional' && p.bossAt && has(p.bossAt, def.id) ? p.bossAt[def.id] : 0;
    return last ? last + def.cooldown * 1000 - Date.now() : 0;
  };

  // nível do chefe (o Soberano sorteado tem o nível da ficha; o Boss Global é fixo)
  const bossLevel = (def) => (def.type === 'regional' ? def.spec.level : def.mon.level) || 1;

  // o jogador pode entrar na luta com estes monstros?
  function check(account, def, monsterIds) {
    const p = H.upgrade(db.loadPlayer(account.id));
    if (!p || p.phase !== 'playing') fail(409, 'Comece o jogo com a sua equipe inicial antes.');
    if (p.encounter) fail(409, 'Termine ou saia do encontro atual antes.');
    const team = pickTeam(p, monsterIds);
    // teto das lutas: o chefe no máximo 10 níveis acima do monstro mais fraco que entra (LEVEL_CAP)
    H.levelCapFail(team, [{ level: bossLevel(def) }]);
    const wait = cooldownLeft(p, def);
    if (wait > 0) fail(409, def.name + ' ainda está se recuperando da última luta. Volte em ' + fmtWait(wait) + '.');
    H.progress.needEnergy(p, G.ENERGY.cost[def.type], 'enfrentar ' + def.name);
    return { names: team.map((m) => m.name) };
  }

  // members: [{ accountId, monsterIds }] (na ordem de entrada) — devolve null se não der para lutar
  function fight(def, mapId, members) {
    return db.tx(() => {
      const list = [];
      const uids = new Set();
      const quota = def.type === 'global' ? shares(members.length) : [MAX_MONSTERS];
      members.forEach((mb, i) => {
        const p = H.upgrade(db.loadPlayer(mb.accountId));
        if (!p || p.phase !== 'playing' || p.encounter || !Array.isArray(mb.monsterIds)) return;
        if (cooldownLeft(p, def) > 0) return;
        if (H.progress.energyOf(p).v < G.ENERGY.cost[def.type]) return;   // sem energia: fica de fora
        const mons = [];
        for (const id of mb.monsterIds) {
          if (mons.length >= (quota[i] || 1)) break;
          if (typeof id !== 'string' || !has(p.monsters, id) || !p.team.includes(id) || mons.some((x) => x.m.id === id)) continue;
          const m = p.monsters[id];
          if (m.ko || !(m.hpFrac > 0)) continue;
          // o mesmo id em dois jogadores quebraria a luta (vida, vínculos): garante ids únicos
          const copy = H.clone(m);
          if (uids.has(copy.id)) copy.id = H.newId('m');
          uids.add(copy.id);
          mons.push({ m, copy });
        }
        // teto das lutas (conferido ao entrar na sala; aqui de novo): quem não pode, fica de fora
        if (mons.length && G.levelCapIssue(mons.map((x) => x.m), [{ level: bossLevel(def) }])) return;
        if (mons.length) list.push({ accountId: mb.accountId, p, mons });
      });
      if (!list.length || (def.type === 'global' && list.length < def.players[0])) return null;
      if (def.type === 'regional' && list.length !== 1) return null;
      // a luta vai acontecer: cada um paga a energia (a transação desfaz tudo se algo falhar)
      for (const x of list) { H.progress.spendEnergy(x.p, G.ENERGY.cost[def.type], 'enfrentar ' + def.name); H.progress.dailyTask(x.p, 'bossFight'); }
      // comida com bônus do Cozinheiro: cada um nos próprios monstros (gasta uma das lutas dela)
      for (const x of list) x.food = H.jobs.foodFor(x.p, x.mons.map((mm) => mm.copy));
      const bossMon = def.type === 'regional' ? sovereign(list[0].p, def) : def.mon;
      const boss = Object.assign(H.clone(bossMon), { hpFrac: 1, ko: false, boss: { hp: def.hp, dmg: def.dmg, cc: def.cc, mechanics: def.mechanics, phases: def.phases } });
      // Canto dos Ecos (v0.32): os chefes que ele pode chamar vão na montagem (o aparelho chama o mesmo eco)
      if (def.summons && def.summons.length) boss.boss.summons = bossSummonSpecs(G, C().bosses, def);
      if (uids.has(boss.id)) boss.id = H.newId('b');
      const map = C().maps[mapId];
      const arena = H.arenaLayout(def.arena || (map && map.arena) || null);
      const teamA = [];
      for (const x of list) for (const mm of x.mons) teamA.push(mm.copy);
      // vínculos só entre monstros do mesmo jogador
      const bonds = {};
      for (const x of list) Object.assign(bonds, H.battleBonds(x.p, x.mons.map((mm) => mm.copy.id)));
      const setup = H.clone({
        teamA, teamB: [boss], biome: arena ? arena.biome : (map ? map.biome : 'forest'), mode: 'boss', bonds, seed: H.newSeed(), trainerName: def.name,
        arena, arenaSeed: arena ? arena.bgSeed : undefined, auras: H.auraMap(list.map((x) => [x.p, x.mons.map((mm) => mm.copy.id)])),
      });
      const b = H.simulate(setup);
      const won = b.winner === 0;
      const result = H.outcome(b);
      const out = {};
      const xpTotal = G.xpForEnemy(bossMon.level) * (def.type === 'global' ? 6 : 4);
      const potion = G.POTION_IDS.find((id) => G.POTIONS[id].boss === def.type) || null;
      for (const x of list) {
        const { p } = x;
        const notes = [];
        let rewards = null;
        p.stats.battles++;
        const xp = [];
        const xpB = won ? H.progress.xpBonus(p) : null;
        const xpMult = xpB ? xpB.mult : 1;
        // XP pela diferença de nível (v0.24): o chefe comparado ao monstro mais fraco que este jogador levou
        const teamMin = Math.min(...x.mons.map((mm) => mm.m.level));
        const gapMult = G.levelXpMult(teamMin, bossMon.level);
        for (const mm of x.mons) {
          const f = b.realFighters(0).find((ff) => ff.uid === mm.copy.id);
          const m = mm.m;
          m.ko = f.ko;
          m.hpFrac = f.ko ? 0 : G.clamp(f.hp / f.maxHp, 0.01, 1);
          m.battles = (m.battles || 0) + 1;
          if (!won) continue;
          m.wins = (m.wins || 0) + 1;
          const amount = Math.round(G.xpShare(xpTotal, x.mons.length) * (f.ko ? E.xpKoMult : 1) * xpMult * gapMult);
          const before = m.level;
          G.addXp(m, amount);
          H.progress.leveled(p, m);
          xp.push({ id: m.id, name: m.name, amount, before, after: m.level });
        }
        if (won) {
          p.stats.wins++;
          p.stats.bossWins++;
          if (!p.bosses) p.bosses = {};
          const first = !p.bosses[def.id];
          p.bosses[def.id] = (p.bosses[def.id] || 0) + 1;
          if (def.type === 'regional') {
            if (!p.bossAt) p.bossAt = {};
            p.bossAt[def.id] = Date.now();
          }
          // bônus da Loja de Cristais valem também contra chefes (ouro do prêmio, DNA e XP)
          const gm = H.progress.boostMult(p, 'gold');
          const base = def.rewards || {};
          const got = H.progress.applyRewards(p, gm > 1 && base.gold ? Object.assign({}, base, { gold: Math.round(base.gold * gm) }) : base, null, 'chefe: ' + def.name);
          const [dBase, dLevel] = E.bossDna[def.type];
          const dna = Math.round((dBase + dLevel * bossMon.level) * H.progress.boostMult(p, 'dna'));
          H.progress.gainDna(p, dna);
          got.push('+' + dna + ' DNA');
          const firstCr = first ? E.bossFirstCrystals[def.type] || 0 : 0;
          if (firstCr) { H.progress.gainCrystals(p, firstCr, 'primeira vitória: ' + def.name); got.push('+' + firstCr + ' cristais (primeira vitória)'); }
          const boosts = H.progress.boostWin(p);
          const passGot = H.progress.passXp(p, 'boss');
          H.progress.seen(p, bossMon);
          // profissões: receita que cai do chefe e o que o Caçador extrai dele
          const rc = H.jobs.recipeDrop(p, def.type, bossMon.level, H.rand);
          if (rc) got.push(G.ITEMS[rc].name);
          const extract = H.jobs.trapperExtract(p, [bossMon], H.rand);
          if (extract) { for (const [id, n] of Object.entries(extract.items)) got.push('+' + n + ' ' + G.ITEMS[id].name + ' (Caçador)'); notes.push(...extract.notes); }
          // chance de docilizar: só com a poção especial, uma vez, logo depois da vitória
          let capture = null;
          const owned = def.type === 'global' && Object.values(p.monsters).some((m) => m.origin && m.origin.boss === def.id);
          if (def.capture > 0 && potion && !owned) {
            p.capture = { boss: def.id, type: def.type, until: Date.now() + CAPTURE_MS, mon: def.type === 'regional' ? H.clone(bossMon) : null };
            capture = { potion, have: p.potions[potion] || 0, chance: def.capture * G.POTIONS[potion].efficacy, until: p.capture.until };
          }
          if (def.type === 'regional') delete p.sovereigns[def.id];   // da próxima vez, outro Soberano
          rewards = { xp, xpBonus: xpB.parts, got, first, capture, owned, boosts, food: x.food || undefined, extract: extract || undefined,
            passXp: passGot || undefined, pass: passGot && H.season ? H.season.progressOf(p) : undefined,
            xpLevel: gapMult < 1 ? { min: teamMin, mult: gapMult } : undefined };
          H.story.event(p, { type: 'defeat', kind: 'boss', boss: def.id, map: mapId, family: bossMon.family, element: bossMon.element }, notes, { map: mapId });
        } else p.stats.losses++;
        H.story.event(p, { type: 'items' }, notes, null);   // missões de juntar itens
        notes.push(...H.progress.check(p));
        db.savePlayer(x.accountId, p, Date.now());
        out[x.accountId] = { state: p, rewards, notes, monsterIds: x.mons.map((mm) => mm.copy.id) };
      }
      return { setup, result, won, duration: b.time, members: out };
    });
  }

  // o que o painel do chefe mostra para este jogador (o Soberano dele, a espera, a poção)
  function info(p, def) {
    const potion = G.POTION_IDS.find((id) => G.POTIONS[id].boss === def.type) || null;
    const mon = def.type === 'regional' ? sovereign(p, def) : def.mon;
    return {
      id: def.id, type: def.type, name: def.name, mon: H.clone(mon), hint: def.hint,
      mechanics: mechanicList(def), players: def.players, rewards: def.rewards,
      cooldown: Math.max(0, cooldownLeft(p, def)), wins: (p.bosses && p.bosses[def.id]) || 0,
      potion, have: potion ? p.potions[potion] || 0 : 0, capture: def.capture,
      energy: { cost: G.ENERGY.cost[def.type], have: H.progress.energyOf(p).v },
      owned: def.type === 'global' && Object.values(p.monsters).some((m) => m.origin && m.origin.boss === def.id),
    };
  }

  function register(Cmd) {
    // painel do chefe: precisa estar no mapa dele
    Cmd['boss.info'] = (ctx, a) => {
      const p = H.need(ctx);
      const def = typeof a.id === 'string' && has(C().bosses, a.id) ? C().bosses[a.id] : null;
      if (!def) fail(404, 'Chefe desconhecido.');
      const w = H.needWorld(ctx);
      if (w.map !== def.map) fail(409, 'Esse chefe não está neste mapa.');
      const had = p.sovereigns && has(p.sovereigns, def.id);
      const out = info(p, def);
      if (!had && def.type === 'regional') ctx.dirty = true;   // sorteou o Soberano agora: grava
      return { boss: out };
    };
    // docilizar o chefe vencido (uma tentativa por vitória, só com a poção especial)
    Cmd['boss.docilize'] = (ctx, a) => {
      const p = H.need(ctx);
      const cap = p.capture;
      if (!cap || !(cap.until > Date.now())) { if (cap) { p.capture = null; ctx.dirty = true; ctx.keepOnFail = true; } fail(409, 'Não há chefe para docilizar agora.'); }
      const def = has(C().bosses, cap.boss) ? C().bosses[cap.boss] : null;
      if (!def) { p.capture = null; ctx.dirty = true; ctx.keepOnFail = true; fail(409, 'Esse chefe não existe mais.'); }
      const potion = H.oneOf(a.potion, G.POTION_IDS, 'Poção');
      if (G.POTIONS[potion].boss !== def.type) fail(409, def.type === 'global' ? 'Só a Poção Celeste consegue docilizar um Boss Global.' : 'Só a Poção Soberana consegue docilizar um Soberano.');
      if (!(p.potions[potion] > 0)) fail(409, 'Você não tem ' + G.POTIONS[potion].name + '.');
      if (def.type === 'global' && Object.values(p.monsters).some((m) => m.origin && m.origin.boss === def.id)) fail(409, 'Você já tem ' + def.name + '.');
      p.potions[potion]--;
      H.progress.dailyTask(p, 'tame');   // missão diária: tentar docilizar
      p.capture = null;
      ctx.dirty = true;
      if (!(H.rand() < def.capture * G.POTIONS[potion].efficacy)) return { success: false, name: def.name };
      const mon = def.type === 'regional' ? capturedRegional(G, def.id, cap.mon) : H.clone(def.captured);
      mon.id = H.newId('m');
      mon.name = def.name;
      const where = H.addMonster(p, mon);
      p.stats.docilized++;
      H.progress.tamed(p, mon);
      const notes = H.questNotes(ctx, { type: 'docilize', map: def.map, family: mon.family, element: mon.element, boss: def.id });
      return { success: true, monster: mon, where, notes };
    };
    // desistir de docilizar
    Cmd['boss.release'] = (ctx) => {
      const p = H.need(ctx);
      if (p.capture) { p.capture = null; ctx.dirty = true; }
      return {};
    };
  }

  return { check, fight, info, lookFor, register, shares, READ_ONLY: [] };
}

// comportamentos do chefe para o painel (com a fase em que aparecem)
function mechanicList(def) {
  const out = [];
  const add = (list, below) => { for (const m of list || []) if (!out.some((o) => o.type === m.type && o.name === (m.name || null))) out.push({ type: m.type, name: m.name || null, below }); };
  add(def.mechanics, null);
  for (const ph of def.phases || []) add(ph.mechanics, ph.below);
  return out;
}

module.exports = { createBosses, shares, mechanicList };
