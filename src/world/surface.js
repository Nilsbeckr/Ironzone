import * as THREE from 'three';
import { MAT } from './physics.js';
import { G } from '../core/context.js';
import { baueBodenkarte, bodenTex, strassenTex } from './bodenkarte.js';
import { spiegelnd } from '../core/spiegel.js';
import { Texturwerk, KOPF } from '../core/textur.js';
import { DRUCK, DRUCK_GLSL, druckbild } from './druck.js';

// PBR-Oberflächen aus Fotos oder berechnet, je Oberfläche eine Lage in zwei gepackten Textur-Stapeln (core/textur.js):
//   surfA (BC7): Farbe als Abweichung vom Mittelwert (Wurzel aus einem Viertel, 0,5 = Mittel) und im vierten Kanal die Höhe des Reliefs –
//                oder, bei berechneten Oberflächen mit festen Farben (Mörtel, Rost, Moos), der Anteil dieser festen Farbe
//   surfB (BC5): Normale (xy)
// Mittelwert, Kachelmaß, Metall, Relieftiefe und die Rauheit (aus Helligkeit, Höhe und Farbstich geschätzt) stehen je Lage in kleinen Tabellen.
// Projiziert wird in Weltkoordinaten (gedrehte Gebäude: im Gebäude-Koordinatensystem), eingebaut in das Standardmaterial von three.js.
export const SURF = { plaster: 0, brick: 1, planks: 2, adobe: 3, concrete: 4, roof: 5, corrugated: 6, rock: 7, grass: 8, dirt: 9, sand: 10, bark: 11, leaves: 12, cloth: 13, gravel: 14, paving: 15, paint: 16, asphalt: 17, forest: 18, steel: 19, rust: 20, plastic: 21, carpet: 22, ceiling: 23, laminate: 24, clay: 25, mauer: 26, stroh: 27, anstrich: 28, licht: 29, fels: 30, schutt: 31, jute: 32, schotter: 33, druck: 34 };   // druck: kein eigenes Bild, sondern Lack oder Holz mit Schrift (druck.js)
const LAYERS = 34, RAUSCH = 29;   // Lage 29: reines Rauschen, Quelle aller Unregelmäßigkeiten im Shader (SURF.licht hat dieselbe Nummer, zeigt aber das Wellblechrelief)
// Weltmaß einer Kachel in Metern, Relieftiefe in Metern, Grundrauheit, Metallanteil
const SIZE = [1.7, 3.0, 1.8, 2.0, 2.7, 2.64, 2.7, 3.0, 2.0, 2.4, 1.5, 1.4, 1.5, 0.9, 2.0, 2.0, 2.4, 3.0, 2.2, 1.5, 1.3, 0.5, 1.0, 1.25, 1.6, 0.9, 2.6, 0.8, 0.7, 1.0, 6.0, 2.4, 0.6, 1.6];
// Foto-Texturen (Poly Haven, CC0 – siehe assets/textures/QUELLEN.md): Farbe, Normale, Rauheit je Oberfläche. Fehlt eine Datei, wird die
// Oberfläche wie bisher berechnet. ABS = wie stark die echte Farbe des Fotos die gemalte Grundfarbe der Karte ersetzt (0 = nur Struktur).
const PHOTO = { 0: 'plaster', 1: 'backstein', 2: 'planks', 3: 'adobe', 4: 'concrete', 5: 'ziegel', 6: 'corrugated', 7: 'rock', 8: 'wiese', 9: 'erde', 10: 'sand', 11: 'bark', 14: 'kies', 15: 'paving', 16: 'lack', 17: 'asphalt', 18: 'wald', 26: 'bruchstein', 30: 'fels', 31: 'schutt', 32: 'jute', 33: 'schotter' };
const ABS = [0.12, 0.8, 0.5, 0.3, 0.5, 0.78, 0.0, 0.6, 0.55, 0.62, 0.35, 0.85, 0, 0, 0.68, 0.7, 0, 0.7, 0.85, 0, 0, 0, 0, 0, 0, 0, 0.62, 0, 0, 0, 0.7, 0.8, 0.5, 0.8];
/** Farbsättigung einzelner Fotos zurücknehmen (die Bretter und die Rinde sind sonst zu rot) */
const SATT = { 2: 0.62, 11: 0.26 };
const NORM_K = [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.8, 1.0, 1.0, 1.0, 1.2, 1, 1, 1.0, 1.0, 1, 1.0, 1.0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
const MEAN = Array.from({ length: LAYERS }, () => [1, 1, 1]);
const DEPTH = [0.004, 0.011, 0.007, 0.012, 0.0035, 0.035, 0.035, 0.07, 0.03, 0.035, 0.012, 0.022, 0.02, 0.004, 0.022, 0.022, 0.0009, 0.005, 0.025, 0.0006, 0.0022, 0.0004, 0.0035, 0.003, 0.0003, 0.003, 0.022, 0.014, 0.0011, 0.01, 0.1, 0.02, 0.0012, 0.04];
const ROUGH = [0.93, 0.88, 0.8, 0.96, 0.9, 0.8, 0.5, 0.9, 0.96, 0.97, 0.9, 0.95, 0.85, 0.98, 0.9, 0.85, 0.42, 0.9, 1.0, 0.36, 0.9, 0.5, 1.0, 0.96, 0.4, 0.9, 0.93, 0.82, 0.9, 1, 0.9, 0.9, 0.94, 0.9];
const METAL = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.9, 0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const N = 512, M = N - 1;

function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash2 = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Kachelbares Wertrauschen / fBm */
function noiseTile(cells, r) {
  const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    const fy = y / N * cells, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty), r0 = (iy % cells) * cells, r1 = ((iy + 1) % cells) * cells;
    for (let x = 0; x < N; x++) {
      const fx = x / N * cells, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx), c0 = ix % cells, c1 = (ix + 1) % cells;
      const a = g[r0 + c0], b = g[r0 + c1], c = g[r1 + c0], d = g[r1 + c1];
      out[y * N + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    }
  }
  return out;
}
function fbm(r, oct, base) {
  const out = new Float32Array(N * N); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) { const n = noiseTile(Math.min(N / 2, base << o), r); for (let i = 0; i < out.length; i++) out[i] += n[i] * amp; tot += amp; amp *= 0.5; }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
/** Zellrauschen (kachelbar): Abstand zum nächsten Punkt, Abstand zur Zellgrenze, Zufallswert der Zelle */
function voronoi(cells, r, jit = 0.9) {
  const px = new Float32Array(cells * cells), py = new Float32Array(cells * cells), pv = new Float32Array(cells * cells);
  for (let i = 0; i < px.length; i++) { px[i] = 0.5 + (r() - 0.5) * jit; py[i] = 0.5 + (r() - 0.5) * jit; pv[i] = r(); }
  const d1 = new Float32Array(N * N), ed = new Float32Array(N * N), id = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = x / N * cells, fy = y / N * cells, ci = Math.floor(fx), cj = Math.floor(fy);
    let b = 9, s = 9, bi = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const k = ((cj + dj + cells) % cells) * cells + (ci + di + cells) % cells;
      const d = Math.hypot(fx - (ci + di + px[k]), fy - (cj + dj + py[k]));
      if (d < b) { s = b; b = d; bi = k; } else if (d < s) s = d;
    }
    d1[y * N + x] = b; ed[y * N + x] = s - b; id[y * N + x] = pv[bi];
  }
  return { d1, ed, id };
}

let BANK = null;
function bank() {
  if (BANK) return BANK;
  const r = rnd(4711);
  const white = new Float32Array(N * N); for (let i = 0; i < white.length; i++) white[i] = r();
  BANK = { a: fbm(r, 6, 3), b: fbm(r, 5, 8), c: fbm(r, 4, 24), d: fbm(r, 3, 64), white, v8: voronoi(8, r), v20: voronoi(20, r), v48: voronoi(48, r, 1) };
  return BANK;
}

