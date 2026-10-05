'use strict';
// =============================================================
// Músicas do jogo (só na tela). v0.37, pedido do dono do jogo: cada região
// tem três músicas — a do mapa, a da luta normal e a da luta contra chefe
// — e a vila inicial tem a sua. v0.37.1: "músicas que tenham mais a ver
// com o mapa" (a água soa a água, o pântano é escuro) e lutas épicas e
// diferentes entre si; por isso o tocador ganhou uma orquestra (cordas
// pinçadas de verdade, coro com vogais, metais com sopro, tímpano afinado
// no acorde, taiko, pratos) e os sons de cada lugar (gotas, bolhas, sapos,
// vento, trovão, bigorna e a ambiência por baixo da música: água correndo,
// vento, brejo, fogo, caverna...). v0.37.3: o gongo, o grito da torcida e
// a plateia para a Arena da vila (o Coliseu). v0.38: cada região com um
// tema só, em três versões (mapa, luta e chefe); os eletrônicos e o rock
// (supersaw, pluck, baixo ácido, 808, guitarra distorcida), o guincho do
// terror e o abafado (a música ouvida debaixo d'água). Nada de arquivo de
// áudio: cada música é uma partitura curta em texto (MUSIC_SONGS,
// js/songs.js) tocada em loop por este sequenciador, com tudo sintetizado
// no WebAudio.
//
// Partitura (partes com "notes"): um compasso entre barras "|"; dentro do
// compasso, as notas em partes iguais (8 = colcheias, 16 = semicolcheias,
// 12 = tercinas, 4 = semínimas...). "c5" é a nota (c d e f g a b, com # ou
// b, e a oitava: c4 = dó central), "c5+e5" toca as duas juntas, "." é
// pausa, "-" segura a nota anterior (também de um compasso para o outro)
// e "^" no fim acentua. "tr" transpõe a parte (tr: -12 dobra a melodia uma
// oitava abaixo).
// Acordes ("chords"): um por compasso (Dm, F, Bb7, C/E, Am7, Gsus4, E5...)
// ou dois na metade do compasso, separados por vírgula (Dm,C).
// O baixo ("bass") e o arpejo ("arp") saem dos acordes: padrões por
// compasso (vários compassos separados por "|" se revezam). Baixo: R a
// tônica (ou a nota do baixo em C/E), 3 a terça e 5 a quinta do acorde,
// 8 a oitava, b2 2 b3 4 b5 b6 6 b7 7 9 os intervalos e L5/L4/L8/Lb7/L6 os de
// baixo. Arpejo: 1 a 9 as notas do acorde de baixo para cima (depois das
// notas do acorde, as mesmas uma oitava acima) e x o acorde inteiro.
// "pad": o acorde segurado ("voices" notas). "on": os compassos do loop em
// que a parte toca ("5-16", "1-4,9-12", "9-"), para a música crescer.
// Introdução ("intro", com os acordes dela): compassos que tocam uma vez só,
// antes do loop; cada parte toca nela o que estiver no "intro" dela (notas,
// padrão ou true para o pad) e a bateria, o "introDrums".
// Compasso: "meter" tempos (4, 3 valsa, 5, 7...), "steps" passos de
// bateria por tempo (4 semicolcheias, 3 tercinas do 12/8, 2 colcheias) e
// "unit: 8" quando o tempo do bpm é a colcheia (o 7/8).
// Bateria ("drums"): uma linha por peça, "steps" passos por tempo (x toca,
// X forte, g fraco, . nada): k bumbo, s caixa, S rufo da caixa (o passo
// inteiro em toques rápidos: vários em fila viram o rufar), h chimbal, o chimbal aberto,
// c palma, t tom grave, T tom agudo, r aro, p chocalho, j pandeirola, b
// sino, n tambor de mão, d taiko, m tímpano (na nota do acorde), y prato,
// e prato ao contrário (sobe por 2 tempos até o próximo golpe), G gongo
// (o golpe grave e o chiado que cresce depois), l sininhos de gelo (notas
// do acorde, no alto), w gota d'água (idem), u bolha de lama, a bigorna, f
// sapo, i grilo, P pássaro, v rajada de vento, q trovão e z faísca; e os da
// v0.38: K bumbo 808 (grave e longo), R subida (o chiado que sobe por 4
// tempos até o golpe seguinte), Z falha eletrônica, H coração batendo e W
// sussurro.
// Ambiência ("amb", volume em "ambVol"): o som do lugar por baixo da
// música (MUSIC_AMB). Abafado: "lp" corta os agudos da música inteira (em
// Hz, com o reverb e o eco) e "lpLfo" ([velocidade em Hz, quanto]) faz o
// corte ir e vir devagar, como ondas. "tema" na parte que leva o tema da
// região: o compasso do loop em que ele começa (o mapa, a luta e o chefe
// começam pelo mesmo desenho; o teste confere). Na mesma música, toda
// parte e toda linha de bateria se repetem até fechar o número de
// compassos dos acordes (o teste confere as contas).
// =============================================================

const MUSIC_NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const MUSIC_ROOT = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const MUSIC_QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dim: [0, 3, 6], dim7: [0, 3, 6, 9],
  aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7], 5: [0, 7, 12], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], 6: [0, 4, 7, 9],
  m6: [0, 3, 7, 9], m7b5: [0, 3, 6, 10], '7sus4': [0, 5, 7, 10], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14],
  b5: [0, 4, 6], mb6: [0, 3, 8], 'maj7#11': [0, 4, 7, 11, 18], '7b9': [0, 4, 7, 10, 13], mmaj7: [0, 3, 7, 11], 'add#11': [0, 4, 7, 18],
  mb9: [0, 3, 7, 13], dimmaj7: [0, 3, 6, 11], '7#9': [0, 4, 7, 10, 15], m11: [0, 3, 7, 10, 14, 17], '7sus2': [0, 2, 7, 10],
};
const MUSIC_DEG = { R: 0, b2: 1, 2: 2, b3: 3, 4: 5, b5: 6, b6: 8, 6: 9, b7: 10, 7: 11, 8: 12, 9: 14, L5: -5, L4: -7, L8: -12, Lb7: -2, L6: -3, Lb6: -4, L7: -1 };
const MUSIC_DRUMS = 'ksShoctTrpjbndmyeGlwuafiPvqzKRZHW';
const MUSIC_SPLITS = [1, 2, 3, 4, 6, 8, 12, 16, 24];
const MUSIC_HAS = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// sorteio fixo (o mesmo a cada vez): variação de força e a nota das gotas e dos sininhos
const musicHash = (a, b, c) => { let h = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791); h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// "c5" -> número MIDI (60 = dó central, c4); null se não for nota
function musicNote(tok) {
  const m = /^([a-g])(#|b)?(-?\d)$/.exec(tok);
  return m ? 12 * (Number(m[3]) + 1) + MUSIC_NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) : null;
}
// "C/E", "Dm7", "Bbmaj7"... -> { root, iv: intervalos, bass } (null se não for acorde)
function musicChord(tok) {
  const m = /^([A-G](?:#|b)?)([a-z0-9#]*)(?:\/([A-G](?:#|b)?))?$/.exec(tok);
  if (!m || !MUSIC_HAS(MUSIC_ROOT, m[1]) || !MUSIC_HAS(MUSIC_QUAL, m[2]) || (m[3] && !MUSIC_HAS(MUSIC_ROOT, m[3]))) return null;
  return { root: MUSIC_ROOT[m[1]], iv: MUSIC_QUAL[m[2]], bass: m[3] ? MUSIC_ROOT[m[3]] : MUSIC_ROOT[m[1]], name: tok };
}
// compassos de uma linha: "a b | c d" -> [['a', 'b'], ['c', 'd']]
function musicBars(text) {
  return String(text).split('|').map((b) => b.trim()).filter((b) => b.length).map((b) => b.split(/\s+/));
}
// grau do baixo em semitons (3 e 5 dependem do acorde)
function musicDegree(tok, ch) {
  if (tok === '3') return ch.iv.find((x) => x === 3 || x === 4) != null ? ch.iv.find((x) => x === 3 || x === 4) : 4;
  if (tok === '5') return ch.iv.find((x) => x === 6 || x === 7 || x === 8) != null ? ch.iv.find((x) => x === 6 || x === 7 || x === 8) : 7;
  if (tok === '10') return 12 + musicDegree('3', ch);
  return MUSIC_HAS(MUSIC_DEG, tok) ? MUSIC_DEG[tok] : null;
}
// as notas do acorde perto da oitava pedida, de baixo para cima, e as mesmas uma e duas oitavas acima
function musicVoicing(ch, oct) {
  let root = 12 * (oct + 1) + ch.root;
  if (ch.root > 7) root -= 12;
  const base = ch.iv.filter((x) => x < 12).map((x) => root + x);
  return base.concat(base.map((x) => x + 12), base.map((x) => x + 24));
}
// "on": "1-4,9-16", "9-" ou [1, 2] -> os compassos do loop (a partir de 0); null = todos
function musicOn(spec, bars, errors, label) {
  if (spec == null) return null;
  const on = new Set();
  const list = Array.isArray(spec) ? spec.map(String) : String(spec).split(',');
  for (const raw of list) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d*)\s*)?$/.exec(raw);
    if (!m) { errors.push(label + ': "on" estranho (' + raw + ')'); continue; }
    const a = Number(m[1]), b = m[2] === undefined ? a : m[2] === '' ? bars : Number(m[2]);
    if (a < 1 || b > bars || a > b) { errors.push(label + ': "on" fora dos ' + bars + ' compassos (' + raw + ')'); continue; }
    for (let i = a; i <= b; i++) on.add(i - 1);
  }
  return on;
}

