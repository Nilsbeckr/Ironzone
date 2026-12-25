import * as THREE from 'three';
import { buis, magazin } from './attach.js';

// Fünf weitere Waffen, von Hand nach 3D-Modellen (Sketchfab, nur im Betrachter angesehen) und Seitenfotos (Wikimedia Commons) nachgebaut; Vorlagen und
// Lizenzen stehen in den Formdateien tools/formen/{polymer,pdw,leise,autoflinte,minigun}.mjs. Ohne Logos und Markennamen.

function railAt(k, p, len, x, y, z, rz, key) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.z = rz; p.add(g); k.rail(g, len, 0, 0, 0, key); return g; }

/** Leichtes Sturmgewehr (5,56 mm) mit Kunststoffgehäuse und Schienengriff. Laufachse y = 0.076, Mündung z = -0.537. */
export function buildPolymer(k) {
  const R = k.root, by = 0.076, z0 = -0.537, Z = (d) => z0 + d / 1000, Y = (h) => by + h / 1000, railTop = Y(51.6) + 0.00825, SY = railTop + 0.031;
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'polymer', part, -px, by - py, z0 - pz);
  if (!k.att.muzzle) { F(R, 'gun', 'flash'); k.cyl(R, 'dark', 0.0034, 0.001, 0, by, Z(35), 14); }
  F(R, 'gun', 'barrel'); F(R, 'stain2', 'gas'); F(R, 'olive', 'guard'); F(R, 'gun', 'bolts');
  F(R, 'polym', 'body'); F(R, 'dark', 'boden'); F(R, 'dark', 'kern'); F(R, 'polym', 'carry'); F(R, 'polym', 'lower'); F(R, 'polstip', 'stip'); F(R, 'blk', 'safety'); F(R, 'blk', 'hold');
  k.rail(R, Z(588) - Z(350), 0, Y(51.6) + 0.0025, (Z(350) + Z(588)) / 2, 'anod');
  railAt(k, R, Z(256) - Z(130), 0, Y(-32.6) - 0.0025, (Z(130) + Z(256)) / 2, Math.PI, 'anod');
  railAt(k, R, Z(214) - Z(146), 0.0232, Y(-4), (Z(146) + Z(214)) / 2, -Math.PI / 2, 'anod');
  buis(k, R, Z(576), Z(362), railTop, SY, !k.att.optic, 'anod');
  const bolt = k.part('bolt', 0.0152, Y(4.6), Z(445)); F(bolt, 'stain2', 'bolt', 0.0152, Y(4.6), Z(445));
  const ch = k.part('charge', -0.012, Y(33), Z(412)); F(ch, 'blk', 'charge', -0.012, Y(33), Z(412));
  const t = k.part('trigger', 0, Y(-38), Z(525)); F(t, 'blk', 'trigger', 0, Y(-38), Z(525));
  const mag = k.part('mag', 0, Y(-60), Z(430)); if (!magazin(k, mag, 'po', by - Y(-60), z0 - Z(430))) { F(mag, 'smoke', 'mag', 0, Y(-60), Z(430)); F(mag, 'patr', 'rounds', 0, Y(-60), Z(430)); F(mag, 'blk', 'magbase', 0, Y(-60), Z(430)); }
  F(R, 'olive', 'stock'); F(R, 'rubber2', 'pad');
  if (k.d) {
    for (const [s, y, c] of [['S', -15.6, 'white'], ['E', -18.6, 'red'], ['F', -37.6, 'red']]) for (const w of ['l', 'r']) k.mark(R, s, w, (w === 'l' ? -1 : 1) * 0.0212, Y(y), Z(s === 'F' ? 556 : s === 'E' ? 545 : 551), 0.0036, c);
    k.mark(R, 'GEWEHR 5,56 MM', 'l', -0.02112, Y(-6), Z(452), 0.0036, 'light'); k.mark(R, 'NR. 36 1174', 'l', -0.02112, Y(-11.4), Z(452), 0.003, 'light');
    k.cyl(R, 'gun', 0.0022, 0.05, 0.0182, Y(-2), Z(612.4), 14, 0.0022, 'y'); k.ring(R, 'steel', 0.0078, 0.0015, -0.0262, Y(-14), Z(122), 'x');
  }
  k.anchor('grip', 0, -0.028, 0.055); k.anchor('fore', 0, Y(-34) - 0.002, Z(262)); k.muzzle(0, by, z0);
  R.userData.mounts = {
    top: { y: railTop, z0: Z(350), z1: Z(588), zr: Z(560) }, muzzle: { y: by, z: Z(46), r: 0.0082, cal: '556' },
    under: { y: Y(-32.6) - 0.0025 - 0.00575, z0: Z(130), z1: Z(256), zGrip: Z(222), len: 0.2 }, side: { x: 0.0232 + 0.00575, y: Y(-4), z0: Z(146), z1: Z(214) },
  };
  R.userData.sightY = SY; R.userData.hebelL = true;
  R.userData.ejectPort = new THREE.Vector3(0.021, Y(4), Z(452)); R.userData.magWell = new THREE.Vector3(0, Y(-60), Z(430));
}

