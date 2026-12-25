// Zeug am Kopf: Halstuch, Sturmhaube, Gehörschutz, Schutzbrille, Helm mit Schienen
import { U, SU, D, I, box, cone, poly, fil, both, cylx, cyly, cylz, ss, mix, clamp, extz, ext, rotx, roty, rotz, move, norm, body, rail, rrect } from '../sdf.mjs';
import { schlauch, relief, auf, quer, und, naht, noise, falten, legen } from '../stoff.mjs';
const { abs, max, min, sqrt, exp } = Math;
const ell = (cx, cy, cz, a, b, c, p = 2) => (x, y, z) => { const X = abs(x - cx) / a, Y = abs(y - cy) / b, Z = abs(z - cz) / c, m = max(X, Y, Z); if (m < 0.06) return -min(a, b, c) * 0.94; const u = (X / m) ** (p - 1), v = (Y / m) ** (p - 1), w = (Z / m) ** (p - 1), q = m * (u * X / m + v * Y / m + w * Z / m) ** (1 / p), k = q / m, g = sqrt((u / a) ** 2 + (v / b) ** 2 + (w / c) ** 2) / k ** (p - 1); return (q - 1) / g; };
// Der Kopf selbst kommt als fertiges Netz aus Blender (tools/blender/kopf.py -> haupt.bin); hier steht sein Abstandsfeld, damit Haube, Riemen, Haare und Bart genau darauf sitzen
import * as KN from './kopfnetz.mjs';
const feld = (W) => { const [nx, ny, nz] = KN.N, [ox, oy, oz] = KN.O, d = KN.D; return (x, y, z) => {
  const a = abs(x) / d, b = (y - oy) / d, c = (z - oz) / d, A = clamp(a, 0, nx - 1.001), B = clamp(b, 0, ny - 1.001), C = clamp(c, 0, nz - 1.001), i = A | 0, j = B | 0, k = C | 0, u = A - i, v = B - j, w = C - k, o = (i * ny + j) * nz + k, p = o + nz, q = o + ny * nz, r = q + nz;
  const m = (e) => (W[e] * (1 - w) + W[e + 1] * w), t = ((m(o) * (1 - v) + m(p) * v) * (1 - u) + (m(q) * (1 - v) + m(r) * v) * u) / 20; return t + sqrt((a - A) ** 2 + (b - B) ** 2 + (c - C) ** 2) * d * 0.9; }; };