/** Eine Kachel berechnen: Höhe H, Rauheit R, Farbe C (3 Kanäle), Maske K (1 = feste Farbe statt Multiplikator) */
function tile(id) {
  const B = bank(), r = rnd(1000 + id * 77), n2 = N * N;
  const H = new Float32Array(n2).fill(0.5), R = new Float32Array(n2).fill(ROUGH[id]), K = new Float32Array(n2);
  const C = [new Float32Array(n2).fill(1), new Float32Array(n2).fill(1), new Float32Array(n2).fill(1)];
  const ox = (r() * N) | 0, oy = (r() * N) | 0;
  const S = (arr, x, y) => arr[(((y + oy) & M) * N) + ((x + ox) & M)];
  /** gestreckte Abtastung (Maserung): fein in x, gedehnt in y, linear interpoliert */
  const SL = (arr, x, yf) => { const y0 = Math.floor(yf), t = yf - y0; return S(arr, x, y0) * (1 - t) + S(arr, x, y0 + 1) * t; };
  const mul = (i, k) => { C[0][i] *= k; C[1][i] *= k; C[2][i] *= k; };
  const tint = (i, a, b, c) => { C[0][i] *= a; C[1][i] *= b; C[2][i] *= c; };
  const fix = (i, a, b, c, k) => { C[0][i] = C[0][i] * (1 - k) + a * k; C[1][i] = C[1][i] * (1 - k) + b * k; C[2][i] = C[2][i] * (1 - k) + c * k; K[i] = Math.max(K[i], k); };
  /** Risse entlang der Höhenlinien eines Rauschfelds */
  const crack = (arr, x, y, level, w) => { const v = Math.abs(S(arr, x, y) - level); return v < w ? 1 - v / w : 0; };
  /** kurze Striche (Halme, Nadeln, Kratzer) in ein Feld zeichnen */
  const strokes = (n, len, fn) => { for (let k = 0; k < n; k++) { let x = r() * N, y = r() * N; const a = r() * 6.283, L = len * (0.5 + r()), v = r(); const dx = Math.cos(a), dy = Math.sin(a); for (let s = 0; s < L; s++) { fn((((y | 0) & M) * N) + ((x | 0) & M), v, s / L); x += dx; y += dy; } } };

  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = x / N, v = y / N;
    const a = S(B.a, x, y), b = S(B.b, x, y), c = S(B.c, x, y), d = S(B.d, x, y), w = B.white[i];
    switch (id) {
      case SURF.plaster: {
        H[i] = 0.5 + (b - 0.5) * 0.35 + (d - 0.5) * 0.5 + (w - 0.5) * 0.12;
        const cr = Math.max(crack(B.a, x, y, 0.42, 0.006), crack(B.b, x * 2, y * 2, 0.63, 0.004) * sst(0.5, 0.6, a));
        H[i] -= cr * 0.5;
        mul(i, 0.9 + (a - 0.5) * 0.3 + (c - 0.5) * 0.12 - cr * 0.3);
        tint(i, 1.0, 1.0 - sst(0.55, 0.75, b) * 0.05, 1.0 - sst(0.55, 0.75, b) * 0.12);   // gelbliche Flecken
        break; }
      case SURF.brick: {
        const cols = 8, rows = 24, fy = v * rows, row = Math.floor(fy), ty = fy - row, fx = u * cols + (row % 2 ? 0.5 : 0), col = Math.floor(fx) % cols, tx = fx - Math.floor(fx);
        const e = Math.min(Math.min(tx, 1 - tx) * 0.25, Math.min(ty, 1 - ty) * 0.0833) + (d - 0.5) * 0.004;
        const rr = hash2(row, col), r2 = hash2(col + 31, row + 7), bev = sst(0.005, 0.013, e);
        if (e < 0.0055) { H[i] = 0.2 + (w - 0.5) * 0.12 + (d - 0.5) * 0.1; fix(i, 0.36 + (c - 0.5) * 0.1, 0.34 + (c - 0.5) * 0.1, 0.30 + (c - 0.5) * 0.1, 1); R[i] = 0.98; }
        else {
          H[i] = 0.45 + bev * 0.3 + (c - 0.5) * 0.22 + (w - 0.5) * 0.06 + rr * 0.08;
          mul(i, (r2 < 0.13 ? 0.62 : 0.82 + rr * 0.34) * (0.9 + (c - 0.5) * 0.3) * (0.8 + bev * 0.2));
          tint(i, 1 + (r2 - 0.5) * 0.12, 1 - (r2 - 0.5) * 0.06, 1 - (rr - 0.5) * 0.15);
          R[i] = 0.84 + (c - 0.5) * 0.15;
        }
        break; }
      case SURF.planks: {
        const cols = 10, fx = u * cols, pl = Math.floor(fx), tx = fx - pl, rr = hash2(pl, 3), r2 = hash2(pl, 11);
        const g = SL(B.c, x * 2 + pl * 53, y / 9 + rr * 400), g2 = SL(B.d, x * 3, y / 5);
        const gap = Math.min(tx, 1 - tx) * 0.2 < 0.0025;
        const ring = Math.sin((g * 9 + rr * 6) * 3.1) * 0.5 + 0.5;
        H[i] = gap ? 0.05 : 0.55 + (ring - 0.5) * 0.3 + (g2 - 0.5) * 0.2;
        mul(i, gap ? 0.3 : (0.8 + rr * 0.3) * (0.82 + ring * 0.26 + (g2 - 0.5) * 0.15));
        tint(i, 1 + (r2 - 0.5) * 0.1, 1, 1 - (r2 - 0.5) * 0.16);
        if (!gap && sst(0.72, 0.8, a) > 0) mul(i, 1 - sst(0.72, 0.8, a) * 0.25);   // verwitterte, graue Stellen
        R[i] = gap ? 1 : 0.78 + (g2 - 0.5) * 0.2;
        break; }
      case SURF.mauer: {   // Bruchsteinmauerwerk: Lagen verschiedener Höhe, ungleiche Steine, Kalkmörtel
        const Z = [0, 0.13, 0.27, 0.38, 0.54, 0.66, 0.79, 0.9, 1], v2 = (v + (b - 0.5) * 0.02 + 1) % 1; let j = 0; while (v2 >= Z[j + 1]) j++;
        const m = 5 + ((j * 5) % 3), f = u * m + (j % 2) * 0.5 + (a - 0.5) * 0.12, g0 = (k) => k + (hash2(((k % m) + m) % m, j) - 0.5) * 0.55; let k = Math.floor(f); if (f < g0(k)) k--; else if (f >= g0(k + 1)) k++;
        const e = Math.min((f - g0(k)) / m, (g0(k + 1) - f) / m, v2 - Z[j], Z[j + 1] - v2) + (d - 0.5) * 0.006 + (c - 0.5) * 0.007, q = ((k % m) + m) % m, r1 = hash2(q + 3, j + 11), r2 = hash2(q + 17, j + 5), bev = sst(0.004, 0.02, e);
        if (e < 0.006) { H[i] = 0.15 + (d - 0.5) * 0.12; mul(i, 0.92 + (c - 0.5) * 0.25); tint(i, 1.04, 1.0, 0.92); R[i] = 0.98; }
        else { H[i] = 0.34 + bev * 0.34 + (b - 0.5) * 0.2 + (d - 0.5) * 0.22 + r1 * 0.1; mul(i, (0.66 + r1 * 0.5) * (0.72 + bev * 0.28) * (0.86 + (c - 0.5) * 0.45 + (d - 0.5) * 0.3)); tint(i, 1 + (r2 - 0.5) * 0.14, 1, 1 - (r2 - 0.5) * 0.18); }
        break; }
      case SURF.adobe: { H[i] = 0.5 + (a - 0.5) * 0.5 + (c - 0.5) * 0.35 + (w - 0.5) * 0.1; mul(i, 0.9 + (a - 0.5) * 0.3 + (d - 0.5) * 0.15); break; }
      case SURF.concrete: {
        const pit = sst(0.80, 0.9, d) * sst(0.5, 0.7, w);
        const cr = crack(B.a, x, y, 0.55, 0.004) * sst(0.45, 0.6, b);
        const form = (x % 256 < 2 || y % 171 < 2) ? 1 : 0;   // Schalungsfugen
        H[i] = 0.55 + (c - 0.5) * 0.25 + (w - 0.5) * 0.14 - pit * 0.5 - cr * 0.5 - form * 0.35;
        mul(i, 0.9 + (a - 0.5) * 0.28 + (b - 0.5) * 0.15 - pit * 0.25 - cr * 0.3 - form * 0.2);
        tint(i, 1, 1 - sst(0.6, 0.8, a) * 0.03, 1 - sst(0.6, 0.8, a) * 0.08);
        R[i] = 0.88 + (c - 0.5) * 0.12;
        break; }
      case SURF.roof: {
        const cols = 9, rows = 9, fy = v * rows, row = Math.floor(fy), ty = fy - row, fx = u * cols + (row % 2 ? 0.5 : 0), col = Math.floor(fx) % cols, tx = fx - Math.floor(fx);
        const rr = hash2(row + 5, col + 9), r2 = hash2(col, row + 40);
        const prof = Math.cos((tx - 0.5) * Math.PI), groove = sst(0.0, 0.07, Math.min(ty, 1 - ty)), side = sst(0.0, 0.06, Math.min(tx, 1 - tx));
        H[i] = 0.2 + prof * 0.45 * side + groove * 0.25 + (c - 0.5) * 0.1 + rr * 0.06;
        mul(i, (0.78 + rr * 0.36) * (0.65 + 0.35 * groove * side) * (0.92 + (c - 0.5) * 0.3));
        tint(i, 1 + (r2 - 0.5) * 0.1, 1 - (r2 - 0.5) * 0.05, 1 - (r2 - 0.5) * 0.12);
        const moss = sst(0.6, 0.74, a) * sst(0.35, 0.6, c) * 0.75;
        if (moss > 0.01) { fix(i, 0.10 + d * 0.05, 0.13 + d * 0.06, 0.045, moss); R[i] = 0.8 + moss * 0.2; }
        break; }
      case SURF.corrugated: {
        const ph = Math.sin(u * Math.PI * 2 * 8), tr = Math.max(-1, Math.min(1, ph * 1.9));
        H[i] = 0.5 + tr * 0.5 + (d - 0.5) * 0.02;
        mul(i, 0.92 + (a - 0.5) * 0.22 + (w - 0.5) * 0.04);
        R[i] = 0.5 + (b - 0.5) * 0.25;
        const streak = SL(B.b, x * 3, y / 14);
        const rust = sst(0.60, 0.74, a * 0.6 + streak * 0.5 + (c - 0.5) * 0.25);
        if (rust > 0.01) { fix(i, 0.20 + c * 0.1, 0.085 + c * 0.04, 0.03, rust * 0.9); R[i] = R[i] * (1 - rust) + 0.95 * rust; H[i] += rust * (w - 0.5) * 0.08; }
        break; }
      case SURF.rock: {
        const rid = 1 - Math.abs(2 * a - 1), rid2 = 1 - Math.abs(2 * b - 1);
        const cr = Math.max(crack(B.a, x, y, 0.5, 0.01), crack(B.b, x, y, 0.47, 0.007));
        H[i] = rid * 0.5 + rid2 * 0.28 + (c - 0.5) * 0.25 + (d - 0.5) * 0.1 - cr * 0.3;
        mul(i, 0.72 + rid * 0.3 + (c - 0.5) * 0.25 - cr * 0.35);
        tint(i, 1 + (b - 0.5) * 0.1, 1, 1 - (b - 0.5) * 0.14);
        const lichen = sst(0.66, 0.76, c) * sst(0.5, 0.65, a) * 0.5;
        if (lichen > 0.01) fix(i, 0.36, 0.38, 0.27, lichen);
        break; }
      case SURF.grass: {
        H[i] = 0.5 + (c - 0.5) * 0.4 + (d - 0.5) * 0.4 + (w - 0.5) * 0.2;
        const dry = sst(0.52, 0.72, b);
        mul(i, 0.78 + (a - 0.5) * 0.3 + (d - 0.5) * 0.3 + (w - 0.5) * 0.1);
        tint(i, 1 + dry * 0.28, 1 + dry * 0.04, 1 - dry * 0.1);
        break; }
      case SURF.dirt: {
        const st = B.v48, peb = sst(0.86, 0.9, st.id[i]) * sst(0.35, 0.1, st.d1[i]);
        H[i] = 0.45 + (a - 0.5) * 0.3 + (c - 0.5) * 0.35 + (w - 0.5) * 0.15 + peb * 0.4;
        mul(i, 0.85 + (a - 0.5) * 0.35 + (c - 0.5) * 0.25 + peb * 0.25);
        if (peb > 0.5) tint(i, 0.95, 0.97, 1.05);
        break; }
      case SURF.sand: {
        const rip = Math.sin((u * 0.6 + v) * Math.PI * 2 * 9 + Math.sin(u * 12.566 + a * 4) * 1.6);
        H[i] = 0.5 + rip * 0.3 * sst(0.3, 0.6, b) + (c - 0.5) * 0.2 + (w - 0.5) * 0.25;
        mul(i, 0.93 + (a - 0.5) * 0.14 + (w - 0.5) * 0.14);
        R[i] = 0.92 - sst(0.9, 1.0, w) * 0.5;   // einzelne glitzernde Körner
        break; }
      case SURF.bark: {
        const g = SL(B.b, x * 2, y / 6), rid = 1 - Math.abs(2 * g - 1), deep = sst(0.25, 0.0, rid);
        H[i] = rid * 0.75 + (d - 0.5) * 0.2 - deep * 0.2;
        mul(i, 0.62 + rid * 0.5 + (c - 0.5) * 0.2 - deep * 0.3);
        tint(i, 1, 1 - (a - 0.5) * 0.08, 1 - (a - 0.5) * 0.2);
        const moss = sst(0.66, 0.78, a) * 0.5; if (moss > 0.01) fix(i, 0.12, 0.16, 0.05, moss);
        break; }
      case SURF.leaves: case RAUSCH: { H[i] = a * 0.62 + b * 0.38; break; }
      case SURF.cloth: {
        const k = 84, zu = u + Math.sin(v * Math.PI * 6) * 0.0016, zv = v + Math.sin(u * Math.PI * 8) * 0.0016, wx = Math.sin(zu * Math.PI * 2 * k), wy = Math.sin(zv * Math.PI * 2 * k), over = (Math.floor(zu * k * 2 + 4) + Math.floor(zv * k * 2 + 4)) % 2;
        H[i] = 0.5 + (over ? wx : wy) * 0.035 + (a - 0.5) * 0.6 + (w - 0.5) * 0.1;
        mul(i, 0.86 + (over ? 0.012 : -0.012) + (a - 0.5) * 0.36 + (b - 0.5) * 0.18 + (c - 0.5) * 0.15 + (w - 0.5) * 0.12);
        break; }
      case SURF.gravel: {
        const st = B.v20, st2 = B.v48, top = Math.max(0, 1 - st.d1[i] * 1.5), t2 = Math.max(0, 1 - st2.d1[i] * 1.6);
        const big = st.id[i] > 0.35 ? 1 : 0;
        H[i] = big ? 0.35 + Math.sqrt(top) * 0.6 : 0.2 + Math.sqrt(t2) * 0.4;
        const idv = big ? st.id[i] : st2.id[i];
        mul(i, (0.62 + idv * 0.6) * (0.75 + (big ? top : t2) * 0.35) + (w - 0.5) * 0.08);
        tint(i, 1 + (idv - 0.5) * 0.14, 1, 1 - (idv - 0.5) * 0.2);
        break; }
      case SURF.paving: {
        const st = B.v8, joint = sst(0.07, 0.0, st.ed[i] + (d - 0.5) * 0.03), dome = Math.max(0, 1 - st.d1[i] * 1.1);
        H[i] = 0.25 + (1 - joint) * (0.4 + dome * 0.25) + (c - 0.5) * 0.12 + (w - 0.5) * 0.05;
        mul(i, (0.74 + st.id[i] * 0.4) * (0.9 + (c - 0.5) * 0.3));
        tint(i, 1 + (st.id[i] - 0.5) * 0.08, 1, 1 - (st.id[i] - 0.5) * 0.12);
        if (joint > 0.01) { fix(i, 0.16 + w * 0.06, 0.14 + w * 0.05, 0.11, joint); R[i] = 0.85 + joint * 0.13; }
        break; }
      case SURF.paint: {
        H[i] = 0.5 + (d - 0.5) * 0.25 + (w - 0.5) * 0.1;
        const dust = sst(0.55, 0.85, a * 0.75 + SL(B.b, x * 2, y / 10) * 0.25);
        mul(i, 0.97 + (a - 0.5) * 0.1);
        if (dust > 0.01) fix(i, 0.30, 0.27, 0.22, dust * 0.16);
        R[i] = 0.38 + dust * 0.4 + (c - 0.5) * 0.12;
        const chip = sst(0.80, 0.84, c) * sst(0.62, 0.7, b);
        if (chip > 0.01) { fix(i, 0.17, 0.08, 0.035, chip); R[i] = 0.9; H[i] -= chip * 0.4; }
        break; }
      case SURF.asphalt: {
        const st = B.v48, stone = sst(0.5, 0.2, st.d1[i]) * (st.id[i] > 0.45 ? 1 : 0);
        const cr = crack(B.a, x, y, 0.5, 0.005) * sst(0.4, 0.6, b);
        H[i] = 0.45 + stone * 0.3 + (w - 0.5) * 0.3 + (c - 0.5) * 0.15 - cr * 0.5;
        mul(i, 0.85 + stone * (st.id[i] - 0.4) * 0.9 + (a - 0.5) * 0.3 + (w - 0.5) * 0.12 - cr * 0.4);
        R[i] = 0.9 - stone * 0.15;
        break; }
      case SURF.forest: {
        H[i] = 0.4 + (c - 0.5) * 0.4 + (d - 0.5) * 0.3 + (w - 0.5) * 0.2;
        mul(i, 0.75 + (a - 0.5) * 0.4 + (d - 0.5) * 0.3);
        tint(i, 1 + (b - 0.5) * 0.25, 1, 1 - (b - 0.5) * 0.25);
        break; }
      case SURF.steel: {
        const br = SL(B.d, x / 7, y * 1.0);
        H[i] = 0.5 + (br - 0.5) * 0.6 + (w - 0.5) * 0.2;
        mul(i, 0.92 + (a - 0.5) * 0.2 + (br - 0.5) * 0.1);
        R[i] = 0.34 + (a - 0.5) * 0.25 + (br - 0.5) * 0.15;
        const rust = sst(0.7, 0.8, b * 0.6 + c * 0.4); if (rust > 0.01) { fix(i, 0.19, 0.08, 0.03, rust * 0.8); R[i] = R[i] * (1 - rust) + 0.92 * rust; }
        break; }
      case SURF.rust: {   // Walzstahl mit Rostnarben, Laufspuren und Resten der Zunderschicht
        const st = SL(B.b, x * 3, y / 12), pit = sst(0.62, 0.8, c) * sst(0.3, 0.6, d);
        H[i] = 0.5 + (c - 0.5) * 0.5 + (w - 0.5) * 0.25 - pit * 0.35;
        mul(i, 0.8 + (a - 0.5) * 0.5 + (c - 0.5) * 0.45 + (w - 0.5) * 0.12 - pit * 0.2);
        tint(i, 1 + (b - 0.5) * 0.35, 1 - (b - 0.5) * 0.1, 1 - (b - 0.5) * 0.4);
        const bl = sst(0.55, 0.7, st * 0.6 + a * 0.4); if (bl > 0.01) { tint(i, 1 + bl * 0.35, 1 + bl * 0.12, 1 - bl * 0.1); }
        const zu = sst(0.36, 0.26, a * 0.7 + c * 0.3); if (zu > 0.01) { mul(i, 1 - zu * 0.22); tint(i, 1 - zu * 0.14, 1 - zu * 0.02, 1 + zu * 0.1); R[i] = 0.9 - zu * 0.08; }   // nur ein Hauch dunkler: als helle Flecken verrieten sie die Kachelung auf großen Dächern
        break; }
      case SURF.plastic: { H[i] = 0.5 + (w - 0.5) * 0.7 + (d - 0.5) * 0.6; mul(i, 0.97 + (a - 0.5) * 0.08); R[i] = 0.5 + (b - 0.5) * 0.16 + (w - 0.5) * 0.06; break; }
      case SURF.anstrich: { H[i] = 0.5 + (w - 0.5) * 0.5 + (d - 0.5) * 0.8 + (c - 0.5) * 0.3; mul(i, 0.985 + (a - 0.5) * 0.05 + (d - 0.5) * 0.03); R[i] = 0.9 + (b - 0.5) * 0.08; break; }   // Wandfarbe, mit der Rolle gestrichen
      case SURF.carpet: {   // Teppichfliesen 50 cm, Schlingenflor, Nachbarfliesen um 90° gedreht
        const tx = Math.floor(u * 2), ty = Math.floor(v * 2), q = (tx + ty) % 2, p1 = q ? x : y, p2 = q ? y : x, e = Math.min((u * 2) % 1, 1 - (u * 2) % 1, (v * 2) % 1, 1 - (v * 2) % 1);
        const lo = Math.abs(Math.sin(p1 * Math.PI / 4)) * (0.7 + 0.3 * Math.sin(p2 * Math.PI / 3 + p1)), fl = hash2(tx, ty);
        H[i] = 0.35 + lo * 0.4 + (w - 0.5) * 0.35 - (e < 0.006 ? 0.3 : 0); mul(i, (0.72 + lo * 0.3 + (w - 0.5) * 0.35) * (0.93 + fl * 0.12) * (0.95 + (a - 0.5) * 0.25) * (e < 0.006 ? 0.75 : 1)); break; }
      case SURF.ceiling: {   // Mineralfaserplatte: feine Nadelung und Löcher
        const st = B.v48, h1 = sst(0.24, 0.12, st.d1[i]) * (st.id[i] > 0.35 ? 1 : 0), h2 = w > 0.965 ? 1 : 0;
        H[i] = 0.6 + (c - 0.5) * 0.15 - h1 * 0.5 - h2 * 0.3; mul(i, 1 - h1 * 0.42 - h2 * 0.25 + (a - 0.5) * 0.05); break; }
      case SURF.laminate: {   // Dekorplatte in Buche/Ahorn: ruhige, längs laufende Maserung
        const g = SL(B.b, x * 2, y / 11), g2 = SL(B.d, x * 3, y / 7), rg = Math.sin((g * 7 + (a - 0.5) * 1.5) * 6.283) * 0.5 + 0.5;
        H[i] = 0.5 + (w - 0.5) * 0.3; mul(i, 0.9 + rg * 0.1 + (g2 - 0.5) * 0.12); tint(i, 1, 1 - rg * 0.03, 1 - rg * 0.07); R[i] = 0.4 + (a - 0.5) * 0.12; break; }
      case SURF.clay: {   // gebrannter Ton (einzelne Dachziegel): Brandflecken, Ausblühungen, Flechten
        H[i] = 0.5 + (c - 0.5) * 0.35 + (d - 0.5) * 0.3 + (w - 0.5) * 0.25;
        mul(i, 0.9 + (a - 0.5) * 0.35 + (c - 0.5) * 0.25 + (w - 0.5) * 0.08); const wh = sst(0.6, 0.75, b) * 0.25; tint(i, 1 + wh * 0.5, 1 + wh, 1 + wh * 1.2);
        const fl = sst(0.66, 0.75, c * 0.7 + d * 0.3) * sst(0.5, 0.62, a) * 0.7; if (fl > 0.01) { fix(i, 0.30, 0.30, 0.22, fl); R[i] = 0.95; }
        break; }
      default: break;
    }
  }
  // Striche: Halme, Nadeln, Strohfasern, Kratzer
  if (id === SURF.grass) strokes(26000, 9, (i, v, t) => { H[i] += 0.12 * (1 - t); const k = 0.86 + v * 0.34; C[0][i] *= k * (1 + (v > 0.8 ? 0.25 : 0)); C[1][i] *= k; C[2][i] *= k * 0.92; });
  if (id === SURF.forest) { strokes(15000, 12, (i, v) => { H[i] += 0.14; const k = 0.7 + v * 0.6; C[0][i] *= k * 1.12; C[1][i] *= k * 0.95; C[2][i] *= k * 0.7; }); strokes(260, 60, (i) => { H[i] += 0.35; C[0][i] *= 0.6; C[1][i] *= 0.55; C[2][i] *= 0.5; }); }
  if (id === SURF.stroh) { H.fill(0.2); for (let i = 0; i < H.length; i++) { C[0][i] = C[1][i] = C[2][i] = 0.42; }   // gepresstes Stroh: viele Lagen Halme übereinander, unten dunkel, oben hell und glänzend
    for (let e = 0; e < 5; e++) strokes(2300 - e * 260, 70, (i, v, t) => { const L = 0.25 + e * 0.15 + v * 0.06, k = (0.5 + e * 0.13) * (0.8 + v * 0.45), rand = t < 0.02 || t > 0.98 ? 0.7 : 1; for (const [d, m] of [[0, 1], [1, 0.82], [N, 0.7]]) { const j = (i + d) % H.length; H[j] = L * (d ? 0.96 : 1); C[0][j] = k * m * rand * (v > 0.85 ? 1.12 : 1); C[1][j] = k * m * rand * (v < 0.2 ? 0.88 : 0.98); C[2][j] = k * m * rand * (v < 0.2 ? 0.66 : 0.86); R[j] = 0.72 + v * 0.2; } }); }
  if (id === SURF.adobe) strokes(2600, 10, (i, v) => { H[i] += 0.12; C[0][i] *= 1.1 + v * 0.1; C[1][i] *= 1.08 + v * 0.08; C[2][i] *= 0.98; });
  if (id === SURF.paint || id === SURF.steel) strokes(id === SURF.paint ? 60 : 160, 70, (i, v) => { H[i] -= 0.3; C[0][i] *= 1.12; C[1][i] *= 1.12; C[2][i] *= 1.12; R[i] = Math.min(1, R[i] + 0.2); });
  if (id === SURF.planks) for (let k = 0; k < 26; k++) { const cx = (r() * N) | 0, cy = (r() * N) | 0, rad = 3 + r() * 5; for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) { const q = Math.hypot(dx, dy * 0.7) / rad; if (q < 1) { const i = (((cy + dy) & M) * N) + ((cx + dx) & M); C[0][i] *= 0.45 + q * 0.5; C[1][i] *= 0.4 + q * 0.55; C[2][i] *= 0.36 + q * 0.6; H[i] -= (1 - q) * 0.12; } } }
  return { H, R, C, K };
}

