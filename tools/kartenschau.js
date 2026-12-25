// Entwickler-Werkzeug: eine Karte aus Augenhöhe an ihren wichtigen Stellen. index.html?test&map=village&mode=tdm&bots=4
//   const KS = await import('/tools/kartenschau.js'); await KS.schau('village.jpg', { n: 9, cols: 3, W: 640, H: 360, von: 0 })
import { to } from './waffenstudio.js';
const G = window.G, canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
/** Blickpunkte: von jedem Einsatzziel zum nächsten, dazu Stellen dazwischen – begehbar und mit freier Sicht nach vorn */
export function stellen(n = 9, von = 0) {
  const m = G.map, L = [], Z = [...(m.points || []).map((p) => [p.x ?? p.pos?.x, p.z ?? p.pos?.z]), ...(m.bases || []).map((p) => [p.x, p.z])].filter((p) => Number.isFinite(p[0]));
  const frei = (x, z, a) => { const y = G.world.groundHeight(x, z, 200, 0) + 1.65; return G.world.raycast(x, y, z, Math.sin(a), 0, Math.cos(a), 60, 'solid') ? G.world.hit.t ?? G.world.hit.dist ?? 0 : 60; };
  for (let i = 0; i < Z.length; i++) for (const [t, s] of [[0.06, 5], [0.45, -4]]) {
    const A = Z[i], B = Z[(i + 1) % Z.length], x0 = A[0] + (B[0] - A[0]) * t + s, z0 = A[1] + (B[1] - A[1]) * t + s, q = G.nav?.randomNear?.(x0, z0, 6) || { x: x0, z: z0 }, x = q.x ?? q[0], z = q.z ?? q[1]; let ba = Math.atan2(B[0] - x, B[1] - z), bw = -1;
    const a0 = ba; for (let k = -4; k <= 4; k++) { const a = a0 + k * 0.28, w = Math.min(38, frei(x, z, a)) * (1 - Math.abs(k) * 0.07); if (w > bw) { bw = w; ba = a; } }
    L.push([x, z, ba]);
  }
  return L.slice(von, von + n);
}
export async function schau(name, { n = 9, cols = 3, W = 640, H = 360, von = 0, L = null, h = 1.68, fov = 62 } = {}) {
  L = L || stellen(n, von); const c = document.createElement('canvas'), x = c.getContext('2d'), K = G.camera, P = G.player, up = P.update; c.width = W * cols; c.height = H * Math.ceil(L.length / cols); x.imageSmoothingQuality = 'high'; const alt = G.paused; G.paused = false; P.s.damage = () => {};
  for (const [i, [px, pz, a, hh]] of L.entries()) {
    const y = Math.max(G.world.groundHeight(px, pz, hh === undefined ? 200 : 200, 0), G.map.waterLevel ?? -99) + (hh ?? h); P.s.pos.set(px, y - 1.6, pz);
    P.update = () => { K.position.set(px, y, pz); K.lookAt(px + Math.sin(a) * 10, y - (hh ? 0.35 * 10 * Math.min(1, hh / 20) : 0.35), pz + Math.cos(a) * 10); K.fov = fov; K.updateProjectionMatrix(); K.updateMatrixWorld(); P.vm.root.visible = false; };
    G.debugStep(8, 0.016); P.update(); G.debugStep(0);
    const s = canvas(), q = Math.max(W / s.width, H / s.height), w = W / q, hq = H / q; x.drawImage(s, (s.width - w) / 2, (s.height - hq) / 2, w, hq, (i % cols) * W, Math.floor(i / cols) * H, W, H);
  }
  P.update = up; P.vm.root.visible = true; G.paused = alt; return [await to(name, c), L.map((p) => p.map((v) => +v.toFixed(1)))];
}
