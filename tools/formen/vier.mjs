// Vierfachwerfer 66: Aufbau nach dem 3D-Modell „M202A1 FLASH“ von Rombick-3d-Graphics (Sketchfab, nur im Betrachter angesehen) und den Fotos
// „Militaire japonais avec un lance-roquette M202A1 en 1985.jpg“ (Al Chang, gemeinfrei) und „M202 FLASH.jpg“ (gemeinfrei, Wikimedia Commons).
// Frei neu modelliert, ohne Beschriftungen des Vorbilds. Abweichung: das Visier sitzt höher, damit der Blick über das Gehäuse frei bleibt.
// z = mm ab Mündung nach hinten, y = mm über der Mitte des Rohrbündels, +x = rechts.
import { ext, extz, rev, cylz, cylx, cyly, cone, box, U, SU, D, I, both, grow, rrect, circ, curve, clamp, mix, ss } from './sdf.mjs';
import { cut, mir, reihe } from './teile.mjs';
const { abs, hypot, max, min } = Math;
const P = 37.2;                                   // Rohre sitzen bei x, y = ±P
const vier = (f) => (x, y, z) => f(abs(x) - P, abs(y) - P, z);
const kante = (w, h, r) => rrect(-w, w, -h, h, r);

// ================================================================== Gehäuse: Blechkasten mit weit gerundeten Kanten, vorn und hinten umgebördelter Rand, vier Bohrungen
let ge = extz(kante(76, 78, 31), 6, 650, 0.8);
ge = SU(1.4, ge, both(ext(rrect(44, 446, -45, 45, 8), 1.1, 0.8, { c: 76.6 })));
ge = SU(2.2, ge, extz(kante(79.2, 81.2, 33), 0, 25, 2.4), extz(kante(79.6, 81.6, 33.4), 628, 660, 2.4));
ge = SU(1, ge, extz(kante(77.4, 79.4, 32), 456, 632, 1));                                                                                    // hinteres Blech liegt über dem vorderen
ge = D(0.5, ge, both((x, y, z) => max(hypot(x - 77.6, abs(y) - 47.6) - 0.9, 30 - z, z - 452)));                                             // Falz entlang der Rohre
ge = SU(1.2, ge, extz(rrect(-46, 46, 76, 79.6, 1.4), 60, 440, 1));                                                                          // Versteifung oben
ge = D(0.8, ge, reihe(3, 118, 110, ext(rrect(84, 152, 78.6, 90, 1), 30, 1.2)));
ge = D(1, ge, extz(kante(72, 74, 27), -9, 4.6, 1)); ge = D(0.7, ge, vier(cylz(34.6, -20, 372, { r: 0 })), extz(kante(73.4, 75.4, 28), 372, 700, 0));
ge = SU(0.5, ge, cylz(14, 3.6, 6.2, { r: 0.8 })); ge = D(0.3, ge, box(-9, 9, -1.1, 1.1, 2, 4.8, 0.2));                                      // Zentralschraube
ge = SU(0.8, ge, both((x, y, z) => max(hypot(abs(abs(z - 324) - 296), abs(y) - 60) - 2.6, abs(x - 77) - 4.2)));   // Nieten an den Bördeln

