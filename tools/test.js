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
  'js/data/biomes.js', 'js/data/items.js', 'js/monster.js', 'js/battle.js']) {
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
  const r = addXp(m, 50);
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
    const setup = { teamA: A, teamB: B, biome: rng.pick(BIOME_IDS), mode: wild ? 'wild' : 'trainer', seed: rng.int(1, 2e9), bonds };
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

console.log(`\n${pass} passaram, ${fail} falharam`);
process.exitCode = fail ? 1 : 0;
