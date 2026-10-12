// =============================================================
// Simulador de chefes (conteudo/bosses.json): taxa de vitória de
// equipes SEM PLANEJAMENTO e PLANEJADAS com 10 níveis abaixo, no
// mesmo nível e 10 níveis acima do chefe (e, para referência, só
// com os INICIAIS no mesmo nível).
// Serve para equilibrar os chefes depois de mudar números ou regras.
//
//  - sem planejamento: 3 monstros sorteados da coleção, sem escolher
//  - iniciais: os 3 monstros iniciais (iguais para todos, mundo.json
//    › starters) no nível do chefe
//  - planejada: a melhor equipe da coleção (com os iniciais) para os
//    comportamentos do chefe: a função-chave de cada prova (Paralisia
//    contra golpe carregado, Cura contra onda, Ferimentos contra
//    regeneração, Quebra de defesa contra carapaça, Enfraquecimento
//    contra fúria, Tiro contra Espinhos, Magia contra Forma Etérea,
//    Purificação contra Miasma, Cura contínua contra Silêncio, Proteção
//    contra Imparável e Caçada; num chefe o efeito só conta vindo de quem
//    leva a função, então reações de elemento não entram na conta),
//    sempre com uma cura de verdade e Formação Completa quando der;
//    quem planeja vê o que cada monstro da coleção pode virar no
//    Laboratório para o chefe antes de escolher;
//    depois, no Laboratório, cada um pode virar tanque, suporte ou dano
//    (a habilidade de cada leque que mais serve à função — no suporte, a
//    cura que mais rende na luta — e o traço mais forte com afinidade,
//    como o Cuidador no suporte), se isso melhorar a equipe; e, com a dica
//    do chefe, troca a habilidade de cada parte pela do leque que responde
//    ao chefe (sem mudar a função, sem largar cura e sem trocar o ataque
//    básico). Como um jogador que testa antes: dessas regras saem 3 opções
//    (a melhor, a melhor sem os iniciais e os iniciais ajustados), cada uma
//    faz 4 lutas de treino e fica a que venceu mais (--regras pula o treino)
//  - a coleção: os iniciais e monstros sorteados das regiões que o
//    jogador já conhece (Soberano do capítulo N: regiões 1..N; mais
//    monstros a cada capítulo). Boss Global: 2 jogadores (3 monstros
//    cada), com coleções de 20 monstros e as 8 regiões.
//
// Alvos (metas do projeto, v0.13), iguais para Soberanos (solo) e Bosses Globais (dupla):
//                     10 níveis abaixo   mesmo nível   10 níveis acima
//   sem planejamento        ~1%              ~5%            ~15%
//   planejada              ~50%             ~75%            ~99%
// O nível pesa pela diferença de nível no dano (LEVEL_GAP em js/battle.js; universal desde a v0.19).
// Nos primeiros chefes "10 abaixo" para no nível 1.
// Medido na v0.13 (média dos 12): sem plano 3,5% · 7% · 21%; planejada 57% · 75% (a melhor equipe:
// a planejada ou os iniciais) · 89%.
// Medido na v0.14 (habilidades e objetos novos; 60 lutas por caso): sem plano 6% · 7,5% · 22%;
// planejada 52% · 74% (a melhor das duas) · 86%. A "planejada" do simulador às vezes perde para os iniciais
// (Colosso, Senhor das Brasas, Titã): o alvo vale para a melhor das duas.
// Medido na v0.15 (chefes únicos: criatura inteira, kit próprio e porte enorme; 60 lutas por caso): sem plano
// 4,8% · 6,5% · 18,5%; planejada 48,3% · 66,3% (a melhor das duas: 74,7%) · 85,9%.
// Medido na v0.16 (funções-chave por raça; chefes só sentem as provas de quem tem a função; 30 lutas por caso):
// sem plano 2,5% · 6,3% · 21,1%; planejada 56,7% · 77,1% · 89,3%; só os iniciais 9,9%; equipe planejada para
// outro chefe 31,5% (--cruzada; tabelas em HISTORIA.md).
// Medido na v0.17 (curas por categoria e mais fracas, escudos maiores e temporários, buffs e debuffs mais fortes,
// versões de cada raça, Formação +24% (contra chefes os mesmos +36%) e vida/dano de 9 chefes reajustados; 30 lutas
// por caso): sem plano 1,3% · 5,8% · 17,9%; planejada 57,5% · 75,4% · 89,2%; só os iniciais 6,5%. As tabelas do
// planejador (SUSTAIN, SHIELD...) valem pela habilidade base: a versão de cada raça conta como a base.
// Medido na v0.18 (raças com função primária e secundária, efeitos no chefe vindos de qualquer monstro, traços ditando
// a IA; SEM recalibrar, por decisão do dono do jogo; 30 lutas por caso): sem plano 6,9% · 15,2% · 40,2%; planejada
// 59% · 72,2% · 89,7%; só os iniciais 13,4%. Sem plano ficou bem mais fácil (os efeitos pegam vindos de qualquer
// monstro); para a planejada do simulador ficaram mais difíceis a Hidra do Brejo (3% · 17% · 77%), o Rei Espectral
// (27% · 43% · 77%) e a Rainha do Lodo (30% · 40% · 73%).
// Medido na v0.19 (diferença de nível universal: +10% por nível acima do alvo, −5% por nível abaixo, até 10, também
// nos comportamentos do chefe e nos danos ao longo do tempo; SEM recalibrar; 30 lutas por caso): sem plano 0,3% · 15,3% ·
// 75,8%; planejada 14,2% · 72,2% · 99,4%; só os iniciais 13,4%. No mesmo nível nada muda; com 10 níveis de diferença o
// nível decide (quem está acima causa o dobro e recebe a metade): as metas de "10 abaixo" e de "sem plano, 10 acima"
// ficaram fora de alcance com a regra nova. O teto das lutas (LEVEL_CAP) proíbe mais de 10 níveis abaixo.
// Medido na v0.23 (regiões em escada até o 50: chefes no nível novo, nada mais mudou; 30 lutas por caso): sem plano 0,3% ·
// 12,1% · 76,2%; planejada 11,6% · 70,8% · 99,8%; só os iniciais 11,2% (com os níveis antigos, na mesma rodada: 0,3% · 15,3% ·
// 75,8%; 14,2% · 72,2% · 99,4%; 13,4%). O nível absoluto não muda o equilíbrio (Titã de Basalto: planejada 97% -> 70%).
// Medido na v0.32 (os 5 chefes do 51 ao 100, com as provas pedidas pelo dono do jogo; 30 lutas por caso): sem plano 0,6% ·
// 15,4% · 74%; planejada 12,8% · 73,2% · 97,4%; só os iniciais 55,4% (o Pedregulho provoca e as Escamas Reativas dão
// escudo, que vale o triplo contra A Verdade). Na planejada: Golpes rápidos contra a Couraça, Purificação também contra o
// Ar Tóxico, Velocidade contra a Fuga, Provocação (e um tanque de muita vida) contra o Golpe em cadeia, Proteção também
// contra o Caos e, contra o Canto dos Ecos, uma equipe que responde a muitas provas.
// Calibrar: vida e dano do chefe (x s) em conteudo/bosses.json para "planejada, mesmo nível" ~75%;
// use 60–80 lutas por caso (com 30, a taxa varia uns 10 pontos de uma rodada para outra).
//
// Caçada aos Soberanos (v0.33, --cacada): todos os chefes no nível da caçada (mundo.json › cacada.level, 90), contra
// uma equipe solo (até 3 monstros) de 10 níveis abaixo, do mesmo nível e 10 acima (80, 90, 100), com a coleção de todas
// as regiões; os Bosses Globais com a vida e o dano de "cacada" (bosses.json), os mesmos alvos de cima.
// Medido na v0.33 (--cacada, 30 lutas por caso; tabela em HISTORIA.md): sem plano 0,4% · 15,5% · 62,3%; planejada 5,8% ·
// 75,1% · 98%; só os iniciais 26,7%. Só encolher vida e dano dos Bosses Globais deixava as lutas curtas demais (20 a 30 s)
// para as provas aparecerem e a equipe sorteada vencia quase tanto quanto a planejada: o Dragão, a Hidra e o Arauto
// ficaram com mais vida e menos dano (lutas de 40 a 90 s). A Baleia, que só chama ecos, não pede uma equipe certa.
// Medido na v0.42 (curas mais caras; a Canção Serena não purifica mais, o Purificar é novo; a mesma rodada no código
// da v0.41 e no da v0.42): a planejada no mesmo nível caiu na Quimera (80% → 68%), na Tartaruga (67% → 55%) e na Baleia
// (68% → 38%), que foram recalibradas (vida e dano) e voltaram a 74%, 66% e 62–73% (50 lutas; tabela em HISTORIA.md).
// Medido na v0.43 (1 traço natural e 2 de batalha; o segundo traço de personalidade saiu; as equipes do simulador são
// novas, sem traços de batalha; 40 lutas por caso, a mesma rodada no código da v0.41): a planejada no mesmo nível ficou
// em média uns 2 pontos abaixo, dentro da variação; sem recalibrar (a Quimera, com 100 lutas: 78% na v0.42, 71% na v0.43).
// Medido na v0.45 (cada parte com 2 habilidades só dela; 80 lutas por caso, a mesma rodada no código da v0.44): o planejador
// não larga mais a cura e a proteção ao montar outra função sem mudar a função do monstro (keepHeal; trocar cura por escudo
// continua valendo, o que A Verdade pede: olhando só a cura, ela caía para 33%); mesmo assim a planejada no mesmo
// nível caiu na Dama (76% → 66%), na Rainha (43% → 28%) e no Rei do Bosque (78% → 68%, 60 lutas), que foram recalibrados
// (vida e dano) e voltaram a 71%, 40% e 80%; Hidra (8% → 3%), Dragão (90% → 84%) e Baleia (61% → 54%) dentro da margem;
// média dos 17 com 30 lutas: planejada 10% · 65% · 98% (71% no mesmo nível na v0.44; tabela em HISTORIA.md).
//
// Uso:  node tools/sim-chefes.js [lutas por caso] [id,id,...] [--jogadores=2] [--cruzada] [--regras] [--cacada]
// =============================================================
'use strict';
const { loadShared } = require('../server/shared');
const { loadContent, asCreature, bossSummonSpecs, huntBossSpec } = require('../server/content');

