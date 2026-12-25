// Limousine der 80er/90er Jahre (eigener Entwurf, keine Marke): flache Haube, kantiges Heck, rechteckige Leuchten, schwarze Stoßfänger, Stahlfelgen
import { U, SU, D, box, both, cylx, cyly, cylz, cone, ext, extz, rrect, fil, move, rotx, roty, ss, poly } from '../sdf.mjs';
import { auf, und, quer, relief, noise } from '../stoff.mjs';
import { auto, radsatz, sitz, lenkrad, mulden } from '../fahrzeug.mjs';
import { baender } from '../leisten.mjs';
const { abs, max, min } = Math;
const W = (z, y) => { const q = max(0, (z - 140) / 92), h = max(0, (-z - 140) / 92), o = max(0, (y - 62) / 38), u = max(0, (44 - y) / 22); return 87.5 - 14 * q ** 2.3 - 11 * h ** 2.3 - 4.2 * o * o - 3.2 * u * u; };
const Wd = (z, y) => 78.5 - 0.31 * (y - 94) - 2.6 * ((z + 45) / 90) ** 2;
const unten = [[218, 24], [228, 31], [231, 47], [229, 58], [222, 72], [197, 79.5], [150, 86.5], [92, 93.5], [60, 95], [-60, 97], [-150, 97.5], [-206, 96.5], [-225, 92], [-230, 78], [-231, 50], [-227, 31], [-216, 24]];
const dach = [[104, 80], [94, 93], [20, 139.8, 26], [-14, 146, 60], [-52, 147.6, 90], [-90, 145.8, 60], [-117, 140.4, 24], [-170, 93], [-176, 80]];
const lampe = (x0, x1, y0, y1, v, r = 2) => { const p = poly(rrect(x0, x1, y0, y1, r)); return (x, y, z) => max(p(abs(x), y), v > 0 ? 150 - z : z + 150); };
const SW = lampe(39, 69, 56.5, 69.5, 1), BL = und(lampe(71, 96, 56.5, 69.5, 1), (x, y, z) => 203 - z), RL = lampe(43, 69, 61, 79, -1), OL = und(lampe(70.4, 96, 61, 79, -1), (x, y, z) => z + 206), WL = lampe(33, 42, 61, 79, -1);
const GR = (x, y, z) => max(box(-36, 36, 57, 69.5, 150, 260, 2)(x, y, z)), KZ = box(-27, 27, 62.5, 75.5, -260, -180, 1.5), GM = [[-14, 80.5], [-110, 80.5]];

const tief = (k, roh, reg, t) => D(0.5, k, (x, y, z) => max(reg(x, y, z), -roh(x, y, z) - t));
const schnitt = (k, roh) => { let f = k; for (const [r, t] of [[SW, 7], [GR, 6], [KZ, 1.6]]) f = tief(f, roh, r, t); return mulden(f, roh, GM); };
const A = auto({ AV: 137, AH: -133, RW: 33, WY: 33, boden: 24, guertel: 94, kz0: -128, kz1: 82, unten, W, dach, Wd, rk: 7, rd: 9, kante: 2.5, schnitt, g: 1.6, box: [-94, 94, 18, 152, -236, 236],
  fs: [[94, 93], [18, 139.5]], rs: [[-170, 93], [-117, 140.5]], as: 6.5, hs: 9,
  seiten: [{ p: [[72, 97.5], [17, 134.5], [-36, 139], [-36, 97.8]] }, { p: [[-46, 97.8], [-46, 139.4], [-96, 137], [-125, 98.2]] }],
  tueren: [[[78, 95], [74, 80], [73, 48], [67, 31], [-41, 31], [-41, 142], [15, 139]], [[-41, 31], [-41, 142], [-99, 140.5], [-131, 97], [-125, 84], [-106, 74], [-92, 52], [-89, 31]]],
  fugen: [{ ax: 1, from: 170, to: 40, p: [[-71, 98], [-68, 205], [-60, 214], [60, 214], [68, 205], [71, 98]] }, { ax: 1, from: 170, to: 40, p: [[-64, -172], [-64, -222]] }, { ax: 1, from: 170, to: 40, p: [[64, -172], [64, -222]] }, { ax: 2, from: -260, to: -120, p: [[-64, 93], [-63, 58.5], [63, 58.5], [64, 93]] },
    { ax: 0, einseitig: true, p: Array.from({ length: 24 }, (_, i) => [-166 + 7.5 * Math.cos(i / 24 * 6.2832), 82 + 6.5 * Math.sin(i / 24 * 6.2832)]), zu: true }],
  sitz: [-37, 37] });
