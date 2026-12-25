import * as THREE from 'three';
import { buis, magazin } from './attach.js';

// AR-Familie, vermessen nach PEO-Fotos (tools/vergleich.js, Neigung korrigiert):
// Sturmgewehr (838 mm, Lauf 368 mm) und Präzisionsgewehr (1029 mm). Gehäuse, Handschutz, Schäfte und Magazine sind verschmolzene Körper aus
// tools/formen/m4.mjs und dmr.mjs, die Kleinteile entstehen hier.


/** Picatinny-Schiene in beliebiger Lage (rz = Drehung um die Laufachse: 0 oben, π unten, ±π/2 seitlich) */
function railAt(k, p, len, x, y, z, rz, key) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.z = rz; p.add(g);
  k.rail(g, len, 0, 0, 0, key);
  return g;
}

/** Anbauteile eines AR-Gehäuses (der verschmolzene Körper selbst kommt aus tools/formen): Schiene, Verschluss, Staubschutzdeckel, Schließhilfe,
 *  Stifte, Bedienhebel, Spannhebel, Abzug, Beschriftung. o: Maße in (d, h) des jeweiligen Modells; r = Rohrradius, hw/mw = halbe Breite
 *  Gehäuse/Magazinschacht, rt = Schienenoberkante, ep = Auswurffenster [vorn, hinten, unten, oben] */
