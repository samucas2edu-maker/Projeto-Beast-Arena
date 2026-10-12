'use strict';
// =============================================================
// Profissões (v0.20) no aparelho: Equipe › Profissões
//  - Níveis: as 11 profissões (nível, XP, ferramenta ou receitas)
//  - Fabricar: receitas conhecidas, ingredientes e quantidade (na bancada
//    da Oficina das Profissões, na vila)
//  - Oficina: ferramentas de nível 1 e receitas à venda (perto da Artesã)
//  - Equipamento (desde a v0.37 na Bolsa › Equipamento, jobsGear): colar, dois anéis, sela (montar/descer; Montar numa
//    sela da bolsa já equipa e monta) e skin, os efeitos somados e a comida com bônus em uso
// O servidor decide tudo (server/jobs.js); aqui só se mostra e se pede.
// =============================================================

Object.assign(Screens, {
  JOB_TABS: [['jobs', 'Níveis', 'star'], ['craft', 'Fabricar', 'craft'], ['oficina', 'Oficina', 'shop']],
  jobs(tab) {
    if (!Game.s) return Game.continueGame();
    // o equipamento mudou para a Bolsa (v0.37)
    if (tab === 'gear') return Screens.bag('gear');
    tab = tab || Screens._jobsTab || 'jobs';
    if (!Screens.JOB_TABS.some(([t]) => t === tab)) tab = 'jobs';
    Screens._jobsTab = tab;
    Screens.current = 'jobs';
    Screens.topbar();
    const body = el('div');
    UI.setScreen(el('div', null, [
      UI.screenHead('Equipe'),
      Screens.subTabs(Screens.TEAM_TABS, 'jobs', () => Screens.team()),
      Screens.subTabs(Screens.JOB_TABS, tab, (t) => Screens.jobs(t)),
      body,
      el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]),
    ]));
    Tips.maybe('profissoes');
    if (tab === 'craft') Screens.jobsCraft(body);
    else if (tab === 'oficina') Screens.jobsShop(body);
    else Screens.jobsLevels(body);
  },
  // perto da bancada da Oficina? (só para avisar; quem confere é o servidor)
  nearBench() {
    const me = World.me();
    if (!me) return false;
    for (const e of World.ents.values()) if (e.kind === 'npc' && e.role === 'jobs' && Math.max(Math.abs(e.x - me.x), Math.abs(e.y - me.y)) <= TALK_RANGE + 1) return true;
    return false;
  },
  benchNote() {
    return Screens.nearBench() ? null : el('p', { class: 'small warn-text' }, 'A bancada fica na Oficina das Profissões, na vila (fale com a Artesã Iolanda). Lá você fabrica e compra.');
  },
  have(id) { const it = Game.s.items || {}; return Object.prototype.hasOwnProperty.call(it, id) ? it[id] : 0; },

  // ---------------- níveis ----------------
  jobsLevels(body) {
    const s = Game.s;
    for (const kind of ['gather', 'craft']) {
      // v0.45: a explicação no "?" do título e o que cada profissão faz ao tocar no nome (telas mais simples)
      const panel = el('div', { class: 'panel' }, [el('div', { class: 'row panel-head' }, [el('h2', null, kind === 'gather' ? 'Profissões de coleta' : 'Profissões de fabricação'),
        UI.hint(kind === 'gather'
          ? 'Ganhe XP coletando: toque num recurso do mapa com a ferramenta da profissão (uma ferramenta nível N coleta recursos até o nível N, e só se usa até o nível da profissão). Cada recurso gasta um pouco de energia. O Caçador extrai couro, lã e mais de cada selvagem vencido.'
          : 'Ganhe XP fabricando: aprenda a receita (na bolsa) e faça na bancada da Oficina das Profissões, na vila. Receitas só até o nível da profissão.')])]);
      for (const id of JOB_IDS.filter((j) => JOBS[j].kind === kind)) {
        const j = JOBS[id], st = (s.jobs && s.jobs[id]) || { lv: 1, xp: 0 };
        const need = jobXpToNext(st.lv);
        let info;
        if (kind === 'gather') {
          const tool = bestTool(s, id), top = topToolOwned(s, id);
          info = tool ? 'Ferramenta: ' + ITEMS[tool.id].name + ' (até o nível ' + tool.lv + ')' : top ? 'Sua ferramenta (nível ' + top.lv + ') está acima do seu nível' : 'Sem ' + j.tool.toLowerCase() + ' (compre na Oficina)';
        } else {
          const all = JOB_RECIPE_IDS.filter((r) => JOB_RECIPES[r].job === id);
          info = 'Receitas: ' + all.filter((r) => s.recipes && s.recipes[r]).length + ' de ' + all.length;
        }
        panel.appendChild(el('div', { class: 'job-row' }, [
          UI.itemIcon('job:' + id, 32),
          el('div', { class: 'it-info' }, [
            UI.fold(el('b', null, j.name + ' · nível ' + st.lv + (st.lv >= JOB_MAX ? ' (máximo)' : '')), () => el('span', { class: 'small' }, j.desc)),
            el('div', { class: 'bar xp' }, el('i', { style: { width: (need ? clamp(st.xp / need, 0, 1) * 100 : 100) + '%' } })),
            el('span', { class: 'small muted' }, (need ? st.xp + ' / ' + need + ' XP · ' : '') + info),
          ]),
        ]));
      }
      body.appendChild(panel);
    }
    const st = s.stats || {};
    body.appendChild(el('p', { class: 'small muted' }, 'Coletados: ' + (st.gathered || 0) + ' · Fabricados: ' + (st.crafted || 0) + ' · Extraídos (Caçador): ' + (st.extracted || 0)));
    // bônus de XP de profissão agora (equipamento + passe premium + assinatura, somados)
    const gear = trainerFx(s).jobXp || 0;
    const bonus = (gear ? ['Equipamento +' + Math.round(gear * 100) + '%'] : []).concat(UI.paidXpText());
    body.appendChild(el('p', { class: 'small ' + (bonus.length ? 'ok-text' : 'muted') }, bonus.length ? 'Bônus de XP de profissão: ' + bonus.join(' · ') + '.'
      : 'Sem bônus de XP de profissão agora: joias, selas e skins (Bolsa › Equipamento), o Passe de Temporada premium e a assinatura aceleram.'));
  },

  // ---------------- fabricar ----------------
  costRow(item, q, n) {
    const have = Screens.have(item), need = q * n;
    return el('span', { class: 'cost' + (have >= need ? ' ok' : ' miss') }, [UI.itemIcon(item, 16), need + 'x ' + ITEMS[item].name + ' (' + have + ')']);
  },
  maxCraft(r) {
    // receita de missão (o casco do barco): um só, e só enquanto ele não está na bolsa
    let n = r.quest ? (Screens.have(r.out.item) > 0 ? 0 : 1) : JOB_TUNING.craftMax;
    for (const [item, q] of Object.entries(r.cost)) n = Math.min(n, Math.floor(Screens.have(item) / q));
    return n;
  },
  // a missão pede para fabricar agora? (a bancada já abre na profissão dela)
  questCraftJob() {
    const q = (Game.quests || []).find((x) => !x.done && x.target && x.target.type === 'craft' && x.target.recipe && JOB_RECIPES[x.target.recipe]);
    return q ? JOB_RECIPES[q.target.recipe].job : null;
  },
  jobsCraft(body) {
    const s = Game.s;
    const job = Screens._craftJob && JOBS[Screens._craftJob] && JOBS[Screens._craftJob].kind === 'craft' ? Screens._craftJob : Screens.questCraftJob() || CRAFT_JOB_IDS[0];
    const sel = el('select', { onchange: () => { Screens._craftJob = sel.value; Screens.jobs('craft'); } }, CRAFT_JOB_IDS.map((j) => el('option', { value: j, selected: j === job ? true : null }, JOBS[j].name + ' (nível ' + jobLevel(s, j) + ')')));
    body.appendChild(el('div', { class: 'panel' }, [el('label', { class: 'form-field' }, [el('span', null, 'Profissão'), sel]), Screens.benchNote()]));
    const lv = jobLevel(s, job);
    const all = JOB_RECIPE_IDS.filter((id) => JOB_RECIPES[id].job === job).sort((a, b) => JOB_RECIPES[a].lv - JOB_RECIPES[b].lv);
    const known = all.filter((id) => s.recipes && s.recipes[id]);
    // pergaminhos de receita na bolsa (ainda não aprendidos)
    const scrolls = all.filter((id) => !(s.recipes && s.recipes[id]) && Screens.have('rc_' + id) > 0);
    if (scrolls.length) {
      body.appendChild(el('div', { class: 'panel' }, [el('h2', null, 'Receitas na bolsa')].concat(scrolls.map((id) => el('div', { class: 'item-row' }, [
        UI.itemIcon('rc_' + id, 32),
        el('div', { class: 'it-info' }, [el('b', null, ITEMS['rc_' + id].name), el('span', { class: 'small muted' }, 'Nível ' + JOB_RECIPES[id].lv)]),
        el('button', { class: 'btn small primary', onclick: () => Screens.learnRecipe('rc_' + id, () => Screens.jobs('craft')) }, 'Aprender'),
      ])))));
    }
    const panel = el('div', { class: 'panel' }, [el('h2', null, 'Receitas conhecidas (' + known.length + ')')]);
    if (!known.length) panel.appendChild(el('p', { class: 'small muted' }, 'Nenhuma ainda. Compre receitas na Oficina, ou consiga as raras com monstros, chefes, missões, eventos e no Mercado.'));
    for (const id of known) {
      const r = JOB_RECIPES[id];
      const out = r.out.potion ? POTIONS[r.out.potion] : ITEMS[r.out.item];
      const max = Screens.maxCraft(r), locked = r.lv > lv;
      const craft = (n) => Game.act(async () => {
        const res = await Game.cmd('jobs.craft', { recipe: id, qty: n });
        UI.toast('Fabricou ' + res.made + 'x ' + res.name + ' · +' + res.xp + ' XP de ' + JOBS[res.job].name, 'ok');
        Sound.play(res.up ? 'level' : 'coin');
        Game.notes(res.notes);
        Screens.jobs('craft');
      });
      panel.appendChild(el('div', { class: 'recipe' + (locked ? ' locked' : '') }, [
        el('div', { class: 'row' }, [UI.itemIcon(r.out.potion ? 'p:' + r.out.potion : r.out.item, 32),
          el('b', null, r.name + (ITEMS[r.out.item] && ITEMS[r.out.item].masterpiece ? ' ★' : '')), el('span', { class: 'small muted' }, ' · nível ' + r.lv + ' · ' + r.xp + ' XP')]),
        el('p', { class: 'small' }, out.desc || ''),
        el('div', { class: 'costs' }, Object.entries(r.cost).map(([item, q]) => Screens.costRow(item, q, 1))),
        locked ? el('p', { class: 'small warn-text' }, 'Pede ' + JOBS[job].name + ' nível ' + r.lv + ' (você é nível ' + lv + ').') : el('div', { class: 'btn-row' }, [
          el('button', { class: 'btn small primary', disabled: max < 1 || null, onclick: () => craft(1) }, 'Fabricar 1'),
          max >= 5 && !r.quest ? el('button', { class: 'btn small', onclick: () => craft(5) }, 'Fabricar 5') : null,
          max > 1 && !r.quest ? el('button', { class: 'btn small', onclick: () => craft(max) }, 'Máximo (' + max + ')') : null,
        ]),
      ]));
    }
    body.appendChild(panel);
    const others = all.filter((id) => !(s.recipes && s.recipes[id]));
    if (others.length) {
      body.appendChild(el('details', { class: 'panel' }, [el('summary', null, 'Outras receitas de ' + JOBS[job].name + ' (' + others.length + ')')].concat(others.map((id) => {
        const r = JOB_RECIPES[id];
        const from = r.shop ? 'à venda na Oficina' : r.quest ? 'de missão: o tutorial das profissões, com a Artesã Iolanda' : 'rara: cai de monstros e chefes, ou vem de missões, eventos e do Mercado';
        return el('div', { class: 'item-row' }, [UI.itemIcon('rc_' + id, 32), el('div', { class: 'it-info' }, [el('b', null, r.name), el('span', { class: 'small muted' }, 'Nível ' + r.lv + ' · ' + from)])]);
      }))));
    }
  },
  learnRecipe(item, after) {
    return Game.act(async () => {
      const r = await Game.cmd('jobs.learn', { item });
      UI.toast('Receita aprendida: ' + JOB_RECIPES[r.learned].name + '!', 'ok');
      Sound.play('level');
      Game.notes(r.notes);
      if (after) after();
    });
  },

  // ---------------- Oficina (loja) ----------------
  jobsShop(body) {
    body.appendChild(el('p', { class: 'muted' }, 'Carregando a Oficina...'));
    Game.load(async () => {
      let r;
      try { r = await Game.cmd('jobs.shop'); }
      catch (e) {
        if (Screens.current !== 'jobs') return;
        body.innerHTML = '';
        body.appendChild(el('div', { class: 'panel' }, [el('h2', null, 'Oficina das Profissões'), el('p', null, e.message || 'Não foi possível abrir a Oficina.'),
          el('p', { class: 'small muted' }, 'Ela fica na vila, ao lado da bancada: fale com a Artesã Iolanda. Ferramentas de nível 1 e receitas são vendidas lá; as ferramentas melhores são feitas pelo Ferreiro.')]));
        return;
      }
      if (Screens.current !== 'jobs') return;
      body.innerHTML = '';
      const s = Game.s;
      const buy = (it) => Game.act(async () => {
        await Game.cmd('jobs.buy', { item: it.id });
        UI.toast('Comprou ' + it.name + '.', 'ok');
        Sound.play('coin');
        Screens.jobs('oficina');
      });
      const row = (it) => el('div', { class: 'item-row' }, [
        UI.itemIcon(it.id, 32),
        el('div', { class: 'it-info' }, [el('b', null, it.name), el('span', { class: 'small muted' }, it.desc), Screens.outPreview(it.id)]),
        it.known ? el('span', { class: 'small muted' }, 'Já conhece') : el('button', { class: 'btn small primary', disabled: s.gold < it.price || null, onclick: () => buy(it) }, it.price + ' ouro'),
      ]);
      const tools = r.catalog.filter((it) => it.kind === 'tool');
      body.appendChild(el('div', { class: 'panel' }, [el('h2', null, 'Ferramentas (nível 1)'), el('p', { class: 'small muted' }, 'Para começar uma profissão de coleta. As de nível 2 a 10 são feitas pelo Ferreiro (ou compradas de outros jogadores no Mercado).')].concat(tools.map(row))));
      const job = Screens._shopJob && JOBS[Screens._shopJob] && JOBS[Screens._shopJob].kind === 'craft' ? Screens._shopJob : CRAFT_JOB_IDS[0];
      const sel = el('select', { onchange: () => { Screens._shopJob = sel.value; Screens.jobs('oficina'); } }, CRAFT_JOB_IDS.map((j) => el('option', { value: j, selected: j === job ? true : null }, JOBS[j].name)));
      const recs = r.catalog.filter((it) => it.kind === 'recipe' && it.job === job).sort((a, b) => a.lv - b.lv);
      body.appendChild(el('div', { class: 'panel' }, [el('h2', null, 'Receitas'), el('label', { class: 'form-field' }, [el('span', null, 'Profissão'), sel]),
        el('p', { class: 'small muted' }, 'A receita comprada vai para a bolsa: use "Aprender" e ela fica com você para sempre. As raras (obras-primas e outras) não são vendidas aqui.')].concat(recs.map(row))));
    });
  },

  // ---------------- equipamento do treinador ----------------
  // ícone de um item na lista (js/itemicons.js); a sela mostra a própria montaria (js/models/mounts.js)
  // ref: id do item (ou o item da história vindo do servidor); nada = vaga vazia
  itemIcon(ref, size) {
    const id = typeof ref === 'string' ? ref : ref && ref.id;
    const d = id && Object.prototype.hasOwnProperty.call(ITEMS, id) ? ITEMS[id] : null;
    if (d && d.kind === 'saddle' && d.mount && typeof Mounts !== 'undefined' && Mounts.def(d.mount.model)) return el('span', { class: 'mount-icon' }, Mounts.portrait(d.mount.model));
    if (!id) return el('span', { class: 'item-ic empty' }, el('span', { class: 'px-gap' }));
    return UI.itemIcon(ref, size || 32);
  },
  // prévia do que uma receita (ou o próprio item) faz: a montaria da sela e você vestido com a skin
  outPreview(id) {
    const d = Object.prototype.hasOwnProperty.call(ITEMS, id) ? ITEMS[id] : null;
    const r = d && d.kind === 'recipe' ? JOB_RECIPES[d.recipe] : null;
    const out = r ? r.out.item : d ? id : null;
    if (!out || !ITEMS[out] || !['saddle', 'skin'].includes(ITEMS[out].kind)) return null;
    const pv = ItemIcons.preview(out, Game.character && Game.character.look);
    return pv ? el('div', { class: 'out-preview' }, [pv, el('span', { class: 'tiny muted' }, ITEMS[out].kind === 'saddle' ? 'a montaria' : 'você com a skin')]) : null;
  },
  // a descrição da sela ganha o jeito de andar da montaria
  itemDesc(d) {
    if (d && d.kind === 'saddle' && d.mount && typeof Mounts !== 'undefined' && Mounts.def(d.mount.model)) return d.desc + ' ' + Mounts.blurb(d.mount.model);
    return d ? d.desc : '';
  },
  GEAR_LABELS: { colar: 'Colar', anel1: 'Anel (mão direita)', anel2: 'Anel (mão esquerda)', sela: 'Sela (montaria)', skin: 'Skin (aparência)' },
  jobsGear(body) {
    const s = Game.s, g = gearOf(s);
    const fx = fxText(trainerFx(s));
    body.appendChild(el('div', { class: 'panel' }, [el('h2', null, 'Efeitos do equipamento'), el('p', null, fx || 'Nenhum efeito ainda. Joias (Joalheiro), selas (Domador) e skins (Alfaiate) dão efeitos ao treinador.'),
      s.food ? el('p', { class: 'small' }, 'Comida em uso: ' + (ITEMS[s.food.id] ? ITEMS[s.food.id].name : 'comida') + ' · ' + foodText({ food: s.food.stats, battles: s.food.battles })) : null,
      s.treat && s.treat.tries > 0 ? el('p', { class: 'small' }, 'Petisco em uso: ' + (ITEMS[s.treat.id] ? ITEMS[s.treat.id].name : 'petisco') + ' · ' + foodText({ treat: { bonus: s.treat.bonus, tries: s.treat.tries } })) : null]));
    const panel = el('div', { class: 'panel' }, [el('h2', null, 'Equipado')]);
    for (const slot of GEAR_SLOTS) {
      const id = g[slot], d = id ? ITEMS[id] : null;
      const actions = [];
      if (slot === 'sela' && d) actions.push(el('button', { class: 'btn small primary', onclick: () => Screens.gearAct('jobs.mount', { on: !g.mounted }) }, g.mounted ? 'Descer' : 'Montar'));
      if (d) actions.push(el('button', { class: 'btn small', onclick: () => Screens.gearAct('jobs.unequip', { slot }) }, 'Tirar'));
      panel.appendChild(el('div', { class: 'item-row' }, [
        Screens.itemIcon(id),
        el('div', { class: 'it-info' }, [el('b', null, Screens.GEAR_LABELS[slot] + ': ' + (d ? d.name : '—')), d ? el('span', { class: 'small muted' }, Screens.itemDesc(d) + (slot === 'sela' ? (g.mounted ? ' (montado)' : ' (a pé: toque em Montar, aqui ou no botão da montaria no mapa)') : '')) : null]),
      ].concat(actions)));
    }
    body.appendChild(panel);
    // o que dá para equipar (da bolsa)
    const items = Object.keys(s.items || {}).filter((id) => s.items[id] > 0 && ITEMS[id] && ['jewel', 'saddle', 'skin'].includes(ITEMS[id].kind));
    const box = el('div', { class: 'panel' }, [el('h2', null, 'Na bolsa')]);
    if (!items.length) box.appendChild(el('p', { class: 'small muted' }, 'Nada para equipar. Peça a um Joalheiro, Domador ou Alfaiate (ou procure no Mercado de Jogadores).'));
    for (const id of items) {
      const d = ITEMS[id];
      const btns = d.kind === 'jewel' && d.slot === 'anel'
        ? [el('button', { class: 'btn small primary', onclick: () => Screens.gearAct('jobs.equip', { item: id, slot: 'anel1' }) }, 'Mão direita'), el('button', { class: 'btn small', onclick: () => Screens.gearAct('jobs.equip', { item: id, slot: 'anel2' }) }, 'Mão esquerda')]
        : d.kind === 'saddle' ? [el('button', { class: 'btn small primary', onclick: () => Screens.rideSaddle(id, () => Screens.bag('gear')) }, 'Montar')]
          : [el('button', { class: 'btn small primary', onclick: () => Screens.gearAct('jobs.equip', { item: id }) }, 'Equipar')];
      box.appendChild(el('div', { class: 'item-row' }, [Screens.itemIcon(id), el('div', { class: 'it-info' }, [el('b', null, d.name + ' ×' + s.items[id]), el('span', { class: 'small muted' }, Screens.itemDesc(d)), Screens.outPreview(id)])].concat(btns)));
    }
    body.appendChild(box);
  },
  gearAct(cmd, args) {
    return Game.act(async () => {
      await Game.cmd(cmd, args);
      Sound.play('ui');
      Screens.bag('gear');
    });
  },
  // "Montar" numa sela da bolsa (v0.32.1): equipa e já monta, um toque só (o servidor confere a água)
  rideSaddle(id, after) {
    return Game.act(async () => {
      await Game.cmd('jobs.equip', { item: id });
      Sound.play('ui');
      UI.toast('Montado: ' + ITEMS[id].name + '. Para descer, toque no botão da montaria, no canto do mapa.', 'ok', 2600);
      if (after) after();
    });
  },
  // o botão da montaria no mapa sem sela equipada e com mais de uma na bolsa: escolhe em qual montar
  saddlePicker() {
    const s = Game.s;
    const ids = s ? Object.keys(s.items || {}).filter((id) => s.items[id] > 0 && Object.prototype.hasOwnProperty.call(ITEMS, id) && ITEMS[id].kind === 'saddle') : [];
    if (!ids.length) return;
    const md = UI.modal(el('div', null, [el('p', { class: 'small muted' }, 'Escolha em qual montar. Depois, o botão da montaria no canto do mapa monta e desce com um toque.')].concat(ids.map((id) => el('div', { class: 'item-row' }, [
      Screens.itemIcon(id),
      el('div', { class: 'it-info' }, [el('b', null, ITEMS[id].name), el('span', { class: 'small muted' }, Screens.itemDesc(ITEMS[id]))]),
      el('button', { class: 'btn small primary', onclick: () => { md.close(); Screens.rideSaddle(id); } }, 'Montar'),
    ])))), { title: 'Montar', narrow: true });
  },
});
