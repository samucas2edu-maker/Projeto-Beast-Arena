// =============================================================
// Testes das profissões (v0.20): dados (curvas, receitas, itens),
// coleta no mundo (recursos por canal, ferramenta, nível, energia,
// um por jogador, coletores no máximo, troca no mesmo lugar, vencer,
// andar interrompe, água funda só nadando), Caçador, receitas,
// bancada e fabricação, equipamento do treinador (joias, montaria,
// skin), comidas com bônus e itens no Mercado de Jogadores.
// Tudo decidido no servidor; os testes conferem o que de fato aconteceu.
// Uso: node tools/test-profissoes.js
// =============================================================
'use strict';
const { startServer, clientCode, scoreboard, sleep, LOOK } = require('./test-lib');

const sb = scoreboard();
const { check, section } = sb;

(async () => {
  const T = await startServer({ dev: true });
  const G = T.G;
  try {
    // ---------------- dados ----------------
    section('Dados das profissões');
    check('11 profissões: 5 de coleta e 6 de fabricação, do nível 1 ao 10', G.JOB_IDS.length === 11 && G.GATHER_JOB_IDS.length === 5 && G.CRAFT_JOB_IDS.length === 6 && G.JOB_MAX === 10);
    check('XP para subir cresce a cada nível (' + G.JOB_TUNING.xpNext.mult + ' x N^' + G.JOB_TUNING.xpNext.exp + ') e o 10 é o último', [1, 2, 3, 4, 5, 6, 7, 8, 9].every((l) => G.jobXpToNext(l + 1) === 0 || G.jobXpToNext(l + 1) > G.jobXpToNext(l)) && G.jobXpToNext(1) === G.JOB_TUNING.xpNext.mult && G.jobXpToNext(10) === 0);
    {
      const p = { jobs: {} };
      const r = G.addJobXp(p, 'miner', 1e9);
      check('XP sobe vários níveis de uma vez e para no 10', r.before === 1 && r.after === 10 && p.jobs.miner.lv === 10 && p.jobs.miner.xp === 0);
    }
    let timesOk = true, grows = true;
    for (let lv = 1; lv <= 10; lv++) {
      for (const r of G.JOB_RARITY_IDS) {
        const s = G.gatherSeconds(lv, r, 0);
        if (!(s >= 1 && s <= 60)) timesOk = false;
        if (lv > 1 && s < G.gatherSeconds(lv - 1, r, 0)) grows = false;
      }
    }
    check('coletar leva de 1 a 60 segundos (raridade e nível)', timesOk && G.gatherSeconds(10, 'lendario', 0) === 60 && G.gatherSeconds(1, 'comum', 0) >= 1);
    check('mais nível e mais raro: mais tempo', grows && G.JOB_RARITY_IDS.every((r, i) => i === 0 || G.gatherSeconds(5, r, 0) > G.gatherSeconds(5, G.JOB_RARITY_IDS[i - 1], 0)));
    check('coleta mais rápida (joias) encurta o tempo, com teto de 50%', G.gatherSeconds(10, 'lendario', 0.3) < 60 && G.gatherSeconds(10, 'lendario', 0.9) === G.gatherSeconds(10, 'lendario', 0.5));
    check('energia por recurso: só a da raridade (o nível não muda)', G.JOB_RARITY_IDS.every((r) => [1, 5, 10].every((lv) => G.gatherEnergy(lv, r) === G.JOB_RARITY[r].energy)) && G.gatherEnergy(10, 'comum') === 1 && G.gatherEnergy(10, 'lendario') === 5);
    check('5 raridades, da mais comum à mais rara', G.JOB_RARITY_IDS.join() === 'comum,incomum,raro,epico,lendario' && G.JOB_RARITY_IDS.every((r, i) => i === 0 || G.JOB_RARITY[r].weight < G.JOB_RARITY[G.JOB_RARITY_IDS[i - 1]].weight));
    check('há recurso lendário de nível 1 e comum de nível 10', G.JOB_RES_POOL.miner.lendario.length && !!G.ITEMS[G.resId(G.JOB_RES_POOL.miner.lendario[0], 1)] && !!G.ITEMS[G.resId(G.JOB_RES_POOL.fisher.comum[0], 10)]);
    check('toda profissão de coleta tem recurso em toda raridade', G.GATHER_JOB_IDS.every((j) => G.JOB_RARITY_IDS.every((r) => G.JOB_RES_POOL[j][r].length > 0)));
    check('nível do que o Caçador extrai (5 níveis de monstro por nível de recurso, a escada do 1 ao 50): monstro 1-5 -> 1 ... 46+ -> 10',
      G.resLevelOfMonster(1) === 1 && G.resLevelOfMonster(5) === 1 && G.resLevelOfMonster(6) === 2 && G.resLevelOfMonster(45) === 9 && G.resLevelOfMonster(46) === 10 && G.resLevelOfMonster(100) === 10);
    {
      let ok = true, why = '';
      for (const id of G.JOB_RECIPE_IDS) {
        const r = G.JOB_RECIPES[id];
        const outOk = r.out.potion ? !!G.POTIONS[r.out.potion] : !!G.ITEMS[r.out.item];
        const costOk = Object.entries(r.cost).every(([it, q]) => G.ITEMS[it] && G.ITEMS[it].kind === 'resource' && G.ITEMS[it].lv <= r.lv && q > 0);
        if (!outOk || !costOk || !G.CRAFT_JOB_IDS.includes(r.job) || !(r.lv >= 1 && r.lv <= 10) || !G.ITEMS['rc_' + id]) { ok = false; why = id; break; }
      }
      check('receitas: profissão de fabricação, nível 1-10, ingredientes de recursos até o nível dela, item de receita', ok, why);
    }
    {
      // XP de fabricação = o XP de coletar os ingredientes (resCost coletas de cada um, no nível dele)
      let ok = true, why = '';
      for (const id of G.JOB_RECIPE_IDS) {
        const r = G.JOB_RECIPES[id];
        const want = Math.max(1, Math.round(Object.entries(r.cost).reduce((s, [it, q]) => s + q * G.resCost(it) * G.avgGatherXp(G.ITEMS[it].lv), 0) * G.JOB_TUNING.craftXp));
        if (!(r.xp > 0) || r.xp !== want) { ok = false; why = id + ': ' + r.xp + ' x ' + want; break; }
      }
      check('XP de cada receita = o XP de coletar os ingredientes dela', ok, why);
      check('ingrediente mais raro rende mais XP (a obra-prima vale mais que o anel do mesmo nível)', G.JOB_RECIPES.anel_fortuna.xp > G.JOB_RECIPES.anel_4.xp && G.resCost('r_minLend_4') > G.resCost('r_gemaRara_4') && G.resCost('r_gemaRara_4') > G.resCost('r_minerio_4'));
      check('recurso comum de uma categoria só: 1 a cada ' + (100 / G.JOB_RARITY.comum.weight).toFixed(2) + ' coletas', Math.abs(G.resCost('r_minerio_1') - 100 / G.JOB_RARITY.comum.weight) < 1e-9 && Math.abs(G.resCost('r_grao_1') - 2 * 100 / G.JOB_RARITY.comum.weight) < 1e-9);
      check('Caçador: XP por recurso extraído é uma parte do de coleta (a luta não gasta energia)', G.JOB_RARITY_IDS.every((r) => G.trapperXp(5, r) >= 1 && G.trapperXp(5, r) < G.gatherXp(5, r) && G.trapperXp(5, r) === Math.max(1, Math.round(G.gatherXp(5, r) * G.JOB_TUNING.trapperXp))));
    }
    check('toda profissão de fabricação tem receita em todos os níveis', G.CRAFT_JOB_IDS.every((j) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].every((l) => G.JOB_RECIPE_IDS.some((id) => G.JOB_RECIPES[id].job === j && G.JOB_RECIPES[id].lv === l))));
    {
      const used = new Set();
      for (const r of Object.values(G.JOB_RECIPES)) for (const k of Object.keys(r.cost)) used.add(k);
      const missing = Object.keys(G.JOB_ITEMS).filter((id) => G.JOB_ITEMS[id].kind === 'resource' && G.JOB_ITEMS[id].rarity !== 'lendario' && !used.has(id));
      check('todo recurso (menos os lendários) é ingrediente de alguma receita do nível dele', !missing.length, missing.slice(0, 5).join(', '));
      const legend = Object.keys(G.JOB_ITEMS).filter((id) => G.JOB_ITEMS[id].kind === 'resource' && G.JOB_ITEMS[id].rarity === 'lendario' && used.has(id));
      check('lendários entram nas obras-primas (receitas raras, fora da Oficina)', legend.length >= 5 && G.JOB_RECIPE_IDS.filter((id) => G.ITEMS[G.JOB_RECIPES[id].out.item || ''] && G.ITEMS[G.JOB_RECIPES[id].out.item].masterpiece).every((id) => !G.JOB_RECIPES[id].shop));
    }
    check('o Ferreiro faz as ferramentas de todas as profissões de coleta, nos 10 níveis', G.GATHER_JOB_IDS.every((j) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].every((l) => G.JOB_RECIPE_IDS.some((id) => G.JOB_RECIPES[id].job === 'smith' && G.JOB_RECIPES[id].out.item === G.toolId(j, l)))));
    check('a Oficina vende as ferramentas de nível 1 e receitas (com preço)', G.GATHER_JOB_IDS.every((j) => G.JOB_SHOP_IDS.includes(G.toolId(j, 1))) && G.JOB_SHOP_IDS.every((id) => G.ITEMS[id].price > 0) && !G.JOB_SHOP_IDS.includes(G.toolId('miner', 2)));
    {
      const names = new Map();
      let dup = '';
      for (const id of G.ITEM_IDS) { const n = G.ITEMS[id].name; if (names.has(n)) dup = n; names.set(n, id); }
      check('nenhum item com nome repetido', !dup, dup);
    }
    check('poções Radiante e Primordial só se fabricam (fora da loja)', G.POTIONS.radiant.craft && G.POTIONS.primordial.craft && G.JOB_RECIPE_IDS.some((id) => G.JOB_RECIPES[id].out.potion === 'radiant'));
    {
      const p = { gear: { colar: 'j_colar_1', anel1: 'j_anel_1', anel2: 'j_anel_3', sela: 'sl_tartaruga', mounted: true, skin: 'sk_viajante' } };
      const fx = G.trainerFx(p);
      check('efeitos do treinador somam joias, montaria e skin', Math.abs(fx.docility - 0.05) < 1e-9 && Math.abs(fx.regen - 0.004) < 1e-9 && Math.abs(fx.moveSpeed - 0.19) < 1e-9 && fx.swim === true);
      const big = { gear: { colar: 'j_colar_vinculo', anel1: 'j_anel_10', anel2: 'j_anel_10' } };
      check('efeitos têm teto (docilidade até +50%)', G.trainerFx(big).docility <= G.TRAINER_FX.docility.max);
      check('montaria guardada não dá efeito nem nada', !G.trainerFx({ gear: { sela: 'sl_tartaruga', mounted: false } }).moveSpeed && !G.mountOf({ gear: { sela: 'sl_tartaruga' } }));
      check('equipamento estranho é ignorado (anel no lugar do colar, item que não existe)', !G.gearOf({ gear: { colar: 'j_anel_1', anel1: 'xyz', sela: 'j_colar_1' } }).colar && !G.gearOf({ gear: { anel1: 'xyz' } }).anel1 && !G.gearOf({ gear: { sela: 'j_colar_1' } }).sela);
    }
    check('roupas e chapéus de skin não estão na criação do personagem', !G.validLook(Object.assign({}, LOOK, { outfit: G.AVATAR_OPTIONS.outfit.indexOf('macacao') })) && G.validLook(Object.assign({}, LOOK, { outfit: G.AVATAR_OPTIONS.outfit.indexOf('macacao') }), true) && !G.validLook(Object.assign({}, LOOK, { hat: G.AVATAR_OPTIONS.hat.indexOf('coroa') })));
    check('skins usam só roupas e chapéus que existem', Object.values(G.JOB_ITEMS).filter((d) => d.kind === 'skin').every((d) => G.validLook(Object.assign({}, LOOK, d.look), true)));

    // ---------------- motor: comida com bônus ----------------
    section('Comida com bônus no motor');
    {
      const rng = G.makeRng(55);
      const a = [G.generateMonster({ family: 'canine', level: 20, rng })];
      const b = [G.generateMonster({ family: 'reptile', level: 20, rng })];
      const setup = { teamA: a, teamB: b, biome: 'forest', mode: 'test', seed: 99, bonds: {} };
      const sum = (s) => G.battleChecksum(G.runToEnd(new G.Battle(Object.assign(JSON.parse(JSON.stringify(s)), { headless: true }))));
      const fed = JSON.parse(JSON.stringify(setup));
      fed.teamA[0].food = { str: 0.1, hp: 0.1 };
      const B0 = new G.Battle(Object.assign(JSON.parse(JSON.stringify(setup)), { headless: true }));
      const B1 = new G.Battle(Object.assign(JSON.parse(JSON.stringify(fed)), { headless: true }));
      const f0 = B0.fighters.find((f) => f.side === 0), f1 = B1.fighters.find((f) => f.side === 0);
      check('comida dá os atributos dela (Força +10%, Vida +10%)', Math.abs(f1.base.str / f0.base.str - 1.1) < 1e-9 && Math.abs(f1.maxHp / f0.maxHp - 1.1) < 0.01);
      check('com comida a luta muda; sem comida é a mesma de sempre', sum(fed) !== sum(setup) && sum(setup) === sum(JSON.parse(JSON.stringify(setup))));
      const silly = JSON.parse(JSON.stringify(setup));
      silly.teamA[0].food = { str: 99 };
      const fs = new G.Battle(Object.assign(silly, { headless: true })).fighters.find((f) => f.side === 0);
      check('bônus de comida tem teto (+50%)', Math.abs(fs.base.str / f0.base.str - 1.5) < 1e-9);
      const C = clientCode();
      check('aparelho reproduz a luta com comida igual ao servidor', C.battleChecksum(C.replay(fed)) === sum(fed));
    }

    // ---------------- coleta no mundo ----------------
    section('Coleta no mundo');
    const A = await T.newPlayer('ana_job', 'Ana Job');
    const Bp = await T.newPlayer('bia_job', 'Bia Job');
    const ca = await T.online(A);
    const cb = await T.online(Bp);
    const vila = T.content().maps.vila;
    const RC = T.content().resources;
    check('recursos.json: vila e regiões com recursos', RC.vila && RC.bosque && RC.vulcao && RC.vila.levels[0] === 1);
    check('cada canal tem os seus recursos (a vila mostra os dela ao entrar)', ca.map.map.id === 'vila' && Array.isArray(ca.map.nodes) && ca.map.nodes.length > 0 && ca.map.nodes.every((n) => n.lv === 1 && G.NODE_JOB_IDS.includes(n.job)));
    // v0.26: na vila cada profissão só nasce no lugar dela (lago, pedreira, clareira do lenhador, horta: "areas")
    const inArea = (n) => (RC.vila.areas[n.job] || []).some(([x0, y0, x1, y1]) => n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1);
    check('vila: os recursos nascem só no lugar de cada profissão', ca.map.nodes.every(inArea) && [...T.world._debug.channels.get('vila')[0].nodes.values()].every(inArea),
      JSON.stringify(ca.map.nodes.map((n) => [n.job, n.x, n.y])));
    const instOf = (mapId, n = 1) => T.world._debug.channels.get(mapId).find((i) => i.n === n);
    const free = (map, x, y) => x >= 0 && y >= 0 && x < map.width && y < map.height && map.grid[y * map.width + x] === 1;
    const near = (mapId, x, y) => {
      const map = T.content().maps[mapId];
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) if (free(map, x + dx, y + dy)) return [x + dx, y + dy];
      return null;
    };
    let nodeSeq = 0;
    // recurso de teste num lugar da profissão (servidor; os aparelhos não ficam sabendo dele)
    const putNode = (mapId, job, props) => {
      const inst = instOf(mapId);
      const rc = RC[mapId];
      const list = props && props.deep ? rc.cells.deep : rc.cells[job];
      const taken = new Set([...inst.nodes.values()].map((n) => n.x + ',' + n.y));
      const cell = list.find((c) => !taken.has(c[0] + ',' + c[1]) && (props && props.deep ? true : near(mapId, c[0], c[1])));
      const n = Object.assign({ id: 'ntest' + (++nodeSeq), job, lv: 1, rar: 'comum', x: cell[0], y: cell[1], deep: false, max: 5, by: new Set(), busy: new Set(), until: Date.now() + 600e3 }, props || {});
      if (!n.item) n.item = G.resId(G.JOB_RES_POOL[job][n.rar][0], n.lv);
      inst.nodes.set(n.id, n);
      return n;
    };
    const stand = async (pl, n) => { const s = near('vila', n.x, n.y); await sleep(100); return T.teleport(pl, 'vila', s[0], s[1]); };
    const gather = async (pl, n, ms) => { await sleep(100); pl.c.drain(); pl.c.send({ t: 'gather', id: n.id }); return pl.c.waitFor((m) => m.t === 'err' || m.t === 'gather.start', ms || 4000); };

    let r = await T.cmd(A.token, 'jobs.shop');
    check('Oficina longe da bancada: recusada', r.status === 409 && /Oficina/.test(r.json.error));
    check('a Artesã da Oficina está na vila, ao lado da bancada', T.content().npcs.oficina.map === 'vila' && T.content().npcs.oficina.role === 'jobs' && vila.objects.some((o) => o[0] === 'workbench' && Math.abs(o[1] + 1 - T.content().npcs.oficina.x) <= 3 && Math.abs(o[2] - T.content().npcs.oficina.y) <= 1));
    await T.goToNpc(A, 'oficina');
    r = await T.cmd(A.token, 'jobs.shop');
    check('Oficina: ferramentas de nível 1 e receitas', r.status === 200 && r.json.catalog.some((x) => x.id === 't_farmer_1' && x.price === G.JOB_TUNING.toolPrice) && r.json.catalog.some((x) => x.kind === 'recipe'));
    let st = await T.state(A);
    r = await T.cmd(A.token, 'jobs.buy', { item: 't_farmer_1' });
    check('comprar enxada nível 1 (ouro)', r.status === 200 && r.json.state.items.t_farmer_1 === 1 && r.json.state.gold === st.gold - G.JOB_TUNING.toolPrice);
    r = await T.cmd(A.token, 'jobs.buy', { item: 't_farmer_2' });
    check('ferramenta acima do nível 1 não se compra (é do Ferreiro)', r.status === 400);
    r = await T.cmd(A.token, 'jobs.buy', { item: 'r_minerio_1' });
    check('recurso não se compra na Oficina', r.status === 400);
    st = await T.state(A);
    check('todas as profissões começam no nível 1', G.JOB_IDS.every((j) => st.jobs[j] && st.jobs[j].lv === 1 && st.jobs[j].xp === 0));

    // sem ferramenta / com ferramenta
    const n1 = putNode('vila', 'fisher');
    await stand(A, n1);
    let m = await gather(A, n1);
    check('pescar sem vara de pesca: recusado (diz onde comprar)', m && m.t === 'err' && /vara de pesca/i.test(m.text) && /Oficina/.test(m.text));
    const nf = putNode('vila', 'farmer');
    await stand(A, nf);
    st = await T.state(A);
    m = await gather(A, nf);
    check('coletar: começa a espera do tempo da raridade e do nível', m && m.t === 'gather.start' && m.ms === Math.round(G.gatherSeconds(1, 'comum', 0) * 1000) && m.energy === 1, JSON.stringify(m));
    check('quem está perto vê o jogador coletando (com a profissão)', !!(await cb.waitFor((x) => x.t === 'st' && x.st === 'gather' && x.job === 'farmer', 2000)));
    m = await A.c.waitFor((x) => x.t === 'gather.done' || x.t === 'gather.stop', 8000);
    check('no fim da espera: o recurso vai para a bolsa', m && m.t === 'gather.done' && m.item === nf.item && m.state.items[nf.item] === (st.items[nf.item] || 0) + 1, JSON.stringify(m && Object.assign({}, m, { state: undefined })));
    const st2 = await T.state(A);
    check('energia gasta e XP de Fazendeiro', G.energyInfo(st2, Date.now()).v === G.energyInfo(st, Date.now()).v - 1 && st2.jobs.farmer.xp === G.gatherXp(1, 'comum') && st2.stats.gathered === 1);
    m = await gather(A, nf);
    check('o mesmo jogador não coleta o mesmo recurso de novo', m && m.t === 'err' && /já coletou/.test(m.text));
    // quem paga: o passe premium e a assinatura dão +50% cada (somados) no XP de profissão
    await T.cmd(A.token, 'pass.info');   // passe da temporada de agora gravado no progresso
    T.grant('ana_job', (p) => { p.sub = { until: Date.now() + 3600e3 }; p.seasonPass.premium = true; });
    {
      const np = putNode('vila', 'farmer');
      await stand(A, np);
      const s0 = await T.state(A);
      m = await gather(A, np);
      if (m && m.t === 'gather.start') m = await A.c.waitFor((x) => x.t === 'gather.done' || x.t === 'gather.stop', 8000);
      const want = Math.round(G.gatherXp(1, 'comum') * (1 + G.PAID_XP.pass + G.PAID_XP.sub));
      check('passe premium + assinatura: o dobro de XP de profissão', m && m.t === 'gather.done' && m.xp === want && want === 2 * G.gatherXp(1, 'comum') && m.state.jobs.farmer.xp === s0.jobs.farmer.xp + want, JSON.stringify(m && { t: m.t, xp: m.xp, want }));
    }
    T.grant('ana_job', (p) => { delete p.sub; p.seasonPass.premium = false; });
    // nível do recurso x ferramenta
    const nf2 = putNode('vila', 'farmer', { lv: 2 });
    await stand(A, nf2);
    m = await gather(A, nf2);
    check('enxada nível 1 não colhe recurso nível 2', m && m.t === 'err' && /nível 2/.test(m.text) && /até o nível 1/.test(m.text));
    T.grant('ana_job', (p) => { p.items.t_miner_3 = 1; });
    const nm = putNode('vila', 'farmer', { job: 'miner', item: G.resId('minerio', 1) });
    await stand(A, nm);
    m = await gather(A, nm);
    check('ferramenta acima do nível da profissão não se usa', m && m.t === 'err' && /acima do seu nível/.test(m.text));
    // energia
    T.grant('ana_job', (p) => { p.energy = { v: 0, t: Date.now() }; });
    const nf3 = putNode('vila', 'farmer');
    await stand(A, nf3);
    m = await gather(A, nf3);
    check('sem energia não coleta', m && m.t === 'err' && /energia/i.test(m.text));
    T.grant('ana_job', (p) => { p.energy = { v: 200, t: Date.now() }; });
    // andar interrompe
    const nl = putNode('vila', 'farmer', { rar: 'lendario', item: G.resId('fazLend', 1) });
    await stand(A, nl);
    m = await gather(A, nl);
    check('lendário: 30 s de espera no nível 1', m && m.t === 'gather.start' && m.ms === 30000);
    await sleep(120);
    A.c.drain();
    A.c.send({ t: 'go', x: vila.spawn[0], y: vila.spawn[1] });
    m = await A.c.waitFor((x) => x.t === 'gather.stop', 3000);
    check('andar interrompe a coleta (a vaga volta a ficar livre)', !!m && nl.busy.size === 0 && !nl.by.size);
    // vários jogadores, máximo de coletores, outro recurso no mesmo lugar
    T.grant('bia_job', (p) => { p.items.t_farmer_1 = 1; });
    const nmax = putNode('vila', 'farmer', { max: 2 });
    await stand(A, nmax);
    await stand(Bp, nmax);
    const ma = await gather(A, nmax);
    const mb = await gather(Bp, nmax);
    check('dois jogadores coletam o mesmo recurso ao mesmo tempo', ma && ma.t === 'gather.start' && mb && mb.t === 'gather.start');
    const Cp = await T.newPlayer('caio_job', 'Caio Job');
    const cc = await T.online(Cp);
    T.grant('caio_job', (p) => { p.items.t_farmer_1 = 1; });
    await stand(Cp, nmax);
    m = await gather(Cp, nmax);
    check('recurso com o máximo de coletores: o terceiro é recusado', m && m.t === 'err' && /máximo de coletores/.test(m.text));
    cc.drain();
    const gone = await cc.waitFor((x) => x.t === 'n-' && x.id === nmax.id, 6000);
    check('coletado por completo: some para todos', !!gone);
    const inst = instOf('vila');
    const due = inst.nodeDue.find((d) => d.cell && d.cell[0] === nmax.x && d.cell[1] === nmax.y);
    check('outro recurso nasce no mesmo lugar 30 s depois', !!due && Math.abs(due.at - Date.now() - G.JOB_TUNING.respawnSec * 1000) < 3000);
    // (os recursos de teste passam da conta do canal: abre espaço para o que vai nascer)
    if (due) { inst.nodes.clear(); due.at = 0; }
    const born = await cc.waitFor((x) => x.t === 'n+' && x.x === nmax.x && x.y === nmax.y, 2000);
    check('o novo recurso aparece para quem está no mapa (no mesmo lugar)', !!born && born.lv === 1);
    // recurso que ninguém termina vence
    const nold = putNode('vila', 'farmer');
    cc.drain();
    nold.until = Date.now() - 1;
    check('recurso que ninguém terminou some depois de um tempo', !!(await cc.waitFor((x) => x.t === 'n-' && x.id === nold.id, 2000)));
    check('…e outro nasce em outro lugar (fila do canal)', inst.nodeDue.some((d) => !d.cell));
    // canais diferentes: recursos diferentes
    cc.drain();
    await sleep(100);
    cc.send({ t: 'channel', n: 2 });
    const m2 = await cc.waitFor((x) => x.t === 'map', 3000);
    check('outro canal tem os próprios recursos', m2 && m2.channel === 2 && m2.nodes.length > 0 && !m2.nodes.some((x) => inst.nodes.has(x.id)));

    // água funda e montaria que nada
    const deepCells = RC.vila.cells.deep;
    if (deepCells.length) {
      const nd = putNode('vila', 'fisher', { deep: true });
      T.grant('ana_job', (p) => { p.items.t_fisher_1 = 1; p.items.sl_tartaruga = 1; });
      await stand(A, putNode('vila', 'fisher'));
      m = await gather(A, nd);
      check('água funda sem montaria que nada, voa ou navega: não chega (e a mensagem diz que é pela água)', m && m.t === 'err' && /pela água/.test(m.text) && /barco/.test(m.text), m && m.text);
      r = await T.cmd(A.token, 'jobs.mount', { on: true });
      check('montar sem sela: recusado (e a mensagem diz onde montar)', r.status === 409 && /Bolsa/.test(r.json.error), r.json && r.json.error);
      A.c.drain();
      r = await T.cmd(A.token, 'jobs.equip', { item: 'sl_tartaruga' });
      check('equipar a sela já monta (v0.32.1: um toque só; a sela sai da bolsa)', r.status === 200 && r.json.state.gear.sela === 'sl_tartaruga' && r.json.state.gear.mounted === true && !r.json.state.items.sl_tartaruga);
      const plus = await A.c.waitFor((x) => x.t === '+' && x.id === A.c.me && x.mt, 2000);
      check('montado: todos veem a montaria (criatura própria, não um monstro) e a velocidade maior', r.status === 200 && plus && plus.spd === 1.15 && plus.mt === 'tartaruga');
      m = await gather(A, nd, 6000);
      check('com a tartaruga: nada até a água funda e pesca', m && m.t === 'gather.start', JSON.stringify(m));
      m = await A.c.waitFor((x) => x.t === 'gather.done' || x.t === 'gather.stop', 8000);
      check('pesca em água funda entrega o recurso', m && m.t === 'gather.done' && m.item === nd.item);
      r = await T.cmd(A.token, 'jobs.mount', { on: false });
      check('descer da montaria no meio da água: recusado', r.status === 409 && /água/.test(r.json.error));
      r = await T.cmd(A.token, 'jobs.unequip', { slot: 'sela' });
      check('guardar a sela no meio da água: recusado', r.status === 409);
      await T.teleport(A, 'vila', vila.spawn[0], vila.spawn[1]);
      r = await T.cmd(A.token, 'jobs.mount', { on: false });
      check('em terra: desce da montaria (a sela continua equipada)', r.status === 200 && r.json.state.gear.mounted === false && r.json.state.gear.sela === 'sl_tartaruga');
      r = await T.cmd(A.token, 'jobs.mount', { on: true });
      check('montar de novo é um toque (a sela equipada)', r.status === 200 && r.json.state.gear.mounted === true);
      await T.cmd(A.token, 'jobs.mount', { on: false });
      // v0.29: montaria que voa também atravessa a água funda (o Grifo voa por cima)
      T.grant('ana_job', (p) => { p.items.sl_grifo = 1; p.items.sl_barco = 1; p.items.sl_lobo = 1; p.energy = { v: 200, t: Date.now() }; });
      r = await T.cmd(A.token, 'jobs.equip', { item: 'sl_grifo' });
      A.c.drain();
      await T.cmd(A.token, 'jobs.mount', { on: true });
      const flyer = await A.c.waitFor((x) => x.t === '+' && x.id === A.c.me && x.mt === 'grifo', 2000);
      check('Grifo montado: todos veem que ele anda na água (sw)', !!flyer && flyer.sw === true);
      const nd2 = putNode('vila', 'fisher', { deep: true });
      await stand(A, putNode('vila', 'fisher'));
      m = await gather(A, nd2, 6000);
      check('com o Grifo: voa por cima da água funda até o recurso e pesca', m && m.t === 'gather.start', JSON.stringify(m));
      await A.c.waitFor((x) => x.t === 'gather.done' || x.t === 'gather.stop', 8000);
      r = await T.cmd(A.token, 'jobs.equip', { item: 'sl_lobo' });
      check('em cima da água, trocar por uma sela que não entra na água: recusado', r.status === 409 && /água/.test(r.json.error));
      // o Barco de Madeira: navega na água funda e não dá velocidade em terra (lá o treinador anda a pé)
      r = await T.cmd(A.token, 'jobs.equip', { item: 'sl_barco' });
      check('na água dá para trocar o Grifo pelo barco (os dois andam na água)', r.status === 200 && r.json.state.gear.sela === 'sl_barco' && r.json.state.gear.mounted === true);
      const boatPlus = await A.c.waitFor((x) => x.t === '+' && x.id === A.c.me && x.mt === 'barco', 2000);
      check('de barco: todos veem o barco, que anda na água e não corre mais que a pé', !!boatPlus && boatPlus.sw === true && !boatPlus.spd);
      const nd3 = putNode('vila', 'fisher', { deep: true });
      m = await gather(A, nd3, 6000);
      check('de barco: navega até a água funda e pesca', m && m.t === 'gather.start', JSON.stringify(m));
      await A.c.waitFor((x) => x.t === 'gather.done' || x.t === 'gather.stop', 8000);
      r = await T.cmd(A.token, 'jobs.mount', { on: false });
      check('descer do barco no meio da água: recusado', r.status === 409 && /água/.test(r.json.error));
      await T.teleport(A, 'vila', vila.spawn[0], vila.spawn[1]);
      r = await T.cmd(A.token, 'jobs.mount', { on: false });
      check('na margem: desce do barco', r.status === 200 && r.json.state.gear.mounted === false);
      // preso à conta: o barco e a receita da missão não vão ao Mercado (nem se vendem)
      T.grant('ana_job', (p) => { p.quests.primeiros_passos = { step: 4, n: 0, done: true }; p.items.rc_casco_barco = 1; });
      await T.cmd(A.token, 'jobs.unequip', { slot: 'sela' });
      r = await T.cmd(A.token, 'market.create', { kind: 'item', side: 'sell', item: 'sl_barco', qty: 1, price: 10 });
      const r2 = await T.cmd(A.token, 'market.create', { kind: 'item', side: 'sell', item: 'rc_casco_barco', qty: 1, price: 10 });
      check('Barco de Madeira e Receita: Casco de Barco não vão ao Mercado (presos à conta)', r.status === 400 && r2.status === 400, r.status + ' ' + r2.status);
      T.grant('ana_job', (p) => { p.potions.apprentice = 1; });
      const r3 = await T.cmd(A.token, 'market.create', { kind: 'item', side: 'sell', item: 'p:apprentice', qty: 1, price: 10 });
      check('a Poção do Aprendiz (tutorial, v0.41) também não vai ao Mercado', r3.status === 400, String(r3.status));
      T.grant('ana_job', (p) => { p.items.r_galhos_1 = 5; p.items.r_minerio_1 = 5; });
      r = await T.cmd(A.token, 'jobs.learn', { item: 'rc_casco_barco' });
      await T.goToNpc(A, 'oficina');
      const crafted = await T.cmd(A.token, 'jobs.craft', { recipe: 'casco_barco' });
      check('receita de missão: dá para aprender, mas sem a missão ninguém fabrica o casco', r.status === 200 && crafted.status === 409 && /missão/.test(crafted.json.error), crafted.json && crafted.json.error);
    } else check('a vila tem água funda (pesca com montaria)', false);

    // ---------------- montaria que voa: por cima dos obstáculos (v0.33) ----------------
    {
      const V = T.content().maps.vila;
      const free = (mp, x, y) => x >= 0 && y >= 0 && x < mp.width && y < mp.height && mp.grid[y * mp.width + x] === 1;
      // um objeto de uma célula com chão livre dos dois lados (árvore, pedra, arbusto)
      const ob = V.objects.find((o) => G.WORLD_OBJECTS[o[0]].block !== false && G.WORLD_OBJECTS[o[0]].foot[0] === 1 && G.WORLD_OBJECTS[o[0]].foot[1] === 1
        && free(V, o[1] - 1, o[2]) && free(V, o[1] + 1, o[2]) && V.ground[o[2]][o[1]] !== 'w');
      T.grant('ana_job', (p) => { p.items.sl_grifo = (p.items.sl_grifo || 0) + 1; p.items.sl_lobo = (p.items.sl_lobo || 0) + 1; });
      await T.teleport(A, 'vila', ob[1] - 1, ob[2]);
      A.c.drain();
      r = await T.cmd(A.token, 'jobs.equip', { item: 'sl_grifo' });
      const flyPlus = await A.c.waitFor((x) => x.t === '+' && x.id === A.c.me && x.mt === 'grifo', 2000);
      check('Grifo montado: todos veem que ele voa (fl) e anda na água (sw)', r.status === 200 && !!flyPlus && flyPlus.fl === true && flyPlus.sw === true);
      await sleep(120);
      A.c.drain();
      A.c.send({ t: 'go', x: ob[1], y: ob[2], n: 7 });
      m = await A.c.waitFor((x) => x.t === 'mv' && x.id === A.c.me, 2000);
      const last = m && m.p[m.p.length - 1];
      check('voando: o caminho vai até em cima do obstáculo (a pé, pararia ao lado) e volta com o número do pedido', !!last && last[0] === ob[1] && last[1] === ob[2] && m.n === 7, JSON.stringify(m));
      await sleep(G.pathTimes(m.p, G.WORLD_SPEED).pop() * 1000 + 250);
      let pos = T.world.presence(T.accId('ana_job'));
      check('o servidor deixa o treinador parado no ar em cima do obstáculo', pos && pos.x === ob[1] && pos.y === ob[2]);
      r = await T.cmd(A.token, 'jobs.mount', { on: false });
      await sleep(150);
      pos = T.world.presence(T.accId('ana_job'));
      check('descer em cima do obstáculo, perto do chão: pousa ao lado (a sela continua equipada)', r.status === 200 && r.json.state.gear.mounted === false && pos && free(V, pos.x, pos.y) && Math.max(Math.abs(pos.x - ob[1]), Math.abs(pos.y - ob[2])) <= 2, JSON.stringify(pos));
      await T.cmd(A.token, 'jobs.mount', { on: true });
      // longe de qualquer chão (o céu em volta do Santuário): não dá para descer nem trocar por uma sela que não voa
      const far = (mapId) => {
        const mp = T.content().maps[mapId];
        for (let y = 2; y < mp.height - 2; y++) for (let x = 2; x < mp.width - 2; x++) {
          if (mp.grid[y * mp.width + x] === 1 || mp.ground[y][x] === 'w') continue;
          let ok = true;
          for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3; dx++) if (free(mp, x + dx, y + dy)) { ok = false; break; }
          if (ok) return [x, y];
        }
        return null;
      };
      const sky = far('santuario');
      await T.teleport(A, 'santuario', sky[0], sky[1]);
      pos = T.world.presence(T.accId('ana_job'));
      check('voando, dá para ficar em cima do céu do Santuário (não é chão nem água)', pos && pos.map === 'santuario' && pos.x === sky[0] && pos.y === sky[1], JSON.stringify(pos) + ' ' + sky);
      r = await T.cmd(A.token, 'jobs.mount', { on: false });
      const r2 = await T.cmd(A.token, 'jobs.equip', { item: 'sl_lobo' });
      const r3 = await T.cmd(A.token, 'jobs.unequip', { slot: 'sela' });
      check('longe do chão: descer, trocar por sela que não voa e guardar a sela são recusados', r.status === 409 && /voando/.test(r.json.error) && r2.status === 409 && /voando/.test(r2.json.error) && r3.status === 409, [r.json.error, r2.json.error, r3.json && r3.json.error].join(' | '));
      // (v0.49, pedido do dono do jogo) o Dragão Celeste e o Peixe-Voador, que sempre apareceram no ar, voam de verdade
      // por cima dos obstáculos (antes só nadavam e paravam no primeiro obstáculo) e continuam nadando na água funda
      T.grant('ana_job', (p) => { p.items.sl_dragao = 1; p.items.sl_peixeVoador = 1; });
      for (const [sela, mt] of [['sl_dragao', 'dragao'], ['sl_peixeVoador', 'peixeVoador']]) {
        await T.teleport(A, 'vila', ob[1] - 1, ob[2]);
        A.c.drain();
        r = await T.cmd(A.token, 'jobs.equip', { item: sela });
        const plus = await A.c.waitFor((x) => x.t === '+' && x.id === A.c.me && x.mt === mt, 2000);
        await sleep(120);
        A.c.drain();
        A.c.send({ t: 'go', x: ob[1] + 1, y: ob[2], n: 8 });
        m = await A.c.waitFor((x) => x.t === 'mv' && x.id === A.c.me, 2000);
        check(G.ITEMS[sela].name + ': voa (fl), anda na água (sw) e passa por cima do obstáculo em linha reta (a pé daria a volta)', r.status === 200 && !!plus && plus.fl === true && plus.sw === true
          && !!m && m.p.length === 3 && m.p[1][0] === ob[1] && m.p[1][1] === ob[2], JSON.stringify(m && m.p));
        await sleep(G.pathTimes(m ? m.p : [[0, 0]], G.WORLD_SPEED).pop() * 1000 + 250);
      }
      await T.teleport(A, 'vila', vila.spawn[0], vila.spawn[1]);
      r = await T.cmd(A.token, 'jobs.unequip', { slot: 'sela' });
      check('em terra: guarda a sela', r.status === 200 && !r.json.state.gear.sela);
    }

    // ---------------- v0.46: a perfeição dos monstros no mapa (colar Visão do Outro Mundo e Traje de Apoiador) ----------------
    section('Visão do Outro Mundo: a perfeição dos monstros no mapa');
    {
      const bq = T.content().maps.bosque;
      await T.teleport(A, 'bosque', bq.spawn[0], bq.spawn[1]);
      const lastMsg = (pred) => A.c.msgs.slice().reverse().find(pred);
      const plain = lastMsg((x) => x.t === 'map' && x.map.id === 'bosque');
      check('sem o colar: o mapa não traz a perfeição de nenhum monstro (ela só aparece depois de vencer)', plain && plain.monsters.length > 0 && plain.monsters.every((x) => x.pf === undefined));
      const inst = () => [...T.world._debug.channels.get('bosque')].find((i) => i.players.has(T.accId('ana_job')));
      const bestPf = (m) => { let b = null; for (const x of [m.mon].concat(m.pack || [])) { const q = G.monsterPerfection(x); if (!b || q.pct > b.p) b = { p: q.pct, g: q.grade.id }; } return b; };
      T.grant('ana_job', (p) => { p.items.j_colar_visao = 1; });
      A.c.drain();
      r = await T.cmd(A.token, 'jobs.equip', { item: 'j_colar_visao' });
      m = await A.c.waitFor((x) => x.t === 'mpf', 3000);
      const mons = [...inst().monsters.values()];
      check('equipou o colar: o mundo manda a perfeição de cada monstro do mapa (no bando, a do melhor)', r.status === 200 && m && m.pf && mons.length > 0
        && mons.every((x) => m.pf[x.id] && m.pf[x.id].p === bestPf(x).p && m.pf[x.id].g === bestPf(x).g), JSON.stringify(m && m.pf));
      await T.teleport(A, 'bosque', bq.spawn[0], bq.spawn[1]);
      const seen = lastMsg((x) => x.t === 'map' && x.map.id === 'bosque');
      check('... e o mapa que chega já vem com ela (só para quem tem o colar)', seen && seen.monsters.length > 0 && seen.monsters.every((x) => x.pf && Number.isInteger(x.pf.p) && G.PERFECTION_GRADES.some((g) => g.id === x.pf.g)));
      A.c.drain();
      r = await T.cmd(A.token, 'jobs.unequip', { slot: 'colar' });
      m = await A.c.waitFor((x) => x.t === 'mpf', 3000);
      check('tirou o colar: a perfeição sai do mapa', r.status === 200 && m && m.pf === null);
      // o Traje de Apoiador Oficial (skin do Pacote do Apoiador) dá a mesma visão
      T.grant('ana_job', (p) => { p.items.sk_apoiador = 1; });
      A.c.drain();
      r = await T.cmd(A.token, 'jobs.equip', { item: 'sk_apoiador' });
      m = await A.c.waitFor((x) => x.t === 'mpf', 3000);
      check('o Traje de Apoiador Oficial também mostra a perfeição (e veste a roupa de apoiador)', r.status === 200 && m && m.pf && Object.keys(m.pf).length > 0 && r.json.state.gear.skin === 'sk_apoiador');
      A.c.drain();
      await T.cmd(A.token, 'jobs.unequip', { slot: 'skin' });
      await A.c.waitFor((x) => x.t === 'mpf', 3000);
      await T.teleport(A, 'vila', vila.spawn[0], vila.spawn[1]);
    }

    // ---------------- Caçador ----------------
    section('Caçador');
    T.grant('bia_job', (p) => { for (const id of p.team) { const x = p.monsters[id]; x.level = 40; x.hpFrac = 1; x.ko = false; } p.items.t_trapper_1 = 1; p.energy = { v: 200, t: Date.now() }; });
    const bosque = T.content().maps.bosque;
    await T.teleport(Bp, 'bosque', bosque.spawn[0], bosque.spawn[1]);
    let fight = null;
    for (let i = 0; i < 6 && !(fight && fight.json && fight.json.result && fight.json.result.winner === 0); i++) fight = await T.fightNearest(Bp);
    const rw = fight && fight.json && fight.json.result ? fight.json.result.rewards : null;
    const foes = fight && fight.json && fight.json.battle ? fight.json.battle.setup.teamB : [];
    const reach = foes.filter((x) => G.resLevelOfMonster(x.level) <= 1).length;
    check('vitória contra selvagem: o Caçador extrai de cada monstro (docilizado ou não)', rw && rw.extract && Object.values(rw.extract.items).reduce((s, n) => s + n, 0) === reach && rw.extract.skipped === foes.length - reach, JSON.stringify(rw && rw.extract) + ' ' + foes.map((x) => x.level).join(','));
    st = await T.state(Bp);
    check('extrair dá XP de Caçador e não gasta energia', (!reach || st.jobs.trapper.xp > 0) && st.stats.extracted === reach);
    T.grant('bia_job', (p) => { delete p.items.t_trapper_1; });

    // ---------------- receitas e fabricação ----------------
    section('Receitas, bancada e fabricação');
    T.grant('ana_job', (p) => { p.items.rc_cura_1 = 2; p.items.rc_cura_5 = 1; p.items.rc_pocao_docile_1 = 1; });
    r = await T.cmd(A.token, 'jobs.learn', { item: 'rc_cura_1' });
    check('aprender receita: o pergaminho some e a receita fica para sempre', r.status === 200 && r.json.state.recipes.cura_1 && r.json.state.items.rc_cura_1 === 1);
    r = await T.cmd(A.token, 'jobs.learn', { item: 'rc_cura_1' });
    check('receita já conhecida: não aprende de novo (o pergaminho fica para vender)', r.status === 409 && r.json.state === undefined);
    r = await T.cmd(A.token, 'jobs.learn', { item: 'r_peixe_1' });
    check('só receita se aprende', r.status === 400);
    await T.teleport(A, 'vila', vila.spawn[0], vila.spawn[1]);
    r = await T.cmd(A.token, 'jobs.craft', { recipe: 'cura_1' });
    check('fabricar longe da bancada: recusado', r.status === 409 && /bancada/.test(r.json.error));
    await T.goToNpc(A, 'oficina');
    r = await T.cmd(A.token, 'jobs.craft', { recipe: 'cura_1' });
    check('sem ingredientes: diz o que falta', r.status === 409 && /Faltam ingredientes/.test(r.json.error));
    r = await T.cmd(A.token, 'jobs.craft', { recipe: 'bonus_1' });
    check('receita desconhecida: recusada', r.status === 409 && /não conhece/.test(r.json.error));
    r = await T.cmd(A.token, 'jobs.craft', { recipe: 'nada_disso' });
    check('receita que não existe: recusada', r.status === 400);
    const cost = G.JOB_RECIPES.cura_1.cost;
    T.grant('ana_job', (p) => { for (const [it, q] of Object.entries(cost)) p.items[it] = q * 3; });
    st = await T.state(A);
    r = await T.cmd(A.token, 'jobs.craft', { recipe: 'cura_1', qty: 3 });
    // XP de Cozinheiro: a da receita (o XP dos ingredientes) x 3, subindo de nível se passar
    const cookWant = { jobs: { cook: Object.assign({}, st.jobs.cook) } };
    G.addJobXp(cookWant, 'cook', G.JOB_RECIPES.cura_1.xp * 3);
    check('fabricar 3 de uma vez: ingredientes gastos, comida na bolsa, XP de Cozinheiro', r.status === 200 && r.json.made === 6 && r.json.xp === G.JOB_RECIPES.cura_1.xp * 3 && r.json.state.items.f_cura_1 === 6 && Object.keys(cost).every((it) => !r.json.state.items[it]) && r.json.state.jobs.cook.lv === cookWant.jobs.cook.lv && r.json.state.jobs.cook.xp === cookWant.jobs.cook.xp && r.json.state.stats.crafted === 3, JSON.stringify(r.json && { made: r.json.made, xp: r.json.state && r.json.state.jobs.cook, want: cookWant.jobs.cook }));
    r = await T.cmd(A.token, 'jobs.learn', { item: 'rc_cura_5' });
    T.grant('ana_job', (p) => { for (const [it, q] of Object.entries(G.JOB_RECIPES.cura_5.cost)) p.items[it] = q; });
    r = await T.cmd(A.token, 'jobs.craft', { recipe: 'cura_5' });
    check('receita acima do nível da profissão: recusada', r.status === 409 && /nível 5/.test(r.json.error));
    r = await T.cmd(A.token, 'jobs.learn', { item: 'rc_pocao_docile_1' });
    T.grant('ana_job', (p) => { for (const [it, q] of Object.entries(G.JOB_RECIPES.pocao_docile_1.cost)) p.items[it] = q; });
    st = await T.state(A);
    r = await T.cmd(A.token, 'jobs.craft', { recipe: 'pocao_docile_1' });
    check('Fabricante de Poções: as poções vão para o estoque de poções', r.status === 200 && r.json.state.potions.docile === (st.potions.docile || 0) + 2);
    r = await T.cmd(A.token, 'jobs.craft', { recipe: 'cura_1', qty: 999 });
    check('quantidade fora do limite: recusada', r.status === 400);
    // XP de fabricação sobe o nível
    T.grant('ana_job', (p) => { p.jobs.cook = { lv: 1, xp: G.jobXpToNext(1) - 1 }; for (const [it, q] of Object.entries(cost)) p.items[it] = q; });
    r = await T.cmd(A.token, 'jobs.craft', { recipe: 'cura_1' });
    check('XP de fabricação sobe a profissão de nível (com aviso)', r.status === 200 && r.json.state.jobs.cook.lv === 2 && r.json.up && r.json.notes.some((x) => /Cozinheiro subiu para o nível 2/.test(x)));

    // ---------------- equipamento do treinador ----------------
    section('Equipamento do treinador');
    T.grant('ana_job', (p) => { p.items.j_anel_1 = 1; p.items.j_anel_3 = 1; p.items.j_anel_5 = 1; p.items.j_colar_1 = 1; p.items.sk_aprendiz = 1; });
    r = await T.cmd(A.token, 'jobs.equip', { item: 'j_anel_1' });
    r = await T.cmd(A.token, 'jobs.equip', { item: 'j_anel_3' });
    check('dois anéis: um em cada mão', r.status === 200 && r.json.state.gear.anel1 === 'j_anel_1' && r.json.state.gear.anel2 === 'j_anel_3' && !r.json.state.items.j_anel_1);
    r = await T.cmd(A.token, 'jobs.equip', { item: 'j_anel_5', slot: 'anel1' });
    check('terceiro anel troca: o que saiu volta para a bolsa', r.status === 200 && r.json.state.gear.anel1 === 'j_anel_5' && r.json.state.items.j_anel_1 === 1);
    r = await T.cmd(A.token, 'jobs.equip', { item: 'j_anel_1', slot: 'colar' });
    check('anel não vai no lugar do colar', r.status === 400 || (r.status === 200 && r.json.state.gear.colar !== 'j_anel_1'));
    r = await T.cmd(A.token, 'jobs.equip', { item: 'r_peixe_1' });
    check('recurso não se equipa', r.status === 400);
    r = await T.cmd(A.token, 'jobs.equip', { item: 'j_colar_9' });
    check('joia que você não tem: recusada', r.status === 409);
    // regeneração fora da luta
    r = await T.cmd(A.token, 'jobs.equip', { item: 'j_colar_1' });
    let mid = null;
    T.grant('ana_job', (p) => { mid = p.team[0]; p.monsters[mid].hpFrac = 0.5; p.monsters[mid].ko = false; p.regenT = Date.now() - 10 * 60e3; });
    st = await T.state(A);
    check('colar Vital: monstros recuperam vida fora da luta com o tempo', Math.abs(st.monsters[mid].hpFrac - (0.5 + 0.004 * 10)) < 0.002, st.monsters[mid].hpFrac);
    // skin
    A.c.drain();
    r = await T.cmd(A.token, 'jobs.equip', { item: 'sk_aprendiz' });
    const plusSkin = await A.c.waitFor((x) => x.t === '+' && x.id === A.c.me, 2000);
    const ch = T.db.characterByAccount(A.id);
    check('skin: todos veem a roupa nova; o personagem salvo não muda', r.status === 200 && plusSkin && plusSkin.look.outfit === G.AVATAR_OPTIONS.outfit.indexOf('avental') && ch.look.outfit === LOOK.outfit);
    A.c.drain();
    r = await T.cmd(A.token, 'jobs.unequip', { slot: 'skin' });
    const plusBack = await A.c.waitFor((x) => x.t === '+' && x.id === A.c.me, 2000);
    check('tirar a skin: volta a aparência do personagem', r.status === 200 && plusBack && plusBack.look.outfit === LOOK.outfit && r.json.state.items.sk_aprendiz === 1);
    r = await T.cmd(A.token, 'jobs.unequip', { slot: 'xx' });
    check('lugar inválido: recusado', r.status === 400);
    // docilidade (o servidor multiplica a chance)
    st = await T.state(A);
    check('anel Sereno soma docilidade (efeitos do treinador no servidor)', Math.abs(G.trainerFx(st).docility - 0.02 - 0.04) < 1e-9 || G.trainerFx(st).docility > 0);
    // nova conta não escolhe roupa de skin
    const reg = await T.login('davi_job');
    r = await T.cmd(reg.json.token, 'char.create', { name: 'Davi Job', look: Object.assign({}, LOOK, { outfit: G.AVATAR_OPTIONS.outfit.indexOf('nobre') }) });
    check('roupa de skin não se escolhe ao criar o personagem', r.status === 400);

    // ---------------- comidas ----------------
    section('Comidas do Cozinheiro');
    T.grant('ana_job', (p) => { for (const id of p.team) { p.monsters[id].hpFrac = 0.3; p.monsters[id].ko = false; } p.items.f_equipe_5 = 1; p.items.f_bonus_1 = 1; p.items.f_revive_1 = 1; });
    r = await T.cmd(A.token, 'item.use', { item: 'f_cura_1', monster: mid });
    check('comida de cura: um monstro', r.status === 200 && r.json.state.monsters[mid].hpFrac > 0.3);
    r = await T.cmd(A.token, 'item.use', { item: 'f_equipe_5' });
    st = r.json.state;
    check('comida para a equipe: cura todos de uma vez', r.status === 200 && st.team.every((id) => st.monsters[id].hpFrac >= 0.69));
    T.grant('ana_job', (p) => { p.monsters[mid].ko = true; p.monsters[mid].hpFrac = 0; });
    r = await T.cmd(A.token, 'item.use', { item: 'f_revive_1', monster: mid });
    check('comida que revive', r.status === 200 && !r.json.state.monsters[mid].ko && r.json.state.monsters[mid].hpFrac === G.ITEMS.f_revive_1.use.revive);
    r = await T.cmd(A.token, 'item.use', { item: 'f_bonus_1' });
    const food = G.ITEMS.f_bonus_1.use;
    check('comida com bônus: vale nas próximas lutas', r.status === 200 && r.json.state.food && r.json.state.food.battles === food.battles && r.json.state.food.id === 'f_bonus_1');
    T.grant('ana_job', (p) => { for (const id of p.team) { const x = p.monsters[id]; x.level = 40; x.hpFrac = 1; x.ko = false; } p.energy = { v: 200, t: Date.now() }; });
    await T.teleport(A, 'bosque', bosque.spawn[0], bosque.spawn[1]);
    fight = await T.fightNearest(A);
    const setupA = fight && fight.json && fight.json.battle ? fight.json.battle.setup.teamA : [];
    check('na luta contra selvagem a comida entra nos monstros e gasta uma luta', setupA.length && setupA.every((x) => x.food && JSON.stringify(x.food) === JSON.stringify(food.food)) && fight.json.result.rewards.food.battles === food.battles - 1);
    st = await T.state(A);
    check('…e fica guardada para as próximas', st.food && st.food.battles === food.battles - 1);
    const pvpCode = require('fs').readFileSync(require('path').join(__dirname, '..', 'server', 'pvp.js'), 'utf8') + require('fs').readFileSync(require('path').join(__dirname, '..', 'server', 'social.js'), 'utf8');
    check('PvP (Coliseu e duelo) não usa comida', !/foodFor/.test(pvpCode));

    // ---------------- receitas novas (v0.30) ----------------
    section('Mais 10 receitas por profissão de fabricação (v0.30), todas com efeito');
    {
      const before = { cook: 34, alchemist: 12, jeweler: 22, tamer: 13, tailor: 11, smith: 50 };
      // (as receitas de evento, v0.31, ficam fora da conta: vêm só do evento; e o colar Visão do Outro Mundo, v0.46, também)
      const count = (j) => G.JOB_RECIPE_IDS.filter((id) => G.JOB_RECIPES[id].job === j && !G.JOB_RECIPES[id].event && id !== 'colar_visao').length;
      check('cada profissão de fabricação tem 10 receitas a mais que na v0.29', G.CRAFT_JOB_IDS.every((j) => count(j) === before[j] + 10), G.CRAFT_JOB_IDS.map((j) => j + ' ' + count(j)).join(', '));
      const noFx = [];
      for (const id of G.JOB_RECIPE_IDS) {
        const r = G.JOB_RECIPES[id];
        if (r.out.potion) continue;
        const d = G.ITEMS[r.out.item], u = d.use || {};
        const fx = d.fx && Object.values(d.fx).some((v) => v > 0);
        const ok = d.kind === 'consumable' ? !!(u.heal || u.revive || u.healTeam || u.food || u.energy || u.boost || u.treat || u.dye != null || u.reviveTeam)
          : d.kind === 'tool' ? !d.rank || fx : d.kind === 'jewel' ? fx : d.kind === 'skin' ? !!d.look : d.kind === 'saddle' ? !!d.mount : d.kind === 'quest';
        if (!ok) noFx.push(id);
      }
      check('tudo o que se fabrica tem efeito (comida, energia, elixir, petisco, tinta, joia, traje, ferramenta, sela)', !noFx.length, noFx.join(', '));
      const fresh = (pre) => G.ITEM_IDS.filter((id) => pre.test(id));
      check('... frascos de energia guardam menos energia do que os ingredientes custam para coletar (guardar, não ganhar)', fresh(/^e_/).filter((id) => G.ITEMS[id].use.energy).every((id) => {
        const rc = G.JOB_RECIPE_IDS.find((r) => G.JOB_RECIPES[r].out.item === id);
        const W = G.JOB_RARITY_IDS.reduce((a, r) => a + G.JOB_RARITY[r].weight, 0);
        const avgEnergy = G.JOB_RARITY_IDS.reduce((a, r) => a + G.JOB_RARITY[r].weight * G.JOB_RARITY[r].energy, 0) / W;
        const spent = Object.entries(G.JOB_RECIPES[rc].cost).reduce((a, [res, q]) => a + q * G.resCost(res) * avgEnergy, 0);
        return spent > G.ITEMS[id].use.energy;
      }));
      check('... ferramentas reforçadas (nível 4) e de mestre (nível 8) para as 5 profissões de coleta, coletando mais rápido e com mais XP', G.GATHER_JOB_IDS.every((j) => G.ITEMS['t_' + j + '_4r'].rank === 1 && G.ITEMS['t_' + j + '_8m'].rank === 2
        && (j === 'trapper' ? G.ITEMS['t_' + j + '_8m'].fx.jobXp > G.ITEMS['t_' + j + '_4r'].fx.jobXp : G.ITEMS['t_' + j + '_8m'].fx.gatherSpeed > G.ITEMS['t_' + j + '_4r'].fx.gatherSpeed && G.ITEMS['t_' + j + '_8m'].fx.jobXp > 0)));
      const p0 = { jobs: { farmer: { lv: 8 } }, items: { t_farmer_8: 1, t_farmer_8m: 1, t_farmer_4r: 1, t_farmer_5: 1 } };
      check('... a melhor ferramenta que alcança o recurso entra sozinha (mestre > reforçada > comum)', G.toolFor(p0, 'farmer', 8).id === 't_farmer_8m' && G.toolFor(p0, 'farmer', 3).id === 't_farmer_8m'
        && G.toolFor({ jobs: { farmer: { lv: 7 } }, items: p0.items }, 'farmer', 3).id === 't_farmer_4r' && G.toolFor({ jobs: { farmer: { lv: 7 } }, items: p0.items }, 'farmer', 5).id === 't_farmer_5'
        && G.bestTool({ jobs: { farmer: { lv: 8 } }, items: p0.items }, 'farmer').id === 't_farmer_8m');
      check('... os trajes novos usam roupas e acessórios que já existem e não repetem o visual de outro traje', (() => {
        const looks = G.ITEM_IDS.filter((id) => G.ITEMS[id].kind === 'skin').map((id) => JSON.stringify(G.ITEMS[id].look));
        return new Set(looks).size === looks.length && fresh(/^sk_/).every((id) => G.validLook(Object.assign({}, G.DEFAULT_LOOK, G.ITEMS[id].look), true));
      })());
      // no servidor
      T.grant('ana_job', (p) => {
        Object.assign(p.items, { e_gota_energia: 1, e_tonico_saber: 2, e_essencia_saber: 1, pt_1: 1, f_caldo_restaurador: 1, tn_2: 1 });
        p.energy = { v: 100, t: Date.now() }; p.boosts = {}; delete p.treat;
      });
      r = await T.cmd(A.token, 'item.use', { item: 'e_gota_energia' });
      check('Gota de Energia: +15 de energia', r.status === 200 && G.energyInfo(r.json.state, Date.now()).v === 115, JSON.stringify(r.json.error || r.json.state.energy));
      r = await T.cmd(A.token, 'item.use', { item: 'e_tonico_saber' });
      check('Tônico do Saber: +20% de XP por 10 vitórias', r.status === 200 && r.json.state.boosts.xp.mult === 1.2 && r.json.state.boosts.xp.wins === 10);
      r = await T.cmd(A.token, 'item.use', { item: 'e_essencia_saber' });
      check('... a Essência do Saber (mais forte) assume e soma as vitórias', r.status === 200 && r.json.state.boosts.xp.mult === 1.3 && r.json.state.boosts.xp.wins === 25);
      r = await T.cmd(A.token, 'item.use', { item: 'e_tonico_saber' });
      check('... e um elixir mais fraco não entra com um mais forte valendo', r.status === 409);
      r = await T.cmd(A.token, 'item.use', { item: 'pt_1' });
      check('Petisco Crocante: +5% de docilidade nas próximas 3 tentativas', r.status === 200 && r.json.state.treat && r.json.state.treat.bonus === 0.05 && r.json.state.treat.tries === 3);
      T.grant('ana_job', (p) => { for (const id of p.team) { p.monsters[id].ko = true; p.monsters[id].hpFrac = 0; } });
      r = await T.cmd(A.token, 'item.use', { item: 'f_caldo_restaurador' });
      st = r.json.state;
      check('Caldo Restaurador: revive a equipe toda com 25% da vida', r.status === 200 && st.team.every((id) => !st.monsters[id].ko && st.monsters[id].hpFrac === 0.25));
      const dyeMon = st.team.find((id) => !st.monsters[id].model && Math.round(st.monsters[id].colors.h) !== 0);
      r = await T.cmd(A.token, 'item.use', { item: 'tn_2', monster: dyeMon });
      check('Tinta Vermelha: pinta a cor principal do monstro (e gasta a tinta)', r.status === 200 && r.json.state.monsters[dyeMon].colors.h === 0 && !r.json.state.items.tn_2);
      // o petisco vale na docilização e gasta uma tentativa
      T.grant('ana_job', (p) => { for (const id of p.team) { p.monsters[id].hpFrac = 1; p.monsters[id].ko = false; } p.potions.docile = 5; });
      await T.teleport(A, 'bosque', bosque.spawn[0], bosque.spawn[1]);
      let tried = null;
      for (let k = 0; k < 4 && !tried; k++) {
        const f = await T.fightNearest(A);
        if (f && f.json && f.json.result && f.json.result.canDocilize) tried = await T.cmd(A.token, 'battle.docilize', { battleId: f.json.battle.id, potion: 'docile' });
        if (!tried) await sleep(300);
      }
      st = await T.state(A);
      check('... o petisco entra na tentativa de docilizar e gasta uma das 3', !!tried && tried.status === 200 && st.treat && st.treat.tries === 2, JSON.stringify(st.treat));
      // ferramenta reforçada: mais rápida que a comum do mesmo nível (a melhor entra sozinha)
      T.grant('ana_job', (p) => { p.jobs.farmer = { lv: 4, xp: 0 }; p.items.t_farmer_4 = 1; p.items.t_farmer_4r = 1; p.energy = { v: 100, t: Date.now() }; });
      const n4 = putNode('vila', 'farmer', { lv: 4 });
      await stand(A, n4);
      st = await T.state(A);
      m = await gather(A, n4);
      const base = G.trainerFx(st).gatherSpeed || 0;
      check('Enxada Reforçada: coleta mais rápido que a enxada comum do mesmo nível', m && m.t === 'gather.start' && m.ms === Math.round(G.gatherSeconds(4, 'comum', base + G.ITEMS.t_farmer_4r.fx.gatherSpeed) * 1000)
        && m.ms < Math.round(G.gatherSeconds(4, 'comum', base) * 1000), JSON.stringify(m));
      await sleep(100);
      A.c.send({ t: 'gather.stop' });
    }

    // ---------------- Mercado ----------------
    section('Itens das profissões no Mercado de Jogadores');
    const done = { step: 9, n: 0, done: true, started: 1, finished: 1 };
    T.grant('ana_job', (p) => { p.quests.primeiros_passos = done; p.items.r_vegetal_1 = 10; p.potions.docile = 5; p.crystals = 0; });
    T.grant('bia_job', (p) => { p.quests.primeiros_passos = done; p.crystals = 100; p.items = {}; });
    r = await T.cmd(A.token, 'market.create', { kind: 'item', side: 'sell', item: 'r_vegetal_1', qty: 4, price: 6 });
    check('vender lote de recursos: sai da bolsa e fica guardado', r.status === 200 && r.json.state.items.r_vegetal_1 === 6 && r.json.offer.item === 'r_vegetal_1' && r.json.offer.itemName === G.ITEMS.r_vegetal_1.name);
    const offItem = r.json.offer;
    r = await T.cmd(A.token, 'market.create', { kind: 'item', side: 'sell', item: 'r_vegetal_1', qty: 50, price: 6 });
    check('mais do que tem: recusado', r.status === 409);
    r = await T.cmd(A.token, 'market.create', { kind: 'item', side: 'sell', item: 'seed', qty: 1, price: 6 });
    const nonJob = G.ITEM_IDS.find((id) => !G.ITEMS[id].job);
    const r2 = await T.cmd(A.token, 'market.create', { kind: 'item', side: 'sell', item: nonJob, qty: 1, price: 6 });
    check('só itens das profissões e poções vão ao Mercado', r.status === 400 && r2.status === 400);
    r = await T.cmd(Bp.token, 'market.items', {});
    check('resumo dos itens: melhor preço de cada lado', r.status === 200 && r.json.items.some((x) => x.item === 'r_vegetal_1' && x.sell && x.sell.best === 1.5 && x.job === 'farmer'));
    r = await T.cmd(Bp.token, 'market.items', { job: 'miner' });
    check('filtro por profissão', r.status === 200 && !r.json.items.some((x) => x.item === 'r_vegetal_1'));
    r = await T.cmd(Bp.token, 'market.items', { item: 'r_vegetal_1' });
    check('livro de um item: lotes à venda', r.status === 200 && r.json.sells.length === 1 && r.json.sells[0].qty === 4);
    r = await T.cmd(Bp.token, 'market.fill', { id: offItem.id });
    check('comprar o lote: os itens chegam', r.status === 200 && r.json.state.items.r_vegetal_1 === 4 && r.json.state.crystals === 94);
    st = await T.state(A);
    check('quem vendeu recebe os cristais menos a taxa', st.crystals === 6 - G.marketFee(6));
    r = await T.cmd(Bp.token, 'market.create', { kind: 'item', side: 'buy', item: 'r_vegetal_1', qty: 3, price: 9 });
    check('pedido de compra: os cristais ficam guardados', r.status === 200 && r.json.state.crystals === 85);
    const offBuy = r.json.offer;
    r = await T.cmd(A.token, 'market.fill', { id: offBuy.id });
    check('atender o pedido: entrega os itens e recebe os cristais', r.status === 200 && r.json.state.items.r_vegetal_1 === 3 && r.json.state.crystals === st.crystals + 9 - G.marketFee(9));
    st = await T.state(Bp);
    check('quem pediu recebe os itens', st.items.r_vegetal_1 === 7);
    r = await T.cmd(A.token, 'market.create', { kind: 'item', side: 'sell', item: 'p:docile', qty: 3, price: 2 });
    check('poções também vão ao Mercado', r.status === 200 && r.json.state.potions.docile === 2);
    const offPot = r.json.offer;
    r = await T.cmd(A.token, 'market.cancel', { id: offPot.id });
    check('cancelar: as poções voltam', r.status === 200 && r.json.state.potions.docile === 5);
    r = await T.cmd(A.token, 'market.create', { kind: 'item', side: 'sell', item: 'p:nada', qty: 1, price: 2 });
    check('poção que não existe: recusada', r.status === 400);
    T.grant('ana_job', (p) => { p.items.t_farmer_1 = 1; });
    r = await T.cmd(A.token, 'market.create', { kind: 'item', side: 'sell', item: 'j_colar_1', qty: 1, price: 2 });
    check('o que está equipado não vai ao Mercado', r.status === 409 && /equipado/.test(r.json.error));

    // ---------------- conquistas e estatísticas ----------------
    section('Contadores');
    st = await T.state(A);
    check('coletas, fabricações e extrações contam (conquistas)', st.stats.gathered >= 2 && st.stats.crafted >= 4 && typeof st.stats.extracted === 'number');
  } catch (e) {
    check('sem erro inesperado', false, e.stack);
  } finally {
    T.close();
  }
  console.log('\n' + sb.pass + ' passaram, ' + sb.fail + ' falharam');
  process.exit(sb.fail ? 1 : 0);
})();
