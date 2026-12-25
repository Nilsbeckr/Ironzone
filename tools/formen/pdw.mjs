// Kompakte Nahverteidigungswaffe (5,7 mm) mit quer über dem Gehäuse liegendem 50-Schuss-Magazin: Aufbau nach dem 3D-Modell „FN P90 Tactical Model“ von MojoLeeDa
// (Sketchfab, CC BY) und „Fn P90 Remake“ von Pieter Ferreira (Sketchfab, CC BY), Maße nach dem Seitenfoto „FN P90 Submachine Gun Left Side.jpg“ von Podlesok86
// (Wikimedia Commons, CC BY-SA 2.0). Nur angesehen und nachgemessen, frei neu modelliert, ohne Logos. z = mm ab Mündung, y = mm über der Laufachse.
import { ext, extz, rev, cylz, cylx, cyly, cone, box, U, SU, D, I, grow, both, rrect, curve, loop, clamp, mix, ss } from './sdf.mjs';
import { cut, mir, radial, reihe } from './teile.mjs';

// ================================================================== Mündung: Feuerdämpfer mit drei Lochreihen und Klemmringen, Laufstück
let mf = rev([[0, 0], [9.6, 0, 1], [10.6, 2, 1], [10.6, 24, 0.6], [9.4, 25, 0.4], [9.4, 27.4, 0.4], [10.6, 28.4, 0.5], [10.6, 32, 0.5], [9.4, 33, 0.4], [9.4, 35.4, 0.4], [10.6, 36.4, 0.5], [10.6, 41, 0.5], [9, 42.5], [9, 62], [0, 62]]);
mf = D(0.4, mf, cylz(6.4, -5, 25, { r: 0 }), cylz(2.9, 0, 60, { r: 0 }), radial(6, reihe(2, 8, 10, cylx(3.1, 5, 20, 0, 8)), 0), radial(12, box(9.6, 14, -0.5, 0.5, 36, 42, 0.2)));

// ================================================================== Oberteil (Gehäuse aus Leichtmetall): vorderer Pfosten, Brücke mit Schiene, hinterer Bügel um das Magazin
const OB = ext([[44, -22, 2], [43.6, 30, 6], [47, 66, 8], [52, 79, 3], [198, 79, 3], [203, 70, 4], [213, 34, 10], [217.6, 4, 3], [217, 0, 2], [186, 0, 3], [184, 10, 3], [100, 10, 2], [100, -22, 2]], (z, y) => mix(24.8, 13, ss(43, 74, y)) - 1.6 * ss(70, 46, z) * ss(20, -10, y), (z, y) => mix(2.6, 4.4, ss(40, 70, y)));
let ob = D(1, OB, ext([[84, -40], [84, 47, 8], [95, 58, 6], [171, 58, 6], [180, 40, 8], [186.6, 16, 4], [186, -40]], 99, 0)); ob = D(0.9, ob, ext([[80, 13], [80, 60, 4], [240, 60, 4], [240, 13]], (z, y) => mix(22.8, 12, ss(40, 62, y)), 2), box(-19, 19, -30, 12, 60, 240, 1.4));   // Durchbruch über dem Magazin, Magazinbett zwischen den Wangen
ob = D(0.8, ob, ext(rrect(163, 194, 58, 66.4, 2.6), 99, 0)); ob = D(0.8, ob, both(ext(rrect(49, 74, 14.4, 32.4, 2.6), 6, 0.8, { c: 27 })));                      // Schlitz hinten, Vertiefung im Pfosten
ob = D(0.8, ob, both(ext([[66, 54, 4], [66, 71, 4], [79, 71, 4], [79, 58, 4]], 7, 0.8, { c: 24 })), both(cylx(5.8, 8, 40, 62.6, 60)));
ob = SU(1, ob, both(cylx(3.2, 10, 25.6, 24, 212, 0.6))); ob = D(0.35, ob, both((x, y, z) => Math.max(Math.abs(y - 6.4) - 0.45, 18 - Math.abs(x), z - 82)));
ob = SU(1.4, ob, box(-9.8, 9.8, 74, 79.6, 50, 200, 1.4));
// Innenleben: Verschlussgehäuse unter dem Magazin, Stange des Spannhebels
let ih = SU(1.2, box(-17.6, 17.6, -14, 11.4, 56, 236, 2), box(-22.6, 22.6, 6.6, 12.6, 82, 236, 1.6)); ih = D(0.5, ih, both(box(16.4, 30, -9.6, 0, 60, 300, 1)));
const st = both(cylx(4.6, 15.4, 20.2, -4.9, 80, 1)), stange = both(box(16.6, 20.4, -9, -0.8, 88, 186, 1.6));
// Spannhebel: Schieber mit Fingerring, beidseitig
let sh = both(SU(0.9, ext([[77, 2.4, 3], [104, 2.4, 3], [104, -11.4, 3], [77, -11.4, 3]], 2.6, 1.1, { c: 21.2 }), D(1, ext(loop([[74, -5], [79, 4.4], [90, 5.4], [98, -3], [95, -13], [84, -15.4], [75.6, -12]], 5), 3.2, 1.4, { c: 25.6 }), ext(loop([[78.6, -5], [82, 0.6], [89, 1], [93.4, -4], [91, -9.6], [84.6, -10.8], [80, -9.4]], 5), 99, 0)))); sh = D(0.3, sh, both(cylx(1.8, 23.2, 24.6, -4.6, 100)));