/** Nahverteidigungswaffe (5,7 mm): Magazin liegt quer oben auf, Hülsen fallen nach unten, linke Hand am Vordergriff. Laufachse y = 0.055, Mündung z = -0.225. */
export function buildPDW(k) {
  const R = k.root, by = 0.055, z0 = -0.225, Z = (d) => z0 + d / 1000, Y = (h) => by + h / 1000, railTop = Y(79.6) + 0.00825, SY = railTop + 0.031;
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'pdw', part, -px, by - py, z0 - pz);
  if (!k.att.muzzle) { F(R, 'gun', 'flash'); k.cyl(R, 'dark', 0.003, 0.001, 0, by, Z(26), 14); }
  F(R, 'anod', 'upper'); F(R, 'dark', 'inner'); F(R, 'stain2', 'rod'); F(R, 'polym', 'stock'); F(R, 'gun', 'screws'); F(R, 'rubber2', 'pad'); F(R, 'blk', 'select'); F(R, 'blk', 'release');
  k.rail(R, Z(200) - Z(50), 0, Y(79.6) + 0.0025, (Z(50) + Z(200)) / 2, 'anod');
  for (const sx of [-1, 1]) railAt(k, R, Z(158) - Z(88), sx * 0.0188, Y(62), (Z(88) + Z(158)) / 2, -sx * (Math.PI / 2 - 0.3), 'anod');
  buis(k, R, Z(190), Z(60), railTop, SY, !k.att.optic, 'anod');
  const ch = k.part('charge', -0.0256, Y(-5), Z(88)); F(ch, 'blk', 'charge', -0.0256, Y(-5), Z(88));
  const t = k.part('trigger', 0, Y(-18), Z(176)); F(t, 'blk', 'trigger', 0, Y(-18), Z(176));
  const mag = k.part('mag', 0, Y(26), Z(215)); F(mag, 'bernst', 'mag', 0, Y(26), Z(215)); F(mag, 'patr', 'rounds', 0, Y(26), Z(215));
  if (k.d) { k.mark(R, 'KAL. 5,7 MM', 'l', -0.02545, Y(-3), Z(262), 0.0034, 'light'); k.mark(R, 'NR. 90 2216', 'l', -0.02545, Y(-8.4), Z(262), 0.0028, 'light'); for (const [s, a] of [['S', -0.7], ['1', 0], ['A', 0.7]]) k.mark(R, s, 'l', -0.0195, Y(-48), Z(168 + a * 12), 0.0028, s === 'S' ? 'white' : 'red'); }
  k.anchor('grip', 0, Y(-55), Z(210)); k.anchor('fore', 0, Y(-64), Z(108)); R.userData.foreKind = 'griff'; k.muzzle(0, by, z0);
  R.userData.mounts = { top: { y: railTop, z0: Z(50), z1: Z(200), zr: Z(176) }, muzzle: { y: by, z: Z(43), r: 0.0088, cal: '9' }, side: { x: 0.0188 + 0.0055, y: Y(63.7), z0: Z(88), z1: Z(158) } };
  R.userData.sightY = SY; R.userData.hebelL = true; R.userData.lader = 'oben';
  R.userData.ejectPort = new THREE.Vector3(0, Y(-82), Z(350)); R.userData.magWell = new THREE.Vector3(0, Y(26), Z(215));
}

