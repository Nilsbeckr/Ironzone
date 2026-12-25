// Fertige Netze für dünnwandige oder regelmäßige Dinge (Wellblech, Drahtrollen, Gitter, Ziegelreihen): Rohre entlang von Linien und Profilflächen.
// Wird von tools/formen/ (Maße in cm) und zur Laufzeit von world/haus.js (Meter) benutzt. Ergebnis { vp, vn, vw, idx } für F.netz / F.netzL.
const { sqrt, max, min, cos, sin, PI, abs } = Math;
const nor = (a) => { const l = sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const leer = () => ({ vp: [], vn: [], vw: [], idx: [] });
export function dazu(A, ...L) { for (const B of L) { const o = A.vp.length; for (let i = 0; i < B.vp.length; i++) { A.vp.push(B.vp[i]); A.vn.push(B.vn[i]); A.vw.push(B.vw[i] || 0); } for (const i of B.idx) A.idx.push(o + i); } return A; }
/** Rohr mit n Seiten und Radius r (Zahl oder Funktion des Wegs 0..1) entlang der Punkte P */
export function rohr(P, r, n = 6, o = {}) {
  const A = leer(), m = P.length; let q = null;
  for (let i = 0; i < m; i++) {
    const a = P[o.zu ? (i + m - 1) % m : max(0, i - 1)], b = P[o.zu ? (i + 1) % m : min(m - 1, i + 1)], t = nor(sub(b, a)); if (!q) q = nor(cross(t, abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); q = nor(sub(q, t.map((v) => v * (q[0] * t[0] + q[1] * t[1] + q[2] * t[2])))); const s = cross(t, q), R = typeof r === 'function' ? r(i / (m - 1)) : r;
    for (let k = 0; k < n; k++) { const w = k / n * 2 * PI, d = q.map((v, j) => v * cos(w) + s[j] * sin(w)); A.vp.push(P[i].map((v, j) => v + d[j] * R)); A.vn.push(d); A.vw.push(0); }
  }
  const e = o.zu ? m : m - 1; for (let i = 0; i < e; i++) for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + (k + 1) % n, c = ((i + 1) % m) * n + k, d = ((i + 1) % m) * n + (k + 1) % n; A.idx.push(a, b, d, a, d, c); }
  if (!o.zu && o.kappen !== false) for (const [i, s] of [[0, -1], [m - 1, 1]]) { const t = nor(sub(P[min(m - 1, i + 1)], P[max(0, i - 1)])).map((v) => v * s), c = A.vp.length; A.vp.push(P[i]); A.vn.push(t); A.vw.push(0); for (let k = 0; k < n; k++) { A.vp.push(A.vp[i * n + k]); A.vn.push(t); A.vw.push(0); } for (let k = 0; k < n; k++) s > 0 ? A.idx.push(c, c + 1 + k, c + 1 + (k + 1) % n) : A.idx.push(c, c + 1 + (k + 1) % n, c + 1 + k); }
  return A;
}
/** Profil (Punkte [a, b], hart geknickt) entlang einer Achse gezogen: f(a, b, t) -> [x, y, z], t von t0 bis t1 */
export function zug(pts, f, t0, t1, o = {}) {
  const A = leer(), m = pts.length, e = o.zu ? m : m - 1;
  for (let i = 0; i < e; i++) { const p = pts[i], q = pts[(i + 1) % m], a = f(p[0], p[1], t0), b = f(q[0], q[1], t0), c = f(q[0], q[1], t1), d = f(p[0], p[1], t1); let n = nor(cross(sub(b, a), sub(d, a))); if (o.um) n = n.map((v) => -v); const k = A.vp.length; A.vp.push(a, b, c, d); A.vn.push(n, n, n, n); const w = o.w ? [o.w(p), o.w(q), o.w(q), o.w(p)] : [0, 0, 0, 0]; A.vw.push(...w); o.um ? A.idx.push(k, k + 2, k + 1, k, k + 3, k + 2) : A.idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  return A;
}
/** Quader mit gefasten Kanten (Fase c): 6 Flächen + 12 Fasen, 44 Dreiecke; lage: Funktion Punkt -> Punkt (Drehung), optional */
export function quader(x0, x1, y0, y1, z0, z1, c = 0.4, dreh = null) {
  const A = leer(), H = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], M = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]; c = min(c, H[0] * 0.45, H[1] * 0.45, H[2] * 0.45);
  const D = dreh || ((p) => p), O = D([0, 0, 0]), add = (P, n, w) => { const k = A.vp.length, a = sub(P[1], P[0]), b = sub(P[2], P[0]), u = cross(a, b), um = u[0] * n[0] + u[1] * n[1] + u[2] * n[2] < 0, N = nor(sub(D(n), O)); P.forEach((p, i) => { A.vp.push(D(p.map((v, j) => v + M[j]))); A.vn.push(N); A.vw.push(w); }); for (let i = 1; i < P.length - 1; i++) um ? A.idx.push(k, k + i + 1, k + i) : A.idx.push(k, k + i, k + i + 1); };
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) { const u = (a + 1) % 3, v = (a + 2) % 3, P = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([p, q]) => { const r = [0, 0, 0]; r[a] = s * H[a]; r[u] = p * (H[u] - c); r[v] = q * (H[v] - c); return r; }), n = [0, 0, 0]; n[a] = s; add(P, n, 0); }
  for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const s of [1, -1]) for (const t of [1, -1]) { const P = [[1, 0], [-1, 0], [-1, 1], [1, 1]].map(([p, q]) => { const r = [0, 0, 0]; r[a] = p * (H[a] - c); r[u] = s * (H[u] - (q ? c : 0)); r[v] = t * (H[v] - (q ? 0 : c)); return r; }), n = [0, 0, 0]; n[u] = s * 0.707; n[v] = t * 0.707; add(P, n, 1); } }
  for (const s of [1, -1]) for (const t of [1, -1]) for (const r of [1, -1]) add([[s * H[0], t * (H[1] - c), r * (H[2] - c)], [s * (H[0] - c), t * H[1], r * (H[2] - c)], [s * (H[0] - c), t * (H[1] - c), r * H[2]]], [s * 0.577, t * 0.577, r * 0.577], 1);
  return A;
}
/** Drehkörper um y (Punkte [Radius, Höhe] von unten nach oben), n Seiten, weich = Normalen gemittelt unter 40° */
export function dreh(pts, n = 16, o = {}) {
  const A = leer(), S = []; for (let i = 0; i < pts.length - 1; i++) { const [r0, y0] = pts[i], [r1, y1] = pts[i + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1; S.push([(y1 - y0) / l, -(r1 - r0) / l]); }
  const nn = (i, e) => { const a = S[i], b = S[i + e]; if (!b || a[0] * b[0] + a[1] * b[1] < 0.72) return a; const l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
  for (let i = 0; i < pts.length - 1; i++) { const [r0, y0] = pts[i], [r1, y1] = pts[i + 1], a = nn(i, -1), b = nn(i, 1), k = A.vp.length; for (let j = 0; j <= n; j++) { const w = j / n * 2 * PI, c = cos(w), s = sin(w); A.vp.push([r0 * c, y0, r0 * s], [r1 * c, y1, r1 * s]); A.vn.push([a[0] * c, a[1], a[0] * s], [b[0] * c, b[1], b[0] * s]); A.vw.push(o.w ? o.w(r0, y0) : 0, o.w ? o.w(r1, y1) : 0); } for (let j = 0; j < n; j++) { const q = k + j * 2; if (r0 > 1e-6) A.idx.push(q, q + 1, q + 2); if (r1 > 1e-6) A.idx.push(q + 1, q + 3, q + 2); } }
  return A;
}
export const lage = (A, f, fn = null) => { const O = f([0, 0, 0]), X = sub(f([1, 0, 0]), O), Y = sub(f([0, 1, 0]), O), Z = sub(f([0, 0, 1]), O), k = cross(X, Y);
  if (k[0] * Z[0] + k[1] * Z[1] + k[2] * Z[2] < 0) for (let i = 0; i < A.idx.length; i += 3) { const t = A.idx[i + 1]; A.idx[i + 1] = A.idx[i + 2]; A.idx[i + 2] = t; }   // gespiegelte Lage: Umlaufsinn umkehren
  A.vp = A.vp.map(f); A.vn = A.vn.map(fn || ((n) => nor(sub(f(n), O)))); return A; };
export const drehy = (w, x = 0, y = 0, z = 0) => ([a, b, c]) => [x + a * cos(w) + c * sin(w), y + b, z - a * sin(w) + c * cos(w)];
export const drehz = (w, x = 0, y = 0, z = 0) => ([a, b, c]) => [x + a * cos(w) - b * sin(w), y + a * sin(w) + b * cos(w), z + c];
export const drehx = (w, x = 0, y = 0, z = 0) => ([a, b, c]) => [x + a, y + b * cos(w) - c * sin(w), z + b * sin(w) + c * cos(w)];

/** Fläche f(u, v) (u, v = 0…1) als Tuch oder Blech der Dicke d: Vorder- und Rückseite mit geschlossenem Rand. zuU/zuV: in dieser Richtung ringförmig */
export function flaeche(f, nu, nv, d = 1, { zuU = false, zuV = false, rand = true, eins = false } = {}) {
  const A = leer(), e = 1e-3, P = [], N = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, a = f(max(0, u - e), v), b = f(min(1, u + e), v), c = f(u, max(0, v - e)), g = f(u, min(1, v + e)); P.push(f(u, v)); N.push(nor(cross(sub(b, a), sub(g, c)))); }
  const w = nv + 1; for (const s of eins ? [1] : [1, -1]) { const o = A.vp.length; for (let k = 0; k < P.length; k++) { A.vp.push(P[k].map((q, m) => q + N[k][m] * s * d / 2)); A.vn.push(N[k].map((q) => q * s)); A.vw.push(0); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = o + i * w + j, b = a + w, c = b + 1, g = a + 1; s > 0 ? A.idx.push(a, b, c, a, c, g) : A.idx.push(a, c, b, a, g, c); } }
  if (rand && !eins && d > 0) { const kante = (L) => { for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], k = A.vp.length, o = P.length, Q = [A.vp[a], A.vp[b], A.vp[b + o], A.vp[a + o]], n = nor(cross(sub(Q[1], Q[0]), sub(Q[3], Q[0]))); A.vp.push(...Q); A.vn.push(n.map((x) => -x), n.map((x) => -x), n.map((x) => -x), n.map((x) => -x)); A.vw.push(0, 0, 0, 0); A.idx.push(k, k + 2, k + 1, k, k + 3, k + 2); } };
    const R = (n) => Array.from({ length: n + 1 }, (_, i) => i); if (!zuV) { kante(R(nu).map((i) => i * w)); kante(R(nu).reverse().map((i) => i * w + nv)); } if (!zuU) { kante(R(nv).reverse()); kante(R(nv).map((j) => nu * w + j)); } }
  return A;
}
const achse = (P, Q, auf = [0, 1, 0]) => { const d = sub(Q, P), L = sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2), z = d.map((v) => v / L); if (abs(z[0] * auf[0] + z[1] * auf[1] + z[2] * auf[2]) > 0.98) auf = abs(z[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]; const x = nor(cross(auf, z)), y = cross(z, x); return [L, (p) => [0, 1, 2].map((i) => P[i] + x[i] * p[0] + y[i] * p[1] + z[i] * p[2])]; };
/** Stab mit Rechteckquerschnitt b × h von P nach Q (h zeigt in Richtung auf) */
export const stab = (P, Q, b, h = b, c = 0.3, auf) => { const [L, f] = achse(P, Q, auf); return lage(quader(-b / 2, b / 2, -h / 2, h / 2, 0, L, c), f); };
/** Doppel-T-Träger (Höhe h, Flanschbreite b, Blechdicke t) von P nach Q */
export const doppelT = (P, Q, h, b, t = 1.4, auf) => { const [L, f] = achse(P, Q, auf); return lage(dazu(leer(), quader(-b / 2, b / 2, h / 2 - t, h / 2, 0, L, 0.25 * t), quader(-b / 2, b / 2, -h / 2, -h / 2 + t, 0, L, 0.25 * t), quader(-t * 0.35, t * 0.35, -h / 2 + t, h / 2 - t, 0, L, 0)), f); };
/** Winkelprofil (Schenkel b, Dicke t) von P nach Q */
export const winkel = (P, Q, b, t = 0.8, auf) => { const [L, f] = achse(P, Q, auf); return lage(dazu(leer(), quader(-b / 2, b / 2, -b / 2, -b / 2 + t, 0, L, 0.2), quader(-b / 2, -b / 2 + t, -b / 2 + t, b / 2, 0, L, 0.2)), f); };
