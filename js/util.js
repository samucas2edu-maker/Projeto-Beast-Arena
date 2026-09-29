'use strict';
// =============================================================
// Utilidades gerais: RNG com semente, matemática, cores e helpers.
// Scripts "clássicos" (sem módulos) para o jogo abrir direto via
// file:// — as declarações de topo são compartilhadas entre arquivos.
// =============================================================

// ---------- RNG determinístico (mulberry32) ----------
function makeRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  function rng() {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  rng.range = (lo, hi) => lo + rng() * (hi - lo);
  rng.int = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length)];
  rng.chance = (p) => rng() < p;
  rng.normal = (mean = 0, sd = 1) => {
    let u = 0;
    while (u === 0) u = rng();
    const v = rng();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  // weights: objeto {chave: peso} ou array [[item, peso], ...]
  rng.weighted = (weights) => {
    const entries = Array.isArray(weights) ? weights : Object.entries(weights);
    let total = 0;
    for (const [, w] of entries) total += Math.max(0, w);
    if (total <= 0) return null;
    let r = rng() * total;
    for (const [item, w] of entries) {
      if (w <= 0) continue;
      r -= w;
      if (r < 0) return item;
    }
    for (let i = entries.length - 1; i >= 0; i--) if (entries[i][1] > 0) return entries[i][0];
    return null;
  };
  rng.shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  };
  return rng;
}

function randomSeed() {
  return (Math.floor(Math.random() * 0xffffffff) ^ (Date.now() & 0xffffffff)) >>> 0;
}

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

let _uidCounter = 0;
function uid(prefix = 'm') {
  _uidCounter = (_uidCounter + 1) % 1e6;
  return prefix + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36) + _uidCounter.toString(36);
}

// ---------- Matemática determinística (simulação de batalha) ----------
// O servidor decide cada luta e o aparelho do jogador a reproduz a partir da mesma
// semente: a simulação precisa dar o MESMO resultado, bit a bit, em qualquer navegador.
// Math.sin/cos/atan2/exp/hypot não têm precisão garantida pela especificação e podem
// variar entre motores JavaScript (Chrome, Safari, Firefox); estas versões usam só
// + - * / e Math.sqrt, que o padrão IEEE 754 arredonda sempre igual.
// Regra: js/battle.js não usa Math.sin/cos/tan/atan/atan2/exp/log/pow/hypot/random
// (conferido por tools/test.js).
const HALF_PI = Math.PI / 2, TWO_PI = Math.PI * 2;
function dsin(x) {
  x -= TWO_PI * Math.round(x / TWO_PI);            // [-π, π]
  if (x > HALF_PI) x = Math.PI - x;                 // sin(π - x) = sin(x)
  else if (x < -HALF_PI) x = -Math.PI - x;          // [-π/2, π/2]
  const x2 = x * x;                                 // série de Taylor até x^21 (erro < 1e-15)
  const r = x * (1 + x2 * (-1 / 6 + x2 * (1 / 120 + x2 * (-1 / 5040 + x2 * (1 / 362880 + x2 * (-1 / 39916800
    + x2 * (1 / 6227020800 + x2 * (-1 / 1307674368000 + x2 * (1 / 355687428096000
    + x2 * (-1 / 121645100408832000 + x2 * (1 / 51090942171709440000)))))))))));
  return r > 1 ? 1 : r < -1 ? -1 : r;
}
function dcos(x) { return dsin(x + HALF_PI); }
function datan(t) {
  let sign = 1, inv = false;
  if (t < 0) { t = -t; sign = -1; }
  if (t > 1) { t = 1 / t; inv = true; }
  // atan(t) = 2·atan(t / (1 + √(1 + t²))), duas vezes: |t| ≤ tan(π/16) ≈ 0,2
  t = t / (1 + Math.sqrt(1 + t * t));
  t = t / (1 + Math.sqrt(1 + t * t));
  const t2 = t * t;                                  // série até t^19 (erro < 1e-15)
  let r = 4 * t * (1 + t2 * (-1 / 3 + t2 * (1 / 5 + t2 * (-1 / 7 + t2 * (1 / 9 + t2 * (-1 / 11
    + t2 * (1 / 13 + t2 * (-1 / 15 + t2 * (1 / 17 - t2 / 19)))))))));
  if (inv) r = HALF_PI - r;
  return sign * r;
}
function datan2(y, x) {
  if (x > 0) return datan(y / x);
  if (x < 0) return y >= 0 ? datan(y / x) + Math.PI : datan(y / x) - Math.PI;
  return y > 0 ? HALF_PI : y < 0 ? -HALF_PI : 0;
}
function dexp(x) {
  const k = Math.round(x / Math.LN2);
  const r = x - k * Math.LN2;                        // |r| ≤ ln2/2
  let s = 1, term = 1;
  for (let i = 1; i <= 14; i++) { term = term * r / i; s += term; }
  let p = 1;                                         // 2^k exato
  if (k > 0) for (let i = 0; i < k; i++) p *= 2;
  else for (let i = 0; i < -k; i++) p *= 0.5;
  return s * p;
}
function dhypot(x, y) { return Math.sqrt(x * x + y * y); }
// aleatório só para efeitos visuais (partículas, posição dos números): não mexe na semente da luta
const vrand = () => Math.random();

