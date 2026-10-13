'use strict';
// =============================================================
// Social no aparelho: perfil de jogador, amigos, bloqueios, denúncia,
// grupo, sussurros, convites, troca e duelo amistoso.
// O servidor confere tudo (quem está perto, o que cada um tem, quem
// bloqueou quem); aqui só se mostra o que ele manda e se fazem pedidos.
// Nomes e textos de jogadores entram na tela sempre como texto.
// =============================================================

const Social = {
  tradeModal: null,
  tradeBody: null,
  REPORT_REASONS: [['ofensa', 'Ofensa / assédio'], ['spam', 'Spam / propaganda'], ['trapaca', 'Trapaça'], ['nome', 'Nome ofensivo'], ['outro', 'Outro motivo']],

  // mensagens do mundo que chegam a qualquer momento
  bind() {
    World.on('info', (text) => UI.toast(text));
    World.on('sys', (text) => { UI.toast(text, 'warn', 5000); Sound.play('notify'); if (WorldView.isMounted()) WorldView.refreshChat(); });
    World.on('whisper', (m) => {
      Sound.play('notify');
      Sound.vibrate(30);
      if (WorldView.isMounted()) WorldView.refreshChat();
      else UI.toast('Sussurro de ' + m.from + ': ' + m.text, undefined, 4000);
    });
    World.on('party', () => { Chat.onParty(); if (WorldView.isMounted()) WorldView.refreshParty(); if (Screens.current === 'social' && Screens.socialTab === 'party') Screens.social('party'); });
    World.on('invite', (inv) => this.showInvite(inv.kind, inv.from, inv.record));
    // vitória num duelo (de qualquer jogador): vai para o chat
    World.on('news', () => { if (WorldView.isMounted()) WorldView.refreshChat(); });
    World.on('trade', (m) => this.tradeUpdate(m));
    World.on('tradeDone', (m) => {
      this.closeTrade();
      if (m.state) Game.s = m.state;
      UI.toast('Troca concluída!', 'ok');
      Sound.play('coin');
      Game.notes(m.notes);
      Screens.topbar();
    });
    World.on('duel', (m) => this.playDuel(m));
    World.on('friend', (m) => {
      UI.toast(m.kind === 'request' ? m.name + ' quer ser seu amigo. Veja em Social.' : m.name + ' aceitou sua amizade!', 'ok', 4000);
      Sound.play('notify');
      Game.refreshBadges();
    });
    // uma oferta sua foi aceita no Mercado de Jogadores: o progresso mudou no servidor
    World.on('market', (m) => {
      UI.toast(m.text, 'ok', 4500);
      Sound.play('coin');
      Game.refreshState().then(() => { if (Screens.current === 'market') Screens.market(Screens._marketTab); }).catch(() => {});
    });
    World.on('mail', (m) => {
      Game.badges.mail = m.unread;
      UI.toast('Nova carta: ' + m.subject, 'ok', 4000);
      Sound.play('notify');
      Screens.topbar();
    });
    World.on('pvpDefense', (m) => UI.toast(m.attacker + ' enfrentou sua defesa no Coliseu e ' + (m.won ? 'perdeu' : 'venceu') + ' (' + (m.delta >= 0 ? '+' : '') + m.delta + ' pontos).', m.won ? 'ok' : 'warn', 5000));
  },

  // placar dos duelos contra um jogador ({ w, l, d })
  recordText(r) {
    if (!r || !(r.w || r.l || r.d)) return 'vocês ainda não duelaram';
    const n = (v, one, many) => v + ' ' + (v === 1 ? one : many);
    return n(r.w, 'vitória', 'vitórias') + ' e ' + n(r.l, 'derrota', 'derrotas') + (r.d ? ' (' + n(r.d, 'empate', 'empates') + ')' : '');
  },
  DUEL_RULES: 'Duelo: sem XP, sem prêmio e sem mexer na vida dos monstros. A vitória aparece no chat de todos e entra no placar entre vocês.',

  // ---------------- convites (grupo, troca, duelo) ----------------
  showInvite(kind, from, record) {
    const text = kind === 'party' ? from + ' convidou você para o grupo.'
      : kind === 'trade' ? from + ' quer trocar monstros e itens com você.'
        : from + ' desafiou você para um duelo.';
    Sound.play('notify');
    Sound.vibrate(40);
    let answered = false;
    const answer = (ok) => {
      if (answered) return;
      answered = true;
      World.send({ t: kind + (ok ? '.accept' : '.decline') });
      m.close();
    };
    const m = UI.modal(el('div', null, [
      el('p', null, text),
      kind === 'duel' ? el('p', { class: 'small' }, 'Seu placar contra ' + from + ': ' + this.recordText(record) + '.') : null,
      kind === 'duel' ? el('p', { class: 'small muted' }, this.DUEL_RULES) : null,
      el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, [
        el('button', { class: 'btn', onclick: () => answer(false) }, 'Recusar'),
        el('button', { class: 'btn primary', onclick: () => answer(true) }, 'Aceitar'),
      ]),
    ]), { title: kind === 'party' ? 'Convite para grupo' : kind === 'trade' ? 'Pedido de troca' : 'Desafio de duelo', narrow: true, onClose: () => { if (!answered) { answered = true; World.send({ t: kind + '.decline' }); } } });
    // o convite expira no servidor em 90 s
    setTimeout(() => { if (!answered) { answered = true; m.close(); } }, 85000);
  },

  // ---------------- jogador tocado no mapa ----------------
  playerMenu(e) {
    const name = e.name;
    const act = (fn) => () => { m.close(); fn(); };
    const body = el('div', null, [
      el('div', { class: 'row', style: { alignItems: 'center', gap: '14px' } }, [
        Avatar.portrait(e.look, 4),
        el('div', null, [
          el('div', { class: 'tiny' }, name),
          e.title ? el('div', { class: 'small gold-text' }, e.title) : null,
          el('p', { class: 'small muted' }, e.st === 'fight' ? 'Em combate agora.' : 'Explorando o mapa.'),
        ]),
      ]),
      el('div', { class: 'menu-list', style: { marginTop: '10px' } }, [
        el('button', { class: 'btn block', onclick: act(() => this.profile(name)) }, 'Ver perfil'),
        el('button', { class: 'btn block', onclick: act(() => Chat.open('whisper', { to: name })) }, 'Sussurrar'),
        el('button', { class: 'btn block', onclick: act(() => World.send({ t: 'party.invite', name })) }, 'Convidar para o grupo'),
        el('button', { class: 'btn block', onclick: act(() => World.send({ t: 'trade.request', id: e.id })) }, 'Pedir troca'),
        el('button', { class: 'btn block', onclick: act(() => World.send({ t: 'duel.invite', id: e.id })) }, 'Desafiar para duelo'),
        el('button', { class: 'btn block', onclick: act(() => this.addFriend(name)) }, 'Adicionar amigo'),
        el('button', { class: 'btn block', onclick: act(() => World.emote('wave')) }, 'Acenar'),
        el('button', { class: 'btn block danger', onclick: act(() => this.report(name)) }, 'Denunciar'),
      ]),
      el('p', { class: 'small muted', style: { marginTop: '8px' } }, 'Troca só com quem está pertinho de você; duelo com qualquer jogador deste mapa (sem XP e sem mexer na vida dos monstros).'),
    ]);
    const m = UI.modal(body, { title: 'Jogador', narrow: true });
  },

  // o próprio personagem tocado no mapa (v0.48): o título em uso, trocar o título, o perfil como os outros veem e o visual
  selfMenu() {
    const ch = Game.character;
    if (!ch) return;
    const act = (fn) => () => { m.close(); fn(); };
    const m = UI.modal(el('div', null, [
      el('div', { class: 'row', style: { alignItems: 'center', gap: '14px' } }, [
        ch.look ? Avatar.portrait(ch.look, 4) : null,
        el('div', null, [el('div', { class: 'tiny' }, ch.name), el('div', { class: ch.title ? 'small gold-text' : 'small muted' }, ch.title || 'Sem título')]),
      ]),
      el('div', { class: 'menu-list', style: { marginTop: '10px' } }, [
        el('button', { class: 'btn block primary', onclick: act(() => Screens.titlePicker()) }, [UI.icon('star', 14), ' Trocar título']),
        el('button', { class: 'btn block', onclick: act(() => this.profile(ch.name)) }, 'Ver meu perfil'),
        el('button', { class: 'btn block', onclick: act(() => Screens.character(true)) }, 'Meu visual'),
      ]),
    ]), { title: 'Você', narrow: true });
  },

  addFriend(name) {
    return Game.act(async () => {
      const r = await Net.cmd('friend.request', { name });
      UI.toast(r.status === 'accepted' ? 'Agora vocês são amigos!' : 'Pedido de amizade enviado para ' + r.name + '.', 'ok');
      if (Screens.current === 'social') Screens.social(Screens.socialTab);
    });
  },

  // perfil público (o que qualquer jogador pode ver)
  profile(name) {
    return Game.act(async () => {
      const r = await Net.cmd('char.profile', { name });
      const p = r.profile;
      const top = el('div', { class: 'grid cols-3 mgrid compact' }, p.top.map((m) => UI.monsterCard(Object.assign({ hpFrac: 1 }, m), { hideHp: true, onclick: () => {} })));
      const actions = [];
      if (p.friend !== 'accepted') actions.push(el('button', { class: 'btn small primary', disabled: p.friend === 'pending' || null, onclick: () => { m.close(); this.addFriend(p.name); } }, p.friend === 'pending' ? 'Pedido enviado' : 'Adicionar amigo'));
      if (p.online) actions.push(el('button', { class: 'btn small', onclick: () => { m.close(); Chat.open('whisper', { to: p.name }); } }, 'Sussurrar'));
      // no mesmo mapa: dá para desafiar daqui (o servidor confere tudo de novo)
      const here = [...World.ents.values()].find((e) => e.kind === 'player' && !e.me && e.name === p.name);
      if (here) actions.push(el('button', { class: 'btn small', onclick: () => { m.close(); World.send({ t: 'duel.invite', id: here.id }); } }, 'Duelo'));
      actions.push(p.blocked
        ? el('button', { class: 'btn small', onclick: () => { m.close(); this.unblock(p.name); } }, 'Desbloquear')
        : el('button', { class: 'btn small', onclick: () => { m.close(); this.block(p.name); } }, 'Bloquear'));
      actions.push(el('button', { class: 'btn small danger', onclick: () => { m.close(); this.report(p.name); } }, 'Denunciar'));
      const body = el('div', null, [
        el('div', { class: 'row', style: { alignItems: 'center', gap: '14px' } }, [
          p.look ? Avatar.portrait(p.look, 4) : null,
          el('div', null, [
            el('div', { class: 'tiny' }, p.name),
            p.title ? el('div', { class: 'small gold-text' }, p.title) : null,
            el('div', { class: 'small ' + (p.online ? 'ok-text' : 'muted') }, p.online ? 'Online agora' : 'Offline'),
          ]),
        ]),
        el('p', { class: 'small', style: { marginTop: '8px' } }, 'Monstros: ' + p.monsters + ' · Bestiário: ' + p.dex + ' · Conquistas: ' + p.achievements
          + (p.pvp ? ' · Coliseu: ' + p.pvp.rating + ' pontos (' + p.pvp.wins + 'V/' + p.pvp.losses + 'D)' : '')),
        p.duel ? el('p', { class: 'small' }, 'Seus duelos contra ' + p.name + ': ' + this.recordText(p.duel) + '.') : null,
        p.top.length ? el('h3', null, 'Monstros mais fortes') : null,
        p.top.length ? top : null,
        el('div', { class: 'btn-row', style: { marginTop: '10px' } }, actions),
      ]);
      const m = UI.modal(body, { title: 'Perfil', narrow: true });
    });
  },
  block(name) {
    return UI.confirm('Bloquear ' + name + '? Você deixa de ver as mensagens, sussurros e convites dessa pessoa (e a amizade é desfeita).', 'Bloquear', true).then((ok) => {
      if (!ok) return;
      Game.act(async () => { await Net.cmd('block.add', { name }); UI.toast(name + ' foi bloqueado.'); if (Screens.current === 'social') Screens.social(Screens.socialTab); });
    });
  },
  unblock(name) {
    return Game.act(async () => { await Net.cmd('block.remove', { name }); UI.toast(name + ' foi desbloqueado.'); if (Screens.current === 'social') Screens.social(Screens.socialTab); });
  },
  report(name) {
    const reason = el('select', null, this.REPORT_REASONS.map(([v, label]) => el('option', { value: v }, label)));
    const note = el('textarea', { maxlength: '300', rows: '3', placeholder: 'O que aconteceu? (opcional)', class: 'textarea' });
    const body = el('div', null, [
      el('p', null, 'Denunciar ' + name + ' para a equipe de moderação. As últimas mensagens dessa pessoa no seu mapa e no Mundo vão junto, para análise.'),
      el('div', { class: 'form-grid' }, [el('span', null, 'Motivo'), reason]),
      el('div', { style: { marginTop: '8px' } }, note),
      el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, [
        el('button', { class: 'btn', onclick: () => m.close() }, 'Cancelar'),
        el('button', { class: 'btn danger', onclick: () => Game.act(async () => {
          await Net.cmd('report.player', { name, reason: reason.value, note: note.value.trim() || undefined });
          m.close();
          UI.toast('Denúncia enviada. Obrigado por ajudar!', 'ok');
        }) }, 'Denunciar'),
      ]),
    ]);
    const m = UI.modal(body, { title: 'Denunciar', narrow: true });
  },

  // ---------------- troca ----------------
  closeTrade() {
    const m = this.tradeModal;
    this.tradeModal = null;
    this.tradeBody = null;
    if (m) m.close();
  },
  tradeUpdate(msg) {
    if (!msg.trade) {
      this.closeTrade();
      if (msg.why) UI.toast(msg.why, 'warn', 3500);
      return;
    }
    if (!this.tradeModal) {
      this.tradeBody = el('div', { class: 'trade' });
      this.tradeModal = UI.modal(this.tradeBody, { title: 'Troca', closable: false });
    }
    this.renderTrade(msg.trade);
  },
  offerView(off, mine) {
    const box = el('div', { class: 'trade-offer' });
    if (off.monsters.length) box.appendChild(el('div', { class: 'grid mgrid compact' }, off.monsters.map((m) => UI.monsterCard(m, { hideHp: true, detailOpts: {} }))));
    // ouro, cristais, DNA, poções e itens em fichinhas com ícone (a taxa dos cristais vem escrita embaixo)
    const items = {};
    for (const [id, v] of Object.entries(off.items || {})) items[id] = v.qty;
    const chips = UI.rewardChips({ gold: off.gold, crystals: off.crystals, dna: off.dna, potions: off.potions, items });
    if (chips) box.appendChild(el('div', { class: 'small' }, chips));
    if (off.crystals && off.fee) box.appendChild(el('p', { class: 'tiny muted' }, 'Quem recebe os cristais paga taxa de ' + off.fee + '.'));
    if (!off.monsters.length && !chips) box.appendChild(el('p', { class: 'small muted' }, mine ? 'Você ainda não ofereceu nada.' : 'Nada oferecido ainda.'));
    return box;
  },
  renderTrade(tr) {
    const b = this.tradeBody;
    if (!b) return;
    b.innerHTML = '';
    const flag = (x) => el('span', { class: 'chip', style: { color: x.confirm ? '#6dff8b' : x.ready ? '#ffcc4d' : '#8aa3b5' } }, x.confirm ? 'CONFIRMOU' : x.ready ? 'PRONTO' : 'ESCOLHENDO');
    b.appendChild(el('div', { class: 'grid cols-2' }, [
      el('div', { class: 'panel' }, [el('div', { class: 'row' }, [el('h3', { style: { margin: 0 } }, 'Você oferece'), flag(tr.you)]), this.offerView(tr.you.offer, true)]),
      el('div', { class: 'panel' }, [el('div', { class: 'row' }, [el('h3', { style: { margin: 0 } }, tr.them.name + ' oferece'), flag(tr.them)]), this.offerView(tr.them.offer, false)]),
    ]));
    b.appendChild(el('p', { class: 'small muted' }, tr.phase === 'confirm'
      ? 'Os dois marcaram PRONTO. Confira tudo e confirme: a troca acontece quando os dois confirmarem. Qualquer mudança na oferta volta a etapa de escolha.'
      : 'Monte sua oferta e marque PRONTO. O servidor confere tudo de novo na hora da troca.'));
    const actions = [el('button', { class: 'btn danger', onclick: () => World.send({ t: 'trade.cancel' }) }, 'Cancelar')];
    if (tr.phase === 'offer') {
      actions.push(el('button', { class: 'btn', onclick: () => this.editOffer(tr) }, 'Mudar oferta'));
      actions.push(el('button', { class: 'btn primary', disabled: tr.you.ready || null, onclick: () => World.send({ t: 'trade.ready' }) }, tr.you.ready ? 'Esperando...' : 'Pronto'));
    } else {
      actions.push(el('button', { class: 'btn gold', disabled: tr.you.confirm || null, onclick: () => World.send({ t: 'trade.confirm' }) }, tr.you.confirm ? 'Esperando...' : 'Confirmar troca'));
    }
    b.appendChild(el('div', { class: 'btn-row sticky-actions' }, actions));
  },
  editOffer(tr) {
    const s = Game.s;
    const cur = tr.you.offer;
    const pick = new Set(cur.monsters.map((m) => m.id));
    const gold = el('input', { type: 'number', min: '0', max: String(s.gold), value: String(cur.gold || 0) });
    const crystals = el('input', { type: 'number', min: '0', max: String(Math.max(0, s.crystals || 0)), value: String(cur.crystals || 0) });
    const dna = el('input', { type: 'number', min: '0', max: String(s.dna || 0), value: String(cur.dna || 0) });
    const counts = { potions: Object.assign({}, cur.potions || {}), items: {} };
    for (const [id, v] of Object.entries(cur.items || {})) counts.items[id] = v.qty;
    const stepper = (kind, id, max, label) => {
      const val = el('span', { class: 'step-val' }, String(counts[kind][id] || 0));
      const set = (d) => { const n = clamp((counts[kind][id] || 0) + d, 0, max); if (n) counts[kind][id] = n; else delete counts[kind][id]; val.textContent = String(n); };
      return el('div', { class: 'step-row' }, [UI.itemIcon(kind === 'potions' ? 'p:' + id : id, 16), el('span', { class: 'step-lab' }, label + ' (tem ' + max + ')'),
        el('button', { class: 'btn small', onclick: () => set(-1) }, '-'), val, el('button', { class: 'btn small', onclick: () => set(1) }, '+')]);
    };
    const all = Object.values(s.monsters);
    const grid = el('div', { class: 'grid mgrid compact' });
    // trava das trocas (v0.46): acima do limite fica apagado e o toque explica (o servidor confere dos dois lados)
    const lvMax = tradeLevelMax(s);
    const renderGrid = () => {
      grid.innerHTML = '';
      for (const m of all) {
        const high = m.level > lvMax;
        // (v0.47.1) os monstros da conta de teste da administração não se trocam (o servidor também recusa); (v0.51) nem
        // os presentes da equipe, presos à conta
        const off = high || !!m.admin || !!m.gift;
        grid.appendChild(UI.monsterCard(m, { selected: pick.has(m.id), ignoreKo: true, locked: off, extra: m.admin ? el('div', { class: 'tiny danger-text' }, 'Conta de teste') : m.gift ? el('div', { class: 'tiny danger-text' }, 'Presente da equipe') : high ? el('div', { class: 'tiny danger-text' }, 'Acima do nível ' + lvMax) : null,
          onclick: () => {
            if (m.admin) { UI.toast(m.name + ' é da conta de teste da administração: não pode ser trocado.', 'warn', 4000); return; }
            if (m.gift) { UI.toast(m.name + ' foi um presente da equipe e é preso à conta: não pode ser trocado.', 'warn', 4000); return; }
            if (high) { UI.toast(UI.tradeRule(s), 'warn', 5000); return; }
            if (pick.has(m.id)) pick.delete(m.id); else if (pick.size < 6) pick.add(m.id);
            renderGrid();
          } }));
      }
    };
    renderGrid();
    const pots = POTION_IDS.filter((id) => s.potions[id] > 0 && !POTIONS[id].bound).map((id) => stepper('potions', id, s.potions[id], POTIONS[id].name));
    // os presos à conta (o Barco de Madeira e a receita da missão) não se trocam: nem aparecem (o servidor confere)
    const items = Object.entries(s.items || {}).filter(([id]) => ITEMS[id] && !ITEMS[id].bound).map(([id, n]) => stepper('items', id, n, ITEMS[id].name));
    const body = el('div', null, [
      el('h3', null, 'Monstros (toque para escolher, até 6)'), UI.tradeLimit(s), grid,
      el('div', { class: 'form-grid', style: { marginTop: '10px' } }, [
        el('span', null, 'Ouro (tem ' + fmtInt(s.gold) + ')'), gold,
        el('span', null, 'Cristais (tem ' + fmtInt(Math.max(0, s.crystals || 0)) + ')'), crystals,
        el('span', null, 'DNA (tem ' + fmtInt(s.dna || 0) + ')'), dna,
      ]),
      el('p', { class: 'small muted' }, 'Quem recebe cristais paga a taxa do mercado (' + Math.round(MARKET_FEE * 100) + '%).'),
      pots.length ? el('h3', { style: { marginTop: '10px' } }, 'Poções') : null, ...pots,
      items.length ? el('h3', { style: { marginTop: '10px' } }, 'Itens') : null, ...items,
      el('div', { class: 'btn-row sticky-actions' }, [
        el('button', { class: 'btn', onclick: () => m.close() }, 'Voltar'),
        el('button', { class: 'btn primary', onclick: () => {
          World.send({ t: 'trade.offer', monsters: [...pick], gold: clamp(parseInt(gold.value, 10) || 0, 0, s.gold),
            crystals: clamp(parseInt(crystals.value, 10) || 0, 0, Math.max(0, s.crystals || 0)), dna: clamp(parseInt(dna.value, 10) || 0, 0, s.dna || 0),
            potions: counts.potions, items: counts.items });
          m.close();
        } }, 'Oferecer'),
      ]),
    ]);
    const m = UI.modal(body, { title: 'Sua oferta' });
  },

  // ---------------- duelo amistoso ----------------
  playDuel(msg) {
    const me = Game.character || { name: 'Você', look: null };
    const side = msg.side;
    const names = side === 0 ? [me.name, msg.opponent.name] : [msg.opponent.name, me.name];
    UI.closeAllModals();
    const battle = new Battle(JSON.parse(JSON.stringify(msg.battle.setup)));
    Screens.current = 'battle';
    BattleView.start(battle, {
      title: 'Duelo amistoso · ' + names[0] + ' x ' + names[1], locked: true,   // contra jogador: sem pular nem acelerar (v0.45)
      rightLabel: () => 'DUELO AMISTOSO',
      side, sideNames: names,
      playerLook: side === 0 ? me.look : msg.opponent.look,
      enemyLook: side === 0 ? msg.opponent.look : me.look,
      onEnd: (b) => {
        Game.verifyReplay(b, msg.result);
        const won = msg.result.winner === side;
        const m = UI.modal(el('div', null, [
          el('p', null, won ? 'Você venceu o duelo contra ' + msg.opponent.name + '!' : msg.opponent.name + ' venceu o duelo.'),
          msg.record ? el('p', { class: 'small' }, 'Placar contra ' + msg.opponent.name + ': ' + this.recordText(msg.record) + '.') : null,
          el('p', { class: 'small muted' }, (won ? 'Sua vitória aparece no chat de todos. ' : '') + 'Duelo: sem XP, sem prêmio e sem mudar a vida dos monstros.'),
          el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } }, [BattleView.statsButton(b, side), el('button', { class: 'btn primary', onclick: () => { m.close(); Screens.world(); } }, 'Voltar ao mundo')]),
        ]), { title: won ? 'Vitória!' : 'Derrota', narrow: true, closable: false });
      },
    });
  },
};