// Seitlicher Visierträger links: aufgesetzter Kasten mit abgeschrägter Oberkante, Arm nach oben
let tr = ext([[470, -34, 5], [470, 40, 6], [486, 58, 8], [590, 58, 8], [606, 40, 6], [606, -34, 5]], 6, 1.8, { c: -82 });
tr = SU(3, tr, ext([[500, 20, 4], [506, 86, 6], [518, 97, 5], [546, 97, 5], [556, 86, 6], [562, 20, 4]], 5.4, 1.8, { c: -83.4 }));
tr = SU(3, tr, box(-88, -52, 90, 97.6, 512, 552, 2.6)); tr = D(0.6, tr, ext([[522, 32, 4], [525, 74, 4], [541, 74, 4], [544, 32, 4]], 3, 1, { c: -90 }));
tr = D(0.4, tr, cylx(4.6, -100, -86.6, 2, 488), cylx(4.6, -100, -86.6, 2, 588), cylx(4.6, -100, -86.6, -22, 538));
const sch = U(...[[2, 488], [2, 588], [-22, 538]].map(([y, z]) => D(0.3, cylx(4.1, -88.2, -84, y, z, 0.6), box(-100, -87.4, y - 0.7, y + 0.7, z - 6, z + 6, 0))),
  D(0.3, SU(0.6, cylx(8.4, -98, -84, 62, 531, 1.2), cylx(3, -100, -84, 62, 531, 0.8)), (x, y, z) => { const a = Math.atan2(y - 62, z - 531) * 18 / (2 * Math.PI), q = (a - Math.round(a)) * 2 * Math.PI * 8.4 / 18; return max(hypot(q, hypot(y - 62, z - 531) - 8.8) - 0.9, -96.4 - x + 0); }));

// Visier: kurzes Rohr mit Gummimuschel hinten und Sonnenblende vorn (Achse x = -58, y = 118)
const VX = -58, VY = 118, um = (f) => (x, y, z) => f(x - VX, y - VY, z);
let vi = um(rev([[14.6, 490, 0.3], [18.4, 490, 0.8], [18.4, 503, 1], [17, 505, 1], [17, 540, 1], [18.6, 542, 1], [18.6, 554, 0.8], [14.6, 554, 0.3]]));
vi = SU(2.4, vi, D(0, box(-68, -48, 95, 103, 508, 550, 2), um(cylz(16, 400, 700, { r: 0 })))); vi = D(0.3, vi, um(cylz(14.6, 400, 700, { r: 0 })), um(reihe(6, 510, 5, (x, y, z) => max(hypot(hypot(x, y) - 17.4, z - 510) - 0.8, y - 9))));
vi = SU(0.8, vi, um(D(0.2, SU(0.5, cyly(6.4, 16, 25, 0, 522, 0.8), cylx(5.6, 16, 24.6, 0, 522, 0.8)), (x, y, z) => { const a = Math.atan2(x, z - 522) * 16 / (2 * Math.PI), q = (a - Math.round(a)) * 2 * Math.PI * 6.4 / 16; return max(hypot(q, hypot(x, z - 522) - 6.7) - 0.7, 18 - y); })));
const mu = um(rev([[14.8, 551, 0.4], [18.8, 551, 0.6], [19.4, 556, 1], [18.6, 558, 0.8], [20, 561, 1], [19.2, 563, 0.8], [21, 567, 1.2], [21.4, 571, 1], [18, 571.6, 1], [14.8, 566, 1]]));
const fd = um(U((x, y, z) => max(hypot(x, z - 497) - 0.28, abs(y) - 15), (x, y, z) => max(hypot(y, z - 497) - 0.28, abs(x) - 15), reihe(3, 0, 0, (x, y, z) => max(hypot(y + 2.6, z - 497) - 0.2, abs(x) - 3)), (x, y, z) => max(hypot(y + 5.4, z - 497) - 0.2, abs(x) - 1.8)));
// Korn vorn auf dem Gehäuse in der Visierlinie, dahinter Verschlusshaken der Deckel
let ko = ext([[12, 60, 1], [13, 80, 4], [20, 104, 3], [21, 118, 0.4], [24, 118, 0.4], [27, 102, 4], [44, 80, 4], [45, 60, 1]], (z, y) => mix(3.4, 0.9, ss(84, 112, y)), 0.5, { c: VX });
ko = SU(1, ko, D(0.5, ext([[8, 60, 1], [8, 82.8, 1.2], [48, 82.8, 1.2], [48, 60, 1]], 8.4, 1, { c: VX }), extz(kante(78.6, 80.6, 33), -20, 80, 0)));
const ha = (z0, s) => { const f = U(ext([[z0, 79], [z0, 86, 2], [z0 + 9 * s, 90.6, 3], [z0 + 24 * s, 86.6, 3], [z0 + 24 * s, 79]].sort(() => 0), 7.4, 1), cylx(2.6, -10, 10, 85.4, z0 + 17 * s, 0.5)); return D(0.5, f, ext([[z0 + 3 * s, 82], [z0 + 3 * s, 86.4, 1], [z0 + 9 * s, 87.6, 1], [z0 + 9 * s, 82]], 4, 0.6)); };
const haken = U(ha(6, 1), ha(634, 1));
// Riemenösen rechts
const oese = (z0) => (x, y, z) => { const u = abs(y - 4) - 6, v = abs(z - z0) - 3.4, a = hypot(max(u, 0), max(v, 0)) + min(max(u, v), 0) - 2; return hypot(a, x - 84.4) - 1.5; };
const la = (z0) => box(75, 85.6, -9, -3.4, z0 - 5.4, z0 + 5.4, 1); const os = U(oese(62), oese(612), la(62), la(612));

