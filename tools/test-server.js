// =============================================================
// Testes do servidor autoritativo (Node, sem navegador).
// Sobe o servidor com banco em memória e uma CÓPIA do conteúdo do
// mundo, joga pela API e pelo WebSocket como aparelhos fariam (vários
// jogadores ao mesmo tempo) e tenta trapacear de vários jeitos.
// Uso:  node tools/test-server.js
// =============================================================
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const vm = require('vm');
const http = require('http');
const { createServer } = require('../server/index.js');
const { fakeGoogle, googleFlow } = require('./test-lib');

let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FALHA ' + name + (info ? '  -> ' + info : '')); }
}
function section(t) { console.log('\n' + t); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// "aparelho": carrega o código compartilhado à parte, como o navegador faria
const client = vm.createContext({ console });
for (const f of ['js/util.js', 'js/data/elements.js', 'js/data/traits.js', 'js/data/abilities.js', 'js/data/families.js', 'js/data/racial.js', 'js/data/biomes.js', 'js/data/items.js', 'js/data/world.js', 'js/monster.js', 'js/battle.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), client, { filename: f });
}
const C = vm.runInContext('({ Battle, runToEnd, battleChecksum, SIM_DT, ECONOMY, WORLD_SPEED, pathTimes, monsterRole, battleGold, questLevelRewards, CAPTURE_MAX_LEVEL, computeStats, FAMILIES })', client);
// reproduz como o aparelho: com visual e alguns quadros extras depois do fim
// (bando: na revanche só volta o escolhido para docilizar — pick)
function replay(setup, refights, pick) {
  const b = new C.Battle(JSON.parse(JSON.stringify(setup)));
  C.runToEnd(b);
  for (let k = 0; k < 80; k++) b.update(C.SIM_DT);
  for (let i = 0; i < (refights || 0); i++) {
    b.refight(C.ECONOMY.refightHpFrac, setup.mode === 'pack' ? pick || 0 : undefined);
    C.runToEnd(b);
    for (let k = 0; k < 150; k++) b.update(C.SIM_DT);
  }
  return b;
}

// cópia do conteúdo do mundo (os testes gravam mapas pelo editor sem mexer no projeto)
const CONTENT = fs.mkdtempSync(path.join(os.tmpdir(), 'beast-conteudo-'));
fs.cpSync(path.join(__dirname, '..', 'conteudo'), CONTENT, { recursive: true });
// NPC de teste que dá um presente (para conferir que presente de diálogo sai uma vez só)
{
  const vila = JSON.parse(fs.readFileSync(path.join(CONTENT, 'mapas', 'vila.json'), 'utf8'));
  vila.npcs.push({ id: 'teste_presente', x: vila.spawn[0] - 2, y: vila.spawn[1], dir: 's' });
  fs.writeFileSync(path.join(CONTENT, 'mapas', 'vila.json'), JSON.stringify(vila));
  const npcs = JSON.parse(fs.readFileSync(path.join(CONTENT, 'npcs.json'), 'utf8'));
  npcs.teste_presente = { name: 'Testador', dialogue: 'teste_presente' };
  fs.writeFileSync(path.join(CONTENT, 'npcs.json'), JSON.stringify(npcs));
  const quests = JSON.parse(fs.readFileSync(path.join(CONTENT, 'missoes.json'), 'utf8'));
  quests.teste_visita = { name: 'Teste de Visita', steps: [{ desc: 'Visite o rio', goal: { type: 'visit', map: 'rio' } }], rewards: { gold: 1 } };
  quests.teste_planicie = { name: 'Teste da Seta', steps: [{ desc: 'Vá à planície', goal: { type: 'visit', map: 'planicie' } }], rewards: { gold: 1 } };
  fs.writeFileSync(path.join(CONTENT, 'missoes.json'), JSON.stringify(quests));
  fs.writeFileSync(path.join(CONTENT, 'dialogos', 'teste_presente.json'), JSON.stringify({
    id: 'teste_presente', start: 'oi',
    nodes: {
      oi: { text: 'Tome um presente, {player}!', do: [{ gold: 10 }], choices: [
        { text: 'Obrigado', next: 'fim' },
        { text: 'Só com a missão', if: { quest: 'cap1_bosque', state: 'active' }, next: 'fim' },
        { text: 'Me leva para o rio', do: [{ teleport: { map: 'rio', x: 36, y: 31 } }] },
      ] },
      fim: { text: 'Até mais!' },
    },
  }));
}

(async () => {
  // a Google de mentira do login (tools/test-lib.js); o login de teste vale porque é modo dev sem proxy
  const F = await fakeGoogle();
  const srv = createServer(Object.assign({ port: 0, host: '127.0.0.1', dbPath: ':memory:', dev: true, authLimit: 60, cmdLimit: 100000, contentDir: CONTENT, wsLimit: 1000 }, F.opts));
  const { server, db, world, G } = srv;
  const FREE_E = 0, FREE_S = G.FREE_DIR_N / 4, FREE_W = G.FREE_DIR_N / 2;
  const content = () => srv.content();
  const VERSION = require('../package.json').version;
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
  const LOOK = { skin: 1, hair: 0, hairColor: 0, hat: 1, hatColor: 0, outfit: 0, color: 0, color2: 0, eyes: 0 };
  // conta pronta para jogar: conta (login de teste), personagem e primeiro monstro
  async function newPlayer(username, charName) {
    const r = await req('POST', '/api/auth/dev', { username });
    const token = r.json.token;
    await cmd(token, 'char.create', { name: charName, look: LOOK });
    await cmd(token, 'starter.options');
    const s = await cmd(token, 'starter.choose', { index: 0 });
    return { token, username, state: s.json.state, mon: s.json.state.team[0] };
  }
  // "aparelho" conectado ao mundo
  function connect(token, v) {
    return new Promise((resolve) => {
      const ws = new WebSocket(base.replace('http', 'ws') + '/ws');
      const c = { ws, msgs: [], closed: null, me: null, map: null };
      c.send = (o) => ws.send(typeof o === 'string' ? o : JSON.stringify(o));
      c.waitFor = async (pred, ms = 4000) => {
        const t0 = Date.now();
        let from = c.seen || 0;
        while (Date.now() - t0 < ms) {
          for (let i = from; i < c.msgs.length; i++) if (pred(c.msgs[i])) { c.seen = i + 1; return c.msgs[i]; }
          from = c.msgs.length;
          if (c.closed) return null;
          await sleep(25);
        }
        return null;
      };
      c.drain = () => { c.seen = c.msgs.length; };
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        c.msgs.push(m);
        if (m.t === 'map') { c.map = m; c.me = m.you; }
        if (m.t === 'welcome') c.me = m.you;
      };
      ws.onclose = (e) => { c.closed = { code: e.code, reason: e.reason }; };
      ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello', token, v: v || VERSION })); resolve(c); };
      ws.onerror = () => { /* onclose */ };
    });
  }
  // anda até x,y e espera chegar (tempo do caminho no servidor)
  async function walk(c, x, y) {
    c.drain();
    c.send({ t: 'go', x, y });
    const mv = await c.waitFor((m) => m.t === 'mv' && m.id === c.me);
    if (!mv) return null;
    const T = C.pathTimes(mv.p, C.WORLD_SPEED);
    await sleep(T[T.length - 1] * 1000 + 180);
    return mv.p;
  }
  async function teleport(p, c, map, x, y) {
    c.drain();
    const r = await cmd(p.token, 'dev.teleport', { map, x, y });
    const m = await c.waitFor((m) => m.t === 'map' && m.map.id === map);
    return r.status === 200 && !!m;
  }
  // célula livre ao lado de um NPC
  const npcSpot = (id) => {
    const n = content().npcs[id];
    const map = content().maps[n.map];
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1]]) {
      const x = n.x + dx, y = n.y + dy;
      if (map.grid[y * map.width + x] === 1) return { map: n.map, x, y };
    }
    return null;
  };
  let replays = 0, replaysOk = 0;
  const verify = (setup, result, refights, pick) => {
    const b = replay(setup, refights, pick);
    replays++;
    if (C.battleChecksum(b) === result.checksum && b.winner === result.winner) replaysOk++;
    return b;
  };

  try {
    section('Conteúdo do mundo');
    const ct = content();
    check('mapas, NPCs, diálogos, missões e arenas carregados', Object.keys(ct.maps).length >= 9 && Object.keys(ct.npcs).length > 5 && Object.keys(ct.quests).length >= 1 && Object.keys(ct.arenas).length >= 1);
    let r = await req('GET', '/api/health');
    check('rota de saúde responde', r.status === 200 && r.json.ok === true && r.json.version === VERSION);

    section('Contas e sessões: entrar com a conta Google (v0.40)');
    r = await req('GET', '/api/config');
    check('o servidor diz que o login com o Google está ligado (e o de teste, no modo dev sem proxy)', r.json.google === true && r.json.devLogin === true);
    let g = await googleFlow(base, F, { sub: '1110001' });
    const au = new URL(g.auth);
    check('entrar leva à página da Google (302)', g.start.status === 302 && g.auth.startsWith(F.base + '/auth?'));
    check('pede só o escopo openid (nada de e-mail, nome ou foto), com PKCE S256 e a escolha da conta',
      au.searchParams.get('scope') === 'openid' && au.searchParams.get('response_type') === 'code' && au.searchParams.get('code_challenge_method') === 'S256'
      && /^[A-Za-z0-9_-]{43}$/.test(au.searchParams.get('code_challenge') || '') && au.searchParams.get('prompt') === 'select_account' && au.searchParams.get('client_id') === F.clientId
      && (au.searchParams.get('state') || '').length >= 30 && (au.searchParams.get('nonce') || '').length >= 30, g.auth);
    check('a volta é /api/auth/google/callback no mesmo endereço', au.searchParams.get('redirect_uri') === base + '/api/auth/google/callback');
    check('o pedido fica preso ao navegador por um cookie HttpOnly e SameSite=Lax (sem Secure no http local)', /^ba_google=[A-Za-z0-9_-]{40,};/.test(g.setCookie)
      && /HttpOnly/.test(g.setCookie) && /SameSite=Lax/.test(g.setCookie) && /Path=\/api\/auth\/google/.test(g.setCookie) && !/Secure/.test(g.setCookie), g.setCookie);
    check('a volta da Google leva à tela do jogo com um código de uso único (não a sessão) e apaga o cookie', g.callback.status === 302 && g.page === '/'
      && /^[A-Za-z0-9_-]{43}$/.test(g.code || '') && /Max-Age=0/.test(g.callback.headers.get('set-cookie') || ''), g.back);
    r = await req('POST', '/api/auth/google/finish', { code: g.code });
    check('conta nova na primeira vez: sessão e um nome de usuário interno sorteado', r.status === 200 && r.json.created === true && r.json.token && r.json.token.length >= 40
      && /^jogador_[a-hj-km-np-z2-9]{6}$/.test(r.json.account.username), JSON.stringify(r.json));
    const gTok = r.json.token, gUser = r.json.account.username;
    const gRow = db.raw.prepare('SELECT google_sub, pass_hash, recovery_hash FROM accounts WHERE username = ?').get(gUser);
    check('o banco guarda só o identificador da conta Google (sem senha nem código de recuperação)', gRow.google_sub === '1110001' && gRow.pass_hash === 'google' && gRow.recovery_hash === null);
    r = await req('POST', '/api/auth/google/finish', { code: g.code });
    check('o código vale uma vez só', r.status === 400);
    g = await googleFlow(base, F, { sub: '1110001' });
    r = await req('POST', '/api/auth/google/finish', { code: g.code });
    check('a mesma conta Google entra na mesma conta (outra sessão)', r.status === 200 && r.json.created === false && r.json.account.username === gUser && r.json.token !== gTok);
    r = await req('GET', '/api/me', undefined, gTok);
    check('conta Google nova começa sem personagem e sem jogo', r.status === 200 && r.json.state === null && r.json.character === null && r.json.account.username === gUser);
    r = await cmd(gTok, 'char.create', { name: 'Gabi Google', look: LOOK });
    check('e cria o personagem (o nome que os outros jogadores veem)', r.status === 200 && r.json.character.name === 'Gabi Google');
    // o que pode dar errado na volta da Google
    g = await googleFlow(base, F, { sub: '1110002', state: 'state-inventado-que-nao-existe-0123' });
    check('state desconhecido: volta com aviso, sem código', g.page === '/' && g.err === 'sessao' && !g.code);
    g = await googleFlow(base, F, { sub: '1110002', cookie: '' });
    check('sem o cookie do pedido (outro navegador): recusado', g.err === 'sessao' && !g.code);
    g = await googleFlow(base, F, { sub: '1110002', cookie: 'ba_google=cookie-de-outro-pedido-0123456789abcdefghij' });
    check('cookie de outro pedido: recusado', g.err === 'sessao' && !g.code);
    g = await googleFlow(base, F, { error: 'access_denied' });
    check('desistiu na página da Google: volta com "cancelado"', g.page === '/' && g.err === 'cancelado' && !g.code);
    for (const [what, claims] of [['outro destinatário (aud)', { aud: 'outro-cliente.apps.googleusercontent.com' }], ['outro emissor (iss)', { iss: 'https://emissor-falso.exemplo' }],
      ['o nonce de outro pedido', { nonce: 'nonce-de-outro-pedido' }], ['a validade vencida', { exp: Math.floor(Date.now() / 1000) - 3600 }], ['o identificador vazio', { sub: '' }]]) {
      g = await googleFlow(base, F, { sub: '1110002', claims });
      check('id_token com ' + what + ': recusado', g.err === 'google' && !g.code);
    }
    F.fail = 503;
    g = await googleFlow(base, F, { sub: '1110002' });
    F.fail = 0;
    check('a Google fora do ar na troca do código: aviso, sem código', g.err === 'google' && !g.code);
    check('nenhuma volta recusada criou conta', !db.accountByGoogle('1110002'));
    // excluir pela web (exigência da Google Play): entra com a conta Google, vê a conta e confirma
    g = await googleFlow(base, F, { sub: '1110001', mode: 'delete' });
    check('excluir pela web volta para a página de exclusão', g.page === '/excluir-conta.html' && !!g.code && !g.err);
    r = await req('POST', '/api/auth/google/finish', { code: g.code });
    check('o código de excluir não serve para entrar', r.status === 400);
    r = await req('POST', '/api/auth/google/delete', { code: 'x'.repeat(43) });
    check('código inventado: recusado', r.status === 400);
    r = await req('POST', '/api/auth/google/delete', { code: g.code });
    check('primeiro mostra de quem é a conta (sem apagar nada)', r.status === 200 && r.json.found === true && r.json.name === 'Gabi Google' && !!db.accountByGoogle('1110001'));
    r = await req('POST', '/api/auth/google/delete', { code: g.code, confirm: true });
    check('confirmado: conta excluída, e a sessão dela não vale mais', r.status === 200 && !db.accountByGoogle('1110001') && (await req('GET', '/api/me', undefined, gTok)).status === 401);
    r = await req('POST', '/api/auth/google/delete', { code: g.code, confirm: true });
    check('o código de excluir vale uma vez só', r.status === 400);
    g = await googleFlow(base, F, { sub: '1110003', mode: 'delete' });
    r = await req('POST', '/api/auth/google/delete', { code: g.code });
    check('conta Google que nunca jogou: avisa e não apaga nada', r.status === 200 && r.json.found === false);
    g = await googleFlow(base, F, { sub: '1110003' });
    r = await req('POST', '/api/auth/google/delete', { code: g.code, confirm: true });
    check('o código de entrar não serve para excluir', r.status === 400);
    // login de teste (modo dev sem proxy): o resto dos testes entra por ele
    r = await req('POST', '/api/auth/dev', { username: 'ana_teste' });
    check('login de teste: cria a conta pelo nome de usuário', r.status === 200 && r.json.created === true && r.json.token && r.json.token.length >= 40, JSON.stringify(r.json));
    const tokA = r.json.token;
    r = await req('POST', '/api/auth/dev', { username: 'ANA_TESTE' });
    check('o mesmo nome (maiúsc./minúsc.) entra na mesma conta, com outra sessão', r.status === 200 && r.json.created === false && r.json.token !== tokA);
    r = await req('POST', '/api/auth/dev', { username: 'a' });
    check('nome de usuário fora do padrão recusado', r.status === 400);
    for (const p of ['/api/auth/register', '/api/auth/login', '/api/auth/recover', '/api/auth/delete', '/api/account/password', '/api/account/recovery']) {
      r = await req('POST', p, { username: 'ana_teste', password: 'segredo1', old: 'segredo1' }, tokA);
      check('sem senha: ' + p + ' não existe mais', r.status === 404 && !(r.json && r.json.token));
    }
    r = await req('GET', '/api/me');
    check('sem token: 401', r.status === 401);
    r = await req('GET', '/api/me', undefined, 'token-inventado-1234567890');
    check('token inventado: 401', r.status === 401);
    r = await req('GET', '/api/me', undefined, tokA);
    check('conta nova começa sem personagem e sem jogo', r.status === 200 && r.json.state === null && r.json.character === null && r.json.account.username === 'ana_teste');

    section('Personagem (nome único e aparência validados no servidor)');
    r = await cmd(tokA, 'starter.options');
    check('sem personagem não escolhe monstro', r.status === 409);
    r = await cmd(tokA, 'char.create', { name: 'Al', look: LOOK });
    check('nome curto recusado', r.status === 400);
    r = await cmd(tokA, 'char.create', { name: '<b>Ana</b>', look: LOOK });
    check('nome com símbolos recusado', r.status === 400);
    r = await cmd(tokA, 'char.create', { name: 'Admin Master', look: LOOK });
    check('nome reservado recusado', r.status === 400);
    // (v0.51) as palavras da equipe em qualquer parte do nome, letras de outros alfabetos e o preenchimento em branco
    let rs = [];
    for (const n of ['Oficial Admin', 'Eu Sou Sistema', 'Mod Ana', 'Equipe Beast Arena', 'OSuporte']) rs.push((await cmd(tokA, 'char.create', { name: n, look: LOOK })).status);
    check('nome com palavra da equipe no meio ou no fim: recusado', rs.every((x) => x === 400), rs.join(','));
    rs = [];
    for (const n of ['S\u0430mu', 'Ana \u0399ris', '\u3164\u3164\u3164', 'Ana\u3164\u3164', 'Ana \u0663']) rs.push((await cmd(tokA, 'char.create', { name: n, look: LOOK })).status);
    check('letras de outros alfabetos (cirílico, grego), preenchimento em branco e algarismos de outra escrita: recusados', rs.every((x) => x === 400), rs.join(','));
    r = await cmd(tokA, 'char.create', { name: 'Ana Clara', look: Object.assign({}, LOOK, { hat: 99 }) });
    check('aparência fora das opções recusada', r.status === 400);
    r = await cmd(tokA, 'char.create', { name: 'Ana Clara', look: Object.assign({}, LOOK, { extra: 1 }) });
    check('aparência com campo a mais recusada', r.status === 400);
    r = await cmd(tokA, 'char.create', { name: '  Ana   Clara ', look: LOOK });
    check('personagem criado (espaços limpos)', r.status === 200 && r.json.character.name === 'Ana Clara');
    r = await cmd(tokA, 'char.create', { name: 'Outra', look: LOOK });
    check('só um personagem por conta', r.status === 409);
    r = await req('POST', '/api/auth/dev', { username: 'bruno' });
    const tokB = r.json.token;
    r = await cmd(tokB, 'char.create', { name: 'ANA-CLARA', look: LOOK });
    check('nome igual sem acento/maiúsculas/hífen: em uso', r.status === 409);
    r = await cmd(tokB, 'char.create', { name: 'Bruno', look: LOOK });
    check('segundo personagem', r.status === 200);
    r = await cmd(tokA, 'char.look', { look: Object.assign({}, LOOK, { hair: 2 }) });
    check('troca de visual', r.status === 200 && r.json.character.look.hair === 2);

    section('Monstros iniciais (os mesmos para todos, entregues pelo servidor)');
    r = await cmd(tokA, 'battle.start', { encounterId: 'x', monsterIds: ['x'] });
    check('sem jogo não dá para lutar', r.status === 409);
    r = await cmd(tokA, 'starter.options');
    const roles = r.json.options.map((m) => C.monsterRole(m));
    check('3 iniciais nível 5: tanque, dano e suporte', r.status === 200 && r.json.options.length === 3 && r.json.options.every((m) => m.level === 5)
      && roles.includes('tank') && roles.includes('support') && roles.some((x) => ['striker', 'ranged', 'controller'].includes(x)), roles.join());
    const opt1 = JSON.stringify(r.json.options);
    r = await cmd(tokA, 'starter.choose', { name: '<img src=x>' });
    check('nome com caracteres proibidos recusado', r.status === 400);
    r = await cmd(tokA, 'starter.choose', { name: 'Rochedo' });
    check('começar cria o jogo com os três iniciais juntos (v0.41: sem tela de escolha) e dá a primeira missão', r.status === 200 && r.json.state.phase === 'playing' && r.json.monster.name === 'Rochedo'
      && Object.keys(r.json.state.monsters).length === 3 && r.json.state.team.length === 3 && r.json.team.length === 3 && r.json.state.quests[content().world.startQuest]);
    let st = r.json.state;
    const starterId = st.team[0];
    check('o inicial tem id próprio (não o do conteúdo)', !/^st_/.test(starterId));
    check('ouro e poções iniciais (com a Poção do Aprendiz do tutorial)', st.gold === C.ECONOMY.startGold && st.potions.docile === C.ECONOMY.startPotions.docile && st.potions.apprentice === 1);
    r = await cmd(tokA, 'starter.choose', {});
    check('não dá para começar de novo', r.status === 409);
    await cmd(tokB, 'starter.options');
    r = await cmd(tokB, 'starter.options');
    check('os iniciais são os mesmos para outra conta', JSON.stringify(r.json.options) === opt1);
    r = await cmd(tokB, 'starter.choose', {});
    check('starter.choose direto (sem starter.options), como o aparelho faz desde a v0.41', r.status === 200);
    const bId = r.json.state.team[0];
    check('os atributos do inicial são iguais para todos', JSON.stringify(r.json.state.monsters[bId].baseStats) === JSON.stringify(st.monsters[starterId].baseStats));
    const A = { token: tokA, username: 'ana_teste', mon: starterId };
    const B = { token: tokB, username: 'bruno', mon: bId };

    section('Mundo em tempo real: entrar e se ver');
    let c = await connect('token-falso-123');
    let m = await c.waitFor((x) => x.t === 'bye');
    check('token inválido: servidor recusa (bye auth)', m && m.reason === 'auth');
    c = await connect(tokA, '0.0.1');
    m = await c.waitFor((x) => x.t === 'bye');
    check('versão antiga do jogo: pede para atualizar (bye version)', m && m.reason === 'version');
    r = await req('POST', '/api/auth/dev', { username: 'sem_char' });
    c = await connect(r.json.token);
    m = await c.waitFor((x) => x.t === 'bye');
    check('conta sem personagem não entra no mundo (bye setup)', m && m.reason === 'setup');
    const ca = await connect(tokA);
    m = await ca.waitFor((x) => x.t === 'map');
    check('entra no mapa inicial', m && m.map.id === content().world.startMap && m.me.name === 'Ana Clara' && m.map.npcs.length > 0);
    check('o aparelho recebe o mapa sem dados internos (grade, áreas de spawn, arquivo)', m && !m.map.grid && !m.map.spawns && !m.map.file && m.map.portals.every((p) => p.to === undefined));
    const cb = await connect(tokB);
    await cb.waitFor((x) => x.t === 'map');
    check('B vê A no mapa', cb.map.players.some((p) => p.name === 'Ana Clara'));
    m = await ca.waitFor((x) => x.t === '+' && x.name === 'Bruno');
    check('A vê B chegar', !!m);
    const bEnt = cb.me;

    section('Movimento decidido pelo servidor');
    const vila = content().maps.vila;
    const start = [ca.map.me.x, ca.map.me.y];
    ca.drain(); cb.drain();
    ca.send({ t: 'go', x: 999, y: 999 });
    m = await ca.waitFor((x) => x.t === 'mv', 500);
    check('destino fora do mapa é ignorado', !m);
    // árvore/objeto: vai até o lado
    const obj = vila.objects.find((o) => G.WORLD_OBJECTS[o[0]].block !== false && Math.abs(o[1] - start[0]) + Math.abs(o[2] - start[1]) < 14 && !['house', 'clinic', 'lab', 'shop'].includes(o[0]));
    ca.send({ t: 'go', x: obj[1], y: obj[2] });
    m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me);
    const endCell = m && m.p[m.p.length - 1];
    check('tocar num objeto bloqueado leva até o lado dele', m && vila.grid[endCell[1] * vila.width + endCell[0]] === 1 && Math.max(Math.abs(endCell[0] - obj[1]), Math.abs(endCell[1] - obj[2])) <= 1);
    check('caminho só passa por células livres, de uma em uma', m && m.p.every(([x, y], i) => vila.grid[y * vila.width + x] === 1 && (i === 0 || Math.max(Math.abs(x - m.p[i - 1][0]), Math.abs(y - m.p[i - 1][1])) === 1)));
    m = await cb.waitFor((x) => x.t === 'mv' && x.id === ca.me);
    check('o outro jogador recebe o caminho', !!m);
    await sleep(C.pathTimes(m.p, C.WORLD_SPEED).pop() * 1000 + 200);
    const pos = world.presence(db.accountByName('ana_teste').id);
    check('posição no servidor = fim do caminho', pos && pos.x === endCell[0] && pos.y === endCell[1]);
    // v0.33: o aparelho anda pela previsão dele; o pedido leva um número (n) que volta no "mv". Recusado, o servidor
    // manda onde o personagem está (para a tela voltar); pedido cedo demais espera a vez em vez de se perder
    const freeAt = (x, y) => x >= 0 && y >= 0 && x < vila.width && y < vila.height && vila.grid[y * vila.width + x] === 1;
    const near3 = [];
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if ((dx || dy) && freeAt(endCell[0] + dx, endCell[1] + dy)) near3.push([endCell[0] + dx, endCell[1] + dy]);
    ca.drain();
    await sleep(100);
    ca.send({ t: 'go', x: near3[0][0], y: near3[0][1], n: 11 });
    m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me);
    check('o "mv" volta com o número do pedido (n)', m && m.n === 11);
    // uma célula sem chão livre em volta (meio de um lago ou de uma construção grande): sem caminho
    let shut = null;
    for (let y = 1; y < vila.height - 1 && !shut; y++) for (let x = 1; x < vila.width - 1; x++) {
      let any = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (freeAt(x + dx, y + dy)) any = true;
      if (!any) { shut = [x, y]; break; }
    }
    await sleep(100);
    ca.drain();
    ca.send({ t: 'go', x: shut[0], y: shut[1], n: 12 });
    const er = await ca.waitFor((x) => x.t === 'err');
    m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me && x.n === 12);
    check('pedido recusado: o erro e o lugar de verdade (mv com o número) só para quem pediu', !!er && !!m && Array.isArray(m.p) && m.p.length >= 1);
    await sleep(100);
    ca.drain();
    ca.send({ t: 'go', x: near3[1][0], y: near3[1][1], n: 13 });
    ca.send({ t: 'go', x: near3[2][0], y: near3[2][1], n: 14 });
    m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me && x.n === 14, 1000);
    check('dois pedidos em seguida: o segundo espera a vez (não se perde) e vale', !!m && m.p[m.p.length - 1][0] === near3[2][0] && m.p[m.p.length - 1][1] === near3[2][1]);
    await sleep(C.pathTimes(m.p, C.WORLD_SPEED).pop() * 1000 + 200);
    const pos2 = world.presence(db.accountByName('ana_teste').id);
    check('o servidor termina onde o último pedido mandou', pos2 && pos2.x === near3[2][0] && pos2.y === near3[2][1]);

    section('Versão do jogo (v0.45): o aparelho com outra versão não joga até atualizar');
    r = await req('POST', '/api/cmd', { cmd: 'state', args: {} }, tokA, { 'X-Game-Version': '0.0.1' });
    check('comando de um aparelho com outra versão: recusado (426, a tela inicial atualiza)', r.status === 426 && /atualizado/.test(r.json.error));
    r = await req('POST', '/api/cmd', { cmd: 'state', args: {} }, tokA, { 'X-Game-Version': VERSION });
    const r2 = await req('POST', '/api/cmd', { cmd: 'state', args: {} }, tokA);
    check('com a versão do servidor (ou sem dizer a versão): passa', r.status === 200 && r2.status === 200);

    section('Analógico livre (v0.45): o servidor dá os mesmos passos e confere o relógio');
    {
      const accA = db.accountByName('ana_teste').id, pA = { token: tokA };
      const inPortal = (x, y) => vila.portals.some((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h);
      // um campo aberto de 8x3 (sem portal) para andar
      let box = null;
      for (let y = 1; y < vila.height - 4 && !box; y++) for (let x = 1; x < vila.width - 9; x++) {
        let ok = true;
        for (let dy = 0; dy < 3 && ok; dy++) for (let dx = 0; dx < 8 && ok; dx++) if (!freeAt(x + dx, y + dy) || inPortal(x + dx, y + dy)) ok = false;
        if (ok) { box = [x, y]; break; }
      }
      const run = (x, y, k, walk) => { for (const [d, n] of k) for (let i = 0; i < n; i++) [x, y] = G.freeMove(x, y, d, G.WORLD_SPEED, walk || freeAt); return [x, y]; };
      const sx = box[0], sy = box[1] + 1;
      check('teleporte para o campo aberto', await teleport(pA, ca, 'vila', sx, sy));
      await sleep(700);
      ca.drain(); cb.drain();
      let k = [[0, 10]], end = run(sx, sy, k);
      ca.send({ t: 'stk', n: 21, k, x: end[0], y: end[1], x0: sx, y0: sy });
      m = await cb.waitFor((x) => x.t === 'mv' && x.id === ca.me);
      check('quem vê de fora recebe a posição e a direção (x, y, a), não um caminho', m && !m.p && Math.abs(m.x - end[0]) < 0.001 && m.y === sy && m.a === 0, JSON.stringify(m));
      m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me, 300);
      check('passos certos: o servidor chega ao mesmo lugar e não corrige', !m, JSON.stringify(m));
      let pz = world.presence(accA);
      check('o servidor tem o personagem na célula arredondada', pz && pz.x === Math.round(end[0]) && pz.y === sy, JSON.stringify(pz));
      // 60 passos (1,2 s) logo depois: o relógio só deixa o que deu tempo de andar
      ca.drain();
      const end2 = run(end[0], end[1], [[0, 60]]);
      ca.send({ t: 'stk', n: 22, k: [[0, 60]], x: end2[0], y: end2[1] });
      m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me && x.fix === 22);
      check('passos demais de uma vez (mais rápido do que pode): corta e manda onde o personagem está de verdade', m && m.x > end[0] + 1.5 && m.x < end2[0] - 0.8, m && m.x.toFixed(2) + ' de ' + end2[0].toFixed(2));
      let here = m ? [m.x, m.y] : end;
      // no ritmo de verdade (5 passos a cada 100 ms), nenhuma correção
      await sleep(700);
      ca.drain();
      let n = 23;
      for (let i = 0; i < 10; i++) {
        const kk = [[i < 5 ? FREE_W : FREE_E, 5]];
        here = run(here[0], here[1], kk);
        ca.send({ t: 'stk', n: n++, k: kk, x: here[0], y: here[1] });
        await sleep(100);
      }
      m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me, 300);
      check('andando no ritmo de verdade (um envio a cada 100 ms): nenhuma correção', !m, JSON.stringify(m));
      // parede: quem diz que passou por ela é corrigido (o servidor para antes dela)
      let wall = null;
      for (let y = 1; y < vila.height - 1 && !wall; y++) for (let x = 4; x < vila.width - 1; x++) {
        if (freeAt(x, y) && !freeAt(x + 1, y) && freeAt(x - 1, y) && freeAt(x - 2, y) && freeAt(x - 3, y) && ![0, 1, 2, 3].some((d) => inPortal(x - d, y))) { wall = [x, y]; break; }
      }
      check('teleporte para perto de uma parede', await teleport(pA, ca, 'vila', wall[0] - 3, wall[1]));
      await sleep(700);
      ca.drain();
      const ghost = run(wall[0] - 3, wall[1], [[0, 55]], () => true);
      ca.send({ t: 'stk', n: 40, k: [[0, 55]], x: ghost[0], y: ghost[1], x0: wall[0] - 3, y0: wall[1] });
      m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me && x.fix === 40);
      pz = world.presence(accA);
      check('atravessar a parede: o servidor para antes dela e corrige', m && Math.round(m.x) === wall[0] && pz.x === wall[0], m && m.x.toFixed(2));
      // um caminho (toque) a partir daí sai da célula arredondada, quando o relógio deixar
      ca.drain();
      ca.send({ t: 'go', x: wall[0] - 3, y: wall[1], n: 41 });
      m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me && x.n === 41);
      check('pedido de caminho depois do analógico: sai da célula arredondada', m && m.p[0][0] === wall[0] && m.p[0][1] === wall[1]);
      await sleep(C.pathTimes(m.p, C.WORLD_SPEED).pop() * 1000 + 250);
      // envio sem o ponto de partida (de antes do caminho): fica de lado
      cb.drain();
      ca.send({ t: 'stk', n: 42, k: [[0, 5]], x: wall[0] - 2.58, y: wall[1] });
      m = await cb.waitFor((x) => x.t === 'mv' && x.id === ca.me, 300);
      pz = world.presence(accA);
      check('passos sem o ponto de partida depois de um caminho (de antes dele): ficam de lado', !m && pz.x === wall[0] - 3);
      // saindo de um caminho pelo analógico: começa de onde o caminho passou (o aparelho anda um pouco na frente)
      check('teleporte para o campo aberto de novo', await teleport(pA, ca, 'vila', sx, sy));
      await sleep(400);
      ca.drain();
      ca.send({ t: 'go', x: sx + 7, y: sy, n: 50 });
      m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me && x.n === 50);
      const t0 = Date.now();
      await sleep(400);
      const along = (Date.now() - t0 - 60) / 1000 * G.WORLD_SPEED;   // onde o caminho estava há 60 ms
      const x0 = sx + along, kk = [[FREE_S, 3]], e2 = run(x0, sy, kk);
      ca.send({ t: 'stk', n: 51, k: kk, x: e2[0], y: e2[1], x0, y0: sy });
      m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me, 300);
      check('saindo de um caminho pelo analógico (de um ponto dele): segue dali, sem correção', !m, JSON.stringify(m));
      await sleep(300);
      ca.drain();
      ca.send({ t: 'go', x: sx + 7, y: sy, n: 52 });
      m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me && x.n === 52);
      await sleep(80);
      const far = m.p[m.p.length - 1];
      const e3 = run(far[0], far[1], kk);
      ca.send({ t: 'stk', n: 53, k: kk, x: e3[0], y: e3[1], x0: far[0], y0: far[1] });
      m = await ca.waitFor((x) => x.t === 'mv' && x.id === ca.me && x.fix === 53);
      check('dizendo que já está no fim do caminho (pulou o caminho): corrige para onde o servidor o tem', m && Math.abs(m.x - far[0]) > 2, m && m.x.toFixed(2));
      await sleep(600);
      // portal: andar até ele pelo analógico passa para o outro mapa
      let gate = null;
      for (const p of vila.portals) {
        if (p.requires || content().maps[p.to].challenge) continue;
        for (let px = p.x; px < p.x + p.w && !gate; px++) for (let py = p.y; py < p.y + p.h && !gate; py++) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const ax = px - dx, ay = py - dy;
            if (freeAt(ax, ay) && !inPortal(ax, ay) && freeAt(px, py)) { gate = { p, ax, ay, d: G.freeDirOf(dx, dy) }; break; }
          }
        }
        if (gate) break;
      }
      check('teleporte para o lado de um portal', await teleport(pA, ca, 'vila', gate.ax, gate.ay));
      await sleep(700);
      ca.drain();
      const ge = run(gate.ax, gate.ay, [[gate.d, 15]]);
      ca.send({ t: 'stk', n: 60, k: [[gate.d, 15]], x: ge[0], y: ge[1], x0: gate.ax, y0: gate.ay });
      m = await ca.waitFor((x) => x.t === 'map');
      check('andar pelo analógico até um portal passa para o outro mapa (' + gate.p.to + ')', m && m.map.id === gate.p.to);
      // conversa: chegar ao lado de um NPC pelo analógico vale (o servidor confere a posição dele)
      const npcs = vila.npcs.filter((q) => !q.if);
      let talk = null;
      for (const q of npcs) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const c1 = [q.x + dx, q.y + dy], c3 = [q.x + 3 * dx, q.y + 3 * dy];
          if (freeAt(...c1) && freeAt(q.x + 2 * dx, q.y + 2 * dy) && freeAt(...c3) && ![1, 2, 3].some((i) => inPortal(q.x + i * dx, q.y + i * dy))) { talk = { id: q.id, c3, d: G.freeDirOf(-dx, -dy) }; break; }
        }
        if (talk) break;
      }
      check('teleporte para 3 células de um NPC', await teleport(pA, ca, 'vila', talk.c3[0], talk.c3[1]));
      r = await cmd(tokA, 'npc.talk', { npc: talk.id });
      check('de longe, a conversa é recusada', r.status === 409);
      await sleep(700);
      const te = run(talk.c3[0], talk.c3[1], [[talk.d, 30]]);
      ca.send({ t: 'stk', n: 70, k: [[talk.d, 30]], x: te[0], y: te[1], x0: talk.c3[0], y0: talk.c3[1], end: 1 });
      await sleep(150);
      r = await cmd(tokA, 'npc.talk', { npc: talk.id });
      check('chegando ao lado pelo analógico (o NPC segura o passo), a conversa abre', r.status === 200, r.json && r.json.error);
      const before = JSON.stringify(world.presence(accA));
      ca.send({ t: 'stk', n: 71, k: [[G.FREE_DIR_N, 5]], x: 1, y: 1 });
      ca.send({ t: 'stk', n: 72, k: [[0, 61]], x: 1, y: 1 });
      ca.send({ t: 'stk', n: 73, k: 'x', x: 1, y: 1 });
      ca.send({ t: 'stk', n: 74, k: [[0, 2.5]], x: 1, y: 1 });
      await sleep(150);
      check('envio mal formado (direção fora da lista, passos demais ou quebrados, sem lista): fica de lado', JSON.stringify(world.presence(accA)) === before && !ca.closed);
    }

    section('Chat e emotes');
    ca.drain(); cb.drain();
    ca.send({ t: 'say', text: '  Olá\u0000 mundo​\u3164\u2800\u115f!  ' + 'x'.repeat(300) });
    m = await cb.waitFor((x) => x.t === 'say');
    check('mensagem chega limpa (sem caracteres de controle nem preenchimento em branco, até 140)', m && m.text.startsWith('Olá mundo!') && m.text.length <= 140 && m.name === 'Ana Clara');
    ca.send({ t: 'say', text: 'repetida' }); ca.send({ t: 'say', text: 'repetida' });
    await sleep(200);
    check('mensagem repetida em seguida é ignorada', cb.msgs.filter((x) => x.t === 'say' && x.text === 'repetida').length === 1);
    for (let i = 0; i < 6; i++) ca.send({ t: 'say', text: 'spam ' + i });
    m = await ca.waitFor((x) => x.t === 'err' && /Calma/.test(x.text));
    check('muitas mensagens seguidas: "Calma!"', !!m);
    ca.send({ t: 'emote', e: 'wave' });
    m = await cb.waitFor((x) => x.t === 'emo' && x.e === 'wave');
    check('emote chega ao outro jogador', !!m);
    ca.send({ t: 'emote', e: '<script>' });
    await sleep(150);
    check('emote inexistente é ignorado', !cb.msgs.some((x) => x.t === 'emo' && x.e === '<script>'));

    section('NPCs e conversas (validadas no servidor)');
    r = await cmd(tokA, 'npc.talk', { npc: 'curandeira' });
    check('conversar de longe: recusado', r.status === 409 && /perto/.test(r.json.error));
    r = await cmd(tokA, 'npc.talk', { npc: 'nao_existe' });
    check('NPC inexistente: 404', r.status === 404);
    r = await cmd(tokA, 'shop.buy', { potion: 'docile', qty: 1 });
    check('comprar longe do vendedor: recusado', r.status === 409);
    let spot = npcSpot('guia');
    check('teleporte (dev) até o Guia', await teleport(A, ca, spot.map, spot.x, spot.y));
    r = await cmd(tokA, 'npc.talk', { npc: 'guia' });
    check('fala com o Guia: missão "falar com o Guia" concluída na hora', r.status === 200 && r.json.dialog && r.json.notes.some((n) => /concluída/.test(n)), JSON.stringify(r.json).slice(0, 300));
    check('recompensa da missão aplicada (+1 Poção Dócil)', r.json.state.potions.docile === C.ECONOMY.startPotions.docile + 1);
    check('o Guia não entrega de novo o Atacante (a equipe já veio completa)', Object.keys(r.json.state.monsters).length === 3 && !r.json.notes.some((n) => /recebeu/.test(n)), JSON.stringify(r.json.notes));
    const dlg = r.json.dialog;
    check('diálogo com páginas e opções', dlg.text.length >= 2 && dlg.choices.length >= 1 && dlg.text[0].includes('Ana Clara'));
    r = await cmd(tokA, 'npc.choose', { i: 7 });
    check('opção inexistente: recusada', r.status === 409);
    r = await cmd(tokA, 'npc.choose', { i: 0 });
    check('aceitar a missão do Guia', r.status === 200 && r.json.state.quests.primeiros_passos && r.json.dialog === null);
    r = await cmd(tokA, 'npc.choose', { i: 0 });
    check('conversa encerrada não aceita mais escolhas', r.status === 409);
    r = await cmd(tokA, 'quests.log');
    let pp = r.json.quests.find((q) => q.id === 'primeiros_passos');
    check('diário: a primeira etapa é falar com a Curandeira', pp && !pp.done && pp.target.type === 'talk' && pp.target.npc === 'curandeira');
    spot = npcSpot('curandeira');
    await teleport(A, ca, spot.map, spot.x, spot.y);
    r = await cmd(tokA, 'npc.talk', { npc: 'curandeira' });
    check('a Curandeira dá as boas-vindas (e não entrega de novo a Suporte)', r.status === 200 && Object.keys(r.json.state.monsters).length === 3 && r.json.state.team.length === 3 && r.json.dialog && r.json.dialog.text.some((t) => /Elias/.test(t)), JSON.stringify(r.json.notes));
    const roles3 = r.json.state.team.map((id) => C.monsterRole(r.json.state.monsters[id]));
    check('equipe inicial: tanque, dano e suporte', roles3.includes('tank') && roles3.includes('support') && roles3.length === 3, roles3.join());
    await cmd(tokA, 'npc.leave');
    r = await cmd(tokA, 'npc.talk', { npc: 'curandeira' });
    check('o inicial vem uma vez só', Object.keys(r.json.state.monsters).length === 3);
    await cmd(tokA, 'npc.leave');
    r = await cmd(tokA, 'quests.log');
    pp = r.json.quests.find((q) => q.id === 'primeiros_passos');
    // (v0.44) o tutorial passa pelo Empório: comprar uma poção é a etapa seguinte
    check('diário: depois da Curandeira, comprar no Empório (o "!" no Kenji)', pp && !pp.done && pp.target.type === 'do' && pp.target.act === 'shop.buy' && pp.target.npc === 'vendedor', JSON.stringify(pp && pp.target));
    spot = npcSpot('vendedor');
    await teleport(A, ca, spot.map, spot.x, spot.y);
    r = await cmd(tokA, 'shop.buy', { potion: 'docile', qty: 1 });
    check('comprar a poção cumpre a etapa', r.status === 200 && (r.json.notes || []).some((n) => /Primeiros passos/.test(n)), JSON.stringify(r.json.notes || r.json.error));
    r = await cmd(tokA, 'quests.log');
    pp = r.json.quests.find((q) => q.id === 'primeiros_passos');
    check('diário: etapa atual, contagem e NPC/mapa alvo', pp && !pp.done && pp.count === 2 && pp.target.map === 'bosque');
    // presente de diálogo só uma vez
    spot = npcSpot('teste_presente');
    await teleport(A, ca, spot.map, spot.x, spot.y);
    const g0 = (await cmd(tokA, 'state')).json.state.gold;
    r = await cmd(tokA, 'npc.talk', { npc: 'teste_presente' });
    check('presente de diálogo (+10 ouro)', r.status === 200 && r.json.state.gold === g0 + 10);
    check('opção com condição não cumprida fica escondida', r.json.dialog.choices.length === 2 && !r.json.dialog.choices.some((x) => x.text === 'Só com a missão'));
    r = await cmd(tokA, 'npc.choose', { i: 1 });
    check('escolher opção escondida (condição falsa): recusado', r.status === 409);
    r = await cmd(tokA, 'npc.talk', { npc: 'teste_presente' });
    check('falar de novo não dá o presente de novo', r.status === 200 && r.json.state.gold === g0 + 10);
    ca.drain();
    r = await cmd(tokA, 'npc.choose', { i: 2 });
    m = await ca.waitFor((x) => x.t === 'map');
    check('efeito de diálogo: teleporte para outro mapa', r.status === 200 && m && m.map.id === 'rio' && m.me.x === 36 && m.me.y === 31);
    m = await ca.waitFor((x) => x.t === 'note', 1500);
    // curandeira
    spot = npcSpot('curandeira');
    grant('ana_teste', (p) => { p.monsters[starterId].hpFrac = 0; p.monsters[starterId].ko = true; });
    await teleport(A, ca, spot.map, spot.x, spot.y);
    r = await cmd(tokA, 'npc.talk', { npc: 'curandeira' });
    r = await cmd(tokA, 'npc.choose', { i: 0 });
    check('Curandeira cura a equipe', r.status === 200 && r.json.healed && r.json.state.monsters[starterId].hpFrac === 1 && !r.json.state.monsters[starterId].ko);
    // loja e laboratório
    spot = npcSpot('vendedor');
    await teleport(A, ca, spot.map, spot.x, spot.y);
    r = await cmd(tokA, 'npc.talk', { npc: 'vendedor' });
    r = await cmd(tokA, 'npc.choose', { i: 0 });
    check('Vendedor abre a loja', r.status === 200 && r.json.open === 'shop');
    st = (await cmd(tokA, 'state')).json.state;
    r = await cmd(tokA, 'shop.buy', { potion: 'docile', qty: -5 });
    check('quantidade negativa recusada', r.status === 400);
    r = await cmd(tokA, 'shop.buy', { potion: 'sovereign', qty: 10 });
    check('sem ouro suficiente: recusado', r.status === 409 && /Ouro/.test(r.json.error || ''));
    // v0.42: cada poção da escada só sai na loja quando o monstro mais forte do jogador chega ao nível dela
    r = await cmd(tokA, 'shop.buy', { potion: 'harmony', qty: 1 });
    check('poção de um estágio acima do monstro mais forte: recusada (v0.42)', r.status === 409 && /nível 26/.test(r.json.error || ''));
    r = await cmd(tokA, 'shop.list');
    {
      const cat = (r.json && r.json.catalog) || [];
      const of = (id) => cat.find((x) => x.id === id) || {};
      check('a lista da loja diz o nível de cada poção e quais ainda estão fechadas',
        r.status === 200 && of('harmony').level === 26 && of('harmony').locked === true && of('docile').level === 1 && !of('docile').locked && r.json.top >= 1
        && ['ethereal', 'astral', 'pack', 'divine'].every((id) => of(id).locked === true) && !cat.some((x) => /Sure$|^apprentice$|^radiant$|^primordial$/.test(x.id)));
    }
    r = await cmd(tokA, 'shop.buy', { potion: 'docile', qty: 1 });
    check('compra perto do vendedor desconta o ouro', r.status === 200 && r.json.state.gold === st.gold - 50 && r.json.state.potions.docile === st.potions.docile + 1);
    {
      // com um monstro no nível da poção, a loja vende (e o preço é o da escada)
      let keepLv = null;
      grant('ana_teste', (p) => { keepLv = p.monsters[starterId].level; p.monsters[starterId].level = 26; p.gold += 400; });
      const g0 = (await cmd(tokA, 'state')).json.state.gold;
      r = await cmd(tokA, 'shop.buy', { potion: 'harmony', qty: 1 });
      check('monstro no nível 26: a Poção Harmonia sai na loja por 400 de ouro', r.status === 200 && r.json.state.gold === g0 - 400);
      r = await cmd(tokA, 'shop.buy', { potion: 'ethereal', qty: 1 });
      check('e a Etérea (nível 38) continua fechada', r.status === 409 && /nível 38/.test(r.json.error || ''));
      grant('ana_teste', (p) => { p.monsters[starterId].level = keepLv; });
    }
    r = await cmd(tokA, 'lab.mutate', { id: starterId, slot: 'head', idx: 0 });
    check('mutação longe do laboratório: recusada', r.status === 409);
    spot = npcSpot('cientista');
    await teleport(A, ca, spot.map, spot.x, spot.y);
    st = (await cmd(tokA, 'state')).json.state;
    const newHead = (st.monsters[starterId].parts.head + 1) % 5;
    r = await cmd(tokA, 'lab.mutate', { id: starterId, slot: 'head', idx: newHead });
    check('mutação sem DNA suficiente: recusada', r.status === 409 && /DNA/.test(r.json.error || ''));
    grant('ana_teste', (p) => { p.gold = 5000; p.dna = 5000; });
    r = await cmd(tokA, 'lab.mutate', { id: starterId, slot: 'special', idx: 99 });
    check('parte inexistente recusada', r.status === 400);
    r = await cmd(tokA, 'lab.mutate', { id: starterId, slot: 'head', idx: newHead });
    check('mutação perto do Cientista troca a parte e cobra DNA (não ouro)', r.status === 200 && r.json.state.monsters[starterId].parts.head === newHead && r.json.state.stats.dnaSpent > 0 && r.json.state.gold === 5000);

    section('Monstros no mapa (estilo Wakfu)');
    // A fica fortíssima para vencer com certeza
    grant('ana_teste', (p) => { for (const id of p.team) { const mon = p.monsters[id]; mon.level = 100; mon.hpFrac = 1; mon.ko = false; } p.potions.harmony = 60; });
    // a equipe inteira (o selvagem é um Alfa: vale por 3)
    const myTeam = (await cmd(tokA, 'state')).json.state.team;
    const bosque = content().maps.bosque;
    await teleport(A, ca, 'bosque', bosque.spawn[0], bosque.spawn[1]);
    check('áreas de monstros povoadas até o máximo', ca.map.monsters.length === bosque.spawns.reduce((s, a) => s + a.max, 0), ca.map.monsters.length + ' monstros');
    check('o aparelho recebe só a aparência do monstro (não os atributos)', ca.map.monsters.every((x) => x.mon.family && !x.mon.baseStats && !x.mon.abilities && (!x.pack || x.pack.looks.every((l) => l.family && !l.baseStats && !l.abilities))));
    await teleport(B, cb, 'bosque', bosque.spawn[0], bosque.spawn[1] + 1);
    // monstros passeiam (servidor manda os caminhos)
    m = await ca.waitFor((x) => x.t === 'mmv', 12000);
    check('monstros passeiam dentro da área', m && m.p.every(([x, y]) => bosque.spawns.some((a) => x >= a.area[0] && x <= a.area[2] && y >= a.area[1] && y <= a.area[3])));
    // encontra o monstro mais perto e toca nele
    const meA = world.presence(db.accountByName('ana_teste').id);
    const mons = [...world._debug.channels.get('bosque')[0].monsters.values()].sort((a, b) => Math.hypot(a.x - meA.x, a.y - meA.y) - Math.hypot(b.x - meA.x, b.y - meA.y));
    const target = mons[0];
    // reaparecimento rápido só no teste (o normal é de dezenas de segundos)
    for (const a of bosque.spawns) a.respawn = [0, 0];
    ca.drain(); cb.drain();
    ca.send({ t: 'engage', id: target.id });
    const enc = await ca.waitFor((x) => x.t === 'enc' || x.t === 'err', 20000);
    check('tocar no monstro: anda até ele e o servidor cria o encontro', enc && enc.t === 'enc' && enc.encounter.worldMon === target.id && enc.encounter.monster.id === target.mon.id, enc && JSON.stringify(enc).slice(0, 200));
    m = await cb.waitFor((x) => x.t === 'mst' && x.id === target.id && x.st === 'fight');
    check('os outros veem o monstro "em combate"', !!m);
    cb.send({ t: 'engage', id: target.id });
    m = await cb.waitFor((x) => x.t === 'err');
    check('outro jogador não pega monstro em combate', m && /combate/.test(m.text));
    r = await cmd(tokB, 'battle.start', { encounterId: enc.encounter.id, monsterIds: [bId] });
    check('o encontro é de quem tocou (outra conta: recusado)', r.status === 409);
    r = await cmd(tokA, 'battle.start', { encounterId: enc.encounter.id, monsterIds: [starterId, starterId] });
    check('monstro repetido na equipe: recusado', r.status === 400);
    r = await cmd(tokA, 'battle.start', { encounterId: enc.encounter.id, monsterIds: [bId] });
    check('lutar com monstro de outra conta: recusado', r.status === 404);
    r = await cmd(tokA, 'battle.start', { encounterId: enc.encounter.id, monsterIds: myTeam });
    check('luta decidida no servidor (vitória com nível 100)', r.status === 200 && r.json.result.winner === 0, JSON.stringify(r.json).slice(0, 200));
    verify(r.json.battle.setup, r.json.result, 0);
    const spawnArea = bosque.spawns.find((a) => a.id === enc.encounter.spawn);
    if (spawnArea && spawnArea.arena) check('área com arena desenhada: a luta usa a arena escrita', r.json.battle.setup.arena && r.json.battle.setup.arena.id === spawnArea.arena);
    check('missão conta a vitória (1/2)', r.json.notes.some((n) => /\(1\/2\)/.test(n)), JSON.stringify(r.json.notes));
    m = await cb.waitFor((x) => x.t === 'm-' && x.id === target.id);
    check('monstro vencido some do mapa para todos', !!m);
    const again = await cmd(tokA, 'battle.start', { encounterId: enc.encounter.id, monsterIds: myTeam });
    check('o mesmo encontro não pode ser lutado duas vezes', again.status === 409);
    // docilização
    let battle = r.json.battle, res = r.json.result, refights = 0, docilized = false;
    // a chance (v0.34) pesa pela diferença de nível com o monstro mais forte de quem lutou: o servidor devolve a que usou
    const tameTop = Math.max(...battle.setup.teamA.map((x) => x.level || 1));
    const tameBonus = G.trainerFx(db.loadPlayer(db.accountByName('ana_teste').id)).docility || 0;
    let tameChecked = false;
    while (res.canDocilize && !docilized) {
      r = await cmd(tokA, 'battle.docilize', { battleId: battle.id, potion: 'harmony' });
      if (r.status !== 200) { check('docilização', false, JSON.stringify(r.json)); break; }
      if (!tameChecked) {
        tameChecked = true;
        const want = G.tameChance(battle.setup.teamB[0], tameTop, G.POTIONS.harmony.efficacy, tameBonus);
        check('a chance de docilizar é a do servidor: docilidade × diferença de nível (o mais forte da luta) × poção', Math.abs(r.json.chance - want) < 1e-12 && G.tameLevelMult(battle.setup.teamB[0].level, tameTop) === G.TAME_LEVEL.max, r.json.chance + ' x ' + want);
      }
      if (r.json.success) { docilized = true; break; }
      refights++;
      verify(battle.setup, r.json.refight, refights);
      res = r.json.refight;
    }
    check('docilizou (ou o monstro fugiu na revanche)', docilized || !res.canDocilize);
    if (docilized) check('o docilizado com poção ganha a marca da trava das trocas (m.caught); os iniciais não', r.json.monster.caught === true && Object.values(r.json.state.monsters).filter((x) => x.starter).every((x) => !x.caught), JSON.stringify({ c: r.json.monster.caught, st: Object.values(r.json.state.monsters).map((x) => [x.name, !!x.starter, !!x.caught]) }));
    m = await ca.waitFor((x) => x.t === 'm+', 3000);
    check('um monstro novo reaparece na área depois de um tempo', !!m);
    // mais lutas até a missão pedir a lição do Laboratório (as etapas contam uma de cada vez, em ordem)
    const questStep = async () => (await cmd(tokA, 'quests.log')).json.quests.find((q) => q.id === 'primeiros_passos');
    for (let i = 0; i < 14 && ['defeat', 'docilize'].includes((await questStep()).target.type); i++) {
      const me2 = world.presence(db.accountByName('ana_teste').id);
      const list = [...world._debug.channels.get('bosque')[0].monsters.values()].filter((x) => x.state !== 'fight').sort((a, b) => Math.hypot(a.x - me2.x, a.y - me2.y) - Math.hypot(b.x - me2.x, b.y - me2.y));
      ca.drain();
      await sleep(100);   // o servidor ignora pedidos de caminho a menos de 80 ms um do outro
      ca.send({ t: 'engage', id: list[0].id });
      const e2 = await ca.waitFor((x) => x.t === 'enc' || x.t === 'err', 20000);
      if (!e2 || e2.t !== 'enc') continue;
      r = await cmd(tokA, 'battle.start', { encounterId: e2.encounter.id, monsterIds: myTeam });
      if (r.status !== 200) continue;
      verify(r.json.battle.setup, r.json.result, 0);
      battle = r.json.battle; res = r.json.result; refights = 0;
      let ok = false;
      while (res.canDocilize && !ok) {
        r = await cmd(tokA, 'battle.docilize', { battleId: battle.id, potion: 'harmony' });
        if (r.status !== 200) break;
        if (r.json.success) { ok = true; break; }
        refights++;
        verify(battle.setup, r.json.refight, refights);
        res = r.json.refight;
      }
      if (res.canDocilize && !ok) await cmd(tokA, 'battle.release', { battleId: battle.id });
    }
    r = await cmd(tokA, 'quests.log');
    const ppLab = r.json.quests.find((q) => q.id === 'primeiros_passos');
    check('missão avançou até a lição do Laboratório (v0.44, com o "!" na Cientista)', ppLab && ppLab.target && ppLab.target.type === 'quest' && ppLab.target.npc === 'cientista', JSON.stringify(ppLab && ppLab.target));
    // (v0.51) docilizar muitas vezes o mesmo selvagem: cada tentativa continua a luta guardada no servidor (antes refazia a
    // luta e todas as revanches do zero e o custo crescia a cada tentativa); o resultado tem de ser o mesmo da luta
    // refeita inteira no aparelho. Na tentativa 50, mesmo vencido, ele foge. O sorteio é do servidor: a docilidade do
    // selvagem vai ao mínimo no registro (o motor da luta não a usa) e repete até as tentativas falharem
    {
      const accA = db.accountByName('ana_teste').id;
      const give = (f) => { const pl = db.loadPlayer(accA); f(pl); db.savePlayer(accA, pl, Date.now()); };
      give((pl) => { pl.potions.docile = 200; });
      const sameAsClient = (setup, out, n) => { const b = replay(setup, n, 0); return C.battleChecksum(b) === out.checksum && b.winner === out.winner; };
      const fightWild = async () => {
        const me2 = world.presence(accA);
        const list = [...world._debug.channels.get(me2.map)[0].monsters.values()].filter((x) => x.state !== 'fight').sort((a, b) => Math.hypot(a.x - me2.x, a.y - me2.y) - Math.hypot(b.x - me2.x, b.y - me2.y));
        if (!list.length) return null;
        ca.drain();
        await sleep(100);
        ca.send({ t: 'engage', id: list[0].id });
        const e2 = await ca.waitFor((x) => x.t === 'enc' || x.t === 'err', 20000);
        if (!e2 || e2.t !== 'enc') return null;
        const rr = await cmd(tokA, 'battle.start', { encounterId: e2.encounter.id, monsterIds: myTeam });
        if (rr.status !== 200 || !rr.json.result.canDocilize) return null;
        const rec = db.loadBattle(rr.json.battle.id);
        for (const w of rec.setup.teamB) w.docility = 0;
        db.saveBattle(rec);
        return rr.json.battle;
      };
      let twoOk = false, fledOk = null, tries = 0;
      while ((!twoOk || fledOk === null) && tries++ < 15) {
        const bt = await fightWild();
        if (!bt) continue;
        if (!twoOk) {
          // duas tentativas seguidas que falham: a segunda continua a luta guardada (n = revanches até aqui)
          let n = 0, same = true, out = null;
          while (n < 2) {
            r = await cmd(tokA, 'battle.docilize', { battleId: bt.id, potion: 'docile' });
            if (r.status !== 200 || r.json.success) break;
            out = r.json.refight;
            n++;
            same = same && sameAsClient(bt.setup, out, n);
            if (!out.canDocilize) break;
          }
          if (n === 2) twoOk = same ? true : 'diferente';
          if (out && out.canDocilize) await cmd(tokA, 'battle.release', { battleId: bt.id });
          if (twoOk === 'diferente') break;
          continue;
        }
        // 49 tentativas já feitas (o servidor refaz a luta uma vez) e a 50ª falha com o selvagem vencido: ele foge
        const rec = db.loadBattle(bt.id);
        rec.refights = 49;
        db.saveBattle(rec);
        r = await cmd(tokA, 'battle.docilize', { battleId: bt.id, potion: 'docile' });
        if (r.status !== 200 || r.json.success || r.json.refight.winner !== 0) continue;
        const again = await cmd(tokA, 'battle.docilize', { battleId: bt.id, potion: 'docile' });
        fledOk = r.json.refight.fled === true && r.json.refight.canDocilize === false && db.loadBattle(bt.id).status === 'escaped' && sameAsClient(bt.setup, r.json.refight, 50) && again.status === 409;
      }
      check('docilizar de novo continua a luta guardada no servidor, com o mesmo resultado da luta refeita inteira', twoOk === true, String(twoOk) + ' em ' + tries + ' lutas');
      check('na 50ª tentativa no mesmo selvagem, mesmo vencido ele foge (e não aceita mais poções)', fledOk === true, String(fledOk));
    }
    // a lição: a Nadia dá o DNA, troca de habilidade, uma estrela, um cadeado e volta a ela
    spot = npcSpot('cientista');
    await teleport(A, ca, spot.map, spot.x, spot.y);
    r = await cmd(tokA, 'npc.talk', { npc: 'cientista' });
    const labMon = r.json.state.monsters[r.json.state.team[0]];
    check('a Cientista começa a lição do Laboratório', r.status === 200 && r.json.state.quests.lab_tutorial && !r.json.state.quests.lab_tutorial.done);
    await cmd(tokA, 'npc.leave');
    const labPool = C.FAMILIES[labMon.family].parts.head[labMon.parts.head].pool;
    const labSteps = [
      await cmd(tokA, 'lab.skill', { id: labMon.id, slot: 'head', ability: labPool.find((a) => a !== labMon.abilities.special1) }),
      await cmd(tokA, 'lab.part', { id: labMon.id, slot: 'head' }),
      await cmd(tokA, 'trait.lock', { id: labMon.id, slot: 'n', lock: true }),
    ];
    r = await cmd(tokA, 'npc.talk', { npc: 'cientista' });
    await cmd(tokA, 'npc.leave');
    check('lição feita: trocar a habilidade, subir uma estrela, trancar um traço e falar com ela', labSteps.every((x) => x.status === 200) && r.json.state.quests.lab_tutorial.done, labSteps.map((x) => x.status).join(','));
    r = await cmd(tokA, 'quests.log');
    const pp2 = r.json.quests.find((q) => q.id === 'primeiros_passos');
    check('missão avançou até "falar com o Guia"', pp2 && pp2.target && pp2.target.type === 'talk' && pp2.target.npc === 'guia', JSON.stringify(pp2));
    spot = npcSpot('guia');
    await teleport(A, ca, spot.map, spot.x, spot.y);
    const st0 = (await cmd(tokA, 'state')).json.state;
    const gold0 = st0.gold;
    r = await cmd(tokA, 'npc.talk', { npc: 'guia' });
    // o prêmio sai do nível da missão (v0.36: questLevelRewards; primeiros_passos é de nível 3), com XP para a equipe
    const ppLv = C.questLevelRewards(3, true);
    // (v0.44) com a lição do Laboratório antes, os Primeiros passos podem ser a 3ª missão concluída: a conquista que vier junto soma o ouro dela
    const achGold = Object.keys((r.json.state && r.json.state.achievements) || {}).filter((id) => !(st0.achievements || {})[id]).reduce((s, id) => s + ((content().achievements[id].rewards || {}).gold || 0), 0);
    check('missão concluída ao falar com o Guia, com recompensa (pelo nível da missão)', r.status === 200 && r.json.notes.some((n) => /Primeiros passos/.test(n) && /concluída/.test(n)) && r.json.state.gold === gold0 + ppLv.gold + achGold, JSON.stringify({ gold: r.json.state && r.json.state.gold - gold0, want: ppLv.gold, achGold }));
    check('... e XP para cada monstro da equipe, pelo nível da missão', ppLv.xp > 0 && r.json.notes.some((n) => n.includes('+' + ppLv.xp + ' XP para cada monstro da equipe')), JSON.stringify(r.json.notes));
    check('o Guia oferece a próxima missão (capítulo 1)', r.json.dialog && r.json.dialog.node === 'cap1_oferta');
    await cmd(tokA, 'npc.choose', { i: 0 });
    grant('ana_teste', (p) => { p.quests.teste_visita = { step: 0, n: 0, started: Date.now() }; });
    ca.drain();
    await teleport(A, ca, 'rio', 36, 31);
    m = await ca.waitFor((x) => x.t === 'note', 2000);
    check('missão de visitar: entrar no mapa conta a etapa', m && m.notes.some((n) => /Teste de Visita/.test(n)));
    // soltar o encontro devolve o monstro ao mapa
    await teleport(A, ca, 'bosque', bosque.spawn[0], bosque.spawn[1]);
    const me3 = world.presence(db.accountByName('ana_teste').id);
    const list3 = [...world._debug.channels.get('bosque')[0].monsters.values()].filter((x) => x.state !== 'fight').sort((a, b) => Math.hypot(a.x - me3.x, a.y - me3.y) - Math.hypot(b.x - me3.x, b.y - me3.y));
    ca.drain(); cb.drain();
    ca.send({ t: 'engage', id: list3[0].id });
    const e3 = await ca.waitFor((x) => x.t === 'enc', 20000);
    r = await cmd(tokA, 'encounter.leave');
    m = await cb.waitFor((x) => x.t === 'mst' && x.id === list3[0].id && x.st === '');
    check('fugir do encontro: o monstro volta a ficar livre', e3 && r.status === 200 && !!m);
    r = await cmd(tokA, 'battle.start', { encounterId: e3 && e3.encounter.id, monsterIds: myTeam });
    check('encontro abandonado não vale mais', r.status === 409);
    // bando: um monstro do mapa vira um bando de 4 (como se tivesse nascido assim)
    {
      const G = require('../server/shared').loadShared();
      await teleport(A, ca, 'bosque', bosque.spawn[0], bosque.spawn[1]);
      const me4 = world.presence(db.accountByName('ana_teste').id);
      const pm = [...world._debug.channels.get('bosque')[0].monsters.values()].filter((x) => x.state !== 'fight').sort((a, b) => Math.hypot(a.x - me4.x, a.y - me4.y) - Math.hypot(b.x - me4.x, b.y - me4.y))[0];
      const P = JSON.parse(JSON.stringify(G.generatePack({ family: 'canine', level: pm.mon.level, biome: 'forest', n: 4, rng: G.makeRng(77) })));
      pm.mon = P[0]; pm.pack = P.slice(1);
      // daqui em diante a área só dá bandos de caninos (para conferir o reaparecimento)
      const orig = bosque.spawns.map((a) => [a.packs, a.families]);
      for (const a of bosque.spawns) { a.packs = 1; a.families = { canine: 1 }; }
      ca.drain(); await sleep(100);
      ca.send({ t: 'engage', id: pm.id });
      const e4 = await ca.waitFor((x) => x.t === 'enc' || x.t === 'err', 20000);
      check('bando: o encontro traz o bando inteiro (o líder primeiro)', e4 && e4.t === 'enc' && e4.encounter.pack && e4.encounter.pack.length === 4 && e4.encounter.pack[0].id === P[0].id && e4.encounter.monster.id === P[0].id);
      r = await cmd(tokA, 'battle.start', { encounterId: e4 && e4.encounter.id, monsterIds: myTeam });
      const su = r.json.battle && r.json.battle.setup;
      check('bando: luta no modo bando, todos contra a equipe (sem Alfa)', r.status === 200 && su.mode === 'pack' && su.teamB.length === 4 && su.alpha === undefined && su.pack != null);
      verify(su, r.json.result, 0);
      const E = C.ECONOMY;
      check('bando: rende ' + E.packMult + ' Alfa do nível do bando (v0.42; não 4 vezes mais)', r.json.result.rewards.gold <= Math.round(C.battleGold(Math.max(...su.teamB.map((m) => m.level)), 'wild') * E.wildAlphaMult * E.packMult) + 1
        && r.json.result.rewards.gold >= Math.floor(C.battleGold(Math.min(...su.teamB.map((m) => m.level)), 'wild') * E.wildAlphaMult * E.packMult) - 1, String(r.json.result.rewards.gold));
      const prw = r.json.result.rewards;
      check('vitória: pontos do Passe de Temporada e onde o jogador está no passe (a tela mostra quanto falta, v0.30)', prw.passXp > 0 && !!prw.pass && prw.pass.per > 0 && prw.pass.tiers === 30 && prw.pass.xp >= prw.passXp && prw.pass.tier === Math.floor(prw.pass.xp / prw.pass.per),
        JSON.stringify({ passXp: prw.passXp, pass: prw.pass }));
      check('bando 5 ou mais níveis abaixo do mais fraco da equipe (nível 100): vitória sem XP', r.json.result.winner === 0 && prw.xp.every((x) => x.amount === 0) && prw.xpLevel && prw.xpLevel.mult === 0 && prw.xpLevel.min === 100,
        JSON.stringify({ xp: prw.xp, xpLevel: prw.xpLevel }));
      m = await ca.waitFor((x) => x.t === 'm+', 3000);
      check('reaparece um bando (a área pede bandos): o mapa mostra o líder e 2 companheiros', m && m.pack && m.pack.n >= 3 && m.pack.n <= 6 && m.pack.looks.length === 2 && m.pack.name === 'Matilha', m && JSON.stringify(m.pack));
      // docilização: escolhe o terceiro do bando; na revanche só ele volta
      let bat = r.json.battle, rs = r.json.result, rf = 0, got = null, onlyPicked = true;
      while (rs.canDocilize && !got) {
        r = await cmd(tokA, 'battle.docilize', { battleId: bat.id, potion: 'harmony', pick: 2 });
        if (r.status !== 200) break;
        if (r.json.success) { got = r.json.monster; break; }
        rf++;
        verify(bat.setup, r.json.refight, rf, 2);
        if (r.json.refight.fighters.some((f) => f.side === 1 && !f.ko && f.uid !== P[2].id)) onlyPicked = false;
        rs = r.json.refight;
      }
      check('bando: docilizou o escolhido (ou ele fugiu na revanche)', (got && got.name === P[2].name) || !rs.canDocilize);
      check('bando: na revanche só o escolhido volta', onlyPicked);
      bosque.spawns.forEach((a, i) => { a.packs = orig[i][0]; a.families = orig[i][1]; });
    }
    r = await cmd(tokA, 'world.recall');
    m = await ca.waitFor((x) => x.t === 'map' && x.map.id === content().world.recallMap);
    check('voltar à vila', r.status === 200 && !!m);

    section('Treinadores (NPCs)');
    const trainerId = Object.keys(content().npcs).find((id) => content().npcs[id].trainer && content().npcs[id].map === 'rio' && content().npcs[id].dialogue === 'treinador');
    spot = npcSpot(trainerId);
    await teleport(A, ca, spot.map, spot.x, spot.y);
    r = await cmd(tokA, 'npc.talk', { npc: trainerId });
    check('treinador desafia', r.status === 200 && r.json.dialog.node === 'desafio');
    r = await cmd(tokA, 'npc.choose', { i: 0 });
    check('aceitar o desafio cria o encontro com a equipe do treinador', r.status === 200 && r.json.encounter && r.json.encounter.kind === 'trainer' && r.json.encounter.team.length >= 1);
    const tEnc = r.json.encounter;
    r = await cmd(tokA, 'battle.start', { encounterId: tEnc.id, monsterIds: myTeam });
    check('luta contra treinador', r.status === 200 && [0, 1].includes(r.json.result.winner));
    verify(r.json.battle.setup, r.json.result, 0);
    if (content().npcs[trainerId].arena) check('treinador com arena desenhada: a luta usa a arena escrita', r.json.battle.setup.arena && r.json.battle.setup.arena.id === content().npcs[trainerId].arena);
    const tSetup = r.json.battle.setup;
    const tTier = G.regionTier(tEnc.biome);
    check('tática: jogador 3, treinador pelo nível da região (+1 se for líder)', tSetup.tactics[0] === 3 && tSetup.tactics[1] === Math.min(3, tTier + (tEnc.leader ? 1 : 0)) && tSetup.alpha == null,
      JSON.stringify(tSetup.tactics));
    const tw = r.json.result.winner === 0;
    r = await cmd(tokA, 'npc.talk', { npc: trainerId });
    check('depois de vencer, o treinador oferece revanche', !tw || r.json.dialog.node === 'revanche');
    if (tw) {
      r = await cmd(tokA, 'npc.choose', { i: 0 });
      check('a revanche traz a mesma equipe (o treinador é sempre o mesmo)', r.status === 200 && r.json.encounter &&
        r.json.encounter.team.map((x) => x.name + x.traits.join('+')).join() === tEnc.team.map((x) => x.name + x.traits.join('+')).join());
      // revanche: metade da experiência (e do ouro e do DNA). Dois monstros bem acima do treinador para vencer e o
      // mais fraco no nível do monstro mais fraco dele (XP inteira pela diferença de nível); tudo volta depois
      const keep = {};
      const tMin = Math.min(...r.json.encounter.team.map((x) => x.level));
      grant('ana_teste', (p) => myTeam.forEach((id, i) => { const x = p.monsters[id]; keep[id] = [x.level, x.xp]; x.level = i === 0 ? tMin : Math.max(x.level, 30); x.xp = 0; x.hpFrac = 1; x.ko = false; }));
      const rr = await cmd(tokA, 'battle.start', { encounterId: r.json.encounter.id, monsterIds: myTeam });
      const rw = rr.status === 200 && rr.json.result.winner === 0 ? rr.json.result.rewards : null;
      const teamB = rr.status === 200 ? rr.json.battle.setup.teamB : [];
      const share = G.xpShare(teamB.reduce((s, x) => s + G.xpForEnemy(x.level) * G.levelXpMult(tMin, x.level), 0) * G.ECONOMY.xpTrainerMult * G.ECONOMY.rematchXpMult, myTeam.length);
      check('revanche contra treinador: metade da experiência', rw && !rw.firstWin && !rw.xpLevel && share > 0 && rw.xp.length === myTeam.length && rw.xp.every((x) => x.amount === Math.round(share) || x.amount === Math.round(share * G.ECONOMY.xpKoMult)),
        JSON.stringify(rw ? { xp: rw.xp.map((x) => x.amount), share, xpLevel: rw.xpLevel } : rr.json));
      grant('ana_teste', (p) => { for (const id of myTeam) { const x = p.monsters[id]; x.level = keep[id][0]; x.xp = keep[id][1]; } });
      await cmd(tokA, 'encounter.leave');
    }
    // os antagonistas dos capítulos são líderes: um nível de tática acima e equipe montada com estratégia
    const leaderId = Object.keys(content().npcs).find((id) => content().npcs[id].trainer && content().npcs[id].trainer.leader && content().npcs[id].trainer.team);
    check('há treinadores líderes no conteúdo (antagonistas dos capítulos)', !!leaderId);

    section('XP pela diferença de nível');
    {
      // selvagens do rio, um de cada vez; a equipe é montada em volta do nível de cada um: o mais fraco que luta decide
      // a XP (d = nível do inimigo - nível dele) e os outros dois ficam bem acima, para vencer com certeza
      const rio = content().maps.rio;
      await teleport(A, ca, 'rio', rio.spawn[0], rio.spawn[1]);
      const keep = {};
      grant('ana_teste', (p) => { for (const id of myTeam) { const x = p.monsters[id]; keep[id] = [x.level, x.xp]; x.level = 100; x.hpFrac = 1; x.ko = false; } });
      const fightAt = async (d) => {
        const me = world.presence(db.accountByName('ana_teste').id);
        // os mais perto primeiro; peixe na água funda e monstro de ilha só se alcançam de barco (v0.29): o servidor
        // recusa e o teste tenta o próximo
        const list = [...world._debug.channels.get('rio')[0].monsters.values()].filter((x) => x.state !== 'fight' && x.mon.level >= 7)
          .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
        let e = null;
        for (const wm of list.slice(0, 8)) {
          delete wm.pack;   // um só (o bando faz a conta por monstro: conferido no bosque)
          ca.drain();
          await sleep(100);   // o servidor ignora pedidos de caminho a menos de 80 ms um do outro
          ca.send({ t: 'engage', id: wm.id });
          e = await ca.waitFor((x) => x.t === 'enc' || x.t === 'err', 20000);
          if (!e || e.t === 'enc' || !/água/.test(e.text || '')) break;
        }
        if (!e || e.t !== 'enc') return { raw: e };
        const L = e.encounter.monster.level, weak = L - d;
        grant('ana_teste', (p) => myTeam.forEach((id, i) => { const x = p.monsters[id]; x.level = i === 0 ? weak : L + 20; x.xp = 0; x.hpFrac = 1; x.ko = false; }));
        const rr = await cmd(tokA, 'battle.start', { encounterId: e.encounter.id, monsterIds: myTeam });
        const rw = rr.status === 200 && rr.json.result.winner === 0 ? rr.json.result.rewards : null;
        // a XP de cada um: a do Alfa vezes o multiplicador da diferença, dividida entre os 3 (nocauteado: metade)
        const share = G.xpShare(G.xpForEnemy(L) * G.levelXpMult(weak, L) * G.ECONOMY.wildAlphaMult, myTeam.length);
        const amounts = rw && rw.xp.every((x) => x.amount === Math.round(share) || x.amount === Math.round(share * G.ECONOMY.xpKoMult));
        return { L, weak, rw, amounts, raw: rw ? { xp: rw.xp.map((x) => x.amount), share, xpLevel: rw.xpLevel } : rr.json };
      };
      const info = (f) => JSON.stringify(f && (f.raw || f)).slice(0, 300);
      let f = await fightAt(-5);
      check('inimigo 5 níveis abaixo do mais fraco que lutou: vitória sem XP (ouro continua) e a tela recebe o porquê',
        f && f.rw && f.rw.xp.every((x) => x.amount === 0) && f.rw.gold > 0 && f.rw.xpLevel && f.rw.xpLevel.mult === 0 && f.rw.xpLevel.min === f.weak, info(f));
      f = await fightAt(-4);
      check('4 níveis abaixo: 20% da XP', f && f.rw && f.amounts && f.rw.xpLevel && f.rw.xpLevel.mult === 0.2 && f.rw.xp.some((x) => x.amount > 0), info(f));
      f = await fightAt(3);
      check('até 5 níveis acima: XP inteira (sem aviso)', f && f.rw && f.amounts && !f.rw.xpLevel, info(f));
      f = await fightAt(6);
      check('6 níveis acima do mais fraco: 10% a menos de XP', f && f.rw && f.amounts && f.rw.xpLevel && f.rw.xpLevel.mult === 0.9 && f.rw.xpLevel.min === f.weak, info(f));
      grant('ana_teste', (p) => { for (const id of myTeam) { const x = p.monsters[id]; x.level = keep[id][0]; x.xp = keep[id][1]; x.hpFrac = 1; x.ko = false; } });
    }

    section('Peixes na água e a Dama das Águas no meio do lago (v0.29)');
    {
      const G = require('../server/shared').loadShared();
      const rio = content().maps.rio;
      await teleport(A, ca, 'rio', rio.spawn[0], rio.spawn[1]);
      const inst = world._debug.channels.get('rio')[0];
      // repõe as áreas na hora (preparação de teste) para ter bastante monstro nascido
      for (const st of inst.spawns.values()) st.due = st.due.map(() => 0);
      world._debug.tick();
      const all = [...inst.monsters.values()];
      const wet = (x, y) => rio.water[y * rio.width + x] === 1, dry = (x, y) => rio.grid[y * rio.width + x] === 1;
      const fish = all.filter((m) => m.mon.family === 'fish'), land = all.filter((m) => m.mon.family !== 'fish');
      check('no rio, todo peixe nasce na água funda e todo o resto em terra', fish.length > 0 && land.length > 0 && fish.every((m) => wet(m.x, m.y)) && land.every((m) => dry(m.x, m.y)),
        fish.length + ' peixes, ' + land.length + ' em terra');
      // peixe longe da margem (mais de ENGAGE_RANGE de qualquer terra firme): a pé não dá
      const farFromLand = (m) => { for (let dy = -G.ENGAGE_RANGE; dy <= G.ENGAGE_RANGE; dy++) for (let dx = -G.ENGAGE_RANGE; dx <= G.ENGAGE_RANGE; dx++) if (dry(m.x + dx, m.y + dy)) return false; return true; };
      // terra firme que se alcança a pé desde a chegada (as ilhas do lago só de barco)
      const reach = new Set([rio.spawn[0] + ',' + rio.spawn[1]]);
      for (const q = [rio.spawn.slice()]; q.length;) {
        const [x, y] = q.shift();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
          if (nx < 0 || ny < 0 || nx >= rio.width || ny >= rio.height || reach.has(k) || !dry(nx, ny)) continue;
          reach.add(k);
          q.push([nx, ny]);
        }
      }
      const shoreSpot = (x, y) => { for (let dy = -G.ENGAGE_RANGE; dy <= G.ENGAGE_RANGE; dy++) for (let dx = -G.ENGAGE_RANGE; dx <= G.ENGAGE_RANGE; dx++) if (reach.has((x + dx) + ',' + (y + dy))) return [x + dx, y + dy]; return null; };
      // o sorteio dos peixes muda a cada rodada: se não houver um longe e um perto da margem alcançável, leva dois
      // peixes para lá (preparação de teste; os dois param onde estão)
      const stop = (m) => { m.path = null; m.nextWander = Date.now() + 60e3; };
      let deep = fish.find(farFromLand) || null;
      let shore = fish.find((m) => m !== deep && shoreSpot(m.x, m.y)) || null;
      const cells = [];
      for (let y = 0; y < rio.height; y++) for (let x = 0; x < rio.width; x++) if (wet(x, y)) cells.push([x, y]);
      if (!deep && fish.length) { const c = cells.find(([x, y]) => farFromLand({ x, y })); deep = fish.find((m) => m !== shore); if (deep && c) { deep.x = c[0]; deep.y = c[1]; } }
      if (!shore && fish.length > 1) { const c = cells.find(([x, y]) => shoreSpot(x, y)); shore = fish.find((m) => m !== deep); if (shore && c) { shore.x = c[0]; shore.y = c[1]; } }
      check('há peixes longe e perto da margem no rio (o lago e o canal do rio)', !!deep && !!shore && farFromLand(deep) && !!shoreSpot(shore.x, shore.y) && cells.some(([x, y]) => farFromLand({ x, y })));
      if (deep) {
        stop(deep);
        ca.drain();
        await sleep(100);
        ca.send({ t: 'engage', id: deep.id });
        const e = await ca.waitFor((x) => x.t === 'enc' || x.t === 'err', 8000);
        check('peixe no meio do lago: a pé não chega (a mensagem diz que é pela água)', e && e.t === 'err' && /pela água/.test(e.text), e && (e.text || e.t));
      }
      // peixe perto da margem: enfrenta da margem (até ENGAGE_RANGE células)
      if (shore) {
        stop(shore);
        const spot = shoreSpot(shore.x, shore.y);
        await teleport(A, ca, 'rio', spot[0], spot[1]);
        stop(shore);
        ca.drain();
        await sleep(100);
        ca.send({ t: 'engage', id: shore.id });
        const e = await ca.waitFor((x) => x.t === 'enc' || x.t === 'err', 8000);
        check('peixe perto da margem: dá para enfrentar da margem', e && e.t === 'enc', e && (e.text || e.t));
        if (e && e.t === 'enc') await cmd(tokA, 'encounter.leave');
      }
      // a Dama das Águas: a pé não chega nem da margem
      const dama = content().bosses.dama_das_aguas;
      const bs = inst.bosses.get('dama_das_aguas');
      check('a Dama das Águas está na água, longe da margem', bs && wet(bs.ent.x, bs.ent.y) && dama.farWater[bs.ent.y * rio.width + bs.ent.x] === 1);
    }

    section('Seta das missões (v0.30): o próximo ponto a partir de onde o jogador está');
    {
      const Cn = content();
      const vila = Cn.maps.vila, cura = Cn.npcs.curandeira, guia = Cn.npcs.guia;
      const inside = (pt, g) => g && g.x >= pt.x && g.x < pt.x + (pt.w || 1) && g.y >= pt.y && g.y < pt.y + (pt.h || 1);
      const guideOf = async (id) => { const r = await cmd(tokA, 'quests.log'); const q = r.json.quests.find((x) => x.id === id); return q ? q.guide : undefined; };
      const keepQ = {};
      grant('ana_teste', (p) => { for (const id of ['boas_vindas', 'primeiros_passos']) keepQ[id] = p.quests[id]; p.quests.boas_vindas = { step: 0, n: 0, started: Date.now() }; p.quests.primeiros_passos = { step: 0, n: 0, started: Date.now() }; });
      await teleport(A, ca, 'vila', vila.spawn[0], vila.spawn[1]);
      let g = await guideOf('boas_vindas');
      check('alvo no mesmo mapa: a seta aponta para o NPC (Guia Elias, na vila)', !!g && g.x === guia.x && g.y === guia.y && !g.portal && guia.map === 'vila', JSON.stringify(g));
      g = await guideOf('primeiros_passos');
      const door = vila.portals.find((pt) => pt.to === cura.map);
      check('alvo dentro de um estabelecimento: a seta aponta para a porta (a Curandeira, na Casa de Cura)', !!door && !!g && g.portal === true && inside(door, g), JSON.stringify(g));
      const bq = Cn.maps.bosque;
      await teleport(A, ca, 'bosque', bq.spawn[0], bq.spawn[1]);
      g = await guideOf('boas_vindas');
      check('em outro mapa: a seta aponta para o portal do caminho de volta (bosque → vila)', !!g && g.portal === true && bq.portals.some((pt) => pt.to === 'vila' && inside(pt, g)), JSON.stringify(g));
      const rioMap = Cn.maps.rio;
      await teleport(A, ca, 'rio', rioMap.spawn[0], rioMap.spawn[1]);
      grant('ana_teste', (p) => { p.quests.teste_visita = { step: 0, n: 0, started: Date.now() }; });   // (entrar no rio cumpriria a visita)
      g = await guideOf('teste_visita');
      check('já no mapa da etapa (visitar o rio): sem seta, só o aviso "aqui"', !!g && g.here === true && g.x == null, JSON.stringify(g));
      // portal fechado pela história fica fora do caminho (rio → planície só depois do capítulo da Montanha)
      const west = rioMap.portals.find((pt) => pt.to === 'planicie');
      grant('ana_teste', (p) => { keepQ.cap4_montanha = p.quests.cap4_montanha; delete p.quests.cap4_montanha; p.quests.teste_planicie = { step: 0, n: 0, started: Date.now() }; });
      g = await guideOf('teste_planicie');
      check('portal fechado pela história não entra no caminho da seta', !!west && west.requires && !(g && inside(west, g)), JSON.stringify(g));
      grant('ana_teste', (p) => { p.quests.cap4_montanha = { step: 9, n: 0, done: true, started: 1, finished: 1 }; });
      g = await guideOf('teste_planicie');
      check('... e aberto ele entra (o caminho mais curto até a planície)', !!g && inside(west, g), JSON.stringify(g));
      grant('ana_teste', (p) => { delete p.quests.teste_planicie; });
      grant('ana_teste', (p) => { for (const id of Object.keys(keepQ)) { if (keepQ[id]) p.quests[id] = keepQ[id]; else delete p.quests[id]; } delete p.quests.teste_visita; });
    }

    section('Canais, portais e reconexão');
    await teleport(A, ca, 'vila', vila.spawn[0], vila.spawn[1]);
    await teleport(B, cb, 'vila', vila.spawn[0] + 1, vila.spawn[1]);
    cb.drain();
    ca.send({ t: 'channel', n: 2 });
    m = await ca.waitFor((x) => x.t === 'map' && x.channel === 2);
    const left = await cb.waitFor((x) => x.t === '-');
    check('trocar de canal: outra cópia do mapa (quem ficou no canal 1 deixa de ver)', m && m.channels === 2 && !!left);
    ca.drain();
    ca.send({ t: 'channel', n: 1 });
    const cool = await ca.waitFor((x) => x.t === 'err' || (x.t === 'map' && x.channel === 1));
    check('trocar de canal de novo logo em seguida: recusado, com o tempo de espera (v0.41)', cool && cool.t === 'err' && cool.chanWait > 0 && cool.chanWait <= G.CHANNEL_COOLDOWN, JSON.stringify(cool));
    world.setChannelCooldown(0);
    ca.send({ t: 'channel', n: 1 });
    await ca.waitFor((x) => x.t === 'map' && x.channel === 1);
    world.setChannelCooldown(G.CHANNEL_COOLDOWN);
    const east = vila.portals.find((p) => p.to === 'bosque');
    await teleport(A, ca, 'vila', east.x - 2, east.y + 1);
    ca.drain();
    ca.send({ t: 'go', x: east.x, y: east.y + 1 });
    m = await ca.waitFor((x) => x.t === 'map' && x.map.id === 'bosque', 5000);
    check('andar até a saída leva ao outro mapa', !!m && m.me.x === east.tx && m.me.y === east.ty);
    const aId = db.accountByName('ana_teste').id;
    const before = world.presence(aId);
    ca.ws.close();
    await sleep(300);
    check('ao sair, a posição fica gravada no progresso', db.loadPlayer(aId).world && db.loadPlayer(aId).world.map === before.map && db.loadPlayer(aId).world.x === before.x);
    const ca2 = await connect(tokA);
    m = await ca2.waitFor((x) => x.t === 'map');
    check('reconectar volta ao mesmo lugar', m && m.map.id === before.map && m.me.x === before.x && m.me.y === before.y);
    const ca3 = await connect(tokA);
    m = await ca2.waitFor((x) => x.t === 'bye');
    check('entrar em outro aparelho derruba a conexão antiga (bye other)', m && m.reason === 'other');
    await ca3.waitFor((x) => x.t === 'map');

    section('Proteções do WebSocket');
    const cx = await connect(tokB);
    await cx.waitFor((x) => x.t === 'map');
    cx.ws.send(new Uint8Array([1, 2, 3]));
    await sleep(300);
    check('mensagem binária: conexão fechada', cx.closed && cx.closed.code === 4003);
    const cy = await connect(tokB);
    await cy.waitFor((x) => x.t === 'map');
    cy.send('x'.repeat(6000));
    await sleep(300);
    check('mensagem grande demais: conexão fechada', !!cy.closed);
    const cz = await connect(tokB);
    await cz.waitFor((x) => x.t === 'map');
    for (let i = 0; i < 120; i++) cz.send({ t: 'ping', c: i });
    await sleep(400);
    check('enxurrada de mensagens: conexão fechada (limite)', cz.closed && cz.closed.code === 4008);

    section('Proteções contra trapaça (comandos)');
    r = await cmd(tokA, 'monster.rename', { id: '__proto__', name: 'Hacker' });
    check('id "__proto__" não alcança Object.prototype', r.status === 404 && ({}).name === undefined);
    r = await cmd(tokA, 'comando.que.nao.existe');
    check('comando desconhecido: 404', r.status === 404);
    r = await cmd(tokA, 'constructor');
    check('"constructor" não é comando', r.status === 404);
    r = await cmd(tokA, 'wild.explore', { biome: 'forest' });
    check('encontro aleatório por menu não existe mais (monstros vêm do mapa)', r.status === 404);
    r = await req('POST', '/api/cmd', '{"cmd": "state", "args": ', tokA);
    check('JSON quebrado: 400', r.status === 400);
    r = await req('POST', '/api/cmd', { cmd: 'state', args: { x: 'a'.repeat(70000) } }, tokA);
    check('pedido grande demais: 413', r.status === 413);
    r = await req('POST', '/api/cmd', 'cmd=state', tokA, { 'Content-Type': 'application/x-www-form-urlencoded' });
    check('só aceita JSON: 415', r.status === 415);
    r = await cmd(tokA, 'battle.start', { encounterId: 'e-falso', monsterIds: [starterId] });
    check('encontro inventado: recusado', r.status === 409);
    r = await cmd(tokA, 'monster.release', { id: bId });
    check('libertar monstro de outra conta: recusado', r.status === 404);
    r = await cmd(tokB, 'battle.docilize', { battleId: 'b' + 'x'.repeat(12), potion: 'docile' });
    check('batalha de outra conta/inexistente: 404', r.status === 404);

    section('Equipe, reserva e nomes');
    st = (await cmd(tokA, 'state')).json.state;
    check('coleção tem o inicial e os docilizados', Object.keys(st.monsters).length >= 2);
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
    r = await cmd(tokA, 'monster.rename', { id: starterId, name: 'Br\u0430sa' });
    check('(v0.51) nome de monstro com letra de outro alfabeto recusado', r.status === 400);
    r = await cmd(tokA, 'monster.rename', { id: starterId, name: 'Brasa Viçosa' });
    check('... e com acento, como sempre, aceito', r.status === 200 && r.json.state.monsters[starterId].name === 'Brasa Viçosa');
    r = await cmd(tokA, 'monster.rename', { id: starterId, name: 'Brasa Viva' });
    // desde a v0.41 a conta começa com os três iniciais: liberta os outros e o último fica
    const stB = (await cmd(tokB, 'state')).json.state;
    let freed = 0;
    for (const id of stB.team.concat(stB.reserve).filter((x) => x !== bId)) if ((await cmd(tokB, 'monster.release', { id })).status === 200) freed++;
    r = await cmd(tokB, 'monster.release', { id: bId });
    check('não dá para ficar sem monstros (liberta ' + freed + ', o último fica)', freed >= 2 && r.status === 409);

    section('Batalhas reproduzidas no aparelho');
    check('o aparelho reproduziu exatamente todas as lutas (' + replaysOk + '/' + replays + ')', replays > 0 && replaysOk === replays);

    section('Arena de Testes (só no modo dev)');
    r = await cmd(tokA, 'dev.sandbox.teams', { A: { source: 'random', size: 2, level: 10, family: 'fish', element: 'any', trait: 'any' }, B: { source: 'mine', size: 1 } });
    check('equipes geradas no servidor', r.status === 200 && r.json.A.length === 2 && r.json.A.every((x) => x.family === 'fish') && r.json.B.length === 1);
    const teams = r.json;
    r = await cmd(tokA, 'dev.sandbox.watch', { A: teams.A, B: teams.B, biome: 'forest', bond: 'none', arena: 'margem_do_rio' });
    check('assistir numa arena desenhada', r.status === 200 && r.json.setup.arena && r.json.setup.arena.zones.length > 0);
    const bw = replay(r.json.setup);
    check('a arena desenhada tem os objetos e zonas do arquivo', bw.zones.filter((z) => z.duration === Infinity).length === content().arenas.margem_do_rio.zones.length);
    r = await cmd(tokA, 'dev.sandbox.simulate', { n: 10, fresh: true, biome: 'river', bond: 'none', A: { source: 'random', size: 1, level: 5, family: 'any', element: 'any', trait: 'any' }, B: { source: 'random', size: 1, level: 5, family: 'any', element: 'any', trait: 'any' } });
    check('simulação em massa no servidor', r.status === 200 && r.json.sim.n === 10);
    r = await cmd(tokA, 'dev.sandbox.watch', { A: [{ family: '__proto__' }], B: [], biome: 'forest', bond: 'none' });
    check('monstro inválido na Arena de Testes recusado', r.status === 400);

    section('Editor de conteúdo (só modo dev, só neste computador)');
    r = await req('GET', '/api/dev/content/maps');
    check('lista os mapas', r.status === 200 && r.json.list.includes('vila'));
    r = await req('GET', '/api/dev/content/maps/vila');
    const vilaData = r.json.data;
    const bad = JSON.parse(JSON.stringify(vilaData));
    bad.portals[0].to = 'mapa_que_nao_existe';
    const fileBefore = fs.readFileSync(path.join(CONTENT, 'mapas', 'vila.json'), 'utf8');
    r = await req('POST', '/api/dev/content/maps/vila', { data: bad });
    check('mapa com problema: recusado com a lista de problemas e nada gravado', r.status === 422 && r.json.problems.some((p) => /mapa_que_nao_existe/.test(p)) && fs.readFileSync(path.join(CONTENT, 'mapas', 'vila.json'), 'utf8') === fileBefore);
    const good = JSON.parse(JSON.stringify(vilaData));
    good.name = 'Vila Renomeada';
    ca3.drain();
    r = await req('POST', '/api/dev/content/maps/vila', { data: good });
    check('mapa válido: gravado', r.status === 200 && JSON.parse(fs.readFileSync(path.join(CONTENT, 'mapas', 'vila.json'), 'utf8')).name === 'Vila Renomeada');
    await teleport(A, ca3, 'vila', vila.spawn[0], vila.spawn[1]);
    check('o mundo recarrega o mapa na hora', ca3.map && ca3.map.map.name === 'Vila Renomeada');
    r = await req('POST', '/api/dev/content/maps/..%2Fnpcs', { data: good });
    check('nome de arquivo com caminho: recusado', r.status === 404 || r.status === 400);
    r = await req('GET', '/api/dev/content/bosses');
    const dragon = r.json && r.json.data && r.json.data.dragao_da_tormenta;
    check('chefes para o gerador de monstros: os 17 (12 e os 5 do 51 ao 100, v0.32), com modelo, família, elemento, nível e tamanho', r.status === 200 && Object.keys(r.json.data).length === 17 &&
      !!dragon && dragon.model === 'dragao_da_tormenta' && dragon.type === 'global' && dragon.family === 'mythic' && dragon.element === 'electric' && dragon.size === 2.8 &&
      Object.values(r.json.data).every((b) => b.model && b.family && b.level > 0));

    section('Arquivos servidos (lista de permissão)');
    for (const p of ['/', '/index.html', '/js/battle.js', '/js/worldart.js', '/css/style.css', '/icons/icon-192.png', '/tools/editor-mapas.html']) {
      r = await fetch(base + p);
      check('entrega ' + p, r.status === 200);
    }
    for (const p of ['/server/game.js', '/package.json', '/README.md', '/conteudo/mapas/vila.json', '/conteudo/npcs.json', '/data/beast-arena.db', '/js/../server/auth.js', '/%2e%2e/server/auth.js', '/.git/config', '/node_modules/ws/package.json', '/js/%2e%2e/%2e%2e/etc/passwd']) {
      r = await fetch(base + p);
      check('não entrega ' + p, r.status === 404);
    }
    r = await fetch(base + '/index.html');
    check('cabeçalhos de segurança (CSP, nosniff)', /script-src 'self'/.test(r.headers.get('content-security-policy') || '') && r.headers.get('x-content-type-options') === 'nosniff');

    section('Servidor de produção (sem modo dev)');
    const prod = createServer({ port: 0, host: '127.0.0.1', dbPath: ':memory:', dev: false, contentDir: CONTENT });
    await new Promise((res) => prod.server.listen(0, '127.0.0.1', res));
    const pbase = 'http://127.0.0.1:' + prod.server.address().port;
    r = await fetch(pbase + '/api/dev/content/maps');
    check('editor de conteúdo desligado', r.status === 404);
    r = await fetch(pbase + '/api/dev/content/bosses');
    check('dados dos chefes para o gerador: desligados', r.status === 404);
    r = await fetch(pbase + '/tools/editor-mapas.html');
    check('ferramentas (tools/) não são entregues', r.status === 404);
    r = await fetch(pbase + '/api/auth/dev', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'ana_teste' }) });
    check('login de teste (sem Google) não existe em produção', r.status === 404);
    const pcfg = await (await fetch(pbase + '/api/config')).json();
    check('e a tela inicial nem o oferece', pcfg.devLogin === false && pcfg.google === false);
    r = await fetch(pbase + '/api/auth/google/start', { redirect: 'manual' });
    check('sem GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET: o login avisa que não está configurado', r.status === 302 && r.headers.get('location') === '/?auth_erro=config');
    prod.server.close();
    // modo dev atrás de proxy (TRUST_PROXY=1, como na Railway): o login de teste continua desligado; com
    // GOOGLE_REDIRECT_URI, o login começa no endereço dela e, por HTTPS, o cookie do pedido é Secure
    const prox = createServer(Object.assign({ port: 0, host: '127.0.0.1', dbPath: ':memory:', dev: true, trustProxy: true, contentDir: CONTENT, googleRedirect: 'https://jogo.exemplo/api/auth/google/callback' }, F.opts));
    await new Promise((res) => prox.server.listen(0, '127.0.0.1', res));
    const xport = prox.server.address().port;
    r = await fetch('http://127.0.0.1:' + xport + '/api/auth/dev', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'ana_teste' }) });
    check('modo dev atrás de proxy (TRUST_PROXY): login de teste desligado', r.status === 404);
    const viaProxy = (host, p, extra) => new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port: xport, path: p || '/api/auth/google/start?mode=delete', headers: Object.assign({ Host: host, 'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '203.0.113.9' }, extra || {}) }, (res) => { res.resume(); resolve(res); }).on('error', reject);
    });
    // foi para a página da Google, voltando para GOOGLE_REDIRECT_URI, com o cookie Secure?
    const toGoogle = (hres) => {
      const u = new URL(hres.headers.location || 'http://x.invalid');
      const ck = [].concat(hres.headers['set-cookie'] || []).join('; ');
      return hres.statusCode === 302 && u.origin + u.pathname === F.base + '/auth' && u.searchParams.get('redirect_uri') === 'https://jogo.exemplo/api/auth/google/callback' && /Secure/.test(ck) && /HttpOnly/.test(ck);
    };
    let hres = await viaProxy('outro-endereco.exemplo');
    check('começou por outro endereço: vai antes para o de GOOGLE_REDIRECT_URI (uma vez só)', hres.statusCode === 302 && hres.headers.location === 'https://jogo.exemplo/api/auth/google/start?mode=delete&canon=1', hres.headers.location);
    hres = await viaProxy('outro-endereco.exemplo', '/api/auth/google/start?mode=delete&canon=1');
    check('se o proxy esconder o endereço, segue para a Google em vez de ficar indo e voltando', toGoogle(hres), hres.headers.location);
    hres = await viaProxy('jogo.exemplo');
    check('no endereço certo, por HTTPS: volta para GOOGLE_REDIRECT_URI e o cookie é Secure', toGoogle(hres), hres.headers.location);
    hres = await viaProxy('nome-interno.proxy', undefined, { 'X-Forwarded-Host': 'jogo.exemplo' });
    check('atrás do proxy, vale o endereço do X-Forwarded-Host', toGoogle(hres), hres.headers.location);
    hres = await viaProxy('nome-interno.proxy', undefined, { 'X-Forwarded-Host': 'site-de-fora.exemplo, jogo.exemplo' });
    check('(v0.51) com dois valores no X-Forwarded-Host, vale o último (o que o proxy pôs)', toGoogle(hres), hres.headers.location);
    prox.server.close();

    // (v0.51) atrás do proxy, os limites por IP usam o IP que o proxy viu (o X-Real-IP, que a Railway põe, ou o último
    // endereço do X-Forwarded-For); o primeiro endereço do X-Forwarded-For quem escreve é quem pede
    section('Atrás do proxy (v0.51): limites por IP, HSTS, JSON e a origem do mundo');
    const lim = createServer({ port: 0, host: '127.0.0.1', dbPath: ':memory:', dev: false, trustProxy: true, authLimit: 3, contentDir: CONTENT });
    await new Promise((res) => lim.server.listen(0, '127.0.0.1', res));
    const lbase = 'http://127.0.0.1:' + lim.server.address().port;
    const guestVia = async (headers) => (await fetch(lbase + '/api/auth/guest', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, headers), body: '{}' })).status;
    let st5 = [];
    for (let i = 0; i < 5; i++) st5.push(await guestVia({ 'X-Forwarded-For': '10.9.' + i + '.1, 198.51.100.7', 'X-Real-IP': '198.51.100.7' }));
    check('trocar o primeiro endereço do X-Forwarded-For não fura o limite de criar convidados (vale o X-Real-IP)', st5.join() === '200,200,200,429,429', st5.join());
    st5 = [];
    for (let i = 0; i < 5; i++) st5.push(await guestVia({ 'X-Forwarded-For': '10.8.' + i + '.1, 198.51.100.8' }));
    check('... nem sem o X-Real-IP (vale o último endereço do X-Forwarded-For)', st5.join() === '200,200,200,429,429', st5.join());
    st5 = [];
    for (let i = 0; i < 2; i++) st5.push(await guestVia({ 'X-Real-IP': '198.51.100.' + (20 + i) }));
    check('... e quem vem de outro IP continua entrando', st5.join() === '200,200', st5.join());
    r = await fetch(lbase + '/');
    check('atrás do proxy HTTPS, o navegador fica no HTTPS (HSTS de um ano)', /max-age=31536000/.test(r.headers.get('strict-transport-security') || ''));
    r = await fetch(base + '/');
    check('... e sem o proxy (npm run dev), sem HSTS', !r.headers.get('strict-transport-security'));
    r = await fetch(lbase + '/api/auth/google/finish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'null' });
    check('corpo JSON que não é objeto ("null"): 400, não erro do servidor', r.status === 400);
    r = await fetch(lbase + '/api/auth/google/finish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '[1]' });
    check('... nem lista', r.status === 400);
    r = await fetch(lbase + '/js/nao-existe.js');
    check('arquivo que não existe: 404 com os cabeçalhos de segurança', r.status === 404 && r.headers.get('x-content-type-options') === 'nosniff' && /frame-ancestors 'none'/.test(r.headers.get('content-security-policy') || ''));
    const wsOpen = (origin, extra) => new Promise((resolve) => {
      const w = new (require('ws'))(lbase.replace('http', 'ws') + '/ws', { headers: Object.assign(origin ? { Origin: origin } : {}, extra || {}) });
      w.on('open', () => { w.close(); resolve('aberta'); });
      w.on('unexpected-response', (q, res) => { res.resume(); resolve(res.statusCode); });
      w.on('error', () => resolve('erro'));
    });
    let wo = await wsOpen('https://site-de-fora.example');
    check('conexão do mundo vinda de um site de fora (Origin de outro endereço): recusada (403)', wo === 403, wo);
    wo = await wsOpen(lbase);
    check('... da página do próprio jogo: aceita', wo === 'aberta', wo);
    wo = await wsOpen('https://jogo.exemplo', { 'X-Forwarded-Host': 'jogo.exemplo' });
    check('... atrás do proxy, comparando com o endereço do X-Forwarded-Host: aceita', wo === 'aberta', wo);
    wo = await wsOpen(null);
    check('... e sem Origin (programas): aceita', wo === 'aberta', wo);
    lim.server.close();
    let badCfg = null;
    try { createServer({ port: 0, dbPath: ':memory:', contentDir: CONTENT, googleRedirect: 'https://jogo.exemplo/outra-coisa' }); } catch (e) { badCfg = e; }
    check('GOOGLE_REDIRECT_URI fora do padrão: o servidor nem liga (e diz qual é o certo)', !!badCfg && /GOOGLE_REDIRECT_URI/.test(badCfg.message) && /\/api\/auth\/google\/callback/.test(badCfg.message));

    section('Limite de tentativas de login');
    let limited = false;
    for (let i = 0; i < 80 && !limited; i++) {
      const s = await fetch(base + '/api/auth/google/start', { redirect: 'manual' });
      if (/auth_erro=limite/.test(s.headers.get('location') || '')) limited = true;
    }
    check('muitas tentativas de entrar com o Google: avisa para esperar', limited);
    r = await req('POST', '/api/auth/dev', { username: 'ana_teste' });
    check('o login de teste também tem limite (429)', r.status === 429);

    section('Apagar progresso e desligar');
    const cr = await connect(tokB);
    await cr.waitFor((x) => x.t === 'map');
    r = await cmd(tokB, 'account.reset');
    m = await cr.waitFor((x) => x.t === 'bye');
    check('apagar progresso tira a conta do mundo', r.status === 200 && m && m.reason === 'reset');
    const posBefore = world.presence(aId);
    world.shutdown();
    const saved = db.loadPlayer(aId).world;
    m = await ca3.waitFor((x) => x.t === 'bye');
    check('desligamento avisa os aparelhos (bye restart)', m && m.reason === 'restart');
    check('e grava a posição de todos', saved.map === posBefore.map && saved.x === posBefore.x && saved.y === posBefore.y);
    srv.shutdown();
  } catch (e) {
    fail++;
    console.log('ERRO', e);
  } finally {
    try { server.close(); } catch (e) { /* já fechado */ }
    try { F.close(); } catch (e) { /* já fechado */ }
    fs.rmSync(CONTENT, { recursive: true, force: true });
  }
  console.log(`\n${pass} passaram, ${fail} falharam`);
  process.exitCode = fail ? 1 : 0;
  setTimeout(() => process.exit(process.exitCode), 300).unref();
})();
