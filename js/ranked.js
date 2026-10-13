'use strict';
// =============================================================
// Ranqueado (v0.50, pedido do dono do jogo): a tela. Quem decide tudo é o servidor (server/ranked.js): aqui o
// jogador entra na fila, escolhe os 6 e os 3, troca quem caiu e assiste às rodadas. As mensagens do mundo
// { t: 'ranked', ev } (found, update, round, end, cancel, sync) chegam em Ranked.onPush; enquanto uma rodada passa na
// tela, as próximas esperam (Ranked.waiting) e entram quando ela acaba.
// Nomes de jogadores vão para a tela só como texto (el()).
// =============================================================

const Ranked = {
  RULES: 'Partidas ao vivo contra outro domador de ranque parecido. 1) Cada um escolhe 6 monstros, às cegas: todos lutam no nível 100 '
    + '(os atributos do 100, com a mesma perfeição, as mesmas habilidades, estrelas, reforços de DNA e traços). 2) Os 6 dos dois aparecem e cada um '
    + 'escolhe os 3 que começam. 3) Quem perde a rodada perde os 3 que lutaram e coloca os que sobraram; quem vence segue com a vida que sobrou e, se '
    + 'perdeu algum, pode pôr um do banco no lugar de cada um que caiu (ou não). Acaba quando um lado fica sem monstros. Não gasta energia e não '
    + 'mexe nos seus monstros (sem XP e sem perder vida). Desistir ou sair do jogo por mais de um minuto conta como derrota.',
  POINTS: 'Ranques: Bronze, Prata, Ouro, Platina, Diamante e Guardião, cada um com as divisões III, II e I (100 PdL cada); depois o Mestre, '
    + 'que acumula PdL, e a Besta (o Mestre com 500 PdL ou mais). Cada temporada começa com 5 partidas de colocação. Depois, cada vitória dá e '
    + 'cada derrota tira de 5 a 40 Pontos de Liga (PdL): mais contra quem é mais forte, menos contra quem é mais fraco, e mais se o seu ranque '
    + 'está abaixo da sua força de verdade. Subiu de ranque? Nas 3 partidas seguintes você não cai dele.',
  info: null,          // o último ranked.info
  m: null,             // a partida de agora (como o servidor manda para mim)
  q: null,             // a fila de agora
  skew: 0,             // relógio do servidor - relógio do aparelho
  waiting: [],         // mensagens que chegaram com uma rodada na tela
  playing: false,
  picks: {},           // escolha em andamento: { key: 'pick6:<id>' etc., ids: [] }
  result: null,        // o fim da partida (tela de resultado)
  banner: null,        // "Rodada N" antes da luta
  box: null,
  sort: 'team',

  bind() {
    World.on('ranked', (msg) => this.onPush(msg));
    setInterval(() => this.clock(), 500);
  },
  now() { return Date.now() + this.skew; },
  setView(m) { if (m && m.now) this.skew = m.now - Date.now(); this.m = m || null; },
  // ---------------- mensagens do servidor ----------------
  onPush(msg) {
    if (msg.ev === 'cancel') { this.m = null; this.waiting = []; this.playing = false; UI.toast(msg.text, 'warn', 6000); if (Screens.current === 'ranked') this.render(); return; }
    if (this.isPlaying()) { this.waiting.push(msg); return; }
    this.handle(msg);
  },
  // uma rodada passando na tela agora (se o jogador saiu dela pela barra de baixo, não está mais: o resto segue)
  isPlaying() {
    if (this.playing && !this.banner && (Screens.current !== 'battle' || BattleView.battle !== this.battle)) { this.playing = false; this.flush(); }
    return this.playing;
  },
  handle(msg) {
    if (msg.ev === 'found') {
      this.q = null; this.picks = {}; this.result = null;
      Sound.play('notify'); Sound.vibrate(80);
      this.setView(msg.m);
      if (Screens.current === 'battle' && !this.playing) { UI.toast('Partida ranqueada encontrada contra ' + msg.m.opp.name + '! Termine a luta e escolha os seus 6.', 'ok', 6000); return; }
      Screens.ranked();
      return;
    }
    if (msg.ev === 'round' || (msg.ev === 'sync' && msg.battle)) { this.setView(msg.m); this.playRound(msg); return; }
    if (msg.ev === 'end') { this.finish(msg); return; }
    this.setView(msg.m);
    if (Screens.current === 'ranked') this.render();
    else if (this.needsMe()) {
      if (Screens.current === 'battle') UI.toast('Ranqueado: é a sua vez de escolher!', 'warn', 4000);
      else Screens.ranked();
    }
  },
  needsMe() { const m = this.m; return !!m && ((m.phase === 'pick6' && !m.me.locked6) || (m.phase === 'pick3' && !m.me.locked3) || !!m.swap); },
  flush() { while (!this.playing && this.waiting.length) this.handle(this.waiting.shift()); },
  // uma rodada: o aviso "Rodada N" e a luta inteira, sem pular nem acelerar (contra jogador, v0.45)
  playRound(msg) {
    const m = msg.m;
    this.playing = true;
    this.banner = { n: msg.n };
    UI.closeAllModals();
    Screens.ranked();
    setTimeout(() => {
      this.banner = null;
      const me = m.me, opp = m.opp, side = msg.side;
      const look = Game.character ? Game.character.look : null;
      const names = side === 0 ? [me.name, opp.name] : [opp.name, me.name];
      const battle = new Battle(JSON.parse(JSON.stringify(msg.battle.setup)));
      this.battle = battle;
      Screens.current = 'battle';
      BattleView.start(battle, {
        title: 'Ranqueado · Rodada ' + msg.n + ' · ' + names[0] + ' x ' + names[1], area: 'vila', locked: true,
        rightLabel: () => 'RODADA ' + msg.n, side, sideNames: names,
        playerLook: side === 0 ? look : opp.look, enemyLook: side === 0 ? opp.look : look,
        onEnd: (b) => {
          Game.verifyReplay(b, msg.result);
          const won = msg.result.winner === side;
          Sound.play(won ? 'win' : 'lose');
          UI.toast(won ? 'Você venceu a rodada ' + msg.n + '!' : opp.name + ' venceu a rodada ' + msg.n + '.', won ? 'ok' : 'warn', 3500);
          this.playing = false;
          this.battle = null;
          Screens.ranked();
          this.flush();
        },
      });
    }, 1600);
  },
  finish(msg) {
    this.m = null;
    this.waiting = [];
    this.result = Object.assign({ view: msg.m }, msg.result || {});
    if (msg.result && msg.result.state) { Game.s = msg.result.state; Screens.topbar(); }
    Sound.play(msg.result && msg.result.won ? 'level' : 'lose');
    Screens.ranked();
    if (msg.result) Game.notes(msg.result.notes);
  },

  // ---------------- relógios (a cada meio segundo) ----------------
  clock() {
    if (Screens.current !== 'ranked' || !this.box) return;
    for (const e of this.box.querySelectorAll('[data-end]')) {
      const s = Math.max(0, Math.ceil((Number(e.dataset.end) - this.now()) / 1000));
      e.textContent = s + ' s';
      e.classList.toggle('urgent', s <= 10);
    }
    for (const e of this.box.querySelectorAll('[data-since]')) {
      const s = Math.max(0, Math.floor((this.now() - Number(e.dataset.since)) / 1000));
      e.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }
    // o botão do Gladiador aparece quando a espera acaba (só a caixa da fila é refeita)
    const q = this.q;
    if (q && this.queueBox && this.queueBox.isConnected && !this.queueBox.querySelector('.rk-bot') && this.now() >= q.botAt) this.fillQueue();
  },

  // ---------------- peças da tela ----------------
  emblemOf(rank) { return rank && rank.bot ? 'gladiador' : rank && rank.placed ? rank.tier : 'colocacao'; },
  rankLine(rank) {
    if (!rank) return '';
    if (rank.bot) return 'Gladiador da Arena';
    if (!rank.placed) return 'Em colocação (' + (rank.games || 0) + ' de ' + (rank.of || 5) + ')';
    return rank.label + (rank.div || rank.idx >= 6 ? ' · ' + rank.pdl + ' PdL' : '');
  },
  // o emblema com o nome do ranque embaixo
  badge(rank, px) {
    return el('div', { class: 'rk-badge' }, [RankArt.emblem(this.emblemOf(rank), px || 64), el('span', { class: 'rk-badge-label', style: { color: RankArt.color(this.emblemOf(rank)) } }, rank && rank.placed ? rank.label : rank && rank.bot ? 'Gladiador' : 'Colocação')]);
  },
  // a barra dos PdL até a próxima divisão (ou até a Besta)
  pdlBar(rank) {
    if (!rank || !rank.placed) {
      const n = rank ? rank.games || 0 : 0, of = rank ? rank.of || 5 : 5;
      return el('div', { class: 'rk-place' }, [el('span', { class: 'small' }, 'Partidas de colocação: ' + n + ' de ' + of),
        el('div', { class: 'rk-dots' }, Array.from({ length: of }, (_, i) => el('i', { class: i < n ? 'on' : '' })))]);
    }
    if (!rank.next) return el('div', { class: 'small gold-text' }, rank.pdl + ' PdL de Mestre · o topo do Ranqueado');
    const pct = Math.round((rank.of - rank.need) / rank.of * 100);
    return el('div', { class: 'rk-bar-box' }, [
      el('div', { class: 'rk-bar' }, [el('i', { style: { width: pct + '%', background: RankArt.color(rank.tier) } }), el('span', null, (rank.of - rank.need) + ' / ' + rank.of + ' PdL')]),
      el('span', { class: 'tiny muted' }, 'Faltam ' + rank.need + ' PdL para ' + rank.next + (rank.protect ? ' · proteção: mais ' + rank.protect + (rank.protect > 1 ? ' partidas' : ' partida') + ' sem cair de ranque' : '')),
    ]);
  },
  // um monstro meu como ele luta aqui (nível 100, vida cheia)
  at100: (m) => Object.assign(JSON.parse(JSON.stringify(m)), { level: 100, xp: 0, hpFrac: 1, ko: false }),
  eligible() { return Object.values(Game.s.monsters).filter((m) => !m.admin); },
  sorted(list) {
    const team = Game.s.team;
    const pf = (m) => (m.baseStats ? monsterPerfection(m).pct : 0);
    const by = this.sort === 'pf' ? (a, b) => pf(b) - pf(a) : this.sort === 'race' ? (a, b) => a.family.localeCompare(b.family) || pf(b) - pf(a)
      : (a, b) => (team.includes(a.id) ? team.indexOf(a.id) : 99) - (team.includes(b.id) ? team.indexOf(b.id) : 99) || pf(b) - pf(a);
    return list.slice().sort(by);
  },
  // o cartão de um monstro do oponente: com o elemento, a raça e a função à vista (a escolha dos 3 é por eles)
  oppCard(x) {
    return UI.monsterCard(x, { hideHp: true, hidePf: true, onclick: () => this.oppDetail(x),
      extra: el('div', { class: 'rk-card-tags' }, [UI.elementBadge(x.element), el('span', { class: 'tiny muted' }, FAMILIES[x.family].name), UI.roleBadge(x)]) });
  },
  // ficha de um monstro do oponente: a build (os atributos de nascença só aparecem na luta)
  oppDetail(mon) { UI.monsterDetail(mon, { hidePf: true, pfText: 'A perfeição dos monstros do oponente só aparece na luta.', noStats: 'Os atributos dos monstros do oponente só aparecem na luta.' }); },
  pickGrid(list, key, max, mk) {
    const sel = this.picks[key] || (this.picks[key] = []);
    const grid = el('div', { class: 'grid mgrid compact rk-pick' });
    for (const m of list) {
      const i = sel.indexOf(m.id);
      grid.appendChild(UI.monsterCard(mk ? mk(m) : m, {
        hideHp: true, selected: i >= 0,
        extra: el('div', { class: 'rk-card-foot' }, [i >= 0 ? el('span', { class: 'rk-order' }, String(i + 1)) : null,
          el('button', { class: 'btn tiny', type: 'button', onclick: (e) => { e.stopPropagation(); UI.monsterDetail(mk ? mk(m) : m, {}); } }, 'Ficha')]),
        onclick: () => {
          const k = sel.indexOf(m.id);
          if (k >= 0) sel.splice(k, 1);
          else if (sel.length < max) sel.push(m.id);
          else { UI.toast('Já são ' + max + '. Toque num escolhido para tirar.', 'warn'); return; }
          Sound.play('ui');
          this.render();
        },
      }));
    }
    return grid;
  },
  vs(m) {
    const side = (P, mine) => el('div', { class: 'rk-vs-side' + (mine ? ' me' : '') }, [
      P.look ? Avatar.portrait(P.look, 2) : null,
      el('div', { class: 'rk-vs-txt' }, [el('b', null, P.name), P.title ? el('span', { class: 'tiny gold-text' }, P.title) : null, el('span', { class: 'tiny', style: { color: RankArt.color(this.emblemOf(P.rank)) } }, this.rankLine(P.rank)),
        P.away ? el('span', { class: 'tiny danger-text' }, 'fora do jogo') : null]),
      RankArt.emblem(this.emblemOf(P.rank), 32),
    ]);
    return el('div', { class: 'panel rk-vs' }, [side(m.me, true), el('div', { class: 'rk-vs-mid' }, 'VS'), side(m.opp, false)]);
  },
  phaseLine(m) {
    const T = { pick6: 'Escolha dos 6', pick3: 'Escolha dos 3', fight: 'Rodada ' + m.round, swap: 'Troca', over: 'Fim' };
    return el('div', { class: 'rk-phase' }, [el('b', null, T[m.phase] || ''), m.phase !== 'fight' ? el('span', { class: 'rk-clock', 'data-end': String(m.endsAt) }, '') : null]);
  },
  // o placar: quem está de pé (com a vida), quem está no banco e quem caiu
  board(m) {
    if (!m.round) return null;
    const col = (P, mine, title) => {
      const byId = (id) => (P.six || []).find((x) => x.id === id);
      const mini = (id, kind) => {
        const mon = byId(id);
        if (!mon) return null;
        const hp = P.hp && P.hp[id] != null ? P.hp[id] : 1;
        return el('div', { class: 'rk-mini ' + kind, title: mon.name, onclick: () => (mine ? UI.monsterDetail(mon, {}) : this.oppDetail(mon)) }, [
          UI.spriteBox(mon, 1, 'sprite-box rk-mini-sprite'),
          el('span', { class: 'tiny' }, mon.name),
          kind === 'active' ? UI.hpBar(hp, false) : el('span', { class: 'tiny muted' }, kind === 'dead' ? 'caiu' : 'banco'),
        ]);
      };
      return el('div', { class: 'rk-col' }, [el('div', { class: 'tiny gold-text' }, title + ' · ' + ((P.active || []).length + (P.bench || []).length) + ' de pé'),
        el('div', { class: 'rk-minis' }, [...(P.active || []).map((id) => mini(id, 'active')), ...(P.bench || []).map((id) => mini(id, 'bench')), ...(P.dead || []).map((id) => mini(id, 'dead'))])]);
    };
    return el('div', { class: 'panel rk-board' }, [
      el('div', { class: 'rk-cols' }, [col(m.me, true, 'Você'), col(m.opp, false, m.opp.name)]),
      m.rounds.length ? el('div', { class: 'rk-rounds' }, m.rounds.map((r) => el('span', { class: 'chip ' + (r.won ? 'ok' : 'bad'), title: r.won ? 'Você venceu' : 'Você perdeu' }, 'Rodada ' + r.n + ': ' + (r.won ? 'vitória' : 'derrota')))) : null,
    ]);
  },

  // ---------------- telas ----------------
  render() {
    const box = this.box;
    if (!box || Screens.current !== 'ranked') return;
    box.innerHTML = '';
    if (this.banner) { box.appendChild(el('div', { class: 'rk-banner' }, [el('span', { class: 'tiny muted' }, 'RANQUEADO'), el('b', null, 'Rodada ' + this.banner.n)])); if (this.m) box.appendChild(this.board(this.m) || el('span')); return; }
    if (this.result) return this.renderResult(box);
    if (this.m) return this.renderMatch(box);
    this.renderLobby(box);
  },
  renderLobby(box) {
    box.appendChild(UI.screenHead('Ranqueado', { hint: this.RULES }));
    const body = el('div', null, el('p', { class: 'muted' }, 'Carregando...'));
    box.appendChild(body);
    Game.load(async () => {
      const r = await Game.cmd('ranked.info');
      if (Screens.current !== 'ranked' || this.m || this.result) return;
      const R = r.ranked;
      this.info = R;
      if (R.match) { this.setView(R.match); this.render(); return; }
      this.q = R.queue;
      if (R.queue) this.skew = R.queue.now - Date.now();
      body.innerHTML = '';
      const rk = R.rank;
      const days = Math.max(0, Math.ceil((R.season.end - Date.now()) / 86400e3));
      // o ranque de agora
      body.appendChild(el('div', { class: 'panel rk-hero rk-' + this.emblemOf(rk) }, [
        el('div', { class: 'rk-hero-art' }, RankArt.emblem(this.emblemOf(rk), 96)),
        el('div', { class: 'rk-hero-txt' }, [
          el('span', { class: 'tiny muted' }, 'TEMPORADA ' + R.season.n + ' · TERMINA EM ' + days + (days === 1 ? ' DIA' : ' DIAS')),
          el('b', { class: 'rk-hero-rank', style: { color: RankArt.color(this.emblemOf(rk)) } }, rk.placed ? rk.label : 'Em colocação'),
          this.pdlBar(rk),
          el('span', { class: 'small' }, R.wins + ' vitórias · ' + R.losses + ' derrotas' + (R.pos ? ' · ' + R.pos + 'º lugar' : '') + (R.peak && R.peak.ladder > (rk.ladder || 0) ? ' · maior: ' + R.peak.label : '')),
        ]),
      ]));
      // a fila
      this.queueBox = el('div', { class: 'panel rk-queue' });
      this.fillQueue();
      body.appendChild(this.queueBox);
      body.appendChild(this.rewardsPanel(R));
      body.appendChild(UI.howTo(this.RULES, 'Como é a partida'));
      body.appendChild(UI.howTo(this.POINTS, 'Ranques e pontos'));
      // histórico
      const hist = el('div', { class: 'panel' }, [el('div', { class: 'row panel-head' }, [el('h2', null, 'Partidas recentes'), el('button', { class: 'btn small', onclick: () => this.ranking() }, 'Ranking')])]);
      if (!R.log.length) hist.appendChild(UI.emptyState('crest', 'Nenhuma partida nesta temporada ainda.'));
      for (const l of R.log) hist.appendChild(this.logRow(l));
      body.appendChild(hist);
    });
  },
  // a caixa da fila: o botão de procurar ou a busca em andamento (com o Gladiador depois da espera)
  fillQueue() {
    const box = this.queueBox, R = this.info, q = this.q;
    if (!box || !R) return;
    box.innerHTML = '';
    box.classList.toggle('on', !!q);
    const enough = R.eligible >= R.team;
    if (!q) {
      box.appendChild(el('button', { class: 'btn primary big rk-go', disabled: !enough || null, onclick: () => this.join() }, [UI.icon('crest', 18), ' Procurar partida']));
      box.appendChild(el('p', { class: 'small ' + (enough ? 'muted' : 'danger-text') }, enough
        ? R.team + ' monstros seus, todos no nível ' + R.level + '. Não gasta energia.'
        : 'O Ranqueado pede ' + R.team + ' monstros: você tem ' + R.eligible + (R.admin ? ' (os de teste da administração não contam)' : '') + '. Docilize mais na natureza!'));
      return;
    }
    box.appendChild(el('div', { class: 'rk-searching' }, [el('span', { class: 'rk-spin', 'aria-hidden': 'true' }), el('b', null, 'Procurando adversário'), el('span', { class: 'rk-clock-up', 'data-since': String(q.since) }, '0:00')]));
    box.appendChild(el('p', { class: 'small muted' }, 'O servidor procura alguém de ranque parecido; quanto mais você espera, maior a diferença aceita. Pode andar pelo mapa enquanto isso: quando aparecer, a partida abre sozinha.'));
    const ready = this.now() >= q.botAt;
    box.appendChild(el('div', { class: 'btn-row' }, [el('button', { class: 'btn', onclick: () => this.leave() }, 'Cancelar'),
      ready ? el('button', { class: 'btn gold rk-bot', onclick: () => this.bot() }, 'Enfrentar um Gladiador da Arena') : null]));
    if (ready) box.appendChild(el('p', { class: 'tiny muted' }, 'Ninguém por perto? O Gladiador da Arena joga com 6 monstros no nível 100. Vale metade dos PdL e as vitórias contra ele não levam além do ' + R.bot.cap + '.'));
  },
  rewardsPanel(R) {
    const pw = R.perWin;
    const cur = R.rank.placed ? R.rank.idx : -1, peak = R.peak ? R.peak.idx : cur;
    const rows = R.tiers.slice().reverse().map((t, k) => {
      const i = R.tiers.length - 1 - k;
      const from = i === 0 ? 'o começo' : i < 6 ? t.name + ' III' : i === 6 ? 'depois do Guardião I' : '500 PdL no Mestre';
      const r = Object.assign({}, t.reward, t.title ? { titles: [t.title] } : null);
      return el('div', { class: 'rk-tier' + (i === cur ? ' cur' : '') + (i === peak && peak !== cur ? ' peak' : '') }, [
        RankArt.emblem(t.id, 32),
        el('div', { class: 'rk-tier-txt' }, [el('b', { style: { color: RankArt.color(t.id) } }, t.name + (t.divs ? ' (III, II, I)' : '')),
          el('span', { class: 'tiny muted' }, i === cur ? 'você está aqui' : i === peak ? 'o seu maior nesta temporada' : (i === 6 ? from : 'a partir de ' + from))]),
        UI.rewardChips(r, 16),
      ]);
    });
    return el('div', { class: 'panel rk-rewards' }, [
      el('div', { class: 'row panel-head' }, [el('h2', null, 'Recompensas'), UI.hint('O prêmio da temporada é o do maior ranque que você alcançar nela (com as 5 partidas de colocação jogadas) e chega pelo correio quando ela termina. As vitórias do dia dão ouro e pontos do Passe de Temporada.')]),
      el('div', { class: 'rk-win' }, [
        el('span', { class: 'tiny gold-text' }, 'CADA VITÓRIA'),
        el('div', { class: 'rk-win-row' }, [UI.rewardChips({ gold: pw.gold }, 16), pw.pass ? el('span', { class: 'rw-chip' }, [UI.itemIcon('pass', 16), el('span', null, '+' + pw.pass + ' pontos do passe')]) : null]),
        el('div', { class: 'rk-bar small' }, [el('i', { style: { width: Math.round(Math.min(1, pw.today / pw.daily) * 100) + '%' } }), el('span', null, 'Hoje: ' + pw.today + ' de ' + pw.daily + ' vitórias com prêmio')]),
      ]),
      el('span', { class: 'tiny gold-text' }, 'FIM DA TEMPORADA: O PRÊMIO DO SEU MAIOR RANQUE'),
      el('div', { class: 'rk-tiers' }, rows),
    ]);
  },
  logRow(l) {
    const why = l.reason === 'surrender' ? ' (desistência)' : l.reason === 'away' ? ' (saiu do jogo)' : '';
    return el('div', { class: 'friend-row rk-log' }, [
      el('div', { class: 'fr-info' }, [
        el('b', { class: l.won ? 'ok-text' : 'danger-text' }, (l.won ? 'Vitória' : 'Derrota') + ' contra ' + l.other + why),
        el('span', { class: 'small muted' }, fmtDateShort(l.at) + (l.delta ? ' · ' + (l.delta > 0 ? '+' : '') + l.delta + ' PdL' : '') + (l.bot ? ' · Gladiador' : '')),
      ]),
      el('div', { class: 'rk-log-rounds' }, l.rounds.map((r) => el('button', { class: 'btn tiny ' + (r.won ? 'ok' : 'lost'), title: 'Assistir a rodada ' + r.n + (r.won ? ' (vitória)' : ' (derrota)'), onclick: () => this.replay(r.battle) }, [UI.icon('play', 8), ' R' + r.n]))),
    ]);
  },
  renderMatch(box) {
    const m = this.m;
    box.appendChild(UI.screenHead('Partida ranqueada', { hint: this.RULES }));
    box.appendChild(this.vs(m));
    box.appendChild(this.phaseLine(m));
    const panel = el('div', { class: 'panel rk-step' });
    box.appendChild(panel);
    if (m.phase === 'pick6') {
      if (!m.me.locked6) {
        const key = 'pick6:' + m.id, sel = this.picks[key] || (this.picks[key] = []);
        panel.appendChild(el('h2', null, 'Escolha 6 monstros'));
        panel.appendChild(el('p', { class: 'small muted' }, 'Todos lutam no nível 100, com a mesma perfeição, habilidades, estrelas e reforços. ' + m.opp.name + ' só vê os seus 6 depois que os dois escolherem.'));
        const sorts = [['team', 'Equipe'], ['pf', 'Perfeição'], ['race', 'Raça']];
        panel.appendChild(el('div', { class: 'chip-row rk-sorts' }, sorts.map(([k, t]) => el('button', { class: 'btn tiny' + (this.sort === k ? ' active' : ''), onclick: () => { this.sort = k; this.render(); } }, t))));
        panel.appendChild(this.pickGrid(this.sorted(this.eligible()), key, 6, (x) => this.at100(x)));
        box.appendChild(el('div', { class: 'btn-row sticky-actions' }, [
          el('button', { class: 'btn primary', disabled: sel.length !== 6 || null, onclick: () => this.send('ranked.pick6', { monsters: sel.slice() }) }, 'Confirmar (' + sel.length + '/6)'),
        ]));
      } else {
        panel.appendChild(el('h2', null, 'Seus 6 estão escolhidos'));
        panel.appendChild(el('div', { class: 'grid mgrid compact' }, (m.me.six || []).map((x) => UI.monsterCard(x, { hideHp: true }))));
        panel.appendChild(el('p', { class: 'small muted' }, m.opp.locked6 ? m.opp.name + ' também escolheu. Revelando...' : 'Esperando ' + m.opp.name + ' escolher...'));
      }
    } else if (m.phase === 'pick3') {
      panel.appendChild(el('h2', null, 'Os 6 de ' + m.opp.name));
      panel.appendChild(el('p', { class: 'small muted' }, 'Toque para ver a build (habilidades e traços). Os atributos e a perfeição só aparecem na luta.'));
      panel.appendChild(el('div', { class: 'grid mgrid compact rk-opp' }, (m.opp.six || []).map((x) => this.oppCard(x))));
      const mine = el('div', { class: 'panel rk-step' });
      box.appendChild(mine);
      if (!m.me.locked3) {
        const key = 'pick3:' + m.id, sel = this.picks[key] || (this.picks[key] = []);
        mine.appendChild(el('h2', null, 'Seus 6: escolha 3 para começar'));
        mine.appendChild(el('p', { class: 'small muted' }, 'Os outros 3 ficam no banco: entram quando você perder uma rodada (ou no lugar de quem cair, quando você vencer).'));
        mine.appendChild(this.pickGrid(m.me.six || [], key, 3));
        box.appendChild(el('div', { class: 'btn-row sticky-actions' }, [
          el('button', { class: 'btn primary', disabled: sel.length !== Math.min(3, (m.me.six || []).length) || null, onclick: () => this.send('ranked.pick3', { monsters: sel.slice() }) }, 'Começar com esses (' + sel.length + '/3)'),
        ]));
      } else {
        mine.appendChild(el('h2', null, 'Prontos para a primeira rodada'));
        mine.appendChild(el('div', { class: 'grid mgrid compact' }, (m.me.six || []).filter((x) => (m.me.pick3 || []).includes(x.id)).map((x) => UI.monsterCard(x, { hideHp: true }))));
        mine.appendChild(el('p', { class: 'small muted' }, m.opp.locked3 ? 'A luta vai começar...' : 'Esperando ' + m.opp.name + ' escolher os 3...'));
      }
    } else if (m.phase === 'swap') {
      const last = m.rounds[m.rounds.length - 1];
      if (m.swap) {
        const key = 'swap:' + m.id + ':' + m.round, sel = this.picks[key] || (this.picks[key] = []);
        const fallen = (last ? last.lostMine : []).map((id) => (m.me.six.find((x) => x.id === id) || {}).name).filter(Boolean);
        panel.appendChild(el('h2', null, 'Você venceu a rodada ' + m.round + '!'));
        panel.appendChild(el('p', { class: 'small' }, 'Caiu: ' + fallen.join(', ') + '. Coloque até ' + m.swap.need + ' do banco no lugar ou siga só com quem ficou de pé.'));
        panel.appendChild(el('div', { class: 'tiny gold-text' }, 'OS PRÓXIMOS DE ' + m.opp.name.toUpperCase()));
        panel.appendChild(el('div', { class: 'grid mgrid compact rk-opp' }, (m.opp.active || []).map((id) => (m.opp.six || []).find((x) => x.id === id)).filter(Boolean).map((x) => this.oppCard(x))));
        panel.appendChild(el('div', { class: 'tiny gold-text', style: { marginTop: '8px' } }, 'SEU BANCO'));
        panel.appendChild(this.pickGrid((m.me.bench || []).map((id) => m.me.six.find((x) => x.id === id)).filter(Boolean), key, m.swap.need));
        box.appendChild(el('div', { class: 'btn-row sticky-actions' }, [
          el('button', { class: 'btn', onclick: () => this.send('ranked.swap', { monsters: [] }) }, 'Não trocar'),
          el('button', { class: 'btn primary', disabled: !sel.length || null, onclick: () => this.send('ranked.swap', { monsters: sel.slice() }) }, 'Trocar (' + sel.length + ')'),
        ]));
      } else {
        panel.appendChild(el('h2', null, m.opp.name + ' venceu a rodada ' + m.round));
        panel.appendChild(el('p', { class: 'small muted' }, 'Os seus que sobraram entram agora. ' + m.opp.name + ' está decidindo se troca quem caiu...'));
      }
    } else {
      panel.appendChild(el('h2', null, 'Rodada ' + m.round));
      panel.appendChild(el('p', { class: 'small muted' }, 'A luta está acontecendo...'));
    }
    const bd = this.board(m);
    if (bd) box.appendChild(bd);
    box.appendChild(el('div', { class: 'btn-row', style: { justifyContent: 'center', marginTop: '10px' } }, [el('button', { class: 'btn danger small', onclick: () => this.surrender() }, 'Desistir')]));
  },
  renderResult(box) {
    const R = this.result;
    const won = !!R.won;
    const why = R.reason === 'surrender' ? (won ? R.opponent.name + ' desistiu.' : 'Você desistiu.') : R.reason === 'away' ? (won ? R.opponent.name + ' saiu do jogo.' : 'Você ficou fora do jogo tempo demais.') : '';
    const after = R.after || {}, before = R.before || {};
    const ev = R.event === 'up' ? 'Subiu para ' + after.label + '!' + (after.protect ? ' Nas próximas ' + after.protect + ' partidas você não cai dele.' : '')
      : R.event === 'down' ? 'Caiu para ' + after.label + '.' : R.event === 'divUp' ? 'Subiu para ' + after.label + '!' : R.event === 'divDown' ? 'Caiu para ' + after.label + '.'
        : R.event === 'placed' ? 'Colocação concluída: ' + after.label + '!' : '';
    const rw = R.rewards || {};
    box.appendChild(UI.screenHead('Ranqueado', { back: () => this.back() }));
    box.appendChild(el('div', { class: 'panel rk-result ' + (won ? 'win' : 'lose') }, [
      el('div', { class: 'rk-result-title' }, won ? 'VITÓRIA' : 'DERROTA'),
      el('div', { class: 'small' }, 'contra ' + R.opponent.name + (R.opponent.bot ? ' (Gladiador da Arena)' : '') + (why ? ' · ' + why : '')),
      el('div', { class: 'rk-result-rank' }, [RankArt.emblem(this.emblemOf(after), 96), el('div', null, [
        el('b', { style: { color: RankArt.color(this.emblemOf(after)) } }, after.placed ? after.label : 'Em colocação'),
        after.placed && before.placed ? el('div', { class: 'rk-delta ' + (R.delta >= 0 ? 'ok-text' : 'danger-text') }, (R.delta >= 0 ? '+' : '') + R.delta + ' PdL') : null,
        this.pdlBar(after),
      ])]),
      ev ? el('p', { class: 'rk-event' + (R.event === 'up' || R.event === 'placed' || R.event === 'divUp' ? ' good' : '') }, ev) : null,
      won ? (rw.gold ? el('div', { class: 'rk-win-row' }, [UI.rewardChips({ gold: rw.gold }, 32), rw.pass ? UI.passGain(rw.pass, rw.passView) : null])
        : el('p', { class: 'small muted' }, 'O prêmio das vitórias de hoje já foi (' + rw.daily + ' por dia). Os PdL continuam valendo.')) : null,
    ]));
    if (R.view && R.view.rounds && R.view.rounds.length) {
      box.appendChild(el('div', { class: 'panel' }, [el('h3', null, 'Rodadas'), el('div', { class: 'rk-log-rounds' }, R.view.rounds.map((r) => el('button', { class: 'btn small ' + (r.won ? 'ok' : 'lost'), onclick: () => this.replay(r.battle) }, [UI.icon('play', 10), ' Rodada ' + r.n + ': ' + (r.won ? 'vitória' : 'derrota')])))]));
    }
    box.appendChild(el('div', { class: 'btn-row', style: { justifyContent: 'center' } }, [
      el('button', { class: 'btn', onclick: () => this.back() }, 'Voltar'),
      el('button', { class: 'btn primary', onclick: () => { this.result = null; this.join(); } }, 'Jogar de novo'),
    ]));
  },
  back() { this.result = null; this.render(); },

  // ---------------- pedidos ----------------
  send(cmd, args) {
    Game.act(async () => {
      await Net.cmd(cmd, args);
      Sound.play('ui');
      // a escolha valeu: a tela espera a próxima mensagem do servidor (o outro pode ainda estar escolhendo)
      if (this.m && cmd === 'ranked.pick6') this.m.me.locked6 = true;
      if (this.m && cmd === 'ranked.pick3') { this.m.me.locked3 = true; this.m.me.pick3 = args.monsters; }
      if (this.m && cmd === 'ranked.swap') this.m.swap = null;
      this.render();
    });
  },
  join() {
    Game.act(async () => {
      if (World.idle) World.idle();   // fora de luta no mapa: a fila só junta quem está livre
      const r = await Net.cmd('ranked.queue');
      this.q = r.queue;
      if (r.queue) this.skew = r.queue.now - Date.now();
      Screens.ranked();
    });
  },
  leave() { Game.act(async () => { await Net.cmd('ranked.leave'); this.q = null; this.fillQueue(); }); },
  bot() { Game.act(async () => { await Net.cmd('ranked.bot'); }); },
  surrender() {
    const md = UI.modal(el('div', null, [el('p', null, 'Desistir conta como derrota (perde os PdL de uma derrota). Quer mesmo desistir?'),
      el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } }, [el('button', { class: 'btn', onclick: () => md.close() }, 'Continuar jogando'),
        el('button', { class: 'btn danger', onclick: () => { md.close(); Game.act(async () => { await Net.cmd('ranked.surrender'); }); } }, 'Desistir')])]), { title: 'Desistir da partida?', narrow: true });
  },
  ranking() {
    Game.act(async () => {
      const r = await Net.cmd('ranked.ranking');
      const rows = r.ranking.map((x) => el('tr', { class: x.me ? 'me' : '' }, [el('td', null, x.pos + 'º'),
        el('td', null, [x.name, x.title ? el('span', { class: 'small gold-text' }, ' ' + x.title) : null]),
        el('td', null, el('span', { class: 'rk-cell' }, [RankArt.emblem(x.rank.tier, 32), el('span', null, this.rankLine(x.rank))])), el('td', null, x.wins + '/' + x.losses)]));
      UI.modal(el('div', null, [
        el('p', { class: 'small muted' }, 'Temporada ' + r.season.n + (r.me ? ' · Você: ' + r.me.pos + 'º (' + r.me.rank.label + ')' : ' · Você entra no ranking depois das 5 partidas de colocação.')),
        rows.length ? el('div', { class: 'table-scroll' }, el('table', { class: 'sim-table ranking' }, [el('tr', null, ['#', 'Domador', 'Ranque', 'V/D'].map((h) => el('th', null, h))), ...rows]))
          : UI.emptyState('crest', 'Ninguém terminou a colocação nesta temporada ainda.'),
      ]), { title: 'Ranking do Ranqueado' });
    });
  },
  replay(id) {
    Game.act(async () => {
      const r = await Net.cmd('ranked.replay', { id });
      const battle = new Battle(JSON.parse(JSON.stringify(r.battle.setup)));
      Screens.current = 'battle';
      BattleView.start(battle, {
        title: 'Replay · Rodada ' + (r.round || 1) + ' · ' + r.names.a + ' x ' + r.names.b, area: 'vila', rightLabel: () => 'REPLAY', side: r.side, sideNames: [r.names.a, r.names.b],
        onEnd: (b) => {
          Game.verifyReplay(b, r.result);
          const md = UI.modal(el('div', null, [el('p', null, (r.result.winner === r.side ? 'Você venceu' : 'Você perdeu') + ' esta rodada.'),
            el('div', { class: 'btn-row', style: { justifyContent: 'flex-end' } }, [BattleView.statsButton(b, r.side), el('button', { class: 'btn primary', onclick: () => { md.close(); Screens.ranked(); } }, 'Voltar ao Ranqueado')])]), { title: 'Fim do replay', narrow: true, closable: false });
        },
      });
    });
  },
};

Object.assign(Screens, {
  // a tela do Ranqueado (Menu › Atividades): a sala (ranque, fila, recompensas), a partida ou o resultado
  ranked() {
    if (!Game.s) return Game.continueGame();
    Screens.current = 'ranked';
    Screens.topbar();
    Tips.maybe('ranqueado');
    const box = el('div', { class: 'ranked-screen' });
    UI.setScreen(box);
    Ranked.box = box;
    Ranked.render();
  },
});
