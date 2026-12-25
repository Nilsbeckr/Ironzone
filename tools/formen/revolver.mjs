// Revolver (.357, sechs Schuss, 4"-Lauf): von Hand nach Seitenfotos vermessen (Wikimedia Commons: „Colt Python“ von M62, CC BY-SA 3.0, und
// „Colt Python (55021607401)“ von TaurusEmerald, CC BY-SA 4.0), ohne Herstellerzeichen.
// z = mm ab Nullpunkt (Mündung bei 1,5), y = mm über der Laufachse.
import { ext, extz, rev, cylz, cylx, cyly, box, U, SU, D, I, grow, both, rrect, circ, curve, loop, clamp, mix, ss } from './sdf.mjs';
import { cut, mir, radial } from './teile.mjs';
const CY = -14.8;
// ---------------------------------------------------------------- Lauf: runder Lauf, belüftete Schiene mit zwei Fenstern, volles Unterteil mit Tasche für die Ausstoßerstange
let la = SU(0.5, cylz(8.3, 1.5, 86, { r: 0.9 }), extz(mir([[0, -19.4], [5.4, -19.4, 3.6], [6.7, -13.5, 2.5], [6.3, -7, 1], [0, -5]]), 3.4, 86, 0.9));
la = SU(0.6, la, ext([[3.2, 0], [3.2, 13.9, 0.8], [86, 13.9], [86, 0]], 3.9, 0.55));
la = D(0.45, la, ext([[13, 9.2, 1.3], [13, 11.9, 1], [34.4, 11.9, 1], [36, 9.2, 0.4]], 9, 0), ext([[52, 9.2, 1.3], [52, 11.9, 1], [73.4, 11.9, 1], [75, 9.2, 0.4]], 9, 0));
la = D(0.25, la, both((x, y, z) => Math.max(Math.hypot(x - 4.4, y - 8.2) - 0.55, 3 - z)));                                                    // feine Kehle zwischen Lauf und Schiene
la = D(0.6, la, both((x, y, z) => Math.max(4.2 - x, Math.abs(y + 12.6) - (z > 63 ? 2.3 : 3.6), 47 - z, z > 63 ? -9 : z - 63)), ext(rrect(47, 63.4, -16.4, -8.8, 3.2), 30, 0), box(-9, 9, -14.9, -10.3, 62, 99, 0.4));
la = D(0.4, la, (x, y, z) => Math.hypot(x, y) - 5.4 + (z - 1.5) * 1.1); la = D(0.3, la, cylz(4.6, -5, 22, { r: 0 }));
la = cut(la, (x, y, z) => z - 84);
let st = SU(0.5, cylz(2.3, 50, 86, { cy: -12.6, r: 0.5 }), cylz(3.1, 49, 60.5, { cy: -12.6, r: 0.9 }));                                    // Ausstoßerstange mit gerändeltem Kopf
st = D(0.2, st, radial(16, (x, y, z) => Math.max(Math.hypot(x - 3.3, y) - 0.36, 50.4 - z, z - 59.4), 0, -12.6));
// Rampenkorn: steigt zur Mündung hin an, quer verstiftet
let ko = SU(0.4, ext([[4.6, 12.6], [5, 17.6, 1.5], [7.4, 20.1, 0.5], [9, 20.1, 0.3], [24, 15.2, 2], [25.4, 12.6]], 1.6, 0.35), ext([[4, 13], [4.4, 15.4, 1], [25, 15.4, 1], [26.4, 13]], 2.4, 0.4)); ko = D(0.15, ko, both(cylx(0.8, 2, 9, 14.2, 8)), both(cylx(0.8, 2, 9, 14.2, 22)));

