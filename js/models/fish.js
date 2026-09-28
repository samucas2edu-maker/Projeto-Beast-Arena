'use strict';
// =============================================================
// PEIXES — 5 bases: Peixe, Enguia, Polvo, Tubarão, Baleia.
// Cabeça = rosto (boca, isca, serra, barbilhões, martelo);
// braços = nadadeiras; pernas = cauda (no polvo: estilo dos tentáculos).
// =============================================================
(() => {
  const { M, G, eyePattern, mouthPattern, builder, flame, drop, spike, bolt, rockPlate, spine, drawSpine, yawOf, pitchOf,
    flameFan, ember, bubble, bubbles, waterSail, antenna, spark, rockCluster, moss } = Models.kit;

  // escamas (coordenadas do modelo, já multiplicadas pelo tamanho s)
  const scalePat = (cy, s) => (x, y, z) => Math.sin(z * 1.7 / s + (Math.floor(y * 0.9 / s) % 2) * 1.7) > 0.7 && y > (cy - 1.2) * s;

  // ---------------- bases ----------------
  function basePeixe(B, mon, pose) {
    const s = B.s, lean = (pose.atk || 0) * 1.6, wig = pose.walk || 0;
    const cy = 8.4 + (pose.walk ? Math.abs(wig) * 0.5 : 0);
    const rx = 3.8, ry = 5.0, rz = 6.6, bz = lean * 0.6;
    B.E(0, cy, bz, rx, ry, rz, M.body, { g: G.body, mat2: M.body2, pat: scalePat(cy, s) });
    B.E(0, cy - ry * 0.45, bz + 0.8, rx * 0.8, ry * 0.5, rz * 0.78, M.belly, { k: 1.2, g: G.body });
    return {
      face: { mouth: [0, cy - ry * 0.18, bz + rz - 0.2], top: [0, cy + ry * 0.75, bz + rz - 2.6], w: rx, h: ry, eyeStyle: 'big',
        eyes: (pt) => B.headEyes(0, cy, bz, rx, ry, rz, 52, ry * 0.24, pt) },
      fins: { at: (sd) => [sd * (rx - 0.3), cy, bz], k: 1 },
      tail: { o: [0, cy, bz - rz + 0.6], k: 1, stalk: Math.min(rx, ry) * 0.55 },
      dorsal: [{ o: [0, cy + ry - 0.8, bz], k: 1 }],
      hover: 3.2,
    };
  }

  function baseEnguia(B, mon, pose) {
    const lean = (pose.atk || 0) * 1.8, wig = pose.walk || 0;
    const pts = spine(9, { z0: 4.6 + lean, z1: -12.5, y0: 7.8, y1: 6.2, r0: 3.0, r1: 0.8, amp0: 0.2, amp: 3.6, waves: 1.0, phase: wig * 0.9, vamp: 3.0, vwaves: 0.9, vphase: 0.4, taper: 1.2 });
    const p0 = pts[0];
    drawSpine(B, pts, M.body, { k: 1.0 });
    // barriga clara por baixo
    for (let i = 0; i < pts.length - 2; i++) {
      const a = pts[i], b = pts[i + 1];
      B.C(a.x, a.y - a.r * 0.45, a.z, b.x, b.y - b.r * 0.45, b.z, a.r * 0.7, b.r * 0.7, M.belly, { k: 0.8, g: G.body });
    }
    // nadadeira dorsal contínua
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const yw = yawOf(a, b);
      B.E((a.x + b.x) / 2, (a.y + b.y) / 2 + (a.r + b.r) * 0.45 + 0.5, (a.z + b.z) / 2, 0.3, (a.r + b.r) * 0.3 + 0.5, 1.6, M.mark, { k: 0.5, g: G.deco, rot: [yw, 0, 0] });
    }
    // cabeça
    const hx = p0.x, hy = p0.y + 0.6, hz = p0.z + 1.6;
    B.E(hx, hy, hz, 3.3, 3.2, 4.2, M.body, { k: 1.4, g: G.head });
    B.E(hx, hy - 1.6, hz + 0.9, 2.5, 1.4, 3.3, M.belly, { k: 1.0, g: G.head });
    const n = pts.length;
    return {
      face: { mouth: [hx, hy - 1.2, hz + 4.0], top: [hx, hy + 2.8, hz + 1.4], w: 2.9, h: 3.0, eyeStyle: 'normal',
        eyes: (pt) => B.headEyes(hx, hy, hz, 3.3, 3.2, 4.2, 44, 0.9, pt) },
      fins: { at: (sd) => [hx + sd * 2.5, hy - 1.2, hz - 3.0], k: 0.72 },
      tail: { o: [pts[n - 1].x, pts[n - 1].y, pts[n - 1].z], yaw: yawOf(pts[n - 1], pts[n - 2]), pitch: pitchOf(pts[n - 2], pts[n - 1]), k: 0.8, stalk: 0 },
      dorsal: [{ o: [pts[2].x, pts[2].y + pts[2].r * 0.8, pts[2].z], k: 0.7 }, { o: [pts[5].x, pts[5].y + pts[5].r * 0.8, pts[5].z], k: 0.5 }],
      hover: 2.2,
    };
  }

  function basePolvo(B, mon, pose, P) {
    const lean = (pose.atk || 0) * 1.4, wig = pose.walk || 0;
    const my = 9.4 + Math.abs(wig) * 0.4;
    // manto (inclinado para trás) e bulbo do rosto
    B.E(0, my + 1.8, -1.8 + lean * 0.3, 4.8, 5.8, 4.6, M.body, { g: G.body, rot: [0, -24, 0] });
    B.E(0, my - 1.6, 0.8 + lean * 0.5, 4.3, 3.7, 3.9, M.body, { k: 1.8, g: G.head });
    B.C(3.3, my - 1.4, -0.6, 4.8, my - 2.6, -0.4, 0.8, 0.5, M.body2, { k: 0.5, g: G.deco });   // sifão
    if (P.legs === 1) B.E(0, my - 4.4, 0.4, 5.8, 1.4, 5.8, M.mark, { k: 1.4, g: G.body });     // leque: membrana entre os tentáculos
    // 8 tentáculos em volta (os da frente ficam abaixo do rosto)
    const tips = [];
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) / 8 * Math.PI * 2;
      const sx = Math.sin(a), cz = Math.cos(a);
      const lift = Math.max(0, (i % 2 ? 1 : -1) * wig) * 1.4;
      const ox = 0, oz = 0.4;
      const root = [ox + sx * 2.4, my - 3.6, oz + cz * 2.4];
      const mid = [ox + sx * 5.0, 2.2 + lift, oz + cz * 5.0];
      const tip = [ox + sx * 7.2, 1.0 + lift * 0.6, oz + cz * 7.2];
      const curl = [ox + sx * 7.9, 2.4 + lift * 0.5, oz + cz * 7.9];
      const g = G.seg + (i % 6);
      const th = P.legs === 3 ? 1.2 : 1;
      B.limb([root, mid, tip], 1.55 * th, 0.55 * th, M.body, { k: 0.9, g });
      if (P.legs === 4) B.E(tip[0], tip[1] + 0.2, tip[2], 1.1, 0.35, 1.3, M.mark, { k: 0.4, g, rot: [Math.atan2(sx, cz) * 180 / Math.PI, 0, 0] });   // remo
      else if (P.legs === 0) {                                                                                                            // bifurcada
        for (const d of [-1, 1]) B.C(tip[0], tip[1], tip[2], tip[0] + cz * d * 1.1 + sx * 0.8, tip[1] + 1.3, tip[2] - sx * d * 1.1 + cz * 0.8, 0.45, 0.15, M.body, { k: 0.3, g });
      } else B.C(tip[0], tip[1], tip[2], curl[0], curl[1], curl[2], 0.55 * th, 0.25, M.body, { k: 0.5, g });
      // ventosas claras
      if (P.legs === 3) for (const t of [0.35, 0.65]) B.E(lerp(mid[0], tip[0], t), lerp(mid[1], tip[1], t) - 0.5, lerp(mid[2], tip[2], t), 0.5, 0.35, 0.5, M.belly, { k: 0, g });
      tips.push(tip);
    }
    if (P.legs === 2) {                                                                                                                   // chicote: dois tentáculos longos erguidos
      for (const sd of [1, -1]) B.limb([[sd * 2.6, my - 3.2, 2.2], [sd * 5.4, my - 1.4, 5.4], [sd * 6.4, my + 3.4 + wig * sd, 6.4], [sd * 5.2, my + 6.2, 5.6]], 1.1, 0.35, M.body, { k: 0.8, g: sd > 0 ? G.armL : G.armR });
    }
    return {
      face: { mouth: [0, my - 3.2, 4.3 + lean * 0.5], top: [0, my + 1.8, 3.0 + lean * 0.3], w: 3.4, h: 3.0, eyeStyle: 'normal', mouthStyle: 'smile',
        eyes: (pt) => B.headEyes(0, my - 1.6, 0.8 + lean * 0.5, 4.3, 3.7, 3.9, 30, 0.9, pt) },
      fins: { at: (sd) => [sd * 3.9, my + 4.0, -2.6], roll: (sd) => sd * 115, k: 0.95 },
      tail: null,
      dorsal: [{ o: [0, my + 7.2, -4.2 + lean * 0.3], k: 0.8 }],
      hover: 0,
    };
  }

  function baseTubarao(B, mon, pose) {
    const lean = (pose.atk || 0) * 2, wig = pose.walk || 0;
    const cy = 8.2 + (pose.walk ? Math.abs(wig) * 0.4 : 0), bz = lean * 0.8;
    B.E(0, cy, bz - 0.4, 4.3, 4.4, 6.4, M.body, { g: G.body });
    B.C(0, cy + 0.2, bz + 3.6, 0, cy - 0.3, bz + 7.6, 3.7, 2.0, M.body, { k: 1.8, g: G.head });       // focinho curto e rombudo
    B.E(0, cy - 2.2, bz + 1.4, 3.4, 2.2, 6.0, M.belly, { k: 1.2, g: G.body });
    for (const sd of [1, -1]) for (let i = 0; i < 3; i++) B.C(sd * 3.55, cy + 1.1, bz + 2.4 - i * 1.1, sd * 3.65, cy - 1.1, bz + 2.0 - i * 1.1, 0.24, 0.24, M.dark, { k: 0, g: G.deco });
    B.E(0, cy + 5.0, bz - 0.8, 0.6, 3.8, 2.5, M.body, { k: 0.9, g: G.body, rot: [0, -36, 0] });      // barbatana dorsal
    return {
      face: { mouth: [0, cy - 1.6, bz + 7.6], top: [0, cy + 1.8, bz + 5.6], w: 2.8, h: 2.4, eyeStyle: 'angry', mouthStyle: 'teeth',
        eyes: (pt) => B.headEyes(0, cy + 0.4, bz + 4.4, 3.5, 3.4, 3.6, 46, 0.4, pt) },
      fins: { at: (sd) => [sd * 3.4, cy - 1.8, bz + 2.0], k: 1.2 },
      tail: { o: [0, cy + 0.3, bz - 6.8], pitch: -8, k: 1.2, stalk: 1.7 },
      dorsal: [{ o: [0, cy + 3.4, bz - 4.0], k: 0.8 }],
      hover: 3,
    };
  }

  function baseBaleia(B, mon, pose) {
    const s = B.s, lean = (pose.atk || 0) * 1.4, wig = pose.walk || 0;
    const cy = 7.6 + (pose.walk ? Math.abs(wig) * 0.5 : 0), bz = lean * 0.6;
    B.E(0, cy, bz - 1.6, 5.8, 5.2, 8.2, M.body, { g: G.body });
    B.X(0, cy + 0.6, bz + 4.6, 5.3, 4.6, 4.0, 3.2, M.body, { k: 2.4, g: G.body });                     // cabeça rombuda
    B.E(0, cy - 3.0, bz + 2.4, 4.6, 2.0, 7.0, M.belly, { k: 1.4, g: G.body, mat2: M.body2, pat: (x, y) => Math.sin(x / s * 2.6) > 0.72 && y < (cy - 2.5) * s });
    B.E(0, cy + 5.1, bz + 2.0, 0.9, 0.4, 0.6, M.dark, { k: 0, g: G.deco });                                // respiradouro
    return {
      face: { mouth: [0, cy - 1.6, bz + 8.5], top: [0, cy + 4.4, bz + 6.0], w: 4.4, h: 3.0, eyeStyle: 'normal', mouthStyle: 'smile',
        eyes: (pt) => B.headEyes(0, cy + 0.2, bz + 4.6, 5.3, 4.6, 4.0, 52, 0.2, pt) },
      fins: { at: (sd) => [sd * 5.0, cy - 2.8, bz + 2.8], roll: (sd) => sd * -20, k: 1.35 },
      tail: { o: [0, cy + 0.9, bz - 9.4], roll: 90, k: 1.45, stalk: 2.3 },
      dorsal: [{ o: [0, cy + 5.0, bz - 3.6], k: 0.9 }],
      hover: 1.6,
    };
  }

  const BASES = [basePeixe, baseEnguia, basePolvo, baseTubarao, baseBaleia];

  // ---------------- partes ----------------
  // cabeça: 0 bocuda (lábios grandes) · 1 lanterna (isca luminosa) · 2 serrilhada (focinho-serra) ·
  //         3 bigoduda (barbilhões longos) · 4 martelo
  function head(B, P, f, pal, el) {
    const s = B.s;
    const [mx, my, mz] = f.mouth, [tx, ty, tz] = f.top;
    let eyeStyle = f.eyeStyle || 'big';
    switch (P.head) {
      case 1: // Lanterna: haste com isca luminosa à frente
        B.limb([[tx, ty - 0.6, tz - 1.4], [tx, ty + 3.4, tz], [tx, ty + 4.2, tz + 3.0]], 0.5, 0.4, M.body2, { k: 0.4, g: G.deco });
        B.E(tx, ty + 3.4, tz + 3.9, 1.7, 1.7, 1.7, M.core, { k: 0, g: G.deco });
        break;
      case 2: // Serrilhada: focinho em serra com dentes dos dois lados + espinhos na testa
        B.E(mx, my + 0.4, mz + 3.2, 1.4, 0.55, 3.6, M.horn, { k: 0.4, g: G.head });
        for (const sd of [1, -1]) for (let i = 0; i < 4; i++) B.C(mx + sd * 1.1, my + 0.4, mz + 1.2 + i * 1.5, mx + sd * 2.1, my + 0.4, mz + 1.5 + i * 1.5, 0.35, 0.1, M.claw, { k: 0, g: G.head });
        for (let i = 0; i < 3; i++) spike(B, tx, ty - 0.2 - i * 0.2, tz - i * 1.7, tx, ty + 1.8, tz - 0.8 - i * 1.7, 0.8, M.horn);
        eyeStyle = 'angry';
        break;
      case 3: // Bigoduda: barbilhões longos e grossos
        for (const sd of [1, -1]) {
          B.limb([[mx + sd * 1.4, my - 0.2, mz - 0.6], [mx + sd * 3.8, my - 1.6, mz + 1.0], [mx + sd * 5.4, my - 4.0, mz + 1.4], [mx + sd * 5.8, my - 6.0, mz + 0.4]], 0.6, 0.3, M.horn, { k: 0.3, g: G.deco });
          B.limb([[mx + sd * 1.0, my - 0.8, mz - 0.2], [mx + sd * 2.0, my - 2.8, mz + 0.6], [mx + sd * 2.4, my - 4.4, mz + 0.4]], 0.45, 0.25, M.horn, { k: 0.3, g: G.deco });
        }
        break;
      case 4: // Martelo: barra larga com os olhos nas pontas
        B.E(tx, ty - 0.8, tz, f.w + 4.6, 1.8, 2.2, M.body, { k: 1.2, g: G.head });
        for (const sd of [1, -1]) B.eye(tx + sd * (f.w + 4.4), ty - 0.7, tz + 0.2, sd * 0.6, 0.35, 0.72, eyePattern('normal', s, 0, 0));
        eyeStyle = null;
        break;
      default: // Bocuda: lábios grossos
        B.E(mx, my + 0.4, mz - 0.1, f.w * 0.72, f.h * 0.22, 1.4, M.pink, { k: 0.6, g: G.head });
        B.E(mx, my - 0.8, mz - 0.1, f.w * 0.66, f.h * 0.2, 1.3, M.pink, { k: 0.6, g: G.head });
    }
    if (eyeStyle && f.eyes) f.eyes(eyePattern(eyeStyle, s, pal[M.glow].ramp[4], pal[M.core].ramp[4]));
    const ms = P.head === 0 ? 'open' : P.head === 2 ? 'teeth' : f.mouthStyle || 'line';
    B.mouth(mx, my, mz + (P.head === 0 ? 0.6 : 0), mouthPattern(ms, s), 0.3);
    // Antenas Voltaicas saem da testa
    if (el === 'electric') for (const sd of [1, -1]) antenna(B, tx + sd * 1.0, ty - 0.2, tz - 1.0, [[tx + sd * 2.6, ty + 3.6, tz - 0.4], [tx + sd * 3.4, ty + 6.8, tz + 1.2]], 0.45, 1.35);
  }

  function fins(B, P, fk, wig) {
    const flap = wig * 18;
    for (const sd of [1, -1]) {
      const g = sd > 0 ? G.wingL : G.wingR;
      B.push(fk.at(sd), fk.yaw ? fk.yaw(sd) : 0, fk.pitch ? fk.pitch(sd) : 0, fk.roll ? fk.roll(sd) : 0, fk.k || 1);
      switch (P.arms) {
        case 1: B.E(sd * 3.4, 1.2, 0.6, 0.5, 2.0, 4.2, M.mark, { k: 0.5, g, rot: [0, sd * 18, sd * (-50 - flap)] }); break;
        case 2: for (let i = 0; i < 3; i++) spike(B, 0, -0.6 + i * 0.9, 1.6 - i * 1.4, sd * 3.4, -1.4 + i * 1.3, 0.2 - i * 1.4, 0.95, M.mark, { g }); break;
        case 3: B.E(sd * 1.6, -3.4, 0.6, 0.5, 4.4, 2.0, M.mark, { k: 0.5, g, rot: [0, 0, sd * (18 + flap)] }); break;
        case 4: spike(B, 0, -0.4, 1.6, sd * 5, -3.4, -1.8, 1.5, M.horn, { g }); break;
        default: B.E(sd * 1.1, -0.8, 0.6, 0.5, 1.5, 2.6, M.mark, { k: 0.5, g, rot: [sd * (28 + flap), 12, sd * 18] }); break;
      }
      B.pop();
    }
  }

  function tail(B, P, tk, wig) {
    const tw = wig * 1.6;
    B.push(tk.o, tk.yaw || 0, tk.pitch || 0, tk.roll || 0, tk.k || 1);
    if (tk.stalk) B.C(0, 0, 1.4, tw * 0.5, 0, -1.2, tk.stalk, 0.9, M.body, { k: 1.2, g: G.tail });
    switch (P.legs) {
      case 1: B.E(tw, 0, -3.4, 0.45, 4.2, 2.8, M.mark, { k: 0.6, g: G.tail }); break;
      case 2: B.limb([[tw * 0.5, 0, -1], [tw * 1.2, 0.8, -4], [tw * 2, 2.6, -6.6], [tw * 2.4, 4.6, -7.4]], 1.0, 0.45, M.mark, { k: 0.8, g: G.tail }); break;
      case 3:
        for (const sd of [1, -1]) B.E(tw, sd * 1.9, -2.8, 0.45, 1.4, 3.0, M.mark, { k: 0.5, g: G.tail });
        B.E(tw, 0, -2.6, 0.45, 1.2, 2.2, M.body, { k: 0.5, g: G.tail });
        for (const sd of [1, -1]) B.E(tw + sd * 1.4, sd * 0.4, -4.2, 0.4, 2.2, 1.4, M.mark, { k: 0.4, g: G.tail });
        break;
      case 4: B.E(tw, 0, -3.2, 0.6, 3.2, 3.0, M.mark, { k: 0.7, g: G.tail }); break;
      default: for (const sd of [1, -1]) B.E(tw, sd * 2.1, -3.1, 0.45, 1.3, 3.3, M.mark, { k: 0.5, g: G.tail, rot: [0, sd * 32, 0] }); break;
    }
    B.pop();
  }

  // ---------------- parte especial (define o elemento) ----------------
  // Água "Barbatana de Bolhas": grande barbatana d'água no dorso com bolhas subindo.
  // Eletricidade "Antenas Voltaicas": duas antenas com bulbos luminosos (na cabeça) e pintas elétricas no dorso.
  // Fogo "Crista Flamejante": crista de chamas ao longo das costas.
  // Terra "Placas de Rocha": placas de rocha cobrindo o dorso, com musgo.
  function dorsal(B, el, list) {
    list.forEach((d, i) => {
      const main = i === 0;
      B.push(d.o, 0, 0, 0, d.k || 1);
      switch (el) {
        case 'fire': flameFan(B, 0, -0.2, -0.6, main ? 1.45 : 1.1, main ? 4 : 3, { ax: 0, az: 1, h: 3.4, back: 0.9, span: 2.6 }); break;
        case 'electric': for (let j = 0; j < (main ? 3 : 2); j++) B.E(0, 0.2, 1.6 - j * 2.2, 0.8, 0.8, 0.8, M.spark, { k: 0, g: G.deco }); break;
        case 'water':
          waterSail(B, 0, -0.6, -0.8, main ? 6.8 : 4.6, main ? 7.6 : 5.2, { ribs: main ? 4 : 3 });
          if (main) bubbles(B, 0.4, 7.4, 1.0, 3, 1.25, { dz: 0.5 });
          break;
        default:
          rockCluster(B, 0, -0.4, -0.4, main ? 1.7 : 1.3, main ? 4 : 3, { sx: 0.6, sz: 1.3, spread: 1.0 });
          if (main) moss(B, 0, 1.8, -0.4, 1.5);
          break;
      }
      B.pop();
    });
  }

  function fish(mon, pose, pal) {
    const P = mon.parts, B = builder(mon.size);
    const K = (BASES[P.body] || basePeixe)(B, mon, pose, P);
    const wig = pose.walk || 0;
    head(B, P, K.face, pal, mon.element);
    fins(B, P, K.fins, wig);
    if (K.tail) tail(B, P, K.tail, wig);
    dorsal(B, mon.element, K.dorsal);
    B.hover = K.hover;
    return B;
  }

  const SCALE = [1.22, 1.08, 1.1, 1.06, 1.08];
  Models.register('fish', {
    build: fish,
    scale: (mon) => SCALE[mon.parts.body] || 1.22,
    hovers: (mon) => mon.parts.body !== 2,
  });
})();
