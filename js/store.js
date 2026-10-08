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

// aba "Comprar" da Loja de Cristais (js/systems.js)
Screens.crystalPacks = function crystalPacks(body) {
  body.appendChild(el('p', { class: 'muted' }, 'Carregando os pacotes...'));
  Game.load(async () => {
    const r = await Game.cmd('store.products');
    await Store.init();
    if (Store.inApp()) await Store.prices(r.packs.map((k) => k.id));
    if (Screens.current !== 'crystals') return;
    body.innerHTML = '';
    const mode = Store.inApp() && r.play ? 'play' : r.test ? 'test' : 'none';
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
          Screens.crystalShop('buy');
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
    body.appendChild(el('p', { class: 'small muted' }, mode === 'play' ? 'Pagamento pela Google Play. Os cristais chegam assim que a compra é confirmada.'
      : mode === 'test' ? 'Servidor de teste: a compra é simulada e não cobra nada.'
        : PWA.inApp() ? 'Não deu para abrir a Google Play agora. Confira se a Play Store e o Chrome estão atualizados e abra a loja de novo.'
          : 'Compras com dinheiro só pelo app do Beast Arena na Google Play.'));
    const grid = el('div', { class: 'grid cols-3' });
    for (const k of r.packs) {
      const off = ((k.once || k.seasonPass || k.eventPass) && k.bought) || (k.subscription && r.sub) || k.inactive || k.waiting;
      const buy = () => Game.act(() => Store.purchase(k, mode, () => Screens.crystalShop('buy')));
      grid.appendChild(el('div', { class: 'panel crystal-offer pack' + (k.bonus ? ' bonus' : '') }, [
        el('h2', null, k.name),
        k.crystals ? el('div', { class: 'pack-amount' }, [UI.icon('crystal', 18), el('b', { class: 'crystal-text' }, fmtInt(k.crystals)), k.bonus ? el('span', { class: 'small ok-text' }, ' (+' + k.bonus + ' de bônus)') : null]) : null,
        el('p', { class: 'small' }, k.desc),
        el('button', { class: 'btn ' + (mode === 'none' ? '' : 'gold'), disabled: mode === 'none' || off || null, onclick: buy }, off ? (k.waiting ? 'Pagamento pendente' : k.subscription ? 'Assinatura ativa' : k.inactive ? 'Fora da data do evento' : k.seasonPass ? 'Liberado nesta temporada' : k.eventPass ? 'Liberado nesta edição' : 'Já comprado') : Store.priceText(k) || 'Comprar'),
      ]));
    }
    body.appendChild(grid);
    body.appendChild(el('p', { class: 'small muted', style: { marginTop: '8px' } }, 'Cristais comprados não expiram. Reembolsos seguem as regras da Google Play; um reembolso retira os cristais do pacote.'));
  });
};
