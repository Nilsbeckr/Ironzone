// Magazine als Anbauteile: Trommel 5,56 (nach „PMAG D50 Drum Magazine“ von Akinaro, nur im Sketchfab-Betrachter angesehen), Stahltrommel 7,62×39 (nach „AK-47 Drum magazine“ von luisbcompany, CC Attribution)
// und verlängerte Magazine, die den vermessenen Bogen der Grundmagazine fortsetzen. Alles frei neu modelliert, ohne Beschriftungen der Vorbilder.
// Trommeln: Ursprung = Trommelmitte, y nach oben, z nach hinten. Verlängerte Magazine: im Maß der jeweiligen Waffe (z = mm ab Mündung).
import { ext, extz, rev, cylz, cylx, cyly, cone, box, U, SU, D, I, grow, both, rrect, curve, clamp, mix, rotx, rotz } from './sdf.mjs';
import { cut, mir, radial, reihe, streifen } from './teile.mjs';
const { abs, hypot, max, min, atan2, cos, sin, PI } = Math;

// ================================================================== Trommel 5,56: Kunststoffgehäuse mit Schulterblock, Sichtfenster hinten, Ladehebel vorn, Standfuß
const R = 59; let tr = rev([[0, -32.4, 0], [45, -32.4, 1], [R - 2, -28, 5], [R, -18, 3], [R, 29, 2.5], [R - 3, 33, 2], [0, 33, 0]]);
tr = SU(1.6, tr, extz(mir([[0, 70], [16.6, 70, 2], [19.4, 60.6, 2], [31, 57, 4], [49.4, 37.4, 4], [47, 29, 3], [0, 20]]), -28, 30.4, 1.6)); tr = SU(1.2, tr, box(-15.4, 15.4, 60, 77, -34, 34.6, 2));
tr = SU(1.4, tr, extz(mir([[0, -40], [25, -50], [21, -63, 2.4], [0, -63]]), -31, 31.4, 1.4)); tr = SU(1.2, tr, both(rotz(box(-7, 7, 54, 62.4, -26, 28, 1.6), 1.95, 0, 0)));
tr = D(0.7, tr, rev([[16, -40, 0], [17.6, -40, 0], [17.6, -31, 0.6], [16, -31, 0.6]]), cylz(14.6, -40, -31.4, { r: 0 }), rev([[14, 31.6, 0.6], [16, 31.6, 0.6], [16, 40, 0], [14, 40, 0]]));
const bog = (r0, r1, a0, a1, z0, z1) => (x, y, z) => { const r = hypot(x, y); let a = atan2(y, x); const m = (a0 + a1) / 2; a = m + ((a - m + 3 * PI) % (2 * PI)) - PI; return max(r - r1, r0 - r, (abs(a - m) - (a1 - a0) / 2) * r, z0 - z, z - z1); };
tr = D(0.8, tr, bog(36, 49.4, PI * 0.82, PI * 1.72, 25.4, 50), bog(24, 53, PI * 0.12, PI * 0.42, -40, -29.6)); tr = D(0.35, tr, rev([[R - 0.7, -6, 0], [R + 9, -6, 0], [R + 9, -5, 0], [R - 0.7, -5, 0]]));
const fenster = bog(35.4, 50, PI * 0.815, PI * 1.725, 30.7, 31.8), pat = U(...Array.from({ length: 11 }, (_, i) => { const a = PI * (0.86 + i * 0.082); return rev([[0, 20, 0], [4.7, 20, 0], [4.7, 29.2, 0.4], [2, 29.4, 0], [1.8, 29.1, 0], [0, 29.1, 0]], { cx: cos(a) * 42.6, cy: sin(a) * 42.6 }); }));
const metall = bog(26, 51, PI * 0.125, PI * 0.415, -30.4, -29), hebel = SU(1.2, cylz(5.2, -39, -28, { cx: 24, cy: 33, r: 1 }), rotz(ext([[-38.6, 29], [-38.6, 37, 1], [-34.6, 37, 1], [-34.6, 29]], 15, 1.6, { c: 38 }), 0.25, 24, 33));
/** Zuführschacht: Rumpf mit Eckleisten, Sicke an der Seite, Zuführlippen; h = Oberkante über der Trommelmitte */
const turm = (h) => {
  let t = ext([[-32, 60], [-32, h - 7, 2], [-26, h, 1.5], [30.6, h - 1.4, 1.5], [30.6, 60]], 11.2, 2.4); t = D(0.7, t, both(ext(rrect(-6, 16, 84, h - 16, 2), 2, 0.5, { c: 12.6 }))); t = D(0.5, t, box(-8.8, 8.8, h - 12, h + 9, -27.4, 27.4, 1));
  for (const y of [h - 14, 84]) t = SU(0.8, t, both(ext([[-34, y], [-34, y + 5, 1.4], [-12, y + 5, 1.4], [-15, y, 1.4]], 1.6, 0.8, { c: 11.6 })));
  return SU(0.8, t, both(ext([[-27, h - 4], [-27, h + 0.8, 1], [22, h + 0.2, 1], [24, h - 4]], 1.2, 0.5, { c: 8.4, })));
};
const pr556 = (h) => U(...[[-2.6, h - 1.4], [2.8, h - 9]].map(([x, y]) => rev([[0, -28.4, 0], [0.6, -28, 0], [2.9, -14, 2], [3.2, -9, 0.3], [4.6, -5, 0.6], [4.8, 26.6, 0.3], [0, 26.6, 0]], { cx: x, cy: y })));