// ================================================================== Schaft aus einem Guss: Vorderteil mit Handschutzhaken, Vordergriff, Abzugsbogen, Griff mit Daumenloch, Hinterschaft
const S = [[44, -12, 1.5], [44, -24, 3], [47.4, -61.6, 2], [59, -62.6, 3], [60, -44, 5], [64, -41, 4], [86, -41, 6], [92, -50, 10], ...curve([[92.4, -62], [97, -77], [108, -90], [122, -98], [140, -101]], 6), [168, -100.6, 3], [170, -97, 3], ...curve([[168, -92], [164.6, -84], [164, -76]], 4), [166, -65.4, 4], [188, -64.4, 8], ...curve([[196, -68], [214, -82], [236, -93], [262, -98.4], [286, -99.8]], 6), [300, -99.6, 3], [304, -94.6, 4], [366, -75.4, 3], [373, -75.6, 1.5], [374, -79.4, 2], [491, -79.4, 2], [491, 38.4, 8], [346, 38, 4], [340, 12.4, 3], [226, 12.4, 2], [226, -2, 2], [188, -2, 2], [186, -12, 1.5]];
const eng = (z, y) => ss(352, 336, z) * ss(-24, -46, y), hw = (z, y) => mix(25.4 - 0.6 * ss(120, 40, z), 17 + 2.2 * Math.exp(-(((z - 296) / 26) ** 2)) + 1.6 * ss(-88, -100, y), eng(z, y)) - 0.8 * ss(-17.4, -18.4, y) * ss(364, 366, z) * 0;
let sc = ext(S, hw, (z, y) => mix(6.4, 12.4, eng(z, y)) * mix(0.6, 1, ss(470, 455, z)));
const F1 = ext(loop([[122, -42], [126, -28], [140, -20.4], [155, -24], [161.6, -34], [162, -48], [154, -58], [140, -60], [128, -55]], 6), 99, 0), F2 = ext(loop([[232, -34], [236, -23.6], [248, -18.6], [270, -18], [291, -18.4], [299.4, -30], [297, -48], [286, -62], [274, -65.4], [258, -57], [240, -48]], 6), 99, 0);
sc = D(7.4, sc, F1); sc = D(9, sc, F2); sc = D(2.4, sc, ext([[158, -20, 3], [158, -48, 4], [184, -48, 6], [186, -20, 4]], 6.4, 1));                          // Daumenloch vorn, hinten, Schacht für den Abzug
sc = D(0.8, sc, box(-19.4, 19.4, -15.4, 40, 30, 240, 1.6), box(-23.4, 23.4, 14, 60, 200, 345, 2)); sc = D(0.8, sc, ext([[200, 13], [200, 60], [345.6, 60], [345.6, 13]], 23.4, 0));   // Bett für Gehäuse und Magazin
sc = SU(1.6, sc, cyly(27.4, 3.4, 16.8, 0, 328, 2)); sc = D(0.6, sc, box(-23.4, 23.4, 13.4, 60, 296, 345.8, 1.4), cyly(20.6, 6, 30, 0, 328, 1)); sc = D(0.6, sc, box(-40, 40, 40.4, 60, 300, 500, 0));       // Drehkranz am Magazinende
sc = SU(1.4, sc, ext([[346, 22, 6], [346, 39.4, 5], [430, 39.4, 40], [430, 22, 20]], 17, 7));
sc = D(0.5, sc, both((x, y, z) => Math.max(Math.abs(y + 16.6) - 0.55, 23.4 - x, 188 - z))); sc = D(0.5, sc, (x, y, z) => Math.max(Math.abs(z - 480.6) - 0.6, 14 - Math.max(Math.abs(x), 0) - 14 * 0 - 1e3 * (y < -80 ? 1 : 0)));
sc = D(0.5, sc, both((x, y, z) => { const a = Math.abs(ext([[180, -17], [370, -17], [370, -90], [180, -90]], 99, 0)(0, y, z)); return Math.max(a - 0.5, 23.6 - x, 340 - z, -17 - (-y) - 60, y + 17); }));
const SCHR = [[49.4, -29], [98, -28.4], [138.6, -80.4], [212, -28.6], [232.6, -75], [291.6, -79], [420, 16.4], [480 - 6, 10.4], [374, -58.4], [447, -66]];
sc = D(0.4, sc, ...SCHR.map(([z, y]) => both(cylx(3.7, hw(z, y) - 1.4, 60, y, z)))); sc = D(0.8, sc, both(ext(rrect(452, 477, -73.4, -69.6, 1.7), 99, 0)));
const schr = both(U(...SCHR.map(([z, y]) => D(0.25, cylx(3.4, hw(z, y) - 4, hw(z, y) - 0.7, y, z, 0.5), cylx(1.6, hw(z, y) - 2, 60, y, z)))));
let kp = ext([[490, -80, 2], [497, -80, 3], [500, -60, 20], [501, -20, 40], [498.6, 30, 10], [495, 39, 4], [490, 39, 2]], 25.6, 5.6); kp = cut(kp, (x, y, z) => 491.2 - z); for (let i = 0; i < 11; i++) kp = D(0.4, kp, (x, y, z) => Math.max(Math.hypot(y - 28 + i * 9.6, z - 501.6) - 2.2, Math.abs(x) - 18));

