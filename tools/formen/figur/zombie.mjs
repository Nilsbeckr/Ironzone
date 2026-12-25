// Zombies (mm, Gelenk-Koordinaten wie koerper.mjs): ausgemergelter Körper mit Rippen und Sehnen, zerrissene Kleidung als eigene Stoffschicht,
// knochige Hände, nackte Füße, Beinstumpf. Die Köpfe kommen aus tools/blender/zombiekopf.py. Rechts modelliert, links gespiegelt.
import { U, SU, D, cone, both, ss, mix, clamp } from '../sdf.mjs';
import { schlauch, falten, relief, auf, quer, und, noise, naht } from '../stoff.mjs';
import { becken, oberschenkel, unterschenkel, oberarm, unterarm } from './koerper.mjs';
const { abs, max, min, sqrt, sin, cos, atan2 } = Math;
const ell = (cx, cy, cz, a, b, c) => (x, y, z) => { const X = (x - cx) / a, Y = (y - cy) / b, Z = (z - cz) / c, q = sqrt(X * X + Y * Y + Z * Z); if (q < 0.05) return -min(a, b, c) * 0.95; const g = sqrt((X / a) ** 2 + (Y / b) ** 2 + (Z / c) ** 2) / q; return (q - 1) / g; };
const enger = (f, k) => (x, y, z) => f(x, y, z) + k;
/** Stoff über einem Körper: Abstand a, loch(x, y, z) > 0 = weggerissen, h = Falten. Oben offen gerechnet als 6 mm tiefe Mulde, deren Boden über hide wegfällt: an Rissen und Säumen bleibt eine nach innen gerollte Kante */
const tuch = (f, a, loch, h, m = 10) => ({ f: relief((x, y, z) => { const d = f(x, y, z) - a; return max(d, min(loch(x, y, z), d + 6)); }, h, m), hide: relief((x, y, z) => f(x, y, z) - a + 3, h, m), hideE: 0 });
const riss = (s, thr, k = 0.021) => (x, y, z) => (noise(x * k + s, y * k * 0.7 + s * 2, z * k) + 0.32 * noise(x * 0.08 + s, y * 0.06, z * 0.08) - thr) * 34;
const fransen = (s, a) => (x, y, z) => { const w = atan2(x, z); return a * noise(cos(w) * 3 + s, 1, sin(w) * 3) + a * 0.55 * noise(cos(w) * 11 + s, 4, sin(w) * 11); };

// ---------------------------------------------------------------- Rumpf
// eigener, hagerer Rumpf mit abfallenden Schultern (der der Soldaten ist für die Weste gebaut und wirkt ohne sie wie ein Kasten)
const rumpfZ = SU(26, schlauch([[-110, 146, 100, 4], [-60, 158, 106, 3], [40, 158, 106, 0], [150, 170, 114, -3], [255, 180, 121, -5], [335, 180, 118, 0], [395, 160, 104, 7], [436, 124, 88, 11], [472, 84, 72, 12], [505, 66, 62, 9], [540, 60, 58, 4]], { p: 2.25, r: 14 }), both(cone([70, 446, 14], [176, 428, 18], 56, 55)));
const RB = enger(rumpfZ, 18), RK = enger(rumpfZ, 5);
const rippen = (x, y, z) => { const w = atan2(x, -z), v = y + 34 * abs(sin(w)) * ss(0.2, 1.4, abs(w)) - 10 * abs(x) / 100, r = ss(120, 160, y) * ss(392, 350, y); return r * 4.4 * max(0, sin(v * 0.19)) * (0.5 + 0.5 * ss(16, 40, abs(x))) - 9 * ss(120, 60, y) * ss(20, 60, y) * ss(110, 40, abs(x)) * (z < 0 ? 1 : 0) + (z > 40 ? 6 * ss(14, 5, abs(x)) * max(0, 0.4 + 0.6 * sin(y * 0.2)) : 0) + 1.6 * noise(x * 0.03, y * 0.03, z * 0.03); };
const brust = SU(8, relief(RB, rippen, 14), both(cone([18, 432, -56], [150, 446, -14], 8, 8)));   // Schlüsselbeine
const FH = falten([[-60, 60, 5], [70, 70, 4], [300, 90, 2.4], [440, 50, 3]], { a: 2.6, f: 50, s: 12, k: 1.7 }), FJ = falten([[-40, 60, 6], [120, 80, 5], [430, 50, 4]], { a: 2.8, f: 58, s: 57, k: 1.6 });
const saum = (y0, s, a) => { const f = fransen(s, a); return (x, y, z) => y0 + f(x, y, z) - y; };
const kragen = (R, v) => (x, y, z) => min(y - 420 + (z < 0 ? 30 : 0), R + (z < 0 ? v * ss(R, 0, abs(x)) * ss(400, 470, y) : 0) - sqrt(x * x + (z - 12) ** 2) - (z < 0 ? max(0, 470 - y) * 1.1 : 0));
const lochA = riss(3.1, 0.66), lochB = riss(8.4, 0.7);
const hemd = tuch(RK, 6, (x, y, z) => max(saum(-112, 2, 20)(x, y, z), kragen(80, 40)(x, y, z), lochA(x, y, z)), (x, y, z) => FH(x, y, z) + naht(abs(x) + (z > 0 ? 100 : 0), 7, 1.6) * ss(-95, -80, y), 11);
const jackeK = SU(12, enger(rumpfZ, -5));
const jacke = tuch(jackeK, 9, (x, y, z) => max(saum(-116, 6, 9)(x, y, z), z < 0 ? 40 + 26 * ss(460, 330, y) + 24 * ss(80, -100, y) + 9 * noise(1, y * 0.02, 1) - abs(x) : -99, kragen(78, 0)(x, y, z), lochB(x, y, z)), (x, y, z) => FJ(x, y, z) + (z < 0 ? 2.5 * ss(16, 6, abs(abs(x) - 74)) : 0), 12);
const kragenJ = relief(D(1, auf(schlauch([[436, 96, 84, 10], [468, 80, 76, 10], [500, 70, 70, 10], [524, 76, 74, 8], [536, 80, 76, 8]], { p: 2.1, r: 6 }), 0.01, (x, y, z) => max(456 - y, y - 520 - 6 * noise(x * 0.03, 1, z * 0.03), z < 0 ? 30 - abs(x) + (y - 452) * 0.3 : -99), 0.01), schlauch([[430, 90, 78, 10], [468, 74, 70, 10], [500, 64, 64, 10], [524, 70, 68, 8], [560, 80, 76, 8]], { p: 2.1, r: 6 })), (x, y, z) => 1.4 * noise(x * 0.04, y * 0.04, z * 0.04), 3);

