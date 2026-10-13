// =============================================================
// Testes das regras do documento de design (Node, sem navegador).
// Uso:  node tools/test.js
// =============================================================
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
for (const f of ['js/util.js', 'js/data/elements.js', 'js/data/traits.js', 'js/data/abilities.js', 'js/data/families.js', 'js/data/racial.js',
  'js/data/biomes.js', 'js/data/items.js', 'js/data/abtext.js', 'js/data/bosses.js', 'js/data/world.js', 'js/data/avatar.js', 'js/data/jobs.js', 'js/data/events.js', 'js/monster.js', 'js/battle.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
}

let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FALHA ' + name + (info ? '  -> ' + info : '')); }
}
function section(t) { console.log('\n' + t); }
// testes que esperam (promessas): rodam depois das outras seções e o resultado só sai quando terminam
const later = [];

// Monta uma batalha "limpa" (sem objetos/zonas) para testar mecânicas isoladas
function arena(A, B, extra = {}) {
  const b = new Battle(Object.assign({ teamA: A, teamB: B, biome: 'forest', seed: 1, headless: true, introTime: 0 }, extra));
  b.props = []; b.zones = [];
  b.state = 'running';
  return b;
}
function mon(opts) { return generateMonster(Object.assign({ level: 10, rng: makeRng(opts.seed || 7) }, opts)); }

// -------------------------------------------------------------
section('Biologia: 11 famílias com 5 corpos, 5 cabeças, 5 braços, 5 pernas e 4 partes especiais');
check('11 famílias', FAMILY_IDS.length === 11, FAMILY_IDS.join(','));
for (const id of FAMILY_IDS) {
  const p = FAMILIES[id].parts;
  const ok = p.body.length === 5 && p.head.length === 5 && p.arms.length === 5 && p.legs.length === 5 && p.special.length === 4;
  const els = new Set(p.special.map((s) => s.element));
  check(`${id}: 5/5/5/5/4 partes e 4 elementos nas especiais`, ok && els.size === 4);
  const pools = ['body', 'head', 'arms', 'legs'].every((slot) => p[slot].every((part) => part.pool.length >= 1 && part.pool.every((a) => ABILITIES[a])));
  check(`${id}: todo leque de habilidade existe`, pools);
  const slotsOk = p.arms.every((x) => x.pool.every((a) => ABILITIES[a].slot === 'basic')) && p.body.every((x) => x.pool.every((a) => ABILITIES[a].slot === 'passive'))
    && p.head.every((x) => x.pool.every((a) => ABILITIES[a].slot === 'special')) && p.legs.every((x) => x.pool.every((a) => ABILITIES[a].slot === 'special'));
  check(`${id}: braços=básico, corpo=passiva, cabeça/pernas=especiais`, slotsOk);
}

section('Geração: mesma biologia pode gerar habilidades e atributos diferentes');
{
  const seen = new Set(), stats = new Set();
  for (let i = 0; i < 60; i++) {
    const m = generateMonster({ family: 'fish', element: 'water', parts: { body: 0, head: 0, arms: 0, legs: 0 }, level: 5, rng: makeRng(100 + i) });
    seen.add(JSON.stringify(m.abilities));
    stats.add(Math.round(m.baseStats.hp));
  }
  check('habilidades variam com a mesma biologia', seen.size > 1, seen.size + ' combinações');
  check('atributos variam com a mesma biologia', stats.size > 10, stats.size + ' valores de vida');
}

section('Atributos: nunca passam do teto da família (ex. do documento: teto 50%, +0,25%/nível => nível 1 no máx. 25%)');
{
  const d = familyStatDef('mythic', 'def');
  check('Criatura Mítica: teto de Defesa 50% e +0,25%/nível', Math.abs(d.cap - 0.5) < 1e-9 && Math.abs(d.growth - 0.0025) < 1e-9);
  let maxL1 = 0, violations = 0;
  for (let i = 0; i < 3000; i++) {
    const m = generateMonster({ family: FAMILY_IDS[i % 11], level: 1, rng: makeRng(5000 + i) });
    const s1 = computeStats(m, 1), s100 = computeStats(m, 100);
    for (const k of STAT_KEYS) {
      const fd = familyStatDef(m.family, k);
      if (s1[k] > fd.cap + 1e-9 || s100[k] > fd.cap + 1e-9) violations++;
      if (s1[k] > fd.cap - fd.growth * MAX_LEVEL + 1e-9) violations++;
    }
    if (m.family === 'mythic') maxL1 = Math.max(maxL1, computeStats(m, 1).def);
  }
  check('nenhum atributo acima do teto (3000 monstros, níveis 1 e 100)', violations === 0, violations + ' violações');
  check('Mítica nível 1: Defesa ≤ 25%', maxL1 <= 0.25 + 1e-9, (maxL1 * 100).toFixed(2) + '%');
  const m = mon({ family: 'canine' });
  const a = computeStats(m, 10), b = computeStats(m, 11);
  check('subir de nível melhora os atributos', STAT_KEYS.every((k) => b[k] >= a[k]) && b.hp > a.hp);
}

section('Tamanho e peso');
{
  let corr = 0;
  const arr = [];
  for (let i = 0; i < 400; i++) arr.push(generateMonster({ family: 'reptile', level: 1, rng: makeRng(9000 + i) }));
  const small = arr.filter((m) => m.size < 1.0), big = arr.filter((m) => m.size > 1.2);
  const avgW = (l) => l.reduce((s, m) => s + m.weight, 0) / l.length;
  check('maior => mais pesado (média)', avgW(big) > avgW(small), avgW(small).toFixed(1) + ' kg vs ' + avgW(big).toFixed(1) + ' kg');
  const A = mon({ family: 'canine', seed: 1 }), B = mon({ family: 'canine', seed: 2 });
  const bt = arena([A], [B]);
  const [fa, fb] = bt.fighters;
  fa.size = 1.0; fb.size = 1.0; const c1 = bt.critChance(fa, fb);
  fb.size = 1.5; const c2 = bt.critChance(fa, fb);
  fa.size = 1.5; fb.size = 1.0; const c3 = bt.critChance(fa, fb);
  check('alvo maior recebe mais crítico', c2 > c1);
  check('atacante maior causa mais crítico', c3 > c1);
  corr = 1; void corr;
}

section('Spawn por local (regras do documento)');
{
  let fireFishRiver = 0, fishMountain = 0, fishRiver = 0, waterFishRiver = 0;
  const rng = makeRng(42);
  for (let i = 0; i < 20000; i++) {
    const r = generateWild('river', rng);
    if (r.family === 'fish') { fishRiver++; if (r.element === 'fire') fireFishRiver++; if (r.element === 'water') waterFishRiver++; }
    const m = generateWild('mountain', rng);
    if (m.family === 'fish') fishMountain++;
  }
  check('peixe de fogo nunca aparece no rio', fireFishRiver === 0, fireFishRiver + ' casos');
  check('nenhum peixe aparece na montanha', fishMountain === 0, fishMountain + ' casos');
  check('peixe de água é o mais comum no rio', waterFishRiver / fishRiver > 0.6, (waterFishRiver / fishRiver * 100).toFixed(1) + '% dos peixes');
}

section('Raridade: Criaturas Míticas e Deuses bem mais raros');
{
  const w = spawnWeights({ canine: 10, humanoid: 10, mythic: 10, god: 10 });
  check('peso de aparecimento multiplicado pela raridade (comum 1, incomum 0,75, rara 0,2, lendária 0,05)',
    w.canine === 10 && w.humanoid === 7.5 && Math.abs(w.mythic - 2) < 1e-9 && Math.abs(w.god - 0.5) < 1e-9, JSON.stringify(w));
  const rng = makeRng(77);
  const raw = BIOMES.sanctuary.spawns, tot = Object.values(raw).reduce((a, b) => a + b, 0);
  const count = { mythic: 0, god: 0 };
  const N = 20000;
  for (let i = 0; i < N; i++) { const m = generateWild('sanctuary', rng); if (count[m.family] != null) count[m.family]++; }
  check('no Santuário, Criaturas Míticas saem bem menos que o peso do local (' + Math.round(raw.mythic / tot * 100) + '% sem raridade)', count.mythic / N < raw.mythic / tot * 0.5, (count.mythic / N * 100).toFixed(1) + '%');
  check('... e Deuses são os mais raros de todos (menos de 2%)', count.god / N < 0.02 && count.god < count.mythic, (count.god / N * 100).toFixed(2) + '%');
}

section('Treinadores das regiões avançadas montam a equipe com estratégia');
{
  const gen = (rng) => (i) => generateMonster({ family: ['reptile', 'canine', 'humanoid'][i], level: 20, rng });
  // um candidato por vaga: a mesma equipe sorteada de sempre
  const a = planTeam(3, 1, gen(makeRng(5))), r = makeRng(5), b = [0, 1, 2].map((i) => gen(r)(i));
  check('com 1 candidato por vaga, a equipe é a sorteada de sempre', a.every((m, i) => m.name === b[i].name && JSON.stringify(m.parts) === JSON.stringify(b[i].parts)));
  let fullPlan = 0, fullRand = 0, sPlan = 0, sRand = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const p = planTeam(3, TRAINER_PLAN[3], gen(makeRng(seed))), q = planTeam(3, 1, gen(makeRng(seed)));
    if (teamSynergy(p).formation === 'full') fullPlan++;
    if (teamSynergy(q).formation === 'full') fullRand++;
    sPlan += teamPlanScore(p); sRand += teamPlanScore(q);
  }
  check('equipes planejadas têm Formação Completa bem mais vezes', fullPlan >= 25 && fullPlan > fullRand * 2, fullPlan + ' x ' + fullRand + ' em 30');
  check('e nota de estratégia maior', sPlan > sRand * 1.3, sPlan.toFixed(1) + ' x ' + sRand.toFixed(1));
  const same = planTeam(3, 5, gen(makeRng(9))), again = planTeam(3, 5, gen(makeRng(9)));
  check('mesma semente, mesma equipe (o treinador é sempre o mesmo)', same.every((m, i) => m.name === again[i].name && JSON.stringify(m.traits) === JSON.stringify(again[i].traits)));
  const m = generateMonster({ family: 'reptile', parts: { body: 1, head: 0, arms: 0, legs: 0 }, traits: ['aggressive'], level: 10, rng: makeRng(3) });
  Object.assign(m.abilities, { basic: 'punch', passive: 'guardian', special1: 'breath', special2: 'guardAlly' });   // build de tanque
  withAffinityTrait(m);
  check('o traço principal passa a combinar com a função da build (Tanque)', monsterRole(m) === 'tank' && hasAffinity(m.traits, 'tank'), m.traits.join());
  const t0 = generateTrainerTeam('forest', 1), t3 = generateTrainerTeam('sanctuary', 2);
  check('treinador gerado: equipe válida no começo e no fim do jogo', t0.length === 2 && t3.length === 3 && t3.every((x) => hasAffinity(x.traits, monsterRole(x)) || !Object.keys(FAMILIES[x.family].traitWeights).some((t) => TRAITS[t].roles.includes(monsterRole(x)))));
}

section('Energia, conjuração e ataque básico');
{
  const A = mon({ family: 'canine', seed: 3 }), B = mon({ family: 'reptile', seed: 4 });
  const bt = arena([A], [B]);
  const [fa, fb] = bt.fighters;
  fa.x = 200; fa.y = 200; fb.x = 200 + fa.radius + fb.radius + 2; fb.y = 200;
  fa.energy = 50; fa.target = fb; fa.basicCd = 0;
  const cost = fa.basic.cost;
  bt.doBasic(fa, fb);
  check('ataque básico consome energia', Math.abs(fa.energy - (50 - cost)) < 1e-9, 'custo ' + cost);
  const ab = { cast: 2 };
  fa.base.castSpd = 0.5;
  check('Vel. de conjuração 50%: 2s viram 1s', Math.abs(bt.castTime(fa, ab) - 1) < 1e-9);
  // (sem pensar nem atacar neste passo: só a recarga)
  fb.aiT = 99; fb.intent = null; fb.basicCd = 99;
  const e0 = fb.energy;
  bt.stepFighter(fb, 1);
  check('energia sobe com o tempo (energia por segundo)', fb.energy > e0);
}

section('Reações elementais (documento)');
function reactionCase(attEl, markId) {
  const A = mon({ family: 'elemental', element: attEl, seed: 11 }), B = mon({ family: 'reptile', element: 'earth', seed: 12 });
  const bt = arena([A], [B]);
  const [fa, fb] = bt.fighters;
  fb.mods = {}; // sem passivas interferindo
  fb.hp = fb.maxHp = 100000;
  if (markId) bt.addStatus(fb, markId, 5);
  const before = fb.hp;
  const dmg = bt.dealDamage(fa, fb, 100, { type: 'elemental', element: attEl });
  return { bt, fb, dealt: before - fb.hp, dmg };
}
{
  const plain = reactionCase('electric', null);
  const wet = reactionCase('electric', 'wet');
  check('Eletricidade em Molhado: dano dobra', Math.abs(wet.dealt / plain.dealt - 2) < 0.01, (wet.dealt / plain.dealt).toFixed(2) + 'x');
  check('Eletricidade em Molhado: consome a marca', !wet.bt.hasStatus(wet.fb, 'wet'));
  const steam = reactionCase('fire', 'wet');
  check('Fogo em Molhado: Cansado', !!steam.bt.hasStatus(steam.fb, 'tired'));
  const fireOnly = reactionCase('fire', null);
  const magma = reactionCase('fire', 'earthed');
  const burn = magma.bt.hasStatus(magma.fb, 'burning');
  check('Fogo em Terra: sem dano imediato, vira queimadura', magma.dealt === 0 && !!burn);
  check('Fogo em Terra: dano total dobra ao longo de 4s', burn && Math.abs(burn.dps * burn.dur / fireOnly.dealt - 2) < 0.01 && Math.abs(burn.dur - 4) < 1e-9,
    burn ? (burn.dps * burn.dur / fireOnly.dealt).toFixed(2) + 'x em ' + burn.dur + 's' : '');
  // a queimadura é aplicada de fato em 4s
  if (burn) {
    const hp0 = magma.fb.hp;
    for (let i = 0; i < 4.2 / SIM_DT; i++) magma.bt.updateStatuses(magma.fb, SIM_DT);
    check('queimadura aplica o total em 4s', Math.abs((hp0 - magma.fb.hp) / fireOnly.dealt - 2) < 0.05, ((hp0 - magma.fb.hp) / fireOnly.dealt).toFixed(2) + 'x');
  }
  const pet = reactionCase('water', 'earthed');
  check('Água em Terra: Petrificado', !!pet.bt.hasStatus(pet.fb, 'petrified'));
  const sil = reactionCase('fire', 'charged');
  check('Fogo em Eletrizado: Silenciado', !!sil.bt.hasStatus(sil.fb, 'silenced'));
  const frac = reactionCase('electric', 'earthed');
  check('Eletricidade em Terra: defesas reduzidas', !!frac.bt.hasStatus(frac.fb, 'armorBreak'));
  const water = reactionCase('water', null);
  check('golpe de Água aplica Molhado', !!water.bt.hasStatus(water.fb, 'wet'));
  const earth = reactionCase('earth', null);
  check('golpe de Terra aplica Enlameado', !!earth.bt.hasStatus(earth.fb, 'earthed'));
  const elec = reactionCase('electric', null);
  check('golpe de Eletricidade aplica Eletrizado', !!elec.bt.hasStatus(elec.fb, 'charged'));
  // elemento não dá vantagem de tipo: mesmo dano elemental contra qualquer elemento
  const vsW = (() => { const A = mon({ family: 'elemental', element: 'fire', seed: 21 }), B = mon({ family: 'reptile', element: 'water', seed: 22 }); const bt = arena([A], [B]); const fb = bt.fighters[1]; fb.mods = {}; fb.base.edef = 0; fb.hp = fb.maxHp = 1e5; bt.dealDamage(bt.fighters[0], fb, 100, { type: 'elemental', element: 'fire' }); return 1e5 - fb.hp; })();
  const vsE = (() => { const A = mon({ family: 'elemental', element: 'fire', seed: 21 }), B = mon({ family: 'reptile', element: 'earth', seed: 22 }); const bt = arena([A], [B]); const fb = bt.fighters[1]; fb.mods = {}; fb.base.edef = 0; fb.hp = fb.maxHp = 1e5; bt.dealDamage(bt.fighters[0], fb, 100, { type: 'elemental', element: 'fire' }); return 1e5 - fb.hp; })();
  check('sem vantagem de tipo entre elementos', Math.abs(vsW - vsE) < 1e-6, vsW.toFixed(1) + ' vs ' + vsE.toFixed(1));
}

section('Silêncio impede especiais; petrificado não age');
{
  const A = mon({ family: 'canine', seed: 31 }), B = mon({ family: 'canine', seed: 32 });
  const bt = arena([A], [B]);
  const [fa, fb] = bt.fighters;
  fa.x = 200; fa.y = 200; fb.x = 205 + fa.radius + fb.radius; fb.y = 200;
  bt.addStatus(fa, 'silenced', 3);
  fa.energy = 100; fa.target = fb; fa.intent = fa.specials[0]; fa.basicCd = 99;
  bt.tryAct(fa);
  check('Silenciado não conjura especial', !fa.cast);
  bt.removeStatus(fa, 'silenced');
  bt.addStatus(fa, 'petrified', 2);
  const x0 = fa.x;
  fa.energy = 100;
  bt.stepFighter(fa, 0.2);
  check('Petrificado não se move nem conjura', !fa.cast && Math.abs(fa.x - x0) < 1e-6);
}

section('Nocaute, revive e vínculos');
{
  const A1 = mon({ family: 'canine', seed: 41 }), A2 = mon({ family: 'feline', seed: 42 }), B = mon({ family: 'reptile', seed: 43 });
  const key = A1.id < A2.id ? A1.id + '|' + A2.id : A2.id + '|' + A1.id;
  const bt = arena([A1, A2], [B], { bonds: { [key]: 'lovers' } });
  const [f1, f2] = bt.fighters;
  bt.dealDamage(null, f1, f1.maxHp * 2, { type: 'true' });
  check('vida 0 => nocauteado', f1.ko);
  check('Apaixonados: o parceiro se enfurece', !!bt.hasStatus(f2, 'enraged'));
  bt.revive(f1, 0.35);
  check('nocauteado pode ser revivido', !f1.ko && Math.abs(f1.hp - f1.maxHp * 0.35) < 1e-6);
  check('Companheiros: chance de ataque conjunto 5x maior', Math.abs(BOND_TUNING.jointCompanionMult - 5) < 1e-9);
}

section('Peso e Força nos empurrões');
{
  const A = mon({ family: 'canine', seed: 51 }), B = mon({ family: 'canine', seed: 52 });
  const bt = arena([A], [B]);
  const [fa, fb] = bt.fighters;
  fb.base.weight = 30; fb.kx = 0; bt.knockback(fa, fb, 100, fb.x - 10, fb.y); const light = Math.abs(fb.kx);
  fb.base.weight = 200; fb.kx = 0; bt.knockback(fa, fb, 100, fb.x - 10, fb.y); const heavy = Math.abs(fb.kx);
  check('alvo mais pesado é empurrado menos', heavy < light, light.toFixed(0) + ' vs ' + heavy.toFixed(0));
  fb.base.weight = 50; fb.kx = 0; fa.base.str = 10; bt.knockback(fa, fb, 100, fb.x - 10, fb.y); const weak = Math.abs(fb.kx);
  fb.kx = 0; fa.base.str = 60; bt.knockback(fa, fb, 100, fb.x - 10, fb.y); const strong = Math.abs(fb.kx);
  check('mais Força empurra mais', strong > weak, weak.toFixed(0) + ' vs ' + strong.toFixed(0));
  // as fichas usam a mesma conta do motor: empurrão (sem bater em nada), puxão e arremesso em px
  const fresh = () => { fb.tfx = {}; fb.mods = {}; fb.statuses = []; fb.action = null; fb.x = 240; fb.y = 200; fb.kx = 0; fb.ky = 0; fb.vx = 0; fb.vy = 0; fa.x = 180; fa.y = 200; };
  fresh(); fb.base.weight = 50; fa.base.str = 24;
  bt.knockback(fa, fb, 110, fa.x, fa.y);
  let x0 = fb.x;
  for (let i = 0; i < 400; i++) bt.physics(fb, SIM_DT, false);
  check('ficha = motor: empurrão (força 110, Força 24, alvo de 50 kg) anda knockDistance px', Math.abs((fb.x - x0) - knockDistance(110, 24, 50)) < 0.01, (fb.x - x0).toFixed(2) + ' vs ' + knockDistance(110, 24, 50).toFixed(2));
  fresh(); fb.base.weight = 120;
  fb.kx = 0; bt.applyHitFx(fa, fb, { hit: { pull: 26 } }, {}, 0);
  x0 = fb.x;
  for (let i = 0; i < 400; i++) bt.physics(fb, SIM_DT, false);
  check('ficha = motor: puxão 26 anda pullDistance px (sem depender do peso)', Math.abs((x0 - fb.x) - pullDistance(26)) < 0.01, (x0 - fb.x).toFixed(2) + ' vs ' + pullDistance(26).toFixed(2));
  fresh(); fb.base.weight = 50; fa.x = fb.x - fa.radius - fb.radius - 2;
  bt.grabThrow(fa, fb, ABILITIES.grabThrow, {});
  const th = fb.action;
  check('ficha = motor: arremesso (Força 24, alvo de 50 kg) vai throwDistance px', th && th.type === 'thrown' && Math.abs(dhypot(th.tx - th.fx, th.ty - th.fy) - throwDistance(24, 50)) < 0.01,
    th ? dhypot(th.tx - th.fx, th.ty - th.fy).toFixed(2) + ' vs ' + throwDistance(24, 50).toFixed(2) : 'sem arremesso');
  check('corpo: raio de 8,5 + 5 × tamanho', fa.radius === bodyRadius(fa.size) && Math.abs(bodyRadius(1) - 13.5) < 1e-9);
}

section('Controle repetido vale menos (retornos decrescentes)');
{
  const A = mon({ family: 'canine', seed: 91 }), B = mon({ family: 'canine', seed: 92 });
  const bt = arena([A], [B]);
  const [fa, fb] = bt.fighters;
  fb.mods = {}; fb.tfx = {}; fa.mods = {};
  const s1 = bt.addStatus(fb, 'stunned', 1, null, fa);
  check('primeiro atordoamento pega', !!s1 && Math.abs(s1.dur - 1) < 1e-9);
  check('atordoado não é atordoado de novo (não se renova)', !bt.addStatus(fb, 'stunned', 2, null, fa) && Math.abs(bt.hasStatus(fb, 'stunned').dur - 1) < 1e-9);
  for (let t = 0; t < 3; t += SIM_DT) { bt.time += SIM_DT; bt.updateStatuses(fb, SIM_DT); }
  check('logo depois de acabar, imune a controle forte (petrificar também)', !bt.isCC(fb) && !bt.addStatus(fb, 'petrified', 1, null, fa));
  bt.time += 1.1;
  check('passados 3 s, o controle pega de novo', !!bt.addStatus(fb, 'stunned', 0.5, null, fa));
  const durs = [];
  for (let i = 0; i < 4; i++) { const s = bt.addStatus(fb, 'slowed', 2, null, null); durs.push(s ? Math.round(s.dur * 100) / 100 : 0); bt.removeStatus(fb, 'slowed'); }
  check('lentidão repetida: inteira, metade, um quarto, nada', durs.join() === '2,1,0.5,0', durs.join());
  // chefe: fora do golpe carregado resiste a controle (controle não é resposta para tudo); na carga, o controle
  // quebra o golpe e atordoa um instante; depois fica imune mais tempo (janela de 6 s), mas a carga ainda quebra
  const Bm = mon({ family: 'reptile', seed: 94 });
  Bm.boss = { hp: 5, dmg: 1, cc: 0, mechanics: [{ type: 'charge', every: 10, cast: 3, power: 0.5, first: 50 }] };
  const bb = arena([mon({ family: 'canine', seed: 93 })], [Bm], { mode: 'boss' });
  const [pa, boss] = bb.fighters;
  pa.mods = {};
  boss.mods = Object.assign({}, boss.mods, { noArmorBreak: true });   // Couraça: no chefe, a Defesa Reduzida pega mesmo assim
  check('fora da carga o chefe resiste a atordoar, silenciar, petrificar e enraizar', !bb.addStatus(boss, 'stunned', 1, null, pa) && !bb.addStatus(boss, 'silenced', 1, null, pa)
    && !bb.addStatus(boss, 'petrified', 1, null, pa) && !bb.addStatus(boss, 'rooted', 1, null, pa) && !bb.isCC(boss));
  check('... mas efeitos negativos pegam (lentidão, Defesa Reduzida)', !!bb.addStatus(boss, 'slowed', 1, null, pa) && !!bb.addStatus(boss, 'armorBreak', 1, null, pa));
  bb.removeStatus(boss, 'armorBreak');
  bb.startCast(boss, boss.boss.mechs[0].ab, boss, 'special', { noEnergy: true });
  check('chefe carregando o golpe', !!(boss.cast && boss.cast.ab.bossMove));
  // o "interromper" do Rugido não quebra a carga: só controle de verdade, de qualquer monstro
  const roar = Object.assign({}, ABILITIES.roar, { apply: null, crit: null });
  bb.applyAbilityHit(pa, boss, roar, { noCrit: true });
  check('na carga, Rugido (interromper) não quebra o golpe do chefe', !!(boss.cast && boss.cast.ab.bossMove));
  pa.keys = [];
  bb.addStatus(boss, 'stunned', 1, null, pa);
  check('na carga, o controle de qualquer monstro quebra o golpe e atordoa um instante', !boss.cast && bb.isCC(boss));
  for (let t = 0; t < 1.05; t += SIM_DT) { bb.time += SIM_DT; bb.updateStatuses(boss, SIM_DT); }
  bb.time += 4;
  bb.startCast(boss, boss.boss.mechs[0].ab, boss, 'special', { noEnergy: true });
  bb.addStatus(boss, 'stunned', 1, null, pa);
  check('5 s depois (janela de 6 s), o controle ainda quebra a carga, sem atordoar', !boss.cast && !bb.isCC(boss));
}

section('Provas dos chefes: Espinhos, Forma Etérea, Miasma, Silêncio, Imparável e Caçada');
{
  const mkBoss = (mechanics) => { const m = mon({ family: 'reptile', seed: 131 }); m.boss = { hp: 5, dmg: 1, cc: 0, mechanics }; return m; };
  const duel = (mechanics, team) => {
    const bb = arena(team || [mon({ family: 'canine', seed: 132 }), mon({ family: 'canine', seed: 133 })], [mkBoss(mechanics)], { mode: 'boss' });
    const boss = bb.fighters.find((f) => f.boss);
    boss.mods = Object.assign({}, boss.mods, { ignorePhys: 0, thorns: 0 });
    return { bb, boss, mine: bb.fighters.filter((f) => f.side === 0) };
  };
  const run = (D, secs) => { for (let t = 0; t < secs; t += SIM_DT) { D.bb.time += SIM_DT; D.bb.stepBoss(D.boss, SIM_DT); } };
  // Espinhos: só o golpe corpo a corpo volta
  {
    const D = duel([{ type: 'thorns', power: 0.5 }]), pa = D.mine[0];
    pa.shield = 0;
    const h0 = pa.hp; D.bb.dealDamage(pa, D.boss, 20, { type: 'physical', melee: true });
    const back = h0 - pa.hp, h1 = pa.hp;
    D.bb.dealDamage(pa, D.boss, 20, { type: 'physical' });
    check('Espinhos: o golpe corpo a corpo volta para quem bate; o de longe, não', back > 0 && pa.hp === h1, back.toFixed(2));
  }
  // Forma Etérea: físico cai, elemental entra inteiro (mesmo chefe com e sem a prova)
  {
    const hit = (mechs, type) => { const D = duel(mechs), h = D.boss.hp; D.bb.dealDamage(D.mine[0], D.boss, 20, { type }); return h - D.boss.hp; };
    const rp = hit([{ type: 'ethereal', power: 0.6 }], 'physical') / hit([], 'physical'), re = hit([{ type: 'ethereal', power: 0.6 }], 'elemental') / hit([], 'elemental');
    check('Forma Etérea: dano físico cai 60%, o elemental entra inteiro', Math.abs(rp - 0.4) < 1e-6 && Math.abs(re - 1) < 1e-6, rp.toFixed(3) + ' / ' + re.toFixed(3));
  }
  // Miasma: Ferida Profunda mais forte na equipe toda (a comum continua em 50%)
  {
    const D = duel([{ type: 'noheal', every: 10, dur: 6, power: 0.75, first: 0.5 }]);
    const m0 = D.bb.healTakenMult(D.mine[0]);
    run(D, 0.6);
    check('Miasma: a equipe toda fica com Ferida Profunda e recebe 75% menos cura', D.mine.every((f) => D.bb.hasStatus(f, 'grievous')) && Math.abs(D.bb.healTakenMult(D.mine[0]) / m0 - 0.25) < 1e-6,
      (D.bb.healTakenMult(D.mine[0]) / m0).toFixed(3));
    const E = duel([]), n0 = E.bb.healTakenMult(E.mine[0]);
    E.bb.addStatus(E.mine[0], 'grievous', 3, null, E.boss);
    check('... a Ferida Profunda comum continua na força normal (' + Math.round((1 - STATUS_TUNING.grievous.heal) * 100) + '% menos cura)', Math.abs(E.bb.healTakenMult(E.mine[0]) / n0 - STATUS_TUNING.grievous.heal) < 1e-6);
  }
  // Silêncio: a equipe toda sem especiais
  {
    const D = duel([{ type: 'silence', every: 10, dur: 2, first: 0.5 }]);
    run(D, 0.6);
    check('Silêncio: a equipe toda fica silenciada', D.mine.every((f) => D.bb.hasStatus(f, 'silenced')));
  }
  // Imparável: controles não pegam nem quebram o golpe carregado; efeitos negativos pegam
  {
    const D = duel([{ type: 'unstoppable' }, { type: 'charge', every: 10, cast: 3, power: 0.5, first: 50 }]), pa = D.mine[0];
    pa.keys = ['paralisia', 'quebra'];
    check('Imparável: atordoar, petrificar, enraizar e silenciar não pegam', !D.bb.addStatus(D.boss, 'stunned', 1, null, pa) && !D.bb.addStatus(D.boss, 'petrified', 1, null, pa)
      && !D.bb.addStatus(D.boss, 'rooted', 1, null, pa) && !D.bb.addStatus(D.boss, 'silenced', 1, null, pa));
    D.bb.startCast(D.boss, D.boss.boss.mechs.find((m) => m.type === 'charge').ab, D.boss, 'special', { noEnergy: true });
    D.bb.addStatus(D.boss, 'stunned', 1, null, pa); D.bb.addStatus(D.boss, 'stunned', 1, null, pa);
    check('... nem quebram o golpe carregado', !!(D.boss.cast && D.boss.cast.ab.bossMove));
    check('... mas Defesa Reduzida pega (abre a carapaça)', !!D.bb.addStatus(D.boss, 'armorBreak', 2, null, pa));
  }
  // Regeneração: só Ferimentos cortam (sangrar ou envenenar); queimar não
  {
    const D = duel([{ type: 'regen', power: 0.02 }]), pa = D.mine[0];
    D.boss.hp = D.boss.maxHp * 0.5;
    D.bb.addStatus(D.boss, 'burning', 3, { dps: 0, src: pa }, pa);
    let h0 = D.boss.hp;
    run(D, 0.5);
    check('Regeneração: queimando, o chefe continua se curando', D.boss.hp > h0);
    D.bb.removeStatus(D.boss, 'burning');
    pa.keys = [];
    check('... sangramento pega no chefe vindo de qualquer monstro', !!D.bb.addStatus(D.boss, 'bleeding', 3, { src: pa, quiet: true }, pa));
    h0 = D.boss.hp;
    run(D, 0.5);
    check('... e sangrando ele não se cura', D.boss.hp <= h0 + 1e-9);
  }
  // todo monstro aplica efeito de prova no chefe (fora da carga, controle continua não pegando)
  {
    const D = duel([]), pa = D.mine[0];
    const soft = ['bleeding', 'poisoned', 'grievous', 'armorBreak', 'weakened', 'tired'];
    const bad = [];
    pa.keys = [];
    for (const id of soft) {
      if (!D.bb.addStatus(D.boss, id, 2, { quiet: true, src: pa }, pa)) bad.push(id);
      D.bb.removeStatus(D.boss, id);
    }
    check('efeito de prova pega no chefe vindo de qualquer monstro (' + soft.join(', ') + ')', !bad.length, bad.join('; '));
    check('... e fora da carga o controle continua não pegando', !D.bb.addStatus(D.boss, 'stunned', 1, { quiet: true }, pa));
  }
  // Caçada: salta no mais ferido (Provocar não segura) e golpeia
  {
    const D = duel([{ type: 'hunt', every: 10, cast: 0.5, power: 0.4, first: 1 }], [mon({ family: 'canine', seed: 141 }), mon({ family: 'canine', seed: 142 }), mon({ family: 'canine', seed: 143 })]);
    const prey = D.mine[2];
    // o tanque (provocando) está mais ferido em proporção; a presa é quem tem menos vida em pontos
    D.mine[0].hp = D.mine[0].maxHp * 0.3;
    prey.hp = Math.min(D.mine[0].hp, D.mine[1].hp) * 0.8;
    D.bb.addStatus(D.boss, 'taunted', 5, { src: D.mine[0] }, D.mine[0]);
    run(D, 1.1);
    check('Caçada: mira o monstro com menos vida, mesmo provocado', !!D.boss.cast && D.boss.cast.tgt === prey && D.boss.cast.ab.kind === 'bossHunt');
    const h = prey.hp;
    for (let t = 0; t < 0.8 && D.boss.cast; t += SIM_DT) D.bb.update(SIM_DT);
    check('... salta até a presa e a golpeia', prey.hp < h && dhypot(D.boss.x - prey.x, D.boss.y - prey.y) < 90, (h - prey.hp).toFixed(1) + ' de dano');
  }
}

section('Provas dos chefes da v0.32 (pedidas pelo dono do jogo): Couraça de golpes, Ar Tóxico e Fuga, Golpe Devastador, Canto dos Ecos e Caos');
{
  const mkBoss = (mechanics, extra) => { const m = mon({ family: 'reptile', seed: 151 }); m.boss = Object.assign({ hp: 5, dmg: 1, cc: 0, mechanics }, extra || {}); return m; };
  const duel = (mechanics, team, extra) => {
    const bb = arena(team || [mon({ family: 'canine', seed: 152 }), mon({ family: 'canine', seed: 153 }), mon({ family: 'canine', seed: 154 })], [mkBoss(mechanics, extra)], { mode: 'boss' });
    const boss = bb.fighters.find((f) => f.boss);
    boss.mods = Object.assign({}, boss.mods, { ignorePhys: 0, thorns: 0 });
    return { bb, boss, mine: bb.fighters.filter((f) => f.side === 0) };
  };
  const run = (D, secs) => { for (let t = 0; t < secs; t += SIM_DT) { D.bb.time += SIM_DT; D.bb.stepBoss(D.boss, SIM_DT); } };
  // 1) Couraça de golpes: segura o dano, conta acertos (não dano); quebrada, atordoa; sem quebrar, a nevasca
  {
    const D = duel([{ type: 'hitshield', every: 20, hits: 5, dur: 4, first: 1 }]), [pa, pb] = D.mine, B = D.boss.boss.hitshield;
    run(D, 1.05);
    check('Couraça: ergue na hora marcada', B.on && B.n === 0);
    const h0 = D.boss.hp;
    D.bb.dealDamage(pa, D.boss, 500, { type: 'physical' }); D.bb.dealDamage(pb, D.boss, 1, { type: 'elemental', element: 'fire' });
    D.bb.dealDamage(pa, D.boss, 50, { type: 'true', dot: true });
    check('... segura todo o dano e conta acertos, não dano (o dano ao longo do tempo não conta)', D.boss.hp === h0 && B.n === 2, B.n + ' acertos');
    for (let i = 0; i < 3; i++) D.bb.dealDamage(pb, D.boss, 1, { type: 'physical' });
    check('... no 5º acerto quebra e o chefe fica atordoado (mesmo resistindo a controle)', !B.on && D.bb.isCC(D.boss));
    const E = duel([{ type: 'hitshield', every: 20, hits: 50, dur: 3, first: 1, power: 0.99 }]);
    for (const f of E.mine) f.shield = f.maxHp;   // escudo não salva
    run(E, 4.1);
    check('Couraça: sem quebrar a tempo, a nevasca leva 99% da vida máxima de cada um (atravessa escudos)', E.mine.every((f) => Math.abs(f.hp - f.maxHp * 0.01) < 1e-6 * f.maxHp + 1e-6) && !E.boss.boss.hitshield.on,
      E.mine.map((f) => (f.hp / f.maxHp).toFixed(3)).join(' '));
  }
  // 2) Ar Tóxico: as doses acumulam, matam com o tempo e só purificar zera; Fuga: corre para longe de todos
  {
    const D = duel([{ type: 'toxic', every: 1, power: 0.004, max: 40, first: 0.5 }]), pa = D.mine[0];
    run(D, 3.6);
    const s = D.bb.hasStatus(pa, 'toxic');
    check('Ar Tóxico: uma dose por segundo em toda a equipe (as doses acumulam)', !!s && s.stacks === 4 && D.mine.every((f) => D.bb.hasStatus(f, 'toxic')), s && s.stacks);
    const h0 = pa.hp, p0 = s.paidT || 0;
    for (let t = 0; t < 1.02; t += SIM_DT) { D.bb.time += SIM_DT; D.bb.updateStatuses(pa, SIM_DT); }
    const lost = (h0 - pa.hp) / pa.pctHp / (s.paidT - p0);
    check('... cada dose tira a sua parte da vida por segundo (4 doses: 1,6%/s)', Math.abs(lost - 0.016) < 1e-6, (lost * 100).toFixed(3) + '%/s');
    D.bb.executeAbility(pa, ABILITIES.purify, pa, null);
    check('... e purificar (Purificar, v0.42) zera as doses', !D.bb.hasStatus(pa, 'toxic'));
    const F = duel([{ type: 'flee', speed: 1.6 }]);
    F.bb.state = 'running';
    for (const f of F.mine) { f.x = 240; f.y = 300; }
    F.boss.x = 240; F.boss.y = 200;
    const d0 = Math.min(...F.mine.map((f) => dhypot(f.x - F.boss.x, f.y - F.boss.y)));
    for (const f of F.mine) { f.ai.approach = 0; f.mods.moveMult = 0.01; }
    for (let t = 0; t < 2; t += SIM_DT) F.bb.update(SIM_DT);
    const d1 = Math.min(...F.mine.map((f) => dhypot(f.x - F.boss.x, f.y - F.boss.y)));
    check('Fuga: o chefe corre para longe da equipe', d1 > d0 + 40, d0.toFixed(0) + ' -> ' + d1.toFixed(0) + ' px');
  }
  // 3) Golpe Devastador: alvo (provocador, quem chama a atenção, o de menos vida) e golpe de novo quando derruba
  {
    const D = duel([{ type: 'crush', every: 30, cast: 1, power: 1, first: 50 }]), [pa, pb, pc] = D.mine;
    pb.hp = pb.maxHp * 0.3;
    check('Golpe Devastador: sem provocação, mira o de menos vida', D.bb.crushTarget(D.boss) === pb);
    pc.mods.tauntAura = 1.5; pc.x = D.boss.x; pc.y = D.boss.y + D.boss.radius + pc.radius + 4;
    check('... quem chama a atenção perto dele (Presença Imponente) puxa o golpe', D.bb.crushTarget(D.boss) === pc);
    D.bb.addStatus(D.boss, 'taunted', 3, { src: pa }, pa);
    check('... provocado, vai no provocador', D.bb.crushTarget(D.boss) === pa);
    D.bb.removeStatus(D.boss, 'taunted');
    pc.mods.tauntAura = 0;
    pa.hp = 1; pb.hp = 2; pc.maxHp = pc.hp = 1e6;   // (o tanque de muita vida aguenta)
    D.bb.executeAbility(D.boss, D.boss.boss.mechs[0].ab, pa, null);
    check('... se derruba, golpeia o próximo na hora (dois caem num golpe só)', pa.ko && pb.ko && !pc.ko);
    const T = duel([{ type: 'crush', every: 30, cast: 1, power: 1, first: 50 }]), [ta, tb] = T.mine;
    tb.hp = 1; ta.maxHp = ta.hp = 1e6;
    T.bb.addStatus(T.boss, 'taunted', 3, { src: ta }, ta);
    T.bb.executeAbility(T.boss, T.boss.boss.mechs[0].ab, tb, null);
    check('... provocar durante a conjuração desvia o golpe para o provocador', !tb.ko && ta.hp < ta.maxHp);
  }
  // 4) Canto dos Ecos: chama a versão fraca de outro chefe, um de cada vez; o eco some quando quem chamou cai
  {
    const eco = mon({ family: 'canine', seed: 161 });
    const spec = { id: 'x', name: 'Eco de Teste', mon: eco, hp: 4, dmg: 2, cc: 0.3, mechanics: [{ type: 'pulse', every: 7, power: 0.2 }] };
    const D = duel([{ type: 'summon', every: 5, hp: 0.5, dmg: 0.5, first: 1 }], null, { summons: [spec] });
    run(D, 1.05);
    const m1 = D.bb.fighters.filter((f) => f.minionOf);
    check('Canto dos Ecos: chama um eco ao lado dele, com os comportamentos do chefe chamado (mais fracos)', m1.length === 1 && m1[0].side === 1 && m1[0].boss
      && Math.abs(m1[0].boss.hp - 2) < 1e-9 && m1[0].boss.mechs[0].type === 'pulse' && Math.abs(m1[0].boss.mechs[0].power - 0.1) < 1e-9);
    run(D, 6);
    check('... um de cada vez (enquanto o eco está de pé, não chama outro)', D.bb.fighters.filter((f) => f.minionOf).length === 1);
    D.bb.knockOut(D.boss, D.mine[0]);
    check('... e o eco some quando quem o chamou cai', m1[0].ko && m1[0].dead);
  }
  // 5) Caos: cada conjuração sorteia o dano; quanto menos vida, mais golpes imensos
  {
    const D = duel([{ type: 'chaos', every: 30, min: 0.2, max: 2, spike: 0.8, huge: 8, power: 0.3, first: 50 }]), C = D.boss.boss.chaos;
    const roll = (frac, n) => { D.boss.hp = D.boss.maxHp * frac; const out = []; for (let i = 0; i < n; i++) { D.bb.chaosRoll(D.boss); out.push(C.mult); } return out; };
    const full = roll(1, 200), low = roll(0.1, 200);
    const huge = (l) => l.filter((x) => x >= 8 * 0.85).length;
    check('Caos: com a vida cheia, o dano fica na faixa (nada imenso)', full.every((x) => x >= 0.2 && x <= 2) && new Set(full.map((x) => x.toFixed(2))).size > 50);
    check('... com pouca vida, muitos golpes imensos', huge(low) > 100, huge(low) + ' de 200');
    C.mult = 3; run(D, SIM_DT);
    const base = D.boss.boss.baseDmg;
    check('... e o sorteio vale para todo o dano dele até a próxima conjuração', Math.abs(D.boss.boss.dmg - base * 3) < 1e-9);
    // o mesmo golpe no mesmo alvo, com e sem o caos no chefe (multiplicador de volta a 1): contra o caos o escudo segura o triplo
    C.mult = 1; run(D, SIM_DT);
    const pa = D.mine[0], ha = pa.hp;
    pa.shield = 10;
    D.bb.dealDamage(D.boss, pa, 20, { type: 'true', noReact: true });
    const kept = pa.shield, lostWith = ha - pa.hp;
    pa.hp = ha; pa.shield = 10;
    const keep = D.boss.boss.chaos; D.boss.boss.chaos = null;
    D.bb.dealDamage(D.boss, pa, 20, { type: 'true', noReact: true });
    D.boss.boss.chaos = keep;
    const lostWithout = ha - pa.hp;
    check('... contra o dano dela cada ponto de escudo segura o triplo (o mesmo golpe passa pelo escudo comum e não pelo dela)', C.shield === 3 && lostWith === 0 && lostWithout > 0
      && Math.abs((10 - kept) * C.shield - (lostWithout + 10)) < 1e-6, 'escudo que sobrou ' + kept.toFixed(2) + ' · vida perdida sem o caos ' + lostWithout.toFixed(2));
    C.mult = 2.5;
    check('... e quando ela anuncia um golpe forte a IA trata o escudo como urgente', D.bb.chaosThreat(pa) && !D.bb.chaosThreat(D.boss));
  }
  check('toda prova nova tem a sua função-chave (o Canto dos Ecos responde com as provas de quem ele chama)', ['hitshield', 'toxic', 'flee', 'crush', 'chaos'].every((t) => KEY_IDS.some((k) => KEY_FUNCTIONS[k].answers.includes(t))));
}

section('Tamanho, velocidade e esquiva (esquivar é especial: só com fonte)');
{
  // um com Agilidade (fonte de esquiva) e outro de corpo pesado com Protetor (nenhuma fonte)
  const agil = mon({ family: 'canine', seed: 301 });
  Object.assign(agil.abilities, { passive: 'agility', special1: 'fierceBite', special2: 'charge' }); agil.traits = ['aggressive'];
  const heavy = mon({ family: 'canine', seed: 302 });
  Object.assign(heavy.abilities, { passive: 'heavyBody', special1: 'fierceBite', special2: 'charge' }); heavy.traits = ['protector'];
  check('fontes de esquiva: Agilidade sim; corpo pesado com Protetor, nenhuma', dodgeSources(agil).includes('Agilidade') && dodgeSources(heavy).length === 0, dodgeSources(agil).join() + ' | ' + dodgeSources(heavy).join());
  check('traços que esquivam: Defensivo e Covarde; os outros, não', dodgeSources({ abilities: {}, traits: ['defensive'] }).length === 1 && dodgeSources({ abilities: {}, traits: ['cowardly'] }).length === 1
    && ['caretaker', 'strategist', 'protector', 'trickster', 'patient', 'agitated', 'hunter'].every((t) => dodgeSources({ abilities: {}, traits: [t] }).length === 0));
  const bt = arena([agil], [heavy]);
  const [fa, fb] = bt.fighters;
  fa.size = 0.8; const vSmall = bt.moveSpeed(fa), eSmall = bt.baseEvasion(fa);
  fa.size = 1.4; const vBig = bt.moveSpeed(fa), eBig = bt.baseEvasion(fa);
  check('monstro grande anda bem mais devagar', vBig < vSmall * 0.8, vSmall.toFixed(1) + ' x ' + vBig.toFixed(1));
  check('com fonte: menor e mais rápido esquiva mais', eSmall > eBig && eSmall > 0, eSmall.toFixed(3) + ' x ' + eBig.toFixed(3));
  fb.size = 0.7;
  check('sem fonte: nenhuma esquiva contra ataques básicos, mesmo pequeno e rápido', bt.baseEvasion(fb) === 0);
  // passo de esquiva contra ataque anunciado (200 tentativas cada)
  const tryDodge = (f) => { f.dodge = null; f.dodgeCd = 0; f.cast = null; f.action = null; f.threat = { at: 0, type: 'area', x: f.x + 5, y: f.y, r: 30 }; bt.checkThreats(f); return !!f.dodge; };
  fa.size = 0.9; fb.size = 0.9;
  let dA = 0, dB = 0;
  for (let i = 0; i < 200; i++) { if (tryDodge(fa)) dA++; if (tryDodge(fb)) dB++; }
  check('ataque anunciado: sem fonte, nunca dá o passo de esquiva', dB === 0, dB + ' de 200');
  check('... com Agilidade, esquiva muitas vezes', dA > 40, dA + ' de 200');
  fa.base.move = 25;
  let dSlow = 0;
  for (let i = 0; i < 200; i++) if (tryDodge(fa)) dSlow++;
  check('lento demais: nem com Agilidade consegue esquivar', dSlow === 0 && bt.baseEvasion(fa) < 0.02, dSlow + ' de 200');
  fb.dodge = { dx: 1, dy: 0, t: 0.2, iframes: 0.2 };
  check('no meio da esquiva, o golpe anunciado passa direto', bt.applyAbilityHit(fa, fb, ABILITIES.jet, { projectile: true }) === false);
  check('Tiro Certeiro não pode ser esquivado', bt.applyAbilityHit(fa, fb, ABILITIES.snipe, { projectile: true }) === true);
}

section('Raças: função primária e secundária; as forças e as fraquezas saem dos leques');
{
  const SLOTS4 = ['body', 'head', 'arms', 'legs'];
  check('toda raça tem função primária e secundária (o Humanoide é versátil)', FAMILY_IDS.every((f) => {
    const fu = FAMILIES[f].funcs || [];
    return fu.every((x) => RACE_FUNCS[x]) && (f === 'humanoid' ? fu.join() === 'versatile' : fu.length === 2 && fu[0] !== fu[1] && !fu.includes('versatile'));
  }), FAMILY_IDS.map((f) => f + ':' + (FAMILIES[f].funcs || []).join('+')).join(' '));
  const abs = (f) => { const c = new Set(); for (const slot of SLOTS4) for (const p of FAMILIES[f].parts[slot]) for (const a of p.pool) c.add(abilityBaseId(a)); return c; };
  // as habilidades que marcam cada função da raça (a primária e a secundária) estão nos leques dela
  const SIGN = {
    fish: [['currentHymn', 'inkSpray', 'purify'], ['jellySting', 'urchinVolley', 'toxinGlands']],
    bird: [['featherDart', 'featherStorm', 'snipe'], ['tailwind', 'dawnSong', 'airCurrents']],
    reptile: [['scaleArmor', 'reactiveScales', 'shieldBash'], ['venomFang', 'poisonSpit', 'venomCloud']],
    canine: [['vampBite', 'vampTouch', 'bloodthirst'], ['silencingHowl', 'silenceSeal', 'headbutt']],
    feline: [['precisePounce', 'lethalInstinct', 'mercyStrike'], ['quickClaws', 'huntRhythm', 'flurry']],
    ghost: [['wither', 'plague', 'soulHarvest', 'direPresence'], ['terror', 'chillTouch']],
    god: [['healingLight', 'lifeGift', 'healRain', 'soothingSong', 'healingAura'], ['taunt', 'guardian', 'guardAlly', 'shell']],
    aberration: [['chitinPlates', 'taunt', 'thorns'], ['corrosiveBite', 'piercingStinger']],
    elemental: [['meteor', 'elementalStorm', 'chainBolt', 'elementalBolt'], ['erosion', 'curse', 'blindingFlash']],
    mythic: [['featherDart', 'snipe', 'featherStorm', 'keenEyes'], ['meteor', 'breath', 'chainBolt', 'elementalBolt']],
    humanoid: [['taunt', 'healingLight', 'blessing', 'snipe', 'mercyStrike', 'silenceSeal', 'barrier', 'guardAlly']],
  };
  const lack = [];
  for (const f of FAMILY_IDS) for (const set of SIGN[f]) for (const a of set) if (!abs(f).has(a)) lack.push(f + ':' + a);
  check('cada raça tem nos leques as habilidades das suas duas funções (o Humanoide, uma para quase cada função)', !lack.length, lack.join(', '));
  // Toxina (dano fixo) é do peixe; venenos pela vida atual, do réptil; Definhar e Colheita, do fantasma
  const owners = (a) => FAMILY_IDS.filter((f) => abs(f).has(a));
  check('Toxina só no peixe, veneno pela vida atual no réptil (e na Aberração), Definhar e Colheita só no fantasma',
    ['jellySting', 'urchinVolley', 'toxinGlands'].every((a) => owners(a).join() === 'fish') && ['venomFang', 'venomCloud'].every((a) => owners(a).join() === 'reptile')
    && ['wither', 'soulHarvest'].every((a) => owners(a).join() === 'ghost'), ['jellySting', 'venomFang', 'wither'].map((a) => a + ':' + owners(a).join('+')).join(' '));
  // forças nas provas dos chefes: as funções-chave que os leques oferecem; as fraquezas são as que faltam
  const cover = (f) => { const c = new Set(); for (const slot of SLOTS4) for (const p of FAMILIES[f].parts[slot]) for (const a of p.pool) abilityKeys(a).forEach((k) => c.add(k)); return c; };
  check('as forças da raça nas provas são as que os leques oferecem; as fraquezas, as que faltam', FAMILY_IDS.every((f) => KEY_IDS.every((k) => cover(f).has(k) === FAMILIES[f].keys.includes(k) && familyWeaknesses(f).includes(k) === !cover(f).has(k))));
  check('toda raça tem fraquezas de verdade (pelo menos 3 provas sem resposta nela)', FAMILY_IDS.every((f) => familyWeaknesses(f).length >= 3), FAMILY_IDS.map((f) => f + ':' + familyWeaknesses(f).length).join(' '));
  const most = Math.max(...FAMILY_IDS.filter((f) => f !== 'humanoid').map((f) => FAMILIES[f].keys.length));
  check('o Humanoide (versátil) responde a mais provas que qualquer outra raça, mas não a todas', FAMILIES.humanoid.keys.length > most && FAMILIES.humanoid.keys.length < KEY_IDS.length, FAMILIES.humanoid.keys.length + ' x ' + most);
  check('toda prova de chefe tem resposta em pelo menos 2 raças', KEY_IDS.every((k) => familiesWithKey(k).length >= 2), KEY_IDS.map((k) => k + ':' + familiesWithKey(k).length).join(' '));
  const MECHS = ['charge', 'pulse', 'regen', 'shell', 'enrage', 'thorns', 'ethereal', 'noheal', 'silence', 'unstoppable', 'hunt', 'hitshield', 'toxic', 'flee', 'crush', 'chaos'];
  check('todo comportamento de chefe tem a sua função-chave de resposta', MECHS.every((t) => KEY_IDS.some((k) => KEY_FUNCTIONS[k].answers.includes(t))));
  check('as habilidades com função-chave existem e toda parte tem pelo menos 2 no leque', Object.keys(ABILITY_KEYS).every((a) => ABILITIES[a])
    && FAMILY_IDS.every((f) => SLOTS4.every((slot) => FAMILIES[f].parts[slot].every((p) => p.pool.length >= 2))));
  // peixe (exemplo do dono): suporte de buffs e debuffs que cura pouco; não protege, não atira, não faz magia
  check('peixe sem Proteção, Tiro nem Magia', ['protecao', 'tiro', 'magia'].every((k) => familyWeaknesses('fish').includes(k)));
  check('peixe cura pouco: Elemento baixo (a cura escala com ele) e conjuração e energia altas', FAMILIES.fish.stats.elem < 1 && FAMILIES.fish.stats.castSpd > 1.3 && FAMILIES.fish.stats.enRegen > 1);
  // monstro salvo antes dos leques novos: a habilidade fora do leque troca pela do leque da parte
  const old = generateMonster({ family: 'canine', parts: { body: 0, head: 0, arms: 3, legs: 0 }, level: 10, rng: makeRng(7) });
  old.abilities.basic = 'elementalTouch';
  check('monstro salvo com habilidade fora do leque troca por uma do leque', fitPools(old) === 1 && partPool(old, 'arms').includes(old.abilities.basic) && fitPools(old) === 0);
}

section('Cada parte com 2 habilidades só dela (v0.45): nenhuma se repete na mesma raça');
{
  const SLOTS4 = ['body', 'head', 'arms', 'legs'];
  const bad = [], counts = [];
  for (const f of FAMILY_IDS) {
    const seen = new Map(), slots = { basic: 0, passive: 0, special: 0 };
    for (const slot of SLOTS4) for (const p of FAMILIES[f].parts[slot]) {
      if (p.pool.length !== 2 || p.pool[0] === p.pool[1]) bad.push(f + '/' + p.name + ': ' + p.pool.join('+'));
      for (const a of p.pool) {
        const b = abilityBaseId(a);
        if (seen.has(b)) bad.push(f + ': ' + b + ' em ' + seen.get(b) + ' e ' + p.name);
        seen.set(b, p.name);
        slots[ABILITIES[a].slot]++;
      }
    }
    counts.push(f + ':' + seen.size);
    if (seen.size !== 40 || slots.basic !== 10 || slots.passive !== 10 || slots.special !== 20) bad.push(f + ': ' + JSON.stringify(slots));
  }
  check('toda parte tem exatamente 2 habilidades diferentes e nenhuma se repete na raça (40 por raça: 10 básicos, 10 passivas, 20 especiais)', !bad.length, bad.slice(0, 6).join(' | ') || counts.join(' '));
  // o exemplo do dono do jogo: Cabeça Chifruda e Gola de Babados tinham as Escamas Endurecidas
  const rh = (name) => FAMILIES.reptile.parts.head.find((p) => p.name === name).pool.map(abilityBaseId);
  check('Cabeça Chifruda e Gola de Babados (Réptil) não dividem mais nenhuma habilidade', !rh('Cabeça Chifruda').some((a) => rh('Gola de Babados').includes(a)), rh('Cabeça Chifruda').join() + ' x ' + rh('Gola de Babados').join());
  // efeitos novos do golpe: em quem bate e nos aliados
  const A = mon({ family: 'god', seed: 4501 }), B = mon({ family: 'canine', seed: 4502 }), C = mon({ family: 'reptile', seed: 4503 });
  const bt = arena([A, B], [C]);
  const [fa, fb, fc] = bt.fighters;
  for (const f of [fa, fb, fc]) quiet(f);
  fa.x = 100; fa.y = 200; fb.x = 160; fb.y = 200; fc.x = 130; fc.y = 220;
  fb.hp = fb.maxHp * 0.4;
  const hit = (h) => { fa.hitN = 0; bt.applyHitFx(fa, fc, { hit: h }, {}, 10); };
  hit({ selfStatus: 'fortified', selfDur: 1.2 });
  check('selfStatus: quem bate fica com o efeito (Golpe Couraçado: Enraizado)', !!bt.hasStatus(fa, 'fortified') && !bt.hasStatus(fc, 'fortified'));
  hit({ allyStatus: 'regen', allyDur: 2.5, allyPct: 0.012 });
  const rg = bt.hasStatus(fb, 'regen');
  check('allyStatus Regenerando: no aliado mais ferido, com a cura por segundo pela vida dele', !!rg && Math.abs(rg.hps - fb.pctHp * 0.012 * bt.healPower(fa)) < 1e-9);
  fb.statuses = []; fa.statuses = [];
  hit({ allyStatus: 'hasted', allyDur: 2 });
  check('allyStatus Acelerado: no aliado mais perto (não em quem bate)', !!bt.hasStatus(fb, 'hasted') && !bt.hasStatus(fa, 'hasted'));
  fb.shield = 0;
  hit({ allyShield: 0.05 });
  check('allyShield: escudo de 5% da vida no aliado mais ferido', Math.abs(fb.shield - fb.pctHp * 0.05 * bt.healPower(fa)) < 1e-9 && fb.shield > 0);
  fb.energy = 10; fa.energy = 5;
  hit({ allyEnergy: 12 });
  check('allyEnergy: energia para o aliado com menos (não para quem bate)', fb.energy === 22 && fa.energy === 5);
  fb.statuses = []; fa.statuses = [];
  bt.addStatus(fb, 'weakened', 2, null, fc); bt.addStatus(fb, 'slowed', 6, null, fc); bt.addStatus(fa, 'slowed', 1, null, fc);
  hit({ cleanseAlly: 1 });
  check('cleanseAlly: tira 1 efeito negativo de quem tem mais, o que ia durar mais', !bt.hasStatus(fb, 'slowed') && !!bt.hasStatus(fb, 'weakened') && !!bt.hasStatus(fa, 'slowed'));
  fa.nextCrit = false; fa.shield = 0; fa.energy = 100;
  bt.executeAbility(fa, ABILITIES.acroLeap, fa, null);
  check('Salto Acrobático: salta para longe e o próximo ataque sai crítico (sem escudo)', fa.nextCrit === true && fa.shield === 0 && fa.action && fa.action.type === 'retreat');
  fc.energy = 50; fa.energy = 10;
  bt.applyAbilityHit(fa, fc, ABILITIES.suckerFin, { melee: true, isBasic: true, noCrit: true });
  check('Nadadeira Ventosa: cada acerto rouba energia do alvo para quem bate', fc.energy === 46 && fa.energy === 14);
  // as novas têm texto, função na build e visual; e as que só uma raça tem não ganham versão
  const NEW = ['suckerFin', 'numbingFin', 'stingrayBarb', 'dazzleFin', 'exposeCut', 'swiftFeather', 'updraft', 'razorFeather', 'windFeather', 'raptorTalons',
    'venomClaw', 'armoredBlow', 'spineRake', 'stickyTongue', 'heavyPaw', 'deathRoll', 'thirstyClaw', 'throatStrike', 'pinDown', 'spurKick', 'trip', 'rendClaws',
    'preciseSwipe', 'weakSpot', 'twinClaws', 'deepCut', 'rhythmClaws', 'finishingSwipe', 'mesmerClaw', 'saberThrust', 'sprintStrike', 'acroLeap',
    'witherTouch', 'shackles', 'shadowRake', 'chillMist', 'reaperTouch', 'wailBolt', 'dreadLaugh', 'thousandHands', 'holyTouch', 'wardWing', 'challengeStrike',
    'energyTouch', 'cleansingTouch', 'graceHalo', 'crusherClaw', 'lopsidedBlow', 'slimeSlap', 'corrodeClaw', 'erodeTouch', 'drainSpark', 'crystalShard',
    'seismicFist', 'sapLash', 'bolas', 'warHammer', 'dragonSpark', 'prismFeather', 'royalTalon', 'hoofKick'];
  const owners = (a) => FAMILY_IDS.filter((f) => SLOTS4.some((s) => FAMILIES[f].parts[s].some((p) => p.pool.includes(a))));
  const lost = NEW.filter((a) => !ABILITIES[a] || !AB_TEXT[a] || !BUILD_ROLE[a] || owners(a).length !== 1);
  check(NEW.length + ' habilidades novas, cada uma de uma raça só, com ficha e função na build', !lost.length, lost.join(', '));
}

section('Funções saem da build: tanque protege, provocação, formação, ressonância e afinidade');
{
  // (cada raça tem a sua versão da habilidade: raceAbility troca a base pela versão da raça)
  const build = (m, ab, traits) => { for (const k in ab) ab[k] = raceAbility(ab[k], m.family); Object.assign(m.abilities, ab); m.traits = traits; return m; };
  // o mesmo corpo de Anão (Humanoide, a raça versátil): vira tanque, suporte ou atacante conforme o que se escolhe
  const dwarf = (head, arms, legs) => generateMonster({ family: 'humanoid', parts: { body: 1, head, arms, legs }, element: 'fire', level: 10, rng: makeRng(101) });
  const T = build(dwarf(1, 0, 4), { basic: 'shieldBash', passive: 'shell', special1: 'taunt', special2: 'guardAlly' }, ['protector']);
  const S = build(dwarf(0, 2, 3), { basic: 'lifePulse', passive: 'ironWill', special1: 'healingLight', special2: 'rejuvenate' }, ['caretaker']);
  const D0 = build(dwarf(4, 1, 1), { basic: 'bladeArm', passive: 'ironWill', special1: 'mercyStrike', special2: 'whirl' }, ['aggressive']);
  check('mesmo corpo (Anão), builds diferentes: Tanque, Suporte e Atacante', monsterRole(T) === 'tank' && monsterRole(S) === 'support' && monsterRole(D0) === 'striker', [T, S, D0].map(monsterRole).join());
  check('todas as escolhas estão nos leques das partes', [T, S, D0].every((m) => ['body', 'head', 'arms', 'legs'].every((sl) => partPool(m, sl).includes(m.abilities[SLOT_ABILITY[sl]]))));
  const bt0 = arena([T, S, D0], [mon({ family: 'canine', seed: 105 })]);
  check('a função não dá atributos: mesmo monstro, builds diferentes, mesma vida', bt0.fighters[0].maxHp === bt0.fighters[1].maxHp && bt0.fighters[1].maxHp === bt0.fighters[2].maxHp);
  const D = build(generateMonster({ family: 'feline', parts: { body: 0, head: 0, arms: 0, legs: 1 }, element: 'water', level: 10, rng: makeRng(103) }),
    { basic: 'claw', passive: 'hunter', special1: 'fierceBite', special2: 'whirl' }, ['aggressive']);
  const syn = teamSynergy([T, S, D]);
  check('tanque + suporte + dano (pelas builds): Formação Completa', syn.formation === 'full');
  check('só dano: sem formação', teamSynergy([D, JSON.parse(JSON.stringify(D))]).formation === null);
  check('2 de Fogo: Ressonância; Fogo e Água: reação e Ataque Combinado', syn.resonance.some((r) => r.element === 'fire') && syn.reactions.includes('steam') && syn.combos.includes('fire+water'));
  const E = mon({ family: 'canine', seed: 104 });
  const bt = arena([T, S, D], [E]);
  const [ft, fs, fd, fe] = bt.fighters;
  check('na luta: formação (+' + Math.round(FORMATION.full.dmg * 100) + '%) e Chama Viva (+12%) somam no dano da equipe', Math.abs(bt.teams[0].dmg - (FORMATION.full.dmg + 0.12)) < 1e-9 && Math.abs(bt.teams[0].dmgTaken - FORMATION.full.dmgTaken) < 1e-9);
  // guarda (Guardião): o aliado ao lado recebe 30% menos; quem protege aguenta a parte dele
  for (const f of [ft, fs, fd]) { f.mods = {}; f.tfx = {}; f.hp = f.maxHp = 1e5; }
  ft.mods = { guard: ABILITIES.guardian.mods.guard };
  fs.x = 400; fs.y = 300; fd.x = 200; fd.y = 200; fe.x = 240; fe.y = 200;
  ft.x = 100; ft.y = 320;
  const far = bt.dealDamage(fe, fd, 100, { type: 'true' });
  fd.hp = fd.maxHp;
  ft.x = 200; ft.y = 235;
  const hpT = ft.hp;
  const near = bt.dealDamage(fe, fd, 100, { type: 'true' });
  check('aliado ao lado de quem tem Guardião recebe 30% menos', Math.abs(near / far - 0.7) < 1e-9, (near / far).toFixed(3));
  check('quem protege recebe a parte dele (80% dela)', Math.abs((hpT - ft.hp) - far * 0.3 * 0.8) < 1e-6);
  bt.addStatus(fe, 'taunted', 3, { src: ft }, ft);
  check('provocado: só mira quem provocou', bt.chooseTarget(fe, bt.enemiesOf(fe, true)) === ft);
  check('traço natural com afinidade vale 50% a mais; desde a v0.43 não há segundo traço de personalidade (o que vier depois não conta)',
    Math.abs(traitFx(['protector'], 'tank').guard - 0.225) < 1e-9 && Math.abs(traitFx(['protector'], 'striker').guard - 0.15) < 1e-9 && !traitFx(['aggressive', 'protector'], 'striker').guard);
}

section('Descrições: toda habilidade tem ficha detalhada, com os números tirados dos próprios dados');
{
  const ids = Object.keys(ABILITIES);
  check('toda habilidade tem texto detalhado (AB_TEXT; a versão de uma raça usa o da base mais a diferença)', ids.every((id) => abTextOf(id)), ids.filter((id) => !abTextOf(id)).join());
  check('nenhum texto sobrando sem habilidade', Object.keys(AB_TEXT).every((id) => ABILITIES[id]), Object.keys(AB_TEXT).filter((id) => !ABILITIES[id]).join());
  const bad = [];
  for (const id of ids) for (const element of [null].concat(ELEMENT_IDS)) {
    const d = abilityDetail(ABILITIES[id], { element, lv: 3, stats: { str: 18, elem: 18 } });
    const txt = d.text.map((s) => s.t).join('');
    // marcas todas trocadas, nenhum número faltando (abFmt devolve "?") e nada de undefined/NaN
    if (!txt.trim() || /[\[\]{}?]/.test(txt) || /undefined|NaN|"\?"/.test(JSON.stringify(d))) bad.push(id + '/' + element);
  }
  check('toda ficha sai completa, em todos os elementos (sem marca quebrada nem número faltando)', !bad.length, bad.slice(0, 6).join(', '));
  // o escalonamento é o do motor: dano = poder x (0,5 + atributo / 30), +6% de poder por estrela da parte
  const cl = abilityDetail(ABILITIES.claw, {}).rows.find((r) => /DANO FÍSICO/.test(r.k));
  check('Garra (1★ a 5★): dano de base 4 / 4,2 / 4,5 / 4,7 / 5 e +27 / 28 / 30 / 31 / 33% da Força', cl && cl.vals.join('|') === '4|4,2|4,5|4,7|5' && cl.scale.vals.join('|') === '27|28|30|31|33' && cl.scale.stat === 'Força', cl && JSON.stringify(cl));
  const bl = abilityDetail(ABILITIES.claw, {}).rows.find((r) => /SANGRANDO/.test(r.k));
  check('efeitos duram mais com as estrelas (Sangrando: 2,5 s na 1ª, +5% por estrela)', bl && bl.vals && bl.vals[0] === '2,5' && bl.vals[4] === '3' && bl.unit === ' s', bl && JSON.stringify(bl));
  const ep = elementPartDetail({ element: 'fire', partLv: { special: 3 } });
  check('parte especial: marcas +8% e reações +6% por estrela', ep.lv === 3 && ep.rows[0].vals[2] === '16' && ep.rows[1].vals[4] === '24' && ep.rows[0].pre === '+' && ep.rows[0].unit === '%', JSON.stringify(ep));
  const hl = abilityDetail(ABILITIES.healingLight, {}).rows.find((r) => r.k === 'CURA (ALVO ÚNICO)');
  check('Luz Curativa: cura escala com o Elemento', hl && hl.scale.stat === 'Elemento' && hl.vals[0] === String(ABILITIES.healingLight.power / 2), hl && JSON.stringify(hl));
  // alcance, área e conjuração em toda especial (ritmo no básico); empurrão, puxão e arremesso em px
  const noGeo = Object.values(ABILITIES).filter((a) => a.slot !== 'passive').filter((a) => {
    const ks = abilityDetail(a, {}).head.map((h) => h.k);
    return !ks.includes('ALCANCE') || !ks.includes('ÁREA') || !ks.includes(a.slot === 'basic' ? 'RITMO' : 'CONJURAÇÃO');
  }).map((a) => a.id);
  check('toda habilidade diz alcance, área e conjuração (o básico, o ritmo)', !noGeo.length, noGeo.join());
  const kn = Object.values(ABILITIES).filter((a) => a.knock).filter((a) => { const r = abilityDetail(a, {}).rows.find((x) => x.k === 'EMPURRÃO'); return !r || !/^\d+ px num alvo de 50 kg/.test(r.v); }).map((a) => a.id);
  check('todo empurrão aparece em px (alvo de 50 kg, Força 15)', !kn.length, kn.join());
  const hb = abilityDetail(ABILITIES.headbutt, { stats: { str: 20, elem: 15, castSpd: 0.2, atkSpd: 1, size: 1.2, rangeMult: 1 } });
  const hbCast = hb.head.find((h) => h.k === 'CONJURAÇÃO'), hbRange = hb.head.find((h) => h.k === 'ALCANCE'), hbKnock = hb.rows.find((r) => r.k === 'EMPURRÃO');
  check('Cabeçada: conjuração 0,4 s (0,32 s com 20% de velocidade de conjuração), alcance da borda do corpo (12 + 14,5 px do centro no tamanho 1,2) e empurrão de 37 px',
    hbCast.v === '0,4 s' && /^0,32 s/.test(hbCast.now) && /^27 px do centro/.test(hbRange.now) && hbKnock.v.startsWith('37 px') && /42 px com a Força deste monstro \(20\)/.test(hbKnock.nowText),
    JSON.stringify([hbCast, hbRange, hbKnock.v, hbKnock.nowText]));
  const en = abilityDetail(ABILITIES.fierceBite, {}).head.find((h) => h.k === 'ENERGIA');
  check('energia por estrela da parte (-4% por estrela)', en && en.vals.join('|') === '24|23|22,1|21,1|20,2', en && en.vals.join('|'));
}

section('Build: toda habilidade puxa para uma função e cada raça monta as builds das suas funções');
{
  check('toda habilidade está em BUILD_ROLE', Object.keys(ABILITIES).every((id) => BUILD_ROLE[id]), Object.keys(ABILITIES).filter((id) => !BUILD_ROLE[id]).join());
  // com as partes e os leques da própria família (e um traço dela que combine), a função da build sai
  const reach = (fid, roles) => {
    const fam = FAMILIES[fid];
    const m = generateMonster({ family: fid, level: 10, rng: makeRng(5) });
    for (const slot of ['body', 'head', 'arms', 'legs']) {
      let best = null, bv = -1;
      fam.parts[slot].forEach((p, idx) => p.pool.forEach((a) => { const v = Math.max(...roles.map((r) => BUILD_ROLE[a][r] || 0)); if (v > bv) { bv = v; best = [idx, a]; } }));
      m.parts[slot] = best[0]; m.abilities[SLOT_ABILITY[slot]] = best[1];
    }
    const t = Object.keys(fam.traitWeights).find((x) => TRAITS[x].roles.some((r) => roles.includes(r)));
    m.traits = t ? [t] : m.traits;
    return roles.includes(monsterRole(m));
  };
  const miss = [];
  for (const fid of FAMILY_IDS) for (const fu of FAMILIES[fid].funcs) {
    if (fu === 'versatile') { for (const [nm, roles] of [['tanque', ['tank']], ['suporte', ['support']], ['dano', DAMAGE_ROLES]]) if (!reach(fid, roles)) miss.push(fid + ':' + nm); }
    else if (!reach(fid, RACE_FUNCS[fu].roles)) miss.push(fid + ':' + fu);
  }
  check('cada raça monta as builds das suas duas funções (o Humanoide, tanque, suporte e dano)', !miss.length, miss.join(', '));
  // a Formação Completa pede raças que se completam: os especialistas não fazem tudo sozinhos
  check('Felino só faz dano e Deus não faz dano (a Formação pede raças diferentes)', !reach('feline', ['tank']) && !reach('feline', ['support']) && !reach('god', DAMAGE_ROLES));
}

section('Diferença de nível e Formação contra chefes');
{
  const lv = (level, side) => ({ level, side });
  const w = arena([mon({ family: 'canine', seed: 701 })], [mon({ family: 'canine', seed: 702 })], { mode: 'wild' });
  const near = (x, y) => Math.abs(x - y) < 1e-9;
  check('diferença de nível (v0.19): +10% de dano por nível acima do alvo e -5% por nível abaixo',
    near(w.levelGap(lv(13, 0), lv(10, 1)), 1.3) && near(w.levelGap(lv(10, 1), lv(13, 0)), 0.85) && near(w.levelGap(lv(10, 0), lv(10, 1)), 1));
  check('... até 10 níveis: no máximo +100% e -50%', near(w.levelGap(lv(30, 0), lv(20, 1)), 2) && near(w.levelGap(lv(20, 1), lv(30, 0)), 0.5)
    && near(w.levelGap(lv(90, 0), lv(1, 1)), 2) && near(w.levelGap(lv(1, 0), lv(90, 1)), 0.5));
  const modes = ['wild', 'pack', 'trainer', 'boss', 'pvp', 'duel', 'test'].map((mode) => arena([mon({ family: 'canine', seed: 703 })], [mon({ family: 'canine', seed: 704 })], { mode }));
  check('a regra é a mesma em todos os modos (natureza, bando, treinador, chefe, Coliseu, duelo) e para os dois lados',
    modes.every((b) => near(b.levelGap(lv(25, 0), lv(20, 1)), 1.5) && near(b.levelGap(lv(25, 1), lv(20, 0)), 1.5) && near(b.levelGap(lv(20, 0), lv(25, 1)), 0.75)));
  const [fa, fb] = w.fighters;
  fa.level = 30; fb.level = 20; fa.mods = {}; fa.tfx = {}; fb.mods = {}; fb.tfx = {}; quiet(fa); quiet(fb);
  const h0 = fb.hp;
  w.dealDamage(fa, fb, 100, { type: 'true', mech: true });
  check('comportamentos de chefe (golpe carregado, onda) também sentem a diferença de nível', near(h0 - fb.hp, 200), (h0 - fb.hp).toFixed(2));
  fb.hp = fb.maxHp;
  const h1 = fb.hp;
  w.dealDamage(fa, fb, 10, { type: 'true', dot: true });
  check('danos ao longo do tempo também (dano fixo de quem aplica x diferença de nível)', near(h1 - fb.hp, 20), (h1 - fb.hp).toFixed(2));
  fb.hp = fb.maxHp;
  const h2 = fb.hp;
  w.dealDamage(fa, fb, 10, { type: 'true', raw: true });
  check('... mas o que nasce de outro golpe (respingo de reação, espinhos) não conta de novo', near(h2 - fb.hp, 10));
  // teto das lutas: o monstro mais forte do outro lado no máximo 10 níveis acima do mais fraco da equipe
  check('teto das lutas: até 10 níveis acima do monstro mais fraco da equipe pode', levelCapIssue([{ level: 12 }, { level: 30 }], [{ level: 22 }]) === null);
  const issue = levelCapIssue([{ level: 12 }, { level: 30 }], [{ level: 18 }, { level: 23 }]);
  check('... 11 ou mais acima não pode (o mais fraco manda)', !!issue && issue.min === 12 && issue.max === 23 && issue.cap === 22);
  // XP pela diferença de nível (v0.24): o inimigo comparado ao monstro mais fraco que lutou
  const xm = (d) => levelXpMult(20, 20 + d);
  check('XP pela diferença de nível: -20% por nível abaixo do mais fraco que lutou (5 ou mais abaixo: nada)',
    [[-1, 0.8], [-2, 0.6], [-3, 0.4], [-4, 0.2], [-5, 0], [-6, 0], [-40, 0]].every(([d, v]) => xm(d) === v), [-1, -2, -3, -4, -5, -6].map(xm).join(' '));
  check('... até 5 acima vem inteira e depois -10% por nível (mínimo 10 contra um de nível 16: -10%; no teto das lutas, -50%)',
    [[0, 1], [1, 1], [5, 1], [6, 0.9], [7, 0.8], [9, 0.6]].every(([d, v]) => xm(d) === v) && levelXpMult(10, 16) === 0.9 && levelXpMult(10, 10 + LEVEL_CAP) === 0.5,
    [0, 5, 6, 7, 9, LEVEL_CAP].map(xm).join(' '));
  // Formação Completa (builds de tanque, suporte e dano): contra chefe vale mais (FORMATION.bossMult)
  const mk = (seed, ab, traits) => { const m = mon({ family: 'reptile', seed, parts: { body: 1, head: 2, arms: 1, legs: 0 } }); Object.assign(m.abilities, ab); m.traits = traits; m.element = ['water', 'fire', 'earth'][seed % 3]; return m; };
  const team = [mk(711, { basic: 'claw', passive: 'guardian', special1: 'roar', special2: 'guardAlly' }, ['protector']),
    mk(712, { basic: 'lifePulse', passive: 'healingAura', special1: 'barrier', special2: 'rejuvenate' }, ['caretaker']),
    mk(713, { basic: 'claw', passive: 'shell', special1: 'breath', special2: 'tailSwipe' }, ['aggressive'])];
  const boss = Object.assign(mon({ family: 'canine', seed: 714 }), { boss: { hp: 5, dmg: 1, cc: 0.3, mechanics: [] } });
  const normal = arena(team.map((m) => JSON.parse(JSON.stringify(m))), [mon({ family: 'canine', seed: 715 })], { mode: 'wild' });
  const vsBoss = arena(team.map((m) => JSON.parse(JSON.stringify(m))), [boss], { mode: 'boss' });
  const FB = FORMATION.full.dmg * FORMATION.bossMult;
  check('Formação Completa: +' + Math.round(FORMATION.full.dmg * 100) + '% contra selvagens e +' + Math.round(FB * 100) + '% contra chefes (mais que contra selvagens)', FORMATION.bossMult > 1 && normal.teams[0].formation === 'full' && Math.abs(normal.teams[0].dmg - FORMATION.full.dmg) < 1e-9 && Math.abs(vsBoss.teams[0].dmg - FB) < 1e-9 && Math.abs(vsBoss.teams[0].dmgTaken + FB) < 1e-9,
    normal.teams[0].dmg + ' / ' + vsBoss.teams[0].dmg);
}

section('Chefes: criaturas únicas (modelo inteiro, porte e kit próprio)');
{
  const SLOTS = ['basic', 'passive', 'special', 'special'];
  check('17 criaturas, cada uma com porte, nomes das partes e kit de 4 habilidades (básica, passiva e 2 especiais)', BOSS_MODEL_IDS.length === 17 && BOSS_MODEL_IDS.every((id) => {
    const b = BOSS_MODELS[id];
    return BOSS_PORTES[b.porte] && b.kit.length === 4 && b.kit.every((k, i) => ABILITIES[k] && ABILITIES[k].boss && ABILITIES[k].slot === SLOTS[i] && BUILD_ROLE[k] && AB_TEXT[k]) &&
      ['head', 'arms', 'legs', 'body', 'special'].every((sl) => typeof b.parts[sl] === 'string');
  }));
  check('todo chefe da história luta no porte enorme (2,8); docilizado fica bem menor, perto da equipe (1,5)', BOSS_MODEL_IDS.every((id) => BOSS_MODELS[id].porte === 'enorme') &&
    BOSS_PORTES.enorme.size === 2.8 && BOSS_PORTES.enorme.tamed === 1.5 && Object.values(BOSS_PORTES).every((pt) => pt.tamed < pt.size && pt.tamed >= 1.2 && pt.tamed <= 1.5));
  // o mesmo monstro na luta de chefe e docilizado
  const kit = BOSS_MODELS.dragao_da_tormenta.kit;
  const cr = Object.assign(mon({ family: 'mythic', seed: 721, level: 30 }), { model: 'dragao_da_tormenta', abilities: { basic: kit[0], passive: kit[1], special1: kit[2], special2: kit[3] } });
  const tame = monsterAbilities(cr), asBoss = monsterAbilities(Object.assign({}, cr, { boss: { hp: 5, dmg: 1, cc: 0.3, mechanics: [] } }));
  check('na luta de chefe o kit vale na versão de chefe; docilizado, na equilibrada', asBoss.special1.range === ABILITIES[kit[2]].bossVer.range && tame.special1.range === ABILITIES[kit[2]].range && tame.special1.range < asBoss.special1.range);
  let balanced = true;
  for (const id of BOSS_MODEL_IDS) for (const k of BOSS_MODELS[id].kit) {
    const ab = ABILITIES[k];
    for (const key in ab.bossVer || {}) if (typeof ab.bossVer[key] === 'number' && typeof ab[key] === 'number' && ab.bossVer[key] < ab[key]) balanced = false;
  }
  check('a versão equilibrada nunca passa a de chefe', balanced);
  check('criatura única: cada parte tem nome próprio e o leque é só a habilidade do kit (nada de trocar)', partName(cr, 'head') === BOSS_MODELS.dragao_da_tormenta.parts.head &&
    JSON.stringify(partPool(cr, 'head')) === JSON.stringify([kit[2]]) && JSON.stringify(partPool(cr, 'arms')) === JSON.stringify([kit[0]]));
  const inFight = arena([mon({ family: 'canine', seed: 722 })], [Object.assign(JSON.parse(JSON.stringify(cr)), { boss: { hp: 5, dmg: 1, cc: 0.3, mechanics: [] } })], { mode: 'boss' });
  const outFight = arena([mon({ family: 'canine', seed: 722 })], [JSON.parse(JSON.stringify(cr))], { mode: 'wild' });
  check('chefe grande entra mais para o meio da arena só na luta de chefe', inFight.fighters[1].y > outFight.fighters[1].y);
  // cores do Soberano: sorteadas no servidor (variação da criatura + toque próprio); a tela pinta a criatura com elas
  const tints = Array.from({ length: 600 }, (_, i) => rollBossTint(makeRng(9000 + i)));
  check('cores do Soberano: o sorteio fica nas faixas e cobre todas as variações e os dois lados do toque',
    tints.every(bossTintOk) && new Set(tints.map((t) => t.v % 6)).size === 6 && tints.some((t) => t.h < 0) && tints.some((t) => t.h > 0));
  check('cores guardadas de outro formato ou fora das faixas são refeitas pelo servidor', !bossTintOk(null) && !bossTintOk({ h: 90, s: 1, l: 1 }) &&
    !bossTintOk({ v: BOSS_TINT.looks, h: 0, s: 1, l: 1 }) && !bossTintOk({ v: 1, h: 0, s: 2, l: 1 }) && bossTintOk({ v: 0, h: 0, s: 1, l: 1 }));
  // o desenho de verdade (modelos da tela, sem navegador): cada variação pinta o Soberano com outras cores
  for (const f of ['js/forge.js', 'js/models.js'].concat(fs.readdirSync(path.join(ROOT, 'js/models')).sort().map((x) => 'js/models/' + x))) {
    vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
  }
  const BJ = JSON.parse(fs.readFileSync(path.join(ROOT, 'conteudo/bosses.json'), 'utf8'));
  const look = (id, tint) => JSON.stringify(Models.build(Object.assign({}, cr, { model: id, size: 2.8 }, tint ? { tint } : null), {}).mats.map((x) => x && x.ramp));
  const regional = Object.values(BJ).filter((b) => b.type === 'regional');
  check('cada Soberano tem 6 variações de cores (a 0 é a original) e o toque muda as cores', regional.length > 0 && regional.every((b) => {
    const v = [0, 1, 2, 3, 4, 5].map((i) => look(b.model, { v: i, h: 0, s: 1, l: 1 }));
    return new Set(v).size === 6 && v[0] === look(b.model) && look(b.model, { v: 6, h: 0, s: 1, l: 1 }) === v[0] && look(b.model, { v: 1, h: 10, s: 1.1, l: 1 }) !== v[1];
  }));
}

section('Voo (v0.27): batida de asa anatômica, asas articuladas e o corpo no ritmo');
{
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js/sprites.js'), 'utf8'), { filename: 'js/sprites.js' });
  const fp = Models.flightPose, K = Models.kit, N = Models.FLY_FRAMES;
  const frames = Array.from({ length: N }, (_, i) => fp(i / N));
  const same = (a, b) => ['up', 'fold', 'sweep', 'lag', 'aoa', 'bob', 'pitch'].every((k) => Math.abs(a[k] - b[k]) < 1e-9);
  check('o ciclo tem 6 quadros e fecha em si mesmo (a fase 1 é a 0)', N === 6 && same(fp(0), fp(1)) && same(fp(0.25), fp(1.25)));
  check('no alto as asas ficam erguidas e abertas; embaixo, abaixo do corpo',
    frames[0].up > 60 && frames[0].fold < 0.15 && fp(0.5).up < -20 && Math.max(...frames.map((f) => f.up)) === frames[0].up);
  check('descida (golpe de força): asa esticada e pronada (bordo da frente mais baixo), varrendo para a frente',
    [1, 2].every((i) => frames[i].fold < 0.05 && frames[i].aoa < 0) && frames[3].sweep > frames[0].sweep);
  check('subida (recuperação): a asa dobra e vai supinada (bordo de trás mais baixo)', [4, 5].every((i) => frames[i].fold > 0.5 && frames[i].aoa > 0));
  check('o corpo sobe na descida e afunda na subida (mais alto perto do fim da descida, mais baixo no alto da batida)',
    fp(0.55).bob > 0.95 && fp(0.05).bob < -0.95 && frames.some((f) => f.pitch < -1) && frames.some((f) => f.pitch > 1));
  // a asa articulada: ossos de tamanho fixo, presos no ombro
  const L = [2.1, 2.7, 1.9], sh = [3.8, 11, -0.8], d = (a, b) => K.v3.len(K.v3.sub(a, b));
  const states = frames.concat([K.wingGlide, fp(0.07), fp(0.37), fp(0.63), fp(0.91), Object.assign({}, fp(0), { fold: 1 })]);
  let bones = true, root = true;
  for (const sd of [1, -1]) for (const a of states) for (const amp of [1, 0.82]) {
    const s0 = [sd * sh[0], sh[1], sh[2]], k = K.wingArm(sd, s0, L, a, { amp, base: [8, 0] });
    if (Math.abs(d(k.sh, k.el) - L[0]) > 1e-9 || Math.abs(d(k.el, k.wr) - L[1]) > 1e-9 || Math.abs(d(k.wr, k.tip) - L[2]) > 1e-9) bones = false;
    if (d(k.sh, s0) > 1e-12 || Math.sign(k.wr[0] - s0[0]) !== sd) root = false;
  }
  check('asa articulada: úmero, antebraço e mão do mesmo tamanho em todo quadro (nada estica), dos dois lados', bones);
  check('... a asa gira presa no ombro e fica do lado dela', root);
  const fold = K.wingArm(1, [0, 0, 0], L, Object.assign({}, fp(0), { fold: 1, sweep: 0, lag: 0 }));
  const back = (a, b) => K.v3.dot(K.v3.sub(b, a), fold.Cd);
  check('dobrada em Z, como as aves: o úmero vai para trás, o antebraço volta para a frente (o punho na frente) e a mão vai para trás',
    back(fold.sh, fold.el) > 0 && back(fold.el, fold.wr) < 0 && back(fold.wr, fold.tip) > 0);
  const top = K.wingArm(1, [0, 0, 0], L, frames[0]), bottom = K.wingArm(1, [0, 0, 0], L, fp(0.5));
  check('no alto a asa erguida inclina para trás; embaixo vai para a frente (o caminho da ponta das aves em voo)',
    top.tip[1] > 3 && top.tip[2] < 0 && bottom.tip[1] < -1 && bottom.tip[2] > 0);
  // todos os voadores (aves, míticos alados, deus alado e os chefes alados) montam todas as poses, sem conta quebrada
  const fly = [
    mon({ family: 'bird', seed: 801, parts: { body: 0, head: 0, arms: 1, legs: 2 } }), mon({ family: 'bird', seed: 802, parts: { body: 3, head: 3, arms: 4, legs: 0 } }),
    mon({ family: 'bird', seed: 803, parts: { body: 4, head: 2, arms: 2, legs: 4 } }), mon({ family: 'mythic', seed: 804, parts: { body: 0, head: 0, arms: 0, legs: 0 } }),
    mon({ family: 'mythic', seed: 805, parts: { body: 1, head: 1, arms: 1, legs: 1 } }), mon({ family: 'mythic', seed: 806, parts: { body: 4, head: 2, arms: 4, legs: 3 } }),
    mon({ family: 'god', seed: 807, parts: { body: 2, head: 0, arms: 2, legs: 0 } }),
    Object.assign(mon({ family: 'mythic', seed: 808 }), { model: 'dragao_da_tormenta', size: 2.8 }), Object.assign(mon({ family: 'bird', seed: 809 }), { model: 'furia_dos_ceus', size: 2.8 }),
  ];
  const finite = (B) => B.prims.length > 0 && B.prims.every((p) => p.bc.every(Number.isFinite) && Number.isFinite(p.br) && (!p.m || p.m.every(Number.isFinite)));
  const POSE_LIST = MonsterSprites.FLY.concat(['idle', 'breath', 'atk', 'windup', 'hurt', 'ko1', 'ko2', 'ko3']);
  check('todo voador monta todos os quadros (6 de voo, parado, golpe, preparação, dano e desmaio) sem conta quebrada',
    fly.every((m) => Models.flies(m) && POSE_LIST.every((ps) => finite(Models.build(m, MonsterSprites.POSES[ps].p)))));
  check('... e o corpo inteiro sobe e desce com a batida (mais alto no fim da descida que no alto da batida)',
    fly.every((m) => Models.build(m, { flyPh: 0.5 }).prims[0].bc[1] - Models.build(m, { flyPh: 0 }).prims[0].bc[1] > 0.5));
  const walker = mon({ family: 'canine', seed: 810 }), snake = Object.assign(mon({ family: 'reptile', seed: 811 }), { model: 'dama_das_aguas', size: 2.8 });
  // (v0.48: quem anda em quatro patas usa os quadros do ciclo do passo, step0..step7, no lugar de walkA, walkB e pass)
  const steps = ['walkA', 'walkB', 'pass'], stepsOf = (m) => (Models.quad(m) ? MonsterSprites.QUAD : steps);
  check('quem voa usa os 6 quadros da batida e nenhum quadro de passo; quem anda não ganha quadros de voo',
    fly.every((m) => MonsterSprites.FLY.every((p) => MonsterSprites.posesOf(m).includes(p)) && !steps.concat(MonsterSprites.QUAD).some((p) => MonsterSprites.posesOf(m).includes(p))) &&
    !MonsterSprites.posesOf(walker).some((p) => /^fly/.test(p)) && stepsOf(walker).every((p) => MonsterSprites.posesOf(walker).includes(p)) &&
    MonsterSprites.posesOf(snake).includes('walkC'));
  check('a fase da batida escolhe o quadro: uma batida passa pelos 6, em ordem, e a seguinte repete',
    JSON.stringify(Array.from({ length: 12 }, (_, i) => MonsterSprites.flapPose(i / 6 + 0.01))) === JSON.stringify(MonsterSprites.FLY.concat(MonsterSprites.FLY)));
  // a tela troca os passos pela batida: quem escolhe o quadro do voador sempre passa pela fase da batida
  const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  check('os chefes alados e as montarias aladas usam a asa articulada do kit (nada de cotovelo e punho que só sobem e descem)',
    /membraneWing\(B, sd/.test(src('js/models/bosses.js')) && /featherWing\(B, sd, T\(/.test(src('js/models/bosses.js')) && /Models\.kit\.featherWing\(/.test(src('js/models/mounts.js')) &&
    !/flap \* 1\.6|flap \* 1\.5/.test(src('js/models/bosses.js')) && /js\/models\.js/.test(src('tools/montarias.html')));
  check('a luta, o mapa e a vitrine do título desenham o voador pelos quadros da batida (MonsterSprites.flapPose)',
    /out\.pose = MonsterSprites\.flapPose\(st\.flapPh\)/.test(src('js/render.js')) && /flapPose\(t, hz, ph\) \{ return MonsterSprites\.flapPose/.test(src('js/worldview.js')) &&
    /m\.fly \? MonsterSprites\.flapPose/.test(src('js/titleart.js')) && /fly = Models\.flies\(mon\)/.test(src('js/titleart.js')));   // a vitrine da tela inicial (v0.41)
}

section('Passo de quatro patas (v0.48): pernas de três ossos, a pata parada no chão e o corpo junto');
{
  // pedido do dono do jogo: "todos os monstros (principalmente bosses) e montarias que andam em quatro patas estão com a
  // movimentação amadora e a estética"
  const K = Models.kit, G = Models.G, d = (a, b) => K.v3.len(K.v3.sub(a, b)), src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const Q = MonsterSprites.QUAD;
  check('o ciclo do passo tem 8 quadros (step0..step7), cada um uma fase do ciclo',
    Models.STEP_FRAMES === 8 && Q.length === 8 && Q.every((p, i) => p === 'step' + i && MonsterSprites.POSES[p].p.walkPh === i / 8 && !MonsterSprites.POSES[p].sq));
  // as andaduras: no trote as diagonais juntas; no passo, uma pata de cada vez (três no chão quase o tempo todo)
  const phs = Array.from({ length: 256 }, (_, i) => i / 256);
  const air = (g, ph) => K.gaitState({ walkPh: ph }, { gait: g }).legs.map((l, i) => (l.stance ? '' : i)).join('');
  check('trote: as diagonais andam juntas (fl com hr, fr com hl) e sempre há duas patas no chão',
    phs.every((ph) => ['', '03', '12'].includes(air('trot', ph))));
  const lifts = [];
  for (const ph of phs) for (const i of air('walk', ph)) if (!lifts.includes(+i) && !air('walk', ph - 1 / 256).includes(i)) lifts.push(+i);
  check('passo em quatro tempos: nunca menos de 2 patas no chão, 3 ou mais em 90% do ciclo, e as patas saem na ordem dos quadrúpedes (traseira, dianteira do mesmo lado, depois o outro lado)',
    phs.every((ph) => air('walk', ph).length <= 2) && phs.filter((ph) => air('walk', ph).length <= 1).length >= phs.length * 0.9 &&
    JSON.stringify(lifts.slice(lifts.indexOf(2), lifts.indexOf(2) + 4).concat(lifts.slice(0, lifts.indexOf(2)))) === '[2,0,3,1]', lifts.join());
  // a perna de três ossos: os ossos não mudam de tamanho e as juntas dobram para o lado certo
  const L = [3, 2.6, 1.6], hip = [2, 7, 2];
  let exact = true, side = true, planted = true;
  for (const front of [true, false]) for (const leg of [null, { flex: 0, heel: 0 }, { flex: 1, heel: 0 }, { flex: 0.5, heel: 0 }, { flex: 0, heel: 1 }]) for (const foot of [[2, 0.9, 3], [2, 0.9, 0.5], [2, 2.5, 4], [2.4, 0.9, 1.4], [2, 0.9, 9]]) {
    const c = K.legChain(hip, foot, L, front, leg), reach = d(hip, c.ank) <= (L[0] + L[1]) * 0.985;
    if (d(c.foot, foot) > 1e-12 || Math.abs(d(c.ank, c.foot) - L[2]) > 1e-9) planted = false;
    if (reach ? Math.abs(d(c.hip, c.knee) - L[0]) > 1e-6 || Math.abs(d(c.knee, c.ank) - L[1]) > 1e-6 : Math.abs(d(c.hip, c.knee) / d(c.knee, c.ank) - L[0] / L[1]) > 1e-6) exact = false;
    if (reach && (front ? !(c.knee[2] < (c.hip[2] + c.ank[2]) / 2) : !(c.knee[2] > (c.hip[2] + c.ank[2]) / 2))) side = false;
  }
  check('perna de três ossos (legChain): a pata fica onde foi posta e o osso do pé nunca muda de tamanho', planted);
  check('... os dois ossos de cima não mudam de tamanho quando alcançam (e, quando não alcançam, esticam por igual)', exact);
  check('... o cotovelo da dianteira dobra para trás e o joelho da traseira para a frente', side);
  const fold = (front, flex) => { const c = K.legChain(hip, [2, 0.9, 2], L, front, { flex, heel: 0 }); return c.ank[2] - c.foot[2]; };
  check('... no balanço o punho da dianteira fecha (a pata vira para trás) e o jarrete da traseira dobra', fold(true, 1) > 1.4 && fold(true, 0) < 0.4 && fold(false, 1) < fold(false, 0) - 0.5);
  // quem anda em quatro patas: as famílias e os chefes certos, e todos montam os 8 quadros (e o resto) sem conta quebrada
  const QUAD_BODIES = { canine: [0, 1, 2, 3], feline: [0, 1, 2], reptile: [0, 1, 3], mythic: [0, 1, 2, 3], humanoid: [4] };
  const QUAD_BOSSES = ['rei_do_bosque', 'colosso_de_pedra', 'senhor_das_brasas', 'hidra_do_brejo', 'tigre_da_nevasca', 'quimera_omega', 'tartaruga_mundo'];
  const bodies = [];
  for (const fam of FAMILY_IDS) for (let body = 0; body < 5; body++) bodies.push([fam, body, mon({ family: fam, seed: 830 + body, parts: { body, head: 1, arms: fam === 'mythic' ? 2 : 1, legs: 1 } })]);
  const bosses = Object.keys(BOSS_MODELS).map((id) => [id, Object.assign(mon({ family: 'mythic', seed: 840 }), { model: id, size: 2.8 })]);
  check('andam em quatro patas: Lobo, Buldogue, Galgo, Felpudo, Gato, Leão, Guepardo, Lagarto, Tartaruga, Crocodilo, Centauro e os míticos sem asas; mais ninguém',
    bodies.every(([fam, body, m]) => Models.quad(m) === (QUAD_BODIES[fam] || []).includes(body)) &&
    !Models.quad(mon({ family: 'mythic', seed: 845, parts: { body: 0, head: 0, arms: 0, legs: 0 } })), bodies.filter(([fam, body, m]) => Models.quad(m) !== (QUAD_BODIES[fam] || []).includes(body)).map(([f, b]) => f + b).join());
  check('... e os chefes de quatro patas (Tigre, Rei do Bosque, Quimera, Senhor das Brasas, Hidra, Tartaruga-Mundo e Colosso)',
    bosses.every(([id, m]) => Models.quad(m) === QUAD_BOSSES.includes(id)), bosses.filter(([id, m]) => Models.quad(m) !== QUAD_BOSSES.includes(id)).map(([id]) => id).join());
  const finite = (B) => B.prims.length > 0 && B.prims.every((p) => p.bc.every(Number.isFinite) && Number.isFinite(p.br) && (!p.m || p.m.every(Number.isFinite)));
  const quads = bodies.filter(([, , m]) => Models.quad(m)).map(([, , m]) => m).concat(bosses.filter(([, m]) => Models.quad(m)).map(([, m]) => m));
  const POSES4 = Q.concat(['idle', 'breath', 'atk', 'windup', 'hurt', 'jump', 'ko1', 'ko3']);
  check('todo quadrúpede monta os 8 quadros do passo, parado, golpe, preparação, dano, pulo e desmaio sem conta quebrada',
    quads.every((m) => POSES4.every((p) => finite(Models.build(m, MonsterSprites.POSES[p].p)))));
  check('... e só os quadros dele: os 8 do passo, nenhum walkA/walkB/pass; quem anda de pé continua com os de sempre',
    quads.every((m) => Q.every((p) => MonsterSprites.posesOf(m).includes(p)) && !['walkA', 'walkB', 'pass'].some((p) => MonsterSprites.posesOf(m).includes(p))) &&
    bodies.filter(([, , m]) => !Models.quad(m) && !Models.flies(m)).every(([, , m]) => !MonsterSprites.posesOf(m).some((p) => /^step/.test(p))));
  check('o quadro sai da fase: um ciclo passa pelos 8 em ordem; quem anda de pé alterna walkA, passagem, walkB, passagem',
    JSON.stringify(Array.from({ length: 16 }, (_, i) => MonsterSprites.stepPose(quads[0], i / 8 + 0.01))) === JSON.stringify(Q.concat(Q)) &&
    JSON.stringify([0, 0.25, 0.5, 0.75].map((ph) => MonsterSprites.stepPose(bodies.find(([f]) => f === 'humanoid')[2], ph + 0.01))) === JSON.stringify(['walkA', 'pass', 'walkB', 'pass']));
  // a pata parada no chão acompanha o chão: enquanto apoia, ela vai para trás exatamente o que o corpo anda (a tela avança
  // a fase pela distância andada, Models.stepLength), sem subir nem descer
  const pawAt = (m, ph, g) => { const ps = Models.build(m, { walkPh: ph }).prims.filter((p) => p.g === g); let lo = ps[0]; for (const p of ps) if (p.bc[1] < lo.bc[1]) lo = p; return lo.bc; };
  const slide = (m, a, b) => { const p1 = pawAt(m, a, G.fl), p2 = pawAt(m, b, G.fl); return Math.abs(p2[2] - p1[2] + Models.stepLength(m) * (b - a)) + Math.abs(p2[1] - p1[1]) + Math.abs(p2[0] - p1[0]); };
  const lobo = mon({ family: 'canine', seed: 850, parts: { body: 0, head: 0, arms: 0, legs: 0 } }), tigre = bosses.find(([id]) => id === 'tigre_da_nevasca')[1];
  check('a pata no apoio não patina: anda para trás o mesmo que o corpo anda para a frente (trote do Lobo e passo do Tigre)',
    slide(lobo, 0.1, 0.4) < 1e-6 && slide(tigre, 0.3, 0.7) < 1e-6, slide(lobo, 0.1, 0.4) + ' / ' + slide(tigre, 0.3, 0.7));
  const bodyY = (m) => Q.map((p) => { const ps = Models.build(m, MonsterSprites.POSES[p].p).prims.filter((q) => q.g === G.body); return ps[0].bc[1]; });
  check('o corpo sobe e desce no passo (dentro do quadro, sem esticar o sprite)', quads.every((m) => { const y = bodyY(m); return Math.max(...y) - Math.min(...y) > 0.05; }));
  let lands = true;
  for (const m of [lobo, tigre]) { let n = 0; for (let i = 0; i < 256; i++) if (Models.footfall(m, i / 256, (i + 1) / 256)) n++; if (n !== 2) lands = false; }
  check('as patas da frente pousam duas vezes por ciclo (a tela treme com as passadas dos chefes nesses quadros)', lands && Models.footfall(tigre, 0, 1) && !Models.footfall(tigre, 0.5, 0.5));
  check('a luta, o mapa e o gerador escolhem o quadro pela fase do passo e avançam pela passada de cada um',
    /Models\.stepLength\(f\.mon\)/.test(src('js/render.js')) && /out\.pose = MonsterSprites\.stepPose\(f\.mon, st\.walkPh\)/.test(src('js/render.js')) &&
    /out\.land = Models\.footfall\(/.test(src('js/render.js')) && /f\.boss && an\.land/.test(src('js/render.js')) &&
    /stepOf\(mon, walkPh\) \{ return MonsterSprites\.stepPose\(mon, Models\.quad\(mon\)/.test(src('js/worldview.js')) && !/'walkA', 'pass', 'walkB', 'pass'\]\[/.test(src('js/worldview.js')) &&
    /Models\.quad\(a\.mon\)\) drawInto\(a\.canvas, a, MonsterSprites\.stepPose\(/.test(src('tools/gerador.html')));
  check('nenhum modelo usa mais o passo antigo de duas poses (quadLegs saiu do kit)', !/quadLegs\(/.test(src('js/models.js')) &&
    ['canine', 'feline', 'reptile', 'mythic', 'humanoid', 'bosses'].every((f) => !/\bquadLegs\(/.test(src('js/models/' + f + '.js')) && /legChain\(/.test(src('js/models/' + f + '.js'))));
  // as montarias de quatro patas: pernas de três ossos, a pata girando com o osso no galope
  const pawM = (id, pose) => { const ps = Mounts.build(id, pose).prims.filter((p) => p.g === 10 && p.t === 0); let lo = ps[0]; for (const p of ps) if (p.bc[1] < lo.bc[1]) lo = p; return lo; };
  check('montarias de quatro patas: pernas de três ossos (o punho e o jarrete dobram no galope) e a pata gira com o osso',
    /function leg3\(/.test(src('js/models/mounts.js')) && (src('js/models/mounts.js').match(/leg3\(B, hip, ftp/g) || []).length >= 2 &&
    !pawM('lobo', 'idle').m && Array.from({ length: Mounts.RUN }, (_, i) => pawM('lobo', 'run' + i)).some((p) => p.m) &&
    ['lobo', 'lince', 'loboAlfa', 'tigre', 'unicornio', 'tartaruga'].every((id) => Array.from({ length: Mounts.RUN }, (_, i) => finite(Mounts.build(id, 'run' + i))).every(Boolean)));
}

section('Troca de título à mão (v0.48)');
{
  // pedido do dono do jogo: "precisamos facilitar o acesso ao menu de troca de títulos"
  const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  check('a janela dos títulos lista os que o jogador tem (e "Sem título") e troca com um toque pelo servidor (char.title)',
    /titlePicker\(\) \{/.test(src('js/social.js')) && /Game\.cmd\('char\.title', \{ title: t \}\)/.test(src('js/social.js')) && /'Sem título'/.test(src('js/social.js')));
  check('o cartão do jogador com o botão "Trocar título" fica no alto do Menu, do Social e das Conquistas',
    /UI\.screenHead\('Menu'\),\s*Screens\.meCard\(\)/.test(src('js/game.js')) && /UI\.screenHead\('Social'\),\s*Screens\.meCard\(\)/.test(src('js/social.js')) &&
    /const me = Screens\.meCard\(\);\s*if \(me\) body\.appendChild\(me\)/.test(src('js/systems.js')) && /Trocar título/.test(src('js/social.js')));
  check('tocar no próprio personagem no mapa abre o menu dele, com "Trocar título" em primeiro',
    /Screens\.selfMenu\(\)/.test(src('js/worldview.js')) && /selfMenu\(\) \{[\s\S]{0,700}Screens\.titlePicker\(\)/.test(src('js/social.js')));
  check('as opções da janela são alvos de toque grandes', /\.title-opt \{[^}]*min-height: 44px/.test(src('css/style.css')));
  // (v0.49, pedido do dono do jogo: "ao selecionar um título ele deve ser exibido globalmente abaixo do nome do
  // personagem") o mapa desenha o título de todo jogador (o meu também) embaixo do nome, e a troca chega na hora
  const wv = src('js/worldview.js');
  check('no mapa, o título de cada jogador fica embaixo do nome (o nome sobe uma linha) e a placa inteira não cobre a vizinha',
    /const title = e\.kind === 'player' && e\.title \? String\(e\.title\) : null;/.test(wv) && /- \(lines - 1\) \* LH;/.test(wv)
    && /if \(title\) \{ this\.labels\.push\(\{ x: fx, y: top \+ LH, w: tw \}\); this\.drawTitle\(ctx, title, fx, top \+ LH\); \}/.test(wv)
    && /l\.y < top \+ lines \* LH && l\.y \+ LH > top/.test(wv));
  check('... e a troca de título vale na hora para quem está no mapa (o "+" do servidor atualiza o título)', /e\.title = p\.title \|\| null;/.test(src('js/world.js'))
    && /ctx\.after = \(\) => H\.world\.refreshCharacter\(ctx\.account\.id, ctx\.char\);/.test(src('server/progress.js')));
}

section('Golpe com as mãos e visual das raças (v0.28)');
{
  const K = Models.kit, d = (a, b) => K.v3.len(K.v3.sub(a, b)), src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  // braço de dois ossos: alcança o alvo sem esticar os ossos; longe demais, estica na direção dele
  const sh = [3, 10, 0], near = K.ik2(sh, [4, 6, 3], 3, 2.8, [1, -0.5, -0.5]), far = K.ik2(sh, [3, 10, 20], 3, 2.8, [1, -0.5, -0.5]);
  check('braço de dois ossos (ik2): ombro-cotovelo e cotovelo-mão do tamanho certo, a mão no alvo quando alcança',
    Math.abs(d(sh, near.el) - 3) < 1e-6 && Math.abs(d(near.el, near.hand) - 2.8) < 1e-6 && d(near.hand, [4, 6, 3]) < 1e-6 && Math.abs(d(sh, far.hand) - 5.8 * 0.995) < 1e-6 && far.hand[2] > 5);
  // golpe: a mão da frente (-x, a que fica perto da câmera de lado) vai para a frente, na altura do peito; a outra recua;
  // conjuração: as duas para a frente; desmaio: as mãos voltam ao lugar
  const rest = [4, 6, 1], ht = (pose, sd) => K.handTarget(pose, sd, [sd * 3, 10, 0], [sd * rest[0], rest[1], rest[2]], 6);
  check('golpe com a mão (handTarget): a da frente vai ao alvo abaixo do ombro, a outra recua; na conjuração as duas vão para a frente',
    ht({ atk: 1 }, -1)[2] > 5 && ht({ atk: 1 }, -1)[1] < 10 && ht({ atk: 1 }, 1)[2] < 0 && ht({ atk: -1 }, -1)[2] > 4 && ht({ atk: -1 }, 1)[2] > 4 &&
    ht({ atk: 1, ko: 1 }, -1)[2] === rest[2] && ht({}, -1)[0] === -rest[0]);
  check('quem tem mãos golpeia e conjura com elas (os modelos com braços usam o kit das mãos)',
    ['js/models/humanoid.js', 'js/models/god.js', 'js/models/ghost.js', 'js/models/aberration.js', 'js/models/canine.js', 'js/models/feline.js', 'js/models/reptile.js']
      .every((f) => /handTarget\(/.test(src(f)) && /ik2\(/.test(src(f))) && /ik2\(/.test(src('js/models/bosses.js')) && /ik2\(/.test(src('js/models/elemental.js')));
  // a mão da frente do humanoide de fato avança no golpe (a peça mais à frente do braço de -x)
  const hum = mon({ family: 'humanoid', seed: 821, parts: { body: 0, head: 4, arms: 0, legs: 0 }, element: 'earth' });
  const front = (pose) => Math.max(...Models.build(hum, pose).prims.filter((p) => p.g === Models.G.armR).map((p) => p.bc[2]));
  check('... e a mão da frente do humanoide avança no golpe e na conjuração', front({ atk: 1 }) > front({}) + 2 && front({ atk: -1 }) > front({}) + 1);
  // a Guardiã da Alvorada voa (asas de penas batendo) e monta todos os quadros
  const dawn = Object.assign(mon({ family: 'god', seed: 822 }), { model: 'guardia_da_alvorada', size: 2.8 });
  check('a Guardiã da Alvorada voa e monta os 6 quadros de voo, o golpe e o desmaio',
    Models.flies(dawn) && MonsterSprites.FLY.concat(['atk', 'windup', 'ko3']).every((ps) => Models.build(dawn, MonsterSprites.POSES[ps].p).prims.every((p) => p.bc.every(Number.isFinite))));
  // elementais: o corpo é do elemento (o Núcleo de fogo tem fogo, o de água tem água, a nuvem de trovões é nuvem)
  const el = (body, element) => new Set(Models.build(mon({ family: 'elemental', seed: 823, parts: { body, head: 2, arms: 0, legs: 0 }, element }), {}).prims.map((p) => p.mat));
  const M = Models.M;
  check('elementais feitos do elemento: bola de fogo, aglomerado de água, nuvem de trovões e asteroide',
    el(0, 'fire').has(M.flame) && el(0, 'water').has(M.water) && el(2, 'electric').has(M.cloud) && el(0, 'earth').has(M.rock) && !el(0, 'water').has(M.flame));
}

section('Serpente que rasteja, Noiva Fantasma, ente e elementais flutuando (v0.28.1)');
{
  const G = Models.G, M = Models.M, avg = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  // ponto mais baixo exato de cada peça (elipsoide, cone, caixa arredondada e toro, girados ou não)
  const low = (p) => {
    const m = p.m, ey = (i) => (m ? Math.abs(m[i * 3 + 1]) : i === 1 ? 1 : 0);
    switch (p.t) {
      case 0: return p.cy - Math.hypot(ey(0) * p.rx, ey(1) * p.ry, ey(2) * p.rz);
      case 1: return Math.min(p.ay - p.r1, p.ay + p.bay - p.r2);
      case 2: return p.cy - (ey(0) * p.hx + ey(1) * p.hy + ey(2) * p.hz) - p.r;
      default: return p.cy - p.R * Math.sqrt(Math.max(0, 1 - ey(1) * ey(1))) - p.r;
    }
  };
  // Corpo de Serpente: rasteja como a Dama das Águas (4 quadros de onda diferentes); no desmaio fica deitada (a cauda não sobe)
  const serp = mon({ family: 'reptile', seed: 831, parts: { body: 2, head: 4, arms: 0, legs: 0 }, element: 'earth' });
  const wave = (w) => Models.build(serp, { walk: w }).prims.filter((p) => p.g === G.body).reduce((t, p) => t + p.bc[0], 0).toFixed(3);
  const tallest = (pose) => Math.max(...Models.build(serp, pose).prims.filter((p) => p.g === G.body).map((p) => p.bc[1]));
  check('o Corpo de Serpente rasteja como a Dama das Águas: 4 quadros de onda diferentes e, no desmaio, deitado no chão',
    Models.slithers(serp) && !Models.slithers(mon({ family: 'reptile', seed: 832, parts: { body: 0, head: 0, arms: 0, legs: 0 }, element: 'earth' })) &&
    new Set([0, 1, 2, -1].map(wave)).size === 4 && tallest({ ko: 1 }) < tallest({}) * 0.35);
  // Noiva Fantasma (no lugar do Espectro Serpente): encaixa com todas as cabeças, braços e partes de baixo
  let fits = 0;
  for (let h = 0; h < 5; h++) for (let a = 0; a < 5; a++) for (let l = 0; l < 5; l++) {
    const ps = Models.build(mon({ family: 'ghost', seed: 840 + h * 25 + a * 5 + l, parts: { body: 4, head: h, arms: a, legs: l }, element: 'water' }), {}).prims;
    const ys = (g) => ps.filter((p) => p.g === g).map((p) => p.bc[1]);
    if (Math.max(...ys(G.head)) > Math.max(...ys(G.armL), ...ys(G.armR)) && Math.min(...ys(G.tail)) < Math.min(...ys(G.body))) fits++;
  }
  check('a Noiva Fantasma encaixa com as 5 cabeças, os 5 braços e as 5 partes de baixo (rosto em cima, braços nos ombros, a parte de baixo embaixo)',
    fits === 125 && FAMILIES.ghost.parts.body[4].name === 'Noiva Fantasma' && !FAMILIES.ghost.parts.body.some((p) => /Serpente/.test(p.name)), fits + '/125');
  // Árvore Sagrada: um ente (braços de galho com dedos de graveto, rosto na cabeça e raízes)
  const tree = Models.build(mon({ family: 'god', seed: 850, parts: { body: 3, head: 0, arms: 0, legs: 0 }, element: 'earth' }), {});
  check('a Árvore Sagrada é um ente: braços de madeira, rosto (olhos e boca) e raízes no pé do tronco',
    tree.prims.filter((p) => (p.g === G.armL || p.g === G.armR) && p.mat === M.wood).length >= 8 && tree.decals.length >= 3 &&
    tree.prims.filter((p) => p.g === G.tail && p.mat === M.wood).length >= 8);
  // elementais: todos flutuam (nenhuma peça chega ao chão, parado ou andando) e andam sem passadas (braços e pernas juntos)
  let floats = 0, together = 0, lowest = Infinity, n = 0;
  for (let b = 0; b < 5; b++) for (let l = 0; l < 5; l++) for (const element of ['fire', 'water', 'electric', 'earth']) {
    const m = mon({ family: 'elemental', seed: 860 + b * 5 + l, parts: { body: b, head: 0, arms: 0, legs: l }, element });
    n++;
    if (Models.hovers(m)) floats++;
    for (const w of [0, 1, -1]) lowest = Math.min(lowest, ...Models.build(m, { walk: w }).prims.map(low));
    const A = Models.build(m, { walk: 1 }).prims, Bk = Models.build(m, { walk: -1 }).prims;
    const d = (g, k) => avg(A.filter((p) => p.g === g).map((p) => p.bc[k])) - avg(Bk.filter((p) => p.g === g).map((p) => p.bc[k]));
    const arms = Math.sign(d(G.armL, 1)) === Math.sign(d(G.armR, 1));
    const legs = l !== 1 || d(G.tail, 2) < 0;   // as raízes vão juntas para trás no andar
    if (arms && legs) together++;
  }
  check('todo elemental flutua (também com Raízes Elementais e Base Sólida): nada chega ao chão, parado ou andando',
    floats === n && lowest > 0.3, 'flutuam ' + floats + '/' + n + ', ponto mais baixo ' + lowest.toFixed(2));
  check('... e anda numa onda no ar, sem passadas: os braços balançam juntos e as raízes vão juntas para trás', together === n, together + '/' + n);
}

section('Raízes Elementais e Lótus Sagrada (v0.28.2)');
{
  const G = Models.G, M = Models.M;
  const low = (p) => {
    const m = p.m, ey = (i) => (m ? Math.abs(m[i * 3 + 1]) : i === 1 ? 1 : 0);
    switch (p.t) {
      case 0: return p.cy - Math.hypot(ey(0) * p.rx, ey(1) * p.ry, ey(2) * p.rz);
      case 1: return Math.min(p.ay - p.r1, p.ay + p.bay - p.r2);
      case 2: return p.cy - (ey(0) * p.hx + ey(1) * p.hy + ey(2) * p.hz) - p.r;
      default: return p.cy - p.R * Math.sqrt(Math.max(0, 1 - ey(1) * ey(1))) - p.r;
    }
  };
  // as partes trocaram de nome e de desenho (v0.28.2); desde a v0.45 cada parte tem 2 habilidades só dela
  const legsOf = (f) => FAMILIES[f].parts.legs;
  check('Pernas de Pedra viraram Raízes Elementais e o Pedestal virou a Lótus Sagrada (com as habilidades da v0.45)',
    legsOf('elemental')[1].name === 'Raízes Elementais' && legsOf('elemental')[1].pool.map(abilityBaseId).join() === 'rootSnare,quake' &&
    legsOf('god')[1].name === 'Lótus Sagrada' && legsOf('god')[1].pool.map(abilityBaseId).join() === 'fortify,stoneWall' &&
    !Object.values(FAMILIES).some((F) => F.parts.legs.some((p) => p.name === 'Pernas de Pedra' || p.name === 'Pedestal')));
  // as raízes são do próprio elemento (lava, água, raio, pedra)
  const roots = (element) => new Set(Models.build(mon({ family: 'elemental', seed: 880, parts: { body: 1, head: 0, arms: 0, legs: 1 }, element }), {}).prims.filter((p) => p.g === G.tail).map((p) => p.mat));
  check('as Raízes Elementais são do elemento: lava, água, raio e pedra',
    roots('fire').has(M.magma) && roots('water').has(M.water) && roots('electric').has(M.volt) && roots('earth').has(M.rock) && !roots('water').has(M.magma));
  // a lótus: o deus flutua sobre a flor (pétalas rosadas), nada chega ao chão
  let ok = 0, lowest = Infinity;
  for (let b = 0; b < 5; b++) {
    const m = mon({ family: 'god', seed: 890 + b, parts: { body: b, head: 0, arms: 0, legs: 1 }, element: 'water' });
    const ps = Models.build(m, {}).prims;
    lowest = Math.min(lowest, ...ps.map(low));
    if (Models.hovers(m) && !Models.flies(m) && ps.filter((p) => p.mat === M.pink).length >= 20) ok++;
  }
  check('o deus flutua sobre a Lótus Sagrada (a flor com as pétalas, sem tocar o chão), com qualquer corpo', ok === 5 && lowest > 0.3, ok + '/5, ponto mais baixo ' + lowest.toFixed(2));
}

section('Traços com efeito real');
{
  const bt = arena([mon({ family: 'canine', seed: 601 })], [mon({ family: 'canine', seed: 602 })]);
  const [fa, fb] = bt.fighters;
  fa.mods = {}; fa.tfx = traitFx(['hunter'], null); fb.mods = {};
  const full = bt.dmgDealtMult(fa, fb);
  fb.hp = fb.maxHp * 0.3;
  check('Caçador: +30% de dano em alvo com menos de 40% da vida', Math.abs(bt.dmgDealtMult(fa, fb) / full - 1.3) < 1e-9);
  fb.tfx = traitFx(['resilient'], null);
  bt.dealDamage(fa, fb, 1e6, { type: 'true' });
  check('Resiliente: o primeiro golpe fatal deixa com 1 de vida', !fb.ko && Math.abs(fb.hp - 1) < 1e-9);
  bt.removeStatus(fb, 'phased');
  bt.dealDamage(fa, fb, 1e6, { type: 'true' });
  check('... só uma vez por luta', fb.ko);
}

section('Traços ditam a IA (v0.18): o traço natural é o cérebro (v0.43: um só)');
{
  check('todo traço tem o seu comportamento (brain) e o motor usa cada um', TRAIT_IDS.every((id) => TRAITS[id].brain && TRAITS[id].brain.length > 20)
    && TRAIT_IDS.every((id) => new RegExp('W\\.' + id + '\\b|tw\\(f, \'' + id + '\'\\)|brain\\.' + id + '\\b').test(fs.readFileSync(path.join(ROOT, 'js/battle.js'), 'utf8'))),
    TRAIT_IDS.filter((id) => !new RegExp('W\\.' + id + '\\b|tw\\(f, \'' + id + '\'\\)|brain\\.' + id + '\\b').test(fs.readFileSync(path.join(ROOT, 'js/battle.js'), 'utf8'))).join());
  check('o natural vale 1 (o que vier depois não conta); chefe não tem cérebro', JSON.stringify(brainOf(['strategist', 'caretaker'])) === '{"strategist":1}'
    && Object.keys(arena([mon({ family: 'canine', seed: 1201 })], [Object.assign(mon({ family: 'canine', seed: 1202 }), { boss: { hp: 2 } })]).fighters[1].brain).length === 0);
  const A = ABILITIES, setup = (brain, n) => {
    const bt = arena([mon({ family: 'canine', seed: 1203 }), mon({ family: 'fish', seed: 1204 })], Array.from({ length: n || 2 }, (_, i) => mon({ family: 'reptile', seed: 1210 + i })));
    bt.fighters.forEach((f) => { quiet(f); f.brain = {}; });
    const f = bt.fighters[0];
    f.brain = brain;
    return { bt, f, al: bt.fighters[1], e1: bt.fighters[2], e2: bt.fighters[3] };
  };
  // Estrategista: sempre interrompe com controle (até conjurações curtas); os outros, às vezes e só nas demoradas
  const tryCut = (brain, total) => {
    let n = 0;
    for (let i = 0; i < 200; i++) {
      const { bt, f, e1, e2 } = setup(brain);
      f.specials = [A.silencingHowl, A.venomFang]; f.intent = A.venomFang; f.intentT = 9;
      f.x = 200; f.y = 200; e1.x = 240; e1.y = 200; e2.x = 400; e2.y = 300;
      bt.rng = makeRng(500 + i);
      e1.cast = { kind: 'special', ab: A.meteor, t: 0, total };
      bt.think(f);
      if (f.intent === A.silencingHowl && f.target === e1) n++;
    }
    return n;
  };
  const sLong = tryCut({ strategist: 1 }, 0.8), sShort = tryCut({ strategist: 1 }, 0.3), aLong = tryCut({ aggressive: 1 }, 0.8), aShort = tryCut({ aggressive: 1 }, 0.3);
  check('Estrategista: sempre larga tudo para interromper quem conjura, até conjurações curtas', sLong === 200 && sShort === 200, sLong + ' e ' + sShort + ' de 200');
  check('... os outros só às vezes (e nunca nas curtas)', aLong > 40 && aLong < 130 && aShort === 0, aLong + ' e ' + aShort + ' de 200');
  {
    const { bt, f } = setup({ strategist: 1 });
    f.specials = [A.silencingHowl, A.venomFang];
    check('Estrategista: guarda energia para o controle (gasta só o que passa do custo dele)', bt.reserveFor(f, A.venomFang) === A.silencingHowl.cost && bt.reserveFor(f, A.silencingHowl) === 0);
  }
  // alvo: o Agressivo vai no mais perto; o Caçador, no de menos vida
  const pick = (brain) => {
    const { bt, f, e1, e2 } = setup(brain);
    f.x = 150; f.y = 200; e1.x = 200; e1.y = 200; e2.x = 360; e2.y = 200; e2.hp = e2.maxHp * 0.3; f.target = null;
    return bt.chooseTarget(f, [e1, e2]) === e1 ? 'perto' : 'ferido';
  };
  check('Agressivo vai no inimigo mais perto; Caçador, no de menos vida', pick({ aggressive: 1 }) === 'perto' && pick({ hunter: 1 }) === 'ferido', pick({ aggressive: 1 }) + ' / ' + pick({ hunter: 1 }));
  {
    const { bt, f, e1, e2 } = setup({ stubborn: 1 });
    f.x = 150; f.y = 200; e1.x = 200; e1.y = 200; e2.x = 300; e2.y = 200;
    f.target = e1;
    bt.addStatus(f, 'taunted', 3, { src: e2 }, e2);
    const stub = bt.chooseTarget(f, [e1, e2]);
    f.brain = {};
    check('Teimoso não troca de alvo nem com Provocação (os outros obedecem)', stub === e1 && bt.chooseTarget(f, [e1, e2]) === e2);
  }
  {
    const { bt, f, al, e1, e2 } = setup({ protector: 1 });
    f.x = 150; f.y = 200; al.x = 300; al.y = 260; al.maxHp = al.hp = 1000; f.maxHp = f.hp = 5000;
    e1.x = 180; e1.y = 200; e1.target = f; e2.x = 330; e2.y = 260; e2.target = al;
    check('Protetor: vai em quem ameaça o aliado mais frágil, mesmo com outro inimigo em cima dele', bt.chooseTarget(f, [e1, e2]) === e2);
    f.target = e2;
    const g = bt.movementGoal(f);
    check('... e fica entre o aliado frágil e a ameaça', g && Math.abs(g.x - (al.x * 0.55 + e2.x * 0.45)) < 1e-6 && g.stop === 6);
  }
  {
    const { bt, f, al, e1, e2 } = setup({});
    f.x = 200; f.y = 200; e1.x = 260; e1.y = 170; e2.x = 260; e2.y = 230; f.target = null;
    bt.calls[0] = { by: al, t: e2 };
    const withCall = bt.chooseTarget(f, [e1, e2]);
    bt.calls[0] = { by: al, t: e1 };
    check('Líder: os aliados vão no alvo que ele escolheu', withCall === e2 && bt.chooseTarget(f, [e1, e2]) === e1);
    al.brain = { leader: 1 }; al.target = null;
    bt.think(al);
    check('... e quem escolhe é o Líder', bt.calls[0] && bt.calls[0].by === al && bt.calls[0].t === al.target);
  }
  {
    const { bt, f, al, e1, e2 } = setup({ vengeful: 1 });
    f.x = 150; f.y = 200; e1.x = 190; e1.y = 200; e2.x = 380; e2.y = 300;
    bt.knockOut(al, e2);
    check('Vingativo: vai atrás de quem derrubou um aliado, mesmo longe', bt.grudge[0] === e2 && bt.chooseTarget(f, [e1, e2]) === e2);
  }
  {
    const { bt, f, al } = setup({ caretaker: 1 });
    f.specials = [A.healingLight, A.venomFang]; f.intent = A.venomFang; f.intentT = 9;
    al.x = f.x + 40; al.y = f.y; al.hp = al.maxHp * 0.2;
    bt.think(f);
    check('Cuidador: aliado quase caindo -> larga o resto e vai curar', f.intent === A.healingLight);
    al.hp = al.maxHp * 0.6;
    check('... e com aliado ferido guarda energia para a cura', bt.reserveFor(f, A.venomFang) === A.healingLight.cost);
  }
  {
    const { bt, f } = setup({ defensive: 1 });
    f.specials = [A.fortify]; f.energy = 100;
    f.threat = { at: 0, type: 'area', x: f.x + 5, y: f.y, r: 30 };
    bt.checkThreats(f);
    check('Defensivo: golpe anunciado vindo -> ergue a defesa antes dele', f.cast && f.cast.ab === A.fortify);
  }
  {
    const { bt, f } = setup({ patient: 1 });
    f.intent = A.quake; f.energy = 10;
    const pat = [0, 1, 2, 3, 4].every(() => !bt.wantsBasic(f));
    f.brain = { aggressive: 1 };
    check('Paciente segura a energia para a especial; Agressivo gasta assim que pode', pat && [0, 1, 2, 3, 4].every(() => bt.wantsBasic(f)));
  }
  {
    const flees = (brain, hp) => { const { bt, f, e1 } = setup(brain); f.x = 200; f.y = 200; e1.x = 240; e1.y = 200; f.target = e1; f.hp = f.maxHp * hp; f.intent = null; const g = bt.movementGoal(f); return !!(g && g.x < f.x - 20); };
    check('Covarde foge ferido (45% da vida); Resiliente e Impetuoso nunca fogem', flees({ cowardly: 1 }, 0.4) && !flees({ resilient: 1 }, 0.1) && !flees({ reckless: 1 }, 0.1));
  }
  {
    const { bt, f, al, e1, e2 } = setup({ loner: 1 }, 3), e3 = bt.fighters[4];
    f.x = 150; f.y = 200; al.x = 170; al.y = 210; al.target = e1;
    e1.x = 230; e1.y = 200; e3.x = 240; e3.y = 230; e2.x = 330; e2.y = 120; f.target = null;
    const lone = bt.chooseTarget(f, [e1, e2, e3]);
    f.brain = {};
    check('Solitário: vai no inimigo isolado que ninguém da equipe ataca (os outros, no mais perto)', lone === e2 && bt.chooseTarget(f, [e1, e2, e3]) !== e2);
  }
}

section('Reações novas, Eletrocutar em cadeia e Petrificar estilhaçando');
{
  const sc = reactionCase('water', 'charged');
  check('Água em Eletrizado (Curto-Circuito): atordoa', !!sc.bt.hasStatus(sc.fb, 'stunned'));
  const qm = reactionCase('earth', 'wet');
  check('Terra em Molhado (Atoleiro): preso e lento', !!qm.bt.hasStatus(qm.fb, 'rooted') && !!qm.bt.hasStatus(qm.fb, 'slowed'));
  const A = mon({ family: 'elemental', element: 'earth', seed: 11 }), B = mon({ family: 'reptile', element: 'earth', seed: 12 });
  const bt = arena([A], [B]);
  const [fa, fb] = bt.fighters;
  fb.mods = {}; fa.energy = 10; fb.energy = 50;
  bt.addStatus(fb, 'charged', 5);
  bt.dealDamage(fa, fb, 100, { type: 'elemental', element: 'earth' });
  check('Terra em Eletrizado (Aterramento): a energia passa para quem atacou', fb.energy < 50 && fa.energy > 10, fa.energy + ' / ' + fb.energy);
  const X = mon({ family: 'elemental', element: 'electric', seed: 21 });
  const Y1 = mon({ family: 'reptile', element: 'earth', seed: 22 }), Y2 = mon({ family: 'reptile', element: 'earth', seed: 23 });
  const b2 = arena([X], [Y1, Y2]);
  const [fx, fy1, fy2] = b2.fighters;
  for (const f of [fy1, fy2]) { f.mods = {}; f.tfx = {}; f.hp = f.maxHp = 1e5; }
  fy1.x = 200; fy1.y = 200; fy2.x = 240; fy2.y = 200;
  b2.addStatus(fy1, 'wet', 5); b2.addStatus(fy2, 'wet', 5);
  const done = b2.dealDamage(fx, fy1, 100, { type: 'elemental', element: 'electric' });
  check('Eletrocutar salta para outro inimigo Molhado por perto (60%)', Math.abs((1e5 - fy2.hp) - done * ELEMENT_TUNING.electrocuteChain * (1 + (fx.tfx.reaction || 0))) < 1e-6 && !b2.hasStatus(fy2, 'wet'));
  const pet = reactionCase('water', 'earthed');
  pet.bt.updateStatuses(pet.fb, 0.1);
  pet.bt.removeStatus(pet.fb, 'exposed');   // (se quem atacou for Controlador)
  const base = reactionCase('water', null);
  const hp0 = pet.fb.hp;
  pet.bt.dealDamage(pet.bt.fighters[0], pet.fb, 100, { type: 'true' });
  const hpB = base.fb.hp;
  base.bt.dealDamage(base.bt.fighters[0], base.fb, 100, { type: 'true' });
  check('golpe no Petrificado estilhaça: +50% e acaba a pedra', Math.abs((hp0 - pet.fb.hp) / (hpB - base.fb.hp) - 1.5) < 1e-9 && !pet.bt.hasStatus(pet.fb, 'petrified'));
}

section('Ataque Combinado (dois elementos atacando juntos)');
{
  const A1 = mon({ family: 'elemental', element: 'water', seed: 501 }), A2 = mon({ family: 'elemental', element: 'electric', seed: 502 });
  const bt = arena([A1, A2], [mon({ family: 'reptile', element: 'fire', seed: 503 })]);
  const [f1, f2, fe] = bt.fighters;
  fe.hp = fe.maxHp = 1e5; fe.mods = {};
  f1.x = 200; f1.y = 250; f2.x = 230; f2.y = 250; fe.x = 215; fe.y = 200;
  f2.energy = 100; f2.cast = null; f2.specials = [ABILITIES.jet];
  const saved = BOND_TUNING.jointBaseChance;
  BOND_TUNING.jointBaseChance = 100;
  const dmgAb = f1.specials.find((s) => s.tags.includes('damage')) || ABILITIES.jet;
  bt.startCast(f1, Object.assign({}, dmgAb, { cast: 0.5 }), fe, 'special');
  BOND_TUNING.jointBaseChance = saved;
  const combo = bt.aoes.find((a) => a.kind === 'combo');
  check('ataque conjunto de Água + Eletricidade prepara a Tempestade Elétrica', bt.stats.joint === 1 && combo && combo.key === 'electric+water');
  const hp0 = fe.hp;
  for (let t = 0; combo && t < combo.delay + 0.1; t += SIM_DT) bt.updateAoes(SIM_DT);
  check('Tempestade Elétrica: dano e atordoamento no alvo', fe.hp < hp0 && !!bt.hasStatus(fe, 'stunned') && bt.stats.combos === 1);
}

section('Selvagem Alfa (vale por 3)');
{
  const W = mon({ family: 'canine', seed: 401 });
  const normal = arena([mon({ seed: 402 })], [JSON.parse(JSON.stringify(W))], { mode: 'trainer' }).fighters[1];
  const alpha = arena([mon({ seed: 402 })], [JSON.parse(JSON.stringify(W))], { mode: 'wild', alpha: 2 }).fighters[1];
  check('Alfa só no modo selvagem, com o nível da região', !normal.alpha && alpha.alpha && alpha.alpha.tier === 2);
  check('Alfa tem ' + ALPHA.hp + 'x a vida', Math.abs(alpha.maxHp / normal.maxHp - ALPHA.hp) < 1e-9);
  check('efeitos em % da vida usam a vida de um monstro normal', Math.abs(alpha.pctHp - normal.pctHp) < 1e-9);
  const bt = arena([mon({ seed: 403 })], [mon({ seed: 404 })], { mode: 'wild', alpha: 3 });
  check('a tática padrão é 3 e o Alfa resiste mais a controle', bt.tactics[1] === 3 && bt.fighters[1].alpha.tier === 3);
}

section('Docilização: revanche com 15% da vida');
{
  const A = mon({ family: 'canine', level: 30, seed: 61 }), B = mon({ family: 'bird', level: 2, seed: 62 });
  const bt = simulateBattle({ teamA: [A], teamB: [B], biome: 'forest', seed: 3 });
  check('vitória contra o selvagem', bt.winner === 0);
  bt.refight(ECONOMY.refightHpFrac);
  const w = bt.realFighters(1)[0];
  check('selvagem volta com 15% da vida', !w.ko && Math.abs(w.hp / w.maxHp - 0.15) < 1e-9);
  check('chance = docilidade × eficácia', Math.abs(docilityChance(B) * POTIONS.serene.efficacy - docilityChance(B) * 0.85) < 1e-12);
}

section('Docilização pela diferença de nível (v0.34)');
{
  // o selvagem comparado ao monstro mais forte de quem lutou: mesmo nível ou abaixo, mais fácil; acima, bem mais difícil
  check('mesmo nível: ×' + fmtNum(TAME_LEVEL.same) + ' (mais fácil que antes)', tameLevelMult(20, 20) === TAME_LEVEL.same && TAME_LEVEL.same > 1);
  check('cada nível abaixo soma ' + fmtNum(TAME_LEVEL.perBelow) + ' (até ×' + fmtNum(TAME_LEVEL.max) + ')', Math.abs(tameLevelMult(17, 20) - (TAME_LEVEL.same + 3 * TAME_LEVEL.perBelow)) < 1e-12 && tameLevelMult(1, 60) === TAME_LEVEL.max);
  check('cada nível acima corta pela metade (1 acima ×0,8; 3 acima ×0,2; 5 acima ×0,05)', Math.abs(tameLevelMult(21, 20) - 0.8) < 1e-12 && Math.abs(tameLevelMult(23, 20) - 0.2) < 1e-12 && Math.abs(tameLevelMult(25, 20) - 0.05) < 1e-12);
  let mono = true;
  for (let d = -15; d < 12; d++) if (tameLevelMult(30 + d + 1, 30) > tameLevelMult(30 + d, 30) + 1e-12) mono = false;
  check('quanto mais alto o selvagem, mais difícil (nunca sobe)', mono);
  const W = mon({ family: 'canine', level: 10, seed: 63 });
  const exp = docilityChance(W) * tameLevelMult(10, 10) * POTIONS.docile.efficacy * 1.1;
  check('chance final = docilidade × nível × eficácia × (1 + bônus)', Math.abs(tameChance(W, 10, POTIONS.docile.efficacy, 0.1) - Math.min(0.99, exp)) < 1e-12);
  check('a chance nunca passa de 99%', tameChance(W, 90, 5, 3) === 0.99);
  check('no começo do jogo a Poção Dócil fica bem mais fácil no mesmo nível', tameChance(W, 10, POTIONS.docile.efficacy, 0) > docilityChance(W) * POTIONS.docile.efficacy * 1.5);
  check('5 níveis acima da equipe: menos de 1/10 da chance de antes', tameChance(W, 5, POTIONS.docile.efficacy, 0) < docilityChance(W) * POTIONS.docile.efficacy / 10);
  // o servidor e a tela fazem a mesma conta, a partir do mais forte de quem lutou
  const gsrc = fs.readFileSync(path.join(ROOT, 'server/game.js'), 'utf8'), csrc = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
  check('o servidor sorteia com tameChance e o mais forte da equipe da luta', /G\.tameChance\(wild, top,/.test(gsrc) && /const top = Math\.max\(1, \.\.\.rec\.setup\.teamA\.map/.test(gsrc));
  check('a tela mostra a mesma conta (tameChance com potionEfficacy, o mais forte da luta)', /const eff = potionEfficacy\(p, wild, \{ pack: !!ctx\.pack \}\)/.test(csrc) && /tameChance\(wild, top, eff, extra\)/.test(csrc)
    && /G\.potionEfficacy\(potion, wild, \{ pack: rec\.setup\.mode === 'pack' \}\)/.test(gsrc) && /ctx\.teamTop = Math\.max\(1, \.\.\.r\.battle\.setup\.teamA\.map/.test(csrc));
}

section('Poções garantidas (v0.40): nada comprado depende de sorte');
{
  check('a garantida docila mesmo quando o sorteio falharia (chance zero, sorteio 0,999)', tameSucceeds(POTIONS.harmonySure, 0, 0.999) && tameSucceeds(POTIONS.sovereignSure, 0, 0.999) && tameSucceeds(POTIONS.celestialSure, 0, 0.999));
  check('as outras continuam no sorteio do servidor (docila só se o sorteio ficar abaixo da chance)', !tameSucceeds(POTIONS.harmony, 0.5, 0.999) && tameSucceeds(POTIONS.harmony, 0.5, 0.1) && !tameSucceeds(POTIONS.celestial, 0.03, 0.5));
  check('Harmonia Garantida: para selvagens, só da Loja de Cristais (fora da loja de ouro e sem receita)', WILD_POTION_IDS.includes('harmonySure') && POTIONS.harmonySure.sure && POTIONS.harmonySure.crystalOnly && !POTIONS.harmonySure.boss
    && !POTIONS.harmonySure.craft && !POTIONS.harmonySure.price && CRYSTAL_SHOP.harmonySure && CRYSTAL_SHOP.harmonySure.goods.potions.harmonySure === 1
    && !Object.values(JOB_RECIPES).some((r) => r.out && r.out.potion && POTIONS[r.out.potion].crystalOnly));
  const gsrc = fs.readFileSync(path.join(ROOT, 'server/game.js'), 'utf8'), bsrc = fs.readFileSync(path.join(ROOT, 'server/bosses.js'), 'utf8');
  check('o servidor decide com tameSucceeds nas duas docilizações (selvagem e chefe)', /G\.tameSucceeds\(pot, chance, rand\(\)\)/.test(gsrc) && /G\.tameSucceeds\(pot, def\.capture \* pot\.efficacy, H\.rand\(\)\)/.test(bsrc));
}

section('Poções por estágio, curas mais caras e bandos mais difíceis (v0.42)');
{
  // poções: uma escada (cada estágio, uma poção mais forte e mais cara), cada uma boa até um nível
  const LADDER = ['docile', 'serene', 'harmony', 'ethereal', 'astral'];
  check('escada da loja: cada poção abre num nível mais alto, custa mais e é mais forte que a anterior',
    LADDER.every((id, i) => !i || (POTIONS[id].level > POTIONS[LADDER[i - 1]].level && POTIONS[id].price > POTIONS[LADDER[i - 1]].price && POTIONS[id].efficacy > POTIONS[LADDER[i - 1]].efficacy)),
    LADDER.map((id) => id + ' nv ' + POTIONS[id].level + ' · ' + POTIONS[id].price + ' · ' + POTIONS[id].efficacy).join(' | '));
  check('cada uma vale inteira até depois de a seguinte abrir na loja (estágios que se cruzam) e a última vale em qualquer nível',
    LADDER.every((id, i) => i === LADDER.length - 1 ? !POTIONS[id].upTo : POTIONS[id].upTo >= POTIONS[LADDER[i + 1]].level));
  check('o preço sobe junto com o ouro das lutas do estágio (Dócil ~1 vitória, Astral ~4 vitórias de um Alfa do nível em que abre)',
    POTIONS.docile.price <= battleGold(POTIONS.docile.level + 5, 'wild') * ECONOMY.wildAlphaMult * 1.5 && POTIONS.astral.price >= battleGold(POTIONS.astral.level, 'wild') * ECONOMY.wildAlphaMult * 2);
  const W = (family, level) => ({ family, level });
  check('até o nível dela a eficácia é a cheia', potionEfficacy('docile', W('canine', POTIONS.docile.upTo)) === POTIONS.docile.efficacy && potionStageMult('serene', 1) === 1);
  check('acima dele, ' + Math.round(POTION_STAGE.perLevel * 100) + '% a menos por nível', Math.abs(potionEfficacy('docile', W('canine', POTIONS.docile.upTo + 5)) - POTIONS.docile.efficacy * (1 - 5 * POTION_STAGE.perLevel)) < 1e-12
    && POTION_STAGE.perLevel >= 0.05);
  check('... até no mínimo ' + Math.round(POTION_STAGE.min * 100) + '% dela', Math.abs(potionStageMult('docile', 100) - POTION_STAGE.min) < 1e-12 && potionStageMult('harmony', 90) === POTION_STAGE.min);
  check('a Astral, a Divina e as do Fabricante valem inteiras em qualquer nível', ['astral', 'divine', 'radiant', 'primordial'].every((id) => potionStageMult(id, 100) === 1));
  check('as do Fabricante continuam as melhores (mais que a Astral da loja)', POTIONS.radiant.efficacy > POTIONS.astral.efficacy && POTIONS.primordial.efficacy > POTIONS.radiant.efficacy && POTIONS.radiant.craft && POTIONS.primordial.craft);
  check('Poção do Bando: fraca no geral, a melhor da loja do estágio dela contra bando', potionEfficacy('pack', W('canine', 20), { pack: true }) === POTIONS.pack.efficacy * POTIONS.pack.vsPack
    && potionEfficacy('pack', W('canine', 20)) === POTIONS.pack.efficacy && potionEfficacy('pack', W('canine', 20), { pack: true }) > potionEfficacy('harmony', W('canine', 20)));
  check('Poção Divina: fraca no geral, fortíssima em Deuses e Criaturas Míticas (raças raras)', isRareWild(W('god', 40)) && isRareWild(W('mythic', 40)) && !isRareWild(W('canine', 40))
    && Math.abs(potionEfficacy('divine', W('mythic', 40)) - POTIONS.divine.efficacy * POTIONS.divine.vsRare) < 1e-12 && potionEfficacy('divine', W('fish', 40)) === POTIONS.divine.efficacy
    && potionEfficacy('divine', W('god', 40)) > potionEfficacy('astral', W('god', 40)));
  // a poção de um estágio passado não compensa: 12 níveis acima do estágio dela, precisa de 5 vezes mais tentativas que a do estágio
  check('a poção de um estágio passado não compensa (12 níveis acima do estágio, menos de 1/5 da eficácia da poção do estágio)',
    LADDER.slice(0, -1).every((id, i) => potionEfficacy(id, W('canine', POTIONS[id].upTo + 12)) < potionEfficacy(LADDER[i + 1], W('canine', POTIONS[id].upTo + 12)) / 5));
  check('todo nível tem a poção dele na loja (vale inteira desde que abre até o 100)', (() => { for (let L = 1; L <= 100; L++) if (!LADDER.some((id) => potionShopLevel(id) <= L && potionStageMult(id, L) === 1)) return false; return true; })());
  // os achados: a poção que cai é a que ainda vale inteira no nível do monstro
  const ids = DROP_RATES.potion.ids;
  check('a poção que cai de um selvagem é a do estágio dele (inteira no nível em que começa a cair; a anterior já perde força)',
    ids.every(([from, id], i) => potionStageMult(id, from) === 1 && (!i || potionStageMult(ids[i - 1][1], from) < 1)) && dropRates(100).potionId === 'astral',
    ids.map(([from, id]) => from + ':' + id).join(' '));
  const gsrc = fs.readFileSync(path.join(ROOT, 'server/game.js'), 'utf8');
  check('a loja confere o nível no servidor (o monstro mais forte do jogador) e diz o nível e o que ainda está fechado',
    /topMonsterLevel\(p\) < G\.potionShopLevel\(id\)/.test(gsrc) && /level: G\.potionShopLevel\(id\), locked:/.test(gsrc));

  // curas: mais caras e cada uma com o seu papel (a Canção Serena só cura; o Purificar purifica)
  const A = ABILITIES;
  const HEALS = ['healingLight', 'soothingSong', 'lifeGift', 'rejuvenate', 'healRain', 'sanctuary', 'garden', 'cocoon', 'blessing'];
  check('toda cura custa 30 de energia ou mais (Luz Curativa 36, Canção Serena 38)', HEALS.every((id) => A[id].cost >= 30) && A.healingLight.cost >= 34 && A.soothingSong.cost > A.healingLight.cost,
    HEALS.map((id) => id + ' ' + A[id].cost).join(' · '));
  check('quem purifica cura pouco (Purificar: menos de 1/4 da Luz Curativa; Chuva Curativa: menos que a Canção Serena)',
    A.purify.power < A.healingLight.power / 4 && A.healRain.tickHeal * A.healRain.duration / 0.5 < A.soothingSong.power && (A.purify.tags || []).includes('cleanse') && !(A.soothingSong.tags || []).includes('cleanse'));
  {
    const bt = arena([mon({ family: 'fish', seed: 931 }), mon({ family: 'reptile', seed: 932 })], [mon({ family: 'canine', seed: 933 })]);
    const [h, a] = bt.realFighters(0).map((f) => quiet(f));
    h.x = 100; h.y = 200; a.x = 140; a.y = 200; bt.fighters[2].x = ARENA_W - 20;
    a.hp = a.maxHp * 0.5;
    bt.addStatus(a, 'weakened', 6, {}, bt.fighters[2]);
    const hp0 = a.hp;
    bt.executeAbility(h, A.soothingSong, h, null);
    check('Canção Serena: cura, mas não tira mais os efeitos negativos', a.hp > hp0 && !!bt.hasStatus(a, 'weakened'));
    const hp1 = a.hp;
    bt.executeAbility(h, A.purify, h, null);
    check('Purificar: tira os efeitos negativos de quem está perto e cura pouco', !bt.hasStatus(a, 'weakened') && a.hp > hp1 && a.hp - hp1 < (hp1 - hp0) / 2);
  }
  {
    const head = FAMILIES.fish.parts.head.findIndex((p) => p.pool.includes('purify'));
    const old = generateMonster({ family: 'fish', level: 10, rng: makeRng(5), parts: { body: 0, head, arms: 0, legs: 0 } });
    old.abilities.special1 = 'soothingSong_fish';
    check('peixe salvo com a Canção Serena na Cabeça Martelo fica com o Purificar, a sucessora (fitPools)', head >= 0 && fitPools(old) === 1 && old.abilities.special1 === 'purify');
  }
  check('a Purificação continua respondendo às provas (Miasma, Ar Tóxico) em pelo menos 2 raças: Peixe (Purificar) e Deus (Chuva Curativa)',
    (ABILITY_KEYS.purify || []).includes('purificacao') && (ABILITY_KEYS.healRain || []).includes('purificacao') && !(ABILITY_KEYS.soothingSong || []).includes('purificacao')
    && ['fish', 'god'].every((fid) => FAMILIES[fid].keys.includes('purificacao')));

  // bandos: caçam uma região acima, mais fortes, e rendem mais que um Alfa
  check('bandos caçam com a tática e os comportamentos de uma região acima (até o 3)', packTierOf(0) === 1 && packTierOf(1) === 2 && packTierOf(2) === 3 && packTierOf(3) === 3);
  check('bandos com 20% mais vida e 10% mais dano que antes (bando de 4: ' + PACK.hp[4] + ' / ' + PACK.dmg[4] + ')', Math.abs(PACK.hp[4] - 0.715 * 1.2) < 1e-9 && Math.abs(PACK.dmg[4] - 0.63 * 1.1) < 1e-9);
  check('a Ilha dos Desafios fica igual (o extra da ilha desceu na mesma proporção)', Math.abs(PACK.hp[4] * CHALLENGE.hp - 0.715 * 3.5) < 1e-9 && Math.abs(PACK.dmg[4] * CHALLENGE.dmg - 0.63 * 2.8) < 1e-9);
  check('vencer um bando rende mais que um Alfa (ECONOMY.packMult) e o servidor usa packTierOf', ECONOMY.packMult > 1
    && /enc\.pack \? G\.packTierOf\(tier\)/.test(gsrc) && /pack: enc\.pack \? G\.packTierOf\(tier\) : undefined/.test(gsrc) && /rec\.setup\.mode === 'pack' \? E\.packMult : 1/.test(gsrc));
}

section('Traços: 1 natural e 2 de batalha, aprendidos lutando (v0.43)');
{
  check('15 traços de batalha (com os vínculos), cada um com nome, cor, texto e, os de feito, uma meta e efeitos', BATTLE_TRAIT_IDS.length >= 15
    && BATTLE_TRAIT_IDS.every((id) => { const t = BATTLE_TRAITS[id]; return t.name && t.color && t.desc && t.how && (t.bond || (t.goal && DEED_KEYS.includes(t.goal.deed) && t.goal.n > 0 && t.fx && Object.keys(t.fx).length)); })
    && BATTLE_TRAIT_IDS.filter((id) => BATTLE_TRAITS[id].bond).sort().join() === 'companions,lovers');
  check('nenhum traço de batalha repete o nome de um traço de personalidade ou de outro de batalha', new Set(BATTLE_TRAIT_IDS.map((id) => BATTLE_TRAITS[id].name).concat(TRAIT_IDS.map((id) => TRAITS[id].name))).size === BATTLE_TRAIT_IDS.length + TRAIT_IDS.length);
  // todo efeito dos traços de batalha é lido pelo motor (o mesmo vocabulário dos traços de personalidade, mais vsBoss e vsPack)
  const bsrc = fs.readFileSync(path.join(ROOT, 'js/battle.js'), 'utf8');
  const keys = [...new Set(BATTLE_TRAIT_IDS.flatMap((id) => Object.keys(BATTLE_TRAITS[id].fx || {})))];
  check('todo efeito dos traços de batalha é lido pelo motor', keys.every((k) => new RegExp('(tfx|tf|t)\\.' + k + '\\b').test(bsrc)), keys.filter((k) => !new RegExp('(tfx|tf|t)\\.' + k + '\\b').test(bsrc)).join());
  check('2 espaços de batalha; os efeitos somam com o do natural (sem afinidade)', BTRAIT_SLOTS === 2
    && Math.abs(traitFx(['hunter'], 'striker', [{ id: 'executioner' }]).execute - (0.3 * TRAIT_AFFINITY + BATTLE_TRAITS.executioner.fx.execute)) < 1e-9
    && !traitFx(['hunter'], null, [{ id: 'companions', partner: 'x' }]).dmg);
  const gen = generateMonster({ family: 'canine', level: 10, rng: makeRng(77) });
  check('monstro gerado tem só o traço natural', gen.traits.length === 1 && TRAITS[gen.traits[0]]);
  // mesma semente, o mesmo monstro de antes (o sorteio do antigo segundo traço continua, sem uso)
  const g1 = generateMonster({ family: 'feline', level: 20, rng: makeRng(5150) }), g2 = generateMonster({ family: 'feline', level: 20, rng: makeRng(5150) });
  const noId = (m) => JSON.stringify(Object.assign({}, m, { id: null }));
  check('a geração continua determinística', noId(g1) === noId(g2));
  // Matador de Gigantes e Caçador de Bandos: dano a mais só no alvo certo
  const A1 = mon({ family: 'canine', seed: 4301 }), B1 = mon({ family: 'reptile', seed: 4302 });
  A1.btraits = [{ id: 'giantSlayer' }, { id: 'packHunter' }];
  const bt = arena([A1], [B1]);
  const [fa, fb] = bt.fighters;
  const base = bt.dmgDealtMult(fa, fb);
  fb.boss = { dmg: 1 };
  const vsBoss = bt.dmgDealtMult(fa, fb);
  fb.boss = null; fb.pack = { n: 3, lead: false, tier: 0 };
  const vsPack = bt.dmgDealtMult(fa, fb) / bt.packDmg(fb, fa) * (bt.packDmg(fb, fa) || 1);
  check('Matador de Gigantes: +' + Math.round(BATTLE_TRAITS.giantSlayer.fx.vsBoss * 100) + '% de dano em chefe', Math.abs(vsBoss / base - (1 + BATTLE_TRAITS.giantSlayer.fx.vsBoss)) < 1e-9, (vsBoss / base).toFixed(3));
  check('Caçador de Bandos: +' + Math.round(BATTLE_TRAITS.packHunter.fx.vsPack * 100) + '% de dano em monstro de bando', Math.abs(vsPack / base - (1 + BATTLE_TRAITS.packHunter.fx.vsPack)) < 1e-6, (vsPack / base).toFixed(3));
  // sem traço de batalha, a luta é a mesma de sempre (lutas iguais no servidor e no aparelho)
  const viaJson = (x) => JSON.parse(JSON.stringify(x));
  const sA = [mon({ family: 'bird', seed: 4310 }), mon({ family: 'ghost', seed: 4311 })], sB = [mon({ family: 'feline', seed: 4312 })];
  const c1 = battleChecksum(runToEnd(new Battle({ teamA: viaJson(sA), teamB: viaJson(sB), biome: 'forest', seed: 99, headless: true, mode: 'trainer' })));
  const c2 = battleChecksum(runToEnd(new Battle({ teamA: viaJson(sA).map((m) => Object.assign(m, { btraits: [] })), teamB: viaJson(sB), biome: 'forest', seed: 99, headless: true, mode: 'trainer' })));
  check('espaços de batalha vazios não mudam a luta', c1 === c2);
  // o andamento das metas
  const pm = { deeds: { kos: 12, battles: 60 }, learned: ['veteran'] };
  const prog = deedProgress(pm);
  check('metas: quanto falta para cada traço de feito (o aprendido aparece como aprendido)', prog.find((x) => x.id === 'executioner').have === 12 && prog.find((x) => x.id === 'executioner').need === BATTLE_TRAITS.executioner.goal.n
    && prog.find((x) => x.id === 'veteran').done && !prog.some((x) => x.id === 'companions'));
  // a tela e o servidor
  const gsrc = fs.readFileSync(path.join(ROOT, 'server/game.js'), 'utf8'), psrc = fs.readFileSync(path.join(ROOT, 'server/progress.js'), 'utf8');
  check('o servidor soma os feitos e ensina os traços nas lutas da natureza, de chefe e da ilha',
    /progress\.recordDeeds\(m, b\.fighters\.find/.test(gsrc) && /H\.progress\.recordDeeds\(m, f, \{ won, boss: true/.test(fs.readFileSync(path.join(ROOT, 'server/bosses.js'), 'utf8'))
    && /H\.progress\.recordDeeds\(mm\.m, f, \{ won, boss: false, pack: true/.test(fs.readFileSync(path.join(ROOT, 'server/challenge.js'), 'utf8')) && /function learnFromDeeds/.test(psrc));
  check('o Laboratório só põe em uso traço que o monstro aprendeu e respeita o cadeado', /m\.learned\.includes\(a\.trait\)/.test(gsrc) && /cur && cur\.lock/.test(gsrc) && /m\.natLock\) fail/.test(gsrc));
}

section('Níveis de 1 a 100 e experiência');
{
  const m = mon({ family: 'fish', level: 1, seed: 71 });
  const r = addXp(m, xpToNext(1) + 1);
  check('ganhar XP sobe de nível', r.levelsGained >= 1 && m.level >= 2);
  addXp(m, 1e9);
  check('nível máximo 100', m.level === 100);
}

section('Mutação de partes');
{
  const m = mon({ family: 'fish', element: 'water', seed: 81 });
  mutatePart(m, 'special', FAMILIES.fish.parts.special.findIndex((s) => s.element === 'fire'), makeRng(1));
  check('trocar a parte especial muda o elemento', m.element === 'fire');
  mutatePart(m, 'head', 1, makeRng(2));
  check('trocar a cabeça sorteia a habilidade do novo leque', FAMILIES.fish.parts.head[1].pool.includes(m.abilities.special1));
}

section('Estabilidade (batalhas aleatórias em vários níveis)');
{
  let errs = 0, bad = 0, unfinished = 0;
  for (let i = 0; i < 150; i++) {
    const rng = makeRng(777 + i);
    const L = rng.pick([1, 5, 20, 50, 100]);
    const A = Array.from({ length: rng.int(1, 3) }, () => generateMonster({ level: L, rng }));
    const B = Array.from({ length: rng.int(1, 3) }, () => generateMonster({ level: L, rng }));
    try {
      const b = simulateBattle({ teamA: A, teamB: B, biome: rng.pick(BIOME_IDS), seed: rng.int(1, 1e9) });
      if (b.state !== 'ended') unfinished++;
      for (const f of b.fighters) if (![f.x, f.y, f.hp, f.energy].every(Number.isFinite)) bad++;
    } catch (e) { errs++; console.log(e); }
  }
  check('sem exceções', errs === 0, errs + '');
  check('sem valores inválidos', bad === 0, bad + '');
  check('todas terminam', unfinished === 0, unfinished + '');
}

section('Terreno: habilidades deixam o chão com o efeito do elemento, e os chãos reagem entre si');
// lutador "quieto": sem passivas, traços nem esquiva, com muita vida (os testes medem um efeito por vez)
function quiet(f, hp) { f.mods = {}; f.tfx = {}; f.evasion = 0; f.ai.dodge = 0; f.ai.evade = 0; f.ai.prop = 0; f.maxHp = f.hp = hp || 5000; return f; }
function duel(elA, elB, extra) {
  const A = mon({ family: 'elemental', element: elA || 'fire', seed: 501 }), B = mon({ family: 'reptile', element: elB || 'earth', seed: 502 });
  const bt = arena([A], [B], extra);
  const [fa, fb] = bt.fighters;
  quiet(fa); quiet(fb);
  fa.x = 150; fa.y = 200; fb.x = 300; fb.y = 200;
  return { bt, fa, fb };
}
const tick = (bt, s) => { for (let i = 0; i < Math.round(s / SIM_DT); i++) bt.updateZones(SIM_DT); };
{
  let { bt, fa, fb } = duel('fire');
  const z = bt.leaveGround(fa, fb.x, fb.y, 20, 4, 2);
  const hp0 = fb.hp;
  tick(bt, 0.6);
  check('chão em chamas: fere quem pisa e faz pegar fogo', z && z.ground === 'fire' && fb.hp < hp0 && !!bt.hasStatus(fb, 'burning'));
  ({ bt, fa, fb } = duel('water'));
  bt.leaveGround(fa, fb.x, fb.y, 20, 4, 2);
  const hp1 = fb.hp;
  tick(bt, 0.6);
  check('chão encharcado: molha e atrasa, sem dano', !!bt.hasStatus(fb, 'wet') && !!bt.hasStatus(fb, 'slowed') && fb.hp === hp1);
  // fogo na água vira vapor; água no fogo apaga (vapor); terra na água vira areia movediça; eletricidade eletrifica a poça
  ({ bt, fa, fb } = duel('water', 'fire'));
  const w = bt.leaveGround(fa, 240, 200, 24, 5, 2);
  const f2 = bt.leaveGround(fb, 240, 200, 16, 5, 2);
  check('fogo na poça: vira vapor e a poça some', !f2 && w.done && bt.zones.some((q) => q.style === 'steam'));
  ({ bt, fa, fb } = duel('fire', 'water'));
  const fz = bt.leaveGround(fa, 240, 200, 24, 5, 2);
  bt.leaveGround(fb, 240, 200, 16, 5, 2);
  check('água no fogo: apaga (vapor)', fz.done && bt.zones.some((q) => q.style === 'steam'));
  ({ bt, fa, fb } = duel('water', 'earth'));
  bt.leaveGround(fa, 240, 200, 24, 5, 2);
  bt.leaveGround(fb, 240, 200, 16, 5, 2);
  check('terra na poça: areia movediça', bt.zones.some((q) => q.style === 'quicksand' && !q.done));
  ({ bt, fa, fb } = duel('water', 'electric'));
  bt.leaveGround(fa, 240, 200, 30, 5, 2);
  const ez = bt.leaveGround(fb, 250, 205, 12, 5, 2);
  check('eletricidade na poça: a poça inteira fica eletrificada', ez && ez.ground === 'electric' && ez.r >= 30 && ez.x === 240);
  // o fogo incendeia o arbusto e se espalha; a chuva curativa apaga o fogo
  ({ bt, fa, fb } = duel('fire'));
  bt.addProp('bush', 250, 200); bt.addProp('bush', 272, 200);
  bt.leaveGround(fa, 244, 200, 18, 4, 2);
  check('fogo no chão incendeia arbustos (e o fogo se espalha para o do lado)', !bt.props.some((p) => p.type === 'bush') && bt.zones.filter((q) => q.ground === 'fire').length >= 3);
  fb.side = 0;
  bt.executeAbility(fb, ABILITIES.healRain, fb, null);
  bt.updateZones(SIM_DT);
  check('Chuva Curativa apaga o fogo do chão', !bt.zones.some((q) => q.ground === 'fire' && !q.done));
}

section('Habilidades novas: área, cenário, cura, efeitos negativos e roubo de vida');
{
  // Sopro Contínuo: prende o monstro canalizando, fere várias vezes e deixa o chão
  let { bt, fa, fb } = duel('fire');
  fb.x = fa.x + 50;
  const hits = [];
  const orig = bt.applyAbilityHit.bind(bt);
  bt.applyAbilityHit = (s, t, ab, o) => { if (ab.id === 'channelBreath') hits.push(t.id); return orig(s, t, ab, o); };
  bt.executeAbility(fa, ABILITIES.channelBreath, fb, null);
  const channeling = fa.action && fa.action.type === 'channel';
  for (let i = 0; i < 1.8 / SIM_DT && fa.action; i++) bt.updateAction(fa, SIM_DT);
  check('Sopro Contínuo: canaliza, acerta várias vezes e deixa o chão em chamas', channeling && hits.length >= 6 && bt.zones.filter((q) => q.ground === 'fire').length >= 2, hits.length + ' acertos');
  ({ bt, fa, fb } = duel('electric'));
  bt.executeAbility(fa, ABILITIES.elementRain, fb, null);
  check('Chuva Elemental: 5 impactos seguidos na área', bt.aoes.filter((a) => a.kind === 'rain').length === 5 && bt.aoes[0].x === fb.x);
  // Marca Explosiva: gruda no alvo e explode depois em quem estiver em volta
  ({ bt, fa, fb } = duel('fire'));
  const C2 = mon({ family: 'reptile', seed: 503 });
  const bt2 = arena([mon({ family: 'elemental', element: 'fire', seed: 501 })], [mon({ family: 'reptile', seed: 502 }), C2]);
  const [a2, b2, c2] = bt2.fighters.map((f) => quiet(f));
  a2.x = 150; a2.y = 200; b2.x = 300; b2.y = 200; c2.x = 320; c2.y = 214;
  bt2.executeAbility(a2, ABILITIES.stickyBomb, b2, null);
  const h0 = [b2.hp, c2.hp];
  b2.x = 310;   // o alvo anda: a carga vai junto
  for (let i = 0; i < 2.1 / SIM_DT; i++) bt2.updateAoes(SIM_DT);
  check('Marca Explosiva: segue o alvo e explode nele e em quem está perto', b2.hp < h0[0] && c2.hp < h0[1] && !bt2.aoes.some((a) => a.kind === 'bomb'));
  // Terremoto: arremessa as pedras e caixotes por perto nos inimigos
  ({ bt, fa, fb } = duel('earth'));
  bt.addProp('rock', fa.x + 40, fa.y); bt.addProp('crate', fa.x - 30, fa.y + 20);
  bt.executeAbility(fa, ABILITIES.quake, fa, null);
  check('Terremoto: as pedras e caixotes ao redor voam nos inimigos', bt.props.length === 0 && bt.projectiles.filter((p) => p.prop).length === 2);
  // Desmoronamento: pedras ficam no chão por um tempo
  ({ bt, fa, fb } = duel('earth'));
  bt.executeAbility(fa, ABILITIES.rockfall, fb, null);
  for (let i = 0; i < 1.1 / SIM_DT; i++) bt.updateAoes(SIM_DT);
  const rocks = bt.props.filter((p) => p.type === 'rock');
  check('Desmoronamento: fere, atordoa e deixa pedras no chão', !!bt.hasStatus(fb, 'stunned') && rocks.length >= 2 && rocks.every((p) => p.expire > bt.time));
  bt.time += 20; bt.updateProps(SIM_DT);
  check('as pedras do Desmoronamento somem depois', !bt.props.some((p) => p.type === 'rock'));
  // Onda: deixa o chão por onde passa
  ({ bt, fa, fb } = duel('water'));
  fb.x = 420;
  bt.executeAbility(fa, ABILITIES.wave, fb, null);
  for (let i = 0; i < 1.2 / SIM_DT; i++) bt.updateProjectiles(SIM_DT);
  check('Onda: deixa poças pelo caminho', bt.zones.filter((q) => q.ground === 'water').length >= 3);
  // Teia: prende e deixa a teia no chão
  ({ bt, fa, fb } = duel('earth'));
  bt.executeAbility(fa, ABILITIES.web, fb, null);
  for (let i = 0; i < 0.5 / SIM_DT; i++) bt.updateAoes(SIM_DT);
  check('Teia: prende o alvo e fica no chão', !!bt.hasStatus(fb, 'rooted') && bt.zones.some((q) => q.style === 'web'));
  // Jardim Vital: abóboras só para a própria equipe
  ({ bt, fa, fb } = duel('earth'));
  fa.hp = fa.maxHp * 0.4;
  bt.executeAbility(fa, ABILITIES.garden, fa, null);
  const fruits = bt.props.filter((p) => p.planted);
  fb.hp = fb.maxHp * 0.3; fb.ai.prop = 1;
  let stole = false;
  for (let i = 0; i < 40; i++) { fb.prop.cd = 0; fb.prop.goal = null; bt.thinkProps(fb); if (fb.prop.goal && fb.prop.goal.planted) stole = true; }
  fa.prop.cd = 0; bt.thinkProps(fa);
  check('Jardim Vital: planta abóboras que só a própria equipe come', fruits.length >= 1 && fruits.every((p) => p.side === fa.side) && !stole && fa.prop.goal && fa.prop.goal.planted);
  // Totem Elemental: dispara sozinho no inimigo mais perto
  ({ bt, fa, fb } = duel('electric'));
  fb.x = fa.x + 120;
  bt.executeAbility(fa, ABILITIES.totem, fb, null);
  const tot = bt.props.find((p) => p.type === 'totem');
  const h2 = fb.hp;
  for (let i = 0; i < 2 / SIM_DT; i++) bt.updateProps(SIM_DT);
  check('Totem Elemental: dispara sozinho no inimigo perto dele', tot && tot.owner === fa && fb.hp < h2);
  // Troca de Lugar, Casulo, Doação de Vida
  const bt3 = arena([mon({ family: 'reptile', seed: 510 }), mon({ family: 'canine', seed: 511 })], [mon({ family: 'feline', seed: 512 })]);
  const [t1, t2, e1] = bt3.fighters.map((f) => quiet(f));
  t1.x = 100; t1.y = 250; t2.x = 300; t2.y = 200; e1.x = 320; e1.y = 200;
  bt3.executeAbility(t1, ABILITIES.swap, t2, null);
  check('Troca de Lugar: troca as posições, protege o aliado e provoca o inimigo', t1.x === 300 && t2.x === 100 && !!bt3.hasStatus(t2, 'phased') && t2.shield > 0 && bt3.hasStatus(e1, 'taunted') && e1.target === t1);
  bt3.executeAbility(t1, ABILITIES.cocoon, t2, null);
  const h3 = t2.hp;
  bt3.dealDamage(e1, t2, 500, { type: 'physical' });
  check('Casulo: não pode ser alvo nem recebe dano', !bt3.targetable(t2) && t2.hp === h3);
  t2.hp = t2.maxHp * 0.5;
  for (let i = 0; i < 2.1 / SIM_DT; i++) bt3.updateStatuses(t2, SIM_DT);
  check('Casulo: ao sair, recupera vida', !bt3.hasStatus(t2, 'cocooned') && t2.hp > t2.maxHp * 0.5);
  t2.hp = t2.maxHp * 0.3;
  const hs = [t1.hp, t2.hp];
  bt3.executeAbility(t1, ABILITIES.lifeGift, t2, null);
  check('Doação de Vida: dá vida própria ao aliado (que recupera mais)', t1.hp < hs[0] && t2.hp - hs[1] > hs[0] - t1.hp);
  // roubo de vida: habilidade, Sede de Sangue (dobro em quem sangra) e Pacto de Sangue
  ({ bt, fa, fb } = duel('earth'));
  fa.hp = fa.maxHp * 0.5; fb.x = fa.x + fa.radius + fb.radius + 2;
  let h4 = fa.hp, d4 = fb.hp;
  bt.applyAbilityHit(fa, fb, Object.assign({}, ABILITIES.vampBite, { apply: null }), { melee: true, noCrit: true });
  check('Mordida Vampírica: recupera 70% do dano', Math.abs((fa.hp - h4) - (d4 - fb.hp) * 0.7) < 1e-6 && fa.hp > h4);
  fa.mods = { lifesteal: 0.12, bleedSteal: true };
  h4 = fa.hp; d4 = fb.hp;
  bt.applyAbilityHit(fa, fb, ABILITIES.claw, { melee: true, noCrit: true, isBasic: true });
  const plain = (fa.hp - h4) / (d4 - fb.hp);
  bt.addStatus(fb, 'bleeding', 5, { src: fa });
  h4 = fa.hp; d4 = fb.hp;
  bt.applyAbilityHit(fa, fb, Object.assign({}, ABILITIES.claw, { hit: null }), { melee: true, noCrit: true, isBasic: true });
  const vsBleed = (fa.hp - h4) / (d4 - fb.hp);
  check('Sede de Sangue: 12% do dano (24% em quem sangra)', Math.abs(plain - 0.12) < 1e-6 && Math.abs(vsBleed - 0.24) < 1e-6, plain.toFixed(3) + ' / ' + vsBleed.toFixed(3));
  const bt4 = arena([mon({ family: 'canine', seed: 520 }), mon({ family: 'canine', seed: 521 })], [mon({ family: 'feline', seed: 522 })]);
  const [p1, p2] = bt4.fighters.map((f) => quiet(f));
  p1.x = 100; p1.y = 200; p2.x = 160; p2.y = 200;
  bt4.executeAbility(p1, ABILITIES.bloodPact, p1, null);
  check('Pacto de Sangue: aliados por perto recuperam vida ao causar dano', !!bt4.hasStatus(p1, 'vampiric') && !!bt4.hasStatus(p2, 'vampiric'));
  // Ferida Profunda corta a cura (STATUS_TUNING.grievous)
  ({ bt, fa, fb } = duel('earth'));
  fb.hp = 100;
  const c1 = bt.heal(null, fb, 50);
  fb.hp = 100;
  bt.addStatus(fb, 'grievous', 3);
  const c2b = bt.heal(null, fb, 50);
  check('Ferida Profunda: ' + Math.round((1 - STATUS_TUNING.grievous.heal) * 100) + '% menos cura', Math.abs(c2b - c1 * STATUS_TUNING.grievous.heal) < 1e-6);
  // Praga: ao acabar pula para o aliado do alvo mais perto; ao cair o alvo, também
  const bt5 = arena([mon({ family: 'ghost', seed: 530 })], [mon({ family: 'canine', seed: 531 }), mon({ family: 'canine', seed: 532 }), mon({ family: 'canine', seed: 533 })]);
  const [pg, q1, q2, q3] = bt5.fighters.map((f) => quiet(f));
  pg.x = 100; q1.x = 300; q1.y = 200; q2.x = 340; q2.y = 200; q3.x = 420; q3.y = 300;
  bt5.applyAbilityHit(pg, q1, ABILITIES.plague, {});
  const hq = q1.hp;
  for (let i = 0; i < 6.1 / SIM_DT; i++) bt5.updateStatuses(q1, SIM_DT);
  check('Praga: fere com o tempo e, ao acabar, pula para o aliado mais perto', q1.hp < hq && !bt5.hasStatus(q1, 'plague') && !!bt5.hasStatus(q2, 'plague') && !bt5.hasStatus(q3, 'plague'));
  q3.x = 360; q3.y = 200;
  bt5.dealDamage(null, q2, 1e6, { type: 'true' });
  check('Praga: se o alvo cai, ela pula na hora', q2.ko && !!bt5.hasStatus(q3, 'plague'));
  // Confundir: golpeia o aliado mais perto
  const bt6 = arena([mon({ family: 'ghost', seed: 540 })], [mon({ family: 'canine', seed: 541 }), mon({ family: 'canine', seed: 542 })]);
  const [cf, k1, k2] = bt6.fighters.map((f) => quiet(f));
  cf.x = 60; cf.y = 100; k1.x = 300; k1.y = 250; k2.x = 300 + k1.radius + k2.radius + 4; k2.y = 250;
  bt6.addStatus(k1, 'confused', 2);
  const hk = k2.hp;
  for (let i = 0; i < 1.5 / SIM_DT; i++) bt6.stepFighter(k1, SIM_DT);
  check('Confuso: não age normalmente e golpeia o próprio aliado ao lado', bt6.isCC(k1) && k2.hp < hk);
  // Nuvem de Esporos e Estrepes
  ({ bt, fa, fb } = duel('earth'));
  bt.executeAbility(fa, ABILITIES.sporeCloud, fb, null);
  tick(bt, 0.6);
  check('Nuvem de Esporos: envenena e dá Ferida Profunda', !!bt.hasStatus(fb, 'poisoned') && !!bt.hasStatus(fb, 'grievous'));
  ({ bt, fa, fb } = duel('earth'));
  bt.executeAbility(fa, ABILITIES.caltrops, fb, null);
  tick(bt, 0.6);
  check('Estrepes: Lento e Sangrando', !!bt.hasStatus(fb, 'slowed') && !!bt.hasStatus(fb, 'bleeding'));
  // Ceifar: área, roubo de vida e Ferida Profunda
  ({ bt, fa, fb } = duel('earth'));
  fa.hp = fa.maxHp * 0.5; fb.x = fa.x + fa.radius + fb.radius + 4;
  const h5 = fa.hp;
  bt.executeAbility(fa, ABILITIES.reap, fa, null);
  check('Ceifar: fere ao redor, recupera vida e dá Ferida Profunda', fa.hp > h5 && !!bt.hasStatus(fb, 'grievous'));
  // Corpo Tóxico, Coração Generoso, Instinto de Bando, Afinidade com o Terreno, Pegadas Elementais
  ({ bt, fa, fb } = duel('earth'));
  fb.mods = { toxic: 1 };
  bt.dealDamage(fa, fb, 20, { type: 'physical', melee: true });
  check('Corpo Tóxico: quem golpeia corpo a corpo é envenenado', !!bt.hasStatus(fa, 'poisoned'));
  const bt7 = arena([mon({ family: 'reptile', seed: 550 }), mon({ family: 'canine', seed: 551 })], [mon({ family: 'feline', seed: 552 })]);
  const [g1, g2, g3] = bt7.fighters.map((f) => quiet(f, 1000));
  g1.mods = { rescueHeal: 0.15, rescueCd: 10 };
  g2.hp = g2.maxHp * 0.4;
  bt7.dealDamage(null, g2, g2.maxHp * 0.1, { type: 'true', raw: true });
  const after1 = g2.hp / g2.maxHp;
  g2.hp = g2.maxHp * 0.4;
  bt7.dealDamage(null, g2, g2.maxHp * 0.1, { type: 'true', raw: true });
  check('Coração Generoso: cura o aliado que cai abaixo de 35% (com recarga)', after1 > 0.3 && Math.abs(g2.hp / g2.maxHp - 0.3) < 1e-6);
  g1.mods = { packDmg: 0.06 };
  g1.x = 100; g1.y = 100; g2.x = 300; g2.y = 300;
  const m0 = bt7.dmgDealtMult(g1, g3);
  g2.x = 130; g2.y = 110;
  check('Instinto de Bando: +6% de dano por aliado por perto', Math.abs(bt7.dmgDealtMult(g1, g3) / m0 - 1.06) < 1e-9);
  ({ bt, fa, fb } = duel('fire'));
  fa.mods = { terrain: 0.2 };
  const lava = bt.makeZone({ type: 'lava', x: fa.x, y: fa.y, r: 30, duration: Infinity });
  bt.zones.push(lava);
  bt.stepFighter(fa, SIM_DT);
  const hm = fa.hp;
  tick(bt, 0.6);
  check('Afinidade com o Terreno: +20% de dano no chão do elemento e imune a ele', fa.homeGround && Math.abs(bt.dmgDealtMult(fa, fb) / bt.dmgDealtMult(Object.assign({}, fa, { homeGround: false }), fb) - 1.2) < 1e-9 && fa.hp >= hm);
  ({ bt, fa, fb } = duel('electric'));
  fa.mods = { steps: 1.6 };
  fa.vx = 40; fa.vy = 0; fa.aiT = 99; fa.basicCd = 99; fa.intent = null;
  for (let i = 0; i < 2 / SIM_DT; i++) { fa.vx = 40; bt.stepFighter(fa, SIM_DT); }
  check('Pegadas Elementais: deixa o chão do elemento por onde anda', bt.zones.filter((q) => q.ground === 'electric').length >= 2);
  // Rajada Dispersa respinga; Cuspe Ácido a cada 3 acertos
  const bt8 = arena([mon({ family: 'elemental', seed: 560 })], [mon({ family: 'canine', seed: 561 }), mon({ family: 'canine', seed: 562 })]);
  const [s1, s2, s3] = bt8.fighters.map((f) => quiet(f));
  s1.x = 100; s2.x = 300; s2.y = 200; s3.x = 318; s3.y = 205;
  const h6 = s3.hp;
  bt8.applyAbilityHit(s1, s2, ABILITIES.scatterShot, { projectile: true, isBasic: true, noCrit: true });
  check('Rajada Dispersa: respinga no inimigo ao lado do alvo', s3.hp < h6);
  s1.hitN = 0;
  for (let i = 0; i < 3; i++) bt8.applyAbilityHit(s1, s2, ABILITIES.acidSpit, { projectile: true, isBasic: true, noCrit: true });
  check('Cuspe Ácido: a cada 3 acertos, Ferida Profunda e Defesa Reduzida', !!bt8.hasStatus(s2, 'grievous') && !!bt8.hasStatus(s2, 'armorBreak'));
  check('toda habilidade nova está em algum leque de partes', ['vampTouch', 'acidSpit', 'scatterShot', 'bloodthirst', 'generousHeart', 'elementalSteps', 'toxicBody', 'packInstinct', 'terrainAffinity', 'channelBreath', 'elementRain', 'sporeCloud', 'confusion', 'vampBite', 'plague', 'lifeGift', 'healRain', 'bloodPact', 'stickyBomb', 'quake', 'rockfall', 'wave', 'caltrops', 'web', 'garden', 'totem', 'swap', 'reap', 'cocoon']
    .every((a) => FAMILY_IDS.some((fid) => ['body', 'head', 'arms', 'legs'].some((sl) => FAMILIES[fid].parts[sl].some((p) => p.pool.includes(raceAbility(a, fid)))))));
}

section('Curas e escudos: alvo único x área (v0.17)');
{
  const A = ABILITIES, HL = A.healingLight.power;
  const pulses = (ab) => ab.tickHeal * ab.duration / 0.5;
  check('cura em vários alvos: em cada um, menos que a de alvo único, mas não a metade',
    [A.soothingSong.power, A.rejuvenate.power, pulses(A.healRain), pulses(A.sanctuary)].every((v) => v < HL && v > HL / 2),
    [A.soothingSong.power, A.rejuvenate.power, pulses(A.healRain), pulses(A.sanctuary)].map((v) => (v / HL).toFixed(2)).join(' '));
  check('escudo de alvo único: bem maior que a cura de alvo único (1,6x ou mais), por pouco tempo', A.barrier.shield >= HL * 1.6 && A.barrier.duration <= 5);
  check('escudo em área: em cada um, menos que o de alvo único (mais da metade) e dura menos', A.dome.shield < A.barrier.shield && A.dome.shield > A.barrier.shield / 2 && A.dome.duration < A.barrier.duration);
  const bt = arena([mon({ family: 'reptile', seed: 911 }), mon({ family: 'reptile', seed: 912 }), mon({ family: 'reptile', seed: 913 })], [mon({ family: 'canine', seed: 914 })]);
  const [s1, s2, s3] = bt.fighters.map((f) => quiet(f));
  s1.x = 100; s1.y = 200; s2.x = 150; s2.y = 200; s3.x = 400; s3.y = 200;
  bt.executeAbility(s1, A.barrier, s2, null);
  const single = s2.shield;
  s2.shield = 0; s2.shieldT = 0;
  bt.executeAbility(s1, A.dome, s1, null);
  check('Redoma: escudo em quem está perto (inclusive em si), menor que o da Barreira; longe não pega', s1.shield > 0 && s2.shield > 0 && s3.shield === 0 && s2.shield < single, single.toFixed(1) + ' x ' + s2.shield.toFixed(1));
  // (sem especiais e com o inimigo longe: nada de um escudo novo no meio do caminho, nem o do Golpe de Escudo)
  s2.specials = []; bt.fighters[3].x = ARENA_W - 20; bt.fighters[3].y = 200;
  for (let i = 0; i < (A.dome.duration + 0.1) / SIM_DT; i++) bt.stepFighter(s2, SIM_DT);
  check('o escudo some depois do tempo', s2.shield === 0);
  const heal = bt.healBase(s1, HL), shield = bt.healBase(s1, A.barrier.shield);
  check('na mesma escala do dano: cura e escudo crescem com o Elemento de quem usa', shield / heal > 1.6 && bt.healBase(Object.assign({}, s1, { base: Object.assign({}, s1.base, { elem: s1.base.elem + 30 }) }), HL) > heal);
}

section('Buffs e debuffs mais fortes (v0.17)');
{
  const T = STATUS_TUNING;
  const dm = (def) => (1 - def * T.armorBreak.def) * T.armorBreak.taken / (1 - def);
  check('Defesa Reduzida pesa: +20% de dano ou mais num alvo de defesa média (0,15)', dm(0.15) >= 1.2, dm(0.15).toFixed(3));
  check('Enfraquecido: -30% de dano; Marcado: +35% de dano recebido', T.weakened.dmg <= 0.7 && T.marked.taken >= 1.35);
  check('Acelerado e Enfurecido mais fortes', T.hasted.atk >= 1.35 && T.enraged.dmg >= 1.4);
  const { bt, fb } = duel('fire');
  const t0 = bt.dmgTakenMult(fb), d0 = bt.defense(fb);
  bt.addStatus(fb, 'armorBreak', 5);
  check('o motor usa a tabela: Defesa Reduzida corta a defesa e aumenta o dano recebido', d0 > 0 && Math.abs(bt.defense(fb) - d0 * T.armorBreak.def) < 1e-9 && Math.abs(bt.dmgTakenMult(fb) / t0 - T.armorBreak.taken) < 1e-9);
  check('as fichas leem a tabela (Maldição mostra os números atuais)', abilityTextSegments(ABILITIES.curse, 'fire').map((x) => x.t).join('').includes(Math.round((1 - T.armorBreak.def) * 100) + '%'));
}

section('Danos ao longo do tempo (v0.18): Toxina fixa, veneno pela vida atual, Definhar, Colheita e redução de dano fixa');
{
  const T = STATUS_TUNING;
  const run = (bt, f, secs) => { const h = f.hp; for (let i = 0; i < Math.round(secs / SIM_DT); i++) bt.updateStatuses(f, SIM_DT); return h - f.hp; };
  // Toxina (peixe): o valor da dose é fixo; Força e Elemento de quem aplica não mudam nada, só o nível
  const A = duel('water'), B = duel('water'), C = duel('water');
  B.fa.base.str *= 3; B.fa.base.elem *= 3;
  C.fa.level = 60; C.fb.level = 60;   // (alvo do mesmo nível: sem a diferença de nível, só o valor da dose)
  for (const D of [A, B, C]) D.bt.addToxin(D.fa, D.fb, 3);
  const ta = run(A.bt, A.fb, 2), tb = run(B.bt, B.fb, 2), tc = run(C.bt, C.fb, 2);
  check('Toxina: dano fixo por dose, igual com Força e Elemento 3x maiores', ta > 0 && Math.abs(ta - tb) < 1e-9, ta.toFixed(3) + ' x ' + tb.toFixed(3));
  const per = (lv) => 3 * T.toxin.dps * levelHpScale(lv);
  check('Toxina: 3 doses = 3x o valor da dose, que cresce só com o nível de quem aplica',
    Math.abs(A.bt.dotRate(A.fb, A.bt.hasStatus(A.fb, 'toxin')) - per(A.fa.level)) < 1e-9 && Math.abs(tc / ta - per(60) / per(A.fa.level)) < 1e-6, (tc / ta).toFixed(3));
  for (let i = 0; i < 12; i++) A.bt.addToxin(A.fa, A.fb, 1);
  check('Toxina: até ' + T.toxin.max + ' doses', A.bt.hasStatus(A.fb, 'toxin').stacks === T.toxin.max);
  const R = duel('water');
  R.bt.addToxin(R.fa, R.fb, 1);
  run(R.bt, R.fb, T.toxin.dur - 0.5);
  R.bt.addToxin(R.fa, R.fb, 1);
  run(R.bt, R.fb, 2);
  const rs = R.bt.hasStatus(R.fb, 'toxin');
  check('Toxina: a dose nova renova as antigas (sem deixar cair, elas se somam)', !!rs && rs.stacks === 2);
  // Veneno (réptil): fração da vida ATUAL por dose, até o teto (menor em chefe)
  const P = duel('earth'), Q = duel('earth');
  Q.fb.hp = Q.fb.maxHp / 2;
  P.bt.addPoison(P.fa, P.fb, 4); Q.bt.addPoison(Q.fa, Q.fb, 4);
  const ps = P.bt.hasStatus(P.fb, 'poisoned');
  check('Veneno: ' + fmtNum(T.poisoned.pct * 100, 1) + '% da vida ATUAL por dose por segundo', Math.abs(P.bt.dotRate(P.fb, ps) - P.fb.hp * 4 * T.poisoned.pct) < 1e-9);
  const pa = run(P.bt, P.fb, 2), pb = run(Q.bt, Q.fb, 2);
  check('... com metade da vida, metade do dano', Math.abs(pa / pb - 2) < 1e-9, (pa / pb).toFixed(4));
  P.bt.addPoison(P.fa, P.fb, 20);
  const pmax = P.bt.hasStatus(P.fb, 'poisoned');
  check('Veneno: no máximo ' + Math.round(T.poisoned.cap * 100) + '% por segundo (' + fmtNum(T.poisoned.bossCap * 100, 1) + '% em chefe)', pmax.stacks === T.poisoned.max
    && Math.abs(P.bt.dotRate(P.fb, pmax) - P.fb.hp * T.poisoned.cap) < 1e-9 && Math.abs(P.bt.dotRate(Object.assign({}, P.fb, { boss: {} }), pmax) - P.fb.hp * T.poisoned.bossCap) < 1e-9);
  // Definhar (fantasma): acelera do começo ao fim
  const W = duel('fire');
  W.bt.addStatus(W.fb, 'withering', 4, { src: W.fa }, W.fa);
  const w1 = run(W.bt, W.fb, 1);
  run(W.bt, W.fb, 2);
  const w4 = run(W.bt, W.fb, 1);
  check('Definhar: o último segundo tira bem mais que o primeiro (' + Math.round(T.withering.start * 100) + '% a ' + Math.round(T.withering.end * 100) + '% da vida por segundo)', w1 > 0 && w4 > w1 * 2, w1.toFixed(1) + ' -> ' + w4.toFixed(1));
  // Colheita: faz cair de uma vez o que faltava dos danos ao longo do tempo
  const H = duel('water');
  H.bt.addToxin(H.fa, H.fb, 3); H.bt.addPoison(H.fa, H.fb, 4);
  run(H.bt, H.fb, 1);
  const left = H.fb.statuses.filter((x) => DOT_STATUS.includes(x.id)).reduce((t, x) => t + H.bt.dotLeft(H.fb, x), 0);
  const h0 = H.fb.hp;
  H.bt.harvestDots(H.fa, H.fb, ABILITIES.soulHarvest.consumeDots);
  check('Colheita de Almas: o que faltava cai de uma vez (x' + fmtNum(ABILITIES.soulHarvest.consumeDots, 1) + ') e os efeitos acabam',
    left > 0 && Math.abs(h0 - H.fb.hp - left * ABILITIES.soulHarvest.consumeDots) < 1e-6 && !H.bt.hasStatus(H.fb, 'toxin') && !H.bt.hasStatus(H.fb, 'poisoned'));
  // redução de dano fixa: tira um tanto de cada golpe (crescendo com o nível), mas sobra no mínimo 25%
  const F = duel('fire');
  const hit = (amount, mods) => { F.fb.mods = mods; F.fb.hp = F.fb.maxHp; return F.bt.dealDamage(F.fa, F.fb, amount, { type: 'physical' }); };
  const red = ABILITIES.chitinPlates.mods.flatReduce * levelHpScale(F.fb.level);
  const big0 = hit(60, {}), big1 = hit(60, { flatReduce: ABILITIES.chitinPlates.mods.flatReduce });
  const small0 = hit(2, {}), small1 = hit(2, { flatReduce: ABILITIES.chitinPlates.mods.flatReduce });
  check('Redução de dano fixa: tira o mesmo valor de cada golpe (castiga muitos golpes fracos), sobrando no mínimo 25%',
    big0 > red * 4 && Math.abs(big0 - big1 - red) < 1e-9 && Math.abs(small1 - small0 * 0.25) < 1e-9, big0.toFixed(2) + '->' + big1.toFixed(2) + ' · ' + small0.toFixed(2) + '->' + small1.toFixed(2));
}

section('Estatísticas da luta (v0.18): cada monstro conta o que fez, fora do checksum');
{
  const { bt, fa, fb } = duel('water');
  bt.dealDamage(fa, fb, 30, { type: 'physical' });
  check('dano causado e recebido', fa.stats.dmgDealt > 0 && Math.abs(fa.stats.dmgDealt - fb.stats.dmgTaken) < 1e-9);
  bt.addToxin(fa, fb, 2);
  for (let i = 0; i < Math.round(2 / SIM_DT); i++) bt.updateStatuses(fb, SIM_DT);
  check('dano ao longo do tempo (também entra no dano causado)', fa.stats.dotDealt > 0 && fa.stats.dmgDealt > fa.stats.dotDealt);
  bt.addStatus(fb, 'stunned', 1.5, null, fa);
  check('tempo de controle aplicado', Math.abs(fa.stats.ccTime - 1.5) < 1e-9, String(fa.stats.ccTime));
  fb.cast = { kind: 'special', ab: ABILITIES.healingLight, t: 0 };
  bt.interruptCast(fb, null, fa);
  check('interrupções', fa.stats.interrupts === 1 && !fb.cast);
  fa.hp = fa.maxHp - 100;
  bt.heal(fa, fa, 40);
  bt.addShield(fa, 25, 3, fa);
  check('cura e escudo dados', Math.abs(fa.stats.healed - 40) < 1e-9 && Math.abs(fa.stats.shieldGiven - 25) < 1e-9, fa.stats.healed + ' · ' + fa.stats.shieldGiven);
  bt.dealDamage(fa, fb, fb.hp + 10, { type: 'true', raw: true });
  check('abates', fa.stats.kos === 1);
  const bv = fs.readFileSync(path.join(ROOT, 'js/battleview.js'), 'utf8');
  const block = bv.slice(bv.indexOf('const BATTLE_STATS'), bv.indexOf('];', bv.indexOf('const BATTLE_STATS')));
  const keys = [...block.matchAll(/\['(\w+)'/g)].map((m) => m[1]);
  check('a aba Estatísticas só mostra o que o motor conta', keys.length >= 8 && keys.every((k) => typeof fa.stats[k] === 'number'), keys.join(', '));
  // contar não muda a luta: o checksum (servidor x aparelho) não lê as estatísticas de cada monstro
  const rng = makeRng(4242);
  const b2 = runToEnd(new Battle({ teamA: [generateMonster({ level: 20, rng }), generateMonster({ level: 20, rng })], teamB: [generateMonster({ level: 20, rng })], biome: 'forest', seed: 99, headless: true }));
  const c0 = battleChecksum(b2);
  for (const f of b2.fighters) for (const k of keys) f.stats[k] += 1000;
  check('as estatísticas ficam fora do checksum', battleChecksum(b2) === c0);
}

section('Habilidades únicas por raça (v0.17): nenhuma igual entre biologias');
{
  const where = {};
  for (const fid of FAMILY_IDS) for (const sl of ['body', 'head', 'arms', 'legs']) for (const p of FAMILIES[fid].parts[sl]) for (const a of p.pool) (where[a] = where[a] || new Set()).add(fid);
  const shared = Object.keys(where).filter((a) => where[a].size > 1);
  check('nenhuma habilidade aparece nos leques de duas raças', !shared.length, shared.join());
  const names = {};
  for (const a of Object.keys(where)) (names[ABILITIES[a].name] = names[ABILITIES[a].name] || []).push(a);
  const dup = Object.keys(names).filter((n) => names[n].length > 1);
  check('nenhum nome repetido entre as habilidades dos leques', !dup.length, dup.join());
  const vs = Object.keys(where).filter((a) => ABILITIES[a].base);
  check('toda versão de raça diz no que difere da base (nota com números)', vs.length > 250 && vs.every((a) => ABILITIES[a].raceNote && /\d|Elemento/.test(ABILITIES[a].raceNote)), vs.filter((a) => !ABILITIES[a].raceNote).join());
  check('a versão tem as mesmas funções-chave e a mesma função da build da base', vs.every((a) => JSON.stringify(ABILITY_KEYS[a]) === JSON.stringify(ABILITY_KEYS[ABILITIES[a].base]) && JSON.stringify(BUILD_ROLE[a]) === JSON.stringify(BUILD_ROLE[ABILITIES[a].base])));
  const varies = (base) => { const v = Object.values(RACE_VARIANTS[base]).map((id) => JSON.stringify(Object.assign({}, ABILITIES[id], { id: 0, name: 0, names: 0, race: 0, raceNote: 0, desc: 0 }))); return new Set(v).size === v.length; };
  check('as versões da mesma habilidade são diferentes entre si (números, escala ou detalhe)', Object.keys(RACE_VARIANTS).every(varies), Object.keys(RACE_VARIANTS).filter((b) => !varies(b)).join());
  check('Elemental: golpe físico vira dano elemental; Fantasma: físico escala com o Elemento', ABILITIES.whip_elemental.dmg === 'elemental' && ABILITIES.whip.dmg === 'physical' && ABILITIES.grabThrow_ghost.scale === 'elem');
  const old = generateMonster({ family: 'canine', level: 10, rng: makeRng(77) });
  old.abilities.special2 = 'charge'; old.parts.legs = FAMILIES.canine.parts.legs.findIndex((p) => p.pool.includes('charge_canine'));
  check('monstro salvo com a habilidade antiga fica com a versão da raça dela', fitPools(old) >= 1 && old.abilities.special2 === 'charge_canine');
  const nm = abilityName(ABILITIES.breath_reptile, 'fire');
  check('nome por elemento também ganha o nome da raça', nm !== abilityName(ABILITIES.breath, 'fire') && nm.startsWith(abilityName(ABILITIES.breath, 'fire')), nm);
}

section('Objetos do cenário: bloqueiam tiros, quebram em áreas, explodem, desabam');
{
  // projétil contra objeto: Barricada aguenta 3 e quebra; Mureta bloqueia o tiro mas não a passagem
  function shoot(bt, from, x, y) {
    const p = bt.spawnProjectile(from, ABILITIES.pebbleToss, x, y, { isBasic: true });
    for (let i = 0; i < 2 / SIM_DT && !p.dead; i++) bt.updateProjectiles(SIM_DT);
    return p;
  }
  let { bt, fa, fb } = duel('earth');
  fb.x = 400;
  const bar = bt.addProp('barricade', 260, 194);
  shoot(bt, fa, 400, 200); shoot(bt, fa, 400, 200);
  const alive2 = !bar.gone;
  const hb = fb.hp;
  shoot(bt, fa, 400, 200);
  check('Barricada: bloqueia 3 projéteis e quebra', alive2 && bar.gone && fb.hp === hb);
  ({ bt, fa, fb } = duel('earth'));
  fb.x = 400;
  bt.addProp('lowWall', 260, 194);
  const hw = fb.hp;
  shoot(bt, fa, 400, 200);
  fa.x = 260; fa.y = 194; bt.collide(fa);
  check('Mureta: bloqueia o tiro, mas dá para passar por cima', fb.hp === hw && fa.x === 260 && fa.y === 194);
  // Sacos de Areia (5 golpes -> areia); barris viram poça e óleo; óleo pega fogo
  ({ bt, fa, fb } = duel('earth'));
  const sb = bt.addProp('sandbags', 250, 200);
  for (let i = 0; i < 5; i++) bt.damageProp(sb, 1, fa);
  check('Sacos de Areia: aguentam 5 golpes e viram areia (atola)', sb.gone && bt.zones.some((z) => z.type === 'sand'));
  const wb = bt.addProp('waterBarrel', 150, 150);
  bt.damageProp(wb, 99, fa);
  check("Barril d'Água: quebra numa poça que molha", bt.zones.some((z) => z.type === 'puddle'));
  const ob = bt.addProp('oilBarrel', 350, 280);
  bt.damageProp(ob, 99, fa);
  const oil = bt.zones.find((z) => z.type === 'oil');
  fa.element = 'fire';
  bt.leaveGround(fa, 350, 280, 14, 3, 2);
  check('Barril de Óleo: vira óleo, e o fogo incendeia o óleo', !!oil && oil.done && bt.zones.some((z) => z.type === 'flames'));
  // Barril de Pólvora explode em cadeia; Cristal Instável atordoa
  ({ bt, fa, fb } = duel('earth'));
  fb.x = 262; fb.y = 200;
  const k1 = bt.addProp('powderKeg', 250, 200), k2 = bt.addProp('powderKeg', 285, 200), cr = bt.addProp('unstableCrystal', 300, 214);
  const hx = fb.hp;
  bt.damageProp(k1, 1, fa);
  check('Barril de Pólvora: explode, fere e deixa chamas', fb.hp < hx && bt.zones.some((z) => z.type === 'flames'));
  check('explosão em cadeia: o barril e o cristal ao lado também explodem', k2.gone && cr.gone && !!bt.hasStatus(fb, 'stunned'));
  // Cupinzeiro vira buraco (cai uma vez a cada 3 s); Colmeia solta enxame; Ânfora solta névoa que cura
  ({ bt, fa, fb } = duel('earth'));
  const tm = bt.addProp('termiteMound', fb.x, fb.y);
  bt.damageProp(tm, 99, fa);
  tick(bt, 0.6);
  const fell1 = !!bt.hasStatus(fb, 'stunned');
  bt.removeStatus(fb, 'stunned'); fb.dr = { hardUntil: -1, soft: {} };
  tick(bt, 1);
  check('Cupinzeiro: vira buraco; quem cai fica atordoado (de novo só depois de 3 s)', fell1 && !bt.hasStatus(fb, 'stunned') && bt.zones.some((z) => z.type === 'pit'));
  ({ bt, fa, fb } = duel('earth'));
  fa.x = fb.x - 20;
  bt.damageProp(bt.addProp('hive', fb.x - 10, fb.y), 99, fa);
  tick(bt, 0.6);
  check('Colmeia: o enxame envenena todos por perto (dos dois lados)', !!bt.hasStatus(fa, 'poisoned') && !!bt.hasStatus(fb, 'poisoned'));
  ({ bt, fa, fb } = duel('earth'));
  fa.x = fb.x - 20; fa.hp = 100; fb.hp = 100;
  bt.damageProp(bt.addProp('sacredUrn', fb.x - 10, fb.y), 99, fa);
  tick(bt, 0.6);
  check('Ânfora Sagrada: a névoa cura todos por perto', fa.hp > 100 && fb.hp > 100);
  // Gêiser, Cogumelo de Esporos, Pilar Rachado, Arbusto Espinhoso
  ({ bt, fa, fb } = duel('earth'));
  const gy = bt.addProp('geyser', fb.x, fb.y);
  gy.ventT = 0.05;
  const hg = fb.hp;
  bt.updateProps(0.1);
  check('Gêiser: jorra em quem está em cima (fere, molha e atordoa)', fb.hp < hg && !!bt.hasStatus(fb, 'wet') && !!bt.hasStatus(fb, 'stunned'));
  ({ bt, fa, fb } = duel('earth'));
  const sh = bt.addProp('sporeShroom', fb.x + 4, fb.y);
  bt.updateProps(SIM_DT);
  const n1 = bt.zones.filter((z) => z.type === 'toxic').length;
  bt.updateProps(SIM_DT);
  check('Cogumelo de Esporos: solta esporos em quem encosta (e recarrega)', n1 === 1 && bt.zones.filter((z) => z.type === 'toxic').length === 1 && sh.puffCd > 0);
  ({ bt, fa, fb } = duel('earth'));
  fa.x = 150; fb.x = 250; fb.y = 200;
  const pil = bt.addProp('crackedPillar', 200, 200);
  const hp7 = fb.hp;
  bt.damageProp(pil, 99, fa);
  check('Pilar Rachado: desaba para o lado oposto ao golpe, ferindo e atordoando quem está embaixo', fb.hp < hp7 && !!bt.hasStatus(fb, 'stunned') && bt.props.some((p) => p.type === 'rock'));
  ({ bt, fa, fb } = duel('earth'));
  bt.addProp('thornBush', fb.x, fb.y);
  bt.updateProps(0.6);
  check('Arbusto Espinhoso: quem passa por dentro sangra', !!bt.hasStatus(fb, 'bleeding'));
  // IA: atira no barril quando ele está perto dos inimigos (e longe dos aliados)
  const bt9 = arena([mon({ family: 'elemental', seed: 570 })], [mon({ family: 'canine', seed: 571 }), mon({ family: 'canine', seed: 572 })]);
  const [sh1, en1, en2] = bt9.fighters.map((f) => quiet(f));
  sh1.basic = ABILITIES.elementalBolt; sh1.tactics = 3;
  sh1.x = 150; sh1.y = 200; en1.x = 250; en1.y = 180; en2.x = 262; en2.y = 222;
  const keg = bt9.addProp('powderKeg', 255, 200);
  let aimed = false;
  for (let i = 0; i < 40 && !aimed; i++) {
    sh1.target = en1; sh1.basicCd = 0; sh1.energy = 100; sh1.intent = null; bt9.projectiles = [];
    bt9.tryAct(sh1);
    aimed = bt9.projectiles.some((p) => Math.abs(p.dy * (keg.x - p.x) - p.dx * (keg.y - 4 - p.y)) < 1);
  }
  check('IA: atira no Barril de Pólvora perto dos inimigos', aimed);
  check('arenas desenhadas não usam zonas temporárias', Object.values(ZONE_DEFS).some((z) => z.temp));
}

section('Bandos: 3 a 6 selvagens com um líder (mesma dificuldade do Alfa)');
{
  const P = generatePack({ family: 'canine', level: 12, biome: 'forest', rng: makeRng(9) });
  check('bando gerado: 3 a 6 da mesma família, líder no nível sorteado', P.length >= 3 && P.length <= 6 && P.every((m) => m.family === 'canine') && P[0].level === 12 && P.every((m) => m.level >= 11 && m.level <= 12));
  const sizes = new Set();
  for (let i = 0; i < 200; i++) sizes.add(packSize(makeRng(100 + i)));
  check('tamanhos de 3 a 6', [3, 4, 5, 6].every((n) => sizes.has(n)) && sizes.size === 4);
  check('Criaturas Míticas e Deuses não andam em bando', !PACK_NAMES.mythic && !PACK_NAMES.god && !!PACK_NAMES.canine);
  const mk = (n, tier) => {
    const B = Array.from({ length: n }, (_, i) => mon({ family: 'canine', seed: 600 + i }));
    const bt = arena([mon({ family: 'reptile', seed: 650 }), mon({ family: 'bird', seed: 651 })], B, { mode: 'pack', pack: tier });
    return bt;
  };
  let bt = mk(4, 0);
  const side1 = bt.realFighters(1);
  const ref = new Battle({ teamA: [mon({ family: 'reptile', seed: 650 })], teamB: [mon({ family: 'canine', seed: 601 })], biome: 'forest', seed: 1, headless: true, mode: 'trainer' });
  const normalHp = ref.fighters[1].maxHp;
  check('bando de 4: cada um com a vida do bando, o líder com mais', Math.abs(side1[1].maxHp / normalHp - PACK.hp[4]) < 0.02 && Math.abs(side1[0].maxHp / side1[1].maxHp - PACK.leaderHp * side1[0].pctHp / side1[1].pctHp) < 0.5 && side1[0].pack.lead && !side1[1].pack.lead);
  const fa = bt.fighters[0];
  const withLead = bt.packDmg(side1[1], fa);
  bt.dealDamage(null, side1[0], 1e7, { type: 'true' });
  check('o líder caído abala o bando (Enfraquecido) e acaba a Liderança', side1.slice(1).every((f) => bt.hasStatus(f, 'weakened')) && bt.packDmg(side1[1], fa) < withLead);
  bt = mk(3, 1);
  const lead = bt.realFighters(1)[0], mate = bt.realFighters(1)[1];
  mate.hp = mate.maxHp * 0.5;
  lead.pack.howlT = 0.01;
  bt.stepPack(lead, 0.05);
  check('nível 1+: o líder uiva, cura e acelera o bando', mate.hp > mate.maxHp * 0.5 && !!bt.hasStatus(mate, 'hasted'));
  bt = mk(5, 2);
  const [x0, x1, x2] = bt.realFighters(1), tgt = bt.fighters[0];
  x0.target = tgt; x1.target = tgt; x2.target = null;
  const g1 = bt.packDmg(x1, tgt);
  x2.target = tgt;
  check('nível 2+: Cerco (mais membros no mesmo alvo, mais dano)', Math.abs(bt.packDmg(x1, tgt) / g1 - (1 + PACK.gang * 2) / (1 + PACK.gang)) < 1e-9);
  bt = mk(5, 3);
  const hidden = bt.realFighters(1).filter((f) => bt.hasStatus(f, 'stealth'));
  check('nível 3: Emboscada (2 escondidos nos flancos, perto da retaguarda)', hidden.length === 2 && hidden.every((f) => f.y > ARENA.y1 - 90));
  check('bando: a diferença de nível vale igual (+100% com 10 níveis acima)', (() => { const b = mk(3, 0); const [a] = b.realFighters(0); const [e] = b.realFighters(1); a.level = 20; e.level = 10; return Math.abs(b.levelGap(a, e) - (1 + 10 * LEVEL_GAP.above)) < 1e-9 && Math.abs(b.levelGap(a, e) - 2) < 1e-9; })());
  // revanche da docilização: só o escolhido volta
  bt = mk(4, 0);
  for (const f of bt.realFighters(1)) bt.dealDamage(null, f, 1e7, { type: 'true' });
  bt.checkVictory();
  bt.refight(0.15, 2);
  const back = bt.realFighters(1).filter((f) => !f.ko);
  check('bando: na revanche da docilização só o escolhido volta', back.length === 1 && back[0] === bt.realFighters(1)[2] && Math.abs(back[0].hp / back[0].maxHp - 0.15) < 1e-9);
  // determinismo: lutas de bando em arenas com os objetos novos, servidor x aparelho
  const viaJson = (x) => JSON.parse(JSON.stringify(x));
  const NEWP = ['lowWall', 'barricade', 'sandbags', 'waterBarrel', 'oilBarrel', 'powderKeg', 'unstableCrystal', 'termiteMound', 'hive', 'sacredUrn', 'geyser', 'sporeShroom', 'crackedPillar', 'thornBush'];
  let same = 0, total = 0;
  for (let i = 0; i < 16; i++) {
    const rng = makeRng(4242 + i);
    const props = Array.from({ length: 8 }, () => [rng.pick(NEWP), rng.range(60, 420), rng.range(110, 280)]);
    const setup = { teamA: Array.from({ length: 3 }, () => generateMonster({ level: 20, rng })), teamB: generatePack({ family: rng.pick(Object.keys(PACK_NAMES)), level: 20, rng }),
      biome: 'forest', mode: 'pack', pack: i % 4, seed: rng.int(1, 2e9), tactics: [3, i % 4], arena: { id: 't', name: 't', biome: 'forest', props, zones: [] } };
    const server = runToEnd(new Battle(Object.assign(viaJson(setup), { headless: true })));
    const client = new Battle(viaJson(setup));
    runToEnd(client);
    for (let k = 0; k < 97; k++) client.update(SIM_DT);
    total++;
    if (battleChecksum(server) === battleChecksum(client) && server.winner === client.winner) same++;
  }
  check('16 lutas de bando em arenas com os objetos novos: idênticas no servidor e no aparelho', same === total, same + '/' + total);
}

section('Visual das habilidades (v0.18): cada habilidade com o seu desenho, sem nome em balão');
{
  // js/skillfx.js é só da tela (pode sortear à vontade): carregado aqui só para conferir as receitas
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js/skillfx.js'), 'utf8'), { filename: 'js/skillfx.js' });
  const active = Object.values(ABILITIES).filter((a) => a.slot !== 'passive');
  const miss = active.filter((a) => !SKILL_FX[sfxBaseId(a)]).map((a) => a.id);
  check('toda habilidade ativa (das raças e dos chefes) tem receita de visual', !miss.length, miss.join(', '));
  const orphan = Object.keys(SKILL_FX).filter((id) => !ABILITIES[id] && id !== PSY_ORB_AB.id);
  check('toda receita é de uma habilidade que existe', !orphan.length, orphan.join(', '));
  const racialOk = active.filter((a) => a.base && !a.boss).every((a) => sfxBaseId(a) === a.base);
  const bossOk = active.filter((a) => a.boss).every((a) => a.vfxBase && ABILITIES[a.vfxBase] && sfxBaseId(a) === abilityBaseId(a.vfxBase));
  check('a versão de cada raça usa o visual da base; a de chefe, o da habilidade de origem', racialOk && bossOk);
  const src = ['js/battle.js', 'js/render.js', 'js/battleview.js', 'js/skillfx.js'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  check('nada de nome da habilidade em balão sobre quem usa (callout)', !/callout/.test(src));
  check('toda reação de elemento e todo Ataque Combinado têm o seu desenho', REACTIONS.every((r) => SFX_REACT[r.id]) && Object.keys(COMBOS).every((k) => SFX_COMBO[k]),
    REACTIONS.filter((r) => !SFX_REACT[r.id]).map((r) => r.id).concat(Object.keys(COMBOS).filter((k) => !SFX_COMBO[k])).join(', '));
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check('index.html carrega js/skillfx.js depois de js/render.js', idx.indexOf('js/render.js') > 0 && idx.indexOf('js/skillfx.js') > idx.indexOf('js/render.js'));
}

section('Demonstração das habilidades (v0.18): ver em ação antes de escolher ou comprar');
{
  // js/abdemo.js é só da tela: a mini-luta (setup/step) roda sem desenho, aqui no Node
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js/abdemo.js'), 'utf8'), { filename: 'js/abdemo.js' });
  const ids = Object.values(ABILITIES).filter((a) => !a.boss).map((a) => a.id);
  const bad = [], silent = [];
  ids.forEach((id, i) => {
    try {
      const d = AbilityDemo.setup(id, { el: ELEMENT_IDS[i % 4], star: 1 + (i % 5) });
      for (let k = 0; k < 180; k++) AbilityDemo.step(d, 1 / 60);
      if (ABILITIES[id].slot !== 'passive' && d.fired == null) silent.push(id);
    } catch (e) { bad.push(id + ': ' + e.message); }
  });
  check('toda habilidade (a base e a versão de cada raça) monta a demonstração', !bad.length, bad.slice(0, 3).join(' | '));
  check('na demonstração, toda habilidade ativa sai em até 3 s', !silent.length, silent.slice(0, 8).join(', '));
  // com o monstro do jogador: uma cópia dele usa a habilidade, com a estrela pedida, e o original não muda
  const m = mon({ family: 'reptile', seed: 4401, level: 20 });
  const before = JSON.stringify(m);
  const special = FAMILIES.reptile.parts.head[m.parts.head].pool[0];
  const d = AbilityDemo.setup(special, { mon: m, star: 4 });
  for (let k = 0; k < 180; k++) AbilityDemo.step(d, 1 / 60);
  check('com o monstro do jogador: uma cópia dele usa a habilidade (na estrela pedida) e o original não muda',
    JSON.stringify(m) === before && d.fc.mon !== m && d.fc.specials[0].id === special && d.fc.specials[0].lv === 4 && d.fired != null);
  const src = fs.readFileSync(path.join(ROOT, 'js/abdemo.js'), 'utf8');
  check('a demonstração só roda na tela: não fala com o servidor', !/\bNet\.|Game\.cmd|fetch\(|WebSocket|\bWorld\./.test(src));
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check('index.html carrega js/abdemo.js depois de js/skillfx.js', idx.indexOf('js/abdemo.js') > idx.indexOf('js/skillfx.js') && idx.indexOf('js/skillfx.js') > 0);
  const ui = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8'), game = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
  // (v0.43) no Laboratório cada opção do leque e de mutação é uma ficha com "Ver em ação" usando o próprio monstro já com ela
  check('a ficha de cada habilidade tem "Ver em ação" e o Laboratório mostra a habilidade em ação antes de trocar', /Ver em ação/.test(ui)
    && /labSkillPicker[\s\S]*UI\.abilityRow\(ABILITIES\[a\][^;]*mon: preview/.test(game) && /labPartPicker[\s\S]*UI\.abilityRow\(ABILITIES\[a\][^;]*mon: pv/.test(game));
}

section('Determinismo: o aparelho reproduz exatamente a luta decidida pelo servidor');
{
  const src = fs.readFileSync(path.join(ROOT, 'js/battle.js'), 'utf8');
  const bad = src.match(/Math\.(sin|cos|tan|asin|acos|atan|atan2|exp|expm1|log|log2|log10|log1p|pow|hypot|cbrt|sinh|cosh|tanh|random)\b/g);
  check('battle.js só usa matemática determinística (sem Math.sin/cos/atan2/exp/hypot/random...)', !bad, bad ? [...new Set(bad)].join(', ') : '');
  // "servidor": sem visual; "aparelho": com visual, monstros vindos por JSON e passos extras
  // depois do fim (animação de vitória e da poção) antes da revanche
  const viaJson = (x) => JSON.parse(JSON.stringify(x));
  let same = 0, total = 0, refSame = 0, refTotal = 0, firstDiff = '';
  for (let i = 0; i < 40; i++) {
    const rng = makeRng(31337 + i);
    const L = rng.pick([1, 5, 12, 30, 60]);
    const wild = i % 3 === 0;
    const A = Array.from({ length: rng.int(1, 3) }, () => generateMonster({ level: L, rng }));
    const B = Array.from({ length: wild ? 1 : rng.int(1, 3) }, () => generateMonster({ level: L, rng }));
    const bonds = {};
    if (A.length >= 2 && rng.chance(0.5)) bonds[A[0].id < A[1].id ? A[0].id + '|' + A[1].id : A[1].id + '|' + A[0].id] = rng.pick(['companions', 'lovers']);
    const setup = { teamA: A, teamB: B, biome: rng.pick(BIOME_IDS), mode: wild ? 'wild' : 'trainer', seed: rng.int(1, 2e9), bonds, tactics: [3, rng.int(0, 3)], alpha: wild ? rng.int(0, 3) : undefined };
    const server = runToEnd(new Battle(Object.assign(viaJson(setup), { headless: true })));
    const client = new Battle(viaJson(setup));
    runToEnd(client);
    for (let k = 0; k < 97; k++) client.update(SIM_DT);   // animação do fim
    total++;
    if (battleChecksum(server) === battleChecksum(client) && server.winner === client.winner) same++;
    else if (!firstDiff) firstDiff = 'luta ' + i;
    // revanche da docilização (selvagem vencido volta com 15% da vida)
    if (wild && server.winner === 0) {
      server.refight(0.15); runToEnd(server);
      for (let k = 0; k < 211; k++) client.update(SIM_DT); // animação da poção
      client.refight(0.15); runToEnd(client);
      refTotal++;
      if (battleChecksum(server) === battleChecksum(client)) refSame++;
      else if (!firstDiff) firstDiff = 'revanche ' + i;
    }
  }
  check('40 lutas: servidor (sem visual) e aparelho (com visual) terminam idênticos', same === total, same + '/' + total + ' ' + firstDiff);
  check('revanches da docilização também idênticas', refTotal > 0 && refSame === refTotal, refSame + '/' + refTotal + ' ' + firstDiff);
}

section('Jogo online (nada roda sem o servidor) e app instalável');
{
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const exists = (f) => fs.existsSync(path.join(ROOT, f));
  const html = read('index.html');
  const sw = read('sw.js');
  check('service worker não guarda o jogo no aparelho (sem cache offline)', !/cache\.addAll|caches\.open|cache\.put/.test(sw));
  check('service worker apaga os caches antigos da v0.5', /caches\.delete/.test(sw));
  const pageFiles = [...html.matchAll(/<script src="([^"]+)"/g), ...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
  const missing = pageFiles.filter((f) => !exists(f));
  check('todo arquivo que o index.html carrega existe', missing.length === 0, missing.join(', '));
  check('o cliente não salva progresso no aparelho', !/localStorage\.setItem\(\s*SAVE_KEY|beastArena\.save\.v1'\s*,/.test(read('js/game.js')) && !/setItem\('beastArena\.save/.test(read('js/net.js')));
  const gameSrc = read('js/game.js');
  const gen = gameSrc.match(/\b(generateMonster|generateWild|generateTrainerTeam|mutatePart|addXp)\s*\(/g);
  check('o cliente não gera monstros nem aplica recompensas (só o servidor)', !gen, gen ? [...new Set(gen)].join(', ') : '');
  // tamanho de um PNG lido do cabeçalho (IHDR)
  const pngSize = (f) => { const b = fs.readFileSync(path.join(ROOT, f)); return b.toString('ascii', 1, 4) === 'PNG' ? b.readUInt32BE(16) + 'x' + b.readUInt32BE(20) : null; };
  let manifest = null;
  try { manifest = JSON.parse(read('manifest.webmanifest')); } catch (e) { /* inválido */ }
  check('manifesto é JSON válido com nome e ícones', !!(manifest && manifest.name && manifest.start_url && manifest.icons && manifest.icons.length));
  if (manifest) {
    const badIcons = manifest.icons.filter((i) => !exists(i.src) || pngSize(i.src) !== i.sizes);
    check('ícones do manifesto existem e têm o tamanho declarado', badIcons.length === 0, badIcons.map((i) => i.src).join(', '));
    check('há ícone "maskable" (Android) e ícone de 512 px', manifest.icons.some((i) => i.purpose === 'maskable') && manifest.icons.some((i) => i.sizes === '512x512'));
  }
  const apple = (html.match(/rel="apple-touch-icon" href="([^"]+)"/) || [])[1];
  check('ícone do iPhone (180 px) existe', !!apple && exists(apple) && pngSize(apple) === '180x180');
  // fonts/fonts.css precisa estar em dia com os .woff2 (gerado por tools/fontes.js)
  const fcss = exists('fonts/fonts.css') ? read('fonts/fonts.css') : '';
  const stale = ['press-start-2p-latin.woff2', 'vt323-latin.woff2'].filter((f) => !fcss.includes(fs.readFileSync(path.join(ROOT, 'fonts', f)).toString('base64')));
  check('fonts/fonts.css embute as fontes atuais (node tools/fontes.js)', stale.length === 0, stale.join(', '));
  check('licenças das fontes presentes', exists('fonts/OFL-PressStart2P.txt') && exists('fonts/OFL-VT323.txt'));
}

section('Mundo: conteúdo (conteudo/) conferido');
{
  const os = require('os');
  const { loadShared } = require('../server/shared');
  const { loadContent } = require('../server/content');
  const G = loadShared();
  let c = null, err = null;
  try { c = loadContent(G); } catch (e) { err = e; }
  check('todo o conteúdo do mundo é válido', !!c, err && err.message);
  if (c) {
    check('sem avisos (tudo alcançável, todo NPC colocado)', c.warnings.length === 0, c.warnings.join(' | '));
    // v0.40: nada que se compra com dinheiro depende de sorte (as poções viraram o ouro do preço delas na loja da vila)
    check('compra com dinheiro não traz poção (pacotes e trilhas premium do passe e dos eventos)',
      Object.values(c.packs).every((k) => !(k.rewards && k.rewards.potions)) && (!c.pass || c.pass.tiers.every((t) => !(t.premium && t.premium.potions)))
      && Object.values(c.events).every((e) => e.tiers.every((t) => !(t.premium && t.premium.potions))));
    // v0.42: as missões dão a poção do estágio delas (nenhuma já fraca no nível da missão)
    const weakPot = Object.entries(c.quests).filter(([, q]) => q.rewards && q.rewards.potions && Object.keys(q.rewards.potions).some((id) => G.potionStageMult(id, q.level) < 1)).map(([id]) => id);
    check('as missões dão a poção do estágio delas (nenhuma já fraca no nível da missão)', !weakPot.length, weakPot.join(', '));
    check('o mapa inicial é seguro', c.maps[c.world.startMap].safe === true);
    const npcRoles = new Set(Object.values(c.npcs).map((n) => n.role));
    check('há NPCs de cura, loja e laboratório (o jogo depende deles)', npcRoles.has('healer') && npcRoles.has('shop') && npcRoles.has('lab'));
    check('todo bioma tem pelo menos um mapa com monstros', G.BIOME_IDS.every((b) => Object.values(c.maps).some((m) => m.biome === b && m.spawns.length)));
    const trainers = Object.values(c.npcs).filter((n) => n.trainer && n.trainer.biome != null && n.trainer.idx != null);
    check('os 39 treinadores dos 13 locais estão no mundo', new Set(trainers.map((n) => n.trainer.key)).size === 39);
    // v0.23: as regiões da história são uma escada (cada uma começa onde a anterior termina, sem se misturar),
    // com o Soberano no topo, os treinadores na faixa da região e os Bosses Globais acima de onde abrem;
    // v0.32: a escada vai até o 100 (Colina Nevada, Laboratório Destruído, Núcleo da Terra, O Paraíso e O Vazio)
    const STORY = ['bosque', 'rio', 'pantano', 'montanha', 'planicie', 'vulcao', 'ruinas', 'santuario', 'colina', 'laboratorio_destruido', 'nucleo', 'paraiso', 'vazio'];
    const bandOf = (id) => { const z = c.maps[id].spawns.map((x) => x.levels); return [Math.min(...z.map((l) => l[0])), Math.max(...z.map((l) => l[1]))]; };
    const bands = STORY.map(bandOf);
    check('regiões em escada: cada uma começa logo depois da anterior (sem sobrepor) e a última chega ao 100', bands[0][0] === 1 && bands.every((b, i) => i === 0 || b[0] === bands[i - 1][1] + 1) && bands[bands.length - 1][1] === 100,
      bands.map((b, i) => STORY[i] + ' ' + b.join('-')).join(', '));
    check('... cada região com pelo menos 5 níveis para subir lá dentro, e a faixa do bioma igual à da região (treinadores gerados)',
      bands.every(([a, b]) => b - a >= 5) && STORY.every((id, i) => JSON.stringify(G.BIOMES[c.maps[id].biome].levels) === JSON.stringify(bands[i])));
    // (O Paraíso e O Vazio não têm Soberano: lá ficam a Baleia Celeste e A Verdade, Bosses Globais)
    const sovs = STORY.slice(0, 11).map((id) => Object.values(c.bosses).find((b) => b.type === 'regional' && b.map === id));
    check('o Soberano de cada região fica no topo da faixa dela (11 Soberanos, do Bosque ao Núcleo da Terra)', sovs.every((b, i) => b && b.mon.level === bands[i][1]) && Object.values(c.bosses).filter((b) => b.type === 'regional').length === 11,
      sovs.map((b) => b && b.id + ' ' + b.mon.level).join(', '));
    const mapOfNpc = {};
    for (const m of Object.values(c.maps)) for (const n of m.npcs) mapOfNpc[n.id] = m.id;
    const outOfBand = Object.values(c.npcs).filter((n) => n.trainer && n.trainer.team && STORY.includes(mapOfNpc[n.id])).filter((n) => {
      const b = bands[STORY.indexOf(mapOfNpc[n.id])];
      return !n.trainer.team.every((x) => x.level >= b[0] && x.level <= b[1]);
    });
    check('treinadores com equipe escrita ficam na faixa da região do mapa deles', !outOfBand.length, outOfBand.map((n) => n.id).join(', '));
    // cada Boss Global abre depois de um capítulo: fica acima da faixa daquela região, ao alcance do teto das lutas
    // (v0.32: a Baleia Celeste e A Verdade, a final, abrem no Paraíso)
    const OPENS = { hidra_do_brejo: 'planicie', tita_de_basalto: 'ruinas', dragao_da_tormenta: 'santuario', arauto_do_eclipse: 'santuario', baleia_celeste: 'paraiso', a_verdade: 'paraiso' };
    const gb = Object.values(c.bosses).filter((b) => b.type === 'global');
    check('Bosses Globais: acima da região em que abrem e a até ' + G.LEVEL_CAP + ' níveis do topo dela', gb.length === 6 && gb.every((b) => {
      const top = bands[STORY.indexOf(OPENS[b.id])][1];
      return b.mon.level > top && b.mon.level <= top + G.LEVEL_CAP;
    }), gb.map((b) => b.id + ' ' + b.mon.level).join(', '));
    // v0.25: nenhuma construção da vila repete o desenho de outra (casas e barracas em estilos diferentes:
    // objectVariants) e cada estabelecimento é uma construção própria, com a porta levando ao seu interior
    const vilaMap = c.maps[c.world.startMap];
    const vv = G.objectVariants(vilaMap);
    const BUILD = new Set(['house', 'bigHouse', 'clinic', 'lab', 'shop', 'tent', 'stall', 'coliseum', 'bell', 'machine', 'altar', 'windmill', 'statue', 'well']);
    const looks = vilaMap.objects.map((o, i) => [o[0], vv[i]]).filter(([t]) => BUILD.has(t)).map(([t, v]) => t + (G.OBJECT_STYLES[t] ? ':' + v : ''));
    check('vila: nenhuma construção repete o desenho de outra', looks.length >= 8 && new Set(looks).size === looks.length, looks.join(', '));
    const ESTAB = { clinic: 'casa_de_cura', lab: 'laboratorio', shop: 'emporio', coliseum: 'saguao_do_coliseu' };
    const doors = Object.entries(ESTAB).filter(([type, inside]) => {
      const o = vilaMap.objects.find((x) => x[0] === type);
      const fw = G.WORLD_OBJECTS[type].foot[0];
      return o && vilaMap.portals.some((p) => p.to === inside && p.y === o[2] + 1 && p.x >= o[1] && p.x + (p.w || 1) <= o[1] + fw);
    });
    check('vila: Casa de Cura, Laboratório, Empório e Coliseu são construções próprias, com a porta de cada uma levando ao interior dela', doors.length === 4, doors.map(([t]) => t).join(', '));
    const hasObj = (id, t) => c.maps[id].objects.some((o) => o[0] === t);
    const hasFloor = (id, t) => c.maps[id].ground.some((r) => r.includes(t));
    check('interiores com a cara de cada um: azulejo, armários de remédio e leitos na Casa de Cura; ladrilho, tanques e bancadas no Laboratório; prateleiras de mercadorias no Empório',
      hasFloor('casa_de_cura', 't') && hasObj('casa_de_cura', 'cabinet') && hasObj('casa_de_cura', 'bed') && hasFloor('laboratorio', 'k') && hasObj('laboratorio', 'tank') && hasObj('laboratorio', 'labTable') && hasObj('emporio', 'goods'));
    // v0.26: a praça da vila tem calçada, o mosaico do sol com o chafariz no meio, canteiros e bancos
    const fountain = vilaMap.objects.find((o) => o[0] === 'fountain');
    const sunCells = [];
    vilaMap.ground.forEach((row, y) => [...row].forEach((t, x) => { if (t === 'r') sunCells.push([x, y]); }));
    const sx = sunCells.map((c) => c[0]), sy = sunCells.map((c) => c[1]);
    const sunMid = [(Math.min(...sx) + Math.max(...sx) + 1) / 2, (Math.min(...sy) + Math.max(...sy) + 1) / 2];
    check('praça da vila: calçada portuguesa, chafariz no meio do mosaico do sol, 4 canteiros e bancos',
      hasFloor(vilaMap.id, 'o') && !!fountain && sunCells.length >= 24 && fountain[1] + 2 === sunMid[0] && fountain[2] === sunMid[1] && vilaMap.objects.filter((o) => o[0] === 'planter').length === 4 && vilaMap.objects.filter((o) => o[0] === 'bench').length >= 2,
      JSON.stringify({ fountain, sunMid }));
    // v0.26.1: a praça se desfaz em degradê no chão em volta (sem borda reta nem moldura escura): o chão da vila desenhado
    // de verdade (js/worldart.js, sem navegador: o canvas só guarda os pixels)
    global.document = { createElement: () => { const cv = { width: 0, height: 0 }; cv.getContext = () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (img) => { cv.data = img.data; } }); return cv; } };
    for (const f of ['js/scenery.js', 'js/worldart.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
    const gcv = WorldArt.ground(vilaMap);
    delete global.document;
    const gpx = (x, y) => { const i = (y * gcv.width + x) * 4; return [gcv.data[i], gcv.data[i + 1], gcv.data[i + 2]]; };
    const isStone = ([r, g, bl]) => (r + g + bl) / 3 > 175 && Math.max(r, g, bl) - Math.min(r, g, bl) < 64;
    const isDark = ([r, g, bl]) => (r + g + bl) / 3 < 70;
    const inPlaza = (x, y) => x >= 0 && y >= 0 && x < gcv.width && y < gcv.height && 'or'.includes(vilaMap.ground[y >> 4][x >> 4]);
    const bandIn = [], bandOut = [];
    for (let y = 0; y < gcv.height; y++) for (let x = 0; x < gcv.width; x++) {
      const pin = inPlaza(x, y);
      let d = 0;
      for (let k = 1; k <= 6 && !d; k++) if (inPlaza(x + k, y) !== pin || inPlaza(x - k, y) !== pin || inPlaza(x, y + k) !== pin || inPlaza(x, y - k) !== pin) d = k;
      if (d) (pin ? bandIn : bandOut).push(gpx(x, y));
    }
    const share = (list, fn) => list.filter(fn).length / list.length;
    check('praça em degradê: perto da borda faltam pedrinhas (aparece o chão) e algumas se soltam por cima da terra e da grama em volta, sem moldura escura',
      share(bandIn, isStone) > 0.2 && share(bandIn, isStone) < 0.85 && share(bandOut, isStone) > 0.05 && share(bandOut, isStone) < 0.6 && share(bandIn, isDark) < 0.1,
      'pedra dentro ' + (share(bandIn, isStone) * 100).toFixed(0) + '%, fora ' + (share(bandOut, isStone) * 100).toFixed(0) + '%, escuro dentro ' + (share(bandIn, isDark) * 100).toFixed(0) + '%');
    // as direções que o Guia dá no diálogo: Casa de Cura a noroeste da praça, Empório e barracas a leste, Laboratório logo acima deles
    const midOf = (o) => [o[1] + G.WORLD_OBJECTS[o[0]].foot[0] / 2, o[2] + 1 - G.WORLD_OBJECTS[o[0]].foot[1] / 2];
    const [clx, cly] = midOf(vilaMap.objects.find((o) => o[0] === 'clinic')), [shx, shy] = midOf(vilaMap.objects.find((o) => o[0] === 'shop')), [lbx, lby] = midOf(vilaMap.objects.find((o) => o[0] === 'lab'));
    check('vila: as direções que o Guia dá batem com o mapa (Casa de Cura a noroeste da praça, Empório e barracas a leste, Laboratório logo acima deles)',
      clx < sunMid[0] && cly < sunMid[1] && shx > sunMid[0] + 5 && vilaMap.objects.filter((o) => o[0] === 'stall').every((o) => o[1] > sunMid[0] + 5) && lby < shy && Math.abs(lbx - shx) <= 8,
      JSON.stringify({ clinic: [clx, cly], shop: [shx, shy], lab: [lbx, lby], praca: sunMid }));
    // coleta de nível 1 na vila: as 4 profissões de coleta, cada uma só no lugar dela (lago, pedreira, clareira, horta)
    const rv = c.resources[vilaMap.id];
    const inAreas = (job) => rv.cells[job].every(([x, y]) => rv.areas[job].some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1));
    check('coleta na vila: nível 1 e as 4 profissões, cada uma com lugares só na área dela',
      rv && rv.levels[0] === 1 && rv.levels[1] === 1 && G.NODE_JOB_IDS.every((j) => rv.jobs.some(([k]) => k === j) && rv.areas[j] && rv.cells[j].length >= 4 && inAreas(j)),
      rv && G.NODE_JOB_IDS.map((j) => j + ' ' + rv.cells[j].length).join(', '));
    const near = (x, y, types) => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => vilaMap.objects.some((o) => types.includes(o[0]) && x + dx >= o[1] && x + dx < o[1] + G.WORLD_OBJECTS[o[0]].foot[0] && y + dy <= o[2] && y + dy > o[2] - G.WORLD_OBJECTS[o[0]].foot[1])));
    check('... pesca na água do lago (com o píer), minério em volta da pedreira, lenha na clareira (toras e toco) e a horta entre os canteiros',
      rv.cells.fisher.every(([x, y]) => vilaMap.ground[y][x] === 'w') && vilaMap.ground.some((r) => r.includes('b')) && hasObj(vilaMap.id, 'quarry') && rv.cells.miner.every(([x, y]) => near(x, y, ['quarry']))
      && hasObj(vilaMap.id, 'logs') && hasObj(vilaMap.id, 'stump') && rv.cells.lumberjack.every(([x, y]) => near(x, y, ['tree', 'pine', 'stump', 'logs']))
      && rv.cells.farmer.every(([x, y]) => vilaMap.ground[y][x] === 'd' && near(x, y, ['crops'])));
  }
  // conteúdo quebrado de propósito: o conferidor aponta cada problema
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'beast-conteudo-ruim-'));
  fs.cpSync(path.join(ROOT, 'conteudo'), dir, { recursive: true });
  const J = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const W = (f, d) => fs.writeFileSync(path.join(dir, f), JSON.stringify(d));
  const vila = J('mapas/vila.json');
  vila.ground[5] = vila.ground[5].slice(0, 3) + 'Q' + vila.ground[5].slice(4);
  W('mapas/vila.json', vila);
  const bosque = J('mapas/bosque.json');
  bosque.portals.push({ x: bosque.spawn[0], y: bosque.spawn[1] + 1, to: 'lugar_nenhum', tx: 1, ty: 1 });
  const blocked = bosque.objects.find((o) => o[0] === 'tree');
  bosque.npcs.push({ id: 'morador_1', x: blocked[1], y: blocked[2] });
  bosque.npcs.push({ id: 'treinador_rio_0', x: bosque.spawn[0] + 1, y: bosque.spawn[1] });
  bosque.music = 'discoteca';
  W('mapas/bosque.json', bosque);
  const dlg = J('dialogos/guia.json');
  dlg.nodes.boas_vindas.choices[0].next = 'no_que_nao_existe';
  dlg.nodes.cura.do = [{ gold: 10 }, { voar: true }];
  W('dialogos/guia.json', dlg);
  const quests = J('missoes.json');
  quests.primeiros_passos.steps[5].goal.npc = 'npc_fantasma';   // (v0.44) a etapa 5 é a do Guia
  W('missoes.json', quests);
  const res = J('recursos.json');
  res.bosque.areas = { fisher: [[0, 0, 999, 1]], ladrao: [[0, 0, 1, 1]] };
  W('recursos.json', res);
  const ar = J('arenas/clareira_do_bosque.json');
  ar.props.push(['rock', 240, 320]);
  ar.props.push(['dragao', 200, 200]);
  W('arenas/clareira_do_bosque.json', ar);
  // v0.40: compra com dinheiro não traz poção (docilizar depende de sorte) e as garantidas são só da Loja de Cristais
  const lojaRuim = J('loja.json');
  lojaRuim.pacotes.pacote_inicial.rewards.potions = { serene: 5 };
  // v0.47: a promoção também não traz poção e precisa de data; "featured" e "value" conferidos
  lojaRuim.pacotes.cristais_330.promo = { name: 'Promoção ruim', start: '2026-10-20', days: 7, extra: { potions: { serene: 2 } } };
  lojaRuim.pacotes.cristais_700.promo = { name: 'Sem data', days: 7, extra: { crystals: 10 } };
  lojaRuim.pacotes.cristais_60.featured = 0;
  lojaRuim.pacotes.cristais_60.value = -3;
  W('loja.json', lojaRuim);
  const passeRuim = J('passe.json');
  passeRuim.tiers[6].premium.potions = { harmony: 1 };
  W('passe.json', passeRuim);
  const evRuim = J('eventos.json');
  evRuim.eventos.festival_pesca.tiers[12].premium.potions = { sovereign: 1 };
  W('eventos.json', evRuim);
  const conqRuim = J('conquistas.json');
  const conq0 = Object.keys(conqRuim).find((k) => k !== '_info' && conqRuim[k] && typeof conqRuim[k] === 'object');
  conqRuim[conq0].rewards = { potions: { harmonySure: 1 } };
  W('conquistas.json', conqRuim);
  // (v0.49.1) a área da Caçada aos Soberanos: um mapa só dela, privado e seguro, com a saída e o lugar do chefe livre
  const mundoRuim = J('mundo.json');
  mundoRuim.cacada.map = 'bosque';
  W('mundo.json', mundoRuim);
  let bad = null;
  try { loadContent(G, dir); } catch (e) { bad = e; }
  const has = (re) => !!bad && bad.errors.some((m) => re.test(m));
  check('loja (v0.47): promoção sem poção e com data; "featured" e "value" conferidos', has(/loja\.json › cristais_330: promo\.extra: poções não entram/)
    && has(/loja\.json › cristais_700: "promo"/) && has(/loja\.json › cristais_60: "featured"/) && has(/loja\.json › cristais_60: "value"/));
  check('conteúdo com problemas não carrega', !!bad);
  check('a área da caçada (v0.49.1) tem que ser um mapa privado e seguro, sem chefe de bosses.json, com o lugar do chefe do dia livre',
    has(/mundo\.json: cacada: "map": a área da caçada é "private" e "safe"/) && has(/mundo\.json: cacada: "map": nenhum chefe de bosses\.json mora na área da caçada/));
  check('aponta terreno desconhecido (com a posição)', has(/mapas\/vila\.json: ground 3,5: terreno desconhecido "Q"/));
  check('aponta portal para mapa inexistente', has(/lugar_nenhum/));
  check('aponta NPC em célula bloqueada', has(/npc morador_1: célula \d+,\d+ bloqueada/));
  check('aponta NPC colocado em dois mapas', has(/npc treinador_rio_0: já colocado em bosque/));
  check('aponta opção de diálogo para nó inexistente', has(/dialogos\/guia\.json: nó "boas_vindas": opção 0: next: nó desconhecido no_que_nao_existe/));
  check('aponta efeito de diálogo desconhecido', has(/efeito desconhecido: "voar"/));
  check('aponta missão com NPC inexistente', has(/primeiros_passos: etapa 5: NPC desconhecido: npc_fantasma/));
  check('aponta objeto de arena na entrada das equipes e tipo inválido', has(/clareira_do_bosque\.json: objeto \d+ \(rock\): em cima da entrada/) && has(/tipo inválido \(dragao\)/));
  check('aponta área de coleta fora do mapa ou de profissão que não existe', has(/recursos\.json › bosque: "areas"/));
  check('aponta música de mapa que não existe', has(/mapas\/bosque\.json: "music" desconhecida: discoteca/));
  check('aponta poção em compra com dinheiro (pacote e trilhas premium do passe e do evento)', has(/loja\.json › pacote_inicial: rewards: poções não entram em compra com dinheiro/)
    && has(/passe\.json: tiers\[6\]\.premium: poções não entram em compra com dinheiro/) && has(/eventos\.json › festival_pesca: tiers\[12\]\.premium: poções não entram em compra com dinheiro/));
  check('aponta poção garantida como prêmio do conteúdo (é só da Loja de Cristais)', has(new RegExp('conquistas\\.json.*' + conq0 + '.*garantidas são só da Loja de Cristais')), bad && bad.errors.filter((m) => /conquistas/.test(m)).join(' | '));
  fs.rmSync(dir, { recursive: true, force: true });
}

section('Mundo: caminhos (A*) e grade de passagem');
{
  const { findPath, nearestWalkable } = require('../server/path');
  // 10x8 com uma parede em x=4 (passagem só em y=6)
  const W = 10, H = 8;
  const wall = (x, y) => x === 4 && y !== 6;
  const walk = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !wall(x, y);
  const p = findPath(W, H, walk, 1, 1, 8, 1);
  const okSteps = p && p.every(([x, y], i) => walk(x, y) && (i === 0 || Math.max(Math.abs(x - p[i - 1][0]), Math.abs(y - p[i - 1][1])) === 1));
  check('caminho contorna a parede passo a passo', !!p && okSteps && p.some(([x, y]) => x === 4 && y === 6));
  const cut = p && p.some(([x, y], i) => i > 0 && x !== p[i - 1][0] && y !== p[i - 1][1] && (!walk(x, p[i - 1][1]) || !walk(p[i - 1][0], y)));
  check('não corta quina de obstáculo na diagonal', !cut);
  check('destino bloqueado com "near": para ao lado', (() => { const q = findPath(W, H, walk, 1, 1, 4, 2, { near: 1 }); const e = q && q[q.length - 1]; return !!e && walk(e[0], e[1]) && Math.max(Math.abs(e[0] - 4), Math.abs(e[1] - 2)) <= 1; })());
  const closed = (x, y) => walk(x, y) && x !== 4;
  check('sem passagem: sem caminho', findPath(W, H, closed, 1, 1, 8, 1) === null);
  check('caminho maior que o limite é recusado', findPath(W, H, walk, 1, 1, 8, 1, { maxLen: 5 }) === null);
  check('célula livre mais próxima', JSON.stringify(nearestWalkable(W, H, walk, 4, 2)) !== 'null' && walk(...nearestWalkable(W, H, walk, 4, 2)));
  const m = { width: 4, height: 3, ground: ['gggg', 'gwgg', 'gggg'], objects: [['tree', 3, 0], ['flowers', 3, 2], ['tent', 0, 2]] };
  const g = buildWalkGrid(m);
  check('água e objetos bloqueiam; flores não; tenda (3x2) bloqueia a área dela', g[1 * 4 + 1] === 0 && g[0 * 4 + 3] === 0 && g[2 * 4 + 3] === 1 && g[2 * 4 + 0] === 0 && g[1 * 4 + 2] === 0 && g[1 * 4 + 3] === 1 && g[0 * 4 + 0] === 1);
  const t = pathTimes([[0, 0], [1, 0], [2, 1]], 2);
  check('tempo do caminho: na mesma velocidade reto e na diagonal (o passo na diagonal leva √2/v; v0.45)', Math.abs(t[1] - 0.5) < 1e-9 && Math.abs(t[2] - (0.5 + Math.SQRT2 / 2)) < 1e-9);
}

section('Arenas desenhadas: mesma luta no servidor e no aparelho');
{
  const layout = JSON.parse(fs.readFileSync(path.join(ROOT, 'conteudo', 'arenas', 'margem_do_rio.json'), 'utf8'));
  let same = 0, total = 0, placed = true;
  for (let i = 0; i < 12; i++) {
    const rng = makeRng(900 + i);
    const setup = { teamA: [generateMonster({ level: 12, rng })], teamB: [generateMonster({ level: 12, rng })], biome: layout.biome, seed: 5000 + i, arena: layout, arenaSeed: layout.bgSeed };
    const server = runToEnd(new Battle(Object.assign(JSON.parse(JSON.stringify(setup)), { headless: true })));
    const client = new Battle(JSON.parse(JSON.stringify(setup)));
    runToEnd(client);
    if (i === 0) placed = client.props.length >= 1 && client.zones.filter((z) => z.duration === Infinity).length === layout.zones.length && client.arenaId === layout.id;
    total++;
    if (battleChecksum(server) === battleChecksum(client)) same++;
  }
  check('objetos e zonas nos lugares do arquivo', placed);
  check('12 lutas numa arena desenhada: idênticas nos dois lados', same === total, same + '/' + total);
}

section('Montarias únicas e animações de coleta (v0.22)');
{
  // os modelos da tela (sem navegador): montarias (js/models/mounts.js, já carregado com os outros modelos) e o treinador
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js/avatar.js'), 'utf8'), { filename: 'js/avatar.js' });
  const saddles = Object.keys(ITEMS).filter((id) => ITEMS[id].kind === 'saddle');
  check('toda sela traz uma montaria própria (modelo de js/models/mounts.js, nada do gerador de monstros)', saddles.length >= 12 && saddles.every((id) => {
    const m = ITEMS[id].mount;
    return m && typeof m.model === 'string' && !!Mounts.def(m.model) && !m.look && !m.family && Object.keys(m).every((k) => ['model', 'swim', 'fly', 'boat'].includes(k));
  }), saddles.filter((id) => !ITEMS[id].mount || !Mounts.def(ITEMS[id].mount.model)).join());
  check('... cada sela com a sua criatura (nenhuma repetida) e nada a mais registrado', new Set(saddles.map((id) => ITEMS[id].mount.model)).size === saddles.length && Mounts.ids().length === saddles.length);
  check('a sela que nada (água funda) é a da montaria que nada, e só ela', saddles.every((id) => !!ITEMS[id].mount.swim === !!Mounts.def(ITEMS[id].mount.model).swim));
  check('... a que voa é a da montaria que voa, e o barco é o do modelo de barco (v0.29)', saddles.every((id) => !!ITEMS[id].mount.fly === !!Mounts.def(ITEMS[id].mount.model).fly && !!ITEMS[id].mount.boat === !!Mounts.def(ITEMS[id].mount.model).boat));
  const poses = (id) => ['idle', 'breath', 'blink'].concat(Array.from({ length: Mounts.RUN }, (_, i) => 'run' + i)).concat(Mounts.def(id).swim ? Array.from({ length: Mounts.SWIM }, (_, i) => 'swim' + i).concat(['swimI']) : []);
  const bad = [];
  for (const id of Mounts.ids()) for (const p of poses(id)) {
    const b = Mounts.build(id, p);
    if (!b.prims.length || !b.seat || b.seat.length !== 3 || !b.seat.every(Number.isFinite)) bad.push(id + ':' + p);
    if (p.startsWith('swim') !== (b.clipY != null)) bad.push(id + ':' + p + ' (linha da água)');
  }
  check('toda montaria monta todas as poses (parada, respirando, piscando, ' + Mounts.RUN + ' de corrida e as de nado), com assento', !bad.length, bad.slice(0, 6).join(', '));
  const sig = (b) => JSON.stringify(b.prims);
  // (o barco não corre em terra: lá o treinador anda a pé; ele rema na água, conferido na seção do barco)
  check('a corrida anda de verdade: os quadros mudam ao longo do passo', Mounts.ids().filter((id) => !Mounts.def(id).boat).every((id) => new Set([0, 1, 2, 3, 4, 5].map((i) => sig(Mounts.build(id, 'run' + i)))).size >= 4));
  // o desenho de verdade de cada uma (de três quartos), e o treinador sentado nela, juntados pela profundidade
  const drawn = Mounts.ids().map((id) => {
    const mf = Mounts.frame(id, 'se', 'idle'), rf = Avatar.raw(DEFAULT_LOOK, 'se', 'ride');
    const c = Mounts.compose(mf, rf, 'se');
    const n = (f) => { let k = 0; for (const v of f.buf) if (v >>> 24) k++; return k; };
    return { id, mount: n(mf), rider: n(rf), both: n(c), inside: mf.ax + mf.seat[0] >= 0 && mf.ax + mf.seat[0] < mf.w && mf.ay + mf.seat[1] >= 0 && mf.ay + mf.seat[1] < mf.h };
  });
  // (o barco é menor que as criaturas: o treinador senta dentro dele)
  const bigEnough = (d) => d.mount > (Mounts.def(d.id).boat ? 200 : 300);
  check('cada montaria aparece desenhada, com o assento sobre ela e o treinador aparecendo por cima', drawn.every((d) => bigEnough(d) && d.inside && d.both > d.mount + d.rider * 0.4),
    drawn.filter((d) => !(bigEnough(d) && d.inside && d.both > d.mount + d.rider * 0.4)).map((d) => d.id + ' ' + d.mount + '/' + d.rider + '/' + d.both).join(', '));
  // coleta: ferramenta na mão (as 3 fases), dos dois lados, a pé e montado; a mão alcança o cabo (braço de 2 ossos)
  const tools = ['pick', 'axe', 'hoe', 'rod'];
  let reach = true, built = true, mirror = true;
  const idleN = Avatar.build(DEFAULT_LOOK, 'idle').prims.length;
  for (const t of tools) for (const ph of [0, 1, 2]) for (const left of [false, true]) for (const ride of [false, true]) {
    const P = Avatar.toolPose(t, ph, left, ride), sd = left ? 1 : -1;
    const h = [P.h[0], P.h[1] + (P.dip || 0), P.h[2] - (P.lean || 0)];
    if (Math.hypot(h[0] - sd * 3.9, h[1] - 12.5, h[2]) > 4.6) reach = false;
    const pose = (ride ? 'ride.' : '') + 'work.' + t + '.' + ph + '.3' + (left ? '.l' : '');
    if (Avatar.build(DEFAULT_LOOK, pose).prims.length <= idleN) built = false;
    const a = Avatar.toolTip(t, ph, false, ride), b = Avatar.toolTip(t, ph, true, ride);
    if (Math.abs(a[0] + b[0]) > 1e-9 || a[1] !== b[1] || a[2] !== b[2]) mirror = false;
  }
  check('coleta: picareta, machado, enxada e vara nas 3 fases, a pé e montado, nas duas mãos', built);
  check('... a mão sempre alcança o cabo (o braço tem 4,6 de comprimento)', reach);
  check('... na mão esquerda é o espelho da direita (olhando para o oeste a ferramenta fica do lado da câmera)', mirror);
  check('... a ponta da vara (onde sai a linha) aparece na tela em toda direção', Avatar.DIRS.every((d) => [0, 1, 2].every((ph) => Array.isArray(Avatar.tipOf(d, 'work.rod.' + ph + '.1')))));
  // sons: todo som que a tela pede existe (coleta, pesca, bumerangue...)
  const audio = fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8');
  const asked = new Set();
  for (const f of fs.readdirSync(path.join(ROOT, 'js')).filter((x) => x.endsWith('.js'))) {
    for (const m of fs.readFileSync(path.join(ROOT, 'js', f), 'utf8').matchAll(/Sound\.play\('([a-z]+)'\)/g)) asked.add(m[1]);
    for (const m of fs.readFileSync(path.join(ROOT, 'js', f), 'utf8').matchAll(/\{ miner: '([a-z]+)', lumberjack: '([a-z]+)', farmer: '([a-z]+)', fisher: '([a-z]+)' \}/g)) m.slice(1).forEach((x) => asked.add(x));
  }
  const missing = [...asked].filter((n) => !new RegExp("case '" + n + "'").test(audio));
  check('todo som pedido pela tela existe em js/audio.js (golpes de coleta, pesca, bumerangue)', ['mine', 'chop', 'dig', 'cast', 'splash', 'whirl'].every((n) => asked.has(n)) && !missing.length, missing.join(', '));
  // (v0.49, pedido do dono do jogo: "montarias que voam não devem andar no chão": a Fênix do passe, parada em chão
  // firme, pousava) as aladas batem as asas no lugar; as que flutuam pairam no quadro parado; ninguém que voa pousa
  const wv = fs.readFileSync(path.join(ROOT, 'js/worldview.js'), 'utf8'), mts = fs.readFileSync(path.join(ROOT, 'js/models/mounts.js'), 'utf8');
  check('as aladas (Grifo, Fênix e Grande Fênix) batem as asas paradas; o Dragão Celeste e o Peixe-Voador pairam; as outras não voam',
    ['grifo', 'fenix', 'grandeFenix'].every((id) => Mounts.flaps(id)) && ['dragao', 'peixeVoador', 'lobo', 'unicornio', 'barco'].every((id) => !Mounts.flaps(id))
    && new Set(Array.from({ length: 60 }, (_, i) => Mounts.hoverPose(i * 1000 / 60, 0))).size === Mounts.RUN);
  check('no mapa, a montaria que voa fica no ar parada (os quadros do voo no lugar), por cima de tudo, e só nada na água quem também nada',
    /const hovering = !wet && \(Mounts\.flaps\(e\.mt\)/.test(wv) && /else if \(hovering\) mpose = Mounts\.hoverPose\(t, e\.idlePh\)/.test(wv)
    && /return !!\(d && d\.fly && !\(d\.swim && this\.onWater\(e\)\)\);/.test(wv));
  check('... enquanto o quadro do voo não fica pronto, ela aparece voando (nunca de pé no chão), e o retrato dela na bolsa também voa',
    /pose\.startsWith\('run'\) && flaps\(id\) \? 'run0' : 'idle'/.test(mts) && /if \(!pose\) pose = flaps\(id\) \? 'run2' : 'idle';/.test(mts));
  check('... e o nome fica em cima da cabeça de quem monta (não pula com as asas)', /e\.lift = Math\.max\(0, \(f\.ay - f\.tipAt\[1\]\) \+ \(rf\.ay - rf\.top\) - \(fa\.ay - fa\.top\)\)/.test(wv));
}

section('Sombras pelo modelo (v0.49): a pegada no chão, mais clara no ar, escurecendo o chão');
{
  // pedido do dono do jogo: "vamos trabalhar melhor nas sombras que ficam embaixo dos monstros, dos bosses e dos
  // personagens" (js/shadows.js). Sem navegador: um canvas de mentira guarda os pixels pintados
  global.document = { createElement: () => { const cv = { width: 0, height: 0 }; cv.getContext = () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (img) => { cv.data = img.data; } }); return cv; } };
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js/shadows.js'), 'utf8'), { filename: 'js/shadows.js' });
  const wolf = mon({ family: 'canine', seed: 3 }), bird = mon({ family: 'bird', seed: 11 });
  wolf.parts.body = 0; bird.parts.body = 0;   // o lobo e a ave que voa
  const fpW = Forge.footprint(Models.build(wolf, {}), 1), fpB = Forge.footprint(Models.build(bird, {}), 1);
  let touch = 0;
  for (const y of fpW.low) if (y < 0.8) touch++;
  check('a pegada sai do modelo 3D: quem anda encosta no chão (patas) e quem voa fica com o corpo no alto', !!fpW && fpW.lowest < 0.8 && touch > 0 && Models.flies(bird) && fpB.lowest > 5, fpW.lowest + ' / ' + fpB.lowest);
  const occW = Shadows._occ(fpW), occB = Shadows._occ(fpB);
  check('... a sombra de quem voa é mais clara (a força cai com a altura do voo)', occW.alt === 1 && occB.alt < 0.6 && occB.alt >= 0.3, occW.alt + ' / ' + occB.alt);
  // pronta pela fila (pump): até lá, undefined (a tela desenha a mancha)
  const ask = () => [Shadows.monster(wolf, 'fr'), Shadows.monster(bird, 'fr'), Shadows.monster(wolf, 'fr', true), Shadows.avatar(DEFAULT_LOOK, 's'), Shadows.mount('grifo', 'se', 'run0'), Shadows.mount('lobo', 'se', 'idle')];
  const first = ask(), waiting = Shadows.pending();
  Shadows.pump(1e9);
  const [sw, sb, ko, av, mtA, mtL] = ask();
  check('a sombra fica pronta aos poucos (fila, uma vez por modelo); até lá a tela usa a mancha', first.every((x) => x === undefined) && waiting === 6 && Shadows.pending() === 0
    && [sw, sb, ko, av, mtA, mtL].every((x) => x && x.canvas));
  const alphas = (sh) => { const out = new Set(); for (let k = 3; k < sh.canvas.data.length; k += 4) if (sh.canvas.data[k]) out.add(sh.canvas.data[k]); return [...out]; };
  const tones = (sh) => Shadows.STEPS.map((t) => Math.round(t.a * sh.alt * 255));
  check('pixel art: só os 3 tons (sem degradê), na cor fria que multiplica o chão', [sw, sb, av, mtA].every((sh) => alphas(sh).every((a) => tones(sh).includes(a)) && alphas(sh).length >= 2)
    && Shadows.TONE[2] > Shadows.TONE[0], [sw, sb, av, mtA].map((sh) => alphas(sh).join('/')).join(' '));
  check('o treinador tem sombra além dos pés (a mancha de contato) e a montaria que voa, uma sombra mais clara que a que pisa', av.half >= 4 && mtA.alt < mtL.alt, av.half + ' ' + mtA.alt + ' ' + mtL.alt);
  check('nocaute: a sombra do corpo deitado é outra (mais larga) que a do corpo de pé', ko !== sw && ko.half >= sw.half - 1, ko.half + ' x ' + sw.half);
  check('a mancha (enquanto a pegada não fica pronta) usa os mesmos 3 tons', alphas(Shadows.blob(8)).every((a) => Shadows.STEPS.some((t) => Math.round(t.a * 255) === a)) && Shadows.blob(8).half === 8);
  delete global.document;
  const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), rd = src('js/render.js'), wv = src('js/worldview.js'), sh = src('js/shadows.js'), html = src('index.html');
  check('a sombra escurece o chão (multiply), sem pintar de verde por cima da neve ou da lava', /ctx\.globalCompositeOperation = 'multiply';/.test(sh));
  check('na luta: a do próprio modelo, que passa para a do corpo caído no nocaute; a fila anda a cada quadro',
    /Shadows\.monster\(f\.mon, view, ko\)/.test(rd) && /Shadows\.draw\(ctx, down, gx, gy, fall\)/.test(rd) && /Shadows\.pump\(3\)/.test(rd));
  check('no mapa: monstros, chefes, a fila da equipe e o bando (monShadow), o treinador e os NPCs (avatarShadow) e as montarias (a do voo para quem voa)',
    (wv.match(/this\.monShadow\(ctx, /g) || []).length >= 4 && /this\.avatarShadow\(ctx, e\.look, e\.dir, fx, fy\)/.test(wv)
    && /Shadows\.mount\(e\.mt, e\.dir, Mounts\.flaps\(e\.mt\) \? 'run0' : 'idle'\)/.test(wv) && /Shadows\.pump\(3\)/.test(wv));
  check('js/shadows.js carrega depois do treinador (js/avatar.js) e antes da luta e do mapa (js/render.js)', html.indexOf('js/shadows.js') > html.indexOf('js/avatar.js') && html.indexOf('js/shadows.js') < html.indexOf('js/render.js'));
}

section('Água (v0.29): barco, montarias que nadam ou voam, peixes e a Dama das Águas na água');
{
  const { loadShared } = require('../server/shared');
  const { loadContent, waterFar } = require('../server/content');
  const G = loadShared();
  // o Barco de Madeira: montaria da missão, presa à conta, só na água
  const boat = G.ITEMS.sl_barco, def = Mounts.def('barco');
  check('Barco de Madeira: sela que navega (modelo próprio que só aparece na água)', !!boat && boat.kind === 'saddle' && boat.mount.boat === true && boat.mount.swim === true && !!def && def.boat === true && def.swim === true);
  check('... preso à conta: não se vende (sem preço), não é de profissão (fora do Mercado) e não está na Oficina', boat.bound === true && !(boat.sell > 0) && !boat.job && !G.JOB_SHOP_IDS.includes('sl_barco'));
  const sig = (b) => JSON.stringify(b.prims);
  const rows = [0, 1, 2, 3].map((i) => Mounts.build('barco', 'swim' + i));
  check('... os remos remam: os 4 quadros de nado são diferentes e todos cortam na linha da água', new Set(rows.map(sig)).size === 4 && rows.every((b) => b.clipY === 0));
  // a receita do casco é da missão: não cai, não está na Oficina e não se troca
  const rc = G.JOB_RECIPES.casco_barco, scroll = G.ITEMS.rc_casco_barco;
  check('receita do Casco de Barco: do Domador nível 1, da missão oficina_barco, com ingredientes comuns de nível 1', !!rc && rc.job === 'tamer' && rc.lv === 1 && rc.quest === 'oficina_barco' && rc.out.item === 'casco_barco'
    && Object.keys(rc.cost).every((id) => G.ITEMS[id].kind === 'resource' && G.ITEMS[id].lv === 1 && G.ITEMS[id].rarity === 'comum'));
  check('... o pergaminho e o casco são presos à conta (não se vendem nem se trocam)', scroll.bound === true && !(scroll.sell > 0) && G.ITEMS.casco_barco.bound === true && G.ITEMS.casco_barco.kind === 'quest' && !G.JOB_SHOP_IDS.includes('rc_casco_barco'));
  // como cada sela atravessa a água funda
  const how = (id) => G.mountWater(G.ITEMS[id].mount);
  check('água funda: o barco navega, Tartaruga, Peixe-Voador e Dragão nadam, Grifo e Fênix voam; as outras não entram',
    how('sl_barco') === 'boat' && how('sl_tartaruga') === 'swim' && how('sl_peixeVoador') === 'swim' && how('sl_dragao') === 'swim' && how('sl_grifo') === 'fly' && how('sl_fenix') === 'fly'
    && ['sl_lobo', 'sl_lagarto', 'sl_ave', 'sl_lince', 'sl_loboAlfa', 'sl_tigre', 'sl_unicornio'].every((id) => how(id) === null));
  const fxWith = (sela, mounted) => G.trainerFx({ gear: { sela, mounted } });
  check('... e o treinador só anda na água montado nela (trainerFx.water)', fxWith('sl_barco', true).water && fxWith('sl_grifo', true).water && fxWith('sl_tartaruga', true).water
    && !fxWith('sl_barco', false).water && !fxWith('sl_lobo', true).water && fxWith('sl_grifo', true).fly && !fxWith('sl_grifo', true).swim && fxWith('sl_barco', true).boat);
  check('... e a ficha da sela diz isso', /voa por cima de árvores, casas, água funda/.test(G.ITEMS.sl_grifo.desc) && /voa por cima de árvores, casas, água funda/.test(G.ITEMS.sl_fenix.desc) && /nadando/.test(G.ITEMS.sl_tartaruga.desc)
    && /voa por cima de árvores, casas e outros obstáculos e nada na água funda/.test(G.ITEMS.sl_dragao.desc));
  // (v0.49, pedido do dono do jogo) toda montaria que aparece no ar voa de verdade: o Peixe-Voador e o Dragão Celeste,
  // que flutuam, passavam a ser barrados pelo primeiro obstáculo; agora voam (e continuam nadando na água funda)
  check('o Peixe-Voador e o Dragão Celeste voam de verdade (e nadam): toda sela de montaria que fica no ar voa', fxWith('sl_dragao', true).fly && fxWith('sl_dragao', true).swim
    && fxWith('sl_peixeVoador', true).fly && fxWith('sl_peixeVoador', true).swim && Object.values(G.ITEMS).filter((d) => d.kind === 'saddle').every((d) => !Mounts.def(d.mount.model).hover || d.mount.fly));
  check('dentro dos estabelecimentos ninguém voa, mas na Ilha dos Desafios (também "private", uma cópia por grupo) se voa', (() => {
    const mk = (o) => Object.assign({ width: 2, height: 1, ground: ['gg'], objects: [['rock', 1, 0]] }, o);
    const room = G.buildFlyGrid(mk({ private: true })), isle = G.buildFlyGrid(mk({ private: true, challenge: true })), open = G.buildFlyGrid(mk({}));
    return room[0] === 1 && room[1] === 0 && isle[0] === 1 && isle[1] === 1 && open[1] === 1;
  })());
  check('só os Peixes vivem na água (raça aquática)', G.FAMILY_IDS.filter((f) => G.familyAquatic(f)).join() === 'fish');
  // água navegável: água funda sem objeto que bloqueie (vitória-régia e junco não bloqueiam; tronco morto sim)
  const wmap = { width: 3, height: 1, ground: ['www'], objects: [['lilypad', 0, 0], ['deadTree', 2, 0]] };
  const wg = G.buildWaterGrid(wmap);
  check('grade da água: vitória-régia deixa passar, tronco morto na água bloqueia', wg[0] === 1 && wg[1] === 1 && wg[2] === 0);
  let c = null;
  try { c = loadContent(G); } catch (e) { /* o teste do conteúdo já acusa */ }
  if (c) {
    const rio = c.maps.rio, pantano = c.maps.pantano;
    check('Rio Cristalino maior, com o Lago Cristalino ao norte (48x50) e o Pântano com a Lagoa Escura a leste (62x34)', rio.width === 48 && rio.height === 50 && pantano.width === 62 && pantano.height === 34);
    let lake = 0;
    for (let i = 0; i < rio.water.length; i++) lake += rio.water[i];
    check('... o rio tem bem mais água que antes (lago grande para navegar)', lake > 600, String(lake));
    // toda área com peixes tem água; os peixes nascem na água e os outros em terra
    const bad = [];
    for (const m of Object.values(c.maps)) for (const sp of m.spawns) {
      const fams = Object.entries(sp.families || G.BIOMES[m.biome].spawns).filter(([, v]) => v > 0).map(([f]) => f);
      if (fams.includes('fish') && !sp.water.length) bad.push(m.id + ':' + sp.id);
      if (sp.water.some(([x, y]) => !m.water[y * m.width + x]) || sp.cells.some(([x, y]) => m.grid[y * m.width + x] !== 1)) bad.push(m.id + ':' + sp.id + ' (célula errada)');
    }
    check('toda área com peixes tem água funda, e as células de água e de terra de cada área são as certas', !bad.length, bad.join(', '));
    // a Dama das Águas mora no meio do lago, longe da margem: a pé ninguém chega (nem fica a BOSS_RANGE dela)
    const dama = c.bosses.dama_das_aguas;
    const far = waterFar(rio, G.BOSS_RANGE + 1);
    check('a Dama das Águas é chefe da água: mora na água funda do lago, a mais de ' + G.BOSS_RANGE + ' células da terra firme', dama.water === true && rio.water[dama.y * rio.width + dama.x] === 1 && far[dama.y * rio.width + dama.x] === 1 && !!dama.farWater);
    let roam = 0;
    for (let y = dama.y - G.BOSS_ROAM; y <= dama.y + G.BOSS_ROAM; y++) for (let x = dama.x - G.BOSS_ROAM; x <= dama.x + G.BOSS_ROAM; x++) if (x >= 0 && y >= 0 && x < rio.width && y < rio.height && dama.farWater[y * rio.width + x]) roam++;
    check('... e tem água longe da margem para passear em volta da casa', roam >= 20, String(roam));
    const others = Object.values(c.bosses).filter((b) => b.id !== 'dama_das_aguas');
    check('... os outros chefes continuam em terra', others.every((b) => !b.water && c.maps[b.map].grid[b.y * c.maps[b.map].width + b.x] === 1));
    // a vila (lugar do tutorial das profissões) só tem recursos comuns; a missão e o capítulo 2
    check('recursos da vila: só comuns (o tutorial sempre acha Galhos de Pinho e Minério de Cobre)', c.resources.vila.rarities && c.resources.vila.rarities.comum > 0 && G.JOB_RARITY_IDS.filter((r) => r !== 'comum').every((r) => !c.resources.vila.rarities[r]));
    const q = c.quests.oficina_barco, cap2 = c.quests.cap2_rio;
    const types = q ? q.steps.map((st) => st.goal.type).join() : '';
    check('missão-tutorial O Barco de Madeira: coletar com machado e picareta, aprender a receita, fabricar na bancada e entregar o casco', types === 'collect,collect,learn,craft,talk' && q.rewards.items.sl_barco === 1
      && q.steps[0].goal.item === 'r_galhos_1' && q.steps[1].goal.item === 'r_minerio_1' && q.steps[3].goal.recipe === 'casco_barco');
    // (v0.44, pedido do dono do jogo: "a missão do barco deveria ser obrigatória logo no segundo mapa") o capítulo 2
    // pede o barco logo depois do Mateo, antes dos peixes presos na água funda; e de novo antes da Dama (passa sozinha)
    const iq = cap2.steps.findIndex((st) => st.goal.type === 'quest'), ib = cap2.steps.findIndex((st) => st.goal.boss === 'dama_das_aguas');
    const ifish = cap2.steps.findIndex((st) => st.goal.type === 'docilize' && st.goal.family === 'fish');
    check('... e o capítulo 2 começa pelo barco (logo depois do Mateo), antes do peixe e da Dama das Águas', iq === 1 && cap2.steps[0].goal.npc === 'jonas' && cap2.steps[iq].goal.quest === 'oficina_barco'
      && ifish === iq + 1 && ib > ifish && cap2.steps[ib - 1].goal.type === 'quest' && cap2.steps[ib - 1].goal.quest === 'oficina_barco');
    check('dica do barco no tutorial', !!G.TIPS.barco);
    // montar é um toque só (v0.32.1): o botão da montaria no mapa e Montar numa sela da Bolsa (equipar já monta)
    const ids = Object.keys(G.TIPS), tipMount = G.TIPS.montaria;
    check('dica da montaria: aponta o botão do mapa e vem antes da do barco (que espera por ela)', !!tipMount && tipMount.target === '.wh-mount-btn:not(.hidden)'
      && ids.indexOf('montaria') < ids.indexOf('barco') && G.TIPS.barco.after === 'montaria');
    const old = /Profissões › Equipamento|monte para valer|Bolsa › Equipar|Equipe como sela|Equipe o barco/;
    const oficina = JSON.stringify(c.dialogues.oficina || {});
    check('tutorial, falas e a ficha do barco sem o caminho antigo (equipar numa tela e montar em outra)', !old.test(tipMount.text + G.TIPS.barco.text + G.ITEMS.sl_barco.desc) && !old.test(oficina)
      && /botão da montaria/.test(oficina) && /botão da montaria/.test(G.ITEMS.sl_barco.desc));
    const wv = fs.readFileSync(path.join(ROOT, 'js/worldview.js'), 'utf8'), bag = fs.readFileSync(path.join(ROOT, 'js/systems.js'), 'utf8');
    check('o mapa tem o botão da montaria (monta e desce) e o joystick não fica em cima dele', /wh-mount-btn/.test(wv) && /mountTap\(\)/.test(wv) && /h\.chatBtn, h\.mountBtn/.test(wv));
    // (v0.45: a Bolsa em grade; o botão Montar fica no cartão da sela)
    check('na Bolsa, a sela tem Montar (equipa e monta) e a sela em uso tem Descer/Montar', /kind === 'saddle'\) return el\('button'[^\n]*rideSaddle/.test(bag) && /jobs\.mount', \{ on: !g\.mounted \}/.test(bag));
  }
}

section('Ícones dos itens (v0.30): todo item, poção, oferta, cosmético e moeda tem o seu');
{
  // js/itemicons.js é só da tela: o desenho (pixels) é conferido aqui, sem canvas
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js/itemicons.js'), 'utf8'), { filename: 'js/itemicons.js' });
  const letters = new Set('abcdefghi'.split('').concat(Object.keys(ItemIcons.FIXED)));
  const badTpl = [];
  for (const [name, def] of Object.entries(ItemIcons.TPL)) {
    const L = ItemIcons.layerPixels(name);
    const chars = L.rows.join('').replace(/\./g, '');
    if (!L.rows.length || L.w > 16 || L.h > 16 || L.x < 0 || L.y < 0 || L.x + L.w > 16 || L.y + L.h > 16 || [...chars].some((ch) => !letters.has(ch)) || !chars.length) badTpl.push(name);
    void def;
  }
  check('todo modelo de ícone cabe em 16x16 e só usa cores conhecidas', !badTpl.length, badTpl.join(', '));
  const refs = ITEM_IDS.slice().concat(POTION_IDS.map((id) => 'p:' + id), CRYSTAL_SHOP_IDS.map((id) => 'cs:' + id), COSMETIC_IDS.map((id) => 'cos:' + id),
    JOB_IDS.map((id) => 'job:' + id), ['gold', 'crystals', 'dna', 'energy', 'xp', 'title', 'pass']);
  const missing = [], generic = [], faint = [];
  for (const ref of refs) {
    const sp = ItemIcons.spec(ref);
    if (!sp || !sp.t.length || sp.t.some((t) => !ItemIcons.TPL[t])) { missing.push(ref); continue; }
    // a caixinha de presente é só para item de história sem desenho próprio
    if (sp.t[0] === 'box' && !(ITEMS[ref] && ITEMS[ref].kind === 'quest')) generic.push(ref);
    if (ItemIcons.pixels(sp).filter(Boolean).length < 30) faint.push(ref);
  }
  check('todo item (' + ITEM_IDS.length + '), poção, oferta da Loja de Cristais, cosmético, profissão e moeda tem ícone', !missing.length, missing.join(', '));
  check('... com desenho próprio (nada cai no ícone genérico)', !generic.length, generic.slice(0, 12).join(', '));
  check('... e visível (bastante pixel pintado)', !faint.length, faint.slice(0, 12).join(', '));
  // cada categoria de recurso tem o seu desenho; dentro dela, o nível muda a cor (metal, madeira, gema, peixe...)
  const catTpl = {};
  for (const cat of RES_CAT_IDS) catTpl[cat] = ItemIcons.spec(resId(cat, 1)).t[0];
  const sameCat = RES_CAT_IDS.filter((c) => !['minLend', 'madLend', 'fazLend', 'cacLend', 'pesLend'].includes(c))
    .filter((c, i, all) => all.some((o) => o !== c && catTpl[o] === catTpl[c] && RES_CATS[o].job === RES_CATS[c].job));
  check('recursos: cada categoria da mesma profissão tem um desenho diferente', !sameCat.length, sameCat.join(', '));
  const flat = ['minerio', 'gema', 'galhos', 'peixe', 'flor'].filter((cat) => new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((lv) => ItemIcons.spec(resId(cat, lv)).a)).size < 8);
  check('... e o nível muda a cor (metal, gema, madeira, peixe, flor)', !flat.length, flat.join(', '));
  check('raridade no ícone: recurso pela raridade dele, obra-prima lendária, receita rara marcada', ItemIcons.rarityOf('r_gema_3') === 'raro' && ItemIcons.rarityOf('r_pesLend_1') === 'lendario'
    && ItemIcons.rarityOf('j_colar_vinculo') === 'lendario' && ItemIcons.rarityOf('rc_colar_1') === 'raro' && ItemIcons.rarityOf('rc_anel_1') === null);
  check('receita = o que ela faz + o pergaminho', ItemIcons.spec('rc_anel_3').t.join() === ItemIcons.spec('j_anel_3').t.concat(['scrollSm']).join()
    && ItemIcons.spec('rc_pocao_serene_3').t.includes('scrollSm') && ItemIcons.spec('rc_pocao_serene_3').a === POTIONS.serene.color);
  // itens da história (conteudo/itens.json): carta, coleira, fragmentos, página
  const story = JSON.parse(fs.readFileSync(path.join(ROOT, 'conteudo/itens.json'), 'utf8'));
  const storyItems = story.items || story;
  const storyBox = Object.entries(storyItems).filter(([id, d]) => ItemIcons.spec(Object.assign({ id }, d)).t[0] === 'box').map(([id]) => id);
  check('itens de história com desenho próprio (carta, coleira, fragmentos, página)', !storyBox.length, storyBox.join(', '));
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check('index.html carrega js/itemicons.js depois dos dados e antes de js/ui.js', idx.indexOf('js/data/jobs.js') > 0 && idx.indexOf('js/itemicons.js') > idx.indexOf('js/data/jobs.js') && idx.indexOf('js/ui.js') > idx.indexOf('js/itemicons.js'));
  // as telas de itens usam os ícones (nada das bolinhas de cor de antes)
  const scr = ['js/systems.js', 'js/jobs.js', 'js/game.js', 'js/social.js'].map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  check('as telas usam os ícones (bolsa, lojas, Oficina, Mercado, troca, prêmios), nada de bolinha de cor', !/potion-dot|item-dot/.test(scr));
}

section('Festival da Pesca (v0.31): o mini game do Stardew Valley, determinístico');
{
  const src = fs.readFileSync(path.join(ROOT, 'js/data/events.js'), 'utf8');
  const bad = src.match(/Math\.(sin|cos|tan|asin|acos|atan|atan2|exp|expm1|log|log2|log10|log1p|pow|hypot|cbrt|sinh|cosh|tanh|random)\b/g);
  check('o mini game só usa matemática determinística (sem Math.sin/cos/random...)', !bad, bad ? [...new Set(bad)].join(', ') : '');
  const F = FISH_GAME;
  // v0.41 (pedido do dono do jogo): bem mais fácil que o original (barra maior, peixe mais calmo, medida mais generosa);
  // v0.49 ("ficou fácil demais"): a barra cresce devagar com o nível e a luta dura um pouco mais
  check('física do original (gravidade 0,25, 0,6 com o peixe dentro, quique de 2/3, área 568) e a barra da v0.49: 150 + 3 por nível',
    fishBarSize(0) === 150 && fishBarSize(1) === 153 && fishBarSize(10) === 180 && F.gravity === 0.25 && F.inBarDamp === 0.6 && Math.abs(F.bounce - 2 / 3) < 1e-12 && F.height === 568 && F.fishMax === 532);
  check('... peixe com metade da dificuldade; medida começa em 0,3, +0,0035 com o peixe na barra e -0,002 fora; baú +0,02/-0,008; 1,2 s fora = -1 cm', F.diffMult === 0.5 && F.catchStart === 0.3 && F.catchIn === 0.0035 && F.catchOut === 0.002
    && F.treasureIn === 0.02 && F.treasureOut === 0.008 && F.sizeTicks === 72 && FISH_TPS === 60);
  // piloto que joga bem (segura quando o peixe está acima do meio da barra) e o que não toca nunca
  const play = (sess, ctl) => {
    const g = fishGame(sess), toggles = [];
    let last = false;
    while (!g.done) { const want = ctl(g); if (want !== last) { toggles.push(g.t); last = want; } g.step(want); }
    return { g, toggles };
  };
  // (v0.41: o primeiro toque fisga; o piloto toca logo no começo)
  const auto = (g) => { const c = g.pos + 24, mid = g.bar + g.barH / 2; return g.t < 4 || c < mid - 4 || (c < mid + 10 && g.barSpeed > 1.2); };
  const sessOf = (fish, seed, lv = 4, treasure = false) => ({ seed, fish, frac: (seed % 1000) / 1000, treasure, lv });
  // o servidor joga de novo com os toques: mesmo resultado; e um "aparelho" com o arquivo carregado à parte também
  const dev = vm.createContext({ console });
  vm.runInContext('var ITEMS = {}; var ITEM_IDS = [];', dev);
  for (const f of ['js/util.js', 'js/data/events.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), dev, { filename: f });
  const devRun = vm.runInContext('fishGameRun', dev);
  let same = 0, total = 0, firstDiff = '';
  for (let i = 0; i < 36; i++) {
    const rng = makeRng(777 + i);
    const sess = sessOf(FISH_IDS[i % FISH_IDS.length], 1000 + i * 7919, rng.int(0, 10), rng() < 0.5);
    // toques aleatórios (e alguns do piloto)
    let toggles;
    if (i % 2) { toggles = []; let t = 0; while (t < 2000) { t += rng.int(1, 40); toggles.push(t); } }
    else toggles = play(sess, auto).toggles;
    const a = fishGameRun(sess, toggles), b = fishGameRun(sess, toggles), c = devRun(JSON.parse(JSON.stringify(sess)), toggles.slice());
    total++;
    if (JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(a) === JSON.stringify(c)) same++;
    else if (!firstDiff) firstDiff = sess.fish + ' ' + JSON.stringify(a) + ' x ' + JSON.stringify(c);
  }
  check('36 pescarias: a mesma sessão e os mesmos toques dão o mesmo resultado (servidor, de novo e no "aparelho")', same === total, same + '/' + total + ' ' + firstDiff);
  // o que o piloto joga ao vivo é o que o servidor confere com os toques
  const live = play(sessOf('carpa', 4242), auto), replay = fishGameRun(sessOf('carpa', 4242), live.toggles);
  check('o jogo ao vivo e o replay dos toques terminam iguais (pegou, quadros, tamanho, perfeito)', live.g.caught === replay.caught && live.g.t === replay.ticks && live.g.size === replay.size && live.g.perfect === replay.perfect);
  const rate = (ids, ctl, lv) => {
    let ok = 0, n = 0;
    for (const id of ids) for (let k = 0; k < 12; k++) { n++; if (play(sessOf(id, 50 + k * 131, lv), ctl).g.caught) ok++; }
    return ok / n;
  };
  const easy = FISH_IDS.filter((id) => FISH_SPECIES[id].rar === 'comum'), hard = FISH_IDS.filter((id) => FISH_SPECIES[id].diff >= 70);
  const easyAuto = rate(easy, auto, 4), hardNone = rate(hard, () => false, 4);
  check('jogando bem, os comuns quase sempre saem (' + Math.round(easyAuto * 100) + '%)', easyAuto >= 0.95);
  check('sem tocar na tela nenhum peixe sai: o primeiro toque fisga (' + Math.round(hardNone * 100) + '% dos difíceis pegos)', hardNone === 0 && rate(easy, () => false, 10) === 0);
  // v0.41: um piloto "de celular", que vê o peixe com 1/3 de segundo de atraso e erra a altura (como uma pessoa
  // tocando); antes da v0.41 não pegava nem os comuns e na v0.41 pegava 100% de tudo do Pescador 4 em diante
  const phone = (seed) => {
    const rng = makeRng(seed), hist = [];
    return (g) => {
      hist.push({ pos: g.pos, bar: g.bar, barH: g.barH, sp: g.barSpeed });
      const s = hist[Math.max(0, hist.length - 21)], c = s.pos + 24 + (rng() - 0.5) * 80, mid = s.bar + s.barH / 2;
      return g.t < 4 || c < mid - 4 || (c < mid + 10 && s.sp > 1.2);
    };
  };
  const rateRar = (rar, lv) => {
    let ok = 0, n = 0;
    for (const id of FISH_IDS.filter((x) => FISH_SPECIES[x].rar === rar)) for (let k = 0; k < 10; k++) { n++; if (play(sessOf(id, 333 + k * 977, lv), phone(k + 1)).g.caught) ok++; }
    return ok / n;
  };
  // v0.49 (pedido do dono do jogo: "ficou fácil demais, temos que achar um equilíbrio melhor"): o meio-termo
  const ph = { c1: rateRar('comum', 1), i1: rateRar('incomum', 1), r1: rateRar('raro', 1), l1: rateRar('lendario', 1), r4: rateRar('raro', 4), l4: rateRar('lendario', 4),
    i10: rateRar('incomum', 10), r10: rateRar('raro', 10), l10: rateRar('lendario', 10) };
  check('jogando no celular (com atraso), Pescador 1: comuns quase sempre, a maioria dos incomuns, cerca de metade dos raros e quase nenhum lendário',
    ph.c1 >= 0.9 && ph.i1 >= 0.6 && ph.i1 <= 0.95 && ph.r1 >= 0.35 && ph.r1 <= 0.75 && ph.l1 <= 0.2, JSON.stringify(ph));
  check('... nem fácil demais: no Pescador 4 ainda escapam raros e lendários (na v0.41, 100% de tudo)', ph.r4 < 0.9 && ph.l4 < 0.5, JSON.stringify(ph));
  check('... e subir Pescador ajuda: no 10, a maioria dos raros e parte dos lendários', ph.i10 >= 0.85 && ph.r10 >= 0.6 && ph.l10 >= 0.3 && ph.l10 > ph.l1 && ph.r10 >= ph.r1, JSON.stringify(ph));
  const fast = play(sessOf('lambari', 99), () => false);
  check('pegar leva pelo menos (1 - 0,3) / 0,0035 = 200 quadros (~3,3 s)', !fast.g.caught || fast.g.t >= 200);
  // fora da barra o peixe perde tamanho; perfeito sobe a qualidade; pontos pela espécie x qualidade + tesouro
  const g0 = fishGame(sessOf('espada', 7, 0)), size0 = g0.size;
  let outTicks = 0;
  while (!g0.done && outTicks < 100) { g0.step(true); if (!g0.inBar) outTicks++; }
  check('fora da barra o peixe encolhe 1 cm a cada ' + FISH_GAME.sizeTicks + ' quadros', outTicks < 100 || g0.size < size0);
  const pts = (q, tr) => fishPoints('koi', { caught: true, quality: q, treasure: tr });
  check('pontos: base da espécie x Normal 1 / Prata 1,25 / Ouro 1,5 / Irídio 2, +25 do tesouro', pts(0).total === 80 && pts(1).total === 100 && pts(2).total === 120 && pts(3).total === 160 && pts(0, true).total === 105
    && fishPoints('koi', { caught: false, quality: 3, treasure: true }).total === 0);
  check('toques inválidos são recusados (fora de ordem, repetidos, não inteiros, demais, depois do fim)', fishTogglesOk([0, 5, 9]) && !fishTogglesOk([5, 5]) && !fishTogglesOk([9, 3]) && !fishTogglesOk([1.5])
    && !fishTogglesOk([F.maxTicks + 1]) && !fishTogglesOk(Array.from({ length: F.maxToggles + 1 }, (_, i) => i)) && !fishTogglesOk('1,2'));
  // espécies, raridades e a fisgada
  const rars = new Set(FISH_IDS.map((id) => FISH_SPECIES[id].rar));
  check('12 espécies, de todas as raridades, cada uma com jeito, tamanho e pontos', FISH_IDS.length === 12 && JOB_RARITY_IDS.every((r) => rars.has(r))
    && FISH_IDS.every((id) => { const sp = FISH_SPECIES[id]; return FISH_MOTIONS.includes(sp.motion) && sp.size[0] > 0 && sp.size[1] > sp.size[0] && sp.pts > 0 && sp.diff > 0; }));
  check('as mais raras são as mais difíceis e as que valem mais', JOB_RARITY_IDS.every((r, i) => i === 0 || Math.min(...FISH_IDS.filter((id) => FISH_SPECIES[id].rar === r).map((id) => FISH_SPECIES[id].pts))
    > Math.max(...FISH_IDS.filter((id) => FISH_SPECIES[id].rar === JOB_RARITY_IDS[i - 1]).map((id) => FISH_SPECIES[id].pts))));
  const bites = {};
  const br = makeRng(5);
  for (let i = 0; i < 4000; i++) { const r = fishRoll(br); bites[FISH_SPECIES[r.fish].rar] = (bites[FISH_SPECIES[r.fish].rar] || 0) + 1; }
  check('a fisgada sorteia pela raridade (comum mais, lendário raro)', bites.comum > bites.incomum && bites.incomum > bites.raro && bites.raro > bites.epico && bites.epico > (bites.lendario || 0) && bites.lendario > 0);
  // a minhoca, os prêmios e as montarias novas
  const w = ITEMS.minhoca_dourada;
  check('Minhoca Dourada: item de evento, presa à conta e sem venda', w && w.kind === 'event' && w.bound && !w.sell);
  const saddles = ITEM_IDS.filter((id) => ITEMS[id].kind === 'saddle');
  const gf = ITEMS.sl_grande_fenix, dama = ITEMS.sl_dama, rc = JOB_RECIPES.sela_dama, sk = ITEMS.sk_mestre_pescador;
  check('Grande Fênix: sela exclusiva do passe, voa e é a mais rápida do jogo, presa à conta', gf && gf.exclusive === 'pass' && gf.bound && gf.mount.fly && gf.mount.model === 'grandeFenix'
    && saddles.every((id) => id === 'sl_grande_fenix' || (ITEMS[id].fx.moveSpeed || 0) < gf.fx.moveSpeed));
  check('Dama das Águas: sela que nada, receita do Domador nível 1 só com ingredientes de nível 1 (sem requisito), tudo preso à conta', dama && dama.mount.swim && dama.bound && rc && rc.lv === 1 && rc.event
    && Object.keys(rc.cost).every((id) => ITEMS[id].lv === 1) && ITEMS.rc_sela_dama.bound && !ITEMS.rc_sela_dama.sell && !JOB_SHOP_IDS.includes('rc_sela_dama'));
  check('Traje do Mestre Pescador: colete e chapéu de pescador (só de skin), com bônus de coleta', sk && sk.bound && AVATAR_OPTIONS.outfit[sk.look.outfit] === 'colete' && AVATAR_OPTIONS.hat[sk.look.hat] === 'pescador'
    && !validLook(Object.assign({}, DEFAULT_LOOK, { outfit: sk.look.outfit })) && !validLook(Object.assign({}, DEFAULT_LOOK, { hat: sk.look.hat })) && validLook(Object.assign({}, DEFAULT_LOOK, { outfit: sk.look.outfit, hat: sk.look.hat }), true) && sk.fx.gatherSpeed > 0);
  const rd = fs.readFileSync(path.join(ROOT, 'conteudo/eventos.json'), 'utf8'), ev = JSON.parse(rd).eventos.festival_pesca;
  const last = ev.tiers[ev.tiers.length - 1];
  check('no nível final: o traje de pescador e a receita da Dama das Águas', last.free.items.sk_mestre_pescador === 1 && last.free.items.rc_sela_dama === 1);
  const pass = JSON.parse(fs.readFileSync(path.join(ROOT, 'conteudo/passe.json'), 'utf8'));
  check('o prêmio premium do nível 1 do passe é a Grande Fênix', pass.tiers[0].premium.items && pass.tiers[0].premium.items.sl_grande_fenix === 1);
  // a tela: o menu do canto (4 botões), o joystick nas configurações e a música do festival
  const wv = fs.readFileSync(path.join(ROOT, 'js/worldview.js'), 'utf8'), au = fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8');
  check('no mapa, os Eventos têm o botão deles (v0.50.1: o menu do canto saiu, o balão do canto virou o do chat, que tem os emotes e as conversas)',
    /class: 'wh-btn wh-events-btn', 'aria-label': 'Eventos', onclick: \(\) => Screens\.events\(\)/.test(wv) && !/\['emote', 'Emotes'/.test(wv) && !/\['log', 'Log'/.test(wv) && /emotePicker\(\)/.test(fs.readFileSync(path.join(ROOT, 'js/chat.js'), 'utf8')));
  check('música animada do festival', /festival: \{ bpm: \d+/.test(au));
}

section('Joystick (v0.31.1): ligado desde o começo, no lugar que o jogador escolher');
{
  const wv = fs.readFileSync(path.join(ROOT, 'js/worldview.js'), 'utf8'), au = fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8');
  const sy = fs.readFileSync(path.join(ROOT, 'js/systems.js'), 'utf8'), css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  check('ligado por padrão, também para quem guardou as preferências antes (com ele desligado)', /joystick: true, joyPos: null, joyV: 1/.test(au) && /saved\.joyV !== 1/.test(au) && /this\.joyTick\(\);\s+\/\/ antes de andar/.test(wv));
  check('sem escolha: no centro do pé do mapa, alinhado com a aba Diário', /joyDefault\(area\)/.test(wv) && /button\[aria-label="Diário"\]/.test(wv) && /y: area\.height - this\.JOY_GAP - this\.JOY_SIZE \/ 2/.test(wv));
  check('editor no próprio mapa: arrastar ou tocar, Esquerda/Centro/Direita, Cancelar e Pronto (guarda no aparelho)', /joyEdit\(\) \{/.test(wv) && /preset\('left'\)/.test(wv) && /preset\('center'\)/.test(wv) && /preset\('right'\)/.test(wv)
    && /joyEditEnd\(false\)/.test(wv) && /Settings\.set\('joyPos', ed\.pos\)/.test(wv) && /e\.key === 'Escape'\) this\.joyEditEnd\(false\)/.test(wv));
  check('nunca sai do mapa nem cobre os botões do canto (chat e montaria), o alto da tela, a Loja (v0.47) e os Eventos (v0.50.1)', /joyFit\(area, x, y\)/.test(wv) && /\[h\.chatBtn, h\.mountBtn, h\.mapName, h\.quest, h\.party, h\.channel, h\.net, h\.shopBtn, h\.offerBtn, h\.eventsBtn\]/.test(wv));
  check('Configurações: ligar o joystick já abre o editor, e "Mudar posição" também', /if \(on\) Screens\.joyPlace\(\)/.test(sy) && /'Mudar posição'/.test(sy) && /WorldView\.pendingJoyEdit = true/.test(sy));
  check('as últimas falas do chat não ficam embaixo do joystick (mais estreitas ou mais altas) e os botões do canto ficam por cima dele', /--joy-lift/.test(css) && /--joy-chat-w/.test(css) && /\.wh-bottom \{[^}]*z-index: 3/.test(css) && /\.wh-joy \{[^}]*z-index: 2/.test(css));
  const T = require('../server/shared').loadShared().TIPS.mundo;
  check('a primeira dica do mapa mostra o joystick', T.target === '.wh-joy:not(.hidden)' && /joystick/.test(T.text) && /Configurações/.test(T.text));
}

section('Personagem: aparência');
{
  check('aparência padrão é válida', validLook(DEFAULT_LOOK));
  check('aparência sorteada é válida', [1, 2, 3, 99999].every((sd) => validLook(lookFromSeed(sd))));
  check('valor fora da lista é inválido', !validLook(Object.assign({}, DEFAULT_LOOK, { hair: AVATAR_OPTIONS.hair.length })));
  check('campo faltando ou a mais é inválido', !validLook({ skin: 0 }) && !validLook(Object.assign({ x: 1 }, DEFAULT_LOOK)));
  check('valor não inteiro é inválido', !validLook(Object.assign({}, DEFAULT_LOOK, { skin: 1.5 })));
}

section('Cliente do mundo só pede (não decide)');
{
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const src = read('js/world.js') + read('js/worldview.js') + read('js/social.js') + read('js/chat.js') + read('js/systems.js') + read('js/jobs.js');
  const gen = src.match(/\b(generateMonster|generateWild|addXp|docilityChance)\s*\(/g);
  check('o cliente do mundo não gera monstros nem dá XP', !gen, gen ? [...new Set(gen)].join(', ') : '');
  // caminhos: só a previsão do próprio passo (v0.33, World.predict), que o caminho do servidor substitui (World.syncMe)
  const fp = src.match(/\bfindPath\s*\(/g) || [];
  check('o cliente só calcula caminho para prever o próprio passo (World.predict; o do servidor substitui: syncMe)',
    fp.length === 1 && /predict\(tx, ty\) \{[^}]*PathFind\.findPath\(/.test(read('js/world.js')) && /if \(m\.id === this\.meId\) \{ if \(m\.p\) this\.syncMe\(m\.p, m\.n\); else this\.freeFix\(m\); \}/.test(read('js/world.js')), fp.length + ' chamadas');
  const REQ = ['go', 'stk', 'engage', 'say', 'emote', 'channel', 'idle', 'ping', 'hello', 'whisper', 'boss', 'party', 'trade', 'duel', 'gather'];
  const sent = [...src.matchAll(/send(?:Path)?\(\{\s*t:\s*'([a-z]+)/g)].map((m) => m[1]);
  check('o cliente só envia pedidos ao mundo (' + REQ.join(', ') + ')', sent.length > 0 && sent.every((t) => REQ.includes(t)), [...new Set(sent)].join(', '));
  const html = read('index.html');
  check('conteúdo do mundo não é carregado pela página (vem do servidor)', !/conteudo\//.test(html));
}

section('Previsão do próprio passo (v0.33): anda na hora e segue o caminho do servidor');
{
  // o mundo do aparelho (js/world.js) num contexto próprio, sem rede: o relógio e o envio são do teste
  let clock = 1000;
  const sent = [];
  const ctx = vm.createContext({ console, Math, performance: { now: () => clock }, WorldArt: { objectsOf: () => [] }, Avatar: { dirOf: () => 's' } });
  for (const f of ['js/util.js', 'js/data/world.js', 'js/path.js', 'js/world.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  vm.runInContext('var JOB_MAX = 10;', ctx);
  const W = vm.runInContext('World', ctx);
  W.send = (m) => { sent.push(m); return true; };
  // 12x8 de grama com uma pedra no meio da linha 3, um NPC fixo e um que só alguns veem (pass)
  const map = { id: 't', name: 'Teste', width: 12, height: 8, ground: Array(8).fill('g'.repeat(12)), objects: [['rock', 5, 3]],
    npcs: [{ id: 'a', name: 'A', x: 2, y: 6 }, { id: 'b', name: 'B', x: 3, y: 6, pass: true }], portals: [] };
  W.handle({ t: 'map', map, channel: 1, channels: 1, you: 'p1', me: { id: 'p1', name: 'Eu', look: {}, x: 1, y: 3 }, players: [], monsters: [], bosses: [], nodes: [], chat: [] });
  const me = () => W.me();
  check('grade do aparelho: pedra e NPC fixo bloqueiam; NPC que só alguns veem não (como no servidor)', !W.isWalkable(5, 3) && !W.isWalkable(2, 6) && W.isWalkable(3, 6));
  W.go(9, 3);
  const g1 = sent[sent.length - 1], p1 = me().path;
  check('o pedido leva o número (n) e o personagem já tem caminho antes da resposta', g1.t === 'go' && g1.n === 1 && !!p1 && p1[0][0] === 1 && p1[p1.length - 1][0] === 9);
  check('a previsão contorna a pedra (o mesmo A* do servidor)', !!p1 && !p1.some(([x, y]) => x === 5 && y === 3));
  W.update(0.4);
  const x1 = me().x;
  check('andou na hora (sem esperar o servidor)', x1 > 1.5);
  // o servidor responde com o mesmo caminho (começando de onde estava): segue da mesma célula, sem voltar
  W.handle({ t: 'mv', id: 'p1', p: p1.map((c) => c.slice()), n: 1 });
  check('resposta igual: continua de onde está (sem voltar nem pular)', me().x === x1 && me().k >= 1 && W.seqAck === 1);
  // dois pedidos: a resposta do primeiro (mais velha) fica de lado; a do segundo vale
  W.go(9, 6);
  const p2 = me().path.map((c) => c.join(',')).join(' ');
  W.handle({ t: 'mv', id: 'p1', p: [[2, 3], [3, 3], [4, 2]], n: 1 });
  check('resposta a um pedido já trocado por outro é ignorada', me().path.map((c) => c.join(',')).join(' ') === p2);
  W.handle({ t: 'mv', id: 'p1', p: [[3, 3], [4, 2], [5, 2]], n: 2 });
  check('o servidor manda outro caminho (ou recusa e manda onde está): a tela vai para lá', me().path[me().path.length - 1].join() === '5,2' && W.seqAck === 2);
  // caminho que o servidor manda sozinho (sem número) com um pedido sem resposta: espera a resposta (até 1,5 s)
  W.go(1, 1);
  W.handle({ t: 'mv', id: 'p1', p: [[7, 7]] });
  check('caminho sem número enquanto o último pedido não foi respondido: fica de lado', me().path[me().path.length - 1].join() === '1,1');
  clock += 2000;
  W.handle({ t: 'mv', id: 'p1', p: [[10, 7]] });
  check('sem resposta por 1,5 s: vale o que o servidor manda (longe: vai direto)', me().x === 10 && me().y === 7);
  // voando (sela que voa): por cima da pedra, em linha reta
  W.handle({ t: '+', id: 'p1', name: 'Eu', look: {}, x: 10, y: 7, fl: true, sw: true });
  W.handle({ t: 'mv', id: 'p1', p: [[1, 3]] });
  me().x = 1; me().y = 3; me().path = null;
  check('montaria que voa: a pedra deixa de bloquear (o NPC fixo continua)', W.isWalkable(5, 3) && !W.isWalkable(2, 6));
  W.go(9, 3);
  check('voando, a previsão passa por cima da pedra em linha reta', me().path.length === 9 && me().path.some(([x, y]) => x === 5 && y === 3));
  // o servidor passa o mesmo A* (js/path.js) ao mundo: o caminho do aparelho é o do servidor
  const SP = require('../server/path');
  const walk = (x, y) => x >= 0 && y >= 0 && x < 12 && y < 8 && !(x === 5 && y === 3) && !(x === 2 && y === 6);
  check('o servidor usa o mesmo A* do aparelho (js/path.js)', JSON.stringify(SP.findPath(12, 8, walk, 1, 3, 9, 3)) === JSON.stringify(p1));
}

section('Analógico livre (v0.45): na direção exata do dedo, na mesma velocidade em qualquer direção');
{
  // a conta compartilhada (js/data/world.js): o servidor dá os mesmos passos
  const open = () => true;
  const step = WORLD_SPEED * FREE_TICK / 1000;
  const lens = FREE_DIRS.map((v, d) => { const q = freeMove(10, 10, d, WORLD_SPEED, open); return Math.hypot(q[0] - 10, q[1] - 10); });
  check(FREE_DIR_N + ' direções, todas na mesma velocidade (reto e diagonal iguais)', FREE_DIR_N >= 32 && lens.every((l) => Math.abs(l - step) < 1e-12));
  check('a direção do dedo: leste 0, sul ' + FREE_DIR_N / 4 + ', oeste ' + FREE_DIR_N / 2 + ', norte ' + FREE_DIR_N * 3 / 4 + ' (y para baixo)', freeDirOf(1, 0) === 0 && freeDirOf(0, 1) === FREE_DIR_N / 4
    && freeDirOf(-1, 0) === FREE_DIR_N / 2 && freeDirOf(0, -1) === FREE_DIR_N * 3 / 4 && freeDirOf(1, 1) === FREE_DIR_N / 8);
  const src = fs.readFileSync(path.join(ROOT, 'js/data/world.js'), 'utf8');
  const fm = src.slice(src.indexOf('const FREE_DIRS'), src.indexOf('function freeMove') + 600);
  check('a conta não usa Math.sin/cos/atan2 (igual em qualquer navegador e no servidor)', !/Math\.(sin|cos|atan2|hypot|exp)\(/.test(fm));
  // parede em x = 5: andando para o leste para antes dela; na diagonal, desliza ao longo dela
  const wallX = (x, y) => x < 5;
  let q = [3, 3];
  for (let i = 0; i < 100; i++) q = freeMove(q[0], q[1], 0, WORLD_SPEED, wallX);
  check('encostando na parede, para antes dela (a célula arredondada nunca é a da parede)', Math.round(q[0]) === 4 && q[0] < 4.5 && q[1] === 3);
  let r = [3, 3];
  for (let i = 0; i < 100; i++) r = freeMove(r[0], r[1], 4, WORLD_SPEED, wallX);
  check('na diagonal contra a parede: desliza ao longo dela', Math.round(r[0]) === 4 && r[1] > 5);
  // quina: não passa pelo canto entre duas células bloqueadas
  const corner = (x, y) => !((x === 6 && y === 5) || (x === 5 && y === 6));
  let c = [5, 5];
  for (let i = 0; i < 60; i++) c = freeMove(c[0], c[1], FREE_DIR_N / 8, WORLD_SPEED, corner);
  check('não corta a quina de dois obstáculos na diagonal', Math.round(c[0]) === 5 && Math.round(c[1]) === 5);

  // o aparelho: o mundo (js/world.js) num contexto próprio, sem rede; o relógio e o envio são do teste
  let clock = 1000;
  const sent = [];
  const ctx = vm.createContext({ console, Math, performance: { now: () => clock }, WorldArt: { objectsOf: () => [] }, Avatar: { dirOf: () => 's' } });
  for (const f of ['js/util.js', 'js/data/world.js', 'js/path.js', 'js/world.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  vm.runInContext('var JOB_MAX = 10;', ctx);
  const W = vm.runInContext('World', ctx);
  W.send = (m) => { sent.push(JSON.parse(JSON.stringify(m))); return true; };
  W.status = 'online';
  const map = { id: 't', name: 'Teste', width: 30, height: 30, ground: Array(30).fill('g'.repeat(30)), objects: [['rock', 20, 10]], npcs: [], portals: [] };
  W.handle({ t: 'map', map, channel: 1, channels: 1, you: 'p1', me: { id: 'p1', name: 'Eu', look: {}, x: 10, y: 10 }, players: [{ id: 'p2', name: 'Outro', look: {}, x: 4, y: 4 }], monsters: [], bosses: [], nodes: [], chat: [] });
  const me = () => W.me();
  // anda 1 s numa direção (quadros de 16 ms) e devolve quanto andou
  const hold = (d, ms) => {
    const x0 = me().x, y0 = me().y;
    for (let t = 0; t < ms; t += 16) { W.stick(d); clock += 16; W.update(0.016); }
    return Math.hypot(me().x - x0, me().y - y0);
  };
  const east = hold(0, 1000);
  check('anda na hora (sem esperar o servidor), na velocidade de sempre', Math.abs(east - WORLD_SPEED) < 0.15, east.toFixed(3));
  const first = sent.find((m) => m.t === 'stk');
  check('manda os passos ao servidor ({ t: stk, n, k: [[direção, passos]], x, y }; de onde começou só no primeiro)', !!first && first.x0 === 10 && first.y0 === 10 && first.k[0][0] === 0 && first.n === 1
    && sent.filter((m) => m.t === 'stk').slice(1).every((m) => m.x0 === undefined));
  const stks = sent.filter((m) => m.t === 'stk');
  check('a cada ' + FREE_SEND + ' ms (sem inundar o servidor)', stks.length >= 8 && stks.length <= 12, stks.length + ' envios em 1 s');
  // o servidor dá os mesmos passos: refazendo a partir de onde começou, chega ao mesmo lugar
  let sx = first.x0, sy = first.y0;
  for (const m of stks) for (const [d, n] of m.k) for (let i = 0; i < n; i++) [sx, sy] = freeMove(sx, sy, d, WORLD_SPEED, () => true);
  check('o fim que o aparelho manda é o que o servidor calcula com os mesmos passos', Math.abs(sx - stks[stks.length - 1].x) < 1e-9 && Math.abs(sy - stks[stks.length - 1].y) < 1e-9);
  sent.length = 0;
  W.stick(-1);
  const stop = sent.find((m) => m.t === 'stk');
  const xs = me().x;
  clock += 200; W.update(0.2);
  check('soltar: manda na hora (end) e para onde está', !!stop && stop.end === 1 && Math.abs(me().x - xs) < step);
  // diagonal: a mesma velocidade (antes, 41% mais rápido)
  const diag = hold(FREE_DIR_N / 8, 1000);
  W.stick(-1);
  check('na diagonal, a mesma velocidade que reto', Math.abs(diag - east) < 0.12, diag.toFixed(3) + ' x ' + east.toFixed(3));
  // girando o dedo em círculo (uma volta a cada 2 s): o personagem faz o círculo e volta ao começo
  me().x = 12; me().y = 18;
  W.stick(-1); W.freeEnd();
  const cx0 = me().x, cy0 = me().y, pts = [];
  for (let t = 0; t < 2000; t += 16) {
    const a = 2 * Math.PI * t / 2000;
    W.stick(freeDirOf(Math.cos(a), Math.sin(a))); clock += 16; W.update(0.016);
    pts.push([me().x, me().y]);
  }
  W.stick(-1);
  const R = WORLD_SPEED * 2 / (2 * Math.PI), mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const rads = pts.map((p) => Math.hypot(p[0] - mx, p[1] - my));
  check('girando o dedo em círculo: fecha o círculo (volta ao começo)', Math.hypot(me().x - cx0, me().y - cy0) < 0.25, Math.hypot(me().x - cx0, me().y - cy0).toFixed(3) + ' células');
  check('... e é um círculo (raio de ' + R.toFixed(2) + ', sem cantos de octógono)', rads.every((d) => Math.abs(d - R) < 0.12), Math.min(...rads).toFixed(2) + ' a ' + Math.max(...rads).toFixed(2));
  // correção do servidor (cortou passos): refaz dali os passos mandados depois
  sent.length = 0;
  hold(0, 300);
  const ss = sent.filter((m) => m.t === 'stk');
  const before = me().x, simBefore = W.stk.sx;
  W.handle({ t: 'mv', id: 'p1', x: ss[0].x - 0.5, y: ss[0].y, a: 0, fix: ss[0].n });
  check('correção: refaz a partir de onde o servidor diz (a tela vai para lá aos poucos, sem pular)', Math.abs(W.stk.sx - (simBefore - 0.5)) < 1e-9 && Math.abs(me().x - before) < 0.05);
  W.handle({ t: 'mv', id: 'p1', x: 3, y: 3, a: 0, fix: ss[0].n - 50 });
  check('correção de um envio de antes destes passos: fica de lado', Math.abs(W.stk.sx - (simBefore - 0.5)) < 1e-9);
  // tocar para ir a um lugar (ou num NPC, monstro, recurso): primeiro manda o que faltava e para
  sent.length = 0;
  W.stick(0); clock += 50; W.update(0.05);
  W.go(25, 25);
  const iEnd = sent.findIndex((m) => m.t === 'stk' && m.end), iGo = sent.findIndex((m) => m.t === 'go');
  check('um pedido de caminho termina o analógico (manda os passos que faltavam antes do pedido)', iEnd >= 0 && iGo > iEnd && !W.stk && sent[iGo].n > sent[iEnd].n);
  check('... e o caminho previsto sai da célula em que o servidor o tem (a arredondada)', me().path && me().path[0][0] === Math.round(sent[iEnd].x) && me().path[0][1] === Math.round(sent[iEnd].y));
  W.handle({ t: 'mv', id: 'p1', p: [[1, 1], [2, 2]], n: sent[iEnd].n });
  check('a resposta ao último envio do analógico (mais velho que o pedido) fica de lado', me().path[me().path.length - 1].join() === '25,25');
  // segurando o dedo no meio de um caminho: começa de onde está (o resto do caminho fica para trás)
  clock += 300; W.update(0.3);
  const mid = [me().x, me().y];
  sent.length = 0;
  hold(FREE_DIR_N / 2, 100);
  const st0 = sent.find((m) => m.t === 'stk');
  check('no meio de um caminho: o analógico começa de onde o personagem está', !!st0 && Math.abs(st0.x0 - mid[0]) < 1e-9 && Math.abs(st0.y0 - mid[1]) < 1e-9 && !me().path);
  W.stick(-1);
  // outro jogador andando livre: continua na direção dele até o próximo envio e para onde o servidor diz
  W.handle({ t: 'mv', id: 'p2', x: 5, y: 5, a: -1 });
  const o = W.ents.get('p2');
  for (let i = 0; i < 60; i++) { clock += 16; W.update(0.016); }
  W.handle({ t: 'mv', id: 'p2', x: 5, y: 5, a: 0 });
  for (let i = 0; i < 6; i++) { clock += 16; W.update(0.016); }
  check('outro jogador andando livre: a tela continua o movimento (na direção dele) entre um envio e outro', o.x > 5.1 && o.x < 5.6 && Math.abs(o.y - 5) < 1e-6 && W.moving(o));
  W.handle({ t: 'mv', id: 'p2', x: 5.5, y: 5, a: -1 });
  for (let i = 0; i < 40; i++) { clock += 16; W.update(0.016); }
  check('... e quando ele para, fica onde o servidor diz', Math.abs(o.x - 5.5) < 0.01 && !o.fr);
  // as setas e o joystick usam a mesma direção (WorldView.joyTick a cada quadro, antes de andar)
  const wv = fs.readFileSync(path.join(ROOT, 'js/worldview.js'), 'utf8');
  check('joystick e setas: a direção exata vai para World.stick a cada quadro (zona morta no meio; janela aberta para)', /World\.stick\(j && !this\.joyEditing && !UI\._modals\.length \? freeDirOf\(j\.vx, j\.vy\) : -1\)/.test(wv)
    && !/JOY_AHEAD|joyTarget|joyStop/.test(wv) && /JOY_DEAD/.test(wv));
}

section('Caçada aos Soberanos na aba Eventos (v0.35): o banner de cada chefe');
{
  // js/huntart.js é só da tela: roda aqui com canvas de mentira (conta o que foi pintado e guarda onde ficou cada texto)
  const allCtx = [];
  const mkCtx = () => {
    const c = { n: 0, bad: 0, fillStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: false };
    allCtx.push(c);
    const num = (a) => { if (a.some((v) => typeof v === 'number' && !Number.isFinite(v))) c.bad++; };
    c.fillRect = (...a) => { num(a); c.n++; };
    c.drawImage = (img, ...a) => { num(a); c.n++; };
    c.moveTo = c.lineTo = (...a) => num(a);
    c.beginPath = c.closePath = c.clearRect = () => {};
    c.fill = () => { c.n++; };
    return c;
  };
  const box = vm.createContext({ console, document: { createElement: () => { const cv = { width: 0, height: 0 }; const g = mkCtx(); cv.getContext = () => g; return cv; } } });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/font.js'), 'utf8'), box, { filename: 'js/font.js' });
  vm.runInContext(`
    var FR = { canvas: document.createElement('canvas'), w: 60, h: 50, ax: 30, ay: 46, top: 4, bottom: 46, left: 6, right: 54 };
    var MonsterSprites = { frame: () => FR, get: () => FR, still: () => FR, pump: () => 0, flapPose: () => 'fly0', FLY: ['fly0', 'fly1'], POSES: { idle: {} } };
    var Models = { flies: (m) => !!m.fly, hovers: () => false, overlay: () => null, overlayGeo: () => null };
    function pxEllipse(ctx, cx, cy, rx) { ctx.fillRect(cx - rx, cy, rx * 2 + 1, 1); }
    var DRAWN = [];
    (function () { const d = PixelFont.draw; PixelFont.draw = function (ctx, text, x, y, color, o) { DRAWN.push({ text: String(text), x, y, small: !!(o && o.small) }); return d.apply(this, arguments); }; })();
  `, box);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/huntart.js'), 'utf8'), box, { filename: 'js/huntart.js' });
  const HA = vm.runInContext('HuntArt', box), PF = vm.runInContext('PixelFont', box);
  const bossDefs = JSON.parse(fs.readFileSync(path.join(ROOT, 'conteudo/bosses.json'), 'utf8'));
  const ids = Object.keys(bossDefs);
  const noScene = ids.filter((id) => !HA.THEMES[id]);
  check('cada chefe (' + ids.length + ', Soberanos e Bosses Globais) tem a sua cena no banner (HuntArt.THEMES)', !noScene.length, noScene.join(', '));
  const extra = Object.keys(HA.THEMES).filter((id) => !bossDefs[id]);
  check('... e nenhuma cena sobra (chefe que saiu)', !extra.length, extra.join(', '));
  const hex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  const badTheme = [];
  for (const [id, th] of Object.entries(HA.THEMES)) {
    const kinds = HA.KINDS, fx = th.fx || [];
    const ok = Array.isArray(th.sky) && th.sky.length >= 3 && th.sky.every(hex) && th.hz > 0.4 && th.hz < 0.8 && hex(th.accent)
      && th.orb && kinds.orb.includes(th.orb.kind) && (th.orb.kind === 'none' || (th.orb.x >= 0 && th.orb.x <= 1 && th.orb.c.every(hex)))
      && th.far.every(([k]) => kinds.far.includes(k)) && kinds.floor.includes(th.floor.kind) && th.floor.c.length === 4 && th.floor.c.every(hex)
      && (th.part || []).every((q) => kinds.part.includes(q.kind) && q.n > 0 && q.c.every(hex)) && fx.every((f) => kinds.fx.includes(f))
      && (!fx.includes('rays') || th.orb.kind !== 'none') && (!fx.includes('aurora') || (th.aurora || []).length === 2) && (!fx.includes('heat') || hex(th.heat));
    if (!ok) badTheme.push(id);
  }
  check('toda cena só usa camadas, chãos, partículas e efeitos que existem (e as cores que eles pedem)', !badTheme.length, badTheme.join(', '));
  const sigs = new Set(Object.values(HA.THEMES).map((th) => th.sky.join() + '|' + th.floor.kind + th.floor.c.join() + '|' + th.far.map((f) => f[0]).join()));
  check('as cenas não se repetem (céu, chão e paisagem de cada chefe)', sigs.size === Object.keys(HA.THEMES).length);
  // desenha o banner de cada chefe na largura mais estreita e numa larga, em vários instantes (o raio, as partículas)
  const H = 88, fails = [];
  for (const id of ids) {
    const d = bossDefs[id];
    for (const W of [160, 220]) {
      for (const t of [0, 1.3, 4.25, 9.7]) {
        for (const done of [false, true]) {
          const ctx = mkCtx();
          const sum = (k) => allCtx.reduce((a, c) => a + c[k], 0), n0 = sum('n'), b0 = sum('bad');
          vm.runInContext('DRAWN.length = 0', box);
          const hunt = { level: 90, done, boss: { id, name: d.name, type: d.type, mapName: 'Mapa', mon: { id: 'cacada_' + id, family: 'canine', size: 2.8, fly: id === 'furia_dos_ceus' } } };
          try { HA.banner(ctx, W, H, t, hunt); } catch (e) { fails.push(id + ' W' + W + ' t' + t + ': ' + e.message); continue; }
          const drawn = vm.runInContext('DRAWN.slice()', box);
          const out = drawn.filter((q) => q.x < 0 || q.y < 0 || q.x + PF.measure(q.text, 1, q.small) > W || q.y + (q.small ? 5 : 7) > H);
          const texts = drawn.map((q) => q.text).join(' ');
          const nameOk = d.name.toUpperCase().split(/[ -]/).every((w) => texts.includes(w));
          // na primeira vez o fundo (céu, paisagem e chão) é pintado pixel a pixel e guardado; depois só o que mexe
          const painted = sum('n') - n0, few = t === 0 && !done ? painted < W * H : ctx.n < 40;
          if (sum('bad') > b0 || few || out.length || !nameOk || !texts.includes('NV 90') || texts.includes('FEITA HOJE') !== done) {
            fails.push(id + ' W' + W + ' t' + t + (done ? ' feita' : '') + ': ' + (sum('bad') > b0 ? 'número ruim ' : '') + (few ? 'pouco desenho (' + painted + ') ' : '') + (out.length ? 'texto fora: ' + out.map((q) => q.text).join('/') : '') + (nameOk ? '' : ' nome incompleto'));
          }
        }
      }
    }
  }
  check('o banner de cada chefe sai inteiro: cena, chefe, título, nome completo e nível dentro do banner (e "feita hoje" só quando feita)', !fails.length, fails.slice(0, 6).join(' | '));
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check('index.html carrega js/huntart.js antes de js/events.js', idx.indexOf('js/huntart.js') > 0 && idx.indexOf('js/events.js') > idx.indexOf('js/huntart.js'));
  const evs = fs.readFileSync(path.join(ROOT, 'js/events.js'), 'utf8'), sys = fs.readFileSync(path.join(ROOT, 'js/systems.js'), 'utf8'), gm = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
  check('a aba Eventos mostra a caçada com o banner (e abre o painel da caçada), o painel também tem o banner', /kind === 'cacada' \? Screens\.huntCard\(ev\)/.test(evs) && /HuntArt\.banner/.test(evs) && /Screens\.huntPanel\(\)/.test(evs) && /HuntArt\.banner/.test(sys));
  check('o aviso do menu do canto acende com a caçada de hoje por fazer', /e\.kind === 'cacada' && e\.hunt && !e\.hunt\.done/.test(gm));
  // (v0.49.1, pedido do dono do jogo: "a caçada ao soberano deveria ser pela aba eventos, clicando em um botão e sendo
  // teleportado para o lugar e deveria ter uma área própria, não dividir a mesma área do boss padrão")
  const wv = fs.readFileSync(path.join(ROOT, 'js/worldview.js'), 'utf8'), wa = fs.readFileSync(path.join(ROOT, 'js/worldart.js'), 'utf8');
  check('a aba Eventos tem o botão "Ir para a Caçada" (leva até a área própria, sem abrir o painel por baixo)',
    /btn\('Ir para a Caçada', \(\) => Game\.huntGo\(\)\)/.test(evs) && /onclick: \(e\) => \{ e\.stopPropagation\(\); fn\(\); \}/.test(evs));
  check('Game.huntGo e Game.huntLeave pedem ao servidor (hunt.go, hunt.leave): o teleporte é decidido lá',
    /async huntGo\(\) \{[\s\S]*?this\.cmd\('hunt\.go'\)/.test(gm) && /async huntLeave\(\) \{[\s\S]*?this\.cmd\('hunt\.leave'\)/.test(gm));
  check('o painel da caçada leva até a área (fora dela) e tem o "Sair" (dentro); o Diário também leva até lá',
    /el\('button', \{ class: 'btn gold', onclick: \(\) => Game\.huntGo\(\) \}, 'Ir para a Caçada'\)/.test(sys) && /onclick: \(\) => Game\.huntLeave\(\)/.test(sys)
    && /el\('button', \{ class: 'btn small gold', onclick: \(\) => Game\.huntGo\(\) \}, 'Ir para a Caçada'\)/.test(sys));
  check('nada de "Seguir a seta" até o mapa do chefe, e o painel do chefe de sempre não mostra a caçada',
    !/Seguir a seta/.test(sys + evs + gm) && !/Game\.follow\(/.test(sys + evs + gm) && !/info\.hunt/.test(sys));
  check('no mapa, o chefe da área abre o painel da caçada e a placa diz CAÇADA', /if \(e\.hunt\) Screens\.huntPanel\(\); else Screens\.bossPanel\(e\.bossId\)/.test(wv) && /e\.hunt \? 'CAÇADA NV'/.test(wv));
  check('o chão de cada mapa é guardado por bioma (a área da caçada tem o chão da terra do chefe de cada dia)', /function mapKey\(map\) \{ return map\.id \+ '\|' \+ map\.biome \+ '\|'/.test(wa));
  // "Ir para a Caçada" sai da aba Eventos ou do Diário: o mapa novo chega antes da tela do mapa, e os avisos da chegada
  // (o nome, "toque no chefe de hoje", a saída) esperam por ela
  check('os avisos de quem chega num mapa com outra tela aberta esperam a tela do mapa (a área da caçada explica o chefe e a saída)',
    /if \(m\.first && World\.map\) \{ if \(Screens\.current === 'world'\) this\.arrived\(\); else this\._arrival = World\.map\.id; \}/.test(gm)
    && /if \(Game\._arrival\) \{ if \(World\.map && World\.map\.id === Game\._arrival\) Game\.arrived\(\); else Game\._arrival = null; \}/.test(gm)
    && /arrived\(\) \{[\s\S]*?if \(map\.hunt\) UI\.toast\('Toque no chefe de hoje para caçar/.test(gm));
  check('na área da caçada o treinador chega olhando para o chefe do dia (a fila começa atrás dele, no caminho)',
    /if \(first && m\.map\.hunt\) \{[\s\S]*?Avatar\.dirOf\(Math\.sign\(b\.x - me\.x\), Math\.sign\(b\.y - me\.y\)\)/.test(fs.readFileSync(path.join(ROOT, 'js/world.js'), 'utf8')));
  const cacCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'conteudo/mundo.json'), 'utf8')).cacada;
  const cacMapa = JSON.parse(fs.readFileSync(path.join(ROOT, 'conteudo/mapas/' + cacCfg.map + '.json'), 'utf8'));
  const cacSaida = cacMapa.portals[0];
  check('a saída da área da caçada fica longe da beira de baixo do mapa (o joystick, no pé da tela, não a cobre)',
    cacMapa.portals.length === 1 && cacSaida.y + cacSaida.h <= cacMapa.height - 3, cacSaida && ('saída na linha ' + cacSaida.y + ' de ' + cacMapa.height));
}

section('Mapa (v0.46): a câmera em frações de pixel e a equipe em fila atrás do treinador');
{
  const wv = fs.readFileSync(path.join(ROOT, 'js/worldview.js'), 'utf8'), wo = fs.readFileSync(path.join(ROOT, 'js/world.js'), 'utf8');
  const font = fs.readFileSync(path.join(ROOT, 'js/font.js'), 'utf8'), rnd = fs.readFileSync(path.join(ROOT, 'js/render.js'), 'utf8');
  // a tela tremia na diagonal: a câmera andava 1 pixel do mundo por vez (6 do celular) e x e y em quadros diferentes
  check('o canvas do mapa tem K pixels por pixel do mundo (um divisor da ampliação, até 3: os pixels continuam nítidos)',
    /for \(let k = Math\.min\(this\.K_MAX, this\.scale\); k >= 1; k--\) if \(this\.scale % k === 0\)/.test(wv) && /this\.canvas\.width = this\.VW \* this\.K/.test(wv) && /K_MAX: 3/.test(wv));
  check('a câmera anda em frações de 1/K (x e y juntos) e o quadro inteiro desliza a fração',
    /ctx\.setTransform\(K, 0, 0, K, -Math\.round\(this\.subX \* K\), -Math\.round\(this\.subY \* K\)\)/.test(wv) && /this\.camFX = fx; this\.camFY = fy;/.test(wv));
  check('o meu treinador, o nome, a barra de coleta e a fila dele em frações de pixel (parados na tela andando)',
    /const fx = this\.scr\(e\.x \* T \+ 8 - this\.camX, e\.me\)/.test(wv) && /const fx = this\.scr\(q\.x \* T \+ 8 - this\.camX, q\.e\.me\)/.test(wv) && (wv.match(/this\.scr\(me\.x \* T \+ 8 - this\.camX, true\)/g) || []).length >= 1);
  check('letras e elipses arredondam para as frações do mapa enquanto ele desenha (e voltam a pixels inteiros depois)',
    /PX\.snap\(dx - pad\)/.test(font) && /PX\.snap\(cx\)/.test(rnd) && /PX\.sub = K;\s*try \{ this\.drawScene\(t\); \} finally \{ PX\.sub = 1;/.test(wv));
  // a fila: o servidor manda a aparência (fo) e a tela anda pelo rastro do treinador, com espaço pelo tamanho e pela direção
  check('a fila vem do servidor (fo, no "+" e na mensagem "fo") e a tela confere a aparência', /e\.fo = this\.foOf\(p\.fo\)/.test(wo) && /case 'fo': \{ const e = this\.ents\.get\(m\.id\); if \(e && e\.kind === 'player'\) e\.fo = this\.foOf\(m\.fo\);/.test(wo));
  check('cada monstro da fila fica onde já não cobre o da frente (larguras de lado, altura de quem fica embaixo na tela)',
    /foNeed\(a, b, ux, uy\)/.test(wv) && /const M = this\.FO_GAP, w = a\.hw \+ b\.hw \+ M, H = \(uy > 0 \? a\.h : b\.h\) \+ M;/.test(wv) && /d \/ this\.foNeed\(prev, size, dx \/ d, dy \/ d\)/.test(wv));
  // v0.47 (pedido do dono do jogo: "estão ficando um pouco longe uns dos outros"): sobra 1 px entre eles (eram 4, e a
  // busca em passos de 0,12 célula somava até 2), achado em passos de meio pixel; rastro dobrado: o ponto mais longe
  const foGap = (wv.match(/FO_GAP: (\d+(?:\.\d+)?)/) || [])[1];
  check('a fila mais junta (v0.47): sobra no máximo 1 px entre um e outro, achado em passos de meio pixel',
    foGap != null && +foGap <= 1 && /while \(want > 0\.4 && room\(want - 0\.03\) >= 1\) want -= 0\.03;/.test(wv), 'FO_GAP = ' + foGap);
  check('a fila não se empilha quando o rastro dobra sobre si (nenhum ponto serve: o mais longe do da frente)', /if \(want < 0\) want = far;/.test(wv));
  // v0.49.1 (pedido do dono do jogo: "estão andando em um ritmo acelerado demais, eles deveriam andar com a velocidade de
  // animação padrão independente da velocidade do jogador"): as passadas no ritmo de um monstro andando no mapa
  check('a fila dá as passadas no ritmo de um monstro andando no mapa, mesmo com o treinador mais rápido (a pé ou montado)',
    /e\.fph\[i\] \+= Math\.min\(moved, dt \* MONSTER_SPEED\) \* 2;/.test(wv) && MONSTER_SPEED < WORLD_SPEED);
  check('os monstros dos outros jogadores somem com "Ocultar os monstros de outros jogadores" (preferência do aparelho)',
    /e\.kind === 'player' && e\.fo && \(e\.me \|\| !Settings\.v\.hideOthersTeams\)/.test(wv) && /hideOthersTeams: true, hideV: 1/.test(fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8')));
  // v0.47.1 (pedido do dono do jogo): o "Ocultar os monstros de outros jogadores" vem ligado, também para quem já tinha
  // as preferências guardadas (antes, o padrão era desligado); quem desligar depois da v0.47.1 continua com ele desligado
  {
    const settingsAfter = (stored) => {
      const box = { 'beastArena.settings': stored == null ? null : JSON.stringify(stored) };
      const sx = vm.createContext({ clamp, localStorage: { getItem: (k) => (k in box ? box[k] : null), setItem: (k, v) => { box[k] = v; } } });
      vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8') + '\n;this.__S = Settings;', sx, { filename: 'js/audio.js' });
      sx.__S.load();
      return sx.__S.v;
    };
    const fresh = settingsAfter(null), old = settingsAfter({ sfx: 0.5, joyV: 1, hideOthersTeams: false }), chosen = settingsAfter({ joyV: 1, hideV: 1, hideOthersTeams: false });
    check('"Ocultar os monstros de outros jogadores" vem ligado (v0.47.1), também nas preferências guardadas antes; quem desliga depois fica com ele desligado',
      fresh.hideOthersTeams === true && old.hideOthersTeams === true && old.sfx === 0.5 && chosen.hideOthersTeams === false);
  }
  check('a fila começa atrás do treinador (ou do lado livre), já com espaço, e recomeça no teletransporte', /trailStart\(e\)/.test(wo) && /if \(d > 4\) \{ e\.ftr = this\.trailStart\(e\);/.test(wo));
  // o mapa mostra a perfeição em cima do nível só para quem tem o colar ou o traje (o servidor manda: pf, mpf)
  check('com o colar Visão do Outro Mundo ou o Traje de Apoiador: a perfeição em cima do nível dos selvagens (no bando, a do melhor)',
    /if \(e\.pf\) \{[\s\S]{0,200}PixelFont\.draw\(ctx, e\.pf\.g \+ ' ' \+ e\.pf\.p \+ '%'/.test(wv) && /case 'mpf':/.test(wo) && /pf: this\.pfOf\(m\.pf\)/.test(wo));
}

section('Loja em destaque (v0.47): o botão no mapa, as ofertas do canto e os selos que vêm do servidor');
{
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const { loadShared } = require('../server/shared');
  const wv = read('js/worldview.js'), st = read('js/store.js'), gm = read('js/game.js'), sy = read('js/systems.js'), css = read('css/style.css');
  // pedido do dono do jogo: a loja num lugar chamativo e as ofertas num canto da tela, que levam à tela dos itens com o comprar
  check('o mapa tem o botão da Loja e a oferta do momento à direita, embaixo do canal (o joystick desvia deles)',
    /wh-shop-btn/.test(wv) && /class: 'wh-side'/.test(wv) && /this\.hud\.offerBtn = el\('button', \{ class: 'wh-offer hidden'/.test(wv) && /\.wh-side \{[^}]*position: absolute/.test(css) && /h\.shopBtn, h\.offerBtn, h\.eventsBtn\]/.test(wv));
  check('a oferta do canto troca a cada 6 s e só aparece onde dá para comprar (no navegador fica só o botão da Loja)',
    /OFFER_MS: 6000/.test(wv) && /Store\.mode\(r\) !== 'none' \? \(r\.featured/.test(wv) && /this\.offerT = performance\.now\(\);/.test(wv));
  check('tocar na oferta abre a janela dela (os itens e o comprar), com as outras do canto para passar', /Screens\.offer\(id, this\.offerIds\)/.test(wv)
    && /Screens\.offer = function offer\(id, ids, after\)/.test(st) && /UI\.rewardChips\(c\.rewards, 32\)/.test(st) && /Store\.purchase\(k, mode,/.test(st));
  check('o botão de comprar fica preso embaixo da janela (oferta com muita coisa não o esconde)', /\.ofr-buy \{ position: sticky; bottom: 0/.test(css));
  // os selos: só o que o servidor mandou (nada de selo inventado na tela)
  const tagsFn = (st.match(/  tags\(k, now\) \{[\s\S]*?\n  \},/) || [''])[0];
  check('os selos só leem o que o servidor mandou (promoção, mais comprado, melhor preço, % de valor, bônus, 1 por conta, prazo)',
    ['k.promo', 'k.best', 'k.bestRate', 'k.valuePct', 'k.bonusPct', 'k.once', 'k.until'].every((f) => tagsFn.includes(f)) && !/Math\.random|Date\.parse/.test(tagsFn));
  check('o "+" dos cristais, o Menu › Loja (em primeiro) e o atalho L levam à Loja',
    /res-plus/.test(gm) && /Screens\.store\('crystals'\)/.test(gm) && /l: \(\) => Screens\.store\(\)/.test(gm) && /tile\('offer', 'Loja', 'Ofertas, passes e pacotes de cristais'/.test(gm) && /store: 'offer'/.test(gm));
  check('a antiga aba "Comprar" da Loja de Cristais virou a Loja; o passe e o premium dos eventos abrem a janela da oferta',
    /if \(tab === 'buy'\) return Screens\.store\('crystals'\)/.test(sy) && !/\['buy', 'Comprar', 'crystal'\]/.test(sy) && !/crystalPacks/.test(sy + st) && /Screens\.offer\('passe_temporada'\)/.test(sy)
    && /Screens\.offer\(productId, null, after\)/.test(read('js/events.js')));
  check('a Loja tem a sua dica na primeira vez (e a dos cristais aponta o +)', /Tips\.maybe\('loja'\)/.test(st) && !!loadShared().TIPS.loja && /O \+ leva à Loja/.test(loadShared().TIPS.cristais.text));
  // a arte de cada pacote (js/itemicons.js: 'pack:<id>'), crescendo com o pacote
  const loja = JSON.parse(read('conteudo/loja.json')).pacotes;
  const noArt = Object.keys(loja).filter((id) => !ItemIcons.hasPack(id));
  check('todo pacote da loja tem a sua arte (pack:<id>)', !noArt.length, noArt.join(', '));
  const sp = (id) => ItemIcons.spec('pack:' + id);
  check('os pacotes de cristais crescem na arte: gema, bolsa, baú e o tesouro com brilho (lendário)',
    sp('cristais_60').t[0] === 'gem' && sp('cristais_330').t.includes('pouch') && sp('cristais_700').t.join() === 'chest,gemsTop' && sp('cristais_1500').t.includes('sparkle') && sp('cristais_1500').rar === 'lendario');
  // "value" pela conta do PLAY_STORE.md (decisões, item 5): o cristal pelo preço do Tesouro de Cristais; o ouro e o DNA pelos
  // Bônus da Loja de Cristais no nível 50 (o Alfa); os pacotes simples conferidos pela fórmula (os passes, pela conta do documento)
  const S = loadShared(), E = S.ECONOMY, cs = S.CRYSTAL_SHOP;
  const real = (t) => { const m = /R\$\s*(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})/.exec(t); return Number(m[1].replace(/\./g, '') + '.' + m[2]); };
  const tes = loja.cristais_1500, perCrystal = real(tes.price) / (tes.crystals + tes.bonus);
  const goldPerCrystal = cs.boostGold.wins * (cs.boostGold.mult - 1) * S.battleGold(50) * E.wildAlphaMult / cs.boostGold.price;
  const dnaPerCrystal = cs.boostDna.wins * (cs.boostDna.mult - 1) * S.battleDna(50) * E.wildAlphaMult / cs.boostDna.price;
  const worth = (k) => perCrystal * ((k.crystals || 0) + (k.bonus || 0) + ((k.rewards && k.rewards.gold) || 0) / goldPerCrystal + ((k.rewards && k.rewards.dna) || 0) / dnaPerCrystal
    + (k.pass ? k.pass.daily * k.pass.days : 0));
  const off = ['pacote_inicial', 'passe_30_dias'].filter((id) => Math.abs(loja[id].value - worth(loja[id])) / worth(loja[id]) > 0.05);
  check('"value" dos pacotes simples bate com a conta do PLAY_STORE.md (a 5%)', !off.length, off.map((id) => id + ': ' + loja[id].value + ' x ' + worth(loja[id]).toFixed(2)).join(', '));
  check('todo pacote com "value" entrega mais do que custa (o "% de valor" é conferido na saída do servidor, tools/test-economia.js)',
    Object.values(loja).filter((k) => k.value != null).every((k) => k.value > real(k.price)));
}

section('Ajustes da v0.47.1: a tela inicial, a barra de cima e o "liberar tudo" do administrador');
{
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const gm = read('js/game.js'), sy = read('js/systems.js'), so = read('js/social.js'), css = read('css/style.css'), mod = read('server/moderation.js');
  // pedido do dono do jogo: "vamos remover aquelas duas palavras na tela inicial"
  check('a tela inicial não tem mais a frase embaixo do logotipo ("Monstros únicos · Batalhas táticas")',
    /const head = el\('div', \{ class: 'ts-head' \}, \[el\('h1', \{ class: 'sr-only' \}, 'Beast Arena'\), logo\]\);/.test(gm) && !/class: 'ts-tag'/.test(gm) && !/\.ts-tag/.test(css));
  // a barra de cima cabe com valores altos (a conta de teste passava da largura): sem o espaço e com a fonte que encolhe
  check('a barra de cima cabe na tela estreita com valores altos ("100mil", "1,0mi" e a fonte que encolhe até 400 px)',
    /const amt = \(n\) => fmtAmount\(n\)\.replace\(\/ \(mil\|mi\)\$\/, '\$1'\);/.test(gm) && /@media \(max-width: 400px\) \{[^}]*\{[^}]*\}\s*#topbar \.res \{ min-width: 0; gap: clamp\([^)]*\); font-size: clamp\(13px, 4\.2vw, 17px\); \}/.test(css));
  // o "liberar tudo": só administrador (o servidor confere o cargo e a confirmação) e só na própria conta
  check('o "liberar tudo" é só de administrador, pede confirmação e fica no histórico da moderação',
    /Cmd\['mod\.unlockAll'\] = \(ctx, a\) => \{\s*staffCtx\(ctx, true\);\s*if \(a\.confirm !== true\)/.test(mod) && /log\(ctx\.account\.id, 'liberar tudo'/.test(mod)
    && /Game\.cmd\('mod\.unlockAll', \{ confirm: true \}\)/.test(sy) && /'Liberar tudo nesta conta'/.test(sy));
  check('os monstros da conta de teste e os presentes da equipe (v0.51) não aparecem para vender no Mercado e ficam apagados na troca (o servidor também recusa)',
    /!\(m\.origin && m\.origin\.type === 'global'\) && !m\.admin && !m\.gift && m\.level <= lvMax/.test(sy) && /const off = high \|\| !!m\.admin \|\| !!m\.gift;/.test(so)
    && /if \(m\.admin\) fail\(409/.test(read('server/market.js')) && /if \(m\.admin\) fail\(409/.test(read('server/social.js'))
    && /if \(m\.gift\) fail\(409/.test(read('server/market.js')) && /if \(m\.gift\) fail\(409/.test(read('server/social.js')));
}

section('Código da tela sem nome solto (v0.47.2): o "sub is not defined" da lista de Eventos com a Caçada aos Soberanos');
{
  // a reforma da v0.45 tirou o parágrafo `sub` da lista de Eventos e deixou a linha que escrevia nele quando a Caçada
  // está na lista: só quem já tinha vencido A Verdade (ou a conta de teste da administração) via o erro. A conferência
  // lê todos os scripts do index.html (tools/nomes-soltos.js, com o acorn de dentro do Node)
  const { spawnSync } = require('child_process');
  const tool = path.join(ROOT, 'tools/nomes-soltos.js');
  const run = (sources) => {
    const r = spawnSync(process.execPath, ['--expose-internals', tool].concat(sources ? ['--stdin'] : []), { input: sources ? JSON.stringify(sources) : undefined, encoding: 'utf8' });
    try { return JSON.parse(r.stdout); } catch (e) { return { error: (r.stderr || r.stdout || String(r.error)).slice(0, 300) }; }
  };
  const where = (r) => r.error || r.free.map((f) => f.file + ':' + f.line + ' ' + f.name).join(', ');
  const all = run();
  if (all.skip) console.log('  (pulado: ' + all.skip + ')');
  else {
    check('todo nome que os scripts do index.html usam está declarado num deles ou é do navegador (se for do navegador, entra em BROWSER de tools/nomes-soltos.js)',
      !all.error && all.files > 50 && all.free.length === 0, where(all));
    // a conferência acha o erro da v0.47.1 e os outros jeitos de usar um nome fora de onde ele existe...
    const velho = run([{ file: 'velho.js', code: [
      "const Telas = { eventos() { Jogo.carregar(async () => { const r = await Jogo.pedir('events.list'); if (r.events.some((e) => e.kind === 'cacada')) sub.textContent = 'x'; }); } };",
      "const Jogo = { carregar(f) { return f(); }, pedir: async () => ({ events: [] }) };",
      '{ let doBloco = 1; console.log(doBloco); } console.log(doBloco);',
      'try { null.x; } catch (doCatch) { console.log(doCatch); } console.log(doCatch);',
      'const seta = (doParametro) => doParametro; console.log(doParametro, seta);',
      'for (let doLaco = 0; doLaco < 1; doLaco++) { console.log(doLaco); } console.log(doLaco);',
      'const C = class Interna { m() { return Interna; } }; console.log(Interna, C);',
      'const h = function nomeInterno() { return nomeInterno; }; console.log(nomeInterno, h);',
      '({ semDeclarar } = {});',
      'const o = { naoExiste }; console.log(o);',
      'function g(a = faltou) { return a; } console.log(g);',
      'console.log(`${tampouco}`, Telas);',
    ].join('\n') }]);
    const want = ['sub', 'doBloco', 'doCatch', 'doParametro', 'doLaco', 'Interna', 'nomeInterno', 'semDeclarar', 'naoExiste', 'faltou', 'tampouco'];
    check('acha o "sub" solto da lista de Eventos e os nomes usados fora do bloco, do catch, da função, do laço e da classe',
      !velho.error && velho.free.length === want.length && want.every((n) => velho.free.some((f) => f.name === n)), where(velho));
    // ...e não reclama de código certo (escopos, desestruturação, classes, rótulos, typeof de quem talvez não exista)
    const certo = run([{ file: 'certo.js', code: [
      "'use strict';",
      'const Base = { a: 1, lista: [1, 2] };',
      'function soma(x, { y = 1, z: [w = x] = [] } = {}, ...resto) { var v = x + y + w + resto.length; return arguments.length + v; }',
      'class Caixa extends Object {',
      '  static total = 1;',
      '  #segredo = 2;',
      '  campo = Caixa.total;',
      '  constructor() { super(); this.q = Caixa.total; }',
      '  get segredo() { return this.#segredo; }',
      '  static { var t = 1; this.u = t; }',
      '  [Symbol.iterator]() { return Base.lista[Symbol.iterator](); }',
      '}',
      'const fat = function fatorial(n) { return n > 1 ? n * fatorial(n - 1) : 1; };',
      'for (const [k, v] of Object.entries(Base)) console.log(k, v);',
      'for (let i = 0; i < 2; i++) { let j = i; console.log(j); }',
      'for (var idx in Base) console.log(idx);',
      'console.log(idx);',
      'fora: for (const a of [1]) { for (const b of [2]) { if (a === b) continue fora; break fora; } }',
      "try { JSON.parse('{'); } catch { console.log('erro'); }",
      "try { JSON.parse('{'); } catch ({ message }) { console.log(message); }",
      "if (typeof talvezNaoExista !== 'undefined') console.log('existe');",
      'let m, n;',
      '({ m, n = 2 } = { m: 1 });',
      '[m, n] = [n, m];',
      'const obj = { m, [n]: 1, metodo() { return this; }, get g() { return m; }, set g(valor) { m = valor; } };',
      'switch (m) { case 1: { const c = 1; console.log(c); break; } default: const d = 2; console.log(d); }',
      'const seta = async (p = Base.a, q = p + 1) => { await null; return p + q; };',
      'bloco: { break bloco; }',
      'console.log(hoisted());',
      'function hoisted() { return interno; var interno; }',
      'function Construtor() { return new.target; }',
      'const tagged = String.raw`a${m}b`;',
      'const { a: renomeado, ...outros } = Base;',
      'console.log(renomeado, outros, obj, seta, tagged, fat, soma, Construtor, new Caixa());',
      'requestAnimationFrame(() => document.body && window.innerWidth);',
    ].join('\n') }]);
    check('não reclama de código certo (escopos, desestruturação, classes, rótulos, typeof de quem talvez não exista)', !certo.error && certo.free.length === 0, where(certo));
  }
  // a explicação da Caçada continua na lista: no "?" do cabeçalho, como as outras telas desde a v0.45
  const ev = fs.readFileSync(path.join(ROOT, 'js/events.js'), 'utf8');
  check('a lista de Eventos explica a Caçada aos Soberanos no "?" do cabeçalho quando ela está na lista',
    /const headOf = \(hunt\) => UI\.screenHead\('Eventos', \{ hint: hunt\s*\? 'A Caçada aos Soberanos fica aqui todo dia/.test(ev) && /head\.replaceWith\(headOf\(!hunt\)\)/.test(ev));
}

section('Perfeição dos monstros (v0.45; chances da v0.46): o quão perto do máximo da raça cada um nasceu');
{
  // a conta: de 0 a 100, a mesma em qualquer nível, e as notas com as chances que o dono do jogo pediu (v0.46):
  // D (0 a 19%) 30%, C (20 a 39%) 35%, B (40 a 59%) 30%, A (60 a 79%) 4,5%, S (80 a 99%) 0,4% e SS (100%) 0,1%
  const rng = makeRng(2024), n = 40000, by = {}, sum = {};
  let lo = 100, hi = 0, sameAtLevels = true, inBand = true, ssMax = true;
  for (let i = 0; i < n; i++) {
    const m = generateMonster({ family: FAMILY_IDS[i % FAMILY_IDS.length], level: 1 + (i % 90), rng });
    const p = monsterPerfection(m);
    lo = Math.min(lo, p.pct); hi = Math.max(hi, p.pct);
    by[p.grade.id] = (by[p.grade.id] || 0) + 1;
    if (p.pct < p.grade.min || p.pct > p.grade.top) inBand = false;
    if (p.grade.id === 'SS' && !(STAT_KEYS.every((k) => p.stats[k] === 1) && m.growthMult === GROWTH_RANGE[1])) ssMax = false;
    if (i < 200 && monsterPerfection(Object.assign({}, m, { level: 90, xp: 0 })).pct !== p.pct) sameAtLevels = false;
    for (const k of STAT_KEYS) sum[m.family + '|' + k] = (sum[m.family + '|' + k] || 0) + m.baseStats[k];
    sum[m.family + '|g'] = (sum[m.family + '|g'] || 0) + m.growthMult;
  }
  const share = (id) => (by[id] || 0) / n;
  check('perfeição de 0 a 100, igual em qualquer nível (vem do nascimento)', lo >= 0 && hi <= 100 && sameAtLevels, lo + ' a ' + hi);
  const near = (id, want, tol) => Math.abs(share(id) - want) <= tol;
  check('as notas nascem com as chances pedidas: D 30%, C 35%, B 30%, A 4,5%, S 0,4% e SS 0,1%',
    near('D', 0.30, 0.012) && near('C', 0.35, 0.012) && near('B', 0.30, 0.012) && near('A', 0.045, 0.005) && near('S', 0.004, 0.0015) && near('SS', 0.001, 0.0007),
    ['SS', 'S', 'A', 'B', 'C', 'D'].map((k) => k + ' ' + (share(k) * 100).toFixed(2) + '%').join(' · '));
  check('a % de cada um fica na faixa da nota dele (D 0–19, C 20–39, B 40–59, A 60–79, S 80–99) e só o SS mostra 100%', inBand && PERFECTION_GRADES.find((g) => g.id === 'S').top === 99);
  check('SS é tudo no máximo da raça (todo atributo e o crescimento)', ssMax && (by.SS || 0) > 0);
  check('as chances somam 100% e o texto de cada nota diz a dela', Math.abs(PERFECTION_GRADES.reduce((a, g) => a + g.odds, 0) - 1) < 1e-9
    && PERFECTION_GRADES.find((g) => g.id === 'A').rarity.startsWith('4,5%') && PERFECTION_GRADES.find((g) => g.id === 'SS').rarity.startsWith('0,1%'));
  // as lutas não mudam: o monstro típico tem os atributos de antes (a média de cada atributo de cada raça continua no
  // meio da faixa de nascença de antes da v0.46, familyStatDef lo a hi) e o crescimento médio continua ×1
  let worst = 0, worstK = '';
  for (const f of FAMILY_IDS) for (const k of STAT_KEYS) {
    const d = familyStatDef(f, k), mid = (d.lo + d.hi) / 2, mean = sum[f + '|' + k] / (n / FAMILY_IDS.length);
    const rel = Math.abs(mean - mid) / mid;
    if (rel > worst) { worst = rel; worstK = f + ' ' + k; }
  }
  const gMean = FAMILY_IDS.reduce((a, f) => a + sum[f + '|g'], 0) / n;
  check('a média dos atributos não muda com as chances novas (cada atributo de cada raça a até 3% da média de antes; crescimento ×1)', worst < 0.03 && Math.abs(gMean - 1) < 0.01, 'pior ' + worstK + ' ' + (worst * 100).toFixed(2) + '% · crescimento ×' + gMean.toFixed(3));
  check('o monstro típico (inicial: atributos no meio da faixa de antes) é C', monsterPerfection(Object.assign({}, mon({ family: 'canine' }), { baseStats: Object.fromEntries(STAT_KEYS.map((k) => { const d = familyStatDef('canine', k); return [k, (d.lo + d.hi) / 2]; })), growthMult: 1 })).grade.id === 'C');
  // o máximo e o mínimo de verdade: todos os sorteios no topo dão 100; todos no fundo, 0
  const top = generateMonster({ family: 'canine', level: 5, rng }), bot = JSON.parse(JSON.stringify(top));
  for (const k of STAT_KEYS) { const r = birthRange('canine', k); top.baseStats[k] = r.hi; bot.baseStats[k] = r.lo; }
  top.growthMult = GROWTH_RANGE[1]; bot.growthMult = GROWTH_RANGE[0];
  check('nascido com tudo no máximo da raça: 100% (SS); com tudo no mínimo: 0% (D)', monsterPerfection(top).pct === 100 && monsterPerfection(top).grade.id === 'SS' && monsterPerfection(bot).pct === 0 && monsterPerfection(bot).grade.id === 'D');
  top.growthMult = GROWTH_RANGE[1] - 0.001;
  check('um pouquinho abaixo do máximo já é S 99% (o 100% é só de quem tem tudo no máximo)', monsterPerfection(top).pct === 99 && monsterPerfection(top).grade.id === 'S');
  check('o reforço de DNA não conta (é melhoria, não nascimento)', monsterPerfection(Object.assign({}, bot, { genes: { hp: 5, str: 5 } })).pct === 0);
  check('nenhum nascimento passa do que deixa o teto no nível 100', FAMILY_IDS.every((f) => STAT_KEYS.every((k) => { const r = birthRange(f, k); return r.lo <= r.hi && r.hi <= r.d.maxBase + 1e-12; })));
  // a tela: o selo em toda lista de monstros, o quadro na ficha e na docilização, a reserva por perfeição e o aviso ao libertar
  const ui = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8'), gm = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
  check('o selo da perfeição (nota e %) no canto do retrato de todo cartão de monstro (e o "?" enquanto ela está escondida)', /const pb = opts\.hidePf \? .*: this\.perfectionBadge\(mon\);\s*if \(pb\) sb\.appendChild\(pb\);/.test(ui));
  check('o quadro da perfeição na ficha, na docilização e no resultado de quem foi docilizado', /left\.appendChild\(opts\.hidePf \? this\.perfectionHidden\(opts\.pfBoss, opts\.pfText\) : this\.perfectionBlock\(mon\)\)/.test(ui)
    && (gm.match(/UI\.perfectionBlock\(wild\)/g) || []).length >= 2);
  // v0.46 (pedido do dono do jogo): a perfeição de selvagem e de inimigo só aparece depois de vencer a luta, ou com o
  // colar Visão do Outro Mundo (Joalheiro nível 10) e o Traje de Apoiador Oficial (Pacote do Apoiador), no mapa
  check('perfeição escondida antes de vencer: a escolha da equipe não mostra o selo nem a faixa da raça dos inimigos (só com o colar ou o traje)',
    /const hidePf = !Game\.seesPerfection\(\);/.test(gm) && /UI\.monsterCard\(m, \{ hideHp: true, hidePf, detailOpts: \{ showDocility: ctx\.mode === 'wild', hidePf \}/.test(gm)
    && /this\.statPanel\(mon, \{ ranges: !opts\.hidePf \}\)/.test(ui) && /seesPerfection\(\) \{ return !!\(this\.s && trainerFx\(this\.s\)\.sight\); \}/.test(gm));
  check('venceu o selvagem: o resultado mostra a perfeição dos vencidos', /if \(ctx\.mode === 'wild' && won && !ctx\.docilized\) \{[\s\S]{0,400}UI\.monsterCard\(m, \{ hideHp: true, ignoreKo: true \}\)/.test(gm));
  // v0.50 (pedido do dono do jogo: "o jogador não deve saber antes de derrotar o boss qual é seu nível de perfeição nem
  // com itens nem por menus"): o painel do chefe e o da Caçada mostram o "?" e a ficha diz que só a vitória mostra; o
  // resultado da vitória mostra a perfeição; o colar e o traje não mostram a de chefe (o mapa só manda a de selvagens)
  const sy50 = fs.readFileSync(path.join(ROOT, 'js/systems.js'), 'utf8'), wsrv50 = fs.readFileSync(path.join(ROOT, 'server/world.js'), 'utf8');
  check('perfeição do chefe escondida: o painel do chefe e o da Caçada mostram o "?" e a ficha também esconde',
    (sy50.match(/UI\.monsterCard\((?:info|boss)\.mon, \{ hideHp: true, hidePf: true, pfBoss: true, detailOpts: \{ hidePf: true, pfBoss: true \}/g) || []).length === 2
    && /perfectionHidden\(boss, text\) \{[\s\S]{0,400}Vença o chefe para ver/.test(ui) && /opts\.pfBoss \? 'Perfeição: vença o chefe para ver'/.test(ui));
  check('perfeição do chefe: aparece no resultado da vitória contra ele (e só lá)',
    /const bossMon = won \? \(m\.battle\.setup\.teamB \|\| \[\]\)\.find\(\(x\) => x && x\.boss && x\.baseStats\) : null;\s*if \(bossMon\) body\.appendChild\(UI\.perfectionBlock\(bossMon\)\);/.test(sy50));
  const bossPub50 = (wsrv50.match(/function bossPublic\(bs, s\) \{[\s\S]*?\n  \}/) || [''])[0], monLook50 = (wsrv50.match(/const monLook = [^\n]*\n[^\n]*/) || [''])[0];
  check('o mapa nunca manda a perfeição de chefe (nem com o colar ou o traje: o "pf" é só dos selvagens) nem os atributos dele',
    bossPub50.length > 0 && !/\bpf\b/.test(bossPub50) && /monLook\(/.test(bossPub50) && monLook50.length > 0 && !/baseStats|growthMult/.test(monLook50));
  const visao = ITEMS.j_colar_visao, apo = ITEMS.sk_apoiador, apoRec = JOB_RECIPES.colar_visao;
  check('Visão do Outro Mundo: colar do Joalheiro no nível mais alto (10), obra-prima com recursos lendários, que vê a perfeição',
    visao && visao.kind === 'jewel' && visao.slot === 'colar' && visao.lv === JOB_MAX && visao.masterpiece && visao.fx.sight === 1 && apoRec && apoRec.job === 'jeweler' && apoRec.lv === JOB_MAX
    && Object.keys(apoRec.cost).some((id) => ITEMS[id] && ITEMS[id].rarity === 'lendario'), JSON.stringify(apoRec));
  check('Traje de Apoiador Oficial: skin presa à conta, só do pacote (não se fabrica), com a roupa própria (só de skin) e a mesma visão',
    apo && apo.kind === 'skin' && apo.bound && apo.exclusive === 'apoiador' && apo.fx.sight === 1 && !Object.values(JOB_RECIPES).some((r) => r.out && r.out.item === 'sk_apoiador')
    && AVATAR_OPTIONS.outfit[apo.look.outfit] === 'apoiador' && AVATAR_SKIN_OPTS.outfit.includes('apoiador') && !validLook(Object.assign({}, DEFAULT_LOOK, { outfit: apo.look.outfit })) && validLook(Object.assign({}, DEFAULT_LOOK, { outfit: apo.look.outfit }), true));
  check('o efeito vem do colar ou do traje (trainerFx.sight) e o texto diz o que ele faz', trainerFx({ gear: { colar: 'j_colar_visao' } }).sight === 1 && trainerFx({ gear: { skin: 'sk_apoiador' } }).sight === 1
    && !trainerFx({ gear: {} }).sight && /perfeição dos monstros no mapa/.test(fxText(visao.fx)));
  const lojaRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'conteudo/loja.json'), 'utf8')).pacotes.pacote_apoiador;
  check('Pacote do Apoiador Oficial (R$ 90): o título e o traje, uma vez por conta, sem poção nenhuma', lojaRaw && lojaRaw.price === 'R$ 90,00' && lojaRaw.once === true
    && lojaRaw.rewards.items.sk_apoiador === 1 && lojaRaw.rewards.titles.includes('Apoiador Oficial') && !lojaRaw.rewards.potions && !lojaRaw.crystals);
  check('a reserva em ordem de perfeição e o aviso da perfeição antes de libertar', /sortBtn\('perfect', 'Perfeição'\)/.test(gm) && /perfeição ' \+ pf\.pct \+ '%, nota ' \+ pf\.grade\.id/.test(gm));
  check('o el() aplica variáveis do CSS (a cor da nota)', /if \(p\.startsWith\('--'\)\) node\.style\.setProperty\(p, v\[p\]\)/.test(ui));
}

section('Chat (v0.50): o botão no mapa, a janela com abas e o Mundo');
{
  // pedido do dono do jogo: "precisamos trabalhar melhor na interface do chat e no chat em geral como ele está funcionando,
  // está péssimo". O chat do aparelho (js/world.js) num contexto próprio: cada canal guardado à parte e trocar de mapa
  // não apaga os sussurros, o grupo nem o Mundo
  const ctx = vm.createContext({ console, Math, Date, performance: { now: () => 1000 }, WorldArt: { objectsOf: () => [] }, Avatar: { dirOf: () => 's' }, Settings: { v: { bubbles: true } },
    setInterval: () => 0, clearInterval: () => {}, setTimeout: () => 0, clearTimeout: () => {} });
  for (const f of ['js/util.js', 'js/data/world.js', 'js/path.js', 'js/world.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  vm.runInContext('var JOB_MAX = 10;', ctx);
  const W = vm.runInContext('World', ctx);
  const sent = [];
  W.send = (m) => { sent.push(m); return true; };
  const now = Date.now();
  const mk = (id, name) => ({ id, name, width: 8, height: 6, ground: Array(6).fill('g'.repeat(8)), objects: [], npcs: [], portals: [] });
  const kinds = (k) => W.chat.filter((c) => c.kind === k);
  W.handle({ t: 'welcome', you: 'p1', name: 'Eu', now, world: [{ name: 'Ana', text: 'oi Mundo', at: now - 60000 }, { name: 'Eu', text: 'eu também', at: now - 30000 }], worldSlow: 8000 });
  check('a entrada traz as últimas falas do Mundo (antigas: não pulam no canto do mapa; as minhas marcadas)', kinds('world').length === 2 && kinds('world').every((c) => c.old) && kinds('world')[1].me && W.worldSlow === 8000);
  W.handle({ t: 'map', map: mk('vila', 'Vila'), channel: 1, channels: 2, you: 'p1', me: { id: 'p1', name: 'Eu', look: {}, x: 1, y: 1 }, players: [], monsters: [], bosses: [], nodes: [], chat: [{ name: 'Bia', text: 'oi vila', at: now - 5000 }], now });
  check('o mapa traz as falas do lugar e a linha de onde se está (com o canal)', kinds('map').length === 1 && kinds('map')[0].text === 'oi vila' && kinds('place').length === 1 && /Vila · canal 1/.test(kinds('place')[0].text));
  W.handle({ t: 'whisper', from: 'Bia', text: 'psiu', at: now });
  W.handle({ t: 'say', ch: 'party', name: 'Caio', text: 'grupo!', at: now });
  W.handle({ t: 'say', ch: 'world', name: 'Eu', text: 'olá todos', at: now });
  W.handle({ t: 'say', id: 'p2', name: 'Dan', text: 'no mapa', at: now });
  const wh = kinds('whisper')[0];
  check('cada mensagem com o canal dela (sussurro com quem, grupo, Mundo e mapa)', wh && wh.with === 'Bia' && !wh.out && W.lastWhisper === 'Bia' && kinds('party').length === 1 && kinds('world').length === 3 && kinds('world')[2].me && kinds('map').length === 2);
  W.say('pro mundo', 'world'); W.say('pro mapa'); W.partySay('pro grupo');
  check('falar: no Mundo com ch "world", no mapa sem canal e no grupo por party.say', sent.some((m) => m.t === 'say' && m.ch === 'world' && m.text === 'pro mundo') && sent.some((m) => m.t === 'say' && !m.ch && m.text === 'pro mapa') && sent.some((m) => m.t === 'party.say' && m.text === 'pro grupo'));
  W.handle({ t: 'map', map: mk('bosque', 'Bosque'), channel: 1, channels: 1, you: 'p1', me: { id: 'p1', name: 'Eu', look: {}, x: 1, y: 1 }, players: [], monsters: [], bosses: [], nodes: [], chat: [], now });
  check('trocar de mapa: saem só as falas do mapa de antes (antes da v0.50 sumia tudo, até os sussurros)', kinds('map').length === 0 && kinds('whisper').length === 1 && kinds('party').length === 1 && kinds('world').length === 3 && kinds('place').length === 1 && kinds('place')[0].text === 'Bosque');
  W.handle({ t: 'map', map: mk('bosque', 'Bosque'), channel: 2, channels: 2, you: 'p1', me: { id: 'p1', name: 'Eu', look: {}, x: 1, y: 1 }, players: [], monsters: [], bosses: [], nodes: [], chat: [{ name: 'Eva', text: 'canal 2', at: now }], now });
  check('trocar de canal também troca as falas do mapa', kinds('map').length === 1 && kinds('map')[0].text === 'canal 2' && /canal 2/.test(kinds('place')[0].text));
  for (let i = 0; i < 150; i++) W.handle({ t: 'say', ch: 'world', name: 'Zé', text: 'spam ' + i, at: now });
  check('cada canal guarda até ' + W.CHAT_KEEP + ' mensagens: o Mundo cheio não apaga os sussurros', kinds('world').length === W.CHAT_KEEP && kinds('whisper').length === 1 && kinds('world')[W.CHAT_KEEP - 1].text === 'spam 149');
  check('a lista fica na ordem em que as mensagens chegaram', W.chat.every((c, i) => !i || c.at >= W.chat[i - 1].at));
  // a tela: o botão, a caixa do canto, a janela e os textos de jogador só como texto
  const ch = fs.readFileSync(path.join(ROOT, 'js/chat.js'), 'utf8'), wv = fs.readFileSync(path.join(ROOT, 'js/worldview.js'), 'utf8');
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), gm = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8'), so = fs.readFileSync(path.join(ROOT, 'js/social.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
  check('index.html carrega js/chat.js (depois de js/social.js) e o mundo manda as mensagens para ele', idx.indexOf('js/chat.js') > idx.indexOf('js/social.js') && /World\.on\('chat', \(c\) => Chat\.onMessage\(c\)\)/.test(gm));
  // v0.50.1 (pedido do dono do jogo: "o botão do chat deveria permanecer naquele local no canto inferior direito do
  // aparelho igual estava antes" e "antes era necessário clicar duas vezes no chat para tirar ele de funcionamento, ele
  // ficava atrás de algumas outras informações")
  check('o botão do chat é o balão do canto de baixo à direita (no canto, depois da montaria), com o aviso das novas; as últimas falas abrem o chat',
    /this\.hud\.chatBtn = el\('button', \{ class: 'wh-btn wh-chat-btn'[^]*?onclick: \(\) => Chat\.toggle\(\)/.test(wv) && /this\.hud\.corner = el\('div', \{ class: 'wh-corner' \}, \[this\.hud\.mountBtn, this\.hud\.chatBtn\]\)/.test(wv)
    && /this\.hud\.chatlog\.addEventListener\('click', \(\) => Chat\.open\(\)\)/.test(wv) && /Chat\.badge\(\)/.test(wv) && /\.wh-corner \{[^}]*margin-left: auto/.test(css));
  check('o menu do canto saiu (o chat tem o botão dele no mesmo lugar) e os Eventos ganharam um botão na coluna da Loja, com o aviso',
    !/menuEl\(|toggleMenu\(|wh-menu-btn/.test(wv) && /this\.hud\.eventsBtn = el\('button', \{ class: 'wh-btn wh-events-btn'[^]*?Screens\.events\(\)/.test(wv)
    && /el\('div', \{ class: 'wh-side' \}, \[this\.hud\.shopBtn, this\.hud\.offerBtn, this\.hud\.eventsBtn\]\)/.test(wv) && /this\.hud\.eventsBadge\.classList\.toggle\('hidden', !on\)/.test(wv));
  check('o painel mora no mapa (não é uma janela por cima de tudo): o mesmo botão abre e fecha, o X, tocar no mapa e o voltar do celular também fecham',
    /toggle\(\) \{ if \(this\.view\) this\.close\(\); else this\.open\(\); \}/.test(ch) && /WorldView\.chatHost\(\)\.appendChild\(v\.el\)/.test(ch) && !/UI\.modal\(body/.test(ch)
    && /class: 'chat-x'[^]*?onclick: \(\) => this\.close\(\)/.test(ch) && /if \(Chat\.view\) \{ Chat\.close\(\); down = null; return; \}/.test(wv) && /if \(Chat\.view\) \{ Chat\.close\(\); return true; \}/.test(gm));
  {
    // o painel fica por cima de tudo no mapa (nada do mapa com z-index maior) e o joystick sai do caminho com ele aberto
    const zOf = (sel) => { const m = css.match(new RegExp('(^|\\n)' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\{[^}]*?z-index: (\\d+)')); return m ? +m[2] : null; };
    const panelZ = zOf('.chat-panel');
    const hudZ = ['.wh-bottom', '.wh-side', '.wh-joy', '.wh-top', '.wh-joy-edit'].map(zOf).filter((z) => z != null);
    check('o painel do chat fica na frente de todas as informações do mapa e o joystick some com ele aberto', panelZ != null && hudZ.length >= 3 && hudZ.every((z) => z < panelZ) && /\.world\.chat-open \.wh-joy \{ visibility: hidden; \}/.test(css));
  }
  check('o campo escondido de antes saiu (sumia a cada mensagem) e o Enter do mapa abre o chat', !/wh-input/.test(wv) && /if \(k === 'enter'\) \{ Chat\.open\(\);/.test(wv));
  check('a janela: as 5 abas, para onde vai a mensagem (Mapa, Mundo, Grupo e os sussurros) e o campo continua aberto', /\['all', 'Tudo'[^]*\['map', 'Mapa'[^]*\['world', 'Mundo'[^]*\['party', 'Grupo'[^]*\['whisper', 'Sussurros'/.test(ch)
    && /const out = \[\['map', 'Mapa'\], \['world', 'Mundo'\]\];\s*if \(World\.party\) out\.push\(\['party', 'Grupo'\]\);/.test(ch) && /v\.input\.value = '';\s*this\.updateSend\(\);\s*this\.focus\(true\);/.test(ch));
  check('o nome de quem falou abre as ações (sussurrar, perfil, amigo, grupo, bloquear, denunciar)', /playerActions\(name\) \{[^]*' Sussurrar'[^]*'Ver perfil'[^]*'Adicionar amigo'[^]*'Convidar para o grupo'[^]*'Bloquear'[^]*'Denunciar'/.test(ch));
  check('"Sussurrar" (perfil, amigos, jogador no mapa) abre o chat pronto para a pessoa', (so.match(/Chat\.open\('whisper', \{ to: /g) || []).length >= 4 && !/toggleChat/.test(so));
  check('o convidado lê e o campo oferece vincular a conta (o servidor confere)', /if \(Game\.isGuest\(\)\) \{[^]*Game\.linkPrompt\(\)/.test(ch));
  check('texto de jogador vai para a tela só como texto (sem innerHTML com dado de jogador)', !/innerHTML\s*=\s*[^'"]/.test(ch.replace(/innerHTML = ''/g, '')));
  check('o teclado não cobre o chat (a página encolhe com o teclado: interactive-widget)', /interactive-widget=resizes-content/.test(idx));
  check('responsivo: em pé em cima dos botões do canto, deitado ao lado da coluna da Loja, computador no canto; escrevendo com pouca altura, as barras de cima e de baixo saem',
    /\.chat-panel \{ position: absolute; z-index: \d+; left: [^;]+; right: [^;]+; bottom: 70px;/.test(css) && /@media \(max-height: 520px\) and \(min-aspect-ratio: 4\/3\) \{\s*\.chat-panel \{ left: auto; right: calc\(78px/.test(css)
    && /@media \(min-width: 821px\) and \(min-height: 521px\) \{\s*\.chat-panel \{ left: auto; width: 460px;/.test(css) && /body\.chat-typing #topbar, body\.chat-typing #tabbar \{ display: none !important; \}/.test(css));
  check('o celular em pé com o teclado aberto não vira "deitado" (a página fica mais larga que alta: a regra pede bem mais larga)',
    !/\(max-height: 520px\) and \(orientation: landscape\)/.test(css) && /MOBILE_LANDSCAPE_QUERY = '\(max-height: 520px\) and \(min-aspect-ratio: 4\/3\)'/.test(fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8')));
  // o painel de verdade (js/chat.js) num DOM de mentira: abre e fecha com um toque, volta para o mapa de outra tela, não abre
  // na luta, sai junto com o mapa e conta as novas
  {
    let doc = null;
    class N {
      constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.parentNode = null; this.attrs = {}; this.listeners = {}; this._cls = new Set(); this._text = ''; this.style = { setProperty() {} }; this.scrollTop = 0; }
      get className() { return [...this._cls].join(' '); }
      set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
      get classList() { const c = this._cls; return { add: (...a) => a.forEach((x) => c.add(x)), remove: (...a) => a.forEach((x) => c.delete(x)), contains: (x) => c.has(x), toggle: (x, on) => { const v = on === undefined ? !c.has(x) : !!on; if (v) c.add(x); else c.delete(x); return v; } }; }
      setAttribute(k, v) { this.attrs[k] = String(v); }
      getAttribute(k) { return this.attrs[k] == null ? null : this.attrs[k]; }
      addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
      fire(t) { for (const fn of this.listeners[t] || []) fn({ preventDefault() {}, stopPropagation() {}, target: this }); }
      appendChild(c) { if (c.parentNode) c.remove(); c.parentNode = this; this.children.push(c); return c; }
      replaceChild(n, o) { const i = this.children.indexOf(o); if (i >= 0) { this.children[i] = n; n.parentNode = this; o.parentNode = null; } return o; }
      remove() { const p = this.parentNode; if (p) { p.children.splice(p.children.indexOf(this), 1); this.parentNode = null; } }
      get firstChild() { return this.children[0] || null; }
      set innerHTML(v) { for (const c of this.children) c.parentNode = null; this.children = []; }
      get textContent() { return this.tagName === '#TEXT' ? this._text : this.children.map((c) => c.textContent).join(''); }
      set textContent(v) { this.innerHTML = ''; if (v !== '') { const t = new N('#text'); t._text = String(v); this.appendChild(t); } }
      get scrollHeight() { return 0; }
      get clientHeight() { return 0; }
      all() { const out = []; const walk = (n) => { for (const c of n.children) { out.push(c); walk(c); } }; walk(this); return out; }
      querySelector(sel) { return this.all().find((n) => sel.slice(1).split('.').every((c) => n._cls.has(c))) || null; }
      focus() { doc.activeElement = this; this.fire('focus'); }
      blur() { if (doc.activeElement === this) { doc.activeElement = null; this.fire('blur'); } }
    }
    doc = { createElement: (t) => new N(t), createTextNode: (t) => { const n = new N('#text'); n._text = String(t); return n; }, activeElement: null, body: new N('body') };
    const ui = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
    const elSrc = ui.slice(ui.indexOf('function el('), ui.indexOf('\n}\n', ui.indexOf('function el(')) + 3);
    const host = new N('div');
    const calls = [];
    let mounted = true, guest = false;
    const timers = [];
    const sb = vm.createContext({
      console, Date, Math, document: doc, window: { matchMedia: () => ({ matches: true }) },
      setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout: () => {},
      World: { chat: [], party: null, ents: new Map(), map: { name: 'Vila', private: false }, channels: 1, channel: 1, worldSlow: 8000, lastWhisper: null, say() {}, partySay() {}, whisper() {} },
      Game: { s: {}, isGuest: () => guest, linkPrompt() {} },
      UI: { icon: () => doc.createElement('i'), modal: () => ({ close() {} }), toast() {} },
      Tips: { maybe() {} }, Social: {},
      WorldView: { isMounted: () => mounted, chatHost: () => host, refreshChat() { calls.push('refresh'); }, fit() { calls.push('fit'); }, emotePicker() { calls.push('emote'); } },
    });
    vm.runInContext(elSrc + '\nvar Screens = { current: "world", subTabs: (list, cur, go) => el("div", { class: "subtabs" }, list.map(([id, label]) => el("button", { class: "btn" + (id === cur ? " active" : ""), onclick: () => go(id) }, label))), form: async () => null, social() {} };', sb);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/chat.js'), 'utf8') + '\nthis.Chat = Chat;', sb, { filename: 'js/chat.js' });
    const C = sb.Chat, S = vm.runInContext('Screens', sb);
    S.world = () => { calls.push('world'); mounted = true; S.current = 'world'; };
    const panels = () => host.children.filter((n) => n._cls.has('chat-panel')).length;
    C.toggle();
    const opened = !!C.view && panels() === 1 && calls.includes('refresh');
    C.toggle();
    check('o mesmo botão: um toque abre o painel no mapa e outro fecha (antes eram dois toques para fechar)', opened && !C.view && panels() === 0);
    C.open();
    C.view.input.focus();
    const typingOn = doc.body._cls.has('chat-typing') && C.view.el._cls.has('typing') && calls.includes('fit');
    C.close();
    check('escrevendo, o painel cresce e a página sabe (para dar mais espaço com o teclado); fechar desfaz', typingOn && !doc.body._cls.has('chat-typing') && panels() === 0);
    mounted = false; S.current = 'social'; calls.length = 0;
    C.open('whisper', { to: 'Bia Lua' });
    check('de outra tela (perfil, amigos), Sussurrar volta para o mapa e abre o chat pronto para a pessoa', calls[0] === 'world' && !!C.view && C.tab === 'whisper' && C.target === 'w:Bia Lua' && panels() === 1);
    C.detach(); host.children = [];
    mounted = false; S.current = 'battle'; calls.length = 0;
    C.open();
    check('na luta o chat não abre (nem tira a pessoa da luta)', !C.view && !calls.includes('world'));
    mounted = true; S.current = 'world';
    C.onMessage({ kind: 'whisper', name: 'Bia Lua', with: 'Bia Lua', text: 'psiu', at: Date.now() });
    C.onMessage({ kind: 'world', name: 'Caio', text: 'oi', at: Date.now() });
    const b1 = C.badge();
    C.open('all');
    const read = C.badge();
    C.onMessage({ kind: 'party', name: 'Caio', text: 'grupo', at: Date.now() });
    check('o botão conta as novas com o chat fechado (sussurro no número, Mundo no ponto) e abrir na aba Tudo lê tudo', b1.hot === 1 && b1.any === 1 && read.hot === 0 && read.any === 0 && C.badge().hot === 0);
    C.close();
    guest = true;
    C.open();
    check('o convidado lê, tem os emotes e o convite para vincular a conta no lugar do campo', !!C.view.compose.querySelector('.chat-emote') && !!C.view.compose.querySelector('.chat-guest') && !C.view.input);
    C.close();
  }
}

section('Ranqueado (v0.50): a tela e os emblemas dos ranques');
{
  const rk = fs.readFileSync(path.join(ROOT, 'js/ranked.js'), 'utf8'), ra = fs.readFileSync(path.join(ROOT, 'js/rankart.js'), 'utf8');
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), gm = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
  const wj = fs.readFileSync(path.join(ROOT, 'js/world.js'), 'utf8');
  // os emblemas: a grade de pixels de cada ranque (sem canvas), cada um diferente dos outros
  const box = vm.createContext({ console, document: { createElement: () => ({ getContext: () => ({ fillRect() {}, drawImage() {} }) }) } });
  vm.runInContext(ra, box, { filename: 'js/rankart.js' });
  const RA = vm.runInContext('RankArt', box);
  const ids = RA.TIERS.concat(['colocacao', 'gladiador']);
  const grids = ids.map((id) => RA.grid(id));
  check('8 ranques com emblema próprio (Bronze, Prata, Ouro, Platina, Diamante, Guardião, Mestre e Besta), mais o da colocação e o do Gladiador',
    RA.TIERS.join() === 'bronze,prata,ouro,platina,diamante,guardiao,mestre,besta' && grids.every((g) => g.length === RA.N * RA.N && g.filter(Boolean).length > 200));
  check('nenhum emblema repete outro (cada ranque se reconhece de longe)', new Set(grids.map((g) => g.join('|'))).size === ids.length);
  check('os emblemas sobem de enfeite com o ranque (o Mestre e a Besta têm mais pixels pintados que o Bronze)', grids[6].filter(Boolean).length > grids[0].filter(Boolean).length && grids[7].filter(Boolean).length > grids[0].filter(Boolean).length);
  check('index.html carrega js/rankart.js antes de js/ranked.js (e depois da tela do jogo)', idx.indexOf('js/rankart.js') > idx.indexOf('js/game.js') && idx.indexOf('js/ranked.js') > idx.indexOf('js/rankart.js'));
  check('o mundo passa as mensagens do Ranqueado para a tela e a tela trata todas (encontrada, mudança, rodada, fim, cancelada e a volta ao jogo)',
    /case 'ranked': this\.emit\('ranked', m\)/.test(wj) && /Ranked\.bind\(\)/.test(gm) && ['found', 'round', 'end', 'cancel', 'sync'].every((ev) => rk.includes("'" + ev + "'")));
  check('a entrada do Ranqueado no Menu › Atividades, antes do Coliseu', /tile\('crest', 'Ranqueado'[\s\S]{0,300}tile\('sword', 'Coliseu'/.test(gm));
  check('as rodadas passam inteiras, sem pular nem acelerar (contra jogador), e o replay confere com o servidor', /title: 'Ranqueado · Rodada '[\s\S]{0,200}locked: true/.test(rk) && /Game\.verifyReplay\(b, msg\.result\)/.test(rk));
  check('os monstros do oponente: a build à vista, sem os atributos e a perfeição (só na luta)', /oppDetail\(mon\) \{ UI\.monsterDetail\(mon, \{ hidePf: true,[^}]*noStats:/.test(rk) && /hidePf: true, onclick: \(\) => this\.oppDetail\(x\)/.test(rk));
  check('nome de jogador vai para a tela só como texto (sem innerHTML com dado de jogador)', !/innerHTML\s*=\s*[^'"]/.test(rk.replace(/innerHTML = ''/g, '')));
}

section('Coliseu (v0.50): a faixa em destaque e as recompensas à vista');
{
  // pedido do dono do jogo: "dar uma reformulada nas recompensas e na estética visual do menu do coliseu, quero que as
  // recompensas fiquem mais visíveis e intuitivas assim como a interface do coliseu"
  const sy = fs.readFileSync(path.join(ROOT, 'js/systems.js'), 'utf8'), pv = fs.readFileSync(path.join(ROOT, 'server/pvp.js'), 'utf8');
  const fn = (name) => { const i = sy.indexOf('  ' + name + '('); return i < 0 ? '' : sy.slice(i, sy.indexOf('\n  },', i)); };
  check('o topo mostra o emblema da faixa, a pontuação, a barra até a próxima faixa e o prêmio da temporada (lutas que faltam)',
    /RankArt\.emblem\(P\.tierId, 96\)/.test(fn('pvpHero')) && /Screens\.pvpBar\(P\.rating, P\.next, P\.tierId\)/.test(fn('pvpHero')) && /Screens\.pvpPrizeLine\(P\.fights, P\.minFights\)/.test(fn('pvpHero')));
  check('cada oponente mostra quanto vale (pontos da vitória e da derrota e o ouro), vindo do servidor', /x\.win/.test(fn('pvpOffersView')) && /x\.loss/.test(fn('pvpOffersView')) && /x\.gold/.test(fn('pvpOffersView'))
    && /const worth = \(oppRating, bot, team\) =>/.test(pv) && /Object\.assign\(\{ i, name: c \? c\.name/.test(pv));
  check('a conta do que a lista mostra é a mesma da luta (Elo, o teto dos Gladiadores e o ouro por winGold)',
    /let win = Math\.max\(1, Math\.round\(K \* \(1 - E\)\)\);\s*if \(bot\) win = Math\.max\(0, Math\.min\(win, Math\.floor\(BOT_CAP - mine\)\)\);/.test(pv)
    && /gold = winGold\(!!defRow, /.test(pv) && /if \(!defRow && dA > 0\) dA = Math\.max\(0, Math\.min\(dA, Math\.floor\(BOT_CAP - mine\.rating\)\)\);/.test(pv));
  check('as recompensas: as de cada vitória (ouro e passe) e as da temporada, faixa por faixa, com a sua em destaque e o pódio',
    /CADA VITÓRIA/.test(fn('pvpRewards')) && /pw\.pass/.test(fn('pvpRewards')) && /P\.tiers\.slice\(\)\.reverse\(\)/.test(fn('pvpRewards')) && /'você está aqui'/.test(fn('pvpRewards')) && /Campeão da Temporada/.test(fn('pvpRewards')));
  check('o resultado da luta mostra a faixa (subiu ou caiu), os pontos, a barra, o ouro e o passe', /'Subiu para a faixa '/.test(fn('pvpResult')) && /Screens\.pvpBar\(pv\.after, pv\.next, pv\.tierId\)/.test(fn('pvpResult')) && /UI\.passGain\(pv\.passXp, pv\.pass\)/.test(fn('pvpResult')));
  check('a defesa com os 3 lugares (vazio tracejado)', /class: 'co-slot'/.test(fn('pvpDefensePanel')));
  // v0.50.1, pedido do dono do jogo: "o lugar aonde ficam as ranqueadas ficou muito contra intuitivo, você tem que ir no
  // coliseu e abaixar todo o leque do coliseu até o final para encontrar as ranqueadas, era muito mais fácil fazer outra
  // aba situada na parte ao lado dos ícones"
  {
    const rk = fs.readFileSync(path.join(ROOT, 'js/ranked.js'), 'utf8'), ui = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
    check('Coliseu e Ranqueado são abas no alto das duas telas, ao lado da seta (o cartão do fim do Coliseu saiu)',
      /ARENA_TABS: \[\['pvp', 'Coliseu', 'sword'\], \['ranked', 'Ranqueado', 'crest'\]\]/.test(sy) && /\[Screens\.arenaHead\('pvp'\), body\]/.test(fn('pvp')) && /box\.appendChild\(Screens\.arenaHead\('ranked'\)\)/.test(rk)
      && /onTab: \(id\) => \(id === 'ranked' \? Screens\.ranked\(\) : Screens\.pvp\(\)\)/.test(sy) && !/pvpRankedCard|co-ranked/.test(sy));
    check('o cabeçalho com abas: uma por tela, a de agora marcada, o título para quem ouve a tela e a seta de voltar de sempre',
      /const tabs = Array\.isArray\(opts\.tabs\)[^]*?class: 'sh-tab' \+ \(on \? ' on' : ''\)[^]*?if \(!on\) opts\.onTab\(id\)/.test(ui) && /tabs \? el\('h1', \{ class: 'sr-only' \}, title\) : null/.test(ui));
  }
  check('nome de jogador vai para a tela só como texto (sem innerHTML com dado de jogador)', !/innerHTML\s*=\s*[^'"]/.test(['pvp', 'pvpOffersView', 'pvpHero', 'pvpLogRow', 'pvpRanking'].map(fn).join('\n').replace(/innerHTML = ''/g, '')));
}

section('Boss Global em grupo (v0.50): o grupo inteiro aparece na luta');
{
  // relato do dono do jogo: "a batalha iniciou sem meu companheiro de equipe tanto para mim quanto para ele". A luta era
  // uma só (tools/test-mmo.js confere), mas a tela só desenhava o treinador de quem olhava e a lista dizia "Seu grupo"
  const sy = fs.readFileSync(path.join(ROOT, 'js/systems.js'), 'utf8'), rd = fs.readFileSync(path.join(ROOT, 'js/render.js'), 'utf8');
  const bv = fs.readFileSync(path.join(ROOT, 'js/battleview.js'), 'utf8'), wsrv = fs.readFileSync(path.join(ROOT, 'server/world.js'), 'utf8');
  check('o servidor manda quem está na luta do grupo (nome, visual e monstros de cada um)', /const group = members\.map\(\(m\) => \{[\s\S]{0,200}name: o\.char\.name, look: o\.char\.look, ids: mine\.monsterIds/.test(wsrv) && /yours: mine\.monsterIds, group,/.test(wsrv));
  check('a luta desenha os treinadores de todo o grupo lado a lado e diz de quem é cada monstro', /playerLooks: members \? members\.map\(\(g\) => g\.look\)/.test(sy) && /this\.playerLooks\.forEach\(\(look, i\) =>/.test(rd)
    && /this\.opts\.owners && this\.opts\.owners\[f\.uid\]/.test(bv) && /'Grupo: ' \+ members\.map\(\(g\) => g\.name\)\.join\(' \+ '\)/.test(sy));
  check('a sala do grupo diz quem falta e por quê (outro mapa, outro canal ou ainda não entrou)', /vocês precisam estar no mesmo canal/.test(sy) && /ninguém enfrenta um Boss Global sozinho/.test(sy) && /em outro canal deste mapa: troquem para o mesmo canal/.test(wsrv));
}

section('Lutas contra chefes e jogadores (v0.45): sem pular nem acelerar');
{
  const bv = fs.readFileSync(path.join(ROOT, 'js/battleview.js'), 'utf8'), sy = fs.readFileSync(path.join(ROOT, 'js/systems.js'), 'utf8');
  const so = fs.readFileSync(path.join(ROOT, 'js/social.js'), 'utf8'), gm = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
  const call = (src, fn) => { const i = src.indexOf(fn); const j = src.indexOf('BattleView.start(battle, {', i); return src.slice(j, j + 600); };
  check('Soberanos, Bosses Globais e a Caçada: sem pular nem acelerar', /locked: true/.test(call(sy, 'onBossFight(m) {')));
  check('Coliseu e duelo (contra jogador): sem pular nem acelerar', /locked: true/.test(call(sy, 'async pvpFight(offer) {')) && /locked: true/.test(call(so, 'playDuel(msg) {')));
  check('natureza, treinadores, a Ilha dos Desafios e os replays continuam com Pular e 2x/4x', !/locked/.test(call(gm, '  fight(ctx, ids) {')) && !/locked/.test(call(sy, 'onChallengeFight(m) {')) && !/locked/.test(call(sy, 'pvpReplay(id) {')));
  check('travada: sem os botões de velocidade e de Pular, sem as teclas 1/2/3, e anda só na velocidade normal', /this\.locked\s*\?\s*\[this\.pauseBtn, this\.detailBtn/.test(bv)
    && /setSpeed\(s\) \{\s*if \(this\.locked\) return;/.test(bv) && /b\.state === 'ended' \|\| this\.locked\) return;/.test(bv) && /this\.acc \+= dt \* \(this\.locked \? 1 : this\.speed\)/.test(bv));
  check('sem o aviso "Luta épica: sem pular nem acelerar" (v0.49, pedido do dono do jogo)', !/'Luta épica/.test(bv) && !/battle-locked/.test(fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8')));
  check('o botão voltar do celular explica que a luta vai até o fim', /BattleView\.locked \? 'A luta está acontecendo! Lutas contra chefes e contra jogadores vão até o fim\.'/.test(gm));
}

section('Atualização na tela inicial (v0.45): confere a versão e atualiza sozinho antes de deixar jogar');
{
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), gm = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
  check('o atualizador (js/updater.js) carrega antes do jogo', html.indexOf('js/updater.js') > 0 && html.indexOf('js/updater.js') < html.indexOf('js/game.js'));
  // o atualizador num contexto próprio: a rede, o relógio, a aba e o recarregar são do teste
  let clock = 1e6, reloads = 0, cfgVersion = null, cfgFail = false, fetched = [], store = {};
  const ctx = vm.createContext({
    console, Math, JSON, Promise, Set, String, Error, setInterval: () => 0, clearTimeout: () => {},
    setTimeout: (fn, ms) => { if (ms < 1000) fn(); return 0; },
    Date: { now: () => clock },
    location: { reload: () => { reloads++; } },
    sessionStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    document: { visibilityState: 'visible', addEventListener: () => {} },
    navigator: {},
    Net: { config: async () => { if (cfgFail) throw new Error('offline'); return { version: cfgVersion }; } },
    fetch: async (f) => { fetched.push(f); return { ok: true, status: 200, text: async () => html, arrayBuffer: async () => new ArrayBuffer(1) }; },
    Screens: { current: 'title' },
  });
  vm.runInContext('const GAME_VERSION = "1.0.0";', ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/updater.js'), 'utf8'), ctx, { filename: 'js/updater.js' });
  const U = vm.runInContext('Updater', ctx);
  const files = U.filesOf(html);
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
  check('baixa o jogo inteiro pela lista do index.html novo (a página, os ' + scripts.length + ' scripts e os estilos)', files.includes('index.html') && scripts.every((f) => files.includes(f)) && files.includes('css/style.css'));
  check('... só caminhos deste site (nada de endereço de fora nem "..")', U.filesOf('<script src="https://x.com/a.js"></script><script src="../a.js"></script><script src="//x/a.js"></script><script src="js/ok.js"></script>').join() === 'index.html,js/ok.js');
  later.push((async () => {
    await null;            // depois das outras seções (o título sai junto com os resultados)
    section('Atualização na tela inicial (v0.45): conferir, baixar, recarregar e travar');
    cfgVersion = '1.0.0';
    let ran = 0;
    await U.gate(() => { ran++; });
    check('versão igual à do servidor: pode jogar', U.state === 'ok' && ran === 1 && reloads === 0);
    // o servidor foi atualizado
    cfgVersion = '1.1.0'; clock += 60e3; fetched = [];
    await U.gate(() => { ran++; });
    await new Promise((r) => setImmediate(r));
    check('versão diferente: os botões de jogar não entram (o jogo atualiza antes)', ran === 1);
    check('... baixa todos os arquivos do jogo novo e recarrega', files.every((f) => fetched.includes(f)) && reloads === 1 && U.state === 'reloading');
    // recarregou, mas a versão não bateu (de novo e de novo): para e pede ajuda, sem recarregar sem fim
    for (let i = 0; i < 4; i++) { U.state = 'idle'; await U.check(true); await new Promise((r) => setImmediate(r)); }
    check('recarregou ' + U.MAX_TRIES + ' vezes sem a versão bater: para e mostra "Tentar de novo"', reloads === U.MAX_TRIES && U.state === 'failed' && U.stuck);
    cfgVersion = '1.0.0';
    U.retry();
    await new Promise((r) => setImmediate(r));
    check('"Tentar de novo" com a versão certa: libera', U.state === 'ok' && !U.stuck);
    // sem internet: não deixa jogar (e tenta de novo sozinho); a conferência de cada minuto, sem conexão, não trava quem já conferiu
    cfgFail = true; clock += 60e3;
    await U.check(true, true);
    const quietOk = U.state === 'ok';
    await U.gate(() => { ran++; });
    check('sem conexão: a conferência de cada minuto não trava, mas para entrar é preciso conferir', quietOk && U.state === 'failed' && ran === 1);
  })().catch((e) => check('atualizador: ' + e.message, false)));
  check('o começo do jogo confere a versão antes de tudo (a volta do login fica para depois da atualização)', /if \(!Updater\.note\(this\.config\.version\)\) \{ Screens\.title\(\); return; \}/.test(gm) && gm.indexOf('Updater.note(') < gm.indexOf('this.authReturn()'));
  const net = fs.readFileSync(path.join(ROOT, 'js/net.js'), 'utf8');
  check('o servidor atualizado (o mundo recusa: bye version; um comando recusa: 426) leva à tela inicial, que atualiza o jogo', /b\.reason === 'version'\) \{ Updater\.outdated\(\); return; \}/.test(gm)
    && /headers\['X-Game-Version'\] = GAME_VERSION/.test(net) && /r\.status === 426\) \{\s*if \(typeof Updater !== 'undefined'\) Updater\.outdated\(\)/.test(net));
  const title = gm.slice(gm.indexOf('  title() {'), gm.indexOf('  googleButton('));
  check('na tela inicial, todo botão que entra no jogo passa pelo atualizador e fica travado até a versão bater', (title.match(/lock\(/g) || []).length >= 6 && (title.match(/gate\(/g) || []).length >= 6 && /Updater\.panel\(locks\)/.test(title) && !/onclick: \(\) => Game\.continueGame\(\)/.test(title));
}

section('Tela inicial (v0.41): a cena do amanhecer com o Coliseu e o logotipo');
{
  // js/titleart.js é só da tela: roda aqui com canvas de mentira (com getImageData/putImageData)
  let bad = 0;
  const mkCtx2 = () => {
    const c = { fillStyle: '', globalAlpha: 1, imageSmoothingEnabled: false };
    const num = (a) => { if (a.some((v) => typeof v === 'number' && !Number.isFinite(v))) bad++; };
    c.fillRect = c.clearRect = (...a) => num(a);
    c.drawImage = (img, ...a) => num(a);
    c.moveTo = c.lineTo = (...a) => num(a);
    c.beginPath = c.closePath = c.fill = c.save = c.restore = () => {};
    c.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) });
    c.getImageData = (x, y, w, h) => c.createImageData(w, h);
    c.putImageData = (img, ...a) => num(a);
    return c;
  };
  const box2 = vm.createContext({ console, Math, Uint8Array, Uint8ClampedArray, document: { createElement: () => { const cv = { width: 0, height: 0 }; const g = mkCtx2(); cv.getContext = () => g; return cv; } } });
  vm.runInContext(`
    var FR = { canvas: document.createElement('canvas'), w: 40, h: 40, ax: 20, ay: 36, top: 4, bottom: 36, left: 4, right: 36 };
    var MonsterSprites = { frame: () => FR, get: () => FR, pump: () => 0, flapPose: () => 'fly0' };
    var Models = { flies: (m) => !!m.fly, hovers: () => false };
    var Avatar = { get: () => FR, idlePose: () => 'idle', pump: () => 0 };
    function pxEllipse(ctx, cx, cy, rx) { ctx.fillRect(cx - rx, cy, rx * 2 + 1, 1); }
  `, box2);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/titleart.js'), 'utf8'), box2, { filename: 'js/titleart.js' });
  const TA = vm.runInContext('TitleArt', box2);
  const glyphOk = [...'BEASTRN'].every((ch) => { const g = TA.GLYPHS[ch]; return g && g.length === 10 && g.every((r) => r.length === g[0].length && /^[#.]+$/.test(r)); });
  check('logotipo com letras próprias: todas as de BEAST ARENA, 10 pixels de altura e largura igual em cada linha', glyphOk);
  const lg2 = TA.buildLogo(['BEAST', 'ARENA']), lg1 = TA.buildLogo(['BEAST ARENA']);
  check('... em duas linhas (celular em pé) e em uma (tela larga), com o brilho e as faíscas só em cima das letras',
    lg2.h > lg1.h && lg1.w > lg2.w && lg2.fill.length > 300 && lg1.fill.length === lg2.fill.length && lg2.fill.every(([x, y]) => x >= 0 && y >= 0 && x < lg2.w && y < lg2.h) && lg2.edge.length > 50);
  // a cena em vários tamanhos: celular em pé (pequeno e grande), deitado, tablet e computador; o palco é onde os
  // monstros ficam de pé (o pé do palco é o alto do painel, ou o pé da tela quando o painel fica do lado)
  const screens = [
    { n: '360x640', vw: 360, vh: 640, st: { x0: 14, x1: 346, y: 300, top: 150 } },
    { n: '390x844', vw: 390, vh: 844, st: { x0: 14, x1: 376, y: 490, top: 210 } },
    { n: '844x390', vw: 844, vh: 390, st: { x0: 14, x1: 450, y: 384, top: 90 } },
    { n: '768x1024', vw: 768, vh: 1024, st: { x0: 14, x1: 754, y: 650, top: 170 } },
    { n: '1366x768', vw: 1366, vh: 768, st: { x0: 14, x1: 930, y: 760, top: 150 } },
  ];
  const sceneFails = [];
  const mons = [{ fly: false }, { fly: true }, { fly: false }, { fly: false }, { fly: false }, { fly: true }];
  for (const sc of screens) {
    const L = TA.plan(sc.vw, sc.vh, sc.st);
    const why = [];
    if (!(Number.isInteger(L.s) && L.s >= 2)) why.push('ampliação ' + L.s);
    if (L.W * L.s < sc.vw || L.H * L.s < sc.vh) why.push('não cobre a tela');
    if (!(L.hz < L.by && L.by < L.gy && L.gy <= L.H - 8)) why.push('horizonte/Coliseu/penhasco fora de ordem');
    if (L.by - L.ch < Math.round(sc.st.top / L.s)) why.push('o Coliseu sobe atrás do logotipo');
    if (L.gy - L.by < 36) why.push('o Coliseu fica atrás dos monstros');
    try {
      const b0 = bad;
      TA.buildBack(L); TA.buildFront(L); TA.makeDyn(L);
      if (bad > b0) why.push('número ruim no desenho');
      if (!L.flags.length || L.torches.length !== 2 || !L.tufts.length) why.push('sem bandeiras, tochas ou capim');
      const list = TA.place(L, mons, { body: 1 });
      const out = list.filter((m) => !m.avatar && (m.x - 16 < L.x0 - 6 || m.x + 16 > L.x1 + 6));
      if (out.length) why.push(out.length + ' monstro(s) fora do palco');
      if (!list.some((m) => m.avatar)) why.push('sem o personagem');
      if (list.some((m, i) => i && list[i - 1].y > m.y)) why.push('ordem de desenho');
    } catch (e) { why.push(e.message); }
    if (why.length) sceneFails.push(sc.n + ': ' + why.join(', '));
  }
  check('a cena cobre a tela em ' + screens.length + ' tamanhos (ampliação inteira), com o Coliseu entre o logotipo e a cabeça dos monstros e todos no palco', !sceneFails.length, sceneFails.join(' | '));
  const idx2 = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), gm2 = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
  check('index.html carrega js/titleart.js antes de js/game.js', idx2.indexOf('js/titleart.js') > 0 && idx2.indexOf('js/game.js') > idx2.indexOf('js/titleart.js'));
  check('a tela inicial monta a cena (TitleArt.mount) com a equipe de quem joga ou a vitrine do servidor, e tem o botão da música',
    /TitleArt\.mount\(box, scene, logo, stage/.test(gm2) && /Game\.teamMons\(\)/.test(gm2) && /Net\.showcase\(\)/.test(gm2) && /'Desligar a música'/.test(gm2));
}

section('Recompensas pelo nível e docilização até o 90 (v0.36)');
{
  // ouro, DNA e cristais das vitórias: crescem com o nível do inimigo, e mais rápido que ele
  const lvls = Array.from({ length: 100 }, (_, i) => i + 1);
  const up = (f) => lvls.every((l) => l === 1 || f(l) >= f(l - 1));
  check('ouro e DNA de vencer um inimigo sobem com o nível dele (e o ouro cresce mais rápido que o nível)',
    up((l) => battleGold(l, 'wild')) && up((l) => battleGold(l, 'trainer')) && up((l) => battleDna(l, 'wild')) && up((l) => battleDna(l, 'trainer'))
    && battleGold(90, 'wild') / battleGold(10, 'wild') > 9 && battleDna(100, 'wild') > 5 * battleDna(1, 'wild'));
  const wc = (l, k) => winCrystals(l, k);
  check('cristais nas vitórias: nenhum nos primeiros níveis, a chance e a quantidade sobem com o nível (treinador e chefe, mais)',
    wc(ECONOMY.crystalWin.from, 'wild').chance === 0 && up((l) => wc(l, 'wild').chance) && up((l) => wc(l, 'wild').n) && wc(90, 'wild').chance > 0.1 && wc(90, 'wild').n >= 2
    && wc(50, 'trainer').chance > wc(50, 'wild').chance && wc(50, 'boss').chance > wc(50, 'trainer').chance && wc(100, 'boss').chance <= 1);
  // drops: quanto mais alto o nível, mais raros
  const dr = (l) => dropRates(l);
  const share = (l, id) => { const w = dr(l).consumables; return w[id] / Object.values(w).reduce((a, b) => a + b, 0); };
  check('drops pelo nível: essências e consumíveis mais frequentes; Tônico dá lugar a Elixir e Semente da Vida',
    up((l) => dr(l).essence) && up((l) => dr(l).consumable) && share(90, 'tonic') < share(5, 'tonic') && share(90, 'elixir') > share(5, 'elixir') && share(90, 'revive') > 3 * share(5, 'revive'));
  check('poções que caem: nenhuma abaixo do nível ' + DROP_RATES.potion.from + '; a Serena e, mais alto, a Harmonia (40), a Etérea (60) e a Astral (80) (v0.42)',
    dr(DROP_RATES.potion.from).potion === 0 && dr(30).potion > 0 && dr(30).potionId === 'serene' && dr(50).potionId === 'harmony' && dr(70).potionId === 'ethereal' && dr(90).potionId === 'astral'
    && up((l) => dr(l).potion) && POTIONS[dr(90).potionId] && !POTIONS[dr(90).potionId].boss);
  // missões: o prêmio sai do nível delas
  const qr = (l, m) => questLevelRewards(l, m);
  check('missões: XP, ouro, DNA e cristais sobem com o nível da missão (a principal rende mais que a secundária)',
    ['xp', 'gold', 'dna', 'crystals'].every((k) => up((l) => qr(l, true)[k]) && up((l) => qr(l, false)[k]) && qr(50, true)[k] > qr(50, false)[k])
    && qr(40, true).xp === Math.round(ECONOMY.quest.main.xp * xpToNext(40)) && qr(100, true).xp > 0);
  const quests = JSON.parse(fs.readFileSync(path.join(ROOT, 'conteudo/missoes.json'), 'utf8'));
  const noLevel = Object.keys(quests).filter((id) => !Number.isInteger(quests[id].level));
  const caps = Object.keys(quests).filter((id) => /^cap\d+_/.test(id)).sort((a, b) => parseInt(a.slice(3), 10) - parseInt(b.slice(3), 10));
  check('toda missão do conteúdo tem o seu nível; os capítulos sobem de nível um a um e o 13 é o da A Verdade (90)',
    !noLevel.length && caps.length === 13 && caps.every((id, i) => i === 0 || quests[id].level > quests[caps[i - 1]].level) && quests.cap13_vazio.level === 90, noLevel.join(', '));
  check('missões sem ouro, DNA e cristais fixos (saem do nível; o conteúdo só soma itens, poções e títulos)',
    Object.values(quests).every((q) => !q.rewards || (q.rewards.gold == null && q.rewards.dna == null && q.rewards.crystals == null)));
  // docilização: no máximo no 90
  check('docilizado: nenhum monstro passa do nível ' + CAPTURE_MAX_LEVEL + ' (do 91 ao 100 vem no ' + CAPTURE_MAX_LEVEL + '; abaixo, no nível dele)',
    CAPTURE_MAX_LEVEL === 90 && capturedLevel(95) === 90 && capturedLevel(100) === 90 && capturedLevel(90) === 90 && capturedLevel(37) === 37 && capturedLevel(1) === 1);
  const gsrc = fs.readFileSync(path.join(ROOT, 'server/game.js'), 'utf8'), bsrc = fs.readFileSync(path.join(ROOT, 'server/bosses.js'), 'utf8'), csrc = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
  check('o servidor dociliza no máximo no 90 (selvagens, bandos e chefes) e a tela avisa antes, com a ficha do 90',
    /level: G\.capturedLevel\(wild\.level\)/.test(gsrc) && /mon\.level > G\.CAPTURE_MAX_LEVEL/.test(bsrc) && /capturedLevel\(wild\.level\)/.test(csrc) && /UI\.CAPTURE_RULE/.test(csrc));
  check('o resultado da luta mostra os cristais e as poções que caíram; o Diário mostra o nível da missão',
    /rw\.crystals/.test(csrc) && /rw\.dropPotions/.test(csrc) && /'Nível ' \+ q\.level/.test(csrc));
}

section('Músicas (v0.37; v0.37.1; v0.38): cada região com um tema só, em três versões (a do mapa, a da luta e a do chefe), com a cara do lugar; a vila e a Ilha dos Desafios');
{
  const box = vm.createContext({ console });
  for (const f of ['js/music.js', 'js/songs.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), box, { filename: f });
  const SONGS = vm.runInContext('MUSIC_SONGS', box), compile = vm.runInContext('musicCompile', box), chordOf = vm.runInContext('musicChord', box);
  const M = vm.runInContext('Music', box), INST = vm.runInContext('MUSIC_INST', box), AMB = vm.runInContext('MUSIC_AMB', box);
  const keys = Object.keys(SONGS);
  const comp = {};
  for (const k of keys) comp[k] = compile(SONGS[k]);
  const broken = keys.filter((k) => comp[k].errors.length);
  check('as ' + keys.length + ' músicas se montam sem erro (notas, acordes, instrumentos, peças, ambiência e compassos que fecham a conta)', !broken.length,
    broken.map((k) => k + ': ' + comp[k].errors.join('; ')).join(' | '));
  check('a conta confere de verdade: compasso que não fecha, peça ou ambiência desconhecida dão erro',
    compile({ bpm: 100, chords: 'C | F', parts: [{ inst: 'flute', notes: 'c5 d5 e5 f5 g5 a5 b5' }] }).errors.length > 0
    && compile({ bpm: 100, chords: 'C', drums: { Q: 'x...............' } }).errors.length > 0 && compile({ bpm: 100, chords: 'C', amb: 'lava' }).errors.length > 0);
  const missing = [];
  for (const b of BIOME_IDS) for (const k of [b, b + '/luta', b + '/chefe']) if (!SONGS[k]) missing.push(k);
  for (const a of MUSIC_AREAS) for (const k of [a, a + '/luta']) if (!SONGS[k]) missing.push(k);
  check('as ' + BIOME_IDS.length + ' regiões têm 3 músicas cada (mapa, luta e chefe); a vila e a Ilha dos Desafios, a do mapa e a da luta; e a tela inicial a dela',
    !missing.length && !!SONGS.title && MUSIC_AREAS.includes('vila') && MUSIC_AREAS.includes('desafios'), missing.join(', '));
  const loops = keys.map((k) => [k, comp[k].loopBeats * 60 / SONGS[k].bpm]);
  check('cada música é um loop de 15 s a 75 s (a introdução toca uma vez só, antes do loop)', loops.every(([, t]) => t >= 15 && t <= 75), loops.filter(([, t]) => t < 15 || t > 75).map(([k, t]) => k + ' ' + t.toFixed(1) + ' s').join(', '));
  // harmonia: nenhuma nota longa da melodia (uma semínima ou mais) a um semitom de uma nota do acorde (a introdução conta)
  const clashes = [];
  for (const k of keys) {
    const song = SONGS[k], c = comp[k], bpb = c.bpb;
    const chordAt = (t) => { const bar = Math.floor(t / bpb) % c.chordBars.length, pos = t - Math.floor(t / bpb) * bpb; let r = c.chordBars[bar][0]; for (const x of c.chordBars[bar]) if (pos + 1e-6 >= x.at) r = x; return r.ch; };
    for (const e of c.events) {
      if (e.drum || !song.parts[e.part].notes || e.d < c.longBeats - 0.01) continue;
      const ch = chordAt(e.t), pcs = ch.iv.map((x) => (ch.root + x) % 12);
      for (const m of e.midi) {
        const pc = ((m % 12) + 12) % 12;
        if (!pcs.includes(pc) && pcs.some((q) => (pc - q + 12) % 12 === 1 || (q - pc + 12) % 12 === 1)) clashes.push(k + ' compasso ' + (Math.floor(e.t / bpb) + 1));
      }
    }
  }
  check('harmonia: nenhuma nota longa da melodia choca (a um semitom) com o acorde do compasso', !clashes.length, clashes.join(', '));
  // v0.37.1: a orquestra do tocador e o som de cada lugar
  const m1 = compile({ bpm: 100, chords: 'A | D', drums: { m: 'x...............' } }).events.filter((e) => e.drum === 'm').map((e) => e.midi % 12);
  check('o tocador tem orquestra: cordas pinçadas de verdade (Karplus-Strong), coro com vogais, metais com sopro e tímpano afinado na nota do acorde',
    !!(INST.harp.ks && INST.pizz.ks && INST.choir.form && INST.choirOo.form && INST.brass.lpEnv && INST.horn.scoop) && m1.join() === '9,2');
  const maps = BIOME_IDS.concat(MUSIC_AREAS.filter((a) => a !== 'vila'));
  const noAmb = maps.filter((k) => !SONGS[k].amb || !AMB[SONGS[k].amb]);
  check('cada mapa de região toca o som do lugar por baixo da música (a água no Rio, o brejo no Pântano, o vento na Montanha, o fogo no Vulcão, o mar na ilha...)', !noAmb.length, noAmb.join(', '));
  const rio = SONGS.river, brejo = SONGS.swamp;
  check('o Rio soa a água: barcarola em 6/8, a harpa em ondas, gotas, eco e a água correndo por baixo',
    rio.amb === 'agua' && rio.meter === 2 && rio.parts.some((p) => p.inst === 'harp' && p.arp) && !!rio.drums.w && rio.parts.some((p) => p.inst === 'drop') && rio.echo > 0
    && SONGS['river/luta'].amb === 'agua' && SONGS['river/chefe'].amb === 'agua');
  const lowMel = (p) => { const ns = String(p.notes).split(/[\s|+]+/).map((t) => vm.runInContext('musicNote', box)(t.replace('^', ''))).filter((x) => x != null); return ns.reduce((a, x) => a + x, 0) / ns.length; };
  check('o Pântano é escuro: lento, em menor, clarinete grave, caixinha de música desafinada, sapos e bolhas no brejo',
    brejo.bpm <= 72 && chordOf(brejo.chords.split(/[\s|]+/)[0]).iv.includes(3) && brejo.parts[0].inst === 'clarinet' && lowMel(brejo.parts[0]) < 62
    && brejo.parts.some((p) => p.inst === 'musicbox') && brejo.amb === 'brejo' && !!brejo.drums.f && !!brejo.drums.u);
  // as lutas: épicas e diferentes entre si (pedido do dono do jogo)
  const battles = keys.filter((k) => /\/(luta|chefe)$/.test(k));
  const ORCH = ['brass', 'horn', 'lowbrass', 'strings', 'lowstr', 'spicc', 'tremolo', 'choir', 'choirOo', 'chant', 'organ'];
  const notEpic = battles.filter((k) => { const s = SONGS[k], d = s.drums || {}; return !((d.m || d.d) && d.y && s.parts.filter((p) => ORCH.includes(p.inst)).length >= 2); });
  check('toda música de luta é épica: orquestra (metais, cordas, coro ou órgão), tímpano ou taiko e prato', !notEpic.length, notEpic.join(', '));
  const fp = (k) => {
    const s = SONGS[k], c0 = chordOf(s.chords.split(/[\s|]+/)[0].split(',')[0]);
    return [c0.root + (c0.iv.includes(3) ? 'm' : ''), s.bpm / (s.unit === 8 ? 2 : 1), (s.meter || 4) + '/' + (s.steps || 4), s.parts[0].inst, Object.keys(s.drums || {}).sort().join(''), s.amb || ''];
  };
  const close = [];
  for (let i = 0; i < battles.length; i++) for (let j = i + 1; j < battles.length; j++) {
    const a = fp(battles[i]), b = fp(battles[j]);
    const d = (a[0] !== b[0]) + (Math.abs(a[1] - b[1]) > 6) + (a[2] !== b[2]) + (a[3] !== b[3]) + (a[4] !== b[4]) + (a[5] !== b[5]);
    if (d < 3) close.push(battles[i] + ' x ' + battles[j]);
  }
  check('as ' + battles.length + ' músicas de luta são diferentes entre si: cada par muda pelo menos 3 de tonalidade, andamento, compasso, solista, percussão e ambiência', !close.length, close.join(', '));
  check('as lutas têm compassos diferentes: giga em 6/8 no Bosque, valsa trágica em 3/4 na Dama das Águas, 7/8 na Rainha do Lodo, 9/8 no Rei Espectral, hino em 3/4 na Guardiã da Alvorada, 5/4 no Tigre da Nevasca',
    SONGS['forest/luta'].steps === 3 && SONGS['river/chefe'].meter === 3 && SONGS['swamp/chefe'].meter === 7 && SONGS['ruins/chefe'].meter === 9 && SONGS['ruins/chefe'].unit === 8
    && SONGS['sanctuary/chefe'].meter === 3 && SONGS['snow/chefe'].meter === 5);
  // v0.37.4 (pedido do dono do jogo): o Bosque tem um tema só, em três versões. A primeira frase do mapa, da luta e do
  // chefe (este em ré menor e em 12/8) tem as mesmas durações e o mesmo desenho (sobe, desce)
  const frase = (k) => {
    const c = comp[k], ev = c.events.filter((e) => !e.drum && e.part === 0 && e.t >= c.introBeats - 1e-6 && e.t < c.introBeats + 16 - 1e-6);
    return ev.map((e, i) => [(e.t - c.introBeats).toFixed(2), e.d.toFixed(2), i ? Math.sign(e.midi[0] - ev[i - 1].midi[0]) : 0].join(':')).join(' ');
  };
  const temaBosque = frase('forest'), bosqueFim = (k) => chordOf(SONGS[k].chords.split(/[\s|]+/)[0].split(',')[0]);
  check('o Bosque tem um tema só: o mapa, a luta e o chefe (em ré menor, em 12/8) começam pela mesma frase, com as mesmas durações e o mesmo desenho',
    temaBosque.split(' ').length >= 30 && frase('forest/luta') === temaBosque && frase('forest/chefe') === temaBosque
    && SONGS.forest.steps === 3 && SONGS['forest/chefe'].meter === 4 && SONGS['forest/chefe'].steps === 3
    && !bosqueFim('forest').iv.includes(3) && bosqueFim('forest/chefe').iv.includes(3) && bosqueFim('forest').root === bosqueFim('forest/chefe').root,
    [frase('forest'), frase('forest/luta'), frase('forest/chefe')].join(' / '));
  // v0.38 (pedido do dono do jogo): cada região tem um tema só, em três versões, como o Bosque. A parte que leva o tema
  // marca o compasso do loop em que ele começa (`tema`); as 12 primeiras notas dela sobem e descem igual no mapa, na luta
  // e no chefe (o andamento, o compasso, o tom e as durações mudam à vontade)
  const desenho = (k) => {
    const s = SONGS[k], c = comp[k], pi = (s.parts || []).findIndex((p) => p.tema);
    if (pi < 0) return null;
    const from = c.introBeats + (s.parts[pi].tema - 1) * c.bpb;
    const ev = c.events.filter((e) => !e.drum && e.part === pi && e.t >= from - 1e-6).slice(0, 12);
    return ev.length < 12 ? null : ev.slice(1).map((e, i) => Math.sign(e.midi[0] - ev[i].midi[0])).join(' ');
  };
  const REGIOES_COM_TEMA = BIOME_IDS.concat(['desafios']);
  const versoes = (b) => [b, b + '/luta', b + '/chefe'].filter((k) => SONGS[k]);
  const semTema = REGIOES_COM_TEMA.filter((b) => { const d = versoes(b).map(desenho); return d.length < 2 || !d[0] || d.some((x) => x !== d[0]); });
  check('cada região tem um tema só, em três versões: a parte marcada com o tema começa pelo mesmo desenho no mapa, na luta e no chefe (as ' + BIOME_IDS.length + ' regiões; a Ilha dos Desafios no mapa e na luta)',
    !semTema.length, semTema.map((b) => b + ': ' + versoes(b).map(desenho).join(' / ')).join(' | '));
  // v0.38.2: o Vazio canta a canção do Sino (a do Santuário) de trás para frente, como o eco que volta do oeste na
  // história, e a luta contra A Verdade termina com ela inteira, para a frente
  const notasDoTema = (k, n, desde) => {
    const s = SONGS[k], c = comp[k], pi = s.parts.findIndex((p) => p.tema);
    const from = c.introBeats + ((desde || s.parts[pi].tema) - 1) * c.bpb;
    return c.events.filter((e) => !e.drum && e.part === pi && e.t >= from - 1e-6).slice(0, n).map((e) => e.midi[0]);
  };
  const sobeDesce = (ns) => ns.slice(1).map((m, i) => Math.sign(m - ns[i])).join(' ');
  const sino = notasDoTema('sanctuary', 20), final = notasDoTema('void/chefe', 20, 25);
  check('o Vazio canta a canção do Sino de trás para frente, e a luta contra A Verdade termina com ela inteira, para a frente',
    sobeDesce(notasDoTema('void', 20)) === sobeDesce(sino.slice().reverse()) && final.map((m) => m % 12).join() === sino.map((m) => m % 12).join(),
    sobeDesce(notasDoTema('void', 20)) + ' / ' + sobeDesce(sino.slice().reverse()));
  check('qual música toca: a da área, a de chefe (sem ela, a de luta) e, numa área sem música, a da vila',
    M.song('forest', 'mapa') === 'forest' && M.song('forest', 'luta') === 'forest/luta' && M.song('forest', 'chefe') === 'forest/chefe'
    && M.song('vila', 'chefe') === 'vila/luta' && M.song('lugar_nenhum', 'mapa') === 'vila' && M.song('lugar_nenhum', 'luta') === 'vila/luta');
  vm.runInContext("var World = { map: { id: 'ilha', music: 'desafios', biome: 'plains' } };", box);
  check('na luta: a do mapa em que se está (o campo "music" vale mais que o bioma); contra chefe, a de chefe da região dele; Coliseu e replays, a da vila',
    M.battleSong({ mode: 'pack', biomeId: 'plains' }, {}) === 'desafios/luta' && M.battleSong({ mode: 'boss', biomeId: 'volcano' }, { music: 'boss' }) === 'volcano/chefe'
    && M.battleSong({ mode: 'pvp', biomeId: 'forest' }, { area: 'vila' }) === 'vila/luta' && M.battleSong({ mode: 'wild', biomeId: 'river' }, { area: 'river' }) === 'river/luta');
  const { loadShared } = require('../server/shared');
  const { loadContent } = require('../server/content');
  const c = loadContent(loadShared());
  const wrong = Object.values(c.maps).filter((m) => M.mapSong(m) !== (m.music || m.biome));
  check('todo mapa toca a música da sua área (a da região do bioma ou a do campo "music")', !wrong.length, wrong.map((m) => m.id).join(', '));
  check('a vila e os estabelecimentos dela tocam a música nova da vila', ['vila', 'casa_de_cura', 'emporio', 'laboratorio', 'saguao_do_coliseu'].every((id) => c.maps[id].music === 'vila' && M.mapSong(c.maps[id]) === 'vila'));
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), at = (f) => html.indexOf('src="' + f + '"');
  const bv = fs.readFileSync(path.join(ROOT, 'js/battleview.js'), 'utf8'), gm = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8'), au = fs.readFileSync(path.join(ROOT, 'js/audio.js'), 'utf8');
  check('a página carrega o tocador e as partituras (depois do som) e as telas pedem a música da área: mapa, luta e chefe',
    at('js/audio.js') > 0 && at('js/music.js') > at('js/audio.js') && at('js/songs.js') > at('js/music.js') && at('js/battleview.js') > at('js/songs.js')
    && /Music\.battleSong\(battle, opts\)/.test(bv) && /Music\.mapSong\(World\.map\)/.test(gm) && /Music\.play\(this\.ctx, this\.musicOut, name\)/.test(au));
}

section('Ilha dos Desafios (v0.37): bandos do nível 100, muito mais fortes, só para grupos');
{
  const { loadShared } = require('../server/shared');
  const { loadContent } = require('../server/content');
  const c = loadContent(loadShared());
  const il = c.maps.ilha_dos_desafios;
  check('a ilha existe: uma cópia por grupo ("private"), com monstros ("challenge", sem "safe"), a música dela e o barco de volta para a vila',
    !!il && il.private && il.challenge && !il.safe && il.music === 'desafios' && il.portals.length === 1 && il.portals[0].to === 'vila');
  check('todo monstro da ilha é do nível 100 e vem num bando grande (de 5 ou 6), de famílias que andam em bando',
    il && il.spawns.length >= 3 && il.spawns.every((sp) => sp.levels[0] === 100 && sp.levels[1] === 100 && sp.packs === 1 && sp.packSize && sp.packSize[0] >= 5 && Object.keys(sp.families).every((f) => PACK_NAMES[f])));
  const npc = c.npcs.barqueira;
  const boat = c.dialogues.barqueira;
  const tp = boat && JSON.stringify(boat).match(/"teleport":\{"map":"ilha_dos_desafios","x":(\d+),"y":(\d+)\}/);
  check('a Capitã Marisol fica na vila e o barco dela leva à ilha (numa célula livre)', npc && npc.map === 'vila' && tp && il.grid[+tp[2] * il.width + +tp[1]] === 1);
  check('custo e prêmio: energia de cada um por luta, cristais garantidos e DNA multiplicado; grupo de 2 ou mais',
    ENERGY.cost.challenge > 0 && ECONOMY.challenge.crystals > 0 && ECONOMY.challenge.dnaMult > 1 && CHALLENGE_PLAYERS === 2 && CHALLENGE_NEAR > 0);
  // motor: só o bando da ilha (setup.challenge no modo de bando) fica mais forte; as outras lutas não mudam
  const rng = makeRng(77);
  const team = Array.from({ length: 6 }, (_, i) => Object.assign(generateMonster({ level: 100, rng }), { id: 'a' + i }));
  const pk = generatePack({ family: 'canine', level: 100, rng, n: 5 }).map((m, i) => Object.assign(m, { id: 'b' + i }));
  const mk = (extra) => new Battle(Object.assign({ teamA: JSON.parse(JSON.stringify(team)), teamB: JSON.parse(JSON.stringify(pk)), biome: 'river', seed: 31, mode: 'pack', pack: 3, tactics: [3, 3], headless: true }, extra));
  const b0 = mk({}), b1 = mk({ challenge: 1 });
  const hp = (b, side) => b.realFighters(side).map((f) => f.maxHp);
  check('bando da ilha: cada membro com ' + CHALLENGE.hp + 'x a vida (e ' + CHALLENGE.dmg + 'x o dano); o grupo do jogador igual',
    CHALLENGE.hp > 1 && CHALLENGE.dmg > 1 && hp(b1, 1).every((v, i) => Math.abs(v / hp(b0, 1)[i] - CHALLENGE.hp) < 1e-9) && hp(b1, 0).every((v, i) => v === hp(b0, 0)[i]));
  const sum = (b) => battleChecksum(runToEnd(b));
  const wild = (extra) => new Battle(Object.assign({ teamA: JSON.parse(JSON.stringify(team.slice(0, 3))), teamB: JSON.parse(JSON.stringify(pk.slice(0, 1))), biome: 'river', seed: 32, mode: 'wild', alpha: 2, tactics: [3, 2], headless: true }, extra));
  check('fora da ilha nada muda: bando sem "challenge" e Alfa (mesmo com o campo) dão a mesma luta', sum(mk({})) === sum(mk({ challenge: 0 })) && sum(wild({})) === sum(wild({ challenge: 1 })));
}

section('App Android e Google Play (v0.39): o app (TWA), as compras, as páginas e a ficha da loja');
{
  const rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  // largura, altura e tipo de cor de um PNG (2 = RGB de 24 bits, 6 = RGBA)
  const png = (f) => { const b = fs.readFileSync(path.join(ROOT, f)); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), color: b[25] }; };
  const gradle = rd('android/app/build.gradle');
  const manifest = rd('android/app/src/main/AndroidManifest.xml');
  const deleg = rd('android/app/src/main/java/com/beastarena/jogo/DelegationService.java');
  const launcher = rd('android/app/src/main/java/com/beastarena/jogo/LauncherActivity.java');
  const ver = (re) => { const m = gradle.match(re); return m ? m[1].split('.').map(Number) : [0]; };
  const atLeast = (v, min) => { for (let i = 0; i < min.length; i++) { if ((v[i] || 0) !== min[i]) return (v[i] || 0) > min[i]; } return true; };
  check('cobrança da Play: módulo 1.2.0 ou mais novo (Play Billing Library 8, exigida desde 31/08/2026)', atLeast(ver(/androidbrowserhelper:billing:([\d.]+)'/), [1, 2, 0]));
  check('SDK alvo e de compilação 36 ou mais (exigência anual da Play)', +((gradle.match(/targetSdk (\d+)/) || [])[1]) >= 36 && +((gradle.match(/compileSdk (\d+)/) || [])[1]) >= 36);
  check('versão do app = versão do jogo (package.json), com versionCode que sempre sobe', /rootProject\.file\('\.\.\/package\.json'\)/.test(gradle) && /vparts\[0\] \* 1000000 \+ vparts\[1\] \* 1000 \+ vparts\[2\]/.test(gradle));
  // v0.40.1: o package.json subiu sem o GAME_VERSION e o servidor mandava o aparelho recarregar sem parar
  // ao entrar no mundo (versão diferente): as três têm de andar juntas
  {
    const pv = JSON.parse(rd('package.json')).version;
    const gv = (rd('js/game.js').match(/const GAME_VERSION = '([^']+)'/) || [])[1];
    const sv = (rd('sw.js').match(/const VERSION = 'beast-arena-v([^']+)'/) || [])[1];
    check('versão igual no package.json, no jogo (GAME_VERSION) e no service worker (' + pv + ' / ' + gv + ' / ' + sv + ')', !!pv && gv === pv && sv === pv);
  }
  check('o app abre o jogo com ?origem=app, e o jogo reconhece (PWA.inApp)', /\/\?origem=app/.test(gradle) && /get\('origem'\) === 'app'/.test(rd('js/pwa.js')));
  check('manifesto: janela de pagamento, serviço da Play e o DelegationService ligado à Digital Goods API',
    /playbilling\.provider\.PaymentActivity/.test(manifest) && /org\.chromium\.intent\.action\.PAY/.test(manifest) && /playbilling\.provider\.PaymentService/.test(manifest)
    && /TRUSTED_WEB_ACTIVITY_SERVICE/.test(manifest) && /registerExtraCommandHandler\(new DigitalGoodsRequestHandler/.test(deleg));
  check('manifesto: Digital Asset Links, App Links conferidos, tela cheia e em pé ou deitado',
    /asset_statements/.test(manifest) && /android:autoVerify="true"/.test(manifest) && /DISPLAY_MODE/.test(manifest) && /SCREEN_ORIENTATION"\s*android:value="any"/.test(manifest));
  check('o jogo abre de preferência no Chrome (só nele as compras da Play funcionam no app)', /com\.android\.chrome/.test(launcher) && /createTwaLauncher/.test(launcher) && /<package android:name="com\.android\.chrome"/.test(manifest));
  const web = JSON.parse(rd('manifest.webmanifest'));
  const colors = rd('android/app/src/main/res/values/colors.xml');
  check('cores do app iguais às do jogo (manifest.webmanifest)', ['colorPrimary', 'backgroundColor'].every((k) => new RegExp('name="' + k + '">' + web.background_color + '<', 'i').test(colors)) && web.theme_color.toLowerCase() === web.background_color.toLowerCase());
  check('a chave de upload e as senhas nunca entram no repositório (android/.gitignore)', ['keystore.properties', '*.jks', '*.keystore'].every((x) => rd('android/.gitignore').includes(x)));
  // ícones: adaptativo (108dp em 5 densidades), antigo (48dp) e a abertura
  const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  const icons = Object.entries(DENS).every(([d, k]) => ['background', 'foreground', 'monochrome'].every((l) => { const i = png('android/app/src/main/res/mipmap-' + d + '/ic_launcher_' + l + '.png'); return i.w === 108 * k && i.h === 108 * k; })
    && png('android/app/src/main/res/mipmap-' + d + '/ic_launcher.png').w === 48 * k && fs.existsSync(path.join(ROOT, 'android/app/src/main/res/drawable-' + d + '/splash.png')));
  check('ícones do app em todas as densidades (adaptativo, monocromático, antigo) e a abertura', icons && /<monochrome/.test(rd('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml')));
  // ficha da loja: ícone 512 (32 bits), destaque 1024x500 e capturas sem transparência, no tamanho da Play
  const ic = png('android/loja/icone-512.png'), fg = png('android/loja/destaque-1024x500.png');
  check('ficha: ícone 512x512 (PNG de 32 bits) e gráfico de destaque 1024x500 (24 bits, sem transparência)', ic.w === 512 && ic.h === 512 && ic.color === 6 && fg.w === 1024 && fg.h === 500 && fg.color === 2);
  const shots = fs.readdirSync(path.join(ROOT, 'android/loja/capturas')).filter((f) => f.endsWith('.png'));
  check('ficha: de 2 a 8 capturas de celular, 24 bits, lados entre 320 e 3840 e no máximo 2:1', shots.length >= 2 && shots.length <= 8 && shots.every((f) => {
    const s = png('android/loja/capturas/' + f);
    return s.color === 2 && Math.min(s.w, s.h) >= 320 && Math.max(s.w, s.h) <= 3840 && Math.max(s.w, s.h) <= 2 * Math.min(s.w, s.h);
  }));
  const len = (f) => [...rd('android/loja/' + f).trim()].length;
  check('ficha: título até 30 letras, descrição curta até 80, completa até 4000 e novidades até 500',
    len('titulo.txt') <= 30 && len('descricao-curta.txt') <= 80 && len('descricao-completa.txt') <= 4000 && len('novidades.txt') <= 500 && len('descricao-completa.txt') > 500);
  // o jogo no app: a página offline responde 200 (o Chrome confere que o app abre sem internet)
  const sw = rd('sw.js');
  check('sem internet, a abertura do app responde 200 com o aviso (exigência do Chrome para TWA)', /new Response\(OFFLINE_PAGE, \{\s*status: 200/.test(sw));
  // páginas legais: termos, privacidade e exclusão, ligadas entre si e com o responsável vindo do servidor
  const legal = ['privacidade.html', 'termos.html', 'excluir-conta.html'].map(rd);
  check('páginas legais: termos, privacidade e exclusão de conta, com o contato preenchido pelo servidor ({{CONTATO}})',
    legal.every((t) => t.includes('{{CONTATO}}') && !/\[(nome|e-mail|data|idade)/.test(t)) && legal[0].includes('termos.html') && legal[1].includes('privacidade.html') && legal[2].includes('termos.html'));
  check('tela inicial com o convidado, o login do Google, o aviso dos termos e os links das páginas legais', /legalLinks\(\)/.test(rd('js/game.js')) && /Ao jogar, você concorda com os /.test(rd('js/game.js'))
    && /Screens\.googleButton\(/.test(rd('js/game.js')) && /'Jogar como convidado'/.test(rd('js/game.js')));
  // v0.40 (pedido do dono do jogo): entrar só com a conta Google, sem senha em lugar nenhum do jogo
  const clientSrc = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')).map((f) => rd('js/' + f)).concat(['index.html', 'excluir-conta.html'].map(rd)).join('\n');
  check('o jogo não pede senha: nenhum campo de senha nem as rotas antigas de cadastro, login e recuperação',
    !/type:\s*'password'|type="password"/.test(clientSrc) && !/api\/auth\/(login|register|recover)\b|api\/account\/(password|recovery)\b|api\/auth\/delete\b/.test(clientSrc));
  check('o service worker deixa as navegações para a API (o login com o Google) com o navegador', /pathname\.startsWith\('\/api\/'\)\) return;/.test(sw));
  const gLogo = rd('icons/google-g.svg');
  check('o botão do Google usa o "G" oficial em cores (icons/google-g.svg)', ['#4285F4', '#EA4335', '#FBBC05', '#34A853'].every((c) => gLogo.includes(c)) && /icons\/google-g\.svg/.test(rd('excluir-conta.html')));
}

Promise.all(later).then(() => {
  console.log(`\n${pass} passaram, ${fail} falharam`);
  process.exitCode = fail ? 1 : 0;
});