// Monta a música: os eventos de um loop inteiro (com a introdução antes), em tempos (batidas), ordenados. Erros de
// escrita vão em errors (o teste confere que nenhuma música tem erro); a parte com erro fica de fora.
function musicCompile(song) {
  const errors = [];
  const bpb = song.meter || 4;
  const spb = song.steps || 4;
  const steps = bpb * spb;
  const splits = new Set(MUSIC_SPLITS.concat([bpb, 2 * bpb, 4 * bpb]));
  // acordes: [{ at, len, ch }] por compasso (a introdução e depois o loop)
  const chordList = (text, what) => String(text || '').split('|').join(' ').trim().split(/\s+/).filter(Boolean).map((tok, i) => {
    const halves = tok.split(',');
    return halves.map((h, j) => {
      const ch = musicChord(h);
      if (!ch) errors.push('acorde ' + what + (i + 1) + ': "' + h + '"');
      return { at: j * bpb / halves.length, len: bpb / halves.length, ch: ch || musicChord('C') };
    });
  });
  const intro = song.intro ? chordList(song.intro, 'da introdução ') : [];
  const body = chordList(song.chords, '');
  const chordBars = intro.concat(body);
  const I = intro.length, B = body.length, bars = I + B;
  if (!B) errors.push('sem acordes');
  const chordAt = (bar, pos) => { const list = chordBars[bar % bars]; let c = list[0]; for (const x of list) if (pos + 1e-6 >= x.at) c = x; return c.ch; };
  const events = [];
  const parts = song.parts || [];
  parts.forEach((p, pi) => {
    const label = 'parte ' + (pi + 1);
    if (!MUSIC_HAS(MUSIC_INST, p.inst)) { errors.push(label + ': instrumento "' + p.inst + '"'); return; }
    const vel = p.vol != null ? p.vol : 1;
    const on = musicOn(p.on, B, errors, label);
    if (p.notes != null || p.bass != null || p.arp != null) {
      const kind = p.notes != null ? 'notes' : p.bass != null ? 'bass' : 'arp';
      const lane = musicBars(p[kind]);
      const laneIntro = p.intro != null && p.intro !== true ? musicBars(p.intro) : null;
      if (!lane.length) { errors.push(label + ': vazia'); return; }
      if (kind === 'notes' && B % lane.length) errors.push(label + ': ' + lane.length + ' compassos não fecham com ' + B + ' acordes');
      if (laneIntro && (!laneIntro.length || I % laneIntro.length)) errors.push(label + ': a introdução tem ' + (laneIntro ? laneIntro.length : 0) + ' compassos para ' + I);
      let last = null;
      for (let bar = 0; bar < bars; bar++) {
        let toks, first;
        if (bar < I) {
          if (!laneIntro || !laneIntro.length) { last = null; continue; }
          toks = laneIntro[bar % laneIntro.length]; first = bar < laneIntro.length;
        } else {
          const b = bar - I;
          if (on && !on.has(b)) { last = null; continue; }
          toks = lane[b % lane.length]; first = b < lane.length;
        }
        const n = toks.length, d = bpb / n;
        // compasso com um número estranho de notas é quase sempre erro de contagem (7 ou 9 colcheias)
        if (first && !splits.has(n)) errors.push(label + ', compasso ' + (bar + 1) + ': ' + n + ' notas (use 1, 2, 3, 4, 6, 8, 12, 16 ou 24' + (bpb !== 4 ? ', ou ' + bpb + ', ' + 2 * bpb + ' ou ' + 4 * bpb : '') + ')');
        toks.forEach((raw, k) => {
          const t = bar * bpb + k * d;
          if (raw === '-') { if (last) last.d += d; return; }
          if (raw === '.') { last = null; return; }
          const acc = raw.endsWith('^');
          const tok = acc ? raw.slice(0, -1) : raw;
          let midi = [];
          if (kind === 'notes') {
            for (const x of tok.split('+')) { const m = musicNote(x); if (m == null) errors.push(label + ', compasso ' + (bar + 1) + ': nota "' + x + '"'); else midi.push(m + (p.tr || 0)); }
          } else {
            const ch = chordAt(bar, k * d);
            if (kind === 'bass') {
              const g = musicDegree(tok, ch);
              if (g == null) errors.push(label + ': grau "' + tok + '"');
              else midi.push(12 * ((p.oct != null ? p.oct : 2) + 1) + ch.bass + g);
            } else {
              const v = musicVoicing(ch, p.oct != null ? p.oct : 4);
              if (tok === 'x') midi = v.slice(0, ch.iv.filter((x) => x < 12).length);
              else if (/^[1-9]$/.test(tok)) midi.push(v[Number(tok) - 1]);
              else errors.push(label + ': nota do arpejo "' + tok + '"');
            }
          }
          if (!midi.length) { last = null; return; }
          // um pouco de variação de força (sempre a mesma), como quem toca de verdade
          const human = 1 + (musicHash(pi + 1, bar, k) - 0.5) * 0.1;
          last = { t, d, part: pi, midi, vel: vel * (acc ? 1.3 : 1) * human };
          events.push(last);
        });
      }
    } else if (p.pad) {
      const voices = p.voices || 3;
      for (let bar = 0; bar < bars; bar++) {
        if (bar < I ? p.intro !== true : on && !on.has(bar - I)) continue;
        for (const c of chordBars[bar]) {
          const v = musicVoicing(c.ch, p.oct != null ? p.oct : 4);
          events.push({ t: bar * bpb + c.at, d: c.len, part: pi, midi: v.slice(0, voices), vel });
        }
      }
    } else errors.push(label + ': sem notes, bass, arp nem pad');
  });
  // bateria (a do loop e a da introdução)
  const drumLanes = (lanes, from, count, what) => {
    for (const [piece, raw] of Object.entries(lanes || {})) {
      if (!MUSIC_DRUMS.includes(piece) || piece.length !== 1) { errors.push('bateria' + what + ': peça "' + piece + '"'); continue; }
      const lane = String(raw).replace(/[\s|]/g, '');
      if (!lane.length || lane.length % steps || /[^xXg.]/.test(lane)) { errors.push('bateria' + what + ' ' + piece + ': ' + lane.length + ' passos (de ' + steps + ' em ' + steps + ', só x X g .)'); continue; }
      if ((count * steps) % lane.length) errors.push('bateria' + what + ' ' + piece + ': ' + lane.length / steps + ' compassos não fecham com ' + count);
      for (let s = 0; s < count * steps; s++) {
        const c = lane[s % lane.length];
        if (c === '.') continue;
        const t = from * bpb + s / spb;
        const e = { t, d: 1 / spb, drum: piece, vel: (c === 'X' ? 1.35 : c === 'g' ? 0.5 : 1) * (1 + (musicHash(piece.charCodeAt(0), from + count, s) - 0.5) * 0.12) };
        // as peças afinadas: o tímpano na nota do acorde (no grave), as gotas e os sininhos numa nota do acorde (no alto)
        if (piece === 'm' || piece === 'w' || piece === 'l') {
          const bar = Math.floor(t / bpb), ch = chordAt(bar, t - bar * bpb);
          if (piece === 'm') { let n = 36 + ch.bass; if (n < 40) n += 12; e.midi = n; }
          else { const v = musicVoicing(ch, piece === 'w' ? 5 : 6); e.midi = v[Math.floor(musicHash(s, from, piece === 'w' ? 7 : 11) * Math.min(v.length, 5))]; }
        } else if (piece === 'P') e.midi = Math.floor(musicHash(s, from, 3) * 3);   // o canto do pássaro varia
        events.push(e);
      }
    }
  };
  drumLanes(song.introDrums, 0, I, ' da introdução');
  drumLanes(song.drums, I, B, '');
  if (song.amb && !MUSIC_HAS(MUSIC_AMB, song.amb)) errors.push('ambiência "' + song.amb + '"');
  // balanço: as colcheias do contratempo (e as semicolcheias de cada metade) atrasam um pouco
  const sw = song.swing || 0, sw16 = song.swing16 || 0;
  if (sw || sw16) for (const e of events) {
    const f = e.t - Math.floor(e.t);
    if (sw && Math.abs(f - 0.5) < 1e-6) e.t += sw;
    else if (sw16 && (Math.abs(f - 0.25) < 1e-6 || Math.abs(f - 0.75) < 1e-6)) e.t += sw16;
  }
  events.sort((a, b) => a.t - b.t);
  const introBeats = I * bpb;
  let loopStart = events.findIndex((e) => e.t >= introBeats - 1e-6);
  if (loopStart < 0) loopStart = 0;
  // nota longa (a harmonia confere): uma semínima ou mais
  const longBeats = song.unit === 8 ? 2 : 1;
  return { bpb, bars, introBars: I, beats: bars * bpb, introBeats, loopBeats: B * bpb, loopStart, longBeats, events, errors, chordBars };
}