// ================================================================== Griff: Grundplatte, gerades Griffstück mit Fingermulden, breiter Abzug
let gp = SU(1.4, box(-18, 18, -84.4, -76, 206, 342, 2), box(-13, 13, -88, -80, 226, 318, 1.6)); gp = D(0.5, gp, box(-5, 5, -100, -86.4, 322, 336, 1), box(-5, 5, -100, -83.4, 210, 220, 1));
const gQ = [[258, -78], [257, -98, 7], ...curve([[260, -118], [257.6, -130], [260, -142], [257.6, -155], [260, -167], [257.6, -180], [259, -196]], 3), [257, -214, 5], [262, -220, 4], [300, -220, 4], [305.6, -214, 6], [303, -130, 20], [309, -100, 8], [307, -78]];
const gw = (z, y) => 15.6 - 0.9 * ss(-96, -84, y); let gr = ext(gQ, gw, 8.4); const kern = gr; gr = SU(3, gr, box(-15, 15, -92, -82, 252, 312, 3));
gr = D(0.5, gr, box(-7, 7, -230, -216, 270, 292, 2)); gr = SU(0.6, gr, box(-6, 6, -224, -214, 272, 290, 1.4));
gr = D(0.4, gr, both(cylx(4, 14.8, 30, -100, 296))); const gs = both(D(0.3, cylx(3.4, 12, 16.2, -100, 296, 0.6), box(15.4, 30, -100.6, -99.4, 290, 302, 0)));
const na = I(0.25, grow(0.3, kern), (x, y, z) => max(y + 116, -206 - y, abs(z - 281) - 15.5, 12 - abs(x)));
const ab = ext([[238, -84, 1], ...curve([[235, -94], [236, -106], [240.6, -118], [238, -130]], 5), [241, -132, 1.4], ...curve([[249, -122], [250, -106], [251, -94]], 5), [252, -84, 1]], 5.4, 1.8);
const si = both(U(cylx(6, 12, 20, -91, 326, 0.9), ext([[318, -88, 2], [318, -94, 2], [300, -95, 3], [298, -90, 3]], 1.4, 0.8, { c: 19 })));

