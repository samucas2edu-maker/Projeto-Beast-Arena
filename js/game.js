'use strict';
// =============================================================
// Estado do jogo (espelho do servidor) e todas as telas/fluxos.
// O servidor é a autoridade: gera os monstros, decide as lutas, as
// docilizações e as recompensas, controla o mundo e guarda o
// progresso. O aparelho só mostra o estado recebido e envia pedidos
// (Net.cmd para comandos, World para o mundo em tempo real).
// =============================================================

const GAME_VERSION = '0.51.0';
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
      // o jogo no aparelho ficou para trás (v0.45): a tela inicial baixa a versão do servidor e recarrega, com os
      // botões de jogar travados até lá (js/updater.js). A volta do login com o Google fica no endereço para depois
      if (!Updater.note(this.config.version)) { Screens.title(); return; }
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
    vinculo: 'O vínculo com a conta Google expirou. Tente de novo em Menu › Ajustes › Conta.',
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
    UI.toast('Bem-vindo! Você está jogando como convidado: vincule sua conta Google em Menu › Ajustes › Conta para não perder o progresso.', 'ok', 6000);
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
    if (this.isGuest() && !(await UI.confirm('Você está jogando como convidado. Ao sair, só dá para voltar a este progresso se vincular uma conta Google antes (Menu › Ajustes › Conta). Sair mesmo assim?', 'Sair mesmo assim', true))) return;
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
  // (v0.46) vê a perfeição dos monstros antes de vencer: o colar Visão do Outro Mundo ou o Traje de Apoiador Oficial
  seesPerfection() { return !!(this.s && trainerFx(this.s).sight); },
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
  // traço de batalha aprendido (v0.43): a linha do resultado da luta e o aviso das outras lutas (chefe, caçada, ilha)
  traitNewsText(nt) {
    const d = BATTLE_TRAITS[nt.trait];
    if (!d) return '';
    return nt.mon + ' aprendeu o traço de batalha ' + d.name + (nt.partner ? ' (com ' + nt.partner + ')' : '') + '! '
      + (nt.equipped ? (nt.replaced && BATTLE_TRAITS[nt.replaced] ? 'Entrou no lugar de ' + BATTLE_TRAITS[nt.replaced].name + '.' : 'Já está em uso.')
        : 'Os dois espaços estão trancados: ficou guardado (troque no Laboratório).');
  },
  traitNewsRow(nt) {
    const d = BATTLE_TRAITS[nt.trait] || { name: nt.trait, color: '#fff', desc: '' };
    return el('div', { class: 'result-row' }, [el('span', { class: 'trait', style: { color: d.color } }, d.name), el('span', { class: 'small' }, this.traitNewsText(nt) + ' ' + d.desc)]);
  },
  traitNews(list) {
    for (const nt of list || []) if (!(BATTLE_TRAITS[nt.trait] || {}).bond || nt.partner) UI.toast(this.traitNewsText(nt), 'ok');
    if ((list || []).length) Tips.maybe('tracos');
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
  // missão acompanhada na tela do mundo: a escolhida (trackId: "Ir para a Caçada" acompanha a caçada), senão a
  // principal ativa, senão a mais recente
  trackId: null,
  // (v0.49.1, pedido do dono do jogo: "a caçada ao soberano deveria ser pela aba eventos, clicando em um botão e sendo
  // teleportado para o lugar") "Ir para a Caçada": o servidor leva até a área da caçada, de qualquer lugar (hunt.go);
  // a tela volta ao mapa acompanhando a caçada (lá, a seta aponta o chefe do dia). "Sair": de volta para onde se estava
  async huntGo() {
    await this.act(async () => {
      await this.cmd('hunt.go');
      Screens.closeHuntPanel();
      this.trackId = 'cacada';
      Screens.world();
    });
  },
  async huntLeave() {
    await this.act(async () => {
      await this.cmd('hunt.leave');
      Screens.closeHuntPanel();
      if (this.trackId === 'cacada') this.trackId = null;   // fora da área, a seta volta para a missão de antes
      Screens.world();
    });
  },
  // os avisos de quem chega num mapa: o nome e, na Ilha dos Desafios e na área da caçada, como funcionam
  _arrival: null,
  arrived() {
    const map = World.map;
    this._arrival = null;
    if (!map) return;
    UI.toast(map.name + (map.private ? ' · só você e o seu grupo aqui dentro' : World.channels > 1 ? ' · canal ' + World.channel : ''));
    if (map.challenge) UI.toast('Ilha dos Desafios: só o líder do grupo começa as lutas, e quem estiver perto dele luta junto.', 'ok', 5500);
    // (v0.49.1) a área da Caçada aos Soberanos: o chefe do dia está no círculo, e a saída leva de volta
    if (map.hunt) UI.toast('Toque no chefe de hoje para caçar. A saída, ao sul, leva você de volta.', 'ok', 5500);
  },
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
      // chegou com outra tela aberta (v0.49.1: "Ir para a Caçada" sai da aba Eventos ou do Diário, e o mapa novo chega
      // antes da tela do mapa): os avisos da chegada esperam por ela (Screens.world)
      if (m.first && World.map) { if (Screens.current === 'world') this.arrived(); else this._arrival = World.map.id; }
      if (World.map && Screens.current === 'world') {
        Tips.maybe('mundo');
        if (Game.trackedQuest()) Tips.maybe('missao');
        if (!World.map.safe) Tips.maybe('selvagem');
      }
    });
    World.on('chat', (c) => Chat.onMessage(c));   // (v0.50) o chat: a janela, os avisos e o canto do mapa (js/chat.js)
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
    Ranked.bind();   // (v0.50) as partidas do Ranqueado (js/ranked.js)
    World.on('bye', (b) => {
      // o servidor foi atualizado: a tela inicial atualiza o jogo antes de deixar voltar (js/updater.js)
      if (b.reason === 'version') { Updater.outdated(); return; }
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
      // (v0.51) fled: na última tentativa que o servidor aceita, o selvagem foge mesmo vencido
      if (expected.fled) ctx.fled = true;
      if ((!won || ctx.fled) && ctx.refights > 0) ctx.escaped = true;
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
  // v0.45: a aba Mais virou Menu (uma tela com três menus separados: Atividades, Loja e Ajustes)
  NAV_TABS: [['world', 'Mundo', 'map'], ['team', 'Equipe', 'team'], ['bag', 'Bolsa', 'bag'], ['diary', 'Diário', 'quest'], ['social', 'Social', 'social'], ['more', 'Menu', 'more']],
  // a aba de baixo de cada tela das abas (e das abas internas delas)
  TAB_OF: { world: 'world', prebattle: 'world', team: 'team', jobs: 'team', bag: 'bag', quests: 'diary', daily: 'diary', dex: 'diary', ach: 'diary', social: 'social', more: 'more' },
  tabOf(screen) {
    if (Object.prototype.hasOwnProperty.call(Screens.TAB_OF, screen)) return Screens.TAB_OF[screen];
    // v0.45: as telas de dentro (lojas, Coliseu, Mercado, Configurações...) ficam na aba de onde o jogador veio: o
    // Coliseu aberto pela Mestra, no mapa, volta ao mapa; aberto pelo Menu, volta ao Menu (topbar guarda a aba)
    return Screens._origin || (screen === 'shop' || screen === 'lab' ? 'world' : 'more');
  },
  // as telas das abas de baixo (e as abas internas delas): no cabeçalho, sem a seta de voltar
  ROOTS: ['world', 'team', 'jobs', 'bag', 'quests', 'daily', 'dex', 'ach', 'social', 'more'],
  // o ícone do cabeçalho de cada tela (UI.screenHead)
  ICON_OF: { team: 'team', jobs: 'team', bag: 'bag', quests: 'quest', daily: 'quest', dex: 'quest', ach: 'quest', social: 'social', more: 'more',
    shop: 'shop', lab: 'lab', pvp: 'sword', ranked: 'crest', market: 'shop', crystals: 'crystal', store: 'offer', pass: 'star', events: 'calendar', event: 'calendar', settings: 'gear',
    account: 'key', help: 'help', moderation: 'shield', sandbox: 'arena', character: 'person' },
  // a seta de voltar do cabeçalho: das telas de dentro para a aba de onde vieram (a vila, para as lojas e o Laboratório;
  // o Menu, para Configurações, Conta, Eventos...); antes de entrar no jogo, para a tela inicial
  parentOf(cur) {
    if (cur === 'world' || cur === 'title') return null;
    if (!Game.s) return () => Screens.title();
    if (Screens.ROOTS.includes(cur)) return null;
    const tab = Screens.tabOf(cur);
    return () => Screens.go(tab);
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
  TEAM_TABS: [['team', 'Monstros', 'team'], ['jobs', 'Profissões', 'craft']],
  // Bolsa: os itens e o equipamento do treinador (antes em Profissões › Equipamento)
  BAG_TABS: [['items', 'Itens', 'bag'], ['gear', 'Equipamento', 'person']],
  // atalhos de teclado (computador; v0.37): B Bolsa, E Equipe, P Profissões, J Diário, M mapa, O Social. Não valem
  // escrevendo, com uma janela aberta, na luta nem antes de entrar no jogo
  // (v0.47: L abre a Loja)
  KEYS: { b: () => Screens.bag(), e: () => Screens.team(), p: () => Screens.jobs(), j: () => Screens.quests(), m: () => Screens.world(), o: () => Screens.social(), l: () => Screens.store() },
  KEY_SCREENS: ['world', 'team', 'bag', 'jobs', 'quests', 'daily', 'dex', 'ach', 'social', 'shop', 'lab', 'help', 'market', 'pvp', 'ranked', 'settings', 'events', 'store', 'crystals', 'pass'],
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
  // v0.45: o "Voltar ao mundo" do pé das telas saiu (a barra de abas e a seta do cabeçalho já levam de volta); as
  // fileiras que o tinham sozinho ficam vazias e somem (.btn-row:empty)
  backToWorld() { return null; },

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
    // a aba de onde as telas de dentro foram abertas (tabOf)
    if (Object.prototype.hasOwnProperty.call(Screens.TAB_OF, Screens.current)) Screens._origin = Screens.TAB_OF[Screens.current];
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
    // os valores grandes sem o espaço ("100mil", "1,0mi"): com a fonte que encolhe na tela estreita, a barra cabe em
    // 360 px mesmo com tudo alto (v0.47.1: a conta de teste do administrador passava da largura da tela)
    const amt = (n) => fmtAmount(n).replace(/ (mil|mi)$/, '$1');
    tb.appendChild(el('div', { class: 'res' }, [
      el('span', { title: 'Ouro' }, [UI.icon('coin', 16), el('b', null, amt(s.gold))]),
      el('span', { class: 'res-dna', title: 'DNA: mutação e melhorias no Laboratório' }, [UI.icon('dna', 15), el('b', null, amt(s.dna || 0))]),
      // v0.47: o "+" dos cristais leva à Loja (os pacotes de cristais), como nos outros jogos
      el('span', { class: 'res-crystal', title: 'Cristais: toque para comprar na Loja', onclick: () => { if (Screens.current !== 'battle' && Screens.store) Screens.store('crystals'); } }, [UI.icon('crystal', 16), el('b', null, amt(s.crystals || 0)), el('i', { class: 'res-plus', 'aria-hidden': 'true' }, '+')]),
      el('span', { class: 'res-energy', title: 'Energia: chefes e Coliseu', onclick: () => { if (Screens.current !== 'battle' && Screens.energyInfo) Screens.energyInfo(); } }, [UI.icon('bolt', 15), el('b', null, String(energyInfo(s, Date.now()).v))]),
      // poções: só quantas o jogador tem (v0.41, pedido do dono do jogo); quais são, na Bolsa (um toque leva até lá)
      el('span', { class: 'res-pots', title: 'Poções de docilização (veja quais na Bolsa)', onclick: () => { if (Screens.current !== 'battle') Screens.bag(); } }, [UI.icon('potion', 16),
        el('b', null, String(POTION_IDS.reduce((n, p) => n + (s.potions[p] || 0), 0)))]),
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
        UI.toast(BattleView.locked ? 'A luta está acontecendo! Lutas contra chefes e contra jogadores vão até o fim.' : 'A luta está acontecendo! Use PULAR para ver o resultado agora.', 'warn');
        return true;
      case 'world':
        // com o chat aberto, o "voltar" do celular fecha o chat (v0.50.1)
        if (Chat.view) { Chat.close(); return true; }
        return false;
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
      default: {
        if (!Game.s) { Screens.title(); return true; }
        const up = Screens.parentOf(Screens.current);
        if (up) up(); else Screens.world();
        return true;
      }
    }
  },

  // ---------------- Título ----------------
  // v0.41 (pedido do dono do jogo: "uma tela inicial melhor"): a cena animada cobre a tela toda (js/titleart.js: o
  // amanhecer, o Coliseu, os monstros no penhasco), com o logotipo em cima e o painel de entrar embaixo (no celular
  // deitado, à direita). Quem já joga vê a própria equipe e o personagem; quem chega, a vitrine gerada pelo servidor.
  title() {
    Screens.current = 'title';
    UI.hideChrome();
    Sound.music('title');
    const scene = el('canvas', { class: 'ts-scene', 'aria-hidden': 'true' });
    const logo = el('canvas', { class: 'ts-logo', role: 'img', 'aria-label': 'Beast Arena' });
    // (v0.47.1, pedido do dono do jogo: sem a frase "Monstros únicos · Batalhas táticas" embaixo do logotipo)
    const head = el('div', { class: 'ts-head' }, [el('h1', { class: 'sr-only' }, 'Beast Arena'), logo]);
    const stage = el('div', { class: 'ts-stage' });
    const panel = el('div', { class: 'ts-panel' });
    // som: liga e desliga a música (o volume fica nas Configurações)
    const soundBtn = el('button', { class: 'btn ts-sound', type: 'button' });
    const install = el('button', { class: 'btn' + (PWA.canInstall() ? '' : ' hidden'), 'data-install': '', onclick: () => PWA.install() }, [UI.icon('install', 14), ' Instalar']);
    const help = el('button', { class: 'btn', onclick: () => Screens.help() }, [UI.icon('help', 14), ' Como jogar']);
    // v0.45: a versão do jogo é conferida (e o jogo atualizado sozinho) antes de deixar entrar: os botões de jogar
    // passam por Updater.gate e ficam travados enquanto isso (Updater.panel mostra o progresso)
    const locks = [];
    const lock = (b) => { locks.push(b); return b; };
    const gate = (fn) => () => Updater.gate(fn);
    if (Game.account) {
      const who = Game.character ? Game.character.name : null;
      panel.appendChild(lock(el('button', { class: 'btn big ts-play', onclick: gate(() => Game.continueGame()) }, [UI.icon('play', 16), Game.s ? ' Jogar' : ' Começar'])));
      panel.appendChild(el('p', { class: 'ts-hint' }, who ? 'Conectado como ' + who + (Game.isGuest() ? ' (convidado)' : '') + '.' : Game.isGuest() ? 'Conta de convidado: crie o seu personagem.' : 'Conectado: crie o seu personagem.'));
      if (Game.isGuest()) {
        panel.appendChild(lock(Screens.googleButton(gate(() => Game.linkGoogle()), 'Continuar com o Google')));
        panel.appendChild(el('p', { class: 'ts-hint' }, 'Vincule sua conta Google para não perder o progresso e para comprar, conversar e negociar.'));
      }
      if (Game.config.dev) panel.appendChild(lock(el('button', { class: 'btn', onclick: gate(() => Screens.sandbox()) }, 'Arena de Testes')));
      panel.appendChild(el('div', { class: 'ts-row' }, [help, install, el('button', { class: 'btn', onclick: () => Game.act(() => Game.logout()) }, [UI.icon('door', 14), ' Sair']), soundBtn]));
    } else {
      // v0.40: começa como convidado (sem a conta Google) ou entra com a conta Google (quem já vinculou, em
      // qualquer aparelho; na primeira vez com a conta Google a conta nasce e o jogo pede o personagem)
      panel.appendChild(lock(el('button', { class: 'btn big ts-play', onclick: gate(() => Game.act(() => Game.playAsGuest())) }, [UI.icon('play', 16), ' ', 'Jogar como convidado'])));
      panel.appendChild(el('p', { class: 'ts-hint' }, 'Sem cadastro: o progresso fica neste aparelho até você vincular uma conta Google.'));
      panel.appendChild(lock(Screens.googleButton(gate(() => Game.googleLogin()))));
      if (Game.config.devLogin) panel.appendChild(lock(el('button', { class: 'btn small ts-dev', onclick: gate(() => Screens.devLogin()) }, 'Entrar sem Google (teste)')));
      panel.appendChild(el('div', { class: 'ts-row' }, [help, install, soundBtn]));
      panel.appendChild(el('p', { class: 'ts-note' }, ['Ao jogar, você concorda com os ', el('a', { href: 'termos.html' }, 'Termos de Uso'),
        ' e com a ', el('a', { href: 'privacidade.html' }, 'Política de privacidade'), '. O jogo pede à Google só o identificador da conta (nada de e-mail, nome ou foto). Indicado para maiores de 13 anos.']));
    }
    panel.insertBefore(Updater.panel(locks), panel.firstChild);
    panel.appendChild(Screens.legalLinks());
    panel.appendChild(el('div', { class: 'ts-ver' }, 'Versão ' + GAME_VERSION + (Game.config.dev ? ' · servidor de testes' : '')));
    const paintSound = () => {
      const on = Settings.v.music > 0;
      soundBtn.innerHTML = '';
      soundBtn.appendChild(UI.icon(on ? 'sound' : 'mute', 18));
      soundBtn.setAttribute('aria-label', on ? 'Desligar a música' : 'Ligar a música');
      soundBtn.title = on ? 'Desligar a música' : 'Ligar a música';
    };
    soundBtn.onclick = () => {
      if (Settings.v.music > 0) { Screens._musicWas = Settings.v.music; Settings.set('music', 0); }
      else Settings.set('music', Screens._musicWas || 0.35);
      Sound.ensure();
      Sound.music('title', true);
      paintSound();
    };
    paintSound();
    const box = el('div', { class: 'ts' }, [scene, head, stage, panel]);
    UI.setScreen(box, { title: true });
    // no penhasco: a equipe e o personagem de quem já joga; senão, a vitrine (também gerada pelo servidor)
    const team = Game.s ? Game.teamMons().slice(0, 4) : [];
    const avatar = Game.character && Game.character.look ? Game.character.look : null;
    const art = TitleArt.mount(box, scene, logo, stage, { logoBox: head, mons: team.length ? team : (Screens._showcase || []), avatar });
    if (!team.length && !Screens._showcase) {
      Net.showcase().then((r) => { Screens._showcase = r.monsters; if (box.isConnected) art.setActors(r.monsters); }).catch(() => { /* só enfeite */ });
    }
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

  // ---------------- Monstros iniciais (os mesmos para todos) ----------------
  // Desde a v0.41 (pedido do dono do jogo) não há tela de escolha: os três iniciais (Tanque, Atacante e Suporte) vêm
  // juntos ao começar e o jogador já cai na vila, com o Guia esperando
  starter() {
    Screens.current = 'starter';
    UI.hideChrome();
    Game.load(async () => {
      const r = await Game.cmd('starter.choose', {});
      UI.toast('Sua equipe: ' + (r.team || []).join(', ') + '. De presente: 5 Poções Dócil, 1 Poção Serena, a Poção do Aprendiz e ' + ECONOMY.startGold + ' de ouro.', 'ok', 6500);
      Screens.world();
      Game.notes(r.notes);
    });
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
    // os avisos de um mapa que chegou com outra tela aberta (só se ainda é o mesmo mapa)
    if (Game._arrival) { if (World.map && World.map.id === Game._arrival) Game.arrived(); else Game._arrival = null; }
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
      UI.screenHead('Diário', { hint: 'A história e as tarefas dos moradores. O progresso é conferido pelo servidor: vencer monstros e chefes, docilizar, visitar lugares, juntar itens e conversar com NPCs.' }),
      Screens.diaryTabs('quests'),
      list,
      el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]),
    ]));
    Game.load(async () => {
      await Game.refreshQuests();
      if (Screens.current !== 'quests') return;
      list.innerHTML = '';
      const active = Game.quests.filter((q) => !q.done), done = Game.quests.filter((q) => q.done);
      if (!Game.quests.length) list.appendChild(UI.emptyState('quest', 'Nenhuma missão ainda. Converse com os moradores da vila!'));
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
    // (v0.46) a perfeição dos inimigos só aparece depois de vencer (ou com o colar Visão do Outro Mundo / o traje de apoiador)
    const hidePf = !Game.seesPerfection();
    const enemyGrid = el('div', { class: 'grid cols-3 mgrid' + (ctx.pack ? ' compact' : '') }, ctx.enemies.map((m, i) => UI.monsterCard(m, { hideHp: true, hidePf, detailOpts: { showDocility: ctx.mode === 'wild', hidePf },
      extra: ctx.pack && i === 0 ? el('div', { class: 'tiny', style: { marginTop: '4px', color: '#ffcc4d' } }, 'LÍDER') : null })));
    // dificuldade da região: o Alfa (selvagem) e a tática dos inimigos
    const tier = regionTier(ctx.biomeId);
    const TACT = ['lutam no instinto', 'são atentos', 'lutam com tática', 'são mestres em tática'];
    const alphaLines = ['vale por 3 monstros: muita vida, golpes que pegam dois de uma vez e resiste a controles'];
    if (tier >= 1) alphaLines.push('fica furioso abaixo de metade da vida');
    if (tier >= 2) alphaLines.push('ganha um escudo de tempos em tempos (quebre com dano rápido)');
    if (tier >= 3) alphaLines.push('solta ondas de choque em quem está perto');
    // bando: cada um vale menos, mas são muitos e caçam juntos (v0.42: uma região acima, packTierOf); o líder segura o bando
    const pt = packTierOf(tier);
    const packLines = ['caçam juntos: bem mais difíceis que um Alfa, mas a vitória rende ' + String(ECONOMY.packMult).replace('.', ',') + ' vez o prêmio de um Alfa',
      'são ' + ctx.enemies.length + ' (cada um vale menos): golpes em área, controle em grupo e quem protege os aliados rendem mais',
      'enquanto o líder está de pé o bando causa mais dano; se ele cair, o bando fica abalado'];
    if (pt >= 1) packLines.push('o líder uiva de tempos em tempos: cura e acelera o bando');
    if (pt >= 2) packLines.push('cercam: vários no mesmo alvo causam mais dano');
    if (pt >= 3) packLines.push('alguns começam escondidos nos flancos, perto da sua retaguarda');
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
    // a perfeição (v0.45): o quanto ele nasceu perto do máximo da raça (para saber se vale a poção)
    body.appendChild(UI.perfectionBlock(wild));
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
    // por que a eficácia mudou neste monstro (v0.42): o bônus das especiais e a queda acima do estágio da poção
    const potionWhy = (p) => {
      const P = POTIONS[p], why = [];
      if (P.vsPack && ctx.pack) why.push('bando');
      if (P.vsRare && isRareWild(wild)) why.push('raça rara');
      if (potionStageMult(p, wild.level) < 1) why.push('fraca neste nível: boa até o ' + P.upTo);
      return why.length ? ' (' + why.join(', ') + ')' : '';
    };
    let hidden = 0;
    for (const p of WILD_POTION_IDS) {
      const n = Game.s.potions[p] || 0;
      // a do Aprendiz (tutorial, v0.41) só aparece enquanto o jogador tem uma, em primeiro e marcada
      if (POTIONS[p].bound && n <= 0) continue;
      // a garantida (v0.40) não passa pelo sorteio: 100%, com as mesmas regras (o nível máximo de docilização vale igual)
      const sure = !!POTIONS[p].sure;
      // v0.42: só as que o jogador tem (são muitas; a garantida aparece sempre, para lembrar da Loja de Cristais)
      if (n <= 0 && !sure) { hidden++; continue; }
      // as especiais valem mais no caso delas (bando, raça rara): a mesma conta do servidor
      const eff = potionEfficacy(p, wild, { pack: !!ctx.pack });
      const chance = sure ? 1 : tameChance(wild, top, eff, extra);
      body.appendChild(el('div', { class: 'potion-opt' + (POTIONS[p].bound ? ' potion-tutorial' : '') }, [
        UI.itemIcon('p:' + p, 32),
        el('div', { style: { flex: 1 } }, [el('div', { class: 'tiny' }, POTIONS[p].name + ' ×' + n), el('div', { class: 'small muted' }, POTIONS[p].bound
          ? 'Do tutorial: chance 100%, para você ver como a docilização funciona'
          : sure ? 'Garantida: chance 100%' + (n <= 0 ? ' · só na Loja de Cristais' : '')
            : 'Eficácia ' + fmtPct(eff) + potionWhy(p) + ' · chance final ' + fmtPct(chance, 1))]),
        el('button', { class: 'btn primary small', disabled: n <= 0 || null, onclick: () => { m.close(); Game.tryDocilize(ctx, p); } }, 'Usar'),
      ]));
    }
    if (hidden) body.appendChild(el('p', { class: 'small muted' }, 'Outras poções: no Empório da vila (as mais fortes abrem conforme o nível dos seus monstros).'));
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
      body.appendChild(UI.perfectionBlock(wild));
      body.appendChild(el('div', { class: 'docil-stats' }, UI.statPanel(wild, { ranges: true })));
    } else if (ctx.mode === 'wild' && won && ctx.released) {
      body.appendChild(el('p', { class: 'small' }, ctx.pack && ctx.pick == null ? 'O bando foi deixado em paz.' : ctx.enemies[ctx.pick || 0].name + ' foi deixado em paz.'));
    } else if (ctx.fled) {
      body.appendChild(el('p', { class: 'small danger-text' }, ctx.enemies[ctx.pick || 0].name + ' recusou ' + ctx.refights + ' poções seguidas e fugiu.'));
    } else if (ctx.mode === 'wild' && won && Game.potionCount() === 0) {
      body.appendChild(el('p', { class: 'small' }, 'Você não tem poções de docilização. Compre na Loja.'));
    } else if (ctx.escaped) {
      body.appendChild(el('p', { class: 'small danger-text' }, ctx.enemies[ctx.pick || 0].name + ' venceu a revanche e fugiu.'));
    }
    // (v0.46) venceu o selvagem: agora a perfeição dos vencidos aparece (antes da vitória ela fica escondida)
    if (ctx.mode === 'wild' && won && !ctx.docilized) {
      body.appendChild(el('div', { class: 'small muted', style: { marginTop: '6px' } }, ctx.enemies.length > 1 ? 'A perfeição dos vencidos:' : 'A perfeição do vencido:'));
      body.appendChild(el('div', { class: 'grid cols-3 mgrid compact' }, ctx.enemies.map((m) => UI.monsterCard(m, { hideHp: true, ignoreKo: true }))));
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
    // traços de batalha aprendidos nesta luta (v0.43; os vínculos já aparecem acima)
    for (const nt of (rw.newTraits || []).filter((x) => !(BATTLE_TRAITS[x.trait] || {}).bond)) body.appendChild(Game.traitNewsRow(nt));
    if ((rw.newTraits || []).length) Tips.maybe('tracos');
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
    const box = el('div', null, [UI.screenHead('Equipe'), Screens.subTabs(Screens.TEAM_TABS, 'team', (t) => Screens.jobs())]);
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
        const pf = monsterPerfection(m);
        if (!(await UI.confirm('Libertar ' + m.name + ' (perfeição ' + pf.pct + '%, nota ' + pf.grade.id + ': ' + pf.grade.name.toLowerCase() + ')? Ele volta para a natureza e não pode ser recuperado. Você recebe ' + releaseDna(m) + ' DNA'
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
    // a reserva em ordem de chegada, de perfeição (v0.45: os que valem guardar primeiro) ou de nível
    const order = Screens._resOrder || 'new';
    const res = Game.reserveMons().slice();
    if (order === 'perfect') res.sort((a, b) => monsterPerfection(b).pct - monsterPerfection(a).pct);
    else if (order === 'level') res.sort((a, b) => (b.level || 1) - (a.level || 1));
    const sortBtn = (id, label) => el('button', { class: 'btn small' + (order === id ? ' primary' : ''), 'aria-pressed': order === id ? 'true' : 'false', onclick: () => { Screens._resOrder = id; Screens.team(); } }, label);
    box.appendChild(el('div', { class: 'panel' }, [
      el('h2', null, 'Reserva (' + res.length + ')'),
      res.length > 1 ? el('div', { class: 'btn-row res-order' }, [el('span', { class: 'small muted' }, 'Ordem:'), sortBtn('new', 'Chegada'), sortBtn('perfect', 'Perfeição'), sortBtn('level', 'Nível')]) : null,
      // (v0.45: no celular, a reserva em cartas pequenas, 3 por linha; tocar abre a ficha)
      res.length ? el('div', { class: 'grid cols-3 mgrid compact' }, res.map(card)) : UI.emptyState('team', 'Nenhum monstro na reserva. Vença selvagens e docilize os que quiser.'),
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
      UI.screenHead('Laboratório', { right: el('span', { class: 'lab-dna' }, [UI.icon('dna', 16), ' ', el('b', { class: 'dna-text' }, fmtInt(s.dna || 0))]) }),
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
    else focus.el = Screens.labMutate(panel, mon);
    box.appendChild(panel);
    box.appendChild(el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]));
    UI.setScreen(box, { keepScroll: again });
    Tips.maybe('laboratorio');
    // fileira do celular: o monstro escolhido fica visível; a confirmação aparece na tela
    const sel = picker.querySelector('.mcard.selected');
    if (sel && picker.scrollWidth > picker.clientWidth) picker.scrollLeft = sel.offsetLeft - picker.offsetLeft - (picker.clientWidth - sel.offsetWidth) / 2;
    // a opção tocada fica no mesmo lugar (UI.setScreen); só se a confirmação ficou embaixo da barra de baixo, sobe o mínimo
    const conf = box.querySelector('.lab-confirm .btn-row');
    if (conf) {
      const r = conf.getBoundingClientRect(), bottom = window.innerHeight - (document.body.classList.contains('has-tabbar') ? 64 : 0);
      if (r.bottom > bottom) window.scrollBy(0, Math.min(r.bottom - bottom + 8, r.top - 80));
    }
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
  // Build (v0.43, pedido do dono do jogo: "não conseguimos clicar para ver as habilidades das partes da biologia que já
  // temos; a visualização do laboratório está péssima e pouco intuitiva"): um cartão por parte do corpo, com a habilidade
  // em uso (toque para ver a ficha e vê-la em ação) e os botões Trocar habilidade e Mutação, que abrem uma janela com
  // cada opção já aberta para ler e ver em ação antes de pagar (a tela de baixo não se mexe)
  labMutate(panel, mon) {
    panel.appendChild(UI.howTo('Monte a build: cada parte do corpo tem um leque de habilidades e você escolhe qual usar (Trocar habilidade, ' + skillCost(mon) + ' DNA). '
      + 'Também dá para trocar a parte por outra da raça e usar uma habilidade do leque dela (Mutação). A função do monstro sai das suas escolhas. Trocar a parte especial muda o elemento. '
      + 'As estrelas são do tipo de parte (cabeça, braços...): trocar a parte mantém o nível. Toque em qualquer habilidade para ver o que ela faz e vê-la em ação.'));
    if (mon.model || (mon.origin && mon.origin.type === 'global')) {
      panel.appendChild(el('p', { class: 'small gold-text' }, mon.name + ' é uma criatura única: as partes e as habilidades dele não mudam. Atributos, traços e as estrelas das partes podem ser melhorados.'));
      panel.appendChild(UI.abilityList(mon));
      return null;
    }
    panel.appendChild(Screens.labRoleLine(mon, null));
    const ab = monsterAbilities(mon), stats = UI.abilityStats(mon);
    const list = el('div', { class: 'lab-parts' });
    for (const [slot, abSlot, label] of Screens.LAB_SLOTS) {
      list.appendChild(el('div', { class: 'lab-part-card' }, [
        el('div', { class: 'lab-part-head' }, [el('b', null, PART_SLOT_NAMES[slot]), el('span', { class: 'small muted' }, partName(mon, slot)), UI.stars(partLv(mon, slot), 12)]),
        abSlot ? UI.abilityRow(ab[abSlot], label, mon.element, partName(mon, slot), { lv: partLv(mon, slot), stats, mon }) : UI.elementPartRow(mon, partName(mon, slot)),
        el('div', { class: 'btn-row lab-part-btns' }, [
          abSlot ? el('button', { class: 'btn small', onclick: () => Screens.labSkillPicker(mon, slot) }, 'Trocar habilidade') : null,
          el('button', { class: 'btn small', onclick: () => Screens.labPartPicker(mon, slot) }, abSlot ? 'Mutação' : 'Trocar elemento'),
        ]),
      ]));
    }
    panel.appendChild(list);
    return null;
  },
  // as partes na ordem da ficha: [parte, espaço da habilidade, rótulo]
  LAB_SLOTS: [['head', 'special1', 'ESPECIAL'], ['legs', 'special2', 'ESPECIAL'], ['arms', 'basic', 'ATAQUE BÁSICO'], ['body', 'passive', 'PASSIVA'], ['special', null, 'ELEMENTO']],
  // botão de pagar dentro de uma janela do Laboratório: fecha a janela, pede ao servidor e volta para a mesma aba
  labPay(modal, label, cost, cmd, args, done) {
    return el('button', { class: 'btn small primary', disabled: (Game.s.dna || 0) < cost || null, onclick: () => {
      modal.close();
      Game.act(async () => {
        const r = await Game.cmd(cmd, args);
        Sound.play('level');
        UI.toast(done(r), 'ok');
        Screens.lab(args.id, 'mutate');
      });
    } }, [label + ' · ' + cost + ' ', UI.icon('dna', 12)]);
  },
  // o que a troca faz com a função do monstro (para mostrar antes de pagar)
  labRoleChange(mon, preview) {
    const a = monsterRole(mon), b = monsterRole(preview);
    if (a === b || !b) return null;
    return el('div', { class: 'tiny', style: { color: ROLES[b].color } }, 'Função: ' + (a ? ROLES[a].name : '—') + ' → ' + ROLES[b].name);
  },
  // Trocar habilidade: o leque da parte, cada uma aberta para ler (e ver em ação com o próprio monstro)
  labSkillPicker(mon, slot) {
    const abSlot = SLOT_ABILITY[slot];
    const part = FAMILIES[mon.family].parts[slot][mon.parts[slot]];
    const stats = UI.abilityStats(mon);
    const cost = skillCost(mon);
    const body = el('div', null, el('p', { class: 'small muted' }, 'Leque de ' + part.name + ' (' + PART_SLOT_NAMES[slot].toLowerCase() + '). Toque numa habilidade para ler o que ela faz e vê-la em ação. Trocar custa ' + cost + ' DNA (você tem ' + fmtInt(Game.s.dna || 0) + ').'));
    const m = UI.modal(body, { title: PART_SLOT_NAMES[slot] + ': trocar habilidade' });
    for (const a of part.pool) {
      const inUse = mon.abilities[abSlot] === a;
      const preview = JSON.parse(JSON.stringify(mon));
      preview.abilities[abSlot] = a;
      body.appendChild(el('div', { class: 'lab-pick' + (inUse ? ' current' : '') }, [
        UI.abilityRow(ABILITIES[a], inUse ? 'EM USO' : Screens.LAB_SLOTS.find((x) => x[0] === slot)[2], mon.element, part.name, { lv: partLv(mon, slot), stats, mon: preview, open: part.pool.length <= 2 }),
        el('div', { class: 'row lab-pick-foot' }, [Screens.labRoleChange(mon, preview), el('span', { style: { flex: 1 } }),
          inUse ? el('span', { class: 'tiny muted' }, 'em uso') : Screens.labPay(m, 'Usar esta', cost, 'lab.skill', { id: mon.id, slot, ability: a }, () => mon.name + ' aprendeu a usar ' + abilityName(ABILITIES[a], mon.element) + '!')]),
      ]));
    }
  },
  // Mutação: as outras partes da raça para este espaço, cada uma com o leque dela (toque para ler e ver em ação) e o
  // botão de trocar já com a habilidade escolhida; na parte especial, o elemento
  labPartPicker(mon, slot) {
    const fam = FAMILIES[mon.family];
    const abSlot = SLOT_ABILITY[slot];
    const cost = mutationCost(mon, slot);
    const body = el('div', null, el('p', { class: 'small muted' }, (abSlot ? 'Trocar ' + PART_SLOT_NAMES[slot].toLowerCase() + ' por outra parte da raça e usar uma habilidade do leque dela. ' : 'Trocar a parte especial muda o elemento do monstro (e das habilidades elementais). ')
      + 'Custa ' + cost + ' DNA (você tem ' + fmtInt(Game.s.dna || 0) + '). As estrelas continuam: ' + partLv(mon, slot) + '.'));
    const m = UI.modal(body, { title: PART_SLOT_NAMES[slot] + ': mutação' });
    const stats = UI.abilityStats(mon);
    fam.parts[slot].forEach((p, idx) => {
      const cur = mon.parts[slot] === idx;
      const preview = JSON.parse(JSON.stringify(mon));
      preview.parts[slot] = idx;
      if (slot === 'special') preview.element = p.element;
      const head = el('div', { class: 'row lab-pick-head' }, [UI.spriteBox(preview, 1), el('div', { style: { flex: 1 } }, [
        el('b', null, p.name), cur ? el('span', { class: 'tiny muted' }, '  (a atual)') : null,
        slot === 'special' ? el('div', { class: 'small', style: { color: ELEMENTS[p.element].color } }, ELEMENTS[p.element].name) : null])]);
      const box = el('div', { class: 'lab-pick' + (cur ? ' current' : '') }, head);
      if (!abSlot) {
        if (!cur) box.appendChild(el('div', { class: 'row lab-pick-foot' }, [el('span', { style: { flex: 1 } }), Screens.labPay(m, 'Trocar', cost, 'lab.mutate', { id: mon.id, slot, idx }, () => mon.name + ' agora é de ' + ELEMENTS[p.element].name + '!')]));
      } else {
        for (const a of p.pool) {
          const pv = JSON.parse(JSON.stringify(preview));
          pv.abilities[abSlot] = a;
          const using = cur && mon.abilities[abSlot] === a;
          box.appendChild(UI.abilityRow(ABILITIES[a], using ? 'EM USO' : Screens.LAB_SLOTS.find((x) => x[0] === slot)[2], mon.element, p.name, { lv: partLv(mon, slot), stats, mon: pv }));
          if (!cur) box.appendChild(el('div', { class: 'row lab-pick-foot' }, [Screens.labRoleChange(mon, pv), el('span', { style: { flex: 1 } }),
            Screens.labPay(m, 'Trocar com esta', cost, 'lab.mutate', { id: mon.id, slot, idx, ability: a }, () => mon.name + ' sofreu uma mutação!')]));
        }
        if (cur) box.appendChild(el('p', { class: 'tiny muted' }, 'Para trocar só a habilidade desta parte, use Trocar habilidade.'));
      }
      body.appendChild(box);
    });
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
  // Traços (v0.43): 1 natural (o cérebro, da raça) e 2 espaços de batalha (os aprendidos lutando), cada um com cadeado
  labTraits(panel, mon, pending) {
    const fam = FAMILIES[mon.family];
    const cost = traitCost(mon);
    const role = monsterRole(mon);
    panel.appendChild(UI.howTo('Cada monstro tem 3 traços: 1 natural, que vem com ele e decide o jeito de lutar (o cérebro), e 2 de batalha, que ele aprende lutando (cada um com uma meta: veja embaixo). '
      + 'Aqui você troca o natural por outro da raça e escolhe qual traço aprendido usar em cada espaço de batalha (' + cost + ' DNA por troca). '
      + 'Trancado (cadeado), o traço não muda: o de batalha nunca sai sozinho quando o monstro aprende outro. Trancar e destrancar é de graça (também na ficha do monstro).'
      + (role ? ' Função de ' + mon.name + ': ' + ROLES[role].name + ' — traço natural que combina com ela vale 50% a mais (marcado com +).' : '')));
    const lock = (slot, locked) => el('button', { class: 'btn small trait-lock' + (locked ? ' on' : ''), title: locked ? 'Destrancar' : 'Trancar', 'aria-label': locked ? 'Destrancar' : 'Trancar',
      onclick: () => Game.act(async () => { await Game.cmd('trait.lock', { id: mon.id, slot, lock: !locked }); Screens.lab(mon.id, 'traits'); }) }, [UI.icon(locked ? 'lock' : 'unlock', 14), locked ? ' Trancado' : ' Trancar']);
    const confirm = (text, label, cmd, args) => el('div', { class: 'panel lab-confirm', style: { marginTop: '8px', background: '#16263a' } }, [
      el('p', { class: 'small' }, text),
      el('div', { class: 'btn-row' }, [
        Screens.labButton(label, cost, cmd, args, () => mon.name + ' mudou de traço!', 'traits'),
        el('button', { class: 'btn small', onclick: () => Screens.lab(mon.id, 'traits') }, 'Cancelar'),
      ]),
    ]);
    // o natural
    {
      const t0 = mon.traits[0] || null, tr = TRAITS[t0];
      const fits = (t) => !!(role && TRAITS[t].roles.includes(role));
      const row = el('div', { class: 'lab-trait' }, [el('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center' } }, [el('h3', { style: { margin: 0 } }, 'Natural (o cérebro)'), tr ? lock('n', !!mon.natLock) : null]),
        tr ? UI.fold(el('span', { class: 'trait', style: { color: tr.color } }, tr.name + (fits(t0) ? ' +' : '')), () => el('p', { class: 'small' }, traitText(t0))) : el('p', { class: 'small' }, 'Nenhum.')]);
      if (mon.natLock) row.appendChild(el('p', { class: 'small muted' }, 'Trancado: destranque para trocar.'));
      else {
        const opts = el('div', { class: 'row', style: { gap: '6px' } });
        for (const t of Object.keys(fam.traitWeights || {}).filter((x) => TRAITS[x] && x !== t0)) {
          const chosen = pending && pending.slot === 'n' && pending.trait === t;
          opts.appendChild(el('button', { class: 'btn small trait-opt' + (chosen ? ' active' : ''), style: { color: TRAITS[t].color }, title: fits(t) ? 'Combina com a função' : '', onclick: () => Screens.lab(mon.id, 'traits', { slot: 'n', trait: t }) }, TRAITS[t].name + (fits(t) ? ' +' : '')));
        }
        row.appendChild(opts);
        if (pending && pending.slot === 'n' && TRAITS[pending.trait]) row.appendChild(confirm([el('span', { class: 'trait', style: { color: TRAITS[pending.trait].color } }, TRAITS[pending.trait].name), ' ' + traitText(pending.trait)], 'Confirmar', 'lab.trait', { id: mon.id, trait: pending.trait }));
      }
      panel.appendChild(row);
    }
    // os de batalha
    const learnedLabel = (key) => { const [id, partner] = key.split(':'); return UI.btraitLabel(Object.assign({ id }, partner ? { partner } : null)); };
    for (let i = 0; i < BTRAIT_SLOTS; i++) {
      const bt = mon.btraits && mon.btraits[i] || null, d = bt && BATTLE_TRAITS[bt.id];
      const row = el('div', { class: 'lab-trait' }, [el('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center' } }, [el('h3', { style: { margin: 0 } }, 'De batalha ' + (i + 1)), d ? lock(i, !!bt.lock) : null]),
        d ? UI.fold(el('span', { class: 'trait', style: { color: d.color } }, UI.btraitLabel(bt)), () => el('p', { class: 'small' }, battleTraitText(bt.id))) : el('p', { class: 'small muted' }, 'Vazio: o próximo traço que ele aprender entra aqui.')]);
      if (bt && bt.lock) row.appendChild(el('p', { class: 'small muted' }, 'Trancado: destranque para trocar.'));
      else {
        const curKey = bt ? btraitKey(bt) : null;
        const others = (mon.btraits || []).filter((x, k) => k !== i).map(btraitKey);
        const choices = (mon.learned || []).filter((k) => k !== curKey && !others.includes(k));
        const opts = el('div', { class: 'row', style: { gap: '6px' } });
        for (const k of choices) {
          const d2 = BATTLE_TRAITS[k.split(':')[0]];
          const chosen = pending && pending.slot === i && pending.trait === k;
          opts.appendChild(el('button', { class: 'btn small trait-opt' + (chosen ? ' active' : ''), style: { color: d2.color }, onclick: () => Screens.lab(mon.id, 'traits', { slot: i, trait: k }) }, learnedLabel(k)));
        }
        if (bt) opts.appendChild(el('button', { class: 'btn small' + (pending && pending.slot === i && pending.trait === null ? ' active' : ''), onclick: () => Screens.lab(mon.id, 'traits', { slot: i, trait: null }) }, 'Esvaziar'));
        if (!choices.length && !bt) row.appendChild(el('p', { class: 'small muted' }, 'Nenhum traço aprendido para pôr aqui ainda.'));
        row.appendChild(opts);
        if (pending && pending.slot === i) {
          const k = pending.trait;
          row.appendChild(confirm(k ? [el('span', { class: 'trait', style: { color: BATTLE_TRAITS[k.split(':')[0]].color } }, learnedLabel(k)), ' ' + battleTraitText(k.split(':')[0])] : 'Esvaziar o espaço.', 'Confirmar', 'lab.btrait', { id: mon.id, slot: i, trait: k }));
        }
      }
      panel.appendChild(row);
    }
    // aprendidos e metas
    panel.appendChild(el('h3', { style: { marginTop: '10px' } }, 'Aprendidos'));
    panel.appendChild((mon.learned || []).length
      ? el('div', { class: 'traits' }, mon.learned.map((k) => { const d = BATTLE_TRAITS[k.split(':')[0]]; return el('span', { class: 'trait', style: { color: d.color }, title: battleTraitText(k.split(':')[0]) }, learnedLabel(k)); }))
      : el('p', { class: 'small muted' }, 'Ainda nenhum: lute para aprender (as metas estão abaixo).'));
    panel.appendChild(UI.fold(el('b', null, 'Metas dos traços de batalha'), () => UI.traitGoals(mon), { cls: 'detail-more', open: true }));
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

  // ---------------- Menu (a última aba) ----------------
  // Menu (v0.37: em grade de ícones, agrupado; antes era uma lista comprida com explicações)
  // v0.45, pedido do dono do jogo: "separando os menus e deixando bem simples para o jogador"): a antiga janela
  // Mais virou uma tela com três menus separados, cada um com poucas opções grandes, com o que cada uma faz:
  // Atividades (o que fazer hoje), Loja (comprar e o visual) e Ajustes (configurações, conta, ajuda e o app). O que
  // apaga dados fica dentro de Conta.
  MENU_TABS: [['play', 'Atividades', 'sword'], ['store', 'Loja', 'shop'], ['opts', 'Ajustes', 'gear']],
  more(tab) {
    if (!Game.s) return Screens.title();
    tab = ['play', 'store', 'opts'].includes(tab) ? tab : Screens._menuTab || 'play';
    Screens._menuTab = tab;
    Screens.current = 'more';
    Screens.topbar();
    const daily = Game.dailyReady(), ev = !!(Game.eventsAlert && Game.eventsAlert());
    const tile = (icon, label, desc, fn, o = {}) => el('button', { class: 'menu-tile' + (o.cls ? ' ' + o.cls : ''), type: 'button', title: o.title || label, onclick: fn }, [
      el('span', { class: 'mt-ico', 'aria-hidden': 'true' }, UI.icon(icon, 26)),
      el('span', { class: 'mt-text' }, [el('b', null, label), desc ? el('small', null, desc) : null]),
      o.badge ? el('span', { class: 'badge' }, String(o.badge)) : null,
    ]);
    let list;
    if (tab === 'play') {
      list = [
        tile('gift', 'Recompensa diária', daily ? 'O prêmio de hoje está esperando' : 'Volte amanhã para o próximo', () => Screens.daily(), { cls: daily ? 'primary' : '', badge: daily ? '!' : null }),
        tile('calendar', 'Eventos', 'Festivais com trilha de prêmios', () => Screens.events(), { badge: ev ? '!' : null }),
        // v0.50: o Ranqueado (partidas ao vivo, 6 monstros no nível 100) em destaque, antes do Coliseu
        tile('crest', 'Ranqueado', 'Ao vivo: 6 monstros no nível 100, do Bronze à Besta', () => Screens.ranked(), { cls: 'primary', title: 'Ranqueado: partidas ao vivo contra outros jogadores' }),
        tile('sword', 'Coliseu', 'Enfrente a defesa de outros jogadores', () => Screens.pvp(), { title: 'Coliseu: ranking e defesa' }),
        tile('map', 'Viagem rápida', 'Vá a um lugar que você já conhece', () => Screens.travel()),
        tile('home', 'Voltar à vila', 'De qualquer lugar, fora de combate', () => Game.recall(), { cls: 'gold', title: 'Leva você de volta à vila (fora de combate): lá a Curandeira cura a equipe de graça' }),
      ];
    } else if (tab === 'store') {
      // v0.47: a Loja (os pacotes, os passes e as ofertas) em primeiro, em destaque
      const promo = Store.cache && Store.cache.r.packs.some((k) => k.promo);
      list = [
        tile('offer', 'Loja', 'Ofertas, passes e pacotes de cristais', () => Screens.store(), { cls: 'gold', badge: promo ? '%' : null }),
        tile('crystal', 'Loja de Cristais', 'Gaste cristais: bônus, poções garantidas e visual', () => Screens.crystalShop()),
        tile('star', 'Passe de Temporada', 'Um prêmio a cada nível do passe', () => Screens.seasonPass()),
        tile('shop', 'Mercado de Jogadores', 'Compre e venda com outros jogadores', () => Screens.market(), { title: 'Mercado de Jogadores' }),
        Game.character ? tile('person', 'Meu visual', 'Roupa, cabelo e cores do personagem', () => Screens.character(true)) : null,
      ];
    } else {
      list = [
        tile('gear', 'Configurações', 'Som, música, joystick e vibração', () => Screens.settings()),
        Game.account ? tile('key', 'Conta', 'Conta Google, sair e apagar', () => Screens.account(), { title: 'Conta Google, sair e apagar a conta' }) : null,
        tile('help', 'Como jogar', 'Tudo sobre o jogo, em abas', () => Screens.help()),
        Game.isStaff() ? tile('shield', 'Moderação', 'Denúncias e jogadores', () => Screens.moderation()) : null,
        Game.config.dev ? tile('arena', 'Arena de Testes', 'Lutas de teste (só no modo dev)', () => Screens.sandbox()) : null,
        Game.config.dev ? tile('map', 'Teleportar (dev)', 'Ir a qualquer mapa (só no modo dev)', () => Screens.devTeleport()) : null,
        PWA.canInstall() ? tile('install', 'Instalar app', 'O jogo na tela inicial do aparelho', () => PWA.install(), { cls: 'primary' }) : null,
        PWA.canFullscreen() ? tile('play', PWA.isFullscreen() ? 'Sair da tela cheia' : 'Tela cheia', 'Esconde as barras do navegador', () => { PWA.toggleFullscreen(); setTimeout(() => { if (Screens.current === 'more') Screens.more('opts'); }, 400); }) : null,
        tile('door', 'Tela inicial', 'Volta para a abertura do jogo', () => Screens.title()),
      ];
    }
    UI.setScreen(el('div', { class: 'menu-screen' }, [
      UI.screenHead('Menu'),
      Screens.meCard(),
      Screens.subTabs(Screens.MENU_TABS.map(([id, label, icon]) => [id, label, icon, id === 'play' && (daily || ev) ? '!' : null]), tab, (t) => Screens.more(t)),
      el('div', { class: 'menu-list' }, list.filter(Boolean)),
      el('p', { class: 'small muted menu-foot' }, 'O progresso fica salvo no servidor, na sua conta'
        + (Game.account ? ' (' + (Game.character ? Game.character.name : Game.account.username) + ')' : '') + '. Beast Arena v' + GAME_VERSION + '.'
        + (UI.isTouch() ? '' : ' Atalhos: B Bolsa · E Equipe · P Profissões · J Diário · O Social · L Loja · M mapa.')),
    ]));
  },

  // ---------------- Viagem rápida (lugares já visitados) ----------------
  travel() {
    Tips.maybe('viagem');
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
          li('Menu › Atividades › Voltar à vila leva você de volta de qualquer lugar (fora de combate).'),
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
          li('A luta é automática. Abaixo da arena: Pausar, velocidade (1x, 2x, 4x), Detalhes (próxima habilidade e energia de cada monstro) e Pular (resolve na hora). Lutas contra chefes (Soberanos, Bosses Globais e a Caçada) e contra jogadores (Coliseu e duelo) vão até o fim na velocidade normal, sem pular.'),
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
          li('Traços: cada monstro tem 3. O natural vem com ele e é o cérebro: decide o jeito de lutar (o Estrategista guarda o controle para interromper quem conjura, o Protetor fica colado no aliado mais frágil, o Caçador persegue o mais ferido...); se combina com a função, vale 50% a mais (Afinidade). Os 2 de batalha ele aprende lutando (cada um com uma meta: derrubar inimigos, curar, aguentar golpes, vencer chefes...). Tranque os que quiser manter e troque no Laboratório.'),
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
        el('p', { class: 'small' }, 'A função é calculada pelas habilidades escolhidas, pelo traço natural e pelos reforços de DNA. Ela não dá atributos: conta para a Formação, para a afinidade do traço natural e para o jeito de o monstro lutar.'),
        el('ul', null, roleItems),
        el('h3', null, 'Traço natural (personalidade)'),
        el('p', { class: 'small' }, 'Vem com o monstro: tem efeitos reais na luta e decide o jeito de lutar. Se combina com a função do monstro, vale 50% a mais.'),
        el('ul', null, traitItems),
        el('h3', null, 'Traços de batalha'),
        el('p', { class: 'small' }, 'Cada monstro tem 2 espaços para traços de batalha, que ele aprende lutando: cada um tem uma meta (veja na ficha do monstro, em Metas). Aprendido, entra num espaço vazio ou no lugar do mais antigo destrancado. Trancado (cadeado, de graça), nunca sai sozinho. No Laboratório você escolhe qual aprendido usar em cada espaço.'),
        el('ul', null, BATTLE_TRAIT_IDS.map((id) => li(BATTLE_TRAITS[id].name + ': ' + battleTraitText(id)))),
        el('p', null, 'Vínculos: monstros que lutam juntos muitas vezes (a partir de ' + BOND_TUNING.battlesToBond + ' batalhas) podem virar Companheiros (5x mais ataques conjuntos) ou Apaixonados (se um cair, o outro se enfurece): é um traço de batalha do par.'),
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
          li('Traços: troca o traço natural por outro da raça e escolhe qual traço de batalha aprendido usar em cada espaço (' + traitCost({ level: 1 }) + ' DNA); trancado, o traço não muda.'),
          li('Níveis das partes (1 a ' + PART_LV_MAX + ' estrelas): cabeça, braços, pernas/cauda, corpo e parte especial. O nível é do tipo de parte, então trocar a parte não perde as estrelas. Por estrela: +' + Math.round(PART_LV.power * 100) + '% de poder, +' + Math.round(PART_LV.effect * 100) + '% na duração dos efeitos e -' + Math.round(PART_LV.cost * 100) + '% de energia nas habilidades; +' + Math.round(PART_LV.passive * 100) + '% na passiva; marcas e reações mais fortes na parte especial.'),
        ]),
        el('h3', null, 'Cristais'),
        el('p', null, 'A moeda especial. Vem de conquistas, missões e capítulos da história (mais nas de nível alto), primeira vitória contra cada chefe, recompensa diária, temporadas do Coliseu e, às vezes, das vitórias (a chance sobe com o nível do monstro vencido), ou de pacotes comprados no app da Google Play. Toque no contador de cristais para abrir a Loja de Cristais: bônus de XP, ouro e DNA, cura imediata, poções especiais, Tinta de Monstro e mais.'),
        el('h3', null, 'Energia (do domador)'),
        el('p', null, 'Limita só as atividades especiais: cada luta contra um Soberano gasta ' + ENERGY.cost.regional + ', contra um Boss Global ' + ENERGY.cost.global + ' e cada luta no Coliseu ' + ENERGY.cost.pvp + ' e cada recurso coletado pelas profissões de ' + gatherEnergy(1, 'comum') + ' a ' + gatherEnergy(JOB_MAX, 'lendario') + '. Explorar, lutar na natureza e contra treinadores e seguir a história nunca gastam. Ela volta sozinha (1 a cada ' + ENERGY.regenMinutes + ' min, ' + Math.round(24 * 60 / ENERGY.regenMinutes) + ' por dia, até o teto de ' + ENERGY.max + '). As missões diárias (Diário › Diárias) dão, somadas, mais um dia inteiro de energia, e dá para comprar recargas de +' + ENERGY.buy.amount + ' com cristais (o preço sobe a cada compra no dia e volta ao começo à meia-noite UTC). Missões, recargas e prêmios passam do teto, até ' + ENERGY.cap + '. Não é a mesma coisa que a energia dos monstros durante a luta.'),
        el('h3', null, 'Mercado de Jogadores'),
        el('p', null, 'Os preços são dos jogadores: venda ouro, DNA, monstros e os itens das profissões (recursos, ferramentas, receitas, comidas, joias, selas, skins e poções) por cristais, ou crie pedidos de compra. O que está à venda fica guardado até alguém aceitar, você cancelar ou passar 7 dias. Quem recebe cristais paga ' + Math.round(MARKET_FEE * 100) + '% de taxa. Menu › Loja › Mercado de Jogadores.'),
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
      UI.screenHead('Como jogar'),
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
      UI.screenHead('Arena de Testes'),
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
