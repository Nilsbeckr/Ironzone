import * as THREE from 'three';

// Heckler-&-Koch-Rollenverschluss-Familie, vermessen nach Foto/Silhouette (tools/vergleich.js):
// Kampfgewehr ≈ G3A3 (1025 mm, Lauf 450 mm), Maschinenpistole ≈ MP5A3 (550 mm eingeschoben, Lauf 225 mm).
// Gemeinsam: Blechgehäuse (oben gerundet) mit Längssicke, Spannrohr über dem Lauf mit Hebel links, Ringkorn, Trommel-Diopter,
// Kunststoff-Griffstück mit Pistolengriff. Große Teile als Lofts mit gerundeten Querschnitten.

const cl = (v) => Math.min(1, Math.max(0, v));

/** Ringkorn: Schutzring (Achse = Laufrichtung) mit Kornpfosten, Spitze genau auf der Visierlinie sy */
function hkHood(k, p, z, sy, ro, ri, d, postBot) {
  k.fprof(p, 'gun', k.circle(0, sy, ro, 40), d, z, 0.0008, [k.circle(0, sy, ri, 40)]);
  k.rprof(p, 'gun', [[z - 0.0016, postBot], [z - 0.0016, sy], [z + 0.0016, sy], [z + 0.0016, postBot]], 0.0024, 0, 0.0003);
}

/** Trommelvisier: Trommel quer zur Laufachse, Mittelblock mit Lochkimme (Bohrung auf der Visierlinie), Schutzohren, Sockel */
function hkDrum(k, p, z, sy, r, hole, baseY) {
  const w = 0.024, bw = 2 * (hole + 0.0016), bh = 2 * (hole + 0.0016);
  k.loftProfile(p, 'gun', [[z - 0.017, baseY - 0.002], [z - 0.015, sy - r * 0.45], [z + 0.015, sy - r * 0.45], [z + 0.019, baseY - 0.002]], { w: 0.013, rt: 0.003, rb: 0.001 });
  for (const sx of [-1, 1]) k.cyl(p, 'gun', r, (w - bw) / 2, sx * (bw / 2 + (w - bw) / 4), sy, z, 22, r, 'x');
  const bd = 2 * Math.sqrt(Math.max(1e-6, r * r - (bh / 2) ** 2)) * 0.97;
  k.fprof(p, 'gun', [[-bw / 2, sy - bh / 2], [bw / 2, sy - bh / 2], [bw / 2, sy + bh / 2], [-bw / 2, sy + bh / 2]], bd, z, 0.0005, [k.circle(0, sy, hole, 28)]);
  if (k.d) for (const sx of [-1, 1]) k.cyl(p, 'dark', r * 0.55, 0.0012, sx * (w / 2 + 0.0004), sy, z, 14, r * 0.55, 'x');
  for (const sx of [-1, 1]) k.rprof(p, 'gun', [[z - 0.015, baseY - 0.002], [z - 0.012, sy + r * 0.55], [z - 0.006, sy + r * 0.92], [z + 0.008, sy + r * 0.92], [z + 0.014, sy + r * 0.25], [z + 0.017, baseY - 0.002]], 0.0026, sx * (w / 2 + 0.0026), 0.0008);
}