/** Sechsläufiges Maschinengewehr im Handbetrieb: Läufe drehen als eigenes Teil „rohre“, Gurtkasten mit Blechkanal ist das Magazin. Drehachse y = 0.012, Mündung z = -0.812. */
export function buildMinigun(k) {
  const R = k.root, by = 0.012, z0 = -0.812, Z = (d) => z0 + d / 1000, Y = (h) => by + h / 1000;
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'minigun', part, -px, by - py, z0 - pz);
  const dr = k.part('rohre', 0, by, Z(283));
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.form(dr, 'gun', 'minigun', 'barrel', 0.0265 * Math.cos(a), 0.0265 * Math.sin(a), z0 - Z(283)); if (k.d) k.cyl(dr, 'dark', 0.0036, 0.001, 0.0265 * Math.cos(a), 0.0265 * Math.sin(a), Z(39) - Z(283), 12); }
  F(dr, 'stain2', 'discs', 0, by, Z(283)); F(dr, 'stain', 'clamp', 0, by, Z(283)); F(dr, 'dark', 'shaft', 0, by, Z(283)); F(dr, 'gun', 'rotor', 0, by, Z(283));
  F(R, 'gun', 'body'); F(R, 'stain2', 'feeder'); F(R, 'dark', 'motor'); F(R, 'blk', 'jbox'); F(R, 'blk', 'frame'); F(R, 'rubber2', 'bar'); F(R, 'blk', 'plate'); F(R, 'blk', 'yoke');
  F(R, 'blk', 'grip'); F(R, 'stip', 'stip'); F(R, 'steel', 'gscrew'); F(R, 'warn', 'button'); F(R, 'rubber', 'cable'); F(R, 'brass', 'plugs');
  const t = k.part('trigger', 0, Y(2), Z(842)); F(t, 'blk', 'trigger', 0, Y(2), Z(842));
  const mag = k.part('mag', 0, Y(-146), Z(693)); F(mag, 'od', 'box', 0, Y(-146), Z(693)); F(mag, 'steel', 'bow', 0, Y(-146), Z(693)); F(mag, 'stain2', 'chute', 0, Y(-146), Z(693));
  if (k.d) {
    k.mark(mag, '300 PATRONEN 7,62 MM', 'r', 0.0697, 0.005, 0, 0.0082, 'light'); k.mark(mag, 'GEGURTET  4 + 1 LEUCHTSPUR', 'r', 0.0697, -0.01, 0, 0.0056, 'light');
    k.mark(R, '28 V', 'r', 0.1042, Y(-9), Z(712), 0.007, 'light');
  }
  k.anchor('grip', 0, Y(-40), Z(871)); k.anchor('fore', 0, Y(121), Z(519)); R.userData.foreKind = 'trag'; k.muzzle(0, by, z0);
  R.userData.mounts = {}; R.userData.sightX = -0.135; R.userData.sightY = 0.262; R.userData.lader = 'kasten';
  R.userData.ejectPort = new THREE.Vector3(0.045, Y(-62), Z(690)); R.userData.magWell = new THREE.Vector3(0, Y(-146), Z(693));
}

/** Schalldämpfergewehr (9×39 mm): Lauf sitzt fast ganz im Schalldämpfer, Klappschaft aus Stahlrohr. Laufachse y = 0.044, Mündung z = -0.517. */
export function buildLeise(k) {
  const R = k.root, by = 0.044, z0 = -0.517, Z = (d) => z0 + d / 1000, Y = (h) => by + h / 1000;
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'leise', part, -px, by - py, z0 - pz);
  F(R, 'gun', 'supp'); k.lathe(R, 'stip', [[0.0196, Z(47.6)], [0.02035, Z(48)], [0.02035, Z(193)], [0.0196, Z(193.4)]], 0, by, 48); k.cyl(R, 'dark', 0.0062, 0.001, 0, by, Z(58), 16);
  F(R, 'gun', 'front'); F(R, 'gun', 'post'); F(R, 'gun', 'rear'); F(R, 'gun', 'leaf'); F(R, 'pflaume', 'guard'); F(R, 'gun', 'ring');
  F(R, 'park', 'receiver'); F(R, 'gun', 'cover'); F(R, 'gun', 'safety'); F(R, 'park', 'trigguard'); F(R, 'gun', 'release'); F(R, 'stain2', 'trigger'); F(R, 'gun', 'select');
  F(R, 'pflaume', 'grip'); F(R, 'pflstip', 'stip');
  const bolt = k.part('bolt', 0.0152, Y(9), Z(440)); F(bolt, 'stain2', 'bolt', 0.0152, Y(9), Z(440));
  const stock = k.part('stock'); F(stock, 'gun', 'hinge'); F(stock, 'gun', 'stock'); F(stock, 'blk', 'butt');
  const mag = k.part('mag', 0, Y(-44), Z(438)); F(mag, 'blk', 'mag', 0, Y(-44), Z(438)); F(mag, 'blk', 'magbase', 0, Y(-44), Z(438)); F(mag, 'patr', 'rounds', 0, Y(-44), Z(438));
  if (k.d) {
    k.mark(R, 'NR. 0541 S', 'l', -0.01575, Y(-7), Z(500), 0.0042); k.mark(R, 'KAL. 9x39', 'l', -0.01575, Y(4), Z(500), 0.0032); k.mark(R, 'AB', 'r', 0.0157, Y(-15), Z(474), 0.003, 'light');
    for (const [d, y] of [[508, -10], [566, -24]]) k.pin(R, 0.0022, 0, Y(y), Z(d), 'gun', 0.0318);
    k.loftProfile(R, 'park', [[Z(478), Y(-2)], [Z(478), Y(9)], [Z(560), Y(9)], [Z(560), Y(-2)]], { w: 0.0016, rt: 0.0012, rb: 0.0012, c: -0.0170 }); for (const d of [486, 519, 552]) k.cyl(R, 'gun', 0.0022, 0.0006, -0.0187, Y(3.5), Z(d), 14, 0.0022, 'x');
  }
  k.anchor('grip', 0, Y(-72), Z(573)); k.anchor('fore', 0, Y(-28) - 0.002, Z(368)); k.muzzle(0, by, z0);
  R.userData.mounts = { top: { kind: 'side', y: Y(36) + 0.0245, z0: Z(438), z1: Z(552), zr: Z(550) } };
  R.userData.sightY = Y(34.6); R.userData.ejectPort = new THREE.Vector3(0.017, Y(10), Z(470)); R.userData.magWell = new THREE.Vector3(0, Y(-44), Z(438));
}

