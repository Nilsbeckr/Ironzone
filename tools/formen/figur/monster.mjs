// Reißer (mm, Koordinaten der Gruppen in monster.js; -z vorn): ausgezehrter Leib auf sechs Beinen. Haut spannt sich über Rippen und Wirbel, an der rechten Flanke ist sie aufgerissen
// (Rippenbögen liegen frei), der Hinterleib hängt schwer durch. Augenloser, langer Schädel mit Jochbögen, gespaltener Unterkiefer, sehnige Beine mit Schienbeinkante.
import { U, SU, D, I, box, cone, both, ss, mix, clamp, rotx } from '../sdf.mjs';
import { schlauch, relief, auf, und, noise, fbm } from '../stoff.mjs';
const { abs, max, min, sqrt, sin, cos, atan2, exp } = Math;
const ell = (cx, cy, cz, a, b, c) => (x, y, z) => { const X = (x - cx) / a, Y = (y - cy) / b, Z = (z - cz) / c, q = sqrt(X * X + Y * Y + Z * Z); if (q < 0.05) return -min(a, b, c) * 0.95; const g = sqrt((X / a) ** 2 + (Y / b) ** 2 + (Z / c) ** 2) / q; return (q - 1) / g; };
/** Schlauch entlang z: Ringe [z, halbe Breite, halbe Höhe, Mitte y] */
const laengs = (R, o) => { const f = schlauch(R, o); return (x, y, z) => f(x, z, y); };
const kette = (P, r, k = 0) => { const L = P.slice(1).map((q, i) => cone(P[i], q, r[i], r[i + 1])); return k ? SU(k, ...L) : U(...L); };

// ---------------------------------------------------------------- Rumpf
const stamm = laengs([[-1090, 130, 120, 60], [-920, 290, 270, 60], [-600, 410, 370, 40], [-200, 390, 340, 10], [150, 235, 200, 30], [430, 300, 270, 10], [900, 470, 400, 10], [1380, 430, 370, 10], [1760, 210, 200, -20], [1960, 70, 70, -60]], { p: 2.15, r: 40 });
const huefte = both(U(cone([170, 60, -550], [400, 60, -550], 210, 135), cone([170, 20, 50], [455, 5, 50], 190, 130), cone([190, 40, 700], [430, 25, 700], 220, 135), cone([200, 30, -760], [420, 5, -780], 170, 115)));
const sack = SU(60, stamm, ell(0, -130, 1050, 380, 330, 520));
/** teure Teile nur in ihrem Bereich auswerten: außerhalb liefert t den groben Abstand zum Kasten */
const nur = (f, b) => (x, y, z) => { const X = max(b[0] - x, x - b[1], 0), Y = max(b[2] - y, y - b[3], 0), Z = max(b[4] - z, z - b[5], 0), d = sqrt(X * X + Y * Y + Z * Z); return d > 70 ? d : f(x, y, z); };
const wirbel = nur(U(...Array.from({ length: 21 }, (_, i) => { const z = -930 + i * 132, t = i / 20, y = 60 + (z < 0 ? 280 : z < 500 ? 215 + z * 0.12 : 350 - Math.max(0, z - 1000) * 0.2); return SU(22, ell(0, y + 14, z, 46, 58, 47), ell(0, y + 48, z + 26, 19, 58, 32)); })), [-50, 50, 180, 540, -990, 1780]);
const leib = SU(46, SU(110, sack, huefte), wirbel);
const rw = (z) => -760 + z * 128;   // Lage der Rippen
const rippen = (x, y, z) => { const a = abs(x), k = ss(-880, -760, z) * ss(120, -60, z) * ss(70, 200, a) * ss(-330, -120, y), w = z + 0.42 * (260 - y) - 60; return k * (30 * max(0, cos(w / 128 * 2 * Math.PI)) - 16); };
const fasern = (x, y, z) => { const w = atan2(y, x); return 7 * sin(w * 15 + 3.4 * noise(z * 0.0035, w * 1.4, 2)) * (0.35 + 0.65 * ss(-0.2, 0.3, noise(x * 0.004, y * 0.004, z * 0.003 + 6))); };
const runzeln = (x, y, z) => ss(300, 650, z) * 15 * abs(sin(z * 0.021 + 1.6 * noise(x * 0.004, y * 0.004, z * 0.003))) * ss(420, 60, y + 60);
const beulen = nur(U(...Array.from({ length: 26 }, (_, i) => { const a = i * 2.399, z = 520 + (i * 337 % 1130), r = 26 + (i * 53 % 44), rx = 380 * (1 - ((z - 1050) / 1150) ** 2), s = sin(a); return ell(cos(a) * rx * 0.98, -40 + s * 330 * (1 - ((z - 1050) / 1250) ** 2), z, r, r, r); })), [-450, 450, -440, 360, 440, 1720]);
const flanke = ell(425, 70, -390, 190, 195, 300), wunde2 = ell(-430, 110, 1080, 130, 120, 170), rissK = (f, a) => (x, y, z) => f(x, y, z) + a * noise(x * 0.011, y * 0.011, z * 0.011) + a * 0.5 * noise(x * 0.03, y * 0.03, z * 0.03);
const haut = relief(SU(26, leib, beulen), (x, y, z) => rippen(x, y, z) + fasern(x, y, z) + runzeln(x, y, z) + 12 * noise(x * 0.008, y * 0.008, z * 0.008) + 4 * noise(x * 0.028, y * 0.028, z * 0.028), 60);
const tiefe = (d) => (x, y, z) => leib(x, y, z) + d;
const offenF = (x, y, z) => max(rissK(flanke, 34)(x, y, z), -tiefe(62)(x, y, z)), offenW = (x, y, z) => max(rissK(wunde2, 26)(x, y, z), -tiefe(46)(x, y, z));
const voll = D(9, haut, offenF, offenW), grob = SU(110, sack, huefte), rumpf = (x, y, z) => { const d = grob(x, y, z); return d > 200 ? d - 130 : d < -150 ? d : voll(x, y, z); };
const rippe = (z0, s) => kette(Array.from({ length: 9 }, (_, i) => { const t = i / 8, a = 1.15 - t * 2.0, y = 40 + sin(a) * 335, z = z0 - 0.42 * (260 - y) + 60; const rx = 360 * (0.9 + 0.1 * ss(-800, -500, z0)); return [s * cos(a) * rx * 1.0, y, z]; }), [15, 19, 21, 21, 20, 19, 18, 16, 13], 6);
const rippenK = relief(U(...[-2, -1, 0, 1, 2].map((i) => rippe(-390 + i * 128, 1))), (x, y, z) => 2.4 * noise(x * 0.04, y * 0.04, z * 0.04) + 1.2 * noise(x * 0.12, y * 0.12, z * 0.12), 6);
const rippenF = (x, y, z) => { const d = flanke(x, y, z) - 34; return d > 40 ? d : max(rippenK(x, y, z), d); };

