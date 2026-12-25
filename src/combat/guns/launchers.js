import * as THREE from 'three';
import { formGeo } from './forms.js';

// Schulterwerfer und Messer. Koordinaten wie bei den Gewehren: Ursprung am Pistolengriff, Mündung nach -Z, Y oben.
// Die Körper kommen aus tools/formen/werfer.mjs, einweg.mjs, vier.mjs und messer.mjs (dort stehen auch Vorlagen und Maße), Namen sind generisch.

/** Raketenwerfer 40: Abzugsgriff vorn, zweiter Griff dahinter (linke Hand), Hitzeschutz aus Holz auf der Schulter, Düsentrichter hinten */
export function buildRPG(k) {
  const R = k.root, by = 0.086, z0 = -0.195, SY = by + 0.072;
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'werfer', part, -px, by - py, z0 - pz);
  F(R, 'gun', 'tube'); F(R, 'gun', 'bell'); F(R, 'buche', 'wood'); F(R, 'park', 'bands');
  F(R, 'gun', 'fbase'); F(R, 'gun', 'front'); F(R, 'gun', 'rbase'); F(R, 'gun', 'rear'); F(R, 'gun', 'optic');
  F(R, 'park', 'housing'); F(R, 'buche', 'grips'); F(R, 'gun', 'bolts'); F(R, 'buche', 'handle'); F(R, 'gun', 'hclamp'); F(R, 'gun', 'hammer');
  k.cyl(R, 'dark', 0.0203, 0.001, 0, by, z0 + 0.06, 24); k.cyl(R, 'dark', 0.0268, 0.001, 0, by, z0 + 0.772, 24);
  if (k.d) {
    k.box(R, 'white', 0.0012, 0.0014, 0.0003, 0, by + 0.0656, z0 + 0.4025); for (let i = 0; i < 4; i++) k.box(R, 'white', 0.0036, 0.0005, 0.0003, 0.0056, by + 0.0735 - i * 0.0022, z0 + 0.4025);   // Kimme mit Entfernungsmarken
    k.mark(R, 'RW 40  NR. 7 1182', 'l', -0.0302, by + 0.0155, z0 + 0.302, 0.004, 'white'); k.mark(R, 'E', 'l', -0.0117, by - 0.083, z0 + 0.226, 0.004, 'red');
    for (const z of [0.206, 0.246]) k.screw(R, 0.0114, by - 0.08, z0 + z - 0.0, 0.0024, 1, 'steel');
  }
  const t = k.part('trigger', 0, by - 0.03, z0 + 0.185); F(t, 'steel', 'trigger', 0, by - 0.03, z0 + 0.185);
  // geladene Rakete: der Treibsatz steckt im Rohr, der Gefechtskopf davor
  const rk = k.part('rocket', 0, by, 0);
  for (const [key, part] of [['rakete', 'rocket'], ['rakete', 'petals'], ['dark', 'rband'], ['warn', 'rtip'], ['dark', 'rcap'], ['grey', 'booster']]) k.form(rk, key, 'werfer', part, 0, 0, z0);
  if (k.d) { k.mark(rk, 'PG-85', 'l', -0.0427, 0.002, z0 - 0.166, 0.011, 'white'); k.mark(rk, 'PG-85', 'r', 0.0427, 0.002, z0 - 0.166, 0.011, 'white'); }
  k.anchor('grip', 0, by - 0.094, z0 + 0.221);
  k.root.userData.foreKind = 'griff'; R.userData.fore = new THREE.Vector3(0, by - 0.086, z0 + 0.3625);
  k.muzzle(0, by, z0);
  R.userData.sightY = SY;
  R.userData.tubeY = by; R.userData.rocketHand = z0 - 0.235;   // hier fasst die linke Hand den Gefechtskopf beim Laden
}