// ================================================================== Stahltrommel 7,62×39: Blechkessel mit umlaufenden Sicken, Deckel hinten mit Verschluss, Aufzugschlüssel
const RA = 62; let ta = rev([[0, -30, 0], [RA - 5, -30, 4], [RA, -25, 3], [RA, 27, 1], [RA + 1.8, 28, 0.8], [RA + 1.8, 31.6, 0.8], [RA - 3, 33.4, 2], [0, 33.4, 0]]);
ta = SU(1.4, ta, rev([[RA - 2, -17, 0], [RA + 1.5, -14.6, 2], [RA + 1.5, -12.4, 2], [RA - 2, -10, 0]]), rev([[RA - 2, 11, 0], [RA + 1.5, 13.4, 2], [RA + 1.5, 15.6, 2], [RA - 2, 18, 0]]));
ta = D(1.6, ta, radial(8, ext([[31, 24, 4], [31, 50, 4], [40, 50], [40, 24]], 5.4, 1.4), PI / 8, 0)); ta = SU(1.2, ta, cylz(15, 30, 36, { r: 1.4 }), rev([[0, -33, 0], [20, -33, 2], [23, -29, 0], [0, -29, 0]])); ta = SU(1.6, ta, ext([[-26, 50], [-26, 72, 2], [31, 72, 2], [32, 50]], 17, 3));
const sch = SU(0.8, cylz(4.4, 34, 42, { r: 0.6 }), ext(rrect(38.4, 41.6, -11, 11, 1.4), 2.6, 1)), rie = SU(0.8, rotz(box(-5.6, 5.6, RA - 1, RA + 3.6, 4, 36, 1.2), 0.82, 0, 0), rotz(cylx(2.6, -7, 7, RA + 3, 28, 0.6), 0.82, 0, 0));
let at = ext([[-31, 64], [-30, 86, 20], [-31, 118, 2], [31, 118, 2], [30, 88, 20], [30, 64]], 13.6, 3.6); at = D(0.9, at, both(ext([[-14, 72, 3], [-14, 108, 3], [-4, 108, 3], [-4, 72, 3]], 1.6, 0.8, { c: 14.6 }), ext([[6, 72, 3], [6, 108, 3], [16, 108, 3], [16, 72, 3]], 1.6, 0.8, { c: 14.6 }))); at = D(0.5, at, box(-10, 10, 107, 130, -26, 26.4, 1)); at = SU(0.8, at, box(-4, 4, 100, 108, 29, 35, 1.4));
const pr39 = U(...[[-3, 116], [3.4, 108]].map(([x, y]) => rev([[0, -27, 0], [0.8, -26.6, 0], [3.9, -13, 2], [4.2, -9, 0.3], [5.4, -4, 0.6], [5.6, 25, 0.3], [0, 25, 0]], { cx: x, cy: y })));