// ---------------------------------------------------------------- Hals (Ursprung Halsansatz, Kopf bei z = -320) und Kopf
const hals = relief(SU(30, laengs([[-380, 95, 92, 60], [-250, 108, 104, 50], [-80, 150, 145, 20], [120, 230, 215, 0], [220, 240, 220, -10]], { p: 2.1, r: 30 }), both(cone([120, 90, 110], [70, 120, -330], 60, 34)), both(cone([110, -110, 90], [66, -10, -330], 52, 30)), ell(0, -70, -130, 46, 60, 150)), (x, y, z) => { const w = atan2(y, x); return 7 * sin(w * 11 + 2 * noise(z * 0.008, w, 1)) + 5 * abs(sin(z * 0.045 + noise(x * 0.01, y * 0.01, 2) * 2)) + 3 * noise(x * 0.03, y * 0.03, z * 0.03); }, 18);
const schnauze = laengs([[-672, 34, 26, -26], [-600, 66, 46, -22], [-430, 88, 66, -4], [-250, 112, 92, 24], [-90, 142, 122, 48], [60, 134, 118, 50], [150, 92, 84, 40]], { p: 2.2, r: 22 });
const sch1 = SU(24, schnauze, ell(0, 78, -20, 124, 104, 165), both(cone([44, 96, -210], [104, 104, -110], 24, 28)));   // Schädeldach, Wülste über den leeren Höhlen
const sch2 = D(16, sch1, both(ell(128, 52, -178, 58, 40, 66)), both(ell(118, -34, -330, 44, 34, 120)), both(ell(142, 60, 10, 40, 60, 70)));
const sch3 = SU(9, sch2, both(kette([[96, 2, -268], [142, -4, -160], [150, 8, -40], [128, 30, 60]], [17, 19, 18, 22])), both(kette([[58, -34, -600], [84, -40, -430], [112, -42, -240], [122, -40, -90]], [17, 19, 21, 22])), (x, y, z) => cone([0, 158, -120], [0, 176, 70], 13, 15)(x, y, z));
const sch4 = D(7, sch3, both(ell(20, -14, -652, 10, 15, 36)), ell(0, -92, -330, 68, 62, 330));
const falte = (x, y, z) => { const n = z < -420 ? 3.4 * sin(z * 0.11 + 1.5 * noise(x * 0.03, y * 0.03, 1)) * ss(-60, 0, y) : 0, au = exp(-(((abs(x) - 118) / 60) ** 2) - ((y - 52) / 42) ** 2 - ((z + 178) / 60) ** 2); return n + au * 5 * sin((y - 52) * 0.35) + 5 * noise(x * 0.02, y * 0.02, z * 0.014) + 2 * noise(x * 0.07, y * 0.07, z * 0.05); };
const schaedel = relief(sch4, falte, 12);
const gaumen = relief(SU(14, both(kette([[34, -46, -610], [50, -52, -420], [66, -50, -180], [60, -40, 20]], [17, 24, 32, 40], 10)), ell(0, -22, -300, 60, 34, 330)), (x, y, z) => 5 * abs(sin(z * 0.07)) + 2 * noise(x * 0.05, y * 0.05, z * 0.05), 8);
const zunge = relief(kette([[0, -86, 40], [0, -88, -140], [6, -94, -300], [-6, -104, -430], [4, -122, -500]], [44, 40, 32, 22, 9], 14), (x, y, z) => -7 * ss(12, 0, abs(x)) * (y > -96 ? 1 : 0) + 2.4 * noise(x * 0.06, y * 0.06, z * 0.06) + 1.4 * noise(x * 0.16, y * 0.16, z * 0.16), 10);
// Unterkieferhälfte (rechte; Ursprung am Gelenk): Knochenast mit Muskel hinten, vorn schmal, Fleischrand um die Zähne
const kiefer = relief(D(5, SU(14, kette([[8, -2, 10], [30, -22, -120], [22, -26, -300], [-8, -16, -470], [-44, 0, -612]], [44, 40, 33, 27, 17], 12), cone([8, 0, 10], [26, 66, -26], 34, 20), ell(26, -26, -60, 34, 56, 100)), ell(-34, 26, -170, 30, 34, 200)), (x, y, z) => 4 * noise(x * 0.02, y * 0.02, z * 0.012) + 3 * sin(y * 0.16 + z * 0.02 + 2 * noise(x * 0.02, y * 0.02, z * 0.02)) + 1.6 * noise(x * 0.08, y * 0.08, z * 0.08), 10);