// Instrumentos. osc = [forma, razão da frequência, volume, desafinação em cents, queda própria (fração da queda do
// envelope: os parciais agudos dos sinos e marimbas somem antes), atraso em segundos (a voz entra um pouco depois, como
// numa multidão)]; env = [ataque, queda (constante de tempo), sustentação 0..1, soltura]; lp/hp = filtros (Hz; com
// lpEnv = [pico, queda, subida] o filtro abre a cada nota, como o sopro dos metais); form = vogal do coro ([Hz, Q,
// volume] de cada formante); vib = [Hz, cents, atraso];
// scoop = [cents, s] (a nota chega de baixo); sweep = [razão, s] (a altura escorrega no ataque: gota d'água);
// trem = [Hz, fundura] (tremolo); breath = [Hz, Q, volume] (sopro durante a nota); chiff = [Hz, volume, s] (o ruído
// do ataque: arco, sopro, baqueta); dist = saturação. ks = corda pinçada (Karplus-Strong, montada uma vez por nota):
// t60 (segundos para sumir no lá 220; os graves soam mais), bright (brilho do toque), pos (onde o dedo toca),
// damp (perda de agudos a cada volta), len (máximo em segundos) e ring (a corda soa até o fim, sem abafar).
const MUSIC_INST = {
  // ---- cordas pinçadas ----
  harp: { ks: { t60: 2.4, bright: 0.5, pos: 0.32, damp: 0.22, len: 2.8, ring: true }, vol: 1.009 },
  guitar: { ks: { t60: 1.7, bright: 0.42, pos: 0.2, damp: 0.42, len: 2.0 }, env: [0, 0, 1, 0.14], lp: 4200, vol: 1.069 },
  twang: { ks: { t60: 2.2, bright: 0.9, pos: 0.11, damp: 0.18, len: 2.4 }, env: [0, 0, 1, 0.2], hp: 140, vol: 1.298 },
  pizz: { ks: { t60: 0.45, bright: 0.38, pos: 0.26, damp: 0.55, len: 0.8, ring: true }, vol: 2.006 },
  upright: { ks: { t60: 1.1, bright: 0.28, pos: 0.22, damp: 0.6, len: 1.4 }, env: [0, 0, 1, 0.07], vol: 1.286 },
  harpsi: { ks: { t60: 1.3, bright: 1, pos: 0.08, damp: 0.14, len: 1.6 }, env: [0, 0, 1, 0.22], hp: 180, vol: 1.574 },
  koto: { ks: { t60: 1.6, bright: 0.85, pos: 0.13, damp: 0.25, len: 2.0, ring: true }, vol: 1.559 },
  // ---- teclas, baquetas e sinos ----
  celesta: { osc: [['sine', 1, 1], ['sine', 4, 0.22, 0, 0.35], ['sine', 8.02, 0.06, 0, 0.18]], env: [0.002, 0.55, 0, 0.35], vol: 0.185 },
  glock: { osc: [['sine', 1, 1], ['sine', 2.76, 0.35, 0, 0.4], ['sine', 5.4, 0.15, 0, 0.22]], env: [0.001, 0.8, 0, 0.5], vol: 0.152 },
  marimba: { osc: [['sine', 1, 1], ['sine', 3.93, 0.28, 0, 0.22], ['sine', 9.2, 0.08, 0, 0.1]], env: [0.002, 0.22, 0, 0.12], chiff: [3200, 0.25, 0.012], vol: 0.297 },
  vibes: { osc: [['sine', 1, 1], ['sine', 3.98, 0.18, 0, 0.3]], env: [0.002, 1.1, 0, 0.6], trem: [5.2, 0.45], vol: 0.175 },
  bell: { osc: [['sine', 0.5, 0.35, 0, 1.3], ['sine', 1, 1], ['sine', 1.19, 0.4, 0, 0.7], ['sine', 1.5, 0.3, 0, 0.6], ['sine', 2, 0.45, 0, 0.5], ['sine', 2.74, 0.2, 0, 0.35], ['sine', 3.76, 0.1, 0, 0.25]], env: [0.002, 1.6, 0, 1.2], vol: 0.109 },
  musicbox: { osc: [['sine', 1, 1, 6], ['sine', 3, 0.3, 0, 0.3], ['sine', 6.07, 0.12, 0, 0.15]], env: [0.001, 0.9, 0, 0.5], vol: 0.151 },
  kalimba: { osc: [['sine', 1, 1], ['sine', 5.95, 0.25, 0, 0.12], ['triangle', 2, 0.1, 0, 0.3]], env: [0.002, 0.6, 0, 0.3], chiff: [2400, 0.18, 0.01], vol: 0.185 },
  steel: { osc: [['triangle', 1, 1], ['sine', 2, 0.3, 0, 0.5], ['sine', 3.01, 0.05, 0, 0.3]], env: [0.003, 0.28, 0.08, 0.14], vol: 0.28 },
  organ: { osc: [['sine', 0.5, 0.6], ['sine', 1, 1], ['sine', 2, 0.55], ['sine', 3, 0.3], ['sine', 4, 0.25], ['sine', 6, 0.1]], env: [0.03, 0.4, 0.95, 0.15], chiff: [1800, 0.1, 0.03], vol: 0.103 },
  accordion: { osc: [['sawtooth', 1, 1, -12], ['sawtooth', 1, 1, 13]], env: [0.03, 0.3, 0.9, 0.08], lp: 2400, q: 1.5, vol: 0.148 },
  // ---- sopros ----
  flute: { osc: [['triangle', 1, 1], ['sine', 2, 0.18], ['sine', 3, 0.05]], env: [0.05, 0.4, 0.85, 0.14], vib: [5.3, 12, 0.22], breath: [2600, 1.2, 0.09], chiff: [3000, 0.12, 0.03], lp: 5200, vol: 0.182 },
  panflute: { osc: [['sine', 1, 1], ['triangle', 1, 0.25], ['sine', 2, 0.08]], env: [0.03, 0.3, 0.8, 0.12], vib: [5, 10, 0.25], breath: [1800, 0.9, 0.22], chiff: [2200, 0.35, 0.05], vol: 0.14 },
  whistle: { osc: [['sine', 1, 1], ['sine', 2, 0.06], ['sine', 3, 0.03]], env: [0.04, 0.3, 0.85, 0.12], vib: [5.8, 16, 0.12], breath: [5000, 1.5, 0.05], vol: 0.15 },
  ocarina: { osc: [['sine', 1, 1], ['triangle', 1, 0.3], ['sine', 2, 0.06]], env: [0.03, 0.25, 0.85, 0.1], vib: [5.5, 12, 0.14], breath: [1500, 1, 0.07], vol: 0.133 },
  clarinet: { osc: [['square', 1, 1], ['triangle', 1, 0.5]], env: [0.04, 0.5, 0.85, 0.12], lp: 1600, q: 0.9, vib: [4.8, 8, 0.35], breath: [1200, 1, 0.05], vol: 0.091 },
  reed: { osc: [['sawtooth', 1, 1], ['square', 1, 0.4, 5]], env: [0.05, 0.4, 0.85, 0.12], form: [[1100, 4, 1], [2500, 6, 0.5]], vib: [5.6, 22, 0.25], vol: 0.419 },
  // ---- metais ----
  horn: { osc: [['sawtooth', 1, 1, -4], ['sawtooth', 1, 0.8, 5], ['triangle', 1, 0.6]], env: [0.07, 0.6, 0.85, 0.18], lp: 900, lpEnv: [2200, 0.35, 0.09], scoop: [-25, 0.07], vib: [4.6, 6, 0.4], vol: 0.151 },
  brass: { osc: [['sawtooth', 1, 1, -6], ['sawtooth', 1, 1, 6], ['square', 1, 0.25]], env: [0.04, 0.45, 0.8, 0.12], lp: 1400, lpEnv: [3800, 0.25, 0.05], scoop: [-20, 0.05], vib: [5, 7, 0.3], vol: 0.15 },
  trumpet: { osc: [['sawtooth', 1, 1, -4], ['sawtooth', 1, 0.85, 5], ['square', 1, 0.2]], env: [0.02, 0.35, 0.85, 0.1], lp: 1700, lpEnv: [5400, 0.22, 0.03], scoop: [-14, 0.035], vib: [5.6, 9, 0.3], breath: [3200, 1.2, 0.025], hp: 150, vol: 0.155 },
  lowbrass: { osc: [['sawtooth', 1, 1, -5], ['sawtooth', 1, 1, 5], ['sawtooth', 0.5, 0.5]], env: [0.05, 0.5, 0.85, 0.15], lp: 600, lpEnv: [1800, 0.3, 0.07], scoop: [-30, 0.06], hp: 45, vol: 0.138 },
  // ---- cordas de arco ----
  strings: { osc: [['sawtooth', 1, 1, -10], ['sawtooth', 1, 1, 0], ['sawtooth', 1, 1, 9]], env: [0.16, 0.8, 0.9, 0.35], lp: 2600, hp: 160, vib: [5.2, 10, 0.3], vol: 0.11 },
  lowstr: { osc: [['sawtooth', 1, 1, -8], ['sawtooth', 1, 1, 8]], env: [0.08, 0.6, 0.9, 0.25], lp: 1100, hp: 40, vol: 0.153 },
  spicc: { osc: [['sawtooth', 1, 1, -7], ['sawtooth', 1, 1, 7]], env: [0.004, 0.08, 0.15, 0.06], lp: 1300, lpEnv: [4200, 0.05], chiff: [2600, 0.18, 0.012], hp: 70, vol: 0.323 },
  tremolo: { osc: [['sawtooth', 1, 1, -9], ['sawtooth', 1, 1, 9]], env: [0.1, 0.8, 0.9, 0.3], lp: 2400, hp: 120, trem: [12, 0.7], vol: 0.192 },
  fiddle: { osc: [['sawtooth', 1, 1], ['sawtooth', 1, 0.5, 7], ['square', 2, 0.06]], env: [0.03, 0.4, 0.85, 0.1], lp: 3600, q: 1.2, vib: [6, 16, 0.12], chiff: [3500, 0.08, 0.02], hp: 220, vol: 0.184 },
  // ---- vozes ----
  choir: { osc: [['sawtooth', 1, 1, -9], ['sawtooth', 1, 1, 0], ['sawtooth', 1, 1, 8]], env: [0.22, 0.9, 0.9, 0.45], form: [[780, 5, 1], [1150, 7, 0.62], [2800, 9, 0.3]], vib: [5, 14, 0.25], breath: [2800, 0.8, 0.04], hp: 140, vol: 0.313 },
  choirOo: { osc: [['sawtooth', 1, 1, -9], ['sawtooth', 1, 1, 0], ['sawtooth', 1, 1, 8]], env: [0.25, 0.9, 0.9, 0.5], form: [[330, 5, 1], [820, 7, 0.4], [2300, 9, 0.13]], vib: [4.6, 14, 0.3], hp: 120, vol: 0.26 },
  chant: { osc: [['sawtooth', 1, 1, -6], ['sawtooth', 1, 1, 6]], env: [0.12, 0.8, 0.9, 0.35], form: [[460, 5, 1], [820, 7, 0.55], [2600, 9, 0.18]], vib: [4.5, 8, 0.35], hp: 70, vol: 0.314 },
  // o grito da torcida ("HEY!"): muitas vozes desafinadas entre si, o "h" no ataque e a vogal aberta, curto e forte
  shout: { osc: [['sawtooth', 1, 1, -17, null, 0], ['sawtooth', 1, 1, -4, null, 0.013], ['sawtooth', 1, 1, 9, null, 0.027], ['sawtooth', 1, 0.8, 21, null, 0.007], ['sawtooth', 0.5, 0.5, 6, null, 0.019]], env: [0.012, 0.1, 0.22, 0.07], form: [[640, 4, 1], [1250, 5, 0.75], [2500, 6, 0.32]], scoop: [-80, 0.05], breath: [1700, 0.7, 0.3], chiff: [1300, 0.2, 0.04], hp: 110, vol: 0.4 },
  // ---- eletrônicos e rock (v0.38) ----
  supersaw: { osc: [['sawtooth', 1, 1, -24], ['sawtooth', 1, 1, -11], ['sawtooth', 1, 1, 0], ['sawtooth', 1, 1, 12], ['sawtooth', 1, 1, 25], ['sawtooth', 0.5, 0.5, 6]], env: [0.01, 0.3, 0.85, 0.18], lp: 5200, hp: 160, vol: 0.091 },
  pluck: { osc: [['sawtooth', 1, 1, -6], ['square', 1, 0.5, 6]], env: [0.002, 0.16, 0, 0.12], lp: 700, lpEnv: [6500, 0.07], q: 2.5, vol: 0.336 },
  acid: { osc: [['sawtooth', 1, 1]], env: [0.003, 0.18, 0.55, 0.04], lp: 380, lpEnv: [3200, 0.11], q: 11, dist: 2.2, vol: 0.115 },
  bass808: { osc: [['sine', 1, 1], ['triangle', 1, 0.15]], env: [0.004, 0.9, 0.5, 0.15], sweep: [2.2, 0.05], dist: 1.6, vol: 0.083 },
  eguitar: { osc: [['sawtooth', 1, 1, -8], ['sawtooth', 1, 1, 8], ['square', 0.5, 0.35]], env: [0.004, 0.5, 0.75, 0.08], lp: 3200, hp: 110, dist: 7, vol: 0.019 },
  // o guincho das cordas (o susto do terror): três arcos desafinados, a nota escorregando de cima e o vibrato nervoso
  screech: { osc: [['sawtooth', 1, 1, -28], ['sawtooth', 1, 1, 0], ['sawtooth', 1, 1, 31]], env: [0.01, 0.4, 0.75, 0.25], sweep: [1.12, 0.35], vib: [8, 45, 0], lp: 7000, hp: 450, vol: 0.113 },
  // ---- sintetizadores ----
  chip: { osc: [['square', 1, 1]], env: [0.005, 0.12, 0.6, 0.05], vol: 0.172 },
  chip2: { osc: [['square', 1, 1, -7], ['square', 1, 1, 7]], env: [0.005, 0.15, 0.6, 0.06], vol: 0.118 },
  lead: { osc: [['square', 1, 1], ['sawtooth', 1, 0.4, 8]], env: [0.01, 0.2, 0.7, 0.08], lp: 3000, vib: [6, 12, 0.18], vol: 0.139 },
  synth: { osc: [['sawtooth', 1, 1]], env: [0.005, 0.15, 0.5, 0.06], lp: 700, lpEnv: [4200, 0.09], q: 6, vol: 0.25 },
  glass: { osc: [['sine', 1, 1, -4], ['sine', 1, 1, 4], ['sine', 2, 0.3], ['triangle', 3, 0.08]], env: [0.4, 1.4, 0.85, 1], trem: [0.35, 0.2], vol: 0.091 },
  whale: { osc: [['sine', 1, 1], ['triangle', 1, 0.5, 6], ['sine', 2, 0.2]], env: [0.35, 1, 0.9, 0.8], scoop: [-180, 0.45], vib: [3.2, 18, 0.6], lp: 1600, vol: 0.117 },
  drop: { osc: [['sine', 1, 1], ['sine', 2.01, 0.12, 0, 0.3]], env: [0.002, 0.16, 0, 0.1], sweep: [0.62, 0.035], vol: 0.329 },
  pad: { osc: [['sawtooth', 1, 1, -9], ['sawtooth', 1, 1, 9]], env: [0.35, 1.2, 0.9, 0.6], lp: 900, vol: 0.108 },
  warmpad: { osc: [['triangle', 1, 1, -6], ['triangle', 1, 1, 6]], env: [0.3, 1, 0.9, 0.5], vol: 0.093 },
  darkpad: { osc: [['sawtooth', 1, 1, -12], ['sawtooth', 1, 1, 12], ['sine', 0.5, 0.5]], env: [0.6, 1.6, 0.9, 0.8], lp: 520, vol: 0.1 },
  drone: { osc: [['sawtooth', 1, 1, -4], ['sine', 0.5, 0.8]], env: [0.8, 2, 0.9, 1], lp: 380, vol: 0.093 },
  // ---- baixos ----
  bass: { osc: [['triangle', 1, 1], ['sine', 0.5, 0.3]], env: [0.006, 0.25, 0.7, 0.06], vol: 0.227 },
  pick: { osc: [['triangle', 1, 1], ['square', 1, 0.05]], env: [0.004, 0.2, 0.25, 0.05], vol: 0.36 },
  bassSaw: { osc: [['sawtooth', 1, 1], ['square', 0.5, 0.4]], env: [0.006, 0.2, 0.6, 0.05], lp: 520, lpEnv: [1500, 0.08], vol: 0.252 },
  bassDist: { osc: [['sawtooth', 1, 1, -6], ['sawtooth', 1, 1, 6], ['square', 0.5, 0.5]], env: [0.006, 0.25, 0.7, 0.06], lp: 700, lpEnv: [2000, 0.1], dist: 3, hp: 35, vol: 0.064 },
  sub: { osc: [['sine', 1, 1]], env: [0.01, 0.4, 0.85, 0.08], vol: 0.179 },
};

