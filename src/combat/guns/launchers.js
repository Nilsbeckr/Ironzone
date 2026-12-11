import * as THREE from 'three';

// Schulterwerfer. Koordinaten wie bei den Gewehren: Ursprung am Pistolengriff, Mündung nach -Z, Y oben.
// Bauprinzip nach den bekannten Mustern (generische Namen):
//  Raketenwerfer 40 ≈ 40-mm-Rohr mit Überkaliber-Rakete (Rohr 950 mm, 6,3 kg, Gefechtskopf 85 mm): Holz-Hitzeschutz, Pistolengriff,
//    Vordergriff, Klappkorn an der Mündung, Visierklappe über dem Griff, Düsentrichter hinten.
//  Einwegwerfer 84 ≈ rückstoßfreies 84-mm-Einwegrohr (1020 mm, 6,7 kg): GFK-Rohr, Gummipuffer an beiden Enden, Klappvisier (Korn im Ring,
//    Lochkimme), Klappgriff vorn, Pistolengriff, Schulterstütze, gelbe Kennzeichnung des Hohlladungs-Geschosses.

/** Pistolengriff unter dem Rohr (waagerechte Schnitte, Rücken gerundet); top = Unterkante des Rohrs */
function pistolGrip(k, key, top, z0 = 0) {
  const P = [[z0 - 0.02, top + 0.004], [z0 + 0.026, top + 0.004], [z0 + 0.029, top - 0.012], [z0 + 0.066, -0.07], [z0 + 0.062, -0.081], [z0 + 0.026, -0.083], [z0 + 0.02, -0.075], [z0 - 0.015, top - 0.03]];
  k.loftProfile(k.root, key, P, { axis: 'y', w: 0.0142, rt: 0.0105, rb: 0.007, step: 0.004 });
  if (k.d) for (let i = 0; i < 7; i++) { const y = top - 0.03 - i * 0.012, zf = z0 - 0.012 + (top - 0.03 - y) * 0.36; k.box(k.root, 'dark', 0.026, 0.0015, 0.004, 0, y, zf + 0.002, -0.33); }   // Fingerrillen
  // Abzugsbügel und Abzug
  k.rprof(k.root, 'gun', [[z0 - 0.022, top + 0.001], [z0 - 0.06, top - 0.004], [z0 - 0.064, top - 0.016], [z0 - 0.05, top - 0.034], [z0 - 0.018, top - 0.036],
    [z0 - 0.018, top - 0.031], [z0 - 0.047, top - 0.029], [z0 - 0.057, top - 0.015], [z0 - 0.054, top - 0.007], [z0 - 0.022, top - 0.004]], 0.008, 0, 0.001);
  const t = k.part('trigger', 0, top - 0.004, z0 - 0.034);
  k.rprof(t, 'steel', [[-0.004, 0.001], [0.004, 0.001], [0.004, -0.008], [0.0, -0.017], [-0.004, -0.018], [-0.003, -0.008]], 0.006, 0, 0.001);
}
/** Senkrechter Vordergriff an einer Rohrschelle; gibt die Handposition zurück (wie der Senkrechtgriff der Gewehre) */
function foreGrip(k, key, y, z, r, len = 0.1) {
  k.cyl(k.root, 'gun', r + 0.003, 0.034, 0, y + r, z, 24);                                                  // Rohrschelle
  k.box(k.root, 'gun', 0.02, 0.012, 0.03, 0, y - 0.004, z);
  const g = new THREE.Group(); g.position.set(0, y - 0.008, z); g.rotation.x = 0.06; k.root.add(g);
  k.loftProfile(g, key, [[-0.0155, 0], [0.0155, 0], [0.016, -0.02], [0.015, -0.05], [0.016, -len + 0.008], [0.0146, -len], [-0.0146, -len], [-0.016, -len + 0.008], [-0.015, -0.05], [-0.016, -0.02]],
    { axis: 'y', w: (yy) => 0.0145 + Math.sin(Math.min(1, -yy / len) * Math.PI) * 0.0007, rt: 0.012, rb: 0.012, step: 0.005 });
  if (k.d) for (let i = 0; i < 7; i++) { const yy = -0.024 - i * 0.0095; k.loftProfile(g, 'dark', [[-0.0162, yy], [0.0162, yy], [0.0162, yy - 0.0022], [-0.0162, yy - 0.0022]], { axis: 'y', w: 0.0151, rt: 0.0135, rb: 0.0135, step: 0.0011 }); }
  k.root.userData.foreKind = 'griff';
  return new THREE.Vector3(0, y - 0.054, z + 0.004);
}

