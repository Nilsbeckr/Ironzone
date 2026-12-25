// Kantiger Geländewagen (eigener Entwurf): steile Scheibe, runde Leuchten, schwarze Radlaufverbreiterungen, Dachträger, Ersatzrad an der Hecktür
import { U, SU, D, box, both, cylx, cyly, cylz, cone, rrect, move, rotx, poly, ss, circ } from '../sdf.mjs';
import { auf, und, quer, relief, noise } from '../stoff.mjs';
import { auto, radsatz, sitz, lenkrad, mulden } from '../fahrzeug.mjs';
const { abs, max, min } = Math;
const W = (z, y) => { const q = max(0, (z - 150) / 60), h = max(0, (-z - 178) / 34), o = max(0, (y - 78) / 34), u = max(0, (56 - y) / 22); return 86 - 5 * q ** 2.4 - 4 * h ** 2.4 - 1.6 * o * o - 1.4 * u * u; };
const Wd = (z, y) => 80.5 - 0.12 * (y - 110) - 1.2 * ((z + 60) / 130) ** 2;
const unten = [[206, 42], [211, 50], [212, 74], [211, 98], [205, 106], [150, 109], [84, 111.5], [40, 112.5], [-190, 113], [-209, 111], [-212, 98], [-212, 52], [-206, 42]];
const dach = [[92, 96], [82, 111], [50, 170, 9], [30, 177, 30], [-60, 180.5, 160], [-170, 178, 60], [-202, 172, 9], [-208.5, 111], [-209, 96]];
const kreis = (cx, cy, r) => (x, y, z) => max(Math.hypot(abs(x) - cx, y - cy) - r, 150 - z), feld = (x0, x1, y0, y1, v, r = 1.5) => { const p = poly(rrect(x0, x1, y0, y1, r)); return (x, y, z) => max(p(abs(x), y), v > 0 ? 150 - z : z + 180); };
const SW = kreis(61, 84, 10.4), GR = (x, y, z) => max(box(-44, 44, 72, 96, 150, 260, 2.5)(x, y, z)), RL = feld(66, 79, 74, 95, -1), RO = feld(66, 79, 63.5, 73, -1), KZ = box(-60, -30, 66, 78, -260, -190, 1);
const GM = [[-18, 101], [-86, 101]], sicke = (x, y, z) => max(abs(y - 88) - 0.9, abs(z + 10) - 178);
const tief = (k, roh, reg, t) => D(0.5, k, (x, y, z) => max(reg(x, y, z), -roh(x, y, z) - t));
const schnitt = (k, roh) => { let f = k; for (const [r, t] of [[SW, 7], [GR, 6], [KZ, 1.4], [sicke, 0.7]]) f = tief(f, roh, r, t); return mulden(f, roh, GM); };
const A = auto({ AV: 126, AH: -122, RW: 38, WY: 38, boden: 42, guertel: 111, kz0: -196, kz1: 74, unten, W, dach, Wd, rk: 5, rd: 7, fu: 4, fd: 5, kante: 1.6, schnitt, spur: 76, g: 1.7, box: [-92, 92, 34, 185, -218, 218],
  fs: [[82, 111], [50, 171], 0.1, 0.9], rs: [[-208.3, 111], [-202, 172], 0.14, 0.86], as: 6.5, hs: 12,
  seiten: [{ p: [[70, 116], [46, 163], [-22, 168.5], [-22, 116]], r: 5 }, { p: [[-33, 116], [-33, 169], [-98, 169.5], [-98, 116]], r: 5 }, { p: [[-110, 118], [-110, 168.5], [-184, 165], [-188, 118]], r: 6 }],
  tueren: [[[76, 112], [74, 90], [72, 60], [69, 50], [-27.5, 50], [-27.5, 172], [47, 167.5]], [[-27.5, 50], [-27.5, 172], [-104, 173], [-104, 88], [-85, 76], [-76, 58], [-76, 50]]],
  fugen: [{ ax: 1, from: 190, to: 60, p: [[-70, 90], [-68, 203]] }, { ax: 1, from: 190, to: 60, p: [[70, 90], [68, 203]] }, { ax: 2, from: 260, to: 100, p: [[-69, 104], [69, 104]] }, { ax: 2, from: -260, to: -120, p: [[-63, 170], [-64, 54], [64, 54], [63, 170]], zu: true },
    { ax: 0, einseitig: true, p: Array.from({ length: 24 }, (_, i) => [-168 + 7 * Math.cos(i / 24 * 6.2832), 98 + 7 * Math.sin(i / 24 * 6.2832)]), zu: true }] });
