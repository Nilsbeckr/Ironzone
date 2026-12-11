import * as THREE from 'three';
import { bipod } from './rifles.js';
import { buis } from './attach.js';

// Vermessen nach Fotos (tools/vergleich.js, Neigung korrigiert):
// Maschinengewehr ≈ M249 Para (914 mm), Scharfschützengewehr ≈ AWM .338 (1270 mm), Anti-Material ≈ Barrett M82A1 (1448 mm),
// Bullpup ≈ Steyr AUG A3 (790 mm, Gehäuse mit Picatinny-Schiene und Klappvisieren). Große Teile als Lofts mit gerundeten Querschnitten.

const cl = (v) => Math.min(1, Math.max(0, v));

/** Pistolengriff (waagerechte Schnitte) mit genarbten Seitenflächen */
function gripLoft(k, p, key, GP, w, rt = 0.009, rb = 0.007) {
  k.loftProfile(p, key, GP, { axis: 'y', w, rt, rb, step: 0.004 });
  if (k.d) for (const sx of [-1, 1]) k.loftProfile(p, 'rubber', k.band(GP, 0.28, 0.66, { cut0: 0.014, cut1: 0.024 }), { axis: 'y', w: 0.00045, rt: 0.0004, c: sx * (w - 0.0002) });
}

/** M249 Para: Feuerdämpfer, Gaszylinder mit Regler, Korn, Zweibein, Handschutz mit Schienen, Laufgriff (links abgeklappt), Gehäuse (Blech,
 *  Nietreihen) mit aufklappbarem Zuführdeckel (Holosight), Gurtkasten links mit Gurt, Pistolengriff, Teleskopschaft. Laufachse y = 0.075. */
