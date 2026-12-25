// Rumpf: Kampfhemd mit Falten, Plattenträger mit Gewebebändern, Magazintaschen, Funkgerät, Rucksack
import { U, SU, D, I, box, cone, poly, fil, move, rotx, both, cylx, cyly, cylz, rrect, ss, mix, clamp, extz, grow } from '../sdf.mjs';
import { schlauch, falten, relief, auf, quer, laengs, und, molle, naht, noise } from '../stoff.mjs';
import { rumpf } from './koerper.mjs';
const { abs, max, min, sqrt } = Math;
const F1 = falten([[-40, 70, 7], [60, 60, 6], [455, 40, 4]], { a: 3, f: 46, s: 2, k: 1.9 });
const hemd = relief(U(rumpf, auf(rumpf, 5, quer(508, 552), 4)), F1, 10);
// --- Plattenträger: vorn und hinten SAPI-Platte (abgeschrägte Ecken), Bauchgurt, Schulterträger
const sapi = poly(fil([[-134, 84], [134, 84], [139, 300], [92, 384], [-92, 384], [-139, 300]], 16)), S = rumpf;
const vorn = (x, y, z) => max(sapi(x, y), z + 20), hinten = (x, y, z) => max(sapi(x, y - 4), 20 - z);
const reihen = molle(92), gurt = molle(108);
const platte = SU(5, auf(S, 33, vorn, 11), auf(S, 30, hinten, 11), relief(auf(S, 15, quer(106, 250), 6), (x, y, z) => (abs(x) > 110 ? gurt(z * 1.02, y) : 0), 3), auf(S, (x, y) => 15 + 5 * ss(470, 440, y), und((x, y, z) => abs(abs(x) - 101) - 29, (x, y) => 350 - y, (x, y) => y - 520), 6));
const weste = relief(platte, (x, y, z) => { const v = abs(z) > 100 && abs(x) < 130 ? reihen(x, y) * ss(388, 372, y) * ss(80, 92, y) : 0; return v + noise(x * 0.02, y * 0.02, z * 0.02) * 1.6; }, 6);
// --- Taschen (stehen auf der Frontplatte bzw. dem Bauchgurt)
const zf = (y) => -154 - 2 * ss(150, 260, y);
const mag = (cx) => { const b = SU(3, box(cx - 38, cx + 38, 100, 218, -192, -148, 9), box(cx - 40, cx + 40, 100, 122, -194, -148, 7)); return relief(b, (x, y, z) => (z < -170 ? 2.4 * (1 - ss(0, 34, abs(x - cx)) ** 2) - 1.5 * ss(3.2, 1.6, abs(y - 160)) + naht(abs(x - cx) - 31, 1.6, 0.9) : 0), 4); };
const kasten = (x0, x1, y0, y1, z0, z1, r, klappe, vz = -1) => { const zf0 = vz < 0 ? z0 : z1; return relief(U(box(x0, x1, y0, y1, z0, z1, r), box(x0 - 2.5, x1 + 2.5, y1 - klappe, y1 + 3, vz < 0 ? z0 - 4 : z0, vz < 0 ? z1 : z1 + 4, r * 0.7)), (x, y, z) => 1.8 * noise(x * 0.035, y * 0.03, z * 0.035 + 5) + (abs(z - zf0) < 14 ? 2 * (1 - (2 * (x - (x0 + x1) / 2) / (x1 - x0)) ** 2) : 0), 4); };
const taschen = U(mag(-84), mag(0), mag(84), kasten(-122, 36, 268, 352, -188, -148, 8, 30), rotx(kasten(-262, -196, 90, 226, -62, 34, 12, 40), 0, 0, 0), kasten(196, 250, 104, 250, -50, 24, 10, 8), kasten(200, 264, 96, 206, 34, 106, 14, 34));
const magazine = U(...[-84, 0, 84].map((c) => both(box(c - 31, c + 31, 190, 254, -186, -156, 3))).slice(0, 0), ...[-84, 0, 84].map((c) => D(1.2, box(c - 31, c + 31, 190, 252, -185, -157, 4), box(c - 24, c + 24, 236, 260, -178, -164, 2))));
// --- Gurte, Schnallen, Funkgerät
const lasche = (cx) => U(box(cx - 9, cx + 9, 196, 240, -197, -193.5, 1.2), box(cx - 38.5, cx + 38.5, 157, 163, -195, -150, 1.5));
const gurte = U(lasche(-84), lasche(0), lasche(84), auf(platte, 3, und((x) => abs(abs(x) - 101) - 13, (x, y) => 330 - y, (x, y, z) => z + 30, (x, y) => y - 470), 1.5), auf(platte, 3, und(quer(376, 392), (x, y, z) => abs(x) - 86, (x, y, z) => z + 40), 1.5),
  box(-240, -218, 100, 236, -66, -62, 1.5), box(120, 128, 360, 420, -150, -120, 3));
