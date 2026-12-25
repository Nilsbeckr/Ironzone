import * as THREE from 'three';
import { buildAttachmentLOD, buildGunLOD, buildGrenadeModel } from './guns/index.js';
import { mergeToVertexColors, vertexGunMaterial } from './guns/kit.js';
import { WF } from '../world/modelle.js';
import { FF } from '../actors/body.js';
import { SURF, applySurface } from '../world/surface.js';

// Modelle der offen herumliegenden Beute (Battle Royale): Waffen, einzelne Aufsätze, Verbandtasche, Schutzweste, Granate, Patronen.
// Jedes Modell liegt so, wie man es hinlegen würde; Ursprung = Mitte unten.
let MAT = null, VMAT = null; const fertig = new Map(), _c = new THREE.Color(), _v = new THREE.Vector3(), _m3 = new THREE.Matrix3();
const stoff = () => MAT || (MAT = applySurface(new THREE.MeshStandardMaterial({ vertexColors: true }), 'prop'));

/** Teile [Formen, Datei, Teil, Farbe, Oberfläche, Kantenabrieb] zusammenfassen und mit m hinlegen */
function form(teile, m = null, lod = false) {
  const P = [], N = [], C = [], S = [], I = []; if (m) _m3.getNormalMatrix(m);
  for (const [F, datei, teil, farbe, surf, w = 0.3] of teile) {
    const g = F.raw(datei, teil, lod), A = g.attributes, v0 = P.length / 3; if (!A.position) continue; _c.set(farbe);
    for (let i = 0; i < A.position.count; i++) {
      _v.fromBufferAttribute(A.position, i); if (m) _v.applyMatrix4(m); P.push(_v.x, _v.y, _v.z); _v.fromBufferAttribute(A.normal, i); if (m) _v.applyMatrix3(_m3).normalize(); N.push(_v.x, _v.y, _v.z);
      const k = 1 + w * A.wear.getX(i); C.push(_c.r * k, _c.g * k, _c.b * k); S.push(surf);
    }
    for (const i of g.index.array) I.push(v0 + i);
  }
  const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['surf', S, 1], ['tint', new Array(S.length).fill(0), 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  g.setIndex(I); return g;
}
/** Mitte unten in den Ursprung schieben */
function mitte(list) { list[0].computeBoundingBox(); const b = list[0].boundingBox, x = -(b.min.x + b.max.x) / 2, y = -b.min.y, z = -(b.min.z + b.max.z) / 2; for (const g of list) { g.translate(x, y, z); g.computeBoundingSphere(); } return list; }
const S = SURF, dreh = (x, y, z) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z));
const BAU = {
  verband: () => { const T = [[WF, 'beute', 'tasche', 0x3c5a3a, S.cloth], [WF, 'beute', 'taschenband', 0x20251f, S.cloth], [WF, 'beute', 'schlaufe', 0x20251f, S.cloth], [WF, 'beute', 'flicken', 0x1f6b3c, S.cloth], [WF, 'beute', 'kreuz', 0xe9e8e0, S.cloth]]; return [mitte([form(T), form(T, null, true)]), stoff()]; },
  munition: () => { const T = [[WF, 'beute', 'schachtel', 0x9a8460, S.plastic], [WF, 'beute', 'huelsen', 0xa67d32, S.steel], [WF, 'beute', 'kugeln', 0x9a5a34, S.steel]]; return [mitte([form(T), form(T, null, true)]), stoff()]; },
  weste: () => { const M = new THREE.Matrix4().makeScale(1.06, 0.56, 1).multiply(dreh(Math.PI / 2, 0, 0)), T =   // Vorderseite oben, flach zusammengefallen
    [[FF, 'rumpf', 'weste', 0x6e6248, S.cloth], [FF, 'rumpf', 'taschen', 0x5f553e, S.cloth], [FF, 'rumpf', 'magazine', 0x2b2c2b, S.plastic], [FF, 'rumpf', 'gurte', 0x4b4534, S.cloth], [FF, 'rumpf', 'schnallen', 0x1c1d1b, S.plastic]]; return [mitte([form(T, M), form(T, M, true)]), stoff()]; },
  granate: () => { const mk = (d) => { const g = buildGrenadeModel('frag', d); g.rotation.z = 1.35; const p = new THREE.Group(); p.add(g); return mergeToVertexColors(p, d ? 0 : 0.6); }; return [mitte([mk(true), mk(false)]), VMAT || (VMAT = vertexGunMaterial())]; },
};
const WEIT = { verband: 7, munition: 6, weste: 9, granate: 5 };
/** Modell eines Stücks Beute: { art: 'waffe', w } | { art: 'aufsatz', slot, id } | { art: 'verband' | 'weste' | 'granate' | 'munition' } */
export function beuteModell(p) {
  if (p.art === 'waffe') return buildGunLOD(p.w.def.mesh || p.w.def.model, p.w.att);
  if (p.art === 'aufsatz') return buildAttachmentLOD(p.slot, p.id);
  if (!fertig.has(p.art)) fertig.set(p.art, BAU[p.art]());
  const [[nah, fern], mat] = fertig.get(p.art), L = new THREE.LOD(); for (const [g, d] of [[nah, 0], [fern, WEIT[p.art]]]) { const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; L.addLevel(m, d, d ? 0.5 : 0); } return L;
}
