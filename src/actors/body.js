import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { camoTexture, clothNormal } from '../core/camo.js';
import { woundify } from './wounds.js';
import { gesicht } from './gesicht.js';
import { weld } from '../core/weld.js';
import { loadForms } from '../core/forms.js';
import { kleidung, stumpf } from './haut.js';
import INDEX from './forms/index.js';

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
export function HELM(look) {
  const k = 'helm' + look;
  if (!matCache.has(k)) matCache.set(k, woundify(new THREE.MeshStandardMaterial({ map: camoTexture(look, true), normalMap: clothNormal(), normalScale: new THREE.Vector2(0.16, 0.16), roughness: 0.9 }), undefined, 'helm'));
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
// Die Teile sind in tools/formen/figur/*.mjs modelliert (Stofffalten, Taschen, Stiefel, Kopf, Hände) und liegen fertig vernetzt in ./forms.
// Hier werden sie zu Baugruppen zusammengesetzt: Stoff mit abgewickelter Tarnung, Ausrüstung mit Farbe (rgb) und Rauheit (a) je Ecke.
export const FF = await loadForms(INDEX, new URL('./forms/', import.meta.url), 1000);
const pieces = new Map(), _col = new THREE.Color();
/** Ein geformtes Teil als lose Dreiecke mit passender Abwicklung. o: uv 'zyl' (um die y-Achse, o.rep Wiederholungen), 'box' (nach Flächenrichtung), 'eigen' (aus der Form); o.c Farbe, o.r Rauheit, o.mir gespiegelt (x), o.mz gespiegelt (z), o.d Verschiebung (m) */
export function formPiece(file, name, lod, o = {}) {
  if (file === 'anzug') return kleidung(FF, name, o.teil, lod, o);   // Jacke, Hose, Stiefel: Stück eines durchgehenden Netzes
  if (file === 'hemden' && o.teil) { const k = ['hemden', name, lod, o.teil, o.weich].join(); let q = pieces.get(k); if (!q) { const a = kleidung(FF, name, o.teil, lod, { file }); q = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv']) q.setAttribute(n, a.attributes[n]); q.setAttribute('weich', new THREE.BufferAttribute(new Float32Array(a.attributes.position.count).fill(o.weich || 1), 1)); pieces.set(k, q); } return q; }
  const key = [file, name, lod, o.uv, o.rep, o.c, o.r, o.mir, o.mz, o.d, o.cz, o.w, o.weich].join(); let g = pieces.get(key); if (g) return g;
  const src = FF.raw(file, name, lod), P = src.attributes.position, N = src.attributes.normal, W = src.attributes.wear, I = src.index, n = I ? I.count : 0, flip = !!o.mir !== !!o.mz, sx = o.mir ? -1 : 1, sz = o.mz ? -1 : 1, d = o.d || [0, 0, 0];
  const p = new Float32Array(n * 3), q = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = o.c === undefined ? null : new Float32Array(n * 4), T = 0.42, tw = Math.PI * 2, cz = o.cz || 0; if (col) _col.set(o.c);
  for (let t = 0; t < n; t += 3) {
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < 3; k++) {
      const v = I.getX(t + (flip ? 2 - k : k)), i = t + k; p[i * 3] = P.getX(v) * sx + d[0]; p[i * 3 + 1] = P.getY(v) + d[1]; p[i * 3 + 2] = P.getZ(v) * sz + d[2]; q[i * 3] = N.getX(v) * sx; q[i * 3 + 1] = N.getY(v); q[i * 3 + 2] = N.getZ(v) * sz;
      nx += q[i * 3]; ny += q[i * 3 + 1]; nz += q[i * 3 + 2];
      if (col) { const w = 1 + 0.35 * (o.w ?? 1) * W.getX(v); col[i * 4] = Math.min(1, _col.r * w); col[i * 4 + 1] = Math.min(1, _col.g * w); col[i * 4 + 2] = Math.min(1, _col.b * w); col[i * 4 + 3] = o.r ?? 0.86; }   // Kanten etwas abgewetzt (heller)
    }
    if (o.uv === 'eigen') { const Q = src.attributes.uv; for (let k = 0; k < 3; k++) { const v = I.getX(t + (flip ? 2 - k : k)); uv[(t + k) * 2] = Q.getX(v); uv[(t + k) * 2 + 1] = Q.getY(v); } }   // Abwicklung aus Blender
    else if (o.uv === 'zyl') {
      const a = [0, 1, 2].map((k) => Math.atan2(p[(t + k) * 3], -(p[(t + k) * 3 + 2] - cz)) / tw), m = Math.max(...a); for (let k = 0; k < 3; k++) if (m - a[k] > 0.5) a[k] += 1;
      for (let k = 0; k < 3; k++) { const i = t + k, y = p[i * 3 + 1]; uv[i * 2] = a[k] * (o.rep || 1); uv[i * 2 + 1] = y / T; }
    } else { const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), s = 0.28; for (let k = 0; k < 3; k++) { const i = t + k, x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; uv[i * 2] = (ax > ay && ax > az ? z : x) / s; uv[i * 2 + 1] = (ay >= ax && ay >= az ? z : y) / s; } }
  }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setAttribute('weich', new THREE.BufferAttribute(new Float32Array(n).fill(o.weich || 0), 1));   // 0 starr an der Baugruppe, 1 weich über die Gelenke gebunden, 2 am Zwischenknochen des nächsten Gelenks (haut.js)
  pieces.set(key, g); return g;
}
const groups = new Map();
/** Teile [Material, Datei, Form, Optionen] je Stoff zusammenfassen -> [{ geo, lo, mat }] (gleiche Teile teilen sich die Geometrie) */
export function assemble(items) {
  const by = new Map(); for (const it of items) { if (!it) continue; if (!by.has(it[0])) by.set(it[0], []); by.get(it[0]).push(it); }
  return [...by].map(([mat, list]) => {
    const key = list.map((l) => l[1] + l[2] + JSON.stringify(l[3] || 0)).join('|') + (mat === GEAR ? 'g' : 'c'); let G2 = groups.get(key);
    if (!G2) { const mk = (lod) => weld(mergeGeometries(list.filter((l) => !lod || FF.tris(l[1], l[2], true) > 0 && !(l[3] || 0).nah).map((l) => formPiece(l[1], l[2], lod, l[3] || {})))); groups.set(key, (G2 = { geo: mk(false), lo: list.some((l) => !(l[3] || 0).nah) ? mk(true) : null })); if (!G2.lo) G2.lo = G2.geo; }
    return { ...G2, mat };
  });
}
const kits = new Map();
/** Farben der Ausrüstung je Uniform: Weste, Taschen, Rucksack, Gurte, Handschuhe, Stiefel, Tuch */
export const GEARCOL = [
  { vest: 0x4a4f3c, pouch: 0x434836, pack: 0x474b39, strap: 0x34372b, glove: 0x4a4335, boot: 0x4b3d2e, sole: 0x1c1815, scarf: 0x5d5a48, belt: 0x33352b },
  { vest: 0x574b36, pouch: 0x4e4431, pack: 0x54492f, strap: 0x3b3425, glove: 0x2c2a27, boot: 0x3a2e24, sole: 0x181513, scarf: 0x3f3a30, belt: 0x352e22 },
];
/** Baugruppen eines Soldaten (Geometrien werden geteilt): look = Uniform, band = Teamfarbe der Armbinde (-1 = keine), tone = Hautton, gog = Brille auf den Augen */
export function bodyKit(look, band = -1, tone = 0, gog = false, mask = false) {
  const key = [look, band, tone, gog, mask].join(); if (kits.has(key)) return kits.get(key);
  const torso = CAMO(look, false), legs = CAMO(look, true), skin = gesicht(tone), helm = HELM(look), C = GEARCOL[look % GEARCOL.length], K = 0x1d1e1d, kit = {};
  const g = (file, name, c, r = 0.88, o = {}) => [GEAR, file, name, { c, r, ...o }], G0 = 'anzug', G1 = 'glieder', G2 = 'rumpf', G3 = 'kopf', W = { weich: 1 };
  kit.hips = assemble([[legs, G0, 'hose', { teil: 'hips' }], g(G1, 'koppel', C.belt, 0.88, { weich: 1 }), g(G1, 'koppelzeug', C.pouch), g(G1, 'schloss', 0x26272a, 0.5)]);
  kit.chest = assemble([[torso, G0, 'jacke', { teil: 'chest' }], [torso, G0, 'kragen', { teil: 'chest' }], g(G2, 'weste', C.vest), g(G2, 'taschen', C.pouch), g(G2, 'magazine', 0x2b2c2b, 0.55), g(G2, 'gurte', C.strap), g(G2, 'schnallen', K, 0.5), g(G2, 'flicken', 0x2e3026, 0.95),
    g(G2, 'rucksack', C.pack), g(G2, 'riemen', C.strap), g(G2, 'rolle', C.scarf), g(G2, 'rollgurt', K, 0.8, { nah: true })]);
  const kopf = [[skin, 'haupt', 'k' + tone, { uv: 'eigen', weich: 1 }], (gog || tone === 1) && !mask && g(G3, 'tuch', C.scarf, 0.95, W), g(G3, 'muscheln', C.pouch, 0.6), g(G3, 'polster', K, 0.9), g(G3, 'mikro', K, 0.6, W), mask && g(G3, 'haube', [0x3a3c35, 0x2b2824][look % 2], 0.95), gog && g(G3, 'rahmen', K, 0.7), gog && g(G3, 'scheibe', 0x20262b, 0.12, { w: 0 })];
  const helmet = [[helm, G3, 'helm', { uv: 'zyl', rep: 1 }], g(G3, 'helmzeug', K, 0.62), g(G3, 'klett', C.strap, 0.95), g(G3, 'kinnriemen', C.strap, 0.9), !gog && g(G3, 'brilleH', K, 0.75), !gog && g(G3, 'brilleHg', 0x20262b, 0.12, { w: 0 })];
  kit.head = assemble(kopf); kit.helmet = assemble(helmet); kit.headAll = assemble([...kopf, ...helmet]);
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'L' : 'R', mir = s < 0;
    kit['thigh' + S] = assemble([[legs, G0, 'hose', { teil: 'thigh' + S }], !mir && g(G1, 'holster', K, 0.7), !mir && g(G1, 'holpist', 0x2a2b2d, 0.45), !mir && g(G1, 'holriemen', C.strap, 0.88, W)]);
    kit['arm' + S] = assemble([[torso, G0, 'jacke', { teil: 'arm' + S }], g(G1, 'klett', 0x33352b, 0.95, { mir, weich: 1 }), band >= 0 && g(G0, 'jacke', [0xc9cbc1, 0xb5651f][band], 0.88, { teil: 'arm' + S, binde: true, w: 0.3 })]);
    kit['fore' + S] = assemble([[torso, G0, 'jacke', { teil: 'fore' + S }], g(G1, 'lasche', 0x2a2c25, 0.95, { mir, nah: true, weich: 1 }), g(G1, 'ellbogen', K, 0.8, { weich: 2 })]);
    for (const [pose, form] of HAND_POSES[S]) {
      const w = FF.meta('hand', form).w, o = { mz: mir, d: [-w[0] / 1000, -w[1] / 1000, (mir ? 1 : -1) * w[2] / 1000] };
      kit['hand' + S + pose] = assemble([g('hand', form, C.glove, 0.86, o), g('hand', form + 'S', K, 0.62, o)]);
    }
    kit['hand' + S] = kit['hand' + S + 'locker'];
  }
  for (const S of ['L', 'R']) {
    kit['shin' + S] = assemble([[legs, G0, 'hose', { teil: 'shin' + S }], g(G1, 'schuetzer', C.strap, 0.7, { weich: 2 }), g(G1, 'knieriemen', K, 0.9, W), g(G0, 'stiefel', C.boot, 0.8, { teil: 'shin' + S }), g(G1, 'schnuerS', 0x2b2620, 0.9, { nah: true, weich: 1 }), g(G1, 'oesenS', 0x55524a, 0.45, { nah: true, weich: 1 })]);
    kit['foot' + S] = assemble([g(G0, 'stiefel', C.boot, 0.8, { teil: 'foot' + S }), g(G1, 'sohle', C.sole, 0.9, W), g(G1, 'schnuerF', 0x2b2620, 0.9, { nah: true, weich: 1 })]);
  }
  kit.anzug = true;   // Körper aus einem Guss: Schnittflächen passen genau auf die Trennlinien (haut.js stumpf)
  kits.set(key, kit); return kit;
}
/** Handhaltungen (Formen in tools/formen/figur/hand.mjs): rechts Pistolengriff lang/kurz, Faust; links Vorderschaft, Senkrechtgriff, um die Schießhand */
export const HAND_POSES = { R: [['griff', 'griff'], ['kurz', 'kurz'], ['faust', 'faust'], ['locker', 'locker']], L: [['unter', 'unter'], ['senkrecht', 'senkrecht'], ['um', 'um'], ['locker', 'locker']] };
/** Handgelenk (m) im Koordinatensystem der Hand (wie hands.js: Zylinderachse y, Handfläche auf +x), s = -1 links */
export const handWrist = (form, s, out) => { const w = FF.meta('hand', form).w; return out.set(w[0] / 1000, w[1] / 1000, s * w[2] / 1000); };
/** entspannte Hand am Unterarm: Finger nach unten, Handfläche zum Körper */
export const REST_HAND = [-1, 1].map((s) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(s, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, s, 0))));
export const HAND_Y = -0.258;   // Handgelenk am Unterarm (m unter dem Ellbogen)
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

/** Schnittfläche eines abgetrennten Glieds (Soldat): gelenk = 'ellbogenL' …, teil = Baugruppe, an der sie sitzt */
export const schnittflaeche = (gelenk, teil) => stumpf(FF, gelenk, teil);
