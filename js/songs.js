'use strict';
// =============================================================
// As partituras das músicas (v0.37; o formato e o tocador estão em
// js/music.js). Chave: a área ("vila", a região/bioma do mapa ou a do
// campo "music" do mapa) para a música do mapa, "área/luta" para a luta
// normal e "área/chefe" para a luta contra chefe. "title" é a da tela
// inicial. Cada região tem a sua cara: tonalidade, instrumentos, andamento
// e bateria (a do mapa calma, a da luta tocada, a do chefe pesada).
// =============================================================

// ajudas para escrever: compassos de pausa e uma batida (prato, tímpano) a cada n compassos
const MUS_REST = (n) => Array(n).fill('.').join(' | ');
const MUS_HIT = (n) => 'x' + '.'.repeat(16 * n - 1);
const MUS_FILL = (n, fill) => '.'.repeat(16 * (n - 1)) + fill;

const MUSIC_SONGS = {
  // ---------------- tela inicial: o tema do Beast Arena (trompa, harpa e cordas, ré maior) ----------------
  title: {
    name: 'Beast Arena', bpm: 96, reverb: 0.3, gain: 0.76,
    chords: 'D Bm G A | D Bm G,A D',
    parts: [
      { inst: 'horn', notes: 'a4 - d5 - f#5 - e5 d5 | e5 - f#5 - d5 - b4 - | g4 - b4 - d5 - g5 - | f#5 - e5 - c#5 - a4 - | a4 - d5 - f#5 - a5 - | b5 - a5 - f#5 - d5 - | e5 - g5 - f#5 - e5 - | d5 - - - - - . .' },
      { inst: 'harp', arp: '1 2 3 4 5 4 3 2 1 2 3 4 5 4 3 2', oct: 4, vol: 0.45, pan: 0.3 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.8, pan: -0.2 },
      { inst: 'bass', bass: 'R - - - 5 - - -', vol: 0.8 },
    ],
    drums: { m: 'x.......x.......', y: MUS_HIT(8) },
  },

  // ---------------- Vila Alvorada: manhã de feira, ocarina e violão, em fá maior ----------------
  vila: {
    name: 'Vila Alvorada', bpm: 104, swing: 0.08, reverb: 0.22, gain: 0.6,
    chords: 'F C/E Dm Bb | F C Bb C | Bb C Am Dm | Gm C F F',
    parts: [
      { inst: 'ocarina', notes: 'c5 . a4 c5 f5 - e5 f5 | g5 - e5 c5 g4 - - . | a4 . d5 f5 a5 - g5 f5 | d5 - c5 bb4 c5 - - . | c5 . a4 c5 f5 - g5 a5 | bb5 - a5 g5 e5 - c5 . | d5 - f5 d5 c5 - bb4 a4 | g4 - - . c5 - - . | '
        + 'd5 . d5 f5 bb5 - a5 g5 | a5 - g5 f5 e5 - c5 . | c5 . e5 a5 c6 - b5 a5 | a5 - f5 d5 f5 - - . | bb4 . d5 g5 bb5 - a5 g5 | e5 - f5 g5 c5 - - . | a5 - g5 f5 c5 - f5 a5 | f5 - - - . . . .' },
      { inst: 'flute', vol: 0.55, pan: -0.3, notes: MUS_REST(8) + ' | f4 - - - - - - - | e4 - - - g4 - - - | e4 - - - - - - - | f4 - - - a4 - - - | d4 - - - bb4 - - - | g4 - - - e4 - - - | f4 - - - a4 - - - | c5 - - - - - - .' },
      { inst: 'guitar', arp: '1 3 2 3 4 3 2 3', oct: 4, vol: 0.5, pan: 0.3 },
      { inst: 'bass', bass: 'R - . 5 8 - 5 .' },
      { inst: 'warmpad', pad: true, oct: 4, vol: 0.45 },
    ],
    drums: { p: 'g.x.g.x.g.x.g.x.', r: '....x.......x...', k: 'x.......x.......' },
  },
  // duelos e Coliseu (a arena da vila): fanfarra de metais em ré menor
  'vila/luta': {
    name: 'Arena da Vila', bpm: 150, reverb: 0.18, gain: 1.48,
    chords: 'Dm Bb C Dm | Dm Bb Gm A | F C Bb C | Dm Bb A A',
    parts: [
      { inst: 'brass', notes: 'd5 . f5 a5 d6 - c6 a5 | bb5 . a5 f5 d5 - f5 - | g5 . e5 c5 g5 - a5 bb5 | a5 - - - f5 - d5 - | d5 . f5 a5 d6 - c6 a5 | bb5 . c6 d6 bb5 - g5 - | g5 . bb5 d6 bb5 - g5 - | a5 - - - c#6 - e6 - | '
        + 'f5 - a5 - c6 - a5 - | g5 - e5 - c5 - e5 - | f5 - d5 - bb4 - d5 f5 | e5 - - - g5 - - . | a5 - - f5 d5 - f5 a5 | bb5 - - g5 d5 - g5 bb5 | a5 - - e5 c#5 - e5 a5 | c#6 - - - e6 - - .' },
      { inst: 'chip2', arp: '1 2 3 2 1 2 3 2', oct: 4, vol: 0.55, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R 8 R 8 R 8 R 8' },
      { inst: 'strings', pad: true, oct: 4, vol: 0.6, pan: -0.3 },
    ],
    drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: MUS_HIT(8) },
  },

  // ---------------- Bosque Verdejante: aventura no mato, flauta e harpa, sol mixolídio ----------------
  forest: {
    name: 'Bosque Verdejante', bpm: 100, swing: 0.06, reverb: 0.22, gain: 0.94,
    chords: 'G F C G | G F C,D G | Em C D G | Em C Am,D G',
    parts: [
      { inst: 'flute', notes: 'd5 . b4 d5 g5 - a5 g5 | f5 - c5 a4 c5 - - . | e5 - g5 e5 c5 - d5 e5 | d5 - b4 g4 d5 - - . | d5 . b4 d5 g5 - b5 a5 | a5 - f5 c5 f5 - g5 a5 | g5 - e5 c5 a5 - f#5 d5 | g5 - - - . . d5 . | '
        + 'e5 - - b4 e5 - g5 - | g5 - e5 - c5 - e5 - | f#5 - a5 - d6 - a5 - | g5 - d5 - b4 - d5 - | e5 - g5 - b5 - a5 g5 | e5 - - c5 g5 - e5 - | a4 - c5 e5 f#5 - a5 f#5 | g5 - - - - - . .' },
      { inst: 'harp', arp: '1 2 3 2 4 3 2 3', oct: 4, vol: 0.5, pan: 0.25 },
      { inst: 'pick', bass: 'R - - 5 R - 5 -', vol: 0.85 },
      { inst: 'warmpad', pad: true, oct: 4, vol: 0.4 },
    ],
    drums: { k: 'x.......x.......', r: '....x.......x...', p: 'g.x.g.x.g.x.g.x.' },
  },
  'forest/luta': {
    name: 'Bosque: luta', bpm: 150, reverb: 0.15, gain: 0.9,
    chords: 'Em C D Em | Em C D B | C D Em B | C D Em,B Em',
    parts: [
      { inst: 'lead', notes: 'e5 . e5 g5 b5 . a5 g5 | e5 . e5 g5 c6 . b5 a5 | f#5 . f#5 a5 d6 . c6 a5 | b5 - - - g5 - e5 - | e5 . e5 g5 b5 . a5 g5 | c6 . b5 a5 g5 . a5 b5 | a5 . g5 f#5 d5 . e5 f#5 | f#5 - d#5 - b4 - - . | '
        + 'g5 - e5 - c5 - e5 g5 | a5 - f#5 - d5 - f#5 a5 | b5 - g5 - e5 - g5 b5 | d#6 - b5 - f#5 - d#5 - | c6 - b5 a5 g5 - a5 b5 | a5 - g5 f#5 e5 - f#5 g5 | g5 - f#5 e5 f#5 - d#5 b4 | e5 - - - . . . .' },
      { inst: 'pluck', arp: '1 2 3 2 1 2 3 2', oct: 4, vol: 0.5, pan: -0.3 },
      { inst: 'pick', bass: 'R R 8 R R 8 R 8' },
      { inst: 'strings', pad: true, oct: 4, vol: 0.4, pan: 0.3 },
    ],
    drums: { k: 'x.....x.x.....x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: MUS_HIT(8) },
  },
  'forest/chefe': {
    name: 'Bosque: chefe', bpm: 162, reverb: 0.2, gain: 1.3,
    chords: 'Dm Bb C A | Dm Bb Gm A | Bb C Dm Dm | Bb C A A',
    parts: [
      { inst: 'brass', notes: 'd5 - - a4 d5 - e5 f5 | f5 - - d5 bb4 - c5 d5 | e5 - - c5 g5 - f5 e5 | c#5 - e5 - a5 - - . | d5 - - a4 d5 - e5 f5 | g5 - f5 d5 bb5 - a5 g5 | g5 - - d5 bb4 - d5 g5 | a5 - e5 - c#5 - a4 - | '
        + 'bb4 - d5 f5 bb5 - a5 g5 | c5 - e5 g5 c6 - bb5 a5 | a5 - - f5 d5 - - . | d6 - c6 a5 f5 - e5 d5 | d5 - f5 bb5 d6 - c6 bb5 | c6 - g5 e5 c5 - d5 e5 | e5 - c#5 - a4 - c#5 e5 | a5 - - - g5 - e5 -' },
      { inst: 'strings', pad: true, oct: 4, vol: 0.7, pan: -0.3 },
      { inst: 'bassSaw', bass: 'R . R R R . R R R . R R R . R R' },
    ],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', m: MUS_HIT(2), t: MUS_FILL(8, '........x.x.x.x.'), T: MUS_FILL(8, '....x.x.........'), y: MUS_HIT(8) },
  },

  // ---------------- Rio Cristalino: água correndo, assobio e harpa em semicolcheias, ré maior ----------------
  river: {
    name: 'Rio Cristalino', bpm: 92, reverb: 0.3, gain: 0.77, echo: 0.22,
    chords: 'D A/C# Bm G | D A G A | Bm F#m G D | Em A D D',
    parts: [
      { inst: 'whistle', notes: 'a4 - d5 - f#5 - - e5 | e5 - - - c#5 - - . | d5 - f#5 - b5 - a5 - | g5 - - - d5 - - . | a4 - d5 - f#5 - a5 - | a5 - g5 - e5 - c#5 - | b4 - d5 - g5 - f#5 e5 | e5 - - - - - . . | '
        + 'f#5 - - d5 b4 - d5 - | c#5 - - a4 c#5 - f#5 - | g5 - - d5 b4 - d5 g5 | f#5 - - - a5 - - . | g5 - - e5 b4 - e5 g5 | a5 - - e5 c#5 - e5 a5 | f#5 - e5 - d5 - - a4 | d5 - - - - - . .' },
      { inst: 'harp', arp: '1 3 4 5 6 5 4 3 1 3 4 5 6 5 4 3', oct: 4, vol: 0.42, pan: 0.3 },
      { inst: 'bass', bass: 'R - - - 5 - - -', vol: 0.8 },
      { inst: 'warmpad', pad: true, oct: 4, vol: 0.35 },
    ],
    drums: { p: 'x...x...x...x...', k: 'x...............' },
  },
  'river/luta': {
    name: 'Rio: luta', bpm: 150, reverb: 0.18, gain: 0.85, echo: 0.1,
    chords: 'Bm G A F# | Bm G Em F# | G A Bm Bm | G A F# F#',
    parts: [
      { inst: 'chip2', notes: 'f#5 . f#5 b5 a5 . f#5 d5 | e5 . d5 b4 d5 - g5 - | e5 . e5 a5 g5 . e5 c#5 | c#5 - f#5 - a#5 - c#6 - | f#5 . f#5 b5 a5 . f#5 d5 | g5 . f#5 e5 d5 . e5 f#5 | g5 . f#5 e5 b4 . e5 g5 | f#5 - - - e5 - c#5 - | '
        + 'd5 - b4 - g5 - d5 - | e5 - c#5 - a5 - e5 - | f#5 - d5 - b5 - f#5 - | b5 - a5 - f#5 - d5 - | g5 - - b5 d6 - b5 g5 | a5 - - c#6 e6 - c#6 a5 | a#5 - - f#5 c#6 - a#5 f#5 | f#5 - - - . . . .' },
      { inst: 'harp', arp: '1 2 3 4 3 2 1 2 1 2 3 4 3 2 1 2', oct: 4, vol: 0.38, pan: -0.3 },
      { inst: 'pick', bass: 'R 8 R 8 R 8 R 8' },
    ],
    drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: MUS_HIT(8) },
  },
  'river/chefe': {
    name: 'Rio: chefe', bpm: 156, reverb: 0.25,
    chords: 'Gm Eb D Gm | Gm Eb Cm D | Eb F D Gm | Cm D Gm D',
    parts: [
      { inst: 'brass', notes: 'g5 - - d5 bb4 - d5 g5 | g5 - - eb5 bb4 - eb5 g5 | f#5 - - d5 a4 - d5 f#5 | g5 - - - - - . . | bb5 - a5 g5 d5 - g5 bb5 | c6 - bb5 g5 eb5 - g5 bb5 | c6 - - g5 eb5 - g5 c6 | d6 - c6 a5 f#5 - d5 - | '
        + 'eb5 - g5 - bb5 - g5 - | f5 - a5 - c6 - a5 - | f#5 - a5 - d6 - c6 a5 | bb5 - - - g5 - - . | g5 - eb5 - c5 - eb5 g5 | a5 - f#5 - d5 - f#5 a5 | bb5 - a5 g5 d5 - bb4 g4 | a4 - - - f#4 - d4 -' },
      { inst: 'harp', arp: '1 2 3 4 5 4 3 2 1 2 3 4 5 4 3 2', oct: 4, vol: 0.38, pan: -0.3 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.6, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R R 8 R R R 8 5' },
    ],
    drums: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', m: 'x.......x.......', y: MUS_HIT(8) },
  },

  // ---------------- Pântano Sombrio: lama e névoa, blues lento em lá menor, marimba pingando ----------------
  swamp: {
    name: 'Pântano Sombrio', bpm: 84, swing: 0.12, reverb: 0.3, gain: 1.15, echo: 0.2,
    chords: 'Am Am F E | Am Dm E E | F E Am Am | Dm F E E',
    parts: [
      { inst: 'flute', notes: 'a4 - - c5 e5 - d5 c5 | a4 - - - . . e4 g4 | a4 - c5 a4 f4 - - . | g#4 - - b4 e5 - d5 b4 | c5 - - e5 a5 - g5 e5 | f5 - - d5 a4 - c5 d5 | e5 - f5 e5 d5 - b4 g#4 | e4 - - - . . . . | '
        + 'a5 - - - f5 - c5 - | e5 - - g#4 b4 - d5 - | c5 - - a4 e4 - a4 c5 | e5 - c5 - a4 - - . | d5 - f5 - a5 - g5 f5 | c5 - - - a4 - f4 - | g#4 - - - b4 - d5 - | e4 - - - - - . .' },
      { inst: 'marimba', arp: '1 . . 3 . 2 . .', oct: 4, vol: 0.45, pan: 0.35 },
      { inst: 'bassSaw', bass: 'R - - . R - L5 -', vol: 0.8 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.8 },
    ],
    drums: { k: 'x.......x..x....', r: '....x.......x...', p: 'g.x.g.x.g.x.g.x.' },
  },
  'swamp/luta': {
    name: 'Pântano: luta', bpm: 144, reverb: 0.15, gain: 1.57,
    chords: 'Am Am G Am | F G Am Am | Dm Am E Am | F G E E',
    parts: [
      { inst: 'lead', notes: 'a4 . c5 a4 e5 . d5 c5 | a4 . c5 d5 e5 - g5 e5 | d5 . b4 g4 d5 . e5 d5 | c5 - a4 - e4 - - . | f5 . e5 c5 a4 . c5 f5 | g5 . f5 d5 b4 . d5 g5 | a5 . g5 e5 c5 . e5 a5 | a5 - - - g5 - e5 - | '
        + 'f5 . d5 a4 d5 . f5 a5 | e5 . c5 a4 c5 . e5 a5 | g#5 . e5 b4 e5 . g#5 b5 | a5 - - - . . e5 . | f5 - c5 - a4 - c5 - | g5 - f5 - d5 - b4 - | e5 - g#5 - b5 - d6 - | e6 - - - . . . .' },
      { inst: 'organ', arp: '. x . x . x . x', oct: 4, vol: 0.45, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R . R . . R . 8 R . . R 5 . 8 .' },
    ],
    drums: { k: 'x..x..x...x..x..', s: '....x.......x...', c: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
  },
  'swamp/chefe': {
    name: 'Pântano: chefe', bpm: 152, reverb: 0.25, gain: 1.27,
    chords: 'Dm Eb Dm Eb | Dm Eb C Dm | Bb A Dm Dm | Gm A Dm A',
    parts: [
      { inst: 'brass', notes: 'd5 - - - a4 - d5 f5 | g5 - f5 - eb5 - - . | d5 - - - a4 - d5 f5 | bb5 - g5 - eb5 - - . | f5 - d5 - a4 - d5 - | g5 - f5 - eb5 - bb4 - | e5 - g5 - c6 - bb5 - | a5 - - - - - . . | '
        + 'bb5 - - f5 d5 - f5 bb5 | a5 - - e5 c#5 - e5 a5 | d6 - - a5 f5 - a5 d6 | c6 - a5 - f5 - d5 - | d5 - g5 - bb5 - g5 - | c#5 - e5 - a5 - e5 - | f5 - a5 - d6 - a5 - | c#6 - - - a5 - e5 -' },
      { inst: 'organ', pad: true, oct: 3, vol: 0.7, pan: -0.2 },
      { inst: 'bassSaw', bass: 'R R . R b2 . R 8' },
    ],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', m: 'x.......x.......', t: MUS_FILL(8, '........x.x.x.x.'), y: MUS_HIT(8) },
  },

  // ---------------- Montanha: picos e vento, trompa e cordas, ré mixolídio (majestoso) ----------------
  mountain: {
    name: 'Montanha', bpm: 88, reverb: 0.35, gain: 0.78, echo: 0.15,
    chords: 'D C G D | Bm C D D | G A Bm G | Em A D D',
    parts: [
      { inst: 'horn', notes: 'a4 - - - d5 - e5 f#5 | g5 - - - e5 - c5 - | d5 - - - b4 - g4 - | a4 - - - - - . . | f#5 - - - d5 - b4 - | e5 - - - g5 - c6 - | a5 - - - f#5 - d5 - | a5 - - - - - . . | '
        + 'b5 - - - g5 - d5 - | c#6 - - - a5 - e5 - | d6 - - - b5 - f#5 - | g5 - - - - - d5 - | e5 - - - g5 - b5 - | a5 - - - e5 - c#5 - | d5 - - - f#5 - a5 - | d6 - - - - - . .' },
      { inst: 'harp', arp: '1 2 3 4 3 2 1 2', oct: 4, vol: 0.38, pan: 0.3 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.75, pan: -0.2 },
      { inst: 'bass', bass: 'R - - - - - 5 -', vol: 0.8 },
    ],
    drums: { m: 'x...............', k: '........x.......' },
  },
  'mountain/luta': {
    name: 'Montanha: luta', bpm: 152, reverb: 0.18, gain: 1.45,
    chords: 'Dm C Bb A | Dm C Bb A | F C Dm A | Bb C A A',
    parts: [
      { inst: 'brass', notes: 'd5 - a4 - d5 - f5 - | e5 - c5 - e5 - g5 - | f5 - d5 - f5 - bb5 - | a5 - - - e5 - c#5 - | d6 - c6 - a5 - f5 - | g5 - e5 - c5 - e5 - | f5 - d5 - bb4 - d5 - | c#5 - - - a4 - - . | '
        + 'a5 - - f5 c6 - a5 - | g5 - - e5 c6 - g5 - | f5 - - d5 a5 - f5 - | e5 - - c#5 a5 - e5 - | d5 - f5 - bb5 - d6 - | c6 - bb5 - g5 - e5 - | c#6 - a5 - e5 - c#5 - | a5 - - - - - . .' },
      { inst: 'strings', pad: true, oct: 4, vol: 0.6, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R . R R R . R R R . R R R . R R' },
    ],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', m: MUS_HIT(8), t: MUS_FILL(8, '........x.x.x.x.'), y: MUS_HIT(8) },
  },
  'mountain/chefe': {
    name: 'Montanha: chefe', bpm: 160, reverb: 0.22, gain: 1.06,
    chords: 'E5 C5 D5 E5 | E5 C5 D5 B5 | C5 D5 E5 E5 | A5 B5 E5 B5',
    parts: [
      { inst: 'brass', notes: 'e4 - - e4 g4 - a4 - | c5 - - b4 g4 - e4 - | d4 - - f#4 a4 - d5 - | e5 - - - b4 - g4 - | e4 - - e4 g4 - b4 - | c5 - - e5 g5 - e5 - | d5 - - f#5 a5 - f#5 - | b5 - - - f#5 - b4 - | '
        + 'g5 - - - e5 - c5 - | a5 - - - f#5 - d5 - | b5 - - - g5 - e5 - | e6 - - - - - . . | a5 - - c6 e6 - c6 a5 | b5 - - d#6 f#6 - d#6 b5 | e6 - b5 - g5 - e5 - | f#5 - - - b4 - - .' },
      { inst: 'organ', pad: true, oct: 3, vol: 0.6, pan: -0.2 },
      { inst: 'bassSaw', bass: 'R R R R R R R R' },
    ],
    drums: { k: 'x.x...x.x.x...x.', s: '....x.......x...', m: 'x.......x.......', t: MUS_FILL(4, '........x.x.x.x.'), y: MUS_HIT(4) },
  },

  // ---------------- Planície: vento e tempestade, violão e assobio, mi menor (faíscas no ar) ----------------
  plains: {
    name: 'Planície', bpm: 108, reverb: 0.22, echo: 0.12,
    chords: 'Em C G D | Em C D D | C D Em Em | C D G B',
    parts: [
      { inst: 'whistle', notes: 'b4 - e5 - g5 - - f#5 | e5 - - - c5 - - . | d5 - g5 - b5 - - a5 | a5 - - - f#5 - - . | e5 - g5 - b5 - - a5 | g5 - - e5 c5 - e5 g5 | f#5 - - - d5 - a4 - | a4 - - - - - . . | '
        + 'c5 - e5 - g5 - c6 - | b5 - - a5 f#5 - d5 - | e5 - - - g5 - b5 - | a5 - - g5 e5 - - . | e5 - g5 - c6 - g5 - | a5 - f#5 - d5 - e5 f#5 | g5 - - - d5 - b4 - | d#5 - - - f#5 - b4 -' },
      { inst: 'guitar', arp: 'x . . x . x x .', oct: 3, vol: 0.45, pan: 0.3 },
      { inst: 'pick', bass: 'R - - R 5 - - -', vol: 0.8 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.4, pan: -0.3 },
    ],
    drums: { k: 'x.......x.x.....', s: '....g.......g...', h: '..x...x...x...x.', z: MUS_FILL(4, '..............x.') },
  },
  'plains/luta': {
    name: 'Planície: luta', bpm: 158, reverb: 0.15, gain: 1.45,
    chords: 'Em D C B | Em D C B | Am Em C D | Am B Em Em',
    parts: [
      { inst: 'chip', notes: 'e5 g5 b5 g5 e5 g5 b5 e6 | d6 - a5 - f#5 - d5 - | c6 - g5 - e5 - c5 - | b5 - f#5 - d#5 - b4 - | e5 g5 b5 g5 e5 g5 b5 e6 | f#6 - d6 - a5 - f#5 - | g5 - e5 - c5 - e5 - | f#5 - - - d#5 - - . | '
        + 'a5 - c6 - e6 - c6 - | b5 - g5 - e5 - g5 - | e5 - g5 - c6 - g5 - | f#5 - a5 - d6 - a5 - | c6 - a5 - e5 - a5 - | d#6 - b5 - f#5 - d#5 - | e5 - g5 - b5 - e6 - | e6 - - - . . . .' },
      { inst: 'synth', arp: '1 2 3 4 1 2 3 4 1 2 3 4 1 2 3 4', oct: 3, vol: 0.5, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R 8 R 8 R 8 R 8' },
    ],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', z: '......x.......x.', y: MUS_HIT(8) },
  },
  'plains/chefe': {
    name: 'Planície: chefe', bpm: 168, reverb: 0.22, gain: 1.28,
    chords: 'Em C Am B | Em C D B | C D B Em | C D B B',
    parts: [
      { inst: 'brass', notes: 'b5 - - - e6 - d6 b5 | c6 - - - g5 - e5 - | a5 - - - c6 - e6 - | d#6 - - - b5 - f#5 - | e6 - d6 - b5 - g5 - | e5 - g5 - c6 - e6 - | f#6 - - - d6 - a5 - | b5 - - - f#5 - d#5 - | '
        + 'g5 - e5 - c5 - e5 - | a5 - f#5 - d5 - f#5 - | b5 - f#5 - d#5 - f#5 - | e5 - - - - - . . | c6 - g5 - e5 - g5 - | d6 - c6 - a5 - f#5 - | d#6 - - - f#6 - - . | b5 - - - - - . .' },
      { inst: 'synth', arp: '1 2 3 4 5 4 3 2 1 2 3 4 5 4 3 2', oct: 4, vol: 0.42, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R . R R R . R R R . R R R . R R' },
    ],
    drums: { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', z: '...x.......x....', m: MUS_HIT(4), y: MUS_HIT(4) },
  },

  // ---------------- Vulcão: tambores tribais e trompa grave, dó menor ----------------
  volcano: {
    name: 'Vulcão', bpm: 96, reverb: 0.25,
    chords: 'Cm Cm Ab G | Cm Fm G G | Ab Bb Cm Cm | Fm G Cm G',
    parts: [
      { inst: 'horn', notes: 'c5 - - - eb5 - g5 - | g5 - eb5 - c5 - g4 - | ab4 - c5 - eb5 - ab5 - | g5 - - - b4 - d5 - | c5 - - eb5 g5 - c6 - | ab5 - - f5 c5 - f5 - | g5 - - d5 b4 - d5 g5 | g5 - - - - - . . | '
        + 'c6 - - - ab5 - eb5 - | d6 - - - bb5 - f5 - | eb6 - - - c6 - g5 - | g5 - - - - - . . | ab5 - - - f5 - c5 - | b5 - - - g5 - d5 - | c6 - - g5 eb5 - g5 c6 | b5 - - - d6 - - .' },
      { inst: 'marimba', arp: '1 3 2 3 1 3 2 3', oct: 4, vol: 0.4, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R - - R . R - .', vol: 0.8 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.7 },
    ],
    drums: { t: 'x..x..x...x.x...', T: '......x.......x.', k: 'x.......x.......', p: 'g.g.g.g.g.g.g.g.' },
  },
  'volcano/luta': {
    name: 'Vulcão: luta', bpm: 160, reverb: 0.15, gain: 1.1,
    chords: 'Cm Bb Ab G | Cm Bb Ab G | Fm Cm G Cm | Ab Bb G G',
    parts: [
      { inst: 'lead', notes: 'c5 . eb5 g5 c6 . bb5 g5 | bb5 . f5 d5 bb4 . d5 f5 | ab5 . eb5 c5 ab4 . c5 eb5 | d5 - - - b4 - g4 - | c6 . bb5 g5 eb5 . g5 c6 | d6 . c6 bb5 f5 . bb5 d6 | c6 . bb5 ab5 eb5 . ab5 c6 | b5 - - - g5 - d5 - | '
        + 'ab5 - f5 - c5 - f5 - | g5 - eb5 - c5 - eb5 - | f5 - d5 - b4 - d5 - | eb5 - - - c5 - - . | c6 - - ab5 eb5 - ab5 c6 | d6 - - bb5 f5 - bb5 d6 | b5 - - g5 d5 - g5 b5 | d6 - - - . . . .' },
      { inst: 'marimba', arp: '1 2 3 2 1 2 3 2 1 2 3 2 1 2 3 2', oct: 4, vol: 0.32, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R R 8 R R R 8 R' },
    ],
    drums: { k: 'x..x..x.x..x..x.', s: '....x.......x...', t: 'x.x...x.x.x...x.', h: 'x.x.x.x.x.x.x.x.', y: MUS_HIT(8) },
  },
  'volcano/chefe': {
    name: 'Vulcão: chefe', bpm: 172, reverb: 0.22,
    chords: 'C Db C Db | C Db Bbm C | Fm Db C C | Fm G C C',
    parts: [
      { inst: 'brass', notes: 'c5 - e5 - g5 - - . | ab5 - f5 - db5 - - . | c5 - e5 - g5 - c6 - | db6 - - - ab5 - f5 - | e5 - g5 - c6 - bb5 - | ab5 - f5 - db5 - f5 - | f5 - db5 - bb4 - db5 - | c5 - - - - - . . | '
        + 'f5 - ab5 - c6 - ab5 - | f5 - ab5 - db6 - ab5 - | g5 - e5 - c5 - e5 - | g5 - - - c6 - - . | c6 - ab5 - f5 - ab5 - | b5 - g5 - d5 - g5 - | c6 - g5 - e5 - g5 - | c6 - - - - - . .' },
      { inst: 'organ', pad: true, oct: 3, vol: 0.6, pan: -0.2 },
      { inst: 'bassSaw', bass: 'R . R R R . R R R . R R R . R R' },
    ],
    drums: { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', m: 'x.......x.......', t: MUS_FILL(4, '........x.x.x.x.'), y: MUS_HIT(4) },
  },

  // ---------------- Ruínas: mistério antigo, flauta e sinos com eco, ré frígio maior ----------------
  ruins: {
    name: 'Ruínas', bpm: 80, reverb: 0.4, gain: 1.11, echo: 0.35,
    chords: 'D Eb D Eb | D Cm Bb A | Gm A D D | Gm Eb D D',
    parts: [
      { inst: 'flute', notes: 'd5 - - - f#5 - a5 - | g5 - - - eb5 - - . | f#5 - - - a5 - d6 - | bb5 - - - g5 - eb5 - | a5 - - - f#5 - d5 - | eb5 - - - c5 - g4 - | f5 - - - d5 - bb4 - | a4 - - - - - . . | '
        + 'd5 - - - g5 - bb5 - | a5 - - - e5 - c#5 - | d5 - - - f#5 - a5 - | d6 - - - - - . . | bb5 - - - g5 - d5 - | eb5 - - - g5 - bb5 - | a5 - - - f#5 - d5 - | d5 - - - - - . .' },
      { inst: 'bell', arp: '1 . . . 3 . . .', oct: 5, vol: 0.4, pan: 0.35 },
      { inst: 'drone', bass: 'R - - - - - - -', vol: 0.8 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.7 },
    ],
    drums: { r: '........x.......', m: MUS_HIT(4) },
  },
  'ruins/luta': {
    name: 'Ruínas: luta', bpm: 148, reverb: 0.2, gain: 0.9, echo: 0.1,
    chords: 'Dm Eb Dm C | Dm Eb Bb A | Gm Dm Eb A | Gm Bb A A',
    parts: [
      { inst: 'lead', notes: 'd5 . d5 f5 a5 . g5 f5 | eb5 . eb5 g5 bb5 . g5 eb5 | f5 . a5 d6 c6 . a5 f5 | e5 - - - g5 - c5 - | d5 . d5 f5 a5 . g5 f5 | g5 . f5 eb5 bb4 . eb5 g5 | f5 . d5 bb4 f5 . bb5 d6 | c#6 - - - a5 - e5 - | '
        + 'd5 - g5 - bb5 - d6 - | c6 - a5 - f5 - d5 - | bb5 - g5 - eb5 - g5 - | a5 - - - c#5 - e5 - | g5 - bb5 - d6 - bb5 - | f5 - d5 - bb4 - d5 - | e5 - c#5 - a4 - c#5 - | a5 - - - . . . .' },
      { inst: 'harp', arp: '1 2 3 2 1 2 3 2 1 2 3 2 1 2 3 2', oct: 4, vol: 0.32, pan: 0.3 },
      { inst: 'pick', bass: 'R 8 R 8 R 8 R 8' },
    ],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', r: '..x...x...x...x.', y: MUS_HIT(8) },
  },
  'ruins/chefe': {
    name: 'Ruínas: chefe', bpm: 156, reverb: 0.3, gain: 1.08,
    chords: 'Am F Dm E | Am F G E | Dm Am E Am | F Dm E E',
    parts: [
      { inst: 'organ', notes: 'a5 - e5 - c5 - e5 - | f5 - c5 - a4 - c5 - | d5 - f5 - a5 - f5 - | g#5 - - - e5 - b4 - | c6 - a5 - e5 - a5 - | c6 - a5 - f5 - a5 - | b5 - g5 - d5 - g5 - | g#5 - - - - - . . | '
        + 'f5 - a5 - d6 - a5 - | e5 - a5 - c6 - a5 - | g#5 - b5 - e6 - b5 - | a5 - - - - - . . | a5 - c6 - f6 - c6 - | f5 - a5 - d6 - a5 - | g#5 - b5 - d6 - b5 - | e6 - - - . . . .' },
      { inst: 'choir', pad: true, oct: 4, vol: 0.6, pan: -0.2 },
      { inst: 'bassSaw', bass: 'R R 8 R R R 8 R' },
    ],
    drums: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: '..x...x...x...x.', m: 'x.......x.......', y: MUS_HIT(8) },
  },

  // ---------------- Santuário: sagrado e sereno, coro, harpa e sinos, fá lídio ----------------
  sanctuary: {
    name: 'Santuário', bpm: 72, reverb: 0.45, gain: 0.94, echo: 0.2,
    chords: 'F G/F Am G | F G C C | Dm Am Bb F | Gm C F F',
    parts: [
      { inst: 'flute', notes: 'c5 - - - f5 - - - | b4 - - - d5 - g5 - | e5 - - - c5 - a4 - | d5 - - - - - . . | a4 - - c5 f5 - - g5 | g5 - - - d5 - b4 - | c5 - - - e5 - g5 - | g5 - - - - - . . | '
        + 'f5 - - - a5 - d6 - | c6 - - - a5 - e5 - | d5 - - - f5 - bb5 - | a5 - - - - - . . | bb5 - - - g5 - d5 - | e5 - - - g5 - c6 - | a5 - - - c6 - f5 - | f5 - - - - - . .' },
      { inst: 'harp', arp: '1 2 3 4 5 4 3 2', oct: 4, vol: 0.38, pan: 0.3 },
      { inst: 'celesta', arp: '. . . . 4 . . .', oct: 5, vol: 0.32, pan: -0.35 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.8 },
      { inst: 'bass', bass: 'R - - - - - - -', vol: 0.6 },
    ],
    drums: {},
  },
  'sanctuary/luta': {
    name: 'Santuário: luta', bpm: 146, reverb: 0.22, gain: 0.86,
    chords: 'Bm G D A | Bm G Em F# | G A Bm Bm | Em F# Bm F#',
    parts: [
      { inst: 'brass', notes: 'f#5 - b5 - d6 - c#6 b5 | b5 - g5 - d5 - g5 - | a5 - f#5 - d5 - f#5 - | e5 - - - c#5 - a4 - | d5 - f#5 - b5 - a5 - | g5 - b5 - d6 - b5 - | e5 - g5 - b5 - g5 - | f#5 - - - a#5 - c#6 - | '
        + 'd6 - - b5 g5 - b5 d6 | c#6 - - a5 e5 - a5 c#6 | b5 - - f#5 d5 - f#5 b5 | d6 - - - b5 - - . | g5 - - e5 b4 - e5 g5 | a#5 - - f#5 c#5 - f#5 a#5 | b5 - - f#5 d5 - f#5 b5 | c#6 - - - a#5 - f#5 -' },
      { inst: 'harp', arp: '1 2 3 4 3 2 1 2 1 2 3 4 3 2 1 2', oct: 4, vol: 0.32, pan: 0.3 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.5, pan: -0.3 },
      { inst: 'pick', bass: 'R 8 R 8 R 8 R 8' },
    ],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: MUS_HIT(8) },
  },
  'sanctuary/chefe': {
    name: 'Santuário: chefe', bpm: 160, reverb: 0.3, gain: 1.15,
    chords: 'Dm Bb F C | Dm Bb Gm A | Bb C Am Dm | Gm C A A',
    parts: [
      { inst: 'brass', notes: 'd5 - - - f5 - a5 - | bb5 - - - f5 - d5 - | c6 - - - a5 - f5 - | g5 - - - e5 - c5 - | d6 - - - c6 - a5 - | bb5 - - - d6 - f6 - | g5 - - - bb5 - d6 - | c#6 - - - - - . . | '
        + 'f5 - bb5 - d6 - bb5 - | g5 - c6 - e6 - c6 - | e5 - a5 - c6 - a5 - | f5 - a5 - d6 - - . | bb5 - - g5 d5 - g5 bb5 | c6 - - g5 e5 - g5 c6 | c#6 - - a5 e5 - a5 c#6 | e6 - - - - - . .' },
      { inst: 'choir', pad: true, oct: 4, vol: 0.8 },
      { inst: 'bassSaw', bass: 'R . R R R . R R R . R R R . R R' },
    ],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', m: 'x.......x.......', y: MUS_HIT(4) },
  },

  // ---------------- Colina Nevada: valsa de cristal (3 por 4), celesta, flauta e cordas, si menor ----------------
  snow: {
    name: 'Colina Nevada', bpm: 96, meter: 3, reverb: 0.4, gain: 0.9, echo: 0.15,
    chords: 'Bm G D A | Bm G Em F# | G D Em Bm | G Em F# F#',
    parts: [
      { inst: 'flute', notes: 'f#5 - - b5 a5 f#5 | g5 - - - d5 - | f#5 - - a5 g5 f#5 | e5 - - - - - | d5 - - f#5 b5 a5 | b5 - - g5 d5 b4 | e5 - - g5 b5 g5 | f#5 - - - - - | '
        + 'g5 - - b5 d6 b5 | a5 - - f#5 d5 f#5 | g5 - - e5 b4 e5 | f#5 - - - - - | d6 - - b5 g5 b5 | b5 - - g5 e5 g5 | a#5 - - c#6 a#5 f#5 | f#5 - - - - -' },
      { inst: 'celesta', arp: '. x x', oct: 4, vol: 0.4, pan: 0.3 },
      { inst: 'bass', bass: 'R - -', vol: 0.75 },
      { inst: 'strings', pad: true, oct: 4, vol: 0.5, pan: -0.3 },
    ],
    drums: { p: 'g...x...x...' },
  },
  'snow/luta': {
    name: 'Colina Nevada: luta', bpm: 150, reverb: 0.25, gain: 0.93,
    chords: 'Bm A G F# | Bm A G F# | Em Bm G F# | Em G F# F#',
    parts: [
      { inst: 'chip2', notes: 'b5 . f#5 d5 b4 . d5 f#5 | a5 . e5 c#5 a4 . c#5 e5 | g5 . d5 b4 g4 . b4 d5 | f#5 - - - a#5 - c#6 - | b5 . f#5 d5 b5 . c#6 d6 | c#6 . a5 e5 c#6 . d6 e6 | d6 . b5 g5 d6 . b5 g5 | f#6 - - - c#6 - a#5 - | '
        + 'e5 - g5 - b5 - e6 - | d6 - b5 - f#5 - d5 - | d5 - g5 - b5 - d6 - | c#6 - a#5 - f#5 - c#5 - | g5 - - e5 b4 - e5 g5 | b5 - - g5 d5 - g5 b5 | a#5 - - f#5 c#5 - f#5 a#5 | f#5 - - - . . . .' },
      { inst: 'celesta', arp: '1 2 3 4 5 4 3 2 1 2 3 4 5 4 3 2', oct: 5, vol: 0.28, pan: 0.3 },
      { inst: 'pick', bass: 'R 8 R 8 R 8 R 8' },
      { inst: 'strings', pad: true, oct: 4, vol: 0.35, pan: -0.3 },
    ],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: MUS_HIT(8) },
  },
  'snow/chefe': {
    name: 'Colina Nevada: chefe', bpm: 168, reverb: 0.25, gain: 1.13,
    chords: 'Em Em C D | Em Em C B | Am Em B Em | C D B B',
    parts: [
      { inst: 'brass', notes: 'e5 - - - b4 - e5 g5 | b5 - - - g5 - e5 - | c6 - - - g5 - e5 - | d6 - - - a5 - f#5 - | e6 - - - b5 - g5 - | e5 - g5 - b5 - e6 - | e6 - c6 - g5 - c6 - | d#6 - - - b5 - f#5 - | '
        + 'a5 - c6 - e6 - c6 - | b5 - g5 - e5 - g5 - | f#5 - b5 - d#6 - b5 - | e6 - - - - - . . | g5 - c6 - e6 - c6 - | a5 - d6 - f#6 - d6 - | b5 - d#6 - f#6 - d#6 - | b5 - - - - - . .' },
      { inst: 'strings', pad: true, oct: 4, vol: 0.6, pan: -0.3 },
      { inst: 'bassSaw', bass: 'R . R R R . R R R . R R R . R R' },
    ],
    drums: { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', t: '..x...x...x...x.', m: MUS_HIT(4), y: MUS_HIT(4) },
  },

  // ---------------- Laboratório Destruído: industrial e estranho, sintetizador ácido, lá menor ----------------
  lab: {
    name: 'Laboratório Destruído', bpm: 100, reverb: 0.3, gain: 0.7, echo: 0.25,
    chords: 'Am Am F F | Dm Dm E E | Am Am F F | Dm E Am Am',
    parts: [
      { inst: 'chip', notes: 'e5 - - - . . a4 - | c5 - - - e5 - a4 - | f5 - - - . . c5 - | a5 - - - g5 - f5 - | d5 - - - . . a4 - | f5 - - - a5 - d5 - | g#4 - - - b4 - e5 - | e5 - - - - - . . | '
        + 'a5 - - - . . e5 - | c6 - - - a5 - e5 - | f5 - - - . . a5 - | c6 - - - a5 - f5 - | d6 - - - a5 - f5 - | e5 - - - g#5 - b5 - | a5 - - - e5 - c5 - | a4 - - - - - . .' },
      { inst: 'synth', arp: '1 . 3 . 2 . 4 . 1 . 3 . 2 4 3 .', oct: 3, vol: 0.5, pan: 0.3 },
      { inst: 'sub', bass: 'R - - - R - - -', vol: 0.7 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.6 },
    ],
    drums: { h: '..x...x...x...x.', r: 'x.......x.......', z: '.........x......', k: 'x.........x.....' },
  },
  'lab/luta': {
    name: 'Laboratório: luta', bpm: 156, reverb: 0.15, gain: 1.51,
    chords: 'Am Am G G | F F E E | Am Am G G | F G E E',
    parts: [
      { inst: 'lead', notes: 'a4 a4 . a4 c5 . e5 . | a5 - g5 - e5 - c5 - | g4 g4 . g4 b4 . d5 . | g5 - f5 - d5 - b4 - | f4 f4 . f4 a4 . c5 . | f5 - c5 - a4 - c5 - | e5 . g#5 . b5 . e6 . | e6 - - - d6 - b5 - | '
        + 'e5 . a5 . c6 . a5 . | e6 - - - c6 - a5 - | d5 . g5 . b5 . g5 . | d6 - - - b5 - g5 - | c5 . f5 . a5 . f5 . | d5 . g5 . b5 . d6 . | e6 - - - b5 - g#5 - | e5 - - - . . . .' },
      { inst: 'synth', arp: '1 1 3 1 2 1 3 1 1 1 3 1 2 1 4 1', oct: 3, vol: 0.42, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R R 8 R R R 8 R' },
    ],
    drums: { k: 'x...x...x...x...', c: '....x.......x...', h: '..x...x...x...x.', z: '......x.......x.' },
  },
  'lab/chefe': {
    name: 'Laboratório: chefe', bpm: 170, reverb: 0.22, gain: 1.37,
    chords: 'Am Bb Am Bb | Am Bb G Am | F E Am Bb | F G E E',
    parts: [
      { inst: 'lead', notes: 'a5 - e5 - a5 - c6 - | bb5 - f5 - d5 - f5 - | a5 - e5 - c5 - e5 - | d6 - - - bb5 - f5 - | e6 - c6 - a5 - e5 - | f5 - bb5 - d6 - bb5 - | b5 - g5 - d5 - g5 - | a5 - - - - - . . | '
        + 'c6 - a5 - f5 - a5 - | b5 - g#5 - e5 - g#5 - | a5 - c6 - e6 - c6 - | d6 - - - f6 - - . | a5 - c6 - f6 - c6 - | b5 - d6 - b5 - g5 - | g#5 - b5 - e6 - b5 - | e6 - - - - - . .' },
      { inst: 'synth', arp: '1 2 3 2 4 2 3 2 1 2 3 2 4 3 2 1', oct: 4, vol: 0.38, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R . R R R . R R R . R R R . R R' },
    ],
    drums: { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', z: '...x...x...x...x', y: MUS_HIT(4) },
  },

  // ---------------- Núcleo da Terra: fundo e trovejante, zumbido grave, tambores e trompa, fá# frígio ----------------
  core: {
    name: 'Núcleo da Terra', bpm: 90, reverb: 0.35, gain: 1.04,
    chords: 'F#m G F#m G | F#m E D C#m | Bm F#m G G | E D C# C#',
    parts: [
      { inst: 'horn', notes: 'f#4 - - - a4 - c#5 - | d5 - - - b4 - g4 - | f#4 - - - c#5 - f#5 - | g5 - - - d5 - b4 - | a4 - - - c#5 - a4 - | b4 - - - g#4 - e4 - | f#4 - - - a4 - d5 - | e5 - - - - - . . | '
        + 'd5 - - - f#5 - b5 - | a5 - - - f#5 - c#5 - | b4 - - - d5 - g5 - | d5 - - - - - . . | e5 - - - g#5 - b5 - | a5 - - - f#5 - d5 - | g#4 - - - c#5 - e#5 - | c#5 - - - - - . .' },
      { inst: 'drone', bass: 'R - - - - - - -', vol: 0.9 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.7 },
    ],
    drums: { t: 'x.......x..x....', T: '....x.......x...', m: MUS_HIT(4) },
  },
  'core/luta': {
    name: 'Núcleo: luta', bpm: 152, reverb: 0.18, gain: 1.27,
    chords: 'F#m D E F#m | F#m D E C# | Bm F#m D E | Bm D C# C#',
    parts: [
      { inst: 'lead', notes: 'f#5 . a5 c#6 a5 . f#5 c#5 | d5 . f#5 a5 d6 . a5 f#5 | e5 . g#5 b5 e6 . b5 g#5 | f#5 - - - c#5 - a4 - | c#6 . b5 a5 f#5 . a5 c#6 | d6 . a5 f#5 d5 . f#5 a5 | b5 . g#5 e5 b4 . e5 g#5 | c#6 - - - g#5 - e#5 - | '
        + 'd5 - f#5 - b5 - d6 - | c#6 - a5 - f#5 - c#5 - | d5 - f#5 - a5 - d6 - | e6 - - - b5 - g#5 - | b5 - - f#5 d5 - f#5 b5 | a5 - - f#5 d5 - f#5 a5 | g#5 - - e#5 c#5 - e#5 g#5 | c#6 - - - . . . .' },
      { inst: 'bassSaw', bass: 'R R 8 R R R 8 R' },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.5 },
    ],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', t: 'x.x...x.x.x...x.', h: 'x.x.x.x.x.x.x.x.', y: MUS_HIT(8) },
  },
  'core/chefe': {
    name: 'Núcleo: chefe', bpm: 140, reverb: 0.3, gain: 0.96,
    chords: 'F#5 G5 F#5 G5 | F#5 E5 D5 C#5 | F#5 G5 A5 G5 | E5 D5 C#5 C#5',
    parts: [
      { inst: 'horn', notes: 'f#4 - - - - - c#5 - | d5 - - - - - b4 - | c#5 - - - - - f#5 - | g5 - - - - - d5 - | f#5 - - - c#5 - a4 - | b4 - - - e5 - b4 - | a4 - - - d5 - f#5 - | g#4 - - - - - . . | '
        + 'f#5 - - - a5 - c#6 - | d6 - - - b5 - g5 - | c#6 - - - a5 - e5 - | d6 - - - - - . . | e5 - - - g#5 - b5 - | a5 - - - f#5 - d5 - | c#5 - - - g#4 - c#5 - | c#5 - - - - - . .' },
      { inst: 'organ', pad: true, oct: 3, vol: 0.6, pan: -0.2 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.4, pan: 0.2 },
      { inst: 'bassSaw', bass: 'R - - R R - - R' },
    ],
    drums: { k: 'x.......x.x.....', s: '........x.......', m: 'x.......x.......', t: MUS_FILL(4, '........x.x.x.x.'), y: MUS_HIT(4) },
  },

  // ---------------- O Paraíso: jardins acima das nuvens, harpa, coro e celesta, mi lídio ----------------
  paradise: {
    name: 'O Paraíso', bpm: 80, reverb: 0.5, gain: 0.92, echo: 0.25,
    chords: 'E F#/E E F#/E | C#m A B B | E G#m A F#m | A B E E',
    parts: [
      { inst: 'flute', notes: 'b4 - - - e5 - g#5 - | a#5 - - - f#5 - c#5 - | b5 - - - g#5 - e5 - | c#6 - - - a#5 - f#5 - | e5 - - - g#5 - c#6 - | c#6 - - - a5 - e5 - | d#6 - - - b5 - f#5 - | f#5 - - - - - . . | '
        + 'g#5 - - - b5 - e6 - | d#6 - - - b5 - g#5 - | a5 - - - c#6 - e6 - | f#5 - - - a5 - c#6 - | e6 - - - c#6 - a5 - | d#6 - - - f#6 - b5 - | g#5 - - - e5 - b4 - | e5 - - - - - . .' },
      { inst: 'harp', arp: '1 2 3 4 5 6 5 4 1 2 3 4 5 6 5 4', oct: 4, vol: 0.38, pan: 0.3 },
      { inst: 'celesta', arp: '. . . . . . 5 .', oct: 5, vol: 0.3, pan: -0.35 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.8 },
      { inst: 'bass', bass: 'R - - - - - - -', vol: 0.5 },
    ],
    drums: {},
  },
  'paradise/luta': {
    name: 'O Paraíso: luta', bpm: 150, reverb: 0.25, gain: 0.85,
    chords: 'C#m A E B | C#m A F#m B | A B G#m C#m | A B E E',
    parts: [
      { inst: 'brass', notes: 'g#5 - c#6 - e6 - c#6 - | e6 - c#6 - a5 - c#6 - | b5 - g#5 - e5 - g#5 - | f#5 - - - d#5 - b4 - | c#5 - e5 - g#5 - c#6 - | e6 - - - c#6 - a5 - | a5 - f#5 - c#6 - a5 - | b5 - - - d#6 - f#6 - | '
        + 'e6 - - c#6 a5 - c#6 e6 | f#6 - - d#6 b5 - d#6 f#6 | d#6 - - b5 g#5 - b5 d#6 | e6 - - - c#6 - - . | c#6 - - a5 e5 - a5 c#6 | d#6 - - b5 f#5 - b5 d#6 | e6 - - b5 g#5 - b5 e6 | e6 - - - - - . .' },
      { inst: 'harp', arp: '1 2 3 4 3 2 1 2 1 2 3 4 3 2 1 2', oct: 4, vol: 0.3, pan: 0.3 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.5, pan: -0.3 },
      { inst: 'pick', bass: 'R 8 R 8 R 8 R 8' },
    ],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', y: MUS_HIT(8) },
  },
  'paradise/chefe': {
    name: 'O Paraíso: chefe', bpm: 138, reverb: 0.4, gain: 0.92, echo: 0.15,
    chords: 'Am F C G | Am F E E | F G Am Am | F G E E',
    parts: [
      { inst: 'horn', notes: 'e5 - - - a5 - - - | c6 - - - a5 - - - | g5 - - - e5 - c5 - | d5 - - - - - - - | e5 - - - a5 - c6 - | f6 - - - c6 - a5 - | g#5 - - - b5 - e6 - | e6 - - - - - - - | '
        + 'a5 - - - c6 - f6 - | g5 - - - b5 - d6 - | c6 - - - e6 - c6 - | a5 - - - - - - - | f5 - - - a5 - c6 - | d6 - - - b5 - g5 - | g#5 - - - b5 - d6 - | e6 - - - - - . .' },
      { inst: 'harp', arp: '1 2 3 4 3 2 1 2 3 4 3 2', oct: 4, vol: 0.38, pan: 0.3 },
      { inst: 'choir', pad: true, oct: 4, vol: 0.75, pan: -0.2 },
      { inst: 'bassSaw', bass: 'R - - R - - R - - R - -' },
    ],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', m: 'x.......x.......', y: MUS_HIT(4) },
  },

  // ---------------- O Vazio: ilhas soltas no nada, sinos com muito eco, zumbido e névoa, dó menor ----------------
  void: {
    name: 'O Vazio', bpm: 70, reverb: 0.55, gain: 1.48, echo: 0.45, echoBeats: 1.5, echoFb: 0.45,
    chords: 'Cm Ab Cm Ab | Fm Db Cm G | Cm Ab Fm Db | Cm G Cm Cm',
    parts: [
      { inst: 'bell', notes: 'g5 - - - - - eb5 - | c6 - - - - - ab5 - | g5 - - - eb5 - c5 - | eb5 - - - - - . . | ab5 - - - - - f5 - | f5 - - - db5 - ab4 - | g4 - - - c5 - eb5 - | d5 - - - - - . . | '
        + 'c6 - - - g5 - eb5 - | eb6 - - - c6 - ab5 - | c6 - - - ab5 - f5 - | db6 - - - ab5 - f5 - | eb5 - - - g5 - c6 - | b5 - - - d6 - g5 - | c6 - - - - - g5 - | c5 - - - - - . .' },
      { inst: 'drone', bass: 'R - - - - - - -', vol: 0.9 },
      { inst: 'darkpad', pad: true, oct: 3, vol: 0.8 },
    ],
    drums: { m: MUS_HIT(4) },
  },
  'void/luta': {
    name: 'O Vazio: luta', bpm: 150, reverb: 0.25, gain: 1.45, echo: 0.12,
    chords: 'Cm Cm Ab Ab | Fm Fm G G | Cm Cm Db Db | Fm G Cm Cm',
    parts: [
      { inst: 'lead', notes: 'c5 . eb5 g5 c6 . g5 eb5 | eb5 . d5 c5 b4 . c5 eb5 | ab5 . g5 eb5 c5 . eb5 ab5 | c6 - - - ab5 - eb5 - | f5 . ab5 c6 f6 . c6 ab5 | ab5 . g5 f5 c5 . f5 ab5 | g5 . b5 d6 b5 . g5 d5 | b4 - - - d5 - f5 - | '
        + 'eb6 - - - c6 - g5 - | eb5 - g5 - c6 - eb6 - | db6 - - - ab5 - f5 - | f5 - ab5 - db6 - ab5 - | c6 - - - ab5 - f5 - | d6 - - - b5 - g5 - | c6 - g5 - eb5 - g5 - | c6 - - - . . . .' },
      { inst: 'synth', arp: '1 2 3 4 1 2 3 4 1 2 3 4 1 2 3 4', oct: 4, vol: 0.32, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R 8 R 8 R 8 R 8' },
    ],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', z: '..x.......x.....' },
  },
  'void/chefe': {
    name: 'O Vazio: chefe', bpm: 176, reverb: 0.3, gain: 1.04,
    chords: 'Cm Db Cm Db | Ab Bb Cm Cm | Fm G Ab Bb | Cm Db G G',
    parts: [
      { inst: 'brass', notes: 'c5 - eb5 - g5 - c6 - | db6 - - - ab5 - f5 - | c6 - g5 - eb5 - g5 - | f5 - ab5 - db6 - - . | c6 - eb6 - ab5 - c6 - | d6 - f6 - bb5 - d6 - | eb6 - - - c6 - g5 - | g5 - - - - - . . | '
        + 'ab5 - c6 - f6 - c6 - | b5 - d6 - b5 - g5 - | c6 - eb6 - ab5 - eb5 - | d6 - - - f5 - bb5 - | c6 - - g5 eb5 - g5 c6 | db6 - - ab5 f5 - ab5 db6 | b5 - - g5 d5 - g5 b5 | d6 - - - - - . .' },
      { inst: 'choir', pad: true, oct: 4, vol: 0.7, pan: -0.2 },
      { inst: 'bassSaw', bass: 'R . R R R . R R R . R R R . R R' },
    ],
    drums: { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', m: 'x.......x.......', z: '.....x.........x', y: MUS_HIT(4) },
  },

  // ---------------- Ilha dos Desafios: a fortaleza no mar, trompa, harpa e tambores de guerra, mi menor ----------------
  // (sem chefe na ilha: as lutas são contra bandos do nível 100, em grupo)
  desafios: {
    name: 'Ilha dos Desafios', bpm: 96, reverb: 0.32, gain: 0.77, echo: 0.1,
    chords: 'Em C D Em | Em C D B | Am C G D | Am C B B',
    parts: [
      { inst: 'horn', notes: 'e5 - - - b4 - e5 f#5 | g5 - - - e5 - c5 - | d5 - f#5 - a5 - g5 f#5 | e5 - - - - - . . | b4 - e5 - g5 - b5 - | c6 - - - g5 - e5 - | f#5 - a5 - d6 - c6 - | b5 - - - - - . . | '
        + 'a5 - - - e5 - c5 - | e5 - g5 - c6 - - - | b5 - - - d6 - b5 - | a5 - - - f#5 - d5 - | c6 - - - a5 - e5 - | g5 - - - e5 - g5 - | f#5 - - - d#5 - f#5 - | b5 - - - - - . .' },
      { inst: 'harp', arp: '1 2 3 4 3 2 1 2', oct: 4, vol: 0.4, pan: 0.3 },
      { inst: 'strings', pad: true, oct: 3, vol: 0.7, pan: -0.25 },
      { inst: 'bass', bass: 'R - - - 5 - - -', vol: 0.85 },
    ],
    drums: { T: 'x.......x.......', t: '..........x.x...', p: '..x...x...x...x.', m: MUS_HIT(4) },
  },
  'desafios/luta': {
    name: 'Ilha dos Desafios: luta', bpm: 168, reverb: 0.24, gain: 1.22,
    chords: 'Em C D B | Em C D B | Am Em C D | Am C B B',
    parts: [
      { inst: 'brass', notes: 'e5 . g5 b5 e6 - d6 b5 | c6 - - - g5 - e5 - | d6 - a5 - f#5 - a5 - | b5 - - - f#5 - d#5 - | e5 . g5 b5 e6 - g6 - | e6 - - - c6 - g5 - | f#6 - - - d6 - a5 - | d#6 - - - - - . . | '
        + 'c6 - - - e6 - c6 - | b5 - - - g5 - e5 - | e5 - g5 - c6 - e6 - | d6 - - - a5 - f#5 - | a5 - c6 - e6 - c6 - | g5 - c6 - e6 - g6 - | f#6 - - - d#6 - b5 - | b5 - - - - - . .' },
      { inst: 'choir', pad: true, oct: 4, vol: 0.6, pan: -0.2 },
      { inst: 'synth', arp: '1 2 3 4 1 2 3 4 1 2 3 4 1 2 3 4', oct: 3, vol: 0.35, pan: 0.3 },
      { inst: 'bassSaw', bass: 'R 8 R 8 R 8 R 8' },
    ],
    drums: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', T: '............x.x.', m: MUS_HIT(4), y: MUS_HIT(8) },
  },
};