export function buildLMG(k) {
  const R = k.root, Z = (d) => -0.58 + d / 100, Y = (h) => 0.075 + h / 100, SY = Y(6.1);
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  if (!k.att.muzzle) {
    k.lathe(R, 'gun', [[0.0049, Z(0) + 0.006], [0.0049, Z(0)], [0.0105, Z(0)], [0.0118, Z(0.4)], [0.0118, Z(3.6)], [0.0098, Z(4.2)]], 0, 0.075, 24);
    k.cyl(R, 'dark', 0.005, 0.002, 0, 0.075, Z(0) + 0.006, 14);
    if (k.d) for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; k.box(R, 'dark', 0.0024, 0.0014, 0.022, Math.cos(a) * 0.0113, 0.075 + Math.sin(a) * 0.0113, Z(1.9), 0, 0, a - Math.PI / 2); }
  }
  k.cyl(R, 'gun', 0.0095, Z(44) - Z(4), 0, 0.075, (Z(4) + Z(44)) / 2, 20);
  k.cyl(R, 'gun', 0.011, Z(14.5) - Z(7.5), 0, Y(-3.8), (Z(7.5) + Z(14.5)) / 2, 18);
  if (k.d) { k.cyl(R, 'gun', 0.0075, 0.006, 0, Y(-3.8), Z(7.2), 14); k.loft(R, 'gun', [{ s: Z(6.9), a0: Y(-4.2), a1: Y(-3.4), w: 0.016, rt: 0.003 }, { s: Z(7.5), a0: Y(-4.2), a1: Y(-3.4), w: 0.016, rt: 0.003 }]); }   // Gasregler mit Flügel
  // Gasblock mit Kornturm, Zweibein darunter
  k.loftProfile(R, 'gun', P([[11, -5.0], [11, 2.0], [14.5, 2.0], [14.5, -5.0]]), { w: 0.0125, rt: 0.006, rb: 0.006 });
  if (!k.att.optic) k.loftProfile(R, 'gun', P([[11.2, 2.0], [11.6, 6.0], [12.6, 6.2], [13.6, 2.0]]), { w: (z) => 0.0055 - cl((z - Z(11.2)) / 0.024) * 0.001, rt: 0.0015, rb: 0.0005 });
  bipod(k, R, 0.0145, Y(-5.8), Z(13.2), 'gun', 0.19);
  // Handschutz mit Schienen (unten, seitlich)
  k.loftProfile(R, 'blk', P([[14.6, 1.0], [31.2, 1.6], [31.2, -8.2], [22, -8.1], [17, -7.6], [14.6, -6.0]]), { w: 0.025, rt: 0.008, rb: 0.007 });
  const hc = (Z(16.5) + Z(30.6)) / 2, hl = Z(30.6) - Z(16.5);
  { const g = new THREE.Group(); g.position.set(0, Y(-8.2) - 0.0025, hc); g.rotation.z = Math.PI; R.add(g); k.rail(g, hl, 0, 0, 0, 'blk'); }
  for (const sx of [-1, 1]) { const g = new THREE.Group(); g.position.set(sx * 0.0275, Y(-3.4), hc); g.rotation.z = -sx * Math.PI / 2; R.add(g); k.rail(g, hl - 0.02, 0, 0, 0, 'blk'); }
  // Laufgriff (seitlich links abgeklappt): Schelle, Arm, Griffstück mit Gummi
  k.lathe(R, 'gun', [[0.0001, Z(31.6)], [0.0128, Z(31.6)], [0.0128, Z(34.2)], [0.0001, Z(34.2)]], 0, 0.075, 22);
  k.loft(R, 'gun', [{ s: Z(32.3), a0: 0.071, a1: 0.079, w: 0.013, rt: 0.003, c: -0.022 }, { s: Z(33.7), a0: 0.071, a1: 0.079, w: 0.013, rt: 0.003, c: -0.022 }]);
  k.lathe(R, 'rubber', [[0.0001, Z(34.4)], [0.0072, Z(34.5)], [0.0086, Z(35.2)], [0.0086, Z(40.8)], [0.0072, Z(41.4)], [0.0001, Z(41.5)]], -0.036, 0.073, 18);
  if (k.d) k.knurl(R, 'dark', 12, 0.0087, Z(35.6), Z(40.4), -0.036, 0.073, 0.0012, 0.0006);
  k.loft(R, 'gun', [{ s: Z(33), a0: 0.069, a1: 0.077, w: 0.003, rt: 0.0015, c: -0.036 }, { s: Z(42), a0: 0.069, a1: 0.077, w: 0.003, rt: 0.0015, c: -0.036 }]);
  // Übergang Handschutz → Gehäuse (sonst nur der blanke Lauf): Gasrohr unten, kräftiger Laufansatz mit Kühlrippen, Gehäusefront mit Laufverriegelung
  k.cyl(R, 'gun', 0.0088, Z(42.2) - Z(31.0), 0, Y(-3.8), (Z(31.0) + Z(42.2)) / 2, 16);
  k.lathe(R, 'gun', [[0.0094, Z(34.2)], [0.0128, Z(35.0)], [0.0128, Z(42.2)]], 0, 0.075, 22);
  if (k.d) for (let d = 35.8; d < 38.6; d += 0.7) k.ring(R, 'gun', 0.0133, 0.0011, 0, 0.075, Z(d), 'z');
  k.loftProfile(R, 'gun', P([[38.8, 0.9], [42.1, 1.4], [42.1, -7.4], [40.4, -7.4], [38.8, -6.0]]), { w: 0.0245, rt: 0.005, rb: 0.004 });
  if (k.d) { k.pin(R, 0.0034, 0, Y(-2.2), Z(40.4), 'steel', 0.05); k.box(R, 'dark', 0.0012, 0.006, 0.012, -0.0247, Y(-4.6), Z(40.6)); }
  // Gehäuse (Stahlblech) mit Nietreihen, Spannschlitz rechts, Hülsenauswurf unten, Stiften, eingeklappter Kimme
  k.loftProfile(R, 'gun', P([[42.0, 1.8], [73.8, 1.8], [74.6, -0.4], [75.2, -3.4], [75.2, -11.2], [72, -10.4], [66.5, -10.0], [59.6, -10.6], [56, -10.2], [54, -8.5], [44, -8.0], [42, -7.6]]), { w: 0.028, rt: 0.004, rb: 0.004, seg: 3 });
  if (k.d) {
    k.box(R, 'dark', 0.001, 0.014, 0.05, 0.0282, Y(-3.6), Z(50.5));
    k.box(R, 'dark', 0.03, 0.001, 0.07, 0, Y(-8.2) - 0.0005, Z(50));
    for (const [d, h] of [[44.5, -5.5], [70.5, -6.0], [73.2, -2.0]]) k.pin(R, 0.0028, 0, Y(h), Z(d), 'steel', 0.0575);
    const rv = []; for (let d = 43.2; d < 73; d += 2.4) for (const sx of [-1, 1]) { rv.push([sx * 0.028, Y(0.8), Z(d), sx]); if (d > 56 || d < 47) rv.push([sx * 0.028, Y(-7.0), Z(d), sx]); }
    k.rivets(R, 'gun', rv, 0.0016, 0.4);
  }
  const bolt = k.part('bolt', 0.03, Y(-3.6), Z(47.5));
  k.box(bolt, 'steel', 0.010, 0.008, 0.016, 0.0015, 0, 0);   // Hebel steckt im Spannschlitz und trägt den Knauf
  { const kn = k.lathe(bolt, 'gun', [[0.0001, -0.007], [0.0036, -0.0068], [0.0044, -0.004], [0.0044, 0.004], [0.0036, 0.0068], [0.0001, 0.007]], 0, 0, 14); kn.position.set(0.012, 0, 0); kn.rotation.set(0, Math.PI / 2, 0); }
  // Zuführdeckel (klappt beim Nachladen auf) mit Schiene, Verriegelungen und Holosight
  const cover = k.part('cover', 0, Y(1.8), Z(51));
  const C = (pts) => pts.map(([d, h]) => [Z(d) - Z(51), Y(h) - Y(1.8)]);
  k.loftProfile(cover, 'gun', C([[51, 1.8], [51, 3.4], [52, 3.9], [70.4, 3.9], [70.8, 2.8], [70.8, 1.8]]),   // Deckel liegt auf dem Gehäuse (Oberkante = Schienenfuß)
    { w: 0.03, rt: 0.006, rb: 0.001, seg: 3 });
  k.rail(cover, Z(68) - Z(52.5), 0, Y(3.9) - Y(1.8) + 0.0025, (Z(52.5) + Z(68)) / 2 - Z(51), 'gun');
  if (k.d) for (const sx of [-1, 1]) k.loft(cover, 'gun', [{ s: Z(69.0) - Z(51), a0: -0.004, a1: 0.006, w: 0.0013, rt: 0.0012, c: sx * 0.031 }, { s: Z(70.6) - Z(51), a0: -0.004, a1: 0.006, w: 0.0013, rt: 0.0012, c: sx * 0.031 }]);
  // Klappkimme (Diopter) hinten auf dem Deckel, aufgestellt; mit Optik eingeklappt
  const coverRail = Y(3.9) - Y(1.8) + 0.00825;
  buis(k, cover, Z(69.4) - Z(51), null, coverRail, SY - Y(1.8), !k.att.optic, 'gun');
  // Abzugsbügel, Abzug, Pistolengriff
  k.rprof(R, 'blk', P([[55.8, -10.2], [56.2, -13.6], [57.2, -14.4], [61.6, -14.4], [61.8, -10.4]]), 0.014, 0, 0.0015, { holes: [P([[56.8, -10.8], [57.0, -13.4], [61.0, -13.6], [61.0, -10.8]])] });
  const t = k.part('trigger', 0, Y(-10.4), Z(58.6));
  k.rprof(t, 'gun', [[-0.0035, 0.001], [0.0035, 0.001], [0.004, -0.01], [0.001, -0.019], [-0.003, -0.02], [-0.002, -0.01]], 0.0055, 0, 0.0008);
  gripLoft(k, R, 'blk', P([[61.0, -10.0], [61.4, -14.4], [62.0, -19.0], [62.6, -21.4], [64.4, -21.6], [66.8, -21.2], [68.6, -20.6], [68.4, -18.0], [66.6, -15.0], [65.6, -10.0]]), 0.0158);
  // Gurtkasten (OD) links unter dem Gehäuse mit Deckel, Verschluss und gegurteten Patronen zur Zuführung
  const box = k.part('mag', -0.03, Y(-7.6), Z(51));
  const Bx = (pts) => pts.map(([d, h]) => [Z(d) - Z(51), Y(h) - Y(-7.6)]);
  k.loftProfile(box, 'od', Bx([[44, 0], [58, 0], [58, -13.8], [57.4, -14.4], [44.6, -14.4], [44, -13.8]]), { w: 0.0355, rt: 0.006, rb: 0.008 });
  if (k.d) {
    k.loftProfile(box, 'od', Bx([[44.6, -0.4], [57.4, -0.4], [57.4, -2.4], [44.6, -2.4]]), { w: 0.0362, rt: 0.002, rb: 0.002 });
    k.loft(box, 'gun', [{ s: Z(50.2) - Z(51), a0: Y(-3.6) - Y(-7.6), a1: Y(-2.0) - Y(-7.6), w: 0.0028, rt: 0.001, c: -0.0362 }, { s: Z(51.8) - Z(51), a0: Y(-3.6) - Y(-7.6), a1: Y(-2.0) - Y(-7.6), w: 0.0028, rt: 0.001, c: -0.0362 }]);
    for (let i = 0; i < 7; i++) {
      k.cyl(box, 'brass', 0.0029, 0.05, -0.0075 + i * 0.0003, 0.006 + i * 0.0105, 0.002, 10, 0.0024);
      k.box(box, 'dark', 0.0064, 0.0035, 0.012, -0.0075 + i * 0.0003, 0.006 + i * 0.0105, 0.012);   // Gurtglieder
    }
  }
  // Teleskopschaft (Para): Oberholm, Vorderstrebe, Unterholm, Schaftplatte mit Gummikappe
  const stock = k.part('stock'), so = { w: 0.0195, rt: 0.006, rb: 0.006 };
  k.loftProfile(stock, 'blk', P([[76, -2.6], [77, -3.2], [87.6, -2.9], [89.2, -1.3], [91.4, -1.4], [91.4, -5.3], [78.5, -5.4], [76.0, -5.4]]), so);
  k.loftProfile(stock, 'blk', P([[74.6, -0.2], [76, -2.6], [78.5, -5.4], [79.4, -10.8], [78, -12.5], [75.6, -13.8], [75.0, -11.4]]), { ...so, w: 0.0192 });
  k.loftProfile(stock, 'blk', P([[79.2, -10.8], [85.8, -11.4], [86, -14.8], [83, -14.8], [80, -13.3], [78, -12.6]]), { ...so, w: 0.0188 });
  k.loftProfile(stock, 'blk', P([[85.6, -5.2], [91.4, -5.2], [91.4, -16.0], [89, -16.3], [87.2, -16.4], [86, -14.8], [85.6, -11.4]]), { ...so, w: 0.0197 });
  k.loftProfile(stock, 'rubber', P([[91.0, -1.2], [91.8, -1.2], [91.8, -16.1], [91.0, -16.1]]), { w: 0.021, rt: 0.007, rb: 0.007 });
  k.anchor('grip', 0, Y(-16), Z(64.6));
  k.anchor('fore', 0, Y(-8.2) - 0.006, Z(28.2));   // Stützhand hinten unter dem Handschutz (trägt das Gewicht nahe am Schwerpunkt)
  k.muzzle(0, 0.075, -0.58);
  R.userData.mounts = {
    top: { p: cover, y: coverRail, z0: Z(52.5) - Z(51), z1: Z(68) - Z(51), zr: Z(67.6) - Z(51) },
    muzzle: { y: 0.075, z: Z(4.2), r: 0.0095, cal: '556' },
    under: { y: Y(-8.2) - 0.0025 - 0.00575, z0: Z(16.5), z1: Z(30.6), zGrip: Z(25) },
    side: { x: 0.0275 + 0.00575, y: Y(-3.4), z0: Z(17.5), z1: Z(29.6) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.03, Y(-6), Z(50));
  R.userData.magWell = new THREE.Vector3(-0.03, Y(-7.6), Z(51));
}