// ================================================================== Deckel, aufgeklappt nach unten hängend. Vorn: Dichtung nach vorn, hinten in der Schale der senkrechte Haltebügel für die linke Hand
const dP = (r, o = 0) => rrect(-75 + o, 75 - o, -246 + o, -96 - o, r);
let dv = D(1.2, extz(dP(27), 60, 100, 3.4), extz(dP(22, 4.6), 66, 140, 2)); dv = D(0.8, dv, extz(dP(14, 17), 40, 62.4, 1)); dv = SU(1.4, dv, extz(rrect(-34, 34, -210, -132, 10), 60.8, 66, 1.4));
dv = SU(1.6, dv, box(-14, 14, -120.6, -100, 63, 104, 2), box(-14, 14, -242, -222, 63, 104, 2)); dv = SU(1, dv, both(cyly(5, -99, -88, 20, 58, 0.8)), box(-26, 26, -99, -91, 50, 66, 2)); dv = SU(0.8, dv, box(-8, 8, -252, -244, 62, 84, 1.6));
const di = D(1, extz(dP(26.4, 0.8), 51, 62, 3.6), extz(dP(17, 11), 30, 80, 2.2));
let bg = SU(3, (x, y, z) => { const q = hypot(x / 1.0, max(abs(z - 107) - 3.4, 0)) - 11.6, h = abs(y + 171) - 62; return max(q, h); }, box(-10, 10, -122, -108, 84, 114, 3), box(-10, 10, -234, -220, 84, 114, 3));
bg = D(0.4, bg, reihe(11, 0, 0, (x, y, z) => { const q = y + 171, u = q - clamp(Math.round(q / 8), -5, 5) * 8; return max(hypot(u, hypot(x, max(abs(z - 107) - 3.4, 0)) - 12.4) - 1.5, 0); }));
const sc = U(both(cylx(3.2, 6, 11.4, -115, 106, 0.6)), both(cylx(3.2, 6, 11.4, -227, 106, 0.6)), cylx(3.4, -24, 24, -84.6, 52, 0.6), cylx(3.4, -24, 24, -84.6, 566, 0.6));
// Hinten: Schale mit Schaumstoffpolstern, dient als Schulterstütze
let dh = D(1.2, extz(dP(27), 548, 584, 3.4), extz(dP(22, 5), 555, 640, 2)); dh = SU(1.4, dh, extz(rrect(-40, 40, -214, -128, 12), 545.6, 550, 1.4)); dh = SU(1, dh, both(cyly(5, -99, -88, 20, 562, 0.8)), box(-26, 26, -99, -91, 554, 570, 2), box(-8, 8, -252, -244, 556, 580, 1.6));
const dg = D(1, extz(dP(26.4, 0.8), 581, 589, 3), extz(dP(19, 8), 560, 620, 2));
const ps = both((x, y, z) => { const q = abs(y + 171); return box(5, 64, 5, 66, 556, 577, 5)(x, q, z); });
const sn = U(SU(0.8, box(-18, 18, -91, -79, 44, 60, 1.6), cylx(4.6, -18, 18, -84.6, 52, 0.8)), SU(0.8, box(-18, 18, -91, -79, 558, 574, 1.6), cylx(4.6, -18, 18, -84.6, 566, 0.8)));

// ================================================================== Rohrpaket: vier Pertinaxrohre mit Endringen, Mittelstange mit Halteblechen und Zugbügel; ein Rohr/eine Rakete je Form, viermal gesetzt
const ro = rev([[33.4, 384, 0], [35.2, 384, 0.6], [35.2, 675, 0.2], [36, 676, 0.4], [36, 683, 0.4], [35.2, 684, 0.2], [35.2, 845, 0.2], [36, 846, 0.4], [36, 851, 0.4], [35.2, 852, 0.2], [35.2, 864, 0.4], [37, 866, 0.8], [37, 881, 1.2], [35.4, 884, 0.8], [33.4, 884, 0.4]]);
const ks = vier(cylz(35.4, 300, 900, { r: 0 })); let ra = SU(1, cylz(5, 640, 874, { r: 1 }), D(0.6, U(box(-30, 30, -30, 30, 700, 706, 0.6), box(-30, 30, -30, 30, 856, 862, 0.6)), ks, (x, y, z) => 8 - max(abs(x), abs(y)) - 1e3));
ra = D(0, SU(1, ra, box(-3.6, 3.6, -30, 30, 706, 856, 0.8)), ks); const zb = U((x, y, z) => { const r = hypot(max(abs(y) - 13, 0), z - 878); return hypot(r - 9.4, x) - 2.4; }, box(-4, 4, -8, 8, 866, 876, 1.4));
const kopf = rev([[0, 20, 0], [7, 20, 2], [9, 22.4, 2], ...curve([[14, 31], [22, 45], [28.4, 62], [32, 84]], 4), [32.4, 96, 2], [32.4, 200, 0], [0, 200, 0]]);
const band = rev([[31, 104, 0], [32.9, 104.4, 0.2], [32.9, 112, 0.2], [31, 112.4, 0]]), kap = rev([[0, 16.6, 0], [4.6, 16.6, 1], [6, 18.4, 1], [6, 24, 0], [0, 24, 0]]);
const du = D(0.8, rev([[0, 786, 0], [33.3, 786, 0.4], [33.3, 806, 0.8], [26, 808, 1], [0, 808, 0]]), rev([[0, 779, 0], [8, 779, 0], [23, 812, 0], [0, 812, 0]]));

