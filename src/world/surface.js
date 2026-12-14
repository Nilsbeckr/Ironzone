import * as THREE from 'three';
import { MAT } from './physics.js';
import { G } from '../core/context.js';

// Prozedurale PBR-Oberflächen: je Oberfläche eine kachelbare 512er-Textur mit
//   A: Farbton (Multiplikator auf die Grundfarbe, oder – über die Maske im Alphakanal – eine feste Farbe, z. B. Mörtel, Rost, Moos)
//   B: Normale (xy, aus dem Höhenrelief), Rauheit, Höhe
// Beide liegen als Textur-Stapel (sampler2DArray) vor, werden in Weltkoordinaten triplanar projiziert (gedrehte Gebäude: im
// Gebäude-Koordinatensystem) und in das Standardmaterial von three.js eingebaut (Albedo, Normale, Rauheit, Metall).
export const SURF = { plaster: 0, brick: 1, planks: 2, adobe: 3, concrete: 4, roof: 5, corrugated: 6, rock: 7, grass: 8, dirt: 9, sand: 10, bark: 11, leaves: 12, cloth: 13, gravel: 14, paving: 15, paint: 16, asphalt: 17, forest: 18, steel: 19 };
const LAYERS = 20;
// Weltmaß einer Kachel in Metern, Relieftiefe in Metern, Grundrauheit, Metallanteil
const SIZE = [1.7, 1.2, 1.8, 2.0, 2.7, 2.5, 2.7, 3.0, 2.0, 3.0, 1.5, 1.4, 1.5, 0.9, 2.0, 2.0, 2.5, 3.0, 3.15, 1.5];
// Foto-Texturen (Poly Haven, CC0 – siehe assets/textures/QUELLEN.md): Farbe, Normale, Rauheit je Oberfläche. Fehlt eine Datei, wird die
// Oberfläche wie bisher berechnet. ABS = wie stark die echte Farbe des Fotos die gemalte Grundfarbe der Karte ersetzt (0 = nur Struktur).
const PHOTO = { 0: 'plaster', 1: 'brick', 2: 'planks', 3: 'adobe', 4: 'concrete', 5: 'roof', 6: 'corrugated', 7: 'rock', 8: 'grass', 9: 'dirt', 10: 'sand', 11: 'bark', 14: 'gravel', 15: 'paving', 17: 'asphalt', 18: 'forest' };
const ABS = [0.12, 0.6, 0.5, 0.3, 0.5, 0.78, 0.0, 0.6, 0.22, 0.5, 0.3, 0.85, 0, 0, 0.6, 0.7, 0, 0.7, 0.7, 0];
const NORM_K = [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.8, 1.0, 1.0, 1.0, 1.2, 1, 1, 1.0, 1.0, 1, 1.0, 1.0, 1];
const MEAN = Array.from({ length: 20 }, () => [1, 1, 1]);
const DEPTH = [0.004, 0.011, 0.007, 0.012, 0.0035, 0.035, 0.035, 0.07, 0.03, 0.035, 0.012, 0.022, 0.02, 0.004, 0.022, 0.022, 0.0009, 0.005, 0.025, 0.0006];
const ROUGH = [0.93, 0.88, 0.8, 0.96, 0.9, 0.8, 0.5, 0.9, 0.96, 0.97, 0.9, 0.95, 0.85, 0.98, 0.9, 0.85, 0.42, 0.9, 1.0, 0.36];
const METAL = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.9];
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
      case SURF.leaves: { H[i] = a * 0.62 + b * 0.38; break; }   // reine Rauschschicht: Quelle der großräumigen Variation im Shader
      case SURF.cloth: {
        const k = 44, wx = Math.sin(u * Math.PI * 2 * k), wy = Math.sin(v * Math.PI * 2 * k), over = (Math.floor(u * k * 2) + Math.floor(v * k * 2)) % 2;
        H[i] = 0.5 + (over ? wx : wy) * 0.28 + (a - 0.5) * 0.5 + (w - 0.5) * 0.1;
        mul(i, 0.86 + (over ? 0.06 : -0.06) + (a - 0.5) * 0.3 + (c - 0.5) * 0.15 + (w - 0.5) * 0.1);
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
      default: break;
    }
  }
  // Striche: Halme, Nadeln, Strohfasern, Kratzer
  if (id === SURF.grass) strokes(26000, 9, (i, v, t) => { H[i] += 0.12 * (1 - t); const k = 0.86 + v * 0.34; C[0][i] *= k * (1 + (v > 0.8 ? 0.25 : 0)); C[1][i] *= k; C[2][i] *= k * 0.92; });
  if (id === SURF.forest) { strokes(15000, 12, (i, v) => { H[i] += 0.14; const k = 0.7 + v * 0.6; C[0][i] *= k * 1.12; C[1][i] *= k * 0.95; C[2][i] *= k * 0.7; }); strokes(260, 60, (i) => { H[i] += 0.35; C[0][i] *= 0.6; C[1][i] *= 0.55; C[2][i] *= 0.5; }); }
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
  for (const [id, name] of Object.entries(PHOTO)) for (const suf of ['diff', 'nor', 'rough']) jobs.push(load(+id, name, suf));
  IMGS = { imgs, promise: Promise.all(jobs) };
  return IMGS.promise;
}

