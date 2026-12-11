import * as THREE from 'three';
import { basic } from './kit.js';
import { holo, aimpoint, bipod } from './rifles.js';
import { riflescope } from './ar.js';
import { lensMaterial } from './sights.js';

// Aufsätze als 3D-Modelle, montiert an den Aufnahmen, die jedes Waffenmodell in userData.mounts angibt:
//   top    {p, y (Oberkante Schiene), z0, z1, kind: 'rail'|'side'|'claw'|'saddle'|'slide', x?}
//   muzzle {p?, y, z (Ende Lauf/Gewindeansatz), r (Laufradius), cal: '556'|'762'|'9'|'338'|'545'}
//   under  {p, y (Unterkante Schiene), z0, z1}
//   side   {p, x (Außenkante Schiene rechts), y, z0, z1}
// Maße nach Herstellerangaben (Aimpoint CompM4/T-2, EOTech EXPS3, Trijicon TA31/RMR, SureFire SOCOM, KAC, Magpul, Harris).

const PIC = 0.00575;   // Höhe der Schienenrippen über der Schienenmitte (kit.rail)

/** Picatinny-Schiene auf einem Sockel (Montagen ohne eigene Schiene) */
function railOn(k, p, z0, z1, y, x = 0, key = 'blk') { k.rail(p, Math.abs(z1 - z0), x, y - PIC, (z0 + z1) / 2, key); }

/** Klappvisier hinten (Diopter mit zwei Lochblenden) und vorn (Pfosten mit Schutzohren), nach Magpul-MBUS-Art.
 *  up = aufgeklappt (ohne Optik), sonst flach eingeklappt. sy = Visierlinie (Mitte Lochblende = Pfostenspitze). */
export function buis(k, p, zRear, zFront, railTop, sy, up = true, key = 'blk', frontTop = railTop) {
  const h = sy - railTop;
  // hinten: Klemmfuß, Gelenk, Flügel mit Diopter
  k.loft(p, key, [{ s: zRear - 0.019, a0: railTop - 0.004, a1: railTop + 0.006, w: 0.0115, rt: 0.002, rb: 0.001 }, { s: zRear + 0.019, a0: railTop - 0.004, a1: railTop + 0.006, w: 0.0115, rt: 0.002, rb: 0.001 }], { seg: 2 });
  if (k.d) { k.cyl(p, 'steel', 0.0032, 0.0245, 0, railTop - 0.001, zRear + 0.006, 10, 0.0032, 'x'); k.cyl(p, key, 0.0045, 0.004, 0.0135, railTop - 0.001, zRear + 0.006, 12, 0.0045, 'x'); }
  const leaf = new THREE.Group(); leaf.position.set(0, railTop + 0.005, zRear + 0.004); p.add(leaf);
  if (!up) leaf.rotation.x = -Math.PI / 2 + 0.06;
  const L = h - 0.005, ar = 0.0045, rd = ar + 0.0016;
  // Flügel: unten breit mit Erleichterungsfenster, oben zwei Schutzohren beiderseits der runden Lochscheibe (Ghost-Ring)
  const outer = [[-0.011, 0], [0.011, 0], [0.011, L - 0.006], [0.0098, L + 0.0058], [0.0078, L + 0.0066], [0.0071, L + 0.0012]];
  for (let i = 0; i <= 12; i++) { const a = 0.32 + i / 12 * (Math.PI - 0.64); outer.push([Math.cos(a) * rd, L + Math.sin(a) * rd]); }
  outer.push([-0.0071, L + 0.0012], [-0.0078, L + 0.0066], [-0.0098, L + 0.0058], [-0.011, L - 0.006]);
  const win = [[-0.0042, 0.0032], [0.0042, 0.0032], [0.0033, L - rd - 0.0026], [-0.0033, L - rd - 0.0026]];
  k.fprof(leaf, key, outer, 0.006, 0, 0.0006, L - rd - 0.0026 > 0.008 ? [k.circle(0, L, ar, 28, true), win] : [k.circle(0, L, ar, 28, true)]);
  if (k.d) {
    // Lochscheibe hinten erhaben mit Fase, Rillen gegen Reflexe, Rastnase und Federstift am Gelenk
    k.fprof(leaf, key, [...k.circle(0, L, rd + 0.0004, 28)], 0.0012, 0.0036, 0.0004, [k.circle(0, L, ar + 0.0004, 28, true)]);
    k.ring(leaf, 'dark', ar + 0.0002, 0.00045, 0, L, 0.0042);
    for (let i = 0; i < 2; i++) k.box(leaf, 'dark', 0.0078 - i * 0.0008, 0.0004, 0.0004, 0, L - rd - 0.0008 - i * 0.0011, 0.0031);   // Rillen zwischen Fenster und Lochscheibe
    for (const sx of [-1, 1]) k.box(leaf, 'dark', 0.0004, 0.0024, 0.0004, sx * 0.0086, L + 0.0028, 0.0031);
    k.box(leaf, 'dark', 0.0012, 0.006, 0.001, 0.0085, L - 0.004, -0.003);
    k.cyl(p, 'steel', 0.0011, 0.003, -0.0135, railTop + 0.0035, zRear - 0.008, 8, 0.0011, 'x');
  }
  if (zFront == null || !up) return;   // mit Optik ist das vordere Klappvisier abgenommen (stünde sonst unten im Visierfenster)
  // vorn: Klemmfuß, Turm, Schutzohren, Pfosten (Spitze = Visierlinie)
  railTop = frontTop; const Lf = sy - frontTop - 0.005;
  k.loft(p, key, [{ s: zFront - 0.016, a0: railTop - 0.004, a1: railTop + 0.006, w: 0.0115, rt: 0.002, rb: 0.001 }, { s: zFront + 0.016, a0: railTop - 0.004, a1: railTop + 0.006, w: 0.0115, rt: 0.002, rb: 0.001 }], { seg: 2 });
  const fl = new THREE.Group(); fl.position.set(0, railTop + 0.005, zFront + 0.006); p.add(fl);
  if (!up) fl.rotation.x = -Math.PI / 2 + 0.06;
  // Flügel mit Schutzohren (oben leicht nach außen gezogen) und Erleichterungsfenster, Kornsockel mit Rasttrommel, Kornpfosten
  k.fprof(fl, key, [[-0.012, 0], [0.012, 0], [0.012, Lf - 0.004], [0.0092, Lf + 0.0035], [0.0058, Lf + 0.0035], [0.0055, Lf - 0.003], [0.0042, Lf - 0.0075], [-0.0042, Lf - 0.0075], [-0.0055, Lf - 0.003], [-0.0058, Lf + 0.0035], [-0.0092, Lf + 0.0035], [-0.012, Lf - 0.004]], 0.006, 0, 0.0006,
    Lf > 0.019 ? [[[-0.0045, 0.0034], [0.0045, 0.0034], [0.0034, Lf - 0.0105], [-0.0034, Lf - 0.0105]]] : null);
  k.cyl(fl, 'steel', 0.0024, 0.0034, 0, Lf - 0.0075, 0, 12, 0.0024, 'y');
  k.loft(fl, key, [{ s: Lf - 0.0058, a0: -0.001, a1: 0.001, w: 0.001, rt: 0.0004, rb: 0.0004 }, { s: Lf, a0: -0.0009, a1: 0.0009, w: 0.0008, rt: 0.0003, rb: 0.0003 }], { axis: 'y', seg: 2 });
  if (k.d) { for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.box(fl, 'dark', 0.0005, 0.0034, 0.0005, Math.cos(a) * 0.0024, Lf - 0.0075, Math.sin(a) * 0.0024, 0, -a, 0); }
    k.box(fl, 'dark', 0.0004, 0.0024, 0.0004, 0.0074, Lf + 0.001, 0.0031); k.box(fl, 'dark', 0.0004, 0.0024, 0.0004, -0.0074, Lf + 0.001, 0.0031); }
}

