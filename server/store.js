'use strict';
// =============================================================
// Loja de Cristais ("premium que acelera") — tudo decidido aqui.
//  - atalhos: bônus de XP/ouro/DNA por N vitórias, cura imediata,
//    espera dos Soberanos zerada, Recarga de Energia (preço crescente no
//    dia, como nos jogos chineses: ENERGY.buy / energyBuyInfo)
//  - poções especiais e itens por cristais
//  - visual: Tinta de Monstro (troca a cor principal)
// O catálogo fica em js/data/items.js (CRYSTAL_SHOP), para a tela mostrar
// os mesmos preços; o servidor só aceita o id da oferta e confere tudo.
// Compras com dinheiro (Google Play) ficam em server/payments.js.
// =============================================================

function createStore(H) {
  const { G, fail } = H;
  const has = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);

  function register(Cmd) {
    Cmd['crystals.buy'] = (ctx, a) => {
      const p = H.need(ctx);
      if (typeof a.offer !== 'string' || !has(G.CRYSTAL_SHOP, a.offer)) fail(400, 'Oferta inválida.');
      const id = a.offer;
      const o = G.CRYSTAL_SHOP[id];
      // Recarga de Energia: o preço é o de agora (sobe a cada compra no dia)
      const eb = o.energy ? G.energyBuyInfo(p, Date.now()) : null;
      if (eb && eb.price == null) fail(409, 'Você já fez as ' + G.ENERGY.buy.prices.length + ' recargas de hoje. Volte amanhã!');
      const price = eb ? eb.price : o.price;
      if (p.crystals < price) fail(409, 'Cristais insuficientes (você tem ' + Math.max(0, p.crystals) + ').');
      const out = { offer: id, notes: [] };
      // confere e aplica o efeito; os cristais só saem se der certo (o comando roda numa transação)
      if (o.boost) {
        if (!p.boosts) p.boosts = {};
        const b = p.boosts[o.boost] || { mult: o.mult, wins: 0 };
        if (b.wins >= G.BOOST_MAX_WINS) fail(409, 'Esse bônus já está no máximo (' + G.BOOST_MAX_WINS + ' vitórias).');
        b.mult = o.mult;
        b.wins = Math.min(G.BOOST_MAX_WINS, b.wins + o.wins);
        p.boosts[o.boost] = b;
        out.notes.push(o.name + ': ' + b.wins + ' vitórias com bônus.');
      } else if (id === 'heal') {
        const hurt = Object.values(p.monsters).filter((m) => m.ko || m.hpFrac < 1);
        if (!hurt.length) fail(409, 'Todos os seus monstros já estão com a vida cheia.');
        for (const m of hurt) { m.ko = false; m.hpFrac = 1; }
        out.notes.push(hurt.length + (hurt.length > 1 ? ' monstros curados.' : ' monstro curado.'));
      } else if (id === 'bossReset') {
        const t = Date.now();
        const waiting = Object.entries(p.bossAt || {}).filter(([bid, at]) => {
          const def = has(H.C().bosses, bid) ? H.C().bosses[bid] : null;
          return def && def.type === 'regional' && t - at < (def.cooldown || 0) * 1000;
        });
        if (!waiting.length) fail(409, 'Nenhum Soberano está em espera agora.');
        for (const [bid] of waiting) delete p.bossAt[bid];
        out.notes.push('Os Soberanos estão prontos para outra luta.');
      } else if (o.energy) {
        const before = H.progress.energyOf(p).v;
        if (before >= G.ENERGY.cap) fail(409, 'Sua energia já está no limite (' + G.ENERGY.cap + ').');
        H.progress.gainEnergy(p, eb.amount);
        p.energyBuy = { day: new Date().toISOString().slice(0, 10), n: eb.n + 1 };
        const nx = G.energyBuyInfo(p, Date.now());
        out.notes.push('Energia: ' + before + ' → ' + H.progress.energyOf(p).v + '.' + (nx.price != null ? ' Próxima recarga hoje: ' + nx.price + ' cristais.' : ' Acabaram as recargas de hoje.'));
      } else if (o.goods) {
        out.notes.push(...H.progress.applyRewards(p, o.goods));
      } else if (id === 'dye') {
        // a cor secundária acompanha a principal (mantém o contraste escolhido pela família); a mesma conta das Tintas do Domador
        const m = H.progress.dyeMonster(H.own(p, a.monster), a.hue);
        out.monster = m;
        out.notes.push(m.name + ' ganhou uma cor nova!');
      } else fail(400, 'Oferta inválida.');
      H.progress.spendCrystals(p, price, 'loja: ' + o.name);
      ctx.dirty = true;
      return out;
    };
    // cosméticos (só aparência): comprar com cristais e escolher qual usar
    Cmd['cosmetic.buy'] = (ctx, a) => {
      const p = H.need(ctx);
      const id = typeof a.id === 'string' && has(G.COSMETICS, a.id) ? a.id : fail(400, 'Cosmético inválido.');
      const c = G.COSMETICS[id];
      if (c.exclusive) fail(409, c.exclusive === 'sub' ? 'Exclusivo de quem assina.' : c.exclusive === 'event' ? 'Prêmio do Festival da Pesca.' : 'Exclusivo do Passe de Temporada.');
      if (!p.cosmetics) p.cosmetics = { owned: {} };
      if (p.cosmetics.owned[id]) fail(409, 'Você já tem ' + c.name + '.');
      H.progress.spendCrystals(p, c.price, 'visual: ' + c.name);
      p.cosmetics.owned[id] = Date.now();
      // comprou, já usa (v0.30: antes ficava guardado e parecia que não funcionava)
      p.cosmetics[c.kind] = id;
      ctx.dirty = true;
      ctx.after = () => pushCosmetics(ctx.account.id, p);
      return { notes: [c.name + ' é seu e já está em uso! Troque ou tire em Loja de Cristais › Visual.'] };
    };
    Cmd['cosmetic.equip'] = (ctx, a) => {
      const p = H.need(ctx);
      const kind = G.COSMETIC_KINDS.includes(a.kind) ? a.kind : fail(400, 'Tipo inválido.');
      let id = null;
      if (a.id != null) {
        id = typeof a.id === 'string' && has(G.COSMETICS, a.id) && G.COSMETICS[a.id].kind === kind ? a.id : fail(400, 'Cosmético inválido.');
        if (!G.ownsCosmetic(p, id, Date.now())) fail(409, 'Você não tem esse cosmético.');
      }
      if (!p.cosmetics) p.cosmetics = { owned: {} };
      p.cosmetics[kind] = id;
      ctx.dirty = true;
      ctx.after = () => pushCosmetics(ctx.account.id, p);
      return {};
    };
    // extrato de cristais (as últimas mudanças)
    Cmd['crystals.log'] = (ctx) => {
      const p = H.need(ctx);
      return { crystals: p.crystals, log: H.db.ledgerOf(ctx.account.id, 40) };
    };
  }

  // o mundo mostra a todos a cor do nome e a aura (embaixo do treinador) em uso
  function pushCosmetics(accountId, p) {
    const nc = G.cosmeticOn(p, 'nameColor', Date.now()), au = G.cosmeticOn(p, 'aura', Date.now());
    H.world.setCosmetics(accountId, nc ? G.COSMETICS[nc].color : null, au || null);
  }
  function attach() {
    H.world.onHello((sess, account) => {
      const p = H.db.loadPlayer(account.id);
      const nc = p && G.cosmeticOn(p, 'nameColor', Date.now()), au = p && G.cosmeticOn(p, 'aura', Date.now());
      sess.nc = nc ? G.COSMETICS[nc].color : null;
      sess.aura = au || null;
    });
  }

  return { register, attach, pushCosmetics, READ_ONLY: ['crystals.log'] };
}

module.exports = { createStore };