/** Einwegwerfer 84: GFK-Rohr mit Gummipuffer, Düse mit Rippen, Klappgriff, Schulterbügel, Klappvisiere */
export function buildLAW(k) {
  const R = k.root, by = 0.084, z0 = -0.221, SY = by + 0.084;
  const F = (p, key, part, px = 0, py = 0, pz = 0) => k.form(p, key, 'einweg', part, -px, by - py, z0 - pz);
  F(R, 'gfk', 'tube'); F(R, 'rubber2', 'bumper'); F(R, 'blk', 'nozzle'); F(R, 'gfk', 'rail'); F(R, 'red', 'button');
  F(R, 'anod', 'boxf'); F(R, 'anod', 'boxr'); F(R, 'gun', 'front'); F(R, 'gun', 'rear'); F(R, 'blk', 'clamp'); F(R, 'blk', 'grip');
  F(R, 'gfk', 'shoe'); F(R, 'steel', 'wire'); F(R, 'gurt', 'strap'); F(R, 'gfk', 'tabs'); F(R, 'steel', 'rings');
  k.cyl(R, 'dark', 0.0395, 0.001, 0, by, z0 + 0.9, 28);
  const cock = k.part('charge', 0, by, z0 + 0.62); F(cock, 'gun', 'cock', 0, by, z0 + 0.62);
  if (k.d) {
    k.cyl(R, 'warn', 0.0463, 0.012, 0, by, z0 + 0.118, 48);                                                              // Kennzeichnung Hohlladung
    // Anleitungsfeld links und rechts: dunkles Feld mit weißer Schrift
    for (const s of [-1, 1]) {
      const g = new THREE.CylinderGeometry(0.0463, 0.0463, 0.26, 20, 1, true, s > 0 ? -0.62 : Math.PI - 0.62, 1.24); g.rotateX(Math.PI / 2); g.rotateZ(-Math.PI / 2); const m = k.mesh(R, g, 'od'); m.position.set(0, by, z0 + 0.4 - 0.01);
      const L = [['EINWEGWERFER 84', 0.0125, 0.0098], ['1  SICHERUNG ZIEHEN', 0.0025, 0.0058], ['2  VISIERE ÖFFNEN', -0.0045, 0.0058], ['3  HEBEL SPANNEN', -0.0115, 0.0058], ['4  RAUM HINTEN FREI', -0.0185, 0.0058]];
      for (const [txt, y, h] of L) k.mark(R, txt, s > 0 ? 'r' : 'l', s * (Math.sqrt(0.0463 ** 2 - y * y) + 0.0004), by + y, z0 + 0.39, h, 'white');
    }
  }
  const t = k.part('trigger', 0, by - 0.062, z0 + 0.224); F(t, 'gun', 'trigger', 0, by - 0.062, z0 + 0.224);
  k.anchor('grip', 0, by - 0.096, z0 + 0.248);
  R.userData.fore = new THREE.Vector3(0, by - 0.0585, z0 + 0.135);
  k.muzzle(0, by, z0);
  R.userData.sightY = SY;
  R.userData.tubeY = by;
}

/** Reihenfolge und Lage der vier Rohre um die Bündelmitte (m); geschossen wird über Kreuz */
export const VIER_ROHRE = [[-0.0372, 0.0372], [0.0372, -0.0372], [0.0372, 0.0372], [-0.0372, -0.0372]];
/** Vierfachwerfer 66: Kasten mit vier Rohren auf der rechten Schulter, Visier links am Arm, linke Hand am Bügel im vorderen Deckel;
 *  nachgeladen wird von hinten mit einem Paket aus vier Rohren samt Raketen */
export function buildQuad(k) {
  const R = k.root, by = 0.14, z0 = -0.264, Z = (d) => z0 + d / 1000, Y = (h) => by + h / 1000, VX = -0.058, SY = Y(118);
  const F = (p, key, part, px = 0, py = 0, pz = 0, dx = 0, dy = 0) => k.form(p, key, 'vier', part, dx - px, by + dy - py, z0 - pz);
  F(R, 'oliv4', 'body'); F(R, 'oliv4', 'bracket'); F(R, 'gun', 'screws'); F(R, 'blk', 'scope'); F(R, 'rubber2', 'cup'); F(R, 'dark', 'cross'); F(R, 'gun', 'front'); F(R, 'gun', 'hooks'); F(R, 'gun', 'eyes');
  F(R, 'gun', 'plate'); F(R, 'blk', 'grip'); F(R, 'stip', 'stip'); F(R, 'gun', 'gscrew');
  F(R, 'oliv4', 'lidf'); F(R, 'rubber2', 'seal'); F(R, 'blk', 'handle'); F(R, 'gun', 'lscrew'); F(R, 'oliv4', 'lidr'); F(R, 'rubber2', 'sealr'); F(R, 'schaum', 'foam'); F(R, 'gun', 'hinge');
  const t = k.part('trigger', 0, Y(-86), Z(244)); F(t, 'gun', 'trigger', 0, Y(-86), Z(244));
  // Rohrpaket: eine Baugruppe mit Mittelstange; je Rohr Hülse, Düse und Rakete. Kopf und Düse verschwinden, wenn das Rohr leer ist
  const mz = Z(700), mag = k.part('mag', 0, by, mz), zellen = [];
  F(mag, 'gun', 'rack', 0, by, mz); F(mag, 'steel', 'pull', 0, by, mz);
  VIER_ROHRE.forEach(([x, y], i) => {
    F(mag, 'pertinax', 'tube', 0, by, mz, x, y);
    const r = k.part('zelle' + i, x, by + y, Z(20)); zellen.push(r);
    for (const [key, part] of [['rakete', 'head'], ['warn', 'hband'], ['steel', 'fuze'], ['grey', 'nozzle']]) F(r, key, part, 0, by, Z(part === 'nozzle' ? 20 : -292));   // die Köpfe schauen vorn aus dem Rohrpaket
    if (k.d) k.cyl(r, 'dark', 0.012, 0.001, 0, 0, Z(797) - Z(20), 16);
  });
  if (k.d) {
    k.box(R, 'dark', 0.0006, 0.05, 0.15, -0.0781, Y(0), Z(238)); k.box(R, 'dark', 0.0006, 0.05, 0.15, 0.0781, Y(0), Z(238));   // Anleitungsfeld
    for (const s of [-1, 1]) [['VIERFACHWERFER 66', 15, 0.0092], ['1  DECKEL ÖFFNEN', 5, 0.0056], ['2  ROHRPAKET AUSZIEHEN', -2.5, 0.0056], ['3  VISIER HOCHKLAPPEN', -10, 0.0056], ['4  RAUM HINTEN FREI', -17.5, 0.0056]]
      .forEach(([txt, y, h]) => k.mark(R, txt, s > 0 ? 'r' : 'l', s * 0.0786, Y(y), Z(238), h, 'white'));
    k.mark(R, 'NR. 66 0417', 'l', -0.0779, Y(-34), Z(120), 0.006, 'white'); k.mark(R, 'NR. 66 0417', 'r', 0.0779, Y(-34), Z(120), 0.006, 'white');
    k.box(R, 'white', 0.0009, 0.0013, 0.0003, VX, Y(116.6), Z(20.6));   // heller Kornstrich
  }
  k.anchor('grip', 0, Y(-150), Z(281)); R.userData.foreKind = 'griff'; k.anchor('fore', 0, Y(-171), Z(107));
  k.muzzle(VIER_ROHRE[0][0], by + VIER_ROHRE[0][1], z0);
  Object.assign(R.userData, { sightY: SY, sightX: VX, tubeY: by, lader: 'hinten', zellen, magWell: new THREE.Vector3(0, by, mz) });
}