// ================================================================== Verlängerte Magazine: der Bogen dreht sich um seinen eigenen Krümmungsmittelpunkt weiter
function verl(A, B, len) {
  const S0 = streifen(A, B), P = (t) => { const s = S0(0, 1, t, t + 1e-4, 1); return [s[0], s[2]]; }, [a0, b0] = P(0.62), a1 = A[A.length - 1], b1 = B[B.length - 1];
  const d0 = [b0[0] - a0[0], b0[1] - a0[1]], d1 = [b1[0] - a1[0], b1[1] - a1[1]], q = d0[0] * d1[1] - d0[1] * d1[0], u = ((a1[0] - a0[0]) * d1[1] - (a1[1] - a0[1]) * d1[0]) / q, O = [a0[0] + d0[0] * u, a0[1] + d0[1] * u];
  const m = [(a1[0] + b1[0]) / 2 - O[0], (a1[1] + b1[1]) / 2 - O[1]], m0 = [(a0[0] + b0[0]) / 2 - O[0], (a0[1] + b0[1]) / 2 - O[1]], sg = Math.sign(m0[0] * m[1] - m0[1] * m[0]), th = sg * len / hypot(...m), n = 6;
  const dreh = (p, w) => { const x = p[0] - O[0], y = p[1] - O[1]; return [O[0] + x * cos(w) - y * sin(w), O[1] + x * sin(w) + y * cos(w)]; }, A2 = A.slice(), B2 = B.slice(); for (let i = 1; i <= n; i++) { A2.push(dreh(a1, th * i / n)); B2.push(dreh(b1, th * i / n)); } return [A2, B2];
}
const koerper = (A, B, hw, e) => ext([...A, ...B.slice().reverse()], hw, e);
// 40 Schuss 5,56, Kunststoff mit Querrippen
const [mA, mB] = verl(curve([[447, -40], [447, -72], [445, -96], [441, -120], [434, -144], [426, -167.5]], 6), curve([[511, -40], [511, -80], [509.5, -108], [505, -134], [498, -160], [489.5, -186]], 6), 44), mS = streifen(mA, mB);
let m4 = koerper(mA, mB, 11.1, 2.6); for (let i = 0; i < 9; i++) m4 = SU(0.8, m4, ext(mS(0.05, 0.95, 0.36 + i * 0.066, 0.36 + i * 0.066 + 0.022, 6), 12.3, 0.9)); m4 = SU(1, m4, ext(mS(-0.02, 0.09, 0.32, 0.97), 12, 1.4), ext(mS(0.93, 1.02, 0.32, 0.97), 12, 1.4)); const m4b = ext(mS(-0.07, 1.07, 0.962, 1.028, 2), 13.6, 2.4);
// 45 Schuss 7,62×39, Stahlblech mit Längssicken
const [aA, aB] = verl(curve([[437.5, -33], [438, -44], [430, -61.5], [420, -82.4], [410, -98], [385, -126.5], [357.5, -149]], 7), curve([[499, -33], [499, -43], [495, -50], [485, -80.6], [475, -103.8], [455, -136.5], [430, -165.6], [410, -183], [390, -197]], 6), 74), aS = streifen(aA, aB);
let ak = koerper(aA, aB, 13.9, 5.2); for (const [a, b] of [[0.14, 0.24], [0.34, 0.44], [0.54, 0.64]]) ak = D(0.9, ak, both(ext(aS(a, b, 0.15, 0.88), 2.6, 1, { c: 15.2, fil: 2.4 }))); for (const t of [0.9, 0.935, 0.97]) ak = SU(0.9, ak, ext(aS(0.03, 0.97, t, t + 0.012, 3), 15.1, 0.7)); ak = SU(1.2, ak, ext(aS(0.8, 1.02, 0.08, 0.99), 8, 1.4)); const akb = ext(aS(-0.02, 1.02, 0.988, 1.018, 2), 14.9, 1);
// 40 Schuss 9 mm, gebogener Blechkörper
const [pA, pB] = verl(curve([[253.5, -30], [252, -60], [249, -84], [243, -108], [232, -135], [220, -160], [208.5, -183]], 6), curve([[294, -30], [292, -60], [287, -86], [279.5, -112], [269, -140], [255, -170], [238, -200]], 6), 56), pS = streifen(pA, pB);
let mp = koerper(pA, pB, 11.6, 2.8); mp = D(0.8, mp, both(ext(pS(0.22, 0.52, 0.16, 0.95), 1.6, 0.8, { c: 12.6, fil: 3 }))); mp = SU(0.7, mp, ext(pS(0.82, 1.015, 0.08, 0.965), 12.3, 1)); const mpb = ext(pS(-0.05, 1.05, 0.965, 1.028, 2), 12.9, 1.4);
// 42 Schuss 5,56 für das Bullpup-Gewehr, Rauchglas mit Waffelmuster
const [bA, bB] = verl(curve([[527, -60], [522, -92], [512, -134], [500.6, -171]], 8), curve([[603, -74], [599, -100], [588, -146], [576.4, -190]], 8), 46), bS = streifen(bA, bB);
let bu = koerper(bA, bB, 12.4, 3.6); for (const t of [0.1, 0.23, 0.36, 0.49, 0.62, 0.75, 0.88]) bu = SU(0.9, bu, I(0.4, ext(bS(0, 1, t, t + 0.013, 6), 13.9, 1.2), grow(1.3, koerper(bA, bB, 60, 0)))); for (const a of [0.1, 0.36, 0.62, 0.88]) bu = SU(0.9, bu, both(ext(bS(a - 0.022, a + 0.022, 0.08, 0.97, 14), 1.4, 0.7, { c: 12.6 }))); const bub = ext(bS(-0.03, 1.03, 0.945, 1.02, 2), 14.2, 3);
// 21 Schuss 9 mm für die Pistole: Kasten ragt aus dem Griff, Bodenplatte mit Fingerkante
let pi = D(0.5, ext([[160.8, -170], [139.6, -31, 1], [174, -26, 1], [209, -170]], 11.3, 3), both(ext([[202, -160, 1], [172.6, -44, 1], [175, -44, 1], [204.6, -160, 1]], 0.8, 0.3, { c: 11.6 })), both(reihe(5, 171, 6.2, cylx(1.2, 11, 30, -146, 0)))); const pib = SU(0.8, ext([[157.4, -167.6, 0.8], [155, -172, 1.4], [157.4, -178, 2.4], [214.4, -178, 2.4], [216, -172, 1.4], [213, -167.6, 0.8]], 14.4, (z, y) => mix(1.2, 4.6, clamp((-169 - y) / 4))), ext([[150.6, -170.6, 2], [152, -177, 2.4], [164, -178, 2], [164, -169]], 9, 2.4));

