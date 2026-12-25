// Offen herumliegende Beute (Battle Royale): Verbandtasche, Patronenschachtel mit losen Patronen (cm)
import { U, SU, D, box, both, ss } from '../sdf.mjs';
import { noise } from '../stoff.mjs';
import { quader, rohr, dreh, dazu, leer, lage } from '../raster.mjs';
const { abs, max, min, cos, sin, PI, hypot } = Math, F = {};
// Verbandtasche 21×8×15 liegend: gepolstert, umlaufender Reißverschluss mit Keder, Netzband, Griffschlaufe
const kissen = (x, y, z) => box(-10.5, 10.5, 0, 7.6, -7.5, 7.5, 2.2)(x, y, z) - 0.5 * ss(9, 0, hypot(x * 0.8, z)) * ss(3, 7, y) + 0.22 * noise(x * 0.35, y * 0.5, z * 0.35) - 0.05;
const naht = (x, y, z) => max(abs(kissen(x, y, z)) - 0.32, abs(y - 3.9) - 0.42), band = (x, y, z) => max(abs(kissen(x, y, z) - 0.1) - 0.16, abs(abs(x) - 7.4) - 1.1);
F.tasche = { f: (x, y, z) => { const k = kissen(x, y, z), r = abs(y - 3.9); return k + 0.22 * ss(0.75, 0.5, r) * ss(0.2, 0.42, r); }, b: [-12, 12, -1, 9.5, -9, 9], g: 0.3, tol: 0.03, len: 6, ltol: 0.25, h: 0.25 };
F.taschenband = { f: U(naht, band), b: [-12, 12, -1, 9.5, -9, 9], g: 0.2, tol: 0.02, len: 6, ltol: 0.2, h: 0.2, hide: kissen, hideE: 0.25 };
F.schlaufe = { netz: dazu(leer(), rohr([[-4.2, 3.9, -7.6], [-4, 3.8, -9.2], [-2.6, 3.4, -10.4], [2.6, 3.2, -10.5], [4, 3.7, -9.3], [4.2, 3.9, -7.6]], 0.42, 7), quader(8.6, 10.2, 3.5, 4.3, 7.4, 8.1, 0.15)) };
const oben = (x, z) => { let a = 5, b = 9; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (kissen(x, m, z) < 0) a = m; else b = m; } return a; };
/** flaches Feld auf der gewölbten Oberseite */
const feld = (x0, x1, z0, z1, d, n = 6) => { const N = leer(); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * j / n; N.vp.push([x, oben(x, z) + d, z]); N.vn.push([0, 1, 0]); N.vw.push(0); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, e = c + 1; N.idx.push(a, c, b, b, c, e); } return N; };
F.flicken = { netz: feld(-3.4, 3.4, -3.4, 3.4, 0.07) };
F.kreuz = { netz: dazu(leer(), feld(-0.8, 0.8, -2.5, 2.5, 0.12), feld(-2.5, -0.8, -0.8, 0.8, 0.12), feld(0.8, 2.5, -0.8, 0.8, 0.12)) };
// Patronenschachtel 12×4×7,5: Karton, Deckel aufgeklappt, vier Reihen Patronen, einige daneben
{ const K = leer(), H = leer(), G = leer(), t = 0.09; dazu(K, quader(-6, 6, 0, t, -3.7, 3.7, 0.02), quader(-6, 6, 0, 3.4, 3.7 - t, 3.7, 0.02), quader(-6, 6, 0, 3.4, -3.7, -3.7 + t, 0.02), quader(-6, -6 + t, 0, 3.4, -3.7, 3.7, 0.02), quader(6 - t, 6, 0, 3.4, -3.7, 3.7, 0.02));
  dazu(K, lage(quader(-6, 6, 0, t, 0, 7.2, 0.02), (p) => { const w = 1.95; return [p[0], 3.4 + p[2] * sin(w) * 0.98 + p[1] * cos(w), -3.7 + p[2] * cos(w) - p[1] * sin(w)]; }));
  const huelse = (s) => dreh([[0, 0], [0.46, 0], [0.48, 0.05], [0.48, 0.12], [0.41, 0.16], [0.41, 0.24], [0.475, 0.3], [0.455, 2.6 * s], [0.31, 3 * s], [0.31, 3.35 * s]], 9), kugel = (s) => dreh([[0.285, 3.3 * s], [0.285, 3.6 * s], [0.22, 4.1 * s], [0.1, 4.5 * s], [0, 4.62 * s]], 9);
  let k = 0; for (let j = 0; j < 6; j++) for (let i = 0; i < 11; i++) { if ((i * 7 + j * 5) % 13 === 0 || (j > 3 && i > 8)) continue; const x = -5.2 + i * 1.04, z = -2.95 + j * 1.18, d = 0.03 * ((k++ * 37) % 5 - 2), f = (p) => [x + p[0] + d, 0.1 + p[1] * 0.92, z + p[2]]; dazu(H, lage(huelse(1), f)); dazu(G, lage(kugel(1), f)); }
  for (const [x, z, w] of [[8.4, 1.6, 0.5], [9.6, -1.4, 2.4], [7.6, 4.9, 1.3], [-1.5, 6.2, 0.15], [11.2, 2.8, -0.7]]) { const f = (p) => [x + (p[1] - 2.3) * cos(w) - p[2] * sin(w), 0.48 + p[0], z + (p[1] - 2.3) * sin(w) + p[2] * cos(w)]; dazu(H, lage(huelse(1), f)); dazu(G, lage(kugel(1), f)); }
  const LK = leer(); dazu(LK, quader(-6, 6, 0, 3.2, -3.7, 3.7, 0.02)); F.schachtel = { netz: K, netzL: LK }; F.huelsen = { netz: H, netzL: dazu(leer(), quader(-5.6, 5.6, 3.2, 3.5, -3.3, 3.3, 0.02)) }; F.kugeln = { netz: G, netzL: dazu(leer(), quader(-5.4, 5.4, 3.5, 4, -3.1, 3.1, 0.02)) }; }
export default F;
