// Sechsläufige Maschinenkanone im Handbetrieb: Aufbau nach den 3D-Modellen „M134 handheld (Minigun)“ von Alexander_Borisevich und „Minigun M134 Update“ von Pieter Ferreira
// (Sketchfab, CC Attribution, nur im Betrachter angesehen) und den Fotos „Karabin maszynowy M134 Minigun na MSPO 2021.jpg“ (Shadowfax33, CC BY 3.0) und
// „HH-60G M134 2.jpg“ (Noah Wulf, CC BY-SA 3.0, Wikimedia Commons). Frei neu modelliert, ohne Beschriftungen des Vorbilds.
// z = mm ab Mündung nach hinten, y = mm über der Drehachse des Laufbündels, +x = rechts.
import { ext, extz, exty, rev, cylz, cylx, cyly, cone, box, U, SU, D, I, both, grow, rrect, circ, curve, clamp, mix, ss, rotz } from './sdf.mjs';
import { radial, reihe, mir } from './teile.mjs';
const { abs, hypot, max, min, atan2, PI } = Math;
/** Linienzug im Raum mit rundem Querschnitt (Kabel, Rohrbügel) */
const zug3 = (P, r) => (x, y, z) => { let b = 1e9; for (let i = 0; i < P.length - 1; i++) { const A = P[i], B = P[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], t = clamp(((x - A[0]) * dx + (y - A[1]) * dy + (z - A[2]) * dz) / (dx * dx + dy * dy + dz * dz)); b = min(b, hypot(x - A[0] - dx * t, y - A[1] - dy * t, z - A[2] - dz * t)); } return b - r; };
/** weiche Raumkurve durch die Punkte (Catmull-Rom) */
const weich = (P, n = 6) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n; o.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); } } o.push(P[P.length - 1]); return o; };
const R0 = 26.5, sechs = (f) => radial(6, f), quer = (n, r, f, off = 0) => radial(n, (x, y, z) => f(x - r, y, z), off);
const riffel = (n, r, cx, cy, t, z0, z1) => (x, y, z) => { const a = atan2(y - cy, x - cx) * n / (2 * PI), q = (a - Math.round(a)) * 2 * PI * r / n; return max(hypot(q, hypot(x - cx, y - cy) - r - t * 0.35) - t, z0 - z, z - z1); };

// ================================================================== Laufbündel (dreht): ein Lauf als Drehteil (sechsmal gesetzt), drei dünne Scheiben vorn, breiter Spannring, Mittelwelle
const lauf = rev([[3.9, 40, 0], [3.9, 1.2, 0], [4.6, 0, 0.2], [6.9, 0, 0.8], [7.5, 2.4, 0.5], [7.5, 40, 0.3], [7.5, 250, 0.3], [8.6, 262, 3], [8.6, 306, 0.3], [8.9, 480, 0.3], [9.6, 500, 3], [9.6, 548, 0], [0, 548, 0], [0, 40, 0]]);
const loch = sechs(cylz(8.0, -10, 700, { cx: R0, r: 0 })), lappen = (r, z0, z1, k, e) => SU(k, cylz(R0 - 1, z0, z1, { r: e }), sechs(cylz(r, z0, z1, { cx: R0, r: e })));
let sb = U(...[[40, 45], [58, 63], [92, 98]].map(([a, b], i) => D(0.5, lappen(12.6 - i * 0.2, a, b, 5, 0.7), quer(6, 25, cylz(2.6, 0, 200, { r: 0 }), PI / 6))));
sb = SU(0.7, sb, quer(6, 30, cylz(2.7, 37, 101, { r: 0.6 }), PI / 6), cylz(9, 34, 112, { r: 1.2 })); sb = D(0.4, sb, cylz(5, 0, 40, { r: 0 }));
let sp = D(0.6, cylz(41, 262, 304, { r: 1.6 }), rev([[38.6, 273, 0], [60, 273, 0], [60, 293, 0], [38.6, 293, 0]]));
sp = D(0.6, sp, quer(6, 41, box(-3, 10, -4.6, 4.6, 268, 298, 1.4), PI / 6)); sp = SU(0.5, sp, quer(6, 37, cylx(3.6, -5, 4.2, 0, 283, 0.7), PI / 6)); sp = D(0.25, sp, quer(6, 37, cylx(1.9, 2.4, 10, 0, 283, 0), PI / 6));
sp = D(0.7, sp, quer(6, 14, cylz(4.4, 250, 268, { r: 0 }), PI / 6), quer(6, 14, cylz(4.4, 299, 320, { r: 0 }), PI / 6));
const we = SU(1.5, cylz(8.4, 100, 548, { r: 0.4 }), cylz(12, 304, 316, { r: 1.5 }), cylz(12, 250, 262, { r: 1.5 }), cylz(13, 486, 548, { r: 1 }));
let la = D(0.6, SU(2.4, lappen(13.4, 520, 546, 8, 1.2), cylz(36, 532, 556, { r: 1 })), quer(6, 27, cylz(3, 510, 526, { r: 0 }), PI / 6));

