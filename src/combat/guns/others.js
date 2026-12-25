import * as THREE from 'three';
import { magazin } from './attach.js';
import { basic } from './kit.js';

// Schrotflinte, Pistole, Revolver und Handgranaten. Die großen Körper kommen aus tools/formen (m870, dienst, revolver, granate), die Kleinteile entstehen hier.
// Vorlagen und Lizenzen: tools/formen/QUELLEN.md

/** Holzmaserung längs durch einen Griff führen (a = Neigung des Griffs nach hinten), feiner als am Schaft */
function maserung(m, a) {
  if (!m?.geometry) return; const g = (m.geometry = m.geometry.clone()), p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); uv[i * 2] = (y * c - z * s) * 1.5 + 0.3; uv[i * 2 + 1] = (z * c + y * s + Math.abs(x) * 0.8 * (1 - Math.abs(n.getX(i)))) * 2 + (x > 0 ? 0.021 : 0); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Schrotflinte nach dem Modell „Remington 870 Police Magnum“ von 8sianDude (Sketchfab, CC BY 4.0), von Hand neu aufgebaut, ohne
 *  Herstellerzeichen: verschmolzene Körper aus tools/formen/m870.mjs, dazu Lauf, Magazinrohr, Verschluss und Kleinteile. Laufachse y = 0.07. */
