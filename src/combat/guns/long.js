import * as THREE from 'three';
import { bipod } from './rifles.js';
import { buis, magazin } from './attach.js';

// Maschinengewehr, Scharfschützengewehr, Anti-Material-Gewehr und Bullpup. Die großen Körper kommen aus tools/formen (mg, sniper, amr, bullpup), die Kleinteile entstehen hier.
// Vorlagen und Lizenzen: tools/formen/QUELLEN.md


/** Maschinengewehr (5,56 mm, Gurtzuführung) aus tools/formen/mg.mjs: Umrisse nach Foto vermessen, Einzelheiten nach dem Modell „M249 SAW (Classic)“
 *  von Orpind (Sketchfab, nur angesehen). Deckel klappt beim Nachladen auf. Laufachse y = 0.075, Mündung z = -0.58. */
export function buildLMG(k) {
  const R = k.root, by = 0.075, Z = (d) => -0.58 + d / 100, Y = (h) => by + h / 100, SY = Y(6.1), m = (mm) => -0.58 + mm / 1000;
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'mg', part, -px, by - py, -0.58 - pz);
  if (!k.att.muzzle) { F(R, 'gun', 'flash'); k.cyl(R, 'dark', 0.0043, 0.001, 0, by, m(32), 14); }
  k.lathe(R, 'gun', [[0, m(40)], [0.0093, m(40)], [0.0095, m(44)], [0.0095, m(150)], [0.0108, m(152)], [0.0108, m(352)], [0.0118, m(354)], [0.0118, m(392)], [0, m(392)]], 0, by, 24);
  k.lathe(R, 'gun', [[0, m(140)], [0.0092, m(140)], [0.0092, m(388)], [0, m(388)]], 0, Y(-3.8), 18);
  F(R, 'gun', k.att.optic ? 'gasblock' : 'front'); F(R, 'stain2', 'gas');
  bipod(k, R, 0.0145, Y(-5.8), Z(13.2), 'gun', 0.19);
  F(R, 'park', 'shield'); F(R, 'blk', 'hand'); F(R, 'park', 'trun');
  F(R, 'gun', 'hinge'); F(R, 'gun', 'arm'); F(R, 'blk', 'handle');
  // Schienen am Handschutz nur, wenn dort etwas befestigt ist
  const hc = (Z(16.5) + Z(30.6)) / 2, hl = Z(30.6) - Z(16.5);
  if (k.att.under) { const g = new THREE.Group(); g.position.set(0, Y(-8.2) - 0.0025, hc); g.rotation.z = Math.PI; R.add(g); k.rail(g, hl, 0, 0, 0, 'blk'); }
  if (k.att.side) { const g = new THREE.Group(); g.position.set(0.0275, Y(-3.4), hc); g.rotation.z = -Math.PI / 2; R.add(g); k.rail(g, hl - 0.02, 0, 0, 0, 'blk'); }
  // Gehäuse, Zuführung, Spannhebel
  F(R, 'park', 'receiver'); F(R, 'steel', 'clips'); F(R, 'park', 'feed'); F(R, 'park', 'block');
  const bolt = k.part('bolt', 0.03, Y(-3.2), Z(47.5)); F(bolt, 'gun', 'charge', 0.03, Y(-3.2), Z(47.5));
  if (k.d) {
    k.box(R, 'dark', 0.0008, 0.0215, 0.066, 0.0102, Y(-6.25), Z(50));                                                   // Schacht des Hülsenauswurfs
    for (const sx of [-1, 1]) for (const [d, h, x, r] of [[40.4, -2.2, 0.0256, 0.003], [73.4, -8.4, 0.0294, 0.0034], [72.8, 0.2, 0.0292, 0.0022], [58.4, -9.1, 0.0172, 0.0028], [69, -9.1, 0.0172, 0.0028]]) {
      k.cyl(R, 'steel', r, 0.0012, sx * x, Y(h), Z(d), 16, r, 'x'); k.cyl(R, 'dark', r * 0.4, 0.0004, sx * (x + 0.0007), Y(h), Z(d), 10, r * 0.4, 'x'); }
    k.mark(R, 'M.GEWEHR 5,56 MM', 'l', -0.02645, Y(-5.6), Z(57.5), 0.0036); k.mark(R, 'NR. 238 604', 'l', -0.02645, Y(-6.25), Z(57.5), 0.0032); k.mark(R, 'NUR GEGURTETE MUNITION', 'l', -0.02645, Y(-6.8), Z(57.5), 0.0022);
    k.mark(R, 'M.GEWEHR 5,56 MM', 'r', 0.02645, Y(-5.6), Z(59), 0.0036); k.mark(R, 'NR. 238 604', 'r', 0.02645, Y(-6.25), Z(59), 0.0032);
  }
  // Zuführdeckel (klappt beim Nachladen auf) mit Schiene und Kimme
  const cover = k.part('cover', 0, Y(1.8), Z(51)), C = (key, part) => F(cover, key, part, 0, Y(1.8), Z(51)), coverRail = Y(3.9) - Y(1.8) + 0.00825;
  C('park', 'cover'); C('steel', 'mech');
  const r1 = k.att.optic ? 68.6 : 65.6; k.rail(cover, Z(r1) - Z(52.5), 0, Y(3.9) - Y(1.8) + 0.0025, (Z(52.5) + Z(r1)) / 2 - Z(51), 'park');
  if (!k.att.optic) { C('gun', 'sight'); C('gun', 'blade'); C('gun', 'knob'); }
  // Abzugsgruppe
  F(R, 'blk', 'group'); F(R, 'stip', 'stip'); F(R, 'gun', 'bow');
  const t = k.part('trigger', 0, Y(-10.4), Z(58.6)); F(t, 'gun', 'trigger', 0, Y(-10.4), Z(58.6));
  // Munitionskasten links unter dem Gehäuse, Gurt mit Gliedern läuft im Bogen in die Zuführung
  const box = k.part('mag', -0.03, Y(-7.6), Z(51)); F(box, 'olive', 'box', -0.03, Y(-7.6), Z(51));
  if (k.d) {
    k.mark(box, '100 SCHUSS 5,56 MM', 'l', -0.0333, Y(-14) - Y(-7.6), 0, 0.0052, 'light'); k.mark(box, 'GEGURTET 4:1', 'l', -0.0333, Y(-15.2) - Y(-7.6), 0, 0.0042, 'light');
    for (let i = 0; i < 8; i++) {   // Patronen des Gurts: Hülse, Schulter, Geschoss; Stahlglieder greifen ineinander
      const q = i / 7, x = -0.0095 - 0.0105 * Math.sin(q * 2.2) - q * 0.002, y = -0.004 + i * 0.0098, rz = 0.1 - q * 0.5, g = new THREE.Group(); g.position.set(x, y, 0.004); g.rotation.z = rz; box.add(g);
      k.lathe(g, 'brass', [[0, 0.0225], [0.0046, 0.0225], [0.0048, 0.0222], [0.0048, 0.0208], [0.0041, 0.0204], [0.0047, 0.0194], [0.0046, -0.0135], [0.0032, -0.0172], [0.0032, -0.0222], [0.0028, -0.0223]], 0, 0, 14);
      k.lathe(g, i % 5 === 2 ? 'red' : 'kupfer', [[0.0028, -0.022], [0.0027, -0.0285], [0.0019, -0.0345], [0.0005, -0.0385], [0, -0.0387]], 0, 0, 12);
      for (const [a, b] of [[-0.0075, -0.0015], [0.0045, 0.0125]]) k.lathe(g, 'gun', [[0.0047, a], [0.0053, a], [0.0053, b], [0.0047, b]], 0, 0, 14);
      k.box(g, 'gun', 0.004, 0.0078, 0.0044, 0.0026, 0.0049, 0.0015); k.box(g, 'gun', 0.0012, 0.0098, 0.0042, -0.0049, 0.0046, 0.0085);
    }
  }
  const stock = k.part('stock'); F(stock, 'blk', 'stock'); F(stock, 'blk', 'butt');
  if (k.d) { k.cyl(stock, 'gun', 0.0044, 0.0014, 0, Y(-6), Z(97.22), 16); k.box(stock, 'dark', 0.0072, 0.001, 0.0005, 0, Y(-6), Z(97.31)); }
  k.anchor('grip', 0, Y(-16), Z(64.6));
  k.anchor('fore', 0, Y(-8.2) - 0.006, Z(28.2));   // Stützhand hinten unter dem Handschutz (trägt das Gewicht nahe am Schwerpunkt)
  k.muzzle(0, by, -0.58);
  R.userData.mounts = {
    top: { p: cover, y: coverRail, z0: Z(52.5) - Z(51), z1: Z(68) - Z(51), zr: Z(67.6) - Z(51) },
    muzzle: { y: by, z: Z(4.2), r: 0.0095, cal: '556' },
    under: { y: Y(-8.2) - 0.0025 - 0.00575, z0: Z(16.5), z1: Z(30.6), zGrip: Z(25) },
    side: { x: 0.0275 + 0.00575, y: Y(-3.4), z0: Z(17.5), z1: Z(29.6) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.03, Y(-6), Z(50));
  R.userData.magWell = new THREE.Vector3(-0.03, Y(-7.6), Z(51));
}