// ================================================================== Gehäuse: Lagerring, Verschlusstrommel, hinterer Flansch mit Nieten
let ge = rev([[0, 552, 0], [42, 552, 0], [46, 553, 1], [49, 557, 1.4], [49, 566, 0.6], [47.4, 567, 0.4], [47.4, 571, 0.4], [51, 572, 0.8], [51, 598, 0.8], [47, 600, 0.6], [47, 608, 0.6], [54, 610, 1], [56, 613, 1.6], [56, 690, 0.4], [59, 692, 1], [59, 704, 1], [55, 706, 0.6], [55, 770, 0.4], [59.4, 772, 1], [59.4, 790, 1.2], [0, 790, 0]]);
ge = SU(0.6, ge, quer(12, 47.6, cylz(2.9, 549.5, 560, { r: 0.7 }), 0.1), quer(16, 55.6, rev([[0, 765, 0], [3.1, 765, 1.6], [3.1, 776, 0], [0, 776, 0]])));
ge = D(0.4, ge, quer(12, 47.6, cylz(1.5, 540, 551.4, { r: 0 }), 0.1), quer(24, 59, box(-1.6, 6, -3.4, 3.4, 694.6, 701.4, 1.2)));
ge = D(0.7, ge, reihe(5, 624, 13, rev([[54.8, 621.5, 0], [70, 621.5, 0], [70, 626.5, 0], [54.8, 626.5, 0]])));                                   // Kühlrillen
const klappe = (o) => (x, y, z) => { const a = atan2(y, x), r = hypot(x, y); return max(join2((abs(a - 1.28) * 57) - 27 + o, abs(z - 737) - 26 + o), abs(r - 55) - 2.4 + o * 0.2); }, join2 = (a, b) => max(a, b);
ge = SU(0.8, ge, klappe(0)); ge = SU(0.6, ge, ...[[0.98, 717], [0.98, 757], [1.6, 717], [1.6, 757]].map(([a, z]) => { const c = Math.cos(a), s = Math.sin(a); return (x, y, zz) => { const u = x * c + y * s, v = -x * s + y * c; return max(hypot(v, zz - z) - 3, abs(u - 57) - 2.2); }; }));
ge = SU(2.2, ge, both(cylx(12, 44, 63, 0, 654, 1.4)), both(cylx(8.5, 56, 68, 0, 654, 1.2))); ge = D(0.5, ge, both(cylx(5, 60, 90, 0, 654, 0.3)));
ge = SU(2, ge, box(-38, 38, -66, -44, 616, 764, 3)); ge = D(0.6, ge, box(-30, 30, -80, -61, 622, 758, 1.5));                                       // Träger für den Gurtkasten