const G = loadShared();
const C = loadContent(G);
const clone = (x) => JSON.parse(JSON.stringify(x));
const args = process.argv.slice(2);
const N = +(args.find((a) => /^\d+$/.test(a)) || 40);
const only = (args.find((a) => /^[a-z_,]+$/.test(a)) || '').split(',').filter(Boolean);
const PLAYERS = +((args.find((a) => a.startsWith('--jogadores=')) || '--jogadores=2').split('=')[1]);
const CROSS = args.includes('--cruzada');
// --regras: a equipe planejada sai só da nota das regras, sem as lutas de treino (mais rápido, menos fiel)
const RULES_ONLY = args.includes('--regras');
// --cacada: a Caçada aos Soberanos (todos os chefes no nível da caçada, solo)
const HUNT = args.includes('--cacada');
const HUNT_LEVEL = (C.world.cacada && C.world.cacada.level) || 90;
const bossLv = (def) => (HUNT ? HUNT_LEVEL : def.mon.level);
const STORY_MAPS = ['bosque', 'rio', 'pantano', 'montanha', 'planicie', 'vulcao', 'ruinas', 'santuario', 'colina', 'laboratorio_destruido', 'nucleo', 'paraiso', 'vazio'];

// ---------------- ferramentas de cada monstro contra cada comportamento ----------------
// (controle, sangramento, Defesa Reduzida e enfraquecer só contam para quem leva a função-chave: ver profile)
// (agarrar, puxar e o "interromper" do Rugido não mexem com chefe; o Rugido só conta pelo silêncio do crítico)
const INTERRUPT = { hypnoGaze: 1, terror: 1, silenceSeal: 1, confusion: 1, dive: 0.8, headbutt: 0.6, sonicScream: 0.7, roar: 0.15, telekinesis: 0.5, rockfall: 0.5, crushingLeap: 0.4, charge: 0.3,
  punch: 0.25, meteor: 0.3, breath: 0.2, stomp: 0.1, mindBeam: 0.1, pebbleToss: 0.15, spectralOrb: 0.15, quake: 0.1,
  // (v0.45) as habilidades novas de cada parte
  deathRoll: 0.6, dreadLaugh: 0.8, throatStrike: 0.25, warHammer: 0.25, hoofKick: 0.25, wailBolt: 0.15, mesmerClaw: 0.1 };
