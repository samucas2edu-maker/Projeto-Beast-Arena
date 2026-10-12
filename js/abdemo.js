'use strict';
// =============================================================
// Demonstração das habilidades (só na tela). Uma mini-luta com o motor e o desenho do jogo (js/battle.js,
// js/render.js, js/skillfx.js) em que o monstro repete a habilidade num recorte da arena, contra dois alvos de
// treino. Assim o jogador vê o que a habilidade faz antes de escolher ou comprar: na ficha de cada habilidade
// (botão "Ver em ação"), no Laboratório e no Mercado. Roda só no aparelho, sem servidor e sem mexer no progresso:
// ninguém pensa nem anda sozinho, ninguém cai e a luta não acaba. Com o monstro do jogador (o.mon), é ele quem usa,
// com os atributos e as estrelas dele. A página de auditoria das habilidades (fora do jogo) usa o mesmo módulo.
// =============================================================
const AbilityDemo = (() => {
  const SLOTS4 = ['body', 'head', 'arms', 'legs'];
  // parte do corpo que dá a habilidade (as estrelas valem para o tipo de parte; PART_LV em js/data/items.js)
  const PART_OF_SLOT = { basic: 'arms', special: 'head', passive: 'body' };
  // habilidade que mira um aliado (ou quem usa) e as que ficam em quem usa
  const ALLY_KINDS = ['heal', 'healAoe', 'purify', 'hot', 'healRain', 'lifeGift', 'revive', 'shieldAlly', 'shieldAoe', 'cocoon', 'guard', 'energyGift', 'sanctuary', 'garden', 'swap', 'buffAllies'];
  const SELF_KINDS = ['selfBuff', 'aoeSelf', 'taunt', 'counter', 'smoke', 'stealth', 'clones', 'trail', 'retreat', 'phase', 'spin', 'quake'];
  const NEAR_KINDS = ['melee', 'grab', 'flurry', 'counter', 'aoeSelf', 'spin', 'taunt', 'quake', 'selfBuff'];
  // recorte da arena em volta da ação (px do render; ampliado por número inteiro na tela)
  const CROP = { x: 46, y: 44, w: 160, h: 104 };
  const MIN_W = 140;   // recorte mais estreito que ainda mostra quem usa, o aliado e os dois alvos

  // em que raças a habilidade aparece (a base ou a versão da raça)
  function racesOf(id) {
    const out = [];
    for (const f of FAMILY_IDS) for (const slot of SLOTS4) for (const p of FAMILIES[f].parts[slot]) if (p.pool.some((a) => abilityBaseId(a) === id) && !out.includes(f)) out.push(f);
    return out;
  }

  // ---------------- a mini-luta ----------------
  // o: { mon (o monstro do jogador: uma cópia dele usa a habilidade), race (sem mon: a raça de quem usa), el (elemento),
  //      star (estrela da parte, 1 a 5), level, crit (true: todo golpe é crítico; senão, nenhum), reaction (id da
  //      reação: os alvos já chegam com a marca), combo (elemento de um aliado que entra junto: Ataque Combinado), biome }
  function setup(id, o) {
    o = o || {};
    const ab = ABILITIES[id];
    if (!ab) throw new Error('habilidade desconhecida: ' + id);
    const baseId = abilityBaseId(id);
    const star = Math.max(1, Math.min(PART_LV_MAX, Math.round(o.star || 1)));
    let caster, abId, fam;
    if (o.mon) {
      caster = JSON.parse(JSON.stringify(o.mon));
      fam = caster.family;
      abId = id;
      if (o.el) caster.element = o.el;
    } else {
      const races = racesOf(baseId);
      fam = o.race && races.includes(o.race) ? o.race : ab.race || races[0] || 'humanoid';
      const el = o.el || 'fire';
      caster = generateMonster({ family: fam, element: el, level: o.level || 30, rng: makeRng(1000 + FAMILY_IDS.indexOf(fam) * 40 + ELEMENT_IDS.indexOf(el) * 7) });
      abId = ab.base ? id : raceAbility(baseId, fam);
    }
    const el = caster.element;
    const level = caster.level || 30;
    caster.id = 'demo-c'; caster.traits = ['patient']; caster.hpFrac = 1; caster.ko = false;
    delete caster.boss;
    caster.abilities = Object.assign({}, caster.abilities);
    if (ab.slot === 'basic') caster.abilities.basic = abId;
    else if (ab.slot === 'passive') caster.abilities.passive = abId;
    else { caster.abilities.special1 = abId; caster.abilities.special2 = null; }
    // (fora a passiva em demonstração, nada que aja sozinho: provocar, pulsos, auras)
    if (ab.slot !== 'passive') caster.abilities.passive = 'thickHide';
    caster.partLv = Object.assign({}, caster.partLv, { [PART_OF_SLOT[ab.slot]]: star });
    const partnerEl = o.combo && o.combo !== el ? o.combo : el === 'water' ? 'earth' : 'water';
    const ally = generateMonster({ family: fam === 'canine' ? 'feline' : 'canine', element: partnerEl, level, rng: makeRng(fam === 'canine' ? 77 : 78) });
    ally.id = 'demo-a';
    const foeEl = el === 'fire' ? 'water' : 'fire';
    const foes = [0, 1].map((i) => { const m = generateMonster({ family: i ? 'aberration' : 'reptile', element: foeEl, level, rng: makeRng(90 + i + (el === 'fire' ? 5 : 0)) }); m.id = 'demo-e' + i; return m; });
    for (const m of [ally].concat(foes)) { m.abilities.passive = 'thickHide'; m.abilities.special1 = null; m.abilities.special2 = null; m.traits = ['patient']; }
    // parceiro do Ataque Conjunto: uma especial de dano do elemento dele
    if (o.combo) ally.abilities.special1 = 'jet';
    const b = new Battle({ teamA: [caster, ally], teamB: foes, biome: o.biome || 'plains', seed: 7, headless: false, introTime: 0, mode: 'test' });
    b.props = []; b.zones = []; b.state = 'running';
    // ninguém pensa nem anda sozinho: a demonstração manda usar a habilidade
    b.think = () => {};
    b.tryAct = () => false;
    b.moveFighter = () => {};
    b.thinkProps = () => {};
    b.checkVictory = () => {};
    b.knockOut = (tgt) => { tgt.hp = Math.max(1, tgt.maxHp * 0.3); };
    // crítico: na luta é sorteado pela chance; aqui é sempre (crit) ou nunca, para ver a diferença
    b.critChance = function () { return o.crit ? 9 : -9; };
    // Ataque Conjunto: só quando pedido (na luta é sorteado; aqui o parceiro sempre entra)
    if (o.combo) {
      const orig = Battle.prototype.maybeJoint;
      b.maybeJoint = function (f, a2, T) { const r = this.rng; this.rng = () => 0; try { orig.call(this, f, a2, T); } finally { this.rng = r; } };
    } else b.maybeJoint = () => {};
    const [fc, fa, e0, e1] = b.fighters;
    for (const f of b.fighters) { f.ai.dodge = 0; f.ai.evade = 0; f.evasion = 0; }
    // lugares: quem usa no meio; o aliado atrás; os alvos à frente (perto para golpes de perto)
    const reach = ab.slot === 'passive' ? 14 : (ab.range || 30);
    const near = NEAR_KINDS.includes(ab.kind) || ab.slot === 'passive';
    const coneD = ab.kind === 'cone' || ab.kind === 'channel' ? (ab.range || 60) * 0.75 : 0;
    const gap = near ? Math.max(4, Math.min(reach, 14)) : 0;
    fc.home = { x: 170, y: 190 };
    fa.home = { x: 128, y: 214 };
    const ex = near ? fc.home.x + fc.radius + e0.radius + gap : coneD ? fc.home.x + fc.radius + coneD : fc.home.x + Math.min(115, Math.max(80, reach * 0.75));
    e0.home = { x: ex, y: 190 };
    e1.home = { x: ex + (near ? 26 : 30), y: 214 };
    const re = o.reaction ? REACTIONS.find((x) => x.id === o.reaction) : null;
    const d = { id: baseId, abId, ab, fam, el, star, mon: caster, opts: o, mark: re ? re.on : null, b, fc, fa, e0, e1, t: 0, acc: 0, next: 0.35, queue: [], fired: null };
    reset(d);
    return d;
  }
  function reset(d) {
    for (const f of d.b.fighters) {
      f.hp = f.maxHp; f.statuses = []; f.shield = 0; f.shieldT = 0; f.cast = null; f.action = null; f.dodge = null; f.ko = false;
      f.x = f.home.x; f.y = f.home.y; f.vx = f.vy = f.kx = f.ky = 0; f.z = 0; f.threat = null;
      f.target = f.side === 0 ? d.e0 : d.fc;
      f.facing = f.side === 0 ? 1 : -1;
    }
    d.b.zones = d.b.zones.filter((z) => z.owner && z.t < z.duration * 0.6);
    d.b.aoes = []; d.b.projectiles = [];
    d.b.props = d.b.props.filter((p) => (p.type === 'totem' || p.planted ? p.expire > d.b.time : false));
    d.b.fightTime = 0;
    d.fa.hp = d.fa.maxHp * 0.45;
    d.fc.energy = d.fc.energyMax;
    d.fa.energy = d.fa.energyMax;
    // reação: os alvos já chegam com a marca do outro elemento (a habilidade dispara a reação ao acertar)
    if (d.mark) for (const e of [d.e0, d.e1]) d.b.addStatus(e, d.mark, ELEMENT_TUNING.markDuration);
  }
  // usa a habilidade (do jeito de cada tipo)
  function use(d) {
    const b = d.b, f = d.fc, kind = d.ab.kind;
    reset(d);
    if (d.ab.slot === 'basic') {
      d.queue = [0, 0.5, 1.0].map((t) => ({ t: d.t + t, fn: () => { f.basicCd = 0; f.energy = f.energyMax; b.doBasic(f, d.e0); } }));
      return;
    }
    if (d.ab.slot === 'passive') {
      // passiva: troca de golpes (o efeito dela aparece no corpo ou no golpe)
      d.queue = [0, 0.45, 0.9, 1.35].map((t, i) => ({ t: d.t + t, fn: () => { const a = i % 2 ? d.e0 : f, tg = i % 2 ? f : d.e0; a.basicCd = 0; a.energy = a.energyMax; b.doBasic(a, tg); } }));
      return;
    }
    let tgt = d.e0;
    if (ALLY_KINDS.includes(kind)) tgt = kind === 'shieldAoe' || kind === 'buffAllies' || kind === 'healAoe' || kind === 'purify' ? f : d.fa;
    else if (SELF_KINDS.includes(kind)) tgt = f;
    if (kind === 'revive') d.fa.hp = d.fa.maxHp * 0.3;
    if (kind === 'garden' || kind === 'hot') d.fa.hp = d.fa.maxHp * 0.4;
    b.startCast(f, f.specials[0], tgt, 'special');
  }
  // avança a demonstração (dt em segundos; a luta anda no passo fixo do motor)
  function step(d, dt) {
    d.t += dt;
    // rastro: quem usa anda de um lado para o outro (o chão fica com o elemento por onde passa)
    if (d.ab.kind === 'trail' && d.fc.home) { const ph = d.t * 1.4; d.fc.x = d.fc.home.x + Math.sin(ph) * 40; d.fc.vx = Math.cos(ph) * 56; d.fc.y = d.fc.home.y + Math.sin(ph * 2) * 8; }
    d.acc += dt;
    while (d.acc >= SIM_DT) {
      d.b.update(SIM_DT); d.acc -= SIM_DT;
      if (d.fired == null && (d.b.fx.some((x) => (x.type === 'skill' || x.type === 'skillHit') && x.ab && abilityBaseId(x.ab.id) === d.id)
        || d.b.projectiles.some((p) => p.ab && abilityBaseId(p.ab.id) === d.id))) d.fired = d.t;
    }
    if (d.queue.length) { const now = d.queue.filter((q) => q.t <= d.t); d.queue = d.queue.filter((q) => q.t > d.t); for (const q of now) q.fn(); }
    if (d.t >= d.next) { use(d); d.next = d.t + (d.ab.duration && d.ab.duration > 2 ? Math.min(5, d.ab.duration + 1.4) : 2.6); }
  }
  // desenha o recorte (cw: largura do recorte, centrado na ação; em telas estreitas fica um pouco menor que CROP.w)
  function draw(d, canvas, scale, cw) {
    if (!d.r) { d.r = new BattleRenderer(document.createElement('canvas'), d.b, {}); d.r.drawHud = () => {}; d.r.drawBanner = () => {}; d.r.drawTrainers = () => {}; }
    d.r.render();
    cw = cw || CROP.w;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(d.r.canvas, CROP.x + ((CROP.w - cw) >> 1), CROP.y, cw, CROP.h, 0, 0, cw * scale, CROP.h * scale);
  }

  // ---------------- na tela ----------------
  // Põe a demonstração num elemento: um canvas com o recorte ampliado por número inteiro (o.scale ou o maior que
  // cabe na largura do elemento) que anima enquanto está à vista e para sozinho quando sai da página.
  // Devolve { canvas, replay(), set(opções), destroy() }.
  function mount(host, id, o) {
    o = Object.assign({}, o || {});
    const canvas = document.createElement('canvas');
    canvas.className = 'abdemo-canvas';
    let scale = 0, cw = CROP.w, frames = 0;
    const fit = () => {
      // (mede quem envolve o quadro: o quadro em si acompanha o canvas). Ampliação inteira; se a largura não dá
      // para o recorte inteiro, ele fica mais estreito (até MIN_W) em vez de cair para uma ampliação menor
      const w = ((host.parentElement ? host.parentElement.clientWidth : host.clientWidth) - (host.offsetWidth - host.clientWidth)) || CROP.w * 2;
      const s = o.scale || Math.max(1, Math.min(o.maxScale || 3, Math.floor(w / MIN_W)));
      const c = Math.max(MIN_W, Math.min(CROP.w, Math.floor(w / s)));
      if (s !== scale || c !== cw) { scale = s; cw = c; canvas.width = cw * s; canvas.height = CROP.h * s; }
    };
    fit();
    host.appendChild(canvas);
    let d = null, raf = 0, last = 0, visible = true, seen = false, dead = false;
    const build = () => { try { d = setup(id, o); } catch (e) { d = null; if (typeof console !== 'undefined') console.error('demonstração', id, e); } };
    build();
    const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((en) => { visible = en.some((x) => x.isIntersecting); }) : null;
    if (io) io.observe(canvas);
    const loop = (now) => {
      raf = 0;
      if (dead) return;
      if (canvas.isConnected) { if (!seen || ++frames % 30 === 0) fit(); seen = true; }
      else if (seen) { destroy(); return; }
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      if (d && visible && !document.hidden) {
        try { step(d, dt); draw(d, canvas, scale, cw); } catch (e) { d = null; if (typeof console !== 'undefined') console.error('demonstração', id, e); }
      }
      raf = requestAnimationFrame(loop);
    };
    function destroy() { dead = true; if (raf) cancelAnimationFrame(raf); raf = 0; if (io) io.disconnect(); d = null; }
    raf = requestAnimationFrame(loop);
    return {
      canvas,
      replay() { if (d) d.next = d.t; },
      set(o2) { Object.assign(o, o2); build(); },
      destroy,
    };
  }

  return { setup, step, draw, mount, racesOf, CROP, PART_OF_SLOT };
})();