// Gurtzuführer links: Gehäuse mit Sternradkappen vorn und hinten, Zuführmaul nach außen
const FX = -72, FY = -26; let zf = SU(4, cylz(27, 612, 712, { cx: FX, cy: FY, r: 2 }), box(-70, -40, -46, 2, 616, 708, 3));
zf = SU(1.4, zf, cylz(19, 603, 721, { cx: FX, cy: FY, r: 1.6 })); zf = SU(1, zf, cylz(9, 598, 726, { cx: FX, cy: FY, r: 1.2 }));
zf = D(0.8, zf, reihe(4, 636, 17, (x, y, z) => max(abs(hypot(x - FX, y - FY) - 28) - 1.8, abs(z - 636) - 4.4, x - FX + 4)));
zf = SU(1.6, zf, rotz(box(FX - 40, FX - 16, FY - 11, FY + 11, 620, 704, 2), 0.42, FX, FY)); zf = SU(0.5, zf, ...[0.4, 1.97, 3.54, 5.11].flatMap((a) => [605, 716].map((z) => cylz(2.4, z - 4, z + 4, { cx: FX + 14.6 * Math.cos(a), cy: FY + 14.6 * Math.sin(a), r: 0.6 }))));
// Antriebsmotor rechts: verrippter Zylinder mit Lagerschild und Anschlusskasten
const MX = 70, MY = -30; let mo = SU(1, cylz(25, 640, 770, { cx: MX, cy: MY, r: 2 }), cylz(28, 628, 646, { cx: MX, cy: MY, r: 2 }), cylz(27.4, 752, 766, { cx: MX, cy: MY, r: 1.4 }), cylz(17, 768, 779, { cx: MX, cy: MY, r: 2.4 }));
mo = D(0.6, mo, riffel(22, 25, MX, MY, 1.5, 652, 746)); mo = SU(0.5, mo, ...[0.6, 2.17, 3.74, 5.31].map((a) => cylz(2.6, 622, 640, { cx: MX + 21.6 * Math.cos(a), cy: MY + 21.6 * Math.sin(a), r: 0.7 })));
mo = SU(3, mo, box(40, 66, -44, -8, 630, 664, 3)); const kaste = SU(0.6, box(78, 104, -20, 2, 690, 734, 2.4), box(76, 105.4, 0, 3.6, 688, 736, 1), ...[[82, 694], [100, 694], [82, 730], [100, 730]].map(([x, z]) => cyly(2, 2, 5, x, z, 0.5)));

// ================================================================== Tragrahmen: zwei Flacheisen von der Rückplatte nach vorn oben, Querstück, U-Bügel unter den Läufen, Rohrgriff quer
const FL = [[508, 88], [508, 104, 3], [560, 104, 26], [690, 76, 30], [792, 70, 3], [792, 54, 3], [686, 59, 30], [556, 88, 24]];
let ra = both(ext(FL, 2.6, 0.8, { c: 45 })); ra = SU(1.4, ra, box(-47, 47, 89, 103, 508, 526, 1.4)); ra = D(0.5, ra, both(cylx(4.2, 40, 50, 88, 600, 0.3)), both(cylx(4.2, 40, 50, 80.6, 636, 0.3)), both(cylx(4.2, 40, 50, 73.2, 672, 0.3)));
ra = SU(1.6, ra, (x, y, z) => { const r = hypot(x, min(y, 0)), q = y > 0 ? max(abs(abs(x) - 49) - 2.4, y - 96) : abs(r - 49) - 2.4; return max(q, abs(z - 517) - 9); });                                              // U-Bügel
ra = SU(1, ra, both(box(56, 61, 88, 132, 506, 532, 2)), both(box(44, 60, 88, 94, 508, 528, 1.4))); ra = SU(0.6, ra, both(cylx(4.6, 45, 52.6, 62, 517, 0.8)), both(cylx(4.6, 47, 50.6, 64, 778, 0.8)), both(cylx(9, 56, 64.6, 121, 519, 1.4)));
ra = D(0.25, ra, both(cylx(2.2, 51.2, 60, 62, 517, 0)), both(cylx(2.4, 63, 70, 121, 519, 0)), both(cylx(2.2, 49.4, 60, 64, 778, 0)));
let tg = cylx(13.6, -55.6, 55.6, 121, 519, 1.6); tg = D(0.5, tg, (x, y, z) => { const q = x - clamp(Math.round(x / 6.4), -7, 7) * 6.4; return hypot(q, hypot(y - 121, z - 519) - 14.2) - 1.5; }); tg = SU(1, tg, both(cylx(16, 51, 55.8, 121, 519, 1.4)));

