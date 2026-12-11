import * as THREE from 'three';
import { basic } from './kit.js';
import { buis } from './attach.js';

// Weitere Waffen, frei entworfen nach gängigen Bauarten (keine Markennachbauten):
//   Schwere Pistole .50   – gasdruckgeladene Großkaliberpistole: fester Laufblock mit eingefräster Schiene, kurzer Schlitten mit
//                           Drehkopfverschluss, beidseitige Schlittensicherung, freiliegender Hahn, Edelstahl, Gummigriffschalen.
//   Reihenfeuerpistole 9  – kompakte Pistole mit Dauerfeuer: Schlitten mit integriertem Kompensator, Feuerwahlhebel, Polymerrahmen (sand),
//                           Zubehörschiene, Magazintrichter, verlängertes 33-Schuss-Magazin.
//   Modulgewehr 7,62      – Gasdrucklader mit kurzem Kolbenhub: durchgehendes Aluminium-Obergehäuse mit Schienen rundum, vorn liegender
//                           mitlaufender Spannhebel links, Polymer-Untergehäuse, klappbarer Teleskopschaft mit Wangenauflage, Klappvisier.

const cl = (v) => Math.min(1, Math.max(0, v));
function railAt(k, p, len, x, y, z, rz, key) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.z = rz; p.add(g); k.rail(g, len, 0, 0, 0, key); return g; }

