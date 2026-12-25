// Kastenwagen (eigener Entwurf): kurze Nase, geschlossener Laderaum mit Sicken, Schiebetür mit Laufschiene, zwei Hecktüren mit Fenstern
import { U, SU, D, box, both, cylx, cyly, cylz, cone, rrect, move, rotx, poly, ss } from '../sdf.mjs';
import { auf, und, quer, relief, noise } from '../stoff.mjs';
import { auto, radsatz, sitz, lenkrad, mulden } from '../fahrzeug.mjs';
const { abs, max, min } = Math;
const W = (z, y) => { const q = max(0, (z - 140) / 104), h = max(0, (-z - 215) / 42), o = max(0, (y - 80) / 34), u = max(0, (46 - y) / 22); return 92 - 13 * q ** 2.3 - 3.5 * h ** 2.4 - 0.8 * o * o - 2.2 * u * u; };
const Wd = (z, y) => 90.5 - 0.075 * (y - 104) - 11 * max(0, (z - 110) / 100) ** 1.8;
const unten = [[234, 26], [241, 36], [243, 56], [238, 74], [222, 90], [198, 104], [150, 108], [-250, 108], [-255, 104], [-256, 40], [-250, 26]];
const dach = [[214, 84], [203, 102], [142, 180, 22], [104, 194, 60], [40, 198.5, 160], [-200, 198.5, 40], [-247, 193, 10], [-254, 104], [-254, 86]];
const feld = (x0, x1, y0, y1, v, r = 1.5) => { const p = poly(rrect(x0, x1, y0, y1, r)); return (x, y, z) => max(p(abs(x), y), v > 0 ? 150 - z : z + 200); };
const SW = feld(44, 72, 68, 83, 1, 3), BL = und(feld(73.6, 96, 68, 83, 1), (x, y, z) => 216 - z), GR = (x, y, z) => max(box(-40, 40, 70, 81, 150, 270, 2)(x, y, z)), RL = und(feld(78, 97, 96, 122, -1), (x, y, z) => z + 238), RO = und(feld(78, 97, 82, 94.4, -1), (x, y, z) => z + 238), KZ = box(-26, 26, 66, 78, -290, -220, 1.2);
const GM = [[88, 96], [44, 96]];
const pr = (z0, z1, y0, y1) => { const p = poly(rrect(z0, z1, y0, y1, 7)); return (x, y, z) => max(p(z, y), 60 - abs(x)); }, SI = [pr(-30, 46, 122, 176), pr(-128, -44, 122, 176), pr(-232, -142, 122, 176)], schiene = (x, y, z) => max(abs(y - 110) - 1.4, abs(z + 95) - 128);
const tief = (k, roh, reg, t) => D(0.5, k, (x, y, z) => max(reg(x, y, z), -roh(x, y, z) - t));
const schnitt = (k, roh) => { let f = k; for (const [r, t] of [[SW, 7], [GR, 5], [KZ, 1.4], [schiene, 1.6], ...SI.map((s) => [s, 0.9])]) f = tief(f, roh, r, t); return mulden(f, roh, GM); };
const A = auto({ AV: 142, AH: -158, RW: 34, WY: 34, boden: 26, guertel: 106, kz0: 40, kz1: 190, unten, W, dach, Wd, rk: 7, rd: 11, fu: 7, fd: 7, kante: 2.4, schnitt, spur: 79, g: 1.9, box: [-98, 98, 18, 204, -262, 248],
  fs: [[203, 102], [142, 181], 0.09, 0.9], as: 8,
  seiten: [{ p: [[174, 110], [131, 163], [98, 170], [54, 170.5], [54, 110]], r: 6 }],
  tueren: [[[182, 108], [184, 90], [184, 66], [98, 66, 0], [98, 34], [49, 34], [49, 175], [101, 175], [135, 167]].map((p) => p.slice(0, 2)), [[47, 34], [47, 182], [-46, 182], [-46, 34]]],
  fugen: [{ ax: 1, from: 210, to: 60, p: [[-66, 198], [-62, 226], [62, 226], [66, 198]] }, { ax: 2, from: -300, to: -180, p: [[0, 190], [0, 34]] }, { ax: 2, from: -300, to: -180, p: [[-78, 188], [-79, 34], [79, 34], [78, 188]], zu: true }, { ax: 0, einseitig: true, p: [[-150, 74], [-150, 90], [-168, 90], [-168, 74]], zu: true }] });
