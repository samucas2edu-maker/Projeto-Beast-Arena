// =============================================================
// Simulador de chefes (conteudo/bosses.json): taxa de vitória de
// equipes SEM PLANEJAMENTO, só com os INICIAIS, PLANEJADAS e
// PLANEJADAS COM +10 NÍVEIS.
// Serve para equilibrar os chefes depois de mudar números ou regras.
//
//  - sem planejamento: 3 monstros sorteados da coleção, sem escolher
//  - iniciais: os 3 monstros iniciais (iguais para todos, mundo.json
//    › starters) no nível do chefe
//  - planejada: a melhor equipe da coleção (com os iniciais) para os
//    comportamentos do chefe (atordoar/silenciar contra golpe
//    carregado, cura contra onda, sangrar/queimar contra regeneração,
//    quebrar defesa contra carapaça, enfraquecer contra fúria, e as
//    reações elementais), com Formação Completa quando der
//  - a coleção: os iniciais e monstros sorteados das regiões que o
//    jogador já conhece (Soberano do capítulo N: regiões 1..N; mais
//    monstros a cada capítulo). Boss Global: 2 jogadores (3 monstros
//    cada), com coleções de 20 monstros e as 8 regiões.
//
// Alvos usados na calibração (v0.11: o nível pesa pouco; o que decide é montar a equipe).
//   Boss Regional (solo):  melhor equipe (iniciais ou planejada) ~60–75% · sem plano 20% ou menos
//                          · só os iniciais: depende do chefe (~20–60%: o trio tem resposta para
//                          uns comportamentos e não para outros)
//   Boss Global (dupla):   melhor equipe ~50–60% · sem plano ~10% ou menos
//   +10 níveis: um pouco mais que o planejado (às vezes igual)
// A equipe "planejada" é uma regra simples e às vezes perde para os iniciais (Colosso, Titã): o
// alvo vale para a melhor das duas. Lutas longas (mais de ~110 s) viram disputa contra o relógio:
// nesses chefes, menos vida e mais dano. Calibrar: vida e dano x s em conteudo/bosses.json; use
// 60–80 lutas por caso (com 30, a taxa varia uns 10 pontos de uma rodada para outra).
//
// Uso:  node tools/sim-chefes.js [lutas por caso] [id,id,...] [--jogadores=2]
// =============================================================
'use strict';
const { loadShared } = require('../server/shared');
const { loadContent } = require('../server/content');

const G = loadShared();
const C = loadContent(G);
const clone = (x) => JSON.parse(JSON.stringify(x));
const args = process.argv.slice(2);
const N = +(args.find((a) => /^\d+$/.test(a)) || 40);
const only = (args.find((a) => /^[a-z_,]+$/.test(a)) || '').split(',').filter(Boolean);
const PLAYERS = +((args.find((a) => a.startsWith('--jogadores=')) || '--jogadores=2').split('=')[1]);
const STORY_MAPS = ['bosque', 'rio', 'pantano', 'montanha', 'planicie', 'vulcao', 'ruinas', 'santuario'];

// ---------------- ferramentas de cada monstro contra cada comportamento ----------------
const INTERRUPT = { hypnoGaze: 1, terror: 1, silenceSeal: 1, dive: 0.8, headbutt: 0.6, sonicScream: 0.7, roar: 0.6, telekinesis: 0.5, crushingLeap: 0.4, charge: 0.3,
  grabThrow: 0.3, hook: 0.2, punch: 0.25, meteor: 0.3, breath: 0.2, stomp: 0.1, mindBeam: 0.1, pebbleToss: 0.15, spectralOrb: 0.15 };
const SUSTAIN = { healingLight: 1, soothingSong: 1, blessing: 1, sanctuary: 0.9, barrier: 0.8, rejuvenate: 0.8, lifePulse: 0.4, healingAura: 0.5, drain: 0.5, fortify: 0.5,
  guardAlly: 0.4, agileRetreat: 0.35, regeneration: 0.5, guardian: 0.3, taunt: 0.3, divinePresence: 0.3, heavyBody: 0.25, thickHide: 0.15, warCry: 0.1 };