function receiverParts(k, P, Z, Y, o) {
  const R = k.root, key = o.key, r = o.r, by = Y(0), hw = o.hw, mw = o.mw, [e0, e1, h0, h1] = o.ep, p0 = Z(e0), p1 = Z(e1), z0 = Z(o.u0), z1 = Z(o.u1);
  const railY = Y(o.rt) - 0.00575, bz = z1 - 0.0125;
  k.rail(R, bz - z0 - 0.0015, 0, railY, (bz + z0 + 0.0015) / 2, key);
  // ---- Verschlussträger im Fenster (läuft beim Schuss sichtbar zurück): Rohrkörper, Verschlusskopf, Bohrungen, Kerben der Schließhilfe
  const bolt = k.part('bolt', 0, by, p0), bl = p1 - p0, br = r - 0.0028;
  if (k.d) {
    k.lathe(bolt, 'stain2', [[0, 0.0006], [br * 0.72, 0.0006], [br * 0.72, 0.0105], [br, 0.0125], [br, bl + 0.034], [0, bl + 0.034]], 0, 0, 22);
    for (let i = 0; i < 3; i++) k.box(bolt, 'dark', 0.004, 0.0036, 0.0012, br * 0.6, 0, 0.0022 + i * 0.0028);                                     // Verriegelungswarzen
    const e = 0.5; for (const dz of [0.4, 0.49]) k.cyl(bolt, 'dark', 0.0011, 0.0008, Math.cos(e) * br, Math.sin(e) * br, bl * dz, 10, 0.0011, 'x').rotation.z = e;   // Gasbohrungen
    for (let i = 0; i < 9; i++) k.box(bolt, 'dark', 0.0012, 0.0052, 0.0009, Math.cos(-0.12) * br - 0.0001, Math.sin(-0.12) * br, bl * 0.64 + i * 0.0021);           // Kerben
  } else k.box(bolt, 'steel', 0.001, 0.012, bl * 0.8, r - 0.0002, 0.002, bl / 2);
  if (k.d) {
    // ---- Staubschutzdeckel: Scharnierstange mit Feder, Deckel hängt senkrecht, zwei vertiefte Felder, Riegel in der Mitte
    const cx = Math.max(hw, r * 0.9) + 0.0012, cyH = Y(h0) - 0.0038, cz0 = p0 - 0.003, cz1 = p1 + 0.003, cm = (cz0 + cz1) / 2, ch = 0.0168;
    k.cyl(R, 'gun', 0.0011, cz1 - cz0 + 0.008, cx, cyH, cm, 10); k.ring(R, 'gun', 0.0013, 0.0005, cx, cyH, cz1 + 0.0042, 'z');
    for (let i = 0; i < 9; i++) k.ring(R, 'steel', 0.0014, 0.00042, cx, cyH, cm - 0.004 + i * 0.00105, 'z');
    for (const [a, b] of [[cz0, cm - 0.006], [cm + 0.007, cz1]]) k.cyl(R, key, 0.0017, b - a, cx, cyH, (a + b) / 2, 12);
    const yy = cyH - 0.0012, fr = k.rrect(cz0, cz1, yy - ch, yy, 0.0022);
    k.rprof(R, key, fr, 0.0007, cx + 0.0001, 0.0002, { fil: 0 });
    k.rprof(R, key, fr, 0.0012, cx + 0.0008, 0.0003, { fil: 0, hfil: 0, holes: [k.rrect(cz0 + 0.0022, cm - 0.0052, yy - ch + 0.0024, yy - 0.0028, 0.002), k.rrect(cm + 0.0052, cz1 - 0.0022, yy - ch + 0.0024, yy - 0.0028, 0.002)] });
    k.loft(R, key, [{ s: yy - ch * 0.78, a0: cm - 0.0026, a1: cm + 0.0026, w: 0.0016, rt: 0.001, c: cx + 0.0022 }, { s: yy - ch * 0.26, a0: cm - 0.0026, a1: cm + 0.0026, w: 0.0016, rt: 0.001, c: cx + 0.0022 }], { axis: 'y', seg: 2 });
    k.cyl(R, 'steel', 0.0011, 0.0034, cx + 0.0034, yy - ch * 0.52, cm, 10, 0.0011, 'y');
    // ---- geriffelter Knopf der Schließhilfe
    const fa = new THREE.Group(); fa.position.set(r + 0.0032, Y(0.26), Z(e1 + 4.15)); fa.rotation.y = 0.1; R.add(fa);
    k.lathe(fa, 'gun', [[0, -0.004], [0.0044, -0.004], [0.0044, 0.0075], [0.0056, 0.0083], [0.0056, 0.0132], [0.005, 0.014], [0.0039, 0.014], [0.0039, 0.0135], [0.0027, 0.0135], [0.0027, 0.014], [0.0014, 0.014], [0.0014, 0.0135], [0, 0.0135]], 0, 0, 20);
    // ---- Stifte, Magazinhalter rechts in seiner Schutzleiste, Sicherungsanzeige, Beschriftungen
    for (const [d, h, w] of o.pins) { k.pin(R, 0.0033, 0, Y(h), Z(d), 'gun', 2 * w + 0.0008); k.pin(R, 0.0012, 0, Y(h), Z(d), 'dark', 2 * w + 0.0011); }
    for (const [d, h] of o.axes) k.pin(R, 0.0019, 0, Y(h), Z(d), 'gun', 2 * hw + 0.0007);
    const mz = Z(o.magRel[0]), my = Y(o.magRel[1]), mx = o.magRel[2];
    k.rprof(R, key, k.rrect(mz - 0.0052, mz + 0.0052, my - 0.0056, my + 0.0056, 0.0018), 0.0034, mx - 0.0017, 0.0005, { fil: 0 });
    for (const q of [0.0034, 0.0018]) k.ring(R, 'dark', q, 0.0003, mx, my, mz, 'x');
    k.cyl(R, 'gun', 0.0038, 0.0012, hw - 0.0002, Y(o.sel[1]), Z(o.sel[0]), 16, 0.0038, 'x'); k.box(R, 'dark', 0.0004, 0.0008, 0.0046, hw + 0.0004, Y(o.sel[1]), Z(o.sel[0]) - 0.0008);
    // ---- links: Verschlussfang (geriffelte Taste oben, Fahne unten), Arm des Magazinhalters in seiner Mulde
    const cz = Z(o.catch[0]), cy = Y(o.catch[1]), bx = -hw - 0.0016;
    k.loft(R, 'gun', [{ s: cy - 0.013, a0: cz - 0.003, a1: cz + 0.003, w: 0.0014, rt: 0.001, c: bx - 0.0024 }, { s: cy - 0.006, a0: cz - 0.0022, a1: cz + 0.0022, w: 0.0016, rt: 0.001, c: bx - 0.0018 }, { s: cy + 0.002, a0: cz - 0.0022, a1: cz + 0.0022, w: 0.0016, rt: 0.001, c: bx - 0.0012 }], { axis: 'y', seg: 2 });
    k.cyl(R, 'gun', 0.0056, 0.0026, bx - 0.0016, cy + 0.0052, cz, 18, 0.0056, 'x'); for (let i = -2; i <= 2; i++) k.box(R, 'dark', 0.0004, 0.0005, 0.0092 - Math.abs(i) * 0.0016, bx - 0.003, cy + 0.0052 + i * 0.0018, cz);
    const la = Z(o.lever[0]), lb = Z(o.lever[1]), ly = Y(o.lever[2]);
    k.loft(R, 'gun', [{ s: la, a0: ly - 0.0021, a1: ly + 0.0021, w: 0.001, rt: 0.0009, c: -mw + 0.0003 }, { s: lb, a0: ly - 0.0028, a1: ly + 0.0028, w: 0.001, rt: 0.0014, c: -mw + 0.0003 }], { seg: 2 }); k.screw(R, -mw - 0.0008, ly, lb - 0.0038, 0.0015, -1, 'gun');
    const tz = Z(o.sel[0]), ty = Y(o.sel[1]), m = 0.0019, q = 0.00005;
    k.mark(R, 'SAFE', 'l', -hw - q, ty + 0.0002, tz - 0.0172, m); k.mark(R, 'SEMI', 'l', -hw - q, ty + 0.0084, tz + 0.0004, m); k.mark(R, 'AUTO', 'l', -hw - q, ty - 0.0002, tz + 0.0158, m);
    k.mark(R, 'SAFE', 'r', hw + q, ty, tz - 0.0105, m); k.mark(R, 'SEMI', 'r', hw + q, ty + 0.0072, tz, m); k.mark(R, 'AUTO', 'r', hw + q, ty, tz + 0.0108, m);
    for (const [i, t] of o.marks.entries()) k.mark(R, t, 'l', -mw - q, Y(o.markAt[1]) - i * 0.0041, Z(o.markAt[0]), i < 2 ? 0.0024 : 0.0019);
    k.mark(R, o.serial, 'r', mw + q, Y(o.markAt[1] - 1.6), Z(o.markAt[0]), 0.0019);
    for (const [d, h] of o.guardPins) k.pin(R, 0.0011, 0, Y(h), Z(d), 'gun', 0.0108);
  }
  // ---- T-Spannhebel mit Riegel links, Abzug, Sicherungshebel
  const ch = k.part('charge', 0, Y(o.rt) - 0.0106, Z(o.u1 - 0.9));
  k.hprof(ch, key, [[-0.0065, -0.02], [0.0065, -0.02], [0.0065, 0.0052], [0.0078, 0.0068], [0.0205, 0.0072], [0.0232, 0.0092], [0.0232, 0.0135], [0.0205, 0.0168], [0.008, 0.0178], [-0.0118, 0.0178], [-0.0118, 0.0068], [-0.0065, 0.0052]], 0.0074, 0.0037, 0.0008);
  k.hprof(ch, key, [[-0.0122, 0.0064], [-0.0122, 0.0176], [-0.0215, 0.0166], [-0.0248, 0.013], [-0.0244, 0.0084], [-0.0214, 0.006]], 0.0068, 0.0034, 0.0008);
  if (k.d) { for (let i = 0; i < 4; i++) k.box(ch, 'dark', 0.0008, 0.0052, 0.0006, -0.0222 + i * 0.0017, -0.0001, 0.0163 + i * 0.00034); k.cyl(ch, 'gun', 0.0012, 0.0072, -0.0143, 0.0001, 0.0108, 10, 0.0012, 'y'); }
  const t = k.part('trigger', 0, Y(o.trig[1]), Z(o.trig[0]));
  k.rprof(t, 'gun', [[-0.003, 0.002], [0.004, 0.002], [0.0046, -0.005], [0.0036, -0.0115], [0.0006, -0.0172], [-0.0034, -0.0206], [-0.0048, -0.0198], [-0.0024, -0.0155], [-0.0012, -0.0105], [-0.0014, -0.005]], 0.0064, 0, 0.001, { fil: 0.003 });
  const sel = k.part('selector', -hw - 0.0012, Y(o.sel[1]), Z(o.sel[0]));
  k.cyl(sel, 'gun', 0.0046, 0.0026, -0.0002, 0, 0, 18, 0.0046, 'x');
  k.loft(sel, 'gun', [{ s: -0.0062, a0: -0.0012, a1: 0.0012, w: 0.0013, rt: 0.001, c: -0.0016 }, { s: -0.001, a0: -0.0026, a1: 0.0026, w: 0.0015, rt: 0.001, c: -0.0017 }, { s: 0.0132, a0: -0.0024, a1: 0.0024, w: 0.0014, rt: 0.0012, c: -0.0019 }], { seg: 2 });
  if (k.d) for (let i = 0; i < 4; i++) k.box(sel, 'dark', 0.0004, 0.0036, 0.0004, -0.0034, 0, 0.0062 + i * 0.0016);
  return { railTop: Y(o.rt) };
}