/** Mikro-Rotpunkt (Aimpoint-T-2-Art) auf hoher Montage */
function micro(k, p, z, railTop, cy) {
  const r = 0.0115, len = 0.062;
  k.lathe(p, 'anod', [[r - 0.0018, z - len / 2 + 0.004], [r - 0.0018, z - len / 2], [r + 0.0012, z - len / 2], [r + 0.0012, z - len / 2 + 0.006], [r, z - len / 2 + 0.009], [r, z + len / 2 - 0.006], [r + 0.0008, z + len / 2 - 0.003], [r + 0.0008, z + len / 2], [r - 0.0016, z + len / 2], [r - 0.0016, z + len / 2 - 0.004], [r - 0.0018, z - len / 2 + 0.004]], 0, cy, 30);   // (letzter Punkt = erster: Innenwand, Rohr geschlossen)
  // eckiger Unterbau (Gehäuse ist unten flach), Türme oben und rechts, Batteriedeckel links
  // (Oberkante endet in der Rohrwand – nichts darf ins Sichtfenster ragen)
  k.loft(p, 'anod', [{ s: z - len / 2 + 0.008, a0: cy - r - 0.004, a1: cy - r + 0.0012, w: 0.0128, rt: 0.001, rb: 0.002 }, { s: z + len / 2 - 0.008, a0: cy - r - 0.004, a1: cy - r + 0.0012, w: 0.0128, rt: 0.001, rb: 0.002 }], { seg: 2 });
  k.cyl(p, 'anod', 0.0068, 0.009, 0, cy + r + 0.0025, z - 0.004, 16, 0.0068, 'y');
  k.cyl(p, 'anod', 0.0068, 0.009, r + 0.0025, cy, z - 0.004, 16, 0.0068, 'x');
  k.cyl(p, 'anod', 0.0085, 0.009, -r - 0.003, cy - 0.002, z + 0.006, 18, 0.0085, 'x');
  if (k.d) {
    for (const [x, y] of [[0, cy + r + 0.0072], [r + 0.0072, cy]]) k.cyl(p, 'dark', 0.0058, 0.0008, x, y, z - 0.004, 14, 0.0058, x ? 'x' : 'y');
    const lens = new THREE.Mesh(new THREE.CircleGeometry(r - 0.0018, 28), lensMaterial());
    lens.position.set(0, cy, z - len / 2 + 0.004); lens.rotation.y = Math.PI; p.add(lens);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0007, 12), basic(0xff2a1a, 4)); dot.position.set(0, cy, z - len / 2 + 0.0045); dot.userData.retDot = true; p.add(dot);
    const lensR = new THREE.Mesh(new THREE.CircleGeometry(r - 0.0016, 28), lensMaterial([190, 170, 255])); lensR.position.set(0, cy, z + len / 2 - 0.004); p.add(lensR);
    // Rändel an Turmkappen und Batteriedeckel, Helligkeitsrad mit Rastmarken, Gummiring hinten, Fugen der Kappen
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2;
      k.box(p, 'dark', 0.0008, 0.0082, 0.0008, Math.cos(a) * 0.0068, cy + r + 0.0025, z - 0.004 + Math.sin(a) * 0.0068, 0, -a, 0);
      k.box(p, 'dark', 0.0082, 0.0008, 0.0008, r + 0.0025, cy + Math.cos(a) * 0.0068, z - 0.004 + Math.sin(a) * 0.0068, a); }
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; k.box(p, 'dark', 0.0082, 0.0008, 0.0008, -r - 0.003, cy - 0.002 + Math.cos(a) * 0.0085, z + 0.006 + Math.sin(a) * 0.0085, a); }
    for (let i = 0; i < 9; i++) { const a = -1.4 + i * 0.35; k.box(p, 'white', 0.0002, 0.0004, 0.001, -r - 0.0076, cy - 0.002 + Math.cos(a) * 0.0062, z + 0.006 + Math.sin(a) * 0.0062, a); }
    k.ring(p, 'rubber', r + 0.0004, 0.0009, 0, cy, z + len / 2 - 0.0012, 'z');
    for (const [x, y] of [[0, cy + r + 0.0058], [r + 0.0058, cy]]) k.box(p, 'white', x ? 0.0002 : 0.0005, x ? 0.0005 : 0.0002, 0.0024, x ? x + 0.0012 : 0, y + (x ? 0 : 0.0012), z - 0.004 - 0.0074);
  }
  // hohe Montage: Sockel mit Ausfräsung, zwei Querbolzen
  const top = cy - r - 0.004;
  k.loftProfile(p, 'anod', [[z - 0.022, railTop - 0.004], [z - 0.022, top - 0.002], [z - 0.018, top + 0.001], [z + 0.018, top + 0.001], [z + 0.022, top - 0.002], [z + 0.022, railTop - 0.004]], { w: 0.0125, rt: 0.002, rb: 0.0012 });
  if (k.d) {
    for (const sx of [-1, 1]) k.oval(p, 'dark', z - 0.012, z + 0.012, (railTop + top) / 2 + 0.002, 0.008, sx * 0.0127, 0.001);
    for (const dz of [-0.012, 0.012]) { k.cyl(p, 'steel', 0.0028, 0.03, 0, railTop - 0.001, z + dz, 10, 0.0028, 'x'); k.cyl(p, 'steel', 0.0042, 0.003, 0.0145, railTop - 0.001, z + dz, 6, 0.0042, 'x'); }
  }
}