const { roh, F, k } = A, haut = (reg, a, b) => (x, y, z) => max(reg(x, y, z), roh(x, y, z) - a, -roh(x, y, z) - b), riff = (f, u, t = 1.9, h = 0.16) => relief(f, (x, y, z) => h * Math.cos((u === 'x' ? x : y) * 6.2832 / t), 1);
const vorn = (x, y, z) => 179 - z, hinten = (x, y, z) => z + 175;
// Stoßfänger mit Chromstreifen, Schutzleisten, Schweller
const stossV = SU(1.5, auf(roh, 5.2, und(quer(31, 48), vorn), 2.6), box(-60, 60, 24, 34, 214, 230, 3)), stossH = SU(1.5, auf(roh, 5.2, und(quer(31, 50), hinten), 2.6), box(-60, 60, 24, 34, -230, -216, 3));
const kunst = U(D(0.6, U(stossV, stossH), box(-27, 27, 34.5, 47, 232, 260, 1), both(box(38, 62, 26, 30.5, 226, 260, 1.4))), auf(roh, 1.5, und(quer(52, 57.5), (x, y, z) => max(z - 96, -90 - z)), 0.8), auf(roh, 0.8, und(quer(25, 30.5), (x, y, z) => max(z - 95, -89 - z)), 0.4),
  both(U(cone([79, 101, 69], [88, 102.5, 66], 2.2, 1.8))), ...[1, -1].map((s) => cone([s * 30 - 26, 95.6, 90.5], [s * 30 + 18, 97.4, 87.5], 0.75, 0.6)), ...[1, -1].map((s) => cone([s * 30 - 28, 95.2, 93], [s * 30 - 4, 97.2, 88.6], 0.8, 0.6)), cylz(0.35, -1, 1, { cx: 0, cy: -500 }));
const spiegel = both(D(0.6, (() => { const b = box(86, 103, 97, 110, 60, 70, 4); return (x, y, z) => b(x, y, z) + (z > 65 ? 0.02 * (z - 65) ** 2 : 0); })(), box(87.6, 101.4, 98.6, 108.4, 40, 61, 1.5)));
const chrom = U(und(auf(roh, 6.1, und(quer(38.6, 41), (x, y, z) => 182 - abs(z)), 0.6), (x, y, z) => -(roh(x, y, z) - 4.4)), D(0.3, box(-37, 37, 56, 70.5, 222, 229.6, 2.2), box(-34.8, 34.8, 58.2, 68.3, 200, 240, 1)), ...[-14, -110].map((z) => both((x, y, zz) => { const d = roh(x, y, zz); return max(abs(d + 0.1) - 0.55, ((zz - z) / 8.6) ** 2 * 3 - 3, abs(y - 81.2) - 1.15); })),
  both(cylx(2.1, 80, 87.2, 73.5, -14, 0.4)), both(box(87.4, 101.6, 98.4, 108.6, 60.6, 61.4, 0.2)));
