import * as THREE from 'three';
import { basic } from './kit.js';

// Vermessen nach Foto/Silhouette (tools/vergleich.js):
// Schrotflinte ≈ Remington 870 (Lauf 18,5", ca. 1000 mm), Pistole ≈ Glock 17 Gen 4 (202 mm, Schlitten 186 mm, Höhe 138 mm),
// Revolver ≈ S&W 686 (4"-Lauf mit Vollmantel, 241 mm, L-Rahmen, 6 Schuss, Edelstahl, Gummigriff).

const cl = (v) => Math.min(1, Math.max(0, v));

/** Remington 870: Lauf mit Perlkorn, Magazinrohr mit Kappe, Laufschelle, Holzvorderschaft mit Ringrillen und Aktionsstangen,
 *  Stahlgehäuse mit Auswurf-/Ladeöffnung, Abzugsgruppe mit Quersicherung, Nussbaumkolben mit Halbpistolengriff. Laufachse y = 0.07. */
export function buildShotgun(k) {
  const R = k.root, Z = (d) => -0.636 + d / 100, Y = (h) => 0.072 + h / 100, SY = Y(0.9) + 0.0037;
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]), D = (z) => (z + 0.636) * 100;
  // Lauf (mit Bohrung), Perlkorn
  k.lathe(R, 'gun', [[0.0091, Z(0) + 0.01], [0.0091, Z(0)], [0.0108, Z(0)], [0.0108, Z(36.4)]], 0, 0.07, 26);
  k.cyl(R, 'dark', 0.0092, 0.002, 0, 0.07, Z(0) + 0.01, 18);
  const bead = k.mesh(R, new THREE.SphereGeometry(0.00185, 16, 12), 'brass', true); bead.position.set(0, SY - 0.00185, Z(1.2));
  k.cyl(R, 'gun', 0.0012, 0.003, 0, Y(0.9) + 0.0006, Z(1.2), 8, 0.0012, 'y');
  // Magazinrohr mit Kappe (Rändel), Laufschelle (umschließt Lauf und Rohr) mit Riemenbügel
  k.cyl(R, 'gun', 0.0124, Z(36.6) - Z(3.6), 0, Y(-3.25), (Z(3.6) + Z(36.6)) / 2, 24);
  k.lathe(R, 'gun', [[0.0001, Z(1.6)], [0.0112, Z(1.62)], [0.0134, Z(2.0)], [0.0134, Z(3.4)], [0.0124, Z(3.7)]], 0, Y(-3.25), 24);
  if (k.d) k.knurl(R, 'dark', 20, 0.0134, Z(2.2), Z(3.2), 0, Y(-3.25), 0.0012, 0.0007);
  k.loftProfile(R, 'gun', P([[5.8, 0.95], [7.6, 0.95], [7.6, -4.7], [5.8, -4.7]]), { w: 0.0128, rt: 0.0115, rb: 0.0125 });
  if (k.d) { k.ring(R, 'steel', 0.0068, 0.0013, 0, Y(-4.7) - 0.006, Z(6.7), 'x'); k.screw(R, 0.0128, Y(-1.85), Z(6.7), 0.0022, 1); }
  // Vorderschaft (beweglich): gerundet, unten voll, Ringrillen; Aktionsstangen
  const pump = k.part('pump', 0, Y(-3.25), Z(25.6));
  const Pp = (pts) => pts.map(([d, h]) => [Z(d) - Z(25.6), Y(h) - Y(-3.25)]);
  const FP = Pp([[16.2, -1.2], [16.5, -4.4], [17.4, -5.5], [33.2, -5.6], [34.6, -5.0], [35.0, -1.2]]);
  const fw = (z) => 0.0228 + cl((z + Z(25.6) - Z(17)) / 0.03) * 0.0012, frb = 0.0175;
  k.loftProfile(pump, 'walnut', FP, { w: fw, rt: 0.008, rb: frb, step: 0.004 });
  if (k.d) for (let i = 0; i < 9; i++) { const z0 = Z(19 + i * 1.6) - Z(25.6); k.loftProfile(pump, 'wood2', FP, { w: (z) => fw(z) + 0.0003, rt: 0.0083, rb: frb + 0.0003, from: z0, to: z0 + 0.0014 }); }
  for (const sx of [-1, 1]) k.loft(pump, 'steel', [{ s: Z(33) - Z(25.6), a0: Y(-2.25) - Y(-3.25), a1: Y(-1.8) - Y(-3.25), w: 0.0012, rt: 0.0004, c: sx * 0.0136 }, { s: Z(46) - Z(25.6), a0: Y(-2.25) - Y(-3.25), a1: Y(-1.8) - Y(-3.25), w: 0.0012, rt: 0.0004, c: sx * 0.0136 }]);
  // Gehäuse (Stahl, oben gerundet) mit Auswurföffnung (Verschluss sichtbar), Ladeöffnung unten, Visiernut, Stiften
  k.loftProfile(R, 'gun', P([[35.6, 0.9], [61.6, 0.9], [62.2, 0.4], [62.2, -4.9], [56, -4.9], [55.5, -4.8], [36.2, -4.8], [35.6, -4.2]]), { w: 0.0172, rt: 0.0065, rb: 0.002, seg: 4 });
  if (k.d) {
    k.box(R, 'dark', 0.001, 0.026, 0.095, 0.0171, Y(-1.75), Z(46.2));
    k.box(R, 'dark', 0.026, 0.001, 0.12, 0, Y(-4.8) - 0.0004, Z(44.5));
    k.box(R, 'dark', 0.004, 0.0006, Z(61) - Z(37), 0, Y(0.9) + 0.0001, (Z(37) + Z(61)) / 2);
    for (const d of [57, 60.6]) k.pin(R, 0.0025, 0, Y(-3.8), Z(d), 'steel', 0.0352);
    k.loft(R, 'steel', [{ s: Z(41.9), a0: Y(-2.9), a1: Y(-0.6), w: 0.0005, rt: 0.002, c: 0.0178 }, { s: Z(47.6), a0: Y(-2.9), a1: Y(-0.6), w: 0.0005, rt: 0.002, c: 0.0178 }]);   // Verschluss im Fenster
    k.box(R, 'dark', 0.0007, 0.0028, 0.03, 0.0182, Y(-1.2), Z(44.6));                                                                                           // Auszieher-Nut
  }
  const bolt = k.part('bolt', 0.0158, Y(-1.75), Z(46.2));
  k.box(bolt, 'steel', 0.002, 0.022, 0.07, 0, 0, 0);
  // Abzugsgruppe: Platte unter dem Gehäuse, Bügel mit Öffnung, Abzug, Quersicherung (rot markiert), Verschlussfang vor dem Bügel
  k.loftProfile(R, 'blk', P([[55.6, -4.8], [65.6, -4.85], [65.6, -5.6], [55.6, -5.5]]), { w: 0.0126, rt: 0.001, rb: 0.002 });
  k.rprof(R, 'blk', P([[55.6, -5.3], [57.2, -6.3], [59.4, -7.4], [60.6, -8.1], [63.6, -8.15], [64.6, -7.6], [65.3, -6.2], [65.6, -5.5]]), 0.011, 0, 0.0015,
    { holes: [P([[60.2, -5.6], [63.6, -5.6], [64.0, -6.4], [63.4, -7.5], [61.0, -7.6], [60.0, -6.6]])] });
  const t = k.part('trigger', 0, Y(-5.5), Z(61.4));
  k.rprof(t, 'steel', [[-0.0035, 0.001], [0.0035, 0.001], [0.004, -0.009], [0.001, -0.017], [-0.003, -0.018], [-0.002, -0.009]], 0.006, 0, 0.001);
  k.cyl(R, 'gun', 0.0028, 0.03, 0, Y(-5.3), Z(64.3), 12, 0.0028, 'x');
  if (k.d) { k.ring(R, 'red', 0.0028, 0.0006, -0.0151, Y(-5.3), Z(64.3), 'x'); k.loftProfile(R, 'blk', P([[58.4, -5.5], [59.3, -5.5], [59.0, -6.6], [58.6, -6.6]]), { w: 0.0016, rt: 0.0008, c: -0.0062 }); }
  // Nussbaumkolben (Hals schmal, Kolben breit, ovaler Querschnitt), Gummikappe, Riemenöse
  const stock = k.part('stock');
  const sw = (z) => { const d = D(z); return d < 70 ? 0.0172 - cl((d - 62) / 8) * 0.0017 : 0.0155 + cl((d - 74) / 22) * 0.0062; };
  k.loftProfile(stock, 'walnut', P([[62.0, 0.6], [63, 0.4], [64, 0.2], [66, -0.5], [68, -1.3], [70, -2.0], [72, -3.0], [74, -3.35], [76, -3.1], [82, -3.0], [86, -3.4], [90, -3.8], [94, -4.1], [98.6, -4.5],
    [98.6, -18.2], [98.2, -18.3], [94, -16.7], [90, -14.9], [86, -13.4], [82, -11.7], [80, -10.6], [78, -10.9], [76, -11.6], [74.6, -12.0], [73.4, -11.2], [72, -9.1], [70, -7.0], [68, -5.9], [66, -5.6], [65.6, -4.9], [62.0, -4.9]]),
  { w: sw, rt: (z) => 0.006 + cl((D(z) - 66) / 12) * 0.007, rb: (z) => 0.006 + cl((D(z) - 70) / 10) * 0.006, step: 0.006 });
  k.loftProfile(stock, 'rubber', P([[98.5, -4.4], [100, -4.3], [100, -18.4], [98.5, -18.4]]), { w: 0.0222, rt: 0.012, rb: 0.009 });
  if (k.d) { k.cyl(stock, 'steel', 0.0028, 0.008, 0, Y(-15.9) - 0.002, Z(93.5), 8, 0.0028, 'y'); k.ring(stock, 'steel', 0.007, 0.0014, 0, Y(-15.9) - 0.0085, Z(93.5), 'x'); }
  // Patrone zum Nachladen (wird von der Animation geführt)
  const sh = k.part('shell', 0, 0, 0); sh.visible = false;
  k.cyl(sh, 'red', 0.0104, 0.052, 0, 0, -0.008, 16); k.cyl(sh, 'brass', 0.0109, 0.013, 0, 0, 0.0245, 16);
  k.anchor('grip', 0, -0.002, 0.104);
  k.anchor('fore', 0, 0.019, Z(25.6));
  k.muzzle(0, 0.07, -0.636);
  R.userData.mounts = { top: { kind: 'saddle', base: Y(0.9), hw: 0.0172, y: Y(0.9) + 0.0125, z0: Z(37.2), z1: Z(53.0), zr: Z(52.6) } };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.0175, Y(-1.75), Z(46.2));
  R.userData.magWell = new THREE.Vector3(0, Y(-4.8) + 0.003, Z(44.5));
}