// ================================================================== Rückplatte und Schießgriff: Joch oben, Pistolengriff senkrecht, Schutzbügel unten, roter Daumenknopf, breiter Abzug
const pQ = rrect(-47, 47, -122, 74, 12); let pl = extz(pQ, 789, 796, 1.2); pl = D(0.6, pl, both(extz(rrect(20, 38, -108, -66, 6), 780, 800, 0.4)));
pl = SU(0.6, pl, ...[[-38, 62], [38, 62], [-38, -52], [38, -52], [-38, 6], [38, 6]].map(([x, y]) => D(0.3, cylz(4.6, 794, 799.4, { cx: x, cy: y, r: 0.8 }), cylz(2.3, 798, 806, { cx: x, cy: y, r: 0 }))));
let jo = ext([[794, 8, 1], [794, 40, 4], [806, 42, 6], [880, 40, 9], [893, 30, 8], [892, 16, 3], [852, 14, 6], [838, 6, 10], [812, 4, 8]], (z, y) => mix(17, 14, ss(796, 830, z)), 4); jo = SU(3, jo, box(-22, 22, -4, 44, 794, 801, 2.4));
jo = SU(2, jo, ext([[794, -122, 1], [794, -106, 6], [806, -110, 7], [868, -112, 4], [884, -110, 4], [890, -116, 3], [884, -121, 4]], 9, 2.4));
jo = D(0.5, jo, cylz(8.4, 0, 0.1), cone([0, 34, 872], [0, 50, 878], 8.4, 8.4)); const kn = SU(0.6, cone([0, 34, 872], [0, 43.4, 875.5], 7.2, 6.8), cone([0, 34, 872], [0, 38, 873.4], 9.6, 9.2));
const gQ = [[848, 18, 2], [846, 2, 6], [850, -8, 6], [849.4, -26, 8], [853, -46, 14], [851.4, -66, 14], [855, -88, 12], [853, -110, 3], [890, -112, 3], [893, -80, 30], [889, -30, 30], [893, 4, 14], [891, 18, 2]];
const gw = (z, y) => 15.4 - 1.2 * ss(-10, 14, y) + 0.8 * ss(-60, -100, y); let gr = ext(gQ, gw, 8.6); const gk = gr; gr = D(0.4, gr, both(cylx(4, 14.6, 30, -94, 873))); const gs = both(D(0.3, cylx(3.4, 12, 16.4, -94, 873, 0.6), box(15.6, 30, -94.7, -93.3, 866, 880, 0)));
const st = I(0.25, grow(0.3, gk), (x, y, z) => max(y + 20, -86 - y, abs(z - 871) - 15, 11.6 - abs(x)));
const ab = ext([[830, 8, 1], ...curve([[827, -2], [829, -14], [833, -24], [830, -36]], 5), [833, -38, 1.4], ...curve([[841, -28], [842, -14], [843, -2]], 5), [845, 8, 1]], 5.6, 1.9);
const kabel = U(zug3(weich([[92, -10, 734], [94, -4, 756], [86, 18, 776], [62, 34, 790], [40, 40, 800], [20, 32, 806]]), 3.6), zug3(weich([[96, -14, 734], [104, -22, 760], [92, -58, 786], [60, -84, 800], [30, -92, 806], [8, -108, 812]]), 3.0));
const tuelle = U(rotz(cylz(5.4, 732, 742, { cx: 92, cy: -10, r: 1 }), 0, 0, 0), cylz(4.8, 732, 742, { cx: 96, cy: -14, r: 1 }));

