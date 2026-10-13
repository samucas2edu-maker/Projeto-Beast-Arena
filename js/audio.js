'use strict';
// =============================================================
// Som e configurações do aparelho.
//  - Settings: preferências deste aparelho (volume, vibração, balões
//    de fala, joystick no mapa). Ficam no localStorage: são só conforto
//    de quem joga, nada que importe para o jogo (o progresso é do servidor).
//  - Sound: efeitos e músicas gerados na hora com WebAudio (chiptune),
//    sem arquivos de áudio. O navegador só libera o som depois do
//    primeiro toque na tela.
// A batalha continua sem som dentro do motor (js/battle.js precisa dar
// o mesmo resultado em qualquer lugar): quem toca os sons é a tela.
// =============================================================

const Settings = {
  KEY: 'beastArena.settings',
  // joystick: ligado desde o começo (v0.31.1); joyPos: onde ele fica no mapa (o centro, em frações da área do
  // mapa; null = no centro do pé da tela, logo acima da aba Diário), escolhido pelo jogador (WorldView.joyEdit)
  // hideOthersTeams (v0.46): não desenhar os monstros que seguem os outros jogadores no mapa; ligado por padrão desde a
  // v0.47.1 (pedido do dono do jogo), também para quem já tinha as preferências guardadas (hideV)
  v: { sfx: 0.7, music: 0.35, vibrate: true, bubbles: true, joystick: true, joyPos: null, joyV: 1, hideOthersTeams: true, hideV: 1 },
  load() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(this.KEY) || '{}'); } catch (e) { /* padrão */ }
    if (!saved || typeof saved !== 'object') saved = {};
    // preferências guardadas antes da v0.31.1 tinham o joystick desligado (era o padrão): passa a vir ligado
    if (saved.joyV !== 1) { delete saved.joystick; delete saved.joyPos; }
    // preferências guardadas antes da v0.47.1 tinham o ocultar desligado (era o padrão): passa a vir ligado
    if (saved.hideV !== 1) delete saved.hideOthersTeams;
    Object.assign(this.v, saved, { joyV: 1, hideV: 1 });
    for (const k of ['sfx', 'music']) this.v[k] = clamp(Number(this.v[k]) || 0, 0, 1);
    const p = this.v.joyPos;
    this.v.joyPos = p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) } : null;
  },
  set(k, val) {
    this.v[k] = val;
    try { localStorage.setItem(this.KEY, JSON.stringify(this.v)); } catch (e) { /* sem armazenamento: vale até fechar */ }
    if (k === 'sfx' || k === 'music') Sound.apply();
    if ((k === 'joystick' || k === 'joyPos') && typeof WorldView !== 'undefined') WorldView.applyJoystick();
  },
};

