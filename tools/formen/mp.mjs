// Maschinenpistole (Rollenverschluss, 9 mm): Umrisse nach Foto vermessen, Einzelheiten nach „MP5A3 Game ready“ von tnnv und „H&K MP5“ von wisdom3D (Sketchfab, nur angesehen; Lizenzen: QUELLEN.md).
import { ext, extz, rev, cylz, cylx, cyly, cone, box, planes, U, SU, D, I, grow, both, rotx, rrect, circ, curve, loop, clamp, mix, ss } from './sdf.mjs';
import { cut, cm, radial, reihe, mir, streifen, hkGehaeuse, hkVerschluss, hkKorn, hkDiopter, hkTrommel, hkHebel, hkGriffstueck, hkSicherung } from './teile.mjs';
const SY = 56, TY = 27.5, TR = 10.4;
// Lauf mit drei Warzen und gerundeter Mündung
let lf = rev([[0, 0], [6.6, 0, 1], [7.4, 1.4, 1], [7.9, 3], [7.9, 50], [0, 50]]); lf = SU(1, lf, radial(3, box(6, 10.6, -2.6, 2.6, 25, 36, 1), Math.PI / 2)); lf = D(0.5, lf, cylz(4.5, -5, 12, { r: 0 }));
const kn = D(0.4, hkKorn({ z0: 46, z1: 70, lr: 11.4, ty: TY, tr: 12, sy: SY, zh: 57.5, ro: 12.6, ri: 9.8, dh: 10.5 }), cylz(7.7, 0, 99, { r: 0 }));
// Spannrohr mit Längsschlitz links und Rastkerbe
let sr = cylz(TR, 60, 252, { cy: TY, r: 0.4 }); sr = D(0.6, sr, ext([[101, TY - 2], [101, TY + 2], [186, TY + 2], [186, TY + 9, 2], [195, TY + 9, 2], [195, TY - 2, 2]], 6, 0, { c: -11.5 }));
const hb = hkHebel({ x: -10.2, y: TY, z: 148, l: 30 });
// Handschutz: geschwungener Kunststoff, seitlich eingelassene gerippte Griffflächen
const hP = [[70, 17], [70, -15, 4], ...curve([[78, -19], [110, -22.6], [150, -25.4], [190, -28.6], [225, -32], [240, -33.4]], 6), [246.4, -33.6, 2], [246.4, 17]];
let hs = ext(hP, (z) => 18.6 + 2.6 * ss(80, 220, z), (z, y) => (y > 0 ? 8.5 : 12)); hs = D(0.6, hs, cylz(TR + 0.5, 0, 300, { cy: TY, r: 0 }));
const feld = [[84, -13, 3], [84, 6.5, 3], [236, 6.5, 3], [236, -21, 3]];
hs = D(0.7, hs, both((x, y, z) => Math.max(ext(feld, 99, 0)(x, y, z), 18 + 2.6 * ss(80, 220, z) - x))); for (const h of [-2.5]) hs = D(0.5, hs, both(ext(rrect(76, 241, h - 1.5, h + 1.5, 1.3), 1.4, 0.5, { c: 20 })));
for (let i = 0; i < 7; i++) hs = D(0.7, hs, (x, y, z) => Math.max(Math.hypot(z - (110 + i * 17), y + 24.2 + (110 + i * 17 - 110) * 0.077) - 1.5, Math.abs(x) - 11));
hs = D(0.3, hs, both(cylx(2.2, 15, 40, 12, 239)));
const hn = both((x, y, z) => Math.max(ext(feld, 99, 0)(x, y, z) + 1, x - (18.3 + 2.6 * ss(80, 220, z)), 15 - x, Math.abs(y + 2.5) < 2.6 ? 2.6 - Math.abs(y + 2.5) : -9));
// Gehäuse mit Magazinschacht (aufgenietetes Blechteil mit geprägtem Feld)
let g = hkGehaeuse({ z0: 245, z1: 496, hw: 15.4, bot: -33, cy: 28.4, r: 13.6, sh: 20, sicken: [[302, 490, 11.5, 17], [302, 490, 0.5, 6.4]], port: [311, 369, 14.5, 27.5], klauen: [275, 385], naht: [312, 8, 22] });
let sw = ext([[246.5, -8, 3], [244.5, -49.5, 3], [297.5, -51.5, 3], [300, -8, 3]], 16.6, 1.6); sw = SU(0.9, sw, both(ext([[254, -18, 3], [253, -40, 3], [288, -41.6, 3], [289.5, -18, 3]], 0.7, 0.5, { c: 16.6 })));
sw = SU(0.8, sw, ext([[242.6, -44], [242.6, -51.6, 2], [299.6, -53.6, 2], [299.6, -45.6]], 17.6, 1.4)); g = SU(1.4, g, sw); g = D(0.6, g, ext([[251, -70], [254, -30], [295.5, -30], [292.5, -70]], 12.6, 1.5));
g = SU(0.5, g, ...[[259, -2], [285, -2]].map(([z, y]) => cylx(2.8, -16.4, 16.4, y, z, 0.7))); g = D(0.5, g, cylx(5.4, 0, 60, 1, 262.5));
const bz = hkVerschluss({ port: [311, 369], len: 88, r: 13.6, cy: 21 });
// Abschlusskappe hinten: gleiche Kontur, schräg abgeschnitten, mit Haltebolzen
let kp = SU(5, cylz(14.4, 490, 520, { cy: 28.2, r: 2.4 }), ext([[490, -34, 2], [490, 20], [520, 20], [520, -30, 6]], 16.4, 3)); kp = I(1.2, kp, planes([[0, 0.35, 1, 0, 10, 519]], 0)); kp = D(0.5, kp, both(box(14.4, 20, 0.6, 7, 480, 540, 0.8)), cylx(2.6, -30, 30, -18, 500), box(-9, 9, -60, -24, 480, 540, 1));
kp = cut(kp, (x, y, z) => 496.2 - z);
// Griffstück
const griff = [[386, -56], [389, -78, 14], ...curve([[391.5, -98], [400, -118], [410, -141], [416, -157]], 5), [421, -166, 5], [434, -163, 5], [462, -143, 5], [463.6, -130, 6], ...curve([[456, -112], [446, -96], [436, -80], [429, -64]], 5), [430, -54]];
const gs = hkGriffstueck({ hw: 16, gw: 14.6, gy: -80, top: -33.2, kasten: [[302, -30], [302, -60, 3], [309, -65.4, 3], [428, -65.4, 6], [434, -46, 10], [446, -40.5, 8], [460, -36.4], [494, -36.4], [494, -30]], griff,
  buegel: [[318, -60], [322, -92, 8], [332, -105.4, 6], [380, -105.4, 8], [391, -92, 6], [396, -60]], loch: [[329, -66.4, 3], [333.5, -92, 7], [338, -98.4, 6], [378, -98.4, 8], [384.6, -88, 8], [383, -66.4, 3]], bolzen: [[311, -46], [448, -38.4 + 0]], feld: (x, y, z) => Math.max(-150 - y, y + 92, ext(griff, 99, 0)(x, y, z) + 3.4) });
