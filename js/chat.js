'use strict';
// =============================================================
// Chat (v0.50, pedido do dono do jogo: "precisamos trabalhar melhor na interface do chat e no chat em geral como ele
// está funcionando, está péssimo"). Antes, o campo de escrever ficava escondido no menu do canto e sumia a cada
// mensagem; o histórico era só leitura, de trás para frente; falar com o grupo ou sussurrar pedia decorar /g e /w; e
// trocar de mapa apagava os sussurros. Agora:
//  - o botão do balão no canto de baixo à direita do mapa (v0.50.1, pedido do dono do jogo: "o botão do chat deveria
//    permanecer naquele local no canto inferior direito do aparelho igual estava antes"; "antes era necessário clicar
//    duas vezes no chat para tirar ele de funcionamento, ele ficava atrás de algumas outras informações"): um toque
//    abre o chat, outro toque (no mesmo botão, que vira o X) fecha; o painel sai do botão, por cima de tudo no mapa,
//    e se ajusta à tela (em pé, em cima dos botões do canto; deitado, ao lado deles, da altura do mapa; com o teclado
//    aberto, no espaço que sobra). O número do botão conta as novas (sussurros e grupo; mapa e Mundo, um ponto) e as
//    últimas falas aparecem no canto de baixo à esquerda (tocar nelas abre o chat);
//  - o chat tem abas (Tudo, Mapa, Mundo, Grupo e Sussurros), as mensagens na ordem em que chegaram, com a hora, o
//    nome de quem falou tocável (sussurrar, perfil, amigo, grupo, bloquear, denunciar), para onde vai a mensagem em
//    botões (Mapa, Mundo, Grupo e as conversas de sussurro) e o campo continua aberto depois de enviar;
//  - o Mundo: todos os jogadores do jogo (server/world.js: uma fala a cada 8 s, as últimas 30 na entrada).
// Quem decide quem recebe, o silêncio, o filtro e o bloqueio continua sendo o servidor. Tudo o que vem de jogador vai
// para a tela só como texto (el() cria nós de texto).
// =============================================================

