import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weld } from '../core/weld.js';
import { GELENKE, PUNKT, BIND } from './bindung.js';
import { KNOCHEN, NR, EIGEN, ZEHEN, gebunden, bindung } from './haut.js';
import { woundify } from './wounds.js';
import { bewegtStoff } from '../core/geteilt.js';

/** Darstellung einer Figur als ganzer Körper: alle Baugruppen (~25 Teile an 14 Gelenkgruppen) werden je Stoff zu EINEM weich gehäuteten Netz zusammengefasst.
 *  Knochen sind die Gelenkgruppen selbst, dazu in jedem Gelenk ein Zwischenknochen mit halber Drehung (haut.js). Aus ~25 Zeichenaufrufen werden ~5.
 *  Lebende, Ragdolls und abgerissene Glieder benutzen dieselben Netze: ein Skelett zeichnet nur die Baugruppen, die unter seiner Wurzel hängen und sichtbar sind.
 *  Fehlt eine Baugruppe (abgerissen, ausgeblendet), folgt der Rand der Nachbarin starr, die Trennlinie bleibt sauber.
 *  Die Einzelteile bleiben unsichtbar im Baum: nur die Trefferprüfung (WoundBody.trace) arbeitet auf ihnen. */
const SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 2.1);   // grob, aber sicher (auch liegend/fallend); erspart das teure Neuberechnen über alle Ecken
const cache = new Map(), stuecke = new Map();

// Häutung: bis zu drei gewichtete Knochen, starre Teile lesen nur einen. skinIndex.w = Baugruppe der Ecke; steht in deren Matrix an Stelle [3] eine 1, ist sie
// ausgeblendet (alle Ecken fallen auf einen Punkt). Gilt für alle gehäuteten Netze (Figuren, Handschuhe).
THREE.ShaderChunk.skinbase_vertex = `#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	if ( skinWeight.y > 0.0 ) { boneMatX = boneMatX * skinWeight.x + getBoneMatrix( skinIndex.y ) * skinWeight.y; if ( skinWeight.z > 0.0 ) boneMatX += getBoneMatrix( skinIndex.z ) * skinWeight.z; }
	int bTeil = int( skinIndex.w ) * 4, bBreit = textureSize( boneTexture, 0 ).x; if ( texelFetch( boneTexture, ivec2( bTeil % bBreit, bTeil / bBreit ), 0 ).w > 0.5 ) boneMatX = mat4( 0.0 );
#endif`;
THREE.ShaderChunk.skinning_vertex = '#ifdef USE_SKINNING\n\ttransformed = ( bindMatrixInverse * vec4( ( boneMatX * ( bindMatrix * vec4( transformed, 1.0 ) ) ).xyz, 1.0 ) ).xyz;\n#endif';
THREE.ShaderChunk.skinnormal_vertex = '#ifdef USE_SKINNING\n\tobjectNormal = ( bindMatrixInverse * ( boneMatX * ( bindMatrix * vec4( objectNormal, 0.0 ) ) ) ).xyz;\n\t#ifdef USE_TANGENT\n\t\tobjectTangent = ( bindMatrixInverse * ( boneMatX * ( bindMatrix * vec4( objectTangent, 0.0 ) ) ) ).xyz;\n\t#endif\n#endif';

function merged(parts) {
  const key = parts.map((p) => p.geo.uuid + ':' + p.b).join('|');
  let g = cache.get(key); if (g) return g;
  const names = Object.keys(parts[0].geo.attributes).filter((n) => n !== 'weich' && parts.every((p) => p.geo.attributes[n] && p.geo.attributes[n].itemSize === parts[0].geo.attributes[n].itemSize));
  const mixed = parts.some((p) => p.geo.index) && parts.some((p) => !p.geo.index);
  g = mergeGeometries(parts.map(({ geo, teil, b }) => {
    const k = geo.uuid + ':' + b; let q = stuecke.get(k); if (!q) stuecke.set(k, (q = gebunden(geo, teil, b)));
    let c = new THREE.BufferGeometry(); for (const n of [...names, 'skinIndex', 'skinWeight']) c.setAttribute(n, q.attributes[n]); if (q.index) c.setIndex(q.index); if (mixed && c.index) c = c.toNonIndexed(); return c;
  }), false);
  if (!g) return null;
  g = weld(g);
  g.boundingSphere = SPHERE.clone(); g.boundingBox = new THREE.Box3().setFromCenterAndSize(SPHERE.center, new THREE.Vector3(4.2, 4.2, 4.2));
  cache.set(key, g); return g;
}

