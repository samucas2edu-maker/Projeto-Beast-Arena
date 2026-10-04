'use strict';
// =============================================================
// Músicas do jogo (v0.37, só na tela). Pedido do dono do jogo: cada região
// tem três músicas — a do mapa, a da luta normal e a da luta contra chefe —
// e a vila inicial ganhou uma música nova. Nada de arquivo de áudio: cada
// música é uma partitura curta em texto (MUSIC_SONGS, js/songs.js) tocada
// em loop por este sequenciador, com instrumentos sintetizados no WebAudio.
//
// Partitura (partes com "notes"): um compasso entre barras "|"; dentro do
// compasso, as notas em partes iguais (8 = colcheias, 16 = semicolcheias,
// 12 = tercinas, 4 = semínimas...). "c5" é a nota (c d e f g a b, com # ou
// b, e a oitava: c4 = dó central), "c5+e5" toca as duas juntas, "." é
// pausa, "-" segura a nota anterior (também de um compasso para o outro)
// e "^" no fim acentua.
// Acordes ("chords"): um por compasso (Dm, F, Bb7, C/E, Am7, Gsus4, E5...)
// ou dois na metade do compasso, separados por vírgula (Dm,C).
// O baixo ("bass") e o arpejo ("arp") saem dos acordes: padrões por
// compasso (vários compassos separados por "|" se revezam). Baixo: R a
// tônica (ou a nota do baixo em C/E), 3 a terça e 5 a quinta do acorde,
// 8 a oitava, b2 2 b3 4 b5 b6 6 b7 7 9 os intervalos e L5/L4/L8/Lb7/L6 os de
// baixo. Arpejo: 1 a 9 as notas do acorde de baixo para cima (depois das
// notas do acorde, as mesmas uma oitava acima) e x o acorde inteiro.
// "pad": o acorde segurado. Bateria ("drums"): uma linha por peça, 16
// passos por compasso de 4 tempos (x toca, X forte, g fraco, . nada):
// k bumbo, s caixa, h chimbal, o chimbal aberto, c palma, t/T tons,
// r aro, p chocalho, b sino, m tímpano, z faísca e y prato.
// Na mesma música, toda parte e toda linha de bateria se repetem até
// fechar o número de compassos dos acordes (o teste confere as contas).
// =============================================================