// quanto cada cura/proteção segura de verdade numa luta de chefe (medido: suporte com cada uma no lugar da Luz Curativa)
const SUSTAIN = { healingLight: 1, rejuvenate: 0.85, blessing: 0.8, soothingSong: 0.8, barrier: 0.75, healRain: 0.7, sanctuary: 0.45, cocoon: 0.5, lifeGift: 0.45, lifePulse: 0.4, healingAura: 0.5, drain: 0.5,
  fortify: 0.5, generousHeart: 0.5, garden: 0.3, guardAlly: 0.3, vampBite: 0.4, bloodPact: 0.4, swap: 0.25, agileRetreat: 0.35, regeneration: 0.5, guardian: 0.3, taunt: 0.3, divinePresence: 0.3, bloodthirst: 0.3,
  reap: 0.3, heavyBody: 0.25, thickHide: 0.15, warCry: 0.1, dome: 0.6, purify: 0.2,
  graceHalo: 0.7, holyTouch: 0.35, thousandHands: 0.2, wardWing: 0.2, thirstyClaw: 0.2, rendClaws: 0.15 };
const BLEED = { claw: 0.8, bladeArm: 0.8, sting: 0.6, quillVolley: 0.6, caltrops: 0.6, fierceBite: 0.5, vampBite: 0.5, whirl: 0.5, shadowStep: 0.4, mercyStrike: 0.3,
  venomClaw: 0.6, shadowRake: 0.6, witherTouch: 0.6, deathRoll: 0.5, saberThrust: 0.5, deepCut: 0.3, raptorTalons: 0.2, sprintStrike: 0.2 };