/** Überkaliber-Rakete (Teil 'rocket', Achse im Ursprung, Heck bei z = zb): Marschtriebwerk mit Düsenkranz, Gefechtskopf 85 mm, Piezozünder */
export function rocketPG(k, p, zb) {
  k.lathe(p, 'gun', [[0.0196, zb + 0.012], [0.0196, zb - 0.15], [0.0215, zb - 0.157]], 0, 0, 22);
  if (k.d) { k.ring(p, 'dark', 0.0197, 0.0014, 0, 0, zb - 0.135); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.cyl(p, 'dark', 0.0032, 0.003, Math.cos(a) * 0.0192, Math.sin(a) * 0.0192, zb - 0.122, 8); } }
  k.lathe(p, 'olive', [[0.0215, zb - 0.156], [0.0425, zb - 0.2], [0.0425, zb - 0.286], [0.0405, zb - 0.318], [0.033, zb - 0.368], [0.021, zb - 0.41], [0.0115, zb - 0.436]], 0, 0, 30);
  if (k.d) { k.ring(p, 'dark', 0.0426, 0.0009, 0, 0, zb - 0.286); k.ring(p, 'warn', 0.0426, 0.0011, 0, 0, zb - 0.25); }
  k.lathe(p, 'grey', [[0.0093, zb - 0.434], [0.0086, zb - 0.49], [0.0112, zb - 0.496], [0.0112, zb - 0.506], [0.0065, zb - 0.512]], 0, 0, 16);
}

