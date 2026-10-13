// =============================================================
// Testes da conta de convidado (v0.40): jogar sem a conta Google, as travas
// até vincular (compras, chat, sussurro, grupo, trocas e Mercado), o vínculo
// com a conta Google (bilhete de uso único, código preso à conta, conflito
// com outra conta do jogo sem juntar as duas), a sessão que se renova e a
// limpeza dos convidados parados há 90 dias.
// Uso:  node tools/test-convidado.js
// =============================================================
'use strict';
const { createServer } = require('../server/index.js');
const { startServer, fakeGoogle, googleFlow, scoreboard, sleep, LOOK } = require('./test-lib');

const S = scoreboard();
const { check, section } = S;
const DAY = 86400e3;
const near = (a, b, tol = 120e3) => Math.abs(a - b) < tol;

(async () => {
  const F = await fakeGoogle();
  const T = await startServer(F.opts);
  const { db, base } = T;
  const sessionOf = (id) => db.raw.prepare('SELECT expires FROM sessions WHERE account_id = ? ORDER BY expires DESC').get(id);
  const accRow = (id) => db.raw.prepare('SELECT guest, google_sub, last_seen FROM accounts WHERE id = ?').get(id);
  // convidado pronto para jogar: conta (sem login), personagem e o primeiro monstro
  const newGuest = async (charName) => {
    const r = await T.req('POST', '/api/auth/guest', {});
    if (r.status !== 200) throw new Error('convidado: ' + JSON.stringify(r.json));
    const pl = { token: r.json.token, username: r.json.account.username, name: charName };
    pl.id = T.accId(pl.username);
    if (charName) {
      await T.cmd(pl.token, 'char.create', { name: charName, look: LOOK });
      await T.cmd(pl.token, 'starter.options');
      await T.cmd(pl.token, 'starter.choose', {});
    }
    return pl;
  };
  try {
    section('Jogar como convidado');
    let r = await T.req('POST', '/api/auth/guest', {});
    check('a conta nasce na hora, sem login: sessão e nome de usuário interno sorteado', r.status === 200 && r.json.created === true && r.json.account.guest === true
      && /^jogador_[a-hj-km-np-z2-9]{6}$/.test(r.json.account.username) && typeof r.json.token === 'string' && r.json.token.length >= 40, JSON.stringify(r.json));
    const G = { token: r.json.token, username: r.json.account.username, name: 'Gui Convidado' };
    G.id = T.accId(G.username);
    let row = accRow(G.id);
    check('o banco marca a conta como convidada, sem conta Google, com o último acesso', row.guest === 1 && row.google_sub === null && row.last_seen > 0);
    check('a sessão do convidado dura 120 dias (mais que os 90 da limpeza)', near(sessionOf(G.id).expires, Date.now() + 120 * DAY));
    r = await T.req('GET', '/api/me', undefined, G.token);
    check('/api/me diz que é convidado', r.status === 200 && r.json.account.guest === true && r.json.account.username === G.username && r.json.character === null);
    await T.cmd(G.token, 'char.create', { name: G.name, look: LOOK });
    await T.cmd(G.token, 'starter.options');
    r = await T.cmd(G.token, 'starter.choose', {});
    check('o convidado cria o personagem e começa o jogo como qualquer um', r.status === 200 && r.json.state && r.json.state.phase === 'playing');
    // a sessão se renova com o uso
    db.raw.prepare('UPDATE sessions SET expires = ? WHERE account_id = ?').run(Date.now() + 10 * DAY, G.id);
    r = await T.req('GET', '/api/me', undefined, G.token);
    check('a sessão se renova com o uso (de volta para 120 dias)', r.status === 200 && near(sessionOf(G.id).expires, Date.now() + 120 * DAY));
    r = await T.req('POST', '/api/auth/guest', 'nada', null, { 'Content-Type': 'text/plain' });
    check('o pedido sem JSON é recusado (como as outras rotas)', r.status === 415);

    section('Travas do convidado (servidor)');
    const A = await T.newPlayer('ana', 'Ana');   // conta completa (o login de teste faz o papel da conta Google)
    r = await T.cmd(G.token, 'store.test', { product: 'cristais_60' });
    check('compra (de teste): recusada com o convite para vincular', r.status === 403 && r.json.need === 'link' && /Vincule sua conta Google para comprar/.test(r.json.error), JSON.stringify(r.json));
    r = await T.cmd(A.token, 'store.test', { product: 'cristais_60' });
    check('quem tem conta Google compra', r.status === 200, JSON.stringify(r.json));
    r = await T.req('POST', '/api/store/play', { productId: 'cristais_60', token: 'token-de-compra-' + 'x'.repeat(20) }, G.token);
    check('compra pela Google Play: recusada com o convite para vincular', r.status === 403 && r.json.need === 'link');
    r = await T.req('POST', '/api/store/play', { productId: 'cristais_60', token: 'token-de-compra-' + 'x'.repeat(20) }, A.token);
    check('(com conta Google a trava não existe: aqui a Play só não está configurada)', r.status === 503 && !r.json.need);
    for (const [c, args] of [['market.create', { kind: 'dna', side: 'sell', qty: 100, price: 10 }], ['market.fill', { id: 1 }], ['market.cancel', { id: 1 }]]) {
      r = await T.cmd(G.token, c, args);
      check('Mercado (' + c + '): recusado com o convite para vincular', r.status === 403 && r.json.need === 'link' && /negociar no Mercado/.test(r.json.error), JSON.stringify(r.json));
    }
    r = await T.cmd(A.token, 'market.create', { kind: 'dna', side: 'sell', qty: 100, price: 10 });
    check('(com conta Google o Mercado não pede vínculo)', r.json && r.json.need !== 'link');
    r = await T.cmd(G.token, 'market.items');
    check('olhar o Mercado o convidado pode', r.status === 200);

    section('Travas do convidado (tempo real)');
    const ca = await T.online(A);
    const cg = await T.online(G);
    ca.drain(); cg.drain();
    ca.send({ t: 'say', text: 'olá, convidado' });
    let m = await cg.waitFor((x) => x.t === 'say' && x.name === 'Ana');
    check('o convidado lê o chat', !!m && m.text === 'olá, convidado');
    ca.drain(); cg.drain();
    cg.send({ t: 'say', text: 'oi gente' });
    m = await cg.waitFor((x) => x.t === 'err');
    await sleep(150);
    check('falar no chat: recusado com o convite para vincular (need: link)', !!m && m.need === 'link' && /conversar/.test(m.text));
    check('e ninguém recebe a fala do convidado', !ca.got((x) => x.t === 'say' && x.name === G.name));
    cg.drain();
    cg.send({ t: 'say', ch: 'world', text: 'oi Mundo' });
    m = await cg.waitFor((x) => x.t === 'err');
    await sleep(150);
    check('falar no Mundo (v0.50): recusado com o convite para vincular', !!m && m.need === 'link' && !ca.got((x) => x.t === 'say' && x.ch === 'world'));
    ca.send({ t: 'say', ch: 'world', text: 'Mundo para todos' });
    m = await cg.waitFor((x) => x.t === 'say' && x.ch === 'world');
    check('mas lê o Mundo', !!m && m.text === 'Mundo para todos');
    cg.drain();
    cg.send({ t: 'whisper', to: 'Ana', text: 'psiu' });
    m = await cg.waitFor((x) => x.t === 'err');
    await sleep(150);
    check('sussurrar: recusado com o convite para vincular', !!m && m.need === 'link' && !ca.got((x) => x.t === 'whisper'));
    ca.send({ t: 'party.invite', name: G.name });
    m = await cg.waitFor((x) => x.t === 'party.invite');
    cg.send({ t: 'party.accept' });
    m = await cg.waitFor((x) => x.t === 'party' && x.party);
    check('convite de grupo o convidado aceita (grupo não é conversa)', !!m && m.party.members.length === 2);
    ca.drain(); cg.drain();
    cg.send({ t: 'party.say', text: 'oi grupo' });
    m = await cg.waitFor((x) => x.t === 'err');
    await sleep(150);
    check('falar no grupo: recusado com o convite para vincular', !!m && m.need === 'link' && !ca.got((x) => x.t === 'say' && x.ch === 'party'));
    ca.send({ t: 'party.say', text: 'bem-vindo ao grupo' });
    m = await cg.waitFor((x) => x.t === 'say' && x.ch === 'party');
    check('mas lê o chat do grupo', !!m && m.text === 'bem-vindo ao grupo');
    cg.drain(); ca.drain();
    cg.send({ t: 'trade.request', id: ca.me });
    m = await cg.waitFor((x) => x.t === 'err');
    await sleep(150);
    check('pedir troca: recusado com o convite para vincular', !!m && m.need === 'link' && !ca.got((x) => x.t === 'trade.request'));
    ca.send({ t: 'trade.request', id: cg.me });
    m = await ca.waitFor((x) => x.t === 'err');
    await sleep(150);
    check('pedir troca a um convidado: avisa que ele ainda não pode trocar (e ele nem recebe)', !!m && !m.need && /convidado/.test(m.text) && !cg.got((x) => x.t === 'trade.request'));

    section('Vincular a conta Google');
    r = await T.req('POST', '/api/auth/google/link-ticket', {});
    check('bilhete do vínculo sem sessão: 401', r.status === 401);
    r = await T.req('POST', '/api/auth/google/link-ticket', {}, A.token);
    check('conta que já tem conta Google não pede bilhete (409)', r.status === 409);
    let g = await googleFlow(base, F, { mode: 'link', sub: '7770001' });
    check('ir para a Google no modo vínculo sem bilhete: volta para o jogo com "vinculo"', g.page === '/' && g.err === 'vinculo' && g.mode === 'vincular' && !g.code, g.back);
    g = await googleFlow(base, F, { mode: 'link', ticket: 'bilhete-inventado-' + 'x'.repeat(30), sub: '7770001' });
    check('bilhete inventado: recusado', g.err === 'vinculo' && !g.code);
    r = await T.req('POST', '/api/auth/google/link-ticket', {}, G.token);
    check('o convidado recebe um bilhete de uso único', r.status === 200 && typeof r.json.ticket === 'string' && r.json.ticket.length >= 40);
    const ticket = r.json.ticket;
    g = await googleFlow(base, F, { mode: 'link', ticket, sub: '7770001' });
    check('com o bilhete vai à Google e volta para o jogo com um código e modo=vincular', g.start.status === 302 && g.page === '/' && g.mode === 'vincular' && !!g.code && !g.err, g.back);
    const linkCode = g.code;
    const g2 = await googleFlow(base, F, { mode: 'link', ticket, sub: '7770001' });
    check('o bilhete vale uma vez só', g2.err === 'vinculo' && !g2.code);
    r = await T.req('POST', '/api/auth/google/finish', { code: linkCode });
    check('o código do vínculo não serve para entrar', r.status === 400);
    const other = await newGuest(null);
    r = await T.req('POST', '/api/auth/google/link', { code: linkCode }, other.token);
    check('o código do vínculo não serve para outro convidado (e nem é gasto)', r.status === 400 && accRow(other.id).google_sub === null);
    r = await T.req('POST', '/api/auth/google/link', { code: linkCode }, G.token);
    check('vinculado!', r.status === 200 && r.json.linked === true, JSON.stringify(r.json));
    row = accRow(G.id);
    check('o banco liga a conta Google e a conta deixa de ser convidada', row.guest === 0 && row.google_sub === '7770001');
    r = await T.req('POST', '/api/auth/google/link', { code: linkCode }, G.token);
    check('o código vale uma vez só (e a conta já está vinculada)', r.status === 409 || r.status === 400);
    r = await T.req('GET', '/api/me', undefined, G.token);
    check('/api/me: não é mais convidado, mesma conta e mesmo personagem', r.status === 200 && r.json.account.guest === false && r.json.account.username === G.username && r.json.character.name === G.name);
    check('e a sessão passa a durar o prazo da conta Google (30 dias)', near(sessionOf(G.id).expires, Date.now() + 30 * DAY));
    // no mundo, sem reconectar: o chat e as trocas valem na hora
    ca.drain();
    cg.send({ t: 'say', text: 'agora sim' });
    m = await ca.waitFor((x) => x.t === 'say' && x.name === G.name);
    check('vinculou: a fala chega na hora, sem reconectar', !!m && m.text === 'agora sim');
    r = await T.cmd(G.token, 'store.test', { product: 'cristais_60' });
    check('e já compra', r.status === 200, JSON.stringify(r.json));
    r = await T.req('POST', '/api/auth/google/link-ticket', {}, G.token);
    check('vinculada, a conta não pede outro bilhete', r.status === 409);
    g = await googleFlow(base, F, { sub: '7770001' });
    r = await T.req('POST', '/api/auth/google/finish', { code: g.code });
    check('em outro aparelho, "Fazer login com o Google" entra na mesma conta', r.status === 200 && r.json.created === false && r.json.account.username === G.username && r.json.account.guest === false);

    section('Vincular uma conta Google que já tem outra conta no jogo');
    g = await googleFlow(base, F, { sub: '8880001' });
    r = await T.req('POST', '/api/auth/google/finish', { code: g.code });
    const X = { token: r.json.token, username: r.json.account.username };
    X.id = T.accId(X.username);
    await T.cmd(X.token, 'char.create', { name: 'Xis Google', look: LOOK });
    const C = await newGuest('Cadu Convidado');
    r = await T.req('POST', '/api/auth/google/link-ticket', {}, C.token);
    g = await googleFlow(base, F, { mode: 'link', ticket: r.json.ticket, sub: '8880001' });
    r = await T.req('POST', '/api/auth/google/link', { code: g.code }, C.token);
    check('409: a conta Google já é de outro personagem (com o nome dele e um código para trocar)', r.status === 409 && r.json.conflict && r.json.conflict.name === 'Xis Google'
      && typeof r.json.switchCode === 'string' && r.json.switchCode.length >= 40, JSON.stringify(r.json));
    const sw = r.json.switchCode;
    check('as contas não se juntam: o convidado continua convidado e a outra conta não muda', accRow(C.id).guest === 1 && accRow(C.id).google_sub === null && accRow(X.id).google_sub === '8880001'
      && !!db.characterByAccount(C.id) && db.characterByAccount(X.id).name === 'Xis Google');
    r = await T.req('POST', '/api/auth/google/finish', { code: sw });
    check('trocar para a conta que já existe: o código entra nela', r.status === 200 && r.json.created === false && r.json.account.username === X.username);
    r = await T.req('POST', '/api/auth/google/finish', { code: sw });
    check('o código de trocar vale uma vez só', r.status === 400);

    section('Excluir a conta de convidado pelo jogo');
    const D = await newGuest('Dani Convidada');
    r = await T.req('POST', '/api/account/delete', { confirm: 'Outro Nome' }, D.token);
    check('sem o nome do personagem: não apaga', r.status === 400 && !!db.accountById(D.id));
    r = await T.req('POST', '/api/account/delete', { confirm: 'dani convidada' }, D.token);
    check('com o nome do personagem: apaga o convidado (conta, personagem e sessões)', r.status === 200 && !db.accountById(D.id) && !db.characterByAccount(D.id) && !sessionOf(D.id));

    section('Limpeza: convidado sem vínculo e sem jogar há 90 dias');
    const old = await newGuest('Velho Convidado');
    const recent = await newGuest('Novo Convidado');
    const online = await newGuest('Ligado Convidado');
    await T.online(online);
    const setSeen = (id, t) => db.raw.prepare('UPDATE accounts SET last_seen = ? WHERE id = ?').run(t, id);
    setSeen(old.id, Date.now() - 89 * DAY);
    setSeen(recent.id, Date.now() - 10 * DAY);
    setSeen(online.id, Date.now() - 200 * DAY);
    setSeen(X.id, Date.now() - 400 * DAY);   // conta Google parada há muito tempo
    setSeen(C.id, Date.now() - 30 * DAY);    // o convidado do conflito (continua sem vínculo)
    let n = T.srv.purgeGuests(Date.now());
    check('com 89 dias parado o convidado fica', !!db.accountById(old.id) && n === 0, 'apagados: ' + n);
    n = T.srv.purgeGuests(Date.now() + 2 * DAY);   // relógio de mentira: dois dias depois
    check('com 91 dias parado é apagado (conta, personagem e progresso)', !db.accountById(old.id) && !db.characterByAccount(old.id) && !db.loadPlayer(old.id) && n === 1, 'apagados: ' + n);
    check('o convidado que jogou há pouco fica', !!db.accountById(recent.id) && !!db.accountById(C.id));
    check('o convidado que está no mundo agora fica (mesmo com o último acesso antigo)', !!db.accountById(online.id));
    check('conta com a conta Google nunca é apagada pela limpeza (nem parada há 400 dias)', !!db.accountById(X.id) && !!db.accountById(G.id));
    n = T.srv.purgeGuests(Date.now() + 200 * DAY);
    check('mais tarde, todo convidado parado (fora do mundo) sai, e nenhuma conta com a conta Google', !db.accountById(recent.id) && !db.accountById(C.id) && !!db.accountById(online.id)
      && !!db.accountById(X.id) && !!db.accountById(G.id) && !!db.accountById(A.id), 'apagados: ' + n);

    section('Bilhete vencido e limite de contas novas');
    const T2 = await startServer(Object.assign({ authLimit: 4, googleTicketMs: 40 }, F.opts));
    try {
      r = await T2.req('POST', '/api/auth/guest', {});
      const tok = r.json.token;
      r = await T2.req('POST', '/api/auth/google/link-ticket', {}, tok);
      await sleep(120);
      g = await googleFlow(T2.base, F, { mode: 'link', ticket: r.json.ticket, sub: '9990001' });
      check('bilhete vencido (2 minutos em produção): recusado', g.err === 'vinculo' && !g.code, g.back);
      r = await T2.req('POST', '/api/auth/guest', {});
      check('dentro do limite, outro convidado nasce', r.status === 200);
      r = await T2.req('POST', '/api/auth/guest', {});
      check('muitas contas de convidado do mesmo IP: 429', r.status === 429);
    } finally { T2.close(); }

    section('Produção (sem modo dev)');
    const prod = createServer({ port: 0, host: '127.0.0.1', dbPath: ':memory:', dev: false, contentDir: T.dir });
    await new Promise((res) => prod.server.listen(0, '127.0.0.1', res));
    const pbase = 'http://127.0.0.1:' + prod.server.address().port;
    const post = (p, body, token) => fetch(pbase + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body) });
    r = await post('/api/auth/dev', { username: 'ana' });
    check('login de teste continua desligado em produção', r.status === 404);
    r = await post('/api/auth/guest', {});
    const pj = await r.json();
    check('o convidado existe em produção (mesmo sem a conta Google configurada)', r.status === 200 && pj.account.guest === true);
    r = await post('/api/auth/google/link-ticket', {}, pj.token);
    check('sem GOOGLE_CLIENT_ID/SECRET, o vínculo avisa que não está configurado (503)', r.status === 503);
    r = await post('/api/cmd', { cmd: 'market.create', args: {} }, pj.token);
    check('e as travas valem em produção', r.status === 403 && (await r.json()).need === 'link');
    prod.server.close();

    section('Contas de antes da v0.40 (usuário e senha) viram convidadas');
    const { openDb } = require('../server/db');
    const fs = require('fs'), os = require('os'), path = require('path');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'beast-migra-'));
    const file = path.join(dir, 'antigo.db');
    let antigo = openDb(file);
    const total = antigo.raw.prepare('PRAGMA user_version').get().user_version;
    // o banco como estava antes da migração 10 (as que vêm depois dela, como a 11 do Ranqueado, rodam de novo sem mudar
    // nada): uma conta de senha (sem conta Google), uma com conta Google
    antigo.raw.exec('PRAGMA user_version = 9');
    const t0 = Date.now() - 3 * DAY;
    const legado = Number(antigo.raw.prepare('INSERT INTO accounts (username, pass_hash, created, last_login) VALUES (?, ?, ?, ?)').run('Samu', 'scrypt$x', t0, t0).lastInsertRowid);
    const visto = Number(antigo.raw.prepare('INSERT INTO accounts (username, pass_hash, created, last_seen) VALUES (?, ?, ?, ?)').run('Bia', 'scrypt$x', t0, t0 + DAY).lastInsertRowid);
    const comGoogle = Number(antigo.raw.prepare('INSERT INTO accounts (username, pass_hash, created, google_sub) VALUES (?, ?, ?, ?)').run('jogador_abcdef', '', t0, 'sub-123').lastInsertRowid);
    antigo.close();
    antigo = openDb(file);
    const linha = (id) => antigo.raw.prepare('SELECT guest, google_sub, last_seen FROM accounts WHERE id = ?').get(id);
    check('a migração nova roda uma vez (versão do banco no fim da lista)', antigo.raw.prepare('PRAGMA user_version').get().user_version === total);
    check('conta de senha sem conta Google vira convidada (pode vincular)', linha(legado).guest === 1 && linha(legado).google_sub === null);
    check('... e os 90 dias contam a partir de agora (sem último acesso)', near(linha(legado).last_seen, Date.now()));
    check('quem já tinha último acesso guarda o dele', linha(visto).guest === 1 && linha(visto).last_seen === t0 + DAY);
    check('conta com conta Google não muda', linha(comGoogle).guest === 0 && linha(comGoogle).google_sub === 'sub-123');
    antigo.close();
    fs.rmSync(dir, { recursive: true, force: true });
  } catch (e) {
    S.fail++;
    console.log('ERRO', e);
  } finally {
    T.close();
    F.close();
  }
  console.log(`\n${S.pass} passaram, ${S.fail} falharam`);
  process.exitCode = S.fail ? 1 : 0;
  setTimeout(() => process.exit(process.exitCode), 300).unref();
})();
