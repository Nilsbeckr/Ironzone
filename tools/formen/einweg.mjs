// Einwegwerfer 84: Maße und Anordnung nach „Anti-Tank Grenade Launcher | AT4 | GameReady“ von Pan_Ar4ik (Sketchfab, CC BY 4.0), Rohr 1020 mm.
// Abweichung für das Spiel: die Visierkästen sitzen oben auf dem Rohr (im Anschlag schaut die Kamera mittig darüber), der Klappgriff trägt einen Abzug.
// z = mm ab Rohrmündung nach hinten, y = mm über der Rohrachse.
import { ext, extz, exty, rev, cylz, cylx, cyly, cone, box, planes, U, SU, D, I, grow, both, rotx, roty, rotz, rrect, circ, curve, loop, fil, clamp, mix, ss } from './sdf.mjs';
import { cut, mir, radial, reihe } from './teile.mjs';
const { abs, hypot, max, min } = Math;
// GFK-Rohr: vorn schlank, über der Ladung dicker (weicher Übergang)
const rohr = rev([[42, 20, 0], [46, 20, 0], [46, 43, 0.4], [46.7, 43.6, 0.4], [46.7, 49, 0.4], [46, 49.6, 0.4], [46, 560, 60], [52.4, 640, 60], [52.4, 862, 2], [50, 866, 1], [42, 866, 0]]);
// Gummipuffer vorn mit Ringnut und Schutzmembran
const puf = rev([[0, 9, 0], [40, 9, 1], [41.5, 4, 1.4], [48, 2, 2], [49.4, 5, 1], [51, 5, 1], [52.4, 1.4, 2], [58.6, 0.4, 3], [62, 4, 3], [62, 24, 3.4], [58, 29, 2], [50, 31, 2], [47.6, 40, 1], [45.6, 40, 0], [45.6, 12, 0], [0, 12, 0]]);
// Düse hinten: schlanker Hals, acht Rippen, Abschlussring
let du = rev([[38, 858, 0], [49.6, 858, 1], [49.6, 872, 3], [45, 888, 6], [43, 940, 8], [47, 985, 8], [58.6, 1000, 2], [63, 1002, 2], [63, 1017, 2.4], [58, 1020, 2], [53, 1017, 2], [44, 990, 8], [39, 950, 8], [38, 900, 0]]);
const rp = ext([[880, 40], [884, 47.6, 4], [950, 52, 10], [1004, 61, 2], [1004, 40]], 2.6, 0.9); du = SU(2, du, radial(8, (x, y, z) => rp(y, x, z))); du = D(0.6, du, rev([[0, 850, 0], [38, 850, 0], [38, 900, 0], [39, 950, 8], [44, 990, 8], [53, 1017, 2], [53, 1030, 0], [0, 1030, 0]]));
// Abzugseinrichtung rechts oben: lange Führungsschiene mit Spannhebel, roter Auslöser davor
const aR = -0.86, dreh = (f) => rotz(f, aR, 0, 0);                                                                      // Lage am Umfang (rechts oben)
let fs = extz(mir([[0, 50], [13, 50], [12, 58.6, 1], [7.4, 60.6, 1], [0, 60.6]]), 556, 882, 1.2); fs = cut(fs, (x, y, z) => (y - 60.6 - (z - 600) * 0.16) * 0.95); fs = D(0.6, fs, box(-4.4, 4.4, 57.4, 80, 596, 870, 1.2)); fs = SU(2, fs, box(-14.6, 14.6, 45, 54, 548, 572, 2)); fs = D(0.4, fs, both((x, y, z) => max(hypot(x - 11, z - 560) - 1.7, 52 - y)));
const sh = SU(1, box(-3.6, 3.6, 52, 62.6, 604, 640, 1), box(-5.6, 5.6, 60, 67, 606, 618, 1.6)); const kn = SU(1.4, cylz(4.4, 528, 552, { cy: 54, r: 1.4 }), box(-6.4, 6.4, 46, 51.6, 534, 552, 1.2));
// Visierkästen mit Rippen, Korn- und Kimmenarm (Visierlinie y = 84)
const kasten = (z0, z1) => { let f = extz(mir([[0, 40], [15.4, 40], [15.4, 50.4, 1.4], [11.6, 57.4, 1.6], [0, 57.4]]), z0, z1, 1.4); f = cut(f, (x, y, z) => (y - 57.4 + max(0, z0 + 12 - z) * 0.5 + max(0, z - z1 + 12) * 0.5) * 0.88); return D(0.5, f, reihe(Math.floor((z1 - z0 - 74) / 8), z0 + 50, 8, (x, y, z) => max(abs(z - z0 - 50) - 1.5, 55.8 - y, abs(x) - 9)), cylz(45.8, z0 - 5, z1 + 5, { r: 0 })); };
const k1 = D(0.6, kasten(48, 262), box(-6.6, 6.6, 52.6, 70, 52, 86, 1)), k2 = D(0.6, kasten(292, 470), box(-7.6, 7.6, 52.6, 70, 430, 466, 1));
let kr = ext([[60, 53, 2], [56.6, 64, 8], [66, 88.6, 1], [69.4, 88, 1], [61, 64, 8], [66, 53, 2]], 6, 0.5); kr = D(0.3, kr, box(-4.2, 4.2, 76, 100, 40, 90, 0.8)); kr = SU(0.4, kr, ext([[61.4, 74], [65.2, 84, 0.2], [67.4, 84, 0.2], [65, 74]], (z, y) => mix(1.5, 0.9, ss(76, 83, y)), 0.2)); kr = U(kr, cylx(2.2, -8.4, 8.4, 55, 62, 0.4));
let kt = ext([[455, 52, 2], [462, 62, 6], [461.4, 98, 2], [464.4, 98, 2], [465.4, 61, 8], [460, 52, 2]], (z, y) => 7 + 4.6 * ss(64, 72, y), 0.7); kt = D(0.35, kt, (x, y, z) => hypot(x, y - 84) - 5.2, (x, y, z) => hypot(abs(x) - 8.4, y - 94) - 1.1); kt = U(kt, cylx(2.2, -9.4, 9.4, 55, 457.6, 0.4));
// Klappgriff: Schelle, Gelenk, Griffstück mit Längskehlen, Abzug davor
let gs = rev([[44, 234, 0], [48.4, 234, 1], [48.4, 262, 1], [44, 262, 0]]); gs = SU(3, gs, box(-12.4, 12.4, -61, -40, 226, 270, 2)); gs = D(0.4, gs, cylz(45.9, 200, 300, { r: 0 }), both(cylx(3.6, 11.4, 30, -54, 262))); gs = U(gs, cylx(3, -13.4, 13.4, -54, 262, 0.5));
const kP = [[233, -56, 2], [230.6, -70, 6], [227, -178, 5], [232, -184, 3], [259, -185, 3], [264, -180, 5], [267.4, -70, 6], [267, -56, 2]]; let kg = ext(kP, 12.8, 4.6); kg = D(0.8, kg, both(ext([[240.6, -80, 4], [237.6, -172, 4], [254.4, -173, 4], [257.4, -80, 4]], 2.2, 1.2, { c: 14.4 })));
kg = D(0.4, kg, reihe(1, 0, 0, (x, y, z) => { const q = y + 92, u = q - clamp(Math.round(q / 13), -5, 0) * 13; return max(hypot(u, z - 262.8 - (y + 120) * 0.03) - 2.2, 0) - 0; })); const ab = ext([...curve([[216, -62], [217, -74], [222, -84], [220.4, -94]], 4), [224, -95, 1.2], ...curve([[231, -84], [231, -72], [231, -62]], 4)], 4.2, 1.2);
// Schulterstütze: Schiene unten, Drahtbügel, Gurtband
let su = extz(mir([[0, -50], [14.6, -50], [14.6, -55.4, 1], [11, -61, 1.4], [0, -61]]), 690, 852, 1.4); su = cut(su, (x, y, z) => (-y - 61 + max(0, 702 - z) * 0.6) * 0.86); su = D(0.5, su, cylz(52.2, 600, 900, { r: 0 }), box(-8, 8, -80, -58, 716, 846, 1.4));
const draht = both(U(cone([11, -58, 716], [12.4, -142, 712], 1.9), cone([12.4, -142, 712], [0, -142, 712], 1.9)));
const gurt = (() => { const K = curve([[840, -60.5], [800, -70], [758, -92], [728, -120], [714, -139]], 8); const P = [...K.map(([z, y]) => [z, y - 0.9]), ...K.slice().reverse().map(([z, y]) => [z, y + 0.9])]; return ext(P, 10.4, 0.3); })();
// Riemenösen rechts: Blechlasche und Ring
const oese = (z0, r) => [extz(circ(0, 0, 1).map(() => [0, 0]).slice(0, 0).concat([[r - 1, -13], [r + 1.5, -13], [r + 1.5, 13], [r - 1, 13]]), z0 - 8, z0 + 8, 0.6), (x, y, z) => { const a = hypot(y + 13, z - z0) - 11; return hypot(a, x - r - 3.4) - 1.3; }];
const [la, ra] = oese(92, 45), [lb, rb] = oese(838, 51.4);