/** Kompaktoptik 4×32 (Trijicon-TA31-Art): geschmiedetes Gehäuse, Lichtleiter oben, Objektiv 32 mm, Okular, Schnellmontage mit Hebeln */
function compactScope(k, p, z, railTop, cy) {
  const L = 0.148, zf = z - L / 2, zr = z + L / 2;
  // Objektivrohr mit Sonnenblende
  k.lathe(p, 'anod', [[0.0178, zf + 0.006], [0.0178, zf], [0.0205, zf], [0.0205, zf + 0.034], [0.0192, zf + 0.04], [0.0185, zf + 0.046], [0, zf + 0.046]], 0, cy, 34);
  // Gehäuse: vorn rund, nach hinten in einen hohen, flachen Körper mit gefasten Kanten, oben die Lichtleiter-Brücke
  const st = [];
  for (let i = 0; i <= 10; i++) {
    const s = zf + 0.04 + i * (L - 0.07) / 10, u = i / 10;
    const w = 0.0168 - u * 0.0035 + Math.sin(u * Math.PI) * 0.0012, a0 = cy - 0.0172 + u * 0.002, a1 = cy + 0.0172 - u * 0.0008 + Math.sin(u * Math.PI) * 0.004;
    st.push({ s, a0, a1, w, rt: 0.0145 - u * 0.006, rb: 0.0145 - u * 0.008 });
  }
  k.loft(p, 'anod', st, { seg: 5 });
  // Okular
  k.lathe(p, 'anod', [[0, zr - 0.03], [0.0118, zr - 0.03], [0.0146, zr - 0.026], [0.0158, zr - 0.012], [0.0158, zr - 0.002], [0.0148, zr], [0.0122, zr], [0.0122, zr - 0.004]], 0, cy, 30);
  // Lichtleiter (bernsteinfarben, leuchtet) in einer Rinne obenauf
  k.loft(p, 'anod', [{ s: z - 0.033, a0: cy + 0.0185, a1: cy + 0.0222, w: 0.0036, rt: 0.0012, rb: 0.0006 }, { s: z + 0.025, a0: cy + 0.0185, a1: cy + 0.0222, w: 0.0036, rt: 0.0012, rb: 0.0006 }], { seg: 2 });
  k.box(p, 'dark', 0.0032, 0.0012, 0.054, 0, cy + 0.0219, z - 0.004);
  const fib = k.mesh(p, new THREE.CylinderGeometry(0.0012, 0.0012, 0.052, 10), basic(0xff9a22, 1.05), true); fib.rotation.x = Math.PI / 2; fib.position.set(0, cy + 0.0224, z - 0.004);
  for (const dz of [-0.022, 0.014]) k.loft(p, 'anod', [{ s: z + dz - 0.0025, a0: cy + 0.02, a1: cy + 0.0242, w: 0.0038, rt: 0.0016, rb: 0.0004 }, { s: z + dz + 0.0025, a0: cy + 0.02, a1: cy + 0.0242, w: 0.0038, rt: 0.0016, rb: 0.0004 }], { seg: 3 });
  if (k.d) {
    // Verstelltürme (Kappen) oben und rechts, Typenschild-Fläche links
    k.cyl(p, 'anod', 0.0068, 0.008, 0, cy + 0.0205, z + 0.031, 16, 0.0068, 'y');
    k.cyl(p, 'anod', 0.0068, 0.008, 0.0175, cy, z + 0.012, 16, 0.0068, 'x');
    k.knurl(p, 'dark', 14, 0.0069, z + 0.029, z + 0.033, 0, cy + 0.0205, 0.0007, 0.0006);
    k.box(p, 'dark', 0.0006, 0.009, 0.034, -0.0172, cy - 0.002, z + 0.004);
    k.glass(p, 0.0178, 0, cy, zf + 0.0075, -1, 0.0016);
    k.ring(p, 'dark', 0.0172, 0.0007, 0, cy, zf + 0.0062, 'z');
    k.glass(p, 0.0122, 0, cy, zr - 0.0045, 1, 0.0011);
    k.ring(p, 'rubber', 0.0146, 0.0016, 0, cy, zr - 0.001, 'z');
    // Rändel an den Turmkappen, Fuge des Gehäuses, Seriennummernfeld
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; k.box(p, 'dark', 0.0082, 0.0007, 0.0007, 0.0175, cy + Math.cos(a) * 0.0068, z + 0.012 + Math.sin(a) * 0.0068, a); }
    k.box(p, 'grey', 0.0004, 0.0012, 0.018, 0.0172, cy - 0.0105, z - 0.008);
  }
  // Montage: Sockel, zwei Klemmhebel links, Querbolzen
  const mz0 = z - 0.032, mz1 = z + 0.03, top = cy - 0.016;
  k.loftProfile(p, 'anod', [[mz0, railTop - 0.004], [mz0, top - 0.004], [mz0 + 0.006, top], [mz1 - 0.006, top], [mz1, top - 0.004], [mz1, railTop - 0.004]], { w: 0.0124, rt: 0.002, rb: 0.0012 });
  for (const dz of [mz0 + 0.012, mz1 - 0.012]) {
    k.cyl(p, 'steel', 0.003, 0.031, 0, railTop - 0.001, dz, 10, 0.003, 'x');
    const lv = new THREE.Group(); lv.position.set(-0.0145, railTop - 0.001, dz); lv.rotation.x = -0.18; p.add(lv);
    k.cyl(lv, 'anod', 0.0045, 0.004, -0.002, 0, 0, 14, 0.0045, 'x');
    k.loft(lv, 'anod', [{ s: -0.003, a0: -0.0025, a1: 0.0025, w: 0.0016, rt: 0.0012, c: -0.003 }, { s: 0.021, a0: -0.0022, a1: 0.0022, w: 0.0016, rt: 0.0012, c: -0.003 }]);
  }
}

/** Pistolen-Rotpunkt (Trijicon-RMR-Art) auf dem Schlitten: Sockel mit Batteriefach, Haube mit abgeschrägten Schultern um das leicht ovale,
 *  schräg gestellte Fenster, LED-Sender hinten im Fenster, seitliche Tasten (+/–), Justierschrauben, Befestigungsschrauben */
