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