/** AWM .338: Mündungsbremse, kannelierter Lauf, grüner Daumenloch-Schaft (Vorderschaft als Rinne mit Seitenwänden, Brücke, Bügel, Griff,
 *  Unterholm, Kolben mit Wangenauflage und Einbein), Zylinderverschluss (Kammer animiert), Zielfernrohr, Zweibein, 5-Schuss-Magazin. */
export function buildSniper(k) {
  const R = k.root, Z = (d) => -0.83 + d / 100, Y = (h) => 0.075 + h / 100, railTop = Y(2.4) + 0.00825, SY = railTop + 0.033;
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  if (!k.att.muzzle) {
    k.lathe(R, 'gun', [[0.0058, Z(0.3) + 0.006], [0.0058, Z(0.3)], [0.019, Z(0.3)], [0.022, Z(1)], [0.022, Z(8)], [0.016, Z(9.2)], [0.012, Z(9.6)]], 0, 0.075, 28);
    k.cyl(R, 'dark', 0.0059, 0.002, 0, 0.075, Z(0.3) + 0.006, 14);
    if (k.d) for (const sx of [-1, 1]) for (const d of [2.6, 4.6, 6.6]) k.oval(R, 'dark', Z(d) - 0.006, Z(d) + 0.006, 0.075, 0.012, sx * 0.0218, 0.0016);
  }
  k.lathe(R, 'gun', [[0.0115, Z(9.5)], [0.0122, Z(20)], [0.0145, Z(46)], [0.0155, Z(60)]], 0, 0.075, 24);
  if (k.d) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.box(R, 'dark', 0.0024, 0.0012, 0.27, Math.cos(a) * 0.0127, 0.075 + Math.sin(a) * 0.0127, Z(26), 0, 0, a + Math.PI / 2); }
  // Schaft (Kunststoff, grün)
  const S = 'od';
  k.loftProfile(R, S, P([[42.2, -1.5], [84.5, -1.5], [84.5, -11.6], [83, -12.9], [79, -13.1], [73, -12.6], [71.6, -8.8], [68, -8.2], [64, -7.0], [60, -6.6], [46, -6.4], [43.2, -5.6], [42.2, -3.0]]), { w: 0.026, rt: 0.003, rb: 0.012 });
  for (const sx of [-1, 1]) k.loftProfile(R, S, P([[42.2, 0.4], [43.6, 2.6], [60.5, 2.6], [62, 1.8], [83.5, 1.8], [84.5, 0.8], [84.5, -1.7], [42.2, -1.7]]), { w: 0.00448, rt: 0.0038, rb: 0.001, c: sx * 0.02148 });
  k.loftProfile(R, S, P([[84.3, 0.8], [96, 0.3], [99, 0.75], [99, -7.6], [95.6, -7.1], [92.2, -7.2], [87.4, -7.6], [84.6, -7.4], [84.3, -7.4]]), { w: (z) => 0.0242 - cl((z - Z(86)) / 0.12) * 0.0025, rt: 0.008, rb: 0.003 });
  k.loftProfile(R, S, P([[84.4, -10.2], [87.9, -10.2], [87.9, -11.3], [87.6, -11.3], [84.5, -11.6], [84.4, -11.5]]), { w: 0.0135, rt: 0.003, rb: 0.004 });
  k.loftProfile(R, S, P([[87.4, -7.4], [92.2, -7.4], [93.2, -9.0], [94.6, -11.0], [95.0, -13.5], [94.6, -16.0], [94, -17.2], [91.5, -17.6], [89.8, -17.2], [88.6, -13.0], [87.8, -10.2]]), { axis: 'y', w: 0.0155, rt: 0.009, rb: 0.008, step: 0.004 });
  k.loftProfile(R, S, P([[94.6, -12.4], [97.6, -11.4], [99.6, -11.0], [99.6, -16.0], [97.5, -16.4], [94.6, -17.0]]), { w: 0.0145, rt: 0.005, rb: 0.006 });
  k.loftProfile(R, S, P([[98.4, 0.78], [100, 0.9], [104, 1.3], [114.6, 1.2], [115.5, -1.6], [120.5, -1.7], [121.5, -0.7], [126.4, -0.7], [126.6, -16.4], [122, -16.9], [116, -16.8], [112, -17.5], [110, -17.4],
    [108.8, -13.4], [106, -12.6], [103.5, -13.0], [101.6, -14.6], [99.5, -16.0], [98.4, -16.0], [98.4, -11.4], [98.6, -7.6]]), { w: 0.0232, rt: 0.008, rb: 0.006, step: 0.006 });
  k.loftProfile(R, 'rubber', P([[126.2, -0.6], [127.4, -0.6], [127.4, -16.6], [126.2, -16.6]]), { w: 0.0245, rt: 0.007, rb: 0.007 });
  // Wangenauflage (verstellbar, Metall), Einbein hinten, Riemenösen, Belüftungsschlitze vorn
  k.loftProfile(R, 'gun', P([[100.6, -1.0], [114.4, -1.0], [114.4, -2.4], [100.6, -2.4]]), { w: 0.0246, rt: 0.002, rb: 0.001 });
  if (k.d) {
    k.cyl(R, 'gun', 0.006, 0.03, 0, Y(-17.2) - 0.012, Z(118.5), 14, 0.0055, 'y');   // Einbein
    k.cyl(R, 'rubber', 0.0075, 0.006, 0, Y(-17.2) - 0.029, Z(118.5), 14, 0.0075, 'y');
    for (const z of [Z(47), Z(122)]) { k.cyl(R, 'steel', 0.0028, 0.008, 0, (z < Z(100) ? Y(-6.4) : Y(-16.8)) - 0.002, z, 8, 0.0028, 'y'); k.ring(R, 'steel', 0.007, 0.0014, 0, (z < Z(100) ? Y(-6.4) : Y(-16.8)) - 0.0085, z, 'x'); }
    for (const sx of [-1, 1]) for (const d of [48, 54, 60]) k.oval(R, 'dark', Z(d) - 0.009, Z(d) + 0.009, Y(-3.6), 0.006, sx * 0.0261, 0.001);
  }
  const t = k.part('trigger', 0, Y(-7.4), Z(85.8));
  k.rprof(t, 'gun', [[-0.003, 0.001], [0.003, 0.001], [0.0035, -0.009], [0.001, -0.017], [-0.003, -0.018], [-0.002, -0.009]], 0.005, 0, 0.0008);
  // Gehäuse mit Schienensockel und Auswurffenster, Magazinhalter vor dem Bügel
  k.cyl(R, 'gun', 0.0162, Z(93.4) - Z(59.5), 0, 0.075, (Z(59.5) + Z(93.4)) / 2, 28);
  k.loftProfile(R, 'gun', P([[60.4, 1.2], [60.4, 2.4], [92.4, 2.4], [92.4, 1.2]]), { w: 0.011, rt: 0.0015, rb: 0.001 });
  k.rail(R, Z(92) - Z(61), 0, Y(2.4) + 0.0025, (Z(61) + Z(92)) / 2, 'gun');
  if (k.d) { k.box(R, 'dark', 0.001, 0.012, 0.06, 0.0163, 0.078, Z(82)); k.loft(R, 'gun', [{ s: Z(82.6), a0: Y(-13.4), a1: Y(-11.8), w: 0.006, rt: 0.002, rb: 0.002 }, { s: Z(84.2), a0: Y(-13.4), a1: Y(-11.8), w: 0.006, rt: 0.002, rb: 0.002 }]); }
  const bolt = k.part('bolt', 0, 0.075, Z(89));
  k.cyl(bolt, 'steel', 0.0105, 0.066, 0, 0, 0.026, 18);
  k.lathe(bolt, 'gun', [[0.0001, 0.041], [0.0132, 0.041], [0.0132, 0.068], [0.011, 0.071], [0.0001, 0.071]], 0, 0, 18);
  { const a = new THREE.Vector3(0.012, 0, 0.028), b = new THREE.Vector3(0.056, -0.018, 0.03); const m = k.cyl(bolt, 'gun', 0.0042, a.distanceTo(b), (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 12, 0.0042, 'x'); m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x); }
  { const knob = k.mesh(bolt, new THREE.SphereGeometry(0.0105, 20, 14), 'blk', true); knob.position.set(0.06, -0.02, 0.03); }
  // Klappvisiere auf der Schiene (das Original hat keine; Notvisier), mit Optik eingeklappt
  buis(k, R, Z(90.4), Z(62.4), railTop, SY, !k.att.optic, 'blk');
  // Magazin (bündig, unten sichtbar), Zweibein
  const mag = k.part('mag', 0, Y(-9), Z(77.4));
  k.loftProfile(mag, 'gun', [[Z(73.4) - Z(77.4), 0], [Z(81.6) - Z(77.4), 0], [Z(81.6) - Z(77.4), Y(-13.3) - Y(-9)], [Z(73.4) - Z(77.4), Y(-13.3) - Y(-9)]], { w: 0.0248, rt: 0.002, rb: 0.004 });
  k.anchor('grip', 0, Y(-13), Z(90.6));
  k.anchor('fore', -0.012, Y(-6.5) - 0.004, Z(56));
  k.muzzle(0, 0.075, Z(0.3));
  R.userData.mounts = {
    top: { y: railTop, z0: Z(61.2), z1: Z(91.8), zr: Z(88.8) },
    muzzle: { y: 0.075, z: Z(9.6), r: 0.0118, cal: '338' },
    under: { y: Y(-6.4), z0: Z(41.5), z1: Z(47.5), len: 0.21 },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.02, Y(1.0), Z(84));
  R.userData.magWell = new THREE.Vector3(0, Y(-9), Z(77.4));
}

