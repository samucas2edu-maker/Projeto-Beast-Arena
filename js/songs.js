'use strict';
// =============================================================
// As partituras das músicas (v0.37; refeitas na v0.37.1, pedido do dono do
// jogo: "músicas que tenham mais a ver com o mapa" e lutas épicas e bem
// diferentes entre si). O formato e o tocador estão em js/music.js. Chave:
// a área ("vila", a região/bioma do mapa ou a do campo "music" do mapa)
// para a música do mapa, "área/luta" para a luta normal e "área/chefe"
// para a luta contra chefe; "title" é a da tela inicial.
// Mapas: o lugar em som (a água corre no Rio, o Pântano é escuro, o vento
// sopra na Montanha, o fogo estala no Vulcão...). Lutas: orquestra com o
// tempero da região, cada uma com o seu compasso, andamento, tonalidade,
// solista e percussão (a giga celta do Bosque, a valsa trágica da Dama das
// Águas, o 7/8 da Rainha do Lodo, o 5/4 do Tigre da Nevasca...), quase
// todas com uma introdução que toca uma vez. Desde a v0.38 (pedido do dono
// do jogo) cada região tem um tema só, em três versões: o mapa, a luta
// (mais épica) e o chefe (bem mais épico); a parte que leva o tema marca o
// compasso em que ele começa ("tema") e o teste confere o desenho.
// =============================================================

