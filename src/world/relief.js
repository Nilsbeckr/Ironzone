import { makeNoise, makeRng, clamp } from '../core/utils.js';

// Natürliches Relief für die Höhenfelder der Karten: Wege werden in den Hang geschnitten (Böschung, Graben), an Hängen entstehen Geländestufen, dann wäscht
// simulierter Regen Rinnen aus und lagert die Erde am Hangfuß ab. In der Wüste statt Regen Dünen. Läuft vor dem Einebnen der Bauplätze (Terrain, flats).
const weich = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** h: Höhen (n × n), c: Zellgröße, half: halbe Kartengröße. o: { regen, stufen, buckel, duenen, wege:[{p, w}], fest(x,z) = 0 … 1 (1 = unverändert lassen) } */
export function relief(h, n, c, half, o) {
  const N = makeNoise(o.seed ?? 733), R = makeRng((o.seed ?? 733) + 5), roh = Float32Array.from(h), M = new Float32Array(n * n), fluss = new Float32Array(n * n);
  const X = (i) => -half + i * c, an = (x, z, q = roh) => { const gx = clamp((x + half) / c, 0, n - 1.001), gz = clamp((z + half) / c, 0, n - 1.001), i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, a = j * n + i; return (q[a] * (1 - u) + q[a + 1] * u) * (1 - v) + (q[a + n] * (1 - u) + q[a + n + 1] * u) * v; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) M[j * n + i] = 1 - (o.fest ? clamp(o.fest(X(i), X(j)), 0, 1) : 0);

  // Geländestufen: entlang der Höhenlinien, nur stellenweise; dazwischen kleine Buckel
  const st = o.stufen ?? 1, bu = o.buckel ?? 1;
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, x = X(i), z = X(j), g = Math.hypot(roh[k + 1] - roh[k - 1], roh[k + n] - roh[k - n]) / (2 * c); let d = 0;
    if (st) { const m = weich(0.02, 0.32, N(x / 23 + 40, z / 23 - 11)) * weich(0.1, 0.2, g) * (1 - weich(0.5, 0.75, g)), s = 1.9, t = (roh[k] + N.fbm(x / 14, z / 14, 3) * 1.3) / s, f = t - Math.floor(t); d += (weich(0.36, 0.64, f) - f) * s * 0.42 * m * st; }
    if (bu) d += (N(x / 5.3 + 7, z / 5.3) * 0.05 + N(x / 11, z / 11 + 9) * 0.14) * bu;
    if (o.fels) { // Felswände: schräg geschichtete Bänke, senkrechte Runsen, einzelne Vorsprünge
      const m = weich(0.5, 0.95, g) * o.fels; if (m > 0) { const yy = roh[k] + x * 0.14 - z * 0.09 + N.fbm(x / 17, z / 17, 2) * 4, s = 4.6, t = yy / s, f = t - Math.floor(t), r1 = 1 - Math.abs(N(x / 9.5 + 3, z / 9.5)), r2 = 1 - Math.abs(N(x / 4.3, z / 4.3 + 8)); d += m * ((weich(0.3, 0.7, f) - f) * s * 0.62 + (r1 * r1 - 0.55) * 2.4 + (r2 * r2 - 0.55) * 0.8); } }
    if (o.duenen) { const q = weich(0, 1, o.duenen(x, z)); if (q > 0) { const w = x * 0.86 + z * 0.5 + N.fbm(x / 34, z / 34, 2) * 13, p = w / 17 - Math.floor(w / 17), kamm = p < 0.72 ? weich(0, 0.72, p) : 1 - (p - 0.72) / 0.28; d += q * kamm * (0.9 + 1.3 * Math.max(0, N(x / 27 + 3, z / 27) + 0.35)); } }
    h[k] += d * M[k];
  }

  // Wege: Fahrbahn quer eben auf der geglätteten Höhe der Mittellinie, Graben, Böschung zum Hang
  const na = new Float32Array(n * n).fill(1e9), zi = new Float32Array(n * n), br = new Float32Array(n * n);
  for (const w of o.wege || []) for (let s = 0; s < w.p.length - 1; s++) {
    const [ax, az] = w.p[s], [bx, bz] = w.p[s + 1], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez, l = Math.sqrt(l2), E = w.w * 0.5 + 6.5; if (l < 0.01) continue;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - E + half) / c)), i1 = Math.min(n - 1, Math.ceil((Math.max(ax, bx) + E + half) / c)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - E + half) / c)), j1 = Math.min(n - 1, Math.ceil((Math.max(az, bz) + E + half) / c));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = X(i), z = X(j), t = clamp(((x - ax) * ex + (z - az) * ez) / l2, 0, 1), px = ax + ex * t, pz = az + ez * t, d = Math.hypot(x - px, z - pz), k = j * n + i; if (d > E || d - w.w * 0.5 >= na[k]) continue;
      let y = 0; for (let q = -2; q <= 2; q++) y += an(px + ex / l * q * 2.4, pz + ez / l * q * 2.4); na[k] = d - w.w * 0.5; zi[k] = y / 5; br[k] = w.graben ?? 1; }
  }
  for (let k = 0; k < n * n; k++) if (na[k] < 6.5) { const d = na[k], f = 1 - weich(0.5, 6, d), m = M[k]; h[k] += ((zi[k] - 0.05 - h[k]) * f - 0.2 * Math.exp(-(((d - 1.1) / 0.75) ** 2)) * br[k]) * m; M[k] *= weich(0.3, 5, d); }

  // Regen: Tropfen laufen bergab, tragen Erde ab und lagern sie ab, wo es flacher wird
  const vor = Float32Array.from(h), T = Math.round((o.regen ?? 1) * n * n * 0.9);
  const lin = (a, i, u, v, w) => { a[i] += w * (1 - u) * (1 - v); a[i + 1] += w * u * (1 - v); a[i + n] += w * (1 - u) * v; a[i + n + 1] += w * u * v; };
  for (let q = 0; q < T; q++) {
    let x = 2 + R() * (n - 5), y = 2 + R() * (n - 5), dx = 0, dy = 0, v = 1, W = 1, S = 0;
    for (let s = 0; s < 46; s++) {
      const i = x | 0, j = y | 0, u = x - i, w = y - j, k = j * n + i, a = h[k], b = h[k + 1], e = h[k + n], f = h[k + n + 1], gx = (b - a) * (1 - w) + (f - e) * w, gy = (e - a) * (1 - u) + (f - b) * u, H = (a * (1 - u) + b * u) * (1 - w) + (e * (1 - u) + f * u) * w;
      dx = dx * 0.12 - gx * 0.88; dy = dy * 0.12 - gy * 0.88; const L = Math.hypot(dx, dy); if (L < 1e-5) break; dx /= L; dy /= L; const nx = x + dx, ny = y + dy; if (nx < 2 || ny < 2 || nx > n - 3 || ny > n - 3) break;
      const i2 = nx | 0, j2 = ny | 0, u2 = nx - i2, w2 = ny - j2, k2 = j2 * n + i2, H2 = (h[k2] * (1 - u2) + h[k2 + 1] * u2) * (1 - w2) + (h[k2 + n] * (1 - u2) + h[k2 + n + 1] * u2) * w2, dh = H2 - H, C = Math.max(-dh, 0.006) * v * W * 3.2;
      lin(fluss, k, u, w, W);
      if (S > C || dh > 0) { const g = dh > 0 ? Math.min(dh, S) : (S - C) * 0.28; S -= g; lin(h, k, u, w, g); }
      else { const g = Math.min((C - S) * 0.2, -dh) * M[k]; for (let p = -1; p <= 1; p++) for (let r = -1; r <= 1; r++) h[k + p * n + r] -= g * (p && r ? 0.0625 : p || r ? 0.125 : 0.25); S += g; }
      v = Math.sqrt(Math.max(0.05, v * v - dh * 4)); W *= 0.975; x = nx; y = ny;
    }
  }
  // Abtrag glätten (einzelne Tropfen hinterlassen sonst eckige Zellen), dann auf eine glaubhafte Tiefe begrenzen
  const mx = o.tief ?? 1.1; let D = new Float32Array(n * n), E = new Float32Array(n * n); for (let k = 0; k < n * n; k++) D[k] = h[k] - vor[k];
  for (let p = 0; p < 3; p++) { for (const s of [1, n]) { E.set(D); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; E[k] = D[k] * 0.5 + (D[k - s] + D[k + s]) * 0.25; } [D, E] = [E, D]; } }
  for (let k = 0; k < n * n; k++) h[k] = vor[k] + mx * Math.tanh(D[k] * 1.25 / mx) * M[k];
  // Rand weich an die ursprüngliche Höhe (Anschluss an das Umland)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const e = Math.min(i, j, n - 1 - i, n - 1 - j) * c, k = j * n + i; if (e < 8) h[k] = roh[k] + (h[k] - roh[k]) * weich(0, 8, e); }
  return fluss;
}

/** Je Punkt: Wölbung (−1 Kuppe/Kante … +1 Mulde) und Wasserlauf (0 … 1) für Farbe und Schatten im Shader */
export function woelbung(h, n, c, fluss) {
  const A = new Float32Array(n * n * 2), g = (i, j) => h[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, y = h[k], r = Math.max(1, Math.round(1 / c)), R2 = Math.max(2, Math.round(4 / c));
    const nah = (g(i + r, j) + g(i - r, j) + g(i, j + r) + g(i, j - r)) / 4 - y, fern = (g(i + R2, j) + g(i - R2, j) + g(i, j + R2) + g(i, j - R2)) / 4 - y;
    A[k * 2] = clamp(nah * 5 + fern * 0.8, -1, 1); A[k * 2 + 1] = fluss ? clamp((Math.sqrt(fluss[k]) - 5.2) / 9, 0, 1) : 0;
  }
  return A;
}
