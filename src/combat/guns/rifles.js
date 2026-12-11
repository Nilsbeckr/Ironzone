import * as THREE from 'three';
import { basic } from './kit.js';
import { lensMaterial } from './sights.js';

// Gemeinsame Anbauteile: Holo-Visier, Röhren-Rotpunkt, Zweibein.

/** Abgerundetes Rechteck als Punktliste (Frontprofile, Fenster) */
function rrect(cx, cy, hw, hh, r, n = 5) {
  const out = [];
  for (const [qx, qy, a0] of [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, Math.PI * 1.5]]) {
    for (let i = 0; i <= n; i++) { const a = a0 + i / n * Math.PI / 2; out.push([cx + qx * (hw - r) + Math.cos(a) * r, cy + qy * (hh - r) + Math.sin(a) * r]); }
  }
  return out;
}

/** Holographisches Visier (EOTech-Art): Sockel mit querliegendem Batteriefach, Schutzhaube aus Front- und Heckrahmen mit Dach
 *  (seitlich geschlossen), Front- und Fensterglas, Bedientasten hinten, Justierschrauben, Klemme mit Rändelmutter. cy = Visierlinie */
export function holo(k, p, z, baseY, cy) {
  const hw = 0.0165, hh = 0.0135, ow = 0.0215, wb = cy - hh - 0.003, top = cy + hh + 0.004, zA = z - 0.024, zB = z + 0.013, zf = z - 0.03, zr = z + 0.044;
  // Sockel: vorn schräg, hinten mit Tastenfeld; Klemmbacken greifen um die Schiene
  k.loftProfile(p, 'blk', [[zf, baseY - 0.003], [zf, wb - 0.008], [zf + 0.006, wb + 0.0004], [zr - 0.006, wb + 0.0004], [zr, wb - 0.005], [zr, baseY - 0.003]], { w: 0.0182, rt: 0.0035, rb: 0.0015 });
  for (const sx of [-1, 1]) k.loft(p, 'blk', [{ s: z - 0.012, a0: baseY - 0.0075, a1: baseY + 0.001, w: 0.0016, rt: 0.0008, rb: 0.001, c: sx * 0.0121 }, { s: z + 0.03, a0: baseY - 0.0075, a1: baseY + 0.001, w: 0.0016, rt: 0.0008, rb: 0.001, c: sx * 0.0121 }], { seg: 2 });
  // Haube: Front- und Heckrahmen (Bogen mit Fenster), Dach dazwischen, geschlossene Seitenwände
  const arch = [[-ow, wb], [ow, wb]];
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; arch.push([ow - 0.009 + Math.cos(a) * 0.009, top - 0.009 + Math.sin(a) * 0.009]); }
  for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 + i / 6 * Math.PI / 2; arch.push([-ow + 0.009 + Math.cos(a) * 0.009, top - 0.009 + Math.sin(a) * 0.009]); }
  const win = rrect(0, cy, hw, hh, 0.0032);
  k.fprof(p, 'blk', arch, 0.0055, zA, 0.0006, [win]);
  k.fprof(p, 'blk', arch, 0.0045, zB, 0.0006, [win]);
  k.loft(p, 'blk', [{ s: zA, a0: cy + hh + 0.0004, a1: top - 0.0003, w: ow - 0.0004, rt: 0.0088, rb: 0.0004 }, { s: zB, a0: cy + hh + 0.0004, a1: top - 0.0003, w: ow - 0.0004, rt: 0.0088, rb: 0.0004 }], { seg: 4 });
  for (const sx of [-1, 1]) {
    k.loft(p, 'blk', [{ s: zA, a0: wb - 0.0005, a1: top - 0.0075, w: 0.0015, rt: 0.0004, rb: 0.0005, c: sx * (ow - 0.0015) }, { s: zB, a0: wb - 0.0005, a1: top - 0.0075, w: 0.0015, rt: 0.0004, rb: 0.0005, c: sx * (ow - 0.0015) }], { seg: 2 });
    if (k.d) k.oval(p, 'dark', zA + 0.008, zB - 0.008, cy, 0.009, sx * (ow + 0.0001), 0.0005);   // eingefräste Mulde in der Seitenwand
  }
  // Batteriefach quer im Sockel vorn, Deckel rechts mit Rändel
  k.cyl(p, 'blk', 0.0074, 0.0042, 0.0182 + 0.002, (baseY + wb) / 2 - 0.001, z - 0.012, 18, 0.0074, 'x');
  if (!k.d) return;
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; k.box(p, 'dark', 0.0042, 0.0009, 0.0009, 0.0204, (baseY + wb) / 2 - 0.001 + Math.cos(a) * 0.0074, z - 0.012 + Math.sin(a) * 0.0074, a); }
  k.cyl(p, 'dark', 0.0032, 0.0006, 0.0228, (baseY + wb) / 2 - 0.001, z - 0.012, 12, 0.0032, 'x');
  // Fensterglas mit dem Absehen (hinten; ein zweites, vorderes Glas würde das Bild zu stark abdunkeln); Innenseiten der Rahmen dunkel
  const shape = new THREE.Shape(); win.forEach(([x, y], i) => (i ? shape.lineTo(x * 0.99, y) : shape.moveTo(x * 0.99, y)));
  { const g = new THREE.Mesh(new THREE.ShapeGeometry(shape), lensMaterial([180, 190, 255], true)); g.position.z = zB - 0.0005; p.add(g); }
  for (const zz of [zA + 0.0029, zB - 0.0024]) k.fprof(p, 'dark', rrect(0, cy, hw + 0.0002, hh + 0.0002, 0.0034), 0.0004, zz, 0, [rrect(0, cy, hw - 0.0004, hh - 0.0004, 0.003)]);
  // Tastenfeld hinten (Pfeile hoch/runter, Nachtsicht), Justierschrauben rechts, Rändelmutter der Klemme links
  for (const [x, w] of [[-0.0085, 0.0068], [0, 0.0068], [0.0085, 0.0052]]) { k.loft(p, 'rubber', [{ s: zr - 0.0012, a0: wb - 0.0105, a1: wb - 0.0045, w: w / 2, rt: 0.0016, rb: 0.0016, c: x }, { s: zr + 0.0014, a0: wb - 0.0099, a1: wb - 0.0051, w: w / 2 - 0.0005, rt: 0.0013, rb: 0.0013, c: x }], { seg: 3 }); }
  for (const [x, rz] of [[-0.0085, 0], [0, Math.PI]]) { const t = k.mesh(p, new THREE.ConeGeometry(0.0015, 0.0018, 3), 'dark'); t.position.set(x, wb - 0.0075, zr + 0.0015); t.rotation.set(Math.PI / 2, 0, rz); }
  k.box(p, 'dark', 0.0018, 0.0018, 0.0003, 0.0085, wb - 0.0075, zr + 0.0015);
  for (const [dz, dy] of [[0.024, 0.0045], [0.034, 0.0045]]) { k.cyl(p, 'steel', 0.0022, 0.001, 0.0185, wb - dy, z + dz, 12, 0.0022, 'x'); k.box(p, 'dark', 0.0006, 0.0032, 0.0006, 0.019, wb - dy, z + dz); }
  for (const [dz, t] of [[0.022, 'UP'], [0.032, 'R']]) k.box(p, 'white', 0.0002, 0.0005, 0.003, 0.0183, wb - 0.0082, z + dz);
  k.cyl(p, 'steel', 0.0024, 0.034, 0, baseY - 0.0035, z + 0.016, 10, 0.0024, 'x');
  k.cyl(p, 'blk', 0.0062, 0.0062, -0.0182 - 0.0032, baseY - 0.0035, z + 0.016, 18, 0.0062, 'x');
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.box(p, 'dark', 0.006, 0.0009, 0.0009, -0.0214, baseY - 0.0035 + Math.cos(a) * 0.0062, z + 0.016 + Math.sin(a) * 0.0062, a); }
  // Zierfugen an den Sockelseiten
  for (const sx of [-1, 1]) k.box(p, 'dark', 0.0004, 0.0006, zr - zf - 0.02, sx * 0.0183, wb - 0.0028, (zf + zr) / 2 + 0.004);
  // Absehen (nur für Waffenbilder; die Ego-Ansicht zeichnet es optisch im Unendlichen)
  const red = basic(0xff2a1a, 3);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.0031, 0.0036, 32), red); ring.position.set(0, cy, zB - 0.001); ring.userData.retDot = true; p.add(ring);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.00065, 10), red); dot.position.set(0, cy, zB - 0.001); dot.userData.retDot = true; p.add(dot);
}