function rmr(k, p, z, slideTop, cy) {
  const zf = z - 0.023, zr = z + 0.022, wy = cy, hw = 0.0105, hh = 0.0085;
  // Sockel: vorn flach auslaufend, hinten der höhere Teil mit LED und Batterie
  k.loftProfile(p, 'blk', [[zf, slideTop], [zf + 0.0015, slideTop + 0.0062], [zf + 0.012, slideTop + 0.0066], [zr - 0.012, slideTop + 0.0072], [zr - 0.004, slideTop + 0.0095], [zr, slideTop + 0.0082], [zr, slideTop]], { w: 0.0128, rt: 0.0024, rb: 0.0005 });
  // Haube: Frontrahmen mit Schultern, nach hinten verjüngte Wangen bis zum Heck
  const frame = [[-hw - 0.0028, slideTop + 0.005], [hw + 0.0028, slideTop + 0.005], [hw + 0.0026, wy + hh * 0.45], [hw * 0.62, wy + hh + 0.0034], [-hw * 0.62, wy + hh + 0.0034], [-hw - 0.0026, wy + hh * 0.45]];
  const hole = []; for (let i = 0; i < 30; i++) { const a = -i / 30 * Math.PI * 2; hole.push([Math.cos(a) * hw, wy + Math.sin(a) * hh]); }
  k.fprof(p, 'blk', frame, 0.0055, zf + 0.0042, 0.0006, [hole]);
  const inner = hole.map(([x, y]) => [x * 1.06, wy + (y - wy) * 1.06]);
  k.fprof(p, 'blk', frame.map(([x, y]) => [x * 0.985, y - (y > wy ? 0.0004 : 0)]), 0.0032, zf + 0.0084, 0.0006, [inner]);
  // Schultern (verstärkte Ecken oben, typisch für die Bauform) als schräge Keile nach hinten
  for (const sx of [-1, 1]) k.loft(p, 'blk', [{ s: zf + 0.0085, a0: slideTop + 0.005, a1: wy + hh * 0.35, w: 0.0013, rt: 0.0011, rb: 0.0006, c: sx * (hw + 0.0013) }, { s: zf + 0.017, a0: slideTop + 0.005, a1: slideTop + 0.0075, w: 0.0011, rt: 0.0009, rb: 0.0006, c: sx * (hw + 0.0013) }], { seg: 2 });
  if (!k.d) return;
  // Tasten +/– an den Seiten (Gummi), Justierschrauben oben und rechts, zwei Befestigungsschrauben, Batteriedeckel unten
  for (const sx of [-1, 1]) {
    k.loft(p, 'rubber', [{ s: zr - 0.0135, a0: slideTop + 0.0022, a1: slideTop + 0.0062, w: 0.0008, rt: 0.0007, rb: 0.0007, c: sx * 0.0133 }, { s: zr - 0.0055, a0: slideTop + 0.0022, a1: slideTop + 0.0062, w: 0.0008, rt: 0.0007, rb: 0.0007, c: sx * 0.0133 }], { seg: 2 });
    k.box(p, 'dark', 0.0003, sx > 0 ? 0.0024 : 0.0006, 0.0006, sx * 0.0141, slideTop + 0.0042, zr - 0.0095);
    k.box(p, 'dark', 0.0003, 0.0006, 0.0024, sx * 0.0141, slideTop + 0.0042, zr - 0.0095);
  }
  k.cyl(p, 'steel', 0.0019, 0.0009, 0, slideTop + 0.0098, zr - 0.0055, 12, 0.0019, 'y'); k.box(p, 'dark', 0.0028, 0.0003, 0.0005, 0, slideTop + 0.0103, zr - 0.0055);
  k.cyl(p, 'steel', 0.0017, 0.0009, 0.0128, slideTop + 0.0045, zr - 0.0025, 12, 0.0017, 'x');
  for (const dz of [zf + 0.0105, zr - 0.0125]) { k.cyl(p, 'steel', 0.0021, 0.0006, 0, slideTop + 0.0066 + (dz > z ? 0.0006 : 0), dz, 12, 0.0021, 'y'); k.cyl(p, 'dark', 0.001, 0.0004, 0, slideTop + 0.007 + (dz > z ? 0.0006 : 0), dz, 6, 0.001, 'y'); }
  // LED-Sender: kleine Kuppe hinten unten im Fenster, davor das schräg gestellte, beschichtete Glas
  k.cyl(p, 'dark', 0.0022, 0.0026, 0, slideTop + 0.0078, zr - 0.0128, 12, 0.0018, 'z');
  k.cyl(p, 'red', 0.0007, 0.0006, 0, slideTop + 0.0078, zr - 0.0143, 8);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(1, 30), lensMaterial([200, 170, 255]));
  glass.scale.set(hw, hh, 1); glass.position.set(0, wy, zf + 0.0044); glass.rotation.set(-0.06, Math.PI, 0); p.add(glass);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.00045, 10), basic(0xff2a1a, 4)); dot.position.set(0, cy, zf + 0.0046); dot.userData.retDot = true; p.add(dot);
}

/** Schalldämpfer nach Kaliber: Gehäuse mit Endkappe, Ringnuten, Klemmring mit Rändel und Schlüsselflächen, Konus am Ansatz */
const SD = { '556': [0.0192, 0.168, 0.05], '762': [0.0195, 0.195, 0.055], '545': [0.0175, 0.19, 0.04], '9': [0.0175, 0.19, 0.012], '338': [0.0225, 0.24, 0.09] };
function suppressor(k, p, m) {
  const [R, L, over] = SD[m.cal] || SD['556'];
  const z1 = m.z + over, z0 = z1 - L, y = m.y, key = m.cal === '9' ? 'blk' : 'nitride';
  k.lathe(p, key, [[0.005, z0 + 0.004], [0.005, z0], [R - 0.003, z0], [R - 0.0008, z0 + 0.0012], [R, z0 + 0.004], [R, z1 - 0.028], [R + 0.0006, z1 - 0.026], [R + 0.0006, z1 - 0.008], [R - 0.002, z1 - 0.004], [m.r + 0.004, z1], [m.r + 0.0003, z1], [0.005, z0 + 0.004]], 0, y, 36);   // hinten bis an den Lauf, innen zu
  k.cyl(p, 'dark', 0.0051, 0.002, 0, y, z0 + 0.004, 14);
  if (k.d) {
    for (const d of [0.012, 0.035]) k.ring(p, 'dark', R - 0.0001, 0.0004, 0, y, z0 + d, 'z');
    k.knurl(p, 'dark', 26, R + 0.0006, z1 - 0.024, z1 - 0.013, 0, y, 0.0012, 0.0006);
    for (let i = 0; i < 2; i++) { const a = i * Math.PI; k.box(p, 'dark', 0.0004, 0.012, 0.007, Math.cos(a) * (R + 0.0004), y, z1 - 0.008, 0, 0, a); }   // Schlüsselflächen
    // leichte Anlauffarbe an der Front (Hitze): bräunlicher Ring
    k.lathe(p, 'stain2', [[R + 0.0001, z0 + 0.004], [R + 0.0001, z0 + 0.02]], 0, y, 36);
  }
  return z0;
}

