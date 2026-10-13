'use strict';
// =============================================================
// Telas dos sistemas do jogo:
//  - Bolsa (aba própria desde a v0.37: itens e o equipamento do treinador)
//  - Loja (comprar e vender), Diário (missões, bestiário, conquistas e títulos)
//  - Recompensa diária, Coliseu (PvP, ranking, histórico com replay)
//  - chefes: painel (comportamentos, escolha da equipe, sala do grupo) e docilização com a poção especial
//  - Configurações (som, vibração), Conta (a conta Google, sair e apagar
//    a conta) e o painel de Moderação (só para a equipe)
// O servidor decide tudo; estas telas mostram o que ele devolve e pedem.
// =============================================================

Object.assign(Game, {
  badges: { mail: 0, friends: 0 },
  today() { return new Date().toISOString().slice(0, 10); },   // dia UTC (o mesmo do servidor)
  isStaff() { return !!Game.account && (Game.account.role === 'mod' || Game.account.role === 'admin'); },
  isAdmin() { return !!Game.account && Game.account.role === 'admin'; },
  dailyReady() { return !!(Game.s && Game.s.daily && Game.s.daily.last !== Game.today()); },
  async refreshBadges() {
    if (!Game.s) return;
    try {
      const [m, f] = await Promise.all([Net.cmd('mail.list'), Net.cmd('friend.list')]);
      Game.badges.mail = m.unread;
      Game.badges.friends = f.incoming.length;
      Screens.topbar();
    } catch (e) { /* tenta de novo depois */ }
  },
  // chefe: o servidor já decidiu a luta (de um jogador ou do grupo; ou a Caçada aos Soberanos, m.hunt); o aparelho reproduz
  onBossFight(m) {
    Screens.closeBossPanel();
    Screens.closeHuntPanel();
    UI.closeAllModals();
    const battle = new Battle(JSON.parse(JSON.stringify(m.battle.setup)));
    const kind = m.hunt ? 'Caçada aos Soberanos' : m.type === 'global' ? 'Boss Global' : 'Boss Regional';
    const group = m.type === 'global' && !m.hunt;
    Screens.current = 'battle';
    Sound.play('boss');
    Sound.vibrate(60);
    BattleView.start(battle, {
      title: kind + ' · ' + m.boss + (m.hunt ? ' (nível ' + m.hunt.level + ')' : ''),
      rightLabel: () => (m.hunt ? 'CAÇADA' : m.type === 'global' ? 'BOSS GLOBAL' : 'BOSS REGIONAL'),
      sideNames: [group ? 'Seu grupo' : 'Sua equipe', m.boss], side: 0, music: 'boss', locked: true,   // sem pular nem acelerar (v0.45)
      playerLook: Game.character ? Game.character.look : null,
      extract: m.rewards ? m.rewards.extract : null,   // Caçador: o bumerangue no fim da vitória
      onEnd: (b) => {
        Game.verifyReplay(b, m.result);
        if (m.state) Game.s = m.state;
        Screens.topbar();
        const won = m.result.winner === 0;
        const rw = m.rewards;
        const body = el('div', null);
        for (const id of m.yours || []) {
          const mine = Game.mon(id);
          if (!mine) continue;
          const xp = rw && rw.xp ? rw.xp.find((x) => x.id === id) : null;
          body.appendChild(el('div', { class: 'result-row' }, [UI.spriteBox(mine, 1), el('div', { style: { flex: 1 } }, [
            el('div', { class: 'tiny' }, mine.name + (xp ? ' +' + xp.amount + ' XP' : '')),
            xp && xp.after > xp.before ? el('div', { class: 'small ok-text' }, 'Subiu de nível! ' + xp.before + ' » ' + xp.after) : null,
            UI.hpBar(mine.hpFrac, mine.ko),
          ])]));
        }
        if (won && rw) body.appendChild(el('p', null, ['Recompensa: ', el('span', { class: 'gold-text' }, rw.got.join(', ') || '—'), rw.first ? ' (primeira vitória contra este chefe!)' : '']));
        if (won && rw && rw.passXp) body.appendChild(UI.passGain(rw.passXp, rw.pass));
        const paid = won && rw ? UI.paidXpText(rw.xpBonus || {}) : [];
        if (paid.length) body.appendChild(el('p', { class: 'small ok-text' }, 'Bônus de XP: ' + paid.join(' · ') + '.'));
        if (won && rw && rw.xpLevel) body.appendChild(el('p', { class: 'small ' + (rw.xpLevel.mult > 0 ? 'muted' : 'danger-text') }, UI.xpLevelText(rw.xpLevel.mult, rw.xpLevel.min, true)));
        if (rw && rw.food) body.appendChild(el('p', { class: 'small muted' }, 'Comida com bônus: ' + (rw.food.battles > 0 ? 'vale por mais ' + rw.food.battles + (rw.food.battles > 1 ? ' lutas.' : ' luta.') : 'acabou nesta luta.')));
        if (!won) body.appendChild(el('p', { class: 'small' }, b.endReason === 'time' ? 'O tempo acabou e o chefe resistiu. ' + (group ? 'Vejam o que ele fez e voltem com a estratégia certa.' : 'Veja o que ele fez e volte com a estratégia certa.') : group ? 'O chefe venceu desta vez. Curem os monstros, olhem os comportamentos dele no painel e tentem de novo.' : 'O chefe venceu desta vez. Cure os monstros, olhe os comportamentos dele no painel e tente de novo.'));
        if (won && rw && rw.hunt) body.appendChild(el('p', { class: 'small ok-text' }, 'Caçada de hoje concluída! Amanhã tem outro chefe do vale.'));
        if (!won && m.hunt) body.appendChild(el('p', { class: 'small muted' }, 'A caçada de hoje continua: dá para tentar de novo (cada tentativa gasta energia).'));
        const close = () => { md.close(); Screens.world(); if (m.hunt) Game.refreshQuests(); };
        const actions = el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, BattleView.statsButton(b));
        if (won && rw && rw.capture) Screens.bossCaptureBox(body, actions, m.boss, rw.capture, close);
        else {
          if (won && rw && rw.owned) body.appendChild(el('p', { class: 'small muted' }, 'Você já tem ' + m.boss + ': ele é único.'));
          actions.appendChild(el('button', { class: 'btn primary', onclick: close }, 'Voltar ao mapa'));
        }
        body.appendChild(actions);
        const md = UI.modal(body, { title: won ? 'Chefe derrotado!' : 'Derrota', narrow: true, closable: false });
        if (won) Sound.play('coin');
        Game.notes(m.notes);
        Game.traitNews(m.newTraits);   // (v0.43) traços de batalha aprendidos nesta luta
      },
    });
  },
  // Ilha dos Desafios (v0.37): a luta do grupo contra um bando do nível 100; o servidor já decidiu tudo (quem lutou,
  // com quais monstros, o resultado e o prêmio de cada um), o aparelho reproduz e mostra
  onChallengeFight(m) {
    Screens.closeBossPanel();
    UI.closeAllModals();
    const battle = new Battle(JSON.parse(JSON.stringify(m.battle.setup)));
    const title = m.pack.name + ' de ' + m.pack.n + ' (nível ' + m.pack.level + ')';
    Screens.current = 'battle';
    Sound.vibrate(40);
    BattleView.start(battle, {
      title: 'Ilha dos Desafios · ' + title,
      rightLabel: () => 'ILHA DOS DESAFIOS',
      sideNames: ['Seu grupo', m.pack.name], side: 0,
      playerLook: Game.character ? Game.character.look : null,
      extract: m.rewards ? m.rewards.extract : null,   // Caçador: o bumerangue no fim da vitória
      onEnd: (b) => {
        Game.verifyReplay(b, m.result);
        if (m.state) Game.s = m.state;
        Screens.topbar();
        const won = m.result.winner === 0;
        const rw = m.rewards;
        const body = el('div', null);
        for (const id of m.yours || []) {
          const mine = Game.mon(id);
          if (!mine) continue;
          const xp = rw && rw.xp ? rw.xp.find((x) => x.id === id) : null;
          body.appendChild(el('div', { class: 'result-row' }, [UI.spriteBox(mine, 1), el('div', { style: { flex: 1 } }, [
            el('div', { class: 'tiny' }, mine.name + (xp ? ' +' + xp.amount + ' XP' : '')),
            xp && xp.after > xp.before ? el('div', { class: 'small ok-text' }, 'Subiu de nível! ' + xp.before + ' » ' + xp.after) : null,
            UI.hpBar(mine.hpFrac, mine.ko),
          ])]));
        }
        if (won && rw) body.appendChild(el('p', null, ['Recompensa: ', el('span', { class: 'gold-text' }, rw.got.join(', '))]));
        if (won && rw && rw.passXp) body.appendChild(UI.passGain(rw.passXp, rw.pass));
        const paid = won && rw ? UI.paidXpText(rw.xpBonus || {}) : [];
        if (paid.length) body.appendChild(el('p', { class: 'small ok-text' }, 'Bônus de XP: ' + paid.join(' · ') + '.'));
        if (won && rw && rw.xpLevel) body.appendChild(el('p', { class: 'small ' + (rw.xpLevel.mult > 0 ? 'muted' : 'danger-text') }, UI.xpLevelText(rw.xpLevel.mult, rw.xpLevel.min, true)));
        if (rw && rw.food) body.appendChild(el('p', { class: 'small muted' }, 'Comida com bônus: ' + (rw.food.battles > 0 ? 'vale por mais ' + rw.food.battles + (rw.food.battles > 1 ? ' lutas.' : ' luta.') : 'acabou nesta luta.')));
        if (!won) body.appendChild(el('p', { class: 'small' }, b.endReason === 'time' ? 'O tempo acabou e o bando resistiu. Montem equipes que se completem e tentem de novo.' : 'O bando venceu desta vez. Curem os monstros, combinem as equipes (tanque, cura, dano) e tentem de novo: cada luta gasta energia.'));
        body.appendChild(el('p', { class: 'small muted' }, 'Quem começou: ' + m.leader + ' (o líder do grupo).'));
        const actions = el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, BattleView.statsButton(b));
        actions.appendChild(el('button', { class: 'btn primary', onclick: () => { md.close(); Screens.world(); } }, 'Voltar ao mapa'));
        body.appendChild(actions);
        const md = UI.modal(body, { title: won ? 'Bando vencido!' : 'Derrota', narrow: true, closable: false });
        if (won) Sound.play('coin');
        Game.notes(m.notes);
        Game.traitNews(m.newTraits);   // (v0.43) traços de batalha aprendidos nesta luta
      },
    });
  },
});

// texto de uma recompensa { gold, crystals, dna, potions, items, titles }
function rewardText(r) {
  if (!r) return '';
  const out = [];
  if (r.gold) out.push(r.gold + ' ouro');
  if (r.crystals) out.push(r.crystals + ' cristais');
  if (r.dna) out.push(r.dna + ' DNA');
  if (r.energy) out.push(r.energy + ' de energia');
  if (r.xp) out.push(r.xp + ' XP para cada monstro da equipe');
  for (const [id, n] of Object.entries(r.potions || {})) out.push(n + 'x ' + (POTIONS[id] ? POTIONS[id].name : id));
  for (const [id, n] of Object.entries(r.items || {})) out.push(n + 'x ' + (ITEMS[id] ? ITEMS[id].name : id));
  for (const t of r.titles || []) out.push('título "' + t + '"');
  for (const c of r.cosmetics || []) out.push(COSMETICS[c] ? COSMETICS[c].name : c);
  return out.join(', ');
}

