// =============================================================
// Testes dos sistemas de MMO (servidor): Coliseu (PvP assíncrono,
// ranking e temporadas), chefes (Regional e Global), moderação e segurança da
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
    // chefes: docilização sempre dá certo no teste (a sorte não pode decidir), espera curta
    const bf = path.join(dir, 'bosses.json');
    const bosses = JSON.parse(fs.readFileSync(bf, 'utf8'));
    Object.assign(bosses.rei_do_bosque, { capture: 1, cooldown: 60 });
    Object.assign(bosses.hidra_do_brejo, { capture: 1, lobby: 20, respawn: [10, 10] });
    // Caçada aos Soberanos (v0.33): o chefe do dia é sorteado por conta; no teste todos se docilizam e, na caçada, ficam
    // fracos (a sorte não decide a vitória da equipe forte)
    for (const b of Object.values(bosses)) { b.capture = 1; b.cacada = { hp: 0.6, dmg: 0.1 }; }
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
    // Ilha dos Desafios: no teste os bandos ficam 10 níveis abaixo da equipe forte (do 100), para a vitória vir logo
    // (o teste repete até vencer e confere o que de fato aconteceu)
    const ilf = path.join(dir, 'mapas', 'ilha_dos_desafios.json');
    const ilha = JSON.parse(fs.readFileSync(ilf, 'utf8'));
    for (const sp of ilha.spawns) sp.levels = [90, 90];
    fs.writeFileSync(ilf, JSON.stringify(ilha));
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
    check('começa com 1000 pontos, energia cheia e sem defesa', r.status === 200 && r.json.pvp.rating === 1000 && r.json.pvp.energy.v === T.G.ENERGY.max && r.json.pvp.energy.cost === T.G.ENERGY.cost.pvp && r.json.pvp.defense.length === 0 && r.json.pvp.season.n === 1);
    {
      // v0.50: a tela mostra a faixa com a barra até a próxima, o prêmio de cada faixa e quanto rende uma vitória
      const P = r.json.pvp;
      check('Coliseu (v0.50): a faixa e quanto falta para a próxima (Bronze, 100 pontos para a Prata)', P.tierId === 'bronze' && P.next && P.next.id === 'prata' && P.next.need === 100 && P.next.from === 0, JSON.stringify({ t: P.tierId, n: P.next }));
      check('Coliseu (v0.50): as 5 faixas com o prêmio de cada uma (e o título da Mestre)', P.tiers.length === 5 && P.tiers.every((t) => t.id && t.reward && t.reward.gold > 0) && P.tiers[4].title === 'Mestre do Coliseu' && P.fights === 0 && P.minFights === 5);
      check('Coliseu (v0.50): cada vitória (ouro contra domador > contra Gladiador, pontos do passe)', P.perWin.player > P.perWin.bot && P.perWin.pass === T.content().pass.xp.pvp && P.perWin.botCap === 'Ouro' && P.offers.length === 0 && P.offersLeft === 0, JSON.stringify(P.perWin));
    }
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
    check('Coliseu (v0.50): cada oponente mostra quanto vale (mesma pontuação: +16 / −16 e o ouro pelo nível)', offB.win === 16 && offB.loss === -16 && offB.gold === Math.round(25 + 2 * offB.team[0].level) && offB.tierId === 'bronze' && r.json.offersLeft > 9 * 60e3, JSON.stringify({ w: offB.win, l: offB.loss, g: offB.gold }));
    {
      const info = await cmd(A.token, 'pvp.info');
      check('Coliseu (v0.50): a lista de oponentes volta no pvp.info (a tela reabre com ela)', info.json.pvp.offers.length === 3 && info.json.pvp.offers.some((o) => o && o.name === 'Bia') && info.json.pvp.offersLeft > 0);
    }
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
    check('Coliseu (v0.50): o que a lista mostrou é o que a luta deu (pontos e ouro)', pv.delta === (pv.won ? offB.win : offB.loss) && pv.gold === (pv.won ? offB.gold : 0), JSON.stringify(pv));
    check('Coliseu (v0.50): o resultado traz a faixa, a barra, as lutas da temporada e os pontos do passe', pv.tierId === 'bronze' && pv.beforeTier === 'bronze' && pv.next && pv.next.id === 'prata' && pv.next.need === 1100 - pv.after && pv.fights === 1 && pv.minFights === 5
      && (pv.won ? pv.passXp === T.content().pass.xp.pvp && pv.pass && pv.pass.xp >= pv.passXp : !pv.passXp), JSON.stringify(pv));
    check('cada luta no Coliseu gasta ' + T.G.ENERGY.cost.pvp + ' de energia', fight1.energy.v === T.G.ENERGY.max - T.G.ENERGY.cost.pvp && fight1.state.energy.v === T.G.ENERGY.max - T.G.ENERGY.cost.pvp);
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
    // v0.45: contra jogador (e chefe), a luta passa inteira na tela e o servidor espera o tempo dela antes da próxima
    {
      T.game.setFightWatch(null);
      await sleep(3100);
      r = await cmd(A.token, 'pvp.search');
      const [o1, o2] = r.json.offers.filter((o) => o);
      r = await cmd(A.token, 'pvp.fight', { index: o1.i, monsters: [A.mon] });
      const secs = r.status === 200 ? CL.replay(r.json.battle.setup).time : 0;
      const r2 = await cmd(A.token, 'pvp.fight', { index: o2.i, monsters: [A.mon] });
      check('Coliseu: a próxima luta só depois de a de agora terminar na tela (' + secs.toFixed(0) + ' s; sem pular nem acelerar)', r.status === 200 && secs > 2 && r2.status === 409 && /ainda está acontecendo/.test(r2.json.error), r2.json && r2.json.error);
      T.game.setFightWatch(0);
    }
    { const row = db.ratingOf(A.id); row.rating = 1300; db.saveRating(row, Date.now()); }
    await sleep(3100);
    r = await cmd(A.token, 'pvp.search');
    const bot2 = r.json.offers.find((o) => o && o.bot);
    check('Coliseu (v0.50): acima da faixa Ouro, o Gladiador mostra que a vitória não dá pontos', bot2.win === 0 && bot2.loss < 0 && bot2.tierId, JSON.stringify(bot2 && { w: bot2.win, l: bot2.loss }));
    r = await cmd(A.token, 'pvp.fight', { index: bot2.i, monsters: [A.mon] });
    const pv2 = r.json.result.pvp;
    check('Gladiadores não levam além da faixa Ouro (vitória acima de 1250 não dá pontos)', r.status === 200 && ((pv2.won && pv2.delta === 0) || (!pv2.won && pv2.delta < 0)), JSON.stringify(pv2));
    { const row = db.ratingOf(A.id); row.rating = 1000 + pv.delta; db.saveRating(row, Date.now()); }
    // sem energia, sem luta (e nada muda)
    grant('ana', (p) => { p.energy = { v: T.G.ENERGY.cost.pvp - 1, t: Date.now() }; });
    await sleep(3100);
    r = await cmd(A.token, 'pvp.search');
    const any = r.json.offers.find((o) => o);
    const ratingBefore = db.ratingOf(A.id).rating;
    r = await cmd(A.token, 'pvp.fight', { index: any.i, monsters: [A.mon] });
    check('sem energia: recusado, sem gastar nem mudar a pontuação', r.status === 409 && /Energia insuficiente/.test(r.json.error) && db.ratingOf(A.id).rating === ratingBefore && (await T.state(A)).energy.v === T.G.ENERGY.cost.pvp - 1);
    // a energia volta sozinha com o tempo (1 a cada 6 min)
    grant('ana', (p) => { p.energy = { v: 1, t: Date.now() - 3 * 6 * 60000 - 1000 }; });
    r = await cmd(A.token, 'pvp.info');
    check('energia recupera com o tempo (3 pontos em 18 min)', r.json.pvp.energy.v === 4, JSON.stringify(r.json.pvp.energy));
    grant('ana', (p) => { p.energy = { v: 100, t: Date.now() }; });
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
    // teto das lutas: defesa forte demais para todos os seus monstros não aparece; e quem luta é conferido
    r = await cmd(Cc.token, 'pvp.defense', { monsters: [Cc.mon] });
    const caioLv = (await T.state(Cc)).monsters[Cc.mon].level;
    grant('caio', (p) => { p.monsters[Cc.mon].level = 60; });
    await sleep(3100);
    r = await cmd(A.token, 'pvp.search');
    check('teto das lutas: defesa mais de ' + T.G.LEVEL_CAP + ' níveis acima do seu monstro mais forte não aparece', r.status === 200 && !r.json.offers.some((o) => o && o.name === 'Caio'));
    const lvBefore = {};
    grant('ana', (p) => { for (const id of p.team) { lvBefore[id] = p.monsters[id].level; p.monsters[id].level = id === A.mon ? 5 : 40; } });
    await sleep(3100);
    r = await cmd(A.token, 'pvp.search');
    const bot3 = r.json.offers.find((o) => o && o.bot && o.team.every((x) => x.level > 5 + T.G.LEVEL_CAP));
    r = await cmd(A.token, 'pvp.fight', { index: bot3.i, monsters: [A.mon] });
    check('teto das lutas no Coliseu: monstro mais de ' + T.G.LEVEL_CAP + ' níveis abaixo do oponente não luta', r.status === 409 && /Forte demais/.test(r.json.error), JSON.stringify(r.json));
    grant('ana', (p) => { for (const id of p.team) p.monsters[id].level = lvBefore[id]; });
    grant('caio', (p) => { p.monsters[Cc.mon].level = caioLv; });
    // (v0.51) o Gladiador luta pelo menos no nível do monstro mais forte que entra na luta: antes vinha só da equipe
    // ativa na hora de procurar, e com ela fraca os monstros fortes da reserva venciam sempre
    {
      const lvTeam = {};
      grant('ana', (p) => {
        for (const id of p.team) { lvTeam[id] = p.monsters[id].level; p.monsters[id].level = 1; }
        const forte = JSON.parse(JSON.stringify(p.monsters[p.team[0]]));
        forte.id = 'mForteReserva'; forte.name = 'Forte'; forte.level = 60;
        p.monsters[forte.id] = forte; p.reserve.push(forte.id);
      });
      await sleep(3100);
      r = await cmd(A.token, 'pvp.search');
      const botLow = r.json.offers.find((o) => o && o.bot);
      check('(com a equipe ativa no nível 1, o Gladiador oferecido é do nível 1)', !!botLow && botLow.team.every((x) => x.level === 1), JSON.stringify(botLow && botLow.team.map((x) => x.level)));
      r = await cmd(A.token, 'pvp.fight', { index: botLow.i, monsters: ['mForteReserva'] });
      check('atacar com o monstro forte da reserva: o Gladiador luta no nível dele (60)', r.status === 200 && r.json.battle.setup.teamB.every((x) => x.level === 60) && replayOk(r.json.battle.setup, r.json.result),
        JSON.stringify(r.json && (r.json.error || r.json.battle.setup.teamB.map((x) => x.level))));
      grant('ana', (p) => { for (const id of Object.keys(lvTeam)) p.monsters[id].level = lvTeam[id]; delete p.monsters.mForteReserva; p.reserve = p.reserve.filter((x) => x !== 'mForteReserva'); });
    }
    await sleep(3100);
    r = await cmd(A.token, 'pvp.search');
    check('... e a mesma defesa, ao alcance, aparece', r.status === 200 && r.json.offers.some((o) => o && o.name === 'Caio'));
    await cmd(Cc.token, 'pvp.defense', { monsters: [] });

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
    section('Boss Regional (Soberano): solo, sorteado e guardado até ser vencido');
    const bosque = T.content().maps.bosque;
    const bossDef = T.content().bosses.rei_do_bosque;
    const G = T.G;
    // equipe forte de 3 (cópias do primeiro monstro, nível 100)
    const strong = (p) => {
      const base = p.monsters[p.team[0]];
      while (p.team.length < 3) { const m = JSON.parse(JSON.stringify(base)); m.id = base.id + '_' + p.team.length; p.monsters[m.id] = m; p.team.push(m.id); }
      for (const id of p.team) { const m = p.monsters[id]; m.level = 100; m.hpFrac = 1; m.ko = false; }
      p.encounter = null;
    };
    grant('ana', strong); grant('bia', strong);
    grant('ana', (p) => { p.quests.teste_boss = { step: 0, n: 0, started: Date.now() }; });
    const fullEnergy = (p) => { p.energy = { v: 300, t: Date.now() }; };
    grant('ana', fullEnergy); grant('bia', fullEnergy);
    let st = await T.state(A);
    const teamA = st.team.slice();
    await T.teleport(A, 'bosque', bosque.spawn[0], bosque.spawn[1]);
    await T.teleport(B, 'bosque', bosque.spawn[0], bosque.spawn[1] + 1);
    const mb = A.c.map.bosses.find((b) => b.id === 'rei_do_bosque');
    check('o chefe aparece no mapa como regional (aparência, nível, sem atributos)', mb && mb.st === 'idle' && mb.type === 'regional' && mb.mon.family === bossDef.spec.family && mb.mon.level === bossDef.spec.level && !mb.mon.baseStats);
    // o chefe passeia perto de casa, mais devagar que os monstros, e todos no canal veem (repete até ele andar)
    const bsB = T.world._debug.channels.get('bosque').find((i) => i.n === A.c.map.channel).bosses.get('rei_do_bosque');
    let walked = null;
    for (let k = 0; k < 60 && !walked; k++) {
      bsB.nextWander = 0; bsB.holdUntil = 0;
      T.world._debug.tick();
      walked = A.c.msgs.find((x) => x.t === 'bmv' && x.id === 'rei_do_bosque' && x.p.length > 1);
      if (!walked) await sleep(30);
    }
    await sleep(120);
    check('o chefe passeia perto de casa (todos veem o caminho)', !!walked && walked.p.every(([x, y]) => Math.abs(x - bossDef.x) <= 5 && Math.abs(y - bossDef.y) <= 5) && !!B.c.msgs.find((x) => x.t === 'bmv' && x.id === 'rei_do_bosque'));
    check('chefes andam mais devagar que os monstros', G.BOSS_SPEED < G.MONSTER_SPEED);
    r = await cmd(A.token, 'boss.info', { id: 'rei_do_bosque' });
    const sov = r.json && r.json.boss && r.json.boss.mon;
    check('painel: o Soberano deste jogador (sorteado), comportamentos, dica e poção', r.status === 200 && sov && sov.family === bossDef.spec.family && sov.abilities && r.json.boss.mechanics.length > 0 && r.json.boss.hint && r.json.boss.potion === 'sovereign'
      && r.json.boss.sure === 'sovereignSure' && r.json.boss.sureHave === 0);
    r = await cmd(A.token, 'boss.info', { id: 'rei_do_bosque' });
    check('o Soberano fica guardado (o mesmo até ser vencido)', r.status === 200 && r.json.boss.mon.id === sov.id && JSON.stringify(r.json.boss.mon.abilities) === JSON.stringify(sov.abilities));
    const sameLook = (a, b) => !!a && !!b && JSON.stringify(a.colors) === JSON.stringify(b.colors) && JSON.stringify(a.tint) === JSON.stringify(b.tint) && a.model === b.model && a.size === b.size;
    check('no mapa, cada um vê o SEU Soberano: a mesma aparência do painel e da luta', sameLook(mb.mon, sov));
    check('o Soberano nasce com as cores dele (variação e toque sorteados no servidor)', !!sov && T.G.bossTintOk(sov.tint) && !!mb.mon.tint);
    r = await cmd(B.token, 'boss.info', { id: 'rei_do_bosque' });
    check('cada jogador tem o seu Soberano', r.status === 200 && r.json.boss.mon.id !== sov.id);
    const mbB = B.c.map.bosses.find((b) => b.id === 'rei_do_bosque');
    check('... e o mapa do outro jogador mostra o Soberano dele (aparência diferente)', sameLook(mbB && mbB.mon, r.json.boss.mon) && !sameLook(mbB.mon, sov));
    // Soberano sorteado antes das cores (v0.17): ganha as suas, fixas, tiradas do id
    grant('bia', (p) => { delete p.sovereigns.rei_do_bosque.tint; });
    r = await cmd(B.token, 'boss.info', { id: 'rei_do_bosque' });
    const sovOld = r.json && r.json.boss && r.json.boss.mon;
    check('Soberano antigo (sem cores): ganha as suas, tiradas do id (sempre as mesmas)', !!sovOld && T.G.bossTintOk(sovOld.tint) && JSON.stringify(sovOld.tint) === JSON.stringify(T.G.rollBossTint(T.G.makeRng(T.G.hashString(sovOld.id)))));
    r = await cmd(Cc.token, 'boss.info', { id: 'rei_do_bosque' });
    check('painel longe do mapa do chefe: recusado', r.status === 409);
    A.c.drain();
    A.c.send({ t: 'boss.join', id: 'rei_do_bosque', monsters: [B.mon] });
    let e = await A.c.waitFor((x) => x.t === 'err');
    check('entrar com monstro de outra conta: recusado', e && /equipe/.test(e.text));
    await sleep(100);
    A.c.send({ t: 'boss.join', id: 'rei_do_bosque', monsters: [A.mon, A.mon] });
    e = await A.c.waitFor((x) => x.t === 'err');
    check('monstro repetido: recusado', !!e);
    await sleep(100);
    A.c.send({ t: 'boss.join', id: 'rei_do_bosque', monsters: teamA.concat([A.mon]) });
    e = await A.c.waitFor((x) => x.t === 'err');
    check('mais de 3 monstros: recusado', !!e);
    grant('ana', (p) => { p.monsters[A.mon].ko = true; p.monsters[A.mon].hpFrac = 0; });
    await sleep(100);
    A.c.send({ t: 'boss.join', id: 'rei_do_bosque', monsters: [A.mon] });
    e = await A.c.waitFor((x) => x.t === 'err');
    check('monstro nocauteado não entra', e && /nocauteado/.test(e.text));
    grant('ana', strong);
    grant('ana', (p) => { p.energy = { v: 10, t: Date.now() }; });
    await sleep(100);
    A.c.send({ t: 'boss.join', id: 'rei_do_bosque', monsters: teamA });
    e = await A.c.waitFor((x) => x.t === 'err');
    check('sem energia (o Soberano pede ' + T.G.ENERGY.cost.regional + '): recusado', e && /Energia insuficiente/.test(e.text));
    grant('ana', fullEnergy);
    grant('ana', (p) => { p.items.t_trapper_10 = 1; p.jobs.trapper = { lv: 10, xp: 0 }; });   // Caçador: extrai do chefe
    await sleep(100);
    A.c.drain(); B.c.drain();
    T.game.setFightWatch(null);   // v0.45: a espera de verdade (o tempo da luta) só nesta luta
    A.c.send({ t: 'boss.join', id: 'rei_do_bosque', monsters: teamA });
    const fa = await A.c.waitFor((x) => x.t === 'boss.fight', 20000);
    r = await cmd(A.token, 'boss.docilize', { potion: 'sovereign' });
    check('docilizar o chefe antes de a luta terminar na tela: recusado (sem pular, v0.45)', r.status === 409 && /ainda está acontecendo/.test(r.json.error), r.json && r.json.error);
    T.game.setFightWatch(0);
    const posA = T.world.presence(A.id);
    check('longe do chefe: anda até ele e a luta começa na hora (sem sala)', fa && posA && Math.max(Math.abs(posA.x - bossDef.x), Math.abs(posA.y - bossDef.y)) <= 4 && !B.c.got((x) => x.t === 'boss' && x.st !== 'idle'));
    const bossF = fa && fa.battle.setup.teamB[0];
    check('a luta: os 3 monstros do jogador contra o Soberano dele', fa && fa.type === 'regional' && fa.battle.setup.teamA.length === 3 && fa.yours.length === 3 && bossF.id === sov.id && JSON.stringify(bossF.abilities) === JSON.stringify(sov.abilities));
    check('o Soberano é a criatura única do chefe (modelo e kit próprios, porte enorme)', bossF && bossF.model === 'rei_do_bosque' && bossF.abilities.basic === T.G.BOSS_MODELS.rei_do_bosque.kit[0] && bossF.size === T.G.BOSS_PORTES.enorme.size);
    check('... com as mesmas cores do mapa e do painel', bossF && JSON.stringify(bossF.tint) === JSON.stringify(sov.tint));
    check('o chefe tem os comportamentos do conteúdo', bossF && bossF.boss.hp === bossDef.hp && bossF.boss.dmg === bossDef.dmg && bossF.boss.cc === bossDef.cc && JSON.stringify(bossF.boss.mechanics) === JSON.stringify(bossDef.mechanics) && fa.battle.setup.mode === 'boss');
    check('o aparelho reproduz a luta do chefe igual ao servidor', fa && replayOk(fa.battle.setup, fa.result));
    check('vitória (equipe forte)', fa && fa.won && fa.result.winner === 0);
    check('a luta do Soberano gastou ' + T.G.ENERGY.cost.regional + ' de energia', fa && fa.state.energy.v === 300 - T.G.ENERGY.cost.regional, fa && JSON.stringify(fa.state.energy));
    check('recompensa, experiência para cada monstro e insígnia de chefe', fa && fa.rewards && fa.rewards.got.length > 0 && fa.state.items.bossToken === 1 && fa.rewards.xp.length === 3);
    const exB = fa && fa.rewards.extract;
    check('Caçador: extrai do chefe e a tela recebe o que saiu (o bumerangue passa no fim da luta)', !!exB && Object.values(exB.items).reduce((a, n) => a + n, 0) === 1 &&
      Object.keys(exB.items).every((id) => fa.state.items[id] >= 1 && T.G.ITEMS[id].job === 'trapper'), JSON.stringify(exB));
    check('conta vitórias contra chefes e conquista', fa && fa.state.stats.bossWins === 1 && fa.notes.some((n) => /Caçador de chefes/.test(n)));
    check('missão "vencer o chefe" concluída', fa && fa.notes.some((n) => /Teste do Chefe/.test(n)) && fa.state.quests.teste_boss.done);
    check('a vida dos monstros depois da luta continua', fa && fa.state.monsters[teamA[0]].hpFrac === fa.result.fighters.find((f) => f.uid === fa.yours[0]).hpFrac);
    check('vitória oferece docilizar, só com a Poção Soberana (ou a Soberana Garantida, 100%)', fa && fa.rewards.capture && fa.rewards.capture.potion === 'sovereign' && fa.rewards.capture.have === 0
      && fa.rewards.capture.sure && fa.rewards.capture.sure.potion === 'sovereignSure' && fa.rewards.capture.sure.have === 0 && fa.rewards.capture.sure.chance === 1);
    check('o chefe continua no mapa para os outros (luta só deste jogador)', T.world.bossState('bosque', 'rei_do_bosque').st === 'idle');
    r = await cmd(A.token, 'boss.info', { id: 'rei_do_bosque' });
    check('vencido: da próxima vez é outro Soberano', r.status === 200 && r.json.boss.mon.id !== sov.id && r.json.boss.cooldown > 0);
    const nextLook = A.c.msgs.filter((x) => x.t === 'boss' && x.id === 'rei_do_bosque').pop();
    check('... e o mapa passa a mostrar o próximo Soberano (o mesmo do painel)', !!nextLook && sameLook(nextLook.mon, r.json.boss.mon) && !sameLook(nextLook.mon, sov));
    A.c.drain();
    A.c.send({ t: 'idle' });
    await sleep(100);
    A.c.send({ t: 'boss.join', id: 'rei_do_bosque', monsters: teamA });
    e = await A.c.waitFor((x) => x.t === 'err');
    check('logo depois de uma luta de chefe: espera um pouco (uma simulação por vez)', e && /Espere um pouco/.test(e.text));
    await sleep(3100);
    A.c.send({ t: 'boss.join', id: 'rei_do_bosque', monsters: teamA });
    e = await A.c.waitFor((x) => x.t === 'err');
    check('depois de vencer: espera o tempo de volta do Soberano', e && /recuperando/.test(e.text));
    // docilizar: só com a poção especial certa, uma tentativa por vitória
    r = await cmd(A.token, 'boss.docilize', { potion: 'docile' });
    check('docilizar chefe com poção comum: recusado', r.status === 409);
    r = await cmd(A.token, 'boss.docilize', { potion: 'sovereign' });
    check('sem a Poção Soberana: recusado', r.status === 409 && /não tem/.test(r.json.error));
    grant('ana', (p) => { p.potions.sovereign = 2; p.potions.celestial = 1; });
    r = await cmd(A.token, 'boss.docilize', { potion: 'celestial' });
    check('Poção Celeste num Soberano: recusada', r.status === 409 && /Soberana/.test(r.json.error));
    r = await cmd(A.token, 'boss.docilize', { potion: 'sovereign' });
    const cap = r.json && r.json.monster;
    check('docilizou o Soberano (a poção foi gasta)', r.status === 200 && r.json.success && cap && r.json.state.potions.sovereign === 1 && r.json.state.monsters[cap.id]);
    check('capturado: a mesma criatura, 10% melhor, bem menor (porte enorme docilizado), sem nada de chefe', cap && cap.family === bossF.family && cap.model === bossF.model && JSON.stringify(cap.abilities) === JSON.stringify(bossF.abilities) && Math.abs(cap.baseStats.hp - bossF.baseStats.hp * 1.1) < 0.01 && Math.abs(cap.growthMult - bossF.growthMult * 1.1) < 0.001 && cap.size === T.G.BOSS_PORTES.enorme.tamed && !cap.boss && cap.origin && cap.origin.type === 'regional');
    check('docilizado, guarda as cores do Soberano que venceu', cap && JSON.stringify(cap.tint) === JSON.stringify(bossF.tint));
    r = await cmd(A.token, 'boss.docilize', { potion: 'sovereign' });
    check('uma tentativa por vitória: a segunda é recusada', r.status === 409);
    // Soberano docilizado antes das cores (v0.17): ganha as suas ao carregar, tiradas do id
    grant('ana', (p) => { delete p.monsters[cap.id].tint; });
    const stTint = await T.state(A);
    check('Soberano docilizado antes das cores: ganha as suas, tiradas do id', !!stTint.monsters[cap.id] && T.G.bossTintOk(stTint.monsters[cap.id].tint) && JSON.stringify(stTint.monsters[cap.id].tint) === JSON.stringify(T.G.rollBossTint(T.G.makeRng(T.G.hashString(cap.id)))));
    // Boss Regional não tem sala: dois jogadores ao mesmo tempo, cada um com a sua luta
    B.c.drain();
    B.c.send({ t: 'boss.join', id: 'rei_do_bosque', monsters: [B.mon] });
    const fb = await B.c.waitFor((x) => x.t === 'boss.fight', 20000);
    check('outro jogador enfrenta o Soberano dele (só com o monstro que escolheu)', fb && fb.battle.setup.teamA.length === 1 && fb.battle.id !== fa.battle.id);

    // ---------------------------------------------------------
    section('Boss Global: só em grupo, fixo, 6 monstros divididos');
    const B2 = require('../server/bosses');
    check('divisão dos 6 monstros: dupla 3+3, trio 2+2+2, 4 jogadores 2+2+1+1, 6 jogadores 1 cada', JSON.stringify(B2.shares(2)) === '[3,3]' && JSON.stringify(B2.shares(3)) === '[2,2,2]' && JSON.stringify(B2.shares(4)) === '[2,2,1,1]' && JSON.stringify(B2.shares(6)) === '[1,1,1,1,1,1]');
    const covil = T.content().maps.covil_da_hidra;
    const hid = T.content().bosses.hidra_do_brejo;
    check('o chefe global é fixo: o mesmo monstro sempre (partes, habilidades, cores)', hid.type === 'global' && hid.mon.abilities && JSON.stringify(T.content().bosses.hidra_do_brejo.mon) === JSON.stringify(hid.mon));
    grant('ana', strong); grant('bia', strong); grant('caio', strong);
    grant('ana', (p) => { p.bossAt = {}; });
    grant('ana', fullEnergy); grant('bia', fullEnergy); grant('caio', fullEnergy);
    await sleep(3100);   // uma luta de chefe por vez para cada jogador
    st = await T.state(B);
    const teamB = st.team.slice();
    const cs = T.freeCells('covil_da_hidra', 3);
    await T.teleport(A, 'covil_da_hidra', cs[0][0], cs[0][1]);
    await T.teleport(B, 'covil_da_hidra', cs[1][0], cs[1][1]);
    await T.teleport(Cc, 'covil_da_hidra', cs[2][0], cs[2][1]);
    const mh = A.c.map.bosses.find((b) => b.id === 'hidra_do_brejo');
    check('o covil tem um chefe só, global', A.c.map.bosses.length === 1 && mh && mh.type === 'global' && mh.players[0] === 2);
    check('Boss Global: cores fixas (sem tom), iguais para todos', mh && mh.mon && mh.mon.model === hid.model && !mh.mon.tint && !hid.mon.tint);
    Cc.c.drain();
    Cc.c.send({ t: 'boss.join', id: 'hidra_do_brejo', monsters: [Cc.mon] });
    e = await Cc.c.waitFor((x) => x.t === 'err');
    check('sem grupo: recusado', e && /grupo/.test(e.text));
    // Ana e Bia formam um grupo
    A.c.send({ t: 'party.invite', name: 'Bia' });
    await B.c.waitFor((x) => x.t === 'party.invite');
    B.c.send({ t: 'party.accept' });
    await A.c.waitFor((x) => x.t === 'party' && x.party && x.party.members.length === 2);
    // teto das lutas: monstro mais de 10 níveis abaixo do chefe não entra
    grant('ana', (p) => { p.monsters[teamA[0]].level = hid.mon.level - T.G.LEVEL_CAP - 1; });
    await sleep(100);
    A.c.drain(); B.c.drain();
    A.c.send({ t: 'boss.join', id: 'hidra_do_brejo', monsters: teamA });
    e = await A.c.waitFor((x) => x.t === 'err');
    check('teto das lutas: com um monstro mais de ' + T.G.LEVEL_CAP + ' níveis abaixo do chefe, ninguém entra', e && /Forte demais/.test(e.text) && !B.c.got((x) => x.t === 'boss' && x.st === 'lobby'), e && e.text);
    grant('ana', strong);
    await sleep(100);
    A.c.drain(); B.c.drain(); Cc.c.drain();
    A.c.send({ t: 'boss.join', id: 'hidra_do_brejo', monsters: teamA });
    let upd = await B.c.waitFor((x) => x.t === 'boss' && x.id === 'hidra_do_brejo' && x.st === 'lobby', 15000);
    check('entrou na sala do grupo', upd && upd.lobby.names.length === 1 && upd.lobby.names[0] === 'Ana');
    await sleep(100);
    Cc.c.send({ t: 'boss.join', id: 'hidra_do_brejo', monsters: [Cc.mon] });
    e = await Cc.c.waitFor((x) => x.t === 'err');
    check('quem não é do grupo não entra na sala', !!e);
    B.c.send({ t: 'boss.join', id: 'hidra_do_brejo', monsters: teamB });
    const ga = await A.c.waitFor((x) => x.t === 'boss.fight', 20000);
    const gb = await B.c.waitFor((x) => x.t === 'boss.fight', 5000);
    check('todos do grupo entraram: a luta começa para os dois (a mesma luta)', ga && gb && ga.battle.id === gb.battle.id && ga.type === 'global');
    check('dupla: 3 monstros de cada um, 6 no total', ga && ga.battle.setup.teamA.length === 6 && ga.yours.length === 3 && gb.yours.length === 3);
    // (v0.50, relato do dono do jogo: "a batalha iniciou sem meu companheiro de equipe tanto para mim quanto para ele") a
    // luta já era uma só, mas a tela só desenhava o treinador de quem olhava: agora vai quem está nela e com quais monstros
    check('a luta do grupo diz quem está nela: os dois nomes, o visual e os monstros de cada um (a tela desenha todos os treinadores)',
      ga && gb && Array.isArray(ga.group) && ga.group.length === 2 && JSON.stringify(ga.group) === JSON.stringify(gb.group)
      && ga.group.map((g) => g.name).sort().join() === 'Ana,Bia' && ga.group.every((g) => g.look && g.ids.length === 3)
      && ga.group.find((g) => g.name === 'Ana').ids.join() === ga.yours.join() && ga.group.find((g) => g.name === 'Bia').ids.join() === gb.yours.join());
    check('o chefe na luta é o monstro fixo, com os comportamentos', ga && ga.battle.setup.teamB[0].family === hid.mon.family && JSON.stringify(ga.battle.setup.teamB[0].abilities) === JSON.stringify(hid.mon.abilities) && JSON.stringify(ga.battle.setup.teamB[0].boss.mechanics) === JSON.stringify(hid.mechanics));
    check('o aparelho reproduz a luta do grupo igual ao servidor', ga && replayOk(ga.battle.setup, ga.result));
    check('vitória do grupo: recompensa para os dois', ga && gb && ga.won && ga.rewards && gb.rewards && ga.rewards.got.length > 0);
    check('docilizar o global: com a Poção Celeste (na sorte) ou a Celeste Garantida (100%)', ga && ga.rewards.capture && ga.rewards.capture.potion === 'celestial'
      && ga.rewards.capture.sure && ga.rewards.capture.sure.potion === 'celestialSure' && ga.rewards.capture.sure.chance === 1);
    let bst = T.world.bossState('covil_da_hidra', 'hidra_do_brejo');
    check('durante a luta, o chefe aparece "em combate" para todos', bst && bst.st === 'fight');
    r = await cmd(A.token, 'boss.docilize', { potion: 'sovereign' });
    check('Poção Soberana num Boss Global: recusada', r.status === 409 && /Celeste/.test(r.json.error));
    r = await cmd(A.token, 'boss.docilize', { potion: 'sovereignSure' });
    check('Soberana Garantida num Boss Global: recusada', r.status === 409 && /Celeste/.test(r.json.error));
    grant('ana', (p) => { p.potions.harmonySure = 1; });
    r = await cmd(A.token, 'boss.docilize', { potion: 'harmonySure' });
    check('Harmonia Garantida (de selvagem) num chefe: recusada e não é gasta', r.status === 409 && /Celeste/.test(r.json.error) && (await T.state(A)).potions.harmonySure === 1);
    // v0.40: a garantida (Loja de Cristais) não passa pelo sorteio; a comum continua na sorte. Só agora, a chance de
    // docilizar fica praticamente zero: a comum (Bia) é recusada e a garantida (Ana) docila mesmo assim
    T.content().bosses.hidra_do_brejo.capture = 1e-12;
    grant('bia', (p) => { p.potions.celestial = 1; });
    r = await cmd(B.token, 'boss.docilize', { potion: 'celestial' });
    check('a Poção Celeste comum depende da sorte (chance quase zero: recusou e a poção foi gasta)', r.status === 200 && r.json.success === false && r.json.state.potions.celestial === 0);
    grant('ana', (p) => { p.potions.celestialSure = 1; });
    r = await cmd(A.token, 'boss.docilize', { potion: 'celestialSure' });
    T.content().bosses.hidra_do_brejo.capture = 1;
    const capG = r.json && r.json.monster;
    check('a Celeste Garantida docila sempre (mesmo com a chance quase zero) e é gasta', r.status === 200 && r.json.success && r.json.state.potions.celestialSure === 0 && r.json.state.potions.celestial === 1);
    check('docilizou o Boss Global', r.status === 200 && r.json.success && capG && capG.origin && capG.origin.type === 'global' && capG.origin.boss === 'hidra_do_brejo');
    check('capturado: a criatura fixa, 20% acima da média da família, bem menor (porte enorme docilizado)', capG && JSON.stringify(capG.abilities) === JSON.stringify(hid.mon.abilities) && capG.model === 'hidra_do_brejo' && Math.abs(capG.growthMult - 1.2) < 0.001 && capG.size === T.G.BOSS_PORTES.enorme.tamed && !capG.boss);
    r = await cmd(A.token, 'boss.info', { id: 'hidra_do_brejo' });
    check('o painel mostra que já tem (é único)', r.status === 200 && r.json.boss.owned === true);
    // fim da luta: o chefe some e volta depois
    const instH = T.world._debug.channels.get('covil_da_hidra').find((i) => i.n === 1);
    instH.bosses.get('hidra_do_brejo').until = 0;
    T.world._debug.tick();
    bst = T.world.bossState('covil_da_hidra', 'hidra_do_brejo');
    check('vencido: o chefe some e volta depois de um tempo', bst.st === 'dead' && bst.respawnAt > Date.now());
    await sleep(3100);   // uma luta de chefe por vez para cada jogador
    A.c.drain();
    A.c.send({ t: 'idle' });
    await sleep(100);
    A.c.send({ t: 'boss.join', id: 'hidra_do_brejo', monsters: teamA });
    e = await A.c.waitFor((x) => x.t === 'err');
    check('chefe derrotado: recusado', e && /derrotado/.test(e.text));
    instH.bosses.get('hidra_do_brejo').respawnAt = 0;
    T.world._debug.tick();
    check('o chefe volta', T.world.bossState('covil_da_hidra', 'hidra_do_brejo').st === 'idle');
    // o único não pode sofrer mutação
    await T.goToNpc(A, 'cientista');
    r = await cmd(A.token, 'lab.mutate', { id: capG.id, slot: 'arms', idx: (capG.parts.arms + 1) % 5 });
    check('Boss Global capturado não sofre mutação (criatura única)', r.status === 409 && /criatura única/.test(r.json.error));
    r = await cmd(A.token, 'lab.skill', { id: capG.id, slot: 'arms', ability: capG.abilities.basic });
    check('nem troca de habilidade', r.status === 409 && /criatura única/.test(r.json.error));
    const capR = Object.values((await T.state(A)).monsters).find((m) => m.origin && m.origin.type === 'regional');
    r = await cmd(A.token, 'lab.mutate', { id: capR.id, slot: 'head', idx: (capR.parts.head + 1) % 5 });
    check('Soberano docilizado também é criatura única (sem mutação)', r.status === 409 && /criatura única/.test(r.json.error));
    grant('ana', (p) => { p.dna += 5000; });
    r = await cmd(A.token, 'lab.part', { id: capG.id, slot: 'head' });
    check('as estrelas das partes valem na criatura única', r.status === 200 && r.json.monster.partLv.head === 2);
    // chefe docilizado antes da v0.15 (monstro de partes, do tamanho antigo): vira a criatura única ao entrar
    grant('ana', (p) => {
      const m = p.monsters[capR.id];
      delete m.model;
      m.abilities = { basic: 'bite', passive: 'thickHide', special1: 'roar', special2: 'charge' };
      m.size = 1.5; m.weight = 60;
    });
    const oldR = (await T.state(A)).monsters[capR.id];
    check('chefe docilizado antes da v0.15 vira a criatura única (modelo, kit e tamanho de docilizado)', oldR && oldR.model === 'rei_do_bosque' && JSON.stringify(Object.values(oldR.abilities)) === JSON.stringify(T.G.BOSS_MODELS.rei_do_bosque.kit) && oldR.size === T.G.BOSS_PORTES.enorme.tamed && Math.abs(oldR.weight - T.G.round1(60 * (oldR.size / 1.5) ** 2)) < 0.11);
    // (v0.50) a luta do grupo nunca começa com um só: a Bia em outro canal do covil não entra na sala da Ana (a Ana é
    // avisada) e, no fim da espera, sozinha, a Ana não luta
    grant('ana', strong); grant('bia', strong); grant('ana', fullEnergy);
    T.world.setChannelCooldown(0);
    B.c.send({ t: 'idle' });
    await sleep(100);
    B.c.drain();
    B.c.send({ t: 'channel', n: 2 });
    const ch2 = await B.c.waitFor((x) => x.t === 'map' && x.channel === 2, 3000);
    await T.teleport(A, 'covil_da_hidra', cs[0][0], cs[0][1]);
    await sleep(3100);
    A.c.drain();
    A.c.send({ t: 'boss.join', id: 'hidra_do_brejo', monsters: teamA });
    const inf = await A.c.waitFor((x) => x.t === 'info' && /outro canal/.test(x.text), 15000);
    check('do grupo, quem está em outro canal do mapa não entra na sala: quem entrou é avisado (troquem para o mesmo canal)', !!ch2 && inf && /Bia/.test(inf.text) && /canal 2/.test(inf.text), inf && inf.text);
    instH.bosses.get('hidra_do_brejo').lobby.endsAt = 0;
    T.world._debug.tick();
    e = await A.c.waitFor((x) => x.t === 'err' && /insuficientes/.test(x.text), 3000);
    check('fim da espera com um só do grupo na sala: a luta não começa (ninguém enfrenta um Boss Global sozinho)', !!e && !A.c.got((x) => x.t === 'boss.fight') && !B.c.got((x) => x.t === 'boss.fight'));
    // sair do mapa tira da sala do grupo
    grant('ana', strong);
    await T.teleport(A, 'covil_da_hidra', cs[0][0], cs[0][1]);
    await sleep(3100);
    A.c.drain();
    A.c.send({ t: 'boss.join', id: 'hidra_do_brejo', monsters: teamA });
    await A.c.waitFor((x) => x.t === 'boss' && x.st === 'lobby', 15000);
    await T.teleport(A, 'vila', T.content().maps.vila.spawn[0], T.content().maps.vila.spawn[1]);
    check('quem sai do mapa sai da sala do chefe', T.world.bossState('covil_da_hidra', 'hidra_do_brejo').st === 'idle');
    A.c.send({ t: 'party.leave' });
    await sleep(100);

    // ---------------------------------------------------------
    section('Caçada aos Soberanos (v0.33): um chefe por dia, o mesmo para todos (v0.35), no nível da caçada, depois de vencer A Verdade');
    {
      const HC = T.content().world.cacada;
      const vila0 = T.content().maps.vila.spawn;
      // a Caçada antiga (vencer os 8 Soberanos de novo) pela metade sai do diário; os globais que a Ana já tem saem
      // (o chefe do dia é sorteado: um global já docilizado não daria para docilizar de novo)
      grant('ana', (p) => {
        strong(p); fullEnergy(p); p.capture = null; p.encounter = null;
        if (p.bosses) delete p.bosses.a_verdade;
        p.quests.cacada_aos_soberanos = { step: 2, n: 0, started: Date.now() };
        for (const id of Object.keys(p.monsters)) if (p.monsters[id].origin && p.monsters[id].origin.type === 'global') { delete p.monsters[id]; p.reserve = p.reserve.filter((x) => x !== id); }
      });
      const st0 = await T.state(A);
      check('a Caçada antiga, pela metade, sai do diário (virou a diária)', !st0.quests.cacada_aos_soberanos);
      r = await cmd(A.token, 'hunt.info');
      check('antes de vencer A Verdade: fechada', r.status === 409 && /A Verdade/.test(r.json.error));
      let ql = await cmd(A.token, 'quests.log');
      check('... e fora do diário', ql.status === 200 && !ql.json.quests.some((q) => q.id === 'cacada'));
      let evl = await cmd(A.token, 'events.list');
      check('... e fora da aba Eventos', evl.status === 200 && !evl.json.events.some((e) => e.id === 'cacada'));
      grant('ana', (p) => { p.bosses = Object.assign({}, p.bosses, { a_verdade: 1 }); });
      r = await cmd(A.token, 'hunt.info');
      const hv = r.json && r.json.hunt;
      const hdef = hv && T.content().bosses[hv.boss.id];
      check('vencida A Verdade: a caçada abre (o chefe do dia no nível ' + HC.level + ', ' + HC.energy + ' de energia, até 3 monstros)', r.status === 200 && !!hdef && hv.level === HC.level && hv.boss.mon.level === HC.level && hv.energy === HC.energy && !hv.done && hv.max === 3);
      r = await cmd(A.token, 'hunt.info');
      check('o mesmo chefe (o mesmo monstro) o dia todo', !!hv && r.json.hunt.boss.id === hv.boss.id && JSON.stringify(r.json.hunt.boss.mon) === JSON.stringify(hv.boss.mon));
      // (v0.35) a caçada fica na aba Eventos para sempre depois de vencer A Verdade: em primeiro, com o chefe do dia
      evl = await cmd(A.token, 'events.list');
      const ec = evl.json.events[0];
      check('vencida A Verdade: a caçada fica na aba Eventos, em primeiro, sempre aberta e com o chefe do dia (o do painel)', evl.status === 200 && !!ec && ec.id === 'cacada' && ec.kind === 'cacada' && ec.always && ec.active
        && !!ec.hunt && !!hv && ec.hunt.boss.id === hv.boss.id && JSON.stringify(ec.hunt.boss.mon) === JSON.stringify(hv.boss.mon) && ec.hunt.level === HC.level && !ec.hunt.done && /o mesmo para todos/.test(ec.desc));
      const evn = await cmd(B.token, 'events.list');   // a Bia ainda não venceu A Verdade
      check('... só uma vez na lista, e os eventos com data marcada continuam lá', evl.json.events.filter((e) => e.kind === 'cacada').length === 1
        && evl.json.events.slice(1).map((e) => e.id).join() === evn.json.events.map((e) => e.id).join());
      // o sorteio (v0.35): o mesmo chefe para todos; cada ciclo de N dias passa por todos os chefes, numa ordem embaralhada
      const ids = Object.keys(T.content().bosses).sort(), N = ids.length, DAY = 86400e3;
      const c0 = Math.floor(Math.floor(Date.now() / DAY) / N) * N;
      const seq = (c) => Array.from({ length: N }, (_, i) => T.game.huntToday({}, (c + i) * DAY + 3600e3).boss);
      const s1 = seq(c0), s2 = seq(c0 + N);
      check('a cada ' + N + ' dias passam todos os ' + N + ' chefes (Soberanos e Bosses Globais), numa ordem embaralhada que muda a cada ciclo', N === 17 && new Set(s1).size === N && s1.join() !== ids.join() && s1.join() !== s2.join());
      grant('bia', (p) => { p.bosses = Object.assign({}, p.bosses, { a_verdade: 1 }); });
      const rb = await cmd(B.token, 'hunt.info');
      check('o chefe do dia é o mesmo para todos os jogadores (o mesmo monstro, com as mesmas cores)', rb.status === 200 && !!hv && rb.json.hunt.boss.id === hv.boss.id && JSON.stringify(rb.json.hunt.boss.mon) === JSON.stringify(hv.boss.mon) && rb.json.hunt.resetsAt === hv.resetsAt);
      grant('bia', (p) => { delete p.bosses.a_verdade; });
      const evb = await cmd(B.token, 'events.list');
      check('quem não venceu A Verdade não vê a caçada nos eventos', evb.status === 200 && !evb.json.events.some((e) => e.id === 'cacada'));
      const today = new Date().toISOString().slice(0, 10);
      check('vencida a de hoje, a caçada volta no dia seguinte (o dia vira à meia-noite UTC)', T.game.huntToday({ hunt: { day: today, done: true } }, Date.now()).done && !T.game.huntToday({ hunt: { day: today, done: true } }, Date.now() + DAY).done);
      ql = await cmd(A.token, 'quests.log');
      const hq = ql.json.quests.find((q) => q.id === 'cacada');
      const HA = T.content().maps[HC.map];
      check('no diário: a caçada do dia (diária), com o chefe, a área da caçada e o prêmio', !!hq && hq.daily && hq.hunt.boss.id === hv.boss.id && hq.target.map === HC.map && hq.stepDesc.includes(hdef.name) && hq.stepDesc.includes(HA.name) && new RegExp('nível ' + HC.level).test(hq.stepDesc) && hq.rewards.gold === HC.rewards.gold);
      // (v0.49.1, pedido do dono do jogo) a caçada tem a área própria: fora dela não se caça, nem no mapa do chefe, e o
      // chefe de sempre, no mapa dele, fica só com a luta de sempre, no nível dele
      await T.teleport(A, 'vila', vila0[0], vila0[1]);
      r = await cmd(A.token, 'hunt.fight', { monsters: teamA });
      check('fora da área da caçada: recusado (e diz qual é o chefe e onde se caça)', r.status === 409 && r.json.error.includes(hdef.name) && r.json.error.includes(HA.name));
      const hm = T.content().maps[hdef.map];
      await T.teleport(A, hdef.map, hm.spawn[0], hm.spawn[1]);
      r = await cmd(A.token, 'hunt.fight', { monsters: teamA });
      check('... nem no mapa do chefe', r.status === 409);
      r = await cmd(A.token, 'boss.info', { id: hdef.id });
      check('no mapa dele, o painel do chefe é só o de sempre, no nível de sempre (sem a caçada)', r.status === 200 && !r.json.boss.hunt && r.json.boss.mon.level === (hdef.type === 'regional' ? hdef.spec.level : hdef.mon.level));
      ql = await cmd(A.token, 'quests.log');
      const hq2 = ql.json.quests.find((q) => q.id === 'cacada');
      check('... e fora da área a caçada não tem seta (o botão "Ir para a Caçada" leva até lá)', !hq2.guide && !hq2.hunt.here && hq2.hunt.area.map === HC.map);
      // "Ir para a Caçada" (hunt.go): de qualquer lugar até a área, guardando de onde veio
      const from = T.world.presence(A.id);
      A.c.drain();
      r = await cmd(A.token, 'hunt.go');
      const am = await A.c.waitFor((x) => x.t === 'map' && x.map.id === HC.map, 4000);
      const pos = T.world.presence(A.id);
      check('"Ir para a Caçada" leva até a área da caçada (a chegada dela)', r.status === 200 && !!am && pos.map === HC.map && pos.x === HA.spawn[0] && pos.y === HA.spawn[1], JSON.stringify(r.json));
      const hbe = am && am.bosses.find((b) => b.id === 'cacada');
      check('lá está o chefe do dia (e só ele), no nível da caçada, no lugar dele, com a aparência do painel', !!hbe && hbe.hunt && hbe.name === hdef.name && hbe.mon.level === HC.level && hbe.x === HC.x && hbe.y === HC.y && am.bosses.length === 1
        && hbe.mon.family === hv.boss.mon.family && JSON.stringify(hbe.mon.tint || null) === JSON.stringify(hv.boss.mon.tint || null));
      check('a área vem com o chão e a música da terra do chefe de hoje (uma cópia só do jogador)', !!am && am.map.hunt && am.map.biome === hm.biome && am.map.music === (hm.music || hm.biome) && am.map.private);
      check('a volta fica guardada (de onde veio)', JSON.stringify((await T.state(A)).huntBack) === JSON.stringify({ map: from.map, x: from.x, y: from.y }));
      r = await cmd(A.token, 'hunt.go');
      check('já na área: "Ir para a Caçada" recusado', r.status === 409);
      ql = await cmd(A.token, 'quests.log');
      const hg = ql.json.quests.find((q) => q.id === 'cacada').guide;
      check('na área, a seta das missões aponta o chefe do dia', !!hg && hg.x === HC.x && hg.y === HC.y, JSON.stringify(hg));
      A.c.drain();
      A.c.send({ t: 'boss.join', id: 'cacada', monsters: teamA });
      const bje = await A.c.waitFor((x) => x.t === 'err', 3000);
      check('o chefe da área não tem sala (a luta é pelo painel da caçada)', !!bje && /painel da caçada/.test(bje.text));
      // fracos demais e sem energia, não caça
      grant('ana', (p) => { for (const id of p.team) p.monsters[id].level = HC.level - T.G.LEVEL_CAP - 1; });
      r = await cmd(A.token, 'hunt.fight', { monsters: teamA });
      check('monstros mais de ' + T.G.LEVEL_CAP + ' níveis abaixo da caçada: recusado', r.status === 409);
      grant('ana', (p) => { strong(p); p.energy = { v: HC.energy - 1, t: Date.now() }; });
      r = await cmd(A.token, 'hunt.fight', { monsters: teamA });
      check('sem ' + HC.energy + ' de energia: recusado', r.status === 409 && /Energia insuficiente/.test(r.json.error));
      r = await cmd(A.token, 'hunt.fight', { monsters: [B.mon] });
      check('monstro de outra conta: recusado', r.status === 404 || r.status === 409);
      // a luta (repete até vencer: a sorte não pode decidir o teste)
      let fh = null, lost = 0;
      for (let k = 0; k < 6 && !fh; k++) {
        grant('ana', (p) => { strong(p); p.energy = { v: 300, t: Date.now() }; });
        await sleep(k ? 3100 : 0);
        r = await cmd(A.token, 'hunt.fight', { monsters: teamA });
        if (r.status === 200 && r.json.won) fh = r.json;
        else if (r.status === 200 && !(r.json.state.hunt && r.json.state.hunt.done)) lost++;
      }
      const hb = fh && fh.battle.setup.teamB[0];
      const want = hdef.cacada || { hp: hdef.hp, dmg: hdef.dmg };
      check('a luta: o chefe do dia, no nível ' + HC.level + ', contra os 3 monstros do jogador', !!fh && hb.level === HC.level && hb.name === hdef.name && fh.battle.setup.teamA.length === 3 && fh.yours.length === 3 && fh.hunt.level === HC.level && fh.battle.setup.mode === 'boss', r && JSON.stringify(r.json && (r.json.error || r.json.won)));
      check('com a vida e o dano da caçada ("cacada" em bosses.json) e os comportamentos de sempre', !!fh && hb.boss.hp === want.hp && hb.boss.dmg === want.dmg && JSON.stringify(hb.boss.mechanics) === JSON.stringify(hdef.mechanics));
      check('o aparelho reproduz a luta da caçada igual ao servidor', !!fh && replayOk(fh.battle.setup, fh.result));
      check('gastou ' + HC.energy + ' de energia', !!fh && fh.state.energy.v === 300 - HC.energy);
      check('vitória: a caçada de hoje acabou, com o prêmio dela e a conquista', !!fh && fh.state.hunt.done && fh.state.hunt.boss === hdef.id && !!fh.rewards.hunt && fh.state.stats.hunts === 1 && fh.notes.some((n) => /Caçador de Soberanos/.test(n)) && fh.state.items.bossToken >= HC.rewards.items.bossToken);
      check('derrota não acaba a caçada (dá para tentar de novo, pagando a energia)', lost === 0 || !!fh);
      check('docilizar: oferecido, e ele vem no nível da caçada', !!fh && !!fh.rewards.capture && fh.rewards.capture.level === HC.level);
      check('o Soberano de sempre continua guardado (a caçada é à parte)', !!fh && (hdef.type !== 'regional' || !fh.state.bossAt || !fh.state.bossAt[hdef.id] || fh.state.bossAt[hdef.id] < Date.now() - 2000));
      await sleep(3100);
      r = await cmd(A.token, 'hunt.fight', { monsters: teamA });
      check('um chefe por dia: a segunda caçada do dia é recusada', r.status === 409 && /amanhã/i.test(r.json.error));
      ql = await cmd(A.token, 'quests.log');
      check('no diário: feita hoje (sem seta)', ql.json.quests.find((q) => q.id === 'cacada').hunt.done && !ql.json.quests.find((q) => q.id === 'cacada').guide);
      evl = await cmd(A.token, 'events.list');
      check('na aba Eventos: continua lá, feita hoje', evl.json.events[0].id === 'cacada' && evl.json.events[0].hunt.done);
      const pot = hdef.type === 'global' ? 'celestial' : 'sovereign';
      grant('ana', (p) => { p.potions[pot] = 1; });
      r = await cmd(A.token, 'boss.docilize', { potion: pot });
      const hc = r.json && r.json.monster;
      check('docilizado na caçada: já vem no nível ' + HC.level, r.status === 200 && r.json.success && hc && hc.level === HC.level && hc.xp === 0 && hc.origin && hc.origin.boss === hdef.id && !hc.boss);
      A.c.send({ t: 'idle' });
      // "Sair" (hunt.leave): de volta para onde estava quando foi caçar
      A.c.drain();
      r = await cmd(A.token, 'hunt.leave');
      const bk = await A.c.waitFor((x) => x.t === 'map', 4000);
      const back = T.world.presence(A.id);
      check('"Sair": de volta para onde estava quando foi caçar', r.status === 200 && !!bk && back.map === from.map && back.x === from.x && back.y === from.y && !(await T.state(A)).huntBack);
      r = await cmd(A.token, 'hunt.leave');
      check('fora da área, sair é recusado', r.status === 409);
      r = await cmd(A.token, 'hunt.go');
      check('feita a de hoje, a área não abre mais hoje', r.status === 409 && /amanhã/i.test(r.json.error));
      // a saída do mapa (o portal do sul) também leva de volta para onde se estava
      grant('bia', (p) => { p.bosses = Object.assign({}, p.bosses, { a_verdade: 1 }); p.hunt = null; });
      const rioCell = T.freeCells('rio', 1)[0];
      await T.teleport(B, 'rio', rioCell[0], rioCell[1]);
      B.c.drain();
      r = await cmd(B.token, 'hunt.go');
      const bArea = await B.c.waitFor((x) => x.t === 'map' && x.map.id === HC.map, 4000);
      const ex = HA.portals[0];
      await sleep(120);
      B.c.drain();
      B.c.send({ t: 'go', x: ex.x + Math.floor(ex.w / 2), y: ex.y, n: 1 });
      const bOut = await B.c.waitFor((x) => x.t === 'map', 10000);
      const bPos = T.world.presence(B.id);
      check('a saída da área (o portal do sul) leva de volta para onde estava (e não para o destino escrito no portal)', r.status === 200 && !!bArea && !!bOut && bOut.map.id === 'rio' && bPos.map === 'rio' && bPos.x === rioCell[0] && bPos.y === rioCell[1] && !(await T.state(B)).huntBack, JSON.stringify(bPos));
      grant('bia', (p) => { delete p.bosses.a_verdade; });
      await T.teleport(A, 'vila', vila0[0], vila0[1]);
      await T.teleport(B, 'vila', vila0[0], vila0[1]);
    }

    // ---------------------------------------------------------
    section('Ilha dos Desafios (v0.37): só grupos de 2+, bandos do nível 100, luta em grupo começada pelo líder');
    {
      const IL = 'ilha_dos_desafios';
      const ilha = T.content().maps[IL];
      grant('ana', strong); grant('bia', strong); grant('caio', strong);
      grant('ana', fullEnergy); grant('bia', fullEnergy); grant('caio', fullEnergy);
      // sem grupo: o barco da Capitã Marisol não leva, e quem chega sozinho (teleporte) volta para a vila
      await T.goToNpc(Cc, 'barqueira');
      r = await cmd(Cc.token, 'npc.talk', { npc: 'barqueira' });
      const goBoat = r.json.dialog && r.json.dialog.choices[0];
      r = await cmd(Cc.token, 'npc.choose', { i: goBoat.i });
      check('sozinho, a Capitã não leva para a ilha (só grupos de ' + G.CHALLENGE_PLAYERS + ' ou mais)', r.status === 409 && /grupos de 2/.test(r.json.error), r.json.error);
      Cc.c.drain();
      await cmd(Cc.token, 'dev.teleport', { map: IL, x: ilha.spawn[0], y: ilha.spawn[1] });
      let mc = await Cc.c.waitFor((m) => m.t === 'map', 3000);
      const back = await Cc.c.waitFor((m) => m.t === 'note', 1000);
      check('sozinho na ilha (teleporte, volta ao jogo...): o barco traz de volta para a vila', mc && mc.map.id === 'vila' && back && /só grupos de 2/.test(back.notes[0]));
      // Ana e Bia formam um grupo (Ana é a líder); Bia vai de barco
      A.c.send({ t: 'party.invite', name: 'Bia' });
      await B.c.waitFor((x) => x.t === 'party.invite');
      B.c.send({ t: 'party.accept' });
      await A.c.waitFor((x) => x.t === 'party' && x.party && x.party.members.length === 2);
      await T.goToNpc(B, 'barqueira');
      r = await cmd(B.token, 'npc.talk', { npc: 'barqueira' });
      B.c.drain();
      r = await cmd(B.token, 'npc.choose', { i: r.json.dialog.choices[0].i });
      const mb = await B.c.waitFor((m) => m.t === 'map', 3000);
      check('em grupo, a Capitã leva para a ilha (mapa da ilha, com a música dela)', r.status === 200 && mb && mb.map.id === IL && mb.map.challenge === true && mb.map.music === 'desafios');
      check('na ilha todo monstro é um bando grande (de 5 ou 6), de famílias que andam em bando', mb && mb.monsters.length > 0 && mb.monsters.every((m) => m.pack && m.pack.n >= 5 && G.PACK_NAMES[m.mon.family]));
      await T.teleport(A, IL, ilha.spawn[0], ilha.spawn[1] - 1);
      const insts = T.world._debug.channels.get(IL);
      const inst = insts.find((i) => i.players.has(A.id));
      check('a ilha do grupo é uma cópia só dele (as duas na mesma; quem não é do grupo, não)', inst && inst.players.has(B.id) && inst.key === 'g:' + T.world._debug.sessions.get(A.id).partyId);
      // só a líder começa
      const free = () => [...inst.monsters.values()].filter((m) => m.state !== 'fight').sort((a, b) => Math.hypot(a.x - 21, a.y - 25) - Math.hypot(b.x - 21, b.y - 25));
      let pk = free()[0];
      await sleep(120);
      B.c.drain();
      B.c.send({ t: 'engage', id: pk.id });
      e = await B.c.waitFor((x) => x.t === 'err', 3000);
      check('quem não é o líder não começa a luta', e && /só o líder/.test(e.text));
      // Bia longe da líder: recusado, com o nome de quem está longe (a Bia vai para a célula livre mais longe do bando)
      let farCell = null, farD = -1;
      for (let y = 0; y < ilha.height; y++) for (let x = 0; x < ilha.width; x++) {
        const d = Math.max(Math.abs(x - pk.x), Math.abs(y - pk.y));
        if (ilha.grid[y * ilha.width + x] === 1 && d > farD) { farD = d; farCell = [x, y]; }
      }
      await T.teleport(B, IL, farCell[0], farCell[1]);
      await sleep(120);
      A.c.drain();
      A.c.send({ t: 'engage', id: pk.id });
      e = await A.c.waitFor((x) => x.t === 'err' || x.t === 'challenge.fight', 30000);
      check('a luta precisa de ' + G.CHALLENGE_PLAYERS + ' do grupo perto da líder (diz quem está longe)', e && e.t === 'err' && /Bia está longe/.test(e.text), e && (e.text || e.t));
      // lutas de verdade: Bia vai para perto do bando; repete até vencer (o teste não pode depender de sorte)
      const near = (m) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [0, 2], [-2, 0], [0, -2]].map(([dx, dy]) => [m.x + dx, m.y + dy]).find(([x, y]) => x >= 0 && y >= 0 && ilha.grid[y * ilha.width + x] === 1);
      let won = null, lost = null, fights = 0;
      for (let k = 0; k < 8 && !won; k++) {
        grant('ana', strong); grant('bia', strong);
        grant('ana', fullEnergy); grant('bia', fullEnergy);
        inst.challengeUntil = 0;   // (a luta anterior "já passou" na tela de todos)
        pk = free()[0];
        const spot = near(pk);
        await T.teleport(B, IL, spot[0], spot[1]);
        const en0 = [(await T.state(A)).energy.v, (await T.state(B)).energy.v];
        const cr0 = [(await T.state(A)).crystals, (await T.state(B)).crystals];
        await sleep(120);
        A.c.drain(); B.c.drain();
        A.c.send({ t: 'engage', id: pk.id });
        const fa = await A.c.waitFor((x) => x.t === 'challenge.fight' || x.t === 'err', 30000);
        const fb = await B.c.waitFor((x) => x.t === 'challenge.fight', 5000);
        if (!fa || fa.t !== 'challenge.fight' || !fb) { check('luta do grupo na ilha começou', false, fa && fa.text); break; }
        fights++;
        const en1 = [(await T.state(A)).energy.v, (await T.state(B)).energy.v];
        const cr1 = [(await T.state(A)).crystals, (await T.state(B)).crystals];
        const sameFight = fa.battle.id === fb.battle.id && fa.battle.setup.seed === fb.battle.setup.seed;
        const rec = { fa, fb, pk, en0, en1, cr0, cr1, sameFight, gone: !inst.monsters.has(pk.id) };
        if (fa.won) won = rec; else if (!lost) lost = rec;
        A.c.send({ t: 'idle' }); B.c.send({ t: 'idle' });
      }
      const any = won || lost;
      check('a luta é uma só, para as duas: 6 monstros (3 de cada), contra o bando, no modo de bando da ilha', any && any.sameFight && any.fa.battle.setup.teamA.length === 6 && any.fa.yours.length === 3 && any.fb.yours.length === 3
        && any.fa.battle.setup.mode === 'pack' && any.fa.battle.setup.challenge === 1 && any.fa.battle.setup.teamB.length === any.pk.pack.length + 1 && any.fa.battle.setup.tactics[1] === 3);
      check('o aparelho reproduz a luta do grupo igual ao servidor', any && replayOk(any.fa.battle.setup, any.fa.result));
      check('cada luta gasta ' + G.ENERGY.cost.challenge + ' de energia de cada um', any && any.en0[0] - any.en1[0] === G.ENERGY.cost.challenge && any.en0[1] - any.en1[1] === G.ENERGY.cost.challenge);
      check('nada de docilizar na ilha', any && !any.fa.result.canDocilize && !(any.fa.rewards && any.fa.rewards.capture));
      if (lost) check('derrota: sem prêmio, e o bando continua lá', !lost.fa.rewards && !lost.gone);
      check('o grupo venceu um bando (em até ' + fights + ' lutas)', !!won);
      if (won) {
        const E2 = G.ECONOMY, tb = won.fa.battle.setup.teamB;
        const dnaWant = Math.round(tb.reduce((a, m) => a + G.battleDna(m.level, 'wild'), 0) / tb.length * E2.wildAlphaMult * E2.challenge.dnaMult);
        check('vitória: ' + E2.challenge.crystals + ' cristais garantidos e o DNA de um bando ×' + E2.challenge.dnaMult + ' para cada um, mais ouro e XP', won.fa.rewards && won.fb.rewards
          && won.fa.rewards.crystals === E2.challenge.crystals && won.fb.rewards.crystals === E2.challenge.crystals && won.cr1[0] - won.cr0[0] >= E2.challenge.crystals
          && won.fa.rewards.dna === dnaWant && won.fb.rewards.dna === dnaWant && won.fa.rewards.gold > 0 && won.fa.rewards.xp.length === 3, JSON.stringify(won.fa.rewards && won.fa.rewards.got));
        check('o bando vencido some do mapa (volta depois)', won.gone);
        check('os cristais vão para o extrato com o motivo', db.ledgerOf(A.id, 20).some((l) => l.reason === 'Ilha dos Desafios' && l.delta === E2.challenge.crystals));
      }
      // Bia sai do grupo: o grupo acaba e as duas voltam de barco para a vila
      A.c.drain(); B.c.drain();
      B.c.send({ t: 'party.leave' });
      const ma = await A.c.waitFor((m) => m.t === 'map', 3000), mb2 = await B.c.waitFor((m) => m.t === 'map', 3000);
      check('o grupo acabou: quem estava na ilha volta para a vila', ma && ma.map.id === 'vila' && mb2 && mb2.map.id === 'vila');
      A.c.send({ t: 'idle' }); B.c.send({ t: 'idle' });
    }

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
      check('ganhou o marcador: o NPC aparece e o portal abre na hora', rr.status === 200 && vis && vis.npcs.some((n) => n.id === 'teste_secreto') && vis.locked[vila.portals.indexOf(pr)] === false);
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
    r = await T.login('ofensivo');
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
    Cc.c.send({ t: 'say', ch: 'world', text: 'grito no Mundo' });
    await sleep(200);
    check('nem fala no Mundo (v0.50)', !B.c.got((x) => x.t === 'say' && x.ch === 'world'));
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
    r = await T.login('caio');
    check('conta suspensa não entra (mostra até quando e o motivo)', r.status === 403 && /ofensas/.test(r.json.error));
    r = await cmd(A.token, 'mod.unban', { name: 'Caio' });
    r = await T.login('caio');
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
    section('Conta (entrar com a conta Google desde a v0.40: sem senha; apagar pelo jogo)');
    const other = (await T.login('bia')).json.token;
    check('entrar de novo (outro aparelho) dá outra sessão, e as duas valem', !!other && other !== B.token && (await cmd(other, 'state')).status === 200 && (await cmd(B.token, 'state')).status === 200);
    r = await T.req('POST', '/api/account/delete', { confirm: 'outro nome' }, tokO);
    check('apagar a conta sem digitar o nome certo: recusado', r.status === 400);
    r = await T.req('POST', '/api/account/delete', { confirm: ' OFENSIVO ' }, tokO);
    check('apagar a conta sem personagem: confirma com o nome de usuário', r.status === 200 && !T.db.accountByName('ofensivo') && (await cmd(tokO, 'state')).status === 401);
    r = await T.login('ofensivo');
    check('o nome de usuário fica livre de novo (conta nova)', r.status === 200 && r.json.created === true);
    const Z = await T.newPlayer('zeca', 'Zé Ápia', null, { solo: true });
    await T.online(Z);
    r = await T.req('POST', '/api/account/delete', { confirm: 'zeca' }, Z.token);
    check('com personagem, o nome de usuário não basta: digita o do personagem', r.status === 400 && /personagem/.test(r.json.error));
    Z.c.drain();
    r = await T.req('POST', '/api/account/delete', { confirm: 'ze apia' }, Z.token);
    const byeZ = await Z.c.waitFor((x) => x.t === 'bye');
    check('apagar a conta pelo jogo (o nome sem acento nem maiúscula serve) tira do mundo', r.status === 200 && !T.db.accountByName('zeca') && !!byeZ && byeZ.reason === 'deleted');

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
