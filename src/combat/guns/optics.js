import * as THREE from 'three';
import { basic } from './kit.js';
import { lensMaterial } from './sights.js';

// Optiken als Aufsätze. Die Körper stammen aus tools/formen/optik.mjs (verschmolzen modelliert), hier kommen Gläser, Leuchtpunkt und Beschriftung dazu.
// Ursprung der Formen: Oberkante der Schiene (baseY), Mitte der Optik (z) bzw. Objektivende (Zielfernrohr). cy = Visierlinie / Rohrmitte.

const RED = () => basic(0xff2a1a, 4);
function scheibe(p, r, x, y, z, mat, n = 32) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, n), mat); m.position.set(x, y, z); p.add(m); return m; }
function punkt(p, r, y, z) { scheibe(p, r, 0, y, z, RED(), 12).userData.retDot = true; }
/** Skalenpunkte im Kreis um eine Verstellschraube an der rechten Seite */
function skala(k, p, x, y, z, r, n = 24) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; k.box(p, 'white', 0.0002, 0.0005, 0.0005, x, y + Math.cos(a) * r, z + Math.sin(a) * r); } }

/** Holographisches Visier: Haube aus einem Stück mit tief liegendem Fenster, Batteriefach quer vorn, Platte mit vier Schrauben hinten, Tasten links */
export function holo(k, p, z, baseY, cy) {
  const F = (key, part) => k.form(p, key, 'optik', part, 0, baseY, z);
  F('anod', 'holo'); F('gun', 'holo_fuss'); F('blk', 'holo_deckel'); F('blk', 'holo_platte');
  if (!k.d) return;
  F('gun', 'holo_schr'); F('gun', 'holo_just'); F('rubber', 'holo_tasten'); F('blk', 'holo_hebel');
  for (const dz of [0.018, -0.011]) skala(k, p, 0.02675, baseY + 0.014, z + dz, 0.0088);
  k.mark(p, 'HÖHE', 'r', 0.02685, baseY + 0.0252, z + 0.018, 0.0018, 'white'); k.mark(p, 'SEITE', 'r', 0.02685, baseY + 0.0252, z - 0.011, 0.0018, 'white');
  k.mark(p, 'HV-3', 'r', 0.0235, baseY + 0.0415, z + 0.001, 0.0042, 'white'); k.mark(p, 'HV-3', 'l', -0.0235, baseY + 0.0415, z + 0.001, 0.0042, 'white');
  for (const [dz, r] of [[-0.0074, Math.PI], [0.0054, 0]]) k.mark(p, '^', 'l', -0.02925, baseY + 0.0141, z + dz, 0.0026, 'white', 0, r);
  // Fensterglas mit dem Absehen: sitzt am Grund der hinteren Öffnung
  const w = 0.01665, h = 0.01365, r = 0.0034, s = new THREE.Shape(); s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  const g = new THREE.Mesh(new THREE.ShapeGeometry(s), lensMaterial([180, 190, 255], true)); g.position.set(0, cy, z + 0.0018); p.add(g);
  // Absehen nur für Waffenbilder; die Ego-Ansicht zeichnet es optisch im Unendlichen
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.0031, 0.0036, 32), basic(0xff2a1a, 3)); ring.position.set(0, cy, z + 0.001); ring.userData.retDot = true; p.add(ring); punkt(p, 0.00065, cy, z + 0.001);
}