const MUSIC_SONGS = (() => {
  // ajudas: n compassos de pausa (partes), n compassos de silêncio na bateria (w passos por compasso), uma batida no
  // começo a cada n compassos e uma virada no último de n compassos
  const REST = (n) => Array(n).fill('.').join(' | ');
  const SIL = (n, w = 16) => '.'.repeat(w * n);
  const HIT = (n, w = 16) => 'x' + '.'.repeat(w * n - 1);
  const FILL = (n, fill, w = 16) => '.'.repeat(w * (n - 1)) + fill;
  // as mesmas notas n oitavas acima (n negativo: abaixo)
  const OCT = (text, n) => text.replace(/([a-g][#b]?)(-?\d)/g, (m, nota, o) => nota + (Number(o) + n));
  // o mesmo tema em outro compasso (v0.38), com o mesmo desenho: cada compasso de 6 colcheias vira outro. SEIS4: de 6/8
  // (3+3) para 4/4 (8 colcheias: semínima e colcheia viram semínima pontuada e colcheia); TRES4: de 3/4 (2+2+2) para 4/4
  // (o segundo tempo dura o dobro); SETE: de 6 colcheias para 7/8 (a última nota dura uma colcheia a mais)
  const porCompasso = (text, fn) => text.split('|').map((b) => { const k = b.trim().split(/\s+/); return k.length === 6 ? fn(k).join(' ') : b.trim(); }).join(' | ');
  const SEIS4 = (text) => porCompasso(text, (k) => {
    const cell = (a, b, c) => (b === '-' && c !== '-' ? [a, '-', '-', c] : b === '-' && c === '-' ? [a, '-', '-', '-'] : [a, b, c, '-']);
    return cell(k[0], k[1], k[2]).concat(cell(k[3], k[4], k[5]));
  });
  const TRES4 = (text) => porCompasso(text, (k) => k.slice(0, 4).concat(k[3] === '.' ? ['.', '.'] : ['-', '-'], k.slice(4)));
  const SETE = (text) => porCompasso(text, (k) => k.concat(k[5] === '.' ? '.' : '-'));
  // DOZE: de 4/4 (8 colcheias) para 12/8 ou 6/4 (12 colcheias): cada tempo de duas colcheias vira três, a primeira com o
  // dobro (o balanço do 12/8); SEIS8: cada compasso de 4/4 vira dois de 6/8 (a melodia larga sobre o galope)
  const porOito = (text, fn) => text.split('|').map((b) => { const k = b.trim().split(/\s+/); return k.length === 8 ? fn(k) : b.trim(); }).join(' | ');
  const DOZE = (text) => porOito(text, (k) => { const o = []; for (let i = 0; i < 8; i += 2) o.push(k[i], k[i] === '.' ? '.' : '-', k[i + 1]); return o.join(' '); });
  const SEIS8 = (text) => porOito(text, (k) => {
    const meio = (a, c, d) => [a, a === '.' ? '.' : '-', a === '.' ? '.' : '-', c, c === '.' ? '.' : '-', d].join(' ');
    return meio(k[0], k[2], k[3]) + ' | ' + meio(k[4], k[6], k[7]);
  });
  const S = {};

  // ---------------- tela inicial: o tema do Beast Arena (v0.37.1, pedido do dono do jogo: animado e épico, para dar
  // vontade de jogar, no espírito da abertura de Final Fantasy Tactics). Marcha orquestral em ré: rufo e tímpanos
  // abrem a fanfarra dos trompetes; o tema (a célula "ta-ta-ta TAAM") vai das trompas às cordas com o coro e chega ao
  // clímax nos trompetes, coro e sinos, com a cadência heroica si bemol, dó, ré; caixa militar e cordas galopando por
  // baixo o tempo todo ----------------
  const tema = 'a4 - a4 a4 d5 - - - - - e5 - f#5 - g5 - | a5 - - - - - - - g5 - e5 - c5 - - - | f4 - f4 f4 bb4 - - - - - d5 - f5 - g5 - | a5 - - - - - - - g5 - - - e5 - - - | '
    + 'f#5 - f#5 g5 a5 - - - d6 - - - a5 - - - | a5 - a5 bb5 c6 - - - f5 - - - c6 - - - | b5 - b5 c6 d6 - - - g5 - - - b5 - a5 g5 | d6 - - - - - - - c#6 - - - - - - - | '
    + 'f#5 - - - - - - - b5 - - - c#6 - d6 - | d6 - - - - - - - b5 - - - g5 - - - | a5 - - - - - - - f#5 - - - a5 - b5 - | c#6 - - - - - - - e6 - - - - - - - | '
    + 'd6 - - - - - c#6 - b5 - - - f#5 - - - | g5 - - - - - a5 - b5 - - - d6 - - - | e6 - - - - - d6 - b5 - - - g5 - - - | e6 - - - d6 - - - c#6 - - - a5 - - - | '
    + 'f5 - f5 f5 bb5 - - - - - - - d6 - - - | g5 - g5 g5 c6 - - - - - - - e6 - - - | a5 - a5 a5 d6 - - - - - - - f#6 - - - | f#6 - - - e6 - - - d6 - - - a5 - - - | '
    + 'd6 - - - - - - - f6 - - - d6 - - - | e6 - - - - - - - c6 - - - e6 - - - | d6 - - - - - - - bb5 - - - g5 - - - | a5 - - - d6 - - - c#6 - - - e6 - - -';
  const fanfarra = '. | a4 - a4 a4 d5 - - - - - - - - - - - | f4 - f4 f4 bb4 - - - g4 - g4 g4 c5 - - - | a4 - - - d5 - - - c#5 - - - e5 - - -';
  const galope = '1 . 1 1 1 . 1 1 2 . 2 2 3 . 3 3';
  const glissA = '. . . . . . . . a4 c#5 e5 a5 c#6 e6 a6 -';
  const marchaA = 'X..x..x.x.gxX...' + 'X..x..x.x.gx....';
  S.title = {
    name: 'Beast Arena', bpm: 136, reverb: 0.34, gain: 0.86, drumVol: 0.47, echo: 0.08,
    intro: 'D | D | Bb,C | Asus4,A',
    chords: 'D C/D Bb/D C/D | D F G Asus4,A | Bm G D A | Bm G Em Asus4,A | Bb C D D | Bb C Gm Asus4,A',
    parts: [
      { inst: 'horn', notes: tema, on: '1-8', intro: '. | a3 - a3 a3 d4 - - - - - - - - - - - | f3 - f3 f3 bb3 - - - g3 - g3 g3 c4 - - - | a3 - - - d4 - - - c#4 - - - e4 - - -' },
      { inst: 'strings', notes: tema, on: '9-16', vol: 1.12 },
      { inst: 'trumpet', notes: tema, on: '1-8', vol: 0.56, pan: 0.15 },
      { inst: 'trumpet', notes: tema, on: '17-24', intro: fanfarra, vol: 1.2 },
      { inst: 'choir', notes: tema, on: '17-24', vol: 0.35, pan: -0.15 },
      { inst: 'strings', notes: tema, tr: -12, on: '17-24', vol: 0.45, pan: 0.2 },
      { inst: 'glock', notes: tema, on: '17-24', vol: 0.24, pan: 0.3 },
      { inst: 'horn', notes: REST(8) + ' | b4 a4 | g4 d5 | f#4 a4 | e4 c#5 | f#4 b4 | d5 b4 | g4 e4 | d5 c#5 | ' + REST(8), vol: 0.57, pan: -0.25 },
      { inst: 'horn', notes: REST(16) + ' | bb3+f4 d4+bb4 | c4+g4 e4+c5 | d4+a4 f#4+d5 | d4+a4 f#4+d5 | f4+bb4 d4+bb4 | g4+c5 e4+c5 | g4+d5 g4+bb4 | a4+d5 a4+c#5', vol: 0.51, pan: -0.25 },
      { inst: 'harp', notes: REST(7) + ' | ' + glissA + ' | ' + REST(7) + ' | ' + glissA + ' | ' + REST(7) + ' | ' + glissA, intro: '. . . . . . . . d4 f#4 a4 d5 f#5 a5 d6 - | ' + REST(3), vol: 0.75, pan: 0.3 },
      { inst: 'harp', arp: '1 2 3 4 5 4 3 2', oct: 3, on: '9-16', vol: 0.27, pan: 0.3 },
      { inst: 'spicc', arp: galope, oct: 3, vol: 0.26, intro: '. | ' + galope + ' | ' + galope + ' | ' + galope },
      { inst: 'lowstr', bass: 'R R R R R R R R', oct: 2, vol: 0.32, intro: 'R R R R R R R R' },
      { inst: 'lowbrass', bass: 'R - - - - - - -', oct: 2, on: '1-8', vol: 0.45, intro: '. | R - - - - - - - | R - - - R - - - | R - - - R - - -' },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, on: '17-24', vol: 0.45 },
      { inst: 'choir', pad: true, oct: 4, on: '9-16', vol: 0.48, intro: true },
      { inst: 'strings', pad: true, oct: 4, on: '1-8', vol: 0.35, pan: -0.2 },
      { inst: 'tremolo', pad: true, oct: 3, on: [], vol: 0.4, intro: true },
    ],
    introDrums: {
      S: 'gggggggxxxxxxxXX' + SIL(2) + '........ggxxxxXX',
      s: SIL(1) + 'X...............' + 'X..x..x.X..x..x.' + 'X..x..x.........',
      m: 'gggggggxxxxxxxXX' + 'X...............' + 'x.......x.......' + 'x.......ggxxxxXX',
      d: SIL(1) + 'X...............' + 'x.......x.......' + 'x.......x.......',
      y: SIL(1) + HIT(3), e: FILL(4, '........x.......'),
    },
    drums: {
      s: marchaA.repeat(4) + '....x..g....x...'.repeat(8) + 'X.gxX.gxX.gxX.gx'.repeat(3) + 'X.gxX.gxX.gx....' + 'X.gxX.gxX.gxX.gx'.repeat(3) + 'X.gxX.gx........',
      S: (SIL(3) + '............gxxX').repeat(3) + SIL(3) + '........ggxxxxXX' + SIL(3) + '............gxxX' + SIL(3) + '........ggxxxxXX',
      m: 'x.......x.......'.repeat(7) + 'x.......ggxxxxXX' + 'x...............'.repeat(7) + 'x.......ggxxxxXX' + 'x...x...x...x...'.repeat(7) + 'x...x...ggxxxxXX',
      d: 'x.......x.......'.repeat(8) + 'x...............'.repeat(8) + 'x...x...x...x...'.repeat(8),
      y: HIT(8) + HIT(8) + HIT(4) + HIT(4),
      e: FILL(8, '........x.......'),
    },
  };

  // ---------------- Vila Alvorada (v0.37.3, pedido do dono do jogo: tranquila, mas animada e divertida): manhã de sol
  // na praça, em sol maior e com um balanço leve. O assobio canta o tema (notas soltas, saltitantes) com o violão
  // dedilhado e o "pum-pá" do baixo de pau e do pizzicato; na volta a flauta assume, com o clarinete respondendo; no meio,
  // a marimba brinca em colcheias sobre o acordeão, com palmas; e o tema volta com os sininhos. Chocalho, pandeirola e
  // passarinhos ----------------
  const vilaTema = 'd5 . g5 . b5 - a5 g5 | a5 . f#5 . d5 - - . | e5 . g5 . b5 - c6 b5 | a5 - - - g5 . e5 . | '
    + 'd5 . g5 . b5 - a5 g5 | a5 . b5 . c6 - b5 a5 | g5 - e5 - c5 - e5 - | f#5 - - - a5 - c6 - | '
    + 'd5 . g5 . b5 - a5 g5 | a5 . f#5 . d5 - - . | e5 . g5 . b5 - d6 c6 | e6 - - - c6 . g5 . | '
    + 'a5 . c6 . e6 - d6 c6 | b5 - a5 - f#5 - d5 - | g5 - - - b4 . d5 . | g5 - - - . . . . | '
    + 'e5 g5 c6 g5 e5 g5 c6 e6 | f#5 a5 d6 a5 f#5 a5 d6 f#6 | d6 - b5 - f#5 - b5 - | g5 - e5 - b4 - e5 g5 | '
    + 'c6 b5 a5 e5 c5 e5 a5 c6 | d6 c6 a5 f#5 d5 f#5 a5 c6 | b5 - g5 - g5 - e5 - | c6 - a5 - a5 - f#5 - | '
    + 'd5 . g5 . b5 - a5 g5 | a5 . f#5 . d5 - - . | e5 . g5 . b5 - c6 b5 | a5 - - - g5 . e5 . | '
    + 'c6 . a5 . e5 - c6 b5 | a5 - f#5 - d5 - c6 - | b5 - - - g5 . d5 . | g5 - - - . . . .';
  S.vila = {
    name: 'Vila Alvorada', bpm: 116, swing: 0.07, reverb: 0.24, gain: 1.26, drumVol: 0.67, echo: 0.05,
    chords: 'G D/F# Em C | G D C D7 | G D/F# Em C | Am7 D G G | C D Bm Em | Am D G,Em Am,D | G D/F# Em C | Am D7 G G',
    parts: [
      { inst: 'whistle', notes: vilaTema, on: '1-8,25-32' },
      { inst: 'flute', notes: vilaTema, on: '9-16', vol: 0.97 },
      { inst: 'marimba', notes: vilaTema, on: '17-24', pan: 0.1, vol: 0.68 },
      { inst: 'glock', notes: vilaTema, on: '25-32', vol: 0.23, pan: 0.3 },
      { inst: 'clarinet', notes: 'b3 - - - d4 - - - | a3 - - - d4 - - - | g3 - - - b3 - - - | e4 - - - g4 - - - | e4 - - - c4 - - - | f#4 - - - a4 - - - | g4 - - - d4 - - - | b3 - - - - - - -', on: '9-16,25-32', vol: 0.47, pan: -0.3 },
      { inst: 'guitar', arp: '1 3 2 3 4 3 2 3', oct: 3, legato: 2.5, vol: 0.26, pan: 0.3 },
      { inst: 'pizz', arp: '. . x . . . x .', oct: 4, vol: 0.51, pan: -0.25 },
      { inst: 'upright', bass: 'R - - - 5 - - -', oct: 2, vol: 0.4 },
      { inst: 'accordion', pad: true, oct: 4, on: '17-24', vol: 0.3, pan: -0.2 },
      { inst: 'warmpad', pad: true, oct: 4, on: '9-16,25-32', vol: 0.28 },
    ],
    drums: {
      p: 'g.x.g.x.g.x.g.x.',
      k: SIL(8) + 'g.......g.......'.repeat(24),
      j: SIL(8) + '....x.......x...'.repeat(8) + SIL(8) + '....x.......x...'.repeat(8),
      c: SIL(16) + '....x.......x...'.repeat(8) + SIL(8),
      l: FILL(8, '..........g.x.x.'),
      P: SIL(1) + '..........x.....' + SIL(2) + '....x...........' + SIL(5) + '........x.......' + SIL(5),
    },
  };
  // ---------------- Arena da vila: duelos e Coliseu (v0.37.3, pedido do dono do jogo: frenética, energética e épica, o
  // combate glorioso de um coliseu). Mi menor a 176: o gongo, a torcida e a fanfarra abrem; as cordas em semicolcheias e
  // os taikos no 3-3-2 empurram o tempo todo. As trompas chamam, os trompetes respondem com o tema (o arpejo que sobe no
  // 3-3-2) e o coro chega no clímax com as cordas girando; a torcida grita "HEY!" com os metais e, na parada, bate o
  // "pum-pum-palma" antes de as trompas subirem e a fanfarra trazer o gongo de volta ----------------
  const arena = REST(8) + ' | '
    + 'a4 - - c5 - - e5 - a5 - - - - - g5 - | b5 - - - - - - - e5 - - - g5 - b5 - | c6 - - b5 - - g5 - e5 - - - - - g5 - | f#5 - - - - - - - a5 - - - d6 - - - | '
    + 'a4 - - c5 - - e5 - a5 - - - c6 - - - | b5 - - - - - - - g5 - - - e5 - - - | d#5 - - f#5 - - a5 - b5 - - - - - - - | f#5 - - - - - - - b4 c5 d#5 e5 f#5 g5 a5 b5 | '
    + 'e6 - - - - - - - - - - - d6 - c6 - | d6 - - - - - - - a5 - - - f#5 - - - | b5 - - - - - - - f#5 - - - b5 - d6 - | e6 - - - - - - - - - - - b5 - - - | '
    + 'g5 - - c6 - - e6 - - - - - d6 - c6 - | f#5 - - a5 - - d6 - - - - - c6 - a5 - | d#6 - - - - - - - b5 - - - a5 - - - | b5 - - - - - - - . . . . . . . . | '
    + REST(6) + ' | b4 . b4 b4 d#5 - - - b4 . b4 b4 f#5 - - - | b4 . b4 b4 a5 - - - - - - - b5 - - -';
  const fanfarraArena = 'b4 . b4 b4 d#5 - - - b4 . b4 b4 f#5 - - -';
  const tresDois = '1^ 1 3 1^ 1 3 4^ 1 1^ 1 3 1^ 1 3 4^ 3';
  S['vila/luta'] = {
    name: 'Arena da Vila', bpm: 176, reverb: 0.24, gain: 0.87, drumVol: 0.32, amb: 'torcida', ambVol: 1.45,
    intro: 'Em | B7',
    chords: 'Em Em C D | Em Em C B7 | Am Em C D | Am Em B7 B7 | C D Bm Em | C D B7 B7 | Em Em Em Em | C D B7 B7',
    parts: [
      { inst: 'trumpet', notes: arena, intro: '. | ' + fanfarraArena },
      { inst: 'horn', notes: 'e4 - - - b4 - - - | e5 - - - d5 - b4 - | c5 - - - g4 - c5 - | d5 - - - a4 - f#4 - | g4 - - - b4 - e5 - | g5 - - - e5 - b4 - | c5 - - - e5 - g5 - | f#5 - - - d#5 - b4 - | '
        + REST(20) + ' | c4 - - - g4 - - - | d4 - - - a4 - - - | b3 - - - f#4 - - - | a4 - - - b4 - - -', intro: 'e3+b3 - - - - - - - | b3 . b3 b3 d#4 - - - b3 . b3 b3 f#4 - - -', vol: 1.16, pan: -0.2 },
      { inst: 'horn', notes: arena, tr: -12, on: '17-24', vol: 0.47, pan: -0.25 },
      { inst: 'choir', notes: arena, tr: -12, on: '17-24', vol: 0.55, pan: 0.15 },
      { inst: 'spicc', arp: tresDois, oct: 3, vol: 0.19, intro: '. | ' + tresDois },
      { inst: 'spicc', arp: '1 2 3 4 5 4 3 2 1 2 3 4 5 4 3 2', oct: 4, on: '17-24', vol: 0.16, pan: 0.3 },
      { inst: 'lowstr', bass: 'R R R R R R R R', oct: 2, vol: 0.27, intro: 'R - - - - - - - | R R R R R R R R' },
      { inst: 'lowbrass', bass: 'R - - R - - R -', oct: 2, on: '1-24,29-32', vol: 0.39 },
      { inst: 'choir', pad: true, oct: 4, on: '9-16', vol: 0.42 },
      { inst: 'tremolo', pad: true, oct: 4, on: '29-32', vol: 0.43, intro: true },
      { inst: 'shout', arp: 'x . . . . . . .', oct: 4, on: '9-16', vol: 1.83, pan: 0.1 },
      { inst: 'shout', arp: 'x . . x . . x .', oct: 4, on: '17-24', vol: 0.91, pan: 0.1 },
      { inst: 'shout', arp: '. . x . . . x .', oct: 4, on: '25-28', vol: 1.66, pan: 0.1 },
    ],
    introDrums: {
      G: HIT(2),
      S: 'ggggggggxxxxxxXX' + SIL(1),
      d: 'X...............' + 'X...X...X...X...',
      s: SIL(1) + 'x.xxX...x.xxX...',
      m: 'X...............' + '........ggxxxxXX',
      e: FILL(2, '........x.......'),
    },
    drums: {
      d: 'X..x..x.X..x..x.'.repeat(24) + 'X.x.....X.x.....'.repeat(4) + 'X...x...X...x...'.repeat(2) + 'X.x.x.x.X.x.x.x.' + 'X.......X.......',
      k: SIL(8) + 'x.......x.......'.repeat(16) + SIL(8),
      s: '....x.......x...'.repeat(8) + '..g.x..g..g.x.g.'.repeat(16) + SIL(4) + 'x...x...x...x...' + 'x.x.x.x.x.x.x.x.' + 'x.xxX...x.xxX...' + SIL(1),
      S: SIL(7) + '............ggxX' + SIL(15) + '........ggxxxxXX' + SIL(7) + 'ggggggggxxxxxxXX',
      T: SIL(15) + '........xxxx....' + SIL(11) + '........xxxx....' + SIL(4),
      t: SIL(15) + '............xxxx' + SIL(11) + '............xxxx' + SIL(4),
      m: 'x.......x.......'.repeat(24) + 'x...............'.repeat(4) + 'x...x...x...x...'.repeat(3) + 'x.......ggxxxxXX',
      c: SIL(16) + '....x.......x...'.repeat(12) + SIL(4),
      h: SIL(8) + 'x.g.x.g.x.g.x.g.'.repeat(8) + SIL(16),
      j: SIL(16) + 'xgxgxgxgxgxgxgxg'.repeat(8) + 'x.x.x.x.x.x.x.x.'.repeat(4) + SIL(4),
      y: HIT(8) + HIT(8) + HIT(4) + HIT(4) + HIT(8),
      e: FILL(8, '........x.......'),
      G: HIT(16),
    },
  };

  // ---------------- Bosque Verdejante (v0.37.4, pedido do dono do jogo): um tema só, o do bosque, em três versões. No
  // mapa, agitado e feliz mas em paz; na luta, o mesmo tema mais épico e animado; contra o Rei do Bosque, o tema em menor
  // e bem mais épico. Ré maior em 6/8, o balanço da giga celta: a parte A saltita ("da-da-da DAA-da", o arpejo que sobe)
  // e a parte B respira em notas largas ----------------
  const bosqueA = 'a4 d5 f#5 a5 - f#5 | g5 b5 d6 b5 - g5 | f#5 a5 d6 a5 f#5 d5 | e5 f#5 e5 c#5 - a4 | '
    + 'a4 d5 f#5 a5 - f#5 | g5 b5 d6 e6 - d6 | c#6 - a5 g5 - e5 | d5 - - - - .';
  const bosqueB = 'f#5 - - b5 - a5 | g5 - - d5 - g5 | a5 - - f#5 - a5 | e5 - - c#5 d5 e5 | '
    + 'f#5 - - b5 - c#6 | d6 - - b5 - g5 | e6 - d6 c#6 - a5 | d6 - - a5 f#5 e5';
  const bosqueAcordes = 'D G D A | D G A7 D', bosqueBacordes = 'Bm G D A | Bm G Em,A7 D';
  // contracantos: o do clarinete (e das trompas na luta) na parte A e o da trompa na parte B
  const bosqueContraA = 'a4 - - f#4 - - | g4 - - d4 - - | f#4 - - a4 - - | e4 - - c#4 - - | d4 - - f#4 - - | b3 - - d4 - - | e4 - - g4 - - | f#4 - - - - -';
  const bosqueContraB = 'd4 - - - - - | d4 - - b3 - - | d4 - - f#4 - - | c#4 - - e4 - - | d4 - - f#4 - - | g4 - - d4 - - | e4 - - c#4 - - | d4 - - - - -';
  // mapa: a flauta apresenta o tema com a harpa e o "pum-tchi-tchi" do pizzicato; o apito irlandês e o violão assumem na
  // volta (com o clarinete); a parte B vai para as cordas com a trompa, bem calma; e no fim o apito e a rabeca juntos,
  // com o bodhrán, a pandeirola e os sininhos. A mata e os passarinhos o tempo todo
  const bosqueTema = [bosqueA, bosqueA, bosqueB, bosqueA].join(' | ');
  S.forest = {
    name: 'Bosque Verdejante', bpm: 90, meter: 2, steps: 3, reverb: 0.26, drumVol: 0.93, echo: 0.08, amb: 'mata', ambVol: 1.9,
    chords: [bosqueAcordes, bosqueAcordes, bosqueBacordes, bosqueAcordes].join(' | '),
    parts: [
      { inst: 'flute', notes: bosqueTema, on: '1-8', tema: 1 },
      { inst: 'whistle', notes: bosqueTema, on: '9-16,25-32', vol: 1 },
      { inst: 'strings', notes: bosqueTema, on: '17-24', vol: 1.02 },
      { inst: 'fiddle', notes: bosqueTema, on: '25-32', vol: 0.58, pan: 0.2 },
      { inst: 'clarinet', notes: bosqueContraA, on: '9-16', vol: 0.53, pan: -0.3 },
      { inst: 'horn', notes: bosqueContraB, on: '17-24', vol: 0.54, pan: -0.25 },
      { inst: 'harp', arp: '1 3 4 5 4 3', oct: 3, vol: 0.33, pan: 0.25 },
      { inst: 'guitar', arp: 'x . x x . x', oct: 3, on: '9-16,25-32', vol: 0.31, pan: -0.2 },
      { inst: 'pizz', arp: '. x x . x x', oct: 4, on: '1-8,17-24', vol: 0.34, pan: -0.2 },
      { inst: 'upright', bass: 'R - - 5 - -', oct: 2, vol: 0.41 },
      { inst: 'glock', notes: bosqueTema, on: '25-32', vol: 0.22, pan: 0.3 },
      { inst: 'strings', pad: true, oct: 4, on: '25-32', vol: 0.27 },
    ],
    drums: {
      P: ('......' + '...x..' + '......' + '......' + 'x.....' + '......' + '....x.' + '......'
        + '......' + '..x...' + '......' + '......' + '.x....' + '......' + '....x.' + '......'),
      p: SIL(8, 6) + 'x.gx.g'.repeat(24),
      n: SIL(8, 6) + 'x..x..'.repeat(8) + 'g.....'.repeat(8) + 'X.gx.g'.repeat(8),
      j: SIL(24, 6) + '...x..'.repeat(8),
      l: FILL(8, '...g.x', 6),
    },
  };
  // luta: o mesmo tema mais épico e animado (138, ainda em 6/8). A rabeca toma o tema com bodhrán, violão e as cordas
  // galopando; na volta entram o apito, as trompas e os tímpanos; a parte B vai para as trompas e os violinos em oitavas;
  // depois o motivo sobe em sequência nas trompas (si menor, sol, dó e lá: o dó maior emprestado dá o tom heroico) com a
  // rabeca em arpejos, e o tema volta com tudo
  const bosqueDev = 'f#4 b4 d5 f#5 - d5 | g4 b4 d5 g5 - d5 | g4 c5 e5 g5 - e5 | a4 c#5 e5 a5 - e5 | '
    + 'b4 d5 f#5 b5 - f#5 | b4 d5 g5 b5 - g5 | c5 e5 g5 c6 - g5 | c#5 e5 g5 a5 - c#6';
  const bosqueLuta = [bosqueA, bosqueA, bosqueB, REST(8), bosqueA].join(' | ');
  S['forest/luta'] = {
    name: 'Bosque: luta', bpm: 138, meter: 2, steps: 3, reverb: 0.2, gain: 0.82, drumVol: 0.43, amb: 'mata', ambVol: 0.98,
    intro: 'D | A7',
    chords: [bosqueAcordes, bosqueAcordes, bosqueBacordes, 'Bm G C A | Bm G C A7', bosqueAcordes].join(' | '),
    parts: [
      { inst: 'fiddle', notes: bosqueLuta, intro: '. | a4 b4 c#5 d5 e5 g5', tema: 1 },
      { inst: 'whistle', notes: bosqueLuta, on: '9-16,33-40', vol: 0.59, pan: 0.25 },
      { inst: 'horn', notes: [REST(8), bosqueContraA, OCT(bosqueB, -1), bosqueDev, REST(8)].join(' | '), intro: 'd4+a4 - - - - - | c#4+g4 - - - - -', pan: -0.2, vol: 0.83 },
      { inst: 'horn', notes: bosqueLuta, tr: -12, on: '33-40', vol: 0.42, pan: -0.25 },
      { inst: 'strings', notes: bosqueB, on: '17-24', vol: 0.83, pan: 0.15 },
      { inst: 'fiddle', arp: '5 6 7 8 7 6', oct: 3, on: '25-32', vol: 0.48, pan: 0.2 },
      { inst: 'spicc', arp: '1^ 1 1 3^ 3 3', oct: 4, vol: 0.28, pan: 0.3 },
      { inst: 'guitar', arp: 'x . x x . x', oct: 3, on: '1-24,33-40', vol: 0.25, pan: -0.3 },
      { inst: 'lowstr', bass: 'R - R R - R', oct: 2, vol: 0.31, intro: 'R - - - - - | R - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - - -', oct: 2, on: '17-40', vol: 0.37 },
      { inst: 'strings', pad: true, oct: 4, on: '33-40', vol: 0.29 },
    ],
    introDrums: { d: 'X.....' + 'x.xxxX', n: 'X.gx.g' + 'X.xX.X', m: 'x.....' + 'xxxxxX', e: FILL(2, 'x.....', 6) },
    drums: {
      n: 'X.gx.g'.repeat(32) + 'X.gxgg'.repeat(8),
      d: 'x.....'.repeat(8) + 'x..x..'.repeat(16) + 'X.xX.x'.repeat(8) + 'X..x..'.repeat(8),
      m: SIL(8, 6) + 'x.....'.repeat(16) + 'x..x..'.repeat(7) + 'x.xxxX' + 'x..x..'.repeat(8),
      j: SIL(8, 6) + '...x..'.repeat(8) + SIL(16, 6) + '...x..'.repeat(8),
      T: SIL(15, 6) + '...xxx' + SIL(15, 6) + '...xxx' + SIL(8, 6),
      // a caixa de banda de gaitas: nas voltas do tema, na parte B e na sequência, com rufos no fim das frases
      s: SIL(8, 6) + '...x..'.repeat(8) + '...x.x'.repeat(8) + 'x.xx.x'.repeat(8) + '...x.x'.repeat(8),
      S: SIL(7, 6) + '...ggX' + SIL(15, 6) + '...gxX' + SIL(7, 6) + 'ggxxxX' + SIL(8, 6),
      y: HIT(8, 6) + HIT(8, 6) + HIT(4, 6) + HIT(4, 6) + HIT(8, 6) + HIT(4, 6) + HIT(4, 6),
      e: FILL(8, 'x.....', 6),
    },
  };
  // chefe: o Rei do Bosque (lobo ancestral coberto de musgo). O tema em ré menor e em 12/8, bem mais épico: o uivo do Rei
  // abre; as trompas e os metais graves cantam o tema em menor sobre as cordas em colcheias e os taikos; o coro e os
  // violinos repetem lá no alto; na caçada, o uivo, as trompas de caça em quintas, o coro de homens, o tremolo e o vento;
  // e a parte B em menor fecha com tudo (coro, metais, violinos, tímpanos e pratos)
  const reiA = 'a4 d5 f5 a5 - f5 g5 bb5 d6 bb5 - g5 | f5 a5 d6 a5 f5 d5 e5 f5 e5 c#5 - a4 | '
    + 'a4 d5 f5 a5 - f5 g5 bb5 d6 e6 - d6 | c#6 - a5 g5 - e5 d5 - - - - .';
  const reiB = 'f5 - - bb5 - a5 g5 - - d5 - g5 | a5 - - f5 - a5 e5 - - c#5 d5 e5 | '
    + 'f5 - - bb5 - c6 d6 - - bb5 - g5 | d6 - bb5 c#6 - a5 d6 - - - - .';
  const cacada = 'd4 - - a4 - - d5 - - - - - | d4 - - f4 - - bb4 - - - - - | d4 - - g4 - - bb4 - - - - - | c#4 - - e4 - - a4 - - - - -';
  S['forest/chefe'] = {
    name: 'Bosque: chefe', bpm: 120, meter: 4, steps: 3, reverb: 0.28, gain: 0.77, drumVol: 0.46, amb: 'mata', ambVol: 1.01,
    intro: 'Dm | A',
    chords: 'Dm,Gm Dm,A Dm,Gm A7,Dm | Dm,Gm Dm,A Dm,Gm A7,Dm | Dm Bb Gm A | Bb,Gm Dm,A Bb,Gm Gm,A7,Dm,Dm',
    parts: [
      { inst: 'horn', notes: [OCT(reiA, -1), REST(4), cacada, OCT(reiB, -1)].join(' | '), intro: '. | a3 - - e4 - - a4 - - c#5 - -', tema: 1 },
      { inst: 'choir', notes: [REST(4), OCT(reiA, -1), REST(4), OCT(reiB, -1)].join(' | '), vol: 0.88, pan: -0.15 },
      { inst: 'strings', notes: [REST(4), reiA, REST(4), reiB].join(' | '), vol: 0.88, pan: 0.2 },
      { inst: 'trumpet', notes: [REST(12), reiB].join(' | '), vol: 0.72, pan: 0.15 },
      { inst: 'lowbrass', notes: [OCT(reiA, -2), REST(12)].join(' | '), vol: 0.46 },
      { inst: 'whale', notes: [REST(8), 'a5 - - - - - - - - - . .', '.', 'd6 - - - - - - - - - . .', '.', REST(4)].join(' | '), intro: 'a5 - - - - - - - - - . . | .', vol: 1, pan: -0.3 },
      { inst: 'spicc', arp: '1^ 1 1 3 1 1 1^ 1 1 3 1 3', oct: 3, vol: 0.31, pan: 0.3 },
      { inst: 'spicc', arp: '4^ 4 4 6 4 4 4^ 4 4 6 5 6', oct: 4, on: '5-8,13-16', vol: 0.31, pan: -0.3 },
      { inst: 'lowstr', bass: 'R - - R - - R - - R - -', oct: 2, vol: 0.4, intro: 'R - - - - - - - - - - - | R - - - - - - - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - - - R - - - - -', oct: 2, on: '5-16', vol: 0.53 },
      { inst: 'chant', pad: true, oct: 3, on: '9-12', vol: 0.76, intro: true },
      { inst: 'tremolo', pad: true, oct: 4, on: '9-12', vol: 0.46, intro: true },
      { inst: 'tremolo', pad: true, oct: 5, on: '1-4', vol: 0.4, pan: 0.25 },
    ],
    introDrums: {
      d: SIL(1, 12) + 'x..x..x.xxXX',
      m: 'gggggggggxxX' + 'X.....ggxxxX',
      v: 'x...........' + SIL(1, 12),
      e: FILL(2, '......x.....', 12),
    },
    drums: {
      d: 'X.....x.....'.repeat(4) + 'X..x..X..x..'.repeat(4) + 'X.xX..X.xX.x'.repeat(4) + 'X..X..X..X..'.repeat(4),
      m: 'x.....x.....'.repeat(8) + 'x..x..x..x..'.repeat(3) + 'x..x..xxxxxX' + 'x.....x.....'.repeat(3) + 'x.....xxxxxX',
      T: SIL(3, 12) + '......xx....' + SIL(3, 12) + '......xx....' + SIL(7, 12) + '......xx....',
      t: SIL(3, 12) + '........xxxx' + SIL(3, 12) + '........xxxx' + SIL(7, 12) + '........xxxx',
      // a caixa orquestral nos tempos 2 e 4 quando o tema volta, e os rufos que levam de uma parte à outra
      s: SIL(4, 12) + '...x.....x..'.repeat(4) + SIL(4, 12) + '...x.....x..'.repeat(3) + '...x..x.xxxx',
      S: SIL(3, 12) + '......ggxxxX' + SIL(3, 12) + '......ggxxxX' + SIL(3, 12) + 'ggggggxxxxxX' + SIL(4, 12),
      y: HIT(4, 12) + HIT(4, 12) + HIT(4, 12) + HIT(2, 12) + HIT(2, 12),
      e: FILL(4, '......x.....', 12),
      v: SIL(9, 12) + 'x...........' + SIL(6, 12),
    },
  };

  // ---------------- Rio Cristalino (v0.38, pedido do dono do jogo: um tema que lembre água, mais abafado). Mi bemol maior
  // em 6/8, a barcarola: a melodia sobe e desce como onda; e tudo abafado, como ouvido debaixo d'água (o filtro da música
  // inteira vai e vem devagar, como as ondas). A parte B desce para o fundo, em dó menor ----------------
  const rioA = 'bb4 - eb5 g5 - bb5 | d6 - - bb5 - g5 | eb6 - - c6 - g5 | c6 - - - bb5 ab5 | '
    + 'ab5 - - f5 - c5 | d5 - - f5 - ab5 | g5 - - f5 - eb5 | eb5 - - - - .';
  const rioB = 'c5 d5 eb5 g5 - eb5 | ab5 - - c6 - ab5 | g5 - - bb5 - g5 | f5 - - d5 - bb4 | '
    + 'c5 d5 eb5 g5 - c6 | c6 - - eb6 - c6 | ab5 - f5 d5 - bb4 | eb5 - - - - .';
  const rioAc = 'Ebmaj7 Gm/D Cm7 Abmaj7 | Fm7 Bb7 Ebmaj7 Ebmaj7', rioBc = 'Cm Ab Eb Bb | Cm Ab Fm7,Bb7 Eb';
  const rioTema = [rioA, rioA, rioB, rioA].join(' | ');
  // mapa: o vibrafone apresenta o tema sobre a harpa em ondas; a flauta assume com o clarinete por baixo; a parte B no
  // vidro, o fundo do rio; e no fim a flauta com a celesta. Gotas, bolhas e a água correndo
  S.river = {
    name: 'Rio Cristalino', bpm: 58, meter: 2, steps: 3, reverb: 0.42, gain: 1.11, ambVol: 1.19, drumVol: 0.79, echo: 0.16, echoBeats: 0.5, echoFb: 0.35, lp: 1500, lpLfo: [0.07, 450],
    amb: 'agua', ambVol: 1,
    chords: [rioAc, rioAc, rioBc, rioAc].join(' | '),
    parts: [
      { inst: 'vibes', notes: rioTema, on: '1-8', tema: 1 },
      { inst: 'flute', notes: rioTema, on: '9-16,25-32', vol: 0.79 },
      { inst: 'glass', notes: rioTema, on: '17-24', vol: 0.79 },
      { inst: 'celesta', notes: rioTema, on: '25-32', vol: 0.38, pan: 0.3 },
      { inst: 'clarinet', notes: 'g4 - - - - - | f4 - - d4 - - | eb4 - - - - - | c4 - - eb4 - - | c4 - - - - - | d4 - - f4 - - | eb4 - - bb3 - - | g3 - - - - -', on: '9-16,25-32', vol: 0.44, pan: -0.3 },
      { inst: 'harp', arp: '1 3 5 8 5 3', oct: 3, vol: 0.38, pan: 0.25 },
      { inst: 'drop', arp: '. . . . 8 . | . . 6 . . . | . . . . . 7 | . 9 . . . .', oct: 4, vol: 0.48, pan: -0.35 },
      { inst: 'warmpad', pad: true, oct: 4, vol: 0.29 },
      { inst: 'upright', bass: 'R - - 5 - -', oct: 2, vol: 0.4 },
    ],
    drums: {
      w: '..x...' + '.....x' + '...x..' + '......' + '.x....' + '....x.' + '......' + 'x..x..',
      u: '......' + '......' + '....x.' + '......' + '......' + '......' + '.x....' + '......' + SIL(8, 6),
    },
  };
  // luta: o mesmo tema mais épico, em 4/4 (o compasso de 6/8 vira o de 4/4 com o mesmo balanço). As cordas cantam sobre
  // a harpa em ondas de semicolcheias; as trompas assumem; a parte B no coro; e no fim os metais com tudo. Tímpanos que
  // crescem como onda; abafado só um pouco
  const rioLutaTema = SEIS4(rioTema);
  S['river/luta'] = {
    name: 'Rio: luta', bpm: 132, reverb: 0.26, gain: 0.87, drumVol: 0.48, echo: 0.1, lp: 3500, lpLfo: [0.1, 1200], amb: 'agua', ambVol: 0.92,
    intro: 'Bb | Bb7',
    chords: [rioAc, rioAc, rioBc, rioAc].join(' | '),
    parts: [
      { inst: 'strings', notes: rioLutaTema, on: '1-8,17-32', tema: 1 },
      { inst: 'horn', notes: rioLutaTema, tr: -12, on: '9-16,25-32', pan: -0.2, vol: 0.99 },
      { inst: 'brass', notes: rioLutaTema, on: '25-32', vol: 0.68, pan: 0.2 },
      { inst: 'choir', notes: rioLutaTema, tr: -12, on: '17-24', vol: 0.83 },
      { inst: 'harp', arp: '1 2 3 5 6 5 3 2 1 2 3 5 6 7 6 5', oct: 3, vol: 0.27, pan: 0.3 },
      { inst: 'harp', notes: '.', on: [], intro: 'bb3 c4 d4 eb4 f4 g4 bb4 c5 d5 eb5 f5 g5 bb5 c6 d6 eb6 | f6 - - - - - - - - - - - - - - -', vol: 0.6, pan: 0.3 },
      { inst: 'marimba', arp: '5 3 1 3 5 6 5 3', oct: 4, on: '9-32', vol: 0.29, pan: -0.3 },
      { inst: 'spicc', arp: '1 1 3 1 1 3 4 3', oct: 3, vol: 0.29 },
      { inst: 'choirOo', pad: true, oct: 4, on: '1-16', vol: 0.29, intro: true },
      { inst: 'drop', arp: '. . . 9 . . . . . . . . . 7 . .', oct: 4, on: '1-16', vol: 0.4, pan: 0.35 },
      { inst: 'lowstr', bass: 'R - R - R - R -', oct: 2, vol: 0.35, intro: 'R - - - - - - - | R - - - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - - - - -', oct: 2, on: '17-32', vol: 0.45 },
    ],
    introDrums: { m: 'gggggggggxxxxxxX' + 'X...............', e: FILL(2, '........x.......'), w: '..x.....x.....x.' + SIL(1) },
    drums: {
      m: 'x.......x.......'.repeat(7) + 'x.......ggxxxxXX',
      d: 'x.......x.......'.repeat(8) + 'x.....x...x.....'.repeat(24),
      s: SIL(8) + '....x.......x...'.repeat(24),
      k: SIL(8) + 'x.......x.x.....'.repeat(24),
      y: HIT(8) + HIT(8) + HIT(4) + HIT(4) + HIT(8),
      e: FILL(8, '........x.......'),
      w: '...x......x...x.' + '......x.........' + '..x.......x.....' + '.........x....x.',
    },
  };
  // chefe: a Dama das Águas, o tema numa valsa trágica em 3/4 e dó menor (o si natural da menor harmônica). A sereia (coro
  // em "u") canta; as cordas assumem; a parte B é o maremoto (metais, coro, tremolo e rufos); e o tema volta com tudo
  const damaA = 'bb4 - eb5 g5 - bb5 | d6 - - b5 - g5 | eb6 - - c6 - g5 | c6 - - - bb5 ab5 | '
    + 'ab5 - - f5 - c5 | d5 - - f5 - ab5 | g5 - - f5 - d5 | c5 - - - - .';
  const damaB = 'c5 d5 eb5 g5 - eb5 | ab5 - - c6 - ab5 | g5 - - bb5 - g5 | f5 - - d5 - b4 | '
    + 'c5 d5 eb5 g5 - c6 | c6 - - eb6 - c6 | ab5 - f5 d5 - b4 | c5 - - - - .';
  const damaAc = 'Cm7 G7 Cm Ab | Fm7 Ddim G7 Cm', damaBc = 'Cm Ab Eb G7 | Cm Ab Fm,G7 Cm';
  const damaTema = [damaA, damaA, damaB, damaA].join(' | ');
  S['river/chefe'] = {
    name: 'Rio: chefe', bpm: 176, meter: 3, reverb: 0.32, gain: 0.73, drumVol: 0.64, echo: 0.12, lp: 4500, lpLfo: [0.09, 2000], amb: 'agua', ambVol: 1.07,
    intro: 'Cm | Cm | Ab | G7',
    chords: [damaAc, damaAc, damaBc, damaAc].join(' | '),
    parts: [
      { inst: 'choirOo', notes: damaTema, on: '1-8', tema: 1, intro: 'g5 - - - - - | c6 - - - - - | c6 - - - - - | b5 - - - - -' },
      { inst: 'strings', notes: damaTema, on: '9-16,25-32', vol: 1.15 },
      { inst: 'choir', notes: damaTema, tr: -12, on: '17-32', vol: 0.85 },
      { inst: 'brass', notes: damaTema, on: '17-32', vol: 0.86, pan: 0.2 },
      { inst: 'harp', arp: '1 3 5 8 5 3', oct: 3, vol: 0.41, pan: 0.3, intro: '1 3 5 8 5 3' },
      { inst: 'spicc', arp: '. . x . x .', oct: 4, vol: 0.52, pan: -0.2 },
      { inst: 'lowstr', bass: 'R - - - - -', oct: 2, vol: 0.48, intro: 'R - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - - -', oct: 2, on: '17-32', vol: 0.48 },
      { inst: 'tremolo', pad: true, oct: 4, on: '17-24', vol: 0.48, intro: true },
    ],
    introDrums: { m: 'x...........' + SIL(1, 12) + 'x...........' + 'ggggggxxxxxX', e: FILL(4, '....x.......', 12), w: '......x.....' + SIL(3, 12) },
    drums: {
      m: 'x...........'.repeat(7) + 'x...g.g.x.xX' + 'x.....x.....'.repeat(16) + 'x...x...x...'.repeat(8),
      d: SIL(16, 12) + 'x.......x...'.repeat(16),
      S: SIL(15, 12) + 'ggggggxxxxxX' + SIL(7, 12) + 'ggggggxxxxxX' + SIL(8, 12),
      y: HIT(8, 12) + HIT(8, 12) + HIT(4, 12) + HIT(4, 12) + HIT(4, 12) + HIT(4, 12),
      e: FILL(8, '....x.......', 12),
      w: '......x.....' + SIL(1, 12) + '..x.........' + SIL(1, 12) + '.........x..' + SIL(3, 12),
    },
  };

  // ---------------- Pântano Sombrio (v0.38, pedido do dono do jogo: um tema voltado para o terror). Uma canção de ninar
  // sinistra em mi menor e 3/4, na caixinha de música desafinada, sobre os acordes do suspense (menor com sétima maior,
  // sétima com nona menor); a parte B é o pesadelo: a melodia desce em terças paralelas, meio tom por vez, e o baixo
  // escorrega junto. Coração batendo, sussurros, sapos e bolhas de lama ----------------
  const brejoA = 'e5 - - - b4 - | c5 - - - a4 - | b4 - d#5 - f#5 - | e5 - - - - - | '
    + 'g5 - - - d#5 - | e5 - - - c5 - | a4 - b4 - c5 - | b4 - - - - .';
  const brejoB = 'g5 - - - e5 - | f#5 - - - d#5 - | f5 - - - d5 - | e5 - - - c#5 - | '
    + 'eb5 - - - c5 - | d#5 - - - b4 - | c5 - - - a4 - | b4 - - - - .';
  const brejoAc = 'Emmaj7 Ammaj7 B7b9 Emmaj7 | Emmaj7 Cmaj7 B7b9 Emmaj7', brejoBc = 'Cmaj7 B7 Bb A7 | Cm B7b9 Ammaj7 B7b9';
  // o baixo que escorrega no pesadelo (meio tom por vez)
  const brejoDesce = 'e3 - - - - - | d#3 - - - - - | d3 - - - - - | c#3 - - - - - | c3 - - - - - | b2 - - - - - | c3 - - - - - | b2 - - - - .';
  // mapa: a caixinha de música sozinha com o coração batendo; o clarinete grave repete a canção uma oitava abaixo, com o
  // tremolo das cordas e sussurros; no pesadelo, vozes em "u" descem com a melodia, o baixo escorrega e as cordas gritam
  S.swamp = {
    name: 'Pântano Sombrio', bpm: 66, meter: 3, reverb: 0.42, gain: 1.08, drumVol: 0.82, echo: 0.16, amb: 'brejo', ambVol: 2.22,
    chords: [brejoAc, brejoAc, brejoBc].join(' | '),
    parts: [
      { inst: 'clarinet', notes: [REST(8), OCT(brejoA, -1), brejoDesce].join(' | '), pan: -0.2 },
      { inst: 'musicbox', notes: [brejoA, brejoA, brejoB].join(' | '), on: '1-16', tema: 1, vol: 1.41 },
      { inst: 'choirOo', notes: [REST(16), brejoB].join(' | '), vol: 0.54 },
      { inst: 'screech', notes: [REST(20), 'g6 - - - - .', '.', 'g#6 - - - - .', '.'].join(' | '), vol: 0.76, pan: 0.3 },
      { inst: 'tremolo', pad: true, oct: 4, on: '9-24', vol: 0.35 },
      { inst: 'glass', pad: true, oct: 4, on: '1-8', vol: 0.3 },
      { inst: 'drone', bass: 'R - - - - -', oct: 2, vol: 0.5 },
    ],
    drums: {
      H: 'x...........'.repeat(16) + 'x.....x.....'.repeat(8),
      W: SIL(3, 12) + '......x.....' + SIL(5, 12) + '..x.........' + SIL(5, 12) + '......x.....' + SIL(2, 12) + '..x.........' + SIL(4, 12) + '......x.....',
      f: '......x.....' + SIL(2, 12) + '..x.........' + SIL(2, 12) + '........x...' + SIL(1, 12),
      u: SIL(1, 12) + '....x.......' + SIL(2, 12) + '.........x..' + SIL(1, 12) + '..x.........' + SIL(1, 12),
      i: '..x.....x...' + SIL(3, 12),
    },
  };
  // luta: a canção vira caçada em 4/4. O coro canta a canção grave sobre as cordas em semicolcheias e os taikos; os metais
  // a repetem com guinchos das cordas; no pesadelo, o baixo escorrega sob o tremolo e os tímpanos; e tudo junto no fim
  const brejoLuta = TRES4([brejoA, brejoA, brejoB, brejoA].join(' | '));
  S['swamp/luta'] = {
    name: 'Pântano: luta', bpm: 140, reverb: 0.3, gain: 1.12, drumVol: 0.28, echo: 0.1, amb: 'brejo', ambVol: 1.2,
    intro: 'Emmaj7 | B7b9',
    chords: [brejoAc, brejoAc, brejoBc, brejoAc].join(' | '),
    parts: [
      { inst: 'choir', notes: brejoLuta, tr: -12, on: '1-8,25-32', tema: 1 },
      { inst: 'brass', notes: brejoLuta, on: '9-16,25-32', vol: 0.79, pan: 0.2 },
      { inst: 'strings', notes: brejoLuta, on: '17-24', vol: 0.89 },
      { inst: 'musicbox', notes: '.', on: [], intro: 'e5 - - - - - b4 - | c5 - - - - - a4 -' },
      { inst: 'screech', notes: [REST(3), 'b5 - - - . . . .', REST(3), 'b5 - - - . . . .', REST(3), 'd#6 - - - . . . .', REST(2), 'c6 - - - . . . .', REST(17)].join(' | '), vol: 0.91, pan: 0.3 },
      { inst: 'spicc', arp: '1 1 2 1 1 3 1 2 1 1 2 1 4 3 2 1', oct: 3, vol: 0.2, pan: -0.25 },
      { inst: 'lowstr', notes: [REST(16), TRES4(brejoDesce), REST(8)].join(' | '), vol: 0.58 },
      { inst: 'lowbrass', bass: 'R - - R - - R -', oct: 2, on: '1-16,25-32', vol: 0.35 },
      { inst: 'tremolo', pad: true, oct: 4, on: '17-24', vol: 0.33 },
      { inst: 'spicc', arp: '5 5 6 5 5 6 5 7 5 5 6 5 8 7 6 5', oct: 4, on: '9-16,25-32', vol: 0.21, pan: 0.3 },
    ],
    introDrums: { H: 'x.......x.......' + 'x...x...x.x.x.xx', W: 'x...............' + SIL(1), m: SIL(1) + '........ggxxxxXX', e: FILL(2, '........x.......') },
    drums: {
      d: 'X...x.x.X...x.x.'.repeat(16) + 'x.......x.......'.repeat(8) + 'X...x.x.X...x.x.'.repeat(8),
      k: 'x.x.....x.x.....',
      T: SIL(7) + '........xx.xx.xx' + SIL(7) + '........xx.xx.xx' + SIL(15) + '........xx.xx.xx',
      m: 'x...............'.repeat(16) + 'x...x...x...x...'.repeat(7) + 'x...x...ggxxxxXX' + 'x.......x.......'.repeat(8),
      S: SIL(23) + '........ggxxxxXX' + SIL(8),
      y: HIT(8),
      e: FILL(8, '........x.......'),
      W: SIL(4) + '..x.............' + SIL(11) + '........x.......' + SIL(15),
    },
  };
  // chefe: a Rainha do Lodo, a canção torta em 7/8 (2+2+3) no órgão, com os metais graves e os taikos; o coro a repete com
  // os metais; o pesadelo com guinchos, tímpanos e o baixo escorregando; e a canção volta com tudo
  const rainha = SETE([brejoA, brejoA, brejoB, brejoA].join(' | '));
  S['swamp/chefe'] = {
    name: 'Pântano: chefe', bpm: 300, meter: 7, unit: 8, steps: 2, reverb: 0.32, gain: 0.93, drumVol: 0.35, echo: 0.1, amb: 'brejo', ambVol: 1.43,
    intro: 'Emmaj7 | B7b9',
    chords: [brejoAc, brejoAc, brejoBc, brejoAc].join(' | '),
    parts: [
      { inst: 'organ', notes: rainha, on: '1-8,17-32', tema: 1 },
      { inst: 'choir', notes: rainha, tr: -12, on: '9-16,25-32', vol: 0.91 },
      { inst: 'brass', notes: rainha, on: '9-16,25-32', vol: 0.7, pan: 0.2 },
      { inst: 'screech', notes: [REST(17), 'f#6 - - - - - .', '.', 'g6 - - - - - .', '.', 'd#6 - - - - - .', '.', 'c6 - - - - - .', REST(8)].join(' | '), vol: 0.84, pan: 0.3 },
      { inst: 'spicc', arp: '1 1 3 1 1 3 1 1 4 1 1 3 2 1', oct: 3, vol: 0.23, pan: -0.25 },
      { inst: 'lowbrass', bass: 'R - - - R - - - R - - - - -', oct: 2, vol: 0.38, intro: 'R - - - - - - - - - - - - -' },
      { inst: 'lowstr', notes: [REST(16), SETE(brejoDesce), REST(8)].join(' | '), vol: 0.67 },
      { inst: 'tremolo', pad: true, oct: 4, on: '17-24', vol: 0.36, intro: true },
      { inst: 'choirOo', pad: true, oct: 4, vol: 0.4, on: [], intro: true },
    ],
    introDrums: { m: 'gggggggggxxxxX' + 'X.....ggxxxxxX', u: '....x.........' + SIL(1, 14), H: 'x.....x.......' + 'x...x...x.x.xx' },
    drums: {
      d: 'X...x...X.x...'.repeat(16) + 'x.......x.....'.repeat(8) + 'X...x...X.x.x.'.repeat(8),
      m: 'x.......x.....'.repeat(7) + 'x.......ggxxxX' + 'x.......x.....'.repeat(16) + 'x...x...x.x.xX'.repeat(8),
      T: SIL(7, 14) + '........xx.xxx' + SIL(15, 14) + '........xx.xxx' + SIL(8, 14),
      y: HIT(8, 14),
      e: FILL(8, '.......x......', 14),
      u: SIL(2, 14) + '.........x....' + SIL(5, 14) + '...x..........' + SIL(7, 14) + '..........x...' + SIL(5, 14) + '....x.........' + SIL(9, 14),
    },
  };

  // ---------------- Montanha Rochosa (v0.38, a escolha ficou com a gente): o mosteiro da Monja Mei no alto das pedras.
  // Um tema pentatônico em ré (ré, fá, sol, lá, dó), majestoso e largo, de quintas e quartas, sobre a harmonia dórica; a
  // parte B sobe ao cume. Flauta de bambu com sopro, koto, sino de templo, gongo, monges, o vento e o eco da montanha
  // ----------------
  const montA = 'd5 - - - a4 - - - | c5 - - - d5 - f5 - | g5 - - - f5 - d5 - | a5 - - - - - - - | '
    + 'd6 - - - c6 - a5 - | g5 - - - a5 - c6 - | d6 - - - c6 - a5 g5 | a5 - - - - - - .';
  const montB = 'd6 - - - c6 - a5 - | g5 - - - a5 - c6 - | d6 - - - f6 - d6 - | c6 - - - a5 - g5 - | '
    + 'f5 - - - g5 - a5 - | d6 - - - c6 - a5 - | g5 - - - a5 - - - | d5 - - - - - - .';
  const montAc = 'Dm F Gm7 Am7 | Dm7 C Bbmaj7 Asus4', montBc = 'Bbmaj7 C Dm Am7 | Bbmaj7 F A7sus4 Dm';
  // mapa: a flauta de bambu sozinha com o koto e o sino do templo; a trompa responde ao longe (o eco da montanha) com os
  // monges; no cume, as cordas e a flauta
  S.mountain = {
    name: 'Montanha Rochosa', bpm: 84, reverb: 0.4, gain: 1.06, drumVol: 0.64, echo: 0.24, echoBeats: 1.5, echoFb: 0.4, amb: 'vento', ambVol: 3.16,
    chords: [montAc, montAc, montBc].join(' | '),
    parts: [
      { inst: 'panflute', notes: [montA, montA, montB].join(' | '), on: '1-8,17-24', tema: 1 },
      { inst: 'horn', notes: [montA, montA, montB].join(' | '), tr: -12, on: '9-16', pan: -0.3, vol: 1.05 },
      { inst: 'koto', arp: '1 3 4 5 4 3 4 3', oct: 3, vol: 0.4, pan: 0.3 },
      { inst: 'chant', pad: true, oct: 3, on: '9-24', vol: 0.6 },
      { inst: 'strings', pad: true, oct: 4, on: '17-24', vol: 0.3 },
      { inst: 'bell', notes: 'd5 - - - - - - - | . | . | .', vol: 0.74, pan: -0.2 },
      { inst: 'lowstr', bass: 'R - - - - - - -', oct: 2, vol: 0.39 },
    ],
    drums: {
      G: HIT(24),
      d: SIL(8) + HIT(2).repeat(8),
      v: SIL(2) + '........x.......' + SIL(6) + '..x.............' + SIL(5) + '........x.......' + SIL(7) + '....x...........',
    },
  };
  // luta: os taikos do mosteiro (o conjunto inteiro, com o sininho de mão) e o koto em semicolcheias; a flauta de bambu
  // canta o tema, as trompas e as cordas o levam adiante, a parte B vai para os metais com os monges, e tudo junto no fim
  const montTema = [montA, montA, montB, montA].join(' | ');
  S['mountain/luta'] = {
    name: 'Montanha: luta', bpm: 152, reverb: 0.26, gain: 0.91, drumVol: 0.36, echo: 0.08, amb: 'vento', ambVol: 1.62,
    intro: 'Dm | Asus4',
    chords: [montAc, montAc, montBc, montAc].join(' | '),
    parts: [
      { inst: 'panflute', notes: montTema, on: '1-8', tema: 1 },
      { inst: 'horn', notes: montTema, tr: -12, on: '9-16,25-32', pan: -0.2, vol: 0.93 },
      { inst: 'strings', notes: montTema, on: '9-16,25-32', vol: 0.89, pan: 0.2 },
      { inst: 'brass', notes: montTema, on: '17-32', vol: 0.85 },
      { inst: 'chant', pad: true, oct: 3, on: '17-24', vol: 0.62, intro: true },
      { inst: 'koto', arp: '1 3 4 5 4 3 4 5 1 3 4 5 6 5 4 3', oct: 3, vol: 0.26, pan: 0.3 },
      { inst: 'spicc', arp: '1 . 1 1 1 . 1 1', oct: 3, vol: 0.33, pan: -0.3 },
      { inst: 'lowstr', bass: 'R - R - R - R -', oct: 2, vol: 0.38, intro: 'R - - - - - - - | R - - - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, on: '17-32', vol: 0.43 },
    ],
    introDrums: { G: HIT(2), d: 'X.......x.......' + 'x.x.x.x.xxxxXXXX', e: FILL(2, '........x.......') },
    drums: {
      d: 'X...x...X...x.x.'.repeat(16) + 'X.x.X.x.X.x.xxxx'.repeat(8) + 'X...x...X...x.x.'.repeat(8),
      T: SIL(7) + '........xx.xxxxx' + SIL(7) + '........xx.xxxxx' + SIL(7) + '........xx.xxxxx' + SIL(8),
      r: SIL(8) + 'x.x.x.x.x.x.x.x.'.repeat(8) + SIL(8) + 'x.x.x.x.x.x.x.x.'.repeat(8),
      m: 'x.......x.......',
      G: HIT(16),
      y: SIL(8) + HIT(8) + SIL(8) + HIT(8),
      e: FILL(8, '........x.......'),
    },
  };
  // chefe: o Colosso de Pedra, esmagador (96, com as cordas martelando em semicolcheias). Os monges cantam o tema grave com
  // os metais graves; a parte B é o terremoto (coro, metais, tremolo, trovões e o gongo); e o tema volta com tudo. Os sinos
  // do templo dobram o tempo todo
  const colosso = [montA, montB, montA].join(' | ');
  S['mountain/chefe'] = {
    name: 'Montanha: chefe', bpm: 96, reverb: 0.3, gain: 0.82, drumVol: 0.66, echo: 0.1, amb: 'vento', ambVol: 1.68,
    intro: 'Dm | Asus4',
    chords: [montAc, montBc, montAc].join(' | '),
    parts: [
      { inst: 'chant', notes: colosso, tr: -12, on: '1-8,17-24', tema: 1, intro: 'd4 - - - - - - - | a3 - - - - - - -' },
      { inst: 'lowbrass', notes: colosso, tr: -24, on: '1-8', vol: 0.8 },
      { inst: 'horn', notes: colosso, tr: -12, on: '17-24', pan: -0.2, vol: 0.97 },
      { inst: 'choir', notes: colosso, tr: -12, on: '9-16', vol: 0.94 },
      { inst: 'brass', notes: colosso, on: '9-24', vol: 0.88, pan: 0.2 },
      { inst: 'tremolo', pad: true, oct: 4, on: '9-16', vol: 0.42 },
      { inst: 'spicc', arp: '1 1 1 1 3 3 3 3 1 1 1 1 4 4 3 3', oct: 3, vol: 0.31, pan: 0.3 },
      { inst: 'spicc', arp: '4 4 4 4 6 6 6 6 4 4 4 4 7 7 6 6', oct: 4, vol: 0.29, pan: -0.3 },
      { inst: 'lowstr', bass: 'R - - - R - - -', oct: 2, vol: 0.39, intro: 'R - - - - - - - | R - - - - - - -' },
      { inst: 'bell', notes: 'd5 - - - - - - - | .', vol: 0.7, pan: -0.25 },
    ],
    introDrums: { G: HIT(2), m: 'gggggggggxxxxxxX' + 'X.......ggxxxxXX', e: FILL(2, '........x.......') },
    drums: {
      d: 'X.......x.x.....'.repeat(8) + 'X...x...X...x.x.'.repeat(8) + 'X.......x.x.....'.repeat(8),
      m: 'x.......x.......',
      G: 'g' + '.'.repeat(127),
      q: SIL(8) + HIT(4) + HIT(4) + SIL(8),
      T: SIL(7) + '........xx.xxxxx' + SIL(7) + '........xx.xxxxx' + SIL(8),
      S: SIL(7) + '........ggxxxxXX' + SIL(7) + '........ggxxxxXX' + SIL(8),
      y: SIL(8) + HIT(8) + HIT(8),
      e: FILL(8, '........x.......'),
    },
  };

  // ---------------- Planície Tempestuosa (v0.38, pedido do dono do jogo: temas mais eletrônicos). Um gancho de
  // sintetizador em lá menor, sincopado (3+3+3+3+2+2 semicolcheias), sobre a sequência épica lá menor, fá, dó, sol; a parte
  // B é o refrão largo. A chuva, os trovões e as faíscas por baixo ----------------
  const planA = 'e5 - - e5 - - a5 - - g5 - - e5 - c5 - | c5 - - c5 - - f5 - - e5 - - c5 - a4 - | '
    + 'g4 - - g4 - - c5 - - d5 - - e5 - g5 - | d5 - - - - - - - b4 - - - g4 - - - | '
    + 'e5 - - e5 - - a5 - - g5 - - e5 - c5 - | c6 - - c6 - - a5 - - g5 - - f5 - e5 - | '
    + 'e5 - - g5 - - c6 - - b5 - - g5 - e5 - | d5 - - - - - - - - - - - . . . .';
  const planB = 'a5 - - - - - - - c6 - - - a5 - - - | b5 - - - - - - - d6 - - - b5 - - - | '
    + 'c6 - - - - - - - e6 - - - c6 - - - | e6 - - - d6 - - - c6 - - - - - - - | '
    + 'a5 - - - - - - - c6 - - - f6 - - - | d6 - - - - - - - b5 - - - g5 - - - | '
    + 'e6 - - - - - - - b5 - - - g5 - - - | a5 - - - - - - - - - - - . . . .';
  const planAc = 'Am F C G | Am F C G', planBc = 'F G Am Am | F G Em Am';
  const planTema = [planA, planA, planB, planA].join(' | ');
  // mapa: synthwave tranquila na chuva. O sintetizador canta o gancho sobre o arpejador e o baixo de serra; o refrão abre
  // no supersaw; batida leve, chimbal, palmas e as subidas antes de cada parte
  S.plains = {
    name: 'Planície Tempestuosa', bpm: 110, reverb: 0.3, gain: 1.04, drumVol: 0.97, echo: 0.2, echoBeats: 0.75, amb: 'chuva', ambVol: 0.82,
    chords: [planAc, planAc, planBc, planAc].join(' | '),
    parts: [
      { inst: 'lead', notes: planTema, on: '1-16,25-32', tema: 1 },
      { inst: 'supersaw', notes: planTema, on: '17-24', vol: 1 },
      { inst: 'pluck', arp: '1 3 5 8 5 3 1 3 5 8 9 8 5 3 5 8', oct: 4, vol: 0.28, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R R R R R R R R', oct: 2, vol: 0.39 },
      { inst: 'pad', pad: true, oct: 4, vol: 0.45 },
      { inst: 'glass', pad: true, oct: 5, on: '9-16,25-32', vol: 0.31, pan: -0.3 },
    ],
    drums: {
      k: 'x.......x.......',
      c: SIL(8) + '....x.......x...'.repeat(24),
      h: '..x...x...x...x.'.repeat(8) + 'x.x.x.x.x.x.x.x.'.repeat(24),
      o: SIL(16) + '......x.......x.'.repeat(8) + SIL(8),
      R: FILL(8, 'x...............'),
      q: SIL(3) + '........x.......' + SIL(11) + '....x...........' + SIL(16),
      z: SIL(5) + '..........x.....' + SIL(13) + '......x.........' + SIL(12),
    },
  };
  // luta: trance com orquestra (140). O supersaw toma o gancho sobre o bumbo quatro por tempo, o baixo ácido e o
  // arpejador; os metais dobram na volta; o refrão é a quebra orquestral (cordas, coro, tímpanos); e tudo junto no fim
  S['plains/luta'] = {
    name: 'Planície: luta', bpm: 140, reverb: 0.24, drumVol: 0.8, echo: 0.12, echoBeats: 0.75, amb: 'chuva', ambVol: 0.48,
    intro: 'F | G',
    chords: [planAc, planAc, planBc, planAc].join(' | '),
    parts: [
      { inst: 'supersaw', notes: planTema, on: '1-16,25-32', tema: 1 },
      { inst: 'brass', notes: planTema, tr: -12, on: '9-16,25-32', vol: 0.75, pan: -0.2 },
      { inst: 'strings', notes: planTema, on: '17-24', vol: 0.98 },
      { inst: 'choir', notes: planTema, tr: -12, on: '17-24', vol: 0.77 },
      { inst: 'pluck', arp: '1 3 5 8 5 3 1 3 5 8 9 8 5 3 5 8', oct: 4, vol: 0.24, pan: 0.3 },
      { inst: 'acid', bass: 'R R 8 R R 8 R R R R 8 R R 8 R 8', oct: 2, on: '1-16,25-32', vol: 0.44 },
      { inst: 'spicc', arp: '1 1 3 1 1 3 4 3', oct: 3, on: '17-24', vol: 0.3 },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, on: '17-32', vol: 0.39 },
      { inst: 'pad', pad: true, oct: 4, vol: 0.4, intro: true },
    ],
    introDrums: { R: 'x...............' + SIL(1), q: 'x...............' + SIL(1), m: SIL(1) + '........ggxxxxXX' },
    drums: {
      k: 'x...x...x...x...'.repeat(16) + 'x.......x.......'.repeat(8) + 'x...x...x...x...'.repeat(8),
      c: '....x.......x...',
      h: '..x...x...x...x.'.repeat(8) + 'xgxgxgxgxgxgxgxg'.repeat(8) + '..x...x...x...x.'.repeat(8) + 'xgxgxgxgxgxgxgxg'.repeat(8),
      o: '......x.......x.',
      R: FILL(8, 'x...............'),
      m: HIT(8) + 'x.......x.......'.repeat(8) + HIT(8) + HIT(8),
      y: HIT(8),
      q: SIL(16) + HIT(16),
      z: SIL(2) + '..........x.....' + SIL(9) + '......x.........' + SIL(19),
    },
  };
  // chefe: a Fúria dos Céus, bem mais épica, em fá sustenido menor (150): o coro e o supersaw cantam o gancho; os metais
  // entram na volta; o refrão vira a quebra em meio-tempo (o 808, o baixo ácido uivando, falhas, raios e trovões); e tudo
  // junto no fim
  const furiaAc = 'F#m D A E | F#m D A E', furiaBc = 'D E F#m F#m | D E C#m F#m';
  S['plains/chefe'] = {
    name: 'Planície: chefe', bpm: 150, reverb: 0.26, drumVol: 0.6, echo: 0.1, echoBeats: 0.75, amb: 'chuva', ambVol: 0.41,
    intro: 'D | E',
    chords: [furiaAc, furiaAc, furiaBc, furiaAc].join(' | '),
    parts: [
      { inst: 'choir', notes: planTema, tr: -15, on: '1-8,25-32', tema: 1 },
      { inst: 'supersaw', notes: planTema, tr: -3, on: '1-16,25-32', vol: 0.82 },
      { inst: 'brass', notes: planTema, tr: -15, on: '9-16,25-32', vol: 0.68, pan: -0.2 },
      { inst: 'strings', notes: planTema, tr: -3, on: '17-24', vol: 0.93 },
      { inst: 'acid', bass: 'R - R R 8 - R - R R - 8 R - 8 R', oct: 2, on: '17-24', vol: 0.42 },
      { inst: 'bass808', bass: 'R - - - - - - - R - - - - - - -', oct: 2, on: '17-24', vol: 0.52 },
      { inst: 'pluck', arp: '1 3 5 8 5 3 1 3 5 8 9 8 5 3 5 8', oct: 4, on: '1-16,25-32', vol: 0.18, pan: 0.3 },
      { inst: 'lowstr', bass: 'R R R R R R R R', oct: 2, on: '1-16,25-32', vol: 0.31 },
      { inst: 'spicc', arp: '4 4 6 4 4 6 7 6 4 4 6 4 8 7 6 4', oct: 4, vol: 0.21, pan: -0.3 },
      { inst: 'pad', pad: true, oct: 4, vol: 0.33, intro: true },
    ],
    introDrums: { R: 'x...............' + SIL(1), q: 'x...............' + SIL(1), m: SIL(1) + '........ggxxxxXX', Z: '........x...x...' + SIL(1) },
    drums: {
      k: 'x...x...x...x...'.repeat(16) + SIL(8) + 'x...x...x...x...'.repeat(8),
      K: SIL(16) + 'x.......x.x.....'.repeat(8) + SIL(8),
      s: SIL(16) + '........x.......'.repeat(8) + SIL(8),
      c: '....x.......x...'.repeat(16) + SIL(8) + '....x.......x...'.repeat(8),
      h: 'xgxgxgxgxgxgxgxg',
      R: FILL(8, 'x...............'),
      m: HIT(8) + HIT(8) + 'x.......x.......'.repeat(8) + HIT(8),
      y: HIT(8) + HIT(8) + HIT(4) + HIT(4) + HIT(8),
      q: SIL(16) + HIT(2).repeat(4) + SIL(8),
      Z: SIL(16) + '......x.......x.'.repeat(8) + SIL(8),
      z: SIL(1) + '..........x.....' + SIL(30),
    },
  };

  // ---------------- Cratera Vulcânica (v0.38, pedido do dono do jogo: um tema parecido com o castelo do Bowser, de
  // Mario). Tema próprio no estilo: uma marcha de vilão em dó menor ("dó... dó-mi bemol-sol"), com o ré bemol napolitano,
  // o arpejo diminuto subindo (sol com nona menor) e, na parte B, os acordes cromáticos (lá bemol, sol, fá menor, mi
  // maior); o órgão de tubos, os metais, o coro e o fogo estalando ----------------
  const vulA = 'c5 - - c5 eb5 - g5 - | ab5 - - g5 f5 - eb5 - | f5 - - eb5 d5 - c5 - | b4 - - c5 d5 - - - | '
    + 'c5 - - c5 eb5 - g5 - | ab5 - - g5 f5 - db5 - | b4 - d5 - f5 - ab5 - | g5 - f5 - d5 - b4 -';
  const vulB = 'c6 - - - - - ab5 - | b5 - - - - - g5 - | ab5 - - - - - f5 - | g#5 - - - - - e5 - | '
    + 'c6 - - - eb6 - - - | f6 - - - db6 - - - | b5 - - - ab5 - - - | g5 - - - - - - .';
  const vulAc = 'Cm Ab Fm G7 | Cm Db G7b9 Cm,G7', vulBc = 'Ab G Fm E | Ab Db G7b9 G7';
  const vulTema = [vulA, vulA, vulB, vulA].join(' | ');
  // mapa: a marcha do castelo (108). O órgão anuncia o tema sobre o baixo em oitavas e os tímpanos marchando; os metais o
  // retomam com a caixa militar; na parte B o coro e o órgão sobre o baixo cromático; e tudo junto no fim. A bigorna da
  // forja e o fogo
  S.volcano = {
    name: 'Cratera Vulcânica', bpm: 108, reverb: 0.36, gain: 0.93, drumVol: 0.54, echo: 0.06, amb: 'fogo', ambVol: 1.97,
    chords: [vulAc, vulAc, vulBc, vulAc].join(' | '),
    parts: [
      { inst: 'organ', notes: vulTema, on: '1-8,17-24', tema: 1 },
      { inst: 'brass', notes: vulTema, on: '9-16,25-32', vol: 0.99 },
      { inst: 'horn', notes: vulTema, tr: -12, on: '25-32', vol: 0.59, pan: -0.2 },
      { inst: 'choir', notes: vulTema, tr: -12, on: '17-24', vol: 0.89 },
      { inst: 'organ', pad: true, oct: 4, on: '9-16,25-32', vol: 0.33, pan: 0.2 },
      { inst: 'lowstr', bass: 'R 8 R 8 R 8 R 8', oct: 1, vol: 0.39 },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, on: '9-32', vol: 0.43 },
    ],
    drums: {
      m: 'x...x...x...x...'.repeat(7) + 'x...x...ggxxxxXX',
      s: SIL(8) + 'x..x..x.x.x.x...'.repeat(24),
      a: SIL(2) + '........x.......' + SIL(5) + '....x...........' + SIL(7) + '........x.......' + SIL(7) + '....x...........' + SIL(7),
      y: SIL(8) + HIT(8) + HIT(8) + HIT(8),
      e: FILL(8, '........x.......'),
    },
  };
  // luta: a estrada do castelo (160, rock com orquestra). Guitarras distorcidas em palhetadas (quintas), bateria de rock;
  // os trompetes tocam o tema, os metais graves dobram, a parte B no órgão e no coro, e tudo junto no fim
  S['volcano/luta'] = {
    name: 'Vulcão: luta', bpm: 160, reverb: 0.22, gain: 0.95, drumVol: 0.74, echo: 0.06, amb: 'fogo', ambVol: 1.8,
    intro: 'Cm | G7',
    chords: [vulAc, vulAc, vulBc, vulAc].join(' | '),
    parts: [
      { inst: 'eguitar', bass: 'R R R R R R R R', oct: 3, vol: 0.5, pan: -0.3, intro: 'R - - - R - - - | R R R R R R R R' },
      { inst: 'eguitar', bass: '5 5 5 5 5 5 5 5', oct: 3, vol: 0.43, pan: 0.3, intro: '5 - - - 5 - - - | 5 5 5 5 5 5 5 5' },
      { inst: 'trumpet', notes: vulTema, on: '1-16,25-32', tema: 1, vol: 1.17 },
      { inst: 'brass', notes: vulTema, tr: -12, on: '9-16,25-32', vol: 0.89 },
      { inst: 'organ', notes: vulTema, on: '17-24', vol: 1.19 },
      { inst: 'choir', notes: vulTema, tr: -12, on: '17-24', vol: 0.94 },
      { inst: 'organ', pad: true, oct: 4, on: '1-16,25-32', vol: 0.42, pan: 0.2 },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, vol: 0.51 },
    ],
    introDrums: { T: SIL(1) + '........xx.xxxxx', k: 'x...............' + SIL(1), y: HIT(2) },
    drums: {
      k: 'x.......x.x.....',
      s: '....x.......x...',
      h: 'x.x.x.x.x.x.x.x.',
      T: SIL(7) + '............xxxx' + SIL(7) + '........xx.xxxxx' + SIL(7) + '............xxxx' + SIL(7) + '........xx.xxxxx',
      m: SIL(16) + 'x.......x.......'.repeat(8) + SIL(8),
      y: HIT(8),
      e: FILL(16, '........x.......'),
    },
  };
  // chefe: o Senhor das Brasas, o castelo no fim (168): o coro canta o tema sobre o órgão em arpejos, as guitarras e a
  // bateria; os metais o retomam; a parte B nos trompetes com o tremolo das cordas; e tudo junto no fim, com os rufos
  S['volcano/chefe'] = {
    name: 'Vulcão: chefe', bpm: 176, reverb: 0.3, gain: 0.87, drumVol: 0.55, echo: 0.06, amb: 'fogo', ambVol: 1.38,
    intro: 'Cm | G7b9',
    chords: [vulAc, vulAc, vulBc, vulAc].join(' | '),
    parts: [
      { inst: 'choir', notes: vulTema, tr: -12, on: '1-8,17-32', tema: 1, intro: 'c4 - - - - - - - | b3 - - - - - - -' },
      { inst: 'organ', arp: '1 3 5 8 5 3 1 3 5 8 9 8 5 3 5 8', oct: 4, vol: 0.42, pan: 0.2, intro: '1 3 5 8 5 3 1 3 5 8 9 8 5 3 5 8' },
      { inst: 'brass', notes: vulTema, on: '9-16,25-32', vol: 1.01 },
      { inst: 'trumpet', notes: vulTema, on: '17-24', vol: 1.05 },
      { inst: 'eguitar', bass: 'R R R R R R R R', oct: 3, on: '9-32', vol: 0.43, pan: -0.3 },
      { inst: 'eguitar', bass: '5 5 5 5 5 5 5 5', oct: 3, on: '9-32', vol: 0.36, pan: 0.3 },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, vol: 0.39, intro: 'R - - - - - - - | R - - - - - - -' },
      { inst: 'tremolo', pad: true, oct: 4, on: '17-24', vol: 0.38 },
      { inst: 'spicc', arp: '1 1 1 1 3 3 3 3 1 1 1 1 4 4 3 3', oct: 3, vol: 0.21 },
    ],
    introDrums: { m: 'gggggggggxxxxxxX' + 'X.......ggxxxxXX', e: FILL(2, '........x.......') },
    drums: {
      k: 'x.......x.x.....'.repeat(8) + 'x...x...x...x...'.repeat(24),
      s: '....x.......x...',
      h: SIL(8) + 'x.x.x.x.x.x.x.x.'.repeat(24),
      m: 'x.......x.......',
      S: SIL(7) + '........ggxxxxXX' + SIL(7) + '........ggxxxxXX' + SIL(7) + '........ggxxxxXX' + SIL(8),
      T: SIL(31) + '........xx.xxxxx',
      y: HIT(8) + HIT(8) + HIT(4) + HIT(4) + HIT(8),
      e: FILL(8, '........x.......'),
    },
  };

  // ---------------- Ruínas Assombradas (v0.38): as ruínas da Ordem, onde a arqueóloga Farah acampa entre túmulos e
  // colunas. Um tema antigo e misterioso em ré com a segunda menor e a terça maior (o frígio dominante, o "hijaz" dos
  // desertos): sobe ao fá sustenido, desce ao mi bemol e volta; a parte B é o lamento dos espíritos, por sol menor.
  // Duduk, harpa dedilhada como um qanun, tambor de mão e pandeirola, coro de fantasmas, o sino do cemitério e o vento
  // oco ----------------
  const ruinasA = 'd5 - - eb5 f#5 - - - | g5 - - f#5 eb5 - - - | f#5 - a5 - bb5 a5 g5 f#5 | g5 - - - f#5 - - . | '
    + 'g5 - - eb5 c5 - - - | d5 - - c5 bb4 - - - | bb4 - c5 - eb5 - g5 - | f#5 - - eb5 d5 - - .';
  const ruinasB = 'bb5 - - a5 g5 - - - | a5 - - g5 f#5 - - - | d6 - - c6 bb5 - - - | a5 - - - - - - . | '
    + 'g5 - - - bb5 - - - | a5 - - - f#5 - - - | eb5 - - d5 c5 - - - | d5 - - - - - - .';
  const ruinasAc = 'D Eb D Gm,D | Cm Bb Eb D', ruinasBc = 'Gm D Gm D | Eb D Cm D';
  // mapa: o duduk canta o tema sobre o bordão de ré (os acordes passam por cima do mesmo baixo) e a harpa dedilhada; na
  // parte B os espíritos (coro em "u") cantam o lamento e o tambor de mão começa, bem de leve; e o duduk volta com a
  // flauta ao longe. O sino do cemitério dobra a cada parte; o vento oco o tempo todo
  const bordao = (c) => c.replace(/\b(Eb|Gm|Cm|Bb)\b/g, '$1/D');
  S.ruins = {
    name: 'Ruínas Assombradas', bpm: 80, reverb: 0.45, gain: 1.46, drumVol: 0.73, echo: 0.2, echoBeats: 1, echoFb: 0.35, amb: 'vazio', ambVol: 3.86,
    chords: bordao([ruinasAc, ruinasBc, ruinasAc].join(' | ')),
    parts: [
      { inst: 'reed', notes: [ruinasA, REST(8), ruinasA].join(' | '), tema: 1 },
      { inst: 'choirOo', notes: [REST(8), ruinasB, REST(8)].join(' | '), vol: 0.52 },
      { inst: 'flute', notes: [REST(16), OCT(ruinasA, 1)].join(' | '), vol: 0.27, pan: 0.3 },
      { inst: 'harp', arp: '1 3 4 3 5 3 4 3', oct: 3, vol: 0.25, pan: -0.25 },
      { inst: 'choirOo', pad: true, oct: 4, on: '17-24', vol: 0.15 },
      { inst: 'glass', pad: true, oct: 4, on: '9-16', vol: 0.22, pan: 0.2 },
      { inst: 'drone', bass: 'R - - - - - - -', oct: 2, vol: 0.49 },
      { inst: 'bell', notes: 'd4 - - - - - - - | ' + REST(7), vol: 0.9, pan: -0.3 },
    ],
    drums: {
      n: SIL(8) + 'x.......x.......'.repeat(16),
      r: SIL(8) + '..g...g.....g...'.repeat(16),
      j: FILL(4, '............g.g.'),
      v: SIL(3) + '........x.......' + SIL(4),
    },
  };
  // luta: a caçada nas ruínas (144). O duduk lança o tema sobre o tambor de mão no maqsum, a pandeirola e a harpa em
  // semicolcheias; as cordas e as trompas o tomam com os taikos; a parte B é o coro dos espíritos com os metais; e tudo
  // junto no fim
  const ruinasTema = [ruinasA, ruinasA, ruinasB, ruinasA].join(' | ');
  S['ruins/luta'] = {
    name: 'Ruínas: luta', bpm: 144, reverb: 0.28, gain: 1.28, drumVol: 0.4, echo: 0.08, amb: 'vazio', ambVol: 2.13,
    intro: 'D | Eb',
    chords: [ruinasAc, ruinasAc, ruinasBc, ruinasAc].join(' | '),
    parts: [
      { inst: 'reed', notes: ruinasTema, on: '1-8', tema: 1 },
      { inst: 'strings', notes: ruinasTema, on: '9-16,25-32', vol: 0.78 },
      { inst: 'horn', notes: ruinasTema, tr: -12, on: '9-16,25-32', pan: -0.2, vol: 0.63 },
      { inst: 'choir', notes: ruinasTema, tr: -12, on: '17-24', vol: 0.74 },
      { inst: 'brass', notes: ruinasTema, on: '17-32', pan: 0.2, vol: 0.58 },
      { inst: 'harpsi', arp: '1 2 3 4 5 4 3 2 1 2 3 4 5 6 5 4', oct: 4, vol: 0.22, pan: 0.3 },
      { inst: 'harp', notes: '.', on: [], intro: 'd4 eb4 f#4 g4 a4 bb4 c5 d5 eb5 f#5 g5 a5 bb5 c6 d6 eb6 | g6 - - - - - - - . . . . . . . .', vol: 0.6, pan: 0.3 },
      { inst: 'spicc', arp: '1 1 3 1 1 3 4 3', oct: 4, vol: 0.24, pan: -0.3 },
      { inst: 'lowstr', bass: 'R - - R R - R -', oct: 2, vol: 0.28, intro: 'R - - - - - - - | R - - - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, on: '17-32', vol: 0.27 },
      { inst: 'choirOo', pad: true, oct: 4, on: '1-8', vol: 0.19, intro: true },
      { inst: 'tremolo', pad: true, oct: 5, on: '9-32', vol: 0.2 },
    ],
    introDrums: { n: 'x.......x.......' + 'x...x...x.x.xxxx', m: 'gggggggggxxxxxxX' + 'X...............', j: 'g.g.g.g.g.g.g.g.' + 'x.x.x.x.x.x.x.x.' },
    drums: {
      n: 'x.......x.......',
      r: '..x...x.....x.x.',
      j: 'xggxggxgxggxgxgg',
      p: 'g.g.g.g.g.g.g.g.',
      d: SIL(8) + 'x.......g...g...'.repeat(24),
      m: 'x...............'.repeat(16) + 'x.......x.......'.repeat(7) + 'x.......ggxxxxXX' + 'x...............'.repeat(8),
      T: SIL(7) + '........xx.xxxxx' + SIL(15) + '........xx.xxxxx' + SIL(8),
      y: HIT(8),
      e: FILL(8, '........x.......'),
    },
  };
  // chefe: o Rei Espectral, o tema numa dança macabra em 9/8 (2+2+2+3, como as danças antigas do deserto; 165 por
  // tempo). O sino e o lamento do Rei abrem; o coro canta o tema sobre o órgão, as cordas e os tambores; os metais o
  // tomam; a parte B é a Forma Espectral (o coro em "u", o tremolo e o vidro) e acaba no Lamento Mudo, um compasso de
  // silêncio; e o tema volta com tudo, com o gongo
  const ruinasA9 = 'd5 - - eb5 f#5 - - - - | g5 - - f#5 eb5 - - - - | f#5 - a5 - bb5 a5 g5 f#5 - | g5 - - - - f#5 - - . | '
    + 'g5 - - eb5 c5 - - - - | d5 - - c5 bb4 - - - - | bb4 - c5 - eb5 - g5 - - | f#5 - - eb5 d5 - - - .';
  const ruinasB9 = 'bb5 - - a5 g5 - - - - | a5 - - g5 f#5 - - - - | d6 - - c6 bb5 - - - - | a5 - - - - - - - . | '
    + 'g5 - - - bb5 - - - - | a5 - - - f#5 - - - - | eb5 - - d5 c5 - - - - | d5 - - - - - - - .';
  const reiTema = [ruinasA9, ruinasA9, ruinasB9, ruinasA9].join(' | ');
  // o Lamento Mudo: o compasso 24 fica em silêncio (só o eco e o vento)
  const mudo = (lane) => lane.repeat(23) + SIL(1, 18) + lane.repeat(8);
  S['ruins/chefe'] = {
    name: 'Ruínas: chefe', bpm: 330, meter: 9, unit: 8, steps: 2, reverb: 0.36, gain: 0.9, drumVol: 0.44, echo: 0.08, amb: 'vazio', ambVol: 3.06,
    intro: 'D | Eb',
    chords: [ruinasAc, ruinasAc, ruinasBc, ruinasAc].join(' | '),
    parts: [
      { inst: 'choir', notes: reiTema, tr: -12, on: '1-8,25-32', tema: 1 },
      { inst: 'brass', notes: reiTema, on: '9-16,25-32', pan: 0.2, vol: 0.94 },
      { inst: 'strings', notes: reiTema, on: '9-16,25-32', pan: -0.2, vol: 0.92 },
      { inst: 'choirOo', notes: reiTema, on: '17-23', vol: 0.69 },
      { inst: 'choirOo', notes: '.', on: [], intro: 'a5 - - - - - - - - | bb5 - - - - g5 - - -', vol: 0.7 },
      { inst: 'organ', pad: true, oct: 3, on: '1-23,25-32', vol: 0.34, intro: true },
      { inst: 'spicc', arp: '1 3 1 3 1 3 1 4 3', oct: 4, on: '1-23,25-32', vol: 0.3, pan: 0.3 },
      { inst: 'harpsi', arp: '1 3 5 3 1 3 5 3 4', oct: 4, on: '1-23,25-32', vol: 0.3, pan: -0.3 },
      { inst: 'lowstr', bass: 'R - R - R - R - -', oct: 2, on: '1-23,25-32', vol: 0.38, intro: 'R - - - - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - - - - - -', oct: 2, on: '9-23,25-32', vol: 0.44 },
      { inst: 'tremolo', pad: true, oct: 4, on: '17-23', vol: 0.41 },
      { inst: 'tremolo', pad: true, oct: 5, on: '1-16,25-32', vol: 0.2 },
      { inst: 'glass', pad: true, oct: 5, on: '17-23', vol: 0.31, pan: 0.3 },
      { inst: 'bell', notes: 'd4 - - - - - - - - | ' + REST(7), on: '1-23,25-32', vol: 1.07, pan: -0.3, intro: 'd4 - - - - - - - - | .' },
    ],
    introDrums: { m: SIL(1, 18) + 'ggggggggggxxxxxxxX', G: 'x.................' + SIL(1, 18), e: SIL(1, 18) + '..............x...' },
    drums: {
      d: mudo('x...g...g...x.....'),
      n: mudo('x.......x.........'),
      r: mudo('....x.......x...x.'),
      j: mudo('xgggxgggxgggxgggxg'),
      p: mudo('g.g.g.g.g.g.g.g.g.'),
      m: mudo('x.................'),
      G: 'X' + '.'.repeat(17) + SIL(23, 18) + 'X' + '.'.repeat(17) + SIL(7, 18),
      y: HIT(8, 18),
      e: FILL(8, '..............x...', 18),
    },
  };

  // ---------------- Santuário Celeste (v0.38): a ilha sobre as nuvens, onde o Sino da Alvorada canta a cada amanhecer.
  // O tema é a canção do Sino: um hino em mi maior que sobe em arpejo e desce como os sinos (com o fá sustenido maior, a
  // cor celeste do lídio); a parte B é o repique, no alto. Flauta, o carrilhão do Sino, celesta, harpa, coro e o céu
  // ----------------
  const santA = 'b4 - - - e5 - g#5 - | f#5 - - - d#5 - b4 - | e5 - - - g#5 - c#6 - | b5 - - - - - - . | '
    + 'c#6 - - - a5 - e5 - | b5 - - - g#5 - e5 - | c#6 - - - a#5 - f#5 - | b5 - - - - - - .';
  const santA2 = 'b4 - - - e5 - g#5 - | f#5 - - - d#5 - b4 - | e5 - - - g#5 - c#6 - | b5 - - - - - - . | '
    + 'c#6 - - - e6 - c#6 - | b5 - - - g#5 - b5 - | a5 - - - f#5 - d#5 - | e5 - - - - - - .';
  const santB = 'g#5 - c#6 - e6 - c#6 - | d#6 - b5 - g#5 - b5 - | c#6 - - - e6 - a5 - | b5 - - - - - - . | '
    + 'a5 - c#6 - f#6 - e6 - | d#6 - - - b5 - f#5 - | e6 - - - c#6 - a5 - | b5 - - - - - - .';
  const santAc = 'E B/D# C#m7 B | A E/G# F# Bsus4,B', santA2c = 'E B/D# C#m7 B | A E/G# A,B E';
  const santBc = 'C#m G#m A E/G# | F#m7 B C#m7,A Bsus4,B';
  // mapa: a flauta canta a canção sobre a harpa e o coro em "u"; o carrilhão do Sino e a celesta a repetem com o coro; a
  // parte B na flauta, com o coro uma oitava abaixo e o órgão; o sino grande dobra a cada parte
  S.sanctuary = {
    name: 'Santuário Celeste', bpm: 84, reverb: 0.5, gain: 1.07, drumVol: 1.15, echo: 0.22, echoBeats: 1, amb: 'ceu', ambVol: 3.32,
    chords: [santAc, santA2c, santBc].join(' | '),
    parts: [
      { inst: 'flute', notes: [santA, REST(8), santB].join(' | '), tema: 1 },
      { inst: 'bell', notes: [REST(8), santA2, REST(8)].join(' | '), vol: 1.17 },
      { inst: 'celesta', notes: [REST(8), santA2, REST(8)].join(' | '), vol: 0.96, pan: 0.3 },
      { inst: 'choirOo', notes: [REST(16), santB].join(' | '), tr: -12, vol: 0.49, pan: -0.2 },
      { inst: 'harp', arp: '1 2 3 4 5 4 3 2', oct: 3, vol: 0.36, pan: -0.25 },
      { inst: 'choirOo', pad: true, oct: 4, on: '1-8', vol: 0.21 },
      { inst: 'choir', pad: true, oct: 4, on: '9-16', vol: 0.3 },
      { inst: 'organ', pad: true, oct: 3, on: '17-24', vol: 0.24 },
      { inst: 'lowstr', bass: 'R - - - - - - -', oct: 2, vol: 0.31 },
      { inst: 'bell', notes: 'e3 - - - - - - - | ' + REST(7), vol: 1.2, pan: 0.2 },
    ],
    drums: { l: FILL(2, '........x.......') },
  };
  // luta: a guerra santa (156). Os metais cantam a canção sobre a caixa em marcha e as cordas em semicolcheias; as
  // trompas e as cordas a repetem; a parte B no coro com os trompetes; e no fim tudo junto, com o Sino dobrando
  const santTema = [santA, santA2, santB, santA2].join(' | ');
  S['sanctuary/luta'] = {
    name: 'Santuário: luta', bpm: 156, reverb: 0.3, gain: 0.95, drumVol: 0.61, echo: 0.06, amb: 'ceu', ambVol: 1.92,
    intro: 'Bsus4 | B',
    chords: [santAc, santA2c, santBc, santA2c].join(' | '),
    parts: [
      { inst: 'brass', notes: santTema, on: '1-8,25-32', tema: 1 },
      { inst: 'horn', notes: santTema, tr: -12, on: '9-16,25-32', pan: -0.2, vol: 0.87 },
      { inst: 'strings', notes: santTema, on: '9-24', vol: 0.91 },
      { inst: 'choir', notes: santTema, tr: -12, on: '17-32', vol: 0.82 },
      { inst: 'trumpet', notes: santTema, on: '17-24', pan: 0.2, vol: 0.9 },
      { inst: 'trumpet', notes: '.', on: [], intro: 'f#4 - f#4 f#4 b4 - - - | d#5 - d#5 d#5 f#5 - - -', pan: 0.2 },
      { inst: 'spicc', arp: '1 2 3 2 1 2 3 2 1 2 3 2 4 3 2 1', oct: 4, vol: 0.24, pan: 0.3 },
      { inst: 'lowstr', bass: 'R - R - R - R -', oct: 2, vol: 0.37, intro: 'R - - - - - - - | R - - - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, on: '17-32', vol: 0.37 },
      { inst: 'choir', pad: true, oct: 4, on: '1-16', vol: 0.36, intro: true },
      { inst: 'bell', notes: 'e4 - - - - - - - | . | . | .', vol: 1.06, pan: -0.3 },
    ],
    introDrums: { S: 'ggggggggxxxxxxxX' + 'X...............', m: 'x...............' + 'x.......ggxxxxXX', y: SIL(1) + HIT(1) },
    drums: {
      k: 'x.......x.......',
      s: '....x..g....x.g.',
      S: SIL(7) + '........ggxxxxXX' + SIL(7) + '........ggxxxxXX' + SIL(7) + '........ggxxxxXX' + SIL(7) + '........ggxxxxXX',
      m: 'x.......x.......',
      y: HIT(4),
      e: FILL(4, '........x.......'),
      l: SIL(16) + '..x...x...x...x.'.repeat(8) + SIL(8),
      T: FILL(8, '............xxxx'),
    },
  };
  // chefe: a Guardiã da Alvorada, diante do Sino. A canção vira o hino do julgamento em 3/4 (152): o coro a canta sobre o
  // órgão e as cordas em colcheias, e o Sino dobra a cada compasso; os metais a repetem; a parte B é a Luz Ardente
  // (trompetes, coro e tremolo); e no fim tudo junto, com o gongo
  const santA3 = 'b4 - e5 - g#5 - | f#5 - d#5 - b4 - | e5 - g#5 - c#6 - | b5 - - - - . | '
    + 'c#6 - a5 - e5 - | b5 - g#5 - e5 - | c#6 - a#5 - f#5 - | b5 - - - - .';
  const santA23 = 'b4 - e5 - g#5 - | f#5 - d#5 - b4 - | e5 - g#5 - c#6 - | b5 - - - - . | '
    + 'c#6 - e6 - c#6 - | b5 - g#5 - b5 - | a5 - - f#5 d#5 - | e5 - - - - .';
  const santB3 = 'g#5 c#6 e6 - c#6 - | d#6 b5 g#5 - b5 - | c#6 - e6 - a5 - | b5 - - - - . | '
    + 'a5 c#6 f#6 - e6 - | d#6 - b5 - f#5 - | e6 - - c#6 a5 - | b5 - - - - .';
  const guardia = [santA3, santA23, santB3, santA23].join(' | ');
  S['sanctuary/chefe'] = {
    name: 'Santuário: chefe', bpm: 152, meter: 3, reverb: 0.34, gain: 0.83, drumVol: 0.54, echo: 0.06, amb: 'ceu', ambVol: 1.9,
    intro: 'Bsus4 | B',
    chords: [santAc, santA2c, santBc, santA2c].join(' | '),
    parts: [
      { inst: 'choir', notes: guardia, tr: -12, on: '1-8,17-32', tema: 1, intro: 'b4 - - - - - | b4 - - - - -' },
      { inst: 'strings', notes: guardia, on: '1-32', vol: 0.83 },
      { inst: 'brass', notes: guardia, tr: -12, on: '9-16,25-32', pan: 0.2, vol: 0.86 },
      { inst: 'trumpet', notes: guardia, on: '17-32', pan: -0.2, vol: 0.84 },
      { inst: 'organ', pad: true, oct: 3, vol: 0.37, intro: true },
      { inst: 'spicc', arp: '1 2 3 4 3 2', oct: 4, vol: 0.29, pan: 0.3 },
      { inst: 'lowstr', bass: 'R - R - R -', oct: 2, vol: 0.37, intro: 'R - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - - -', oct: 2, on: '9-32', vol: 0.41 },
      { inst: 'tremolo', pad: true, oct: 4, on: '17-24', vol: 0.35 },
      { inst: 'bell', bass: 'R - - - - -', oct: 3, vol: 0.55, pan: -0.3, intro: 'R - - - - -' },
    ],
    introDrums: { m: 'gggggggggxxx' + 'xxxxxxxxxxxX', y: SIL(1, 12) + '..........x.' },
    drums: {
      m: 'x...........'.repeat(7) + 'x...ggxxxxxX',
      k: 'x.......x...',
      s: '....x...x...',
      S: SIL(7, 12) + '....ggxxxxxX' + SIL(7, 12) + '....ggxxxxxX' + SIL(7, 12) + '....ggxxxxxX' + SIL(7, 12) + '....ggxxxxxX',
      G: SIL(16, 12) + 'x...........' + SIL(7, 12) + 'X...........' + SIL(7, 12),
      y: HIT(4, 12),
      e: FILL(4, '........x...', 12),
      l: '..x...x...x.',
    },
  };

  // ---------------- Colina Nevada (v0.38): a encosta de neve, o lago congelado e o observatório da Ordem, onde o Mestre
  // Halvard conta as estrelas. O tema é uma valsa de inverno em si menor: sobe à estrela (o salto de sexta) e cai como a
  // neve; a parte B é a noite estrelada, em ré maior. Celesta, flauta, o "pum-pá-pá" do pizzicato, guizos, os sininhos de
  // gelo e a nevasca ----------------
  const neveA = 'f#5 - - b5 d6 - | b5 - - - g5 - | e5 - - g5 b5 - | a#5 - - - - - | '
    + 'f#5 - - b5 d6 - | f#6 - - - e6 - | d6 - - c#6 - - | d6 - - - - .';
  const neveA2 = 'f#5 - - b5 d6 - | b5 - - - g5 - | e5 - - g5 b5 - | a#5 - - - c#6 - | '
    + 'b5 - - - d6 - | g5 - - - e6 - | f#5 - - a#5 c#6 - | b5 - - - - .';
  const neveB = 'a5 - - d6 f#6 - | e6 - - - c#6 - | d6 - - - b5 - | c#6 - - - a5 - | '
    + 'b5 - - d6 g6 - | f#6 - - - d6 - | e6 - - - g6 - | f#6 - - - e6 -';
  const neveAc = 'Bm G Em F#7 | Bm D/A G,A7 D', neveA2c = 'Bm G Em F#7 | G Em F# Bm', neveBc = 'D A/C# Bm F#m | G D/F# Em7 F#7';
  // a trompa que desce na noite estrelada
  const neveTrompa = 'd5 - - - - - | c#5 - - - - - | b4 - - - - - | a4 - - - - - | b4 - - - - - | a4 - - - - - | g4 - - - - - | a#4 - - - - -';
  // mapa: a celesta toca a valsa sobre o "pum-pá-pá" do pizzicato; a flauta a repete com os guizos; a parte B é a noite
  // estrelada nas cordas, com a trompa descendo e a harpa piscando como estrelas; e no fim a flauta e a celesta juntas.
  // Os sininhos de gelo e a nevasca de leve
  S.snow = {
    name: 'Colina Nevada', bpm: 104, meter: 3, reverb: 0.42, gain: 1.32, drumVol: 1.2, echo: 0.15, amb: 'nevasca', ambVol: 1.32,
    chords: [neveAc, neveA2c, neveBc, neveA2c].join(' | '),
    parts: [
      { inst: 'celesta', notes: [neveA, REST(16), neveA2].join(' | '), tema: 1 },
      { inst: 'flute', notes: [REST(8), neveA2, REST(8), neveA2].join(' | '), vol: 0.75 },
      { inst: 'strings', notes: [REST(16), neveB, REST(8)].join(' | '), vol: 0.84 },
      { inst: 'horn', notes: [REST(16), neveTrompa, REST(8)].join(' | '), vol: 0.43, pan: -0.3 },
      { inst: 'harp', arp: '1 2 3 4 5 6 8 6 5 4 3 2', oct: 4, on: '17-24', vol: 0.21, pan: 0.3 },
      { inst: 'pizz', bass: 'R . .', oct: 2, vol: 0.63 },
      { inst: 'pizz', arp: '. x x', oct: 3, vol: 0.31, pan: 0.2 },
      { inst: 'strings', pad: true, oct: 4, on: '9-32', vol: 0.2, pan: -0.2 },
    ],
    drums: {
      l: FILL(2, '........x...', 12),
      j: SIL(8, 12) + '....g...g...'.repeat(24),
      v: SIL(5, 12) + 'x...........' + SIL(10, 12),
    },
  };
  // luta: a perseguição no gelo (176, em 4/4: a valsa vira o "3+3+2"). As cordas tomam o tema sobre os guizos do trenó, o
  // pizzicato e a caixa; as trompas o repetem; a parte B é a noite estrelada nos metais e no coro; e tudo junto no fim,
  // com a celesta faiscando como gelo
  const neveLuta = TRES4([neveA, neveA2, neveB, neveA2].join(' | '));
  S['snow/luta'] = {
    name: 'Colina Nevada: luta', bpm: 176, reverb: 0.26, gain: 1.05, drumVol: 0.58, echo: 0.06, amb: 'nevasca', ambVol: 1.1,
    intro: 'F#7 | F#7',
    // o compasso 7 do tema troca de acorde no meio do segundo tempo (o dó sustenido já é do lá com sétima)
    chords: ['Bm G Em F#7 | Bm D/A G,A7,A7,A7 D', neveA2c, neveBc, neveA2c].join(' | '),
    parts: [
      { inst: 'strings', notes: neveLuta, on: '1-8,25-32', tema: 1 },
      { inst: 'horn', notes: neveLuta, tr: -12, on: '9-16,25-32', pan: -0.2, vol: 0.84 },
      { inst: 'brass', notes: neveLuta, on: '17-24', pan: 0.2, vol: 0.92 },
      { inst: 'choir', notes: neveLuta, tr: -12, on: '17-24', vol: 0.67 },
      { inst: 'horn', notes: '.', on: [], intro: 'f#4 - - - - - - - | a#4 - - - c#5 - e5 -' },
      { inst: 'celesta', arp: '1 2 3 4 5 6 5 4 3 2 1 2 3 4 5 6', oct: 5, vol: 0.18, pan: 0.3 },
      { inst: 'pizz', arp: '1 1 3 3 2 2 3 3', oct: 3, vol: 0.27, pan: -0.3 },
      { inst: 'spicc', arp: '1 . 3 . 2 . 3 .', oct: 3, vol: 0.39 },
      { inst: 'lowstr', bass: 'R - R - 5 - R -', oct: 2, vol: 0.37, intro: 'R - - - R - - -' },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, on: '17-32', vol: 0.35 },
    ],
    introDrums: { j: 'x.x.x.x.x.x.x.x.'.repeat(2), m: 'x...............' + 'x.......ggxxxxXX', v: HIT(2) },
    drums: {
      j: 'x.x.x.x.x.x.x.x.',
      k: 'x.....x.....x...',
      s: '....x.......x...',
      m: SIL(16) + 'x.....x.....x...'.repeat(16),
      S: SIL(7) + '........ggxxxxXX' + SIL(7) + '........ggxxxxXX' + SIL(7) + '........ggxxxxXX' + SIL(8),
      y: HIT(8),
      e: FILL(8, '........x.......'),
      l: '..........x.....' + SIL(1),
      v: FILL(8, 'x...............'),
    },
  };
  // chefe: o Tigre da Nevasca, o tema martelado em 5/4 (3+2; 168). O ostinato das cordas e dos tímpanos não para; as
  // trompas cantam o tema largo; os metais o repetem; a parte B nos trompetes e no coro, com os sininhos de gelo
  // contando os golpes da couraça; e tudo junto no fim, com o gongo e a nevasca
  const neveA5 = 'f#5 - - - b5 - d6 - - - | b5 - - - - - g5 - - - | e5 - - - g5 - b5 - - - | a#5 - - - - - - - - - | '
    + 'f#5 - - - b5 - d6 - - - | f#6 - - - - - e6 - - - | d6 - - - - c#6 - - - - | d6 - - - - - - - . .';
  const neveA25 = 'f#5 - - - b5 - d6 - - - | b5 - - - - - g5 - - - | e5 - - - g5 - b5 - - - | a#5 - - - - - c#6 - - - | '
    + 'b5 - - - - - d6 - - - | g5 - - - - - e6 - - - | f#5 - - - a#5 - c#6 - - - | b5 - - - - - - - . .';
  const neveB5 = 'a5 - - - d6 - f#6 - - - | e6 - - - - - c#6 - - - | d6 - - - - - b5 - - - | c#6 - - - - - a5 - - - | '
    + 'b5 - - - d6 - g6 - - - | f#6 - - - - - d6 - - - | e6 - - - - - g6 - - - | f#6 - - - - - e6 - - -';
  const tigre = [neveA5, neveA25, neveB5, neveA25].join(' | ');
  S['snow/chefe'] = {
    name: 'Colina Nevada: chefe', bpm: 168, meter: 5, reverb: 0.3, gain: 0.93, drumVol: 0.38, echo: 0.06, amb: 'nevasca', ambVol: 1.33,
    intro: 'F#7 | F#7',
    chords: [neveAc, neveA2c, neveBc, neveA2c].join(' | '),
    parts: [
      { inst: 'horn', notes: tigre, on: '1-8,25-32', tema: 1, intro: '. | f#4 - - - a#4 - c#5 - - -' },
      { inst: 'brass', notes: tigre, on: '9-16,25-32', pan: 0.2, vol: 0.94 },
      { inst: 'trumpet', notes: tigre, on: '17-24', pan: -0.2, vol: 0.97 },
      { inst: 'choir', notes: tigre, tr: -12, on: '17-32', vol: 0.73 },
      { inst: 'spicc', arp: '1 1 1 . 3 . 1 . 4 .', oct: 4, vol: 0.43, pan: 0.3, intro: '1 1 1 . 3 . 1 . 4 .' },
      { inst: 'lowstr', bass: 'R R R . R . R . 5 .', oct: 2, vol: 0.48, intro: 'R R R . R . R . 5 .' },
      { inst: 'lowbrass', bass: 'R - - - - - - - - -', oct: 2, on: '17-32', vol: 0.42 },
      { inst: 'strings', pad: true, oct: 4, on: '1-16', vol: 0.3, pan: -0.2 },
      { inst: 'tremolo', pad: true, oct: 4, on: '17-32', vol: 0.38 },
      { inst: 'tremolo', pad: true, oct: 5, on: '1-16', vol: 0.2 },
      { inst: 'glock', arp: '5 4 3 2 1 2 3 4 5 6', oct: 5, vol: 0.23, pan: -0.3 },
    ],
    introDrums: { m: 'x.x.x...x...x...x...'.repeat(2), v: 'x...................' + SIL(1, 20) },
    drums: {
      m: 'x.g.g...g...g...g...',
      j: 'xgggxgggxgggxgggxggg',
      d: 'x...............g...'.repeat(16) + 'x...g...g.......g...'.repeat(16),
      s: '............x.......',
      S: SIL(7, 20) + '..........ggxxxxxxxX' + SIL(7, 20) + '..........ggxxxxxxxX' + SIL(7, 20) + '..........ggxxxxxxxX' + SIL(8, 20),
      G: SIL(16, 20) + 'X...................' + SIL(7, 20) + 'X...................' + SIL(7, 20),
      y: HIT(8, 20),
      e: FILL(8, '............x.......', 20),
      l: SIL(16, 20) + 'x...x...x...x...x...'.repeat(8) + SIL(8, 20),
      v: FILL(8, 'x...................', 20),
    },
  };

  // ---------------- Laboratório Destruído (v0.38): o laboratório da Ferrolho em ruínas, com tanques, jaulas, lodo
  // tóxico e máquinas que ainda funcionam. O tema é a sirene do laboratório: lá e mi bemol (o trítono) se alternando como
  // um alarme e uma escada que desce até o sol sustenido; a parte B é o lamento da Doutora Yara, mais cantado. Vibrafone,
  // vidro, sintetizadores, máquinas, tique-taque e falhas ----------------
  const labA = 'a5 - eb6 - a5 - eb6 - | d6 c6 b5 a5 g#5 - - - | a5 - eb6 - a5 - eb6 - | f6 e6 d6 c6 b5 - - - | '
    + 'c6 - - - a5 - e5 - | f5 - a5 - c6 - e6 - | d6 - - - c6 - a5 - | b5 - - - g#5 - - .';
  const labB = 'a5 - - - c6 - e6 - | g#5 - - - b5 - d6 - | f5 - - - a5 - e6 - | e6 - - - c6 - a5 - | '
    + 'd6 - - - bb5 - f5 - | e5 - - - a5 - c6 - | f6 - - - e6 - d6 - | g#5 - - - - - - .';
  const labAc = 'Adim Dm,E7 Adim F,E | Am Fmaj7 Dm7 E7b9', labBc = 'Fmaj7 E7 Dm9 Am | Bb Am Dm,E7 E7b9';
  // o alarme ao longe (a sirene nos dois compassos de lá diminuto)
  const alarme = 'a5 - - - eb6 - - - | . | a5 - - - eb6 - - - | . | . | . | . | .';
  // mapa: o vibrafone toca a sirene devagar, frio, sobre o vidro, o sintetizador que pulsa e o tique-taque; a parte B é o
  // lamento na celesta, com o coro em "u" bem baixinho (o que sobrou dos experimentos); e a sirene volta com o alarme
  // tocando longe. Máquinas, faíscas, falhas e um baque de metal de vez em quando
  S.lab = {
    name: 'Laboratório Destruído', bpm: 84, reverb: 0.38, gain: 1.3, drumVol: 0.71, echo: 0.28, echoBeats: 0.75, echoFb: 0.4, amb: 'maquinas', ambVol: 1.76,
    chords: [labAc, labBc, labAc].join(' | '),
    parts: [
      { inst: 'vibes', notes: [labA, REST(8), labA].join(' | '), tema: 1 },
      { inst: 'celesta', notes: [REST(8), labB, REST(8)].join(' | '), vol: 1.16 },
      { inst: 'screech', notes: [REST(16), alarme].join(' | '), vol: 0.42, pan: 0.4 },
      { inst: 'synth', arp: '1 . 3 . 2 . 4 . 1 . 3 . 2 4 3 .', oct: 3, vol: 0.36, pan: -0.3 },
      { inst: 'choirOo', pad: true, oct: 4, on: '9-16', vol: 0.15 },
      { inst: 'glass', pad: true, oct: 4, on: '1-8,17-24', vol: 0.22, pan: 0.2 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.25 },
      { inst: 'sub', bass: 'R - - - R - - -', oct: 2, vol: 0.26 },
    ],
    drums: {
      r: 'g...g...g...g...',
      Z: '.........x......' + SIL(3),
      a: SIL(5) + '..........x.....' + SIL(2),
      k: SIL(16) + 'x.........x.....'.repeat(8),
      z: SIL(2) + '......x.........' + SIL(5),
    },
  };
  // luta: industrial com orquestra (132). O sintetizador toca a sirene sobre o baixo distorcido em semicolcheias, a
  // bigorna e as palmas; as cordas e os metais a repetem; a parte B é o lamento no coro, com os tímpanos; e tudo junto no
  // fim, com o alarme
  const labTema = [labA, labA, labB, labA].join(' | ');
  S['lab/luta'] = {
    name: 'Laboratório: luta', bpm: 132, reverb: 0.22, drumVol: 0.94, echo: 0.1, echoBeats: 0.75, amb: 'maquinas', ambVol: 1.18,
    intro: 'Adim | E7b9',
    chords: [labAc, labAc, labBc, labAc].join(' | '),
    parts: [
      { inst: 'lead', notes: labTema, on: '1-16,25-32', tema: 1 },
      { inst: 'strings', notes: labTema, on: '9-24', vol: 0.93 },
      { inst: 'brass', notes: labTema, tr: -12, on: '9-16,25-32', pan: -0.2, vol: 0.83 },
      { inst: 'choir', notes: labTema, tr: -12, on: '17-24', vol: 0.93 },
      { inst: 'screech', notes: alarme, on: '25-32', vol: 0.67, pan: 0.4, intro: 'a5 - - - eb6 - - - | .' },
      { inst: 'bassDist', bass: 'R . R R 8 . R R R . R R b7 . 8 .', oct: 2, vol: 0.31 },
      { inst: 'synth', arp: '1 1 4 1 2 1 4 1 1 1 4 1 3 2 4 1', oct: 3, vol: 0.36, pan: 0.3, intro: '1 1 4 1 2 1 4 1 1 1 4 1 3 2 4 1' },
      { inst: 'spicc', arp: '1 1 2 1 3 1 2 1', oct: 3, on: '17-32', vol: 0.3, pan: -0.3 },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, on: '17-32', vol: 0.37 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.37, intro: true },
    ],
    introDrums: { Z: 'x...x...x...x...' + 'x.x.x.x.xxxxxxxx', e: FILL(2, '........x.......'), a: 'x...............' + SIL(1) },
    drums: {
      k: 'x.....x...x.....',
      s: '....x.......x...',
      c: '....x.......x...',
      h: 'xgxgxgxgxgxgxgxg',
      a: '......x.......x.',
      Z: '..........x.....' + SIL(1),
      m: SIL(16) + 'x.......x.......'.repeat(8) + SIL(8),
      y: HIT(8),
      e: FILL(8, '........x.......'),
      z: SIL(3) + '..x.............' + SIL(4),
    },
  };
  // chefe: a Quimera Ômega, feita com um pouco de cada Soberano: drum and bass com orquestra (174). As cordas e o
  // sintetizador gritam a sirene; o coro e os metais entram na volta; na parte B a Quimera muda de forma e canta pedaços
  // dos temas de outros Soberanos, cada um no seu instrumento (o gancho da Fúria dos Céus no supersaw, a marcha do Senhor
  // das Brasas no órgão, a canção de ninar da Rainha do Lodo na caixinha de música e a valsa da Dama das Águas no coro em
  // "u"); e a sirene volta com tudo, a bateria em dobro, como na fuga
  const quimeraB = 'Am F Am F | Ammaj7 Dmmaj7 Am7 E7';
  const furia = 'e5 - - e5 - - a5 - - g5 - - e5 - c5 - | c5 - - c5 - - f5 - - e5 - - c5 - a4 -';
  const brasas = 'a4 - - a4 c5 - e5 - | f5 - - e5 d5 - c5 -';
  const lodo = 'a5 - - - - - e5 - | f5 - - - - - d5 -';
  const dama = 'g4 - c5 e5 - - - g5 | b5 - - g#5 - - - e5';
  S['lab/chefe'] = {
    name: 'Laboratório: chefe', bpm: 174, reverb: 0.24, gain: 0.88, drumVol: 0.91, echo: 0.1, amb: 'maquinas', ambVol: 1.2,
    intro: 'Adim | E7b9',
    chords: [labAc, labAc, quimeraB, labAc].join(' | '),
    parts: [
      { inst: 'strings', notes: [labA, labA, REST(8), labA].join(' | '), tema: 1 },
      { inst: 'lead', notes: [labA, labA, REST(8), labA].join(' | '), on: '1-8,25-32', vol: 0.64, pan: 0.3 },
      { inst: 'choir', notes: [labA, labA, REST(8), labA].join(' | '), tr: -12, on: '9-16,25-32', vol: 0.94 },
      { inst: 'brass', notes: [labA, labA, REST(8), labA].join(' | '), tr: -12, on: '9-16,25-32', pan: -0.2, vol: 0.82 },
      { inst: 'supersaw', notes: [REST(16), furia, REST(14)].join(' | '), vol: 1.17 },
      { inst: 'organ', notes: [REST(18), brasas, REST(12)].join(' | '), vol: 1.22 },
      { inst: 'musicbox', notes: [REST(20), lodo, REST(10)].join(' | '), vol: 1.3 },
      { inst: 'choirOo', notes: [REST(22), dama, REST(8)].join(' | '), vol: 0.81 },
      { inst: 'screech', notes: '.', on: [], intro: 'a5 - - - eb6 - - - | .', vol: 0.4 },
      { inst: 'bassDist', bass: 'R - - - - - - - - - R - - - - -', oct: 2, vol: 0.39 },
      { inst: 'synth', arp: '1 2 3 4 3 2 1 2 1 2 3 4 3 2 4 3', oct: 4, vol: 0.33, pan: 0.3 },
      { inst: 'spicc', arp: '1 1 . 1 1 . 1 1 1 1 . 1 1 . 1 .', oct: 3, vol: 0.23, pan: -0.3 },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, on: '25-32', vol: 0.35 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.37, intro: true },
    ],
    introDrums: { Z: 'x...x...x...x...' + 'x.x.x.x.xxxxxxxx', m: 'x...............' + 'x.......ggxxxxXX' },
    drums: {
      k: 'x.........x.....',
      s: '....x.......x...',
      h: 'x.x.x.x.x.x.x.x.'.repeat(24) + 'xgxgxgxgxgxgxgxg'.repeat(8),
      Z: '...x.......x....' + SIL(1),
      m: HIT(8) + HIT(8) + SIL(8) + 'x.......x.......'.repeat(8),
      y: HIT(8),
      e: FILL(8, '........x.......'),
      z: SIL(5) + '......x.........' + SIL(2),
    },
  };

  // ---------------- Núcleo da Terra (v0.38): as galerias de lava e cristal no fundo do mundo, a perfuratriz da Ferrolho
  // e o coração do mundo, onde a Tartaruga-Mundo acordou; ao sul, a Coluna de Luz sobe ao Paraíso. O tema é um chamado
  // primitivo em fá sustenido menor, de quintas que caem e sobem, com o sol natural (o frígio) no meio; a parte B é a
  // Coluna de Luz, que sobe em ré maior. Ocarina (o barro da terra), kalimba como cristais, o coração batendo, gotas e
  // a caverna ----------------
  const coreA = 'c#5 - - - f#4 - - - | a4 - b4 - c#5 - - - | b4 - - - d5 - - - | c#5 - - - - - - . | '
    + 'f#5 - - - d5 - - - | e5 - g#4 - b4 - - - | d5 - - - b4 - - - | c#5 - - - f#4 - - .';
  const coreB = 'a4 - d5 - f#5 - a5 - | e5 - - - c#5 - - - | f#5 - d5 - b4 - d5 - | c#5 - - - g#4 - - - | '
    + 'd5 - f#5 - a5 - d6 - | b5 - - - g#5 - e5 - | c#6 - - - b5 - - - | a5 - - - f#5 - - .';
  const coreAc = 'F#m F#m G F#m | D E G F#m', coreBc = 'D A Bm C# | D E F#m,E F#m';
  // mapa: a ocarina chama sobre o coração do mundo e o bordão, com a kalimba brilhando como cristais e as gotas; na parte
  // B a trompa canta a Coluna de Luz com o vidro; e a ocarina volta com a trompa uma oitava abaixo e os monges ao longe
  S.core = {
    name: 'Núcleo da Terra', bpm: 80, reverb: 0.45, drumVol: 0.87, echo: 0.22, echoBeats: 1.5, echoFb: 0.35, amb: 'caverna', ambVol: 3.24,
    chords: [coreAc, coreBc, coreAc].join(' | '),
    parts: [
      { inst: 'ocarina', notes: [coreA, REST(8), coreA].join(' | '), tema: 1 },
      { inst: 'horn', notes: [REST(8), coreB, REST(8)].join(' | '), vol: 1.12 },
      { inst: 'horn', notes: [REST(16), coreA].join(' | '), tr: -12, vol: 0.46, pan: -0.3 },
      { inst: 'kalimba', arp: '1 3 5 3 4 3 5 3', oct: 4, vol: 0.4, pan: 0.3 },
      { inst: 'glass', pad: true, oct: 4, on: '9-16', vol: 0.32 },
      { inst: 'chant', pad: true, oct: 3, on: '17-24', vol: 0.4 },
      { inst: 'drone', bass: 'R - - - - - - -', oct: 2, vol: 0.59 },
    ],
    drums: {
      H: 'x.......x.......',
      w: '..x.........x...' + SIL(1) + '.......x........' + SIL(1),
      n: SIL(8) + 'x.....x.x.......'.repeat(8) + SIL(8),
      q: SIL(11) + 'x...............' + SIL(12),
    },
  };
  // luta: a dança de guerra do fundo da terra em 12/8 (132): os metais graves cantam o chamado sobre os taikos, o tambor
  // de mão e o sino africano (a "linha do tempo" de 12 colcheias) e a marimba; o coro e a trompa o repetem; a parte B, a
  // Coluna de Luz, nas trompas e nas cordas; e tudo junto no fim, com o gongo
  const coreLuta = DOZE([coreA, coreA, coreB, coreA].join(' | '));
  S['core/luta'] = {
    name: 'Núcleo: luta', bpm: 132, steps: 3, reverb: 0.28, gain: 0.88, drumVol: 0.44, echo: 0.06, amb: 'caverna', ambVol: 1.66,
    intro: 'F#m | G',
    chords: [coreAc, coreAc, coreBc, coreAc].join(' | '),
    parts: [
      { inst: 'lowbrass', notes: coreLuta, tr: -12, on: '1-8,25-32', tema: 1 },
      { inst: 'choir', notes: coreLuta, tr: -12, on: '9-16,25-32', vol: 1.22 },
      { inst: 'horn', notes: coreLuta, on: '1-24', pan: -0.2, vol: 0.85 },
      { inst: 'strings', notes: coreLuta, on: '17-32', pan: 0.2, vol: 0.88 },
      { inst: 'brass', notes: coreLuta, on: '25-32', vol: 0.79 },
      { inst: 'marimba', arp: '1 3 5 3 1 3 4 3 5 3 4 3', oct: 4, vol: 0.29, pan: 0.3 },
      { inst: 'kalimba', arp: '5 . 4 . 3 . 5 . 6 . 5 .', oct: 5, vol: 0.33, pan: -0.3 },
      { inst: 'lowstr', bass: 'R - - R - - R - - 5 - -', oct: 2, vol: 0.39, intro: 'R - - - - - R - - - - -' },
      { inst: 'chant', pad: true, oct: 3, on: '1-8', vol: 0.39, intro: true },
      { inst: 'tremolo', pad: true, oct: 5, vol: 0.33 },
    ],
    introDrums: { d: 'X.....X.....' + 'X..X..X.XXXX', H: 'x.....x.....' + 'x.....x.....', G: 'x...........' + SIL(1, 12) },
    drums: {
      d: 'x..g..x..g.g',
      p: 'x.xx.xx.xx.x',
      r: 'x.x.xx.x.x.x',
      n: '..x..x..x.xx',
      m: 'x.....x.....'.repeat(7) + 'x.....xxxxxX',
      H: 'x.....x.....'.repeat(8) + SIL(24, 12),
      G: 'X...........' + SIL(15, 12) + 'X...........' + SIL(15, 12),
      y: HIT(8, 12),
      e: FILL(8, '......x.....', 12),
    },
  };
  // chefe: a Tartaruga-Mundo, lenta como uma montanha que anda, em 6/4 (92): o coro e os metais graves cantam o chamado
  // devagar sobre as cordas martelando; e cada compasso termina num golpe em cadeia (os taikos e a bigorna caindo um
  // depois do outro, cada vez mais rápido); na parte B, a Coluna de Luz, as trompas, os metais e as cordas sobem com o
  // tremolo e o trovão
  const coreChefe = DOZE([coreA, coreB].join(' | '));
  S['core/chefe'] = {
    name: 'Núcleo: chefe', bpm: 92, meter: 6, reverb: 0.32, drumVol: 0.46, echo: 0.06, amb: 'caverna', ambVol: 1.36,
    intro: 'F#m | G',
    chords: [coreAc, coreBc].join(' | '),
    parts: [
      { inst: 'choir', notes: coreChefe, tr: -12, tema: 1 },
      { inst: 'lowbrass', notes: coreChefe, tr: -12, on: '1-8', vol: 0.67 },
      { inst: 'horn', notes: coreChefe, on: '1-16', pan: -0.2, vol: 0.71 },
      { inst: 'brass', notes: coreChefe, on: '9-16', pan: 0.2, vol: 0.76 },
      { inst: 'strings', notes: coreChefe, on: '9-16', vol: 0.76 },
      { inst: 'spicc', arp: '1 1 1 3 1 1 1 4 1 1 3 1', oct: 4, vol: 0.4, pan: 0.3, intro: '1 1 1 3 1 1 1 4 1 1 3 1' },
      { inst: 'kalimba', arp: '1 3 5 3 4 3 5 3 6 5 4 3', oct: 5, vol: 0.3, pan: -0.3 },
      { inst: 'lowstr', bass: 'R - - - - - R - - - - -', oct: 2, vol: 0.35, intro: 'R - - - - - - - - - - -' },
      { inst: 'tremolo', pad: true, oct: 5, vol: 0.29 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.26, intro: true },
    ],
    introDrums: { m: 'x.......................' + 'gggggggggggggggxxxxxxxxX', G: 'x.......................' + SIL(1, 24) },
    drums: {
      d: 'X...............x...x.xx',
      a: '................x...x.x.',
      m: 'x...........x...........',
      H: 'x...........x...........'.repeat(8) + SIL(8, 24),
      G: 'X.......................' + SIL(7, 24) + 'X.......................' + SIL(7, 24),
      q: SIL(8, 24) + 'x.......................' + SIL(7, 24),
      y: HIT(8, 24),
      e: FILL(8, '................x.......', 24),
    },
  };

  // ---------------- O Paraíso (v0.38): ilhas de jardins sobre o mar de nuvens, onde a Baleia Celeste canta para A Verdade
  // continuar dormindo. O tema é a canção da Baleia: uma canção de ninar larga em lá maior, com o ré sustenido do lídio
  // (a cor do céu), que sobe e boia; a parte B sobe às estrelas. O canto da baleia, harpa, celesta, coro, sininhos,
  // passarinhos e o céu ----------------
  const parA = 'e5 - - - a5 - - - | b5 - - - d#6 - c#6 - | a5 - - - e5 - - - | f#5 - - - - - - . | '
    + 'd5 - - - f#5 - a5 - | d6 - - - b5 - a5 - | g#5 - - - b5 - e6 - | c#6 - - - - - - .';
  const parB = 'a5 - - - c#6 - f#6 - | f#6 - - - e6 - d6 - | e6 - - - b5 - g#5 - | a5 - - - c#6 - e6 - | '
    + 'f#6 - - - - - a5 - | g#5 - - - e6 - c#6 - | d6 - - - b5 - g#5 - | a5 - - - - - - .';
  const parAc = 'A B/A A F#m7 | D Bm7 E A', parBc = 'F#m D E A | D C#m Bm7,E A';
  // mapa: a Baleia canta a canção de longe, com o coro em "u" junto, sobre a harpa que boia em semicolcheias; na parte B
  // as cordas sobem às estrelas com a celesta; e a canção volta na flauta, com a baleia respondendo. Passarinhos e
  // sininhos
  S.paradise = {
    name: 'O Paraíso', bpm: 78, reverb: 0.5, gain: 1.08, drumVol: 1.2, echo: 0.24, echoBeats: 1.5, echoFb: 0.4, amb: 'ceu', ambVol: 3.68,
    chords: [parAc, parBc, parAc].join(' | '),
    parts: [
      { inst: 'whale', notes: [parA, REST(8), REST(8)].join(' | '), tr: -12, tema: 1 },
      { inst: 'choirOo', notes: [parA, REST(8), REST(8)].join(' | '), tr: -12, vol: 0.45 },
      { inst: 'strings', notes: [REST(8), parB, REST(8)].join(' | '), vol: 1.07 },
      { inst: 'flute', notes: [REST(16), parA].join(' | '), vol: 0.92 },
      { inst: 'whale', notes: [REST(16), 'a4 - - - - - - - | . | . | . | . | . | e4 - - - - - - - | .'].join(' | '), vol: 0.72, pan: -0.3 },
      { inst: 'harp', arp: '1 2 3 4 5 6 5 4 3 4 5 6 8 6 5 4', oct: 3, vol: 0.28, pan: 0.3 },
      { inst: 'celesta', arp: '. . 5 . . . 6 . . . 5 . . . 8 .', oct: 5, on: '9-16', vol: 0.41, pan: -0.2 },
      { inst: 'choirOo', pad: true, oct: 4, on: '9-24', vol: 0.21 },
      { inst: 'warmpad', pad: true, oct: 4, vol: 0.29 },
      { inst: 'bass', bass: 'R - - - - - - -', oct: 2, vol: 0.34 },
    ],
    drums: {
      P: SIL(1) + '......x.........' + SIL(2) + '..........x.....' + SIL(3),
      l: FILL(2, '........x.......'),
    },
  };
  // luta: heroica e celeste (160). As trompas cantam a canção sobre as cordas em semicolcheias e a harpa; as cordas a
  // tomam uma oitava acima; a parte B no coro com os trompetes e os sinos; e tudo junto no fim
  const parTema = [parA, parA, parB, parA].join(' | ');
  S['paradise/luta'] = {
    name: 'O Paraíso: luta', bpm: 160, reverb: 0.3, gain: 0.93, drumVol: 0.59, echo: 0.06, amb: 'ceu', ambVol: 1.97,
    intro: 'E | E',
    chords: [parAc, parAc, parBc, parAc].join(' | '),
    parts: [
      { inst: 'horn', notes: parTema, tr: -12, on: '1-8,25-32', tema: 1 },
      { inst: 'strings', notes: parTema, on: '9-24', vol: 1.04 },
      { inst: 'choir', notes: parTema, tr: -12, on: '17-24', vol: 0.83 },
      { inst: 'trumpet', notes: parTema, on: '17-32', pan: 0.2, vol: 0.9 },
      { inst: 'brass', notes: parTema, tr: -12, on: '25-32', pan: -0.2, vol: 0.8 },
      { inst: 'trumpet', notes: '.', on: [], intro: 'b4 - b4 b4 e5 - - - | g#5 - g#5 g#5 b5 - - -', pan: 0.2 },
      { inst: 'harp', arp: '1 2 3 4 5 6 5 4 3 4 5 6 8 6 5 4', oct: 4, vol: 0.27, pan: 0.3 },
      { inst: 'spicc', arp: '1 1 3 1 2 1 3 1 1 1 3 1 4 3 2 1', oct: 4, vol: 0.24, pan: -0.3 },
      { inst: 'lowstr', bass: 'R - R - R - R -', oct: 2, vol: 0.39, intro: 'R - - - - - - - | R - - - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, on: '17-32', vol: 0.41 },
      { inst: 'choir', pad: true, oct: 4, on: '1-16', vol: 0.34, intro: true },
      { inst: 'glock', arp: '8 . . . 6 . . . 5 . . . 6 . . .', oct: 5, vol: 0.35 },
    ],
    introDrums: { S: 'ggggggggxxxxxxxX' + 'X...............', m: 'x...............' + 'x.......ggxxxxXX', y: SIL(1) + HIT(1) },
    drums: {
      k: 'x.......x.x.....',
      s: '....x.......x...',
      S: SIL(7) + '........ggxxxxXX' + SIL(7) + '........ggxxxxXX' + SIL(7) + '........ggxxxxXX' + SIL(8),
      j: '..x...x...x...x.',
      m: 'x.......x.......',
      y: HIT(8),
      e: FILL(8, '........x.......'),
      l: SIL(16) + '..x.......x.....'.repeat(8) + SIL(8),
      T: FILL(8, '............xxxx'),
    },
  };
  // chefe: a Baleia Celeste, a canção em 12/8 (84), largo e enorme: o coro e a baleia a cantam sobre o órgão, os
  // tímpanos e a harpa; a parte B é o Canto dos Ecos (os metais respondem ao coro, cada frase com o seu eco); e a canção
  // volta com tudo, com o gongo e os sinos
  const baleia = DOZE([parA, parB, parA].join(' | '));
  S['paradise/chefe'] = {
    name: 'O Paraíso: chefe', bpm: 84, steps: 3, reverb: 0.4, gain: 0.93, drumVol: 0.6, echo: 0.2, echoBeats: 1.5, echoFb: 0.4, amb: 'ceu', ambVol: 1.77,
    intro: 'E | E',
    chords: [parAc, parBc, parAc].join(' | '),
    parts: [
      { inst: 'choir', notes: baleia, tr: -12, on: '1-8,17-24', tema: 1, intro: 'b4 - - - - - - - - - - - | g#4 - - - - - - - - - - -' },
      { inst: 'whale', notes: baleia, tr: -12, on: '1-8', vol: 0.57 },
      { inst: 'brass', notes: baleia, on: '9-24', pan: 0.2, vol: 0.79 },
      { inst: 'strings', notes: baleia, on: '9-24', pan: -0.2, vol: 0.8 },
      { inst: 'horn', notes: baleia, tr: -12, on: '17-24', vol: 0.72 },
      { inst: 'organ', pad: true, oct: 3, vol: 0.34, intro: true },
      { inst: 'harp', arp: '1 2 3 4 5 6 8 6 5 4 3 2', oct: 4, vol: 0.35, pan: 0.3 },
      { inst: 'lowstr', bass: 'R - - - - - 5 - - - - -', oct: 2, vol: 0.39, intro: 'R - - - - - - - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - - - - - - - - -', oct: 2, on: '9-24', vol: 0.37 },
      { inst: 'tremolo', pad: true, oct: 5, vol: 0.28 },
      { inst: 'glock', arp: '8 . . 6 . . 5 . . 6 . .', oct: 5, vol: 0.4, pan: -0.2 },
      { inst: 'bell', notes: 'a4 - - - - - - - - - - - | . | . | .', on: '17-24', vol: 0.95, pan: -0.3 },
    ],
    introDrums: { m: 'gggggggggxxx' + 'xxxxxxxxxxxX', G: 'x...........' + SIL(1, 12) },
    drums: {
      m: 'x.....x.....',
      d: 'X.......x...',
      S: SIL(7, 12) + '......ggxxxX' + SIL(7, 12) + '......ggxxxX' + SIL(8, 12),
      G: 'X...........' + SIL(15, 12) + 'X...........' + SIL(7, 12),
      y: HIT(4, 12),
      e: FILL(4, '......x.....', 12),
      l: SIL(16, 12) + '..x.....x...'.repeat(8),
    },
  };

  // ---------------- O Vazio (v0.38): ilhas de terra escura soltas sobre o abismo e, no fundo, o olho da Verdade. O tema é
  // a canção do Sino (a do Santuário) de trás para frente, como o eco estranho que volta do oeste, e em mi menor: o
  // que era um hino vira um feitiço. Sinos com muito eco, coro do abismo, pratos ao contrário (tudo soa ao contrário),
  // zumbido e o vazio ----------------
  const vazioA = '. b5 - - - - - - | f#5 - a5 - c6 - - - | e5 - g5 - b5 - - - | e5 - a5 - c6 - - - | '
    + '. b5 - - - - - - | c6 - g5 - e5 - - - | b4 - d#5 - f#5 - - - | g5 - e5 - b4 - - -';
  const vazioB = '. b5 - - - - - - | a5 - c6 - e6 - - - | f#5 - b5 - d#6 - - - | e6 - f#6 - c6 - a5 - | '
    + '. b5 - - - - - - | a5 - e6 - c6 - - - | b5 - g5 - b5 - d#6 - | c6 - e6 - c6 - g5 -';
  const vazioAc = 'Em F#m7b5 Em Am | B C B Em', vazioBc = 'Em Am B Am6 | Em Am Em,B C';
  // mapa: o Sino toca a sua canção ao contrário, devagar e com muito eco, sobre o zumbido e o vidro; na parte B o coro do
  // abismo (em "u") canta a outra metade; pratos ao contrário antes de cada frase e sussurros
  S.void = {
    name: 'O Vazio', bpm: 60, reverb: 0.55, gain: 1.57, drumVol: 0.76, echo: 0.3, echoBeats: 1.5, echoFb: 0.45, amb: 'vazio', ambVol: 4.28,
    chords: [vazioAc, vazioBc].join(' | '),
    parts: [
      { inst: 'bell', notes: [vazioA, REST(8)].join(' | '), tema: 1 },
      { inst: 'choirOo', notes: [REST(8), vazioB].join(' | '), vol: 0.48 },
      { inst: 'celesta', notes: [REST(8), vazioB].join(' | '), vol: 0.38, pan: 0.3 },
      { inst: 'glass', pad: true, oct: 4, vol: 0.26, pan: -0.2 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.24 },
      { inst: 'drone', bass: 'R - - - - - - -', oct: 2, vol: 0.35 },
    ],
    drums: {
      e: FILL(4, '........x.......'),
      W: SIL(2) + '....x...........' + SIL(5) + '........x.......' + SIL(7),
      G: 'g...............' + SIL(15),
    },
  };
  // luta: horror épico (160). As cordas cantam a canção ao contrário sobre o ostinato de três contra quatro e os
  // tambores; o coro e os metais a repetem; a parte B com o órgão, os guinchos e as falhas (a realidade se rasgando); e
  // tudo junto no fim
  const vazioTema = [vazioA, vazioA, vazioB, vazioA].join(' | ');
  S['void/luta'] = {
    name: 'O Vazio: luta', bpm: 160, reverb: 0.3, drumVol: 0.48, echo: 0.08, amb: 'vazio', ambVol: 2.75,
    intro: 'B | B',
    chords: [vazioAc, vazioAc, vazioBc, vazioAc].join(' | '),
    parts: [
      { inst: 'strings', notes: vazioTema, on: '1-8,25-32', tema: 1 },
      { inst: 'choir', notes: vazioTema, tr: -12, on: '9-16,25-32', vol: 1 },
      { inst: 'brass', notes: vazioTema, tr: -12, on: '9-24', pan: 0.2, vol: 0.89 },
      { inst: 'organ', notes: vazioTema, on: '17-24', pan: -0.2, vol: 0.89 },
      { inst: 'screech', notes: [REST(18), 'd#6 - - - - - - .', REST(3), 'b5 - - - - - . .', REST(9)].join(' | '), vol: 0.74, pan: 0.3 },
      { inst: 'spicc', arp: '1 3 5 1 3 5 1 3 5 1 3 5 1 3 5 1', oct: 4, vol: 0.24, pan: 0.3 },
      { inst: 'lowstr', bass: 'R - R - R - R -', oct: 2, vol: 0.36, intro: 'R - - - - - - - | R - - - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, on: '17-32', vol: 0.39 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.32, intro: true },
      { inst: 'bell', notes: 'b4 - - - - - - - | . | . | .', vol: 0.84, pan: -0.3, intro: 'b4 - - - - - - - | .' },
    ],
    introDrums: { e: SIL(1) + '........x.......', m: 'x...............' + 'x.......ggxxxxXX' },
    drums: {
      k: 'x..x......x.....',
      s: '....x.......x...',
      h: 'x.x.x.x.x.x.x.x.',
      d: SIL(8) + 'x.....g...g.....'.repeat(24),
      Z: SIL(16) + '..........x.....' + SIL(1) + '......x.........' + SIL(5) + SIL(8),
      m: 'x.......x.......',
      y: HIT(8),
      e: FILL(4, '........x.......'),
    },
  };
  // chefe: A Verdade, a luta final (172). O coro canta a canção do Sino ao contrário sobre o órgão, os tambores e as
  // falhas, com acentos que nunca caem no mesmo lugar (a Verdade Caótica); os metais e as cordas a repetem; a parte B
  // é a Verdade Nua (guinchos, tremolo, gongo); e no fim a canção do Sino volta inteira, para a frente e em mi maior,
  // com os trompetes, o coro e o Sino tocando de novo, até o si que leva de volta ao começo
  const verdade = [vazioA, vazioA, vazioB, santA].join(' | ');
  S['void/chefe'] = {
    name: 'O Vazio: chefe', bpm: 172, reverb: 0.32, gain: 0.89, drumVol: 0.4, echo: 0.08, amb: 'vazio', ambVol: 2.75,
    intro: 'B | B',
    chords: [vazioAc, vazioAc, vazioBc, santAc].join(' | '),
    parts: [
      { inst: 'choir', notes: verdade, tr: -12, tema: 1, intro: 'd#5 - - - - - - - | f#5 - - - - - - -' },
      { inst: 'brass', notes: verdade, on: '9-16,25-32', pan: 0.2, vol: 0.84 },
      { inst: 'strings', notes: verdade, on: '1-32', pan: -0.2, vol: 0.82 },
      { inst: 'trumpet', notes: verdade, on: '25-32', vol: 0.91 },
      { inst: 'organ', pad: true, oct: 3, on: '1-24', vol: 0.37, intro: true },
      { inst: 'screech', notes: [REST(18), 'd#6 - - - - - - -', 'f#6 - - - - - - .', REST(12)].join(' | '), vol: 0.62, pan: 0.3 },
      { inst: 'spicc', arp: '1 3 5 1 3 5 1 3 5 1 3 5 1 3 5 1', oct: 4, on: '1-24', vol: 0.23, pan: 0.3 },
      { inst: 'spicc', arp: '1 2 3 2 1 2 3 2 1 2 3 2 4 3 2 1', oct: 4, on: '25-32', vol: 0.22, pan: 0.3 },
      { inst: 'lowstr', bass: 'R - R R - R R -', oct: 2, vol: 0.32, intro: 'R - - - - - - - | R - - - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, on: '9-32', vol: 0.34 },
      { inst: 'tremolo', pad: true, oct: 4, on: '17-24', vol: 0.34 },
      { inst: 'tremolo', pad: true, oct: 5, on: '1-16', vol: 0.27 },
      { inst: 'bell', notes: 'e4 - - - - - - - | . | . | .', on: '25-32', vol: 1.12, pan: -0.3 },
    ],
    introDrums: { G: 'x...............' + SIL(1), m: 'gggggggggxxxxxxX' + 'X.......ggxxxxXX', Z: SIL(1) + 'x.x.x.x.xxxxxxxx' },
    drums: {
      k: 'x..x..x...x.x...'.repeat(8) + 'x...x..x..x...x.'.repeat(8) + 'x..x..x...x.x...'.repeat(8) + 'x.......x.......'.repeat(8),
      s: '....x.......x...',
      h: 'xgxgxgxgxgxgxgxg',
      d: 'x.....g...g.....',
      Z: '...x......x.....' + SIL(1) + '.......x......x.' + SIL(1),
      m: 'x.......x.......'.repeat(24) + 'x...x...x...x...'.repeat(8),
      S: SIL(7) + '........ggxxxxXX' + SIL(7) + '........ggxxxxXX' + SIL(7) + '........ggxxxxXX' + SIL(8),
      G: 'X...............' + SIL(15) + 'X...............' + SIL(7) + 'X...............' + SIL(7),
      y: HIT(8),
      e: FILL(8, '........x.......'),
    },
  };

  // ---------------- Ilha dos Desafios (v0.38): a ilha no meio do mar, com o píer da Capitã Marisol, a praia, a mata e,
  // ao norte, as ruínas da arena dos antigos campeões. O tema é uma canção de marinheiro em ré dórico, de bater o pé; a
  // parte B é o refrão, que todo mundo canta junto. Acordeão, rabeca, apito, violão, baixo de pau, palmas, pés e o mar
  // ----------------
  const ilhaA = 'd5 - - - a4 - d5 e5 | f5 - - - a5 - f5 - | e5 - - - g5 - e5 - | c5 - - - - - - . | '
    + 'd5 - - - a4 - d5 e5 | f5 - - - g5 - a5 - | g5 - - - e5 - c5 - | d5 - - - - - - .';
  const ilhaB = 'a5 - - - c6 - - - | g5 - - - e5 - - - | f5 - - - a5 - - - | e5 - - - c5 - - - | '
    + 'd5 - - - f5 - bb5 - | a5 - - - g5 - e5 - | f5 - - - d5 - a4 - | d5 - - - - - - .';
  const ilhaAc = 'Dm Dm C C | Dm Dm C,Am Dm', ilhaBc = 'F C Dm Am | Bb F,C Dm Dm';
  // mapa: o acordeão canta a canção sobre o violão, o "pum-pá" do baixo de pau, os pés e as palmas; a rabeca e o apito a
  // repetem; no refrão os marinheiros cantam juntos e gritam "HEY!"; e todo mundo no fim. As ondas e as gaivotas
  S.desafios = {
    name: 'Ilha dos Desafios', bpm: 112, reverb: 0.3, gain: 1.07, drumVol: 0.86, echo: 0.08, amb: 'mar', ambVol: 1.72,
    chords: [ilhaAc, ilhaAc, ilhaBc, ilhaAc].join(' | '),
    parts: [
      { inst: 'accordion', notes: [ilhaA, REST(8), ilhaB, ilhaA].join(' | '), tema: 1 },
      { inst: 'fiddle', notes: [REST(8), ilhaA, REST(8), ilhaA].join(' | '), vol: 0.87 },
      { inst: 'whistle', notes: [REST(8), OCT(ilhaA, 1), REST(16)].join(' | '), vol: 0.57, pan: 0.3 },
      { inst: 'choir', notes: [REST(16), ilhaB, REST(8)].join(' | '), tr: -12, vol: 1.04 },
      { inst: 'shout', notes: [REST(16), 'd5 . . . . . . . | ' + REST(3) + ' | d5 . . . . . . . | ' + REST(3), REST(8)].join(' | '), vol: 0.87 },
      { inst: 'guitar', arp: '. x . x . x . x', oct: 3, vol: 0.38, pan: -0.3 },
      { inst: 'upright', bass: 'R - 5 - R - 5 -', oct: 2, vol: 0.33 },
    ],
    drums: {
      k: 'x.......x.......',
      c: '....x.......x...',
      j: '..g...g...g...g.',
      P: SIL(2) + '..........x.....' + SIL(5),
    },
  };
  // luta: a abordagem dos campeões em 6/8 (152): a canção larga nas cordas sobre o galope das cordas e dos tambores, com
  // a rabeca junto; as trompas a repetem; o refrão no coro e nos metais; e tudo junto no fim
  const ilhaLuta = SEIS8([ilhaA, ilhaA, ilhaB, ilhaA].join(' | '));
  const ilhaAc6 = 'Dm Dm Dm Dm C C C C | Dm Dm Dm Dm C Am Dm Dm', ilhaBc6 = 'F F C C Dm Dm Am Am | Bb Bb F C Dm Dm Dm Dm';
  S['desafios/luta'] = {
    name: 'Ilha dos Desafios: luta', bpm: 152, meter: 2, steps: 3, reverb: 0.28, gain: 0.95, drumVol: 0.44, echo: 0.06, amb: 'mar', ambVol: 1.12,
    intro: 'A | A',
    chords: [ilhaAc6, ilhaAc6, ilhaBc6, ilhaAc6].join(' | '),
    parts: [
      { inst: 'strings', notes: ilhaLuta, on: '1-16,33-64', tema: 1 },
      { inst: 'fiddle', notes: ilhaLuta, on: '1-16,49-64', vol: 0.68, pan: 0.3 },
      { inst: 'horn', notes: ilhaLuta, tr: -12, on: '17-32,49-64', pan: -0.2, vol: 0.84 },
      { inst: 'choir', notes: ilhaLuta, tr: -12, on: '33-48', vol: 1.04 },
      { inst: 'brass', notes: ilhaLuta, on: '33-64', pan: 0.2, vol: 0.88 },
      { inst: 'horn', notes: '.', on: [], intro: 'a4 - - - - - | c#5 - - e5 - -' },
      { inst: 'spicc', arp: '1 3 2 1 3 2', oct: 4, vol: 0.31, pan: 0.3, intro: '1 3 2 1 3 2' },
      { inst: 'lowstr', bass: 'R - - 5 - -', oct: 2, vol: 0.37, intro: 'R - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - - -', oct: 2, on: '33-64', vol: 0.36 },
      { inst: 'accordion', pad: true, oct: 4, on: '1-16', vol: 0.27 },
    ],
    introDrums: { d: 'X.....' + 'X..X.X', S: SIL(1, 6) + 'ggxxxX', m: 'x.....' + 'x.....' },
    drums: {
      d: 'x..g..',
      k: 'x.....',
      s: '...x..',
      m: 'x..x..',
      j: 'xgxgxg',
      S: SIL(15, 6) + 'ggxxxX' + SIL(15, 6) + 'ggxxxX' + SIL(15, 6) + 'ggxxxX' + SIL(16, 6),
      y: HIT(16, 6),
      e: FILL(16, '...x..', 6),
    },
  };

  return S;
})();