// ---------------------------------------------------------------- Rahmen
const rP = [[82.4, -2], [82.4, 13.9], [150, 14.5, 3], [157.5, 13.7, 4], [165, 7.6, 10], [172.6, -1.5, 12], [181, -11, 14], [189, -17.4, 8], [200, -19.6, 5], [205.4, -26, 6], [207, -40, 4], [190, -56, 4], [167, -60, 2], [165, -48], [111, -52.4, 6], [92, -52, 3], [89.6, -46, 5], [83.6, -23, 6]];
let ra = ext(rP, (z, y) => 7.9 + 0.9 * ss(-20, -36, y) - 1.6 * ss(6, 13, y) * ss(110, 100, z) - 0.7 * ss(-48, -58, y) - 2.2 * ss(112, 92, z) * ss(4, -10, y), (z, y) => mix(3.4, 2.2, ss(0, 12, y)));
ra = SU(2.2, ra, cylz(9.6, 82.4, 103.6, { r: 1.2 }), (x, y, z) => Math.max(Math.hypot(x / 1.0, (y + 29) * 0.42) - 9.9, 87 - z + ss(-20, -46, y) * 3, z - 104, y - 4) * 0.8);      // Laufring und Kranwulst
ra = SU(4.5, ra, rev([[0, 149.8], [19.6, 149.8, 0.8], [19.9, 152.4, 1.5], [17.4, 158, 4], [12.4, 165, 5], [6, 174], [0, 174]], { cy: CY, fil: 0 }));             // Stoßboden mit weichem Auslauf
ra = D(1.2, ra, box(-40, 40, -35.8, 6.1, 103.9, 149.8, 2)); ra = D(1, ra, cylz(20.4, 103.9, 149.8, { cy: CY, r: 0 }));
// runde Kehle zwischen Laufring und Trommelbrücke
ra = D(1.4, ra, both(ext(circ(96, 13.4, 4.6, 30), 3, 1, { c: 9.4 })));
// ovaler Abzugsbügel, dünn und zur Mitte schmaler
const gO = curve([[108, -46], [115.6, -54.5], [117.4, -65.5], [121.4, -75], [129, -80.4], [140, -82.2], [152, -80.8], [160.4, -76.4], [165.6, -67.6], [167, -56]], 7), gI = curve([[163.4, -52], [162.6, -63], [158.8, -71.2], [151.6, -76.2], [140, -77.8], [130.4, -76.2], [124.2, -71.6], [120.6, -63.6], [119.8, -55], [122.6, -49]], 7);
const loch = [...gI, ...curve([[122.6, -49], [130, -46.8], [148, -46.4], [158, -47.6], [163.4, -52]], 5)];
ra = SU(1.6, ra, ext([...gO, [167, -46], [108, -46]], (z, y) => 6.4 - 1.9 * ss(-56, -78, y), 2)); ra = D(1.1, ra, ext(loch, 99, 0));
ra = D(0.4, ra, box(-3.5, 3.5, -16, 30, 163.4, 196, 1)); ra = D(0.4, ra, box(-3.4, 3.4, -60, -30, 131, 157, 0.6));                                  // Hahnschlitz und Abzugsschlitz
ra = D(0.25, ra, (x, y, z) => Math.max(Math.abs(z - 104.2) - 0.35, y + 35.6, 7 - Math.abs(x), -54 - y), (x, y, z) => Math.max(Math.abs(y + 40.6) - 0.3, x + 7, 104 - z, z - 128), (x, y, z) => Math.max(Math.abs(Math.hypot(z - 128, y + 46) - 5.4) - 0.3, x + 7, 127.7 - z, -41 - y > 0 ? 0 : -99));
// Seitenplatte rechts: umlaufende Fuge, zwei Schrauben; links eine Schraube am Kran
const pl = loop([[164, -26], [170, -13], [178, -15], [186, -26], [178, -41], [163, -44], [150, -43.4], [146.5, -40], [155, -37.6]], 6), Pl = ext(pl, 99, 0); ra = D(0.18, ra, (x, y, z) => Math.max(Math.abs(Pl(x, y, z)) - 0.2, 7.2 - x));
for (const [z, y] of [[154, -40.6], [175, -20.5]]) ra = D(0.3, ra, cylx(2.7, 7.6, 30, y, z)); ra = D(0.3, ra, cylx(2.9, -30, -8.1, -42.6, 134.5));
// ---------------------------------------------------------------- Trommelschieber links: gewölbter Daumenknopf auf schmalem Fuß
let en = SU(1.6, ext([[153.4, -6.4, 2], [152.8, -17.6, 2], [160, -16.4, 3], [168, -14.8, 2], [168, -8.4, 2], [160, -7, 3]], 2.4, 1.2, { c: -9.4 }), (x, y, z) => (Math.hypot((x + 11.6) / 0.72, y + 11.6, z - 167) - 5.2) * 0.72);
en = D(0.25, en, (x, y, z) => { let q = (y + 11.6) / 1.35; q = (q - Math.round(clamp(q, -3, 3))) * 1.35; return Math.max(Math.hypot(q, Math.hypot(x + 11.6, (z - 167)) - 5.05) - 0.42, z - 165.5 - 9 + 0 * x); });
// Verstellbare Kimme: Federblatt, Block mit Einschnitt, Höhenschraube
let kb = SU(0.6, ext([[131, 13], [134, 15.2, 2], [150, 16.4, 2], [158.4, 16.8, 0.6], [158.4, 12.4]], 3.8, 0.6), ext([[151.6, 14], [152.4, 19.4, 0.8], [158.4, 20, 0.4], [158.4, 13]], 7.2, 0.5)); kb = D(0.2, kb, box(-1.75, 1.75, 17, 30, 140, 170, 0), cyly(1.6, 15.2, 20, 0, 141), cylx(1.5, 6.6, 12, 16.6, 155.4)); kb = D(0.15, kb, (x, y, z) => { let q = (y - 14.6) / 0.95; q = (q - Math.round(clamp(q, 0, 5))) * 0.95; return Math.hypot(q, z - 158.7) - 0.42; });
// ---------------------------------------------------------------- Trommel: sechs tropfenförmige Kanneluren, Sperrrasten mit Anlauframpe
let dr = rev([[0, 104.6], [17, 104.6, 1.8], [19.8, 109.4, 3], [19.8, 148.4, 0.7], [18.8, 149.4], [0, 149.4]], { cy: CY });
dr = D(0.5, dr, radial(6, (x, y, z) => Math.hypot(x - 22.4 - 0.05 * Math.max(0, z - 122), y, Math.max(0, z - 126) * 0.9) - 5.5, Math.PI / 2 + Math.PI / 6, CY));
dr = D(0.35, dr, radial(6, (x, y, z) => Math.max(Math.hypot(x - 14.8, y) - 4.55, z - 112), Math.PI / 2, CY));
dr = D(0.2, dr, radial(6, (x, y, z) => Math.max(18.5 - x, Math.abs(y + 0.4) - 1.7, Math.abs(z - 142.6) - 2.6), Math.PI / 2, CY), radial(6, (x, y, z) => Math.max(19.9 - x - (y + 6.4) * 0.28, y + 1.6, -6.4 - y, Math.abs(z - 142.6) - 1.9), Math.PI / 2, CY));
dr = SU(0.6, dr, cylz(5.6, 101.6, 106, { cy: CY, r: 0.7 })); dr = D(0.3, dr, cylz(2.4, 98, 104, { cy: CY, r: 0 }));
// ---------------------------------------------------------------- Hahn mit weit geschwungenem Sporn, sichelförmiger Abzug
let ha = ext([[169, -28, 2], [164.4, 2, 2], [165.6, 8.4, 0.8], [168.4, 8, 1.5], [173, 3.6, 3], ...curve([[176.6, 5.2], [182.4, 8.8], [189, 10.8], [196.8, 11]], 6), [198, 9.4, 0.6], ...curve([[196, 8.4], [189, 6.6], [183, 2.6], [179.6, -2.6], [179.4, -7.4], [183.4, -11], [190, -15.4]], 6), [186, -28, 2]], (z, y) => 3 + 2.1 * ss(183, 193, z) * ss(2, 7, y), 0.8);
for (let i = 0; i < 8; i++) { const z = 184.8 + i * 1.5, y = 9.9 + 1.25 * ss(183, 192, z); ha = D(0.2, ha, (x, yy, zz) => Math.hypot(zz - z, yy - y - 0.25) - 0.5); }
const ab = ext([[133, -44], ...curve([[135.4, -49], [139.6, -57], [140.2, -64], [137.4, -69.6], [131.4, -73.2]], 7), [131.8, -74.6, 0.6], ...curve([[137.6, -73.6], [142.6, -69], [145.4, -61.6], [146.4, -53], [150, -44]], 7)], 4, (z, y) => 1.7);
// ---------------------------------------------------------------- Griffschalen aus Nussbaum: Medaillon, Fischhautfeld, glatter Rand, ausgestellter Boden
const gP = [...curve([[182, -21.6], [173.6, -33], [168.8, -43.6], [167.2, -58.6]], 7), [168.2, -61, 1], ...curve([[178, -61], [186, -65.6], [190.4, -74.6], [191.4, -90], [189.8, -106], [187.2, -119.6]], 7), [187.4, -122.4, 1], [244.8, -122.8, 1.5], ...curve([[244, -117.6], [238.4, -92], [229.6, -65.6], [219.4, -47], [211.6, -36.6], [206.4, -23.4], [201, -19]], 7), [193, -18.4, 3]];
const gW = (z, y) => 11.4 + 3.6 * ss(-30, -74, y) + 1.2 * ss(-96, -124, y) - 2.4 * ss(206, 190, z) * ss(-40, -20, y) - 2.2 * ss(196, 188, z) * ss(-64, -80, y), gR = (z, y) => mix(6.5, 9.6, ss(-40, -70, y));
let gr = ext(gP, gW, gR);
gr = D(1.2, gr, both(ext([...curve([[166, -52], [172, -47], [181, -43.4], [190, -44]], 5), [196, -46.6], [196, -34], [180, -30], [160, -40]], 1.4, 1, { c: 14.6 })));                       // Daumenmulde hinter dem Rahmen
gr = D(0.35, gr, both(cylx(4.1, 12.4, 30, -46.6, 203)), both(cylx(2.9, 13.6, 30, -74.6, 216)));
gr = D(0.2, gr, (x, y, z) => Math.abs(x) - 0.22 + (y < -119 ? 9 : 0) * 0);                                                                                       // Fuge zwischen den Schalen
const feld = ext([[196, -66.6, 2], [221, -52.6, 2], [229, -68], [236.6, -91], [241.4, -115.6, 2], [192.4, -115.6, 2], [195.4, -92]], 99, 0);
gr = D(0.3, gr, both((x, y, z) => Math.max(Math.abs(feld(x, y, z)) - 0.45, gW(z, y) - 1.2 - x)));
const gc = I(0.25, I(0.2, grow(0.32, gr), feld), (x, y, z) => 8.5 - Math.abs(x), (x, y, z) => 4.4 - Math.hypot(y + 74.6, z - 216));

export default {
  barrel: { f: la, b: [-10, 10, -21, 15, 0, 85], g: 0.42 }, rod: { f: st, b: [-4, 4, -17, -8, 48, 87], g: 0.3 }, front: { f: ko, b: [-3, 3, 12, 21, 3, 27.5], g: 0.33 }, frame: { f: ra, b: [-21.5, 21.5, -84, 16, 81, 209], g: 0.52 },
  latch: { f: en, b: [-17, -6, -20, -4, 151, 174], g: 0.3 }, sight: { f: kb, b: [-8, 8, 11.5, 21, 129, 160], g: 0.33 }, drum: { f: dr, b: [-21, 21, -36, 6.5, 100.5, 150.5], g: 0.42 },
  hammer: { f: ha, b: [-6, 6, -29, 12.5, 163, 200], g: 0.36 }, trigger: { f: ab, b: [-5, 5, -76, -43, 129, 151.5], g: 0.36 }, grip: { f: gr, b: [-18.5, 18.5, -125, -16, 165, 247], g: 0.55 }, check: { f: gc, b: [-18.5, 18.5, -118, -50, 190, 244], g: 0.55 },
};
