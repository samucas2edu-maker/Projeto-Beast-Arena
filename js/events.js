'use strict';
// =============================================================
// Eventos na tela (v0.31): a lista dos eventos de agora (menu do canto do mapa › Eventos), o menu de cada
// evento (trilha de prêmios grátis e premium, coleção, como jogar) e, no Festival da Pesca, o mini game de
// pesca. Tudo que vale é decidido no servidor (server/events.js): a tela pede, mostra e joga o mini game
// (js/data/events.js) com a semente que o servidor mandou, e devolve só os toques; o servidor joga de novo
// e decide o peixe, o tamanho, a qualidade e os pontos.
// Desde a v0.35 a Caçada aos Soberanos fica na lista para sempre depois de vencer A Verdade (huntCard), com o
// banner do chefe de hoje (HuntArt, js/huntart.js), e abre o painel da caçada (Screens.huntPanel).
// =============================================================

// ---------------- arte do festival (pixel art em canvas pequeno, ampliado por número inteiro) ----------------
const FestivalArt = (() => {
  const P = (ctx, c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const SKY = ['#241a46', '#36205a', '#512a68', '#77346c', '#a8446c', '#d85e66', '#f6875c', '#ffb466', '#ffd98c'];
  const WATER = ['#53407a', '#3f3f7c', '#323b72', '#2a3568', '#232e5c', '#1c2650', '#161f44'];
  const FLAGS = ['#ff5d5d', '#ffd43b', '#43d6d0', '#ff9ed2', '#f4f2ec', '#6dff8b', '#7fa8ff'];
  const icons = new Map();
  // o ícone 16x16 de um peixe (ou da minhoca) como canvas, para desenhar dentro das cenas
  function iconCanvas(ref) {
    let c = icons.get(ref);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    const ctx = c.getContext('2d');
    const px = ItemIcons.pixels(ItemIcons.spec(ref));
    for (let i = 0; i < 256; i++) if (px[i]) { ctx.fillStyle = px[i]; ctx.fillRect(i % 16, Math.floor(i / 16), 1, 1); }
    icons.set(ref, c);
    return c;
  }
  // céu do entardecer em faixas, com pontilhado entre uma faixa e outra
  function sky(ctx, W, top, bottom) {
    const n = SKY.length, bh = (bottom - top) / n;
    for (let y = top; y < bottom; y++) {
      const f = (y - top) / bh, i = Math.min(n - 1, Math.floor(f)), r = f - i;
      for (let x = 0; x < W; x++) {
        const next = i + 1 < n && r > 0.66 && (x + y) % 2 === 0;
        P(ctx, SKY[next ? i + 1 : i], x, y);
      }
    }
  }
  // a cena do festival: lago ao pôr do sol, morros, bandeirinhas, píer com lanterna e o pescador, peixes pulando.
  // o = { horizon (fração da altura), pier, flags, jumpers, bobber: [x, y] }
  function scene(ctx, W, H, t, o = {}) {
    const hz = Math.round(H * (o.horizon || 0.58));
    sky(ctx, W, 0, hz);
    // estrelas piscando no alto
    for (let i = 0; i < 14; i++) {
      const x = (i * 37 + 11) % W, y = (i * 13 + 3) % Math.max(4, Math.round(hz * 0.4));
      if (Math.sin(t * 2.3 + i * 1.7) > 0.2) P(ctx, i % 3 ? '#fff6d8' : '#ffd98c', x, y);
    }
    // sol se pondo
    const sx = Math.round(W * 0.64), sr = Math.max(6, Math.round(H * 0.15));
    for (let y = -sr; y <= 0; y++) for (let x = -sr; x <= sr; x++) {
      const d = Math.hypot(x, y);
      if (d <= sr) P(ctx, d > sr - 1.2 ? '#ffcf7a' : '#ffe9a8', sx + x, hz + y);
      else if (d <= sr + 2 && (x + y) % 2 === 0) P(ctx, '#ffb466', sx + x, hz + y);
    }
    // morros ao longe (duas camadas)
    for (let x = 0; x < W; x++) {
      const h1 = 3 + 3 * Math.sin(x * 0.06 + 1) + 2 * Math.sin(x * 0.17), h2 = 1.5 + 2 * Math.sin(x * 0.09 + 3) + Math.sin(x * 0.31);
      for (let y = hz - Math.round(h1 + 3); y < hz; y++) P(ctx, '#4a2a5c', x, y);
      for (let y = hz - Math.round(h2 + 1); y < hz; y++) P(ctx, '#2f1d44', x, y);
    }
    // água em faixas, com o reflexo do sol tremendo e marolas
    const nW = WATER.length;
    for (let y = hz; y < H; y++) {
      const i = Math.min(nW - 1, Math.floor((y - hz) / Math.max(1, (H - hz) / nW)));
      P(ctx, WATER[i], 0, y, W, 1);
      const depth = (y - hz) / Math.max(1, H - hz);
      const half = Math.round(sr * (1 - depth * 0.55));
      const sh = Math.sin(t * 3 + y * 1.3);
      for (let x = sx - half; x <= sx + half; x += 2) if (Math.sin(x * 0.9 + y * 2.1 + t * 4) > 0.15 - sh * 0.2) P(ctx, depth < 0.3 ? '#ffe9a8' : '#ffcf7a', x + (y % 2), y, 1 + (y % 3 === 0 ? 1 : 0), 1);
    }
    for (let k = 0; k < 7; k++) {
      const y = hz + 3 + ((k * 7) % Math.max(4, H - hz - 4)), x = ((k * 47 + t * (6 + k)) % (W + 20)) - 10;
      P(ctx, 'rgba(200,220,255,0.35)', x, y, 4 + (k % 3), 1);
    }
    // peixes do festival pulando (arco e respingos)
    if (o.jumpers !== false) {
      const list = ['fish:koi', 'fish:lambari', 'fish:truta', 'fish:arraia', 'fish:leviata'];
      for (let j = 0; j < 2; j++) {
        const per = 3.4 + j * 1.3, ph = ((t + j * 1.7) % per) / per;
        if (ph > 0.45) continue;
        const k = ph / 0.45, x0 = Math.round(W * 0.36), jx = ((Math.floor((t + j * 1.7) / per) * 53 + j * 71) % Math.max(10, W - x0 - 24)) + x0, jy = hz + 6 - Math.sin(k * Math.PI) * (H * 0.32);
        const ic = iconCanvas(list[(Math.floor((t + j * 1.7) / per) + j) % list.length]);
        ctx.save();
        ctx.translate(Math.round(jx + (k - 0.5) * 18), Math.round(jy));
        if (k > 0.5) ctx.scale(1, -1);
        ctx.drawImage(ic, -8, -8);
        ctx.restore();
        if (k < 0.15 || k > 0.85) for (let s = 0; s < 6; s++) P(ctx, '#e6f7ff', jx + (k < 0.5 ? -9 : 9) + (s - 3) * 1.5, hz + 4 - Math.abs(s - 2.5) * 0.8 - (s % 2), 1, 1);
      }
    }
    // píer de madeira com a lanterna e o pescador sentado na ponta
    if (o.pier !== false) {
      const py = H - Math.round(H * 0.24), pw = Math.round(W * 0.3);
      for (let x = 0; x < pw; x++) { P(ctx, x % 6 === 0 ? '#5a3a1e' : '#8a5a32', x, py); P(ctx, '#6e4524', x, py + 1); P(ctx, '#4a2e16', x, py + 2); }
      for (let x = 4; x < pw; x += 12) for (let y = py + 3; y < H; y++) P(ctx, y % 4 ? '#4a2e16' : '#3a2412', x, y, 2, 1);
      // lanterna no poste
      const lx = pw - 4, ly = py - 12;
      for (let y = ly; y < py; y++) P(ctx, '#3a2412', lx, y);
      const fl = 0.75 + 0.25 * Math.sin(t * 9) * Math.sin(t * 5.3);
      ctx.globalAlpha = 0.25 * fl;
      for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= 16) P(ctx, '#ffd98c', lx + x, ly + y);
      ctx.globalAlpha = 1;
      P(ctx, '#2a1a0e', lx - 1, ly - 2, 3, 1); P(ctx, '#ffcf5a', lx - 1, ly - 1, 3, 3); P(ctx, '#fff3c4', lx, ly, 1, 1);
      // pescador de chapéu (silhueta contra o pôr do sol) e a vara com a linha até a boia
      const fx = pw - 12, fy = py - 1;
      const S = '#1a1226';
      P(ctx, S, fx, fy - 7, 4, 6); P(ctx, S, fx + 1, fy - 10, 3, 3); P(ctx, S, fx - 1, fy - 11, 6, 1); P(ctx, S, fx + 1, fy - 13, 3, 2);
      P(ctx, S, fx + 3, fy - 1, 4, 1); P(ctx, S, fx + 6, fy, 1, 3);
      const rx = fx + 4, ry = fy - 6, tipx = rx + 13, tipy = ry - 9;
      for (let i = 0; i <= 13; i++) P(ctx, '#3a2a1a', rx + i, ry - Math.round(i * 9 / 13));
      const bx = o.bobber ? o.bobber[0] : Math.round(W * 0.5), by = o.bobber ? o.bobber[1] : hz + 7 + Math.round(Math.sin(t * 2.4));
      for (let i = 1; i < 16; i++) { const k = i / 16; P(ctx, 'rgba(240,240,230,0.55)', tipx + (bx - tipx) * k, tipy + (by - tipy) * k + Math.sin(k * Math.PI) * 3); }
      P(ctx, '#ff4a4a', bx - 1, by - 2, 2, 2); P(ctx, '#f4f2ec', bx - 1, by, 2, 1);
      if (Math.sin(t * 2.4) > 0.6) { P(ctx, 'rgba(230,246,255,0.6)', bx - 3, by + 1, 1, 1); P(ctx, 'rgba(230,246,255,0.6)', bx + 2, by + 1, 1, 1); }
    }
    // bandeirinhas de festa juninha balançando
    if (o.flags !== false) {
      const sag = Math.max(4, Math.round(H * 0.1));
      const lineY = (x) => 2 + sag * Math.sin(Math.PI * x / W);
      for (let x = 0; x < W; x++) P(ctx, '#2a1a0e', x, lineY(x));
      for (let i = 0, x = 3; x < W - 4; i++, x += 9) {
        const y0 = Math.round(lineY(x + 2)) + 1, sw = Math.round(Math.sin(t * 2.2 + i * 0.8));
        const c = FLAGS[i % FLAGS.length];
        for (let r = 0; r < 5; r++) for (let q = r; q < 5 - r; q++) P(ctx, c, x + q + (r > 2 ? sw : 0), y0 + r);
      }
    }
  }
  // título com as letras ondulando (fonte de pixel do jogo)
  function waveTitle(ctx, text, cx, y, t, scale, color, outline) {
    const w = PixelFont.measure(text, scale);
    let x = cx - Math.round(w / 2);
    let i = 0;
    for (const ch of text) {
      const dy = Math.round(Math.sin(t * 4 + i * 0.6) * scale);
      PixelFont.draw(ctx, ch, x, y + dy, color, { scale, outline, shadow: null });
      x += PixelFont.measure(ch, scale) + scale;
      i++;
    }
  }
  return { P, scene, iconCanvas, waveTitle, FLAGS };
})();

