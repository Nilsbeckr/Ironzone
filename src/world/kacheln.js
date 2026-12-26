// Berechnete Oberflächen (Stoff, Teppich, Putzkorn, Stahl, Stroh …): 512²-Kacheln aus Höhe, Farbe, Rauheit und einer Maske für feste Farben.
// Läuft in einem eigenen Faden (kachelwerk.js), deshalb ohne three.js. Dazu die Nummern aller Oberflächen und ihre Maße, die auch der Shader braucht (surface.js).
export const SURF = { plaster: 0, brick: 1, planks: 2, adobe: 3, concrete: 4, roof: 5, corrugated: 6, rock: 7, grass: 8, dirt: 9, sand: 10, bark: 11, leaves: 12, cloth: 13, gravel: 14, paving: 15, paint: 16, asphalt: 17, forest: 18, steel: 19, rust: 20, plastic: 21, carpet: 22, ceiling: 23, laminate: 24, clay: 25, mauer: 26, stroh: 27, anstrich: 28, licht: 29, fels: 30, schutt: 31, jute: 32, schotter: 33, druck: 34 };   // druck: kein eigenes Bild, sondern Lack oder Holz mit Schrift (druck.js)
export const LAYERS = 34, RAUSCH = 29;   // Lage 29: reines Rauschen, Quelle aller Unregelmäßigkeiten im Shader (SURF.licht hat dieselbe Nummer, zeigt aber das Wellblechrelief)
// Weltmaß einer Kachel in Metern, Relieftiefe in Metern, Grundrauheit
export const SIZE = [1.7, 3.0, 1.8, 2.0, 2.7, 2.64, 2.7, 3.0, 2.0, 2.4, 1.5, 1.4, 1.5, 0.9, 2.0, 2.0, 2.4, 3.0, 2.2, 1.5, 1.3, 0.5, 1.0, 1.25, 1.6, 0.9, 2.6, 0.8, 0.7, 1.0, 6.0, 2.4, 0.6, 1.6];
export const DEPTH = [0.004, 0.011, 0.007, 0.012, 0.0035, 0.035, 0.035, 0.07, 0.03, 0.035, 0.012, 0.022, 0.02, 0.004, 0.022, 0.022, 0.0009, 0.005, 0.025, 0.0006, 0.0022, 0.0004, 0.0035, 0.003, 0.0003, 0.003, 0.022, 0.014, 0.0011, 0.01, 0.1, 0.02, 0.0012, 0.04];
export const ROUGH = [0.93, 0.88, 0.8, 0.96, 0.9, 0.8, 0.5, 0.9, 0.96, 0.97, 0.9, 0.95, 0.85, 0.98, 0.9, 0.85, 0.42, 0.9, 1.0, 0.36, 0.9, 0.5, 1.0, 0.96, 0.4, 0.9, 0.93, 0.82, 0.9, 1, 0.9, 0.9, 0.94, 0.9];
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
  BANK = { a: fbm(r, 6, 3), b: fbm(r, 5, 8), c: fbm(r, 4, 24), d: fbm(r, 3, 64), white, v48: voronoi(48, r, 1) };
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
      case SURF.leaves: case RAUSCH: { H[i] = a * 0.62 + b * 0.38; break; }
      case SURF.cloth: {
        const k = 84, zu = u + Math.sin(v * Math.PI * 6) * 0.0016, zv = v + Math.sin(u * Math.PI * 8) * 0.0016, wx = Math.sin(zu * Math.PI * 2 * k), wy = Math.sin(zv * Math.PI * 2 * k), over = (Math.floor(zu * k * 2 + 4) + Math.floor(zv * k * 2 + 4)) % 2;
        H[i] = 0.5 + (over ? wx : wy) * 0.035 + (a - 0.5) * 0.6 + (w - 0.5) * 0.1;
        mul(i, 0.86 + (over ? 0.012 : -0.012) + (a - 0.5) * 0.36 + (b - 0.5) * 0.18 + (c - 0.5) * 0.15 + (w - 0.5) * 0.12);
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
  if (id === SURF.stroh) { H.fill(0.2); for (let i = 0; i < H.length; i++) { C[0][i] = C[1][i] = C[2][i] = 0.42; }   // gepresstes Stroh: viele Lagen Halme übereinander, unten dunkel, oben hell und glänzend
    for (let e = 0; e < 5; e++) strokes(2300 - e * 260, 70, (i, v, t) => { const L = 0.25 + e * 0.15 + v * 0.06, k = (0.5 + e * 0.13) * (0.8 + v * 0.45), rand = t < 0.02 || t > 0.98 ? 0.7 : 1; for (const [d, m] of [[0, 1], [1, 0.82], [N, 0.7]]) { const j = (i + d) % H.length; H[j] = L * (d ? 0.96 : 1); C[0][j] = k * m * rand * (v > 0.85 ? 1.12 : 1); C[1][j] = k * m * rand * (v < 0.2 ? 0.88 : 0.98); C[2][j] = k * m * rand * (v < 0.2 ? 0.66 : 0.86); R[j] = 0.72 + v * 0.2; } }); }
  if (id === SURF.steel) strokes(160, 70, (i, v) => { H[i] -= 0.3; C[0][i] *= 1.12; C[1][i] *= 1.12; C[2][i] *= 1.12; R[i] = Math.min(1, R[i] + 0.2); });
  return { H, R, C, K };
}

