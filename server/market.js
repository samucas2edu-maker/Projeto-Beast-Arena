'use strict';
// =============================================================
// Mercado de Jogadores: o preço é dos próprios jogadores (oferta e
// procura). Tudo em CRISTAIS:
//  - ouro e DNA: lotes à venda ("vendo 5.000 ouro por 12 cristais") e
//    pedidos de compra ("pago 20 cristais por 10.000 ouro"). Quem aceita
//    leva o lote inteiro.
//  - monstros: à venda por um preço em cristais.
//  - itens (v0.20): tudo das profissões (recursos, ferramentas, receitas,
//    comidas, joias, selas e skins) e as poções de docilização, em lotes
//    ("vendo 10 Minério de Cobre por 4 cristais") e pedidos de compra.
// O que está à venda (ouro, DNA, monstro, itens) ou os cristais de um pedido
// ficam guardados no mercado até alguém aceitar, o dono cancelar ou a
// oferta vencer (voltam para o dono). Quem recebe cristais paga a taxa
// do mercado (MARKET_FEE, sai do jogo). Aceitar uma oferta carrega e
// grava os dois progressos na mesma transação e confere tudo de novo.
// Para usar é preciso ter terminado o prólogo (mundo.json › market).
// =============================================================

const DAY = 86400e3;
const OFFER_DAYS = 7;             // uma oferta vale 7 dias
const MAX_OPEN = 10;              // ofertas abertas por jogador
const MAX_PRICE = 100000;         // cristais por oferta
const LOT = { gold: { min: 100, max: 10000000, per: 1000, name: 'ouro' }, dna: { min: 10, max: 1000000, per: 100, name: 'DNA' } };
const KINDS = ['gold', 'dna', 'monster', 'item'];
const ITEM_MAX = 9999;            // itens por lote

