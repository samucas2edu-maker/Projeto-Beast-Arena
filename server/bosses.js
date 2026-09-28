'use strict';
// =============================================================
// Bosses Regionais: a luta de vários jogadores (decidida aqui).
// O mundo (server/world.js) cuida do chefe no mapa e da sala de
// espera; quando a espera acaba, chama fight() com quem ficou:
//  - cada jogador leva 1 monstro da equipe ativa (sem nocaute), com a
//    vida que ele tem agora; o chefe (conteudo/bosses.json) ganha vida
//    extra por participante, dano extra e resistência a atordoamento
//  - uma luta só, simulada aqui; todos recebem a mesma montagem e
//    reproduzem a luta no aparelho
//  - vitória: experiência para o monstro de cada um, recompensa do
//    chefe, conquistas e missões ("defeat" com "kind": "boss")
//  - a vida dos monstros depois da luta continua (como nas outras lutas)
// =============================================================

function createBosses(H) {
  const { db, G, fail, E } = H;
  const has = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const C = () => H.C();

  // o jogador pode entrar na sala do chefe com este monstro?
  function check(account, monsterId) {
    const p = H.upgrade(db.loadPlayer(account.id));
    if (!p || p.phase !== 'playing') fail(409, 'Escolha seu primeiro monstro antes.');
    if (typeof monsterId !== 'string' || !has(p.monsters, monsterId)) fail(404, 'Escolha um monstro da sua equipe.');
    const m = p.monsters[monsterId];
    if (!p.team.includes(monsterId)) fail(409, m.name + ' não está na equipe ativa.');
    if (m.ko || !(m.hpFrac > 0)) fail(409, m.name + ' está nocauteado. Cure com a Curandeira.');
    if (p.encounter) fail(409, 'Termine ou saia do encontro atual antes.');
    return { name: m.name };
  }

  // members: [{ accountId, monsterId }] — devolve null se não der para lutar
  function fight(def, mapId, members) {
    return db.tx(() => {
      const list = [];
      const uids = new Set();
      for (const mb of members) {
        const p = H.upgrade(db.loadPlayer(mb.accountId));
        if (!p || p.phase !== 'playing' || p.encounter || !has(p.monsters, mb.monsterId) || !p.team.includes(mb.monsterId)) continue;
        const m = p.monsters[mb.monsterId];
        if (m.ko || !(m.hpFrac > 0)) continue;
        // o mesmo id em dois jogadores quebraria a luta (vida, vínculos): garante ids únicos
        const copy = H.clone(m);
        if (uids.has(copy.id)) copy.id = H.newId('m');
        uids.add(copy.id);
        list.push({ accountId: mb.accountId, p, m, uid: copy.id, copy });
      }
      if (list.length < def.players[0]) return null;
      const n = list.length;
      const boss = Object.assign(H.clone(def.mon), { hpFrac: 1, ko: false, boss: { hp: def.scale.hpPerPlayer * n, dmg: def.scale.dmg, cc: def.scale.cc } });
      const map = C().maps[mapId];
      const arena = H.arenaLayout(def.arena || (map && map.arena) || null);
      const setup = H.clone({
        teamA: list.map((x) => x.copy), teamB: [boss].concat(def.minions.map((m) => Object.assign(H.clone(m), { hpFrac: 1, ko: false }))),
        biome: arena ? arena.biome : (map ? map.biome : 'forest'), mode: 'boss', bonds: {}, seed: H.newSeed(), trainerName: def.name,
        arena, arenaSeed: arena ? arena.bgSeed : undefined,
      });
      const b = H.simulate(setup);
      const won = b.winner === 0;
      const result = H.outcome(b);
      const out = {};
      const xpBase = (E.xpBase + E.xpPerLevel * def.mon.level) * 3;
      for (const x of list) {
        const { p, m } = x;
        const f = b.realFighters(0).find((ff) => ff.uid === x.uid);
        m.ko = f.ko;
        m.hpFrac = f.ko ? 0 : G.clamp(f.hp / f.maxHp, 0.01, 1);
        m.battles = (m.battles || 0) + 1;
        p.stats.battles++;
        const notes = [];
        let rewards = null;
        if (won) {
          p.stats.wins++;
          p.stats.bossWins++;
          m.wins = (m.wins || 0) + 1;
          const amount = Math.round(xpBase * (f.ko ? E.xpKoMult : 1));
          const before = m.level;
          G.addXp(m, amount);
          H.progress.leveled(p, m);
          if (!p.bosses) p.bosses = {};
          const first = !p.bosses[def.id];
          p.bosses[def.id] = (p.bosses[def.id] || 0) + 1;
          const got = H.progress.applyRewards(p, def.rewards);
          H.progress.seen(p, def.mon);
          rewards = { xp: { id: m.id, name: m.name, amount, before, after: m.level }, got, first };
          H.story.event(p, { type: 'defeat', kind: 'boss', boss: def.id, map: mapId, family: def.mon.family, element: def.mon.element }, notes, { map: mapId });
        } else p.stats.losses++;
        H.story.event(p, { type: 'items' }, notes, null);   // missões de juntar itens
        notes.push(...H.progress.check(p));
        db.savePlayer(x.accountId, p, Date.now());
        out[x.accountId] = { state: p, rewards, notes, monsterId: x.uid };
      }
      return { setup, result, won, duration: b.time, members: out };
    });
  }

  return { check, fight };
}

module.exports = { createBosses };
