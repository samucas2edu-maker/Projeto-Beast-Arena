'use strict';
// =============================================================
// Compras com dinheiro no aparelho (pacotes de cristais).
//
// No app da Google Play (TWA), o Chrome oferece a Digital Goods API e o
// Payment Request com o Google Play Billing. O aparelho só PEDE a compra
// e manda o "purchaseToken" para o servidor, que confere na Google Play e
// entrega o pacote (server/payments.js). Depois o aparelho "consome" a
// compra (para o pacote poder ser comprado de novo). Compras pagas mas
// ainda não consumidas (o app fechou no meio) são reenviadas ao abrir.
//
// Fora do app: no modo de teste do servidor, compra simulada; senão, os
// pacotes aparecem com o aviso de que só dá para comprar pelo app.
//
// Pagamento pendente (Pix, boleto; v0.39): o servidor guarda a compra e a
// entrega sozinho quando a Google aprovar (com uma carta); ao abrir o jogo o
// aparelho ainda reenvia as compras que a Play listar.
// =============================================================

const PLAY_BILLING = 'https://play.google.com/billing';

const Store = {
  service: null,       // Digital Goods Service (só no app da Play)
  details: {},         // preço de cada produto na Play (moeda local)
  _init: null,

  init() {
    if (this._init) return this._init;
    this._init = (async () => {
      if (!('getDigitalGoodsService' in window)) return null;
      try { this.service = await window.getDigitalGoodsService(PLAY_BILLING); } catch (e) { this.service = null; }
      return this.service;
    })();
    return this._init;
  },
  inApp() { return !!this.service; },

  async prices(ids) {
    await this.init();
    if (!this.service || !ids.length) return this.details;
    try { for (const d of await this.service.getDetails(ids)) this.details[d.itemId] = d; } catch (e) { /* sem preços: mostra os de referência */ }
    return this.details;
  },
  priceText(pack) {
    const d = this.details[pack.id];
    if (d && d.price) {
      try { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: d.price.currency }).format(Number(d.price.value)); } catch (e) { /* formato desconhecido */ }
      return d.price.value + ' ' + d.price.currency;
    }
    return pack.price || '';
  },

  // compra pela Google Play: pede, confere no servidor, consome e conclui
  async buyPlay(pack) {
    await this.init();
    if (!this.service) throw new Error('Compras só pelo app da Google Play.');
    const req = new PaymentRequest([{ supportedMethods: PLAY_BILLING, data: { sku: pack.id } }], { total: { label: 'Total', amount: { currency: 'BRL', value: '0' } } });
    let resp;
    try { resp = await req.show(); } catch (e) {
      if (e && e.name === 'AbortError') return { cancelled: true };   // a pessoa fechou a janela da Play
      throw e;
    }
    // "purchaseToken" (o campo novo) ou "token" (o antigo, que versões mais velhas do app mandam)
    const token = resp.details && (resp.details.purchaseToken || resp.details.token);
    if (!token) {
      await resp.complete('fail').catch(() => {});
      throw new Error('A Google Play não devolveu a compra. Se você pagou, ela aparece sozinha quando abrir o jogo de novo.');
    }
    let r;
    try {
      r = await Net.call('POST', 'api/store/play', { productId: pack.id, token });
    } catch (e) {
      await resp.complete('fail').catch(() => {});
      throw e;
    }
    if (r.pending) {
      await resp.complete('success').catch(() => {});
      return { pending: true };
    }
    // assinatura não se consome (a Google renova com o mesmo token); o resto, sim
    if (!pack.subscription && !r.subscription) await this.service.consume(token).catch(() => { /* fica para a conferência ao abrir */ });
    await resp.complete('success').catch(() => {});
    if (r.state) Game.s = r.state;
    return r;
  },

  // compra de um pacote: no modo de teste do servidor simula (sem dinheiro); no app, pela Google Play (o
  // servidor confere o token antes de entregar). after() roda depois de entregue (a tela se atualiza)
  async purchase(k, mode, after) {
    // convidado (v0.40): compra só com a conta Google vinculada (o servidor também recusa); a janela da Play nem abre
    if (Game.isGuest()) { Game.linkPrompt('Vincule sua conta Google para comprar.'); return; }
    if (mode === 'test') {
      if (!(await UI.confirm('Compra de teste (sem dinheiro): ' + k.name + '?', 'Comprar'))) return;
      const res = await Game.cmd('store.test', { product: k.id });
      Sound.play('level');
      UI.toast(res.notes[0], 'ok', 4000);
      if (after) after();
      return;
    }
    const res = await Store.buyPlay(k);
    if (res.cancelled) return;
    if (res.pending) {
      UI.toast('Pagamento pendente (Pix ou boleto): ' + k.name + ' chega sozinho quando a Google Play aprovar. Você recebe uma carta.', 'warn', 7000);
      if (after) after();
      return;
    }
    Sound.play('level');
    UI.toast(res.already ? 'Essa compra já tinha sido entregue.' : (res.notes && res.notes[0]) || 'Compra concluída!', 'ok', 4500);
    Game.notes((res.notes || []).slice(1));
    if (after) after();
  },

  // ao abrir o jogo: compras pagas que não chegaram ao servidor ou não foram consumidas
  async reconcile() {
    await this.init();
    if (!this.service || !Net.token || Game.isGuest()) return;   // convidado não compra (v0.40)
    let list = [];
    try { list = await this.service.listPurchases(); } catch (e) { return; }
    for (const p of list) {
      try {
        const r = await Net.call('POST', 'api/store/play', { productId: p.itemId, token: p.purchaseToken });
        if (r.pending) continue;
        if (!r.subscription) await this.service.consume(p.purchaseToken).catch(() => {});
        if (r.credited) UI.toast('Compra entregue: ' + r.credited, 'ok', 4500);
        // assinatura: o servidor reconfere na Google a cada abertura (renovação, cancelamento)
        if (r.credited || r.subscription) await Game.refreshState();
      } catch (e) { /* tenta de novo na próxima vez */ }
    }
  },
};

