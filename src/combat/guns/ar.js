import * as THREE from 'three';
import { bipod } from './rifles.js';
import { buis } from './attach.js';

// AR-Familie, vermessen nach PEO-Fotos (tools/vergleich.js, Neigung korrigiert):
// Sturmgewehr ≈ M4A1 (838 mm, Lauf 368 mm, RAS, M68 CCO), Präzisionsgewehr ≈ M110 SASS (1181 mm mit Schalldämpfer, URX-Handschutz, Leupold Mk4).
// Große Teile sind Lofts mit echten Querschnitten (gerundete Kanten, Verjüngungen), die Silhouetten sind die vermessenen Fotokonturen.

const cl = (v) => Math.min(1, Math.max(0, v));

/** Picatinny-Schiene in beliebiger Lage (rz = Drehung um die Laufachse: 0 oben, π unten, ±π/2 seitlich) */
function railAt(k, p, len, x, y, z, rz, key) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.z = rz; p.add(g);
  k.rail(g, len, 0, 0, 0, key);
  return g;
}

/** Gemeinsame AR-Teile: oberes Gehäuse (Flat-Top) mit Schiene, Auswurffenster, Schließhilfe, Hülsenabweiser, T-Spannhebel;
 *  unteres Gehäuse mit Magazinschacht, Bügel, Achsstiften, Magazinhalter mit Schutzwulst, Verschlussfang, Sicherung; A2-Griff.
 *  o: Maße in (d, h) des jeweiligen Modells */