// =============================================================
// Tela "Social": amigos, grupo e correio
// =============================================================
Object.assign(Screens, {
  playerMenu(e) { Social.playerMenu(e); },
  selfMenu() { Social.selfMenu(); },

  // ---------------- título (v0.48, pedido do dono do jogo: "facilitar o acesso ao menu de troca de títulos") ----------------
  // todos os títulos que o jogador tem, em botões grandes, com o de agora marcado: tocar já usa (o servidor confere em
  // char.title). Abre pelo cartão do topo do Menu, do Social e das Conquistas (Screens.meCard) e tocando no próprio
  // personagem no mapa (Screens.selfMenu)
  titlePicker() {
    if (!Game.character) return;
    const titles = ((Game.s && Game.s.titles) || []).slice().reverse();   // os mais novos primeiro
    const cur = Game.character.title || null;
    let m = null;
    const use = (t) => Game.act(async () => {
      const res = await Game.cmd('char.title', { title: t });
      Game.character = res.character;
      if (m) m.close();
      UI.toast(t ? 'Título: ' + t : 'Sem título.', 'ok');
      Screens.titleChanged();
    });
    const opt = (t) => el('button', { class: 'title-opt' + (t === cur ? ' on' : ''), type: 'button', 'aria-pressed': String(t === cur), onclick: () => (t === cur ? m.close() : use(t)) }, [
      el('span', { class: 'to-name' }, t || 'Sem título'),
      t === cur ? el('span', { class: 'to-cur' }, 'em uso') : null,
    ]);
    const ch = Game.character;
    m = UI.modal(el('div', { class: 'title-picker' }, [
      el('div', { class: 'title-preview' }, [ch.look ? Avatar.portrait(ch.look, 2) : null, el('div', { class: 'me-info' }, [el('b', null, ch.name), el('span', { class: cur ? 'gold-text small' : 'muted small' }, cur || 'Sem título')])]),
      titles.length ? el('div', { class: 'title-list' }, [opt(null)].concat(titles.map(opt)))
        : UI.emptyState('star', 'Você ainda não tem títulos. Eles vêm das conquistas, das missões, dos chefes e das temporadas do Coliseu.'),
      el('p', { class: 'small muted' }, 'O título aparece embaixo do seu nome no perfil e para quem toca em você no mapa.'),
    ]), { title: 'Título', narrow: true });
  },
  // depois de trocar: redesenha a tela que mostra o título
  titleChanged() {
    if (Screens.current === 'more') Screens.more();
    else if (Screens.current === 'social') Screens.social(Screens.socialTab);
    else if (Screens.current === 'ach') Screens.achievements();
  },
  // o seu personagem com o título e o botão de trocar (no topo do Menu e do Social)
  meCard() {
    const ch = Game.character;
    if (!ch) return null;
    return el('div', { class: 'me-card' }, [
      ch.look ? Avatar.portrait(ch.look, 2) : null,
      el('div', { class: 'me-info' }, [el('b', null, ch.name), el('span', { class: ch.title ? 'gold-text small' : 'muted small' }, ch.title || 'Sem título')]),
      el('button', { class: 'btn small', type: 'button', onclick: () => Screens.titlePicker() }, [UI.icon('star', 14), ' Trocar título']),
    ]);
  },
  socialTab: 'friends',
  social(tab) {
    if (!Game.s) return Game.continueGame();
    Tips.maybe('grupo');
    tab = tab || Screens.socialTab || 'friends';
    Screens.socialTab = tab;
    Screens.current = 'social';
    Screens.topbar();
    const body = el('div', null, el('p', { class: 'muted' }, 'Carregando...'));
    UI.setScreen(el('div', null, [
      UI.screenHead('Social'),
      Screens.meCard(),
      // (v0.50) o chat também daqui: mapa, Mundo, grupo e sussurros, com o número das mensagens novas
      el('button', { class: 'btn block chat-open-btn', onclick: () => Chat.open() }, [UI.icon('chat', 14), ' Abrir o chat',
        (() => { const b = Chat.badge(); return b.hot ? el('span', { class: 'badge' }, String(b.hot)) : null; })()]),
      Screens.subTabs([['friends', 'Amigos', 'social', Game.badges.friends || null], ['map', 'Neste mapa', 'map'], ['party', 'Grupo', 'team'], ['mail', 'Correio', 'gift', Game.badges.mail || null]], tab, (t) => Screens.social(t)),
      body,
      el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]),
    ]));
    const fill = (nodes) => { if (Screens.current !== 'social' || Screens.socialTab !== tab) return; body.innerHTML = ''; for (const n of [].concat(nodes)) if (n) body.appendChild(n); };
    if (tab === 'party') fill(Screens.partyView());
    else if (tab === 'map') fill(Screens.mapPlayersView());
    else if (tab === 'mail') Game.load(async () => fill(await Screens.mailView()));
    else Game.load(async () => fill(await Screens.friendsView()));
  },

  // quem está no mesmo mapa (também fora da tela): duelo, perfil e sussurro sem precisar achar a pessoa no mapa
  mapPlayersView() {
    const list = [...World.ents.values()].filter((e) => e.kind === 'player' && !e.me).sort((a, b) => a.name.localeCompare(b.name));
    return el('div', { class: 'panel' }, [
      el('h2', null, (World.map ? World.map.name : 'Neste mapa') + ' (' + list.length + (list.length === 1 ? ' jogador)' : ' jogadores)')),
      el('p', { class: 'small muted' }, 'Desafie qualquer jogador deste mapa para um duelo, mesmo longe. ' + Social.DUEL_RULES),
    ].concat(list.length ? list.map((e) => el('div', { class: 'friend-row' }, [
      e.look ? Avatar.portrait(e.look, 2) : null,
      el('div', { class: 'fr-info' }, [el('b', null, e.name), e.title ? el('span', { class: 'gold-text small' }, e.title) : null,
        el('span', { class: 'small muted' }, e.st === 'fight' ? 'Em combate agora' : 'Explorando o mapa')]),
      el('button', { class: 'btn small', onclick: () => Social.profile(e.name) }, 'Perfil'),
      el('button', { class: 'btn small', onclick: () => Chat.open('whisper', { to: e.name }) }, 'Sussurrar'),
      el('button', { class: 'btn small primary', onclick: () => World.send({ t: 'duel.invite', id: e.id }) }, 'Duelo'),
    ])) : [el('p', { class: 'muted' }, 'Ninguém mais neste mapa agora.')]));
  },

  async friendsView() {
    const [r, bl] = await Promise.all([Net.cmd('friend.list'), Net.cmd('block.list')]);
    if (Game.badges.friends !== r.incoming.length) { Game.badges.friends = r.incoming.length; Screens.topbar(); }
    const out = [];
    const name = el('input', { type: 'text', maxlength: '16', placeholder: 'Nome do personagem', autocomplete: 'off', spellcheck: 'false' });
    out.push(el('div', { class: 'panel' }, [
      el('h2', null, 'Adicionar amigo'),
      el('div', { class: 'row' }, [name, el('button', { class: 'btn primary', onclick: () => { if (name.value.trim()) Social.addFriend(name.value.trim()); } }, 'Pedir amizade')]),
    ]));
    if (r.incoming.length) {
      out.push(el('div', { class: 'panel' }, [el('h2', null, 'Pedidos recebidos (' + r.incoming.length + ')')].concat(r.incoming.map((f) => el('div', { class: 'friend-row' }, [
        Avatar.portrait(f.look, 2), el('div', { class: 'fr-info' }, [el('b', null, f.name), f.title ? el('span', { class: 'gold-text small' }, f.title) : null]),
        el('button', { class: 'btn small primary', onclick: () => Game.act(async () => { await Net.cmd('friend.accept', { name: f.name }); UI.toast('Agora vocês são amigos!', 'ok'); Screens.social('friends'); }) }, 'Aceitar'),
        el('button', { class: 'btn small', onclick: () => Game.act(async () => { await Net.cmd('friend.remove', { name: f.name }); Screens.social('friends'); }) }, 'Recusar'),
      ])))));
    }
    const friends = r.friends.slice().sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name));
    out.push(el('div', { class: 'panel' }, [el('h2', null, 'Amigos (' + friends.length + ')')].concat(friends.length ? friends.map((f) => el('div', { class: 'friend-row' }, [
      Avatar.portrait(f.look, 2),
      el('div', { class: 'fr-info' }, [el('b', null, f.name), f.title ? el('span', { class: 'gold-text small' }, f.title) : null,
        el('span', { class: 'small ' + (f.online ? 'ok-text' : 'muted') }, f.online ? 'Online · ' + (f.map || '') : 'Offline')]),
      el('button', { class: 'btn small', onclick: () => Social.profile(f.name) }, 'Perfil'),
      f.online ? el('button', { class: 'btn small', onclick: () => Chat.open('whisper', { to: f.name }) }, 'Sussurrar') : null,
      f.online ? el('button', { class: 'btn small', onclick: () => { World.send({ t: 'party.invite', name: f.name }); } }, 'Grupo') : null,
      el('button', { class: 'btn small danger', onclick: async () => {
        if (!(await UI.confirm('Desfazer a amizade com ' + f.name + '?', 'Desfazer', true))) return;
        Game.act(async () => { await Net.cmd('friend.remove', { name: f.name }); Screens.social('friends'); });
      } }, 'X'),
    ])) : [el('p', { class: 'muted' }, 'Nenhum amigo ainda. Toque em outro jogador no mapa ou digite o nome dele acima.')])));
    if (r.outgoing.length) {
      out.push(el('div', { class: 'panel' }, [el('h2', null, 'Pedidos enviados')].concat(r.outgoing.map((f) => el('div', { class: 'friend-row' }, [
        el('div', { class: 'fr-info' }, [el('b', null, f.name), el('span', { class: 'small muted' }, 'Esperando resposta')]),
        el('button', { class: 'btn small', onclick: () => Game.act(async () => { await Net.cmd('friend.remove', { name: f.name }); Screens.social('friends'); }) }, 'Cancelar'),
      ])))));
    }
    if (bl.blocked.length) {
      out.push(el('div', { class: 'panel' }, [el('h2', null, 'Bloqueados')].concat(bl.blocked.map((b) => el('div', { class: 'friend-row' }, [
        el('div', { class: 'fr-info' }, el('b', null, b.name)),
        el('button', { class: 'btn small', onclick: () => Social.unblock(b.name) }, 'Desbloquear'),
      ])))));
    }
    return out;
  },

  partyView() {
    const p = World.party;
    const me = Game.character ? Game.character.name : '';
    const name = el('input', { type: 'text', maxlength: '16', placeholder: 'Nome do jogador (online)', autocomplete: 'off', spellcheck: 'false' });
    const invite = el('div', { class: 'row' }, [name, el('button', { class: 'btn primary', onclick: () => { if (name.value.trim()) { World.send({ t: 'party.invite', name: name.value.trim() }); name.value = ''; } } }, 'Convidar')]);
    if (!p) {
      return el('div', { class: 'panel' }, [
        el('h2', null, 'Grupo'),
        el('p', null, 'Você não está em um grupo. Convide até 3 jogadores online: vocês conversam no chat do grupo (/g mensagem) e se encontram para enfrentar Bosses Regionais juntos.'),
        invite,
      ]);
    }
    const leader = p.members.find((m) => m.leader);
    const iAmLeader = leader && leader.name === me;
    return el('div', { class: 'panel' }, [
      el('h2', null, 'Grupo (' + p.members.length + '/4)'),
      ...p.members.map((m) => el('div', { class: 'friend-row' }, [
        el('div', { class: 'fr-info' }, [el('b', null, (m.leader ? '★ ' : '') + m.name + (m.name === me ? ' (você)' : '')),
          el('span', { class: 'small ' + (m.map ? 'muted' : 'danger-text') }, m.map ? m.map + ' · canal ' + m.channel : 'fora do jogo')]),
        iAmLeader && m.name !== me ? el('button', { class: 'btn small danger', onclick: () => World.send({ t: 'party.kick', name: m.name }) }, 'Remover') : null,
      ])),
      p.members.length < 4 ? invite : null,
      el('p', { class: 'small muted', style: { marginTop: '8px' } }, 'Chat do grupo: escreva /g e a mensagem no chat do mapa.'),
      el('div', { class: 'btn-row' }, [el('button', { class: 'btn danger', onclick: () => World.send({ t: 'party.leave' }) }, 'Sair do grupo')]),
    ]);
  },

  async mailView() {
    const r = await Net.cmd('mail.list');
    Game.badges.mail = r.unread;
    Screens.topbar();
    if (!r.mail.length) return el('div', { class: 'panel' }, el('p', { class: 'muted' }, 'Sua caixa de correio está vazia. Prêmios de temporada, presentes e avisos chegam por aqui.'));
    return el('div', { class: 'panel' }, [el('h2', null, 'Correio')].concat(r.mail.map((m) => el('button', { class: 'mail-row' + (m.read ? '' : ' unread'), onclick: () => Screens.letter(m) }, [
      el('span', { class: 'mail-dot' }),
      el('span', { class: 'mail-main' }, [el('b', null, m.subject), el('span', { class: 'small muted' }, m.sender + ' · ' + fmtDateShort(m.created))]),
      m.attach && !m.claimed ? el('span', { class: 'chip gold-text' }, 'ANEXO') : null,
    ]))));
  },
  letter(mail) {
    if (!mail.read) Net.cmd('mail.read', { id: mail.id }).then((r) => { Game.badges.mail = r.unread; Screens.topbar(); }).catch(() => {});
    const att = mail.attach;
    const attChips = att ? UI.rewardChips(att, 32) : null;
    const body = el('div', null, [
      el('p', { class: 'small muted' }, 'De: ' + mail.sender + ' · ' + fmtDateShort(mail.created)),
      el('p', { class: 'letter-body' }, mail.body || ''),
      att ? el('div', { class: 'panel', style: { background: '#16263a' } }, [el('h3', null, 'Anexos'), attChips || el('p', { class: 'small' }, rewardText(att)), mail.claimed ? el('p', { class: 'small ok-text' }, 'Você já pegou os anexos.') : null]) : null,
      el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, [
        att && !mail.claimed ? el('button', { class: 'btn gold', onclick: () => Game.act(async () => {
          const r = await Game.cmd('mail.claim', { id: mail.id });
          Game.badges.mail = r.unread;
          UI.toast('Recebido: ' + r.got.join(', '), 'ok', 4000);
          Sound.play('coin');
          Game.notes(r.notes);
          m.close();
          Screens.social('mail');
        }) }, 'Pegar anexos') : null,
        !att || mail.claimed ? el('button', { class: 'btn danger', onclick: () => Game.act(async () => {
          const r = await Net.cmd('mail.delete', { id: mail.id });
          Game.badges.mail = r.unread;
          m.close();
          Screens.social('mail');
        }) }, 'Apagar') : null,
        el('button', { class: 'btn', onclick: () => m.close() }, 'Fechar'),
      ]),
    ]);
    const m = UI.modal(body, { title: mail.subject, narrow: true });
  },
});

// data curta (dd/mm hh:mm) no fuso do aparelho
function fmtDateShort(t) {
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, '0');
  return p(d.getDate()) + '/' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