// ---------------------------------------------------------------- Skelett
const N0 = KNOCHEN.length, MAXN = 48, DUMMY = new THREE.Object3D(), ID = new THREE.Matrix4(), GN = GELENKE.map(([n, p, c]) => [NR[n], NR[p], NR[c], PUNKT[n], EIGEN[n]]), _q = new Float64Array(MAXN * 4), _m = new THREE.Matrix4(), _b = new THREE.Matrix4();
const INV = new Map();   // Umkehrung der Bindelage
const inv = (teil, b) => { const k = teil + b; let m = INV.get(k); if (!m) { const { R, t } = bindung(teil, b); INV.set(k, (m = new THREE.Matrix4().set(R[0], R[1], R[2], t[0], R[3], R[4], R[5], t[1], R[6], R[7], R[8], t[2], 0, 0, 0, 1).invert())); } return m; };
/** Drehung (Quaternion) aus der Matrix ab Stelle o nach _q */
function drehung(M, o, k) {
  const a = M[o], d = M[o + 1], g = M[o + 2], b = M[o + 4], e = M[o + 5], h = M[o + 6], c = M[o + 8], f = M[o + 9], i = M[o + 10], t = a + e + i; let x, y, z, w, s;
  if (t > 0) { s = 0.5 / Math.sqrt(t + 1); w = 0.25 / s; x = (h - f) * s; y = (c - g) * s; z = (d - b) * s; } else if (a > e && a > i) { s = 2 * Math.sqrt(1 + a - e - i); w = (h - f) / s; x = 0.25 * s; y = (b + d) / s; z = (c + g) / s; }
  else if (e > i) { s = 2 * Math.sqrt(1 + e - a - i); w = (c - g) / s; x = (b + d) / s; y = 0.25 * s; z = (f + h) / s; } else { s = 2 * Math.sqrt(1 + i - a - e); w = (d - b) / s; x = (c + g) / s; y = (f + h) / s; z = 0.25 * s; }
  _q[k * 4] = x; _q[k * 4 + 1] = y; _q[k * 4 + 2] = z; _q[k * 4 + 3] = w;
}
/** Lage c ohne die Eigendrehung um die Achse a gegenüber p nach o schreiben (gleicher Gelenkpunkt P): Drehung aufgeteilt in Schwenk und Verdrehung */
function ohneDrehung(M, p, c, o, a, P) {
  drehung(M, p, 0); drehung(M, c, 1); const px = -_q[0], py = -_q[1], pz = -_q[2], pw = _q[3], cx = _q[4], cy = _q[5], cz = _q[6], cw = _q[7];
  const rx = pw * cx + px * cw + py * cz - pz * cy, ry = pw * cy - px * cz + py * cw + pz * cx, rz = pw * cz + px * cy - py * cx + pz * cw, rw = pw * cw - px * cx - py * cy - pz * cz;   // Drehung von c gegenüber p
  let d = rx * a[0] + ry * a[1] + rz * a[2], w = rw; const l = Math.hypot(d, w); if (l < 1e-4) { d = 0; w = 1; } else { d /= l; w /= l; } if (w < 0) { w = -w; d = -d; }
  const tx = -a[0] * d, ty = -a[1] * d, tz = -a[2] * d, x = cw * tx + cx * w + cy * tz - cz * ty, y = cw * ty - cx * tz + cy * w + cz * tx, z = cw * tz + cx * ty - cy * tx + cz * w, q = cw * w - cx * tx - cy * ty - cz * tz;
  const A = 1 - 2 * (y * y + z * z), B = 2 * (x * y - z * q), C = 2 * (x * z + y * q), D = 2 * (x * y + z * q), E = 1 - 2 * (x * x + z * z), F = 2 * (y * z - x * q), G = 2 * (x * z - y * q), H = 2 * (y * z + x * q), I = 1 - 2 * (x * x + y * y), X = P[0], Y = P[1], Z = P[2];
  const jx = M[c] * X + M[c + 4] * Y + M[c + 8] * Z + M[c + 12], jy = M[c + 1] * X + M[c + 5] * Y + M[c + 9] * Z + M[c + 13], jz = M[c + 2] * X + M[c + 6] * Y + M[c + 10] * Z + M[c + 14];
  M[o] = A; M[o + 1] = D; M[o + 2] = G; M[o + 3] = 0; M[o + 4] = B; M[o + 5] = E; M[o + 6] = H; M[o + 7] = 0; M[o + 8] = C; M[o + 9] = F; M[o + 10] = I; M[o + 11] = 0; M[o + 12] = jx - A * X - B * Y - C * Z; M[o + 13] = jy - D * X - E * Y - F * Z; M[o + 14] = jz - G * X - H * Y - I * Z; M[o + 15] = 1;
}
class Skelett extends THREE.Skeleton {
  /** teile = [Gruppe, Name, Nummer] */
  constructor(teile, n, root, extras) {
    super(new Array(n).fill(DUMMY), new Array(n).fill(ID)); this.teile = teile; this.root = root; this.extras = extras; this.da = new Uint8Array(n); this.zehen = teile.filter((t) => ZEHEN[t[1]]); this.ruht = 0;   // 1 = noch einmal rechnen, dann 2 = Lage bleibt (liegender Körper)
  }
  update() {
    if (this.ruht === 2) return; if (this.ruht) this.ruht = 2;
    const M = this.boneMatrices, da = this.da; da.fill(0);
    for (const [g, name, b] of this.teile) { let o = g; while (o && o !== this.root && o.visible) o = o.parent; if (o === this.root) { da[b] = 1; _m.multiplyMatrices(g.matrixWorld, inv(name, b)).toArray(M, b * 16); M[b * 16 + 3] = 0; } }
    // fehlende Nachbarn übernehmen die Lage der vorhandenen: erst von innen nach außen, dann zurück (2 = nur geliehen)
    const leih = (von, nach) => { M.copyWithin(nach * 16, von * 16, von * 16 + 16); da[nach] = 2; };
    for (const [, p, c] of GN) if (!da[c] && da[p]) leih(p, c); for (let i = GN.length - 1; i >= 0; i--) { const [, p, c] = GN[i]; if (!da[p] && da[c]) leih(c, p); } for (const [, p, c] of GN) if (!da[c] && da[p]) leih(p, c);
    for (const [k, p, c0, P, D] of GN) {
      let c = c0; if (D) { if (da[p] === 1 && da[c0] === 1) { ohneDrehung(M, p * 16, c0 * 16, D[0] * 16, D[1], P); da[D[0]] = 1; c = D[0]; } else if (da[c0]) M.copyWithin(D[0] * 16, c0 * 16, c0 * 16 + 16); }
      if (da[p] !== 1 || da[c] !== 1) { if (da[p]) M.copyWithin(k * 16, (da[c] === 1 ? c : p) * 16, (da[c] === 1 ? c : p) * 16 + 16); continue; }
      const u = p * 16, v = c * 16, o = k * 16; drehung(M, u, 0); drehung(M, v, 1);
      const dot = _q[0] * _q[4] + _q[1] * _q[5] + _q[2] * _q[6] + _q[3] * _q[7], sg = dot < 0 ? -1 : 1; let x = _q[0] + sg * _q[4], y = _q[1] + sg * _q[5], z = _q[2] + sg * _q[6], w = _q[3] + sg * _q[7]; const l = 1 / Math.hypot(x, y, z, w); x *= l; y *= l; z *= l; w *= l;
      const f = Math.min(1.1, 1 / Math.sqrt((1 + Math.min(1, Math.abs(dot))) / 2));   // etwas aufgeweitet: gleicht den Volumenverlust beim Beugen aus
      const X = P[0], Y = P[1], Z = P[2], jx = ((M[u] + M[v]) * X + (M[u + 4] + M[v + 4]) * Y + (M[u + 8] + M[v + 8]) * Z + M[u + 12] + M[v + 12]) / 2, jy = ((M[u + 1] + M[v + 1]) * X + (M[u + 5] + M[v + 5]) * Y + (M[u + 9] + M[v + 9]) * Z + M[u + 13] + M[v + 13]) / 2, jz = ((M[u + 2] + M[v + 2]) * X + (M[u + 6] + M[v + 6]) * Y + (M[u + 10] + M[v + 10]) * Z + M[u + 14] + M[v + 14]) / 2;
      const a = (1 - 2 * (y * y + z * z)) * f, b = 2 * (x * y - z * w) * f, cc = 2 * (x * z + y * w) * f, d = 2 * (x * y + z * w) * f, e = (1 - 2 * (x * x + z * z)) * f, g = 2 * (y * z - x * w) * f, h = 2 * (x * z - y * w) * f, i = 2 * (y * z + x * w) * f, j = (1 - 2 * (x * x + y * y)) * f;
      M[o] = a; M[o + 1] = d; M[o + 2] = h; M[o + 3] = 0; M[o + 4] = b; M[o + 5] = e; M[o + 6] = i; M[o + 7] = 0; M[o + 8] = cc; M[o + 9] = g; M[o + 10] = j; M[o + 11] = 0; M[o + 12] = jx - a * X - b * Y - cc * Z; M[o + 13] = jy - d * X - e * Y - g * Z; M[o + 14] = jz - h * X - i * Y - j * Z; M[o + 15] = 1;
    }
    for (const [g, name, b] of this.zehen) {   // Zehen: Lage des Fußes, am Ballen um den Winkel w gebogen
      const [z, P, A] = ZEHEN[name], w = da[b] === 1 ? g.userData.zehe || 0 : 0, u = b * 16, o = z * 16; if (!w) { M.copyWithin(o, u, u + 16); M[o + 3] = 0; continue; }
      const s = Math.sin(w), k = 1 - Math.cos(w), x = A[0], y = A[1], q = A[2], r0 = 1 - k * (y * y + q * q), r1 = k * x * y - s * q, r2 = k * x * q + s * y, r3 = k * x * y + s * q, r4 = 1 - k * (x * x + q * q), r5 = k * y * q - s * x, r6 = k * x * q - s * y, r7 = k * y * q + s * x, r8 = 1 - k * (x * x + y * y);
      const tx = P[0] - r0 * P[0] - r1 * P[1] - r2 * P[2], ty = P[1] - r3 * P[0] - r4 * P[1] - r5 * P[2], tz = P[2] - r6 * P[0] - r7 * P[1] - r8 * P[2];
      for (let i = 0; i < 3; i++) { const a = M[u + i], e = M[u + 4 + i], c = M[u + 8 + i]; M[o + i] = a * r0 + e * r3 + c * r6; M[o + 4 + i] = a * r1 + e * r4 + c * r7; M[o + 8 + i] = a * r2 + e * r5 + c * r8; M[o + 12 + i] = a * tx + e * ty + c * tz + M[u + 12 + i]; } M[o + 3] = 0; M[o + 7] = M[o + 11] = 0; M[o + 15] = 1;
    }
    // Wundhöhlen und -ränder liegen auf der verformten Haut, nicht auf dem starren Teil
    for (const e of this.extras) { if (da[e.b] !== 1) continue; const E = _b.elements; E.fill(0); for (let k = 0; k < 3; k++) { const w = e.W[k] / 255, o = e.I[k] * 16; if (w > 0) for (let i = 0; i < 16; i++) E[i] += M[o + i] * w; } e.o.matrixWorld.multiplyMatrices(_b, e.M); }
    for (const [, , b] of this.teile) if (da[b] !== 1) M[b * 16 + 3] = 1;
    if (this.boneTexture !== null) this.boneTexture.needsUpdate = true;
  }
}

