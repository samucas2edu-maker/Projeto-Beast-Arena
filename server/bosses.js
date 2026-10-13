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
//  - Caçada aos Soberanos (v0.33, depois de vencer A Verdade): todo
//    dia um chefe sorteado (qualquer Soberano ou Boss Global; desde a
//    v0.35 o mesmo para todos os jogadores) volta no nível da caçada, e
//    cada jogador o enfrenta sozinho (até 3 monstros); um por dia,
//    energia por tentativa, e o docilizado já vem nesse nível
//    (hunt.info/hunt.fight; a caçada também fica na lista de eventos).
//    Desde a v0.49.1 a caçada tem a área própria (hunt.go leva até lá e
//    hunt.leave, ou a saída do mapa, traz de volta): o chefe de sempre,
//    no mapa dele, fica só com a luta de sempre, no nível dele.
// =============================================================

const { capturedRegional, asCreature, bossSummonSpecs, huntBossSpec } = require('./content');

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
        const mons = takeMons(p, mb.monsterIds, quota[i] || 1, uids);
        // teto das lutas (conferido ao entrar na sala; aqui de novo): quem não pode, fica de fora
        if (mons.length && G.levelCapIssue(mons.map((x) => x.m), [{ level: bossLevel(def) }])) return;
        if (mons.length) list.push({ accountId: mb.accountId, p, mons });
      });
      if (!list.length || (def.type === 'global' && list.length < def.players[0])) return null;
      if (def.type === 'regional' && list.length !== 1) return null;
      // a luta vai acontecer: cada um paga a energia (a transação desfaz tudo se algo falhar)
      for (const x of list) { H.progress.spendEnergy(x.p, G.ENERGY.cost[def.type], 'enfrentar ' + def.name); H.progress.dailyTask(x.p, 'bossFight'); }
      const bossMon = def.type === 'regional' ? sovereign(list[0].p, def) : def.mon;
      const spec = { hp: def.hp, dmg: def.dmg, cc: def.cc, mechanics: def.mechanics, phases: def.phases };
      // Canto dos Ecos (v0.32): os chefes que ele pode chamar vão na montagem (o aparelho chama o mesmo eco)
      if (def.summons && def.summons.length) spec.summons = bossSummonSpecs(G, C().bosses, def);
      const { b, setup } = simulateFight(def, mapId, list, bossMon, spec, uids);
      const won = b.winner === 0;
      const result = H.outcome(b);
      const out = {};
      for (const x of list) {
        const r = settle(def, mapId, x, b, won, bossMon, null);
        db.savePlayer(x.accountId, x.p, Date.now());
        H.watchFight(x.accountId, b.time);   // a luta passa inteira na tela (v0.45)
        out[x.accountId] = { state: x.p, rewards: r.rewards, notes: r.notes, newTraits: r.newTraits, monsterIds: x.mons.map((mm) => mm.copy.id) };
      }
      return { setup, result, won, duration: b.time, members: out };
    });
  }
  // os monstros que o jogador leva (da equipe ativa, sem repetir, sem nocaute; até `max`), cada um com uma cópia para
  // a luta (o mesmo id em dois jogadores quebraria a luta: vida, vínculos)
  function takeMons(p, ids, max, uids) {
    const mons = [];
    for (const id of ids) {
      if (mons.length >= max) break;
      if (typeof id !== 'string' || !has(p.monsters, id) || !p.team.includes(id) || mons.some((x) => x.m.id === id)) continue;
      const m = p.monsters[id];
      if (m.ko || !(m.hpFrac > 0)) continue;
      const copy = H.clone(m);
      if (uids.has(copy.id)) copy.id = H.newId('m');
      uids.add(copy.id);
      mons.push({ m, copy });
    }
    return mons;
  }
  // a luta: os monstros de cada jogador contra o chefe (bossMon com o spec: vida, dano, comportamentos), simulada aqui
  function simulateFight(def, mapId, list, bossMon, spec, uids) {
    // comida com bônus do Cozinheiro: cada um nos próprios monstros (gasta uma das lutas dela)
    for (const x of list) x.food = H.jobs.foodFor(x.p, x.mons.map((mm) => mm.copy));
    const boss = Object.assign(H.clone(bossMon), { hpFrac: 1, ko: false, boss: spec });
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
    return { b: H.simulate(setup), setup };
  }
  // o que um jogador leva da luta (x.p muda aqui; quem chama grava): vida dos monstros, experiência, prêmio, conquistas,
  // missões e a chance de docilizar. hunt: a Caçada do dia ({ day, level }): o prêmio é o da caçada, o Soberano de
  // sempre continua guardado (sem espera de volta) e o docilizado vem no nível da caçada
  function settle(def, mapId, x, b, won, bossMon, hunt) {
    const { p } = x;
    const notes = [];
    let rewards = null;
    const xpTotal = G.xpForEnemy(bossMon.level) * (def.type === 'global' && !hunt ? 6 : 4);
    const { chance: potion, sure } = G.bossPotions(def.type);
    p.stats.battles++;
    const xp = [];
    const xpB = won ? H.progress.xpBonus(p) : null;
    const xpMult = xpB ? xpB.mult : 1;
    // XP pela diferença de nível (v0.24): o chefe comparado ao monstro mais fraco que este jogador levou
    const teamMin = Math.min(...x.mons.map((mm) => mm.m.level));
    const gapMult = G.levelXpMult(teamMin, bossMon.level);
    const newTraits = [];
    for (const mm of x.mons) {
      const f = b.realFighters(0).find((ff) => ff.uid === mm.copy.id);
      const m = mm.m;
      m.ko = f.ko;
      m.hpFrac = f.ko ? 0 : G.clamp(f.hp / f.maxHp, 0.01, 1);
      m.battles = (m.battles || 0) + 1;
      // traços de batalha (v0.43): os feitos desta luta contra o chefe e o que aprendeu com eles
      H.progress.fitTraits(p, m);
      H.progress.recordDeeds(m, f, { won, boss: true, pack: false, time: b.fightTime || 0 });
      H.progress.learnFromDeeds(p, m, newTraits);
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
      if (def.type === 'regional' && !hunt) {
        if (!p.bossAt) p.bossAt = {};
        p.bossAt[def.id] = Date.now();
      }
      // bônus da Loja de Cristais valem também contra chefes (ouro do prêmio, DNA e XP)
      const gm = H.progress.boostMult(p, 'gold');
      const base = (hunt ? huntRewards(def) : def.rewards) || {};
      const got = H.progress.applyRewards(p, gm > 1 && base.gold ? Object.assign({}, base, { gold: Math.round(base.gold * gm) }) : base, null, (hunt ? 'caçada: ' : 'chefe: ') + def.name);
      const [dBase, dLevel] = E.bossDna[def.type];
      const dna = Math.round((dBase + dLevel * bossMon.level) * H.progress.boostMult(p, 'dna'));
      H.progress.gainDna(p, dna);
      got.push('+' + dna + ' DNA');
      // cristais (v0.36): na primeira vitória, pelo nível do chefe; nas outras (fora da caçada, que tem o prêmio dela),
      // uma chance que sobe com o nível dele
      const [crBase, crLevel] = E.bossFirstCrystals[def.type] || [0, 0];
      const firstCr = first ? Math.round(crBase + crLevel * bossMon.level) : 0;
      if (firstCr) { H.progress.gainCrystals(p, firstCr, 'primeira vitória: ' + def.name); got.push('+' + firstCr + ' cristais (primeira vitória)'); }
      else if (!hunt) {
        const wc = G.winCrystals(bossMon.level, 'boss');
        if (H.rand() < wc.chance) { H.progress.gainCrystals(p, wc.n, 'chefe: ' + def.name); got.push('+' + wc.n + ' cristais'); }
      }
      const boosts = H.progress.boostWin(p);
      const passGot = H.progress.passXp(p, 'boss');
      H.progress.seen(p, bossMon);
      // profissões: receita que cai do chefe e o que o Caçador extrai dele
      const rc = H.jobs.recipeDrop(p, def.type, bossMon.level, H.rand);
      if (rc) got.push(G.ITEMS[rc].name);
      const extract = H.jobs.trapperExtract(p, [bossMon], H.rand);
      if (extract) { for (const [id, n] of Object.entries(extract.items)) got.push('+' + n + ' ' + G.ITEMS[id].name + ' (Caçador)'); notes.push(...extract.notes); }
      // a caçada do dia acabou (um chefe por dia); conta para as conquistas
      if (hunt) {
        p.hunt = { day: hunt.day, done: true, boss: def.id, at: Date.now() };
        if (!p.hunted) p.hunted = {};
        p.hunted[def.id] = (p.hunted[def.id] || 0) + 1;
        p.stats.hunts = (p.stats.hunts || 0) + 1;
        p.stats.huntKinds = Object.keys(p.hunted).length;
        notes.push('Caçada aos Soberanos de hoje concluída: ' + def.name + ' (nível ' + hunt.level + '). Amanhã tem outro chefe.');
      }
      // chance de docilizar: só com a poção especial, uma vez, logo depois da vitória (na caçada, no nível dela);
      // a garantida (sure, Loja de Cristais) docila com certeza
      let capture = null;
      const owned = def.type === 'global' && Object.values(p.monsters).some((m) => m.origin && m.origin.boss === def.id);
      if (def.capture > 0 && potion && !owned) {
        p.capture = { boss: def.id, type: def.type, until: Date.now() + CAPTURE_MS, mon: def.type === 'regional' ? H.clone(bossMon) : null, level: hunt ? hunt.level : undefined };
        capture = { potion, have: p.potions[potion] || 0, chance: def.capture * G.POTIONS[potion].efficacy, until: p.capture.until, level: hunt ? hunt.level : undefined,
          sure: sure ? { potion: sure, have: p.potions[sure] || 0, chance: 1 } : undefined };
      }
      if (def.type === 'regional' && !hunt) delete p.sovereigns[def.id];   // da próxima vez, outro Soberano
      // A Verdade vencida pela primeira vez: a Caçada aos Soberanos abre
      const hc = huntCfg();
      if (first && hc && def.id === hc.unlock) notes.push('Nova missão diária: Caçada aos Soberanos! Todo dia um chefe do vale volta no nível ' + hc.level + ' (veja no Diário).');
      rewards = { xp, xpBonus: xpB.parts, got, first, capture, owned, boosts, food: x.food || undefined, extract: extract || undefined,
        passXp: passGot || undefined, pass: passGot && H.season ? H.season.progressOf(p) : undefined,
        xpLevel: gapMult < 1 ? { min: teamMin, mult: gapMult } : undefined, hunt: hunt ? { level: hunt.level } : undefined };
      H.story.event(p, { type: 'defeat', kind: 'boss', boss: def.id, map: mapId, family: bossMon.family, element: bossMon.element }, notes, { map: mapId });
    } else p.stats.losses++;
    H.story.event(p, { type: 'items' }, notes, null);   // missões de juntar itens
    notes.push(...H.progress.check(p));
    return { rewards, notes, newTraits };
  }

  // ---------------- Caçada aos Soberanos (v0.33) ----------------
  // Depois de vencer A Verdade pela primeira vez (mundo.json › cacada.unlock), todo dia um chefe do vale (qualquer
  // Soberano ou Boss Global) volta no nível da caçada (90): cada jogador o enfrenta sozinho (até 3 monstros da equipe
  // ativa), por 60 de energia a tentativa. Vencendo, a caçada do dia acaba (um chefe por dia) e dá para tentar
  // docilizar o chefe com a poção especial: ele já vem no nível da caçada. O chefe do dia é o MESMO PARA TODOS (v0.35,
  // pedido do dono do jogo): sai de um sorteio por ciclo, igual em todo o servidor (a cada ciclo de N dias, N chefes,
  // passam todos, numa ordem embaralhada); nada fica guardado (o mesmo dia tem sempre o mesmo chefe, e o Soberano do
  // dia é o mesmo monstro, com as mesmas cores, para todo mundo).
  // Os Bosses Globais (feitos para grupos) usam a vida e o dano de "cacada" (bosses.json): a versão para uma equipe solo.
  // A área da caçada (v0.49.1, pedido do dono do jogo: "a caçada ao soberano deveria ser pela aba eventos, clicando em
  // um botão e sendo teleportado para o lugar e deveria ter uma área própria, não dividir a mesma área do boss
  // padrão"): até a v0.49 a caçada era no mapa do chefe, a pé, junto com o chefe de sempre. Agora é no mapa de
  // mundo.json › cacada.map (privado: uma cópia por jogador ou grupo), com o chefe do dia em (x, y) e o chão e a música
  // da região dele (server/world.js); hunt.go leva até lá (de qualquer lugar, guardando a volta em p.huntBack) e
  // hunt.leave, ou a saída do mapa (huntExit), traz de volta. O chefe de sempre, no mapa dele, só tem a luta de sempre.
  const DAY_MS = 86400e3;
  const huntCfg = () => C().world.cacada || null;
  const huntArea = () => { const c = huntCfg(); return c && c.map && C().maps[c.map] ? C().maps[c.map] : null; };
  // (v0.47.1) a conta de teste do administrador (p.adminUnlock, mod.unlockAll) já tem a caçada aberta
  const huntOpen = (p) => { const c = huntCfg(); return !!(c && (p.adminUnlock || (p.bosses && p.bosses[c.unlock] > 0))); };
  const lastHunt = new Map();   // conta -> hora da última luta da caçada (uma simulação a cada HUNT_GAP)
  const HUNT_GAP = 3000;
  // p: o progresso de quem pergunta (null: só o chefe do dia, para o mundo)
  function huntToday(p, now) {
    const c = huntCfg();
    const ids = Object.keys(C().bosses).sort();
    const dayN = Math.floor(now / DAY_MS);          // dia UTC, o mesmo de progress.dayOf
    const cycle = Math.floor(dayN / ids.length);
    const rng = G.makeRng(G.hashString('cacada:' + cycle));   // sem a conta: o mesmo sorteio para todos
    const order = ids.slice();
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
    const day = H.progress.dayOf(now);
    return { day, boss: order[dayN % ids.length], done: !!(p && p.hunt && p.hunt.day === day && p.hunt.done), resetsAt: (dayN + 1) * DAY_MS, level: c.level, energy: c.energy };
  }
  // o chefe do dia na área da caçada (server/world.js: hooks.huntBoss): a aparência, o nome e a região de onde ele
  // vem (o chão e a música da área são os dela)
  function huntBoss(now) {
    const c = huntCfg();
    if (!c || !huntArea()) return null;
    const t = huntToday(null, now), def = C().bosses[t.boss], home = C().maps[def.map];
    return { day: t.day, boss: def.id, name: def.name, type: def.type, level: t.level, mon: huntMon(t, def),
      biome: home.biome, music: home.music || home.biome };
  }
  // está na área da caçada agora? (w: world.presence)
  const inHuntArea = (w) => { const a = huntArea(); return !!(a && w && w.map === a.id); };
  // para onde a saída da área leva: de volta para onde o jogador estava quando veio (p.huntBack), ou para a vila
  function huntBackOf(p) {
    const a = huntArea(), b = p && p.huntBack;
    if (b && typeof b.map === 'string' && has(C().maps, b.map) && (!a || b.map !== a.id) && Number.isInteger(b.x) && Number.isInteger(b.y)) return { map: b.map, x: b.x, y: b.y };
    const v = C().maps[C().world.recallMap];
    return { map: v.id, x: v.spawn[0], y: v.spawn[1] };
  }
  // a saída do mapa da caçada (o portal do sul; server/world.js): grava a volta e diz para onde
  function huntExit(accountId) {
    return db.tx(() => {
      const p = db.loadPlayer(accountId);
      if (!p || p.phase !== 'playing') return null;
      const to = huntBackOf(p);
      delete p.huntBack;
      p.world = { map: to.map, x: to.x, y: to.y, channel: 1 };
      db.savePlayer(accountId, p, Date.now());
      return to;
    });
  }
  // prêmio da caçada: o de mundo.json › cacada e os materiais do próprio chefe (sem as insígnias, que já vêm na caçada)
  function huntRewards(def) {
    const r = H.clone(huntCfg().rewards || {});
    for (const [id, n] of Object.entries((def.rewards && def.rewards.items) || {})) {
      if (id === 'bossToken') continue;
      if (!r.items) r.items = {};
      r.items[id] = (r.items[id] || 0) + n;
    }
    return r;
  }
  // o chefe da caçada: o Soberano é sorteado como os outros (pelo dia: o mesmo monstro para todos), o Boss Global é o
  // de sempre; os dois no nível da caçada
  function huntMon(t, def) {
    let m;
    if (def.type === 'regional') {
      const sp = def.spec, seed = G.hashString('cacada:' + t.day + ':' + def.id);
      m = H.clone(G.generateMonster({ family: sp.family, element: sp.element, level: t.level, biome: sp.biome, rng: G.makeRng(seed) }));
      m.tint = G.rollBossTint(G.makeRng(G.hashString('cores:' + seed)));
      m.size = sp.size;
      if (def.model) asCreature(G, m, def.model);
    } else m = H.clone(def.mon);
    m.id = 'cacada_' + def.id;
    m.name = def.name;
    m.level = t.level;
    m.xp = 0;
    return m;
  }
  // o que a tela mostra da caçada de hoje (painel e diário). here: onde o jogador está (world.presence); boss.map é a
  // terra do chefe (o chão, a música e a arena da luta são os dela) e area, a área da caçada (v0.49.1), onde se caça
  function huntView(p, here) {
    if (!huntOpen(p)) return null;
    const t = huntToday(p, Date.now()), def = C().bosses[t.boss], area = huntArea();
    const { chance: potion, sure } = G.bossPotions(def.type);
    return {
      day: t.day, done: t.done, resetsAt: t.resetsAt, level: t.level, energy: t.energy, max: MAX_MONSTERS,
      boss: { id: def.id, name: def.name, type: def.type, map: def.map, mapName: C().maps[def.map].name, mon: huntMon(t, def), hint: def.hint, mechanics: mechanicList(def) },
      area: area ? { map: area.id, name: area.name } : null,
      here: inHuntArea(here), rewards: huntRewards(def),
      potion, have: potion ? p.potions[potion] || 0 : 0, capture: def.capture,
      sure, sureHave: sure ? p.potions[sure] || 0 : 0,   // a garantida (Loja de Cristais): 100%
      owned: def.type === 'global' && Object.values(p.monsters).some((m) => m.origin && m.origin.boss === def.id),
      hunts: (p.stats && p.stats.hunts) || 0,
    };
  }
  // a caçada no Diário: na área da caçada, a seta aponta o chefe do dia; fora dela não há seta (o botão "Ir para a
  // Caçada" leva até lá)
  function huntLog(p, here) {
    const v = huntView(p, here);
    if (!v) return null;
    const c = huntCfg();
    return {
      id: 'cacada', name: 'Caçada aos Soberanos', daily: true, hunt: v,
      desc: 'Todo dia um chefe do vale volta no nível ' + v.level + ', o mesmo para todos os jogadores: enfrente-o sozinho (até ' + MAX_MONSTERS + ' monstros, ' + v.energy + ' de energia por tentativa) e tente docilizá-lo. Um chefe por dia.',
      main: false, done: false, step: 0, steps: 1, n: v.done ? 1 : 0, count: null,
      stepDesc: v.done ? 'Feita hoje! Amanhã tem outro chefe.' : 'Chefe de hoje: ' + v.boss.name + ' (nível ' + v.level + ')' + (v.area ? ', no ' + v.area.name : ''),
      target: v.done || !v.area ? null : { type: 'defeat', npc: null, map: v.area.map, item: null, recipe: null, job: null },
      guide: v.done || !v.here ? null : { x: c.x, y: c.y, label: v.boss.name },
      started: 0, finished: 0, rewards: v.rewards || {},
    };
  }
  // a luta da caçada (comando: o jogador está na área da caçada, e o painel da caçada chama)
  function huntFight(ctx, a) {
    const p = H.need(ctx);
    H.needFightOver(ctx);   // a tentativa de antes ainda está na tela (v0.45: sem pular)
    const c = huntCfg();
    if (!c) fail(404, 'A caçada não está aberta neste mundo.');
    const unlock = C().bosses[c.unlock];
    if (!huntOpen(p)) fail(409, 'A Caçada aos Soberanos abre depois de vencer ' + (unlock ? unlock.name : 'o último chefe') + ' pela primeira vez.');
    const now = Date.now();
    const t = huntToday(p, now);
    if (t.done) fail(409, 'Você já caçou hoje. Amanhã tem outro chefe.');
    const def = C().bosses[t.boss];
    const w = H.needWorld(ctx);
    // (v0.49.1) só na área da caçada: o chefe de sempre, no mapa dele, não é o da caçada
    if (!inHuntArea(w)) fail(409, 'O chefe de hoje é ' + def.name + ': a caçada é no ' + (huntArea() ? huntArea().name : 'Campo da Caçada') + '. Use "Ir para a Caçada" na aba Eventos.');
    if (p.encounter) fail(409, 'Termine ou saia do encontro atual antes.');
    if (now - (lastHunt.get(ctx.account.id) || 0) < HUNT_GAP) fail(429, 'Espere um pouco antes de caçar de novo.');
    const team = pickTeam(p, a.monsters);
    // teto das lutas: o chefe no máximo 10 níveis acima do monstro mais fraco que entra
    H.levelCapFail(team, [{ level: t.level }]);
    H.progress.needEnergy(p, t.energy, 'a caçada');
    lastHunt.set(ctx.account.id, now);
    H.progress.spendEnergy(p, t.energy, 'caçada: ' + def.name);
    H.progress.dailyTask(p, 'bossFight');
    const uids = new Set();
    const x = { accountId: ctx.account.id, p, mons: takeMons(p, team.map((m) => m.id), MAX_MONSTERS, uids) };
    const bossMon = huntMon(t, def);
    const { b, setup } = simulateFight(def, def.map, [x], bossMon, huntBossSpec(G, C().bosses, def, t.level), uids);
    const won = b.winner === 0;
    const r = settle(def, def.map, x, b, won, bossMon, { day: t.day, level: t.level });
    H.watchFight(ctx.account.id, b.time);
    ctx.dirty = true;
    ctx.after = () => H.world.battleStarted(ctx.account.id);   // "em combate" no mapa enquanto a luta passa na tela
    return { battle: { id: H.newId('hunt'), setup }, result: H.outcome(b), won, boss: def.name, bossId: def.id, type: def.type, hunt: { level: t.level },
      yours: x.mons.map((mm) => mm.copy.id), rewards: r.rewards, notes: r.notes, newTraits: r.newTraits };
  }

  // o que o painel do chefe mostra para este jogador (o Soberano dele, a espera e a poção). Desde a v0.49.1 a caçada
  // não aparece aqui: ela tem a área própria, e o chefe de sempre, no mapa dele, é só o de sempre, no nível dele
  function info(p, def) {
    const { chance: potion, sure } = G.bossPotions(def.type);
    const mon = def.type === 'regional' ? sovereign(p, def) : def.mon;
    return {
      id: def.id, type: def.type, name: def.name, mon: H.clone(mon), hint: def.hint,
      mechanics: mechanicList(def), players: def.players, rewards: def.rewards,
      cooldown: Math.max(0, cooldownLeft(p, def)), wins: (p.bosses && p.bosses[def.id]) || 0,
      potion, have: potion ? p.potions[potion] || 0 : 0, capture: def.capture,
      sure, sureHave: sure ? p.potions[sure] || 0 : 0,   // a garantida (Loja de Cristais): 100%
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
    // docilizar o chefe vencido (uma tentativa por vitória, só com a poção especial: a comum, na sorte, ou a
    // garantida da Loja de Cristais, que docila sempre)
    Cmd['boss.docilize'] = (ctx, a) => {
      const p = H.need(ctx);
      H.needFightOver(ctx);   // a luta contra o chefe ainda está na tela (v0.45: sem pular)
      const cap = p.capture;
      if (!cap || !(cap.until > Date.now())) { if (cap) { p.capture = null; ctx.dirty = true; ctx.keepOnFail = true; } fail(409, 'Não há chefe para docilizar agora.'); }
      const def = has(C().bosses, cap.boss) ? C().bosses[cap.boss] : null;
      if (!def) { p.capture = null; ctx.dirty = true; ctx.keepOnFail = true; fail(409, 'Esse chefe não existe mais.'); }
      const potion = H.oneOf(a.potion, G.POTION_IDS, 'Poção');
      const pot = G.POTIONS[potion];
      if (pot.boss !== def.type) fail(409, def.type === 'global' ? 'Só a Poção Celeste (ou a Celeste Garantida) consegue docilizar um Boss Global.' : 'Só a Poção Soberana (ou a Soberana Garantida) consegue docilizar um Soberano.');
      if (!(p.potions[potion] > 0)) fail(409, 'Você não tem ' + pot.name + '.');
      if (def.type === 'global' && Object.values(p.monsters).some((m) => m.origin && m.origin.boss === def.id)) fail(409, 'Você já tem ' + def.name + '.');
      p.potions[potion]--;
      H.progress.dailyTask(p, 'tame');   // missão diária: tentar docilizar
      p.capture = null;
      ctx.dirty = true;
      // a garantida (v0.40, comprada com cristais) não passa pelo sorteio: nenhuma compra com cristais depende de sorte
      if (!G.tameSucceeds(pot, def.capture * pot.efficacy, H.rand())) return { success: false, name: def.name };
      const mon = def.type === 'regional' ? capturedRegional(G, def.id, cap.mon) : H.clone(def.captured);
      mon.id = H.newId('m');
      mon.name = def.name;
      mon.caught = true;   // (v0.46) docilizado com poção: conta na trava das trocas
      // vencido na Caçada aos Soberanos: já vem no nível da caçada
      if (Number.isInteger(cap.level) && cap.level > 0 && cap.level <= G.MAX_LEVEL) { mon.level = cap.level; mon.xp = 0; }
      // nível máximo de docilização (v0.36): nenhum chefe vem acima do 90
      if (mon.level > G.CAPTURE_MAX_LEVEL) { mon.level = G.CAPTURE_MAX_LEVEL; mon.xp = 0; }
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
    // Caçada aos Soberanos: o chefe de hoje (o painel e o diário; de qualquer lugar)
    Cmd['hunt.info'] = (ctx) => {
      const p = H.need(ctx);
      const v = huntView(p, H.world.presence(ctx.account.id));
      if (!v) { const c = huntCfg(), u = c && C().bosses[c.unlock]; fail(409, 'A Caçada aos Soberanos abre depois de vencer ' + (u ? u.name : 'o último chefe') + ' pela primeira vez.'); }
      return { hunt: v };
    };
    // Caçada aos Soberanos: a luta (na área da caçada, sozinho, com até 3 monstros da equipe ativa)
    Cmd['hunt.fight'] = huntFight;
    // (v0.49.1) "Ir para a Caçada" (aba Eventos, painel da caçada, Diário): leva de qualquer lugar até a área da
    // caçada, de graça, e guarda de onde o jogador veio (a saída leva de volta para lá)
    Cmd['hunt.go'] = (ctx) => {
      const p = H.need(ctx);
      const c = huntCfg(), area = huntArea();
      if (!c || !area) fail(404, 'A caçada não está aberta neste mundo.');
      const unlock = C().bosses[c.unlock];
      if (!huntOpen(p)) fail(409, 'A Caçada aos Soberanos abre depois de vencer ' + (unlock ? unlock.name : 'o último chefe') + ' pela primeira vez.');
      if (huntToday(p, Date.now()).done) fail(409, 'Você já caçou hoje. Amanhã tem outro chefe.');
      if (p.encounter) fail(409, 'Termine ou saia do encontro antes.');
      const w = H.needWorld(ctx);
      if (inHuntArea(w)) fail(409, 'Você já está no ' + area.name + '.');
      if (!H.world.canRecall(ctx.account.id)) fail(429, 'Espere um pouco para viajar de novo.');
      p.huntBack = { map: w.map, x: w.x, y: w.y };
      p.world = { map: area.id, x: area.spawn[0], y: area.spawn[1], channel: 1 };
      p.talk = null;
      ctx.dirty = true;
      ctx.after = () => { H.world.markRecall(ctx.account.id); H.world.teleport(ctx.account.id, area.id, area.spawn[0], area.spawn[1]); };
      return { map: area.id };
    };
    // (v0.49.1) sair da área da caçada: de volta para onde o jogador estava quando veio (o mesmo da saída do mapa)
    Cmd['hunt.leave'] = (ctx) => {
      const p = H.need(ctx);
      const area = huntArea();
      if (!inHuntArea(H.needWorld(ctx))) fail(409, 'Você não está no ' + (area ? area.name : 'Campo da Caçada') + '.');
      if (p.encounter) fail(409, 'Termine ou saia do encontro antes.');
      const to = huntBackOf(p);
      delete p.huntBack;
      p.world = { map: to.map, x: to.x, y: to.y, channel: 1 };
      p.talk = null;
      ctx.dirty = true;
      ctx.after = () => H.world.teleport(ctx.account.id, to.map, to.x, to.y);
      return { map: to.map };
    };
  }

  return { check, fight, info, lookFor, register, shares, huntLog, huntView, huntToday, huntBoss, huntExit, READ_ONLY: ['hunt.info'] };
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