export function buildShotgun(k) {
  const R = k.root, by = 0.07, z0 = -0.57, Z = (mm) => z0 + mm / 1000, Y = (mm) => by + mm / 1000, SY = Y(16.5), ty = Y(-30.5);
  const F = (p, key, part, py = 0, pz = 0) => k.form(p, key, 'm870', part, 0, by - py, z0 - pz);
  // Lauf mit Bohrung, Rampe mit Korn, Magazinrohr mit Verlängerung (gerändelte Kupplung, Kappe), Schelle mit Riemenbügel
  k.lathe(R, 'park', [[0.0091, Z(22)], [0.0091, Z(0.4)], [0.0096, Z(0)], [0.0103, Z(0)], [0.0108, Z(0.6)], [0.0108, Z(368)]], 0, by, 28);
  k.cyl(R, 'dark', 0.0092, 0.002, 0, by, Z(22), 18);
  F(R, 'park', 'ramp'); if (k.d) k.cyl(R, 'white', 0.0007, 0.0005, 0, Y(15.4), Z(12.9), 12);
  k.lathe(R, 'park', [[0, Z(3)], [0.0094, Z(3)], [0.0112, Z(5)], [0.0123, Z(9)], [0.0123, Z(100)], [0.0138, Z(101)], [0.0138, Z(116)], [0.0128, Z(117.5)], [0.0124, Z(118)], [0.0124, Z(370)]], 0, ty, 26);
  if (k.d) k.knurl(R, 'park', 26, 0.0138, Z(103), Z(114), 0, ty, 0.0014, 0.0006);
  F(R, 'park', 'clamp');
  if (k.d) {
    k.screw(R, 0.0146, Y(-14.5), Z(44), 0.0027, 1, 'gun'); k.mark(R, 'KAL. 12 x 76', 'r', 0.01085, Y(1.5), Z(206), 0.0028); k.mark(R, 'NUR STAHLSCHROT GEPRUEFT', 'r', 0.01083, Y(-2.2), Z(206), 0.0016);
    const sw = new THREE.Group(); sw.position.set(0, Y(-51.2), Z(44)); sw.rotation.x = 0.16; R.add(sw);
    k.fprof(sw, 'gun', k.rrect(-0.0155, 0.0155, -0.0135, 0.0014, 0.0045, 6), 0.0026, 0, 0.0008, [k.rrect(-0.0128, 0.0128, -0.0108, -0.0013, 0.003, 6).reverse()]);
  }
  // Vorderschaft (beweglich) mit zwei Aktionsstangen
  const pz = Z(196), pump = k.part('pump', 0, ty, pz);
  F(pump, 'blk', 'pump', ty, pz);
  for (const sx of [-1, 1]) k.prism(pump, 'steel', [[sx * 0.0143 - 0.0009, 0.0125], [sx * 0.0143 + 0.0009, 0.0125], [sx * 0.0143 + 0.0009, 0.0182], [sx * 0.0143 - 0.0009, 0.0182]], Z(268) - pz, Z(377) - pz, 0.0003);
  // Gehäuse mit offener Auswurföffnung, Verschluss mit Auszieher dahinter, Ladelöffel unten, Stifte
  F(R, 'blanc', 'receiver');
  const bolt = k.part('bolt', 0, Y(-2), Z(421));
  if (k.d) {
    const b0 = Z(380) - Z(421), b1 = Z(478) - Z(421);
    k.lathe(bolt, 'stain2', [[0, b0], [0.0118, b0], [0.0118, b0 + 0.012], [0.0132, b0 + 0.014], [0.0132, b1], [0, b1]], 0, -0.001, 24);
    k.box(bolt, 'gun', 0.0016, 0.0036, 0.03, 0.0127, 0.0005, b0 + 0.016); k.box(bolt, 'dark', 0.0012, 0.0005, 0.05, 0.013, -0.0052, 0.012);
    k.cyl(bolt, 'dark', 0.001, 0.0008, 0.0129, 0.0005, b0 + 0.026, 10, 0.001, 'x');
    k.loft(R, 'gun', [{ s: Z(388), a0: Y(-38.6), a1: Y(-37), w: 0.0108, rt: 0.0005 }, { s: Z(470), a0: Y(-41.2), a1: Y(-39.6), w: 0.0108, rt: 0.0005 }, { s: Z(508), a0: Y(-43.5), a1: Y(-41), w: 0.0108, rt: 0.0005 }], { seg: 2 });   // Ladelöffel
    k.box(R, 'dark', 0.024, 0.001, 0.12, 0, Y(-34), Z(446));
    for (const [d, h] of [[499, -32], [562, -34]]) { k.pin(R, 0.0032, 0, Y(h), Z(d), 'gun', 0.0352); k.pin(R, 0.0017, 0, Y(h), Z(d), 'dark', 0.0354); }
    k.mark(R, 'REPETIERFLINTE KAL. 12', 'l', -0.0173, Y(-18), Z(470), 0.0034); k.mark(R, 'NR. 40871', 'l', -0.0173, Y(-24.5), Z(470), 0.0026);
  } else k.box(bolt, 'steel', 0.002, 0.02, 0.078, 0.015, 0, 0);
  // Abzugsgruppe: Bügel, Abzug, Quersicherung mit rotem Ring, Verschlussfang vorn am Bügel
  F(R, 'park', 'trigger');
  const t = k.part('trigger', 0, Y(-52), Z(551));
  k.rprof(t, 'stain2', [[-0.0034, 0.002], [0.0036, 0.002], [0.0042, -0.006], [0.0032, -0.0125], [0.0002, -0.0182], [-0.0038, -0.0205], [-0.0046, -0.0194], [-0.002, -0.0152], [-0.0009, -0.0105], [-0.0014, -0.005]], 0.0068, 0, 0.0012, { fil: 0.003 });
  k.cyl(R, 'gun', 0.0031, 0.0262, 0, Y(-53.6), Z(583.5), 16, 0.0031, 'x');
  if (k.d) { k.ring(R, 'red', 0.0031, 0.0006, -0.0124, Y(-53.6), Z(583.5), 'x'); k.loftProfile(R, 'gun', [[Z(519), Y(-49)], [Z(526), Y(-49)], [Z(524), Y(-61)], [Z(520.5), Y(-61)]], { w: 0.0016, rt: 0.0008, c: 0.0072 }); }
  // Schaft mit Griff aus einem Stück, genarbte Griffseiten, Gummikappe, Riemenbügel
  const stock = k.part('stock');
  F(stock, 'blk', 'stock'); if (k.d) F(stock, 'stip', 'stipple'); F(stock, 'rubber2', 'pad');
  if (k.d) {
    for (const y of [-58, -156]) k.cyl(stock, 'gun', 0.0038, 0.002, 0, Y(y), Z(932.5), 14);
    k.cyl(stock, 'gun', 0.0032, 0.012, 0, Y(-152), Z(862), 14, 0.0032, 'y');
    const sw = new THREE.Group(); sw.position.set(0, Y(-159), Z(862)); sw.rotation.x = -0.4; stock.add(sw);
    k.fprof(sw, 'gun', k.rrect(-0.0165, 0.0165, -0.0145, 0.0014, 0.0045, 6), 0.0026, 0, 0.0008, [k.rrect(-0.0138, 0.0138, -0.0118, -0.0013, 0.003, 6).reverse()]);
  }
  // Patrone zum Nachladen (wird von der Animation geführt)
  const sh = k.part('shell', 0, 0, 0); sh.visible = false;
  k.lathe(sh, 'red', [[0, -0.0306], [0.0074, -0.0306], [0.0082, -0.0328], [0.0096, -0.0334], [0.0104, -0.032], [0.0104, 0.018], [0, 0.018]], 0, 0, 22);   // Rollbördel
  k.lathe(sh, 'steel', [[0, -0.0336], [0.003, -0.0332], [0.0058, -0.0318], [0.0074, -0.0298], [0, -0.0298]], 0, 0, 22);   // Bleikopf des Flintenlaufgeschosses
  k.lathe(sh, 'brass', [[0, 0.017], [0.0106, 0.017], [0.0106, 0.0292], [0.0117, 0.0296], [0.0117, 0.0312], [0.0036, 0.0312], [0.0036, 0.0307], [0, 0.0307]], 0, 0, 22);
  k.anchor('grip', 0, Y(-106), Z(634));
  k.anchor('fore', 0, Y(-53), Z(196));
  k.muzzle(0, by, z0);
  R.userData.mounts = { top: { kind: 'saddle', base: Y(12.6), hw: 0.0172, y: Y(12.6) + 0.0125, z0: Z(374), z1: Z(532), zr: Z(528) } };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.0175, Y(-2), Z(421));
  R.userData.magWell = new THREE.Vector3(0, Y(-46) + 0.003, Z(445));
}

