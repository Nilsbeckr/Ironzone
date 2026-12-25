// Sturmgewehr: von Hand nachmodelliert nach „Colt M4A1 Carbine“ von 8sianDude (Sketchfab, CC BY 4.0), ohne Herstellerzeichen.
// z = mm ab Mündung des Feuerdämpfers, y = mm über der Laufachse.
import { ext, extc, extz, exty, rev, cylz, cylx, cyly, box, cone, U, SU, D, I, grow, both, rotx, roty, rotz, planes, rrect, circ, curve, fil, clamp, mix, ss } from './sdf.mjs';
const strip = (A, B, f0, f1) => [...A.map((p, i) => [mix(p[0], B[i][0], f0), mix(p[1], B[i][1], f0)]), ...A.map((p, i) => [mix(p[0], B[i][0], f1), mix(p[1], B[i][1], f1)]).reverse()];
import { arOberteil, arUnterteil, arGriff } from './teile.mjs';

const up = arOberteil(), lo = arUnterteil((z) => mix(-63.5, -76, (z - 441) / 75)), { gr, chk } = arGriff();

// ---------------------------------------------------------------- Kornträger (A-Form), Laufringe, Bajonettwarze, Riemenauge
const tw = (z, y) => 7.3 - 0.9 * ss(25, 72, y);
let fs = D(0.8, ext([[183.5, 8], [183, 43, 6], [187, 57, 3], [187.6, 71.5, 2.6], [190.5, 75, 2.4], [194, 75, 3.5], [200, 66, 8], [204.5, 56], [227, 23.5, 5], [227, 8]], tw, 1), ext([[193, 27], [193.2, 49], [199.2, 49], [214.5, 28.6], [213, 27]], 99, 0, { fil: 2.2 }));
fs = D(0.7, fs, ext([[170, 57.5], [170, 99], [240, 99], [240, 57.5]], 2.5, 0));                                           // Rinne zwischen den Schutzohren
fs = SU(1.8, fs, cylz(12.7, 183, 197, { r: 0.7 }), cylz(12.7, 213, 227, { r: 0.7 }), box(-5.4, 5.4, 8, 22, 190, 222, 0.5));
fs = SU(1.4, fs, ext([[183, -8], [183, -15.5], [197, -15.5], [197, -8]], 6.2, 1.1), ext([[213, -8], [213, -15.5], [227, -15.5], [227, -8]], 6.2, 1.1));
fs = SU(0.8, fs, ext([[181, -13], [181, -20], [185, -23], [200, -23], [200, -18.6], [196.6, -17.8], [196.6, -13]], 3.4, 0.5), ext(rrect(216, 224, -24, -12, 3.6), 3.8, 0.7));
fs = D(0.3, fs, cylz(9.3, 150, 260, { r: 0 }), cylx(1.6, -30, 30, -20.4, 220), box(-4, 4, 17, 24, 150, 200, 0));
let gb = SU(2, box(-7, 7, 4, 19, 183, 227, 1.4), cylz(12.7, 183, 197, { r: 0.7 }), cylz(12.7, 213, 227, { r: 0.7 }));       // flacher Gasblock (mit Optik)
gb = D(0.3, SU(1.4, gb, ext([[183, -8], [183, -15.5], [197, -15.5], [197, -8]], 6.2, 1.1), ext([[213, -8], [213, -15.5], [227, -15.5], [227, -8]], 6.2, 1.1), ext([[181, -13], [181, -20], [185, -23], [200, -23], [200, -18.6], [196.6, -17.8], [196.6, -13]], 3.4, 0.5), ext(rrect(216, 224, -24, -12, 3.6), 3.8, 0.7)), cylz(9.3, 150, 260, { r: 0 }));

// ---------------------------------------------------------------- RIS-Handschutz: runder Körper, vier Schienensockel, je sieben Durchbrüche in vier Reihen
let hg = cylz(21.4, 232.5, 414, { r: 1 });
const ped = extz([[-10.5, 10], [10.5, 10], [10.5, 20.6], [8.5, 22.4], [-8.5, 22.4], [-10.5, 20.6]], 234, 413, 0.4);
hg = SU(1.6, hg, (x, y, z) => ped(x, y - 1.4, z), rotz(ped, Math.PI / 2, 0, 0), rotz(ped, -Math.PI / 2, 0, 0), rotz(ped, Math.PI, 0, 0));
const hole = (a) => { const c = Math.cos(a), s = Math.sin(a), e = 1.14; return (x, y, z) => { const u = x * c + y * s, v = -x * s + y * c; let q = (z - 249) / 24.6; q = (q - Math.round(clamp(q, 0, 6))) * 24.6 / e; return Math.max(Math.sqrt(q * q + v * v) - 6.5, 8 - u); }; };
hg = D(0.7, hg, ...[1, 3, 5, 7].map((i) => hole(i * Math.PI / 4)), cylz(18.6, 235.5, 430, { r: 0 }));
hg = D(0.3, hg, cylz(9.8, 200, 260, { r: 0 }));