/** Rotpunkt in Röhrenbauweise (Aimpoint-CompM-Art): Rohr mit Wandstärke (man blickt hindurch), Objektiv- und Okularglas,
 *  Türme mit angebundenen Kappen, Helligkeitsdrehschalter und Batteriefach links, Ringmontage mit Distanzstück und Rändelknopf rechts */
export function aimpoint(k, p, z, baseY, cy) {
  const ro = 0.0195, ri = 0.0158, len = 0.12, z0 = z - len / 2, z1 = z + len / 2;
  k.lathe(p, 'blk', [[ri, z0 + 0.004], [ri + 0.0007, z0], [ro - 0.0009, z0], [ro, z0 + 0.0012], [ro, z0 + 0.021], [ro - 0.0018, z0 + 0.025], [ro - 0.0018, z1 - 0.025], [ro, z1 - 0.021], [ro, z1 - 0.0012],
    [ro - 0.0009, z1], [ri + 0.0007, z1], [ri, z1 - 0.004], [ri, z0 + 0.004]], 0, cy, 34);   // geschlossener Umriss mit Innenwand
  // Turmsattel (Höhe oben, Seite rechts) mit Kappen
  const tz = z + 0.004, rs = ro - 0.0018;
  // (Sattelblöcke sitzen außerhalb der Bohrung ri, sonst wäre der Durchblick verdeckt)
  k.loft(p, 'blk', [{ s: tz - 0.016, a0: cy + ri + 0.0006, a1: cy + rs + 0.003, w: 0.0108, rt: 0.0045, rb: 0.001 }, { s: tz + 0.016, a0: cy + ri + 0.0006, a1: cy + rs + 0.003, w: 0.0108, rt: 0.0045, rb: 0.001 }], { seg: 4 });
  k.loft(p, 'blk', [{ s: tz - 0.016, a0: cy - 0.0108, a1: cy + 0.0108, w: (rs + 0.003 - ri - 0.0006) / 2, rt: 0.0045, rb: 0.0045, c: (rs + 0.003 + ri + 0.0006) / 2 }, { s: tz + 0.016, a0: cy - 0.0108, a1: cy + 0.0108, w: (rs + 0.003 - ri - 0.0006) / 2, rt: 0.0045, rb: 0.0045, c: (rs + 0.003 + ri + 0.0006) / 2 }], { seg: 4 });
  k.cyl(p, 'blk', 0.0088, 0.009, 0, cy + rs + 0.0068, tz, 18, 0.0088, 'y');
  k.cyl(p, 'blk', 0.0088, 0.009, rs + 0.0068, cy, tz, 18, 0.0088, 'x');
  // Batteriefach links unten (liegt längs), Helligkeitsschalter links oben
  k.cyl(p, 'blk', 0.0072, 0.04, -ro - 0.003, cy - 0.0075, z - 0.004, 18);
  k.cyl(p, 'blk', 0.0094, 0.0075, -rs - 0.004, cy + 0.008, tz, 20, 0.0094, 'x');
  // Ringmontage: geteilter Ring um das Rohr (hohl, damit der Durchblick frei bleibt), Distanzstück, Schienenklemme
  const mz = z + 0.03, rr = ro + 0.0028;
  k.lathe(p, 'gun', [[ro - 0.0018, mz - 0.008], [rr, mz - 0.008], [rr, mz + 0.008], [ro - 0.0018, mz + 0.008], [ro - 0.0018, mz - 0.008]], 0, cy, 34);
  k.loft(p, 'gun', [{ s: mz - 0.008, a0: baseY - 0.003, a1: cy - ro + 0.002, w: 0.0128, rt: 0.002, rb: 0.0015 }, { s: mz + 0.008, a0: baseY - 0.003, a1: cy - ro + 0.002, w: 0.0128, rt: 0.002, rb: 0.0015 }], { seg: 2 });
  k.loft(p, 'gun', [{ s: mz - 0.011, a0: baseY - 0.0075, a1: baseY + 0.004, w: 0.0135, rt: 0.002, rb: 0.0012 }, { s: mz + 0.011, a0: baseY - 0.0075, a1: baseY + 0.004, w: 0.0135, rt: 0.002, rb: 0.0012 }], { seg: 2 });
  k.cyl(p, 'blk', 0.0068, 0.008, 0.0135 + 0.004, baseY - 0.002, mz, 18, 0.0068, 'x');
  if (!k.d) return;
  // Rändel an Kappen, Schalter, Batteriedeckel und Klemmknopf
  const knurlX = (n, r, x0, x1, y, zz) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; k.box(p, 'dark', x1 - x0, 0.0009, 0.0009, (x0 + x1) / 2, y + Math.cos(a) * r, zz + Math.sin(a) * r, a); } };
  knurlX(18, 0.0088, rs + 0.0028, rs + 0.0106, cy, tz); knurlX(20, 0.0094, -rs - 0.0076, -rs - 0.0006, cy + 0.008, tz); knurlX(18, 0.0068, 0.0141, 0.0209, baseY - 0.002, mz);
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; k.box(p, 'dark', 0.0009, 0.0078, 0.0009, Math.cos(a) * 0.0088, cy + rs + 0.0068, tz + Math.sin(a) * 0.0088, 0, -a, 0); }
  k.knurl(p, 'dark', 20, 0.0072, z - 0.026, z - 0.02, -ro - 0.003, cy - 0.0075, 0.0009, 0.0007);
  // Rastmarken am Helligkeitsschalter, Kappenhalter (Bänder zwischen den Kappen)
  for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; k.box(p, 'white', 0.0002, 0.0005, 0.0012, -rs - 0.0081, cy + 0.008 + Math.cos(a) * 0.0062, tz + Math.sin(a) * 0.0062, a); }
  k.box(p, 'rubber', 0.0012, 0.0011, 0.018, rs * 0.7, cy + rs * 0.72, tz - 0.012, 0.0, 0.0, -0.75);
  // Ringschrauben oben, Querbolzen der Klemme
  for (const dz of [-0.0045, 0.0045]) k.cyl(p, 'steel', 0.0018, 0.0016, 0, cy + rr + 0.0004, mz + dz, 10, 0.0018, 'y');
  k.cyl(p, 'steel', 0.0028, 0.03, 0, baseY - 0.002, mz, 10, 0.0028, 'x');
  // Gläser (vorn mit Leuchtpunkt) und aufgeklappte, durchsichtige Frontkappe
  const lensF = new THREE.Mesh(new THREE.CircleGeometry(ri, 32), lensMaterial()); lensF.position.set(0, cy, z0 + 0.006); p.add(lensF);
  const lensR = new THREE.Mesh(new THREE.CircleGeometry(ri, 32), lensMaterial([190, 170, 255])); lensR.position.set(0, cy, z1 - 0.006); p.add(lensR);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0009, 12), basic(0xff2a1a, 4)); dot.position.set(0, cy, z0 + 0.0065); dot.userData.retDot = true; p.add(dot);
  k.ring(p, 'rubber', ro + 0.0009, 0.0011, 0, cy, z0 + 0.012, 'z');
  const cap = new THREE.Group(); cap.position.set(0, cy + ro + 0.0024, z0 + 0.008); cap.rotation.x = 2.45; p.add(cap);
  k.lathe(cap, 'rubber', [[0, 0.0004], [ro + 0.0016, 0.0004], [ro + 0.0016, -0.008], [ro - 0.0002, -0.0088], [ro - 0.0002, -0.0012], [0, -0.0012]], 0, -ro - 0.0024, 34);
  k.box(cap, 'rubber', 0.008, 0.0028, 0.009, 0, 0.0004, -0.004);
  k.box(p, 'rubber', 0.008, 0.0016, 0.007, 0, cy + ro + 0.0012, z0 + 0.0105);
  k.ring(p, 'rubber', ro + 0.0009, 0.0011, 0, cy, z1 - 0.012, 'z');
}