/** Mündungsbremse: AK-74-Art bei der AK, sonst Dreikammer-Kompensator (Warcomp-Art) */
function brake(k, p, m) {
  const y = m.y;
  if (m.cal === '545' || m.ak) {
    const z0 = m.z - 0.082, z1 = m.z + 0.006;
    k.lathe(p, 'gun', [[0.0045, z0 + 0.006], [0.0045, z0], [0.0105, z0], [0.0118, z0 + 0.003], [0.0118, z1 - 0.012], [0.0105, z1 - 0.008], [0.0105, z1], [0.0045, z1], [0.0045, z0 + 0.006]], 0, y, 30);
    if (k.d) {
      for (const sx of [-1, 1]) for (const d of [0.012, 0.028]) k.oval(p, 'dark', z0 + d - 0.006, z0 + d + 0.006, y, 0.007, sx * 0.0118, 0.0014);
      k.oval(p, 'dark', z0 + 0.044, z0 + 0.062, y + 0.004, 0.0075, 0.0119, 0.0012);
      for (const d of [0.044, 0.054]) k.cyl(p, 'dark', 0.0016, 0.003, 0, y + 0.0117, z0 + d, 8, 0.0016, 'y');
      k.lathe(p, 'dark', [[0.0045, z0 + 0.0005], [0.0105, z0 + 0.0005]], 0, y, 24);
    }
    return z0;
  }
  const r = m.r + 0.0042, z0 = m.z - 0.058, z1 = m.z + 0.004;
  k.lathe(p, 'gun', [[0.0048, z0 + 0.005], [0.0048, z0], [r - 0.0015, z0], [r, z0 + 0.0015], [r, z1 - 0.012], [r - 0.0006, z1 - 0.011], [r - 0.0006, z1], [0.0048, z1], [0.0048, z0 + 0.005]], 0, y, 30);
  if (k.d) {
    for (const sx of [-1, 1]) for (const d of [0.01, 0.024, 0.038]) k.oval(p, 'dark', z0 + d - 0.0045, z0 + d + 0.0045, y + 0.001, 0.0085, sx * r, 0.0014);
    for (const d of [0.012, 0.026]) for (const sx of [-1, 1]) k.cyl(p, 'dark', 0.0013, 0.003, sx * 0.004, y + r - 0.0005, z0 + d, 8, 0.0013, 'y');
    for (let i = 0; i < 2; i++) { const a = i * Math.PI; k.box(p, 'dark', 0.0004, 0.008, 0.009, Math.cos(a) * r, y, z1 - 0.006, 0, 0, a); }
  }
  return z0;
}

/** Senkrechtgriff (KAC-Art) mit Schienenklemme und Querbolzen; gibt die Handposition zurück */
function vgrip(k, p, z, y) {
  const len = 0.098;
  k.loft(p, 'blk', [{ s: z - 0.024, a0: y - 0.006, a1: y + 0.003, w: 0.0122, rt: 0.002, rb: 0.003 }, { s: z + 0.024, a0: y - 0.006, a1: y + 0.003, w: 0.0122, rt: 0.002, rb: 0.003 }], { seg: 2 });
  const g = new THREE.Group(); g.position.set(0, y - 0.006, z); g.rotation.x = 0.06; p.add(g);
  k.loftProfile(g, 'blk', [[-0.0148, 0], [0.0148, 0], [0.0152, -0.02], [0.0146, -0.05], [0.0152, -len + 0.008], [0.0142, -len], [-0.0142, -len], [-0.0152, -len + 0.008], [-0.0146, -0.05], [-0.0152, -0.02]], { axis: 'y', w: (yy) => 0.0142 + Math.sin(Math.min(1, -yy / len) * Math.PI) * 0.0006, rt: 0.012, rb: 0.012, step: 0.004 });
  if (k.d) {
    for (let i = 0; i < 9; i++) { const yy = -0.026 - i * 0.0062; k.loftProfile(g, 'rubber', [[-0.0152, yy], [0.0152, yy], [0.0152, yy - 0.0024], [-0.0152, yy - 0.0024]], { axis: 'y', w: 0.0148, rt: 0.0135, rb: 0.0135, step: 0.0012 }); }
    k.cyl(g, 'dark', 0.0105, 0.0015, 0, -len - 0.0002, 0, 20, 0.0105, 'y');
    k.cyl(p, 'steel', 0.0028, 0.03, 0, y - 0.003, z, 10, 0.0028, 'x'); k.cyl(p, 'blk', 0.0055, 0.005, 0.0142, y - 0.003, z, 14, 0.0055, 'x');
  }
  return new THREE.Vector3(-0.006, y - 0.05, z + 0.004);
}

/** Winkelgriff (Magpul-AFG-Art): flacher Keil an der Schiene; gibt die Handposition zurück */
function agrip(k, p, z, y) {
  const P = [[z - 0.045, y + 0.002], [z + 0.06, y + 0.002], [z + 0.06, y - 0.006], [z + 0.044, y - 0.012], [z + 0.022, y - 0.019], [z - 0.004, y - 0.032], [z - 0.026, y - 0.038], [z - 0.04, y - 0.036], [z - 0.047, y - 0.026], [z - 0.047, y - 0.006]];
  k.loftProfile(p, 'blk', P, { w: (zz) => 0.0122 + Math.max(0, Math.min(1, (z + 0.02 - zz) / 0.05)) * 0.003, rt: 0.006, rb: 0.009, step: 0.004 });
  if (k.d) for (let i = 0; i < 5; i++) { const zz = z + 0.03 - i * 0.012; k.box(p, 'dark', 0.026, 0.0014, 0.004, 0, y - 0.01 - (z + 0.06 - zz) * 0.28 + 0.0005, zz, 0.32); }
  // gehalten wie der Handschutz: Handfläche unten am Handschutz, die Schräge des Keils liegt im Handballen
  return new THREE.Vector3(0, y + 0.004, z + 0.03);
}

/** Laser-Licht-Modul (rechts an der Schiene), kompakt ca. 17 × 21 × 70 mm: Klemmplatte mit Querbolzen, Gehäuse mit Fasen und Kühlrippen,
 *  Lampenkopf mit gerändeltem Ring, Hohlspiegel, LED und Schutzglas, darunter zwei Laseröffnungen (sichtbar rot, IR) mit Schutzlippe,
 *  Justierschrauben für Höhe und Seite, Wahlschalter und Wipptaster hinten, Anschluss für den Kabelschalter, Warnaufkleber. */
