import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { camoTexture, clothNormal } from '../core/camo.js';
import { woundify } from './wounds.js';

// Körperformen der Soldaten. Einheitskörper (passen in einen Würfel der Kantenlänge 1, Mittelpunkt im Ursprung) werden skaliert und zu
// Baugruppen zusammengesetzt: Becken, Rumpf, Kopf, Helm, Oberschenkel, Unterschenkel, Fuß, Ober- und Unterarm. Lebende Soldaten und
// Ragdolls benutzen dieselben Baugruppen (bodyKit) – beim Tod ändert sich am Aussehen nichts, Wunden bleiben an ihrer Stelle.

function lathe(profile, seg, uRep = 1, vRep = 1) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uRep, uv.getY(i) * vRep);
  return g;
}
function seamNormals(g, rows, cols) {   // doppelte Eckpunkte an der Naht bekommen dieselbe Normale
  const n = g.attributes.normal;
  for (let j = 0; j < rows; j++) { const a = j * cols, b = a + cols - 1; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
/** Körper aus elliptischen (leicht kantigen) Querschnitten */
function loft(rings, seg, uRep, vRep, pow = 2.5) {
  const pos = [], uv = [], idx = [], e = 2 / pow;
  rings.forEach(([y, rx, rz, zo = 0], j) => {
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(rx * Math.sign(c) * Math.abs(c) ** e, y, zo + rz * Math.sign(s) * Math.abs(s) ** e);
      uv.push(i / seg * uRep, j / (rings.length - 1) * vRep);
    }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return seamNormals(g, rings.length, seg + 1);
}

// ---------------------------------------------------------------- Kopf
const HEAD_Y = 0.135, HEAD_H = 0.115;   // Kopfmitte und halbe Höhe im Hals-Koordinatensystem
const gs = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
/** Kopf mit Schädel, Stirn, Augenhöhlen, Nase, Jochbein, Lippen, Kinn und Kiefer (Gesicht nach -Z, dort dichter unterteilt) */
function headGeometry(C = 40, Rr = 30) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= Rr; j++) {
    const th = j / Rr * Math.PI, ny = Math.cos(th), sr = Math.sin(th);
    for (let i = 0; i <= C; i++) {
      const t = i / C * 2 - 1, a = Math.PI * Math.sign(t) * Math.abs(t) ** 1.4, nx = Math.sin(a) * sr, nz = -Math.cos(a) * sr;
      let x = nx * 0.0755, y = ny * HEAD_H, z = nz * 0.094;
      const front = Math.max(0, -nz), back = Math.max(0, nz);
      if (ny > -0.25) z += back * 0.010;                                        // Hinterkopf
      if (ny < 0.15) { const k = Math.min(1, (0.15 - ny) / 0.9); x *= 1 - k * 0.2; z += back * k * -0.034; z -= front * k * 0.006; }   // Kiefer schmaler, Nacken eingezogen
      z += Math.max(0, front - 0.72) * 0.02 * (1 - Math.abs(ny) * 0.4);         // Gesicht etwas flacher als eine Kugel
      if (front > 0.15) {
        const f = Math.min(1, (front - 0.15) * 2), ax = Math.abs(x);
        z -= f * 0.0055 * gs(ax, y, 0.024, 0.030, 0.024, 0.0085);               // Brauenwulst
        z += f * 0.0125 * gs(ax, y, 0.031, 0.012, 0.0145, 0.0105);              // Augenhöhlen
        z -= f * 0.0052 * gs(ax, y, 0.031, 0.0115, 0.0105, 0.0062);             // Augäpfel/Lider
        z -= f * 0.0135 * gs(x, y, 0, 0.002, 0.0078, 0.016);                    // Nasenrücken
        z -= f * 0.0165 * gs(x, y, 0, -0.018, 0.0088, 0.0088);                  // Nasenspitze
        z -= f * 0.0075 * gs(ax, y, 0.0105, -0.0215, 0.0062, 0.0062);           // Nasenflügel
        z -= f * 0.0045 * gs(ax, y, 0.047, -0.006, 0.015, 0.012); x += Math.sign(x) * f * 0.002 * gs(ax, y, 0.052, -0.004, 0.016, 0.014);   // Jochbein
        z += f * 0.004 * gs(ax, y, 0.041, -0.040, 0.013, 0.018);                // Wangen eingefallen
        z -= f * 0.0062 * gs(x, y, 0, -0.0425, 0.019, 0.0050);                  // Oberlippe
        z -= f * 0.0070 * gs(x, y, 0, -0.0535, 0.017, 0.0052);                  // Unterlippe
        z += f * 0.0030 * gs(x, y, 0, -0.0478, 0.022, 0.0020);                  // Mundspalte
        z -= f * 0.0085 * gs(x, y, 0, -0.081, 0.018, 0.013);                    // Kinn
      }
      pos.push(x, HEAD_Y + y, z); uv.push(0.5 + a / (Math.PI * 2), (y + HEAD_H) / (2 * HEAD_H));
    }
  }
  for (let j = 0; j < Rr; j++) for (let i = 0; i < C; i++) { const a = j * (C + 1) + i, b = a + 1, c = a + C + 1, d = c + 1; if (j) idx.push(a, b, c); if (j < Rr - 1) idx.push(b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); seamNormals(g, Rr + 1, C + 1);
  // Ausrichtung prüfen: Normalen müssen nach außen zeigen
  const p = g.attributes.position, n = g.attributes.normal, m = (Rr >> 1) * (C + 1) + (C >> 1);
  if (n.getZ(m) * p.getZ(m) < 0) { const id = g.index.array; for (let i = 0; i < id.length; i += 3) { const t = id[i + 1]; id[i + 1] = id[i + 2]; id[i + 2] = t; } g.computeVertexNormals(); seamNormals(g, Rr + 1, C + 1); }
  return g;
}
/** Gesichtstextur (gemalt): Hautton mit Rötungen und Poren, Augen, Brauen, Lippen, Bartschatten */
function faceTexture(tone) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  let s = 9973 * (tone + 3); const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const T = [[202, 158, 130], [178, 130, 99], [104, 70, 50]][tone], rgb = (k, a = 1, dr = 0, dg = 0, db = 0) => `rgba(${T[0] * k + dr | 0},${T[1] * k + dg | 0},${T[2] * k + db | 0},${a})`;
  const U = (px, d = 0.083) => W / 2 + Math.atan2(px, d) / (Math.PI * 2) * W, V = (py) => H - (py + HEAD_H) / (2 * HEAD_H) * H;
  const soft = (cx, cy, rx, ry, color) => { x.save(); x.translate(cx, cy); x.scale(rx, ry); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)')); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); };
  x.fillStyle = rgb(1); x.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { const k = r() < 0.5 ? 0.9 : 1.07; soft(r() * W, r() * H, 14 + r() * 40, 14 + r() * 40, rgb(k, 0.10, r() * 10)); }
  for (const sx of [-1, 1]) { soft(U(sx * 0.046), V(-0.016), 34, 46, rgb(0.97, 0.35, 22, -6, -6)); soft(U(sx * 0.031), V(0.006), 40, 30, rgb(0.72, 0.45)); }   // Wangen, Augenringe
  soft(U(0), V(-0.018), 20, 26, rgb(0.98, 0.5, 20, -8, -8));
  // Bartschatten
  for (let i = 0; i < 5200; i++) { const px = (r() - 0.5) * 0.14, py = -0.028 - r() * 0.085; if (py > -0.04 && Math.abs(px) > 0.03 && r() < 0.7) continue; if (Math.abs(px) < 0.016 && Math.abs(py + 0.048) < 0.009) continue; x.fillStyle = `rgba(48,36,30,${0.14 + r() * 0.18})`; x.fillRect(U(px), V(py), 1.4, 2.6); }
  // Haare (unter dem Helm, an den Schläfen und im Nacken sichtbar)
  x.fillStyle = ['#3a2c20', '#1f1814', '#120e0c'][tone];
  { const edge = (u) => { const a = Math.abs(u - 0.5) * 2; return a < 0.3 ? 0.062 : a < 0.46 ? 0.062 - (a - 0.3) / 0.16 * 0.075 : a < 0.58 ? -0.013 : a < 0.7 ? -0.013 - (a - 0.58) / 0.12 * 0.05 : -0.063; };   // Haaransatz: Stirn, Schläfe, um das Ohr, Nacken
    for (let k = 0; k < 5; k++) { x.globalAlpha = 0.34; x.beginPath(); x.moveTo(0, 0); for (let i = 0; i <= 128; i++) { const u = i / 128; x.lineTo(u * W, V(edge(u) + 0.004 * k) + (r() - 0.5) * 7); } x.lineTo(W, 0); x.closePath(); x.fill(); } x.globalAlpha = 1; }
  const hairC = [['#2c2118', '#4a3828', '#5b4632'], ['#17120f', '#2b221b', '#382d24'], ['#0d0a09', '#1c1613', '#2a221d']][tone];
  for (let i = 0; i < 26000; i++) { x.fillStyle = hairC[i % 3]; const u = r(), py = -0.06 + r() * 0.18, a = Math.abs(u - 0.5) * 2; if (py < 0.055 && a < 0.42) continue; if (py < -0.01 && a < 0.62) continue; x.globalAlpha = 0.5; x.fillRect(u * W, V(py), 2, 5 + r() * 6); }
  x.globalAlpha = 1;
  // Augen
  for (const sx of [-1, 1]) {
    const ex = U(sx * 0.031), ey = V(0.0115), ew = 25, eh = 10.5;
    x.save(); x.beginPath(); x.ellipse(ex, ey, ew, eh, 0, 0, 7); x.clip();
    x.fillStyle = '#d9d2c8'; x.fillRect(ex - 40, ey - 20, 80, 40); soft(ex - sx * ew * 0.9, ey, 14, 12, 'rgba(170,90,80,0.5)');
    x.fillStyle = ['#4d6b7a', '#4a3a24', '#2a1c12'][tone]; x.beginPath(); x.ellipse(ex, ey - 1, 10.5, 11.5, 0, 0, 7); x.fill();
    x.fillStyle = '#080808'; x.beginPath(); x.ellipse(ex, ey - 1, 4.6, 5.2, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(ex + 2, ey - 6, 3, 3);
    x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(ex - 40, ey - 20, 80, 12); x.restore();
    x.strokeStyle = 'rgba(38,24,18,.9)'; x.lineWidth = 3; x.beginPath(); x.ellipse(ex, ey, ew, eh, 0, Math.PI * 1.02, Math.PI * 1.98); x.stroke();
    x.strokeStyle = rgb(0.62, 0.8); x.lineWidth = 1.6; x.beginPath(); x.ellipse(ex, ey, ew, eh, 0, 0.1, Math.PI - 0.1); x.stroke(); x.beginPath(); x.ellipse(ex, ey - 5, ew * 1.05, eh * 1.25, 0, Math.PI * 1.08, Math.PI * 1.92); x.stroke();
    for (let i = 0; i < 260; i++) { const t = r(), bx = U(sx * (0.012 + t * 0.036)), by = V(0.0275 + Math.sin(t * 2.4) * 0.0035 + (r() - 0.5) * 0.0055); x.strokeStyle = ['rgba(62,44,30,.55)', 'rgba(30,22,17,.6)', 'rgba(16,12,10,.6)'][tone]; x.lineWidth = 1.3; x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + sx * (3 + r() * 5), by - 2 - r() * 4); x.stroke(); }
  }
  // Mund, Nasenlöcher
  x.fillStyle = rgb(0.82, 0.9, 12, -14, -10); x.beginPath(); x.ellipse(U(0), V(-0.0425), 31, 10, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(U(0), V(-0.0535), 27, 11, 0, 0, 7); x.fill();
  x.strokeStyle = 'rgba(50,20,18,.85)'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(U(-0.023), V(-0.0475)); x.quadraticCurveTo(U(0), V(-0.0492), U(0.023), V(-0.0475)); x.stroke();
  for (const sx of [-1, 1]) { x.fillStyle = 'rgba(40,18,14,.85)'; x.beginPath(); x.ellipse(U(sx * 0.0065), V(-0.0262), 4, 3.4, 0, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Helm: hinten und an den Seiten tiefer gezogen, vorn auf Stirnhöhe. Geschlossene Schale: Innenseite, Rand, Außenseite
 *  (fliegt der Helm ab, sieht man von unten hinein statt durch ihn hindurch) */
function helmetGeometry(seg = 26) {
  const g = lathe([[0.001, 0.455], [0.155, 0.43], [0.3, 0.34], [0.405, 0.18], [0.452, -0.02], [0.466, -0.3], [0.462, -0.47], [0.472, -0.5], [0.485, -0.5], [0.515, -0.47], [0.512, -0.3], [0.5, -0.02], [0.445, 0.2], [0.33, 0.37], [0.17, 0.47], [0.001, 0.5]], seg, 2, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z) || 1, k = Math.max(0, Math.min(1, (0.1 - y) / 0.6)), side = Math.abs(x) / r, back = Math.max(0, z / r), front = Math.max(0, -z / r);
    p.setXYZ(i, x * (1 - 0.03 * k * back), y - k * (0.10 * side ** 3 + 0.17 * back ** 2 - 0.06 * front ** 2), z * (1 + 0.04 * front * k));
  }
  g.computeVertexNormals(); return g;
}

export const UNIT = {
  box: new THREE.BoxGeometry(1, 1, 1),
  /** abgerundeter Quader (Taschen, Rucksack, Platten) */
  pad: new RoundedBoxGeometry(1, 1, 1, 2, 0.16),
  /** Gliedmaße: oben etwas kräftiger, Enden gerundet */
  limb: lathe([[0.001, -0.5], [0.24, -0.492], [0.38, -0.45], [0.43, -0.3], [0.47, 0.0], [0.5, 0.26], [0.47, 0.42], [0.32, 0.488], [0.001, 0.5]], 14, 1, 1),
  finger: lathe([[0.001, -0.5], [0.36, -0.42], [0.46, -0.2], [0.5, 0.3], [0.3, 0.48], [0.001, 0.5]], 7, 1, 1),
  ball: new THREE.SphereGeometry(0.5, 16, 11),
  /** Rumpf: Taille, Brustkorb, Schulterlinie */
  torso: loft([[-0.5, 0.41, 0.44], [-0.34, 0.4, 0.43], [-0.12, 0.42, 0.46], [0.12, 0.48, 0.5], [0.3, 0.5, 0.49], [0.41, 0.48, 0.42], [0.47, 0.36, 0.33], [0.5, 0.17, 0.22]], 18, 2, 1.1),
  helmet: helmetGeometry(),
  /** Hals: nutzt eine ruhige Hautstelle der Gesichtstextur */
  neck: (() => { const g = lathe([[0.001, -0.5], [0.46, -0.49], [0.5, -0.2], [0.47, 0.2], [0.46, 0.49], [0.001, 0.5]], 18), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.385 + 0.02 * Math.sin(uv.getX(i) * Math.PI * 2), 0.46 + uv.getY(i) * 0.03); return g; })(),
  /** Kopf in echten Maßen (Meter, Hals-Koordinatensystem) */
  head: headGeometry(),
  /** Fuß des Stiefels (Meter, Ursprung am Knöchel, Spitze nach -Z) */
  foot: (() => {
    const g = loft([[-0.5, 0.40, 0.49], [-0.36, 0.5, 0.52], [-0.12, 0.49, 0.5], [0.12, 0.45, 0.42, 0.06], [0.34, 0.38, 0.30, 0.17], [0.5, 0.34, 0.22, 0.25]], 14, 1, 1, 3);
    g.scale(0.104, 0.105, 0.278); g.translate(0, 0.0, -0.062); return g;
  })(),
};
/** Einfachere Fassungen derselben Formen für Soldaten in einiger Entfernung (Geometrie wird getauscht, Material bleibt) */
const LOW = new Map([
  [UNIT.pad, UNIT.box], [UNIT.limb, lathe([[0.001, -0.5], [0.38, -0.44], [0.46, 0], [0.49, 0.28], [0.3, 0.49], [0.001, 0.5]], 7, 1, 1)], [UNIT.finger, UNIT.box], [UNIT.ball, new THREE.SphereGeometry(0.5, 8, 6)],
  [UNIT.torso, loft([[-0.5, 0.41, 0.44], [-0.12, 0.42, 0.46], [0.2, 0.5, 0.5], [0.41, 0.48, 0.42], [0.5, 0.17, 0.22]], 10, 2, 1.1)], [UNIT.helmet, helmetGeometry(12)], [UNIT.head, headGeometry(18, 13)],
  [UNIT.neck, (() => { const g = new THREE.CylinderGeometry(0.47, 0.47, 1, 8, 1, true), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.385, 0.47); return g; })()],
  [UNIT.foot, (() => { const g = new THREE.BoxGeometry(0.098, 0.1, 0.26); g.translate(0, 0, -0.06); return g; })()],
]);
const UNITS = new Set([...Object.values(UNIT), ...LOW.values()]);

/** Körperteil in eine Gruppe setzen (Maße in Metern) */
export function part(parent, geo, sx, sy, sz, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = true; parent.add(m); return m;
}

/** Performance: alle Körperteile einer Gruppe zu je einem Mesh pro Stoff (Textur) und einem für die Ausrüstung (Vertexfarben) zusammenfassen */
export function mergeParts(group, gearMat = GEAR) {
  const cloth = new Map(), gear = [], col = new THREE.Color();
  for (const m of [...group.children]) {
    if (!m.isMesh || !UNITS.has(m.geometry)) continue;
    m.updateMatrix();
    let g = m.geometry.clone().applyMatrix4(m.matrix);
    if (g.index) { const ni = g.toNonIndexed(); g.dispose(); g = ni; }
    if (m.material.map) { if (!cloth.has(m.material)) cloth.set(m.material, []); cloth.get(m.material).push(g); }
    else {
      const n = g.attributes.position.count, arr = new Float32Array(n * 3);
      col.copy(m.material.color);
      for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      gear.push(g);
    }
    group.remove(m);
  }
  const out = [];
  for (const [mat, list] of cloth) { const mesh = new THREE.Mesh(mergeGeometries(list), mat); mesh.castShadow = true; group.add(mesh); out.push(mesh); for (const g of list) g.dispose(); }
  if (gear.length) { const mesh = new THREE.Mesh(mergeGeometries(gear), gearMat); mesh.castShadow = true; group.add(mesh); out.push(mesh); for (const g of gear) g.dispose(); }
  return out;
}

// ---------------------------------------------------------------- Materialien (alle können Wunden darstellen, siehe wounds.js)
const matCache = new Map();
/** einfarbige Ausrüstung: nur Farbträger, wird beim Zusammenfassen in Vertexfarben übernommen */
export function M(c, rough = 0.86) { const k = c + ':' + rough; if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: rough })); return matCache.get(k); }
/** Uniform: Tarnstoff mit Gewebe-/Faltenrelief */
export function CAMO(team, dark) {
  const k = 'camo' + team + dark;
  if (!matCache.has(k)) matCache.set(k, woundify(new THREE.MeshStandardMaterial({ map: camoTexture(team, dark), normalMap: clothNormal(), normalScale: new THREE.Vector2(0.75, 0.75), roughness: 0.94 }), undefined, 'cloth'));
  return matCache.get(k);
}
/** Helmbezug: derselbe Tarnstoff, aber straff gespannt (kaum Relief) */
function HELM(look) {
  const k = 'helm' + look;
  if (!matCache.has(k)) matCache.set(k, woundify(new THREE.MeshStandardMaterial({ map: camoTexture(look, true), normalMap: clothNormal(), normalScale: new THREE.Vector2(0.16, 0.16), roughness: 0.9 }), undefined, 'helm'));
  return matCache.get(k);
}
export function SKIN(tone) {
  const k = 'skin' + tone;
  if (!matCache.has(k)) matCache.set(k, woundify(new THREE.MeshStandardMaterial({ map: faceTexture(tone), roughness: 0.66 }), undefined, 'skin'));
  return matCache.get(k);
}
/** Ausrüstung (Weste, Taschen, Stiefel): Vertexfarben, feines Geweberelief */
export const GEAR = woundify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, normalMap: clothNormal(), normalScale: new THREE.Vector2(0.3, 0.3) }), undefined, 'gear');