const schnallen = U(...[-101, 101].map((c) => D(1, box(c - 21, c + 21, 398, 436, -172, -140, 4), box(c - 13, c + 13, 408, 426, -190, -120, 2))), box(208, 240, 236, 300, -42, 14, 7), cyly(7, 296, 326, 216, -28, 3), cyly(5.5, 296, 316, 232, -26, 2), cone([216, 320, -28], [212, 560, -40], 3.4, 2.2), box(76, 106, 330, 376, -178, -150, 6), cone([92, 372, -164], [150, 446, -80], 3, 3), cone([150, 446, -80], [214, 300, -20], 3, 3));
const flicken = U(auf(platte, 3.4, und(sapi, (x, y, z) => abs(x + 40) - 62, quer(358, 379), (x, y, z) => z + 40), 1.4), box(-96, -26, 296, 336, -194.5, -188, 1.5));
// --- Rucksack: Hauptfach mit rundem Deckel, Fronttasche, Seitentaschen, Reißverschlüsse, Kompressionsriemen
const px = 30, hf = schlauch([[84, 128, 66, 226], [110, 146, 78, 228], [240, 152, 86, 232], [380, 148, 82, 230], [440, 134, 72, 224], [474, 100, 52, 214]], { p: 3.4, r: 26 }), ft = schlauch([[104, 100, 34, 300], [122, 112, 40, 302], [230, 114, 42, 304], [286, 104, 34, 300]], { p: 3.2, r: 18 });
const ruck = relief(SU(8, hf, ft, both(schlauch([[106, 34, 46, 232, 158], [124, 40, 54, 232, 158], [220, 40, 54, 232, 156], [250, 34, 46, 232, 152]], { p: 3, r: 14 })), schlauch([[392, 96, 26, 298], [404, 104, 32, 298], [430, 100, 28, 290]], { p: 3, r: 12 })), (x, y, z) => 3.6 * noise(x * 0.018, y * 0.016, z * 0.018) + 1.8 * noise(x * 0.05, y * 0.045 + 3, z * 0.05) + (z > 250 ? naht(sqrt((max(0, abs(x) - 70)) ** 2 + max(0, abs(y - 300) - 110) ** 2) - 44, 2.4, 1.6) : 0), 8);
const riemen = U(auf(hf, 6, und((x) => abs(abs(x) - 78) - 11, (x, y, z) => 200 - z), 2), auf(U(hf, ft), 5, und(quer(338, 356), (x, y, z) => 180 - z), 2), auf(S, 24, und((x) => abs(abs(x) - 118) - 24, (x, y) => 300 - y, (x, y) => y - 540, (x, y, z) => z - 160), 6), cylx(9, -46, 46, 482, 206, 5));
const rolle = relief(cylx(58, -178, 178, 524, 226, 22), (x, y, z) => { const a = Math.atan2(y - 524, z - 226); return 3 * noise(x * 0.012, a * 2.2, 3) + naht(abs(abs(x) - 96), 9, 5) + (abs(x) > 150 ? 2.5 * Math.sin(a * 2 + sqrt((y - 524) ** 2 + (z - 226) ** 2) * 0.35) : 0); }, 8);
const rollgurt = both(cylx(56.5, 86, 106, 524, 226, 3));
export { platte };
export default {
  hemd: { f: hemd, b: [-275, 275, -118, 560, -145, 145], g: 4.5, tol: 0.85, len: 90, ltol: 5, h: 3 },
  weste: { f: weste, b: [-222, 222, 76, 530, -172, 170], g: 3.2, tol: 0.75, len: 110, ltol: 4, h: 2.5, hide: (x, y, z) => S(x, y, z), hideE: 5 },
  taschen: { f: taschen, b: [-270, 270, 84, 360, -204, 112], g: 3, tol: 0.55, len: 110, ltol: 4, h: 2.5, hide: platte, hideE: 2 },
  magazine: { f: magazine, b: [-120, 120, 186, 256, -190, -152], g: 1.8, tol: 0.2, len: 90, ltol: 3, h: 1.5, hide: taschen, hideE: 1 },
  gurte: { f: gurte, b: [-246, 180, 94, 520, -200, 40], g: 2, tol: 0.25, len: 90, ltol: 3, h: 1.5, hide: U(platte, taschen), hideE: 0.8 },
  schnallen: { f: schnallen, b: [-126, 246, 230, 566, -194, 20], g: 1.9, tol: 0.5, len: 90, ltol: 3, h: 1.5, hide: U(platte, taschen), hideE: 1 },
  flicken: { f: flicken, b: [-104, 26, 292, 384, -198, -120], g: 1.8, tol: 0.25, len: 90, ltol: 3, h: 1.5, hide: U(platte, taschen), hideE: 0.8 },
  rucksack: { f: ruck, b: [-206, 206, 78, 480, 140, 352], g: 4, tol: 0.8, len: 100, ltol: 5, h: 3 },
  riemen: { f: riemen, b: [-160, 160, 70, 546, -140, 356], g: 2.6, tol: 0.4, len: 90, ltol: 4, h: 2, hide: U(hf, ft, platte), hideE: 1 },
  rolle: { f: rolle, b: [-184, 184, 460, 588, 160, 292], g: 3.2, tol: 0.8, len: 90, ltol: 5, h: 3 },
  rollgurt: { f: rollgurt, b: [-110, 110, 462, 586, 164, 288], g: 2.4, tol: 0.3, len: 90, ltol: 3, h: 2, hide: rolle, hideE: 1 },
};