function createMarket(H) {
  const { db, G, fail } = H;
  const has = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const now = () => Date.now();
  const int = (...a) => H.int(...a);
  const C = () => H.C();
  const nameOf = (id) => { const c = db.characterByAccount(id); return c ? c.name : '?'; };
  const fmt = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  // itens negociáveis: os das profissões e as poções ("p:<poção>"); qualquer outra coisa é recusada (os presos à
  // conta, "bound", também: o Barco de Madeira e a receita da missão)
  function goods(id) {
    if (typeof id !== 'string' || id.length > 40) return null;
    if (id.startsWith('p:')) { const k = id.slice(2); return has(G.POTIONS, k) && !G.POTIONS[k].bound ? { id, potion: k, name: G.POTIONS[k].name } : null; }
    return has(G.ITEMS, id) && G.ITEMS[id].job && !G.ITEMS[id].bound ? { id, item: id, name: G.ITEMS[id].name } : null;
  }
  const goodsCount = (p, g) => (g.potion ? (has(p.potions, g.potion) ? p.potions[g.potion] : 0) : H.progress.count(p, g.item));
  const goodsTake = (p, g, n) => { if (g.potion) p.potions[g.potion] -= n; else H.progress.takeItem(p, g.item, n); };
  const goodsGive = (p, g, n) => { if (g.potion) p.potions[g.potion] = (has(p.potions, g.potion) ? p.potions[g.potion] : 0) + n; else H.progress.addItem(p, g.item, n); };
  const goodsName = (id) => { const g = goods(id); return g ? g.name : '?'; };
  const what = (o) => (o.kind === 'monster' ? (o.monster ? o.monster.name : 'monstro')
    : o.kind === 'item' ? fmt(o.qty) + 'x ' + goodsName(o.item) : fmt(o.qty) + ' ' + LOT[o.kind].name);

  function needAccess(p) {
    const req = (C().world.market || {}).requires || null;
    if (req && !H.story.test(p, req)) fail(409, 'O Mercado de Jogadores abre depois do prólogo (Primeiros passos).');
  }
  // o que a oferta mostra para os outros (sem dados de conta)
  function view(o, me) {
    return {
      id: o.id, kind: o.kind, side: o.side, qty: o.qty, price: o.price, unit: o.unit,
      monster: o.monster || null, item: o.item || null, itemName: o.item ? goodsName(o.item) : null, seller: nameOf(o.account_id), mine: o.account_id === me,
      created: o.created, expires: o.expires, status: o.status, closed: o.closed || null,
    };
  }

  // devolve ao dono o que estava guardado numa oferta (cancelada ou vencida); p = progresso do dono
  function refundInto(p, o) {
    if (o.side === 'buy') H.progress.gainCrystals(p, o.price, 'mercado: pedido devolvido', 'transfer');
    else if (o.kind === 'gold') p.gold += o.qty;
    else if (o.kind === 'dna') p.dna += o.qty;
    else if (o.kind === 'item') { const g = goods(o.item); if (g) goodsGive(p, g, o.qty); }
    else if (o.kind === 'monster' && o.monster) {
      const m = o.monster;
      if (p.monsters[m.id]) m.id = H.newId('m');
      H.addMonster(p, m);
    }
  }
  // ofertas vencidas voltam para os donos (chamado de hora em hora e ao abrir "Minhas ofertas")
  function sweep(limit) {
    let n = 0;
    for (const o of db.expiredOffers(now(), limit || 50)) {
      db.tx(() => {
        if (!db.closeOffer(o.id, 'expired', now(), null)) return;
        const p = H.upgrade(db.loadPlayer(o.account_id));
        if (!p || p.phase !== 'playing') return;
        refundInto(p, o);
        db.savePlayer(o.account_id, p, now());
        H.progress.sendMail(o.account_id, { sender: 'Mercado de Jogadores', subject: 'Oferta vencida: ' + what(o), body: 'Ninguém aceitou a sua oferta em ' + OFFER_DAYS + ' dias. O que estava guardado voltou para você.' });
        n++;
      });
    }
    return n;
  }

  function register(Cmd) {
    // lotes de ouro/DNA: à venda (mais baratos primeiro) e pedidos de compra (melhores primeiro)
    Cmd['market.book'] = (ctx, a) => {
      const p = H.need(ctx);
      const kind = H.oneOf(a.kind, ['gold', 'dna'], 'Tipo');
      const t = now();
      const me = ctx.account.id;
      const st = db.marketStats(kind, t - DAY);
      return {
        kind, fee: G.MARKET_FEE, per: LOT[kind].per, min: LOT[kind].min, open: !(C().world.market && C().world.market.requires) || H.story.test(p, C().world.market.requires),
        sells: db.book(kind, 'sell', t, 30).map((o) => view(o, me)),
        buys: db.book(kind, 'buy', t, 30).map((o) => view(o, me)),
        // preço médio das últimas 24 h (cristais por 1.000 ouro / 100 DNA)
        day: { trades: st.n || 0, qty: st.qty || 0, avg: st.qty ? (st.price / st.qty) * LOT[kind].per : null },
        last: db.lastTrades(kind, 8),
      };
    };
    // itens: sem "item", o resumo (melhor preço de cada lado por item, com filtro de profissão);
    // com "item", o livro daquele item (lotes à venda e pedidos), as últimas vendas e a média do dia
    Cmd['market.items'] = (ctx, a) => {
      H.need(ctx);
      const t = now();
      const me = ctx.account.id;
      if (a.item != null) {
        const g = goods(a.item);
        if (!g) fail(400, 'Esse item não é negociado no Mercado.');
        const st = db.itemStats(g.id, t - DAY);
        return {
          item: g.id, name: g.name, fee: G.MARKET_FEE,
          sells: db.bookItem(g.id, 'sell', t, 30).map((o) => view(o, me)),
          buys: db.bookItem(g.id, 'buy', t, 30).map((o) => view(o, me)),
          day: { trades: st.n || 0, qty: st.qty || 0, avg: st.qty ? st.price / st.qty : null },
          last: db.itemTrades(g.id, 8),
        };
      }
      const job = a.job != null && a.job !== '' ? H.oneOf(a.job, G.JOB_IDS.concat(['potion']), 'Profissão') : null;
      const rows = {};
      for (const r of db.itemSummary(t)) {
        const g = goods(r.item);
        if (!g) continue;
        const j = g.potion ? 'potion' : G.ITEMS[g.item].job;
        if (job && j !== job) continue;
        const e = rows[r.item] || (rows[r.item] = { item: r.item, name: g.name, job: j, lv: g.potion ? null : G.ITEMS[g.item].lv, sell: null, buy: null });
        e[r.side] = { n: r.n, qty: r.qty, best: r.side === 'sell' ? r.lo : r.hi };
      }
      return { items: Object.values(rows).sort((x, y) => (x.job < y.job ? -1 : x.job > y.job ? 1 : (x.lv || 0) - (y.lv || 0) || (x.name < y.name ? -1 : 1))).slice(0, 300), fee: G.MARKET_FEE };
    };
    // monstros à venda (filtros opcionais)
    Cmd['market.monsters'] = (ctx, a) => {
      H.need(ctx);
      const f = {};
      if (a.family != null && a.family !== '') f.family = H.oneOf(a.family, G.FAMILY_IDS, 'Família');
      if (a.element != null && a.element !== '') f.element = H.oneOf(a.element, G.ELEMENT_IDS, 'Elemento');
      f.minLevel = a.minLevel != null ? int(a.minLevel, 'Nível', 1, 100) : 1;
      f.maxLevel = a.maxLevel != null ? int(a.maxLevel, 'Nível', 1, 100) : 100;
      return { offers: db.monsterOffers(f, now(), 40).map((o) => view(o, ctx.account.id)), fee: G.MARKET_FEE, levelMax: G.tradeLevelMax(ctx.p) };
    };
    // minhas ofertas abertas e as últimas fechadas
    Cmd['market.mine'] = (ctx) => {
      H.need(ctx);
      const me = ctx.account.id;
      // aproveita para devolver o que venceu (inclusive do próprio jogador)
      if (sweep(50)) ctx.p = H.upgrade(db.loadPlayer(me));
      return { open: db.openOffersOf(me).map((o) => view(o, me)), closed: db.closedOffersOf(me, 20).map((o) => view(o, me)), max: MAX_OPEN, days: OFFER_DAYS };
    };

    // criar uma oferta: guarda o que é oferecido
    Cmd['market.create'] = (ctx, a) => {
      const p = H.need(ctx);
      needAccess(p);
      const me = ctx.account.id;
      const kind = H.oneOf(a.kind, KINDS, 'Tipo');
      const side = kind === 'monster' ? 'sell' : H.oneOf(a.side, ['sell', 'buy'], 'Lado');
      const price = int(a.price, 'Preço', 1, MAX_PRICE);
      if (db.countOpenOffers(me) >= MAX_OPEN) fail(409, 'Você já tem ' + MAX_OPEN + ' ofertas abertas. Cancele alguma antes.');
      const o = { accountId: me, kind, side, price, expires: now() + OFFER_DAYS * DAY };
      if (kind === 'item') {
        const g = goods(a.item);
        if (!g) fail(400, 'Esse item não é negociado no Mercado.');
        const qty = int(a.qty, 'Quantidade', 1, ITEM_MAX);
        Object.assign(o, { qty, unit: price / qty, item: g.id });
        if (side === 'sell') {
          if (goodsCount(p, g) < qty) fail(409, 'Você não tem ' + fmt(qty) + 'x ' + g.name + (g.potion ? '' : ' na bolsa (o que está equipado não entra)') + '.');
          goodsTake(p, g, qty);
        } else H.progress.spendCrystals(p, price, 'mercado: pedido de ' + fmt(qty) + 'x ' + g.name);
      } else if (kind === 'monster') {
        const m = H.own(p, a.monster);
        if (m.origin && m.origin.type === 'global') fail(409, m.name + ' é único: não pode ser vendido.');
        if (m.admin) fail(409, m.name + ' é da conta de teste da administração: não pode ser vendido.');
        if (m.gift) fail(409, m.name + ' foi um presente da equipe e é preso à conta: não pode ser vendido.');
        if (Object.keys(p.monsters).length <= 1) fail(409, 'Você precisa ficar com pelo menos 1 monstro.');
        // trava das trocas (v0.46): nada 5 ou mais níveis acima do seu maior monstro docilizado com poção
        const max = G.tradeLevelMax(p);
        if (m.level > max) fail(409, m.name + ' (nível ' + m.level + ') não pode ser vendido: você só negocia monstros até o nível ' + max + ', ' + (G.TRADE_LEVEL_GAP - 1) + ' acima do seu maior monstro docilizado com poção.');
        H.social.removeMonster(p, m.id);
        Object.assign(o, { qty: 1, unit: price, monster: H.clone(m), family: m.family, element: m.element, level: m.level });
      } else {
        const L = LOT[kind];
        const qty = int(a.qty, 'Quantidade', L.min, L.max);
        Object.assign(o, { qty, unit: (price / qty) * L.per });
        if (side === 'sell') {
          const have = kind === 'gold' ? p.gold : p.dna;
          if (have < qty) fail(409, 'Você não tem ' + fmt(qty) + ' ' + L.name + '.');
          if (kind === 'gold') p.gold -= qty; else p.dna -= qty;
        } else H.progress.spendCrystals(p, price, 'mercado: pedido de ' + fmt(qty) + ' ' + L.name);
      }
      const id = db.insertOffer(o, now());
      ctx.dirty = true;
      return { offer: view(db.offerById(id), me) };
    };

    // cancelar a própria oferta: o que estava guardado volta
    Cmd['market.cancel'] = (ctx, a) => {
      const p = H.need(ctx);
      const o = Number.isInteger(a.id) ? db.offerById(a.id) : null;
      if (!o || o.account_id !== ctx.account.id) fail(404, 'Oferta não encontrada.');
      if (o.status !== 'open' || !db.closeOffer(o.id, 'cancelled', now(), null)) fail(409, 'Essa oferta já foi fechada.');
      refundInto(p, o);
      ctx.dirty = true;
      return {};
    };

    // aceitar uma oferta de outro jogador (o lote inteiro / o monstro)
    Cmd['market.fill'] = (ctx, a) => {
      const me = H.need(ctx);
      needAccess(me);
      const o = Number.isInteger(a.id) ? db.offerById(a.id) : null;
      if (!o || o.status !== 'open' || o.expires <= now()) fail(404, 'Essa oferta não está mais disponível.');
      if (o.account_id === ctx.account.id) fail(409, 'Essa oferta é sua.');
      const other = H.upgrade(db.loadPlayer(o.account_id));
      if (!other || other.phase !== 'playing') fail(409, 'Essa oferta não está mais disponível.');
      const fee = G.marketFee(o.price);
      const L = LOT[o.kind];
      let notice;
      if (o.side === 'sell') {
        // eu pago os cristais e levo o que estava à venda; o dono recebe os cristais menos a taxa
        H.progress.spendCrystals(me, o.price, 'mercado: compra de ' + what(o));
        if (o.kind === 'gold') me.gold += o.qty;
        else if (o.kind === 'dna') H.progress.gainDna(me, o.qty);
        else if (o.kind === 'item') { const g = goods(o.item); if (!g) fail(409, 'Essa oferta não está mais disponível.'); goodsGive(me, g, o.qty); }
        else {
          const m = o.monster;
          // trava das trocas (v0.46): quem compra também não leva monstro 5 ou mais níveis acima do seu maior docilizado
          const max = G.tradeLevelMax(me);
          if (m.level > max) fail(409, m.name + ' (nível ' + m.level + ') está acima do que você pode receber: até o nível ' + max + ', ' + (G.TRADE_LEVEL_GAP - 1) + ' acima do seu maior monstro docilizado com poção.');
          delete m.caught;   // quem compra não o docilizou
          if (me.monsters[m.id]) m.id = H.newId('m');
          H.addMonster(me, m);
          H.progress.seen(me, m);
        }
        H.progress.gainCrystals(other, o.price - fee, 'mercado: venda de ' + what(o), 'transfer');
        me.stats.marketBuys++;
        other.stats.marketSales++;
        notice = 'Vendido: ' + what(o) + ' por ' + o.price + ' cristais (taxa ' + fee + ').';
      } else {
        // pedido de compra: eu entrego o ouro/DNA/itens e recebo os cristais guardados, menos a taxa
        if (o.kind === 'item') {
          const g = goods(o.item);
          if (!g) fail(409, 'Essa oferta não está mais disponível.');
          if (goodsCount(me, g) < o.qty) fail(409, 'Você não tem ' + fmt(o.qty) + 'x ' + g.name + '.');
          goodsTake(me, g, o.qty);
          goodsGive(other, g, o.qty);
        } else {
          const have = o.kind === 'gold' ? me.gold : me.dna;
          if (have < o.qty) fail(409, 'Você não tem ' + fmt(o.qty) + ' ' + L.name + '.');
          if (o.kind === 'gold') me.gold -= o.qty; else me.dna -= o.qty;
          if (o.kind === 'gold') other.gold += o.qty; else H.progress.gainDna(other, o.qty);
        }
        H.progress.gainCrystals(me, o.price - fee, 'mercado: venda de ' + what(o), 'transfer');
        me.stats.marketSales++;
        other.stats.marketBuys++;
        notice = 'Seu pedido foi atendido: ' + what(o) + ' por ' + o.price + ' cristais.';
      }
      // só um jogador fecha a oferta (se dois aceitarem juntos, o segundo é recusado e nada muda)
      if (!db.closeOffer(o.id, 'done', now(), ctx.account.id)) fail(409, 'Alguém aceitou essa oferta antes de você.');
      H.progress.check(other);
      db.savePlayer(o.account_id, other, now());
      db.insertMarketLog({ offer: o.id, kind: o.kind, item: o.item || null, side: o.side, qty: o.qty, price: o.price, fee, seller: o.side === 'sell' ? o.account_id : ctx.account.id, buyer: o.side === 'sell' ? ctx.account.id : o.account_id }, now());
      H.progress.sendMail(o.account_id, { sender: 'Mercado de Jogadores', subject: notice.slice(0, 80), body: notice + ' Quem aceitou: ' + nameOf(ctx.account.id) + '.' });
      ctx.dirty = true;
      ctx.after = () => H.world.pushTo(o.account_id, { t: 'market', text: notice });
      return { done: what(o), fee: o.side === 'buy' ? fee : 0 };
    };
  }

  return { register, sweep, LOT, goods, READ_ONLY: ['market.book', 'market.monsters', 'market.items', 'market.mine'] };
}

module.exports = { createMarket };