// =============================================================
// A Loja (v0.47). Pedido do dono do jogo: "ir para a loja é contra-intuitivo atualmente, precisamos deixar a loja em
// um lugar mais chamativo e deixar os pacotes e compras mais atraentes com símbolos de promoção, de porcentagem de
// valor por compra de pacote, os mais comprados e afins; e que essas ofertas apareçam na tela do jogador, num canto,
// para que ele apenas clique e seja levado para uma tela mostrando os itens e dando a ele a opção de comprar".
//  - a Loja tem o botão dela no mapa (WorldView: com as ofertas girando embaixo dele), o "+" dos cristais no alto da
//    tela e a primeira opção do Menu › Loja (antes, só em Menu › Loja › Loja de Cristais › Comprar);
//  - os selos vêm prontos do servidor (store.products, server/payments.js) e só dizem o que é verdade: o bônus de
//    cristais, o % de valor (pela conta do PLAY_STORE.md), o melhor preço por cristal, o "Mais comprado" (pelas
//    compras de verdade), "1 por conta", a promoção com data (conteudo/loja.json › promo) e o prazo real;
//  - tocar numa oferta abre a janela dela (Screens.offer): o que vem, com ícones e prévias, e o botão de comprar.
// =============================================================
Object.assign(Store, {
  cache: null,           // { r, t }: a última resposta de store.products
  CACHE_MS: 5 * 60e3,
  // a vitrine (os pacotes, os selos e as ofertas do canto); force: busca de novo (depois de uma compra)
  async load(force) {
    if (!force && this.cache && Date.now() - this.cache.t < this.CACHE_MS) return this.cache.r;
    if (!force && this._loading) return this._loading;   // um pedido de cada vez (o mapa e a tela pedem juntos)
    const job = (async () => {
      const r = await Game.cmd('store.products');
      await this.init();
      if (this.inApp() && r.play) await this.prices(r.packs.map((k) => k.id));
      this.cache = { r, t: Date.now() };
      if (typeof WorldView !== 'undefined' && WorldView.refreshShop) WorldView.refreshShop();
      return r;
    })();
    this._loading = job;
    try { return await job; } finally { if (this._loading === job) this._loading = null; }
  },
  // como comprar aqui: pela Google Play (no app), compra de teste (servidor de teste) ou não dá ('none': fora do app)
  mode(r) { return this.inApp() && r.play ? 'play' : r.test ? 'test' : 'none'; },
  // por que não dá para comprar agora (null: dá)
  blocked(k, r) {
    if (k.waiting) return 'Pagamento pendente';
    if (k.inactive) return 'Fora da data do evento';
    if (k.subscription && r.sub) return 'Assinatura ativa';
    if ((k.once || k.seasonPass || k.eventPass) && k.bought) return k.seasonPass ? 'Liberado nesta temporada' : k.eventPass ? 'Liberado nesta edição' : 'Já comprado';
    return null;
  },
  // os selos de um pacote, na ordem de importância: [classe, texto, explicação]
  tags(k, now) {
    const t = [];
    const reais = (v) => String(v).replace('.', ',');
    if (k.promo) t.push(['promo', 'Promoção', k.promo.name + ': quem compra até ' + fmtDateShort(k.promo.until) + ' ganha também o prêmio da promoção']);
    if (k.best) t.push(['best', 'Mais comprado', 'O pacote que mais jogadores compraram nos últimos 30 dias']);
    if (k.bestRate) t.push(['rate', 'Melhor preço', 'O menor preço por cristal entre os pacotes de cristais']);
    if (k.valuePct) t.push(['value', k.valuePct + '% de valor', 'Somando tudo o que vem pelo preço do cristal no Tesouro de Cristais, ele vale cerca de R$ ' + reais(k.value) + ' (o preço é ' + k.price + ')']);
    if (k.bonusPct) t.push(['bonus', '+' + k.bonusPct + '% de bônus', k.bonus + ' cristais de bônus: ' + k.bonusPct + '% a mais pelo mesmo preço do cristal no Punhado de Cristais']);
    if (k.once) t.push(['once', '1 por conta', 'Só dá para comprar uma vez por conta']);
    if (k.until && (k.limited || k.until - now < 7 * 86400e3)) t.push(['time', 'Acaba em ' + fmtLeft(k.until - now), 'Vale até ' + fmtDateShort(k.until)]);
    return t;
  },
  // o selo em poucas letras, para o cartão pequeno do canto do mapa: [principal, embaixo]
  shortTag(k, tag) {
    switch (tag[0]) {
      case 'promo': return ['PROMO', null];
      case 'best': return ['TOP', 'VENDAS'];
      case 'rate': return ['MELHOR', 'PREÇO'];
      case 'value': return [k.valuePct + '%', 'VALOR'];
      case 'bonus': return ['+' + k.bonusPct + '%', 'BÔNUS'];
      case 'once': return ['ÚNICA', 'OFERTA'];
      default: return ['OFERTA', null];
    }
  },
  tagEls(k, now, max) {
    return el('div', { class: 'ofr-tags' }, this.tags(k, now).slice(0, max || 9).map(([c, txt, why]) => el('span', { class: 'ofr-tag ' + c, title: why }, txt)));
  },
  // a arte do pacote (js/itemicons.js: 'pack:<id>')
  art(k, size) { return UI.itemIcon('pack:' + k.id, size || 48); },
  // depois de comprar: a vitrine de novo (selos, ofertas do canto) e a tela de onde veio
  async bought(after) {
    await this.load(true).catch(() => {});
    if (Screens.current === 'store') Screens.store();
    else if (Screens.current !== 'battle') Screens.topbar();
    if (after) after();
  },
});