const ARMOR = { curse: 1, drillPeck: 0.8, acidSpit: 0.5, sting: 0.3, stingrayBarb: 0.5, crusherClaw: 0.5, erodeTouch: 0.5 };
const CALM = { roar: 1, curse: 1, tentacleLash: 0.6, sapLash: 0.6 };
// provas novas (v0.16): purificar (Miasma), escudo/proteção (Imparável, Caçada), cura que não depende de especial (Silêncio)
// (v0.42) a Canção Serena só cura; quem purifica é o Purificar (peixe) e a Chuva Curativa
const CLEANSE = { purify: 1, healRain: 1, warCry: 0.2, cleansingTouch: 0.5 };
const SHIELD = { barrier: 1, dome: 0.8, cocoon: 1, sanctuary: 0.7, guardAlly: 0.6, fortify: 0.5, stoneWall: 0.3, mirror: 0.3, shell: 0.3, thickHide: 0.2, heavyBody: 0.2, wardWing: 0.3, armoredBlow: 0.2 };
const PROTECT = { guardAlly: 1, swap: 0.8, cocoon: 0.8, guardian: 0.6, barrier: 0.5, dome: 0.5, wardWing: 0.3 };
const PASSIVE_SUSTAIN = { lifePulse: 1, healingAura: 0.8, generousHeart: 0.6, regeneration: 0.5, vampTouch: 0.4, bloodthirst: 0.3, holyTouch: 0.7, thousandHands: 0.4, wardWing: 0.3, thirstyClaw: 0.3, rendClaws: 0.25 };
// as tabelas usam o id da habilidade base: a versão de cada raça (v0.17, js/data/racial.js) vale como a base
const BASE = (a) => G.abilityBaseId(a);
const MELEE_KINDS = new Set(['melee', 'flurry', 'grab', 'blink', 'dash', 'leap', 'dive', 'swoop', 'spin']);
const isMelee = (ab) => !!ab && ab.dmg && (MELEE_KINDS.has(ab.kind) || (ab.kind === 'aoeSelf' && ab.power > 0));
const isRanged = (ab) => !!ab && ab.dmg && !isMelee(ab) && (ab.range || 0) >= 60;
function profile(m) {
  const abs = [m.abilities.basic, m.abilities.passive, m.abilities.special1, m.abilities.special2];
  const sum = (T) => abs.reduce((s, a) => s + (T[BASE(a)] || 0), 0);
  const st = G.computeStats(m);
  const basic = G.ABILITIES[m.abilities.basic], specials = [m.abilities.special1, m.abilities.special2].map((a) => G.ABILITIES[a]);
  const score = (fn) => (fn(basic) ? 1 : 0) + specials.reduce((t, ab) => t + (fn(ab) ? 0.3 : 0), 0);
  // num chefe, o efeito de prova só pega de quem leva a função-chave (BOSS_TRIAL_STATUS em js/battle.js)
  const keys = G.monsterKeys(m), has = (k) => (keys.includes(k) ? 1 : 0);
  // (v0.32) quantas habilidades respondem a cada prova nova: golpes rápidos, velocidade, provocação
  const nKey = (k) => abs.filter((a) => (G.ABILITY_KEYS[a] || G.ABILITY_KEYS[BASE(a)] || []).includes(k)).length;
  return {
    rapid: nKey('rajada') + st.atkSpd * 0.6, speedy: nKey('velocidade') + st.moveSpd / 120, taunt: nKey('provocacao'), bulk: st.hp / 400 + st.def,
    interrupt: has('paralisia') * sum(INTERRUPT), sustain: sum(SUSTAIN), bleed: has('ferimentos') * sum(BLEED), armor: has('quebra') * sum(ARMOR), calm: has('enfraquecimento') * sum(CALM),
    cleanse: sum(CLEANSE), shield: sum(SHIELD), protect: sum(PROTECT), passiveSustain: sum(PASSIVE_SUSTAIN),
    melee: score(isMelee), ranged: score(isRanged),
    elemDmg: score((ab) => ab && ab.dmg === 'elemental'), physDmg: score((ab) => ab && ab.dmg === 'physical'),
    evasive: abs.filter((a) => G.DODGE_ABILITIES.includes(a)).length * 0.5,
    power: st.hp / 60 + (st.str + st.elem) / 25 + st.def * 2 + st.atkSpd,
  };
}
function needOf(def) {
  const out = {};
  // funções-chave que o chefe pede (as mesmas do painel do chefe: mechKeys)
  const all = (def.mechanics || []).concat(...(def.phases || []).map((ph) => ph.mechanics || []));
  out._keys = [];
  for (const m of all) for (const k of G.mechKeys(m.type, all)) if (!out._keys.includes(k)) out._keys.push(k);
  const add = (list) => { for (const m of list || []) out[m.type] = Math.max(out[m.type] || 0, m.type === 'charge' ? 1 + m.power : m.type === 'thorns' || m.type === 'ethereal' || m.type === 'shell' ? m.power * 2 : m.type === 'noheal' ? (m.power != null ? m.power : 0.5) : 1); };
  add(def.mechanics);
  for (const ph of def.phases || []) add(ph.mechanics);
  return out;
}
const sat = (x) => 1 - Math.exp(-x * 1.2);
function teamScore(team, need) {
  const P = team.map((m) => m._p || (Object.defineProperty(m, '_p', { value: profile(m) }), m._p));
  const s = (k) => P.reduce((t, p) => t + p[k], 0);
  let score = P.reduce((t, p) => t + p.power, 0) * 0.15;
  // como quem lê o painel do chefe: primeiro uma resposta (função-chave) para cada prova
  const have = new Set();
  for (const m of team) for (const k of G.monsterKeys(m)) have.add(k);
  for (const k of need._keys || []) if (have.has(k)) score += 3;
  // funções: tanque + suporte + dano (Formação Completa) valem muito contra qualquer chefe
  const syn = G.teamSynergy(team);
  score += syn.formation === 'full' ? 2.5 : syn.formation === 'partial' ? 1 : 0;
  // Imparável: controles e petrificar não pegam (nem quebram a carga); o golpe só se aguenta com escudo e proteção
  const cc = need.unstoppable ? 0 : 1;
  const heal = need.noheal ? 1 - 0.8 * need.noheal : 1;   // Miasma: a cura rende menos (need.noheal = quanto ele corta)
  // todo chefe bate forte e por muito tempo: sem uma cura de verdade a equipe cai (vale para qualquer chefe)
  score += 3 * sat(heal * s('sustain') + (need.noheal ? 0.5 * s('shield') : 0));
  // (reações de elemento não respondem às provas: num chefe, o efeito só pega de quem tem a função-chave)
  if (need.charge) score += 4 * need.charge * sat(cc * s('interrupt') + (1 - cc) * (s('shield') + 0.5 * s('protect') + 0.4 * heal * s('sustain')));
  if (need.pulse) score += 4 * sat(heal * s('sustain') + (need.noheal ? 0.6 * s('shield') : 0));
  if (need.regen) score += 4 * sat(s('bleed'));
  // carapaça: só a Defesa Reduzida abre (Maldição, Bico Perfurante, Cuspe Ácido)
  if (need.shell) score += 4 * need.shell * sat(s('armor'));
  if (need.enrage) score += 3 * sat(s('calm'));
  // Espinhos: quem bate corpo a corpo apanha de volta; atiradores e dano de longe
  if (need.thorns) score += 4 * sat(s('ranged') * 0.8) - 1.6 * need.thorns * s('melee');
  // Forma Etérea: o dano físico quase não entra; dano elemental
  if (need.ethereal) score += 4 * sat(s('elemDmg') * 0.8) - 1.2 * need.ethereal * s('physDmg');
  if (need.noheal) score += (2 + 2 * need.noheal) * sat(s('cleanse') + 0.5 * s('shield'));
  if (need.silence) score += 3 * sat(s('passiveSustain') + 0.3 * s('ranged'));
  if (need.hunt) score += 3 * sat(s('protect') + 0.6 * s('shield') + 0.4 * s('evasive'));
  // provas da v0.32: a Couraça conta golpes (golpes rápidos); o Ar Tóxico mata devagar (purificar e acabar logo); a Fuga
  // pede velocidade; o Golpe Devastador, provocação e um tanque de muita vida; o Caos, escudos; o Canto dos Ecos, de tudo
  if (need.hitshield) score += 6 * sat(s('rapid') * 0.45);
  if (need.toxic) score += 3 * sat(s('cleanse') + 0.2 * s('rapid') + 0.2 * s('speedy'));
  if (need.flee) score += 4 * sat(s('speedy') * 0.6 + 0.2 * s('ranged'));
  if (need.crush) score += 4 * sat(s('taunt') + 0.15 * Math.max(...P.map((p) => p.bulk)));
  if (need.chaos) score += 4 * sat(s('shield') + 0.5 * s('protect'));
  if (need.summon) score += 2 * sat(heal * s('sustain') + 0.5 * s('shield') + 0.3 * s('interrupt'));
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
// traço principal que quem planeja escolhe para cada função (o mais forte com afinidade: Cuidador no suporte...)
const TRAIT_PREF = {
  support: ['caretaker', 'protector', 'leader', 'resilient', 'patient'],
  tank: ['protector', 'defensive', 'stubborn', 'resilient', 'leader', 'vengeful'],
  striker: ['aggressive', 'hunter', 'reckless', 'vengeful', 'loner', 'stubborn', 'agitated'],
  ranged: ['hunter', 'strategist', 'loner', 'patient', 'cowardly'],
  controller: ['strategist', 'trickster', 'agitated', 'patient'],
};
// Laboratório: em cada parte, a habilidade do leque que mais puxa para a função (no suporte, a cura que mais
// rende na luta: SUSTAIN); traço principal com afinidade, o mais forte que a família tem
function buildFor(m, role) {
  const val = (a) => ((G.BUILD_ROLE[a] || {})[role] || 0) + (role === 'support' ? 2 * (SUSTAIN[BASE(a)] || 0) : 0);
  for (const slot of ['body', 'head', 'arms', 'legs']) {
    const ab = G.SLOT_ABILITY[slot];
    let best = m.abilities[ab], bv = val(best);
    for (const a of G.partPool(m, slot)) { const v = val(a); if (v > bv + 1e-9) { best = a; bv = v; } }
    m.abilities[ab] = best;
  }
  const r = G.monsterRole(m);
  const fam = G.FAMILIES[m.family].traitWeights || {};
  const pick = (TRAIT_PREF[r] || []).find((t) => fam[t] != null && G.TRAITS[t] && G.TRAITS[t].roles.includes(r));
  if (pick && m.traits[0] !== pick) m.traits = [pick];   // (v0.43: um traço natural só)
  return m;
}
function builtAs(m, want) {
  if (want !== 'damage') return buildFor(clone(m), want);
  let best = null, bv = -1;
  for (const r of ['striker', 'ranged', 'controller']) { const b = buildFor(clone(m), r); const v = G.roleScores(b)[r]; if (v > bv) { bv = v; best = b; } }
  return best;
}
const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
// (v0.45) a build de outra função não larga a cura e a proteção que o monstro já tem se ele continua na mesma função (a
// mesma ideia do labCounters): com os leques de 2 por parte, o suporte que "virava dano" continuava suporte e só perdia a
// cura (contra os Espinhos da Dama, a Nascente trocava o Pulso Vital pela Rajada e a equipe caía). Trocar cura por escudo
// continua valendo (contra A Verdade, a Barreira no lugar da Luz Curativa)
const guards = (m) => { const p = profile(m); return p.sustain + p.passiveSustain + p.shield + p.protect; };
const keepHeal = (orig, built) => (G.monsterRole(built) === G.monsterRole(orig) && guards(built) < guards(orig) - 1e-9 ? orig : built);
// ajuste de build da equipe escolhida: tanque/suporte/dano em cada um (6 jeitos), se melhorar a nota
function tuneBuilds(team, need, fixed) {
  if (team.length !== 3) return team;
  let best = team, bs = teamScore(fixed.concat(team), need);
  const roles = ['tank', 'support', 'damage'];
  for (const pm of PERMS) {
    const t = team.map((m, i) => keepHeal(m, builtAs(m, roles[pm[i]])));
    const sc = teamScore(fixed.concat(t), need);
    if (sc > bs) { bs = sc; best = t; }
  }
  return best;
}
// Laboratório com a dica do chefe: quem planeja troca a habilidade de cada parte pela do leque que
// responde ao chefe (controle contra golpe carregado, cura contra onda...), se a nota da equipe melhora
function labCounters(team, need, fixed) {
  let cur = team, bs = teamScore(fixed.concat(cur), need);
  // o ataque básico só muda se o chefe pede Tiro ou Magia (Espinhos, Forma Etérea): senão é ele que sustenta o dano
  const slots = need.thorns || need.ethereal ? ['head', 'legs', 'body', 'arms'] : ['head', 'legs', 'body'];
  for (let i = 0; i < cur.length; i++) {
    for (const slot of slots) {
      const key = G.SLOT_ABILITY[slot];
      for (const a of G.partPool(cur[i], slot)) {
        if (a === cur[i].abilities[key]) continue;
        // não larga a cura/proteção que já tem (sem ela a equipe cai rápido contra qualquer chefe)
        if ((SUSTAIN[BASE(a)] || 0) < (SUSTAIN[BASE(cur[i].abilities[key])] || 0)) continue;
        const m2 = clone(cur[i]);
        m2.abilities[key] = a;
        // mantém a função de cada um (o suporte continua suporte, o tanque continua tanque)
        if (G.monsterRole(m2) !== G.monsterRole(cur[i])) continue;
        const t = cur.slice(); t[i] = m2;
        const sc = teamScore(fixed.concat(t), need);
        if (sc > bs + 1e-9) { bs = sc; cur = t; }
      }
    }
  }
  return cur;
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
    mon = G.generateMonster({ family: sp.family, element: sp.element, level: HUNT ? HUNT_LEVEL : sp.level, biome: sp.biome, rng: G.makeRng(seed * 13 + 7) });
    Object.assign(mon, { name: def.name, size: sp.size, id: 'boss' });
    if (def.model) asCreature(G, mon, def.model);   // criatura única: modelo e kit do chefe
  } else mon = clone(def.mon);
  if (HUNT) { mon.level = HUNT_LEVEL; mon.boss = huntBossSpec(G, C.bosses, def, HUNT_LEVEL); return mon; }   // (v0.33) a caçada
  mon.boss = { hp: def.hp, dmg: def.dmg, cc: def.cc, mechanics: def.mechanics, phases: def.phases };
  if (def.summons && def.summons.length) mon.boss.summons = bossSummonSpecs(G, C.bosses, def);   // (v0.32) Canto dos Ecos
  return mon;
}
function fight(def, team, seed) {
  const a = def.arena && C.arenas[def.arena];
  const arena = a ? { id: a.id, name: a.name, biome: a.biome, bgSeed: a.bgSeed, zones: clone(a.zones), props: clone(a.props) } : null;
  const b = new G.Battle({ teamA: team.map((m) => Object.assign(clone(m), { hpFrac: 1, ko: false })), teamB: [bossFighter(def, seed)], biome: arena ? arena.biome : C.maps[def.map].biome, mode: 'boss', bonds: {}, seed, arena, arenaSeed: arena ? arena.bgSeed : undefined, headless: true });
  G.runToEnd(b);
  return { win: b.winner === 0, time: b.fightTime, timeout: b.endReason === 'time' };
}
// modo 'plan' das regras (sem testar): a melhor equipe pela nota (teamScore); 'plan-sem': sem os iniciais na coleção;
// 'plan-ini': os iniciais ajustados no Laboratório para o chefe
function teamFor(def, mode, dl, s) {
  if (mode === 'plan' && !RULES_ONLY) return releveled(planTeam(def, s), Math.max(1, bossLv(def) + dl));
  // na caçada todo chefe é solo e o jogador já conhece todas as regiões
  const regional = HUNT || def.type === 'regional';
  // a coleção: as regiões até a do chefe (o Boss Global de covil, as 8 do vale; os da v0.32, até a região deles)
  const ch = HUNT ? STORY_MAPS.length - 1 : regional ? Math.max(0, STORY_MAPS.indexOf(def.map)) : STORY_MAPS.includes(def.map) ? STORY_MAPS.indexOf(def.map) : STORY_MAPS.indexOf('santuario');
  const players = regional ? 1 : PLAYERS;
  const per = regional ? 3 : Math.min(3, Math.floor(6 / players));
  const need = needOf(def);
  const rng = G.makeRng(s * 7919 + dl * 131 + (mode === 'rand' || mode === 'starters' ? 0 : 17));
  const team = [];
  for (let p = 0; p < players; p++) {
    const level = Math.max(1, bossLv(def) + dl);
    const pool = makePool(rng, regional ? Math.min(20, 6 + 2 * ch) : 20, level, ch);
    if (mode === 'rand') team.push(...pool.slice(0, per));
    else if (mode === 'starters') team.push(...starters(level, p).slice(0, per));
    else if (mode === 'plan-ini') team.push(...labCounters(tuneBuilds(starters(level, p).slice(0, per), need, team), need, team));
    else {
      // quem planeja olha o que cada monstro da coleção pode virar no Laboratório para este chefe
      const cands = (mode === 'plan-sem' ? [] : starters(level, p)).concat(pool).map((m) => labCounters([m], need, [])[0]);
      team.push(...labCounters(tuneBuilds(bestTeam(cands, per, need, team), need, team), need, team));
    }
  }
  return team;
}
const releveled = (team, level) => team.map((m) => Object.assign(clone(m), { level }));
// Equipe planejada como um jogador faria: monta as opções (a melhor pelas regras, a melhor sem os iniciais e os
// iniciais ajustados no Laboratório), testa cada uma em TRIALS lutas de treino no nível do chefe (sementes que não são
// as da medição) e fica com a que venceu mais (empate: a das regras). A mesma coleção vale para os 3 níveis.
const TRIALS = 4;
const planCache = new Map();
function planTeam(def, s) {
  const key = def.id + ':' + s;
  if (planCache.has(key)) return planCache.get(key);
  const opts = ['plan-rules', 'plan-sem', 'plan-ini'].map((m) => teamFor(def, m, 0, s));
  let best = opts[0], bw = -1;
  for (const t of opts) {
    let w = 0;
    for (let k = 1; k <= TRIALS; k++) if (fight(def, t, s * 7919 * 13 + k * 101 + 3).win) w++;
    if (w > bw) { bw = w; best = t; }
  }
  planCache.set(key, best);
  return best;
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
// --cruzada: quanto os iniciais aparecem nas equipes planejadas e quanto vence, contra cada chefe, a equipe
// planejada para OUTRO chefe do mesmo tipo (no nível deste). Planejar vale quando essa fica bem abaixo da própria.
function crossReport() {
  const all = Object.values(C.bosses).filter((d) => !only.length || only.includes(d.id));
  const starterNames = new Set(Object.values(C.world.starterMons).map((m) => m.name));
  const M = Math.max(4, Math.round(N / 3));
  const teams = {};
  for (const def of Object.values(C.bosses)) teams[def.id] = Array.from({ length: M }, (_, i) => teamFor(def, 'plan', 0, i + 1));
  console.log('\nMatriz cruzada (' + M + ' equipes por chefe): iniciais nas planejadas · equipe planejada para outro chefe, contra este');
  let sumShare = 0, sumCross = 0;
  const famAll = {};
  for (const def of all) {
    const share = teams[def.id].reduce((a, t) => a + t.filter((m) => starterNames.has(m.name)).length / t.length, 0) / M;
    let w = 0, n = 0;
    for (const o of Object.values(C.bosses)) {
      if (o.id === def.id || o.type !== def.type) continue;
      for (let i = 0; i < M; i++) { if (fight(def, teams[o.id][i].map((m) => Object.assign(clone(m), { level: bossLv(def) })), (i + 1) * 104729).win) w++; n++; }
    }
    sumShare += share; sumCross += w / n;
    // raças que mais aparecem nas equipes planejadas para este chefe (cada raça tem poucas funções-chave)
    const fam = {};
    let tot = 0;
    for (const t of teams[def.id]) for (const m of t) { fam[m.family] = (fam[m.family] || 0) + 1; tot++; }
    const top = Object.entries(fam).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([f, c]) => G.FAMILIES[f].plural + ' ' + Math.round(100 * c / tot) + '%').join(', ');
    for (const f in fam) famAll[f] = (famAll[f] || 0) + (fam[f] / tot > 0.15 ? 1 : 0);
    console.log(def.id.padEnd(22) + ('iniciais ' + Math.round(share * 100) + '%').padEnd(16) + ('equipe de outro chefe ' + Math.round(100 * w / n) + '%').padEnd(28) + 'raças: ' + top);
  }
  console.log('média'.padEnd(22) + ('iniciais ' + Math.round(100 * sumShare / all.length) + '%').padEnd(16) + 'equipe de outro chefe ' + Math.round(100 * sumCross / all.length) + '%');
  console.log('chefes em que cada raça passa de 15% das planejadas: ' + Object.entries(famAll).sort((a, b) => b[1] - a[1]).map(([f, c]) => G.FAMILIES[f].plural + ' ' + c).join(', '));
}

