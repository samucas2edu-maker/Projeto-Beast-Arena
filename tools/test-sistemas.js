// =============================================================
// Testes dos sistemas base (servidor): bolsa, drops, loja, bestiário,
// conquistas, títulos, recompensa diária, correio, amigos, bloqueio,
// denúncia, sussurro, grupo, troca, duelo e dicas do tutorial.
// Vários "aparelhos" (HTTP + WebSocket) jogando ao mesmo tempo, e
// tentativas de trapaça em cada sistema.
// Uso:  node tools/test-sistemas.js
// =============================================================
'use strict';
const { startServer, clientCode, scoreboard, sleep } = require('./test-lib');

const S = scoreboard();
const { check, section } = S;
const CL = clientCode();

(async () => {
  const T = await startServer();
  const { cmd, grant, db } = T;
  const sb = S;
  try {
    const A = await T.newPlayer('ana', 'Ana');
    const B = await T.newPlayer('bia', 'Bia Luz');
    const C = await T.newPlayer('caio', 'Caio');
    await T.online(A); await T.online(B); await T.online(C);
    const strong = (p) => { for (const id of p.team) { const m = p.monsters[id]; m.level = 100; m.hpFrac = 1; m.ko = false; } };
    grant('ana', strong);

    // ---------------------------------------------------------
    section('Bolsa: drops dos monstros do mapa');
    const bosque = T.content().maps.bosque;
    await T.teleport(A, 'bosque', bosque.spawn[0], bosque.spawn[1]);
    let r = null, drops = {};
    const fought = [];   // monstros enfrentados (para o bestiário)
    for (let i = 0; i < 6 && !Object.keys(drops).length; i++) {
      r = await T.fightNearest(A);
      if (r && r.status === 200) {
        fought.push(...r.json.battle.setup.teamB);
        drops = r.json.result.rewards.drops || {};
        if (r.json.result.canDocilize) await cmd(A.token, 'battle.release', { battleId: r.json.battle.id });
      }
    }
    check('vitória contra selvagem pode deixar itens (sorteio do servidor)', Object.keys(drops).length > 0, JSON.stringify(r && r.json && r.json.result && r.json.result.rewards));
    let st = await T.state(A);
    check('itens que caíram estão na bolsa', Object.entries(drops).every(([id, n]) => st.items[id] >= n));
    check('só itens conhecidos caem', Object.keys(drops).every((id) => T.G.ITEMS[id]));
    r = await cmd(A.token, 'bag.list');
    check('bolsa lista nome, tipo e preço de venda', r.status === 200 && r.json.items.length > 0 && r.json.items.every((x) => x.name && x.kind && x.qty > 0));
    check('estatística de vitórias conta', st.stats.wins >= 1);

    // ---------------------------------------------------------
    section('Consumíveis (usados fora da luta)');
    grant('ana', (p) => { p.items.tonic = 2; p.items.revive = 1; p.monsters[A.mon].hpFrac = 0.3; });
    r = await cmd(A.token, 'item.use', { item: 'tonic', monster: A.mon });
    check('Tônico cura metade da vida', r.status === 200 && Math.abs(r.json.state.monsters[A.mon].hpFrac - 0.8) < 1e-9 && r.json.state.items.tonic === 1);
    r = await cmd(A.token, 'item.use', { item: 'revive', monster: A.mon });
    check('Semente da Vida em monstro que não está nocauteado: recusada', r.status === 409);
    grant('ana', (p) => { p.monsters[A.mon].hpFrac = 0; p.monsters[A.mon].ko = true; });
    r = await cmd(A.token, 'item.use', { item: 'tonic', monster: A.mon });
    check('Tônico não revive', r.status === 409);
    r = await cmd(A.token, 'item.use', { item: 'revive', monster: A.mon });
    check('Semente da Vida revive com metade da vida', r.status === 200 && !r.json.state.monsters[A.mon].ko && r.json.state.monsters[A.mon].hpFrac === 0.5 && !r.json.state.items.revive);
    r = await cmd(A.token, 'item.use', { item: 'revive', monster: A.mon });
    check('item que acabou: recusado', r.status === 409);
    r = await cmd(A.token, 'item.use', { item: 'scale', monster: A.mon });
    check('material não é usável', r.status === 400);
    r = await cmd(A.token, 'item.use', { item: '__proto__', monster: A.mon });
    check('item "__proto__": recusado', r.status === 400);
    r = await cmd(A.token, 'item.use', { item: 'tonic', monster: B.mon });
    check('usar item em monstro de outra conta: recusado', r.status === 404);
    grant('ana', strong);
    r = await cmd(A.token, 'item.use', { item: 'tonic', monster: A.mon });
    check('vida cheia: recusado (não gasta o item)', r.status === 409 && (await T.state(A)).items.tonic === 1);

    // ---------------------------------------------------------
    section('Loja: comprar e vender');
    r = await cmd(A.token, 'shop.sell', { item: 'tonic', qty: 1 });
    check('vender longe do vendedor: recusado', r.status === 409);
    await T.goToNpc(A, 'vendedor');
    r = await cmd(A.token, 'shop.list');
    check('catálogo tem poções e consumíveis com preço', r.status === 200 && r.json.catalog.some((x) => x.type === 'potion') && r.json.catalog.some((x) => x.id === 'tonic' && x.price === T.G.ITEMS.tonic.price));
    check('a loja de ouro vende as poções de chefe comuns (preço de sempre), nunca as garantidas', r.status === 200
      && r.json.catalog.some((x) => x.id === 'sovereign' && x.price === T.G.POTIONS.sovereign.price) && r.json.catalog.some((x) => x.id === 'celestial' && x.price === T.G.POTIONS.celestial.price)
      && !r.json.catalog.some((x) => x.id === 'sovereignSure' || x.id === 'celestialSure' || x.id === 'harmonySure'));
    grant('ana', (p) => { p.gold = 1000; p.items.scale = 5; p.items.carta_do_guia = 1; p.items.elixir = 0; });   // os drops de antes podem ter trazido Elixir
    r = await cmd(A.token, 'shop.buy', { item: 'elixir', qty: 2 });
    check('comprar Elixir', r.status === 200 && r.json.state.items.elixir === 2 && r.json.state.gold === 1000 - 2 * T.G.ITEMS.elixir.price);
    r = await cmd(A.token, 'shop.buy', { item: 'scale', qty: 1 });
    check('material não está à venda', r.status === 400);
    r = await cmd(A.token, 'shop.buy', { item: 'bossToken', qty: 1 });
    check('insígnia não está à venda', r.status === 400);
    r = await cmd(A.token, 'shop.buy', { potion: 'sovereignSure', qty: 1 });
    check('a Poção Soberana Garantida não se compra com ouro (só na Loja de Cristais)', r.status === 400 && !(r.json.state && r.json.state.potions.sovereignSure));
    r = await cmd(A.token, 'shop.buy', { potion: 'harmonySure', qty: 1 });
    check('a Poção Harmonia Garantida também não (só na Loja de Cristais)', r.status === 400 && !(r.json.state && r.json.state.potions.harmonySure));
    const g0 = (await T.state(A)).gold;
    r = await cmd(A.token, 'shop.sell', { item: 'scale', qty: 3 });
    check('vender 3 Escamas', r.status === 200 && r.json.state.gold === g0 + 3 * T.G.ITEMS.scale.sell && r.json.state.items.scale === 2);
    r = await cmd(A.token, 'shop.sell', { item: 'scale', qty: 3 });
    check('vender mais do que tem: recusado', r.status === 409);
    r = await cmd(A.token, 'shop.sell', { item: 'carta_do_guia', qty: 1 });
    check('item de história não pode ser vendido', r.status === 400);
    r = await cmd(A.token, 'shop.sell', { item: 'scale', qty: 1.5 });
    check('quantidade quebrada: recusada', r.status === 400);
    check('venda conta na estatística', (await T.state(A)).stats.itemsSold === 3);

    // ---------------------------------------------------------
    section('Bestiário');
    r = await cmd(A.token, 'dex.list');
    const starterMon = (await T.state(A)).monsters[A.mon];
    check('monstro inicial conta como docilizado', r.status === 200 && r.json.dex[starterMon.family] && r.json.dex[starterMon.family].tamed[starterMon.element] >= 1);
    // o selvagem pode ser da mesma família e elemento do inicial (sorteio): confere cada um e a contagem
    const seenTotal = Object.values(r.json.dex).reduce((s, e) => s + Object.values(e.seen).reduce((a, b) => a + b, 0), 0);
    check('monstros enfrentados contam como vistos', fought.length > 0 && fought.every((m) => r.json.dex[m.family] && r.json.dex[m.family].seen[m.element] >= 1) && seenTotal >= 1 + fought.length);
    check('total do bestiário = famílias x elementos', r.json.total === T.G.FAMILY_IDS.length * T.G.ELEMENT_IDS.length);

    // ---------------------------------------------------------
    section('Conquistas e títulos');
    r = await cmd(A.token, 'achievements.list');
    const pv = r.json.achievements.find((a) => a.id === 'primeira_vitoria');
    check('"Primeira vitória" ganha depois de vencer', r.status === 200 && pv && pv.done > 0);
    check('conquistas escondidas não aparecem antes de ganhar', !r.json.achievements.some((a) => a.id === 'completo'));
    check('progresso de cada conquista (valor/alvo)', r.json.achievements.every((a) => a.value <= a.target));
    grant('ana', (p) => { p.stats.wins = 24; });
    const goldBefore = (await T.state(A)).gold;
    await T.goToNpc(A, 'vendedor');
    grant('ana', (p) => { p.stats.wins = 25; p.items.scale = (p.items.scale || 0) + 1; });
    r = await cmd(A.token, 'shop.sell', { item: 'scale', qty: 1 });
    check('conquista conferida depois de qualquer ação (Caçador + título)', r.status === 200 && (r.json.notes || []).some((n) => /Caçador/.test(n)) && r.json.state.titles.includes('Caçador'), JSON.stringify(r.json.notes));
    check('recompensa da conquista aplicada', r.json.state.gold === goldBefore + T.G.ITEMS.scale.sell + 150);
    r = await cmd(A.token, 'shop.sell', { item: 'scale', qty: 1 });
    check('conquista não é ganha duas vezes', !(r.json.notes || []).some((n) => /Caçador/.test(n)));
    r = await cmd(A.token, 'char.title', { title: 'Lenda do Bestiário' });
    check('título que não tem: recusado', r.status === 409);
    B.c.drain();
    r = await cmd(A.token, 'char.title', { title: 'Caçador' });
    check('escolher título', r.status === 200 && r.json.character.title === 'Caçador');
    await T.teleport(B, 'vila', T.content().maps.vila.spawn[0], T.content().maps.vila.spawn[1]);
    await T.teleport(A, 'vila', T.content().maps.vila.spawn[0] + 1, T.content().maps.vila.spawn[1]);
    const seenTitle = B.c.msgs.some((m) => (m.t === '+' && m.name === 'Ana' && m.title === 'Caçador') || (m.t === 'map' && m.players.some((p) => p.name === 'Ana' && p.title === 'Caçador')));
    check('os outros jogadores veem o título', seenTitle);
    // (v0.49, pedido do dono do jogo: "ao selecionar um título ele deve ser exibido globalmente abaixo do nome do
    // personagem") quem está no mesmo mapa recebe a troca na hora (a tela desenha o título embaixo do nome)
    B.c.drain();
    r = await cmd(A.token, 'char.title', { title: null });
    let liveTitle = await B.c.waitFor((m) => m.t === '+' && m.name === 'Ana', 2000);
    check('tirar o título', r.status === 200 && r.json.character.title === null);
    check('... e quem está no mesmo mapa recebe na hora, sem o título', !!liveTitle && liveTitle.title === null, JSON.stringify(liveTitle));
    B.c.drain();
    r = await cmd(A.token, 'char.title', { title: 'Caçador' });
    liveTitle = await B.c.waitFor((m) => m.t === '+' && m.name === 'Ana', 2000);
    check('trocar o título: quem está no mesmo mapa vê na hora o título novo', r.status === 200 && !!liveTitle && liveTitle.title === 'Caçador', JSON.stringify(liveTitle));
    r = await cmd(A.token, 'char.title', { title: null });

    // ---------------------------------------------------------
    section('Recompensa diária');
    const daily = T.content().world.daily;
    st = await T.state(C);
    r = await cmd(C.token, 'daily.info');
    check('ciclo da recompensa diária (textos) e dia 1 disponível', r.status === 200 && r.json.ready && r.json.next === 1 && r.json.list.length === daily.length && r.json.list[0] === '50 ouro');
    r = await cmd(C.token, 'daily.claim');
    check('dia 1', r.status === 200 && r.json.day === 1 && r.json.streak === 1 && r.json.state.gold === st.gold + (daily[0].gold || 0));
    r = await cmd(C.token, 'daily.claim');
    check('só uma vez por dia', r.status === 409);
    r = await cmd(C.token, 'daily.info');
    check('depois de pegar: não disponível até amanhã', r.status === 200 && !r.json.ready && r.json.streak === 1);
    const dayOf = (t) => new Date(t).toISOString().slice(0, 10);
    grant('caio', (p) => { p.daily.last = dayOf(Date.now() - 86400e3); });
    r = await cmd(C.token, 'daily.claim');
    check('dia seguinte: sequência continua (dia 2)', r.status === 200 && r.json.day === 2 && r.json.streak === 2);
    grant('caio', (p) => { p.daily.last = dayOf(Date.now() - 3 * 86400e3); });
    r = await cmd(C.token, 'daily.claim');
    check('pulou dias: sequência recomeça', r.status === 200 && r.json.streak === 1 && r.json.day === 1);
    grant('caio', (p) => { p.daily.last = dayOf(Date.now() - 86400e3); p.daily.streak = daily.length; });
    r = await cmd(C.token, 'daily.claim');
    check('depois do último dia, o ciclo recomeça', r.status === 200 && r.json.day === 1 && r.json.streak === daily.length + 1);

    // ---------------------------------------------------------
    section('Correio');
    C.c.drain();
    T.game.sendMail(C.id, { sender: 'Equipe', subject: 'Presente', body: 'Obrigado por jogar!', attach: { gold: 100, items: { tonic: 2 }, titles: ['Pioneiro'] } });
    T.game.sendMail(C.id, { subject: 'Aviso', body: 'Só texto.' });
    let m = await C.c.waitFor((x) => x.t === 'mail');
    check('carta nova avisa quem está online', m && m.unread >= 1);
    r = await cmd(C.token, 'mail.list');
    check('caixa de correio com 2 cartas não lidas', r.status === 200 && r.json.mail.length === 2 && r.json.unread === 2);
    const gift = r.json.mail.find((x) => x.subject === 'Presente');
    const note = r.json.mail.find((x) => x.subject === 'Aviso');
    r = await cmd(C.token, 'mail.read', { id: note.id });
    check('ler marca como lida', r.status === 200 && r.json.unread === 1);
    r = await cmd(C.token, 'mail.delete', { id: gift.id });
    check('apagar carta com anexos sem pegar: recusado', r.status === 409);
    st = await T.state(C);
    r = await cmd(C.token, 'mail.claim', { id: gift.id });
    check('pegar anexos (ouro, itens, título)', r.status === 200 && r.json.state.gold === st.gold + 100 && r.json.state.items.tonic === (st.items.tonic || 0) + 2 && r.json.state.titles.includes('Pioneiro'));
    r = await cmd(C.token, 'mail.claim', { id: gift.id });
    check('anexos só uma vez', r.status === 409);
    r = await cmd(A.token, 'mail.read', { id: note.id });
    check('carta de outra conta: 404', r.status === 404);
    r = await cmd(C.token, 'mail.read', { id: '1' });
    check('id que não é número: 404', r.status === 404);
    r = await cmd(C.token, 'mail.delete', { id: gift.id });
    check('apagar carta', r.status === 200 && (await cmd(C.token, 'mail.list')).json.mail.length === 1);

    // ---------------------------------------------------------
    section('Amigos');
    B.c.drain();
    r = await cmd(A.token, 'friend.request', { name: 'bia luz' });
    check('pedido de amizade pelo nome (sem diferenciar maiúsculas)', r.status === 200 && r.json.status === 'pending' && r.json.name === 'Bia Luz');
    m = await B.c.waitFor((x) => x.t === 'friend' && x.kind === 'request');
    check('quem recebe o pedido é avisado na hora', m && m.name === 'Ana');
    r = await cmd(A.token, 'friend.request', { name: 'Bia Luz' });
    check('pedido repetido: recusado', r.status === 409);
    r = await cmd(A.token, 'friend.request', { name: 'Ana' });
    check('amizade consigo mesmo: recusada', r.status === 400);
    r = await cmd(A.token, 'friend.request', { name: 'Ninguém Aqui' });
    check('jogador inexistente: 404', r.status === 404);
    r = await cmd(B.token, 'friend.list');
    check('pedido aparece como "recebido"', r.status === 200 && r.json.incoming.length === 1 && r.json.incoming[0].name === 'Ana');
    check('a lista não mostra ids internos', !JSON.stringify([r.json.friends, r.json.incoming, r.json.outgoing]).includes('"id"'));
    A.c.drain();
    r = await cmd(B.token, 'friend.accept', { name: 'Ana' });
    check('aceitar', r.status === 200);
    m = await A.c.waitFor((x) => x.t === 'friend' && x.kind === 'accepted');
    check('quem pediu é avisado', !!m);
    r = await cmd(A.token, 'friend.list');
    const fb = r.json.friends.find((f) => f.name === 'Bia Luz');
    check('amiga online e em qual mapa', fb && fb.online && fb.map === T.content().maps.vila.name);
    r = await cmd(C.token, 'friend.accept', { name: 'Ana' });
    check('aceitar pedido que não existe: 404', r.status === 404);
    await cmd(C.token, 'friend.request', { name: 'Ana' });
    r = await cmd(A.token, 'friend.request', { name: 'Caio' });
    check('pedir quem já tinha pedido: vira amizade direto', r.status === 200 && r.json.status === 'accepted');
    r = await cmd(A.token, 'friend.remove', { name: 'Caio' });
    check('desfazer amizade', r.status === 200 && !(await cmd(A.token, 'friend.list')).json.friends.some((f) => f.name === 'Caio'));

    // ---------------------------------------------------------
    section('Sussurro (mensagem privada)');
    B.c.drain(); A.c.drain();
    A.c.send({ t: 'whisper', to: 'bia luz', text: 'segredo <b>123</b>' });
    m = await B.c.waitFor((x) => x.t === 'whisper');
    check('sussurro chega só para a pessoa', m && m.from === 'Ana' && m.text === 'segredo <b>123</b>');
    m = await A.c.waitFor((x) => x.t === 'whisper' && x.to === 'Bia Luz');
    check('quem mandou vê a própria mensagem', !!m);
    await sleep(100);
    check('ninguém mais recebe', !C.c.msgs.some((x) => x.t === 'whisper'));
    A.c.send({ t: 'say', text: '/w Bia Luz tudo bem?' });
    m = await B.c.waitFor((x) => x.t === 'whisper' && x.text === 'tudo bem?');
    check('/w com nome de duas palavras', !!m);
    B.c.send({ t: 'say', text: '/r tudo ótimo' });
    m = await A.c.waitFor((x) => x.t === 'whisper' && x.from === 'Bia Luz' && x.text === 'tudo ótimo');
    check('/r responde a quem sussurrou por último', !!m);
    A.c.send({ t: 'whisper', to: 'Ninguém', text: 'oi' });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('sussurro para quem não está online: aviso', m && /online/.test(m.text));
    A.c.send({ t: 'say', text: '/comando_inventado' });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('comando de chat desconhecido: aviso', m && /desconhecido/.test(m.text));

    // ---------------------------------------------------------
    // v0.50, pedido do dono do jogo ("precisamos trabalhar melhor ... no chat em geral"): o Mundo, um canal com todos os
    // jogadores do jogo, em qualquer mapa e canal (as últimas falas chegam a quem entra; uma fala a cada 8 s por pessoa)
    section('Mundo (v0.50): o chat de todos os jogadores');
    {
      const [bx, by] = T.freeCells('bosque', 1)[0];
      await T.teleport(B, 'bosque', bx, by);
      A.c.drain(); B.c.drain(); C.c.drain();
      A.c.send({ t: 'say', ch: 'world', text: 'Olá, Mundo!' });
      const wb = await B.c.waitFor((x) => x.t === 'say' && x.ch === 'world' && x.text === 'Olá, Mundo!');
      const wc = await C.c.waitFor((x) => x.t === 'say' && x.ch === 'world' && x.text === 'Olá, Mundo!');
      check('o Mundo chega a todos, em qualquer mapa (a Bia está no Bosque)', !!wb && !!wc && wb.name === 'Ana' && !wb.id);
      check('e não entra no chat do mapa de quem está no mesmo lugar', !C.c.got((x) => x.t === 'say' && !x.ch && x.text === 'Olá, Mundo!'));
      A.c.send({ t: 'say', ch: 'world', text: 'de novo' });
      m = await A.c.waitFor((x) => x.t === 'err');
      check('no Mundo, uma mensagem a cada 8 s: o servidor recusa e diz quanto falta', !!m && /8 segundos/.test(m.text) && m.chatWait > 0, m && m.text);
      await sleep(150);
      check('a recusada não chega a ninguém', !B.c.got((x) => x.t === 'say' && x.text === 'de novo'));
      A.c.send({ t: 'say', text: 'no mapa pode' });
      m = await C.c.waitFor((x) => x.t === 'say' && x.text === 'no mapa pode');
      check('o chat do mapa não espera o do Mundo', !!m);
      B.c.send({ t: 'say', text: '/m pelo comando' });
      m = await A.c.waitFor((x) => x.t === 'say' && x.ch === 'world' && x.text === 'pelo comando');
      check('/m mensagem: fala no Mundo', !!m && m.name === 'Bia Luz');
      B.c.send({ t: 'say', ch: 'world', text: 'x'.repeat(400) });
      m = await B.c.waitFor((x) => x.t === 'err');
      check('o ritmo do Mundo vale também para o /m', !!m && /espere/.test(m.text));
      // quem entra no jogo recebe as últimas falas do Mundo na chegada (welcome)
      const c2 = await T.connect(C.token);
      const wel = await c2.waitFor((x) => x.t === 'welcome');
      check('quem entra recebe as últimas falas do Mundo (e o ritmo dele)', !!wel && Array.isArray(wel.world) && wel.world.some((x) => x.name === 'Ana' && x.text === 'Olá, Mundo!') && wel.world.some((x) => x.text === 'pelo comando') && wel.worldSlow === 8000
        && wel.world.every((x) => !x.acc));
      await c2.waitFor((x) => x.t === 'map');
      C.c = c2;
      await T.teleport(B, 'vila', T.content().maps.vila.spawn[0] + 1, T.content().maps.vila.spawn[1]);
    }

    // ---------------------------------------------------------
    section('Bloquear');
    r = await cmd(C.token, 'block.add', { name: 'Ana' });
    check('bloquear', r.status === 200);
    await T.teleport(C, 'vila', T.content().maps.vila.spawn[0], T.content().maps.vila.spawn[1] + 1);
    C.c.drain(); B.c.drain(); A.c.drain();
    A.c.send({ t: 'say', text: 'mensagem para todos' });
    await B.c.waitFor((x) => x.t === 'say' && x.text === 'mensagem para todos');
    await sleep(150);
    check('quem bloqueou não recebe o chat de quem foi bloqueado', !C.c.got((x) => x.t === 'say' && x.text === 'mensagem para todos'));
    T.world.sessionOf(A.id).worldChatT = 0;   // (sem esperar os 8 s do Mundo)
    A.c.send({ t: 'say', ch: 'world', text: 'mundo sem o Caio' });
    await B.c.waitFor((x) => x.t === 'say' && x.text === 'mundo sem o Caio');
    await sleep(150);
    check('nem as falas dele no Mundo (v0.50)', !C.c.got((x) => x.t === 'say' && x.text === 'mundo sem o Caio'));
    {
      const c3 = await T.connect(C.token);
      const wel = await c3.waitFor((x) => x.t === 'welcome');
      check('e as falas antigas dele no Mundo não vêm na entrada', !!wel && !wel.world.some((x) => x.name === 'Ana') && wel.world.some((x) => x.name === 'Bia Luz'));
      await c3.waitFor((x) => x.t === 'map');
      C.c = c3;
      await T.teleport(C, 'vila', T.content().maps.vila.spawn[0], T.content().maps.vila.spawn[1] + 1);
      C.c.drain();
    }
    A.c.send({ t: 'whisper', to: 'Caio', text: 'oi' });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('sussurro para quem bloqueou: não vai', m && !C.c.got((x) => x.t === 'whisper'));
    r = await cmd(A.token, 'friend.request', { name: 'Caio' });
    check('pedido de amizade para quem bloqueou: recusado', r.status === 409);
    r = await cmd(C.token, 'block.list');
    check('lista de bloqueados', r.status === 200 && r.json.blocked.length === 1 && r.json.blocked[0].name === 'Ana');
    r = await cmd(C.token, 'block.remove', { name: 'Ana' });
    C.c.drain();
    await sleep(6100);   // a mesma frase em seguida é ignorada pelo chat
    A.c.send({ t: 'say', text: 'mensagem para todos' });
    m = await C.c.waitFor((x) => x.t === 'say' && x.text === 'mensagem para todos');
    check('desbloquear: volta a receber', r.status === 200 && !!m);

    // ---------------------------------------------------------
    section('Denunciar e perfil');
    r = await cmd(C.token, 'report.player', { name: 'Ana', reason: 'spam', note: 'mandou muitas mensagens' });
    check('denúncia registrada com o chat recente como contexto', r.status === 200 && r.json.id > 0);
    const rep = db.listReports('open').find((x) => x.id === r.json.id);
    check('contexto guarda as falas da pessoa denunciada', rep && JSON.parse(rep.context).chat.some((c) => c.text === 'mensagem para todos'));
    check('as do Mundo também (v0.50)', rep && JSON.parse(rep.context).chat.some((c) => c.text === 'Olá, Mundo!' && c.ch === 'world'));
    r = await cmd(C.token, 'report.player', { name: 'Ana', reason: 'spam' });
    check('denunciar a mesma pessoa de novo logo em seguida: 429', r.status === 429);
    r = await cmd(C.token, 'report.player', { name: 'Bia Luz', reason: 'motivo_inventado' });
    check('motivo inválido: 400', r.status === 400);
    r = await cmd(C.token, 'char.profile', { name: 'ana' });
    check('perfil público', r.status === 200 && r.json.profile.name === 'Ana' && r.json.profile.online && r.json.profile.top.length >= 1 && r.json.profile.achievements >= 1);
    check('perfil não mostra atributos internos dos monstros', r.json.profile.top.every((x) => !x.baseStats && !x.abilities && !x.id));

    // ---------------------------------------------------------
    section('Grupo');
    B.c.drain(); A.c.drain();
    A.c.send({ t: 'party.invite', name: 'Bia Luz' });
    m = await B.c.waitFor((x) => x.t === 'party.invite');
    check('convite para o grupo', m && m.from === 'Ana');
    B.c.send({ t: 'party.accept' });
    m = await A.c.waitFor((x) => x.t === 'party' && x.party && x.party.members.length === 2);
    check('entrou no grupo (os dois veem os membros e o líder)', m && m.party.leader === 'Ana' && m.party.members.some((x) => x.name === 'Bia Luz'));
    C.c.drain();
    A.c.send({ t: 'say', text: '/g só para o grupo' });
    m = await B.c.waitFor((x) => x.t === 'say' && x.ch === 'party');
    await sleep(100);
    check('chat do grupo chega só aos membros', m && m.text === 'só para o grupo' && !C.c.got((x) => x.t === 'say' && x.ch === 'party'));
    B.c.send({ t: 'party.accept' });
    m = await B.c.waitFor((x) => x.t === 'err');
    check('aceitar convite que não existe: aviso', !!m);
    C.c.drain();
    B.c.send({ t: 'party.invite', name: 'Caio' });
    m = await B.c.waitFor((x) => x.t === 'info' || x.t === 'err');
    C.c.send({ t: 'party.accept' });
    m = await C.c.waitFor((x) => x.t === 'party' && x.party && x.party.members.length === 3);
    check('membro também convida (grupo com 3)', !!m);
    A.c.drain(); B.c.drain();
    A.c.send({ t: 'party.kick', name: 'Caio' });
    m = await C.c.waitFor((x) => x.t === 'party' && x.party === null);
    check('líder tira alguém do grupo', !!m);
    A.c.send({ t: 'party.leave' });
    m = await B.c.waitFor((x) => x.t === 'party' && x.party === null);
    check('grupo com 1 pessoa acaba', !!m);
    A.c.drain(); C.c.drain();
    A.c.send({ t: 'party.invite', name: 'Caio' });
    await C.c.waitFor((x) => x.t === 'party.invite');
    C.c.send({ t: 'party.decline' });
    m = await A.c.waitFor((x) => x.t === 'info' && /recusou/.test(x.text));
    check('convite recusado: nenhum grupo é criado', m && !A.c.got((x) => x.t === 'party' && x.party));
    // (v0.51) convites: um de cada tipo por vez para a mesma pessoa, "Não perturbe" vale para o de grupo e há um limite
    // de convites seguidos (antes dava para mandar uma rajada de janelas, de qualquer mapa)
    C.c.drain(); B.c.drain();
    C.c.send({ t: 'party.invite', name: 'Bia Luz' });
    await B.c.waitFor((x) => x.t === 'party.invite');
    C.c.send({ t: 'party.invite', name: 'Bia Luz' });
    m = await C.c.waitFor((x) => x.t === 'err');
    await sleep(100);
    check('convidar de novo quem ainda não respondeu: espera a resposta (e nada chega)', m && /ainda não respondeu/.test(m.text) && B.c.msgs.slice(B.c.mark || 0).filter((x) => x.t === 'party.invite').length === 1, m && m.text);
    B.c.send({ t: 'party.decline' });
    await C.c.waitFor((x) => x.t === 'info' && /recusou/.test(x.text));
    r = await cmd(B.token, 'social.dnd', { on: true });
    await sleep(100);
    C.c.drain(); B.c.drain();
    C.c.send({ t: 'party.invite', name: 'Bia Luz' });
    m = await C.c.waitFor((x) => x.t === 'err');
    await sleep(100);
    check('"Não perturbe" vale também para o convite de grupo', m && /Não perturbe/.test(m.text) && !B.c.got((x) => x.t === 'party.invite'), m && m.text);
    await cmd(B.token, 'social.dnd', { on: false });
    await sleep(100);
    {
      let sent = 1, refused = null;   // um convite do Caio já conta (o primeiro desta parte)
      for (let i = 0; i < 16 && !refused; i++) {
        C.c.drain(); B.c.drain();
        C.c.send({ t: 'party.invite', name: 'Bia Luz' });
        const got = await Promise.race([B.c.waitFor((x) => x.t === 'party.invite', 1500), C.c.waitFor((x) => x.t === 'err', 1500)]);
        if (got && got.t === 'party.invite') { sent++; B.c.send({ t: 'party.decline' }); await C.c.waitFor((x) => x.t === 'info' && /recusou/.test(x.text)); }
        else refused = got;
      }
      check('convites seguidos demais (convida, a pessoa recusa, convida de novo...): param no limite', refused && /Muitos convites/.test(refused.text) && sent === 12, sent + ' · ' + (refused && refused.text));
    }

    // ---------------------------------------------------------
    section('Estabelecimentos: lá dentro, só o grupo se vê');
    {
      const casa = T.content().maps.casa_de_cura;
      const cc = T.freeCells('casa_de_cura', 6);
      check('a Casa de Cura é um estabelecimento seguro e só do grupo', casa.private === true && casa.safe === true && T.content().npcs.curandeira.map === 'casa_de_cura');
      await T.teleport(A, 'casa_de_cura', cc[0][0], cc[0][1]);
      await T.teleport(B, 'casa_de_cura', cc[1][0], cc[1][1]);
      await sleep(150);
      check('sem grupo: cada um na sua cópia (um não vê o outro)', !B.c.map.players.length && !A.c.got((x) => x.t === '+'));
      A.c.send({ t: 'channel', n: 2 });
      m = await A.c.waitFor((x) => x.t === 'err');
      check('lá dentro não há troca de canal', m && /canais/.test(m.text));
      A.c.send({ t: 'say', text: 'alguém aqui?' });
      await sleep(150);
      check('a fala de dentro não chega a quem não é do grupo', !B.c.got((x) => x.t === 'say' && x.text === 'alguém aqui?'));
      // formam um grupo: os dois passam para a mesma cópia e se veem
      A.c.drain(); B.c.drain();
      A.c.send({ t: 'party.invite', name: 'Bia Luz' });
      await B.c.waitFor((x) => x.t === 'party.invite');
      B.c.send({ t: 'party.accept' });
      m = await B.c.waitFor((x) => x.t === 'map' && x.map.id === 'casa_de_cura' && x.players.length === 1);
      check('em grupo: os dois passam para a mesma cópia e se veem', !!m && m.players[0].name === 'Ana');
      await T.teleport(C, 'casa_de_cura', cc[2][0], cc[2][1]);
      check('quem é de fora do grupo continua sem ver os dois', !C.c.map.players.length);
      // quem sai do grupo volta para uma cópia só sua
      A.c.drain(); B.c.drain();
      B.c.send({ t: 'party.leave' });
      m = await B.c.waitFor((x) => x.t === 'map' && x.map.id === 'casa_de_cura');
      check('saiu do grupo: volta para uma cópia só sua', !!m && !m.players.length);
      // a Curandeira atende lá dentro
      await T.goToNpc(A, 'curandeira');
      let rr = await cmd(A.token, 'npc.talk', { npc: 'curandeira' });
      check('a Curandeira atende dentro da Casa de Cura', rr.status === 200 && !!rr.json.dialog);
      await cmd(A.token, 'npc.leave');
      // pela porta, de volta à vila (na frente do casarão)
      const door = casa.portals.find((pt) => pt.to === 'vila');
      A.c.drain();
      A.c.send({ t: 'go', x: door.x + 1, y: door.y });
      m = await A.c.waitFor((x) => x.t === 'map' && x.map.id === 'vila', 8000);
      check('a porta leva de volta à vila, na frente do casarão', !!m && Math.abs(m.me.x - door.tx) <= 1 && Math.abs(m.me.y - door.ty) <= 1);
    }

    // ---------------------------------------------------------
    section('Viagem rápida (lugares já visitados)');
    {
      T.grant('ana', (p) => { p.crystals = 20; delete (p.maps || {}).pantano; });
      await T.teleport(A, 'bosque', T.content().maps.bosque.spawn[0], T.content().maps.bosque.spawn[1]);
      await T.teleport(A, 'vila', T.content().maps.vila.spawn[0], T.content().maps.vila.spawn[1]);
      let rr = await cmd(A.token, 'world.places');
      check('lista os lugares visitados (sem a vila e sem os estabelecimentos)', rr.status === 200 && rr.json.places.some((x) => x.id === 'bosque') && !rr.json.places.some((x) => x.id === 'vila' || T.content().maps[x.id].private) && rr.json.price === 5);
      rr = await cmd(A.token, 'world.travel', { map: 'pantano' });
      check('lugar que ainda não conhece: recusado', rr.status === 409 && /conhece/.test(rr.json.error));
      rr = await cmd(A.token, 'world.travel', { map: 'casa_de_cura' });
      check('estabelecimento: só pela porta', rr.status === 409);
      rr = await cmd(A.token, 'world.travel', { map: '__proto__' });
      check('lugar inválido: recusado', rr.status === 404);
      A.c.drain();
      rr = await cmd(A.token, 'world.travel', { map: 'bosque' });
      m = await A.c.waitFor((x) => x.t === 'map' && x.map.id === 'bosque');
      const bs = T.content().maps.bosque.spawn;
      check('viaja na hora para a chegada do lugar e cobra 5 cristais', rr.status === 200 && !!m && m.me.x === bs[0] && m.me.y === bs[1] && rr.json.state.crystals === 15);
      rr = await cmd(A.token, 'world.travel', { map: 'bosque' });
      check('para onde já está: recusado', rr.status === 409);
    }

    // ---------------------------------------------------------
    section('Trava das trocas (v0.46): a marca de docilizado nas contas de antes');
    {
      // conta salva antes da v0.46: o bestiário diz quantos de cada raça e elemento o jogador docilizou; a marca vai
      // para os de nível mais baixo de cada um (o que veio de troca, de nível mais alto, fica sem); os iniciais, nunca
      const Z = await T.newPlayer('zeca_mig', 'Zeca');
      grant('zeca_mig', (p) => {
        const base = p.monsters[p.team[0]];
        const mk = (id, family, element, level) => { const m = JSON.parse(JSON.stringify(base)); delete m.starter; Object.assign(m, { id, family, element, level, xp: 0 }); delete m.caught; p.monsters[id] = m; p.reserve.push(id); };
        mk('mMigA', 'canine', 'fire', 10); mk('mMigB', 'canine', 'fire', 30); mk('mMigC', 'bird', 'water', 20);
        for (const id of Object.keys(p.monsters)) delete p.monsters[id].caught;
        p.dex = { canine: { seen: { fire: 1 }, tamed: { fire: 1 }, look: null } };
        p.v = 4;
      });
      const zs = await T.state(Z);
      check('migração: de cada raça e elemento, só quantos o bestiário diz que docilizou, dos de nível mais baixo', zs.monsters.mMigA.caught === true && !zs.monsters.mMigB.caught && !zs.monsters.mMigC.caught);
      check('... os iniciais nunca contam (e a conta fica na versão de agora)', Object.values(zs.monsters).filter((m) => m.starter).every((m) => !m.caught) && zs.v === 5 && T.G.tradeLevelMax(zs) === 14);
    }

    // ---------------------------------------------------------
    section('Troca entre jogadores (conferida no servidor)');
    const vila = T.content().maps.vila;
    const cells = T.freeCells('vila', 400);
    await T.teleport(A, 'vila', cells[0][0], cells[0][1]);
    const far = cells.find(([x, y]) => Math.max(Math.abs(x - cells[0][0]), Math.abs(y - cells[0][1])) > 6);
    await T.teleport(B, 'vila', far[0], far[1]);
    const bEnt = () => B.c.me;
    A.c.drain();
    A.c.send({ t: 'trade.request', id: bEnt() });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('trocar de longe: recusado', m && /perto/.test(m.text));
    await T.teleport(B, 'vila', cells[1][0], cells[1][1]);
    // A precisa de 2 monstros para oferecer 1
    const extra = JSON.parse(JSON.stringify((await T.state(A)).monsters[A.mon]));
    extra.id = 'mExtraTroca1'; extra.name = 'Trocado';
    grant('ana', (p) => { p.monsters[extra.id] = extra; p.reserve.push(extra.id); p.gold = 500; p.items.scale = 4; });
    grant('bia', (p) => { p.gold = 50; p.items.tonic = 3; p.potions.serene = 2; });
    A.c.drain(); B.c.drain();
    A.c.send({ t: 'trade.request', id: bEnt() });
    m = await B.c.waitFor((x) => x.t === 'trade.request');
    check('pedido de troca chega', m && m.from === 'Ana');
    B.c.send({ t: 'trade.accept' });
    m = await A.c.waitFor((x) => x.t === 'trade' && x.trade);
    check('janela de troca aberta para os dois', m && m.trade.them.name === 'Bia Luz');
    A.c.send({ t: 'trade.offer', gold: 99999 });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('oferecer ouro que não tem: recusado', m && /ouro/.test(m.text));
    A.c.send({ t: 'trade.offer', monsters: [B.mon] });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('oferecer monstro de outra conta: recusado', !!m);
    A.c.send({ t: 'trade.offer', monsters: Object.keys((await T.state(A)).monsters) });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('oferecer todos os monstros: recusado', m && /pelo menos 1/.test(m.text));
    A.c.send({ t: 'trade.offer', items: { carta_do_guia: 1 } });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('item de história não pode ser trocado', !!m);
    // trava das trocas (v0.46): ninguém entrega nem recebe monstro 5 ou mais níveis acima do seu maior monstro
    // docilizado com poção (m.caught); a Ana e a Bia ainda não docilizaram nenhum (o Trocado é do nível 100)
    grant('ana', (p) => { for (const id of Object.keys(p.monsters)) delete p.monsters[id].caught; });
    grant('bia', (p) => { for (const id of Object.keys(p.monsters)) delete p.monsters[id].caught; });
    A.c.send({ t: 'trade.offer', monsters: [extra.id] });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('trava das trocas: quem entrega não troca monstro 5+ níveis acima do seu maior docilizado com poção', m && /não pode ser entregue/.test(m.text) && /até o nível 4,/.test(m.text), m && m.text);
    grant('ana', (p) => { p.monsters[extra.id].caught = true; });
    await sleep(50);
    A.c.send({ t: 'trade.offer', monsters: [extra.id] });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('... nem quem recebe (a Bia só recebe até o nível 4)', m && /acima do que Bia Luz pode receber: até o nível 4 /.test(m.text), m && m.text);
    // a Bia docilizou um do nível 96: agora recebe até o 100
    grant('bia', (p) => { const b = JSON.parse(JSON.stringify(p.monsters[p.team[0]])); b.id = 'mBiaDocil'; b.name = 'Docilizado'; b.level = 96; b.caught = true; p.monsters[b.id] = b; p.reserve.push(b.id); });
    await sleep(50);
    A.c.send({ t: 'trade.offer', monsters: [extra.id], gold: 120, items: { scale: 2 } });
    m = await B.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.them.offer.gold === 120);
    check('o outro vê a oferta (monstro completo para conferir)', m && m.trade.them.offer.monsters.length === 1 && m.trade.them.offer.monsters[0].name === 'Trocado' && m.trade.them.offer.items.scale.qty === 2);
    B.c.send({ t: 'trade.offer', items: { tonic: 2 }, potions: { serene: 1 } });
    await A.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.them.offer.items.tonic);
    A.c.send({ t: 'trade.confirm' });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('confirmar antes dos dois marcarem "pronto": recusado', m && /pronto/.test(m.text));
    A.c.send({ t: 'trade.ready' });
    B.c.send({ t: 'trade.ready' });
    m = await A.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.phase === 'confirm');
    check('os dois prontos: fase de confirmação', !!m);
    B.c.send({ t: 'trade.offer', items: { tonic: 3 }, potions: { serene: 1 } });
    m = await A.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.them.offer.items.tonic && x.trade.them.offer.items.tonic.qty === 3);
    check('mudou a oferta: "pronto" dos dois volta a falso', m && m.trade.phase === 'offer' && !m.trade.you.ready);
    A.c.send({ t: 'trade.ready' }); B.c.send({ t: 'trade.ready' });
    await A.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.phase === 'confirm');
    // antes de confirmar, A gasta o ouro em outra coisa: a troca confere tudo de novo
    grant('ana', (p) => { p.gold = 100; });
    A.c.send({ t: 'trade.confirm' }); B.c.send({ t: 'trade.confirm' });
    m = await A.c.waitFor((x) => x.t === 'trade' && x.trade === null);
    check('ouro sumiu antes de confirmar: troca cancelada (nada muda)', m && /ouro/.test(m.why || ''), JSON.stringify(m));
    st = await T.state(A);
    check('nada foi trocado', st.monsters[extra.id] && st.gold === 100);
    grant('ana', (p) => { p.gold = 500; });
    const a0 = await T.state(A), b0 = await T.state(B);
    A.c.drain(); B.c.drain();
    A.c.send({ t: 'trade.request', id: bEnt() });
    await B.c.waitFor((x) => x.t === 'trade.request');
    B.c.send({ t: 'trade.accept' });
    await A.c.waitFor((x) => x.t === 'trade' && x.trade);
    A.c.send({ t: 'trade.offer', monsters: [extra.id], gold: 120, items: { scale: 2 } });
    B.c.send({ t: 'trade.offer', items: { tonic: 3 }, potions: { serene: 1 } });
    await A.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.them.offer.items.tonic);
    await B.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.them.offer.gold === 120);
    A.c.send({ t: 'trade.ready' }); B.c.send({ t: 'trade.ready' });
    await A.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.phase === 'confirm');
    A.c.send({ t: 'trade.confirm' }); B.c.send({ t: 'trade.confirm' });
    const doneA = await A.c.waitFor((x) => x.t === 'trade.done');
    const doneB = await B.c.waitFor((x) => x.t === 'trade.done');
    check('troca feita (os dois recebem o estado novo)', doneA && doneB);
    const sa = await T.state(A), sbb = await T.state(B);
    check('monstro mudou de dono', !sa.monsters[extra.id] && Object.values(sbb.monsters).some((x) => x.name === 'Trocado'));
    check('quem recebe fica sem a marca de docilizado (não foi ele que docilizou)', Object.values(sbb.monsters).some((x) => x.name === 'Trocado' && !x.caught) && sbb.monsters.mBiaDocil.caught === true);
    check('ouro, itens e poções trocados', sa.gold === 380 && sbb.gold === 170 && sa.items.scale === 2 && sbb.items.scale === 2
      && sa.items.tonic === (a0.items.tonic || 0) + 3 && !sbb.items.tonic && sa.potions.serene === a0.potions.serene + 1 && sbb.potions.serene === b0.potions.serene - 1);
    check('monstro de nível alto recebido em troca não dá conquista de nível', sbb.stats.maxLevel < 100);
    check('monstro recebido entra no bestiário de quem recebeu', Object.values(sbb.dex).some((e) => Object.keys(e.seen).length));
    check('troca registrada no banco', db.raw.prepare('SELECT COUNT(*) AS n FROM trades').get().n === 1);
    // (v0.51) o monstro oferecido não pode mudar depois que o outro conferiu (pintar, renomear, Laboratório)
    {
      const sx = await T.state(A);
      const X = sx.reserve.find((id) => sx.monsters[id]) || sx.team.find((id) => id !== A.mon);
      // a Ana entregou o único monstro docilizado por ela: este passa a ser (a trava das trocas deixa entregar)
      grant('ana', (p) => { p.monsters[X].caught = true; });
      await sleep(50);
      A.c.drain(); B.c.drain();
      A.c.send({ t: 'trade.request', id: bEnt() });
      await B.c.waitFor((x) => x.t === 'trade.request');
      B.c.send({ t: 'trade.accept' });
      await A.c.waitFor((x) => x.t === 'trade' && x.trade);
      A.c.send({ t: 'trade.offer', monsters: [X] });
      const offered = await B.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.them.offer.monsters.length === 1);
      check('(a Ana oferece um monstro)', !!offered, JSON.stringify(A.c.msgs.slice(-3)));
      A.c.send({ t: 'trade.ready' }); B.c.send({ t: 'trade.ready' });
      await A.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.phase === 'confirm');
      B.c.send({ t: 'trade.confirm' });
      await A.c.waitFor((x) => x.t === 'trade' && x.trade && x.trade.them.confirm);
      r = await cmd(A.token, 'monster.rename', { id: X, name: 'Mudado' });
      check('(o dono renomeia o monstro oferecido depois da confirmação do outro)', r.status === 200);
      B.c.drain();
      A.c.send({ t: 'trade.confirm' });
      m = await B.c.waitFor((x) => x.t === 'info' && /mudou depois da conferência/.test(x.text));
      await sleep(100);
      const tv = [...B.c.msgs].reverse().find((x) => x.t === 'trade' && x.trade);
      const stX = await T.state(A);
      check('monstro mudado depois da conferência: a troca não acontece e os dois conferem de novo', !!m && tv && tv.trade.phase === 'offer' && !tv.trade.you.ready && !tv.trade.them.confirm
        && tv.trade.them.offer.monsters[0].name === 'Mudado' && !B.c.got((x) => x.t === 'trade.done') && !!stX.monsters[X],
        JSON.stringify({ info: m && m.text, phase: tv && tv.trade.phase, ready: tv && tv.trade.you.ready, conf: tv && tv.trade.them.confirm, nome: tv && tv.trade.them.offer.monsters[0] && tv.trade.them.offer.monsters[0].name, feita: B.c.got((x) => x.t === 'trade.done'), comA: !!stX.monsters[X], X }));
      A.c.send({ t: 'trade.cancel' });
      await A.c.waitFor((x) => x.t === 'trade' && x.trade === null);
    }
    // troca cancelada ao mudar de mapa
    A.c.drain(); B.c.drain();
    A.c.send({ t: 'trade.request', id: bEnt() });
    await B.c.waitFor((x) => x.t === 'trade.request');
    B.c.send({ t: 'trade.accept' });
    await A.c.waitFor((x) => x.t === 'trade' && x.trade);
    await T.teleport(B, 'bosque', bosque.spawn[0], bosque.spawn[1]);
    m = await A.c.waitFor((x) => x.t === 'trade' && x.trade === null);
    check('alguém mudou de mapa: troca cancelada', !!m);

    // ---------------------------------------------------------
    section('Duelo: convite no mapa, placar e anúncio');
    // Bia longe da Ana: o convite de duelo vale para qualquer jogador do mesmo mapa
    await T.teleport(B, 'vila', far[0], far[1]);
    // a Ana está no nível 100: forte demais para a Bia (cada lado enfrenta até 10 níveis acima do seu mais fraco)
    A.c.drain(); B.c.drain();
    A.c.send({ t: 'duel.invite', id: bEnt() });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('teto das lutas: equipe forte demais para a do outro, duelo recusado', m && /forte demais/.test(m.text), m && m.text);
    await sleep(100);
    B.c.send({ t: 'duel.invite', id: A.c.me });
    m = await B.c.waitFor((x) => x.t === 'err');
    check('... nos dois sentidos (a equipe do outro é forte demais para a sua)', m && /A equipe de Ana é forte demais/.test(m.text), m && m.text);
    check('... e o convite nem chega', !A.c.got((x) => x.t === 'duel.invite') && !B.c.got((x) => x.t === 'duel.invite'));
    // equipes a até 10 níveis uma da outra
    grant('ana', (p) => { for (const id of p.team) p.monsters[id].level = 20; p.monsters[A.mon].hpFrac = 0.4; });
    grant('bia', (p) => { for (const id of p.team) p.monsters[id].level = 12; });
    const before = { a: await T.state(A), b: await T.state(B) };
    A.c.drain(); B.c.drain(); C.c.drain();
    A.c.send({ t: 'duel.invite', id: bEnt() });
    m = await B.c.waitFor((x) => x.t === 'duel.invite');
    check('desafio chega a qualquer jogador do mapa (mesmo longe)', m && m.from === 'Ana');
    check('o convite mostra o placar entre os dois (ainda zerado)', m && m.record && m.record.w === 0 && m.record.l === 0 && m.record.d === 0, JSON.stringify(m && m.record));
    B.c.send({ t: 'duel.accept' });
    const da = await A.c.waitFor((x) => x.t === 'duel');
    const db2 = await B.c.waitFor((x) => x.t === 'duel');
    check('duelo simulado no servidor para os dois (mesma luta)', da && db2 && da.battle.id === db2.battle.id && da.side === 0 && db2.side === 1);
    const bd = CL.replay(da.battle.setup);
    check('o aparelho reproduz o duelo igual ao servidor', CL.battleChecksum(bd) === da.result.checksum && bd.winner === da.result.winner);
    const after = { a: await T.state(A), b: await T.state(B) };
    const sameMons = (x, y) => Object.keys(x.monsters).every((id) => y.monsters[id] && ['hpFrac', 'ko', 'xp', 'level'].every((k) => y.monsters[id][k] === x.monsters[id][k]));
    check('duelo usa vida cheia e não mexe na vida dos monstros', da.battle.setup.teamA.every((x) => x.hpFrac === 1) && after.a.monsters[A.mon].hpFrac === 0.4 && sameMons(before.a, after.a) && sameMons(before.b, after.b));
    check('duelo não dá XP nem prêmio', ['gold', 'crystals', 'dna'].every((k) => after.a[k] === before.a[k] && after.b[k] === before.b[k]) && after.a.stats.wins === before.a.stats.wins && after.b.stats.wins === before.b.stats.wins);
    check('duelos contam na estatística', after.a.stats.duels === 1 && after.b.stats.duels === 1);
    const aWon = da.result.winner === 0;
    check('placar entre os dois na mensagem do duelo (cada um do seu lado)', da.record && db2.record && da.record.w === (aWon ? 1 : 0) && da.record.l === (aWon ? 0 : 1) && db2.record.w === da.record.l && db2.record.l === da.record.w, JSON.stringify([da.record, db2.record]));
    const [wn, ln] = aWon ? ['Ana', 'Bia Luz'] : ['Bia Luz', 'Ana'];
    m = await C.c.waitFor((x) => x.t === 'news');
    check('a vitória aparece no chat de todo mundo (até de quem não duelou)', m && m.text.startsWith(wn + ' venceu ' + ln + ' num duelo') && /1 a 0/.test(m.text), m && m.text);
    check('... e no dos dois', !!(await A.c.waitFor((x) => x.t === 'news')) && !!(await B.c.waitFor((x) => x.t === 'news')));
    check('o placar fica no banco (fora do progresso que vai ao aparelho)', T.db.duelRecord(A.id, B.id).w === da.record.w && T.db.duelRecord(B.id, A.id).w === db2.record.w && !JSON.stringify(after.a).includes('duelRec'));
    r = await cmd(A.token, 'char.profile', { name: 'Bia Luz' });
    check('o perfil mostra o placar de quem olha contra o outro', r.status === 200 && r.json.profile.duel && r.json.profile.duel.w === da.record.w && r.json.profile.duel.l === da.record.l);
    r = await cmd(C.token, 'char.profile', { name: 'Ana' });
    check('... quem nunca duelou vê zero', r.status === 200 && r.json.profile.duel.w === 0 && r.json.profile.duel.l === 0);
    r = await cmd(A.token, 'char.profile', { name: 'Ana' });
    check('... e no próprio perfil não há placar', r.status === 200 && r.json.profile.duel === null);
    B.c.send({ t: 'duel.accept' });
    m = await B.c.waitFor((x) => x.t === 'err');
    check('aceitar desafio que não existe: aviso', !!m);
    // a volta: quem recebe vê o placar do seu lado, e o placar soma
    await sleep(100);
    A.c.drain(); B.c.drain();
    B.c.send({ t: 'duel.invite', id: A.c.me });
    m = await A.c.waitFor((x) => x.t === 'duel.invite');
    check('desafio de volta: o placar vem do lado de quem recebe', m && m.from === 'Bia Luz' && m.record.w === da.record.w && m.record.l === da.record.l);
    A.c.send({ t: 'duel.accept' });
    const d2 = await A.c.waitFor((x) => x.t === 'duel');
    check('o placar soma os duelos', d2 && d2.side === 1 && d2.record.w + d2.record.l === 2 && T.db.duelRecord(A.id, B.id).w === d2.record.w);
    await A.c.waitFor((x) => x.t === 'news');

    // ---------------------------------------------------------
    section('Não perturbe: sem convites de duelo nem sussurros');
    r = await cmd(B.token, 'social.dnd', { on: 'sim' });
    check('opção inválida: recusada', r.status === 400);
    r = await cmd(B.token, 'social.dnd', { on: true });
    check('ligar "Não perturbe" (fica na conta)', r.status === 200 && r.json.dnd === true && r.json.state.dnd === true);
    await sleep(100);
    A.c.drain(); B.c.drain();
    A.c.send({ t: 'duel.invite', id: bEnt() });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('com "Não perturbe", o convite de duelo é recusado', m && /Não perturbe/.test(m.text), m && m.text);
    A.c.send({ t: 'whisper', to: 'Bia Luz', text: 'oi' });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('... e o sussurro também', m && /Não perturbe/.test(m.text), m && m.text);
    await sleep(150);
    check('... e nada chega para quem está em "Não perturbe"', !B.c.got((x) => x.t === 'duel.invite' || x.t === 'whisper'));
    await T.online(B);   // entrou de novo (outro aparelho): continua valendo
    A.c.drain();
    A.c.send({ t: 'whisper', to: 'Bia Luz', text: 'oi de novo' });
    m = await A.c.waitFor((x) => x.t === 'err');
    check('"Não perturbe" continua depois de entrar de novo', m && /Não perturbe/.test(m.text));
    r = await cmd(B.token, 'social.dnd', { on: false });
    check('desligar "Não perturbe"', r.status === 200 && r.json.dnd === false);
    // quem bloqueou um dos dois não vê a notícia do duelo
    await cmd(C.token, 'block.add', { name: 'Ana' });
    await sleep(100);
    A.c.drain(); B.c.drain(); C.c.drain();
    A.c.send({ t: 'duel.invite', id: bEnt() });
    m = await B.c.waitFor((x) => x.t === 'duel.invite');
    check('sem "Não perturbe", o convite volta a chegar', !!m);
    B.c.send({ t: 'duel.accept' });
    await A.c.waitFor((x) => x.t === 'duel');
    m = await B.c.waitFor((x) => x.t === 'news');
    await sleep(150);
    check('quem bloqueou um dos dois não recebe a notícia do duelo', !!m && !C.c.got((x) => x.t === 'news'));
    await cmd(C.token, 'block.remove', { name: 'Ana' });

    // ---------------------------------------------------------
    section('Teto das lutas: até 10 níveis acima do monstro mais fraco');
    // Caio com a equipe inicial (nível 5): no Santuário os monstros têm nível 44 ou mais
    const sant = T.content().maps.santuario;
    await T.teleport(C, 'santuario', sant.spawn[0], sant.spawn[1]);
    await sleep(100);
    const nearestWild = (pl) => {
      const pos = T.world.presence(pl.id);
      return [...T.world._debug.channels.get(pos.map).find((i) => i.n === pos.channel).monsters.values()]
        .filter((x) => x.state !== 'fight').sort((a, b) => Math.hypot(a.x - pos.x, a.y - pos.y) - Math.hypot(b.x - pos.x, b.y - pos.y))[0];
    };
    const wild = nearestWild(C);
    check('no Santuário, todo monstro está mais de 10 níveis acima da equipe inicial', wild && wild.mon.level > 5 + T.G.LEVEL_CAP, wild && wild.mon.level);
    C.c.drain();
    C.c.send({ t: 'engage', id: wild.id });
    m = await C.c.waitFor((x) => x.t === 'enc' || x.t === 'err', 20000);
    check('monstro forte demais para todos da equipe: o encontro é recusado', m && m.t === 'err' && /forte demais/.test(m.text), m && (m.text || m.t));
    check('... e nada muda no progresso', !(await T.state(C)).encounter);
    // um monstro fraco junto de dois fortes: os fortes lutam, o fraco não entra
    grant('caio', (p) => { p.team.forEach((id, i) => { const mm = p.monsters[id]; mm.level = i === 0 ? 5 : 45; mm.hpFrac = 1; mm.ko = false; }); p.encounter = null; });
    const cTeam = (await T.state(C)).team.slice();
    await sleep(100);
    r = await T.fightNearest(C, cTeam);
    check('com o fraco junto, a luta é recusada (o servidor confere quem luta)', r && r.status === 409 && /Forte demais/.test(r.json.error), r && JSON.stringify(r.json));
    const enc = (await T.state(C)).encounter;
    r = await cmd(C.token, 'battle.start', { encounterId: enc.id, monsterIds: cTeam.slice(1) });
    check('... sem o fraco, a luta começa', r.status === 200 && r.json.battle.setup.teamA.length === 2);
    if (r.status === 200 && r.json.result.canDocilize) await cmd(C.token, 'battle.release', { battleId: r.json.battle.id });

    // ---------------------------------------------------------
    section('Tutorial: dicas vistas ficam na conta');
    const tipsOf = async (pl) => (await T.state(pl)).tips || {};
    check('conta nova começa sem dicas vistas', Object.keys(await tipsOf(C)).length === 0);
    r = await cmd(C.token, 'tips.seen', { id: 'mundo' });
    check('marcar uma dica como vista', r.status === 200 && r.json.state.tips.mundo === 1);
    const badTips = [];
    for (const bad of ['__proto__', 'constructor', 'naoexiste', 7, null]) badTips.push((await cmd(C.token, 'tips.seen', { id: bad })).status);
    check('dica que não existe: recusada', badTips.every((st) => st === 400), badTips.join(','));
    r = await cmd(C.token, 'tips.seen', { all: true });
    check('"Pular dicas" marca todas', r.status === 200 && T.G.TIP_IDS.every((id) => r.json.state.tips[id] === 1));
    r = await cmd(C.token, 'tips.reset');
    check('"Rever as dicas" zera a lista', r.status === 200 && Object.keys(r.json.state.tips).length === 0);
    // conta de antes das dicas: quem já jogava não vê as do começo, só as dos sistemas novos
    grant('caio', (p) => { delete p.tips; p.stats.battles = 25; });
    const meTips = (await T.req('GET', '/api/me', undefined, C.token)).json.state.tips || {};
    check('conta antiga: dicas do começo já vistas (também em /api/me)', meTips.mundo === 1 && meTips.luta === 1 && meTips.cura === 1 && !meTips.dna && !meTips.mercado, JSON.stringify(meTips));

    // ---------------------------------------------------------
    section('Tutorial de todas as mecânicas: etapas "faça X" (v0.44)');
    {
      const D = await T.newPlayer('dani', 'Dani');
      await T.online(D);
      const q = async (id) => (await cmd(D.token, 'quests.log')).json.quests.find((x) => x.id === id) || null;
      const stepOf = async (id) => { const x = await q(id); return x ? (x.done ? 'feita' : x.step) : null; };
      const talkTo = async (id) => { await T.goToNpc(D, id); return cmd(D.token, 'npc.talk', { npc: id }); };
      grant('dani', (p) => { p.quests.primeiros_passos = { step: 1, n: 0, started: Date.now() }; p.gold = 500; });
      // comprar no Empório: longe do Kenji, recusado e nada conta
      r = await cmd(D.token, 'shop.buy', { potion: 'docile', qty: 1 });
      check('Primeiros passos: comprar longe do Empório é recusado e a etapa não anda', r.status !== 200 && (await stepOf('primeiros_passos')) === 1);
      const pp = await q('primeiros_passos');
      check('... a seta da etapa leva ao Empório (o Kenji ou o portal do caminho)', !!(pp && pp.guide && !pp.guide.here), JSON.stringify(pp && pp.guide));
      await T.goToNpc(D, 'vendedor');
      r = await cmd(D.token, 'shop.buy', { potion: 'docile', qty: 1 });
      check('comprar no Empório cumpre a etapa (o servidor conta o comando que deu certo)', r.status === 200 && (await stepOf('primeiros_passos')) === 2 && (r.json.notes || []).some((n) => /Vença 2/.test(n)), JSON.stringify(r.json.notes));
      // a lição do Laboratório
      grant('dani', (p) => { p.quests.primeiros_passos.step = 4; p.dna = 0; });
      r = await talkTo('cientista');
      let st = await T.state(D);
      check('a Cientista Nadia começa a lição e dá o DNA da primeira troca', r.status === 200 && (await stepOf('lab_tutorial')) === 0 && st.dna === 80, 'dna ' + st.dna);
      r = await talkTo('cientista');
      st = await T.state(D);
      check('... falar de novo não dá o DNA outra vez', r.status === 200 && st.dna === 80, 'dna ' + st.dna);
      const mon = st.monsters[st.team[0]];
      r = await cmd(D.token, 'shop.buy', { potion: 'docile', qty: 1 });
      check('ação que não é a da etapa não conta', (await stepOf('lab_tutorial')) === 0);
      const pool = T.G.FAMILIES[mon.family].parts.head[mon.parts.head].pool;
      r = await cmd(D.token, 'lab.skill', { id: mon.id, slot: 'head', ability: pool.find((a) => a !== mon.abilities.special1) });
      check('trocar a habilidade de uma parte cumpre a 1ª etapa', r.status === 200 && (await stepOf('lab_tutorial')) === 1, JSON.stringify(r.json.error || r.json.notes));
      r = await cmd(D.token, 'lab.part', { id: mon.id, slot: 'head' });
      check('subir uma parte para 2 estrelas cumpre a 2ª', r.status === 200 && (await stepOf('lab_tutorial')) === 2, JSON.stringify(r.json.error || r.json.notes));
      await T.goToNpc(D, 'vendedor');
      r = await cmd(D.token, 'trait.lock', { id: mon.id, slot: 'n', lock: true });
      check('trancar um traço (em qualquer lugar) cumpre a 3ª', r.status === 200 && (await stepOf('lab_tutorial')) === 3);
      r = await talkTo('cientista');
      check('contar à Nadia termina a lição e os Primeiros passos seguem para o Guia', r.status === 200 && (await stepOf('lab_tutorial')) === 'feita' && (await stepOf('primeiros_passos')) === 5, (await stepOf('lab_tutorial')) + ' / ' + (await stepOf('primeiros_passos')));
      // contas salvas antes da v0.44: as etapas antigas no lugar novo
      grant('dani', (p) => { p.v = 3; p.quests.primeiros_passos = { step: 3, n: 0, started: 1 }; p.quests.cap2_rio = { step: 2, n: 0, started: 1 }; });
      st = await T.state(D);
      check('conta antiga: "fale com o Guia" continua sendo a etapa (5) e a Kira do capítulo 2 também (3)', st.quests.primeiros_passos.step === 5 && st.quests.cap2_rio.step === 3, st.quests.primeiros_passos.step + ' / ' + st.quests.cap2_rio.step);
      grant('dani', (p) => { p.v = 3; p.quests.cap2_rio = { step: 1, n: 0, started: 1 }; });
      st = await T.state(D);
      check('conta antiga no "docilize um peixe" fica nele (2); o barco ainda vem antes da Dama', st.quests.cap2_rio.step === 2 && T.content().quests.cap2_rio.steps[5].goal.quest === 'oficina_barco');
      // toda ação que uma etapa pode pedir é um comando de verdade
      const { QUEST_ACTS } = require('../server/story');
      const unknown = [];
      for (const act of Object.keys(QUEST_ACTS)) { const rr = await cmd(D.token, act, {}); if (rr.status === 404 && /^Comando desconhecido/.test(rr.json && rr.json.error)) unknown.push(act); }
      check('toda ação das etapas "faça X" é um comando do servidor', unknown.length === 0, unknown.join(', '));
      D.c.ws.close();
    }

    // ---------------------------------------------------------
    section('A equipe em fila atrás do treinador (v0.46)');
    {
      // a Ana e a Bia no mesmo mapa: cada uma vê a fila da outra (só a aparência, sem atributos e sem os nocauteados)
      const vl = T.content().maps.vila;
      grant('ana', (p) => { delete p.hideTeam; for (const id of p.team) { p.monsters[id].ko = false; p.monsters[id].hpFrac = 1; } });
      await T.teleport(A, 'vila', vl.spawn[0], vl.spawn[1]);
      B.c.drain();
      await T.teleport(B, 'vila', vl.spawn[0], vl.spawn[1]);
      const mapB = B.c.msgs.slice().reverse().find((x) => x.t === 'map' && x.map.id === 'vila');
      const anaSeen = mapB && mapB.players.find((x) => x.name === 'Ana');
      const stA = await T.state(A);
      const teamA = stA.team.map((id) => stA.monsters[id]).filter((x) => !x.ko);
      check('quem entra no mapa vê a fila dos outros: a aparência dos monstros da equipe, na ordem, sem atributos', anaSeen && Array.isArray(anaSeen.fo) && anaSeen.fo.length === Math.min(3, teamA.length)
        && anaSeen.fo.every((f, i) => f.family === teamA[i].family && f.element === teamA[i].element && !f.baseStats && !f.abilities && !f.id && !f.level), JSON.stringify(anaSeen && anaSeen.fo && anaSeen.fo.length));
      const mapA = A.c.msgs.slice().reverse().find((x) => x.t === 'map' && x.map.id === 'vila');
      check('... e a própria fila vem no "eu" do mapa', mapA && Array.isArray(mapA.me.fo) && mapA.me.fo.length === anaSeen.fo.length);
      // nocauteado que continua na equipe sai da fila (e a cura o traz de volta): depois de um comando que muda o progresso
      grant('ana', (p) => { p.monsters[p.team[0]].ko = true; p.monsters[p.team[0]].hpFrac = 0; });
      A.c.drain(); B.c.drain();
      r = await cmd(A.token, 'monster.rename', { id: stA.team[0], name: stA.monsters[stA.team[0]].name });
      m = await B.c.waitFor((x) => x.t === 'fo' && x.id === A.c.me, 3000);
      check('monstro nocauteado na equipe sai da fila (todos recebem a fila nova)', r.status === 200 && m && m.fo.length === anaSeen.fo.length - 1 && m.fo[0].family === teamA[1].family, JSON.stringify(r.json.error || (m && m.fo.length)));
      // "Ocultar meus monstros para outros jogadores": a Bia deixa de ver; a Ana continua vendo os dela
      A.c.drain(); B.c.drain();
      r = await cmd(A.token, 'social.hideTeam', { on: true });
      const toB = await B.c.waitFor((x) => x.t === 'fo' && x.id === A.c.me, 3000);
      const toA = await A.c.waitFor((x) => x.t === 'fo' && x.id === A.c.me, 3000);
      check('ocultar meus monstros: os outros recebem a fila vazia e o dono continua com a dele', r.status === 200 && r.json.hideTeam === true && toB && toB.fo.length === 0 && toA && toA.fo.length === anaSeen.fo.length - 1);
      r = await cmd(A.token, 'social.hideTeam', { on: 'sim' });
      check('a opção só aceita sim ou não', r.status === 400);
      B.c.drain();
      await T.teleport(B, 'vila', vl.spawn[0], vl.spawn[1]);
      const mapB2 = B.c.msgs.slice().reverse().find((x) => x.t === 'map' && x.map.id === 'vila');
      const anaSeen2 = mapB2 && mapB2.players.find((x) => x.name === 'Ana');
      check('... e quem entra depois também não recebe', anaSeen2 && !anaSeen2.fo);
      await cmd(A.token, 'social.hideTeam', { on: false });
      grant('ana', (p) => { p.monsters[p.team[0]].ko = false; p.monsters[p.team[0]].hpFrac = 1; });
    }

    // ---------------------------------------------------------
    section('A conta de teste do administrador: liberar tudo (v0.47.1)');
    {
      // pedido do dono do jogo: "torne a conta Samu admin, liberando todos os recursos do jogo, um monstro perfeito de
      // cada raça level 90 e todos os itens do jogo" (mod.unlockAll: só administrador, só na própria conta)
      const G = T.G, CT = T.content();
      const S = await T.newPlayer('dono', 'Samu');
      r = await cmd(S.token, 'mod.unlockAll', { confirm: true });
      check('jogador comum não tem o "liberar tudo" (comando desconhecido)', r.status === 404);
      db.setRole(S.id, 'mod');
      r = await cmd(S.token, 'mod.unlockAll', { confirm: true });
      check('... nem moderador: só administrador', r.status === 404);
      db.setRole(S.id, 'admin');
      r = await cmd(S.token, 'mod.unlockAll', {});
      check('sem confirmar, nada acontece', r.status === 400);
      const before = await T.state(S);
      const bosque = CT.maps.bosque, lockedIdx = bosque.portals.findIndex((pt) => pt.requires);
      const visBefore = T.game.visibility({ id: S.id }, bosque, null);
      r = await cmd(S.token, 'mod.unlockAll', { confirm: true });
      const st = r.json && r.json.state;
      check('o administrador libera tudo na própria conta (com o resumo do que veio)', r.status === 200 && st && Array.isArray(r.json.notes) && r.json.notes.length >= 6, JSON.stringify(r.json && r.json.error));
      check('ouro, cristais e DNA no mínimo em 1.000.000, 100.000 e 100.000; energia no teto (999)', st.gold >= 1000000 && st.crystals >= 100000 && st.dna >= 100000 && st.energy.v === G.ENERGY.cap);
      const ledger = db.ledgerOf(S.id, 20);
      check('os cristais entram no extrato com o motivo', ledger.some((e) => /liberar tudo/.test(e.reason)));
      const want = (d) => (d.kind === 'jewel' ? (d.slot === 'anel' ? 2 : 1) : ['tool', 'saddle', 'skin', 'recipe'].includes(d.kind) ? 1 : 99);
      const missing = G.ITEM_IDS.filter((id) => !['casco_barco', 'rc_casco_barco'].includes(id) && !((st.items[id] || 0) >= want(G.ITEMS[id])));
      check('todos os itens do jogo na Bolsa (99 de cada um que empilha; os de equipar e as receitas, 1; os anéis, 2)', !missing.length && G.ITEM_IDS.length > 600, missing.slice(0, 5).join(', '));
      check('... menos o casco e a receita da missão do barco (a história não pula)', !st.items.casco_barco && !st.items.rc_casco_barco && !st.recipes.casco_barco);
      // (as conquistas que o "liberar tudo" destrava dão os prêmios delas por cima, como poções: por isso "pelo menos")
      check('todas as poções, pelo menos 99 de cada', G.POTION_IDS.every((id) => st.potions[id] >= 99), G.POTION_IDS.filter((id) => !(st.potions[id] >= 99)).join(', '));
      const achTitles = Object.values(CT.achievements).map((a) => a.title).filter(Boolean);
      check('todos os títulos (das conquistas e dos prêmios, como o Apoiador Oficial e o Campeão da Temporada)', achTitles.every((tt) => st.titles.includes(tt)) && st.titles.includes('Apoiador Oficial') && st.titles.includes('Campeão da Temporada') && st.titles.length >= 50, st.titles.length);
      check('todos os visuais, menos o de assinante (que vale só com a assinatura em dia), com uma cor de nome e uma aura em uso',
        G.COSMETIC_IDS.every((id) => (G.COSMETICS[id].exclusive === 'sub') !== !!st.cosmetics.owned[id]) && !!st.cosmetics.nameColor && !!st.cosmetics.aura);
      check('as profissões no nível 10 e todas as receitas aprendidas', G.JOB_IDS.every((j) => st.jobs[j].lv === G.JOB_MAX)
        && Object.values(G.JOB_RECIPES).every((rc) => !!rc.quest !== !!st.recipes[rc.id]));
      check('o Passe de Temporada premium da temporada de agora', !!(st.seasonPass && st.seasonPass.premium));
      const admins = Object.values(st.monsters).filter((m) => m.admin);
      check('um monstro perfeito (SS, 100%) de cada raça, no nível 90', admins.length === G.FAMILY_IDS.length && G.FAMILY_IDS.every((f) => admins.some((m) => m.family === f))
        && admins.every((m) => m.level === 90 && G.monsterPerfection(m).pct === 100 && G.monsterPerfection(m).grade.id === 'SS' && m.hpFrac === 1 && !m.ko), admins.length);
      check('... com atributos de verdade do nível 90 (a mesma conta das lutas)', admins.every((m) => { const s = G.computeStats(m); return G.STAT_KEYS.every((k) => s[k] > 0); }));
      check('as missões continuam onde estavam', JSON.stringify(st.quests) === JSON.stringify(before.quests));
      check('todos os mapas conhecidos (viagem rápida) e a conta marcada', !!st.adminUnlock && Object.values(CT.maps).filter((mp) => !mp.private).every((mp) => !!st.maps[mp.id]));
      const visAfter = T.game.visibility({ id: S.id }, bosque, null);
      check('os portais fechados pela história abrem para esta conta (os de um jogador comum continuam fechados)', lockedIdx >= 0 && visBefore.locked[lockedIdx] === true && visAfter.locked[lockedIdx] === false
        && T.game.visibility({ id: A.id }, bosque, null).locked[lockedIdx] === true);
      r = await cmd(S.token, 'hunt.info');
      check('a Caçada aos Soberanos já abre', r.status === 200 && !!r.json.hunt, JSON.stringify(r.json && r.json.error));
      // (v0.49.1) a Caçada tem a área própria e se chega nela pelo botão "Ir para a Caçada" (hunt.go), de qualquer lugar:
      // nesta conta, com a história no começo, também; lá, a seta aponta o chefe do dia
      await T.online(S);   // a seta sai de onde o personagem está no mundo
      S.c.drain();
      r = await cmd(S.token, 'hunt.go');
      const HC = CT.world.cacada;
      const am = await S.c.waitFor((x) => x.t === 'map' && x.map.id === HC.map, 4000);
      check('"Ir para a Caçada" leva até a área da caçada, mesmo com a história no começo', r.status === 200 && !!am, JSON.stringify(r.json && r.json.error));
      r = await cmd(S.token, 'quests.log');
      const hq = r.status === 200 && r.json.quests.find((q) => q.id === 'cacada');
      check('... e lá a seta da Caçada aponta o chefe do dia', !!hq && !!hq.guide && hq.guide.x === HC.x && hq.guide.y === HC.y, JSON.stringify(hq && hq.guide));
      r = await cmd(S.token, 'hunt.leave');
      check('... e "Sair" traz de volta', r.status === 200);
      r = await cmd(S.token, 'world.places');
      check('a viagem rápida mostra todos os lugares', r.status === 200 && r.json.places.length >= Object.values(CT.maps).filter((mp) => !mp.private).length - 1);
      check('fica registrado no histórico da moderação', db.listModLog(20).some((l) => l.action === 'liberar tudo'));
      // repetir completa o que faltar: nada de monstros repetidos nem dinheiro a mais
      grant('dono', (p) => { p.items.tonic = 1; p.potions.docile = 3; });
      r = await cmd(S.token, 'mod.unlockAll', { confirm: true });
      const st2 = r.json.state;
      check('repetir só completa: os monstros não se repetem, o ouro não sobe e o que faltava volta', r.status === 200 && Object.values(st2.monsters).filter((m) => m.admin).length === G.FAMILY_IDS.length
        && st2.gold === st.gold && st2.items.tonic === 99 && st2.potions.docile === 99);
      // os monstros perfeitos da conta de teste não vão para os jogadores
      grant('dono', (p) => { p.quests.primeiros_passos = Object.assign({}, p.quests.primeiros_passos || {}, { done: true }); });
      const adminMon = Object.values(st2.monsters).find((m) => m.admin);
      r = await cmd(S.token, 'market.create', { kind: 'monster', monster: adminMon.id, price: 10 });
      check('... nem pelo Mercado', r.status === 409 && /conta de teste/.test(r.json.error), JSON.stringify(r.json && r.json.error));
      db.setRole(S.id, 'player');
    }
    {
      // ADMIN_USERS aceita o nome do personagem (só os que já existem quando o servidor liga) e o nome de usuário
      const fsx = require('fs'), osx = require('os'), pathx = require('path');
      const dbFile = pathx.join(fsx.mkdtempSync(pathx.join(osx.tmpdir(), 'beast-admin-')), 'beast.db');
      // o banco só fecha no 'close' do servidor (que derruba as conexões que sobraram em até 3 s): espera por ele
      // antes de abrir o mesmo arquivo de novo e de apagar a pasta (no Windows, apagar arquivo aberto dá EPERM)
      const closeAndWait = (T) => { const closed = new Promise((r) => T.srv.server.once('close', r)); T.close(); return closed; };
      const T2 = await startServer({ dbPath: dbFile });
      const P2 = await T2.newPlayer('jogador_x1', 'Samu Teste');
      await T2.newPlayer('jogador_x2', 'Outra');
      await closeAndWait(T2);
      const T3 = await startServer({ dbPath: dbFile, admins: ['samu teste', 'jogador_x2', 'Ninguém'] });
      const roleOf = (u) => T3.db.accountFull(T3.accId(u)).role;
      check('ADMIN_USERS com o nome do personagem (sem diferenciar maiúscula) faz da conta dele administradora', roleOf('jogador_x1') === 'admin', roleOf('jogador_x1'));
      check('... e com o nome de usuário, como antes; nome que não existe não muda nada', roleOf('jogador_x2') === 'admin' && P2.id === T3.accId('jogador_x1'));
      // (v0.51) com administrador no banco, o nome de personagem da variável não dá cargo a mais ninguém (antes, um nome
      // que deixou de existir e outro jogador escolheu virava administrador no reinício)
      await T3.newPlayer('jogador_x3', 'Intrusa');
      await closeAndWait(T3);
      const T4 = await startServer({ dbPath: dbFile, admins: ['intrusa'] });
      check('já há administrador: o nome de personagem em ADMIN_USERS não dá o cargo (só o nome de usuário)', T4.db.accountFull(T4.accId('jogador_x3')).role === 'player');
      await closeAndWait(T4);
      const T5 = await startServer({ dbPath: dbFile, admins: ['jogador_x3'] });
      check('... e o nome de usuário continua dando', T5.db.accountFull(T5.accId('jogador_x3')).role === 'admin');
      await closeAndWait(T5);
      fsx.rmSync(pathx.dirname(dbFile), { recursive: true, force: true });
    }

    // ---------------------------------------------------------
    // (v0.51) pedido do dono do jogo: "comandos de administrador para os administradores e comandos de moderador para
    // moderadores, como ver logs, dar conteúdos para os players, reembolsar compras para jogadores específicos, gerar
    // monstros para jogadores específicos e afins"
    section('Painel da equipe (v0.51): registros, ficha, online, levar à vila, presentes, monstros, retirar e reembolso');
    {
      const G = T.G;
      const V = await T.newPlayer('vigia_m', 'Vigia');        // moderadora
      const W = await T.newPlayer('guardia_a', 'Guardia');    // administradora
      const X = await T.newPlayer('alvo_x', 'Alvo Teste');    // o jogador
      db.setRole(V.id, 'mod');
      db.setRole(W.id, 'admin');
      await T.online(X);
      // quem não é da equipe não vê nada
      const rs = [];
      for (const [c, a] of [['mod.records', { name: 'Alvo Teste', kind: 'cristais' }], ['mod.inspect', { name: 'Alvo Teste' }], ['mod.online', {}], ['mod.unstuck', { name: 'Alvo Teste' }], ['mod.mail', { name: 'Alvo Teste', subject: 'x', gold: 5 }], ['mod.take', { name: 'Alvo Teste', gold: 1 }], ['mod.errors', {}]]) rs.push((await cmd(X.token, c, a)).status);
      check('jogador comum: nenhum comando do painel existe para ele (404)', rs.every((s) => s === 404), rs.join(','));
      // moderador: registros, ficha, quem está online e levar à vila
      r = await cmd(V.token, 'mod.records', { name: 'Alvo Teste', kind: 'cristais' });
      check('moderador vê o extrato de cristais de um jogador', r.status === 200 && Array.isArray(r.json.records), JSON.stringify(r.json && r.json.error));
      const kinds = [];
      for (const k of ['compras', 'trocas', 'mercado', 'moderacao']) kinds.push((await cmd(V.token, 'mod.records', { name: 'Alvo Teste', kind: k })).status);
      check('... e as compras, as trocas, o Mercado e o histórico da moderação', kinds.every((s) => s === 200), kinds.join(','));
      r = await cmd(V.token, 'mod.records', { name: 'Alvo Teste', kind: 'senhas' });
      check('registro que não existe: recusado', r.status === 400);
      r = await cmd(V.token, 'mod.inspect', { name: 'Alvo Teste' });
      const insp = r.json && r.json.player;
      check('a ficha: moedas, energia e os monstros com a nota de perfeição', r.status === 200 && insp.monsters.length >= 1 && insp.monsters.every((m) => m.grade && m.pct >= 0) && typeof insp.gold === 'number' && typeof insp.energy === 'number');
      r = await cmd(V.token, 'mod.online');
      check('quem está no mundo agora (com o mapa)', r.status === 200 && r.json.online.some((o) => o.name === 'Alvo Teste' && o.map) && !r.json.online.some((o) => 'accountId' in o));
      const start = T.content().maps[T.content().world.startMap];
      X.c.drain();
      r = await cmd(V.token, 'mod.unstuck', { name: 'Alvo Teste' });
      const mapMsg = await X.c.waitFor((m) => m.t === 'map' && m.map.id === start.id);
      const sx = await T.state(X);
      check('levar à vila: no jogo vai na hora e a posição fica gravada', r.status === 200 && r.json.moved.online === true && !!mapMsg && sx.world.map === start.id && sx.world.x === start.spawn[0] && sx.world.y === start.spawn[1]);
      const mrs = [];
      for (const [c, a] of [['mod.mail', { name: 'Alvo Teste', subject: 'x', gold: 5 }], ['mod.take', { name: 'Alvo Teste', gold: 1 }], ['mod.errors', {}]]) mrs.push((await cmd(V.token, c, a)).status);
      check('moderador não dá presentes, não retira e não vê os erros do servidor (404)', mrs.every((s) => s === 404), mrs.join(','));
      // administrador: presente com de tudo, conferido peça por peça
      r = await cmd(W.token, 'mod.mail', { name: 'Alvo Teste', subject: 'x', items: { item_que_nao_existe: 1 } });
      check('presente com item que não existe: recusado', r.status === 400);
      r = await cmd(W.token, 'mod.mail', { name: 'Alvo Teste', subject: 'x', monsters: [{ family: 'dragao_inventado', level: 10 }] });
      check('monstro de raça que não existe: recusado', r.status === 400);
      r = await cmd(W.token, 'mod.mail', { name: 'Alvo Teste', subject: 'x', monsters: [{ family: 'fish', level: 0 }] });
      check('monstro do nível 0: recusado', r.status === 400);
      r = await cmd(W.token, 'mod.mail', { name: 'Alvo Teste', subject: 'x', monsters: Array(7).fill({ family: 'fish', level: 5 }) });
      check('mais de 6 monstros numa carta: recusado', r.status === 400);
      const x0 = await T.state(X);
      const cosId = G.COSMETIC_IDS.find((c) => !G.COSMETICS[c].exclusive);
      r = await cmd(W.token, 'mod.mail', { name: 'Alvo Teste', subject: 'Prêmio do torneio', body: 'Parabéns!', gold: 500, crystals: 40, dna: 30, energy: 20,
        items: { tonic: 2 }, potions: { serene: 3 }, titles: ['Campeão do Torneio'], cosmetics: [cosId],
        monsters: [{ family: 'fish', level: 30, element: 'fire', grade: 'S', name: 'Brasa' }] });
      check('administrador manda um presente com de tudo (moedas, energia, item, poção, título, visual e um monstro)', r.status === 200 && r.json.attach.monsters.length === 1 && r.json.attach.monsters[0].gift > 0, JSON.stringify(r.json && r.json.error));
      // os seis níveis de perfeição, um de cada
      const grades = G.PERFECTION_GRADES.map((g) => g.id);
      r = await cmd(W.token, 'mod.mail', { name: 'Alvo Teste', subject: 'As notas', monsters: grades.map((g) => ({ family: 'canine', level: 20, grade: g })) });
      check('monstros com a nota escolhida (D, C, B, A, S e SS)', r.status === 200 && r.json.attach.monsters.every((m, i) => G.monsterPerfection(m).grade.id === grades[i]), JSON.stringify(r.json && (r.json.error || r.json.attach.monsters.map((m) => G.monsterPerfection(m).grade.id))));
      r = await cmd(X.token, 'mail.list');
      const gift = r.json.mail.find((m) => m.subject === 'Prêmio do torneio');
      r = await cmd(X.token, 'mail.claim', { id: gift.id });
      const xs = r.json.state;
      const brasa = Object.values(xs.monsters).find((m) => m.name === 'Brasa');
      check('o jogador pega a carta: chega tudo (o monstro com o nome, o nível, o elemento e a nota pedidos)', r.status === 200 && xs.gold === x0.gold + 500 && xs.crystals === x0.crystals + 40 && xs.dna === x0.dna + 30
        && xs.items.tonic === (x0.items.tonic || 0) + 2 && xs.potions.serene === (x0.potions.serene || 0) + 3 && xs.titles.includes('Campeão do Torneio') && xs.cosmetics.owned[cosId]
        && brasa && brasa.level === 30 && brasa.element === 'fire' && brasa.family === 'fish' && brasa.gift > 0 && !brasa.caught && G.monsterPerfection(brasa).grade.id === 'S', JSON.stringify(r.json && r.json.error));
      grant('alvo_x', (p) => { p.quests.primeiros_passos = Object.assign({}, p.quests.primeiros_passos || {}, { done: true }); });
      r = await cmd(X.token, 'market.create', { kind: 'monster', monster: brasa.id, price: 10 });
      check('o monstro de presente é preso à conta: não vai ao Mercado', r.status === 409 && /presente da equipe/.test(r.json.error), JSON.stringify(r.json && r.json.error));
      r = await cmd(W.token, 'mod.records', { name: 'Alvo Teste', kind: 'moderacao' });
      check('o presente fica no histórico da moderação (com o que veio)', r.json.records.some((l) => l.action === 'correio' && /Prêmio do torneio/.test(l.detail) && /Brasa/.test(l.detail)));
      // retirar
      const x1 = await T.state(X);
      r = await cmd(W.token, 'mod.take', { name: 'Alvo Teste', gold: 100, items: { tonic: 1 }, titles: ['Campeão do Torneio'], reason: 'presente em dobro' });
      const x2 = await T.state(X);
      check('administrador retira ouro, item e título (e o jogador recebe uma carta)', r.status === 200 && x2.gold === x1.gold - 100 && x2.items.tonic === x1.items.tonic - 1 && !x2.titles.includes('Campeão do Torneio')
        && (await cmd(X.token, 'mail.list')).json.mail.some((m) => m.subject === 'Ajuste na sua conta' && /presente em dobro/.test(m.body)), JSON.stringify(r.json && r.json.error));
      r = await cmd(W.token, 'mod.take', { name: 'Alvo Teste', monsters: [brasa.id] });
      check('... e um monstro', r.status === 200 && !(await T.state(X)).monsters[brasa.id]);
      r = await cmd(W.token, 'mod.take', { name: 'Alvo Teste', items: { item_que_nao_existe: 1 } });
      check('retirar item que não existe: recusado', r.status === 400);
      grant('alvo_x', (p) => { for (const id of Object.keys(p.monsters).slice(1)) delete p.monsters[id]; p.team = [Object.keys(p.monsters)[0]]; p.reserve = []; });
      const last = Object.keys((await T.state(X)).monsters)[0];
      r = await cmd(W.token, 'mod.take', { name: 'Alvo Teste', monsters: [last] });
      check('... mas não o último monstro', r.status === 409);
      // os erros do servidor
      console.error('[teste] erro de propósito para o painel da equipe');
      r = await cmd(W.token, 'mod.errors');
      check('administrador vê os erros recentes do servidor (o mais novo primeiro)', r.status === 200 && r.json.log.length > 0 && /erro de propósito para o painel/.test(r.json.log[0].text));
      // reembolso (modo de teste do servidor: compra de teste, sem Google)
      r = await cmd(X.token, 'store.test', { product: 'cristais_60' });
      const xr = await T.state(X);
      const pur = (await cmd(W.token, 'mod.records', { name: 'Alvo Teste', kind: 'compras' })).json.records.find((x) => x.product === 'cristais_60' && x.status === 'credited');
      r = await T.req('POST', '/api/mod/refund', { purchase: pur.id, reason: 'pediu' }, V.token);
      check('reembolso: moderador não pode (404)', r.status === 404);
      r = await T.req('POST', '/api/mod/refund', { purchase: pur.id, reason: 'pediu' }, W.token);
      const xr2 = await T.state(X);
      check('administrador reembolsa uma compra: ela fica estornada e o que ela deu sai', r.status === 200 && r.json.purchase.status === 'voided' && xr2.crystals === xr.crystals - 60, JSON.stringify(r.json && r.json.error));
      r = await T.req('POST', '/api/mod/refund', { purchase: pur.id }, W.token);
      check('... uma vez só (a segunda vez é recusada)', r.status === 409);
      r = await cmd(W.token, 'mod.records', { name: 'Alvo Teste', kind: 'moderacao' });
      check('o reembolso fica no histórico da moderação', r.json.records.some((l) => l.action === 'reembolso' && /pediu/.test(l.detail)));
      db.setRole(V.id, 'player');
      db.setRole(W.id, 'player');
      X.c.ws.close();
    }

    // ---------------------------------------------------------
    section('Saída do jogo');
    A.c.send({ t: 'party.invite', name: 'Bia Luz' });
    await B.c.waitFor((x) => x.t === 'party.invite');
    B.c.send({ t: 'party.accept' });
    await A.c.waitFor((x) => x.t === 'party' && x.party && x.party.members.length === 2);
    B.c.drain();
    A.c.ws.close();
    m = await B.c.waitFor((x) => x.t === 'party' && x.party === null);
    check('quem sai do jogo sai do grupo', !!m);
    r = await cmd(B.token, 'friend.list');
    check('amiga aparece offline', r.json.friends.find((f) => f.name === 'Ana') && !r.json.friends.find((f) => f.name === 'Ana').online);
  } catch (e) {
    sb.fail++;
    console.log('ERRO', e);
  } finally {
    T.close();
  }
  console.log(`\n${sb.pass} passaram, ${sb.fail} falharam`);
  process.exitCode = sb.fail ? 1 : 0;
  setTimeout(() => process.exit(process.exitCode), 300).unref();
})();