// ---------------- a tela da Loja ----------------
// seções: Em destaque (as ofertas do canto, grandes), Cristais, Passes e assinatura e Pacotes especiais
Screens.STORE_SECTIONS = [['crystals', 'Cristais', 'crystal'], ['passes', 'Passes e assinatura', 'calendar'], ['special', 'Pacotes especiais', 'gift']];
Screens.store = function store(section) {
  if (!Game.s) return Game.continueGame();
  Screens.current = 'store';
  Screens.topbar();
  const s = Game.s;
  const body = el('div', { class: 'store-body' }, el('p', { class: 'muted' }, 'Abrindo a Loja...'));
  UI.setScreen(el('div', { class: 'store-screen' }, [
    UI.screenHead('Loja', { sub: 'Ofertas, passes e cristais', hint: 'Toque num pacote para ver tudo o que vem nele e comprar. Os selos: Promoção (um prêmio a mais até a data da promoção), '
      + 'Mais comprado (o que mais jogadores compraram nos últimos 30 dias), % de valor (somando o que vem pelo preço do cristal no Tesouro de Cristais), '
      + 'bônus (cristais a mais), Melhor preço (o menor preço por cristal), 1 por conta e quando a oferta acaba. O pagamento é pela Google Play, que confirma a compra antes de o jogo entregar.' }),
    el('div', { class: 'crystal-balance' }, [UI.icon('crystal', 20), el('b', { class: 'crystal-text' }, fmtInt(s.crystals || 0)), el('span', { class: 'muted' }, ' cristais'),
      el('button', { class: 'btn small', onclick: () => Screens.crystalShop() }, [UI.icon('crystal', 12), ' Gastar cristais'])]),
    body,
  ]));
  Tips.maybe('loja');
  Game.load(async () => {
    const r = await Store.load(true);
    if (Screens.current !== 'store') return;
    body.innerHTML = '';
    Screens.storeRender(body, r);
    const to = section && body.querySelector('[data-sec="' + section + '"]');
    if (to) to.scrollIntoView({ block: 'start' });
  });
};
Screens.storeRender = function storeRender(body, r) {
  const mode = Store.mode(r), now = Date.now();
  const byId = Object.fromEntries(r.packs.map((k) => [k.id, k]));
  if (r.pending && r.pending.length) {
    body.appendChild(el('div', { class: 'panel' }, [
      el('h2', null, 'Pagamento pendente'),
      el('p', { class: 'small' }, r.pending.map((x) => x.name).join(', ') + ': esperando a aprovação da Google Play (Pix ou boleto). Chega sozinho, com uma carta, assim que o pagamento for aprovado.'),
    ]));
  }
  if (r.pass) {
    body.appendChild(el('div', { class: 'panel' }, [
      el('h2', null, 'Passe ativo'),
      el('p', { class: 'small' }, '+' + r.pass.daily + ' cristais por dia até ' + fmtDateShort(r.pass.until) + '.'),
      el('button', { class: 'btn gold', disabled: !r.pass.ready || null, onclick: () => Game.act(async () => {
        const res = await Game.cmd('store.pass');
        Sound.play('coin');
        UI.toast(res.notes[0], 'ok');
        Screens.store();
      }) }, r.pass.ready ? 'Pegar os cristais de hoje' : 'Volte amanhã'),
    ]));
  }
  if (r.sub) {
    body.appendChild(el('div', { class: 'panel' }, [
      el('h2', null, 'Assinatura ativa'),
      el('p', { class: 'small' }, 'Até ' + fmtDateShort(r.sub.until) + ' (renova sozinha pela Google Play; cancele quando quiser em Pagamentos e assinaturas). +' + Math.round(PAID_XP.sub * 100) + '% de experiência para os monstros e as profissões, energia máxima ' + ENERGY.sub.max + ' e recuperando mais rápido, viagem rápida grátis, +' + SUBSCRIPTION.dailyCrystals + ' cristais na recompensa diária e o Nome de Assinante.'),
    ]));
  }
  if (Game.isGuest()) {
    body.appendChild(el('div', { class: 'panel' }, [
      el('p', { class: 'small' }, 'Você está jogando como convidado: vincule sua conta Google para comprar (assim as compras ficam na sua conta e não se perdem).'),
      el('div', { class: 'btn-row' }, [Screens.googleButton(() => Game.linkGoogle(), 'Continuar com o Google')]),
    ]));
  }
  if (mode === 'none') {
    body.appendChild(el('p', { class: 'small muted' }, PWA.inApp() ? 'Não deu para abrir a Google Play agora. Confira se a Play Store e o Chrome estão atualizados e abra a loja de novo.'
      : 'Compras com dinheiro só pelo app do Beast Arena na Google Play.'));
  } else if (mode === 'test') body.appendChild(el('p', { class: 'small muted' }, 'Servidor de teste: a compra é simulada e não cobra nada.'));
  // em destaque: as mesmas ofertas do canto do mapa, grandes
  const feat = (r.featured || []).map((id) => byId[id]).filter(Boolean);
  if (feat.length) {
    body.appendChild(el('h2', { class: 'store-sec', 'data-sec': 'featured' }, [UI.icon('star', 16), ' Em destaque']));
    body.appendChild(el('div', { class: 'ofr-grid big' }, feat.map((k) => Screens.offerCard(k, r, now, { big: true, ids: r.featured }))));
  }
  for (const [id, label, icon] of Screens.STORE_SECTIONS) {
    const list = r.packs.filter((k) => k.cat === id);
    if (!list.length) continue;
    body.appendChild(el('h2', { class: 'store-sec', 'data-sec': id }, [UI.icon(icon, 16), ' ' + label]));
    body.appendChild(el('div', { class: 'ofr-grid' }, list.map((k) => Screens.offerCard(k, r, now))));
  }
  body.appendChild(el('p', { class: 'small muted', style: { marginTop: '10px' } }, 'Cristais comprados não expiram. Reembolsos seguem as regras da Google Play; um reembolso retira os cristais do pacote.'));
};
// o cartão de um pacote: os selos, a arte, o nome, o principal do que vem e o preço; tocar abre a janela da oferta
Screens.offerCard = function offerCard(k, r, now, opts = {}) {
  const off = Store.blocked(k, r);
  const open = () => Screens.offer(k.id, opts.ids);
  const main = k.cat === 'crystals'
    ? el('div', { class: 'pack-amount' }, [UI.icon('crystal', 16), el('b', { class: 'crystal-text' }, fmtInt(k.crystals)), k.bonus ? el('span', { class: 'small ok-text' }, ' (' + fmtInt(k.crystals - k.bonus) + ' + ' + fmtInt(k.bonus) + ' de bônus)') : null])
    : el('p', { class: 'small ofr-desc' }, k.desc);
  return el('div', { class: 'ofr-card' + (opts.big ? ' big' : '') + (k.promo ? ' promo' : '') + (k.best ? ' best' : '') + (off ? ' off' : ''), role: 'button', tabindex: '0',
    'aria-label': k.name + ': ver a oferta', onclick: open, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } }, [
    Store.tagEls(k, now, opts.big ? 4 : 3),
    el('div', { class: 'ofr-main' }, [el('div', { class: 'ofr-art' }, Store.art(k, 48)), el('div', { class: 'ofr-txt' }, [el('b', { class: 'ofr-name' }, k.name), main])]),
    el('div', { class: 'ofr-foot' }, [
      off ? el('span', { class: 'small muted' }, off) : el('span', { class: 'ofr-price' }, Store.priceText(k) || 'Comprar'),
      el('span', { class: 'btn small ' + (off ? '' : 'gold') }, off ? 'Ver' : 'Ver oferta'),
    ]),
  ]);
};