let gf = SU(0.8, gs.f, both(ext([[318, -40, 3], [318, -58, 3], [396, -58, 3], [420, -50, 3], [420, -40, 3]], 0.5, 0.4, { c: 16 })));
// Magazinhalter-Hebel, Abzug
let ph = SU(1.4, ext([[297.5, -50], [297.5, -78, 3], [301.5, -84.5, 3], [306, -80, 3], [306.4, -50]], 4, 1.4), box(-7, 7, -84, -76, 299, 305.4, 1.6)); ph = D(0.2, ph, reihe(3, 0, 0, () => 9));
const ab = ext([...curve([[345, -60], [346.5, -70], [350.5, -80], [355.6, -87.6]], 5), [359, -86.5, 1], ...curve([[355.4, -78], [353.4, -70], [354, -60]], 5)], 3.3, 1.2);
const si = hkSicherung({ z: 411, y: -47, hw: 16.2, a: 0.5 });
// Gebogenes Magazin mit Längssicke und Bodenblech
const A = curve([[253.5, -30], [252, -60], [249, -84], [243, -108], [232, -135], [220, -160], [208.5, -183]], 6), B = curve([[294, -30], [292, -60], [287, -86], [279.5, -112], [269, -140], [255, -170], [238, -200]], 6), S = streifen(A, B);
let mg = ext([...A, ...B.slice().reverse()], 11.6, 2.8); mg = D(0.8, mg, both(ext(S(0.22, 0.52, 0.2, 0.93), 1.6, 0.8, { c: 12.6, fil: 3 }))); mg = SU(0.7, mg, ext(S(0.82, 1.015, 0.1, 0.95), 12.3, 1));
const mb = ext(S(-0.05, 1.05, 0.955, 1.035, 2), 12.9, 1.4);
// Eingeschobene Schulterstütze: ein Holm je Seite in der Gehäusesicke, Querstück, geschwungene Stützplatte mit Gummiauflage
let st = SU(1, both(ext([[302, 1.2, 1], [302, 5.8, 1], [536, 5.8], [536, 1.2]], 1.7, 0.7, { c: 16.1 })), () => 9);
let pl = ext([[522, 14, 4], [536, 14, 3], [541, 8, 4], [541, -72, 3], [536, -82, 4], [531, -80, 3], [531, -26, 8], [522, -12, 4]], 18.6, 3); pl = SU(3, pl, ext([[512, 9, 2], [512, -6, 3], [530, -6], [530, 9]], 18.2, 2)); pl = D(1.2, pl, box(-12, 12, -70, -22, 500, 537.4, 3), box(-11, 11, -20, 30, 500, 526, 3));
for (let i = 0; i < 3; i++) pl = D(0.6, pl, cylz(3, 500, 560, { cy: -34 - i * 14, r: 0 }));
let gu = ext([[539.5, 12, 3], [546, 9, 4], [548.5, -30, 60], [547, -76, 4], [541, -83, 3], [539.5, -80]], 19.6, 3.4); gu = D(0.4, gu, reihe(17, -70, 0, () => 9)); for (let i = 0; i < 14; i++) gu = D(0.35, gu, (x, y, z) => Math.max(Math.hypot(y - (3 - i * 5.6), z - 549) - 1.3, -9));

