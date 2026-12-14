import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weld } from '../core/weld.js';

/** Performance: der Körper eines Soldaten/Zombies besteht aus ~25 Teilen an 14 Gelenkgruppen (je Gruppe ein Mesh pro Stoff).
 *  Für die Darstellung werden alle Teile eines Stoffs zu EINEM starr gehäuteten Mesh zusammengefasst (jede Ecke hängt zu 100 % an ihrer Gruppe),
 *  die vorhandenen Gruppen dienen direkt als Knochen. Aus ~25 Draw Calls je Figur werden so ~5 (Hauptbild, Schatten, Umgebungsverdeckung).
 *  Die Originalteile bleiben unsichtbar im Baum: Trefferprüfung (WoundBody.trace) und Wunden arbeiten weiter auf ihnen.
 *  Sobald eine Figur Wunden trägt (eigene Materialien je Gruppe), zeigt sie wieder die Einzelteile, bis die Wunden gelöscht werden (Neuerscheinen). */
const ID = new THREE.Matrix4(), NONE = new THREE.Matrix4().makeScale(0, 0, 0);   // NONE: ausgeblendete Gruppe -> alle Ecken auf einen Punkt (unsichtbar)
const SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 2.1);   // grob, aber sicher (auch liegend/fallend); erspart das teure Neuberechnen über alle Ecken
const cache = new Map();

// Starre Häutung: jede Ecke hängt an genau einer Gruppe -> nur eine Knochenmatrix lesen statt vier (three.js mischt sonst immer vier).
// (Gilt für alle gehäuteten Meshes; außer diesen Körpern gibt es im Spiel keine.)
THREE.ShaderChunk.skinbase_vertex = '#ifdef USE_SKINNING\n\tmat4 boneMatX = getBoneMatrix( skinIndex.x );\n#endif';
THREE.ShaderChunk.skinning_vertex = '#ifdef USE_SKINNING\n\ttransformed = ( bindMatrixInverse * ( boneMatX * ( bindMatrix * vec4( transformed, 1.0 ) ) ) ).xyz;\n#endif';
THREE.ShaderChunk.skinnormal_vertex = '#ifdef USE_SKINNING\n\tobjectNormal = ( bindMatrixInverse * ( boneMatX * ( bindMatrix * vec4( objectNormal, 0.0 ) ) ) ).xyz;\n\t#ifdef USE_TANGENT\n\t\tobjectTangent = ( bindMatrixInverse * ( boneMatX * ( bindMatrix * vec4( objectTangent, 0.0 ) ) ) ).xyz;\n\t#endif\n#endif';

function merged(parts) {
  const key = parts.map((p) => p.geo.uuid + ':' + p.bone).join('|');
  let g = cache.get(key); if (g) return g;
  const names = Object.keys(parts[0].geo.attributes).filter((n) => parts.every((p) => p.geo.attributes[n] && p.geo.attributes[n].itemSize === parts[0].geo.attributes[n].itemSize));
  const mixed = parts.some((p) => p.geo.index) && parts.some((p) => !p.geo.index);
  const list = parts.map(({ geo, bone }) => {
    let c = new THREE.BufferGeometry(); for (const n of names) c.setAttribute(n, geo.attributes[n]); if (geo.index) c.setIndex(geo.index);
    if (mixed && c.index) c = c.toNonIndexed();
    const n = c.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = bone; sw[i * 4] = 1; }
    c.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); c.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    return c;
  });
  g = mergeGeometries(list, false);
  if (!g) return null;
  g = weld(g);
  g.boundingSphere = SPHERE.clone(); g.boundingBox = new THREE.Box3().setFromCenterAndSize(SPHERE.center, new THREE.Vector3(4.2, 4.2, 4.2));
  cache.set(key, g); return g;
}

export class BodyBatch {
  /** s: Figur mit root und lodM (Meshes mit userData.lod = [nah, fern]) */
  constructor(s) { this.s = s; this.meshes = []; this.blocks = new Set(); this.lod = 0; this.build(); }

  /** (neu) zusammenfassen – nach Austausch von Teilen (z. B. Stumpf beim Kriecher) erneut aufrufen */
  build() {
    this.dispose();
    const s = this.s, bones = [], idx = new Map(), byMat = new Map();
    for (const m of s.lodM) {
      const g = m.parent; if (!g) continue;
      if (!idx.has(g)) { idx.set(g, bones.length); bones.push(g); }
      const L = m.userData.lod || [m.geometry, m.geometry], mat = m.userData.base || m.material;
      let e = byMat.get(mat); if (!e) byMat.set(mat, (e = { hi: [], lo: [] }));
      e.hi.push({ geo: L[0], bone: idx.get(g) }); e.lo.push({ geo: L[1], bone: idx.get(g) });
    }
    this.bones = bones; this.vis = bones.map(() => true);
    this.skel = new THREE.Skeleton(bones, bones.map(() => ID));
    for (const [mat, e] of byMat) {
      const hi = merged(e.hi), lo = merged(e.lo); if (!hi || !lo) { this.dispose(); this.failed = true; return; }
      const sm = new THREE.SkinnedMesh(hi, mat); sm.bind(this.skel, ID);
      sm.boundingSphere = SPHERE.clone(); sm.userData.geo = [hi, lo]; sm.userData.batch = true; sm.castShadow = true;
      s.root.add(sm); this.meshes.push(sm);
    }
    this.failed = false; this.setLod(this.lod); this.apply();
  }
  get on() { return !this.failed && this.blocks.size === 0 && this.meshes.length > 0; }
  /** Grund zum Abschalten setzen/aufheben (z. B. 'wound') */
  block(why) { if (this.blocks.has(why)) return; this.blocks.add(why); this.apply(); }
  unblock(why) { if (!this.blocks.delete(why)) return; this.apply(); }
  apply() {
    const on = this.on;
    for (const m of this.s.lodM) m.visible = !on;
    for (const m of this.meshes) m.visible = on;
  }
  setLod(l) {
    this.lod = l;
    for (const m of this.meshes) { m.geometry = m.userData.geo[l ? 1 : 0]; m.castShadow = l < 2; m.userData.noAO = l > 0; }
  }
  /** pro Bild: ausgeblendete Gruppen (z. B. fehlende Unterschenkel) auch im zusammengefassten Mesh ausblenden */
  update() {
    if (!this.on) return;
    const B = this.bones, root = this.s.root;
    for (let i = 0; i < B.length; i++) {
      let o = B[i], v = true; while (o && o !== root) { if (!o.visible) { v = false; break; } o = o.parent; }
      if (v !== this.vis[i]) { this.vis[i] = v; this.skel.boneInverses[i] = v ? ID : NONE; }
    }
  }
  dispose() {
    for (const m of this.meshes) m.removeFromParent();
    this.meshes.length = 0; if (this.skel) { this.skel.dispose(); this.skel = null; }
    if (this.s.lodM) for (const m of this.s.lodM) m.visible = true;
  }
}