let TEX = null;
/** Textur-Stapel erzeugen (einmalig). hi = 1024er-Auflösung (sonst 512) */
export function surfaceTextures(hi = true) {
  if (TEX) return TEX;
  const imgs = IMGS ? IMGS.imgs : {}, photo = (id) => imgs[id] && imgs[id].diff && imgs[id].nor && imgs[id].rough;
  const NA = hi && Object.keys(PHOTO).some((id) => photo(id)) ? 1024 : N, up = NA / N;
  const A = new Uint8Array(NA * NA * 4 * LAYERS), Bt = new Uint8Array(NA * NA * 4 * LAYERS);
  const cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  const cv = document.createElement('canvas'); cv.width = cv.height = NA; const cx = cv.getContext('2d', { willReadFrequently: true });
  const pixels = (im) => { cx.drawImage(im, 0, 0, NA, NA); return cx.getImageData(0, 0, NA, NA).data; };
  const lin = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  for (let id = 0; id < LAYERS; id++) {
    const o = id * NA * NA * 4;
    if (photo(id)) {
      // Farbe: als Abweichung vom Mittelwert speichern (der Mittelwert selbst geht als Tabelle in den Shader)
      let d = pixels(imgs[id].diff), mr = 0, mg = 0, mb = 0;
      for (let i = 0; i < d.length; i += 4) { mr += lin[d[i]]; mg += lin[d[i + 1]]; mb += lin[d[i + 2]]; }
      const n = NA * NA; mr /= n; mg /= n; mb /= n; MEAN[id] = [mr, mg, mb];
      // (Bildzeile 0 ist oben; im Stapel liegt v = 0 unten -> Zeilen spiegeln, dann stimmt auch die Normal-Map im OpenGL-Format)
      for (let y = 0; y < NA; y++) for (let x = 0; x < NA; x++) { const i = ((NA - 1 - y) * NA + x) * 4, j = o + (y * NA + x) * 4; A[j] = cl(lin[d[i]] / mr * 127.5); A[j + 1] = cl(lin[d[i + 1]] / mg * 127.5); A[j + 2] = cl(lin[d[i + 2]] / mb * 127.5); A[j + 3] = 0; }
      d = pixels(imgs[id].nor); const k = NORM_K[id] * SIZE[id] / SIZE[id];
      for (let y = 0; y < NA; y++) for (let x = 0; x < NA; x++) { const i = ((NA - 1 - y) * NA + x) * 4, j = o + (y * NA + x) * 4; Bt[j] = cl(127.5 + (d[i] - 127.5) * k); Bt[j + 1] = cl(127.5 + (d[i + 1] - 127.5) * k); Bt[j + 3] = 128; }
      d = pixels(imgs[id].rough);
      for (let y = 0; y < NA; y++) for (let x = 0; x < NA; x++) { const i = ((NA - 1 - y) * NA + x) * 4, j = o + (y * NA + x) * 4; Bt[j + 2] = d[i]; }
      continue;
    }
    // berechnete Oberfläche (512), bei Bedarf auf die Stapelgröße vergrößert
    const t = tile(id), k = DEPTH[id] / (SIZE[id] / N) * 0.5;
    const nx = new Float32Array(N * N), ny = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { nx[y * N + x] = t.H[y * N + ((x + 1) & M)] - t.H[y * N + ((x - 1) & M)]; ny[y * N + x] = t.H[((y + 1) & M) * N + x] - t.H[((y - 1) & M) * N + x]; }
    for (let y = 0; y < NA; y++) for (let x = 0; x < NA; x++) {
      const fx = x / up, fy = y / up, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const i00 = (y0 & M) * N + (x0 & M), i10 = (y0 & M) * N + ((x0 + 1) & M), i01 = ((y0 + 1) & M) * N + (x0 & M), i11 = ((y0 + 1) & M) * N + ((x0 + 1) & M);
      const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
      const S = (arr) => arr[i00] * w00 + arr[i10] * w10 + arr[i01] * w01 + arr[i11] * w11;
      const j = o + (y * NA + x) * 4;
      A[j] = cl(S(t.C[0]) * 127.5); A[j + 1] = cl(S(t.C[1]) * 127.5); A[j + 2] = cl(S(t.C[2]) * 127.5); A[j + 3] = cl(S(t.K) * 255);
      Bt[j] = cl(127.5 - S(nx) * k * 127.5); Bt[j + 1] = cl(127.5 - S(ny) * k * 127.5); Bt[j + 2] = cl(S(t.R) * 255); Bt[j + 3] = cl(S(t.H) * 255);
    }
  }
  const mk = (data) => {
    const tx = new THREE.DataArrayTexture(data, NA, NA, LAYERS);
    tx.format = THREE.RGBAFormat; tx.type = THREE.UnsignedByteType; tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
    tx.minFilter = THREE.LinearMipmapLinearFilter; tx.magFilter = THREE.LinearFilter; tx.generateMipmaps = true; tx.anisotropy = G.settings.quality >= 3 ? 8 : 4;
    tx.colorSpace = THREE.NoColorSpace; tx.needsUpdate = true;
    return tx;
  };
  TEX = { a: mk(A), b: mk(Bt) };
  return TEX;
}

