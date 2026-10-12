// =============================================================
// Testes dos eventos (v0.31): calendário, a Minhoca Dourada na pesca, o mini game de pesca conferido no
// servidor (que joga de novo com os toques), a trilha grátis e premium, a compra do premium e a Grande
// Fênix no Passe de Temporada. Sobe o servidor com uma cópia do conteúdo em que o festival começa hoje.
// Uso: node tools/test-eventos.js
// =============================================================
'use strict';
const fs = require('fs');
const path = require('path');
const { startServer, scoreboard, sleep } = require('./test-lib');

const sb = scoreboard();
const { check, section } = sb;
const DAY = 86400e3;
const today = (d = 0) => new Date(Date.now() + d * DAY).toISOString().slice(0, 10);

(async () => {
  const T = await startServer({ dev: true }, (dir) => {
    // o festival começa hoje (o teste não depende da data de verdade); minhoca só nos recursos acima de comum
    const f = path.join(dir, 'eventos.json');
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    Object.assign(j.eventos.festival_pesca, { start: today(), worm: { comum: 0, incomum: 1, raro: 1, epico: 1, lendario: 1 } });
    // outro evento que voltou há pouco: começou há 30 dias, dura 28 e volta a cada 56 (agora está fora da data)
    j.eventos.evento_volta = { name: 'Evento de Volta', kind: 'pesca', desc: 'Evento de teste.', start: today(-30), days: 28, every: 56, pointsPerTier: 100,
      product: 'passe_volta', worm: { comum: 0, incomum: 0, raro: 0, epico: 0, lendario: 0 }, tiers: [{ free: { gold: 10 } }] };
    fs.writeFileSync(f, JSON.stringify(j));
    const l = path.join(dir, 'loja.json');
    const k = JSON.parse(fs.readFileSync(l, 'utf8'));
    k.pacotes.passe_volta = { name: 'Premium de Volta', desc: 'Teste.', eventPass: 'evento_volta', price: 'R$ 1,00' };
    fs.writeFileSync(l, JSON.stringify(k));
  });
  const G = T.G;
  const EV = 'festival_pesca';
  try {
    // ---------------- calendário e lista ----------------
    section('Eventos: calendário e lista');
    const A = await T.newPlayer('ana_ev', 'Ana Evento');
    let r = await T.cmd(A.token, 'events.list');
    const fest = r.json.events.find((e) => e.id === EV), volta = r.json.events.find((e) => e.id === 'evento_volta');
    check('a lista traz o festival (ativo, termina em 28 dias, nível 0 de 20, minhocas)', r.status === 200 && fest && fest.active && fest.tiers === 20 && fest.tier === 0 && fest.worms === 0
      && Math.abs(fest.end - (Date.parse(today() + 'T00:00:00Z') + 28 * DAY)) < 1000, JSON.stringify(fest));
    check('... e o evento que volta: fora da data agora, com a data da próxima edição (every)', volta && !volta.active && Math.abs(volta.start - (Date.parse(today(-30) + 'T00:00:00Z') + 56 * DAY)) < 1000);
    r = await T.cmd(A.token, 'event.info', { id: 'evento_volta' });
    check('menu de evento fora da data: recusado', r.status === 409 && /não está acontecendo/.test(r.json.error));
    r = await T.cmd(A.token, 'event.info', { id: 'nada' });
    check('evento desconhecido: recusado', r.status === 404);
    r = await T.cmd(A.token, 'event.info', { id: EV });
    const ev0 = r.json.event;
    check('menu do festival: trilha, prêmios, minhoca e a barra pelo nível de Pescador', r.status === 200 && ev0.tiersList.length === 20 && ev0.bar === G.fishBarSize(1) && ev0.fishLv === 1 && ev0.product === 'passe_pesca' && ev0.worm.incomum === 1);
    T.grant('ana_ev', (p) => { p.events[EV].n = 0; p.events[EV].pts = 900; });
    r = await T.cmd(A.token, 'events.list');
    check('virou a edição: a trilha recomeça do zero', r.json.events.find((e) => e.id === EV).tier === 0 && (await T.state(A)).events[EV].pts === 0);

    // ---------------- a minhoca na pesca ----------------
    section('Minhoca Dourada: cai na pesca, mais fácil nos recursos raros');
    const c = await T.online(A);
    void c;
    const RC = T.content().resources;
    const inst = T.world._debug.channels.get('vila').find((i) => i.n === 1);
    const vila = T.content().maps.vila;
    const free = (x, y) => x >= 0 && y >= 0 && x < vila.width && y < vila.height && vila.grid[y * vila.width + x] === 1;
    const near = (x, y) => { for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (free(x + dx, y + dy)) return [x + dx, y + dy]; return null; };
    let seq = 0;
    const putNode = (job, rar) => {
      const taken = new Set([...inst.nodes.values()].map((n) => n.x + ',' + n.y));
      const cell = RC.vila.cells[job].find((q) => !taken.has(q[0] + ',' + q[1]) && near(q[0], q[1]));
      const n = { id: 'nev' + (++seq), job, lv: 1, rar, x: cell[0], y: cell[1], deep: false, max: 5, by: new Set(), busy: new Set(), until: Date.now() + 600e3 };
      n.item = G.resId(G.JOB_RES_POOL[job][rar][0], 1);
      inst.nodes.set(n.id, n);
      return n;
    };
    const gatherAt = async (n) => {
      const s = near(n.x, n.y);
      await sleep(110);
      await T.teleport(A, 'vila', s[0], s[1]);
      await sleep(110);
      A.c.drain();
      A.c.send({ t: 'gather', id: n.id });
      const st = await A.c.waitFor((m) => m.t === 'err' || m.t === 'gather.start', 4000);
      if (!st || st.t !== 'gather.start') return st;
      return A.c.waitFor((m) => m.t === 'gather.done' || m.t === 'gather.stop', 12000);
    };
    T.grant('ana_ev', (p) => { p.items.t_fisher_1 = 1; p.items.t_farmer_1 = 1; p.energy = { v: 200, t: Date.now() }; });
    let m = await gatherAt(putNode('fisher', 'comum'));
    check('pesca num recurso comum (chance 0 no teste): sem minhoca', m && m.t === 'gather.done' && !m.worm && !(m.state.items.minhoca_dourada > 0), JSON.stringify(m && { t: m.t, worm: m.worm, text: m.text }));
    m = await gatherAt(putNode('fisher', 'incomum'));
    check('pesca num recurso incomum (chance 1 no teste): veio a Minhoca Dourada (e o aviso no fim da coleta)', m && m.t === 'gather.done' && m.worm && m.worm.item === 'minhoca_dourada' && m.worm.event === EV && m.state.items.minhoca_dourada === 1,
      JSON.stringify(m && { t: m.t, worm: m.worm, text: m.text }));
    m = await gatherAt(putNode('farmer', 'incomum'));
    check('outras profissões não acham minhoca', m && m.t === 'gather.done' && !m.worm && m.state.items.minhoca_dourada === 1);
    await T.goToNpc(A, 'vendedor');
    r = await T.cmd(A.token, 'shop.sell', { item: 'minhoca_dourada', qty: 1 });
    check('a minhoca não se vende', r.status === 400 && /não pode ser vendido/.test(r.json.error), JSON.stringify(r.json && r.json.error));

    // ---------------- o mini game ----------------
    section('Mini game: o aparelho manda só os toques; o servidor joga de novo e decide');
    const Bp = await T.newPlayer('bia_ev', 'Bia Evento');
    r = await T.cmd(Bp.token, 'event.fish.start', { id: EV });
    check('sem minhoca: não pesca (diz onde achar)', r.status === 409 && /Minhoca Dourada/.test(r.json.error) && /coleta de pesca/.test(r.json.error));
    T.grant('bia_ev', (p) => { p.items.minhoca_dourada = 6; p.jobs.fisher = { lv: 3, xp: 0 }; });
    r = await T.cmd(Bp.token, 'event.fish.start', { id: EV });
    let sess = r.json && r.json.session;
    check('pescar gasta 1 minhoca e o servidor sorteia a fisgada (peixe, tamanho, tesouro, semente)', r.status === 200 && r.json.worms === 5 && sess && G.FISH_IDS.includes(sess.fish) && Number.isInteger(sess.seed)
      && sess.frac >= 0 && sess.frac < 1 && sess.lv === 3 && r.json.state.items.minhoca_dourada === 5);
    r = await T.cmd(Bp.token, 'event.fish.start', { id: EV });
    check('toque duplo: a segunda fisgada logo em seguida é recusada (e não gasta minhoca)', r.status === 409 && (await T.state(Bp)).items.minhoca_dourada === 5);
    // o "aparelho" joga com o piloto (segura quando o peixe está acima do meio da barra)
    const auto = (g) => { const cc = g.pos + 24, mid = g.bar + g.barH / 2; return g.t < 4 || cc < mid - 4 || (cc < mid + 10 && g.barSpeed > 1.2); };
    const playToggles = (s, ctl) => {
      const g = G.fishGame(s), toggles = [];
      let last = false;
      while (!g.done) { const want = ctl(g); if (want !== last) { toggles.push(g.t); last = want; } g.step(want); }
      return { g, toggles };
    };
    let play = playToggles(sess, auto);
    r = await T.cmd(Bp.token, 'event.fish.finish', { id: EV, session: 'outra', toggles: play.toggles });
    check('fisgada errada: recusada', r.status === 409);
    r = await T.cmd(Bp.token, 'event.fish.finish', { id: EV, session: sess.id, toggles: [5, 3] });
    check('toques inválidos: recusados (a fisgada continua valendo)', r.status === 400 && (await T.state(Bp)).events[EV].fish.id === sess.id);
    r = await T.cmd(Bp.token, 'event.fish.finish', { id: EV, session: sess.id, toggles: play.toggles });
    check('terminar antes do tempo do jogo: recusado (o mini game corre em tempo real)', r.status === 409 && /lutando/.test(r.json.error), JSON.stringify(r.json && r.json.error));
    T.grant('bia_ev', (p) => { p.events[EV].fish.t0 -= 120e3; });
    let before = (await T.state(Bp)).events[EV].pts;
    r = await T.cmd(Bp.token, 'event.fish.finish', { id: EV, session: sess.id, toggles: play.toggles });
    const res = r.json && r.json.result;
    const want = G.fishGameRun(sess, play.toggles);
    check('o resultado é o do servidor jogando de novo (pegou, quadros, tamanho, qualidade, perfeito)', r.status === 200 && JSON.stringify(res) === JSON.stringify(want) && res.caught === play.g.caught, JSON.stringify({ res, want }));
    const pts = G.fishPoints(sess.fish, want);
    check('pontos pela espécie e pela qualidade entram na trilha do festival', r.json.points.total === pts.total && r.json.gained === (want.caught ? pts.total : 0) && r.json.state.events[EV].pts === before + r.json.gained);
    const flog = (r.json.state.fishLog || {})[sess.fish];
    check('a coleção guarda a espécie, o recorde e a melhor qualidade (só do que foi pescado)', want.caught ? !!flog && flog.n === 1 && flog.best === want.size && flog.q === want.quality : !flog, JSON.stringify({ caught: want.caught, flog }));
    r = await T.cmd(Bp.token, 'event.fish.finish', { id: EV, session: sess.id, toggles: play.toggles });
    check('a mesma fisgada não termina duas vezes', r.status === 409);
    // vários peixes com o piloto: os pontos batem com a conta do servidor; sem tocar, os difíceis escapam
    let caught = 0, tries = 0, sumOk = true;
    for (let i = 0; i < 4; i++) {
      await sleep(1600);
      r = await T.cmd(Bp.token, 'event.fish.start', { id: EV });
      if (r.status !== 200) { sumOk = false; break; }
      sess = r.json.session;
      play = playToggles(sess, i === 3 ? () => false : auto);
      T.grant('bia_ev', (p) => { p.events[EV].fish.t0 -= 120e3; });
      before = (await T.state(Bp)).events[EV].pts;
      r = await T.cmd(Bp.token, 'event.fish.finish', { id: EV, session: sess.id, toggles: play.toggles });
      tries++;
      const w = G.fishGameRun(sess, play.toggles);
      if (r.json.result.caught) caught++;
      if (r.json.state.events[EV].pts !== before + (w.caught ? G.fishPoints(sess.fish, w).total : 0)) sumOk = false;
    }
    check('várias fisgadas: o resultado e os pontos sempre os do servidor', sumOk && tries === 4, caught + '/' + tries);
    await sleep(1600);
    r = await T.cmd(Bp.token, 'event.fish.start', { id: EV });
    sess = r.json.session;
    before = r.json.state.events[EV].pts;
    r = await T.cmd(Bp.token, 'event.fish.finish', { id: EV, session: sess.id, giveUp: true });
    check('desistir: o peixe escapa, sem pontos (a minhoca foi gasta)', r.status === 200 && r.json.result.caught === false && r.json.result.gaveUp && r.json.state.events[EV].pts === before && !r.json.state.items.minhoca_dourada,
      JSON.stringify(r.json && { res: r.json.result, pts: r.json.state && r.json.state.events[EV].pts, before, w: r.json.state && r.json.state.items.minhoca_dourada, err: r.json.error }));

    // ---------------- trilha, premium e prêmios únicos ----------------
    section('Trilha do festival: grátis, premium e o prêmio final');
    T.grant('bia_ev', (p) => { p.events[EV].pts = 2000; });
    r = await T.cmd(Bp.token, 'event.claim', { id: EV, tier: 0, track: 'premium' });
    check('prêmio premium sem o premium: recusado', r.status === 409);
    r = await T.cmd(Bp.token, 'event.claimAll', { id: EV });
    let s = r.json.state;
    check('pegar tudo: os 20 prêmios grátis', r.status === 200 && r.json.n === 20 && s.events[EV].claimed.free.length === 20 && !s.events[EV].claimed.premium.length);
    check('no nível final: o Traje do Mestre Pescador, a receita da Dama das Águas e o título', s.items.sk_mestre_pescador === 1 && s.items.rc_sela_dama === 1 && s.titles.includes('Mestre Pescador'));
    r = await T.cmd(Bp.token, 'event.claim', { id: EV, tier: 3, track: 'free' });
    check('o mesmo prêmio não sai duas vezes', r.status === 409);
    r = await T.cmd(Bp.token, 'store.products');
    let pack = r.json.packs.find((k) => k.id === 'passe_pesca');
    check('Loja: o premium do festival à venda (ainda não liberado)', pack && pack.eventPass === EV && !pack.bought && !pack.inactive);
    let cr = (await T.state(Bp)).crystals;
    r = await T.cmd(Bp.token, 'store.test', { product: 'passe_pesca' });
    check('compra de teste do premium: liberado nesta edição', r.status === 200 && r.json.state.events[EV].premium === true && r.json.state.crystals === cr);
    r = await T.cmd(Bp.token, 'event.claimAll', { id: EV });
    s = r.json.state;
    check('premium: os 20 prêmios premium, com a Aura das Profundezas (já em uso) e o Nome das Marés', r.status === 200 && r.json.n === 20 && s.cosmetics.owned.auraProfundezas && s.cosmetics.owned.nomeMarinho
      && s.cosmetics.aura === 'auraProfundezas' && s.titles.includes('Lenda dos Lagos'));
    cr = s.crystals;
    r = await T.cmd(Bp.token, 'store.test', { product: 'passe_pesca' });
    check('comprar o premium de novo na mesma edição: vira cristais', r.status === 200 && r.json.state.crystals === cr + 150);
    pack = (await T.cmd(Bp.token, 'store.products')).json.packs.find((k) => k.id === 'passe_pesca');
    check('... e a loja mostra "liberado"', pack.bought === true);
    r = await T.cmd(Bp.token, 'store.test', { product: 'passe_volta' });
    check('premium de um evento fora da data: vira cristais (não libera nada)', r.status === 200 && r.json.state.crystals === cr + 300 && !(r.json.state.events.evento_volta && r.json.state.events.evento_volta.premium));
    check('... e a loja avisa que está fora da data', (await T.cmd(Bp.token, 'store.products')).json.packs.find((k) => k.id === 'passe_volta').inactive === true);
    await T.online(Bp);
    await T.goToNpc(Bp, 'vendedor');
    r = await T.cmd(Bp.token, 'shop.sell', { item: 'sk_mestre_pescador', qty: 1 });
    check('traje e receita do festival presos à conta: não se vendem', r.status === 400 && (await T.cmd(Bp.token, 'shop.sell', { item: 'rc_sela_dama', qty: 1 })).status === 400, JSON.stringify(r.json && r.json.error));
    // a receita: Domador nível 1, ingredientes de nível 1
    r = await T.cmd(Bp.token, 'jobs.learn', { item: 'rc_sela_dama' });
    check('aprender a receita da sela da Dama das Águas', r.status === 200 && r.json.state.recipes.sela_dama);
    await sleep(120);
    await T.goToNpc(Bp, 'oficina');
    T.grant('bia_ev', (p) => { for (const [id, q] of Object.entries(G.JOB_RECIPES.sela_dama.cost)) p.items[id] = q; });
    r = await T.cmd(Bp.token, 'jobs.craft', { recipe: 'sela_dama' });
    check('fabricar na bancada com Domador nível 1 (sem requisito mínimo): a sela que nada', r.status === 200 && r.json.state.items.sl_dama === 1 && r.json.state.jobs.tamer.lv >= 1, JSON.stringify(r.json && r.json.error));
    // outra edição: os prêmios únicos que já tem viram cristais
    T.grant('bia_ev', (p) => { p.events[EV].n = 0; });
    await T.cmd(Bp.token, 'events.list');
    T.grant('bia_ev', (p) => { p.events[EV].pts = 2000; });
    cr = (await T.state(Bp)).crystals;
    r = await T.cmd(Bp.token, 'event.claim', { id: EV, tier: 19, track: 'free' });
    s = r.json.state;
    check('próxima edição: o traje (já na bolsa) e a receita (já aprendida) viram cristais', r.status === 200 && s.items.sk_mestre_pescador === 1 && !s.items.rc_sela_dama && s.crystals === cr + 200
      && r.json.got.some((g) => /no lugar de Traje do Mestre Pescador/.test(g)), JSON.stringify(r.json.got));

    // ---------------- Grande Fênix no passe ----------------
    section('Grande Fênix: a montaria exclusiva do Passe de Temporada premium (nível 1)');
    const C = await T.newPlayer('caio_ev', 'Caio Evento');
    await T.cmd(C.token, 'pass.info');
    T.grant('caio_ev', (p) => { p.seasonPass.xp = 150; });
    r = await T.cmd(C.token, 'pass.claim', { tier: 0, track: 'premium' });
    check('sem o premium: a Grande Fênix fica esperando', r.status === 409);
    await T.cmd(C.token, 'store.test', { product: 'passe_temporada' });
    r = await T.cmd(C.token, 'pass.claim', { tier: 0, track: 'premium' });
    check('premium: o nível 1 dá a Sela da Grande Fênix', r.status === 200 && r.json.state.items.sl_grande_fenix === 1);
    const cc = await T.online(C);
    await T.cmd(C.token, 'jobs.equip', { item: 'sl_grande_fenix' });
    cc.drain();
    r = await T.cmd(C.token, 'jobs.mount', { on: true });
    const plus = await cc.waitFor((x) => x.t === '+' && x.id === cc.me && x.mt, 3000);
    check('montado: todos veem a Grande Fênix (voa, a mais rápida: +80%)', r.status === 200 && plus && plus.mt === 'grandeFenix' && plus.spd === 1.8 && plus.sw === true, JSON.stringify(plus && { mt: plus.mt, spd: plus.spd, sw: plus.sw }));
    // temporada nova: comprou o premium de novo e já tem a Fênix (equipada): vira cristais
    T.grant('caio_ev', (p) => { p.seasonPass.season = 0; });
    await T.cmd(C.token, 'pass.info');
    await T.cmd(C.token, 'store.test', { product: 'passe_temporada' });
    T.grant('caio_ev', (p) => { p.seasonPass.xp = 150; });
    cr = (await T.state(C)).crystals;
    r = await T.cmd(C.token, 'pass.claim', { tier: 0, track: 'premium' });
    check('temporada nova: quem já tem a Grande Fênix recebe 100 cristais no lugar', r.status === 200 && r.json.state.crystals === cr + 100 && !r.json.state.items.sl_grande_fenix && r.json.state.gear.sela === 'sl_grande_fenix');
    await T.cmd(C.token, 'jobs.mount', { on: false });
    await T.cmd(C.token, 'jobs.unequip', { slot: 'sela' });
    await T.goToNpc(C, 'vendedor');
    r = await T.cmd(C.token, 'shop.sell', { item: 'sl_grande_fenix', qty: 1 });
    check('a Grande Fênix não se vende (presa à conta)', r.status === 400);
    r = await T.cmd(C.token, 'cosmetic.buy', { id: 'auraProfundezas' });
    check('a Aura das Profundezas não se compra na Loja de Cristais (prêmio do festival)', r.status === 409 && /Festival da Pesca/.test(r.json.error));
  } catch (e) {
    console.error(e);
    sb.fail++;
  } finally {
    T.close();
    console.log(`\n${sb.pass} passaram, ${sb.fail} falharam`);
    process.exit(sb.fail ? 1 : 0);
  }
})();