// ---------------------------------------------------------------- M4-Schaft: geschlitzter Rohrkörper, nach hinten ausgestellter Kolben, offener Steg
let st = SU(3, cylz(19.4, 672, 830, { r: 1.2 }), ext([[673, -12], [673, -21.5, 3], [700, -24.5, 8], [830, -24.5], [830, -12]], 9.4, 1.8));
st = SU(3, st, ext([[712, -20], [712, -37, 5], [724, -42, 6], [766, -52.5, 10], [827, -99.5, 3], [833, -99.5], [833, -20]], 5.9, 1.3));
st = SU(4, st, ext([[770, -54, 4], [833, -74], [833, -100], [826, -100, 3]], (z, y) => 5.5 + 12.5 * ss(765, 800, z), 1.5));
st = SU(9, st, ext([[824.5, 24], [833.5, 27, 1], [833.5, -100.5, 1], [824.5, -98]], (z, y) => 12.6 + 8 * ss(-90, -25, y), 1.2, { fil: 2 }));
st = D(0.8, st, ext(rrect(787, 825, -35.5, -28.6, 3), 99, 0));
const slots = []; for (let i = 0; i < 5; i++) for (const q of [-1, 0, 1]) slots.push(rrect(685.5 + i * 26.4, 706.5 + i * 26.4, q * 7.1 - 0.7, q * 7.1 + 2.7, 1.7));
const sl = slots.map((p) => ext(p, 99, 0)); st = D(0.6, st, (x, y, z) => { const i = clamp(Math.floor((z - 682.8) / 26.4), 0, 4) * 3; return Math.min(sl[i](x, y, z), sl[i + 1](x, y, z), sl[i + 2](x, y, z)); });
st = D(0.4, st, cylz(15, 650, 834.5, { r: 0 }), cyly(4.2, -30, -8, 0, 731));
const lev = D(0.6, ext([[706, -29, 3], [727, -27.5, 6], [750, -30, 8], [783, -47.5, 3], [785, -57, 1.5], [779, -57, 2], [746, -41.5, 8], [712, -41.5, 4], [706, -38, 3]], 8.1, 1.2), ext([[700, -20], [700, -60], [800, -60], [800, -20]], 6.1, 0.6));
const pad = ext([[833.3, 27.4, 0.6], [841, 26.5, 2.2], [841, -99.5, 2.2], [833.3, -100.9, 0.6]], (z, y) => 12.9 + 8 * ss(-90, -25, y), 1.4);

// ---------------------------------------------------------------- 30-Schuss-Magazin: gebogener Blechkörper mit drei Sicken je Seite, Bodenblech
const mF = curve([[447, -40], [447, -72], [445, -96], [441, -120], [434, -144], [426, -167.5]], 6), mB = curve([[511, -40], [511, -80], [509.5, -108], [505, -134], [498, -160], [489.5, -186]], 6);
let mg = ext([...mF, ...mB.slice().reverse()], 10.9, 2.3);
const rib = (a, b) => ext(strip(mF.slice(9, -3), mB.slice(9, -3), a, b), 11.6, 0.6, { fil: 1.6 });
mg = SU(1.2, mg, rib(0.13, 0.25), rib(0.43, 0.56), rib(0.74, 0.86)); mg = SU(0.8, mg, ext(strip(mF.slice(4), mB.slice(4), 0.965, 1.014), 1.8, 0.6));
const mb = ext(fil([[422.5, -165.5], [424.5, -171.5], [491.5, -190.2], [493.5, -184]], 1.2), 11.9, 0.9);

export default {
  upper: { f: up, b: [-18, 26, -21, 26, 435, 633], g: 0.6 },
  lower: { f: lo, b: [-18, 17, -83, 19, 437, 634], g: 0.5, tol: 0.03 },
  grip: { f: gr, b: [-17, 17, -150, -34, 572, 672], g: 0.7, tol: 0.045 },
  check: { f: chk, b: [-17, 17, -132, -62, 588, 655], g: 0.65 },
  front: { f: fs, b: [-14, 14, -26, 77, 179, 229], g: 0.5 },
  block: { f: gb, b: [-14, 14, -26, 21, 179, 229], g: 0.5 },
  guard: { f: hg, b: [-25, 25, -25, 26, 231, 416], g: 0.6, tol: 0.05 },
  stock: { f: st, b: [-23, 23, -103, 30, 670, 836], g: 0.7, tol: 0.045 },
  lever: { f: lev, b: [-10, 10, -60, -25, 704, 788], g: 0.6 },
  pad: { f: pad, b: [-23, 23, -103, 30, 832, 843], g: 0.6 },
  mag: { f: mg, b: [-13, 13, -190, -38, 420, 514], g: 0.5, tol: 0.02 },
  magbase: { f: mb, b: [-14, 14, -193, -162, 420, 496], g: 0.6 },
};