let IMGS = null;
/** Foto-Texturen laden (asynchron, vor dem ersten Kartenaufbau abwarten) */
export function preloadSurfaceImages(base = 'assets/textures/') {
  if (IMGS) return IMGS.promise;
  const imgs = {}, jobs = [];
  const load = (id, name, suf) => new Promise((res) => { const im = new Image(); im.onload = () => { (imgs[id] = imgs[id] || {})[suf] = im; res(); }; im.onerror = () => res(); im.src = base + name + '_' + suf + '.jpg'; });
  for (const [id, name] of Object.entries(PHOTO)) for (const suf of ['diff', 'nor', 'rough', ...(+id === SURF.paint ? ['mask'] : [])]) jobs.push(load(+id, name, suf));
  IMGS = { imgs, promise: Promise.all(jobs) };
  return IMGS.promise;
}

let TEX = null;
/** Tabellen je Lage für den Shader: stA Mittelfarbe + ihr Anteil, stB 1/Kachelmaß, Maske im vierten Kanal (0/1), Metall, Relieftiefe in m, stR Rauheit = x + y·Helligkeit + z·Höhe + w·Farbstich */
const ST = { a: MEAN.map((_, i) => new THREE.Vector4(1, 1, 1, ABS[i])), b: SIZE.map((g, i) => new THREE.Vector4(1 / g, 0, METAL[i], DEPTH[i])), r: ROUGH.map((g) => new THREE.Vector4(g, 0, 0, 0)) };
/** kleinste Quadrate: y ≈ k0 + k1·a + k2·b + k3·c */
function ausgleich(n, zeile) {
  const M = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0]); for (let i = 0; i < n; i++) { const [a, b, c, y] = zeile(i), v = [1, a, b, c]; for (let p = 0; p < 4; p++) { for (let q = 0; q < 4; q++) M[p][q] += v[p] * v[q]; M[p][4] += v[p] * y; } }
  for (let p = 0; p < 4; p++) M[p][p] += n * (p ? 3e-4 : 1e-9); for (let p = 0; p < 4; p++) { const d = M[p][p] || 1; for (let q = p; q < 5; q++) M[p][q] /= d; for (let e = 0; e < 4; e++) if (e !== p) { const f = M[e][p]; for (let q = p; q < 5; q++) M[e][q] -= f * M[p][q]; } } return M.map((z) => z[4]);
}
const G_FARBE = KOPF + `uniform sampler2D uD, uM; uniform float uSatt; layout( location = 0 ) out vec4 aus;
void main() { vec3 c = textureLod( uD, gl_FragCoord.xy / 1024.0, 0.0 ).rgb; if ( uSatt < 0.999 ) { vec3 q = pow( max( c, vec3( 0.0 ) ), vec3( 1.0 / 2.2 ) ); q = mix( vec3( dot( q, vec3( 0.3, 0.59, 0.11 ) ) ), q, uSatt ); c = pow( max( q, vec3( 0.0 ) ), vec3( 2.2 ) ); } aus = vec4( c, textureLod( uM, gl_FragCoord.xy / 1024.0, 0.0 ).r ); }`;
const G_NORMAL = KOPF + `uniform sampler2D uN; uniform float uK; layout( location = 0 ) out vec4 aus; void main() { vec3 n = textureLod( uN, gl_FragCoord.xy / 1024.0, 0.0 ).xyz * 2.0 - 1.0; n.xy *= uK; aus = vec4( clamp( n.xy, -1.0, 1.0 ) * 0.5 + 0.5, 0.0, 1.0 ); }`;
const G_STEIG = KOPF + `uniform sampler2D uN; layout( location = 0 ) out vec4 aus; void main() { vec2 n = texelFetch( uN, ivec2( gl_FragCoord.xy ), 0 ).xy * 2.0 - 1.0; aus = vec4( - n / max( 0.25, sqrt( max( 0.0, 1.0 - dot( n, n ) ) ) ), 0.0, 1.0 ); }`;
/* berechnete Lagen: Höhe in m -> Normale; vergrößert von 512 auf 1024 */
const G_RELIEF = KOPF + `uniform sampler2D uH; uniform float uK; layout( location = 0 ) out vec4 aus; float h( vec2 p ) { return textureLod( uH, p / 1024.0, 0.0 ).r; } void main() { vec2 p = gl_FragCoord.xy; aus = vec4( clamp( vec2( h( p - vec2( 2.0, 0.0 ) ) - h( p + vec2( 2.0, 0.0 ) ), h( p - vec2( 0.0, 2.0 ) ) - h( p + vec2( 0.0, 2.0 ) ) ) * uK, -1.0, 1.0 ) * 0.5 + 0.5, 0.0, 1.0 ); }`;
/* Höhe: sehr breite Wellen heraus (sie verschöben sonst ganze Flächen), Quadrat für die Streuung */
const G_HOEHE = KOPF + `uniform highp sampler2D uH; uniform float uWeg; layout( location = 0 ) out vec4 aus; void main() { float h = texelFetch( uH, ivec2( gl_FragCoord.xy ), 0 ).r; aus = vec4( h, h * h, 0.0, 1.0 ); }`;
const G_FLACH = KOPF + `uniform sampler2D uH; layout( location = 0 ) out vec4 aus; void main() { vec2 p = gl_FragCoord.xy / 1024.0, e = vec2( 1.0 / 32.0, 0.0 ); float b = 0.0; for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) b += textureLod( uH, p + vec2( i, j ) * e.x, 5.0 ).r / 9.0; float h = textureLod( uH, p, 0.0 ).r - 0.8 * b; aus = vec4( h, h * h, 0.0, 1.0 ); }`;
const G_LAGE = KOPF + `uniform sampler2D uD, uH, uM; uniform int uStufe; uniform vec3 uMittel; uniform vec2 uHm; uniform float uArt; layout( location = 0 ) out vec4 aus;
void main() { ivec2 p = ivec2( gl_FragCoord.xy ); vec3 c = texelFetch( uD, p, uStufe ).rgb / uMittel; float h = clamp( 0.5 + ( texelFetch( uH, p, uStufe ).r - uHm.x ) * uHm.y, 0.0, 1.0 ); if ( uArt > 1.5 ) { aus = vec4( texelFetch( uH, p, uStufe ).r ); return; } aus = vec4( sqrt( clamp( c * 0.25, 0.0, 1.0 ) ), uArt > 0.5 ? texelFetch( uD, p, uStufe ).a : h ); }`;
const G_GROSS = KOPF + `uniform sampler2D uD; layout( location = 0 ) out vec4 aus; void main() { aus = textureLod( uD, gl_FragCoord.xy / 1024.0, 0.0 ); }`;

