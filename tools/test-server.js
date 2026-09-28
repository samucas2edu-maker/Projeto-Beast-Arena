// =============================================================
// Testes do servidor autoritativo (Node, sem navegador).
// Sobe o servidor com banco em memória, joga pela API como um
// aparelho faria e tenta trapacear de vários jeitos.
// Uso:  node tools/test-server.js
// =============================================================
'use strict';
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const { createServer } = require('../server/index.js');

let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FALHA ' + name + (info ? '  -> ' + info : '')); }
}
function section(t) { console.log('\n' + t); }

// "aparelho": carrega o código compartilhado à parte, como o navegador faria
const client = vm.createContext({ console });
for (const f of ['js/util.js', 'js/data/elements.js', 'js/data/traits.js', 'js/data/abilities.js', 'js/data/families.js', 'js/data/biomes.js', 'js/data/items.js', 'js/monster.js', 'js/battle.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), client, { filename: f });
}
const C = vm.runInContext('({ Battle, runToEnd, battleChecksum, SIM_DT, ECONOMY })', client);
// reproduz como o aparelho: com visual e alguns quadros extras depois do fim
function replay(setup, refights) {
  const b = new C.Battle(JSON.parse(JSON.stringify(setup)));
  C.runToEnd(b);
  for (let k = 0; k < 80; k++) b.update(C.SIM_DT);
  for (let i = 0; i < (refights || 0); i++) {
    b.refight(C.ECONOMY.refightHpFrac);
    C.runToEnd(b);
    for (let k = 0; k < 150; k++) b.update(C.SIM_DT);
  }
  return b;
}

(async () => {
  const { server, db } = createServer({ port: 0, host: '127.0.0.1', dbPath: ':memory:', dev: true, authLimit: 25, cmdLimit: 100000 });
  // preparação de teste direto no banco (o aparelho não tem como fazer isso)
  const grant = (username, fn) => {
    const acc = db.accountByName(username);
    const p = db.loadPlayer(acc.id);
    fn(p);
    db.savePlayer(acc.id, p, Date.now());
  };
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const req = async (method, p, body, token, headers) => {
    const h = Object.assign({}, headers || {});
    if (body !== undefined && !h['Content-Type']) h['Content-Type'] = 'application/json';
    if (token) h.Authorization = 'Bearer ' + token;
    const r = await fetch(base + p, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    let json = null;
    try { json = await r.json(); } catch (e) { /* não é JSON */ }
    return { status: r.status, json, headers: r.headers };
  };
  const cmd = (token, name, args) => req('POST', '/api/cmd', { cmd: name, args: args || {} }, token);

  try {
    section('Contas e sessões');
    let r = await req('POST', '/api/auth/register', { username: 'ana_teste', password: 'segredo1' });
    check('cadastro devolve token', r.status === 200 && r.json.token && r.json.token.length >= 40, JSON.stringify(r.json));
    const tokA = r.json.token;
    r = await req('POST', '/api/auth/register', { username: 'ANA_TESTE', password: 'outra123' });
    check('nome repetido (maiúsc./minúsc.) é recusado', r.status === 409);
    r = await req('POST', '/api/auth/register', { username: 'a', password: '123' });
    check('nome/senha fora do padrão recusados', r.status === 400);
    r = await req('POST', '/api/auth/login', { username: 'ana_teste', password: 'errada99' });
    check('senha errada recusada', r.status === 401);
    r = await req('POST', '/api/auth/login', { username: 'ana_teste', password: 'segredo1' });
    check('login certo devolve outro token', r.status === 200 && r.json.token && r.json.token !== tokA);
    r = await req('GET', '/api/me');
    check('sem token: 401', r.status === 401);
    r = await req('GET', '/api/me', undefined, 'token-inventado-1234567890');
    check('token inventado: 401', r.status === 401);
    r = await req('GET', '/api/me', undefined, tokA);
    check('conta nova começa sem jogo', r.status === 200 && r.json.state === null && r.json.account.username === 'ana_teste');

    section('Monstro inicial (sorteado pelo servidor)');
    r = await cmd(tokA, 'battle.start', { kind: 'trainer', biome: 'forest', idx: 0, monsterIds: ['x'] });
    check('sem jogo não dá para lutar', r.status === 409);
    r = await cmd(tokA, 'starter.options');
    check('3 opções nível 5', r.status === 200 && r.json.options.length === 3 && r.json.options.every((m) => m.level === 5));
    const opt1 = r.json.options.map((m) => m.id).join();
    r = await cmd(tokA, 'starter.options');
    check('pedir de novo não sorteia outros', r.json.options.map((m) => m.id).join() === opt1);
    r = await cmd(tokA, 'starter.options', { reroll: true });
    check('sortear outros (limite de 3)', r.status === 200 && r.json.options.map((m) => m.id).join() !== opt1 && r.json.rerollsLeft === 2);
    await cmd(tokA, 'starter.options', { reroll: true }); await cmd(tokA, 'starter.options', { reroll: true });
    r = await cmd(tokA, 'starter.options', { reroll: true });
    check('passou do limite de sorteios: recusado', r.status === 409);
    r = await cmd(tokA, 'starter.choose', { index: 1, name: '<img src=x>' });
    check('nome com caracteres proibidos recusado', r.status === 400);
    r = await cmd(tokA, 'starter.choose', { index: 1, name: 'Faísca' });
    check('escolha cria o jogo', r.status === 200 && r.json.state.phase === 'playing' && r.json.monster.name === 'Faísca');
    let st = r.json.state;
    const starterId = st.team[0];
    check('ouro e poções iniciais', st.gold === C.ECONOMY.startGold && st.potions.docile === C.ECONOMY.startPotions.docile);
    r = await cmd(tokA, 'starter.choose', { index: 0 });
    check('não dá para escolher de novo', r.status === 409);

    section('Loja e mutação (ouro validado no servidor)');
    r = await cmd(tokA, 'shop.buy', { potion: 'docile', qty: -5 });
    check('quantidade negativa recusada', r.status === 400);
    r = await cmd(tokA, 'shop.buy', { potion: 'harmony', qty: 10 });
    check('sem ouro suficiente: recusado', r.status === 409);
    r = await cmd(tokA, 'shop.buy', { potion: 'docile', qty: 1 });
    check('compra desconta o ouro', r.status === 200 && r.json.state.gold === st.gold - 40 && r.json.state.potions.docile === st.potions.docile + 1);
    st = r.json.state;
    r = await cmd(tokA, 'lab.mutate', { id: starterId, slot: 'special', idx: 99 });
    check('parte inexistente recusada', r.status === 400);
    const newHead = (st.monsters[starterId].parts.head + 1) % 5;
    r = await cmd(tokA, 'lab.mutate', { id: starterId, slot: 'head', idx: newHead });
    check('mutação sem ouro suficiente recusada (tem ' + st.gold + ', custa 120)', st.gold < 120 && r.status === 409);
    grant('ana_teste', (p) => { p.gold = 5000; p.potions.docile = 40; });
    r = await cmd(tokA, 'lab.mutate', { id: starterId, slot: 'head', idx: newHead });
    const mm = r.json.state && r.json.state.monsters[starterId];
    check('mutação troca a parte, sorteia a habilidade no leque novo e cobra', r.status === 200 && mm.parts.head === newHead && r.json.state.gold === 5000 - 120
      && ['fierceBite', 'jet', 'hypnoGaze', 'mindBeam', 'headbutt', 'breath', 'elementalStorm', 'sonicScream', 'drillPeck', 'roar', 'telekinesis', 'healingLight', 'soothingSong', 'meteor', 'blessing', 'duplicate', 'warCry', 'drain', 'curse', 'quillVolley'].includes(mm.abilities.special1));
    st = r.json.state;

    section('Proteções contra trapaça');
    r = await cmd(tokA, 'monster.rename', { id: '__proto__', name: 'Hacker' });
    check('id "__proto__" não alcança Object.prototype', r.status === 404 && ({}).name === undefined);
    r = await cmd(tokA, 'comando.que.nao.existe');
    check('comando desconhecido: 404', r.status === 404);
    r = await cmd(tokA, 'constructor');
    check('"constructor" não é comando', r.status === 404);
    r = await req('POST', '/api/cmd', '{"cmd": "state", "args": ', tokA);
    check('JSON quebrado: 400', r.status === 400);
    r = await req('POST', '/api/cmd', { cmd: 'state', args: { x: 'a'.repeat(70000) } }, tokA);
    check('pedido grande demais: 413', r.status === 413);
    r = await req('POST', '/api/cmd', 'cmd=state', tokA, { 'Content-Type': 'application/x-www-form-urlencoded' });
    check('só aceita JSON: 415', r.status === 415);
    r = await cmd(tokA, 'battle.start', { kind: 'wild', encounterId: 'e-falso', monsterIds: [starterId] });
    check('encontro inventado: recusado', r.status === 409);

    // segunda conta para testar posse
    r = await req('POST', '/api/auth/register', { username: 'bruno', password: 'segredo2' });
    const tokB = r.json.token;
    await cmd(tokB, 'starter.options');
    r = await cmd(tokB, 'starter.choose', { index: 0 });
    const bId = r.json.state.team[0];
    r = await cmd(tokA, 'battle.start', { kind: 'trainer', biome: 'forest', idx: 0, monsterIds: [bId] });
    check('lutar com monstro de outra conta: recusado', r.status === 404);
    r = await cmd(tokA, 'monster.release', { id: bId });
    check('libertar monstro de outra conta: recusado', r.status === 404);
    r = await cmd(tokA, 'battle.start', { kind: 'trainer', biome: 'forest', idx: 0, monsterIds: [starterId, starterId] });
    check('monstro repetido na equipe: recusado', r.status === 400);
    r = await cmd(tokA, 'battle.start', { kind: 'trainer', biome: 'marte', idx: 0, monsterIds: [starterId] });
    check('local inexistente: recusado', r.status === 400);

    section('Batalhas decididas no servidor e reproduzidas no aparelho');
    let replays = 0, replaysOk = 0;
    const verify = (setup, result, refights) => {
      const b = replay(setup, refights);
      replays++;
      if (C.battleChecksum(b) === result.checksum && b.winner === result.winner) replaysOk++;
      return b;
    };
    r = await cmd(tokA, 'battle.start', { kind: 'trainer', biome: 'forest', idx: 0, monsterIds: [starterId] });
    check('luta contra treinador', r.status === 200 && r.json.battle.setup.seed > 0 && [0, 1].includes(r.json.result.winner), JSON.stringify(r.json).slice(0, 200));
    verify(r.json.battle.setup, r.json.result, 0);
    const setupSent = r.json.battle.setup;
    check('a vida do monstro depois da luta vem do servidor', r.json.state.monsters[starterId].hpFrac === (r.json.result.fighters.find((f) => f.uid === starterId).ko ? 0 : Math.max(0.01, r.json.result.fighters.find((f) => f.uid === starterId).hpFrac)));
    check('estatísticas contadas', r.json.state.stats.battles === 1);
    // mudar a montagem no aparelho não muda nada no servidor (o resultado já foi gravado)
    const forged = JSON.parse(JSON.stringify(setupSent));
    forged.teamA[0].baseStats.str = 9999;
    check('montagem adulterada no aparelho dá outra luta (e não vale nada)', C.battleChecksum(replay(forged)) !== r.json.result.checksum);

    // várias lutas selvagens com docilização até tudo terminar
    let docilized = 0, refightsSeen = 0, refused = 0, wildWins = 0;
    for (let i = 0; i < 40 && (docilized < 2 || refightsSeen < 2); i++) {
      await cmd(tokA, 'base.heal');
      r = await cmd(tokA, 'wild.explore', { biome: 'forest' });
      const enc = r.json.encounter;
      check('encontro #' + (i + 1) + ' sorteado no servidor', r.status === 200 && enc && enc.monster && enc.monster.level >= 1);
      const team = r.json.state.team.filter((id) => !r.json.state.monsters[id].ko);
      r = await cmd(tokA, 'battle.start', { kind: 'wild', encounterId: enc.id, monsterIds: team });
      if (r.status !== 200) { check('luta selvagem', false, JSON.stringify(r.json)); break; }
      const battle = r.json.battle;
      verify(battle.setup, r.json.result, 0);
      const again = await cmd(tokA, 'battle.start', { kind: 'wild', encounterId: enc.id, monsterIds: team });
      if (i === 0) check('o mesmo encontro não pode ser lutado duas vezes', again.status === 409);
      let res = r.json.result, refights = 0;
      if (res.winner === 0) wildWins++;
      while (res.canDocilize) {
        const pots = r.json.state.potions;
        const potion = ['docile', 'serene', 'harmony'].find((p) => pots[p] > 0);
        if (!potion) break;
        r = await cmd(tokA, 'battle.docilize', { battleId: battle.id, potion });
        if (r.status !== 200) { check('docilização', false, JSON.stringify(r.json)); break; }
        if (r.json.success) { docilized++; check('docilizado entra na coleção', !!r.json.state.monsters[r.json.monster.id]); break; }
        refused++; refights++; refightsSeen++;
        verify(battle.setup, r.json.refight, refights);
        res = r.json.refight;
      }
      const d2 = await cmd(tokA, 'battle.docilize', { battleId: battle.id, potion: 'docile' });
      check('batalha encerrada não aceita mais poções', d2.status === 409);
    }
    check('o aparelho reproduziu exatamente todas as lutas (' + replaysOk + '/' + replays + ', ' + refightsSeen + ' revanches)', replays > 0 && replaysOk === replays);
    check('venceu e docilizou pelo menos um selvagem', wildWins > 0 && docilized > 0, 'vitórias ' + wildWins + ', docilizados ' + docilized + ', recusas ' + refused);
    check('recusas viram revanche simulada no servidor', refightsSeen > 0, 'recusas ' + refused);
    r = await cmd(tokB, 'battle.docilize', { battleId: 'b' + 'x'.repeat(12), potion: 'docile' });
    check('batalha de outra conta/inexistente: 404', r.status === 404);

    section('Equipe, reserva e nomes');
    r = await cmd(tokA, 'state');
    st = r.json.state;
    const all = Object.keys(st.monsters);
    check('coleção tem o inicial e os docilizados', all.length >= 2);
    if (st.team.length >= 2) {
      r = await cmd(tokA, 'team.move', { id: st.team[1], to: 'reserve' });
      check('mover para a reserva', r.status === 200 && r.json.state.reserve.includes(st.team[1]));
      r = await cmd(tokA, 'team.move', { id: st.team[1], to: 'team' });
      check('voltar para a equipe', r.status === 200 && r.json.state.team.includes(st.team[1]));
    }
    r = await cmd(tokA, 'monster.rename', { id: starterId, name: '  Brasa   Viva ' });
    check('renomear (limpa espaços)', r.status === 200 && r.json.state.monsters[starterId].name === 'Brasa Viva');
    r = await cmd(tokA, 'monster.rename', { id: starterId, name: 'x'.repeat(15) });
    check('nome longo demais recusado', r.status === 400);
    r = await cmd(tokB, 'monster.release', { id: bId });
    check('não dá para ficar sem monstros', r.status === 409);

    section('Arena de Testes (só no modo dev)');
    r = await cmd(tokA, 'dev.sandbox.teams', { A: { source: 'random', size: 2, level: 10, family: 'fish', element: 'any', trait: 'any' }, B: { source: 'mine', size: 1 } });
    check('equipes geradas no servidor', r.status === 200 && r.json.A.length === 2 && r.json.A.every((m) => m.family === 'fish') && r.json.B.length === 1);
    r = await cmd(tokA, 'dev.sandbox.simulate', { n: 20, fresh: true, biome: 'river', bond: 'none', A: { source: 'random', size: 1, level: 5, family: 'any', element: 'any', trait: 'any' }, B: { source: 'random', size: 1, level: 5, family: 'any', element: 'any', trait: 'any' } });
    check('simulação em massa no servidor', r.status === 200 && r.json.sim.n === 20);
    r = await cmd(tokA, 'dev.sandbox.watch', { A: [{ family: '__proto__' }], B: [], biome: 'forest', bond: 'none' });
    check('monstro inválido na Arena de Testes recusado', r.status === 400);

    section('Arquivos servidos (lista de permissão)');
    for (const p of ['/', '/index.html', '/js/battle.js', '/css/style.css', '/icons/icon-192.png', '/tools/gerador.html']) {
      r = await fetch(base + p);
      check('entrega ' + p, r.status === 200);
    }
    for (const p of ['/server/game.js', '/package.json', '/README.md', '/data/beast-arena.db', '/js/../server/auth.js', '/%2e%2e/server/auth.js', '/.git/config', '/js/%2e%2e/%2e%2e/etc/passwd']) {
      r = await fetch(base + p);
      check('não entrega ' + p, r.status === 404);
    }
    r = await fetch(base + '/index.html');
    check('cabeçalhos de segurança (CSP, nosniff)', /script-src 'self'/.test(r.headers.get('content-security-policy') || '') && r.headers.get('x-content-type-options') === 'nosniff');

    section('Limite de tentativas de login');
    let limited = false;
    for (let i = 0; i < 40 && !limited; i++) {
      r = await req('POST', '/api/auth/login', { username: 'ana_teste', password: 'chute' + i });
      if (r.status === 429) limited = true;
    }
    check('muitas tentativas: 429', limited);
  } catch (e) {
    fail++;
    console.log('ERRO', e);
  } finally {
    server.close();
  }
  console.log(`\n${pass} passaram, ${fail} falharam`);
  process.exitCode = fail ? 1 : 0;
})();