// ================================================================== Abzug, Wählscheibe darunter, Magazinhalter
const tr = ext([...curve([[162.6, -18], [161, -30], [162.4, -42], [166, -50]], 5), [174, -50.4, 3], ...curve([[178, -40], [180, -28], [181, -18]], 4)], 5, 2);
let wa = cyly(12.6, -56.4, -50.8, 0, 168, 1.2); wa = D(0.25, wa, (x, y, z) => { const a = Math.atan2(z - 168, x), n = 34, d = a - Math.round(a / (2 * Math.PI / n)) * (2 * Math.PI / n); return Math.hypot(d * 12.6, Math.hypot(x, z - 168) - 13) - 0.7; }); wa = SU(0.6, wa, box(-13, 13, -55.4, -51.8, 152, 160, 1));
let mh = both(ext([[345, 17, 2], [345, 30.6, 3], [373, 30.6, 3], [373, 17, 3]], 4.6, 1.4, { c: 22 })); mh = D(0.4, mh, both(reihe(4, 362, 3, (x, y, z) => Math.max(Math.hypot(x - 27, z - 362) - 0.9, Math.abs(y - 23.6) - 5))));

// ================================================================== Magazin: bernsteinfarbener Kasten quer über dem Gehäuse, 25 Patronen je Lage schimmern durch, Drehkopf am hinteren Ende
let mg = box(-21.6, 21.6, 16.4, 36.6, 86, 343, 2.6); mg = SU(1.4, mg, cyly(20, 8, 20, 0, 328, 1.4)); mg = D(0.5, mg, both(box(20.8, 30, 20, 33, 92, 312, 1.2))); mg = SU(0.8, mg, ext([[84, 15, 2], [84, 38, 2], [89, 38, 2], [89, 15, 2]], 22, 1.6));
const FE = I(0.1, box(-21.1, 21.1, 17, 36.72, 93, 312, 0.4), (x, y, z) => { const q = (z - 97) - Math.round(clamp((z - 97) / 8.1, 0, 26)) * 8.1; return Math.max(Math.hypot(q, (y - 33.6)) - 3.7, Math.abs(x) - 19.6 + 1.8 * ss(-4, -18, x)); });   // Hülsen oben
const FS = I(0.1, both(box(20, 20.95, 20.4, 32.6, 93, 311, 0.3)), (x, y, z) => { const q = (z - 97) - Math.round(clamp((z - 97) / 8.1, 0, 26)) * 8.1; return Math.hypot(q, y - 26.6) - 3.5; });   // Hülsenböden bzw. Spitzen an der Seite
const pa = U(FE, FS);

export default {
  flash: { f: mf, b: [-12, 12, -12, 12, -1, 63], g: 0.42 }, upper: { f: ob, b: [-27, 27, -24, 82, 41, 220], g: 0.7, tol: 0.045, len: 30 }, inner: { f: ih, b: [-24, 24, -16, 14, 54, 238], g: 0.9, tol: 0.05, len: 40 }, rod: { f: U(st, stange), b: [-21, 21, -11, 1, 74, 188], g: 0.6 },
  charge: { f: sh, b: [-30, 30, -17, 7, 72, 106], g: 0.55 }, stock: { f: sc, b: [-29, 29, -104, 42, 42, 493], g: 0.95, tol: 0.05, len: 32 }, screws: { f: schr, b: [-26, 26, -84, 20, 45, 478], g: 0.7, tol: 0.06 }, pad: { f: kp, b: [-28, 28, -82, 42, 489, 503], g: 0.75 },
  trigger: { f: tr, b: [-6, 6, -53, -17, 159, 183], g: 0.5 }, select: { f: wa, b: [-15, 15, -58, -49, 150, 182], g: 0.5 }, release: { f: mh, b: [-28, 28, 15, 32, 343, 375], g: 0.55 },
  mag: { f: mg, b: [-24, 24, 6, 40, 82, 350], g: 0.75, tol: 0.045, len: 40 }, rounds: { f: pa, b: [-22, 22, 16, 38, 92, 313], g: 0.6, tol: 0.1, len: 30 },
};
