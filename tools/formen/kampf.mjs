// Kampfgewehr (Rollenverschluss, 7,62×51): Umrisse nach Foto vermessen, Einzelheiten nach „Hk G3 Rifle“ von Ulrik Langvandsbråten (Sketchfab, CC BY 4.0).
import { ext, extz, rev, cylz, cylx, cyly, cone, box, planes, U, SU, D, I, grow, both, rotx, rrect, circ, curve, loop, clamp, mix, ss } from './sdf.mjs';
import { cut, cm, radial, reihe, mir, streifen, hkGehaeuse, hkVerschluss, hkKorn, hkDiopter, hkTrommel, hkHebel, hkGriffstueck, hkSicherung } from './teile.mjs';
const SY = 48, TY = 25.3, TR = 9.7;
// Mündungsfeuerdämpfer: sechs Längsschlitze, Haltering
let mf = rev([[0, 0.5], [9.6, 0.5, 0.8], [10.5, 3], [10.5, 46, 1.5], [8.6, 51, 1], [8.6, 56, 0.8], [0, 56]]); mf = D(0.5, mf, cylz(7.6, -5, 40, { r: 0 }), cylz(4.2, 0, 70, { r: 0 }), radial(6, ext(rrect(7, 38, -2.1, 2.1, 2), 8, 0, { c: 12 }), Math.PI / 6));
mf = D(0.4, mf, (x, y, z) => Math.max(Math.abs(z - 43) - 1.1, 9.8 - Math.hypot(x, y)));
const kn = D(0.4, hkKorn({ z0: 122, z1: 167, lr: 12.2, ty: TY, tr: 11.6, sy: SY, zh: 144, ro: 13.6, ri: 11, dh: 11 }), cylz(6.7, 0, 999, { r: 0 }));
let sr = cylz(TR, 160, 440, { cy: TY, r: 0.4 }); sr = D(0.6, sr, ext([[173, TY - 2], [173, TY + 2], [278, TY + 2], [278, TY + 9, 2], [287, TY + 9, 2], [287, TY - 2, 2]], 6, 0, { c: -11 }));
const hb = hkHebel({ x: -9.6, y: TY, z: 190, l: 33 });
// Schlanker Kunststoff-Handschutz mit durchbrochenen Lüftungsschlitzen
const hP = [[166, 16.5], [166, -11, 4], ...curve([[174, -14.6], [200, -15.6], [300, -17.5], [400, -19.6], [430, -19.6]], 5), [438.4, -19.2, 2], [438.4, 16.5]];
let hs = ext(hP, (z) => 19.6 + 2.2 * ss(170, 420, z), (z, y) => (y > 0 ? 7.5 : 11)); hs = D(0.6, hs, cylz(TR + 0.5, 0, 500, { cy: TY, r: 0 }));
hs = D(1, hs, both(reihe(8, 196, 29, ext(rrect(187, 205, -5.4, -0.2, 2.5), 7, 0, { c: 22 })))); hs = D(0.4, hs, both(ext(rrect(172, 433, 5, 7.4, 1.1), 1.2, 0.4, { c: 22 })), both(cylx(2.4, 16, 40, 11, 430)));
hs = SU(0.8, hs, ext([[166.4, -11], [166.4, 10], [172, 10], [172, -13.8, 3]], 20.4, 8));
// Gehäuse, Magazinschacht mit Wulst, Verschluss
let g = hkGehaeuse({ z0: 437, z1: 766, hw: 16.8, bot: -21, cy: 22.4, r: 13.8, sh: 15.5, sicken: [[446, 760, 1.6, 7.4], [446, 760, -8.4, -3.4]], port: [497, 573, 10, 23.5], klauen: [470, 655], naht: [452, 13, 24] });
let sw = ext([[484, -10, 2], [484, -25.5, 2], [566, -26.5, 2], [566, -10, 2]], 18, 1.4); g = SU(1.2, g, sw); g = D(0.6, g, ext([[492.6, -60], [492.6, -10], [559.4, -10], [559.4, -60]], 13.9, 1.5));
g = SU(0.5, g, ...[[443.6, 10], [443.6, -12]].map(([z, y]) => cylx(2.8, -17.9, 17.9, y, z, 0.7))); g = D(0.4, g, cylx(5.2, 0, 60, -15.5, 570));
const bz = hkVerschluss({ port: [497, 573], len: 106, r: 13.8, cy: 16 });
// Griffstück aus grünem Kunststoff
const griff = [[648, -50], [653, -72, 14], ...curve([[660, -90], [669, -108], [679, -130], [687, -145]], 5), [696, -152, 5], [710, -147, 5], [729, -135, 5], [734.5, -123, 5], ...curve([[730, -110], [720, -96], [710, -82], [704, -66]], 5), [706, -48]];
const gs = hkGriffstueck({ hw: 17.4, gw: 15, gy: -74, top: -21.4, kasten: [[570, -15], [570, -58, 3], [577, -64.6, 3], [702, -64.6, 5], [708, -50, 8], [720, -40, 8], [736, -37.6], [764, -37.6], [764, -15]], griff,
  buegel: [[586, -58], [591, -90, 8], [600, -98.8, 6], [646, -98.8, 8], [656, -90, 6], [660, -58]], loch: [[597.5, -65.6, 3], [601.5, -86, 7], [606, -92.2, 6], [643, -92.2, 8], [649.5, -82, 8], [648.6, -65.6, 3]], bolzen: [[577.6, -34], [752, -30]], feld: (x, y, z) => Math.max(-139 - y, y + 84, ext(griff, 99, 0)(x, y, z) + 3.4) });