const Chat = {
  TABS: [['all', 'Tudo', 'chat'], ['map', 'Mapa', 'map'], ['world', 'Mundo', 'globe'], ['party', 'Grupo', 'team'], ['whisper', 'Sussurros', 'person']],
  TAG: { map: 'Mapa', world: 'Mundo', party: 'Grupo', whisper: 'Sussurro', sys: 'Aviso', news: 'Notícia' },
  MAX: 140,
  tab: 'all',
  target: 'map',        // para onde vai a próxima mensagem: 'map', 'world', 'party' ou 'w:<nome>'
  partners: [],         // as conversas de sussurro mais recentes (nomes, a mais nova primeiro)
  unread: { map: 0, world: 0, party: 0, whisper: 0 },
  worldAt: 0,           // quando mandei a última no Mundo (a tela mostra a espera; quem confere é o servidor)
  view: null,           // a janela aberta: { md, tabs, ctx, list, more, chips, input, send, count, stuck }

  // ---------------- mensagens ----------------
  // chegou uma mensagem (World 'chat'; null = a lista mudou inteira: história do Mundo ou do mapa)
  onMessage(c) {
    // sussurro: a conversa vai para os botões de embaixo (com o nome escrito como o servidor manda)
    let chips = false;
    if (c && c.kind === 'whisper' && c.with) {
      const before = this.partners.join('|'), t = this.target;
      this.notePartner(c.with);
      if (t.startsWith('w:') && t !== 'w:' + c.with && t.slice(2).toLowerCase() === c.with.toLowerCase()) this.target = 'w:' + c.with;
      chips = before !== this.partners.join('|') || t !== this.target;
    }
    if (c && !c.old && !c.me && !c.out && this.unread[c.kind] != null && !this.showing(c.kind)) this.unread[c.kind]++;
    if (this.view) {
      if (c) this.appendLine(c); else this.renderList();
      this.renderTabs();
      if (chips) {
        // (sem refazer o campo: quem está digitando não perde o teclado)
        this.renderChips();
        if (this.view.input) { this.view.input.placeholder = this.placeholder(); this.view.input.setAttribute('aria-label', this.placeholder()); }
      }
    }
    if (typeof WorldView !== 'undefined' && WorldView.isMounted()) WorldView.refreshChat();
  },
  showing(kind) { return !!this.view && (this.tab === 'all' || this.tab === kind); },
  // entrou ou saiu de um grupo (World 'party'): o botão "Grupo" aparece ou some
  onParty() {
    if (!World.party && this.target === 'party') this.target = 'map';
    if (this.view) { this.renderCtx(); this.renderChips(); this.renderCompose(); }
  },
  notePartner(name) {
    const k = String(name).toLowerCase();
    this.partners = [name].concat(this.partners.filter((n) => n.toLowerCase() !== k)).slice(0, 4);
  },
  // o aviso do botão do mapa: sussurros e grupo contam (número); mapa e Mundo só acendem o ponto
  badge() { return { hot: this.unread.whisper + this.unread.party, any: this.unread.map + this.unread.world }; },
  // as mensagens de uma aba, na ordem em que chegaram
  inTab(tab) {
    return World.chat.filter((c) => (tab === 'all' ? true : c.kind === tab || (tab === 'map' && c.kind === 'place')));
  },
  hhmm(at) { const d = new Date(at); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); },
  // uma linha de mensagem; compact: a do canto do mapa (sem a hora, o nome não abre nada)
  line(c, compact) {
    if (c.kind === 'place') return el('div', { class: 'chat-place' }, el('span', null, c.text));
    const mine = c.me || c.out;
    const name = (n, me) => (compact || me ? el('b', { class: 'chat-name' }, n) : el('button', { class: 'chat-name', onclick: () => this.playerActions(n) }, n));
    const parts = [];
    if (!compact) parts.push(el('span', { class: 'chat-time' }, this.hhmm(c.at)));
    if (c.kind !== 'map' && (!compact || c.kind !== 'sys')) parts.push(el('span', { class: 'chat-tag k-' + c.kind }, this.TAG[c.kind] || ''));
    if (c.kind === 'whisper') parts.push(el('span', { class: 'chat-dir' }, c.out ? 'para' : 'de'), name(c.with || c.name, false));
    else if (c.kind !== 'sys' && c.kind !== 'news') parts.push(name(c.name, mine));
    parts.push(el('span', { class: 'chat-text' }, c.text));
    return el('div', { class: 'chat-msg k-' + c.kind + (mine ? ' me' : '') + (compact ? ' compact' : '') }, parts);
  },

  // ---------------- o painel ----------------
  // abre o chat numa aba (opts.to: já pronto para sussurrar para alguém). O chat mora no mapa: de outra tela, volta
  // para o mapa e abre lá (na luta e na escolha da equipe, não abre)
  open(tab, opts) {
    opts = opts || {};
    if (!WorldView.isMounted()) {
      if (!Game.s || Screens.current === 'battle' || Screens.current === 'prebattle') return;
      Screens.world();
      if (!WorldView.isMounted()) return;
    }
    if (opts.to) { this.notePartner(opts.to); this.target = 'w:' + opts.to; this.tab = tab || 'whisper'; }
    else if (tab) { this.tab = tab; if (tab !== 'all') this.target = this.defaultTarget(tab); }
    if (this.target === 'party' && !World.party) this.target = 'map';
    this.read();
    if (this.view) { this.renderAll(); this.focus(!!opts.to); WorldView.refreshChat(); return; }
    const v = this.view = { stuck: true };
    v.tabs = el('div', { class: 'chat-tabs' });
    v.ctx = el('div', { class: 'chat-ctx small muted' });
    v.list = el('div', { class: 'chat-list', role: 'log', 'aria-live': 'polite' });
    v.more = el('button', { class: 'btn tiny chat-more hidden', onclick: () => this.toBottom(true) }, 'Novas mensagens');
    v.list.addEventListener('scroll', () => {
      v.stuck = v.list.scrollHeight - v.list.scrollTop - v.list.clientHeight < 24;
      if (v.stuck) v.more.classList.add('hidden');
    });
    v.chips = el('div', { class: 'chat-chips', role: 'radiogroup', 'aria-label': 'Para onde vai a mensagem' });
    v.compose = el('div', { class: 'chat-compose' });
    v.el = el('section', { class: 'chat-panel', role: 'dialog', 'aria-label': 'Chat' }, [
      el('div', { class: 'chat-head' }, [v.tabs,
        el('button', { class: 'chat-x', type: 'button', 'aria-label': 'Fechar o chat', title: 'Fechar o chat', onclick: () => this.close() }, UI.icon('close', 14))]),
      v.ctx, el('div', { class: 'chat-list-box' }, [v.list, v.more]), v.chips, v.compose,
    ]);
    WorldView.chatHost().appendChild(v.el);
    this.renderAll();
    WorldView.refreshChat();
    this.focus(!!opts.to);
    Tips.maybe('chat');
  },
  // o mesmo botão abre e fecha (o do canto de baixo à direita do mapa)
  toggle() { if (this.view) this.close(); else this.open(); },
  close() {
    const v = this.view;
    if (!v) return;
    this.view = null;
    if (v.waitTimer) clearTimeout(v.waitTimer);
    if (v.input && document.activeElement === v.input) v.input.blur();
    v.el.remove();
    this.typing(false);
    if (WorldView.isMounted()) WorldView.refreshChat();
  },
  // o mapa saiu (outra tela, luta): o painel saiu junto com ele
  detach() {
    const v = this.view;
    if (!v) return;
    if (v.waitTimer) clearTimeout(v.waitTimer);
    this.view = null;
    document.body.classList.remove('chat-typing');
  },
  defaultTarget(tab) {
    if (tab === 'world') return 'world';
    if (tab === 'party') return World.party ? 'party' : 'map';
    if (tab === 'whisper') { const n = this.partners[0] || World.lastWhisper; return n ? 'w:' + n : this.target; }
    return 'map';
  },
  // abriu a aba: o que estava nela foi lido
  read() {
    if (this.tab === 'all') for (const k of Object.keys(this.unread)) this.unread[k] = 0;
    else if (this.unread[this.tab] != null) this.unread[this.tab] = 0;
  },
  setTab(tab) {
    this.tab = tab;
    if (tab !== 'all') this.target = this.defaultTarget(tab);
    this.read();
    this.renderAll();
    if (WorldView.isMounted()) WorldView.refreshChat();
  },
  renderAll() { this.renderTabs(); this.renderCtx(); this.renderList(); this.renderChips(); this.renderCompose(); },
  renderTabs() {
    const v = this.view;
    if (!v) return;
    v.tabs.innerHTML = '';
    v.tabs.appendChild(Screens.subTabs(this.TABS.map(([id, label, icon]) => {
      const n = id === 'all' ? 0 : this.unread[id] || 0;
      return [id, label, icon, n ? (n > 99 ? '99+' : n) : null];
    }), this.tab, (id) => this.setTab(id)));
  },
  // a linha de cima: quem lê a aba de agora
  renderCtx() {
    const v = this.view;
    if (!v) return;
    v.ctx.innerHTML = '';
    const map = World.map;
    const here = [...World.ents.values()].filter((e) => e.kind === 'player').length;
    const txt = {
      all: 'Todas as conversas juntas. Embaixo, escolha para onde vai a sua mensagem.',
      map: map ? 'Quem está em ' + map.name + (map.private ? ' (só você e o seu grupo)' : World.channels > 1 ? ', canal ' + World.channel : '') + ' lê' + (here > 1 ? ' (' + here + ' jogadores aqui).' : '.') : 'Quem está neste mapa lê.',
      world: 'Todos os jogadores do jogo leem. Uma mensagem a cada ' + Math.round(World.worldSlow / 1000) + ' segundos.',
      party: World.party ? 'Só o seu grupo lê (' + World.party.members.length + ' pessoas).' : 'Você não está em um grupo.',
      whisper: 'Conversas particulares: só a pessoa lê. Toque num nome para responder.',
    }[this.tab];
    v.ctx.appendChild(el('span', null, txt));
    if (this.tab === 'party' && !World.party) v.ctx.appendChild(el('button', { class: 'btn tiny', onclick: () => { this.close(); Screens.social('party'); } }, 'Montar um grupo'));
  },
  renderList() {
    const v = this.view;
    if (!v) return;
    v.list.innerHTML = '';
    const items = this.inTab(this.tab);
    if (!items.some((c) => c.kind !== 'place')) {
      v.list.appendChild(el('p', { class: 'chat-empty muted small' }, {
        all: 'Nenhuma mensagem ainda. Diga oi!', map: 'Ninguém falou neste mapa ainda.', world: 'O Mundo está quieto. Seja o primeiro a falar!',
        party: World.party ? 'Ninguém falou no grupo ainda.' : 'Entre num grupo para conversar só com ele.', whisper: 'Nenhum sussurro ainda. Toque no nome de alguém para sussurrar.',
      }[this.tab]));
    }
    for (const c of items) v.list.appendChild(this.line(c));
    this.toBottom(true);
  },
  appendLine(c) {
    const v = this.view;
    if (!v || !(this.tab === 'all' || c.kind === this.tab)) return;
    const empty = v.list.querySelector('.chat-empty');
    if (empty) empty.remove();
    const stuck = v.stuck;
    v.list.appendChild(this.line(c));
    while (v.list.children.length > 400) v.list.firstChild.remove();
    if (stuck || c.me || c.out) this.toBottom(true); else v.more.classList.remove('hidden');
  },
  toBottom(force) {
    const v = this.view;
    if (!v) return;
    if (force) v.stuck = true;
    v.list.scrollTop = v.list.scrollHeight;
    v.more.classList.add('hidden');
  },
  // para onde vai a mensagem: Mapa, Mundo, Grupo (com grupo) e as conversas de sussurro, mais "Sussurrar para..."
  targets() {
    const out = [['map', 'Mapa'], ['world', 'Mundo']];
    if (World.party) out.push(['party', 'Grupo']);
    for (const n of this.partners) out.push(['w:' + n, n]);
    if (this.target.startsWith('w:') && !this.partners.some((n) => 'w:' + n === this.target)) out.push([this.target, this.target.slice(2)]);
    return out;
  },
  renderChips() {
    const v = this.view;
    if (!v) return;
    v.chips.innerHTML = '';
    v.chips.appendChild(el('span', { class: 'tiny muted' }, 'PARA'));
    for (const [id, label] of this.targets()) {
      const on = id === this.target;
      v.chips.appendChild(el('button', { class: 'chat-chip k-' + (id.startsWith('w:') ? 'whisper' : id) + (on ? ' on' : ''), role: 'radio', 'aria-checked': on ? 'true' : 'false',
        onclick: () => { this.target = id; this.renderChips(); this.renderCompose(); this.focus(true); } }, id.startsWith('w:') ? [UI.icon('person', 10), ' ' + label] : label));
    }
    v.chips.appendChild(el('button', { class: 'chat-chip add', onclick: () => this.askWhisper() }, '+ Sussurrar'));
  },
  async askWhisper() {
    const r = await Screens.form('Sussurrar para', [{ key: 'name', label: 'Nome do personagem (precisa estar online)', max: 24 }], 'Pronto');
    const name = r && String(r.name || '').trim();
    if (!name) return;
    this.notePartner(name);
    this.target = 'w:' + name;
    this.renderChips();
    this.renderCompose();
    this.focus(true);
  },
  placeholder() {
    const t = this.target;
    if (t === 'world') return 'Mensagem para o Mundo (todos os jogadores)';
    if (t === 'party') return 'Mensagem para o grupo';
    if (t.startsWith('w:')) return 'Sussurro para ' + t.slice(2);
    return 'Mensagem para quem está no mapa';
  },
  // o campo de escrever (o convidado lê tudo, mas fala só depois de vincular a conta Google: o servidor confere; os
  // emotes valem para todos)
  emoteBtn() {
    return el('button', { class: 'btn chat-emote', type: 'button', title: 'Emotes', 'aria-label': 'Emotes', onclick: () => WorldView.emotePicker() }, ':)');
  },
  renderCompose() {
    const v = this.view;
    if (!v) return;
    v.compose.innerHTML = '';
    if (Game.isGuest()) {
      v.compose.appendChild(this.emoteBtn());
      v.compose.appendChild(el('div', { class: 'chat-guest' }, [el('span', { class: 'small' }, 'Convidado: vincule sua conta Google para conversar.'),
        el('button', { class: 'btn small primary', onclick: () => { this.close(); Game.linkPrompt(); } }, 'Vincular')]));
      v.input = null;
      return;
    }
    const keep = v.input ? v.input.value : '';
    v.input = el('input', { type: 'text', class: 'chat-input', maxlength: String(this.MAX), enterkeyhint: 'send', autocomplete: 'off', spellcheck: 'true', placeholder: this.placeholder(), 'aria-label': this.placeholder() });
    v.input.value = keep;
    v.count = el('span', { class: 'chat-count tiny muted' });
    v.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); this.send(); }
      else if (e.key === 'Escape') { e.preventDefault(); this.close(); }
    });
    v.input.addEventListener('input', () => this.updateSend());
    // escrevendo (com o teclado do celular aberto) o painel usa todo o espaço que sobra (o CSS esconde o que não cabe)
    v.input.addEventListener('focus', () => this.typing(true));
    v.input.addEventListener('blur', () => setTimeout(() => { if (this.view === v && (!v.input || document.activeElement !== v.input)) this.typing(false); }, 150));
    v.sendBtn = el('button', { class: 'btn primary chat-send', type: 'button', onclick: () => this.send() }, 'Enviar');
    // tocar em Enviar não tira o foco do campo: o teclado do celular continua aberto para a próxima mensagem
    v.sendBtn.addEventListener('mousedown', (e) => e.preventDefault());
    v.compose.appendChild(this.emoteBtn());
    v.compose.appendChild(el('div', { class: 'chat-field' }, [v.input, v.count]));
    v.compose.appendChild(v.sendBtn);
    this.updateSend();
  },
  // escrevendo: o painel cresce e, com muito pouca altura (o teclado de um celular pequeno), as barras de cima e de baixo
  // saem da frente (body.chat-typing no CSS; o mapa refaz o tamanho dele)
  typing(on) {
    const v = this.view;
    if (v) v.el.classList.toggle('typing', on);
    if (document.body.classList.contains('chat-typing') === on) return;
    document.body.classList.toggle('chat-typing', on);
    if (WorldView.isMounted()) WorldView.fit();
  },
  // a espera do Mundo no botão de enviar e quantas letras ainda cabem
  worldWait() { return Math.max(0, Math.ceil((this.worldAt + World.worldSlow - Date.now()) / 1000)); },
  updateSend() {
    const v = this.view;
    if (!v || !v.input) return;
    const n = v.input.value.length;
    v.count.textContent = n > this.MAX - 40 ? String(this.MAX - n) : '';
    const wait = this.target === 'world' ? this.worldWait() : 0;
    v.sendBtn.textContent = wait ? wait + 's' : 'Enviar';
    v.sendBtn.disabled = !!wait || null;
    if (wait && !v.waitTimer) v.waitTimer = setTimeout(() => { v.waitTimer = null; this.updateSend(); }, 500);
  },
  // o campo ganha o foco ao escolher para quem falar ou depois de enviar; ao abrir o chat, só no computador (no celular o
  // teclado cobriria as mensagens: um toque no campo abre o teclado)
  focus(always) {
    const v = this.view;
    if (!v || !v.input || (!always && window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) return;
    setTimeout(() => { if (this.view === v && v.input) v.input.focus(); }, 30);
  },
  send() {
    const v = this.view;
    if (!v || !v.input) return;
    const text = v.input.value.replace(/\s+/g, ' ').trim();
    if (!text) return;
    const t = this.target;
    // os comandos (/w, /r, /g, /m, /ajuda e os da moderação) vão como sempre: o servidor entende
    if (text[0] === '/') World.say(text);
    else if (t === 'world') {
      if (this.worldWait()) { UI.toast('No Mundo, uma mensagem a cada ' + Math.round(World.worldSlow / 1000) + ' segundos.', 'warn'); return; }
      this.worldAt = Date.now();
      World.say(text, 'world');
    } else if (t === 'party') {
      if (!World.party) { UI.toast('Você não está em um grupo.', 'warn'); this.target = 'map'; this.renderChips(); this.renderCompose(); return; }
      World.partySay(text);
    } else if (t.startsWith('w:')) World.whisper(t.slice(2), text);
    else World.say(text);
    v.input.value = '';
    this.updateSend();
    this.focus(true);
  },

  // ---------------- o nome tocado ----------------
  playerActions(name) {
    const act = (fn) => () => { m.close(); fn(); };
    const here = [...World.ents.values()].find((e) => e.kind === 'player' && !e.me && e.name === name);
    const m = UI.modal(el('div', { class: 'menu-list' }, [
      el('button', { class: 'btn block primary', onclick: act(() => { this.notePartner(name); this.target = 'w:' + name; this.renderChips(); this.renderCompose(); this.focus(true); }) }, [UI.icon('person', 12), ' Sussurrar']),
      el('button', { class: 'btn block', onclick: act(() => Social.profile(name)) }, 'Ver perfil'),
      el('button', { class: 'btn block', onclick: act(() => Social.addFriend(name)) }, 'Adicionar amigo'),
      el('button', { class: 'btn block', onclick: act(() => World.send({ t: 'party.invite', name })) }, 'Convidar para o grupo'),
      here ? el('button', { class: 'btn block', onclick: act(() => { this.close(); World.send({ t: 'duel.invite', id: here.id }); }) }, 'Desafiar para duelo') : null,
      el('button', { class: 'btn block', onclick: act(() => Social.block(name)) }, 'Bloquear'),
      el('button', { class: 'btn block danger', onclick: act(() => Social.report(name)) }, 'Denunciar'),
    ]), { title: name, narrow: true });
  },
};
