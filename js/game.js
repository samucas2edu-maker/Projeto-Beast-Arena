'use strict';
// =============================================================
// Estado do jogo (espelho do servidor) e todas as telas/fluxos.
// O servidor é a autoridade: gera os monstros, decide as lutas, as
// docilizações e as recompensas, controla o mundo e guarda o
// progresso. O aparelho só mostra o estado recebido e envia pedidos
// (Net.cmd para comandos, World para o mundo em tempo real).
// =============================================================

const GAME_VERSION = '0.40.1';
const MAX_TEAM = 3;

const Game = {
  s: null,          // estado do jogador vindo do servidor (null = ainda sem jogo)
  account: null,    // { username }
  character: null,  // { name, look } — personagem do jogador
  quests: [],       // diário de missões (servidor)
  events: null,     // eventos de agora (events.list): o aviso no menu do canto do mapa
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
      // volta do login com o Google: troca o código de uso único pela sessão (a conta nasce na primeira vez);
      // a volta do vínculo (convidado, modo=vincular) entrega o código com a sessão do convidado
      const back = this.authReturn();
      const linking = !!(back && back.mode === 'vincular');
      let created = null;
      if (back && back.code && !linking) {
        try { created = (await Net.googleFinish(back.code)).created; }
        catch (e) { if (e.kind === 'offline') throw e; UI.toast(e.message, 'warn', 5000); }
      } else if (back && back.err) UI.toast(this.AUTH_ERRORS[back.err] || 'Não deu para entrar. Tente de novo.', 'warn', 5000);
      if (Net.token) await this.loadMe();
      this.initWorld();
      if (linking && back.code) {
        Screens.title();
        await this.finishLink(back.code);
        if (this.account) this.continueGame();
        return;
      }
      // acabou de entrar: segue direto (personagem, primeiro monstro ou o mundo)
      if (created !== null && this.account) { this.welcome(created); this.continueGame(); return; }
      Screens.title();
    } catch (e) {
      if (e.kind === 'auth') { this.account = null; this.s = null; this.character = null; Screens.title(); return; }
      Screens.offline(() => this.boot());
    }
  },

  // ---------- entrar (v0.40: conta Google ou convidado; server/google.js) ----------
  // o servidor leva à página da Google e volta para cá com ?auth=<código> (ou ?auth_erro=<motivo>)
  googleLogin() {
    if (!this.config.google) { UI.toast(this.AUTH_ERRORS.config, 'warn', 5000); return; }
    Net.googleStart('login');
  },
  AUTH_ERRORS: {
    cancelado: 'Login cancelado.',
    sessao: 'O login com o Google expirou ou foi aberto em outra aba. Tente de novo.',
    google: 'A Google não confirmou o login. Tente de novo.',
    limite: 'Muitas tentativas. Espere alguns minutos.',
    config: 'O login com o Google ainda não está configurado neste servidor.',
    vinculo: 'O vínculo com a conta Google expirou. Tente de novo em Mais › Conta.',
  },
  // lê e tira do endereço a volta do login (o código vale uma vez só e por 2 minutos); mode: 'vincular' na volta do vínculo
  authReturn() {
    let q;
    try { q = new URLSearchParams(location.search); } catch (e) { return null; }
    const code = q.get('auth'), err = q.get('auth_erro'), mode = q.get('modo');
    if (!code && !err) return null;
    q.delete('auth');
    q.delete('auth_erro');
    q.delete('modo');
    try { history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash); } catch (e) { /* ignora */ }
    return { code, err, mode };
  },

  // ---------- conta de convidado (v0.40) ----------
  // joga sem a conta Google; até vincular uma: sem compras, sem conversar, sem trocas e sem Mercado (o servidor
  // confere), e o progresso só volta neste aparelho (convidado sem jogar há 90 dias é apagado)
  isGuest() { return !!(this.account && this.account.guest); },
  async playAsGuest() {
    await Net.guest();
    await this.loadMe();
    UI.toast('Bem-vindo! Você está jogando como convidado: vincule sua conta Google em Mais › Conta para não perder o progresso.', 'ok', 6000);
    this.continueGame();
  },
  // vincular a conta Google (convidado): vai à página da Google e volta (Game.boot -> finishLink)
  linkGoogle() {
    if (!this.config.google) { UI.toast(this.AUTH_ERRORS.config, 'warn', 5000); return undefined; }
    return this.act(() => Net.linkStart());
  },
  // aviso com o botão de vincular: what = o que o convidado tentou (vem do servidor, ex.: "Vincule sua conta Google para comprar.")
  linkPrompt(text) {
    if (!this.isGuest()) { if (text) UI.toast(text, 'warn'); return; }
    let m = null;
    const body = el('div', null, [
      el('p', null, text || 'Vincule sua conta Google para não perder o progresso.'),
      el('p', { class: 'small muted' }, 'Com a conta Google vinculada, o seu progresso fica salvo nela (e volta em qualquer aparelho), e você pode comprar, conversar, trocar e usar o Mercado. O jogo recebe da Google só o identificador da conta: nada de e-mail, nome ou foto.'),
      el('div', { class: 'btn-row', style: { marginTop: '12px', justifyContent: 'flex-end', flexWrap: 'wrap' } }, [
        el('button', { class: 'btn', onclick: () => m.close() }, 'Agora não'),
        Screens.googleButton(() => { m.close(); this.linkGoogle(); }, 'Continuar com o Google'),
      ]),
    ]);
    m = UI.modal(body, { title: 'Vincular conta Google', narrow: true });
  },
  // a volta do vínculo: liga a conta Google a este convidado; se ela já tem outra conta no jogo, oferece trocar para ela
  async finishLink(code) {
    if (!Net.token) { UI.toast('A sessão de convidado deste aparelho acabou: entre com a conta Google.', 'warn', 6000); return; }
    try {
      await Net.linkFinish(code);
      await this.loadMe();
      Sound.play('level');
      UI.toast('Conta Google vinculada! O seu progresso agora fica salvo nela.', 'ok', 5000);
    } catch (e) {
      if (e.kind === 'offline') { UI.toast(e.message, 'bad', 5000); return; }
      const c = e.data && e.data.conflict;
      if (c && e.data.switchCode) {
        const who = c.name ? 'do personagem ' + c.name : 'de outra conta do jogo';
        const me = this.character ? this.character.name : 'este convidado';
        const ok = await UI.confirm('Essa conta Google já é ' + who + '. Entrar nela? As contas não se juntam: o progresso de ' + me
          + ' fica sem vínculo e é apagado depois de 90 dias sem jogar.', 'Entrar na conta Google', true);
        if (!ok) { UI.toast('Nada mudou: você continua jogando como convidado.', 'warn', 4500); return; }
        try {
          World.stop();
          await Net.googleFinish(e.data.switchCode);
          await this.loadMe();
          this.welcome(false);
        } catch (e2) { this.fail(e2); }
        return;
      }
      this.fail(e);
    }
  },
  // uma vez por conta neste aparelho: depois do prólogo (missão "Primeiros passos"), lembra o convidado de vincular
  maybeLinkNudge() {
    if (!this.isGuest() || Screens.current !== 'world') return;
    if (!(this.quests || []).some((q) => q.id === 'primeiros_passos' && q.done)) return;
    const key = 'beastArena.vinculo.' + this.account.username;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (e) { return; }
    this.linkPrompt('Você terminou o prólogo! Vincule sua conta Google para não perder o progresso se trocar de celular ou limpar os dados do navegador.');
  },
  // a conta, o personagem e o jogo, do servidor
  async loadMe() {
    const me = await Net.me();
    this.account = me.account;
    this.character = me.character || null;
    this.s = me.state && me.state.phase === 'playing' ? me.state : null;
  },
  welcome(created) {
    UI.toast(created ? 'Conta criada! Agora crie o seu personagem.' : 'Bem-vindo de volta' + (this.character ? ', ' + this.character.name : '') + '!');
  },

  // ação do jogador: um pedido de cada vez (evita toque duplo); erros viram aviso na tela
  async act(fn) {
    if (this._busy) return undefined;
    this._busy++;
    // v0.37: a tela redesenhada depois da ação (comprar, mover monstro...) não volta para o topo
    UI.keepScrollOf(Screens.current);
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
    Sound.play('error');
    if (!(e instanceof NetError)) { console.error(e); UI.toast('Erro: ' + (e && e.message ? e.message : e), 'bad'); return; }
    if (e.kind === 'auth') { World.stop(); this.account = null; this.s = null; this.character = null; UI.toast(e.message, 'warn'); Screens.login(); return; }
    if (e.kind === 'offline') { UI.toast(e.message, 'bad', 4000); return; }
    // convidado tentando o que só vale com a conta Google (comprar, Mercado): oferece vincular
    if (e.need === 'link') { this.linkPrompt(e.message); return; }
    UI.toast(e.message, 'bad', 3200);
  },
  // envia um comando e guarda o estado devolvido pelo servidor
  async cmd(name, args) {
    const r = await Net.cmd(name, args);
    if ('state' in r) this.s = r.state && r.state.phase === 'playing' ? r.state : null;
    return r;
  },
  // o progresso mudou no servidor por fora (mercado, compra): busca de novo e atualiza o cabeçalho
  async refreshState() {
    await this.cmd('state');
    if (Screens.current !== 'battle') Screens.topbar();
  },

  async logout() {
    // convidado: sem a conta Google vinculada, sair perde o caminho de volta para este progresso
    if (this.isGuest() && !(await UI.confirm('Você está jogando como convidado. Ao sair, só dá para voltar a este progresso se vincular uma conta Google antes (Mais › Conta). Sair mesmo assim?', 'Sair mesmo assim', true))) return;
    World.stop();
    await Net.logout();
    this.account = null;
    this.s = null;
    this.character = null;
    this.quests = [];
    Screens.title();
  },
  // próximo passo depois de entrar: personagem -> primeiro monstro -> mundo
  continueGame() {
    if (!this.character) return Screens.character();
    if (!this.s) return Screens.starter();
    return Screens.world();
  },

  // ---------- consultas (só leitura do estado recebido) ----------
  mon(id) { return this.s && Object.prototype.hasOwnProperty.call(this.s.monsters, id) ? this.s.monsters[id] : null; },
  teamMons() { return this.s ? this.s.team.map((id) => this.s.monsters[id]).filter(Boolean) : []; },
  reserveMons() { return this.s ? this.s.reserve.map((id) => this.s.monsters[id]).filter(Boolean) : []; },
  potionCount() { return this.s ? WILD_POTION_IDS.reduce((n, p) => n + (this.s.potions[p] || 0), 0) : 0; },   // poções para selvagens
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

  // ---------- eventos (v0.31) ----------
  async refreshEvents() {
    if (!this.s) return;
    try { const r = await Net.cmd('events.list'); this.events = r.events || []; } catch (e) { /* tenta de novo depois */ }
    if (WorldView.isMounted()) WorldView.refreshEventsBadge();
  },
  // o servidor mandou a visão de um evento: atualiza o resumo (nível, prêmios, minhocas) e o aviso
  setEvent(ev) {
    if (!ev) return;
    if (!this.events) this.events = [];
    const i = this.events.findIndex((e) => e.id === ev.id);
    const sum = { id: ev.id, name: ev.name, kind: ev.kind, desc: ev.desc, active: true, start: ev.start, end: ev.end, edition: ev.edition, pts: ev.pts, perTier: ev.perTier, tier: ev.tier, tiers: ev.tiers, premium: ev.premium, claimable: ev.claimable, worms: ev.worms };
    if (i >= 0) this.events[i] = sum; else this.events.push(sum);
    if (WorldView.isMounted()) WorldView.refreshEventsBadge();
  },
  // aviso no menu do canto: algum evento com prêmio para pegar, com minhoca para pescar ou a caçada de hoje por fazer
  eventsAlert() { return (this.events || []).some((e) => e.active && (e.claimable > 0 || (e.kind === 'pesca' && e.worms > 0) || (e.kind === 'cacada' && e.hunt && !e.hunt.done))); },

  // ---------- missões ----------
  async refreshQuests() {
    if (!this.s) return;
    try { const r = await Net.cmd('quests.log'); this.quests = r.quests || []; } catch (e) { /* tenta de novo depois */ }
    if (WorldView.isMounted()) WorldView.refreshQuest();
    this.maybeLinkNudge();
  },
  // missão acompanhada na tela do mundo: a escolhida (trackId: "Seguir a seta" da Caçada), senão a principal ativa,
  // senão a mais recente
  trackId: null,
  trackedQuest() {
    const active = this.quests.filter((q) => !q.done);
    const pick = this.trackId ? active.find((q) => q.id === this.trackId) : null;
    return pick || active.find((q) => q.main) || active[0] || null;
  },
  // NPCs que alguma missão ativa pede para visitar (ganham um "!" no mapa)
  questTargets() {
    const set = new Set();
    for (const q of this.quests) if (!q.done && q.target && q.target.npc) set.add(q.target.npc);
    return set;
  },
  notes(list) {
    for (const n of list || []) UI.toast(n, n.startsWith('Missão concluída') || n.startsWith('Conquista') ? 'ok' : undefined, 4200);
    if ((list || []).some((n) => n.startsWith('Conquista') || n.startsWith('Missão concluída'))) Sound.play('level');
    if (list && list.length) this.refreshQuests();
  },

  // ---------- mundo ----------
  initWorld() {
    if (this._worldReady) return;
    this._worldReady = true;
    World.on('status', () => WorldView.refreshHud());
    World.on('map', (m) => {
      WorldView.warm();
      WorldView.refreshHud();
      if (World.map && Screens.current === 'world') Sound.music(Music.mapSong(World.map));
      // a seta da missão depende do mapa em que se está: o servidor refaz o caminho
      clearTimeout(this._questMapT);
      this._questMapT = setTimeout(() => this.refreshQuests(), 250);
      if (m.first && World.map && Screens.current === 'world') UI.toast(World.map.name + (World.map.private ? ' · só você e o seu grupo aqui dentro' : World.channels > 1 ? ' · canal ' + World.channel : ''));
      if (m.first && World.map && World.map.challenge && Screens.current === 'world') UI.toast('Ilha dos Desafios: só o líder do grupo começa as lutas, e quem estiver perto dele luta junto.', 'ok', 5500);
      if (World.map && Screens.current === 'world') {
        Tips.maybe('mundo');
        if (Game.trackedQuest()) Tips.maybe('missao');
        if (!World.map.safe) Tips.maybe('selvagem');
      }
    });
    World.on('chat', () => WorldView.refreshChat());
    World.on('poof', (e) => WorldView.poof(e));
    World.on('err', (text) => UI.toast(text, 'warn'));
    // convidado tentando conversar ou trocar: oferece vincular a conta Google
    World.on('needLink', (text) => this.linkPrompt(text));
    World.on('note', (m) => { this.notes(m.notes); if (m.refresh) this.cmd('state').then(() => Screens.topbar()).catch(() => {}); });
    World.on('arrived', (npcId) => { if (Screens.current === 'world') this.talk(npcId); });
    World.on('encounter', (m) => this.onEncounter(m));
    World.on('boss', (m) => Screens.refreshBossPanel(m.id));
    World.on('bossFight', (m) => this.onBossFight(m));
    World.on('challengeFight', (m) => this.onChallengeFight(m));
    // profissões: coleta no mapa (o servidor decide; a tela só avisa)
    World.on('gatherStart', () => { Sound.play('ui'); Tips.maybe('coleta'); });
    World.on('gathered', (m) => this.onGathered(m));
    World.on('gatherStop', (m) => UI.toast(m.text, 'warn'));
    World.on('nodeGone', (n) => WorldView.poof(n));
    Social.bind();
    World.on('bye', (b) => {
      if (b.reason === 'version') { location.reload(); return; }
      if (b.reason === 'auth' || b.reason === 'ban' || b.reason === 'deleted') { World.stop(); this.account = null; this.s = null; Net.setToken(null); UI.toast(b.text, 'warn', 6000); Screens.login(); return; }
      if (b.reason === 'setup' || b.reason === 'reset') { this.continueGame(); return; }
      if (b.reason === 'rename') {
        UI.toast(b.text, 'warn', 6000);
        Net.me().then((me) => { this.character = me.character || null; World.start(); }).catch(() => {});
        return;
      }
      if (b.reason === 'restart') { UI.toast(b.text, 'warn', 4000); setTimeout(() => { if (World.wanted) World.start(); }, 4000); return; }
      UI.toast(b.text || 'Desconectado do mundo.', 'warn', 5000);
    });
    setInterval(() => { if (WorldView.isMounted()) WorldView.refreshChat(); }, 4000);
  },
  // tocar num recurso: avisa antes o que dá para saber aqui (ferramenta, nível, energia); o servidor confere tudo
  gatherNode(n) {
    const s = this.s;
    if (!s) return;
    const job = JOBS[n.job], lv = jobLevel(s, n.job), tool = bestTool(s, n.job);
    if (!tool) {
      const top = topToolOwned(s, n.job);
      UI.toast(top ? 'Sua ferramenta é nível ' + top.lv + ', acima do seu nível de ' + job.name + ' (' + lv + ').'
        : 'Você precisa de ' + (/a$/.test(job.tool) ? 'uma ' : 'um ') + job.tool.toLowerCase() + ' para coletar isto. Compre na Oficina das Profissões, na vila.', 'warn', 4500);
      Tips.maybe('profissoes');
      return;
    }
    if (n.lv > tool.lv) { UI.toast('Recurso nível ' + n.lv + ': sua ferramenta (nível ' + tool.lv + ') só coleta até o nível ' + tool.lv + '.', 'warn', 4500); return; }
    const need = gatherEnergy(n.lv, n.rar);
    if (energyInfo(s, Date.now()).v < need) { UI.toast('Energia insuficiente para coletar (precisa de ' + need + ').', 'warn'); return; }
    if (n.deep && !(World.me() && World.me().sw)) { UI.toast('Esse recurso está em água funda: só com uma montaria que nada (Domador).', 'warn', 4500); return; }
    World.gatherAt(n.id);
  },
  onGathered(m) {
    if (m.state) this.s = m.state;
    if (WorldView.isMounted()) WorldView.onGathered(m);
    const it = ITEMS[m.item];
    UI.toast('+' + m.n + ' ' + (it ? it.name : m.item) + ' · +' + m.xp + ' XP de ' + JOBS[m.job].name, 'ok');
    Sound.play(m.up ? 'level' : 'coin');
    // Festival da Pesca (v0.31): achou a Minhoca Dourada junto com o peixe
    if (m.worm) {
      setTimeout(() => {
        UI.toast('Uma Minhoca Dourada! Use no ' + (m.worm.name || 'evento') + ' (menu do canto › Eventos).', 'ok', 4500);
        Sound.play('worm');
        Sound.vibrate(30);
      }, 450);
      const e = (this.events || []).find((x) => x.id === m.worm.event);
      if (e) e.worms = (e.worms || 0) + m.worm.n; else this.refreshEvents();
      if (WorldView.isMounted()) WorldView.refreshEventsBadge();
    }
    this.notes(m.notes);
    Screens.topbar();
  },
  engage(e) {
    if (!this.teamMons().some((m) => !m.ko)) return this.needHeal();
    if (World.map && World.map.challenge) return this.challengeEngage(e);
    // teto das lutas: nem anda até um monstro forte demais para a equipe (o servidor confere de novo)
    const lv = e.level || (e.mon && e.mon.level) || 1;
    if (!this.canFace(lv)) {
      UI.toast((e.pack ? 'Esse bando' : 'Esse monstro') + ' (nível ' + lv + ') é forte demais para a sua equipe: cada monstro enfrenta até ' + LEVEL_CAP + ' níveis acima dele. Volte com monstros a partir do nível ' + (lv - LEVEL_CAP) + '.', 'warn', 5000);
      return;
    }
    World.engage(e.id);
  },
  // Ilha dos Desafios (v0.37): só o líder do grupo começa as lutas, e a luta é do grupo (o servidor confere tudo de novo:
  // quem é o líder, quem está perto, a energia e os monstros de cada um)
  challengeEngage(e) {
    const p = World.party, me = this.character ? this.character.name : '';
    const leader = p && p.members.find((m) => m.leader);
    if (!p || p.members.length < CHALLENGE_PLAYERS) { UI.toast('A Ilha dos Desafios é só para grupos de ' + CHALLENGE_PLAYERS + ' ou mais jogadores.', 'warn'); return; }
    if (!leader || leader.name !== me) { UI.toast('Na Ilha dos Desafios, só o líder do grupo (' + (leader ? leader.name : '?') + ') começa as lutas. Fique perto dele para lutar junto!', 'warn', 4500); return; }
    const lv = e.level || (e.mon && e.mon.level) || 1;
    if (!this.canFace(lv)) { UI.toast('Esse bando (nível ' + lv + ') é forte demais para a sua equipe: traga monstros a partir do nível ' + (lv - LEVEL_CAP) + '.', 'warn', 5000); return; }
    const cost = ENERGY.cost.challenge;
    const en = energyInfo(this.s, Date.now()).v;
    const name = e.pack ? e.pack.name + ' de ' + e.pack.n : (e.mon && e.mon.name) || 'Bando';
    const body = el('div', null, [
      el('p', null, [el('b', null, name), ' · nível ' + lv]),
      el('p', { class: 'small' }, 'Lutam juntos todos do grupo que estiverem a até ' + CHALLENGE_NEAR + ' passos de você, cada um com os primeiros monstros da equipe ativa (6 no total). Cada um gasta ' + cost + ' de energia (você tem ' + Math.floor(en) + ').'),
      el('p', { class: 'small muted' }, 'Os bandos da ilha são muito mais fortes que os do continente: montem as equipes juntos. Vencendo, cada um leva cristais, bastante DNA, ouro e XP (aqui ninguém dociliza).'),
    ]);
    const go = el('button', { class: 'btn primary', disabled: en < cost ? true : null, onclick: () => { md.close(); World.engage(e.id); } }, en < cost ? 'Sem energia' : 'Enfrentar (' + cost + ' de energia)');
    body.appendChild(el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, [el('button', { class: 'btn', onclick: () => md.close() }, 'Agora não'), go]));
    const md = UI.modal(body, { title: 'Luta em grupo', narrow: true });
  },
  // algum monstro da equipe (sem nocaute) consegue enfrentar um inimigo deste nível? (LEVEL_CAP)
  canFace(level) { return this.teamMons().some((m) => !m.ko && !UI.tooWeak(m, level)); },
  // monstro do mapa alcançado: o servidor já criou o encontro
  onEncounter(m) {
    if (m.state) this.s = m.state;
    const enc = m.encounter;
    if (Screens.current === 'battle') return;
    UI.closeAllModals();
    Screens.prebattle({ mode: 'wild', pack: !!enc.pack, biomeId: enc.biome, enemies: enc.pack || [enc.monster], encounter: enc });
  },
  // conversa com NPC (o servidor confere se está perto e escolhe as falas)
  talk(npcId) {
    return this.act(async () => {
      const r = await this.cmd('npc.talk', { npc: npcId });
      Screens.topbar();
      this.notes(r.notes);
      if (r.dialog) Screens.dialog(r.dialog);
    });
  },
  choose(i) {
    return this.act(async () => {
      const r = await this.cmd('npc.choose', { i });
      Screens.topbar();
      this.notes(r.notes);
      if (r.encounter) {
        const enc = r.encounter;
        Screens.prebattle({ mode: 'trainer', biomeId: enc.biome, enemies: enc.team, encounter: enc, trainer: { fullName: enc.name, leader: enc.leader, look: enc.look } });
        return;
      }
      if (r.dialog) { Screens.dialog(r.dialog); return; }
      Screens.closeDialog();
      if (r.open === 'shop') Screens.shop();
      else if (r.open === 'lab') Screens.lab();
      else if (r.open === 'team') Screens.team();
      else if (r.open === 'pvp') Screens.pvp();
      else if (r.open === 'jobs') Screens.jobs('oficina');
      else if (r.open === 'craft') Screens.jobs('craft');   // a bancada (fabricar)
    });
  },
  recall() {
    return this.act(async () => {
      await this.cmd('world.recall');
      Screens.world();
    });
  },

  // ---------- batalhas ----------
  needHeal() {
    UI.toast('Todos os monstros da equipe estão nocauteados. Volte à vila e fale com a Curandeira.', 'warn', 4000);
  },

  // O servidor decide a luta e devolve a montagem + semente; o aparelho a reproduz
  // (mesmo motor, mesmos números) e confere a impressão digital no fim.
  fight(ctx, ids) {
    return this.act(async () => {
      const r = await Net.cmd('battle.start', { encounterId: ctx.encounter.id, monsterIds: ids });
      this.notesAfter = r.notes || [];
      ctx.battleId = r.battle.id;
      // o monstro mais forte de quem lutou (docilizar: a diferença de nível conta a partir dele, como no servidor)
      ctx.teamTop = Math.max(1, ...r.battle.setup.teamA.map((m) => m.level || 1));
      ctx.result = r.result;
      ctx.refights = 0;
      ctx.refightResult = null;
      ctx.pendingState = r.state;   // aplicado quando a reprodução termina (sem adiantar o resultado)
      const battle = new Battle(JSON.parse(JSON.stringify(r.battle.setup)));
      ctx.battle = battle;
      this.lastCtx = ctx; // útil para depurar pelo console (F12)
      Screens.current = 'battle';
      const place = battle.arenaName || (World.map ? World.map.name : BIOMES[ctx.biomeId].name);
      BattleView.start(battle, {
        title: ctx.mode === 'wild' ? (ctx.pack ? 'Bando selvagem · ' : 'Monstro selvagem · ') + place : ctx.trainer.fullName + ' · ' + place,
        rightLabel: () => ctx.mode === 'wild' ? 'POÇÕES: ' + this.potionCount() : ctx.trainer.fullName.toUpperCase(),
        onEnd: (b) => this.onBattleEnd(ctx, b),
        extract: r.result.rewards ? r.result.rewards.extract : null,   // Caçador: o bumerangue no fim da vitória
        playerTrainerSeed: this.s.trainerSeed,
        playerLook: this.character ? this.character.look : null,
        enemyLook: ctx.trainer ? ctx.trainer.look : null,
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
    if (!ctx.notesShown) { ctx.notesShown = true; this.notes(this.notesAfter); }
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
    const r = await this.act(() => this.cmd('battle.docilize', Object.assign({ battleId: ctx.battleId, potion: potionId }, ctx.pack ? { pick: ctx.pick || 0 } : null)));
    if (!r) { Screens.docilize(ctx); return; }   // pedido recusado/sem conexão: escolhe de novo
    Screens.topbar();
    if (ctx.pack) ctx.pickLocked = true;
    const wild = ctx.enemies[ctx.pick || 0];
    await new Promise((resolve) => BattleView.playPotion(potionId, r.success, resolve));
    if (r.success) {
      ctx.docilized = true;
      ctx.docilWhere = r.where;
      ctx.docilMonster = r.monster;
      this.notes(r.notes);
      const nm = await UI.prompt(r.monster.name + ' foi docilizado! Quer dar um nome? (Enter para manter)', r.monster.name);
      if (nm && nm !== r.monster.name && await this.act(() => this.cmd('monster.rename', { id: r.monster.id, name: nm }))) {
        ctx.docilMonster = this.mon(r.monster.id) || ctx.docilMonster;
      }
      Screens.results(ctx);
    } else {
      ctx.refights++;
      ctx.refightResult = r.refight;
      UI.toast(wild.name + ' recusou a docilização' + (typeof r.chance === 'number' ? ' (a chance era de ' + fmtPct(r.chance, 1) + ')' : '') + ' e voltou a lutar com 15% da vida!', 'warn');
      ctx.battle.refight(ECONOMY.refightHpFrac, ctx.pack ? ctx.pick || 0 : undefined);
      BattleView.resume();
    }
  },
};

// =============================================================
// Telas
// =============================================================
const Screens = {
  // abas da navegação do celular: [id, rótulo, ícone]
  // v0.37 (pedido do dono do jogo: a Bolsa ficava escondida dentro de Equipe): a Bolsa tem a sua aba
  NAV_TABS: [['world', 'Mundo', 'map'], ['team', 'Equipe', 'team'], ['bag', 'Bolsa', 'bag'], ['diary', 'Diário', 'quest'], ['social', 'Social', 'social'], ['more', 'Mais', 'more']],
  tabOf(screen) {
    return ({ world: 'world', prebattle: 'world', shop: 'world', lab: 'world', pvp: 'world', market: 'world', team: 'team', bag: 'bag', jobs: 'team', quests: 'diary', daily: 'diary', dex: 'diary', ach: 'diary', social: 'social' })[screen] || 'more';
  },
  go(tab) {
    if (tab === 'world') Screens.world();
    else if (tab === 'team') Screens.team();
    else if (tab === 'bag') Screens.bag();
    else if (tab === 'diary') Screens.quests();
    else if (tab === 'social') Screens.social();
    else Screens.more();
  },
  // Equipe: os monstros e as profissões (a Bolsa saiu daqui: tem a sua aba)
  TEAM_TABS: [['team', 'Monstros'], ['jobs', 'Profissões']],
  // Bolsa: os itens e o equipamento do treinador (antes em Profissões › Equipamento)
  BAG_TABS: [['items', 'Itens'], ['gear', 'Equipamento']],
  // atalhos de teclado (computador; v0.37): B Bolsa, E Equipe, P Profissões, J Diário, M mapa, O Social. Não valem
  // escrevendo, com uma janela aberta, na luta nem antes de entrar no jogo
  KEYS: { b: () => Screens.bag(), e: () => Screens.team(), p: () => Screens.jobs(), j: () => Screens.quests(), m: () => Screens.world(), o: () => Screens.social() },
  KEY_SCREENS: ['world', 'team', 'bag', 'jobs', 'quests', 'daily', 'dex', 'ach', 'social', 'shop', 'lab', 'help', 'market', 'pvp', 'settings', 'events'],
  onShortcut(e) {
    if (!Game.s || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (UI._modals.length || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
    if (!Screens.KEY_SCREENS.includes(Screens.current)) return;
    const fn = Object.prototype.hasOwnProperty.call(Screens.KEYS, e.key.toLowerCase()) ? Screens.KEYS[e.key.toLowerCase()] : null;
    if (!fn) return;
    // no mapa, M não faz nada (já está nele)
    if (e.key.toLowerCase() === 'm' && Screens.current === 'world') return;
    e.preventDefault();
    fn();
  },
  // número no ícone da aba (cartas novas, pedidos de amizade, recompensa do dia)
  tabBadge(id) {
    if (id === 'social') return (Game.badges.mail || 0) + (Game.badges.friends || 0);
    if (id === 'more') return Game.dailyReady() ? '!' : 0;
    // missões diárias cumpridas com o prêmio esperando
    if (id === 'diary' && Game.s) return dailyMissionView(Game.s, Date.now()).filter((m) => !m.got && m.n >= m.count).length;
    return 0;
  },
  // saídas das telas de loja/laboratório/equipe: de volta ao mundo
  backToWorld() { return el('button', { class: 'btn', onclick: () => Screens.world() }, 'Voltar ao mundo'); },

  // Cabeçalho (logo, ouro e poções) + navegação: botões no topo no computador,
  // barra de abas embaixo no celular (o CSS escolhe qual aparece)
  topbar() {
    const tb = UI.topbarEl, bar = UI.tabbarEl;
    if (!Screens._energyTick) Screens._energyTick = setInterval(() => {
      const b = Game.s && document.querySelector('#topbar .res-energy b');
      if (b) b.textContent = String(energyInfo(Game.s, Date.now()).v);
    }, 20000);
    tb.innerHTML = '';
    bar.innerHTML = '';
    if (!Game.s) { UI.hideChrome(); return; }
    tb.classList.remove('hidden');
    bar.classList.remove('hidden');
    const s = Game.s, cur = Screens.current;
    const nav = [
      ['world', 'Mundo', () => Screens.world()],
      ['team', 'Equipe', () => Screens.team()],
      ['bag', 'Bolsa', () => Screens.bag()],
      ['diary', 'Diário', () => Screens.quests()],
      ['social', 'Social', () => Screens.social()],
      Game.config.dev ? ['sandbox', 'Arena de Testes', () => Screens.sandbox()] : null,
      ['help', 'Ajuda', () => Screens.help()],
      ['more', 'Menu', () => Screens.more()],
    ];
    const isActive = (id) => id && id !== 'more' && (id === cur || Screens.tabOf(cur) === id);
    const badge = (id) => { const n = Screens.tabBadge(id); return n ? el('span', { class: 'badge' }, String(n)) : null; };
    tb.appendChild(el('div', { class: 'logo', onclick: () => { if (Screens.current !== 'battle') Screens.world(); }, title: 'Voltar ao mundo' }, 'BEAST ARENA'));
    tb.appendChild(el('div', { class: 'res' }, [
      el('span', { title: 'Ouro' }, [UI.icon('coin', 16), el('b', null, fmtAmount(s.gold))]),
      el('span', { class: 'res-dna', title: 'DNA: mutação e melhorias no Laboratório' }, [UI.icon('dna', 15), el('b', null, fmtAmount(s.dna || 0))]),
      el('span', { class: 'res-crystal', title: 'Cristais', onclick: () => { if (Screens.current !== 'battle' && Screens.crystalShop) Screens.crystalShop(); } }, [UI.icon('crystal', 16), el('b', null, fmtAmount(s.crystals || 0))]),
      el('span', { class: 'res-energy', title: 'Energia: chefes e Coliseu', onclick: () => { if (Screens.current !== 'battle' && Screens.energyInfo) Screens.energyInfo(); } }, [UI.icon('bolt', 15), el('b', null, String(energyInfo(s, Date.now()).v))]),
      el('span', { title: POTION_IDS.map((p) => POTIONS[p].name + ': ' + (s.potions[p] || 0)).join(' · ') }, [UI.icon('potion', 16),
        el('span', { class: 'pots-detail' }, POTION_IDS.filter((p) => (!POTIONS[p].boss && !POTIONS[p].crystalOnly) || s.potions[p] > 0).map((p) => POTIONS[p].name.replace('Poção ', '') + ' ' + (s.potions[p] || 0)).join(' · ')),
        el('b', { class: 'pots-total' }, String(Game.potionCount()))]),
    ]));
    tb.appendChild(el('nav', null, nav.filter(Boolean).map(([id, label, fn]) => el('button', { class: 'btn small' + (isActive(id) ? ' active' : ''), onclick: fn }, [label, badge(id)]))));
    if (cur === 'world') {
      if (Object.keys(s.monsters).length > 1) Tips.maybe('equipe');
      if (s.dna > 0) Tips.maybe('dna');
      if (s.crystals > 0) Tips.maybe('cristais');
      // o Barco de Madeira (fim do tutorial das profissões): como montar (o botão da montaria) e navegar
      if ((s.items && s.items.sl_barco > 0) || (s.gear && s.gear.sela === 'sl_barco')) Tips.maybe('barco');
    }
    const tab = Screens.tabOf(cur);
    for (const [id, label, icon] of Screens.NAV_TABS) {
      bar.appendChild(el('button', { class: tab === id ? 'active' : '', onclick: () => Screens.go(id), 'aria-label': label }, [el('span', { class: 'tab-ico' }, [UI.icon(icon), badge(id)]), el('span', null, label)]));
    }
  },

  // Botão "voltar" do celular: true = tratado aqui; false = deixa sair do jogo (pede um segundo toque)
  back() {
    switch (Screens.current) {
      case 'battle':
        UI.toast('A luta está acontecendo! Use PULAR para ver o resultado agora.', 'warn');
        return true;
      case 'world':
      case 'title':
      case 'offline':
        return false;
      case 'starter':
      case 'login':
      case 'character':
        Screens.title();
        return true;
      case 'prebattle':
        UI.toast('Escolha quem vai lutar ou toque em Fugir.', 'warn');
        return true;
      default:
        if (Game.s) Screens.world(); else Screens.title();
        return true;
    }
  },

  // ---------------- Título ----------------
  title() {
    Screens.current = 'title';
    UI.hideChrome();
    Sound.music('title');
    const box = el('div', { class: 'title-screen' });
    box.appendChild(UI.logoCanvas(window.innerWidth < 600 ? 4 : 7));
    box.appendChild(el('div', { class: 'tiny muted' }, 'AUTO BATTLER · GERENCIADOR DE EQUIPES · TÁTICO'));
    box.appendChild(Screens.titleStage());
    const menu = el('div', { class: 'menu' });
    const install = el('button', { class: 'btn gold' + (PWA.canInstall() ? '' : ' hidden'), 'data-install': '', onclick: () => PWA.install() }, 'Instalar app');
    if (Game.account) {
      menu.appendChild(el('button', { class: 'btn primary', onclick: () => Game.continueGame() }, Game.s ? 'Jogar' : 'Começar'));
      if (Game.isGuest()) menu.appendChild(Screens.googleButton(() => Game.linkGoogle(), 'Continuar com o Google'));
      if (Game.config.dev) menu.appendChild(el('button', { class: 'btn', onclick: () => Screens.sandbox() }, 'Arena de Testes'));
      menu.appendChild(el('button', { class: 'btn', onclick: () => Screens.help() }, 'Como jogar'));
      menu.appendChild(install);
      menu.appendChild(el('button', { class: 'btn', onclick: () => Game.act(() => Game.logout()) }, 'Sair da conta'));
    } else {
      // v0.40: começa como convidado (sem a conta Google) ou entra com a conta Google (quem já vinculou, em
      // qualquer aparelho; na primeira vez com a conta Google a conta nasce e o jogo pede o personagem)
      menu.appendChild(el('button', { class: 'btn primary', onclick: () => Game.act(() => Game.playAsGuest()) }, 'Jogar como convidado'));
      menu.appendChild(Screens.googleButton(() => Game.googleLogin()));
      if (Game.config.devLogin) menu.appendChild(el('button', { class: 'btn', onclick: () => Screens.devLogin() }, 'Entrar sem Google (teste)'));
      menu.appendChild(el('button', { class: 'btn', onclick: () => Screens.help() }, 'Como jogar'));
      menu.appendChild(install);
    }
    box.appendChild(menu);
    if (!Game.account) {
      box.appendChild(el('p', { class: 'small muted login-note' }, ['Ao jogar, você concorda com os ', el('a', { href: 'termos.html' }, 'Termos de Uso'),
        ' e com a ', el('a', { href: 'privacidade.html' }, 'Política de privacidade'), '. Como convidado, o progresso fica só neste aparelho até você vincular uma conta Google (para comprar, conversar e negociar também). '
        + 'O jogo pede à Google só o identificador da conta (nada de e-mail, nome ou foto) e é indicado para maiores de 13 anos.']));
    } else if (Game.isGuest()) {
      box.appendChild(el('p', { class: 'small muted login-note' }, 'Você está jogando como convidado: vincule sua conta Google para não perder o progresso e para comprar, conversar e negociar.'));
    }
    box.appendChild(el('p', { class: 'foot' }, (Game.account ? 'Conectado' + (Game.character ? ' como ' + Game.character.name : '') + '. ' : '')
      + 'Versão ' + GAME_VERSION + (Game.config.dev ? ' (servidor de testes)' : '') + '. Jogo online: os monstros, as lutas e o progresso ficam no servidor.'));
    box.appendChild(Screens.legalLinks());
    UI.setScreen(box);
  },

  // botão "Fazer login com o Google" nas regras de marca da Google: o "G" oficial em cores, fundo escuro
  // (#131314), borda #8E918F e texto #E3E3E3 (css/style.css, .btn-google). label: um dos textos das regras
  // ("Fazer login com o Google" para entrar; "Continuar com o Google" para vincular o convidado)
  googleButton(onclick, label) {
    return el('button', { class: 'btn-google', type: 'button', onclick }, [el('img', { src: 'icons/google-g.svg', alt: '', width: '20', height: '20' }), el('span', null, label || 'Fazer login com o Google')]);
  },

  // links das páginas legais (Google Play): Termos, Privacidade e Excluir conta, abertos no próprio app
  legalLinks() {
    const link = (href, text) => el('a', { href }, text);
    return el('p', { class: 'foot legal-links' }, [link('termos.html', 'Termos de Uso'), ' · ', link('privacidade.html', 'Privacidade'), ' · ', link('excluir-conta.html', 'Excluir conta')]);
  },

  // ---------------- Entrar ----------------
  // sessão vencida ou conta fora: a tela inicial, com o botão do Google
  login() { Screens.title(); },

  // entrar sem Google, pelo nome de usuário: só no modo dev (npm run dev) e nos testes; em produção
  // o servidor nem tem a rota e a tela inicial nem mostra o botão
  devLogin() {
    Screens.current = 'login';
    UI.hideChrome();
    const user = el('input', { type: 'text', name: 'username', autocomplete: 'off', maxlength: '16', autocapitalize: 'none', spellcheck: 'false', required: true });
    const form = el('form', { class: 'panel login-form', onsubmit: (e) => {
      e.preventDefault();
      Game.act(async () => {
        const r = await Net.devLogin(user.value.trim());
        await Game.loadMe();
        Game.welcome(r.created);
        Game.continueGame();
      });
    } }, [
      el('h1', null, 'Entrar sem Google'),
      el('p', { class: 'small muted' }, 'Só no servidor de testes: entra na conta com este nome de usuário (ou cria uma nova). Em produção esta tela não existe.'),
      el('label', null, [el('span', null, 'Usuário (3 a 16 letras sem acento, números ou _)'), user]),
      el('div', { class: 'btn-row' }, [
        el('button', { class: 'btn primary', type: 'submit' }, 'Entrar'),
        el('button', { class: 'btn', type: 'button', onclick: () => Screens.title() }, 'Voltar'),
      ]),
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
        if (!reduce) pose = Models.flies(m.mon) ? MonsterSprites.flapPose((t + m.ph) / MonsterSprites.FLY.length)   // voador: bate as asas
          : (t + m.ph * 7) % 19 === 0 ? 'blink' : (t + m.ph) % 4 < 2 ? 'idle' : 'breath';
        const fr = MonsterSprites.frame(m.mon, m.view, pose);
        const base = MonsterSprites.frame(m.mon, m.view, 'idle');
        ctx.fillStyle = 'rgba(18,40,20,0.36)';
        pxEllipse(ctx, m.x, m.y + 1, Math.max(5, (base.right - base.left) * (Models.hovers(m.mon) ? 0.27 : 0.36)), 2.2);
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

  // ---------------- Monstros iniciais (os mesmos para todos) ----------------
  starter() {
    Screens.current = 'starter';
    UI.hideChrome();
    Game.load(async () => {
      const r = await Game.cmd('starter.options', {});
      if (Screens.current !== 'starter') return;
      Screens.starterView(r.options);
    });
  },
  starterView(options) {
    const first = options[0];
    const box = el('div', null, [
      el('h1', null, 'Sua equipe inicial'),
      el('p', { class: 'muted' }, 'Todo treinador começa com os mesmos três parceiros, um de cada função: juntos eles lutam em Formação Completa. ' + (first ? first.name : 'O primeiro') + ' já é seu; o Guia Elias e a Curandeira Amara entregam os outros dois no tutorial. Toque num card para ver a ficha completa.'),
    ]);
    const grid = el('div', { class: 'grid cols-3' });
    options.forEach((m, i) => {
      const ab = monsterAbilities(m);
      const role = monsterRole(m);
      grid.appendChild(el('div', { class: 'panel', style: { display: 'flex', flexDirection: 'column', gap: '8px' } }, [
        UI.monsterCard(m, { hideHp: true }),
        role ? el('div', { class: 'small' }, ROLES[role].desc) : null,
        el('div', { class: 'small' }, [
          el('div', null, 'Básico: ' + abilityName(ab.basic, m.element)),
          el('div', null, 'Passiva: ' + ab.passive.name),
          el('div', null, 'Especiais: ' + abilityName(ab.special1, m.element) + ', ' + abilityName(ab.special2, m.element)),
        ]),
        el('div', { class: 'tiny', style: { color: i === 0 ? '#6dff8b' : '#8aa3b5' } }, i === 0 ? 'SEU PRIMEIRO PARCEIRO' : i === 1 ? 'COM O GUIA ELIAS' : 'COM A CURANDEIRA AMARA'),
      ]));
    });
    box.appendChild(grid);
    box.appendChild(el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [
      first ? el('button', { class: 'btn primary', onclick: async () => {
        const nm = await UI.prompt('Dê um nome ao seu primeiro monstro (ou mantenha o sugerido):', first.name);
        Game.act(async () => {
          const r = await Game.cmd('starter.choose', { name: nm && nm !== first.name ? nm : undefined });
          UI.toast('Você recebeu 5 Poções Dócil, 1 Poção Serena e ' + ECONOMY.startGold + ' de ouro.');
          Screens.world();
          Game.notes(r.notes);
        });
      } }, 'Começar com ' + first.name) : null,
      el('button', { class: 'btn', onclick: () => Screens.title() }, 'Voltar'),
    ]));
    UI.setScreen(box);
  },

  // ---------------- Mundo ----------------
  world() {
    if (!Game.s) return Game.continueGame();
    Screens.current = 'world';
    Screens.topbar();
    UI.setScreen(WorldView.mount(), { full: true, world: true });
    World.start();
    World.idle();
    WorldView.refreshHud();
    if (World.map) Sound.music(Music.mapSong(World.map));   // sem o mapa ainda, a do mapa vem quando ele chegar
    if (!Game.quests.length) Game.refreshQuests();
    Game.refreshEvents();
    // uma vez por sessão: selos (correio, amigos) e a recompensa do dia
    if (!Game._socialChecked) { Game._socialChecked = true; Game.refreshBadges(); Store.reconcile().catch(() => {}); }
    if (Game.dailyReady() && Game._dailyShown !== Game.today()) { Game._dailyShown = Game.today(); setTimeout(() => { if (Screens.current === 'world') Screens.daily(true); }, 900); }
  },

  // ---------------- Personagem (criação e aparência) ----------------
  character(edit) {
    Screens.current = 'character';
    if (edit && Game.s) Screens.topbar(); else UI.hideChrome();
    const look = Object.assign({}, edit && Game.character ? Game.character.look : lookFromSeed(randomSeed()));
    const nameIn = el('input', { type: 'text', maxlength: '16', autocomplete: 'off', spellcheck: 'false', value: edit && Game.character ? Game.character.name : '', placeholder: 'Nome do personagem' });
    if (edit) nameIn.disabled = true;
    const stage = el('div', { class: 'char-stage' });
    let dirI = 0;
    const paint = () => {
      stage.innerHTML = '';
      const dir = Avatar.DIRS[dirI % 8];
      stage.appendChild(Avatar.portrait(look, UI.isMobile() ? 5 : 6, dir));
    };
    const rows = el('div', { class: 'char-opts' });
    const label = (k) => (AVATAR_NAMES[k] ? AVATAR_NAMES[k][look[k]] : (look[k] + 1) + '/' + avatarChoices(k));
    const swatch = (k) => {
      const c = AVATAR_OPTIONS[k][look[k]];
      if (!Array.isArray(c)) return null;
      const [r, g, b] = hslToRgb(c[0], c[1], c[2]);
      return el('span', { class: 'swatch', style: { background: 'rgb(' + r + ',' + g + ',' + b + ')' } });
    };
    const renderRows = () => {
      rows.innerHTML = '';
      for (const k of AVATAR_KEYS) {
        // roupas e chapéus das skins (Alfaiate) ficam de fora: só se usam equipando a skin
        const step = (d) => { const n = avatarChoices(k); look[k] = ((look[k] % n) + d + n) % n; renderRows(); paint(); };
        rows.appendChild(el('div', { class: 'char-row' }, [
          el('span', { class: 'char-lab' }, AVATAR_LABELS[k]),
          el('button', { class: 'btn small', onclick: () => step(-1), 'aria-label': 'Anterior' }, '<'),
          el('span', { class: 'char-val' }, [swatch(k), label(k)]),
          el('button', { class: 'btn small', onclick: () => step(1), 'aria-label': 'Próximo' }, '>'),
        ]));
      }
    };
    renderRows();
    paint();
    clearInterval(Screens._charTimer);
    Screens._charTimer = setInterval(() => { if (!stage.isConnected) { clearInterval(Screens._charTimer); return; } dirI++; paint(); }, 900);
    const submit = () => Game.act(async () => {
      if (edit) {
        const r = await Game.cmd('char.look', { look });
        Game.character = r.character;
        UI.toast('Visual atualizado!');
        Screens.world();
        return;
      }
      const r = await Game.cmd('char.create', { name: nameIn.value, look });
      Game.character = r.character;
      // conta nova vê a equipe inicial (os mesmos três para todos); quem já jogava (v0.6) vai direto para o mundo
      UI.toast('Prazer, ' + r.character.name + '!' + (Game.s ? '' : ' Agora conheça a sua equipe inicial.'));
      Game.continueGame();
    });
    const box = el('div', { class: 'char-screen' }, [
      el('h1', null, edit ? 'Seu visual' : 'Crie seu personagem'),
      el('p', { class: 'muted' }, edit ? 'Troque o visual quando quiser. O nome não muda.' : 'É assim que os outros jogadores vão ver você no mundo. O nome é único e aparece para todos.'),
      el('div', { class: 'char-body' }, [
        el('div', { class: 'panel char-preview' }, [stage, el('div', { class: 'btn-row', style: { justifyContent: 'center' } }, [
          el('button', { class: 'btn small', onclick: () => { Object.assign(look, lookFromSeed(randomSeed())); renderRows(); paint(); } }, 'Sortear visual'),
        ])]),
        el('div', { class: 'panel' }, [
          el('label', { class: 'char-name' }, [el('span', null, 'Nome'), nameIn]),
          edit ? null : el('p', { class: 'small muted' }, '3 a 16 letras, números, espaço, _ ou -.'),
          rows,
        ]),
      ]),
      el('div', { class: 'btn-row sticky-actions' }, [
        el('button', { class: 'btn big primary', onclick: submit }, edit ? 'Salvar visual' : 'Criar personagem'),
        el('button', { class: 'btn', onclick: () => (edit ? Screens.world() : Screens.title()) }, 'Voltar'),
      ]),
    ]);
    UI.setScreen(box);
    if (!edit) setTimeout(() => nameIn.focus(), 60);
  },

  // ---------------- Conversa com NPC ----------------
  // d: { npc: {id, name, role}, text: [páginas], choices: [{i, text}], end }
  dialog(d) {
    Screens.closeDialog(true);
    let page = 0;
    const npcEnt = World.ents.get('npc:' + d.npc.id);
    const portrait = npcEnt ? Avatar.portrait(npcEnt.look, 5, 's', true) : null;
    const textEl = el('p', { class: 'dlg-text' });
    const choicesEl = el('div', { class: 'dlg-choices' });
    const render = () => {
      textEl.textContent = d.text[page];
      choicesEl.innerHTML = '';
      if (page < d.text.length - 1) {
        choicesEl.appendChild(el('button', { class: 'btn primary', onclick: () => { page++; render(); } }, 'Continuar »'));
        return;
      }
      for (const c of d.choices) choicesEl.appendChild(el('button', { class: 'btn primary', onclick: () => Game.choose(c.i) }, c.text));
      if (!d.choices.length) choicesEl.appendChild(el('button', { class: 'btn', onclick: () => Screens.closeDialog() }, 'Tchau'));
    };
    render();
    const body = el('div', { class: 'dlg' }, [
      el('div', { class: 'dlg-head' }, [portrait ? el('div', { class: 'dlg-portrait' }, portrait) : null, el('div', { class: 'dlg-name' }, d.npc.name)]),
      textEl, choicesEl,
    ]);
    Screens._dialog = UI.modal(body, { narrow: true, cls: 'npc-dialog', onClose: () => {
      if (Screens._dialogSilent) return;
      Net.cmd('npc.leave').catch(() => { /* a conversa expira sozinha */ });
    } });
  },
  closeDialog(silent) {
    const d = Screens._dialog;
    Screens._dialog = null;
    if (!d) return;
    Screens._dialogSilent = !!silent;
    d.close();
    Screens._dialogSilent = false;
  },

  // ---------------- Missões ----------------
  quests() {
    if (!Game.s) return Game.continueGame();
    Screens.current = 'quests';
    Screens.topbar();
    const list = el('div', null, el('p', { class: 'muted' }, 'Carregando missões...'));
    UI.setScreen(el('div', null, [
      el('h1', null, 'Diário'),
      Screens.diaryTabs('quests'),
      el('p', { class: 'muted' }, 'A história e as tarefas dos moradores. O progresso é conferido pelo servidor: vencer monstros e chefes, docilizar, visitar lugares, juntar itens e conversar com NPCs.'),
      list,
      el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]),
    ]));
    Game.load(async () => {
      await Game.refreshQuests();
      if (Screens.current !== 'quests') return;
      list.innerHTML = '';
      const active = Game.quests.filter((q) => !q.done), done = Game.quests.filter((q) => q.done);
      if (!Game.quests.length) list.appendChild(el('p', { class: 'panel' }, 'Nenhuma missão ainda. Converse com os moradores da vila!'));
      for (const q of active) {
        // (v0.33) a Caçada aos Soberanos do dia: painel próprio, com o chefe de hoje
        if (q.daily && q.hunt) { list.insertBefore(Screens.huntQuestPanel(q), list.firstChild); continue; }
        const pct = q.count ? Math.round(q.n / q.count * 100) : null;
        const rw = UI.rewardChips(q.rewards);
        list.appendChild(el('div', { class: 'panel quest' + (q.main ? ' main' : '') }, [
          el('div', { class: 'row' }, [el('h2', { style: { margin: 0 } }, q.name), q.main ? el('span', { class: 'chip', style: { color: '#ffcc4d' } }, 'HISTÓRIA') : null, q.level ? el('span', { class: 'chip' }, 'Nível ' + q.level) : null, q.placeholder ? el('span', { class: 'tag-prov' }, 'PROVISÓRIA') : null]),
          q.desc ? el('p', { class: 'small muted' }, q.desc) : null,
          el('p', null, ['Etapa ' + (q.step + 1) + '/' + q.steps + ': ', el('b', { class: 'gold-text' }, q.stepDesc), q.count ? ' (' + q.n + '/' + q.count + ')' : '']),
          pct != null ? el('div', { class: 'qbar' }, el('span', { style: { width: pct + '%' } })) : null,
          rw ? el('div', { class: 'small muted rw-line' }, ['Recompensa (pelo nível da missão): ', rw]) : null,
        ]));
      }
      if (done.length) {
        list.appendChild(el('h3', { style: { marginTop: '16px' } }, 'Concluídas'));
        for (const q of done) list.appendChild(el('div', { class: 'panel quest done' }, [el('div', { class: 'row' }, [el('span', { class: 'tiny ok-text' }, 'FEITA'), el('span', null, q.name)])]));
      }
    });
  },

  // ---------------- Pré-batalha ----------------
  prebattle(ctx) {
    Screens.current = 'prebattle';
    Screens.topbar();
    const team = Game.teamMons();
    // teto das lutas: quem está mais de 10 níveis abaixo do inimigo mais forte não entra (o servidor confere)
    const enemyMax = Math.max(...ctx.enemies.map((m) => m.level || 1));
    const weak = (m) => UI.tooWeak(m, enemyMax);
    const selected = new Set(team.filter((m) => !m.ko && !weak(m)).map((m) => m.id).slice(0, MAX_TEAM));
    const box = el('div', null);
    const packName = ctx.pack ? (PACK_NAMES[ctx.enemies[0].family] || 'Bando') : null;
    const title = ctx.mode === 'wild' ? (ctx.pack ? 'Um bando selvagem apareceu! (' + packName + ' de ' + ctx.enemies.length + ')' : 'Um monstro selvagem apareceu!') : 'Desafio: ' + ctx.trainer.fullName;
    box.appendChild(el('h1', null, title));
    box.appendChild(el('p', { class: 'muted' }, (World.map ? World.map.name : BIOMES[ctx.biomeId].name) + ' · ' + (ctx.mode === 'wild'
      ? 'Vença a batalha para tentar a docilização (você tem ' + Game.potionCount() + ' poção(ões)).'
      : 'Vença para ganhar ouro e experiência.')));
    // (bando: cartas pequenas, 3 por linha, para a tela não ficar comprida)
    const enemyGrid = el('div', { class: 'grid cols-3 mgrid' + (ctx.pack ? ' compact' : '') }, ctx.enemies.map((m, i) => UI.monsterCard(m, { hideHp: true, detailOpts: { showDocility: ctx.mode === 'wild' },
      extra: ctx.pack && i === 0 ? el('div', { class: 'tiny', style: { marginTop: '4px', color: '#ffcc4d' } }, 'LÍDER') : null })));
    // dificuldade da região: o Alfa (selvagem) e a tática dos inimigos
    const tier = regionTier(ctx.biomeId);
    const TACT = ['lutam no instinto', 'são atentos', 'lutam com tática', 'são mestres em tática'];
    const alphaLines = ['vale por 3 monstros: muita vida, golpes que pegam dois de uma vez e resiste a controles'];
    if (tier >= 1) alphaLines.push('fica furioso abaixo de metade da vida');
    if (tier >= 2) alphaLines.push('ganha um escudo de tempos em tempos (quebre com dano rápido)');
    if (tier >= 3) alphaLines.push('solta ondas de choque em quem está perto');
    // bando: cada um vale menos, mas são muitos; o líder segura o bando
    const packLines = ['são ' + ctx.enemies.length + ' (cada um vale menos): golpes em área, controle em grupo e quem protege os aliados rendem mais',
      'enquanto o líder está de pé o bando causa mais dano; se ele cair, o bando fica abalado'];
    if (tier >= 1) packLines.push('o líder uiva de tempos em tempos: cura e acelera o bando');
    if (tier >= 2) packLines.push('cercam: vários no mesmo alvo causam mais dano');
    if (tier >= 3) packLines.push('alguns começam escondidos nos flancos, perto da sua retaguarda');
    const enemyNote = ctx.mode === 'wild' && ctx.pack
      ? el('div', { class: 'small', style: { marginTop: '6px' } }, [el('b', { style: { color: '#ffcc4d', fontWeight: 'normal' } }, packName + ': '), packLines.join('; ') + '. Depois da vitória, escolha qual docilizar.'])
      : ctx.mode === 'wild'
      ? el('div', { class: 'small', style: { marginTop: '6px' } }, [el('b', { style: { color: '#ffb13b', fontWeight: 'normal' } }, 'Alfa: '), alphaLines.join('; ') + '. Docilidade de ' + ctx.enemies[0].name + ': ' + fmtPct(docilityChance(ctx.enemies[0])) + ' (vezes a diferença de nível com o seu monstro mais forte na luta e a eficácia da poção).'])
      : el('div', null, [el('div', { class: 'small', style: { marginTop: '6px' } }, 'Os inimigos ' + TACT[Math.min(3, tier + (ctx.trainer && ctx.trainer.leader ? 1 : 0))] + '.'), UI.synergyBox(ctx.enemies)]);
    box.appendChild(el('div', { class: 'panel' }, [el('h2', null, ctx.mode === 'wild' ? (ctx.pack ? 'Bando' : 'Selvagem') : 'Equipe do oponente'), enemyGrid, enemyNote]));
    const myGrid = el('div', { class: 'grid cols-3 mgrid' });
    const mySyn = el('div');
    const xpNote = el('p', { class: 'small' });
    const tameNote = el('p', { class: 'small' });   // docilizar depois: a diferença de nível com o mais forte de quem luta
    const fightBtn = el('button', { class: 'btn big primary' }, 'Lutar!');
    const renderMine = () => {
      mySyn.innerHTML = '';
      mySyn.appendChild(UI.synergyBox(team.filter((m) => selected.has(m.id))));
      // XP pela diferença de nível com o mais fraco de quem vai lutar (o servidor faz a mesma conta)
      const chosen = team.filter((m) => selected.has(m.id));
      const tmin = chosen.length ? Math.min(...chosen.map((m) => m.level || 1)) : null;
      const xm = tmin != null ? UI.xpLevelMult(tmin, ctx.enemies) : 1;
      xpNote.textContent = tmin != null ? UI.xpLevelText(xm, tmin) : '';
      xpNote.style.color = xm <= 0 ? '#ff8a7a' : '#ffcf7a';
      xpNote.style.display = xpNote.textContent ? '' : 'none';
      // docilizar depois da vitória (v0.34): a chance pesa pela diferença de nível com o mais forte de quem luta
      if (ctx.mode === 'wild' && chosen.length) {
        const top = Math.max(...chosen.map((m) => m.level || 1));
        const w = ctx.enemies.reduce((a, e) => ((e.level || 1) > (a.level || 1) ? e : a), ctx.enemies[0]);
        tameNote.textContent = 'Docilizar depois' + (ctx.pack ? ' (o de nível mais alto do bando)' : '') + ': ' + UI.tameLevelText(w.level, top) + '.'
          + ((w.level || 1) > CAPTURE_MAX_LEVEL ? ' Docilizado, ele vem no nível ' + CAPTURE_MAX_LEVEL + ' (com os atributos do ' + CAPTURE_MAX_LEVEL + ').' : '');
        tameNote.style.color = (w.level || 1) > top ? '#ff8a7a' : '#7dffb0';
        tameNote.style.display = '';
      } else tameNote.style.display = 'none';
      myGrid.innerHTML = '';
      for (const m of team) {
        const sel = selected.has(m.id);
        const w = !m.ko && weak(m);
        const gap = UI.levelGapText(m.level, enemyMax);
        myGrid.appendChild(UI.monsterCard(m, {
          selected: sel,
          title: m.ko ? 'Nocauteado — cure com a Curandeira' : w ? 'Fraco demais para esta luta' : 'Toque para incluir/remover da batalha',
          onclick: () => {
            if (m.ko) { UI.toast(m.name + ' está nocauteado. Cure com a Curandeira da vila.', 'warn'); return; }
            if (w) { UI.toast(m.name + ' (nível ' + m.level + ') é fraco demais para esta luta: cada monstro enfrenta até ' + LEVEL_CAP + ' níveis acima dele, e aqui o inimigo tem nível ' + enemyMax + '.', 'warn', 5000); return; }
            if (sel) selected.delete(m.id); else if (selected.size < MAX_TEAM) selected.add(m.id);
            renderMine();
          },
          extra: el('div', null, [
            el('div', { class: 'tiny', style: { marginTop: '4px', color: sel ? '#ffcc4d' : w ? '#ff8a7a' : '#8aa3b5' } }, sel ? 'VAI LUTAR' : (m.ko ? 'NOCAUTEADO' : w ? 'FRACO DEMAIS' : 'FORA')),
            gap && !m.ko && !w ? el('div', { class: 'small', style: { color: levelGapMult(m.level, enemyMax) > 1 ? '#7dffb0' : '#ffb0a0' } }, gap) : null,
          ]),
          bonds: Game.bondsOf(m),
        }));
      }
      fightBtn.disabled = selected.size === 0;
    };
    renderMine();
    fightBtn.addEventListener('click', () => Game.fight(ctx, team.filter((m) => selected.has(m.id)).map((m) => m.id)));
    box.appendChild(el('div', { class: 'panel' }, [
      el('div', { class: 'row' }, [el('h2', { style: { margin: 0 } }, 'Quem vai lutar? (1 a 3)')]),
      el('p', { class: 'small muted' }, 'A experiência da vitória é dividida entre quem luta: ' + UI.XP_SPLIT_TEXT + '.'),
      el('p', { class: 'small muted' }, UI.LEVEL_RULE + (ctx.enemies.length > 1 ? ' (contra o inimigo de nível mais alto: ' + enemyMax + ')' : '')),
      el('p', { class: 'small muted' }, UI.XP_LEVEL_RULE),
      myGrid,
      xpNote,
      tameNote,
      mySyn,
    ]));
    // botões fixos no pé da tela (no celular ficam sempre ao alcance do polegar)
    const leave = () => Game.act(async () => { await Game.cmd('encounter.leave'); Screens.world(); });
    box.appendChild(el('div', { class: 'btn-row sticky-actions' }, [fightBtn, el('button', { class: 'btn', onclick: leave }, ctx.mode === 'wild' ? 'Fugir' : 'Desistir')]));
    Tips.maybe('prebatalha', myGrid);
    if (ctx.pack) Tips.maybe('bando', enemyGrid);
    UI.setScreen(box);
  },

  // ---------------- Docilização ----------------
  docilize(ctx) {
    // diferença de nível (v0.34): a chance conta a partir do monstro mais forte de quem lutou (a mesma conta do servidor)
    const top = ctx.teamTop || 1;
    // bando: primeiro escolhe qual dos vencidos docilizar (fica valendo nas tentativas seguintes)
    if (ctx.pack && !ctx.pickLocked && ctx.pick == null) {
      const list = el('div', { class: 'grid cols-3 mgrid compact' }, ctx.enemies.map((m, i) => UI.monsterCard(m, { hideHp: true, ignoreKo: true,
        extra: el('div', { class: 'tiny', style: { marginTop: '4px', color: (m.level || 1) > top ? '#ff8a7a' : '#ffcc4d' } }, (i === 0 ? 'LÍDER · ' : '') + fmtPct(Math.min(0.99, docilityChance(m) * tameLevelMult(m.level, top)))),
        onclick: () => { mp.close(); ctx.pick = i; Screens.docilize(ctx); } })));
      const mp = UI.modal(el('div', null, [el('p', { class: 'small' }, 'O bando foi vencido! Toque no monstro que você quer tentar docilizar (embaixo, a docilidade de cada um contra o seu monstro mais forte na luta, nível ' + top + ': quem está acima dele é bem mais difícil).'), list,
        el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '8px' } }, [el('button', { class: 'btn', onclick: () => {
          mp.close(); ctx.released = true; Net.cmd('battle.release', { battleId: ctx.battleId }).catch(() => {}); Screens.results(ctx);
        } }, 'Deixar ir')])]), { title: 'Qual docilizar?', closable: false });
      return;
    }
    const wild = ctx.enemies[ctx.pick || 0];
    const base = docilityChance(wild);
    const lvMult = tameLevelMult(wild.level, top);
    // nível máximo de docilização (v0.36): acima do 90 ele vem no 90; a ficha mostra os atributos com que ele viria
    const capped = (wild.level || 1) > CAPTURE_MAX_LEVEL;
    const comes = capped ? Object.assign({}, wild, { level: capturedLevel(wild.level), xp: 0 }) : wild;
    const body = el('div', null);
    body.appendChild(el('div', { class: 'row' }, [UI.spriteBox(wild, 2), el('div', null, [
      el('div', { class: 'tiny' }, wild.name + ' · Nv ' + wild.level + (capped ? ' (vem no ' + CAPTURE_MAX_LEVEL + ')' : '')),
      el('div', { class: 'small' }, speciesName(wild)),
      el('div', { class: 'small' }, 'Docilidade do monstro: ' + fmtPct(base)),
      el('div', { class: 'small', style: { color: (wild.level || 1) > top ? '#ff8a7a' : '#7dffb0' } }, 'Nível: ' + UI.tameLevelText(wild.level, top)),
    ])]));
    // os atributos dele (com que ele viria) e a faixa que a raça pode ter em cada um (para saber se vale a poção)
    if (capped) body.appendChild(el('p', { class: 'small', style: { color: '#ffcf7a' } }, UI.CAPTURE_RULE));
    body.appendChild(el('div', { class: 'docil-stats' }, UI.statPanel(comes, { ranges: true })));
    // joias e montarias do treinador e o petisco do Domador somam docilidade (o servidor faz a mesma conta, até 99%)
    const jewel = trainerFx(Game.s).docility || 0;
    const treat = Game.s.treat && Game.s.treat.tries > 0 ? Game.s.treat : null;
    const extra = jewel + (treat ? treat.bonus : 0);
    body.appendChild(el('p', { class: 'small', style: { marginTop: '8px' } }, 'Chance final = docilidade do monstro × nível (×' + fmtNum(lvMult) + ') × eficácia da poção' + (extra ? ' × ' + fmtPct(1 + extra) + ' (' + [jewel ? 'suas joias' : '', treat ? 'o petisco' : ''].filter(Boolean).join(' e ') + ')' : '') + ', até 99% (a Harmonia Garantida, da Loja de Cristais, docila com certeza). Se ele recusar, a luta recomeça com ele a 15% da vida.'));
    body.appendChild(el('p', { class: 'small muted' }, UI.TAME_RULE));
    if (treat) body.appendChild(el('div', { class: 'rw-line small ok-text' }, [UI.itemIcon(treat.id, 16), (ITEMS[treat.id] ? ITEMS[treat.id].name : 'Petisco') + ': +' + Math.round(treat.bonus * 100) + '% (vale nesta e em mais ' + (treat.tries - 1) + ' tentativa' + (treat.tries - 1 === 1 ? '' : 's') + ').']));
    for (const p of WILD_POTION_IDS) {
      const n = Game.s.potions[p] || 0;
      // a garantida (v0.40) não passa pelo sorteio: 100%, com as mesmas regras (o nível máximo de docilização vale igual)
      const sure = !!POTIONS[p].sure;
      const chance = sure ? 1 : tameChance(wild, top, POTIONS[p].efficacy, extra);
      body.appendChild(el('div', { class: 'potion-opt' }, [
        UI.itemIcon('p:' + p, 32),
        el('div', { style: { flex: 1 } }, [el('div', { class: 'tiny' }, POTIONS[p].name + ' ×' + n), el('div', { class: 'small muted' }, sure
          ? 'Garantida: chance 100%' + (n <= 0 ? ' · só na Loja de Cristais' : '')
          : 'Eficácia ' + fmtPct(POTIONS[p].efficacy) + ' · chance final ' + fmtPct(chance, 1))]),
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
    Tips.maybe('docilizar');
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
      body.appendChild(el('div', { class: 'docil-stats' }, UI.statPanel(wild, { ranges: true })));
    } else if (ctx.mode === 'wild' && won && ctx.released) {
      body.appendChild(el('p', { class: 'small' }, ctx.pack && ctx.pick == null ? 'O bando foi deixado em paz.' : ctx.enemies[ctx.pick || 0].name + ' foi deixado em paz.'));
    } else if (ctx.mode === 'wild' && won && Game.potionCount() === 0) {
      body.appendChild(el('p', { class: 'small' }, 'Você não tem poções de docilização. Compre na Loja.'));
    } else if (ctx.escaped) {
      body.appendChild(el('p', { class: 'small danger-text' }, ctx.enemies[ctx.pick || 0].name + ' venceu a revanche e fugiu.'));
    }
    if (rw.gold) body.appendChild(el('p', null, ['Ouro: ', el('span', { class: 'gold-text' }, '+' + rw.gold), rw.dna ? ' · DNA: ' : '', rw.dna ? el('span', { class: 'dna-text' }, '+' + rw.dna) : null, rw.firstWin ? ' (primeira vitória contra este treinador)' : '']));
    // cristais (v0.36): uma chance por vitória, maior contra monstros de nível alto
    if (rw.crystals) body.appendChild(el('div', { class: 'rw-line ok-text' }, ['Achou cristais! ', UI.rewardChips({ crystals: rw.crystals })]));
    if (rw.passXp) body.appendChild(UI.passGain(rw.passXp, rw.pass));
    if (rw.boosts && rw.boosts.length) body.appendChild(el('p', { class: 'small ok-text' }, 'Bônus da Loja de Cristais: ' + rw.boosts.map((k) => ({ xp: 'XP', gold: 'Ouro', dna: 'DNA' })[k]).join(', ') + ' +50%.'));
    const paid = UI.paidXpText(rw.xpBonus || {});
    if (paid.length) body.appendChild(el('p', { class: 'small ok-text' }, 'Bônus de XP: ' + paid.join(' · ') + '.'));
    if (rw.xpLevel) body.appendChild(el('p', { class: 'small ' + (rw.xpLevel.mult > 0 ? 'muted' : 'danger-text') }, UI.xpLevelText(rw.xpLevel.mult, rw.xpLevel.min, true)));
    if (rw.xp && rw.xp.some((x) => x.gained > 0)) setTimeout(() => Sound.play('level'), 500);
    if ((rw.drops && Object.keys(rw.drops).length) || rw.dropPotions) {
      body.appendChild(el('div', { class: 'rw-line' }, ['Itens: ', UI.rewardChips({ items: rw.drops || {}, potions: rw.dropPotions || {} })]));
    }
    // profissões: o que o Caçador extraiu, receita que caiu e a comida com bônus
    if (rw.extract) {
      const ex = rw.extract;
      if (Object.keys(ex.items || {}).length) body.appendChild(el('div', { class: 'rw-line' }, ['Caçador: ', UI.rewardChips({ items: ex.items }), ex.xp ? ' (+' + ex.xp + ' XP de Caçador' + (ex.up ? ', nível ' + ex.lv + '!' : '') + ')' : '']));
      for (const n of ex.notes || []) body.appendChild(el('p', { class: 'small muted' }, n));
    }
    if (rw.recipe) body.appendChild(el('div', { class: 'rw-line ok-text' }, [UI.itemIcon(rw.recipe, 32), ' Receita encontrada: ' + (ITEMS[rw.recipe] ? ITEMS[rw.recipe].name : rw.recipe) + ' (na bolsa: toque em Aprender).']));
    if (rw.food) body.appendChild(el('p', { class: 'small muted' }, 'Comida com bônus: ' + (rw.food.battles > 0 ? 'vale por mais ' + rw.food.battles + (rw.food.battles > 1 ? ' lutas.' : ' luta.') : 'acabou nesta luta.')));
    if (rw.xp) {
      for (const x of rw.xp) {
        const m = Game.mon(x.id);
        if (!m) continue;
        body.appendChild(el('div', { class: 'result-row' }, [UI.spriteBox(m, 1), el('div', { style: { flex: 1 } }, [
          el('div', { class: 'tiny' }, m.name + ' +' + x.amount + ' XP'),
          x.gained > 0 ? el('div', { class: 'small ok-text' }, 'Subiu de nível! ' + x.before + ' » ' + x.after) : el('div', { class: 'small muted' }, 'Nível ' + m.level + (m.level < MAX_LEVEL ? ' · XP ' + m.xp + '/' + xpToNext(m.level) : ' (máximo)')),
          UI.hpBar(m.hpFrac, m.ko),
        ])]));
      }
    }
    const allKo = !Game.teamMons().some((m) => !m.ko);
    if (!won || allKo) Tips.maybe('cura');
    if (!won) body.appendChild(el('p', { class: 'small' }, 'Seus monstros foram nocauteados (eles podem ser revividos). A Curandeira da vila cuida deles de graça.'));
    else if (allKo) body.appendChild(el('p', { class: 'small' }, 'Sua equipe está toda nocauteada. Volte à vila para curá-la.'));
    for (const nb of rw.newBonds || []) {
      const bt = BOND_TRAITS[nb.type];
      body.appendChild(el('div', { class: 'result-row' }, [el('span', { class: 'trait', style: { color: bt.color } }, bt.name), el('span', { class: 'small' }, nb.a + ' e ' + nb.b + ' lutaram juntos tantas vezes que se tornaram ' + bt.name + '! ' + bt.desc)]));
    }
    const summary = b.summary();
    const reacts = Object.entries(summary.stats.reactions).map(([k, v]) => REACTIONS.find((r) => r.id === k).name + ' ×' + v).join(', ');
    body.appendChild(el('p', { class: 'small muted' }, 'Duração ' + fmtTime(summary.time) + ' · Críticos ' + summary.stats.crits + ' · Esquivas ' + summary.stats.dodges + (summary.stats.joint ? ' · Ataques conjuntos ' + summary.stats.joint : '') + (reacts ? ' · Reações: ' + reacts : '')));
    const actions = [BattleView.statsButton(b), el('button', { class: 'btn primary', onclick: () => { m.close(); Screens.world(); } }, 'Voltar ao mapa')];
    if (!won || allKo) actions.splice(1, 0, el('button', { class: 'btn gold', onclick: () => { m.close(); Game.recall(); } }, 'Voltar à vila'));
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
    const box = el('div', null, [el('h1', null, 'Equipe'), Screens.subTabs(Screens.TEAM_TABS, 'team', (t) => Screens.jobs())]);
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
      acts.push({ label: 'Libertar (+' + releaseDna(m) + ' DNA)', cls: 'danger', disabled: Object.keys(s.monsters).length <= 1, fn: async () => {
        if (!(await UI.confirm('Libertar ' + m.name + '? Ele volta para a natureza e não pode ser recuperado. Você recebe ' + releaseDna(m) + ' DNA'
          + (m.dnaSpent ? ' (inclui metade do DNA investido nele)' : '') + '.', 'Libertar', true))) return;
        Game.act(async () => {
          const r = await Game.cmd('monster.release', { id: m.id });
          UI.toast(m.name + ' voltou para a natureza. +' + r.dna + ' DNA', 'ok');
          Screens.team();
        });
      } });
      return acts;
    };
    const card = (m) => UI.monsterCard(m, { onclick: () => UI.monsterDetail(m, Object.assign(Game.detailOpts(m), { actions: actionsFor(m) })), bonds: Game.bondsOf(m) });
    box.appendChild(el('div', { class: 'panel' }, [
      el('div', { class: 'row' }, [el('h2', { style: { margin: 0 } }, 'Equipe ativa (' + s.team.length + '/' + MAX_TEAM + ')')]),
      el('div', { class: 'grid cols-3 mgrid', style: { marginTop: '10px' } }, Game.teamMons().map(card)),
    ]));
    const res = Game.reserveMons();
    box.appendChild(el('div', { class: 'panel' }, [
      el('h2', null, 'Reserva (' + res.length + ')'),
      res.length ? el('div', { class: 'grid cols-3 mgrid' }, res.map(card)) : el('p', { class: 'muted' }, 'Nenhum monstro na reserva.'),
    ]));
    const st = s.stats;
    box.appendChild(el('p', { class: 'small muted', style: { marginTop: '10px' } }, 'Batalhas ' + st.battles + ' · Vitórias ' + st.wins + ' · Derrotas ' + st.losses + ' · Docilizados ' + st.docilized));
    box.appendChild(el('div', { class: 'btn-row', style: { marginTop: '10px' } }, [Screens.backToWorld()]));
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

  // (Loja: js/systems.js — comprar e vender)

  // ---------------- Laboratório (DNA): mutação e melhorias ----------------
  // abas: mutate (trocar partes), genes (reforço de atributos), traits (traços), abilities (aprimorar habilidades)
  lab(selId, tab, pending) {
    const again = Screens.current === 'lab';   // escolhendo opções: a tela não volta para o topo
    Screens.current = 'lab';
    Screens.topbar();
    tab = tab || 'mutate';
    const s = Game.s;
    const all = Game.teamMons().concat(Game.reserveMons());
    const mon = Game.mon(selId) || all[0];
    const box = el('div', null, [
      el('h1', null, 'Laboratório'),
      el('p', { class: 'lab-dna' }, [UI.icon('dna', 16), ' DNA: ', el('b', { class: 'dna-text' }, fmtInt(s.dna || 0))]),
      UI.howTo('Use DNA para mudar e melhorar seus monstros. Você ganha DNA vencendo lutas e libertando monstros (Equipe › ficha › Libertar).', 'Como funciona o Laboratório'),
    ]);
    // no celular a escolha vira uma fileira que rola para o lado
    const picker = el('div', { class: 'grid cols-3 mgrid picker' }, all.map((m) => UI.monsterCard(m, { selected: m === mon, onclick: () => Screens.lab(m.id, tab) })));
    box.appendChild(el('div', { class: 'panel' }, [el('h2', null, 'Escolha o monstro'), picker]));
    if (!mon) { UI.setScreen(box); return; }
    box.appendChild(Screens.subTabs([['mutate', 'Build'], ['genes', 'Atributos'], ['traits', 'Traços'], ['abilities', 'Níveis']], tab, (t) => Screens.lab(mon.id, t)));
    const panel = el('div', { class: 'panel' }, el('h2', null, mon.name + ' · ' + FAMILIES[mon.family].name + ' · Nv ' + mon.level));
    const focus = { el: null };
    if (tab === 'genes') Screens.labGenes(panel, mon);
    else if (tab === 'traits') Screens.labTraits(panel, mon, pending);
    else if (tab === 'abilities') Screens.labAbilities(panel, mon);
    else focus.el = Screens.labMutate(panel, mon, pending);
    box.appendChild(panel);
    box.appendChild(el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]));
    UI.setScreen(box, { keepScroll: again });
    Tips.maybe('laboratorio');
    // fileira do celular: o monstro escolhido fica visível; a confirmação aparece na tela
    const sel = picker.querySelector('.mcard.selected');
    if (sel && picker.scrollWidth > picker.clientWidth) picker.scrollLeft = sel.offsetLeft - picker.offsetLeft - (picker.clientWidth - sel.offsetWidth) / 2;
    if (focus.el && focus.el.scrollIntoView) (focus.el.scrollTarget || focus.el).scrollIntoView({ block: focus.el.scrollTarget ? 'center' : 'nearest' });
  },
  // botão de gastar DNA: desabilitado sem saldo; ao terminar, volta para a mesma aba
  labButton(label, cost, cmd, args, done, tab) {
    const s = Game.s;
    if (cost == null) return el('button', { class: 'btn small', disabled: true }, 'Máximo');
    return el('button', { class: 'btn small primary', disabled: (s.dna || 0) < cost || null, onclick: () => Game.act(async () => {
      const r = await Game.cmd(cmd, args);
      Sound.play('level');
      UI.toast(done(r), 'ok');
      Screens.lab(args.id, tab);
    }) }, [label + ' · ' + cost + ' ', UI.icon('dna', 12)]);
  },
  // Build: em cada parte, a habilidade escolhida do leque (lab.skill) ou outra parte com a habilidade do novo leque (lab.mutate)
  labMutate(panel, mon, pending) {
    const fam = FAMILIES[mon.family];
    panel.appendChild(UI.howTo('Monte a build: cada parte do corpo oferece um leque de habilidades e você escolhe qual usar (' + skillCost(mon) + ' DNA). '
      + 'Também dá para trocar a parte por outra da família e escolher a habilidade do novo leque (mutação, ' + mutationCost(mon, 'head') + ' DNA). '
      + 'A função do monstro sai das suas escolhas. Trocar a parte especial muda o elemento. As estrelas são do tipo de parte (cabeça, braços...): trocar a parte mantém o nível. '
      + 'Toque numa habilidade do leque para ver o que ela faz (e vê-la em ação) antes de pagar.'));
    if (mon.model || (mon.origin && mon.origin.type === 'global')) {
      panel.appendChild(el('p', { class: 'small gold-text' }, mon.name + ' é uma criatura única: as partes e as habilidades dele não mudam. Atributos, traços e as estrelas das partes podem ser melhorados.'));
      panel.appendChild(UI.abilityList(mon));
      return null;
    }
    const cur = (slot) => mon.parts[slot];
    let preview = null;
    if (pending) {
      preview = JSON.parse(JSON.stringify(mon));
      preview.parts[pending.slot] = pending.idx;
      if (pending.slot === 'special') preview.element = fam.parts.special[pending.idx].element;
      else if (pending.ability) preview.abilities[SLOT_ABILITY[pending.slot]] = pending.ability;
    }
    const ready = pending && (pending.slot === 'special' || pending.ability);
    panel.appendChild(Screens.labRoleLine(mon, ready ? preview : null));
    panel.appendChild(el('div', { class: 'row lab-preview' }, [
      el('div', { style: { textAlign: 'center' } }, [UI.spriteBox(mon, 3, 'sprite-big'), el('div', { class: 'tiny muted' }, 'ATUAL')]),
      preview && pending.idx !== cur(pending.slot) ? el('div', { style: { textAlign: 'center' } }, [UI.spriteBox(preview, 3, 'sprite-big'), el('div', { class: 'tiny gold-text' }, 'PRÉVIA')]) : null,
    ]));
    const SLOT_TXT = { basic: 'ataque básico', passive: 'passiva', special1: 'especial', special2: 'especial' };
    for (const slot of PART_SLOTS) {
      const opts = fam.parts[slot];
      const abSlot = SLOT_ABILITY[slot];
      const row = el('div', { class: 'lab-part' }, [el('h3', { style: { marginBottom: '6px' } }, PART_SLOT_NAMES[slot] + (abSlot ? ' » ' + SLOT_TXT[abSlot] : ' » elemento'))]);
      if (abSlot) {
        // leque da parte atual (ou da parte escolhida para a mutação)
        const shownIdx = pending && pending.slot === slot ? pending.idx : cur(slot);
        const part = opts[shownIdx];
        row.appendChild(el('div', { class: 'small muted' }, (shownIdx === cur(slot) ? 'Leque de ' : 'Leque da nova parte, ') + part.name + ':'));
        const leque = el('div', { class: 'row', style: { gap: '6px' } });
        for (const a of part.pool) {
          const inUse = shownIdx === cur(slot) && mon.abilities[abSlot] === a;
          const chosen = pending && pending.slot === slot && pending.ability === a;
          leque.appendChild(el('div', {
            class: 'part-opt ab-opt' + (inUse ? ' current' : '') + (chosen ? ' chosen' : ''),
            title: ABILITIES[a].desc || '',
            onclick: () => { if (!inUse) Screens.lab(mon.id, 'mutate', { slot, idx: shownIdx, ability: a }); },
          }, [abilityName(ABILITIES[a], mon.element), ' ', Screens.abRoleTag(a), inUse ? el('span', { class: 'tiny muted' }, ' em uso') : null]));
        }
        row.appendChild(leque);
      }
      row.appendChild(el('div', { class: 'small muted', style: { marginTop: '6px' } }, abSlot ? 'Trocar a parte (mutação):' : 'Parte (define o elemento):'));
      const list = el('div', { class: 'row', style: { gap: '6px' } });
      opts.forEach((p, idx) => {
        const current = cur(slot) === idx;
        const chosen = pending && pending.slot === slot && pending.idx === idx && !current;
        list.appendChild(el('div', {
          class: 'part-opt' + (current ? ' current' : '') + (chosen ? ' chosen' : ''),
          title: abSlot ? 'Leque: ' + p.pool.map((a) => abilityName(ABILITIES[a], mon.element)).join(', ') : 'Define o elemento',
          onclick: () => { if (!current) Screens.lab(mon.id, 'mutate', { slot, idx }); },
        }, abSlot ? p.name : p.name + ' (' + ELEMENTS[p.element].name + ')'));
      });
      row.appendChild(list);
      panel.appendChild(row);
    }
    let confirmBox = null;
    if (pending) {
      const slot = pending.slot, abSlot = SLOT_ABILITY[slot];
      const mutation = pending.idx !== cur(slot);
      const p = fam.parts[slot][pending.idx];
      const kids = [];
      if (slot === 'special') kids.push(el('p', null, 'Trocar a parte especial por "' + p.name + '": o elemento vira ' + ELEMENTS[p.element].name + ' e as habilidades elementais passam a usá-lo.'));
      else {
        kids.push(el('p', null, mutation ? 'Trocar ' + PART_SLOT_NAMES[slot].toLowerCase() + ' por "' + p.name + '"' + (pending.ability ? ' e usar ' + abilityName(ABILITIES[pending.ability], mon.element) + '.' : '.')
          : 'Trocar ' + abilityName(ABILITIES[mon.abilities[abSlot]], mon.element) + ' por ' + abilityName(ABILITIES[pending.ability], mon.element) + '.'));
        if (pending.ability) {
          // a habilidade em ação antes de pagar: o próprio monstro (com a parte nova) usando
          if (typeof AbilityDemo !== 'undefined') kids.push(UI.abilityDemo(ABILITIES[pending.ability], { mon: preview, el: preview.element, star: partLv(mon, slot) }));
          kids.push(UI.abilityBlock(ABILITIES[pending.ability], SLOT_TXT[abSlot].toUpperCase(), mon.element, p.name, { lv: partLv(mon, slot), stats: UI.abilityStats(mon), mon: preview, demo: false }));
        }
        else kids.push(el('p', { class: 'small gold-text' }, 'Escolha acima a habilidade do novo leque.'));
        if (partLv(mon, slot) > 1) kids.push(el('p', { class: 'small muted' }, 'O nível da parte continua: ' + partLv(mon, slot) + ' estrelas.'));
      }
      const cost = mutation ? mutationCost(mon, slot) : skillCost(mon);
      const done = () => mon.name + (mutation ? ' sofreu uma mutação!' : ' aprendeu a usar ' + abilityName(ABILITIES[pending.ability], mon.element) + '!');
      const buttons = el('div', { class: 'btn-row' }, [
        ready ? Screens.labButton(mutation ? 'Aplicar mutação' : 'Trocar habilidade', cost, mutation ? 'lab.mutate' : 'lab.skill',
          mutation ? { id: mon.id, slot, idx: pending.idx, ability: pending.ability || undefined } : { id: mon.id, slot, ability: pending.ability }, done, 'mutate')
          : el('button', { class: 'btn small', disabled: true }, 'Escolha a habilidade'),
        el('button', { class: 'btn small', onclick: () => Screens.lab(mon.id, 'mutate') }, 'Cancelar'),
      ]);
      kids.push(buttons);
      confirmBox = el('div', { class: 'panel lab-confirm', style: { marginTop: '12px', background: '#16263a' } }, kids);
      panel.appendChild(confirmBox);
      // no celular a confirmação é alta: a tela rola até os botões (fora da barra de baixo)
      confirmBox.scrollTarget = buttons;
    }
    panel.appendChild(el('h3', { style: { marginTop: '12px' } }, 'Habilidades atuais'));
    panel.appendChild(UI.abilityList(mon));
    return confirmBox;
  },
  // selo pequeno com a função para a qual a habilidade mais puxa
  abRoleTag(id) {
    const r = BUILD_ROLE[id];
    if (!r) return null;
    let best = null;
    for (const k of ROLE_ORDER) if (r[k] > 0 && (!best || r[k] > r[best])) best = k;
    return best ? el('span', { class: 'role', style: { color: ROLES[best].color, borderColor: ROLES[best].color } }, ROLES[best].name) : null;
  },
  // "Função da build: Tanque" (e como fica com a escolha em prévia)
  labRoleLine(mon, preview) {
    const now = monsterRole(mon);
    const next = preview ? monsterRole(preview) : now;
    const badge = (r) => (r ? el('span', { class: 'role', style: { color: ROLES[r].color, borderColor: ROLES[r].color } }, ROLES[r].name) : el('span', { class: 'muted' }, '—'));
    const kids = [el('b', null, 'Função da build: '), badge(now)];
    if (preview && next !== now) kids.push(' → ', badge(next));
    const box = el('div', { class: 'small lab-role' }, kids);
    // de onde vem a função e a esquiva: só ao tocar (v0.37: menos texto)
    const who = preview || mon, role = preview && next ? next : now;
    const src = dodgeSources(who);
    box.appendChild(UI.chipRow([
      role ? { label: 'De onde vem', off: true, text: 'A função vem de: ' + UI.roleWhy(who, role).join(', ') + '.' } : null,
      src.length ? { label: 'Esquiva', color: '#9fe0ff', text: 'Esquiva: ' + src.join(', ') + ' (quanto mais rápido, mais esquiva).' }
        : { label: 'Sem esquiva', off: true, text: 'Não esquiva (sem biologia, traço ou habilidade de esquiva).' },
    ]));
    return box;
  },
  labGenes(panel, mon) {
    const st = computeStats(mon);
    panel.appendChild(UI.howTo('Cada reforço dá +' + Math.round(GENE_STEP * 100) + '% no atributo, até ' + GENE_MAX + ' reforços por atributo. O teto da família continua valendo.'));
    const list = el('div', { class: 'lab-list' });
    for (const k of STAT_KEYS) {
      const d = familyStatDef(mon.family, k);
      const lv = geneLevel(mon, k);
      const capped = st[k] >= d.cap;
      const cost = geneCost(mon, k);
      list.appendChild(el('div', { class: 'lab-row' }, [
        el('div', { class: 'lab-info' }, [
          el('b', null, STAT_DEFS[k].name),
          el('span', { class: 'small' }, fmtStat(k, st[k]) + (capped ? ' (no teto)' : ' · teto ' + fmtStat(k, d.cap))),
          el('span', { class: 'lab-dots', title: lv + ' de ' + GENE_MAX }, '●'.repeat(lv) + '○'.repeat(GENE_MAX - lv)),
        ]),
        capped && cost != null ? el('button', { class: 'btn small', disabled: true }, 'No teto')
          : Screens.labButton('Reforçar', cost, 'lab.gene', { id: mon.id, stat: k }, () => 'Reforço aplicado: ' + STAT_DEFS[k].name + ' de ' + mon.name + '.', 'genes'),
      ]));
    }
    panel.appendChild(list);
  },
  labTraits(panel, mon, pending) {
    const fam = FAMILIES[mon.family];
    const cost = traitCost(mon);
    const role = monsterRole(mon);
    panel.appendChild(UI.howTo('Os traços decidem como o monstro luta (o principal é o cérebro dele) e têm efeitos reais. Escolha um traço novo para o principal ou para o segundo (o segundo conta pela metade). '
      + (role ? 'Função de ' + mon.name + ': ' + ROLES[role].name + ' — traço principal que combina com ela vale 50% a mais (marcado com +). ' : '') + 'Cada troca custa ' + cost + ' DNA.'));
    const allowed = Object.keys(fam.traitWeights || {}).filter((t) => TRAITS[t]);
    const fits = (t) => !!(role && TRAITS[t].roles.includes(role));
    for (const slot of [0, 1]) {
      const cur = mon.traits[slot] || null;
      const row = el('div', { class: 'lab-trait' }, [el('h3', null, slot === 0 ? 'Traço principal' : 'Segundo traço'),
        cur ? UI.fold(el('span', { class: 'trait', style: { color: TRAITS[cur].color } }, TRAITS[cur].name), () => el('p', { class: 'small' }, traitText(cur))) : el('p', { class: 'small' }, 'Nenhum.')]);
      const opts = el('div', { class: 'row', style: { gap: '6px' } });
      for (const t of allowed) {
        if (t === cur || (slot === 1 && t === mon.traits[0]) || (slot === 0 && t === mon.traits[1])) continue;
        const chosen = pending && pending.slot === slot && pending.trait === t;
        opts.appendChild(el('button', { class: 'btn small trait-opt' + (chosen ? ' active' : ''), style: { color: TRAITS[t].color }, title: slot === 0 && fits(t) ? 'Combina com a função' : '', onclick: () => Screens.lab(mon.id, 'traits', { slot, trait: t }) }, TRAITS[t].name + (slot === 0 && fits(t) ? ' +' : '')));
      }
      if (slot === 1 && cur) {
        const chosen = pending && pending.slot === 1 && pending.trait === null;
        opts.appendChild(el('button', { class: 'btn small' + (chosen ? ' active' : ''), onclick: () => Screens.lab(mon.id, 'traits', { slot: 1, trait: null }) }, 'Tirar'));
      }
      row.appendChild(opts);
      if (pending && pending.slot === slot) {
        const t = pending.trait;
        row.appendChild(el('div', { class: 'panel', style: { marginTop: '8px', background: '#16263a' } }, [
          el('p', { class: 'small' }, t ? [el('span', { class: 'trait', style: { color: TRAITS[t].color } }, TRAITS[t].name), ' ' + traitText(t)] : 'Tirar o segundo traço.'),
          el('div', { class: 'btn-row' }, [
            Screens.labButton('Confirmar', cost, 'lab.trait', { id: mon.id, slot, trait: t }, () => mon.name + ' mudou de jeito!', 'traits'),
            el('button', { class: 'btn small', onclick: () => Screens.lab(mon.id, 'traits') }, 'Cancelar'),
          ]),
        ]));
      }
      panel.appendChild(row);
    }
  },
  // Níveis das partes: cada TIPO de parte (cabeça, braços, pernas/cauda, corpo, parte especial) sobe de 1 a 5
  // estrelas com DNA; trocar a parte mantém o nível. A ficha mostra o que cada estrela dá (a atual em destaque).
  labAbilities(panel, mon) {
    const pct = (v) => Math.round(v * 100) + '%';
    panel.appendChild(UI.howTo('Cada parte do corpo sobe de 1 a ' + PART_LV_MAX + ' estrelas. O nível é do tipo de parte, não da parte: com a cabeça em 5 estrelas, qualquer cabeça que o monstro usar fica em 5 estrelas. '
      + 'Por estrela: habilidades com +' + pct(PART_LV.power) + ' de poder, +' + pct(PART_LV.effect) + ' na duração dos efeitos e -' + pct(PART_LV.cost) + ' de energia; passiva +' + pct(PART_LV.passive) + '; parte especial com marcas +' + pct(PART_LV.mark) + ' mais longas e reações +' + pct(PART_LV.reaction) + ' mais fortes. Toque numa habilidade para ver os valores de cada estrela.'));
    const abs = monsterAbilities(mon);
    const stats = UI.abilityStats(mon);
    const SLOTS = [['head', 'special1', 'ESPECIAL'], ['arms', 'basic', 'ATAQUE BÁSICO'], ['legs', 'special2', 'ESPECIAL'], ['body', 'passive', 'PASSIVA'], ['special', null, 'ELEMENTO']];
    const list = el('div', { class: 'lab-list' });
    for (const [slot, abSlot, label] of SLOTS) {
      const lv = partLv(mon, slot);
      const cost = partLvCost(mon, slot);
      list.appendChild(el('div', { class: 'lab-row' }, [
        el('div', { class: 'lab-info' }, [
          el('b', null, PART_SLOT_NAMES[slot]),
          el('span', { class: 'small muted' }, partName(mon, slot)),
          UI.stars(lv, 14),
        ]),
        cost == null ? el('span', { class: 'small gold-text' }, 'Máximo') : Screens.labButton('Subir para ' + (lv + 1) + '★', cost, 'lab.part', { id: mon.id, slot }, () => PART_SLOT_NAMES[slot] + ' de ' + mon.name + ' agora tem ' + (lv + 1) + ' estrelas.', 'abilities'),
      ]));
      list.appendChild(abSlot ? UI.abilityRow(abs[abSlot], label, mon.element, null, { lv, stats, showStars: false, mon }) : UI.elementPartRow(mon, partName(mon, slot)));
    }
    panel.appendChild(list);
  },

  // ---------------- Menu ("Mais" no celular) ----------------
  // Menu Mais (v0.37: em grade de ícones, agrupado; antes era uma lista comprida com explicações)
  more() {
    const s = Game.s;
    const body = el('div', null);
    let grid = null;
    const group = (title) => { body.appendChild(el('div', { class: 'menu-group' }, title)); grid = el('div', { class: 'menu-grid' }); body.appendChild(grid); };
    const tile = (icon, label, fn, o = {}) => grid.appendChild(el('button', { class: 'menu-tile' + (o.cls ? ' ' + o.cls : ''), title: o.title || label,
      onclick: () => { m.close(); fn(); } }, [UI.icon(icon, 24), el('span', null, label), o.badge ? el('span', { class: 'badge' }, String(o.badge)) : null]));
    if (s) {
      group('Jogo');
      tile('home', 'Voltar à vila', () => Game.recall(), { cls: 'gold', title: 'Leva você de volta à vila (fora de combate): lá a Curandeira cura a equipe de graça' });
      tile('map', 'Viagem rápida', () => Screens.travel());
      tile('gift', 'Recompensa diária', () => Screens.daily(), { cls: Game.dailyReady() ? 'primary' : '', badge: Game.dailyReady() ? '!' : null });
      tile('calendar', 'Eventos', () => Screens.events(), { badge: Game.eventsAlert && Game.eventsAlert() ? '!' : null });
      tile('star', 'Passe de Temporada', () => Screens.seasonPass());
      tile('crystal', 'Loja de Cristais', () => Screens.crystalShop());
      tile('shop', 'Mercado', () => Screens.market(), { title: 'Mercado de Jogadores' });
      tile('sword', 'Coliseu', () => Screens.pvp(), { title: 'Coliseu: ranking e defesa' });
      if (Game.character) tile('person', 'Meu visual', () => Screens.character(true));
    }
    group('Conta e ajuda');
    tile('gear', 'Configurações', () => Screens.settings());
    if (Game.account) tile('key', 'Conta', () => Screens.account(), { title: 'Conta Google e apagar a conta' });
    tile('help', 'Como jogar', () => Screens.help());
    if (Game.isStaff()) tile('shield', 'Moderação', () => Screens.moderation());
    if (Game.config.dev) {
      tile('arena', 'Arena de Testes', () => Screens.sandbox());
      if (s) tile('map', 'Teleportar (dev)', () => Screens.devTeleport());
    }
    group('App');
    if (PWA.canInstall()) tile('install', 'Instalar app', () => PWA.install(), { cls: 'primary' });
    if (PWA.canFullscreen()) tile('play', PWA.isFullscreen() ? 'Sair da tela cheia' : 'Tela cheia', () => PWA.toggleFullscreen());
    tile('door', 'Tela inicial', () => Screens.title());
    if (Game.account) tile('door', 'Sair da conta', () => Game.act(() => Game.logout()));
    if (s) {
      tile('door', 'Apagar progresso', async () => {
        if (!(await UI.confirm('Apagar todo o progresso desta conta no servidor? Você volta ao começo, com a equipe inicial. Esta ação não pode ser desfeita.', 'Apagar', true))) return;
        Game.act(async () => { await Game.cmd('account.reset'); Screens.starter(); });
      }, { cls: 'danger' });
    }
    body.appendChild(el('p', { class: 'small muted menu-foot' }, 'O progresso fica salvo no servidor, na sua conta'
      + (Game.account ? ' (' + (Game.character ? Game.character.name : Game.account.username) + ')' : '') + '. Beast Arena v' + GAME_VERSION + '.'
      + (UI.isTouch() ? '' : ' Atalhos: B Bolsa · E Equipe · P Profissões · J Diário · O Social · M mapa.')));
    const m = UI.modal(body, { title: 'Menu', narrow: true });
  },

  // ---------------- Viagem rápida (lugares já visitados) ----------------
  travel() {
    Game.load(async () => {
      const r = await Game.cmd('world.places');
      const rows = r.places.length ? r.places.map((pl) => el('div', { class: 'item-row' }, [
        el('div', { class: 'it-info' }, [el('b', null, pl.name), pl.here ? el('span', { class: 'small muted' }, 'Você está aqui') : null]),
        el('button', { class: 'btn small primary', disabled: pl.here || (!r.free && (Game.s.crystals || 0) < r.price) || null, onclick: () => { md.close(); Game.act(async () => {
          const t = await Game.cmd('world.travel', { map: pl.id });
          Game.notes(t.notes || []);
          Screens.world();
        }); } }, r.free ? 'Ir' : ['Ir · ' + r.price + ' ', UI.icon('crystal', 13)]),
      ])) : [el('p', { class: 'muted' }, 'Você ainda não conhece outros lugares além da vila.')];
      const md = UI.modal(el('div', null, [el('p', { class: 'small muted' }, 'Vá direto para um lugar que você já visitou' + (r.free ? ' (grátis para assinantes).' : ' por ' + r.price + ' cristais. Para a vila é de graça: Voltar à vila.'))].concat(rows)), { title: 'Viagem rápida', narrow: true });
    });
  },

  // ---------------- Ajuda (Como jogar), em abas ----------------
  help(tab) {
    tab = tab || 'comeco';
    Screens.current = 'help';
    if (Game.s) Screens.topbar(); else UI.hideChrome();
    const E = ECONOMY;
    const li = (...parts) => el('li', null, parts);
    const reactionItems = REACTIONS.map((r) => el('li', null, [el('b', { style: { fontWeight: 'normal', color: ELEMENTS[r.trigger].color } }, r.name + ': '), r.desc]));
    const traitItems = TRAIT_IDS.map((t) => el('li', null, [el('span', { class: 'trait', style: { color: TRAITS[t].color } }, TRAITS[t].name), ' ' + traitText(t),
      el('span', { class: 'muted' }, ' (combina com ' + TRAITS[t].roles.map((r) => ROLES[r].name).join(', ') + ')')]));
    const roleItems = ROLE_IDS.map((r) => el('li', null, [el('span', { class: 'role', style: { color: ROLES[r].color, borderColor: ROLES[r].color } }, ROLES[r].name), ' ' + ROLES[r].desc]));
    const comboItems = Object.keys(COMBOS).map((k) => el('li', null, [el('b', { style: { fontWeight: 'normal', color: COMBOS[k].colors[1] } }, COMBOS[k].name + ' '),
      '(' + k.split('+').map((e) => ELEMENTS[e].name).join(' + ') + '): ' + COMBOS[k].desc]));
    const resItems = ELEMENT_IDS.map((e) => el('li', null, [el('b', { style: { fontWeight: 'normal', color: ELEMENTS[e].color } }, RESONANCE[e].name + ' '), '(2 ou mais de ' + ELEMENTS[e].name + '): ' + RESONANCE[e].desc + '.']));
    const statItems = STAT_KEYS.map((k) => el('li', null, STAT_DEFS[k].name + ': ' + ({
      hp: 'se chegar a 0 o monstro é nocauteado (pode ser revivido).',
      enRegen: 'quanta energia o monstro ganha por segundo.',
      castSpd: 'reduz o tempo de conjuração das habilidades (não a duração dos efeitos).',
      atkSpd: 'ataques básicos por segundo com um alvo no alcance (cada básico gasta um pouco de energia).',
      moveSpd: 'rapidez na arena (monstros grandes andam mais devagar); para quem sabe esquivar, quanto mais rápido, mais esquiva.',
      elem: 'escala o dano elemental.',
      str: 'escala o dano físico e a força de empurrões/arremessos.',
      def: '% a menos de dano físico recebido.',
      edef: '% a menos de dano elemental recebido.',
      crit: 'chance de acerto crítico (+25% de dano e efeito especial da habilidade).',
    })[k]));
    const TABS = {
      comeco: [
        el('p', null, 'Beast Arena é um auto battler: você monta a equipe (1 a 3 monstros) e as lutas acontecem sozinhas. Cada monstro decide o que fazer pelos traços, energia, habilidades e o cenário.'),
        el('h3', null, 'Primeiros passos'),
        el('ul', null, [
          li('Fale com o Guia Elias na praça da vila: quem tem "!" em cima tem algo para você. A missão atual aparece no alto do mapa; o Diário guarda todas.'),
          li('Ande com o joystick (no pé do mapa; em Configurações você muda o lugar dele ou volta a andar tocando no chão) e toque nas pessoas para conversar. As saídas ficam nas bordas do mapa (setas brilhando); as vermelhas com cadeado abrem com a história.'),
          li('Saia da vila para o Bosque, vença monstros selvagens e docilize os que quiser na equipe.'),
          li('Mais › Voltar à vila leva você de volta de qualquer lugar (fora de combate).'),
          li('Montaria: toque em Montar numa sela da Bolsa e você já sai montado. Depois, o botão da montaria, no canto do mapa (ao lado do menu), monta e desce com um toque. As que voam (Grifo, Fênix e Grande Fênix) passam por cima de árvores, pedras, casas e da água.'),
        ]),
        el('h3', null, 'Na vila'),
        el('ul', null, [
          li('Curandeira Amara: cura a equipe de graça.'),
          li('Vendedor Kenji: poções, Tônicos, Elixires e Sementes da Vida; compra os materiais que os monstros deixam cair.'),
          li('Cientista Nadia: o Laboratório (mutação e melhorias com DNA).'),
          li('Mestra Soraya: o Coliseu (PvP e ranking).'),
          li('Artesã Iolanda: a Oficina das Profissões (ferramentas, receitas e a bancada para fabricar).'),
        ]),
        el('h3', null, 'Dicas'),
        el('p', null, 'As dicas aparecem uma vez, na hora certa, e ficam guardadas na sua conta.'),
        Game.s ? el('div', { class: 'btn-row' }, [el('button', { class: 'btn small', onclick: () => Game.act(() => Tips.reset()) }, 'Rever as dicas')]) : null,
        el('h3', null, 'Jogo online'),
        el('p', null, 'O Beast Arena roda no servidor: é ele que controla o mundo, sorteia os monstros, decide cada luta, a docilização e as recompensas e guarda o progresso na sua conta. O aparelho mostra o que o servidor decidiu, por isso o jogo precisa de internet e é igual para todos.'),
      ],
      lutas: [
        el('h3', null, 'A luta'),
        el('ul', null, [
          li('A luta é automática. Abaixo da arena: Pausar, velocidade (1x, 2x, 4x), Detalhes (próxima habilidade e energia de cada monstro) e Pular (resolve na hora).'),
          li('Aba Lutadores: sua equipe e os inimigos lado a lado, com o que cada um está fazendo (conjurando ou a próxima especial) e os status em ícones, os mesmos da arena. Toque num monstro para ver o nome e o tempo de cada status.'),
          li('Vitórias dão experiência (dividida entre quem lutou: ' + UI.XP_SPLIT_TEXT + '; nocauteados ganham metade), ouro e DNA, e às vezes cristais e itens raros: quanto maior o nível do monstro vencido, maiores e mais raras as recompensas (cristais, essências, Elixires, Sementes da Vida e, do nível 20 em diante, poções). Revanche contra um treinador já vencido dá metade da experiência, do ouro e do DNA.'),
          li('Subir de nível: os primeiros níveis passam em poucas vitórias (do 1 ao 20, umas 2 horas de luta) e cada faixa pede mais (do 20 ao 40, umas 4 h; do 40 ao 60, umas 6 h; do 60 ao 80, umas 10 h; do 80 ao 90, umas 15 h). Do 90 ao 100 é muito farm: umas 30 h. As missões também dão experiência, pelo nível delas.'),
          li(UI.XP_LEVEL_RULE + ' No mapa, o nível em cinza avisa que aquele monstro não dá experiência a nenhum monstro da sua equipe e o nível apagado, que dá menos mesmo escolhendo bem quem luta. Ouro, DNA e itens não mudam.'),
          li('O Passe de Temporada premium e a assinatura dão +' + Math.round(PAID_XP.pass * 100) + '% e +' + Math.round(PAID_XP.sub * 100) + '% de experiência (monstros e profissões); somam com o Bônus de XP da Loja de Cristais.'),
          li('Vida e nocautes continuam depois da luta. A Curandeira cura de graça; Tônicos e Elixires curam e a Semente da Vida revive (aba Bolsa).'),
        ]),
        el('h3', null, 'Docilizar'),
        el('p', null, 'Depois de vencer um selvagem, use uma poção: a chance é a docilidade do monstro vezes a diferença de nível vezes a eficácia da poção. Se ele recusar, a luta recomeça com ele a 15% da vida; repita até conseguir ou acabarem as poções. Contra um bando, você escolhe qual docilizar, e na revanche só ele volta.'),
        el('p', null, UI.TAME_RULE + ' Monstros do seu nível ou abaixo aceitam fácil; trazer um monstro de nível mais alto que a sua equipe para pular etapas fica bem difícil.'),
        el('p', null, UI.CAPTURE_RULE),
        el('h3', null, 'Bandos'),
        el('p', null, 'Às vezes os selvagens andam em bando: de 3 a 6 da mesma família, com um líder (no mapa, o monstro com dois companheiros e a pegada com o tamanho do bando). Cada um vale menos, mas são muitos: golpes em área, controle em grupo e quem protege os aliados rendem mais. Enquanto o líder (coroa dourada) está de pé o bando bate mais forte; derrubá-lo abala o bando. Nas regiões avançadas o líder uiva para curar o bando, eles cercam o mesmo alvo e alguns atacam pelos flancos.'),
        el('h3', null, 'Cenário vivo'),
        el('p', null, 'Os golpes de área deixam o chão com o efeito do elemento: fogo queima (e incendeia arbustos), água molha e atrasa, eletricidade dá choque e terra atola. Os chãos reagem: fogo na água vira vapor, terra na água vira areia movediça, eletricidade na poça eletrifica a poça inteira. Os objetos também: a Mureta e a Barricada seguram tiros, barris quebram em poças e óleo, o Barril de Pólvora e o Cristal Instável explodem em cadeia, o Cupinzeiro vira buraco, a Colmeia solta um enxame, a Ânfora Sagrada cura todos em volta, o Gêiser jorra e o Pilar Rachado desaba. Alguns monstros usam o cenário de propósito (Terremoto, Desmoronamento, Jardim Vital, Totem).'),
        el('h3', null, 'Energia e habilidades'),
        el('p', null, 'Cada monstro tem 4 habilidades, uma de cada parte do corpo: ataque básico (braços), passiva (corpo) e dois especiais (cabeça e pernas/cauda). Cada parte oferece um leque de opções, e no Laboratório você escolhe qual usar: é assim que se monta a build. A energia sobe com o tempo; quando atinge o custo do especial planejado, ele é conjurado. Movimentar-se e usar o cenário não gasta energia.'),
        el('h3', null, 'Estratégia vale mais que nível'),
        el('p', null, 'Subir de nível ajuda, em toda luta e para os dois lados: cada nível acima do alvo dá +' + Math.round(LEVEL_GAP.above * 100) + '% de dano e cada nível abaixo, −' + Math.round(LEVEL_GAP.below * 100) + '% (até ' + LEVEL_GAP.max + ' níveis de diferença). E cada monstro só enfrenta inimigos até ' + LEVEL_CAP + ' níveis acima dele: quem está mais abaixo fica de fora da luta. Mas planejar vale mais que alguns níveis, e contra chefes a Formação Completa vale ainda mais (+' + Math.round(FORMATION.full.dmg * FORMATION.bossMult * 100) + '%). O que mais pesa:'),
        el('ul', null, [
          li('Funções (saem da build): Tanque segura e protege, Suporte cura, Atacante, Atirador e Controlador causam o estrago. Não é o corpo que decide: um monstro de corpo pesado pode virar suporte ou atacante, conforme as habilidades, traços e reforços que você escolher. A função não dá atributos; o que conta são as peças. Tanque + Suporte + dano formam a Formação Completa (+' + Math.round(FORMATION.full.dmg * 100) + '% de dano e -' + Math.round(FORMATION.full.dmg * 100) + '% de dano recebido para todos).'),
          li('Traços: cada um muda a luta de verdade. O traço principal é o cérebro do monstro: decide o jeito de lutar (o Estrategista guarda o controle para interromper quem conjura, o Protetor fica colado no aliado mais frágil, o Caçador persegue o mais ferido...). O traço principal que combina com a função vale 50% a mais (Afinidade); o segundo traço vale metade (efeitos e jeito de lutar). Troque traços no Laboratório.'),
          li('Elementos: reações entre elementos diferentes, Ressonância entre iguais e Ataques Combinados quando dois monstros de elementos diferentes atacam juntos.'),
        ]),
        el('h3', null, 'Controle, esquiva e tamanho'),
        el('ul', null, [
          li('Controle repetido vale menos: depois de atordoado, petrificado ou apavorado, o monstro fica alguns segundos imune a outro controle forte (chefes e Alfas por mais tempo). Lentidão, silêncio, cegueira e provocação repetidos logo valem metade, depois um quarto.'),
          li('Esquivar é especial: só esquiva quem tem biologia, traço ou habilidade para isso (Agilidade, Estrutura Leve, Sexto Sentido, Pele Escorregadia, os traços Defensivo e Covarde, e habilidades como Recuo Ágil, Passo Fantasma, Reflexos, Cortina de Fumaça e Contra-golpe). E a velocidade pesa: quanto mais rápido, mais esquiva; monstro lento e pesado quase não esquiva. A ficha do monstro mostra se ele esquiva e por quê.'),
          li('Monstros grandes são mais lentos e pesados. Contra ataques anunciados (áreas marcadas, golpes carregados, projéteis lentos) quem sabe esquivar dá um passo rápido e sai ileso.'),
        ]),
        el('h3', null, 'Selvagens (Alfa) e regiões'),
        el('p', null, 'Todo monstro selvagem é um Alfa: luta como 3 monstros (muita vida, golpes que pegam dois de uma vez e resistência a controles). Levar menos monstros deixa a luta bem mais difícil, mas dá mais XP para cada um. Quanto mais longe na história, mais espertos são os inimigos (focam quem está para cair, interrompem, esquivam, atacam juntos) e mais comportamentos o Alfa tem: fúria, escudo, ondas de choque.'),
        el('h3', null, 'Elementos e reações'),
        el('p', null, 'Não existe vantagem de tipo: o elemento só habilita os efeitos das habilidades elementais. Golpes de Água deixam o alvo Molhado, de Eletricidade deixam Eletrizado e de Terra deixam Enlameado. Combinar elementos causa reações:'),
        el('ul', null, reactionItems),
        el('h3', null, 'Ressonância (elementos iguais)'),
        el('ul', null, resItems),
        el('h3', null, 'Ataques Conjuntos e Combinados'),
        el('p', null, 'Às vezes um aliado se junta a um ataque especial (mais em momentos-chave; Companheiros 5x mais): os dois golpes ficam mais fortes, e se os elementos forem diferentes nasce um Ataque Combinado no alvo:'),
        el('ul', null, comboItems),
        el('h3', null, 'Cenário'),
        el('p', null, 'Cada local tem objetos e zonas próprios: pedras e caixotes para arremessar, abóboras que curam, cristais e cogumelos que dão energia, arbustos que protegem de projéteis, rochas vulcânicas que explodem, para-raios, poças de água, lama, lava e fontes curativas. Monstros Agitados usam muito mais o cenário.'),
        el('p', { class: 'keys-only' }, ['Teclado: ', el('span', { class: 'kbd' }, 'ESPAÇO'), ' pausar · ', el('span', { class: 'kbd' }, '1'), ' ', el('span', { class: 'kbd' }, '2'), ' ', el('span', { class: 'kbd' }, '3'), ' velocidade · ', el('span', { class: 'kbd' }, 'D'), ' detalhes']),
      ],
      monstros: [
        el('p', null, 'Cada monstro é único: na natureza, partes do corpo, habilidades, atributos, tamanho e traços são sorteados. Depois, no Laboratório, você monta a build: escolhe a habilidade de cada parte, troca partes, traços e reforça atributos. Níveis vão de 1 a 100 e nenhum atributo passa do teto da família.'),
        el('h3', null, 'Atributos'),
        el('ul', null, statItems.concat([li('Tamanho: quanto maior, mais lento e mais fácil causar e receber críticos; também aumenta o peso e aparece no visual.'), li('Peso: dificulta ser empurrado, puxado ou arremessado.')])),
        el('h3', null, 'Funções (saem da build)'),
        el('p', { class: 'small' }, 'A função é calculada pelas habilidades escolhidas, pelos traços e pelos reforços de DNA. Ela não dá atributos: conta para a Formação, para a afinidade do traço principal e para o jeito de o monstro lutar.'),
        el('ul', null, roleItems),
        el('h3', null, 'Traços de personalidade'),
        el('p', { class: 'small' }, 'Cada traço tem efeitos reais na luta e um jeito de lutar. O traço principal que combina com a função do monstro vale 50% a mais; o segundo traço vale metade.'),
        el('ul', null, traitItems),
        el('h3', null, 'Vínculos'),
        el('p', null, 'Monstros que lutam juntos muitas vezes (a partir de ' + BOND_TUNING.battlesToBond + ' batalhas) podem virar Companheiros (5x mais ataques conjuntos) ou Apaixonados (se um cair, o outro se enfurece).'),
      ],
      economia: [
        el('h3', null, 'Ouro'),
        el('p', null, 'Vem das lutas (mais quanto maior o nível do monstro vencido), das missões (pelo nível da missão) e da venda de materiais. Compra poções e remédios no Vendedor.'),
        el('h3', null, 'DNA e Laboratório'),
        el('p', null, 'Vitórias (mais contra monstros de nível alto), missões e monstros libertados dão DNA (libertar devolve metade do DNA investido no monstro). No Laboratório da Cientista Nadia:'),
        el('ul', null, [
          li('Habilidades da build: escolha outra habilidade do leque da parte (' + skillCost({ level: 1 }) + ' DNA).'),
          li('Mutação: troca uma parte do corpo e você escolhe a habilidade do novo leque (' + mutationCost({ level: 1 }, 'head') + ' DNA; a parte especial, que muda o elemento, ' + mutationCost({ level: 1 }, 'special') + ').'),
          li('Atributos: +' + Math.round(GENE_STEP * 100) + '% por reforço, até ' + GENE_MAX + ' em cada atributo, sem passar do teto da família.'),
          li('Traços: troca o traço principal ou o segundo (' + traitCost({ level: 1 }) + ' DNA).'),
          li('Níveis das partes (1 a ' + PART_LV_MAX + ' estrelas): cabeça, braços, pernas/cauda, corpo e parte especial. O nível é do tipo de parte, então trocar a parte não perde as estrelas. Por estrela: +' + Math.round(PART_LV.power * 100) + '% de poder, +' + Math.round(PART_LV.effect * 100) + '% na duração dos efeitos e -' + Math.round(PART_LV.cost * 100) + '% de energia nas habilidades; +' + Math.round(PART_LV.passive * 100) + '% na passiva; marcas e reações mais fortes na parte especial.'),
        ]),
        el('h3', null, 'Cristais'),
        el('p', null, 'A moeda especial. Vem de conquistas, missões e capítulos da história (mais nas de nível alto), primeira vitória contra cada chefe, recompensa diária, temporadas do Coliseu e, às vezes, das vitórias (a chance sobe com o nível do monstro vencido), ou de pacotes comprados no app da Google Play. Toque no contador de cristais para abrir a Loja de Cristais: bônus de XP, ouro e DNA, cura imediata, poções especiais, Tinta de Monstro e mais.'),
        el('h3', null, 'Energia (do domador)'),
        el('p', null, 'Limita só as atividades especiais: cada luta contra um Soberano gasta ' + ENERGY.cost.regional + ', contra um Boss Global ' + ENERGY.cost.global + ' e cada luta no Coliseu ' + ENERGY.cost.pvp + ' e cada recurso coletado pelas profissões de ' + gatherEnergy(1, 'comum') + ' a ' + gatherEnergy(JOB_MAX, 'lendario') + '. Explorar, lutar na natureza e contra treinadores e seguir a história nunca gastam. Ela volta sozinha (1 a cada ' + ENERGY.regenMinutes + ' min, ' + Math.round(24 * 60 / ENERGY.regenMinutes) + ' por dia, até o teto de ' + ENERGY.max + '). As missões diárias (Diário › Diárias) dão, somadas, mais um dia inteiro de energia, e dá para comprar recargas de +' + ENERGY.buy.amount + ' com cristais (o preço sobe a cada compra no dia e volta ao começo à meia-noite UTC). Missões, recargas e prêmios passam do teto, até ' + ENERGY.cap + '. Não é a mesma coisa que a energia dos monstros durante a luta.'),
        el('h3', null, 'Mercado de Jogadores'),
        el('p', null, 'Os preços são dos jogadores: venda ouro, DNA, monstros e os itens das profissões (recursos, ferramentas, receitas, comidas, joias, selas, skins e poções) por cristais, ou crie pedidos de compra. O que está à venda fica guardado até alguém aceitar, você cancelar ou passar 7 dias. Quem recebe cristais paga ' + Math.round(MARKET_FEE * 100) + '% de taxa. Mais › Mercado de Jogadores.'),
      ],
      chefes: [
        el('p', null, 'Chefes não têm fraqueza de elemento: têm provas, e cada prova tem uma resposta, a função-chave. Cada raça tem só algumas funções-chave (veja na ficha do monstro), então cada chefe pede uma mistura diferente de raças. Leia o painel do chefe (toque nele no mapa): ele mostra a resposta de cada prova e o que falta na sua equipe.'),
        el('p', null, 'Num chefe, o efeito que responde a uma prova pega vindo de qualquer monstro da equipe; fora do golpe carregado, porém, ele resiste a controles.'),
        el('ul', null, [
          li('Golpe carregado → Paralisia: atordoar, petrificar, apavorar, confundir ou silenciar durante a carga interrompe o golpe. Fora da carga, chefes resistem a controles.'),
          li('Ondas → Cura: ferem a equipe toda de tempos em tempos; curas nas especiais seguram.'),
          li('Regeneração → Ferimentos: sangrar ou envenenar corta a cura do chefe.'),
          li('Carapaça → Quebra de defesa: corta o dano; só a Defesa Reduzida abre a guarda.'),
          li('Fúria → Enfraquecimento: cresce com o tempo; enfraquecer ou cansar o chefe segura.'),
          li('Espinhos → Tiro: quem bate corpo a corpo apanha de volta; ataque básico de longe não.'),
          li('Forma Etérea → Magia: o dano físico quase não entra; ataque básico elemental entra inteiro.'),
          li('Miasma → Purificação: a cura da equipe cai muito por alguns segundos; purificar tira.'),
          li('Silêncio → Cura contínua: a equipe fica sem especiais por alguns segundos; cura no ataque básico ou na passiva continua.'),
          li('Imparável → Proteção: nem na carga os controles pegam; escudos, Proteger e Casulo seguram o golpe carregado.'),
          li('Caçada → Proteção: o chefe salta no monstro com menos vida; proteger, trocar de lugar, casulo ou escudo salvam (quem esquiva escapa).'),
          li('Couraça de golpes → Golpes rápidos: a couraça segura todo o dano e só quebra com muitos acertos em poucos segundos (conta golpes, não força); se não quebrar, a nevasca leva quase toda a vida da equipe.'),
          li('Ar tóxico → Purificação: a arena envenena sem parar e as doses se acumulam até matar; purificar zera.'),
          li('Fuga → Velocidade: o chefe foge o tempo todo; investidas, saltos, Acelerar e deixá-lo Lento alcançam, e dano alto acaba antes do veneno.'),
          li('Golpe em cadeia → Provocação: golpe enorme num monstro só, que repete no próximo se derrubar; Provocar leva o golpe para um tanque de muita vida.'),
          li('Canto dos Ecos → as provas de quem vier: o chefe chama a versão fraca de outro chefe, um de cada vez; leve uma equipe que responde a provas diferentes.'),
          li('Caos → Proteção: o dano muda a cada conjuração e, com pouca vida, vem o golpe imenso; contra ele cada escudo segura o triplo.'),
        ]),
        el('h3', null, 'Soberanos (Bosses Regionais)'),
        el('p', null, 'Um por região, enfrentado sozinho com até 3 monstros. Cada jogador tem o seu Soberano sorteado, que fica esperando até ser vencido: quem perde pode estudar o chefe e voltar preparado. Vencer dá experiência, ouro, DNA e prêmios (a primeira vitória contra cada um dá cristais); depois dela, o Soberano leva alguns minutos para voltar.'),
        el('h3', null, 'Bosses Globais'),
        el('p', null, 'Seis criaturas únicas: quatro em covis que abrem com a história e, na segunda parte, a Baleia Celeste (no Paraíso) e A Verdade (no Vazio), os chefes dos capítulos 12 e 13. Só em grupo (2 a 6 jogadores; 6 monstros divididos entre o grupo) e muito difíceis.'),
        el('h3', null, 'Caçada aos Soberanos'),
        el('p', null, 'Depois de vencer A Verdade, todo dia um chefe do vale (qualquer Soberano ou Boss Global) volta no nível 90, o mesmo para todos os jogadores: a caçada fica na aba Eventos (menu do canto do mapa), com o chefe de hoje no banner. Vá até o mapa dele (o Diário mostra qual é e a seta leva até lá) e enfrente-o sozinho, com até 3 monstros. Cada tentativa gasta 60 de energia e é um chefe por dia. Vencendo, dá para docilizá-lo com a poção especial, e ele vem já no nível 90.'),
        el('h3', null, 'Docilizar um chefe'),
        el('p', null, 'Só com a poção especial (Poção Soberana para Soberanos, Poção Celeste para Bosses Globais), uma tentativa por vitória, logo depois de vencer, e com chance baixa. Todo chefe docilizado continua sendo a criatura única dele, bem menor e com as versões equilibradas das habilidades: o Laboratório não muda as partes nem as habilidades. O Boss Global docilizado também não pode ser trocado nem vendido.'),
      ],
      profissoes: [
        el('p', null, 'Todo treinador pode aprender as ' + JOB_IDS.length + ' profissões e levar cada uma do nível 1 ao ' + JOB_MAX + '. A Oficina das Profissões fica na vila (Artesã Iolanda), com a bancada onde se fabrica. Em Equipe › Profissões você vê os níveis, as receitas, a Oficina e o equipamento.'),
        el('h3', null, 'Coleta'),
        el('ul', null, GATHER_JOB_IDS.map((j) => li(JOBS[j].name + ' (' + JOBS[j].tool.toLowerCase() + '): ' + JOBS[j].desc))),
        el('ul', null, [
          li('XP de coleta: coletando. Para começar, compre a ferramenta de nível 1 na Oficina (' + JOB_TUNING.toolPrice + ' ouro). As de nível 2 a ' + JOB_MAX + ' o Ferreiro faz.'),
          li('Uma ferramenta de nível N coleta recursos até o nível N, e você só usa ferramenta até o nível da sua profissão (a melhor que dá entra sozinha).'),
          li('Os recursos nascem pelos mapas (cada canal tem os seus): quanto mais longe da vila, maior o nível. Toque num deles e espere de 1 a 60 segundos, conforme a raridade e o nível. Andar interrompe.'),
          li('Raridades: ' + JOB_RARITY_IDS.map((r) => JOB_RARITY[r].name).join(', ') + '. Há lendário de nível 1 e comum de nível 10. Cada recurso aceita alguns jogadores diferentes (' + JOB_RARITY_IDS.map((r) => JOB_RARITY[r].max).join('/') + ', do comum ao lendário), cada um coleta uma vez; quando todos coletaram, outro nasce no lugar ' + JOB_TUNING.respawnSec + ' segundos depois. Recurso que ninguém termina some depois de alguns minutos.'),
          li('Cada recurso gasta energia conforme a raridade: ' + JOB_RARITY_IDS.map((r) => gatherEnergy(1, r) + ' (' + JOB_RARITY[r].name.toLowerCase() + ')').join(', ') + ', em qualquer nível.'),
          li('Pesca: na margem da água (e na lava do vulcão). Na água funda, só com uma montaria que nada (selas do Domador): os peixes de lá são mais raros.'),
          li('Caçador: não precisa procurar nada. Depois de cada vitória contra selvagens (e chefes), extrai recursos de cada monstro vencido, docilizado ou não, sem gastar energia. O nível do recurso vem do nível do monstro, e o bumerangue precisa alcançá-lo.'),
        ]),
        el('h3', null, 'Fabricação'),
        el('ul', null, CRAFT_JOB_IDS.map((j) => li(JOBS[j].name + ': ' + JOBS[j].desc))),
        el('ul', null, [
          li('XP de fabricação: fabricando na bancada. Primeiro consiga a receita: algumas a Oficina vende; as outras caem de monstros (raras) e chefes (sempre nos Bosses Globais), vêm de missões e eventos, ou do Mercado. Use "Aprender" na bolsa: a receita fica com você para sempre.'),
          li('Receita e ferramenta só até o nível da profissão. Recurso ou receita bem abaixo do seu nível rende menos XP.'),
          li('Cada receita rende o XP de coletar os ingredientes dela: ingrediente raro, mais XP. Joias, selas e skins com XP de profissão, o Passe de Temporada premium (+' + Math.round(PAID_XP.pass * 100) + '%) e a assinatura (+' + Math.round(PAID_XP.sub * 100) + '%) aceleram todas as profissões.'),
          li('Obras-primas: receitas raras que usam os recursos lendários. Fora delas, o lendário vale muito na venda e no Mercado.'),
          li('Comidas com bônus valem nas próximas lutas que não são PvP (uma de cada vez). Joias e skin se equipam na Bolsa (Itens ou Equipamento: 1 colar, 2 anéis e 1 skin). A sela vale montada: toque em Montar nela, na Bolsa, e depois use o botão da montaria, no canto do mapa, para descer e montar com um toque.'),
        ]),
        el('h3', null, 'Comércio'),
        el('p', null, 'Tudo das profissões (recursos, ferramentas, receitas, comidas, poções, joias, selas e skins) pode ser vendido no Vendedor (ouro), trocado entre jogadores ou negociado no Mercado de Jogadores (cristais).'),
      ],
      social: [
        el('ul', null, [
          li('Toque em outro jogador para ver o perfil, sussurrar, convidar para o grupo, pedir troca, desafiar para duelo, adicionar amigo, bloquear ou denunciar.'),
          li('Duelo: desafie qualquer jogador do mesmo mapa, tocando nele ou em Social › Neste mapa (não precisa chegar perto). Lutam as equipes dos dois, sem XP, sem prêmio e sem mexer na vida dos monstros. A vitória aparece no chat de todos e o perfil mostra o seu placar contra cada jogador. Cada lado só enfrenta monstros até ' + LEVEL_CAP + ' níveis acima do seu mais fraco.'),
          li('Não perturbe (Configurações): ninguém pode desafiar você para duelos nem sussurrar; o chat do mapa e do grupo continuam.'),
          li('Chat: /w nome mensagem (sussurro), /r mensagem (responder), /g mensagem (grupo). O botão Log mostra as últimas conversas.'),
          li('Troca: os dois montam a oferta (monstros, ouro, cristais, DNA, poções, itens), marcam PRONTO e confirmam. O servidor confere tudo de novo na hora; quem recebe cristais paga a taxa do mercado.'),
          li('Coliseu (PvP): escolha uma equipe de defesa e enfrente a defesa de outros domadores escolhidos pelo servidor perto da sua pontuação. Cada luta gasta ' + ENERGY.cost.pvp + ' de energia; no fim da temporada todos recebem prêmios pelo correio.'),
          li('Diário › Bestiário registra cada família e elemento que você viu e docilizou; Diário › Conquistas dá prêmios e títulos para mostrar no perfil.'),
          li('Entre todo dia para pegar a recompensa diária (a sequência reinicia se você pular um dia). Prêmios e presentes chegam em Social › Correio.'),
        ]),
        el('h3', null, 'No celular'),
        el('ul', null, [
          li('Deite o celular durante a luta para ver a arena maior.'),
          li('O botão voltar do aparelho fecha a janela aberta ou volta ao Mundo.'),
          li('Instale o jogo (Menu › Instalar app ou, no iPhone, Compartilhar › Adicionar à Tela de Início) para abrir pelo ícone, em tela cheia.'),
        ]),
      ],
    };
    const box = el('div', { class: 'panel help' }, [
      el('h1', null, 'Como jogar'),
      Screens.subTabs([['comeco', 'Começo'], ['lutas', 'Lutas'], ['monstros', 'Monstros'], ['economia', 'Economia'], ['profissoes', 'Profissões'], ['chefes', 'Chefes'], ['social', 'Social']], tab, (t) => Screens.help(t)),
    ].concat(TABS[tab] || TABS.comeco, [
      el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [el('button', { class: 'btn', onclick: () => (Game.s ? Screens.world() : Screens.title()) }, 'Voltar')]),
    ]));
    UI.setScreen(box);
  },

  // ---------------- Desenvolvimento: teleporte para testar mapas ----------------
  devTeleport() {
    Game.load(async () => {
      const r = await Net.call('GET', 'api/dev/content/maps');
      const body = el('div', { class: 'menu-list' }, r.list.map((id) => el('button', { class: 'btn block', onclick: () => {
        m.close();
        Game.act(async () => { await Game.cmd('dev.teleport', { map: id }); Screens.world(); });
      } }, id)));
      const m = UI.modal(body, { title: 'Teleportar (dev)', narrow: true });
    });
  },

  // ---------------- Arena de Testes ----------------
  sandboxState: null,
  sandbox() {
    if (!Game.config.dev) return Game.s ? Screens.world() : Screens.title();
    Screens.current = 'sandbox';
    if (Game.s) Screens.topbar(); else UI.hideChrome();
    const st = this.sandboxState || (this.sandboxState = {
      A: { source: 'random', size: 3, level: 10, family: 'any', element: 'any', trait: 'any' },
      B: { source: 'random', size: 3, level: 10, family: 'any', element: 'any', trait: 'any' },
      biome: 'forest', bond: 'none', teams: null, sim: null, arena: '', arenas: null,
    });
    if (!st.arenas) Net.cmd('dev.arenas').then((r) => { st.arenas = r.arenas; if (Screens.current === 'sandbox') Screens.sandbox(); }).catch(() => { st.arenas = []; });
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
        el('span', null, 'Local'), sel(st.biome, BIOME_IDS.map((b) => [b, BIOMES[b].name]), (v) => { st.biome = v; }),
        el('span', { title: 'Arenas desenhadas de conteudo/arenas (só para "Assistir")' }, 'Arena desenhada'), sel(st.arena, [['', 'Sorteada do local']].concat((st.arenas || []).map((a) => [a.id, a.name])), (v) => { st.arena = v; }),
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
    box.appendChild(el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [el('button', { class: 'btn', onclick: () => (Game.s ? Screens.world() : Screens.title()) }, 'Voltar')]));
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
    const r = await Net.cmd('dev.sandbox.watch', { A: st.teams.A, B: st.teams.B, biome: st.biome, bond: st.bond, arena: st.arena || undefined });
    const battle = new Battle(JSON.parse(JSON.stringify(r.setup)));
    Screens.current = 'battle';
    BattleView.start(battle, {
      title: 'Arena de Testes · ' + (battle.arenaName || BIOMES[battle.biomeId].name), area: battle.biomeId,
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
            BattleView.statsButton(b),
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
