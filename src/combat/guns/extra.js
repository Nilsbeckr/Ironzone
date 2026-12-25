import * as THREE from 'three';
import { magazin } from './attach.js';

/** Sturmgewehr 39 (AKM-Bauart, 880 mm): verschmolzene Körper aus tools/formen/akm.mjs (Umrisse nach Fotos vermessen, Einzelheiten nach dem
 *  Modell „AK-47“ von SpatialNeglect, Sketchfab, nur angesehen; Lizenzen: tools/formen/QUELLEN.md), dazu Lauf, Putzstock und Kleinteile. Laufachse y = 0.075, Mündung z = -0.545. */
export function buildAK(k) {
  const R = k.root, by = 0.075, z0 = -0.545, Z = (mm) => z0 + mm / 1000, Y = (mm) => by + mm / 1000, SY = Y(48.2);   // Visierlinie = Oberkante Kimme = Kornspitze
  const F = (p, key, part, py = 0, pz = 0) => k.form(p, key, 'akm', part, 0, by - py, z0 - pz);
  // Lauf, Mündungsbremse (sonst Gewindeansatz), Kornträger, Putzstock
  k.lathe(R, 'gun', [[0, Z(30)], [0.0068, Z(30)], [0.0068, Z(162)], [0.0076, Z(164)], [0.0076, Z(400)], [0, Z(400)]], 0, by, 22);
  if (!k.att.muzzle) { F(R, 'gun', 'muzzle'); k.cyl(R, 'dark', 0.0046, 0.001, 0, by, Z(24), 14); }
  else k.lathe(R, 'gun', [[0.0045, Z(20.5)], [0.0064, Z(20.5)], [0.0068, Z(21.2)], [0.0068, Z(33)]], 0, by, 20);
  F(R, 'gun', 'front'); F(R, 'gun', 'post');
  k.lathe(R, 'steel', [[0, Z(52)], [0.0016, Z(52.2)], [0.0029, Z(54)], [0.0029, Z(60)], [0.0021, Z(62)], [0.0021, Z(236)], [0, Z(236)]], 0, Y(-13), 12);
  // Gasblock, Gasrohr, Handschutz
  F(R, 'gun', 'gas'); F(R, 'gun', 'tube'); F(R, 'gun', 'cap'); F(R, 'wood', 'woodu'); F(R, 'wood', 'woodl');
  // Visierfuß mit Klappe und Schieber
  F(R, 'gun', 'rear'); F(R, 'gun', 'leaf'); F(R, 'gun', 'slider');
  // Gehäuse, Deckel, Verschlussträger, Sicherung, Abzugsgruppe
  F(R, 'park', 'receiver'); F(R, 'gun', 'cover');
  const bolt = k.part('bolt', 0.0152, 0.0925, -0.112); k.form(bolt, 'stain2', 'akm', 'carrier', -0.0152, by - 0.0925, z0 + 0.112);
  F(R, 'park', 'safety'); F(R, 'park', 'trigguard'); F(R, 'stain2', 'trigger');
  if (k.d) {
    for (const y of [4, -20]) k.pin(R, 0.0024, 0, Y(y), Z(y > 0 ? 400 : 399), 'gun', 0.0332);
    for (const [d, y] of [[532, 3], [556, 1]]) { k.pin(R, 0.0024, 0, Y(y - 12), Z(d), 'gun', 0.0322); }
    k.mark(R, 'KAL. 7,62x39', 'l', -0.01645, Y(13.5), Z(409), 0.0024); k.mark(R, 'NR. ZK 4471', 'l', -0.0158, Y(-22), Z(470), 0.003); k.mark(R, '1968', 'l', -0.0158, Y(-27.4), Z(470), 0.0026);
    k.mark(R, 'AB', 'r', 0.0158, Y(-1), Z(492), 0.003, 'light'); k.mark(R, 'OD', 'r', 0.0158, Y(-13), Z(492), 0.003, 'light');
    for (let i = 0; i < 8; i++) k.mark(R, String(i + 1), 'o', 0, Y(43.24), Z(361.5 + i * 5.4), 0.0024, 'light', 0, Math.PI);
    // Riemenbügel am Gasblock links, Seitenschiene für die Optikmontage
    const sw = new THREE.Group(); sw.position.set(-0.0135, Y(-6), Z(146)); sw.rotation.set(0, Math.PI / 2, 0); R.add(sw);
    k.fprof(sw, 'gun', k.rrect(-0.0105, 0.0105, -0.0115, 0.0018, 0.004, 6), 0.0024, 0, 0.0007, [k.rrect(-0.0082, 0.0082, -0.0092, -0.0006, 0.0026, 6).reverse()]);
    k.loftProfile(R, 'park', [[Z(447), Y(-1)], [Z(447), Y(11)], [Z(533), Y(11)], [Z(533), Y(-1)]], { w: 0.0016, rt: 0.0012, rb: 0.0012, c: -0.0172 });
    for (const d of [455, 490, 525]) k.cyl(R, 'gun', 0.0022, 0.0006, -0.0189, Y(5), Z(d), 14, 0.0022, 'x');
    k.cyl(R, 'steel', 0.0034, 0.003, 0, Y(-127.4), Z(620), 16, 0.0034, 'y'); k.box(R, 'dark', 0.0058, 0.0006, 0.0009, 0, Y(-129), Z(620));
  }
  F(R, 'wood', 'grip');
  const stock = k.part('stock');
  F(stock, 'wood', 'stock'); F(stock, 'park', 'butt');
  if (k.d) {
    for (const [y, d] of [[-22, 879.4], [-83, 878.2]]) { k.cyl(stock, 'steel', 0.0036, 0.0012, 0, Y(y), Z(d), 16); k.box(stock, 'dark', 0.0062, 0.0008, 0.0006, 0, Y(y), Z(d) + 0.0005); }
    k.loft(stock, 'park', [{ s: Z(612), a0: Y(22), a1: Y(24.6), w: 0.0072, rt: 0.0008 }, { s: Z(633), a0: Y(17), a1: Y(19.4), w: 0.0072, rt: 0.0008 }, { s: Z(647), a0: Y(4.4), a1: Y(7), w: 0.0062, rt: 0.0008 }], { seg: 2 });   // Beschlag auf dem Hals
    k.screw(stock, -0.019, Y(-48), Z(812), 0.0022, -1, 'steel');
    const sw = new THREE.Group(); sw.position.set(-0.0195, Y(-30), Z(676)); sw.rotation.y = Math.PI / 2; stock.add(sw);
    k.fprof(sw, 'gun', k.rrect(-0.0125, 0.0125, -0.0125, 0.0018, 0.004, 6), 0.0024, 0, 0.0007, [k.rrect(-0.0102, 0.0102, -0.0102, -0.0006, 0.0026, 6).reverse()]); k.box(stock, 'gun', 0.0022, 0.009, 0.017, -0.0152, Y(-30), Z(676));
  }
  const mag = k.part('mag', 0, 0.0395, -0.076);
  if (!magazin(k, mag, 'ak', by - 0.0395, z0 + 0.076)) { F(mag, 'park', 'mag', 0.0395, -0.076); F(mag, 'gun', 'magbase', 0.0395, -0.076); }
  k.anchor('grip', 0, -0.004, 0.063);
  k.anchor('fore', -0.01, 0.049, -0.235);
  k.muzzle(0, by, z0);
  R.userData.mounts = {
    top: { kind: 'side', y: 0.1395, z0: -0.118, z1: -0.004, zr: -0.006 },
    muzzle: { y: by, z: -0.5245, r: 0.0068, cal: '545', ak: true },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.017, 0.0925, -0.07);
  R.userData.magWell = new THREE.Vector3(0, 0.0395, -0.076);
}