/** Raketenwerfer 40: Rohrachse y = 0.074, Mündung z = -0.56, Trichterende z = +0.405 */
export function buildRPG(k) {
  const R = k.root, Y = 0.074, TR = 0.0235, SY = Y + TR + 0.042;
  // Rohr mit verstärkter Mündung, Bohrung dunkel
  k.lathe(R, 'gun', [[0.0262, -0.562], [0.0262, -0.532], [TR, -0.524], [TR, 0.30], [0.0258, 0.31], [0.0258, 0.318]], 0, Y, 26);
  k.cyl(R, 'dark', 0.0206, 0.0012, 0, Y, -0.5627, 22);
  // Düsentrichter hinten (Gase entweichen nach hinten: rückstoßfrei)
  k.lathe(R, 'gun', [[0.0258, 0.316], [0.0285, 0.345], [0.0365, 0.378], [0.0432, 0.398], [0.0452, 0.403], [0.0452, 0.407]], 0, Y, 30);
  k.cyl(R, 'dark', 0.0405, 0.0012, 0, Y, 0.4078, 26);
  // Hitzeschutz aus Holz mit Stahlbändern
  k.lathe(R, 'wood', [[0.0312, -0.082], [0.0342, -0.076], [0.0342, 0.236], [0.0312, 0.242]], 0, Y, 28);
  for (const z of [-0.072, 0.08, 0.232]) k.cyl(R, 'gun', 0.0352, 0.012, 0, Y, z, 26);
  if (k.d) for (const z of [-0.072, 0.08, 0.232]) for (const sx of [-1, 1]) k.pin(R, 0.0022, sx * 0.0352, Y, z, 'steel', 0.002);
  // Pistolengriff mit Abzug (Bakelit), Vordergriff
  k.box(R, 'gun', 0.02, 0.016, 0.07, 0, Y - TR - 0.004, 0.0);
  pistolGrip(k, 'bake', Y - TR - 0.008);
  const fore = foreGrip(k, 'bake', Y - TR, -0.235, TR);
  // Korn auf Klappfuß an der Mündung, mit Schutzohren
  k.cyl(R, 'gun', TR + 0.0025, 0.016, 0, Y, -0.497, 24);
  k.rprof(R, 'gun', [[-0.506, Y + TR], [-0.506, SY - 0.012], [-0.503, SY - 0.009], [-0.492, SY - 0.009], [-0.489, SY - 0.012], [-0.489, Y + TR]], 0.012, 0, 0.0015);
  k.box(R, 'gun', 0.0024, 0.0095, 0.0034, 0, SY - 0.0048, -0.4975);
  for (const sx of [-1, 1]) k.box(R, 'gun', 0.0022, 0.012, 0.006, sx * 0.0072, SY - 0.004, -0.4975);
  // Visierklappe mit U-Kimme über dem Griff, Fuß auf einer Schelle
  k.cyl(R, 'gun', TR + 0.0025, 0.026, 0, Y, -0.03, 24);
  k.rprof(R, 'gun', [[-0.042, Y + TR], [-0.042, Y + TR + 0.012], [-0.018, Y + TR + 0.012], [-0.018, Y + TR]], 0.02, 0, 0.0015);
  k.box(R, 'gun', 0.006, SY - (Y + TR + 0.012) - 0.004, 0.004, 0, (SY + Y + TR + 0.012) / 2 - 0.002, -0.03);
  k.notch(R, 'gun', 0.019, SY - 0.007, SY + 0.004, 0.0019, 0.004, 0.0022, -0.03);
  if (k.d) { k.box(R, 'white', 0.0011, 0.0014, 0.0004, 0, SY - 0.001, -0.0288); for (let i = 0; i < 4; i++) k.box(R, 'white', 0.0035, 0.0005, 0.0004, 0.0062, SY - 0.0016 - i * 0.0014, -0.0288); }   // Kimme mit Entfernungsmarken
  // Halterung für das optische Visier links, Riemenbügel
  k.box(R, 'gun', 0.008, 0.03, 0.09, -TR - 0.006, Y + 0.004, 0.045);
  if (k.d) { k.ring(R, 'steel', 0.008, 0.0014, 0, Y - TR - 0.009, -0.42, 'x'); k.ring(R, 'steel', 0.008, 0.0014, 0, Y - TR - 0.012, 0.26, 'x'); }
  // geladene Rakete (Heck in der Mündung)
  const rk = k.part('rocket', 0, Y, 0);
  rocketPG(k, rk, -0.548);
  k.anchor('grip', 0, -0.008, 0.026);
  R.userData.fore = fore;
  k.muzzle(0, Y, -0.565);
  R.userData.sightY = SY;
  R.userData.tubeY = Y; R.userData.tubeR = TR; R.userData.rear = 0.405;
}

