// Prüft das indirekte Licht (src/core/indirekt.js): liest Messpunkte aus und vergleicht sie mit einer unabhängigen, langsamen Kontrollrechnung,
// die Lichtstrahlen durch die echten Kollisionskörper verfolgt (nicht durch die Würfel). Im Browser: const L = await import('/tools/lichtprobe.js'); L.vergleich([[x, y, z], …])
import * as THREE from 'three';
import { MAT } from '../src/world/physics.js';
const half = THREE.DataUtils.fromHalfFloat, STUFE = [{ ps: 0.5, s: 0.25, py: 64 }, { ps: 2, s: 1, py: 32 }];
const I = () => window.G.indirekt;
/** Speicherplatz des Messpunkts, der einem Ort am nächsten liegt */
export function platz(x, y, z, st = 0) {
  const { ps, py } = STUFE[st], i = [x, y, z].map((v) => Math.floor(v / ps + 0.25)), L = I().stufen[st]; const p = L.idx[((i[2] & 127) * py + (i[1] & (py - 1))) * 128 + (i[0] & 127)]; return p && I().px[p] === i[0] && I().py[p] === i[1] && I().pz[p] === i[2] ? p : 0;
}
/** Werte eines Messpunkts: mittleres Licht je Farbe (R0) und Richtung (R1), Zahl der Durchgänge */
export function lies(p) { if (!p) return null; const b = new Uint16Array(16); G.renderer.readRenderTargetPixels(I().pool, (p & 511) * 2, (p >> 9) * 2, 2, 2, b); const v = Array.from(b, half); return { R0: v.slice(0, 3), R1: [[v[4], v[5], v[6]], [v[8], v[9], v[10]], [v[3], v[7], v[11]]], n: I().nr[p] }; }
export const hell = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
/** Kontrollrechnung: mittleres Licht an einem Ort aus n Strahlen mit bis zu k Rückwürfen */
export function kontrolle(x, y, z, n = 400, k = 5) {
  const W = G.world, A = G.atmo, s = A.sunDir, T = G.terrain, sonne = I().sSpur.u.uSonnenlicht.value, pal = I().pal, him = himmel(); let S = [0, 0, 0];
  const albedo = (h) => { if (!h.col) { const c = new THREE.Color().set(T.colorFn(h.x, h.z, h.y, T.slopeAt(h.x, h.z))); return [c.r, c.g, c.b]; } const f = I()._farbe(h.col); return [pal[f * 4] / 255, pal[f * 4 + 1] / 255, pal[f * 4 + 2] / 255]; };
  const strahl = (ox, oy, oz, dx, dy, dz, tiefe) => {
    let h = W.raycast(ox, oy, oz, dx, dy, dz, 160, 'bullet'); let m = 0; while (h && h.col && h.mat === MAT.glass && m++ < 6) { const t = h.t + 0.02 + (h.tExit > h.t ? h.tExit - h.t : 0); ox += dx * t; oy += dy * t; oz += dz * t; h = W.raycast(ox, oy, oz, dx, dy, dz, 160, 'bullet'); }
    if (!h || h.t === undefined) return him(dx, dy, dz); const q = { x: ox + dx * h.t, y: oy + dy * h.t, z: oz + dz * h.t, nx: h.nx, ny: h.ny, nz: h.nz, col: h.col }, a = albedo(q); if (!h.col) { q.nx = 0; q.ny = 1; q.nz = 0; } const px = q.x + q.nx * 0.02, py = q.y + q.ny * 0.02, pz = q.z + q.nz * 0.02, L = [0, 0, 0];
    const nl = q.nx * s.x + q.ny * s.y + q.nz * s.z; if (nl > 0 && !W.raycast(px, py, pz, s.x, s.y, s.z, 200, 'bullet')) { L[0] += a[0] / Math.PI * nl * sonne.x; L[1] += a[1] / Math.PI * nl * sonne.y; L[2] += a[2] / Math.PI * nl * sonne.z; }
    if (tiefe > 1) { let u = Math.random() * 2 - 1, p = Math.random() * 6.2831853, r = Math.sqrt(1 - u * u), ex = q.nx + r * Math.cos(p), ey = q.ny + u, ez = q.nz + r * Math.sin(p); const l = Math.hypot(ex, ey, ez) || 1, R = strahl(px, py, pz, ex / l, ey / l, ez / l, tiefe - 1); for (let i = 0; i < 3; i++) L[i] += a[i] * R[i]; }
    return L;
  };
  for (let i = 0; i < n; i++) { const u = 1 - 2 * ((i + Math.random()) / n), p = i * 2.399963 + Math.random() * 0.3, r = Math.sqrt(1 - u * u), L = strahl(x, y, z, r * Math.cos(p), u, r * Math.sin(p), k); for (let j = 0; j < 3; j++) S[j] += L[j] / n; }
  return S;
}
let him = null;
function himmel() {
  if (him && him.t === I().himmel) return him.f; const b = new Uint16Array(64 * 64 * 4); G.renderer.readRenderTargetPixels(I().himmel, 0, 0, 64, 64, b); const v = Float32Array.from(b, half);
  const f = (x, y, z) => { const l = Math.abs(x) + Math.abs(y) + Math.abs(z); let a = x / l, c = z / l; if (y < 0) { const q = a; a = (1 - Math.abs(c)) * (q >= 0 ? 1 : -1); c = (1 - Math.abs(q)) * (c >= 0 ? 1 : -1); } const i = Math.min(63, Math.floor((a * 0.5 + 0.5) * 64)), j = Math.min(63, Math.floor((c * 0.5 + 0.5) * 64)), o = (j * 64 + i) * 4; return [v[o], v[o + 1], v[o + 2]]; };
  him = { t: I().himmel, f }; return f;
}
/** Messpunkte gegen Kontrolle: Helligkeit beider und Verhältnis */
export function vergleich(orte, n = 400) {
  return orte.map(([x, y, z]) => { const p = platz(x, y, z), w = lies(p), i = [x, y, z].map((v) => Math.floor(v * 2 + 0.25) * 0.5 + 0.125), k = kontrolle(...i, n); return { ort: i.map((v) => +v.toFixed(2)).join(' '), p, n: w && w.n, mess: w && +hell(w.R0).toFixed(4), soll: +hell(k).toFixed(4), v: w && +(hell(w.R0) / hell(k)).toFixed(2) }; });
}
/** Kosten der Strahlen: ms je Bild für verschieden viele Aufträge (die Messpunkte ändern sich dabei nicht) */
export function kosten(mengen = [0, 256, 512, 1024, 2048, 4096], runden = 30) {
  const L = I(), post = G.post, r = G.renderer, px = new Uint16Array(4), warte = () => { for (const t of [L.pool, L.flaechen, L.ego]) r.readRenderTargetPixels(t, 0, 0, 1, 1, px); }, alt = L._auftraege, erg = [], p = G.camera.position, nah = [];
  for (let s = 1; s < L.hoechst; s++) if (L.belegt[s]) { const ps = STUFE[L.ps[s]].ps; nah.push([(L.px[s] * ps - p.x) ** 2 + (L.py[s] * ps - p.y) ** 2 + (L.pz[s] * ps - p.z) ** 2, s]); } nah.sort((a, b) => a[0] - b[0]);
  for (const m of mengen) {
    L._auftraege = function () { let n = 0; const A = this.auf; for (const [, s] of nah) { if (n >= m) break; const S = STUFE[this.ps[s]], x = n % 64, y = Math.floor(n / 64), o = (y * 128 + x) * 4, q = o + 256; A[o] = this.px[s] * S.ps + S.s / 2; A[o + 1] = this.py[s] * S.ps + S.s / 2; A[o + 2] = this.pz[s] * S.ps + S.s / 2; A[o + 3] = 0; A[q] = s; A[q + 1] = 130 + (this.dbg = (this.dbg || 0) + 1) % 50; A[q + 2] = 0.0001; n++; } return n; };
    for (let i = 0; i < 4; i++) L.rechne(post, G.camera, post.G); warte(); const t = performance.now(); for (let i = 0; i < runden; i++) L.rechne(post, G.camera, post.G); warte(); erg.push([m, +((performance.now() - t) / runden).toFixed(2)]);
  }
  L._auftraege = alt; return erg;
}
/** Messpunkte ohne Bild zu Ende sammeln lassen (für Vergleiche) */
export async function sammle(ms = 6000, menge = 4096) { const L = I(), post = G.post, t = performance.now(), m = L.menge; L.menge = menge; let k = 0; do { L.rechne(post, G.camera, post.G); if (++k % 8 === 0) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); } while (performance.now() - t < ms && L.probe.auf); L.menge = m; return { k, ms: Math.round(performance.now() - t), offen: L.probe.auf }; }
