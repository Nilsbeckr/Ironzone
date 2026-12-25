// Felsen (Einheitsgröße: Halbmesser 100, Mitte des Bodens bei y = 0): Findlinge, gebrochene Blöcke, geschichtete Platten.
// Aufbau wie in der Natur: Grundkörper, große Bruchflächen, darauf kleinere Abplatzungen in zwei Größen (weich gemischte Zellen mit eigener Neigung), Kanten verwittert, zuletzt feine Rauheit.
import { noise, fbm } from '../stoff.mjs';
const { abs, max, min, sqrt, exp, log, cos, sin, PI, floor } = Math, F = {};
const zufall = (s) => { let a = (s * 7919 + 13) % 2147483647; return () => ((a = (a * 16807) % 2147483647) / 2147483647); };
const smax = (k, L) => { let m = -1e9; for (const v of L) m = max(m, v); let s = 0; for (const v of L) s += exp((v - m) / k); return m + k * log(s); };
const hash = (i, j, k, n) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647 ^ 0x5bd1e995) + Math.imul(n, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 1597334677); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
/** Abplatzungen: Zellen der Größe w, jede eine eigene schräge Fläche; scharf = wie knapp die Kanten dazwischen sind */
const platten = (x, y, z, w, s, scharf) => {
  const u = x / w, v = y / w, t = z / w, i = floor(u), j = floor(v), k = floor(t); let S = 0, W = 0, m = 1e9; const D = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const I = i + a, J = j + b, K = k + c, dx = u - I - hash(I, J, K, s), dy = v - J - hash(I, J, K, s + 1), dz = t - K - hash(I, J, K, s + 2), d = dx * dx + dy * dy + dz * dz; m = min(m, d);
    D.push(d, (hash(I, J, K, s + 3) - 0.5) * 0.9 + dx * (hash(I, J, K, s + 4) - 0.5) * 0.75 + dy * (hash(I, J, K, s + 5) - 0.5) * 0.75 + dz * (hash(I, J, K, s + 6) - 0.5) * 0.75);
  }
  for (let q = 0; q < D.length; q += 2) { const g = exp(-(D[q] - m) * scharf); S += D[q + 1] * g; W += g; } return S / W;
};
/** hx, hy, hz Halbmaße; n Bruchflächen, k Rundung der Kanten, rau = Stärke der Abplatzungen, alt = Verwitterung (rund), schicht = Bankung in cm */
const fels = (seed, hx, hy, hz, n, k, rau, alt, schicht = 0) => {
  const R = zufall(seed), E = []; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI + R() * 0.9, y = (R() - 0.35) * 1.5, r = sqrt(max(0.05, 1 - min(0.95, y * y))), N = [cos(a) * r, y, sin(a) * r], l = Math.hypot(...N); E.push([...N.map((v) => v / l), 0.66 + R() * 0.26]); } E.push([(R() - 0.5) * 0.4, 0.94, (R() - 0.5) * 0.4, 0.74 + R() * 0.14]);
  const s = seed * 3.7, H = min(hx, hy, hz), oy = hy * 0.72, ne = [(R() - 0.5) * 0.3, 1, (R() - 0.5) * 0.3];
  return { f: (x, y0, z) => {
    const y = y0 - oy, a = x / hx, b = y / hy, c = z / hz, r = sqrt(a * a + b * b + c * c); let d = (r - 1) * H; if (d > H * 0.7) return d * 0.6;
    const L = [d]; for (const [u, v, w, q] of E) L.push((a * u + b * v + c * w - q) * H); d = smax(k, L); if (d > 34 || d < -46) return max(d * 0.6, -2 - y0);
    const w1 = fbm(x * 0.012 + s, y * 0.012, z * 0.012 - s), wx = x + w1 * 14, wz = z - w1 * 12;
    d += w1 * -9 * alt + platten(wx, y * 1.25, wz, 66, seed * 11, 19) * 14 * rau + platten(wx + 40, y * 1.3, wz, 27, seed * 11 + 50, 20) * 5 * rau - fbm(x * 0.05 + s, y * 0.055, z * 0.05) * 3.2 * alt - noise(x * 0.2, y * 0.2 + s, z * 0.2) * 0.7;
    if (schicht) { const t = (x * ne[0] + y + z * ne[2] + 5 * w1) / schicht, i = floor(t), f = t - i, h = hash(i, 3, 7, seed); d += (h - 0.5) * 7 * rau + max(0, 1 - min(f, 1 - f) * schicht / 3.2) * 3.2; }   // Bänke springen vor und zurück, dazwischen ausgewitterte Fugen
    return max(d * 0.62, -2 - y0);
  }, b: [-hx * 1.32, hx * 1.32, -4, hy * 2.15, -hz * 1.32, hz * 1.32], g: 3.2, tol: 0.6, len: 10.5, ltol: 3.4, llen: 34, h: 4.5 };
};
F.fels0 = fels(3, 100, 74, 90, 6, 5, 0.8, 1.2); F.fels1 = fels(8, 98, 86, 84, 8, 3.2, 1.15, 0.8); F.fels2 = fels(15, 108, 66, 80, 8, 2.6, 0.7, 0.7, 24); F.fels3 = fels(21, 92, 98, 84, 9, 2.4, 1.2, 0.6); F.fels4 = fels(34, 114, 44, 96, 8, 3, 0.7, 0.8, 15); F.fels5 = fels(47, 90, 76, 96, 7, 4, 1.0, 1.1);
export default F;
