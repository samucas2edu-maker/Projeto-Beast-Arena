'use strict';
// =============================================================
// Ranqueado (v0.50, pedido do dono do jogo: "totalmente diferente do Coliseu"). Partidas ao vivo entre dois
// jogadores, tudo decidido aqui; o aparelho só escolhe e assiste.
//  - fila: o servidor junta dois jogadores de ranque parecido (pela pontuação escondida, a MMR); a janela de
//    diferença abre com a espera. Sem ninguém por perto depois de BOT_WAIT segundos, o jogador pode aceitar um
//    Gladiador da Arena (equipe gerada aqui; vale metade dos pontos e não leva além do Ouro)
//  - escolha de 6 (às cegas): cada um escolhe 6 monstros da coleção. Todos lutam no nível 100 (os atributos do
//    nível 100 com a mesma perfeição, as mesmas habilidades, estrelas, reforços de DNA e traços); o monstro de teste
//    da administração (m.admin) fica de fora. Nada muda nos monstros de verdade (sem XP, sem vida, sem feitos)
//  - revelação e escolha de 3: os 6 dos dois aparecem para os dois (a build: raça, elemento, habilidades, traços,
//    estrelas e reforços; a perfeição e os atributos de nascença ficam escondidos até a luta) e cada um escolhe,
//    às cegas, os 3 que começam
//  - rodadas: a luta é simulada aqui. Quem perde a rodada perde os monstros que lutaram e coloca os que sobraram
//    no banco; quem vence segue com os que ficaram de pé, com a vida que sobrou, e, se perdeu algum, pode pôr um do
//    banco no lugar de cada um que caiu nesta rodada (ou seguir sem trocar). Acaba quando um dos dois perde uma
//    rodada sem ninguém no banco
//  - pontos do jeito dos jogos ranqueados: 5 partidas de colocação; depois, Pontos de Liga (PdL) por partida pela
//    força do adversário (MMR, Elo) e pela distância entre o ranque e a MMR; 100 PdL por divisão (III, II e I) do
//    Bronze ao Guardião; o Mestre acumula; a Besta é o Mestre com BESTA_PDL ou mais. Depois de subir de ranque,
//    PROTECT partidas sem cair dele
//  - temporadas: no fim, o prêmio do maior ranque da temporada pelo correio; a MMR volta metade do caminho até 1000
//    e todos jogam a colocação de novo
// Desistir ou ficar fora do jogo mais de `grace` segundos durante a partida conta como derrota. Uma partida que o
// servidor perde (reinício) não vale pontos para ninguém.
// =============================================================

const DAY = 86400e3;
const SEASON_DAYS = 28;
const START_MMR = 1000;
const K = 32;                   // quanto uma partida mexe na MMR
const K_PLACE = 48;             // nas partidas de colocação, mais
const K_BOT = 16;               // contra Gladiadores, metade
const PLACEMENTS = 5;           // partidas de colocação por temporada
const DIV_PDL = 100;            // PdL por divisão
const DIVS = ['III', 'II', 'I'];
const DIV_TIERS = 6;            // Bronze, Prata, Ouro, Platina, Diamante e Guardião têm divisões
const MESTRE_AT = DIV_TIERS * DIVS.length * DIV_PDL;   // 1800: o Mestre com 0 PdL
const BESTA_PDL = 500;          // a Besta: o Mestre com 500 PdL ou mais
const PLACE_MAX = 4 * DIVS.length * DIV_PDL;           // a colocação leva no máximo ao Diamante III
const PLACE_BELOW = 150;        // a colocação fica um pouco abaixo da MMR (o resto se conquista)
const PROTECT = 3;              // partidas sem cair do ranque depois de subir
const BOT_CAP = 3 * DIVS.length * DIV_PDL - 1;          // vitórias contra Gladiadores não passam do Ouro I (899)
const SAME_PAIR = 3;            // partidas por dia entre os mesmos dois jogadores
const WIN_GOLD = 150;           // ouro por vitória (até DAILY_WINS por dia)
const DAILY_WINS = 10;
const TEAM = 6;                 // monstros escolhidos
const ACTIVE = 3;               // monstros na luta
const LEVEL = 100;              // todos lutam no nível 100
// prêmio do fim da temporada, pelo maior ranque alcançado nela (pelo correio)
const TIERS = [
  { id: 'bronze', name: 'Bronze', reward: { gold: 300, crystals: 5, dna: 40 } },
  { id: 'prata', name: 'Prata', reward: { gold: 600, crystals: 15, dna: 80 } },
  { id: 'ouro', name: 'Ouro', reward: { gold: 1000, crystals: 30, dna: 130 } },
  { id: 'platina', name: 'Platina', reward: { gold: 1600, crystals: 50, dna: 200 } },
  { id: 'diamante', name: 'Diamante', reward: { gold: 2400, crystals: 80, dna: 280 } },
  { id: 'guardiao', name: 'Guardião', reward: { gold: 3500, crystals: 120, dna: 380 }, title: 'Guardião do Ranqueado' },
  { id: 'mestre', name: 'Mestre', reward: { gold: 5000, crystals: 170, dna: 500 }, title: 'Mestre do Ranqueado' },
  { id: 'besta', name: 'Besta', reward: { gold: 7000, crystals: 250, dna: 650 }, title: 'Besta do Ranqueado' },
];
// tempos (segundos): escolhas, troca, o que sobra depois da luta na tela, espera pela volta e pelo Gladiador.
// watch: tempo fixo de cada luta na tela (os testes usam 0); sem ele, o tempo da luta + pad (até maxWatch)
const TIMES = { pick6: 90, pick3: 45, swap: 25, pad: 6, watch: null, maxWatch: 215, grace: 60, botWait: 30, tick: 500 };
const BOT_NAMES = ['Gladiador Magnus', 'Gladiadora Ayla', 'Gladiador Darius', 'Gladiadora Keiko', 'Gladiador Nasser', 'Gladiadora Svetlana', 'Gladiador Bastian', 'Gladiadora Zahra'];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const expected = (a, b) => 1 / (1 + Math.pow(10, (b - a) / 400));
// a escada (ladder) e a MMR andam juntas: Bronze III ~ 800, Ouro III ~ 1000, Diamante III ~ 1200, Mestre ~ 1400
const mmrOfLadder = (L) => 800 + L / 3;
const ladderOfMmr = (mmr) => (mmr - 800) * 3;
// (v0.51) contra o Gladiador a MMR também para no Ouro I, como os PdL: antes ela subia sem teto e a colocação da
// temporada seguinte (que sai da MMR) chegava ao Diamante III sem enfrentar ninguém
const BOT_MMR_CAP = mmrOfLadder(BOT_CAP);
// o ranque de uma posição da escada: { idx (0 Bronze ... 7 Besta), tier, name, div, pdl, label }
function rankOf(ladder) {
  const L = Math.max(0, Math.round(ladder || 0));
  if (L >= MESTRE_AT) {
    const pdl = L - MESTRE_AT, idx = pdl >= BESTA_PDL ? 7 : 6;
    return { idx, tier: TIERS[idx].id, name: TIERS[idx].name, div: null, pdl, label: TIERS[idx].name };
  }
  const step = Math.floor(L / DIV_PDL), idx = Math.floor(step / DIVS.length), d = step % DIVS.length;
  return { idx, tier: TIERS[idx].id, name: TIERS[idx].name, div: DIVS[d], pdl: L % DIV_PDL, label: TIERS[idx].name + ' ' + DIVS[d] };
}
// onde começa o ranque (a proteção segura aqui)
const tierStart = (idx) => (idx >= DIV_TIERS ? MESTRE_AT : idx * DIVS.length * DIV_PDL);
// colocação: a escada pela MMR, um pouco abaixo, até o Diamante III
const placement = (mmr) => clamp(Math.round(ladderOfMmr(mmr) - PLACE_BELOW), 0, PLACE_MAX);