export default {
  body: { f: ge, b: [-84, 84, -86, 86, -2, 664], g: 1.6, tol: 0.09, len: 26 },
  bracket: { f: tr, b: [-92, -50, -38, 101, 466, 610], g: 0.9 }, screws: { f: sch, b: [-102, -82, -28, 73, 480, 596], g: 0.7 },
  scope: { f: vi, b: [-80, -30, 92, 146, 488, 557], g: 0.7, tol: 0.05 }, cup: { f: mu, b: [-81, -35, 95, 141, 549, 574], g: 0.7, tol: 0.06 }, cross: { f: fd, b: [-74, -42, 102, 134, 495.5, 498.5], g: 0.28, tol: 0.03 },
  front: { f: ko, b: [-68, -48, 58, 120, 6, 50], g: 0.55 }, hooks: { f: haken, b: [-12, 12, 77, 93, 4, 662], g: 0.6 }, eyes: { f: os, b: [74, 88, -11, 16, 52, 622], g: 0.6 },
  plate: { f: gp, b: [-20, 20, -90, -74, 204, 344], g: 0.8 }, grip: { f: gr, b: [-18, 18, -226, -76, 250, 314], g: 0.75 }, stip: { f: na, b: [-18, 18, -208, -114, 262, 298], g: 0.75, tol: 0.1 }, gscrew: { f: U(gs, si), b: [-21, 21, -106, -83, 290, 334], g: 0.5 },
  trigger: { f: ab, b: [-7, 7, -134, -82, 232, 254], g: 0.45 },
  lidf: { f: dv, b: [-78, 78, -254, -86, 48, 106], g: 1.1, tol: 0.12 }, seal: { f: di, b: [-77, 77, -248, -94, 49, 64], g: 1.0, tol: 0.12 }, handle: { f: bg, b: [-14, 14, -236, -106, 82, 122], g: 0.7, tol: 0.08 }, lscrew: { f: sc, b: [-26, 26, -232, -80, 47, 571], g: 0.6 },
  lidr: { f: dh, b: [-78, 78, -254, -86, 543, 587], g: 1.1, tol: 0.12 }, sealr: { f: dg, b: [-77, 77, -248, -94, 579, 591], g: 1.0, tol: 0.12 }, foam: { f: ps, b: [-66, 66, -239, -103, 554, 579], g: 1.2, tol: 0.15 }, hinge: { f: sn, b: [-20, 20, -93, -77, 42, 576], g: 0.7 },
  tube: { f: ro, b: [-39, 39, -39, 39, 382, 886], g: 1.1, tol: 0.1, len: 60 }, rack: { f: ra, b: [-32, 32, -32, 32, 638, 876], g: 0.9, tol: 0.1 }, pull: { f: zb, b: [-7, 7, -27, 27, 862, 892], g: 0.6 },
  head: { f: kopf, b: [-34, 34, -34, 34, 18, 202], g: 1.0, tol: 0.1 }, hband: { f: band, b: [-34, 34, -34, 34, 102, 114], g: 0.8, tol: 0.1 }, fuze: { f: kap, b: [-7, 7, -7, 7, 15, 25], g: 0.4 }, nozzle: { f: du, b: [-35, 35, -35, 35, 778, 814], g: 0.9, tol: 0.1 },
};