let gf = SU(0.8, gs.f, both(ext([[586, -32, 3], [586, -56, 3], [664, -56, 3], [690, -50, 3], [690, -32, 3]], 0.5, 0.4, { c: 17.4 })));
const ph = SU(1.4, ext([[560.5, -22], [560.5, -36, 2], [563, -41, 2], [567, -38, 2], [568, -22]], 4, 1.4), box(-6.6, 6.6, -40.6, -33.5, 561, 567, 1.6));
const ab = ext([...curve([[609, -60], [610.5, -68], [614.5, -78], [619.6, -85]], 5), [623, -84, 1], ...curve([[619.4, -76], [617.4, -68], [618, -60]], 5)], 3.3, 1.2);
const si = hkSicherung({ z: 689, y: -44, hw: 17.8, a: 0.5 });
// Gerades Leichtmetallmagazin mit Prägungen und Boden
const A = [[493.6, -14], [493.6, -50], [492, -80], [488, -110], [481.6, -148]], B = [[558, -14], [558, -50], [557.6, -80], [557, -110], [555.6, -156]], S = streifen(A, B);
let mg = ext([...A, ...B.slice().reverse()], 13.2, 2.6); mg = D(0.8, mg, both(ext(S(0.08, 0.2, 0.24, 0.94), 1.5, 0.7, { c: 14.2, fil: 2 })), both(ext(S(0.8, 0.92, 0.24, 0.94), 1.5, 0.7, { c: 14.2, fil: 2 })));
mg = SU(0.8, mg, both(ext(S(0.28, 0.72, 0.3, 0.52), 0.9, 0.6, { c: 13.2, fil: 4 })), both(ext(S(0.28, 0.72, 0.6, 0.9), 0.9, 0.6, { c: 13.2, fil: 4 })));
const mb = ext([[479, -143.6], [558, -152.4], [557.4, -158.8, 2], [477.8, -149.8, 2]], 14.4, 1.2);
// Abschlusskappe aus Stahl und fester Kunststoffschaft mit Griffmulde und Gummikappe
let kp = SU(5, cylz(14.5, 760, 790, { cy: 21.8, r: 1.4 }), ext([[760, -22], [760, 15.5], [790, 15.5], [790, -36, 4], [764, -37.6, 2], [764, -22]], 17.7, 3)); kp = I(0.8, kp, planes([[0, -0.28, 1, 0, 10, 782]], 0)); kp = cut(kp, (x, y, z) => 766.2 - z); kp = D(0.3, kp, cylx(2.8, -30, 30, -27, 774), cylx(2.8, -30, 30, -4, 774));
const sT = curve([[756, 36], [774, 35.8], [788, 34], [800, 28.4], [812, 19.6], [824, 12.4], [840, 8], [866, 6.4], [930, 6.6], [1030, 7.8]], 5), sB = curve([[1030, -106], [1010, -103.6], [950, -90], [900, -74], [850, -57.6], [810, -44], [790, -39], [756, -37.4]], 5);
const bl = (z, y) => { const t = mix(6, 7.6, clamp((z - 800) / 200)), b = mix(-42, -104, clamp((z - 800) / 210)), c = (t + b) / 2, h = (t - b) / 2; return clamp(Math.abs(y - c) / h, 0, 1.2) ** 2; };
let sk = ext([...sT, ...sB], (z, y) => 17.2 + 4.6 * ss(775, 930, z) - 2.4 * ss(800, 880, z) * bl(z, y), (z, y) => (y > 0 ? mix(13.4, 12, ss(800, 860, z)) : mix(4, 12, ss(780, 860, z)))); sk = cut(sk, planes([[0, 0.28, -1, 0, 10, 781.4], [0, 0, 1, 0, 0, 1012.6]], 0));
const sk0 = sk, mu = ext(rrect(850, 936, -30, -13, 8), 99, 0); sk = D(0.9, sk, (x, y, z) => Math.max(mu(x, y, z), -1.5 - sk0(x, y, z), 10 - Math.abs(x))); sk = D(0.8, sk, ext(rrect(946, 968, -58, -36, 4), 40, 0)); sk = D(0.4, sk, both(cylx(5, 18.6, 40, -22, 992)), both(cylx(5, 18.6, 40, -72, 992)));
let gu = ext([[1012, 8.4], [1021, 8.6, 5], [1025, 0, 10], [1026.4, -100, 8], [1020, -105.4, 5], [1012, -104.2]], (z, y) => 22.4 - 2.2 * bl(1000, y), 9); gu = cut(gu, (x, y, z) => 1012.9 - z); for (let i = 0; i < 15; i++) gu = D(0.4, gu, (x, y, z) => Math.hypot(y - (-4 - i * 6.2), z - 1026.6) - 1.5);