// Ambiência (o som do lugar por baixo da música): camadas de ruído filtrado que vão e vêm (lfo = [Hz, fundura em Hz]
// no filtro; am = [Hz, fundura] no volume), tons fixos (insetos, zumbido de máquina) e estalos (fogo, chuva)
const MUSIC_AMB = {
  agua: [
    { type: 'bandpass', hz: 900, q: 0.8, lfo: [[0.13, 300], [0.37, 160]], am: [0.21, 0.4], vol: 1 },
    { type: 'bandpass', hz: 3200, q: 1.1, lfo: [[0.29, 900], [1.7, 300]], am: [6.5, 0.5], vol: 0.45 },
  ],
  mar: [
    { type: 'lowpass', hz: 500, q: 0.7, lfo: [[0.08, 250]], am: [0.09, 0.85], vol: 1.3 },
    { type: 'bandpass', hz: 2500, q: 0.6, lfo: [[0.09, 800]], am: [0.09, 0.9], vol: 0.35 },
  ],
  vento: [
    { type: 'bandpass', hz: 450, q: 2.2, lfo: [[0.07, 220], [0.19, 90]], am: [0.11, 0.7], vol: 1 },
    { type: 'bandpass', hz: 1300, q: 3, lfo: [[0.05, 500]], am: [0.17, 0.8], vol: 0.35 },
  ],
  nevasca: [
    { type: 'bandpass', hz: 700, q: 1.6, lfo: [[0.12, 400], [0.31, 150]], am: [0.23, 0.6], vol: 1.1 },
    { type: 'highpass', hz: 5000, q: 0.8, lfo: [[0.2, 1500]], am: [0.15, 0.5], vol: 0.3 },
  ],
  mata: [
    { type: 'bandpass', hz: 2400, q: 0.9, lfo: [[0.09, 700]], am: [0.16, 0.75], vol: 0.6 },
    { type: 'bandpass', hz: 350, q: 1.4, lfo: [[0.05, 120]], am: [0.07, 0.6], vol: 0.5 },
  ],
  brejo: [
    { type: 'lowpass', hz: 260, q: 1, lfo: [[0.06, 80]], am: [0.1, 0.5], vol: 1 },
    { tone: 'sine', hz: 4100, am: [33, 1], am2: [0.35, 0.9], vol: 0.06 },
    { tone: 'sine', hz: 3650, am: [27, 1], am2: [0.21, 0.9], vol: 0.05 },
  ],
  fogo: [
    { type: 'lowpass', hz: 180, q: 0.7, lfo: [[0.1, 60]], am: [0.13, 0.4], vol: 1.2 },
    { crackle: true, type: 'highpass', hz: 1800, q: 0.7, vol: 0.8 },
  ],
  caverna: [
    { type: 'lowpass', hz: 110, q: 0.9, lfo: [[0.05, 30]], am: [0.07, 0.5], vol: 1.6 },
    { type: 'bandpass', hz: 700, q: 6, lfo: [[0.04, 200]], am: [0.09, 0.8], vol: 0.25 },
  ],
  vazio: [
    { type: 'bandpass', hz: 320, q: 7, lfo: [[0.03, 140], [0.11, 40]], am: [0.05, 0.7], vol: 1.4 },
    { type: 'bandpass', hz: 900, q: 9, lfo: [[0.045, 300]], am: [0.07, 0.8], vol: 0.5 },
  ],
  ceu: [
    { type: 'highpass', hz: 6000, q: 0.7, lfo: [[0.06, 1500]], am: [0.08, 0.6], vol: 0.35 },
    { type: 'bandpass', hz: 1500, q: 4, lfo: [[0.04, 500]], am: [0.05, 0.7], vol: 0.25 },
  ],
  chuva: [
    { type: 'highpass', hz: 4200, q: 0.6, am: [0.1, 0.2], vol: 0.8 },
    { crackle: true, type: 'bandpass', hz: 2500, q: 0.8, vol: 0.5 },
    { type: 'lowpass', hz: 600, q: 0.8, am: [0.05, 0.5], vol: 0.6 },
  ],
  maquinas: [
    { tone: 'sawtooth', hz: 55, lp: 240, am: [0.5, 0.25], vol: 0.25 },
    { tone: 'sine', hz: 120, am: [0.3, 0.3], vol: 0.2 },
    { type: 'bandpass', hz: 2000, q: 3, lfo: [[0.1, 600]], am: [3.1, 0.7], vol: 0.25 },
  ],
  // a plateia do Coliseu: o rugido das vozes (as vogais em faixas que vão e vêm) e o burburinho, em ondas
  torcida: [
    { type: 'bandpass', hz: 560, q: 1.1, lfo: [[0.07, 140], [0.23, 60]], am: [0.09, 0.5], am2: [3.1, 0.3], vol: 1 },
    { type: 'bandpass', hz: 1500, q: 1.4, lfo: [[0.11, 420], [0.43, 160]], am: [0.13, 0.55], am2: [4.3, 0.35], vol: 0.6 },
    { type: 'bandpass', hz: 3000, q: 2, lfo: [[0.17, 600]], am: [0.19, 0.7], am2: [5.7, 0.45], vol: 0.22 },
  ],
};
const MUSIC_AMB_LEVEL = 0.05;
// volume de cada peça da bateria (medido: caixa, chimbal e prato à altura do bumbo)
const MUSIC_DRUM_VOL = { s: 2, S: 1.9, h: 3, o: 2, c: 2.5, r: 2, p: 2.5, j: 2, d: 0.8, m: 0.75, y: 1.6, w: 1.3, f: 2, i: 1.5, P: 1.5, z: 1.5, R: 1.6, Z: 2.5, W: 2 };

