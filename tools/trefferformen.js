// Entwickler-Werkzeug: vergleicht die Trefferformen der Welt mit dem, was man sieht.
// Testkarte öffnen:  const T = await import('/tools/trefferformen.js'); T.check(8)
//   geist = Schüsse, die eine Trefferform treffen, obwohl die Bahn dort nichts Sichtbares kreuzt; luft = Einschlag > 12 cm vor der sichtbaren Fläche
import * as THREE from 'three';
const G = window.G;
export function visuals() {
  const out = []; G.scene.updateMatrixWorld(true);
  G.scene.traverse((m) => { if (!m.isMesh || m.userData.noAO || !m.visible && !m.isInstancedMesh) return; const p = m.geometry.attributes.position; if (!p) return; for (let o = m; o; o = o.parent) if (o.userData.soldier || G.soldiers.some((s) => s.root === o)) return; if (m.material && m.material.transparent && m.material.opacity < 0.2) return; out.push(m); });
  return out;
}
const R = new THREE.Raycaster(); R.camera = G.camera;
export function check(per = 6, maxCols = 900, seed = 1) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), vis = visuals(), W = G.world, groups = new Map();
  let cols = W.colliders.filter((c) => c.bullet && !c.removed && c.mat.sound !== 'glass'); const step = Math.max(1, cols.length / maxCols), pick = []; for (let i = 0; i < cols.length; i += step) pick.push(cols[Math.floor(i)]);
  const ground = G.terrain.mesh || null;
  for (const c of pick) {
    const key = [c.tag || '-', c.type === 1 ? 'zyl' : c.type === 2 ? 'netz' : c.flat ? 'quader' : 'rampe', c.mat.sound + (c.mat.cost | 0), c.type === 1 ? 'r' + c.r.toFixed(1) : ''].join(' ');
    const g = groups.get(key) || { n: 0, geist: 0, luft: 0, ex: null }; groups.set(key, g);
    for (let i = 0; i < per; i++) {
      const tx = c.minX + (c.maxX - c.minX) * rnd(), tz = c.minZ + (c.maxZ - c.minZ) * rnd(), ty = c.minY + (c.maxY - c.minY) * (0.1 + 0.95 * rnd()), a = rnd() * 6.283, el = (rnd() - 0.35) * 0.5, D = 7;
      const d = new THREE.Vector3(Math.cos(a) * Math.cos(el), -Math.sin(el), Math.sin(a) * Math.cos(el)), o = new THREE.Vector3(tx, ty, tz).addScaledVector(d, -D);
      const h = W.raycast(o.x, o.y, o.z, d.x, d.y, d.z, 14, 'bullet'); if (!h || h.col !== c || h.t < 0.05) continue;
      const t = h.t, te = Math.min(h.tExit, t + 8); R.set(o, d); R.near = Math.max(0, t - 0.15); R.far = te + 0.1; const v = R.intersectObjects(vis, false).filter((q) => q.object !== ground && !(q.object.name || '').includes('terrain'));
      g.n++; if (!v.length) { g.geist++; g.ex = g.ex || [+(o.x + d.x * t).toFixed(1), +(o.y + d.y * t).toFixed(1), +(o.z + d.z * t).toFixed(1)]; } else if (v[0].distance - t > 0.12) g.luft++;
    }
  }
  return [...groups].filter(([, g]) => g.n).map(([k, g]) => ({ k, n: g.n, geist: Math.round(g.geist / g.n * 100), luft: Math.round(g.luft / g.n * 100), ex: g.ex })).sort((a, b) => (b.geist + b.luft) * Math.sqrt(b.n) - (a.geist + a.luft) * Math.sqrt(a.n));
}