/** Pufferrohr mit Endplatte und Kronenmutter */
function bufferTube(k, key, by, z0, z1) {
  const R = k.root;
  k.lathe(R, key, [[0, z0], [0.0146, z0], [0.0146, z1], [0, z1]], 0, by, 24);
  k.loft(R, 'gun', [{ s: z0 + 0.0008, a0: by - 0.0222, a1: by + 0.0172, w: 0.0172, rt: 0.0165, rb: 0.008 }, { s: z0 + 0.0036, a0: by - 0.0222, a1: by + 0.0172, w: 0.0172, rt: 0.0165, rb: 0.008 }], { seg: 5 });
  k.lathe(R, 'gun', [[0.0146, z0 + 0.0036], [0.0178, z0 + 0.0036], [0.0178, z0 + 0.0112], [0.0168, z0 + 0.0122], [0.0146, z0 + 0.0122]], 0, by, 24);
  if (k.d) {
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; k.box(R, 'dark', 0.0046, 0.0012, 0.0042, Math.cos(a) * 0.0175, by + Math.sin(a) * 0.0175, z0 + (i % 2 ? 0.0055 : 0.0104), 0, 0, a - Math.PI / 2); }
    for (let i = 0; i < 6; i++) k.ring(R, key, 0.0145, 0.0005, 0, by, z0 + 0.0135 + i * 0.0014, 'z');   // Gewinde hinter der Mutter
  }
}