/** Barrett M82A1: Zweikammer-Mündungsbremse (Pfeilform), kannelierter Lauf, Oberschale mit Kühlöffnungen, Zielfernrohr, Unterschale mit
 *  10-Schuss-Magazin, Griff, Schaftkappe und hinterer Stütze, Zweibein. Laufachse y = 0.075, Mündung z = -1.06. */
export function buildAMR(k) {
  const R = k.root, Z = (d) => -1.06 + d / 100, Y = (h) => 0.075 + h / 100, railTop = Y(3.6) + 0.00825, SY = railTop + 0.034;
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  // Mündungsbremse: vorn spitz (Pfeil), zwei Kammern mit großen Seitenfenstern
  k.loftProfile(R, 'gun', P([[0.3, -2.0], [0.3, 2.0], [1.2, 2.5], [10, 2.5], [11, 1.6], [11, -1.6], [10, -2.5], [1.2, -2.5]]), { w: (z) => 0.019 + cl((z - Z(0.3)) / 0.012) * 0.01, rt: 0.006, rb: 0.006 });
  if (k.d) for (const sx of [-1, 1]) for (const [d0, d1] of [[2, 5], [6.4, 9.4]]) k.oval(R, 'dark', Z(d0), Z(d1), 0.075, 0.032, sx * 0.0291, 0.0012);
  k.cyl(R, 'dark', 0.0066, 0.002, 0, 0.075, Z(0.3) - 0.0002, 14);
  k.cyl(R, 'gun', 0.014, Z(52) - Z(10.8), 0, 0.075, (Z(10.8) + Z(52)) / 2, 24);
  if (k.d) for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.box(R, 'dark', 0.0028, 0.0012, 0.34, Math.cos(a) * 0.0139, 0.075 + Math.sin(a) * 0.0139, Z(30), 0, 0, a + Math.PI / 2); }
  // Oberschale vorn (Laufführung) mit ovalen Kühlöffnungen
  k.loftProfile(R, 'gun', P([[49, -2.4], [49, 2.6], [50.6, 3.3], [56, 3.9], [78, 3.3], [78, -2.9], [56, -2.9], [50.6, -2.9]]), { w: 0.025, rt: 0.008, rb: 0.004 });
  if (k.d) for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) k.oval(R, 'dark', Z(56.6 + i * 4.8), Z(60.4 + i * 4.8), Y(0.3), 0.026, sx * 0.0251, 0.001);
  bipod(k, R, 0.022, Y(-3.6), Z(58), 'gun', 0.26, true);
  // Oberschale hinten mit Schiene, Unterschale, Rückteil
  k.loftProfile(R, 'gun', P([[77.6, -2.9], [77.6, 3.4], [116, 3.6], [116, -2.6]]), { w: 0.023, rt: 0.004, rb: 0.0015 });
  k.rail(R, Z(113) - Z(79), 0, Y(3.6) + 0.0025, (Z(79) + Z(113)) / 2, 'gun');
  k.loftProfile(R, 'gun', P([[76, -2.8], [76.4, -7.5], [78, -9.6], [86, -9.9], [101.4, -9.0], [107.8, -8.6], [108.4, -9.8], [116.4, -2.6]]), { w: 0.0235, rt: 0.0015, rb: 0.005 });
  k.loftProfile(R, 'gun', P([[116, 3.6], [138, 3.7], [140.2, 3.9], [140.2, -2.4], [116, -2.6]]), { w: 0.024, rt: 0.006, rb: 0.003 });
  if (k.d) {
    k.box(R, 'dark', 0.001, 0.016, 0.1, 0.0232, Y(0.2), Z(93));
    for (const [d, h] of [[80, -5.0], [114, -0.5]]) { k.pin(R, 0.0042, 0, Y(h), Z(d), 'steel', 0.0485); k.cyl(R, 'dark', 0.0012, 0.0492, 0, Y(h), Z(d), 8, 0.0012, 'x'); }
    const rv = []; for (let d = 118; d < 139; d += 3) for (const sx of [-1, 1]) rv.push([sx * 0.024, Y(-1.6), Z(d), sx]);
    k.rivets(R, 'gun', rv, 0.0018, 0.4);
  }
  const bolt = k.part('bolt', 0.0232, Y(0.2), Z(93));
  k.box(bolt, 'steel', 0.002, 0.012, 0.09, 0, 0, 0);
  // Abzugsbügel, Abzug, Griff
  k.rprof(R, 'gun', P([[102, -8.8], [102.4, -12.6], [103.4, -13.4], [108, -13.2], [108.6, -9.4]]), 0.014, 0, 0.0006, { holes: [P([[103, -9.3], [103.4, -12.4], [107.4, -12.4], [107.6, -9.75]])] });   // (Lochecke hinten unter der schrägen Oberkante, sonst schneidet das Loch den Umriss)
  const t = k.part('trigger', 0, Y(-9.0), Z(105));
  k.rprof(t, 'gun', [[-0.0035, 0.001], [0.0035, 0.001], [0.004, -0.01], [0.001, -0.019], [-0.003, -0.02], [-0.002, -0.01]], 0.006, 0, 0.0008);
  gripLoft(k, R, 'blk', P([[108.4, -8.4], [109.4, -12.0], [110.6, -15.0], [113, -15.4], [116.8, -14.2], [115.6, -11.2], [114.2, -8.2]]), 0.0165);
  // Schaftkappe (dickes Gummipolster) und hintere Stütze
  k.loftProfile(R, 'rubber', P([[140.0, 3.9], [144.8, 3.4], [144.8, -9.6], [140.0, -9.8]]), { w: 0.026, rt: 0.01, rb: 0.009 });
  k.loftProfile(R, 'gun', P([[126, -2.4], [127, -5.8], [139, -6.6], [139.6, -9.8], [128, -9.0], [126, -6.4]]), { w: 0.015, rt: 0.004, rb: 0.006 });
  // Klappvisiere (Notvisierung des Originals) auf der Schiene, mit Optik eingeklappt
  buis(k, R, Z(111.0), Z(80.6), railTop, SY, !k.att.optic, 'gun');
  // 10-Schuss-Magazin mit Sicken
  const mag = k.part('mag', 0, Y(-9.6), Z(93.5));
  const MP = [[Z(86.2) - Z(93.5), 0], [Z(101) - Z(93.5), 0], [Z(101) - Z(93.5), Y(-15.8) - Y(-9.6)], [Z(86.2) - Z(93.5), Y(-15.4) - Y(-9.6)]];
  k.loftProfile(mag, 'gun', MP, { w: 0.02, rt: 0.003, rb: 0.004 });
  if (k.d) for (const sx of [-1, 1]) for (const f of [0.25, 0.5, 0.75]) { const z = MP[0][0] + (MP[1][0] - MP[0][0]) * f; k.loft(mag, 'gun', [{ s: z - 0.003, a0: -0.058, a1: -0.008, w: 0.0008, rt: 0.0007, c: sx * 0.0201 }, { s: z + 0.003, a0: -0.058, a1: -0.008, w: 0.0008, rt: 0.0007, c: sx * 0.0201 }]); }
  k.anchor('grip', 0, Y(-11), Z(112));
  k.anchor('fore', -0.012, Y(-2.9) - 0.004, Z(70));
  k.muzzle(0, 0.075, Z(0.3));
  R.userData.mounts = { top: { y: railTop, z0: Z(79.2), z1: Z(112.8), zr: Z(109.2) } };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.025, Y(0.2), Z(92));
  R.userData.magWell = new THREE.Vector3(0, Y(-9.6), Z(93.5));
}