/** Geländehöhe als Textur: Wände, Kisten und Mauern wissen damit, wie hoch sie über dem Boden sind (Schmutz am Sockel) */
const GROUND = { tex: { value: null }, half: { value: 100 } };
export function setGroundMap(T) {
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
  if (mat === MAT.stone) return SURF.rock;
  if (mat === MAT.wood) return SURF.planks;
  if (mat === MAT.sheet) return SURF.corrugated;
  if (mat === MAT.metal) return SURF.steel;
  if (mat === MAT.dirt) return SURF.cloth;
  if (mat === MAT.ground) return SURF.dirt;
  if (mat === MAT.sand) return SURF.sand;
  if (mat === MAT.foliage) return SURF.cloth;
  return SURF.paint;
}

const lut = (name, arr, f = (v) => v) => `float ${name}(float t){ ${arr.map((s, i) => `if (t < ${i}.5) return ${f(s).toFixed(4)};`).join(' ')} return ${f(arr[0]).toFixed(4)}; }`;
const surfGLSL = () => `
uniform sampler2DArray surfA; uniform sampler2DArray surfB; uniform sampler2D gndTex; uniform float gndHalf;
varying float vSurf; varying vec3 vWPos; varying vec3 vWNrm; varying vec2 vSurfRot;
${lut('surfScale', SIZE, (s) => 1 / s)}
${lut('surfMetal', METAL)}
${lut('surfAbs', ABS)}
vec3 surfMean(float t){ ${MEAN.map((c, i) => `if (t < ${i}.5) return vec3(${c.map((v) => v.toFixed(4)).join(', ')});`).join(' ')} return vec3(1.0); }
/** triplanare Abtastung einer Oberfläche: Farbe (rgb, Maske), Weltnormale, Rauheit */
void surfTri(float t, vec3 w, vec3 n, out vec4 A, out vec3 nrm, out float rough) {
  vec3 b = pow(abs(n), vec3(6.0)); b /= (b.x + b.y + b.z + 1e-5);
  float s = surfScale(t), ws = 0.0;
  vec3 dx = dFdx(w) * s, dy = dFdy(w) * s;
  A = vec4(0.0); rough = 0.0; nrm = vec3(0.0);
  if (b.x > 0.06) { vec3 uv = vec3(w.zy * s, t); vec4 a = textureGrad(surfA, uv, dx.zy, dy.zy), q = textureGrad(surfB, uv, dx.zy, dy.zy); vec2 tn = q.rg * 2.0 - 1.0;
    A += a * b.x; rough += q.b * b.x; nrm += vec3(n.x, n.y + tn.y, n.z + tn.x) * b.x; ws += b.x; }
  if (b.y > 0.06) { vec3 uv = vec3(w.xz * s, t); vec4 a = textureGrad(surfA, uv, dx.xz, dy.xz), q = textureGrad(surfB, uv, dx.xz, dy.xz); vec2 tn = q.rg * 2.0 - 1.0;
    A += a * b.y; rough += q.b * b.y; nrm += vec3(n.x + tn.x, n.y, n.z + tn.y) * b.y; ws += b.y; }
  if (b.z > 0.06) { vec3 uv = vec3(w.xy * s, t); vec4 a = textureGrad(surfA, uv, dx.xy, dy.xy), q = textureGrad(surfB, uv, dx.xy, dy.xy); vec2 tn = q.rg * 2.0 - 1.0;
    A += a * b.z; rough += q.b * b.z; nrm += vec3(n.x + tn.x, n.y + tn.y, n.z) * b.z; ws += b.z; }
  A /= ws; rough /= ws; nrm = normalize(nrm);
}
/** Abtastung von oben (Gelände), zwei Maßstäbe gegen sichtbare Wiederholung */
void surfTop(float t, vec2 p, float far, out vec4 A, out vec2 tn, out float rough) {
  float s = surfScale(t);
  vec4 a = texture(surfA, vec3(p * s, t)), q = texture(surfB, vec3(p * s, t));
  vec4 a2 = texture(surfA, vec3(p * s * 0.19 + 0.37, t)), q2 = texture(surfB, vec3(p * s * 0.19 + 0.37, t));
  A = mix(a, a2, far);
  A.rgb *= mix(1.0, dot(a2.rgb, vec3(0.6667)), 0.5 * (1.0 - far));   // grobe Helligkeitsflecken auch in der Nähe (ohne Farbstich)
  tn = mix(q.rg, q2.rg, far) * 2.0 - 1.0; rough = mix(q.b, q2.b, far);
}`;

