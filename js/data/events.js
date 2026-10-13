'use strict';
// =============================================================
// EVENTOS (v0.31) — dados e regras que rodam nos dois lados (servidor e aparelho).
//
// O primeiro evento é o Festival da Pesca (calendário e prêmios em conteudo/eventos.json):
// quem pesca (coleta da profissão Pescador) pode achar a Minhoca Dourada — mais fácil nos
// recursos mais raros — e com ela joga o mini game de pesca, a mesma mecânica do Stardew
// Valley: o peixe sobe e desce na coluna de água pelo jeito dele (misto, dardo, suave,
// afunda, flutua) e pela dificuldade; segurar o botão sobe a barra verde e soltar deixa
// ela cair (o mesmo peso, a mesma inércia e o mesmo quique); com o peixe dentro da barra a
// medida enche, fora dela esvazia e o peixe "perde tamanho". Encheu, pescou; esvaziou, ele
// fugiu. Às vezes aparece um baú do tesouro, que também precisa ficar dentro da barra. A
// barra cresce com o nível de Pescador.
// v0.41 (pedido do dono do jogo: "muito difícil"): bem mais fácil que o original, que no celular (com o atraso de
// quem toca) quase não dava para pescar: o peixe nada com metade da dificuldade (diffMult), a barra é maior (160 + 10
// por nível), a medida começa em 0,35, enche o dobro (0,004) e esvazia menos (0,002), o baú enche mais rápido e o
// peixe encolhe mais devagar fora da barra. O primeiro toque fisga: sem tocar, o peixe solta a isca. Medido com um
// piloto que reage com atraso de celular (tools/test.js).
// v0.49 (pedido do dono do jogo: "ficou fácil demais, temos que achar um equilíbrio melhor"): do Pescador 4 em diante
// o piloto de celular pegava 100% de tudo, até o lendário. Agora a barra cresce devagar (150 + 3 por nível: no 10, 180,
// antes 260) e a medida começa em 0,3 e enche 0,0035 (a luta dura ~3,3 s com o peixe na barra, antes ~2,7 s): o mesmo
// piloto pega quase todos os comuns, a maioria dos incomuns, metade dos raros e poucos lendários no Pescador 1, e no 10
// quatro de cada cinco raros e quase metade dos lendários; quem joga com atenção pega bem mais.
//
// Determinístico: a mesma sessão (semente sorteada no servidor) e os mesmos toques dão o
// mesmo resultado bit a bit (só + - * / e min/max/abs/floor: nada de seno nem sorteio fora da semente).
// O aparelho joga e manda só EM QUE QUADROS o botão foi apertado e solto; o servidor joga
// de novo (fishGameRun) e decide se pescou, o tamanho, a qualidade e os pontos.
// =============================================================

