// Präzisionsgewehr (7,62×51, M110-Bauart): Umrisse nach Foto vermessen, Einzelheiten nach „M110 - Semi-Automatic Sniper System“ von saippua und
// „Armalite AR-10(T)“ von 8sianDude (Sketchfab, CC BY 4.0). Gehäuse aus der Sturmgewehr-Familie, auf 7,62er-Maße gestreckt.
// z = mm ab Nullpunkt (Mündung des Feuerdämpfers bei 152), y = mm über der Laufachse.
import { ext, extz, rev, cylz, cylx, cyly, cone, box, planes, U, SU, D, I, grow, both, rotx, rotz, rrect, circ, curve, loop, fil, clamp, mix, ss } from './sdf.mjs';
import { cut, mir, radial, reihe, streifen, arOberteil, arUnterteil, arGriff, strecke } from './teile.mjs';
// Feuerdämpfer mit sechs Längsschlitzen
let mf = rev([[0, 152], [9.6, 152, 0.8], [10.7, 155], [10.7, 193, 0.8], [11.8, 196, 0.8], [11.8, 206, 0.8], [9.8, 210, 0.6], [0, 210]]); mf = D(0.5, mf, cylz(7.4, 140, 190, { r: 0 }), cylz(4.4, 140, 260, { r: 0 }), radial(6, ext(rrect(158, 187, -1.5, 1.5, 1.4), 8, 0, { c: 12 }), 0.26));
mf = D(0.3, mf, both(box(10.7, 20, -20, 20, 197.5, 204.5, 0.2)));
// Handschutz: gefräster Vierkant mit Durchbrüchen, Sockeln für die Seitenschienen und abgeschrägter Front
const sec = mir([[11, 32.4, 1], [13.5, 29.4, 3], [24.5, 23.5, 7], [28.8, 9, 10], [28.8, -18, 10], [24.5, -32, 9], [12.5, -41, 5]]);
let hg = I(0.8, extz(sec, 262, 622.2, 0.8), ext([[264, -20], [264, 16, 3], [270, 23, 4], [292, 27, 4], [304, 32.6], [640, 32.6], [640, -41.2], [320, -41.2, 6], [292, -28, 5], [270, -22, 3]], 99, 0));
hg = SU(1.5, hg, both(box(20, 31.4, -14.4, 6.4, 324, 406, 0.8)), box(-10.4, 10.4, -43.4, -30, 333, 407, 0.8));
hg = D(0.3, hg, cylz(21.6, 267, 615, { r: 0 }), cylz(11, 200, 640, { r: 0 }));
const loch = (n, z0, y0, a) => { const f = reihe(n, z0, 31, ext(rrect(z0 - 11.5, z0 + 11.5, y0 - 4, y0 + 4, 3.9), 16, 0, { c: 32 })); return both(a ? rotz(f, a, 0, 0) : f); };
hg = D(0.9, hg, loch(6, 434, 8, 0), loch(6, 434, -16.5, 0), loch(9, 341, 4, -0.95 + 1.9), loch(6, 434, -4, -0.95));
hg = D(0.3, hg, both(cylx(2.7, 25.6, 60, 17, 286)), both(cylx(2.7, 24, 60, -13, 286)), both(cylx(3, 27.4, 60, 16, 612)));
// Gehäuse: gestreckte Form der Familie mit geradem Magazinschacht
const S = [1.18, 1.28, 1.18, 437, 622];
const up = strecke(arOberteil(), ...S), lo = strecke(arUnterteil((z) => mix(-72.6, -59.6, (z - 441) / 75)), ...S);
const G = arGriff(), gs = [1.06, 1.12, 1.1, 596, 809.6, -8.5], gr = strecke(G.gr, ...gs), chk = strecke(G.chk, ...gs);
// Fester Schaft: gerundeter Kolben, Hals am Gehäuse, Schaftkappe mit Klappe
const sT = [[851.4, 17.8], ...curve([[862, 17.6], [880, 16.4], [900, 15.6], [960, 15.2], [1100, 15], [1168, 15]], 4)], sB = curve([[1168, -168], [1140, -160], [1070, -128], [990, -96], [925, -69], [880, -50], [866, -38], [851.4, -24]], 5);
const bl = (z, y) => { const b = mix(-40, -166, clamp((z - 870) / 290)), c = (15 + b) / 2, h = (15 - b) / 2; return clamp(Math.abs(y - c) / h, 0, 1.2) ** 2; };
let sk = ext([...sT, ...sB], (z, y) => mix(17.6, 16.8, ss(851, 880, z)) + 5 * ss(880, 1120, z) - 2.2 * ss(900, 1000, z) * bl(z, y), (z) => mix(14.5, 11.5, ss(855, 920, z))); sk = cut(sk, (x, y, z) => Math.max(852 - z, z - 1159.8));
sk = D(1.4, sk, both(ext([[905, 2, 8], [905, -12, 8], [1060, -18, 8], [1060, 2, 8]], 1.6, 1.2, { c: 22.2 })));
const ka = (z, y) => 22 - 2.2 * bl(1150, y);
let kp = ext([[1150, 18, 1], [1172, 18.4, 4], [1180.5, 12, 8], [1180.5, -160, 8], [1172, -169.4, 5], [1150, -166]], ka, 8); kp = cut(kp, (x, y, z) => 1160 - z);
kp = D(0.4, kp, (x, y, z) => Math.max(Math.abs(ext(rrect(-110, -22, -13, 13, 5), 1, 0)(0, x, y)) - 0.5, 1179.4 - z)); for (let i = 0; i < 9; i++) kp = D(0.25, kp, box(-11, 11, -104.4 + i * 9.4, -103 + i * 9.4, 1180, 1190, 0.3)); kp = D(0.3, kp, cylz(3.6, 1179.6, 1190, { cy: -6 }), cylz(3.6, 1179.6, 1190, { cy: -138 }), cylz(1.9, 1140, 1190, { cy: 6 }));
// 20-Schuss-Magazin mit drei Sicken je Seite
const A = [[630, -40], [630, -120], [631, -184]], B = [[713, -40], [713.6, -120], [715, -193]], M = streifen(A, B); let mg = ext([...A, ...B.slice().reverse()], 13.4, 2.4);
for (const [a, b] of [[0.12, 0.2], [0.42, 0.5], [0.72, 0.8]]) mg = SU(1.2, mg, ext(M(a, b, 0.34, 0.94), 14.3, 0.7, { fil: 2 })); mg = SU(0.8, mg, ext(M(0.965, 1.014, 0.1, 0.97), 2, 0.6));
const mb = ext([[627.4, -180.6, 1.5], [627.4, -187, 1.5], [716.6, -197.4, 1.5], [716.6, -190.6, 1.5]], 14.9, 1);

export default {
  flash: { f: mf, b: [-13, 13, -13, 13, 150, 211], g: 0.45 }, guard: { f: hg, b: [-33, 33, -45, 34, 261, 624], g: 0.75, tol: 0.05 },
  upper: { f: up, b: [-21, 31, -27, 33, 619.5, 854], g: 0.7 }, lower: { f: lo, b: [-21, 20, -107, 25, 622, 855], g: 0.6, tol: 0.035 },
  grip: { f: gr, b: [-18, 18, -177, -44, 783, 894], g: 0.75, tol: 0.045 }, check: { f: chk, b: [-18, 18, -157, -77, 800, 876], g: 0.7 },
  stock: { f: sk, b: [-24, 24, -170, 19, 851, 1161], g: 0.9, tol: 0.05 }, butt: { f: kp, b: [-23, 23, -171, 20, 1159, 1183], g: 0.65 },
  mag: { f: mg, b: [-16, 16, -195, -39, 628, 718], g: 0.55 }, magbase: { f: mb, b: [-16, 16, -199, -179, 626, 718], g: 0.55 },
};