/** Oberflächen in ein MeshStandardMaterial einbauen.
 *  mode 'attr' = Oberfläche + Drehung je Eckpunkt (Attribute surf, surfYaw), 'inst' = je Instanz (isurf, Drehung aus der Instanzmatrix),
 *  'const<n>' = feste Oberfläche n (z. B. Baumrinde), 'terrain' = aus Vertexfarbe und Hangneigung abgeleitet (Gras, Erde, Sand, Fels) */
export function applySurface(material, mode = 'attr') {
  const tex = surfaceTextures(G.settings.quality >= 2);
  material.onBeforeCompile = (sh) => {
    sh.uniforms.gndTex = GROUND.tex; sh.uniforms.gndHalf = GROUND.half; sh.uniforms.surfA = { value: tex.a }; sh.uniforms.surfB = { value: tex.b };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
${mode === 'attr' ? 'attribute float surf; attribute float surfYaw;' : mode === 'inst' ? 'attribute float isurf;' : ''}
varying float vSurf; varying vec3 vWPos; varying vec3 vWNrm; varying vec2 vSurfRot;`)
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
  ${mode === 'attr' ? 'vSurf = surf; vSurfRot = vec2(cos(surfYaw), sin(surfYaw));' : mode === 'inst' ? 'vSurf = isurf;' : mode.startsWith('const') ? `vSurf = ${(+mode.slice(5)).toFixed(1)};` : 'vSurf = 0.0;'} }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${surfGLSL()}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 sNw; float sRough; float sMetal = 0.0;
{ vec3 n = normalize(vWNrm);
  // großräumige Helligkeits-/Schmutzvariation (Rauschen aus der Putz-Kachel)
  vec2 mp = vWPos.xz + vWPos.y * vec2(0.37, 0.61);
  float macro = texture(surfB, vec3(mp * 0.019, 12.0)).a * 0.6 + texture(surfB, vec3(mp.yx * 0.083 + 0.3, 12.0)).a * 0.4;
${mode === 'terrain' ? `
  // Gelände: Gras/Erde/Sand aus der Vertexfarbe, Fels an steilen Hängen
  vec3 vc = diffuseColor.rgb;
  float green = clamp((vc.g - max(vc.r, vc.b)) * 6.0 + (macro - 0.5) * 0.3, 0.0, 1.0);
  float sandy = clamp((vc.r - vc.b) * 3.0 - 0.6, 0.0, 1.0) * (1.0 - green);
  float rock = smoothstep(0.80, 0.60, n.y + (macro - 0.5) * 0.12);
  // graue (ungesättigte) Flächen sind befestigt: Asphalt/Beton (Hafen, Straßen, Flugfeld)
  float vmx = max(vc.r, max(vc.g, vc.b)), vmn = min(vc.r, min(vc.g, vc.b));
  float paved = smoothstep(0.2, 0.09, (vmx - vmn) / max(vmx, 1e-3)) * (1.0 - green) * (1.0 - sandy);
  float far = smoothstep(14.0, 70.0, length(vWPos - cameraPosition));
  vec4 A, a1; vec2 tn, t1; float r1;
  // Grundfarben der Karten sind kräftig gemalt: auf natürliche Albedo abdunkeln und leicht entsättigen
  float lum = dot(vc, vec3(0.3, 0.59, 0.11));
  vc = mix(vec3(lum), vc, 0.70) * 0.64;
  if (green < 0.985) surfTop(9.0, vWPos.xz, far, A, tn, sRough); else { A = vec4(0.5); tn = vec2(0.0); sRough = 0.95; }   // unter geschlossener Wiese keine Erde abtasten
  vec3 base = mix(vc, surfMean(9.0), surfAbs(9.0));
  if (sandy > 0.01) { surfTop(10.0, vWPos.xz, far, a1, t1, r1); A = mix(A, a1, sandy); tn = mix(tn, t1, sandy); sRough = mix(sRough, r1, sandy); base = mix(base, mix(vc, surfMean(10.0), surfAbs(10.0)), sandy); }
  if (paved > 0.01) { surfTop(17.0, vWPos.xz, far, a1, t1, r1); A = mix(A, a1, paved); tn = mix(tn, t1, paved); sRough = mix(sRough, r1, paved); base = mix(base, mix(vc, surfMean(17.0) * (0.5 + vmx * 1.6), 0.4), paved); }
  if (green > 0.01) { surfTop(8.0, vWPos.xz, far, a1, t1, r1); A = mix(A, a1, green); tn = mix(tn, t1, green); sRough = mix(sRough, r1, green); base = mix(base, mix(vc, surfMean(8.0), surfAbs(8.0)), green); }
  sNw = normalize(vec3(n.x + tn.x, n.y, n.z + tn.y));
  vec3 tintC = A.rgb * 2.0;
  vec3 col = mix(base * tintC, tintC, A.a);
  if (rock > 0.01) { vec4 ra; vec3 rn; float rr; surfTri(7.0, vWPos, n, ra, rn, rr);
    vec3 rc = mix(mix(vec3(lum), vc, 0.35) * 0.9, surfMean(7.0), surfAbs(7.0)) * ra.rgb * 2.0; rc = mix(rc, ra.rgb * 2.0, ra.a);
    col = mix(col, rc, rock); sNw = normalize(mix(sNw, rn, rock)); sRough = mix(sRough, rr, rock); }
  diffuseColor.rgb = col * (0.80 + 0.40 * macro);` : `
  float sT = floor(vSurf + 0.5); if (sT < 0.0) sT = 16.0;
  vec2 rt = vSurfRot;
  vec3 w2 = vec3(vWPos.x * rt.x - vWPos.z * rt.y, vWPos.y, vWPos.x * rt.y + vWPos.z * rt.x);
  vec3 n2 = vec3(n.x * rt.x - n.z * rt.y, n.y, n.x * rt.y + n.z * rt.x);
  vec4 A; vec3 nl; surfTri(sT, w2, n2, A, nl, sRough);
  sNw = vec3(nl.x * rt.x + nl.z * rt.y, nl.y, -nl.x * rt.y + nl.z * rt.x);
  vec3 tintC = A.rgb * 2.0;
  diffuseColor.rgb = mix(mix(diffuseColor.rgb, surfMean(sT), surfAbs(sT)) * tintC, tintC, A.a) * (0.84 + 0.32 * macro);
  sRough = clamp(sRough + (macro - 0.5) * 0.12, 0.04, 1.0);
  sMetal = surfMetal(sT);
  { // Verwitterung: Spritzschmutz am Sockel, senkrechte Regenspuren, Staub auf waagerechten Flächen
    float hg = vWPos.y - texture2D(gndTex, vWPos.xz / (2.0 * gndHalf) + 0.5).r, wall = smoothstep(0.75, 0.35, abs(n.y));
    float ns = texture(surfB, vec3(vec2(dot(vWPos.xz, vec2(n.z, -n.x)) * 0.31, vWPos.y * 0.31), 12.0)).a;
    float st = texture(surfB, vec3(vec2(dot(vWPos.xz, vec2(n.z, -n.x)) * 0.55, vWPos.y * 0.035 + 0.2), 12.0)).a;
    float grime = wall * smoothstep(0.95, 0.0, hg + (ns - 0.5) * 1.3) * 0.62 * step(-0.6, hg), run = wall * smoothstep(0.52, 0.78, st) * 0.34 * (1.0 - sMetal);
    vec3 dirtC = vec3(0.105, 0.086, 0.062);
    diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - run), dirtC * (0.7 + 0.6 * ns), grime);
    sRough = mix(sRough, 0.96, grime); sMetal *= 1.0 - grime; }`}
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(sNw, 0.0)).xyz);');
  };
  material.customProgramCacheKey = () => 'surf3-' + mode;
  material.needsUpdate = true;
  return material;
}

/** Abwärtskompatibel: alter Name des Atlas (wird nirgends mehr als 2D-Textur gebraucht) */
export function surfaceAtlas() { return surfaceTextures(G.settings.quality >= 2).a; }
