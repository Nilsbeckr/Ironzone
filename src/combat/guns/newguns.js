import * as THREE from 'three';
import { basic } from './kit.js';
import { buis } from './attach.js';

// Schwere Pistole .50, Reihenfeuerpistole 9 mm und Modulgewehr 7,62 mm. Die großen Körper kommen aus tools/formen (schwer, reihen, modul), die Kleinteile entstehen hier.
// Vorlagen und Lizenzen: tools/formen/QUELLEN.md

function railAt(k, p, len, x, y, z, rz, key) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.z = rz; p.add(g); k.rail(g, len, 0, 0, 0, key); return g; }

/** Schwere Pistole (.50) aus tools/formen/schwer.mjs, nach einem Seitenfoto vermessen (Wikimedia Commons, siehe dort). Laufachse y = 0.058, Mündung z = -0.2085.
 *  Der Lauf steht fest auf dem Rahmen, nur der Schlitten mit seinen langen Armen läuft zurück. */
export function buildHeavyPistol(k) {
  const R = k.root, by = 0.058, z0 = -0.2085, Z = (mm) => z0 + mm / 1000, Y = (mm) => by + mm / 1000, SY = Y(22.5);
  const F = (p, key, part, py = 0, pz = 0) => k.form(p, key, 'schwer', part, 0, by - py, z0 - pz);
  F(R, 'polier', 'block'); F(R, 'nitride', 'front'); F(R, 'polier2', 'frame'); F(R, 'polym', 'panels'); F(R, 'leder2', 'stip'); F(R, 'polym', 'knopf');
  k.cyl(R, 'dark', 0.0064, 0.001, 0, by, Z(56), 18);
  F(R, 'polier', 'stop'); F(R, 'polier', 'takedown'); F(R, 'polier', 'release');
  const sl = k.part('slide', 0, 0, 0); F(sl, 'polier', 'slide'); F(sl, 'stain2', 'boltc'); F(sl, 'polier', 'safety'); F(sl, 'nitride', 'screw'); F(sl, 'nitride', 'rear');
  if (k.d) {
    const dot = k.mesh(R, new THREE.CircleGeometry(0.0009, 16), basic(0xff4a2a, 1.6)); dot.position.set(0, SY - 0.0018, Z(20.45)); dot.rotation.x = -0.9;
    for (const sx of [-1, 1]) { const dt = k.mesh(sl, new THREE.CircleGeometry(0.00085, 14), basic(0xf4f4ea, 1.15)); dt.position.set(sx * 0.0048, SY - 0.0024, Z(222.4)); k.pin(R, 0.0013, 0, Y(-20.4), Z(165.4), 'stain2', 0.0262); }
    for (const [s, x] of [['r', 0.01373], ['l', -0.01373]]) { k.mark(sl, 'SCHWERE PISTOLE', s, x, Y(-4.6), Z(108), 0.0034); k.mark(sl, 'KAL. .50', s, x, Y(-8.6), Z(108), 0.0028); }
    k.mark(R, 'NR. 50 4471', 'r', 0.01364, Y(-17.4), Z(192), 0.0032); k.mark(R, 'NR. 50 4471', 'l', -0.01364, Y(-17.4), Z(192), 0.0032);
  }
  const hm = k.part('hammer', 0, Y(-10), Z(243)); F(hm, 'polier2', 'hammer', Y(-10), Z(243));
  const t = k.part('trigger', 0, Y(-26), Z(165)); F(t, 'polier', 'trigger', Y(-26), Z(165));
  const mag = k.part('mag', 0, Y(-120), Z(222)); F(mag, 'polier2', 'magbase', Y(-120), Z(222)); F(mag, 'stain2', 'mag', Y(-120), Z(222));
  k.anchor('grip', 0, Y(-87), Z(230));
  k.anchor('fore', -0.012, Y(-99), Z(215));
  k.muzzle(0, by, z0);
  if (k.att.muzzle) { k.cyl(R, 'stain', 0.0092, 0.014, 0, by, z0 - 0.0068, 20); if (k.d) for (let i = 0; i < 6; i++) k.ring(R, 'dark', 0.0091, 0.0004, 0, by, z0 - 0.002 - i * 0.0018); }
  R.userData.mounts = {
    top: { y: Y(15), z0: Z(70), z1: Z(140) },
    muzzle: { y: by, z: z0 - 0.014, r: 0.0092, cal: '9' },
    side: { under: true, x: 0, y: Y(-27), z0: Z(30), z1: Z(100) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.0128, Y(14), Z(172));
  R.userData.magWell = new THREE.Vector3(0, Y(-120), Z(222));
}

/** Reihenfeuerpistole (9 mm) aus tools/formen/reihen.mjs, nach Seitenfotos vermessen (Wikimedia Commons, siehe dort), mit eigenem 33-Schuss-Magazin.
 *  Laufachse y = 0.054, Schlittenvorderkante z = -0.16. */
export function buildAutoPistol(k) {
  const R = k.root, by = 0.054, z0 = -0.16, Z = (d) => z0 + d / 100, Y = (h) => by + (h - 4.85) / 100, SY = Y(6.55);
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'reihen', part, -px, by - py, z0 - pz);
  const sl = k.part('slide', 0, 0, 0);
  F(sl, 'park', 'slide'); F(sl, 'stain2', 'barrel'); F(sl, 'stain2', 'tube'); F(sl, 'gun', 'extractor'); F(sl, 'blk', 'plate'); F(sl, 'gun', 'selector'); F(sl, 'blk', 'front'); F(sl, 'blk', 'rear');
  k.cyl(sl, 'dark', 0.0045, 0.001, 0, by, Z(0.9), 16); k.cyl(sl, 'blk', 0.0032, 0.004, 0, by - 0.013, Z(0.4), 14);
  F(R, 'polym', 'frame'); F(R, 'polstip', 'stip'); F(R, 'gun', 'pins'); F(R, 'nitride', 'stop'); F(R, 'nitride', 'lock'); F(R, 'blk', 'release');
  if (k.d) {
    const dot = k.mesh(sl, new THREE.CircleGeometry(0.00105, 16), basic(0x7dff72, 1.6)); dot.position.set(0, SY - 0.0018, Z(1.24) + 0.0001);
    k.uband(sl, 'white', SY, 0.0022, 0.0029, 0.0007, 0.0004, Z(17.64) + 0.0003);
    k.mark(sl, 'RP 9', 'r', 0.0128, Y(4.35), Z(8.6), 0.0034); k.mark(sl, 'NR. 33 2207', 'r', 0.0128, Y(5.15), Z(12.4), 0.0022); k.mark(sl, 'RP 9  KAL. 9 MM', 'l', -0.0128, Y(4.6), Z(8.6), 0.0034);
    k.mark(sl, 'A', 'l', -0.0128, Y(5.5), Z(15.9), 0.002, 'red'); k.mark(sl, 'E', 'l', -0.0128, Y(4.0), Z(15.9), 0.002, 'white');
  }
  const t = k.part('trigger', 0, Y(2.25), Z(11.2)); F(t, 'blk', 'trigger', 0, Y(2.25), Z(11.2)); F(t, 'blk', 'blade', 0, Y(2.25), Z(11.2));
  // Verlängertes Magazin (33 Schuss) mit Sichtlöchern und Bodenplatte
  const mag = k.part('mag', 0, Y(-7.3), Z(17)); F(mag, 'blk', 'mag', 0, Y(-7.3), Z(17)); F(mag, 'blk', 'magbase', 0, Y(-7.3), Z(17)); F(mag, 'nitride', 'maginner', 0, Y(-7.3), Z(17));
  k.anchor('grip', 0, -0.026, 0.006);
  k.anchor('fore', -0.012, -0.036, 0.0);
  k.muzzle(0, by, Z(-0.17));
  R.userData.mounts = {
    top: { p: sl, kind: 'slide', y: Y(6.15), z0: Z(14.4) - 0.03, z1: Z(14.4) + 0.02 },
    side: { under: true, x: 0, y: Y(2.2) - 0.0026, z0: Z(1.2), z1: Z(6.4) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.0128, Y(5.6), Z(9.4));
  R.userData.magWell = new THREE.Vector3(0, Y(-7.3), Z(17));
}

/** Modulgewehr (7,62 mm) aus tools/formen/modul.mjs: Umrisse nach Foto vermessen, Einzelheiten nach dem Modell „SCAR L“ von Daniel Abeleira
 *  (Sketchfab, CC BY 4.0). Laufachse y = 0.075, Mündung z = -0.64 (Lage wie beim Kampfgewehr, gleiche Griffstelle). */
export function buildModular(k) {
  const R = k.root, by = 0.075, z0 = -0.64, Z = (d) => z0 + d / 100, Y = (h) => by + h / 100, uw = 0.021, railTop = Y(2.8) + 0.00825, SY = railTop + 0.034;
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'modul', part, -px, by - py, z0 - pz);
  if (!k.att.muzzle) { F(R, 'gun', 'flash'); k.cyl(R, 'dark', 0.0046, 0.001, 0, by, Z(3.7), 14); }
  F(R, 'gun', 'barrel'); F(R, 'gun', 'gas'); F(R, 'stain2', 'reg');
  // Obergehäuse mit Schienen rundum
  F(R, 'fde', 'upper'); F(R, 'stain2', 'boltc');
  k.rail(R, Z(73.2) - Z(16.2), 0, Y(2.8) + 0.0025, (Z(16.2) + Z(73.2)) / 2, 'fde');
  railAt(k, R, Z(31.0) - Z(16.4), 0, Y(-2.4) - 0.0025, (Z(16.4) + Z(31.0)) / 2, Math.PI, 'fde');
  for (const sx of [-1, 1]) railAt(k, R, Z(29.6) - Z(17.2), sx * (uw + 0.0025), Y(0.0), (Z(17.2) + Z(29.6)) / 2, -sx * Math.PI / 2, 'fde');
  const ch = k.part('charge', -uw - 0.0006, Y(1.9), Z(31.6)); F(ch, 'blk', 'charge', -uw - 0.0006, Y(1.9), Z(31.6));
  buis(k, R, Z(72.0), Z(17.6), railTop, SY, !k.att.optic, 'anod');
  // Untergehäuse, Bedienteile, Griff
  F(R, 'fde2', 'lower'); F(R, 'blk', 'release'); F(R, 'blk', 'safety'); F(R, 'gun', 'hold'); F(R, 'blk', 'grip'); F(R, 'stip', 'stip');
  const t = k.part('trigger', 0, Y(-5.1), Z(60.8)); F(t, 'gun', 'trigger', 0, Y(-5.1), Z(60.8));
  if (k.d) {
    for (const sx of [-1, 1]) {
      k.cyl(R, 'dark', 0.0011, 0.0006, sx * 0.0166, Y(1.75), Z(12.0), 8, 0.0011);
      for (const [d, h, r] of [[46.1, -3.3, 0.0021], [72.9, -3.3, 0.0021], [62.8, -3.5, 0.0021]]) k.cyl(R, 'steel', r, 0.0012, sx * (d < 57 ? 0.0202 : 0.0194), Y(h), Z(d), 14, r, 'x');
      for (const d of [17.8, 29.0]) k.cyl(R, 'gun', 0.0026, 0.0012, sx * (uw + 0.0083), Y(0), Z(d), 6, 0.0026, 'x');   // Schrauben der Seitenschienen
      k.mark(R, 'S', 'l', -0.0202, Y(-2.7), Z(66.4), 0.0032, 'white'); k.mark(R, 'F', 'l', -0.0202, Y(-4.4), Z(67.2), 0.0032, 'red');
    }
    k.ring(R, 'steel', 0.0068, 0.0014, 0, Y(-2.4), Z(14.0), 'x');
    k.mark(R, 'MODULGEWEHR', 'l', -0.02115, Y(0.55), Z(39.4), 0.0034, 'light'); k.mark(R, 'KAL. 7,62 MM', 'l', -0.02115, Y(0.0), Z(39.4), 0.0028, 'light'); k.mark(R, 'NR. 17 0482', 'l', -0.02115, Y(-0.5), Z(39.4), 0.0028, 'light');
  }
  const mag = k.part('mag', 0, Y(-2.4), Z(51.6)); F(mag, 'gun', 'mag', 0, Y(-2.4), Z(51.6));
  // Klapp-Teleskopschaft
  const stock = k.part('stock'); F(stock, 'blk', 'hinge'); F(stock, 'fde2', 'stock'); F(stock, 'fde2', 'butt'); F(stock, 'rubber2', 'pad');
  if (k.d) { k.cyl(stock, 'steel', 0.0026, 0.051, 0.0206, Y(-0.6), Z(75.4), 14, 0.0026, 'y'); for (const sx of [-1, 1]) { k.cyl(stock, 'gun', 0.0046, 0.0012, sx * 0.0178, Y(-3.0), Z(95.8), 18, 0.0046, 'x'); k.cyl(stock, 'dark', 0.003, 0.0004, sx * 0.0185, Y(-3.0), Z(95.8), 14, 0.003, 'x'); } }
  k.anchor('grip', 0, -0.022, 0.056);
  k.anchor('fore', -0.01, Y(-2.4) - 0.0085, Z(29.6));
  k.muzzle(0, by, z0);
  R.userData.mounts = {
    top: { y: railTop, z0: Z(36.0), z1: Z(70.2), zr: Z(68.2) },
    muzzle: { y: by, z: Z(5.4), r: 0.0088, cal: '762' },
    under: { y: Y(-2.4) - 0.0025 - 0.00575, z0: Z(16.6), z1: Z(31.0), zGrip: Z(24.5), len: 0.2 },
    side: { x: uw + 0.0025 + 0.00575, y: Y(0.0), z0: Z(17.6), z1: Z(29.2) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(uw, Y(0.6), Z(51.0));
  R.userData.magWell = new THREE.Vector3(0, Y(-2.4), Z(51.6));
}