const { roh, F, k, rad, RR } = A, haut = (reg, a, b) => (x, y, z) => max(reg(x, y, z), roh(x, y, z) - a, -roh(x, y, z) - b), riff = (f, t = 1.9, h = 0.16) => relief(f, (x, y, z) => h * Math.cos(y * 6.2832 / t), 1);
const flare = relief(auf(roh, 5.5, und((x, y, z) => rad(RR + 7)(x, y, z), (x, y, z) => -rad(RR + 0.3)(x, y, z), (x, y) => 36 - y, (x) => 60 - abs(x)), 3), () => 0), schweller = both(SU(2, box(80, 97, 41, 45, -78, 76, 1.6), box(74, 84, 40, 50, -78, 76, 2)));
const stoss = SU(1.4, box(-86, 86, 47, 63, 208, 224, 3), box(-84, 84, 47, 62, -226, -210, 3), both(box(20, 25, 40, 66, 200, 219, 1.4)));
F.kunststoff = { f: U(flare, relief(schweller, (x, y, z) => (y > 44 ? 0.3 * Math.cos(z * 1.6) : 0), 1), D(0.5, stoss, both(box(-90, 90, 53, 57, 222.6, 240, 0.8))), ...[1, -1].map((s) => cone([s * 28 - 24, 114.6, 82], [s * 28 + 18, 118, 79.8], 0.8, 0.6)), both(cone([80, 118, 70], [92, 121, 68], 2.4, 2)), both(cone([74, 109.5, 170], [74, 120, 170], 0.5, 0.35)), cylz(6, 197, 206, { cx: 0, cy: 100, r: 1 })), b: [-100, 100, 36, 125, -230, 228], g: 1.35, tol: 0.09, len: 60, ltol: 1, h: 1, hide: k, hideE: 1.4 };
const sp = both(SU(1, box(89, 103, 112, 131, 62, 70, 3))); F.spiegel = { f: sp, b: [-105, 105, 110, 133, 60, 72], g: 0.95, tol: 0.06, len: 20, ltol: 1, h: 0.8 };
// Dachträger aus Rohr, Haken, Trittrohr, Auspuff, Spiegelglas
const R1 = (a, b, r = 1.3) => cone(a, b, r), hoehe = 189, tr = U(both(U(R1([60, hoehe, 30], [60, hoehe, -190]), R1([60, hoehe + 9, 28], [60, hoehe + 9, -188]), ...[28, -46, -118, -188].map((z) => R1([60, hoehe + 9, z], [60, hoehe, z])), ...[14, -80, -174].map((z) => U(R1([62, hoehe, z], [68, 175, z]), box(65, 72, 173, 176, z - 4, z + 4, 0.8))))), ...[30, 8, -14, -36, -58, -80, -102, -124, -146, -168, -190].map((z) => R1([-60, hoehe, z], [60, hoehe, z], 1)), R1([-60, hoehe + 9, 28], [60, hoehe + 9, 28]), R1([-60, hoehe + 9, -188], [60, hoehe + 9, -188]));
F.traeger = { f: tr, b: [-74, 74, 170, 202, -194, 34], g: 1, tol: 0.09, len: 60, ltol: 1, h: 0.6 };
F.chrom = { f: U(both(box(90.2, 101.8, 113.4, 129.6, 61.2, 62.2, 0.2)), ...GM.map(([z]) => both((x, y, zz) => { const d = roh(x, y, zz); return max(abs(d + 0.1) - 0.6, abs(zz - z) - 7.6, abs(y - 101.6) - 1.3); })), both(cylx(1.8, 79, 86.2, 94.5, -20, 0.4)), both(U(cylz(3.4, 218, 227, { cx: 34, cy: 47, r: 1 }))), cylz(2.6, -222, -196, { cx: 46, cy: 44, r: 0.6 }),
  both(D(0.3, cylz(11.6, 207, 212.4, { cx: 61, cy: 84, r: 0.6 }), cylz(10, 190, 230, { cx: 61, cy: 84, r: 0.2 })))), b: [-104, 104, 38, 132, -224, 229], g: 0.9, tol: 0.07, len: 60, ltol: 0.7, h: 0.5, hide: k, hideE: 0.6 };