/** Blechgehäuse mit Längssicke, Klauenaufnahmen, Auswurffenster (Verschluss sichtbar), Punktschweißungen; Griffstück mit Griff */
function hkBody(k, P, Z, Y, o) {
  const R = k.root, hw = o.w / 2;
  k.loftProfile(R, 'gun', P(o.recv), { w: hw, rt: o.rt, rb: 0.0016, seg: 4 });
  // Längssicke: leicht erhabener Streifen auf beiden Seiten
  k.loft(R, 'gun', [{ s: Z(o.rib[0]), a0: Y(o.rib[2] - 0.3), a1: Y(o.rib[2] + 0.3), w: hw + 0.0009, rt: 0.0012, rb: 0.0012 }, { s: Z(o.rib[1]), a0: Y(o.rib[2] - 0.3), a1: Y(o.rib[2] + 0.3), w: hw + 0.0009, rt: 0.0012, rb: 0.0012 }], { seg: 2 });
  const [p0, p1, ph0, ph1] = o.port, pl = (p1 - p0) / 100, pz = Z((p0 + p1) / 2);
  if (k.d) {
    k.box(R, 'dark', 0.001, (ph1 - ph0) / 100, pl, hw + 0.0002, Y((ph0 + ph1) / 2), pz);                          // Auswurffenster rechts
    for (const d of o.claws) for (const sx of [-1, 1]) k.oval(R, 'dark', Z(d) - 0.0045, Z(d) + 0.0045, Y(o.recv[2][1]) - o.rt - 0.0016, 0.003, sx * (hw + 0.0001), 0.0008);   // Klauenaufnahmen
    for (const [d, h] of o.pins) k.pin(R, 0.0028, 0, Y(h), Z(d), 'steel', o.w + 0.002);
    const sw = []; for (let d = o.recv[0][0] + 1.4; d < o.recv[3][0] - 1; d += 2.6) for (const sx of [-1, 1]) sw.push([sx * (hw + 0.0001), Y(o.recv[0][1] + 0.5), Z(d), sx]);
    k.rivets(R, 'gun', sw, 0.0014, 0.35);                                                                         // Punktschweißungen unten
    // Magazinhalter: Knopf rechts, Paddel hinter dem Magazin
    k.cyl(R, 'gun', 0.0042, 0.003, hw + 0.0015, Y(o.magBtn[1]), Z(o.magBtn[0]), 14, 0.0042, 'x');
    k.cyl(R, 'dark', 0.003, 0.0006, hw + 0.0031, Y(o.magBtn[1]), Z(o.magBtn[0]), 12, 0.003, 'x');
  }
  // Verschluss im Auswurffenster (läuft beim Schuss sichtbar zurück)
  const bl = pl - 0.038, bolt = k.part('bolt', hw + 0.0006, Y((ph0 + ph1) / 2), Z(p0) + 0.003 + bl / 2);
  k.loft(bolt, 'steel', [{ s: -bl / 2, a0: -(ph1 - ph0) / 200 * 0.62, a1: (ph1 - ph0) / 200 * 0.62, w: 0.0005, rt: 0.002 }, { s: bl / 2, a0: -(ph1 - ph0) / 200 * 0.62, a1: (ph1 - ph0) / 200 * 0.62, w: 0.0005, rt: 0.002 }]);
  if (k.d) k.box(bolt, 'dark', 0.0006, 0.002, bl * 0.6, 0.0003, -0.0015, 0);
  // Griffstück (Kunststoff) und Pistolengriff mit genarbter Fläche
  k.loftProfile(R, o.poly, P(o.housing), { w: o.hw2, rt: 0.0015, rb: 0.004, seg: 3 });
  const GP = P(o.grip);
  k.loftProfile(R, o.poly, GP, { axis: 'y', w: o.gw, rt: 0.0095, rb: 0.007, step: 0.004 });
  if (k.d) for (const sx of [-1, 1]) k.loftProfile(R, 'rubber', k.band(GP, 0.28, 0.66, { cut0: 0.016, cut1: 0.022 }), { axis: 'y', w: 0.00045, rt: 0.0004, c: sx * (o.gw - 0.0002) });
  // Abzugsbügel, Abzug, Sicherungshebel links (mit Achse), Haltebolzen des Griffstücks
  k.rprof(R, o.poly, P(o.guard), 0.012, 0, 0.0015, { holes: [P(o.guardHole)] });
  const t = k.part('trigger', 0, Y(o.trig[1]), Z(o.trig[0]));
  k.rprof(t, 'gun', [[-0.004, 0.001], [0.004, 0.001], [0.0045, -0.011], [0.001, -0.021], [-0.003, -0.022], [-0.002, -0.011]], 0.006, 0, 0.001);
  if (k.d) {
    const [sd, sh] = o.sel;
    k.rprof(R, 'gun', P([[sd - 0.5, sh + 0.2], [sd + 0.5, sh + 0.2], [sd - 0.3, sh - 2.8], [sd - 1.0, sh - 2.8]]), 0.0028, -o.hw2 - 0.0016, 0.0008);
    k.cyl(R, 'gun', 0.0042, 0.0026, -o.hw2 - 0.0008, Y(sh), Z(sd), 14, 0.0042, 'x');
    k.cyl(R, 'white', 0.0011, 0.0004, -o.hw2 - 0.0002, Y(sh - 1.6), Z(sd - 1.9), 8, 0.0011, 'x');   // Markierung "S" (weiß)
    k.cyl(R, 'red', 0.0011, 0.0004, -o.hw2 - 0.0002, Y(sh - 1.0), Z(sd - 2.4), 8, 0.0011, 'x');     // "F" (rot)
  }
}

