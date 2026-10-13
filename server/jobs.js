'use strict';
// =============================================================
// Profissões (v0.20) — tudo decidido aqui (dados em js/data/jobs.js):
//  - coleta: o mundo (server/world.js) mantém os recursos de cada canal e
//    chama gatherCheck (antes de andar até lá e ao começar) e gather (no
//    fim da espera): ferramenta, nível da profissão e energia conferidos de
//    novo, energia gasta, recurso e XP entregues numa transação.
//  - Caçador: trapperExtract, chamado no fim de cada vitória contra
//    selvagens (cada monstro vencido, docilizado ou não).
//  - receitas: aprender (item da bolsa vira receita conhecida) e fabricar
//    na bancada da Oficina das Profissões (NPC de papel "jobs", na vila).
//  - Oficina: ferramentas de nível 1 e as receitas marcadas (shop).
//  - equipamento do treinador (p.gear): joias, sela/montaria e skin; os
//    efeitos (trainerFx) valem aqui no servidor: docilidade, regeneração
//    fora da luta, coleta mais rápida, XP de profissão, materiais e
//    velocidade no mapa (o mundo recebe por world.setGear).
//  - comidas com bônus: p.food vale nas próximas lutas que não são PvP
//    (foodFor põe o bônus nos monstros da montagem da luta; o motor aplica).
// =============================================================