/** Scharfschützengewehr (.338, Repetierer) aus tools/formen/sniper.mjs: Umrisse nach Foto vermessen, Einzelheiten nach dem Modell „L96A1“ von ARIA
 *  (Sketchfab, nur angesehen; Lizenzen: tools/formen/QUELLEN.md). Der Schaft ist ein Körper mit Daumenloch, die Kammer dreht und läuft zurück. Laufachse y = 0.075, Mündung z = -0.827. */
export function buildSniper(k) {
  const R = k.root, by = 0.075, Z = (d) => -0.83 + d / 100, Y = (h) => by + h / 100, railTop = Y(2.4) + 0.00825, SY = railTop + 0.033;
  const F = (p, key, part, py = 0, pz = 0) => k.form(p, key, 'sniper', part, 0, by - py, Z(0) - pz);
  if (!k.att.muzzle) { F(R, 'gun', 'brake'); k.cyl(R, 'dark', 0.0062, 0.001, 0, by, Z(9), 14); }
  F(R, 'gun', 'barrel');
  F(R, 'sage', 'stock'); F(R, 'sage', 'cheek'); F(R, 'rubber', 'pad'); F(R, 'gun', 'stud');
  F(R, 'park', 'receiver'); k.rail(R, Z(90.4) - Z(60.6), 0, Y(2.4) + 0.0025, (Z(60.6) + Z(90.4)) / 2, 'park');
  const bolt = k.part('bolt', 0, by, Z(89)); F(bolt, 'stain2', 'bolt', by, Z(89)); F(bolt, 'blk', 'knob', by, Z(89));
  const t = k.part('trigger', 0, Y(-5.8), Z(86.6)); F(t, 'gun', 'trigger', Y(-5.8), Z(86.6));
  F(R, 'gun', 'latch');
  if (k.d) {
    // Schaftschrauben: Hülse mit Innensechskant, leicht versenkt; Stütze hinten, Riemenbügel, Schrauben der Wangenauflage
    for (const sx of [-1, 1]) for (const [d, h, x] of [[53.2, -1.6, 0.0236], [64.6, -2.4, 0.0239], [71.6, -4.2, 0.0232], [81.2, -3.4, 0.0238], [93.6, -2.4, 0.0203], [103.2, -3.6, 0.0209]]) {
      k.ring(R, 'gun', 0.0043, 0.0006, sx * (x + 0.0002), Y(h), Z(d), 'x'); k.cyl(R, 'gun', 0.0042, 0.0012, sx * (x - 0.0006), Y(h), Z(d), 18, 0.0042, 'x'); k.cyl(R, 'dark', 0.0022, 0.0005, sx * (x + 0.0001), Y(h), Z(d), 6, 0.0022, 'x'); }
    for (const sx of [-1, 1]) for (const d of [103.2, 112.2]) { k.cyl(R, 'gun', 0.004, 0.0014, sx * 0.0232, Y(-0.5), Z(d), 16, 0.004, 'x'); k.cyl(R, 'dark', 0.002, 0.0004, sx * 0.024, Y(-0.5), Z(d), 6, 0.002, 'x'); }
    k.cyl(R, 'gun', 0.0056, 0.014, 0, Y(-18.3), Z(118), 18, 0.0052, 'y'); k.cyl(R, 'rubber', 0.0078, 0.006, 0, Y(-19.2), Z(118), 18, 0.0078, 'y'); for (let i = 0; i < 4; i++) k.ring(R, 'gun', 0.0056, 0.0005, 0, Y(-17.8) - i * 0.0022, Z(118), 'y');
    k.ring(R, 'steel', 0.0075, 0.0014, 0, Y(-6.6), Z(46.8), 'x');
    k.mark(R, 'SG 338 NR. 10984', 'l', -0.0173, Y(-0.2), Z(77), 0.0036); k.mark(R, 'SG 338', 'r', 0.0173, Y(0.6), Z(69), 0.0034); k.mark(R, 'KAL. .338', 'r', 0.0173, Y(-0.1), Z(69), 0.0026);
  }
  // Klappvisiere auf der Schiene (das Original hat keine; Notvisier), mit Optik eingeklappt
  buis(k, R, Z(89.0), Z(62.4), railTop, SY, !k.att.optic, 'anod');
  const mag = k.part('mag', 0, Y(-9), Z(77.4)); F(mag, 'gun', 'mag', Y(-9), Z(77.4));
  k.anchor('grip', 0, Y(-12.6), Z(90.6));
  k.anchor('fore', -0.012, Y(-5.4), Z(56));
  k.muzzle(0, by, Z(0.3));
  R.userData.mounts = {
    top: { y: railTop, z0: Z(61.2), z1: Z(90.2), zr: Z(87.4) },
    muzzle: { y: by, z: Z(9.6), r: 0.0118, cal: '338' },
    under: { y: Y(-4.7), z0: Z(45.5), z1: Z(51.5), len: 0.21 },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.02, Y(1.0), Z(81));
  R.userData.magWell = new THREE.Vector3(0, Y(-9), Z(77.4));
}

