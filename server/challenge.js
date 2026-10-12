'use strict';
// =============================================================
// Ilha dos Desafios (v0.37, pedido do dono do jogo). Um mapa só para
// grupos de 2 ou mais jogadores (CHALLENGE_PLAYERS, js/data/world.js;
// cada grupo tem a sua cópia da ilha, como os estabelecimentos), onde
// todo monstro é um bando do nível 100, bem mais forte que os do
// continente (CHALLENGE em js/battle.js). Só o líder do grupo começa as
// lutas (o mundo confere, server/world.js) e a luta é sempre em grupo:
// quem do grupo está perto do líder entra, cada um com os primeiros
// monstros da equipe ativa que alcançam o bando (o teto das lutas), 6
// no total (3+3, 2+2+2, 2+2+1+1, como no Boss Global). Cada luta custa
// energia de cada um (ENERGY.cost.challenge); a vitória dá a XP, o ouro
// e os achados de um bando vencido, cristais garantidos e bastante DNA
// (ECONOMY.challenge). Docilizar, não: os bandos da ilha não se deixam
// levar. Nunca aceite monstro, equipe ou resultado vindo do aparelho:
// quem luta e com o quê sai do progresso de cada um, aqui.
// =============================================================

const { shares } = require('./bosses');

function createChallenge(H) {
  const { db, G, fail, E } = H;

  // os monstros que o jogador leva: a equipe ativa em ordem, sem nocaute, só os que alcançam o bando (teto das
  // lutas), até `max`; cada um com uma cópia para a luta (o mesmo id em dois jogadores quebraria a luta)
  function takeMons(p, max, uids, enemies) {
    const mons = [];
    for (const id of p.team) {
      if (mons.length >= max) break;
      const m = p.monsters[id];
      if (!m || m.ko || !(m.hpFrac > 0) || G.levelCapIssue([m], enemies)) continue;
      const copy = H.clone(m);
      if (uids.has(copy.id)) copy.id = H.newId('m');
      uids.add(copy.id);
      mons.push({ m, copy });
    }
    return mons;
  }
  // por que um jogador fica de fora (null: pode lutar)
  function whyOut(p, enemies) {
    if (!p || p.phase !== 'playing') return 'ainda não começou o jogo';
    const cost = G.ENERGY.cost.challenge;
    const healthy = p.team.map((id) => p.monsters[id]).filter((m) => m && !m.ko && m.hpFrac > 0);
    if (!healthy.length) return 'a equipe está nocauteada (cure na Curandeira)';
    if (!healthy.some((m) => !G.levelCapIssue([m], enemies))) {
      const lv = Math.max(...enemies.map((m) => m.level || 1));
      return 'nenhum monstro da equipe ativa alcança o nível ' + lv + ' (precisa de nível ' + (lv - G.LEVEL_CAP) + ' ou mais)';
    }
    if (H.progress.energyOf(p).v < cost) return 'sem energia (cada luta gasta ' + cost + ')';
    return null;
  }

  // a luta: memberIds na ordem (o líder primeiro), wm = o bando do mapa ({ id, pack, map, biome, arena })
  // devolve { setup, result, won, duration, members: { conta: { state, rewards, notes, monsterIds } }, out: { conta: motivo } }
  function fight(memberIds, wm) {
    return db.tx(() => {
      const enemies = wm.pack;
      const out = {};
      const cand = [];
      for (const id of memberIds) {
        const p = H.upgrade(db.loadPlayer(id));
        const why = whyOut(p, enemies);
        if (why) out[id] = why;
        else cand.push({ accountId: id, p });
      }
      const need = G.CHALLENGE_PLAYERS;
      const names = (ids) => ids.map((id) => { const c = db.characterByAccount(id); return c ? c.name : '?'; });
      const lacking = () => Object.entries(out).map(([id, why]) => names([id])[0] + ': ' + why).join('; ');
      if (cand.length < need) {
        fail(409, 'A luta na Ilha dos Desafios precisa de ' + need + ' jogadores do grupo perto do líder e prontos para lutar' + (Object.keys(out).length ? ' (' + lacking() + ').' : '.'));
      }
      const quota = shares(cand.length);
      const uids = new Set();
      const list = cand.map((x, i) => Object.assign(x, { mons: takeMons(x.p, quota[i] || 1, uids, enemies) }));
      // a luta vai acontecer: cada um paga a energia (a transação desfaz tudo se algo falhar) e larga um encontro
      // que tenha ficado aberto em outro lugar
      for (const x of list) {
        H.progress.spendEnergy(x.p, G.ENERGY.cost.challenge, 'Ilha dos Desafios');
        if (x.p.encounter) { if (x.p.encounter.worldMon) H.world.releaseMonster(x.accountId, x.p.encounter.worldMon); x.p.encounter = null; }
        x.p.talk = null;
        x.food = H.jobs.foodFor(x.p, x.mons.map((mm) => mm.copy));   // comida com bônus (não é PvP)
      }
      const teamA = [];
      for (const x of list) for (const mm of x.mons) teamA.push(mm.copy);
      const teamB = enemies.map((m) => { const c = H.clone(m); if (uids.has(c.id)) c.id = H.newId('w'); uids.add(c.id); return c; });
      const bonds = {};
      for (const x of list) Object.assign(bonds, H.battleBonds(x.p, x.mons.map((mm) => mm.copy.id)));   // vínculos só entre monstros do mesmo jogador
      const arena = H.arenaLayout(wm.arena);
      const setup = H.clone({
        teamA, teamB, biome: arena ? arena.biome : wm.biome, mode: 'pack', bonds, seed: H.newSeed(), trainerName: null,
        arena, arenaSeed: arena ? arena.bgSeed : undefined, tactics: [3, 3], pack: 3, challenge: 1,
        auras: H.auraMap(list.map((x) => [x.p, x.mons.map((mm) => mm.copy.id)])),
      });
      const b = H.simulate(setup);
      const won = b.winner === 0;
      const result = H.outcome(b);
      const members = {};
      for (const x of list) {
        const r = settle(x, b, won, setup, wm.map);
        db.savePlayer(x.accountId, x.p, Date.now());
        members[x.accountId] = { state: x.p, rewards: r.rewards, notes: r.notes, newTraits: r.newTraits, monsterIds: x.mons.map((mm) => mm.copy.id) };
      }
      return { setup, result, won, duration: b.time, members, out };
    });
  }

  // o que um jogador leva da luta (x.p muda aqui; quem chama grava): vida dos monstros e, vencendo, a XP de um bando
  // vencido (dividida entre os monstros dele), o ouro, os achados, o Caçador, os cristais garantidos e o DNA da ilha
  function settle(x, b, won, setup, mapId) {
    const { p } = x;
    const notes = [];
    const enemies = setup.teamB;
    p.stats.battles++;
    const fighterOf = (mm) => b.realFighters(0).find((f) => f.uid === mm.copy.id);
    const newTraits = [];
    for (const mm of x.mons) {
      const f = fighterOf(mm);
      mm.m.ko = f.ko;
      mm.m.hpFrac = f.ko ? 0 : G.clamp(f.hp / f.maxHp, 0.01, 1);
      mm.m.battles = (mm.m.battles || 0) + 1;
      // traços de batalha (v0.43): os feitos desta luta contra o bando da ilha e o que aprendeu com eles
      H.progress.fitTraits(p, mm.m);
      H.progress.recordDeeds(mm.m, f, { won, boss: false, pack: true, time: b.fightTime || 0 });
      H.progress.learnFromDeeds(p, mm.m, newTraits);
    }
    if (!won) {
      p.stats.losses++;
      notes.push(...H.progress.check(p));
      return { rewards: null, notes, newTraits };
    }
    p.stats.wins++;
    p.stats.challengeWins = (p.stats.challengeWins || 0) + 1;
    // XP: o bando vale por um Alfa (como no continente); a diferença de nível conta pelo monstro mais fraco que lutou
    const packN = enemies.length;
    const teamMin = Math.min(...x.mons.map((mm) => mm.m.level));
    const rawSum = enemies.reduce((s, m) => s + G.xpForEnemy(m.level), 0) / packN;
    const lvSum = enemies.reduce((s, m) => s + G.xpForEnemy(m.level) * G.levelXpMult(teamMin, m.level), 0) / packN;
    const gapMult = rawSum > 0 ? Math.round(lvSum / rawSum * 100) / 100 : 1;
    const xpB = H.progress.xpBonus(p);
    const share = G.xpShare(lvSum * E.wildAlphaMult, x.mons.length) * xpB.mult;
    const xp = x.mons.map((mm) => {
      const f = fighterOf(mm);
      const amount = Math.round(share * (f.ko ? E.xpKoMult : 1));
      const before = mm.m.level;
      G.addXp(mm.m, amount);
      H.progress.leveled(p, mm.m);
      mm.m.wins = (mm.m.wins || 0) + 1;
      return { id: mm.m.id, name: mm.m.name, amount, before, after: mm.m.level };
    });
    // ouro de um bando vencido; DNA multiplicado e cristais garantidos (a ilha paga bem)
    const avgLv = enemies.reduce((s, m) => s + m.level, 0) / packN;
    const gold = Math.round(G.battleGold(avgLv, 'wild') * E.wildAlphaMult * H.progress.boostMult(p, 'gold'));
    const dna = Math.round(enemies.reduce((s, m) => s + G.battleDna(m.level, 'wild'), 0) / packN * E.wildAlphaMult * E.challenge.dnaMult * H.progress.boostMult(p, 'dna'));
    const crystals = E.challenge.crystals;
    H.progress.gainGold(p, gold);
    H.progress.gainDna(p, dna);
    H.progress.gainCrystals(p, crystals, 'Ilha dos Desafios');
    const got = ['+' + gold + ' ouro', '+' + dna + ' DNA', '+' + crystals + ' cristais'];
    // achados (os de um selvagem do nível do bando), receita que cai e o que o Caçador extrai de cada um
    const d = H.progress.drops(p, enemies.slice(0, 1), H.rand);
    for (const [id, n] of Object.entries(d.items || {})) got.push(n + 'x ' + (G.ITEMS[id] ? G.ITEMS[id].name : id));
    for (const [id, n] of Object.entries(d.potions || {})) got.push(n + 'x ' + (G.POTIONS[id] ? G.POTIONS[id].name : id));
    const recipe = H.jobs.recipeDrop(p, 'wild', avgLv, H.rand);
    if (recipe) got.push(G.ITEMS[recipe].name);
    const extract = H.jobs.trapperExtract(p, enemies, H.rand);
    if (extract) { for (const [id, n] of Object.entries(extract.items)) got.push('+' + n + ' ' + G.ITEMS[id].name + ' (Caçador)'); notes.push(...extract.notes); }
    const boosts = H.progress.boostWin(p);
    const passXp = H.progress.passXp(p, 'wild');
    for (const m of enemies) H.progress.seen(p, m);
    H.progress.dailyTask(p, 'wildWin');
    for (const m of enemies) H.story.event(p, { type: 'defeat', kind: 'wild', map: mapId, family: m.family, element: m.element }, notes, { map: mapId });
    H.story.event(p, { type: 'items' }, notes, null);   // missões de juntar itens
    notes.push(...H.progress.check(p));
    return {
      rewards: {
        won: true, xp, xpBonus: xpB.parts, gold, dna, crystals, got, drops: d.items, dropPotions: Object.keys(d.potions || {}).length ? d.potions : undefined,
        recipe: recipe || undefined, extract: extract || undefined, boosts, food: x.food || undefined,
        passXp: passXp || undefined, pass: passXp && H.season ? H.season.progressOf(p) : undefined,
        xpLevel: gapMult < 1 ? { min: teamMin, mult: gapMult } : undefined,
      },
      notes,
      newTraits,
    };
  }

  // o líder do grupo (o grupo vive em server/social.js; o mundo pergunta por aqui)
  const leaderOf = (partyId) => (H.social ? H.social.leaderOf(partyId) : null);

  return { fight, leaderOf, READ_ONLY: [] };
}

module.exports = { createChallenge };