function createJobs(H) {
  const { G, db, fail } = H;
  const has = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const C = () => H.C();
  const progress = () => H.progress;

  // ---------------- estado ----------------
  function init(p) {
    if (!p.jobs || typeof p.jobs !== 'object' || Array.isArray(p.jobs)) p.jobs = {};
    for (const j of G.JOB_IDS) {
      const x = p.jobs[j];
      if (!x || !Number.isInteger(x.lv) || x.lv < 1 || x.lv > G.JOB_MAX || !Number.isInteger(x.xp) || x.xp < 0) p.jobs[j] = { lv: x && Number.isInteger(x.lv) ? G.clamp(x.lv, 1, G.JOB_MAX) : 1, xp: 0 };
    }
    if (!p.recipes || typeof p.recipes !== 'object' || Array.isArray(p.recipes)) p.recipes = {};
    if (!p.gear || typeof p.gear !== 'object' || Array.isArray(p.gear)) p.gear = {};
    if (p.food && !(p.food.battles > 0 && p.food.stats && typeof p.food.stats === 'object')) p.food = null;
    for (const k of ['gathered', 'crafted', 'extracted']) if (p.stats[k] == null) p.stats[k] = 0;
  }
  // regeneração fora da luta (joias): pela hora, como a energia (p.regenT = desde quando conta)
  function regenSync(p, t = Date.now()) {
    const fx = G.trainerFx(p);
    const last = Number.isFinite(p.regenT) ? p.regenT : t;
    p.regenT = t;
    if (!fx.regen || !(t > last) || !p.monsters) return;
    const add = fx.regen * (t - last) / 60000;
    for (const id in p.monsters) {
      const m = p.monsters[id];
      if (!m.ko && m.hpFrac > 0 && m.hpFrac < 1) m.hpFrac = Math.min(1, m.hpFrac + add);
    }
  }
  const jobName = (j) => G.JOBS[j].name;
  const toolText = (job) => { const t = G.JOBS[job].tool; return (/a$/.test(t) ? 'sua ' : 'seu ') + t.toLowerCase(); };
  // XP de profissão com o desconto de recurso/receita bem abaixo do nível e os bônus somados: o do
  // equipamento do treinador e os de quem paga (passe premium e assinatura)
  // tool: a ferramenta usada (as reforçadas e as de mestre do Ferreiro somam XP de profissão, v0.30)
  function xpFor(p, job, base, itemLv, tool) {
    const fx = G.trainerFx(p), paid = progress().paidXp(p);
    const toolXp = tool && tool.fx && tool.fx.jobXp || 0;
    return Math.max(1, Math.round(base * G.jobGrayMult(G.jobLevel(p, job), itemLv) * (1 + (fx.jobXp || 0) + toolXp + paid.pass + paid.sub)));
  }
  function gainXp(p, job, n, notes) {
    const r = G.addJobXp(p, job, n);
    if (r.after > r.before && notes) notes.push(jobName(job) + ' subiu para o nível ' + r.after + '!');
    return r;
  }
  function rollRarity(rand, weights) {
    const W = weights || G.JOB_RARITY;
    let x = rand() * G.JOB_RARITY_IDS.reduce((s, r) => s + (W[r].weight != null ? W[r].weight : W[r]), 0);
    for (const r of G.JOB_RARITY_IDS) { x -= W[r].weight != null ? W[r].weight : W[r]; if (x < 0) return r; }
    return 'comum';
  }

  // ---------------- coleta (chamada pelo mundo) ----------------
  // node: { job, lv, rar, item } — confere tudo e diz quanto tempo leva (ms)
  function gatherNeeds(p, node) {
    if (!p || p.phase !== 'playing') fail(409, 'Comece o jogo antes.');
    const job = node.job;
    const lv = G.jobLevel(p, job);
    const tool = G.bestTool(p, job);
    if (!tool) {
      const top = G.topToolOwned(p, job);
      if (top) fail(409, 'Sua ferramenta é nível ' + top.lv + ', acima do seu nível de ' + jobName(job) + ' (' + lv + '). Use uma de nível ' + lv + ' ou menos.');
      fail(409, 'Você precisa de ' + (/a$/.test(G.JOBS[job].tool) ? 'uma ' : 'um ') + G.JOBS[job].tool.toLowerCase() + ' para coletar isto (compre na Oficina das Profissões, na vila).');
    }
    if (node.lv > tool.lv) fail(409, 'Recurso nível ' + node.lv + ': ' + toolText(job) + ' (nível ' + tool.lv + ') só coleta até o nível ' + tool.lv + '.');
    const energy = G.gatherEnergy(node.lv, node.rar);
    progress().needEnergy(p, energy, 'coletar este recurso');
    // a ferramenta que alcança o recurso com o melhor efeito (reforçada e de mestre coletam mais rápido)
    const use = G.toolFor(p, job, node.lv) || tool;
    const fx = G.trainerFx(p);
    const speed = (fx.gatherSpeed || 0) + (use.fx && use.fx.gatherSpeed || 0);
    return { ms: Math.round(G.gatherSeconds(node.lv, node.rar, speed) * 1000), energy, tool: use };
  }
  function gatherCheck(account, node) {
    const p = H.upgrade(db.loadPlayer(account.id));
    return gatherNeeds(p, node);
  }
  function gather(account, node) {
    return db.tx(() => {
      const p = H.upgrade(db.loadPlayer(account.id));
      const need = gatherNeeds(p, node);
      progress().spendEnergy(p, need.energy, 'coletar este recurso');
      progress().addItem(p, node.item, 1);
      const notes = [];
      const xp = xpFor(p, node.job, G.gatherXp(node.lv, node.rar), node.lv, need.tool);
      const r = gainXp(p, node.job, xp, notes);
      p.stats.gathered++;
      // eventos (v0.31): a Minhoca Dourada do Festival da Pesca pode vir junto com a pesca
      const worm = H.events ? H.events.onGather(p, node) : null;
      // missões: juntar itens (o recurso foi para a bolsa) e coletar com uma profissão (tutorial)
      H.story.event(p, { type: 'items' }, notes, null);
      H.story.event(p, { type: 'gather', job: node.job }, notes, null);
      notes.push(...progress().check(p));
      db.savePlayer(account.id, p, Date.now());
      return { item: node.item, n: 1, xp, job: node.job, lv: r.after, up: r.after > r.before, energy: need.energy, worm, notes, state: p };
    });
  }

  // ---------------- Caçador: extrair de cada selvagem vencido ----------------
  function trapperExtract(p, enemies, rand) {
    const tool = G.bestTool(p, 'trapper');
    if (!tool) return null;
    const out = { items: {}, xp: 0, skipped: 0, notes: [] };
    for (const m of enemies) {
      const lv = G.resLevelOfMonster(m.level);
      if (lv > tool.lv) { out.skipped++; continue; }
      const rar = rollRarity(rand);
      const cats = G.JOB_RES_POOL.trapper[rar];
      const id = G.resId(cats[Math.floor(rand() * cats.length)], lv);
      progress().addItem(p, id, 1);
      out.items[id] = (out.items[id] || 0) + 1;
      out.xp += xpFor(p, 'trapper', G.trapperXp(lv, rar), lv, G.toolFor(p, 'trapper', lv));
      p.stats.extracted++;
    }
    if (out.skipped) out.notes.push('Seu bumerangue (nível ' + tool.lv + ') não alcança ' + (out.skipped > 1 ? out.skipped + ' destes monstros' : 'este monstro') + ': precisa de um bumerangue do nível do recurso.');
    if (out.xp) { const r = gainXp(p, 'trapper', out.xp, out.notes); out.lv = r.after; out.up = r.after > r.before; }
    return Object.keys(out.items).length || out.notes.length ? out : null;
  }

  // ---------------- receitas que caem ----------------
  // nível perto do nível dos recursos da região; as receitas que a Oficina não vende têm preferência
  function recipeDrop(p, kind, monsterLevel, rand) {
    const chance = G.JOB_TUNING.recipeDrop[kind] || 0;
    if (!(rand() < chance)) return null;
    const lv = G.clamp(G.resLevelOfMonster(monsterLevel) + (kind === 'wild' ? 0 : 1), 1, G.JOB_MAX);
    const near = G.JOB_RECIPE_IDS.filter((id) => Math.abs(G.JOB_RECIPES[id].lv - lv) <= 1 && !G.JOB_RECIPES[id].quest && !G.JOB_RECIPES[id].event);
    const special = near.filter((id) => !G.JOB_RECIPES[id].shop);
    const pool = special.length && rand() < 0.75 ? special : near;
    if (!pool.length) return null;
    const id = 'rc_' + pool[Math.floor(rand() * pool.length)];
    progress().addItem(p, id, 1);
    return id;
  }

  // ---------------- comidas com bônus (lutas que não são PvP) ----------------
  // põe o bônus nos monstros da montagem (cópias) e gasta uma luta; devolve o que ficou
  function foodFor(p, monsters) {
    const f = p.food;
    if (!f || !(f.battles > 0)) return null;
    for (const m of monsters) m.food = Object.assign({}, f.stats);
    f.battles--;
    const left = { id: f.id, battles: f.battles };
    if (f.battles <= 0) p.food = null;
    return left;
  }

  // ---------------- equipamento (aparência e velocidade para o mundo) ----------------
  function gearView(p, baseLook) {
    const g = G.gearOf(p);
    const fx = G.trainerFx(p);
    const mount = G.mountOf(p);
    return { spd: Math.round((1 + (fx.moveSpeed || 0)) * 1000) / 1000, water: !!fx.water, fly: !!fx.fly, mount: mount ? mount.model : null, skin: g.skin ? G.ITEMS[g.skin].look : null, baseLook: baseLook || null,
      sight: !!fx.sight };   // (v0.46) vê a perfeição dos monstros no mapa
  }
  function pushGear(accountId, p) {
    const ch = db.characterByAccount(accountId);
    H.world.setGear(accountId, gearView(p, ch ? ch.look : null));
  }
  // o jogador está na água agora (só dá para ficar lá com montaria que nada, voa ou navega)?
  function inWater(accountId) {
    const pos = H.world.presence(accountId);
    const map = pos && C().maps[pos.map];
    return !!(map && map.ground[pos.y][pos.x] === 'w');
  }
  // descer de uma montaria que voa (ou trocar por uma que não voa) em cima de um obstáculo (v0.33): o personagem
  // pousa no chão livre mais perto, a até 2 células (o mundo o leva, applyGear); longe de qualquer chão, é recusado.
  // from/to: a montaria de agora e a de depois (null: a pé). A água continua com a regra dela (inWater).
  function landCheck(ctx, from, to, what) {
    if (!from || !from.fly || (to && to.fly)) return;
    if (!H.world.canLand(ctx.account.id, { water: !!G.mountWater(to), fly: false }, 2)) fail(409, 'Você está voando por cima de um obstáculo: chegue perto de um chão livre antes de ' + what + '.');
  }

  // ---------------- comandos ----------------
  function register(Cmd) {
    // Oficina das Profissões: o que vende (perto da bancada)
    Cmd['jobs.shop'] = (ctx) => {
      const p = H.need(ctx);
      H.needRole(ctx, 'jobs', 'a Oficina das Profissões (na vila)');
      return {
        catalog: G.JOB_SHOP_IDS.map((id) => {
          const d = G.ITEMS[id];
          return { id, name: d.name, kind: d.kind, job: d.job, lv: d.lv, price: d.price, desc: d.desc, color: d.color, known: d.kind === 'recipe' && has(p.recipes, d.recipe) };
        }),
      };
    };
    Cmd['jobs.buy'] = (ctx, a) => {
      const p = H.need(ctx);
      H.needRole(ctx, 'jobs', 'a Oficina das Profissões (na vila)');
      if (typeof a.item !== 'string' || !G.JOB_SHOP_IDS.includes(a.item)) fail(400, 'A Oficina não vende isso.');
      const d = G.ITEMS[a.item];
      const n = H.int(a.qty == null ? 1 : a.qty, 'Quantidade', 1, 10);
      const cost = d.price * n;
      if (p.gold < cost) fail(409, 'Ouro insuficiente (custa ' + cost + ').');
      p.gold -= cost;
      progress().addItem(p, a.item, n);
      ctx.dirty = true;
      return { bought: n, item: a.item };
    };
    // aprender uma receita da bolsa (o item some; a receita fica para sempre)
    Cmd['jobs.learn'] = (ctx, a) => {
      const p = H.need(ctx);
      const id = typeof a.item === 'string' && has(G.ITEMS, a.item) ? a.item : null;
      const d = id && G.ITEMS[id];
      if (!d || d.kind !== 'recipe') fail(400, 'Isso não é uma receita.');
      if (progress().count(p, id) < 1) fail(409, 'Você não tem essa receita.');
      if (has(p.recipes, d.recipe)) fail(409, 'Você já conhece essa receita (dá para vender ou trocar o pergaminho).');
      progress().takeItem(p, id, 1);
      p.recipes[d.recipe] = Date.now();
      const notes = [];
      H.story.event(p, { type: 'learn', recipe: d.recipe }, notes, null);
      ctx.dirty = true;
      return { learned: d.recipe, notes };
    };
    // fabricar na bancada: receita conhecida, nível da profissão e ingredientes conferidos aqui
    Cmd['jobs.craft'] = (ctx, a) => {
      const p = H.need(ctx);
      H.needRole(ctx, 'jobs', 'a bancada da Oficina das Profissões (na vila)');
      if (typeof a.recipe !== 'string' || !has(G.JOB_RECIPES, a.recipe)) fail(400, 'Receita desconhecida.');
      const r = G.JOB_RECIPES[a.recipe];
      if (!has(p.recipes, r.id)) fail(409, 'Você não conhece essa receita.');
      // receita de missão (o casco do barco): uma vez, enquanto a missão pede
      if (r.quest && H.story.questState(p, r.quest) !== 'active') fail(409, 'Essa receita é da missão ' + (H.C().quests[r.quest] ? H.C().quests[r.quest].name : r.quest) + '.');
      if (r.quest && progress().count(p, r.out.item) > 0) fail(409, 'Você já fez o ' + r.name + ': leve para a Artesã Iolanda.');
      const lv = G.jobLevel(p, r.job);
      if (r.lv > lv) fail(409, 'Essa receita pede ' + jobName(r.job) + ' nível ' + r.lv + ' (você é nível ' + lv + ').');
      const n = H.int(a.qty == null ? 1 : a.qty, 'Quantidade', 1, r.quest ? 1 : G.JOB_TUNING.craftMax);
      const missing = Object.entries(r.cost).filter(([item, q]) => progress().count(p, item) < q * n).map(([item, q]) => (q * n - progress().count(p, item)) + 'x ' + G.ITEMS[item].name);
      if (missing.length) fail(409, 'Faltam ingredientes: ' + missing.join(', ') + '.');
      for (const [item, q] of Object.entries(r.cost)) progress().takeItem(p, item, q * n);
      if (r.out.potion) p.potions[r.out.potion] = (p.potions[r.out.potion] || 0) + r.out.n * n;
      else progress().addItem(p, r.out.item, r.out.n * n);
      const notes = [];
      const xp = xpFor(p, r.job, r.xp, r.lv) * n;
      const up = gainXp(p, r.job, xp, notes);
      p.stats.crafted += n;
      // missões: fabricar (tutorial) e juntar itens
      H.story.event(p, { type: 'craft', recipe: r.id, count: n }, notes, null);
      H.story.event(p, { type: 'items' }, notes, null);
      ctx.dirty = true;
      return { made: r.out.n * n, name: r.name.replace(/ \(\d+\)$/, ''), xp, job: r.job, lv: up.after, up: up.after > up.before, notes };
    };
    // equipar joia, sela ou skin (sai da bolsa; o que estava no lugar volta). Desde a v0.32.1 equipar uma sela já monta:
    // a montaria só vale montada, então "Montar" na Bolsa (ou no botão do mapa) é um toque só
    Cmd['jobs.equip'] = (ctx, a) => {
      const p = H.need(ctx);
      const id = typeof a.item === 'string' && has(G.ITEMS, a.item) ? a.item : null;
      const d = id && G.ITEMS[id];
      if (!d || !['jewel', 'saddle', 'skin'].includes(d.kind)) fail(400, 'Isso não se equipa.');
      if (progress().count(p, id) < 1) fail(409, 'Você não tem ' + d.name + '.');
      let slot;
      if (d.kind === 'saddle') slot = 'sela';
      else if (d.kind === 'skin') slot = 'skin';
      else if (d.slot === 'colar') slot = 'colar';
      else {
        if (a.slot != null) slot = H.oneOf(a.slot, ['anel1', 'anel2'], 'Lugar');
        else { const g = G.gearOf(p); slot = !g.anel1 ? 'anel1' : !g.anel2 ? 'anel2' : 'anel1'; }
      }
      const g = G.gearOf(p);
      // montaria que anda na água (nada, voa ou navega) não sai debaixo de quem está na água
      if (slot === 'sela' && g.mounted && G.mountWater(G.ITEMS[g.sela].mount) && !G.mountWater(d.mount) && inWater(ctx.account.id)) fail(409, 'Saia da água antes de trocar de montaria.');
      if (slot === 'sela' && g.mounted) landCheck(ctx, G.ITEMS[g.sela].mount, d.mount, 'trocar de montaria');
      regenSync(p);
      progress().takeItem(p, id, 1);
      if (g[slot]) progress().addItem(p, g[slot], 1);
      p.gear = Object.assign({}, g, { [slot]: id }, slot === 'sela' ? { mounted: true } : null);
      ctx.dirty = true;
      ctx.after = () => pushGear(ctx.account.id, p);
      return { gear: G.gearOf(p) };
    };
    Cmd['jobs.unequip'] = (ctx, a) => {
      const p = H.need(ctx);
      const slot = H.oneOf(a.slot, G.GEAR_SLOTS, 'Lugar');
      const g = G.gearOf(p);
      if (!g[slot]) fail(409, 'Não há nada aí.');
      if (slot === 'sela' && g.mounted && G.mountWater(G.ITEMS[g.sela].mount) && inWater(ctx.account.id)) fail(409, 'Saia da água antes de guardar a montaria.');
      if (slot === 'sela' && g.mounted) landCheck(ctx, G.ITEMS[g.sela].mount, null, 'guardar a montaria');
      regenSync(p);
      progress().addItem(p, g[slot], 1);
      p.gear = Object.assign({}, g, { [slot]: null }, slot === 'sela' ? { mounted: false } : null);
      ctx.dirty = true;
      ctx.after = () => pushGear(ctx.account.id, p);
      return { gear: G.gearOf(p) };
    };
    // montar / descer da montaria (a sela equipada; descer deixa a sela equipada para montar de novo com um toque)
    Cmd['jobs.mount'] = (ctx, a) => {
      const p = H.need(ctx);
      if (typeof a.on !== 'boolean') fail(400, 'Opção inválida.');
      const g = G.gearOf(p);
      if (a.on && !g.sela) fail(409, 'Você não tem sela equipada: toque em Montar numa sela da Bolsa (o Domador faz selas).');
      if (!a.on && g.mounted && G.mountWater(G.ITEMS[g.sela].mount) && inWater(ctx.account.id)) fail(409, 'Saia da água antes de descer da montaria.');
      if (!a.on && g.mounted) landCheck(ctx, G.ITEMS[g.sela].mount, null, 'descer da montaria');
      regenSync(p);
      p.gear = Object.assign({}, g, { mounted: a.on && !!g.sela });
      ctx.dirty = true;
      ctx.after = () => pushGear(ctx.account.id, p);
      return { mounted: p.gear.mounted };
    };
  }

  // o mundo pergunta a aparência e a velocidade ao entrar no jogo
  function attach() {
    H.world.onHello((s, account) => {
      const p = H.upgrade(db.loadPlayer(account.id));
      if (p && p.phase === 'playing') H.world.applyGear(s, gearView(p, s.char ? s.char.look : null));
    });
  }

  return {
    init, regenSync, gatherCheck, gather, trapperExtract, recipeDrop, foodFor, gearView, pushGear, rollRarity, register, attach,
    READ_ONLY: ['jobs.shop'],
  };
}

module.exports = { createJobs };
