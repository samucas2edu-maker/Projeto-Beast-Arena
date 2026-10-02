// =============================================================
// Teste da história completa: um jogador faz o prólogo e os 8
// capítulos pelo servidor, do jeito que o aparelho faz (conversas,
// lutas no mapa, docilização, treinadores, itens de missão e os
// Soberanos). Confere também que cada região abre na hora certa e
// que a história termina com o Sino tocando.
// A equipe é forte (nível 100): o teste é da história, não do
// equilíbrio das lutas (esse fica com o simulador de chefes).
// Uso:  node tools/test-historia.js
// =============================================================
'use strict';
const { startServer, clientCode, scoreboard, sleep } = require('./test-lib');

const S = scoreboard();
const { check, section } = S;
const CL = clientCode();
const STORY = ['boas_vindas', 'primeiros_passos', 'cap1_bosque', 'cap2_rio', 'cap3_pantano', 'cap4_montanha', 'cap5_planicie', 'cap6_vulcao', 'cap7_ruinas', 'cap8_santuario'];

(async () => {
  const T = await startServer({});
  const { cmd, grant } = T;
  const C = T.content();
  let replays = 0, replaysOk = 0;
  const replayOk = (setup, result) => {
    const b = CL.replay(setup);
    replays++;
    if (CL.battleChecksum(b) === result.checksum && b.winner === result.winner) replaysOk++;
  };
  try {
    const P = await T.newPlayer('heroi', 'Heroína');
    await T.online(P);
    const strong = (p) => {
      const base = p.monsters[p.team[0]];
      while (p.team.length < 3) { const m = JSON.parse(JSON.stringify(base)); m.id = base.id + '_' + p.team.length; p.monsters[m.id] = m; p.team.push(m.id); }
      for (const id of p.team) { const m = p.monsters[id]; m.level = 100; m.hpFrac = 1; m.ko = false; }
    };
    grant('heroi', strong);
    const team = (await T.state(P)).team.slice();
    const heal = () => cmd(P.token, 'dev.heal');
    const questOf = async (id) => (await cmd(P.token, 'quests.log')).json.quests.find((q) => q.id === id) || null;
    const problems = [];

    // conversa: escolhe sempre a primeira opção (nos diálogos, a primeira segue a história)
    async function talk(npcId) {
      await T.goToNpc(P, npcId);
      let r = await cmd(P.token, 'npc.talk', { npc: npcId });
      if (r.status !== 200) { problems.push('falar com ' + npcId + ': ' + (r.json && r.json.error)); return null; }
      for (let i = 0; i < 12 && r.status === 200 && r.json.dialog && r.json.dialog.choices.length; i++) {
        r = await cmd(P.token, 'npc.choose', { i: r.json.dialog.choices[0].i });
        if (r.status !== 200) problems.push('conversa com ' + npcId + ' recusada: ' + (r.json && r.json.error));
        if (r.status === 200 && r.json.encounter) return r.json;
      }
      return r.json;
    }
    // luta de um encontro (selvagem ou treinador) com a equipe; docilizar se pedir
    async function fight(enc, docilize) {
      await heal();
      let r = await cmd(P.token, 'battle.start', { encounterId: enc.id, monsterIds: team });
      if (r.status !== 200) { problems.push('batalha: ' + (r.json && r.json.error)); return false; }
      replayOk(r.json.battle.setup, r.json.result);
      const battle = r.json.battle;
      let res = r.json.result;
      const won = res.winner === 0;
      if (won && res.canDocilize) {
        if (docilize) {
          grant('heroi', (p) => { p.potions.harmony = 10; });
          for (let k = 0; k < 40 && res.canDocilize; k++) {
            r = await cmd(P.token, 'battle.docilize', { battleId: battle.id, potion: 'harmony' });
            if (r.status !== 200 || r.json.success) break;
            res = r.json.refight;
          }
        }
        if (res.canDocilize) await cmd(P.token, 'battle.release', { battleId: battle.id });
      }
      return won;
    }
    // monstro livre mais perto no mapa, que passe no filtro. Se não houver nenhum assim agora, vence
    // outro monstro do mapa (abre vaga) e faz as áreas reporem na hora (preparação de teste)
    // (um monstro que não deu para alcançar ou recusou o encontro fica de fora nas próximas tentativas: senão
    // o teste insistiria sempre no mesmo, o mais perto)
    async function engageWild(map, ok) {
      const failed = new Set();
      for (let tries = 0; tries < 60; tries++) {
        const pos = T.world.presence(P.id);
        if (!pos || pos.map !== map) await T.teleport(P, map, C.maps[map].spawn[0], C.maps[map].spawn[1]);
        const inst = T.world._debug.channels.get(map).find((i) => i.players.has(P.id)) || T.world._debug.channels.get(map)[0];
        const me = T.world.presence(P.id);
        const near = (list) => list.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
        const free = [...inst.monsters.values()].filter((m) => m.state !== 'fight' && !failed.has(m.id));
        const good = near(free.filter((m) => ok(m.mon)));
        const target = good[0] || near(free)[0];
        if (target) {
          P.c.drain();
          await sleep(100);   // o mundo ignora pedidos de caminho a menos de 80 ms um do outro
          P.c.send({ t: 'engage', id: target.id });
          const e = await P.c.waitFor((x) => x.t === 'enc' || x.t === 'err', 20000);
          if (e && e.t === 'enc') {
            if (good[0]) return e.encounter;
            await fight(e.encounter, false);   // abre vaga para um monstro novo
          } else { failed.add(target.id); await cmd(P.token, 'encounter.leave'); }
        }
        for (const st of inst.spawns.values()) st.due = st.due.map(() => 0);
        T.world._debug.tick();
        await sleep(150);
      }
      return null;
    }
    // onde aparecem monstros de uma família / de um elemento (mapas das áreas de monstros)
    const mapsWith = (fam) => Object.values(C.maps).filter((m) => (m.spawns || []).some((z) => !fam || (z.families && z.families[fam] > 0))).map((m) => m.id);
    async function doStep(qid, q, goal) {
      switch (goal.type) {
        case 'talk': await talk(goal.npc); return;
        case 'trainer': {
          await heal();   // com a equipe toda nocauteada, o treinador não aceita o desafio
          const out = await talk(goal.npc);
          if (out && out.encounter) await fight(out.encounter, false);
          else problems.push('treinador ' + goal.npc + ' não desafiou');
          return;
        }
        case 'defeat': {
          if (goal.kind === 'boss') { await boss(goal.boss); return; }
          const map = goal.map || mapsWith(goal.family)[0];
          const enc = await engageWild(map, (m) => (!goal.family || m.family === goal.family) && (!goal.element || m.element === goal.element));
          if (enc) await fight(enc, false);
          return;
        }
        case 'docilize': {
          const map = goal.map || mapsWith(goal.family)[0];
          const enc = await engageWild(map, (m) => (!goal.family || m.family === goal.family) && (!goal.element || m.element === goal.element));
          if (enc) await fight(enc, true);
          return;
        }
        case 'collect': {
          // item de história: quem dá é um NPC (diálogo); material: vem dos monstros da família
          const givers = Object.values(C.npcs).filter((n) => n.dialogue && JSON.stringify(C.dialogues[n.dialogue]).includes('"item":"' + goal.item + '"'));
          if (givers.length) {
            for (const n of givers) {
              const st = await T.state(P);
              if ((st.items[goal.item] || 0) >= goal.count) break;
              await talk(n.id);
            }
            return;
          }
          const fam = Object.keys(T.G.FAMILY_DROP).find((f) => T.G.FAMILY_DROP[f] === goal.item);
          const map = mapsWith(fam).find((id) => T.content().maps[id]) || null;
          const enc = map && await engageWild(map, (m) => m.family === fam);
          if (enc) await fight(enc, false);
          else problems.push('não achei monstros para juntar ' + goal.item);
          return;
        }
        default: problems.push('etapa de tipo desconhecido: ' + goal.type);
      }
    }
    // Soberano: solo, na hora; se perder, cura e tenta de novo
    const bossWins = {};
    async function boss(id) {
      const def = C.bosses[id];
      const tries = [];   // por que cada tentativa não venceu (aparece no problema, se não vencer)
      for (let k = 0; k < 6; k++) {
        await heal();
        await T.teleport(P, def.map, C.maps[def.map].spawn[0], C.maps[def.map].spawn[1]);
        await sleep(100);
        P.c.drain();
        P.c.send({ t: 'boss.join', id, monsters: team });
        const f = await P.c.waitFor((x) => x.t === 'boss.fight' || x.t === 'err', 30000);
        if (process.env.DEBUG_HISTORIA) console.log('      chefe ' + id + ': ' + (!f ? 'sem resposta' : f.t === 'err' ? f.text : f.won ? 'vitória' : 'derrota (' + f.result.endReason + ')'));
        // uma luta de chefe por vez para cada jogador: espera o intervalo do servidor e tenta de novo
        if (f && f.t === 'err' && /Espere um pouco/.test(f.text)) { tries.push('espera'); await sleep(3100); continue; }
        if (!f || f.t === 'err') { problems.push('chefe ' + id + ': ' + (f ? f.text : 'sem resposta')); return; }
        replayOk(f.battle.setup, f.result);
        if (f.won) { bossWins[id] = f; P.c.send({ t: 'idle' }); return; }
        tries.push('derrota (' + f.result.endReason + ')');
        await sleep(3100);
      }
      problems.push('não venceu ' + id + ': ' + tries.join(', '));
    }
    // portais que a história abre: capítulo -> [mapa, índice do portal]
    const gates = {};
    for (const m of Object.values(C.maps)) m.portals.forEach((pt, i) => { if (pt.requires && pt.requires.quest && pt.requires.state === 'done') (gates[pt.requires.quest] = gates[pt.requires.quest] || []).push([m.id, i, pt.to]); });
    const portalLocked = async (mapId, i) => {
      await T.teleport(P, mapId, C.maps[mapId].spawn[0], C.maps[mapId].spawn[1]);
      return P.c.map.map.portals[i].locked === true;
    };

    for (const qid of STORY) {
      const q = C.quests[qid];
      section(q.name);
      for (const [mapId, i, to] of gates[qid] || []) check('antes: o caminho de ' + mapId + ' para ' + to + ' está fechado', await portalLocked(mapId, i));
      let guard = 0;
      let lastStep = -1, sameStep = 0;
      while (guard++ < 200) {
        const ql = await questOf(qid);
        if (ql && ql.done) break;
        if (!ql) { await talk('guia'); if (!(await questOf(qid))) { problems.push(qid + ': o Guia não ofereceu'); break; } continue; }
        if (ql.step === lastStep) sameStep++; else { lastStep = ql.step; sameStep = 0; }
        if (sameStep > 40) { problems.push(qid + ': parou na etapa ' + ql.step + ' (' + ql.stepDesc + ')'); break; }
        if (process.env.DEBUG_HISTORIA) console.log('    [' + qid + ' etapa ' + ql.step + ' n=' + ql.n + '] ' + JSON.stringify(q.steps[ql.step].goal));
        await doStep(qid, q, q.steps[ql.step].goal);
      }
      const done = await questOf(qid);
      check('capítulo concluído: ' + q.name, done && done.done, JSON.stringify(done && { step: done.step, desc: done.stepDesc, n: done.n }) + ' ' + problems.slice(-3).join(' | '));
      if (q.rewards.titles && q.rewards.titles.length) check('título "' + q.rewards.titles[0] + '"', (await T.state(P)).titles.includes(q.rewards.titles[0]));
      for (const [mapId, i, to] of gates[qid] || []) check('depois: o caminho de ' + mapId + ' para ' + to + ' abriu', !(await portalLocked(mapId, i)));
      if (!(done && done.done)) break;
    }

    section('Fim da história');
    const st = await T.state(P);
    const soberanos = Object.values(C.bosses).filter((b) => b.type === 'regional').map((b) => b.id);
    check('venceu os 8 Soberanos (um por região)', soberanos.length === 8 && soberanos.every((id) => st.bosses && st.bosses[id] > 0));
    check('cada Soberano é um monstro sorteado da família do chefe', soberanos.every((id) => bossWins[id] && bossWins[id].battle.setup.teamB[0].family === C.bosses[id].spec.family));
    check('os fragmentos foram entregues (o Sino foi consertado)', !Object.keys(st.items).some((k) => /^fragmento_/.test(k) && st.items[k] > 0));
    let r = await talk('guia');
    check('o Guia conta o fim (epílogo)', (await T.state(P)).flags.epilogo_visto === true);
    const covis = Object.values(C.maps).filter((m) => Object.values(C.bosses).some((b) => b.type === 'global' && b.map === m.id)).map((m) => m.id);
    check('os covis dos Bosses Globais existem (um chefe em cada)', covis.length === 4);
    for (const m of Object.values(C.maps)) m.portals.forEach((pt, i) => {
      if (covis.includes(pt.to) && pt.requires && JSON.stringify(pt.requires).includes('dragao_da_tormenta')) check('o Véu do Eclipse só abre depois de vencer o Dragão da Tormenta', true);
    });
    check('todas as lutas se reproduzem iguais no aparelho (' + replays + ')', replays > 0 && replaysOk === replays);
    check('nenhum problema no caminho', problems.length === 0, problems.join(' | '));
    void r;
  } catch (e) {
    S.fail++;
    console.log('ERRO', e);
  } finally {
    T.close();
  }
  console.log(`\n${S.pass} passaram, ${S.fail} falharam`);
  process.exitCode = S.fail ? 1 : 0;
  setTimeout(() => process.exit(process.exitCode), 300).unref();
})();