const bogen = (A, B, hw) => { const P = [...A, ...B]; return [-hw, hw, min(...P.map((p) => p[1])) - 3, max(...P.map((p) => p[1])) + 2, min(...P.map((p) => p[0])) - 4, max(...P.map((p) => p[0])) + 4]; };
const ende = (A, B, hw) => { const a = A.slice(-3), b = B.slice(-3); return [-hw, hw, min(...[...a, ...b].map((p) => p[1])) - 12, max(...[...a, ...b].map((p) => p[1])) + 9, min(...[...a, ...b].map((p) => p[0])) - 14, max(...[...a, ...b].map((p) => p[0])) + 12]; };
export default {
  trommel: { f: tr, b: [-62, 62, -65, 79, -36, 37], g: 1.1, tol: 0.09, len: 40 }, fenster: { f: fenster, b: [-52, 38, -52, 30, 30, 32.4], g: 0.8, tol: 0.1 }, patronen: { f: pat, b: [-49, 36, -49, 24, 19, 30], g: 0.7, tol: 0.1 }, metall: { f: metall, b: [0, 52, 12, 52, -31, -28.4], g: 0.7, tol: 0.1 }, hebel: { f: hebel, b: [14, 56, 22, 48, -40, -27], g: 0.6 },
  turm: { f: turm(111), b: [-14, 14, 58, 113, -36, 33], g: 0.8, tol: 0.07 }, turm_p: { f: turm(133), b: [-14, 14, 58, 135, -36, 33], g: 0.8, tol: 0.07 }, oben: { f: pr556(111), b: [-9, 9, 96, 116, -29, 28], g: 0.6, tol: 0.08 }, oben_p: { f: pr556(133), b: [-9, 9, 118, 138, -29, 28], g: 0.6, tol: 0.08 },
  kessel: { f: ta, b: [-65, 65, -65, 74, -35, 38], g: 1.1, tol: 0.09, len: 40 }, schluessel: { f: sch, b: [-7, 7, -13, 13, 32, 43], g: 0.6 }, riegel: { f: rie, b: [-60, -30, 34, 62, 2, 38], g: 0.7 }, turm_ak: { f: at, b: [-16, 16, 62, 120, -34, 37], g: 0.8, tol: 0.07 }, oben_ak: { f: pr39, b: [-10, 10, 101, 123, -28, 27], g: 0.6, tol: 0.08 },
  l_m4: { f: m4, b: bogen(mA, mB, 14), g: 0.75, tol: 0.09 }, l_m4b: { f: m4b, b: ende(mA, mB, 15), g: 0.6 }, l_ak: { f: ak, b: bogen(aA, aB, 17), g: 0.75, tol: 0.1 }, l_akb: { f: akb, b: ende(aA, aB, 17), g: 0.6 }, l_mp: { f: mp, b: bogen(pA, pB, 14), g: 0.6, tol: 0.04 }, l_mpb: { f: mpb, b: ende(pA, pB, 14), g: 0.55 },
  l_bu: { f: bu, b: bogen(bA, bB, 16), g: 0.8, tol: 0.13 }, l_bub: { f: bub, b: ende(bA, bB, 16), g: 0.6 }, l_pi: { f: pi, b: [-13, 13, -172, -24, 136, 212], g: 0.7 }, l_pib: { f: pib, b: [-16, 16, -180, -165, 148, 218], g: 0.55 },
};