/** Schweres Scharfschützengewehr (.50, Halbautomat) aus tools/formen/amr.mjs: Umrisse nach Foto vermessen, Einzelheiten nach den Modellen „Barrett M82“
 *  von Nollien und SpatialNeglect (Sketchfab, nur angesehen; Lizenzen: tools/formen/QUELLEN.md). Laufachse y = 0.075, Mündung z = -1.057. */
export function buildAMR(k) {
  const R = k.root, by = 0.075, Z = (d) => -1.06 + d / 100, Y = (h) => by + h / 100, railTop = Y(3.6) + 0.00825, SY = railTop + 0.034;
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'amr', part, -px, by - py, Z(0) - pz);
  F(R, 'gun', 'brake'); k.cyl(R, 'dark', 0.0068, 0.001, 0, by, Z(6), 16);
  F(R, 'gun', 'barrel');
  bipod(k, R, 0.022, Y(-3.6), Z(58), 'gun', 0.26, true);
  F(R, 'park', 'upper'); k.rail(R, Z(112.8) - Z(50.6), 0, Y(3.6) + 0.0025, (Z(50.6) + Z(112.8)) / 2, 'park');
  F(R, 'park', 'lower'); F(R, 'gun', 'guard'); F(R, 'gun', 'catch'); F(R, 'blk', 'grip'); F(R, 'stip', 'stip'); F(R, 'park', 'loop'); F(R, 'rubber2', 'pad');
  const bolt = k.part('bolt', 0.0232, Y(0.2), Z(93)); F(bolt, 'stain2', 'boltc', 0.0232, Y(0.2), Z(93));
  const t = k.part('trigger', 0, Y(-9.0), Z(105)); F(t, 'gun', 'trigger', 0, Y(-9.0), Z(105));
  if (k.d) {
    for (const sx of [-1, 1]) {
      for (const d of [80, 84.6]) k.screw(R, sx * 0.0242, Y(-1.4), Z(d), 0.0034, sx, 'gun');
      for (const d of [111, 118, 137.6]) k.screw(R, sx * 0.0242, Y(-1.0), Z(d), 0.0034, sx, 'gun');
      for (let i = 0; i < 3; i++) k.cyl(R, 'gun', 0.0021, 0.0012, sx * (0.0146 + i * 0.0044), Y(2.2 - i * 1.5 - (i === 2 ? 0.6 : 0)), Z(48.95), 12);   // Schrauben der Stirnplatte
    }
    k.ring(R, 'steel', 0.0085, 0.0015, 0, Y(-3.7), Z(78.6), 'x'); k.ring(R, 'steel', 0.0085, 0.0015, -0.0262, Y(-0.4), Z(139.2), 'x');   // Riemenösen
    k.mark(R, 'SG 50  KAL. .50', 'l', -0.02495, Y(-4.5), Z(92), 0.0046); k.mark(R, 'NR. 82 1072', 'l', -0.02495, Y(-5.3), Z(92), 0.0038); k.mark(R, 'SG 50  NR. 82 1072', 'r', 0.02495, Y(-4.9), Z(95), 0.0042);
    k.mark(R, 'S', 'l', -0.0171, Y(-5), Z(108.9), 0.0038, 'white'); k.mark(R, 'F', 'l', -0.0171, Y(-6.2), Z(109.6), 0.0038, 'red');
  }
  // Sicherungshebel links am Griffrahmen
  const sel = k.part('selector', -0.0172, Y(-5), Z(111.4));
  k.cyl(sel, 'gun', 0.0052, 0.0028, -0.0008, 0, 0, 18, 0.0052, 'x'); k.loft(sel, 'gun', [{ s: -0.016, a0: -0.0026, a1: 0.0026, w: 0.0016, rt: 0.001, c: -0.0012 }, { s: 0.001, a0: -0.0036, a1: 0.0036, w: 0.0016, rt: 0.001, c: -0.0012 }], { seg: 3 });
  // Klappvisiere (Notvisierung des Originals) auf der Schiene, mit Optik eingeklappt
  buis(k, R, Z(111.0), Z(80.6), railTop, SY, !k.att.optic, 'gun');
  const mag = k.part('mag', 0, Y(-9.6), Z(93.5)); F(mag, 'gun', 'mag', 0, Y(-9.6), Z(93.5));
  k.anchor('grip', 0, Y(-11), Z(112));
  k.anchor('fore', -0.012, Y(-2.9) - 0.004, Z(70));
  k.muzzle(0, by, Z(0.3));
  R.userData.mounts = { top: { y: railTop, z0: Z(79.2), z1: Z(112.8), zr: Z(109.2) } };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.025, Y(0.2), Z(95));
  R.userData.magWell = new THREE.Vector3(0, Y(-9.6), Z(93.5));
}