export default {
  flash: { f: mf, b: [-12, 12, -12, 12, -1, 57], g: 0.45 }, front: { f: kn, b: [-14, 14, -14, 63, 120, 170], g: 0.5 }, tube: { f: sr, b: [-12, 12, 14, 37, 159, 441], g: 0.6 }, charge: { f: hb, b: [-28, -8, 18, 33, 152, 197], g: 0.4 },
  hand: { f: hs, b: [-23, 23, -22, 18, 165, 440], g: 0.65 }, receiver: { f: g, b: [-20, 20, -28, 38, 436, 768], g: 0.6 }, bolt: { f: bz, b: [-12, 12, 4, 28, 498, 606], g: 0.5 }, cap: { f: kp, b: [-19, 19, -39, 38, 765, 793], g: 0.5 },
  diopter: { f: hkDiopter({ z: 704, sy: SY, top: 35, hole: 5 }), b: [-17, 17, 31, 57, 682, 727], g: 0.45 }, drum: { f: hkTrommel({ z: 704, sy: SY, hole: 5 }), b: [-12, 12, 38, 55, 692, 716], g: 0.4 },
  lower: { f: gf, b: [-19, 19, -154, -20, 568, 766], g: 0.6 }, paddle: { f: ph, b: [-8, 8, -42, -21, 559, 570], g: 0.45 }, trigger: { f: ab, b: [-4, 4, -87, -59, 607, 625], g: 0.45 }, sel: { f: si, b: [-23, 23, -60, -34, 666, 696], g: 0.4 },
  mag: { f: mg, b: [-16, 16, -158, -13, 479, 560], g: 0.55 }, magbase: { f: mb, b: [-16, 16, -161, -142, 476, 560], g: 0.5 },
  stock: { f: sk, b: [-23, 23, -107, 37, 764, 1014], g: 0.8, tol: 0.045 }, pad: { f: gu, b: [-24, 24, -107, 10, 1011, 1028], g: 0.6 },
};