// uma corda pinçada (Karplus-Strong): ruído que passa e volta por um atraso do tamanho do período, perdendo um pouco
// dos agudos a cada volta; montada uma vez por instrumento e nota (Music.ksBuffer guarda)
function musicPluck(ctx, K, f, seed) {
  const sr = Math.min(ctx.sampleRate, 32000);
  const T = K.t60 * Math.sqrt(220 / f);   // as notas graves soam mais tempo
  const n = Math.floor(sr * Math.min(K.len, Math.max(0.3, T * 0.9)));
  const buf = ctx.createBuffer(1, n, sr);
  const y = buf.getChannelData(0);
  const s = K.damp;
  const D = sr / f - s, Di = Math.floor(D), fr = D - Di;
  const g = Math.pow(10, -3 / (T * f));   // cada volta perde o bastante para sumir 60 dB em T segundos
  const P = Math.max(2, Math.round(sr / f));
  const exc = new Float32Array(P);
  let z = (seed * 7919 + 13) & 0x7fffffff, lp = 0;
  for (let i = 0; i < P; i++) { z = (z * 1103515245 + 12345) & 0x7fffffff; lp += K.bright * (((z / 0x7fffffff) * 2 - 1) - lp); exc[i] = lp; }
  const pp = Math.max(1, Math.round(K.pos * P));
  for (let i = 0; i < n; i++) {
    let v = i < P ? exc[i] - (i >= pp ? exc[i - pp] : 0) : 0;
    const j = i - Di;
    if (j >= 2) v += g * ((1 - fr) * ((1 - s) * y[j] + s * y[j - 1]) + fr * ((1 - s) * y[j - 1] + s * y[j - 2]));
    y[i] = v;
  }
  // tira o desvio (DC), acerta o volume e some no fim
  let px = 0, py = 0, peak = 0;
  for (let i = 0; i < n; i++) { const o = y[i] - px + 0.995 * py; px = y[i]; py = o; y[i] = o; if (Math.abs(o) > peak) peak = Math.abs(o); }
  const k = peak > 0 ? 0.8 / peak : 0, fade = Math.floor(sr * 0.04);
  for (let i = 0; i < n; i++) y[i] *= k * (i > n - fade ? (n - i) / fade : 1);
  return buf;
}