const BLEED = { claw: 0.8, bladeArm: 0.8, sting: 0.6, quillVolley: 0.6, fierceBite: 0.5, whirl: 0.5, shadowStep: 0.4, mercyStrike: 0.3 };
const ARMOR = { curse: 1, drillPeck: 0.8, sting: 0.3 };
const CALM = { roar: 1, curse: 1, tentacleLash: 0.6 };
const ELEM_AB = new Set(Object.keys(G.ABILITIES).filter((id) => G.ABILITIES[id].dmg === 'elemental'));
function profile(m) {
  const abs = [m.abilities.basic, m.abilities.passive, m.abilities.special1, m.abilities.special2];
  const sum = (T) => abs.reduce((s, a) => s + (T[a] || 0), 0);
  const st = G.computeStats(m);
  return {
    interrupt: sum(INTERRUPT), sustain: sum(SUSTAIN), bleed: sum(BLEED), armor: sum(ARMOR), calm: sum(CALM),
    elem: abs.some((a) => ELEM_AB.has(a)) ? m.element : null,
    power: st.hp / 60 + (st.str + st.elem) / 25 + st.def * 2 + st.atkSpd,
  };
}
function needOf(def) {
  const out = {};
  const add = (list) => { for (const m of list || []) out[m.type] = Math.max(out[m.type] || 0, m.type === 'charge' ? 1 + m.power : 1); };
  add(def.mechanics);
  for (const ph of def.phases || []) add(ph.mechanics);
  return out;
}
const sat = (x) => 1 - Math.exp(-x * 1.2);
function teamScore(team, need) {
  const P = team.map((m) => m._p || (Object.defineProperty(m, '_p', { value: profile(m) }), m._p));
  const els = new Set(P.map((p) => p.elem).filter(Boolean));
  const pair = (a, b) => (els.has(a) && els.has(b) ? 1 : 0);
  const s = (k) => P.reduce((t, p) => t + p[k], 0);
  let score = P.reduce((t, p) => t + p.power, 0) * 0.15;
  // funções: tanque + suporte + dano (Formação Completa) valem muito contra qualquer chefe
  const syn = G.teamSynergy(team);
  score += syn.formation === 'full' ? 2.5 : syn.formation === 'partial' ? 1 : 0;
  if (need.charge) score += 4 * need.charge * sat(s('interrupt') + 0.8 * pair('earth', 'water') + 0.7 * pair('electric', 'fire'));
  if (need.pulse) score += 4 * sat(s('sustain'));
  if (need.regen) score += 4 * sat(s('bleed') + 0.9 * pair('earth', 'fire'));
  if (need.shell) score += 4 * sat(s('armor') + 0.4 * s('interrupt') + 0.8 * pair('earth', 'electric') + 0.5 * pair('earth', 'water'));
  if (need.enrage) score += 3 * sat(s('calm') + 0.6 * pair('water', 'fire'));
  return score;
}
const COMB = {};
function combos(n, k) {
  const key = n + ':' + k;
  if (COMB[key]) return COMB[key];
  const out = [];
  const rec = (start, acc) => { if (acc.length === k) { out.push(acc.slice()); return; } for (let i = start; i < n; i++) { acc.push(i); rec(i + 1, acc); acc.pop(); } };
  rec(0, []);
  return (COMB[key] = out);
}
function bestTeam(pool, k, need, fixed) {
  let best = null, bs = -1e9;
  for (const c of combos(pool.length, k)) {
    const t = c.map((i) => pool[i]);
    const sc = teamScore(fixed.concat(t), need);
    if (sc > bs) { bs = sc; best = t; }
  }
  return best;
}

// ---------------- coleção do jogador ----------------
function zonesUpTo(ch) {
  const out = [];
  for (let i = 0; i <= ch; i++) for (const z of (C.maps[STORY_MAPS[i]] || {}).spawns || []) out.push([{ families: z.families, biome: z.biome || C.maps[STORY_MAPS[i]].biome }, z.max || 1]);
  return out;
}
// os 3 iniciais (os mesmos para todos) no nível pedido
function starters(level, tag) {
  return Object.values(C.world.starterMons).map((m, i) => Object.assign(clone(m), { id: 'st' + tag + '_' + i, level }));
}
function makePool(rng, n, level, ch) {
  const zs = zonesUpTo(ch);
  const out = [];
  for (let i = 0; i < n; i++) {
    const z = rng.weighted(zs);
    const m = G.generateMonster({ family: rng.weighted(G.spawnWeights(z.families)), level, biome: z.biome, rng });
    m.id = 'p' + i + '_' + Math.floor(rng() * 1e9);
    out.push(m);
  }
  return out;
}