/** Dienstpistole (9 mm) aus tools/formen/dienst.mjs, nach Seitenfotos der Armeepistole M17/M18 vermessen (Wikimedia Commons, siehe dort).
 *  Laufachse y = 0.054, Schlittenvorderkante z = -0.172. Schlagbolzenschloss, beidseitige Sicherung, Deckplatte für Rotpunktvisiere. */
export function buildPistol(k) {
  const R = k.root, by = 0.054, z0 = -0.172, Z = (mm) => z0 + mm / 1000, Y = (mm) => by + mm / 1000, SY = Y(16);
  const F = (p, key, part, py = 0, pz = 0) => k.form(p, key, 'dienst', part, 0, by - py, z0 - pz);
  const sl = k.part('slide', 0, 0, 0);
  F(sl, 'coyote', 'slide'); F(sl, 'nitride', 'plate'); F(sl, 'nitride', 'barrel'); F(sl, 'nitride', 'hood'); F(sl, 'steel', 'rod'); F(sl, 'nitride', 'extractor'); if (!k.att.optic) F(sl, 'nitride', 'cover'); F(sl, 'nitride', 'rear'); F(sl, 'nitride', 'front');
  k.cyl(sl, 'dark', 0.0047, 0.0012, 0, by, Z(12), 16); k.cyl(sl, 'dark', 0.0019, 0.0012, 0, Y(-0.6), Z(183), 16);
  F(R, 'coyotep', 'frame'); F(R, 'coystip', 'stip'); F(R, 'nitride', 'takedown'); F(R, 'coyote', 'axle'); F(R, 'nitride', 'stop'); F(R, 'nitride', 'safety'); F(R, 'blk', 'release');
  if (k.d) {
    k.mark(sl, 'DIENSTPISTOLE', 'l', -0.01292, Y(-4.4), Z(66), 0.0021); k.mark(sl, '9 MM', 'r', 0.0112, Y(4.8), Z(99), 0.0022);
    k.mark(R, 'NR. 190411', 'r', 0.01412, Y(-15.6), Z(127), 0.0022); k.mark(R, 'S', 'l', -0.01412, Y(-20.6), Z(174), 0.0018, 'white');
    for (const sx of [-1, 1]) for (const [d, h, r] of [[82, -39.4, 1.7], [83.6, -58, 1.7], [131, -56.6, 1.7]]) { const p = k.ring(R, 'coyotep', r / 1000, 0.00014, sx * (h < -50 ? 0.0071 : 0.0092), Y(h), Z(d)); if (p) p.rotation.y = Math.PI / 2; }
    for (const [x, zz, yy, c] of [[-0.0052, 179.6, 13.2, 0xf4f4ea], [0.0052, 179.6, 13.2, 0xf4f4ea], [0, 14.6, 13.6, 0x86ff7c]]) { const zq = zz > 100 ? 180.05 : 14.72, d = k.mesh(sl, new THREE.CircleGeometry(0.0009, 18), basic(c, x ? 1.05 : 1.5)); d.position.set(x, Y(yy), Z(zq) + 0.0002); if (!x) { const w = k.mesh(sl, new THREE.RingGeometry(0.0009, 0.0014, 20), basic(0xf4f4ea, 1.05)); w.position.copy(d.position); } }
  }
  const t = k.part('trigger', 0, Y(-28), Z(117)); F(t, 'nitride', 'trigger', Y(-28), Z(117));
  const mag = k.part('mag', 0, Y(-121), Z(177)); if (!magazin(k, mag, 'pi', by - Y(-121), z0 - Z(177))) { F(mag, 'nitride', 'mag', Y(-121), Z(177)); F(mag, 'coyotep', 'magbase', Y(-121), Z(177)); }
  k.anchor('grip', 0, -0.026, 0.004);
  k.anchor('fore', -0.012, -0.036, -0.002);
  k.muzzle(0, by, Z(-0.9));
  if (k.att.muzzle) { k.cyl(R, 'nitride', 0.0064, 0.013, 0, by, Z(-6.4), 18); if (k.d) for (let i = 0; i < 6; i++) k.ring(R, 'dark', 0.0063, 0.00035, 0, by, Z(-2) - i * 0.0017); }   // Gewindelauf
  R.userData.mounts = {
    top: { p: sl, kind: 'slide', y: Y(9.6), z0: Z(122.6), z1: Z(167.4) },
    muzzle: { y: by, z: Z(-12), r: 0.0064, cal: '9' },
    side: { under: true, x: 0, y: Y(-35), z0: Z(25), z1: Z(74) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.0118, Y(7), Z(99));
  R.userData.magWell = new THREE.Vector3(0, Y(-121), Z(177));
}

/** Revolver (.357) aus tools/formen/revolver.mjs, nach Seitenfotos eines Colt Python vermessen (Wikimedia Commons, siehe dort). Laufachse y = 0.052, Mündung z = -0.1615. Trommel schwenkt beim Nachladen aus, Hahn spannt mit dem Abzug. */
export function buildRevolver(k) {
  const R = k.root, by = 0.052, z0 = -0.163, SY = 0.072, m = (mm) => z0 + mm / 1000, h = (mm) => by + mm / 1000;
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'revolver', part, -px, by - py, z0 - pz);
  F(R, 'polier', 'barrel'); F(R, 'polier', 'frame'); F(R, 'polier', 'latch'); F(R, 'blk', 'front'); F(R, 'blk', 'sight'); maserung(F(R, 'nussbaum', 'grip'), 0.38);
  k.cyl(R, 'dark', 0.0046, 0.001, 0, by, m(21.4), 18);
  if (k.d) {
    F(R, 'polier', 'rod'); maserung(F(R, 'nusschk', 'check'), 0.38);
    k.loftProfile(R, 'red', [[m(9.6), h(20)], [m(21.6), h(16.1)], [m(21.4), h(15.7)], [m(9.8), h(19.4)]], { w: 0.0033, rt: 0.0002 });       // roter Einsatz auf der Rampe
    for (const [z, y, s] of [[154, -40.6, 1], [175, -20.5, 1], [134.5, -42.6, -1]]) { k.cyl(R, 'stain2', 0.0024, 0.0012, s * 0.0082, h(y), m(z), 16, 0.0024, 'x'); k.box(R, 'dark', 0.0004, 0.0042, 0.0006, s * 0.00885, h(y), m(z), 0.5 + z); }
    for (const sx of [-1, 1]) { k.cyl(R, 'stain', 0.0039, 0.0016, sx * 0.0131, h(-46.6), m(203), 26, 0.0036, 'x'); k.cyl(R, 'gun', 0.0027, 0.0014, sx * 0.0143, h(-74.6), m(216), 18, 0.0027, 'x'); k.box(R, 'dark', 0.0004, 0.0046, 0.0007, sx * 0.0151, h(-74.6), m(216), 0.4); }
    k.mark(R, 'REVOLVER .357', 'r', 0.00825, h(2.2), m(43), 0.0042); k.mark(R, 'REVOLVER .357', 'l', -0.00825, h(2.2), m(43), 0.0042); k.mark(R, 'NR. 357 1186', 'r', 0.0088, h(-39.4), m(122), 0.002);
  }
  if (k.d) k.uband(R, 'white', SY, 0.00175, 0.003, 0.0006, 0.0003, m(158.45) + 0.0003);                                             // weißer Rand um den Kimmeneinschnitt
  // Trommel (schwenkt beim Nachladen aus) mit Patronen: Geschossspitzen vorn in den Kammern, Hülsenränder hinten
  const cy = by - 0.0148, cz = m(127), drum = k.part('drum', 0, cy, cz); F(drum, 'polier', 'drum', 0, cy, cz);
  if (k.d) for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 + i * Math.PI / 3, x = Math.cos(a) * 0.0148, y = Math.sin(a) * 0.0148;
    k.lathe(drum, 'kupfer', [[0, -0.0192], [0.0018, -0.0188], [0.0034, -0.0172], [0.0044, -0.0148]], x, y, 14); k.lathe(drum, 'brass', [[0.0052, 0.0222], [0.0054, 0.0226], [0.0054, 0.0233], [0.0051, 0.0236], [0.0023, 0.0236], [0.0022, 0.0234], [0, 0.0234]], x, y, 16);
  }
  const ham = k.part('hammer', 0, h(-22), m(178)); F(ham, 'polier', 'hammer', 0, h(-22), m(178));
  const t = k.part('trigger', 0, h(-45), m(142)); F(t, 'polier', 'trigger', 0, h(-45), m(142));
  k.anchor('grip', 0, -0.034, 0.04);
  k.anchor('fore', -0.012, -0.046, 0.034);
  k.muzzle(0, by, m(1.5));
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(-0.022, cy, cz);
  R.userData.magWell = new THREE.Vector3(0, cy, cz);
}