Object.assign(Screens, {
  // abas dentro de uma tela (Equipe › Monstros/Bolsa, Diário › ...)
  // v0.45: em segmentos, com ícone e aviso ([id, rótulo, ícone?, aviso?])
  subTabs(list, cur, go) {
    return el('div', { class: 'subtabs', role: 'tablist' }, list.map(([id, label, icon, badge]) => el('button', { class: 'btn small' + (id === cur ? ' active' : ''), role: 'tab', 'aria-selected': id === cur ? 'true' : 'false', onclick: () => { if (id !== cur) go(id); } },
      [icon ? UI.icon(icon, 14) : null, el('span', null, label), badge ? el('span', { class: 'badge' }, String(badge)) : null])));
  },
  // formulário rápido numa janela: fields [{ key, label, type, value, max, options }] => valores ou null
  form(title, fields, okLabel, danger) {
    return new Promise((resolve) => {
      let done = false;
      const inputs = {};
      const rows = fields.map((f) => {
        let inp;
        if (f.type === 'select') inp = el('select', null, f.options.map(([v, l]) => el('option', { value: v, selected: v === f.value ? true : null }, l)));
        else if (f.type === 'textarea') inp = el('textarea', { class: 'textarea', rows: '3', maxlength: String(f.max || 300) }, f.value || '');
        else inp = el('input', { type: f.type || 'text', value: f.value != null ? String(f.value) : '', maxlength: f.max ? String(f.max) : null, autocomplete: 'off', spellcheck: 'false' });
        inputs[f.key] = inp;
        return el('label', { class: 'form-field' }, [el('span', null, f.label), inp]);
      });
      const finish = (ok) => {
        if (done) return;
        done = true;
        const out = {};
        for (const f of fields) out[f.key] = f.type === 'number' ? Number(inputs[f.key].value) : inputs[f.key].value.trim();
        m.close();
        resolve(ok ? out : null);
      };
      const m = UI.modal(el('div', null, rows.concat([el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, [
        el('button', { class: 'btn', onclick: () => finish(false) }, 'Cancelar'),
        el('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => finish(true) }, okLabel || 'OK'),
      ])])), { title, narrow: true, onClose: () => { if (!done) { done = true; resolve(null); } } });
      setTimeout(() => { const first = inputs[fields[0].key]; if (first && first.focus) first.focus(); }, 40);
    });
  },
  // escolher monstros (defesa do Coliseu, luta, uso de item)
  // enemyLevel: nível do inimigo mais forte de uma luta (quem fica mais de LEVEL_CAP níveis abaixo não entra)
  pickMonsters({ title, list, max, min, selected, note, okLabel, allowKo, enemyLevel }) {
    return new Promise((resolve) => {
      let done = false;
      const weak = (m) => enemyLevel != null && UI.tooWeak(m, enemyLevel);
      const pick = new Set((selected || []).filter((id) => !list.some((m) => m.id === id && weak(m))));
      const grid = el('div', { class: 'grid mgrid compact' });
      const ok = el('button', { class: 'btn primary' }, okLabel || 'Confirmar');
      const render = () => {
        grid.innerHTML = '';
        for (const m of list) {
          const w = weak(m), gap = enemyLevel != null && !w ? UI.levelGapText(m.level, enemyLevel) : '';
          grid.appendChild(UI.monsterCard(m, { selected: pick.has(m.id), ignoreKo: !!allowKo, title: w ? 'Fraco demais para esta luta' : undefined,
            extra: w ? el('div', { class: 'tiny', style: { marginTop: '4px', color: '#ff8a7a' } }, 'FRACO DEMAIS')
              : gap ? el('div', { class: 'small', style: { color: levelGapMult(m.level, enemyLevel) > 1 ? '#7dffb0' : '#ffb0a0' } }, gap) : undefined,
            onclick: () => {
            if (!allowKo && m.ko) { UI.toast(m.name + ' está nocauteado.', 'warn'); return; }
            if (w) { UI.toast(m.name + ' (nível ' + m.level + ') é fraco demais para esta luta: cada monstro enfrenta até ' + LEVEL_CAP + ' níveis acima dele, e aqui o inimigo mais forte tem nível ' + enemyLevel + '.', 'warn', 5000); return; }
            if (pick.has(m.id)) pick.delete(m.id);
            else if (max === 1) { pick.clear(); pick.add(m.id); }
            else if (pick.size < max) pick.add(m.id);
            render();
          } }));
        }
        ok.disabled = pick.size < (min || 1) || null;
      };
      render();
      ok.addEventListener('click', () => { done = true; md.close(); resolve(list.filter((m) => pick.has(m.id)).map((m) => m.id)); });
      const md = UI.modal(el('div', null, [note ? el('p', { class: 'small muted' }, note) : null, enemyLevel != null ? el('p', { class: 'small muted' }, UI.LEVEL_RULE) : null, grid,
        el('div', { class: 'btn-row sticky-actions' }, [el('button', { class: 'btn', onclick: () => md.close() }, 'Cancelar'), ok])]),
      { title, onClose: () => { if (!done) { done = true; resolve(null); } } });
    });
  },

  // ---------------- Bolsa ----------------
  // Bolsa (v0.37: aba própria na barra de baixo, com os itens e o equipamento do treinador). Cada item mostra o nome, a
  // quantidade e a ação; a descrição aparece ao tocar no nome (telas com menos texto, pedido do dono do jogo)
  bag(tab) {
    if (!Game.s) return Game.continueGame();
    tab = tab === 'gear' ? 'gear' : 'items';
    Screens.current = 'bag';
    Screens.topbar();
    const list = el('div', null, el('p', { class: 'muted' }, 'Carregando a bolsa...'));
    UI.setScreen(el('div', null, [
      UI.screenHead('Bolsa'),
      Screens.subTabs(Screens.BAG_TABS, tab, (t) => Screens.bag(t)),
      list,
      el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]),
    ]));
    if (tab === 'gear') { list.innerHTML = ''; Screens.jobsGear(list); return; }
    Game.load(async () => {
      const r = await Game.cmd('bag.list');
      if (Screens.current !== 'bag') return;
      list.innerHTML = '';
      const s = Game.s;
      // v0.45 (pedido do dono do jogo: "interface bem mais bonita, intuitiva e polida"): a Bolsa em grade, como nos
      // jogos: o ícone e a quantidade de cada item; tocar abre o cartão do item com o que dá para fazer com ele.
      // Só aparece o que o jogador tem (as poções que faltam ficam no Empório)
      const pots = POTION_IDS.filter((id) => (s.potions[id] || 0) > 0);
      list.appendChild(el('div', { class: 'panel' }, [
        el('div', { class: 'row panel-head' }, [el('h2', null, 'Poções de docilização'), UI.hint('Para trazer os monstros vencidos para a equipe. Cada poção é boa até um estágio do jogo: acima dele, perde força. O Vendedor Kenji, no Empório, vende as do seu estágio.')]),
        pots.length ? el('div', { class: 'bag-grid' }, pots.map((id) => Screens.bagTile('p:' + id, POTIONS[id].name, s.potions[id], () => Screens.itemCard({ icon: 'p:' + id, name: POTIONS[id].name, qty: s.potions[id], desc: POTIONS[id].desc }))))
          : UI.emptyState('potion', 'Nenhuma poção. O Vendedor Kenji, no Empório da vila, vende as do seu estágio.'),
      ]));
      const groups = [['consumable', 'Consumíveis', 'Use fora da luta: toque em Usar. Comidas para a equipe, de bônus, frascos de energia, elixires e petiscos não pedem monstro; remédios e tintas pedem.'],
        ['resource', 'Recursos das profissões', 'Coletados no mapa e extraídos pelo Caçador: ingredientes das receitas. Vendem no Vendedor e no Mercado de Jogadores.'],
        ['tool', 'Ferramentas', 'A melhor que você pode usar (até o nível da profissão) entra sozinha na coleta.'],
        ['recipe', 'Receitas', 'Aprenda para fabricar na bancada da Oficina das Profissões (a receita fica com você para sempre).'],
        ['jewel', 'Joias', 'Equipe aqui ou em Bolsa › Equipamento (1 colar e 2 anéis).'], ['saddle', 'Selas', 'Toque em Montar: a sela é equipada e você já sai montado (corre mais no mapa; algumas nadam, voam ou navegam). Para descer e montar de novo, use o botão da montaria, no canto do mapa.'], ['skin', 'Skins', 'Roupas para o seu personagem (algumas dão pequenos efeitos).'],
        ['event', 'Itens de evento', 'Do evento de agora: use no menu do evento (menu do canto do mapa › Eventos). Não se vendem nem se trocam.'],
        ['material', 'Materiais', 'Caem dos monstros selvagens. Venda no Vendedor ou guarde para missões.'], ['token', 'Insígnias', 'Provas de vitórias especiais.'], ['quest', 'Itens de história', 'Importantes para as missões; não podem ser vendidos nem trocados.']];
      const RAR = (x) => (x.rarity ? JOB_RARITY_IDS.indexOf(x.rarity) : 0);
      const g = gearOf(s);
      // o que dá para fazer com cada tipo de item (o botão do cartão)
      const actionOf = (kind, it, close) => {
        const go = (fn) => () => { close(); fn(); };
        if (kind === 'consumable') return el('button', { class: 'btn primary', onclick: go(() => Screens.useItem(it)) }, 'Usar');
        if (kind === 'recipe') return it.known ? el('span', { class: 'small muted' }, 'Você já conhece esta receita.') : el('button', { class: 'btn primary', onclick: go(() => Screens.learnRecipe(it.id, () => Screens.bag())) }, 'Aprender');
        if (kind === 'saddle') return el('button', { class: 'btn primary', onclick: go(() => Screens.rideSaddle(it.id, () => Screens.bag())) }, 'Montar');
        if (kind === 'jewel' || kind === 'skin') return el('button', { class: 'btn primary', onclick: go(() => Game.act(async () => { await Game.cmd('jobs.equip', { item: it.id }); UI.toast(it.name + ' equipado.', 'ok'); Screens.bag(); })) }, 'Equipar');
        if (kind === 'event') return el('button', { class: 'btn primary', onclick: go(() => Screens.events()) }, 'Eventos');
        return null;
      };
      for (const [kind, title, note] of groups) {
        const items = r.items.filter((x) => x.kind === kind);
        // a sela em uso (equipada) fica no topo das Selas, com Descer/Montar (v0.32.1)
        const inUse = kind === 'saddle' && g.sela ? el('div', { class: 'item-row in-use' }, [
          Screens.itemIcon(g.sela),
          el('div', { class: 'it-info' }, UI.fold(el('b', null, ITEMS[g.sela].name + (g.mounted ? ' · montado' : ' · em uso, a pé')), () => el('span', { class: 'small muted' }, Screens.itemDesc(ITEMS[g.sela])))),
          el('button', { class: 'btn small primary', onclick: () => Game.act(async () => { await Game.cmd('jobs.mount', { on: !g.mounted }); Sound.play('ui'); Screens.bag(); }) }, g.mounted ? 'Descer' : 'Montar'),
        ]) : null;
        if (!items.length && !inUse) continue;
        // profissões: por profissão, nível e raridade
        if (items.length && items[0].job) items.sort((a, b) => (a.job < b.job ? -1 : a.job > b.job ? 1 : (a.lv || 0) - (b.lv || 0) || RAR(a) - RAR(b) || (a.name < b.name ? -1 : 1)));
        list.appendChild(el('div', { class: 'panel' }, [
          el('div', { class: 'row panel-head' }, [el('h2', null, title + ' (' + items.length + ')'), UI.hint(note)]),
          inUse,
          items.length ? el('div', { class: 'bag-grid' }, items.map((it) => Screens.bagTile(ITEMS[it.id] ? it.id : it, it.name, it.qty, () => Screens.itemCard({
            icon: ITEMS[it.id] ? it.id : it, name: it.name, qty: it.qty,
            desc: (ITEMS[it.id] ? Screens.itemDesc(Object.assign({}, ITEMS[it.id], { desc: it.desc })) : it.desc) + (it.sell ? ' Vende por ' + it.sell + ' ouro.' : ''),
            preview: ITEMS[it.id] && kind === 'skin' ? () => Screens.outPreview(it.id) : null,
            action: (close) => actionOf(kind, it, close),
          }), { known: kind === 'recipe' && it.known }))) : null,
        ]));
      }
      if (!r.items.length) list.appendChild(UI.emptyState('bag', 'Nenhum item ainda. Monstros selvagens vencidos deixam materiais; o Vendedor vende Tônicos, Elixires e Sementes da Vida.'));
    });
  },
  // v0.45: um item da Bolsa (o ícone, a quantidade e o nome embaixo)
  bagTile(icon, name, qty, onclick, o = {}) {
    return el('button', { class: 'bag-tile' + (o.known ? ' known' : ''), type: 'button', title: name, onclick }, [
      el('span', { class: 'bt-ico' }, [Screens.itemIcon(icon, 32), qty > 1 ? el('span', { class: 'bt-qty' }, '×' + fmtAmount(qty)) : null]),
      el('span', { class: 'bt-name' }, name),
    ]);
  },
  // o cartão do item: o nome no alto, o ícone grande, o que ele faz e o botão do que dá para fazer com ele (sub: uma
  // linha embaixo do nome, como o preço no Empório)
  itemCard(c) {
    const body = el('div', { class: 'item-card' }, [
      el('div', { class: 'ic-head' }, [Screens.itemIcon(c.icon, 48), el('div', null, [c.sub ? el('b', null, c.sub) : null, el('div', { class: 'small muted' }, 'Na bolsa: ' + fmtAmount(c.qty))])]),
      c.desc ? el('p', { class: 'small' }, c.desc) : null,
      c.preview ? c.preview() : null,
    ]);
    const md = UI.modal(body, { title: c.name, narrow: true });
    const act = c.action ? c.action(() => md.close()) : null;
    if (act) body.appendChild(el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, [act]));
    return md;
  },
  async useItem(it) {
    const use = it.use || {};
    // sem alvo (v0.30): energia no frasco, elixir por vitórias, petisco de docilização e reviver a equipe
    if (use.energy || use.boost || use.treat || use.reviveTeam) {
      if (use.treat && Game.s.treat && Game.s.treat.tries > 0 && !(await UI.confirm('Você já tem um petisco valendo (' + Game.s.treat.tries + ' tentativas). O novo substitui o atual. Usar?', 'Usar'))) return;
      Game.act(async () => {
        const r = await Game.cmd('item.use', { item: it.id });
        UI.toast(use.reviveTeam ? 'A equipe está de pé!' : (r.notes && r.notes[0]) || it.name + ' usado.', 'ok', 3200);
        Sound.play(use.energy || use.boost ? 'coin' : 'ui');
        Screens.topbar();
        Screens.bag();
      });
      return;
    }
    // tinta do Domador: escolhe o monstro (as criaturas únicas não mudam de cor)
    if (use.dye != null) {
      const list = Game.teamMons().concat(Game.reserveMons()).filter((m) => !m.model);
      if (!list.length) { UI.toast('Nenhum monstro pode ser pintado.', 'warn'); return; }
      const ids = await Screens.pickMonsters({ title: 'Usar ' + it.name, list, max: 1, min: 1, allowKo: true, note: it.desc, okLabel: 'Pintar' });
      if (!ids || !ids.length) return;
      Game.act(async () => {
        const r = await Game.cmd('item.use', { item: it.id, monster: ids[0] });
        UI.toast(r.notes[0], 'ok');
        Sound.play('level');
        Screens.bag();
      });
      return;
    }
    // comidas do Cozinheiro sem alvo: cura a equipe inteira ou dá bônus nas próximas lutas que não são PvP
    if (it.use && (it.use.healTeam || it.use.food)) {
      if (it.use.food && Game.s.food && !(await UI.confirm('Você já tem uma comida com bônus valendo (' + Game.s.food.battles + ' lutas). A nova substitui a atual. Usar?', 'Usar'))) return;
      Game.act(async () => {
        const r = await Game.cmd('item.use', { item: it.id });
        UI.toast(it.use.food ? 'Bônus de ' + it.name + ' nas próximas ' + r.food.battles + ' lutas (menos PvP).' : 'A equipe recuperou vida.', 'ok');
        Screens.bag();
      });
      return;
    }
    const all = Game.teamMons().concat(Game.reserveMons());
    const revive = it.use && it.use.revive;
    const list = all.filter((m) => (revive ? m.ko : !m.ko && m.hpFrac < 1));
    if (!list.length) { UI.toast(revive ? 'Nenhum monstro nocauteado.' : 'Todos os monstros estão com a vida cheia (ou nocauteados).', 'warn'); return; }
    const ids = await Screens.pickMonsters({ title: 'Usar ' + it.name, list, max: 1, min: 1, allowKo: !!revive, note: it.desc, okLabel: 'Usar' });
    if (!ids || !ids.length) return;
    Game.act(async () => {
      const r = await Game.cmd('item.use', { item: it.id, monster: ids[0] });
      UI.toast(r.monster.name + (revive ? ' voltou à luta!' : ' recuperou vida.'), 'ok');
      Game.notes(r.notes);
      Screens.bag();
    });
  },

  // ---------------- Loja (comprar e vender, perto do Vendedor) ----------------
  // v0.45 (pedido do dono do jogo: "interface bem mais bonita, intuitiva e polida"): o Empório em grade, como a Bolsa;
  // tocar num item abre o cartão com o que ele faz, o preço e Comprar. Poção ainda fechada aparece apagada, com o cadeado
  // e o nível em que abre (o servidor confere tudo de novo no shop.buy)
  shop(tab) {
    tab = tab || 'buy';
    Screens.current = 'shop';
    Screens.topbar();
    Tips.maybe('loja');
    const body = el('div', null, el('p', { class: 'muted' }, 'Carregando...'));
    UI.setScreen(el('div', null, [
      UI.screenHead('Empório', { hint: 'Poções de docilização e remédios para usar fora da luta. Cada poção é feita para um estágio da jornada: '
        + 'a seguinte é mais forte e mais cara, e cada uma perde força contra monstros acima do nível em que é boa. '
        + 'As mais fortes chegam à loja quando o seu monstro mais forte chega ao nível delas.' }),
      Screens.subTabs([['buy', 'Comprar', 'shop'], ['sell', 'Vender', 'coin']], tab, (t) => Screens.shop(t)),
      body,
    ]));
    const failed = () => { if (Screens.current === 'shop' && body.textContent === 'Carregando...') { body.innerHTML = ''; body.appendChild(UI.emptyState('shop', 'O Empório só abre perto do Vendedor Kenji, a leste da praça da vila.')); } };
    Game.load(async () => {
      const s = Game.s;
      if (tab === 'buy') {
        const r = await Game.cmd('shop.list');
        if (Screens.current !== 'shop') return;
        body.innerHTML = '';
        const card = (it) => {
          const icon = it.type === 'potion' ? 'p:' + it.id : it.id;
          const have = it.type === 'potion' ? (s.potions[it.id] || 0) : ((s.items || {})[it.id] || 0);
          const buy = (n, close) => Game.act(async () => {
            await Game.cmd('shop.buy', it.type === 'potion' ? { potion: it.id, qty: n } : { item: it.id, qty: n });
            close();
            UI.toast('Comprou ' + n + 'x ' + it.name + '.', 'ok');
            Sound.play('coin');
            Screens.shop('buy');
          });
          const md = Screens.itemCard({
            icon, name: it.name, qty: have, sub: fmtAmount(it.price) + ' ouro cada',
            desc: it.locked ? 'Abre quando um monstro seu chegar ao nível ' + it.level + ' (o seu mais forte: ' + r.top + ').' : it.desc,
            action: (close) => (it.locked ? el('span', { class: 'small muted' }, it.price + ' ouro') : el('div', { class: 'btn-row' }, [
              el('button', { class: 'btn primary', disabled: s.gold < it.price || null, onclick: () => buy(1, close) }, ['Comprar 1 · ', el('span', { class: 'gold-text' }, fmtAmount(it.price))]),
              el('button', { class: 'btn', disabled: s.gold < it.price * 5 || null, onclick: () => buy(5, close) }, ['Comprar 5 · ', el('span', { class: 'gold-text' }, fmtAmount(it.price * 5))]),
            ])),
          });
          return md;
        };
        const tile = (it) => el('button', { class: 'bag-tile shop-tile' + (it.locked ? ' locked' : ''), type: 'button', title: it.name, onclick: () => card(it) }, [
          el('span', { class: 'bt-ico' }, [Screens.itemIcon(it.type === 'potion' ? 'p:' + it.id : it.id, 32), it.locked ? el('span', { class: 'bt-qty' }, 'Nv ' + it.level) : null]),
          el('span', { class: 'bt-name' }, it.name),
          el('span', { class: 'bt-price' + (s.gold < it.price && !it.locked ? ' short' : '') }, [UI.icon('coin', 8), ' ' + fmtAmount(it.price)]),
        ]);
        const pots = r.catalog.filter((it) => it.type === 'potion' && !POTIONS[it.id].boss);
        const boss = r.catalog.filter((it) => it.type === 'potion' && POTIONS[it.id].boss);
        const rest = r.catalog.filter((it) => it.type !== 'potion');
        for (const [title, list, note] of [['Poções de docilização', pots, 'Uma escada: a seguinte é mais forte e mais cara. As especiais (Bando, Divina) são feitas para um tipo de monstro. Apagada = abre quando o seu monstro mais forte chegar ao nível dela.'],
          ['Poções de chefe', boss, 'As únicas que docilizam chefes: uma tentativa por vitória.'], ['Remédios', rest, 'Para usar fora da luta, na Bolsa.']]) {
          if (!list.length) continue;
          body.appendChild(el('div', { class: 'panel' }, [
            el('div', { class: 'row panel-head' }, [el('h2', null, title), UI.hint(note)]),
            el('div', { class: 'bag-grid' }, list.map(tile)),
          ]));
        }
        return;
      }
      const r = await Game.cmd('bag.list');
      if (Screens.current !== 'shop') return;
      body.innerHTML = '';
      const sellable = r.items.filter((x) => x.sell > 0 && x.kind !== 'quest' && !x.bound);
      if (!sellable.length) { body.appendChild(UI.emptyState('coin', 'Nada para vender. Materiais caem dos monstros selvagens que você vence.')); return; }
      body.appendChild(el('div', { class: 'panel' }, sellable.map((it) => {
        const sell = (n) => Game.act(async () => {
          const res = await Game.cmd('shop.sell', { item: it.id, qty: n });
          UI.toast('Vendeu ' + n + 'x ' + it.name + ' por ' + res.gold + ' ouro.', 'ok');
          Sound.play('coin');
          Game.notes(res.notes);
          Screens.shop('sell');
        });
        return el('div', { class: 'item-row' }, [
          Screens.itemIcon(ITEMS[it.id] ? it.id : it),
          el('div', { class: 'it-info' }, [el('b', null, it.name + ' ×' + it.qty), el('span', { class: 'small muted' }, it.sell + ' ouro cada')]),
          el('button', { class: 'btn small', onclick: () => sell(1) }, 'Vender 1'),
          it.qty > 1 ? el('button', { class: 'btn small gold', onclick: () => sell(it.qty) }, 'Todos (' + it.sell * it.qty + ')') : null,
        ]);
      })));
    }).then(failed);
  },

  // ---------------- Diário: missões, bestiário, conquistas ----------------
  diaryTabs(cur) {
    const dl = Game.s ? dailyMissionView(Game.s, Date.now()).filter((m) => !m.got && m.n >= m.count).length : 0;
    return Screens.subTabs([['quests', 'Missões', 'quest'], ['daily', 'Diárias', 'calendar', dl || null], ['dex', 'Bestiário', 'team'], ['ach', 'Conquistas', 'trophy']], cur,
      (t) => (t === 'quests' ? Screens.quests() : t === 'daily' ? Screens.dailyMissions() : t === 'dex' ? Screens.dex() : Screens.achievements()));
  },
  // missões diárias: cada uma dá energia; somadas, mais um dia inteiro de energia (o dobro da base do dia)
  dailyMissions() {
    if (!Game.s) return Game.continueGame();
    Screens.current = 'daily';
    Screens.topbar();
    Tips.maybe('diarias');
    const list = dailyMissionView(Game.s, Date.now());
    const total = list.reduce((a, m) => a + m.energy, 0), got = list.filter((m) => m.got).reduce((a, m) => a + m.energy, 0);
    const box = el('div', null, [
      UI.screenHead('Diário'), Screens.diaryTabs('daily'),
      el('p', { class: 'small' }, ['Hoje: ', el('b', { class: 'energy-text' }, '+' + got), ' de ' + total + ' de energia das missões diárias (a energia recupera ' + Math.round(24 * 60 / ENERGY.regenMinutes) + ' por dia sozinha; as missões dão mais um dia inteiro). Zeram à meia-noite (UTC).']),
    ]);
    const grid = el('div', { class: 'grid cols-2' });
    for (const m of list) {
      const done = m.n >= m.count;
      grid.appendChild(el('div', { class: 'panel daily-mission' + (m.got ? ' muted-offer' : '') }, [
        el('h2', null, m.name),
        el('p', { class: 'small' }, m.desc),
        el('div', { class: 'qbar' }, el('span', { style: { width: Math.round(100 * m.n / m.count) + '%' } })),
        el('div', { class: 'row', style: { alignItems: 'center', justifyContent: 'space-between', marginTop: '6px' } }, [
          el('span', { class: 'small' }, [m.n + '/' + m.count + ' · ', UI.icon('bolt', 14), el('b', { class: 'energy-text' }, ' +' + m.energy)]),
          m.got ? el('span', { class: 'small ok-text' }, 'Pego')
            : el('button', { class: 'btn primary small', disabled: done ? null : true, onclick: () => Game.act(async () => {
              const r = await Game.cmd('daily.mission', { id: m.id });
              Sound.play('coin');
              UI.toast(r.notes[0], 'ok', 3000);
              Screens.dailyMissions();
            }) }, 'Pegar'),
        ]),
      ]));
    }
    box.appendChild(grid);
    box.appendChild(el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [el('button', { class: 'btn', onclick: () => Screens.energyInfo() }, 'Energia'), Screens.backToWorld()]));
    UI.setScreen(box);
  },
  dex() {
    if (!Game.s) return Game.continueGame();
    Screens.current = 'dex';
    Screens.topbar();
    const body = el('div', null, el('p', { class: 'muted' }, 'Carregando...'));
    UI.setScreen(el('div', null, [UI.screenHead('Diário'), Screens.diaryTabs('dex'), body]));
    Game.load(async () => {
      const r = await Net.cmd('dex.list');
      if (Screens.current !== 'dex') return;
      body.innerHTML = '';
      body.appendChild(el('p', null, ['Docilizados: ', el('b', { class: 'gold-text' }, r.tamed + '/' + r.total), ' · Famílias: ' + r.families + '/' + FAMILY_IDS.length]));
      body.appendChild(el('p', { class: 'small muted' }, 'Cada família tem os 4 elementos. Enfrentar um monstro registra que você o viu; docilizar registra de vez (e mostra o retrato).'));
      const table = el('div', { class: 'dex' });
      const SHORT = { water: 'Água', electric: 'Elétr.', fire: 'Fogo', earth: 'Terra' };
      table.appendChild(el('div', { class: 'dex-row dex-head' }, [el('span', null, '')].concat(ELEMENT_IDS.map((e) => el('span', { class: 'el el-' + e + ' dex-el', title: ELEMENTS[e].name }, SHORT[e] || ELEMENTS[e].name)))));
      for (const f of FAMILY_IDS) {
        const d = r.dex[f];
        const face = d && d.look ? UI.portrait(Object.assign({ name: FAMILIES[f].name }, d.look), 1, 40) : el('div', { class: 'dex-unknown' }, '?');
        const cells = ELEMENT_IDS.map((e) => {
          const tamed = d && d.tamed[e], seen = d && d.seen[e];
          return el('span', { class: 'dex-cell' + (tamed ? ' tamed' : seen ? ' seen' : ''), title: tamed ? 'Docilizado ' + tamed + 'x' : seen ? 'Visto ' + seen + 'x' : 'Nunca visto' }, tamed ? '✓' : seen ? 'visto' : '—');
        });
        table.appendChild(el('div', { class: 'dex-row' }, [el('span', { class: 'dex-fam' }, [face, el('span', null, d ? FAMILIES[f].plural : '???')])].concat(cells)));
      }
      body.appendChild(el('div', { class: 'panel' }, table));
      // funções de cada raça já vista (primária e secundária) e as funções-chave dela (as que faltam são as fraquezas)
      const kinfo = UI.keyInfoBox();
      const rows = FAMILY_IDS.filter((f) => r.dex[f]).map((f) => el('div', { class: 'small', style: { marginBottom: '6px' } }, [el('b', null, FAMILIES[f].plural + ': '), UI.raceFuncs(f, true),
        el('div', null, ['Forças contra os chefes: ', UI.keyChips(FAMILIES[f].keys, kinfo)])]));
      if (rows.length) {
        body.appendChild(el('div', { class: 'panel' }, [el('h2', null, 'Funções das raças'),
          el('p', { class: 'small muted' }, 'No que cada raça que você já viu é boa (função primária e secundária) e o que ela traz contra as provas dos chefes; o que falta é fraqueza dela. Toque numa força para ver o que ela faz.')].concat(rows, [kinfo])));
      }
    });
  },
  achievements() {
    if (!Game.s) return Game.continueGame();
    Screens.current = 'ach';
    Screens.topbar();
    const body = el('div', null, el('p', { class: 'muted' }, 'Carregando...'));
    UI.setScreen(el('div', null, [UI.screenHead('Diário'), Screens.diaryTabs('ach'), body]));
    Game.load(async () => {
      const r = await Net.cmd('achievements.list');
      if (Screens.current !== 'ach') return;
      body.innerHTML = '';
      const cur = Game.character ? Game.character.title : null;
      const titleSel = el('select', null, [el('option', { value: '' }, 'Sem título')].concat(r.titles.map((t) => el('option', { value: t, selected: t === cur ? true : null }, t))));
      body.appendChild(el('div', { class: 'panel' }, [
        el('h2', null, 'Título'),
        el('p', { class: 'small muted' }, 'O título aparece no seu perfil e para quem toca em você no mapa. Ganhe títulos com conquistas, missões e temporadas do Coliseu.'),
        el('div', { class: 'row' }, [titleSel, el('button', { class: 'btn primary', disabled: !r.titles.length || null, onclick: () => Game.act(async () => {
          const res = await Game.cmd('char.title', { title: titleSel.value || null });
          Game.character = res.character;
          UI.toast(res.character.title ? 'Título: ' + res.character.title : 'Sem título.', 'ok');
        }) }, 'Usar')]),
      ]));
      const done = r.achievements.filter((a) => a.done).length;
      body.appendChild(el('p', null, ['Conquistas: ', el('b', { class: 'gold-text' }, done + '/' + r.achievements.length)]));
      const list = r.achievements.slice().sort((a, b) => (!!a.done - !!b.done) || (b.value / b.target - a.value / a.target));
      body.appendChild(el('div', { class: 'grid cols-2' }, list.map((a) => el('div', { class: 'panel ach' + (a.done ? ' done' : '') }, [
        el('div', { class: 'row' }, [el('h3', { style: { margin: 0 } }, a.name), a.done ? el('span', { class: 'tiny ok-text' }, 'FEITA') : null]),
        el('p', { class: 'small' }, a.desc),
        a.done ? null : el('div', { class: 'qbar' }, el('span', { style: { width: Math.round(a.value / a.target * 100) + '%' } })),
        a.done ? null : el('p', { class: 'small muted' }, a.value + '/' + a.target),
        (a.rewards || a.title) ? el('div', { class: 'small gold-text rw-line' }, ['Prêmio: ', UI.rewardChips(Object.assign({}, a.rewards || {}, a.title ? { titles: [a.title] } : {}))]) : null,
      ]))));
    });
  },

  // ---------------- Passe de Temporada ----------------
  // v0.30: cabeçalho com o nível e a barra, o próximo prêmio, como ganhar pontos (com a conta de quantas vezes por
  // nível), o que o premium dá, "pegar tudo" e a trilha com os ícones dos prêmios (abre no nível de agora)
  PASS_SOURCES: [
    ['quest', 'Missão concluída', 'história e moradores'],
    ['boss', 'Chefe vencido', 'Soberanos e Bosses Globais'],
    ['daily', 'Recompensa diária', 'uma vez por dia'],
    ['pvp', 'Vitória no Coliseu', 'perto da Mestra Soraya'],
    ['trainer', 'Treinador vencido', 'inclui revanches'],
    ['wild', 'Vitória na natureza', 'Alfas e bandos'],
  ],
  seasonPass() {
    if (!Game.s) return Game.continueGame();
    Screens.current = 'pass';
    Screens.topbar();
    Tips.maybe('passe');
    const box = el('div', null, [UI.screenHead('Passe de Temporada'), el('p', { class: 'muted' }, 'Carregando...')]);
    box.appendChild(el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]));
    UI.setScreen(box);
    Game.load(async () => {
      const r = await Game.cmd('pass.info');
      if (Screens.current !== 'pass') return;
      Screens.passRender(box, r.pass);
    });
  },
  passRender(box, P) {
    Screens.topbar();   // os prêmios mudam ouro, cristais, DNA e energia
    const N = P.tiers.length, max = N * P.xpPerTier;
    const maxed = P.tier >= N;
    const inTier = maxed ? P.xpPerTier : P.xp % P.xpPerTier;
    const ms = Math.max(0, P.end - Date.now());
    const left = Math.floor(ms / 86400e3) + ' d ' + Math.floor(ms % 86400e3 / 3600e3) + ' h';
    const claim = (i, track) => Game.act(async () => {
      const res = await Game.cmd('pass.claim', { tier: i, track });
      Sound.play('coin');
      UI.toast(res.notes[0], 'ok', 3500);
      Screens.passRender(box, res.pass);
    });
    const claimAll = () => Game.act(async () => {
      const res = await Game.cmd('pass.claimAll');
      Sound.play('level');
      const chips = UI.rewardChips(res.total, 32);
      UI.modal(el('div', null, [el('p', null, res.notes[0]), chips, el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '12px' } }, [el('button', { class: 'btn primary', onclick: () => UI.closeAllModals() }, 'Oba!')])]),
        { title: 'Prêmios do passe', narrow: true });
      Screens.passRender(box, res.pass);
    });
    // ---- cabeçalho: nível, barra e o que falta ----
    const hero = el('div', { class: 'panel pass-hero' + (P.premium ? ' premium' : '') }, [
      el('div', { class: 'pass-hero-top' }, [
        UI.itemIcon('pass', 48),
        el('div', { class: 'pass-hero-txt' }, [
          el('span', { class: 'tiny muted' }, P.name.toUpperCase() + ' · TEMPORADA ' + P.season),
          el('b', { class: 'pass-level' }, maxed ? 'Nível ' + N + ' · completo!' : 'Nível ' + P.tier + ' de ' + N),
          el('span', { class: 'chip' }, 'termina em ' + left),
        ]),
        P.premium ? el('span', { class: 'pass-badge' }, 'PREMIUM') : null,
      ]),
      el('div', { class: 'pass-bar' }, [el('i', { style: { width: Math.round(inTier / P.xpPerTier * 100) + '%' } }),
        el('span', null, maxed ? 'Todos os níveis alcançados' : inTier + ' / ' + P.xpPerTier + ' pontos para o nível ' + (P.tier + 1))]),
      el('p', { class: 'small muted' }, 'Total: ' + fmtInt(P.xp) + ' de ' + fmtInt(max) + ' pontos. Na virada da temporada o passe recomeça do nível 0 (pegue os prêmios antes!).'),
      P.claimable ? el('button', { class: 'btn gold big pass-claim-all', onclick: claimAll }, 'Pegar ' + P.claimable + (P.claimable > 1 ? ' prêmios' : ' prêmio')) : null,
    ]);
    // ---- o próximo prêmio ----
    const nextI = Math.min(P.tier, N - 1);
    const nt = P.tiers[nextI];
    const next = maxed ? null : el('div', { class: 'panel pass-next' }, [
      el('h3', null, 'Próximo prêmio · nível ' + (nextI + 1)),
      el('div', { class: 'pass-next-row' }, [el('span', { class: 'tiny muted' }, 'GRÁTIS'), nt.free ? UI.rewardChips(nt.free, 32) : el('span', { class: 'muted' }, '—')]),
      el('div', { class: 'pass-next-row' }, [el('span', { class: 'tiny gold-text' }, 'PREMIUM'), nt.premium ? UI.rewardChips(nt.premium, 32) : el('span', { class: 'muted' }, '—'),
        !P.premium && nt.premium ? el('span', { class: 'tiny muted' }, '(precisa do premium)') : null]),
    ]);
    // ---- destaque (v0.31): a montaria exclusiva da trilha premium (a Grande Fênix, no nível 1) ----
    const featI = P.tiers.findIndex((t) => t.premium && t.premium.items && Object.keys(t.premium.items).some((id) => ITEMS[id] && ITEMS[id].kind === 'saddle'));
    const featId = featI >= 0 ? Object.keys(P.tiers[featI].premium.items).find((id) => ITEMS[id] && ITEMS[id].kind === 'saddle') : null;
    const featGot = featId && P.claimed.premium.includes(featI);
    const feat = featId ? el('div', { class: 'panel pass-feat' + (P.premium ? ' on' : '') }, [
      el('div', { class: 'pass-feat-art' }, Mounts.portrait(ITEMS[featId].mount.model, 2, 'se', ITEMS[featId].mount.fly ? 'run2' : 'idle')),
      el('div', { class: 'pass-feat-txt' }, [
        el('span', { class: 'tiny gold-text' }, 'EXCLUSIVA DO PREMIUM · NÍVEL ' + (featI + 1)),
        el('b', null, ITEMS[featId].name.replace(/^Sela da /, '')),
        el('span', { class: 'small' }, fxText(Object.assign({}, ITEMS[featId].fx, { fly: ITEMS[featId].mount.fly, swim: ITEMS[featId].mount.swim })) + '.'),
        el('span', { class: 'tiny ' + (featGot ? 'ok-text' : 'muted') }, featGot ? 'É sua: está na bolsa (aba Bolsa › Selas). Equipe e monte!'
          : P.premium ? (P.tier > featI ? 'Pronta para pegar na trilha!' : 'Chegue ao nível ' + (featI + 1) + ' e pegue na trilha.') : 'Libere o premium e ela é sua no nível ' + (featI + 1) + '.'),
      ]),
    ]) : null;
    // ---- como ganhar pontos (e quantas vezes para subir um nível) ----
    const how = el('div', { class: 'panel pass-how' }, [
      el('h3', null, 'Como subir de nível'),
      el('p', { class: 'small' }, 'Cada nível pede ' + P.xpPerTier + ' pontos. Você ganha pontos jogando normalmente, e o resultado de cada luta mostra quanto ganhou:'),
      el('div', { class: 'pass-src-list' }, Screens.PASS_SOURCES.filter(([k]) => P.xpTable[k] > 0).map(([k, name, note]) => el('div', { class: 'pass-src' }, [
        UI.itemIcon('src:' + k, 32),
        el('div', { class: 'pass-src-txt' }, [el('b', null, name), el('span', { class: 'tiny muted' }, note)]),
        el('div', { class: 'pass-src-pts' }, [el('b', { class: 'gold-text' }, '+' + P.xpTable[k]), el('span', { class: 'tiny muted' }, Math.ceil(P.xpPerTier / P.xpTable[k]) + 'x = 1 nível')]),
      ]))),
      el('p', { class: 'small muted' }, 'O caminho mais rápido: a recompensa diária, as missões e os chefes. As missões diárias (Diário › Diárias) dão energia para os chefes e o Coliseu.'),
    ]);
    // ---- o premium: tudo o que ele dá, somado ----
    const sum = {};
    for (const t of P.tiers) {
      const r = t.premium;
      if (!r) continue;
      for (const k of ['gold', 'crystals', 'dna', 'energy']) if (r[k]) sum[k] = (sum[k] || 0) + r[k];
      for (const k of ['potions', 'items']) for (const [id, n] of Object.entries(r[k] || {})) { sum[k] = sum[k] || {}; sum[k][id] = (sum[k][id] || 0) + n; }
      for (const k of ['titles', 'cosmetics']) for (const x of r[k] || []) { sum[k] = sum[k] || []; if (!sum[k].includes(x)) sum[k].push(x); }
    }
    const xpPct = Math.round(PAID_XP.pass * 100);
    const prem = el('div', { class: 'panel pass-prem' + (P.premium ? ' on' : '') }, [
      el('h3', null, P.premium ? 'Premium ativo' : 'O que o premium dá'),
      el('p', { class: 'small' }, (P.premium ? 'Até o fim da temporada: ' : '') + '+' + xpPct + '% de experiência para os monstros e as profissões (soma com a assinatura e os bônus) e os prêmios da trilha premium, que somam:'),
      UI.rewardChips(sum, 16),
      sum.cosmetics && sum.cosmetics.includes('auraTemporada') ? el('div', { class: 'pass-aura' }, [Screens.auraPreview('auraTemporada'), el('span', { class: 'small muted' }, 'A Aura da Temporada (nível ' + N + ' premium): brilha embaixo de você no mapa e dos seus monstros nas lutas.')]) : null,
      P.premium ? null : el('div', { class: 'btn-row' }, [el('button', { class: 'btn gold', onclick: () => Screens.offer('passe_temporada') }, [UI.icon('offer', 12), ' Liberar o premium'])]),
      P.premium ? null : el('p', { class: 'tiny muted' }, 'Comprou no meio da temporada? Os prêmios premium dos níveis que você já passou ficam esperando: é só pegar.'),
    ]);
    // ---- a trilha ----
    const list = el('div', { class: 'pass-list' });
    let curRow = null;
    P.tiers.forEach((t, i) => {
      const reached = P.tier > i, current = P.tier === i && !maxed;
      const cell = (track) => {
        const rw = t[track];
        if (!rw) return el('div', { class: 'pass-cell empty' }, '—');
        const got = P.claimed[track].includes(i);
        const locked = track === 'premium' && !P.premium;
        return el('div', { class: 'pass-cell ' + track + (got ? ' got' : '') + (reached && !got && !locked ? ' ready' : '') + (locked ? ' locked' : '') }, [
          UI.rewardChips(rw, 32),
          got ? el('span', { class: 'tiny ok-text pass-got' }, 'PEGO')
            : reached && !locked ? el('button', { class: 'btn small primary', onclick: () => claim(i, track) }, 'Pegar')
              : el('span', { class: 'tiny muted' }, locked ? 'premium' : 'nível ' + (i + 1)),
        ]);
      };
      const milestone = (i + 1) % 5 === 0 || i === N - 1;
      const row = el('div', { class: 'pass-row' + (reached ? ' reached' : '') + (current ? ' current' : '') + (milestone ? ' milestone' : '') }, [
        el('div', { class: 'pass-n' }, [el('b', null, String(i + 1)),
          current ? el('div', { class: 'pass-n-bar' }, el('i', { style: { width: Math.round(inTier / P.xpPerTier * 100) + '%' } })) : null]),
        cell('free'), cell('premium'),
      ]);
      if (current) curRow = row;
      list.appendChild(row);
    });
    box.innerHTML = '';
    box.appendChild(UI.screenHead('Passe de Temporada'));
    box.appendChild(hero);
    if (feat) box.appendChild(feat);
    if (next) box.appendChild(next);
    box.appendChild(el('div', { class: 'pass-head' }, [el('span'), el('span', { class: 'tiny muted' }, 'GRÁTIS'), el('span', { class: 'tiny gold-text' }, 'PREMIUM')]));
    box.appendChild(list);
    box.appendChild(how);
    box.appendChild(prem);
    box.appendChild(el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]));
    // a trilha abre no nível de agora (rola só dentro dela: o cabeçalho continua à vista)
    requestAnimationFrame(() => { if (curRow && list.isConnected) list.scrollTop = Math.max(0, curRow.offsetTop - list.offsetTop - 6); });
  },

  // ---------------- Energia (chefes e Coliseu) ----------------
  energyInfo() {
    if (!Game.s) return;
    const i = energyInfo(Game.s, Date.now());
    const mins = (ms) => { const m = Math.ceil(ms / 60000); return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min'; };
    const full = i.v >= i.max;
    const toFull = full ? 0 : i.next + (i.max - i.v - 1) * i.per;
    const o = CRYSTAL_SHOP.energy, eb = energyBuyInfo(Game.s, Date.now());
    const dm = dailyMissionView(Game.s, Date.now());
    const dmGot = dm.filter((m) => m.got).reduce((a, m) => a + m.energy, 0), dmAll = dm.reduce((a, m) => a + m.energy, 0);
    const dmReady = dm.filter((m) => !m.got && m.n >= m.count).length;
    const md = UI.modal(el('div', null, [
      el('div', { class: 'crystal-balance' }, [UI.icon('bolt', 20), el('b', { class: 'energy-text' }, String(i.v)), el('span', { class: 'muted' }, ' / ' + i.max + ' de energia')]),
      el('div', { class: 'qbar' }, el('span', { style: { width: Math.min(100, Math.round(i.v / i.max * 100)) + '%' } })),
      el('p', { class: 'small' }, full ? (i.v > i.max ? 'Acima do teto (recargas, missões e prêmios passam do limite, até ' + ENERGY.cap + '): ela só volta a recuperar abaixo de ' + i.max + '.' : 'Cheia.') : 'Recupera 1 a cada ' + Math.round(i.per / 60000) + ' min (' + Math.round(24 * 60 * 60000 / i.per) + ' por dia). Próximo ponto em ' + mins(i.next) + '; cheia em ' + mins(toFull) + '.'),
      el('p', { class: 'small muted' }, 'A energia só é gasta nas atividades especiais: Soberano ' + ENERGY.cost.regional + ', Boss Global ' + ENERGY.cost.global + ' e luta no Coliseu ' + ENERGY.cost.pvp + '. Explorar, lutar na natureza e contra treinadores e seguir a história nunca gastam.'),
      el('h3', null, 'Missões diárias'),
      el('p', { class: 'small' }, ['Hoje: ', el('b', { class: 'energy-text' }, '+' + dmGot), ' de ' + dmAll + ' (mais um dia inteiro de energia).' + (dmReady ? ' ' + dmReady + (dmReady > 1 ? ' prêmios esperando.' : ' prêmio esperando.') : '')]),
      el('h3', null, 'Comprar energia'),
      el('p', { class: 'small muted' }, '+' + eb.amount + ' por recarga; o preço sobe a cada compra no dia (' + ENERGY.buy.prices.join(', ') + ' cristais) e volta ao começo à meia-noite (UTC). Hoje: ' + eb.n + ' de ' + ENERGY.buy.prices.length + '.'),
      el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, [
        el('button', { class: 'btn', onclick: () => { md.close(); Screens.dailyMissions(); } }, 'Missões diárias'),
        eb.price == null ? el('button', { class: 'btn', disabled: true }, 'Recargas de hoje esgotadas')
          : el('button', { class: 'btn primary', disabled: (Game.s.crystals || 0) < eb.price || null, onclick: () => { md.close(); Screens.buyCrystalOffer('energy', null, () => Screens.energyInfo()); } }, ['+' + eb.amount + ' · ' + eb.price + ' ', UI.icon('crystal', 14)]),
      ]),
    ]), { title: 'Energia', narrow: true });
  },

  // ---------------- Loja de Cristais (atalhos, poções, visual e pacotes) ----------------
  crystalShop(tab) {
    if (!Game.s) return Game.continueGame();
    // a antiga aba "Comprar" (os pacotes com dinheiro) agora é a Loja
    if (tab === 'buy') return Screens.store('crystals');
    tab = tab || 'boost';
    Screens.current = 'crystals';
    Screens.topbar();
    const s = Game.s;
    const boosts = Object.entries(s.boosts || {}).filter(([, b]) => b && b.wins > 0);
    const BOOST_NAME = { xp: 'XP', gold: 'Ouro', dna: 'DNA' };
    const box = el('div', null, [
      UI.screenHead('Loja de Cristais', { hint: 'Atalhos: bônus que contam por vitória (lutas contra selvagens, treinadores e chefes) e se somam se você comprar de novo. '
        + 'Poções: as garantidas e itens que também se conseguem jogando (Vendedor, chefes e prêmios). Visual: deixa seus monstros com a sua cara, sem mudar a força deles. '
        + 'Para comprar cristais, passes e pacotes: a Loja (Comprar cristais).' }),
      // v0.47: os pacotes com dinheiro saíram daqui (eram a aba "Comprar") e foram para a Loja, que tem botão no mapa
      el('div', { class: 'crystal-balance' }, [UI.icon('crystal', 20), el('b', { class: 'crystal-text' }, fmtInt(s.crystals || 0)), el('span', { class: 'muted' }, ' cristais'),
        el('button', { class: 'btn small gold', onclick: () => Screens.store('crystals') }, [UI.icon('offer', 12), ' Comprar cristais']),
        el('button', { class: 'btn small', onclick: () => Screens.crystalLog() }, 'Extrato')]),
      boosts.length ? el('p', { class: 'small ok-text' }, 'Bônus ativos: ' + boosts.map(([k, b]) => BOOST_NAME[k] + ' +' + Math.round((b.mult - 1) * 100) + '% (' + b.wins + ' vitórias)').join(' · ')) : null,
      Screens.subTabs([['boost', 'Atalhos', 'bolt'], ['goods', 'Poções', 'potion'], ['look', 'Visual', 'person']], tab, (t) => Screens.crystalShop(t)),
    ]);
    const body = el('div', null);
    box.appendChild(body);
    box.appendChild(el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]));
    UI.setScreen(box);
    const grid = el('div', { class: 'grid cols-3' });
    for (const id of CRYSTAL_SHOP_IDS) {
      const o = CRYSTAL_SHOP[id];
      if (o.group !== tab) continue;
      const active = o.boost && s.boosts && s.boosts[o.boost] && s.boosts[o.boost].wins > 0 ? s.boosts[o.boost].wins : 0;
      const price = Screens.offerPrice(id);
      grid.appendChild(el('div', { class: 'panel crystal-offer' }, [
        el('div', { class: 'row shop-head' }, [UI.itemIcon('cs:' + id, 48), el('h2', { style: { margin: 0 } }, o.name)]),
        el('p', { class: 'small' }, o.desc),
        active ? el('p', { class: 'small ok-text' }, 'Ativo: ' + active + ' vitórias restantes.') : null,
        price == null ? el('button', { class: 'btn', disabled: true }, 'Esgotado hoje')
          : el('button', { class: 'btn primary', disabled: (s.crystals || 0) < price || null, onclick: () => (id === 'dye' ? Screens.dyePicker() : Screens.buyCrystalOffer(id)) },
            [id === 'dye' ? 'Escolher monstro · ' : 'Comprar · ', el('span', null, String(price)), ' ', UI.icon('crystal', 14)]),
      ]));
    }
    body.appendChild(grid);
    if (tab === 'look') Screens.cosmeticList(body);
  },
  // cosméticos: cor do nome no mundo e aura dos monstros na luta (comprar, usar, tirar)
  cosmeticList(body) {
    const s = Game.s, now = Date.now();
    const inUse = (kind) => cosmeticOn(s, kind, now);
    body.appendChild(el('h3', { style: { marginTop: '14px' } }, 'Cor do nome e aura'));
    body.appendChild(el('p', { class: 'small muted' }, 'A cor do nome aparece para todos no mundo. A aura brilha embaixo de você no mapa e embaixo dos seus monstros em todas as lutas (natureza, treinadores, Coliseu e chefes). Comprou, já fica em uso.'));
    const grid = el('div', { class: 'grid cols-3' });
    for (const id of COSMETIC_IDS) {
      const c = COSMETICS[id];
      const owned = ownsCosmetic(s, id, now);
      if (c.exclusive && !owned) {
        grid.appendChild(el('div', { class: 'panel crystal-offer muted-offer' }, [el('h2', null, c.name), el('p', { class: 'small muted' }, c.exclusive === 'sub' ? 'Exclusivo de quem assina.' : c.exclusive === 'event' ? 'Prêmio do Festival da Pesca (trilha premium).' : 'Prêmio do Passe de Temporada.')]));
        continue;
      }
      const using = inUse(c.kind) === id;
      const swatch = c.kind === 'nameColor'
        ? el('b', { class: 'cosm-name', style: { color: c.color } }, (Game.character && Game.character.name) || 'Seu nome')
        : Screens.auraPreview(id);
      const btn = !owned
        ? el('button', { class: 'btn primary', disabled: (s.crystals || 0) < c.price || null, onclick: async () => {
          if (!(await UI.confirm('Gastar ' + c.price + ' cristais em ' + c.name + '?', 'Comprar'))) return;
          Game.act(async () => { const r = await Game.cmd('cosmetic.buy', { id }); Sound.play('coin'); Game.notes(r.notes || []); Screens.crystalShop('look'); });
        } }, ['Comprar e usar · ' + c.price + ' ', UI.icon('crystal', 14)])
        : el('button', { class: 'btn' + (using ? '' : ' primary'), onclick: () => Game.act(async () => {
          await Game.cmd('cosmetic.equip', { kind: c.kind, id: using ? null : id });
          UI.toast(using ? c.name + ' guardado.' : c.name + ' em uso!', 'ok');
          Screens.crystalShop('look');
        }) }, using ? 'Tirar' : 'Usar');
      grid.appendChild(el('div', { class: 'panel crystal-offer' + (using ? ' in-use' : '') }, [el('h2', null, c.name), swatch, using ? el('p', { class: 'small ok-text' }, 'Em uso') : null, btn]));
    }
    body.appendChild(grid);
  },
  // prévia animada da aura: o primeiro monstro da equipe com a aura girando embaixo (para no fim, quando a tela sai);
  // ampliada 2× por número inteiro
  auraPreview(id) {
    const mon = Game.teamMons()[0] || null;
    const f = mon ? MonsterSprites.frame(mon, 'fr', 'idle') : null;
    const sw = f ? f.right - f.left + 1 : 20, sh = f ? f.bottom - f.top + 1 : 20;
    const W = Math.max(72, sw + 30), H = Math.max(50, sh + 24);
    const c = el('canvas', { class: 'aura-preview', width: W, height: H, style: { width: W * 2 + 'px', height: H * 2 + 'px' } });
    const draw = (now) => {
      if (!c.isConnected) { if (c._started) return; requestAnimationFrame(draw); return; }
      c._started = true;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, W, H);
      const cx = Math.round(W / 2), cy = H - 9, t = now / 1000;
      const rx = Math.max(14, Math.round(sw * 0.5) + 5);
      drawAuraRing(ctx, id, cx, cy, rx, 4.2, t, 3, 'back');
      if (f) ctx.drawImage(f.canvas, f.left, f.top, sw, sh, cx - (f.ax - f.left), cy - (f.ay - f.top), sw, sh);
      drawAuraRing(ctx, id, cx, cy, rx, 4.2, t, 3, 'front');
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
    return c;
  },
  // preço de agora (a Recarga de Energia sobe a cada compra no dia; null = esgotada hoje)
  offerPrice(id) { return id === 'energy' ? energyBuyInfo(Game.s, Date.now()).price : CRYSTAL_SHOP[id].price; },
  async buyCrystalOffer(id, extra, after) {
    const o = CRYSTAL_SHOP[id];
    const price = Screens.offerPrice(id);
    if (price == null) { UI.toast('Esgotado hoje. Volte amanhã!', 'bad'); return; }
    if (!(await UI.confirm('Gastar ' + price + ' cristais em ' + o.name + '?', 'Comprar'))) return;
    Game.act(async () => {
      const r = await Game.cmd('crystals.buy', Object.assign({ offer: id }, extra || {}));
      Sound.play('coin');
      UI.toast(o.name + ': ' + (r.notes && r.notes.length ? r.notes[0] : 'feito!'), 'ok', 3200);
      Game.notes((r.notes || []).slice(1));
      if (after) after(); else Screens.crystalShop(o.group);
    });
  },
  // Tinta de Monstro: escolher o monstro e o tom (com prévia)
  async dyePicker() {
    // criatura única (chefe docilizado): as cores são só dela, a tinta não muda
    const all = Game.teamMons().concat(Game.reserveMons()).filter((m) => !m.model);
    if (!all.length) { UI.toast('Nenhum monstro para pintar: criaturas únicas (chefes) têm as cores só delas.', 'warn'); return; }
    const ids = await Screens.pickMonsters({ title: 'Qual monstro pintar?', list: all, max: 1, min: 1, allowKo: true, okLabel: 'Escolher cor' });
    if (!ids || !ids.length) return;
    const mon = Game.mon(ids[0]);
    let pick = null;
    const prev = el('div', { class: 'dye-preview' });
    const paint = () => {
      prev.innerHTML = '';
      const m = JSON.parse(JSON.stringify(mon));
      if (pick != null) { const shift = pick - m.colors.h; m.colors.h = pick; m.colors.h2 = ((m.colors.h2 + shift) % 360 + 360) % 360; }
      prev.appendChild(UI.spriteBox(m, 3, 'sprite-big'));
      ok.disabled = pick == null || null;
    };
    const swatches = el('div', { class: 'dye-grid' }, DYE_HUES.map((h) => {
      const [r, g, b] = hslToRgb(h, clamp(mon.colors.s, 0.35, 0.9), clamp(mon.colors.l, 0.35, 0.65));
      const sw = el('button', { class: 'dye-swatch', style: { background: 'rgb(' + r + ',' + g + ',' + b + ')' }, 'aria-label': 'Tom ' + h, onclick: () => {
        pick = h;
        for (const x of swatches.children) x.classList.toggle('active', x === sw);
        paint();
      } });
      return sw;
    }));
    const ok = el('button', { class: 'btn primary', onclick: () => { md.close(); Screens.buyCrystalOffer('dye', { monster: mon.id, hue: pick }); } }, ['Pintar · ' + CRYSTAL_SHOP.dye.price + ' ', UI.icon('crystal', 14)]);
    const md = UI.modal(el('div', null, [prev, swatches, el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, [el('button', { class: 'btn', onclick: () => md.close() }, 'Cancelar'), ok])]), { title: 'Tinta: ' + mon.name, narrow: true });
    paint();
  },
  // extrato de cristais
  crystalLog() {
    Game.load(async () => {
      const r = await Game.cmd('crystals.log');
      const rows = r.log.length ? r.log.map((e) => el('div', { class: 'item-row' }, [
        el('b', { class: e.delta > 0 ? 'ok-text' : 'danger-text' }, (e.delta > 0 ? '+' : '') + e.delta),
        el('div', { class: 'it-info' }, [el('span', null, e.reason), el('span', { class: 'small muted' }, fmtDateShort(e.created) + ' · saldo ' + e.balance)]),
      ])) : [el('p', { class: 'muted' }, 'Nenhuma mudança ainda.')];
      UI.modal(el('div', null, rows), { title: 'Extrato de cristais', narrow: true });
    });
  },
  // ---------------- Mercado de Jogadores (preços dos jogadores, tudo em cristais) ----------------
  market(tab) {
    if (!Game.s) return Game.continueGame();
    tab = tab || 'gold';
    Screens._marketTab = tab;
    Screens.current = 'market';
    Screens.topbar();
    Tips.maybe('mercado');
    const body = el('div', null, el('p', { class: 'muted' }, 'Carregando...'));
    UI.setScreen(el('div', null, [
      UI.screenHead('Mercado', { sub: 'de jogadores, em cristais', hint: 'Quem vende escolhe o preço em cristais e quem compra escolhe a melhor oferta. O que está à venda fica guardado no mercado até alguém aceitar, você cancelar ou passar 7 dias. Quem recebe cristais paga ' + Math.round(MARKET_FEE * 100) + '% de taxa.' }),
      Screens.subTabs([['gold', 'Ouro', 'coin'], ['dna', 'DNA', 'dna'], ['items', 'Itens', 'bag'], ['monsters', 'Monstros', 'team'], ['mine', 'Minhas', 'person']], tab, (t) => Screens.market(t)),
      body,
      el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]),
    ]));
    Game.load(async () => {
      if (tab === 'gold' || tab === 'dna') await Screens.marketBook(body, tab);
      else if (tab === 'monsters') await Screens.marketMonsters(body, Screens._marketFilter || {});
      else if (tab === 'items') await Screens.marketItems(body);
      else await Screens.marketMine(body);
    });
  },
  // lote de ouro/DNA: quantidade, preço total e o preço por 1.000 ouro / 100 DNA
  marketLotText(o) {
    if (o.kind === 'item') return { what: fmtInt(o.qty) + 'x ' + (o.itemName || Screens.goodsName(o.item)), unit: fmtNum(o.unit, o.unit < 10 ? 2 : 1) + ' cada' };
    const L = o.kind === 'gold' ? { per: 1000, name: 'ouro' } : { per: 100, name: 'DNA' };
    return { what: fmtInt(o.qty) + ' ' + L.name, unit: fmtNum(o.unit, o.unit < 10 ? 2 : 1) + ' por ' + fmtInt(L.per) };
  },
  crystalPrice(n) { return el('span', { class: 'price' }, [el('b', { class: 'crystal-text' }, fmtInt(n)), ' ', UI.icon('crystal', 13)]); },
  async marketBook(body, kind) {
    const r = await Game.cmd('market.book', { kind });
    if (Screens.current !== 'market' || Screens._marketTab !== kind) return;
    const s = Game.s;
    const name = kind === 'gold' ? 'ouro' : 'DNA';
    const have = kind === 'gold' ? s.gold : s.dna || 0;
    body.innerHTML = '';
    if (!r.open) body.appendChild(el('p', { class: 'panel small gold-text' }, 'Você pode olhar as ofertas, mas o Mercado só abre para você depois do prólogo (Primeiros passos).'));
    body.appendChild(el('div', { class: 'panel market-head' }, [
      el('p', { class: 'small' }, r.day.avg != null ? 'Preço médio nas últimas 24 h: ' + fmtNum(r.day.avg, r.day.avg < 10 ? 2 : 1) + ' cristais por ' + fmtInt(r.per) + ' ' + name + ' (' + r.day.trades + ' negócios).' : 'Nenhum negócio nas últimas 24 h: você pode ditar o preço!'),
      el('div', { class: 'btn-row' }, [
        el('button', { class: 'btn primary', disabled: !r.open || have < r.min || null, onclick: () => Screens.marketCreate(kind, 'sell', r) }, 'Vender ' + name),
        el('button', { class: 'btn', disabled: !r.open || (s.crystals || 0) < 1 || null, onclick: () => Screens.marketCreate(kind, 'buy', r) }, 'Pedir ' + name),
      ]),
    ]));
    const row = (o, side) => {
      const t = Screens.marketLotText(o);
      const can = side === 'sell' ? (s.crystals || 0) >= o.price : have >= o.qty;
      return el('div', { class: 'market-row' + (o.mine ? ' mine' : '') }, [
        el('div', { class: 'market-info' }, [el('b', null, t.what), el('span', { class: 'small muted' }, (o.mine ? 'sua oferta' : o.seller) + ' · ' + t.unit)]),
        Screens.crystalPrice(o.price),
        o.mine ? el('span', { class: 'small muted' }, 'sua') : el('button', { class: 'btn small primary', disabled: !r.open || !can || null, onclick: () => Screens.marketFill(o, side === 'sell' ? 'Comprar ' + t.what + ' por ' + o.price + ' cristais?' : 'Entregar ' + t.what + ' e receber ' + (o.price - Math.max(1, Math.ceil(o.price * MARKET_FEE))) + ' cristais (' + o.price + ' menos a taxa)?') }, side === 'sell' ? 'Comprar' : 'Vender'),
      ]);
    };
    body.appendChild(el('div', { class: 'panel' }, [el('div', { class: 'row panel-head' }, [el('h2', null, 'À venda'), UI.hint('Mais baratos primeiro. Você paga os cristais e leva o lote inteiro.')])]
      .concat(r.sells.length ? r.sells.map((o) => row(o, 'sell')) : [el('p', { class: 'muted' }, 'Ninguém está vendendo ' + name + ' agora.')])));
    body.appendChild(el('div', { class: 'panel' }, [el('div', { class: 'row panel-head' }, [el('h2', null, 'Pedidos de compra'), UI.hint('Quem paga mais primeiro. Você entrega o ' + name + ' e recebe os cristais (menos a taxa).')])]
      .concat(r.buys.length ? r.buys.map((o) => row(o, 'buy')) : [el('p', { class: 'muted' }, 'Ninguém está pedindo ' + name + ' agora.')])));
  },
  // nova oferta de ouro/DNA (venda ou pedido de compra), com o preço por unidade na hora
  marketCreate(kind, side, info) {
    const s = Game.s;
    const name = kind === 'gold' ? 'ouro' : 'DNA';
    const have = kind === 'gold' ? s.gold : s.dna || 0;
    const qty = el('input', { type: 'number', min: String(info.min), step: String(info.min), value: String(side === 'sell' ? Math.max(info.min, Math.min(have, info.per * 5)) : info.per * 5) });
    const price = el('input', { type: 'number', min: '1', value: String(info.day.avg != null ? Math.max(1, Math.round(info.day.avg * 5)) : 10) });
    const sum = el('p', { class: 'small' });
    const upd = () => {
      const q = parseInt(qty.value, 10) || 0, pr = parseInt(price.value, 10) || 0;
      const unit = q > 0 ? (pr / q) * info.per : 0;
      const fee = pr > 0 ? Math.max(1, Math.ceil(pr * MARKET_FEE)) : 0;
      sum.textContent = (q > 0 && pr > 0 ? fmtNum(unit, unit < 10 ? 2 : 1) + ' cristais por ' + fmtInt(info.per) + ' ' + name + '. ' : '')
        + (side === 'sell' ? 'Se vender, você recebe ' + Math.max(0, pr - fee) + ' cristais (taxa ' + fee + ').' : 'Os ' + pr + ' cristais ficam guardados até alguém atender (ou você cancelar).');
    };
    qty.addEventListener('input', upd);
    price.addEventListener('input', upd);
    upd();
    const ok = el('button', { class: 'btn primary', onclick: () => {
      const q = parseInt(qty.value, 10) || 0, pr = parseInt(price.value, 10) || 0;
      Game.act(async () => {
        await Game.cmd('market.create', { kind, side, qty: q, price: pr });
        md.close();
        Sound.play('coin');
        UI.toast(side === 'sell' ? 'Seu ' + name + ' está à venda.' : 'Pedido de compra criado.', 'ok');
        Screens.market(kind);
      });
    } }, side === 'sell' ? 'Pôr à venda' : 'Criar pedido');
    const md = UI.modal(el('div', null, [
      el('p', { class: 'small muted' }, side === 'sell' ? 'Você tem ' + fmtInt(have) + ' ' + name + '. O lote sai da sua conta agora e volta se você cancelar ou se vencer (7 dias).' : 'Você tem ' + fmtInt(Math.max(0, s.crystals || 0)) + ' cristais.'),
      el('label', { class: 'form-field' }, [el('span', null, 'Quantidade de ' + name + ' (mínimo ' + fmtInt(info.min) + ')'), qty]),
      el('label', { class: 'form-field' }, [el('span', null, side === 'sell' ? 'Preço total (cristais)' : 'Você paga (cristais)'), price]),
      sum,
      el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } }, [el('button', { class: 'btn', onclick: () => md.close() }, 'Cancelar'), ok]),
    ]), { title: side === 'sell' ? 'Vender ' + name : 'Pedir ' + name, narrow: true });
  },
  async marketFill(o, question) {
    if (!(await UI.confirm(question, 'Confirmar'))) return;
    Game.act(async () => {
      const r = await Game.cmd('market.fill', { id: o.id });
      Sound.play('coin');
      UI.toast('Negócio fechado: ' + r.done + '.', 'ok');
      Game.notes(r.notes);
      Screens.market(Screens._marketTab);
    });
  },
  // ---------- itens das profissões e poções (lotes e pedidos por item) ----------
  goodsName(id) { return id && id.startsWith('p:') ? (POTIONS[id.slice(2)] || {}).name || id : (ITEMS[id] || {}).name || id; },
  goodsHave(id) { const s = Game.s; return id.startsWith('p:') ? (s.potions[id.slice(2)] || 0) : ((s.items || {})[id] || 0); },
  // o que eu tenho para vender (itens das profissões na bolsa e poções)
  goodsMine() {
    const s = Game.s, out = [];
    for (const id of Object.keys(s.items || {})) if (s.items[id] > 0 && ITEMS[id] && ITEMS[id].job && !ITEMS[id].bound) out.push(id);
    for (const p of POTION_IDS) if ((s.potions[p] || 0) > 0 && !POTIONS[p].bound) out.push('p:' + p);
    return out.sort((a, b) => (Screens.goodsName(a) < Screens.goodsName(b) ? -1 : 1));
  },
  async marketItems(body) {
    const item = Screens._marketItem || null;
    const r = await Game.cmd('market.items', item ? { item } : { job: Screens._marketJob || undefined });
    if (Screens.current !== 'market' || Screens._marketTab !== 'items') return;
    const s = Game.s;
    body.innerHTML = '';
    if (item) {
      const have = Screens.goodsHave(item);
      body.appendChild(el('div', { class: 'panel market-head' }, [
        el('div', { class: 'row shop-head' }, [UI.itemIcon(item, 48), el('h2', { style: { margin: 0 } }, r.name)]),
        Screens.outPreview(item),
        el('p', { class: 'small' }, (r.day.avg != null ? 'Preço médio nas últimas 24 h: ' + fmtNum(r.day.avg, 2) + ' cristais cada (' + r.day.trades + ' negócios).' : 'Nenhum negócio nas últimas 24 h.') + ' Você tem ' + have + '.'),
        el('div', { class: 'btn-row' }, [
          el('button', { class: 'btn', onclick: () => { Screens._marketItem = null; Screens.market('items'); } }, 'Voltar à lista'),
          el('button', { class: 'btn primary', disabled: have < 1 || null, onclick: () => Screens.marketCreateItem(item, 'sell', r) }, 'Vender'),
          el('button', { class: 'btn', disabled: (s.crystals || 0) < 1 || null, onclick: () => Screens.marketCreateItem(item, 'buy', r) }, 'Pedir'),
        ]),
      ]));
      const row = (o, side) => {
        const t = Screens.marketLotText(o);
        const can = side === 'sell' ? (s.crystals || 0) >= o.price : have >= o.qty;
        return el('div', { class: 'market-row' + (o.mine ? ' mine' : '') }, [
          el('div', { class: 'market-info' }, [el('b', null, t.what), el('span', { class: 'small muted' }, (o.mine ? 'sua oferta' : o.seller) + ' · ' + t.unit)]),
          Screens.crystalPrice(o.price),
          o.mine ? el('span', { class: 'small muted' }, 'sua') : el('button', { class: 'btn small primary', disabled: !can || null, onclick: () => Screens.marketFill(o, side === 'sell' ? 'Comprar ' + t.what + ' por ' + o.price + ' cristais?' : 'Entregar ' + t.what + ' e receber ' + (o.price - Math.max(1, Math.ceil(o.price * MARKET_FEE))) + ' cristais (' + o.price + ' menos a taxa)?') }, side === 'sell' ? 'Comprar' : 'Vender'),
        ]);
      };
      body.appendChild(el('div', { class: 'panel' }, [el('h2', null, 'À venda'), el('p', { class: 'small muted' }, 'Mais baratos (por unidade) primeiro. Você leva o lote inteiro.')]
        .concat(r.sells.length ? r.sells.map((o) => row(o, 'sell')) : [el('p', { class: 'muted' }, 'Ninguém está vendendo agora.')])));
      body.appendChild(el('div', { class: 'panel' }, [el('h2', null, 'Pedidos de compra'), el('p', { class: 'small muted' }, 'Quem paga mais (por unidade) primeiro. Você entrega os itens e recebe os cristais (menos a taxa).')]
        .concat(r.buys.length ? r.buys.map((o) => row(o, 'buy')) : [el('p', { class: 'muted' }, 'Ninguém está pedindo agora.')])));
      return;
    }
    const job = el('select', { onchange: () => { Screens._marketJob = job.value || null; Screens.market('items'); } }, [el('option', { value: '' }, 'Todas as profissões')]
      .concat(JOB_IDS.map((j) => el('option', { value: j, selected: Screens._marketJob === j ? true : null }, JOBS[j].name)), [el('option', { value: 'potion', selected: Screens._marketJob === 'potion' ? true : null }, 'Poções')]));
    const mine = Screens.goodsMine();
    const pick = el('select', null, [el('option', { value: '' }, mine.length ? 'Escolha um item seu' : 'Nada para vender')].concat(mine.map((id) => el('option', { value: id }, Screens.goodsName(id) + ' (' + Screens.goodsHave(id) + ')'))));
    body.appendChild(el('div', { class: 'panel market-filter' }, [job, pick,
      el('button', { class: 'btn small primary', onclick: () => { if (!pick.value) { UI.toast('Escolha o que vender.', 'warn'); return; } Screens._marketItem = pick.value; Screens.market('items'); } }, 'Vender / ver preços')]));
    if (!r.items.length) { body.appendChild(el('p', { class: 'panel muted' }, 'Nenhum item à venda ou pedido agora' + (Screens._marketJob ? ' com esse filtro.' : '. Seja o primeiro: escolha um item seu e ponha à venda.'))); return; }
    body.appendChild(el('div', { class: 'panel' }, r.items.map((x) => el('div', { class: 'market-row', onclick: () => { Screens._marketItem = x.item; Screens.market('items'); } }, [
      UI.itemIcon(x.item, 32),
      el('div', { class: 'market-info' }, [el('b', null, x.name), el('span', { class: 'small muted' }, (x.job === 'potion' ? 'Poção' : JOBS[x.job].name + (x.lv ? ' · nível ' + x.lv : ''))
        + (x.sell ? ' · ' + x.sell.qty + ' à venda a partir de ' + fmtNum(x.sell.best, 2) : '') + (x.buy ? ' · pedidos até ' + fmtNum(x.buy.best, 2) : ''))]),
      el('button', { class: 'btn small' }, 'Ver'),
    ]))));
  },
  // nova oferta de item (lote à venda ou pedido de compra)
  marketCreateItem(item, side, info) {
    const s = Game.s;
    const name = Screens.goodsName(item), have = Screens.goodsHave(item);
    const qty = el('input', { type: 'number', min: '1', step: '1', value: String(side === 'sell' ? Math.max(1, Math.min(have, 10)) : 10) });
    const price = el('input', { type: 'number', min: '1', value: String(info.day.avg != null ? Math.max(1, Math.round(info.day.avg * 10)) : 5) });
    const sum = el('p', { class: 'small' });
    const upd = () => {
      const q = parseInt(qty.value, 10) || 0, pr = parseInt(price.value, 10) || 0;
      const fee = pr > 0 ? Math.max(1, Math.ceil(pr * MARKET_FEE)) : 0;
      sum.textContent = (q > 0 && pr > 0 ? fmtNum(pr / q, 2) + ' cristais cada. ' : '') + (side === 'sell' ? 'Se vender, você recebe ' + Math.max(0, pr - fee) + ' cristais (taxa ' + fee + ').' : 'Os ' + pr + ' cristais ficam guardados até alguém atender (ou você cancelar).');
    };
    qty.addEventListener('input', upd);
    price.addEventListener('input', upd);
    upd();
    const ok = el('button', { class: 'btn primary', onclick: () => {
      const q = parseInt(qty.value, 10) || 0, pr = parseInt(price.value, 10) || 0;
      Game.act(async () => {
        await Game.cmd('market.create', { kind: 'item', side, item, qty: q, price: pr });
        md.close();
        Sound.play('coin');
        UI.toast(side === 'sell' ? name + ' à venda.' : 'Pedido de compra criado.', 'ok');
        Screens.market('items');
      });
    } }, side === 'sell' ? 'Pôr à venda' : 'Criar pedido');
    const md = UI.modal(el('div', null, [
      el('p', { class: 'small muted' }, side === 'sell' ? 'Você tem ' + have + '. O lote sai da bolsa agora e volta se você cancelar ou se vencer (7 dias). O que está equipado não entra.' : 'Você tem ' + fmtInt(Math.max(0, s.crystals || 0)) + ' cristais.'),
      el('label', { class: 'form-field' }, [el('span', null, 'Quantidade'), qty]),
      el('label', { class: 'form-field' }, [el('span', null, side === 'sell' ? 'Preço total (cristais)' : 'Você paga (cristais)'), price]),
      sum,
      el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } }, [el('button', { class: 'btn', onclick: () => md.close() }, 'Cancelar'), ok]),
    ]), { title: (side === 'sell' ? 'Vender ' : 'Pedir ') + name, narrow: true });
  },
  async marketMonsters(body, f) {
    const r = await Game.cmd('market.monsters', f);
    if (Screens.current !== 'market' || Screens._marketTab !== 'monsters') return;
    const s = Game.s;
    body.innerHTML = '';
    const fam = el('select', null, [el('option', { value: '' }, 'Todas as famílias')].concat(FAMILY_IDS.map((id) => el('option', { value: id, selected: f.family === id ? true : null }, FAMILIES[id].name))));
    const elm = el('select', null, [el('option', { value: '' }, 'Todos os elementos')].concat(ELEMENT_IDS.map((id) => el('option', { value: id, selected: f.element === id ? true : null }, ELEMENTS[id].name))));
    body.appendChild(el('div', { class: 'panel market-filter' }, [fam, elm,
      el('button', { class: 'btn small', onclick: () => { Screens._marketFilter = { family: fam.value || undefined, element: elm.value || undefined }; Screens.market('monsters'); } }, 'Filtrar'),
      el('button', { class: 'btn small primary', onclick: () => Screens.marketSellMonster() }, 'Vender monstro')]));
    // trava das trocas (v0.46): só monstros até o seu limite (o servidor confere na compra)
    const lvMax = Number.isInteger(r.levelMax) ? r.levelMax : tradeLevelMax(s);
    body.appendChild(UI.tradeLimit(s));
    if (!r.offers.length) { body.appendChild(el('p', { class: 'panel muted' }, 'Nenhum monstro à venda com esses filtros.')); return; }
    body.appendChild(el('div', { class: 'grid cols-3 mgrid' }, r.offers.map((o) => {
      const high = !o.mine && o.monster.level > lvMax;
      return UI.monsterCard(o.monster, {
        hideHp: true, locked: high,
        extra: el('div', { class: 'small' }, [Screens.crystalPrice(o.price), ' · ' + (o.mine ? 'sua oferta' : o.seller), high ? el('div', { class: 'tiny danger-text' }, 'Acima do nível ' + lvMax) : null]),
        onclick: () => UI.monsterDetail(o.monster, { actions: o.mine ? [] : [high ? { label: 'Acima do seu limite (nível ' + lvMax + ')', disabled: true, fn: () => {} }
          : { label: 'Comprar por ' + o.price + ' cristais', cls: 'primary', disabled: (s.crystals || 0) < o.price,
            fn: () => Screens.marketFill(o, 'Comprar ' + o.monster.name + ' por ' + o.price + ' cristais?') }] }),
      });
    })));
  },
  async marketSellMonster() {
    const s = Game.s;
    // (v0.46) só os que cabem na trava das trocas
    const lvMax = tradeLevelMax(s);
    const list = Game.teamMons().concat(Game.reserveMons()).filter((m) => !(m.origin && m.origin.type === 'global') && !m.admin && m.level <= lvMax);
    if (Object.keys(s.monsters).length <= 1) { UI.toast('Você precisa ficar com pelo menos 1 monstro.', 'warn'); return; }
    if (!list.length) { UI.toast(UI.tradeRule(s), 'warn', 5000); return; }
    const ids = await Screens.pickMonsters({ title: 'Qual monstro vender?', list, max: 1, min: 1, allowKo: true, note: 'O monstro fica guardado no mercado até ser vendido, você cancelar ou passar 7 dias. Só aparecem os monstros até o nível ' + lvMax + ' (trava das trocas).', okLabel: 'Escolher preço' });
    if (!ids || !ids.length) return;
    const mon = Game.mon(ids[0]);
    const v = await Screens.form('Vender ' + mon.name, [{ key: 'price', label: 'Preço (cristais). Você recebe o preço menos ' + Math.round(MARKET_FEE * 100) + '% de taxa.', type: 'number', value: 50 }], 'Pôr à venda');
    if (!v || !(v.price > 0)) return;
    Game.act(async () => {
      await Game.cmd('market.create', { kind: 'monster', monster: mon.id, price: Math.floor(v.price) });
      UI.toast(mon.name + ' está à venda.', 'ok');
      Screens.market('monsters');
    });
  },
  async marketMine(body) {
    const r = await Game.cmd('market.mine');
    if (Screens.current !== 'market' || Screens._marketTab !== 'mine') return;
    body.innerHTML = '';
    const label = (o) => (o.kind === 'monster' ? (o.monster ? o.monster.name : 'monstro') : Screens.marketLotText(o).what) + (o.side === 'buy' ? ' (pedido)' : '');
    const STATUS = { done: 'fechado', cancelled: 'cancelado', expired: 'venceu' };
    body.appendChild(el('div', { class: 'panel' }, [el('h2', null, 'Abertas (' + r.open.length + '/' + r.max + ')')]
      .concat(r.open.length ? r.open.map((o) => el('div', { class: 'market-row mine' }, [
        el('div', { class: 'market-info' }, [el('b', null, label(o)), el('span', { class: 'small muted' }, 'vence em ' + Math.max(1, Math.ceil((o.expires - Date.now()) / 86400e3)) + ' dia(s)')]),
        Screens.crystalPrice(o.price),
        el('button', { class: 'btn small danger', onclick: () => Game.act(async () => { await Game.cmd('market.cancel', { id: o.id }); UI.toast('Oferta cancelada: o que estava guardado voltou.', 'ok'); Screens.market('mine'); }) }, 'Cancelar'),
      ])) : [el('p', { class: 'muted' }, 'Nenhuma oferta aberta.')])));
    if (r.closed.length) {
      body.appendChild(el('div', { class: 'panel' }, [el('h2', null, 'Últimas fechadas')].concat(r.closed.map((o) => el('div', { class: 'market-row' }, [
        el('div', { class: 'market-info' }, [el('b', null, label(o)), el('span', { class: 'small muted' }, (STATUS[o.status] || o.status) + (o.closed ? ' · ' + fmtDateShort(o.closed) : ''))]),
        Screens.crystalPrice(o.price),
      ])))));
    }
  },

  // ---------------- Recompensa diária ----------------
  daily(auto) {
    Game.load(async () => {
      const r = await Net.cmd('daily.info');
      if (auto && !r.ready) return;
      const cells = r.list.map((txt, i) => el('div', { class: 'daily-cell' + (i + 1 === r.next ? ' next' : '') + (i + 1 < r.next ? ' past' : '') }, [el('b', null, 'Dia ' + (i + 1)),
        (r.rewards && r.rewards[i] && UI.rewardChips(r.rewards[i])) || el('span', null, txt)]));
      const btn = el('button', { class: 'btn big gold', disabled: !r.ready || null, onclick: () => Game.act(async () => {
        const res = await Game.cmd('daily.claim');
        md.close();
        Sound.play('coin');
        UI.toast(res.notes[0], 'ok', 4200);
        Game.notes((res.notes || []).slice(1));
        Screens.topbar();
      }) }, r.ready ? 'Pegar recompensa do dia ' + r.next : 'Volte amanhã!');
      const md = UI.modal(el('div', null, [
        el('p', { class: 'small muted' }, 'Entre todo dia para seguir a sequência (dias seguidos: ' + r.streak + '). Se pular um dia, ela recomeça do dia 1.'),
        el('div', { class: 'daily-grid' }, cells),
        el('div', { class: 'btn-row', style: { justifyContent: 'center', marginTop: '12px' } }, [btn]),
      ]), { title: 'Recompensa diária', narrow: true });
    });
  },

  // ---------------- Coliseu (PvP) ----------------
  pvpOffers: null,
  pvp() {
    if (!Game.s) return Game.continueGame();
    Screens.current = 'pvp';
    Screens.topbar();
    Tips.maybe('coliseu');
    Tips.maybe('energia');
    const body = el('div', null, el('p', { class: 'muted' }, 'Carregando o Coliseu...'));
    UI.setScreen(el('div', null, [
      UI.screenHead('Coliseu', { hint: 'Enfrente a equipe de defesa de outros domadores e suba no ranking da temporada. As lutas são simuladas no servidor com as duas equipes de vida cheia (a vida dos seus monstros não muda).' }),
      body,
      el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]),
    ]));
    Game.load(async () => {
      const r = await Game.cmd('pvp.info');
      if (Screens.current !== 'pvp') return;
      const P = r.pvp;
      body.innerHTML = '';
      const days = Math.max(0, Math.ceil((P.season.end - Date.now()) / 86400e3));
      body.appendChild(el('div', { class: 'panel' }, [
        el('div', { class: 'row panel-head' }, [el('h2', null, 'Temporada ' + P.season.n),
          UI.hint('Cada luta gasta ' + P.energy.cost + ' de energia. Prêmio no fim da temporada para quem lutar ' + P.minFights + ' vezes ou mais (Bronze, Prata a partir de 1100, Ouro 1250, Diamante 1400, Mestre 1600).')]),
        el('div', { class: 'pvp-score' }, [
          el('div', null, [el('b', { class: 'gold-text' }, String(P.rating)), el('span', { class: 'small muted' }, 'pontos')]),
          el('div', null, [el('b', null, P.tier), el('span', { class: 'small muted' }, P.rank ? P.rank + 'º lugar' : 'faixa')]),
          el('div', null, [el('b', null, P.wins + ' / ' + P.losses), el('span', { class: 'small muted' }, 'vitórias / derrotas')]),
        ]),
        el('p', { class: 'small muted' }, 'A temporada termina em ' + days + ' dia(s).'),
        el('div', { class: 'btn-row' }, [
          el('button', { class: 'btn', onclick: () => Screens.pvpRanking() }, 'Ranking'),
          el('button', { class: 'btn', onclick: () => Screens.pvpLog(P.log) }, 'Histórico'),
        ]),
      ]));
      const def = P.defense.map((id) => Game.mon(id)).filter(Boolean);
      body.appendChild(el('div', { class: 'panel' }, [
        el('div', { class: 'row panel-head' }, [el('h2', null, 'Sua defesa'), UI.hint('Outros domadores enfrentam esta equipe quando quiserem (mesmo com você fora do jogo). Sem defesa, você não aparece como oponente.')]),
        def.length ? el('div', { class: 'grid mgrid compact' }, def.map((m) => UI.monsterCard(m, { hideHp: true, ignoreKo: true }))) : el('p', { class: 'danger-text small' }, 'Nenhuma equipe de defesa escolhida.'),
        el('div', { class: 'btn-row' }, [el('button', { class: 'btn primary', onclick: async () => {
          const ids = await Screens.pickMonsters({ title: 'Equipe de defesa', list: Object.values(Game.s.monsters), max: 3, min: 0, selected: P.defense, allowKo: true, note: 'Até 3 monstros (lutam de vida cheia).', okLabel: 'Salvar defesa' });
          if (!ids) return;
          Game.act(async () => { await Game.cmd('pvp.defense', { monsters: ids }); UI.toast(ids.length ? 'Defesa salva!' : 'Defesa removida.', 'ok'); Screens.pvp(); });
        } }, 'Escolher defesa')]),
      ]));
      const offersBox = el('div', null);
      body.appendChild(el('div', { class: 'panel' }, [
        el('div', { class: 'row panel-head' }, [el('h2', null, 'Oponentes'), UI.hint('O Coliseu escolhe 3 oponentes perto da sua pontuação. Para lutar, esteja perto da Mestra do Coliseu (na vila). Cada luta gasta ' + P.energy.cost + ' de energia.')]),
        el('div', { class: 'btn-row' }, [el('button', { class: 'btn gold', disabled: P.energy.v < P.energy.cost || null, onclick: () => Game.act(async () => {
          const res = await Game.cmd('pvp.search');
          Screens.pvpOffers = { at: Date.now(), list: res.offers };
          Screens.pvpOffersView(offersBox);
        }) }, P.energy.v >= P.energy.cost ? 'Procurar oponentes' : 'Sem energia (' + P.energy.v + '/' + P.energy.cost + ')'), P.energy.v < P.energy.cost ? el('button', { class: 'btn', onclick: () => Screens.energyInfo() }, 'Energia') : null]),
        offersBox,
      ]));
      Screens.pvpOffersView(offersBox);
    });
  },
  pvpOffersView(box) {
    box.innerHTML = '';
    const o = Screens.pvpOffers;
    if (!o || Date.now() - o.at > 9.5 * 60e3) return;
    for (const x of o.list) {
      if (!x) continue;
      box.appendChild(el('div', { class: 'offer' }, [
        el('div', { class: 'row' }, [
          x.look ? Avatar.portrait(x.look, 2) : null,
          el('div', { class: 'fr-info' }, [el('b', null, x.name), x.title ? el('span', { class: 'small gold-text' }, x.title) : null, el('span', { class: 'small muted' }, x.rating + ' pontos · ' + x.tier + (x.bot ? ' · vale metade dos pontos' : ''))]),
          el('button', { class: 'btn primary', onclick: () => Screens.pvpFight(x) }, 'Lutar'),
        ]),
        el('div', { class: 'grid mgrid compact' }, x.team.map((m) => UI.monsterCard(Object.assign({ hpFrac: 1 }, m), { hideHp: true, onclick: () => {} }))),
      ]));
    }
  },
  async pvpFight(offer) {
    const team = Game.teamMons();
    const all = team.concat(Game.reserveMons());
    const enemyLevel = Math.max(...offer.team.map((m) => m.level || 1));
    const ids = await Screens.pickMonsters({ title: 'Quem vai lutar? (1 a 3)', list: all, max: 3, min: 1, selected: team.map((m) => m.id).slice(0, 3), allowKo: true, note: 'No Coliseu todos lutam de vida cheia.', okLabel: 'Lutar!', enemyLevel });
    if (!ids) return;
    Game.act(async () => {
      const r = await Net.cmd('pvp.fight', { index: offer.i, monsters: ids });
      Screens.pvpOffers = { at: Date.now(), list: r.offers };
      const battle = new Battle(JSON.parse(JSON.stringify(r.battle.setup)));
      Screens.current = 'battle';
      const pv = r.result.pvp;
      BattleView.start(battle, {
        title: 'Coliseu · ' + pv.opponent.name, area: 'vila', locked: true,   // contra jogador: sem pular nem acelerar (v0.45)
        rightLabel: () => pv.opponent.name.toUpperCase(),
        sideNames: [Game.character ? Game.character.name : 'Você', pv.opponent.name],
        playerLook: Game.character ? Game.character.look : null, enemyLook: pv.opponent.look,
        onEnd: (b) => {
          Game.verifyReplay(b, r.result);
          Game.s = r.state;
          Screens.topbar();
          const body = el('div', null, [
            el('p', null, pv.won ? 'Você venceu ' + pv.opponent.name + '!' : pv.opponent.name + ' venceu.'),
            el('p', null, ['Pontuação: ' + pv.before + ' » ', el('b', { class: pv.delta >= 0 ? 'ok-text' : 'danger-text' }, pv.after + ' (' + (pv.delta >= 0 ? '+' : '') + pv.delta + ')'), ' · Faixa ' + pv.tier]),
            pv.gold ? el('p', null, ['Ouro: ', el('span', { class: 'gold-text' }, '+' + pv.gold)]) : null,
            el('p', { class: 'small muted' }, 'Energia: ' + r.energy.v + ' (cada luta gasta ' + r.energy.cost + ')'),
            el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } }, [
              BattleView.statsButton(b),
              el('button', { class: 'btn', onclick: () => { md.close(); Screens.world(); } }, 'Voltar ao mundo'),
              el('button', { class: 'btn primary', onclick: () => { md.close(); Screens.pvp(); } }, 'Coliseu'),
            ]),
          ]);
          const md = UI.modal(body, { title: pv.won ? 'Vitória no Coliseu!' : 'Derrota no Coliseu', narrow: true, closable: false });
          Game.notes(r.notes);
        },
      });
    });
  },
  pvpRanking() {
    Game.act(async () => {
      const r = await Net.cmd('pvp.ranking');
      const rows = r.ranking.map((x) => el('tr', { class: x.me ? 'me' : '' }, [el('td', null, x.pos + 'º'), el('td', null, [x.name, x.title ? el('span', { class: 'small gold-text' }, ' ' + x.title) : null]), el('td', null, String(x.rating)), el('td', null, x.tier), el('td', null, x.wins + '/' + x.losses)]));
      UI.modal(el('div', null, [
        el('p', { class: 'small muted' }, 'Temporada ' + r.season.n + (r.me ? ' · Você: ' + r.me.pos + 'º (' + r.me.rating + ')' : ' · Você ainda não está no ranking.')),
        rows.length ? el('div', { class: 'table-scroll' }, el('table', { class: 'sim-table ranking' }, [el('tr', null, ['#', 'Domador', 'Pontos', 'Faixa', 'V/D'].map((h) => el('th', null, h))), ...rows])) : el('p', { class: 'muted' }, 'Ninguém lutou nesta temporada ainda.'),
      ]), { title: 'Ranking do Coliseu' });
    });
  },
  pvpLog(log) {
    const rows = log.map((l) => el('div', { class: 'friend-row' }, [
      el('div', { class: 'fr-info' }, [
        el('b', { class: l.won ? 'ok-text' : 'danger-text' }, (l.won ? 'Vitória' : 'Derrota') + (l.attacking ? ' atacando ' : ' defendendo de ') + l.other),
        el('span', { class: 'small muted' }, fmtDateShort(l.at) + ' · ' + (l.delta >= 0 ? '+' : '') + l.delta + ' pontos'),
      ]),
      l.replay ? el('button', { class: 'btn small', onclick: () => { md.close(); Screens.pvpReplay(l.replay); } }, 'Assistir') : null,
    ]));
    const md = UI.modal(el('div', null, rows.length ? rows : el('p', { class: 'muted' }, 'Nenhuma luta ainda.')), { title: 'Histórico do Coliseu', narrow: true });
  },
  pvpReplay(id) {
    Game.act(async () => {
      const r = await Net.cmd('pvp.replay', { id });
      const battle = new Battle(JSON.parse(JSON.stringify(r.battle.setup)));
      Screens.current = 'battle';
      BattleView.start(battle, {
        title: 'Replay · ' + r.names.a + ' x ' + r.names.b, area: 'vila',
        rightLabel: () => 'REPLAY',
        side: r.side, sideNames: [r.names.a, r.names.b],
        onEnd: (b) => {
          Game.verifyReplay(b, r.result);
          const md = UI.modal(el('div', null, [
            el('p', null, (r.result.winner === r.side ? 'Você venceu' : 'Você perdeu') + ' esta luta.'),
            el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } }, [BattleView.statsButton(b, r.side), el('button', { class: 'btn primary', onclick: () => { md.close(); Screens.pvp(); } }, 'Voltar ao Coliseu')]),
          ]), { title: 'Fim do replay', narrow: true, closable: false });
        },
      });
    });
  },

  // ---------------- chefes: painel ----------------
  // Regional (Soberano): solo; cada jogador enfrenta o seu (sorteado e guardado até ser vencido).
  // Global: só em grupo, com sala de espera do grupo. Os dois mostram os comportamentos e como responder.
  _bossModal: null,
  BOSS_MECH_TEXT: {
    charge: ['Golpe carregado', 'Atinge a equipe toda com força. Atordoar, petrificar, apavorar, confundir ou silenciar durante a carga interrompe o golpe; fora da carga, o chefe resiste a controles.'],
    pulse: ['Onda', 'Fere a equipe toda de tempos em tempos. Curas nas especiais seguram as ondas; escudos ajudam.'],
    regen: ['Regeneração', 'O chefe se cura sem parar. Sangrando ou envenenado (e alguns segundos depois), ele não se cura.'],
    shell: ['Carapaça', 'Corta boa parte do dano. Só a Defesa Reduzida abre (Maldição, Bico Perfurante, Cuspe Ácido); controle não abre.'],
    enrage: ['Fúria', 'Fica mais forte com o tempo. Enfraquecido ou Cansado, a fúria diminui.'],
    thorns: ['Espinhos', 'Quem bate corpo a corpo leva de volta parte do dano. Ataque básico de longe não sofre.'],
    ethereal: ['Forma Etérea', 'O dano físico quase não entra. Ataque básico elemental entra inteiro.'],
    noheal: ['Miasma', 'De tempos em tempos a cura da sua equipe cai muito por alguns segundos. A Purificação (Purificar, Chuva Curativa) tira.'],
    silence: ['Silêncio', 'De tempos em tempos sua equipe fica sem habilidades especiais. Cura que vem do ataque básico ou da passiva continua.'],
    unstoppable: ['Imparável', 'Nem durante o golpe carregado os controles pegam: escudos, Proteger e Casulo seguram o golpe.'],
    hunt: ['Caçada', 'Salta no monstro com menos vida (quase nunca o tanque) e o golpeia com força; Provocar não segura. Proteger, Troca de Lugar, Casulo e escudos salvam a presa; quem esquiva escapa.'],
    // (v0.32)
    hitshield: ['Couraça', 'De tempos em tempos ergue uma couraça que segura todo o dano e só quebra com muitos golpes (conta cada acerto, não o dano). Se não quebrar a tempo, a nevasca leva quase toda a vida da equipe. Ataques muito rápidos e que acertam várias vezes quebram.'],
    toxic: ['Ar Tóxico', 'A arena envenena sem parar: as doses acumulam e matam com o tempo. A Purificação (Purificar, Chuva Curativa) zera as doses.'],
    flee: ['Fuga', 'Foge o tempo todo, mais rápido que a maioria. Investidas, saltos, Acelerar e deixá-lo Lento ajudam a alcançar; ataque de longe e dano alto acabam antes do veneno.'],
    crush: ['Golpe Devastador', 'Golpe enorme em um monstro só; se derruba, golpeia o próximo na hora. Provocar (ou quem chama a atenção: Presença Imponente, Guardião) leva o golpe para um tanque de muita vida.'],
    summon: ['Canto dos Ecos', 'Tem muita vida e pouco dano, mas chama a versão mais fraca de outro chefe (um de cada vez), que luta com os comportamentos dele. Leve uma equipe que responde a provas diferentes.'],
    chaos: ['Caos', 'O dano muda a cada conjuração, de fraco a fortíssimo (o número aparece na hora); quanto menos vida ele tem, mais chance de um golpe imenso. Contra ele cada escudo segura o triplo: Barreira, Redoma e Casulo seguram os picos.'],
  },
  closeBossPanel() {
    const b = Screens._bossModal;
    Screens._bossModal = null;
    if (b) { clearInterval(b.timer); b.m.close(); }
  },
  bossPanel(bossId) {
    Screens.closeBossPanel();
    const body = el('div', { class: 'boss-panel' });
    const e = World.ents.get('boss:' + bossId);
    const m = UI.modal(body, { title: e && e.type === 'global' ? 'Boss Global' : 'Boss Regional', narrow: true, onClose: () => { if (Screens._bossModal && Screens._bossModal.m === m) { clearInterval(Screens._bossModal.timer); Screens._bossModal = null; } } });
    const st = { id: bossId, m, body, choice: null, info: null };
    st.timer = setInterval(() => Screens.renderBossPanel(), 1000);
    Screens._bossModal = st;
    Screens.renderBossPanel();
    Net.cmd('boss.info', { id: bossId }).then((r) => {
      if (r.state) Game.s = r.state;
      if (Screens._bossModal === st) { st.info = r.boss; st.info.readyAt = Date.now() + r.boss.cooldown; Screens.renderBossPanel(); }
    }).catch((err) => { if (Screens._bossModal === st) { st.err = err.message; Screens.renderBossPanel(); } });
  },
  refreshBossPanel(id) { if (Screens._bossModal && Screens._bossModal.id === id) Screens.renderBossPanel(); },
  renderBossPanel() {
    const st = Screens._bossModal;
    if (!st) return;
    Tips.maybe('chefe');
    Tips.maybe('energia');
    const e = World.ents.get('boss:' + st.id);
    const b = st.body;
    b.innerHTML = '';
    if (!e) { b.appendChild(el('p', { class: 'muted' }, 'Esse chefe não está neste mapa.')); return; }
    const info = st.info;
    const global = e.type === 'global';
    const me = Game.character ? Game.character.name : '';
    const inLobby = global && e.st === 'lobby' && e.lobby && e.lobby.names.includes(me);
    const kindTxt = global ? 'Boss Global · grupo de ' + e.players[0] + ' a ' + e.players[1] : 'Boss Regional · solo';
    // com o painel carregado: o chefe inteiro (toque para ver habilidades e atributos); antes, só a aparência do mapa
    if (info) b.appendChild(UI.monsterCard(info.mon, { hideHp: true, extra: el('div', { class: 'small muted' }, kindTxt + ' · toque para ver as habilidades') }));
    else b.appendChild(el('div', { class: 'row', style: { alignItems: 'center' } }, [UI.spriteBox(e.mon, 2), el('div', null, [el('div', { class: 'tiny gold-text' }, e.name + ' · Nv ' + e.level), el('div', { class: 'small muted' }, kindTxt)])]));
    if (st.err) b.appendChild(el('p', { class: 'small danger-text' }, st.err));
    if (!info) { b.appendChild(el('p', { class: 'small muted' }, 'Carregando...')); return; }
    // comportamentos e como responder
    // cada prova pede uma função-chave (e cada raça tem poucas: a equipe precisa misturar raças)
    b.appendChild(el('h3', null, 'Comportamentos'));
    // (o painel se redesenha a cada segundo: a função tocada fica guardada em st.kf e aparece de novo)
    const kinfo = UI.keyInfoBox((k) => { st.kf = ['m', k]; }), need = [];
    for (const x of info.mechanics) {
      const tx = Screens.BOSS_MECH_TEXT[x.type] || [x.type, ''];
      const ks = mechKeys(x.type, info.mechanics);
      for (const k of ks) if (!need.includes(k)) need.push(k);
      b.appendChild(el('div', { class: 'small', style: { marginBottom: '6px' } }, [
        el('b', { class: 'gold-text' }, (x.name || tx[0]) + (x.below ? ' (abaixo de ' + Math.round(x.below * 100) + '% da vida)' : '')), ' — ' + tx[1],
        ks.length ? el('div', { style: { marginTop: '2px' } }, ['Responde: ', UI.keyChips(ks, kinfo)]) : null,
      ]));
    }
    b.appendChild(kinfo);
    if (st.kf && st.kf[0] === 'm') kinfo.pick(st.kf[1]);
    if (info.hint) b.appendChild(el('p', { class: 'small', style: { marginTop: '6px' } }, info.hint));
    // (v0.33) é o chefe da Caçada aos Soberanos de hoje: a caçada é no nível dela, sozinho (painel próprio)
    if (info.hunt) b.appendChild(el('div', { class: 'panel hunt-today' }, [
      el('h3', null, 'Caçada de hoje · nível ' + info.hunt.level),
      el('p', { class: 'small' }, info.hunt.done ? 'Você já fez a caçada de hoje. Amanhã tem outro chefe.'
        : 'Hoje este é o chefe da Caçada aos Soberanos (o mesmo para todos os jogadores): no nível ' + info.hunt.level + ', sozinho, com até ' + info.hunt.max + ' monstros (' + info.hunt.energy + ' de energia por tentativa).'),
      info.hunt.done ? null : el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } }, [el('button', { class: 'btn gold', onclick: () => Screens.huntPanel() }, 'Caçar (nível ' + info.hunt.level + ')')]),
    ]));
    if (info.rewards) b.appendChild(el('div', { class: 'small gold-text rw-line' }, ['Prêmio: ', UI.rewardChips(info.rewards)]));
    const pot = info.potion && POTIONS[info.potion];
    if (info.owned) b.appendChild(el('div', { class: 'small muted' }, 'Você já tem ' + e.name + ' (é único).'));
    else if (pot && info.capture > 0) b.appendChild(el('div', { class: 'small muted' }, Screens.bossPotionText(info.potion, info.sure, info.capture)));
    // vitória recente ainda sem tentativa de docilizar
    const cap = Game.s.capture;
    if (cap && cap.boss === e.bossId && cap.until > Date.now()) {
      const actions = el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } });
      Screens.bossCaptureBox(b, actions, e.name, { potion: info.potion, sure: info.sure, chance: info.capture * (pot ? pot.efficacy : 1), until: cap.until, level: cap.level }, () => Screens.renderBossPanel());
      b.appendChild(actions);
      return;
    }
    if (info.readyAt > Date.now()) {
      b.appendChild(el('p', { class: 'small' }, e.name + ' está se recuperando da última luta. Volte em ' + Math.max(1, Math.ceil((info.readyAt - Date.now()) / 60000)) + ' min.'));
      return;
    }
    // energia: cada luta de chefe gasta (a conta de agora, com o que recuperou desde que o painel abriu)
    const en = energyInfo(Game.s, Date.now()).v, cost = info.energy ? info.energy.cost : ENERGY.cost[e.type];
    b.appendChild(el('p', { class: 'small' }, ['Energia: esta luta gasta ', el('b', { class: 'energy-text' }, String(cost)), ' (você tem ' + en + ').']));
    if (en < cost) {
      b.appendChild(el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } }, [el('button', { class: 'btn primary', onclick: () => Screens.energyInfo() }, 'Sem energia: ver opções')]));
      return;
    }
    if (global) {
      if (e.st === 'dead') {
        const s = Math.max(0, Math.ceil((e.respawnAt - Date.now()) / 1000));
        b.appendChild(el('p', { class: 'small' }, 'Derrotado! Volta em ' + (s > 90 ? Math.ceil(s / 60) + ' min' : s + ' s') + '.'));
        return;
      }
      if (e.st === 'fight') { b.appendChild(el('p', { class: 'small' }, 'Enfrentando um grupo agora. Espere a próxima vez.')); return; }
      if (!World.party) { b.appendChild(el('p', { class: 'small' }, 'Boss Global só se enfrenta em grupo. Convide amigos em Social › Grupo.')); return; }
      if (e.st === 'lobby') {
        const s = Math.max(0, Math.ceil((e.lobby.endsAt - Date.now()) / 1000));
        b.appendChild(el('div', { class: 'panel', style: { background: '#16263a' } }, [
          el('h3', null, 'Sala do grupo · começa em ' + s + ' s'),
          el('p', { class: 'small' }, e.lobby.names.join(', ') + ' (' + e.lobby.names.length + '/' + e.players[1] + ')'),
        ]));
      } else b.appendChild(el('p', { class: 'small muted' }, 'Toque em Entrar: você anda até o chefe e abre a sala do seu grupo. A luta começa quando todos do grupo que estão aqui entrarem.'));
    }
    const team = Game.teamMons().filter((x) => !x.ko);
    if (!team.length) { b.appendChild(el('p', { class: 'danger-text small' }, 'Sua equipe está nocauteada. Cure-a com a Curandeira.')); return; }
    // teto das lutas: quem está mais de LEVEL_CAP níveis abaixo do chefe não entra (o servidor confere)
    const bossLv = info.mon && info.mon.level ? info.mon.level : e.level;
    const weak = (x) => UI.tooWeak(x, bossLv);
    if (!st.choice) st.choice = team.filter((x) => !weak(x)).map((x) => x.id);
    st.choice = st.choice.filter((id) => team.some((x) => x.id === id && !weak(x)));
    b.appendChild(el('h3', null, 'Quem vai lutar (1 a 3)'));
    b.appendChild(el('p', { class: 'small muted' }, UI.LEVEL_RULE));
    b.appendChild(el('p', { class: 'small muted' }, UI.XP_LEVEL_RULE));
    if (team.every(weak)) b.appendChild(el('p', { class: 'small danger-text' }, e.name + ' (nível ' + bossLv + ') é forte demais para a sua equipe: volte com monstros a partir do nível ' + (bossLv - LEVEL_CAP) + '.'));
    if (global) b.appendChild(el('p', { class: 'small muted' }, 'São 6 monstros no total: em dupla, 3 de cada; em trio, 2 de cada; com mais gente, 1 ou 2. Entram os primeiros que você escolher.'));
    const send = () => { if (st.choice.length) World.bossJoin(e.bossId, st.choice); };
    b.appendChild(el('div', { class: 'grid mgrid compact' }, team.map((x) => UI.monsterCard(x, { selected: st.choice.includes(x.id),
      extra: weak(x) ? el('div', { class: 'tiny', style: { marginTop: '4px', color: '#ff8a7a' } }, 'FRACO DEMAIS')
        : UI.levelGapText(x.level, bossLv) ? el('div', { class: 'small', style: { color: levelGapMult(x.level, bossLv) > 1 ? '#7dffb0' : '#ffb0a0' } }, UI.levelGapText(x.level, bossLv)) : undefined,
      onclick: () => {
      if (weak(x)) { UI.toast(x.name + ' (nível ' + x.level + ') é fraco demais para ' + e.name + ' (nível ' + bossLv + '): cada monstro enfrenta até ' + LEVEL_CAP + ' níveis acima dele.', 'warn', 5000); return; }
      if (st.choice.includes(x.id)) st.choice = st.choice.filter((id) => id !== x.id);
      else if (st.choice.length < 3) st.choice.push(x.id);
      if (inLobby && st.choice.length) send();   // troca os monstros na sala
      Screens.renderBossPanel();
    } }))));
    // o que a escolha leva das respostas que este chefe pede
    const chosen = team.filter((x) => st.choice.includes(x.id));
    const have = need.filter((k) => chosen.some((x) => monsterKeys(x).includes(k)));
    const miss = need.filter((k) => !have.includes(k));
    const tinfo = UI.keyInfoBox((k) => { st.kf = ['t', k]; });
    b.appendChild(el('div', { class: 'small', style: { marginTop: '6px' } }, [
      el('div', { style: { marginBottom: '4px' } }, ['Sua escolha responde: ', have.length ? UI.keyChips(have, tinfo) : el('span', { class: 'muted' }, 'nenhuma prova')]),
      miss.length ? el('div', null, ['Falta: ', UI.keyChips(miss, tinfo, true)]) : el('div', { class: 'ok-text' }, 'Sua escolha tem resposta para cada prova.'),
      tinfo,
    ]));
    if (st.kf && st.kf[0] === 't') tinfo.pick(st.kf[1]);
    // XP pela diferença de nível com o mais fraco que você leva (o servidor faz a mesma conta, por jogador)
    if (chosen.length) {
      const tmin = Math.min(...chosen.map((x) => x.level || 1));
      const xm = levelXpMult(tmin, bossLv);
      if (xm < 1) b.appendChild(el('p', { class: 'small', style: { color: xm <= 0 ? '#ff8a7a' : '#ffcf7a', marginTop: '6px' } }, UI.xpLevelText(xm, tmin)));
    }
    b.appendChild(el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, inLobby
      ? [el('button', { class: 'btn danger', onclick: () => { World.bossLeave(); } }, 'Sair da sala')]
      : [el('button', { class: 'btn gold', disabled: st.choice.length ? null : true, onclick: () => { send(); UI.toast('Indo até o chefe...'); } }, global ? 'Entrar na sala' : 'Enfrentar')]));
  },
  // ---------------- Caçada aos Soberanos (v0.33) ----------------
  // Depois de vencer A Verdade: todo dia um chefe do vale (Soberano ou Boss Global) no nível da caçada, o mesmo para
  // todos (v0.35), e cada um o enfrenta sozinho no mapa do chefe. O painel mostra o banner do chefe do dia (HuntArt, o
  // mesmo da aba Eventos; o servidor sorteia), as provas, a energia e a escolha da equipe; quem decide a luta é o
  // servidor (hunt.info / hunt.fight).
  _huntModal: null,
  closeHuntPanel() {
    const h = Screens._huntModal;
    Screens._huntModal = null;
    if (h) { clearInterval(h.timer); h.m.close(); }
  },
  huntPanel() {
    Screens.closeBossPanel();
    Screens.closeHuntPanel();
    const body = el('div', { class: 'boss-panel hunt-panel' });
    const m = UI.modal(body, { title: 'Caçada aos Soberanos', narrow: true, onClose: () => { if (Screens._huntModal && Screens._huntModal.m === m) { clearInterval(Screens._huntModal.timer); Screens._huntModal = null; } } });
    const st = { m, body, info: null, choice: null, err: null, clock: null };
    Screens._huntModal = st;
    // só o relógio (energia, volta da caçada) anda a cada segundo; o resto se redesenha quando muda
    st.timer = setInterval(() => { if (st.clock) st.clock(); }, 1000);
    Screens.renderHuntPanel();
    Net.cmd('hunt.info').then((r) => {
      if (r.state) Game.s = r.state;
      if (Screens._huntModal === st) { st.info = r.hunt; Screens.renderHuntPanel(); }
    }).catch((err) => { if (Screens._huntModal === st) { st.err = err.message; Screens.renderHuntPanel(); } });
  },
  renderHuntPanel() {
    const st = Screens._huntModal;
    if (!st) return;
    const b = st.body, h = st.info;
    b.innerHTML = '';
    st.clock = null;
    if (st.err) { b.appendChild(el('p', { class: 'small danger-text' }, st.err)); return; }
    if (!h) { b.appendChild(el('p', { class: 'small muted' }, 'Carregando...')); return; }
    const boss = h.boss, global = boss.type === 'global';
    // o banner do chefe de hoje: o mesmo canvas entre um desenho e outro do painel (a animação não recomeça)
    if (!st.banner) st.banner = festivalCanvas(160, 88, (ctx, t, W, H) => { if (st.info) HuntArt.banner(ctx, W, H, t, st.info); }, { maxScale: 4 });
    b.appendChild(el('div', { class: 'hunt-banner' }, st.banner));
    requestAnimationFrame(() => st.banner.fit && st.banner.fit());
    b.appendChild(UI.monsterCard(boss.mon, { hideHp: true, extra: el('div', { class: 'small muted' }, (global ? 'Boss Global' : 'Soberano') + ' · nível ' + h.level + ' · em ' + boss.mapName + ' · toque para ver as habilidades') }));
    b.appendChild(el('p', { class: 'small' }, 'Todo dia um chefe do vale volta no nível ' + h.level + ', o mesmo para todos os jogadores: cada um o enfrenta sozinho, com até ' + h.max + ' monstros da equipe ativa. Cada tentativa gasta ' + h.energy + ' de energia. Um chefe por dia: vencendo, a caçada de hoje acaba.'));
    if (global) b.appendChild(el('p', { class: 'small muted' }, 'Bosses Globais na caçada lutam com menos vida e menos dano (são feitos para grupos; aqui é uma equipe só).'));
    const left = el('span');
    const tick = () => {
      const ms = Math.max(0, h.resetsAt - Date.now()), hh = Math.floor(ms / 3600e3), mm = Math.ceil((ms % 3600e3) / 60e3);
      left.textContent = hh ? hh + ' h ' + mm + ' min' : mm + ' min';
    };
    tick();
    if (h.done) {
      b.appendChild(el('div', { class: 'panel hunt-today' }, [el('h3', null, 'Feita hoje!'), el('p', { class: 'small' }, ['Você já fez a caçada de hoje. O próximo chefe aparece em ', left, '.'])]));
      st.clock = tick;
    }
    // comportamentos e como responder (os mesmos do painel do chefe)
    b.appendChild(el('h3', null, 'Comportamentos'));
    const kinfo = UI.keyInfoBox((k) => { st.kf = ['m', k]; }), need = [];
    for (const x of boss.mechanics) {
      const tx = Screens.BOSS_MECH_TEXT[x.type] || [x.type, ''];
      const ks = mechKeys(x.type, boss.mechanics);
      for (const k of ks) if (!need.includes(k)) need.push(k);
      b.appendChild(el('div', { class: 'small', style: { marginBottom: '6px' } }, [
        el('b', { class: 'gold-text' }, (x.name || tx[0]) + (x.below ? ' (abaixo de ' + Math.round(x.below * 100) + '% da vida)' : '')), ' — ' + tx[1],
        ks.length ? el('div', { style: { marginTop: '2px' } }, ['Responde: ', UI.keyChips(ks, kinfo)]) : null,
      ]));
    }
    b.appendChild(kinfo);
    if (st.kf && st.kf[0] === 'm') kinfo.pick(st.kf[1]);
    if (boss.hint) b.appendChild(el('p', { class: 'small', style: { marginTop: '6px' } }, boss.hint));
    b.appendChild(el('div', { class: 'small gold-text rw-line' }, ['Prêmio da caçada: ', UI.rewardChips(h.rewards), ' + XP, DNA e o que o Caçador extrai']));
    const pot = h.potion && POTIONS[h.potion];
    if (h.owned) b.appendChild(el('div', { class: 'small muted' }, 'Você já tem ' + boss.name + ' (é único): sem docilizar, mas o prêmio vem igual.'));
    else if (pot && h.capture > 0) b.appendChild(el('div', { class: 'small muted' }, Screens.bossPotionText(h.potion, h.sure, h.capture) + ' · ele vem no nível ' + h.level + '.'));
    // vitória de hoje ainda sem tentativa de docilizar
    const cap = Game.s.capture;
    if (cap && cap.boss === boss.id && cap.until > Date.now() && cap.level) {
      const actions = el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } });
      Screens.bossCaptureBox(b, actions, boss.name, { potion: h.potion, sure: h.sure, chance: h.capture * (pot ? pot.efficacy : 1), until: cap.until, level: cap.level }, () => Screens.huntPanel());
      b.appendChild(actions);
      return;
    }
    if (h.done) return;
    if (!h.here) {
      b.appendChild(el('p', { class: 'small' }, 'Vá até ' + boss.mapName + ' para caçar o chefe de hoje. A seta do mapa mostra o caminho.'));
      b.appendChild(el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } }, [el('button', { class: 'btn primary', onclick: () => { Game.trackId = 'cacada'; Screens.closeHuntPanel(); Screens.world(); } }, 'Seguir a seta')]));
      return;
    }
    // energia: a conta de agora (o que recuperou desde que o painel abriu)
    const en = energyInfo(Game.s, Date.now()).v;
    b.appendChild(el('p', { class: 'small' }, ['Energia: esta caçada gasta ', el('b', { class: 'energy-text' }, String(h.energy)), ' (você tem ' + en + ').']));
    if (en < h.energy) {
      b.appendChild(el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } }, [el('button', { class: 'btn primary', onclick: () => Screens.energyInfo() }, 'Sem energia: ver opções')]));
      return;
    }
    const team = Game.teamMons().filter((x) => !x.ko);
    if (!team.length) { b.appendChild(el('p', { class: 'danger-text small' }, 'Sua equipe está nocauteada. Cure-a com a Curandeira.')); return; }
    // teto das lutas: quem está mais de LEVEL_CAP níveis abaixo do chefe não entra (o servidor confere)
    const weak = (x) => UI.tooWeak(x, h.level);
    if (!st.choice) st.choice = team.filter((x) => !weak(x)).map((x) => x.id).slice(0, h.max);
    st.choice = st.choice.filter((id) => team.some((x) => x.id === id && !weak(x)));
    b.appendChild(el('h3', null, 'Quem vai caçar (1 a ' + h.max + ')'));
    b.appendChild(el('p', { class: 'small muted' }, UI.LEVEL_RULE));
    if (team.every(weak)) b.appendChild(el('p', { class: 'small danger-text' }, boss.name + ' (nível ' + h.level + ') é forte demais para a sua equipe: volte com monstros a partir do nível ' + (h.level - LEVEL_CAP) + '.'));
    b.appendChild(el('div', { class: 'grid mgrid compact' }, team.map((x) => UI.monsterCard(x, { selected: st.choice.includes(x.id),
      extra: weak(x) ? el('div', { class: 'tiny', style: { marginTop: '4px', color: '#ff8a7a' } }, 'FRACO DEMAIS')
        : UI.levelGapText(x.level, h.level) ? el('div', { class: 'small', style: { color: levelGapMult(x.level, h.level) > 1 ? '#7dffb0' : '#ffb0a0' } }, UI.levelGapText(x.level, h.level)) : undefined,
      onclick: () => {
        if (weak(x)) { UI.toast(x.name + ' (nível ' + x.level + ') é fraco demais para a caçada (nível ' + h.level + '): cada monstro enfrenta até ' + LEVEL_CAP + ' níveis acima dele.', 'warn', 5000); return; }
        if (st.choice.includes(x.id)) st.choice = st.choice.filter((id) => id !== x.id);
        else if (st.choice.length < h.max) st.choice.push(x.id);
        Screens.renderHuntPanel();
      } }))));
    // o que a escolha leva das respostas que este chefe pede
    const chosen = team.filter((x) => st.choice.includes(x.id));
    const have = need.filter((k) => chosen.some((x) => monsterKeys(x).includes(k)));
    const miss = need.filter((k) => !have.includes(k));
    const tinfo = UI.keyInfoBox((k) => { st.kf = ['t', k]; });
    b.appendChild(el('div', { class: 'small', style: { marginTop: '6px' } }, [
      el('div', { style: { marginBottom: '4px' } }, ['Sua escolha responde: ', have.length ? UI.keyChips(have, tinfo) : el('span', { class: 'muted' }, 'nenhuma prova')]),
      miss.length ? el('div', null, ['Falta: ', UI.keyChips(miss, tinfo, true)]) : el('div', { class: 'ok-text' }, 'Sua escolha tem resposta para cada prova.'),
      tinfo,
    ]));
    if (st.kf && st.kf[0] === 't') tinfo.pick(st.kf[1]);
    if (chosen.length) {
      const tmin = Math.min(...chosen.map((x) => x.level || 1));
      const xm = levelXpMult(tmin, h.level);
      if (xm < 1) b.appendChild(el('p', { class: 'small', style: { color: xm <= 0 ? '#ff8a7a' : '#ffcf7a', marginTop: '6px' } }, UI.xpLevelText(xm, tmin)));
    }
    b.appendChild(el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, [
      el('button', { class: 'btn gold', disabled: st.choice.length ? null : true, onclick: () => Game.act(async () => {
        const r = await Net.cmd('hunt.fight', { monsters: st.choice });
        Game.onBossFight(r);
      }) }, 'Caçar!'),
    ]));
  },
  // a caçada no Diário: o chefe de hoje, onde ele está e o botão do painel
  huntQuestPanel(q) {
    const h = q.hunt, boss = h.boss;
    return el('div', { class: 'panel quest hunt-quest' }, [
      el('div', { class: 'row' }, [el('h2', { style: { margin: 0 } }, q.name), el('span', { class: 'chip', style: { color: '#ff9a5a' } }, 'DIÁRIA')]),
      el('div', { class: 'row', style: { alignItems: 'center', gap: '10px', marginTop: '6px' } }, [UI.spriteBox(boss.mon, 1), el('div', null, [
        el('div', { class: 'tiny gold-text' }, boss.name + ' · nível ' + h.level),
        el('div', { class: 'small muted' }, (boss.type === 'global' ? 'Boss Global' : 'Soberano') + ' · ' + boss.mapName),
      ])]),
      el('p', { class: 'small muted' }, q.desc),
      el('p', null, h.done ? [el('b', { class: 'ok-text' }, 'Feita hoje!'), ' Amanhã tem outro chefe.'] : [el('b', { class: 'gold-text' }, q.stepDesc)]),
      el('div', { class: 'small muted rw-line' }, ['Prêmio: ', UI.rewardChips(h.rewards)]),
      el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '6px' } }, [
        h.done || h.here ? null : el('button', { class: 'btn small', onclick: () => { Game.trackId = 'cacada'; Screens.world(); } }, 'Seguir a seta'),
        el('button', { class: 'btn small gold', onclick: () => Screens.huntPanel() }, h.done ? 'Ver a caçada' : 'Caçar'),
      ]),
    ]);
  },
  // o que docila um chefe (painéis do chefe e da caçada): a poção comum, na sorte, e a garantida (v0.40, Loja de Cristais)
  bossPotionText(potion, sure, capture) {
    const pot = POTIONS[potion], s = sure && POTIONS[sure];
    return 'Docilizar, logo depois de vencer: ' + pot.name + ' (você tem ' + (Game.s.potions[potion] || 0) + ') · chance ' + fmtPct(capture * pot.efficacy, 1)
      + (s ? ' — ou ' + s.name + ' (você tem ' + (Game.s.potions[sure] || 0) + ') · garantida (100%)' : '');
  },
  // docilizar o chefe vencido: uma tentativa, com a poção comum (na sorte) ou com a garantida (100%)
  bossCaptureBox(body, actions, name, cap, done) {
    const pot = POTIONS[cap.potion];
    const have = Game.s.potions[cap.potion] || 0;
    // a garantida: a vitória manda { potion, have, chance: 1 }; os painéis mandam só o id
    const sureId = (cap.sure && cap.sure.potion) || (typeof cap.sure === 'string' ? cap.sure : null) || bossPotions(pot.boss).sure;
    const sure = sureId ? POTIONS[sureId] : null;
    const haveSure = sureId ? Game.s.potions[sureId] || 0 : 0;
    const offer = sureId ? Object.values(CRYSTAL_SHOP).find((o) => o.goods && o.goods.potions && o.goods.potions[sureId]) : null;
    const where = [];
    if (!have) where.push(pot.name + ': na loja da vila, por ' + pot.price + ' de ouro');
    if (sure && !haveSure && offer) where.push(sure.name + ': na Loja de Cristais, por ' + offer.price + ' cristais');
    body.appendChild(el('div', { class: 'panel', style: { background: '#1d2a1a' } }, [
      el('h3', null, 'Docilizar ' + name + '?'),
      el('p', { class: 'small' }, 'Uma tentativa por vitória: ' + pot.name + ' (você tem ' + have + ', chance ' + fmtPct(cap.chance, 1) + ')'
        + (sure ? ' ou ' + sure.name + ' (você tem ' + haveSure + ', garantida: 100%)' : '') + '. Se ele recusar, vai embora.' + (cap.level ? ' Da Caçada, ele vem no nível ' + cap.level + '.' : '')),
      where.length ? el('p', { class: 'small muted' }, where.join(' · ') + '.') : null,
    ]));
    const use = (id) => Game.act(async () => {
      const r = await Game.cmd('boss.docilize', { potion: id });
      Sound.play(r.success ? 'level' : 'error');
      done();
      if (r.success) UI.modal(el('div', null, [UI.monsterCard(r.monster, { hideHp: true }), el('p', { class: 'small ok-text' }, r.monster.name + ' aceitou você e foi para ' + (r.where === 'team' ? 'a equipe.' : 'a reserva.'))]), { title: 'Docilizado!', narrow: true });
      else UI.toast(name + ' recusou a poção e foi embora.', 'bad', 4000);
      Game.notes(r.notes);
    });
    actions.appendChild(el('button', { class: 'btn', onclick: () => { Net.cmd('boss.release').then((r) => { if (r.state) Game.s = r.state; }).catch(() => {}); done(); } }, 'Deixar ir'));
    // com a garantida na bolsa, ela é o botão principal; a comum continua lá para quem preferir arriscar
    if (sure && haveSure) actions.appendChild(el('button', { class: 'btn gold', onclick: () => use(sureId) }, 'Usar ' + sure.name + ' (100%)'));
    if (!(sure && haveSure) || have) actions.appendChild(el('button', { class: 'btn' + (sure && haveSure ? '' : ' gold'), disabled: have > 0 ? null : true, onclick: () => use(cap.potion) }, 'Usar ' + pot.name));
  },

  // ---------------- Configurações (deste aparelho) ----------------
  settings() {
    Screens.current = 'settings';
    if (Game.s) Screens.topbar(); else UI.hideChrome();
    const range = (key, label) => {
      const val = el('span', { class: 'small' }, Math.round(Settings.v[key] * 100) + '%');
      const r = el('input', { type: 'range', min: '0', max: '100', value: String(Math.round(Settings.v[key] * 100)), oninput: (ev) => { Settings.set(key, Number(ev.target.value) / 100); val.textContent = ev.target.value + '%'; } });
      return el('div', { class: 'set-row' }, [el('span', null, label), r, val]);
    };
    const toggle = (key, label, note, after) => el('label', { class: 'set-row toggle' }, [
      el('input', { type: 'checkbox', checked: Settings.v[key] ? true : null, onchange: (ev) => { Settings.set(key, ev.target.checked); if (after) after(ev.target.checked); } }),
      el('span', null, [label, note ? el('span', { class: 'small muted' }, ' — ' + note) : null]),
    ]);
    // o lugar do joystick (v0.31.1): escolhido no próprio mapa; ligar o joystick já abre o editor
    const joyRow = el('div', { class: 'set-row joy-pos' + (Settings.v.joystick ? '' : ' hidden') }, [
      el('span', null, ['Lugar do joystick', el('span', { class: 'small muted' }, ' — ' + (Settings.v.joyPos ? 'escolhido por você' : 'no centro, acima do Diário'))]),
      el('button', { class: 'btn small', onclick: () => Screens.joyPlace() }, 'Mudar posição'),
    ]);
    UI.setScreen(el('div', { class: 'narrow-screen' }, [
      UI.screenHead('Configurações'),
      el('div', { class: 'panel' }, [
        el('h2', null, 'Som'),
        range('sfx', 'Efeitos'),
        range('music', 'Música'),
        el('div', { class: 'btn-row' }, [el('button', { class: 'btn small', onclick: () => { Sound.play('win'); } }, 'Testar som')]),
      ]),
      el('div', { class: 'panel' }, [
        el('h2', null, 'Aparelho'),
        toggle('vibrate', 'Vibrar', 'convites, sussurros e nocautes'),
        toggle('bubbles', 'Balões de fala no mapa'),
        toggle('joystick', 'Andar com joystick', 'no mapa, em vez de tocar no chão para andar', (on) => { joyRow.classList.toggle('hidden', !on); if (on) Screens.joyPlace(); }),
        joyRow,
        toggle('hideOthersTeams', 'Ocultar os monstros de outros jogadores', 'no mapa, só os seus seguem você'),
        el('p', { class: 'small muted' }, 'Estas preferências ficam só neste aparelho.'),
      ]),
      Game.s ? el('div', { class: 'panel' }, [
        el('h2', null, 'Social'),
        el('label', { class: 'set-row toggle' }, [
          el('input', { type: 'checkbox', checked: Game.s.dnd ? true : null, onchange: (ev) => {
            const on = ev.target.checked, box = ev.target;
            Game.act(async () => {
              const r = await Game.cmd('social.dnd', { on });
              UI.toast(r.dnd ? 'Não perturbe ligado: ninguém pode desafiar você para duelos nem sussurrar.' : 'Não perturbe desligado.', 'ok');
            }).then(() => { box.checked = !!(Game.s && Game.s.dnd); });
          } }),
          el('span', null, ['Não perturbe', el('span', { class: 'small muted' }, ' — sem convites de duelo nem sussurros')]),
        ]),
        // (v0.46) os monstros da equipe seguem o treinador no mapa; quem não quer mostrar a equipe aos outros, esconde
        el('label', { class: 'set-row toggle' }, [
          el('input', { type: 'checkbox', checked: Game.s.hideTeam ? true : null, onchange: (ev) => {
            const on = ev.target.checked, box = ev.target;
            Game.act(async () => {
              const r = await Game.cmd('social.hideTeam', { on });
              UI.toast(r.hideTeam ? 'Seus monstros não aparecem mais para os outros jogadores (você continua vendo).' : 'Os outros jogadores voltam a ver os seus monstros.', 'ok');
            }).then(() => { box.checked = !!(Game.s && Game.s.hideTeam); });
          } }),
          el('span', null, ['Ocultar meus monstros para outros jogadores', el('span', { class: 'small muted' }, ' — a sua equipe segue você no mapa')]),
        ]),
        el('p', { class: 'small muted' }, 'Vale na sua conta, em qualquer aparelho. O chat do mapa e do grupo continuam.'),
      ]) : null,
      Game.s ? el('div', { class: 'panel' }, [
        el('h2', null, 'Tutorial'),
        el('p', { class: 'small muted' }, 'As dicas aparecem uma vez, na hora certa. Quer ver todas de novo?'),
        el('div', { class: 'btn-row' }, [el('button', { class: 'btn small', onclick: () => Game.act(() => Tips.reset()) }, 'Rever as dicas')]),
      ]) : null,
    ]));
  },

  // escolher o lugar do joystick: no mapa (o editor abre assim que o mapa aparece; WorldView.joyEdit)
  joyPlace() {
    WorldView.pendingJoyEdit = true;
    if (Game.s) Screens.world();
    else UI.toast('Você escolhe o lugar do joystick quando entrar no mapa.', 'ok');
  },

  // ---------------- Conta ----------------
  // v0.40: a conta é a conta Google (sem senha nem código de recuperação: quem entra na conta Google entra no jogo)
  // ou de convidado, até vincular uma conta Google
  account() {
    if (!Game.account) return Screens.title();
    Screens.current = 'account';
    if (Game.s) Screens.topbar(); else UI.hideChrome();
    const who = el('p', { class: 'small muted' }, 'Usuário (para falar com a equipe do jogo): ' + Game.account.username + (Game.isStaff() ? ' · equipe (' + (Game.isAdmin() ? 'administrador' : 'moderador') + ')' : ''));
    const guest = Game.isGuest();
    UI.setScreen(el('div', { class: 'narrow-screen' }, [
      UI.screenHead('Conta'),
      guest ? el('div', { class: 'panel' }, [
        el('h2', null, 'Conta de convidado'),
        el('p', { class: 'small' }, 'Vincule sua conta Google para não perder o progresso e para comprar, conversar e negociar.'),
        el('p', { class: 'small muted' }, 'Como convidado, o progresso só volta neste aparelho (e some se os dados do navegador forem apagados), e convidado sem jogar há 90 dias é apagado. Vinculando, ele passa a ficar na sua conta Google: o jogo recebe dela só o identificador da conta (nada de e-mail, nome ou foto).'),
        el('div', { class: 'btn-row' }, [Screens.googleButton(() => Game.linkGoogle(), 'Continuar com o Google')]),
        who,
        el('div', { class: 'btn-row' }, [el('button', { class: 'btn', onclick: () => Game.act(() => Game.logout()) }, 'Sair da conta')]),
      ]) : el('div', { class: 'panel' }, [
        el('h2', null, 'Conta Google'),
        el('p', { class: 'small' }, 'Você entra no jogo com a sua conta Google. O jogo recebe da Google só o identificador da conta: nada de e-mail, nome, foto ou senha. Para entrar em outro aparelho, use a mesma conta Google.'),
        who,
        el('div', { class: 'btn-row' }, [el('button', { class: 'btn', onclick: () => Game.act(() => Game.logout()) }, 'Sair da conta')]),
      ]),
      el('div', { class: 'panel' }, [
        el('h2', null, 'Apagar conta'),
        el('p', { class: 'small' }, 'Apaga tudo desta conta no servidor: personagem, monstros, itens, amigos e correio. Não dá para desfazer.'),
        el('button', { class: 'btn danger', onclick: async () => {
          const who = Game.character ? Game.character.name : Game.account.username;
          const f = await Screens.form('Apagar conta', [{ key: 'confirm', label: 'Para confirmar, digite ' + (Game.character ? 'o nome do personagem' : 'o nome de usuário') + ': ' + who, max: 40 }], 'Continuar', true);
          if (!f) return;
          if (!(await UI.confirm('Tem certeza? Tudo desta conta será apagado para sempre.', 'Apagar para sempre', true))) return;
          Game.act(async () => {
            await Net.call('POST', 'api/account/delete', { confirm: f.confirm });
            World.stop();
            Net.setToken(null);
            Game.account = null; Game.s = null; Game.character = null;
            UI.toast('Conta apagada.');
            Screens.title();
          });
        } }, 'Apagar minha conta'),
      ]),
      // v0.45: o "Apagar progresso" saiu do menu (fica aqui, junto do que apaga dados)
      Game.s ? el('div', { class: 'panel' }, [
        el('h2', null, 'Recomeçar do zero'),
        el('p', { class: 'small' }, 'Apaga o progresso desta conta e você volta ao começo, com a equipe inicial. A conta continua. Não dá para desfazer.'),
        el('button', { class: 'btn danger', onclick: async () => {
          if (!(await UI.confirm('Apagar todo o progresso desta conta no servidor? Você volta ao começo, com a equipe inicial. Esta ação não pode ser desfeita.', 'Apagar', true))) return;
          Game.act(async () => { await Game.cmd('account.reset'); Screens.starter(); });
        } }, 'Apagar progresso'),
      ]) : null,
    ]));
  },

  // ---------------- Moderação (só equipe) ----------------
  modTab: 'reports',
  moderation(tab, arg) {
    if (!Game.isStaff()) return Screens.more();
    tab = tab || Screens.modTab;
    Screens.modTab = tab;
    Screens.current = 'moderation';
    if (Game.s) Screens.topbar(); else UI.hideChrome();
    const body = el('div', null);
    UI.setScreen(el('div', null, [
      UI.screenHead('Moderação'),
      Screens.subTabs([['reports', 'Denúncias'], ['player', 'Jogador'], ['log', 'Registro']].concat(Game.isAdmin() ? [['admin', 'Admin']] : []), tab, (t) => Screens.moderation(t)),
      body,
      el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [el('button', { class: 'btn', onclick: () => (Game.s ? Screens.world() : Screens.title()) }, 'Voltar')]),
    ]));
    const show = (nodes) => { if (Screens.current !== 'moderation' || Screens.modTab !== tab) return; body.innerHTML = ''; for (const n of [].concat(nodes)) if (n) body.appendChild(n); };
    if (tab === 'reports') Game.load(async () => show(await Screens.modReports(arg || 'open')));
    else if (tab === 'player') show(Screens.modPlayer(arg));
    else if (tab === 'log') Game.load(async () => {
      const r = await Net.cmd('mod.log');
      show(el('div', { class: 'panel' }, r.log.length ? r.log.map((l) => el('div', { class: 'mod-log' }, [el('span', { class: 'small muted' }, fmtDateShort(l.created) + ' '), el('b', null, (l.actor_name || 'terminal') + ' '), l.action + (l.target_name ? ' · ' + l.target_name : '') + (l.detail ? ' · ' + l.detail : '')])) : el('p', { class: 'muted' }, 'Nada registrado ainda.')));
    });
    else if (tab === 'admin') show(Screens.modAdmin());
  },
  async modReports(status) {
    const r = await Net.cmd('mod.reports', { status });
    const head = Screens.subTabs([['open', 'Abertas'], ['resolved', 'Resolvidas'], ['dismissed', 'Arquivadas']], status, (s) => Screens.moderation('reports', s));
    const cards = r.reports.map((x) => {
      const ctx = x.context || {};
      return el('div', { class: 'panel' }, [
        el('div', { class: 'row' }, [el('b', null, (x.reporter || '?') + ' » ' + (x.target || '?')), el('span', { class: 'chip' }, x.reason), el('span', { class: 'small muted' }, fmtDateShort(x.created))]),
        ctx.note ? el('p', { class: 'small' }, '"' + ctx.note + '"') : null,
        ctx.map ? el('p', { class: 'small muted' }, 'Mapa: ' + ctx.map.name + ' (canal ' + ctx.map.channel + ')') : null,
        ctx.chat && ctx.chat.length ? el('div', { class: 'mod-chat' }, ctx.chat.map((c) => el('div', { class: 'small' }, [el('span', { class: 'muted' }, fmtDateShort(c.at) + ' '), c.text]))) : null,
        x.note ? el('p', { class: 'small gold-text' }, 'Nota: ' + x.note) : null,
        el('div', { class: 'btn-row' }, [
          x.target ? el('button', { class: 'btn small', onclick: () => Screens.moderation('player', x.target) }, 'Ver jogador') : null,
          status === 'open' ? el('button', { class: 'btn small primary', onclick: () => Screens.modResolve(x.id, 'resolved') }, 'Resolver') : null,
          status === 'open' ? el('button', { class: 'btn small', onclick: () => Screens.modResolve(x.id, 'dismissed') }, 'Arquivar') : null,
        ]),
      ]);
    });
    return [head].concat(cards.length ? cards : [el('p', { class: 'panel muted' }, 'Nenhuma denúncia aqui.')]);
  },
  async modResolve(id, status) {
    const f = await Screens.form(status === 'resolved' ? 'Resolver denúncia' : 'Arquivar denúncia', [{ key: 'note', label: 'Nota (o que foi feito)', type: 'textarea', max: 300 }], 'Salvar');
    if (!f) return;
    Game.act(async () => { await Net.cmd('mod.resolve', { id, status, note: f.note || undefined }); UI.toast('Denúncia atualizada.', 'ok'); Screens.moderation('reports'); });
  },
  modPlayer(name) {
    const inp = el('input', { type: 'text', maxlength: '16', value: name || '', placeholder: 'Nome do personagem', autocomplete: 'off', spellcheck: 'false' });
    const out = el('div', null);
    const search = () => { if (inp.value.trim()) Game.act(async () => Screens.modPlayerInfo(out, (await Net.cmd('mod.player', { name: inp.value.trim() })).player)); };
    if (name) setTimeout(search, 0);
    return [el('div', { class: 'panel' }, el('div', { class: 'row' }, [inp, el('button', { class: 'btn primary', onclick: search }, 'Buscar')])), out];
  },
  modPlayerInfo(box, p) {
    box.innerHTML = '';
    const doIt = (cmd, args, msg) => Game.act(async () => { await Net.cmd(cmd, Object.assign({ name: p.name }, args)); UI.toast(msg, 'ok'); Screens.moderation('player', args && args.to ? args.to : p.name); });
    const acts = [
      el('button', { class: 'btn small', onclick: async () => { const f = await Screens.form('Silenciar ' + p.name, [{ key: 'minutes', label: 'Minutos', type: 'number', value: 30 }, { key: 'reason', label: 'Motivo', max: 200 }], 'Silenciar'); if (f) doIt('mod.mute', { minutes: Math.round(f.minutes), reason: f.reason || undefined }, p.name + ' silenciado.'); } }, 'Silenciar'),
      p.mutedUntil ? el('button', { class: 'btn small', onclick: () => doIt('mod.unmute', {}, 'Silêncio retirado.') }, 'Tirar silêncio') : null,
      p.online ? el('button', { class: 'btn small', onclick: async () => { const f = await Screens.form('Expulsar ' + p.name, [{ key: 'reason', label: 'Motivo', max: 200 }], 'Expulsar', true); if (f) doIt('mod.kick', { reason: f.reason || undefined }, p.name + ' foi desconectado.'); } }, 'Expulsar') : null,
      el('button', { class: 'btn small danger', onclick: async () => { const f = await Screens.form('Suspender ' + p.name, [{ key: 'hours', label: 'Horas' + (Game.isAdmin() ? ' (0 = para sempre)' : ' (até 168)'), type: 'number', value: 24 }, { key: 'reason', label: 'Motivo', max: 200 }], 'Suspender', true); if (f) doIt('mod.ban', { hours: Math.round(f.hours), reason: f.reason || undefined }, p.name + ' suspenso.'); } }, 'Suspender'),
      p.bannedUntil ? el('button', { class: 'btn small', onclick: () => doIt('mod.unban', {}, 'Suspensão retirada.') }, 'Tirar suspensão') : null,
      el('button', { class: 'btn small', onclick: async () => { const f = await Screens.form('Avisar ' + p.name, [{ key: 'text', label: 'Aviso (vai também pelo correio)', type: 'textarea', max: 300 }], 'Enviar'); if (f && f.text) doIt('mod.warn', { text: f.text }, 'Aviso enviado.'); } }, 'Avisar'),
      el('button', { class: 'btn small', onclick: async () => { const f = await Screens.form('Renomear ' + p.name, [{ key: 'to', label: 'Nome novo', max: 16 }], 'Renomear'); if (f && f.to) doIt('mod.rename', { to: f.to }, 'Personagem renomeado.'); } }, 'Renomear'),
    ];
    if (Game.isAdmin()) {
      acts.push(el('button', { class: 'btn small', onclick: async () => { const f = await Screens.form('Cargo de ' + p.name, [{ key: 'role', label: 'Cargo', type: 'select', value: p.role, options: [['player', 'Jogador'], ['mod', 'Moderador'], ['admin', 'Administrador']] }], 'Salvar'); if (f) doIt('mod.role', { role: f.role }, 'Cargo atualizado.'); } }, 'Cargo'));
      acts.push(el('button', { class: 'btn small gold', onclick: async () => { const f = await Screens.form('Presente para ' + p.name, [{ key: 'subject', label: 'Assunto', max: 80, value: 'Presente da equipe' }, { key: 'body', label: 'Texto', type: 'textarea', max: 2000 }, { key: 'gold', label: 'Ouro', type: 'number', value: 100 }], 'Enviar'); if (f) doIt('mod.mail', { subject: f.subject, body: f.body || undefined, gold: f.gold > 0 ? Math.round(f.gold) : undefined }, 'Presente enviado.'); } }, 'Presente'));
    }
    box.appendChild(el('div', { class: 'panel' }, [
      el('h2', null, p.name + (p.title ? ' · ' + p.title : '')),
      el('p', { class: 'small' }, 'Cargo: ' + p.role + ' · ' + (p.online ? 'online em ' + p.map : 'offline') + ' · conta criada ' + fmtDateShort(p.created) + (p.lastLogin ? ' · último login ' + fmtDateShort(p.lastLogin) : '')),
      p.mutedUntil ? el('p', { class: 'small gold-text' }, 'Silenciado até ' + fmtDateShort(p.mutedUntil)) : null,
      p.bannedUntil ? el('p', { class: 'small danger-text' }, 'Suspenso até ' + (p.bannedUntil > 3e13 ? 'sempre' : fmtDateShort(p.bannedUntil)) + (p.banReason ? ' · ' + p.banReason : '')) : null,
      el('div', { class: 'btn-row' }, acts),
      el('h3', { style: { marginTop: '10px' } }, 'Denúncias contra (' + p.reports.length + ')'),
      p.reports.length ? el('div', null, p.reports.map((x) => el('div', { class: 'small' }, fmtDateShort(x.created) + ' · ' + x.reason + ' · ' + x.status + ' · por ' + (x.by || '?')))) : el('p', { class: 'small muted' }, 'Nenhuma.'),
      el('h3', { style: { marginTop: '10px' } }, 'Histórico da moderação'),
      p.log.length ? el('div', null, p.log.map((l) => el('div', { class: 'small' }, fmtDateShort(l.created) + ' · ' + l.action + (l.detail ? ' · ' + l.detail : '') + ' · ' + (l.actor_name || 'terminal')))) : el('p', { class: 'small muted' }, 'Nada.'),
    ]));
  },
  modAdmin() {
    const text = el('input', { type: 'text', maxlength: '200', placeholder: 'Texto do anúncio para todos os jogadores online' });
    return [
      el('div', { class: 'panel' }, [
        el('h2', null, 'Anúncio'),
        el('div', { class: 'row' }, [text, el('button', { class: 'btn gold', onclick: () => { if (text.value.trim()) Game.act(async () => { await Net.cmd('mod.announce', { text: text.value.trim() }); text.value = ''; UI.toast('Anúncio enviado.', 'ok'); }); } }, 'Anunciar')]),
        el('p', { class: 'small muted', style: { marginTop: '8px' } }, 'No chat do mapa, a equipe também pode usar /mod para ver os comandos rápidos.'),
      ]),
      // (v0.47.1, pedido do dono do jogo) a conta de teste: tudo liberado nesta conta, de uma vez (o servidor confere o cargo)
      Game.s ? el('div', { class: 'panel' }, [
        el('h2', null, 'Liberar tudo nesta conta'),
        el('p', { class: 'small' }, 'Para testar o jogo: ouro, cristais, DNA e energia; todos os itens, poções, títulos e visuais; as profissões no nível 10 com todas as receitas; '
          + 'o Passe de Temporada premium; um monstro perfeito (SS, 100%) nível 90 de cada raça; e todos os mapas abertos, com a Caçada aos Soberanos.'),
        el('p', { class: 'small muted' }, 'As missões continuam onde estão. Os monstros dados aqui não se trocam nem vão ao Mercado. Dá para repetir: completa o que faltar, sem duplicar os monstros.'),
        el('div', { class: 'btn-row' }, [el('button', { class: 'btn gold', onclick: () => Screens.modUnlockAll() }, 'Liberar tudo')]),
      ]) : null,
    ];
  },
  async modUnlockAll() {
    const who = Game.character ? ' (' + Game.character.name + ')' : '';
    if (!(await UI.confirm('Liberar tudo nesta conta' + who + '? Fica registrado no histórico da moderação.', 'Liberar tudo'))) return;
    Game.act(async () => {
      const r = await Game.cmd('mod.unlockAll', { confirm: true });
      Screens.topbar();
      UI.modal(el('ul', { class: 'small unlock-list' }, (r.notes || []).map((n) => el('li', null, n))), { title: 'Tudo liberado', narrow: true });
    });
  },
});