/** Glock 17 Gen 4: Schlitten (beweglich) mit großer Fase oben, Auswurffenster, Laufhaube, Griffrillen, Kunststoff-Korn mit Punkt
 *  und U-Kimme mit weißer Umrandung; Polymer-Griffstück mit Schiene, 22°-Griff (genarbt), Biberschwanz, Abzug mit Sicherungszunge. */
export function buildPistol(k) {
  const R = k.root, Z = (d) => -0.16 + d / 100, Y = (h) => 0.054 + (h - 4.85) / 100, SY = Y(6.55);
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  const sl = k.part('slide', 0, 0, 0);
  // Schlitten: vorn, unter dem Fenster, linke Wand am Fenster, hinten (gleicher Querschnitt, nahtlos)
  const sw = 0.0127, srt = 0.0032;
  k.loftProfile(sl, 'nitride', P([[0, 3.45], [0, 5.75], [0.35, 6.12], [0.9, 6.2], [5.6, 6.2], [5.6, 3.45]]), { w: sw, rt: srt, rb: 0.0008, seg: 3 });
  k.loftProfile(sl, 'nitride', P([[5.6, 3.45], [5.6, 5.0], [9.6, 5.0], [9.6, 3.45]]), { w: sw, rt: 0.0008, rb: 0.0008, seg: 3 });
  k.loft(sl, 'nitride', [{ s: Z(5.6), a0: Y(4.98), a1: Y(6.2), w: 0.0044, rt: 0.0028, rb: 0.0004, c: -sw + 0.0044 }, { s: Z(9.6), a0: Y(4.98), a1: Y(6.2), w: 0.0044, rt: 0.0028, rb: 0.0004, c: -sw + 0.0044 }], { seg: 3 });
  k.loftProfile(sl, 'nitride', P([[9.6, 3.45], [9.6, 6.2], [18.3, 6.2], [18.6, 5.9], [18.6, 3.45]]), { w: sw, rt: srt, rb: 0.0008, seg: 3 });
  // Laufhaube im Fenster, Laufmündung, Führungsstange der Schließfeder, Auszieher, Rückplatte
  k.loft(sl, 'steel', [{ s: Z(5.7), a0: Y(4.9), a1: Y(5.95), w: 0.0074, rt: 0.0012, rb: 0.0008, c: 0.0034 - 0.0003 }, { s: Z(9.5), a0: Y(4.9), a1: Y(5.95), w: 0.0074, rt: 0.0012, rb: 0.0008, c: 0.0034 - 0.0003 }], { seg: 2 });
  k.lathe(sl, 'steel', [[0.0045, Z(0) + 0.004], [0.0045, Z(0) - 0.0004], [0.0068, Z(0) - 0.0004], [0.0068, Z(0) + 0.002]], 0, Y(4.85), 22);
  k.cyl(sl, 'dark', 0.0046, 0.002, 0, Y(4.85), Z(0) + 0.004, 16);
  k.cyl(sl, 'dark', 0.0042, 0.0012, 0, Y(3.95), Z(0) - 0.0002, 14);
  if (k.d) {
    for (const sx of [-1, 1]) for (let i = 0; i < 8; i++) k.box(sl, 'dark', 0.0008, 0.0165, 0.0013, sx * 0.0127, Y(4.7), Z(14.7 + i * 0.44));
    k.box(sl, 'dark', 0.0006, 0.004, 0.012, 0.0127, Y(5.3), Z(11.2));
    k.box(sl, 'blk', 0.0108, 0.0125, 0.0008, 0, Y(4.6), Z(18.6) + 0.0002);
    k.cyl(sl, 'steel', 0.0017, 0.0006, 0, Y(4.4), Z(18.6) + 0.0007, 10);       // Schlagbolzen-Abdeckung
  }
  // Visierung: Korn (Kunststoff, weißer Punkt) und U-Kimme mit weißer Umrandung; Oberkanten = Visierlinie
  k.rprof(sl, 'blk', [[Z(0.75), Y(6.15)], [Z(0.95), SY], [Z(1.65), SY], [Z(1.65), Y(6.15)]], 0.0033, 0, 0.0003);
  k.notch(sl, 'blk', 0.0136, Y(6.12), SY, 0.0022, 0.0029, 0.0105, Z(17.25));
  if (k.d) {
    const dot = k.mesh(sl, new THREE.CircleGeometry(0.00105, 16), basic(0xf4f4ea, 1.15)); dot.position.set(0, SY - 0.0017, Z(1.65) + 0.0001);
    k.uband(sl, 'white', SY, 0.0022, 0.0029, 0.0007, 0.0004, Z(17.25) + 0.0053);
  }
  // Griffstück (Polymer): Staubschutz mit Schiene, Oberteil mit Biberschwanz, Griff (22°, unten breiter, genarbt), Abzugsbügel
  k.loftProfile(R, 'blk', P([[1.2, 3.45], [13.0, 3.45], [13.0, 2.2], [6.6, 2.25], [1.6, 2.35], [1.2, 2.6]]), { w: 0.0113, rt: 0.0008, rb: 0.0022 });
  if (k.d) k.box(R, 'dark', 0.023, 0.0028, 0.003, 0, Y(2.6), Z(3.6));
  k.loftProfile(R, 'blk', P([[6.9, 3.45], [19.3, 3.4], [19.4, 2.7], [18.9, 2.0], [11.6, 2.05], [7.0, 2.05], [6.9, 2.2]]), { w: 0.0118, rt: 0.0008, rb: 0.002 });
  const GP = P([[11.6, 2.12], [18.9, 2.12], [18.9, 2.0], [18.0, 1.0], [17.7, 0.4], [18.4, -1.4], [19.1, -2.6], [19.8, -3.8], [20.1, -4.6], [20.1, -5.6], [19.8, -6.4], [19.4, -7.0], [19.0, -7.3],
    [14.9, -7.3], [14.6, -6.5], [14.4, -5.5], [14.0, -4.3], [13.5, -3.0], [13.0, -2.3], [12.5, -0.9], [12.0, -0.4], [11.6, 0.5]]);
  const gw = (y) => 0.0118 + cl((Y(1.6) - y) / (Y(1.6) - Y(0))) * 0.00295;
  k.loftProfile(R, 'blk', GP, { axis: 'y', w: gw, rt: 0.0085, rb: 0.0055, step: 0.003 });
  if (k.d) for (const sx of [-1, 1]) k.loftProfile(R, 'rubber', k.band(GP, 0.16, 0.8, { cut0: 0.006, cut1: 0.03 }), { axis: 'y', w: 0.0004, rt: 0.0003, c: (y) => sx * (gw(y) - 0.00015) });
  k.rprof(R, 'blk', P([[7.0, 2.2], [7.2, -0.3], [7.6, -0.65], [10.5, -0.65], [11.4, -0.5], [12.0, -0.4], [12.4, -0.9], [11.9, 2.1]]), 0.0115, 0, 0.0015,
    { holes: [P([[7.7, 2.05], [10.8, 2.05], [11.5, 1.6], [11.6, 0.8], [11.2, 0.35], [10.2, 0.25], [8.0, 0.25], [7.7, 0.6]])] });
  if (k.d) {
    k.loft(R, 'nitride', [{ s: Z(10.0), a0: Y(2.75), a1: Y(3.4), w: 0.0007, rt: 0.0005, c: -0.0122 }, { s: Z(12.6), a0: Y(2.85), a1: Y(3.4), w: 0.0007, rt: 0.0005, c: -0.0122 }]);     // Verschlussfanghebel
    for (const sx of [-1, 1]) k.loft(R, 'nitride', [{ s: Z(8.05), a0: Y(2.6), a1: Y(3.2), w: 0.0006, rt: 0.0004, c: sx * 0.0121 }, { s: Z(8.75), a0: Y(2.6), a1: Y(3.2), w: 0.0006, rt: 0.0004, c: sx * 0.0121 }]);   // Zerlegehebel
    k.loft(R, 'blk', [{ s: Z(12.0), a0: Y(0.85), a1: Y(1.6), w: 0.0012, rt: 0.0005, c: -0.0128 }, { s: Z(12.6), a0: Y(0.85), a1: Y(1.6), w: 0.0012, rt: 0.0005, c: -0.0128 }]);    // Magazinhalter
    for (const d of [9.6, 16.4]) k.pin(R, 0.0011, 0, Y(2.65), Z(d), 'steel', 0.0238);   // Achsstifte
  }
  const t = k.part('trigger', 0, Y(2.05), Z(9.9));
  k.rprof(t, 'blk', [[-0.003, 0.0005], [0.003, 0.0005], [0.0035, -0.008], [0.0015, -0.0155], [-0.0025, -0.017], [-0.0018, -0.008]], 0.0062, 0, 0.0008);
  if (k.d) k.rprof(t, 'blk', [[-0.0026, -0.004], [-0.0012, -0.004], [-0.0034, -0.0145], [-0.0042, -0.0135]], 0.0016, 0, 0.0004);   // Sicherungszunge
  // Magazin: Bodenplatte sichtbar, Körper im Griff (sichtbar beim Wechsel)
  const mag = k.part('mag', 0, Y(-7.3), Z(17));
  const M = (pts) => pts.map(([d, h]) => [Z(d) - Z(17), Y(h) - Y(-7.3)]);
  k.loftProfile(mag, 'blk', M([[14.75, -6.9], [19.15, -6.9], [19.25, -7.6], [14.55, -7.6]]), { w: 0.0152, rt: 0.0018, rb: 0.003 });
  k.loftProfile(mag, 'nitride', M([[15.2, -6.9], [18.4, -6.9], [16.2, 2.6], [13.2, 2.6]]), { axis: 'y', w: 0.0107, rt: 0.002, rb: 0.004, step: 0.006 });
  k.anchor('grip', 0, -0.026, 0.006);
  k.anchor('fore', -0.012, -0.036, 0.0);
  k.muzzle(0, 0.054, -0.16);
  if (k.att.muzzle) { k.cyl(R, 'steel', 0.0064, 0.013, 0, Y(4.85), Z(0) - 0.0062, 18); if (k.d) for (let i = 0; i < 6; i++) k.ring(R, 'dark', 0.0063, 0.00035, 0, Y(4.85), Z(0) - 0.002 - i * 0.0017); }   // Gewindelauf
  R.userData.mounts = {
    top: { p: sl, kind: 'slide', y: Y(6.2), z0: Z(14.4) - 0.03, z1: Z(14.4) + 0.02 },
    muzzle: { y: Y(4.85), z: Z(0) - 0.012, r: 0.0064, cal: '9' },
    side: { under: true, x: 0, y: Y(2.2), z0: Z(1.4), z1: Z(8.2) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.0128, Y(5.6), Z(7.6));
  R.userData.magWell = new THREE.Vector3(0, Y(-7.3), Z(17));
}

/** S&W 686 (4"): Lauf mit Vollmantel und Laufschiene, rote Rampe als Korn, L-Rahmen (gerundete Brücke), verstellbare Kimme mit weißer
 *  Umrandung, kannelierte 6-Schuss-Trommel (schwenkt nach links aus), Hahn, Abzug, Seitenplattenschrauben, Gummigriff mit Fingermulden. */
export function buildRevolver(k) {
  const R = k.root, Z = (d) => -0.163 + d / 100, Y = (h) => 0.052 + (h - 5.6) / 100, SY = 0.069;
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  // Lauf (mit Bohrung), Laufschiene, Vollmantel (unten rund) mit Auswerferstangen-Öffnung
  k.lathe(R, 'stain', [[0.0046, Z(0.15) + 0.006], [0.0046, Z(0.15)], [0.0088, Z(0.15)], [0.0088, Z(9.2)]], 0, 0.052, 24);
  k.cyl(R, 'dark', 0.0047, 0.002, 0, 0.052, Z(0.15) + 0.006, 14);
  k.loftProfile(R, 'stain', P([[0.3, 6.1], [0.5, 6.55], [9.2, 6.6], [9.2, 6.1]]), { w: 0.0036, rt: 0.0012, rb: 0.0004 });
  k.loftProfile(R, 'stain', P([[0.15, 4.7], [0.15, 3.95], [0.55, 3.5], [9.2, 3.5], [9.2, 4.7]]), { w: 0.0076, rt: 0.002, rb: 0.0072 });
  if (k.d) k.cyl(R, 'dark', 0.0019, 0.002, 0, Y(4.1), Z(0.15) - 0.0006, 10);
  // Korn: Rampe mit rotem Einsatz (Rückseite), Spitze = Visierlinie
  k.rprof(R, 'stain', [[Z(0.45), Y(6.5)], [Z(1.9), SY], [Z(2.45), SY], [Z(2.45), Y(6.5)]], 0.0032, 0, 0.0003);
  if (k.d) k.box(R, 'red', 0.0033, SY - Y(6.85), 0.0008, 0, (SY + Y(6.85)) / 2, Z(2.45) + 0.0002);
  // Rahmen um das Trommelfenster: Vorderteil, Brücke (oben rund), Unterteil (Kran), Rückteil (Stoßboden, Griffrahmen)
  const fw = 0.01525;
  k.loftProfile(R, 'stain', P([[8.9, 6.55], [9.4, 6.9], [10.45, 6.92], [10.45, 0.5], [9.4, 1.4], [8.9, 3.4]]), { w: fw, rt: 0.0045, rb: 0.0015 });
  k.loftProfile(R, 'stain', P([[10.3, 6.1], [10.3, 6.93], [15.9, 7.0], [15.2, 6.1]]), { w: fw - 0.0001, rt: 0.0062, rb: 0.0008 });
  k.loftProfile(R, 'stain', P([[10.3, 0.7], [15.15, 0.7], [15.15, -0.4], [11.6, -0.4], [10.6, 0.4], [10.3, 0.6]]), { w: fw - 0.0001, rt: 0.0008, rb: 0.0022 });
  k.loftProfile(R, 'stain', P([[15.0, 7.0], [15.9, 7.0], [16.4, 6.5], [17.4, 5.7], [18.4, 5.2], [19.2, 4.4], [19.9, 3.4], [20.3, 2.2], [19.4, 1.2], [18.4, 0.6], [17.8, 0.2], [17.4, -0.4], [15.0, -0.4]]), { w: fw, rt: 0.0035, rb: 0.0015 });
  if (k.d) k.box(R, 'dark', 0.0062, 0.0062, 0.016, 0, Y(6.1), Z(17.6));   // Hahnschlitz
  k.rprof(R, 'stain', P([[11.6, -0.3], [11.9, -1.8], [12.6, -2.45], [17.2, -2.45], [17.8, -1.7], [17.8, -0.3]]), 0.011, 0, 0.0015,
    { holes: [P([[12.4, -0.4], [12.7, -1.8], [13.2, -2.05], [16.8, -2.05], [17.3, -1.5], [17.3, -0.4]])] });
  if (k.d) {
    for (const [d, h] of [[11.8, 0.0], [17.0, 1.2], [18.8, 2.9], [16.2, 4.9]]) k.screw(R, fw, Y(h), Z(d), 0.0017, 1, 'stain');   // Seitenplattenschrauben
    k.loft(R, 'stain', [{ s: Z(16.0), a0: Y(4.4), a1: Y(5.3), w: 0.0012, rt: 0.0012, rb: 0.0012, c: -fw - 0.0011 }, { s: Z(17.6), a0: Y(4.5), a1: Y(5.3), w: 0.0012, rt: 0.0012, rb: 0.0012, c: -fw - 0.0011 }]);   // Trommelentriegelung
    for (let i = 0; i < 5; i++) k.box(R, 'dark', 0.0026, 0.0004, 0.0004, -fw - 0.0011, Y(4.55) + i * 0.0016, Z(16.8));
  }
  // Kimme (schwarz, verstellbar) mit weißer Umrandung; Schultern = Visierlinie
  k.loftProfile(R, 'dark', P([[14.2, 6.95], [16.1, 6.95], [16.1, 6.75], [14.2, 6.75]]), { w: 0.0059, rt: 0.0008, rb: 0.0004 });
  k.notch(R, 'dark', 0.0118, Y(6.9), SY, 0.002, 0.0028, 0.0105, Z(15.15));
  if (k.d) { k.uband(R, 'white', SY, 0.002, 0.0028, 0.0007, 0.0004, Z(15.15) + 0.0053); k.screw(R, 0.0059, Y(6.85), Z(15.6), 0.0012, 1, 'dark'); }
  // Trommel (schwenkt beim Nachladen aus): Kanneluren, Kammermündungen mit Geschossspitzen, Sperrrasten, Kranstück
  const cy = 0.052 - 0.0148, cz = (Z(10.45) + Z(14.95)) / 2, half = (Z(14.95) - Z(10.45)) / 2;
  const drum = k.part('drum', 0, cy, cz);
  k.lathe(drum, 'stain', [[0.0001, -half], [0.0196, -half], [0.0216, -half + 0.002], [0.0216, half - 0.0015], [0.0204, half], [0.0001, half]], 0, 0, 36);
  if (k.d) for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 + i * Math.PI / 3, b = a + Math.PI / 6;
    k.cyl(drum, 'dark', 0.0046, 0.002, Math.cos(a) * 0.0148, Math.sin(a) * 0.0148, -half - 0.0004, 14);
    k.cyl(drum, 'brass', 0.0036, 0.0012, Math.cos(a) * 0.0148, Math.sin(a) * 0.0148, -half + 0.0006, 12);
    const fl = new THREE.CapsuleGeometry(0.0029, 0.02, 4, 12); fl.rotateX(Math.PI / 2); fl.scale(1, 0.42, 1); fl.rotateZ(b - Math.PI / 2); fl.translate(Math.cos(b) * 0.0206, Math.sin(b) * 0.0206, 0.0022);
    k.mesh(drum, fl, 'stain2', true);
    k.box(drum, 'dark', 0.0022, 0.0008, 0.0035, Math.cos(a) * 0.0213, Math.sin(a) * 0.0213, half - 0.0035, 0, 0, a - Math.PI / 2);   // Sperrraste
  }
  k.loft(drum, 'stain', [{ s: -half - 0.001, a0: -0.026, a1: -0.017, w: 0.0035, rt: 0.002, rb: 0.003 }, { s: -half + 0.006, a0: -0.026, a1: -0.017, w: 0.0035, rt: 0.002, rb: 0.003 }]);
  // Hahn (spannt beim Abziehen) mit geriffeltem Sporn, Abzug (glatt)
  const ham = k.part('hammer', 0, Y(3.6), Z(18.0));
  k.rprof(ham, 'steel', [[-0.004, -0.002], [0.004, -0.002], [0.0085, 0.012], [0.0112, 0.0175], [0.0065, 0.0192], [0.0012, 0.0162], [-0.003, 0.009]], 0.0075, 0, 0.001);
  if (k.d) for (let i = 0; i < 4; i++) k.box(ham, 'dark', 0.0077, 0.0004, 0.0007, 0, 0.0158 + i * 0.0009, 0.0072 + i * 0.0011, 0.9);
  const t = k.part('trigger', 0, Y(-0.3), Z(13.6));
  k.rprof(t, 'steel', [[-0.0035, 0.0005], [0.0035, 0.0005], [0.0045, -0.008], [0.002, -0.016], [-0.003, -0.0175], [-0.002, -0.008]], 0.0078, 0, 0.0012);
  // Gummigriff (Hogue-Art) mit Fingermulden: waagerechte Schnitte, rundum gerundet
  k.loftProfile(R, 'rubber2', P([[17.6, 0.6], [18.6, 1.0], [19.6, 1.9], [20.2, 2.4], [20.6, 1.2], [21.0, 0.6], [21.5, -0.1], [22.0, -0.9], [22.5, -1.8], [23.0, -3.2], [23.5, -5.0], [24.1, -6.4], [24.0, -7.0], [23.0, -7.5], [21.0, -7.65],
    [19.5, -7.25], [18.7, -6.6], [18.2, -5.7], [18.6, -4.8], [18.0, -3.7], [18.4, -2.9], [17.9, -2.0], [17.6, -1.2]]), { axis: 'y', w: 0.0172, rt: 0.012, rb: 0.0095, step: 0.003 });
  k.anchor('grip', 0, -0.034, 0.04);
  k.anchor('fore', -0.012, -0.046, 0.034);
  k.muzzle(0, 0.052, -0.163);
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(-0.022, cy, cz);
  R.userData.magWell = new THREE.Vector3(0, cy, cz);
}

