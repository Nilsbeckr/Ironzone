import * as THREE from 'three';
import { magazin } from './attach.js';

// Rollenverschluss-Familie: Kampfgewehr (7,62×51, 1025 mm) und Maschinenpistole (9 mm, Schulterstütze eingeschoben). Verschmolzene Körper aus
// tools/formen/kampf.mjs und mp.mjs (gemeinsame Bauteile in teile.mjs), Umrisse nach Fotos vermessen, Einzelheiten nach Modellen von
// tnnv, wisdom3D und Ulrik Langvandsbråten (Sketchfab, nur angesehen; Lizenzen: tools/formen/QUELLEN.md). Maße der Formen in mm ab Mündung bzw. über der Laufachse.

/** Beschriftung der Sicherung: S weiß, E und F rot, wie auf dem Griffstück */
function feuerwahl(k, x, Y, Z, z, y) {
  for (const sx of [-1, 1]) for (const [t, dz, dy, c] of [['S', -14, 9.5, 'light'], ['E', -21, 2, 'red'], ['F', -20, -8, 'red']]) k.mark(k.root, t, sx < 0 ? 'l' : 'r', sx * x, Y(y + dy), Z(z + dz), 0.0042, c);
}

/** Kampfgewehr: Laufachse y = 0.075, Mündung z = -0.64 */
export function buildBattle(k) {
  const R = k.root, by = 0.075, z0 = -0.64, Z = (mm) => z0 + mm / 1000, Y = (mm) => by + mm / 1000, SY = Y(48);
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'kampf', part, -px, by - py, z0 - pz);
  if (!k.att.muzzle) { F(R, 'gun', 'flash'); k.cyl(R, 'dark', 0.0042, 0.001, 0, by, Z(46), 14); }
  k.lathe(R, 'gun', [[0, Z(40)], [0.0066, Z(40)], [0.0068, Z(55)], [0.0068, Z(440)], [0, Z(440)]], 0, by, 22);
  F(R, 'gun', 'front'); F(R, 'gun', 'tube');
  const ch = k.part('charge', -0.0112, Y(26), Z(190)); F(ch, 'gun', 'charge', -0.0112, Y(26), Z(190));
  F(R, 'hkgreen', 'hand');
  F(R, 'park', 'receiver');
  const bolt = k.part('bolt', 0, Y(16), Z(530)); F(bolt, 'stain2', 'bolt', 0, Y(16), Z(530));
  F(R, 'gun', 'diopter'); F(R, 'stain2', 'drum');
  F(R, 'hkgreen', 'lower'); F(R, 'gun', 'paddle'); F(R, 'gun', 'sel');
  const t = k.part('trigger', 0, Y(-64), Z(614)); F(t, 'gun', 'trigger', 0, Y(-64), Z(614));
  if (k.d) {
    for (const sx of [-1, 1]) for (const [d, h] of [[577.6, -34], [752, -30]]) { k.cyl(R, 'steel', 0.0029, 0.0012, sx * 0.0172, Y(h), Z(d), 16, 0.0029, 'x'); k.cyl(R, 'dark', 0.0013, 0.0004, sx * 0.0179, Y(h), Z(d), 10, 0.0013, 'x'); }
    for (const sx of [-1, 1]) for (const h of [-27, -4]) { k.cyl(R, 'steel', 0.0026, 0.0012, sx * 0.0172, Y(h), Z(774), 14, 0.0026, 'x'); }
    k.cyl(R, 'gun', 0.0046, 0.004, 0.0172, Y(-15.5), Z(570), 18, 0.0046, 'x');                                          // Magazinhalteknopf rechts
    for (const sx of [-1, 1]) for (const h of [10, -12]) k.cyl(R, 'gun', 0.0012, 0.0004, sx * 0.018, Y(h), Z(443.6), 10, 0.0012, 'x');
    feuerwahl(k, 0.01795, Y, Z, 689, -44);
    k.mark(R, 'KAL. 7,62x51', 'l', -0.0169, Y(-15.5), Z(602), 0.0032); k.mark(R, 'KG 20 014 682', 'l', -0.0169, Y(-15.5), Z(660), 0.0032); k.mark(R, '03/84', 'l', -0.0169, Y(-15.5), Z(706), 0.0032);
    const sw = new THREE.Group(); sw.position.set(-0.0135, Y(1), Z(156)); sw.rotation.y = Math.PI / 2; R.add(sw);
    k.fprof(sw, 'gun', k.rrect(-0.0115, 0.0115, -0.0125, 0.0018, 0.004, 6), 0.0026, 0, 0.0007, [k.rrect(-0.009, 0.009, -0.01, -0.0007, 0.0026, 6).reverse()]);
  }
  const mag = k.part('mag', 0, Y(-21), Z(526)); F(mag, 'anod', 'mag', 0, Y(-21), Z(526)); F(mag, 'anod', 'magbase', 0, Y(-21), Z(526));
  const stock = k.part('stock');
  F(stock, 'gun', 'cap'); F(stock, 'hkgreen', 'stock'); F(stock, 'rubber', 'pad');
  if (k.d) {
    for (const sx of [-1, 1]) for (const h of [-22, -72]) { k.cyl(stock, 'steel', 0.0044, 0.0012, sx * 0.0192, Y(h), Z(992), 16, 0.0044, 'x'); k.cyl(stock, 'dark', 0.002, 0.0004, sx * 0.0199, Y(h), Z(992), 6, 0.002, 'x'); }
    k.cyl(stock, 'steel', 0.0021, 0.042, 0, Y(-47), Z(957), 12, 0.0021, 'x');                                            // Steg für den Riemen im Durchbruch
  }
  k.anchor('grip', 0, -0.022, 0.056);
  k.anchor('fore', -0.01, 0.053, -0.33);
  k.muzzle(0, by, z0);
  R.userData.mounts = {
    top: { kind: 'claw', base: Y(36), y: Y(36) + 0.026, z0: Z(452), z1: Z(674), zr: Z(670) },
    muzzle: { y: by, z: -0.586, r: 0.0068, cal: '762' },
    under: { y: Y(-16), z0: Z(126), z1: Z(166), len: 0.2 },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.018, Y(17), Z(535));
  R.userData.magWell = new THREE.Vector3(0, Y(-21), Z(526));
}