function arReceiver(k, P, Z, Y, o) {
  const R = k.root, key = o.key, hw = o.w / 2, gw = o.gw ?? 0.0148;
  // oberes Gehäuse: unten senkrechte Seiten, darüber die runde Schulter des Verschlusstunnels (das Oberteil ist im Kern ein Rohr),
  // obenauf der schmale Sockel, der die Schiene trägt
  k.loftProfile(R, key, P([[o.u0, o.ub], [o.u0, o.ut], [o.u1 - 0.4, o.ut], [o.u1, o.ut - 0.7], [o.u1, o.ub]]), { w: hw, rt: Math.min(hw * 0.72, 0.0105), rb: 0.0016, seg: 7 });
  k.cbox(R, key, 0.0172, 0.0062, Z(o.u1 - 0.6) - Z(o.u0 + 0.2), 0, Y(o.ut) - 0.0016, (Z(o.u0 + 0.2) + Z(o.u1 - 0.6)) / 2, 0.0016);
  k.rail(R, Z(o.u1 - 0.6) - Z(o.u0 + 0.2), 0, Y(o.ut) + 0.0025, (Z(o.u0 + 0.2) + Z(o.u1 - 0.6)) / 2, key);
  // unteres Gehäuse: Magazinschacht etwas breiter, Abzugsbereich schmaler
  k.loftProfile(R, key, P(o.lower), { w: (z) => hw + (z < Z(o.well) ? 0.0013 : 0.0003), rt: 0.0012, rb: 0.0024, seg: 3 });
  // A2-Griff: waagerechte Schnitte, Rücken voll gerundet, Fingerstütze vorn, genarbte Seitenflächen, Griffschraube
  const GP = P(o.grip);
  k.loftProfile(R, 'blk', GP, { axis: 'y', w: gw, rt: 0.0095, rb: 0.0065, step: 0.004 });
  if (k.d) for (const sx of [-1, 1]) k.loftProfile(R, 'rubber', k.band(GP, 0.26, 0.66, { cut0: 0.014, cut1: 0.024 }), { axis: 'y', w: 0.00045, rt: 0.0004, c: sx * (gw - 0.0002) });
  const gb = GP.reduce((a, q) => (q[1] < a[1] ? q : a), GP[0]);
  k.cyl(R, 'dark', 0.0028, 0.0016, 0, gb[1] + 0.0005, gb[0] + 0.003, 12, 0.0028, 'y');
  const ep = o.ep, epz = Z((ep[0] + ep[1]) / 2), epl = (ep[1] - ep[0]) / 100;
  if (k.d) {
    // Auswurffenster (offen), Staubschutzdeckel hängt mit Scharnierstange herunter
    k.box(R, 'dark', 0.001, (ep[3] - ep[2]) / 100, epl, hw + 0.0002, Y((ep[2] + ep[3]) / 2), epz);
    k.cyl(R, 'steel', 0.0009, epl + 0.004, hw + 0.0009, Y(ep[2]) - 0.0006, epz, 8);
    const dc = k.box(R, key, 0.001, 0.012, epl, hw + 0.0035, Y(ep[2]) - 0.0062, epz); dc.rotation.z = 0.5;
    // Schließhilfe: schräges Gehäuse mit Druckknopf (Rillen)
    const fz = Z(ep[1] + 2.0), fy = Y(ep[3] - 0.2);
    k.cyl(R, key, 0.0064, 0.024, hw + 0.0032, fy, fz, 16).rotation.y = -0.18;
    k.cyl(R, 'gun', 0.0054, 0.007, hw + 0.0055, fy, fz + 0.014, 16).rotation.y = -0.18;
    k.knurl(R, 'dark', 12, 0.0054, fz + 0.0115, fz + 0.0165, hw + 0.0055, fy, 0.0009, 0.0006);
    // Hülsenabweiser (Keil hinter dem Fenster)
    k.loftProfile(R, key, P([[ep[1] + 0.2, ep[3]], [ep[1] + 0.6, ep[3] + 1.2], [ep[1] + 2.0, ep[3] + 1.2], [ep[1] + 2.0, ep[3]]]), { w: 0.0026, rt: 0.0016, rb: 0.0004, c: hw + 0.0018 });
    // Halte-/Zerlegestifte, Abzugs- und Hahnachse (beidseitig sichtbar)
    for (const [d, h] of o.pins) k.pin(R, 0.0024, 0, Y(h), Z(d), 'steel', o.w + 0.0035);
    for (const [dd, hh] of [[o.trig[0] + 0.5, o.trig[1] + 1.3], [o.trig[0] + 2.8, o.trig[1] + 1.5]]) k.pin(R, 0.0017, 0, Y(hh), Z(dd), 'steel', o.w + 0.0012);
    // Magazinhalter rechts mit Schutzwulst, Verschlussfang links, Sicherungsanzeige rechts
    const mz = Z(o.magRel[0]), my = Y(o.magRel[1]);
    k.cyl(R, key, 0.0045, 0.004, hw + 0.002, my, mz, 14, 0.0045, 'x');
    k.cyl(R, 'dark', 0.0032, 0.0008, hw + 0.0041, my, mz, 12, 0.0032, 'x');
    k.loft(R, key, [{ s: mz - 0.009, a0: my - 0.0078, a1: my - 0.0048, w: 0.0013, rt: 0.0012, c: hw + 0.0014 }, { s: mz + 0.009, a0: my - 0.0078, a1: my - 0.0048, w: 0.0013, rt: 0.0012, c: hw + 0.0014 }]);
    const cz = Z(o.catch[0]), cy = Y(o.catch[1]);
    k.loft(R, key, [{ s: cz - 0.0065, a0: cy - 0.009, a1: cy + 0.007, w: 0.0013, rt: 0.002, rb: 0.003, c: -hw - 0.0016 }, { s: cz + 0.0065, a0: cy - 0.006, a1: cy + 0.007, w: 0.0013, rt: 0.002, rb: 0.002, c: -hw - 0.0016 }], { seg: 2 });
    k.cyl(R, key, 0.0034, 0.0014, hw + 0.0006, Y(o.sel[1]), Z(o.sel[0]), 12, 0.0034, 'x');
    // Pufferhalter und Hinterschaftsplatte-Kante (kleine Stufe)
    k.pin(R, 0.0015, 0, Y(o.ub - 0.6), Z(o.u1 - 1.3), 'steel', o.w + 0.0008);
  }
  // Verschlussträger im Auswurffenster (läuft beim Schuss sichtbar zurück, bleibt im Fenster)
  const bolt = k.part('bolt', hw + 0.0006, Y((ep[2] + ep[3]) / 2), Z(ep[0]) + 0.003 + (epl - 0.038) / 2);
  k.loft(bolt, 'steel', [{ s: -(epl - 0.038) / 2, a0: -(ep[3] - ep[2]) / 200 * 0.62, a1: (ep[3] - ep[2]) / 200 * 0.62, w: 0.0005, rt: 0.002 }, { s: (epl - 0.038) / 2, a0: -(ep[3] - ep[2]) / 200 * 0.62, a1: (ep[3] - ep[2]) / 200 * 0.62, w: 0.0005, rt: 0.002 }]);
  if (k.d) k.box(bolt, 'dark', 0.0006, 0.0022, (epl - 0.038) * 0.7, 0.0003, 0.0018, 0);
  // T-Spannhebel (beim Nachladen gezogen) mit Riegel links
  const ch = k.part('charge', 0, Y(o.ut) - 0.0012, Z(o.u1 - 0.9));
  k.hprof(ch, key, [[-0.006, -0.018], [0.006, -0.018], [0.006, 0.006], [0.021, 0.0075], [0.022, 0.012], [0.02, 0.0165], [-0.02, 0.0165], [-0.024, 0.013], [-0.0235, 0.0085], [-0.006, 0.006]], 0.0068, 0.0034, 0.0008);
  if (k.d) k.box(ch, 'dark', 0.007, 0.0016, 0.0014, -0.0165, 0.0005, 0.0122);
  // Abzugsbügel mit Rollstift, Abzug, Sicherungshebel (links, schaltbar)
  k.rprof(R, key, P(o.guard), 0.011, 0, 0.0015, { holes: [P(o.guardHole)] });
  if (k.d) k.pin(R, 0.0011, 0, Y(o.guard[0][1] - 0.4), Z(o.guard[0][0] + 0.5), 'steel', 0.0118);
  const t = k.part('trigger', 0, Y(o.trig[1]), Z(o.trig[0]));
  k.rprof(t, 'gun', [[-0.0032, 0.001], [0.0032, 0.001], [0.0036, -0.009], [0.001, -0.017], [-0.003, -0.018], [-0.002, -0.009]], 0.005, 0, 0.0008);
  const sel = k.part('selector', -hw - 0.0016, Y(o.sel[1]), Z(o.sel[0]));
  k.cyl(sel, key, 0.0042, 0.0022, -0.0003, 0, 0, 14, 0.0042, 'x');
  k.loft(sel, key, [{ s: -0.004, a0: -0.0018, a1: 0.0018, w: 0.0011, rt: 0.0012, c: -0.0016 }, { s: 0.014, a0: -0.0024, a1: 0.0024, w: 0.0011, rt: 0.0016, c: -0.0016 }]);
}