export function buildGrenade(k, type = 'frag') {
  const R = k.root;
  if (type === 'frag') {
    const g = new THREE.SphereGeometry(0.033, 24, 18); g.scale(1, 1.12, 1);
    k.mesh(R, g, 'od', true);
    k.cyl(R, 'grey', 0.011, 0.024, 0, 0.044, 0, 14, 0.011, 'y');
    k.cbox(R, 'grey', 0.012, 0.075, 0.006, 0.0, 0.02, 0.035, 0.001).rotation.x = -0.12;
    k.ring(R, 'steel', 0.011, 0.0016, -0.018, 0.05, 0.0, 'x');
  } else {
    k.cyl(R, 'grey', 0.031, 0.11, 0, 0.0, 0, 20, 0.031, 'y');
    k.cyl(R, 'green', 0.0315, 0.022, 0, 0.02, 0, 20, 0.0315, 'y');
    k.cyl(R, 'grey', 0.012, 0.022, 0, 0.065, 0, 14, 0.012, 'y');
    k.cbox(R, 'grey', 0.012, 0.09, 0.006, 0, 0.02, 0.034, 0.001);
    k.ring(R, 'steel', 0.011, 0.0016, -0.018, 0.07, 0, 'x');
  }
  R.userData.sightY = 0;
}