/** Schwere Pistole .50: Laufachse y = 0.058 (Mündung z = -0.232), Griff wie bei der Pistole an derselben Stelle der Hand. 267 mm lang. */
export function buildHeavyPistol(k) {
  const R = k.root, Z = (d) => -0.232 + d / 100, Y = (h) => 0.058 + h / 100, SY = Y(2.62);
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  const bw = 0.0112, sw = 0.0128;
  // Laufblock (fest): flache Seiten, oben Querrillen der eingefrästen Schiene, Mündungskrone mit 12,7-mm-Bohrung, Entlastungsnut seitlich
  k.loftProfile(R, 'stain', P([[0, -1.0], [0, 1.2], [0.3, 1.5], [15.4, 1.5], [15.4, -1.0]]), { w: bw, rt: 0.0024, rb: 0.0006, seg: 3 });
  k.lathe(R, 'stain', [[0.0064, Z(0) + 0.003], [0.0064, Z(0) - 0.0003], [0.0086, Z(0) - 0.0003], [0.0094, Z(0) + 0.0012]], 0, Y(0), 24);
  k.cyl(R, 'dark', 0.0064, 0.003, 0, Y(0), Z(0) + 0.0018, 18);
  const railTop = Y(1.5) + 0.0028;
  if (k.d) {
    for (let i = 0; i < 12; i++) k.box(R, 'stain', 0.0186, 0.0028, 0.0052, 0, Y(1.5) + 0.0014, Z(2.6 + i * 1.0));
    for (const sx of [-1, 1]) {
      k.oval(R, 'dark', Z(3.0), Z(12.8), Y(0.25), 0.0052, sx * (bw + 0.0001), 0.0008);                 // Nut
      k.box(R, 'dark', 0.0004, 0.0005, Z(15.3) - Z(1.3), sx * bw, Y(-0.98), (Z(1.3) + Z(15.3)) / 2);   // Fuge Laufblock/Rahmen
    }
    k.pin(R, 0.0016, 0, Y(-0.4), Z(14.2), 'steel', 0.0226);   // Laufriegel
  }
  // Korn: Rampe auf dem Laufblock mit rotem Leuchtpunkt
  k.rprof(R, 'blk', [[Z(0.45), Y(1.5)], [Z(0.95), SY], [Z(1.9), SY], [Z(1.9), Y(1.5)]], 0.0034, 0, 0.0003);
  if (k.d) { const dot = k.mesh(R, new THREE.CircleGeometry(0.0009, 16), basic(0xff4a2a, 1.6)); dot.position.set(0, SY - 0.0018, Z(1.9) + 0.0001); }
  // Rahmen vorn unter dem Lauf (Staubschutz) mit Zubehörnuten, Rahmen hinten mit Biberschwanz
  k.loftProfile(R, 'stain', P([[1.2, -1.0], [1.2, -1.7], [1.6, -2.4], [2.3, -2.8], [13.4, -2.8], [13.4, -1.0]]), { w: 0.0108, rt: 0.0008, rb: 0.0035 });
  k.loftProfile(R, 'stain', P([[13.4, -1.0], [26.5, -1.0], [27.4, -1.08], [28.3, -1.5], [28.95, -2.2], [28.75, -2.9], [13.4, -2.9]]), { w: 0.0112, rt: 0.0012, rb: 0.002 });
  if (k.d) {
    for (let i = 0; i < 4; i++) k.box(R, 'dark', 0.0168, 0.0009, 0.0034, 0, Y(-2.8) + 0.0003, Z(3.4 + i * 1.7));
    for (const d of [13.9, 26.0]) k.pin(R, 0.0012, 0, Y(-1.9), Z(d), 'steel', 0.0228);
    k.rprof(R, 'blk', P([[15.8, -1.1], [18.2, -1.25], [18.7, -1.6], [18.2, -2.05], [15.8, -1.7]]), 0.0012, -0.0119, 0.0004);      // Fanghebel links
    k.cyl(R, 'blk', 0.0028, 0.0012, -0.0119, Y(-1.4), Z(16.1), 12, 0.0028, 'x');
    k.rprof(R, 'blk', P([[11.4, -1.25], [12.8, -1.2], [13.0, -1.6], [11.4, -1.75]]), 0.0012, -0.0114, 0.0004);                       // Laufhalter
  }
  // Schlitten: vorn, über und unter dem Auswurffenster, linke Wand, hinten mit Rückenschräge
  const sl = k.part('slide', 0, 0, 0);
  k.loftProfile(sl, 'stain', P([[15.4, -1.0], [15.4, 1.55], [15.7, 1.85], [16.6, 1.85], [16.6, -1.0]]), { w: sw, rt: 0.003, rb: 0.0008, seg: 3 });
  k.loftProfile(sl, 'stain', P([[16.6, -1.0], [16.6, 0.15], [20.0, 0.15], [20.0, -1.0]]), { w: sw, rt: 0.0008, rb: 0.0008, seg: 3 });
  k.loftProfile(sl, 'stain', P([[16.6, 1.4], [16.6, 1.85], [20.0, 1.85], [20.0, 1.4]]), { w: sw, rt: 0.003, rb: 0.0005, seg: 3 });
  k.loft(sl, 'stain', [{ s: Z(16.6), a0: Y(0.1), a1: Y(1.45), w: 0.0035, rt: 0.0005, rb: 0.0005, c: -sw + 0.0035 }, { s: Z(20.0), a0: Y(0.1), a1: Y(1.45), w: 0.0035, rt: 0.0005, rb: 0.0005, c: -sw + 0.0035 }], { seg: 2 });
  k.loftProfile(sl, 'stain', P([[20.0, -1.0], [20.0, 1.85], [25.4, 1.85], [26.3, 1.3], [26.5, 0.4], [26.5, -1.0]]), { w: sw, rt: 0.003, rb: 0.0008, seg: 3 });
  // Drehkopfverschluss im Fenster (Warzen, Auszieher), Laufverlängerung (sichtbar, wenn der Schlitten zurückgeht)
  k.loft(sl, 'steel', [{ s: Z(16.7), a0: Y(0.15), a1: Y(1.4), w: 0.0078, rt: 0.0035, rb: 0.0035, c: 0.001 }, { s: Z(19.9), a0: Y(0.15), a1: Y(1.4), w: 0.0078, rt: 0.0035, rb: 0.0035, c: 0.001 }], { seg: 2 });
  k.loft(R, 'steel', [{ s: Z(15.3), a0: Y(-0.95), a1: Y(1.2), w: 0.0086, rt: 0.003, rb: 0.001 }, { s: Z(19.4), a0: Y(-0.95), a1: Y(1.2), w: 0.0086, rt: 0.003, rb: 0.001 }], { seg: 2 });
  if (k.d) {
    k.box(sl, 'dark', 0.0012, 0.0024, 0.009, 0.0088, Y(0.95), Z(18.0));
    for (const zz of [17.4, 18.6]) k.box(sl, 'steel', 0.003, 0.0018, 0.0035, 0.0082, Y(0.35), Z(zz));
    for (const sx of [-1, 1]) for (let i = 0; i < 9; i++) k.box(sl, 'dark', 0.0008, 0.0215, 0.0014, sx * sw, Y(0.42), Z(21.7 + i * 0.47));
    k.box(sl, 'dark', 0.0004, 0.0004, Z(26.4) - Z(15.5), sw, Y(-0.98), (Z(15.5) + Z(26.4)) / 2);
    k.box(sl, 'dark', 0.0004, 0.0004, Z(26.4) - Z(15.5), -sw, Y(-0.98), (Z(15.5) + Z(26.4)) / 2);
    // beidseitige Sicherung auf dem Schlitten: Walze mit Daumenflügel
    for (const sx of [-1, 1]) {
      k.cyl(sl, 'blk', 0.0042, 0.0024, sx * (sw + 0.0011), Y(0.75), Z(24.6), 18, 0.0042, 'x');
      k.rprof(sl, 'blk', [[Z(24.3), Y(0.75) + 0.003], [Z(26.15), Y(0.75) + 0.0036], [Z(26.75), Y(0.75) + 0.0022], [Z(26.7), Y(0.75) - 0.0008], [Z(25.0), Y(0.75) - 0.0034], [Z(24.3), Y(0.75) - 0.0032]], 0.0016, sx * (sw + 0.0018), 0.0005);
      if (k.d) for (let i = 0; i < 4; i++) k.box(sl, 'dark', 0.0004, 0.0052, 0.0004, sx * (sw + 0.0027), Y(0.75) + 0.0002, Z(25.5 + i * 0.3));
      k.box(sl, 'red', 0.0003, 0.0016, 0.0016, sx * (sw + 0.0001), Y(0.2), Z(24.6));
    }
  }
  // Kimme mit zwei weißen Punkten
  k.notch(sl, 'blk', 0.0158, Y(1.82), SY, 0.0021, 0.0029, 0.0088, Z(25.0));
  if (k.d) for (const sx of [-1, 1]) { const dt = k.mesh(sl, new THREE.CircleGeometry(0.00085, 14), basic(0xf4f4ea, 1.15)); dt.position.set(sx * 0.0046, SY - 0.0021, Z(25.0) + 0.0045); }
  // Hahn (gespannt, liegt beim Rücklauf im Schlitten) mit Ringsporn
  k.rprof(R, 'blk', P([[26.55, -0.95], [26.55, 0.0], [27.1, 0.72], [27.6, 0.98], [27.98, 0.8], [27.85, 0.3], [27.4, -0.3], [27.3, -0.95]]), 0.0058, 0, 0.0012,
    { holes: [P([[27.35, 0.42], [27.55, 0.68], [27.75, 0.58], [27.58, 0.3]])] });
  if (k.d) k.pin(R, 0.0014, 0, Y(-0.6), Z(26.95), 'steel', 0.0232);
  // Abzugsbügel mit eckigem Vorderteil (Fingerauflage)
  k.rprof(R, 'stain', P([[13.0, -2.8], [13.0, -4.9], [13.25, -5.9], [14.0, -6.35], [19.9, -6.35], [19.7, -5.6], [19.2, -4.6], [18.8, -3.6], [18.8, -2.8]]), 0.0102, 0, 0.0015,
    { holes: [P([[13.7, -2.95], [13.7, -4.8], [14.0, -5.45], [14.5, -5.7], [19.15, -5.7], [18.9, -5.0], [18.45, -4.2], [18.3, -2.95]])] });
  if (k.d) for (let i = 0; i < 5; i++) k.box(R, 'dark', 0.0098, 0.0007, 0.0007, 0, Y(-4.3 - i * 0.32), Z(13.0) - 0.0002);
  const t = k.part('trigger', 0, Y(-2.85), Z(16.6));
  k.rprof(t, 'stain', [[-0.0028, 0.0005], [0.0028, 0.0005], [0.0032, -0.007], [0.0016, -0.0158], [-0.0022, -0.0168], [-0.0016, -0.008]], 0.0062, 0, 0.0008);
  // Griff: Stahlrahmen mit Gummischalen (Fischhaut gekörnt), Schalenschrauben, Magazinhalter links hinter dem Bügel
  const GP = P([[18.8, -2.8], [27.8, -2.8], [27.6, -3.6], [27.5, -4.6], [27.9, -6.0], [28.4, -7.6], [28.8, -9.2], [29.0, -10.6], [28.9, -11.4], [28.6, -11.85],
    [21.6, -11.85], [21.3, -11.0], [20.9, -9.4], [20.4, -7.6], [20.1, -6.4], [19.6, -5.6], [19.2, -4.6], [18.8, -3.6]]);
  const gw = (y) => 0.0128 + cl((Y(-4) - y) / (Y(-4) - Y(-9))) * 0.002;
  k.loftProfile(R, 'stain', GP, { axis: 'y', w: gw, rt: 0.0075, rb: 0.0055, step: 0.003 });
  for (const sx of [-1, 1]) {
    const band = k.band(GP, 0.1, 0.9, { cut0: 0.007, cut1: 0.012 });
    k.loftProfile(R, 'rubber', band, { axis: 'y', w: 0.0012, rt: 0.0011, rb: 0.0011, c: (y) => sx * (gw(y) + 0.0002) });
    if (k.d) {
      for (const [d, h] of [[24.1, -4.4], [25.6, -10.3]]) k.screw(R, sx * (gw(Y(h)) + 0.0013), Y(h), Z(d), 0.0021, sx, 'steel');
      for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) { const h = -4.9 - i * 0.68, d = 21.9 + j * 0.8 - (h + 4.9) * 0.27; if (d > 27.6 - (h + 4.9) * 0.18) continue; k.box(R, 'rubber2', 0.0005, 0.0022, 0.0022, sx * (gw(Y(h)) + 0.0014), Y(h), Z(d), 0.785); }
    }
  }
  if (k.d) k.cyl(R, 'blk', 0.0031, 0.0016, -(gw(Y(-3.7)) + 0.0006), Y(-3.7), Z(19.7), 14, 0.0031, 'x');
  // Magazin (7 Schuss, Stahl) mit Bodenplatte
  const mag = k.part('mag', 0, Y(-11.85), Z(25.2));
  const M = (pts) => pts.map(([d, h]) => [Z(d) - Z(25.2), Y(h) - Y(-11.85)]);
  k.loftProfile(mag, 'blk', M([[21.3, -11.5], [28.5, -11.5], [28.7, -12.3], [21.2, -12.3]]), { w: 0.0158, rt: 0.0018, rb: 0.003 });
  k.loftProfile(mag, 'stain2', M([[22.1, -11.5], [26.4, -11.5], [23.8, -2.6], [19.3, -2.6]]), { axis: 'y', w: 0.0098, rt: 0.002, rb: 0.003, step: 0.006 });
  k.anchor('grip', 0, Y(-8.7), Z(25.4));
  k.anchor('fore', -0.012, Y(-9.9), Z(23.9));
  k.muzzle(0, Y(0), Z(0));
  if (k.att.muzzle) { k.cyl(R, 'stain', 0.0092, 0.014, 0, Y(0), Z(0) - 0.0068, 20); if (k.d) for (let i = 0; i < 6; i++) k.ring(R, 'dark', 0.0091, 0.0004, 0, Y(0), Z(0) - 0.002 - i * 0.0018); }
  R.userData.mounts = {
    top: { y: railTop, z0: Z(8.0), z1: Z(14.4) },
    muzzle: { y: Y(0), z: Z(0) - 0.014, r: 0.0092, cal: '9' },
    side: { under: true, x: 0, y: Y(-2.8), z0: Z(2.2), z1: Z(9.4) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(sw, Y(0.8), Z(18.2));
  R.userData.magWell = new THREE.Vector3(0, Y(-11.85), Z(25.2));
}

/** Reihenfeuerpistole 9 mm: Maße und Laufachse wie die Pistole (Mündung des Laufs z = -0.16), davor der Kompensator. */
export function buildAutoPistol(k) {
  const R = k.root, Z = (d) => -0.16 + d / 100, Y = (h) => 0.054 + (h - 4.85) / 100, SY = Y(6.55);
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  const sl = k.part('slide', 0, 0, 0);
  const sw = 0.0127, srt = 0.0032;
  // Schlitten mit Kompensator vorn (drei Gasschlitze oben), Fenster, Front- und Heckrillen (schräg)
  k.loftProfile(sl, 'nitride', P([[-1.7, 3.45], [-1.7, 5.7], [-1.4, 6.12], [-0.9, 6.2], [5.6, 6.2], [5.6, 3.45]]), { w: sw, rt: srt, rb: 0.0008, seg: 3 });
  k.loftProfile(sl, 'nitride', P([[5.6, 3.45], [5.6, 5.0], [9.6, 5.0], [9.6, 3.45]]), { w: sw, rt: 0.0008, rb: 0.0008, seg: 3 });
  k.loft(sl, 'nitride', [{ s: Z(5.6), a0: Y(4.98), a1: Y(6.2), w: 0.0044, rt: 0.0028, rb: 0.0004, c: -sw + 0.0044 }, { s: Z(9.6), a0: Y(4.98), a1: Y(6.2), w: 0.0044, rt: 0.0028, rb: 0.0004, c: -sw + 0.0044 }], { seg: 3 });
  k.loftProfile(sl, 'nitride', P([[9.6, 3.45], [9.6, 6.2], [18.3, 6.2], [18.6, 5.9], [18.6, 3.45]]), { w: sw, rt: srt, rb: 0.0008, seg: 3 });
  k.loft(sl, 'steel', [{ s: Z(5.7), a0: Y(4.9), a1: Y(5.95), w: 0.0074, rt: 0.0012, rb: 0.0008, c: 0.0031 }, { s: Z(9.5), a0: Y(4.9), a1: Y(5.95), w: 0.0074, rt: 0.0012, rb: 0.0008, c: 0.0031 }], { seg: 2 });
  k.lathe(sl, 'nitride', [[0.0046, Z(-1.7) + 0.003], [0.0046, Z(-1.7) - 0.0003], [0.0068, Z(-1.7) - 0.0003], [0.0072, Z(-1.7) + 0.0015]], 0, Y(4.85), 22);
  k.cyl(sl, 'dark', 0.0047, 0.002, 0, Y(4.85), Z(-1.7) + 0.0035, 16);
  k.cyl(sl, 'dark', 0.0042, 0.0012, 0, Y(3.95), Z(-1.7) - 0.0002, 14);
  if (k.d) {
    for (let i = 0; i < 3; i++) { const z = Z(-1.25 + i * 0.55); k.box(sl, 'dark', 0.0072, 0.0006, 0.0028, 0, Y(6.2) + 0.0001, z); k.box(sl, 'steel', 0.0056, 0.0004, 0.0018, 0, Y(6.2) - 0.0002, z); }
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 6; i++) k.box(sl, 'dark', 0.0008, 0.015, 0.0012, sx * sw, Y(4.75), Z(0.9 + i * 0.42), 0.28, 0, 0);
      for (let i = 0; i < 8; i++) k.box(sl, 'dark', 0.0008, 0.0165, 0.0012, sx * sw, Y(4.7), Z(14.6 + i * 0.44), -0.28, 0, 0);
      k.box(sl, 'dark', 0.0004, 0.0004, Z(18.4) - Z(-1.5), sx * sw, Y(4.0), (Z(-1.5) + Z(18.4)) / 2);   // Längsfase
    }
    k.box(sl, 'dark', 0.0006, 0.004, 0.012, sw, Y(5.3), Z(11.2));
    k.box(sl, 'blk', 0.0108, 0.0125, 0.0008, 0, Y(4.6), Z(18.6) + 0.0002);
    // Feuerwahlhebel hinten links am Schlitten
    k.rprof(sl, 'blk', P([[16.6, 5.05], [17.9, 5.05], [18.3, 4.6], [18.3, 3.95], [17.6, 3.75], [16.9, 4.25]]), 0.0014, -sw - 0.0006, 0.0004);
    k.cyl(sl, 'steel', 0.0016, 0.0016, -sw - 0.0012, Y(4.75), Z(17.6), 10, 0.0016, 'x');
    k.box(sl, 'white', 0.0002, 0.0011, 0.0011, -sw - 0.0001, Y(5.7), Z(17.0)); k.box(sl, 'red', 0.0002, 0.0011, 0.0011, -sw - 0.0001, Y(5.7), Z(18.0));
  }
  // Visierung: Korn mit grünem Leuchtröhrchen, Kimme mit weißer Umrandung
  k.rprof(sl, 'blk', [[Z(0.15), Y(6.15)], [Z(0.35), SY], [Z(1.05), SY], [Z(1.05), Y(6.15)]], 0.0033, 0, 0.0003);
  k.notch(sl, 'blk', 0.0136, Y(6.12), SY, 0.0022, 0.0029, 0.0105, Z(17.25));
  if (k.d) {
    const dot = k.mesh(sl, new THREE.CircleGeometry(0.00105, 16), basic(0x7dff72, 1.6)); dot.position.set(0, SY - 0.0017, Z(1.05) + 0.0001);
    k.uband(sl, 'white', SY, 0.0022, 0.0029, 0.0007, 0.0004, Z(17.25) + 0.0053);
  }
  // Polymerrahmen (sand): Staubschutz mit Zubehörschiene, Oberteil mit Biberschwanz, genarbter Griff mit Daumenauflage, Magazintrichter
  k.loftProfile(R, 'tan', P([[0.6, 3.45], [13.0, 3.45], [13.0, 2.2], [6.6, 2.25], [1.2, 2.2], [0.6, 2.5]]), { w: 0.0113, rt: 0.0008, rb: 0.0022 });
  k.box(R, 'tan', 0.0172, 0.0014, Z(6.4) - Z(0.9), 0, Y(2.2) - 0.0005, (Z(0.9) + Z(6.4)) / 2);
  if (k.d) for (let i = 0; i < 5; i++) k.box(R, 'tan', 0.0205, 0.0016, 0.0052, 0, Y(2.2) - 0.0016, Z(1.4 + i * 1.12));
  k.loftProfile(R, 'tan', P([[6.9, 3.45], [19.3, 3.4], [19.5, 2.6], [18.9, 1.9], [11.6, 2.05], [7.0, 2.05], [6.9, 2.2]]), { w: 0.0118, rt: 0.0008, rb: 0.002 });
  const GP = P([[11.6, 2.12], [18.9, 2.12], [18.9, 2.0], [18.0, 1.0], [17.7, 0.4], [18.4, -1.4], [19.1, -2.6], [19.8, -3.8], [20.1, -4.6], [20.1, -5.6], [19.8, -6.4], [19.6, -7.0], [19.6, -7.3],
    [14.5, -7.3], [14.4, -6.5], [14.4, -5.5], [14.0, -4.3], [13.5, -3.0], [13.0, -2.3], [12.5, -0.9], [12.0, -0.4], [11.6, 0.5]]);
  const gw = (y) => 0.0118 + cl((Y(1.6) - y) / (Y(1.6) - Y(0))) * 0.00295;
  k.loftProfile(R, 'tan', GP, { axis: 'y', w: gw, rt: 0.0085, rb: 0.0055, step: 0.003 });
  if (k.d) for (const sx of [-1, 1]) {
    k.loftProfile(R, 'fde2', k.band(GP, 0.14, 0.84, { cut0: 0.008, cut1: 0.03 }), { axis: 'y', w: 0.0004, rt: 0.0003, c: (y) => sx * (gw(y) - 0.00015) });
    k.loft(R, 'tan', [{ s: Z(13.2), a0: Y(1.3), a1: Y(2.0), w: 0.0012, rt: 0.0005, c: sx * 0.0124 }, { s: Z(15.4), a0: Y(1.5), a1: Y(2.05), w: 0.0012, rt: 0.0005, c: sx * 0.0124 }]);   // Daumenauflage
  }
  // Magazintrichter (verbreitert) am Griffende
  k.loftProfile(R, 'tan', P([[14.1, -6.6], [19.9, -6.6], [20.2, -7.3], [20.2, -7.9], [14.0, -7.9], [13.9, -7.3]]), { w: 0.0163, rt: 0.0022, rb: 0.0018 });
  if (k.d) k.box(R, 'dark', 0.003, 0.004, 0.003, 0, Y(-7.6), Z(13.95));
  k.rprof(R, 'tan', P([[7.0, 2.2], [7.2, -0.3], [7.6, -0.65], [10.5, -0.65], [11.4, -0.5], [12.0, -0.4], [12.4, -0.9], [11.9, 2.1]]), 0.0115, 0, 0.0015,
    { holes: [P([[7.7, 2.05], [10.8, 2.05], [11.5, 1.6], [11.6, 0.8], [11.2, 0.35], [10.2, 0.25], [8.0, 0.25], [7.7, 0.6]])] });
  if (k.d) {
    k.loft(R, 'nitride', [{ s: Z(10.0), a0: Y(2.75), a1: Y(3.4), w: 0.0007, rt: 0.0005, c: -0.0122 }, { s: Z(12.6), a0: Y(2.85), a1: Y(3.4), w: 0.0007, rt: 0.0005, c: -0.0122 }]);
    for (const sx of [-1, 1]) k.loft(R, 'nitride', [{ s: Z(8.05), a0: Y(2.6), a1: Y(3.2), w: 0.0006, rt: 0.0004, c: sx * 0.0121 }, { s: Z(8.75), a0: Y(2.6), a1: Y(3.2), w: 0.0006, rt: 0.0004, c: sx * 0.0121 }]);
    k.loft(R, 'blk', [{ s: Z(12.0), a0: Y(0.85), a1: Y(1.6), w: 0.0012, rt: 0.0005, c: -0.0128 }, { s: Z(12.6), a0: Y(0.85), a1: Y(1.6), w: 0.0012, rt: 0.0005, c: -0.0128 }]);
    for (const d of [9.6, 16.4]) k.pin(R, 0.0011, 0, Y(2.65), Z(d), 'steel', 0.0238);
  }
  const t = k.part('trigger', 0, Y(2.05), Z(9.9));
  k.rprof(t, 'blk', [[-0.003, 0.0005], [0.003, 0.0005], [0.0035, -0.008], [0.0015, -0.0155], [-0.0025, -0.017], [-0.0018, -0.008]], 0.0062, 0, 0.0008);
  if (k.d) k.rprof(t, 'blk', [[-0.0026, -0.004], [-0.0012, -0.004], [-0.0034, -0.0145], [-0.0042, -0.0135]], 0.0016, 0, 0.0004);
  // Verlängertes Magazin (33 Schuss) mit Sichtlöchern und Bodenplatte
  const mag = k.part('mag', 0, Y(-7.3), Z(17));
  const M = (pts) => pts.map(([d, h]) => [Z(d) - Z(17), Y(h) - Y(-7.3)]);
  const MB = M([[14.85, -7.6], [19.95, -7.6], [20.25, -10], [20.45, -14.8], [20.5, -15.6], [16.3, -15.6], [16.0, -14.8], [15.3, -10]]);
  k.loftProfile(mag, 'blk', MB, { axis: 'y', w: 0.0122, rt: 0.0025, rb: 0.004, step: 0.005 });
  k.loftProfile(mag, 'blk', M([[15.9, -15.3], [20.8, -15.3], [21.0, -16.3], [15.7, -16.3]]), { w: 0.0138, rt: 0.002, rb: 0.003 });
  k.loftProfile(mag, 'nitride', M([[15.2, -6.9], [18.4, -6.9], [16.2, 2.6], [13.2, 2.6]]), { axis: 'y', w: 0.0107, rt: 0.002, rb: 0.004, step: 0.006 });
  if (k.d) for (let i = 0; i < 5; i++) { const h = -8.6 - i * 1.3; k.cyl(mag, 'dark', 0.0011, 0.0006, 0.0122, Y(h) - Y(-7.3), Z(20.0 + (h + 8.6) * -0.05) - Z(17), 10, 0.0011, 'x'); }
  k.anchor('grip', 0, -0.026, 0.006);
  k.anchor('fore', -0.012, -0.036, 0.0);
  k.muzzle(0, 0.054, Z(-1.7));
  R.userData.mounts = {
    top: { p: sl, kind: 'slide', y: Y(6.2), z0: Z(14.4) - 0.03, z1: Z(14.4) + 0.02 },
    side: { under: true, x: 0, y: Y(2.2) - 0.0026, z0: Z(1.2), z1: Z(7.8) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.0128, Y(5.6), Z(7.6));
  R.userData.magWell = new THREE.Vector3(0, Y(-7.3), Z(17));
}

