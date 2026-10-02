'use strict';
// =============================================================
// Passe de Temporada — tudo decidido aqui.
//  - a temporada vem do calendário (conteudo/passe.json: início e duração);
//    na virada, o progresso do passe recomeça
//  - pontos de passe por jogar: vitórias (natureza e treinadores), chefes,
//    Coliseu, missões concluídas e a recompensa diária (progress.passXp)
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
  // pontos por jogar (kind: wild, trainer, boss, pvp, quest, daily)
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
  function view(p) {
    const s = sync(p);
    const c = conf();
    if (!s) return null;
    return {
      name: c.name, season: s.n, start: s.start, end: s.end, xp: p.seasonPass.xp, xpPerTier: c.xpPerTier, tier: tierOf(p.seasonPass.xp),
      premium: p.seasonPass.premium, claimed: p.seasonPass.claimed, xpTable: c.xp,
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
      const got = H.progress.applyRewards(p, reward, null, 'passe de temporada: nível ' + (i + 1));
      ctx.dirty = true;
      return { got, notes: ['Passe, nível ' + (i + 1) + ': ' + got.join(', ')], pass: view(p) };
    };
  }

  return { register, current, sync, addXp, unlockPremium, view, READ_ONLY: [] };
}

module.exports = { createSeason };