// ---------------------------------------------------------------- Arme und Hände
const sehnen = (n, k) => (x, y, z) => { const w = atan2(z, x); return k * sin(w * n + 2 * noise(y * 0.012, 3, 1)) + 1.3 * noise(x * 0.06, y * 0.03, z * 0.06); };
const armO = relief(enger(oberarm, 15), sehnen(3, 2.6), 5), armU = relief(SU(6, enger(unterarm, 14), cone([14, 6, 10], [13, -252, 6], 12, 9), cone([-14, 6, 10], [-13, -252, 2], 12, 10)), sehnen(4, 1.8), 4);
const FA = falten([[-270, 60, 6], [10, 50, 6], [-120, 70, 4]], { a: 3, f: 36, s: 91, k: 1.6 });
const aermel = (y0, a, thr, s) => tuch(enger(oberarm, 6), 4.5, (x, y, z) => max(saum(y0, s, a)(x, y, z), riss(s, thr, 0.022)(x, y, z)), FA, 8);
const FU = falten([[0, 56, 6], [-190, 50, 5]], { a: 3, f: 32, s: 17, k: 1.7 });
const unterS = tuch(enger(unterarm, 1), 4.5, (x, y, z) => max(saum(-222, 5, 26)(x, y, z), riss(6.6, 0.62, 0.022)(x, y, z)), FU, 8);
// Finger: Grundglied, Mittelglied, Endglied – verkrampft nach -z gebogen
const finger = (x0, l, k, sp) => { const w = [0.35 + k, 1.05 + k, 1.75 + k * 0.6], L = [42 * l, 28 * l, 22 * l], P = [[x0, -334, -2]]; w.forEach((a, i) => { const q = P[i]; P.push([q[0] + sp * L[i] * 0.16, q[1] - cos(a) * L[i], q[2] - sin(a) * L[i]]); }); return P; };
const FI = [finger(-28, 0.94, 0.05, -1.1), finger(-9.5, 1.06, -0.12, -0.3), finger(9.5, 1.0, 0.02, 0.4), finger(27, 0.8, 0.2, 1.3)], DA = [[-26, -276, -8], [-47, -304, -24], [-54, -330, -44], [-46, -346, -62]];
const glied = (P, r) => SU(2.2, ...P.slice(1).map((q, i) => cone(P[i], q, r * (1 - i * 0.12) * 0.82, r * (0.9 - i * 0.14) * 0.8)), ...P.slice(0, 3).map((q, i) => { const s = r * (1.02 - i * 0.12); return ell(q[0], q[1], q[2], s, s, s); }));
const handF = relief(SU(5, schlauch([[-346, 36, 12, -1], [-318, 37, 14, 0], [-280, 31, 15, 1], [-250, 25, 19, 1], [-228, 24, 21, 1]], { p: 2.5, r: 5 }), ...FI.map((P) => cone([P[0][0] * 0.45, -262, 6], [P[0][0], -334, 1], 7, 7.6)), cone([-14, -262, -4], [-30, -286, -12], 12, 11), ...FI.map((P) => glied(P, 9)), glied(DA, 10.5)), (x, y, z) => 0.9 * noise(x * 0.1, y * 0.1, z * 0.1) + 0.5 * noise(x * 0.24, y * 0.24, z * 0.24), 2);
const nagel = (P, r) => { const a = P[2], b = P[3], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2), e = d.map((v) => v / l); return cone([b[0] - e[0] * 4, b[1] - e[1] * 4 - e[2] * -0.5, b[2] - e[2] * 4], [b[0] + e[0] * 11, b[1] + e[1] * 11, b[2] + e[2] * 11], r, r * 0.35); };
const naegel = U(...FI.map((P) => nagel(P, 4.7)), nagel(DA, 5.4));

