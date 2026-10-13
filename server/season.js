'use strict';
// =============================================================
// Passe de Temporada — tudo decidido aqui.
//  - a temporada vem do calendário (conteudo/passe.json: início e duração);
//    na virada, o progresso do passe recomeça
//  - pontos de passe por jogar: vitórias (natureza e treinadores), chefes,
//    Coliseu, Ranqueado, missões concluídas e a recompensa diária (progress.passXp)
//  - cada nível tem um prêmio grátis e um premium; o premium é liberado
//    pela compra do produto "seasonPass" na Google Play (server/payments.js)
//  - os prêmios usam o formato de recompensa de sempre (progress.applyRewards)
//    e podem trazer cosméticos exclusivos
// =============================================================

const DAY = 86400e3;

function createSeason(H) {
  const { G, fail } = H;
  const conf = () => H.C().pass || null;

  // temporada de agora: { n, start, end } (n começa em 1)
  function current(t = Date.now()) {
    const c = conf();
    if (!c) return null;
    const len = c.days * DAY;
    const n = Math.max(0, Math.floor((t - c.startAt) / len));
    return { n: n + 1, start: c.startAt + n * len, end: c.startAt + (n + 1) * len };
  }
  // o passe do jogador na temporada de agora (recomeça na virada)
  function sync(p, t = Date.now()) {
    const s = current(t);
    if (!s) return null;
    if (!p.seasonPass || p.seasonPass.season !== s.n) p.seasonPass = { season: s.n, xp: 0, premium: false, claimed: { free: [], premium: [] } };
    return s;
  }
  const tierOf = (xp) => Math.floor(xp / conf().xpPerTier);   // quantos níveis completos
  // pontos por jogar (kind: wild, trainer, boss, pvp, ranked, quest, daily)
  function addXp(p, kind, n = 1) {
    const c = conf();
    if (!c || !c.xp[kind] || !sync(p)) return 0;
    const max = c.tiers.length * c.xpPerTier;
    const before = p.seasonPass.xp;
    p.seasonPass.xp = Math.min(max, before + c.xp[kind] * n);
    return p.seasonPass.xp - before;
  }
  // premium liberado (compra na Google Play, conferida em server/payments.js)
  function unlockPremium(p) {
    const s = sync(p);
    if (!s) return false;
    if (p.seasonPass.premium) return false;
    p.seasonPass.premium = true;
    return true;
  }
  // onde o jogador está no passe (para a tela mostrar o que cada vitória rendeu): pontos, nível e pontos por nível
  function progressOf(p) {
    const s = sync(p);
    const c = conf();
    if (!s) return null;
    return { xp: p.seasonPass.xp, per: c.xpPerTier, tier: Math.min(tierOf(p.seasonPass.xp), c.tiers.length), tiers: c.tiers.length };
  }
  // prêmios que já dá para pegar: [[nível, trilha], ...] (o premium só com o passe premium)
  function claimable(p) {
    const c = conf();
    const out = [];
    const reached = Math.min(tierOf(p.seasonPass.xp), c.tiers.length);
    for (let i = 0; i < reached; i++) {
      for (const track of ['free', 'premium']) {
        if (!c.tiers[i][track] || p.seasonPass.claimed[track].includes(i)) continue;
        if (track === 'premium' && !p.seasonPass.premium) continue;
        out.push([i, track]);
      }
    }
    return out;
  }
  function view(p) {
    const s = sync(p);
    const c = conf();
    if (!s) return null;
    return {
      name: c.name, season: s.n, start: s.start, end: s.end, xp: p.seasonPass.xp, xpPerTier: c.xpPerTier, tier: tierOf(p.seasonPass.xp),
      premium: p.seasonPass.premium, claimed: p.seasonPass.claimed, xpTable: c.xp, claimable: claimable(p).length,
      tiers: c.tiers.map((t) => ({ free: t.free || null, premium: t.premium || null })),
      product: c.product || null,
    };
  }

  function register(Cmd) {
    Cmd['pass.info'] = (ctx) => {
      const p = H.need(ctx);
      const v = view(p);
      if (!v) fail(404, 'Não há Passe de Temporada agora.');
      ctx.dirty = true;       // a virada de temporada zera o passe
      return { pass: v };
    };
    Cmd['pass.claim'] = (ctx, a) => {
      const p = H.need(ctx);
      const s = sync(p);
      if (!s) fail(404, 'Não há Passe de Temporada agora.');
      const c = conf();
      const i = H.int(a.tier, 'Nível', 0, c.tiers.length - 1);
      const track = a.track === 'premium' ? 'premium' : a.track === 'free' ? 'free' : fail(400, 'Trilha inválida.');
      const reward = c.tiers[i][track];
      if (!reward) fail(404, 'Esse nível não tem prêmio nessa trilha.');
      if (tierOf(p.seasonPass.xp) <= i) fail(409, 'Chegue ao nível ' + (i + 1) + ' do passe primeiro.');
      if (track === 'premium' && !p.seasonPass.premium) fail(409, 'Prêmio do passe premium.');
      if (p.seasonPass.claimed[track].includes(i)) fail(409, 'Você já pegou esse prêmio.');
      p.seasonPass.claimed[track].push(i);
      const given = {};
      const got = H.progress.applyRewards(p, reward, null, 'passe de temporada: nível ' + (i + 1), given);
      // (v0.51) o que a trilha premium deu fica anotado: o estorno da compra do passe tira também isso
      if (track === 'premium') H.progress.logPaid(p, 'pass:' + p.seasonPass.season, given);
      ctx.dirty = true;
      ctx.after = () => H.pushCosmetics && H.pushCosmetics(ctx.account.id, p);   // cosmético ganho já aparece no mundo
      return { got, notes: ['Passe, nível ' + (i + 1) + ': ' + got.join(', ')], pass: view(p) };
    };
    // pega de uma vez todos os prêmios já alcançados (v0.30); cada um entra no extrato com o seu nível
    Cmd['pass.claimAll'] = (ctx) => {
      const p = H.need(ctx);
      if (!sync(p)) fail(404, 'Não há Passe de Temporada agora.');
      const c = conf();
      const list = claimable(p);
      if (!list.length) fail(409, 'Nenhum prêmio para pegar agora: suba de nível no passe.');
      const total = {};
      const add = (r) => {
        for (const k of ['gold', 'crystals', 'dna', 'energy']) if (r[k]) total[k] = (total[k] || 0) + r[k];
        for (const k of ['potions', 'items']) for (const [id, n] of Object.entries(r[k] || {})) { total[k] = total[k] || {}; total[k][id] = (total[k][id] || 0) + n; }
        for (const k of ['titles', 'cosmetics']) for (const x of r[k] || []) { total[k] = total[k] || []; if (!total[k].includes(x)) total[k].push(x); }
      };
      const got = [];
      for (const [i, track] of list) {
        const reward = c.tiers[i][track];
        p.seasonPass.claimed[track].push(i);
        const given = {};
        got.push(...H.progress.applyRewards(p, reward, null, 'passe de temporada: nível ' + (i + 1), given));
        if (track === 'premium') H.progress.logPaid(p, 'pass:' + p.seasonPass.season, given);
        add(reward);
      }
      ctx.dirty = true;
      ctx.after = () => H.pushCosmetics && H.pushCosmetics(ctx.account.id, p);
      return { n: list.length, total, got, notes: [list.length + (list.length > 1 ? ' prêmios do passe pegos.' : ' prêmio do passe pego.')], pass: view(p) };
    };
  }

  return { register, current, sync, addXp, unlockPremium, view, progressOf, claimable, READ_ONLY: [] };
}

module.exports = { createSeason };