/** Maschinenpistole: Laufachse y = 0.07, Mündung z = -0.365 */
export function buildSMG(k) {
  const R = k.root, by = 0.07, z0 = -0.365, Z = (mm) => z0 + mm / 1000, Y = (mm) => by + mm / 1000, SY = Y(56);
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'mp', part, -px, by - py, z0 - pz);
  F(R, 'gun', 'barrel'); k.cyl(R, 'dark', 0.0046, 0.001, 0, by, Z(10), 14);
  k.lathe(R, 'gun', [[0, Z(44)], [0.0076, Z(44)], [0.0076, Z(250)], [0, Z(250)]], 0, by, 22);
  F(R, 'gun', 'front'); F(R, 'gun', 'tube');
  const ch = k.part('charge', -0.0106, Y(29), Z(146)); F(ch, 'gun', 'charge', -0.0106, Y(29), Z(146));
  F(R, 'blk', 'hand'); F(R, 'stip', 'hnarbe');
  F(R, 'gun', 'receiver');
  const bolt = k.part('bolt', 0, Y(21), Z(340)); F(bolt, 'stain2', 'bolt', 0, Y(21), Z(340));
  F(R, 'gun', 'diopter'); F(R, 'stain2', 'drum');
  F(R, 'blk', 'lower'); F(R, 'stip', 'stip'); F(R, 'gun', 'paddle'); F(R, 'gun', 'sel');
  const t = k.part('trigger', 0, Y(-64), Z(350)); F(t, 'gun', 'trigger', 0, Y(-64), Z(350));
  if (k.d) {
    for (const sx of [-1, 1]) for (const [d, h, x] of [[311, -46, 0.0158], [500, -18, 0.0162]]) { k.cyl(R, 'steel', 0.0028, 0.0012, sx * x, Y(h), Z(d), 16, 0.0028, 'x'); k.cyl(R, 'dark', 0.0012, 0.0004, sx * (x + 0.0007), Y(h), Z(d), 10, 0.0012, 'x'); }
    k.cyl(R, 'gun', 0.0047, 0.0185, 0.0075, Y(1), Z(262.5), 18, 0.0047, 'x'); k.cyl(R, 'dark', 0.0018, 0.0004, 0.0169, Y(1), Z(262.5), 10, 0.0018, 'x');
    for (const sx of [-1, 1]) k.cyl(R, 'steel', 0.002, 0.0012, sx * 0.0202, Y(12), Z(239), 12, 0.002, 'x');
    feuerwahl(k, 0.01655, Y, Z, 411, -47);
    k.mark(R, 'KAL. 9 mm x 19', 'l', -0.0155, Y(-12), Z(330), 0.003); k.mark(R, 'MP 62 318 805', 'l', -0.0155, Y(-12), Z(385), 0.003); k.mark(R, '11/97', 'l', -0.0155, Y(-12), Z(430), 0.003);
  }
  const mag = k.part('mag', 0, Y(-32), Z(274)); if (!magazin(k, mag, 'mp', by - Y(-32), z0 - Z(274))) { F(mag, 'gun', 'mag', 0, Y(-32), Z(274)); F(mag, 'gun', 'magbase', 0, Y(-32), Z(274)); }
  const stock = k.part('stock');
  F(stock, 'gun', 'cap'); F(stock, 'stain2', 'rails'); F(stock, 'blk', 'butt'); F(stock, 'rubber', 'pad');
  k.anchor('grip', 0, -0.028, 0.054);
  k.anchor('fore', -0.01, 0.045, -0.215);
  k.muzzle(0, by, z0);
  R.userData.mounts = {
    top: { kind: 'claw', base: Y(42), y: Y(42) + 0.024, z0: Z(258), z1: Z(404), zr: Z(400) },
    muzzle: { y: by, z: Z(0), r: 0.0079, cal: '9' },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.016, Y(20), Z(340));
  R.userData.magWell = new THREE.Vector3(0, Y(-32), Z(274));
}