const pct = (r) => String(Math.round(r.rate * 100)).padStart(3) + '%';
console.log((HUNT ? 'Caçada aos Soberanos (nível ' + HUNT_LEVEL + ', solo): ' : 'Chefes: ') + N + ' lutas por caso' + (PLAYERS !== 2 && !HUNT ? ' (globais com ' + PLAYERS + ' jogadores)' : '') + '\n');
console.log('chefe'.padEnd(22) + 'tipo'.padEnd(10) + 'nv'.padEnd(4) + 'sem plano: -10  igual  +10    planejada: -10  igual  +10    iniciais   (tempo médio da planejada; derrotas por tempo)');
console.log(' '.repeat(36) + 'alvo:   1%    5%   15%       alvo:  50%   75%   99%');
const sums = [0, 0, 0, 0, 0, 0, 0];
let nb = 0;
for (const def of Object.values(C.bosses)) {
  if (only.length && !only.includes(def.id)) continue;
  const rs = [run(def, 'rand', -10), run(def, 'rand', 0), run(def, 'rand', 10), run(def, 'plan', -10), run(def, 'plan', 0), run(def, 'plan', 10), run(def, 'starters', 0)];
  rs.forEach((r, i) => { sums[i] += r.rate; });
  nb++;
  console.log(def.id.padEnd(22) + def.type.padEnd(10) + String(bossLv(def)).padEnd(4) + '         ' + rs.slice(0, 3).map(pct).join('  ') + '               ' + rs.slice(3, 6).map(pct).join('  ') + '    ' + pct(rs[6]) +
    '        (' + rs.slice(3, 6).map((r) => Math.round(r.time) + 's' + (r.to ? '; ' + r.to : '')).join(' · ') + ')');
}
if (nb > 1) console.log('média'.padEnd(36) + '         ' + sums.slice(0, 3).map((v) => pct({ rate: v / nb })).join('  ') + '               ' + sums.slice(3, 6).map((v) => pct({ rate: v / nb })).join('  ') + '    ' + pct({ rate: sums[6] / nb }));
if (CROSS) crossReport();
