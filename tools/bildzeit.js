// Entwickler-Werkzeug: Bildzeit in festen Blickrichtungen, heil und nach der Zerstörung eines Hauses, immer mit denselben Zufallszahlen (Vergleich alt gegen neu).
// const Z = await import('/tools/bildzeit.js'); await Z.karte()   -> je Blick: ms (Zeichnen + Grafikkarte, kleinster von mehreren Läufen), js (Prozessor), rufe, dreiecke
import { haeuser, kamera } from './ruinentest.js';
const G = window.G;
const zufall = (f) => { const alt = Math.random; let a = 12345; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; try { return f(); } finally { Math.random = alt; } };
const bild = () => { G.frame++; G.debugStep(0, 1 / 60); };
/** G.paused würde die Schattenkarte jedes Bild erneuern: beim Zeichnen daher wie im echten Spiel laufen lassen */
const echt = (f) => { const p = G.paused; G.paused = false; try { return f(); } finally { G.paused = p; } };
export function ms(n = 10, runden = 4, pr = 1.25) {
  const r = G.renderer, gl = r.getContext(), px = new Uint8Array(4), alt = G.post.ipr; if (pr) { G.post.ipr = Math.min(pr, r.getPixelRatio()); G.post.setSize(innerWidth, innerHeight); }
  const sync = () => { r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; let best = 1e9, js = 1e9;
  echt(() => { for (let i = 0; i < 6; i++) bild(); sync(); for (let q = 0; q < runden; q++) { const a = performance.now(); for (let i = 0; i < n; i++) bild(); const b = performance.now(); sync(); best = Math.min(best, (performance.now() - a) / n); js = Math.min(js, (b - a) / n); } });
  if (pr) { G.post.ipr = alt; G.post.setSize(innerWidth, innerHeight); } return { ms: +best.toFixed(2), js: +js.toFixed(2) };
}
export function zahl() { const r = G.renderer.info; r.autoReset = false; echt(() => { G.frame += G.frame % 2 ? 0 : 1; r.reset(); bild(); bild(); }); const o = { rufe: Math.round(r.render.calls / 2), dreiecke: Math.round(r.render.triangles / 2000) + 'k' }; r.autoReset = true; return o; }
export const blick = (x, z, lx, lz, h = 1.7) => { const y = G.terrain.heightAt(x, z) + h, c = G.camera; c.position.set(x, y, z); c.lookAt(lx, y - 0.15, lz); c.updateMatrixWorld(); G.player.vmRoot.visible = false; };
/** Haus mit fester Zufallsfolge zerschießen und die Trümmer zur Ruhe kommen lassen */
export function zerstoeren(h, secs = 8) { zufall(() => { const p = G.post.render; G.post.render = () => {}; G.paused = false; G.player.s.damage = () => {}; for (let i = 0; i < 4; i++) { const o = h.o[(i * 7) % h.o.length]; G.destruct.blast(o.x + 0.6, o.y + 1, o.z + 0.6, 6, 30000); G.debugStep(12); } G.debugStep(Math.round(secs * 60)); G.paused = true; G.post.render = p; }); }
export function sim(n = 60) { const p = G.post.render; G.post.render = () => {}; G.paused = false; const a = performance.now(); G.debugStep(n, 1 / 60); const d = (performance.now() - a) / n; G.paused = true; G.post.render = p; return +d.toFixed(2); }
export function karte({ i = 1, n = 10, runden = 4 } = {}) {
  G.paused = true; const h = haeuser()[i], out = {}, mess = (t) => { out[t] = { ...ms(n, runden), ...zahl() }; };
  for (const w of [0.8, 2.4, 4, 5.5]) { kamera(h, 13, w); mess('heil ' + w); } zerstoeren(h); for (const w of [0.8, 2.4, 4, 5.5]) { kamera(h, 13, w); mess('kaputt ' + w); }
  out.sim = sim(); return out;
}
/** Zwei Zustände abwechselnd messen (die Grafikkarte wird unter Dauerlast langsamer, einzelne Messungen nacheinander täuschen): liefert Median von A, B und B − A in ms */
export function ab(an, aus, { n = 5, paare = 9, pr = 1.25 } = {}) {
  const A = [], B = [], D = []; for (let i = 0; i < paare; i++) { if (i % 2) { aus(); B.push(ms(n, 1, pr).ms); an(); A.push(ms(n, 1, pr).ms); } else { an(); A.push(ms(n, 1, pr).ms); aus(); B.push(ms(n, 1, pr).ms); } D.push(B[i] - A[i]); }
  an(); const med = (L) => +L.sort((a, b) => a - b)[L.length >> 1].toFixed(2); return { an: med(A), aus: med(B), diff: med(D) };
}
/** Kurzmessung der Karte: Blick von höchstens k Punkten zum nächsten Punkt und zurück; ms je Blick, Mittel, Zeichenaufrufe und Dreiecke */
export function rund(k = 5, n = 6, runden = 3, pr = 1.25) {
  G.paused = true; const P = (G.map.points || [{ x: 0, z: 0 }]).slice(0, k), L = [];
  P.forEach((p, i) => { const q = P[(i + 1) % P.length], d = Math.hypot(q.x - p.x, q.z - p.z) || 1; blick(p.x - (q.x - p.x) / d * 6, p.z - (q.z - p.z) / d * 6, P.length > 1 ? q.x : p.x, P.length > 1 ? q.z : p.z - 9); L.push({ ...ms(n, runden, pr), ...zahl() }); });
  const m = (f) => +(L.reduce((a, o) => a + f(o), 0) / L.length).toFixed(2);
  return { mittel: m((o) => o.ms), js: m((o) => o.js), je: L.map((o) => o.ms).join(' '), rufe: L.map((o) => o.rufe).join(' '), dreiecke: L.map((o) => o.dreiecke).join(' '), groesse: [G.renderer.domElement.width, G.renderer.domElement.height].join('x'), sim: sim(60) };
}
/** Ganze Spielbilder (Simulation + Zeichnen + Grafikkarte) nacheinander, wie im laufenden Gefecht; n Bilder. Ohne Monitor-Takt, daher auch im Hintergrund-Tab brauchbar. sim/bild: Anteil je Bild in ms */
export function voll(n = 180, pr = 1.25) {
  const r = G.renderer, gl = r.getContext(), px = new Uint8Array(4), alt = G.post.ipr; G.post.ipr = Math.min(pr, r.getPixelRatio()); G.post.setSize(innerWidth, innerHeight); G.paused = false;
  const t = []; let S = 0; const rend = G.post.render;
  for (let i = 0; i < n; i++) { const a = performance.now(); let b = a; G.post.render = function (...q) { b = performance.now(); return rend.apply(G.post, q); }; G.player.s.health = 100; G.debugStep(1, 1 / 60); r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); S += b - a; }
  G.post.render = rend; G.post.ipr = alt; G.post.setSize(innerWidth, innerHeight); G.paused = true; const m = t.reduce((a, b) => a + b, 0) / n, L = [...t].sort((a, b) => a - b);
  return { mittel: +m.toFixed(2), sim: +(S / n).toFixed(2), median: +L[n >> 1].toFixed(1), p95: +L[Math.floor(n * 0.95)].toFixed(1), max: +L[n - 1].toFixed(1), ueber16: t.filter((q) => q > 16.7).length + '/' + n };
}
/** Prozessorzeit je Teil der Simulation: Methoden der angegebenen Objekte zeitweise umhüllen; ziele: { name: [objekt, 'methode'] } */
export function teile(ziele, n = 120) {
  const T = {}, alt = []; for (const k in ziele) { const [o, m] = ziele[k]; if (!o || !o[m]) { T[k] = 'fehlt'; continue; } const f = o[m], eigen = Object.prototype.hasOwnProperty.call(o, m); T[k] = 0; o[m] = function (...a) { const s = performance.now(); try { return f.apply(this, a); } finally { T[k] += performance.now() - s; } }; alt.push([o, m, f, eigen]); }
  const g = sim(n); for (const [o, m, f, eigen] of alt) { if (eigen) o[m] = f; else delete o[m]; } for (const k in T) if (typeof T[k] === 'number') T[k] = +(T[k] / n).toFixed(2); return { gesamt: g, ...T };
}