/** Modulgewehr 7,62: Laufachse y = 0.075, Mündung z = -0.64 (Lage wie beim Kampfgewehr, gleiche Griffstelle). */
export function buildModular(k) {
  const R = k.root, Z = (d) => -0.64 + d / 100, Y = (h) => 0.075 + h / 100;
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  const uw = 0.021, railTop = Y(2.8) + 0.00825, SY = railTop + 0.034;
  // Mündungsfeuerdämpfer (geschlossene Zinken, Schlüsselflächen), Lauf
  if (!k.att.muzzle) {
    k.lathe(R, 'blk', [[0.0048, Z(0) + 0.006], [0.0048, Z(0)], [0.0104, Z(0)], [0.011, Z(0.4)], [0.011, Z(4.2)], [0.0096, Z(4.7)], [0.0096, Z(5.6)]], 0, Y(0), 22);
    k.cyl(R, 'dark', 0.0049, 0.002, 0, Y(0), Z(0) + 0.006, 14);
    if (k.d) {
      for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + i * Math.PI * 2 / 3; k.box(R, 'dark', 0.0024, 0.0018, 0.026, Math.cos(a) * 0.0104, Y(0) + Math.sin(a) * 0.0104, Z(2.3), 0, 0, a - Math.PI / 2); }
      for (const sx of [-1, 1]) k.box(R, 'blk', 0.0006, 0.009, 0.006, sx * 0.0094, Y(0), Z(5.0));
    }
  }
  k.lathe(R, 'gun', [[0.0088, Z(5.4)], [0.0088, Z(11.0)], [0.0098, Z(11.5)], [0.0098, Z(16.5)]], 0, Y(0), 18);
  // Gasblock mit zweistufigem Regler vorn, Kolbenrohr ins Gehäuse
  k.loftProfile(R, 'blk', P([[12.4, -1.25], [12.4, 1.4], [12.8, 2.4], [15.6, 2.4], [15.6, -1.25]]), { w: 0.0122, rt: 0.006, rb: 0.0095 });
  k.cyl(R, 'gun', 0.0058, 0.006, 0, Y(1.65), Z(12.4) - 0.0025, 18, 0.0058);
  if (k.d) {
    k.box(R, 'dark', 0.0105, 0.0016, 0.0012, 0, Y(1.65), Z(12.4) - 0.0055);
    k.cyl(R, 'steel', 0.0018, 0.0018, 0.0122, Y(-0.4), Z(14.0), 10, 0.0018, 'x'); k.cyl(R, 'steel', 0.0018, 0.0018, -0.0122, Y(-0.4), Z(14.0), 10, 0.0018, 'x');
    k.ring(R, 'steel', 0.006, 0.0013, 0, Y(-1.25) - 0.005, Z(14.0), 'x');
  }
  // Obergehäuse (Aluminium, sandfarben eloxiert): durchgehend, Schienen oben, unten und seitlich vorn
  k.loftProfile(R, 'fde', P([[15.6, -2.4], [15.6, 2.4], [16.0, 2.8], [73.6, 2.8], [74.2, 2.4], [74.2, -2.4]]), { w: uw, rt: 0.0035, rb: 0.004 });
  k.rail(R, Z(73.4) - Z(16.2), 0, Y(2.8) + 0.0025, (Z(16.2) + Z(73.4)) / 2, 'fde');
  railAt(k, R, Z(31.2) - Z(16.4), 0, Y(-2.4) - 0.0025, (Z(16.4) + Z(31.2)) / 2, Math.PI, 'fde');
  for (const sx of [-1, 1]) railAt(k, R, Z(29.6) - Z(17.2), sx * (uw + 0.0025), Y(0.0), (Z(17.2) + Z(29.6)) / 2, -sx * Math.PI / 2, 'fde');
  if (k.d) {
    for (const sx of [-1, 1]) {
      for (const [a, b] of [[17.6, 21.0], [21.8, 25.2], [26.0, 29.4]]) k.oval(R, 'dark', Z(a), Z(b), Y(-1.6), 0.0042, sx * (uw + 0.0001), 0.0008);   // Schlitze unter den Seitenschienen
      for (const d of [32.4, 34.2]) k.screw(R, sx * uw, Y(-1.2), Z(d), 0.0024, sx, 'steel');                                                  // Laufklemmung
      k.box(R, 'dark', 0.0005, 0.0005, Z(74.0) - Z(31.5), sx * uw, Y(-0.9), (Z(31.5) + Z(74.0)) / 2);                                       // Längsnut
    }
    k.cyl(R, 'dark', 0.0035, 0.0012, -uw - 0.0002, Y(-1.0), Z(71.6), 12, 0.0035, 'x');   // QD-Aufnahme
    k.cyl(R, 'dark', 0.0035, 0.0012, -uw - 0.0002, Y(-1.0), Z(17.0), 12, 0.0035, 'x');
  }
  // Spannhebel links vorn (läuft mit dem Verschluss), Schlitz
  if (k.d) k.box(R, 'dark', 0.0012, 0.0036, Z(50.5) - Z(30.6), -uw + 0.0004, Y(1.0), (Z(30.6) + Z(50.5)) / 2);
  const ch = k.part('charge', -uw - 0.0006, Y(1.0), Z(31.6));
  k.box(ch, 'blk', 0.0034, 0.0056, 0.016, 0.0006, 0, 0);
  k.cyl(ch, 'blk', 0.0028, 0.012, -0.0072, 0.0008, -0.002, 12, 0.0026, 'x');
  { const kn = k.lathe(ch, 'blk', [[0.0001, -0.0055], [0.0036, -0.0052], [0.0052, -0.003], [0.0052, 0.003], [0.0036, 0.0052], [0.0001, 0.0055]], 0, 0, 14); kn.position.set(-0.0138, 0.0012, -0.002); kn.rotation.set(0, Math.PI / 2, 0); }
  // Auswurffenster rechts mit Verschluss, Hülsenabweiser
  k.box(R, 'dark', 0.0008, 0.0215, Z(54.6) - Z(47.0), uw + 0.0001, Y(0.5), (Z(47.0) + Z(54.6)) / 2);
  k.loft(R, 'steel', [{ s: Z(47.6), a0: Y(-0.3), a1: Y(1.3), w: 0.0012, rt: 0.0006, rb: 0.0006, c: uw + 0.0004 }, { s: Z(54.0), a0: Y(-0.3), a1: Y(1.3), w: 0.0012, rt: 0.0006, rb: 0.0006, c: uw + 0.0004 }], { seg: 2 });
  if (k.d) k.box(R, 'dark', 0.0014, 0.0028, 0.006, uw + 0.0012, Y(1.0), Z(51.4));
  k.loftProfile(R, 'fde', P([[54.7, -0.6], [54.9, 1.7], [56.6, 1.9], [56.9, -0.6]]), { w: 0.0035, rt: 0.0015, rb: 0.001, c: uw + 0.0012 });
  // Klappvisier vorn und hinten
  buis(k, R, Z(72.0), Z(17.6), railTop, SY, !k.att.optic, 'blk');
  // Untergehäuse (Polymer): Magazinschacht mit Trichter, Bügel, Griff, beidseitige Sicherung und Magazinhalter, Verschlussfang
  k.loftProfile(R, 'fde2', P([[45.0, -2.4], [74.2, -2.4], [74.2, -4.4], [72.6, -5.6], [66.6, -5.6], [66.0, -5.0], [57.6, -5.0], [57.0, -6.4], [56.4, -7.1], [46.6, -7.1], [45.7, -6.3], [45.0, -4.2]]),
    { w: 0.0205, rt: 0.003, rb: 0.0035 });
  k.loftProfile(R, 'fde2', P([[46.2, -6.4], [56.8, -6.4], [57.0, -7.4], [46.0, -7.4]]), { w: 0.0215, rt: 0.002, rb: 0.0025 });
  k.rprof(R, 'fde2', P([[57.2, -5.0], [57.5, -8.6], [58.2, -9.2], [64.4, -9.2], [65.2, -8.7], [65.8, -5.4]]), 0.012, 0, 0.0018,
    { holes: [P([[57.95, -5.35], [58.25, -8.45], [64.0, -8.5], [64.85, -5.45]])] });
  if (k.d) {
    for (const d of [46.0, 72.9]) k.pin(R, 0.0019, 0, Y(-3.3), Z(d), 'steel', 0.0422);
    k.box(R, 'dark', 0.0412, 0.0004, Z(74.1) - Z(45.2), 0, Y(-2.42), (Z(45.2) + Z(74.1)) / 2);   // Fuge
    for (const sx of [-1, 1]) {
      k.cyl(R, 'blk', 0.0036, 0.0016, sx * 0.0212, Y(-3.6), Z(56.9), 14, 0.0036, 'x');                                                  // Magazinhalter
      k.cyl(R, 'blk', 0.0042, 0.0016, sx * 0.0212, Y(-3.5), Z(68.6), 16, 0.0042, 'x');                                                  // Sicherung
      k.rprof(R, 'blk', [[Z(68.6), Y(-3.5) + 0.0022], [Z(66.4), Y(-3.1)], [Z(66.2), Y(-3.6)], [Z(68.6), Y(-3.5) - 0.0022]], 0.0014, sx * 0.0221, 0.0005);
      k.box(R, 'white', 0.0002, 0.0012, 0.0012, sx * 0.0207, Y(-2.9), Z(66.2)); k.box(R, 'red', 0.0002, 0.0012, 0.0012, sx * 0.0207, Y(-3.0), Z(67.4));
    }
    k.rprof(R, 'blk', P([[56.6, -2.7], [58.4, -2.6], [58.6, -3.2], [56.6, -3.4]]), 0.0012, -0.0214, 0.0004);   // Verschlussfang
  }
  const t = k.part('trigger', 0, Y(-5.1), Z(60.8));
  k.rprof(t, 'blk', [[-0.0028, 0.001], [0.0028, 0.001], [0.0032, -0.006], [0.0016, -0.0145], [-0.0012, -0.017], [-0.0026, -0.009]], 0.0055, 0, 0.0008);
  // Pistolengriff mit Fingerauflage und Gummieinlage
  const GP = P([[64.2, -5.4], [65.6, -8.8], [66.4, -10.0], [66.4, -10.9], [67.5, -13.0], [68.4, -14.8], [69.4, -15.4], [71.0, -15.0], [72.6, -14.2], [73.4, -12.8], [73.0, -11.4], [71.8, -9.6], [70.8, -8.0], [70.2, -6.4], [70.6, -5.4]]);
  k.loftProfile(R, 'blk', GP, { axis: 'y', w: 0.0146, rt: 0.009, rb: 0.007, step: 0.004 });
  if (k.d) for (const sx of [-1, 1]) k.loftProfile(R, 'rubber', k.band(GP, 0.24, 0.7, { cut0: 0.014, cut1: 0.024 }), { axis: 'y', w: 0.00045, rt: 0.0004, c: sx * 0.01445 });
  // Magazin (20 Schuss, Stahl, fast gerade) mit Sicken und Bodenplatte
  const mag = k.part('mag', 0, Y(-2.4), Z(51.6));
  const M = (pts) => pts.map(([d, h]) => [Z(d) - Z(51.6), Y(h) - Y(-2.4)]);
  const MP = M([[47.6, -2.2], [55.6, -2.2], [55.6, -10], [55.2, -15.4], [54.8, -16.6], [48.0, -16.2], [47.4, -15.0], [47.3, -10], [47.5, -5]]);
  k.loftProfile(mag, 'blk', MP, { axis: 'y', w: 0.0128, rt: 0.0028, rb: 0.004, step: 0.004 });
  if (k.d) for (const sx of [-1, 1]) for (const [f0, f1] of [[0.2, 0.3], [0.64, 0.74]]) k.loftProfile(mag, 'blk', k.band(MP, f0, f1, { cut0: 0.014, cut1: 0.05 }), { axis: 'y', w: 0.0008, rt: 0.0007, c: sx * 0.0129 });
  k.loftProfile(mag, 'dark', M([[47.7, -16.0], [55.1, -16.5], [55.0, -17.3], [47.6, -16.8]]), { w: 0.0138, rt: 0.0015, rb: 0.0025 });
  // Klapp-Teleskopschaft: Gelenkblock (Klappachse rechts), Schaftkörper mit Wangenauflage und Griffmulde, Gummikappe, Verstellknopf
  const stock = k.part('stock');
  k.loftProfile(stock, 'blk', P([[74.2, 2.6], [76.4, 2.6], [76.4, -3.6], [74.2, -3.6]]), { w: 0.019, rt: 0.003, rb: 0.003 });
  if (k.d) { k.cyl(stock, 'steel', 0.0042, 0.06, 0.0178, Y(-0.5), Z(75.3), 16, 0.0042, 'y'); k.cyl(stock, 'dark', 0.0045, 0.002, 0.0178, Y(2.6), Z(75.3), 16, 0.0045, 'y'); }
  const sw2 = (z) => 0.0158 + cl((z - Z(78)) / 0.2) * 0.003;
  k.loftProfile(stock, 'fde2', P([[76.4, 2.4], [80, 2.2], [90, 2.0], [98.4, 2.0], [100.2, 2.3], [100.2, -1.6], [96, -1.5], [86, -1.2], [80, -1.4], [76.4, -1.6]]), { w: sw2, rt: 0.007, rb: 0.004, step: 0.006 });
  k.loftProfile(stock, 'fde2', P([[76.4, -1.0], [79.5, -1.0], [99.0, -8.4], [99.0, -11.0], [96.4, -9.9], [79.0, -3.6], [76.4, -3.4]]), { w: (z) => sw2(z) - 0.0035, rt: 0.004, rb: 0.004, step: 0.006 });
  k.loftProfile(stock, 'fde2', P([[97.6, 2.3], [101.6, 2.3], [101.6, -11.0], [97.0, -11.0], [97.0, -8.2], [97.6, -1.8]]), { w: 0.0188, rt: 0.006, rb: 0.006, step: 0.004 });
  k.loftProfile(stock, 'fde2', P([[83.6, 2.0], [84.8, 3.5], [97.0, 3.5], [98.2, 2.0]]), { w: 0.0138, rt: 0.0085, rb: 0.002 });
  k.loftProfile(stock, 'rubber', P([[101.5, 2.6], [102.8, 2.6], [102.9, -11.0], [101.5, -11.2]]), { w: 0.0215, rt: 0.007, rb: 0.007 });
  if (k.d) {
    for (const sx of [-1, 1]) { k.oval(stock, 'dark', Z(84.0), Z(94.0), Y(0.4), 0.0034, sx * (sw2(Z(89)) + 0.0001), 0.0008); for (let i = 0; i < 5; i++) k.box(stock, 'dark', 0.0004, 0.0004, 0.004, sx * 0.0217, Y(1.6 - i * 2.8), Z(102.1)); }
    k.cyl(stock, 'blk', 0.0042, 0.003, -0.0195, Y(-0.4), Z(79.2), 14, 0.0042, 'x');
    for (let i = 0; i < 7; i++) k.box(stock, 'dark', 0.0004, 0.0004, 0.006, -(sw2(Z(81.2 + i * 1.6)) + 0.0001), Y(-0.6), Z(81.2 + i * 1.6));   // Längenraster (auf der Schaftwange)
    k.ring(stock, 'steel', 0.006, 0.0013, -0.0205, Y(-7.4), Z(98.4), 'x');
  }
  k.anchor('grip', 0, -0.022, 0.056);
  k.anchor('fore', -0.01, Y(-2.4) - 0.0085, Z(29.6));
  k.muzzle(0, Y(0), Z(0));
  R.userData.mounts = {
    top: { y: railTop, z0: Z(36.0), z1: Z(70.2), zr: Z(68.2) },
    muzzle: { y: Y(0), z: Z(5.4), r: 0.0088, cal: '762' },
    under: { y: Y(-2.4) - 0.0025 - 0.00575, z0: Z(16.6), z1: Z(31.0), zGrip: Z(24.5), len: 0.2 },
    side: { x: uw + 0.0025 + 0.00575, y: Y(0.0), z0: Z(17.6), z1: Z(29.2) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(uw, Y(0.6), Z(51.0));
  R.userData.magWell = new THREE.Vector3(0, Y(-2.4), Z(51.6));
}
