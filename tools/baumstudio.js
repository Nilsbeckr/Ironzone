// Baumstudio: Bäume und Büsche der laufenden Karte aus der Nähe und Ferne. const B = await import('/tools/baumstudio.js'); await B.baeume('b.jpg', [['oak', 11, 4], ['pine', 13, 5], …])
import { blick } from './kartenstudio.js';
import { to } from './waffenstudio.js';
const G = window.G;
/** möglichst frei stehende Pflanze einer Art */
export function frei(kind, n = 0, umkreis = 9) { const L = G.flora.batches.find((b) => b.kind === kind)?.list || []; return L.map((t) => [t, G.flora.batches.reduce((s, b) => s + b.list.filter((q) => Math.hypot(q.x - t.x, q.z - t.z) < umkreis).length, 0) + (Math.abs(t.x) + Math.abs(t.z)) * 0.01]).sort((a, b) => a[1] - b[1]).slice(n, n + 1).map((q) => q[0])[0]; }
/** liste = [[Art, Abstand, Blickhöhe, Bildwinkel?, Augenhöhe?, Richtung?], …] */
export async function baeume(datei, liste, W = 1200, H = 675, cols = 2) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), src = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0]; c.width = W * cols; c.height = H * Math.ceil(liste.length / cols); const p0 = G.paused; G.paused = true;
  liste.forEach(([k, r, h, f = 62, auge = 1.7, az = 0.785], i) => { const t = typeof k === 'string' ? frei(k) : k; if (!t) return; const p = [t.x + Math.cos(az) * r, t.z + Math.sin(az) * r]; G.flora.lodN = 0; G.flora.update({ x: p[0], z: p[1] }, G.time); blick([...p, auge], [t.x, t.z, h], f); const q = Math.max(W / src.width, H / src.height), w = W / q, hh = H / q; x.drawImage(src, (src.width - w) / 2, (src.height - hh) / 2, w, hh, (i % cols) * W, Math.floor(i / cols) * H, W, H); });
  G.paused = p0; await to(datei, c);
}