function createRanked(H, opts) {
  const { db, G, fail } = H;
  const world = H.world;
  const T = Object.assign({}, TIMES, opts || {});
  const now = () => Date.now();
  const C = () => H.C();

  const queue = new Map();      // conta -> { since, mmr }
  const matches = new Map();    // id da partida -> partida
  const matchOf = new Map();    // conta -> partida
  let seq = 1, timer = null;

  // ---------------- temporada e pontos ----------------
  function season() {
    let s = db.getKv('ranked.season');
    if (!s) { s = { n: 1, start: now(), end: now() + SEASON_DAYS * DAY }; db.setKv('ranked.season', s); }
    return s;
  }
  // a linha do jogador nesta temporada (na virada, a MMR volta metade do caminho até 1000 e a colocação recomeça)
  function rowOf(id, create) {
    const s = season();
    let r = db.rankedOf(id);
    if (r && r.season !== s.n) r = { account_id: id, season: s.n, mmr: START_MMR + (r.mmr - START_MMR) / 2, ladder: 0, peak: 0, placed: 0, wins: 0, losses: 0, protect: 0 };
    if (!r && create) r = { account_id: id, season: s.n, mmr: START_MMR, ladder: 0, peak: 0, placed: 0, wins: 0, losses: 0, protect: 0 };
    return r;
  }
  // o ranque como a tela mostra (a MMR nunca vai ao aparelho)
  function rankView(r) {
    if (!r || r.placed < PLACEMENTS) return { placed: false, games: r ? r.placed : 0, of: PLACEMENTS, label: 'Em colocação', idx: null, tier: null };
    const k = rankOf(r.ladder);
    const v = Object.assign({ placed: true, ladder: Math.round(r.ladder), protect: r.protect || 0 }, k);
    if (k.idx < DIV_TIERS) { v.next = rankOf(Math.floor(r.ladder / DIV_PDL) * DIV_PDL + DIV_PDL).label; v.need = DIV_PDL - k.pdl; v.of = DIV_PDL; }
    else if (k.idx === DIV_TIERS) { v.next = TIERS[7].name; v.need = BESTA_PDL - k.pdl; v.of = BESTA_PDL; }
    return v;
  }
  // PdL de uma partida (depois da colocação): pela força do adversário e pela distância entre o ranque e a MMR
  function pdlChange(r, oppMmr, won) {
    const E = expected(r.mmr, oppMmr);
    const corr = clamp(Math.round((r.mmr - mmrOfLadder(r.ladder)) / 15), -8, 8);
    return won ? clamp(Math.round(10 + 20 * (1 - E)) + corr, 5, 40) : clamp(-(Math.round(10 + 20 * E) - corr), -40, -5);
  }
  // aplica o resultado na linha do jogador: { delta, event, before, after }
  function applyResult(r, oppMmr, won, bot) {
    const before = rankView(r), oldLadder = r.ladder;
    const E = expected(r.mmr, oppMmr);
    const placing = r.placed < PLACEMENTS;
    const mmrDelta = (bot ? K_BOT : placing ? K_PLACE : K) * ((won ? 1 : 0) - E);
    // contra o Gladiador, a MMR só sobe até a do Ouro I (BOT_MMR_CAP); perder baixa como sempre
    const addMmr = () => { r.mmr = bot && mmrDelta > 0 ? Math.max(r.mmr, Math.min(r.mmr + mmrDelta, BOT_MMR_CAP)) : r.mmr + mmrDelta; };
    let delta = 0, event = null;
    if (placing) {
      addMmr();
      r.placed++;
      if (r.placed >= PLACEMENTS) { r.ladder = placement(r.mmr); r.peak = Math.max(r.peak, r.ladder); event = 'placed'; }
    } else {
      let d = pdlChange(r, oppMmr, won);
      if (bot) d = Math.round(d / 2);
      if (bot && d > 0) d = Math.max(0, Math.min(d, BOT_CAP - r.ladder));
      addMmr();
      const old = rankOf(r.ladder);
      let L = Math.max(0, r.ladder + d);
      // proteção: nas partidas depois de subir de ranque, não cai dele (a Besta não tem: cai para o Mestre)
      if (r.protect > 0) {
        if (d < 0 && old.idx <= DIV_TIERS && L < tierStart(old.idx)) L = tierStart(old.idx);
        r.protect--;
      }
      const nw = rankOf(L);
      if (nw.idx > old.idx && nw.idx <= DIV_TIERS) r.protect = PROTECT;
      delta = L - r.ladder;
      r.ladder = L;
      r.peak = Math.max(r.peak, L);
      const step = (x) => (x >= MESTRE_AT ? DIV_TIERS * DIVS.length : Math.floor(x / DIV_PDL));
      event = nw.idx > old.idx ? 'up' : nw.idx < old.idx ? 'down' : step(L) > step(oldLadder) ? 'divUp' : step(L) < step(oldLadder) ? 'divDown' : null;
    }
    if (won) r.wins++; else r.losses++;
    return { delta, event, before, after: rankView(r) };
  }

  // ---------------- monstros da partida ----------------
  const eligible = (p) => Object.values(p.monsters || {}).filter((m) => m && !m.admin);
  // o monstro como ele luta no Ranqueado: nível 100, vida cheia (o resto é dele: perfeição, build, estrelas, DNA, traços)
  function rankedMon(m) {
    const out = H.clone(m);
    for (const k of ['deeds', 'learned', 'battles', 'wins', 'caught', 'origin', 'natLock', 'food']) delete out[k];
    return Object.assign(out, { level: LEVEL, xp: 0, hpFrac: 1, ko: false });
  }
  // o que o adversário vê (a build, sem os atributos de nascença: a perfeição só aparece na luta)
  const publicMon = (m) => Object.assign({ id: m.id, name: m.name, family: m.family, element: m.element, parts: m.parts, colors: m.colors, size: m.size, weight: m.weight,
    level: m.level, abilities: m.abilities, traits: m.traits, btraits: m.btraits || [], genes: m.genes || null, partLv: m.partLv || null },
  m.model ? { model: m.model } : null, m.tint ? { tint: m.tint } : null);
  // os 6 que o servidor escolhe para quem não escolheu a tempo: a equipe ativa e depois os de nível mais alto
  function autoIds(p) {
    const list = eligible(p);
    const rank = (m) => { const i = p.team.indexOf(m.id); return i >= 0 ? i : 100; };
    list.sort((a, b) => rank(a) - rank(b) || b.level - a.level || String(a.id).localeCompare(String(b.id)));
    return list.slice(0, TEAM).map((m) => m.id);
  }
  function setSix(P, p, ids) {
    P.six = p ? ids.map((id) => rankedMon(p.monsters[id])) : [];
    P.bonds = p ? H.battleBonds(p, ids) : {};
    P.auras = (p && H.auraMap([[p, ids]])) || {};
    P.locked6 = true;
  }
  const monOf = (P, id) => P.six.find((x) => x.id === id);

  // ---------------- participantes ----------------
  function playerPart(id, r) {
    const c = db.characterByAccount(id) || { name: '?', look: null, title: null };
    return { kind: 'player', id, name: c.name, look: c.look, title: c.title || null, mmr: r.mmr, rank: rankView(r),
      six: null, locked6: false, pick3: null, locked3: false, active: [], bench: [], dead: [], hp: {}, bonds: {}, auras: {}, swapNeed: 0, swapDone: true, away: 0 };
  }
  // Gladiador da Arena: 6 monstros gerados da semente, no nível 100, com a MMR perto da de quem joga
  function botPart(P, seed) {
    const rng = G.makeRng(seed);
    const fams = rng.shuffle(G.FAMILY_IDS.slice()).slice(0, TEAM);
    const six = fams.map((family) => rankedMon(H.clone(G.generateMonster({ family, level: LEVEL, rng }))));
    return { kind: 'bot', id: 0, name: rng.pick(BOT_NAMES), look: G.lookFromSeed(seed), title: 'Gladiador da Arena', mmr: P.mmr + rng.int(-60, 60),
      rank: { bot: true, placed: false, label: 'Gladiador da Arena', idx: null, tier: null }, rng,
      six, locked6: true, pick3: null, locked3: false, active: [], bench: [], dead: [], hp: {}, bonds: {}, auras: {}, swapNeed: 0, swapDone: true, away: 0 };
  }
  // o Gladiador escolhe os 3 que começam e, quando vence perdendo alguém, sempre põe outro do banco
  function botPick3(P) { P.pick3 = P.rng.shuffle(P.six.map((x) => x.id)).slice(0, ACTIVE); P.locked3 = true; }
  function botSwap(P) { const add = P.bench.slice(0, P.swapNeed); P.active.push(...add); P.bench = P.bench.filter((id) => !add.includes(id)); P.swapDone = true; }

  // ---------------- o que vai para cada aparelho ----------------
  function partView(m, i, mine) {
    const P = m.p[i];
    const v = { name: P.name, look: P.look, title: P.title, bot: P.kind === 'bot', rank: P.rank, locked6: P.locked6, locked3: P.locked3, away: !!P.away };
    if (P.six && (mine || m.phase !== 'pick6')) v.six = mine ? P.six : P.six.map(publicMon);
    if (mine && P.pick3) v.pick3 = P.pick3;
    if (m.round > 0) Object.assign(v, { active: P.active, bench: P.bench, dead: P.dead, hp: P.hp });
    return v;
  }
  function viewFor(m, i) {
    return {
      id: m.id, phase: m.phase, endsAt: m.endsAt, now: now(), round: m.round, bot: m.p.some((P) => P.kind === 'bot'),
      me: partView(m, i, true), opp: partView(m, 1 - i, false),
      rounds: m.rounds.map((r) => ({ n: r.n, won: r.winner === i, mine: r.ids[i], theirs: r.ids[1 - i], lostMine: r.lost[i], lostTheirs: r.lost[1 - i], battle: r.battleId, time: r.endReason === 'time' })),
      swap: m.phase === 'swap' && m.swapSide === i && !m.p[i].swapDone ? { need: m.p[i].swapNeed } : null,
      waitSwap: m.phase === 'swap' && m.swapSide !== i,
      times: { pick6: T.pick6, pick3: T.pick3, swap: T.swap },
    };
  }
  function push(m, ev, extra) {
    m.p.forEach((P, i) => { if (P.kind === 'player') world.pushTo(P.id, Object.assign({ t: 'ranked', ev, m: viewFor(m, i) }, extra ? extra(i) : null)); });
  }
  function queueView(id) {
    const q = queue.get(id);
    return q ? { since: q.since, now: now(), botAt: q.since + T.botWait * 1000 } : null;
  }

  // ---------------- a partida ----------------
  function setPhase(m, phase, secs) { m.phase = phase; m.endsAt = now() + Math.max(0, secs) * 1000; }
  function createMatch(ids, bot) {
    const m = { id: 'rk' + (seq++) + '-' + H.newSeed().toString(36), season: season().n, created: now(), phase: 'pick6', endsAt: 0, round: 0, rounds: [], p: [], seed: H.newSeed(), swapSide: -1 };
    for (const id of ids) {
      queue.delete(id);
      m.p.push(playerPart(id, rowOf(id, true)));
      matchOf.set(id, m);
      world.battleStarted(id);   // "em luta" no mapa: ninguém chama para duelo nem troca
    }
    if (bot) m.p.push(botPart(m.p[0], m.seed));
    matches.set(m.id, m);
    setPhase(m, 'pick6', T.pick6);
    push(m, 'found');
    return m;
  }
  function bondsOf(P) {
    const out = {};
    for (const [k, v] of Object.entries(P.bonds || {})) { const [a, b] = k.split('|'); if (P.active.includes(a) && P.active.includes(b)) out[k] = v; }
    return out;
  }
  function startRound(m) {
    m.round++;
    // quem fica de cada lado da arena muda a cada rodada, na sorte
    const order = H.rand() < 0.5 ? [0, 1] : [1, 0];
    const A = m.p[order[0]], B = m.p[order[1]];
    const team = (P) => P.active.map((id) => Object.assign(H.clone(monOf(P, id)), { hpFrac: P.hp[id] != null ? P.hp[id] : 1, ko: false }));
    const pvpCfg = C().world.pvp || {};
    const arena = H.arenaLayout(pvpCfg.arena || null);
    const auras = {};
    for (const P of [A, B]) for (const id of P.active) if (P.auras[id]) auras[id] = P.auras[id];
    const setup = H.clone({
      teamA: team(A), teamB: team(B), biome: arena ? arena.biome : (pvpCfg.biome || 'plains'), mode: 'ranked', seed: H.newSeed(),
      bonds: Object.assign({}, bondsOf(A), bondsOf(B)), trainerName: B.name, arena, arenaSeed: arena ? arena.bgSeed : undefined,
      auras: Object.keys(auras).length ? auras : undefined,
    });
    const b = H.simulate(setup);
    const res = H.outcome(b);
    const wi = order[b.winner], W = m.p[wi], L = m.p[1 - wi];
    const ids = [m.p[0].active.slice(), m.p[1].active.slice()];
    const lost = [[], []];
    // quem venceu segue com quem ficou de pé (com a vida que sobrou); quem perdeu perde todos os que lutaram
    for (const id of W.active) {
      const f = res.fighters.find((x) => x.uid === id && order[x.side] === wi);
      if (!f || f.ko) lost[wi].push(id);
      else W.hp[id] = clamp(f.hpFrac, 0.01, 1);
    }
    lost[1 - wi] = L.active.slice();
    for (const [P, list] of [[W, lost[wi]], [L, lost[1 - wi]]]) {
      for (const id of list) { P.dead.push(id); P.hp[id] = 0; }
      P.active = P.active.filter((id) => !list.includes(id));
    }
    const humans = m.p.filter((P) => P.kind === 'player');
    const sideOf = {};
    order.forEach((pi, side) => { if (m.p[pi].kind === 'player') sideOf[m.p[pi].id] = side; });
    const rec = {
      id: H.newId('b'), accountId: humans[0].id, kind: 'ranked', status: 'done', setup, defender: humans[1] ? humans[1].id : null, sideOf,
      names: { a: A.name, b: B.name }, result: { winner: res.winner, checksum: res.checksum }, match: m.id, round: m.round, created: now(),
    };
    db.insertBattle(rec, rec.created);
    m.rounds.push({ n: m.round, winner: wi, ids, lost, battleId: rec.id, endReason: b.endReason });
    const watch = T.watch != null ? T.watch : Math.min(T.maxWatch, (b.fightTime || 0) + T.pad);
    setPhase(m, 'fight', watch);
    for (const P of humans) world.battleStarted(P.id);
    m.last = { battle: { id: rec.id, setup }, result: res, order, n: m.round };
    push(m, 'round', lastRound(m));
  }
  // a luta da rodada para cada um (o lado dele na arena)
  const lastRound = (m) => (i) => ({ battle: m.last.battle, result: m.last.result, side: m.last.order.indexOf(i), n: m.last.n });
  // depois da luta na tela: acabou, troca de quem venceu perdendo alguém, ou a próxima rodada
  function afterRound(m) {
    const r = m.rounds[m.rounds.length - 1];
    const W = m.p[r.winner], L = m.p[1 - r.winner];
    if (!L.bench.length) return finish(m, r.winner, 'ko');
    L.active = L.bench.splice(0, ACTIVE);   // quem perdeu a rodada coloca os que sobraram
    const lost = r.lost[r.winner].length;
    if (lost > 0 && W.bench.length > 0) {
      W.swapNeed = Math.min(lost, W.bench.length);
      W.swapDone = false;
      m.swapSide = r.winner;
      if (W.kind === 'bot') { botSwap(W); return startRound(m); }
      setPhase(m, 'swap', T.swap);
      push(m, 'update');
      return;
    }
    startRound(m);
  }
  function advance(m) {
    if (!m || m.phase === 'over' || !matches.has(m.id)) return;
    const t = now();
    if (m.phase === 'pick6') {
      if (!m.p.every((P) => P.locked6) && t < m.endsAt) return;
      for (const P of m.p) {
        if (P.locked6) continue;
        const p = H.upgrade(db.loadPlayer(P.id));
        setSix(P, p, p ? autoIds(p) : []);
      }
      const empty = m.p.findIndex((P) => !P.six.length);
      if (empty >= 0) return finish(m, 1 - empty, 'empty');
      setPhase(m, 'pick3', T.pick3);
      for (const P of m.p) if (P.kind === 'bot') botPick3(P);
      push(m, 'update');
      return;
    }
    if (m.phase === 'pick3') {
      if (!m.p.every((P) => P.locked3) && t < m.endsAt) return;
      for (const P of m.p) {
        if (!P.locked3) { P.pick3 = P.six.slice(0, ACTIVE).map((x) => x.id); P.locked3 = true; }
        P.active = P.pick3.slice();
        P.bench = P.six.map((x) => x.id).filter((id) => !P.active.includes(id));
        P.hp = Object.fromEntries(P.six.map((x) => [x.id, 1]));
      }
      startRound(m);
      return;
    }
    if (m.phase === 'fight') { if (t >= m.endsAt) afterRound(m); return; }
    if (m.phase === 'swap') {
      const W = m.p[m.swapSide];
      if (!W.swapDone && t < m.endsAt) return;
      W.swapDone = true;
      startRound(m);
    }
  }
  // fim: pontos, prêmio de quem venceu (até DAILY_WINS por dia), histórico e o resultado para os dois
  function finish(m, wi, reason) {
    if (m.phase === 'over') return;
    m.phase = 'over';
    const out = [null, null];
    const t = now();
    try {
      db.tx(() => {
        const deltas = [0, 0];
        m.p.forEach((P, i) => {
          if (P.kind !== 'player') return;
          const O = m.p[1 - i], won = i === wi;
          const r = rowOf(P.id, true);
          const res = applyResult(r, O.mmr, won, O.kind === 'bot');
          db.saveRanked(r, t);
          deltas[i] = res.delta;
          const p = H.upgrade(db.loadPlayer(P.id));
          const rewards = { gold: 0, pass: 0, daily: DAILY_WINS, today: 0 };
          let notes = [];
          if (p && p.phase === 'playing') {
            if (won) p.stats.rankedWins = (p.stats.rankedWins || 0) + 1; else p.stats.rankedLosses = (p.stats.rankedLosses || 0) + 1;
            const day = new Date(t).toISOString().slice(0, 10);
            if (!p.rankedDay || p.rankedDay.day !== day) p.rankedDay = { day, wins: 0 };
            if (won && p.rankedDay.wins < DAILY_WINS) {
              p.rankedDay.wins++;
              rewards.gold = WIN_GOLD;
              H.progress.gainGold(p, WIN_GOLD);
              rewards.pass = H.progress.passXp(p, 'ranked');
              if (rewards.pass) rewards.passView = H.season.progressOf(p);
            }
            rewards.today = p.rankedDay.wins;
            notes = H.progress.check(p);
            db.savePlayer(P.id, p, t);
          }
          out[i] = Object.assign({ won, reason, opponent: { name: O.name, bot: O.kind === 'bot', look: O.look }, rewards, notes, state: p }, res);
        });
        const humans = m.p.map((P, i) => [P, i]).filter(([P]) => P.kind === 'player');
        const [a, ai] = humans[0], [b, bi] = humans[1] || [m.p[1 - ai], 1 - ai];
        db.insertRankedLog({
          season: m.season, a: a.id, b: b.kind === 'player' ? b.id : 0, winner: m.p[wi].kind === 'player' ? m.p[wi].id : 0,
          deltaA: deltas[ai], deltaB: deltas[bi], botName: b.kind === 'bot' ? b.name : null,
          data: { reason, rounds: m.rounds.map((r) => ({ n: r.n, winner: r.winner === ai ? 'a' : 'b', battle: r.battleId })), left: [m.p[ai].active.length + m.p[ai].bench.length, m.p[bi].active.length + m.p[bi].bench.length] },
        }, t);
      });
    } catch (e) { console.error('[ranqueado] fim da partida', e); }
    m.p.forEach((P, i) => { if (P.kind === 'player') { matchOf.delete(P.id); world.battleOver(P.id); world.pushTo(P.id, { t: 'ranked', ev: 'end', m: viewFor(m, i), result: out[i] }); } });
    matches.delete(m.id);
  }
  // erro do servidor no meio da partida: cancela sem pontos para ninguém
  function cancel(m, text) {
    m.phase = 'over';
    matches.delete(m.id);
    for (const P of m.p) if (P.kind === 'player') { matchOf.delete(P.id); world.battleOver(P.id); world.pushTo(P.id, { t: 'ranked', ev: 'cancel', text }); }
  }
  // depois de um comando (a escolha já valeu): segue a partida fora da transação do comando
  const later = (m) => setImmediate(() => { try { advance(m); } catch (e) { console.error('[ranqueado]', e); cancel(m, 'A partida foi cancelada por um erro do servidor (sem pontos para ninguém).'); } });

  // ---------------- fila ----------------
  const busy = (s, t) => !s || s.status === 'fight' || !!s.tradeId || (s.duelUntil || 0) > t;
  // diferença de MMR aceita: abre com a espera (2 minutos esperando: qualquer um)
  const windowOf = (ms) => (ms >= 120e3 ? Infinity : 120 + 40 * Math.floor(ms / 5000));
  function matchmake(t) {
    const list = [...queue.entries()].map(([id, q]) => ({ id, q })).sort((x, y) => x.q.since - y.q.since);
    const free = (id) => {
      const s = world.sessionOf(id);
      if (!s) { queue.delete(id); return false; }
      return !busy(s, t) && !matchOf.has(id);
    };
    const used = new Set();
    for (const a of list) {
      if (used.has(a.id) || !queue.has(a.id) || !free(a.id)) continue;
      let best = null, gap0 = Infinity;
      for (const o of list) {
        if (o.id === a.id || used.has(o.id) || !queue.has(o.id) || !free(o.id)) continue;
        const gap = Math.abs(a.q.mmr - o.q.mmr);
        if (gap > Math.max(windowOf(t - a.q.since), windowOf(t - o.q.since)) || gap >= gap0) continue;
        if (db.rankedPair(a.id, o.id, t - DAY) >= SAME_PAIR) continue;
        best = o; gap0 = gap;
      }
      if (!best) continue;
      used.add(a.id); used.add(best.id);
      createMatch([a.id, best.id], false);
    }
  }
  function tick() {
    const t = now();
    try { matchmake(t); } catch (e) { console.error('[ranqueado] fila', e); }
    for (const m of [...matches.values()]) {
      try {
        // fora do jogo há mais de `grace` segundos: derrota
        const gone = m.p.findIndex((P) => P.kind === 'player' && P.away && t - P.away > T.grace * 1000);
        if (gone >= 0) { finish(m, 1 - gone, 'away'); continue; }
        advance(m);
      } catch (e) { console.error('[ranqueado] partida', e); cancel(m, 'A partida foi cancelada por um erro do servidor (sem pontos para ninguém).'); }
    }
  }

  // ---------------- comandos ----------------
  const matchSide = (m, id) => m.p.findIndex((P) => P.kind === 'player' && P.id === id);
  function needMatch(ctx) {
    const m = matchOf.get(ctx.account.id);
    if (!m || m.phase === 'over') fail(409, 'Você não está numa partida ranqueada.');
    return { m, i: matchSide(m, ctx.account.id) };
  }
  const logView = (me, rows) => rows.map((l) => {
    const isA = l.a === me;
    return {
      at: l.created, won: l.winner === me, other: (isA ? l.b_name : l.a_name) || '?', bot: l.b === 0, delta: isA ? l.delta_a : l.delta_b,
      reason: l.data.reason || 'ko', rounds: (l.data.rounds || []).map((r) => ({ n: r.n, won: (r.winner === 'a') === isA, battle: r.battle })),
    };
  });
  const tiersView = () => TIERS.map((t, i) => ({ id: t.id, name: t.name, divs: i < DIV_TIERS ? DIVS.length : 0, reward: t.reward, title: t.title || null,
    from: i < DIV_TIERS ? tierStart(i) : i === DIV_TIERS ? MESTRE_AT : MESTRE_AT + BESTA_PDL }));
  function register(Cmd) {
    Cmd['ranked.info'] = (ctx) => {
      const p = H.need(ctx);
      const s = season();
      const me = ctx.account.id;
      const r = rowOf(me, false);
      const day = new Date().toISOString().slice(0, 10);
      const m = matchOf.get(me);
      return {
        ranked: {
          season: { n: s.n, end: s.end }, rank: rankView(r), peak: r && r.placed >= PLACEMENTS ? rankView(Object.assign({}, r, { ladder: r.peak, protect: 0 })) : null,
          wins: r ? r.wins : 0, losses: r ? r.losses : 0, pos: r && r.placed >= PLACEMENTS ? db.rankedAbove(s.n, PLACEMENTS, Math.round(r.ladder)) + 1 : null,
          tiers: tiersView(), placements: PLACEMENTS, protect: PROTECT, team: TEAM, active: ACTIVE, level: LEVEL,
          perWin: { gold: WIN_GOLD, pass: (C().pass && C().pass.xp.ranked) || 0, daily: DAILY_WINS, today: p.rankedDay && p.rankedDay.day === day ? p.rankedDay.wins : 0 },
          eligible: eligible(p).length, admin: Object.values(p.monsters).filter((x) => x.admin).length,
          queue: queueView(me), match: m && m.phase !== 'over' ? viewFor(m, matchSide(m, me)) : null,
          log: logView(me, db.rankedLogOf(me, 15)), times: { pick6: T.pick6, pick3: T.pick3, swap: T.swap, botWait: T.botWait, grace: T.grace },
          bot: { gold: WIN_GOLD, cap: rankOf(BOT_CAP).label },
        },
      };
    };
    // quem caiu e voltou: a partida (ou a fila) de agora
    Cmd['ranked.state'] = (ctx) => {
      const me = ctx.account.id, m = matchOf.get(me);
      return { queue: queueView(me), match: m && m.phase !== 'over' ? viewFor(m, matchSide(m, me)) : null };
    };
    Cmd['ranked.ranking'] = (ctx) => {
      const s = season();
      const top = db.rankedTop(s.n, PLACEMENTS, 50).map((x, i) => ({ pos: i + 1, name: x.name, title: x.title, look: x.look, rank: rankView({ ladder: x.ladder, placed: PLACEMENTS }), wins: x.wins, losses: x.losses, me: x.id === ctx.account.id }));
      const r = rowOf(ctx.account.id, false);
      return { ranking: top, season: { n: s.n, end: s.end }, me: r && r.placed >= PLACEMENTS ? { pos: db.rankedAbove(s.n, PLACEMENTS, Math.round(r.ladder)) + 1, rank: rankView(r) } : null };
    };
    Cmd['ranked.queue'] = (ctx) => {
      const p = H.need(ctx);
      H.needWorld(ctx);
      const me = ctx.account.id;
      if (matchOf.has(me)) fail(409, 'Você já está numa partida ranqueada.');
      const n = eligible(p).length;
      if (n < TEAM) fail(409, 'O Ranqueado pede ' + TEAM + ' monstros (você tem ' + n + (Object.values(p.monsters).some((x) => x.admin) ? '; os de teste da administração não contam' : '') + ').');
      if (!queue.has(me)) { const r = rowOf(me, false); queue.set(me, { since: now(), mmr: r ? r.mmr : START_MMR }); }
      return { queue: queueView(me) };
    };
    Cmd['ranked.leave'] = (ctx) => {
      queue.delete(ctx.account.id);
      return { queue: null };
    };
    // ninguém por perto: um Gladiador da Arena (só depois de esperar na fila)
    Cmd['ranked.bot'] = (ctx) => {
      H.need(ctx);
      const me = ctx.account.id, q = queue.get(me);
      if (matchOf.has(me)) fail(409, 'Você já está numa partida ranqueada.');
      if (!q) fail(409, 'Entre na fila primeiro.');
      const left = Math.ceil((q.since + T.botWait * 1000 - now()) / 1000);
      if (left > 0) fail(409, 'Espere mais ' + left + ' s na fila: um jogador pode aparecer.');
      createMatch([me], true);
      return {};
    };
    Cmd['ranked.pick6'] = (ctx, a) => {
      const p = H.need(ctx);
      const { m, i } = needMatch(ctx);
      if (m.phase !== 'pick6') fail(409, 'A escolha dos 6 já acabou.');
      const P = m.p[i];
      if (P.locked6) fail(409, 'Você já escolheu os seus 6.');
      const ids = a.monsters;
      if (!Array.isArray(ids) || ids.length !== TEAM || new Set(ids).size !== TEAM) fail(400, 'Escolha ' + TEAM + ' monstros diferentes.');
      for (const id of ids) {
        const mon = H.own(p, id);
        if (mon.admin) fail(409, mon.name + ' é um monstro de teste da administração e não entra no Ranqueado.');
      }
      setSix(P, p, ids);
      later(m);
      push(m, 'update');
      return {};
    };
    Cmd['ranked.pick3'] = (ctx, a) => {
      const { m, i } = needMatch(ctx);
      if (m.phase !== 'pick3') fail(409, 'Agora não é a hora de escolher os 3.');
      const P = m.p[i];
      if (P.locked3) fail(409, 'Você já escolheu os seus 3.');
      const ids = a.monsters, need = Math.min(ACTIVE, P.six.length);
      if (!Array.isArray(ids) || ids.length !== need || new Set(ids).size !== need || !ids.every((id) => typeof id === 'string' && P.six.some((x) => x.id === id))) fail(400, 'Escolha ' + need + ' dos seus ' + P.six.length + ' monstros.');
      P.pick3 = ids.slice();
      P.locked3 = true;
      later(m);
      push(m, 'update');
      return {};
    };
    // quem venceu a rodada perdendo alguém: põe outro do banco no lugar de cada um que caiu (ou nenhum)
    Cmd['ranked.swap'] = (ctx, a) => {
      const { m, i } = needMatch(ctx);
      const P = m.p[i];
      if (m.phase !== 'swap' || m.swapSide !== i || P.swapDone) fail(409, 'Agora não é a hora de trocar.');
      const ids = a.monsters == null ? [] : a.monsters;
      if (!Array.isArray(ids) || ids.length > P.swapNeed || new Set(ids).size !== ids.length || !ids.every((id) => typeof id === 'string' && P.bench.includes(id))) fail(400, 'Escolha até ' + P.swapNeed + ' do banco.');
      P.active.push(...ids);
      P.bench = P.bench.filter((id) => !ids.includes(id));
      P.swapDone = true;
      later(m);
      return {};
    };
    Cmd['ranked.surrender'] = (ctx) => {
      const { m, i } = needMatch(ctx);
      setImmediate(() => finish(m, 1 - i, 'surrender'));
      return {};
    };
    // assistir de novo uma rodada (de quem jogou)
    Cmd['ranked.replay'] = (ctx, a) => {
      const id = H.str(a.id, 'Luta', 40);
      const rec = db.loadBattle(id);
      const me = ctx.account.id;
      if (!rec || rec.kind !== 'ranked' || (rec.accountId !== me && rec.defender !== me)) fail(404, 'Luta não encontrada.');
      const side = rec.sideOf && rec.sideOf[me] != null ? rec.sideOf[me] : 0;
      return { battle: { id: rec.id, setup: rec.setup }, result: rec.result, names: rec.names, side, round: rec.round };
    };
  }

  // ---------------- temporada: fim ----------------
  // fim da temporada: o prêmio do maior ranque de cada um (com a colocação feita) pelo correio; a virada de cada
  // linha (MMR pela metade do caminho até 1000 e a colocação de novo) acontece quando o jogador voltar (rowOf)
  function rollover(force) {
    const s = season();
    if (!force && now() < s.end) return null;
    const summary = db.tx(() => {
      const rows = db.rankedSeason(s.n).filter((r) => r.placed >= PLACEMENTS).sort((a, b) => b.ladder - a.ladder);
      rows.forEach((r, i) => {
        const k = rankOf(r.peak), tier = TIERS[k.idx];
        const attach = H.clone(tier.reward);
        attach.titles = [];
        if (tier.title) attach.titles.push(tier.title);
        if (i === 0) attach.titles.push('Campeão do Ranqueado ' + s.n);
        H.progress.sendMail(r.account_id, {
          sender: 'Ranqueado', subject: 'Fim da Temporada ' + s.n + ' do Ranqueado',
          body: 'A Temporada ' + s.n + ' do Ranqueado terminou! O seu maior ranque foi ' + k.label + (i < 3 ? ' e você terminou em ' + (i + 1) + 'º lugar' : '') + '. Aqui está o prêmio dele. Na temporada nova, a colocação recomeça.',
          attach,
        });
      });
      const t = now();
      db.setKv('ranked.season', { n: s.n + 1, start: t, end: t + SEASON_DAYS * DAY });
      return { season: s.n, rewarded: rows.length, champion: rows.length ? rows[0].account_id : null };
    });
    world.announce('A Temporada ' + s.n + ' do Ranqueado terminou! Os prêmios foram enviados pelo correio. A Temporada ' + (s.n + 1) + ' começa agora, com as partidas de colocação.');
    return summary;
  }

  // ---------------- tempo real ----------------
  function attach() {
    world.onEnd((s) => {
      queue.delete(s.accountId);
      const m = matchOf.get(s.accountId);
      if (m) { const P = m.p[matchSide(m, s.accountId)]; if (P && !P.away) { P.away = now(); push(m, 'update'); } }
    });
    // voltou ao jogo no meio da partida: a partida de agora (depois do mapa, que vem logo em seguida), com a luta da
    // rodada se ela ainda está na tela; o outro fica sabendo que ele voltou
    world.onHello((s) => {
      const m = matchOf.get(s.accountId);
      if (!m) return;
      const i = matchSide(m, s.accountId), P = m.p[i];
      if (!P) return;
      P.away = 0;
      setImmediate(() => {
        if (!matches.has(m.id) || m.phase === 'over') return;
        world.battleStarted(s.accountId);
        world.pushTo(s.accountId, Object.assign({ t: 'ranked', ev: 'sync', m: viewFor(m, i) }, m.phase === 'fight' && m.last ? lastRound(m)(i) : null));
        const O = m.p[1 - i];
        if (O.kind === 'player') world.pushTo(O.id, { t: 'ranked', ev: 'update', m: viewFor(m, 1 - i) });
      });
    });
    timer = setInterval(tick, T.tick);
    if (timer.unref) timer.unref();
  }
  function stop() { if (timer) clearInterval(timer); timer = null; }

  return {
    register, attach, stop, rollover, season, rankOf,
    READ_ONLY: ['ranked.info', 'ranked.state', 'ranked.ranking', 'ranked.replay'],
    inMatch: (id) => matchOf.has(id),
    TIERS,
    // testes: o relógio da partida, a fila e o resultado de uma partida sem jogar
    _debug: { queue, matches, matchOf, tick, advance, applyResult, rankView, pdlChange, placement, rowOf, T },
  };
}

module.exports = { createRanked, rankOf, TIERS, PLACEMENTS, MESTRE_AT, BESTA_PDL, DIV_PDL };