const kopf = feld(KN.ohne), kopfOhr = feld(KN.mit), ohr = (x, y, z) => max(kopfOhr(x, y, z), 74 - abs(x), abs(y - 128) - 36, abs(z - 12) - 26), schaedel = kopf;
// --- Halstuch, locker gewickelt; Sturmhaube (Mund- und Nasenschutz)
const T = SU(18, schlauch([[-60, 92, 74, 26], [-34, 90, 80, 20], [-6, 82, 78, 13], [20, 76, 73, 8], [38, 69, 67, 6], [46, 62, 61, 6]], { p: 2.1, r: 12 }), ell(6, -46, -48, 52, 34, 26));
const TF = legen([[7, -8, 44, 0, 1.2, 1.5, 12, 10, 16, 10], [6, -4, 42, 3.1, 1.2, 1.4, 13, 9, -14, 4], [5, -40, 22, 0.1, 0.9, 0.7, 11, 8, 46, 26], [5, 14, 26, 1.6, 2.4, 0.9, 8, 5, 30, 0]], { s: 6, cz: 10 });
const tuch = D(8, relief(T, (x, y, z) => TF(x, y, z) + 1.6 * noise(x * 0.05, y * 0.05, z * 0.05), 14), schlauch([[26, 50, 50, 8], [80, 58, 60, 8]], { r: 3 }));
const haube = relief(auf(kopfOhr, 5, (x, y, z) => min(y - 124 + 8 * ss(-60, 20, z), max(z * -1 + 4, y - 400)), 3), (x, y, z) => 1.4 * noise(x * 0.04, y * 0.06, z * 0.04) * 1.2 + naht(abs(x), 1.6, 0.8) * (z < -40 && y < 112 ? 1 : 0), 4);
// --- Gehörschutz mit Bügelmikrofon
const muschel = both(relief(SU(3, roty(extRund(80, 108, 138, 12, 34, 27, 7), 0.06, 90, 12), extRund(100, 114, 138, 12, 25, 18, 5)), (x, y, z) => (x > 100 ? -1.4 * ss(2.6, 1.2, abs(sqrt((y - 138) ** 2 + (z - 12) ** 2) - 13)) : 0), 3));
function extRund(x0, x1, cy, cz, h, w, r) { const c = Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2; return [cz + Math.sign(Math.cos(a)) * abs(Math.cos(a)) ** 0.72 * w, cy + Math.sign(Math.sin(a)) * abs(Math.sin(a)) ** 0.72 * h]; }); return ext(c, (x1 - x0) / 2, r, { c: (x0 + x1) / 2 }); }
const polster = both(extRund(72, 84, 138, 12, 32, 25, 5));
const mikro = U(cone([-104, 122, -8], [-96, 92, -58], 2.4, 2.2), cone([-96, 92, -58], [-52, 84, -97], 2.2), SU(2, cone([-50, 84, -98], [-34, 85, -104], 6, 5.4)), cyly(7, 116, 128, -104, -6, 2), both(cone([98, 168, 12], [101, 196, 14], 3.2, 3.2)), cone([98, 108, 24], [84, 40, 46], 2.4, 2.4), cone([84, 40, 46], [70, -40, 40], 2.4, 2.4));
// --- Schutzbrille auf den Augen: einteilige Scheibe, weicher Rahmen, Band
const brF = (y0, y1, w) => (x, y, z) => max(abs(y - (y0 + y1) / 2 + 0.0 * x) - (y1 - y0) / 2 + 9 * ss(20, 0, abs(x)) * (y < 146 ? 1 : 0), abs(x) - w, z + 30);
const G0 = ell(0, 148, -8, 88, 74, 101, 2.3);
const rahmen = D(3, SU(3, auf(G0, 4, brF(116, 180, 74), 5)), (x, y, z) => max(-(G0(x, y, z) + 60), brF(124, 173, 65)(x, y, z)));
const scheibe = auf(G0, 1.6, brF(122, 175, 67), 1.5);
const band = both((x, y, z) => { const d = min(cone([74, 150, -46], [100, 152, 0], 2)(x, y, z), cone([100, 152, 0], [92, 154, 60], 2)(x, y, z)); return max(d - 1 + 0, abs(y - 152) - 13); });
// --- Helm: hochgeschnittene Schale, Bezug mit Nähten, Klettflächen
const HS = ell(0, 176, 12, 112, 103, 133, 2.25), HI = ell(0, 174, 12, 101, 93, 122, 2.25);
const kante = (x, y, z) => { const a = abs(x), v = ss(-70, -30, z), h = ss(38, 92, z); const k = mix(mix(206, 196, v), 134, h); return k + 7 * ss(66, 100, a) * v * (1 - h) - y; };
const schale = D(1.5, (x, y, z) => { const a = HS(x, y, z), b = kante(x, y, z) * 0.82, u = a + 4, v = b + 4; return min(max(u, v), 0) + sqrt(max(u, 0) ** 2 + max(v, 0) ** 2) - 4; }, HI);
const helm = relief(schale, (x, y, z) => { if (HS(x, y, z) < -5) return 0; const r = sqrt((x * 0.92) ** 2 + (z - 12) ** 2); return 1.5 * noise(x * 0.03, y * 0.03, z * 0.03) + (y > 214 ? naht(abs(x) - 44 - 6 * ss(-60, 60, z), 2.2, 1.5) : 0) + naht(kante(x, y, z) + 12, 2, 1.1); }, 4);
const HK = (x, y, z) => max(HS(x, y, z), kante(x, y, z) + 4);
const helmzeug = U(
  // Schienen seitlich, Halterung vorn, Akkufach hinten, Klettflächen bekommen eigene Farbe
  both(D(1, auf(HS, 9, und((x, y, z) => abs(y - 212 - 0.12 * (z - 12)) - 10, (x, y, z) => abs(z - 4) - 62, (x) => 60 - x), 2.5), (x, y, z) => max(abs(y - 212 - 0.12 * (z - 12)) - 3.2, 5.5 - HS(x, y, z)), ...[-38, -14, 10, 34, 56].map((c) => box(90, 130, 200, 224, c - 2, c + 2, 0.6)))),
  D(1.2, SU(2, auf(HS, 7, und((x) => abs(x) - 24, (x, y, z) => abs(y - 232) - 22, (x, y, z) => z + 40), 3), box(-13, 13, 222, 244, -134, -112, 3)), box(-8, 8, 226, 240, -150, -128, 1.5)),
  relief(auf(HS, 22, und((x) => abs(x) - 40, (x, y, z) => abs(y - 186) - 24, (x, y, z) => 60 - z), 7), (x, y, z) => naht(abs(y - 196), 2, 1.2), 3));
