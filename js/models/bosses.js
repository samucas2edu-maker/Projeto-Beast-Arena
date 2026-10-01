'use strict';
// =============================================================
// CHEFES — criaturas inteiras, feitas à mão, sem a biologia de partes dos monstros comuns: um dragão é um
// dragão inteiro, uma serpente marinha é uma serpente inteira. Cada chefe tem modelo, paleta e poses
// próprias (as cores sorteadas do monstro, mon.colors, não mudam nada; o Soberano tem as dele, mon.tint):
//  - walk: caminhada / ondulação / bater de asas;
//  - atk -1 (preparação e golpe carregado): empina, abre as asas, puxa a cabeça para trás;
//  - atk 1 (golpe): avança a cabeça e abre a boca.
// Registrados como 'boss:<modelo>' (o monstro aponta com mon.model; dados em js/data/bosses.js).
// Unidades = pixels no tamanho 1,0; olha para +z; chão em y = 0.
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, spike, zigSpike, spark, flame, flameFan, ember, bubble, bubbles,
    waterSail, rockPlate, rockCluster, crystal, crystalCluster, moss, spine, drawSpine, rampList,
    membraneWing, featherWing, headSteady, tailLag, wingGlide, v3 } = Models.kit;
  const { rampHex } = Forge;
  const K = packRgba(22, 16, 30, 255);

  // ---------------- cores do chefe ----------------
  // Cada chefe troca os materiais pelas cores dele (o resto fica como o da família): '#hex', { c: '#hex',
  // shiny/emissive } ou { list: [6 cores, do contorno ao brilho], emissive } (degradê pronto, como o fogo);
  // eye: o brilho dos olhos. O Soberano (regional) nasce com as suas cores (mon.tint, sorteado no servidor; ver
  // BOSS_TINT em js/data/bosses.js): tint.v escolhe uma das variações da criatura (a 0 é a original) e tint.h/s/l
  // dão a cada um o seu toque (giro pequeno do matiz, saturação e brilho) em todas as cores, inclusive nos olhos.
  // O Boss Global não tem tom: as cores dele são fixas, iguais para todos.
  function tintHex(hex, t) {
    const [h, s, l] = rgbToHsl(...hexToRgb(hex)), k = +t.l || 1;
    // clarear não estoura em branco e escurecer não vira preto (cores que já estão nos extremos ficam como estão)
    const nl = k > 1 ? Math.min(l * k, Math.max(l, 0.95)) : Math.max(l * k, Math.min(l, 0.04));
    return rgbToHex(...hslToRgb(h + (+t.h || 0), Math.min(1, s * (+t.s || 1)), nl));
  }
  const tintColor = (o, t) => typeof o === 'string' ? tintHex(o, t)
    : o.list ? Object.assign({}, o, { list: o.list.map((x) => tintHex(x, t)) }) : Object.assign({}, o, { c: tintHex(o.c, t) });
  function bossLook(base, variants = []) {
    const memo = new Map();
    const colors = (mon) => {
      const t = mon && mon.tint;
      if (!t || typeof t !== 'object') return base;
      const key = t.v + '|' + t.h + '|' + t.s + '|' + t.l;
      let out = memo.get(key);
      if (!out) {
        const n = variants.length + 1, i = ((Math.floor(+t.v || 0) % n) + n) % n;
        const src = Object.assign({}, base, i ? variants[i - 1] : null);
        out = {};
        for (const k in src) out[k] = tintColor(src[k], t);
        if (memo.size > 200) memo.clear();
        memo.set(key, out);
      }
      return out;
    };
    return {
      eye: (mon) => colors(mon).eye,
      palette(mon, pal) {
        const mats = pal.slice(), cols = colors(mon);
        for (const k in cols) {
          if (k === 'eye') continue;
          const o = cols[k];
          mats[M[k]] = typeof o === 'string' ? rampHex(o) : o.list ? rampList(o.list, o) : rampHex(o.c, o);
        }
        return mats;
      },
    };
  }
  const glowEye = (hex) => { const [r, g, b] = hexToRgb(hex); return packRgba(r, g, b, 255); };

  // ============================================================
  // DRAGÃO DA TORMENTA (enorme): dragão inteiro de peito erguido, pescoço alto em S, asas de morcego abertas
  // para cima (ossos, dedos e membranas), chifres em raio e cristais de tempestade na espinha; a cauda longa
  // termina numa lâmina de raio. Escamas índigo, barriga dourada, membranas violeta.
  // ============================================================
  function dragon(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.atk || 0, fly = !!pose.fly, fl = pose.flap || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const by = 8.6 + rear * 1.4 - Math.abs(w) * 0.3;
    // ---------- tronco: peito alto, quadril mais baixo ----------
    B.E(0, by - 0.4, -3.4, 5.4, 5.0, 7.4, M.body, { g: G.body });
    B.E(0, by + 1.8 + rear, 3.6 + lunge * 0.8, 5.6, 6.2, 5.0, M.body, { k: 2.4, g: G.body });
    B.E(0, by + 0.6 + rear, 6.8 + lunge * 0.8, 3.6, 4.6, 1.8, M.belly, { k: 1.2, g: G.body });            // peito dourado
    for (let i = 0; i < 5; i++) B.E(0, by - 4.1, 3.6 - i * 2.2, 2.8 - i * 0.2, 0.7, 1.2, M.belly, { k: 0.8, g: G.body });
    // ---------- pernas (quatro, garras de marfim) ----------
    // no ar (voando) as patas ficam recolhidas junto da barriga, um pouco para trás
    const up = fly ? by - 6.4 : 0;
    const leg = (x, z, g, ph, front) => {
      const lift = Math.max(0, ph) * 1.4 + up, zf = z + ph * 2.4 - (fly ? 2.0 : 0);
      if (front) {
        B.C(x, by + 0.6, z, x * 1.1, 3.6 + lift, zf + 1.0, 2.0, 1.6, M.body, { k: 1.2, g });
        B.C(x * 1.1, 3.6 + lift, zf + 1.0, x * 1.12, 1.1 + lift, zf + 1.8, 1.6, 1.3, M.body, { k: 0.8, g });
      } else {
        B.E(x, by - 0.6, z, 2.8, 3.8, 3.6, M.body, { k: 1.6, g: G.body });
        B.C(x, by - 3.2, z + 0.4, x * 1.05, 1.2 + lift, zf + 1.0, 1.8, 1.4, M.body, { k: 1.0, g });
      }
      B.E(x * 1.1, 1.0 + lift, zf + 1.8, 1.8, 1.0, 2.0, M.dark, { k: 0.5, g });
      for (const d of [-0.75, 0, 0.75]) B.C(x * 1.1 + d, 0.8 + lift, zf + 3.0, x * 1.1 + d * 1.3, 0.2 + lift, zf + 4.4, 0.46, 0.12, M.claw, { k: 0, g });
    };
    leg(3.6, 4.4 - rear * 1.2, G.fl, w, true); leg(-3.6, 4.4 - rear * 1.2, G.fr, -w, true);
    leg(4.0, -7.4, G.hl, -w, false); leg(-4.0, -7.4, G.hr, w, false);
    // ---------- cauda longa (ondula ao andar; no ar, uma onda desce por ela no ritmo da batida) com lâmina de raio ----------
    const ph = fly && pose.wing && pose.wing.ph >= 0 ? pose.wing.ph : null;
    const tail = spine(9, ph != null
      ? { z0: -10, z1: -29, y0: by - 1.2, y1: by - 3.0, r0: 3.2, r1: 0.8, amp: 1.6, waves: 0.75, phase: 0.4, lift: 2.0, taper: 1.1,
        vamp: 3.4, vwaves: 0.8, vphase: -ph * Math.PI * 2 + 1.2 }
      : { z0: -10, z1: -29, y0: by - 1.2, y1: fly ? by - 3.0 : 2.6, r0: 3.2, r1: 0.8, amp: 3.6 + Math.abs(w || fl * 0.6) * 1.2, waves: 0.75, phase: (w || fl * 0.6) * 1.2, lift: 2.0, taper: 1.1 });
    drawSpine(B, tail, M.body, { k: 1.1, g: G.tail });
    const te = tail[tail.length - 1];
    zigSpike(B, te.x, te.y + 0.4, te.z, te.x + 2.0, te.y + 6.0, te.z - 3.8, 1.1, { g: G.tail, mat: M.spark });
    zigSpike(B, te.x, te.y, te.z, te.x - 1.8, te.y + 3.6, te.z - 4.6, 0.9, { g: G.tail, mat: M.volt, dir: -1 });
    for (let i = 1; i < tail.length - 1; i += 2) spike(B, tail[i].x, tail[i].y + tail[i].r * 0.8, tail[i].z, tail[i].x, tail[i].y + tail[i].r + 2.0 - i * 0.12, tail[i].z - 1.2, 0.7, M.horn, { g: G.tail });
    // ---------- asas de morcego (Models.kit.membraneWing): giram no ombro com os ossos de tamanho fixo, os dedos abrem
    // na descida e fecham na subida, a membrana vai dos dedos até o flanco. Chefe enorme: batida mais curta e pesada,
    // asas mais erguidas. Na preparação (atk < 0) sobem abertas; no golpe descem. ----------
    const a = pose.wing || wingGlide;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.wingL : G.wingR;
      const k = membraneWing(B, sd, [sd * 4.2, by + 4.4, -2.6], a, {
        g, L: [6.4, 8.2], fingers: [12.4, 12.8, 11.2, 8.8], spread: 112, r: 1.5, mr: 1.3, amp: 0.82, base: [10, 0],
        mat: M.body, skin: M.mark, thumb: M.horn, flank: [sd * 4.6, by + 0.4, -9.0],
      });
      spark(B, k.tips[0][0], k.tips[0][1], k.tips[0][2], 1.3, g);
      spark(B, k.tips[2][0], k.tips[2][1] - 0.4, k.tips[2][2], 1.0, g);
    }
    // ---------- pescoço alto em S ----------
    // no ar a cabeça fica mais parada que o corpo (compensa o sobe e desce da batida)
    const hy = by + 15.2 + rear * 2.4 - lunge * 3.2 + (fly ? headSteady(pose) * 1.4 : 0), hz = 11.4 + lunge * 6.4 - rear * 2.2;
    const neck = [[0, by + 3.4, 6.4], [0, by + 8.2, 7.6 + lunge * 1.6], [0, hy - 4.2, hz - 4.6 + lunge], [0, hy - 1.0, hz - 1.4]];
    B.limb(neck, 3.2, 2.3, M.body, { k: 1.6, g: G.neck2 });
    for (let i = 0; i < 3; i++) B.E(neck[i][0], neck[i][1] - 0.2, neck[i][2] + 2.4, 1.8, 1.4, 1.0, M.belly, { k: 0.6, g: G.neck2 });
    for (let i = 0; i < 4; i++) {
      const p0 = neck[Math.min(3, i)];
      zigSpike(B, p0[0], p0[1] + 2.2, p0[2] - 1.2, p0[0], p0[1] + 4.6, p0[2] - 3.4, 0.9, { g: G.neck2, mat: i % 2 ? M.volt : M.spark, dir: i % 2 ? 1 : -1 });
    }
    // cristais de tempestade ao longo das costas
    for (let i = 0; i < 4; i++) crystal(B, 0, by + 4.4 - i * 0.6, 1.2 - i * 3.0, 0, by + 7.8 - i * 0.8, -0.8 - i * 3.0, 1.3 - i * 0.12, M.spark, G.body);
    // ---------- cabeça (maior, focinho longo, boca que abre) ----------
    const open = lunge * 1.8 + rear * 0.7;
    B.E(0, hy, hz, 3.6, 3.2, 3.8, M.body, { k: 1.4, g: G.head });
    B.E(0, hy - 0.5, hz + 4.2, 2.5, 1.8, 3.6, M.body, { k: 1.2, g: G.head });                         // focinho
    B.E(0, hy + 1.2, hz + 2.2, 2.9, 0.9, 2.6, M.body2, { k: 0.8, g: G.head });                         // sobrancelha
    B.E(0, hy - 2.3 - open, hz + 3.8, 2.1, 0.85, 3.3, M.belly, { k: 0.8, g: G.head });               // mandíbula
    for (const sd of [1, -1]) {
      for (const dz of [5.2, 6.6]) B.C(sd * 1.3, hy - 1.4, hz + dz, sd * 1.35, hy - 2.7 - open * 0.5, hz + dz + 0.3, 0.34, 0.1, M.claw, { k: 0, g: G.head });   // presas
      B.E(sd * 1.0, hy + 0.5, hz + 7.2, 0.45, 0.35, 0.4, M.dark, { k: 0, g: G.head });                // narinas
      zigSpike(B, sd * 1.8, hy + 2.2, hz - 2.0, sd * 3.6, hy + 6.4, hz - 8.2, 0.95, { dir: sd, g: G.ear, mat: M.horn });   // chifres em raio, para trás
      B.C(sd * 3.2, hy - 0.4, hz - 0.8, sd * 6.0, hy - 1.8, hz - 4.0, 0.9, 0.15, M.horn, { k: 0.2, g: G.ear });            // espinhos da face
      B.C(sd * 2.8, hy - 1.8, hz + 0.2, sd * 4.6, hy - 3.8, hz - 2.0, 0.6, 0.12, M.horn, { k: 0.2, g: G.ear });
    }
    if (open > 0.3) B.E(0, hy - 1.5 - open * 0.5, hz + 5.6, 1.3, 0.5 + open * 0.25, 1.6, M.spark, { k: 0, g: G.head });   // raio na boca
    B.headEyes(0, hy + 0.6, hz + 0.6, 3.6, 3.2, 3.8, 40, 0.4, eyePattern('glow', 1.0, glowEye(DRAGON.eye(mon))));
    B.hover = 0;
    return B;
  }

  // ============================================================
  // DAMA DAS ÁGUAS (enorme): serpente marinha inteira, rastejando. O corpo longo fica todo no chão em S e
  // uma onda corre dele até a cauda (pose.walk = fase da onda: 0, 1, 2 e -1 são os quatro quadros do rastejar,
  // ver SLITHER em render.js); a parte da frente se ergue como uma naja, com a cabeça olhando para a frente.
  // Cabeça de dragão marinho com véus de barbatana e uma pérola na fronte. Escamas azul-marinho, ventre
  // perolado, barbatanas turquesa, faixas escuras no lombo.
  // ============================================================
  function serpent(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    // ---------- corpo deitado em S: do pescoço (frente) até a ponta da cauda ----------
    const N = 15, ph = w * Math.PI / 2;
    const body = [];
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const r = lerp(2.7, 0.55, Math.pow(t, 1.15));
      const amp = (2.2 + 3.4 * Math.sin(Math.PI * Math.min(1, t * 1.15))) * (1 - t * 0.25);
      body.push({ x: Math.sin(t * 1.3 * Math.PI * 2 - ph) * amp * Math.min(1, t * 4 + 0.15), y: r * 0.92, z: lerp(2.4, -27, t), r });
    }
    const band = (x, y, z) => Math.sin(z * 0.95 + Math.sin(x * 0.4)) > 0.55 && y > 0.9;
    drawSpine(B, body, M.body, { k: 1.1, g: G.body, mat2: M.mark, pat: band });
    // barbatana ao longo do lombo e leque na ponta da cauda
    for (let i = 1; i < N - 2; i += 2) {
      const p = body[i];
      spike(B, p.x, p.y + p.r * 0.7, p.z, p.x, p.y + p.r + 1.3 - i * 0.05, p.z - 1.0, 0.5, M.acc, { g: G.deco });
    }
    const te = body[N - 1], tp = body[N - 2];
    for (const sd of [1, -1]) B.E(te.x + sd * 1.1, te.y + 0.4, te.z - 0.8, 0.35, 1.6, 2.4, M.mark, { k: 0.5, g: G.tail, rot: [0, Math.atan2(te.x - tp.x, te.z - tp.z) * 180 / Math.PI, sd * 40] });
    // ---------- pescoço erguido (naja): sai da frente do corpo e sobe; preparação recua, golpe avança ----------
    const b0 = body[0];
    const hy = 14.2 + rear * 2.2 - lunge * 4.6, hz = 8.4 + lunge * 6.0 - rear * 2.6, hx = b0.x * 0.25;
    const sway = w ? Math.sin(ph) * 0.6 : 0;
    const neck = [[b0.x, b0.y, b0.z], [b0.x * 0.7 + sway, 3.6, 4.6], [b0.x * 0.4 + sway, 7.6 + rear * 0.6, 6.4 - rear * 0.6], [hx - sway * 0.4, 11.0 + rear * 1.4 - lunge * 2.4, 7.0 + lunge * 2.6 - rear * 1.6], [hx, hy - 1.6, hz - 1.4]];
    B.limb(neck, 2.7, 1.9, M.body, { k: 1.3, g: G.body });
    for (let i = 1; i < neck.length - 1; i++) {                                                          // ventre perolado
      const p = neck[i], q = neck[i + 1];
      B.C(p[0], p[1], p[2] + 1.7, q[0], q[1], q[2] + 1.5, 1.2, 1.0, M.belly, { k: 0.8, g: G.body });
    }
    // capelo de naja: barbatanas abertas dos lados do pescoço
    const mid = neck[2];
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.fl : G.fr;
      B.E(mid[0] + sd * 2.8, mid[1] + 0.6 + rear, mid[2] - 0.6, 0.4, 3.0, 2.6, M.mark, { k: 0.8, g, rot: [sd * -14, 8, sd * (40 + rear * 16)] });
    }
    // crista de barbatana na nuca (véu d'água)
    for (let i = 2; i < neck.length; i++) {
      const p = neck[i];
      B.E(p[0], p[1] + 0.8, p[2] - 2.2, 0.4, 2.0, 1.5, M.mark, { k: 0.8, g: G.deco, rot: [18, 0, 0] });
      B.C(p[0], p[1] + 0.2, p[2] - 1.6, p[0], p[1] + 2.4, p[2] - 3.8, 0.3, 0.12, M.acc, { k: 0, g: G.deco });
    }
    // ---------- cabeça de dragão marinho, olhando para a frente e um pouco para baixo ----------
    const open = lunge * 1.6 + rear * 0.5;
    B.E(hx, hy, hz, 2.9, 2.6, 3.3, M.body, { k: 1.3, g: G.head, rot: [0, 14, 0] });
    B.E(hx, hy - 1.1, hz + 3.2, 2.0, 1.4, 3.0, M.body, { k: 1.0, g: G.head, rot: [0, 18, 0] });        // focinho
    B.E(hx, hy - 2.5 - open, hz + 2.6, 1.7, 0.6, 2.6, M.belly, { k: 0.6, g: G.head, rot: [0, 18, 0] }); // mandíbula
    for (const sd of [1, -1]) {
      B.E(hx + sd * 3.2, hy + 0.6, hz - 1.0, 0.45, 2.8, 2.4, M.mark, { k: 0.6, g: G.ear, rot: [0, sd * 30, sd * -44] });   // barbatana-orelha
      for (let i = 0; i < 3; i++) B.C(hx + sd * (0.9 + i * 0.6), hy + 2.0, hz - 1.2 - i * 0.6, hx + sd * (2.2 + i * 1.8), hy + 3.4 - i * 2.2, hz - 6.2 - i * 1.2, 0.75, 0.2, M.acc, { k: 0.4, g: G.ear });   // véus
      B.C(hx + sd * 1.1, hy - 1.9, hz + 4.6, hx + sd * 1.15, hy - 3.1 - open * 0.5, hz + 5.0, 0.3, 0.1, M.claw, { k: 0, g: G.head });   // presas
      B.C(hx + sd * 1.4, hy - 1.7, hz + 5.2, hx + sd * 3.0, hy - 5.0, hz + 6.0, 0.28, 0.1, M.acc, { k: 0, g: G.head });                   // bigodes
    }
    B.E(hx, hy + 2.3, hz + 1.3, 1.8, 1.0, 0.8, M.shell, { k: 0.3, g: G.deco, rot: [20, 0, 0] });                 // concha
    B.E(hx, hy + 2.6, hz + 1.9, 1.15, 1.15, 1.15, M.pearl, { k: 0, g: G.deco });                                 // pérola
    B.headEyes(hx, hy + 0.2, hz + 0.2, 2.9, 2.6, 3.3, 44, 0.3, eyePattern('glow', 1.0, glowEye(SERPENT.eye(mon))));
    if (open > 0.2) B.E(hx, hy - 1.8, hz + 4.2, 1.0, 0.4 + open * 0.3, 1.1, M.foam, { k: 0, g: G.head });
    B.hover = 0;
    return B;
  }

  // ============================================================
  // REI DO BOSQUE (médio): lobo ancestral curvado para a frente, ombros enormes com uma juba clara, cabeça
  // baixa de presas à mostra, galhada de árvore com folhas, musgo nas costas, colar de pedra com runas
  // acesas e braçadeiras de casca nas patas. Pelagem musgo-escura, olhos verdes.
  // ============================================================
  function wolfKing(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const by = 7.6 + rear * 0.9 - Math.abs(w) * 0.3;
    // tronco: ombros altos e largos, quadril baixo
    B.E(0, by - 0.8, -3.6, 4.0, 3.8, 5.8, M.body, { g: G.body });
    B.E(0, by + 1.6 + rear * 0.6, 2.4 + lunge * 0.8, 5.2, 5.4, 4.8, M.body, { k: 2.4, g: G.body });
    // juba clara em volta dos ombros e do pescoço
    for (let i = 0; i < 11; i++) {
      const a = (i / 10 - 0.5) * 3.4, x = Math.sin(a) * 4.4, y = by + 2.2 + Math.cos(a) * 2.8;
      spike(B, x, y, 5.6 + lunge, x * 1.3, y - 0.4, 3.4 + lunge * 0.6, 1.3, M.mark, { g: G.body });
    }
    B.E(0, by + 1.0 + rear * 0.6, 6.0 + lunge, 3.0, 3.2, 1.8, M.mark, { k: 1.4, g: G.body });           // peito da juba
    for (let i = 0; i < 4; i++) moss(B, (i % 2 ? 1 : -1) * 1.1, by + 3.4 - i * 0.5, -1.6 - i * 2.2, 1.7 - i * 0.2, G.body);
    // colar de pedra com runas acesas
    B.T(0, by + 2.8 + rear * 0.6, 5.2 + lunge, 3.2, 0.8, M.stone, { k: 0.4, g: G.deco, rot: [0, 70, 0] });
    for (const sd of [-1, 0, 1]) B.E(sd * 2.1, by + 1.4 + rear * 0.6, 7.3 + lunge - Math.abs(sd) * 0.9, 0.65, 0.65, 0.45, M.glow, { k: 0, g: G.deco });
    // patas grossas com braçadeiras de casca e garras
    const leg = (x, z, g, ph, front) => {
      const lift = Math.max(0, ph) * 1.2, zf = z + ph * 2.2;
      B.C(x, by - (front ? 0.2 : 1.6), z, x, 1.6 + lift, zf, front ? 1.9 : 1.7, 1.3, M.body, { k: 1.0, g });
      B.C(x, by - 3.0, z + 0.1, x * 1.02, 2.6 + lift, zf + 0.2, 1.45, 1.2, M.wood, { k: 0.4, g });   // casca
      B.E(x, 0.9 + lift, zf + 0.8, 1.4, 0.85, 1.7, M.dark, { k: 0.4, g });
      for (const d of [-0.6, 0, 0.6]) B.C(x + d, 0.6 + lift, zf + 1.9, x + d * 1.2, 0.2 + lift, zf + 3.0, 0.36, 0.1, M.claw, { k: 0, g });
    };
    leg(3.1, 3.6 - rear, G.fl, w, true); leg(-3.1, 3.6 - rear, G.fr, -w, true);
    leg(2.9, -7.0, G.hl, -w, false); leg(-2.9, -7.0, G.hr, w, false);
    // cauda cheia, baixa (ondula)
    B.limb([[0, by - 0.4, -8.8], [w * 1.2, by - 0.2, -11.8], [w * 2.0, by - 1.6, -14.4]], 2.0, 1.4, M.body, { k: 1.2, g: G.tail });
    B.E(w * 2.4, by - 2.2, -15.4, 1.7, 1.5, 2.1, M.mark, { k: 1.0, g: G.tail });
    // cabeça baixa, para a frente
    const hy = by + 3.2 + rear * 3.0 - lunge * 1.4, hz = 8.6 + lunge * 3.4 - rear * 1.2;
    const open = lunge * 1.4 + rear * 0.9;
    B.C(0, by + 2.4, 5.2 + lunge, 0, hy - 0.4, hz - 1.6, 2.7, 2.3, M.body, { k: 1.4, g: G.head });
    B.E(0, hy, hz, 3.0, 2.7, 3.0, M.body, { k: 1.3, g: G.head });
    B.E(0, hy - 0.8, hz + 3.2, 1.8, 1.35, 2.9, M.body, { k: 1.0, g: G.head });                         // focinho longo
    B.E(0, hy + 0.9, hz + 1.4, 2.6, 0.8, 1.9, M.body2, { k: 0.8, g: G.head });                         // cenho franzido
    B.E(0, hy - 0.2, hz + 5.9, 0.8, 0.6, 0.6, M.dark, { k: 0, g: G.head });                           // nariz
    B.E(0, hy - 2.1 - open, hz + 2.8, 1.5, 0.55, 2.4, M.belly, { k: 0.6, g: G.head });               // mandíbula
    for (const sd of [1, -1]) {
      for (const dz of [4.2, 5.2]) B.C(sd * 0.85, hy - 1.5, hz + dz, sd * 0.9, hy - 2.7 - open * 0.6, hz + dz + 0.2, 0.32, 0.1, M.claw, { k: 0, g: G.head });   // presas
      B.C(sd * 2.0, hy + 1.8, hz - 1.0, sd * 3.0, hy + 3.8, hz - 2.4, 1.0, 0.25, M.body, { k: 0.6, g: G.ear });                    // orelhas para trás
      // galhada de árvore, larga e alta, com folhas
      const b0 = [sd * 1.5, hy + 2.4, hz - 1.4];
      B.limb([b0, [sd * 3.0, hy + 5.4, hz - 2.8], [sd * 5.4, hy + 8.0, hz - 4.2], [sd * 8.2, hy + 9.6, hz - 5.0]], 0.8, 0.3, M.wood, { k: 0.3, g: G.ear });
      B.C(sd * 3.0, hy + 5.4, hz - 2.8, sd * 5.8, hy + 6.2, hz - 1.2, 0.45, 0.15, M.wood, { k: 0.2, g: G.ear });
      B.C(sd * 5.4, hy + 8.0, hz - 4.2, sd * 5.2, hy + 11.4, hz - 5.6, 0.4, 0.12, M.wood, { k: 0.2, g: G.ear });
      B.C(sd * 3.8, hy + 6.6, hz - 3.4, sd * 3.2, hy + 9.4, hz - 3.2, 0.35, 0.12, M.wood, { k: 0.2, g: G.ear });
      for (const [x, y, z] of [[8.0, 9.8, -5.0], [5.8, 6.4, -1.2], [5.2, 11.6, -5.6], [3.2, 9.6, -3.2]]) B.E(sd * x, hy + y, hz + z, 0.9, 0.65, 0.9, M.leaf, { k: 0.4, g: G.ear });
    }
    B.E(0, hy + 1.6, hz + 2.4, 0.4, 0.4, 0.3, M.glow, { k: 0, g: G.deco });                              // runa na testa
    B.headEyes(0, hy + 0.3, hz + 0.3, 3.0, 2.7, 3.0, 34, 0.3, eyePattern('glow', 1.0, glowEye(WOLF.eye(mon))));
    B.hover = 0;
    return B;
  }

  // ============================================================
  // REI ESPECTRAL (pequeno): rei fantasma que flutua, alto e magro, de capuz pontudo e manto que se abre em
  // farrapos no ar; no rosto só a sombra e dois olhos acesos; a coroa de prata flutua sobre o capuz; mãos
  // de osso com correntes e uma lanterna de almas. Manto azul-noite com barra turquesa que brilha.
  // ============================================================
  function wraithKing(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const cy = 10.8 - Math.abs(w) * 0.4 + rear * 0.8, lean = lunge * 1.8 - rear * 0.8;
    // manto: afina no peito e se abre embaixo, em farrapos
    B.C(0, cy + 3.6, lean * 0.6, w * 0.6, cy - 4.6, -0.4, 2.8, 6.4, M.cloth2, { k: 2.0, g: G.body });
    B.E(0, cy + 3.4, lean * 0.6, 4.4, 1.9, 3.0, M.cloth2, { k: 1.4, g: G.body });                      // ombros
    for (const sd of [1, -1]) B.E(sd * 4.2, cy + 4.2, lean * 0.6, 1.8, 1.2, 2.0, M.steel, { k: 0.4, g: G.deco, rot: [0, 0, sd * -20] });   // ombreiras
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, r = 5.2;
      const x0 = Math.sin(a) * r, z0 = Math.cos(a) * r * 0.8 - 0.4;
      B.C(x0, cy - 4.4, z0, x0 * 1.15 + w * 0.8, cy - 9.2 - (i % 3) * 1.2, z0 * 1.1 - 1.0, 1.25, 0.15, M.cloth2, { k: 0.8, g: G.body });
      B.C(x0, cy - 4.2, z0, x0 * 1.05, cy - 5.4, z0 * 1.05, 1.3, 1.0, M.glow, { k: 0.3, g: G.deco });     // barra que brilha
    }
    // gola alta em leque
    for (let i = 0; i < 5; i++) { const t = i / 4 - 0.5; B.C(t * 5.0, cy + 4.4, lean * 0.6 - 1.4, t * 7.6, cy + 8.6, lean * 0.6 - 2.6, 0.7, 0.2, M.cloth, { k: 0.6, g: G.deco }); }
    // capuz pontudo com o rosto de sombra
    const hy = cy + 7.4, hz = lean;
    B.E(0, hy, hz, 2.8, 3.0, 2.8, M.cloth2, { k: 1.2, g: G.head });
    B.C(0, hy + 1.6, hz - 0.6, 0, hy + 5.2, hz - 2.8, 1.9, 0.2, M.cloth2, { k: 0.8, g: G.head });       // ponta do capuz
    B.E(0, hy - 0.3, hz + 1.4, 2.0, 2.2, 1.4, M.dark, { k: 0.8, g: G.head });                          // sombra do rosto
    for (const sd of [1, -1]) B.eye(sd * 0.9, hy + 0.2, hz + 2.7, sd * 0.2, 0.05, 1, () => Models.kit.pat(['WG', 'GG'], { W: glowEye('#ffffff'), G: glowEye(WRAITH.eye(mon)) }), 0.2);
    // coroa de prata flutuando sobre o capuz
    const ky = hy + 4.2 + Math.sin((w + 1) * 1.6) * 0.3;
    B.T(0, ky, hz - 0.4, 2.2, 0.42, M.steel, { k: 0.2, g: G.deco, rot: [0, 0, 10] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      B.C(Math.sin(a) * 2.2, ky, hz - 0.4 + Math.cos(a) * 2.2, Math.sin(a) * 2.5, ky + 1.8 + (i % 2) * 0.8, hz - 0.4 + Math.cos(a) * 2.5, 0.42, 0.1, M.steel, { k: 0.1, g: G.deco });
    }
    B.E(0, ky + 0.2, hz + 1.9, 0.55, 0.55, 0.4, M.glow, { k: 0, g: G.deco });
    // braços longos, mãos de osso e correntes
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      const reach = sd > 0 ? lunge * 2.6 : rear * 1.2;
      const sh = [sd * 3.8, cy + 3.2, lean * 0.6], hand = [sd * 5.8, cy - 0.6 + rear * 2.6, 2.4 + reach];
      B.C(sh[0], sh[1], sh[2], hand[0], hand[1] + 0.8, hand[2] - 0.6, 1.4, 1.2, M.cloth2, { k: 0.8, g });
      B.C(hand[0], hand[1] + 1.0, hand[2] - 0.4, hand[0], hand[1] + 0.2, hand[2], 1.25, 1.25, M.glow, { k: 0.2, g });   // punho que brilha
      for (const d of [-0.5, 0, 0.5]) B.C(hand[0], hand[1], hand[2], hand[0] + d, hand[1] - 1.6, hand[2] + 0.8, 0.28, 0.12, M.bone, { k: 0, g });
      for (let i = 0; i < 4; i++) B.T(hand[0] + sd * 0.3, hand[1] - 1.0 - i * 0.9, hand[2] - 1.0, 0.45, 0.16, M.steel, { k: 0, g, rot: [i % 2 ? 90 : 0, 0, 90] });
    }
    // lanterna de almas na mão direita
    const lx = -6.0, ly = cy - 3.8 + rear * 2.6, lz = 2.8 + lunge * 1.2;
    B.C(lx, ly + 2.2, lz, lx, ly + 1.2, lz, 0.18, 0.18, M.steel, { k: 0, g: G.deco });
    B.X(lx, ly, lz, 1.4, 1.8, 1.4, 0.4, M.steel, { k: 0, g: G.deco });
    B.E(lx, ly, lz + 0.3, 1.2, 1.5, 1.2, M.glow, { k: 0, g: G.deco });
    // almas girando em volta
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + w * 0.8;
      B.E(Math.sin(a) * 7.2, cy + 0.6 + i * 1.8, Math.cos(a) * 4.6 - 1, 0.6, 0.85, 0.6, M.glow, { k: 0, g: G.deco });
      B.C(Math.sin(a) * 7.2, cy + 0.6 + i * 1.8, Math.cos(a) * 4.6 - 1, Math.sin(a - 0.5) * 7.6, cy - 0.6 + i * 1.8, Math.cos(a - 0.5) * 4.8 - 1, 0.4, 0.1, M.glow, { k: 0.3, g: G.deco });
    }
    B.hover = 3.4;
    return B;
  }

  // ============================================================
  // RAINHA DO LODO (média): um monte de lama viva que sobe do chão como uma rainha, com muitos olhos acesos,
  // boca larga de dentes de osso, braços de lama e uma coroa de ossos e juncos. Poças tóxicas em volta.
  // ============================================================
  function slimeQueen(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const sq = Math.abs(w) * 0.5;
    B.E(0, 1.0, 0, 11.5 + sq, 2.2, 9.2, M.body, { k: 2.4, g: G.body });                                     // base espalhada
    B.E(0, 6.6 + rear, 0.4 + lunge, 7.8 + sq, 7.2 + rear - sq, 6.8, M.body, { k: 3.0, g: G.body });           // corpo em monte
    const hy = 13.2 + rear * 1.6 - lunge * 0.6, hz = 1.4 + lunge * 1.8;
    B.E(0, hy, hz, 5.2, 4.6, 4.6, M.body, { k: 2.6, g: G.head });                                           // "cabeça" da rainha
    // escorridos e bolhas
    for (const [x, y, z, l] of [[-5.6, 9, 4.2, 4], [4.8, 10.6, 4.6, 5], [6.8, 6, 3, 3], [-7, 5, 2, 3], [1.6, 14.8, 5.2, 4]]) B.C(x, y, z, x * 1.02, y - l, z + 0.4, 1.0, 0.55, M.body, { k: 1.2, g: G.body });
    for (const [x, y, z, r] of [[-3.4, 8.8, 5.8, 0.9], [3.2, 5.2, 6.2, 1.1], [-6.4, 3.2, 5.4, 0.8], [5.8, 11.8, 3.6, 0.7]]) B.E(x, y, z, r, r, r, M.belly, { k: 0.3, g: G.deco });
    // olhos acesos espalhados pelo corpo
    const eyeP = () => Models.kit.pat(['GG', 'GG'], { G: glowEye(SLIME.eye(mon)) });
    for (const [x, y, z] of [[-2.2, hy + 1.2, hz + 4.2], [2.2, hy + 1.2, hz + 4.2], [0, hy + 2.8, hz + 3.6], [-4.8, 9.6, 5.8], [5.2, 8.2, 5.6], [-2.6, 5.0, 6.6], [3.6, 12.6, 5.0]]) B.eye(x, y, z, x * 0.08, 0.1, 1, eyeP, 0.2);
    // boca larga com dentes de osso
    const open = lunge * 1.4 + rear * 0.8;
    B.E(0, hy - 2.0, hz + 4.0, 3.2, 0.7 + open * 0.6, 1.0, M.dark, { k: 0.4, g: G.head });
    for (let i = -2; i <= 2; i++) B.C(i * 1.2, hy - 1.4, hz + 4.6, i * 1.25, hy - 2.4 - open * 0.3, hz + 4.8, 0.32, 0.1, M.bone, { k: 0, g: G.head });
    // coroa de ossos e juncos
    B.T(0, hy + 3.8, hz - 0.4, 3.2, 0.55, M.bone, { k: 0.2, g: G.deco });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4, cx = Math.sin(a) * 3.2, cz = hz - 0.4 + Math.cos(a) * 3.2;
      B.C(cx, hy + 3.8, cz, cx * 1.2, hy + 6.6 + (i % 2) * 1.4, cz, 0.5, 0.12, i % 2 ? M.leaf : M.bone, { k: 0.1, g: G.deco });
    }
    B.E(0, hy + 4.4, hz + 2.8, 0.7, 0.7, 0.5, M.glow, { k: 0, g: G.deco });
    // braços de lama que sobem dos lados (golpe: descem para a frente)
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      B.limb([[sd * 6.4, 7.4, 1.4], [sd * 9.6, 10.4 + rear * 2.6 - lunge, 2.4 + lunge * 2.4], [sd * 10.4, 13.6 + rear * 3.4 - lunge * 3, 3.2 + lunge * 4.4], [sd * 9.6, 15.2 + rear * 3.6 - lunge * 4.6, 4.2 + lunge * 5.6]], 2.0, 0.9, M.body, { k: 1.2, g });
      for (const d of [-0.7, 0.7]) B.C(sd * 9.6, 15.2 + rear * 3.6 - lunge * 4.6, 4.2 + lunge * 5.6, sd * (9.6 + d), 16.6 + rear * 3.8 - lunge * 5.4, 5.2 + lunge * 6.2, 0.45, 0.12, M.bone, { k: 0, g });
    }
    B.hover = 0;
    return B;
  }

  // ============================================================
  // COLOSSO DE PEDRA (enorme): gigante de rocha curvado, braços enormes apoiados nos punhos, pernas-pilar,
  // cabeça pequena de olhos acesos, um cristal pulsando no peito, musgo e cristais nas costas.
  // ============================================================
  function golem(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const by = 12.6 + rear * 1.2 - Math.abs(w) * 0.4;
    // pernas-pilar
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.hl : G.hr, ph = sd * w, lift = Math.max(0, ph) * 1.2;
      B.X(sd * 3.6, 3.6 + lift, ph * 1.8, 2.6, 3.8, 2.8, 1.0, M.stone, { k: 0.6, g, rot: [0, sd * 8, 0] });
      B.X(sd * 3.8, 1.0 + lift, ph * 1.8 + 0.8, 3.0, 1.2, 3.4, 0.8, M.rock, { k: 0.4, g });
    }
    // tronco de rocha
    B.X(0, by - 2.4, -0.6, 5.4, 3.4, 4.2, 1.8, M.stone, { k: 1.4, g: G.body, rot: [0, 0, 0] });
    B.E(0, by + 2.6 + rear * 0.6, 0.8 + lunge * 1.2, 7.8, 5.8, 5.6, M.stone, { k: 2.0, g: G.body });
    for (const sd of [1, -1]) B.E(sd * 7.4, by + 5.0 + rear, 0 + lunge, 3.8, 3.2, 3.6, M.rock, { k: 1.2, g: G.body });   // ombros
    // cristal no peito (pulsa) e rachaduras que brilham
    B.E(0, by + 2.8 + rear * 0.6, 5.8 + lunge * 1.2, 1.9, 2.4, 1.2, M.glow, { k: 0, g: G.deco });
    crystal(B, 0, by + 1.6 + rear * 0.6, 5.6 + lunge * 1.2, 0, by + 4.8 + rear * 0.6, 6.4 + lunge * 1.2, 1.2, M.crystal, G.deco);
    for (const [x0, y0, x1, y1] of [[-1.8, 3.8, -4.2, 6.4], [1.8, 1.4, 4.6, -0.6], [-1.4, 0.8, -3.6, -1.8]]) B.C(x0, by + y0, 6.0 + lunge, x1, by + y1, 5.2 + lunge, 0.32, 0.18, M.glow, { k: 0, g: G.deco });
    // musgo e cristais nas costas
    for (const [x, z] of [[-4, -2], [3, -3], [0, -4.6]]) moss(B, x, by + 6.6 + rear, z, 2.0, G.body);
    crystalCluster(B, 0, by + 5.4, -4.8, 1.2, 3, { back: 1.2, g: G.body });
    // cabeça pequena, afundada entre os ombros
    const hy = by + 8.4 + rear * 1.4 - lunge * 1.2, hz = 3.6 + lunge * 2.4;
    B.X(0, hy, hz, 2.4, 2.0, 2.2, 0.9, M.stone, { k: 0.8, g: G.head });
    B.X(0, hy + 1.2, hz + 0.6, 2.8, 0.7, 2.0, 0.5, M.rock, { k: 0.4, g: G.head });                          // sobrancelha
    for (const sd of [1, -1]) B.eye(sd * 1.0, hy - 0.2, hz + 2.3, 0, 0, 1, () => Models.kit.pat(['GG'], { G: glowEye(GOLEM.eye(mon)) }), 0.2);
    // braços enormes apoiados nos punhos (golpe: um punho sobe e desce)
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      const up = sd > 0 ? rear * 7 - lunge * 1.5 : rear * 2;
      const sh = [sd * 8.2, by + 4.4 + rear, lunge], el = [sd * 10.4, by - 1.4 + up * 0.7, 2.6 + lunge * 2.6];
      const fist = [sd * 10.2, 3.2 + up + Math.max(0, sd * w) * 0.8, 5.0 + lunge * 4.4 + sd * w * 1.6];
      B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], 2.6, 2.2, M.stone, { k: 1.0, g });
      B.C(el[0], el[1], el[2], fist[0], fist[1] + 1.6, fist[2], 2.2, 2.0, M.stone, { k: 1.0, g });
      B.X(fist[0], fist[1], fist[2], 2.8, 2.6, 2.8, 1.2, M.rock, { k: 0.8, g, rot: [0, sd * 12, 0] });
      crystal(B, sh[0], sh[1] + 2.4, sh[2] - 0.6, sh[0] * 1.1, sh[1] + 5.4, sh[2] - 1.8, 0.9, M.crystal, g);
    }
    B.hover = 0;
    return B;
  }

  // ============================================================
  // FÚRIA DOS CÉUS (média): pássaro-trovão, asas de penas com as pontas amarelas, crista de raios, bico dourado,
  // garras e cauda em leque. Penas azul-tempestade, olhos acesos. No ar o corpo deita para a frente (as aves voam
  // de corpo quase na horizontal), as garras vão recolhidas para trás e a cabeça fica de nível, mais parada que o
  // corpo; as asas giram no ombro (Models.kit.featherWing) e a cauda acompanha a batida com atraso.
  // ============================================================
  function thunderbird(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.atk || 0, fly = !!pose.fly;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const hip = 6.4 + rear * 0.8 - Math.abs(w) * 0.3;
    // o corpo gira em volta do centro dele (cy): de pé no chão, deitado para a frente no ar (menos ao empinar)
    const cy = hip + 5.2, tilt = fly ? 34 - rear * 18 + lunge * 8 : 0;
    const ct = Math.cos(tilt * Math.PI / 180), st = Math.sin(tilt * Math.PI / 180);
    const T = (x, y, z) => [x, cy + (y - cy) * ct - z * st, (y - cy) * st + z * ct];   // ponto do corpo -> modelo
    B.push([0, cy, 0], 0, tilt, 0, 1);
    // pernas e garras (no ar ficam recolhidas, garras para trás)
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.hl : G.hr;
      if (fly) {
        const knee = [sd * 2.4, -6.6, -1.2], foot = [sd * 2.2, -7.6, -4.2];
        B.C(sd * 2.2, hip - cy, 0.2, knee[0], knee[1], knee[2], 1.0, 0.8, M.beak, { k: 0.6, g });
        B.C(knee[0], knee[1], knee[2], foot[0], foot[1], foot[2], 0.8, 0.7, M.beak, { k: 0.5, g });
        for (const d of [-0.9, 0, 0.9]) B.C(foot[0], foot[1], foot[2], foot[0] + d, foot[1] - 0.9, foot[2] - 1.6, 0.42, 0.12, M.dark, { k: 0, g });
        continue;
      }
      const ph = sd * w, lift = Math.max(0, ph) * 1.0;
      B.C(sd * 2.2, hip - cy, 0.2, sd * 2.4, 2.2 + lift - cy, 0.6 + ph * 1.6, 1.0, 0.8, M.beak, { k: 0.6, g });
      for (const d of [-0.9, 0, 0.9]) B.C(sd * 2.4, 1.2 + lift - cy, 0.8 + ph * 1.6, sd * 2.4 + d, 0.3 + lift - cy, 2.6 + ph * 1.6, 0.42, 0.12, M.dark, { k: 0, g });
    }
    // corpo e peito claro
    B.E(0, 0, 0, 4.6, 6.0, 4.2, M.body, { g: G.body, rot: [0, 16 - lunge * 14, 0] });
    B.E(0, -0.4, 2.4 + lunge, 3.2, 4.6, 1.8, M.belly, { k: 1.4, g: G.body });
    // cauda em leque (no ar vem atrasada na batida)
    B.push([0, hip + 1.4 - cy, -3.0], 0, tailLag(pose, 10), 0, 1);
    for (let i = -2; i <= 2; i++) B.C(i * 0.6, 0, 0, i * 2.4, -2.6, -6.4, 1.0, 0.4, i % 2 ? M.mark : M.body, { k: 0.5, g: G.tail });
    zigSpike(B, 0, -1.8, -5.8, 0, 0.8, -9.6, 0.8, { g: G.tail, mat: M.spark });
    B.pop();
    B.pop();
    // asas de penas: giram no ombro, no ritmo da batida (bate mais curto e pesado que as aves pequenas)
    const a = pose.wing || wingGlide;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.wingL : G.wingR;
      const k = featherWing(B, sd, T(sd * 3.6, hip + 8.6, -0.8), a, {
        g, L: [5.0, 6.0, 4.0], p1: 7.0, p2: 8.4, n1: 7, n2: 6, w: 2.0, r: 1.6, fan: 76, nTip: 4, th: 1.3, amp: 0.85, base: [6, 0],
        mat: M.body, feather: M.body, tipMat: M.mark, under: M.belly,
      });
      const e = v3.add(k.tip, v3.mul(k.d3, 4.2));
      spark(B, e[0], e[1], e[2], 1.1, g);
    }
    // pescoço, cabeça, bico e crista de raios: a cabeça fica de nível (no ar, à frente do corpo deitado, compensando o
    // sobe e desce da batida)
    const nb = T(0, hip + 8.6, 1.0);
    const hy = (fly ? cy + 5.4 + headSteady(pose) * 1.2 : hip + 11.4) + rear * 1.2 - lunge * 1.0, hz = (fly ? 5.6 : 2.0) + lunge * 3.0;
    B.C(nb[0], nb[1], nb[2], 0, hy - 1.2, hz - 0.6, 2.4, 2.0, M.body, { k: 1.2, g: G.head });
    B.E(0, hy, hz, 2.6, 2.4, 2.8, M.body, { k: 1.2, g: G.head });
    const open = lunge * 1.2 + rear * 0.6;
    B.C(0, hy - 0.2, hz + 2.4, 0, hy - 1.8, hz + 5.4, 1.3, 0.25, M.beak, { k: 0.3, g: G.head });          // bico curvo
    B.C(0, hy - 1.8, hz + 5.4, 0, hy - 2.9, hz + 5.0, 0.3, 0.1, M.beak, { k: 0.1, g: G.head });             // gancho do bico
    B.C(0, hy - 1.2 - open, hz + 2.2, 0, hy - 2.0 - open, hz + 4.2, 0.8, 0.2, M.beak, { k: 0.2, g: G.head });
    for (const sd of [1, -1]) B.C(sd * 2.0, hy + 1.5, hz + 0.9, sd * 0.5, hy + 0.7, hz + 2.6, 0.45, 0.3, M.dark, { k: 0.2, g: G.head });   // sobrancelha franzida
    for (let i = -1; i <= 1; i++) zigSpike(B, i * 0.9, hy + 1.8, hz - 1.0, i * 2.4, hy + 5.6 - Math.abs(i), hz - 4.4, 0.8, { g: G.ear, mat: i ? M.volt : M.spark, dir: i || 1 });
    B.headEyes(0, hy + 0.3, hz + 0.2, 2.6, 2.4, 2.8, 42, 0.2, eyePattern('glow', 1.0, glowEye(BIRD.eye(mon))));
    B.hover = 0;
    return B;
  }

  // ============================================================
  // SENHOR DAS BRASAS (enorme): salamandra colossal, baixa e pesada, de couro negro rachado com magma
  // brilhando nas fendas, espinhos em chamas nas costas, chifres e baba de lava. A cauda termina em brasa.
  // ============================================================
  function emberLord(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const by = 6.2 + rear * 1.2 - Math.abs(w) * 0.3;
    // tronco baixo e largo
    B.E(0, by, -2.6, 7.0, 4.6, 9.4, M.body, { g: G.body });
    B.E(0, by + 0.8 + rear, 5.0 + lunge, 6.4, 5.0, 5.2, M.body, { k: 2.4, g: G.body });
    for (let i = 0; i < 5; i++) B.E(0, by - 3.6, 5 - i * 2.6, 3.6 - i * 0.3, 0.6, 1.2, M.belly, { k: 0.6, g: G.body });
    // fendas de magma nas costas e nos flancos
    for (const [x0, y0, z0, x1, y1, z1] of [[-3, 4.2, 3, -5.6, 1.8, -1], [3.4, 4.0, 1, 6.0, 1.2, -3], [-2, 4.4, -4, -5, 2.4, -8], [2.4, 4.2, -6, 5.2, 1.6, -10], [0, 4.6, 0, 0, 4.4, -8]]) B.C(x0, by + y0, z0, x1, by + y1, z1, 0.45, 0.25, M.flameCore, { k: 0, g: G.deco });
    // espinhos em chamas ao longo da espinha
    for (let i = 0; i < 5; i++) flameFan(B, 0, by + 4.2 - i * 0.2, 3.2 - i * 3.0, 1.1 - i * 0.1, 1, { h: 3.6, back: 0.6 });
    // patas curtas e grossas, viradas para fora
    const leg = (x, z, g, ph) => {
      const lift = Math.max(0, ph) * 1.3, zf = z + ph * 2.2;
      B.C(x, by - 1.0, z, x * 1.35, 1.8 + lift, zf + 0.8, 2.2, 1.6, M.body, { k: 1.2, g });
      B.E(x * 1.4, 0.9 + lift, zf + 1.4, 2.0, 0.9, 2.2, M.dark, { k: 0.5, g });
      for (const d of [-0.8, 0, 0.8]) B.C(x * 1.4 + d, 0.7 + lift, zf + 2.6, x * 1.4 + d * 1.3, 0.2 + lift, zf + 4.0, 0.46, 0.12, M.claw, { k: 0, g });
    };
    leg(4.8, 4.8 - rear, G.fl, w); leg(-4.8, 4.8 - rear, G.fr, -w); leg(5.2, -7.6, G.hl, -w); leg(-5.2, -7.6, G.hr, w);
    // cauda grossa com ponta em brasa
    const tail = spine(8, { z0: -11, z1: -26, y0: by - 0.6, y1: 1.6, r0: 3.4, r1: 1.0, amp: 3.0 + Math.abs(w), waves: 0.7, phase: w * 1.2, lift: 1.0 });
    drawSpine(B, tail, M.body, { k: 1.1, g: G.tail });
    const te = tail[tail.length - 1];
    ember(B, te.x, te.y + 0.6, te.z - 0.6, 1.6, G.tail);
    flame(B, te.x, te.y + 1.0, te.z - 0.6, 4.2, 1.2, { g: G.tail });
    // cabeça larga e baixa, chifres e mandíbula com lava
    const hy = by + 3.2 + rear * 3.0 - lunge * 1.2, hz = 10.6 + lunge * 4.0 - rear * 1.4;
    const open = lunge * 1.8 + rear * 1.0;
    B.C(0, by + 1.4, 7.0 + lunge, 0, hy - 0.4, hz - 2.4, 3.6, 3.0, M.body, { k: 1.4, g: G.head });
    B.E(0, hy, hz, 4.0, 2.8, 4.2, M.body, { k: 1.4, g: G.head });
    B.E(0, hy - 0.4, hz + 3.8, 3.0, 1.8, 2.8, M.body, { k: 1.2, g: G.head });
    B.E(0, hy - 2.2 - open, hz + 3.2, 2.8, 0.9, 3.0, M.body2, { k: 0.8, g: G.head });                     // mandíbula
    if (open > 0.2) B.E(0, hy - 1.4 - open * 0.5, hz + 4.4, 2.0, 0.5 + open * 0.3, 1.8, M.flameCore, { k: 0, g: G.head });
    for (const sd of [1, -1]) {
      B.limb([[sd * 2.6, hy + 1.8, hz - 1.4], [sd * 4.8, hy + 3.4, hz - 3.6], [sd * 5.4, hy + 5.8, hz - 6.0]], 1.0, 0.25, M.horn, { k: 0.3, g: G.ear });
      B.C(sd * 3.6, hy - 0.6, hz - 1.0, sd * 6.2, hy - 1.4, hz - 3.2, 0.8, 0.15, M.horn, { k: 0.2, g: G.ear });
      B.C(sd * 1.6, hy - 2.4 - open, hz + 5.4, sd * 1.7, hy - 4.2 - open, hz + 5.6, 0.5, 0.3, M.flameCore, { k: 0.2, g: G.head });   // baba de lava
    }
    B.headEyes(0, hy + 0.8, hz + 0.6, 4.0, 2.8, 4.2, 42, 0.2, eyePattern('glow', 1.0, glowEye(EMBER.eye(mon))));
    B.hover = 0;
    return B;
  }

  // ============================================================
  // GUARDIÃ DA ALVORADA (média): guardiã que flutua, de manto claro que se abre embaixo e armadura dourada,
  // grandes asas de penas brancas com pontas de ouro, um disco de sol atrás da cabeça, elmo fechado de
  // viseira escura com olhos acesos, lança de luz numa mão e escudo com o sol na outra.
  // ============================================================
  function dawnGuardian(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const cy = 11.8 - Math.abs(w) * 0.3 + rear * 0.8, lean = lunge * 1.6 - rear * 0.6;
    // manto longo que se abre embaixo (flutua; a barra balança), barra e frisos dourados
    B.C(0, cy - 0.4, lean * 0.4, w * 0.5, cy - 9.8, -0.4, 2.4, 4.2, M.cloth, { k: 1.2, g: G.body });
    B.T(w * 0.5, cy - 9.6, -0.4, 4.0, 0.5, M.metal, { k: 0.2, g: G.body });
    for (let i = 0; i < 7; i++) {   // pontas do manto soltas embaixo
      const a = (i / 7) * Math.PI * 2 + 0.2, sw = Math.sin(i * 2.1 + w * 2) * 0.5;
      B.C(w * 0.5 + Math.sin(a) * 3.4, cy - 9.4, -0.4 + Math.cos(a) * 3.4, w * 0.9 + Math.sin(a) * 4.4 + sw, cy - 11.2 - (i % 2) * 0.6, -0.8 + Math.cos(a) * 4.2, 1.0, 0.2, M.cloth, { k: 0.6, g: G.body });
    }
    for (const sd of [1, -1]) B.C(sd * 1.0, cy - 1.0, lean * 0.4 + 2.0, sd * 2.0 + w * 0.5, cy - 9.2, 3.4, 0.4, 0.4, M.metal, { k: 0.2, g: G.body });
    // peitoral, cintura e ombreiras de ouro; sol no peito
    B.E(0, cy + 2.8, lean * 0.6, 3.0, 3.4, 2.3, M.metal, { k: 1.0, g: G.body });
    B.T(0, cy - 0.2, lean * 0.4, 2.5, 0.6, M.metal, { k: 0.2, g: G.body });
    B.E(0, cy + 3.0, lean * 0.6 + 2.1, 0.9, 0.9, 0.5, M.flameCore, { k: 0, g: G.deco });
    for (const sd of [1, -1]) {
      B.E(sd * 3.4, cy + 4.8, lean * 0.6, 1.9, 1.3, 1.9, M.metal, { k: 0.5, g: G.body, rot: [0, 0, sd * -18] });
      B.C(sd * 3.6, cy + 5.6, lean * 0.6, sd * 5.0, cy + 7.2, lean * 0.6 - 0.6, 0.5, 0.1, M.metal, { k: 0.1, g: G.body });   // ponta da ombreira
    }
    // asas de penas: osso que sobe para fora, primárias longas brancas com a ponta de ouro, secundárias por baixo
    const flap = w * 2.8 + rear * 3.6 - lunge * 2.4;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.wingL : G.wingR;
      const sh = [sd * 2.8, cy + 5.0, -1.8], el = [sd * 7.4, cy + 9.4 + flap * 0.6, -3.0], wr = [sd * 12.4, cy + 12.6 + flap, -3.8];
      B.limb([sh, el, wr], 1.2, 0.7, M.cloth2, { k: 0.8, g });
      for (let i = 0; i < 7; i++) {
        const t = i / 6, bx = lerp(el[0], wr[0], t), by = lerp(el[1], wr[1], t), bz = lerp(el[2], wr[2], t);
        const len = 5.6 + t * 4.4, tx = bx + sd * (1.4 + t * 3.6), ty = by - len, tz = bz - 1.0 - t;
        B.C(bx, by, bz, lerp(bx, tx, 0.72), lerp(by, ty, 0.72), lerp(bz, tz, 0.72), 0.95, 0.6, M.cloth2, { k: 0.4, g });
        B.C(lerp(bx, tx, 0.72), lerp(by, ty, 0.72), lerp(bz, tz, 0.72), tx, ty, tz, 0.6, 0.15, M.metal, { k: 0.2, g });
      }
      for (let i = 0; i < 4; i++) {
        const t = i / 3, bx = lerp(sh[0], el[0], t), by = lerp(sh[1], el[1], t), bz = lerp(sh[2], el[2], t);
        B.C(bx, by, bz, bx + sd * 0.8, by - 5.0 + t * 0.6, bz - 0.8, 0.9, 0.3, M.cloth2, { k: 0.5, g });
      }
    }
    // disco de sol atrás da cabeça: anel de luz e raios alternados
    const hy = cy + 7.8, hz = lean;
    B.T(0, hy + 0.4, hz - 2.8, 4.6, 0.55, M.flameCore, { k: 0, g: G.deco, rot: [0, 90, 0] });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, r0 = 5.0, r1 = 6.2 + (i % 2) * 1.6;
      B.C(Math.sin(a) * r0, hy + 0.4 + Math.cos(a) * r0, hz - 2.9, Math.sin(a) * r1, hy + 0.4 + Math.cos(a) * r1, hz - 3.0, 0.5, 0.1, M.flameCore, { k: 0, g: G.deco });
    }
    // elmo fechado: viseira escura em T com olhos acesos, crista alta
    B.E(0, hy, hz, 2.3, 2.5, 2.3, M.metal, { k: 1.0, g: G.head });
    B.X(0, hy - 0.1, hz + 1.9, 1.6, 0.42, 0.5, 0.2, M.dark, { k: 0.2, g: G.head });
    B.X(0, hy - 1.1, hz + 1.9, 0.38, 1.0, 0.5, 0.15, M.dark, { k: 0.2, g: G.head });
    for (const sd of [1, -1]) B.eye(sd * 0.85, hy - 0.1, hz + 2.45, 0, 0, 1, () => Models.kit.pat(['GG'], { G: glowEye(DAWN.eye(mon)) }), 0.2);
    B.C(0, hy + 2.2, hz - 0.2, 0, hy + 4.8, hz - 2.4, 0.9, 0.2, M.metal, { k: 0.3, g: G.head });
    for (const sd of [1, -1]) B.C(sd * 2.0, hy + 0.6, hz - 0.4, sd * 3.8, hy + 2.6, hz - 1.8, 0.5, 0.1, M.metal, { k: 0.2, g: G.head });   // asas do elmo
    // braço direito: lança de luz; braço esquerdo: escudo com o sol
    const thrust = lunge * 3.4 - rear * 1.6;
    const hR = [-4.4, cy + 1.4 + rear * 1.8, 2.6 + thrust];
    B.C(-3.4, cy + 4.2, lean * 0.6, hR[0], hR[1], hR[2], 1.0, 0.8, M.metal, { k: 0.6, g: G.armR });
    B.C(hR[0], hR[1] - 5.8, hR[2] - 2.2, hR[0], hR[1] + 7.4, hR[2] + 2.8, 0.36, 0.36, M.metal, { k: 0, g: G.armR });   // haste
    B.C(hR[0], hR[1] + 7.2, hR[2] + 2.7, hR[0], hR[1] + 11.2, hR[2] + 4.2, 1.0, 0.1, M.flameCore, { k: 0.2, g: G.armR });   // lâmina de luz
    const hL = [4.4, cy + 1.6, 2.2 + lunge * 0.8];
    B.C(3.4, cy + 4.2, lean * 0.6, hL[0], hL[1], hL[2], 1.0, 0.8, M.metal, { k: 0.6, g: G.armL });
    B.E(hL[0] + 0.8, hL[1], hL[2] + 1.0, 0.7, 3.2, 3.2, M.metal, { k: 0.4, g: G.armL, rot: [0, 70, 0] });
    B.E(hL[0] + 1.4, hL[1], hL[2] + 1.4, 0.3, 1.3, 1.3, M.flameCore, { k: 0, g: G.armL, rot: [0, 70, 0] });
    B.hover = 3.0;
    return B;
  }

  // ============================================================
  // HIDRA DO BREJO (enorme): corpo atarracado e cinco pescoços longos em leque (o do meio,
  // maior), que sobem do peito e se curvam para a frente; cabeças de serpente com chifres, presas e olhos
  // acesos, cada uma balançando no seu ritmo. Musgo e juncos no lombo; no golpe as cabeças mergulham.
  // ============================================================
  function hydra(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const by = 5.0 + rear * 0.6 - Math.abs(w) * 0.3;
    B.E(0, by, -2.6, 7.0, 4.8, 7.4, M.body, { g: G.body });
    B.E(0, by + 0.8, 2.0 + lunge * 0.6, 6.0, 4.6, 4.2, M.body, { k: 2.2, g: G.body });
    B.E(0, by - 2.2, 2.6 + lunge * 0.6, 4.2, 1.6, 3.4, M.belly, { k: 1.0, g: G.body });
    for (const [x, z] of [[-3.6, -3.4], [3.2, -4.6], [0, -6.6]]) moss(B, x, by + 4.2, z, 2.0, G.body);
    for (let i = 0; i < 7; i++) B.C(-4.4 + i * 1.5, by + 3.4, -4 - (i % 3), -4.8 + i * 1.6, by + 6.8 + (i % 2), -4.6 - (i % 3), 0.3, 0.1, M.leaf, { k: 0, g: G.deco });   // juncos
    // patas curtas e grossas
    for (const [x, z, g, ph] of [[5.2, 3.8, G.fl, w], [-5.2, 3.8, G.fr, -w], [5.4, -6.4, G.hl, -w], [-5.4, -6.4, G.hr, w]]) {
      B.C(x, by - 1.4, z, x * 1.1, 1.0 + Math.max(0, ph), z + ph * 1.6 + 0.8, 2.0, 1.6, M.body, { k: 1.0, g });
    }
    // cauda grossa arrastando no chão
    B.limb([[0, by - 1, -9], [w * 2, 2.6, -13.2], [w * 3, 0.8, -16.2]], 2.6, 1.2, M.body, { k: 1.0, g: G.tail });
    // cinco pescoços em leque: sobem do peito e se curvam para a frente
    const heads = [[-10.8, 14.6, 6.6, G.neck2, 0.9], [-5.8, 19.4, 8.2, G.neck3, 1.0], [0, 22.6, 9.2, G.head, 1.2], [5.8, 19.4, 8.2, G.seg, 1.0], [10.8, 14.6, 6.6, G.seg + 1, 0.9]];
    heads.forEach(([x, y, z, g, big], i) => {
      const ph = Math.sin(i * 1.9 + w * 2.2) * 0.9;
      const hx = x + ph * 0.7, hy = y + rear * 2.4 - lunge * 3.2 + ph, hz = z + lunge * 4.2 - rear * 1.6;
      const base = [x * 0.26, by + 2.8, 2.4], mid = [x * 0.72 + ph * 0.3, by + (hy - by) * 0.62, 2.0 + (hz - 2.4) * 0.25];
      B.limb([base, mid, [hx, hy - 1.6, hz - 1.4]], 2.0 * big, 1.25 * big, M.body, { k: 1.2, g });
      B.limb([[base[0], base[1] - 0.2, base[2] + 1.2], [mid[0], mid[1], mid[2] + 1.0 * big], [hx, hy - 2.0, hz - 0.4]], 1.1 * big, 0.7 * big, M.belly, { k: 0.8, g });
      // cabeça: crânio, focinho, mandíbula que abre no golpe, presas, chifres e olhos acesos
      const open = lunge * 1.0 + rear * 0.5;
      B.E(hx, hy, hz, 1.9 * big, 1.6 * big, 2.3 * big, M.body, { k: 1.0, g });
      B.E(hx, hy - 0.4, hz + 2.1 * big, 1.35 * big, 0.95 * big, 1.9 * big, M.body, { k: 0.8, g });
      B.E(hx, hy - 1.3 * big - open * 0.8, hz + 1.9 * big, 1.1 * big, 0.45 * big, 1.7 * big, M.belly, { k: 0.5, g });
      for (const sd of [1, -1]) {
        B.C(hx + sd * 0.6 * big, hy - 0.9 * big, hz + 3.2 * big, hx + sd * 0.6 * big, hy - 1.7 * big - open * 0.4, hz + 3.3 * big, 0.26 * big, 0.08, M.horn, { k: 0, g });
        B.C(hx + sd * 0.9 * big, hy + 1.0 * big, hz - 0.8, hx + sd * 1.9 * big, hy + 2.8 * big, hz - 2.8, 0.42 * big, 0.1, M.horn, { k: 0.1, g });
      }
      B.headEyes(hx, hy + 0.2, hz, 1.9 * big, 1.6 * big, 2.3 * big, 40, 0.2, eyePattern('glow', 1.0, glowEye(HYDRA.eye(mon))));
    });
    B.hover = 0;
    return B;
  }

  // ============================================================
  // TITÃ DE BASALTO (enorme): gigante de rocha vulcânica de pé, colunas de basalto nas pernas, placas de
  // obsidiana nos ombros, veias de lava brilhando, coração de magma no peito; ergue o punho no golpe.
  // ============================================================
  function titan(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const hip = 8.6 - Math.abs(w) * 0.4;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.hl : G.hr, ph = sd * w, lift = Math.max(0, ph) * 1.4;
      B.X(sd * 3.0, hip - 3.4 + lift * 0.5, ph * 1.6, 2.0, 3.4, 2.2, 0.6, M.stone, { k: 0.5, g, rot: [0, 30, 0] });
      B.X(sd * 3.2, 1.8 + lift, ph * 1.8 + 0.4, 2.4, 1.8, 2.8, 0.6, M.dark, { k: 0.4, g, rot: [0, 30, 0] });
      B.C(sd * 3.0, hip - 1.0, 1.9 + ph * 1.6, sd * 3.2, 2.4 + lift, 2.3 + ph * 1.8, 0.3, 0.3, M.flameCore, { k: 0, g });   // veia de lava
    }
    // quadril e tronco maciço
    B.X(0, hip, 0, 4.4, 2.4, 3.2, 1.2, M.stone, { k: 1.0, g: G.body });
    B.E(0, hip + 6.4 + rear * 0.6, 0.6 + lunge, 6.8, 5.6, 4.6, M.stone, { k: 2.2, g: G.body });
    B.E(0, hip + 6.4 + rear * 0.6, 4.6 + lunge, 2.2, 2.4, 1.2, M.flame, { k: 0, g: G.deco });              // coração de magma
    B.E(0, hip + 6.6 + rear * 0.6, 5.2 + lunge, 1.2, 1.4, 0.8, M.flameCore, { k: 0, g: G.deco });
    for (const [x0, y0, x1, y1] of [[-2.0, 8.6, -5.2, 10.6], [2.4, 8.4, 5.4, 9.8], [-1.6, 4.4, -4.4, 2.6], [2.0, 4.6, 4.2, 2.8]]) B.C(x0, hip + y0, 4.8 + lunge, x1, hip + y1, 3.6 + lunge, 0.4, 0.22, M.flameCore, { k: 0, g: G.deco });
    for (const sd of [1, -1]) {
      rockPlate(B, sd * 6.4, hip + 10.2 + rear, 0.2 + lunge, 2.8, 1.6, 3.0, [0, 0, sd * -24], M.dark);   // ombreiras de obsidiana
      crystal(B, sd * 6.8, hip + 11.4 + rear, -0.6, sd * 8.4, hip + 15.2 + rear, -1.6, 0.9, M.dark, G.body);
    }
    // cabeça pequena com olhos e boca de magma
    const hy = hip + 12.8 + rear * 1.2 - lunge * 0.8, hz = 1.6 + lunge * 1.6;
    B.X(0, hy, hz, 2.0, 2.2, 2.0, 0.8, M.stone, { k: 0.8, g: G.head });
    B.X(0, hy + 1.2, hz + 0.4, 2.4, 0.6, 1.8, 0.4, M.dark, { k: 0.4, g: G.head });
    for (const sd of [1, -1]) B.eye(sd * 0.9, hy + 0.1, hz + 2.1, 0, 0, 1, () => Models.kit.pat(['GG'], { G: glowEye(TITAN.eye(mon)) }), 0.2);
    B.E(0, hy - 1.2, hz + 1.9, 1.2, 0.35 + lunge * 0.4, 0.4, M.flameCore, { k: 0, g: G.head });
    // braços: o direito ergue o punho na preparação e desce no golpe
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      const raise = sd < 0 ? rear * 9 - lunge * 2 : rear * 1.5;
      const sh = [sd * 7.2, hip + 9.2 + rear, lunge], el = [sd * 8.6, hip + 4.6 + raise * 0.6, 1.4 + lunge * 1.6];
      const fist = [sd * 8.8, hip + 0.6 + raise, 2.6 + lunge * 3.4];
      B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], 2.2, 1.9, M.stone, { k: 0.9, g });
      B.C(el[0], el[1], el[2], fist[0], fist[1] + 1.2, fist[2], 1.9, 1.7, M.stone, { k: 0.9, g });
      B.X(fist[0], fist[1], fist[2], 2.2, 2.2, 2.2, 0.9, M.dark, { k: 0.6, g });
      B.C(el[0], el[1], el[2] + 1.8, fist[0], fist[1] + 1.6, fist[2] + 1.8, 0.3, 0.3, M.flameCore, { k: 0, g });   // veia de lava no braço
    }
    // fumaça saindo das costas
    for (const [x, z] of [[-2.4, -3.2], [2.2, -3.6]]) { B.E(x, hip + 12.4, z, 1.4, 1.4, 1.4, M.foam, { k: 0.8, g: G.deco }); B.E(x * 1.2, hip + 14.6, z - 0.6, 1.1, 1.1, 1.1, M.foam, { k: 0.8, g: G.deco }); }
    B.hover = 0;
    return B;
  }

  // ============================================================
  // ARAUTO DO ECLIPSE (pequeno): arauto magro que flutua, de manto negro e máscara pálida de olhos acesos,
  // com um grande anel de eclipse às costas (disco negro e coroa de luz), tentáculos de sombra embaixo e
  // orbes de sombra nas mãos.
  // ============================================================
  function herald(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const cy = 11.2 - Math.abs(w) * 0.4 + rear * 0.8, lean = lunge * 1.6 - rear * 0.8;
    // anel do eclipse (atrás)
    B.E(0, cy + 6.0, -3.4, 6.0, 6.0, 0.6, M.dark, { k: 0.4, g: G.deco });
    B.T(0, cy + 6.0, -3.3, 6.2, 0.55, M.glow, { k: 0, g: G.deco, rot: [90, 0, 0] });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; B.C(Math.sin(a) * 6.4, cy + 6 + Math.cos(a) * 6.4, -3.4, Math.sin(a) * (7.6 + (i % 2) * 1.4), cy + 6 + Math.cos(a) * (7.6 + (i % 2) * 1.4), -3.5, 0.4, 0.1, M.glow, { k: 0, g: G.deco }); }
    // manto negro, afina embaixo em tentáculos de sombra
    B.C(0, cy + 3.8, lean * 0.6, w * 0.6, cy - 3.6, -0.4, 2.2, 3.8, M.cloth2, { k: 1.6, g: G.body });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; B.limb([[Math.sin(a) * 3.2, cy - 3.2, Math.cos(a) * 2.6], [Math.sin(a) * 4.4 + w, cy - 6.4, Math.cos(a) * 3.2 - 0.6], [Math.sin(a + 0.6) * 4.0 + w * 1.4, cy - 9.4 - (i % 2) * 1.2, Math.cos(a + 0.6) * 3.0 - 1.0]], 0.9, 0.15, M.dark, { k: 0.6, g: G.body }); }
    B.E(0, cy + 3.4, lean * 0.6, 3.4, 1.6, 2.4, M.cloth2, { k: 1.2, g: G.body });
    // cabeça: capuz e máscara pálida com olhos acesos
    const hy = cy + 6.6, hz = lean;
    B.E(0, hy, hz, 2.2, 2.6, 2.2, M.cloth2, { k: 1.0, g: G.head });
    B.E(0, hy - 0.2, hz + 1.4, 1.6, 2.0, 1.0, M.bone, { k: 0.6, g: G.head });
    for (const sd of [1, -1]) B.eye(sd * 0.7, hy + 0.2, hz + 2.4, sd * 0.1, 0, 1, () => Models.kit.pat(['G', 'G'], { G: glowEye(HERALD.eye(mon)) }), 0.2);
    B.C(0, hy - 1.0, hz + 2.3, 0, hy - 2.0, hz + 2.2, 0.25, 0.2, M.dark, { k: 0, g: G.head });             // risco da máscara
    // braços finos com orbes de sombra
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      const reach = sd > 0 ? lunge * 2.6 : rear * 1.2;
      const hand = [sd * 5.2, cy + 0.6 + rear * 2.8, 2.2 + reach];
      B.C(sd * 3.0, cy + 3.4, lean * 0.6, hand[0], hand[1], hand[2], 0.9, 0.6, M.cloth2, { k: 0.6, g });
      B.E(hand[0], hand[1] - 0.2, hand[2] + 0.6, 1.1, 1.1, 1.1, M.dark, { k: 0.3, g });
      B.T(hand[0], hand[1] - 0.2, hand[2] + 0.6, 1.3, 0.25, M.glow, { k: 0, g, rot: [0, 0, 30] });
    }
    B.hover = 3.6;
    return B;
  }

  // cores de cada chefe; os Soberanos têm 5 variações além da original (cada um nasce com uma delas, com o seu toque)
  const FIRE_BLUE = ['#051236', '#0c2c7a', '#1a58cc', '#2e86ff', '#6ab8ff', '#c8e8ff'];
  const CORE_BLUE = ['#0a2a5a', '#1a5ab8', '#3a9aff', '#7cc8ff', '#c0e8ff', '#f0faff'];
  // Boss Global (cores fixas)
  const DRAGON = bossLook({
    body: '#34307a', body2: '#26225c', belly: '#e0cc84', dark: '#15122e', claw: '#efe6cf', horn: '#e6dcc0', mark: '#4a3a8e',
    spark: { c: '#fff27a', emissive: true }, volt: { c: '#ffd84a', emissive: true }, eye: '#fff27a',
  });
  const HYDRA = bossLook({ body: '#3f5a36', belly: '#a6b07a', water: '#3d4f2a', horn: '#d8cfb0', leaf: '#6b8a3a', moss: '#4f7a2e', eye: '#e8ff5a' });
  const TITAN = bossLook({ stone: '#3d3533', dark: { c: '#1d1822', shiny: true }, foam: '#8a8580', eye: '#ffb84a' });
  const HERALD = bossLook({ cloth2: '#16121f', dark: '#07060b', bone: '#e8e2d6', glow: { c: '#ffcf6a', emissive: true }, eye: '#d9a8ff' });
  // Soberanos (regionais)
  const SERPENT = bossLook({
    body: '#1f5d8c', belly: '#dcebf0', dark: '#0c2238', claw: '#eef4f6', mark: { c: '#43d6d0', shiny: true }, acc: '#7ff0e8',
    shell: '#e6b8c8', pearl: { c: '#f6f1ff', shiny: true }, eye: '#8ffcff',
  }, [
    { body: '#9e3652', dark: '#3a0c1c', mark: { c: '#ff9c7c', shiny: true }, acc: '#ffcaa8', belly: '#f7e2da', shell: '#ffd8a8', eye: '#ffd08a' },        // coral
    { body: '#1f6c4f', dark: '#0a2a1e', mark: { c: '#90f2b2', shiny: true }, acc: '#d2ffe2', belly: '#e2f4e6', eye: '#caff8c' },                         // jade
    { body: '#2b215a', dark: '#0e0a24', mark: { c: '#ba8cff', shiny: true }, acc: '#e4caff', belly: '#d2c8ec', shell: '#9ad8f0', eye: '#e2aaff' },        // abissal
    { body: '#8c6c26', dark: '#2e2008', mark: { c: '#ffe28c', shiny: true }, acc: '#fff2ba', belly: '#f7efda', shell: '#f0c8a0', eye: '#fff6a0' },        // dourada
    { body: '#5e7484', dark: '#1a2632', mark: { c: '#daf6ff', shiny: true }, acc: '#f6fdff', belly: '#f0f6fa', shell: '#f2c8dc', eye: '#c0f6ff' },        // nácar
  ]);
  const WOLF = bossLook({
    body: '#4f5b4c', body2: '#3a4438', belly: '#c9c4ad', dark: '#1f221c', claw: '#ece4cf', mark: '#b5b39a', wood: '#6e4f33', leaf: '#6fae3e',
    glow: { c: '#b4ff6a', emissive: true }, stone: '#8a8c80', eye: '#b4ff6a',
  }, [
    { body: '#6e4a34', body2: '#553626', mark: '#dcb689', belly: '#e2cfb0', leaf: '#e07a2c', moss: '#9a6a2a', glow: { c: '#ffc04a', emissive: true }, eye: '#ffc04a' },   // outono
    { body: '#8f99a4', body2: '#6d7782', mark: '#f0f4f8', belly: '#eef0f2', wood: '#5c4c44', leaf: '#a6d8d2', moss: '#8fb4bc', stone: '#b4bcc4',
      glow: { c: '#a0f0ff', emissive: true }, eye: '#a0f0ff' },                                                                                                  // inverno
    { body: '#2f2c3a', body2: '#23202c', mark: '#8e88aa', belly: '#b8b2c8', wood: '#40323e', leaf: '#6c5cb0', moss: '#4a3f70', glow: { c: '#cc8cff', emissive: true }, eye: '#cc8cff' },   // noite
    { body: '#62703f', body2: '#4a5530', mark: '#ece0b4', wood: '#7a5a38', leaf: '#f29cc9', moss: '#7cae40', glow: { c: '#ffe27a', emissive: true }, eye: '#ffe27a' },   // primavera
    { body: '#5c302a', body2: '#44221e', mark: '#cfa48c', leaf: '#bf3b2f', moss: '#6e3c2c', glow: { c: '#ff7c5c', emissive: true }, eye: '#ff7c5c' },                    // carvalho rubro
  ]);
  const WRAITH = bossLook({
    cloth2: '#262c4a', cloth: '#1c2240', dark: '#05060c', bone: '#d8dccf', steel: { c: '#c7d0dc', shiny: true },
    glow: { c: '#8ff7ff', emissive: true }, eye: '#5ff0ff',
  }, [
    { cloth2: '#4c1e2a', cloth: '#3a1622', steel: { c: '#dccaca', shiny: true }, glow: { c: '#ff7c7c', emissive: true }, eye: '#ff5c5c' },   // rubro
    { cloth2: '#1e3c30', cloth: '#162c24', glow: { c: '#8cff9c', emissive: true }, eye: '#5cff7c' },                                          // esmeralda
    { cloth2: '#3c1e4e', cloth: '#2c163c', glow: { c: '#da8cff', emissive: true }, eye: '#c25cff' },                                          // violeta
    { cloth2: '#4e4e58', cloth: '#3c3c46', steel: { c: '#eadcc2', shiny: true }, glow: { c: '#f6f6ff', emissive: true }, eye: '#e2eaff' },   // pálido
    { cloth2: '#2c2619', cloth: '#201c12', steel: { c: '#eaca7a', shiny: true }, glow: { c: '#ffda7c', emissive: true }, eye: '#ffca4c' },   // ouro fúnebre
  ]);
  const SLIME = bossLook({
    body: '#4b4a26', belly: '#77733c', dark: '#12100a', bone: '#dcd5b6', leaf: '#4f6b2c', glow: { c: '#c8ff4a', emissive: true }, eye: '#e8ff5a',
  }, [
    { body: '#4c2c5a', belly: '#7c4c8a', leaf: '#5c3c70', glow: { c: '#ff6ce6', emissive: true }, eye: '#ff9cf0' },                    // peçonha
    { body: '#5e3c20', belly: '#8e5e32', leaf: '#705c2e', glow: { c: '#ffb44c', emissive: true }, eye: '#ffd27c' },                    // ferrugem
    { body: '#222a30', belly: '#3c4a52', leaf: '#2e4c46', glow: { c: '#6cffda', emissive: true }, eye: '#9cffe8' },                    // piche
    { body: '#541f1f', belly: '#80322c', leaf: '#5c3c2e', bone: '#e8d0c0', glow: { c: '#ff5c4c', emissive: true }, eye: '#ff8c6c' },   // carmesim
    { body: '#2f4c5a', belly: '#507684', leaf: '#3c6c5c', glow: { c: '#6cd2ff', emissive: true }, eye: '#9ce6ff' },                    // charco azul
  ]);
  const GOLEM = bossLook({
    stone: '#7d7a70', rock: '#5b544a', moss: '#5d8a36', crystal: { c: '#b08ee6', shiny: true }, glow: { c: '#7dffc8', emissive: true }, eye: '#7dffc8',
  }, [
    { stone: '#b28c64', rock: '#8c6642', moss: '#8c8c3c', crystal: { c: '#ff9c5c', shiny: true }, glow: { c: '#ffd47c', emissive: true }, eye: '#ffd47c' },   // arenito
    { stone: '#4c4e5a', rock: '#36383f', moss: '#3c5c4c', crystal: { c: '#6ccaff', shiny: true }, glow: { c: '#8ce2ff', emissive: true }, eye: '#8ce2ff' },   // basalto
    { stone: '#d8d4cc', rock: '#aaa49a', moss: '#7c9c5c', crystal: { c: '#ff8cca', shiny: true }, glow: { c: '#ffcaf2', emissive: true }, eye: '#ffbaea' },   // mármore
    { stone: '#5e7c5c', rock: '#465a40', moss: '#6ca23c', crystal: { c: '#7cffa2', shiny: true }, glow: { c: '#d2ff7c', emissive: true }, eye: '#d2ff7c' },   // jade
    { stone: '#7c5c4c', rock: '#5c4034', moss: '#6c7c3c', crystal: { c: '#ff6c4c', shiny: true }, glow: { c: '#ffa24c', emissive: true }, eye: '#ffb25c' },   // ferro
  ]);
  const BIRD = bossLook({
    body: '#23458a', belly: '#dfe6f0', mark: '#ffd84a', beak: '#f2b640', dark: '#161a24', spark: { c: '#fff27a', emissive: true }, volt: { c: '#ffd84a', emissive: true },
    eye: '#fff27a',
  }, [
    { body: '#2e2e3e', belly: '#cad2de', mark: '#9ce2ff', spark: { c: '#caf6ff', emissive: true }, volt: { c: '#8cdaff', emissive: true }, eye: '#caf6ff' },   // nuvem negra
    { body: '#8c2828', belly: '#f4dec9', beak: '#eac272', dark: '#2a1212' },                                                                                    // rubra
    { body: '#206c50', belly: '#e8f4de', mark: '#eaff6c', spark: { c: '#f2ff8c', emissive: true }, volt: { c: '#caff5c', emissive: true }, eye: '#f2ff8c' },   // esmeralda
    { body: '#4c2c8c', belly: '#eee2f8', mark: '#ff9cec', spark: { c: '#ffcaf8', emissive: true }, volt: { c: '#ff8ce8', emissive: true }, eye: '#ffcaf8' },   // violeta
    { body: '#c4cedc', belly: '#f6f8fc', mark: '#4c8cff', beak: '#9aa6b8', dark: '#2a3242', spark: { c: '#c2e6ff', emissive: true }, volt: { c: '#7cbaff', emissive: true },
      eye: '#c2e6ff' },                                                                                                                                          // nevasca
  ]);
  const EMBER = bossLook({ body: '#2c211e', body2: '#3a2a24', belly: '#5a3a2a', dark: '#140c0a', claw: '#e6d8c0', horn: '#d8c8b0', eye: '#ffd84a' }, [
    { body: '#1c1c26', body2: '#28283a', belly: '#3c2c4c', horn: '#cac2da', eye: '#ffba4c' },                                                                  // obsidiana
    { body: '#1e2432', body2: '#2a3244', belly: '#2c3c5c', flame: { list: FIRE_BLUE, emissive: true }, flameCore: { list: CORE_BLUE, emissive: true }, eye: '#8cd2ff' },   // chama azul
    { body: '#4c4846', body2: '#5c5654', belly: '#6c5c52', horn: '#f0e8da' },                                                                                  // cinzas
    { body: '#3c3618', body2: '#4c4422', belly: '#7c6c2c', flame: { list: ['#1a2a05', '#3a6008', '#6aa010', '#9ad020', '#c8f050', '#eaffa0'], emissive: true },
      flameCore: { list: ['#2a4a05', '#5a8a10', '#9ad024', '#c8f04a', '#e8ff8a', '#f8ffd0'], emissive: true }, eye: '#e8ff6c' },                             // enxofre
    { body: '#4c1c16', body2: '#5c261a', belly: '#8c3c20', flame: { list: ['#3a0505', '#7a0a0a', '#c01818', '#f03020', '#ff6a3a', '#ffae7a'], emissive: true },
      flameCore: { list: ['#5a0a05', '#a01a0a', '#e8401a', '#ff6a2a', '#ffa05a', '#ffd6a8'], emissive: true }, eye: '#ff7c4c' },                             // magma
  ]);
  const DAWN = bossLook({ metal: { c: '#e8b94a', shiny: true }, cloth: '#efece6', cloth2: '#eef1f6', dark: '#2a1a10', eye: '#fff6c0' }, [
    { metal: { c: '#c8d2de', shiny: true }, cloth: '#e6ecf6', cloth2: '#dce6f6', dark: '#1a2030', flameCore: { list: CORE_BLUE, emissive: true }, eye: '#e2f2ff' },   // prata lunar
    { metal: { c: '#eaa27c', shiny: true }, cloth: '#f7e8ec', cloth2: '#f2dee8', dark: '#2e1418', eye: '#ffe2f2' },                                                 // aurora rosa
    { metal: { c: '#ba783c', shiny: true }, cloth: '#f0e2ce', cloth2: '#eadeca', eye: '#ffe8aa' },                                                                  // bronze
    { metal: { c: '#50c2ba', shiny: true }, cloth: '#e8f8f6', cloth2: '#def2f2', dark: '#0e2624', eye: '#d2fffa' },                                                 // turquesa
    { metal: { c: '#aa8ce8', shiny: true }, cloth: '#eee8f8', cloth2: '#e4def4', dark: '#1c1430',
      flameCore: { list: ['#3a0a3a', '#7a1a6a', '#c03aa0', '#ff6ad0', '#ffaae6', '#fff0fa'], emissive: true }, eye: '#f2e2ff' },                                   // crepúsculo
  ]);

  // escala visual pelo tamanho: grande na luta de chefe, bem menor docilizado (perto dos monstros da equipe)
  const bossScale = (base) => (mon) => base * clamp(0.45 + 0.125 * mon.size, 0.5, 1);
  Models.register('boss:dragao_da_tormenta', { build: dragon, palette: DRAGON.palette, scale: bossScale(1), yaw: () => ({ front: 26, side: 90, back: 154 }), hovers: () => false, flies: () => true, flyAlt: () => 5 });
  Models.register('boss:dama_das_aguas', { build: serpent, palette: SERPENT.palette, scale: bossScale(1.05), yaw: () => ({ front: 26, side: 90, back: 154 }), hovers: () => false, slithers: () => true });
  Models.register('boss:rei_do_bosque', { build: wolfKing, palette: WOLF.palette, scale: bossScale(1.45), yaw: () => ({ front: 34, side: 90, back: 146 }), hovers: () => false });
  Models.register('boss:rei_espectral', { build: wraithKing, palette: WRAITH.palette, scale: bossScale(1.4), yaw: () => ({ front: 20, side: 90, back: 160 }), hovers: () => true });
  Models.register('boss:rainha_do_lodo', { build: slimeQueen, palette: SLIME.palette, scale: bossScale(1.35), yaw: () => ({ front: 26, side: 90, back: 154 }), hovers: () => false });
  Models.register('boss:colosso_de_pedra', { build: golem, palette: GOLEM.palette, scale: bossScale(1.1), yaw: () => ({ front: 30, side: 90, back: 150 }), hovers: () => false });
  Models.register('boss:furia_dos_ceus', { build: thunderbird, palette: BIRD.palette, scale: bossScale(1.1), yaw: () => ({ front: 24, side: 90, back: 156 }), hovers: () => false, flies: () => true, flyAlt: () => 5 });
  Models.register('boss:senhor_das_brasas', { build: emberLord, palette: EMBER.palette, scale: bossScale(1.05), yaw: () => ({ front: 32, side: 90, back: 148 }), hovers: () => false });
  Models.register('boss:guardia_da_alvorada', { build: dawnGuardian, palette: DAWN.palette, scale: bossScale(1.15), yaw: () => ({ front: 22, side: 90, back: 158 }), hovers: () => true });
  Models.register('boss:hidra_do_brejo', { build: hydra, palette: HYDRA.palette, scale: bossScale(1.05), yaw: () => ({ front: 24, side: 90, back: 156 }), hovers: () => false });
  Models.register('boss:tita_de_basalto', { build: titan, palette: TITAN.palette, scale: bossScale(1.1), yaw: () => ({ front: 28, side: 90, back: 152 }), hovers: () => false });
  Models.register('boss:arauto_do_eclipse', { build: herald, palette: HERALD.palette, scale: bossScale(1.4), yaw: () => ({ front: 20, side: 90, back: 160 }), hovers: () => true });
})();