// ---------------------------------------------------------------- Beine
const FB = falten([[-30, 60, 4.6], [-420, 70, 5], [-200, 100, 1.6]], { a: 1.7, f: 46, s: 61, k: 1.6 }), OS = enger(oberschenkel, 3), US = enger(unterschenkel, 1);
const lochK = (x, y, z) => { const r = sqrt((x * 0.8) ** 2 + ((y + 18) * 0.72) ** 2) - 34 - 9 * noise(x * 0.07, y * 0.07, 2) - 5 * noise(x * 0.2, y * 0.05, 4); return z < -20 ? -r : -99; };   // aufgerissenes Knie
const bein = tuch(OS, 4, riss(12, 0.72, 0.016), (x, y, z) => FB(x, y, z) + naht(sqrt(z * z + (x < 0 ? 900 : 0)), 5, 1.5), 11);
const hautO = enger(oberschenkel, 14), hautU = relief(SU(8, enger(unterschenkel, 14), cone([0, 10, -46], [0, -290, -28], 13, 12)), sehnen(3, 1.6), 4);
const FW = falten([[-320, 60, 6.5], [30, 54, 4], [-120, 70, 2]], { a: 1.7, f: 40, s: 29, k: 1.6, cz: 6 });
const hosenbein = schlauch([[-448, 82, 92, 0], [-420, 80, 90, 3], [-300, 74, 82, 7], [-180, 75, 85, 11], [-60, 70, 79, 5], [0, 69, 77, 0], [40, 60, 67, 0], [66, 40, 46, 0], [78, 16, 18, 0]], { p: 2.1, r: 10 });
const wade = (loch) => tuch(hosenbein, 3, (x, y, z) => max(saum(-428, 9, 16)(x, y, z), riss(15, 0.74, 0.016)(x, y, z), loch ? lochK(x, y, z) : -99), FW, 13);
const schnitt = saum(-396, 21, 22);
const beinS = tuch(OS, 4, schnitt, FB, 11);
const fleisch = relief(SU(14, schlauch([[-424, 40, 44, 2], [-404, 62, 68, 2], [-370, 64, 71, 3], [-340, 60, 66, 4]], { p: 2.1, r: 14 }), ell(16, -424, 10, 24, 20, 20), ell(-22, -430, -8, 18, 24, 16)), (x, y, z) => 7 * noise(x * 0.05, y * 0.05, z * 0.05) + 3 * noise(x * 0.14, y * 0.08, z * 0.14), 11);
const knochen = relief(D(2, SU(5, cone([0, -380, 4], [2, -462, 0], 15, 14)), (x, y, z) => y + 470 + 16 * noise(x * 0.12, 2, z * 0.12), cone([2, -440, 0], [2, -500, 0], 7, 7)), (x, y, z) => 1.2 * noise(x * 0.15, y * 0.05, z * 0.15), 3);
// nackter Fuß: Ferse, Rist, Zehen
const zehen = [[-24, -166, 12], [-7, -172, 9], [8, -167, 8.4], [21, -158, 8], [32, -146, 7.6]];
const fuss = relief(SU(12, schlauch([[-20, 34, 38, 6], [20, 33, 38, 6], [60, 34, 40, 5], [90, 36, 42, 5]], { p: 2.1, r: 8 }), ell(0, -30, 30, 27, 23, 30), cone([0, 0, -10], [2, -34, -100], 29, 19), cone([-18, -38, -60], [-20, -44, -130], 15, 14), cone([18, -42, -30], [24, -46, -118], 15, 12), SU(3, ...zehen.map(([x, z, r]) => U(cone([x * 0.92, -40, z + 42], [x, -48, z], r * 0.95, r * 0.86), ell(x, -48, z - 2, r, r * 0.9, r * 1.25))))), (x, y, z) => { const s = sin(atan2(x, -z - 40) * 9); return (y > -44 && z < -20 ? 1.4 * s : 0) + 1.1 * noise(x * 0.07, y * 0.07, z * 0.07); }, 4);
const fussF = (x, y, z) => max(fuss(x, y, z), -59 - y);