const grill = U(...[59.4, 61.6, 63.8, 66, 68].map((y) => box(-35, 35, y - 0.35, y + 0.35, 222.6, 226, 0.2)), ...[-24, -12, 0, 12, 24].map((x) => box(x - 0.4, x + 0.4, 58, 69, 222, 225, 0.2)), box(-35.5, 35.5, 57.5, 69.2, 219.5, 221.5, 0.3));
const refl = U(...[-1, 1].map((s) => { const c = s * 54, p = box(c - 14.7, c + 14.7, 56.8, 69.2, 210, 230, 1.8); return D(0.4, (x, y, z) => max(p(x, y, z), roh(x, y, z) + 1.6), (x, y, z) => { const q = ((x - c) / 13.6) ** 2 + ((y - 63) / 6) ** 2; return (q - 1) * 5 + max(0, -roh(x, y, z) - 4.6) * 3; }); })), birne = both(U(cylz(1.6, 219, 225, { cx: 54, cy: 63, r: 1 }), cylz(3, 219, 221.6, { cx: 54, cy: 63, r: 0.6 })));
F.kunststoff = { f: kunst, b: [-100, 100, 20, 104, -242, 242], g: 1.25, tol: 0.06, len: 60, ltol: 1, h: 0.9, hide: roh, hideE: 1.4 };
F.spiegel = { f: spiegel, b: [-105, 105, 95, 112, 56, 74], g: 0.9, tol: 0.05, len: 20, ltol: 0.9, h: 0.8 };
F.chrom = { f: chrom, b: [-104, 104, 36, 110, -242, 242], g: 0.85, tol: 0.06, len: 60, ltol: 0.6, h: 0.5, hide: k, hideE: 0.6 };
F.grill = { f: grill, b: [-37, 37, 56, 71, 218, 228], g: 0.55, tol: 0.05, len: 40, ltol: 0.6, h: 0.4 };
F.reflektor = { f: refl, b: [-72, 72, 55, 71, 212, 230], g: 0.7, tol: 0.06, len: 12, ltol: 0.6, h: 0.5 };
F.birne = { f: birne, b: [-60, 60, 58, 68, 218, 227], g: 0.5, tol: 0.05, len: 10, ltol: 0.6, h: 0.4 };
F.rot = { f: riff(haut(RL, 0.35, 2), 'y', 2.6), b: [-90, 90, 58, 82, -236, -196], g: 0.55, tol: 0.05, len: 24, ltol: 0.5, h: 0.4 };
F.orange = { f: U(riff(haut(BL, 0.3, 2), 'y', 2.4), riff(haut(OL, 0.35, 2), 'y', 2.6)), b: [-94, 94, 54, 82, -236, 232], g: 0.75, tol: 0.09, len: 24, ltol: 0.6, h: 0.5 };
F.weiss = { f: U(riff(haut(WL, 0.35, 2), 'y', 2.6)), b: [-44, 44, 58, 82, -236, -222], g: 0.55, tol: 0.05, len: 24, ltol: 0.5, h: 0.4 };
F.schild = { f: U(box(-26, 26, 35.4, 46.4, 234.4, 235.6, 0.5), box(-26, 26, 63.4, 74.6, -230.6, -229.2, 0.5)), b: [-27, 27, 34, 76, -232, 237], g: 1, tol: 0.05, len: 60, ltol: 0.3, h: 0.5 };
// Innenraum
const dash = SU(3, box(-73, 73, 72, 92, 62, 86, 5), box(-60, -14, 88, 99, 58, 76, 5)), innen = U(D(0.6, dash, box(-52, -22, 80, 95, 52, 59.6, 1.5), box(-10, 12, 76, 88, 50, 63.4, 1), box(24, 62, 74, 84, 50, 62.8, 1)), box(-72, 72, 30, 36, -126, 78, 2), SU(4, box(-9, 9, 34, 56, -40, 66, 4), box(-7, 7, 50, 62, -36, -6, 3)), cone([0, 56, 18], [0, 72, 22], 1.1, 1), (x, y, z) => Math.hypot(x, y - 74, z - 22.5) - 3,
  both(SU(2, box(73, 77, 36, 94, -36, 66, 1), box(67, 75, 62, 67, -26, 34, 2))), both(SU(2, box(73, 77, 50, 94, -118, -46, 1), box(67, 75, 64, 69, -100, -56, 2))), box(-64, 64, 90, 93, -150, -118, 1), lenkrad(-37, 92, 46, -0.42), both(cylz(0.3, 0, 1, { cy: -500 })));
const VS = move(sitz(), 0, 40, 14), VS2 = both(move(VS, 37, 0, 0)), bank = relief(U(SU(3, box(-62, 62, 40, 54, -118, -72, 6), rotx(box(-62, 62, 50, 96, -124, -112, 6), -0.24, 52, -116)), both(rotx(box(24, 48, 94, 108, -122, -114, 4), -0.24, 52, -116))), (x, y, z) => 0.5 * noise(x * 0.08, y * 0.08, z * 0.08) - 0.7 * ss(1.4, 0.4, abs(abs(x) - 21)), 1.4);
F.innen = { f: innen, b: [-79, 79, 28, 113, -152, 90], g: 1.5, tol: 0.2, len: 50, ltol: 1.8, h: 1 };
F.sitze = { f: U(VS2, bank), b: [-66, 66, 38, 128, -146, 18], g: 1.7, tol: 0.28, len: 40, ltol: 2, h: 1.4 };
F.himmel = { f: und((x, y, z) => abs(A.ober(x, y, z) + 6) - 1.5, (x, y) => 130 - y), b: [-70, 70, 127, 146, -118, 24], g: 1.5, tol: 0.3, len: 60, ltol: 2, h: 1.5 };
F.innenspiegel = { f: U(box(-11, 11, 128, 134, 8, 11, 1.4), cone([0, 131, 11], [0, 138, 18], 0.8)), b: [-12, 12, 126, 140, 6, 20], g: 0.8, tol: 0.06, len: 20, ltol: 0.6, h: 0.6 };
Object.assign(F, radsatz(33, 19, 18.2, { n: 46, loecher: 10, lr: 1.7, lang: 1.5 }));
F.karosse.m.lampen = [-1, 1].map((s) => [[s * 39.6, 57, 0], [s * 68.6, 57, 0], [s * 68.6, 69, 0], [s * 39.6, 69, 0]].map(([x, y]) => { let z = 260; while (roh(x, y, z) > -0.4) z -= 0.05; return [x / 100, y / 100, +(z / 100).toFixed(4)]; }));
export default F;
