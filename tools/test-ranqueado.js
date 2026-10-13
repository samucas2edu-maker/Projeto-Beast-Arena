// =============================================================
// Testes do Ranqueado (v0.50, server/ranked.js): fila e pareamento, escolha de 6 às cegas, revelação e escolha
// de 3, rodadas com a vida de quem venceu, troca de quem venceu perdendo alguém, fim da partida, pontos (colocação,
// PdL, divisões, proteção, Mestre e Besta), Gladiador da Arena, desistência, queda de conexão, histórico e replay,
// temporadas e as trapaças de sempre (monstro de outro, monstro de teste da administração, escolha fora da hora).
// Os tempos da partida são curtos aqui (rankedTimes).
// Uso:  node tools/test-ranqueado.js
// =============================================================
'use strict';
const { startServer, clientCode, scoreboard, sleep } = require('./test-lib');

const S = scoreboard();
const { check, section } = S;
const CL = clientCode();
const TIMES = { pick6: 1.5, pick3: 1.5, swap: 1.5, watch: 0, pad: 0, grace: 0.6, botWait: 0.4, tick: 40 };

(async () => {
  const T = await startServer({ rankedTimes: TIMES });
  const { cmd, grant } = T;
  const R = T.game._ranked, D = R._debug;
  try {
    // ---------------------------------------------------------
    section('Pontos: ranques, divisões, colocação e PdL (as contas do servidor)');
    const L = (ladder) => R.rankOf(ladder).label;
    check('a escada: Bronze III no 0, Prata III no 300, Ouro II no 700, Guardião I no 1799, Mestre no 1800 e Besta com 500 PdL de Mestre',
      L(0) === 'Bronze III' && L(99) === 'Bronze III' && L(100) === 'Bronze II' && L(300) === 'Prata III' && L(700) === 'Ouro II' && L(1500) === 'Guardião III'
      && L(1799) === 'Guardião I' && L(1800) === 'Mestre' && L(2299) === 'Mestre' && L(2300) === 'Besta' && L(9000) === 'Besta');
    check('8 ranques na ordem pedida (Bronze, Prata, Ouro, Platina, Diamante, Guardião, Mestre e Besta)',
      R.TIERS.map((t) => t.name).join(',') === 'Bronze,Prata,Ouro,Platina,Diamante,Guardião,Mestre,Besta');
    const row = (o) => Object.assign({ season: 1, mmr: 1000, ladder: 600, peak: 600, placed: 5, wins: 0, losses: 0, protect: 0 }, o);
    let r = row({ mmr: 1000, ladder: 600 });
    check('contra alguém da mesma força e com o ranque na MMR: +20 na vitória e −20 na derrota', D.pdlChange(r, 1000, true) === 20 && D.pdlChange(r, 1000, false) === -20);
    check('vencer quem é mais forte rende mais; perder para ele custa menos', D.pdlChange(r, 1300, true) > 20 && D.pdlChange(r, 1300, false) > -20
      && D.pdlChange(r, 700, true) < 20 && D.pdlChange(r, 700, false) < -20);
    r = row({ mmr: 1200, ladder: 0 });
    check('ranque abaixo da MMR: ganha mais e perde menos (o ranque alcança a força de verdade)', D.pdlChange(r, 1200, true) > 20 && D.pdlChange(r, 1200, false) > -20);
    check('sempre de 5 a 40 PdL por partida', [[1000, 600, 1000], [2000, 0, 400], [400, 1800, 2000]].every(([mmr, ladder, opp]) => {
      const x = row({ mmr, ladder });
      return [true, false].every((w) => { const d = D.pdlChange(x, opp, w); return Math.abs(d) >= 5 && Math.abs(d) <= 40; });
    }));
    // colocação: 5 partidas, sem ranque até a última
    r = row({ placed: 0, ladder: 0, peak: 0 });
    let res;
    for (let i = 0; i < 4; i++) res = D.applyResult(r, 1000, true, false);
    check('4 partidas de colocação: ainda "Em colocação", sem PdL', !res.after.placed && res.after.games === 4 && res.delta === 0 && r.ladder === 0);
    res = D.applyResult(r, 1000, true, false);
    check('a 5ª coloca o jogador num ranque pela MMR (5 vitórias: acima do Bronze)', res.event === 'placed' && res.after.placed && r.ladder > 300 && r.peak === r.ladder, JSON.stringify(res.after));
    check('a colocação nunca passa do Diamante III', D.placement(5000) === 1200 && D.placement(500) === 0);
    // PdL e divisões
    r = row({ ladder: 690, mmr: 1000 });
    res = D.applyResult(r, 1000, true, false);
    check('100 PdL sobem de divisão (Ouro III 90 → Ouro II com o que passou)', res.event === 'divUp' && res.after.label === 'Ouro II' && res.after.pdl === 90 + res.delta - 100, JSON.stringify(res));
    r = row({ ladder: 890, mmr: 1100 });
    res = D.applyResult(r, 1100, true, false);
    check('subir de ranque (Ouro I → Platina III) liga a proteção de 3 partidas', res.event === 'up' && res.after.label === 'Platina III' && r.protect === 3);
    for (let i = 0; i < 3; i++) res = D.applyResult(r, 1100, false, false);
    check('com a proteção, 3 derrotas seguidas não tiram do ranque novo (para no 0 PdL)', res.after.label === 'Platina III' && r.ladder === 900 && r.protect === 0);
    res = D.applyResult(r, 1100, false, false);
    check('sem proteção, a derrota no 0 PdL desce para a divisão de baixo', res.event === 'down' && res.after.label === 'Ouro I' && r.ladder > 800);
    r = row({ ladder: 1790, mmr: 1400 });
    res = D.applyResult(r, 1400, true, false);
    check('do Guardião I para o Mestre (sem divisões: acumula PdL)', res.after.label === 'Mestre' && res.after.div === null && res.after.next === 'Besta' && res.after.need === 500 - res.after.pdl);
    r = row({ ladder: 2295, mmr: 1600 });
    res = D.applyResult(r, 1600, true, false);
    check('o Mestre com 500 PdL vira Besta', res.after.label === 'Besta' && r.peak >= 2300 && r.protect === 0);
    r = row({ ladder: 2300, mmr: 1567 });
    res = D.applyResult(r, 1567, false, false);
    check('a Besta não tem proteção: perdendo abaixo de 500 PdL volta ao Mestre', res.after.label === 'Mestre' && res.event === 'down');
    r = row({ ladder: 880, mmr: 1300 });
    res = D.applyResult(r, 1000, true, true);
    check('vitória contra Gladiador: metade dos PdL e nunca além do Ouro I', res.delta > 0 && r.ladder <= 899);
    r = row({ ladder: 950, mmr: 1300 });
    res = D.applyResult(r, 1000, true, true);
    check('acima do Ouro, vencer Gladiador não dá PdL', res.delta === 0 && r.ladder === 950);
    // (v0.51) a MMR contra o Gladiador também para no Ouro I: antes subia sem teto e a colocação da temporada seguinte,
    // que sai dela, chegava ao Diamante III sem enfrentar ninguém
    r = row({ ladder: 600, mmr: 1000 });
    for (let i = 0; i < 300; i++) D.applyResult(r, r.mmr, true, true);
    check('vencer Gladiadores sem parar: a MMR não passa da do Ouro I', r.mmr <= 800 + 899 / 3 + 1e-9 && r.ladder <= 899, r.mmr);
    const mmrTop = r.mmr;
    D.applyResult(r, r.mmr, false, true);
    check('... e perder para o Gladiador baixa a MMR como sempre', r.mmr < mmrTop);
    r = row({ ladder: 0, mmr: 1090, placed: 0 });
    for (let i = 0; i < 5; i++) D.applyResult(r, r.mmr, true, true);
    check('colocação só contra Gladiadores: no máximo o Ouro', r.placed === 5 && /^(Bronze|Prata|Ouro)/.test(R.rankOf(r.ladder).label), R.rankOf(r.ladder).label + ' · ' + r.mmr);
    r = row({ ladder: 950, mmr: 1000 });
    res = D.applyResult(r, 1000, false, false);
    check('a MMR (escondida) mexe com o resultado; a tela nunca recebe a MMR', r.mmr < 1000 && !('mmr' in res.after) && !('mmr' in res.before));

    // ---------------------------------------------------------
    section('Fila e pareamento');
    const A = await T.newPlayer('rk_ana', 'Ana Rank');
    const B = await T.newPlayer('rk_bia', 'Bia Rank');
    const C = await T.newPlayer('rk_caio', 'Caio Rank');
    // mais monstros para cada um (o Ranqueado pede 6); a Ana tem também um de teste da administração
    const fams = ['canine', 'feline', 'reptile', 'bird', 'fish', 'ghost'];
    const give = (who, n, extra) => grant(who, (p) => {
      for (let i = 0; i < n; i++) {
        const m = T.G.generateMonster({ family: fams[i % fams.length], level: 12 + i, rng: T.G.makeRng(1000 + i + who.length * 31) });
        m.id = 'm' + who + i;
        p.monsters[m.id] = m;
        p.reserve.push(m.id);
      }
      if (extra) extra(p);
    });
    r = await cmd(A.token, 'ranked.queue');
    check('sem o mundo aberto, não entra na fila', r.status === 409 && /mundo/.test(r.json.error));
    await T.online(A); await T.online(B); await T.online(C);
    give('rk_ana', 1, (p) => { const m = T.G.generateMonster({ family: 'god', level: 90, rng: T.G.makeRng(7) }); m.id = 'madm'; m.admin = true; p.monsters[m.id] = m; p.reserve.push(m.id); });
    r = await cmd(A.token, 'ranked.queue');
    check('com menos de 6 monstros, recusa dizendo quantos tem (o de teste da administração não conta)', r.status === 409 && /6 monstros/.test(r.json.error) && /4/.test(r.json.error) && /administração/.test(r.json.error), r.json && r.json.error);
    give('rk_ana', 4);
    give('rk_bia', 4);
    give('rk_caio', 4);
    r = await cmd(A.token, 'ranked.info');
    check('ranked.info: ranque "Em colocação", os 8 ranques com o prêmio de cada um, o prêmio por vitória e os monstros que entram',
      r.status === 200 && !r.json.ranked.rank.placed && r.json.ranked.tiers.length === 8 && r.json.ranked.tiers.every((t) => t.reward && t.reward.gold > 0)
      && r.json.ranked.perWin.gold > 0 && r.json.ranked.perWin.pass > 0 && r.json.ranked.eligible === 7 && r.json.ranked.admin === 1, JSON.stringify(r.json.ranked && r.json.ranked.perWin));
    const before = (await T.state(A)).monsters;
    A.c.drain(); B.c.drain();
    const qa = await cmd(A.token, 'ranked.queue');
    check('entra na fila', qa.status === 200 && qa.json.queue && qa.json.queue.since > 0);
    r = await cmd(A.token, 'ranked.queue');
    check('entrar de novo não duplica (continua na mesma fila)', r.status === 200 && r.json.queue.since === qa.json.queue.since);
    await sleep(150);
    check('sozinho na fila: nada acontece', !A.c.got((m) => m.t === 'ranked' && m.ev === 'found'));
    await cmd(B.token, 'ranked.queue');
    const fa = await A.c.waitFor((m) => m.t === 'ranked' && m.ev === 'found', 3000);
    const fb = await B.c.waitFor((m) => m.t === 'ranked' && m.ev === 'found', 3000);
    check('dois na fila: o servidor junta os dois numa partida', !!fa && !!fb && fa.m.id === fb.m.id && fa.m.phase === 'pick6');
    check('cada um vê o outro (nome, visual e ranque), mas não os monstros dele antes de escolher', fa && fa.m.opp.name === 'Bia Rank' && fa.m.opp.rank && !fa.m.opp.six && !fa.m.me.six);
    check('no mapa, os dois ficam "em luta" (ninguém chama para duelo ou troca)', T.world.sessionOf(A.id).status === 'fight' && T.world.sessionOf(B.id).status === 'fight');
    r = await cmd(A.token, 'ranked.queue');
    check('quem está numa partida não entra na fila', r.status === 409);

    // ---------------------------------------------------------
    section('Escolha de 6 (às cegas)');
    const ids = (p) => Object.values(p.monsters).filter((m) => !m.admin).map((m) => m.id);
    const sa = await T.state(A), sbb = await T.state(B);
    const sixA = ids(sa).slice(0, 6), sixB = ids(sbb).slice(0, 6);
    r = await cmd(A.token, 'ranked.pick6', { monsters: sixA.slice(0, 5) });
    check('menos de 6: recusado', r.status === 400);
    r = await cmd(A.token, 'ranked.pick6', { monsters: [sixA[0], sixA[0], ...sixA.slice(1, 5)] });
    check('o mesmo monstro duas vezes: recusado', r.status === 400);
    r = await cmd(A.token, 'ranked.pick6', { monsters: [sixB[0], ...sixA.slice(1)] });
    check('monstro de outro jogador: recusado', r.status === 404);
    r = await cmd(A.token, 'ranked.pick6', { monsters: ['madm', ...sixA.slice(1)] });
    check('monstro de teste da administração: recusado', r.status === 409 && /administração/.test(r.json.error));
    r = await cmd(A.token, 'ranked.pick3', { monsters: sixA.slice(0, 3) });
    check('escolher os 3 antes da hora: recusado', r.status === 409);
    A.c.drain(); B.c.drain();
    r = await cmd(A.token, 'ranked.pick6', { monsters: sixA });
    check('6 monstros dele: aceito', r.status === 200);
    let up = await B.c.waitFor((m) => m.t === 'ranked' && m.ev === 'update' && m.m.opp.locked6, 2000);
    check('o outro fica sabendo que ele escolheu (sem ver quais)', !!up && !up.m.opp.six);
    r = await cmd(A.token, 'ranked.pick6', { monsters: sixA });
    check('escolher de novo: recusado', r.status === 409);
    await cmd(B.token, 'ranked.pick6', { monsters: sixB });
    const ra = await A.c.waitFor((m) => m.t === 'ranked' && m.m && m.m.phase === 'pick3', 3000);
    const rb = await B.c.waitFor((m) => m.t === 'ranked' && m.m && m.m.phase === 'pick3', 3000);
    check('os dois escolheram: a revelação (os 6 dos dois para os dois)', !!ra && !!rb && ra.m.opp.six.length === 6 && rb.m.opp.six.length === 6);
    check('os meus 6 vêm no nível 100, de vida cheia', ra && ra.m.me.six.length === 6 && ra.m.me.six.every((m) => m.level === 100 && m.hpFrac === 1 && !m.ko && m.baseStats));
    check('os 6 do outro: a build (raça, elemento, habilidades, traços), sem os atributos de nascença (a perfeição fica escondida)',
      ra && ra.m.opp.six.every((m) => m.family && m.element && m.abilities && m.traits && m.level === 100 && !m.baseStats && !('growthMult' in m) && !m.deeds));
    check('a mesma perfeição, os mesmos reforços e as mesmas habilidades dos monstros de verdade', ra && ra.m.me.six.every((m) => {
      const o = sa.monsters[m.id];
      return o && JSON.stringify(o.baseStats) === JSON.stringify(m.baseStats) && o.growthMult === m.growthMult && JSON.stringify(o.abilities) === JSON.stringify(m.abilities) && JSON.stringify(o.genes || null) === JSON.stringify(m.genes || null);
    }));

    // ---------------------------------------------------------
    section('Escolha de 3 e rodadas');
    r = await cmd(A.token, 'ranked.pick3', { monsters: [sixB[0], sixA[1], sixA[2]] });
    check('escolher um dos 6 do outro: recusado', r.status === 400);
    r = await cmd(A.token, 'ranked.pick3', { monsters: sixA.slice(0, 2) });
    check('menos de 3: recusado', r.status === 400);
    A.c.drain(); B.c.drain();
    await cmd(A.token, 'ranked.pick3', { monsters: sixA.slice(0, 3) });
    up = await B.c.waitFor((m) => m.t === 'ranked' && m.ev === 'update' && m.m.opp.locked3, 2000);
    check('às cegas: o outro sabe que ele escolheu, não quais', !!up && !up.m.opp.active);
    await cmd(B.token, 'ranked.pick3', { monsters: sixB.slice(3, 6) });
    const r1a = await A.c.waitFor((m) => m.t === 'ranked' && m.ev === 'round', 4000);
    const r1b = await B.c.waitFor((m) => m.t === 'ranked' && m.ev === 'round', 4000);
    check('rodada 1: a luta vai para os dois, cada um do seu lado da arena', !!r1a && !!r1b && r1a.battle.id === r1b.battle.id && r1a.side + r1b.side === 1);
    const st1 = r1a && r1a.battle.setup;
    const mine1 = st1 && (r1a.side === 0 ? st1.teamA : st1.teamB), theirs1 = st1 && (r1a.side === 0 ? st1.teamB : st1.teamA);
    check('na luta, os 3 escolhidos de cada um, no nível 100 e de vida cheia', st1 && mine1.map((m) => m.id).sort().join() === sixA.slice(0, 3).sort().join()
      && theirs1.map((m) => m.id).sort().join() === sixB.slice(3, 6).sort().join() && st1.teamA.concat(st1.teamB).every((m) => m.level === 100 && m.hpFrac === 1));
    const rep = r1a && CL.replay(st1);
    check('o aparelho reproduz a rodada igual ao servidor', rep && CL.battleChecksum(rep) === r1a.result.checksum && rep.winner === r1a.result.winner);

    // a partida inteira: cada um põe todos do banco quando pode trocar, até o fim
    const drive = async (pl, from) => {
      const out = { rounds: [], swaps: [], end: null, views: [] };
      let i = from;
      const t0 = Date.now();
      while (Date.now() - t0 < 40000) {
        while (i < pl.c.msgs.length) {
          const m = pl.c.msgs[i++];
          if (m.t !== 'ranked') continue;
          if (m.ev === 'round') out.rounds.push(m);
          if (m.ev === 'end' || m.ev === 'cancel') { out.end = m; return out; }
          if (m.m) out.views.push(m.m);
          if (m.m && m.m.swap && !out.swaps.some((x) => x.round === m.m.round)) {
            const add = m.m.me.bench.slice(0, m.m.swap.need);
            const rs = await cmd(pl.token, 'ranked.swap', { monsters: add });
            out.swaps.push({ round: m.m.round, add, status: rs.status, need: m.m.swap.need, view: m.m });
          }
        }
        await sleep(15);
      }
      return out;
    };
    const fromA = A.c.msgs.indexOf(r1a), fromB = B.c.msgs.indexOf(r1b);
    const [ga, gb] = await Promise.all([drive(A, fromA), drive(B, fromB)]);
    check('a partida termina com um vencedor para os dois', ga.end && gb.end && ga.end.ev === 'end' && gb.end.ev === 'end' && ga.end.result.won !== gb.end.result.won, JSON.stringify(ga.end && ga.end.result && ga.end.result.reason));
    const winner = ga.end && ga.end.result.won ? A : B, loser = winner === A ? B : A;
    const gw = winner === A ? ga : gb, gl = winner === A ? gb : ga;
    const lastView = gw.end && gw.end.m;
    check('no fim, quem perdeu ficou sem nenhum monstro de pé (todos os 6 caíram)', lastView && lastView.opp.active.length === 0 && lastView.opp.bench.length === 0 && lastView.opp.dead.length === 6);
    check('quem venceu ainda tem monstro (de pé ou no banco)', lastView && lastView.me.active.length + lastView.me.bench.length > 0);
    // cada rodada: quem perdeu perdeu todos os que lutaram e colocou os que sobraram; quem venceu segue com a vida que sobrou
    let okRounds = true, okLoserFields = true, okHp = true;
    const rounds = gw.end ? gw.end.m.rounds : [];
    for (const rd of rounds) {
      if (!rd.won && rd.lostMine.length !== rd.mine.length) okRounds = false;
      if (rd.won && rd.lostTheirs.length !== rd.theirs.length) okRounds = false;
    }
    for (let k = 1; k < ga.rounds.length; k++) {
      const prev = ga.end.m.rounds[k - 1], cur = ga.rounds[k];
      const st = cur.battle.setup, mine = cur.side === 0 ? st.teamA : st.teamB;
      if (!prev.won) { const benchBefore = sixA.filter((id) => !ga.end.m.rounds.slice(0, k).some((x) => x.mine.includes(id))); if (!mine.every((m) => benchBefore.includes(m.id))) okLoserFields = false; }
      else for (const m of mine) if (prev.mine.includes(m.id) && !(m.hpFrac > 0 && m.hpFrac <= 1)) okHp = false;
    }
    check('em cada rodada, quem perdeu perde todos os monstros que lutaram', rounds.length >= 2 && okRounds, JSON.stringify(rounds.map((x) => [x.won, x.mine.length, x.lostMine.length])));
    check('quem perdeu a rodada coloca os que estavam no banco', okLoserFields);
    check('quem venceu a rodada segue com a vida que sobrou', okHp);
    const swaps = ga.swaps.concat(gb.swaps);
    check('quem venceu perdendo algum (com monstros no banco) pode trocar: no máximo um por monstro que caiu', swaps.every((x) => x.status === 200 && x.add.length <= x.need));
    // a troca recusa o que não é do banco e o que passa do número de quem caiu
    const swapView = (gw.views.concat(gl.views)).find((v) => v.swap);
    check('a troca só aparece para quem venceu a rodada (o outro espera)', !swapView || gw.views.concat(gl.views).some((v) => v.waitSwap));
    const endW = gw.end.result, endL = gl.end.result;
    check('o resultado traz os PdL (na colocação, 1 de 5) e o ranque antes e depois', endW.after && !endW.after.placed && endW.after.games === 1 && endL.after.games === 1 && endW.delta === 0);
    check('quem venceu ganha ouro e pontos do passe (vitórias do dia contadas); quem perdeu, não', endW.rewards.gold === 150 && endW.rewards.pass > 0 && endW.rewards.today === 1 && endL.rewards.gold === 0 && endL.rewards.pass === 0);
    const sw = await T.state(winner), sl = await T.state(loser);
    check('estatísticas: vitória e derrota no Ranqueado', sw.stats.rankedWins === 1 && sl.stats.rankedLosses === 1);
    check('nada muda nos monstros de verdade (nível, XP e vida de antes)', Object.values(before).every((m) => {
      const n = (winner === A ? sw : sl).monsters[m.id] || (loser === A ? sl : sw).monsters[m.id];
      return !n || (n.level === m.level && n.xp === m.xp && n.hpFrac === m.hpFrac);
    }));
    check('acabou: os dois voltam a ficar livres no mapa', T.world.sessionOf(A.id).status === '' && T.world.sessionOf(B.id).status === '');
    r = await cmd(A.token, 'ranked.info');
    const log = r.json.ranked.log;
    check('histórico: a partida, com o outro, o resultado e as rodadas para assistir', log.length === 1 && log[0].other === 'Bia Rank' && log[0].rounds.length === rounds.length && log[0].won === (winner === A));
    r = await cmd(B.token, 'ranked.replay', { id: log[0].rounds[0].battle });
    check('assistir uma rodada de novo (os dois podem), do lado de quem pede', r.status === 200 && r.json.battle.setup && r.json.side === r1b.side);
    r = await cmd(C.token, 'ranked.replay', { id: log[0].rounds[0].battle });
    check('quem não jogou não assiste', r.status === 404);

    // ---------------------------------------------------------
    section('Tempo esgotado: o servidor escolhe por quem não escolheu');
    A.c.drain(); B.c.drain();
    await cmd(A.token, 'ranked.queue'); await sleep(60); await cmd(B.token, 'ranked.queue');
    let f2 = await A.c.waitFor((m) => m.t === 'ranked' && m.ev === 'found', 3000);
    const f2b = await B.c.waitFor((m) => m.t === 'ranked' && m.ev === 'found', 3000);
    check('nova partida entre os dois', !!f2 && !!f2b);
    // ninguém escolhe nada: o servidor escolhe os 6 (a equipe ativa primeiro) e os 3 (os primeiros dos 6)
    const [g2a] = await Promise.all([drive(A, A.c.msgs.indexOf(f2)), drive(B, B.c.msgs.indexOf(f2b))]);
    const auto = g2a.rounds[0];
    const sa2 = await T.state(A);
    const mine2 = auto && (auto.side === 0 ? auto.battle.setup.teamA : auto.battle.setup.teamB);
    check('sem escolher: os 3 primeiros dos 6 do servidor, que começam pela equipe ativa', !!auto && mine2.map((m) => m.id).join() === sa2.team.slice(0, 3).join(), JSON.stringify(mine2 && mine2.map((m) => m.id)));
    check('e a partida vai até o fim do mesmo jeito', g2a.end && g2a.end.ev === 'end');

    // ---------------------------------------------------------
    section('Desistir e cair do jogo');
    A.c.drain(); B.c.drain();
    await cmd(A.token, 'ranked.queue'); await sleep(60); await cmd(B.token, 'ranked.queue');
    f2 = await A.c.waitFor((m) => m.t === 'ranked' && m.ev === 'found', 3000);
    check('mais uma partida (a 3ª do dia entre os dois)', !!f2);
    r = await cmd(A.token, 'ranked.surrender');
    check('desistir (até na escolha dos 6): aceito', r.status === 200);
    const endA = await A.c.waitFor((m) => m.t === 'ranked' && m.ev === 'end', 3000), endB = await B.c.waitFor((m) => m.t === 'ranked' && m.ev === 'end', 3000);
    check('desistir conta como derrota (e vitória do outro)', endA && endB && !endA.result.won && endB.result.won && endA.result.reason === 'surrender');
    r = await cmd(A.token, 'ranked.surrender');
    check('sem partida, não há do que desistir', r.status === 409);
    A.c.drain(); B.c.drain();
    await cmd(A.token, 'ranked.queue'); await cmd(B.token, 'ranked.queue');
    await sleep(500);
    check('3 partidas no dia entre os mesmos dois: não são pareados de novo', !A.c.got((m) => m.t === 'ranked' && m.ev === 'found') && !B.c.got((m) => m.t === 'ranked' && m.ev === 'found'));
    await cmd(B.token, 'ranked.leave');
    check('sair da fila', !D.queue.has(B.id) && D.queue.has(A.id));
    C.c.drain();
    await cmd(C.token, 'ranked.queue');
    f2 = await C.c.waitFor((m) => m.t === 'ranked' && m.ev === 'found', 3000);
    check('a Ana (ainda na fila) e o Caio são pareados', !!f2 && f2.m.opp.name === 'Ana Rank');
    C.c.ws.close();
    const gone = await A.c.waitFor((m) => m.t === 'ranked' && m.ev === 'update' && m.m.opp.away, 2000);
    check('o outro fica sabendo que ele caiu', !!gone);
    const endAway = await A.c.waitFor((m) => m.t === 'ranked' && m.ev === 'end', 4000);
    check('fora do jogo por mais que a espera: derrota de quem caiu', endAway && endAway.result.won && endAway.result.reason === 'away');
    await T.online(C);

    // ---------------------------------------------------------
    section('Voltar ao jogo no meio da partida');
    A.c.drain(); C.c.drain();
    await cmd(A.token, 'ranked.queue'); await sleep(60); await cmd(C.token, 'ranked.queue');
    f2 = await C.c.waitFor((m) => m.t === 'ranked' && m.ev === 'found', 3000);
    check('a Ana e o Caio de novo', !!f2 && f2.m.opp.name === 'Ana Rank');
    C.c.ws.close();
    await sleep(150);
    await T.online(C);
    const sync = await C.c.waitFor((m) => m.t === 'ranked' && m.ev === 'sync', 2000);
    check('voltou antes da espera acabar: recebe a partida de agora e continua nela', !!sync && sync.m.id === f2.m.id && !sync.m.me.away);
    r = await cmd(C.token, 'ranked.state');
    check('ranked.state: a partida de agora (para a tela que abriu de novo)', r.status === 200 && r.json.match && r.json.match.id === f2.m.id);
    await cmd(C.token, 'ranked.surrender');
    await A.c.waitFor((m) => m.t === 'ranked' && m.ev === 'end', 3000);

    // ---------------------------------------------------------
    section('Gladiador da Arena (sem ninguém na fila)');
    C.c.drain();
    await cmd(C.token, 'ranked.queue');
    r = await cmd(C.token, 'ranked.bot');
    check('logo ao entrar na fila: ainda não (pode aparecer um jogador)', r.status === 409 && /Espere/.test(r.json.error));
    await sleep(TIMES.botWait * 1000 + 100);
    r = await cmd(C.token, 'ranked.bot');
    const fb2 = await C.c.waitFor((m) => m.t === 'ranked' && m.ev === 'found', 2000);
    check('depois da espera: partida contra um Gladiador da Arena', r.status === 200 && fb2 && fb2.m.opp.bot && /Gladiador/.test(fb2.m.opp.name) && fb2.m.opp.locked6);
    const gc = await drive(C, C.c.msgs.indexOf(fb2));
    check('a partida contra o Gladiador vai até o fim (sem escolher, o servidor escolhe)', gc.end && gc.end.ev === 'end' && gc.end.result.opponent.bot);
    r = await cmd(C.token, 'ranked.info');
    check('o histórico mostra o Gladiador', r.json.ranked.log[0].bot && /Gladiador/.test(r.json.ranked.log[0].other));
    const rec = T.db.loadBattle(r.json.ranked.log[0].rounds[0].battle);
    check('as lutas contra o Gladiador também ficam guardadas para assistir', rec && rec.kind === 'ranked' && rec.accountId === C.id && rec.defender === null);

    // ---------------------------------------------------------
    section('Ranking e temporada');
    // a Ana termina a colocação (5 partidas) direto nas contas e entra no ranking
    const rowA = D.rowOf(A.id, true);
    while (rowA.placed < 5) D.applyResult(rowA, 1000, true, false);
    rowA.peak = Math.max(rowA.peak, 1550);
    T.db.saveRanked(rowA, Date.now());
    r = await cmd(A.token, 'ranked.ranking');
    check('ranking da temporada: quem terminou a colocação, com o ranque', r.status === 200 && r.json.ranking.length >= 1 && r.json.ranking[0].name === 'Ana Rank' && r.json.ranking[0].rank.placed && r.json.me && r.json.me.pos === 1);
    r = await cmd(C.token, 'ranked.ranking');
    check('quem não terminou a colocação não aparece', !r.json.ranking.some((x) => x.name === 'Caio Rank') && !r.json.me);
    const sum = T.game.admin.endRankedSeason();
    check('fim da temporada: prêmio para quem terminou a colocação', sum && sum.rewarded === 1 && sum.champion === A.id);
    r = await cmd(A.token, 'mail.list');
    const mail = r.json.mail.find((x) => /Ranqueado/.test(x.subject));
    check('pelo correio, o prêmio do maior ranque da temporada (Guardião: ouro, cristais, DNA e o título) e o título do 1º lugar',
      mail && mail.attach && mail.attach.gold === 3500 && mail.attach.crystals === 120 && mail.attach.titles.includes('Guardião do Ranqueado') && mail.attach.titles.some((t) => /Campeão do Ranqueado/.test(t)), JSON.stringify(mail && mail.attach));
    r = await cmd(A.token, 'ranked.info');
    check('temporada nova: a colocação recomeça (a MMR volta metade do caminho até 1000)', r.json.ranked.season.n === 2 && !r.json.ranked.rank.placed && r.json.ranked.rank.games === 0 && D.rowOf(A.id, false).mmr === 1000 + (rowA.mmr - 1000) / 2);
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