/** Einwegwerfer 84: Rohrachse y = 0.09, Mündung z = -0.64, Heck z = +0.38 */
export function buildLAW(k) {
  const R = k.root, Y = 0.09, TR = 0.051, SY = Y + TR + 0.036;
  // GFK-Rohr, Puffer aus Gummi vorn und hinten, Öffnungen dunkel
  k.lathe(R, 'olive', [[TR, -0.585], [TR, 0.322]], 0, Y, 36);
  k.lathe(R, 'rubber2', [[0.0535, -0.64], [0.057, -0.634], [0.057, -0.59], [0.0535, -0.582], [TR, -0.58]], 0, Y, 36);
  k.lathe(R, 'rubber2', [[TR, 0.318], [0.0535, 0.322], [0.057, 0.33], [0.057, 0.374], [0.0535, 0.38]], 0, Y, 36);
  k.cyl(R, 'dark', 0.044, 0.0012, 0, Y, -0.6407, 30); k.cyl(R, 'dark', 0.046, 0.0012, 0, Y, 0.3807, 30);
  if (k.d) {
    k.ring(R, 'olive', 0.044, 0.0014, 0, Y, -0.6405);
    k.cyl(R, 'warn', TR + 0.0004, 0.032, 0, Y, -0.535, 36);                                      // Kennzeichnung Hohlladung
    for (const z of [-0.2, 0.24]) k.cyl(R, 'tan', TR + 0.0003, 0.004, 0, Y, z, 36);             // Klebebänder
    k.box(R, 'tan', 0.03, 0.0008, 0.11, -0.022, Y + TR - 0.006, 0.12, 0, 0, 0.42);                // Aufdruck-Feld
  }
  // Abzugseinrichtung oben rechts mit Spannhebel, Sicherung links
  k.cbox(R, 'blk', 0.024, 0.026, 0.12, 0.03, Y + TR - 0.004, 0.0, 0.003);
  const cock = k.part('charge', 0.044, Y + TR + 0.004, 0.035); k.box(cock, 'gun', 0.006, 0.01, 0.03, 0, 0, 0); k.box(cock, 'red', 0.008, 0.004, 0.006, 0.003, 0.006, 0.012);
  if (k.d) k.cyl(R, 'red', 0.0045, 0.006, -TR - 0.002, Y + 0.012, -0.02, 14, 0.0045, 'x');
  // Pistolengriff (klappbar, hier ausgeklappt) und Vordergriff, Schulterstütze
  k.cbox(R, 'blk', 0.024, 0.018, 0.08, 0, Y - TR - 0.004, 0.0, 0.003);
  pistolGrip(k, 'blk', Y - TR - 0.01);
  const fore = foreGrip(k, 'blk', Y - TR, -0.27, TR, 0.095);
  k.loftProfile(R, 'rubber2', [[0.07, Y - TR + 0.004], [0.2, Y - TR + 0.004], [0.2, Y - TR - 0.03], [0.17, Y - TR - 0.04], [0.09, Y - TR - 0.034]], { w: 0.024, rt: 0.008, rb: 0.012 });
  // Klappvisier: Korn mit Schutzring vorn, Lochkimme hinten (je auf Klappfuß)
  const ring = (z, ro, ri, post) => {
    k.rprof(R, 'blk', [[z - 0.007, Y + TR - 0.004], [z - 0.007, Y + TR + 0.008], [z + 0.007, Y + TR + 0.008], [z + 0.007, Y + TR - 0.004]], 0.03, 0, 0.002);
    k.box(R, 'blk', 0.008, SY - ro - (Y + TR + 0.008) + 0.002, 0.006, 0, (SY - ro + Y + TR + 0.008) / 2, z);
    k.fprof(R, 'blk', k.circle(0, SY, ro, 28), 0.004, z, 0.0004, [k.circle(0, SY, ri, 24, true)]);
    if (post) k.fprof(R, 'blk', [[-0.0012, SY - ri - 0.0004], [0.0012, SY - ri - 0.0004], [0.0009, SY], [-0.0009, SY]], 0.0025, z, 0.0003);
  };
  ring(-0.47, 0.0155, 0.0128, true);
  ring(0.02, 0.0115, 0.0062, false);   // Lochkimme: großes Loch (Geisterring), durch das man Ring und Ziel sieht
  k.anchor('grip', 0, -0.01, 0.026);
  R.userData.fore = fore;
  k.muzzle(0, Y, -0.642);
  R.userData.sightY = SY;
  R.userData.tubeY = Y; R.userData.tubeR = TR; R.userData.rear = 0.38;
}

/** Fliegende Geschosse für die Welt (einfaches Mesh, eigenes Material): Überkaliber-Rakete mit ausgeklappten Leitwerksflügeln bzw. 84-mm-Geschoss */
export function rocketMesh(kind) {
  const g = new THREE.Group();
  const M = (c, r = 0.6, m = 0.3) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const lathe = (pts, mat) => { const geo = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, -z)).reverse(), 20); geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); return m; };
  // Drehteile: Punkte (Radius, z) von vorn nach hinten; Höhe der Lathe = -z, umgedreht, damit die Normalen nach außen zeigen. Die Rakete fliegt entlang -Z
  if (kind === 'rpg') {
    lathe([[0, -0.29], [0.0065, -0.288], [0.0112, -0.28], [0.0086, -0.27], [0.0093, -0.214], [0.0115, -0.188], [0.021, -0.162], [0.033, -0.12], [0.0405, -0.07], [0.0425, -0.038], [0.0425, 0.048], [0.0215, 0.092], [0.0215, 0.1], [0, 0.1]], M(0x4c5536, 0.75, 0.05));
    lathe([[0, 0.098], [0.0196, 0.098], [0.0196, 0.5], [0.014, 0.52], [0, 0.52]], M(0x2e3033, 0.5, 0.7));
    const fin = new THREE.BoxGeometry(0.002, 0.055, 0.07);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(fin, M(0x2e3033, 0.5, 0.7)); const a = i / 4 * Math.PI * 2 + 0.4; f.position.set(Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0.48); f.rotation.z = a - Math.PI / 2; g.add(f); }
  } else {
    lathe([[0, -0.24], [0.012, -0.236], [0.024, -0.2], [0.035, -0.14], [0.041, -0.08], [0.042, 0.0], [0.042, 0.18], [0.03, 0.2], [0, 0.2]], M(0x3f4a33, 0.7, 0.1));
    const fin = new THREE.BoxGeometry(0.002, 0.04, 0.06);
    for (let i = 0; i < 6; i++) { const f = new THREE.Mesh(fin, M(0x2e3033, 0.5, 0.7)); const a = i / 6 * Math.PI * 2; f.position.set(Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0.17); f.rotation.z = a - Math.PI / 2; g.add(f); }
  }
  return g;
}