/** Bullpup-Gewehr (5,56 mm) aus tools/formen/bullpup.mjs: Umrisse nach Foto vermessen, Einzelheiten nach den Modellen „Aug A3 M1“ von Al und
 *  „Steyr_Aug_A1“ von Pieter Ferreira (Sketchfab, nur angesehen; Lizenzen: tools/formen/QUELLEN.md). Laufachse y = 0.072, Mündung z = -0.43. */
export function buildBullpup(k) {
  const R = k.root, by = 0.072, Z = (d) => -0.43 + d / 100, Y = (h) => by + h / 100, railTop = Y(4.4) + 0.00825, SY = railTop + 0.031;
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'bullpup', part, -px, by - py, -0.43 - pz);
  if (!k.att.muzzle) { F(R, 'gun', 'flash'); k.cyl(R, 'dark', 0.0034, 0.001, 0, by, Z(3.3), 14); }
  F(R, 'gun', 'barrel'); F(R, 'park', 'gas'); F(R, 'stain2', 'reg'); F(R, 'olive', 'grip');
  F(R, 'park', 'receiver'); F(R, 'stain2', 'rod'); F(R, 'gun', 'stud');
  k.rail(R, Z(50.2) - Z(22.8), 0, railTop - 0.00575, (Z(22.8) + Z(50.2)) / 2, 'park');
  buis(k, R, Z(48.0), Z(25.0), railTop, SY, !k.att.optic, 'anod');
  { const g = new THREE.Group(); g.position.set(0.021 + 0.0025, Y(2.4), (Z(22.4) + Z(30.4)) / 2); g.rotation.z = -Math.PI / 2; R.add(g); k.rail(g, Z(30.4) - Z(22.8), 0, 0, 0.002, 'park'); }
  const ch = k.part('charge', -0.0232, Y(2.2), Z(28)); F(ch, 'blk', 'charge', -0.0232, Y(2.2), Z(28));
  F(R, 'olive', 'stock'); F(R, 'rubber2', 'pad'); F(R, 'blk', 'safety'); F(R, 'blk', 'catch');
  const t = k.part('trigger', 0, Y(-4.0), Z(35.9)); F(t, 'blk', 'trigger', 0, Y(-4.0), Z(35.9));
  if (k.d) {
    k.box(R, 'dark', 0.0008, 0.0245, 0.078, 0.0213, Y(0.15), Z(62.9));                                       // Schacht hinter dem Auswurffenster
    for (const sx of [-1, 1]) { k.cyl(R, 'gun', 0.0049, 0.0014, sx * 0.0252, Y(-7.6), Z(70), 18, 0.0049, 'x'); k.cyl(R, 'dark', 0.0022, 0.0004, sx * 0.026, Y(-7.6), Z(70), 6, 0.0022, 'x'); k.cyl(R, 'gun', 0.0036, 0.0016, sx * 0.0209, Y(0), Z(38.6), 16, 0.0036, 'x'); }
    k.cyl(R, 'red', 0.0022, 0.0006, 0.0303, Y(-3.1), Z(41.4), 14, 0.0022, 'x'); k.cyl(R, 'white', 0.0022, 0.0006, -0.0303, Y(-3.1), Z(41.4), 14, 0.0022, 'x');   // Sicherung: rot = entsichert, weiß = gesichert
    k.ring(R, 'steel', 0.0078, 0.0015, 0.0128, Y(3.3), Z(21.4), 'y'); k.ring(R, 'steel', 0.0085, 0.0015, -0.0284, Y(-1.9), Z(75.8), 'x');                         // Riemenösen vorn und hinten
    k.mark(R, 'GEWEHR 5,56 MM', 'l', -0.0225, Y(-0.4), Z(33.5), 0.0034); k.mark(R, 'NR. 77 4096', 'l', -0.0225, Y(0.3), Z(33.5), 0.0028); k.mark(R, 'GEWEHR 5,56 MM', 'r', 0.0225, Y(-0.3), Z(35), 0.0034);
  }
  // Verschlussträger im Auswurffenster
  const bolt = k.part('bolt', 0.0222, Y(0.4), Z(60.8)); k.loft(bolt, 'stain2', [{ s: -0.012, a0: -0.009, a1: 0.008, w: 0.0022, rt: 0.0016 }, { s: 0.034, a0: -0.009, a1: 0.008, w: 0.0022, rt: 0.0016 }]);
  if (k.d) k.box(bolt, 'dark', 0.0006, 0.0034, 0.02, 0.0022, 0.0005, 0.008);
  const mag = k.part('mag', 0, Y(-8.4), Z(55.2)); if (!magazin(k, mag, 'bu', by - Y(-8.4), -0.43 - Z(55.2))) { F(mag, 'smoke', 'mag', 0, Y(-8.4), Z(55.2)); F(mag, 'blk', 'magbase', 0, Y(-8.4), Z(55.2)); }
  k.anchor('grip', 0, Y(-10.5), Z(43.2));
  k.anchor('fore', 0, Y(-8.6), Z(19.6)); R.userData.foreKind = 'griff';
  k.muzzle(0, by, -0.43);
  R.userData.mounts = {
    top: { y: railTop, z0: Z(22.8), z1: Z(50.2), zr: Z(46.6) },
    muzzle: { y: by, z: Z(4.6), r: 0.0086, cal: '556' },
    side: { x: 0.021 + 0.0025 + 0.00575, y: Y(2.4), z0: Z(22.4), z1: Z(30.4) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.031, Y(0.2), Z(63));
  R.userData.magWell = new THREE.Vector3(0, Y(-8.4), Z(55.2));
}