const FISH_TPS = 60;   // quadros por segundo do mini game (como o original)
const FISH_GAME = {
  height: 568,          // altura da coluna de água (unidades do original; a tela reduz)
  fishMax: 532,         // posição mais baixa do peixe
  targetMax: 548,       // alvo mais baixo
  barBase: 150, barPerLv: 3,    // barra = 150 + 3 x nível de Pescador (o original: 96 + 8; v0.41: 160 + 10)
  diffMult: 0.5,        // o peixe nada com metade da dificuldade da espécie (v0.41)
  gravity: 0.25,        // solto cai, apertado sobe (por quadro)
  inBarDamp: 0.6,       // com o peixe dentro, a barra fica mais "pesada" (mais controle)
  bounce: 2 / 3,        // quique nas pontas
  catchStart: 0.3, catchIn: 0.0035, catchOut: 0.002,   // o original: 0,3 / 0,002 / 0,003 (v0.41: 0,35 / 0,004 / 0,002)
  treasureChance: 0.15, treasureAt: [60, 180], treasureIn: 0.02, treasureOut: 0.008, treasurePts: 25,
  sizeTicks: 72,        // 1,2 s fora da barra: o peixe perde 1 cm (o original: 800 ms)
  maxTicks: 90 * FISH_TPS,      // 90 s sem decidir: a linha arrebenta
  maxToggles: 4000,
  sessionMs: 15 * 60e3,         // a sessão vale 15 min (depois, o peixe foi embora)
};
// jeitos de nadar (os índices são os do original: 0 misto, 1 dardo, 2 suave, 3 afunda, 4 flutua)
const FISH_MOTIONS = ['mixed', 'dart', 'smooth', 'sinker', 'floater'];
const FISH_MOTION_NAMES = { mixed: 'Misto', dart: 'Dardo', smooth: 'Suave', sinker: 'Afunda', floater: 'Flutua' };
const FISH_MOTION_TEXT = {
  mixed: 'sobe e desce sem padrão', dart: 'dá saltos de repente', smooth: 'desliza devagar e sem trancos',
  sinker: 'puxa para o fundo', floater: 'puxa para a superfície',
};
// que raridade morde a minhoca (peso)
const FISH_BITE = { comum: 50, incomum: 27, raro: 14, epico: 7, lendario: 2 };
// qualidade: pelo tamanho com que chegou (fora da barra ele encolhe) e +1 se foi perfeita (sem sair da barra)
const FISH_QUALITY = [
  { id: 'normal', name: 'Normal', mult: 1, color: '#d6dde4' },
  { id: 'prata', name: 'Prata', mult: 1.25, color: '#cfe3f2' },
  { id: 'ouro', name: 'Ouro', mult: 1.5, color: '#ffd43b' },
  { id: 'iridio', name: 'Irídio', mult: 2, color: '#c08bff' },
];
// as espécies do festival: raridade, dificuldade e jeito (como os peixes do original), tamanho (cm) e pontos
// (f: o nome é feminino — "uma Lula", "um Robalo")
const FISH_SPECIES = {
  lambari:  { name: 'Lambari Dourado',      rar: 'comum',    diff: 15,  motion: 'mixed',   size: [6, 18],    pts: 10 },
  tilapia:  { name: 'Tilápia Listrada',     rar: 'comum',    diff: 25,  motion: 'smooth',  size: [12, 34],   pts: 12, f: true },
  carpa:    { name: 'Carpa Prateada',       rar: 'comum',    diff: 32,  motion: 'mixed',   size: [20, 55],   pts: 14, f: true },
  truta:    { name: 'Truta Arco-Íris',      rar: 'incomum',  diff: 45,  motion: 'mixed',   size: [15, 48],   pts: 24, f: true },
  robalo:   { name: 'Robalo Saltador',      rar: 'incomum',  diff: 50,  motion: 'dart',    size: [25, 62],   pts: 26 },
  baiacu:   { name: 'Baiacu Balão',         rar: 'incomum',  diff: 55,  motion: 'floater', size: [10, 32],   pts: 28 },
  enguia:   { name: 'Enguia Elétrica',      rar: 'raro',     diff: 70,  motion: 'smooth',  size: [40, 125],  pts: 45, f: true },
  lula:     { name: 'Lula das Profundezas', rar: 'raro',     diff: 72,  motion: 'sinker',  size: [30, 90],   pts: 48, f: true },
  espada:   { name: 'Peixe-Espada',         rar: 'raro',     diff: 78,  motion: 'dart',    size: [80, 210],  pts: 52 },
  koi:      { name: 'Carpa Koi Imperial',   rar: 'epico',    diff: 85,  motion: 'mixed',   size: [40, 95],   pts: 80, f: true },
  arraia:   { name: 'Arraia Celeste',       rar: 'epico',    diff: 90,  motion: 'floater', size: [60, 165],  pts: 88, f: true },
  leviata:  { name: 'Leviatã Dourado',      rar: 'lendario', diff: 110, motion: 'mixed',   size: [150, 420], pts: 200 },
};
const FISH_IDS = Object.keys(FISH_SPECIES);

// a minhoca do festival (cai na pesca, só enquanto o evento acontece; não se vende nem se troca)
const EVENT_ITEMS = {
  minhoca_dourada: {
    name: 'Minhoca Dourada', kind: 'event', event: 'pesca', sell: 0, bound: true, color: '#ffcc4d',
    desc: 'Isca do Festival da Pesca: cada uma é uma fisgada no mini game de pesca (Eventos › Festival da Pesca). Cai na coleta de pesca, mais fácil nos recursos raros. Não se vende nem se troca.',
  },
};
for (const [id, d] of Object.entries(EVENT_ITEMS)) {
  if (ITEMS[id]) throw new Error('item repetido: ' + id);
  ITEMS[id] = d;
  ITEM_IDS.push(id);
}