/** Kampfmesser (Klinge 175 mm mit Clip-Point, Parierelement, Griff aus Elastomer mit Fingermulden, Knauf):
 *  Ursprung in der Griffmitte, Klinge nach -Z, Schneide unten. */
export function buildKnife(k) {
  const R = k.root, cl = (v) => Math.min(1, Math.max(0, v));
  const BL = [[-0.057, 0.0105], [-0.158, 0.0105], [-0.186, 0.0075], [-0.212, 0.004], [-0.236, 0.0015], [-0.226, -0.006], [-0.21, -0.0125], [-0.185, -0.0172], [-0.14, -0.019], [-0.09, -0.019], [-0.066, -0.0175], [-0.057, -0.014]];
  // Klinge: am Rücken 5,5 mm stark, zur Schneide hin flach geschliffen
  k.rprof(R, 'stain2', BL, 0.0056, 0, 0.0004, { taper: (z, y) => 0.12 + 0.88 * cl((y + 0.02) / 0.022), crease: 0.35 });
  if (k.d) {
    for (const sx of [-1, 1]) k.box(R, 'dark', 0.0004, 0.0022, 0.085, sx * 0.0026, 0.0035, -0.112);                       // Hohlkehle
    k.rprof(R, 'steel', [[-0.062, -0.0172], [-0.14, -0.0188], [-0.185, -0.0168], [-0.21, -0.0122], [-0.226, -0.0058], [-0.228, -0.0035], [-0.21, -0.0098], [-0.185, -0.0145], [-0.14, -0.0165], [-0.062, -0.015]], 0.0012, 0, 0.0002);   // Schliff
  }
  // Parierelement
  k.cbox(R, 'gun', 0.014, 0.05, 0.0065, 0, -0.004, -0.0545, 0.0018);
  // Griff mit Fingermulden, Ringrillen, Fangriemenloch im Knauf
  const GP = [[-0.051, 0.0125], [0.058, 0.0125], [0.062, 0.009], [0.062, -0.012], [0.05, -0.016], [0.036, -0.0135], [0.024, -0.0165], [0.01, -0.0138], [-0.004, -0.0168], [-0.02, -0.0145], [-0.036, -0.017], [-0.051, -0.0158]];
  k.loftProfile(R, 'rubber2', GP, { w: (z) => 0.0105 + Math.sin(cl((z + 0.05) / 0.11) * Math.PI) * 0.0014, rt: 0.0085, rb: 0.0085, step: 0.004 });
  if (k.d) for (let i = 0; i < 7; i++) { const z = -0.038 + i * 0.013; k.loftProfile(R, 'dark', GP, { w: 0.0121 + Math.sin(cl((z + 0.05) / 0.11) * Math.PI) * 0.0014, rt: 0.0094, rb: 0.0094, from: z, to: z + 0.0016 }); }
  k.lathe(R, 'gun', [[0.0118, 0.061], [0.0124, 0.064], [0.0124, 0.072], [0.0105, 0.076]], 0, -0.0015, 22);
  if (k.d) k.cyl(R, 'dark', 0.0026, 0.026, 0, -0.0015, 0.069, 10, 0.0026, 'x');
  k.anchor('grip', 0, 0, 0);
  R.userData.fore = new THREE.Vector3(0, -0.04, -0.06);
  k.muzzle(0, 0.002, -0.236);
  R.userData.sightY = 0.0;
}