/** M4A1 nach dem Modell „Colt M4A1 Carbine“ von 8sianDude (Sketchfab, CC BY 4.0), von Hand neu aufgebaut, ohne Herstellerzeichen:
 *  A2-Feuerdämpfer mit offenen Schlitzen, Lauf mit M203-Absatz, A-Korn, RIS-Handschutz mit Durchbrüchen, Klappvisier, STANAG-Magazin,
 *  Pufferrohr mit geschlitztem M4-Schaft (2. Ausführung). Laufachse y = 0.078, Mündung z = -0.557. */
export function buildRifle(k) {
  const R = k.root, Z = (d) => -0.557 + d / 100, Y = (h) => 0.078 + h / 100, SY = Y(6.6), by = 0.078;
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  // ---- Mündungsfeuerdämpfer A2: offener Korb mit fünf Schlitzen (unten geschlossen), Schlüsselflächen, Quetschscheibe
  if (!k.att.muzzle) {
    if (k.lod) k.cyl(R, 'gun', 0.0109, 0.046, 0, by, Z(2.3), 12);
    else {
      const slot = (a) => { const c = (a - Math.PI / 2) * 0.0109; return k.rrect(Z(0.85), Z(3.0), c - 0.0013, c + 0.0013, 0.0013); };
      k.shell(R, 'gun', { r: 0.0109, wall: 0.003, z0: Z(0), z1: Z(3.3), a: Math.PI / 2, cy: by, step: 0.28, b: 0.0007 }, [0, 0.95, -0.95, 1.9, -1.9].map((q) => slot(Math.PI / 2 + q)));
      k.lathe(R, 'gun', [[0, Z(3.0)], [0.0079, Z(3.0)], [0.0079, Z(3.3)], [0.0109, Z(3.3)], [0.0109, Z(3.5)], [0.0101, Z(3.56)], [0.0101, Z(3.75)], [0.0109, Z(3.82)], [0.0109, Z(4.45)], [0.0102, Z(4.5)], [0.0088, Z(4.5)]], 0, by, 24);
      k.cyl(R, 'dark', 0.0042, 0.001, 0, by, Z(3.0) - 0.0002, 18);
      for (const a of [0, Math.PI]) k.box(R, 'gun', 0.0012, 0.0112, 0.0052, Math.cos(a) * 0.0104, by, Z(4.13));
      k.lathe(R, 'stain2', [[0.0088, Z(4.52)], [0.0104, Z(4.56)], [0.0104, Z(4.72)], [0.0088, Z(4.76)]], 0, by, 22);
    }
  }
  // ---- Lauf: vorn dick, Absatz für den Werfer, dick bis unter den Handschutz
  k.lathe(R, 'park', [[0, Z(4.6)], [0.0088, Z(4.6)], [0.0094, Z(4.9)], [0.0094, Z(10.1)], [0.0081, Z(10.5)], [0.0081, Z(13.4)], [0.0094, Z(13.8)], [0.0094, Z(43)], [0, Z(43)]], 0, by, 24);
  // ---- Kornträger (A-Form mit Durchbruch und Schutzohren); mit Optik nur der flache Gasblock
  const F = (p, key, part) => k.form(p, key, 'm4', part, 0, by, Z(0));
  F(R, 'park', k.att.optic ? 'block' : 'front');
  if (!k.att.optic) {
    k.cyl(R, 'gun', 0.0031, 0.0036, 0, Y(5.75), Z(19.35), 14, 0.0031, 'y');
    k.cyl(R, 'gun', 0.00105, Y(6.6) - Y(5.6), 0, (Y(6.6) + Y(5.6)) / 2, Z(19.35), 10, 0.00095, 'y');
  }
  if (k.d) {
    for (const d of [19.0, 22.0]) k.pin(R, 0.0013, 0, Y(-1.15), Z(d), 'steel', 0.0126);                              // Kegelstifte
    const sw = new THREE.Group(); sw.position.set(0, Y(-2.04), Z(22)); sw.rotation.x = 0.22; R.add(sw);              // Riemenbügel
    k.fprof(sw, 'gun', k.rrect(-0.0165, 0.0165, -0.0145, 0.0012, 0.0045, 6), 0.0026, 0, 0.0008, [k.rrect(-0.0138, 0.0138, -0.0118, -0.0015, 0.003, 6).reverse()]);
  }
  // ---- RIS-Handschutz: ein Körper mit Durchbrüchen, darauf vier Schienen; innen Hitzeschild und Gasrohr; hinten gerippter Delta-Ring
  const h0 = Z(23.3), h1 = Z(41.4), hc = (h0 + h1) / 2, hl = h1 - h0;
  F(R, 'anod', 'guard');
  if (k.d) { k.lathe(R, 'dark', [[0.0132, h0 + 0.002], [0.0132, h1 - 0.002]], 0, by, 18); k.cyl(R, 'steel', 0.0024, hl, 0, by + 0.0156, hc, 12); }
  const rk = (rz, z0, z1) => { const g = new THREE.Group(); g.position.set(0, by, 0); g.rotation.z = rz; R.add(g); k.rail(g, z1 - z0, 0, (rz ? 0.029 : 0.0305) - 0.00575, (z0 + z1) / 2, 'anod'); };
  rk(0, h0 + 0.001, h1 - 0.001); rk(Math.PI, h0 + 0.001, h1 - 0.001); rk(-Math.PI / 2, h0 + 0.006, h1 - 0.014); rk(Math.PI / 2, h0 + 0.006, h1 - 0.014);
  if (k.d) {
    const n0 = h0 + 0.006 + ((hl - 0.02) - (Math.floor((hl - 0.02 + 0.0052) / 0.01) * 0.01 - 0.0052)) / 2 + 0.0024;
    for (let i = 0; i < 8; i++) for (const sx of [-1, 1]) k.mark(R, (sx < 0 ? 'L' : 'R') + (28 - i * 2), sx < 0 ? 'l' : 'r', sx * 0.02905, by, n0 + i * 0.02, 0.0021, 'light', 0, sx * Math.PI / 2);
  }
  k.lathe(R, 'anod', [[0.0094, Z(41.3)], [0.0216, Z(41.3)], [0.0222, Z(41.45)], ...[0, 1, 2, 3, 4].flatMap((i) => [[0.0226 + i * 0.0006, Z(41.5 + i * 0.36)], [0.0232 + i * 0.0006, Z(41.6 + i * 0.36)], [0.0232 + i * 0.0006, Z(41.75 + i * 0.36)], [0.0226 + i * 0.0006, Z(41.82 + i * 0.36)]]), [0.0262, Z(43.35)], [0.0262, Z(43.55)], [0.0158, Z(43.75)]], 0, by, 30);
  // ---- Gehäuse und Griff
  F(R, 'anod', 'upper'); F(R, 'anod', 'lower'); F(R, 'blk', 'grip'); if (k.d) { F(R, 'check', 'check'); k.cyl(R, 'gun', 0.0042, 0.004, 0, Y(-13.7), Z(64), 14, 0.0042, 'y'); }
  const { railTop } = receiverParts(k, P, Z, Y, {
    key: 'anod', r: 0.0147, hw: 0.0114, mw: 0.0133, u0: 43.7, u1: 63.1, rt: 3.05, ep: [50.2, 56.8, -0.62, 1.16],
    pins: [[44.9, -2.54, 0.0126], [61.3, -2.35, 0.0124]], axes: [[54.4, -3.0], [57.3, -2.45]], magRel: [51.33, -3.37, 0.0147], catch: [51.6, -2.55], lever: [47.1, 49.6, -3.33],
    guardPins: [[51.9, -7.45], [57.35, -5.4]], trig: [54.7, -4.5], sel: [58.9, -2.95], marks: ['KARABINER', 'KAL. 5,56 MM', 'NR. 071942'], markAt: [47.0, -4.4], serial: 'IZ 5,56',
  });
  buis(k, R, Z(60.7), null, railTop, SY, !k.att.optic, 'anod');
  // ---- STANAG-Magazin (Aluminium, 30 Schuss) mit Längssicken, Rückennaht und Bodenblech
  const mag = k.part('mag', 0, Y(-4.7), Z(48));
  if (!magazin(k, mag, 'm4', by - Y(-4.7), Z(0) - Z(48))) for (const [key, part] of [['grey', 'mag'], ['park', 'magbase']]) k.form(mag, key, 'm4', part, 0, by - Y(-4.7), Z(0) - Z(48));
  // ---- Pufferrohr und Schaft (Rohrkörper mit drei Schlitzreihen, dreieckiger Steg mit Riemenöffnung, Schaftkappe, Verstellhebel)
  bufferTube(k, 'anod', by, Z(63.2), Z(82.5));
  const stock = k.part('stock');
  F(stock, 'blk', 'stock'); F(stock, 'ribs', 'pad'); F(stock, 'blk', 'lever');
  if (k.d) {
    // Rastbolzen, Riemenbügel unten, Schraube in der Kappe
    k.cyl(stock, 'gun', 0.0037, 0.026, 0, Y(-3.3), Z(73.1), 16, 0.0037, 'y');
    k.cyl(stock, 'gun', 0.0029, 0.005, 0, Y(-4.75), Z(73.1), 14, 0.0029, 'y');
    const sg = new THREE.Group(); sg.position.set(0, Y(-8.9), Z(80.9)); sg.rotation.x = 0.75; stock.add(sg);
    k.fprof(sg, 'gun', k.rrect(-0.0185, 0.0185, -0.0185, 0.001, 0.0045, 6), 0.0026, 0, 0.0008, [k.rrect(-0.0158, 0.0158, -0.0158, -0.0017, 0.003, 6).reverse()]);
    k.cyl(stock, 'steel', 0.0034, 0.0014, 0, Y(-7.6), Z(84.1) + 0.0002, 16); k.box(stock, 'dark', 0.0058, 0.0009, 0.0006, 0, Y(-7.6), Z(84.1) + 0.0009);
  }
  k.anchor('grip', 0, -0.024, 0.056);
  k.anchor('fore', -0.012, Y(-2.78), Z(33));
  k.muzzle(0, by, -0.557);
  R.userData.mounts = {
    top: { y: railTop, z0: Z(23.6), z1: Z(61.6), zr: Z(58.3) },
    muzzle: { y: by, z: Z(4.7), r: 0.0088, cal: '556' },
    under: { y: by - 0.029, z0: Z(23.6), z1: Z(41.2), zGrip: Z(35.5) },
    side: { x: 0.029, y: by, z0: Z(24.2), z1: Z(33) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.0155, Y(0.3), Z(53.4));
  R.userData.magWell = new THREE.Vector3(0, Y(-4.7), Z(48));
}

/** Präzisionsgewehr (M110-Bauart) aus tools/formen/dmr.mjs: Feuerdämpfer, gefräster Handschutz mit durchgehender Oberschiene, Gehäuse der
 *  7,62er-Baureihe, 20-Schuss-Magazin, fester Schaft. Vorlagen: saippua, 8sianDude (Sketchfab, nur angesehen; Lizenzen: tools/formen/QUELLEN.md). Laufachse y = 0.078, Nullpunkt z = -0.755. */
export function buildDMR(k) {
  const R = k.root, by = 0.078, Z = (d) => -0.755 + d / 100, Y = (h) => by + h / 100, P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]), SY = Y(3.92) + 0.034;
  const F = (p, key, part, py = 0, pz = 0) => k.form(p, key, 'dmr', part, 0, by - py, Z(0) - pz);
  if (!k.att.muzzle) { F(R, 'gun', 'flash'); k.cyl(R, 'dark', 0.0044, 0.001, 0, by, Z(19.2), 14); }
  k.lathe(R, 'nitride', [[0, Z(20.4)], [0.0068, Z(20.4)], [0.0088, Z(20.6)], [0.0093, Z(21.4)], [0.0093, Z(25.2)], [0.0098, Z(25.6)], [0.0098, Z(45)], [0.0115, Z(45.4)], [0.0115, Z(62.4)], [0, Z(62.4)]], 0, by, 26);
  if (k.d) { k.cyl(R, 'gun', 0.0026, Z(62) - Z(47), 0, Y(1.55), (Z(47) + Z(62)) / 2, 12); k.lathe(R, 'gun', [[0.0115, Z(45.2)], [0.0146, Z(45.3)], [0.0146, Z(48.2)], [0.0115, Z(48.3)]], 0, by, 22); }   // Gasrohr und Gasblock hinter den Durchbrüchen
  F(R, 'fde', 'guard');
  k.rail(R, Z(62.2) - Z(30.6), 0, Y(3.92) - 0.00575, (Z(30.6) + Z(62.2)) / 2, 'fde');
  railAt(k, R, 0.07, 0, Y(-4.1) - 0.0025, Z(37), Math.PI, 'fde');
  for (const sx of [-1, 1]) railAt(k, R, 0.08, sx * 0.0315, Y(-0.4), Z(36.5), -sx * Math.PI / 2, 'fde');
  if (k.d) {
    for (const sx of [-1, 1]) for (const [h, d, x] of [[1.7, 28.6, 0.0262], [-1.3, 28.6, 0.0252], [1.6, 61.2, 0.0275]]) { k.cyl(R, 'gun', 0.0024, 0.0014, sx * x, Y(h), Z(d), 14, 0.0024, 'x'); k.cyl(R, 'dark', 0.0012, 0.0005, sx * (x + 0.0006), Y(h), Z(d), 6, 0.0012, 'x'); }
    for (let i = 0; i < 12; i++) k.mark(R, 'T' + (4 + i * 2), 'o', 0, Y(3.92), Z(34.6 + i * 2), 0.0021, 'light', 0, 0);
  }
  F(R, 'fde', 'upper'); F(R, 'fde', 'lower'); F(R, 'blk', 'grip'); if (k.d) { F(R, 'check', 'check'); k.cyl(R, 'gun', 0.0042, 0.004, 0, Y(-16.2), Z(85.2), 14, 0.0042, 'y'); }
  const { railTop } = receiverParts(k, P, Z, Y, {
    key: 'fde', r: 0.01735, hw: 0.01345, mw: 0.0157, u0: 62.2, u1: 85.1, rt: 3.92, ep: [69.87, 77.66, -0.79, 1.48],
    pins: [[63.62, -3.25, 0.0149], [82.97, -3.01, 0.0146]], axes: [[74.83, -3.84], [78.25, -3.14]], magRel: [71.2, -4.31, 0.01735], catch: [71.5, -3.26], lever: [66.2, 69.2, -4.26],
    guardPins: [[71.9, -9.54], [78.3, -6.9]], trig: [75.2, -5.9], sel: [80.14, -3.78], marks: ['PRÄZISIONSGEWEHR', 'KAL. 7,62 MM', 'NR. 110348'], markAt: [66.2, -5.7], serial: 'IZ 7,62',
  });
  buis(k, R, Z(83.4), Z(33.6), railTop, SY, !k.att.optic, 'anod');
  const mag = k.part('mag', 0, Y(-8.4), Z(67)); F(mag, 'blk', 'mag', Y(-8.4), Z(67)); F(mag, 'gun', 'magbase', Y(-8.4), Z(67));
  const stock = k.part('stock');
  F(stock, 'fde', 'stock'); F(stock, 'fde2', 'butt');
  if (k.d) {
    k.cyl(stock, 'steel', 0.0012, 0.028, 0, Y(-2.4), Z(117.95), 10, 0.0012, 'x');                                       // Scharnier der Klappe
    for (const [h, r] of [[-0.6, 0.0034], [-13.8, 0.0034]]) { k.cyl(stock, 'gun', r, 0.0012, 0, Y(h), Z(118.0), 14); k.box(stock, 'dark', 0.0058, 0.0008, 0.0005, 0, Y(h), Z(118.07)); }
    const sw = new THREE.Group(); sw.position.set(0, Y(-14.35), Z(110)); sw.rotation.set(0.35, Math.PI / 2 * 0, 0); stock.add(sw);
    k.fprof(sw, 'gun', k.rrect(-0.0165, 0.0165, -0.0175, 0.0012, 0.0045, 6), 0.0026, 0, 0.0008, [k.rrect(-0.0138, 0.0138, -0.0148, -0.0015, 0.003, 6).reverse()]);
  }
  k.anchor('grip', 0, -0.036, 0.06);
  k.anchor('fore', -0.016, Y(-4.1) - 0.004, Z(52));
  k.muzzle(0, by, Z(15.2));
  R.userData.mounts = {
    top: { y: railTop, z0: Z(32.6), z1: Z(85.0), zr: Z(81.4) },
    muzzle: { y: by, z: Z(21.0), r: 0.0098, cal: '762' },
    under: { y: Y(-4.1) - 0.0025 - 0.00575, z0: Z(33.6), z1: Z(40.4), zGrip: Z(38.6), len: 0.2 },
    side: { x: 0.0315 + 0.00575, y: Y(-0.4), z0: Z(32.6), z1: Z(40.4) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.0165, Y(0.35), Z(73.8));
  R.userData.magWell = new THREE.Vector3(0, Y(-8.4), Z(67));
}