// ---------------- canvas animado que preenche a largura (ampliação inteira) ----------------
// a escala sai de baseW (a largura de referência da cena) e a largura do desenho cresce até preencher a caixa;
// draw(ctx, t, W, H) desenha na largura de agora
function festivalCanvas(baseW, baseH, draw, opts = {}) {
  const c = el('canvas', { class: 'fest-canvas', width: String(baseW), height: String(baseH) });
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  let raf = 0;
  const t0 = performance.now();
  const fit = () => {
    if (!c.isConnected && c.dataset.on) { window.removeEventListener('resize', fit); return; }
    const box = c.parentElement;
    if (!box) return;
    if (!c.dataset.on) { c.dataset.on = '1'; window.addEventListener('resize', fit); }
    const avail = Math.max(baseW, box.clientWidth || baseW);
    const s = Math.max(1, Math.min(opts.maxScale || 6, Math.floor(avail / baseW)));
    const W = Math.max(baseW, Math.floor(avail / s));
    if (c.width !== W) { c.width = W; ctx.imageSmoothingEnabled = false; }
    c.style.width = W * s + 'px';
    c.style.height = baseH * s + 'px';
    draw(ctx, (performance.now() - t0) / 1000, c.width, c.height);
  };
  const loop = (now) => {
    if (!c.isConnected) { cancelAnimationFrame(raf); return; }
    raf = requestAnimationFrame(loop);
    draw(ctx, (now - t0) / 1000, c.width, c.height);
  };
  requestAnimationFrame(() => { fit(); if (!opts.still) raf = requestAnimationFrame(loop); });
  c.fit = fit;
  return c;
}