// ---------- Matemática ----------
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => dhypot(bx - ax, by - ay);
const dist2 = (ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; };
const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Distância de um ponto a um segmento
function distPointSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  t = clamp(t, 0, 1);
  return dhypot(px - (ax + dx * t), py - (ay + dy * t));
}

function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}

function fmtPct(v, digits = 0) {
  return (v * 100).toFixed(digits) + '%';
}

// Número no formato brasileiro (vírgula decimal)
function fmtNum(v, digits) {
  const s = digits != null ? v.toFixed(digits) : String(Math.round(v * 100) / 100);
  return s.replace('.', ',');
}

// Inteiro com separador de milhar: 12.345
function fmtInt(n) {
  n = Math.floor(n || 0);
  return (n < 0 ? '-' : '') + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// Quantidade curta (cabeçalho): 950 · 9.999 · 12,3 mil · 123 mil · 1,2 mi
function fmtAmount(n) {
  n = Math.floor(n || 0);
  const a = Math.abs(n), neg = n < 0 ? '-' : '';
  if (a < 10000) return fmtInt(n);
  if (a < 1e6) return neg + fmtNum(Math.floor(a / 100) / 10, a < 1e5 ? 1 : 0) + ' mil';
  return neg + fmtNum(Math.floor(a / 1e5) / 10, 1) + ' mi';
}

function capitalize(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- Cores ----------
function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  s = clamp(s, 0, 1); l = clamp(l, 0, 1);
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
}

function hexToRgb(hex) {
  hex = hex.replace('#', '');
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  const n = parseInt(hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

function mixRgb(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

// Mistura de matizes pelo caminho mais curto no círculo
function mixHue(h1, h2, t) {
  let d = ((h2 - h1 + 540) % 360) - 180;
  return (h1 + d * t + 360) % 360;
}

function rgbCss(rgb, a = 1) {
  return a >= 1 ? rgbToHex(rgb[0], rgb[1], rgb[2]) : `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${a})`;
}

// Empacota RGBA em Uint32 (little-endian: ABGR) para ImageData
function packRgba(r, g, b, a = 255) {
  return ((a & 255) << 24 | (b & 255) << 16 | (g & 255) << 8 | (r & 255)) >>> 0;
}

// ---------- Ruído (texturas procedurais) ----------
function hash2(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}
function smoothNoise(x, y, scale, seed) {
  const gx = x / scale, gy = y / scale;
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const fx = gx - x0, fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, seed), b = hash2(x0 + 1, y0, seed), c = hash2(x0, y0 + 1, seed), d = hash2(x0 + 1, y0 + 1, seed);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
}