const Sound = {
  ctx: null, master: null, sfxBus: null, musicBus: null, musicOut: null,
  track: null, want: null, seqTimer: 0, step: 0, nextT: 0, lastPlay: {},

  init() {
    Settings.load();
    // o áudio só pode começar depois de um gesto de quem joga
    const unlock = () => { this.ensure(); if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    // clique em qualquer botão faz um "blip"
    document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('.btn, .wh-btn, #tabbar button')) this.play('ui'); }, true);
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {});
    });
  },
  ensure() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { this.ctx = new AC(); } catch (e) { return false; }
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain();
    this.musicBus = this.ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    // as músicas das áreas (v0.37, js/music.js) entram um pouco mais altas no mesmo controle de volume
    this.musicOut = this.ctx.createGain();
    this.musicOut.gain.value = 1.4;
    this.musicOut.connect(this.musicBus);
    this.apply();
    if (this.want) this.music(this.want, true);
    return true;
  },
  apply() {
    if (!this.ctx) return;
    this.sfxBus.gain.value = Settings.v.sfx * 0.5;
    this.musicBus.gain.value = Settings.v.music * 0.32;
  },
  vibrate(ms) { if (Settings.v.vibrate && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* ignora */ } } },

  // ---------------- efeitos ----------------
  // nota: frequência de uma nota MIDI
  hz: (n) => 440 * Math.pow(2, (n - 69) / 12),
  tone(freq, t0, dur, o = {}) {
    const c = this.ctx;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
    const v = o.vol != null ? o.vol : 0.3;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + Math.min(0.01, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(o.bus || this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  },
  noise(t0, dur, o = {}) {
    const c = this.ctx;
    const n = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = o.filter || 'lowpass';
    f.frequency.value = o.freq || 1800;
    const g = c.createGain();
    g.gain.value = o.vol != null ? o.vol : 0.35;
    src.connect(f); f.connect(g); g.connect(o.bus || this.sfxBus);
    src.start(t0);
  },
  // name: ui, hit, crit, ko, reaction, win, lose, coin, level, tame, refuse, notify, error, boss, door,
  // mine, chop, dig, cast, splash, whirl; Festival da Pesca: worm, bite, reel, unreel, bobBounce, treasureShow,
  // treasure, fishCatch, fishEscape
  play(name) {
    if (!Settings.v.sfx || !this.ensure() || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // o mesmo som não repete mais que a cada 60 ms (lutas com muitos golpes)
    if (this.lastPlay[name] && now - this.lastPlay[name] < 0.06) return;
    this.lastPlay[name] = now;
    const t = now + 0.005, n = this.hz;
    switch (name) {
      case 'ui': this.tone(1320, t, 0.035, { vol: 0.12 }); break;
      case 'hit': this.noise(t, 0.07, { freq: 1400, vol: 0.28 }); this.tone(160, t, 0.06, { to: 90, vol: 0.2 }); break;
      case 'crit': this.noise(t, 0.1, { freq: 3200, vol: 0.3 }); this.tone(n(88), t, 0.08, { type: 'square', vol: 0.18 }); break;
      case 'ko': this.tone(420, t, 0.4, { to: 70, vol: 0.28 }); this.noise(t + 0.05, 0.2, { freq: 600, vol: 0.2 }); break;
      case 'reaction': [76, 83, 88].forEach((k, i) => this.tone(n(k), t + i * 0.045, 0.09, { type: 'triangle', vol: 0.22 })); break;
      case 'win': [72, 76, 79, 84].forEach((k, i) => this.tone(n(k), t + i * 0.11, i === 3 ? 0.35 : 0.12, { vol: 0.22 })); break;
      case 'lose': [67, 63, 60, 55].forEach((k, i) => this.tone(n(k), t + i * 0.16, 0.2, { type: 'triangle', vol: 0.25 })); break;
      case 'coin': this.tone(n(83), t, 0.07, { vol: 0.18 }); this.tone(n(88), t + 0.07, 0.18, { vol: 0.18 }); break;
      case 'level': [60, 64, 67, 72, 76, 79].forEach((k, i) => this.tone(n(k), t + i * 0.06, 0.1, { vol: 0.18 })); break;
      case 'tame': [79, 83, 86, 91, 95].forEach((k, i) => this.tone(n(k), t + i * 0.07, 0.16, { type: 'triangle', vol: 0.22 })); break;
      case 'refuse': this.tone(180, t, 0.25, { to: 110, type: 'sawtooth', vol: 0.18 }); break;
      case 'notify': this.tone(n(81), t, 0.09, { type: 'triangle', vol: 0.22 }); this.tone(n(88), t + 0.1, 0.16, { type: 'triangle', vol: 0.22 }); break;
      case 'error': this.tone(140, t, 0.16, { type: 'square', vol: 0.14 }); break;
      case 'boss': this.tone(55, t, 0.9, { to: 45, type: 'sawtooth', vol: 0.3 }); [57, 60, 64].forEach((k, i) => this.tone(n(k), t + 0.2 + i * 0.18, 0.3, { type: 'square', vol: 0.14 })); break;
      case 'door': this.noise(t, 0.18, { freq: 900, vol: 0.2 }); this.tone(n(64), t + 0.05, 0.12, { type: 'triangle', vol: 0.14 }); break;
      // profissões: picareta na pedra, machado na madeira, enxada na terra, linha de pesca e peixe saindo da água
      case 'mine': this.noise(t, 0.05, { freq: 3800, filter: 'highpass', vol: 0.2 }); this.tone(n(96), t, 0.07, { type: 'triangle', vol: 0.15 }); this.tone(n(103), t + 0.01, 0.05, { type: 'square', vol: 0.05 }); break;
      case 'chop': this.tone(230, t, 0.08, { to: 120, type: 'triangle', vol: 0.26 }); this.noise(t, 0.06, { freq: 1100, vol: 0.2 }); break;
      case 'dig': this.noise(t, 0.13, { freq: 520, vol: 0.32 }); this.tone(95, t, 0.08, { to: 60, type: 'triangle', vol: 0.16 }); break;
      case 'cast': this.noise(t, 0.2, { freq: 2600, filter: 'highpass', vol: 0.1 }); this.tone(1100, t, 0.18, { to: 380, type: 'triangle', vol: 0.05 }); break;
      case 'splash': this.noise(t, 0.28, { freq: 2200, vol: 0.26 }); this.tone(320, t, 0.12, { to: 130, type: 'triangle', vol: 0.12 }); break;
      // Caçador: o bumerangue zunindo (ida e volta)
      case 'whirl': [0, 0.09, 0.18].forEach((d, i) => this.noise(t + d, 0.06, { freq: 1600 + i * 500, filter: 'bandpass', vol: 0.14 })); break;
      // Festival da Pesca (v0.31): a minhoca achada, a fisgada, o molinete, o quique da barra, o baú e o fim
      case 'worm': this.tone(260, t, 0.16, { to: 820, type: 'triangle', vol: 0.2 }); [79, 84, 88].forEach((k, i) => this.tone(n(k), t + 0.15 + i * 0.06, 0.1, { type: 'square', vol: 0.08 })); break;
      case 'bite': this.tone(n(88), t, 0.07, { type: 'square', vol: 0.14 }); this.tone(n(93), t + 0.08, 0.12, { type: 'square', vol: 0.14 }); this.noise(t + 0.02, 0.22, { freq: 2400, vol: 0.22 }); break;
      case 'reel': this.noise(t, 0.014, { freq: 5200, filter: 'highpass', vol: 0.09 }); this.tone(1900, t, 0.012, { type: 'square', vol: 0.025 }); break;
      case 'unreel': this.tone(420, t, 0.05, { to: 260, type: 'sawtooth', vol: 0.025 }); break;
      case 'bobBounce': this.tone(n(84), t, 0.06, { type: 'triangle', vol: 0.1 }); this.tone(n(91), t + 0.03, 0.05, { type: 'triangle', vol: 0.06 }); break;
      case 'treasureShow': this.tone(480, t, 0.12, { to: 980, type: 'sine', vol: 0.18 }); break;
      case 'treasure': [84, 88, 91, 96, 100].forEach((k, i) => this.tone(n(k), t + i * 0.05, 0.14, { type: 'triangle', vol: 0.16 })); this.noise(t, 0.3, { freq: 7000, filter: 'highpass', vol: 0.05 }); break;
      case 'fishCatch': [72, 76, 79, 84].forEach((k, i) => this.tone(n(k), t + i * 0.07, 0.1, { type: 'square', vol: 0.12 })); [84, 88, 91].forEach((k) => this.tone(n(k), t + 0.3, 0.42, { type: 'triangle', vol: 0.13 })); this.noise(t, 0.2, { freq: 2600, vol: 0.12 }); break;
      case 'fishEscape': this.tone(620, t, 0.45, { to: 110, type: 'sawtooth', vol: 0.12 }); this.noise(t + 0.05, 0.3, { freq: 1200, vol: 0.14 }); break;
      default: break;
    }
  },

  // ---------------- música (sequenciador simples) ----------------
  // cada faixa: andamento, baixo e melodia em notas MIDI por colcheia (0 = pausa)
  TRACKS: {
    title: { bpm: 92, wave: 'triangle', bass: [45, 0, 52, 0, 45, 0, 52, 0, 41, 0, 48, 0, 43, 0, 50, 0],
      mel: [69, 0, 72, 76, 0, 74, 72, 0, 67, 0, 69, 72, 0, 71, 67, 0] },
    world: { bpm: 100, wave: 'triangle', bass: [48, 0, 55, 0, 53, 0, 55, 0, 45, 0, 52, 0, 50, 0, 55, 0],
      mel: [72, 74, 76, 0, 79, 0, 76, 74, 72, 0, 69, 72, 74, 0, 0, 0, 72, 74, 76, 0, 79, 81, 79, 76, 74, 0, 72, 69, 72, 0, 0, 0] },
    battle: { bpm: 148, wave: 'square', bass: [45, 45, 57, 45, 45, 57, 45, 57, 43, 43, 55, 43, 41, 41, 53, 41],
      mel: [69, 0, 72, 69, 76, 0, 74, 72, 67, 0, 71, 67, 74, 0, 72, 71, 69, 0, 72, 69, 76, 0, 79, 76, 77, 76, 74, 72, 71, 0, 0, 0] },
    boss: { bpm: 160, wave: 'sawtooth', bass: [40, 40, 52, 40, 43, 43, 55, 43, 38, 38, 50, 38, 39, 39, 51, 39],
      mel: [64, 0, 67, 0, 70, 69, 67, 0, 62, 0, 65, 0, 69, 67, 65, 64, 64, 0, 67, 0, 71, 70, 67, 0, 63, 0, 66, 0, 70, 0, 0, 0] },
    // Festival da Pesca (v0.31): calipso de verão bem animado — baixo saltitante, melodia de "steel drum" (com a
    // oitava de cima brilhando), acordes no contratempo, bateria leve (bumbo, palma e chimbal) e um cowbell no fim
    // das frases. 16 compassos de 8 colcheias: a parte A (C F G C Am F G C) e a B (F G Em Am Dm G C C)
    festival: { bpm: 152, wave: 'triangle', calypso: true,
      chords: ['C', 'F', 'G', 'C', 'Am', 'F', 'G', 'C', 'F', 'G', 'Em', 'Am', 'Dm', 'G', 'C', 'C'],
      mel: [
        76, 0, 79, 0, 84, 0, 79, 76, 77, 0, 81, 0, 84, 81, 0, 77, 79, 0, 83, 0, 86, 83, 79, 0, 84, 0, 0, 79, 0, 76, 0, 0,
        81, 0, 84, 0, 88, 0, 84, 81, 81, 0, 77, 0, 81, 84, 0, 0, 83, 84, 86, 0, 83, 0, 79, 0, 84, 0, 0, 0, 88, 0, 84, 0,
        72, 74, 77, 0, 81, 0, 77, 0, 74, 76, 79, 0, 83, 0, 79, 0, 76, 0, 79, 83, 0, 79, 76, 0, 81, 0, 79, 0, 76, 0, 72, 0,
        74, 0, 77, 0, 81, 0, 86, 0, 83, 0, 81, 79, 0, 77, 76, 74, 76, 79, 84, 0, 88, 0, 91, 0, 88, 0, 84, 0, 0, 0, 0, 0,
      ] },
  },
  // acordes do calipso: [baixo, notas do acorde (contratempo)]
  CHORDS: { C: [48, [64, 67, 72]], F: [41, [65, 69, 72]], G: [43, [67, 71, 74]], Am: [45, [64, 69, 72]], Em: [40, [64, 67, 71]], Dm: [38, [65, 69, 74]] },
  // um passo (colcheia) do calipso
  calypsoStep(tr, i, t, eighth) {
    const bus = this.musicBus, n = this.hz;
    const k = i % 8, bar = Math.floor(i / 8) % tr.chords.length;
    const [root, tones] = this.CHORDS[tr.chords[bar]];
    const BASS = [0, null, null, 7, 0, null, 7, 12];
    if (BASS[k] != null) this.tone(n(root + BASS[k]), t, eighth * 0.85, { type: 'triangle', vol: 0.36, bus });
    if (k % 2 === 1) for (const q of tones) this.tone(n(q), t, eighth * 0.42, { type: 'square', vol: 0.022, bus });       // acorde no contratempo
    const m = tr.mel[i % tr.mel.length];
    if (m) {
      this.tone(n(m), t, eighth * 0.95, { type: 'triangle', vol: 0.24, bus });     // "steel drum"
      this.tone(n(m + 12), t, eighth * 0.35, { type: 'sine', vol: 0.06, bus });    // brilho da oitava de cima
    }
    if (k === 0 || k === 4) this.tone(150, t, 0.11, { to: 48, type: 'sine', vol: 0.45, bus });                        // bumbo
    if (k === 2 || k === 6) this.noise(t, 0.08, { freq: 1500, filter: 'highpass', vol: 0.11, bus });                   // palma
    if (k % 2 === 1) this.noise(t, 0.025, { freq: 7600, filter: 'highpass', vol: 0.05, bus });                         // chimbal
    if (k === 7 && bar % 2 === 1) this.tone(n(81), t, 0.06, { type: 'square', vol: 0.05, bus });                     // cowbell
  },
  // name: uma música de js/songs.js (a área do mapa, "área/luta", "área/chefe", "title") ou uma das faixas acima
  music(name, force) {
    if (this.want === name && !force) return;
    this.want = name;
    clearInterval(this.seqTimer);
    this.seqTimer = 0;
    this.track = null;
    if (typeof Music !== 'undefined') Music.stop();
    if (!name || !this.ctx) return;
    if (typeof Music !== 'undefined' && Music.has(name)) { Music.play(this.ctx, this.musicOut, name); return; }
    const tr = this.TRACKS[name];
    if (!tr) return;
    this.track = tr;
    this.step = 0;
    this.nextT = this.ctx.currentTime + 0.1;
    // agenda as notas um pouco à frente (o relógio do áudio é preciso; o setInterval não)
    this.seqTimer = setInterval(() => this.schedule(), 100);
    this.schedule();
  },
  schedule() {
    const tr = this.track;
    if (!tr || !this.ctx || this.ctx.state !== 'running' || !Settings.v.music) { if (this.ctx) this.nextT = this.ctx.currentTime + 0.05; return; }
    const eighth = 60 / tr.bpm / 2;
    while (this.nextT < this.ctx.currentTime + 0.35) {
      const i = this.step;
      if (tr.calypso) this.calypsoStep(tr, i, this.nextT, eighth);
      else {
        const b = tr.bass[i % tr.bass.length], m = tr.mel[i % tr.mel.length];
        if (b) this.tone(this.hz(b), this.nextT, eighth * 0.9, { type: 'triangle', vol: 0.34, bus: this.musicBus });
        if (m) this.tone(this.hz(m), this.nextT, eighth * 0.8, { type: tr.wave, vol: tr.wave === 'triangle' ? 0.22 : 0.09, bus: this.musicBus });
        if (tr.bpm > 140 && i % 2 === 0) this.noise(this.nextT, 0.03, { freq: 6000, filter: 'highpass', vol: 0.05, bus: this.musicBus });
      }
      this.nextT += eighth;
      this.step++;
    }
  },
};