function laser(k, p, s) {
  const z = (s.z0 + s.z1) / 2 - 0.01, W = 0.0084, x = s.x + 0.002, y = s.y, len = 0.058, cx = x + W;
  const zF = z - len / 2, zR = z + len / 2, yB = y - 0.0095, yT = y + 0.0115, ly = y + 0.0032, lr = 0.0074;
  // Gehäuse: vorn und hinten angefast, die Oberkante läuft hinten flacher aus
  k.loft(p, 'blk', [
    { s: zF, a0: yB + 0.0006, a1: yT - 0.0006, w: W - 0.0006, rt: 0.0034, rb: 0.0026, c: cx },
    { s: zF + 0.0016, a0: yB, a1: yT, w: W, rt: 0.0034, rb: 0.0026, c: cx },
    { s: zR - 0.006, a0: yB, a1: yT, w: W, rt: 0.0034, rb: 0.0026, c: cx },
    { s: zR - 0.0015, a0: yB + 0.0008, a1: yT - 0.0022, w: W - 0.0008, rt: 0.0038, rb: 0.003, c: cx },
    { s: zR, a0: yB + 0.0016, a1: yT - 0.0034, w: W - 0.0018, rt: 0.0034, rb: 0.0026, c: cx }], { seg: 4 });
  // Lampenkopf: Bund, gerändelter Ring, Frontring
  k.lathe(p, 'blk', [[0, zF + 0.003], [lr + 0.0002, zF + 0.003], [lr + 0.0012, zF - 0.001], [lr + 0.0012, zF - 0.008], [lr + 0.0006, zF - 0.0095], [lr - 0.0006, zF - 0.0095], [lr - 0.0006, zF - 0.008], [0, zF - 0.008]], cx, ly, 28);
  // Kinn mit den Laseröffnungen unter dem Lampenkopf
  k.loft(p, 'blk', [{ s: zF - 0.0055, a0: yB + 0.0008, a1: ly - lr + 0.0006, w: W - 0.0012, rt: 0.0012, rb: 0.0024, c: cx }, { s: zF + 0.002, a0: yB + 0.0008, a1: ly - lr + 0.0006, w: W - 0.0012, rt: 0.0012, rb: 0.0024, c: cx }], { seg: 3 });
  const ey = (yB + ly - lr) / 2 + 0.0004, ex = [cx - 0.0036, cx + 0.0036];
  // Klemmplatte zur Schiene mit zwei Querbolzen (Sechskant) – trägt das Gehäuse
  k.loft(p, 'blk', [{ s: z - 0.017, a0: y - 0.0105, a1: y + 0.0105, w: 0.0016, rt: 0.001, rb: 0.001, c: s.x + 0.0009 }, { s: z + 0.017, a0: y - 0.0105, a1: y + 0.0105, w: 0.0016, rt: 0.001, rb: 0.001, c: s.x + 0.0009 }], { seg: 2 });
  if (!k.d) return new THREE.Vector3(ex[0], ey, zF - 0.0055);
  // Lampe: Rändel, Hohlspiegel, LED, Schutzglas
  k.knurl(p, 'dark', 24, lr + 0.0012, zF - 0.0078, zF - 0.0012, cx, ly, 0.0009, 0.0007);
  k.lathe(p, 'refl', [[lr - 0.0007, zF - 0.0092], [lr * 0.62, zF - 0.0055], [0.0016, zF - 0.0028]], cx, ly, 28);
  k.cyl(p, 'warn', 0.0014, 0.0012, cx, ly, zF - 0.0032, 10);
  k.cyl(p, 'white', 0.0009, 0.0006, cx, ly, zF - 0.0041, 10);
  const gl = new THREE.Mesh(new THREE.CircleGeometry(lr - 0.0007, 28), lensMaterial([200, 215, 235])); gl.position.set(cx, ly, zF - 0.0091); gl.rotation.y = Math.PI; p.add(gl);
  // Laseröffnungen: Schutzlippe, vertiefte Gläser (links sichtbar rot, rechts IR fast schwarz)
  ex.forEach((xx, i) => {
    k.lathe(p, 'blk', [[0.0016, zF - 0.0055], [0.0026, zF - 0.0055], [0.0026, zF - 0.0072], [0.0021, zF - 0.0072], [0.0016, zF - 0.0068]], xx, ey, 16);
    k.cyl(p, 'dark', 0.0016, 0.0006, xx, ey, zF - 0.0058, 12);
    if (i === 0) { const e = new THREE.Mesh(new THREE.CircleGeometry(0.0011, 14), basic(0xff2010, 2.2)); e.position.set(xx, ey, zF - 0.0062); e.rotation.y = Math.PI; p.add(e); }
    else k.glass(p, 0.0012, xx, ey, zF - 0.0061, -1, 0.0003);
  });
  // Justierschrauben (Höhe oben, Seite außen) in Senkungen, mit Schlitz und Sicherungsring
  for (const [ax, px, py] of [['y', cx - 0.002, yT], ['x', cx + W, y - 0.0035]]) {
    const pz = zF + 0.0105, isY = ax === 'y';
    k.cyl(p, 'dark', 0.0029, 0.0012, px + (isY ? 0 : 0.0001), py + (isY ? 0.0001 : 0), pz, 14, 0.0029, ax);
    k.cyl(p, 'steel', 0.0021, 0.0014, px + (isY ? 0 : 0.0004), py + (isY ? 0.0004 : 0), pz, 14, 0.0021, ax);
    k.box(p, 'dark', isY ? 0.0032 : 0.0006, isY ? 0.0006 : 0.0032, 0.0006, px + (isY ? 0 : 0.0011), py + (isY ? 0.0011 : 0), pz);
    k.ring(p, 'blk', 0.003, 0.0004, px + (isY ? 0 : 0.0002), py + (isY ? 0.0002 : 0), pz, ax);
  }
  // Kühlrippen außen, Fugenlinie des Batteriedeckels
  for (let i = 0; i < 5; i++) k.box(p, 'dark', 0.0006, 0.0118, 0.0011, cx + W + 0.0001, y + 0.0012, zF + 0.022 + i * 0.0045);
  k.box(p, 'dark', 0.0005, 0.016, 0.0006, cx + W + 0.0001, y + 0.001, zR - 0.011);
  // Warnaufkleber (gelb, mit dunklem Laserzeichen) und Typenschild-Linien
  k.box(p, 'warn', 0.0003, 0.0058, 0.0105, cx + W + 0.0002, y - 0.0052, zF + 0.0305);
  k.box(p, 'dark', 0.00035, 0.0009, 0.0072, cx + W + 0.0003, y - 0.0052, zF + 0.0305);
  k.box(p, 'dark', 0.00035, 0.0032, 0.0009, cx + W + 0.0003, y - 0.0052, zF + 0.0272);
  for (const dy of [0.0058, 0.0081]) k.box(p, 'grey', 0.0003, 0.0007, 0.014 - (dy > 0.007 ? 0.005 : 0), cx + W + 0.0002, y + dy, zF + 0.031);
  // Wahlschalter oben hinten (Drehknopf mit Flügel und Rastmarken), Wipptaster hinten, Kabelanschluss
  k.cyl(p, 'blk', 0.0044, 0.0024, cx, yT + 0.0011, zR - 0.0125, 18, 0.0044, 'y');
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.box(p, 'dark', 0.0007, 0.0022, 0.0007, cx + Math.cos(a) * 0.0044, yT + 0.0011, zR - 0.0125 + Math.sin(a) * 0.0044, 0, -a, 0); }
  k.loft(p, 'blk', [{ s: zR - 0.0175, a0: yT + 0.0018, a1: yT + 0.0042, w: 0.0011, rt: 0.0009, rb: 0.0003, c: cx }, { s: zR - 0.0075, a0: yT + 0.0018, a1: yT + 0.0042, w: 0.0011, rt: 0.0009, rb: 0.0003, c: cx }], { seg: 2 });
  for (const [dx, dz] of [[-0.0058, -0.004], [-0.0062, 0.0005], [-0.0058, 0.005]]) k.box(p, 'white', 0.0008, 0.0002, 0.0008, cx + dx, yT + 0.0001, zR - 0.0125 + dz);
  k.loft(p, 'rubber', [{ s: zR - 0.0016, a0: y - 0.0055, a1: y + 0.0035, w: 0.0052, rt: 0.002, rb: 0.002, c: cx }, { s: zR + 0.0026, a0: y - 0.0048, a1: y + 0.0028, w: 0.0044, rt: 0.0018, rb: 0.0018, c: cx }], { seg: 3 });
  for (let i = 0; i < 3; i++) k.box(p, 'dark', 0.0078, 0.0005, 0.0004, cx, y - 0.0028 + i * 0.0026, zR + 0.0027);
  k.cyl(p, 'steel', 0.0022, 0.0018, cx + 0.0001, yT - 0.0046, zR + 0.0001, 14);
  k.cyl(p, 'dark', 0.0014, 0.0004, cx + 0.0001, yT - 0.0046, zR + 0.001, 12);
  // Klemmplatte: Unterkante greift unter die Schiene, zwei Senkschrauben halten das Gehäuse
  k.loft(p, 'blk', [{ s: z - 0.015, a0: y - 0.0122, a1: y - 0.0098, w: 0.0026, rt: 0.0008, rb: 0.001, c: s.x - 0.0004 }, { s: z + 0.015, a0: y - 0.0122, a1: y - 0.0098, w: 0.0026, rt: 0.0008, rb: 0.001, c: s.x - 0.0004 }], { seg: 2 });
  for (const dz of [-0.011, 0.011]) k.cyl(p, 'steel', 0.0013, 0.0008, s.x + 0.0009, y + 0.0108, z + dz, 10, 0.0013, 'y');
  return new THREE.Vector3(ex[0], ey, zF - 0.0062);
}