// ================================================================== Gurtkasten: Blechkanister mit Sicken, Deckel, Tragegriff und Verschluss; Gurtkanal aus Blechgliedern zum Zuführer
let ka = box(-68, 68, -214, -78, 606, 780, 6); ka = SU(1.6, ka, both(box(66, 69.6, -200, -108, 620, 766, 6)), box(-54, 54, -200, -108, 603.6, 609, 6), box(-54, 54, -200, -108, 777, 782.4, 6)); ka = D(1, ka, both(box(68.4, 80, -190, -118, 630, 756, 4)));
ka = SU(0.8, ka, box(-70.4, 70.4, -96, -76, 603.6, 782.4, 4)); ka = D(0.4, ka, (x, y, z) => max(abs(y + 97) - 0.9, max(67 - abs(x), min(abs(z - 606), abs(z - 780)) - 90) - 1e3, -grow(1.2, box(-69, 69, -100, -90, 605, 781, 4))(x, y, z)));
ka = SU(1, ka, box(-14, 14, -130, -84, 781, 787, 2)); ka = SU(0.6, ka, cylx(3.6, -18, 18, -128, 786, 0.8)); ka = D(0.4, ka, box(-8, 8, -122, -100, 785, 800, 1.5));
const bo = zug3(weich([[-46, -160, 604], [-46, -160, 592], [-34, -160, 584], [34, -160, 584], [46, -160, 592], [46, -160, 604]], 5), 4.2);
const KP = curve([[-66, -128], [-96, -130], [-119, -112], [-124, -84], [-116, -56], [-104, -40]], 8), KL = [0]; for (let i = 1; i < KP.length; i++) KL.push(KL[i - 1] + hypot(KP[i][0] - KP[i - 1][0], KP[i][1] - KP[i - 1][1]));
const kn2 = (x, y) => { let b = 1e9, s = 0; for (let i = 0; i < KP.length - 1; i++) { const A = KP[i], B = KP[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], l = dx * dx + dy * dy, t = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / l), d = hypot(x - A[0] - dx * t, y - A[1] - dy * t); if (d < b) { b = d; s = KL[i] + t * Math.sqrt(l); } } return [b, s]; };
const GN = 9, GP = KL[KL.length - 1] / GN, kanal = (x, y, z) => { const [d, s] = kn2(x, y), q = (s / GP - Math.floor(s / GP) - 0.5) * GP, dick = 8.6 - 1.5 * ss(GP * 0.30, GP * 0.38, abs(q)), a = abs(z - 660) - 39 + 1.4 * ss(GP * 0.30, GP * 0.38, abs(q)); return min(max(d - dick, a), 0) + hypot(max(d - dick, 0), max(a, 0)); };
const maul = U(box(-76, -64, -141, -115, 616, 704, 2.4), rotz(box(-114, -100, -52, -24, 616, 704, 2.4), 0.42, -72, -26));

export default {
  barrel: { f: lauf, b: [-10.5, 10.5, -10.5, 10.5, -1, 549], g: 0.75, tol: 0.06, len: 60 }, discs: { f: D(0.3, sb, loch), b: [-41, 41, -41, 41, 33, 113], g: 0.8, tol: 0.1 },
  clamp: { f: D(0.2, sp, loch), b: [-43, 43, -43, 43, 260, 306], g: 0.8, tol: 0.1 }, shaft: { f: we, b: [-14, 14, -14, 14, 99, 549], g: 1.0, tol: 0.08, len: 60 }, rotor: { f: D(0.2, la, loch), b: [-42, 42, -42, 42, 518, 558], g: 0.9, tol: 0.08 },
  body: { f: ge, b: [-70, 70, -68, 62, 548, 792], g: 1.2, tol: 0.15 }, feeder: { f: zf, b: [-116, -38, -56, 6, 596, 728], g: 1.0, tol: 0.09 }, motor: { f: mo, b: [38, 100, -60, 0, 620, 781], g: 0.95, tol: 0.09 }, jbox: { f: kaste, b: [74, 107, -22, 7, 686, 738], g: 0.8 },
  frame: { f: ra, b: [-67, 67, -54, 134, 504, 794], g: 1.1, tol: 0.09 }, bar: { f: tg, b: [-57, 57, 103, 139, 501, 537], g: 0.8, tol: 0.08 },
  plate: { f: pl, b: [-49, 49, -124, 76, 787, 801], g: 1.0, tol: 0.08 }, yoke: { f: jo, b: [-24, 24, -124, 46, 792, 895], g: 0.9, tol: 0.08 }, grip: { f: gr, b: [-18, 18, -114, 20, 844, 895], g: 0.75, tol: 0.08 }, stip: { f: st, b: [-18, 18, -88, -18, 854, 888], g: 0.75, tol: 0.1 }, gscrew: { f: gs, b: [-17, 17, -99, -89, 868, 878], g: 0.45 },
  button: { f: kn, b: [-11, 11, 30, 46, 860, 886], g: 0.55 }, trigger: { f: ab, b: [-7, 7, -40, 10, 824, 847], g: 0.45 }, cable: { f: kabel, b: [2, 110, -114, 46, 730, 818], g: 1.0, tol: 0.1 }, plugs: { f: tuelle, b: [84, 104, -22, -2, 730, 744], g: 0.7 },
  box: { f: ka, b: [-73, 73, -217, -74, 601, 790], g: 1.6, tol: 0.1, len: 40 }, bow: { f: bo, b: [-52, 52, -166, -154, 578, 606], g: 1.0, tol: 0.1 }, chute: { f: U(kanal, maul), b: [-136, -62, -143, -16, 614, 706], g: 1.1, tol: 0.1 },
};
