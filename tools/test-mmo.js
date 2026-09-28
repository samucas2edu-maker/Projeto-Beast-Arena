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
    // progressão: o portal para as Ruínas fecha até ganhar o marcador; um NPC só aparece depois
    const vf = path.join(dir, 'mapas', 'vila.json');
    const vila = JSON.parse(fs.readFileSync(vf, 'utf8'));
    const pr = vila.portals.find((pt) => pt.to === 'ruinas');
    pr.requires = { flag: 'teste_ruinas' };
    pr.lockedText = 'Um guarda bloqueia o caminho para as Ruínas.';
    vila.npcs.push({ id: 'teste_chave', x: vila.spawn[0] + 3, y: vila.spawn[1] + 2, dir: 's' });
    vila.npcs.push({ id: 'teste_secreto', x: vila.spawn[0] - 3, y: vila.spawn[1] + 2, dir: 's', if: { flag: 'teste_ruinas' } });
    fs.writeFileSync(vf, JSON.stringify(vila));
    const nf = path.join(dir, 'npcs.json');
    const npcs = JSON.parse(fs.readFileSync(nf, 'utf8'));
    npcs.teste_chave = { name: 'Guarda', dialogue: 'teste_chave' };
    npcs.teste_secreto = { name: 'Viajante Secreto', lines: ['Você abriu o caminho!'] };
    fs.writeFileSync(nf, JSON.stringify(npcs));
    fs.writeFileSync(path.join(dir, 'dialogos', 'teste_chave.json'), JSON.stringify({ id: 'teste_chave', start: 'oi', nodes: { oi: { text: 'Pode passar.', do: [{ flag: 'teste_ruinas' }] } } }));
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
    { const row = db.ratingOf(A.id); row.rating = 1300; db.saveRating(row, Date.now()); }
    await sleep(3100);
    r = await cmd(A.token, 'pvp.search');
    const bot2 = r.json.offers.find((o) => o && o.bot);
    r = await cmd(A.token, 'pvp.fight', { index: bot2.i, monsters: [A.mon] });
    const pv2 = r.json.result.pvp;
    check('Gladiadores não levam além da faixa Ouro (vitória acima de 1250 não dá pontos)', r.status === 200 && ((pv2.won && pv2.delta === 0) || (!pv2.won && pv2.delta < 0)), JSON.stringify(pv2));
    { const row = db.ratingOf(A.id); row.rating = 1000 + pv.delta; db.saveRating(row, Date.now()); }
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
    await sleep(100);   // pedidos de caminho: no máximo um a cada 80 ms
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

    // ---------------------------------------------------------
    section('Progressão da história: portais e NPCs que dependem dela');
    {
      const vila = T.content().maps.vila;
      const pr = vila.portals.find((pt) => pt.to === 'ruinas');
      await T.teleport(A, 'vila', vila.spawn[0], vila.spawn[1]);
      const mp = A.c.map.map;
      check('portal com requisito aparece fechado para quem não cumpre', mp.portals.find((pt) => pt.x === pr.x && pt.y === pr.y).locked === true);
      check('NPC que depende da história não aparece antes', !mp.npcs.some((n) => n.id === 'teste_secreto') && mp.npcs.some((n) => n.id === 'teste_chave'));
      check('o aparelho não recebe a condição (só o resultado)', mp.portals.every((pt) => pt.requires === undefined));
      check('NPC escondido não bloqueia a passagem', vila.grid[(vila.spawn[1] + 2) * vila.width + vila.spawn[0] - 3] === 1);
      await T.teleport(A, 'vila', pr.x + 1, pr.y - 2);
      A.c.drain();
      await sleep(100);   // pedidos de caminho: no máximo um a cada 80 ms (o último foi na sala do chefe)
      A.c.send({ t: 'go', x: pr.x + 1, y: pr.y });
      const locked = await A.c.waitFor((x) => x.t === 'err', 5000);
      await sleep(200);
      check('andar até o portal fechado: aviso e continua no mapa', locked && /guarda/.test(locked.text) && T.world.presence(A.id).map === 'vila');
      let rr = await cmd(A.token, 'npc.talk', { npc: 'teste_secreto' });
      check('conversar com NPC que ainda não aparece: recusado', rr.status === 409);
      await T.goToNpc(A, 'teste_chave');
      A.c.drain();
      rr = await cmd(A.token, 'npc.talk', { npc: 'teste_chave' });
      const vis = await A.c.waitFor((x) => x.t === 'vis');
      check('ganhou o marcador: o NPC aparece e o portal abre na hora', rr.status === 200 && vis && vis.npcs.some((n) => n.id === 'teste_secreto') && vis.locked.every((l) => !l));
      await T.goToNpc(A, 'teste_secreto');
      rr = await cmd(A.token, 'npc.talk', { npc: 'teste_secreto' });
      check('agora dá para conversar com ele', rr.status === 200 && /caminho/.test(rr.json.dialog.text[0]));
      await T.teleport(A, 'vila', pr.x + 1, pr.y - 2);
      A.c.drain();
      await sleep(100);
      A.c.send({ t: 'go', x: pr.x + 1, y: pr.y });
      const moved = await A.c.waitFor((x) => x.t === 'map' && x.map.id === 'ruinas', 5000);
      check('portal aberto: passa para o outro mapa', !!moved);
    }

    // ---------------------------------------------------------
    section('Filtro de palavras (chat e nomes)');
    const vila = T.content().maps.vila;
    for (const pl of [A, B, Cc]) { await T.teleport(pl, 'vila', vila.spawn[0], vila.spawn[1]); await sleep(120); }
    const sayAndGet = async (from, to, text) => {
      to.c.drain();
      await sleep(250);
      from.c.send({ t: 'say', text });
      const got = await to.c.waitFor((x) => x.t === 'say' && x.name === from.name, 2000);
      return got ? got.text : null;
    };
    check('palavrão vira ***', (await sayAndGet(A, B, 'que porra é essa')) === 'que ***** é essa');
    check('com números no lugar de letras e maiúsculas também', (await sayAndGet(A, B, 'P0RR4 meu')) === '***** meu');
    check('letras repetidas e plural também', (await sayAndGet(A, B, 'porrraaa caralhos')) === '******** ********');
    check('palavras normais que contêm um palavrão não mudam', (await sayAndGet(A, B, 'computador e cultura')) === 'computador e cultura');
    A.c.drain(); B.c.drain();
    A.c.send({ t: 'whisper', to: 'Bia', text: 'sua merda' });
    let wm = await B.c.waitFor((x) => x.t === 'whisper');
    check('sussurro também passa pelo filtro', wm && wm.text === 'sua *****');
    r = await T.req('POST', '/api/auth/register', { username: 'ofensivo', password: 'segredo1' });
    const tokO = r.json.token;
    r = await cmd(tokO, 'char.create', { name: 'Porra Louca', look: { skin: 1, hair: 0, hairColor: 0, hat: 1, hatColor: 0, outfit: 0, color: 0, color2: 0, eyes: 0 } });
    check('nome de personagem com palavrão: recusado', r.status === 400 && /permitido/.test(r.json.error));
    r = await cmd(A.token, 'monster.rename', { id: A.mon, name: 'Merda' });
    check('nome de monstro com palavrão: recusado', r.status === 400);

    // ---------------------------------------------------------
    section('Moderação');
    r = await cmd(B.token, 'mod.reports');
    check('quem não é da equipe não vê os comandos de moderação', r.status === 404);
    B.c.drain();
    B.c.send({ t: 'say', text: '/silenciar Caio 5' });
    let me2 = await B.c.waitFor((x) => x.t === 'err');
    check('comando de moderação no chat: "desconhecido" para jogador comum', me2 && /desconhecido/.test(me2.text));
    db.setRole(A.id, 'admin');
    A.c.drain();
    r = await cmd(B.token, 'report.player', { name: 'Caio', reason: 'ofensa', note: 'xingou' });
    let note = await A.c.waitFor((x) => x.t === 'sys' && /denúncia/.test(x.text));
    check('moderador online é avisado de denúncia nova', !!note);
    r = await cmd(A.token, 'mod.reports');
    const rep = r.json.reports.find((x) => x.target === 'Caio');
    check('fila de denúncias para a equipe', r.status === 200 && rep && rep.reporter === 'Bia' && rep.reason === 'ofensa');
    Cc.c.drain();
    A.c.send({ t: 'say', text: '/silenciar Caio 5 falou palavrão' });
    note = await Cc.c.waitFor((x) => x.t === 'sys' && /silenciado/.test(x.text));
    check('silenciar pelo chat (/silenciar nome minutos motivo)', !!note);
    B.c.drain();
    await sleep(250);
    Cc.c.send({ t: 'say', text: 'oi gente' });
    me2 = await Cc.c.waitFor((x) => x.t === 'err' && /silenciado/.test(x.text));
    await sleep(150);
    check('silenciado não fala (ninguém recebe)', !!me2 && !B.c.got((x) => x.t === 'say' && x.name === 'Caio'));
    Cc.c.send({ t: 'whisper', to: 'Bia', text: 'oi' });
    await sleep(200);
    check('silenciado também não sussurra', !B.c.got((x) => x.t === 'whisper'));
    r = await cmd(A.token, 'mod.unmute', { name: 'Caio' });
    await sleep(250);
    Cc.c.send({ t: 'say', text: 'voltei' });
    const back = await B.c.waitFor((x) => x.t === 'say' && x.text === 'voltei');
    check('tirar o silêncio', r.status === 200 && !!back);
    r = await cmd(A.token, 'mod.player', { name: 'caio' });
    check('ficha do jogador (denúncias e histórico da moderação)', r.status === 200 && r.json.player.reports.length >= 1 && r.json.player.log.some((l) => l.action === 'silenciar') && r.json.player.online);
    r = await cmd(A.token, 'mod.resolve', { id: rep.id, status: 'resolved', note: 'silenciado' });
    const resolved = (await cmd(A.token, 'mod.reports', { status: 'resolved' })).json.reports;
    check('resolver denúncia', r.status === 200 && resolved.some((x) => x.id === rep.id) && !(await cmd(A.token, 'mod.reports')).json.reports.some((x) => x.id === rep.id));
    r = await cmd(A.token, 'mod.warn', { name: 'Caio', text: 'Respeite os outros jogadores.' });
    const warnMail = (await cmd(Cc.token, 'mail.list')).json.mail.find((x) => x.sender === 'Moderação');
    check('aviso chega pelo correio', r.status === 200 && warnMail && /Respeite/.test(warnMail.body));
    // cargos: moderador tem limites
    r = await cmd(A.token, 'mod.role', { name: 'Bia', role: 'mod' });
    check('admin promove moderador', r.status === 200);
    r = await cmd(B.token, 'mod.ban', { name: 'Ana', hours: 1 });
    check('moderador não pune alguém da equipe', r.status === 403);
    r = await cmd(B.token, 'mod.ban', { name: 'Caio', hours: 0 });
    check('moderador não bane para sempre', r.status === 403);
    r = await cmd(B.token, 'mod.ban', { name: 'Caio', hours: 500 });
    check('moderador suspende no máximo 7 dias', r.status === 403);
    r = await cmd(B.token, 'mod.announce', { text: 'oi' });
    check('anúncio é só para administrador', r.status === 404);
    // expulsar e banir
    Cc.c.drain();
    r = await cmd(B.token, 'mod.kick', { name: 'Caio', reason: 'teste' });
    let bye = await Cc.c.waitFor((x) => x.t === 'bye');
    check('expulsar desconecta do mundo', r.status === 200 && bye && bye.reason === 'kick');
    await T.online(Cc);
    r = await cmd(B.token, 'mod.ban', { name: 'Caio', hours: 2, reason: 'ofensas' });
    bye = await Cc.c.waitFor((x) => x.t === 'bye');
    check('suspender derruba o jogador', r.status === 200 && bye && bye.reason === 'ban' && /suspensa/.test(bye.text));
    r = await cmd(Cc.token, 'state');
    check('conta suspensa: sessão antiga não vale mais', r.status === 401 || r.status === 403);
    r = await T.req('POST', '/api/auth/login', { username: 'caio', password: 'segredo1' });
    check('conta suspensa não entra (mostra até quando e o motivo)', r.status === 403 && /ofensas/.test(r.json.error));
    r = await cmd(A.token, 'mod.unban', { name: 'Caio' });
    r = await T.req('POST', '/api/auth/login', { username: 'caio', password: 'segredo1' });
    check('tirar a suspensão', r.status === 200);
    Cc.token = r.json.token;
    r = await cmd(A.token, 'mod.rename', { name: 'Caio', to: 'Merda' });
    check('renomear para nome proibido: recusado', r.status === 400);
    r = await cmd(A.token, 'mod.rename', { name: 'Caio', to: 'Caio Renomeado' });
    check('renomear personagem com nome ofensivo', r.status === 200 && (await T.req('GET', '/api/me', undefined, Cc.token)).json.character.name === 'Caio Renomeado');
    r = await cmd(A.token, 'mod.mail', { name: 'Caio Renomeado', subject: 'Compensação', body: 'Desculpe o transtorno.', gold: 100 });
    const comp = (await cmd(Cc.token, 'mail.list')).json.mail.find((x) => x.subject === 'Compensação');
    check('admin manda presente pelo correio', r.status === 200 && comp && comp.attach.gold === 100);
    A.c.drain(); B.c.drain();
    r = await cmd(A.token, 'mod.announce', { text: 'Manutenção às 22h' });
    note = await B.c.waitFor((x) => x.t === 'sys' && /Manutenção/.test(x.text));
    check('anúncio para todos', r.status === 200 && !!note);
    r = await cmd(A.token, 'mod.log');
    check('tudo fica registrado', r.status === 200 && ['silenciar', 'banir', 'desbanir', 'renomear', 'anúncio', 'cargo'].every((a) => r.json.log.some((l) => l.action === a)));

    // ---------------------------------------------------------
    section('Segurança da conta');
    const other = (await T.req('POST', '/api/auth/login', { username: 'bia', password: 'segredo1' })).json.token;
    r = await T.req('POST', '/api/account/password', { old: 'errada', password: 'novaSenha9' }, B.token);
    check('trocar senha com a senha atual errada: recusado', r.status === 401);
    r = await T.req('POST', '/api/account/password', { old: 'segredo1', password: 'novaSenha9' }, B.token);
    check('trocar senha', r.status === 200);
    check('os outros aparelhos saem (sessão antiga não vale)', (await cmd(other, 'state')).status === 401);
    check('este aparelho continua', (await cmd(B.token, 'state')).status === 200);
    check('senha nova funciona', (await T.req('POST', '/api/auth/login', { username: 'bia', password: 'novaSenha9' })).status === 200);
    r = await T.req('POST', '/api/account/recovery', { password: 'novaSenha9' }, B.token);
    const code = r.json && r.json.code;
    check('código de recuperação (mostrado uma vez)', r.status === 200 && /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code));
    r = await T.req('POST', '/api/auth/recover', { username: 'bia', code: 'AAAA-BBBB-CCCC-DDDD', password: 'outraSenha7' });
    check('código errado: recusado', r.status === 401);
    r = await T.req('POST', '/api/auth/recover', { username: 'bia', code: code.toLowerCase().replace(/-/g, ' '), password: 'outraSenha7' });
    check('esqueceu a senha: código certo define senha nova e entra', r.status === 200 && r.json.token);
    B.token = r.json.token;
    r = await T.req('POST', '/api/auth/recover', { username: 'bia', code, password: 'maisUma55' });
    check('o código vale uma vez só', r.status === 401);
    r = await T.req('POST', '/api/account/delete', { password: 'errada' }, tokO);
    check('apagar conta com senha errada: recusado', r.status === 401);
    r = await T.req('POST', '/api/account/delete', { password: 'segredo1' }, tokO);
    check('apagar a conta', r.status === 200 && (await T.req('POST', '/api/auth/login', { username: 'ofensivo', password: 'segredo1' })).status === 401);
    r = await T.req('POST', '/api/auth/register', { username: 'ofensivo', password: 'segredo1' });
    check('o nome de usuário fica livre de novo', r.status === 200);

    // ---------------------------------------------------------
    section('Cópias de segurança do banco');
    {
      const os = require('os');
      const { createServer } = require('../server/index.js');
      const { openDb } = require('../server/db');
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'beast-backup-'));
      const srv2 = createServer({ port: 0, host: '127.0.0.1', dbPath: path.join(tmp, 'jogo.db'), dev: false, contentDir: T.dir });
      srv2.db.insertAccount('copiado', 'x', Date.now());
      const f1 = srv2.backups.maybe();
      check('cópia do dia feita (VACUUM INTO)', f1 && fs.existsSync(f1));
      check('não repete antes de 24 h', srv2.backups.maybe() === null);
      const copy = openDb(f1);
      check('a cópia abre e tem os dados', !!copy.accountByName('copiado'));
      copy.close();
      for (let i = 0; i < 9; i++) srv2.backups.now();
      check('guarda só as 7 mais recentes', srv2.backups.list().length === 7);
      // espera o servidor fechar: o banco só é fechado no 'close' (no Windows, apagar arquivo aberto dá EPERM)
      await new Promise((resolve) => srv2.shutdown(resolve));
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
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