export default {
  brust: { f: brust, b: [-262, 262, -118, 552, -134, 134], g: 4, tol: 0.7, len: 80, ltol: 5, h: 3 },
  hemd: { ...hemd, b: [-270, 270, -146, 520, -146, 146], g: 3.8, tol: 0.8, len: 80, ltol: 5, h: 3 },
  jacke: { ...jacke, b: [-280, 280, -140, 512, -156, 156], g: 4, tol: 0.8, len: 80, ltol: 5, h: 3 },
  kragenJ: { f: kragenJ, b: [-120, 120, 440, 534, -104, 104], g: 3, tol: 0.6, len: 70, ltol: 4, h: 2.5 },
  armO: { f: armO, b: [-66, 66, -320, 62, -66, 66], g: 3.2, tol: 0.5, len: 70, ltol: 4, h: 2.5 }, armU: { f: armU, b: [-52, 52, -270, 48, -52, 52], g: 2.8, tol: 0.4, len: 70, ltol: 3.5, h: 2.5 },
  aermelK: { ...aermel(-150, 12, 0.62, 3), b: [-84, 84, -200, 82, -84, 84], g: 3.4, tol: 0.7, len: 70, ltol: 5, h: 3 },
  aermelT: { ...aermel(-236, 40, 0.42, 7), b: [-84, 84, -320, 82, -84, 84], g: 3.4, tol: 0.7, len: 70, ltol: 5, h: 3 },
  aermelL: { ...aermel(-360, 2, 0.66, 11), b: [-84, 84, -334, 82, -84, 84], g: 3.4, tol: 0.7, len: 70, ltol: 5, h: 3 },
  unterS: { ...unterS, b: [-72, 72, -262, 66, -72, 72], g: 3.2, tol: 0.7, len: 70, ltol: 5, h: 2.5 },
  hand: { f: handF, b: [-74, 52, -420, -222, -100, 28], g: 1.9, tol: 0.35, len: 40, ltol: 2.4, h: 1.5 }, naegel: { f: naegel, b: [-74, 52, -430, -300, -104, 0], g: 1.6, tol: 0.4, len: 30, ltol: 2, h: 1 },
  bein: { ...bein, b: [-108, 112, -494, 98, -114, 122], g: 4.4, tol: 0.85, len: 90, ltol: 5, h: 3 }, hautO: { f: hautO, b: [-90, 90, -480, 80, -100, 100], g: 5, tol: 0.8, len: 90, ltol: 6, h: 3 },
  beinS: { ...beinS, b: [-108, 112, -430, 98, -114, 122], g: 4.4, tol: 0.85, len: 90, ltol: 5, h: 3 }, fleisch: { f: fleisch, b: [-84, 84, -466, -346, -88, 88], g: 3, tol: 0.5, len: 60, ltol: 4, h: 2.5 }, knochen: { f: knochen, b: [-26, 26, -484, -390, -26, 26], g: 2, tol: 0.35, len: 40, ltol: 2.5, h: 1.5 },
  wade: { ...wade(false), b: [-98, 98, -464, 84, -106, 112], g: 4, tol: 0.8, len: 80, ltol: 5, h: 3 }, wadeK: { ...wade(true), b: [-98, 98, -464, 84, -106, 112], g: 4, tol: 0.8, len: 80, ltol: 5, h: 3 },
  hautU: { f: hautU, b: [-72, 72, -330, 74, -82, 92], g: 3.6, tol: 0.5, len: 80, ltol: 4, h: 2.5 }, knoechel: { f: relief(schlauch([[-450, 32, 38, 4], [-400, 32, 37, 4], [-340, 38, 44, 6], [-300, 46, 52, 7]], { p: 2.1, r: 8 }), sehnen(3, 1.6), 4), b: [-56, 56, -456, -294, -56, 66], g: 3.2, tol: 0.5, len: 80, ltol: 4, h: 2.5 },
  fuss: { f: fussF, b: [-50, 50, -62, 92, -196, 66], g: 2.8, tol: 0.5, len: 60, ltol: 4, h: 2.5 },
};