/** Zweibein; Beine = bewegliche Teile 'bipodL'/'bipodR'. fwd = eingeklappt nach vorn zur Mündung (Harris-Art, M82),
 *  sonst nach hinten (MG-Zweibein). Die Ego-Ansicht klappt sie in Richtung leg.userData.fold aus. */
export function bipod(k, R, x, y, z, key = 'gun', len = 0.19, fwd = false) {
  const f = fwd ? -1 : 1;
  k.cyl(R, key, 0.0105, 2 * x + 0.016, 0, y + 0.004, z, 16, 0.0105, 'x');           // Lagerblock quer
  k.loft(R, key, [{ s: z - 0.012, a0: y + 0.004, a1: y + 0.016, w: 0.009, rt: 0.002, rb: 0.003 }, { s: z + 0.012, a0: y + 0.004, a1: y + 0.016, w: 0.009, rt: 0.002, rb: 0.003 }], { seg: 2 });
  if (k.d) { k.cyl(R, 'steel', 0.0035, 0.004, 0.0105 + x, y + 0.004, z, 10, 0.0035, 'x'); k.cyl(R, 'steel', 0.0035, 0.004, -0.0105 - x, y + 0.004, z, 10, 0.0035, 'x'); }
  for (const sx of [-1, 1]) {
    const leg = k.part(sx < 0 ? 'bipodL' : 'bipodR', sx * x, y, z); leg.userData.fold = f;
    k.cyl(leg, key, 0.0048, len * 0.62, 0, 0, f * len * 0.31, 14);                       // Außenrohr
    k.cyl(leg, 'steel', 0.0034, len * 0.4, 0, -0.0003, f * len * 0.8, 12);               // Auszug
    k.cyl(leg, key, 0.0056, 0.012, 0, 0, f * len * 0.6, 14);                             // Klemmring
    if (k.d) {
      k.cyl(leg, 'steel', 0.0014, len * 0.5, sx * 0.0052, 0, f * len * 0.28, 6);         // Feder
      for (let i = 0; i < 4; i++) k.ring(leg, 'dark', 0.0035, 0.0004, 0, -0.0003, f * (len * 0.66 + i * len * 0.06), 'z');   // Raststufen am Auszug
    }
    const foot = k.mesh(leg, new THREE.SphereGeometry(0.0072, 14, 10), 'rubber', true); foot.position.set(0, -0.0003, f * (len + 0.005)); foot.scale.set(1, 1, 1.35);
  }
}
