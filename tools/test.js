// =============================================================
// Testes das regras do documento de design (Node, sem navegador).
// Uso:  node tools/test.js
// =============================================================
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
for (const f of ['js/util.js', 'js/data/elements.js', 'js/data/traits.js', 'js/data/abilities.js', 'js/data/families.js',
  'js/data/biomes.js', 'js/data/items.js', 'js/data/world.js', 'js/data/avatar.js', 'js/monster.js', 'js/battle.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
}

let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FALHA ' + name + (info ? '  -> ' + info : '')); }
}
function section(t) { console.log('\n' + t); }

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
  // chefe: imune por mais tempo, mas a carga é quebrada mesmo assim
  const Bm = mon({ family: 'reptile', seed: 94 });
  Bm.boss = { hp: 5, dmg: 1, cc: 0, mechanics: [{ type: 'charge', every: 10, cast: 3, power: 0.5, first: 50 }] };
  const bb = arena([mon({ family: 'canine', seed: 93 })], [Bm], { mode: 'boss' });
  const [pa, boss] = bb.fighters;
  pa.mods = {};
  bb.addStatus(boss, 'stunned', 1, null, pa);
  for (let t = 0; t < 1.05; t += SIM_DT) { bb.time += SIM_DT; bb.updateStatuses(boss, SIM_DT); }
  bb.time += 4;
  check('chefe continua imune 5 s depois (janela de 6 s)', !bb.addStatus(boss, 'stunned', 1, null, pa));
  bb.startCast(boss, boss.boss.mechs[0].ab, boss, 'special', { noEnergy: true });
  check('chefe carregando o golpe', !!(boss.cast && boss.cast.ab.bossMove));
  bb.addStatus(boss, 'stunned', 1, null, pa);
  check('controle quebra a carga mesmo com o chefe imune', !boss.cast && !bb.isCC(boss));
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

section('Funções saem da build: tanque protege, provocação, formação, ressonância e afinidade');
{
  const build = (m, ab, traits) => { Object.assign(m.abilities, ab); m.traits = traits; return m; };
  // o mesmo corpo de Tartaruga (leque de tanque): vira tanque, suporte ou atacante conforme o que se escolhe
  const turtle = () => generateMonster({ family: 'reptile', parts: { body: 1, head: 2, arms: 1, legs: 0 }, element: 'fire', level: 10, rng: makeRng(101) });
  const T = build(turtle(), { basic: 'claw', passive: 'guardian', special1: 'roar', special2: 'guardAlly' }, ['protector']);
  const S = build(turtle(), { basic: 'lifePulse', passive: 'healingAura', special1: 'barrier', special2: 'rejuvenate' }, ['caretaker']);
  const D0 = build(turtle(), { basic: 'claw', passive: 'shell', special1: 'breath', special2: 'tailSwipe' }, ['aggressive']);
  check('mesmo corpo (Tartaruga), builds diferentes: Tanque, Suporte e Atacante', monsterRole(T) === 'tank' && monsterRole(S) === 'support' && monsterRole(D0) === 'striker', [T, S, D0].map(monsterRole).join());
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
  check('na luta: formação (+18%) e Chama Viva (+12%) somam no dano da equipe', Math.abs(bt.teams[0].dmg - 0.30) < 1e-9 && Math.abs(bt.teams[0].dmgTaken + 0.18) < 1e-9);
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
  check('traço principal com afinidade vale 50% a mais; o segundo, metade',
    Math.abs(traitFx(['protector'], 'tank').guard - 0.225) < 1e-9 && Math.abs(traitFx(['protector'], 'striker').guard - 0.15) < 1e-9 && Math.abs(traitFx(['aggressive', 'protector'], 'striker').guard - 0.075) < 1e-9);
}