Object.assign(Screens, {
  // ---------------- lista de eventos (menu do canto do mapa › Eventos) ----------------
  events() {
    if (!Game.s) return Game.continueGame();
    Screens.current = 'events';
    Screens.topbar();
    Tips.maybe('eventos');
    Sound.music('festival');
    // o "?" do cabeçalho fala também da Caçada aos Soberanos quando ela está na lista (depois de vencer A Verdade):
    // começa pela lista que o jogo já tem e é refeito se a que chegou agora mudou
    const huntIn = (evs) => (evs || []).some((e) => e.kind === 'cacada');
    const headOf = (hunt) => UI.screenHead('Eventos', { hint: hunt
      ? 'A Caçada aos Soberanos fica aqui todo dia, com o chefe de hoje. Os eventos com data marcada têm a sua trilha de prêmios (grátis e premium) e algo especial para fazer.'
      : 'Eventos com data marcada: cada um tem a sua trilha de prêmios (grátis e premium) e algo especial para fazer.' });
    const hunt = huntIn(Game.events), head = headOf(hunt);
    const list = el('div', { class: 'ev-list' }, el('p', { class: 'muted' }, 'Carregando os eventos...'));
    UI.setScreen(el('div', { class: 'narrow-screen' }, [
      head,
      list,
      el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [Screens.backToWorld()]),
    ]));
    Game.load(async () => {
      const r = await Game.cmd('events.list');
      Game.events = r.events;
      if (WorldView.refreshEventsBadge) WorldView.refreshEventsBadge();
      if (Screens.current !== 'events') return;
      list.innerHTML = '';
      if (huntIn(r.events) !== hunt) {
        // a explicação aberta fica logo depois do cabeçalho (UI.hint): sai junto
        const open = head.nextElementSibling;
        if (open && open.classList.contains('hint-text')) open.remove();
        head.replaceWith(headOf(!hunt));
      }
      if (!r.events.length) { list.appendChild(el('div', { class: 'panel muted' }, 'Nenhum evento agora. Fique de olho: eles voltam!')); return; }
      for (const ev of r.events) list.appendChild(ev.kind === 'cacada' ? Screens.huntCard(ev) : Screens.eventCard(ev));
    });
  },
  // a Caçada aos Soberanos (v0.35): fica na lista para sempre depois de vencer A Verdade, em primeiro, com o banner do
  // chefe de hoje (o mesmo para todos; quem sorteia é o servidor) e abre o painel da caçada. Desde a v0.49.1 (pedido do
  // dono do jogo: "a caçada ao soberano deveria ser pela aba eventos, clicando em um botão e sendo teleportado para o
  // lugar") o botão "Ir para a Caçada" leva direto até a área da caçada
  huntCard(ev) {
    const h = ev.hunt, boss = h.boss, now = Date.now();
    const art = festivalCanvas(160, 88, (ctx, t, W, H) => HuntArt.banner(ctx, W, H, t, h), { maxScale: 4 });
    const open = () => Screens.huntPanel();
    // o botão não abre o painel do cartão por baixo
    const btn = (text, fn) => el('button', { class: 'btn small gold', onclick: (e) => { e.stopPropagation(); fn(); } }, text);
    const card = el('div', { class: 'ev-card hunt-card' + (h.done ? ' done' : ''), role: 'button', tabindex: '0', 'aria-label': ev.name + ': ' + boss.name, onclick: open,
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } }, [
      el('div', { class: 'ev-card-art' }, art),
      el('div', { class: 'ev-card-body' }, [
        el('div', { class: 'ev-card-top' }, [
          el('b', null, ev.name),
          el('span', { class: 'chip' + (h.done ? ' ev-done' : ' ev-live') }, (h.done ? 'feita hoje · outro chefe em ' : 'troca em ') + fmtLeft(h.resetsAt - now)),
        ]),
        el('span', { class: 'small muted' }, ev.desc),
        el('div', { class: 'ev-card-stats' }, [
          el('span', { class: 'chip' }, 'Hoje: ' + boss.name),
          el('span', { class: 'chip' }, (boss.type === 'global' ? 'Boss Global' : 'Soberano') + ' · de ' + boss.mapName),
          h.done ? null : el('span', { class: 'chip' }, [UI.itemIcon('energy', 16), ' ' + h.energy + ' por tentativa']),
          h.done ? null : el('span', { class: 'chip ev-claim' }, h.here ? 'Você está no ' + (h.area ? h.area.name : 'Campo da Caçada') : 'Para caçar hoje'),
        ]),
        h.done ? null : el('div', { class: 'btn-row hunt-card-go' }, [h.here ? btn('Caçar', open) : btn('Ir para a Caçada', () => Game.huntGo())]),
      ]),
    ]);
    requestAnimationFrame(() => art.fit && art.fit());
    return card;
  },
  eventCard(ev) {
    const now = Date.now();
    const art = festivalCanvas(160, 44, (ctx, t, W, H) => FestivalArt.scene(ctx, W, H, t, { horizon: 0.62, jumpers: ev.active }), { maxScale: 4, still: !ev.active });
    const open = () => (ev.active ? Screens.event(ev.id) : UI.toast(ev.name + ' começa em ' + fmtLeft(ev.start - now) + '.', 'ok'));
    const card = el('div', { class: 'ev-card' + (ev.active ? '' : ' soon'), role: 'button', tabindex: '0', onclick: open, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } }, [
      el('div', { class: 'ev-card-art' }, art),
      el('div', { class: 'ev-card-body' }, [
        el('div', { class: 'ev-card-top' }, [
          el('b', null, ev.name),
          el('span', { class: 'chip' + (ev.active ? ' ev-live' : '') }, ev.active ? 'termina em ' + fmtLeft(ev.end - now) : 'começa em ' + fmtLeft(ev.start - now)),
        ]),
        el('span', { class: 'small muted' }, ev.desc),
        ev.active ? el('div', { class: 'ev-card-stats' }, [
          el('span', { class: 'chip' }, 'Nível ' + Math.min(ev.tier, ev.tiers) + ' de ' + ev.tiers),
          ev.worms != null ? el('span', { class: 'chip' }, [UI.itemIcon('minhoca_dourada', 16), ' ' + ev.worms]) : null,
          ev.claimable ? el('span', { class: 'chip ev-claim' }, ev.claimable + (ev.claimable > 1 ? ' prêmios para pegar' : ' prêmio para pegar')) : null,
          ev.premium ? el('span', { class: 'chip ev-prem' }, 'PREMIUM') : null,
        ]) : null,
      ]),
    ]);
    requestAnimationFrame(() => art.fit && art.fit());
    return card;
  },

  // ---------------- menu de um evento ----------------
  event(id, tab) {
    if (!Game.s) return Game.continueGame();
    Screens.current = 'event';
    Screens.topbar();
    Sound.music('festival');
    const box = el('div', { class: 'narrow-screen ev-screen' }, el('p', { class: 'muted' }, 'Carregando...'));
    UI.setScreen(box);
    Game.load(async () => {
      const r = await Game.cmd('event.info', { id });
      if (Screens.current !== 'event') return;
      // fisgada que ficou aberta (o app fechou no meio): o peixe escapou
      if (r.event.open && !FishingGame.active) {
        const res = await Game.cmd('event.fish.finish', { id, session: r.event.open.id, giveUp: true }).catch(() => null);
        if (res) { r.event = res.event; UI.toast('A linha arrebentou: o peixe da última fisgada escapou.', 'warn', 4000); }
      }
      Screens.eventRender(box, r.event, tab || 'track');
    });
  },
  eventRender(box, ev, tab) {
    Screens.topbar();
    Game.setEvent(ev);
    const N = ev.tiers, per = ev.perTier, maxed = ev.tier >= N;
    const inTier = maxed ? per : ev.pts % per;
    const rerender = (r, t) => Screens.eventRender(box, r, t || tab);
    const claimAll = () => Game.act(async () => {
      const res = await Game.cmd('event.claimAll', { id: ev.id });
      Sound.play('level');
      UI.modal(el('div', null, [el('p', null, res.notes[0]), el('ul', { class: 'ev-got' }, res.got.map((g) => el('li', null, g))),
        el('div', { class: 'btn-row', style: { justifyContent: 'flex-end', marginTop: '12px' } }, [el('button', { class: 'btn primary', onclick: () => UI.closeAllModals() }, 'Oba!')])]),
      { title: 'Prêmios do ' + ev.name, narrow: true });
      rerender(res.event);
    });
    // ---- cabeçalho animado ----
    const banner = festivalCanvas(160, 64, (ctx, t, W, H) => {
      FestivalArt.scene(ctx, W, H, t, {});
      FestivalArt.waveTitle(ctx, ev.name.toUpperCase(), Math.round(W / 2), 18, t, 1, '#fff6d8', '#1a1226');
    }, { maxScale: 5 });
    const hero = el('div', { class: 'ev-hero' }, [
      el('div', { class: 'ev-banner' }, banner),
      el('div', { class: 'ev-hero-info' }, [
        el('span', { class: 'chip ev-live' }, 'termina em ' + fmtLeft(ev.end - Date.now())),
        ev.premium ? el('span', { class: 'chip ev-prem' }, 'PREMIUM') : null,
      ]),
      el('div', { class: 'ev-level' }, [
        el('b', null, maxed ? 'Nível ' + N + ' · trilha completa!' : 'Nível ' + ev.tier + ' de ' + N),
        el('div', { class: 'ev-bar' }, [el('i', { style: { width: Math.round(inTier / per * 100) + '%' } }),
          el('span', null, maxed ? 'Todos os níveis alcançados' : inTier + ' / ' + per + ' pontos para o nível ' + (ev.tier + 1))]),
        ev.claimable ? el('button', { class: 'btn gold big', onclick: claimAll }, 'Pegar ' + ev.claimable + (ev.claimable > 1 ? ' prêmios' : ' prêmio')) : null,
      ]),
    ]);
    requestAnimationFrame(() => banner.fit && banner.fit());
    // ---- pescar ----
    const can = ev.worms > 0;
    const fishBox = el('div', { class: 'panel ev-fish' }, [
      el('div', { class: 'ev-fish-row' }, [
        UI.itemIcon('minhoca_dourada', 48),
        el('div', { class: 'ev-fish-txt' }, [
          el('b', null, 'Minhoca Dourada ×' + ev.worms),
          el('span', { class: 'small muted' }, can ? 'Cada minhoca é uma fisgada no mini game. Segure para subir a barra verde e mantenha o peixe dentro dela!'
            : 'Sem minhocas: pesque no mapa (coleta de pesca) para achar. Os recursos mais raros dão mais chance.'),
        ]),
      ]),
      el('button', { class: 'btn big ev-fish-btn' + (can ? ' primary' : ''), disabled: can ? null : true, onclick: () => FishingGame.begin(ev) }, can ? 'PESCAR!' : 'Sem minhocas'),
      el('p', { class: 'tiny muted ev-bar-note' }, 'Sua barra: ' + ev.bar + ' (Pescador nível ' + ev.fishLv + '). Cada nível de Pescador deixa a barra maior.'),
    ]);
    // ---- abas ----
    const tabs = Screens.subTabs([['track', 'Prêmios'], ['log', 'Coleção'], ['how', 'Como jogar']], tab, (t) => rerender(ev, t));
    const body = tab === 'log' ? Screens.eventLog(ev) : tab === 'how' ? Screens.eventHow(ev) : Screens.eventTrack(ev, rerender);
    box.innerHTML = '';
    box.appendChild(hero);
    box.appendChild(fishBox);
    box.appendChild(tabs);
    box.appendChild(body);
    if (tab === 'track') box.appendChild(Screens.eventPremium(ev, rerender));
    box.appendChild(el('div', { class: 'btn-row', style: { marginTop: '12px' } }, [el('button', { class: 'btn', onclick: () => Screens.events() }, 'Eventos'), Screens.backToWorld()]));
  },
  // a trilha de prêmios (como o passe), com o prêmio final em destaque
  eventTrack(ev, rerender) {
    const N = ev.tiers, per = ev.perTier, maxed = ev.tier >= N;
    const inTier = maxed ? per : ev.pts % per;
    const claim = (i, track) => Game.act(async () => {
      const res = await Game.cmd('event.claim', { id: ev.id, tier: i, track });
      Sound.play('coin');
      UI.toast(res.notes[0], 'ok', 3500);
      rerender(res.event);
    });
    const wrap = el('div', null);
    // prêmio final: o traje e a sela (com prévia)
    const last = ev.tiersList[N - 1];
    const finalItems = Object.keys((last.free && last.free.items) || {});
    if (finalItems.length) {
      const look = Game.character && Game.character.look;
      wrap.appendChild(el('div', { class: 'panel ev-final' }, [
        el('h3', null, 'Prêmio final · nível ' + N),
        el('div', { class: 'ev-final-row' }, finalItems.map((id) => {
          const d = ITEMS[id] || {};
          const out = d.kind === 'recipe' && JOB_RECIPES[d.recipe] ? ITEMS[JOB_RECIPES[d.recipe].out.item] : null;
          const prev = d.kind === 'skin' ? ItemIcons.preview(id, look) : out && out.mount ? (() => { const b = el('span', { class: 'item-preview mount' }); b.appendChild(Mounts.portrait(out.mount.model, 2)); return b; })() : null;
          return el('div', { class: 'ev-final-item' }, [prev || UI.itemIcon(id, 48), el('b', null, out ? out.name.replace(/^Sela da /, '') : d.name), el('span', { class: 'tiny muted' }, out ? 'Receita: sela que nada (Domador nível 1, sem requisito)' : d.kind === 'skin' ? 'Skin com bônus de coleta' : '')]);
        })),
        el('p', { class: 'tiny muted' }, 'Grátis para todos que chegarem ao nível ' + N + '. Presos à conta.'),
      ]));
    }
    wrap.appendChild(el('div', { class: 'pass-head' }, [el('span'), el('span', { class: 'tiny muted' }, 'GRÁTIS'), el('span', { class: 'tiny gold-text' }, 'PREMIUM')]));
    const list = el('div', { class: 'pass-list ev-track' });
    let curRow = null;
    ev.tiersList.forEach((t, i) => {
      const reached = ev.tier > i, current = ev.tier === i && !maxed;
      const cell = (track) => {
        const rw = t[track];
        if (!rw) return el('div', { class: 'pass-cell empty' }, '—');
        const got = ev.claimed[track].includes(i);
        const locked = track === 'premium' && !ev.premium;
        return el('div', { class: 'pass-cell ' + track + (got ? ' got' : '') + (reached && !got && !locked ? ' ready' : '') + (locked ? ' locked' : '') }, [
          UI.rewardChips(rw, 32),
          got ? el('span', { class: 'tiny ok-text pass-got' }, 'PEGO')
            : reached && !locked ? el('button', { class: 'btn small primary', onclick: () => claim(i, track) }, 'Pegar')
              : el('span', { class: 'tiny muted' }, locked ? 'premium' : 'nível ' + (i + 1)),
        ]);
      };
      const milestone = (i + 1) % 5 === 0 || i === N - 1;
      const row = el('div', { class: 'pass-row' + (reached ? ' reached' : '') + (current ? ' current' : '') + (milestone ? ' milestone' : '') }, [
        el('div', { class: 'pass-n' }, [el('b', null, String(i + 1)), current ? el('div', { class: 'pass-n-bar' }, el('i', { style: { width: Math.round(inTier / per * 100) + '%' } })) : null]),
        cell('free'), cell('premium'),
      ]);
      if (current) curRow = row;
      list.appendChild(row);
    });
    wrap.appendChild(list);
    requestAnimationFrame(() => { if (curRow && list.isConnected) list.scrollTop = Math.max(0, curRow.offsetTop - list.offsetTop - 6); });
    return wrap;
  },
  // o premium do evento: o que soma e a compra
  eventPremium(ev, rerender) {
    const sum = {};
    for (const t of ev.tiersList) {
      const r = t.premium;
      if (!r) continue;
      for (const k of ['gold', 'crystals', 'dna', 'energy']) if (r[k]) sum[k] = (sum[k] || 0) + r[k];
      for (const k of ['potions', 'items']) for (const [id, n] of Object.entries(r[k] || {})) { sum[k] = sum[k] || {}; sum[k][id] = (sum[k][id] || 0) + n; }
      for (const k of ['titles', 'cosmetics']) for (const x of r[k] || []) { sum[k] = sum[k] || []; if (!sum[k].includes(x)) sum[k].push(x); }
    }
    const aura = (sum.cosmetics || []).find((c) => COSMETICS[c] && COSMETICS[c].kind === 'aura');
    return el('div', { class: 'panel pass-prem ev-premium' + (ev.premium ? ' on' : '') }, [
      el('h3', null, ev.premium ? 'Premium ativo' : 'O que o premium do festival dá'),
      el('p', { class: 'small' }, (ev.premium ? 'Nesta edição você tem ' : 'Libera ') + 'a trilha premium, que soma:'),
      UI.rewardChips(sum, 16),
      aura ? el('div', { class: 'pass-aura' }, [Screens.auraPreview(aura), el('span', { class: 'small muted' }, COSMETICS[aura].name + ' (nível ' + ev.tiers + ' premium): brilha embaixo de você no mapa e dos seus monstros nas lutas.')]) : null,
      ev.premium || !ev.product ? null : el('div', { class: 'btn-row' }, [el('button', { class: 'btn gold', onclick: () => Screens.buyProduct(ev.product, () => Screens.event(ev.id)) }, 'Liberar o premium')]),
      ev.premium ? null : el('p', { class: 'tiny muted' }, 'Comprou no meio do festival? Os prêmios premium dos níveis que você já passou ficam esperando.'),
    ]);
  },
  // coleção: as espécies pescadas (as que faltam aparecem como silhueta)
  eventLog(ev) {
    const grid = el('div', { class: 'ev-log' });
    let found = 0;
    for (const id of FISH_IDS) {
      const sp = FISH_SPECIES[id], l = ev.log[id];
      if (l) found++;
      const rar = JOB_RARITY[sp.rar];
      grid.appendChild(el('div', { class: 'ev-log-cell' + (l ? '' : ' unknown') }, [
        UI.itemIcon('fish:' + id, 48),
        el('b', { style: l ? { color: rar.color } : null }, l ? sp.name : '???'),
        el('span', { class: 'tiny muted' }, rar.name + ' · ' + FISH_MOTION_NAMES[sp.motion]),
        l ? el('span', { class: 'tiny' }, '×' + l.n + ' · recorde ' + l.best + ' cm') : el('span', { class: 'tiny muted' }, sp.size[0] + ' a ' + sp.size[1] + ' cm'),
        l ? el('span', { class: 'tiny', style: { color: FISH_QUALITY[l.q].color } }, 'Melhor: ' + FISH_QUALITY[l.q].name + (l.perfect ? ' · ' + l.perfect + ' perfeita' + (l.perfect > 1 ? 's' : '') : '')) : null,
      ]));
    }
    return el('div', { class: 'panel' }, [el('h3', null, 'Coleção do festival · ' + found + ' de ' + FISH_IDS.length), el('p', { class: 'small muted' }, 'Cada espécie nada de um jeito. As mais raras são as mais difíceis e as que valem mais pontos.'), grid]);
  },
  // como jogar: o mini game, a pontuação e onde achar minhocas
  eventHow(ev) {
    const pct = (x) => Math.round(x * 1000) / 10 + '%';
    return el('div', { class: 'panel ev-how' }, [
      el('h3', null, 'O mini game'),
      el('ol', { class: 'small' }, [
        el('li', null, 'Toque em PESCAR (gasta 1 Minhoca Dourada). A boia afunda: toque na tela para fisgar! Sem tocar, o peixe solta a isca.'),
        el('li', null, 'Segure o dedo na tela para a barra verde subir; solte para ela cair. Ela tem peso: quica no fundo e no alto.'),
        el('li', null, 'Mantenha o peixe dentro da barra: a medida da direita enche. Fora dela, a medida esvazia e o peixe perde tamanho.'),
        el('li', null, 'Encheu: pescou! Esvaziou: ele escapou. Às vezes aparece um baú do tesouro: deixe-o dentro da barra até abrir.'),
      ]),
      el('h3', null, 'Pontos'),
      el('p', { class: 'small' }, 'Cada espécie vale uma base de pontos (as raras valem muito mais). A qualidade multiplica: Normal ×1, Prata ×1,25, Ouro ×1,5 e Irídio ×2. Peixe que chega grande vira Prata ou Ouro; sem sair da barra nenhuma vez (perfeito) sobe mais uma qualidade. O tesouro dá +' + FISH_GAME.treasurePts + ' pontos e um prêmio.'),
      el('div', { class: 'ev-qual' }, FISH_QUALITY.map((q) => el('span', { class: 'chip', style: { borderColor: q.color, color: q.color } }, q.name + ' ×' + String(q.mult).replace('.', ',')))),
      el('h3', null, 'Minhocas Douradas'),
      el('p', { class: 'small' }, 'Caem na pesca do mapa (a coleta da profissão Pescador) enquanto o festival acontece. Chance por raridade do recurso:'),
      el('div', { class: 'ev-qual' }, JOB_RARITY_IDS.map((r) => el('span', { class: 'chip', style: { color: JOB_RARITY[r].color } }, JOB_RARITY[r].name + ' ' + pct((ev.worm && ev.worm[r]) || 0)))),
      el('p', { class: 'small muted' }, 'A trilha também dá minhocas, e o premium dá muitas.'),
      el('h3', null, 'A barra'),
      el('p', { class: 'small' }, 'Tamanho da barra = ' + FISH_GAME.barBase + ' + ' + FISH_GAME.barPerLv + ' por nível de Pescador (a sua: ' + ev.bar + '). Suba Pescador para pescar os difíceis com mais folga.'),
    ]);
  },
  // compra de um produto (premium de evento): a janela da oferta da Loja (v0.47: o que vem e o botão de comprar)
  buyProduct(productId, after) {
    Screens.offer(productId, null, after);
  },
});