/** Textur-Stapel erzeugen (einmalig). hi = 1024er-Auflösung (sonst 512) */
export function surfaceTextures(hi = true) {
  if (TEX) return TEX;
  const imgs = IMGS ? IMGS.imgs : {}, foto = (id) => imgs[id] && imgs[id].diff && imgs[id].nor && imgs[id].rough, NA = hi ? 1024 : 512, ab = hi ? 0 : 1, W = new Texturwerk(G.renderer).auf(), B = 1024;
  const SA = W.stapel('farbe', NA, NA, LAYERS, { gewicht: [1, 1, 1, 0.8] }), SB = W.stapel('normale', NA, NA, LAYERS);
  for (let id = 0; id < LAYERS; id++) {
    const farbe = W.leer(B, B, 'RGBA16F', 0), nor = W.leer(B, B, 'RGBA16F', 0), roh = W.leer(B, B, 'RGBA16F', 0), lage = W.leer(B, B, 'RGBA16F', 0), alt = [farbe, nor, roh, lage]; let maske = 0, tief = DEPTH[id], rau = null, m = [1, 1, 1];
    if (foto(id)) {
      const d = W.bild(imgs[id].diff, { srgb: true }), n = W.bild(imgs[id].nor), g = W.bild(imgs[id].rough), steig = W.leer(B, B, 'RGBA16F', 0), eins = W.leer(1, 1, 'RGBA32F'); alt.push(d, n, g, steig, eins); const mk = imgs[id].mask ? W.bild(imgs[id].mask) : null; if (mk) { alt.push(mk); maske = 1; }   // lack_mask: Abplatzer (je höher, desto früher sichtbar)
      W.mips(W.rechne('farbe', G_FARBE, farbe, { uD: d, uM: mk ?? g, uSatt: SATT[id] ?? 1 })); W.mips(W.rechne('normal', G_NORMAL, nor, { uN: n, uK: NORM_K[id] })); W.mips(W.rechne('steig', G_STEIG, steig, { uN: nor }));
      m = [...W.lies(W.rechne('mitte', KOPF + 'uniform sampler2D uD; layout( location = 0 ) out vec4 aus; void main() { aus = textureLod( uD, vec2( 0.5 ), 20.0 ); }', eins, { uD: farbe })).slice(0, 3)]; if (mk) m = [1, 1, 1]; MEAN[id] = m;
      const h = W.hoehe(steig), hh = W.leer(B, B, 'RGBA16F', 0); alt.push(h, hh); W.mips(W.rechne('hoehe', G_HOEHE, hh, { uH: h })); W.mips(W.rechne('flach', G_FLACH, roh, { uH: hh })); tief = SIZE[id] / B; rau = g;
    } else {
      const t = tile(id), n = N * N, a = new Float32Array(n * 4), b = new Float32Array(n * 4); let k = 0; for (let i = 0; i < n; i++) { a[i * 4] = t.C[0][i]; a[i * 4 + 1] = t.C[1][i]; a[i * 4 + 2] = t.C[2][i]; a[i * 4 + 3] = t.K[i]; b[i * 4] = t.H[i]; b[i * 4 + 1] = t.H[i] ** 2; b[i * 4 + 2] = t.R[i]; if (t.K[i] > k) k = t.K[i]; } maske = id === RAUSCH ? 2 : k > 0.02 ? 1 : 0;
      const ta = W.zahlen(a, N, N), tb = W.zahlen(b, N, N); alt.push(ta, tb); W.mips(W.rechne('gross', G_GROSS, farbe, { uD: ta })); W.mips(W.rechne('gross', G_GROSS, roh, { uD: tb })); W.mips(W.rechne('relief', G_RELIEF, nor, { uH: tb, uK: DEPTH[id] / (SIZE[id] / N) * 0.5 }));
      if (id !== RAUSCH) { const l = (i) => (t.C[0][i] + t.C[1][i] + t.C[2][i]) / 3; const hm = mittel(t.H), hs = streu(t.H, hm); const q = ausgleich(n >> 2, (j) => { const i = j * 4 + (j & 3); return [l(i), maske ? t.K[i] : Math.min(1, Math.max(0, 0.5 + (t.H[i] - hm) / (6 * hs))), t.C[0][i] - t.C[2][i], t.R[i]]; }); ST.r[id].set(...q); }
    }
    const e = W.lies(roh, 10), hs = Math.sqrt(Math.max(1e-10, e[1] - e[0] * e[0])); ST.b[id].set(1 / SIZE[id], maske === 1 ? 1 : 0, METAL[id], maske ? 0 : tief * 6 * hs); ST.a[id].set(...m, ABS[id]);
    for (let l = 0; l < 11; l++) W.rechne('lage', G_LAGE, lage, { uD: farbe, uH: roh, uStufe: l, uMittel: m, uHm: [e[0], 1 / (6 * hs)], uArt: maske }, l);
    if (rau) { const a = W.lies(lage, 3), z = W.leer(128, 128, 'RGBA16F'), g = W.lies(W.rechne('klein', KOPF + 'uniform sampler2D uD; layout( location = 0 ) out vec4 aus; void main() { aus = textureLod( uD, gl_FragCoord.xy / 128.0, 3.0 ); }', z, { uD: rau })); alt.push(z); const q = (v) => 4 * v * v; ST.r[id].set(...ausgleich(128 * 128, (i) => { const r = q(a[i * 4]), gr = q(a[i * 4 + 1]), b = q(a[i * 4 + 2]); return [(r + gr + b) / 3, a[i * 4 + 3], r - b, g[i * 4]]; })); }
    W.fuelle(SA, id, lage, ab); W.fuelle(SB, id, nor, ab); W.loesche(...alt);
  }
  const an = [2, 4, 8, 8][G.settings.quality] ?? 8; TEX = { a: W.fertig(SA, { aniso: an }), b: W.fertig(SB, { aniso: an }) }; W.zu(); W.ende(); BANK = null;
  return TEX;
}
const mittel = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / a.length; }, streu = (a, m) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2; return Math.sqrt(Math.max(1e-10, s / a.length)); };