const { roh, F, k } = A, haut = (reg, a, b) => (x, y, z) => max(reg(x, y, z), roh(x, y, z) - a, -roh(x, y, z) - b), riff = (f, t = 1.9, h = 0.16) => relief(f, (x, y, z) => h * Math.cos(y * 6.2832 / t), 1);
const kunst = U(SU(1.5, auf(roh, 5, und(quer(32, 58), (x, y, z) => 190 - z), 3), box(-64, 64, 24, 36, 226, 242, 3)), SU(1.4, auf(roh, 4.6, und(quer(32, 50), (x, y, z) => z + 206), 2.4), box(-60, 60, 48.5, 51.5, -266, -252, 1)), auf(roh, 1.5, und(quer(58, 68), (x, y, z) => max(z - 96, -112 - z)), 0.8), ...[1, -1].map((s) => cone([s * 30 - 30, 104.8, 203.4], [s * 30 + 20, 108, 200], 0.85, 0.7)), both(cone([84, 122, 158], [96, 126, 156], 2.6, 2.2)), both(SU(1, box(93, 109, 112, 140, 150, 159, 3))), both(box(76, 81, 40, 60, -258, -254.6, 1)));
F.kunststoff = { f: D(0.6, kunst, box(-27, 27, 40, 52, 246, 270, 1), both(box(92, 111, 114, 138, 130, 151, 1.5))), b: [-112, 112, 20, 142, -270, 250], g: 1.4, tol: 0.09, len: 60, ltol: 1.1, h: 1, hide: roh, hideE: 1.6 };
F.chrom = { f: U(both(box(94.6, 107.4, 115, 137, 150.6, 151.6, 0.2)), ...GM.map(([z]) => both((x, y, zz) => { const d = roh(x, y, zz); return max(abs(d + 0.1) - 0.6, abs(zz - z) - 8.4, abs(y - 96.6) - 1.3); })), both((x, y, z) => max(abs(y - 110) - 0.9, abs(z + 95) - 127, abs(roh(x, y, z) + 1) - 0.5)), box(3, 5, 96, 122, -258.4, -255, 0.5), both(U(...[60, 120, 168].map((y) => cyly(1.2, y - 4, y + 4, 80.6, -254.6, 0.4)))), cylz(2.4, -262, -230, { cx: 48, cy: 23, r: 0.6 })), b: [-110, 110, 18, 176, -264, 154], g: 0.95, tol: 0.08, len: 60, ltol: 0.7, h: 0.5, hide: k, hideE: 0.6 };
F.grill = { f: U(...[72, 74.4, 76.8, 79.2].map((y) => box(-39.4, 39.4, y - 0.5, y + 0.5, 231, 236, 0.3)), box(-39.6, 39.6, 70.4, 80.6, 229.6, 231.4, 0.3)), b: [-41, 41, 69, 82, 229, 238], g: 0.65, tol: 0.06, len: 40, ltol: 0.6, h: 0.4 };
F.reflektor = { f: U(...[-1, 1].map((s) => { const c = s * 58, p = box(c - 13.6, c + 13.6, 68.4, 82.6, 214, 242, 2.6); return D(0.4, (x, y, z) => max(p(x, y, z), roh(x, y, z) + 1.6), (x, y, z) => { const q = ((x - c) / 12.6) ** 2 + ((y - 75.5) / 6.6) ** 2; return (q - 1) * 5 + max(0, -roh(x, y, z) - 4.6) * 3; }); })), b: [-73, 73, 67, 84, 212, 242], g: 0.75, tol: 0.07, len: 12, ltol: 0.7, h: 0.5 };
F.birne = { f: both(cylz(1.8, 224, 231, { cx: 57, cy: 75.5, r: 1 })), b: [-61, 61, 72, 79, 223, 233], g: 0.5, tol: 0.05, len: 10, ltol: 0.6, h: 0.4 };
F.rot = { f: riff(haut(RL, 0.6, 2), 2.6), b: [-98, 98, 94, 124, -260, -234], g: 0.65, tol: 0.06, len: 24, ltol: 0.6, h: 0.4 };
F.orange = { f: U(riff(haut(BL, 0.4, 2), 2.4), riff(haut(RO, 0.6, 2), 2.6)), b: [-98, 98, 66, 96, -260, 240], g: 0.75, tol: 0.09, len: 24, ltol: 0.7, h: 0.5 };
F.schild = { f: U(box(-26, 26, 40.6, 51.4, 246, 247.2, 0.4), box(-25, 25, 67, 77, -256, -254.4, 0.4)), b: [-27, 27, 39, 79, -258, 249], g: 1, tol: 0.05, len: 60, ltol: 0.3, h: 0.5 };
// Heckfenster: schwarze, spiegelnde Felder (kein Einblick in den Laderaum)
F.dunkelglas = { f: both((x, y, z) => { const p = max(abs(x - 40) - 27, abs(y - 150) - 24); return max(p + 3 > 0 ? Math.hypot(max(abs(x - 40) - 23, 0), max(abs(y - 150) - 20, 0)) - 4 : p, abs(roh(x, y, z) - 0.2) - 0.7, z + 200); }), b: [-70, 70, 124, 176, -262, -236], g: 0.9, tol: 0.05, len: 40, ltol: 0.6, h: 0.6 };
const innen = U(D(0.6, SU(4, box(-78, 78, 78, 106, 150, 196, 7), box(-62, -14, 100, 113, 146, 176, 5)), box(-54, -22, 92, 109, 134, 147.6, 1.5), box(-12, 14, 82, 98, 134, 152, 1.2)), box(-82, 82, 34, 40, 40, 188, 2), und(box(-88, 88, 40, 192, 38, 44, 1), (x, y, z) => roh(x, y, z) + 4), both(box(80, 84, 40, 108, 46, 176, 1)), both(box(72, 82, 78, 83, 70, 118, 2)), lenkrad(-38, 106, 132, -0.75, 20), cone([4, 84, 150], [4, 92, 134], 1.1, 1), (x, y, z) => Math.hypot(x - 4, y - 93, z - 133) - 3);
F.innen = { f: innen, b: [-90, 90, 32, 192, 36, 200], g: 1.7, tol: 0.24, len: 60, ltol: 2.2, h: 1 };
const VS = move(sitz({ w: 25 }), 0, 56, 104); F.sitze = { f: both(move(VS, 40, 0, 0)), b: [-68, 68, 54, 146, 26, 108], g: 1.7, tol: 0.28, len: 40, ltol: 2, h: 1.4 };
F.himmel = { f: und((x, y, z) => abs(A.ober(x, y, z) + 6) - 1.5, (x, y) => 174 - y, (x, y, z) => 40 - z), b: [-88, 88, 170, 198, 38, 150], g: 1.7, tol: 0.3, len: 60, ltol: 2, h: 1.5 };
Object.assign(F, radsatz(34, 21, 19, { n: 44, loecher: 8, lr: 1.9, lang: 1.4, tief: 2.6 }));
F.karosse.m.lampen = [-1, 1].map((s) => [[s * 44.6, 68.6], [s * 71.4, 68.6], [s * 71.4, 82.4], [s * 44.6, 82.4]].map(([x, y]) => { let z = 270; while (roh(x, y, z) > -0.4) z -= 0.05; return [x / 100, y / 100, +(z / 100).toFixed(4)]; }));
export default F;