/** kleinste Quadrate: y ≈ k0 + k1·a + k2·b + k3·c */
export function ausgleich(n, zeile) {
  const M = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0]); for (let i = 0; i < n; i++) { const [a, b, c, y] = zeile(i), v = [1, a, b, c]; for (let p = 0; p < 4; p++) { for (let q = 0; q < 4; q++) M[p][q] += v[p] * v[q]; M[p][4] += v[p] * y; } }
  for (let p = 0; p < 4; p++) M[p][p] += n * (p ? 3e-4 : 1e-9); for (let p = 0; p < 4; p++) { const d = M[p][p] || 1; for (let q = p; q < 5; q++) M[p][q] /= d; for (let e = 0; e < 4; e++) if (e !== p) { const f = M[e][p]; for (let q = p; q < 5; q++) M[e][q] -= f * M[p][q]; } } return M.map((z) => z[4]);
}
const mittel = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / a.length; }, streu = (a, m) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2; return Math.sqrt(Math.max(1e-10, s / a.length)); };

/** Eine Kachel, fertig zum Hochladen: a = Farbe und Maske, b = Höhe, Höhe², Rauheit; maske 0 keine, 1 feste Farben, 2 reines Rauschen; rau = Rauheit aus Helligkeit, Höhe bzw. Maske und Farbstich */
export function kachel(id) {
  const t = tile(id), n = N * N, a = new Float32Array(n * 4), b = new Float32Array(n * 4); let k = 0;
  for (let i = 0; i < n; i++) { a[i * 4] = t.C[0][i]; a[i * 4 + 1] = t.C[1][i]; a[i * 4 + 2] = t.C[2][i]; a[i * 4 + 3] = t.K[i]; b[i * 4] = t.H[i]; b[i * 4 + 1] = t.H[i] ** 2; b[i * 4 + 2] = t.R[i]; if (t.K[i] > k) k = t.K[i]; }
  const maske = id === RAUSCH ? 2 : k > 0.02 ? 1 : 0; let rau = null;
  if (id !== RAUSCH) { const hm = mittel(t.H), hs = streu(t.H, hm); rau = ausgleich(n >> 2, (j) => { const i = j * 4 + (j & 3); return [(t.C[0][i] + t.C[1][i] + t.C[2][i]) / 3, maske ? t.K[i] : Math.min(1, Math.max(0, 0.5 + (t.H[i] - hm) / (6 * hs))), t.C[0][i] - t.C[2][i], t.R[i]]; }); }
  return { id, n: N, a, b, maske, rau };
}