/** Geländehöhe als Textur: Wände, Kisten und Mauern wissen damit, wie hoch sie über dem Boden sind (Schmutz am Sockel) */
const GROUND = { tex: { value: null }, half: { value: 100 } };
const WETTER = { value: 1 };   // 0 = Innenraumkarte: keine Regenspuren
export function setWeathering(v) { WETTER.value = v; }
const MOOS = { value: 1 };   // Moos auf Felsen (Wüste 0)
export function setMoos(v) { MOOS.value = v; }
export function setGroundMap(T, map = null) {
  baueBodenkarte(T, map, G.settings.quality >= 2);
  const boden = G.scene?.getObjectByName('terrain'); if (boden?.material && G.settings.quality >= 2 && (map?.env?.nass ?? 0.3) > 0 && !map?.innen) spiegelnd(boden.material);   // Pfützen spiegeln, was im Bild ist
  if (GROUND.tex.value) GROUND.tex.value.dispose(); const n = 256, d = new Uint16Array(n * n), half = T ? T.half : 100;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] = THREE.DataUtils.toHalfFloat(T ? T.heightAt((i + 0.5) / n * 2 * half - half, (j + 0.5) / n * 2 * half - half) : -50);
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; GROUND.tex.value = t; GROUND.half.value = half;
}

/** Mittlere Fotofarbe einer Oberfläche und ihr Anteil an der Endfarbe (für Gras, das zur Bodenfarbe passen soll) */
export function surfaceTint(id) { return { mean: MEAN[id], abs: ABS[id] }; }

/** Physikmaterial + Farbe -> Oberfläche */
export function surfFor(mat, color) {
  const c = new THREE.Color(color), lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  if (mat === MAT.brick) return lum > 0.3 ? SURF.plaster : SURF.brick;
  if (mat === MAT.concrete) return SURF.concrete;
  if (mat === MAT.adobe) return SURF.adobe;
  if (mat === MAT.stone) return SURF.mauer;
  if (mat === MAT.wood) return SURF.planks;
  if (mat === MAT.sheet) return SURF.corrugated;
  if (mat === MAT.metal) return SURF.steel;
  if (mat === MAT.dirt) return SURF.cloth;
  if (mat === MAT.ground) return SURF.dirt;
  if (mat === MAT.sand) return SURF.sand;
  if (mat === MAT.foliage) return SURF.cloth;
  return SURF.paint;
}

const surfGLSL = (tiefe) => `
uniform highp sampler2DArray surfA, surfB; uniform vec4 stA[ ${LAYERS} ], stB[ ${LAYERS} ], stR[ ${LAYERS} ]; uniform sampler2D gndTex, bodenTex, strTex; uniform float gndHalf, uWetter, uMoos;
varying float vSurf; varying vec3 vWPos; varying vec3 vWNrm; varying vec2 vSurfRot;
vec3 sDurch = vec3(0.0); float sWurf = 0.5, sMikro = 1.0;   // Zufallszahl des Bildpunkts (wechselt von Bild zu Bild, die zeitliche Glättung mittelt); Sonnenanteil nach dem feinen Relief
float rausch(vec2 p) { return texture(surfA, vec3(p, ${RAUSCH}.0)).a; }
float surfScale(float t) { return stB[int(t + 0.5)].x; }
float surfMetal(float t) { return stB[int(t + 0.5)].z; }
float surfAbs(float t) { return stA[int(t + 0.5)].w; }
vec3 surfMean(float t) { return stA[int(t + 0.5)].rgb; }
vec4 entpackt(vec4 a) { return vec4(4.0 * a.rgb * a.rgb, a.a); }   // rgb: Abweichung von der mittleren Farbe (1 = gleich)
float festAnteil(float t, vec4 A) { return A.a * stB[int(t + 0.5)].y; }
float surfRauh(float t, vec4 A) { return clamp(dot(stR[int(t + 0.5)], vec4(1.0, dot(A.rgb, vec3(0.33333)), A.a, A.r - A.b)), 0.04, 1.0); }
${tiefe ? `/** Blick in die Tiefe: Der Sehstrahl wird durch das Relief verfolgt, uv wandert zum Treffpunkt. zug = Verschiebung (uv) über die ganze Tiefe; Rückgabe: Höhe dort (0…1).
 *  Danach dasselbe Richtung Sonne (licht): Steinchen und Fugen werfen feine Schatten */
void hinein(float t, inout vec2 uv, vec2 zug, vec2 licht, float lod, float staerke) {
  const int N = 9; float dz = 0.94 / float(N), d = 0.04 + dz * sWurf, hv = 1.0, dv = 0.0, h = 0.5; uv += zug * 0.5;
  for (int i = 0; i <= N; i++) { h = textureLod(surfA, vec3(uv - zug * d, t), lod).a; if (h >= 1.0 - d) { float a0 = max(1.0 - dv - hv, 0.0), a1 = h - 1.0 + d; d = mix(dv, d, a0 / max(a0 + a1, 1e-4)); break; } hv = h; dv = d; d = min(d + dz, 1.0); }
  uv -= zug * d; float h0 = 1.0 - d, s = 0.0; if (licht.x > 90.0) return;
  for (int i = 0; i < 4; i++) { float q = (float(i) + 0.35 + 0.65 * sWurf) * 0.25; q *= q * (1.0 - h0) + 0.02; s = max(s, (textureLod(surfA, vec3(uv + licht * q, t), lod).a - h0 - q) * 7.0); }
  sMikro = 1.0 - clamp(s, 0.0, 1.0) * staerke;
}
/** Richtung zur Sonne (Welt) */
vec3 zurSonne() {
#if NUM_DIR_LIGHTS > 0
  return (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz;
#else
  return vec3(0.0, 1.0, 0.0);
#endif
}` : ''}
/** Oberfläche an Wänden und Gegenständen: Je Bildpunkt wird eine der drei Projektionen (von der Seite, von oben, von vorn) nach ihrem Gewicht ausgewürfelt.
 *  A: Farbe (Abweichung vom Mittel) und Höhe bzw. Maske; blick, sonne: Richtungen im selben Koordinatensystem wie w und n; nah: 0…1, wie viel Relief */
void surfTri(float t, vec3 w, vec3 n, vec3 blick, vec3 sonne, float nah, vec2 versatz, out vec4 A, out vec3 nrm, out float rough) {
  vec3 b = n * n; b *= b; b *= b; b /= b.x + b.y + b.z + 1e-5; float s = surfScale(t); vec3 dxw = dFdx(w) * s * uMip.y, dyw = dFdy(w) * s * uMip.y; int k = sWurf < b.x ? 0 : sWurf < b.x + b.y ? 1 : 2;
  vec2 uv, dx, dy, v, l; if (k == 0) { uv = w.zy; dx = dxw.zy; dy = dyw.zy; v = blick.zy; l = sonne.zy; } else if (k == 1) { uv = w.xz; dx = dxw.xz; dy = dyw.xz; v = blick.xz; l = sonne.xz; } else { uv = w.xy; dx = dxw.xy; dy = dyw.xy; v = blick.xy; l = sonne.xy; }
  uv = uv * s + versatz;
  if (t == 1.0 && k != 1) { float zr = floor(uv.y * 36.0), h1 = fract(sin(zr * 12.9898 + 4.1) * 43758.5453); uv += vec2(floor(h1 * 12.0) / 12.0, floor(fract(h1 * 61.7) * 9.0) / 9.0); }   // Backstein: jede Schicht greift woanders ins Bild, der Verband bleibt
  ${tiefe ? `float rel = stB[int(t + 0.5)].w * nah; if (rel > 0.0015) { float vn = max(dot(blick, n), 0.22), ln = dot(sonne, n), lod = max(0.0, 10.0 + 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-12)); hinein(t, uv, v / vn * rel * s, ln > 0.02 ? l / max(ln, 0.16) * rel * s : vec2(99.0), lod, nah); }` : ''}
  A = entpackt(textureGrad(surfA, vec3(uv, t), dx, dy)); vec2 q = textureGrad(surfB, vec3(uv, t), dx, dy).rg * 2.0 - 1.0; rough = surfRauh(t, A);
  nrm = normalize(k == 0 ? vec3(n.x, n.y + q.y, n.z + q.x) : k == 1 ? vec3(n.x + q.x, n.y, n.z + q.y) : vec3(n.x + q.x, n.y + q.y, n.z));
}`;

/** Oberflächen in ein MeshStandardMaterial einbauen.
 *  mode 'attr' = Oberfläche + Drehung je Eckpunkt (Attribute surf, surfYaw), 'inst' = je Instanz (isurf, Drehung aus der Instanzmatrix),
 *  'liegend' = Oberfläche je Eckpunkt, Muster haftet am bewegten Stück (umgestürzte Bäume, world/baumfall.js),
 *  'prop' = Oberfläche und Färbbarkeit je Eckpunkt (surf, tint), Drehung und Farbe je Stück (BatchedMesh, world/requisiten.js),
 *  'const<n>' = feste Oberfläche n (z. B. Baumrinde), 'terrain' = aus Vertexfarbe und Hangneigung abgeleitet (Gras, Erde, Sand, Fels) */