// ---------------- o mini game de pesca ----------------
// Canvas de 128x200 ampliado por número inteiro. Em cima, o lago com a boia; no meio, a moldura de madeira
// com a coluna de água, a barra verde, o peixe e o baú; à direita, a medida; embaixo, o molinete.
const FishingGame = {
  W: 112, H: 200, COL: { x: 32, y: 52, w: 20, h: 142 }, K: 142 / 568,
  active: false, root: null, ev: null, sess: null, g: null, prev: null, toggles: [], pressed: false, lastPressed: false,
  phase: 'idle', phaseT: 0, acc: 0, last: 0, raf: 0, fx: [], bubbles: [], reel: 0, touched: false, tap: 0, sent: false, result: null,

  // pede a fisgada ao servidor (gasta a minhoca) e abre o mini game
  begin(ev) {
    if (this.active) return;
    Game.act(async () => {
      const r = await Game.cmd('event.fish.start', { id: ev.id });
      this.open(ev, r.session);
    });
  },
  open(ev, sess) {
    this.close();
    this.active = true;
    // dica do tutorial aberta: sai da frente e volta depois (Tips.busy espera o mini game fechar)
    if (typeof Tips !== 'undefined') Tips.onModal(true);
    this.ev = ev; this.sess = sess;
    this.g = fishGame(sess);
    this.snap();
    this.toggles = []; this.pressed = false; this.lastPressed = false; this.touched = false; this.tap = 0; this.sent = false; this.result = null;
    this.phase = 'cast'; this.phaseT = 0; this.acc = 0; this.fx = []; this.bubbles = []; this.reel = 0; this.biteAt = 0.9 + Math.random() * 0.9;
    // peixes nadando ao longe, no fundo do lago (só enfeite)
    this.amb = FISH_IDS.filter(() => Math.random() < 0.4).slice(0, 4).map((id, i) => ({ ref: 'fish:' + id, x: Math.random() * 112, y: 70 + i * 30 + Math.random() * 12, v: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 7) }));
    const canvas = el('canvas', { class: 'fg-canvas', width: String(this.W), height: String(this.H) });
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.canvas = canvas;
    this.layout();
    this.hint = el('div', { class: 'fg-hint' }, 'Segure para subir a barra');
    const quit = el('button', { class: 'btn small fg-quit', onclick: (e) => { e.stopPropagation(); this.giveUp(); } }, 'Desistir');
    this.root = el('div', { class: 'fg-overlay', role: 'dialog', 'aria-label': 'Mini game de pesca' }, [
      el('div', { class: 'fg-top' }, [el('b', null, ev.name), quit]),
      el('div', { class: 'fg-stage' }, [canvas, this.hint]),
    ]);
    // segurar em qualquer lugar da tela (menos nos botões) sobe a barra
    this.down = new Set();
    const on = (e) => { if (e.target.closest && e.target.closest('button')) return; e.preventDefault(); this.down.add(e.pointerId); this.pressed = true; this.touched = true; };
    const off = (e) => { this.down.delete(e.pointerId); this.pressed = this.down.size > 0 || this.keyDown; };
    this.root.addEventListener('pointerdown', on);
    this.root.addEventListener('pointerup', off);
    this.root.addEventListener('pointercancel', off);
    this.root.addEventListener('pointerleave', off);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    this._key = (e) => {
      if (!['Space', 'Enter', 'ArrowUp', 'KeyW'].includes(e.code)) return;
      e.preventDefault();
      this.keyDown = e.type === 'keydown';
      this.pressed = this.keyDown || this.down.size > 0;
      if (this.keyDown) this.touched = true;
    };
    window.addEventListener('keydown', this._key);
    window.addEventListener('keyup', this._key);
    document.body.appendChild(this.root);
    this._resize = () => this.fit();
    window.addEventListener('resize', this._resize);
    this.fit();
    Sound.music('festival');
    Sound.play('cast');
    this.last = performance.now();
    const loop = (now) => {
      if (!this.active) return;
      this.raf = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  },
  // em pé: o lago em cima e a moldura embaixo; deitado (tela baixa): o lago à esquerda e a moldura à direita
  // (a moldura é desenhada sempre nas mesmas coordenadas, deslocada por ox/oy)
  layout() {
    const land = window.innerWidth > window.innerHeight && window.innerHeight < 600;
    this.L = land ? { land, W: 224, H: 156, sw: 112, sh: 156, ox: 112, oy: -42 } : { land, W: 112, H: 200, sw: 112, sh: 46, ox: 0, oy: 0 };
    this.W = this.L.W; this.H = this.L.H;
    if (this.canvas.width !== this.W || this.canvas.height !== this.H) { this.canvas.width = this.W; this.canvas.height = this.H; this.ctx.imageSmoothingEnabled = false; }
  },
  fit() {
    if (!this.root) return;
    this.layout();
    const top = this.root.querySelector('.fg-top');
    const aw = window.innerWidth - 16, ah = window.innerHeight - (top ? top.offsetHeight : 48) - 24;
    const s = Math.max(1, Math.floor(Math.min(aw / this.W, ah / this.H)));
    this.canvas.style.width = this.W * s + 'px';
    this.canvas.style.height = this.H * s + 'px';
  },
  close() {
    if (!this.root) { this.active = false; return; }
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this._key);
    window.removeEventListener('keyup', this._key);
    window.removeEventListener('resize', this._resize);
    this.root.remove();
    this.root = null;
    this.active = false;
  },
  // estado do quadro anterior (para desenhar entre um quadro e outro sem tremer)
  snap() { const g = this.g; this.prev = { pos: g.pos, bar: g.bar, catch: g.catch, tr: g.tr ? g.tr.level : 0 }; },
  frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.phaseT += dt;
    const g = this.g;
    const bob = [Math.round(this.L.sw * 0.56), Math.round(this.L.sh * 0.5) + 7];
    if (this.phase === 'cast' && this.phaseT > 0.7) { this.phase = 'wait'; this.phaseT = 0; Sound.play('splash'); this.splash(bob[0], bob[1], 10); }
    else if (this.phase === 'wait' && this.phaseT > this.biteAt) { this.phase = 'bite'; this.phaseT = 0; Sound.play('bite'); Sound.vibrate(40); this.splash(bob[0], bob[1], 14); }
    else if (this.phase === 'bite' && (this.phaseT > 0.9 || (this.touched && this.phaseT > 0.25))) {
      // tocou quando a boia afundou: esse toque já fisga (vira 2 quadros apertados no começo do jogo, que vão nos
      // toques como qualquer outro e o servidor repete igual); quem continua segurando fisga do mesmo jeito
      this.tap = this.touched && !this.pressed ? 2 : 0;
      this.phase = 'play'; this.phaseT = 0; this.acc = 0; this.touched = false;
    }
    else if (this.phase === 'play') {
      // o jogo anda em quadros fixos de 1/60 s (o mesmo que o servidor repete); os toques são anotados por quadro
      this.acc += dt;
      let n = 0;
      while (this.acc >= 1 / FISH_TPS && !g.done && n < 8) {
        this.acc -= 1 / FISH_TPS;
        this.snap();
        const press = this.pressed || this.tap > 0;
        if (this.tap > 0) this.tap--;
        if (press !== this.lastPressed) { this.toggles.push(g.t); this.lastPressed = press; }
        const trShown = g.tr && g.tr.shown, trCaught = g.tr && g.tr.caught;
        g.step(press);
        n++;
        if (g.inBar) { this.reel += 0.4; if (g.t % 4 === 0) Sound.play('reel'); } else { this.reel -= 0.15; if (g.t % 7 === 0) Sound.play('unreel'); }
        if (g.bounced) Sound.play('bobBounce');
        if (g.tr && g.tr.shown && !trShown) Sound.play('treasureShow');
        if (g.tr && g.tr.caught && !trCaught) { Sound.play('treasure'); this.sparkle(this.L.ox + this.COL.x + 10, this.L.oy + this.COL.y + (g.tr.pos + 24) * this.K, 12); }
      }
      if (g.done) {
        this.phase = g.caught ? 'caught' : 'lost';
        this.phaseT = 0;
        Sound.play(g.caught ? 'fishCatch' : 'fishEscape');
        Sound.vibrate(g.caught ? 70 : 30);
        if (g.caught) this.sparkle(this.L.ox + this.COL.x + 10, this.L.oy + this.COL.y + (g.pos + 24) * this.K, 20);
        this.finish();
      }
    }
    if (this.hint) {
      // v0.41: o primeiro toque fisga; até lá o aviso pede o toque (sem tocar, o peixe solta a isca)
      if (this.phase === 'play' && !g.hooked) {
        if (!this.hint.classList.contains('hook')) { this.hint.textContent = 'Toque para fisgar!'; this.hint.classList.add('hook'); }
        this.hint.classList.remove('gone');
      } else if ((this.touched || g.hooked) && !this.hint.classList.contains('gone')) this.hint.classList.add('gone');
    }
    this.draw(now / 1000, this.phase === 'play' ? Math.min(1, this.acc * FISH_TPS) : 1);
  },
  // manda os toques; o servidor joga de novo e devolve o resultado oficial
  async finish() {
    if (this.sent) return;
    this.sent = true;
    const ev = this.ev, sess = this.sess, toggles = this.toggles.slice();
    const send = async () => {
      try {
        const r = await Game.cmd('event.fish.finish', { id: ev.id, session: sess.id, toggles });
        this.result = r;
        Game.setEvent(r.event);
        setTimeout(() => this.showResult(r), this.phase === 'caught' ? 900 : 700);
      } catch (e) {
        // sem conexão: deixa tentar de novo (a fisgada continua valendo no servidor por um tempo)
        Game.fail(e);
        const retry = el('button', { class: 'btn primary', onclick: () => { b.remove(); send(); } }, 'Enviar de novo');
        const b = el('div', { class: 'fg-retry' }, [el('p', null, 'Não deu para enviar a pescaria.'), retry]);
        if (this.root) this.root.appendChild(b);
      }
    };
    send();
  },
  // desistir: a fisgada termina como fuga (o servidor marca) e volta ao menu do evento
  giveUp() {
    const ev = this.ev, sess = this.sess;
    const evId = ev && ev.id;
    const left = !this.sent && sess ? Game.cmd('event.fish.finish', { id: evId, session: sess.id, giveUp: true }).then((r) => Game.setEvent(r.event)).catch(() => {}) : Promise.resolve();
    this.sent = true;
    this.close();
    left.then(() => { if (evId && Screens.current === 'event') Screens.event(evId); });
  },
  // o cartão do resultado: o peixe, o tamanho, a qualidade, os pontos e o nível do festival
  showResult(r) {
    if (!this.root) return;
    const sp = FISH_SPECIES[r.fish], res = r.result, rar = JOB_RARITY[sp.rar], q = FISH_QUALITY[res.quality];
    const ev = r.event;
    const old = (this.ev.log && this.ev.log[r.fish]) || null;
    const record = res.caught && (!old || res.size > old.best);
    const per = ev.perTier, maxed = ev.tier >= ev.tiers, inTier = maxed ? per : ev.pts % per;
    const up = ev.tier > this.ev.tier;
    const again = el('button', { class: 'btn primary big', disabled: ev.worms > 0 ? null : true, onclick: () => { const e2 = ev; this.close(); this.begin(e2); } }, ev.worms > 0 ? 'Pescar de novo (' + ev.worms + ')' : 'Sem minhocas');
    const back = el('button', { class: 'btn', onclick: () => { this.close(); Screens.event(ev.id); } }, 'Voltar ao festival');
    const card = el('div', { class: 'fg-result ' + (res.caught ? 'won' : 'lost') }, [
      el('h2', null, res.caught ? 'Pescou!' : res.snapped ? 'A linha arrebentou...' : 'Escapou...'),
      el('div', { class: 'fg-res-fish' }, [UI.itemIcon('fish:' + r.fish, 48), el('div', null, [
        el('b', { style: { color: rar.color } }, res.caught ? sp.name : 'Era ' + (sp.f ? 'uma ' : 'um ') + sp.name + '!'),
        el('span', { class: 'small muted' }, rar.name + ' · ' + FISH_MOTION_NAMES[sp.motion] + (res.caught ? ' · ' + res.size + ' cm' : '')),
        res.caught ? el('div', { class: 'fg-badges' }, [
          el('span', { class: 'chip', style: { color: q.color, borderColor: q.color } }, q.name),
          res.perfect ? el('span', { class: 'chip fg-perfect' }, 'Perfeito!') : null,
          record ? el('span', { class: 'chip fg-record' }, 'Novo recorde!') : null,
        ]) : el('span', { class: 'small' }, res.snapped ? 'Ele lutou demais: tente segurar o peixe na barra por mais tempo.' : 'Mantenha o peixe dentro da barra verde para a medida encher.'),
      ])]),
      res.caught ? el('div', { class: 'fg-points' }, [
        el('span', null, sp.name + ': ' + r.points.base),
        r.points.quality ? el('span', null, 'Qualidade ' + q.name + ': +' + r.points.quality) : null,
        r.points.treasure ? el('span', null, 'Tesouro: +' + r.points.treasure) : null,
        el('b', { class: 'gold-text' }, '+' + r.gained + ' pontos' + (r.gained < r.points.total ? ' (trilha completa)' : '')),
      ]) : null,
      r.prize ? el('div', { class: 'fg-prize' }, [UI.itemIcon('chest', 32), el('span', { class: 'small' }, 'Tesouro: '), UI.rewardChips(r.prize, 16)]) : null,
      el('div', { class: 'ev-level' }, [
        el('b', null, up ? 'Subiu para o nível ' + ev.tier + '!' : maxed ? 'Trilha completa!' : 'Nível ' + ev.tier + ' de ' + ev.tiers),
        el('div', { class: 'ev-bar' }, [el('i', { style: { width: Math.round(inTier / per * 100) + '%' } }), el('span', null, maxed ? 'Todos os níveis alcançados' : inTier + ' / ' + per)]),
        ev.claimable ? el('span', { class: 'small ok-text' }, ev.claimable + (ev.claimable > 1 ? ' prêmios esperando na trilha' : ' prêmio esperando na trilha')) : null,
      ]),
      el('div', { class: 'btn-row' }, [back, again]),
    ]);
    if (up) Sound.play('level');
    this.ev = ev;
    this.root.appendChild(card);
  },

  // ---------------- efeitos (só na tela) ----------------
  splash(x, y, n) { for (let i = 0; i < n; i++) this.fx.push({ x, y, vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 30, life: 0.6 + Math.random() * 0.3, t: 0, c: Math.random() < 0.5 ? '#e6f7ff' : '#8fd0ff' }); },
  sparkle(x, y, n) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 15 + Math.random() * 35; this.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7 + Math.random() * 0.4, t: 0, c: ['#fff3a6', '#ffd43b', '#ffffff', '#6dff8b'][i % 4], g: 0 }); } },

  // ---------------- desenho ----------------
  draw(t, alpha) {
    const ctx = this.ctx, L = this.L, H = this.H, g = this.g, P = FestivalArt.P, C = this.COL, K = this.K;
    const W = 112;   // largura da área da moldura (deitado, ela fica à direita do lago)
    const lerp2 = (a, b) => a + (b - a) * alpha;
    // o lago ao entardecer: em cima (em pé) ou à esquerda (deitado), com a boia
    const hz = Math.round(L.sh * 0.5), bx = Math.round(L.sw * 0.56), bw = hz + 7;
    const k = Math.min(1, this.phaseT / 0.7);
    const bob = this.phase === 'bite' ? [bx, bw + (Math.sin(this.phaseT * 30) > 0 ? 2 : 0)] : this.phase === 'cast' ? [Math.round(30 + (bx - 30) * k), Math.round(bw - Math.sin(k * Math.PI) * 18)] : [bx, bw + Math.round(Math.sin(t * 2.4))];
    FestivalArt.scene(ctx, L.sw, L.sh, t, { horizon: 0.5, pier: true, flags: true, jumpers: L.land, bobber: bob });
    // "!" da fisgada em cima da boia
    if (this.phase === 'bite') {
      const by = bw - 22 + Math.round(Math.sin(this.phaseT * 20));
      P(ctx, '#1a1226', bx - 3, by - 1, 6, 12); P(ctx, '#ffd43b', bx - 2, by, 4, 7); P(ctx, '#ffd43b', bx - 2, by + 8, 4, 2);
    }
    // daqui para baixo, a área da moldura (deslocada quando deitado)
    ctx.save();
    ctx.translate(L.ox, L.oy);
    const top = L.land ? -L.oy : 46, bot = H - L.oy;
    for (let y = top; y < bot; y++) P(ctx, y < 60 ? '#16203f' : y < 120 ? '#131b38' : '#101630', 0, y, W, 1);
    // peixes ao longe (bem apagados), indo e voltando
    for (const a of this.amb) {
      a.x += a.v / 60;
      if (a.x < -20) a.x = W + 18; else if (a.x > W + 20) a.x = -18;
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.translate(Math.round(a.x), Math.round(a.y + Math.sin(t + a.y) * 2));
      if (a.v > 0) ctx.scale(-1, 1);
      ctx.drawImage(FestivalArt.iconCanvas(a.ref), -8, -8);
      ctx.restore();
    }
    // raios de luz e pedrinhas no fundo
    for (let i = 0; i < 5; i++) {
      const x0 = (i * 29 + 7 + Math.sin(t * 0.7 + i) * 3) % W;
      ctx.globalAlpha = 0.07;
      for (let y = top; y < bot; y++) P(ctx, '#8fd0ff', x0 + (y - top) * 0.35, y, 3, 1);
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 12; i++) P(ctx, i % 2 ? '#2a3058' : '#222848', (i * 23 + 5) % W, bot - 3 - (i % 3), 3 + (i % 2), 2);
    this.drawFrame(ctx, t, lerp2, W);
    ctx.restore();
    this.drawFx(ctx, 1 / 60);
  },
  // a moldura de madeira, a coluna de água, a barra, o peixe, o baú, a medida, o molinete e o painel
  drawFrame(ctx, t, lerp2, W) {
    const g = this.g, P = FestivalArt.P, C = this.COL, K = this.K;
    if (this.phase === 'cast' || this.phase === 'wait' || this.phase === 'bite') {
      if (this.phase !== 'cast') PixelFont.draw(ctx, this.phase === 'bite' ? 'FISGOU!' : 'ESPERANDO...', W / 2, 120, this.phase === 'bite' ? '#ffd43b' : '#c8d8f0', { align: 'center', outline: '#0b1118', shadow: null, scale: this.phase === 'bite' ? 2 : 1 });
      if (this.phase === 'wait') PixelFont.draw(ctx, 'A BOIA VAI AFUNDAR', W / 2, 134, '#8aa3b5', { align: 'center', small: true, shadow: null });
      return;
    }
    // ---- moldura de madeira ----
    const fx0 = 24, fy0 = 47, fw = 44, fh = 151;
    P(ctx, '#2a1a0e', fx0, fy0, fw, fh);
    P(ctx, '#a8703c', fx0 + 1, fy0 + 1, fw - 2, fh - 2);
    P(ctx, '#c8945a', fx0 + 1, fy0 + 1, fw - 2, 1); P(ctx, '#c8945a', fx0 + 1, fy0 + 1, 1, fh - 2);
    P(ctx, '#7a4e26', fx0 + 1, fy0 + fh - 2, fw - 2, 1); P(ctx, '#7a4e26', fx0 + fw - 2, fy0 + 1, 1, fh - 2);
    for (let y = fy0 + 6; y < fy0 + fh - 4; y += 9) P(ctx, '#946234', fx0 + 2, y, 3, 1);
    // pregos
    for (const [x, y] of [[fx0 + 3, fy0 + 3], [fx0 + fw - 4, fy0 + 3], [fx0 + 3, fy0 + fh - 4], [fx0 + fw - 4, fy0 + fh - 4]]) { P(ctx, '#e8e0c8', x, y); P(ctx, '#6e4524', x + 1, y + 1); }
    // ---- coluna de água ----
    P(ctx, '#1a1226', C.x - 1, C.y - 1, C.w + 2, C.h + 2);
    for (let y = 0; y < C.h; y++) {
      const k = y / C.h;
      P(ctx, k < 0.15 ? '#5fb4e8' : k < 0.4 ? '#4a9ad4' : k < 0.65 ? '#3a7fbf' : k < 0.85 ? '#2c66a6' : '#214f88', C.x, C.y + y, C.w, 1);
    }
    // algas balançando no fundo e bolhas subindo
    for (let i = 0; i < 4; i++) {
      const bx = C.x + 2 + i * 5;
      for (let j = 0; j < 9 + (i % 2) * 4; j++) P(ctx, j % 3 ? '#3faa5a' : '#2f8a4a', bx + Math.round(Math.sin(t * 2 + j * 0.5 + i) * 1.2), C.y + C.h - 1 - j);
    }
    if (Math.random() < 0.12) this.bubbles.push({ x: C.x + 2 + Math.random() * (C.w - 4), y: C.y + C.h - 2, v: 12 + Math.random() * 12 });
    this.bubbles = this.bubbles.filter((b) => (b.y -= b.v / 60) > C.y + 1);
    for (const b of this.bubbles) { P(ctx, 'rgba(230,246,255,0.7)', b.x + Math.sin(b.y * 0.3), b.y, 1, 1); }
    // ---- a barra verde ----
    const barY = C.y + lerp2(this.prev.bar, g.bar) * K, barH = g.barH * K;
    const inb = g.inBar;
    const pulse = inb ? 0.85 + 0.15 * Math.sin(t * 14) : 0.7;
    ctx.globalAlpha = pulse;
    P(ctx, inb ? '#7cf07c' : '#5cc65c', C.x + 1, barY, C.w - 2, barH);
    ctx.globalAlpha = 1;
    P(ctx, '#c8ffc8', C.x + 1, barY, C.w - 2, 1); P(ctx, '#2a8a3a', C.x + 1, barY + barH - 1, C.w - 2, 1);
    P(ctx, '#2a8a3a', C.x + 1, barY, 1, barH); P(ctx, '#2a8a3a', C.x + C.w - 2, barY, 1, barH);
    // ---- o baú do tesouro ----
    const tr = g.tr;
    if (tr && tr.shown && !(tr.caught && this.phase !== 'play')) {
      const ty = Math.round(C.y + (tr.pos + 24) * K) - 4;
      const ic = FestivalArt.iconCanvas('chest');
      const sh = tr.inBar && !tr.caught ? Math.round(Math.sin(t * 40)) : 0;
      ctx.drawImage(ic, 1, 4, 14, 9, C.x + 3 + sh, ty, 14, 9);
      if (!tr.caught) { P(ctx, '#1a1226', C.x + 3, ty + 10, 14, 2); P(ctx, '#ffd43b', C.x + 3, ty + 10, Math.round(14 * lerp2(this.prev.tr, tr.level)), 2); }
    }
    // ---- o peixe (silhueta genérica: a espécie só aparece no fim, como no original) ----
    const fy = Math.round(C.y + (lerp2(this.prev.pos, g.pos) + 24) * K);
    const shake = inb && this.phase === 'play' ? Math.round(Math.sin(t * 50)) : 0;
    this.drawFish(ctx, C.x + C.w / 2 - 6 + shake, fy - 4, this.phase === 'caught' ? FISH_SPECIES[this.sess.fish] : null);
    // ---- a medida (cheia = pescou) ----
    const mx = 56, my = C.y, mh = C.h;
    P(ctx, '#1a1226', mx - 1, my - 1, 7, mh + 2);
    P(ctx, '#2a2a3a', mx, my, 5, mh);
    const cv = lerp2(this.prev.catch, g.catch), fill = Math.round(cv * mh);
    const hue = Math.round(cv * 120);
    P(ctx, 'hsl(' + hue + ',85%,52%)', mx, my + mh - fill, 5, fill);
    P(ctx, 'hsl(' + hue + ',95%,72%)', mx, my + mh - fill, 1, fill);
    // ---- molinete (gira enquanto o peixe está na barra) ----
    const rx = 13, ry = 184, rr = 8;
    for (let y = -rr - 1; y <= rr + 1; y++) for (let x = -rr - 1; x <= rr + 1; x++) {
      const d = Math.hypot(x, y);
      if (d <= rr + 1) P(ctx, d > rr ? '#1a1226' : d > rr - 2 ? '#b4bec8' : d < 2 ? '#6e7a86' : '#8a96a3', rx + x, ry + y);
    }
    const ang = this.reel;
    for (let i = 0; i <= 9; i++) P(ctx, '#e8e0c8', rx + Math.cos(ang) * i, ry + Math.sin(ang) * i);
    P(ctx, '#ff5d5d', rx + Math.cos(ang) * 9 - 1, ry + Math.sin(ang) * 9 - 1, 3, 3);
    // linha do molinete até a moldura
    for (let i = 0; i < 10; i++) P(ctx, 'rgba(240,240,230,0.7)', rx + 4 + i, ry - 10 - i);
    // ---- painel da direita ----
    const px0 = 72, pc = 91;
    P(ctx, '#0b1118', px0, 52, 38, 36);
    P(ctx, '#2a3a4a', px0 + 1, 53, 36, 34);
    P(ctx, '#34485c', px0 + 1, 53, 36, 1);
    if (this.phase === 'caught') ctx.drawImage(FestivalArt.iconCanvas('fish:' + this.sess.fish), px0 + 3, 54, 32, 32);
    else PixelFont.draw(ctx, '?', pc, 63, '#c8d8f0', { align: 'center', scale: 2, shadow: null });
    if (g.perfect && this.phase === 'play') PixelFont.draw(ctx, 'PERFEITO', pc, 94, '#ffd43b', { align: 'center', small: true, shadow: null });
    if (tr && tr.shown && !tr.caught) PixelFont.draw(ctx, 'TESOURO!', pc, 104, '#ffcc4d', { align: 'center', small: true, shadow: null });
    if (tr && tr.caught) PixelFont.draw(ctx, 'TESOURO', pc, 104, '#6dff8b', { align: 'center', small: true, shadow: null });
    if (this.phase === 'caught') PixelFont.draw(ctx, 'PESCOU!', pc, 122, '#6dff8b', { align: 'center', outline: '#0b1118', shadow: null });
    if (this.phase === 'lost') PixelFont.draw(ctx, 'ESCAPOU', pc, 122, '#ff7a7a', { align: 'center', outline: '#0b1118', shadow: null });
  },
  // peixe do mini game: silhueta escura com o olho brilhando (pescado: a cor da espécie)
  drawFish(ctx, x, y, sp) {
    const P = FestivalArt.P;
    const rows = ['....###.....', '..#######.##', '.#o########.', '##########..', '.#########.#', '..#######.##', '....##......'];
    const col = sp ? JOB_RARITY[sp.rar].color : '#2a3550';
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { if (r[i] === '#') P(ctx, col, x + i, y + j); else if (r[i] === 'o') P(ctx, '#fff3a6', x + i, y + j); } });
    P(ctx, sp ? '#ffffff' : '#46557a', x + 3, y + 1, 4, 1);
  },
  drawFx(ctx, dt) {
    const P = FestivalArt.P;
    this.fx = this.fx.filter((f) => (f.t += dt) < f.life);
    for (const f of this.fx) {
      f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.g != null ? f.g : 90) * dt;
      ctx.globalAlpha = 1 - f.t / f.life;
      P(ctx, f.c, f.x, f.y, 1, 1);
    }
    ctx.globalAlpha = 1;
  },
};

// tempo que falta em texto curto ("3 d 4 h", "5 h 20 min")
function fmtLeft(ms) {
  ms = Math.max(0, ms);
  const d = Math.floor(ms / 86400e3), h = Math.floor(ms % 86400e3 / 3600e3), m = Math.floor(ms % 3600e3 / 60e3);
  return d ? d + ' d ' + h + ' h' : h ? h + ' h ' + m + ' min' : m + ' min';
}