export default {
  barrel: { f: lf, b: [-12, 12, -12, 12, -1, 51], g: 0.45 }, front: { f: kn, b: [-14, 14, -13, 70, 44, 73], g: 0.45 }, tube: { f: sr, b: [-12, 12, 16, 39, 59, 253], g: 0.55 }, charge: { f: hb, b: [-28, -8, 20, 35, 112, 155], g: 0.4 },
  hand: { f: hs, b: [-23, 23, -35, 18, 69, 248], g: 0.6 }, hnarbe: { f: hn, b: [-22, 22, -22, 8, 83, 238], g: 0.7, tol: 0.05 },
  receiver: { f: g, b: [-19, 19, -55, 43, 241, 498], g: 0.55 }, bolt: { f: bz, b: [-12, 12, 9, 33, 312, 403], g: 0.5 }, cap: { f: kp, b: [-18, 18, -36, 44, 495, 522], g: 0.5 },
  diopter: { f: hkDiopter({ z: 424, sy: SY, top: 41, hole: 5.4 }), b: [-17, 17, 37, 65, 402, 447], g: 0.45 }, drum: { f: hkTrommel({ z: 424, sy: SY, hole: 5.3 }), b: [-12, 12, 46, 63, 412, 436], g: 0.4 },
  lower: { f: gf, b: [-18, 18, -168, -32, 300, 496], g: 0.6 }, stip: { f: gs.narbe, b: [-18, 18, -152, -90, 385, 466], g: 0.6, tol: 0.05 }, paddle: { f: ph, b: [-8, 8, -86, -49, 296, 308], g: 0.45 }, trigger: { f: ab, b: [-4, 4, -89, -59, 343, 361], g: 0.45 }, sel: { f: si, b: [-21, 21, -62, -38, 388, 418], g: 0.4 },
  mag: { f: mg, b: [-14, 14, -202, -29, 206, 297], g: 0.42, tol: 0.022 }, magbase: { f: mb, b: [-14, 14, -206, -172, 198, 246], g: 0.5 },
  rails: { f: st, b: [-19, 19, 0, 7, 300, 528], g: 0.45 }, butt: { f: pl, b: [-20, 20, -84, 16, 510, 543], g: 0.6 }, pad: { f: gu, b: [-21, 21, -85, 14, 538, 551], g: 0.55 },
};