export default {
  tube: { f: rohr, b: [-54, 54, -54, 54, 18, 868], g: 1.0, tol: 0.05 }, bumper: { f: puf, b: [-64, 64, -64, 64, -1.5, 42], g: 0.95, tol: 0.1 }, nozzle: { f: du, b: [-65, 65, -65, 65, 856, 1022], g: 1.0, tol: 0.12 },
  rail: { f: dreh(fs), b: [12, 60, 14, 62, 545, 885], g: 0.8, tol: 0.06 }, cock: { f: dreh(sh), b: [30, 62, 26, 54, 602, 643], g: 0.5 }, button: { f: dreh(kn), b: [26, 52, 22, 50, 526, 555], g: 0.5 },
  boxf: { f: k1, b: [-17, 17, 38, 59, 46, 264], g: 0.6 }, boxr: { f: k2, b: [-17, 17, 38, 59, 290, 472], g: 0.6 }, front: { f: kr, b: [-10, 10, 50, 90, 54, 72], g: 0.35 }, rear: { f: kt, b: [-13, 13, 50, 100, 452, 468], g: 0.4 },
  clamp: { f: gs, b: [-50, 50, -63, 50, 224, 272], g: 0.8, tol: 0.08 }, grip: { f: kg, b: [-15, 15, -187, -54, 224, 270], g: 0.65 }, trigger: { f: ab, b: [-6, 6, -97, -60, 213, 233], g: 0.4 },
  shoe: { f: su, b: [-17, 17, -63, -42, 688, 854], g: 0.7 }, wire: { f: draht, b: [-16, 16, -146, -55, 708, 720], g: 0.5 }, strap: { f: gurt, b: [-12, 12, -142, -58, 710, 843], g: 0.6 },
  tabs: { f: U(la, lb), b: [42, 56, -15, 15, 82, 848], g: 0.8 }, rings: { f: U(ra, rb), b: [44, 58, -27, 1, 78, 852], g: 0.55, tol: 0.08 },
};
