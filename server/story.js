'use strict';
// =============================================================
// História: diálogos de NPC, marcadores (flags) e missões.
// Tudo roda no servidor: o aparelho recebe só o nó atual do diálogo
// (texto + opções que o jogador pode escolher agora) e pede "escolhi
// a opção i". As condições são conferidas de novo na escolha e os
// efeitos (dar ouro, um monstro inicial, começar missão, abrir a loja, desafiar) são
// aplicados aqui. O conteúdo fica em conteudo/ (ver CONTEUDO.md).
// =============================================================

// Etapa "faça X" (v0.44, pedido do dono do jogo: "o tutorial deve englobar todas as mecânicas do jogo"): o comando
// que conta e o papel do NPC onde ele se faz (a seta da missão vai até ele; null: em qualquer lugar). O servidor avisa
// a história depois que o comando deu certo (server/game.js); o conteúdo só aceita estes (server/content.js)
const QUEST_ACTS = {
  'shop.buy': 'shop', 'lab.skill': 'lab', 'lab.mutate': 'lab', 'lab.gene': 'lab', 'lab.part': 'lab', 'lab.trait': 'lab', 'lab.btrait': 'lab',
  'jobs.buy': 'jobs', 'pvp.defense': 'pvp', 'pvp.fight': 'pvp', 'trait.lock': null, 'item.use': null, 'team.swap': null, 'team.move': null,
  'daily.claim': null, 'daily.mission': null, 'jobs.equip': null, 'jobs.mount': null, 'world.travel': null, 'monster.release': null,
};

