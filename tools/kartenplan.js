// Entwickler-Werkzeug: Plan einer Karte von oben (Farbe, Schummerung, Höhenlinien, Wasser, Straßen, Bauten, Orte, begehbare Flächen) und Kennzahlen.
//   const P = await import('/tools/kartenplan.js'); await P.plan('plan.jpg', 1600); JSON.stringify(P.zahlen())
import * as THREE from 'three';
import { to } from './waffenstudio.js';
import { wasserHoehe } from '/src/world/wasser.js';
const G = window.G, PFLANZEN = () => (G.flora.batches || []).flatMap((b) => b.list.map((t) => ({ ...t, kind: b.kind })));
export async function plan(name, N = 1600, { nav = false, x0 = null, z0 = null, m = null, gitter = 0 } = {}) {
  const T = G.terrain, M = G.map, S = m ?? T.size, X0 = x0 ?? -T.half, Z0 = z0 ?? -T.half, k = N / S, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), d = x.createImageData(N, N), col = new THREE.Color();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const wx = X0 + (i + 0.5) / k, wz = Z0 + (j + 0.5) / k, h = T.heightAt(wx, wz), n = T.normalAt(wx, wz), o = (j * N + i) * 4; col.set(T.colorFn(wx, wz, h, 1 - n.y)); let s = 0.35 + 1.0 * Math.max(0, n.x * -0.55 + n.z * -0.55 + n.y * 0.63); if (Math.floor(h / 5) !== Math.floor(T.heightAt(wx + 1 / k, wz) / 5) || Math.floor(h / 5) !== Math.floor(T.heightAt(wx, wz + 1 / k) / 5)) s *= 0.8;
    let r = Math.sqrt(col.r) * s, g = Math.sqrt(col.g) * s, b = Math.sqrt(col.b) * s; const w = wasserHoehe(wx, wz); if (h < w) { const q = Math.min(1, (w - h) / 5); r = 0.35 - 0.25 * q; g = 0.55 - 0.25 * q; b = 0.7 - 0.2 * q; } if (nav && !G.nav.walkableAt(wx, wz)) { r = r * 0.5 + 0.45; g *= 0.5; b *= 0.5; } d.data[o] = r * 255; d.data[o + 1] = g * 255; d.data[o + 2] = b * 255; d.data[o + 3] = 255;
  }
  x.putImageData(d, 0, 0); const P = (a, b) => [(a - X0) * k, (b - Z0) * k]; x.lineCap = 'round';
  for (const w of M.wege || []) { x.strokeStyle = w.art === 'asphalt' ? '#333' : '#7a5a34'; x.lineWidth = (w.breite ?? w.w ?? 3) * k; x.beginPath(); w.p.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](...P(...p))); x.stroke(); }
  for (const t of PFLANZEN()) { x.fillStyle = { pine: '#1c4020', oak: t.tint ? '#' + t.tint.clone().multiply(new THREE.Color(0x4a6a2a)).getHexString() : '#2f5a22', palm: '#3c7a30', dead: '#5a4632', bush: '#5a7a34' }[t.kind]; x.beginPath(); x.arc(...P(t.x, t.z), Math.max(1, (t.kind === 'bush' ? 0.9 : 2) * k), 0, 7); x.fill(); }
  for (const h of G.map.builder.houseRects) { x.save(); x.translate(...P(h.cx, h.cz)); x.rotate(-h.yaw); x.fillStyle = '#c8553a'; x.fillRect(-h.w / 2 * k, -h.d / 2 * k, h.w * k, h.d * k); x.restore(); }
  x.fillStyle = 'rgba(255,255,255,0.75)'; for (const q of M.cover) if (!q.building) { const p = P(q.x, q.z); x.fillRect(p[0] - 1, p[1] - 1, 2.5, 2.5); }
  x.font = '600 18px sans-serif'; x.textAlign = 'center'; for (const p of M.points || []) { x.strokeStyle = '#ffd34a'; x.lineWidth = 1.5; x.beginPath(); x.arc(...P(p.x, p.z), p.r * k, 0, 7); x.stroke(); const [u, v] = P(p.x, p.z); x.strokeStyle = '#000'; x.lineWidth = 4; const t = p.name + (p.loot ? ' ' + p.loot : ''); x.strokeText(t, u, v); x.fillStyle = '#fff'; x.fillText(t, u, v); }
  if (gitter) { x.font = '600 13px sans-serif'; x.lineWidth = 0.6; for (let g = Math.ceil(X0 / gitter) * gitter; g < X0 + S; g += gitter) { const q = (g - X0) * k; x.strokeStyle = g ? 'rgba(255,255,255,.35)' : 'rgba(255,220,80,.9)'; x.beginPath(); x.moveTo(q, 0); x.lineTo(q, N); x.stroke(); x.fillStyle = '#fff'; x.fillText(g, q, 12); }
    for (let g = Math.ceil(Z0 / gitter) * gitter; g < Z0 + S; g += gitter) { const q = (g - Z0) * k; x.strokeStyle = g ? 'rgba(255,255,255,.35)' : 'rgba(255,220,80,.9)'; x.beginPath(); x.moveTo(0, q); x.lineTo(N, q); x.stroke(); x.fillText(g, 16, q + 4); } }
  return to(name, c);
}
/** Kennzahlen: Bauteile, Bewuchs, begehbarer Anteil und ob alle Orte untereinander erreichbar sind */
export function zahlen() {
  const N = G.nav, M = G.map; let w = 0; for (const v of N.walk) w += v; const reg = new Int32Array(N.nx * N.nz), gr = [0]; let r = 0; const st = [];
  for (let s = 0; s < reg.length; s++) { if (!N.walk[s] || reg[s]) continue; r++; let n = 0; st.push(s); reg[s] = r; while (st.length) { const k = st.pop(); n++; const i = k % N.nx, j = (k / N.nx) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= N.nx || q >= N.nz) continue; const o = q * N.nx + p; if (N.walk[o] && !reg[o] && Math.abs(N.h[o] - N.h[k]) <= 0.5) { reg[o] = r; st.push(o); } } } gr.push(n); }
  const orte = {}; for (const p of M.points || []) { const c = N.nearest(p.x, p.z, 14); orte[p.name] = c ? reg[c[1] * N.nx + c[0]] : 0; } const top = gr.map((n, i) => [i, n]).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const F = {}; for (const t of PFLANZEN()) F[t.kind] = (F[t.kind] || 0) + 1; return { begehbar: +(w / N.walk.length).toFixed(3), gebiete: top, orte, haeuser: M.builder.haeuser.length, deckung: M.cover.length, kollider: G.world.colliders.length, flora: F, requisiten: G.req.liste.length, hoehe: [+G.terrain.minH.toFixed(1), +G.terrain.maxH.toFixed(1)], beute: G.beute?.items?.length ?? null, orteOk: (M.points || []).filter((p) => !N.erreichbar(...((c) => [N.center(...c).x, N.center(...c).z])(N.nearest(p.x, p.z, 14)))).map((p) => p.name) };
}