/** Steyr AUG A3: Feuerdämpfer, Gasblock mit klappbarem Vordergriff (ausgeklappt, Rillenringe), Alu-Gehäuse mit Picatinny-Schiene
 *  und Klappvisieren, kurze Seitenschiene rechts, Kunststoffschaft mit großem Abzugsbügel, Rauchglas-Magazin, Spannhebel links. */
export function buildBullpup(k) {
  const R = k.root, Z = (d) => -0.43 + d / 100, Y = (h) => 0.072 + h / 100, railTop = Y(4.4) + 0.00825, SY = railTop + 0.031;
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  if (!k.att.muzzle) {
    k.lathe(R, 'gun', [[0.0046, Z(0) + 0.006], [0.0046, Z(0)], [0.0098, Z(0)], [0.011, Z(0.4)], [0.011, Z(4.0)], [0.0095, Z(4.6)]], 0, 0.072, 24);
    k.cyl(R, 'dark', 0.0047, 0.002, 0, 0.072, Z(0) + 0.006, 14);
    if (k.d) for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + i * Math.PI * 2 / 3; k.box(R, 'dark', 0.0024, 0.0014, 0.022, Math.cos(a) * 0.0106, 0.072 + Math.sin(a) * 0.0106, Z(1.9), 0, 0, a - Math.PI / 2); }
  }
  k.cyl(R, 'gun', 0.0095, Z(22) - Z(4.4), 0, 0.072, (Z(4.4) + Z(22)) / 2, 20);
  // Gasblock mit Regler, klappbarer Vordergriff (ausgeklappt) mit Rillenringen
  k.loftProfile(R, 'gun', P([[14.6, -2.1], [14.6, 1.3], [19, 1.3], [19, -2.1]]), { w: 0.014, rt: 0.004, rb: 0.006 });
  if (k.d) k.cyl(R, 'gun', 0.0055, 0.006, 0, Y(-0.5), Z(14.3), 12);
  const FG = P([[18.2, -2.2], [20.8, -2.2], [21.0, -14.8], [20.4, -15.2], [18.6, -15.2], [18.2, -14.8]]);
  k.loftProfile(R, 'olive', FG, { axis: 'y', w: 0.0135, rt: 0.012, rb: 0.012, step: 0.004 });
  if (k.d) { for (let i = 0; i < 5; i++) { const y0 = Y(-5 - i * 2); k.loftProfile(R, 'green', FG, { axis: 'y', w: 0.0139, rt: 0.0124, rb: 0.0124, from: y0, to: y0 + 0.0016 }); } k.cyl(R, 'gun', 0.004, 0.03, 0, Y(-2.0), Z(19.5), 12, 0.004, 'x'); }
  // Alu-Gehäuse mit durchgehender Picatinny-Schiene (A3), Klappvisiere, kurze Seitenschiene rechts vorn
  k.loftProfile(R, 'gun', P([[21, 1.0], [21, 4.0], [22, 4.4], [50.6, 4.4], [51, 1.0]]), { w: 0.021, rt: 0.006, rb: 0.002, seg: 3 });
  k.loftProfile(R, 'gun', P([[21.6, 4.2], [22.2, 4.75], [50.2, 4.75], [50.6, 4.2]]), { w: 0.0118, rt: 0.002, rb: 0.001 });
  k.rail(R, Z(50.2) - Z(22.2), 0, railTop - 0.00575, (Z(22.2) + Z(50.2)) / 2, 'gun');
  buis(k, R, Z(48.0), Z(23.8), railTop, SY, !k.att.optic, 'blk');
  { const g = new THREE.Group(); g.position.set(0.021 + 0.0025, Y(2.4), (Z(22.4) + Z(30.4)) / 2); g.rotation.z = -Math.PI / 2; R.add(g); k.rail(g, Z(30.4) - Z(22.4), 0, 0, 0, 'gun'); }
  if (k.d) { for (const sx of [-1, 1]) k.screw(R, sx * 0.021, Y(3.2), Z(36.5), 0.0021, sx, 'steel'); k.box(R, 'dark', 0.0008, 0.005, 0.12, 0.0211, Y(3.6), Z(36.2)); }
  const ch = k.part('charge', -0.0232, Y(2.2), Z(28));
  k.loft(ch, 'gun', [{ s: -0.008, a0: -0.004, a1: 0.004, w: 0.002, rt: 0.0015 }, { s: 0.008, a0: -0.004, a1: 0.004, w: 0.002, rt: 0.0015 }]);
  { const kn = k.lathe(ch, 'gun', [[0.0001, -0.005], [0.0036, -0.0048], [0.0045, -0.002], [0.0045, 0.002], [0.0036, 0.0048], [0.0001, 0.005]], 0, 0, 14); kn.position.set(-0.006, 0, 0); kn.rotation.set(0, Math.PI / 2, 0); }
  if (k.d) k.box(R, 'dark', 0.0012, 0.0032, Z(40) - Z(26), -0.0212, Y(2.2), (Z(26) + Z(40)) / 2);
  // Kunststoffschaft (nach Fotokontur): Körper oben breit, großer Abzugsbügel als schräger Holm bis unter den Griff,
  // Griff mit Lücke zum Magazin, Schaftkappe
  const S = 'olive';
  k.loftProfile(R, S, P([[21.0, 2.0], [21.6, 3.4], [24, 3.6], [41, 2.6], [77, 2.5], [77.6, 2.0], [78.2, -1.0], [78.4, -4.9], [77.6, -13.4], [75.5, -15.3], [71, -15.3], [69.4, -13.8], [68, -11.3], [66, -10.2],
    [63, -9.5], [62, -8.8], [60.3, -8.1], [59.9, -7.9], [52.6, -7.0], [52, -6.7], [51, -5.3], [50, -5.0], [49, -4.8], [47, -4.4], [45, -4.1], [43.6, -4.3], [43.0, -5.5], [39, -6.4], [36.2, -6.2], [35.8, -4.0], [33, -3.9],
    [32, -4.5], [31, -4.7], [29, -4.9], [27, -4.0], [23, -3.7], [21.4, -3.0], [21.0, -1.0]]),
  { w: (z) => 0.0275 + cl((z - Z(22)) / 0.06) * 0.0015, rt: 0.0105, rb: 0.008, step: 0.006 });
  k.loftProfile(R, S, P([[28.6, -4.8], [29, -5.3], [30, -6.4], [31, -7.7], [32, -8.8], [33, -10.2], [34, -11.3], [35, -12.8], [36, -13.9], [37, -14.8], [38, -15.3], [39, -15.6], [42.4, -15.6],
    [42.4, -14.0], [41, -14.1], [40, -14.3], [39, -14.3], [38, -14.1], [37, -13.0], [36, -11.9], [35, -10.7], [34, -9.4], [33, -8.1], [32, -6.7], [31.6, -5.0], [31.2, -4.4]]),
    { w: 0.0125, rt: 0.0055, rb: 0.0055, step: 0.004 });
  const GP = P([[36.3, -4.5], [36.2, -6.5], [38, -7.1], [39, -7.7], [40, -9.7], [41, -11.7], [42.0, -13.9], [42.0, -15.6], [46.2, -15.6], [46.6, -15.2], [46.5, -13.5], [46, -11.1], [45, -8.5], [44, -7.2], [43.5, -4.5]]);
  const gwF = (y) => 0.0148 + cl((y - Y(-7.6)) / 0.028) * 0.007;
  k.loftProfile(R, S, GP, { axis: 'y', w: gwF, rt: 0.0095, rb: 0.008, step: 0.004 });
  if (k.d) for (const sx of [-1, 1]) k.loftProfile(R, 'green', k.band(GP, 0.3, 0.68, { cut0: 0.012, cut1: 0.036 }), { axis: 'y', w: 0.00045, rt: 0.0004, c: sx * 0.0147 });
  k.loftProfile(R, 'rubber2', P([[77.8, 2.2], [78.8, 1.8], [79.0, -4.9], [78.2, -13.6], [77.4, -13.6]]), { w: 0.0292, rt: 0.009, rb: 0.009 });
  if (k.d) {
    k.box(R, 'dark', 0.001, 0.02, 0.05, 0.0291, Y(0.8), Z(63));                                     // Auswurföffnung rechts
    k.loftProfile(R, 'green', P([[61.0, -0.8], [71.0, -0.8], [71.0, -2.2], [61.0, -2.2]]), { w: 0.0294, rt: 0.002, rb: 0.002 });   // Deckel der Gegenseite
    k.cyl(R, 'green', 0.0042, 0.064, 0, Y(-1.4), Z(41.5), 14, 0.0042, 'x');                        // Quersicherung über dem Griff
    k.cyl(R, 'red', 0.0042, 0.0012, 0.0316, Y(-1.4), Z(41.5), 14, 0.0042, 'x');
    k.loft(R, 'gun', [{ s: Z(47.6), a0: Y(-5.6), a1: Y(-4.3), w: 0.006, rt: 0.002, rb: 0.003 }, { s: Z(50.6), a0: Y(-6.0), a1: Y(-4.8), w: 0.006, rt: 0.002, rb: 0.003 }]);   // Magazinhalter hinter dem Griff
    for (const z of [Z(23), Z(74)]) k.ring(R, 'steel', 0.0065, 0.0014, -0.03, Y(z < Z(50) ? -2.0 : -8.0), z, 'x');   // Riemenösen
  }
  const t = k.part('trigger', 0, Y(-4.0), Z(35.9));
  k.rprof(t, 'gun', [[-0.003, 0.001], [0.003, 0.001], [0.0035, -0.01], [0.001, -0.02], [-0.003, -0.021], [-0.002, -0.01]], 0.006, 0, 0.0008);
  const bolt = k.part('bolt', 0.0298, Y(0.8), Z(60.8) + 0.006);
  k.loft(bolt, 'steel', [{ s: -0.006, a0: -0.0062, a1: 0.0062, w: 0.0005, rt: 0.002 }, { s: 0.006, a0: -0.0062, a1: 0.0062, w: 0.0005, rt: 0.002 }]);
  // Rauchglas-Magazin (undurchsichtig, nach vorn geneigt) mit Waffelmuster
  const mag = k.part('mag', 0, Y(-8.4), Z(55.2));
  const M = (pts) => pts.map(([d, h]) => [Z(d) - Z(55.2), Y(h) - Y(-8.4)]);
  const MP = M([[52.7, -7.3], [60.1, -8.4], [59, -14.4], [58, -18.2], [57.5, -20.1], [57, -20.1], [55, -19.6], [53, -18.9], [51, -18.3], [50, -18.0], [49.9, -17.4], [51, -14.6], [52, -10.6]]);
  k.loftProfile(mag, 'smoke', MP, { axis: 'y', w: 0.0128, rt: 0.004, rb: 0.0042, step: 0.004 });
  if (k.d) {
    for (const sx of [-1, 1]) for (const [f0, f1] of [[0.2, 0.25], [0.475, 0.525], [0.75, 0.8]]) k.loftProfile(mag, 'smoke', k.band(MP, f0, f1, { cut0: 0.014, cut1: 0.014 }), { axis: 'y', w: 0.0007, rt: 0.0006, c: sx * 0.0129 });
    for (let i = 0; i < 6; i++) {   // Querrippen: Spannweite des Magazins in dieser Höhe
      const y = Y(-10.4 - i * 1.5) - Y(-8.4); let z0 = Infinity, z1 = -Infinity;
      for (let j = 0; j < MP.length; j++) { const A = MP[j], B = MP[(j + 1) % MP.length]; if ((A[1] - y) * (B[1] - y) > 0 || A[1] === B[1]) continue; const z = A[0] + (B[0] - A[0]) * (y - A[1]) / (B[1] - A[1]); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      if (z1 - z0 > 0.02) for (const sx of [-1, 1]) k.loft(mag, 'smoke', [{ s: z0 + 0.0075, a0: y - 0.0011, a1: y + 0.0011, w: 0.0007, rt: 0.0006, c: sx * 0.0129 }, { s: z1 - 0.0075, a0: y - 0.0011, a1: y + 0.0011, w: 0.0007, rt: 0.0006, c: sx * 0.0129 }]);
    }
  }
  k.anchor('grip', 0, Y(-10.5), Z(43.2));
  k.anchor('fore', 0, Y(-8.6), Z(19.6));
  k.muzzle(0, 0.072, -0.43);
  R.userData.mounts = {
    top: { y: railTop, z0: Z(22.2), z1: Z(50.2), zr: Z(46.6) },
    muzzle: { y: 0.072, z: Z(4.6), r: 0.0095, cal: '556' },
    side: { x: 0.021 + 0.0025 + 0.00575, y: Y(2.4), z0: Z(22.4), z1: Z(30.4) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.031, Y(0.8), Z(63));
  R.userData.magWell = new THREE.Vector3(0, Y(-8.4), Z(55.2));
}