/** Handschuh mit Fingern: Handfläche am Ursprung, Finger zeigen nach -Y (leicht gekrümmt) */
export function handParts(parent, side, mat) {
  part(parent, UNIT.pad, 0.078, 0.085, 0.034, 0, -0.03, 0, mat);
  for (let i = 0; i < 4; i++) part(parent, UNIT.finger, 0.021, 0.062 - Math.abs(i - 1.4) * 0.006, 0.021, (i - 1.5) * 0.0195, -0.093, -0.012, mat, 0.45, 0, 0);
  part(parent, UNIT.finger, 0.023, 0.058, 0.023, -side * 0.045, -0.04, -0.014, mat, 0.3, 0, -side * 0.7);
}

// ---------------------------------------------------------------- Baukasten
const kits = new Map();
/** Baugruppen eines Soldaten (Geometrien werden geteilt): look = Uniform, band = Teamfarbe der Armbinde (-1 = keine), tone = Hautton, gog = Brille auf den Augen */
export function bodyKit(look, band = -1, tone = 0, gog = false) {
  const key = [look, band, tone, gog].join(); if (kits.has(key)) return kits.get(key);
  const torso = CAMO(look, false), legs = CAMO(look, true), skin = SKIN(tone);
  const VEST = M(0x53593f), POUCH = M(0x464c35), PACK = M(0x4c5138), DARK = M(0x25262a), BOOT = M(0x2a2420), SOLE = M(0x161412), GLOVE = M(0x2a2925), GLASS = M(0x14161a, 0.22);
  const kit = {}, mk = (name, fn) => { const g = new THREE.Group(), l = new THREE.Group(); fn(g, true); fn(l, false); for (const m of l.children) m.geometry = LOW.get(m.geometry) || m.geometry; const lo = mergeParts(l); kit[name] = mergeParts(g).map((m) => ({ geo: m.geometry, lo: (lo.find((n) => n.material === m.material) || m).geometry, mat: m.material })); };   // (Material nur in der nahen Fassung: dann auch fern dieselbe Geometrie)
  // Kleinteile nur in der nahen Fassung (hi): Riemen, Laschen, Schnallen, Taschenklappen – fern sieht man sie nicht, sie kosten dort nichts
  const STRAP = M(0x2c2f26), BUCKLE = M(0x1a1a19, 0.6), PATCH = M(0x3a3f2e), TAB = M(0x23251f);
  const bx = (g, sx, sy, sz, x, y, z, mat, rx, ry, rz) => part(g, UNIT.box, sx, sy, sz, x, y, z, mat, rx, ry, rz), pd = (g, sx, sy, sz, x, y, z, mat, rx, ry, rz) => part(g, UNIT.pad, sx, sy, sz, x, y, z, mat, rx, ry, rz);
  const helmet = (g, hi) => {
    part(g, UNIT.helmet, 0.212, 0.146, 0.246, 0, 0.234, 0.008, HELM(look));
    // Innenausstattung: Polster am Scheitel und an den Seiten, Kinnriemen-Halter (sichtbar, wenn der Helm abfällt)
    part(g, UNIT.pad, 0.11, 0.016, 0.13, 0, 0.286, 0.008, DARK); for (const sx of [-1, 1]) part(g, UNIT.pad, 0.016, 0.05, 0.1, sx * 0.084, 0.245, 0.012, DARK);
    part(g, UNIT.pad, 0.042, 0.034, 0.02, 0, 0.226, -0.119, DARK);
    for (const sx of [-1, 1]) part(g, UNIT.pad, 0.012, 0.018, 0.11, sx * 0.106, 0.203, 0.005, DARK);
    if (!gog) { part(g, UNIT.pad, 0.156, 0.05, 0.032, 0, 0.27, -0.107, GLASS, -0.55); part(g, UNIT.pad, 0.164, 0.058, 0.02, 0, 0.268, -0.098, DARK, -0.55); }
    if (hi) {
      pd(g, 0.062, 0.014, 0.05, 0, 0.3, 0.035, PATCH, -0.25);                       // Klettfeld oben
      pd(g, 0.07, 0.042, 0.026, 0, 0.222, 0.124, PATCH, 0.3);                      // Gegengewicht/Akkutasche hinten
      for (const sx of [-1, 1]) {
        bx(g, 0.006, 0.095, 0.009, sx * 0.083, 0.122, -0.012, STRAP, 0, 0, -sx * 0.12);   // Kinnriemen
        bx(g, 0.012, 0.014, 0.01, sx * 0.086, 0.172, -0.012, BUCKLE);
        for (const dz of [-0.04, 0, 0.04]) bx(g, 0.004, 0.006, 0.012, sx * 0.113, 0.212, dz + 0.005, BUCKLE);   // Schienenschlitze
      }
      bx(g, 0.05, 0.006, 0.01, 0, 0.065, -0.07, STRAP);                             // Kinnschale
    }
  };
  const head = (g, hi) => {
    part(g, UNIT.neck, 0.112, 0.16, 0.115, 0, 0.02, 0.012, skin);
    part(g, UNIT.head, 1, 1, 1, 0, 0, 0, skin);
    for (const sx of [-1, 1]) { part(g, UNIT.pad, 0.034, 0.07, 0.066, sx * 0.083, 0.14, 0.006, DARK); part(g, UNIT.box, 0.006, 0.1, 0.014, sx * 0.071, 0.085, -0.028, DARK, 0.35, 0, sx * 0.22); }
    part(g, UNIT.pad, 0.07, 0.014, 0.03, 0, 0.03, -0.062, DARK);
    if (gog) { part(g, UNIT.pad, 0.155, 0.056, 0.04, 0, 0.148, -0.082, GLASS); part(g, UNIT.pad, 0.162, 0.064, 0.026, 0, 0.148, -0.07, DARK); }
    if (hi) {   // Sprechgarnitur: Bügelmikrofon links, Kabel am Hals
      bx(g, 0.005, 0.005, 0.075, -0.082, 0.098, -0.05, DARK, 0.25, 0.32, 0); part(g, UNIT.ball, 0.014, 0.012, 0.016, -0.06, 0.086, -0.086, DARK);
      bx(g, 0.004, 0.06, 0.004, -0.07, 0.07, 0.01, DARK, 0.2);
    }
  };
  const shin = (g, hi) => {
    part(g, UNIT.limb, 0.132, 0.40, 0.15, 0, -0.18, 0.006, legs);
    part(g, UNIT.ball, 0.145, 0.15, 0.15, 0, -0.005, 0, legs);
    part(g, UNIT.limb, 0.118, 0.21, 0.135, 0, -0.355, 0.004, BOOT);
    part(g, UNIT.limb, 0.126, 0.05, 0.142, 0, -0.268, 0.004, BOOT);
    part(g, UNIT.ball, 0.14, 0.135, 0.075, 0, -0.02, -0.066, DARK);
    if (hi) {
      part(g, UNIT.limb, 0.152, 0.016, 0.162, 0, -0.065, 0.004, STRAP); part(g, UNIT.limb, 0.15, 0.016, 0.16, 0, 0.03, 0.002, STRAP);   // Riemen des Knieschoners
      bx(g, 0.016, 0.022, 0.01, 0.07, -0.065, 0.02, BUCKLE);
      for (let i = 0; i < 5; i++) { const y = -0.29 - i * 0.022; bx(g, 0.034, 0.004, 0.005, 0, y, -0.0625, TAB, 0, 0, 0.35); bx(g, 0.034, 0.004, 0.005, 0, y - 0.006, -0.0625, TAB, 0, 0, -0.35); }   // Schnürung
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) bx(g, 0.006, 0.006, 0.006, sx * 0.02, -0.285 - i * 0.025, -0.0615, BUCKLE);   // Ösen
      part(g, UNIT.limb, 0.122, 0.022, 0.139, 0, -0.247, 0.004, M(0x231e1b));      // gepolsterter Schaftrand
    }
  };
  const foot = (g, hi, oy = 0) => {
    part(g, UNIT.foot, 1, 1, 1, 0, oy, 0, BOOT); part(g, UNIT.pad, 0.108, 0.024, 0.286, 0, oy - 0.044, -0.062, SOLE);
    if (hi) {
      part(g, UNIT.pad, 0.102, 0.03, 0.085, 0, oy - 0.047, 0.035, SOLE);                                   // Absatz
      for (let i = 0; i < 6; i++) bx(g, 0.1, 0.006, 0.012, 0, oy - 0.058, -0.17 + i * 0.03, SOLE);        // Profil
      part(g, UNIT.pad, 0.1, 0.03, 0.06, 0, oy - 0.028, -0.17, M(0x241f1c));                               // Zehenkappe
    }
  };
  mk('hips', (g, hi) => {
    part(g, UNIT.ball, 0.37, 0.27, 0.25, 0, -0.015, 0, legs);
    part(g, UNIT.torso, 0.4, 0.075, 0.27, 0, 0.07, 0, M(0x33342a));
    part(g, UNIT.pad, 0.1, 0.1, 0.07, 0.15, 0.02, -0.13, POUCH); part(g, UNIT.pad, 0.1, 0.1, 0.07, -0.15, 0.02, -0.13, POUCH);
    if (hi) {
      pd(g, 0.058, 0.044, 0.014, 0, 0.07, -0.138, BUCKLE); bx(g, 0.03, 0.012, 0.006, 0, 0.07, -0.146, M(0x3a3a38, 0.5));   // Koppelschloss
      for (const sx of [-1, 1]) { pd(g, 0.104, 0.03, 0.074, sx * 0.15, 0.065, -0.132, POUCH); bx(g, 0.014, 0.022, 0.004, sx * 0.15, 0.052, -0.17, TAB); }   // Klappen, Zuglaschen
      pd(g, 0.13, 0.1, 0.055, 0.02, 0.02, 0.145, POUCH); pd(g, 0.132, 0.026, 0.058, 0.02, 0.07, 0.146, STRAP);          // Abwurfsack hinten
      for (const sx of [-1, 1]) bx(g, 0.012, 0.075, 0.008, sx * 0.07, 0.07, -0.137, STRAP);                             // Koppelschlaufen
    }
  });
  mk('chest', (g, hi) => {
    part(g, UNIT.torso, 0.42, 0.56, 0.25, 0, 0.26, 0, torso);
    part(g, UNIT.ball, 0.36, 0.2, 0.235, 0, 0.0, 0, torso);                                    // Bauch (schließt die Lücke, wenn sich der Rumpf beugt)
    part(g, UNIT.pad, 0.3, 0.33, 0.075, 0, 0.3, -0.118, VEST); part(g, UNIT.pad, 0.3, 0.33, 0.075, 0, 0.3, 0.118, VEST);
    part(g, UNIT.torso, 0.445, 0.21, 0.28, 0, 0.19, 0, VEST);
    for (const sx of [-1, 1]) part(g, UNIT.pad, 0.075, 0.045, 0.27, sx * 0.115, 0.505, 0, VEST);
    for (const px of [-0.095, 0, 0.095]) part(g, UNIT.pad, 0.082, 0.135, 0.052, px, 0.2, -0.172, POUCH);
    part(g, UNIT.pad, 0.085, 0.105, 0.05, 0.1, 0.375, -0.168, M(0x3c4630));
    part(g, UNIT.box, 0.006, 0.2, 0.006, 0.13, 0.52, -0.16, M(0x1b1b1b));
    part(g, UNIT.pad, 0.08, 0.11, 0.1, -0.215, 0.17, -0.02, POUCH);
    part(g, UNIT.limb, 0.095, 0.17, 0.095, 0.215, 0.16, 0.03, M(0x3d4433));
    part(g, UNIT.pad, 0.33, 0.37, 0.17, 0, 0.3, 0.232, PACK); part(g, UNIT.pad, 0.2, 0.16, 0.06, 0, 0.24, 0.335, M(0x444a33));
    part(g, UNIT.limb, 0.115, 0.36, 0.115, 0, 0.525, 0.225, M(0x3b4230), 0, 0, Math.PI / 2);
    if (hi) {
      part(g, UNIT.limb, 0.17, 0.045, 0.17, 0, 0.555, 0.004, torso);                                  // Kragen
      // Plattenträger: Kantenband, Schulterpolster, Kummerbund, Namensband, Klettfeld
      bx(g, 0.29, 0.012, 0.012, 0, 0.462, -0.158, STRAP); bx(g, 0.29, 0.012, 0.012, 0, 0.138, -0.158, STRAP);
      for (const sx of [-1, 1]) { pd(g, 0.085, 0.022, 0.13, sx * 0.115, 0.53, -0.01, STRAP); pd(g, 0.028, 0.16, 0.2, sx * 0.207, 0.235, 0.01, VEST); bx(g, 0.03, 0.006, 0.18, sx * 0.21, 0.29, 0.01, STRAP); bx(g, 0.03, 0.006, 0.18, sx * 0.21, 0.24, 0.01, STRAP); }
      bx(g, 0.075, 0.026, 0.006, -0.085, 0.41, -0.157, PATCH); bx(g, 0.05, 0.034, 0.006, -0.085, 0.37, -0.157, TAB);
      // Magazintaschen: Klappen mit Zuglasche, Gummizug
      for (const px of [-0.095, 0, 0.095]) { pd(g, 0.086, 0.034, 0.058, px, 0.262, -0.174, POUCH); bx(g, 0.016, 0.024, 0.005, px, 0.25, -0.205, TAB); bx(g, 0.084, 0.006, 0.006, px, 0.17, -0.2, STRAP); }
      pd(g, 0.088, 0.028, 0.054, 0.1, 0.42, -0.17, M(0x3c4630)); bx(g, 0.05, 0.03, 0.004, 0.1, 0.38, -0.195, PATCH);   // Verwaltungstasche
      for (const y of [0.33, 0.29]) bx(g, 0.1, 0.006, 0.006, -0.085, y, -0.158, STRAP);                       // MOLLE-Reihen frei sichtbar
      bx(g, 0.016, 0.035, 0.016, 0.13, 0.415, -0.16, BUCKLE);                                                  // Funk-Sprechtaste
      // Rucksack: Deckel, Seitentaschen, Kompressionsriemen, Schulterträger
      pd(g, 0.335, 0.075, 0.18, 0, 0.47, 0.235, M(0x464b34)); bx(g, 0.2, 0.01, 0.006, 0, 0.47, 0.326, STRAP);
      for (const sx of [-1, 1]) {
        pd(g, 0.055, 0.2, 0.11, sx * 0.175, 0.24, 0.23, M(0x444a33)); pd(g, 0.058, 0.035, 0.115, sx * 0.175, 0.34, 0.23, STRAP);
        bx(g, 0.016, 0.32, 0.005, sx * 0.09, 0.31, 0.318, STRAP); bx(g, 0.028, 0.02, 0.008, sx * 0.09, 0.38, 0.32, BUCKLE); bx(g, 0.028, 0.02, 0.008, sx * 0.09, 0.2, 0.32, BUCKLE);
        pd(g, 0.055, 0.17, 0.016, sx * 0.1, 0.43, -0.162, STRAP, 0.1); bx(g, 0.03, 0.02, 0.008, sx * 0.1, 0.355, -0.17, BUCKLE);   // Träger vorn über die Weste
      }
      pd(g, 0.21, 0.04, 0.066, 0, 0.31, 0.336, STRAP);                                                         // Klappe der Fronttasche
      for (let i = 0; i < 4; i++) bx(g, 0.24, 0.006, 0.005, 0, 0.17 + i * 0.03, 0.302, STRAP);                // MOLLE am Rucksack
    }
  });
  mk('head', head); mk('helmet', helmet); mk('headAll', (g, hi) => { head(g, hi); helmet(g, hi); });
  for (const s of [-1, 1]) {
    const L = s < 0 ? 'L' : 'R';
    mk('thigh' + L, (g, hi) => {
      part(g, UNIT.limb, 0.175, 0.52, 0.195, 0, -0.22, 0, legs); if (s > 0) part(g, UNIT.pad, 0.05, 0.17, 0.1, 0.092, -0.15, 0, DARK);
      if (hi) {
        if (s > 0) { pd(g, 0.034, 0.05, 0.036, 0.105, -0.05, 0.012, BUCKLE); for (const y of [-0.12, -0.2]) part(g, UNIT.limb, 0.19, 0.014, 0.205, 0, y, 0, STRAP); }   // Pistole im Holster, Beinriemen
        else { pd(g, 0.032, 0.14, 0.115, -0.088, -0.25, 0, legs); pd(g, 0.036, 0.035, 0.12, -0.09, -0.175, 0, legs); bx(g, 0.006, 0.02, 0.012, -0.108, -0.19, 0, TAB); }   // Beintasche mit Klappe
      }
    });
    mk('arm' + L, (g, hi) => {
      part(g, UNIT.ball, 0.138, 0.138, 0.138, 0, 0, 0, torso); part(g, UNIT.limb, 0.118, 0.35, 0.118, 0, -0.145, 0, torso);
      if (band >= 0) part(g, UNIT.limb, 0.128, 0.07, 0.128, 0, -0.115, 0, M([0x2f6fe0, 0xd63a28][band], 0.8));
      if (hi) { pd(g, 0.024, 0.085, 0.07, s * 0.058, -0.205, 0, torso); bx(g, 0.006, 0.045, 0.05, s * 0.071, -0.21, 0, PATCH); pd(g, 0.026, 0.022, 0.074, s * 0.059, -0.155, 0, torso); }   // Ärmeltasche mit Klettfeld
    });
    mk('fore' + L, (g, hi) => {
      part(g, UNIT.ball, 0.1, 0.1, 0.1, 0, 0, 0, torso); part(g, UNIT.limb, 0.098, 0.3, 0.098, 0, -0.125, 0, torso); part(g, UNIT.limb, 0.078, 0.05, 0.078, 0, -0.262, 0, GLOVE);
      if (hi) { part(g, UNIT.limb, 0.106, 0.034, 0.106, 0, -0.235, 0, torso); bx(g, 0.02, 0.03, 0.006, 0, -0.235, 0.054, TAB); }   // Ärmelbund mit Klettlasche
      const h = new THREE.Group(); handParts(h, s, GLOVE); for (const c of [...h.children]) { c.position.y -= 0.27; g.add(c); }
    });
  }
  mk('shin', shin); mk('foot', foot);
  kits.set(key, kit);
  return kit;
}
/** Eigener Baukasten (z. B. Zombies): je Baugruppe eine Bau-Funktion fn(group, hi), nahe und ferne Fassung wie bei bodyKit */
export function makeKit(builders) {
  const kit = {};
  for (const [name, fn] of Object.entries(builders)) {
    const g = new THREE.Group(), l = new THREE.Group(); fn(g, true); fn(l, false);
    for (const m of l.children) m.geometry = LOW.get(m.geometry) || m.geometry;
    const lo = mergeParts(l); kit[name] = mergeParts(g).map((m) => ({ geo: m.geometry, lo: (lo.find((n) => n.material === m.material) || m).geometry, mat: m.material }));
  }
  return kit;
}
/** eigene Grundform für makeKit anmelden (wird wie die Einheitskörper zusammengefasst); low = einfachere Fassung für die Ferne */
export function addUnit(geo, low = null) { UNITS.add(geo); if (low) { LOW.set(geo, low); UNITS.add(low); } return geo; }
export { HEAD_H, lathe, loft };
/** Baugruppe als Meshes in eine Gruppe hängen */
export function addKit(group, list) { const out = []; for (const { geo, lo, mat } of list) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.userData.lod = [geo, lo]; group.add(m); out.push(m); } return out; }
/** Detailstufe wählen: 0 nah, 1 fern (einfachere Geometrie), 2 weit (zusätzlich ohne Schatten und Umgebungsverdeckung) */
export function setLod(meshes, l) { for (const m of meshes) { const L = m.userData.lod; if (L) m.geometry = L[l ? 1 : 0]; m.castShadow = l < 2; m.userData.noAO = l > 0; } }
/** passende Stufe nach scheinbarer Größe (Zoom des Zielfernrohrs zählt) */
export function lodFor(d, fov) { const e = d * fov / 70; return e < 15 ? 0 : e < 60 ? 1 : 2; }
