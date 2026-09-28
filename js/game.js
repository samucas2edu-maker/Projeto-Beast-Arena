'use strict';
// =============================================================
// Estado do jogo (espelho do servidor) e todas as telas/fluxos.
// O servidor é a autoridade: gera os monstros, decide as lutas, as
// docilizações e as recompensas e guarda o progresso. O aparelho só
// mostra o estado recebido e envia pedidos (Net.cmd).
// =============================================================

const GAME_VERSION = '0.6.0';
const MAX_TEAM = 3;

const Game = {
  s: null,          // estado do jogador vindo do servidor (null = ainda sem jogo)
  account: null,    // { username }
  config: { dev: false },
  _busy: 0,
  _loading: 0,

  // ---------- início: confere o servidor e a sessão ----------
  async boot() {
    if (location.protocol === 'file:') { Screens.needServer(); return; }
    try {
      this.config = await Net.config();
      if (this.config.version && this.config.version !== GAME_VERSION) {
        // o jogo no aparelho ficou para trás: recarrega uma vez para pegar a versão do servidor
        let tried = false;
        try { tried = sessionStorage.getItem('beastArena.reload') === this.config.version; sessionStorage.setItem('beastArena.reload', this.config.version); } catch (e) { tried = true; }
        if (!tried) { location.reload(); return; }
      }
      if (Net.token) {
        const me = await Net.me();
        this.account = me.account;
        this.s = me.state && me.state.phase === 'playing' ? me.state : null;
      }
      Screens.title();
    } catch (e) {
      if (e.kind === 'auth') { this.account = null; this.s = null; Screens.title(); return; }
      Screens.offline(() => this.boot());
    }
  },

  // ação do jogador: um pedido de cada vez (evita toque duplo); erros viram aviso na tela
  async act(fn) {
    if (this._busy) return undefined;
    this._busy++;
    try { return await this.track(fn); }
    finally { this._busy--; }
  },
  // carregar dados de uma tela (pode acontecer dentro de uma ação, ex.: depois do cadastro)
  load(fn) { return this.track(fn); },
  async track(fn) {
    this._loading++;
    const t = setTimeout(() => document.body.classList.add('busy'), 300);
    try { return await fn(); }
    catch (e) { this.fail(e); return undefined; }
    finally {
      clearTimeout(t);
      if (--this._loading === 0) document.body.classList.remove('busy');
    }
  },
  fail(e) {
    if (!(e instanceof NetError)) { console.error(e); UI.toast('Erro: ' + (e && e.message ? e.message : e), 'bad'); return; }
    if (e.kind === 'auth') { this.account = null; this.s = null; UI.toast(e.message, 'warn'); Screens.login(); return; }
    if (e.kind === 'offline') { UI.toast(e.message, 'bad', 4000); return; }
    UI.toast(e.message, 'bad', 3200);
  },
  // envia um comando e guarda o estado devolvido pelo servidor
  async cmd(name, args) {
    const r = await Net.cmd(name, args);
    if ('state' in r) this.s = r.state && r.state.phase === 'playing' ? r.state : null;
    return r;
  },

  async logout() {
    await Net.logout();
    this.account = null;
    this.s = null;
    Screens.title();
  },

  // ---------- consultas (só leitura do estado recebido) ----------
  mon(id) { return this.s && Object.prototype.hasOwnProperty.call(this.s.monsters, id) ? this.s.monsters[id] : null; },
  teamMons() { return this.s ? this.s.team.map((id) => this.s.monsters[id]).filter(Boolean) : []; },
  reserveMons() { return this.s ? this.s.reserve.map((id) => this.s.monsters[id]).filter(Boolean) : []; },
  potionCount() { return this.s ? POTION_IDS.reduce((n, p) => n + (this.s.potions[p] || 0), 0) : 0; },
  bondsOf(mon) {
    const out = [];
    for (const key in this.s.bonds) {
      const bd = this.s.bonds[key];
      if (!bd.type) continue;
      const [a, b] = key.split('|');
      if (a !== mon.id && b !== mon.id) continue;
      const other = this.mon(a === mon.id ? b : a);
      if (other) out.push({ type: bd.type, partnerName: other.name, partnerId: other.id });
    }
    return out;
  },
  bondProgress(mon) {
    const out = [];
    for (const key in this.s.bonds) {
      const bd = this.s.bonds[key];
      if (bd.type) continue;
      const [a, b] = key.split('|');
      if (a !== mon.id && b !== mon.id) continue;
      const other = this.mon(a === mon.id ? b : a);
      if (other) out.push({ count: bd.count, partnerName: other.name });
    }
    return out;
  },
  detailOpts(mon) {
    const owned = !!this.mon(mon.id);
    return { owned, bonds: owned ? this.bondsOf(mon) : [], bondProgress: owned ? this.bondProgress(mon) : [] };
  },

  // ---------- ações simples ----------
  heal() {
    return this.act(async () => {
      await this.cmd('base.heal');
      UI.toast('Sua equipe descansou na Base e foi totalmente curada!');
      Screens.topbar();
      if (Screens.current === 'hub') Screens.hub();
      if (Screens.current === 'team') Screens.team();
    });
  },

  // ---------- batalhas ----------
  // encontro selvagem: o servidor sorteia o monstro
  startWild(biomeId) {
    if (!this.teamMons().some((m) => !m.ko)) return this.needHeal();
    return this.act(async () => {
      const r = await this.cmd('wild.explore', { biome: biomeId });
      Screens.prebattle({ mode: 'wild', biomeId, enemies: [r.encounter.monster], encounter: r.encounter });
    });
  },
  startTrainer(biomeId, idx, trainer) {
    if (!this.teamMons().some((m) => !m.ko)) return this.needHeal();
    Screens.prebattle({ mode: 'trainer', biomeId, trainerIdx: idx, enemies: trainer.team, trainer: trainer.info });
  },
  needHeal() {
    UI.toast('Todos os monstros da equipe estão nocauteados. Cure-os na Base!', 'warn');
  },

  // O servidor decide a luta e devolve a montagem + semente; o aparelho a reproduz
  // (mesmo motor, mesmos números) e confere a impressão digital no fim.
  fight(ctx, ids) {
    return this.act(async () => {
      const args = ctx.mode === 'wild'
        ? { kind: 'wild', encounterId: ctx.encounter.id, monsterIds: ids }
        : { kind: 'trainer', biome: ctx.biomeId, idx: ctx.trainerIdx, monsterIds: ids };
      const r = await Net.cmd('battle.start', args);
      ctx.battleId = r.battle.id;
      ctx.result = r.result;
      ctx.refights = 0;
      ctx.refightResult = null;
      ctx.pendingState = r.state;   // aplicado quando a reprodução termina (sem adiantar o resultado)
      const battle = new Battle(JSON.parse(JSON.stringify(r.battle.setup)));
      ctx.battle = battle;
      this.lastCtx = ctx; // útil para depurar pelo console (F12)
      Screens.current = 'battle';
      BattleView.start(battle, {
        title: ctx.mode === 'wild' ? 'Monstro selvagem · ' + BIOMES[ctx.biomeId].name : ctx.trainer.fullName + ' · ' + BIOMES[ctx.biomeId].name,
        rightLabel: () => ctx.mode === 'wild' ? 'POÇÕES: ' + this.potionCount() : ctx.trainer.fullName.toUpperCase(),
        onEnd: (b) => this.onBattleEnd(ctx, b),
        playerTrainerSeed: this.s.trainerSeed,
        enemyTrainerSeed: ctx.trainer ? ctx.trainer.colorSeed : null,
      });
    });
  },

  // a luta mostrada tem que ser a decidida pelo servidor; se não for, vale a do servidor
  verifyReplay(b, expected) {
    const ck = battleChecksum(b);
    if (ck === expected.checksum && b.winner === expected.winner) return true;
    console.warn('Reprodução diferente do servidor', { local: ck, servidor: expected.checksum, vencedorLocal: b.winner, vencedor: expected.winner });
    UI.toast('A luta exibida saiu diferente da decidida pelo servidor. Vale o resultado do servidor.', 'warn', 4500);
    return false;
  },

  onBattleEnd(ctx, b) {
    const expected = ctx.refightResult || ctx.result;
    this.verifyReplay(b, expected);
    if (ctx.pendingState) { this.s = ctx.pendingState; ctx.pendingState = null; }
    const won = expected.winner === 0;
    if (expected.canDocilize && this.potionCount() > 0) {
      Screens.docilize(ctx);
    } else {
      if (!won && ctx.refights > 0) ctx.escaped = true;
      if (expected.canDocilize) Net.cmd('battle.release', { battleId: ctx.battleId }).catch(() => {});
      Screens.results(ctx);
    }
  },

  // docilização: o servidor sorteia; se o monstro recusar, o servidor já simulou a revanche
  async tryDocilize(ctx, potionId) {
    const r = await this.act(() => this.cmd('battle.docilize', { battleId: ctx.battleId, potion: potionId }));
    if (!r) { Screens.docilize(ctx); return; }   // pedido recusado/sem conexão: escolhe de novo
    Screens.topbar();
    const wild = ctx.enemies[0];
    await new Promise((resolve) => BattleView.playPotion(potionId, r.success, resolve));
    if (r.success) {
      ctx.docilized = true;
      ctx.docilWhere = r.where;
      ctx.docilMonster = r.monster;
      const nm = await UI.prompt(r.monster.name + ' foi docilizado! Quer dar um nome? (Enter para manter)', r.monster.name);
      if (nm && nm !== r.monster.name && await this.act(() => this.cmd('monster.rename', { id: r.monster.id, name: nm }))) {
        ctx.docilMonster = this.mon(r.monster.id) || ctx.docilMonster;
      }
      Screens.results(ctx);
    } else {
      ctx.refights++;
      ctx.refightResult = r.refight;
      UI.toast(wild.name + ' recusou a docilização e voltou a lutar com 15% da vida!', 'warn');
      ctx.battle.refight(ECONOMY.refightHpFrac);
      BattleView.resume();
    }
  },
};