// O tocador: um loop por vez, agendado um pouco à frente (o relógio do áudio é preciso; o setInterval não)
const Music = {
  ctx: null, dest: null, comp: null, verbIn: null, echoIn: null, noiseBuf: null, ambBuf: null, crackBuf: null,
  cache: {}, ks: new Map(), cur: null, timer: 0,
  has(key) { return typeof MUSIC_SONGS !== 'undefined' && MUSIC_HAS(MUSIC_SONGS, key); },
  compiled(key) { if (!this.cache[key]) this.cache[key] = musicCompile(MUSIC_SONGS[key]); return this.cache[key]; },
  // a área da música de um mapa: o campo "music" do mapa ou a região (bioma) dele
  areaOf(map) { return map ? map.music || map.biome || null : null; },
  // a música de uma área: kind = 'mapa', 'luta' ou 'chefe' (sem a de chefe, a de luta; sem a da área, a da vila)
  song(area, kind) {
    const k = kind === 'luta' || kind === 'chefe' ? area + '/' + kind : area;
    if (this.has(k)) return k;
    if (kind === 'chefe' && this.has(area + '/luta')) return area + '/luta';
    return kind === 'mapa' || !kind ? 'vila' : 'vila/luta';
  },
  mapSong(map) { return this.song(this.areaOf(map) || 'vila', 'mapa'); },
  // a música de uma luta: a da área em que se está (ou a pedida em opts.area); contra chefe, a de chefe da região
  // dele (a da arena: a Caçada começa de qualquer lugar)
  battleSong(battle, opts = {}) {
    if (opts.music && this.has(opts.music)) return opts.music;
    const boss = opts.music === 'boss' || (battle && battle.mode === 'boss');
    const here = typeof World !== 'undefined' && World.map ? this.areaOf(World.map) : null;
    const area = opts.area || (boss && battle && battle.biomeId) || here || (battle && battle.biomeId) || 'vila';
    return this.song(area, boss ? 'chefe' : 'luta');
  },

  // cadeia de efeitos (uma vez por contexto): compressor, reverb de sala e eco que pula de um lado para o outro
  setup(ctx, dest) {
    if (this.ctx === ctx) return;
    this.ctx = ctx;
    this.dest = dest;
    this.ks = new Map();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.006; comp.release.value = 0.22;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    // o "abafado" (song.lp: a música inteira como ouvida debaixo d'água, com o reverb e o eco; song.lpLfo: o filtro vai e
    // vem devagar, como ondas): dois filtros em série, para cortar de verdade os agudos
    this.lpfs = [ctx.createBiquadFilter(), ctx.createBiquadFilter()];
    let lpIn = comp;
    for (const f of this.lpfs) { f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.6; lpIn.connect(f); lpIn = f; }
    lpIn.connect(this.master);
    this.master.connect(dest);
    this.comp = comp;
    // reverb: resposta gerada (ruído que some em ~2,8 s e perde os agudos com o tempo, como numa sala de pedra)
    const len = Math.floor(ctx.sampleRate * 2.8), pre = Math.floor(ctx.sampleRate * 0.012);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let seed = ch ? 12345 : 54321, lp = 0;
      for (let i = 0; i < len; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const k = i / len;
        lp += (0.8 - 0.62 * k) * (((seed / 0x7fffffff) * 2 - 1) - lp);
        d[i] = i < pre ? 0 : lp * Math.pow(1 - k, 2.3);
      }
      // primeiros reflexos: alguns ecos curtos das paredes
      for (const [ms, a] of [[17, 0.5], [29, 0.35], [41, 0.3], [57, 0.22]]) d[Math.floor(ctx.sampleRate * (ms + ch * 4) / 1000)] += a;
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    this.verbIn = ctx.createGain();
    this.verbIn.connect(verb);
    const vOut = ctx.createGain(); vOut.gain.value = 0.9;
    verb.connect(vOut); vOut.connect(comp);
    // eco pingue-pongue: o primeiro na esquerda, o segundo na direita...
    this.echoIn = ctx.createGain();
    this.delays = [ctx.createDelay(2), ctx.createDelay(2)];
    this.fbs = [ctx.createGain(), ctx.createGain()];
    const lps = [ctx.createBiquadFilter(), ctx.createBiquadFilter()];
    for (let i = 0; i < 2; i++) {
      lps[i].type = 'lowpass'; lps[i].frequency.value = 2600;
      this.fbs[i].gain.value = 0.32;
      this.delays[i].connect(lps[i]); lps[i].connect(this.fbs[i]); this.fbs[i].connect(this.delays[1 - i]);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { pan.pan.value = i ? 0.7 : -0.7; lps[i].connect(pan); pan.connect(comp); } else lps[i].connect(comp);
    }
    this.echoIn.connect(this.delays[0]);
    // ruídos (reaproveitados): o da bateria (1 s), o da ambiência (mais longo, para não se perceber a volta) e os estalos
    const noise = (secs, seed0) => {
      const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * secs), ctx.sampleRate);
      const d = b.getChannelData(0);
      let s = seed0;
      for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x7fffffff) * 2 - 1; }
      return b;
    };
    this.noiseBuf = noise(1, 777);
    this.ambBuf = noise(4.37, 4242);
    const cb = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 3.3), ctx.sampleRate);
    const cd = cb.getChannelData(0);
    let s = 99;
    const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    for (let i = 0; i < cd.length; i += Math.floor(ctx.sampleRate * (0.01 + rnd() * 0.07))) {
      const a = 0.2 + rnd() * 0.8, w = 2 + Math.floor(rnd() * 40);
      for (let j = 0; j < w && i + j < cd.length; j++) cd[i + j] += (rnd() * 2 - 1) * a * (1 - j / w);
    }
    this.crackBuf = cb;
  },

  // uma saída por parte: os filtros do instrumento (passa-alta, passa-baixa, saturação), o lado e o quanto vai para o
  // reverb e o eco
  lane(p, out, verbSend, echoSend, nodes) {
    const ctx = this.ctx, I = MUSIC_INST[p.inst] || {};
    const input = ctx.createGain();
    nodes.push(input);
    let node = input;
    const add = (n) => { node.connect(n); node = n; nodes.push(n); };
    if (I.hp) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = I.hp; f.Q.value = 0.7; add(f); }
    if (I.lp && !I.lpEnv) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = I.lp; f.Q.value = I.q || 0.7; add(f); }
    if (I.dist) {
      const sh = ctx.createWaveShaper(), k = I.dist, c = new Float32Array(1024);
      for (let i = 0; i < c.length; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
      sh.curve = c;
      add(sh);
    }
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { pan.pan.value = p.pan || 0; add(pan); }
    node.connect(out); node.connect(verbSend);
    if (p.echo !== false) node.connect(echoSend);
    return input;
  },

  // o som do lugar por baixo da música (toca enquanto a música toca)
  ambience(type, vol, out, t0, nodes, srcs) {
    const L = MUSIC_AMB[type], ctx = this.ctx;
    if (!L) return;
    const bus = ctx.createGain();
    bus.gain.value = MUSIC_AMB_LEVEL * vol;
    bus.connect(out);
    nodes.push(bus);
    const lfo = (hz, depth, param) => {
      const o = ctx.createOscillator(); o.frequency.value = hz;
      const g = ctx.createGain(); g.gain.value = depth;
      o.connect(g); g.connect(param); o.start(t0); srcs.push(o); nodes.push(g);
    };
    // modulação de volume: o ganho fica em (1 - fundura/2) e o oscilador soma ± fundura/2
    const am = (spec, node) => {
      if (!spec) return node;
      const g = ctx.createGain(); g.gain.value = 1 - spec[1] / 2;
      lfo(spec[0], spec[1] / 2, g.gain);
      node.connect(g); nodes.push(g);
      return g;
    };
    L.forEach((ly, i) => {
      let src;
      if (ly.tone) { src = ctx.createOscillator(); src.type = ly.tone; src.frequency.value = ly.hz; }
      else { src = ctx.createBufferSource(); src.buffer = ly.crackle ? this.crackBuf : this.ambBuf; src.loop = true; }
      let node = src;
      if (!ly.tone || ly.lp) {
        const f = ctx.createBiquadFilter();
        f.type = ly.tone ? 'lowpass' : ly.type; f.frequency.value = ly.tone ? ly.lp : ly.hz; f.Q.value = ly.q || 0.7;
        for (const [hz, depth] of ly.lfo || []) lfo(hz, depth, f.frequency);
        node.connect(f); node = f; nodes.push(f);
      }
      node = am(ly.am, node);
      node = am(ly.am2, node);
      const g = ctx.createGain(); g.gain.value = ly.vol;
      node.connect(g); g.connect(bus); nodes.push(g);
      if (src.start && !ly.tone) src.start(t0, (i * 1.37) % 3); else src.start(t0);
      srcs.push(src);
    });
  },

  play(ctx, dest, key) {
    this.stop();
    if (!this.has(key)) return;
    this.setup(ctx, dest);
    const song = MUSIC_SONGS[key];
    const comp = this.compiled(key);
    const spb = 60 / song.bpm;
    const nodes = [], srcs = [];
    // saída da música (o volume dela e o fim suave na troca)
    const out = ctx.createGain();
    out.gain.value = song.gain != null ? song.gain : 1;
    out.connect(this.comp);
    const verbSend = ctx.createGain(); verbSend.gain.value = song.reverb != null ? song.reverb : 0.18; verbSend.connect(this.verbIn);
    const echoSend = ctx.createGain(); echoSend.gain.value = song.echo || 0; echoSend.connect(this.echoIn);
    for (const d of this.delays) d.delayTime.setValueAtTime(Math.min(1.9, (song.echoBeats || 0.75) * spb), ctx.currentTime);
    for (const f of this.fbs) f.gain.setValueAtTime(song.echoFb != null ? song.echoFb : 0.32, ctx.currentTime);
    nodes.push(out, verbSend, echoSend);
    const lanes = (song.parts || []).map((p) => this.lane(p, out, verbSend, echoSend, nodes));
    const drums = ctx.createGain();
    drums.gain.value = song.drumVol != null ? song.drumVol : 1;
    drums.connect(out);
    const dv = ctx.createGain(); dv.gain.value = 0.25; drums.connect(dv); dv.connect(verbSend);
    nodes.push(drums, dv);
    const t0 = ctx.currentTime + 0.12;
    for (const f of this.lpfs) { f.frequency.cancelScheduledValues(ctx.currentTime); f.frequency.setTargetAtTime(song.lp || 20000, ctx.currentTime, 0.12); }
    if (song.lpLfo) {
      const o = ctx.createOscillator(); o.frequency.value = song.lpLfo[0];
      const g = ctx.createGain(); g.gain.value = song.lpLfo[1];
      o.connect(g); for (const f of this.lpfs) g.connect(f.frequency);
      o.start(t0); srcs.push(o); nodes.push(g);
    }
    if (song.amb) this.ambience(song.amb, song.ambVol != null ? song.ambVol : 1, out, t0, nodes, srcs);
    this.cur = { key, song, comp, spb, out, lanes, drums, nodes, srcs, t0, i: 0 };
    this.timer = setInterval(() => this.tick(), 90);
    this.tick();
  },
  stop() {
    clearInterval(this.timer);
    this.timer = 0;
    const c = this.cur;
    this.cur = null;
    if (!c || !this.ctx) return;
    const t = this.ctx.currentTime;
    c.out.gain.cancelScheduledValues(t);
    c.out.gain.setValueAtTime(c.out.gain.value, t);
    c.out.gain.linearRampToValueAtTime(0.0001, t + 0.35);
    for (const s of c.srcs) { try { s.stop(t + 0.4); } catch (e) { /* já parou */ } }
    setTimeout(() => { for (const n of c.nodes.concat(c.srcs)) { try { n.disconnect(); } catch (e) { /* já desligado */ } } }, 2600);
    // as cordas montadas ficam para a próxima música, mas só as mais recentes
    while (this.ks.size > 64) this.ks.delete(this.ks.keys().next().value);
  },
  // toca um evento no tempo t (segundos do contexto)
  fire(c, ev, t) {
    if (ev.drum) this.drum(ev.drum, t, ev.vel, c.drums, ev.midi, c.spb, ev.d * c.spb);
    else this.voice(c.song.parts[ev.part].inst, ev.midi, t, ev.d * c.spb, ev.vel, c.lanes[ev.part], c.song.parts[ev.part]);
  },
  tick() {
    const c = this.cur, ctx = this.ctx;
    if (!c || !ctx) return;
    const now = ctx.currentTime;
    // parada (aba escondida, música desligada): quando voltar, continua do ponto em que estava
    if (ctx.state !== 'running' || (typeof Settings !== 'undefined' && !Settings.v.music)) { if (c.pausedAt == null) c.pausedAt = now; return; }
    if (c.pausedAt != null) { c.t0 += now - c.pausedAt; c.pausedAt = null; }
    const evs = c.comp.events;
    // ficou muito para trás (aba escondida muito tempo): recomeça do começo do loop (a introdução não volta)
    if (evs[c.i] && c.t0 + evs[c.i].t * c.spb < now - 1) { c.i = c.comp.loopStart; c.t0 = now + 0.05 - c.comp.introBeats * c.spb; }
    const ahead = now + 0.4;
    for (let guard = 0; guard < 3000; guard++) {
      const ev = evs[c.i];
      if (!ev) break;
      const t = c.t0 + ev.t * c.spb;
      if (t > ahead) break;
      if (t >= now - 0.02) this.fire(c, ev, t);
      c.i++;
      if (c.i >= evs.length) { c.i = c.comp.loopStart; c.t0 += c.comp.loopBeats * c.spb; }
    }
  },
  // agenda de uma vez `seconds` segundos da música num contexto (OfflineAudioContext: a prévia das músicas em
  // tools/musicas.html e a medição de volume)
  renderTo(ctx, dest, key, seconds) {
    this.ctx = null;
    this.play(ctx, dest, key);
    clearInterval(this.timer);
    this.timer = 0;
    const c = this.cur;
    c.t0 = 0.05;
    for (let k = 0; k < c.comp.events.length; k++) {
      const ev = c.comp.events[k];
      if (c.t0 + ev.t * c.spb > seconds) break;
      this.fire(c, ev, c.t0 + ev.t * c.spb);
    }
    const loopDur = c.comp.loopBeats * c.spb;
    for (let n = 1; loopDur > 0 && c.t0 + c.comp.introBeats * c.spb + n * loopDur < seconds; n++) {
      for (let k = c.comp.loopStart; k < c.comp.events.length; k++) {
        const ev = c.comp.events[k], t = c.t0 + ev.t * c.spb + n * loopDur;
        if (t > seconds) break;
        this.fire(c, ev, t);
      }
    }
    for (const s of c.srcs) s.stop(seconds);
    this.cur = null;
  },
  hz: (n) => 440 * Math.pow(2, (n - 69) / 12),
  // a corda pinçada de uma nota (montada uma vez e guardada; as mais antigas saem)
  ksBuffer(name, I, midi) {
    const key = name + ':' + midi;
    let buf = this.ks.get(key);
    if (buf) { this.ks.delete(key); this.ks.set(key, buf); return buf; }
    buf = musicPluck(this.ctx, I.ks, this.hz(midi), midi + name.length * 131);
    this.ks.set(key, buf);
    if (this.ks.size > 160) this.ks.delete(this.ks.keys().next().value);
    return buf;
  },
  // uma nota (ou várias juntas) de um instrumento
  voice(name, midis, t, dur, vel, dest, part) {
    const I = MUSIC_INST[name], ctx = this.ctx;
    if (!I || !dest) return;
    const per = 1 / Math.sqrt(midis.length);
    if (I.ks) {
      for (const midi of midis) {
        const buf = this.ksBuffer(name, I, midi);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.setValueAtTime(I.vol * vel * per, t);
        let stopAt = t + buf.duration + 0.02;
        if (!I.ks.ring) {
          // a corda é abafada quando a nota acaba
          const end = t + Math.max(0.06, dur * (part && part.legato != null ? part.legato : 1));
          const r = I.env ? I.env[3] : 0.1;
          if (end < stopAt) { g.gain.setTargetAtTime(0.0001, end, r); stopAt = Math.min(stopAt, end + r * 6); }
        }
        src.connect(g); g.connect(dest);
        src.start(t); src.stop(stopAt);
      }
      return;
    }
    const [a, d, sus, r] = I.env;
    const legato = part && part.legato != null ? part.legato : sus > 0 ? 0.92 : 1;
    const len = Math.max(a + 0.02, dur * legato);
    const end = t + len;
    const stopAt = end + r * 4 + 0.05;
    for (const midi of midis) {
      const f = this.hz(midi);
      const g = ctx.createGain();
      const peak = I.vol * vel * per;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      if (sus < 1) g.gain.setTargetAtTime(Math.max(0.0001, peak * sus), t + a, d);
      g.gain.setTargetAtTime(0.0001, end, r);
      g.connect(dest);
      let head = g;
      // tremolo: o volume balança (cordas em tremolo, vibrafone)
      if (I.trem) {
        const tg = ctx.createGain(); tg.gain.value = 1 - I.trem[1] / 2;
        const lfo = ctx.createOscillator(); lfo.frequency.value = I.trem[0];
        const lg = ctx.createGain(); lg.gain.value = I.trem[1] / 2;
        lfo.connect(lg); lg.connect(tg.gain); lfo.start(t); lfo.stop(stopAt);
        tg.connect(head); head = tg;
      }
      // filtro que abre a cada nota (o sopro dos metais, o arco das cordas curtas)
      if (I.lpEnv) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.Q.value = I.q || 0.7;
        const [pk, dk, rise] = I.lpEnv, top = Math.min(16000, pk * (0.7 + 0.3 * Math.min(1.4, vel)));
        if (rise) { lp.frequency.setValueAtTime(I.lp * 0.6, t); lp.frequency.linearRampToValueAtTime(top, t + rise); lp.frequency.setTargetAtTime(I.lp, t + rise, dk); }
        else { lp.frequency.setValueAtTime(top, t); lp.frequency.setTargetAtTime(I.lp, t + 0.005, dk); }
        lp.connect(head); head = lp;
      }
      // a vogal (coro, palheta): os formantes acompanham a nota, como quem canta agudo abre a vogal
      if (I.form) {
        const fin = ctx.createGain();
        I.form.forEach(([hz, q, gv], i) => {
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.max(hz, f * (1.1 + i * 1.05)); bp.Q.value = q;
          const fg = ctx.createGain(); fg.gain.value = gv;
          fin.connect(bp); bp.connect(fg); fg.connect(head);
        });
        head = fin;
      }
      let lfoG = null;
      if (I.vib) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = I.vib[0];
        lfoG = ctx.createGain();
        lfoG.gain.setValueAtTime(0, t);
        lfoG.gain.linearRampToValueAtTime(I.vib[1], t + (I.vib[2] || 0) + 0.12);
        lfo.connect(lfoG);
        lfo.start(t);
        lfo.stop(stopAt);
      }
      for (const [type, ratio, mix, det, dk, dl] of I.osc) {
        const o = ctx.createOscillator();
        o.type = type;
        const fq = f * ratio;
        if (I.sweep) { o.frequency.setValueAtTime(fq * I.sweep[0], t); o.frequency.exponentialRampToValueAtTime(fq, t + I.sweep[1]); }
        else o.frequency.setValueAtTime(fq, t);
        if (det || I.scoop) {
          o.detune.setValueAtTime((det || 0) + (I.scoop ? I.scoop[0] : 0), t);
          if (I.scoop) o.detune.linearRampToValueAtTime(det || 0, t + I.scoop[1]);
        }
        if (lfoG) lfoG.connect(o.detune);
        if (dk != null) {
          const og = ctx.createGain();
          og.gain.setValueAtTime(mix, t);
          og.gain.setTargetAtTime(0.0001, t + a, Math.max(0.01, d * dk));
          o.connect(og); og.connect(head);
        } else if (mix !== 1) { const m = ctx.createGain(); m.gain.value = mix; o.connect(m); m.connect(head); }
        else o.connect(head);
        o.start(t + (dl || 0));
        o.stop(stopAt);
      }
      // sopro durante a nota e o ruído do ataque
      if (I.breath) {
        const src = ctx.createBufferSource(); src.buffer = this.ambBuf; src.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = I.breath[0]; bp.Q.value = I.breath[1];
        const bg = ctx.createGain(); bg.gain.value = I.breath[2];
        src.connect(bp); bp.connect(bg); bg.connect(head);
        src.start(t, (midi * 0.173) % 4); src.stop(stopAt);
      }
      if (I.chiff) this.noise(t, I.chiff[2], 'bandpass', I.chiff[0], peak * I.chiff[1] * 4, dest, 1);
    }
  },
  // uma batida (ruído do buffer e osciladores curtos)
  noise(t, dur, type, freq, vol, dest, q, attack) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
    const g = ctx.createGain();
    if (attack) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); }
    else g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (attack || 0) + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, ((t * 7.31) % 0.8));
    src.stop(t + (attack || 0) + dur + 0.02);
    return f;
  },
  // um tom que cai de f0 para f1 em `fall` segundos (o corpo dos tambores) e some em `dur`
  tone(t, dur, type, f0, f1, vol, dest, fall) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + (fall || dur));
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  },
  // som de metal (pratos, bigorna): osciladores quadrados em razões fora da série harmônica, filtrados no agudo
  metal(t, dur, base, ratios, vol, dest, hp, bp) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f1 = ctx.createBiquadFilter(); f1.type = 'highpass'; f1.frequency.value = hp;
    let last = f1;
    if (bp) { const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = bp; f2.Q.value = 0.8; f1.connect(f2); last = f2; }
    last.connect(g); g.connect(dest);
    for (const r of ratios) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = base * r;
      o.connect(f1); o.start(t); o.stop(t + dur + 0.02);
    }
  },
  drum(p, t, v, dest, midi, spb, dur) {
    const ctx = this.ctx;
    v *= MUSIC_DRUM_VOL[p] || 1;
    switch (p) {
      case 'k': this.tone(t, 0.34, 'sine', 165, 46, 0.72 * v, dest, 0.07); this.noise(t, 0.01, 'highpass', 3000, 0.16 * v, dest); break;
      case 's': this.noise(t, 0.17, 'bandpass', 2100, 0.36 * v, dest, 0.8); this.noise(t, 0.11, 'highpass', 5200, 0.12 * v, dest); this.tone(t, 0.09, 'triangle', 200, 165, 0.2 * v, dest); break;
      case 'S': {
        // rufo da caixa militar: toques rápidos (mão direita e esquerda) pelo passo inteiro; em fila, viram o rufar
        const len = dur || 0.1, n = Math.max(2, Math.round(len / 0.021));
        for (let i = 0; i < n; i++) {
          const tt = t + i * len / n, a = 0.17 * v * (i % 2 ? 0.82 : 1);
          this.noise(tt, 0.05, 'bandpass', 2600, a, dest, 0.9);
          this.noise(tt, 0.03, 'highpass', 6000, a * 0.45, dest);
        }
        break;
      }
      case 'h': this.noise(t, 0.04, 'highpass', 8000, 0.1 * v, dest); break;
      case 'o': this.noise(t, 0.3, 'highpass', 7000, 0.09 * v, dest); break;
      case 'c': [0, 0.011, 0.022].forEach((d) => this.noise(t + d, 0.05, 'bandpass', 1300, 0.2 * v, dest, 1.2)); this.noise(t + 0.03, 0.14, 'bandpass', 1200, 0.12 * v, dest, 1); break;
      case 't': this.tone(t, 0.42, 'sine', 120, 78, 0.5 * v, dest, 0.18); this.noise(t, 0.04, 'lowpass', 900, 0.12 * v, dest); break;
      case 'T': this.tone(t, 0.3, 'sine', 196, 140, 0.42 * v, dest, 0.14); this.noise(t, 0.03, 'lowpass', 1400, 0.1 * v, dest); break;
      case 'r': this.noise(t, 0.02, 'bandpass', 2400, 0.22 * v, dest, 4); this.tone(t, 0.02, 'square', 1700, null, 0.05 * v, dest); break;
      case 'p': this.noise(t, 0.05, 'bandpass', 7500, 0.1 * v, dest, 1.5, 0.012); break;
      case 'j': this.noise(t, 0.14, 'bandpass', 9000, 0.12 * v, dest, 3); this.metal(t, 0.12, 2200, [2.6, 3.4, 4.1], 0.02 * v, dest, 6000); break;
      case 'b': this.tone(t, 0.14, 'square', 820, null, 0.05 * v, dest); this.tone(t, 0.14, 'square', 545, null, 0.05 * v, dest); break;
      case 'n': this.tone(t, 0.2, 'sine', 98, 72, 0.45 * v, dest, 0.08); this.noise(t, 0.035, 'lowpass', 1300, 0.16 * v, dest); break;
      case 'd': this.tone(t, 0.95, 'sine', 82, 50, 0.85 * v, dest, 0.1); this.tone(t, 0.3, 'triangle', 160, 98, 0.32 * v, dest, 0.12); this.noise(t, 0.06, 'lowpass', 700, 0.3 * v, dest); break;
      case 'm': {
        // tímpano afinado: o tom principal e os modos da pele, mais o golpe da baqueta
        const f = this.hz(midi || 43);
        this.tone(t, 1.4, 'sine', f * 1.03, f, 0.62 * v, dest, 0.1);
        this.tone(t, 0.8, 'sine', f * 1.5, null, 0.2 * v, dest);
        this.tone(t, 0.5, 'sine', f * 1.98, null, 0.12 * v, dest);
        this.noise(t, 0.09, 'lowpass', 500, 0.22 * v, dest);
        break;
      }
      case 'y': this.metal(t, 1.8, 205, [1, 1.483, 1.932, 2.546, 2.63, 3.897], 0.06 * v, dest, 6500, 9500); this.noise(t, 1.5, 'highpass', 5200, 0.1 * v, dest); this.noise(t, 0.08, 'bandpass', 3000, 0.12 * v, dest, 0.8); break;
      case 'G': {
        // gongo (tam-tam): a baqueta, os parciais graves fora da série harmônica que somem devagar (escorregando um pouco
        // para baixo) e o chiado que cresce depois do golpe
        const f = 62;
        for (const [r, a, d] of [[1, 0.5, 4.2], [1.52, 0.42, 3.8], [2.13, 0.36, 3.3], [2.61, 0.3, 2.9], [3.35, 0.24, 2.5], [4.17, 0.18, 2.1], [5.43, 0.13, 1.7], [6.9, 0.09, 1.3]]) {
          this.tone(t, d, 'sine', f * r * 1.025, f * r, a * 0.3 * v, dest, 0.4);
        }
        this.tone(t, 0.6, 'sine', 95, 50, 0.45 * v, dest, 0.25);
        this.noise(t, 0.12, 'lowpass', 420, 0.5 * v, dest);
        const src = ctx.createBufferSource(); src.buffer = this.ambBuf; src.loop = true;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
        bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(2600, t + 0.5); bp.frequency.exponentialRampToValueAtTime(1200, t + 3.5);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * v, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.8);
        src.connect(bp); bp.connect(g); g.connect(dest); src.start(t, (t * 2.3) % 3); src.stop(t + 3.9);
        break;
      }
      case 'K': this.tone(t, 0.9, 'sine', 120, 42, 0.85 * v, dest, 0.12); this.noise(t, 0.012, 'highpass', 2500, 0.12 * v, dest); break;
      case 'R': {
        // subida (riser): o chiado e um tom que sobem por 4 tempos até o golpe seguinte
        const len = 4 * (spb || 0.5);
        const src = ctx.createBufferSource(); src.buffer = this.ambBuf; src.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.6;
        f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(8000, t + len);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2 * v, t + len); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.03);
        src.connect(f); f.connect(g); g.connect(dest); src.start(t, (t * 1.3) % 3); src.stop(t + len + 0.05);
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + len);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
        const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.03 * v, t + len); og.gain.linearRampToValueAtTime(0.0001, t + len + 0.03);
        o.connect(lp); lp.connect(og); og.connect(dest); o.start(t); o.stop(t + len + 0.05);
        break;
      }
      case 'Z':
        // falha eletrônica: três estalos quadrados em alturas sorteadas (sempre as mesmas para o mesmo instante)
        for (let i = 0; i < 3; i++) this.tone(t + i * 0.03, 0.025, 'square', 300 + 2400 * musicHash(Math.round(t * 100), i, 7), null, 0.05 * v, dest);
        break;
      case 'H':
        // coração batendo: os dois baques (tum-tum)
        this.tone(t, 0.25, 'sine', 70, 45, 0.7 * v, dest, 0.08); this.tone(t + 0.16, 0.22, 'sine', 62, 42, 0.5 * v, dest, 0.08);
        break;
      case 'W': {
        // sussurro: um chiado com a vogal que muda, que vem e vai
        const len = 1.4;
        const src = ctx.createBufferSource(); src.buffer = this.ambBuf; src.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6;
        f.frequency.setValueAtTime(1800, t); f.frequency.linearRampToValueAtTime(2600, t + len * 0.4); f.frequency.linearRampToValueAtTime(1400, t + len);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12 * v, t + 0.25); g.gain.linearRampToValueAtTime(0.06 * v, t + 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        src.connect(f); f.connect(g); g.connect(dest); src.start(t, (t * 2.9) % 3); src.stop(t + len + 0.05);
        break;
      }
      case 'e': {
        // prato ao contrário: o chiado sobe por 2 tempos e corta (chega no golpe seguinte)
        const len = 2 * (spb || 0.5);
        const src = ctx.createBufferSource(); src.buffer = this.ambBuf; src.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.setValueAtTime(2500, t); f.frequency.exponentialRampToValueAtTime(7000, t + len);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22 * v, t + len); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.02);
        src.connect(f); f.connect(g); g.connect(dest); src.start(t, (t * 3.1) % 3); src.stop(t + len + 0.05);
        break;
      }
      case 'l': { const f = this.hz(midi || 96); this.tone(t, 0.7, 'sine', f, null, 0.07 * v, dest); this.tone(t, 0.25, 'sine', f * 2.76, null, 0.025 * v, dest); break; }
      case 'w': { const f = this.hz(midi || 84); this.tone(t, 0.11, 'sine', f * 0.55, f * 1.15, 0.13 * v, dest, 0.045); this.tone(t, 0.05, 'sine', f * 2.2, f * 2.6, 0.02 * v, dest, 0.03); break; }
      case 'u': this.tone(t, 0.16, 'sine', 85, 250, 0.28 * v, dest, 0.1); this.tone(t + 0.07, 0.1, 'sine', 140, 320, 0.12 * v, dest, 0.06); break;
      case 'a': this.metal(t, 0.55, 1240, [1, 1.47, 2.21, 2.95], 0.05 * v, dest, 900, 2600); this.noise(t, 0.03, 'highpass', 2500, 0.2 * v, dest); this.tone(t, 0.4, 'triangle', 1240 * 0.5, null, 0.05 * v, dest); break;
      case 'f': {
        // sapo: um coaxar grave em pulsos rápidos
        for (let i = 0; i < 5; i++) {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(118 - i * 4, t + i * 0.032);
          const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 3;
          const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + i * 0.032); g.gain.linearRampToValueAtTime(0.13 * v, t + i * 0.032 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.032 + 0.028);
          o.connect(bp); bp.connect(g); g.connect(dest); o.start(t + i * 0.032); o.stop(t + i * 0.032 + 0.035);
        }
        break;
      }
      case 'i': for (let i = 0; i < 3; i++) this.tone(t + i * 0.026, 0.014, 'sine', 4300, null, 0.03 * v, dest); break;
      case 'P': {
        // pássaro: dois ou três assobios curtos que sobem e descem
        const f = 2400 + 900 * (midi || 0);
        this.tone(t, 0.07, 'sine', f, f * 1.45, 0.05 * v, dest, 0.06);
        this.tone(t + 0.09, 0.06, 'sine', f * 1.3, f * 0.9, 0.04 * v, dest, 0.05);
        this.tone(t + 0.17, 0.09, 'sine', f * 1.1, f * 1.6, 0.035 * v, dest, 0.08);
        break;
      }
      case 'v': {
        const src = ctx.createBufferSource(); src.buffer = this.ambBuf; src.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5;
        f.frequency.setValueAtTime(380, t); f.frequency.exponentialRampToValueAtTime(1500, t + 0.6); f.frequency.exponentialRampToValueAtTime(500, t + 1.3);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * v, t + 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
        src.connect(f); f.connect(g); g.connect(dest); src.start(t, (t * 1.7) % 3); src.stop(t + 1.45);
        break;
      }
      case 'q': this.noise(t, 0.18, 'highpass', 1500, 0.2 * v, dest); this.noise(t, 1.1, 'bandpass', 380, 0.3 * v, dest, 0.7, 0.02); this.noise(t + 0.05, 2.4, 'lowpass', 150, 0.6 * v, dest, 0.7, 0.15); break;
      case 'z': this.tone(t, 0.07, 'square', 1500, 260, 0.06 * v, dest); this.noise(t, 0.05, 'highpass', 4000, 0.06 * v, dest); break;
      default: break;
    }
  },
};