/** G3A3: Schlitz-Mündungsfeuerdämpfer, Ringkorn, Spannrohr, schlanker Handschutz mit Lüftungsschlitzen, Blechgehäuse, Trommelvisier,
 *  Kunststoff-Griffstück mit Pistolengriff, gerades 20-Schuss-Magazin, fester Kunststoffschaft A3. Laufachse y = 0.075. */
export function buildBattle(k) {
  const R = k.root, SY = 0.123, Z = (d) => -0.64 + d / 100, Y = (h) => 0.075 + h / 100;
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  // Mündungsfeuerdämpfer mit Längsschlitzen und Bohrung, Lauf
  if (!k.att.muzzle) {
    k.lathe(R, 'gun', [[0.0043, -0.6395 + 0.006], [0.0043, -0.6395], [0.0098, -0.6395], [0.0105, -0.637], [0.0105, -0.592], [0.0085, -0.5865], [0.0068, -0.586]], 0, 0.075, 24);
    k.cyl(R, 'dark', 0.0044, 0.002, 0, 0.075, -0.6395 + 0.006, 14);
    if (k.d) for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; k.box(R, 'dark', 0.0022, 0.0022, 0.026, Math.cos(a) * 0.0097, 0.075 + Math.sin(a) * 0.0097, -0.6255, 0, 0, a); }
  }
  k.cyl(R, 'gun', 0.0068, 0.39, 0, 0.075, -0.391, 16);
  // Kornträger (um den Lauf gerundet) mit Ringkorn, Riemenbügel links
  k.loftProfile(R, 'gun', P([[12.3, -1.1], [12.3, 1.0], [12.8, 1.6], [13.2, 3.65], [16.6, 3.65], [16.6, -1.5], [16, -1.6], [12.8, -1.6]]), { w: 0.012, rt: 0.004, rb: 0.007 });
  hkHood(k, R, Z(14.4), SY, 0.0135, 0.011, 0.011, Y(3.4));
  if (k.d) { k.ring(R, 'steel', 0.0065, 0.0014, -0.0135, Y(0.2), Z(15.2), 'x'); k.pin(R, 0.0012, 0, Y(-0.6), Z(13.4), 'steel', 0.0244); }
  // Spannrohr mit Schlitz links, Spannhebel (beim Nachladen zurückgezogen)
  k.cyl(R, 'gun', 0.0098, Z(44) - Z(16.4), 0, Y(2.53), (Z(16.4) + Z(44)) / 2, 22);
  if (k.d) k.box(R, 'dark', 0.0012, 0.0032, Z(28.5) - Z(17.4), -0.0094, Y(2.45), (Z(17.4) + Z(28.5)) / 2);
  const ch = k.part('charge', -0.0112, Y(2.6), Z(19));
  k.rprof(ch, 'gun', [[0.004, -0.003], [0.004, 0.003], [-0.03, 0.004], [-0.034, 0.0], [-0.03, -0.004]], 0.0035, -0.0016, 0.001);
  { const kn = k.lathe(ch, 'gun', [[0.0001, -0.006], [0.0034, -0.0058], [0.0044, -0.003], [0.0044, 0.003], [0.0034, 0.0058], [0.0001, 0.006]], 0, 0, 14); kn.position.set(-0.008, 0, -0.031); kn.rotation.set(0, Math.PI / 2, 0); }
  // Schlanker Handschutz (Kunststoff, rund) mit Lüftungsschlitzen und Halteband
  k.loftProfile(R, 'hkgreen', P([[16.6, 1.6], [43.8, 1.6], [43.8, -1.9], [40, -1.95], [30, -1.75], [20, -1.55], [17.2, -1.45], [16.6, -1.1]]), { w: (z) => 0.0198 + cl((z - Z(17)) / 0.25) * 0.0022, rt: 0.012, rb: 0.0095 });
  if (k.d) for (const sx of [-1, 1]) for (let i = 0; i < 8; i++) { const z = Z(19.6 + i * 2.9); k.oval(R, 'dark', z - 0.009, z + 0.009, Y(-0.3), 0.0052, sx * (0.0201 + cl((z - Z(17)) / 0.25) * 0.0022), 0.001); }
  // Gehäuse, Griffstück, Bedienelemente
  hkBody(k, P, Z, Y, {
    w: 0.034, rt: 0.0085, recv: [[43.6, -2.1], [43.6, 3.3], [44, 3.6], [76.6, 3.6], [76.6, -2.1]], rib: [44.5, 75.5, 0], port: [49.75, 57.25, 1.0, 2.35],
    claws: [47, 65.5], pins: [[57.6, -1.1], [75.2, -1.1]], magBtn: [57.0, -1.0],
    poly: 'hkgreen', hw2: 0.0168, gw: 0.0148,
    housing: [[55.6, -2.1], [55.6, -6.6], [56.4, -7.3], [57.6, -7.3], [58.2, -6.4], [70.4, -6.4], [70.6, -5.2], [71.2, -4.4], [72.2, -3.8], [76.5, -3.8], [76.5, -2.1]],
    grip: [[64.6, -6.0], [66, -8.8], [67, -10.7], [68, -12.9], [68.8, -14.6], [69.6, -15.2], [71, -14.7], [72.6, -13.7], [73.5, -12.4], [73.2, -11.3], [72, -9.6], [71, -8.3], [70.2, -6.6], [70.4, -6.0]],
    guard: [[58.6, -6.2], [59.2, -9.2], [60, -9.8], [64.6, -9.8], [65.3, -9.3], [65.6, -6.2]], guardHole: [[59.9, -6.6], [60.4, -9.0], [64.2, -9.0], [64.7, -6.6]],
    trig: [61.4, -6.4], sel: [68.9, -3.4],
  });
  // Paddel-Magazinhalter hinter dem Magazin
  if (k.d) k.loftProfile(R, 'gun', P([[55.7, -2.1], [56.5, -2.1], [56.5, -3.6], [56.0, -4.0], [55.7, -3.6]]), { w: 0.006, rt: 0.002, rb: 0.002 });
  // Trommelvisier (Lochkimme auf der Visierlinie)
  hkDrum(k, R, Z(70.4), SY, 0.011, 0.005, Y(3.6));
  // Magazin (20 Schuss, Aluminium, gerade) mit Sicken und Bodenblech
  const mag = k.part('mag', 0, Y(-2.1), Z(52.6));
  const M = (pts) => pts.map(([d, h]) => [Z(d) - Z(52.6), Y(h) - Y(-2.1)]);
  const MP = M([[49.4, -2.0], [55.8, -2.0], [55.6, -15.6], [55.1, -16.0], [49.0, -15.3], [48.2, -14.8], [48.0, -14.2], [48.5, -9], [49.2, -4]]);
  k.loftProfile(mag, 'gun', MP, { axis: 'y', w: 0.0134, rt: 0.003, rb: 0.0042, step: 0.004 });
  if (k.d) {
    for (const sx of [-1, 1]) for (const [f0, f1] of [[0.24, 0.34], [0.6, 0.7]]) k.loftProfile(mag, 'gun', k.band(MP, f0, f1, { cut0: 0.012, cut1: 0.012 }), { axis: 'y', w: 0.0008, rt: 0.0007, c: sx * 0.0135 });
    k.loft(mag, 'dark', [{ s: Z(48.3) - Z(52.6), a0: Y(-15.0) - Y(-2.1), a1: Y(-14.85) - Y(-2.1), w: 0.0136, rt: 0.0001 }, { s: Z(55.5) - Z(52.6), a0: Y(-15.55) - Y(-2.1), a1: Y(-15.4) - Y(-2.1), w: 0.0136, rt: 0.0001 }]);
  }
  // Fester Kunststoffschaft A3 (gerundet, nach hinten breiter), Gummikappe, Schaftschrauben, Riemenhaken links
  const stock = k.part('stock');
  k.loftProfile(stock, 'hkgreen', P([[76, 3.55], [77, 3.1], [78, 2.4], [79, 1.5], [80, 1.0], [81, 0.8], [82, 0.6], [88, 0.6], [96, 0.7], [100, 0.8], [101.3, 0.75], [101.3, -10.3], [101, -10.4], [95, -9.0], [90, -7.4], [85, -5.8], [81, -4.4], [79, -3.85], [76, -3.75]]),
    { w: (z) => 0.0172 + cl((z - Z(77)) / 0.12) * 0.0048, rt: (z) => 0.007 + cl((z - Z(80)) / 0.1) * 0.005, rb: 0.009, step: 0.006 });
  k.loftProfile(stock, 'rubber', P([[101.2, 0.8], [102.4, 0.8], [102.5, -10.3], [101.2, -10.4]]), { w: 0.0226, rt: 0.008, rb: 0.007 });
  if (k.d) {
    for (const h of [-3.2, -7.0]) { k.pin(stock, 0.0032, 0, Y(h), Z(96.5), 'dark', 0.0446); }
    k.ring(stock, 'steel', 0.0068, 0.0014, -0.023, Y(-3.0), Z(92), 'x');
    for (const sx of [-1, 1]) k.oval(stock, 'dark', Z(84), Z(94), Y(-2.2), 0.0055, sx * 0.0205, 0.0008);   // Griffmulde
  }
  k.anchor('grip', 0, -0.022, 0.056);
  k.anchor('fore', -0.01, 0.053, -0.33);
  k.muzzle(0, 0.075, -0.64);
  R.userData.mounts = {
    top: { kind: 'claw', base: Y(3.6), y: Y(3.6) + 0.026, z0: Z(45.2), z1: Z(67.4), zr: Z(67.0) },
    muzzle: { y: 0.075, z: -0.586, r: 0.0068, cal: '762' },
    under: { y: Y(-1.6), z0: Z(12.6), z1: Z(16.6), len: 0.2 },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.018, Y(1.7), Z(53.5));
  R.userData.magWell = new THREE.Vector3(0, Y(-2.1), Z(52.6));
}