// sorteio da fisgada (no servidor, com o gerador dele): qual peixe, o tamanho (0 a 1) e se vem tesouro
function fishRoll(rng) {
  let x = rng() * Object.values(FISH_BITE).reduce((s, w) => s + w, 0);
  let rar = 'comum';
  for (const [r, w] of Object.entries(FISH_BITE)) { x -= w; if (x < 0) { rar = r; break; } }
  const list = FISH_IDS.filter((id) => FISH_SPECIES[id].rar === rar);
  return { fish: list[Math.floor(rng() * list.length)], frac: Math.floor(rng() * 1000) / 1000, treasure: rng() < FISH_GAME.treasureChance };
}

// o mini game: sess = { seed, fish, frac, treasure, lv }. Devolve o estado, que avança um quadro por step(apertado)
function fishGame(sess) {
  const F = FISH_GAME;
  const sp = FISH_SPECIES[sess.fish];
  const rng = makeRng(sess.seed >>> 0);
  const ri = (a, b) => (b <= a ? a : a + Math.floor(rng() * (b - a)));   // inteiro em [a, b), como o Random.Next do original
  const diff = sp.diff * (F.diffMult == null ? 1 : F.diffMult), motion = FISH_MOTIONS.indexOf(sp.motion);
  const barH = F.barBase + F.barPerLv * clamp(sess.lv | 0, 0, 10);
  const minS = sp.size[0], maxS = sp.size[1];
  const g = {
    t: 0, done: false, caught: false, snapped: false, perfect: true, hooked: false,
    pos: F.targetMax, speed: 0, target: (100 - diff) / 100 * F.targetMax, fsa: 0,
    bar: F.height - barH, barH, barSpeed: 0, inBar: true, pressed: false, bounced: 0,
    catch: F.catchStart,
    size: Math.floor(minS + (maxS - minS) * clamp(+sess.frac || 0, 0, 1)) + 1, sizeT: F.sizeTicks, minS, maxS,
    tr: sess.treasure ? { at: ri(F.treasureAt[0], F.treasureAt[1]), pos: 0, shown: false, level: 0, caught: false, inBar: false } : null,
  };
  g.step = (pressed) => {
    if (g.done) return;
    g.pressed = !!pressed;
    if (g.pressed) g.hooked = true;   // o primeiro toque fisga (v0.41)
    g.bounced = 0;
    // 1) de vez em quando o peixe escolhe um alvo novo (o suave só depois de chegar ao anterior)
    if (rng() < diff * (motion !== 2 ? 1 : 20) / 4000 && (motion !== 2 || g.target === -1)) {
      const below = F.targetMax - g.pos, above = g.pos;
      const pct = Math.min(99, diff + ri(10, 45)) / 100;
      g.target = g.pos + ri(Math.trunc(Math.min(-above, below)), Math.trunc(below)) * pct;
    }
    // 2) os que afundam ou flutuam puxam sempre para o mesmo lado
    if (motion === 4) g.fsa = Math.max(g.fsa - 0.01, -1.5);
    else if (motion === 3) g.fsa = Math.min(g.fsa + 0.01, 1.5);
    // 3) acelera rumo ao alvo; parado, às vezes dá um pulinho
    if (Math.abs(g.pos - g.target) > 3 && g.target !== -1) {
      const acc = (g.target - g.pos) / (ri(10, 30) + (100 - Math.min(100, diff)));
      g.speed += (acc - g.speed) / 5;
    } else if (motion !== 2 && rng() < diff / 2000) {
      g.target = g.pos + (rng() < 0.5 ? ri(-100, -51) : ri(50, 101));
    } else g.target = -1;
    // 4) o dardo dispara de repente
    if (motion === 1 && rng() < diff / 1000) g.target = g.pos + (rng() < 0.5 ? ri(-100 - diff * 2, -51) : ri(50, 101 + diff * 2));
    g.target = Math.max(-1, Math.min(g.target, F.targetMax));
    g.pos += g.speed + g.fsa;
    if (g.pos > F.fishMax) g.pos = F.fishMax; else if (g.pos < 0) g.pos = 0;
    // 5) o peixe está dentro da barra? (lá embaixo, com a barra no fundo, conta como dentro)
    g.inBar = g.pos + 12 <= g.bar - 32 + barH && g.pos - 16 >= g.bar - 32;
    if (g.pos >= F.targetMax - barH && g.bar >= F.height - barH - 4) g.inBar = true;
    // 6) a barra: apertado sobe, solto cai; apertar encostado numa ponta zera a velocidade
    let grav = g.pressed ? -F.gravity : F.gravity;
    if (g.pressed && (g.bar === 0 || g.bar === F.height - barH)) g.barSpeed = 0;
    if (g.inBar) grav *= F.inBarDamp;
    g.barSpeed += grav;
    g.bar += g.barSpeed;
    if (g.bar + barH > F.height) { if (g.barSpeed > 1) g.bounced = 1; g.bar = F.height - barH; g.barSpeed = -g.barSpeed * F.bounce; }
    else if (g.bar < 0) { if (g.barSpeed < -1) g.bounced = -1; g.bar = 0; g.barSpeed = -g.barSpeed * F.bounce; }
    // 7) o baú do tesouro: aparece longe da barra e enche a sua medida enquanto está dentro dela
    const tr = g.tr;
    if (tr && g.t >= tr.at) {
      if (!tr.shown) { tr.shown = true; tr.pos = g.bar > 274 ? ri(8, Math.trunc(g.bar) - 20) : ri(Math.min(528, Math.trunc(g.bar) + barH), 500); }
      tr.inBar = tr.pos + 12 <= g.bar - 32 + barH && tr.pos - 16 >= g.bar - 32;
      if (!tr.caught) {
        if (tr.inBar) { tr.level += F.treasureIn; if (tr.level >= 1) { tr.level = 1; tr.caught = true; } }
        else tr.level = Math.max(0, tr.level - F.treasureOut);
      }
    }
    // 8) a medida: enche com o peixe na barra; fora, esvazia e ele encolhe. Antes do primeiro toque (v0.41) só esvazia:
    // sem tocar nenhuma vez o peixe solta a isca (com a pesca mais fácil, a barra parada no fundo pegava os que afundam)
    if (!g.hooked) g.catch -= F.catchOut;
    else if (g.inBar) g.catch += F.catchIn;
    else {
      g.perfect = false;
      if (--g.sizeT <= 0) { g.size = Math.max(minS, g.size - 1); g.sizeT = F.sizeTicks; }
      g.catch -= F.catchOut;
    }
    g.catch = Math.max(0, Math.min(1, g.catch));
    g.t++;
    if (g.catch <= 0) g.done = true;
    else if (g.catch >= 1) { g.done = true; g.caught = true; }
    else if (g.t >= F.maxTicks) { g.done = true; g.snapped = true; }
  };
  return g;
}
// toques: quadros (crescentes) em que o botão muda de estado, começando solto
function fishTogglesOk(toggles) {
  if (!Array.isArray(toggles) || toggles.length > FISH_GAME.maxToggles) return false;
  let last = -1;
  for (const t of toggles) {
    if (!Number.isInteger(t) || t <= last || t > FISH_GAME.maxTicks) return false;
    last = t;
  }
  return true;
}
// joga a sessão inteira com os toques (o servidor confere assim) e devolve o resultado
function fishGameRun(sess, toggles) {
  const g = fishGame(sess);
  let k = 0, pressed = false;
  while (!g.done) {
    while (k < toggles.length && toggles[k] <= g.t) { pressed = !pressed; k++; }
    g.step(pressed);
  }
  return fishResult(sess, g);
}
function fishResult(sess, g) {
  const sp = FISH_SPECIES[sess.fish];
  const frac = clamp((g.size - sp.size[0]) / Math.max(1, sp.size[1] - sp.size[0]), 0, 1);
  let q = frac < 0.33 ? 0 : frac < 0.66 ? 1 : 2;
  const perfect = g.caught && g.perfect;
  if (perfect) q = Math.min(3, q + 1);
  return { caught: g.caught, snapped: g.snapped, ticks: g.t, perfect, size: g.size, frac: Math.round(frac * 1000) / 1000, quality: q, treasure: !!(g.caught && g.tr && g.tr.caught) };
}
// pontos do festival: a espécie x a qualidade, mais o tesouro (só se pescou)
function fishPoints(fish, res) {
  if (!res.caught) return { base: 0, quality: 0, treasure: 0, total: 0 };
  const base = FISH_SPECIES[fish].pts;
  const quality = Math.round(base * (FISH_QUALITY[res.quality].mult - 1));
  const treasure = res.treasure ? FISH_GAME.treasurePts : 0;
  return { base, quality, treasure, total: base + quality + treasure };
}
// barra do mini game (para a tela explicar)
const fishBarSize = (lv) => FISH_GAME.barBase + FISH_GAME.barPerLv * clamp(lv | 0, 0, 10);