const ord = (m) => NR[m.parent && m.parent.userData.teil] ?? N0;
export class BodyBatch {
  /** s: Figur mit root und lodM (Meshes mit userData.lod = [nah, fern]); die Gruppen tragen ihren Namen in userData.teil. extras: siehe WoundBody */
  constructor(s, extras = []) { this.s = s; this.extras = extras; this.meshes = []; this.lod = 0; this.U = null; this.build(); }

  /** (neu) zusammenfassen – nach Austausch von Teilen (andere Handhaltung, Stumpf beim Kriecher) erneut aufrufen */
  build() {
    this._weg(); const s = this.s, nr = new Map(), teile = [], byMat = new Map(); let frei = N0;
    for (const m of [...s.lodM].sort((a, b) => ord(a) - ord(b))) {   // feste Reihenfolge: gleiche Teile ergeben dasselbe (geteilte) Netz
      const g = m.parent; if (!g) continue; const name = g.userData.teil || '';
      if (!nr.has(g)) { const b = BIND[name] ? NR[name] : frei++; nr.set(g, b); teile.push([g, name, b]); }
      const L = m.userData.lod || [m.geometry, m.geometry], mat = m.material, b = nr.get(g); m.visible = false; m.userData.nurTreffer = true;
      let e = byMat.get(mat); if (!e) byMat.set(mat, (e = { hi: [], lo: [] })); e.hi.push({ geo: L[0], teil: name, b }); e.lo.push({ geo: L[1], teil: name, b });
    }
    this.teile = teile; this.n = frei; this.skel = new Skelett(teile, frei, s.root, this.extras);
    for (const [mat, e] of byMat) { const hi = merged(e.hi), lo = merged(e.lo); if (hi && lo) this._mesh(mat, [hi, lo], s.root); else console.error('Körper: Teile passen nicht zusammen', mat); }
    if (this.U) this.wunden(this.U); this.setLod(this.lod);
  }
  _mesh(mat, geo, root) {
    bewegtStoff(mat); const sm = new THREE.SkinnedMesh(geo[0], mat); sm.bind(this.skel, ID); sm.boundingSphere = SPHERE.clone(); sm.userData.geo = geo; sm.userData.batch = true; sm.userData.base = mat; sm.castShadow = true; root.add(sm); this.meshes.push(sm); return sm;
  }
  /** Wunddaten der Figur an ihre Stoffe hängen (U) bzw. wieder lösen (null) */
  wunden(U) {
    this.U = U; for (const m of this.meshes) { const b = m.userData.base; if (!b._w) continue; if (m.material !== b) m.material.dispose(); m.material = U ? woundify(b.clone(), U) : b; }
  }
  setLod(l) { this.lod = l; for (const m of this.meshes) { m.geometry = m.userData.geo[l ? 1 : 0]; m.castShadow = l < 2; m.userData.noAO = l > 0; } }
  /** Umfasst die Netze: Kugel um einen Punkt der Welt (Ragdolls liegen nicht an ihrer Wurzel) */
  mitte(p, r = 1.6) { for (const m of this.meshes) { m.boundingSphere.center.copy(p); m.boundingSphere.radius = r; } }
  _weg() { for (const m of this.meshes) { m.removeFromParent(); if (m.material !== m.userData.base) m.material.dispose(); } this.meshes.length = 0; if (this.skel) { this.skel.dispose(); this.skel = null; } }
  dispose() { this._weg(); }
}