const MUSIC_NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const MUSIC_ROOT = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const MUSIC_QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dim: [0, 3, 6], dim7: [0, 3, 6, 9],
  aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7], 5: [0, 7, 12], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], 6: [0, 4, 7, 9],
  m6: [0, 3, 7, 9], m7b5: [0, 3, 6, 10], '7sus4': [0, 5, 7, 10], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14],
  b5: [0, 4, 6], mb6: [0, 3, 8],
};
const MUSIC_DEG = { R: 0, b2: 1, 2: 2, b3: 3, 4: 5, b5: 6, b6: 8, 6: 9, b7: 10, 7: 11, 8: 12, 9: 14, L5: -5, L4: -7, L8: -12, Lb7: -2, L6: -3, Lb6: -4, L7: -1 };
const MUSIC_DRUMS = 'kshoctTrpbmzy';
const MUSIC_SPLITS = [1, 2, 3, 4, 6, 8, 12, 16, 24];
const MUSIC_HAS = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// "c5" -> número MIDI (60 = dó central, c4); null se não for nota
function musicNote(tok) {
  const m = /^([a-g])(#|b)?(-?\d)$/.exec(tok);
  return m ? 12 * (Number(m[3]) + 1) + MUSIC_NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) : null;
}
// "C/E", "Dm7", "Bbmaj7"... -> { root, iv: intervalos, bass } (null se não for acorde)
function musicChord(tok) {
  const m = /^([A-G](?:#|b)?)([a-z0-9]*)(?:\/([A-G](?:#|b)?))?$/.exec(tok);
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

// Monta a música: os eventos de um loop inteiro, em tempos (batidas), ordenados. Erros de escrita vão em errors
// (o teste confere que nenhuma música tem erro); a parte com erro fica de fora.
function musicCompile(song) {
  const errors = [];
  const bpb = song.meter || 4;
  const steps = bpb * 4;
  // acordes: [{ at, len, ch }] por compasso
  const chordBars = String(song.chords || '').split('|').join(' ').trim().split(/\s+/).filter(Boolean).map((tok, i) => {
    const halves = tok.split(',');
    return halves.map((h, j) => {
      const ch = musicChord(h);
      if (!ch) errors.push('acorde ' + (i + 1) + ': "' + h + '"');
      return { at: j * bpb / halves.length, len: bpb / halves.length, ch: ch || musicChord('C') };
    });
  });
  const bars = chordBars.length;
  if (!bars) errors.push('sem acordes');
  const chordAt = (bar, pos) => { const list = chordBars[bar % bars]; let c = list[0]; for (const x of list) if (pos + 1e-6 >= x.at) c = x; return c.ch; };
  const events = [];
  const parts = song.parts || [];
  parts.forEach((p, pi) => {
    if (!MUSIC_HAS(MUSIC_INST, p.inst)) { errors.push('parte ' + (pi + 1) + ': instrumento "' + p.inst + '"'); return; }
    const vel = p.vol != null ? p.vol : 1;
    if (p.notes != null || p.bass != null || p.arp != null) {
      const kind = p.notes != null ? 'notes' : p.bass != null ? 'bass' : 'arp';
      const lane = musicBars(p[kind]);
      if (!lane.length) { errors.push('parte ' + (pi + 1) + ': vazia'); return; }
      if (kind === 'notes' && bars % lane.length) errors.push('parte ' + (pi + 1) + ': ' + lane.length + ' compassos não fecham com ' + bars + ' acordes');
      let last = null;
      for (let bar = 0; bar < bars; bar++) {
        const toks = lane[bar % lane.length];
        const n = toks.length, d = bpb / n;
        // compasso com um número estranho de notas é quase sempre erro de contagem (7 ou 9 colcheias)
        if (bar < lane.length && !MUSIC_SPLITS.includes(n)) errors.push('parte ' + (pi + 1) + ', compasso ' + (bar + 1) + ': ' + n + ' notas (use 1, 2, 3, 4, 6, 8, 12, 16 ou 24)');
        toks.forEach((raw, k) => {
          const t = bar * bpb + k * d;
          if (raw === '-') { if (last) last.d += d; return; }
          if (raw === '.') { last = null; return; }
          const acc = raw.endsWith('^');
          const tok = acc ? raw.slice(0, -1) : raw;
          let midi = [];
          if (kind === 'notes') {
            for (const x of tok.split('+')) { const m = musicNote(x); if (m == null) errors.push('parte ' + (pi + 1) + ', compasso ' + (bar % lane.length + 1) + ': nota "' + x + '"'); else midi.push(m); }
          } else {
            const ch = chordAt(bar, k * d);
            if (kind === 'bass') {
              const g = musicDegree(tok, ch);
              if (g == null) errors.push('parte ' + (pi + 1) + ': grau "' + tok + '"');
              else midi.push(12 * ((p.oct != null ? p.oct : 2) + 1) + ch.bass + g);
            } else {
              const v = musicVoicing(ch, p.oct != null ? p.oct : 4);
              if (tok === 'x') midi = v.slice(0, ch.iv.filter((x) => x < 12).length);
              else if (/^[1-9]$/.test(tok)) midi.push(v[Number(tok) - 1]);
              else errors.push('parte ' + (pi + 1) + ': nota do arpejo "' + tok + '"');
            }
          }
          if (!midi.length) { last = null; return; }
          last = { t, d, part: pi, midi, vel: vel * (acc ? 1.3 : 1) };
          events.push(last);
        });
      }
    } else if (p.pad) {
      const voices = p.voices || 3;
      for (let bar = 0; bar < bars; bar++) {
        for (const c of chordBars[bar]) {
          const v = musicVoicing(c.ch, p.oct != null ? p.oct : 4);
          events.push({ t: bar * bpb + c.at, d: c.len, part: pi, midi: v.slice(0, voices), vel });
        }
      }
    } else errors.push('parte ' + (pi + 1) + ': sem notes, bass, arp nem pad');
  });
  // bateria
  for (const [piece, raw] of Object.entries(song.drums || {})) {
    if (!MUSIC_DRUMS.includes(piece) || piece.length !== 1) { errors.push('bateria: peça "' + piece + '"'); continue; }
    const lane = String(raw).replace(/[\s|]/g, '');
    if (!lane.length || lane.length % steps || /[^xXg.]/.test(lane)) { errors.push('bateria ' + piece + ': ' + lane.length + ' passos (de ' + steps + ' em ' + steps + ', só x X g .)'); continue; }
    if ((bars * steps) % lane.length) errors.push('bateria ' + piece + ': ' + lane.length / steps + ' compassos não fecham com ' + bars);
    for (let s = 0; s < bars * steps; s++) {
      const c = lane[s % lane.length];
      if (c !== '.') events.push({ t: s / 4, d: 0.25, drum: piece, vel: c === 'X' ? 1.35 : c === 'g' ? 0.5 : 1 });
    }
  }
  // balanço: as colcheias do contratempo (e as semicolcheias de cada metade) atrasam um pouco
  const sw = song.swing || 0, sw16 = song.swing16 || 0;
  if (sw || sw16) for (const e of events) {
    const f = e.t - Math.floor(e.t);
    if (sw && Math.abs(f - 0.5) < 1e-6) e.t += sw;
    else if (sw16 && (Math.abs(f - 0.25) < 1e-6 || Math.abs(f - 0.75) < 1e-6)) e.t += sw16;
  }
  events.sort((a, b) => a.t - b.t);
  return { bpb, bars, beats: bars * bpb, events, errors };
}

// Instrumentos: osc = [forma, razão da frequência, volume, desafinação em cents]; env = [ataque, queda (constante de
// tempo), sustentação 0..1, soltura]; lp = filtro passa-baixa (Hz), lpEnv = [pico do filtro, queda], q = ressonância;
// vib = [Hz, cents, atraso]; vol = volume
const MUSIC_INST = {
  flute: { osc: [['triangle', 1, 1], ['sine', 2, 0.12]], env: [0.04, 0.3, 0.8, 0.12], vib: [5.2, 14, 0.15], vol: 0.2 },
  ocarina: { osc: [['sine', 1, 1], ['triangle', 1, 0.35], ['sine', 2, 0.07]], env: [0.03, 0.25, 0.85, 0.1], vib: [5.5, 12, 0.14], vol: 0.24 },
  whistle: { osc: [['sine', 1, 1], ['sine', 3, 0.04]], env: [0.05, 0.3, 0.8, 0.12], vib: [6, 18, 0.1], vol: 0.18 },
  pluck: { osc: [['triangle', 1, 1], ['square', 1, 0.06]], env: [0.004, 0.18, 0, 0.08], vol: 0.24 },
  guitar: { osc: [['triangle', 1, 1], ['sawtooth', 1, 0.14]], env: [0.004, 0.32, 0, 0.12], lp: 2600, vol: 0.2 },
  harp: { osc: [['sine', 1, 1], ['triangle', 2, 0.16]], env: [0.003, 0.55, 0, 0.3], vol: 0.2 },
  bell: { osc: [['sine', 1, 1], ['sine', 2.76, 0.3], ['sine', 5.4, 0.08]], env: [0.002, 0.7, 0, 0.5], vol: 0.15 },
  celesta: { osc: [['sine', 1, 1], ['sine', 4, 0.18]], env: [0.002, 0.4, 0, 0.3], vol: 0.18 },
  marimba: { osc: [['sine', 1, 1], ['sine', 4, 0.2]], env: [0.002, 0.16, 0, 0.08], vol: 0.26 },
  steel: { osc: [['triangle', 1, 1], ['sine', 2, 0.3], ['sine', 3.01, 0.05]], env: [0.003, 0.28, 0.08, 0.14], vol: 0.2 },
  chip: { osc: [['square', 1, 1]], env: [0.005, 0.12, 0.6, 0.05], vol: 0.07 },
  chip2: { osc: [['square', 1, 1, -7], ['square', 1, 1, 7]], env: [0.005, 0.15, 0.6, 0.06], vol: 0.045 },
  lead: { osc: [['square', 1, 1], ['sawtooth', 1, 0.4, 8]], env: [0.01, 0.2, 0.7, 0.08], lp: 3000, vib: [6, 12, 0.18], vol: 0.065 },
  brass: { osc: [['sawtooth', 1, 1], ['sawtooth', 1, 0.6, 7]], env: [0.03, 0.4, 0.75, 0.1], lp: 1300, lpEnv: [3200, 0.18], vol: 0.1 },
  horn: { osc: [['sawtooth', 1, 1], ['triangle', 1, 0.8]], env: [0.06, 0.5, 0.8, 0.15], lp: 900, lpEnv: [1900, 0.25], vol: 0.12 },
  strings: { osc: [['sawtooth', 1, 1, -7], ['sawtooth', 1, 1, 7]], env: [0.12, 0.6, 0.85, 0.3], lp: 2200, vib: [5, 10, 0.3], vol: 0.06 },
  organ: { osc: [['square', 1, 0.6], ['sine', 2, 0.5], ['sine', 0.5, 0.4]], env: [0.01, 0.4, 0.9, 0.08], lp: 2400, vol: 0.085 },
  choir: { osc: [['triangle', 1, 1, -5], ['triangle', 1, 1, 5], ['sine', 2, 0.15]], env: [0.18, 0.8, 0.9, 0.4], lp: 1800, vib: [4.5, 16, 0.2], vol: 0.1 },
  pad: { osc: [['sawtooth', 1, 1, -9], ['sawtooth', 1, 1, 9]], env: [0.35, 1.2, 0.9, 0.6], lp: 900, vol: 0.045 },
  warmpad: { osc: [['triangle', 1, 1, -6], ['triangle', 1, 1, 6]], env: [0.3, 1, 0.9, 0.5], vol: 0.08 },
  darkpad: { osc: [['sawtooth', 1, 1, -12], ['sawtooth', 1, 1, 12], ['sine', 0.5, 0.5]], env: [0.6, 1.6, 0.9, 0.8], lp: 520, vol: 0.06 },
  synth: { osc: [['sawtooth', 1, 1]], env: [0.005, 0.15, 0.5, 0.06], lp: 700, lpEnv: [4200, 0.09], q: 6, vol: 0.08 },
  bass: { osc: [['triangle', 1, 1], ['sine', 0.5, 0.3]], env: [0.006, 0.25, 0.7, 0.06], vol: 0.34 },
  pick: { osc: [['triangle', 1, 1], ['square', 1, 0.05]], env: [0.004, 0.2, 0.25, 0.05], vol: 0.34 },
  bassSaw: { osc: [['sawtooth', 1, 1], ['square', 0.5, 0.4]], env: [0.006, 0.2, 0.6, 0.05], lp: 520, lpEnv: [1500, 0.08], vol: 0.15 },
  sub: { osc: [['sine', 1, 1]], env: [0.01, 0.4, 0.85, 0.08], vol: 0.4 },
  drone: { osc: [['sawtooth', 1, 1, -4], ['sine', 0.5, 0.8]], env: [0.8, 2, 0.9, 1], lp: 380, vol: 0.09 },
};

// O tocador: um loop por vez, agendado um pouco à frente (o relógio do áudio é preciso; o setInterval não)
const Music = {
  ctx: null, dest: null, comp: null, verbIn: null, echoIn: null, delay: null, fb: null, noiseBuf: null,
  cache: {}, cur: null, timer: 0,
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

  // cadeia de efeitos (uma vez por contexto): compressor, reverb e eco
  setup(ctx, dest) {
    if (this.ctx === ctx) return;
    this.ctx = ctx;
    this.dest = dest;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.006; comp.release.value = 0.22;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    comp.connect(this.master);
    this.master.connect(dest);
    this.comp = comp;
    // reverb: resposta gerada (ruído que some em ~2,4 s)
    const len = Math.floor(ctx.sampleRate * 2.4);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let seed = ch ? 12345 : 54321;
      for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = ((seed / 0x7fffffff) * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    this.verbIn = ctx.createGain();
    this.verbIn.connect(verb);
    const vOut = ctx.createGain(); vOut.gain.value = 0.9;
    verb.connect(vOut); vOut.connect(comp);
    // eco
    this.delay = ctx.createDelay(2);
    this.fb = ctx.createGain(); this.fb.gain.value = 0.32;
    const eLp = ctx.createBiquadFilter(); eLp.type = 'lowpass'; eLp.frequency.value = 2600;
    this.echoIn = ctx.createGain();
    this.echoIn.connect(this.delay); this.delay.connect(eLp); eLp.connect(this.fb); this.fb.connect(this.delay); eLp.connect(comp);
    // ruído (bateria): 1 s, reaproveitado
    const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    let s = 777;
    for (let i = 0; i < nd.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; nd[i] = (s / 0x7fffffff) * 2 - 1; }
    this.noiseBuf = nb;
  },

  play(ctx, dest, key) {
    this.stop();
    if (!this.has(key)) return;
    this.setup(ctx, dest);
    const song = MUSIC_SONGS[key];
    const comp = this.compiled(key);
    const spb = 60 / song.bpm;
    // saída da música (o volume dela e o fim suave na troca) e uma saída por parte (volume, lado, reverb e eco)
    const out = ctx.createGain();
    out.gain.value = song.gain != null ? song.gain : 1;
    out.connect(this.comp);
    const verbSend = ctx.createGain(); verbSend.gain.value = song.reverb != null ? song.reverb : 0.18; verbSend.connect(this.verbIn);
    const echoSend = ctx.createGain(); echoSend.gain.value = song.echo || 0; echoSend.connect(this.echoIn);
    this.delay.delayTime.setValueAtTime(Math.min(1.9, (song.echoBeats || 0.75) * spb), ctx.currentTime);
    this.fb.gain.setValueAtTime(song.echoFb != null ? song.echoFb : 0.32, ctx.currentTime);
    const lanes = (song.parts || []).map((p) => {
      const g = ctx.createGain();
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { pan.pan.value = p.pan || 0; g.connect(pan); pan.connect(out); pan.connect(verbSend); if (p.echo !== false) pan.connect(echoSend); }
      else { g.connect(out); g.connect(verbSend); }
      return g;
    });
    const drums = ctx.createGain();
    drums.gain.value = song.drumVol != null ? song.drumVol : 1;
    drums.connect(out);
    const dv = ctx.createGain(); dv.gain.value = 0.25; drums.connect(dv); dv.connect(verbSend);
    this.cur = { key, song, comp, spb, out, lanes, drums, nodes: [out, verbSend, echoSend, drums, dv].concat(lanes), t0: ctx.currentTime + 0.12, i: 0 };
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
    setTimeout(() => { for (const n of c.nodes) { try { n.disconnect(); } catch (e) { /* já desligado */ } } }, 2600);
  },
  tick() {
    const c = this.cur, ctx = this.ctx;
    if (!c || !ctx) return;
    const now = ctx.currentTime;
    const loopDur = c.comp.beats * c.spb;
    // parada (aba escondida, música desligada): quando voltar, continua do ponto em que estava
    if (ctx.state !== 'running' || (typeof Settings !== 'undefined' && !Settings.v.music)) { if (c.pausedAt == null) c.pausedAt = now; return; }
    if (c.pausedAt != null) { c.t0 += now - c.pausedAt; c.pausedAt = null; }
    // ficou para trás (aba escondida muito tempo): pula os loops inteiros
    while (c.t0 + loopDur < now - 0.1) c.t0 += loopDur;
    const ahead = now + 0.4;
    for (let guard = 0; guard < 2000; guard++) {
      const ev = c.comp.events[c.i];
      if (!ev) break;
      const t = c.t0 + ev.t * c.spb;
      if (t > ahead) break;
      if (t >= now - 0.02) {
        if (ev.drum) this.drum(ev.drum, t, ev.vel, c.drums);
        else this.voice(c.song.parts[ev.part].inst, ev.midi, t, ev.d * c.spb, ev.vel, c.lanes[ev.part], c.song.parts[ev.part]);
      }
      c.i++;
      if (c.i >= c.comp.events.length) { c.i = 0; c.t0 += loopDur; }
    }
  },
  // agenda de uma vez `seconds` segundos da música num contexto (OfflineAudioContext: a prévia das músicas em
  // tools/musicas.html e a medição de volume dos testes)
  renderTo(ctx, dest, key, seconds) {
    this.play(ctx, dest, key);
    clearInterval(this.timer);
    this.timer = 0;
    const c = this.cur;
    const loopDur = c.comp.beats * c.spb;
    c.t0 = 0.05;
    for (let loop = 0; c.t0 + loop * loopDur < seconds; loop++) {
      for (const ev of c.comp.events) {
        const t = c.t0 + loop * loopDur + ev.t * c.spb;
        if (t > seconds) break;
        if (ev.drum) this.drum(ev.drum, t, ev.vel, c.drums);
        else this.voice(c.song.parts[ev.part].inst, ev.midi, t, ev.d * c.spb, ev.vel, c.lanes[ev.part], c.song.parts[ev.part]);
      }
    }
    this.cur = null;
  },
  hz: (n) => 440 * Math.pow(2, (n - 69) / 12),
  // uma nota (ou várias juntas) de um instrumento
  voice(name, midis, t, dur, vel, dest, part) {
    const I = MUSIC_INST[name], ctx = this.ctx;
    if (!I || !dest) return;
    const [a, d, sus, r] = I.env;
    const legato = part && part.legato != null ? part.legato : I.env[2] > 0 ? 0.92 : 1;
    const len = Math.max(a + 0.02, dur * legato);
    const end = t + len;
    const stopAt = end + r * 4 + 0.05;
    const per = 1 / Math.sqrt(midis.length);
    for (const midi of midis) {
      const f = this.hz(midi);
      const g = ctx.createGain();
      const peak = I.vol * vel * per;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      if (sus < 1) g.gain.setTargetAtTime(Math.max(0.0001, peak * sus), t + a, d);
      g.gain.setTargetAtTime(0.0001, end, r);
      let node = g;
      if (I.lp) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = I.q || 0.7;
        if (I.lpEnv) { lp.frequency.setValueAtTime(I.lpEnv[0], t); lp.frequency.setTargetAtTime(I.lp, t + 0.005, I.lpEnv[1]); }
        else lp.frequency.setValueAtTime(I.lp, t);
        lp.connect(g);
        node = lp;
      }
      g.connect(dest);
      let lfo = null, lfoG = null;
      if (I.vib) {
        lfo = ctx.createOscillator();
        lfo.frequency.value = I.vib[0];
        lfoG = ctx.createGain();
        lfoG.gain.setValueAtTime(0, t);
        lfoG.gain.linearRampToValueAtTime(I.vib[1], t + (I.vib[2] || 0) + 0.12);
        lfo.connect(lfoG);
        lfo.start(t);
        lfo.stop(stopAt);
      }
      for (const [type, ratio, mix, det] of I.osc) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(f * ratio, t);
        if (det) o.detune.setValueAtTime(det, t);
        if (lfoG) lfoG.connect(o.detune);
        if (mix !== 1) { const m = ctx.createGain(); m.gain.value = mix; o.connect(m); m.connect(node); }
        else o.connect(node);
        o.start(t);
        o.stop(stopAt);
      }
    }
  },
  // uma batida (ruído do buffer e osciladores curtos)
  noise(t, dur, type, freq, vol, dest, q) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, ((t * 7.31) % 0.8));
    src.stop(t + dur + 0.02);
  },
  tone(t, dur, type, f0, f1, vol, dest) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  },
  drum(p, t, v, dest) {
    switch (p) {
      case 'k': this.tone(t, 0.16, 'sine', 150, 42, 0.62 * v, dest); this.noise(t, 0.012, 'lowpass', 900, 0.12 * v, dest); break;
      case 's': this.noise(t, 0.13, 'bandpass', 1900, 0.32 * v, dest, 0.7); this.tone(t, 0.07, 'triangle', 200, 140, 0.16 * v, dest); break;
      case 'h': this.noise(t, 0.035, 'highpass', 7600, 0.11 * v, dest); break;
      case 'o': this.noise(t, 0.2, 'highpass', 6800, 0.1 * v, dest); break;
      case 'c': [0, 0.011, 0.022].forEach((d) => this.noise(t + d, 0.06, 'bandpass', 1300, 0.22 * v, dest, 1.2)); break;
      case 't': this.tone(t, 0.24, 'sine', 140, 82, 0.42 * v, dest); break;
      case 'T': this.tone(t, 0.18, 'sine', 230, 150, 0.36 * v, dest); break;
      case 'r': this.noise(t, 0.02, 'bandpass', 2400, 0.22 * v, dest, 4); this.tone(t, 0.02, 'square', 1700, null, 0.05 * v, dest); break;
      case 'p': this.noise(t, 0.05, 'highpass', 9000, 0.07 * v, dest); break;
      case 'b': this.tone(t, 0.12, 'square', 820, null, 0.05 * v, dest); this.tone(t, 0.12, 'square', 545, null, 0.05 * v, dest); break;
      case 'm': this.tone(t, 0.7, 'sine', 82, 64, 0.5 * v, dest); this.noise(t, 0.1, 'lowpass', 280, 0.25 * v, dest); break;
      case 'z': this.tone(t, 0.07, 'square', 1500, 260, 0.06 * v, dest); break;
      case 'y': this.noise(t, 1.1, 'highpass', 4800, 0.12 * v, dest); break;
      default: break;
    }
  },
};