/** AK-Seitenmontage: Klemme an der linken Gehäuseschiene, Brücke über den Verschlussdeckel, Picatinny-Schiene obenauf */
function akMount(k, p, t) {
  const z0 = t.z0, z1 = t.z1, yT = t.y;
  k.loftProfile(p, 'blk', [[z0 + 0.01, 0.07], [z0 + 0.01, 0.094], [z1 - 0.03, 0.094], [z1 - 0.03, 0.07]], { w: 0.0045, rt: 0.002, rb: 0.002, c: -0.0205 });
  k.loftProfile(p, 'blk', [[z0 + 0.005, 0.088], [z0, yT - 0.012], [z0 + 0.004, yT - 0.006], [z1 - 0.004, yT - 0.006], [z1, yT - 0.012], [z1 - 0.025, 0.088]], { w: 0.0105, rt: 0.003, rb: 0.002, c: -0.012 });
  k.loftProfile(p, 'blk', [[z0, yT - 0.012], [z0, yT - 0.0058], [z1, yT - 0.0058], [z1, yT - 0.012]], { w: 0.0115, rt: 0.002, rb: 0.002 });
  railOn(k, p, z0 + 0.002, z1 - 0.002, yT);
  if (k.d) {
    const lv = new THREE.Group(); lv.position.set(-0.026, 0.083, (z0 + z1) / 2 - 0.006); p.add(lv);
    k.cyl(lv, 'steel', 0.0048, 0.006, 0, 0, 0, 14, 0.0048, 'x');
    k.loft(lv, 'blk', [{ s: -0.004, a0: -0.003, a1: 0.003, w: 0.002, rt: 0.0016, c: -0.004 }, { s: 0.042, a0: -0.0026, a1: 0.0026, w: 0.002, rt: 0.0016, c: -0.004 }]);
    k.cyl(p, 'steel', 0.0035, 0.004, -0.026, 0.075, z1 - 0.045, 10, 0.0035, 'x');
  }
}

/** HK-Klauenmontage (STANAG-Art): Fuß mit zwei Klauen auf den Gehäuseaufnahmen, Schiene obenauf, Spannhebel links */
function clawMount(k, p, t) {
  const z0 = t.z0, z1 = t.z1, y0 = t.base, yT = t.y;
  k.loftProfile(p, 'blk', [[z0, y0 + 0.004], [z0, yT - 0.0058], [z1, yT - 0.0058], [z1, y0 + 0.004], [z1 - 0.012, y0 + 0.002], [z1 - 0.018, y0 + 0.007], [z0 + 0.018, y0 + 0.007], [z0 + 0.012, y0 + 0.002]], { w: 0.0118, rt: 0.002, rb: 0.003 });
  for (const zc of [z0 + 0.008, z1 - 0.008]) for (const sx of [-1, 1]) k.loft(p, 'blk', [{ s: zc - 0.006, a0: y0 - 0.006, a1: y0 + 0.006, w: 0.0018, rt: 0.001, rb: 0.0012, c: sx * 0.0128 }, { s: zc + 0.006, a0: y0 - 0.006, a1: y0 + 0.006, w: 0.0018, rt: 0.001, rb: 0.0012, c: sx * 0.0128 }]);
  railOn(k, p, z0 + 0.002, z1 - 0.002, yT);
  if (k.d) {
    k.cyl(p, 'steel', 0.0042, 0.006, -0.0148, y0 + 0.01, z1 - 0.02, 14, 0.0042, 'x');
    k.loft(p, 'blk', [{ s: z1 - 0.024, a0: y0 + 0.007, a1: y0 + 0.013, w: 0.0018, rt: 0.0014, c: -0.017 }, { s: z1 + 0.016, a0: y0 + 0.004, a1: y0 + 0.01, w: 0.0018, rt: 0.0014, c: -0.017 }]);
    for (const zc of [z0 + 0.03, z1 - 0.04]) k.screw(p, 0.0118, y0 + 0.012, zc, 0.0019, 1, 'steel');
  }
}