/** M4A1: A2-Vogelkäfig, Lauf mit M203-Absatz, A2-Kornträger mit Schutzohren, RAS mit vier Schienen, Flat-Top mit M68 CCO
 *  und eingeklappter Notkimme, STANAG-Magazin, Pufferrohr mit SOPMOD-Schaft. Laufachse y = 0.078, Mündung z = -0.557. */
export function buildRifle(k) {
  const R = k.root, Z = (d) => -0.557 + d / 100, Y = (h) => 0.078 + h / 100, SY = Y(6.6);
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  // A2-Mündungsfeuerdämpfer (Vogelkäfig, unten geschlossen) mit Bohrung, Lauf mit M203-Absatz
  if (!k.att.muzzle) {
    k.lathe(R, 'gun', [[0.0046, Z(0) + 0.006], [0.0046, Z(0)], [0.0098, Z(0)], [0.0108, Z(0.3)], [0.0108, Z(4.6)], [0.0094, Z(5.0)], [0.0086, Z(5.6)]], 0, 0.078, 22);
    k.cyl(R, 'dark', 0.0047, 0.002, 0, 0.078, Z(0) + 0.006, 14);
    if (k.d) for (const a of [Math.PI / 2, Math.PI / 2 + 0.8, Math.PI / 2 - 0.8, Math.PI / 2 + 1.6, Math.PI / 2 - 1.6]) k.box(R, 'dark', 0.0026, 0.0016, 0.024, Math.cos(a) * 0.0103, 0.078 + Math.sin(a) * 0.0103, Z(2.5), 0, 0, a - Math.PI / 2);
  }
  k.lathe(R, 'gun', [[0.0084, Z(5.4)], [0.0084, Z(12.6)], [0.0094, Z(13.0)], [0.0094, Z(43)]], 0, 0.078, 18);
  // A2-Kornträger: Klemmring um den Lauf (unten rund), Turm, Schutzohren, Korn, Bajonettwarze, Riemenbügel, Kegelstifte
  k.loftProfile(R, 'gun', P(k.att.optic ? [[18.2, -2.3], [18.2, 1.3], [18.6, 1.6], [22.4, 1.6], [22.4, -1.2], [21.6, -2.3]] : [[18.2, -2.3], [18.2, 2.6], [18.6, 2.8], [22.4, 2.8], [22.4, -1.2], [21.6, -2.3]]), { w: 0.0112, rt: 0.003, rb: 0.009 });
  if (!k.att.optic) {   // mit Optik: Kornturm abgetrennt (flacher Gasblock), damit kein Korn im Visierfenster steht
  k.loftProfile(R, 'gun', P([[18.6, 2.6], [18.8, 4.4], [21.6, 4.4], [22.4, 2.8]]), { w: (z) => 0.0068 + cl((z - Z(19)) / 0.03) * 0.0014, rt: 0.002, rb: 0.001 });
  for (const sx of [-1, 1]) k.rprof(R, 'gun', P([[18.9, 4.2], [19.0, 7.2], [19.3, 7.6], [19.8, 7.6], [21.2, 5.2], [21.4, 4.2]]), 0.0025, sx * 0.0048, 0.0008);
  k.box(R, 'gun', 0.0019, Y(6.6) - Y(4.3), 0.0019, 0, (Y(6.6) + Y(4.3)) / 2, Z(19.6));
  if (k.d) k.cyl(R, 'gun', 0.0026, 0.004, 0, Y(4.45), Z(19.6), 10, 0.0026, 'y');          // Kornraste
  }
  if (k.d) {
    k.loft(R, 'gun', [{ s: Z(18.3), a0: Y(-3.0), a1: Y(-2.0), w: 0.0035, rt: 0.001, rb: 0.0015 }, { s: Z(20.0), a0: Y(-3.0), a1: Y(-2.0), w: 0.0035, rt: 0.001, rb: 0.0015 }]);
    k.ring(R, 'steel', 0.0062, 0.0013, 0, Y(-2.3) - 0.0058, Z(21.2), 'x');
    for (const d of [19.2, 21.3]) k.pin(R, 0.0011, 0, Y(-0.9), Z(d), 'steel', 0.0228);
  }
  // RAS (gerundeter Vierkant) mit vier Schienen, Abschlusskappe vorn, Delta-Ring hinten
  const hz0 = Z(22.7), hz1 = Z(42.4), hc = (hz0 + hz1) / 2, hl = hz1 - hz0;
  k.loftProfile(R, 'anod', P([[22.7, -1.7], [22.7, 2.85], [42.4, 2.85], [42.4, -1.7]]), { w: 0.0225, rt: 0.0085, rb: 0.0085 });
  k.rail(R, hl - 0.004, 0, Y(2.85) + 0.0025, hc, 'anod');
  railAt(k, R, hl - 0.004, 0, Y(-1.7) - 0.0025, hc, Math.PI, 'anod');
  for (const sx of [-1, 1]) railAt(k, R, hl - 0.03, sx * 0.025, Y(0.6), hc + 0.01, -sx * Math.PI / 2, 'anod');
  k.lathe(R, 'anod', [[0.0001, Z(42.3)], [0.0262, Z(42.3)], [0.0262, Z(43.2)], [0.0001, Z(43.2)]], 0, 0.078, 28);
  if (k.d) { k.knurl(R, 'dark', 20, 0.0262, Z(42.4), Z(43.1), 0, 0.078, 0.0012, 0.0006); k.lathe(R, 'dark', [[0.0102, Z(22.6)], [0.0175, Z(22.6)], [0.0175, Z(22.75)]], 0, 0.078, 22); }
  // Gehäuse
  arReceiver(k, P, Z, Y, {
    key: 'anod', w: 0.0285, u0: 43.2, u1: 63.3, ut: 2.9, ub: -2.0, ep: [49.6, 56.2, -0.9, 1.4], well: 51.5,
    lower: [[43.2, -2.0], [43.2, -4.0], [43.6, -4.7], [51.5, -4.7], [51.6, -4.4], [61.2, -4.4], [62.6, -3.6], [63.3, -2.0]],
    pins: [[44.6, -1.3], [61.6, -1.9]], magRel: [52.3, -3.3], catch: [51.4, -1.4],
    guard: [[51.5, -4.3], [51.8, -7.0], [52.3, -7.6], [56.8, -7.7], [57.3, -7.2], [57.2, -4.3]], guardHole: [[52.3, -4.75], [52.5, -6.9], [56.4, -7.0], [56.6, -4.75]],
    trig: [53.8, -4.4], sel: [58.6, -2.7],
    grip: [[56.6, -4.4], [57.5, -7.7], [58.2, -8.4], [58.6, -9.6], [59.4, -10.4], [60.0, -11.6], [60.8, -13.6], [61.4, -14.4], [62.6, -14.5], [63.8, -14.0], [65.4, -13.5], [66.4, -13.1],
      [66.4, -12.5], [65, -10.9], [64, -9.5], [63, -7.9], [62.2, -6.5], [61.6, -5.0], [61.4, -4.4]],
  });
  // Klappvisier hinten auf der Schiene (Diopter auf Höhe der Kornspitze); mit Optik eingeklappt
  const railTop = Y(2.9) + 0.00825;
  buis(k, R, Z(60.6), null, railTop, SY, !k.att.optic, 'anod');
  // STANAG-Magazin (Aluminium, gebogen) mit Längssicken und Kunststoff-Bodenplatte
  const mag = k.part('mag', 0, Y(-4.7), Z(48));
  const M = (pts) => pts.map(([d, h]) => [Z(d) - Z(48), Y(h) - Y(-4.7)]);
  const MP = M([[44.6, -4.5], [51.4, -4.5], [51.2, -9.0], [50.8, -12.6], [50.2, -15.6], [49.6, -18.0], [49.2, -18.6], [45.0, -18.0], [43.2, -17.4], [42.9, -16.4], [43.4, -13.5], [44.0, -10.5], [44.4, -7.5]]);
  k.loftProfile(mag, 'anod', MP, { axis: 'y', w: 0.0112, rt: 0.0024, rb: 0.003, step: 0.004 });
  if (k.d) for (const sx of [-1, 1]) for (const [f0, f1] of [[0.18, 0.27], [0.68, 0.77]]) k.loftProfile(mag, 'anod', k.band(MP, f0, f1, { cut0: 0.01, cut1: 0.028 }), { axis: 'y', w: 0.0008, rt: 0.0007, c: sx * 0.0113 });
  k.loftProfile(mag, 'blk', M([[49.3, -18.3], [49.5, -19.0], [44.8, -18.5], [42.8, -17.9], [42.9, -17.2], [45.0, -17.8]]), { w: 0.0123, rt: 0.0015, rb: 0.0028 });
  // Pufferrohr mit Endplatte (Riemenöse) und Ringmutter (Kerben)
  k.cyl(R, 'anod', 0.0157, Z(83.2) - Z(63.4), 0, Y(0.6), (Z(63.4) + Z(83.2)) / 2, 24);
  k.lathe(R, 'gun', [[0.0158, Z(64.3)], [0.0189, Z(64.25)], [0.0189, Z(63.45)], [0.0158, Z(63.4)]], 0, Y(0.6), 20);
  if (k.d) {
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; k.box(R, 'dark', 0.0035, 0.0012, 0.0075, Math.cos(a) * 0.0185, Y(0.6) + Math.sin(a) * 0.0185, Z(63.85), 0, 0, a - Math.PI / 2); }
    k.loft(R, 'gun', [{ s: Z(63.25), a0: Y(-1.6), a1: Y(2.6), w: 0.0175, rt: 0.008, rb: 0.006 }, { s: Z(63.45), a0: Y(-1.6), a1: Y(2.6), w: 0.0175, rt: 0.008, rb: 0.006 }], { seg: 3 });
    k.ring(R, 'gun', 0.0052, 0.0014, -0.0185, Y(1.7), Z(63.9), 'z');
  }
  // SOPMOD-Schaft: Körper um das Pufferrohr, seitliche Batterieröhren, breite Gummikappe, Verstellhebel, QD-Öse
  const stock = k.part('stock');
  // oben der breite Körper um das Pufferrohr (Wangenauflage), darunter nur ein schmaler Steg, der schräg zur Schaftspitze abfällt
  k.loftProfile(stock, 'blk', P([[67, 2.95], [82.2, 3.05], [83.2, 2.9], [83.2, -2.0], [70.5, -2.0], [68.6, -3.6], [67, -3.8]]),
    { w: (z) => 0.017 + cl((z - Z(68)) / 0.1) * 0.003, rt: 0.007, rb: 0.0075, step: 0.006 });
  k.loftProfile(stock, 'blk', P([[69, -1.2], [83.2, -1.2], [83.2, -9.5], [82, -9.5], [80, -8.2], [78, -6.7], [76, -5.2], [74, -5.8], [70, -4.3], [69, -4.1]]),
    { w: (z) => 0.0098 + cl((z - Z(70)) / 0.12) * 0.0028, rt: 0.002, rb: 0.0046, step: 0.006 });
  for (const sx of [-1, 1]) k.lathe(stock, 'blk', [[0.0001, Z(71.6)], [0.006, Z(71.7)], [0.0095, Z(72.2)], [0.0105, Z(73.0)], [0.0105, Z(83.0)], [0.0001, Z(83.0)]], sx * 0.0205, Y(1.55), 20);
  k.loftProfile(stock, 'rubber', P([[83.0, 3.3], [84.0, 3.3], [84.0, -9.6], [83.0, -9.6]]), { axis: 'y', w: (y) => 0.0205 + cl((y - Y(-1.8)) / 0.012) * 0.0115, rt: 0.004, rb: 0.002, step: 0.004 });
  if (k.d) {
    k.loft(stock, 'blk', [{ s: Z(70.3), a0: Y(-5.6), a1: Y(-4.2), w: 0.005, rt: 0.002, rb: 0.003 }, { s: Z(73.4), a0: Y(-5.9), a1: Y(-4.6), w: 0.005, rt: 0.002, rb: 0.003 }]);
    for (const sx of [-1, 1]) { k.oval(stock, 'dark', Z(76.6), Z(80.6), Y(-3.6), 0.009, sx * 0.0118, 0.001); k.cyl(stock, 'dark', 0.0035, 0.0012, sx * 0.0305, Y(1.55), Z(78), 10, 0.0035, 'x'); }
  }
  k.anchor('grip', 0, -0.024, 0.056);
  k.anchor('fore', -0.012, Y(-1.7) - 0.007, Z(33));
  k.muzzle(0, 0.078, -0.557);
  R.userData.mounts = {
    top: { y: railTop, z0: Z(23.0), z1: Z(62.7), zr: Z(58.3) },
    muzzle: { y: 0.078, z: Z(5.6), r: 0.0086, cal: '556' },
    under: { y: Y(-1.7) - 0.0025 - 0.00575, z0: Z(23.2), z1: Z(42.0), zGrip: Z(35.5) },
    side: { x: 0.025 + 0.00575, y: Y(0.6), z0: Z(24), z1: Z(33) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.0155, Y(0.3), Z(52.9));
  R.userData.magWell = new THREE.Vector3(0, Y(-4.7), Z(48));
}