const klettH = U(both(auf(HS, 3.2, und((x, y, z) => abs(z - 14) - 44, (x, y) => abs(y - 248) - 15, (x) => 30 - x), 1.6)), auf(HS, 3.2, und((x) => abs(x) - 32, (x, y, z) => abs(z - 14) - 36, (x, y) => 250 - y), 1.6));
const gurtband = both(U(...[[[96, 200, -34], [88, 128, -30]], [[88, 128, -30], [58, 58, -46]], [[58, 58, -46], [22, 48, -70]], [[98, 196, 46], [84, 126, 40]], [[84, 126, 40], [70, 84, -34]]].map(([a, b]) => { const c = cone(a, b, 1.6); return (x, y, z) => { const l = clamp(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2)), q = [a[0] + (b[0] - a[0]) * l, a[1] + (b[1] - a[1]) * l, a[2] + (b[2] - a[2]) * l]; return sqrt(((x - q[0]) / 1) ** 2 + ((y - q[1]) / 2.6) ** 2 + ((z - q[2]) / 4.6) ** 2) * 1.6 - 2.6; }; }), auf(kopf, 5, (x, y, z) => max(abs(x) - 24, abs(y - 50) - 15, z + 48), 3)));
// Brille am Helm (hochgeschoben) – flach auf der Stirn
const HG = ell(0, 178, 12, 118, 108, 140, 2.25);
const hb = (y0, y1, w) => (x, y, z) => max(abs(y - (y0 + y1) / 2) - (y1 - y0) / 2, abs(x) - w, z + 20);
const brilleH = auf(HG, 10, hb(206, 262, 78), 7), brilleHg = auf(HG, 12.5, hb(213, 255, 70), 5), brilleBand = auf(HS, 4, und((x, y, z) => abs(y - 233) - 11, (x) => 60 - abs(x)), 2);
export { kopf, kopfOhr, ohr, schaedel };
export default {
  tuch: { f: tuch, b: [-112, 112, -84, 66, -98, 122], g: 3, tol: 0.7, len: 60, ltol: 4, h: 3, hide: schlauch([[-80, 60, 50, 28], [40, 48, 48, 12]], { r: 3 }), hideE: 2 },
  haube: { f: haube, b: [-98, 98, -72, 262, -122, 124], g: 2.6, tol: 0.35, len: 70, ltol: 3.5, h: 2, hide: kopf, hideE: 1 },
  muscheln: { f: muschel, b: [-118, 118, 96, 180, -22, 46], g: 2.2, tol: 0.25, len: 60, ltol: 3, h: 2 },
  polster: { f: polster, b: [-90, 90, 98, 178, -20, 44], g: 2.4, tol: 0.35, len: 60, ltol: 3, h: 2, hide: U(kopf, muschel), hideE: 1 },
  mikro: { f: mikro, b: [-116, 108, -44, 202, -112, 56], g: 1.9, tol: 0.55, len: 60, ltol: 2.5, h: 1.2, hide: U(muschel, tuch), hideE: 1 },
  rahmen: { f: U(rahmen, band), b: [-108, 108, 108, 188, -120, 68], g: 2.2, tol: 0.3, len: 60, ltol: 3, h: 2, hide: kopf, hideE: 1 },
  scheibe: { f: scheibe, b: [-80, 80, 118, 180, -114, -26], g: 2.4, tol: 0.2, len: 70, ltol: 3, h: 2, hide: (x, y, z) => G0(x, y, z), hideE: 2 },
  helm: { f: helm, b: [-122, 122, 120, 284, -126, 150], g: 3, tol: 0.4, len: 80, ltol: 3.5, h: 2.5 },
  helmzeug: { f: helmzeug, b: [-128, 128, 156, 262, -152, 172], g: 2, tol: 0.25, len: 70, ltol: 3, h: 1.5, hide: HK, hideE: 1 },
  klett: { f: klettH, b: [-104, 104, 226, 288, -36, 64], g: 2, tol: 0.25, len: 60, ltol: 3, h: 1.5, hide: HK, hideE: 0.8 },
  kinnriemen: { f: gurtband, b: [-106, 106, 26, 206, -90, 56], g: 1.9, tol: 0.5, len: 70, ltol: 3, h: 1.5, hide: U(kopf, schale), hideE: 1 },
  brilleH: { f: U(brilleH, brilleBand), b: [-126, 126, 200, 268, -146, 154], g: 2.6, tol: 0.35, len: 70, ltol: 3, h: 2, hide: HK, hideE: 1 },
  brilleHg: { f: brilleHg, b: [-80, 80, 208, 260, -148, -20], g: 2.4, tol: 0.2, len: 70, ltol: 3, h: 2, hide: brilleH, hideE: 0.8 },
};