/** Sattelschiene der Flinte: Seitenplatten an den Gehäuse-Stiften, Schiene obenauf */
function saddle(k, p, t) {
  const z0 = t.z0, z1 = t.z1, yT = t.y;
  for (const sx of [-1, 1]) k.loftProfile(p, 'blk', [[z0, yT - 0.006], [z0, t.base - 0.012], [z0 + 0.008, t.base - 0.02], [z1 - 0.008, t.base - 0.02], [z1, t.base - 0.012], [z1, yT - 0.006]], { w: 0.0012, rt: 0.001, rb: 0.001, c: sx * (t.hw + 0.0012) });
  k.loftProfile(p, 'blk', [[z0, yT - 0.0095], [z0, yT - 0.0058], [z1, yT - 0.0058], [z1, yT - 0.0095]], { w: t.hw + 0.0024, rt: 0.003, rb: 0.001 });
  railOn(k, p, z0 + 0.002, z1 - 0.002, yT);
  if (k.d) for (const sx of [-1, 1]) for (const zc of [z0 + 0.012, z1 - 0.012]) k.screw(p, sx * (t.hw + 0.0024), t.base - 0.008, zc, 0.0022, sx, 'steel');
}

/** Optik-Daten: Höhe der Visierlinie über der Schienen-Oberkante und Baulänge (für die Platzierung) */
const OPTIC_H = { rotpunkt: 0.037, holo: 0.036, mikro: 0.046, kompakt: 0.036, zf: 0.034, zf2: 0.041, pistolenpunkt: 0.0135 };

/** Alle gewählten Aufsätze an das Modell bauen; passt Visierlinie, Mündung und Handposition an */
export function fitAttachments(k, att) {
  const R = k.root, ud = R.userData, M = ud.mounts || {};
  if (!att) return;
  const t = M.top;
  if (att.optic && t) {
    const p = t.p || R;
    let railTop = t.y;
    if (t.kind === 'side') akMount(k, p, t);
    else if (t.kind === 'claw') clawMount(k, p, t);
    else if (t.kind === 'saddle') saddle(k, p, t);
    const o = att.optic, cy = railTop + OPTIC_H[o], zEnd = t.z1, zr = t.zr ?? t.z1;
    // Optiken sitzen hinten auf der Schiene (vor einem Klappvisier), Zielfernrohre mit Augenabstand am Schienenende
    const RV = THREE.Vector3;
    if (o === 'rotpunkt') { const zc = Math.max(t.z0 + 0.04, zr - 0.07); aimpoint(k, p, zc, railTop, cy); ud.reticle = { kind: 'dot', p, c: new RV(0, cy, zc - 0.065), r: 0.0158 }; }
    else if (o === 'holo') { const zc = Math.max(t.z0 + 0.026, zr - 0.04); holo(k, p, zc, railTop, cy); ud.reticle = { kind: 'holo', p, c: new RV(0, cy, zc - 0.022), r: 0.0155 }; }
    else if (o === 'mikro') { const zc = Math.max(t.z0 + 0.022, zr - 0.024); micro(k, p, zc, railTop, cy); ud.reticle = { kind: 'dot', p, c: new RV(0, cy, zc - 0.031), r: 0.0098 }; }
    else if (o === 'kompakt') compactScope(k, p, Math.max(t.z0 + 0.032, zr - 0.04), railTop, cy);
    else if (o === 'zf' || o === 'zf2') {
      const big = o === 'zf2', L = big ? 0.42 : 0.33, objR = big ? 0.034 : 0.0262, zr = zEnd + (big ? 0.03 : 0.035), zo = zr - L;
      const ringA = Math.max(t.z0 + 0.012, zo + L * 0.3), ringB = Math.min(zEnd - 0.012, zo + L * 0.72);
      riflescope(k, p, zo, zr, cy, objR, railTop, [ringA, ringB], 'blk', big ? 0.6 : 0.45);
    } else if (o === 'pistolenpunkt') { rmr(k, p, t.z0 + 0.03, railTop, cy); ud.reticle = { kind: 'rmr', p, c: new THREE.Vector3(0, cy, t.z0 + 0.007), r: 0.0088 }; }
    ud.sightY = cy + (p !== R ? p.position.y : 0);
    ud.optic = o;
  }
  const m = M.muzzle;
  if (att.muzzle && m) {
    const p = m.p || R;
    const zf = att.muzzle === 'sd' ? suppressor(k, p, m) : brake(k, p, m);
    if (ud.muzzle) ud.muzzle.position.z = zf + (m.p && m.p !== R ? m.p.position.z : 0);
  }
  const u = M.under;
  if (att.under && u) {
    const p = u.p || R, z = u.zGrip ?? (u.z0 + u.z1) / 2;
    ud.foreKind = att.under;
    if (att.under === 'griff') ud.fore = vgrip(k, p, z, u.y);
    else if (att.under === 'winkel') ud.fore = agrip(k, p, z, u.y);
    else if (att.under === 'zweibein') {
      const zb = u.z0 + 0.03;
      k.loft(p, 'blk', [{ s: zb - 0.02, a0: u.y - 0.012, a1: u.y + 0.002, w: 0.0128, rt: 0.002, rb: 0.004 }, { s: zb + 0.02, a0: u.y - 0.012, a1: u.y + 0.002, w: 0.0128, rt: 0.002, rb: 0.004 }], { seg: 2 });
      if (k.d) k.cyl(p, 'steel', 0.006, 0.006, 0.0145, u.y - 0.005, zb, 14, 0.006, 'x');
      bipod(k, p, 0.0145, u.y - 0.019, zb, 'blk', u.len || 0.2, true);
    }
  }
  const s = M.side;
  if (att.side && s) {
    if (s.under) {   // Pistole: unter dem Staubschutz, Gehäuse nach unten
      const g = new THREE.Group(); g.position.set(0, s.y, 0); g.rotation.z = -Math.PI / 2; (s.p || R).add(g);
      const e = laser(k, g, { x: 0, y: 0, z0: s.z0, z1: s.z1 });
      ud.laser = new THREE.Vector3(e.y, s.y - e.x, e.z);
    } else ud.laser = laser(k, s.p || R, s);
  }
}