/** Fliegende Geschosse für die Welt (eigenes Material): Überkaliber-Rakete mit ausgeklapptem Leitwerk bzw. 84-mm-Geschoss */
export function rocketMesh(kind) {
  const g = new THREE.Group();
  const M = (c, r = 0.6, m = 0.3) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const add = (geo, mat, z = 0) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.position.z = z; g.add(m); return m; };
  const lathe = (pts, mat) => { const geo = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, -z)).reverse(), 20); geo.rotateX(-Math.PI / 2); return add(geo, mat); };
  // Drehteile: Punkte (Radius, z) von vorn nach hinten; Höhe der Lathe = -z, umgedreht, damit die Normalen nach außen zeigen. Die Rakete fliegt entlang -Z
  if (kind === 'rpg') {
    const oliv = M(0x5a5f3a, 0.55, 0.2), stahl = M(0x2e3033, 0.5, 0.7);
    for (const [part, mat] of [['rocket', oliv], ['petals', oliv], ['rband', stahl], ['rtip', M(0xb8952c, 0.5, 0.1)], ['rcap', stahl], ['booster', stahl]]) add(formGeo('werfer', part), mat, 0.1);
    const fin = new THREE.BoxGeometry(0.0016, 0.11, 0.04);
    for (let i = 0; i < 4; i++) { const f = add(fin, stahl), a = i / 4 * Math.PI * 2 + 0.4; f.position.set(Math.cos(a) * 0.068, Math.sin(a) * 0.068, 0.33); f.rotation.set(0.0, 0, a - Math.PI / 2); }
  } else if (kind === 'quad') {   // 66-mm-Rakete mit sechs ausgeklappten Flügeln
    const oliv = M(0x5a5f3a, 0.55, 0.2), stahl = M(0x2e3033, 0.5, 0.7);
    for (const [part, mat] of [['head', oliv], ['hband', M(0xb8952c, 0.5, 0.1)], ['fuze', M(0x9da0a5, 0.3, 0.9)]]) add(formGeo('vier', part), mat, -0.2);
    lathe([[0.024, 0], [0.024, 0.2], [0.017, 0.215], [0.022, 0.24], [0, 0.24]], stahl);
    const fin = new THREE.BoxGeometry(0.0012, 0.062, 0.03);
    for (let i = 0; i < 6; i++) { const f = add(fin, stahl), a = i / 6 * Math.PI * 2; f.position.set(Math.cos(a) * 0.054, Math.sin(a) * 0.054, 0.2); f.rotation.z = a - Math.PI / 2; }
  } else {
    lathe([[0, -0.24], [0.012, -0.236], [0.024, -0.2], [0.035, -0.14], [0.041, -0.08], [0.042, 0.0], [0.042, 0.18], [0.03, 0.2], [0, 0.2]], M(0x3f4a33, 0.7, 0.1));
    const fin = new THREE.BoxGeometry(0.002, 0.04, 0.06);
    for (let i = 0; i < 6; i++) { const f = add(fin, M(0x2e3033, 0.5, 0.7)), a = i / 6 * Math.PI * 2; f.position.set(Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0.17); f.rotation.z = a - Math.PI / 2; }
  }
  return g;
}

/** Kampfmesser (Klinge 178 mm mit Entenschnabel-Spitze, Griff aus Lederscheiben): Ursprung in der Griffmitte, Klinge nach -Z, Schneide unten. */
export function buildKnife(k) {
  const R = k.root, F = (key, part) => k.form(R, key, 'messer', part);
  F('stain2', 'blade'); F('gun', 'guard'); F('leder', 'grip'); F('dark', 'spacer'); F('gun', 'cap');
  k.anchor('grip', 0, 0, 0);
  R.userData.fore = new THREE.Vector3(0, -0.04, -0.06);
  k.muzzle(0, 0.002, -0.236);
  R.userData.sightY = 0.0;
}