/** MP5A3 (Schulterstütze eingeschoben): Lauf mit 3 Warzen, Ringkorn, Spannrohr mit Hebel links, schlanker Handschutz,
 *  Blechgehäuse, Trommelvisier, Kunststoff-Griffstück mit Paddel-Magazinhalter, gebogenes 30-Schuss-Magazin. Laufachse y = 0.07. */
export function buildSMG(k) {
  const R = k.root, SY = 0.126, Z = (d) => -0.365 + d / 100, Y = (h) => 0.07 + h / 100;
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  // Lauf mit Warzen (für Anbauteile) und Bohrung
  k.lathe(R, 'gun', [[0.0042, Z(0) + 0.005], [0.0042, Z(0)], [0.0074, Z(0)], [0.0079, Z(0.3)], [0.0079, Z(7)]], 0, 0.07, 22);
  k.cyl(R, 'dark', 0.0043, 0.002, 0, 0.07, Z(0) + 0.005, 14);
  if (k.d) for (let i = 0; i < 3; i++) {   // drei Warzen am Lauf
    const a = Math.PI / 2 + i * Math.PI * 2 / 3, m = k.loft(R, 'gun', [{ s: Z(2.5), a0: -0.002, a1: 0.002, w: 0.0026, rt: 0.0012 }, { s: Z(3.6), a0: -0.002, a1: 0.002, w: 0.0026, rt: 0.0012 }]);
    m.geometry.translate(0, 0.0092, 0); m.geometry.rotateZ(a - Math.PI / 2); m.position.y = 0.07;
  }
  k.cyl(R, 'gun', 0.0072, Z(30) - Z(6.5), 0, 0.07, (Z(6.5) + Z(30)) / 2, 16);
  // Kornträger mit Ringkorn
  k.loftProfile(R, 'gun', P([[4.6, -1.0], [4.6, 1.4], [5.0, 4.45], [6.7, 4.45], [7.0, 3.6], [7.0, -1.0]]), { w: 0.0098, rt: 0.003, rb: 0.006 });
  hkHood(k, R, Z(5.75), SY, 0.0125, 0.0098, 0.0105, Y(4.3));
  // Spannrohr mit Schlitz, Spannhebel links
  k.cyl(R, 'gun', 0.0105, Z(24.6) - Z(6.6), 0, Y(2.75), (Z(6.6) + Z(24.6)) / 2, 22);
  if (k.d) k.box(R, 'dark', 0.0012, 0.0032, Z(19.5) - Z(10.5), -0.0101, Y(2.65), (Z(10.5) + Z(19.5)) / 2);
  const ch = k.part('charge', -0.0106, Y(2.9), Z(14.6));   // Hebel liegt am Spannrohr an
  k.rprof(ch, 'gun', [[0.003, -0.0028], [0.003, 0.0028], [-0.026, 0.0036], [-0.03, 0.0], [-0.026, -0.0036]], 0.0032, -0.0016, 0.0009);
  { const kn = k.lathe(ch, 'gun', [[0.0001, -0.0055], [0.003, -0.0053], [0.0039, -0.003], [0.0039, 0.003], [0.003, 0.0053], [0.0001, 0.0055]], 0, 0, 14); kn.position.set(-0.0075, 0, -0.027); kn.rotation.set(0, Math.PI / 2, 0); }
  // Schlanker Handschutz (Kunststoff, rund) mit Griffrillen
  k.loftProfile(R, 'blk', P([[7, 1.6], [24.6, 1.6], [24.6, -3.35], [20, -3.0], [14, -2.5], [9, -2.0], [7.4, -1.85], [7, -1.4]]), { w: (z) => 0.0185 + cl((z - Z(8)) / 0.15) * 0.0018, rt: 0.012, rb: 0.0095 });
  if (k.d) for (const sx of [-1, 1]) for (const h of [0.0, -0.9]) k.loft(R, 'dark', [{ s: Z(9.5), a0: Y(h) - 0.0009, a1: Y(h) + 0.0009, w: 0.0001, rt: 0.0001, c: sx * (0.0188) }, { s: Z(23.5), a0: Y(h) - 0.0009, a1: Y(h) + 0.0009, w: 0.0001, rt: 0.0001, c: sx * (0.0204) }], { seg: 1 });
  // Gehäuse, Griffstück, Bedienelemente
  hkBody(k, P, Z, Y, {
    w: 0.031, rt: 0.0078, recv: [[24.4, -3.2], [24.4, 3.9], [24.8, 4.2], [49.6, 4.2], [49.6, -3.3]], rib: [25, 49, 0.85], port: [31.1, 36.9, 1.4, 2.65],
    claws: [27.5, 38.5], pins: [[31, -1.8], [48.6, -1.8]], magBtn: [30.4, -2.3],
    poly: 'blk', hw2: 0.0155, gw: 0.0145,
    housing: [[29.6, -3.2], [29.6, -5.8], [30.4, -6.5], [43.0, -6.5], [43.2, -4.5], [44.2, -4.0], [45.5, -3.6], [49.6, -3.6], [49.6, -3.2]],
    grip: [[38.6, -6.0], [39, -9.9], [40, -11.8], [41, -14.1], [41.7, -15.9], [42.4, -16.6], [43.3, -16.3], [44.3, -15.6], [45.3, -14.9], [46.3, -14.2], [46.4, -12.9], [45.6, -11.2], [44.6, -9.6], [43.6, -8.0], [42.9, -6.6], [43.0, -6.0]],
    guard: [[32, -6.3], [32.6, -9.6], [33.4, -10.5], [37.8, -10.5], [38.6, -9.8], [38.7, -6.3]], guardHole: [[33.2, -6.7], [33.6, -9.5], [37.6, -9.5], [38.0, -6.7]],
    trig: [35.2, -6.5], sel: [41.1, -3.8],
  });
  // Paddel-Magazinhalter
  k.loftProfile(R, 'blk', P([[29.6, -5.0], [30.7, -5.0], [30.7, -7.6], [30.2, -8.3], [29.7, -8.0]]), { w: 0.0068, rt: 0.002, rb: 0.003 });
  // Trommelvisier
  hkDrum(k, R, Z(42.4), SY, 0.0105, 0.0055, Y(4.2));
  // Gebogenes 30-Schuss-Magazin (Stahl) mit Sicken und Bodenblech
  const mag = k.part('mag', 0, Y(-3.2), Z(27.4));
  const M = (pts) => pts.map(([d, h]) => [Z(d) - Z(27.4), Y(h) - Y(-3.2)]);
  const MP = M([[25.2, -3.1], [29.5, -3.1], [29.0, -6.3], [28.0, -9.4], [27.0, -12.7], [26.0, -15.3], [25.0, -17.6], [24.0, -19.8], [23.2, -21.2], [22.0, -20.9], [21.0, -20.3], [20.6, -19.3],
    [21.0, -18.0], [22.0, -16.0], [23.0, -13.7], [24.0, -11.1], [25.0, -7.8]]);
  k.loftProfile(mag, 'gun', MP, { axis: 'y', w: 0.0118, rt: 0.0026, rb: 0.0045, step: 0.004 });
  if (k.d) for (const sx of [-1, 1]) for (const [f0, f1] of [[0.22, 0.31], [0.62, 0.71]]) k.loftProfile(mag, 'gun', k.band(MP, f0, f1, { cut0: 0.016, cut1: 0.012 }), { axis: 'y', w: 0.0008, rt: 0.0007, c: sx * 0.0119 });
  k.loftProfile(mag, 'gun', M([[22.4, -19.6], [23.8, -21.6], [21.6, -21.4], [20.2, -19.7]]), { w: 0.0125, rt: 0.0012, rb: 0.003 });
  // Schiebeschaft A3 eingeschoben: Holme an den Gehäuseseiten, Schulterstütze (Stahlblech) mit Gummikappe
  const stock = k.part('stock');
  for (const sx of [-1, 1]) for (const h of [2.4, -1.7]) k.loft(stock, 'steel', [{ s: Z(30), a0: Y(h) - 0.0021, a1: Y(h) + 0.0021, w: 0.0015, rt: 0.0012, c: sx * 0.0168 }, { s: Z(51), a0: Y(h) - 0.0021, a1: Y(h) + 0.0021, w: 0.0015, rt: 0.0012, c: sx * 0.0168 }]);
  k.rprof(stock, 'gun', P([[49.6, 3.0], [51.2, 3.0], [54.0, 2.0], [54.0, -7.6], [53.2, -7.9], [53.0, -6.8], [53.2, -2.0], [51.2, -2.4], [49.6, -2.4]]), 0.04, 0, 0.003,
    { holes: [P([[50.6, 1.6], [52.4, 1.2], [52.4, -1.0], [50.6, -1.1]])] });
  k.loftProfile(stock, 'rubber', P([[53.8, 2.1], [55.0, 1.5], [55.0, -7.8], [54.4, -8.3], [53.8, -8.0]]), { w: 0.021, rt: 0.007, rb: 0.007 });
  k.anchor('grip', 0, -0.028, 0.054);
  k.anchor('fore', -0.01, 0.045, -0.215);
  k.muzzle(0, 0.07, -0.365);
  R.userData.mounts = {
    top: { kind: 'claw', base: Y(4.2), y: Y(4.2) + 0.024, z0: Z(25.8), z1: Z(40.4), zr: Z(40.0) },
    muzzle: { y: 0.07, z: Z(0), r: 0.0079, cal: '9' },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.016, Y(2.0), Z(34));
  R.userData.magWell = new THREE.Vector3(0, Y(-3.2), Z(27.4));
}