/** Zielfernrohr (Leupold-Mk4-/S&B-Art) entlang Z: Objektivglocke mit vertiefter Linse, 30-mm-Mittelrohr, Türme mit Rändel und Skalen,
 *  Vergrößerungsring, Okular mit Gummiring, Ringe mit Montage und Klemmschrauben */
export function riflescope(k, p, zo, zr, cy, objR, baseY, rings, key = 'blk', tf = 0.45) {
  // zo = Objektivende (vorn, kleineres z), zr = Okularende (hinten)
  const L = zr - zo, tz = zo + L * tf;
  k.lathe(p, key, [[objR - 0.0024, zo + 0.008], [objR - 0.0024, zo], [objR, zo + 0.0012], [objR, zo + L * 0.12], [objR - 0.0008, zo + L * 0.13], [0.0162, zo + L * 0.235], [0.0152, zo + L * 0.25],
    [0.0152, zo + L * 0.6], [0.0164, zo + L * 0.62], [0.0186, zo + L * 0.68], [0.0186, zo + L * 0.78], [0.0199, zo + L * 0.79], [0.0199, zo + L * 0.86], [0.0186, zo + L * 0.87],
    [0.021, zo + L * 0.91], [0.021, zr - 0.003], [0.0198, zr], [0.0176, zr], [0.0176, zr - 0.007]], 0, cy, 34);
  // Türme (Höhe oben, Seite rechts, Parallaxe links) auf dem Sattel
  k.loft(p, key, [{ s: tz - 0.017, a0: cy - 0.0158, a1: cy + 0.0178, w: 0.0176, rt: 0.008, rb: 0.009 }, { s: tz + 0.017, a0: cy - 0.0158, a1: cy + 0.0178, w: 0.0176, rt: 0.008, rb: 0.009 }], { seg: 4 });
  k.cyl(p, key, 0.0122, 0.03, 0, cy + 0.0152 + 0.014, tz, 20, 0.0122, 'y');
  k.cyl(p, key, 0.0122, 0.03, 0.0152 + 0.014, cy, tz, 20, 0.0122, 'x');
  k.cyl(p, key, 0.0095, 0.016, -0.0152 - 0.007, cy, tz, 18, 0.0095, 'x');
  if (k.d) {
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.box(p, 'dark', 0.0011, 0.016, 0.0018, Math.cos(a) * 0.0123, cy + 0.0338, tz + Math.sin(a) * 0.0123, 0, -a, 0); k.box(p, 'dark', 0.016, 0.0018, 0.0011, 0.0338, cy + Math.cos(a) * 0.0123, tz + Math.sin(a) * 0.0123, -a, 0, 0); }
    k.cyl(p, 'white', 0.0006, 0.0006, 0, cy + 0.0444, tz - 0.0105, 6, 0.0006, 'y');     // Indexstrich
    k.box(p, 'white', 0.0007, 0.006, 0.0005, 0, cy + 0.03, tz + 0.0124);
    k.knurl(p, 'rubber', 24, 0.0199, zo + L * 0.795, zo + L * 0.855, 0, cy, 0.0016, 0.0009);   // Vergrößerungsring
    k.glass(p, objR - 0.0024, 0, cy, zo + 0.0095, -1, (objR - 0.0024) * 0.09);
    k.ring(p, 'dark', objR - 0.003, 0.0008, 0, cy, zo + 0.008, 'z');
    k.glass(p, 0.0176, 0, cy, zr - 0.0065, 1, 0.0016);
    // Vergrößerungsring: Skala und Stellhebel, Parallaxe-Skala, Fokusring am Okular
    for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.22; k.box(p, 'white', 0.0007, 0.0002, 0.0018, Math.sin(a) * 0.0186, cy + Math.cos(a) * 0.0186, zo + L * 0.765, 0, 0, -a); }
    k.loft(p, key, [{ s: zo + L * 0.81, a0: cy + 0.0195, a1: cy + 0.0262, w: 0.0018, rt: 0.0014, rb: 0.0006, c: 0.006 }, { s: zo + L * 0.84, a0: cy + 0.0195, a1: cy + 0.0262, w: 0.0018, rt: 0.0014, rb: 0.0006, c: 0.006 }], { seg: 2 });
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; k.box(p, 'white', 0.0006, 0.0003, 0.0003, -0.0152 - 0.0159, cy + Math.cos(a) * 0.0085, tz + Math.sin(a) * 0.0085); }
    k.knurl(p, 'rubber', 28, 0.021, zr - 0.016, zr - 0.006, 0, cy, 0.0011, 0.0007);
    k.ring(p, 'rubber', 0.0201, 0.0019, 0, cy, zr - 0.0022, 'z');
    // aufgeklappter Objektivdeckel (Klappdeckel mit Scharnier oben, steht schräg nach vorn), Klemmring am Objektiv
    k.ring(p, 'blk', objR + 0.0012, 0.0016, 0, cy, zo + 0.006, 'z');
    const cap = new THREE.Group(); cap.position.set(0, cy + objR + 0.0022, zo + 0.004); cap.rotation.x = 1.95; p.add(cap);
    k.cyl(cap, 'blk', objR + 0.0028, 0.007, 0, -objR - 0.0022, -0.0035, 30, objR + 0.0028);
    k.cyl(cap, 'dark', objR - 0.002, 0.0008, 0, -objR - 0.0022, -0.0072, 26, objR - 0.002);
    k.cyl(cap, 'blk', 0.0028, 0.012, 0, 0, 0, 10, 0.0028, 'x');
    k.box(cap, 'blk', 0.008, 0.004, 0.006, 0, 0.003, -0.002);   // Daumenlasche
  }
  // Ringe mit Deckeln und Klemmschrauben, Montagefuß bis zur Schiene mit Querbolzen
  for (const rz of rings) {
    k.cyl(p, 'gun', 0.0178, 0.016, 0, cy, rz, 26);
    k.loft(p, 'gun', [{ s: rz - 0.008, a0: baseY - 0.002, a1: cy - 0.008, w: 0.0128, rt: 0.002, rb: 0.0015 }, { s: rz + 0.008, a0: baseY - 0.002, a1: cy - 0.008, w: 0.0128, rt: 0.002, rb: 0.0015 }], { seg: 2 });
    k.cyl(p, 'steel', 0.0035, 0.006, 0.0155, (cy + baseY) / 2 - 0.004, rz, 10, 0.0035, 'x');
    if (k.d) for (const sx of [-1, 1]) k.cyl(p, 'dark', 0.0019, 0.004, sx * 0.0128, cy + 0.0035, rz, 8, 0.0019, 'y');
  }
}