/** Rotpunkt in Röhrenbauweise: Rohr und Batteriefach aus einem Guss, Verstellkappen, Drehschalter, Schienenmontage mit Rändelknauf */
export function aimpoint(k, p, z, baseY, cy) {
  const F = (key, part) => k.form(p, key, 'optik', part, 0, baseY, z);
  F('anod', 'aim'); F('blk', 'aim_kap'); F('blk', 'aim_bat'); F('blk', 'aim_schalt'); F('gun', 'aim_knauf');
  if (!k.d) return;
  for (let i = 0; i < 9; i++) { const a = Math.PI * 0.42 - i * 0.3; k.box(p, 'white', 0.0005, 0.0005, 0.0002, 0.02 + Math.cos(a) * 0.0078, baseY + 0.056 + Math.sin(a) * 0.0078, z + 0.04605); }
  k.mark(p, 'RP-30  2 MOA', 'l', -0.0195, baseY + 0.0375, z + 0.002, 0.0028, 'light'); k.mark(p, 'NR. 40 2217', 'l', -0.0195, baseY + 0.0335, z + 0.002, 0.0019, 'light');
  const ri = 0.0158; scheibe(p, ri, 0, cy, z - 0.055, lensMaterial()); scheibe(p, ri, 0, cy, z + 0.0545, lensMaterial([190, 170, 255])); punkt(p, 0.0009, cy, z - 0.0545);
}

/** Mikro-Rotpunkt auf hoher Montage */
export function micro(k, p, z, baseY, cy) {
  const F = (key, part) => k.form(p, key, 'optik', part, 0, baseY, z);
  F('anod', 'mikro'); F('anod', 'mikro_fuss'); F('blk', 'mikro_kap'); F('blk', 'mikro_rad');
  if (!k.d) return;
  F('steel', 'mikro_mut');
  for (let i = 0; i < 10; i++) { const a = -1.5 + i * 0.33; k.box(p, 'white', 0.0002, 0.0005, 0.0012, 0.02245, baseY + 0.0434 + Math.cos(a) * 0.0072, z + 0.004 + Math.sin(a) * 0.0072, a); }
  k.mark(p, 'MR-2', 'l', -0.0133, baseY + 0.0352, z + 0.012, 0.0024, 'white');
  scheibe(p, 0.0098, 0, cy, z - 0.027, lensMaterial(), 28); scheibe(p, 0.0098, 0, cy, z + 0.027, lensMaterial([190, 170, 255]), 28); punkt(p, 0.0007, cy, z - 0.0265);
}

/** Kompaktoptik 4×: Prismengehäuse mit Höhenrad unter dem Objektiv, Drehlager hinten, zwei Klemmhebel links, Drehknauf rechts, Notvisier obenauf */
export function compactScope(k, p, z, baseY, cy) {
  const F = (key, part) => k.form(p, key, 'optik', part, 0, baseY, z);
  F('fde2', 'kompakt'); F('fde2', 'kompakt_fuss'); F('fde2', 'kompakt_rad'); F('fde2', 'kompakt_knauf'); F('fde2', 'kompakt_klemme'); F('blk', 'kompakt_arm');
  if (!k.d) return;
  F('blk', 'kompakt_visier'); F('tan', 'kompakt_muenze');
  k.mark(p, 'KO 4×32', 'l', -0.0243, baseY + 0.0372, z - 0.025, 0.0048, 'light'); k.mark(p, 'NR. 13-20809', 'l', -0.0243, baseY + 0.0305, z - 0.025, 0.0022, 'light');
  k.glass(p, 0.0178, 0, cy, z - 0.0685, -1, 0.0016); k.ring(p, 'dark', 0.0172, 0.0007, 0, cy, z - 0.0712, 'z'); k.glass(p, 0.0154, 0, cy, z + 0.0715, 1, 0.0013);
}

/** Pistolen-Rotpunkt mit geschlossenem Gehäuse auf dem Schlitten */
export function rmr(k, p, z, baseY, cy) {
  const F = (key, part) => k.form(p, key, 'optik', part, 0, baseY, z);
  F('anod', 'rmr'); if (!k.d) return; F('rubber', 'rmr_tasten'); F('steel', 'rmr_schr');
  k.cyl(p, 'dark', 0.0018, 0.0016, 0, baseY + 0.0056, z + 0.004, 12, 0.0014, 'z');
  const s = new THREE.Shape(), w = 0.0109, h = 0.0089, r = 0.0036; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  for (const [dz, tint] of [[-0.0185, [200, 170, 255]], [0.0075, [170, 190, 255]]]) { const g = new THREE.Mesh(new THREE.ShapeGeometry(s), lensMaterial(tint, true)); g.position.set(0, cy, z + dz); p.add(g); }
  punkt(p, 0.00045, cy, z - 0.018);
}