F.grill = { f: U(D(0.4, box(-43.5, 43.5, 72.5, 95.5, 206, 209.6, 1), ...[-36, -28, -20, -12, -4, 4, 12, 20, 28, 36].map((x) => box(x - 2.4, x + 2.4, 75, 93, 190, 230, 1.6))), box(-43, 43, 73, 95, 203.6, 205, 0.3)), b: [-45, 45, 71, 97, 203, 212], g: 0.7, tol: 0.06, len: 40, ltol: 0.6, h: 0.5 };
F.reflektor = { f: both((() => { const p = cylz(10.2, 200, 210.4, { cx: 61, cy: 84, r: 0.3 }); return D(0.3, p, (x, y, z) => { const q = Math.hypot(x - 61, y - 84); return (q - 9.4) * 0.9 + max(0, 210 - z) * 0.9 * (q / 9.4 + 0.18) - 0.6; }); })()), b: [-73, 73, 72, 96, 202, 212], g: 0.7, tol: 0.06, len: 12, ltol: 0.7, h: 0.5 };
F.birne = { f: both(cylz(1.8, 203, 208.4, { cx: 61, cy: 84, r: 1.2 })), b: [-64, 64, 81, 87, 202, 210], g: 0.5, tol: 0.05, len: 10, ltol: 0.6, h: 0.4 };
F.rot = { f: riff(haut(RL, 1.4, 1), 2.4), b: [-82, 82, 71, 97, -218, -198], g: 0.6, tol: 0.06, len: 24, ltol: 0.6, h: 0.4 };
F.orange = { f: U(riff(haut(RO, 1.4, 1), 2.4), both(SU(0.6, cylz(4, 208, 213.4, { cx: 61, cy: 68, r: 1.2 }))), both((x, y, z) => max(Math.hypot((z - 150) / 1.8, y - 92) - 1.8, abs(roh(x, y, z) - 0.6) - 0.8))), b: [-90, 90, 61, 97, -218, 216], g: 0.7, tol: 0.07, len: 24, ltol: 0.6, h: 0.5 };
F.schild = { f: U(box(-26, 26, 50, 61, 224.2, 225.2, 0.4), box(-59, -31, 67, 77, -213.6, -212, 0.4)), b: [-60, 27, 48, 78, -215, 227], g: 1, tol: 0.05, len: 60, ltol: 0.3, h: 0.5 };
const innen = U(D(0.6, SU(3, box(-73, 73, 88, 110, 54, 76, 4), box(-58, -14, 106, 117, 48, 68, 4)), box(-50, -22, 96, 113, 40, 49.6, 1.5), box(-10, 12, 92, 104, 40, 55, 1)), box(-73, 73, 47, 53, -194, 72, 2), SU(3, box(-9, 9, 50, 72, -40, 58, 3)), cone([-3, 70, 14], [-3, 92, 20], 1.1, 1), cone([5, 70, 4], [5, 86, 8], 1, 0.9), (x, y, z) => Math.hypot(x + 3, y - 93, z - 20) - 2.8, both(box(73, 76.5, 52, 110, -194, 66, 1)), both(box(66, 75, 80, 85, -26, 30, 2)), lenkrad(-36, 109, 37, -0.5, 19), box(-70, 70, 52, 70, -192, -122, 4));
F.innen = { f: innen, b: [-79, 79, 45, 132, -198, 80], g: 1.6, tol: 0.22, len: 50, ltol: 2, h: 1 };
const VS = move(sitz({ w: 25 }), 0, 57, 6); F.sitze = { f: U(both(move(VS, 37, 0, 0)), relief(U(SU(3, box(-64, 64, 58, 71, -114, -70, 6), rotx(box(-64, 64, 66, 116, -120, -108, 6), -0.2, 68, -112)), both(rotx(box(24, 48, 116, 130, -118, -110, 4), -0.2, 68, -112))), (x, y, z) => 0.5 * noise(x * 0.08, y * 0.08, z * 0.08) - 0.7 * ss(1.4, 0.4, abs(abs(x) - 21)), 1.4)), b: [-68, 68, 55, 146, -142, 10], g: 1.7, tol: 0.28, len: 40, ltol: 2, h: 1.4 };
F.himmel = { f: und((x, y, z) => abs(A.ober(x, y, z) + 6) - 1.5, (x, y) => 164 - y), b: [-74, 74, 160, 178, -202, 54], g: 1.6, tol: 0.3, len: 60, ltol: 2, h: 1.5 };
F.innenspiegel = { f: U(box(-11, 11, 158, 164.5, 36, 39, 1.4), cone([0, 161, 39], [0, 170, 44], 0.8)), b: [-12, 12, 156, 172, 34, 46], g: 0.8, tol: 0.08, len: 20, ltol: 0.6, h: 0.6 };
Object.assign(F, radsatz(38, 24, 19.6, { n: 34, loecher: 6, lr: 3, lang: 1, tief: 2.4, grob: true }));
F.karosse.m.lampen = [-1, 1].map((s) => Array.from({ length: 12 }, (_, i) => { const a = i / 12 * 6.2832; return [(s * 61 + 10 * Math.cos(a)) / 100, (84 + 10 * Math.sin(a)) / 100, 2.108]; }));
F.karosse.m.ersatz = [0.05, 0.93, -2.27];
export default F;