function createStory({ G, content, fail, progress }) {
  const C = () => content();
  const has = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);

  // ---------------- estado ----------------
  function questState(p, id) {
    const q = p.quests[id];
    return !q ? 'none' : q.done ? 'done' : 'active';
  }
  const maxLevel = (p) => Object.values(p.monsters).reduce((m, x) => Math.max(m, x.level), 0);
  // o prêmio de uma missão (v0.36): XP para cada monstro da equipe ativa, ouro, DNA e cristais pelo nível dela
  // (questLevelRewards; o que o conteúdo der de ouro, DNA e cristais soma por cima), mais os itens, as poções e os títulos
  function questRewards(q) {
    const lv = G.questLevelRewards(q.level, q.main), r = q.rewards;
    return { xp: lv.xp, gold: lv.gold + (r.gold || 0), dna: lv.dna + (r.dna || 0), crystals: lv.crystals + (r.crystals || 0), potions: r.potions, items: r.items, titles: r.titles };
  }

  // ---------------- condições ----------------
  // npc: quem está falando (para "selfBeaten")
  function test(p, c, npc) {
    if (!c) return true;
    for (const k of Object.keys(c)) {
      const v = c[k];
      switch (k) {
        case 'flag': if (!p.flags[v]) return false; break;
        case 'notFlag': if (p.flags[v]) return false; break;
        case 'quest': {
          const st = questState(p, v);
          if (c.state != null ? st !== c.state : st === 'none') return false;
          if (c.step != null && (st !== 'active' || p.quests[v].step !== c.step)) return false;
          break;
        }
        case 'state': case 'step': break;   // acompanham "quest"
        case 'gold': if (p.gold < v) return false; break;
        case 'monsters': if (Object.keys(p.monsters).length < v) return false; break;
        case 'level': if (maxLevel(p) < v) return false; break;
        case 'beaten': { const n = C().npcs[v]; if (!n || !n.trainer || !p.trainersBeaten[n.trainer.key]) return false; break; }
        case 'item': if (progress.count(p, v) < (c.qty || 1)) return false; break;
        case 'qty': break;   // acompanha "item"
        case 'title': if (!p.titles.includes(v)) return false; break;
        case 'boss': if (!(p.bosses && p.bosses[v] > 0)) return false; break;
        case 'selfBeaten': if (!npc || !npc.trainer || !!p.trainersBeaten[npc.trainer.key] !== v) return false; break;
        case 'all': if (!v.every((x) => test(p, x, npc))) return false; break;
        case 'any': if (!v.some((x) => test(p, x, npc))) return false; break;
        case 'not': if (test(p, v, npc)) return false; break;
        default: return false;
      }
    }
    return true;
  }

  // ---------------- missões ----------------
  function startQuest(p, id, notes, here) {
    const q = C().quests[id];
    if (!q || p.quests[id]) return false;
    p.quests[id] = { step: 0, n: 0, started: Date.now() };
    notes.push('Nova missão: ' + q.name);
    // a primeira etapa já cumprida (já tem os itens, já conhece a receita...) passa na hora
    if (doneAlready(p, q.steps[0].goal, here)) { settle(p, q.steps[0].goal); advance(p, id, notes, here); }
    flushDone(p, notes, here);
    return true;
  }
  // etapa que já vem cumprida ao começar: "vá até o mapa X" estando lá, "junte N itens" já tendo, "aprenda a
  // receita" já sabendo, "termine a missão X" com ela feita (v0.29)
  function doneAlready(p, g, here) {
    if (g.type === 'visit') return !!(here && here.map === g.map);
    if (g.type === 'collect') return progress.count(p, g.item) >= g.count;
    if (g.type === 'learn') return !!(p.recipes && Object.prototype.hasOwnProperty.call(p.recipes, g.recipe));
    if (g.type === 'quest') return questState(p, g.quest) === 'done';
    return false;
  }
  // o que a etapa cumprida leva ao passar ("consume": os itens juntados)
  function settle(p, g) { if (g.type === 'collect' && g.consume) progress.takeItem(p, g.item, g.count); }
  // missões que acabaram agora destravam etapas "termine a missão X" das outras (v0.29); a fila é de cada jogador
  const justDone = new WeakMap();
  function flushDone(p, notes, here) {
    const list = justDone.get(p);
    while (list && list.length) event(p, { type: 'quest', quest: list.shift() }, notes, here);
  }
  function finishQuest(p, id, notes) {
    const q = C().quests[id];
    const st = p.quests[id];
    st.done = true;
    st.finished = Date.now();
    const got = progress.applyRewards(p, questRewards(q), null, 'missão: ' + q.name);
    for (const f of q.rewards.flags) p.flags[f] = true;
    p.stats.questsDone++;
    const pass = progress && progress.passXp ? progress.passXp(p, 'quest') : 0;
    notes.push('Missão concluída: ' + q.name + (got.length ? ' (' + got.join(', ') + ')' : '') + (pass ? ' · +' + pass + ' pontos do Passe de Temporada' : ''));
    if (!justDone.has(p)) justDone.set(p, []);
    justDone.get(p).push(id);
  }
  const matches = (g, ev) => (g.map == null || g.map === ev.map) && (g.family == null || g.family === ev.family)
    && (g.element == null || g.element === ev.element) && (g.kind == null || g.kind === ev.kind) && (g.boss == null || g.boss === ev.boss);
  // ev: { type: 'talk'|'defeat'|'docilize'|'visit'|'trainer'|'items'|'gather'|'learn'|'craft'|'quest'|'do', npc, map,
  //       family, element, kind, count, job, recipe, quest, act }
  function event(p, ev, notes, here) {
    let changed = false;
    for (const id of Object.keys(p.quests)) {
      const st = p.quests[id];
      const q = C().quests[id];
      if (!q || st.done) continue;
      let step = q.steps[st.step];
      if (!step) continue;
      const g = step.goal;
      let hit = false;
      if (g.type !== ev.type && !(g.type === 'collect' && ev.type === 'items')) continue;
      if (g.type === 'talk' || g.type === 'trainer') hit = g.npc === ev.npc;
      else if (g.type === 'visit') hit = g.map === ev.map;
      else if (g.type === 'learn') hit = g.recipe === ev.recipe;
      else if (g.type === 'quest') hit = g.quest === ev.quest;
      else if (g.type === 'gather' || g.type === 'craft' || g.type === 'do') {
        // coletar com a profissão / fabricar a receita (v0.29, tutorial das profissões) / fazer uma ação do jogo (v0.44:
        // comprar, Laboratório, trancar um traço...): conta cada vez
        if (g.type === 'gather' ? g.job !== ev.job : g.type === 'craft' ? g.recipe !== ev.recipe : g.act !== ev.act) continue;
        const need = g.count || 1;
        st.n = Math.min(need, st.n + (ev.count || 1));
        changed = true;
        hit = st.n >= need;
        if (!hit) notes.push(q.name + ': ' + step.desc + ' (' + st.n + '/' + need + ')');
      }
      else if (g.type === 'collect') {
        // juntar itens na bolsa: conta o que o jogador tem agora ("consume" tira os itens ao cumprir)
        const have = progress.count(p, g.item);
        if (have !== st.n) { st.n = Math.min(g.count, have); changed = true; }
        hit = have >= g.count;
        if (hit && g.consume) progress.takeItem(p, g.item, g.count);
      }
      else if (matches(g, ev)) {
        st.n = Math.min(g.count, st.n + (ev.count || 1));
        changed = true;
        hit = st.n >= g.count;
        if (!hit) notes.push(q.name + ': ' + step.desc + ' (' + st.n + '/' + g.count + ')');
      }
      if (!hit) continue;
      changed = true;
      advance(p, id, notes, here);
    }
    if (justDone.has(p) && justDone.get(p).length) { flushDone(p, notes, here); changed = true; }
    return changed;
  }
  function advance(p, id, notes, here) {
    const q = C().quests[id];
    const st = p.quests[id];
    st.step++;
    st.n = 0;
    if (st.step >= q.steps.length) { finishQuest(p, id, notes); return; }
    notes.push(q.name + ': ' + q.steps[st.step].desc);
    // etapa já cumprida ao começar (doneAlready)
    const g = q.steps[st.step].goal;
    if (doneAlready(p, g, here)) { settle(p, g); advance(p, id, notes, here); }
  }
  // ---------------- guia da missão (v0.30): para onde ir agora ----------------
  // onde fica o alvo de uma etapa: { map, x, y, label } (um ponto) ou { map, label } (o mapa inteiro) ou null
  function goalPlace(p, g, depth) {
    const c = C();
    const npcAt = (id, label) => { const n = id && c.npcs[id]; return n ? { map: n.map, x: n.x, y: n.y, label: label || n.name } : null; };
    // recurso: a área da profissão no mapa (a da vila, no tutorial) ou o mapa onde ele nasce
    const resourcePlace = (job, lv) => {
      const maps = Object.keys(c.resources || {}).filter((m) => {
        const r = c.resources[m];
        return r && r.jobs && r.jobs[job] > 0 && (!lv || (r.levels[0] <= lv && lv <= r.levels[1]));
      });
      return maps.length ? { maps, job, label: G.JOBS[job] ? G.JOBS[job].name : job } : null;
    };
    switch (g.type) {
      case 'talk': case 'trainer': return npcAt(g.npc);
      case 'craft': return npcAt(Object.keys(c.npcs).find((id) => c.npcs[id].role === 'jobs'), 'Bancada da Oficina');
      case 'defeat': {
        const b = g.boss && c.bosses[g.boss];
        if (b) return { map: b.map, x: b.x, y: b.y, label: b.name, water: !!b.water };
        return g.map ? { map: g.map, label: c.maps[g.map] ? c.maps[g.map].name : g.map } : null;
      }
      case 'docilize': case 'visit': return g.map ? { map: g.map, label: c.maps[g.map] ? c.maps[g.map].name : g.map } : null;
      case 'gather': return resourcePlace(g.job, 0);
      case 'do': {
        // a ação do jogo (v0.44): o NPC da etapa ou o do papel em que ela se faz (Laboratório, Empório...); sem papel,
        // em qualquer lugar (sem seta)
        if (g.npc) return npcAt(g.npc);
        const role = QUEST_ACTS[g.act];
        return role ? npcAt(Object.keys(c.npcs).find((id) => c.npcs[id].role === role)) : null;
      }
      case 'collect': {
        const d = g.item && G.ITEMS[g.item];
        if (d && d.kind === 'resource') return resourcePlace(d.job, d.lv);
        return g.npc ? npcAt(g.npc) : null;
      }
      case 'quest': {
        // terminar outra missão: o alvo da etapa dela
        const st = p.quests[g.quest], q = c.quests[g.quest];
        if (!st || st.done || !q || depth > 3) return null;
        return goalPlace(p, q.steps[st.step].goal, depth + 1);
      }
      default: return null;   // aprender receita (na bolsa) e o resto: sem lugar no mapa
    }
  }
  // portal aberto para o jogador: sem requisito, com o requisito cumprido agora ou na conta de teste do administrador
  // (v0.47.1, p.adminUnlock: passa por todos os portais e a história fica onde está). A mesma regra no mapa
  // (visibility, server/game.js) e na seta das missões (v0.49: a seta da Caçada sumia nessa conta, porque o caminho
  // só passava pelos portais que a história já tinha aberto)
  const portalOpen = (p, pt) => !pt.requires || !!p.adminUnlock || test(p, pt.requires);
  // caminho de mapas pelos portais abertos para o jogador (portalOpen); devolve o primeiro portal a tomar no mapa de
  // agora, ou null se não houver caminho
  function firstPortal(p, from, targets) {
    const c = C();
    const goal = new Set(targets);
    const seen = new Map([[from, null]]);
    const queue = [from];
    while (queue.length) {
      const m = queue.shift();
      if (goal.has(m) && m !== from) {
        let cur = m, step = seen.get(cur);
        while (step && step.map !== from) { cur = step.map; step = seen.get(cur); }
        return step ? step.portal : null;
      }
      const map = c.maps[m];
      if (!map) continue;
      for (const pt of map.portals) {
        if (seen.has(pt.to) || !c.maps[pt.to]) continue;
        if (!portalOpen(p, pt)) continue;
        seen.set(pt.to, { map: m, portal: pt });
        queue.push(pt.to);
      }
    }
    return null;
  }
  // o próximo ponto para quem está em here = { map, x, y }: o alvo (mesmo mapa) ou o portal do caminho
  function guideFor(p, goal, here) {
    if (!here || !goal) return null;
    const c = C();
    const place = goalPlace(p, goal, 0);
    if (!place) return null;
    // recurso: a área da profissão neste mapa (o centro do retângulo mais perto) ou o mapa mais perto que tem
    if (place.maps) {
      if (place.maps.includes(here.map)) {
        const areas = c.resources[here.map].areas && c.resources[here.map].areas[place.job];
        if (!areas || !areas.length) return { here: true, label: place.label };
        let best = null;
        for (const [x0, y0, x1, y1] of areas) {
          const x = Math.round((x0 + x1) / 2), y = Math.round((y0 + y1) / 2), d = Math.hypot(x - here.x, y - here.y);
          if (!best || d < best.d) best = { x, y, d };
        }
        return { x: best.x, y: best.y, label: 'Área de ' + place.label };
      }
      const pt = firstPortal(p, here.map, place.maps);
      return pt ? { x: pt.x + Math.floor((pt.w || 1) / 2), y: pt.y + Math.floor((pt.h || 1) / 2), label: 'Para ' + (pt.label || c.maps[pt.to].name), portal: true } : null;
    }
    if (place.map === here.map) return place.x != null ? { x: place.x, y: place.y, label: place.label, water: place.water || undefined } : { here: true, label: place.label };
    const pt = firstPortal(p, here.map, [place.map]);
    return pt ? { x: pt.x + Math.floor((pt.w || 1) / 2), y: pt.y + Math.floor((pt.h || 1) / 2), label: 'Para ' + (pt.label || c.maps[pt.to].name), portal: true, to: place.label } : null;
  }
  function log(p, here) {
    const out = [];
    for (const id of Object.keys(p.quests)) {
      const q = C().quests[id];
      if (!q) continue;
      const st = p.quests[id];
      const step = !st.done ? q.steps[st.step] : null;
      out.push({
        id, name: q.name, desc: q.desc, main: q.main, placeholder: q.placeholder, done: !!st.done, level: q.level,
        step: st.done ? q.steps.length : st.step, steps: q.steps.length,
        stepDesc: step ? step.desc : null, n: st.n, count: step && step.goal.count ? step.goal.count : null,
        // para a interface marcar o NPC/mapa da etapa atual
        target: step ? { type: step.goal.type, npc: step.goal.npc || null, map: step.goal.map || null, item: step.goal.item || null, recipe: step.goal.recipe || null, job: step.goal.job || null, act: step.goal.act || null } : null,
        // v0.30: para onde ir agora a partir do mapa em que o jogador está (a tela desenha a seta)
        guide: step ? guideFor(p, step.goal, here) : null,
        started: st.started || 0, finished: st.finished || 0,
        rewards: questRewards(q),
      });
    }
    out.sort((a, b) => (a.done - b.done) || (b.main - a.main) || (b.started - a.started));
    return out;
  }

  // ---------------- diálogos ----------------
  const fill = (text, ctx) => text.replace(/\{player\}/g, ctx.charName || 'Treinador').replace(/\{npc\}/g, ctx.npc.name);
  function view(p, ctx, npc, nodeId) {
    const c = C();
    if (!npc.dialogue) {
      // NPC simples: uma fala (sorteada) e tchau
      const line = npc.lines[Math.floor(ctx.rand() * npc.lines.length)];
      return { npc: { id: npc.id, name: npc.name, role: npc.role }, text: [fill(line, Object.assign({}, ctx, { npc }))], choices: [], end: true };
    }
    const node = c.dialogues[npc.dialogue].nodes[nodeId];
    const pages = (Array.isArray(node.text) ? node.text : [node.text]).map((t) => fill(t, Object.assign({}, ctx, { npc })));
    let choices;
    if (node.choices) choices = node.choices.map((ch, i) => ({ i, text: fill(ch.text, Object.assign({}, ctx, { npc })), ok: test(p, ch.if, npc) })).filter((x) => x.ok).map(({ i, text }) => ({ i, text }));
    else if (node.next) choices = [{ i: 0, text: 'Continuar' }];
    else choices = [];
    return { npc: { id: npc.id, name: npc.name, role: npc.role }, node: nodeId, text: pages, choices, end: !choices.length };
  }
  function startNode(p, npc) {
    const d = C().dialogues[npc.dialogue];
    for (const s of d.start) if (test(p, s.if, npc)) return s.node;
    return null;
  }
  // efeitos (fx: lista). Presentes (ouro/poção) de diálogo só uma vez por jogador.
  function apply(p, ctx, list, onceKey, out) {
    for (const fx of list || []) {
      const k = Object.keys(fx)[0];
      const v = fx[k];
      switch (k) {
        case 'flag': if (fx.value === false) delete p.flags[v]; else p.flags[v] = true; break;
        case 'quest': startQuest(p, v, out.notes, ctx.here); break;
        case 'gold':
        case 'dna':   // (v0.44: a Cientista dá o DNA da primeira lição do Laboratório)
        case 'potion':
        case 'item': {
          const key = onceKey + ':' + k + ':' + (k === 'gold' || k === 'dna' ? '' : v);
          if (p.given[key]) break;
          p.given[key] = true;
          const n = fx.qty || 1;
          const r = k === 'gold' ? { gold: v } : k === 'dna' ? { dna: v } : k === 'potion' ? { potions: { [v]: n } } : { items: { [v]: n } };
          out.notes.push(...progress.applyRewards(p, r));
          break;
        }
        case 'take': {
          // entregar itens ao NPC (a opção deve ter a condição "item" para aparecer só com eles)
          const n = fx.qty || 1;
          progress.takeItem(p, v, n);
          out.notes.push('-' + n + ' ' + progress.itemName(v));
          break;
        }
        case 'title': if (progress.grantTitle(p, v)) out.notes.push('Novo título: "' + v + '"'); break;
        case 'heal':
          for (const id in p.monsters) { p.monsters[id].hpFrac = 1; p.monsters[id].ko = false; }
          out.healed = true;
          out.notes.push('Seus monstros foram totalmente curados!');
          break;
        case 'monster': if (ctx.giveStarter) ctx.giveStarter(p, v, out.notes); break;
        case 'open': out.open = v; break;
        case 'battle': out.battle = true; break;
        case 'teleport': out.teleport = { map: v.map, x: v.x, y: v.y }; break;
        default: break;
      }
    }
  }

  // começa a conversa (o jogador já está perto: conferido por quem chama)
  function talk(p, ctx, npcId) {
    const c = C();
    const npc = c.npcs[npcId];
    const out = { notes: [] };
    event(p, { type: 'talk', npc: npcId }, out.notes, ctx.here);
    if (!npc.dialogue) { p.talk = { npc: npcId, node: null }; out.dialog = view(p, ctx, npc, null); return out; }
    const nodeId = startNode(p, npc);
    if (!nodeId) { p.talk = null; out.dialog = { npc: { id: npc.id, name: npc.name, role: npc.role }, text: ['...'], choices: [], end: true }; return out; }
    p.talk = { npc: npcId, node: nodeId };
    apply(p, ctx, c.dialogues[npc.dialogue].nodes[nodeId].do, npc.dialogue + ':' + nodeId, out);
    out.dialog = view(p, ctx, npc, nodeId);
    return out;
  }
  // escolhe a opção i do nó atual
  function choose(p, ctx, i) {
    const c = C();
    if (!p.talk || !p.talk.node) fail(409, 'Nenhuma conversa em andamento.');
    const npc = c.npcs[p.talk.npc];
    const d = npc && npc.dialogue && c.dialogues[npc.dialogue];
    const node = d && d.nodes[p.talk.node];
    if (!node) { p.talk = null; fail(409, 'Essa conversa acabou.'); }
    const out = { notes: [] };
    let next = null;
    if (node.choices) {
      const ch = Number.isInteger(i) && i >= 0 && i < node.choices.length ? node.choices[i] : null;
      if (!ch || !test(p, ch.if, npc)) fail(409, 'Essa opção não está disponível.');
      apply(p, ctx, ch.do, npc.dialogue + ':' + p.talk.node + ':' + i, out);
      next = ch.next || null;
    } else if (node.next && i === 0) next = node.next;
    else fail(409, 'Essa opção não está disponível.');
    if (next) {
      p.talk = { npc: npc.id, node: next };
      apply(p, ctx, d.nodes[next].do, npc.dialogue + ':' + next, out);
      out.dialog = view(p, ctx, npc, next);
    } else {
      p.talk = null;
      out.dialog = null;
    }
    out.npc = npc;
    return out;
  }

  return { test, portalOpen, talk, choose, event, log, startQuest, questState, guideFor };
}

module.exports = { createStory, QUEST_ACTS };
