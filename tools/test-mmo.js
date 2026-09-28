// =============================================================
// Testes dos sistemas de MMO (servidor): Coliseu (PvP assíncrono,
// ranking e temporadas), Bosses Regionais, moderação e segurança da
// conta, e progressão da história (portais com requisito, NPCs que
// aparecem conforme a história).
// Uso:  node tools/test-mmo.js
// =============================================================
'use strict';
const fs = require('fs');
const path = require('path');
const { startServer, clientCode, scoreboard, sleep } = require('./test-lib');

const S = scoreboard();
const { check, section } = S;
const CL = clientCode();

(async () => {
  const T = await startServer({}, (dir) => {
    // chefe com espera curta e sala de 2 (para o teste não demorar)
    const bf = path.join(dir, 'bosses.json');
    const bosses = JSON.parse(fs.readFileSync(bf, 'utf8'));
    Object.assign(bosses.rei_do_bosque, { lobby: 5, players: [1, 2], respawn: [10, 10] });
    fs.writeFileSync(bf, JSON.stringify(bosses));
    // missão de teste: vencer o chefe
    const qf = path.join(dir, 'missoes.json');
    const quests = JSON.parse(fs.readFileSync(qf, 'utf8'));
    quests.teste_boss = { name: 'Teste do Chefe', steps: [{ desc: 'Vença o Rei do Bosque', goal: { type: 'defeat', kind: 'boss', boss: 'rei_do_bosque', count: 1 } }], rewards: { gold: 5 } };
    fs.writeFileSync(qf, JSON.stringify(quests));
  });
  const { cmd, grant, db } = T;
  const replayOk = (setup, result) => {
    const b = CL.replay(setup);
    return CL.battleChecksum(b) === result.checksum && b.winner === result.winner;
  };
  try {
    const A = await T.newPlayer('ana', 'Ana');
    const B = await T.newPlayer('bia', 'Bia');
    const Cc = await T.newPlayer('caio', 'Caio');
    await T.online(A); await T.online(B); await T.online(Cc);

    // ---------------------------------------------------------
    section('Coliseu: defesa, oponentes e lutas');
    let r = await cmd(A.token, 'pvp.info');
    check('começa com 1000 pontos, 10 entradas e sem defesa', r.status === 200 && r.json.pvp.rating === 1000 && r.json.pvp.tickets === 10 && r.json.pvp.defense.length === 0 && r.json.pvp.season.n === 1);
    r = await cmd(A.token, 'pvp.search');
    check('procurar oponentes longe do Coliseu: recusado', r.status === 409);
    await T.goToNpc(A, 'coliseu');
    r = await cmd(A.token, 'npc.talk', { npc: 'coliseu' });
    r = await cmd(A.token, 'npc.choose', { i: 0 });
    check('a Mestra do Coliseu abre a tela do Coliseu', r.status === 200 && r.json.open === 'pvp');
    r = await cmd(A.token, 'pvp.search');
    check('sem outros jogadores com defesa: Gladiadores completam a lista', r.status === 200 && r.json.offers.length === 3 && r.json.offers.every((o) => o.bot && o.team.length === 3));
    check('a lista mostra a aparência da equipe (sem atributos internos)', r.json.offers.every((o) => o.team.every((m) => m.family && m.level && !m.baseStats && !m.abilities && !m.id)));
    r = await cmd(A.token, 'pvp.search');
    check('procurar de novo logo em seguida: espere', r.status === 429);
    r = await cmd(B.token, 'pvp.defense', { monsters: ['nao_existe'] });
    check('defesa com monstro que não é seu: recusada', r.status === 404);
    r = await cmd(B.token, 'pvp.defense', { monsters: [B.mon, B.mon] });
    check('defesa com monstro repetido: recusada', r.status === 400);
    r = await cmd(B.token, 'pvp.defense', { monsters: [B.mon] });
    check('escolher a equipe de defesa', r.status === 200 && r.json.defense[0] === B.mon);
    await sleep(3100);
    r = await cmd(A.token, 'pvp.search');
    const offB = r.json.offers.find((o) => o && !o.bot);
    check('quem tem defesa aparece como oponente (escolhido pelo servidor)', r.status === 200 && offB && offB.name === 'Bia' && offB.team.length === 1);
    r = await cmd(A.token, 'pvp.fight', { index: offB.i, monsters: [B.mon] });
    check('lutar com monstro de outra conta: recusado', r.status === 404);
    r = await cmd(A.token, 'pvp.fight', { index: 7, monsters: [A.mon] });
    check('oponente fora da lista: recusado', r.status === 400);
    grant('ana', (p) => { p.monsters[A.mon].hpFrac = 0.2; });
    B.c.drain();
    r = await cmd(A.token, 'pvp.fight', { index: offB.i, monsters: [A.mon] });
    check('luta no Coliseu decidida no servidor', r.status === 200 && [0, 1].includes(r.json.result.winner) && r.json.battle.setup.mode === 'pvp');
    const fight1 = r.json;
    check('o aparelho reproduz a luta igual', replayOk(fight1.battle.setup, fight1.result));
    check('as duas equipes lutam com vida cheia', fight1.battle.setup.teamA.every((m) => m.hpFrac === 1) && fight1.battle.setup.teamB.every((m) => m.hpFrac === 1));
    check('a vida real do monstro não muda', fight1.state.monsters[A.mon].hpFrac === 0.2);
    const pv = fight1.result.pvp;
    check('pontuação: ±16 contra alguém de mesma pontuação', Math.abs(pv.delta) === 16 && pv.after === 1000 + pv.delta);
    check('gastou uma entrada', fight1.tickets === 9);
    const m = await B.c.waitFor((x) => x.t === 'pvp.defense');
    check('quem defendeu é avisado na hora', m && m.attacker === 'Ana' && m.delta === -Math.round(pv.delta / 2));
    r = await cmd(B.token, 'pvp.info');
    check('quem defende ganha/perde metade', r.json.pvp.rating === 1000 - Math.round(pv.delta / 2));
    check('histórico de defesas', r.json.pvp.log.length === 1 && !r.json.pvp.log[0].attacking && r.json.pvp.log[0].other === 'Ana');
    r = await cmd(A.token, 'pvp.fight', { index: offB.i, monsters: [A.mon] });
    check('o mesmo oponente da lista não pode ser enfrentado duas vezes', r.status === 409);
    r = await cmd(B.token, 'pvp.replay', { id: fight1.battle.id });
    check('quem defendeu pode assistir a luta', r.status === 200 && r.json.side === 1 && replayOk(r.json.battle.setup, r.json.result));
    r = await cmd(Cc.token, 'pvp.replay', { id: fight1.battle.id });
    check('outra pessoa não pode ver a luta', r.status === 404);
    // luta contra Gladiador: vale metade
    await sleep(3100);
    r = await cmd(A.token, 'pvp.search');
    const bot = r.json.offers.find((o) => o && o.bot);
    r = await cmd(A.token, 'pvp.fight', { index: bot.i, monsters: [A.mon] });
    check('luta contra Gladiador vale menos pontos', r.status === 200 && Math.abs(r.json.result.pvp.delta) <= 16 && r.json.result.pvp.opponent.bot);
    check('o aparelho reproduz a luta contra Gladiador', replayOk(r.json.battle.setup, r.json.result));
    // limite por dia
    grant('ana', (p) => { p.pvp.used = 10; });
    await sleep(3100);
    r = await cmd(A.token, 'pvp.search');
    const any = r.json.offers.find((o) => o);
    r = await cmd(A.token, 'pvp.fight', { index: any.i, monsters: [A.mon] });
    check('entradas do dia acabaram: recusado', r.status === 409 && /entradas/.test(r.json.error));
    grant('ana', (p) => { p.pvp.used = 0; });
    // mesma pessoa no máximo 3 vezes por dia
    for (let i = 0; i < 2; i++) db.insertPvpLog({ attacker: A.id, defender: B.id, winner: A.id, deltaA: 1, deltaD: -1 }, Date.now());
    await sleep(3100);
    r = await cmd(A.token, 'pvp.search');
    check('depois de 3 ataques no dia, a pessoa não aparece mais', r.status === 200 && !r.json.offers.some((o) => o && o.name === 'Bia'));
    // defesa que sumiu (monstro libertado)
    r = await cmd(Cc.token, 'pvp.defense', { monsters: [Cc.mon] });
    grant('caio', (p) => { p.pvp.defense = ['m_que_sumiu']; });
    await sleep(3100);
    r = await cmd(A.token, 'pvp.search');
    check('defesa sem monstros válidos não aparece', !r.json.offers.some((o) => o && o.name === 'Caio'));
    check('e sai da lista de oponentes', db.ratingOf(Cc.id).defense === 0);

    section('Ranking e temporadas');
    r = await cmd(Cc.token, 'pvp.ranking');
    check('ranking da temporada com posição', r.status === 200 && r.json.ranking.length >= 2 && r.json.ranking[0].pos === 1 && r.json.ranking.every((x, i) => i === 0 || x.rating <= r.json.ranking[i - 1].rating));
    check('ranking não mostra ids de conta', r.json.ranking.every((x) => x.id === undefined));
    // pontuações e lutas suficientes para o prêmio
    const setR = (id, rating, wins) => { const row = db.ratingOf(id); row.rating = rating; row.wins = wins; row.losses = 1; db.saveRating(row, Date.now()); };
    setR(A.id, 1650, 10); setR(B.id, 1200, 5);
    A.c.drain();
    const sum = T.game.admin.endSeason();
    check('fim de temporada: prêmio para quem lutou 5 vezes ou mais', sum && sum.rewarded === 2 && sum.champion === A.id);
    r = await cmd(A.token, 'mail.list');
    const prize = r.json.mail.find((x) => /Temporada 1/.test(x.subject));
    check('prêmio chega pelo correio (faixa Mestre + campeão)', prize && prize.attach.gold === 2500 && prize.attach.titles.includes('Mestre do Coliseu') && prize.attach.titles.includes('Campeão da Temporada 1'));
    r = await cmd(A.token, 'mail.claim', { id: prize.id });
    check('títulos do prêmio', r.status === 200 && r.json.state.titles.includes('Campeão da Temporada 1'));
    r = await cmd(A.token, 'pvp.info');
    check('nova temporada: pontuação volta metade do caminho até 1000', r.json.pvp.season.n === 2 && r.json.pvp.rating === 1325 && r.json.pvp.wins === 0);
    const sys = await A.c.waitFor((x) => x.t === 'sys' && /Temporada 1/.test(x.text));
    check('todos são avisados do fim da temporada', !!sys);
    r = await cmd(Cc.token, 'mail.list');
    check('quem não lutou o bastante não ganha prêmio', !r.json.mail.some((x) => /Temporada/.test(x.subject)));

    // ---------------------------------------------------------
    section('Bosses Regionais (luta de vários jogadores)');
    const bosque = T.content().maps.bosque;
    const bossDef = T.content().bosses.rei_do_bosque;
    const strong = (p) => { for (const id of p.team) { const m = p.monsters[id]; m.level = 100; m.hpFrac = 1; m.ko = false; } p.encounter = null; };
    grant('ana', strong); grant('bia', strong);
    grant('ana', (p) => { p.quests.teste_boss = { step: 0, n: 0, started: Date.now() }; });
    await T.teleport(A, 'bosque', bosque.spawn[0], bosque.spawn[1]);
    await T.teleport(B, 'bosque', bosque.spawn[0], bosque.spawn[1] + 1);
    const mb = A.c.map.bosses.find((b) => b.id === 'rei_do_bosque');
    check('o chefe aparece no mapa (aparência, nível, estado)', mb && mb.st === 'idle' && mb.mon.family === bossDef.mon.family && mb.mon.level === bossDef.mon.level && !mb.mon.baseStats);
    check('a célula do chefe é bloqueada (ninguém para em cima)', bosque.grid[bossDef.y * bosque.width + bossDef.x] === 0);
    A.c.drain();
    A.c.send({ t: 'boss.join', id: 'rei_do_bosque', monster: B.mon });
    let e = await A.c.waitFor((x) => x.t === 'err');
    check('entrar com monstro de outra conta: recusado', e && /equipe/.test(e.text));
    grant('ana', (p) => { p.monsters[A.mon].ko = true; p.monsters[A.mon].hpFrac = 0; });
    await sleep(100);
    A.c.send({ t: 'boss.join', id: 'rei_do_bosque', monster: A.mon });
    e = await A.c.waitFor((x) => x.t === 'err');
    check('monstro nocauteado não entra', e && /nocauteado/.test(e.text));
    grant('ana', strong);
    await sleep(100);
    B.c.drain();
    A.c.send({ t: 'boss.join', id: 'rei_do_bosque', monster: A.mon });
    let upd = await B.c.waitFor((x) => x.t === 'boss' && x.st === 'lobby', 15000);
    check('longe do chefe: anda até ele e entra na sala de espera', upd && upd.lobby.names.length === 1 && upd.lobby.names[0] === 'Ana');
    const posA = T.world.presence(A.id);
    check('entrou perto do chefe', posA && Math.max(Math.abs(posA.x - bossDef.x), Math.abs(posA.y - bossDef.y)) <= 4);
    A.c.send({ t: 'engage', id: 'qualquer' });
    e = await A.c.waitFor((x) => x.t === 'err');
    check('na sala do chefe não dá para enfrentar outro monstro', !!e);
    A.c.drain(); B.c.drain();
    B.c.send({ t: 'boss.join', id: 'rei_do_bosque', monster: B.mon });
    const fa = await A.c.waitFor((x) => x.t === 'boss.fight', 20000);
    const fb = await B.c.waitFor((x) => x.t === 'boss.fight', 5000);
    check('sala cheia: a luta começa para todos (a mesma luta)', fa && fb && fa.battle.id === fb.battle.id && fa.battle.setup.teamA.length === 2);
    check('o chefe tem vida extra por participante e resiste a atordoamento', fa && fa.battle.setup.teamB[0].boss.hp === bossDef.scale.hpPerPlayer * 2 && fa.battle.setup.teamB[0].boss.cc === bossDef.scale.cc && fa.battle.setup.mode === 'boss');
    check('o aparelho reproduz a luta do chefe igual ao servidor', fa && replayOk(fa.battle.setup, fa.result));
    check('vitória (equipe forte)', fa && fa.won && fa.result.winner === 0);
    check('recompensa, experiência e insígnia de chefe', fa && fa.rewards && fa.rewards.got.length > 0 && fa.state.items.bossToken === 1 && fa.rewards.xp.amount > 0);
    check('conta vitórias contra chefes e conquista', fa && fa.state.stats.bossWins === 1 && fa.notes.some((n) => /Caçador de chefes/.test(n)));
    check('missão "vencer o chefe" concluída', fa && fa.notes.some((n) => /Teste do Chefe/.test(n)) && fa.state.quests.teste_boss.done);
    check('a vida dos monstros depois da luta continua', fa && fa.state.monsters[A.mon].hpFrac === fa.result.fighters.find((f) => f.uid === fa.you).hpFrac);
    let bst = T.world.bossState('bosque', 'rei_do_bosque');
    check('durante a luta, o chefe aparece "em combate" para todos', bst && bst.st === 'fight');
    Cc.c.drain();
    await T.teleport(Cc, 'bosque', bosque.spawn[0], bosque.spawn[1]);
    Cc.c.send({ t: 'boss.join', id: 'rei_do_bosque', monster: Cc.mon });
    e = await Cc.c.waitFor((x) => x.t === 'err');
    check('chefe em combate: ninguém mais entra', e && /combate/.test(e.text));
    // avança o relógio do chefe (fim da luta e volta)
    const inst = T.world._debug.channels.get('bosque').find((i) => i.n === 1);
    inst.bosses.get('rei_do_bosque').until = 0;
    T.world._debug.tick();
    bst = T.world.bossState('bosque', 'rei_do_bosque');
    check('vencido: o chefe some e volta depois de um tempo', bst.st === 'dead' && bst.respawnAt > Date.now());
    await sleep(100);
    Cc.c.send({ t: 'boss.join', id: 'rei_do_bosque', monster: Cc.mon });
    e = await Cc.c.waitFor((x) => x.t === 'err');
    check('chefe derrotado: recusado', e && /derrotado/.test(e.text));
    inst.bosses.get('rei_do_bosque').respawnAt = 0;
    T.world._debug.tick();
    check('o chefe volta', T.world.bossState('bosque', 'rei_do_bosque').st === 'idle');
    // sozinho: a espera acaba e a luta começa com quem estiver na sala
    grant('caio', (p) => { p.encounter = null; });
    await sleep(100);
    Cc.c.drain();
    Cc.c.send({ t: 'boss.join', id: 'rei_do_bosque', monster: Cc.mon });
    upd = await Cc.c.waitFor((x) => x.t === 'boss' && x.st === 'lobby', 15000);
    check('entrou sozinho na sala de espera', upd && upd.lobby.names.length === 1);
    Cc.c.send({ t: 'boss.leave' });
    upd = await Cc.c.waitFor((x) => x.t === 'boss' && x.st === 'idle');
    check('sair da sala: o chefe volta a esperar', !!upd);
    await sleep(100);
    Cc.c.send({ t: 'boss.join', id: 'rei_do_bosque', monster: Cc.mon });
    await Cc.c.waitFor((x) => x.t === 'boss' && x.st === 'lobby', 15000);
    const fc = await Cc.c.waitFor((x) => x.t === 'boss.fight', 12000);
    check('tempo de espera acabou: a luta começa com quem ficou', fc && fc.battle.setup.teamA.length === 1 && fc.battle.setup.teamB[0].boss.hp === bossDef.scale.hpPerPlayer);
    check('o aparelho reproduz a luta (1 jogador)', fc && replayOk(fc.battle.setup, fc.result));
    // sair do mapa tira da sala
    inst.bosses.get('rei_do_bosque').until = 0; inst.bosses.get('rei_do_bosque').respawnAt = 0;
    T.world._debug.tick(); T.world._debug.tick();
    grant('ana', strong);
    A.c.drain();
    A.c.send({ t: 'idle' });
    await sleep(100);
    A.c.send({ t: 'boss.join', id: 'rei_do_bosque', monster: A.mon });
    await A.c.waitFor((x) => x.t === 'boss' && x.st === 'lobby', 15000);
    await T.teleport(A, 'vila', T.content().maps.vila.spawn[0], T.content().maps.vila.spawn[1]);
    check('quem sai do mapa sai da sala do chefe', T.world.bossState('bosque', 'rei_do_bosque').st === 'idle');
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