/** Offenes Reflexvisier: große Scheibe in einer Haube, flaches Deck mit Strahler, Klemmhebel rechts */
export function reflex(k, p, z, baseY, cy) {
  const F = (key, part) => k.form(p, key, 'optik', part, 0, baseY, z);
  F('anod', 'reflex'); F('blk', 'reflex_hebel'); if (!k.d) return; F('rubber', 'reflex_tasten'); F('steel', 'reflex_schr');
  k.cyl(p, 'dark', 0.0021, 0.002, 0, baseY + 0.0152, z + 0.0084, 14, 0.0016, 'z'); k.mark(p, 'RX-1', 'l', -0.0182, baseY + 0.0208, z + 0.017, 0.0026, 'white');
  const s = new THREE.Shape(); [[-13.9, 20], [13.9, 20], [13.9, 35.4], [7.6, 43.2], [-7.6, 43.2], [-13.9, 35.4]].forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x / 1000, y / 1000 - (cy - baseY)));
  const g = new THREE.Mesh(new THREE.ShapeGeometry(s), lensMaterial([255, 150, 130], true)); g.position.set(0, cy, z - 0.0165); g.rotation.x = -0.12; p.add(g); punkt(p, 0.0007, cy, z - 0.016);
}

/** Zielfernrohr: zo = Objektivende; gross = 34er-Ausführung. rings = z-Lage der beiden Montageringe */
export function riflescope(k, p, zo, cy, baseY, rings, gross = false) {
  const n = gross ? 'zfg' : 'zf', L = gross ? 0.42 : 0.33, R = gross ? 0.034 : 0.0262, tz = zo + L * (gross ? 0.465 : 0.45), F = (key, part, dz = zo) => k.form(p, key, 'optik', n + part, 0, baseY, dz);
  F('anod', ''); F('blk', '_turm'); F('blk', '_vring'); F('rubber', '_okr');
  for (const rz of rings) { F('gun', '_ring', rz); if (k.d) F('steel', '_ringschr', rz); }
  if (!k.d) return;
  k.glass(p, R - 0.0024, 0, cy, zo + 0.0095, -1, R * 0.09); k.ring(p, 'dark', R - 0.003, 0.0008, 0, cy, zo + 0.008, 'z'); k.glass(p, 0.0176, 0, cy, zo + L - 0.0065, 1, 0.0016);
  // Skalen: Höhe und Seite (Striche um den unteren Bund), Vergrößerung, Parallaxe
  for (let i = -6; i <= 6; i++) { const a = i * 0.2, l = i % 2 ? 0.0016 : 0.0026;
    k.box(p, 'white', 0.0004, l, 0.0002, Math.sin(a) * 0.01305, cy + 0.0192 + l / 2, tz + Math.cos(a) * 0.01305, 0, a, 0); k.box(p, 'white', l, 0.0004, 0.0002, 0.0192 + l / 2, cy + Math.sin(a) * 0.01305, tz + Math.cos(a) * 0.01305, -a, 0, 0); }
  k.box(p, 'white', 0.0005, 0.0034, 0.0002, 0, cy + 0.0165, tz + 0.01325);
  for (let i = 0; i < 8; i++) { const a = -0.85 + i * 0.24; k.box(p, 'white', 0.0006, 0.0002, 0.0018, Math.sin(a) * 0.01895, cy + Math.cos(a) * 0.01895, zo + L * 0.766, 0, 0, -a); }
  k.mark(p, gross ? 'ZF 5-25×56' : 'ZF 3-12×42', 'l', -0.0187, cy + 0.0002, zo + L * 0.705, 0.0032, 'light'); k.ring(p, 'gun', R + 0.0001, 0.0005, 0, cy, zo + 0.0078, 'z');
}