// ---------------------------------------------------------------- Beine und Fangarme (nach -y)
const sehne = (n, a, f = 0.004) => (x, y, z) => { const w = atan2(z, x); return a * sin(w * n + 3 * noise(y * f, w * 0.8, 1)) + a * 0.6 * noise(x * 0.03, y * 0.012, z * 0.03) + 1.4 * noise(x * 0.09, y * 0.04, z * 0.09); };
const oberbein = relief(SU(22, schlauch([[-1320, 58, 62], [-1260, 86, 92], [-1160, 66, 74], [-900, 70, 84], [-560, 108, 124], [-240, 126, 146], [0, 118, 134], [110, 60, 70]], { p: 2.1, r: 26 }), cone([74, -160, 40], [52, -860, 34], 66, 26), cone([-70, -220, -46], [-46, -920, -38], 62, 24), cone([-10, -120, 96], [0, -760, 62], 54, 22)), sehne(9, 5), 14);
const strang = relief(U(kette([[58, -640, 58], [70, -960, 74], [58, -1230, 62]], [17, 11, 18]), kette([[-60, -620, -60], [-76, -980, -70], [-60, -1230, -62]], [18, 12, 18]), kette([[-20, -700, 88], [-14, -1000, 92], [-20, -1240, 82]], [15, 9, 15])), (x, y, z) => 1.8 * sin(y * 0.09), 4);
const knieK = relief(SU(16, ell(0, -10, 0, 92, 88, 98), ell(0, 34, -62, 50, 60, 42), ell(52, -20, 24, 48, 56, 52), ell(-52, -20, 24, 48, 56, 52)), (x, y, z) => 5 * noise(x * 0.025, y * 0.025, z * 0.025) + 2.5 * noise(x * 0.08, y * 0.08, z * 0.08), 10);
const unterbein = relief(SU(14, schlauch([[-1660, 28, 30], [-1590, 46, 50], [-1500, 36, 42], [-1100, 38, 46], [-700, 50, 62], [-330, 72, 88], [-120, 82, 94], [20, 74, 84], [70, 40, 46]], { p: 2.05, r: 20 }), cone([44, -90, 34], [22, -780, 18], 44, 14), cone([-44, -120, 30], [-22, -860, 16], 42, 14)), sehne(7, 4), 12);
const kante = relief(kette([[0, -120, -84], [4, -420, -74], [0, -820, -52], [-3, -1200, -42], [0, -1560, -40]], [20, 17, 14, 12, 15], 6), (x, y, z) => 3 * noise(x * 0.05, y * 0.02, z * 0.05) + 1.4 * noise(x * 0.14, y * 0.05, z * 0.14), 6);
const dorne = U(...[0, 1, 2, 3, 4].map((i) => cone([0, -260 - i * 210, -76 + i * 8], [(i % 2 ? 9 : -9), -214 - i * 210, -138 + i * 11], 15 - i, 2)));
const oberarm = relief(SU(18, schlauch([[-880, 44, 48], [-840, 60, 66], [-770, 48, 54], [-480, 62, 72], [-200, 88, 102], [0, 92, 102], [80, 50, 56]], { p: 2.1, r: 20 }), cone([44, -120, 26], [30, -640, 20], 46, 16), cone([-40, -120, -26], [-28, -660, -22], 46, 16)), sehne(8, 4), 12);
const unterarm = relief(SU(12, schlauch([[-820, 36, 40], [-760, 44, 50], [-560, 36, 42], [-280, 50, 58], [-80, 62, 70], [20, 58, 64], [60, 34, 38]], { p: 2.1, r: 16 }), cone([28, -60, 20], [16, -560, 14], 34, 12)), sehne(7, 3.4), 10);
// Pranke (Ursprung = Handgelenk, Finger nach -y, Beugung nach -z)
const FING = [[-46, 8, -0.24], [0, -6, 0], [46, 8, 0.24]];
const pranke = relief(SU(12, ell(0, -40, 0, 66, 78, 42), cone([0, 40, 0], [0, -40, 0], 38, 52), ...FING.map(([x, z, k]) => kette([[x * 0.8, -70, z], [x + k * 90, -190, z - 34], [x + k * 170, -268, z - 96]], [31, 27, 22], 8)), kette([[58, -10, 20], [98, -74, -10], [104, -140, -62]], [27, 22, 18], 8), ...FING.map(([x, z, k]) => ell(x + k * 90, -190, z - 28, 32, 32, 32))), (x, y, z) => 4 * noise(x * 0.03, y * 0.03, z * 0.03) + 2 * abs(sin(y * 0.12)) + 1.6 * noise(x * 0.1, y * 0.1, z * 0.1), 9);
export default {
  rumpf: { f: rumpf, b: [-620, 620, -560, 560, -1130, 2000], g: 18, tol: 1.9, len: 170, ltol: 9, h: 9 },
  rippen: { f: rippenF, b: [80, 420, -320, 420, -780, 60], g: 9, tol: 1.3, len: 110, ltol: 4, h: 5 },
  hals: { f: hals, b: [-270, 270, -260, 250, -420, 260], g: 8, tol: 1.2, len: 110, ltol: 6, h: 6 },
  schaedel: { f: schaedel, b: [-190, 190, -80, 210, -710, 190], g: 7, tol: 0.7, len: 90, ltol: 4, h: 4 }, gaumen: { f: gaumen, b: [-110, 110, -100, 40, -650, 90], g: 6, tol: 1, len: 90, ltol: 5, h: 5 },
  zunge: { f: zunge, b: [-60, 60, -150, -30, -530, 100], g: 5, tol: 0.8, len: 80, ltol: 4, h: 4 }, kiefer: { f: kiefer, b: [-80, 90, -110, 110, -650, 70], g: 4.6, tol: 0.7, len: 80, ltol: 4, h: 4 },
  oberbein: { f: oberbein, b: [-170, 170, -1350, 130, -180, 190], g: 8, tol: 1.3, len: 140, ltol: 5, h: 6 }, strang: { f: strang, b: [-110, 110, -1270, -590, -100, 120], g: 5, tol: 1, len: 120, ltol: 4, h: 4 }, knie: { f: knieK, b: [-120, 120, -110, 110, -120, 110], g: 6, tol: 1, len: 90, ltol: 5, h: 5 },
  unterbein: { f: unterbein, b: [-110, 110, -1680, 90, -120, 120], g: 6.5, tol: 1.1, len: 140, ltol: 4, h: 5 }, kante: { f: U(kante, dorne), b: [-40, 40, -1600, -80, -160, -20], g: 5, tol: 1, len: 120, ltol: 4, h: 4 },
  oberarm: { f: oberarm, b: [-120, 120, -910, 100, -130, 130], g: 6.5, tol: 1.1, len: 120, ltol: 4, h: 5 }, unterarm: { f: unterarm, b: [-80, 80, -840, 80, -90, 90], g: 6, tol: 1, len: 120, ltol: 4, h: 5 }, pranke: { f: pranke, b: [-150, 150, -310, 90, -150, 70], g: 5, tol: 0.8, len: 80, ltol: 4, h: 4 },
};
