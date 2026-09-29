'use strict';
// =============================================================
// Loja de Cristais ("premium que acelera") — tudo decidido aqui.
//  - atalhos: bônus de XP/ouro/DNA por N vitórias, cura imediata,
//    espera dos Soberanos zerada, entradas extras do Coliseu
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
      if (p.crystals < o.price) fail(409, 'Cristais insuficientes (você tem ' + Math.max(0, p.crystals) + ').');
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
      } else if (id === 'pvpTickets') {
        const n = H.pvp.addTickets(p, o.qty);
        out.notes.push('Coliseu: ' + n + ' entradas hoje.');
      } else if (o.goods) {
        out.notes.push(...H.progress.applyRewards(p, o.goods));
      } else if (id === 'dye') {
        const m = H.own(p, a.monster);
        const hue = a.hue;
        if (!Number.isInteger(hue) || !G.DYE_HUES.includes(hue)) fail(400, 'Tom inválido.');
        const c = m.colors;
        if (!c || typeof c.h !== 'number') fail(409, 'Esse monstro não pode ser pintado.');
        if (Math.round(c.h) % 360 === hue) fail(409, m.name + ' já tem essa cor.');
        // a cor secundária acompanha a principal (mantém o contraste escolhido pela família)
        const shift = hue - c.h;
        c.h = hue;
        if (typeof c.h2 === 'number') c.h2 = ((c.h2 + shift) % 360 + 360) % 360;
        out.monster = m;
        out.notes.push(m.name + ' ganhou uma cor nova!');
      } else fail(400, 'Oferta inválida.');
      H.progress.spendCrystals(p, o.price, 'loja: ' + o.name);
      ctx.dirty = true;
      return out;
    };
    // extrato de cristais (as últimas mudanças)
    Cmd['crystals.log'] = (ctx) => {
      const p = H.need(ctx);
      return { crystals: p.crystals, log: H.db.ledgerOf(ctx.account.id, 40) };
    };
  }

  return { register, READ_ONLY: ['crystals.log'] };
}

module.exports = { createStore };