/** Automatische Flinte (Kaliber 12) mit Trommel: Kunststoffgehäuse aus zwei Schalen, hohe Blechvisiere. Laufachse y = 0.072, Mündung z = -0.62. */
export function buildAutoflinte(k) {
  const R = k.root, by = 0.072, z0 = -0.62, Z = (d) => z0 + d / 1000, Y = (h) => by + h / 1000;
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'autoflinte', part, -px, by - py, z0 - pz);
  F(R, 'gun', 'barrel'); k.cyl(R, 'dark', 0.0091, 0.001, 0, by, Z(58), 20); F(R, 'steel', 'bolts'); F(R, 'polym', 'body'); F(R, 'gun', 'screws'); F(R, 'polstip', 'fore'); F(R, 'rubber2', 'pad'); F(R, 'gun', 'loop');
  F(R, 'park', 'frame'); F(R, 'polym', 'grip'); F(R, 'polstip', 'stip'); F(R, 'steel', 'guard'); F(R, 'steel', 'wire');
  if (!k.att.optic) { F(R, 'park', 'rear'); F(R, 'gun', 'aper'); F(R, 'park', 'front'); F(R, 'gun', 'post'); }
  else k.rail(R, Z(700) - Z(560), 0, Y(57) + 0.0025, (Z(560) + Z(700)) / 2, 'anod');
  const bolt = k.part('bolt', 0.012, Y(8), Z(530)); F(bolt, 'stain2', 'bolt', 0.012, Y(8), Z(530));
  const ch = k.part('charge', 0, Y(74), Z(445)); F(ch, 'gun', 'charge', 0, Y(74), Z(445));
  const t = k.part('trigger', 0, Y(-52), Z(612)); F(t, 'stain2', 'trigger', 0, Y(-52), Z(612));
  const mag = k.part('mag', 0, Y(-60), Z(520)); F(mag, 'blk', 'mag', 0, Y(-60), Z(520)); F(mag, 'gun', 'mscrew', 0, Y(-60), Z(520)); F(mag, 'huelse', 'shell', 0, Y(-60), Z(520)); F(mag, 'brass', 'brass', 0, Y(-60), Z(520));
  if (k.d) {
    k.mark(R, 'KALIBER 12 / 70', 'l', -0.0310, Y(26), Z(590), 0.0052, 'light'); k.mark(R, 'NR. 12 0733', 'l', -0.0310, Y(17), Z(590), 0.0042, 'light');
    k.mark(mag, '20 SCHUSS', 'h', 0, Y(-132) - Y(-60) - 0.034, Z(566.4) - Z(520), 0.0058, 'light');
  }
  k.anchor('grip', 0, -0.03, Z(676)); k.anchor('fore', 0, Y(-25) - 0.002, Z(350)); k.muzzle(0, by, z0);
  R.userData.mounts = { top: { y: Y(57) + 0.00825, z0: Z(560), z1: Z(700), zr: Z(690) } };
  R.userData.sightY = Y(116); R.userData.hebelL = true;
  R.userData.ejectPort = new THREE.Vector3(0.03, Y(20), Z(530)); R.userData.magWell = new THREE.Vector3(0, Y(-60), Z(520));
}