export function applySurface(material, mode = 'attr') {
  const tex = surfaceTextures(G.settings.quality >= 2), Q = G.settings.quality ?? 2, tiefe = Q >= 2 && mode !== 'liegend';   // Relief mit echter Tiefe ab Stufe 2
  if (tiefe) material.defines = { ...(material.defines || {}), MIKRO: 1 };
  const platten = mode === 'prop' || mode === 'attr'; if (platten) material.defines = { ...(material.defines || {}), DURCHSCHEIN: 1 };   // kann Lichtplatten enthalten (SURF.licht)
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uWetter = WETTER; sh.uniforms.bodenTex = bodenTex; sh.uniforms.strTex = strassenTex; sh.uniforms.uMoos = MOOS; sh.uniforms.gndTex = GROUND.tex; sh.uniforms.gndHalf = GROUND.half; sh.uniforms.surfA = { value: tex.a }; sh.uniforms.surfB = { value: tex.b }; sh.uniforms.stA = { value: ST.a }; sh.uniforms.stB = { value: ST.b }; sh.uniforms.stR = { value: ST.r }; if (platten) { druckbild([2, 4, 8, 8][Q] ?? 8); sh.uniforms.druckTex = DRUCK; }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
${mode === 'attr' ? 'attribute float surf; attribute float surfYaw;' : mode === 'liegend' ? 'attribute float surf;' : mode === 'prop' ? 'attribute float surf; attribute float tint;' : mode === 'inst' ? 'attribute float isurf;' : mode === 'terrain' ? 'attribute vec2 relief;' : ''}
varying float vSurf; varying vec3 vWPos; varying vec3 vWNrm; varying vec2 vSurfRot;${mode === 'prop' ? ' varying vec3 vStueck;' : ''}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
{ vec4 wp = vec4(transformed, 1.0); mat3 nm = mat3(modelMatrix); vSurfRot = vec2(1.0, 0.0);
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp; nm = nm * mat3(instanceMatrix);
  vSurfRot = normalize(vec2(instanceMatrix[0].x, -instanceMatrix[0].z) + vec2(1e-6, 0.0));
#endif
#ifdef USE_BATCHING
  wp = batchingMatrix * wp; nm = nm * mat3(batchingMatrix);
  vSurfRot = normalize(vec2(batchingMatrix[0].x, -batchingMatrix[0].z) + vec2(1e-6, 0.0));
#endif
  wp = modelMatrix * wp; vWPos = wp.xyz; vWNrm = normalize(nm * objectNormal);
  ${mode === 'attr' ? 'vSurf = surf; vSurfRot = vec2(cos(surfYaw), sin(surfYaw));' : mode === 'prop' ? 'vSurf = surf;' : mode === 'liegend' ? 'vSurf = surf; vWPos = transformed; vWNrm = objectNormal;' : mode === 'inst' ? 'vSurf = isurf;' : mode === 'terrain' ? 'vSurf = relief.x; vSurfRot = vec2(relief.y, 0.0);' : mode.startsWith('const') ? `vSurf = ${(+mode.slice(5)).toFixed(1)};` : 'vSurf = 0.0;'} }`);
    if (mode === 'prop') sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `vColor = color;
#ifdef USE_BATCHING_COLOR
  vStueck = getBatchingColor(getIndirectIndex(gl_DrawID)); if (surf < 33.5) vColor *= mix(vec3(1.0), vStueck, clamp(tint, 0.0, 1.0));   // Farbe des Stücks nur auf färbbaren Teilen
#endif
#ifdef USE_BATCHING
  if (surf > 33.5) { vec3 bo = getBatchingMatrix(getIndirectIndex(gl_DrawID))[3].xyz; vColor.z += fract(sin(dot(floor(bo * 8.0 + 0.5), vec3(12.9898, 39.346, 78.233))) * 43758.5453) * 0.98; }   // bedruckt: Ort und Kennzahl statt Farbe, Nachkommastellen = Zufallszahl des Stücks
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${mode === 'liegend' ? 'uniform mat4 modelMatrix;\n' : ''}${mode === 'prop' ? 'varying vec3 vStueck;   // nicht flat: ANGLE/Metal baut dafür je Zeichenaufruf die Punktliste um und stürzt ab\n' : ''}${platten ? DRUCK_GLSL : ''}`)
      .replace('void main() {', surfGLSL(tiefe) + '\nvoid main() {')
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 sNw; float sRough; float sMetal = 0.0;
{ vec3 n = normalize(vWNrm);
  ${Q >= 1 ? 'sWurf = ign(gl_FragCoord.xy, uBild.y);' : ''} vec3 zuK = cameraPosition - vWPos; float abst = length(zuK); vec3 blick = zuK / abst; float nah = ${tiefe ? 'smoothstep(9.0, 5.0, abst)' : '0.0'}; vec3 sonne = ${tiefe ? 'zurSonne()' : 'vec3(0.0, 1.0, 0.0)'};
  // großräumige Helligkeits-/Schmutzvariation
  vec2 mp = vWPos.xz + vWPos.y * vec2(0.37, 0.61);
  float macro = rausch(mp * 0.019) * 0.6 + rausch(mp.yx * 0.083 + 0.3) * 0.4;
${mode === 'terrain' ? `
  // Gelände: Gras/Erde/Sand aus der Vertexfarbe, Fels an steilen Hängen
  vec3 vc = diffuseColor.rgb;
  float green = clamp((vc.g - max(vc.r, vc.b)) * 6.0 + (macro - 0.5) * 0.3, 0.0, 1.0);
  float sandy = clamp((vc.r - vc.b) * 3.0 - 0.6, 0.0, 1.0) * (1.0 - green);
  float rock = smoothstep(0.80, 0.60, n.y + (macro - 0.5) * 0.12), mulde = clamp(vSurf, 0.0, 1.0), kuppe = clamp(-vSurf, 0.0, 1.0), rinne = vSurfRot.x;
  rock *= 1.0 - smoothstep(1.9, 2.8, vc.r / max(vc.b, 1e-3)) * smoothstep(0.22, 0.15, vc.r);   // dunkelbraune Böschungen (Gräben) bleiben Erde
  float far = smoothstep(14.0, 70.0, abst), lum = dot(vc, vec3(0.3, 0.59, 0.11)), fl = rausch(vWPos.xz * 0.21), fein = rausch(vWPos.zx * 0.93 + 0.21), w2 = fract(sWurf + 0.618), w3 = fract(sWurf + 0.236);
  vec3 col;
  // Wiederholungen brechen: Flächen von einigen Metern greifen an verschiedenen Stellen ins Foto, die Grenzen verlaufen sich
  vec2 versatz; { float vz = rausch(vWPos.xz * 0.0137 + 0.61) * 14.0 + fl * 0.8, vi = floor(vz) + step(w2, smoothstep(0.3, 0.7, fract(vz))); versatz = fract(vec2(vi * 0.379, vi * 0.713)); }
  if (rock + (fein - 0.5) * 0.5 * step(0.01, rock) * step(rock, 0.99) > 0.5) {
    vec3 vf = mix(vec3(lum), vc, 0.62) * 0.62; bool fern = w3 < smoothstep(60.0, 220.0, abst); vec4 ra; vec3 rn; float rr; surfTri(30.0, fern ? vWPos * 0.23 + 5.3 : vWPos, n, blick, sonne, nah, versatz, ra, rn, rr);
    if (abst < 22.0) { float k = smoothstep(22.0, 9.0, abst); vec4 fa; vec3 fn; float fr; surfTri(7.0, vWPos * 1.7, n, blick, sonne, 0.0, versatz.yx, fa, fn, fr); ra.rgb *= mix(vec3(1.0), fa.rgb, k * 0.75); rn = normalize(rn + (fn - n) * k * 0.8); }   // aus der Nähe: Korn und Flechten des Gesteins
    vec3 rc = mix(mix(vec3(lum), vf, 0.35) * 0.9, surfMean(30.0), surfAbs(30.0)) * ra.rgb;
    float band = rausch(vec2(vWPos.y * 0.11 + (vWPos.x * 0.14 - vWPos.z * 0.09) * 0.11, (vWPos.x + vWPos.z) * 0.006)), rf = rausch((vWPos.xz + vWPos.y * vec2(0.4, 0.7)) * 0.035);
    rc *= (1.0 - 0.55 * mulde + 0.18 * kuppe) * (0.72 + 0.56 * smoothstep(0.35, 0.65, band)) * (0.78 + 0.44 * smoothstep(0.3, 0.7, rf)) * (1.0 - 0.25 * rinne); rc *= mix(mix(vec3(1.42, 0.92, 0.60), vec3(1.24, 1.02, 0.78), smoothstep(0.36, 0.62, band)), vec3(1.0), uMoos);   // Schichten, Klüfte, Wasserstreifen; in der Wüste roter und heller Sandstein
    col = rc; sNw = rn; sRough = rr;
  } else {
  // graue (ungesättigte) Flächen sind befestigt: Asphalt/Beton (Hafen, Straßen, Flugfeld)
  float vmx = max(vc.r, max(vc.g, vc.b)), vmn = min(vc.r, min(vc.g, vc.b));
  float paved = smoothstep(0.2, 0.09, (vmx - vmn) / max(vmx, 1e-3)) * (1.0 - green) * (1.0 - sandy);
  vc = mix(vec3(lum), vc, 0.62) * 0.62;   // gemalte Grundfarben auf natürliche Albedo bringen
  float nahB = smoothstep(16.0, 5.0, abst);
  // Bodenkarte: Streu unter Bäumen, abgetretene Wege, Nässe, Ecken
  vec4 bk = texture2D(bodenTex, vWPos.xz / (2.0 * gndHalf) + 0.5) * smoothstep(gndHalf + 0.5, gndHalf - 1.5, max(abs(vWPos.x), abs(vWPos.z)));
  float teer = smoothstep(0.38, 0.62, texture2D(strTex, vWPos.xz / (2.0 * gndHalf) + 0.5).r + (fl - 0.5) * 0.35); green *= 1.0 - teer; sandy *= 1.0 - teer; paved = max(paved, teer); vc = mix(vc, vec3(0.115, 0.116, 0.12), teer); vmx = mix(vmx, 0.3, teer);
  float streu = smoothstep(0.12, 0.62, bk.g + (fl - 0.5) * 0.5) * (1.0 - paved * 0.85) * (1.0 - sandy * 0.7), weg = smoothstep(0.18, 0.62, bk.b + (fl - 0.5) * 0.45) * (1.0 - paved);
  // offene Erde: an Böschungen, Kanten und in ausgewaschenen Rinnen; ausgefranst über das feine Rauschen
  float blank = smoothstep(0.42, 0.66, smoothstep(0.945, 0.80, n.y) * 0.8 + kuppe * 0.42 + rinne * 0.75 + (fl - 0.5) * 0.7 + (fein - 0.5) * 0.35) * (1.0 - paved) * (1.0 - sandy);
  green *= 1.0 - 0.9 * blank;
  float wG = green * (1.0 - 0.92 * streu) * (1.0 - weg), wS = sandy * (1.0 - 0.45 * weg) * (1.0 - streu), wP = paved, wF = streu * (1.0 - 0.75 * weg), rest = max(0.0, 1.0 - wG - wS - wP - wF);
  float wK = rest * clamp(smoothstep(0.50, 0.72, macro + (fl - 0.5) * 0.3 + rinne * 0.35) * 0.7 + weg * 0.45, 0.0, 0.85) + wP * bk.b * 0.25, wD = rest - min(rest, wK);
  float trocken = smoothstep(0.50, 0.74, macro + (fl - 0.5) * 0.25 + kuppe * 0.22 - mulde * 0.25 - rinne * 0.3);
  vec3 wiese = lum * mix(vec3(0.35, 0.40, 0.135), vec3(0.54, 0.47, 0.24), trocken);   // satte und trockene Stellen
  // Je Bildpunkt gilt genau eine Bodenart. Nah entscheidet die Höhe (Steine schauen aus der Erde, Erde liegt in den Fugen), fern wird nach Gewicht gewürfelt
  vec2 bp = vWPos.xz, bx = dFdx(bp), by = dFdy(bp); float ff = max(dot(bx, bx), dot(by, by)) * uMip.y * uMip.y, typ = 9.0, best = -1e9, schaerfe = mix(4.0, 1.0, smoothstep(8.0, 40.0, abst));
  float bt[ 6 ] = float[ 6 ](8.0, 9.0, 14.0, 18.0, 10.0, 17.0), bw[ 6 ] = float[ 6 ](wG, wD, wK, wF, wS, wP);
  for (int i = 0; i < 6; i++) { if (bw[i] < 0.03) continue; float s = surfScale(bt[i]), h = abst < 40.0 ? textureLod(surfA, vec3((bp * s + versatz), bt[i]), clamp(11.0 + 0.5 * log2(ff * s * s + 1e-12), 0.0, 9.0)).a : 0.5, u = clamp(fract(sWurf + float(i) * 0.618), 0.02, 0.98), p = (log(bw[i]) + (h - 0.5) * 3.2) * schaerfe${Q >= 1 ? ' - log(-log(u))' : ''}; if (p > best) { best = p; typ = bt[i]; } }
  float istG = typ == 8.0 ? 1.0 : 0.0, istS = typ == 10.0 ? 1.0 : 0.0, istP = typ == 17.0 ? 1.0 : 0.0, s = surfScale(typ);
  vec3 grund = typ == 8.0 ? mix(vc * 0.7, wiese, 0.7) : typ == 14.0 ? mix(vc, vec3(lum) * 0.62, 0.5) : typ == 17.0 ? vc * (0.5 + vmx * 0.9) : vc; float relief = typ == 8.0 ? 1.15 : typ == 17.0 ? 1.1 : typ == 10.0 ? 0.75 : 1.5;
  vec2 p2 = mat2(0.94, 0.34, -0.34, 0.94) * bp * s * 0.19 + 0.37 + versatz; vec4 a2 = entpackt(texture(surfA, vec3(p2, typ), uMip.x)), A; vec2 tn;
  if (w3 < far) { A = a2; tn = texture(surfB, vec3(p2, typ), uMip.x).rg; }   // weit weg: größerer Maßstab gegen sichtbare Wiederholung
  else { vec2 uv = bp * s + versatz, dx = bx * s * uMip.y, dy = by * s * uMip.y;
    ${tiefe ? `float rel = stB[int(typ + 0.5)].w * nah; if (rel > 0.0015) { float vn = max(dot(blick, n), 0.22), ln = dot(sonne, n); hinein(typ, uv, blick.xz / vn * rel * s, ln > 0.02 ? sonne.xz / max(ln, 0.16) * rel * s : vec2(99.0), clamp(10.0 + 0.5 * log2(ff * s * s + 1e-12), 0.0, 9.0), nah); }` : ''}
    A = entpackt(textureGrad(surfA, vec3(uv, typ), dx, dy)); tn = textureGrad(surfB, vec3(uv, typ), dx, dy).rg; A.rgb *= mix(1.0, dot(a2.rgb, vec3(0.33333)), 0.5); }
  vec3 Ns = vec3((tn * 2.0 - 1.0) * relief, 0.0); sRough = clamp(surfRauh(typ, A), 0.3, 1.0);
  { vec3 b = mix(grund, surfMean(typ), typ == 8.0 ? mix(surfAbs(typ), 0.15, far) : surfAbs(typ)), tc = A.rgb; tc *= mix(1.0, clamp(0.55 + dot(tc, vec3(0.33333)) * 0.5, 0.0, 1.1), 0.6); col = mix(b * tc, tc, festAnteil(typ, A)); }
  col *= 1.0 - 0.45 * smoothstep(0.42, 0.12, A.a) * (1.0 - far);   // tief im Relief kommt weniger Licht an
  // Mulden schattiger und feuchter, Kuppen ausgeblichen; auf Entfernung Grasbüschel und Flecken statt einer glatten Fläche
  col *= 1.0 - (0.30 + 0.24 * istG) * wG * (1.0 - 0.5 * far);   // zwischen den Halmen kommt wenig Licht an
  col *= 1.0 - 0.30 * mulde - 0.14 * rinne + 0.10 * kuppe;
  { float bu = smoothstep(0.30, 0.70, fein * 0.55 + fl * 0.45); col *= mix(1.0, mix(0.70, 1.22, bu), far * (1.0 - paved) * 0.85); float fk = rausch(vWPos.xz * 0.0083 + 0.4); col *= mix(vec3(1.0), mix(vec3(0.84, 0.90, 0.80), vec3(1.14, 1.08, 0.98), smoothstep(0.36, 0.64, fk)), 1.0 - paved); }
  // Sandrippeln quer zum Wind
  if (istS > 0.5) { float ph = (vWPos.x * 0.86 + vWPos.z * 0.5) * 34.0 + (fl - 0.5) * 26.0 + (fein - 0.5) * 7.0, st = wS * nahB * smoothstep(0.35, 0.6, macro + (fl - 0.5) * 0.4) * (1.0 - weg) * smoothstep(1.2, 0.5, fwidth(ph)); Ns.xy += vec2(0.86, 0.5) * cos(ph) * 0.26 * st; col *= 1.0 + 0.07 * sin(ph) * st; }
  // Nässe: dunkler Rand, darin spiegelnde Pfützen (sie füllen zuerst die Tiefen des Reliefs)
  float nassK = bk.a * (1.0 - wG * 0.85) * smoothstep(0.93, 0.985, n.y), pf = smoothstep(0.52, 0.68, nassK + (0.5 - A.a) * 0.22);
  col *= 1.0 - 0.42 * smoothstep(0.08, 0.45, nassK); sRough = mix(sRough, 0.55, smoothstep(0.1, 0.5, nassK) * 0.7); col = mix(col, col * 0.32 + vec3(0.010, 0.009, 0.007), pf); sRough = mix(sRough, 0.05, pf); Ns.xy *= 1.0 - pf; sMikro = mix(sMikro, 1.0, pf);
  col *= 1.0 - 0.6 * bk.r;
  sNw = normalize(vec3(n.x + Ns.x, n.y, n.z + Ns.y)); }
  diffuseColor.rgb = col * (0.80 + 0.40 * macro);` : `
  float sT = floor(vSurf + 0.5), fas = floor((vSurf - sT) * 10.0 + 0.5); if (sT < 0.0) sT = 16.0;   // Zehntelstelle: Faserrichtung (maserung.js)
${platten ? `  float drA = 0.0, blech = 0.0; vec3 drC = vec3(0.03, 0.032, 0.036); if (sT == 34.0) {   // bedruckt: Die Eckfarbe nennt den Ort auf dem Gegenstand (druck.js)
    vec3 z = vColor; float k = floor(z.z); drA = druck(z, dFdx(z.xy) * uMip.y, dFdy(z.xy) * uMip.y); vec3 st = ${mode === 'prop' ? 'vStueck' : 'vec3(0.4)'}; sT = k > 4.5 && k < 8.5 ? 2.0 : 16.0; diffuseColor.rgb = k == 4.0 ? vec3(0.74, 0.74, 0.70) : st;
    blech = step(k, 3.5); if (k < 3.5 || k > 9.5) { drC = dot(st, vec3(0.3, 0.59, 0.11)) > 0.27 ? vec3(0.035, 0.045, 0.08) : vec3(0.72, 0.72, 0.69); drA *= 0.45 + 0.55 * smoothstep(0.30, 0.55, rausch(z.xy * 0.37 + fract(z.z) * 9.0)); } else if (k > 4.5) drA *= 0.35 + 0.55 * smoothstep(0.34, 0.6, rausch(z.xy * 0.7 + fract(z.z) * 9.0)); }` : ''}
  if (sT == 5.0) {   // Dachziegel (haus.js): Die Eckfarbe nennt die Pfanne (quer, Reihe) und eine Kennzahl. Jede Spalte greift woanders ins Bild, so wiederholt sich nichts
    vec3 z = diffuseColor.rgb; float einzeln = step(31.5, z.b), kz = z.b - 32.0 * einzeln, alter = floor(kz) / 15.0, sp = floor(z.r), h1 = fract(sin(sp * 12.9898 + 4.1) * 43758.5453), h2 = fract(h1 * 61.7);
    vec2 uv = vec2((floor(h1 * 12.0) + z.r - sp) / 12.0, (z.g + floor(h2 * 8.0)) * 0.125), dx = dFdx(z.rg) * vec2(0.083333, 0.125), dy = dFdy(z.rg) * vec2(0.083333, 0.125);
    vec4 A = entpackt(textureGrad(surfA, vec3(uv, 5.0), dx * uMip.y, dy * uMip.y)); vec2 q = textureGrad(surfB, vec3(uv, 5.0), dx * uMip.y, dy * uMip.y).rg * 2.0 - 1.0;
    if (einzeln > 0.5) q -= textureLod(surfB, vec3(uv, 5.0), 4.0).rg * 2.0 - 1.0;   // die einzelne Pfanne ist schon gewölbt: aus dem Bild nur das Feine
    vec3 p1 = cross(dFdy(vWPos), n), p0 = cross(n, dFdx(vWPos)), tq = p1 * dx.x * 12.0 + p0 * dy.x * 12.0, th = p1 * dx.y * 8.0 + p0 * dy.y * 8.0; float l = max(dot(tq, tq), dot(th, th));
    sNw = l > 0.0 ? normalize(n + (tq * q.x + th * q.y) * inversesqrt(l) * (gl_FrontFacing ? 1.0 : -1.0)) : n; sRough = clamp(surfRauh(5.0, A), 0.5, 1.0);
    vec3 c = surfMean(5.0) * A.rgb; float g = dot(c, vec3(0.3, 0.59, 0.11)), mo = smoothstep(0.48, 0.74, macro) * smoothstep(0.2, 0.6, n.y);
    c = mix(c, g * vec3(1.08, 0.98, 0.86), alter * 0.8) * fract(kz) * 2.0 * mix(vec3(1.0), vec3(0.66, 0.68, 0.60), mo * (0.35 + 0.5 * alter)); diffuseColor.rgb = c * (0.86 + 0.28 * macro);
  } else {
 ${mode === 'liegend' ? ' bool bruch = sT > 29.0; if (bruch) sT = 11.0; vec3 holzC = diffuseColor.rgb;' : ''}
  ${platten ? 'bool lichtpl = sT == 29.0; if (lichtpl) sT = 6.0;' : ''}
  vec2 rt = vSurfRot; mat3 dreh = mat3(rt.x, 0.0, rt.y, 0.0, 1.0, 0.0, -rt.y, 0.0, rt.x);   // Welt -> Achsen des Gebäudes
  vec3 w2 = dreh * vWPos, n2 = dreh * n, k2 = dreh * blick, l2 = dreh * sonne, w3 = w2; vec2 versatz = vec2(0.0); float fleck = 0.0;${platten ? '' : ' float blech = 0.0;'}
  if (sT == 0.0 || sT == 3.0) {   // Putz und Lehm: kein Muster, das sich alle zwei Meter wiederholt; stellenweise ist er abgefallen
    float vz = rausch((w2.xz + w2.y * vec2(0.6, 0.9)) * 0.041 + 0.17) * 11.0, vi = floor(vz) + step(fract(sWurf + 0.618), smoothstep(0.35, 0.65, fract(vz))); versatz = fract(vec2(vi * 0.379, vi * 0.713)); }
  float abn = sT == 16.0 ? fas : 0.0; if (sT == 16.0) fas = 0.0;   // beim Lack ist die Zehntelstelle die Abnutzung: 0 üblich, 1 neu, 2 stark, 3 Schrott, 4 Klarlack (Autos)
  if (fas > 0.5) { if (fas < 1.5) { w3 = w3.yxz; n2 = n2.yxz; k2 = k2.yxz; l2 = l2.yxz; } else if (fas < 2.5) { w3 = w3.xzy; n2 = n2.xzy; k2 = k2.xzy; l2 = l2.xzy; } else { w3 = w3.zyx; n2 = n2.zyx; k2 = k2.zyx; l2 = l2.zyx; } }
  vec4 A; vec3 nl; surfTri(sT, w3, n2, k2, l2, nah, versatz, A, nl, sRough); nl = fas < 0.5 ? nl : fas < 1.5 ? nl.yxz : fas < 2.5 ? nl.xzy : nl.zyx;
  if (sT == 0.0) {   // Putz: überwiegend heil, abgeplatzt nur in Flecken und unten am Sockel
    float fl = rausch((w2.xy + w2.zy) * 0.11 + 0.17), da = smoothstep(0.53, 0.66, fl * 0.75 + macro * 0.32);
    A.rgb = mix(vec3(1.07) + (A.rgb - 1.0) * 0.2, A.rgb, da); vec3 nw = fas < 0.5 ? n2 : fas < 1.5 ? n2.yxz : fas < 2.5 ? n2.xzy : n2.zyx; nl = normalize(mix(nw, nl, 0.3 + 0.7 * da)); }
  sNw = vec3(nl.x * rt.x + nl.z * rt.y, nl.y, -nl.x * rt.y + nl.z * rt.x);
  if (sT == 1.0) {   // Backstein: über Jahrzehnte verrußt, stellenweise ausgewaschen und nachgebessert; nie eine gleichmäßig rote Fläche
    vec2 bv = w2.xy + w2.zy; float a1 = rausch(bv * 0.105 + 0.43), a2 = rausch(vec2(bv.x * 0.31, bv.y * 0.12) + 0.71), g = dot(A.rgb, vec3(0.3333));
    float russ = smoothstep(0.40, 0.70, a1 * 0.6 + a2 * 0.4), hell = smoothstep(0.60, 0.36, a1 * 0.45 + a2 * 0.55); A.rgb = mix(vec3(g), A.rgb, mix(0.80, 0.55, russ)) * mix(0.86, 0.50, russ) * mix(vec3(1.0), vec3(1.10, 1.09, 1.06), hell); sRough = min(1.0, sRough + 0.04 * russ); }
  vec3 tintAlt = diffuseColor.rgb;
  if (sT == 16.0) {   // Lack: Abplatzer mit Rost, blanke Kratzer, Rostfahnen; oben ausgeblichen und staubig, unten am stärksten mitgenommen
    float hb = vWPos.y - texture2D(gndTex, vWPos.xz / (2.0 * gndHalf) + 0.5).r, M = A.a, fl = rausch((w2.xy + w2.zy) * 0.23 + 0.37), klar = step(3.5, abn), ab = klar > 0.5 ? 0.0 : abn < 0.5 ? 0.34 : abn < 1.5 ? 0.0 : abn < 2.5 ? 0.66 : 0.95;
    ab = clamp(ab * (0.45 + 1.25 * smoothstep(0.30, 0.68, fl * 0.7 + macro * 0.3)) + step(0.01, ab) * 0.22 * smoothstep(0.5, 0.0, hb) * step(-0.6, hb), 0.0, 1.0) * uWetter;
    float sw = mix(1.08, 0.36, ab), cp = smoothstep(sw - 0.03, sw + 0.05, M), frei = smoothstep(0.30, 0.12, M), wand = smoothstep(0.75, 0.3, n.y), fa, sz; { vec2 q = clamp(1.02 - A.gb / max(A.r, 0.05), 0.0, 1.0); fa = q.x * 1.4 * frei * wand * min(ab * 1.6, 1.0); sz = max(q.y - 0.04, 0.0) * frei * ab; } vec3 lk = ${platten ? 'mix(diffuseColor.rgb, drC, drA)' : 'diffuseColor.rgb'} * mix(1.0, 0.80, uWetter * step(0.01, ab)) * mix(0.86, A.r, frei) * (1.0 - sz);
    float oben = smoothstep(0.4, 0.95, n.y) * uWetter, gr = dot(lk, vec3(0.3, 0.59, 0.11)); lk = mix(lk, vec3(gr) * 1.08 + 0.008, 0.08 + 0.20 * oben); lk = mix(lk, vec3(0.150, 0.128, 0.100), oben * step(0.01, ab) * (0.08 + 0.34 * smoothstep(0.35, 0.65, rausch(w2.xz * 0.61))));
    lk = mix(lk, vec3(0.150, 0.074, 0.036), fa * 0.85); vec3 rst = A.rgb;
    if (abn > 1.5) {   // stark mitgenommen: dieselbe Zeichnung noch einmal fünfmal so groß. Handgroße Rostflächen und meterlange Fahnen sieht man auch von weitem
      vec2 g2 = (abs(n2.x) > abs(n2.z) ? w2.zy : w2.xy) * 0.083 + 0.31 + versatz; vec4 A2 = entpackt(texture(surfA, vec3(g2, 16.0), uMip.x)); float f1 = rausch((w2.xy + w2.zy) * 2.3 + w2.y), s2 = mix(1.0, 0.44, ab), c2 = smoothstep(s2 - 0.03, s2 + 0.03, A2.a + (f1 - 0.5) * 0.42) * step(0.10, A2.a), fr2 = smoothstep(0.30, 0.12, A2.a);
      lk = mix(lk, vec3(0.165, 0.086, 0.044), clamp(1.0 - A2.g / max(A2.r, 0.05), 0.0, 1.0) * 1.4 * fr2 * wand * ab * 0.75); rst = mix(rst, mix(vec3(0.120, 0.052, 0.028), vec3(0.270, 0.125, 0.055), smoothstep(0.36, 0.62, f1)), c2 * (1.0 - cp)); cp = max(cp, c2); }
    diffuseColor.rgb = vec3(1.0); A = vec4(mix(lk, rst, cp), 0.0); sRough = mix(0.40 + 0.22 * ab + 0.25 * oben + 0.2 * fa, 0.86, cp); nl = normalize(mix(n2, nl, cp));
    if (klar > 0.5) {   // Autolack unter Klarlack: spiegelt scharf, wo er sauber ist. Obenauf liegt Staub mit eingetrockneten Regentropfen, unten Spritzdreck von der Straße
      vec2 su = abs(n2.x) > abs(n2.z) ? w2.zy : w2.xy; float s1 = rausch(w2.xz * 0.83 + 0.2), s2 = rausch(w2.xz * 7.3), s3 = rausch(su * vec2(5.1, 3.7)), lauf = rausch(vec2(su.x * 3.9, su.y * 0.22)),
      s4 = rausch(w2.xz * 23.0), s5 = rausch(w2.xz * 61.0), korn = clamp(0.5 + (s2 - 0.5) * 0.9 + (s4 - 0.5) * 1.5 + (s5 - 0.5) * 1.3, 0.0, 1.0); float st = uWetter * (oben * (0.05 + 0.26 * korn * (0.35 + 0.65 * smoothstep(0.30, 0.70, s1))) + wand * 0.10 * smoothstep(0.42, 0.72, lauf)), sp = uWetter * step(-0.6, hb) * smoothstep(0.62, 0.08, hb + (s3 - 0.5) * 0.55 + (s1 - 0.5) * 0.3) * wand * 0.72;
      vec3 bl = pow(max(${platten ? 'mix(tintAlt, drC, drA)' : 'tintAlt'}, 0.0), vec3(1.4)); A.rgb = mix(mix(bl * (0.97 + 0.06 * s1), vec3(0.205, 0.178, 0.140), st), vec3(0.128, 0.103, 0.074) * (0.75 + 0.5 * s3), sp); sRough = clamp(0.11 + 0.75 * st + 0.8 * sp, 0.11, 0.95); nl = n2; }
    if (blech > 0.5 && klar < 0.5) { vec2 dp = (abs(n2.x) > abs(n2.z) ? w2.zy : w2.xy) * vec2(0.17, 0.12) + versatz; float d0 = rausch(dp); vec2 dg = vec2(rausch(dp + vec2(0.012, 0.0)) - d0, rausch(dp + vec2(0.0, 0.012)) - d0) * 1.5; nl = normalize(nl + (abs(n2.x) > abs(n2.z) ? vec3(0.0, dg.y, dg.x) : vec3(dg.x, dg.y, 0.0))); } }   // Beulen im dünnen Blech
  vec3 tintC = A.rgb;
  diffuseColor.rgb = mix(mix(diffuseColor.rgb, surfMean(sT), surfAbs(sT)) * tintC, tintC, festAnteil(sT, A)) * (0.84 + 0.32 * macro);
  ${platten ? 'if (sT == 2.0) diffuseColor.rgb = mix(diffuseColor.rgb, drC, drA);' : ''}
  if (sT == 25.0) {   // gebrannter Ton: Brandflecken, Kalkausblühungen, feine Drehrillen, unten Erde; an Dachteilen stellenweise Moos und Ruß
    float gl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), mo = smoothstep(0.5, 0.75, macro) * max(n.y, 0.0), t1 = rausch(w2.xz * 1.9 + w2.y * vec2(0.9, 1.3)), t2 = rausch((w2.xy + w2.zy) * 7.3), t3 = rausch(vec2((w2.x + w2.z) * 0.9, w2.y * 21.0)), kalk = smoothstep(0.50, 0.80, t1 * 0.6 + t2 * 0.4) * (1.0 - abs(n.y));
    diffuseColor.rgb = mix(vec3(gl), diffuseColor.rgb, 0.74 - 0.2 * mo) * mix(vec3(0.95), vec3(0.66, 0.70, 0.58), mo) * (0.66 + 0.5 * t1 + 0.22 * t2) * (0.93 + 0.14 * t3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.26, 0.21), kalk * 0.34);
    sRough = 0.93; sNw = normalize(sNw + vec3(0.0, (t3 - 0.5) * 0.55 * (1.0 - abs(n.y)), 0.0) + (t2 - 0.5) * 0.12); }
  if (sT == 7.0) { float mo = smoothstep(0.62, 0.86, n.y + (macro - 0.5) * 0.9 + (A.r - 1.0) * 0.125) * uMoos; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.052, 0.068, 0.022) * (0.6 + A.g * 0.5), mo * 0.85); }   // Fels: oben bemoost
  sRough = clamp(sRough + (macro - 0.5) * 0.12, 0.04, 1.0);
  sMetal = surfMetal(sT);
  ${mode === 'liegend' ? `if (bruch) {   // frisch gerissenes Holz: helle Fasern in Längsrichtung, dazwischen dunklere Risse
    float f1 = rausch(vec2(vWPos.x * 2.3 + vWPos.z * 1.1, vWPos.y * 0.16)), f2 = rausch(vec2(vWPos.z * 5.1 - vWPos.x * 3.7, vWPos.y * 0.3 + 0.4));
    float f3 = rausch(vec2((vWPos.x + vWPos.z * 0.7) * 11.0, vWPos.y * 0.7)); diffuseColor.rgb = holzC * (0.5 + 0.9 * f1) * mix(0.5, 1.1, smoothstep(0.36, 0.58, f2)) * mix(0.66, 1.14, smoothstep(0.38, 0.6, f3)); sRough = 0.86; sMetal = 0.0; sNw = normalize(n + vec3((f2 - 0.5) * 0.7, 0.0, (f1 - 0.5) * 0.7)); }
  sNw = normalize(mat3(modelMatrix) * sNw); if (false)` : ''}
  { // Verwitterung: Spritzschmutz am Sockel, senkrechte Regenspuren, Staub auf waagerechten Flächen
    float hg = vWPos.y - texture2D(gndTex, vWPos.xz / (2.0 * gndHalf) + 0.5).r, wall = smoothstep(0.75, 0.35, abs(n.y));
    float ax = smoothstep(0.35, 0.65, n.x * n.x / max(n.x * n.x + n.z * n.z, 1e-4));   // Seite x oder z, weich überblendet (runde Flächen: keine verzerrten Schlieren)
    vec2 vH = (ax > fract(sWurf + 0.382) ? vWPos.zy : vWPos.xy); float ns = rausch(vH * 0.31), st = rausch(vec2(vH.x * 0.55, vH.y * 0.035 + 0.2));
    float grime = wall * smoothstep(0.95, 0.0, hg + (ns - 0.5) * 1.3) * 0.62 * step(-0.6, hg) * max(uWetter, 0.1), run = wall * smoothstep(0.52, 0.78, st) * 0.34 * (1.0 - sMetal) * uWetter;
    vec3 dirtC = vec3(0.105, 0.086, 0.062);
    diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - run), dirtC * (0.7 + 0.6 * ns), grime);
    sRough = mix(sRough, 0.96, grime); sMetal *= 1.0 - grime; }
  ${platten ? `if (lichtpl) {   // Lichtplatte: Kunststoff mit Glasfasern, vergilbt, mit Algen und Schmutz, der sich längs des Gefälles abgesetzt hat. Von innen sieht man das Tageslicht hindurch
    float sch = rausch(vec2(w2.x * 1.3, w2.z * 0.06 + 0.3)), al = smoothstep(0.42, 0.78, rausch(w2.xz * 0.27) * 0.55 + sch * 0.55); vec3 pl = mix(vec3(0.70, 0.71, 0.60), vec3(0.22, 0.23, 0.13), al * 0.8) * (0.9 + 0.2 * rausch(w2.xz * 2.1));
    diffuseColor.rgb = pl * 0.7; sRough = 0.55; sMetal = 0.0; sDurch = pl * pl * 0.5; }` : ''}
  }`}
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(sNw, 0.0)).xyz);');
    if (platten) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
if (sDurch.g > 0.0) {   // Licht von der anderen Seite: Sonne, wo sie hinscheint, und Himmel, wenn man selbst im Dunkeln steht
  vec3 hd = RECIPROCAL_PI * directionalLights[0].color * sonnenAnteil * max(-dot(geometryNormal, directionalLights[0].direction), 0.0);
  #ifdef INDIREKT
  hd += (1.0 - smoothstep(0.35, 0.9, dot(giA, vec3(0.2126, 0.7152, 0.0722)) / max(uGiH.w, 1e-4))) * uGiH.w * vec3(0.88, 1.0, 1.14);
  #endif
  reflectedLight.directDiffuse += sDurch * hd;
}
#endif`);
  };
  material.customProgramCacheKey = () => 'surf32-' + mode;
  material.needsUpdate = true;
  return material;
}

/** Abwärtskompatibel: alter Name des Atlas (wird nirgends mehr als 2D-Textur gebraucht) */
export function surfaceAtlas() { return surfaceTextures(G.settings.quality >= 2).a; }
