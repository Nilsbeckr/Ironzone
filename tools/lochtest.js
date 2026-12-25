import * as THREE from 'three';
import { AMMO } from '../src/combat/ballistics.js';
// Lochtest: schießt auf alle Scheiben und Bleche eines Autos und prüft, ob jedes Einschussloch auf einer sichtbaren Fläche sitzt.
// const L = await import('/tools/lochtest.js?v=1'); await L.auto(0)
const G = (await import('../src/core/context.js')).G;
const aufWelt = (p, n) => { const h = G.world.raycast(p.x + n.x * 0.05, p.y + n.y * 0.05, p.z + n.z * 0.05, -n.x, -n.y, -n.z, 0.12); return !!h && !h.innen; };
export async function auto(n = 0, schuss = 60, cal = '556') {
  const r = G.req.liste.filter((q) => ['limousine', 'gelaende', 'transporter'].includes(q.art))[n], E = G.effects, d0 = E.dIdx, k0 = E.glass.crIdx, W = [];
  G.camera.position.set(r.x + 5, r.y + 1.6, r.z + 5); G.debugStep(1);
  for (let i = 0; i < schuss; i++) { const a = i / schuss * Math.PI * 2 + 0.05, R = 6, ox = r.x + Math.cos(a) * R, oz = r.z + Math.sin(a) * R, oy = r.y + 1.3 + (i % 3) * 0.15, t = new THREE.Vector3(r.x + Math.sin(i * 7.1) * 0.7, r.y + 0.75 + (i % 5) * 0.13, r.z + Math.cos(i * 5.3) * 0.9).sub(new THREE.Vector3(ox, oy, oz)).normalize();
    G.ballistics.spawn(null, ox, oy, oz, t.x, t.y, t.z, 850, AMMO[cal], { weapon: 'Test' }); if (i % 6 === 5) G.debugStep(3); }
  G.debugStep(20); G.camera.updateMatrixWorld();
  // Abstand jedes Lochs zur nächsten sichtbaren Fläche (Karosserie-Nahform, Gelände, Häuser)
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), nz = new THREE.Vector3(), rc = new THREE.Raycaster(), mesh = new THREE.Mesh(r.A.g[0], new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); mesh.matrixAutoUpdate = false; mesh.matrix.copy(r.m); mesh.matrixWorld.copy(r.m);
  const T = (await import('../src/world/modelle.js')).modell(r.art).meta.scheiben, out = { loecher: 0, schwebend: [], spruenge: 0, glas: 0 };
  for (let i = d0; i < E.dIdx; i++) { E.dMesh.getMatrixAt(i, m); p.setFromMatrixPosition(m); if (m.elements[0] === 0 && m.elements[1] === 0 && m.elements[5] === 0) continue; nz.set(m.elements[8], m.elements[9], m.elements[10]).normalize(); if (Math.hypot(p.x - r.x, p.z - r.z) > 3.4 || p.y < r.y + 0.12) continue; out.loecher++; rc.set(p.clone().addScaledVector(nz, 0.03), nz.clone().negate()); rc.far = 0.2; const h = rc.intersectObject(mesh); const q = h.length ? h[0].distance - 0.03 : 9; if (Math.abs(q) > 0.035 && !aufWelt(p, nz)) out.schwebend.push([+q.toFixed(3), ...p.toArray().map((v) => +v.toFixed(2)), i]); }
  // Sprungbilder: Abstand zur Ebene ihrer Scheibe und Scheibe noch heil?
  for (let i = k0; i !== E.glass.crIdx; i = (i + 1) % E.glass.crOwner.length) { const o = E.glass.crOwner[i]; if (!o) continue; out.spruenge++; if (!o.alive) out.glas++;
    if (o.normal) { E.glass.crMesh.getMatrixAt(i, m); p.setFromMatrixPosition(m); const q = p.sub(o.center).dot(o.normal); if (Math.abs(q) > 0.02) out.schwebend.push(['sprung', +q.toFixed(3)]); } }
  void T; void W; return out;
}
