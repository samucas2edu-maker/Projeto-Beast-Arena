'use strict';
// =============================================================
// Progresso do jogador além da equipe (tudo decidido aqui):
//  - bolsa: consumíveis (curar/reviver fora da luta), materiais que caem
//    dos monstros, insígnias e itens de história; venda ao Vendedor
//  - bestiário: famílias/elementos vistos e docilizados
//  - conquistas (conteudo/conquistas.json) e títulos
//  - recompensa diária com sequência de dias
//  - correio (cartas com anexos: ouro, cristais, DNA, poções, itens, títulos)
//  - moedas: ouro (comum), DNA (mutação e melhorias dos monstros) e
//    cristais (premium: comprados na Google Play ou ganhos aos poucos)
// Recompensas em qualquer lugar usam o mesmo formato:
//   { gold, crystals, dna, potions: { id: n }, items: { id: n }, titles: [ ... ] }
// =============================================================

const DAY = 86400e3;
const MAIL_KEEP = 60;          // cartas guardadas por jogador
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);    // dia UTC

function createProgress(H) {
  // as ferramentas de H são preenchidas depois (pelo núcleo): acessadas na hora do uso
  const { G, db, fail } = H;
  const has = (o, k) => o != null && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const int = (...a) => H.int(...a);
  const str = (...a) => H.str(...a);
  const C = () => H.C();

  // ---------------- estado ----------------
  function init(p) {
    if (!p.items) p.items = {};
    if (!p.dex) p.dex = {};
    if (!p.achievements) p.achievements = {};
    if (!p.titles) p.titles = [];
    if (!p.daily) p.daily = { last: null, streak: 0 };
    if (!Number.isInteger(p.crystals)) p.crystals = 0;
    if (!p.energy || typeof p.energy.v !== 'number') p.energy = { v: G.ENERGY.max, t: Date.now() };
    // dicas do tutorial: quem já jogava antes delas não vê as do começo (só as dos sistemas novos)
    if (!p.tips) {
      p.tips = {};
      if (((p.stats && p.stats.battles) || 0) >= 10) for (const id of ['mundo', 'missao', 'selvagem', 'prebatalha', 'luta', 'docilizar', 'equipe', 'cura']) p.tips[id] = 1;
    }
    if (!Number.isInteger(p.dna)) p.dna = 0;
    const s = p.stats;
    for (const k of ['trainerWins', 'bossWins', 'pvpWins', 'pvpLosses', 'rankedWins', 'rankedLosses', 'questsDone', 'goldEarned', 'itemsSold', 'duels', 'trades',
      'crystalsEarned', 'crystalsSpent', 'crystalsBought', 'dnaEarned', 'dnaSpent', 'released', 'mutations', 'upgrades', 'marketSales', 'marketBuys']) if (s[k] == null) s[k] = 0;
    // maior nível que um monstro alcançou treinando com este jogador (monstro recebido em troca não conta)
    if (s.maxLevel == null) s.maxLevel = Object.values(p.monsters || {}).reduce((m, x) => Math.max(m, x.level || 1), 1);
  }
  // um monstro do jogador subiu de nível lutando
  function leveled(p, m) { if (m.level > p.stats.maxLevel) p.stats.maxLevel = m.level; }

  // ---------------- itens ----------------
  // definição de um item: da lista do jogo (js/data/items.js) ou de conteudo/itens.json (história)
  const itemDef = (id) => (has(G.ITEMS, id) ? G.ITEMS[id] : has(C().items, id) ? C().items[id] : null);
  const itemName = (id) => { const d = itemDef(id); return d ? d.name : id; };
  const count = (p, id) => (has(p.items, id) ? p.items[id] : 0);
  function addItem(p, id, n) {
    if (!itemDef(id) || !(n > 0)) return;
    p.items[id] = Math.min(9999, count(p, id) + n);
  }
  function takeItem(p, id, n) {
    const c = count(p, id);
    if (c < n) fail(409, 'Você não tem ' + n + 'x ' + itemName(id) + '.');
    if (c === n) delete p.items[id]; else p.items[id] = c - n;
  }
  function gainGold(p, n) {
    if (!(n > 0)) return;
    p.gold += n;
    p.stats.goldEarned += n;
  }
  // cristais e DNA: todo ganho e gasto passa por aqui (conquistas e relatórios contam).
  // Cada mudança de cristais vai para o extrato (tabela ledger), gravado junto com o progresso
  // (p._ledger não aparece no JSON; db.savePlayer grava e esvazia).
  function ledger(p, delta, reason) {
    if (!p._ledger) Object.defineProperty(p, '_ledger', { value: [], enumerable: false, writable: true });
    p._ledger.push({ delta, balance: p.crystals, reason: String(reason || 'jogo').slice(0, 60) });
  }
  // source: 'earned' (jogando; padrão), 'bought' (compra com dinheiro) ou 'transfer' (mercado,
  // troca, devolução: não conta como ganho)
  function gainCrystals(p, n, reason, source) {
    if (!(n > 0)) return;
    p.crystals += n;
    if (source === 'bought') p.stats.crystalsBought += n;
    else if (source !== 'transfer') p.stats.crystalsEarned += n;
    ledger(p, n, reason);
  }
  function spendCrystals(p, n, reason) {
    if (!Number.isInteger(n) || n < 0) fail(400, 'Quantidade inválida.');
    if (p.crystals < n) fail(409, 'Cristais insuficientes (você tem ' + Math.max(0, p.crystals) + ').');
    p.crystals -= n;
    p.stats.crystalsSpent += n;
    ledger(p, -n, reason);
  }
  // compra estornada (reembolso da Google Play): tira os cristais, mesmo que o saldo fique negativo
  function revokeCrystals(p, n, reason) {
    if (!(n > 0)) return;
    p.crystals -= n;
    ledger(p, -n, reason);
  }
  // energia (limita chefes e Coliseu): p.energy = { v, t } — valor e desde quando está recuperando.
  // A conta de quanto recuperou é a mesma da tela (energyInfo em js/data/items.js).
  function energySync(p, t = Date.now()) {
    if (!p.energy || typeof p.energy.v !== 'number' || typeof p.energy.t !== 'number') p.energy = { v: G.ENERGY.max, t };
    const i = G.energyInfo(p, t);
    if (i.v !== p.energy.v) { const n = i.v - p.energy.v; p.energy.v = i.v; p.energy.t = i.v >= i.max ? t : p.energy.t + n * i.per; }
    else if (p.energy.v >= i.max) p.energy.t = t;
    return i;
  }
  function energyOf(p) { const i = energySync(p); return { v: i.v, max: i.max, next: i.next }; }
  // missões diárias (DAILY_MISSIONS em js/data/items.js): p.dailyMissions = { day, n: { id: feito }, got: { id: 1 } },
  // zera no dia UTC seguinte. O servidor conta pelo que de fato aconteceu (dailyTask nos comandos e na luta).
  function dailyMissionsOf(p, t = Date.now()) {
    const day = dayOf(t);
    if (!p.dailyMissions || p.dailyMissions.day !== day) p.dailyMissions = { day, n: {}, got: {} };
    return p.dailyMissions;
  }
  function dailyTask(p, goal, n = 1) {
    const d = dailyMissionsOf(p);
    for (const m of G.DAILY_MISSIONS) if (m.goal === goal && !d.got[m.id]) d.n[m.id] = Math.min(m.count, (d.n[m.id] || 0) + n);
  }
  function dailyMissionList(p) {
    return G.dailyMissionView(p, Date.now()).map((m, i) => Object.assign(m, { rewardText: describe(G.DAILY_MISSIONS[i].reward) }));
  }
  // what: "enfrentar o Soberano", "lutar no Coliseu"... (falha 409 se não der)
  function needEnergy(p, n, what) {
    const i = energySync(p);
    if (i.v < n) fail(409, 'Energia insuficiente para ' + what + ': precisa de ' + n + ' e você tem ' + i.v + '. Ela volta sozinha com o tempo (1 a cada ' + Math.round(i.per / 60000) + ' min) ou com uma Recarga de Energia na Loja de Cristais.');
    return i;
  }
  function spendEnergy(p, n, what) {
    const i = needEnergy(p, n, what);
    const full = i.v >= i.max;
    p.energy.v = i.v - n;
    if (full && p.energy.v < i.max) p.energy.t = Date.now();   // estava cheia: começa a recuperar agora
    p.stats.energySpent = (p.stats.energySpent || 0) + n;
  }
  function gainEnergy(p, n) {
    if (!(n > 0)) return;
    energySync(p);
    p.energy.v = Math.min(G.ENERGY.cap, p.energy.v + n);
  }
  // bônus da Loja de Cristais: multiplicador enquanto houver vitórias restantes (cada tipo conta à parte)
  function boostMult(p, kind) {
    const b = p.boosts && p.boosts[kind];
    return b && b.wins > 0 ? b.mult : 1;
  }
  // bônus de XP de quem paga (v0.21; PAID_XP em js/data/items.js): Passe de Temporada premium (só o da
  // temporada de agora, conferido por season.sync) e assinatura em dia. Valem nos monstros e nas profissões.
  function paidXp(p, now = Date.now()) {
    const premium = !!(H.season && H.season.sync(p, now) && p.seasonPass && p.seasonPass.premium);
    return G.paidXpParts(p, now, premium);
  }
  // XP das lutas: Bônus de XP da Loja de Cristais (por vitória) + passe premium + assinatura, somados;
  // devolve o multiplicador e as partes (a tela mostra no resultado)
  function xpBonus(p, now) {
    const paid = paidXp(p, now);
    const parts = { boost: Math.round((boostMult(p, 'xp') - 1) * 100) / 100, pass: paid.pass, sub: paid.sub };
    return { mult: 1 + parts.boost + parts.pass + parts.sub, parts };
  }
  // uma vitória consumiu os bônus ativos; devolve quais estavam ativos
  function boostWin(p) {
    const used = [];
    if (!p.boosts) return used;
    for (const k of G.BOOST_KINDS) {
      const b = p.boosts[k];
      if (!b || !(b.wins > 0)) continue;
      used.push(k);
      b.wins--;
      if (!b.wins) delete p.boosts[k];
    }
    return used;
  }
  function gainDna(p, n) {
    if (!(n > 0)) return;
    p.dna += n;
    p.stats.dnaEarned += n;
  }
  function spendDna(p, n) {
    if (!Number.isInteger(n) || n < 0) fail(400, 'Quantidade inválida.');
    if (p.dna < n) fail(409, 'DNA insuficiente (você tem ' + p.dna + ').');
    p.dna -= n;
    p.stats.dnaSpent += n;
  }
  // aplica uma recompensa e descreve o que foi ganho (para os avisos)
  // prêmio único que o jogador já tem (na bolsa, equipado ou, se é receita, já aprendida)
  const UNIQUE_SWAP = 100;
  function uniqueOwned(p, id) {
    const d = G.ITEMS[id];
    if (!d || !(d.exclusive || (d.kind === 'recipe' && G.JOB_RECIPES[d.recipe] && G.JOB_RECIPES[d.recipe].event))) return false;
    if (count(p, id) > 0) return true;
    const g = G.gearOf(p);
    if (G.GEAR_SLOTS.some((k) => g[k] === id)) return true;
    return d.kind === 'recipe' && !!p.recipes && Object.prototype.hasOwnProperty.call(p.recipes, d.recipe);
  }
  // given (v0.51, opcional): anota o que entrou de fato ({ gold, crystals, dna, energy, potions, items, titles, cosmetics }),
  // para o estorno de uma compra tirar exatamente isso (um item único repetido, por exemplo, entra como cristais)
  function applyRewards(p, r, got, reason, given) {
    if (!r) return got || [];
    got = got || [];
    const g = given || null;
    const add = (k, n) => { if (g && n > 0) g[k] = (g[k] || 0) + n; };
    const addIn = (k, id, n) => { if (g && n > 0) { g[k] = g[k] || {}; g[k][id] = (g[k][id] || 0) + n; } };
    const push = (k, x) => { if (g) { g[k] = g[k] || []; if (!g[k].includes(x)) g[k].push(x); } };
    if (r.gold) { gainGold(p, r.gold); add('gold', r.gold); got.push('+' + r.gold + ' ouro'); }
    if (r.crystals) { gainCrystals(p, r.crystals, reason || 'recompensa'); add('crystals', r.crystals); got.push('+' + r.crystals + ' cristais'); }
    if (r.dna) { gainDna(p, r.dna); add('dna', r.dna); got.push('+' + r.dna + ' DNA'); }
    if (r.energy) { const e0 = energySync(p).v; gainEnergy(p, r.energy); add('energy', p.energy.v - e0); got.push('+' + r.energy + ' de energia'); }
    // XP (v0.36, das missões): para cada monstro da equipe ativa, com os bônus de quem paga (passe premium e assinatura)
    if (r.xp > 0) {
      const paid = paidXp(p), n = Math.round(r.xp * (1 + paid.pass + paid.sub));
      got.push('+' + n + ' XP para cada monstro da equipe');
      for (const id of p.team) {
        const m = p.monsters[id];
        if (!m) continue;
        const before = m.level;
        G.addXp(m, n);
        leveled(p, m);
        if (m.level > before) got.push(m.name + ' subiu para o nível ' + m.level);
      }
    }
    for (const [id, n] of Object.entries(r.potions || {})) { if (!G.POTIONS[id]) continue; p.potions[id] = (p.potions[id] || 0) + n; addIn('potions', id, n); got.push('+' + n + ' ' + G.POTIONS[id].name); }
    for (const [id, n] of Object.entries(r.items || {})) {
      if (!itemDef(id)) continue;
      // prêmio único (sela ou traje exclusivo, receita de evento) que o jogador já tem: vira cristais (v0.31)
      if (uniqueOwned(p, id)) { gainCrystals(p, UNIQUE_SWAP, (reason || 'recompensa') + ': ' + itemName(id) + ' repetido'); add('crystals', UNIQUE_SWAP); got.push('+' + UNIQUE_SWAP + ' cristais (no lugar de ' + itemName(id) + ', que você já tem)'); continue; }
      const before = count(p, id);
      addItem(p, id, n);
      addIn('items', id, count(p, id) - before);
      got.push('+' + n + ' ' + itemName(id));
    }
    for (const t of r.titles || []) if (grantTitle(p, t)) { push('titles', t); got.push('título "' + t + '"'); }
    for (const c of r.cosmetics || []) {
      if (!G.COSMETICS[c]) continue;
      if (!p.cosmetics) p.cosmetics = { owned: {} };
      if (!p.cosmetics.owned[c]) {
        p.cosmetics.owned[c] = Date.now();
        push('cosmetics', c);
        got.push(G.COSMETICS[c].name);
        // ganhou e não usava nada desse tipo: já entra em uso (o mundo atualiza quando o jogador entrar de novo)
        if (!G.cosmeticOn(p, G.COSMETICS[c].kind, Date.now())) p.cosmetics[G.COSMETICS[c].kind] = c;
      }
    }
    return got;
  }
  // ---------------- estorno (v0.51, pedido do dono do jogo: o reembolso tira "tudo o que a compra deu") ----------------
  // soma prêmios já entregues (o formato de given em applyRewards)
  function mergeGiven(acc, g) {
    if (!g) return acc;
    for (const k of ['gold', 'crystals', 'dna', 'energy']) if (g[k] > 0) acc[k] = (acc[k] || 0) + g[k];
    for (const k of ['potions', 'items']) for (const [id, n] of Object.entries(g[k] || {})) if (n > 0) { acc[k] = acc[k] || {}; acc[k][id] = (acc[k][id] || 0) + n; }
    for (const k of ['titles', 'cosmetics']) for (const x of g[k] || []) { acc[k] = acc[k] || []; if (!acc[k].includes(x)) acc[k].push(x); }
    return acc;
  }
  // o que a trilha premium (do passe ou de um evento) entregou: guardado por edição em p.paidClaims, para o estorno da
  // compra do premium tirar também os prêmios já pegos. k: 'pass:<temporada>' ou 'event:<id>:<edição>'
  const PAID_KEEP = 400 * 86400e3;
  function logPaid(p, k, given) {
    const t = Date.now();
    p.paidClaims = (Array.isArray(p.paidClaims) ? p.paidClaims : []).filter((x) => x && t - x.at < PAID_KEEP);
    let e = p.paidClaims.find((x) => x.k === k);
    if (!e) { e = { k, at: t, g: {} }; p.paidClaims.push(e); }
    mergeGiven(e.g, given);
  }
  function takePaid(p, k) {
    const list = Array.isArray(p.paidClaims) ? p.paidClaims : [];
    const e = list.find((x) => x && x.k === k);
    p.paidClaims = list.filter((x) => x !== e);
    return e ? e.g : null;
  }
  // tira de volta o que foi entregue: cristais, ouro e DNA mesmo que o saldo fique negativo (como os cristais sempre
  // ficaram: gastar volta a valer só depois de chegar a zero); energia, poções e itens até onde há (o que já foi usado
  // fica); itens equipados saem do equipamento; títulos e visuais deixam de ser do jogador (e de estar em uso).
  // Devolve o que saiu (para a carta) e o que mudou no mundo (title, cosmetics, gear)
  function revokeRewards(p, g, reason, accountId) {
    const out = { lines: [], title: false, cosmetics: false, gear: false };
    if (!g) return out;
    if (g.crystals > 0) { revokeCrystals(p, g.crystals, reason); out.lines.push(g.crystals + ' cristais'); }
    if (g.gold > 0) { p.gold -= g.gold; out.lines.push(g.gold + ' de ouro'); }
    if (g.dna > 0) { p.dna -= g.dna; out.lines.push(g.dna + ' de DNA'); }
    if (g.energy > 0) { const i = energySync(p); const n = Math.min(g.energy, i.v); if (n > 0) { p.energy.v = i.v - n; out.lines.push(n + ' de energia'); } }
    for (const [id, n] of Object.entries(g.potions || {})) {
      const have = (p.potions && p.potions[id]) || 0, k = Math.min(n, have);
      if (k > 0) { p.potions[id] = have - k; out.lines.push(k + ' ' + (G.POTIONS[id] ? G.POTIONS[id].name : id)); }
    }
    for (const [id, n] of Object.entries(g.items || {})) {
      let left = n;
      const inBag = Math.min(left, count(p, id));
      if (inBag > 0) { takeItem(p, id, inBag); left -= inBag; }
      // o que sobra pode estar equipado (a sela, o traje, uma joia)
      if (left > 0 && p.gear) {
        for (const s of G.GEAR_SLOTS) {
          if (left > 0 && p.gear[s] === id) {
            p.gear[s] = null;
            if (s === 'sela') p.gear.mounted = false;
            left--;
            out.gear = true;
          }
        }
      }
      const taken = n - left;
      if (taken > 0) out.lines.push(taken + ' ' + itemName(id));
    }
    const ch = accountId ? db.characterByAccount(accountId) : null;
    for (const t of g.titles || []) {
      const i = p.titles.indexOf(t);
      if (i < 0) continue;
      p.titles.splice(i, 1);
      out.lines.push('o título "' + t + '"');
      if (ch && ch.title === t) { db.setCharacterTitle(accountId, null); out.title = true; }
    }
    for (const c of g.cosmetics || []) {
      if (!p.cosmetics || !p.cosmetics.owned || !p.cosmetics.owned[c]) continue;
      delete p.cosmetics.owned[c];
      const kind = G.COSMETICS[c] ? G.COSMETICS[c].kind : null;
      if (kind && p.cosmetics[kind] === c) p.cosmetics[kind] = null;
      out.cosmetics = true;
      out.lines.push(G.COSMETICS[c] ? G.COSMETICS[c].name : c);
    }
    return out;
  }

  // pontos do Passe de Temporada por jogar (server/season.js)
  function passXp(p, kind, n) { return H.season ? H.season.addXp(p, kind, n) : 0; }
  // pinta a cor principal de um monstro (Tinta de Monstro da Loja de Cristais e Tintas do Domador); a secundária acompanha
  function dyeMonster(m, hue) {
    if (!Number.isInteger(hue) || !G.DYE_HUES.includes(hue)) fail(400, 'Tom inválido.');
    const c = m.colors;
    if (m.model) fail(409, m.name + ' é uma criatura única: as cores são só dela e não mudam com tinta.');
    if (!c || typeof c.h !== 'number') fail(409, 'Esse monstro não pode ser pintado.');
    if (Math.round(c.h) % 360 === hue) fail(409, m.name + ' já tem essa cor.');
    const shift = hue - c.h;
    c.h = hue;
    if (typeof c.h2 === 'number') c.h2 = ((c.h2 + shift) % 360 + 360) % 360;
    return m;
  }
  // texto de uma recompensa (sem aplicar): "50 ouro, 2x Tônico"
  function describe(r) {
    if (!r) return '';
    const out = [];
    if (r.gold) out.push(r.gold + ' ouro');
    if (r.crystals) out.push(r.crystals + ' cristais');
    if (r.dna) out.push(r.dna + ' DNA');
    if (r.energy) out.push(r.energy + ' de energia');
    if (r.xp) out.push(r.xp + ' XP para cada monstro da equipe');
    for (const [id, n] of Object.entries(r.potions || {})) if (G.POTIONS[id]) out.push(n + 'x ' + G.POTIONS[id].name);
    for (const [id, n] of Object.entries(r.items || {})) if (itemDef(id)) out.push(n + 'x ' + itemName(id));
    for (const t of r.titles || []) out.push('título "' + t + '"');
    for (const c of r.cosmetics || []) if (G.COSMETICS[c]) out.push(G.COSMETICS[c].name);
    return out.join(', ');
  }
  // o que um selvagem vencido deixa cair (sorteio do servidor). v0.36: pelo nível dele (G.dropRates: quanto mais alto,
  // mais raro: essências, Elixir e Semente da Vida no lugar do Tônico e, do nível 20 em diante, poções). Devolve os
  // itens e as poções que caíram
  function drops(p, enemies, rand) {
    const got = {}, potions = {};
    // joias e skins do treinador aumentam a chance dos materiais (dropRate)
    const more = 1 + (G.trainerFx(p).dropRate || 0);
    for (const m of enemies) {
      const R = G.dropRates(m.level);
      if (rand() < Math.min(1, R.material * more)) got[G.FAMILY_DROP[m.family]] = (got[G.FAMILY_DROP[m.family]] || 0) + 1;
      if (rand() < Math.min(1, R.essence * more)) got[G.ELEMENT_DROP[m.element]] = (got[G.ELEMENT_DROP[m.element]] || 0) + 1;
      if (rand() < R.consumable) {
        const entries = Object.entries(R.consumables);
        let x = rand() * entries.reduce((s, [, w]) => s + w, 0), pick = entries[0][0];
        for (const [id, w] of entries) { if ((x -= w) < 0) { pick = id; break; } }
        got[pick] = (got[pick] || 0) + 1;
      }
      if (R.potionId && rand() < R.potion) potions[R.potionId] = (potions[R.potionId] || 0) + 1;
    }
    for (const [id, n] of Object.entries(got)) addItem(p, id, n);
    for (const [id, n] of Object.entries(potions)) p.potions[id] = (p.potions[id] || 0) + n;
    return { items: got, potions };
  }

  // ---------------- bestiário ----------------
  function dexEntry(p, fam) {
    if (!has(p.dex, fam)) p.dex[fam] = { seen: {}, tamed: {}, look: null };
    return p.dex[fam];
  }
  const lookOf = (m) => ({ family: m.family, parts: m.parts, element: m.element, size: m.size, colors: m.colors });
  function seen(p, m) {
    if (!G.FAMILIES[m.family]) return;
    const e = dexEntry(p, m.family);
    e.seen[m.element] = (e.seen[m.element] || 0) + 1;
    if (!e.look && !m.model) e.look = lookOf(m);   // a página é da família: criatura única de chefe não vale
  }
  function tamed(p, m) {
    if (!G.FAMILIES[m.family]) return;
    const e = dexEntry(p, m.family);
    e.tamed[m.element] = (e.tamed[m.element] || 0) + 1;
    if (!e.seen[m.element]) e.seen[m.element] = 1;
    if (!m.model) e.look = lookOf(m);
  }
  // ---------- traços de batalha (v0.43; dados em js/data/traits.js: BATTLE_TRAITS) ----------
  // o par de um vínculo (Companheiros, Apaixonados) é guardado em p.bonds; a chave do aprendido é "id" ou "id:parceiro"
  const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  const r2 = (x) => Math.round(x * 100) / 100;
  function learnedOk(p, m, key) {
    if (typeof key !== 'string') return false;
    const [id, partner, extra] = key.split(':');
    if (extra != null || !has(G.BATTLE_TRAITS, id)) return false;
    const t = G.BATTLE_TRAITS[id];
    if (!t.bond) return partner == null;
    const bd = partner && partner !== m.id && has(p.monsters, partner) && p.bonds ? p.bonds[pairKey(m.id, partner)] : null;
    return !!(bd && bd.type === id);
  }
  // deixa o monstro no formato da v0.43: um traço natural, os traços de batalha aprendidos (m.learned), os em uso
  // (m.btraits: até BTRAIT_SLOTS, cada um aprendido, sem repetir) e os feitos (m.deeds); tira o que vier estranho
  function fitTraits(p, m) {
    if (!m) return m;
    m.traits = (Array.isArray(m.traits) ? m.traits : []).filter((t) => has(G.TRAITS, t)).slice(0, 1);
    const d = m.deeds && typeof m.deeds === 'object' && !Array.isArray(m.deeds) ? m.deeds : {};
    m.deeds = {};
    for (const k of G.DEED_KEYS) m.deeds[k] = Number.isFinite(d[k]) && d[k] > 0 ? d[k] : 0;
    if (!(d.battles >= 0)) m.deeds.battles = m.battles || 0;   // (as lutas de antes da v0.43 contam para o Veterano)
    m.learned = [...new Set((Array.isArray(m.learned) ? m.learned : []).filter((k) => learnedOk(p, m, k)))];
    const seen = new Set();
    m.btraits = (Array.isArray(m.btraits) ? m.btraits : []).filter((bt) => {
      if (!bt || typeof bt !== 'object') return false;
      const key = G.btraitKey(bt);
      if (seen.has(key) || !m.learned.includes(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, G.BTRAIT_SLOTS).map((bt) => Object.assign({ id: bt.id }, bt.partner ? { partner: bt.partner } : null, bt.lock ? { lock: true } : null, { at: +bt.at || 0 }));
    m.natLock = !!m.natLock;
    return m;
  }
  // soma os feitos da luta (f: o lutador do monstro na luta do servidor; ctx: { won, boss, pack, time })
  function recordDeeds(m, f, ctx) {
    const d = m.deeds || (m.deeds = {});
    const add = (k, v) => { if (v > 0) d[k] = r2((d[k] || 0) + v); };
    add('battles', 1);
    if (f && f.stats) {
      const st = f.stats, hp = Math.max(1, f.maxHp || 1);
      add('kos', st.kos || 0);
      add('healed', (st.healed || 0) / hp);
      add('tanked', (st.dmgTaken || 0) / hp);
      add('shielded', (st.shieldGiven || 0) / hp);
      add('interrupts', st.interrupts || 0);
      add('ccTime', st.ccTime || 0);
      add('dodges', st.dodges || 0);
      add('reactions', st.reactions || 0);
      if (ctx.won && !f.ko && f.hp > 0 && f.hp < f.maxHp * 0.2) add('clutch', 1);
    }
    if (ctx.won && ctx.boss) add('bosses', 1);
    if (ctx.won && ctx.pack) add('packs', 1);
    if ((ctx.time || 0) >= 60) add('long', 1);
  }
  // põe o traço aprendido em uso: no espaço vazio ou no lugar do mais antigo destrancado; os dois trancados: fica só
  // aprendido. Devolve o que saiu (ou null) e se entrou
  function autoEquip(m, entry) {
    const key = G.btraitKey(entry);
    if (m.btraits.some((bt) => G.btraitKey(bt) === key)) return { equipped: true, replaced: null };
    const add = Object.assign({}, entry, { at: Date.now() });
    if (m.btraits.length < G.BTRAIT_SLOTS) { m.btraits.push(add); return { equipped: true, replaced: null }; }
    let i = -1;
    m.btraits.forEach((bt, k) => { if (!bt.lock && (i < 0 || (bt.at || 0) < (m.btraits[i].at || 0))) i = k; });
    if (i < 0) return { equipped: false, replaced: null };
    const old = m.btraits[i];
    m.btraits[i] = add;
    return { equipped: true, replaced: old };
  }
  function learn(p, m, entry, notes, partnerName) {
    const key = G.btraitKey(entry);
    if (m.learned.includes(key)) return;
    m.learned.push(key);
    const r = autoEquip(m, entry);
    notes.push({ mon: m.name, monId: m.id, trait: entry.id, partner: partnerName || null, equipped: r.equipped, replaced: r.replaced ? r.replaced.id : null });
  }
  // depois dos feitos: aprende os traços cuja meta chegou
  function learnFromDeeds(p, m, notes) {
    for (const id of G.BATTLE_TRAIT_IDS) {
      const t = G.BATTLE_TRAITS[id];
      if (t.goal && !m.learned.includes(id) && (m.deeds[t.goal.deed] || 0) >= t.goal.n) learn(p, m, { id }, notes);
    }
  }
  // o vínculo novo (o par lutou junto): os dois aprendem juntos, cada um com o outro de parceiro
  function learnBond(p, a, b, type, notes) {
    learn(p, a, { id: type, partner: b.id }, notes, b.name);
    learn(p, b, { id: type, partner: a.id }, notes, a.name);
  }
  // o vínculo vale na luta se pelo menos um dos dois o usa (v0.43)
  const bondInUse = (p, a, b, type) => [[a, b], [b, a]].some(([x, y]) => has(p.monsters, x) && (p.monsters[x].btraits || []).some((bt) => bt.id === type && bt.partner === y));

  const dexTamedCount = (p) => Object.values(p.dex).reduce((s, e) => s + Object.keys(e.tamed).length, 0);
  const dexFamilies = (p) => Object.values(p.dex).filter((e) => Object.keys(e.tamed).length > 0).length;
  const familyComplete = (p, fam) => has(p.dex, fam) && G.ELEMENT_IDS.every((el) => p.dex[fam].tamed[el] > 0);

  // ---------------- títulos e conquistas ----------------
  function grantTitle(p, t) {
    if (typeof t !== 'string' || !t || p.titles.includes(t)) return false;
    p.titles.push(t);
    return true;
  }
  function goalValue(p, g) {
    switch (g.type) {
      case 'stat': return p.stats[g.stat] || 0;
      case 'dexTamed': return dexTamedCount(p);
      case 'dexFamilies': return dexFamilies(p);
      case 'familyComplete': return familyComplete(p, g.family) ? 1 : 0;
      case 'level': return p.stats.maxLevel || 0;
      case 'monsters': return Object.keys(p.monsters).length;
      case 'trainers': return Object.keys(p.trainersBeaten).length;
      case 'quests': return Object.values(p.quests).filter((q) => q.done).length;
      default: return 0;
    }
  }
  const goalTarget = (g) => (g.type === 'familyComplete' ? 1 : g.count);
  // confere todas as conquistas ainda não ganhas; devolve avisos
  function check(p) {
    const notes = [];
    if (!p || p.phase !== 'playing') return notes;
    for (const [id, a] of Object.entries(C().achievements)) {
      if (p.achievements[id]) continue;
      if (goalValue(p, a.goal) < goalTarget(a.goal)) continue;
      p.achievements[id] = Date.now();
      const got = applyRewards(p, a.rewards, null, 'conquista: ' + a.name);
      if (a.title && grantTitle(p, a.title)) got.push('título "' + a.title + '"');
      notes.push('Conquista: ' + a.name + (got.length ? ' (' + got.join(', ') + ')' : ''));
    }
    return notes;
  }

  // ---------------- correio ----------------
  const cleanAttach = (a) => {
    if (!a) return null;
    const out = {};
    for (const k of ['gold', 'crystals', 'dna', 'energy']) if (a[k] > 0) out[k] = Math.floor(a[k]);
    for (const k of ['potions', 'items']) if (a[k] && Object.keys(a[k]).length) out[k] = Object.assign({}, a[k]);
    if (a.titles && a.titles.length) out.titles = a.titles.slice();
    // (v0.51, presentes da equipe) visuais e monstros já prontos (feitos pelo servidor ao mandar a carta)
    if (a.cosmetics && a.cosmetics.length) out.cosmetics = a.cosmetics.slice();
    if (a.monsters && a.monsters.length) out.monsters = a.monsters.map((m) => JSON.parse(JSON.stringify(m)));
    return Object.keys(out).length ? out : null;
  };
  // carta para uma conta (com ou sem anexos); avisa se ela estiver no mundo
  function sendMail(accountId, m) {
    const id = db.insertMail(accountId, { sender: m.sender || 'Beast Arena', subject: String(m.subject).slice(0, 80), body: String(m.body || '').slice(0, 2000), attach: cleanAttach(m.attach) }, Date.now());
    H.world.pushTo(accountId, { t: 'mail', unread: db.unreadMail(accountId), subject: m.subject });
    return id;
  }

  // ---------------- comandos ----------------
  function register(Cmd) {
    // usar um consumível num monstro (fora da luta)
    Cmd['item.use'] = (ctx, a) => {
      const p = H.need(ctx);
      const id = str(a.item, 'Item', 30);
      const def = has(G.ITEMS, id) ? G.ITEMS[id] : null;
      if (!def || def.kind !== 'consumable') fail(400, 'Esse item não pode ser usado assim.');
      if (count(p, id) < 1) fail(409, 'Você não tem ' + def.name + '.');
      const use = def.use;
      // v0.30 (receitas novas): energia guardada no frasco, elixires por vitórias, petiscos de docilização,
      // reviver a equipe e tinta num monstro; tudo conferido aqui
      if (use.energy) {
        const before = energyOf(p).v;
        if (before >= G.ENERGY.cap) fail(409, 'Sua energia já está no limite (' + G.ENERGY.cap + ').');
        gainEnergy(p, use.energy);
        takeItem(p, id, 1);
        ctx.dirty = true;
        return { energy: energyOf(p).v, notes: ['Energia: ' + before + ' → ' + energyOf(p).v + '.'] };
      }
      if (use.boost) {
        const { kind, mult, wins } = use.boost;
        if (!p.boosts) p.boosts = {};
        const b = p.boosts[kind];
        if (b && b.wins > 0 && b.mult > mult) fail(409, 'Você já tem um bônus de ' + G.BOOST_NAMES[kind] + ' mais forte valendo (' + b.wins + ' vitórias). Use quando ele acabar.');
        if (b && b.wins >= G.BOOST_MAX_WINS) fail(409, 'Esse bônus já está no máximo (' + G.BOOST_MAX_WINS + ' vitórias).');
        p.boosts[kind] = { mult, wins: Math.min(G.BOOST_MAX_WINS, (b && b.wins > 0 ? b.wins : 0) + wins) };
        takeItem(p, id, 1);
        ctx.dirty = true;
        return { boost: p.boosts[kind], notes: [def.name + ': +' + Math.round((mult - 1) * 100) + '% de ' + G.BOOST_NAMES[kind] + ' por ' + p.boosts[kind].wins + ' vitórias.'] };
      }
      if (use.treat) {
        p.treat = { id, bonus: use.treat.bonus, tries: use.treat.tries };
        takeItem(p, id, 1);
        ctx.dirty = true;
        return { treat: p.treat, notes: [def.name + ': +' + Math.round(use.treat.bonus * 100) + '% de docilidade nas próximas ' + use.treat.tries + ' tentativas.'] };
      }
      if (use.reviveTeam) {
        const team = H.teamMons(p).filter((x) => x.ko || x.hpFrac < use.reviveTeam);
        if (!team.length) fail(409, 'A equipe já está de pé e com bastante vida.');
        for (const x of team) { x.ko = false; x.hpFrac = Math.max(x.hpFrac || 0, use.reviveTeam); }
        takeItem(p, id, 1);
        ctx.dirty = true;
        return { team: team.map((x) => x.id) };
      }
      if (use.dye != null) {
        const m = H.own(p, a.monster);
        dyeMonster(m, use.dye);
        takeItem(p, id, 1);
        ctx.dirty = true;
        return { monster: m, notes: [m.name + ' ganhou uma cor nova!'] };
      }
      // comidas do Cozinheiro sem alvo: cura a equipe inteira ou dá bônus nas próximas lutas que não são PvP
      if (def.use.healTeam) {
        const team = H.teamMons(p).filter((x) => !x.ko && x.hpFrac < 1);
        if (!team.length) fail(409, 'A equipe já está com a vida cheia (nocauteados não voltam com isto).');
        for (const x of team) x.hpFrac = Math.min(1, (x.hpFrac || 0) + def.use.healTeam);
        takeItem(p, id, 1);
        ctx.dirty = true;
        return { team: team.map((x) => x.id) };
      }
      if (def.use.food) {
        p.food = { id, stats: Object.assign({}, def.use.food), battles: def.use.battles };
        takeItem(p, id, 1);
        ctx.dirty = true;
        return { food: p.food };
      }
      const m = H.own(p, a.monster);
      if (def.use.revive) {
        if (!m.ko) fail(409, m.name + ' não está nocauteado.');
        m.ko = false;
        m.hpFrac = def.use.revive;
      } else {
        if (m.ko) fail(409, m.name + ' está nocauteado: use uma Semente da Vida ou vá à Curandeira.');
        if (m.hpFrac >= 1) fail(409, m.name + ' já está com a vida cheia.');
        m.hpFrac = Math.min(1, (m.hpFrac || 0) + def.use.heal);
      }
      takeItem(p, id, 1);
      ctx.dirty = true;
      return { monster: m };
    };
    // vender itens (perto de um vendedor)
    Cmd['shop.sell'] = (ctx, a) => {
      const p = H.need(ctx);
      H.needRole(ctx, 'shop', 'um vendedor');
      const id = str(a.item, 'Item', 30);
      const def = itemDef(id);
      if (!def || !(def.sell > 0) || def.kind === 'quest' || def.bound) fail(400, 'Esse item não pode ser vendido.');
      const n = int(a.qty, 'Quantidade', 1, 999);
      takeItem(p, id, n);
      gainGold(p, def.sell * n);
      p.stats.itemsSold += n;
      ctx.dirty = true;
      return { gold: def.sell * n };
    };
    // a bolsa com a descrição de cada item (inclusive os de história, que vêm do conteúdo)
    Cmd['bag.list'] = (ctx) => {
      const p = H.need(ctx);
      const list = Object.entries(p.items).map(([id, n]) => {
        const d = itemDef(id) || { name: id, kind: 'quest', desc: '' };
        // profissões: profissão, nível, raridade, receita (já conhecida?), lugar da joia
        return { id, qty: n, name: d.name, kind: d.kind, desc: d.desc || '', sell: d.sell || 0, color: d.color || null, use: d.use || null,
          job: d.job || undefined, lv: d.lv || undefined, rarity: d.rarity || undefined, recipe: d.recipe || undefined,
          known: d.recipe ? has(p.recipes, d.recipe) : undefined, slot: d.slot || undefined, bound: d.bound || undefined };
      });
      return { items: list };
    };

    Cmd['dex.list'] = (ctx) => {
      const p = H.need(ctx);
      return { dex: p.dex, tamed: dexTamedCount(p), total: G.FAMILY_IDS.length * G.ELEMENT_IDS.length, families: dexFamilies(p) };
    };

    Cmd['achievements.list'] = (ctx) => {
      const p = H.need(ctx);
      const list = Object.entries(C().achievements).map(([id, a]) => ({
        id, name: a.name, desc: a.desc, title: a.title || null, rewards: a.rewards || null, hidden: !!a.hidden,
        done: p.achievements[id] || 0, value: Math.min(goalValue(p, a.goal), goalTarget(a.goal)), target: goalTarget(a.goal),
      })).filter((a) => !a.hidden || a.done);
      return { achievements: list, titles: p.titles };
    };
    // escolhe o título mostrado com o nome (ou nenhum)
    Cmd['char.title'] = (ctx, a) => {
      const p = H.need(ctx);
      const t = a.title == null || a.title === '' ? null : str(a.title, 'Título', 40);
      if (t && !p.titles.includes(t)) fail(409, 'Você ainda não tem esse título.');
      db.setCharacterTitle(ctx.account.id, t);
      const ch = H.character(ctx);
      if (ch) ctx.char = Object.assign({}, ch, { title: t });
      ctx.after = () => H.world.refreshCharacter(ctx.account.id, ctx.char);
      return { character: ctx.char };
    };

    // recompensa diária: o ciclo de dias, a sequência e se já dá para pegar hoje
    Cmd['daily.info'] = (ctx) => {
      const p = H.need(ctx);
      const list = C().world.daily || [];
      const today = dayOf(Date.now());
      const ready = p.daily.last !== today;
      const streak = p.daily.last === today || p.daily.last === dayOf(Date.now() - DAY) ? p.daily.streak : 0;
      const next = list.length ? ((ready ? streak : streak - 1) % list.length) + 1 : 0;
      return { list: list.map(describe), rewards: list, streak, ready: ready && list.length > 0, next };
    };
    // recompensa diária (dia UTC do servidor)
    Cmd['daily.claim'] = (ctx) => {
      const p = H.need(ctx);
      const list = C().world.daily || [];
      if (!list.length) fail(404, 'Não há recompensa diária.');
      const today = dayOf(Date.now());
      if (p.daily.last === today) fail(409, 'Você já pegou a recompensa de hoje.');
      const yesterday = dayOf(Date.now() - DAY);
      p.daily.streak = p.daily.last === yesterday ? p.daily.streak + 1 : 1;
      p.daily.last = today;
      const r = list[(p.daily.streak - 1) % list.length];
      const got = applyRewards(p, r, null, 'recompensa diária');
      if (G.subActive(p, Date.now())) { gainCrystals(p, G.SUBSCRIPTION.dailyCrystals, 'assinatura: cristais do dia', 'bought'); got.push('+' + G.SUBSCRIPTION.dailyCrystals + ' cristais (assinatura)'); }
      const pass = passXp(p, 'daily');
      ctx.dirty = true;
      return { day: ((p.daily.streak - 1) % list.length) + 1, streak: p.daily.streak, got,
        notes: ['Recompensa do dia ' + (((p.daily.streak - 1) % list.length) + 1) + ': ' + got.join(', ')].concat(pass ? ['+' + pass + ' pontos do Passe de Temporada.'] : []) };
    };

    // missões diárias: o que falta hoje e o que já dá para pegar (a energia delas soma mais um dia de energia)
    Cmd['daily.missions'] = (ctx) => {
      const p = H.need(ctx);
      return { missions: dailyMissionList(p), energy: energyOf(p), buy: G.energyBuyInfo(p, Date.now()) };
    };
    Cmd['daily.mission'] = (ctx, a) => {
      const p = H.need(ctx);
      const m = typeof a.id === 'string' && G.DAILY_MISSION_IDS.includes(a.id) ? G.DAILY_MISSIONS.find((x) => x.id === a.id) : fail(400, 'Missão inválida.');
      const d = dailyMissionsOf(p);
      if (d.got[m.id]) fail(409, 'Você já pegou o prêmio dessa missão hoje.');
      if ((d.n[m.id] || 0) < m.count) fail(409, 'Missão ainda não cumprida: ' + m.desc);
      d.got[m.id] = 1;
      const got = applyRewards(p, m.reward, null, 'missão diária');
      ctx.dirty = true;
      return { missions: dailyMissionList(p), got, notes: [m.name + ': ' + got.join(', ')] };
    };

    // ---------- tutorial: dicas vistas ----------
    Cmd['tips.seen'] = (ctx, a) => {
      const p = H.need(ctx);
      if (a.all === true) for (const id of G.TIP_IDS) p.tips[id] = 1;
      else p.tips[H.oneOf(a.id, G.TIP_IDS, 'Dica')] = 1;
      ctx.dirty = true;
      return {};
    };
    Cmd['tips.reset'] = (ctx) => {
      const p = H.need(ctx);
      p.tips = {};
      ctx.dirty = true;
      return {};
    };

    // ---------- correio ----------
    Cmd['mail.list'] = (ctx) => ({ mail: db.listMail(ctx.account.id, MAIL_KEEP), unread: db.unreadMail(ctx.account.id) });
    const ownMail = (ctx, id) => {
      const m = Number.isInteger(id) ? db.mailById(id) : null;
      if (!m || m.account_id !== ctx.account.id) fail(404, 'Carta não encontrada.');
      return m;
    };
    Cmd['mail.read'] = (ctx, a) => {
      const m = ownMail(ctx, a.id);
      if (!m.read) db.markMailRead(m.id);
      return { unread: db.unreadMail(ctx.account.id) };
    };
    Cmd['mail.claim'] = (ctx, a) => {
      const p = H.need(ctx);
      const m = ownMail(ctx, a.id);
      if (!m.attach) fail(409, 'Essa carta não tem anexos.');
      if (m.claimed) fail(409, 'Você já pegou os anexos dessa carta.');
      const got = applyRewards(p, m.attach, null, 'correio: ' + m.subject);
      // (v0.51) monstros de presente da equipe (m.gift: presos à conta), cada um com um id novo
      for (const mon of m.attach.monsters || []) {
        const x = JSON.parse(JSON.stringify(mon));
        x.id = H.newId('m');
        const where = H.addMonster(p, x);
        seen(p, x);
        got.push(x.name + ' (nível ' + x.level + ', ' + (where === 'team' ? 'na equipe' : 'na reserva') + ')');
      }
      if ((m.attach.cosmetics || []).length) ctx.after = () => H.pushCosmetics && H.pushCosmetics(ctx.account.id, p);
      db.markMailClaimed(m.id);
      ctx.dirty = true;
      return { got, unread: db.unreadMail(ctx.account.id) };
    };
    Cmd['mail.delete'] = (ctx, a) => {
      const m = ownMail(ctx, a.id);
      if (m.attach && !m.claimed) fail(409, 'Pegue os anexos antes de apagar a carta.');
      db.deleteMail(m.id);
      return { unread: db.unreadMail(ctx.account.id) };
    };
  }

  return {
    init, leveled, register, itemDef, itemName, count, addItem, takeItem, gainGold, gainCrystals, spendCrystals, revokeCrystals, gainDna, spendDna,
    energySync, energyOf, needEnergy, spendEnergy, gainEnergy, passXp, dailyTask, dailyMissionsOf,
    boostMult, boostWin, paidXp, xpBonus, applyRewards, drops, dyeMonster, mergeGiven, logPaid, takePaid, revokeRewards,
    seen, tamed, check, grantTitle, sendMail, dayOf, familyComplete, dexTamedCount,
    fitTraits, recordDeeds, learnFromDeeds, learnBond, bondInUse, autoEquip,
    describe,
    READ_ONLY: ['bag.list', 'dex.list', 'achievements.list', 'mail.list', 'daily.info', 'daily.missions'],
  };
}

module.exports = { createProgress, dayOf };