/** Handgranaten aus tools/formen/granate.mjs (Kugel, Zünder, Bügel und Ring nach „M67“ von Firewarden3D, Sketchfab, CC BY 4.0) */
/** Öse des Splints an der Granate (m), Radius des Rings */
export const OESE = [0.0148, 0.0534, 0.0072], RING_R = 0.0136;
/** Splint und Ring. In der Ego-Ansicht getrennte Teile: Der Ring hängt an der Öse (sein Ursprung) und richtet sich beim Ziehen auf (viewmodel.js) */
function splint(k, dy) {
  if (!k.d) { k.form(k.root, 'steel', 'granate', 'ring', 0, dy, 0); return; }
  const [x, y, z] = OESE, s = k.part('splint', x, y + dy, z), r = k.part('ring', x, y + dy, z), stab = (p, a, b, d) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B), m = k.mesh(p, new THREE.CylinderGeometry(d, d, l, 10), 'steel', true); m.position.copy(A).lerp(B, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); };
  stab(s, [-0.0244, 0.0006, -0.0012], [-0.0012, 0.0004, -0.0006], 0.001); stab(s, [-0.0244, 0.0006, -0.0012], [-0.0264, -0.0014, -0.0038], 0.0009); stab(s, [-0.0244, 0.0006, -0.0012], [-0.0264, 0.0022, 0.0016], 0.0009);
  k.mesh(s, new THREE.TorusGeometry(0.0021, 0.0008, 8, 20), 'steel', true);
  for (const d of [-0.0011, 0.0011]) { const m = k.mesh(r, new THREE.TorusGeometry(RING_R, 0.0011, 10, 56).rotateY(Math.PI / 2), 'steel', true); m.position.set(d, -RING_R, 0); }
  r.rotation.set(0.12, 0, 0.1); r.userData.homeRot = r.rotation.clone();
}
export function buildGrenade(k, type = 'frag') {
  const R = k.root, F = (key, part, dy = 0) => k.form(R, key, 'granate', part, 0, dy, 0), hoch = type === 'frag' ? 0 : 0.021;
  if (type === 'frag') {
    F('od', 'ball'); F('park', 'fuze'); F('od', 'lever'); splint(k, 0);
    if (k.d) for (const s of [1, -1]) { k.mark(R, 'SPLITTER', s > 0 ? 'r' : 'l', s * 0.0314, 0.0075, 0.003, 0.0055, 'yellow'); k.mark(R, 'COMP B', s > 0 ? 'r' : 'l', s * 0.0316, -0.007, 0.003, 0.0042, 'yellow'); }
  } else {
    F('grey', 'can'); k.cyl(R, 'green', 0.031, 0.02, 0, 0.026, 0, 32, 0.031, 'y'); F('park', 'fuze', hoch); F('grey', 'lever', hoch); splint(k, hoch);
    if (k.d) for (const s of [1, -1]) k.mark(R, 'RAUCH', s > 0 ? 'r' : 'l', s * 0.0309, 0.002, 0.006, 0.0075, 'white');
  }
  R.userData.sightY = 0;
}
