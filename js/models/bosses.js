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
    membraneWing, featherWing, headSteady, tailLag, wingGlide, v3, ik2, rot3, mulv, gaitState, bodyMotion, legChain, drawLeg } = Models.kit;
  const DEG = Math.PI / 180;
  const { rampHex } = Forge;
  const K = packRgba(22, 16, 30, 255);
  // o passo dos chefes de quatro patas (v0.48, Models.kit.gaitState): o passo em quatro tempos (três patas no chão quase
  // o tempo todo), pesado, com o corpo balançando o peso; a passada (o quanto a pata anda no apoio) no tamanho de cada um
  const TIGER_GAIT = { gait: 'walk', stride: 5.2, lift: 2.4, bob: 0.4, pitch: 1.0, roll: 1.8, nod: 0.6 };
  const WOLF_GAIT = { gait: 'walk', stride: 4.6, lift: 2.2, bob: 0.4, pitch: 1.2, roll: 2.0, nod: 0.8 };
  const CHIMERA_GAIT = { gait: 'walk', stride: 4.4, lift: 2.0, bob: 0.5, pitch: 1.4, roll: 3.0, nod: 0.9 };
  const EMBER_GAIT = { gait: 'walk', stride: 4.6, lift: 1.6, bob: 0.3, pitch: 0.8, roll: 2.4, yaw: 6, nod: 0.5 };
  const HYDRA_GAIT = { gait: 'walk', stride: 4.2, lift: 1.6, bob: 0.35, pitch: 0.8, roll: 3.0, yaw: 3, nod: 0.3 };
  const TURTLE_GAIT = { gait: 'walk', stride: 3.8, lift: 1.4, bob: 0.25, pitch: 0.6, roll: 1.4, nod: 0.8 };
  const GOLEM_GAIT = { gait: 'walk', stride: 4.4, lift: 1.8, bob: 0.5, pitch: 1.0, roll: 2.6, nod: 0.6 };
  // as quatro patas de um chefe (v0.48): legs = [[x, z, grupo, dianteira], ...] na ordem fl, fr, hl, hr. O ombro e a anca
  // andam com o corpo (mo.at, na altura o.hipY(dianteira)) e a pata fica no chão no apoio (st.legs); o.extra(dianteira)
  // = um desvio da pata (o bote, a preparação), o.chain = as opções de Models.kit.legChain, o.draw(c, dianteira, grupo,
  // lado) desenha a perna pelas juntas
  function bossLegs(B, st, mo, legs, o) {
    const pawY = o.pawY != null ? o.pawY : 1.0;
    legs.forEach(([x, z, g, front], i) => {
      const L = st.legs[i], sd = x > 0 ? 1 : -1, hip = mo.at([x, o.hipY(front), z]);
      const ex = o.extra ? o.extra(front) : null;
      const foot = [x * (o.splay || 1.03) + (ex ? ex[0] : 0), pawY + L.dy + (ex ? ex[1] : 0), z + (o.pawZ != null ? o.pawZ : 0.9) + L.dz + (ex ? ex[2] : 0)];
      const top = front ? hip : [hip[0], hip[1] - (o.hipDrop != null ? o.hipDrop : 1.0), hip[2]], h = top[1] - pawY;
      const ch = typeof o.chain === 'function' ? o.chain(front, sd) : o.chain;
      const c = legChain(top, foot, front ? [h * 0.44, h * 0.4, h * 0.24] : [h * 0.46, h * 0.46, h * 0.38], front, L, ch);
      o.draw(c, front, g, sd);
    });
  }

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
    // desmaio (pose.ko): o pescoço tomba para a frente até a cabeça deitar no chão
    const b0 = body[0], fall = pose.ko || 0;
    const hy = lerp(14.2 + rear * 2.2 - lunge * 4.6, 3.6, fall), hz = 8.4 + lunge * 6.0 - rear * 2.6 + fall * 6.0, hx = b0.x * 0.25;
    const sway = w ? Math.sin(ph) * 0.6 : 0;
    const neck = [[b0.x, b0.y, b0.z], [b0.x * 0.7 + sway, lerp(3.6, 2.8, fall), 4.6 + fall * 1.6], [b0.x * 0.4 + sway, lerp(7.6 + rear * 0.6, 3.0, fall), 6.4 - rear * 0.6 + fall * 3.4],
      [hx - sway * 0.4, lerp(11.0 + rear * 1.4 - lunge * 2.4, 3.2, fall), 7.0 + lunge * 2.6 - rear * 1.6 + fall * 5.6], [hx, hy - lerp(1.6, 0.2, fall), hz - 1.4]];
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
    const atk = pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const by = 8.8 + rear * 0.9;   // v0.48: mais alto, as patas grossas à mostra
    // o passo (v0.48): o andar pesado do lobo ancestral, a cabeça baixa balançando com os ombros
    const st = gaitState(pose, WOLF_GAIT), mo = bodyMotion(st, [0, by, -1.6]);
    mo.body(B, () => {
      // tronco: ombros altos e largos, quadril baixo
      B.E(0, by - 0.8, -3.6, 4.0, 3.8, 5.8, M.body, { g: G.body });
      B.E(0, by + 1.6 + rear * 0.6, 2.4 + lunge * 0.8, 5.2, 5.4, 4.8, M.body, { k: 2.4, g: G.body });
      for (const sd of [1, -1]) B.E(sd * 3.0, by - 0.6, -6.4, 2.4, 3.0, 2.8, M.body, { k: 1.6, g: G.body });   // ancas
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
      // cauda cheia, baixa (balança atrasada no passo)
      const w = st.tail;
      B.limb([[0, by - 0.4, -8.8], [w * 1.2, by - 0.2, -11.8], [w * 2.0, by - 1.6, -14.4]], 2.0, 1.4, M.body, { k: 1.2, g: G.tail });
      B.E(w * 2.4, by - 2.2, -15.4, 1.7, 1.5, 2.1, M.mark, { k: 1.0, g: G.tail });
      // cabeça baixa, para a frente (mais parada que o corpo; acena no passo)
      const hy = by + 3.2 + rear * 3.0 - lunge * 1.4 + st.head - st.nod * 0.5, hz = 8.6 + lunge * 3.4 - rear * 1.2;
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
    });
    // patas grossas (v0.48: cotovelo, punho e jarrete de verdade), com braçadeiras de casca e garras
    bossLegs(B, st, mo, [[3.1, 3.6 - rear, G.fl, true], [-3.1, 3.6 - rear, G.fr, true], [3.0, -7.0, G.hl, false], [-3.0, -7.0, G.hr, false]], {
      hipY: (front) => by - (front ? 0.4 : 1.2),
      draw: (c, front, g) => {
        drawLeg(B, c, front ? [2.3, 1.75, 1.4, 1.25] : [2.4, 1.6, 1.3, 1.2], M.body, g, { k: 1.0 });
        // braçadeira de casca no antebraço (dianteira) ou na canela (traseira)
        B.C(lerp(c.knee[0], c.ank[0], 0.2), lerp(c.knee[1], c.ank[1], 0.2), lerp(c.knee[2], c.ank[2], 0.2), lerp(c.knee[0], c.ank[0], 0.85), lerp(c.knee[1], c.ank[1], 0.85), lerp(c.knee[2], c.ank[2], 0.85), front ? 1.9 : 1.7, front ? 1.55 : 1.4, M.wood, { k: 0.3, g });
        B.at(c.foot, 0, c.tilt, 0, 1, () => {
          B.E(0, 0, 0.3, 1.5, 0.9, 1.8, M.dark, { k: 0.4, g });
          for (const d of [-0.6, 0, 0.6]) B.C(d, -0.3, 1.4, d * 1.2, -0.7, 2.5, 0.36, 0.1, M.claw, { k: 0, g });
        });
      },
    });
    B.hover = 0;
    return B;
  }

  // ============================================================
  // REI ESPECTRAL (pequeno; v0.28): rei fantasma que flutua, alto e magro — manto estreito no peito que se abre
  // embaixo em farrapos de barra acesa, a capa real presa nos ombros voando atrás, ombreiras de prata com espinhos e
  // a gola alta em leque. No capuz pontudo, uma caveira de olhos acesos; a coroa de prata cravejada flutua por cima.
  // Mãos de osso: o cetro de almas na da frente e a lanterna na outra, com correntes e almas girando em volta. Na
  // preparação ergue o cetro e a lanterna; no golpe aponta o cetro para o alvo e a capa voa para trás.
  // ============================================================
  function wraithKing(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.ko > 0 ? 0 : pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const cy = 10.8 - Math.abs(w) * 0.4 + rear * 0.8, lean = lunge * 1.8 - rear * 0.8, z0 = lean * 0.6;
    // manto: estreito no peito, abre embaixo em farrapos de barra acesa
    B.C(0, cy + 3.4, z0, w * 0.6, cy - 4.8, -0.4, 2.1, 4.3, M.cloth2, { k: 1.4, g: G.body });
    B.E(0, cy + 3.2, z0, 3.0, 2.0, 2.2, M.cloth2, { k: 1.2, g: G.body });
    for (let i = 0; i < 9; i++) {
      const an = (i / 9) * Math.PI * 2, r = 3.8;
      const x0 = Math.sin(an) * r, zz = Math.cos(an) * r * 0.8 - 0.4;
      B.C(x0, cy - 4.4, zz, x0 * 1.15 + w * 0.8, cy - 9.2 - (i % 3) * 1.2, zz * 1.1 - 1.0, 1.2, 0.15, M.cloth2, { k: 0.8, g: G.body });
      B.C(x0, cy - 4.2, zz, x0 * 1.05, cy - 5.4, zz * 1.05, 1.25, 0.95, M.glow, { k: 0.3, g: G.deco });
    }
    B.T(0, cy - 0.4, z0, 2.6, 0.45, M.steel, { k: 0.1, g: G.deco });                                          // cinto de prata
    B.E(0, cy - 0.4, z0 + 2.6, 0.6, 0.6, 0.35, M.glow, { k: 0, g: G.deco });
    // capa real atrás, presa nos ombros: voa para trás no golpe e balança no passo
    for (let i = 0; i < 6; i++) {
      const t = i / 5 - 0.5, x0 = t * 5.4, fl = lunge * 2.6 + Math.abs(w) * 0.6;
      const pts = [[x0, cy + 4.4, z0 - 1.6], [x0 * 1.2 + w * 0.4, cy - 1.0, -3.2 - fl * 0.6], [x0 * 1.35 + w * 0.8, cy - 7.2 - (i % 2) * 0.8, -4.2 - fl]];
      B.limb(pts, 1.1, 0.55, M.cloth, { k: 0.7, g: G.seg });
      B.C(pts[2][0], pts[2][1] + 0.4, pts[2][2], pts[2][0] * 1.05, pts[2][1] - 1.0, pts[2][2] - 0.4, 0.65, 0.12, M.glow, { k: 0.2, g: G.deco });
    }
    for (const sd of [1, -1]) {
      B.E(sd * 3.9, cy + 4.2, z0, 1.8, 1.2, 2.0, M.steel, { k: 0.4, g: G.deco, rot: [0, 0, sd * -20] });           // ombreiras
      for (let i = 0; i < 2; i++) B.C(sd * (3.6 + i * 1.0), cy + 4.8, z0 - 0.4 + i * 0.6, sd * (4.4 + i * 1.4), cy + 6.8 - i * 0.6, z0 - 1.0 + i * 0.6, 0.45, 0.1, M.steel, { k: 0.1, g: G.deco });
    }
    for (let i = 0; i < 5; i++) { const t = i / 4 - 0.5; B.C(t * 5.0, cy + 4.4, z0 - 1.4, t * 7.6, cy + 8.6, z0 - 2.6, 0.7, 0.2, M.cloth, { k: 0.6, g: G.deco }); }   // gola em leque
    // capuz pontudo com a caveira de olhos acesos
    const hy = cy + 7.4, hz = lean;
    B.E(0, hy, hz, 2.8, 3.0, 2.8, M.cloth2, { k: 1.2, g: G.head });
    B.C(0, hy + 1.6, hz - 0.6, 0, hy + 5.2, hz - 2.8, 1.9, 0.2, M.cloth2, { k: 0.8, g: G.head });
    B.E(0, hy - 0.2, hz + 1.3, 2.0, 2.2, 1.5, M.dark, { k: 0.8, g: G.head });                                   // sombra do capuz
    B.E(0, hy - 0.1, hz + 1.9, 1.5, 1.6, 1.1, M.bone, { k: 0.6, g: G.ear });                                     // caveira
    B.X(0, hy - 1.5, hz + 2.1, 0.95, 0.45, 0.6, 0.2, M.bone, { k: 0.3, g: G.ear });                             // queixo
    for (const sd of [1, -1]) B.eye(sd * 0.6, hy + 0.15, hz + 2.85, sd * 0.15, 0.05, 1, () => Models.kit.pat(['KK', 'KG'], { K: K, G: glowEye(WRAITH.eye(mon)) }), 0.2);
    B.eye(0, hy - 1.4, hz + 2.7, 0, 0, 1, () => Models.kit.pat(['K.K.K', '.K.K.'], { K: K }), 0.3, true);       // dentes
    // coroa de prata cravejada, flutuando sobre o capuz (sobe na preparação)
    const ky = hy + 4.4 + Math.sin((w + 1) * 1.6) * 0.3 + rear * 0.8;
    B.T(0, ky, hz - 0.4, 2.5, 0.5, M.steel, { k: 0.2, g: G.deco, rot: [0, 0, 10] });
    for (let i = 0; i < 7; i++) {
      const an = (i / 7) * Math.PI * 2 + 0.3, tall = i % 2 ? 1.2 : 2.4;
      B.C(Math.sin(an) * 2.5, ky, hz - 0.4 + Math.cos(an) * 2.5, Math.sin(an) * 2.8, ky + tall, hz - 0.4 + Math.cos(an) * 2.8, 0.5, 0.1, M.steel, { k: 0.1, g: G.deco });
      if (!(i % 2)) B.E(Math.sin(an) * 2.6, ky + 0.2, hz - 0.4 + Math.cos(an) * 2.6, 0.38, 0.38, 0.38, M.glow, { k: 0, g: G.deco });
    }
    // braços longos com mãos de osso: o cetro de almas na mão da frente (-x) e a lanterna na outra
    const hands = {};
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR, lead = sd < 0;
      const sh = [sd * 3.8, cy + 3.2, z0];
      const rest = lead ? [-5.4, cy + 0.2, 2.6] : [5.6, cy - 0.6, 2.4];
      const up = lead ? [-4.2, cy + 6.6, 3.0] : [4.4, cy + 6.0, 2.4];
      const hit = lead ? [-2.0, cy + 2.6, 8.6] : [5.4, cy + 1.2, 0.2];
      const tgt = v3.mix(v3.mix(rest, up, rear), hit, lunge);
      const { el, hand } = ik2(sh, tgt, 3.4, 3.2, [sd, -0.4, -0.6]);
      B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], 1.4, 1.2, M.cloth2, { k: 0.8, g });
      B.C(el[0], el[1], el[2], hand[0], hand[1], hand[2], 1.25, 0.9, M.cloth2, { k: 0.6, g });
      B.E(hand[0], hand[1], hand[2], 0.8, 0.8, 0.8, M.bone, { k: 0.3, g });
      for (const d of [-0.5, 0, 0.5]) B.C(hand[0], hand[1], hand[2], hand[0] + d, hand[1] - 1.5, hand[2] + 0.9, 0.26, 0.1, M.bone, { k: 0, g });
      for (let i = 0; i < 3; i++) B.T(hand[0] + sd * 0.3, hand[1] - 0.9 - i * 0.9, hand[2] - 1.0, 0.45, 0.16, M.steel, { k: 0, g, rot: [i % 2 ? 90 : 0, 0, 90] });   // correntes
      hands[sd] = hand;
    }
    // cetro de almas: haste de prata com a coroa e o orbe aceso; aponta para o alvo no golpe
    const hR = hands[-1], sdir = v3.norm(v3.mix(v3.mix([-0.1, 1, 0.3], [0, 1, 0.1], rear), [0, 0.15, 1], lunge));
    const top = v3.add(hR, v3.mul(sdir, 6.6)), bot = v3.add(hR, v3.mul(sdir, -1.6));
    B.C(bot[0], bot[1], bot[2], top[0], top[1], top[2], 0.32, 0.32, M.steel, { k: 0, g: G.deco });
    B.E(top[0], top[1], top[2], 1.1, 1.1, 1.1, M.glow, { k: 0, g: G.deco });
    for (let i = 0; i < 4; i++) { const an = i * Math.PI / 2; B.C(top[0], top[1], top[2], top[0] + Math.cos(an) * 1.1, top[1] + 1.2, top[2] + Math.sin(an) * 1.1, 0.25, 0.08, M.steel, { k: 0, g: G.deco }); }
    // lanterna de almas na outra mão
    const hL = hands[1], lz = hL[2] + 0.4;
    B.C(hL[0], hL[1] - 0.2, lz, hL[0], hL[1] - 1.2, lz, 0.18, 0.18, M.steel, { k: 0, g: G.deco });
    B.X(hL[0], hL[1] - 2.8, lz, 1.4, 1.8, 1.4, 0.4, M.steel, { k: 0, g: G.deco });
    B.E(hL[0], hL[1] - 2.8, lz + 0.3, 1.2, 1.5, 1.2, M.glow, { k: 0, g: G.deco });
    // almas girando em volta
    for (let i = 0; i < 3; i++) {
      const an = i * 2.1 + w * 0.8 + rear * 1.4;
      B.E(Math.sin(an) * 7.2, cy + 0.6 + i * 1.8, Math.cos(an) * 4.6 - 1, 0.6, 0.85, 0.6, M.glow, { k: 0, g: G.deco });
      B.C(Math.sin(an) * 7.2, cy + 0.6 + i * 1.8, Math.cos(an) * 4.6 - 1, Math.sin(an - 0.5) * 7.6, cy - 0.6 + i * 1.8, Math.cos(an - 0.5) * 4.8 - 1, 0.4, 0.1, M.glow, { k: 0.3, g: G.deco });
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
    const atk = pose.ko > 0 ? 0 : pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const by = 12.6 + rear * 1.2;
    // o passo (v0.48): anda apoiado nos punhos, como um gorila, em quatro tempos; o tronco balança o peso de um lado para
    // o outro e a cabeça afundada acompanha o ombro. st.legs: [punho +x, punho -x, perna +x, perna -x]
    const st = gaitState(pose, GOLEM_GAIT), mo = bodyMotion(st, [0, by, 0]);
    // um bloco de pedra ao longo de um osso (a → b), da largura hx × hz e com a quina arredondada em r
    const slab = (a, b, hx, hz, r, mat, o) => {
      const d = v3.sub(b, a), len = v3.len(d) || 1;
      B.at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], 0, Math.atan2(-d[2], -d[1]) / DEG, Math.atan2(d[0], Math.hypot(d[1], d[2])) / DEG, 1,
        () => B.X(0, 0, 0, hx, len / 2, hz, r, mat, o));
    };
    // pernas-pilar (v0.48): coxa e canela de pedra (o joelho dobra um pouco para a frente no balanço) e o pé de rocha
    for (const [i, sd] of [[2, 1], [3, -1]]) {
      const g = sd > 0 ? G.hl : G.hr, L = st.legs[i];
      const hip = mo.at([sd * 3.6, 7.4, -0.4]), foot = [sd * 3.8, 1.3 + L.dy, 0.6 + L.dz];
      const reach = v3.len(v3.sub(foot, hip)), l = Math.max(3.3, reach / 1.9);
      const j = ik2(hip, foot, l, l, [0, 0, 1]);
      slab(hip, j.el, 2.4, 2.6, 1.0, M.stone, { k: 0.6, g });
      slab(j.el, foot, 2.2, 2.4, 0.9, M.stone, { k: 0.5, g });
      B.E(j.el[0] * 1.08, j.el[1], j.el[2] + 0.6, 1.5, 1.4, 1.3, M.rock, { k: 0.4, g });              // a rótula de rocha
      B.at(foot, 0, -L.flex * 14, 0, 1, () => B.X(0, -0.3, 0.4, 3.0, 1.2, 3.4, 0.8, M.rock, { k: 0.4, g }));
    }
    mo.body(B, () => {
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
      // cabeça pequena, afundada entre os ombros (acena devagar com o passo)
      const hy = by + 8.4 + rear * 1.4 - lunge * 1.2 + st.head - st.nod * 0.5, hz = 3.6 + lunge * 2.4;
      B.X(0, hy, hz, 2.4, 2.0, 2.2, 0.9, M.stone, { k: 0.8, g: G.head });
      B.X(0, hy + 1.2, hz + 0.6, 2.8, 0.7, 2.0, 0.5, M.rock, { k: 0.4, g: G.head });                          // sobrancelha
      for (const sd of [1, -1]) B.eye(sd * 1.0, hy - 0.2, hz + 2.3, 0, 0, 1, () => Models.kit.pat(['GG'], { G: glowEye(GOLEM.eye(mon)) }), 0.2);
    });
    // braços enormes apoiados nos punhos (golpe com a mão: o punho da frente, o de -x, sobe na preparação e desce
    // esmagando à frente; o outro só acompanha). No passo, cada punho fica parado no chão no apoio e vai à frente num arco;
    // o cotovelo aponta para fora e para trás
    for (const [i, sd] of [[0, 1], [1, -1]]) {
      const g = sd > 0 ? G.armL : G.armR, lead = sd < 0, L = st.legs[i];
      const up = lead ? rear * 7 - lunge * 1.5 : rear * 2;
      const sh = mo.at([sd * 8.2, by + 4.4 + rear, lunge]);
      const fist = [sd * (lead ? 10.2 - lunge * 3.6 : 10.2), 2.9 + up + L.dy, 5.0 + lunge * (lead ? 7.0 : 2.4) + L.dz];
      const wrist = [fist[0], fist[1] + 1.8, fist[2] - 0.4];
      const reach = v3.len(v3.sub(wrist, sh)), l = Math.max(7.2, reach / 1.94);
      const j = ik2(sh, wrist, l, l, [sd * 0.9, -0.1, -0.6]);
      B.C(sh[0], sh[1], sh[2], j.el[0], j.el[1], j.el[2], 2.6, 2.2, M.stone, { k: 1.0, g });
      B.C(j.el[0], j.el[1], j.el[2], wrist[0], wrist[1], wrist[2], 2.2, 2.0, M.stone, { k: 1.0, g });
      B.E(j.el[0] * 1.05, j.el[1], j.el[2] - 0.6, 1.9, 1.7, 1.7, M.rock, { k: 0.6, g });                       // o cotovelo de rocha
      // o punho: os nós dos dedos no chão no apoio; no balanço vira um pouco para trás
      B.at(fist, sd * 12, -L.flex * 22, 0, 1, () => {
        B.X(0, 0, 0, 2.8, 2.6, 2.8, 1.2, M.rock, { k: 0.8, g });
        for (const d of [-1.3, 0, 1.3]) B.X(d, -1.6, 2.2, 0.7, 0.8, 0.7, 0.3, M.stone, { k: 0.2, g });
      });
      const top = mo.at([sd * 8.2, by + 6.8 + rear, lunge - 0.6]);
      crystal(B, top[0], top[1], top[2], top[0] * 1.1, top[1] + 3.0, top[2] - 1.2, 0.9, M.crystal, g);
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
  // SENHOR DAS BRASAS (enorme; v0.28): salamandra colossal, baixa e pesada, de couro negro rachado com o magma
  // brilhando nas fendas (no corpo todo), a crista de chamas e os espinhos de obsidiana na espinha, a barriga em brasa,
  // cabeça larga de sobrancelha pesada com dois pares de chifres e a baba de lava. A cauda termina numa labareda. Na
  // preparação empina, ergue a cabeça e a boca acende; no golpe avança a cabeça e cospe fogo.
  // ============================================================
  function emberLord(mon, pose) {
    const B = builder(mon.size), s = B.s;
    const atk = pose.ko > 0 ? 0 : pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const by = 7.0 + rear * 1.2;   // v0.48: um pouco mais alto, os cotovelos abertos à mostra
    // o passo (v0.48): o andar de salamandra, de pernas abertas para os lados, a coluna virando de um lado para o outro
    // (yaw) e a cauda ondulando atrás
    const st = gaitState(pose, EMBER_GAIT), mo = bodyMotion(st, [0, by, -2.4]), w = st.tail;
    const cracks = (x, y, z) => Math.abs(Math.sin(x * 0.7 / s + z * 0.35 / s) + Math.sin(z * 0.6 / s - y * 0.4 / s) * 0.8) < 0.12 && y > (by - 2.6) * s;
    mo.body(B, () => {
    // tronco baixo e largo com o magma nas fendas; o peito sobe ao empinar
    B.E(0, by, -2.6, 7.0, 4.6, 9.4, M.body, { g: G.body, mat2: M.flameCore, pat: cracks });
    B.E(0, by + 0.8 + rear, 5.0 + lunge, 6.4, 5.0, 5.2, M.body, { k: 2.4, g: G.body, mat2: M.flameCore, pat: cracks });
    for (let i = 0; i < 5; i++) B.E(0, by - 3.6, 5 - i * 2.6, 3.6 - i * 0.3, 0.6, 1.2, M.flame, { k: 0.6, g: G.body });   // barriga em brasa
    // crista de chamas e espinhos de obsidiana ao longo da espinha
    for (let i = 0; i < 6; i++) {
      const z = 4.0 - i * 2.8, y = by + 4.4 - i * 0.25 + (i < 2 ? rear * 0.8 : 0);
      flameFan(B, 0, y, z, 1.25 - i * 0.1, 1, { h: 4.2 - i * 0.3, back: 0.7 });
      for (const sd of [1, -1]) spike(B, sd * 1.6, y - 0.6, z - 0.8, sd * 2.4, y + 2.0 - i * 0.2, z - 1.8, 0.7, M.horn, { g: G.body });
    }
    // cauda grossa com a labareda na ponta
    const tail = spine(8, { z0: -11, z1: -26, y0: by - 0.6, y1: 1.6, r0: 3.4, r1: 1.0, amp: 3.0 + Math.abs(w), waves: 0.7, phase: w * 1.2, lift: 1.0 });
    drawSpine(B, tail, M.body, { k: 1.1, g: G.tail });
    const te = tail[tail.length - 1];
    ember(B, te.x, te.y + 0.6, te.z - 0.6, 1.8, G.tail);
    flameFan(B, te.x, te.y + 0.8, te.z - 0.6, 1.5, 3, { h: 3.8, back: 0.8, g: G.tail });
    // cabeça larga e pesada: sobrancelha, dois pares de chifres, mandíbula com lava; a boca acende na preparação e
    // cospe fogo no golpe
    const hy = by + 3.6 + rear * 3.4 - lunge * 1.2 + st.head - st.nod * 0.4, hz = 11.0 + lunge * 4.4 - rear * 1.6;
    const open = lunge * 2.2 + rear * 1.0;
    B.C(0, by + 1.4, 7.0 + lunge, 0, hy - 0.4, hz - 2.6, 3.9, 3.3, M.body, { k: 1.4, g: G.head });
    B.E(0, hy, hz, 4.8, 3.3, 5.0, M.body, { k: 1.4, g: G.head });
    B.E(0, hy - 0.4, hz + 4.4, 3.5, 2.1, 3.2, M.body, { k: 1.2, g: G.head });
    B.E(0, hy + 1.8, hz + 2.0, 4.2, 1.1, 2.4, M.body2, { k: 0.6, g: G.head });                                      // sobrancelha
    B.E(0, hy - 2.5 - open, hz + 3.6, 3.2, 1.0, 3.4, M.body2, { k: 0.8, g: G.head });                               // mandíbula
    if (open > 0.2) B.E(0, hy - 1.5 - open * 0.5, hz + 4.8, 2.4, 0.6 + open * 0.35, 2.2, M.flameCore, { k: 0, g: G.head });
    for (const sd of [1, -1]) {
      B.limb([[sd * 3.0, hy + 2.2, hz - 1.6], [sd * 5.6, hy + 4.0, hz - 4.0], [sd * 6.4, hy + 7.0, hz - 6.8], [sd * 5.6, hy + 8.6, hz - 8.2]], 1.3, 0.25, M.horn, { k: 0.3, g: G.ear });
      B.C(sd * 4.2, hy - 0.4, hz - 1.0, sd * 7.2, hy - 1.4, hz - 3.6, 0.95, 0.15, M.horn, { k: 0.2, g: G.ear });
      for (const dz of [5.4, 6.8]) B.C(sd * 1.8, hy - 1.8, hz + dz, sd * 1.9, hy - 3.0 - open * 0.6, hz + dz + 0.2, 0.42, 0.12, M.claw, { k: 0, g: G.head });   // presas
      B.C(sd * 1.8, hy - 2.8 - open, hz + 6.0, sd * 1.9, hy - 4.8 - open, hz + 6.2, 0.55, 0.3, M.flameCore, { k: 0.2, g: G.head });   // baba de lava
    }
    if (lunge > 0.3) {                                                                                                   // o fogo cuspido
      const fz = hz + 6.4;
      B.C(0, hy - 1.4 - open * 0.5, fz, 0, hy - 2.2, fz + 7.0 * lunge, 1.6, 2.6 * lunge, M.flame, { k: 0.4, g: G.deco });
      B.C(0, hy - 1.4 - open * 0.5, fz + 0.4, 0, hy - 2.0, fz + 5.0 * lunge, 0.9, 1.6 * lunge, M.flameCore, { k: 0, g: G.deco });
    }
    B.headEyes(0, hy + 1.0, hz + 0.8, 4.8, 3.3, 5.0, 42, 0.2, eyePattern('glow', 1.0, glowEye(EMBER.eye(mon))));
    });
    // patas curtas e grossas, abertas para os lados (v0.48: o cotovelo e o joelho para fora, como as salamandras), com o
    // magma nas fendas e as garras; a pata fica parada no chão enquanto o corpo passa
    bossLegs(B, st, mo, [[4.8, 4.8 - rear, G.fl, true], [-4.8, 4.8 - rear, G.fr, true], [5.2, -7.6, G.hl, false], [-5.2, -7.6, G.hr, false]], {
      hipY: () => by - 1.0, hipDrop: 0.4, splay: 1.42, pawZ: 1.4,
      chain: (front, sd) => ({ pole: front ? [sd, 0.25, -0.35] : [sd, 0.25, 0.35], hock: 14, carpus: 4, fold: front ? 70 : 30 }),
      draw: (c, front, g) => {
        drawLeg(B, c, [2.4, 2.0, 1.75, 1.6], M.body, g, { k: 1.1, skin: { mat2: M.flameCore, pat: cracks } });
        B.at(c.foot, 0, c.tilt, 0, 1, () => {
          B.E(0, 0, 0.5, 2.0, 0.9, 2.2, M.dark, { k: 0.5, g });
          for (const d of [-0.8, 0, 0.8]) B.C(d, -0.2, 1.7, d * 1.3, -0.7, 3.1, 0.46, 0.12, M.claw, { k: 0, g });
        });
      },
    });
    B.hover = 0;
    return B;
  }

  // ============================================================
  // GUARDIÃ DA ALVORADA (média; v0.28, no estilo da Kayle): anjo guerreiro que voa de verdade — armadura de placas de
  // ouro, saia longa de pano claro com o saiote de placas e os sapatos de ponta, elmo fechado de viseira em T com asas
  // de penas e o cabelo de fogo saindo dele, um par de asas de penas brancas com as pontas de ouro (featherWing, no
  // ritmo da batida) e embaixo delas as asas de fogo, o disco de sol atrás da cabeça e a espada de fogo: em guarda ao
  // lado, erguida por cima da cabeça na preparação e descendo num corte no golpe; a outra mão acende a luz.
  // ============================================================
  function dawnGuardian(mon, pose) {
    const B = builder(mon.size);
    const atk = pose.ko > 0 ? 0 : pose.atk || 0, a = pose.wing || wingGlide;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const flapS = Math.sin((a.ph >= 0 ? a.ph : 0.25) * Math.PI * 2);                // a saia e o cabelo seguem a batida
    const cy = 11.4 + rear * 0.6, lean = lunge * 1.4 - rear * 0.6, z0 = lean * 0.5;
    // saia longa de pano claro que voa para trás; saiote de placas de ouro; sapatos de ponta
    B.C(0, cy - 0.6, z0, flapS * 0.4, cy - 8.6, -1.6, 2.2, 3.4, M.cloth, { k: 1.2, g: G.body });
    for (let i = 0; i < 5; i++) {
      const t = i / 4 - 0.5, x = t * 4.4;
      B.limb([[x, cy - 7.6, -1.2 + Math.abs(t) * 0.6], [x * 1.15 + flapS * 0.6, cy - 10.0 - (i % 2) * 0.6, -2.8], [x * 1.25 + flapS * 1.2, cy - 11.2 - (i % 2), -4.8 - Math.abs(t)]], 1.0, 0.25, M.cloth, { k: 0.6, g: G.body });
    }
    for (let i = 0; i < 5; i++) {
      const an = (i / 4 - 0.5) * 2.2;
      B.X(Math.sin(an) * 2.3, cy - 1.8, z0 + Math.cos(an) * 1.9, 0.85, 1.5, 0.25, 0.2, M.metal, { k: 0.2, g: G.deco, rot: [an * 57.3, 8, 0] });
    }
    for (const sd of [1, -1]) B.C(sd * 1.1, cy - 8.2, 0.2, sd * 1.3, cy - 10.8, 1.2, 0.85, 0.15, M.metal, { k: 0.3, g: sd > 0 ? G.fl : G.fr });
    B.T(flapS * 0.4, cy - 8.0, -1.5, 3.25, 0.4, M.metal, { k: 0.2, g: G.deco });                                 // barra de ouro
    B.X(0, cy - 5.0, z0 + 2.7, 1.2, 4.0, 0.25, 0.2, M.cloth2, { k: 0.3, g: G.deco, rot: [0, 10, 0] });            // tabardo com o sol
    B.E(0, cy - 3.6, z0 + 3.0, 0.75, 0.75, 0.3, M.flameCore, { k: 0, g: G.deco });
    // couraça de ouro com o peito em relevo e a gema de sol, cintura, cinto e ombreiras de três placas
    B.E(0, cy + 2.8, z0, 3.0, 3.3, 2.2, M.metal, { k: 1.0, g: G.body });
    B.E(0, cy + 2.5, z0 + 1.5, 1.8, 1.9, 0.8, M.metal, { k: 0.6, g: G.body });
    B.E(0, cy + 3.3, z0 + 2.2, 0.8, 0.8, 0.45, M.flameCore, { k: 0, g: G.deco });
    B.E(0, cy + 0.2, z0, 2.0, 1.4, 1.6, M.cloth2, { k: 1.0, g: G.body });
    B.T(0, cy - 0.5, z0, 2.3, 0.5, M.metal, { k: 0.2, g: G.deco });
    for (const sd of [1, -1]) {
      for (let i = 0; i < 3; i++) B.E(sd * (3.2 + i * 0.35), cy + 4.8 - i * 0.9, z0 - 0.1, 1.9 - i * 0.25, 1.0, 1.9 - i * 0.2, M.metal, { k: 0.4, g: i % 2 ? G.deco : G.body, rot: [0, 0, sd * (-16 - i * 6)] });
      B.C(sd * 3.6, cy + 5.4, z0 - 0.4, sd * 5.6, cy + 7.8, z0 - 1.4, 0.6, 0.1, M.metal, { k: 0.1, g: G.deco });
    }
    // asas de penas brancas com as pontas de ouro (batida de chefe: mais curta e pesada) e, embaixo delas, as asas de
    // fogo: três línguas que abrem para fora e para baixo e acompanham a batida
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.wingL : G.wingR;
      featherWing(B, sd, [sd * 2.0, cy + 5.2, -2.0], a, {
        g, L: [4.6, 5.6, 3.8], p1: 7.0, p2: 7.6, n1: 8, n2: 6, w: 1.9, r: 1.4, fan: 82, nTip: 4, th: 1.2, amp: 0.85, base: [10, 0],
        mat: M.cloth2, feather: M.cloth2, tipMat: M.metal, under: M.cloth,
      });
      for (let i = 0; i < 3; i++) {
        const an = (-16 - i * 22 + (a.flap || 0) * 14) * DEG, len = 7.2 - i * 1.3;
        const r0 = [sd * 1.6, cy + 2.6 - i * 0.6, -2.0 - i * 0.3], d = v3.norm([sd * Math.cos(an), Math.sin(an), -0.45]);
        const tip = v3.add(r0, v3.mul(d, len)), mid = v3.add(r0, v3.mul(d, len * 0.55));
        B.C(r0[0], r0[1], r0[2], tip[0], tip[1], tip[2], 1.05, 0.15, M.flame, { k: 0.4, g });
        B.C(r0[0], r0[1], r0[2] + 0.3, mid[0], mid[1], mid[2] + 0.3, 0.7, 0.12, M.flameCore, { k: 0, g });
      }
    }
    // disco de sol atrás da cabeça, o cabelo de fogo voando para trás e o elmo fechado de ouro (viseira em T, olhos
    // acesos, crista e asas de penas dos lados)
    const hy = cy + 7.8 + headSteady(pose), hz = lean;
    B.T(0, hy + 0.6, hz - 2.8, 3.9, 0.5, M.flameCore, { k: 0, g: G.deco, rot: [0, 90, 0] });
    for (let i = 0; i < 12; i++) {
      const an = (i / 12) * Math.PI * 2, r0 = 4.3, r1 = 5.4 + (i % 2) * 1.4;
      B.C(Math.sin(an) * r0, hy + 0.6 + Math.cos(an) * r0, hz - 2.9, Math.sin(an) * r1, hy + 0.6 + Math.cos(an) * r1, hz - 3.0, 0.45, 0.1, M.flameCore, { k: 0, g: G.deco });
    }
    for (const [x, len] of [[-1.2, 5.6], [0, 7.0], [1.2, 5.2]]) {
      const p0 = [x, hy + 0.4, hz - 1.6], tip = [x * 1.6, hy - 2.6 + flapS * 0.5, hz - 1.6 - len], m = v3.mix(p0, tip, 0.6);
      B.C(p0[0], p0[1], p0[2], tip[0], tip[1], tip[2], 1.1, 0.2, M.flame, { k: 0.5, g: G.ear });
      B.C(p0[0], p0[1] + 0.2, p0[2] + 0.2, m[0], m[1] + 0.2, m[2], 0.7, 0.15, M.flameCore, { k: 0, g: G.ear });
    }
    B.E(0, hy, hz, 2.4, 2.6, 2.4, M.metal, { k: 1.0, g: G.head });
    B.X(0, hy - 0.1, hz + 2.0, 1.6, 0.42, 0.5, 0.2, M.dark, { k: 0.2, g: G.head });
    B.X(0, hy - 1.1, hz + 2.0, 0.38, 1.0, 0.5, 0.15, M.dark, { k: 0.2, g: G.head });
    for (const sd of [1, -1]) B.eye(sd * 0.85, hy - 0.1, hz + 2.55, 0, 0, 1, () => Models.kit.pat(['GG'], { G: glowEye(DAWN.eye(mon)) }), 0.2);
    B.C(0, hy + 2.2, hz - 0.2, 0, hy + 4.6, hz - 2.6, 0.9, 0.2, M.metal, { k: 0.3, g: G.head });
    for (const sd of [1, -1]) for (let i = 0; i < 3; i++) {
      const an = (52 - i * 20) * DEG, base = [sd * 2.1, hy + 0.8 - i * 0.4, hz - 0.6 - i * 0.3];
      const tip = v3.add(base, v3.mul(v3.norm([sd * Math.cos(an) * 0.7, Math.sin(an), -0.7]), 3.6 - i * 0.6));
      B.C(base[0], base[1], base[2], tip[0], tip[1], tip[2], 0.6, 0.12, i ? M.metal : M.cloth2, { k: 0.2, g: G.ear });
    }
    // braço da espada (o de -x, perto da câmera de lado): em guarda ao lado; na preparação a espada sobe por cima da
    // cabeça e no golpe desce num corte para a frente
    const shR = [-3.4, cy + 4.0, z0];
    const { el: eR, hand: hR } = ik2(shR, v3.mix(v3.mix([-4.8, cy + 1.2, 2.6], [-3.0, cy + 9.6, 1.0], rear), [-1.4, cy + 2.4, 7.6], lunge), 3.2, 3.0, [-0.6, -0.5, -0.6]);
    B.C(shR[0], shR[1], shR[2], eR[0], eR[1], eR[2], 1.0, 0.85, M.metal, { k: 0.6, g: G.armR });
    B.C(eR[0], eR[1], eR[2], hR[0], hR[1], hR[2], 0.85, 0.8, M.metal, { k: 0.5, g: G.armR });
    B.E(hR[0], hR[1], hR[2], 1.0, 1.0, 1.0, M.metal, { k: 0.3, g: G.armR });
    const sdir = v3.norm(v3.mix(v3.mix([-0.1, 1, 0.45], [0.05, 0.85, -0.55], rear), [0.05, -0.35, 1], lunge));
    let cx = v3.cross(sdir, [0, 0, 1]);
    if (v3.len(cx) < 0.3) cx = v3.cross(sdir, [0, 1, 0]);
    cx = v3.norm(cx);
    const cg = v3.add(hR, v3.mul(sdir, 1.0)), tipS = v3.add(cg, v3.mul(sdir, 10.4)), pm = v3.add(hR, v3.mul(sdir, -1.2));
    const g1 = v3.add(cg, v3.mul(cx, 1.8)), g2 = v3.add(cg, v3.mul(cx, -1.8));
    B.C(pm[0], pm[1], pm[2], cg[0], cg[1], cg[2], 0.4, 0.4, M.metal, { k: 0, g: G.deco });                       // cabo
    B.E(pm[0], pm[1], pm[2], 0.6, 0.6, 0.6, M.flameCore, { k: 0, g: G.deco });                                     // pomo
    B.C(g1[0], g1[1], g1[2], g2[0], g2[1], g2[2], 0.55, 0.55, M.metal, { k: 0.1, g: G.deco });                   // guarda
    B.C(cg[0], cg[1], cg[2], tipS[0], tipS[1], tipS[2], 1.0, 0.15, M.flameCore, { k: 0.2, g: G.deco });          // lâmina de fogo
    for (const t of [0.25, 0.5, 0.75]) {                                                                             // chamas lambendo a lâmina
      const p = v3.mix(cg, tipS, t), q = v3.add(p, [0, 2.0 - t * 0.6, 0]);
      B.C(p[0], p[1], p[2] - 0.2, q[0], q[1], q[2] - 0.6, 0.75 - t * 0.2, 0.1, M.flame, { k: 0.3, g: G.deco });
    }
    // a outra mão: aberta ao lado; na conjuração vem para a frente com a luz
    const shL = [3.4, cy + 4.0, z0];
    const { el: eL, hand: hL } = ik2(shL, v3.mix(v3.mix([4.6, cy + 1.6, 1.8], [2.4, cy + 4.4, 6.2], rear), [4.2, cy + 2.8, -1.2], lunge), 3.2, 3.0, [0.6, -0.5, -0.6]);
    B.C(shL[0], shL[1], shL[2], eL[0], eL[1], eL[2], 1.0, 0.85, M.metal, { k: 0.6, g: G.armL });
    B.C(eL[0], eL[1], eL[2], hL[0], hL[1], hL[2], 0.85, 0.8, M.metal, { k: 0.5, g: G.armL });
    B.E(hL[0], hL[1], hL[2], 1.0, 1.0, 1.0, M.metal, { k: 0.3, g: G.armL });
    if (rear > 0.5) B.E(hL[0], hL[1] + 0.4, hL[2] + 1.4, 1.4 * rear, 1.4 * rear, 1.4 * rear, M.flameCore, { k: 0, g: G.deco });
    B.hover = 0;
    return B;
  }

  // ============================================================
  // HIDRA DO BREJO (enorme; v0.28): corpo atarracado coberto de musgo e lama que escorre, juncos no lombo e cinco
  // pescoços grossos em S (com as placas claras da barriga) que sobem do peito e se curvam para a frente. As cabeças são
  // grandes e cada uma tem o seu jeito: a do meio, maior, com a crista em leque; as do lado com chifres curvos; as de
  // fora com espinhos no queixo. Cada uma balança no seu ritmo; no golpe todas mergulham de boca aberta (as línguas
  // para fora) e na preparação se erguem.
  // ============================================================
  function hydra(mon, pose) {
    const B = builder(mon.size);
    const atk = pose.ko > 0 ? 0 : pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const by = 6.2 + rear * 0.6;   // v0.48: um pouco mais alto, as patas de lagarto à mostra
    // o passo (v0.48): pesado, em quatro tempos, o corpo rolando de um lado para o outro; os pescoços balançam cada um no
    // seu ritmo enquanto ela anda
    const st = gaitState(pose, HYDRA_GAIT), mo = bodyMotion(st, [0, by, -1.6]), w = st.tail;
    mo.body(B, () => {
    B.E(0, by, -2.6, 7.0, 4.8, 7.4, M.body, { g: G.body });
    B.E(0, by + 0.8, 2.0 + lunge * 0.6, 6.0, 4.6, 4.2, M.body, { k: 2.2, g: G.body });
    B.E(0, by - 2.2, 2.6 + lunge * 0.6, 4.2, 1.6, 3.4, M.belly, { k: 1.0, g: G.body });
    for (const [x, z] of [[-3.6, -3.4], [3.2, -4.6], [0, -6.6], [4.6, 0.4]]) moss(B, x, by + 4.2 - Math.abs(x) * 0.15, z, 2.0, G.body);
    for (const [x, z] of [[-5.6, -1.0], [5.8, -2.6], [-4.4, -6.0]]) B.C(x, by + 1.6, z, x * 1.08, by - 1.8, z + 0.4, 0.8, 0.45, M.water, { k: 0.5, g: G.body });   // lama escorrendo
    for (let i = 0; i < 7; i++) B.C(-4.4 + i * 1.5, by + 3.4, -4 - (i % 3), -4.8 + i * 1.6, by + 6.8 + (i % 2), -4.6 - (i % 3), 0.3, 0.1, M.leaf, { k: 0, g: G.deco });   // juncos
    B.limb([[0, by - 1, -9], [w * 2, 2.6 + (by - 5.0) * 0.6, -13.2], [w * 3, 0.8 + (by - 5.0) * 0.4, -16.2]], 2.6, 1.2, M.body, { k: 1.0, g: G.tail });
    // cinco pescoços em S e as cabeças, cada uma com o seu jeito
    const NECKS = [[-11.0, 14.2, 6.4, G.neck2, 1.05, 'jaw'], [-6.0, 19.2, 8.2, G.neck3, 1.15, 'horn'], [0, 22.8, 9.4, G.head, 1.4, 'crest'], [6.0, 19.2, 8.2, G.seg, 1.15, 'horn'], [11.0, 14.2, 6.4, G.seg + 1, 1.05, 'jaw']];
    NECKS.forEach(([x, y, z, g, big, kind], i) => {
      const ph = Math.sin(i * 1.9 + (st.on ? st.ph * Math.PI * 2 * (1 + (i % 2) * 0.5) : 0)) * 0.9;
      const hx = x + ph * 0.7, hy = y + rear * 2.6 - lunge * 4.0 + ph, hz = z + lunge * 4.8 - rear * 1.8;
      const base = [x * 0.26, by + 2.8, 2.4];
      const p1 = [x * 0.55 + ph * 0.2, by + (hy - by) * 0.4, 1.4], p2 = [x * 0.82 + ph * 0.4, by + (hy - by) * 0.72, 3.6 + (hz - 2.4) * 0.3];
      B.limb([base, p1, p2, [hx, hy - 1.8 * big, hz - 1.6 * big]], 2.3 * big, 1.35 * big, M.body, { k: 1.2, g });
      B.limb([[base[0], base[1] - 0.2, base[2] + 1.4], [p1[0], p1[1], p1[2] + 1.6 * big], [p2[0], p2[1], p2[2] + 1.3 * big], [hx, hy - 2.2 * big, hz - 0.6 * big]], 1.2 * big, 0.75 * big, M.belly, { k: 0.8, g });
      // cabeça: crânio, focinho, mandíbula que abre no golpe (com a língua), presas e olhos acesos
      const open = lunge * 1.2 + rear * 0.5;
      B.E(hx, hy, hz, 2.1 * big, 1.7 * big, 2.5 * big, M.body, { k: 1.0, g });
      B.E(hx, hy - 0.4 * big, hz + 2.4 * big, 1.5 * big, 1.0 * big, 2.1 * big, M.body, { k: 0.8, g });
      B.E(hx, hy + 0.9 * big, hz + 0.9 * big, 1.9 * big, 0.55 * big, 1.6 * big, M.body2, { k: 0.5, g });                    // sobrancelha
      B.E(hx, hy - 1.4 * big - open * 0.9, hz + 2.1 * big, 1.25 * big, 0.5 * big, 1.9 * big, M.belly, { k: 0.5, g });
      if (open > 0.4) B.C(hx, hy - 1.0 * big - open * 0.5, hz + 2.6 * big, hx + ph * 0.3, hy - 1.6 * big - open, hz + 5.2 * big, 0.3 * big, 0.12, M.pink, { k: 0, g: G.deco });   // língua
      for (const sd of [1, -1]) {
        B.C(hx + sd * 0.65 * big, hy - 0.9 * big, hz + 3.6 * big, hx + sd * 0.65 * big, hy - 1.8 * big - open * 0.4, hz + 3.7 * big, 0.3 * big, 0.08, M.horn, { k: 0, g });
        if (kind === 'horn') B.limb([[hx + sd * 1.0 * big, hy + 1.1 * big, hz - 0.6], [hx + sd * 2.4 * big, hy + 2.8 * big, hz - 2.2], [hx + sd * 2.2 * big, hy + 2.4 * big, hz - 4.0]], 0.55 * big, 0.12, M.horn, { k: 0.2, g });
        if (kind === 'jaw') for (const dz of [0.4, 1.6]) B.C(hx + sd * 1.0 * big, hy - 1.2 * big - open * 0.6, hz + dz * big, hx + sd * 1.8 * big, hy - 2.4 * big - open * 0.6, hz + (dz - 0.6) * big, 0.32 * big, 0.08, M.horn, { k: 0, g });
      }
      if (kind === 'crest') for (let j = 0; j < 5; j++) {                                                          // crista em leque
        const t = j / 4 - 0.5;
        B.C(hx + t * 1.4 * big, hy + 1.2 * big, hz - 0.8 * big, hx + t * 4.2 * big, hy + (3.6 - Math.abs(t) * 1.6) * big, hz - 3.0 * big, 0.5 * big, 0.12, M.horn, { k: 0.2, g });
        if (j < 4) B.C(hx + (t + 0.12) * 2.6 * big, hy + 1.6 * big, hz - 1.6 * big, hx + (t + 0.12) * 3.6 * big, hy + (2.8 - Math.abs(t + 0.12) * 1.4) * big, hz - 2.6 * big, 0.55 * big, 0.2, M.leaf, { k: 0.4, g });
      }
      B.headEyes(hx, hy + 0.2, hz, 2.1 * big, 1.7 * big, 2.5 * big, 40, 0.2, eyePattern('glow', 1.0, glowEye(HYDRA.eye(mon))));
    });
    });
    // quatro patas curtas de lagarto (v0.48: cotovelo e joelho para fora, a pata parada no chão no apoio), garras de chifre
    bossLegs(B, st, mo, [[5.2, 3.8, G.fl, true], [-5.2, 3.8, G.fr, true], [5.4, -6.4, G.hl, false], [-5.4, -6.4, G.hr, false]], {
      hipY: () => by - 1.4, hipDrop: 0.4, splay: 1.16, pawZ: 1.2,
      chain: (front, sd) => ({ pole: front ? [sd * 0.7, 0.2, -0.7] : [sd * 0.7, 0.2, 0.7], hock: 16, fold: front ? 70 : 32 }),
      draw: (c, front, g) => {
        drawLeg(B, c, [2.3, 1.9, 1.65, 1.5], M.body, g, { k: 1.0 });
        B.at(c.foot, 0, c.tilt, 0, 1, () => {
          B.E(0, 0, 0.4, 1.8, 0.85, 2.0, M.body, { k: 0.5, g });
          for (const d of [-0.7, 0, 0.7]) B.C(d, -0.2, 1.4, d * 1.3, -0.7, 2.6, 0.4, 0.1, M.horn, { k: 0, g });
        });
      },
    });
    B.hover = 0;
    return B;
  }

  // ============================================================
  // TITÃ DE BASALTO (enorme; v0.28): gigante de rocha vulcânica de pé — tronco e braços de basalto rachado com a lava
  // brilhando nas fendas, colunas de basalto (prismas de topo cortado) saindo dos ombros e das costas, coração de magma
  // que pulsa no peito, cabeça de sobrancelha pesada com a boca de lava e chaminés nas costas soltando fogo e fumaça.
  // Na preparação ergue os dois punhos juntos por cima da cabeça; no golpe agacha e desce os dois no chão à frente,
  // levantando pedras e brasas.
  // ============================================================
  function titan(mon, pose) {
    const B = builder(mon.size), s = B.s;
    const w = pose.walk || 0, atk = pose.ko > 0 ? 0 : pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const hip = 8.6 - Math.abs(w) * 0.4 - lunge * 1.4;
    const lava = (x, y, z) => Math.abs(Math.sin(x * 0.9 / s + y * 0.55 / s) + Math.sin(z * 0.8 / s - y * 0.3 / s) * 0.7) < 0.13;
    // pernas de coluna (o prisma girado mostra a quina na frente) e os pés pesados
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.hl : G.hr, ph = sd * w, lift = Math.max(0, ph) * 1.4;
      B.X(sd * 3.0, hip - 3.4 + lift * 0.5, ph * 1.6, 2.1, 3.4, 2.2, 0.6, M.stone, { k: 0.5, g, rot: [30, 0, 0], mat2: M.flameCore, pat: lava });
      B.X(sd * 3.2, 1.8 + lift, ph * 1.8 + 0.6, 2.5, 1.8, 2.9, 0.6, M.dark, { k: 0.4, g, rot: [30, 0, 0] });
    }
    // quadril e tronco maciço de basalto com a lava nas fendas; o coração de magma pulsa (maior na preparação)
    const ty = hip + 6.4 + rear * 0.6, tz = 0.6 + lunge * 2.4;
    B.X(0, hip, 0, 4.4, 2.4, 3.2, 1.2, M.stone, { k: 1.0, g: G.body });
    B.E(0, ty, tz, 6.8, 5.6, 4.6, M.stone, { k: 2.2, g: G.body, mat2: M.flameCore, pat: lava });
    B.E(0, ty, tz + 4.0, 2.2 + rear * 0.5, 2.4 + rear * 0.5, 1.2, M.flame, { k: 0, g: G.deco });
    B.E(0, ty + 0.2, tz + 4.6, 1.2 + rear * 0.4, 1.4 + rear * 0.4, 0.8, M.flameCore, { k: 0, g: G.deco });
    // colunas de basalto nos ombros e nas costas: prismas escuros de alturas diferentes com o topo cortado (mais claro)
    for (const [x, y, z, r, h] of [[5.8, 9.4, -0.4, 1.05, 4.4], [7.4, 8.6, 0.6, 0.85, 3.2], [4.4, 9.0, -1.8, 0.8, 3.0], [0, 10.0, -3.4, 1.1, 5.0], [1.9, 9.6, -3.0, 0.85, 3.6]]) {
      for (const sd of x ? [1, -1] : [1]) {
        const cx = x * sd, cy = ty - 6.4 + y + h * 0.5;
        B.X(cx, cy, z + tz, r, h * 0.5, r, 0.15, M.dark, { k: 0.2, g: G.deco, rot: [30, 0, 0] });
        B.X(cx, cy + h * 0.5 + 0.05, z + tz, r * 0.82, 0.14, r * 0.82, 0.05, M.foam, { k: 0, g: G.deco, rot: [30, 0, 0] });
      }
    }
    // cabeça: sobrancelha pesada, olhos acesos, boca de lava e queixo
    const hy = hip + 12.8 + rear * 1.2 - lunge * 1.4, hz = 1.8 + lunge * 3.2;
    B.X(0, hy, hz, 2.3, 2.3, 2.2, 0.8, M.stone, { k: 0.8, g: G.head });
    B.X(0, hy + 1.1, hz + 0.9, 2.8, 0.7, 1.6, 0.4, M.dark, { k: 0.4, g: G.head });
    for (const sd of [1, -1]) B.eye(sd * 1.0, hy + 0.1, hz + 2.3, 0, 0, 1, () => Models.kit.pat(['GG', 'GG'], { G: glowEye(TITAN.eye(mon)) }), 0.2);
    B.E(0, hy - 1.1, hz + 2.1, 1.4, 0.4 + lunge * 0.5 + rear * 0.3, 0.45, M.flameCore, { k: 0, g: G.head });
    B.X(0, hy - 2.0, hz + 1.0, 2.0, 0.7, 1.6, 0.4, M.stone, { k: 0.4, g: G.head });
    // braços longos (dois ossos): parados, os punhos pendurados perto dos joelhos; na preparação sobem juntos por cima
    // da cabeça; no golpe descem no chão à frente
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      const sh = [sd * 7.0, hip + 9.4 + rear, tz - 0.4];
      const fist = v3.mix(v3.mix([sd * 8.8, 4.4, 2.6], [sd * 2.2, hip + 20.0, 1.8], rear), [sd * 2.4, 3.0, 11.0], lunge);
      const { el, hand } = ik2(sh, fist, 7.0, 6.6, [sd, -0.6, -0.8]);
      B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], 2.3, 2.0, M.stone, { k: 0.9, g, mat2: M.flameCore, pat: lava });
      B.C(el[0], el[1], el[2], hand[0], hand[1], hand[2], 2.0, 1.8, M.stone, { k: 0.9, g, mat2: M.flameCore, pat: lava });
      B.X(hand[0], hand[1], hand[2], 2.4, 2.4, 2.4, 0.9, M.dark, { k: 0.6, g });
      B.C(hand[0], hand[1] - 2.2, hand[2] + 0.6, hand[0] + 0.2, hand[1] - 3.8, hand[2] + 0.6, 0.5, 0.2, M.flameCore, { k: 0.2, g });   // lava pingando
    }
    if (lunge > 0.3) for (let i = 0; i < 5; i++) {                                                                     // pedras e brasas do impacto
      const an = (i / 5) * Math.PI * 2 + 0.4, r = 3.4 + (i % 2) * 1.6;
      rockPlate(B, Math.cos(an) * r, 1.6 + (i % 3) * 1.4 * lunge, 11 + Math.sin(an) * r * 0.6, 0.9, 0.8, 0.9, [an * 50, 20, 10], i % 2 ? M.stone : M.dark);
      ember(B, Math.cos(an + 0.6) * (r + 1.2), 3.2 + i * 0.6 * lunge, 11 + Math.sin(an + 0.6) * r * 0.5, 0.6);
    }
    // chaminés nas costas soltando fogo e fumaça
    for (const [x, z] of [[-2.8, -3.6], [2.6, -3.8]]) {
      const by = ty + 3.4 + rear * 0.4;
      B.C(x, by, z + tz, x * 1.1, by + 3.0, z + tz - 0.8, 1.1, 0.85, M.dark, { k: 0.3, g: G.deco });
      flame(B, x * 1.1, by + 2.8, z + tz - 0.8, 2.8, 0.8, { back: 0.6 });
      B.E(x * 1.3, by + 6.4, z + tz - 2.0, 1.3, 1.3, 1.3, M.foam, { k: 0.8, g: G.deco });
      B.E(x * 1.5, by + 8.2, z + tz - 2.8, 1.0, 1.0, 1.0, M.foam, { k: 0.8, g: G.deco });
    }
    B.hover = 0;
    return B;
  }

  // ============================================================
  // ARAUTO DO ECLIPSE (pequeno; v0.28): arauto magro que flutua, de manto negro em camadas com frisos de luz dourada e o
  // eclipse bordado no peito, gola alta em leque e máscara de osso meio apagada (a metade escura, como a lua cobrindo o
  // sol) de olhos acesos. Sobre a cabeça paira o eclipse: um sol negro com a coroa de luz inclinada e os raios, que se
  // vê de qualquer lado. Mangas largas com fios de sombra, um pequeno eclipse em cada mão e tentáculos de sombra
  // embaixo. Na preparação os braços e o eclipse sobem; no golpe as mãos vão para a frente e o eclipse inclina.
  // ============================================================
  function herald(mon, pose) {
    const B = builder(mon.size);
    const w = pose.walk || 0, atk = pose.ko > 0 ? 0 : pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const cy = 11.2 - Math.abs(w) * 0.4 + rear * 0.8, lean = lunge * 1.6 - rear * 0.8, z0 = lean * 0.6;
    // manto em camadas: a de baixo afina em tentáculos de sombra, a de cima com a barra de luz
    B.C(0, cy + 3.8, z0, w * 0.6, cy - 3.6, -0.4, 2.2, 3.9, M.cloth2, { k: 1.6, g: G.body });
    B.C(0, cy + 3.4, z0, w * 0.4, cy - 0.8, -0.2, 2.3, 4.3, M.dark, { k: 1.2, g: G.seg });
    B.T(w * 0.4, cy - 0.7, -0.2, 4.2, 0.35, M.glow, { k: 0, g: G.deco });
    for (let i = 0; i < 6; i++) {
      const an = (i / 6) * Math.PI * 2;
      B.limb([[Math.sin(an) * 3.2, cy - 3.2, Math.cos(an) * 2.6], [Math.sin(an) * 4.4 + w, cy - 6.4, Math.cos(an) * 3.2 - 0.6], [Math.sin(an + 0.6) * 4.0 + w * 1.4, cy - 9.4 - (i % 2) * 1.2, Math.cos(an + 0.6) * 3.0 - 1.0]], 0.9, 0.15, M.dark, { k: 0.6, g: G.body });
    }
    // frisos de luz descendo pela frente e o eclipse bordado no peito
    for (const sd of [1, -1]) B.C(sd * 0.9, cy + 3.0, z0 + 2.1, sd * 1.6 + w * 0.4, cy - 3.2, 3.3, 0.25, 0.25, M.glow, { k: 0, g: G.deco });
    B.E(0, cy + 2.4, z0 + 2.3, 0.9, 0.9, 0.3, M.dark, { k: 0, g: G.deco });
    B.T(0, cy + 2.4, z0 + 2.3, 1.1, 0.2, M.glow, { k: 0, g: G.deco, rot: [0, 90, 0] });
    // ombros e gola alta em leque
    B.E(0, cy + 3.6, z0, 3.4, 1.6, 2.4, M.cloth2, { k: 1.2, g: G.body });
    for (let i = 0; i < 5; i++) { const t = i / 4 - 0.5; B.C(t * 4.6, cy + 4.4, z0 - 1.2, t * 7.0, cy + 8.0, z0 - 2.2, 0.65, 0.15, M.cloth2, { k: 0.5, g: G.deco }); }
    // cabeça: capuz e máscara de osso com a metade escura (o eclipse na máscara), olhos acesos
    const hy = cy + 6.6, hz = lean;
    B.E(0, hy, hz, 2.2, 2.6, 2.2, M.cloth2, { k: 1.0, g: G.head });
    B.E(0, hy - 0.2, hz + 1.4, 1.6, 2.0, 1.0, M.bone, { k: 0.6, g: G.head, mat2: M.dark, pat: (x, y, z) => x < -0.05 * B.s });
    for (const sd of [1, -1]) B.eye(sd * 0.7, hy + 0.2, hz + 2.4, sd * 0.1, 0, 1, () => Models.kit.pat(['G', 'G'], { G: glowEye(HERALD.eye(mon)) }), 0.2);
    B.C(0, hy - 1.0, hz + 2.3, 0, hy - 2.0, hz + 2.2, 0.25, 0.2, M.dark, { k: 0, g: G.head });
    // o eclipse sobre a cabeça: sol negro, coroa de luz inclinada e raios (sobe na preparação, inclina no golpe)
    const ey = hy + 6.4 + rear * 1.6, ez = hz - 1.6 + lunge * 1.2, er = 3.2 + rear * 0.6;
    B.E(0, ey, ez, er, er, er, M.dark, { k: 0, g: G.seg + 1 });
    // a coroa fica de quina (45°) para aparecer como anel de frente, de lado e de costas
    const crot = [45, 70 - lunge * 30, 0], Rc = rot3(crot[0], crot[1], crot[2]);
    B.T(0, ey, ez, er + 0.9, 0.45, M.glow, { k: 0, g: G.deco, rot: crot });
    for (let i = 0; i < 10; i++) {
      const an = (i / 10) * Math.PI * 2, r0 = er + 0.6, r1 = er + 2.0 + (i % 2) * 1.2;
      const p0 = mulv(Rc, [Math.cos(an) * r0, 0, Math.sin(an) * r0]), p1 = mulv(Rc, [Math.cos(an) * r1, 0, Math.sin(an) * r1]);
      B.C(p0[0], ey + p0[1], ez + p0[2], p1[0], ey + p1[1], ez + p1[2], 0.4, 0.1, M.glow, { k: 0, g: G.deco });
    }
    // mangas largas com fios de sombra e um pequeno eclipse em cada mão
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.armL : G.armR;
      const hand = v3.mix(v3.mix([sd * 5.2, cy + 0.6, 2.2], [sd * 3.6, cy + 7.4, 1.6], rear), [sd * 1.8, cy + 2.4, 7.0 - (sd > 0 ? 1.6 : 0)], lunge);
      const sh = [sd * 3.0, cy + 3.4, z0], el = v3.add(v3.mix(sh, hand, 0.5), [sd * 1.2, -0.8, -0.4]);
      B.C(sh[0], sh[1], sh[2], el[0], el[1], el[2], 1.0, 1.3, M.cloth2, { k: 0.6, g });
      B.C(el[0], el[1], el[2], hand[0], hand[1], hand[2] - 0.6, 1.3, 1.7, M.cloth2, { k: 0.5, g });
      for (const d of [-0.6, 0.6]) B.C(el[0] + d, el[1] - 1.0, el[2] - 0.4, el[0] + d * 1.4, el[1] - 3.8, el[2] - 1.0, 0.35, 0.08, M.dark, { k: 0, g });
      B.E(hand[0], hand[1], hand[2] + 0.6, 1.1, 1.1, 1.1, M.dark, { k: 0.3, g });
      B.T(hand[0], hand[1], hand[2] + 0.6, 1.35, 0.25, M.glow, { k: 0, g, rot: [0, 70, 30] });
    }
    B.hover = 3.6;
    return B;
  }

  // ============================================================
  // TIGRE DA NEVASCA (enorme; v0.32): tigre-dentes-de-sabre colossal da Colina Nevada, de pelagem clara com listras
  // escuras e a COURAÇA DE GELO por cima: placas de cristal nos ombros, nas ancas e nas patas da frente, uma fileira de
  // espinhos de gelo na espinha, a coroa de gelo na testa e a cauda que termina num leque de cristais. Presas de sabre
  // longas, juba de geada nas bochechas, olhos acesos. Na preparação empina e ruge (a boca abre, a geada sai); no golpe
  // salta com as patas da frente esticadas e as presas à mostra.
  // ============================================================
  function snowTiger(mon, pose) {
    const B = builder(mon.size), s = B.s;
    const atk = pose.ko > 0 ? 0 : pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const by = 9.0 + rear * 1.1;   // v0.48: mais alto, as pernas fortes à mostra
    // o passo (v0.48): o andar de caçador em quatro tempos, o corpo balançando o peso de um ombro para o outro
    const st = gaitState(pose, TIGER_GAIT), mo = bodyMotion(st, [0, by, -2.4]);
    // listras de tigre: faixas finas e onduladas que descem pelo corpo (só em cima: a barriga é lisa)
    const stripes = (x, y, z) => {
      const u = z / s * 0.8 + Math.sin(y / s * 0.5 + Math.abs(x) / s * 0.3) * 1.2;
      return Math.abs(Math.sin(u)) < 0.3 && y / s > by - 2.2;
    };
    mo.body(B, () => {
      // tronco longo: ombros altos e largos, quadril musculoso
      B.E(0, by - 0.3, -3.6, 4.2, 3.8, 6.8, M.body, { g: G.body, mat2: M.mark, pat: stripes });
      B.E(0, by + 1.2 + rear * 0.7, 2.6 + lunge * 0.8, 4.9, 4.9, 4.6, M.body, { k: 2.4, g: G.body, mat2: M.mark, pat: stripes });
      B.E(0, by - 2.6, -0.6, 3.2, 1.4, 7.4, M.belly, { k: 1.4, g: G.body });                                      // barriga clara
      for (const sd of [1, -1]) B.E(sd * 2.6, by - 0.2, -7.2, 2.6, 3.4, 3.2, M.body, { k: 1.6, g: G.body, mat2: M.mark, pat: stripes });   // ancas
      for (const sd of [1, -1]) B.E(sd * 3.0, by + 0.6 + rear * 0.6, 3.0 + lunge * 0.8, 2.2, 3.0, 2.6, M.body, { k: 1.6, g: G.body, mat2: M.mark, pat: stripes });   // ombros
      // a couraça de gelo: cristais pontudos saindo dos ombros e das ancas, espinhos de gelo ao longo da espinha
      for (const sd of [1, -1]) {
        const sy = by + 3.0 + rear * 0.7, sz = 3.0 + lunge * 0.8;
        for (const [dx, dy, dz, r] of [[1.6, 3.2, -1.2, 0.95], [2.6, 1.8, -0.4, 0.8], [0.8, 3.6, -2.4, 0.75], [2.2, 0.4, 1.2, 0.7]]) crystal(B, sd * 3.4, sy, sz, sd * (3.4 + dx), sy + dy, sz + dz, r, M.crystal, G.body);
        for (const [dx, dy, dz, r] of [[1.4, 2.6, -1.6, 0.85], [2.2, 1.2, -0.6, 0.7]]) crystal(B, sd * 3.2, by + 1.8, -7.0, sd * (3.2 + dx), by + 1.8 + dy, -7.0 + dz, r, M.crystal, G.body);
      }
      for (let i = 0; i < 7; i++) {
        const z = 4.2 - i * 2.05, y = by + 3.8 - i * 0.24 + (i < 3 ? rear * 0.7 : 0), h = 2.9 - Math.abs(i - 2) * 0.32;
        crystal(B, 0, y - 0.7, z, 0, y + h, z - 1.5, 0.95, M.crystal, G.body);
        if (i % 2) for (const sd of [1, -1]) crystal(B, sd * 1.2, y - 0.9, z, sd * 2.2, y + h * 0.6, z - 1.1, 0.6, M.crystal, G.body);
      }
      // cauda longa erguida em curva, com o leque de cristais na ponta (balança atrasada no passo)
      const w = st.tail;
      const tail = spine(8, { z0: -9.6, z1: -21, y0: by - 0.2, y1: by + 2.6, r0: 1.5, r1: 0.95, amp: 2.2 + Math.abs(w) * 0.8, waves: 0.7, phase: w * 1.2, lift: 2.4 });
      drawSpine(B, tail, M.body, { k: 1.0, g: G.tail, mat2: M.mark, pat: stripes });
      const te = tail[tail.length - 1];
      for (const [dx, dy, dz] of [[0, 3.2, -1.6], [1.4, 2.2, -1.9], [-1.4, 2.2, -1.9], [0, 1.0, -2.8]]) crystal(B, te.x, te.y, te.z, te.x + dx, te.y + dy, te.z + dz, 0.75, M.crystal, G.tail);
      // cabeça grande: focinho claro, presas de sabre, juba de geada nas bochechas, coroa de gelo; fica mais parada que o
      // corpo e acena no passo
      const hy = by + 3.1 + rear * 3.2 - lunge * 1.2 + st.head - st.nod * 0.5, hz = 8.6 + lunge * 3.6 - rear * 1.3;
      const open = lunge * 1.5 + rear * 1.6;
      const hstr = (x, y, z) => Math.abs(Math.sin(Math.abs(x) / s * 1.7 + y / s * 0.4)) < 0.16 && y / s > hy + 0.6;
      B.C(0, by + 2.2, 5.2 + lunge, 0, hy - 0.6, hz - 1.8, 3.0, 2.7, M.body, { k: 1.4, g: G.head, mat2: M.mark, pat: stripes });
      B.E(0, hy, hz, 3.9, 3.3, 3.5, M.body, { k: 1.3, g: G.head, mat2: M.mark, pat: hstr });
      B.E(0, hy - 1.0, hz + 3.0, 2.7, 1.8, 2.5, M.belly, { k: 1.0, g: G.head });                                  // focinho
      B.E(0, hy - 0.05, hz + 5.2, 0.95, 0.65, 0.55, M.dark, { k: 0, g: G.head });                                // nariz
      B.E(0, hy - 2.5 - open, hz + 2.6, 2.1, 0.65, 2.4, M.belly, { k: 0.6, g: G.head });                         // mandíbula
      if (open > 0.3) B.E(0, hy - 1.8 - open * 0.5, hz + 3.6, 1.7, 0.4 + open * 0.3, 1.8, M.dark, { k: 0, g: G.head });
      for (const sd of [1, -1]) {
        B.C(sd * 1.1, hy - 1.4, hz + 4.2, sd * 1.15, hy - 5.0 - open * 0.25, hz + 4.6, 0.52, 0.12, M.claw, { k: 0, g: G.head });   // sabres
        for (let i = 0; i < 4; i++) spike(B, sd * 2.6, hy - 0.8 + i * 0.7, hz - 0.4 - i * 0.5, sd * 4.6, hy - 1.6 + i * 1.0, hz - 2.0 - i * 0.6, 1.0, M.foam, { g: G.head });   // geada
        B.C(sd * 2.1, hy + 2.0, hz - 0.8, sd * 2.8, hy + 3.8, hz - 1.5, 0.95, 0.3, M.body, { k: 0.6, g: G.ear });
        B.E(sd * 2.7, hy + 3.5, hz - 1.4, 0.45, 0.55, 0.3, M.dark, { k: 0, g: G.ear });
        crystal(B, sd * 1.3, hy + 2.5, hz - 0.2, sd * 2.2, hy + 4.6, hz - 1.6, 0.6, M.crystal, G.ear);
      }
      crystal(B, 0, hy + 2.6, hz - 0.3, 0, hy + 6.0, hz - 2.2, 0.9, M.crystal, G.ear);                           // coroa de gelo
      if (rear > 0.3) {                                                                                           // o rugido: nuvenzinhas de geada saindo da boca
        for (let i = 0; i < 3; i++) B.E(Math.sin(i * 2.1) * 1.2, hy - 1.2 + i * 1.1, hz + 6.6 + i * 2.6, 0.7 + i * 0.3, 0.6 + i * 0.25, 0.7 + i * 0.3, M.foam, { k: 0, g: G.deco + 1 + i });
      }
      B.headEyes(0, hy + 0.5, hz + 0.6, 3.9, 3.3, 3.5, 32, 0.5, eyePattern('glow', 1.1, glowEye(TIGER.eye(mon))));
    });
    // as quatro patas (v0.48): ombro e anca andando com o corpo, a pata parada no chão no apoio e, no balanço, o punho
    // fechando (dianteira) e o jarrete dobrando (traseira); as da frente com a braçadeira de gelo; garras largas. No bote,
    // as patas da frente vão esticadas para a frente
    bossLegs(B, st, mo, [[3.1, 3.6 - rear, G.fl, true], [-3.1, 3.6 - rear, G.fr, true], [3.3, -7.6, G.hl, false], [-3.3, -7.6, G.hr, false]], {
      hipY: (front) => by - (front ? 0.6 : 1.2), extra: (front) => (front ? [0, lunge * 1.6, lunge * 2.2] : null),
      draw: (c, front, g) => {
        drawLeg(B, c, front ? [2.4, 1.8, 1.45, 1.3] : [2.6, 1.65, 1.3, 1.2], M.body, g, { k: 1.0, skin: { mat2: M.mark, pat: stripes } });
        if (front) B.C(lerp(c.knee[0], c.ank[0], 0.25), lerp(c.knee[1], c.ank[1], 0.25), lerp(c.knee[2], c.ank[2], 0.25), c.ank[0], c.ank[1], c.ank[2], 1.9, 1.6, M.crystal, { k: 0.3, g });   // braçadeira de gelo
        B.at(c.foot, 0, c.tilt, 0, 1, () => {
          B.E(0, 0, 0.3, 1.8, 1.0, 2.1, M.body, { k: 0.5, g });
          for (const d of [-0.7, 0, 0.7]) B.C(d, -0.3, 1.6, d * 1.2, -0.8, 2.8, 0.38, 0.1, M.claw, { k: 0, g });
        });
      },
    });
    B.hover = 0;
    return B;
  }

  // ============================================================
  // QUIMERA ÔMEGA (enorme; v0.32): a criação do Doutor Mortimer, um pouco de cada Soberano costurado num corpo só.
  // Tronco de carne cinza remendado (pontos de atadura), cabeça de lobo do Rei do Bosque com os chifres de obsidiana do
  // Senhor das Brasas e um olho de máquina, coleira Ferrolho quebrada no pescoço; a pata da frente esquerda é o punho de
  // pedra do Colosso e a direita, de felino; patas de trás de réptil; uma asa de penas da Fúria dos Céus e outra só de
  // ossos e membrana rasgada, dobradas no lombo; a cauda é a serpente da Dama das Águas, com cabeça própria. Nas costas,
  // dois tanques de vidro com a gosma do laboratório ligados ao corpo por tubos, e eletrodos soltando faíscas. A gosma
  // escorre da boca. Na preparação se encolhe e os tanques acendem; no golpe dá o bote com a boca aberta.
  // ============================================================
  function chimera(mon, pose) {
    const B = builder(mon.size), s = B.s;
    const atk = pose.ko > 0 ? 0 : pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const by = 8.4 + rear * 0.5;   // v0.48: mais alto, as patas trocadas à mostra
    // o passo (v0.48): o andar torto de quem tem cada pata de um bicho (o punho de pedra pesa, a pata de felino é leve)
    const st = gaitState(pose, CHIMERA_GAIT), mo = bodyMotion(st, [0, by, -1.6]), w = st.tail;
    // pontos de costura (atadura) atravessando a carne
    const seams = (x, y, z) => Math.abs(Math.sin(x / s * 0.9 + z / s * 0.42 + Math.sin(y / s * 0.5))) < 0.06;
    mo.body(B, () => {
    // tronco corcunda, de carne cinza remendada; o peito afunda na preparação (encolhe para dar o bote)
    B.E(0, by + 0.4, -3.0, 4.6, 4.2, 6.2, M.body, { g: G.body, mat2: M.bandage, pat: seams });
    B.E(0, by + 1.4 - rear * 0.8, 2.8 + lunge, 4.4, 4.4, 4.2, M.body, { k: 2.2, g: G.body, mat2: M.bandage, pat: seams });
    B.E(1.6, by - 1.6, -1.0, 2.6, 1.6, 4.4, M.flesh, { k: 1.2, g: G.body });                                     // remendo de carne viva
    B.E(-2.2, by + 1.2, -5.6, 2.2, 2.0, 2.4, M.belly, { k: 1.0, g: G.body });                                   // remendo claro
    // coleira Ferrolho quebrada, com o cadeado aberto pendurado
    B.T(0, by + 2.4 - rear * 0.8, 4.6 + lunge, 3.2, 0.55, M.steel, { k: 0.3, g: G.deco, rot: [0, 72, 0] });
    B.X(1.8, by + 0.4 - rear * 0.8, 7.0 + lunge, 0.7, 0.8, 0.35, 0.2, M.rust, { k: 0, g: G.deco });
    // os tanques de vidro nas costas, com a gosma e as tampas de metal; tubos até o corpo
    const glowK = rear > 0.3 ? 1.25 : 1;
    for (const [tx, tz, th] of [[-1.7, -1.6, 5.6], [1.9, -4.8, 4.6]]) {
      const ty = by + 3.6;
      const lv = ty + th * Math.min(0.92, 0.66 * glowK);                                                         // nível da gosma
      B.C(tx, ty, tz, tx, lv, tz, 1.6, 1.6, M.goo, { k: 0.1, g: G.deco });
      B.C(tx, lv, tz, tx, ty + th, tz, 1.6, 1.6, M.glass, { k: 0.1, g: G.deco + 1 });
      for (let i = 0; i < 2; i++) B.E(tx + (i ? 0.6 : -0.5), ty + th * (0.3 + i * 0.22), tz + 1.3, 0.35, 0.35, 0.25, M.white, { k: 0, g: G.deco });   // bolhas
      B.T(tx, ty + th, tz, 1.55, 0.45, M.steel, { k: 0, g: G.deco, rot: [0, 90, 0] });
      B.T(tx, ty + 0.2, tz, 1.6, 0.45, M.steel, { k: 0, g: G.deco, rot: [0, 90, 0] });
      B.limb([[tx, ty + th, tz], [tx * 1.8, ty + th + 1.2, tz - 1.4], [tx * 2.2, by + 1.4, tz - 2.6]], 0.42, 0.42, M.rust, { k: 0.2, g: G.deco });
    }
    // eletrodos soltando faíscas
    for (const [ex, ez] of [[2.6, 1.4], [-2.4, -6.6]]) {
      B.C(ex, by + 2.6, ez, ex * 1.25, by + 6.0, ez - 0.4, 0.35, 0.3, M.steel, { k: 0, g: G.deco });
      spark(B, ex * 1.28, by + 6.4, ez - 0.4, 1.0 + rear * 0.4, G.deco);
    }
    // as asas que não combinam, dobradas no lombo: penas (Fúria dos Céus) de um lado, ossos e membrana rasgada do outro
    const folded = { up: 30 + rear * 18, fold: 0.5 - rear * 0.3, sweep: -16, lag: 4, aoa: 8 };
    featherWing(B, 1, [3.0, by + 3.4, -0.6], folded, { g: G.wingL, L: [2.8, 3.6, 2.6], r: 0.9, mat: M.body2, feather: M.mark, feather2: M.belly, n2: 4, n1: 4, p1: 4.2, p2: 3.4, w: 1.0 });
    membraneWing(B, -1, [-3.0, by + 3.4, -0.6], folded, { g: G.wingR, L: [3.0, 3.6], fingers: [5.2, 4.6, 3.6], spread: 70, r: 0.7, mr: 0.6, sag: 0.45, mat: M.bone, skin: M.flesh });
    // cauda: a serpente da Dama das Águas, com cabeça própria olhando para trás
    const tail = spine(9, { z0: -9.2, z1: -22, y0: by + 0.4, y1: by + 4.6, r0: 1.6, r1: 0.9, amp: 3.0 + Math.abs(w) * 1.2, waves: 1.1, phase: 0.6 + w * 1.4, lift: 3.0 });
    drawSpine(B, tail, M.mark, { k: 1.0, g: G.tail });
    const tt = tail[tail.length - 1];
    B.E(tt.x, tt.y + 0.4, tt.z - 1.0, 1.3, 1.0, 1.8, M.mark, { k: 0.8, g: G.tail });
    B.E(tt.x, tt.y - 0.2, tt.z - 2.2, 0.9, 0.5, 1.0, M.belly, { k: 0.4, g: G.tail });
    for (const sd of [1, -1]) B.eye(tt.x + sd * 0.9, tt.y + 0.8, tt.z - 1.6, sd, 0.2, -0.6, () => Models.kit.pat(['G'], { G: glowEye(CHIMERA.eye(mon)) }), 0.1);
    // cabeça: lobo remendado, chifres de obsidiana, olho de máquina, gosma escorrendo da boca
    const hy = by + 3.0 + rear * 1.4 - lunge * 1.4 + st.head - st.nod * 0.5, hz = 8.0 + lunge * 3.6 - rear * 1.6;
    const open = lunge * 1.8 + rear * 0.6;
    B.C(0, by + 2.2 - rear * 0.8, 5.0 + lunge, 0, hy - 0.4, hz - 1.6, 2.6, 2.3, M.body, { k: 1.4, g: G.head, mat2: M.bandage, pat: seams });
    B.E(0, hy, hz, 3.0, 2.7, 3.0, M.body, { k: 1.3, g: G.head, mat2: M.bandage, pat: seams });
    B.E(0, hy - 0.8, hz + 3.1, 1.8, 1.3, 2.7, M.body2, { k: 1.0, g: G.head });
    B.E(0, hy - 0.2, hz + 5.6, 0.75, 0.55, 0.55, M.dark, { k: 0, g: G.head });
    B.E(0, hy - 2.1 - open, hz + 2.8, 1.5, 0.55, 2.4, M.flesh, { k: 0.6, g: G.head });
    B.X(-1.9, hy + 0.5, hz + 1.2, 1.0, 1.3, 1.4, 0.3, M.steel, { k: 0, g: G.head });                             // placa de metal
    B.E(-2.3, hy + 0.5, hz + 2.2, 0.55, 0.55, 0.4, M.goo, { k: 0, g: G.head });                                  // olho de máquina
    for (const sd of [1, -1]) {
      for (const dz of [4.0, 5.0]) B.C(sd * 0.8, hy - 1.4, hz + dz, sd * 0.85, hy - 2.6 - open * 0.6, hz + dz + 0.2, 0.3, 0.1, M.claw, { k: 0, g: G.head });
      B.limb([[sd * 1.6, hy + 2.0, hz - 1.0], [sd * 3.0, hy + 3.4, hz - 2.6], [sd * 3.4, hy + 5.6, hz - 4.4], [sd * 2.6, hy + 6.6, hz - 5.2]], 0.9, 0.2, M.horn, { k: 0.3, g: G.ear });
    }
    B.C(0.6, hy - 2.4 - open, hz + 4.4, 0.7, hy - 4.6 - open, hz + 4.6, 0.45, 0.28, M.goo, { k: 0.2, g: G.head });  // gosma escorrendo
    B.eye(1.2, hy + 0.6, hz + 2.6, 0.5, 0.2, 1, eyePattern('angry', 1.0), 0.2, false, 1);
    });
    // patas trocadas (v0.48, com cotovelo, punho e jarrete): o punho de pedra do Colosso na frente esquerda, a pata de
    // felino na frente direita e patas de réptil atrás, cada uma com o seu peso; no bote as da frente avançam
    bossLegs(B, st, mo, [[3.4, 3.6 - rear, G.fl, true], [-3.1, 3.6 - rear, G.fr, true], [3.4, -7.0, G.hl, false], [-3.4, -7.0, G.hr, false]], {
      hipY: (front) => by - (front ? 0.2 : 1.0), extra: (front) => (front ? [0, lunge * 1.2, lunge * 1.8] : null),
      chain: (front, sd) => (!front ? { hock: 34 } : sd > 0 ? { fold: 50 } : null),
      draw: (c, front, g, sd) => {
        if (front && sd > 0) {                                   // o punho de pedra: o braço de rocha e o punho fechado
          drawLeg(B, c, [2.4, 2.1, 2.0, 1.9], M.stone, g, { k: 0.6 });
          rockPlate(B, c.knee[0] * 1.08, c.knee[1], c.knee[2] - 0.2, 1.4, 1.2, 1.6, [25, 0, 30], M.rock);
          B.at(c.foot, 0, c.tilt * 0.5, 0, 1, () => rockPlate(B, 0, 0.6, 0.4, 2.0, 1.6, 2.0, [10, 20, 0], M.stone));
        } else if (front) {                                      // a pata de felino, mais fina e ágil
          drawLeg(B, c, [1.7, 1.25, 1.05, 0.95], M.body2, g, { k: 0.9 });
          B.at(c.foot, 0, c.tilt, 0, 1, () => {
            B.E(0, 0, 0.3, 1.35, 0.85, 1.6, M.body2, { k: 0.4, g });
            for (const d of [-0.55, 0, 0.55]) B.C(d, -0.2, 1.3, d * 1.2, -0.7, 2.4, 0.34, 0.1, M.claw, { k: 0, g });
          });
        } else {                                                 // as de réptil: coxa grossa, escamas escuras e garras de chifre
          B.E(c.hip[0], c.hip[1] + 1.0, c.hip[2], 2.0, 2.6, 2.6, M.body, { k: 1.4, g });
          drawLeg(B, c, [1.8, 1.3, 1.1, 1.0], M.body, g, { k: 1.0, mat3: M.dark });
          B.at(c.foot, 0, c.tilt, 0, 1, () => {
            B.E(0, 0, 0.4, 1.6, 0.8, 1.8, M.dark, { k: 0.4, g });
            for (const d of [-0.6, 0, 0.6]) B.C(d, -0.2, 1.5, d * 1.3, -0.6, 2.7, 0.4, 0.1, M.horn, { k: 0, g });
          });
        }
      },
    });
    B.hover = 0;
    return B;
  }

  // ============================================================
  // TARTARUGA-MUNDO (enorme; v0.32): tartaruga colossal que carrega o coração do mundo no casco. O casco é uma cordilheira
  // de basalto com placas, picos de pedra, cristais e, no meio, um vulcão com a cratera acesa e rios de lava descendo;
  // a fumaça sai da cratera. Cabeça velha e sábia de bico de pedra, sobrancelha pesada e barba de pedras; patas-pilar
  // com placas de rocha e unhas grossas; cauda curta com espinhos. Na preparação o vulcão entra em erupção (a lava sobe)
  // e ela ergue a cabeça; no golpe estica o pescoço e morde.
  // ============================================================
  function worldTurtle(mon, pose) {
    const B = builder(mon.size), s = B.s;
    const atk = pose.ko > 0 ? 0 : pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const by = 6.6 + rear * 0.6;   // v0.48: as patas-pilar à mostra
    // o passo (v0.48): lento como um elefante, em quatro tempos, as patas-pilar quase retas, o casco balançando devagar
    const st = gaitState(pose, TURTLE_GAIT), mo = bodyMotion(st, [0, by, 0]), w = st.tail;
    // placas do casco: linhas que se cruzam (o desenho dos escudos)
    const plates = (x, y, z) => { const a = Math.sin(x / s * 0.62 + z / s * 0.36), b = Math.sin(x / s * 0.62 - z / s * 0.36); return Math.abs(a) < 0.08 || Math.abs(b) < 0.08 || Math.abs(Math.sin(y / s * 0.9)) < 0.06; };
    mo.body(B, () => {
    // corpo por baixo do casco e o plastrão
    B.E(0, by - 1.0, 0, 7.4, 2.6, 10.4, M.body, { k: 1.8, g: G.body });
    B.E(0, by - 2.4, 0.6, 6.4, 1.2, 9.0, M.belly, { k: 1.0, g: G.body, mat2: M.shellLine, pat: plates });
    // o casco: domo largo com as placas, a borda de escudos
    B.E(0, by + 1.6, -0.6, 9.2, 5.2, 12.0, M.shell, { k: 2.0, g: G.body, mat2: M.shellLine, pat: plates });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, x = Math.sin(a) * 9.0, z = Math.cos(a) * 11.6 - 0.6;
      rockPlate(B, x, by - 0.2, z, 1.9, 0.9, 1.9, [a * 57, 12, 0], M.shell);
    }
    // a cordilheira nas costas: picos de pedra e de basalto, cristais e musgo
    for (const [x, z, h, r] of [[-5.2, 3.8, 5.4, 2.4], [4.8, 2.6, 4.6, 2.2], [-4.6, -5.2, 4.8, 2.3], [5.0, -5.8, 5.6, 2.5], [0.6, -9.0, 3.8, 2.0], [-1.6, 7.6, 3.4, 1.8]]) {
      B.C(x, by + 4.2, z, x * 1.05, by + 4.2 + h, z * 1.02, r, 0.3, M.rock, { k: 0.7, g: G.deco });
      B.C(x + 0.6, by + 4.0, z - 0.8, x * 1.1 + 0.6, by + 3.6 + h * 0.62, z - 1.0, r * 0.7, 0.25, M.stone, { k: 0.5, g: G.deco });
    }
    crystalCluster(B, 6.2, by + 3.6, -1.8, 0.8, 3, { h: 3.4, az: 1, g: G.deco });
    crystalCluster(B, -6.4, by + 3.4, -0.8, 0.7, 3, { h: 3.0, az: 1, g: G.deco });
    for (const [x, z] of [[-3.2, 6.0], [3.6, 5.6], [-6.8, -2.4], [2.8, -8.0]]) moss(B, x, by + 5.2, z, 1.5, G.deco);
    // o vulcão no meio: cone de basalto, cratera acesa e os rios de lava; na preparação, a erupção
    const vy = by + 5.0, vh = 6.6, erupt = rear;
    B.C(0, vy, -0.8, 0, vy + vh, -0.8, 4.4, 1.9, M.rock, { k: 1.0, g: G.deco });
    B.E(0, vy + vh + 0.1, -0.8, 1.7, 0.5, 1.7, M.flameCore, { k: 0, g: G.deco });
    for (const [dx, dz] of [[1.0, 0.9], [-1.1, 0.6], [0.4, -1.2]]) {
      B.C(dx * 1.4, vy + vh - 0.2, -0.8 + dz * 1.4, dx * 3.8, vy + 0.6, -0.8 + dz * 3.8, 0.45, 0.6, M.flame, { k: 0, g: G.deco });
    }
    flameFan(B, 0, vy + vh + 0.2, -0.8, 0.9 + erupt * 0.6, 3, { h: 2.6 + erupt * 3.4, back: 0.2, g: G.deco });
    // a fumaça: três novelos claros e separados subindo inclinados para trás (cada um com o seu contorno)
    for (let i = 0; i < 3; i++) {
      const r = 1.2 + i * 0.6, y = vy + vh + 3.0 + i * 3.4 + erupt * 2.0, z = -1.6 - i * 2.4;
      B.E(0.6 + i * 1.1, y, z, r, r * 0.8, r, M.cloud, { k: 0.3, g: G.seg + 4 + i });
      B.E(0.6 + i * 1.1 + r * 0.7, y - r * 0.3, z - r * 0.3, r * 0.6, r * 0.5, r * 0.6, M.cloud, { k: 0.3, g: G.seg + 4 + i });
    }
    // cauda curta com espinhos
    B.C(0, by - 0.6, -11.4, w * 0.8, by - 1.6, -15.0, 1.8, 0.6, M.body, { k: 0.8, g: G.tail });
    for (let i = 0; i < 3; i++) spike(B, w * 0.25 * i, by - 0.4 - i * 0.3, -12.2 - i * 1.1, w * 0.25 * i, by + 0.8 - i * 0.3, -12.8 - i * 1.1, 0.5, M.horn, { g: G.tail });
    // cabeça: bico de pedra, sobrancelha pesada, barba de pedras
    const hy = by + 2.6 + rear * 2.8 - lunge * 0.8 + st.head - st.nod * 0.6, hz = 15.0 + lunge * 4.4 - rear * 0.8;
    const open = lunge * 1.6 + rear * 0.5;
    B.C(0, by - 0.4, 10.0, 0, hy - 0.4, hz - 2.4, 3.2, 3.0, M.body, { k: 1.2, g: G.head });
    B.E(0, hy, hz, 3.9, 3.4, 4.2, M.body, { k: 1.2, g: G.head });
    B.E(0, hy + 1.8, hz + 1.0, 4.0, 1.1, 2.6, M.body2, { k: 0.6, g: G.head });                                    // sobrancelha
    B.C(0, hy - 0.2, hz + 3.2, 0, hy - 1.8, hz + 5.8, 2.0, 0.35, M.horn, { k: 0.3, g: G.head });                 // bico
    B.E(0, hy - 2.1 - open, hz + 2.8, 2.4, 0.75, 2.4, M.horn, { k: 0.4, g: G.head });                            // queixo
    if (open > 0.3) B.E(0, hy - 1.3 - open * 0.5, hz + 3.4, 1.8, 0.35 + open * 0.3, 1.7, M.flameCore, { k: 0, g: G.head });
    for (let i = 0; i < 5; i++) rockPlate(B, (i - 2) * 0.95, hy - 3.2 - open - (i % 2) * 0.7, hz + 1.6, 0.7, 1.0, 0.7, [0, 0, (i - 2) * 16], M.stone);   // barba de pedras
    B.headEyes(0, hy + 0.6, hz + 0.8, 3.9, 3.4, 4.2, 46, 0.4, eyePattern('glow', 1.1, glowEye(TURTLE.eye(mon))));
    });
    // patas-pilar (v0.48): quase retas, como as de um elefante, com placas de rocha e unhas grossas; levantam pouco
    bossLegs(B, st, mo, [[6.6, 6.2, G.fl, true], [-6.6, 6.2, G.fr, true], [6.8, -6.6, G.hl, false], [-6.8, -6.6, G.hr, false]], {
      hipY: () => by - 0.8, hipDrop: 0.6, splay: 1.08, pawZ: 0.5,
      chain: (front) => ({ carpus: 2, hock: 10, fold: front ? 46 : 22 }),
      draw: (c, front, g) => {
        drawLeg(B, c, [2.8, 2.5, 2.35, 2.3], M.body, g, { k: 1.0 });
        rockPlate(B, lerp(c.knee[0], c.ank[0], 0.5) * 1.06, lerp(c.knee[1], c.ank[1], 0.5), lerp(c.knee[2], c.ank[2], 0.5) + 0.4, 1.5, 1.2, 1.4, [0, 20, 15], M.rock);
        if (front) rockPlate(B, c.knee[0] * 1.06, c.knee[1] + 0.6, c.knee[2] + 0.8, 1.6, 1.0, 1.3, [10, 0, 25], M.shell);
        B.at(c.foot, 0, c.tilt, 0, 1, () => {
          B.E(0, -0.1, 0, 2.5, 1.0, 2.5, M.body2, { k: 0.5, g });
          for (const d of [-0.9, 0, 0.9]) B.E(d, -0.3, 2.0, 0.55, 0.5, 0.6, M.horn, { k: 0, g });
        });
      },
    });
    B.hover = 0;
    return B;
  }

  // ============================================================
  // BALEIA CELESTE (enorme; v0.32): baleia imensa que nada no céu do Paraíso. Corpo longo azul-noite salpicado de estrelas,
  // barriga clara com os sulcos, nadadeiras peitorais compridas como asas (balançam ao nadar), a cauda que sobe e desce
  // numa onda, a auréola de ouro sobre a cabeça com os raios de luz e as fitas de luz que saem das nadadeiras. Do alto
  // da cabeça sai o borrifo de nuvem. Flutua sempre. Na preparação arqueia o corpo e canta (a boca abre e a auréola
  // sobe); no golpe avança a cabeça.
  // ============================================================
  function skyWhale(mon, pose) {
    const B = builder(mon.size), s = B.s;
    // nocaute: o modelo inteiro tomba de focinho para a frente (Models.build); a baleia, comprida, deita de lado
    if (pose.ko > 0) B.push([0, 0, 0], 0, -30 * Math.min(1, pose.ko), 0);
    const w = pose.walk || 0, atk = pose.ko > 0 ? 0 : pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const cy = 10.0 + rear * 0.8;
    // estrelas espalhadas na pele (pontos claros, sempre os mesmos)
    const stars = (x, y, z) => {
      const v = Math.sin(Math.floor(x / s * 1.3) * 12.9898 + Math.floor(y / s * 1.3) * 78.233 + Math.floor(z / s * 1.3) * 37.719) * 43758.5453;
      return v - Math.floor(v) > 0.93 && y / s > cy - 2.0;
    };
    // o corpo: uma onda corre da cabeça à cauda ao nadar; arqueia na preparação
    const body = spine(10, { z0: 12 + lunge * 2.4, z1: -18, y0: cy + rear * 1.0, y1: cy + 1.8 - rear * 1.6, r0: 5.6, r1: 1.4, amp: 0.4, waves: 0.6, taper: 1.35,
      vamp: 2.2 + Math.abs(w) * 1.6, vwaves: 0.9, vphase: w * 1.8 + 0.4 });
    drawSpine(B, body, M.body, { k: 1.6, g: G.body, mat2: M.mark, pat: stars });
    // barriga clara com os sulcos, por baixo da metade da frente
    const bell = (x, y, z) => Math.abs(Math.sin(x / s * 1.6)) < 0.18;
    for (let i = 0; i < 5; i++) { const p = body[i]; B.E(p.x, p.y - p.r * 0.48, p.z, p.r * 0.72, p.r * 0.5, 2.6, M.belly, { k: 1.0, g: G.body, mat2: M.body2, pat: bell }); }
    // cabeça: a frente redonda, a linha longa da boca, o borrifo de nuvem; a boca abre ao cantar
    const h = body[0], open = rear * 1.2 + lunge * 0.6;
    B.E(h.x, h.y + 0.2, h.z + 2.6, 5.0, 4.6, 4.0, M.body, { k: 1.6, g: G.head, mat2: M.mark, pat: stars });
    B.E(h.x, h.y - 2.6 - open * 0.5, h.z + 2.4, 3.8, 1.0, 3.6, M.belly, { k: 0.6, g: G.head, mat2: M.body2, pat: bell });
    for (const sd of [1, -1]) B.C(h.x + sd * 4.4, h.y - 1.4, h.z + 0.6, h.x + sd * 2.4, h.y - 1.8 - open * 0.4, h.z + 5.8, 0.3, 0.3, M.dark, { k: 0, g: G.head });   // a linha da boca
    if (open > 0.3) B.E(h.x, h.y - 1.9 - open * 0.3, h.z + 5.4, 2.0, 0.4 + open * 0.4, 1.0, M.dark, { k: 0, g: G.head });
    bubbles(B, h.x, h.y + 4.8, h.z + 1.0, 3, 0.8, { g: G.deco });
    for (let i = 0; i < 3; i++) B.E(h.x + (i - 1) * 1.2, h.y + 6.8 + Math.abs(i - 1) * -0.6, h.z + 0.6, 1.1, 0.9, 1.1, M.cloud, { k: 0.4, g: G.deco });
    B.headEyes(h.x, h.y - 0.4, h.z + 2.2, 5.0, 4.6, 4.0, 62, -0.6, eyePattern('glow', 0.9, glowEye(WHALE.eye(mon))));
    // a auréola de ouro sobre a cabeça, com os raios (sobe ao cantar)
    const ay = h.y + 8.6 + rear * 1.6, az = h.z - 0.6;
    B.T(h.x, ay, az, 3.4, 0.45, M.holy, { k: 0, g: G.deco, rot: [0, 18, 0] });
    for (let i = 0; i < 8; i++) {
      const an = (i / 8) * Math.PI * 2, r0 = 3.9, r1 = 5.0 + (i % 2) * 1.1;
      B.C(h.x + Math.cos(an) * r0, ay + Math.sin(an) * r0 * 0.25, az + Math.sin(an) * r0, h.x + Math.cos(an) * r1, ay + Math.sin(an) * r1 * 0.25, az + Math.sin(an) * r1, 0.28, 0.08, M.holy, { k: 0, g: G.deco });
    }
    // nadadeiras peitorais compridas (balançam ao nadar) com as fitas de luz na ponta
    const p = body[2], sway = w * 10 + rear * 14;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.wingL : G.wingR;
      const a0 = (-10 + sway * 0.8) * DEG;
      const root = [p.x + sd * p.r * 0.85, p.y - p.r * 0.35, p.z + 0.6];
      const dir = [sd * Math.cos(a0), Math.sin(a0), -0.62];
      const tip = v3.add(root, v3.mul(v3.norm(dir), 9.6));
      const u = v3.norm(v3.sub(tip, root)), back = [0, 0, -1], nn = v3.norm(v3.cross(u, back));
      const c = v3.mix(root, tip, 0.5);
      B.E(c[0], c[1], c[2] - 1.0, 5.6, 0.7, 2.4, M.body2, { k: 0.6, g, axes: [u, nn, v3.norm(v3.cross(nn, u))] });
      B.E(c[0], c[1] - 0.3, c[2] - 1.0, 5.2, 0.5, 2.0, M.belly, { k: 0.3, g, axes: [u, nn, v3.norm(v3.cross(nn, u))] });
      B.C(tip[0], tip[1], tip[2] - 1.0, tip[0] + sd * 1.4, tip[1] - 2.4, tip[2] - 4.4, 0.4, 0.1, M.holy, { k: 0, g });
      B.C(tip[0], tip[1], tip[2] - 1.4, tip[0] + sd * 0.4, tip[1] - 1.0, tip[2] - 5.6, 0.32, 0.08, M.holy, { k: 0, g });
    }
    // dorsal pequena e a cauda: as duas abas (a onda sobe e desce até elas)
    const d = body[5];
    B.C(d.x, d.y + d.r * 0.8, d.z + 0.6, d.x, d.y + d.r + 1.6, d.z - 1.4, 0.9, 0.2, M.body, { k: 0.4, g: G.body });
    const t = body[body.length - 1], tw = body[body.length - 2];
    const pitch = Math.atan2(t.y - tw.y, tw.z - t.z);
    for (const sd of [1, -1]) {
      const tip = [t.x + sd * 6.0, t.y + Math.sin(pitch) * 3.0 + 0.6, t.z - 3.4];
      B.C(t.x, t.y, t.z, tip[0], tip[1], tip[2], 1.4, 0.5, M.body, { k: 0.5, g: G.tail });
      B.E(t.x + sd * 3.4, t.y + Math.sin(pitch) * 1.8 + 0.3, t.z - 2.6, 3.2, 0.5, 1.6, M.body, { k: 0.5, g: G.tail, axes: [[sd * 0.9, 0, -0.44], [0, 1, 0], [-0.44 * sd, 0, -0.9]] });
    }
    if (pose.ko > 0) B.pop();
    B.hover = 4.6;
    return B;
  }

  // ============================================================
  // A VERDADE (enorme; v0.32): um olho imenso que flutua no fundo do Vazio. A esclera de nácar com veias violeta, a íris
  // de ouro e luz em anéis e a pupila de vazio com uma estrela no meio; atrás, fios de vazio que se desfazem (o que
  // aparece quando ele vira de lado ou de costas: só o olho vira). Os ANÉIS não fazem parte do modelo: ficam longe do
  // olho, sem encostar nele, e são desenhados a cada quadro por truthRings (abaixo), girando pelo tempo, cada um no seu
  // eixo, no seu sentido e na sua velocidade, iguais de qualquer lado (não mudam quando o olho vira). Na preparação a
  // pupila fecha numa fenda e a íris acende; no golpe o olho avança e a pupila abre; ao piscar, a pupila vira fenda.
  // ============================================================
  const TRUTH_EYE = { y: 16.4, r: 6.4 };
  function truthEye(mon, pose) {
    const B = builder(mon.size), s = B.s;
    const w = pose.walk || 0, atk = pose.ko > 0 ? 0 : pose.atk || 0;
    const rear = Math.max(0, -atk), lunge = Math.max(0, atk);
    const cy = TRUTH_EYE.y + w * 0.3, cz = lunge * 1.4 - rear * 0.6, R = TRUTH_EYE.r;
    // veias violeta finas na esclera (só fora da íris)
    const veins = (x, y, z) => {
      const a = Math.sin(x / s * 1.9 + Math.sin(y / s * 1.3) * 1.6) + Math.sin(y / s * 1.7 - z / s * 0.9);
      return Math.abs(a) < 0.09 && z / s < cz + R * 0.55;
    };
    B.E(0, cy, cz, R, R, R, M.pearl, { k: 0, g: G.body, mat2: M.mark, pat: veins });
    // a íris em anéis de ouro e luz e a pupila de vazio (fenda na preparação e ao piscar)
    const iz = cz + R * 0.86;
    B.E(0, cy, iz, 3.5, 3.5, 1.3, M.holy, { k: 0, g: G.deco });
    B.E(0, cy, iz + 0.45, 2.7, 2.7, 1.0, M.spark, { k: 0, g: G.deco });
    B.E(0, cy, iz + 0.8, 2.0, 2.0, 0.8, M.holy, { k: 0, g: G.deco });
    const slit = rear > 0.3 || pose.blink;
    const pr = slit ? 0.45 : 1.25 + lunge * 0.55;
    B.E(0, cy, iz + 1.15, pr, slit ? 2.2 : pr, 0.6, M.void, { k: 0, g: G.deco });
    if (!slit) B.E(0, cy, iz + 1.55, 0.32, 0.32, 0.2, M.white, { k: 0, g: G.deco });                           // a estrela no meio
    B.E(-1.2, cy + 1.3, iz + 1.0, 0.5, 0.4, 0.25, M.white, { k: 0, g: G.deco });                                 // brilho
    // fios de vazio atrás do olho, curvando e se desfazendo
    for (let i = 0; i < 6; i++) {
      const an = (i / 6) * Math.PI * 2 + 0.3, sw = w * 0.6 + rear * 0.8;
      const p0 = [Math.cos(an) * R * 0.55, cy + Math.sin(an) * R * 0.55, cz - R * 0.78];
      const p1 = [Math.cos(an + 0.4) * R * 0.75 + sw, cy + Math.sin(an + 0.4) * R * 0.75, cz - R - 2.2];
      const p2 = [Math.cos(an + 0.9) * R * 0.6 + sw * 1.6, cy + Math.sin(an + 0.9) * R * 0.6 - 1.0, cz - R - 4.6 - (i % 2) * 1.2];
      B.limb([p0, p1, p2], 0.9, 0.15, M.void, { k: 0.4, g: G.tail });
    }
    B.hover = TRUTH_EYE.y - R;
    return B;
  }
  // Os anéis de A Verdade: cada um é um círculo em volta do olho (raio em raios do olho, sempre maior que o olho: nunca
  // encostam nele), com a sua inclinação e girando em volta do seu eixo, na sua velocidade e no seu sentido (rad/s,
  // negativo = ao contrário). Desenhados em pixels na mesma câmera dos sprites (27° de cima), em duas camadas: 'back'
  // (a metade de trás, antes do olho) e 'front' (a da frente, depois). Só dependem do tempo, nunca da vista do olho.
  const TRUTH_RINGS = [
    { R: 1.4, w: 0.1, col: ['#2a1806', '#8a5a16', '#e8b03c', '#ffe6a0'], axis: [0.94, 0.34, 0], spd: 1.45, tilt: [0, 72, 18], marks: 'eyes', n: 8 },
    { R: 1.7, w: 0.08, col: ['#141c34', '#5a6ea0', '#b8d4ff', '#f4fbff'], axis: [0.16, 0.95, 0.27], spd: -1.05, tilt: [30, 10, 76], marks: 'runes', n: 14 },
    { R: 2.02, w: 0.12, col: ['#150a26', '#5a3496', '#9a6ae6', '#e2ccff'], axis: [-0.46, 0.25, 0.85], spd: 0.7, tilt: [64, 40, 0], marks: 'teeth', n: 18 },
    { R: 2.38, w: 0.06, col: ['#241604', '#9a6c14', '#f0c048', '#fff6c8'], axis: [0.2, 0.97, -0.12], spd: -0.4, tilt: [0, 84, 0], marks: 'eyes', n: 6 },
  ].map((g) => Object.assign(g, { axis: v3.norm(g.axis), base: rot3(g.tilt[0], g.tilt[1], g.tilt[2]) }));
  // matriz de rotação de ang radianos em volta do eixo unitário a (Rodrigues)
  function axisRot(a, ang) {
    const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c, [x, y, z] = a;
    return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
  }
  const mul3 = (a, b) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]));
  const CAM_SP = Math.sin(27 * DEG), CAM_CP = Math.cos(27 * DEG);
  // o: { cx, cy (centro do olho na tela), r (raio do olho em px), t (segundos), layer: 'back' | 'front', alpha (0..1),
  //      fall (0..1: no nocaute os anéis param, encolhem e se apagam) }
  function truthRings(ctx, o) {
    const fall = clamp(o.fall || 0, 0, 1), alpha = (o.alpha != null ? o.alpha : 1) * (1 - fall);
    if (alpha <= 0.02) return;
    const front = o.layer === 'front', r = o.r;
    ctx.save();
    TRUTH_RINGS.forEach((g, gi) => {
      const ang = g.spd * (o.t + gi * 1.7) * (1 - fall * 0.85);
      const Rm = mul3(axisRot(g.axis, ang), g.base);
      const Rp = r * g.R * (1 - fall * 0.5), th = Math.max(1, Math.round(r * g.w));
      const n = Math.max(48, Math.ceil(Rp * Math.PI * 2 * 1.1));
      const pts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, lx = Math.cos(a) * Rp, lz = Math.sin(a) * Rp;
        const x = Rm[0] * lx + Rm[2] * lz, y = Rm[3] * lx + Rm[5] * lz, z = Rm[6] * lx + Rm[8] * lz;
        const depth = z * CAM_CP + y * CAM_SP;
        if ((depth >= 0) !== front) continue;
        pts.push([Math.round(o.cx + x), Math.round(o.cy - (y * CAM_CP - z * CAM_SP)), depth / Rp, a]);
      }
      // contorno escuro (1 px em volta) e depois a cor, pela profundidade: mais claro na frente
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g.col[0];
      for (const [x, y] of pts) ctx.fillRect(x - 1 - (th >> 1), y - 1 - (th >> 1), th + 2, th + 2);
      for (const [x, y, d] of pts) {
        ctx.fillStyle = d > 0.55 ? g.col[3] : d > -0.2 ? g.col[2] : g.col[1];
        ctx.fillRect(x - (th >> 1), y - (th >> 1), th, th);
      }
      // as marcas giram junto com o anel: olhinhos, runas acesas ou dentes de ouro
      for (let k = 0; k < g.n; k++) {
        const a = (k / g.n) * Math.PI * 2 + gi * 0.4, lx = Math.cos(a) * Rp, lz = Math.sin(a) * Rp;
        const x = Rm[0] * lx + Rm[2] * lz, y = Rm[3] * lx + Rm[5] * lz, z = Rm[6] * lx + Rm[8] * lz;
        const depth = z * CAM_CP + y * CAM_SP;
        if ((depth >= 0) !== front) continue;
        const sx = Math.round(o.cx + x), sy = Math.round(o.cy - (y * CAM_CP - z * CAM_SP));
        const lit = depth / Rp > 0.2;
        if (g.marks === 'eyes') {
          ctx.fillStyle = g.col[0]; ctx.fillRect(sx - 2, sy - 2, 5, 4);
          ctx.fillStyle = lit ? '#fffdf4' : '#b8b0c8'; ctx.fillRect(sx - 1, sy - 1, 3, 2);
          ctx.fillStyle = '#1a0e2a'; ctx.fillRect(sx, sy - 1, 1, 2);
        } else if (g.marks === 'runes') {
          ctx.fillStyle = lit ? '#ffffff' : '#d8e8ff';
          ctx.fillRect(sx - 1, sy, 3, 1); ctx.fillRect(sx, sy - 1, 1, 3);
        } else {
          // dente de ouro para fora do anel
          const ox = x / Rp, oy = -(y * CAM_CP - z * CAM_SP) / Rp;
          ctx.fillStyle = lit ? '#ffe48a' : '#b88a2c';
          ctx.fillRect(Math.round(sx + ox * (th + 1)), Math.round(sy + oy * (th + 1)), 2, 2);
          ctx.fillRect(Math.round(sx + ox * (th + 3)), Math.round(sy + oy * (th + 3)), 1, 1);
        }
      }
    });
    ctx.restore();
  }
  // onde fica o olho no sprite (para os anéis): altura e raio no modelo; a tela converte para pixels (Models.overlayGeo)
  const truthGeo = () => TRUTH_EYE;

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

  // (v0.32) os chefes do 51 ao 100
  const GOO = (l) => ({ list: l, emissive: true });
  const TIGER = bossLook({
    body: '#e6edf3', body2: '#c9d4de', belly: '#f7f9fb', dark: '#1a2230', claw: '#eef2f6', mark: '#2c3648', crystal: { c: '#8fdcff', shiny: true },
    foam: '#eaf6ff', eye: '#9ff4ff',
  }, [
    { body: '#dfe9e4', body2: '#c2d6cc', mark: '#24443c', crystal: { c: '#7dffc8', shiny: true }, foam: '#e2fff2', eye: '#9cffd8' },                                   // aurora
    { body: '#5c6478', body2: '#4a5268', belly: '#c4cada', mark: '#181c2a', crystal: { c: '#b8a0ff', shiny: true }, foam: '#e6e0ff', eye: '#c8b0ff' },                  // noturno
    { body: '#e8a050', body2: '#c8823a', belly: '#f8eedc', mark: '#2a1a10', crystal: { c: '#a8e8ff', shiny: true }, eye: '#ffd27a' },                                   // âmbar
    { body: '#2c2c34', body2: '#202028', belly: '#5c5c68', mark: '#d8dce8', crystal: { c: '#ff9cb0', shiny: true }, foam: '#ffe6ec', eye: '#ff6c7c' },                  // sombra
    { body: '#c8ccd4', body2: '#aeb3bd', mark: '#6a5a2a', crystal: { c: '#ffe08a', shiny: true }, foam: '#fff8dc', eye: '#fff2a8' },                                   // prata real
  ]);
  const CHIMERA = bossLook({
    body: '#6c6a78', body2: '#57556a', belly: '#b0a8b8', flesh: '#c8847e', dark: '#1a1820', claw: '#e8e2d2', horn: '#2a2430', mark: '#3c7a8a', bone: '#ddd6c2',
    stone: '#8a877c', rock: '#66615a', steel: { c: '#a9b3bd', shiny: true }, rust: '#9a5a32', bandage: '#e2d8c0',
    goo: GOO(['#0d2a05', '#2f6b0c', '#5fb81c', '#8ff03a', '#c2ff7a', '#eaffc0']), spark: { c: '#eaff8a', emissive: true }, eye: '#b8ff5a',
  }, [
    { body: '#4c3c5a', body2: '#3c2e48', mark: '#6a3a7a', goo: GOO(['#1e0526', '#4a0c5c', '#8a1ca8', '#c23aea', '#e28aff', '#f6d6ff']), spark: { c: '#f0a8ff', emissive: true }, eye: '#e28aff' },   // tóxica
    { body: '#7a5a4a', body2: '#5e4436', mark: '#8a5a2a', rust: '#b8642c', goo: GOO(['#2a1205', '#6b320c', '#b8601c', '#f0903a', '#ffc27a', '#ffeac0']), eye: '#ffc27a' },                     // ferrugem
    { body: '#d6d2dc', body2: '#bcb6c4', belly: '#f2eef6', flesh: '#e8a8b0', mark: '#4a8aa8', goo: GOO(['#05222a', '#0c5a6b', '#1caab8', '#3ae0f0', '#8af4ff', '#d6fcff']), eye: '#8af4ff' },   // albina
    { body: '#6a2a30', body2: '#521e24', flesh: '#d86a6a', mark: '#8a2a3a', goo: GOO(['#2a0508', '#6b0c14', '#b81c2a', '#f03a4a', '#ff8a92', '#ffd6da']), eye: '#ff8a92' },                     // carmesim
    { body: '#3c4a5a', body2: '#2e3a48', mark: '#c8a83a', goo: GOO(['#2a2405', '#6b5a0c', '#b8a01c', '#f0d83a', '#fff27a', '#fffac0']), spark: { c: '#fff27a', emissive: true }, eye: '#fff27a' },   // voltaica
  ]);
  const TURTLE = bossLook({
    body: '#4e5a48', body2: '#3c4636', belly: '#c4b48c', dark: '#1a1c14', horn: '#bcae8c', shell: '#4a3a2e', shellLine: '#1e140e', rock: '#3a302a', stone: '#6e655c',
    moss: '#5f8a36', crystal: { c: '#ff9c5c', shiny: true }, cloud: '#b4aea6', eye: '#ffb44a',
  }, [
    { body: '#3e6a56', body2: '#2e5242', shell: '#2e5a46', shellLine: '#0e2a1e', rock: '#2c4a3a', stone: '#5a7a6a', crystal: { c: '#7cffd2', shiny: true },
      flame: GOO(['#05261a', '#0c5a3a', '#1ca86a', '#3ae09a', '#8af4c8', '#d6fcec']), flameCore: GOO(['#0a3a2a', '#1a7a5a', '#3ad09a', '#7cf4c8', '#c0ffe8', '#f0fff8']), eye: '#9cffda' },   // jade
    { body: '#2c2a34', body2: '#22202a', shell: '#1c1a24', shellLine: '#0a080e', rock: '#16141c', stone: '#3a3646', crystal: { c: '#c88cff', shiny: true },
      flame: GOO(['#1e0526', '#4a0c5c', '#8a1ca8', '#c23aea', '#e28aff', '#f6d6ff']), flameCore: GOO(['#3a0a3a', '#7a1a6a', '#c03aa0', '#ff6ad0', '#ffaae6', '#fff0fa']), eye: '#e2a8ff' },   // obsidiana
    { body: '#8a7a5a', body2: '#6e6046', shell: '#a8845a', shellLine: '#5a3e22', rock: '#8c6a44', stone: '#c2a47a', crystal: { c: '#ffe08a', shiny: true }, eye: '#ffe27a' },             // arenito
    { body: '#5a6a7a', body2: '#465664', shell: '#6a7e92', shellLine: '#26323e', rock: '#4a5a6a', stone: '#9aacbc', crystal: { c: '#a8e8ff', shiny: true },
      flame: GOO(FIRE_BLUE), flameCore: GOO(CORE_BLUE), cloud: '#c4ccd6', eye: '#9ce6ff' },                                                                                                // glacial
    { body: '#4a5a2e', body2: '#3a4822', shell: '#3c4a22', shellLine: '#1a2208', rock: '#3a4428', moss: '#8ac43c', crystal: { c: '#d2ff7c', shiny: true },
      flame: GOO(['#1a2a05', '#3a6008', '#6aa010', '#9ad020', '#c8f050', '#eaffa0']), flameCore: GOO(['#2a4a05', '#5a8a10', '#9ad024', '#c8f04a', '#e8ff8a', '#f8ffd0']), eye: '#e8ff6c' },   // musgosa
  ]);
  const WHALE = bossLook({ body: '#1e2a5a', body2: '#152048', belly: '#cfe0f6', dark: '#0a0e22', mark: { c: '#f6f8ff', emissive: true }, cloud: '#eef2fa', eye: '#fff6c0' });
  const TRUTH = bossLook({ pearl: { c: '#f2ecf6', shiny: true }, mark: '#8a5ab8', spark: { c: '#fff8d0', emissive: true }, white: '#ffffff', eye: '#ffe08a' });

  // escala visual pelo tamanho: grande na luta de chefe, bem menor docilizado (perto dos monstros da equipe)
  const bossScale = (base) => (mon) => base * clamp(0.45 + 0.125 * mon.size, 0.5, 1);
  Models.register('boss:dragao_da_tormenta', { build: dragon, palette: DRAGON.palette, scale: bossScale(1), yaw: () => ({ front: 26, side: 90, back: 154 }), hovers: () => false, flies: () => true, flyAlt: () => 5 });
  Models.register('boss:dama_das_aguas', { build: serpent, palette: SERPENT.palette, scale: bossScale(1.05), yaw: () => ({ front: 26, side: 90, back: 154 }), hovers: () => false, slithers: () => true });
  Models.register('boss:rei_do_bosque', { build: wolfKing, palette: WOLF.palette, scale: bossScale(1.45), yaw: () => ({ front: 34, side: 90, back: 146 }), hovers: () => false, gait: () => WOLF_GAIT });
  Models.register('boss:rei_espectral', { build: wraithKing, palette: WRAITH.palette, scale: bossScale(1.4), yaw: () => ({ front: 20, side: 90, back: 160 }), hovers: () => true });
  Models.register('boss:rainha_do_lodo', { build: slimeQueen, palette: SLIME.palette, scale: bossScale(1.35), yaw: () => ({ front: 26, side: 90, back: 154 }), hovers: () => false });
  Models.register('boss:colosso_de_pedra', { build: golem, palette: GOLEM.palette, scale: bossScale(1.1), yaw: () => ({ front: 30, side: 90, back: 150 }), hovers: () => false, gait: () => GOLEM_GAIT });
  Models.register('boss:furia_dos_ceus', { build: thunderbird, palette: BIRD.palette, scale: bossScale(1.1), yaw: () => ({ front: 24, side: 90, back: 156 }), hovers: () => false, flies: () => true, flyAlt: () => 5 });
  Models.register('boss:senhor_das_brasas', { build: emberLord, palette: EMBER.palette, scale: bossScale(1.05), yaw: () => ({ front: 32, side: 90, back: 148 }), hovers: () => false, gait: () => EMBER_GAIT });
  Models.register('boss:guardia_da_alvorada', { build: dawnGuardian, palette: DAWN.palette, scale: bossScale(1.15), yaw: () => ({ front: 22, side: 90, back: 158 }), hovers: () => false, flies: () => true, flyAlt: () => 3 });
  Models.register('boss:hidra_do_brejo', { build: hydra, palette: HYDRA.palette, scale: bossScale(1.05), yaw: () => ({ front: 24, side: 90, back: 156 }), hovers: () => false, gait: () => HYDRA_GAIT });
  Models.register('boss:tita_de_basalto', { build: titan, palette: TITAN.palette, scale: bossScale(1.1), yaw: () => ({ front: 28, side: 90, back: 152 }), hovers: () => false });
  Models.register('boss:arauto_do_eclipse', { build: herald, palette: HERALD.palette, scale: bossScale(1.4), yaw: () => ({ front: 20, side: 90, back: 160 }), hovers: () => true });
  Models.register('boss:tigre_da_nevasca', { build: snowTiger, palette: TIGER.palette, scale: bossScale(1.15), yaw: () => ({ front: 30, side: 90, back: 150 }), hovers: () => false, gait: () => TIGER_GAIT });
  Models.register('boss:quimera_omega', { build: chimera, palette: CHIMERA.palette, scale: bossScale(1.15), yaw: () => ({ front: 30, side: 90, back: 150 }), hovers: () => false, gait: () => CHIMERA_GAIT });
  Models.register('boss:tartaruga_mundo', { build: worldTurtle, palette: TURTLE.palette, scale: bossScale(1.0), yaw: () => ({ front: 34, side: 90, back: 146 }), hovers: () => false, gait: () => TURTLE_GAIT });
  Models.register('boss:baleia_celeste', { build: skyWhale, palette: WHALE.palette, scale: bossScale(1.0), yaw: () => ({ front: 30, side: 90, back: 150 }), hovers: () => true });
  // A Verdade: os anéis são uma camada à parte (overlay), desenhada a cada quadro em volta do olho (Models.overlay)
  Models.register('boss:a_verdade', { build: truthEye, palette: TRUTH.palette, scale: bossScale(1.25), yaw: () => ({ front: 20, side: 90, back: 160 }), hovers: () => true,
    overlay: truthRings, overlayGeo: truthGeo });
})();
