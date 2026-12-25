// Entwickler-Werkzeug: Bildkosten vor und nach der Zerstörung eines Hauses (gleiche Kamera).  const R = await import('/tools/ruinentest.js'); await R.lauf()
// ms = Zeit je Bild (Zeichnen + Grafikkarte, tools/gpuprofil.js), rufe/dreiecke = alle Durchgänge eines Bildes, js = Prozessorzeit nur fürs Zeichnen, sim = Prozessorzeit der Simulation
import { tp } from './gpuprofil.js';
const G = window.G;
/** Häuser der Karte: Wandpaneele nach Nähe gruppiert, größtes zuerst */
export function haeuser() {
  const W = G.destruct.objs.filter((o) => o.kind === 'wall' && o.alive), L = [];
  for (const o of W) { let g = L.find((q) => q.o.some((p) => Math.hypot(p.x - o.x, p.z - o.z) < 3.2)); if (!g) L.push((g = { o: [] })); g.o.push(o); }
  for (const g of L) { g.x = g.o.reduce((a, o) => a + o.x, 0) / g.o.length; g.z = g.o.reduce((a, o) => a + o.z, 0) / g.o.length; }
  return L.sort((a, b) => b.o.length - a.o.length);
}
export function info() { const r = G.renderer.info; r.autoReset = false; G.frame += G.frame % 2; r.reset(); G.debugStep(0, 1 / 60); const o = { rufe: r.render.calls, dreiecke: Math.round(r.render.triangles / 1000) + 'k' }; r.autoReset = true; return o; }
export function js(n = 30) { const t = []; for (let i = 0; i < n; i++) { G.frame++; const a = performance.now(); G.debugStep(0, 1 / 60); t.push(performance.now() - a); } t.sort((a, b) => a - b); return +t[n >> 1].toFixed(2); }
export function sim(n = 60) { const r = G.post.render; G.post.render = () => {}; const a = performance.now(); G.paused = false; G.debugStep(n, 1 / 60); G.paused = true; const d = (performance.now() - a) / n; G.post.render = r; return +d.toFixed(2); }
export const mess = (n = 24, pr = 1.25) => ({ ms: tp(n, pr), js: js(), ...info() });
export function kamera(h, d = 13, w = 0.8) { const x = h.x + Math.sin(w) * d, z = h.z + Math.cos(w) * d, y = G.terrain.heightAt(x, z) + 1.7, c = G.camera; c.position.set(x, y, z); c.lookAt(h.x, y - 0.1, h.z); c.updateMatrixWorld(); G.player.vmRoot.visible = false; return [x, z]; }
export function sprengen(h, k = 0.8) { for (const o of h.o) if (o.alive && Math.random() < k) G.destruct.destroy(o, 0.3, 0.2, o.x, o.y + 0.5, o.z, 0, 9000, true); }
/** Einzelkosten: Gruppen abschalten und den Unterschied messen */
export function teile(n = 20) {
  const E = G.effects, S = G.scene, sm = G.renderer.shadowMap, hide = (f) => { const h = []; return [() => { S.traverse((o) => { if (o.visible && f(o)) { o.visible = false; h.push(o); } }); }, () => { for (const o of h) o.visible = true; h.length = 0; }]; };
  const sets = { rauch: hide((o) => o === E.smoke.mesh), brocken: hide((o) => o === E.chMesh), loecher: hide((o) => o.userData.loch), waende: hide((o) => o === G.destruct.kinds.wall), requisiten: hide((o) => o === G.req.netz), flora: hide((o) => o.isBatchedMesh && o !== G.req.netz), gras: hide((o) => o.userData.isGrass), gebaeude: hide((o) => o.userData.chunk), gtao: [() => { G.post.gtao.enabled = false; }, () => { G.post.gtao.enabled = true; }] };
  const out = { base: tp(n, 1.25) }; for (const [k, [off, on]] of Object.entries(sets)) { off(); out[k] = +(out.base - tp(n, 1.25)).toFixed(2); on(); } return out;
}
export function lauf(i = 0) {
  G.paused = true; const H = haeuser(), h = H[i], out = { teile: h.o.length, ort: [Math.round(h.x), Math.round(h.z)] }; kamera(h); out.heil = mess(); out.simHeil = sim(30); kamera(h);
  sprengen(h); out.simFrisch = sim(20); kamera(h); out.frisch = mess(); return { out, h };
}
/** wie tp, aber verschachtelt und mit dem kleinsten Wert (unempfindlich gegen andere Programme auf der Grafikkarte): sets = { Name: [aus, an] } -> ms je Bild und Ersparnis */
export function verschachtelt(sets, { n = 8, runden = 5, pr = 1.25 } = {}) {
  const r = G.renderer, gl = r.getContext(), px = new Uint8Array(4), pr0 = G.post.ipr; G.post.ipr = Math.min(pr, r.getPixelRatio()); G.post.setSize(innerWidth, innerHeight);
  const sync = () => { r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, lauf = () => { for (let i = 0; i < 2; i++) { G.frame++; G.debugStep(0, 1 / 60); } sync(); const a = performance.now(); for (let i = 0; i < n; i++) { G.frame++; G.debugStep(0, 1 / 60); } sync(); return (performance.now() - a) / n; };
  const best = { base: 1e9 }; for (const k in sets) best[k] = 1e9;
  for (let q = 0; q < runden; q++) { best.base = Math.min(best.base, lauf()); for (const [k, [off, on]] of Object.entries(sets)) { off(); try { best[k] = Math.min(best[k], lauf()); } finally { on(); } } }
  G.post.ipr = pr0; G.post.setSize(innerWidth, innerHeight); const out = { base: +best.base.toFixed(2) }; for (const k in sets) out[k] = +(best.base - best[k]).toFixed(2); return out;
}
export const versteckt = (f) => { const h = []; return [() => { G.scene.traverse((o) => { if (o.visible && f(o)) { o.visible = false; h.push(o); } }); }, () => { for (const o of h) o.visible = true; h.length = 0; }]; };