section('Build: toda habilidade puxa para uma função e toda família monta tanque, suporte e dano');
{
  check('toda habilidade está em BUILD_ROLE', Object.keys(ABILITIES).every((id) => BUILD_ROLE[id]), Object.keys(ABILITIES).filter((id) => !BUILD_ROLE[id]).join());
  // com as partes e os leques da própria família (e um traço dela que combine), cada função da trindade sai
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
  for (const fid of FAMILY_IDS) for (const [nm, roles] of [['tanque', ['tank']], ['suporte', ['support']], ['dano', ['striker', 'ranged', 'controller']]]) if (!reach(fid, roles)) miss.push(fid + ':' + nm);
  check('toda família consegue montar tanque, suporte e dano', !miss.length, miss.join(', '));
}

section('Diferença de nível e Formação contra chefes');
{
  const lv = (level, side) => ({ level, side });
  const w = arena([mon({ family: 'canine', seed: 701 })], [mon({ family: 'canine', seed: 702 })], { mode: 'wild' });
  check('contra a natureza: 10 níveis acima = +25% de dano e o inimigo -25%', Math.abs(w.levelGap(lv(30, 0), lv(20, 1)) - 1.25) < 1e-9 && Math.abs(w.levelGap(lv(20, 1), lv(30, 0)) - 0.75) < 1e-9);
  check('... 10 níveis abaixo atrapalha pouco (-4% e o inimigo +4%)', Math.abs(w.levelGap(lv(20, 0), lv(30, 1)) - 0.96) < 1e-9 && Math.abs(w.levelGap(lv(30, 1), lv(20, 0)) - 1.04) < 1e-9);
  check('... e nunca passa de ±40%', Math.abs(w.levelGap(lv(90, 0), lv(1, 1)) - 1.4) < 1e-9);
  const pv = arena([mon({ family: 'canine', seed: 703 })], [mon({ family: 'canine', seed: 704 })], { mode: 'pvp' });
  check('no Coliseu vale o mesmo para os dois lados (±12% com 10 níveis)', Math.abs(pv.levelGap(lv(30, 0), lv(20, 1)) - 1.12) < 1e-9 && Math.abs(pv.levelGap(lv(30, 1), lv(20, 0)) - 1.12) < 1e-9);
  const [fa, fb] = w.fighters;
  fa.level = 30; fb.level = 20; fa.mods = {}; fa.tfx = {}; fb.mods = {}; fb.tfx = {};
  check('golpe carregado e onda de chefe ignoram a diferença de nível', Math.abs(w.dmgDealtMult(fa, fb, true) / w.dmgDealtMult(fa, fb) - 1 / 1.25) < 1e-9);
  // Formação Completa (builds de tanque, suporte e dano): contra chefe vale o dobro
  const mk = (seed, ab, traits) => { const m = mon({ family: 'reptile', seed, parts: { body: 1, head: 2, arms: 1, legs: 0 } }); Object.assign(m.abilities, ab); m.traits = traits; m.element = ['water', 'fire', 'earth'][seed % 3]; return m; };
  const team = [mk(711, { basic: 'claw', passive: 'guardian', special1: 'roar', special2: 'guardAlly' }, ['protector']),
    mk(712, { basic: 'lifePulse', passive: 'healingAura', special1: 'barrier', special2: 'rejuvenate' }, ['caretaker']),
    mk(713, { basic: 'claw', passive: 'shell', special1: 'breath', special2: 'tailSwipe' }, ['aggressive'])];
  const boss = Object.assign(mon({ family: 'canine', seed: 714 }), { boss: { hp: 5, dmg: 1, cc: 0.3, mechanics: [] } });
  const normal = arena(team.map((m) => JSON.parse(JSON.stringify(m))), [mon({ family: 'canine', seed: 715 })], { mode: 'wild' });
  const vsBoss = arena(team.map((m) => JSON.parse(JSON.stringify(m))), [boss], { mode: 'boss' });
  check('Formação Completa: +18% contra selvagens e +36% contra chefes', normal.teams[0].formation === 'full' && Math.abs(normal.teams[0].dmg - 0.18) < 1e-9 && Math.abs(vsBoss.teams[0].dmg - 0.36) < 1e-9 && Math.abs(vsBoss.teams[0].dmgTaken + 0.36) < 1e-9,
    normal.teams[0].dmg + ' / ' + vsBoss.teams[0].dmg);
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
    check('o mapa inicial é seguro', c.maps[c.world.startMap].safe === true);
    const npcRoles = new Set(Object.values(c.npcs).map((n) => n.role));
    check('há NPCs de cura, loja e laboratório (o jogo depende deles)', npcRoles.has('healer') && npcRoles.has('shop') && npcRoles.has('lab'));
    check('todo bioma tem pelo menos um mapa com monstros', G.BIOME_IDS.every((b) => Object.values(c.maps).some((m) => m.biome === b && m.spawns.length)));
    const trainers = Object.values(c.npcs).filter((n) => n.trainer && n.trainer.biome != null && n.trainer.idx != null);
    check('os 24 treinadores dos 8 locais estão no mundo', new Set(trainers.map((n) => n.trainer.key)).size === 24);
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
  W('mapas/bosque.json', bosque);
  const dlg = J('dialogos/guia.json');
  dlg.nodes.boas_vindas.choices[0].next = 'no_que_nao_existe';
  dlg.nodes.cura.do = [{ gold: 10 }, { voar: true }];
  W('dialogos/guia.json', dlg);
  const quests = J('missoes.json');
  quests.primeiros_passos.steps[3].goal.npc = 'npc_fantasma';
  W('missoes.json', quests);
  const ar = J('arenas/clareira_do_bosque.json');
  ar.props.push(['rock', 240, 320]);
  ar.props.push(['dragao', 200, 200]);
  W('arenas/clareira_do_bosque.json', ar);
  let bad = null;
  try { loadContent(G, dir); } catch (e) { bad = e; }
  const has = (re) => !!bad && bad.errors.some((m) => re.test(m));
  check('conteúdo com problemas não carrega', !!bad);
  check('aponta terreno desconhecido (com a posição)', has(/mapas\/vila\.json: ground 3,5: terreno desconhecido "Q"/));
  check('aponta portal para mapa inexistente', has(/lugar_nenhum/));
  check('aponta NPC em célula bloqueada', has(/npc morador_1: célula \d+,\d+ bloqueada/));
  check('aponta NPC colocado em dois mapas', has(/npc treinador_rio_0: já colocado em bosque/));
  check('aponta opção de diálogo para nó inexistente', has(/dialogos\/guia\.json: nó "boas_vindas": opção 0: next: nó desconhecido no_que_nao_existe/));
  check('aponta efeito de diálogo desconhecido', has(/efeito desconhecido: "voar"/));
  check('aponta missão com NPC inexistente', has(/primeiros_passos: etapa 3: NPC desconhecido: npc_fantasma/));
  check('aponta objeto de arena na entrada das equipes e tipo inválido', has(/clareira_do_bosque\.json: objeto \d+ \(rock\): em cima da entrada/) && has(/tipo inválido \(dragao\)/));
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
  check('tempo do caminho: passo reto 1/v, diagonal raiz(2)/v', Math.abs(t[1] - 0.5) < 1e-9 && Math.abs(t[2] - (0.5 + Math.SQRT2 / 2)) < 1e-9);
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
  const src = read('js/world.js') + read('js/worldview.js') + read('js/social.js') + read('js/systems.js');
  const gen = src.match(/\b(generateMonster|generateWild|findPath|addXp|docilityChance)\s*\(/g);
  check('o cliente do mundo não gera monstros nem calcula caminhos', !gen, gen ? [...new Set(gen)].join(', ') : '');
  const REQ = ['go', 'engage', 'say', 'emote', 'channel', 'idle', 'ping', 'hello', 'whisper', 'boss', 'party', 'trade', 'duel'];
  const sent = [...src.matchAll(/send\(\{\s*t:\s*'([a-z]+)/g)].map((m) => m[1]);
  check('o cliente só envia pedidos ao mundo (' + REQ.join(', ') + ')', sent.length > 0 && sent.every((t) => REQ.includes(t)), [...new Set(sent)].join(', '));
  const html = read('index.html');
  check('conteúdo do mundo não é carregado pela página (vem do servidor)', !/conteudo\//.test(html));
}

console.log(`\n${pass} passaram, ${fail} falharam`);
process.exitCode = fail ? 1 : 0;
