// Entwickler-Werkzeug: Griff, Abzug und Handschutz aller Waffen am fertigen Modell abtasten (Maße in mm, Ergebnis für die Tabelle in src/actors/griffe.js).
//   const M = await import('/tools/griffmass.js'); M.alle()
import * as THREE from 'three';
import { buildGunModel } from '../src/combat/guns/index.js';
import { WEAPONS } from '../src/combat/weapons.js';
const rc = new THREE.Raycaster(), mm = (v) => (v == null ? null : Math.round(v * 1000 * 10) / 10);
export function messe(d) {
  const g = buildGunModel(d.mesh || d.model, true, true, {}); g.updateMatrixWorld(true); const u = g.userData, P = u.parts, L = [];
  const ohne = new Set(); for (const n of ['mag', 'trigger', 'shell', 'rocket', 'bipodL', 'bipodR']) if (P[n]) P[n].traverse((o) => ohne.add(o));
  g.traverse((o) => { if (o.isMesh && o.geometry && !ohne.has(o) && !o.userData.retDot && !(o.material && o.material.transparent)) { o.material = o.material.clone(); o.material.side = THREE.DoubleSide; L.push(o); } });
  const hit = (O, D, list = L, far = 0.4) => { rc.set(new THREE.Vector3(...O), new THREE.Vector3(...D)); rc.far = far; const h = rc.intersectObjects(list, false); return h.length ? h[0].point : null; };
  const out = { griff: [] };
  if (u.grip) for (let y = u.grip.y + 0.02; y > u.grip.y - 0.085; y -= 0.015) {   // Seitenansicht: vorderer und hinterer Rand des Griffs in dieser Höhe
    const voll = (z) => { const h = hit([0.2, y, z], [-1, 0, 0]); return h ? h.x : null; }; let zm = null;
    for (const dz of [0, 0.01, -0.01, 0.02, 0.03, 0.04]) if (voll(u.grip.z + dz) != null) { zm = u.grip.z + dz; break; } if (zm == null) { out.griff.push([mm(y)]); continue; }
    let a = zm, b = zm; while (b < zm + 0.09 && voll(b + 0.002) != null) b += 0.002; while (a > zm - 0.09 && voll(a - 0.002) != null) a -= 0.002; out.griff.push([mm(y), mm(a), mm(b), mm(voll((a + b) / 2)), mm(voll(a + (b - a) * 0.2)), mm(voll(a + (b - a) * 0.8))]);
  }
  const T = []; if (P.trigger) P.trigger.traverse((o) => o.isMesh && T.push(o)); if (T.length) { const b = new THREE.Box3(); T.forEach((o) => b.expandByObject(o)); out.abzug = [b.min, b.max].map((v) => v.toArray().map(mm)); T.forEach((o) => { o.material = o.material.clone(); o.material.side = 2; }); out.vorn = [0.35, 0.5, 0.65].map((t) => { const y = b.min.y + (b.max.y - b.min.y) * t, h = hit([0.001, y, b.min.z - 0.004], [0, 0, 1], T); return [mm(y), h && mm(h.z)]; }); }
  if (u.fore) out.hand = [-0.045, 0, 0.045].map((dz) => { const z = u.fore.z + dz, cy = u.fore.y, r = [];
    const un = hit([0.0, cy - 0.2, z], [0, 1, 0]), ob = hit([0.0, cy + 0.25, z], [0, -1, 0]); let bx = 0, by = 0; if (un && ob) for (let y = un.y; y < ob.y; y += 0.004) { const h = hit([0.2, y, z], [-1, 0, 0]); if (h && h.x > bx) { bx = h.x; by = y; } } return [mm(z), un && mm(un.y), ob && mm(ob.y), mm(bx), mm(by)]; });
  return out;
}
export const alle = (ids = Object.keys(WEAPONS)) => ids.map((id) => { const m = messe(WEAPONS[id]); return id + ' G ' + m.griff.map((z) => z.join('/')).join('  ') + ' | A ' + JSON.stringify(m.abzug) + ' ' + JSON.stringify(m.vorn) + ' | H ' + JSON.stringify(m.hand); }).join('\n');