// ---------------- uma luta ----------------
function bossFighter(def, seed) {
  let mon;
  if (def.type === 'regional') {
    const sp = def.spec;
    mon = G.generateMonster({ family: sp.family, element: sp.element, level: sp.level, biome: sp.biome, rng: G.makeRng(seed * 13 + 7) });
    Object.assign(mon, { name: def.name, size: sp.size, id: 'boss' });
  } else mon = clone(def.mon);
  mon.boss = { hp: def.hp, dmg: def.dmg, cc: def.cc, mechanics: def.mechanics, phases: def.phases };
  return mon;
}
function fight(def, team, seed) {
  const a = def.arena && C.arenas[def.arena];
  const arena = a ? { id: a.id, name: a.name, biome: a.biome, bgSeed: a.bgSeed, zones: clone(a.zones), props: clone(a.props) } : null;
  const b = new G.Battle({ teamA: team.map((m) => Object.assign(clone(m), { hpFrac: 1, ko: false })), teamB: [bossFighter(def, seed)], biome: arena ? arena.biome : C.maps[def.map].biome, mode: 'boss', bonds: {}, seed, arena, arenaSeed: arena ? arena.bgSeed : undefined, headless: true });
  G.runToEnd(b);
  return { win: b.winner === 0, time: b.fightTime, timeout: b.endReason === 'time' };
}
function teamFor(def, mode, dl, s) {
  const regional = def.type === 'regional';
  const ch = regional ? Math.max(0, STORY_MAPS.indexOf(def.map)) : STORY_MAPS.length - 1;
  const players = regional ? 1 : PLAYERS;
  const per = regional ? 3 : Math.min(3, Math.floor(6 / players));
  const need = needOf(def);
  const rng = G.makeRng(s * 7919 + dl * 131 + (mode === 'plan' ? 17 : 0));
  const team = [];
  for (let p = 0; p < players; p++) {
    const level = Math.max(1, def.mon.level + dl);
    const pool = makePool(rng, regional ? Math.min(20, 6 + 2 * ch) : 20, level, ch);
    if (mode === 'rand') team.push(...pool.slice(0, per));
    else if (mode === 'starters') team.push(...starters(level, p).slice(0, per));
    else team.push(...bestTeam(starters(level, p).concat(pool), per, need, team));
  }
  return team;
}
function run(def, mode, dl) {
  let w = 0, t = 0, to = 0;
  for (let s = 1; s <= N; s++) {
    const r = fight(def, teamFor(def, mode, dl, s), s * 104729 + dl);
    if (r.win) w++; else if (r.timeout) to++;
    t += r.time;
  }
  return { rate: w / N, time: t / N, to };
}

const pct = (r) => String(Math.round(r.rate * 100)).padStart(3) + '%';
console.log('Chefes: ' + N + ' lutas por caso' + (PLAYERS !== 2 ? ' (globais com ' + PLAYERS + ' jogadores)' : '') + '\n');
console.log('chefe'.padEnd(22) + 'tipo'.padEnd(10) + 'nv'.padEnd(4) + 'sem plano   iniciais   planejado   +10 níveis   (tempo médio; derrotas por tempo)');
for (const def of Object.values(C.bosses)) {
  if (only.length && !only.includes(def.id)) continue;
  const rs = [run(def, 'rand', 0), run(def, 'starters', 0), run(def, 'plan', 0), run(def, 'plan', 10)];
  console.log(def.id.padEnd(22) + def.type.padEnd(10) + String(def.mon.level).padEnd(4) + rs.map(pct).join('        ') +
    '        (' + rs.map((r) => Math.round(r.time) + 's' + (r.to ? '; ' + r.to : '')).join(' · ') + ')');
}