// ---------------- a janela de uma oferta (v0.47) ----------------
// O que vem no pacote (prêmios com ícones, a trilha premium somada, a prévia do traje ou da montaria, o que não é
// prêmio), os selos explicados, o prazo e o botão de comprar. ids: as outras ofertas para passar (‹ ›), como as do
// canto do mapa. after: depois de comprar
Screens.offer = function offer(id, ids, after) {
  Game.load(async () => {
    const r = await Store.load();
    const byId = Object.fromEntries(r.packs.map((k) => [k.id, k]));
    const list = (ids && ids.length ? ids : [id]).filter((x) => byId[x]);
    if (!byId[id]) { UI.toast('Essa oferta não está mais disponível.', 'warn'); return; }
    if (!list.includes(id)) list.unshift(id);
    let i = list.indexOf(id);
    const box = el('div', { class: 'ofr-detail' });
    const md = UI.modal(box, { title: 'Loja', cls: 'ofr-modal' });
    const render = () => {
      const k = byId[list[i]], now = Date.now(), mode = Store.mode(r), off = Store.blocked(k, r);
      box.innerHTML = '';
      box.appendChild(el('div', { class: 'ofr-hero' + (k.promo ? ' promo' : '') }, [
        el('div', { class: 'ofr-hero-art' }, Store.art(k, 48)),
        el('div', { class: 'ofr-hero-txt' }, [el('h2', null, k.name), Store.tagEls(k, now)]),
      ]));
      box.appendChild(el('p', { class: 'small' }, k.desc));
      // o que vem
      const c = k.contents || { rewards: {}, perks: [] };
      const chips = UI.rewardChips(c.rewards, 32);
      const previews = Object.keys(c.rewards.items || {}).map((it) => Screens.outPreview(it)).filter(Boolean);
      box.appendChild(el('div', { class: 'panel ofr-gets' }, [
        el('h3', null, k.seasonPass || k.eventPass ? 'O que vem (somando a trilha premium)' : 'O que vem'),
        chips || null,
        c.perks.length ? el('ul', { class: 'ofr-perks' }, c.perks.map((t) => el('li', null, t))) : null,
        previews.length ? el('div', { class: 'ofr-previews' }, previews) : null,
      ]));
      if (k.promo) {
        box.appendChild(el('div', { class: 'panel ofr-promo' }, [
          el('h3', null, 'Promoção: ' + k.promo.name),
          el('p', { class: 'small' }, 'Quem compra até ' + fmtDateShort(k.promo.until) + ' (acaba em ' + fmtLeft(k.promo.until - now) + ') ganha também:'),
          UI.rewardChips(k.promo.extra, 32),
        ]));
      }
      if (k.valuePct) box.appendChild(el('p', { class: 'small ofr-why' }, [el('b', { class: 'ok-text' }, k.valuePct + '% de valor: '),
        'somando tudo o que vem pelo preço do cristal no Tesouro de Cristais (o mais barato), este pacote vale cerca de R$ ' + String(k.value).replace('.', ',') + '.']));
      if (k.until && !k.promo) box.appendChild(el('p', { class: 'small ofr-why' }, (k.eventPass ? 'O evento' : k.seasonPass ? 'A temporada' : 'A oferta') + ' termina em ' + fmtLeft(k.until - now) + ' (' + fmtDateShort(k.until) + ').'));
      // comprar
      const buy = () => Game.act(() => Store.purchase(k, mode, () => { md.close(); return Store.bought(after); }));
      // o botão fica preso embaixo da janela (as ofertas com muita coisa não o escondem)
      box.appendChild(el('div', { class: 'ofr-buy' }, [
        el('button', { class: 'btn gold big', disabled: mode === 'none' || !!off || null, onclick: buy },
          off || (mode === 'none' ? 'Só pelo app da Google Play' : (mode === 'test' ? 'Comprar (teste) · ' : 'Comprar · ') + (Store.priceText(k) || ''))),
        el('span', { class: 'small muted' }, mode === 'play' ? 'Pagamento pela Google Play: o jogo entrega assim que a Google confirma a compra.'
          : mode === 'test' ? 'Servidor de teste: a compra é simulada e não cobra nada.' : 'Compras com dinheiro só pelo app do Beast Arena na Google Play.'),
      ]));
      // as outras ofertas (as do canto do mapa)
      if (list.length > 1) {
        box.appendChild(el('div', { class: 'ofr-nav' }, [
          el('button', { class: 'btn small', 'aria-label': 'Oferta anterior', onclick: () => { i = (i + list.length - 1) % list.length; render(); } }, '‹'),
          el('span', { class: 'small muted' }, (i + 1) + ' de ' + list.length),
          el('button', { class: 'btn small', 'aria-label': 'Próxima oferta', onclick: () => { i = (i + 1) % list.length; render(); } }, '›'),
        ]));
      }
      box.appendChild(el('div', { class: 'btn-row ofr-more' }, [Screens.current === 'store' ? null : el('button', { class: 'btn small', onclick: () => { md.close(); Screens.store(); } }, [UI.icon('offer', 12), ' Ver a Loja toda'])]));
    };
    render();
  });
};
