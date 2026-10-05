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
// Águas, o 7/8 da Rainha do Lodo, o 5/4 do Tigre da Nevasca, o Dies Irae
// do Rei Espectral...), quase todas com uma introdução que toca uma vez.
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
      { inst: 'flute', notes: bosqueTema, on: '1-8' },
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
      { inst: 'fiddle', notes: bosqueLuta, intro: '. | a4 b4 c#5 d5 e5 g5' },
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
      { inst: 'horn', notes: [OCT(reiA, -1), REST(4), cacada, OCT(reiB, -1)].join(' | '), intro: '. | a3 - - e4 - - a4 - - c#5 - -' },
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

  // ---------------- Rio Cristalino: a água correndo, barcarola em 6/8 (ré maior com o 4º aumentado), harpa em ondas, gotas ----------------
  const rio = 'a5 - - f#5 - e5 | g#5 - - b5 - g#5 | f#5 - - e5 - d5 | e5 - - - - - | d5 - - f#5 - a5 | b5 - - a5 - f#5 | g5 - - e5 - d5 | e5 - - - c#5 - | '
    + 'd6 - - b5 - - | c#6 - - a5 - - | b5 - - g5 - e5 | f#5 - - - - - | g5 - a5 b5 - d6 | c#6 - - e6 - c#6 | b5 - - g5 - - | a5 - - - - - | '
    + 'f#5 - - b5 - a5 | g5 - - d5 - b4 | a5 - - f#5 - d5 | b5 - - d6 - - | e6 - - d6 - b5 | c#6 - - a5 - e5 | f#5 - - a5 - c#6 | d6 - - - - -';
  S.river = {
    name: 'Rio Cristalino', bpm: 56, meter: 2, steps: 3, reverb: 0.4, gain: 1.59, ambVol: 0.84, drumVol: 0.74, echo: 0.3, echoBeats: 1 / 3, echoFb: 0.35, amb: 'agua',
    chords: 'Dmaj7 E/D Dmaj7 E/D | Bm7 Gmaj7 Em7 A | Gmaj7 F#m7 Em7 Dmaj7 | Gmaj7 F#m7 Em7 A7sus4 | Bm7 Gmaj7 Dmaj7/F# Gmaj7 | Em7 A Dmaj7 Dmaj7',
    parts: [
      { inst: 'celesta', notes: rio, on: '1-8,17-24' },
      { inst: 'flute', notes: rio, on: '9-16', vol: 0.68 },
      { inst: 'vibes', notes: rio, tr: -12, on: '17-24', vol: 0.42, pan: -0.3 },
      { inst: 'harp', arp: '1 2 3 4 5 6 7 6 5 4 3 2', oct: 3, vol: 0.29, pan: 0.3 },
      { inst: 'drop', notes: REST(16) + ' | . d6 . . a5 . | . b5 . . f#6 . | . a5 . . d6 . | . d6 . . b5 . | . g5 . . e6 . | . e6 . . c#6 . | . f#6 . . a5 . | . d6 . . . .', vol: 0.68, pan: -0.35 },
      { inst: 'glass', pad: true, oct: 4, voices: 4, vol: 0.3 },
      { inst: 'upright', bass: 'R - - 5 - -', oct: 2, vol: 0.42 },
    ],
    drums: { w: '..x...' + '.....x' + '...x..' + '......' + '.x....' + '....x.' + '......' + 'x..x..' },
  };
  // luta: ondas que quebram, harpa e marimba em semicolcheias, metais por cima, tímpanos que crescem como onda e gotas (si menor)
  const rioLuta = 'f#5 - - b5 - - a5 - | g5 - - - d5 - b4 - | a5 - - f#5 - - d5 - | e5 - - - c#5 - - - | '
    + 'd5 - f#5 - b5 - d6 - | d6 - - c#6 b5 - g5 - | e5 - - g5 - - b5 - | a#5 - - - c#6 - - - | '
    + 'b5 - - - d6 - - - | c#6 - - - e6 - - - | c#6 - - a5 - - f#5 - | b5 - - - - - - - | '
    + 'g5 - a5 - b5 - d6 - | e6 - - - c#6 - a5 - | a#5 - - - f#5 - c#6 - | f#5 - - - - - . .';
  const onda = 'x.......x.......';
  S['river/luta'] = {
    name: 'Rio: luta', bpm: 156, reverb: 0.26, drumVol: 0.27, echo: 0.12, amb: 'agua', ambVol: 0.54,
    intro: 'F# | F#', chords: 'Bm G D A | Bm G Em F# | G A F#m Bm | G A F# F#',
    parts: [
      { inst: 'brass', notes: rioLuta, intro: '. | c#5 - - - f#5 - - -' },
      { inst: 'horn', notes: 'd4 - - - - - - - | e4 - - - - - - - | f#4 - - - - - - - | f#4 - - - d4 - - - | g4 - - - - - - - | a4 - - - - - - - | a#4 - - - - - - - | c#5 - - - - - - -', on: '9-16', vol: 0.54, pan: -0.25 },
      { inst: 'harp', arp: '1 2 3 4 5 4 3 2 1 2 3 4 5 6 5 4', oct: 4, vol: 0.27, pan: 0.3, intro: '. | 1 2 3 4 5 6 7 8 9 . . . . . . .' },
      { inst: 'marimba', arp: '1 3 5 3 4 3 5 3', oct: 4, vol: 0.27, pan: -0.3 },
      { inst: 'spicc', arp: '1 . 1 1 2 . 2 2 3 . 3 3 2 . 2 2', oct: 3, vol: 0.24 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.36, pan: 0.2, intro: true },
      { inst: 'choirOo', pad: true, oct: 4, vol: 0.32, on: '9-16' },
      { inst: 'lowstr', bass: 'R - R - R - R -', oct: 2, vol: 0.51, intro: 'R - - - - - - -' },
    ],
    introDrums: { m: 'x...............g.g.g.g.x.x.x.xX', e: FILL(2, '........x.......'), y: HIT(2) },
    drums: {
      m: onda.repeat(3) + 'x.......g.g.x.xX', d: 'x.....x...x.....', s: '....x.......x...', k: 'x.....x.x.......',
      w: '...x......x...x.' + '......x.........' + '..x.......x.....' + '.........x....x.', y: HIT(4), e: FILL(4, '........x.......'),
    },
  };
  // chefe: a Dama das Águas, valsa trágica em 3/4 (sol menor), a sereia (coro em "u") e depois os metais, harpa e tremolo
  const dama = 'd5 - - | g5 - bb5 | bb5 - - | g5 - eb5 | c6 - - | eb6 - c6 | a5 - - | f#5 - - | '
    + 'g5 - - | bb5 - d6 | d6 - - | bb5 - f5 | g5 - - | eb5 - g5 | f#5 - - | d5 - - | '
    + 'eb5 - g5 | bb5 - - | a5 - c6 | c6 - a5 | d6 - - | bb5 - f5 | g5 - - | d6 - bb5 | '
    + 'c6 - - | eb6 - - | d6 - bb5 | g5 - - | f#5 - a5 | d6 - - | c6 - a5 | f#5 - -';
  S['river/chefe'] = {
    name: 'Rio: chefe', bpm: 176, meter: 3, reverb: 0.32, gain: 0.86, drumVol: 0.71, echo: 0.15, amb: 'agua', ambVol: 0.65,
    chords: 'Gm Gm Eb Eb | Cm Cm D D | Gm Gm Bb Bb | Eb Cm D D | Eb Eb F F | Bb Bb Gm Gm | Cm Cm Gm/D Gm/D | D D D7 D7',
    parts: [
      { inst: 'choirOo', notes: dama, on: '1-16' },
      { inst: 'brass', notes: dama, on: '17-32', vol: 1.09 },
      { inst: 'strings', notes: dama, tr: -12, on: '17-32', vol: 0.59, pan: -0.25 },
      { inst: 'harp', arp: '1 2 3 4 5 6', oct: 3, vol: 0.34, pan: 0.3 },
      { inst: 'spicc', arp: '. x x', oct: 4, vol: 0.71, pan: -0.2 },
      { inst: 'tremolo', pad: true, oct: 4, vol: 0.43, pan: 0.2 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.51, on: '17-32' },
      { inst: 'lowstr', bass: 'R - -', oct: 2, vol: 0.66 },
    ],
    drums: {
      m: 'x...........'.repeat(7) + 'x...g.g.x.xX', k: 'x...........', y: HIT(8, 12), e: FILL(8, '....x.......', 12),
      w: '......x.....' + SIL(1, 12) + '..x.........' + SIL(1, 12) + '.........x..' + SIL(3, 12),
    },
  };

  // ---------------- Pântano Sombrio: escuro e lento (mi frígio), clarinete grave, caixinha de música desafinada, sapos e bolhas ----------------
  S.swamp = {
    name: 'Pântano Sombrio', bpm: 66, reverb: 0.42, gain: 1.24, drumVol: 0.66, echo: 0.3, amb: 'brejo', ambVol: 2.28,
    chords: 'Em F/E Em F/E | Am/E B7/D# Em Em | Cmaj7 B7 Em Em/D | Cm6 B7 Em F/E',
    parts: [
      { inst: 'clarinet', notes: 'e3 - - - - - g3 - | f3 - - - a3 - c4 - | b3 - - - g3 - e3 - | f3 - - - - - . . | '
        + 'a3 - - c4 e4 - - - | d#4 - - - f#4 - a4 - | g4 - - - b3 - e4 - | e4 - - - - - - - | '
        + 'g4 - - - b4 - - - | a4 - - - f#4 - - - | g4 - - e4 b3 - - - | d4 - - - e4 - - - | '
        + 'eb4 - - - c4 - - - | d#4 - - - b3 - - - | e4 - - - g3 - - - | f3 - - - - - - -' },
      { inst: 'musicbox', notes: REST(8) + ' | e6 . . b5 . . g5 . | d#6 . . b5 . . f#5 . | g6 . . e6 . . b5 . | f#6 . . e6 . . d6 . | eb6 . . c6 . . a5 . | d#6 . . a5 . . f#5 . | b5 . . g5 . . e5 . | f5 . . c6 . . a5 .', vol: 0.81, pan: 0.3 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.44 },
      { inst: 'tremolo', pad: true, oct: 4, vol: 0.36, on: '9-16', pan: -0.2 },
      { inst: 'drone', bass: 'R - - - - - - -', oct: 2, vol: 0.66 },
    ],
    drums: {
      f: '..........x.....' + SIL(1) + '...x............' + '.........x...x..',
      u: SIL(1) + '.....x..........' + SIL(1) + '..x.............',
      t: 'g.....g.........',
    },
  };
  // luta: arrastada e pesada (dó frígio), clarinete e metais graves em oitavas, baixo sujo, tambores tribais, bolhas e sapos
  const lodoLuta = 'c4 - - - eb4 - g4 - | ab4 - - - f4 - db4 - | c4 - - g3 - - c4 - | db4 - - - - - . . | '
    + 'eb4 - - c4 - - ab3 - | d4 - - bb3 - - g3 - | f3 - - ab3 - - c4 - | b3 - - - d4 - - - | '
    + 'g4 - - - eb4 - c4 - | f4 - - - db4 - bb3 - | c4 - - - eb4 - ab4 - | f4 - - - - - . . | '
    + 'g4 - - - c5 - - - | bb4 - - - f4 - - - | ab4 - - - db5 - - - | b4 - - - f4 - d4 -';
  S['swamp/luta'] = {
    name: 'Pântano: luta', bpm: 132, reverb: 0.3, gain: 1.05, drumVol: 0.4, echo: 0.15, amb: 'brejo', ambVol: 1.12,
    intro: 'Cm | Db', chords: 'Cm Db Cm Db | Ab Gm Fm G | Cm Bbm Ab Db | Cm Bbm Db G7',
    parts: [
      { inst: 'clarinet', notes: lodoLuta, intro: 'c4 - - - - - - - | db4 - - - - - - -' },
      { inst: 'lowbrass', notes: lodoLuta, tr: -12, vol: 0.46 },
      { inst: 'bassDist', bass: 'R R . R R . 5 . | R R . R . R 8 .', oct: 2, vol: 0.39 },
      { inst: 'tremolo', pad: true, oct: 4, vol: 0.36, pan: 0.25 },
      { inst: 'choirOo', pad: true, oct: 4, vol: 0.34, on: '9-16', intro: true, pan: -0.2 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.43 },
    ],
    introDrums: { t: 'x.....x.....x...x..x..x.x.x.x.xx', u: '........x...........x...........', e: FILL(2, '........x.......') },
    drums: {
      k: 'x......x..x.....', s: '........x.......', t: '..x..x.....x..x.', T: '.......x.......x', d: 'x...............', p: 'g.g.g.g.g.g.g.g.',
      u: '...........x....' + SIL(1), f: SIL(2) + '..........x.....' + SIL(3) + '....x...........' + SIL(1), y: HIT(8), e: FILL(8, '........x.......'),
    },
  };
  // chefe: a Rainha do Lodo, cambaleante em 7/8 (2+2+3), órgão e coro em "u" (ré frígio), taikos e bolhas de lama
  S['swamp/chefe'] = {
    name: 'Pântano: chefe', bpm: 300, meter: 7, unit: 8, steps: 2, reverb: 0.32, gain: 0.9, drumVol: 0.38, echo: 0.12, amb: 'brejo', ambVol: 1.26,
    intro: 'Dm | Eb', chords: 'Dm Eb Dm Eb | Gm A Dm Dm | Bb Eb Dm Dm | Gm Eb A A | Dm Eb Cm Dm | Bb A Dm Eb',
    parts: [
      { inst: 'organ', notes: 'd5 - a4 - f5 - - | eb5 - bb4 - g5 - - | d5 - f5 - a5 - - | g5 - eb5 - bb4 - - | g4 - bb4 - d5 - - | c#5 - e5 - a5 - - | f5 - a5 - d5 - - | d5 - - - - - - | '
        + 'd5 - f5 - bb5 - - | g5 - bb5 - eb6 - - | f5 - a5 - d6 - - | a5 - - - - - - | bb5 - g5 - d5 - - | eb5 - g5 - bb5 - - | a5 - e5 - c#5 - - | e5 - - - - - - | '
        + 'd6 - a5 - f5 - - | eb6 - bb5 - g5 - - | c6 - g5 - eb5 - - | d6 - a5 - f5 - - | bb5 - f5 - d5 - - | c#6 - a5 - e5 - - | d5 - - - f5 - - | eb5 - - - g5 - -',
        intro: 'd5 - - - - - - | eb5 - - - - - -' },
      { inst: 'choirOo', notes: REST(8) + ' | f5 - - - - - - | g5 - - - - - - | a5 - - - - - - | f5 - - - - - - | d5 - - - - - - | eb5 - - - - - - | e5 - - - - - - | c#5 - - - - - - | '
        + 'f5 - - - - - - | g5 - - - - - - | g5 - - - - - - | f5 - - - - - - | f5 - - - - - - | e5 - - - - - - | d5 - - - - - - | eb5 - - - - - -', vol: 0.46, pan: -0.25 },
      { inst: 'lowbrass', notes: REST(16) + ' | d5 - a4 - f5 - - | eb5 - bb4 - g5 - - | c5 - g4 - eb5 - - | d5 - a4 - f5 - - | bb4 - f4 - d4 - - | c#5 - a4 - e4 - - | d4 - - - f4 - - | eb4 - - - g4 - -', tr: -12, vol: 0.62 },
      { inst: 'spicc', arp: '1 . 1 1 1 . 1 1 1 . 1 1 3 2', oct: 3, vol: 0.26, pan: 0.3 },
      { inst: 'bassDist', bass: 'R - R - R 5 8', oct: 2, vol: 0.38 },
      { inst: 'chant', pad: true, oct: 3, vol: 0.61, intro: true },
      { inst: 'tremolo', pad: true, oct: 4, vol: 0.4, on: '17-24', pan: 0.2 },
    ],
    introDrums: { d: 'x...x...x.....' + 'x.x.x.x.x.x.xX', e: SIL(1, 14) + '..........x...' },
    drums: {
      d: 'x...x...x.....', s: '........x.....', t: '......x.....x.', m: 'x.............',
      u: '..........x...' + SIL(1, 14) + '....x.........' + SIL(1, 14), y: HIT(8, 14), e: FILL(8, '..........x...', 14),
    },
  };

  // ---------------- Montanha Rochosa: picos, vento e o mosteiro (ré dórico), flauta de pã, koto, trompa com eco e monges ----------------
  S.mountain = {
    name: 'Montanha', bpm: 72, reverb: 0.45, gain: 0.9, ambVol: 3.76, drumVol: 3, echo: 0.35, echoBeats: 1.5, echoFb: 0.4, amb: 'vento',
    chords: 'Dm C Dm Am | Dm F C Dm | G Dm G Am | F C Gsus4 Dm',
    parts: [
      { inst: 'panflute', notes: 'a4 - - - d5 - - - | c5 - - - g4 - - - | f5 - - - a5 - g5 - | e5 - - - - - - - | '
        + 'd5 - - f5 a5 - - - | c6 - - - a5 - f5 - | g5 - - - e5 - c5 - | d5 - - - - - - - | '
        + 'd5 - - - b4 - - - | a4 - - - f5 - - - | g5 - - - d5 - - - | e5 - - - c5 - - - | '
        + 'f5 - - - a5 - - - | g5 - - - e5 - - - | d5 - - - c5 - - - | d5 - - - - - - -' },
      { inst: 'horn', notes: REST(8) + ' | g3 - - - - - - - | a3 - - - - - - - | b3 - - - - - - - | c4 - - - - - - - | a3 - - - - - - - | g3 - - - - - - - | g3 - - - - - - - | f3 - - - - - - -', vol: 0.69, pan: -0.3 },
      { inst: 'koto', arp: '1 2 3 4 . 3 2 .', oct: 4, vol: 0.68, pan: 0.3 },
      { inst: 'chant', pad: true, oct: 3, vol: 0.7 },
      { inst: 'bell', notes: 'd4 - - - - - - - | ' + REST(7), vol: 1.4, pan: 0.2 },
      { inst: 'drone', bass: 'R - - - - - - -', oct: 2, vol: 0.98 },
    ],
    drums: { r: 'g.......g.......', v: FILL(4, 'x...............') },
  };
  // luta: galope heroico (lá dórico), trompas em quartas que viram metais, cordas galopando, taikos e rajadas de vento
  const montLuta = 'e4 - a4 - c5 - e5 - | f#5 - - - d5 - a4 - | e5 - - - c5 - a4 - | d5 - - - b4 - g4 - | '
    + 'a4 - - c5 f5 - - - | g5 - - - d5 - b4 - | c5 - - - e5 - a5 - | g#5 - - - e5 - b4 - | '
    + 'a5 - - - c6 - - - | b5 - - - d6 - - - | c6 - - - a5 - e5 - | a5 - - - - - - - | '
    + 'f5 - - - a5 - c6 - | d6 - - - b5 - g5 - | g#5 - - - b5 - e6 - | e6 - - - - - . .';
  S['mountain/luta'] = {
    name: 'Montanha: luta', bpm: 164, reverb: 0.26, gain: 1.06, drumVol: 0.36, echo: 0.1, amb: 'vento', ambVol: 1.31,
    intro: 'Am | G', chords: 'Am D Am G | F G Am E | F G Am Am | F G E E',
    parts: [
      { inst: 'horn', notes: montLuta, on: '1-8', intro: 'a4 - - - e5 - - - | d5 - - - g5 - - -' },
      { inst: 'brass', notes: montLuta, on: '9-16', vol: 0.89 },
      { inst: 'horn', notes: montLuta, tr: -12, on: '9-16', vol: 0.48, pan: -0.25 },
      { inst: 'spicc', arp: '1 . 1 1 1 . 1 1 3 . 3 3 2 . 2 2', oct: 3, vol: 0.24, pan: 0.3 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.36, intro: true },
      { inst: 'choir', pad: true, oct: 4, vol: 0.46, on: '9-16' },
      { inst: 'lowstr', bass: 'R - R - R - 5 -', oct: 2, vol: 0.49, intro: 'R - - - - - - -' },
    ],
    introDrums: { d: 'x.......x.......x..x..x.x.x.x.xX', v: HIT(2), e: FILL(2, '........x.......') },
    drums: { d: 'x.....x.x.......', k: 'x.......x.......', s: '....g.......x...', T: '..............x.', v: FILL(4, 'x...............'), y: HIT(8), e: FILL(8, '........x.......') },
  };
  // chefe: o Colosso de Pedra, lento e esmagador (mi frígio), metais graves e monges, cordas martelando, taikos e pedra
  S['mountain/chefe'] = {
    name: 'Montanha: chefe', bpm: 92, reverb: 0.3, gain: 1.07, drumVol: 0.45, amb: 'vento', ambVol: 1.27,
    intro: 'Em | F', chords: 'Em F Em F | C D Em Em | Am F Em Em | Am F B B',
    parts: [
      { inst: 'lowbrass', notes: 'e3 - - - | f3 - - - | g3 - - b3 | a3 - - c4 | c4 - - - | d4 - f#4 - | e4 - - - | b3 - - - | '
        + 'a3 - c4 - | f4 - - - | e4 - g4 - | b4 - - - | c5 - a4 - | a4 - f4 - | d#4 - f#4 - | b3 - - -', intro: 'e2 - - - | f2 - - -' },
      { inst: 'chant', notes: 'e3 - - - | f3 - - - | g3 - - b3 | a3 - - c4 | c4 - - - | d4 - f#4 - | e4 - - - | b3 - - - | '
        + 'a3 - c4 - | f4 - - - | e4 - g4 - | b4 - - - | c5 - a4 - | a4 - f4 - | d#4 - f#4 - | b3 - - -', on: '9-16', vol: 0.46, pan: 0.2 },
      { inst: 'horn', notes: 'a4+e5 - - - | a4+c5 - - - | g4+b4 - - - | e4+b4 - - - | a4+c5 - - - | f4+a4 - - - | d#4+f#4 - - - | f#4+b4 - - -', on: '9-16', vol: 0.52, pan: -0.25 },
      { inst: 'spicc', arp: '1 . 1 1 . 1 1 . 1 . 1 1 . 1 1 .', oct: 2, vol: 0.31 },
      { inst: 'bassDist', bass: 'R - - - R - - -', oct: 2, vol: 0.45 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.46, on: '9-16' },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.43, intro: true },
    ],
    introDrums: { d: 'X...............X.......X.......', a: '........x...............x.......', e: FILL(2, '........x.......') },
    drums: {
      d: 'X.......x.....x.', s: '........X.......', k: 'x..x......x.....', m: 'x.......x.......', a: FILL(2, '..............x.'),
      t: FILL(8, '........x.x.x.x.'), T: FILL(8, '..........x...x.'), y: HIT(8), e: FILL(8, '........x.......'),
    },
  };

  // ---------------- Planície Tempestuosa: faroeste e tempestade chegando (mi menor), assobio, guitarra de faroeste, cascos ----------------
  const planicie = 'b4 - - - e5 - - - | e5 - - - c5 - a4 - | b4 - - - g4 - e4 - | f#4 - - - a4 - d#5 - | '
    + 'e5 - - - g5 - b5 - | a5 - - - e5 - c5 - | b4 - - - d#5 - f#5 - | e5 - - - - - - - | '
    + 'g5 - - - e5 - c5 - | f#5 - - - a5 - d6 - | d6 - - - b5 - g5 - | e5 - - - - - - - | '
    + 'c6 - - - a5 - e5 - | d5 - - - f#5 - a5 - | d#5 - - - f#5 - a5 - | b5 - - - - - - -';
  S.plains = {
    name: 'Planície', bpm: 88, reverb: 0.35, gain: 1.37, drumVol: 3, echo: 0.2, amb: 'vento', ambVol: 2.65,
    chords: 'Em Am Em B7 | Em Am B7 Em | C D G Em | Am D B7 B7',
    parts: [
      { inst: 'whistle', notes: planicie, on: '1-8,13-16' },
      { inst: 'twang', notes: planicie, tr: -12, on: '9-16', vol: 1.11, pan: -0.2 },
      { inst: 'guitar', arp: 'x . x x . x x .', oct: 3, legato: 2.5, vol: 0.42, pan: 0.3 },
      { inst: 'accordion', pad: true, oct: 4, vol: 0.34, on: '9-16', pan: -0.3 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.35, on: '9-16' },
      { inst: 'upright', bass: 'R - - - 5 - - -', oct: 2, vol: 0.69 },
    ],
    drums: { r: 'x..g..x.x..g..x.', q: FILL(8, 'g...............'), p: SIL(8) + 'g.x.g.x.g.x.g.x.'.repeat(8) },
  };
  // luta: galope na tempestade (lá menor), cordas no "ta-ta-tam", trompetes, chimbal galopando, trovões e faíscas
  const planLuta = 'e5 e5 e5 - e5 e5 a5 - | f5 f5 f5 - d5 d5 a5 - | g#5 g#5 g#5 - e5 e5 b5 - | a5 - - - e5 - c5 - | '
    + 'e5 e5 e5 - e5 e5 a5 - | f5 f5 f5 - a5 a5 d6 - | e6 - - - b5 - g#5 - | e5 - - - - - - - | '
    + 'f5 - - - a5 - c6 - | d6 - - - b5 - g5 - | e5 - g5 - c6 - e6 - | e6 - - - c6 - a5 - | '
    + 'c6 - - - a5 - f5 - | b5 - - - d6 - g5 - | g#5 - - - b5 - e6 - | e6 - - - - - . .';
  S['plains/luta'] = {
    name: 'Planície: luta', bpm: 168, reverb: 0.22, gain: 1.06, drumVol: 0.6, amb: 'chuva', ambVol: 0.33,
    intro: 'E | E', chords: 'Am Dm E Am | Am Dm E E | F G C Am | F G E E',
    parts: [
      { inst: 'brass', notes: planLuta, intro: 'b4 - - - e5 - - - | g#5 - - - b5 - - -' },
      { inst: 'horn', notes: planLuta, tr: -12, on: '9-16', vol: 0.48, pan: -0.25 },
      { inst: 'spicc', arp: '1 1 2 . 1 1 2 . 1 1 3 . 1 1 2 .', oct: 3, vol: 0.24, pan: 0.3 },
      { inst: 'lowstr', bass: 'R R R . 5 5 5 . R R R . 5 5 5 .', oct: 2, vol: 0.4, intro: 'R - - - - - - -' },
      { inst: 'strings', pad: true, oct: 4, vol: 0.36, intro: true },
      { inst: 'choir', pad: true, oct: 4, vol: 0.45, on: '9-16' },
    ],
    introDrums: { s: 'g.g.g.g.g.g.g.g.x.x.x.x.xxxxXXXX', q: HIT(2), e: FILL(2, '........x.......') },
    drums: {
      k: 'x.......x.......', s: '....x.......x.x.', h: 'x.xxx.xxx.xxx.xx', m: 'x.......x.......', q: HIT(8), z: SIL(8) + '.......x.......x'.repeat(8),
      y: HIT(8), e: FILL(8, '........x.......'),
    },
  };
  // chefe: a Fúria dos Céus, tempestade elétrica (fá# menor), sintetizador solista e arpejos, orquestra, bateria de rock e trovões
  const furia = 'c#5 - f#5 - a5 - c#6 - | d6 - - - a5 - f#5 - | e5 - g#5 - b5 - e6 - | e#5 - - - g#5 - c#6 - | '
    + 'f#5 - - - a5 - c#6 - | f#6 - - - d6 - a5 - | d6 - - - b5 - f#5 - | e#5 - - - c#5 - - - | '
    + 'a5 - - - d6 - - - | b5 - - - e6 - - - | c#6 - - - a5 - f#5 - | f#6 - - - - - - - | '
    + 'f#5 - - - b5 - d6 - | a5 - - - d6 - f#6 - | g#5 - - - c#6 - e#6 - | c#6 - - - - - . .';
  S['plains/chefe'] = {
    name: 'Planície: chefe', bpm: 180, reverb: 0.22, drumVol: 0.48, echo: 0.1, amb: 'chuva', ambVol: 0.34,
    intro: 'C#7 | C#7', chords: 'F#m D E C# | F#m D Bm C# | D E F#m F#m | Bm D C# C#',
    parts: [
      { inst: 'lead', notes: furia, intro: '. | g#5 - - - e#5 - c#5 -' },
      { inst: 'brass', notes: furia, tr: -12, on: '9-16', vol: 0.52, pan: -0.2 },
      { inst: 'synth', arp: '1 4 2 4 3 4 2 4 1 4 2 4 3 4 2 4', oct: 4, vol: 0.32, pan: 0.3, intro: '1 2 3 4 1 2 3 4 1 2 3 4 1 2 3 4' },
      { inst: 'spicc', arp: '1 1 3 1 2 1 3 1', oct: 3, vol: 0.28, pan: -0.3 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.37 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.45, on: '9-16' },
      { inst: 'bassSaw', bass: 'R . R R . R R .', oct: 2, vol: 0.56 },
    ],
    introDrums: { z: '...x.......x.....x.x.x.x.xxxxxxx', q: HIT(2), e: FILL(2, '........x.......') },
    drums: {
      k: 'x..x..x.x..x....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', o: '..............x.', d: 'x...............', m: HIT(2), q: HIT(8), z: '...x.......x....',
      y: HIT(4), e: FILL(4, '........x.......'),
    },
  };

  // ---------------- Cratera Vulcânica: a forja e a lava (dó frígio maior), duduk, trompa, taikos lentos, bigorna e o fogo estalando ----------------
  S.volcano = {
    name: 'Vulcão', bpm: 80, reverb: 0.35, gain: 2.09, drumVol: 0.1, amb: 'fogo', ambVol: 1.32,
    chords: 'C Db C Db | Fm Db C C | Ab Db C Fm | Bbm Db C C',
    parts: [
      { inst: 'reed', notes: 'c4 - - - e4 - g4 - | f4 - - - - - ab4 - | g4 - - - e4 - c4 - | db4 - - - - - - - | '
        + 'c4 - - f4 ab4 - - - | ab4 - - - f4 - db4 - | e4 - - - g4 - - - | c4 - - - - - - - | '
        + 'c5 - - - eb5 - ab4 - | db5 - - - ab4 - f4 - | e4 - - - g4 - c5 - | c5 - - - ab4 - f4 - | '
        + 'f4 - - - db5 - bb4 - | ab4 - - - f4 - - - | g4 - - - e4 - - - | c4 - - - - - - -' },
      { inst: 'horn', notes: REST(8) + ' | c4 - - - - - - - | db4 - - - - - - - | c4 - - - - - - - | c4 - - - - - - - | bb3 - - - - - - - | ab3 - - - - - - - | g3 - - - - - - - | g3 - - - - - - -', vol: 0.37, pan: -0.25 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.28 },
      { inst: 'drone', bass: 'R - - - - - - -', oct: 2, vol: 0.49 },
    ],
    drums: { d: 'x.......x..x....', a: '....x...........' + '....x.....x.x...' },
  };
  // luta: tambores de guerra do inferno (dó frígio maior), duduk e depois metais, riff dos metais graves, bigorna no contratempo
  const vulcLuta = 'c5 - - db5 e5 - - - | f5 - - e5 db5 - - - | g5 - - f5 e5 - c5 - | ab5 - - - f5 - - - | '
    + 'f5 - - - db5 - bb4 - | ab4 - - bb4 db5 - f5 - | e5 - - - g5 - - - | c6 - - - - - - - | '
    + 'f5 - - - ab5 - c6 - | db6 - - - ab5 - f5 - | eb5 - - - ab5 - c6 - | b5 - - - d6 - g5 - | '
    + 'ab5 - - - f5 - c5 - | db5 - - - f5 - ab5 - | g5 - - - e5 - c5 - | c5 - - - - - . .';
  S['volcano/luta'] = {
    name: 'Vulcão: luta', bpm: 148, reverb: 0.24, gain: 1.89, drumVol: 0.13, amb: 'fogo', ambVol: 0.64,
    intro: 'C | Db', chords: 'C Db C Db | Bbm Db C C | Fm Db Ab G | Fm Db C C',
    parts: [
      { inst: 'reed', notes: vulcLuta, tr: -12, on: '1-8' },
      { inst: 'brass', notes: vulcLuta, on: '9-16', intro: 'c5 - - - - - - - | db5 - - - - - - -', vol: 0.54 },
      { inst: 'lowbrass', bass: 'R . R R 8 . R .', oct: 2, vol: 0.3 },
      { inst: 'spicc', arp: '1 1 . 1 1 . 1 . 1 1 . 1 1 . 2 .', oct: 3, vol: 0.16, pan: 0.3 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.22, intro: true },
      { inst: 'choir', pad: true, oct: 4, vol: 0.26, on: '9-16' },
    ],
    introDrums: { d: 'x...x...x...x...x.x.x.x.xxxxXXXX', a: '....x.......x.......x.......x...', e: FILL(2, '........x.......') },
    drums: { d: 'x..x..x.x..x..x.', T: '....x.......x...', t: '..x.....x.x.....', a: '..g...g...g...x.', m: 'x...............', y: HIT(8), e: FILL(8, '........x.......') },
  };
  // chefe: o Senhor das Brasas, apocalipse em dó menor, órgão, coro e metais, cordas sem descanso, taikos e tímpanos
  const brasas = 'c5 - - - - - ab4 - | db5 - - - - - f5 - | f5 - - - db5 - bb4 - | c5 - - - e5 - g5 - | '
    + 'ab5 - - - g5 f5 c5 - | f5 - - - ab5 - db5 - | gb5 - - - db5 - bb4 - | c5 - - - - - - - | '
    + 'db5 - - - f5 - ab5 - | g5 - - - eb5 - bb4 - | c5 - - - eb5 - g5 - | f5 - - - - - - - | '
    + 'ab5 - - - f5 - db5 - | bb5 - - - g5 - eb5 - | g5 - - - e5 - c5 - | c5 - - - - - . .';
  S['volcano/chefe'] = {
    name: 'Vulcão: chefe', bpm: 172, reverb: 0.3, gain: 1.05, drumVol: 0.24, amb: 'fogo', ambVol: 1.07,
    intro: 'Fm | C', chords: 'Fm Db Bbm C | Fm Db Gb C | Db Eb Cm Fm | Db Eb C C',
    parts: [
      { inst: 'brass', notes: brasas, intro: 'c5 - - - - - - - | e5 - - - g5 - - -' },
      { inst: 'choir', notes: brasas, on: '9-16', vol: 0.34, pan: -0.2 },
      { inst: 'organ', pad: true, oct: 3, vol: 0.35, intro: true },
      { inst: 'spicc', arp: '1 1 4 1 1 1 4 1 1 1 4 1 1 4 1 4', oct: 2, vol: 0.19, pan: 0.3 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.35, pan: 0.2 },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, vol: 0.46, intro: 'R - - - - - - -' },
    ],
    introDrums: { m: 'x...............g.g.g.g.x.x.x.xX', d: 'X...............x...x...x...x...', e: FILL(2, '........x.......') },
    drums: { k: 'x.x...x.x.x...x.', s: '....x.......x...', d: 'x...x...x...x...', m: 'x.......x.......', T: FILL(4, '........x.x.x.x.'), y: HIT(4), e: FILL(4, '........x.......') },
  };

  // ---------------- Ruínas Assombradas: valsa de fantasma (ré menor), caixinha de música, celesta, coro distante e o sino ----------------
  S.ruins = {
    name: 'Ruínas', bpm: 84, meter: 3, reverb: 0.45, gain: 1.86, drumVol: 1.41, echo: 0.3, echoBeats: 1, amb: 'vazio', ambVol: 2.82,
    chords: 'Dm Dm A7/C# A7/C# | Dm/C Dm/C Gm/Bb Gm/Bb | A A Dm Dm | Bb Gm A7 A7 | F C Dm A | Bb Gm A7 Dm',
    parts: [
      { inst: 'musicbox', notes: 'a5 - - g5 f5 - | d6 - - - a5 - | g5 - - - e5 - | c#5 - - - - - | f5 - - e5 d5 - | a5 - - - f5 - | g5 - - a5 bb5 - | d5 - - - - - | '
        + 'e5 - - - c#5 - | a4 - - - - - | f5 - - - a5 - | d6 - - - - - | f5 - - - d5 - | g5 - - - bb5 - | a5 - - - g5 - | e5 - - - c#5 - | '
        + 'c6 - - - a5 - | g5 - - - e5 - | f5 - - - d5 - | e5 - - - c#5 - | d5 - - - f5 - | bb5 - - - g5 - | c#6 - - - e5 - | d5 - - - - -' },
      { inst: 'celesta', arp: '. x x', oct: 4, vol: 0.38, pan: 0.3 },
      { inst: 'pizz', bass: 'R . .', oct: 2, vol: 0.76 },
      { inst: 'choirOo', pad: true, oct: 4, vol: 0.24, on: '9-24', pan: -0.2 },
      { inst: 'tremolo', pad: true, oct: 3, vol: 0.24, on: '17-24' },
      { inst: 'bell', notes: 'a3 - - | ' + REST(7), vol: 0.75, pan: -0.3 },
    ],
    drums: { v: FILL(8, 'x...........', 12) },
  };
  // luta: horror barroco (ré menor), o órgão da tocata, cravo em semicolcheias sem parar, tímpanos e coro
  const ruinasLuta = 'd5 - - f5 a5 - - - | e5 - - - c#5 - - - | f5 - - a5 d6 - - - | c#6 - - - a5 - - - | '
    + 'd6 - - c6 a5 - f5 - | g5 - - - bb5 - d6 - | c#6 - - - e5 - g5 - | f5 - - - d5 - - - | '
    + 'a5 - - - c6 - - - | g5 - - - e5 - - - | f5 - - - a5 - d6 - | c#6 - - - e6 - - - | '
    + 'd6 - - - f6 - - - | bb5 - - - g5 - d5 - | g#5 - - - b5 - d6 - | c#6 - - - - - . .';
  S['ruins/luta'] = {
    name: 'Ruínas: luta', bpm: 152, reverb: 0.32, gain: 1.13, drumVol: 0.38,
    intro: 'A7 | Dm', chords: 'Dm A7 Dm A7 | Dm Gm A7 Dm | F C Dm A | Bb Gm E7 A7',
    parts: [
      { inst: 'organ', notes: ruinasLuta, intro: 'a5 g5 a5 - - - - - - - g5 f5 e5 d5 c#5 - | d5 - - - - - - - . . . . . . . .' },
      { inst: 'choir', notes: ruinasLuta, on: '9-16', vol: 0.3, pan: -0.2 },
      { inst: 'harpsi', arp: '1 2 3 2 4 2 3 2 1 2 3 2 4 3 2 3', oct: 4, vol: 0.27, pan: 0.3 },
      { inst: 'strings', pad: true, oct: 3, vol: 0.37, intro: true },
      { inst: 'lowstr', bass: 'R - R - 5 - R -', oct: 2, vol: 0.5, intro: 'R - - - - - - -' },
    ],
    introDrums: { m: 'x...............x...............', y: SIL(1) + HIT(1) },
    drums: { m: 'x.......x.......', t: 'x..x..x.........', s: '....g.......x...', k: 'x.........x.....', y: HIT(8), e: FILL(8, '........x.......') },
  };
  // chefe: o Rei Espectral, o Dies Irae (canto gregoriano) em coral, um acorde por nota, órgão, sinos e tímpanos
  const diesIrae = 'f5 e5 f5 d5 | e5 c5 d5 - | f5 f5 g5 f5 | e5 d5 c5 d5 | a5 a5 bb5 a5 | g5 f5 e5 d5 | c5 d5 e5 f5 | e5 - d5 - | '
    + 'd5 - - - a5 - - - | bb5 - - - f5 - - - | g5 - - - d6 - - - | c#6 - - - a5 - - - | f5 - - - a5 - d6 - | d6 - - - bb5 - f5 - | e5 - - - a5 - c#6 - | e6 - - - - - . .';
  S['ruins/chefe'] = {
    name: 'Ruínas: chefe', bpm: 132, reverb: 0.4, gain: 0.71, drumVol: 1.11, amb: 'vazio', ambVol: 2.89,
    intro: 'Dm | Dm',
    chords: 'Dm,C,Dm,Bb C,Am,Dm,Dm F,Dm,C,Dm C,Bb,Am,Dm | Dm,F,Gm,Dm C,Dm,A,Dm Am,Bb,C,Dm A,Dm | Dm Bb Gm A | Dm Bb A A',
    parts: [
      { inst: 'choir', notes: diesIrae },
      { inst: 'brass', notes: diesIrae, on: '9-16', vol: 0.75, pan: 0.2 },
      { inst: 'organ', pad: true, oct: 3, voices: 4, vol: 0.43, intro: true },
      { inst: 'tremolo', pad: true, oct: 4, vol: 0.53, on: '9-16', pan: -0.25 },
      { inst: 'lowbrass', bass: 'R - R - R - R -', oct: 2, vol: 0.7 },
      { inst: 'bell', notes: 'd4 - - - | ' + REST(7), intro: 'd4 - - - | a3 - - -', vol: 1.41, pan: -0.3 },
    ],
    introDrums: { m: 'x...............x...............' },
    drums: { m: 'x...............'.repeat(7) + 'x.......g.g.x.xX', d: SIL(8) + 'x.......x.......'.repeat(8), y: HIT(8), e: FILL(8, '........x.......') },
  };

  // ---------------- Santuário Celeste: sagrado e aberto (fá lídio), flauta, harpa, coro e sininhos ----------------
  S.sanctuary = {
    name: 'Santuário', bpm: 64, reverb: 0.5, gain: 1.07, ambVol: 2.92, drumVol: 1.84, echo: 0.25, echoBeats: 1, amb: 'ceu',
    chords: 'F G/F Am G | F G/F C C | Dm Am Bb F | Gm7 C F G/F',
    parts: [
      { inst: 'flute', notes: 'c5 - - - f5 - - - | b4 - - - d5 - g5 - | e5 - - - c5 - a4 - | d5 - - - - - - - | '
        + 'a4 - - c5 f5 - - - | g5 - - - d5 - b4 - | c5 - - - e5 - g5 - | g5 - - - - - - - | '
        + 'f5 - - - a5 - d6 - | c6 - - - a5 - e5 - | d5 - - - f5 - bb5 - | a5 - - - - - - - | '
        + 'bb5 - - - g5 - d5 - | e5 - - - g5 - c6 - | a5 - - - f5 - c5 - | b4 - - - d5 - - -' },
      { inst: 'celesta', notes: REST(8) + ' | f6 - - - a6 - d7 - | c7 - - - a6 - e6 - | d6 - - - f6 - bb6 - | a6 - - - - - - - | bb6 - - - g6 - d6 - | e6 - - - g6 - c7 - | a6 - - - f6 - c6 - | b5 - - - d6 - - -', vol: 0.99, pan: 0.3 },
      { inst: 'harp', arp: '1 2 3 4 5 4 3 2', oct: 3, vol: 0.53, pan: -0.25 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.49 },
      { inst: 'organ', pad: true, oct: 3, vol: 0.41, on: '9-16' },
      { inst: 'bass', bass: 'R - - - - - - -', oct: 2, vol: 0.57 },
    ],
    drums: { l: FILL(2, '........x.......') },
  };
  // luta: guerra santa, nobre e luminosa (mi bemol maior), trompetes, coro, cordas em semicolcheias, tímpanos e glockenspiel
  const santLuta = 'bb4 - - eb5 - - g5 - | f5 - - - d5 - bb4 - | c5 - - eb5 - - g5 - | ab5 - - - eb5 - c5 - | '
    + 'g5 - - bb5 - - eb6 - | c6 - - - ab5 - eb5 - | d6 - - - bb5 - f5 - | f5 - - - - - - - | '
    + 'g5 - - - c6 - - - | eb6 - - - c6 - - - | bb5 - - - g5 - eb5 - | f5 - - - d5 - bb4 - | '
    + 'c5 - eb5 - g5 - c6 - | eb6 - - - ab5 - c6 - | c6 - - - a5 - f5 - | d6 - - - - - . .';
  S['sanctuary/luta'] = {
    name: 'Santuário: luta', bpm: 150, reverb: 0.3, gain: 1.07, drumVol: 0.5, amb: 'ceu', ambVol: 1.33,
    intro: 'Bb | Bb', chords: 'Eb Bb/D Cm Ab | Eb/G Ab Bb Bb | Cm Ab Eb Bb | Cm Ab F Bb',
    parts: [
      { inst: 'brass', notes: santLuta, intro: 'bb4 . bb4 bb4 d5 - f5 - | bb5 - - - - - - -' },
      { inst: 'choir', notes: santLuta, on: '9-16', vol: 0.31, pan: -0.2 },
      { inst: 'spicc', arp: '1 2 3 2 1 2 3 2 1 2 3 2 4 3 2 1', oct: 4, vol: 0.24, pan: 0.3 },
      { inst: 'horn', pad: true, oct: 3, vol: 0.35, intro: true },
      { inst: 'lowstr', bass: 'R - R - R - R -', oct: 2, vol: 0.48, intro: 'R - - - - - - -' },
    ],
    introDrums: { m: 'x...............g.g.g.g.x.x.x.xX', s: SIL(1) + 'x.x.x.x.xxxxXXXX', e: FILL(2, '........x.......') },
    drums: { m: 'x.......x.......', s: '....x.......x...', k: 'x.......x.......', l: SIL(8) + '....x.......x...'.repeat(8), T: FILL(8, '............x.x.'), y: HIT(4), e: FILL(4, '........x.......') },
  };
  // chefe: a Guardiã da Alvorada, hino grandioso (mi maior), coro e órgão, metais, cordas tocando por baixo, a aurora subindo
  const alvorada = 'b4 - - - e5 - - - | e5 - - - g#5 - - - | a5 - - - c#6 - - - | b5 - - - - - - - | '
    + 'e6 - - - b5 - - - | b5 - - - d#6 - - - | c#6 - - - a5 - - - | b5 - - - - - - - | '
    + 'c#6 - - - g#5 - e5 - | e5 - - - a5 - c#6 - | b5 - - - g#5 - e5 - | d#5 - - - f#5 - b5 - | '
    + 'c#6 - - - a5 - - - | b5 - - - d#6 - - - | e6 - - - - - - - | e6 - - - - - . .';
  S['sanctuary/chefe'] = {
    name: 'Santuário: chefe', bpm: 120, reverb: 0.4, gain: 0.66, drumVol: 0.85, amb: 'ceu', ambVol: 1.78,
    intro: 'C#m | B', chords: 'E C#m A B | E G#m A B | C#m A E B | A B E E',
    parts: [
      { inst: 'choir', notes: alvorada, intro: 'g#4 - - - - - - - | f#4 - - - d#5 - - -' },
      { inst: 'brass', notes: alvorada, on: '9-16', vol: 0.77, pan: 0.2 },
      { inst: 'organ', pad: true, oct: 3, vol: 0.53, intro: true },
      { inst: 'spicc', arp: '1 2 3 4 1 2 3 4', oct: 3, vol: 0.5, pan: 0.3 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.53, pan: -0.2 },
      { inst: 'lowstr', bass: 'R - - - R - - -', oct: 2, vol: 0.8, intro: 'R - - - - - - -' },
      { inst: 'lowbrass', bass: 'R - - - - - - -', oct: 2, vol: 0.91, on: '9-16' },
    ],
    introDrums: { m: 'x...............g.g.g.g.x.x.x.xX', e: FILL(2, '........x.......') },
    drums: { m: 'x.......x.......', d: 'x.......x.......', l: SIL(8) + '..x...x...x...x.'.repeat(8), s: FILL(16, 'g.g.g.g.x.x.xxXX'), y: HIT(4), e: FILL(4, '........x.......') },
  };

  // ---------------- Colina Nevada: valsa de cristal (si menor), flauta e celesta, cordas, sininhos de gelo e a neve ventando ----------------
  const neve = 'f#5 - - | b5 - a5 | g5 - - | d5 - b4 | a5 - - | f#5 - d5 | e5 - - | c#5 - - | '
    + 'd5 - f#5 | b5 - - | g5 - e5 | b5 - - | d6 - b5 | a#5 - c#6 | b5 - - | f#5 - - | '
    + 'g5 - b5 | a5 - f#5 | e5 - g5 | f#5 - d5 | b5 - d6 | e6 - b5 | c#6 - a#5 | f#5 - -';
  S.snow = {
    name: 'Colina Nevada', bpm: 96, meter: 3, reverb: 0.42, gain: 1.38, drumVol: 1.76, echo: 0.15, amb: 'nevasca', ambVol: 1.49,
    chords: 'Bm Bm G G | D D A A | Bm Bm Em Em | G F# Bm Bm | G D Em Bm | G Em F# F#',
    parts: [
      { inst: 'flute', notes: neve, on: '1-8,17-24' },
      { inst: 'celesta', notes: neve, on: '9-16', vol: 1.46 },
      { inst: 'celesta', arp: '. x x', oct: 4, vol: 0.51, pan: 0.3, on: '1-8,17-24' },
      { inst: 'pizz', bass: 'R . .', oct: 2, vol: 1.24 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.37, on: '9-24', pan: -0.2 },
    ],
    drums: { l: '........x...' + SIL(1, 12) + '..x.........' + '.....x......', j: SIL(8, 12) + '....g...g...'.repeat(16) },
  };
  // luta: batalha de inverno (dó# menor), rabeca e depois cordas, celesta em escalas geladas, guizos de trenó e vento
  const neveLuta = 'c#5 - e5 - g#5 - c#6 - | c#6 - - - a5 - e5 - | b5 - - - g#5 - e5 - | f#5 - - - d#5 - b4 - | '
    + 'e5 - - - g#5 - c#6 - | e6 - - - c#6 - a5 - | f#5 - - - a5 - c#6 - | b#5 - - - g#5 - d#5 - | '
    + 'a5 - - - c#6 - e6 - | d#6 - - - b5 - f#5 - | e6 - - - c#6 - g#5 - | g#5 - - - b5 - d#6 - | '
    + 'c#6 - - - e6 - a5 - | b5 - - - d#6 - f#6 - | g#5 - - - b#5 - d#6 - | g#5 - - - - - . .';
  S['snow/luta'] = {
    name: 'Colina Nevada: luta', bpm: 170, reverb: 0.3, gain: 1.1, drumVol: 0.43, amb: 'nevasca', ambVol: 0.68,
    intro: 'G# | G#', chords: 'C#m A E B | C#m A F#m G# | A B C#m G#m | A B G# G#',
    parts: [
      { inst: 'fiddle', notes: neveLuta, on: '1-8', intro: 'g#4 - b#4 - d#5 - g#5 - | b#5 - - - g#5 - d#5 -' },
      { inst: 'strings', notes: neveLuta, on: '9-16', vol: 0.84 },
      { inst: 'horn', notes: neveLuta, tr: -12, on: '9-16', vol: 0.46, pan: -0.25 },
      { inst: 'celesta', arp: '1 2 3 4 5 6 5 4 3 2 1 2 3 4 5 6', oct: 5, vol: 0.18, pan: 0.3 },
      { inst: 'spicc', arp: '1 1 2 1 3 1 2 1', oct: 3, vol: 0.25, pan: -0.2 },
      { inst: 'lowstr', bass: 'R - R - R - R -', oct: 2, vol: 0.43, intro: 'R - - - - - - -' },
    ],
    introDrums: { m: 'x...............g.g.g.g.x.x.x.xX', j: 'x.x.x.x.x.x.x.x.'.repeat(2), v: HIT(2), e: FILL(2, '........x.......') },
    drums: {
      k: 'x.......x.......', s: '....x.......x...', j: '..x...x...x...x.', m: 'x.......x.......', v: FILL(4, 'x...............'),
      l: '..........x.....' + SIL(2) + '.....x..........', y: HIT(8), e: FILL(8, '........x.......'),
    },
  };
  // chefe: o Tigre da Nevasca, caçada em 5/4 (fá menor), o ostinato martelado das cordas, trompas, tímpanos e a nevasca
  S['snow/chefe'] = {
    name: 'Colina Nevada: chefe', bpm: 160, meter: 5, reverb: 0.32, drumVol: 0.41, amb: 'nevasca', ambVol: 0.74,
    intro: 'C | C', chords: 'Fm Fm Db Db | Fm Fm C C | Bbm Bbm Db Eb | Fm Db C C',
    parts: [
      { inst: 'horn', notes: 'f4 - - - - | ab4 - - c5 - | db5 - - - - | f5 - - ab4 - | c5 - - - - | f5 - - eb5 - | e5 - - - - | g5 - - c5 - | '
        + 'bb4 - - db5 - | f5 - - - - | ab5 - - f5 - | g5 - - bb5 - | c6 - - ab5 - | f5 - - ab5 - | g5 - - e5 - | c5 - - - -', intro: '. | c4 - - e4 -' },
      { inst: 'brass', notes: REST(8) + ' | bb4 - - db5 - | f5 - - - - | ab5 - - f5 - | g5 - - bb5 - | c6 - - ab5 - | f5 - - ab5 - | g5 - - e5 - | c5 - - - -', vol: 0.59, pan: 0.2 },
      { inst: 'spicc', arp: '1 1 1 . 4 . 1 . 3 .', oct: 3, vol: 0.4, pan: 0.3, intro: '1 1 1 . 4 . 1 . 3 .' },
      { inst: 'lowstr', bass: 'R . R . R . R R 5 .', oct: 2, vol: 0.49, intro: 'R . R . R . R R 5 .' },
      { inst: 'strings', pad: true, oct: 4, vol: 0.38, pan: -0.2 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.45, on: '9-16' },
    ],
    introDrums: { m: 'x...................x...x...x...g.g.x.xX', e: SIL(1, 20) + '............x.......' },
    drums: { m: 'x...........x.......', d: 'x...x...x...........', s: '............x.......', v: FILL(4, 'x...................', 20), y: HIT(8, 20), e: FILL(8, '............x.......', 20) },
  };

  // ---------------- Laboratório Destruído: máquinas quebradas (lá menor), caixinha de música, sintetizador falhando e zumbido ----------------
  S.lab = {
    name: 'Laboratório Destruído', bpm: 92, reverb: 0.35, gain: 1.96, ambVol: 0.9, drumVol: 0.15, echo: 0.3, amb: 'maquinas',
    chords: 'Am Fmaj7 Dm7 E7 | Am Fmaj7 Bm7b5 E7 | Am C F E | Dm F E7 E7',
    parts: [
      { inst: 'musicbox', notes: 'e5 - - - a5 - - - | c6 - - - e5 - - - | f5 - - - a5 - - - | g#5 - - - d5 - - - | '
        + 'c5 - - - e5 - - - | a5 - - - e6 - - - | f5 - - - d5 - - - | e5 - - - - - - - | ' + REST(8), pan: 0.2 },
      { inst: 'vibes', notes: REST(8) + ' | a4 - - - c5 - - - | g4 - - - e4 - - - | a4 - - - f4 - - - | g#4 - - - b4 - - - | d5 - - - a4 - - - | c5 - - - a4 - - - | d5 - - - b4 - - - | g#4 - - - - - - -', vol: 0.5, pan: -0.2 },
      { inst: 'synth', arp: '1 . 3 . 2 . 4 . 1 . 3 . 2 4 3 .', oct: 3, vol: 0.31, pan: 0.3 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.27 },
      { inst: 'glass', pad: true, oct: 4, vol: 0.26, on: '9-16' },
      { inst: 'sub', bass: 'R - - - R - - -', oct: 2, vol: 0.3 },
    ],
    drums: { r: '..g...g...g...g.', z: '......x.........' + SIL(1) + '...........x....' + SIL(1), k: 'x.........x.....', h: 'g.g.g.g.g.g.g.g.' },
  };
  // luta: industrial (lá menor), sintetizador ácido em semicolcheias, solo de sintetizador, metais, bigorna, palmas e faíscas
  const labLuta = 'a4 . a4 . c5 . e5 . | a5 - - - g5 - e5 - | f5 . f5 . a5 . c6 . | b5 - - - g5 - d5 - | '
    + 'e5 . e5 . a5 . c6 . | e6 - - - c6 - a5 - | c6 - - - a5 - f5 - | g#5 - - - e5 - b4 - | '
    + 'd5 . f5 . a5 . d6 . | f6 - - - d6 - a5 - | e6 - - - c6 - a5 - | a5 - - - - - - - | '
    + 'f5 - - - a5 - c6 - | d6 - - - b5 - g5 - | g#5 - - - b5 - e6 - | e6 - - - - - . .';
  S['lab/luta'] = {
    name: 'Laboratório: luta', bpm: 140, reverb: 0.22, gain: 1.13, drumVol: 0.61, echo: 0.12, amb: 'maquinas', ambVol: 0.7,
    intro: 'E', chords: 'Am Am F G | Am Am F E | Dm Dm Am Am | F G E E',
    parts: [
      { inst: 'lead', notes: labLuta, intro: '. . . . e5 - g#5 -' },
      { inst: 'brass', notes: labLuta, tr: -12, on: '9-16', vol: 0.51, pan: -0.2 },
      { inst: 'synth', arp: '1 1 4 1 2 1 4 1 1 1 4 1 3 2 4 1', oct: 2, vol: 0.35, intro: '1 1 4 1 2 1 4 1 1 1 4 1 3 2 4 1' },
      { inst: 'spicc', arp: '1 1 2 1 3 1 2 1', oct: 3, vol: 0.31, on: '9-16', pan: 0.3 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.47, on: '9-16' },
      { inst: 'sub', bass: 'R - - - - - - -', oct: 2, vol: 0.56 },
    ],
    introDrums: { z: 'x.x.x.x.xxxxxxxx', e: '........x.......' },
    drums: { k: 'x.....x...x.....', s: '....x.......x...', c: '....x.......x...', h: 'x.x.x.x.x.x.x.xx', d: 'x.........x.....', a: '.......x.......g', z: '..x.......x.....', y: HIT(8), e: FILL(8, '........x.......') },
  };
  // chefe: a Quimera Ômega, drum and bass com orquestra e coro (lá menor com o trítono mi bemol)
  const quimera = 'b4 - - - f#5 - - - | g5 - - - d5 - b4 - | a4 - - - c5 - f5 - | a#4 - - - c#5 - f#5 - | '
    + 'd5 - - - b4 - f#4 - | b4 - - - d5 - g5 - | e5 - - - b4 - g4 - | f#4 - - - - - - - | '
    + 'd5 - - - b4 - g4 - | e5 - - - c#5 - a4 - | f#5 - - - d5 - b4 - | b4 - - - - - - - | '
    + 'g4 - - - b4 - d5 - | f5 - - - c5 - a4 - | a#4 - - - c#5 - f#5 - | f#5 - - - - - . .';
  S['lab/chefe'] = {
    name: 'Laboratório: chefe', bpm: 174, reverb: 0.24, gain: 1.06, drumVol: 1.15, echo: 0.1, amb: 'maquinas', ambVol: 0.75,
    intro: 'F | F#', chords: 'Bm G F F# | Bm G Em F# | G A Bm Bm | G F F# F#',
    parts: [
      { inst: 'lead', notes: quimera, intro: '. | f#4 - - - a#4 - c#5 -' },
      { inst: 'choir', notes: quimera, on: '9-16', vol: 0.44, pan: -0.2 },
      { inst: 'brass', notes: quimera, tr: -12, on: '9-16', vol: 0.49, pan: 0.2 },
      { inst: 'synth', arp: '1 2 3 4 3 2 1 2 1 2 3 4 3 2 4 3', oct: 4, vol: 0.32, pan: 0.3 },
      { inst: 'spicc', arp: '1 1 . 1 1 . 1 1 1 1 . 1 1 . 1 .', oct: 3, vol: 0.26, pan: -0.3 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.37 },
      { inst: 'bassDist', bass: 'R . . R . . R . R . . R . . R .', oct: 2, vol: 0.45 },
    ],
    introDrums: { z: 'x...x...x...x...x.x.x.x.xxxxxxxx', e: FILL(2, '........x.......') },
    drums: { k: 'x.........x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', z: '...x.......x....', m: HIT(8), y: HIT(4), e: FILL(4, '........x.......') },
  };

  // ---------------- Núcleo da Terra: o coração do mundo batendo (fá# frígio), trompa grave, monges, zumbido, gotas na caverna ----------------
  S.core = {
    name: 'Núcleo da Terra', bpm: 60, reverb: 0.5, drumVol: 0.47, echo: 0.25, echoBeats: 1, amb: 'caverna', ambVol: 2.51,
    chords: 'F#m G F#m G | Em F#m D C#m | Bm F#m G G | Em D C# C#',
    parts: [
      { inst: 'horn', notes: 'f#3 - - - - - - - | g3 - - - b3 - - - | a3 - - - c#4 - - - | d4 - - - - - - - | '
        + 'e4 - - - g4 - - - | f#4 - - - a4 - - - | f#4 - - - d4 - - - | c#4 - - - - - - - | '
        + 'd4 - - - f#4 - - - | c#4 - - - f#4 - - - | g4 - - - b4 - - - | d5 - - - - - - - | '
        + 'b4 - - - g4 - - - | a4 - - - f#4 - - - | g#4 - - - e#4 - - - | c#4 - - - - - - -' },
      { inst: 'chant', pad: true, oct: 3, vol: 0.62 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.48 },
      { inst: 'drone', bass: 'R - - - - - - -', oct: 2, vol: 0.85 },
    ],
    drums: { k: 'x..g....x..g....', w: '..........x.....' + SIL(1) + '.....x..........' + '............x...', d: HIT(4) },
  };
  // luta: o subterrâneo titânico (fá# menor), metais graves e monges, cordas graves martelando, taikos e o coração batendo
  S['core/luta'] = {
    name: 'Núcleo: luta', bpm: 128, reverb: 0.32, drumVol: 0.32, amb: 'caverna', ambVol: 1.06,
    intro: 'F#m | G', chords: 'F#m G F#m E | D E F#m F#m | Bm D E F#m | Bm G C# C#',
    parts: [
      { inst: 'lowbrass', notes: 'f#3 - - - c#4 - f#4 - | g4 - - - d4 - b3 - | a3 - - c#4 f#4 - - - | g#4 - - - e4 - b3 - | '
        + 'a3 - - - d4 - f#4 - | b4 - - - g#4 - e4 - | f#4 - - - a4 - c#5 - | f#4 - - - - - - - | '
        + 'd4 - - - f#4 - b4 - | a4 - - - f#4 - d4 - | e4 - - - g#4 - b4 - | c#5 - - - - - - - | '
        + 'b4 - - - d5 - f#5 - | d5 - - - b4 - g4 - | e#4 - - - g#4 - c#5 - | c#5 - - - - - . .', intro: 'f#2 - - - - - - - | g2 - - - - - - -' },
      { inst: 'brass', notes: REST(8) + ' | d5 - - - f#5 - b5 - | a5 - - - f#5 - d5 - | e5 - - - g#5 - b5 - | c#6 - - - - - - - | b5 - - - d6 - f#6 - | d6 - - - b5 - g5 - | e#5 - - - g#5 - c#6 - | c#6 - - - - - . .', vol: 0.57, pan: 0.2 },
      { inst: 'chant', pad: true, oct: 3, vol: 0.57, intro: true },
      { inst: 'choir', pad: true, oct: 4, vol: 0.43, on: '9-16' },
      { inst: 'spicc', arp: '1 1 1 1 1 1 4 1 1 1 1 1 1 1 4 1', oct: 2, vol: 0.21, pan: 0.3 },
      { inst: 'sub', bass: 'R - - - - - - -', oct: 2, vol: 0.52 },
    ],
    introDrums: { d: 'X.......X.......x..x....x..x.x.x', k: 'x..x............x..x............' },
    drums: { d: 'x.......x..x....', k: 'x..x......x.....', s: '........x.......', m: 'x...............', t: '......x.......x.', a: '....g.......g...', y: HIT(8), e: FILL(8, '........x.......') },
  };
  // chefe: a Tartaruga-Mundo, colossal e antiga (dó# menor), lenta como uma montanha que anda, coral de metais, coro e órgão
  const tartaruga = 'g#4 - - - | a4 - c#5 - | b4 - - - | d#5 - f#5 - | e5 - - - | c#5 - e5 - | f#5 - a5 - | g#5 - - - | '
    + 'a5 - - - | b5 - f#5 - | g#5 - e5 - | c#5 - - - | e5 - a5 - | f#5 - b5 - | b#5 - g#5 - | g#5 - - -';
  S['core/chefe'] = {
    name: 'Núcleo: chefe', bpm: 84, reverb: 0.4, gain: 0.94, drumVol: 0.55, amb: 'caverna', ambVol: 1.06,
    intro: 'C#m | A', chords: 'C#m A E B | C#m A F#m G# | A B C#m C#m | A B G# G#',
    parts: [
      { inst: 'brass', notes: tartaruga, intro: 'g#4 - - - | e4 - - -' },
      { inst: 'choir', notes: tartaruga, vol: 0.36, pan: -0.2 },
      { inst: 'organ', pad: true, oct: 3, vol: 0.34, intro: true },
      { inst: 'spicc', arp: '1 2 3 2 1 2 3 2 1 2 3 2 1 2 3 2', oct: 3, vol: 0.26, pan: 0.3 },
      { inst: 'lowstr', bass: 'R - - - - - - -', oct: 2, vol: 0.53 },
      { inst: 'lowbrass', bass: 'R - - - R - - -', oct: 2, vol: 0.56, intro: 'R - - - - - - -' },
    ],
    introDrums: { d: 'X...............X.......x...x...', m: 'x...............g.g.g.g.x.x.x.xX' },
    drums: { d: 'X.......x.......', m: 'x.......x...x...', s: '........x.......', y: HIT(4), e: FILL(4, '........x.......') },
  };

  // ---------------- O Paraíso: jardins acima das nuvens em 6/8 (mi lídio), flauta, harpa, coro, celesta e passarinhos ----------------
  const paraiso = 'b4 - - e5 - g#5 | a#5 - - f#5 - c#5 | b5 - - g#5 - e5 | c#6 - - - - - | g#5 - - e5 - c#5 | a5 - - c#6 - e6 | d#6 - - b5 - f#5 | b5 - - - - - | '
    + 'c#6 - - a5 - e5 | f#5 - - b5 - d#6 | d#6 - - b5 - g#5 | e5 - - - - - | e5 - - a5 - c#6 | d#6 - - f#6 - d#6 | e6 - - b5 - g#5 | e5 - - - - - | '
    + 'g#5 - - c#6 - e6 | d#6 - - b5 - g#5 | a5 - - c#6 - e6 | b5 - - - - - | a5 - - f#5 - c#5 | d#5 - - f#5 - b5 | g#5 - - e5 - b4 | a#4 - - - - -';
  S.paradise = {
    name: 'O Paraíso', bpm: 54, meter: 2, steps: 3, reverb: 0.5, gain: 1.07, ambVol: 2.85, drumVol: 2.3, echo: 0.25, echoBeats: 1 / 3, amb: 'ceu',
    chords: 'E F#/E E F#/E | C#m A B B | A B G#m C#m | A B E E | C#m G#m A E | F#m B E F#/E',
    parts: [
      { inst: 'flute', notes: paraiso, on: '1-8,17-24' },
      { inst: 'celesta', notes: paraiso, on: '9-16', vol: 1.25 },
      { inst: 'harp', arp: '1 2 3 4 5 6 5 4 3 2 3 4', oct: 3, vol: 0.32, pan: 0.3 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.49 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.37, on: '9-24', pan: -0.2 },
      { inst: 'upright', bass: 'R - - - - -', oct: 2, vol: 1.01 },
    ],
    drums: { P: SIL(1, 6) + '..x...' + SIL(2, 6) + '....x.' + SIL(1, 6) + 'x.....' + SIL(1, 6), l: FILL(4, '...x..', 6) },
  };
  // luta: heroica e celeste (lá maior), cordas cantando, trompas, coro, harpa subindo e descendo, tímpanos
  const paraisoLuta = 'e5 - - - a5 - c#6 - | b5 - - - g#5 - e5 - | f#5 - - - a5 - c#6 - | d6 - - - a5 - f#5 - | '
    + 'e5 - - - c#6 - - - | d6 - - - f#6 - - - | e6 - - - b5 - g#5 - | e5 - - - - - - - | '
    + 'f#5 - - - a5 - d6 - | e6 - - - b5 - g#5 - | g#5 - - - c#6 - e6 - | f#6 - - - - - - - | '
    + 'd6 - - - b5 - f#5 - | a5 - - - d6 - f#6 - | e6 - - - g#5 - b5 - | e6 - - - - - . .';
  S['paradise/luta'] = {
    name: 'O Paraíso: luta', bpm: 158, reverb: 0.32, gain: 1.05, drumVol: 0.45, amb: 'ceu', ambVol: 1.3,
    intro: 'E | E', chords: 'A E/G# F#m D | A/C# D E E | D E C#m F#m | Bm D E E',
    parts: [
      { inst: 'strings', notes: paraisoLuta, intro: '. | b4 - - - e5 - g#5 -' },
      { inst: 'horn', notes: paraisoLuta, tr: -12, on: '9-16', vol: 0.47, pan: -0.25 },
      { inst: 'harp', arp: '1 2 3 4 5 6 5 4 3 4 5 6 7 6 5 4', oct: 4, vol: 0.27, pan: 0.3, intro: '. | 1 2 3 4 5 6 7 8 9 . . . . . . .' },
      { inst: 'spicc', arp: '1 1 3 1 2 1 3 1', oct: 3, vol: 0.28, pan: -0.2 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.43, on: '9-16', intro: true },
      { inst: 'lowstr', bass: 'R - R - R - R -', oct: 2, vol: 0.45, intro: 'R - - - - - - -' },
    ],
    introDrums: { m: 'x...............g.g.g.g.x.x.x.xX', e: FILL(2, '........x.......') },
    drums: { m: 'x.......x.......', k: 'x.......x.......', s: '....x.......x...', l: SIL(8) + '..x...x...x...x.'.repeat(8), y: HIT(4), e: FILL(4, '........x.......') },
  };
  // chefe: a Baleia Celeste, majestosa em 12/8 lento (si bemol menor e ré bemol maior), o canto da baleia, cordas e coro
  S['paradise/chefe'] = {
    name: 'O Paraíso: chefe', bpm: 80, steps: 3, reverb: 0.45, gain: 1.05, drumVol: 0.95, echo: 0.2, echoBeats: 1, amb: 'ceu', ambVol: 1.26,
    intro: 'Bbm | Gb', chords: 'Bbm Gb Db Ab | Bbm Gb Eb F | Gb Ab Db Bbm | Gb Ab F F',
    parts: [
      { inst: 'strings', notes: 'f5 - - - | db6 - bb5 - | ab5 - - - | c6 - eb6 - | db6 - - - | bb5 - gb5 - | g5 - bb5 - | a5 - - - | '
        + 'bb5 - db6 - | c6 - eb6 - | f6 - - - | db6 - - - | gb5 - bb5 - | ab5 - c6 - | a5 - c6 - | f5 - - -' },
      { inst: 'choir', notes: REST(8) + ' | bb5 - db6 - | c6 - eb6 - | f6 - - - | db6 - - - | gb5 - bb5 - | ab5 - c6 - | a5 - c6 - | f5 - - -', vol: 0.33, pan: -0.2 },
      { inst: 'horn', notes: REST(8) + ' | bb4 - db5 - | c5 - eb5 - | f5 - - - | db5 - - - | gb4 - bb4 - | ab4 - c5 - | a4 - c5 - | f4 - - -', vol: 0.5, pan: 0.25 },
      { inst: 'whale', notes: REST(3) + ' | . . eb5 - | ' + REST(3) + ' | . . c5 - | ' + REST(3) + ' | . . f5 - | ' + REST(3) + ' | . . a4 -', intro: 'f4 - - - | db5 - - -', vol: 0.86, pan: 0.3 },
      { inst: 'harp', arp: '1 2 3 4 3 2 1 2 3 4 3 2', oct: 3, vol: 0.32, pan: -0.3 },
      { inst: 'choirOo', pad: true, oct: 4, vol: 0.32, intro: true },
      { inst: 'lowstr', bass: 'R - - - - - 5 - - - - -', oct: 2, vol: 0.53, intro: 'R - - - - - - - - - - -' },
    ],
    introDrums: { m: 'x...........g.g.g.x.x.xX', e: SIL(1, 12) + '......x.....' },
    drums: { m: 'x.....x.....', d: SIL(8, 12) + 'x...........'.repeat(8), y: HIT(4, 12), e: FILL(4, '......x.....', 12) },
  };

  // ---------------- O Vazio: ilhas soltas no nada (dó menor sem resolver), sinos com muito eco, vidro, coro distante ----------------
  S.void = {
    name: 'O Vazio', bpm: 56, reverb: 0.55, gain: 2.4, drumVol: 0.71, echo: 0.45, echoBeats: 1.5, echoFb: 0.45, amb: 'vazio', ambVol: 2.11,
    chords: 'Cm Abmaj7/C Cm Abmaj7/C | Fm Dbmaj7 Gsus4 G | Ebmaj7 Dbmaj7 Cm Bbsus2 | Abmaj7 Gsus4 Caug Cm',
    parts: [
      { inst: 'bell', notes: 'g5 - - - - - eb5 - | c6 - - - - - g5 - | eb6 - - - - - c6 - | g5 - - - - - - - | '
        + 'ab5 - - - - - f5 - | c6 - - - - - f5 - | d6 - - - - - c6 - | b5 - - - - - - - | '
        + 'bb5 - - - - - d6 - | c6 - - - - - ab5 - | g5 - - - - - eb5 - | c6 - - - - - f5 - | '
        + 'eb6 - - - - - g5 - | c6 - - - - - d6 - | e6 - - - - - g#5 - | c6 - - - - - - -' },
      { inst: 'glass', pad: true, oct: 4, voices: 4, vol: 0.21 },
      { inst: 'choirOo', pad: true, oct: 4, vol: 0.16, on: '9-16', pan: -0.2 },
      { inst: 'drone', bass: 'R - - - - - - -', oct: 2, vol: 0.42 },
    ],
    drums: { e: FILL(4, '........x.......') },
  };
  // luta: horror cósmico (dó menor), três contra quatro no sintetizador, cordas em tremolo, baixo sujo e faíscas
  const vazioLuta = 'g#4 - - - d#5 - - - | c#5 - - - e5 - - - | b4 - - - g#5 - - - | a5 - - - f#5 - - - | '
    + 'g#5 - - - b5 - - - | c#6 - - - a5 - - - | a#5 - - - g5 - - - | d#5 - - - - - - - | '
    + 'd#5 - - - b5 - - - | g#5 - - - e5 - - - | g#5 - - - f5 - - - | g5 - - - a#5 - - - | '
    + 'b5 - - - g#5 - - - | e5 - - - b5 - - - | c#6 - - - e5 - - - | d#5 - - - - - . .';
  S['void/luta'] = {
    name: 'O Vazio: luta', bpm: 162, reverb: 0.3, gain: 1.1, drumVol: 0.53, echo: 0.15, amb: 'vazio', ambVol: 1.8,
    intro: 'G#m | A', chords: 'G#m A G#m F#m | E A D# D# | G#m E Ddim D# | G#m E A D#',
    parts: [
      { inst: 'lead', notes: vazioLuta, intro: '. | c#5 - - - e5 - - -' },
      { inst: 'choirOo', notes: vazioLuta, on: '9-16', vol: 0.34, pan: -0.2 },
      { inst: 'synth', arp: '1 . . 3 . . 2 . . 4 . . 3 . . 2', oct: 4, vol: 0.54, pan: 0.3 },
      { inst: 'tremolo', pad: true, oct: 4, vol: 0.36, pan: -0.25, intro: true },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.44 },
      { inst: 'bassDist', bass: 'R . . R . . R . R . . R . . R .', oct: 2, vol: 0.44 },
    ],
    introDrums: { e: FILL(2, '........x.......'), z: '..x...x...x...x.x.x.x.x.xxxxxxxx' },
    drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', m: 'x.......x.......', z: '..x.............' + '........x.....x.', e: FILL(4, '........x.......'), y: HIT(8) },
  };
  // chefe: A Verdade, a luta final, tudo junto (dó menor que sobe meio tom para dó# menor no fim), o coro na frente, órgão, metais e cordas
  const verdade = 'c5 - - - g5 - - - | ab5 - - - eb5 - c5 - | f5 - - - ab5 - c6 - | b5 - - - d6 - - - | '
    + 'eb6 - - - c6 - g5 - | ab5 - - - c6 - eb6 - | f6 - - - db6 - ab5 - | g5 - - - - - - - | '
    + 'c6 - - - eb6 - - - | d6 - - - f6 - - - | d6 - - - bb5 - g5 - | c6 - - - - - - - | '
    + 'eb6 - - - c6 - ab5 - | f6 - - - d6 - bb5 - | b5 - - - d6 - b5 - | g5 - - - - - - - | '
    + 'c#5 - - - g#5 - - - | a5 - - - e5 - c#5 - | f#5 - - - a5 - c#6 - | b#5 - - - d#6 - - - | '
    + 'e6 - - - c#6 - g#5 - | a5 - - - c#6 - e6 - | f#6 - - - d6 - a5 - | g#5 - - - - - - -';
  S['void/chefe'] = {
    name: 'O Vazio: chefe', bpm: 168, reverb: 0.34, gain: 0.63, drumVol: 0.39, amb: 'vazio', ambVol: 2.98,
    intro: 'Cm | Db', chords: 'Cm Ab Fm G | Cm Ab Db G | Ab Bb Gm Cm | Ab Bb G G | C#m A F#m G# | C#m A D G#',
    parts: [
      { inst: 'choir', notes: verdade, intro: 'c5 - - - - - - - | db5 - - - f5 - ab5 -' },
      { inst: 'brass', notes: verdade, vol: 0.76, pan: 0.2 },
      { inst: 'organ', pad: true, oct: 3, vol: 0.52, intro: true },
      { inst: 'spicc', arp: '1 1 4 1 1 1 4 1 1 1 4 1 3 2 4 1', oct: 3, vol: 0.3, pan: 0.3 },
      { inst: 'synth', arp: '1 2 3 4 1 2 3 4 1 2 3 4 1 2 3 4', oct: 4, vol: 0.5, on: '17-24', pan: -0.3 },
      { inst: 'tremolo', pad: true, oct: 4, vol: 0.58, on: '9-16', pan: 0.25 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.54 },
      { inst: 'lowbrass', bass: 'R - R - R - R -', oct: 2, vol: 0.67, intro: 'R - - - - - - -' },
    ],
    introDrums: { m: 'x...............g.g.g.g.x.x.x.xX', d: 'X...............x...x...x.x.x.xx', e: FILL(2, '........x.......') },
    drums: {
      k: 'x.x...x.x.x...x.', s: '....x.......x...', d: 'x...x...x...x...', m: 'x.......x.......', h: '..x...x...x...x.',
      z: SIL(16) + '...x.......x....'.repeat(8), y: HIT(4), e: FILL(4, '........x.......'),
    },
  };

  // ---------------- Ilha dos Desafios: a fortaleza no mar (mi menor), trompa, harpa, cordas, tambores ao longe e as ondas ----------------
  const ilha = 'e4 - - - b4 - - - | c5 - - - g4 - e4 - | f#4 - - - a4 - d5 - | e5 - - - - - - - | '
    + 'g4 - - - b4 - e5 - | g5 - - - e5 - c5 - | a4 - - - d5 - f#5 - | f#5 - - - d#5 - b4 - | '
    + 'c5 - - - e5 - a5 - | g5 - - - e5 - c5 - | d5 - - - g5 - b5 - | a5 - - - f#5 - d5 - | '
    + 'e5 - - - a5 - c6 - | e6 - - - c6 - g5 - | f#5 - - - b5 - d#6 - | b5 - - - - - - -';
  S.desafios = {
    name: 'Ilha dos Desafios', bpm: 92, reverb: 0.4, gain: 1.15, ambVol: 1.24, drumVol: 0.22, echo: 0.15, amb: 'mar',
    chords: 'Em C D Em | Em C D B | Am C G D | Am C B B',
    parts: [
      { inst: 'horn', notes: ilha, on: '1-8' },
      { inst: 'strings', notes: ilha, on: '9-16', vol: 0.9 },
      { inst: 'horn', notes: ilha, tr: -12, on: '9-16', vol: 0.47, pan: -0.25 },
      { inst: 'harp', arp: '1 2 3 4 5 4 3 2', oct: 3, vol: 0.4, pan: 0.3 },
      { inst: 'strings', pad: true, oct: 3, vol: 0.35, pan: -0.2 },
      { inst: 'lowstr', bass: 'R - - - 5 - - -', oct: 2, vol: 0.48 },
    ],
    drums: { d: 'g.......g.....x.', n: '....g.......g...', m: HIT(4) },
  };
  // luta: gladiadores (ré menor), os campeões no nível 100, metais e coro, cordas em semicolcheias, taikos e caixa militar
  const ilhaLuta = 'd5 - - - a5 - - - | bb5 - - - f5 - d5 - | c6 - - - a5 - f5 - | e5 - - - g5 - c6 - | '
    + 'd6 - - - a5 - f5 - | f5 - - - bb5 - d6 - | e6 - - - c6 - g5 - | a5 - - - c#6 - e6 - | '
    + 'f6 - - - d6 - bb5 - | e6 - - - c6 - g5 - | a5 - - - d6 - f6 - | d6 - - - - - - - | '
    + 'bb5 - - - d6 - f6 - | e6 - - - c6 - g5 - | c#6 - - - e6 - a5 - | a5 - - - - - . .';
  S['desafios/luta'] = {
    name: 'Ilha dos Desafios: luta', bpm: 164, reverb: 0.3, drumVol: 0.21, amb: 'mar', ambVol: 0.54,
    intro: 'A | A', chords: 'Dm Bb F C | Dm Bb C A | Bb C Dm Dm | Bb C A A',
    parts: [
      { inst: 'brass', notes: ilhaLuta, intro: 'a4 . a4 a4 c#5 - e5 - | a5 - - - - - - -' },
      { inst: 'choir', notes: ilhaLuta, on: '9-16', vol: 0.29, pan: -0.2 },
      { inst: 'horn', pad: true, oct: 3, vol: 0.35, intro: true },
      { inst: 'spicc', arp: '1 1 2 1 1 1 3 1 1 1 2 1 4 3 2 1', oct: 3, vol: 0.2, pan: 0.3 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.36, pan: 0.2 },
      { inst: 'lowstr', bass: 'R - R - R - R -', oct: 2, vol: 0.47, intro: 'R - - - - - - -' },
    ],
    introDrums: { d: 'x...x...x...x...x.x.x.x.xxxxXXXX', s: SIL(1) + 'g.g.g.g.x.x.xxXX', e: FILL(2, '........x.......') },
    drums: { d: 'x..x..x.x..x..x.', s: '....x..x....x.x.', k: 'x.......x.......', m: 'x.......x.......', y: HIT(4), e: FILL(4, '........x.......') },
  };

  return S;
})();
