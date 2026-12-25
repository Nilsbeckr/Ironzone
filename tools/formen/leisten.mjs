// Schmale Bänder auf einer Fläche: Türfugen, Dichtungen, Zierleisten, Kanten. Zu fein für das Raster der Körper, deshalb direkt als Netz:
// jeder Punkt der Linie wird entlang einer Achse auf den Körper f gelegt, das Band folgt seiner Fläche (Normale aus f).
const { abs, sqrt, max } = Math;
const grad = (f, p, e = 0.15) => { const n = [0, 1, 2].map((i) => { const a = p.slice(), b = p.slice(); a[i] += e; b[i] -= e; return f(...a) - f(...b); }), l = sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) || 1; return n.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nor = (a) => { const l = sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2) || 1; return a.map((v) => v / l); };
/** Punkt auf der Fläche: von außen (from) entlang der Achse nach innen */
export function treffer(f, ax, a, b, from, to) {
  const P = (t) => { const p = [0, 0, 0]; p[ax] = t; const [u, v] = ax === 0 ? [2, 1] : ax === 2 ? [0, 1] : [0, 2]; p[u] = a; p[v] = b; return p; };
  let t0 = from, d0 = f(...P(from)); const s = Math.sign(to - from); for (let i = 0; i < 400; i++) { const t = t0 + s * max(0.05, abs(d0) * 0.6); if ((to - t) * s < 0) return null; const d = f(...P(t)); if (d <= 0) { let lo = t0, hi = t; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (f(...P(m)) > 0) lo = m; else hi = m; } return P((lo + hi) / 2); } t0 = t; d0 = d; }
  return null;
}
/** Linien [{p: [[u, v], …], w, zu?}] auf f; ax = Blickachse (0: u = z, v = y; 2: u = x, v = y; 1: u = x, v = z), from/to = Suchstrecke, lift = Höhe über der Fläche, spiegel = auch bei −x */
export function baender(f, L, o = {}) {
  const vp = [], vn = [], vw = [], idx = [], st = o.st ?? 6, lift = o.lift ?? 0.06;
  for (const l of L) {
    const ax = l.ax ?? o.ax ?? 0, from = l.from ?? o.from ?? 140, to = l.to ?? o.to ?? 0, Q = l.zu ? [...l.p, l.p[0]] : l.p, S = [], w = (l.w ?? o.w ?? 0.7) / 2;
    for (let i = 0; i < Q.length - 1; i++) { const n = max(1, Math.ceil(Math.hypot(Q[i + 1][0] - Q[i][0], Q[i + 1][1] - Q[i][1]) / st)); for (let k = 0; k < n; k++) S.push([Q[i][0] + (Q[i + 1][0] - Q[i][0]) * k / n, Q[i][1] + (Q[i + 1][1] - Q[i][1]) * k / n]); } S.push(Q[Q.length - 1]);
    for (const m of (l.einseitig ?? o.einseitig) || ax !== 0 ? [1] : [1, -1]) {
      const pts = S.map(([a, b]) => treffer(f, ax, a, b, from * m, to * m)); let prev = -1;
      for (let i = 0; i < pts.length; i++) {
        if (!pts[i]) { prev = -1; continue; } const p = pts[i], a = pts[max(0, i - 1)] || p, b = pts[Math.min(pts.length - 1, i + 1)] || p, n = grad(f, p), t = nor(b.map((v, k) => v - a[k])), q = nor(cross(n, t)), c = vp.length, h = l.lift ?? lift;
        const e = l.rund ? 0.5 : 0; vp.push(p.map((v, k) => v + q[k] * w + n[k] * h * (1 - e)), p.map((v, k) => v + n[k] * h), p.map((v, k) => v - q[k] * w + n[k] * h * (1 - e))); vn.push(nor(n.map((v, k) => v + q[k] * (l.rund ? 0.8 : 0))), n, nor(n.map((v, k) => v - q[k] * (l.rund ? 0.8 : 0)))); vw.push(0, 0, 0);
        if (prev >= 0) for (const j of [0, 1]) idx.push(prev + j, c + j, prev + j + 1, prev + j + 1, c + j, c + j + 1);
        prev = c;
      }
    }
  }
  // Umlaufsinn prüfen: Vorderseite zeigt nach außen
  for (let t = 0; t < idx.length; t += 3) { const [A, B, C] = [vp[idx[t]], vp[idx[t + 1]], vp[idx[t + 2]]], n = cross(B.map((v, k) => v - A[k]), C.map((v, k) => v - A[k])), m = vn[idx[t]]; if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { const x = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = x; } }
  return { vp, vn, vw, idx };
}