/** M110 SASS: Schalldämpfer, URX-Handschutz mit Schienen und Langlöchern, Zweibein (beim Liegen ausgeklappt), AR-10-Gehäuse (FDE),
 *  20-Schuss-Magazin, Zielfernrohr mit Hochmontage, fester A2-Schaft. Laufachse y = 0.078, Mündung z = -0.755. */
export function buildDMR(k) {
  const R = k.root, Z = (d) => -0.755 + d / 100, Y = (h) => 0.078 + h / 100, railTop = Y(3.1) + 0.00825, SY = railTop + 0.034;
  const P = (pts) => pts.map(([d, h]) => [Z(d), Y(h)]);
  // Mündungsfeuerdämpfer (Aufnahme für den Schalldämpfer) und Lauf
  if (!k.att.muzzle) {
    k.lathe(R, 'blk', [[0.0048, Z(15.2) + 0.005], [0.0048, Z(15.2)], [0.0098, Z(15.2)], [0.0108, Z(15.6)], [0.0108, Z(19.4)], [0.0118, Z(19.6)], [0.0118, Z(20.6)], [0.0098, Z(21.0)]], 0, 0.078, 26);
    k.cyl(R, 'dark', 0.0049, 0.002, 0, 0.078, Z(15.2) + 0.005, 14);
    if (k.d) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.26; k.box(R, 'dark', 0.0022, 0.0016, 0.026, Math.cos(a) * 0.0104, 0.078 + Math.sin(a) * 0.0104, Z(17.0), 0, 0, a - Math.PI / 2); }
  }
  // schwerer Lauf (brüniert) vom Mündungsgewinde bis in den Handschutz; Gewindeschulter vor dem Feuerdämpfer
  k.lathe(R, 'nitride', [[0.0068, Z(20.4)], [0.0088, Z(20.6)], [0.0093, Z(21.4)], [0.0093, Z(25.2)], [0.0098, Z(25.6)], [0.0098, Z(32)]], 0, 0.078, 28);
  // URX-Handschutz (FDE): gerundeter Vierkant, volle Oberschiene, Seiten-/Unterschienen, Langlöcher in zwei Reihen
  k.loftProfile(R, 'fde', P([[26.4, -1.9], [26.4, 1.9], [27, 2.4], [29, 2.7], [30.2, 3.0], [32, 3.0], [62.2, 3.0], [62.2, -4.1], [32, -4.1], [29.2, -2.7], [26.9, -2.1]]), { w: (z) => 0.0262 + cl((z - Z(27)) / 0.04) * 0.0028, rt: 0.0105, rb: 0.0115 });
  k.rail(R, Z(62) - Z(32.4), 0, Y(3.0) + 0.0025, (Z(32.4) + Z(62)) / 2, 'fde');
  railAt(k, R, 0.07, 0, Y(-4.1) - 0.0025, Z(37), Math.PI, 'fde');
  for (const sx of [-1, 1]) railAt(k, R, 0.08, sx * 0.0315, Y(-0.4), Z(36.5), -sx * Math.PI / 2, 'fde');
  if (k.d) for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) { const z = Z(43 + i * 3.0); k.oval(R, 'dark', z - 0.011, z + 0.011, Y(0.9), 0.0075, sx * 0.0291, 0.001); k.oval(R, 'dark', z - 0.011, z + 0.011, Y(-1.9), 0.0075, sx * 0.0291, 0.001); }
  if (k.d) k.rivets(R, 'gun', [[0.0294, Y(2.2), Z(28.6), 1], [-0.0294, Y(2.2), Z(28.6), -1], [0.0294, Y(-1.5), Z(28.6), 1], [-0.0294, Y(-1.5), Z(28.6), -1]], 0.0021, 0.5);
  // Gehäuse (AR-10, FDE)
  arReceiver(k, P, Z, Y, {
    key: 'fde', w: 0.031, u0: 62.2, u1: 85.6, ut: 3.1, ub: -2.6, ep: [68.6, 75.6, -1.4, 1.4], well: 71.6, gw: 0.0152,
    lower: [[62.2, -2.6], [62.2, -8.6], [62.8, -9.3], [64.2, -9.2], [71.4, -7.6], [72.0, -7.3], [83.2, -7.3], [84.6, -5.2], [85.6, -2.6]],
    pins: [[63.4, -1.6], [84.4, -2.2]], magRel: [72.6, -4.6], catch: [71.8, -2.0],
    guard: [[72.0, -7.0], [72.3, -10.4], [72.9, -11.1], [76.4, -11.1], [76.9, -10.4], [77.0, -7.0]], guardHole: [[72.8, -7.4], [72.9, -10.2], [76.2, -10.3], [76.4, -7.4]],
    trig: [74.4, -7.3], sel: [79.0, -5.0],
    grip: [[76.5, -7.3], [77.2, -11.2], [78, -12.4], [79, -13.6], [80, -15.1], [81, -17.6], [81.6, -19.2], [83, -19.8], [84, -19.5], [86, -19.1], [87, -18.6], [87.2, -16.9], [86, -14.6], [84, -12.4], [83, -10.3], [82.6, -7.3]],
  });
  // Klappvisiere vorn auf dem Handschutz, hinten auf dem Gehäuse; mit Optik eingeklappt
  buis(k, R, Z(83.4), Z(33.6), railTop, SY, !k.att.optic, 'blk', Y(3.0) + 0.00825);
  // 20-Schuss-Magazin (Stahl) mit Sicken und Bodenplatte
  const mag = k.part('mag', 0, Y(-8.4), Z(67));
  const M = (pts) => pts.map(([d, h]) => [Z(d) - Z(67), Y(h) - Y(-8.4)]);
  const MP = M([[62.8, -8.6], [71.4, -7.6], [71.6, -19.0], [63.2, -18.0], [62.8, -17.6]]);
  k.loftProfile(mag, 'blk', MP, { axis: 'y', w: 0.0124, rt: 0.0025, rb: 0.003, step: 0.004 });
  if (k.d) for (const sx of [-1, 1]) for (const [f0, f1] of [[0.2, 0.3], [0.62, 0.72]]) k.loftProfile(mag, 'blk', k.band(MP, f0, f1, { cut0: 0.008, cut1: 0.012 }), { axis: 'y', w: 0.0008, rt: 0.0007, c: sx * 0.0125 });
  k.loftProfile(mag, 'gun', M([[71.6, -19.0], [71.7, -19.8], [71.0, -20.0], [63.4, -18.8], [62.6, -18.3], [62.8, -17.6]]), { w: 0.0134, rt: 0.0015, rb: 0.003 });
  // Pufferrohr, fester A2-Schaft (gerundet, nach hinten breiter) mit Schaftkappe, Klappe und Riemenbügel
  k.cyl(R, 'fde', 0.0165, Z(88) - Z(85.4), 0, Y(-0.4), (Z(85.4) + Z(88)) / 2, 18);
  const stock = k.part('stock');
  k.loftProfile(stock, 'fde', P([[85.6, 1.5], [116.2, 1.5], [116.2, -16.6], [113, -15.6], [107, -12.8], [99, -9.6], [92, -6.8], [87, -5.6], [85.6, -5.4]]),
    { w: (z) => 0.0168 + cl((z - Z(86)) / 0.25) * 0.0045, rt: (z) => 0.0075 + cl((z - Z(90)) / 0.15) * 0.004, rb: 0.009, step: 0.008 });
  k.loftProfile(stock, 'fde2', P([[116.0, 1.9], [117.4, 1.9], [118.1, 1.2], [118.1, -16.4], [116.0, -16.7]]), { w: 0.0216, rt: 0.007, rb: 0.007 });
  if (k.d) {
    k.box(stock, 'dark', 0.026, 0.0006, 0.0006, 0, Y(-4.8), Z(118.1) + 0.0002);          // Fuge der Klappe
    k.box(stock, 'dark', 0.0006, 0.042, 0.0006, -0.0128, Y(-9.0), Z(118.1) + 0.0002);
    k.ring(stock, 'steel', 0.0075, 0.0014, 0, Y(-15.6) - 0.007, Z(110), 'x');
    k.cyl(stock, 'steel', 0.0028, 0.012, 0, Y(-15.1) - 0.003, Z(110), 8, 0.0028, 'y');
    k.screw(stock, 0.0215, Y(-3.0), Z(117.2), 0.0018, 1); k.screw(stock, -0.0215, Y(-3.0), Z(117.2), 0.0018, -1);
  }
  k.anchor('grip', 0, -0.05, 0.06);
  k.anchor('fore', -0.016, Y(-4.1) - 0.004, Z(52));
  k.muzzle(0, 0.078, Z(15.2));
  R.userData.mounts = {
    top: { y: railTop, z0: Z(32.6), z1: Z(85.0), zr: Z(81.4) },
    muzzle: { y: 0.078, z: Z(21.0), r: 0.0098, cal: '762' },
    under: { y: Y(-4.1) - 0.0025 - 0.00575, z0: Z(33.6), z1: Z(40.4), zGrip: Z(38.6), len: 0.2 },
    side: { x: 0.0315 + 0.00575, y: Y(-0.4), z0: Z(32.6), z1: Z(40.4) },
  };
  R.userData.sightY = SY;
  R.userData.ejectPort = new THREE.Vector3(0.0165, Y(0.0), Z(72.1));
  R.userData.magWell = new THREE.Vector3(0, Y(-8.4), Z(67));
}