// =============================================================
// Telas
// =============================================================
const Screens = {
  // abas da navegação do celular: [id, rótulo, ícone]
  NAV_TABS: [['hub', 'Mapa', 'map'], ['team', 'Equipe', 'team'], ['shop', 'Loja', 'shop'], ['lab', 'Mutação', 'lab'], ['more', 'Mais', 'more']],
  tabOf(screen) { return ({ hub: 'hub', trainers: 'hub', prebattle: 'hub', team: 'team', shop: 'shop', lab: 'lab' })[screen] || 'more'; },
  go(tab) {
    if (tab === 'hub') Screens.hub();
    else if (tab === 'team') Screens.team();
    else if (tab === 'shop') Screens.shop();
    else if (tab === 'lab') Screens.lab();
    else Screens.more();
  },
  heal() { return Game.heal(); },

  // Cabeçalho (logo, ouro e poções) + navegação: botões no topo no computador,
  // barra de abas embaixo no celular (o CSS escolhe qual aparece)
  topbar() {
    const tb = UI.topbarEl, bar = UI.tabbarEl;
    tb.innerHTML = '';
    bar.innerHTML = '';
    if (!Game.s) { UI.hideChrome(); return; }
    tb.classList.remove('hidden');
    bar.classList.remove('hidden');
    const s = Game.s, cur = Screens.current;
    const nav = [
      ['hub', 'Mapa', () => Screens.hub()],
      ['team', 'Equipe', () => Screens.team()],
      ['shop', 'Loja', () => Screens.shop()],
      ['lab', 'Mutação', () => Screens.lab()],
      [null, 'Base (curar)', () => Screens.heal()],
      Game.config.dev ? ['sandbox', 'Arena de Testes', () => Screens.sandbox()] : null,
      ['help', 'Ajuda', () => Screens.help()],
      [null, 'Menu', () => Screens.more()],
    ];
    const isActive = (id) => id && (id === cur || (id === 'hub' && Screens.tabOf(cur) === 'hub'));
    tb.appendChild(el('div', { class: 'logo', onclick: () => { if (Screens.current !== 'battle') Screens.hub(); }, title: 'Voltar ao mapa' }, 'BEAST ARENA'));
    tb.appendChild(el('div', { class: 'res' }, [
      el('span', { title: 'Ouro' }, [UI.icon('coin', 16), el('b', null, String(s.gold))]),
      el('span', { title: POTION_IDS.map((p) => POTIONS[p].name + ': ' + (s.potions[p] || 0)).join(' · ') }, [UI.icon('potion', 16),
        el('span', { class: 'pots-detail' }, POTION_IDS.map((p) => POTIONS[p].name.replace('Poção ', '') + ' ' + (s.potions[p] || 0)).join(' · ')),
        el('b', { class: 'pots-total' }, String(Game.potionCount()))]),
    ]));
    tb.appendChild(el('nav', null, nav.filter(Boolean).map(([id, label, fn]) => el('button', { class: 'btn small' + (isActive(id) ? ' active' : ''), onclick: fn }, label))));
    const tab = Screens.tabOf(cur);
    for (const [id, label, icon] of Screens.NAV_TABS) {
      bar.appendChild(el('button', { class: tab === id ? 'active' : '', onclick: () => Screens.go(id), 'aria-label': label }, [UI.icon(icon), el('span', null, label)]));
    }
  },

  // Botão "voltar" do celular: true = tratado aqui; false = deixa sair do jogo (pede um segundo toque)
  back() {
    switch (Screens.current) {
      case 'battle':
        UI.toast('A luta está acontecendo! Use PULAR para ver o resultado agora.', 'warn');
        return true;
      case 'hub':
      case 'title':
      case 'offline':
        return false;
      case 'starter':
      case 'login':
        Screens.title();
        return true;
      default:
        if (Game.s) Screens.hub(); else Screens.title();
        return true;
    }
  },

  // ---------------- Título ----------------
  title() {
    Screens.current = 'title';
    UI.hideChrome();
    const box = el('div', { class: 'title-screen' });
    box.appendChild(UI.logoCanvas(window.innerWidth < 600 ? 4 : 7));
    box.appendChild(el('div', { class: 'tiny muted' }, 'AUTO BATTLER · GERENCIADOR DE EQUIPES · TÁTICO'));
    box.appendChild(Screens.titleStage());
    const menu = el('div', { class: 'menu' });
    const install = el('button', { class: 'btn gold' + (PWA.canInstall() ? '' : ' hidden'), 'data-install': '', onclick: () => PWA.install() }, 'Instalar app');
    if (Game.account) {
      menu.appendChild(el('button', { class: 'btn primary', onclick: () => (Game.s ? Screens.hub() : Screens.starter()) }, Game.s ? 'Jogar' : 'Começar'));
      if (Game.config.dev) menu.appendChild(el('button', { class: 'btn', onclick: () => Screens.sandbox() }, 'Arena de Testes'));
      menu.appendChild(el('button', { class: 'btn', onclick: () => Screens.help() }, 'Como jogar'));
      menu.appendChild(install);
      menu.appendChild(el('button', { class: 'btn', onclick: () => Game.act(() => Game.logout()) }, 'Sair da conta'));
    } else {
      menu.appendChild(el('button', { class: 'btn primary', onclick: () => Screens.login('login') }, 'Entrar'));
      menu.appendChild(el('button', { class: 'btn', onclick: () => Screens.login('register') }, 'Criar conta'));
      menu.appendChild(el('button', { class: 'btn', onclick: () => Screens.help() }, 'Como jogar'));
      menu.appendChild(install);
    }
    box.appendChild(menu);
    box.appendChild(el('p', { class: 'foot' }, (Game.account ? 'Conectado como ' + Game.account.username + '. ' : '')
      + 'Versão ' + GAME_VERSION + ' para testes. Jogo online: os monstros, as lutas e o progresso ficam no servidor.'));
    UI.setScreen(box);
  },

  // ---------------- Entrar / criar conta ----------------
  login(mode = 'login') {
    Screens.current = 'login';
    UI.hideChrome();
    const reg = mode === 'register';
    const user = el('input', { type: 'text', name: 'username', autocomplete: 'username', maxlength: '16', autocapitalize: 'none', spellcheck: 'false', required: true });
    const pass = el('input', { type: 'password', name: 'password', autocomplete: reg ? 'new-password' : 'current-password', maxlength: '72', required: true });
    const pass2 = reg ? el('input', { type: 'password', autocomplete: 'new-password', maxlength: '72', required: true }) : null;
    const submit = (e) => {
      e.preventDefault();
      if (reg && pass.value !== pass2.value) { UI.toast('As senhas não são iguais.', 'warn'); return; }
      Game.act(async () => {
        const r = reg ? await Net.register(user.value.trim(), pass.value) : await Net.login(user.value.trim(), pass.value);
        Game.account = r.account;
        const me = await Net.me();
        Game.s = me.state && me.state.phase === 'playing' ? me.state : null;
        UI.toast(reg ? 'Conta criada! Bem-vindo, ' + r.account.username + '.' : 'Bem-vindo de volta, ' + r.account.username + '!');
        if (Game.s) Screens.hub(); else Screens.starter();
      });
    };
    const form = el('form', { class: 'panel login-form', onsubmit: submit }, [
      el('h1', null, reg ? 'Criar conta' : 'Entrar'),
      el('label', null, [el('span', null, 'Usuário'), user]),
      el('label', null, [el('span', null, 'Senha'), pass]),
      reg ? el('label', null, [el('span', null, 'Repita a senha'), pass2]) : null,
      reg ? el('p', { class: 'small muted' }, 'Usuário: 3 a 16 letras (sem acento), números ou _. Senha: 6 caracteres ou mais.') : null,
      el('div', { class: 'btn-row' }, [
        el('button', { class: 'btn primary', type: 'submit' }, reg ? 'Criar conta' : 'Entrar'),
        el('button', { class: 'btn', type: 'button', onclick: () => Screens.login(reg ? 'login' : 'register') }, reg ? 'Já tenho conta' : 'Criar conta'),
      ]),
      el('button', { class: 'btn small', type: 'button', onclick: () => Screens.title() }, 'Voltar'),
    ]);
    UI.setScreen(el('div', { class: 'title-screen login-screen' }, [UI.logoCanvas(4), form]));
    setTimeout(() => user.focus(), 60);
  },

  // aberto com duplo clique (file://): o jogo só roda ligado ao servidor
  needServer() {
    Screens.current = 'offline';
    UI.hideChrome();
    UI.setScreen(el('div', { class: 'title-screen' }, [UI.logoCanvas(4), el('div', { class: 'panel notice' }, [
      el('h2', null, 'O jogo precisa do servidor'),
      el('p', null, 'O Beast Arena é online: monstros, lutas e progresso ficam no servidor. Abrir o index.html direto não funciona.'),
      el('p', { class: 'small' }, ['Na pasta do projeto, rode ', el('span', { class: 'kbd' }, 'npm start'), ' e abra http://localhost:8080 no navegador (ou ', el('span', { class: 'kbd' }, 'npm run dev'), ' para ter a Arena de Testes).']),
    ])]));
  },

  // sem conexão com o servidor
  offline(retry) {
    Screens.current = 'offline';
    UI.hideChrome();
    UI.setScreen(el('div', { class: 'title-screen' }, [UI.logoCanvas(4), el('div', { class: 'panel notice' }, [
      el('h2', null, 'Sem conexão com o servidor'),
      el('p', null, 'O Beast Arena é um jogo online e precisa de internet para jogar. Confira a conexão e tente de novo.'),
      el('button', { class: 'btn primary', onclick: retry }, 'Tentar de novo'),
    ])]));
  },

  // Palco da tela inicial: uma clareira com a mesma arte das batalhas e monstros aleatórios
  titleStage() {
    clearInterval(Screens._stageTimer);
    const W = 216, H = 72;
    const c = el('canvas', { class: 'title-stage' });
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const seed = randomSeed();
    const rng = makeRng(seed);
    const bg = Scenery.background('forest', seed);
    const sx = Math.floor((RW - W) / 2), sy = 84;
    const mons = [];
    // os monstros da vitrine também são gerados pelo servidor
    const place = (list) => {
      list.slice(0, 6).forEach((mon, i) => mons.push({ mon, x: 22 + i * 34, y: 52 + (i % 2) * 9, view: i < 3 ? 'fr' : 'fl', ph: i }));
      mons.sort((a, b) => a.y - b.y);
    };
    if (Screens._showcase) place(Screens._showcase);
    else Net.showcase().then((r) => { Screens._showcase = r.monsters; place(r.monsters); draw(t); }).catch(() => { /* só enfeite */ });
    void rng;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const draw = (t) => {
      ctx.drawImage(bg, sx, sy, W, H, 0, 0, W, H);
      for (const m of mons) {
        // respira (quadro achatado) e pisca de vez em quando
        let pose = 'idle';
        if (!reduce) pose = (t + m.ph * 7) % 19 === 0 ? 'blink' : (t + m.ph) % 4 < 2 ? 'idle' : 'breath';
        const fr = MonsterSprites.frame(m.mon, m.view, pose);
        const base = MonsterSprites.frame(m.mon, m.view, 'idle');
        ctx.fillStyle = 'rgba(18,40,20,0.36)';
        pxEllipse(ctx, m.x, m.y + 1, Math.max(5, (base.right - base.left) * 0.36), 2.2);
        ctx.drawImage(fr.canvas, m.x - fr.ax, m.y - fr.ay);
      }
    };
    let t = 0;
    draw(0);
    if (!reduce) {
      Screens._stageTimer = setInterval(() => {
        if (!c.isConnected) { clearInterval(Screens._stageTimer); return; }
        draw(++t);
      }, 250);
    }
    return c;
  },

  // ---------------- Escolha inicial (3 opções sorteadas pelo servidor) ----------------
  starter(reroll) {
    Screens.current = 'starter';
    UI.hideChrome();
    Game.load(async () => {
      const r = await Game.cmd('starter.options', reroll ? { reroll: true } : {});
      if (Screens.current !== 'starter') return;
      Screens.starterView(r.options, r.rerollsLeft);
    });
  },
  starterView(options, rerollsLeft) {
    const box = el('div', null, [
      el('h1', null, 'Escolha seu primeiro monstro'),
      el('p', { class: 'muted' }, 'Cada monstro é único: partes do corpo, habilidades, atributos, tamanho e traços são sorteados. Toque em um card para ver a ficha completa.'),
    ]);
    const grid = el('div', { class: 'grid cols-3' });
    options.forEach((m, i) => {
      const ab = monsterAbilities(m);
      grid.appendChild(el('div', { class: 'panel', style: { display: 'flex', flexDirection: 'column', gap: '8px' } }, [
        UI.monsterCard(m, { hideHp: true }),
        el('div', { class: 'small' }, [
          el('div', null, 'Básico: ' + abilityName(ab.basic, m.element)),
          el('div', null, 'Passiva: ' + ab.passive.name),
          el('div', null, 'Especiais: ' + abilityName(ab.special1, m.element) + ', ' + abilityName(ab.special2, m.element)),
        ]),
        el('button', { class: 'btn primary', onclick: async () => {
          const nm = await UI.prompt('Dê um nome ao seu monstro (ou mantenha o sugerido):', m.name);
          Game.act(async () => {
            await Game.cmd('starter.choose', { index: i, name: nm && nm !== m.name ? nm : undefined });
            UI.toast('Você recebeu 5 Poções Dócil, 1 Poção Serena e ' + ECONOMY.startGold + ' de ouro.');
            Screens.hub();
          });
        } }, 'Escolher ' + m.name),
      ]));
    });
    box.appendChild(grid);
    box.appendChild(el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [
      rerollsLeft > 0 ? el('button', { class: 'btn', onclick: () => Screens.starter(true) }, 'Sortear outros (' + rerollsLeft + ')') : null,
      el('button', { class: 'btn', onclick: () => Screens.title() }, 'Voltar'),
    ]));
    UI.setScreen(box);
  },

  // ---------------- Mapa ----------------
  thumbCache: {},
  thumbQueue: [],
  biomeThumb(biomeId) {
    const c = el('canvas', { class: 'thumb', width: String(RW), height: String(RH), 'aria-label': 'Arena: ' + BIOMES[biomeId].name });
    const paint = () => c.getContext('2d').drawImage(this.thumbCache[biomeId], 0, 0);
    if (this.thumbCache[biomeId]) paint();
    else {
      // cada miniatura custa ~0,25 s num celular: são desenhadas depois, uma por vez,
      // para a tela aparecer na hora e continuar respondendo ao toque
      this.thumbQueue.push({ biomeId, paint });
      if (this.thumbQueue.length === 1) setTimeout(() => this.pumpThumbs(), 30);
    }
    return c;
  },
  pumpThumbs() {
    // saiu do mapa: o resto fica para a próxima visita (não disputa a CPU com a batalha)
    if (Screens.current !== 'hub') { this.thumbQueue.length = 0; return; }
    const job = this.thumbQueue.shift();
    if (!job) return;
    if (!this.thumbCache[job.biomeId]) this.thumbCache[job.biomeId] = ScenePreview(job.biomeId, hashString('thumb-' + job.biomeId));
    job.paint();
    if (this.thumbQueue.length) setTimeout(() => this.pumpThumbs(), 16);
  },

  spawnText(biomeId) {
    const b = BIOMES[biomeId];
    const tot = Object.values(b.spawns).reduce((a, v) => a + v, 0);
    const parts = Object.entries(b.spawns).sort((x, y) => y[1] - x[1]).map(([f, w]) => FAMILIES[f].plural + ' ' + (w / tot * 100).toFixed(w / tot < 0.05 ? 1 : 0) + '%');
    return parts.join(' · ');
  },

  hub() {
    if (!Game.s) return Screens.title();
    Screens.current = 'hub';
    Screens.topbar();
    const s = Game.s;
    const box = el('div', null);
    const teamPanel = el('div', { class: 'panel' }, [
      el('div', { class: 'row' }, [el('h2', { style: { margin: 0 } }, 'Sua equipe'), el('div', { class: 'spacer' }),
        el('button', { class: 'btn small', onclick: () => Screens.team() }, 'Gerenciar'),
        el('button', { class: 'btn small gold', onclick: () => Game.heal() }, 'Curar na Base')]),
      el('div', { class: 'grid cols-3 mgrid compact', style: { marginTop: '10px' } }, Game.teamMons().map((m) => UI.monsterCard(m, { detailOpts: Game.detailOpts(m) }))),
    ]);
    box.appendChild(teamPanel);
    box.appendChild(el('h1', { style: { marginTop: '18px' } }, 'Mapa'));
    box.appendChild(el('p', { class: 'muted' }, 'Cada local tem monstros, elementos e arenas diferentes (objetos e zonas interativas). Explore para encontrar monstros selvagens ou desafie treinadores.'));
    const grid = el('div', { class: 'grid cols-3' });
    for (const id of BIOME_IDS) {
      const b = BIOMES[id];
      const beaten = [0, 1, 2].filter((i) => s.trainersBeaten[id + ':' + i]).length;
      const notes = [];
      if (id === 'river') notes.push('Peixes de Fogo nunca aparecem aqui.');
      if (id === 'mountain') notes.push('Nenhum peixe aparece na montanha.');
      const zones = b.zones.map((z) => ZONE_DEFS[z.type].name);
      const card = el('div', { class: 'panel loc-card' }, [
        this.biomeThumb(id),
        el('div', { class: 'row' }, [el('h2', { style: { margin: 0 } }, b.name), el('div', { class: 'spacer' }), el('span', { class: 'lv' }, 'Nv ' + b.levels[0] + '–' + b.levels[1])]),
        el('div', { class: 'small' }, b.desc),
        el('details', null, [
          el('summary', null, 'Monstros e cenário'),
          el('div', { class: 'spawns' }, 'Aparecem: ' + this.spawnText(id)),
          notes.length ? el('div', { class: 'spawns', style: { color: '#ffb84d' } }, notes.join(' ')) : null,
          el('div', { class: 'spawns' }, 'Cenário: ' + Object.keys(b.props).map((p) => PROP_DEFS[p].name).join(', ') + (zones.length ? ' · Zonas: ' + zones.join(', ') : '')),
        ]),
        el('div', { class: 'btn-row' }, [
          el('button', { class: 'btn primary', onclick: () => Game.startWild(id) }, 'Explorar'),
          el('button', { class: 'btn', onclick: () => Screens.trainers(id) }, 'Treinadores ' + beaten + '/3'),
        ]),
      ]);
      grid.appendChild(card);
    }
    box.appendChild(grid);
    UI.setScreen(box);
  },

  trainers(biomeId) {
    Screens.current = 'trainers';
    Screens.topbar();
    const b = BIOMES[biomeId];
    const grid = el('div', { class: 'grid cols-2' }, el('p', { class: 'muted' }, 'Carregando treinadores...'));
    UI.setScreen(el('div', null, [
      el('h1', null, 'Treinadores · ' + b.name),
      el('p', { class: 'muted' }, 'Equipes de 1 a 3 monstros. A equipe do oponente é revelada antes da luta para você montar a sua estratégia.'),
      grid,
      el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [el('button', { class: 'btn', onclick: () => Screens.hub() }, 'Voltar ao mapa')]),
    ]));
    Game.load(async () => {
      const r = await Game.cmd('trainers.list', { biome: biomeId });
      if (Screens.current !== 'trainers') return;
      grid.innerHTML = '';
      r.trainers.forEach((t, i) => {
        const info = t.info;
        grid.appendChild(el('div', { class: 'panel' }, [
          el('div', { class: 'row' }, [el('h2', { style: { margin: 0 } }, info.fullName), info.leader ? el('span', { class: 'chip', style: { color: '#ffcc4d' } }, 'LÍDER') : null, el('div', { class: 'spacer' }), t.beaten ? el('span', { class: 'tiny ok-text' }, 'DERROTADO') : null]),
          el('div', { class: 'small muted' }, t.team.length + ' monstro(s) · Nv ' + info.levels[0] + '–' + info.levels[1]),
          el('div', { class: 'grid mgrid', style: { marginTop: '8px' } }, t.team.map((m) => UI.monsterCard(m, { hideHp: true }))),
          el('div', { class: 'btn-row', style: { marginTop: '8px' } }, [el('button', { class: 'btn primary', onclick: () => Game.startTrainer(biomeId, i, t) }, t.beaten ? 'Revanche' : 'Desafiar')]),
        ]));
      });
    });
  },

  // ---------------- Pré-batalha ----------------
  prebattle(ctx) {
    Screens.current = 'prebattle';
    Screens.topbar();
    const team = Game.teamMons();
    const selected = new Set(team.filter((m) => !m.ko).map((m) => m.id).slice(0, MAX_TEAM));
    const box = el('div', null);
    const title = ctx.mode === 'wild' ? 'Um monstro selvagem apareceu!' : 'Desafio: ' + ctx.trainer.fullName;
    box.appendChild(el('h1', null, title));
    box.appendChild(el('p', { class: 'muted' }, BIOMES[ctx.biomeId].name + ' · ' + (ctx.mode === 'wild'
      ? 'Vença a batalha para tentar a docilização (você tem ' + Game.potionCount() + ' poção(ões)).'
      : 'Vença para ganhar ouro e experiência.')));
    const enemyGrid = el('div', { class: 'grid cols-3 mgrid' }, ctx.enemies.map((m) => UI.monsterCard(m, { hideHp: true, detailOpts: { showDocility: ctx.mode === 'wild' } })));
    box.appendChild(el('div', { class: 'panel' }, [el('h2', null, ctx.mode === 'wild' ? 'Selvagem' : 'Equipe do oponente'), enemyGrid,
      ctx.mode === 'wild' ? el('div', { class: 'small', style: { marginTop: '6px' } }, 'Docilidade de ' + ctx.enemies[0].name + ': ' + fmtPct(docilityChance(ctx.enemies[0])) + ' (multiplicada pela eficácia da poção).') : null]));
    const myGrid = el('div', { class: 'grid cols-3 mgrid' });
    const fightBtn = el('button', { class: 'btn big primary' }, 'Lutar!');
    const renderMine = () => {
      myGrid.innerHTML = '';
      for (const m of team) {
        const sel = selected.has(m.id);
        myGrid.appendChild(UI.monsterCard(m, {
          selected: sel,
          title: m.ko ? 'Nocauteado — cure na Base' : 'Toque para incluir/remover da batalha',
          onclick: () => {
            if (m.ko) { UI.toast(m.name + ' está nocauteado. Cure na Base.', 'warn'); return; }
            if (sel) selected.delete(m.id); else if (selected.size < MAX_TEAM) selected.add(m.id);
            renderMine();
          },
          extra: el('div', { class: 'tiny', style: { marginTop: '4px', color: sel ? '#ffcc4d' : '#8aa3b5' } }, sel ? 'VAI LUTAR' : (m.ko ? 'NOCAUTEADO' : 'FORA')),
          bonds: Game.bondsOf(m),
        }));
      }
      fightBtn.disabled = selected.size === 0;
    };
    renderMine();
    fightBtn.addEventListener('click', () => Game.fight(ctx, team.filter((m) => selected.has(m.id)).map((m) => m.id)));
    box.appendChild(el('div', { class: 'panel' }, [
      el('div', { class: 'row' }, [el('h2', { style: { margin: 0 } }, 'Quem vai lutar? (1 a 3)'), el('div', { class: 'spacer' }), el('button', { class: 'btn small', onclick: () => Screens.team() }, 'Gerenciar equipe')]),
      el('p', { class: 'small muted' }, 'A experiência da vitória é dividida entre os participantes: levar menos monstros dá mais XP para cada um.'),
      myGrid,
    ]));
    // botões fixos no pé da tela (no celular ficam sempre ao alcance do polegar)
    const leave = ctx.mode === 'wild'
      ? () => Game.act(async () => { await Game.cmd('wild.flee'); Screens.hub(); })
      : () => Screens.hub();
    box.appendChild(el('div', { class: 'btn-row sticky-actions' }, [fightBtn, el('button', { class: 'btn', onclick: leave }, ctx.mode === 'wild' ? 'Fugir' : 'Voltar')]));
    UI.setScreen(box);
  },

  // ---------------- Docilização ----------------
  docilize(ctx) {
    const wild = ctx.enemies[0];
    const base = docilityChance(wild);
    const body = el('div', null);
    body.appendChild(el('div', { class: 'row' }, [UI.spriteBox(wild, 2), el('div', null, [
      el('div', { class: 'tiny' }, wild.name + ' · Nv ' + wild.level),
      el('div', { class: 'small' }, speciesName(wild)),
      el('div', { class: 'small' }, 'Docilidade do monstro: ' + fmtPct(base)),
    ])]));
    body.appendChild(el('p', { class: 'small', style: { marginTop: '8px' } }, 'Chance final = docilidade do monstro × eficácia da poção. Se ele recusar, a luta recomeça com ele a 15% da vida.'));
    for (const p of POTION_IDS) {
      const n = Game.s.potions[p] || 0;
      const chance = base * POTIONS[p].efficacy;
      body.appendChild(el('div', { class: 'potion-opt' }, [
        el('span', { class: 'potion-dot', style: { background: POTIONS[p].color } }),
        el('div', { style: { flex: 1 } }, [el('div', { class: 'tiny' }, POTIONS[p].name + ' ×' + n), el('div', { class: 'small muted' }, 'Eficácia ' + fmtPct(POTIONS[p].efficacy) + ' · chance final ' + fmtPct(chance, 1))]),
        el('button', { class: 'btn primary small', disabled: n <= 0 || null, onclick: () => { m.close(); Game.tryDocilize(ctx, p); } }, 'Usar'),
      ]));
    }
    body.appendChild(el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '8px' } }, [
      el('button', { class: 'btn', onclick: () => {
        m.close();
        ctx.released = true;
        Net.cmd('battle.release', { battleId: ctx.battleId }).catch(() => { /* o servidor encerra sozinho no próximo encontro */ });
        Screens.results(ctx);
      } }, 'Deixar ir'),
    ]));
    const m = UI.modal(body, { title: 'Docilizar ' + wild.name + '?', narrow: true, closable: false });
  },

  // ---------------- Resultados ----------------
  results(ctx) {
    const b = ctx.battle;
    const final = ctx.refightResult || ctx.result;   // resultado oficial (servidor)
    const won = final.winner === 0;
    const rw = ctx.result.rewards || {};
    const body = el('div', null);
    if (b.endReason === 'time') body.appendChild(el('p', { class: 'small gold-text' }, 'Tempo esgotado: venceu quem tinha mais vida.'));
    if (ctx.docilized) {
      const wild = ctx.docilMonster || ctx.enemies[0];
      body.appendChild(el('div', { class: 'result-row' }, [UI.spriteBox(wild, 1), el('div', null, [
        el('div', { class: 'tiny ok-text' }, 'DOCILIZADO!'),
        el('div', { class: 'small' }, wild.name + ' juntou-se a você ' + (ctx.docilWhere === 'team' ? '(na equipe).' : '(na reserva — a equipe já tem 3).')),
      ])]));
    } else if (ctx.mode === 'wild' && won && ctx.released) {
      body.appendChild(el('p', { class: 'small' }, ctx.enemies[0].name + ' foi deixado em paz.'));
    } else if (ctx.mode === 'wild' && won && Game.potionCount() === 0) {
      body.appendChild(el('p', { class: 'small' }, 'Você não tem poções de docilização. Compre na Loja.'));
    } else if (ctx.escaped) {
      body.appendChild(el('p', { class: 'small danger-text' }, ctx.enemies[0].name + ' venceu a revanche e fugiu.'));
    }
    if (rw.gold) body.appendChild(el('p', null, ['Ouro: ', el('span', { class: 'gold-text' }, '+' + rw.gold), rw.firstWin ? ' (primeira vitória contra este treinador)' : '']));
    if (rw.xp) {
      for (const x of rw.xp) {
        const m = Game.mon(x.id);
        if (!m) continue;
        body.appendChild(el('div', { class: 'result-row' }, [UI.spriteBox(m, 1), el('div', { style: { flex: 1 } }, [
          el('div', { class: 'tiny' }, m.name + ' +' + x.amount + ' XP'),
          x.gained > 0 ? el('div', { class: 'small ok-text' }, 'Subiu de nível! ' + x.before + ' » ' + x.after) : el('div', { class: 'small muted' }, 'Nível ' + m.level + ' · XP ' + m.xp + '/' + xpToNext(m.level)),
          UI.hpBar(m.hpFrac, m.ko),
        ])]));
      }
    }
    if (!won) body.appendChild(el('p', { class: 'small' }, 'Seus monstros foram nocauteados (eles podem ser revividos). Cure a equipe na Base — é grátis — antes de explorar de novo.'));
    for (const nb of rw.newBonds || []) {
      const bt = BOND_TRAITS[nb.type];
      body.appendChild(el('div', { class: 'result-row' }, [el('span', { class: 'trait', style: { color: bt.color } }, bt.name), el('span', { class: 'small' }, nb.a + ' e ' + nb.b + ' lutaram juntos tantas vezes que se tornaram ' + bt.name + '! ' + bt.desc)]));
    }
    const summary = b.summary();
    const reacts = Object.entries(summary.stats.reactions).map(([k, v]) => REACTIONS.find((r) => r.id === k).name + ' ×' + v).join(', ');
    body.appendChild(el('p', { class: 'small muted' }, 'Duração ' + fmtTime(summary.time) + ' · Críticos ' + summary.stats.crits + ' · Esquivas ' + summary.stats.dodges + (summary.stats.joint ? ' · Ataques conjuntos ' + summary.stats.joint : '') + (reacts ? ' · Reações: ' + reacts : '')));
    const actions = [el('button', { class: 'btn primary', onclick: () => { m.close(); Screens.hub(); } }, 'Voltar ao mapa')];
    if (ctx.mode === 'wild') actions.unshift(el('button', { class: 'btn', onclick: () => { m.close(); Game.startWild(ctx.biomeId); } }, 'Explorar de novo'));
    body.appendChild(el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, actions));
    Screens.topbar();
    const m = UI.modal(body, { title: won ? 'Vitória!' : 'Derrota', narrow: true, closable: false });
  },

  // ---------------- Equipe ----------------
  team() {
    if (!Game.s) return Screens.title();
    Screens.current = 'team';
    Screens.topbar();
    const s = Game.s;
    const box = el('div', null, [el('h1', null, 'Equipe'), el('p', { class: 'muted' }, 'Até 3 monstros na equipe ativa; o resto fica na reserva. Toque em um monstro para ver a ficha e as ações.')]);
    const act = (name, args, done) => Game.act(async () => { await Game.cmd(name, args); if (done) done(); Screens.team(); });
    const actionsFor = (m) => {
      const inTeam = s.team.includes(m.id);
      const acts = [];
      if (inTeam) acts.push({ label: 'Mover para reserva', disabled: s.team.length <= 1, fn: () => act('team.move', { id: m.id, to: 'reserve' }) });
      else if (s.team.length < MAX_TEAM) acts.push({ label: 'Colocar na equipe', cls: 'primary', fn: () => act('team.move', { id: m.id, to: 'team' }) });
      else acts.push({ label: 'Trocar com...', cls: 'primary', fn: () => Screens.swapPicker(m) });
      acts.push({ label: 'Renomear', fn: async () => {
        const nm = await UI.prompt('Novo nome para ' + m.name + ':', m.name);
        if (nm && nm !== m.name) act('monster.rename', { id: m.id, name: nm });
      } });
      acts.push({ label: 'Libertar', cls: 'danger', disabled: Object.keys(s.monsters).length <= 1, fn: async () => {
        if (!(await UI.confirm('Libertar ' + m.name + '? Ele volta para a natureza e não pode ser recuperado.', 'Libertar', true))) return;
        act('monster.release', { id: m.id }, () => UI.toast(m.name + ' voltou para a natureza.'));
      } });
      return acts;
    };
    const card = (m) => UI.monsterCard(m, { onclick: () => UI.monsterDetail(m, Object.assign(Game.detailOpts(m), { actions: actionsFor(m) })), bonds: Game.bondsOf(m) });
    box.appendChild(el('div', { class: 'panel' }, [
      el('div', { class: 'row' }, [el('h2', { style: { margin: 0 } }, 'Equipe ativa (' + s.team.length + '/' + MAX_TEAM + ')'), el('div', { class: 'spacer' }),
        el('button', { class: 'btn small gold', onclick: () => Game.heal() }, 'Curar na Base')]),
      el('div', { class: 'grid cols-3 mgrid', style: { marginTop: '10px' } }, Game.teamMons().map(card)),
    ]));
    const res = Game.reserveMons();
    box.appendChild(el('div', { class: 'panel' }, [
      el('h2', null, 'Reserva (' + res.length + ')'),
      res.length ? el('div', { class: 'grid cols-3 mgrid' }, res.map(card)) : el('p', { class: 'muted' }, 'Nenhum monstro na reserva. Docilize monstros selvagens para aumentar sua coleção.'),
    ]));
    const st = s.stats;
    box.appendChild(el('p', { class: 'small muted', style: { marginTop: '10px' } }, 'Batalhas ' + st.battles + ' · Vitórias ' + st.wins + ' · Derrotas ' + st.losses + ' · Docilizados ' + st.docilized));
    UI.setScreen(box);
  },

  swapPicker(mon) {
    const body = el('div', null, [el('p', null, 'Trocar ' + mon.name + ' por qual monstro da equipe?')]);
    body.appendChild(el('div', { class: 'grid mgrid' }, Game.teamMons().map((t) => UI.monsterCard(t, { onclick: () => {
      m.close();
      Game.act(async () => { await Game.cmd('team.swap', { inId: mon.id, outId: t.id }); Screens.team(); });
    } }))));
    const m = UI.modal(body, { title: 'Trocar', narrow: true });
  },

  // ---------------- Loja ----------------
  shop() {
    Screens.current = 'shop';
    Screens.topbar();
    const s = Game.s;
    const box = el('div', null, [el('h1', null, 'Loja'), el('p', { class: 'muted' }, 'Poções de docilização. A chance final é a docilidade do monstro multiplicada pela eficácia da poção.')]);
    const grid = el('div', { class: 'grid cols-3' });
    for (const p of POTION_IDS) {
      const po = POTIONS[p];
      const buy = (n) => Game.act(async () => {
        await Game.cmd('shop.buy', { potion: p, qty: n });
        UI.toast('Comprou ' + n + 'x ' + po.name + '.');
        Screens.shop();
      });
      grid.appendChild(el('div', { class: 'panel' }, [
        el('div', { class: 'row' }, [el('span', { class: 'potion-dot', style: { background: po.color, width: '20px', height: '26px' } }), el('h2', { style: { margin: 0 } }, po.name)]),
        el('p', { class: 'small', style: { marginTop: '8px' } }, po.desc),
        el('p', { class: 'small' }, ['Preço: ', el('span', { class: 'gold-text' }, po.price + ' ouro'), ' · Você tem: ' + (s.potions[p] || 0)]),
        el('div', { class: 'btn-row' }, [
          el('button', { class: 'btn primary', disabled: s.gold < po.price || null, onclick: () => buy(1) }, 'Comprar 1'),
          el('button', { class: 'btn', disabled: s.gold < po.price * 5 || null, onclick: () => buy(5) }, 'Comprar 5'),
        ]),
      ]));
    }
    box.appendChild(grid);
    UI.setScreen(box);
  },

  // ---------------- Laboratório de Mutação ----------------
  lab(selId, pending) {
    const again = Screens.current === 'lab';   // escolhendo partes: a tela não volta para o topo
    Screens.current = 'lab';
    Screens.topbar();
    const s = Game.s;
    const all = Game.teamMons().concat(Game.reserveMons());
    const mon = Game.mon(selId) || all[0];
    const box = el('div', null, [el('h1', null, 'Loja de Mutação'), el('p', { class: 'muted' }, 'Troque uma parte do corpo por outra da mesma família. A habilidade daquela parte é sorteada de novo dentro do novo leque; trocar a parte especial muda o elemento.')]);
    // no celular a escolha vira uma fileira que rola para o lado
    const picker = el('div', { class: 'grid cols-3 mgrid picker' }, all.map((m) => UI.monsterCard(m, { selected: m === mon, onclick: () => Screens.lab(m.id) })));
    box.appendChild(el('div', { class: 'panel' }, [el('h2', null, 'Escolha o monstro'), picker]));
    if (!mon) { UI.setScreen(box); return; }
    const fam = FAMILIES[mon.family];
    const panel = el('div', { class: 'panel' });
    panel.appendChild(el('h2', null, mon.name + ' · ' + fam.name));
    const preview = pending ? JSON.parse(JSON.stringify(mon)) : null;
    if (preview) {
      preview.parts[pending.slot] = pending.idx;
      if (pending.slot === 'special') preview.element = fam.parts.special[pending.idx].element;
    }
    panel.appendChild(el('div', { class: 'row lab-preview' }, [
      el('div', { style: { textAlign: 'center' } }, [UI.spriteBox(mon, 3, 'sprite-big'), el('div', { class: 'tiny muted' }, 'ATUAL')]),
      preview ? el('div', { style: { textAlign: 'center' } }, [UI.spriteBox(preview, 3, 'sprite-big'), el('div', { class: 'tiny gold-text' }, 'PRÉVIA')]) : null,
    ]));
    for (const slot of PART_SLOTS) {
      const opts = fam.parts[slot];
      const row = el('div', { style: { marginTop: '10px' } }, [el('h3', { style: { marginBottom: '6px' } }, PART_SLOT_NAMES[slot] + (SLOT_ABILITY[slot] ? ' » ' + ({ basic: 'ataque básico', passive: 'passiva', special1: 'especial', special2: 'especial' })[SLOT_ABILITY[slot]] : ' » elemento'))]);
      const list = el('div', { class: 'row', style: { gap: '6px' } });
      opts.forEach((p, idx) => {
        const current = mon.parts[slot] === idx;
        const chosen = pending && pending.slot === slot && pending.idx === idx;
        const label = slot === 'special' ? p.name + ' (' + ELEMENTS[p.element].name + ')' : p.name;
        list.appendChild(el('div', {
          class: 'part-opt' + (current ? ' current' : '') + (chosen ? ' chosen' : ''),
          title: slot === 'special' ? 'Define o elemento' : 'Possíveis: ' + p.pool.map((a) => abilityName(ABILITIES[a], mon.element)).join(' ou '),
          onclick: () => { if (!current) Screens.lab(mon.id, { slot, idx }); },
        }, label));
      });
      row.appendChild(list);
      panel.appendChild(row);
    }
    let confirmBox = null;
    if (pending) {
      const p = fam.parts[pending.slot][pending.idx];
      const cost = mutationCost(mon, pending.slot);
      const info = pending.slot === 'special'
        ? 'Novo elemento: ' + ELEMENTS[p.element].name + '. As habilidades elementais passam a usar esse elemento.'
        : 'Nova habilidade sorteada entre: ' + p.pool.map((a) => abilityName(ABILITIES[a], mon.element)).join(' ou ') + '. (Atual: ' + abilityName(ABILITIES[mon.abilities[SLOT_ABILITY[pending.slot]]], mon.element) + ')';
      confirmBox = el('div', { class: 'panel', style: { marginTop: '12px', background: '#16263a' } }, [
        el('p', null, 'Trocar ' + PART_SLOT_NAMES[pending.slot].toLowerCase() + ' por "' + p.name + '"'),
        el('p', { class: 'small' }, info),
        el('p', null, ['Custo: ', el('span', { class: 'gold-text' }, cost + ' ouro'), ' (você tem ' + s.gold + ')']),
        el('div', { class: 'btn-row' }, [
          el('button', { class: 'btn primary', disabled: s.gold < cost || null, onclick: () => Game.act(async () => {
            await Game.cmd('lab.mutate', { id: mon.id, slot: pending.slot, idx: pending.idx });
            UI.toast(mon.name + ' sofreu uma mutação!');
            Screens.lab(mon.id);
          }) }, 'Aplicar mutação'),
          el('button', { class: 'btn', onclick: () => Screens.lab(mon.id) }, 'Cancelar'),
        ]),
      ]);
      panel.appendChild(confirmBox);
    }
    panel.appendChild(el('h3', { style: { marginTop: '12px' } }, 'Habilidades atuais'));
    panel.appendChild(UI.abilityList(mon));
    box.appendChild(panel);
    UI.setScreen(box, { keepScroll: again });
    // fileira do celular: o monstro escolhido fica visível; a confirmação da troca aparece na tela
    const sel = picker.querySelector('.mcard.selected');
    if (sel && picker.scrollWidth > picker.clientWidth) picker.scrollLeft = sel.offsetLeft - picker.offsetLeft - (picker.clientWidth - sel.offsetWidth) / 2;
    if (confirmBox && confirmBox.scrollIntoView) confirmBox.scrollIntoView({ block: 'nearest' });
  },

  // ---------------- Menu ("Mais" no celular) ----------------
  more() {
    const s = Game.s;
    const items = [];
    const add = (label, fn, cls) => items.push(el('button', { class: 'btn block ' + (cls || ''), onclick: () => { m.close(); fn(); } }, label));
    if (s) {
      add('Curar na Base', () => Screens.heal(), 'gold');
      items.push(el('div', { class: 'note' }, 'Vida e nocautes continuam depois das batalhas. A cura na Base é grátis.'));
    }
    if (Game.config.dev) add('Arena de Testes', () => Screens.sandbox());
    add('Como jogar', () => Screens.help());
    items.push(el('div', { class: 'menu-sep' }));
    items.push(el('button', { class: 'btn block primary' + (PWA.canInstall() ? '' : ' hidden'), 'data-install': '', onclick: () => { m.close(); PWA.install(); } }, 'Instalar app'));
    if (PWA.canFullscreen()) add(PWA.isFullscreen() ? 'Sair da tela cheia' : 'Tela cheia', () => PWA.toggleFullscreen());
    add('Tela inicial', () => Screens.title());
    if (Game.account) add('Sair da conta', () => Game.act(() => Game.logout()));
    if (s) {
      add('Apagar progresso', async () => {
        if (!(await UI.confirm('Apagar todo o progresso desta conta no servidor? Você volta à escolha do primeiro monstro. Esta ação não pode ser desfeita.', 'Apagar', true))) return;
        Game.act(async () => { await Game.cmd('account.reset'); Screens.starter(); });
      }, 'danger');
    }
    items.push(el('p', { class: 'small muted', style: { margin: '6px 0 0' } }, 'O progresso fica salvo no servidor, na sua conta'
      + (Game.account ? ' (' + Game.account.username + ')' : '') + '. Beast Arena v' + GAME_VERSION + '.'));
    const m = UI.modal(el('div', { class: 'menu-list' }, items), { title: 'Menu', narrow: true });
  },

  // ---------------- Ajuda ----------------
  help() {
    Screens.current = 'help';
    if (Game.s) Screens.topbar(); else UI.hideChrome();
    const reactionItems = REACTIONS.map((r) => el('li', null, [el('b', { style: { fontWeight: 'normal', color: ELEMENTS[r.trigger].color } }, r.name + ': '), r.desc]));
    const traitItems = TRAIT_IDS.map((t) => el('li', null, [el('span', { class: 'trait', style: { color: TRAITS[t].color } }, TRAITS[t].name), ' ' + TRAITS[t].desc]));
    const statItems = STAT_KEYS.map((k) => el('li', null, STAT_DEFS[k].name + ': ' + ({
      hp: 'se chegar a 0 o monstro é nocauteado (pode ser revivido).',
      enRegen: 'quanta energia o monstro ganha por segundo.',
      castSpd: 'reduz o tempo de conjuração das habilidades (não a duração dos efeitos).',
      atkSpd: 'ataques básicos por segundo com um alvo no alcance (cada básico gasta um pouco de energia).',
      moveSpd: 'rapidez na arena; monstros rápidos esquivam melhor de ataques lentos.',
      elem: 'escala o dano elemental.',
      str: 'escala o dano físico e a força de empurrões/arremessos.',
      def: '% a menos de dano físico recebido.',
      edef: '% a menos de dano elemental recebido.',
      crit: 'chance de acerto crítico (+25% de dano e efeito especial da habilidade).',
    })[k]));
    const box = el('div', { class: 'panel help' }, [
      el('h1', null, 'Como jogar'),
      el('p', null, 'Beast Arena é um auto battler: você monta a equipe (1 a 3 monstros) e as batalhas acontecem sozinhas. Cada monstro decide o que fazer de acordo com os seus traços, energia, habilidades e o cenário.'),
      el('h3', null, 'Ciclo principal'),
      el('ul', null, [
        el('li', null, 'Explore locais do Mapa para enfrentar monstros selvagens (sempre 1) ou desafie treinadores (1 a 3 monstros).'),
        el('li', null, 'Vença um selvagem e use uma poção para tentar a docilização. Se ele recusar, a luta recomeça com ele a 15% da vida. Repita até conseguir ou acabarem as poções.'),
        el('li', null, 'Vitórias dão experiência (dividida entre quem lutou) e ouro. Níveis vão de 1 a 100 e nenhum atributo passa do teto da família.'),
        el('li', null, 'Vida e nocautes continuam após a batalha. Cure a equipe na Base (grátis).'),
        el('li', null, 'Na Loja de Mutação você troca partes do corpo — e com elas as habilidades ou o elemento.'),
      ]),
      el('h3', null, 'Jogo online'),
      el('p', null, 'O Beast Arena roda no servidor: é ele que sorteia os monstros, decide cada luta, a docilização e as recompensas e guarda o progresso na sua conta. O aparelho mostra a luta que o servidor decidiu, por isso o jogo precisa de internet e é igual para todos.'),
      el('h3', null, 'Energia e habilidades'),
      el('p', null, 'Cada monstro tem 4 habilidades definidas pelas partes do corpo: ataque básico (braços), passiva (corpo) e dois especiais (cabeça e pernas/cauda). A energia sobe com o tempo; quando atinge o custo do especial planejado, ele é conjurado. Movimentar-se e usar o cenário não gasta energia.'),
      el('h3', null, 'Atributos'),
      el('ul', null, statItems.concat([el('li', null, 'Tamanho: quanto maior, mais fácil causar e receber críticos; também aumenta o peso e aparece no visual.'), el('li', null, 'Peso: dificulta ser empurrado ou arremessado.')])),
      el('h3', null, 'Elementos e reações'),
      el('p', null, 'Não existe vantagem de tipo: o elemento só habilita os efeitos das habilidades elementais. Golpes de Água deixam o alvo Molhado, de Eletricidade deixam Eletrizado e de Terra deixam Enlameado. Combinar elementos causa reações:'),
      el('ul', null, reactionItems),
      el('h3', null, 'Traços de personalidade'),
      el('ul', null, traitItems),
      el('h3', null, 'Vínculos'),
      el('p', null, 'Monstros que lutam juntos muitas vezes (a partir de ' + BOND_TUNING.battlesToBond + ' batalhas) podem virar Companheiros (5x mais ataques conjuntos em momentos-chave) ou Apaixonados (se um cair, o outro se enfurece).'),
      el('h3', null, 'Cenário'),
      el('p', null, 'Cada local tem objetos e zonas próprios: pedras e caixotes para arremessar, abóboras que curam, cristais e cogumelos que dão energia, arbustos que protegem de projéteis, rochas vulcânicas que explodem, para-raios, poças de água, lama, lava e fontes curativas. Monstros Agitados usam muito mais o cenário.'),
      el('h3', null, 'Na batalha'),
      el('p', null, 'Pausar, velocidade (1x, 2x, 4x), Detalhes (próxima habilidade e energia de cada monstro) e Pular (resolve a luta na hora) ficam logo abaixo da arena.'),
      el('p', { class: 'keys-only' }, ['Teclado: ', el('span', { class: 'kbd' }, 'ESPAÇO'), ' pausar · ', el('span', { class: 'kbd' }, '1'), ' ', el('span', { class: 'kbd' }, '2'), ' ', el('span', { class: 'kbd' }, '3'), ' velocidade · ', el('span', { class: 'kbd' }, 'D'), ' detalhes']),
      el('h3', null, 'No celular'),
      el('ul', null, [
        el('li', null, 'Deite o celular durante a luta para ver a arena maior.'),
        el('li', null, 'O botão voltar do aparelho fecha a janela aberta ou volta ao Mapa.'),
        el('li', null, 'Instale o jogo (Menu » Instalar app ou, no iPhone, Compartilhar » Adicionar à Tela de Início) para abrir pelo ícone, em tela cheia.'),
      ]),
      el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [el('button', { class: 'btn', onclick: () => (Game.s ? Screens.hub() : Screens.title()) }, 'Voltar')]),
    ]);
    UI.setScreen(box);
  },

  // ---------------- Arena de Testes ----------------
  sandboxState: null,
  sandbox() {
    if (!Game.config.dev) return Game.s ? Screens.hub() : Screens.title();
    Screens.current = 'sandbox';
    if (Game.s) Screens.topbar(); else UI.hideChrome();
    const st = this.sandboxState || (this.sandboxState = {
      A: { source: 'random', size: 3, level: 10, family: 'any', element: 'any', trait: 'any' },
      B: { source: 'random', size: 3, level: 10, family: 'any', element: 'any', trait: 'any' },
      biome: 'forest', bond: 'none', teams: null, sim: null,
    });
    const box = el('div', null, [
      el('h1', null, 'Arena de Testes'),
      el('p', { class: 'muted' }, 'Ferramenta de desenvolvimento (servidor em modo dev). Monte duas equipes (aleatórias ou filtradas), assista à luta ou simule muitas batalhas no servidor para testar o balanceamento. Nada aqui afeta o seu progresso.'),
    ]);
    const sel = (value, options, onchange) => {
      const s = el('select', { onchange: (e) => onchange(e.target.value) }, options.map(([v, label]) => el('option', { value: v, selected: v === value ? true : null }, label)));
      return s;
    };
    const famOpts = [['any', 'Qualquer']].concat(FAMILY_IDS.map((f) => [f, FAMILIES[f].plural]));
    const elOpts = [['any', 'Qualquer']].concat(ELEMENT_IDS.map((e) => [e, ELEMENTS[e].name]));
    const trOpts = [['any', 'Qualquer']].concat(TRAIT_IDS.map((t) => [t, TRAITS[t].name]));
    const sideForm = (key, label) => {
      const cfg = st[key];
      const srcOpts = [['random', 'Aleatória']];
      if (key === 'A' && Game.s) srcOpts.push(['mine', 'Minha equipe (cópia)']);
      const lvl = el('input', { type: 'number', min: '1', max: '100', value: String(cfg.level), onchange: (e) => { cfg.level = clamp(parseInt(e.target.value, 10) || 1, 1, 100); e.target.value = cfg.level; } });
      return el('div', { class: 'panel' }, [
        el('h2', null, label),
        el('div', { class: 'form-grid' }, [
          el('span', null, 'Equipe'), sel(cfg.source, srcOpts, (v) => { cfg.source = v; }),
          el('span', null, 'Tamanho'), sel(String(cfg.size), [['1', '1'], ['2', '2'], ['3', '3']], (v) => { cfg.size = parseInt(v, 10); }),
          el('span', null, 'Nível'), lvl,
          el('span', null, 'Família'), sel(cfg.family, famOpts, (v) => { cfg.family = v; }),
          el('span', null, 'Elemento'), sel(cfg.element, elOpts, (v) => { cfg.element = v; }),
          el('span', null, 'Traço'), sel(cfg.trait, trOpts, (v) => { cfg.trait = v; }),
        ]),
      ]);
    };
    box.appendChild(el('div', { class: 'grid cols-2' }, [sideForm('A', 'Lado A (azul)'), sideForm('B', 'Lado B (vermelho)')]));
    box.appendChild(el('div', { class: 'panel' }, [
      el('div', { class: 'form-grid', style: { maxWidth: '520px' } }, [
        el('span', null, 'Arena'), sel(st.biome, BIOME_IDS.map((b) => [b, BIOMES[b].name]), (v) => { st.biome = v; }),
        el('span', { title: 'Entre os 2 primeiros monstros do Lado A' }, 'Vínculo (Lado A)'), sel(st.bond, [['none', 'Nenhum'], ['companions', 'Companheiros'], ['lovers', 'Apaixonados']], (v) => { st.bond = v; }),
      ]),
      el('div', { class: 'btn-row', style: { marginTop: '10px' } }, [
        el('button', { class: 'btn', onclick: () => Game.act(async () => { await this.sandboxGenerate(); Screens.sandbox(); }) }, 'Gerar equipes'),
        el('button', { class: 'btn primary', onclick: () => Game.act(async () => { if (!st.teams) await this.sandboxGenerate(); await this.sandboxWatch(); }) }, 'Assistir batalha'),
        el('button', { class: 'btn', onclick: () => Game.act(async () => { if (!st.teams) await this.sandboxGenerate(); await this.sandboxSim(100); }) }, 'Simular 100x (mesmas equipes)'),
        el('button', { class: 'btn', onclick: () => Game.act(() => this.sandboxSim(200, true)), title: 'Equipes novas a cada luta' }, 'Simular 200x (equipes novas)'),
      ]),
    ]));
    if (st.teams) {
      const mk = (list) => el('div', { class: 'grid cols-3 mgrid' }, list.map((m) => UI.monsterCard(m, { hideHp: true })));
      box.appendChild(el('div', { class: 'grid cols-2', style: { marginTop: '12px' } }, [
        el('div', { class: 'panel' }, [el('h2', null, 'Lado A'), mk(st.teams.A)]),
        el('div', { class: 'panel' }, [el('h2', null, 'Lado B'), mk(st.teams.B)]),
      ]));
    }
    if (st.sim) box.appendChild(this.sandboxSimView(st.sim));
    box.appendChild(el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [el('button', { class: 'btn', onclick: () => (Game.s ? Screens.hub() : Screens.title()) }, 'Voltar')]));
    UI.setScreen(box);
  },

  // equipes geradas pelo servidor
  async sandboxGenerate() {
    const st = this.sandboxState;
    const r = await Net.cmd('dev.sandbox.teams', { A: st.A, B: st.B });
    st.teams = { A: r.A, B: r.B };
    st.sim = null;
  },

  async sandboxWatch() {
    const st = this.sandboxState;
    const r = await Net.cmd('dev.sandbox.watch', { A: st.teams.A, B: st.teams.B, biome: st.biome, bond: st.bond });
    const battle = new Battle(JSON.parse(JSON.stringify(r.setup)));
    Screens.current = 'battle';
    BattleView.start(battle, {
      title: 'Arena de Testes · ' + BIOMES[st.biome].name,
      rightLabel: () => 'ARENA DE TESTES',
      playerTrainerSeed: Game.s ? Game.s.trainerSeed : 7,
      onEnd: (b) => {
        const sm = b.summary();
        const reacts = Object.entries(sm.stats.reactions).map(([k, v]) => REACTIONS.find((x) => x.id === k).name + ' ×' + v).join(', ') || 'nenhuma';
        const rows = sm.fighters.map((f) => el('tr', null, [
          el('td', { style: { color: f.side === 0 ? '#5fd4ff' : '#ff6b6b' } }, f.name),
          el('td', null, Math.round(f.stats.dmgDealt)), el('td', null, Math.round(f.stats.dmgTaken)), el('td', null, Math.round(f.stats.healed)),
          el('td', null, f.stats.crits), el('td', null, f.stats.dodges), el('td', null, f.ko ? 'K.O.' : Math.round(f.hpFrac * 100) + '%'),
        ]));
        const body = el('div', null, [
          el('p', null, (b.winner === 0 ? 'Lado A venceu' : 'Lado B venceu') + ' em ' + fmtTime(sm.time) + (b.endReason === 'time' ? ' (por tempo)' : '') + '.'),
          el('p', { class: 'small muted' }, 'Reações: ' + reacts + ' · Ataques conjuntos: ' + sm.stats.joint + ' · Usos do cenário: ' + sm.stats.propUses),
          el('div', { class: 'table-scroll' }, el('table', { class: 'sim-table' }, [el('tr', null, ['Monstro', 'Dano', 'Recebido', 'Cura', 'Críticos', 'Esquivas', 'Final'].map((h) => el('th', null, h))), ...rows])),
          el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, [
            el('button', { class: 'btn', onclick: () => { m.close(); Game.act(() => this.sandboxWatch()); } }, 'Assistir de novo'),
            el('button', { class: 'btn primary', onclick: () => { m.close(); Screens.sandbox(); } }, 'Voltar à Arena de Testes'),
          ]),
        ]);
        const m = UI.modal(body, { title: 'Resultado', closable: false });
      },
    });
  },

  // simulação em massa no servidor
  async sandboxSim(n, fresh) {
    const st = this.sandboxState;
    const wait = UI.modal(el('p', null, 'Simulando ' + n + ' batalhas no servidor...'), { title: 'Simulação', narrow: true, closable: false });
    try {
      const r = await Net.cmd('dev.sandbox.simulate', { n, fresh: !!fresh, biome: st.biome, bond: st.bond, A: st.A, B: st.B, teamA: st.teams && st.teams.A, teamB: st.teams && st.teams.B });
      st.sim = r.sim;
    } finally { wait.close(); }
    Screens.sandbox();
  },

  sandboxSimView(r) {
    const per = (v) => (v / r.n).toFixed(2);
    const reactRows = REACTIONS.map((x) => el('tr', null, [el('td', null, x.name), el('td', null, per(r.reactions[x.id] || 0))]));
    const top = Object.entries(r.uses).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => ABILITIES[k].name + ' ' + per(v));
    const famRows = Object.keys(r.famGames).sort().map((f) => el('tr', null, [el('td', null, FAMILIES[f].plural), el('td', null, r.famGames[f]), el('td', null, ((r.famWins[f] || 0) / r.famGames[f] * 100).toFixed(0) + '%')]));
    return el('div', { class: 'panel', style: { marginTop: '12px' } }, [
      el('h2', null, 'Resultado de ' + r.n + ' simulações' + (r.fresh ? ' (equipes novas a cada luta)' : '')),
      el('p', null, 'Vitórias do Lado A: ' + (r.winsA / r.n * 100).toFixed(1) + '% · Lado B: ' + ((r.n - r.winsA) / r.n * 100).toFixed(1) + '%'),
      el('p', { class: 'small' }, 'Duração média ' + (r.time / r.n).toFixed(1) + 's · Por batalha: críticos ' + per(r.crits) + ', esquivas ' + per(r.dodges) + ', ataques conjuntos ' + per(r.joint) + ', usos do cenário ' + per(r.props) + (r.timeouts ? ' · Tempo esgotado: ' + r.timeouts : '')),
      el('div', { class: 'grid cols-2' }, [
        el('div', null, [el('h3', null, 'Reações por batalha'), el('table', { class: 'sim-table' }, reactRows)]),
        r.fresh ? el('div', null, [el('h3', null, 'Vitórias por família'), el('table', { class: 'sim-table' }, [el('tr', null, [el('th', null, 'Família'), el('th', null, 'Lutas'), el('th', null, 'Vitórias')]), ...famRows])]) : null,
      ]),
      el('h3', { style: { marginTop: '8px' } }, 'Habilidades mais usadas (por batalha)'),
      el('p', { class: 'small' }, top.join(' · ')),
    ]);
  },
};
