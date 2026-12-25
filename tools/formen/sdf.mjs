// Modellierwerkzeug für Waffenkörper (läuft offline, nicht im Spiel). Arbeitsweise wie bei Waffenmodellen für große Spiele:
//   1. Körper aus Profilen und Werkzeugformen aufbauen und mit booleschen Operationen VERSCHMELZEN – an jeder Verbindung mit Hohlkehle
//      (gerundeter Übergang), an jeder Außenkante mit Radius. Ergebnis ist eine Abstandsfunktion statt einzelner ineinandersteckender Teile.
//   2. Daraus ein feines, geschlossenes Netz ziehen (Dual Contouring: Punkte liegen genau auf Kanten und Flächen).
//   3. Das Netz vereinfachen (Quadrik-Fehlermaß), bis die Form höchstens um Hundertstelmillimeter abweicht.
//   4. Die Normalen des feinen Körpers auf das einfache Netz übertragen, dazu die Kantenabnutzung je Ecke.
// Einheit: Waffen und Figuren Millimeter, Kartenteile (welt/) Zentimeter. Waffen: x = rechts, y = Höhe über der Laufachse, z = Abstand von der Mündung nach hinten.
const { abs, max, min, sqrt, PI, cos, sin, tan, acos, atan2, floor, ceil, round } = Math;
const pos = (v) => (v > 0 ? v : 0);
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ Umrisse
const ccw = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a < 0 ? p.slice().reverse() : p; };
/** Ecken mit echtem Kreisbogen verrunden; ein Punkt darf seinen eigenen Radius tragen: [u, v, r] */
export function fil(pts, R = 0) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const A = pts[(i + n - 1) % n], B = pts[i], C = pts[(i + 1) % n], r = B[2] ?? R;
    let ux = A[0] - B[0], uy = A[1] - B[1], vx = C[0] - B[0], vy = C[1] - B[1]; const lu = sqrt(ux * ux + uy * uy), lv = sqrt(vx * vx + vy * vy);
    if (!(r > 0) || lu < 1e-6 || lv < 1e-6) { out.push([B[0], B[1]]); continue; }
    ux /= lu; uy /= lu; vx /= lv; vy /= lv;
    const ang = acos(clamp(ux * vx + uy * vy, -1, 1)), turn = PI - ang; if (turn < 0.03) { out.push([B[0], B[1]]); continue; }
    const t = min(r * tan(turn / 2), 0.49 * min(lu, lv)), q = t / tan(turn / 2), bl = sqrt((ux + vx) ** 2 + (uy + vy) ** 2) || 1, cd = q / cos(turn / 2);
    const cx = B[0] + (ux + vx) / bl * cd, cy = B[1] + (uy + vy) / bl * cd, a0 = atan2(B[1] + uy * t - cy, B[0] + ux * t - cx); let da = atan2(B[1] + vy * t - cy, B[0] + vx * t - cx) - a0;
    while (da > PI) da -= 2 * PI; while (da < -PI) da += 2 * PI;
    const m = max(2, ceil(abs(da) / 0.22)); for (let k = 0; k <= m; k++) out.push([cx + cos(a0 + da * k / m) * q, cy + sin(a0 + da * k / m) * q]);
  }
  return out;
}
/** Glatte Kurve (Catmull-Rom, zentripetal) durch Punkte; offen – zum Einsetzen in einen Umriss */
export function curve(pts, n = 8) {
  const out = []; const P = [[2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]], ...pts, [2 * pts[pts.length - 1][0] - pts[pts.length - 2][0], 2 * pts[pts.length - 1][1] - pts[pts.length - 2][1]]];
  for (let i = 1; i < P.length - 2; i++) {
    const [a, b, c, d] = [P[i - 1], P[i], P[i + 1], P[i + 2]], k = (p, q) => max(1e-4, ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2) ** 0.25), t1 = k(a, b), t2 = t1 + k(b, c), t3 = t2 + k(c, d);
    for (let j = 0; j < n; j++) { const t = t1 + (t2 - t1) * j / n, L = (p, q, u, v) => [p[0] * (v - t) / (v - u) + q[0] * (t - u) / (v - u), p[1] * (v - t) / (v - u) + q[1] * (t - u) / (v - u)];
      const A1 = L(a, b, 0, t1), A2 = L(b, c, t1, t2), A3 = L(c, d, t2, t3), B1 = L(A1, A2, 0, t2), B2 = L(A2, A3, t1, t3); out.push(L(B1, B2, t1, t2)); }
  }
  out.push(pts[pts.length - 1].slice(0, 2)); return out;
}
/** Geschlossene glatte Kurve durch Punkte */
export function loop(pts, n = 6) { const m = pts.length, q = [pts[m - 2], pts[m - 1], ...pts, pts[0], pts[1]], c = curve(q, n); return c.slice(2 * n, (m + 2) * n); }
export const rrect = (u0, u1, v0, v1, r) => fil([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], r);
export const circ = (u, v, r, n = 28) => Array.from({ length: n }, (_, i) => [u + cos(i / n * 2 * PI) * r, v + sin(i / n * 2 * PI) * r]);
/** Vorzeichenbehafteter Abstand zu einem Polygon */
export function poly(pts) {
  pts = ccw(pts); const n = pts.length, X = new Float64Array(n), Y = new Float64Array(n), EX = new Float64Array(n), EY = new Float64Array(n), IL = new Float64Array(n), YJ = new Float64Array(n);
  for (let i = 0; i < n; i++) { const j = (i + n - 1) % n; X[i] = pts[i][0]; Y[i] = pts[i][1]; EX[i] = pts[j][0] - pts[i][0]; EY[i] = pts[j][1] - pts[i][1]; YJ[i] = pts[j][1]; IL[i] = 1 / max(1e-12, EX[i] * EX[i] + EY[i] * EY[i]); }
  return (u, v) => {
    let d = 1e18, s = false;
    for (let i = 0; i < n; i++) {
      const ex = EX[i], ey = EY[i], wx = u - X[i], wy = v - Y[i]; let t = (wx * ex + wy * ey) * IL[i]; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const bx = wx - ex * t, by = wy - ey * t, q = bx * bx + by * by; if (q < d) d = q;
      const c0 = v >= Y[i], c1 = v < YJ[i], c2 = ex * wy > ey * wx; if ((c0 && c1 && c2) || (!c0 && !c1 && !c2)) s = !s;
    }
    return s ? -sqrt(d) : sqrt(d);
  };
}

// ------------------------------------------------------------------ Grundkörper (alle liefern (x, y, z) -> Abstand in mm)
const join = (a, b, r) => { const u = a + r, v = b + r; return (u > v ? (u > 0 ? 0 : u) : (v > 0 ? 0 : v)) + sqrt(pos(u) ** 2 + pos(v) ** 2) - r; };
const F = (v) => (typeof v === 'function' ? v : () => v);
/** Seitenprofil [[z, y, (r)], …] quer auf halbe Breite hw (Zahl oder (z, y) => mm) gezogen; r = Kantenradius, o.fil = Eckradius im Umriss, o.c = Mitte in x */
export function ext(pts, hw, r = 0.5, o = {}) { const P = poly(fil(pts, o.fil ?? 0)), W = F(hw), Rr = F(r), c = o.c ?? 0; return (x, y, z) => join(P(z, y), abs(x - c) - W(z, y), Rr(z, y)); }
/** Wie ext, aber Kanten mit 45°-Fase ch */
export function extc(pts, hw, ch, o = {}) { const P = poly(fil(pts, o.fil ?? 0)), W = F(hw), c = o.c ?? 0; return (x, y, z) => { const a = P(z, y), b = abs(x - c) - W(z, y); return max(join(a, b, 0.25), (a + b + ch) * 0.7071); }; }
/** Stirnprofil [[x, y], …] längs von z0 bis z1 */
export function extz(pts, z0, z1, r = 0.4, o = {}) { const P = poly(fil(pts, o.fil ?? 0)), m = (z0 + z1) / 2, h = abs(z1 - z0) / 2; return (x, y, z) => join(P(x, y), abs(z - m) - h, r); }
/** Draufsichtprofil [[x, z], …] in der Höhe von y0 bis y1 */
export function exty(pts, y0, y1, r = 0.4, o = {}) { const P = poly(fil(pts, o.fil ?? 0)), m = (y0 + y1) / 2, h = abs(y1 - y0) / 2; return (x, y, z) => join(P(x, z), abs(y - m) - h, r); }
/** Drehkörper um die z-Achse bei (cx, cy) aus dem Schnitt [[radius, z], …] */
export function rev(pts, o = {}) { const P = poly(fil(pts, o.fil ?? 0.3)), cx = o.cx ?? 0, cy = o.cy ?? 0; return (x, y, z) => { const a = x - cx, b = y - cy; return P(sqrt(a * a + b * b), z); }; }
export const cylz = (r, z0, z1, o = {}) => { const m = (z0 + z1) / 2, h = abs(z1 - z0) / 2, cx = o.cx ?? 0, cy = o.cy ?? 0, e = o.r ?? 0.4; return (x, y, z) => join(sqrt((x - cx) ** 2 + (y - cy) ** 2) - r, abs(z - m) - h, e); };
export const cylx = (r, x0, x1, y0, zc, e = 0.3) => { const m = (x0 + x1) / 2, h = abs(x1 - x0) / 2; return (x, y, z) => join(sqrt((y - y0) ** 2 + (z - zc) ** 2) - r, abs(x - m) - h, e); };
export const cyly = (r, y0, y1, xc, zc, e = 0.3) => { const m = (y0 + y1) / 2, h = abs(y1 - y0) / 2; return (x, y, z) => join(sqrt((x - xc) ** 2 + (z - zc) ** 2) - r, abs(y - m) - h, e); };
export const box = (x0, x1, y0, y1, z0, z1, r = 0.4) => { const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h = [abs(x1 - x0) / 2 - r, abs(y1 - y0) / 2 - r, abs(z1 - z0) / 2 - r]; return (x, y, z) => { const a = abs(x - c[0]) - h[0], b = abs(y - c[1]) - h[1], d = abs(z - c[2]) - h[2]; return sqrt(pos(a) ** 2 + pos(b) ** 2 + pos(d) ** 2) + min(max(a, b, d), 0) - r; }; };
/** Kegelstumpf mit runden Enden zwischen zwei Punkten (Radien ra, rb) */
export const cone = (A, B, ra, rb = ra) => { const bx = B[0] - A[0], by = B[1] - A[1], bz = B[2] - A[2], l2 = bx * bx + by * by + bz * bz; return (x, y, z) => { const px = x - A[0], py = y - A[1], pz = z - A[2], t = clamp((px * bx + py * by + pz * bz) / l2); return sqrt((px - bx * t) ** 2 + (py - by * t) ** 2 + (pz - bz * t) ** 2) - mix(ra, rb, t); }; };
/** Konvexer Keil aus Ebenen [[nx, ny, nz, px, py, pz], …] (Normale nach außen, Punkt auf der Ebene), Kanten mit Radius r */
export const planes = (list, r = 0.4) => { const L = list.map(([a, b, c, x, y, z]) => { const l = sqrt(a * a + b * b + c * c); return [a / l, b / l, c / l, -(a * x + b * y + c * z) / l]; }); return (x, y, z) => { let d = L[0][0] * x + L[0][1] * y + L[0][2] * z + L[0][3]; for (let i = 1; i < L.length; i++) d = join(d, L[i][0] * x + L[i][1] * y + L[i][2] * z + L[i][3], r); return d; }; };
/** Organischer Körper (Griff, Schaft): Seitenprofil, Querschnitt elliptisch gerundet. hw = halbe Breite, R = Tiefe der Rundung von der Kontur aus (Zahl oder Funktion (z, y)), p = Völligkeit (2 = Ellipse, größer = kastiger) */
export function body(pts, hw, R, o = {}) {
  const P = poly(fil(pts, o.fil ?? 0)), W = F(hw), Q = F(R), p = o.p ?? 2.2, c = o.c ?? 0;
  const f = (x, y, z) => { const d = P(z, y), w = W(z, y), r = Q(z, y); if (d > 0) return sqrt(d * d + pos(abs(x - c) - w * 0.2) ** 2); const t = clamp(-d / r), e = w * (1 - (1 - t) ** p) ** (1 / p); const a = abs(x - c) - e; return a > 0 ? min(a, sqrt(a * a + 0) ) : max(a, d); };
  return norm(f);
}
/** Abstand auf Steigung 1 bringen (für Funktionen, die keine echten Abstände sind) */
export function norm(f, e = 0.25) { return (x, y, z) => { const d = f(x, y, z); if (abs(d) > 4) return d * 0.6; const gx = (f(x + e, y, z) - f(x - e, y, z)), gy = (f(x, y + e, z) - f(x, y - e, z)), gz = (f(x, y, z + e) - f(x, y, z - e)), g = sqrt(gx * gx + gy * gy + gz * gz) / (2 * e); return d / max(1, min(g, 8)); }; }

// ------------------------------------------------------------------ Verbinden, Abziehen, Bewegen
/** Vereinigen ohne Übergang */ export const U = (...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) { const e = f[i](x, y, z); if (e < d) d = e; } return d; };
/** Verschmelzen mit Hohlkehle vom Radius k */ export const SU = (k, ...f) => (x, y, z) => { let a = f[0](x, y, z); for (let i = 1; i < f.length; i++) { const b = f[i](x, y, z); a = a < k && b < k ? min(k, max(k, a < b ? a : b)) - sqrt((k - a) ** 2 + (k - b) ** 2) : a < b ? a : b; } return a; };
/** Abziehen; die entstehende Kante wird mit Radius k gebrochen */ export const D = (k, a, ...f) => (x, y, z) => { let d = a(x, y, z); for (let i = 0; i < f.length; i++) { const b = -f[i](x, y, z); d = k > 0 && d > -k && b > -k ? sqrt((k + d) ** 2 + (k + b) ** 2) - k : d > b ? d : b; } return d; };
/** Schnittmenge */ export const I = (k, a, b) => D(k, a, (x, y, z) => -b(x, y, z));
export const grow = (r, f) => (x, y, z) => f(x, y, z) - r;
export const both = (f) => (x, y, z) => f(abs(x), y, z);
export const move = (f, dx, dy, dz) => (x, y, z) => f(x - dx, y - dy, z - dz);
/** Drehen um die x-Achse durch (y, z) = (cy, cz): a > 0 hebt das hintere Ende */ export const rotx = (f, a, cy, cz) => { const c = cos(a), s = sin(a); return (x, y, z) => { const b = y - cy, d = z - cz; return f(x, cy + b * c - d * s, cz + b * s + d * c); }; };
export const roty = (f, a, cx, cz) => { const c = cos(a), s = sin(a); return (x, y, z) => { const b = x - cx, d = z - cz; return f(cx + b * c - d * s, y, cz + b * s + d * c); }; };
export const rotz = (f, a, cx, cy) => { const c = cos(a), s = sin(a); return (x, y, z) => { const b = x - cx, d = y - cy; return f(cx + b * c + d * s, cy - b * s + d * c, z); }; };
/** Picatinny-Schiene: Oberkante bei top (mm über der Achse), von z0 bis z1 (in einem Stück mit dem Träger zu verschmelzen) */
export function rail(top, z0, z1, depth = 9) {
  const prof = poly([[-7.8, top], [7.8, top], [10.6, top - 2.8], [10.6, top - 3.45], [8.2, top - 5.85], [8.2, top - depth], [-8.2, top - depth], [-8.2, top - 5.85], [-10.6, top - 3.45], [-10.6, top - 2.8]]);
  const n = floor((z1 - z0 + 5.2) / 10), off = (z1 - z0 - (n * 10 - 5.2)) / 2, m = (z0 + z1) / 2, h = (z1 - z0) / 2;
  return (x, y, z) => { const a = join(prof(x, y), abs(z - m) - h, 0.35); let u = (z - z0 - off - 2.4) / 10; u = (u - round(clamp(u, 0, n - 1))) * 10; const tooth = abs(u) - 2.4; return max(a, min(tooth, 1e9) > y - (top - 3) ? y - (top - 3) : tooth); };
}

// ------------------------------------------------------------------ Netz ziehen (Dual Contouring)
export function mesh(f, b, g = 0.6) {
  const [x0, x1, y0, y1, z0, z1] = b, nx = ceil((x1 - x0) / g) + 2, ny = ceil((y1 - y0) / g) + 2, nz = ceil((z1 - z0) / g) + 2, N = nx * ny * nz, V = new Float32Array(N), ox = x0 - g * 0.513, oy = y0 - g * 0.487, oz = z0 - g * 0.509, B = 6;
  const R = g * B * 0.9;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const d = f(ox + (i + B / 2 - 0.5) * g, oy + (j + B / 2 - 0.5) * g, oz + (k + B / 2 - 0.5) * g), skip = abs(d) > R * 1.7, ke = min(k + B, nz), je = min(j + B, ny), ie = min(i + B, nx);
    for (let c = k; c < ke; c++) for (let q = j; q < je; q++) for (let a = i; a < ie; a++) V[(c * ny + q) * nx + a] = skip ? d : f(ox + a * g, oy + q * g, oz + c * g);
  }
  const H = [new Int32Array(N).fill(-1), new Int32Array(N).fill(-1), new Int32Array(N).fill(-1)], ST = [1, nx, nx * ny], hp = [], e = 0.04;
  const grad = (x, y, z, h = e) => { const a = f(x + h, y, z) - f(x - h, y, z), c = f(x, y + h, z) - f(x, y - h, z), d = f(x, y, z + h) - f(x, y, z - h), l = sqrt(a * a + c * c + d * d) || 1; return [a / l, c / l, d / l]; };
  const herm = (ax, id, i, j, k) => {
    if (H[ax][id] >= 0) return H[ax][id];
    let p = [ox + i * g, oy + j * g, oz + k * g], a = 0, c = g, fa = V[id], fc = V[id + ST[ax]]; const q = p.slice();
    for (let n = 0; n < 5; n++) { let t = a + (c - a) * clamp(fa / (fa - fc), 0.08, 0.92); q[ax] = p[ax] + t; const v = f(q[0], q[1], q[2]); if ((v < 0) === (fa < 0)) { a = t; fa = v; } else { c = t; fc = v; } if (abs(v) < 1e-4) { a = c = t; break; } }
    q[ax] = p[ax] + (a + c) / 2; const n = grad(q[0], q[1], q[2]); H[ax][id] = hp.length; hp.push([q[0], q[1], q[2], n[0], n[1], n[2]]); return hp.length - 1;
  };
  const cell = new Int32Array(N).fill(-1), P = [];
  const ED = []; for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, v = (ax + 2) % 3; for (const a of [0, 1]) for (const c of [0, 1]) { const o = [0, 0, 0]; o[u] = a; o[v] = c; ED.push([ax, o[0], o[1], o[2], o[0] * ST[0] + o[1] * ST[1] + o[2] * ST[2]]); } }
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const id = (k * ny + j) * nx + i, s = V[id] < 0;
    if ((V[id + 1] < 0) === s && (V[id + nx] < 0) === s && (V[id + nx + 1] < 0) === s && (V[id + ST[2]] < 0) === s && (V[id + ST[2] + 1] < 0) === s && (V[id + ST[2] + nx] < 0) === s && (V[id + ST[2] + nx + 1] < 0) === s) continue;
    const hs = []; let mx = 0, my = 0, mz = 0;
    for (const [ax, a, c, d, off] of ED) { const q = id + off; if ((V[q] < 0) === (V[q + ST[ax]] < 0)) continue; const h = hp[herm(ax, q, i + a, j + c, k + d)]; hs.push(h); mx += h[0]; my += h[1]; mz += h[2]; }
    const n = hs.length; mx /= n; my /= n; mz /= n;
    const L = 0.05; let a00 = L, a11 = L, a22 = L, a01 = 0, a02 = 0, a12 = 0, b0 = 0, b1 = 0, b2 = 0;
    for (const h of hs) { const r = h[3] * (h[0] - mx) + h[4] * (h[1] - my) + h[5] * (h[2] - mz); a00 += h[3] * h[3]; a11 += h[4] * h[4]; a22 += h[5] * h[5]; a01 += h[3] * h[4]; a02 += h[3] * h[5]; a12 += h[4] * h[5]; b0 += h[3] * r; b1 += h[4] * r; b2 += h[5] * r; }
    const c00 = a11 * a22 - a12 * a12, c01 = a02 * a12 - a01 * a22, c02 = a01 * a12 - a02 * a11, det = a00 * c00 + a01 * c01 + a02 * c02;
    let X = mx + (c00 * b0 + c01 * b1 + c02 * b2) / det, Y = my + (c01 * b0 + (a00 * a22 - a02 * a02) * b1 + (a01 * a02 - a00 * a12) * b2) / det, Z = mz + (c02 * b0 + (a01 * a02 - a00 * a12) * b1 + (a00 * a11 - a01 * a01) * b2) / det;
    X = clamp(X, ox + (i - 0.1) * g, ox + (i + 1.1) * g); Y = clamp(Y, oy + (j - 0.1) * g, oy + (j + 1.1) * g); Z = clamp(Z, oz + (k - 0.1) * g, oz + (k + 1.1) * g);
    cell[id] = P.length / 3; P.push(X, Y, Z);
  }
  const T = [];
  for (let ax = 0; ax < 3; ax++) { const u = ST[(ax + 1) % 3], v = ST[(ax + 2) % 3]; for (let id = 0; id < N; id++) { if (H[ax][id] < 0) continue; const a = cell[id], c = cell[id - u], d = cell[id - u - v], e2 = cell[id - v]; if (a < 0 || c < 0 || d < 0 || e2 < 0) continue;
    const q = V[id] < 0 ? [a, c, d, e2] : [a, e2, d, c], l = (m, n) => (P[m * 3] - P[n * 3]) ** 2 + (P[m * 3 + 1] - P[n * 3 + 1]) ** 2 + (P[m * 3 + 2] - P[n * 3 + 2]) ** 2;
    if (l(q[0], q[2]) <= l(q[1], q[3])) T.push(q[0], q[1], q[2], q[0], q[2], q[3]); else T.push(q[0], q[1], q[3], q[1], q[2], q[3]); } }
  return { P: new Float64Array(P), T: new Int32Array(T), grad };
}

// ------------------------------------------------------------------ Netz vereinfachen (Kantenkollaps nach Quadrikfehler, kleinster Fehler zuerst)
export function simplify(m, tol, maxLen = 22) {
  const P = m.P.slice(), T = m.T.slice(), nv = P.length / 3, nt = T.length / 3, Q = new Float64Array(nv * 10), A = new Float64Array(nv), vf = Array.from({ length: nv }, () => []), ver = new Int32Array(nv), dead = new Uint8Array(nt), gone = new Uint8Array(nv);
  const nrm = (a, b, c) => { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  for (let t = 0; t < nt; t++) {
    const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; let [x, y, z] = nrm(a, b, c); const l = sqrt(x * x + y * y + z * z); for (const q of [a, b, c]) vf[q].push(t); if (l < 1e-10) continue; x /= l; y /= l; z /= l;
    const d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]), w = l / 2, K = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d]; for (const q of [a, b, c]) { for (let i = 0; i < 10; i++) Q[q * 10 + i] += K[i] * w; A[q] += w; }
  }
  const heap = [], less = (a, b) => a[0] < b[0];
  const push = (e) => { let i = heap.length; heap.push(e); while (i) { const p = (i - 1) >> 1; if (!less(e, heap[p])) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  const pop = () => { const r = heap[0], e = heap.pop(); if (heap.length) { let i = 0; const n = heap.length; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && less(heap[c + 1], heap[c])) c++; if (!less(heap[c], e)) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return r; };
  const q = new Float64Array(10), ev = (x, y, z) => max(0, q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9]);
  const cost = (u, v) => {
    for (let i = 0; i < 10; i++) q[i] = Q[u * 10 + i] + Q[v * 10 + i]; const w = A[u] + A[v];
    const ax = P[u * 3], ay = P[u * 3 + 1], az = P[u * 3 + 2], bx = P[v * 3], by = P[v * 3 + 1], bz = P[v * 3 + 2], L2 = (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2; if (L2 > maxLen * maxLen) return null;
    let best = null, be = 1e18; const tr = (x, y, z) => { const e = ev(x, y, z); if (e < be - 1e-12) { be = e; best = [x, y, z]; } };
    const s = 1e-5 * w, mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2, a = q[0] + s, b = q[1], c = q[2], d = q[4] + s, e = q[5], g = q[7] + s, r0 = -q[3] + s * mx, r1 = -q[6] + s * my, r2 = -q[8] + s * mz;
    const c0 = d * g - e * e, c1 = c * e - b * g, c2 = b * e - c * d, det = a * c0 + b * c1 + c * c2;
    if (abs(det) > 1e-18) { const x = (c0 * r0 + c1 * r1 + c2 * r2) / det, y = (c1 * r0 + (a * g - c * c) * r1 + (b * c - a * e) * r2) / det, z = (c2 * r0 + (b * c - a * e) * r1 + (a * d - b * b) * r2) / det; if ((x - mx) ** 2 + (y - my) ** 2 + (z - mz) ** 2 < L2 * 1.2) tr(x, y, z); }
    tr(mx, my, mz); tr(ax, ay, az); tr(bx, by, bz);
    return [be + 2e-7 * L2 * w, u, v, ver[u], ver[v], best, sqrt(be / w)];
  };
  const seen = new Set(); for (let t = 0; t < nt; t++) for (let i = 0; i < 3; i++) { const a = T[t * 3 + i], b = T[t * 3 + (i + 1) % 3], k = min(a, b) * nv + max(a, b); if (seen.has(k)) continue; seen.add(k); const e = cost(a, b); if (e && e[6] <= tol) push(e); }
  seen.clear();
  const nb = (u) => { const s = new Set(); for (const t of vf[u]) if (!dead[t]) for (let i = 0; i < 3; i++) if (T[t * 3 + i] !== u) s.add(T[t * 3 + i]); return s; };
  let live = nt; const tri = (x, y, z, b, c) => { const ux = P[b * 3] - x, uy = P[b * 3 + 1] - y, uz = P[b * 3 + 2] - z, vx = P[c * 3] - x, vy = P[c * 3 + 1] - y, vz = P[c * 3 + 2] - z; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx, max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz)]; };
  while (heap.length) {
    const [, u, v, vu, vv, X, err] = pop(); if (gone[u] || gone[v] || ver[u] !== vu || ver[v] !== vv || err > tol) continue;
    const Nu = nb(u), Nv = nb(v); let com = 0; for (const x of Nu) if (Nv.has(x)) com++; if (com !== 2) continue;
    let ok = true;
    for (const [w, o] of [[u, v], [v, u]]) for (const t of vf[w]) { if (dead[t]) continue; const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a === o || b === o || c === o) continue;
      const [p1, p2] = a === w ? [b, c] : b === w ? [c, a] : [a, b], n0 = tri(P[w * 3], P[w * 3 + 1], P[w * 3 + 2], p1, p2), n1 = tri(X[0], X[1], X[2], p1, p2), l0 = sqrt(n0[0] ** 2 + n0[1] ** 2 + n0[2] ** 2), l1 = sqrt(n1[0] ** 2 + n1[1] ** 2 + n1[2] ** 2);
      if (l1 < 1e-9 || (l1 / n1[3] < 0.012 && l1 / n1[3] < l0 / (n0[3] || 1)) || (l0 > 1e-9 && (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]) < 0.55 * l0 * l1)) { ok = false; break; } }
    if (!ok) continue;
    P[u * 3] = X[0]; P[u * 3 + 1] = X[1]; P[u * 3 + 2] = X[2]; for (let i = 0; i < 10; i++) Q[u * 10 + i] += Q[v * 10 + i]; A[u] += A[v]; gone[v] = 1; ver[u]++;
    for (const t of vf[v]) { if (dead[t]) continue; if (T[t * 3] === u || T[t * 3 + 1] === u || T[t * 3 + 2] === u) { dead[t] = 1; live--; continue; } for (let i = 0; i < 3; i++) if (T[t * 3 + i] === v) T[t * 3 + i] = u; vf[u].push(t); }
    vf[u] = vf[u].filter((t) => !dead[t]); vf[v] = [];
    for (const x of nb(u)) { const e = cost(u, x); if (e && e[6] <= tol) push(e); }
  }
  const map = new Int32Array(nv).fill(-1), P2 = [], T2 = []; for (let t = 0; t < nt; t++) { if (dead[t]) continue; for (let i = 0; i < 3; i++) { const w = T[t * 3 + i]; if (map[w] < 0) { map[w] = P2.length / 3; P2.push(P[w * 3], P[w * 3 + 1], P[w * 3 + 2]); } T2.push(map[w]); } }
  return { P: new Float64Array(P2), T: new Int32Array(T2), grad: m.grad };
}

// ------------------------------------------------------------------ Normalen des feinen Körpers und Kantenabnutzung übertragen
// Je Dreieck wird der Normalenverlauf des feinen Körpers (15 Proben) durch drei Eckwerte angenähert (Ausgleichsrechnung, wie ein Bake auf die
// Ecken). Danach gewichtete Normalen: Ecken, deren Werte zusammenpassen, bekommen einen gemeinsamen Wert, große ebene Flächen zählen am meisten.
const BAR = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 5 - i; j++) { const a = (i + 0.28) / 4.84, b = (j + 0.28) / 4.84; BAR.push([a, b, 1 - a - b]); }
const PINV = (() => { // (BᵀB)⁻¹Bᵀ
  const M = [0, 1, 2].map((r) => [0, 1, 2].map((c) => BAR.reduce((s, b) => s + b[r] * b[c], 0))), d = M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
  const V = [0, 1, 2].map((r) => [0, 1, 2].map((c) => { const a = (r + 1) % 3, b = (r + 2) % 3, e = (c + 1) % 3, f = (c + 2) % 3; return (M[e][a] * M[f][b] - M[e][b] * M[f][a]) / d; }));
  return [0, 1, 2].map((r) => BAR.map((b) => V[r][0] * b[0] + V[r][1] * b[1] + V[r][2] * b[2]));
})();
export function finish(m, f, o = {}) {
  const { P, T, grad } = m, nt = T.length / 3, nv = P.length / 3, N = new Float64Array(nt * 9), W = new Float64Array(nt * 3), A = new Float64Array(nt), inc = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) {
    const C = [0, 1, 2].map((i) => { const v = T[t * 3 + i]; inc[v].push(t * 3 + i); return [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]; }), u = C[1].map((v, i) => v - C[0][i]), v = C[2].map((q, i) => q - C[0][i]);
    let fn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const fl = sqrt(fn[0] ** 2 + fn[1] ** 2 + fn[2] ** 2); A[t] = fl / 2; if (fl < 1e-9) continue; fn = fn.map((q) => q / fl);
    const acc = new Float64Array(9), wa = [0, 0, 0];
    BAR.forEach((b, q) => {
      const p = [0, 1, 2].map((i) => C[0][i] * b[0] + C[1][i] * b[1] + C[2][i] * b[2]); let n = grad(p[0], p[1], p[2], 0.06); if (n[0] * fn[0] + n[1] * fn[1] + n[2] * fn[2] < 0.3) n = fn;
      const a = abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]; let t1 = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]]; const tl = sqrt(t1[0] ** 2 + t1[1] ** 2 + t1[2] ** 2); t1 = t1.map((e) => e / tl);
      const t2 = [n[1] * t1[2] - n[2] * t1[1], n[2] * t1[0] - n[0] * t1[2], n[0] * t1[1] - n[1] * t1[0]], h = o.h ?? 0.4, d0 = f(p[0], p[1], p[2]); let cv = 0; for (const [tt, s] of [[t1, h], [t1, -h], [t2, h], [t2, -h]]) cv += f(p[0] + tt[0] * s, p[1] + tt[1] * s, p[2] + tt[2] * s) - d0;
      const w = ss(0.08, 0.34, cv / (2 * h));
      for (let k = 0; k < 3; k++) { const g = PINV[k][q]; acc[k * 3] += n[0] * g; acc[k * 3 + 1] += n[1] * g; acc[k * 3 + 2] += n[2] * g; wa[k] += w * g; }
    });
    for (let k = 0; k < 3; k++) { let x = acc[k * 3], y = acc[k * 3 + 1], z = acc[k * 3 + 2]; const l = sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l; if (x * fn[0] + y * fn[1] + z * fn[2] < 0.35) [x, y, z] = fn; N.set([x, y, z], (t * 3 + k) * 3); W[t * 3 + k] = clamp(wa[k]); }
  }
  const vp = [], vn = [], vw = [], idx = new Array(nt * 3).fill(-1), cosA = cos((o.angle ?? 34) * PI / 180);
  for (let v = 0; v < nv; v++) {
    const cs = inc[v].filter((c) => A[c / 3 | 0] > 1e-9).sort((a, b) => A[b / 3 | 0] - A[a / 3 | 0]), gr = [];
    for (const c of cs) { const x = N[c * 3], y = N[c * 3 + 1], z = N[c * 3 + 2], a = A[c / 3 | 0] ** 1.2; let best = null, bd = cosA; for (const g of gr) { const d = g.n[0] * x + g.n[1] * y + g.n[2] * z; if (d > bd) { bd = d; best = g; } }
      if (best) { best.s[0] += x * a; best.s[1] += y * a; best.s[2] += z * a; best.c.push(c); } else gr.push({ n: [x, y, z], s: [x * a, y * a, z * a], c: [c] }); }
    for (const g of gr) { const l = sqrt(g.s[0] ** 2 + g.s[1] ** 2 + g.s[2] ** 2) || 1, n = g.s.map((e) => e / l), by = new Map(); for (const c of g.c) { const b = round(W[c] * 5); if (!by.has(b)) { by.set(b, vp.length); vp.push([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]); vn.push(n); vw.push(round(b / 5 * 255)); } idx[c] = by.get(b); } }
  }
  const out = []; for (let t = 0; t < nt; t++) if (idx[t * 3] >= 0 && idx[t * 3 + 1] >= 0 && idx[t * 3 + 2] >= 0) out.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
  return { vp, vn, vw, idx: out };
}
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function b64(u) { const o = []; for (let i = 0; i < u.length; i += 3) { const a = u[i], b = u[i + 1] ?? 0, c = u[i + 2] ?? 0; o.push(B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + (i + 1 < u.length ? B64[((b & 15) << 2) | (c >> 6)] : '=') + (i + 2 < u.length ? B64[c & 63] : '=')); } return o.join(''); }
/** Packen: Punkte 3×uint16 im Hüllquader, Normale oktaedrisch 2×int16, Abnutzung uint8, Indizes uint16/uint32 */
export function pack(g) {
  const n = g.vp.length, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of g.vp) for (let i = 0; i < 3; i++) { lo[i] = min(lo[i], p[i]); hi[i] = max(hi[i], p[i]); }
  const s = max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 65535, big = n > 65535, buf = new ArrayBuffer(n * 10 + g.idx.length * (big ? 4 : 2) + n), dv = new DataView(buf); let o = 0;
  for (const p of g.vp) for (let i = 0; i < 3; i++) { dv.setUint16(o, round((p[i] - lo[i]) / s), true); o += 2; }
  for (const q of g.vn) { const l = abs(q[0]) + abs(q[1]) + abs(q[2]); let x = q[0] / l, y = q[1] / l; if (q[2] < 0) { const a = (1 - abs(y)) * (x < 0 ? -1 : 1), b = (1 - abs(x)) * (y < 0 ? -1 : 1); x = a; y = b; } dv.setInt16(o, round(x * 32767), true); dv.setInt16(o + 2, round(y * 32767), true); o += 4; }
  for (const i of g.idx) { if (big) { dv.setUint32(o, i, true); o += 4; } else { dv.setUint16(o, i, true); o += 2; } }
  for (const w of g.vw) dv.setUint8(o++, w);
  return { n, t: g.idx.length / 3, lo: lo.map((v) => +v.toFixed(4)), s: +s.toPrecision(8), d: b64(new Uint8Array(buf)) };
}
/** Verdeckte Dreiecke weglassen: alles, was tiefer als e im Körper hide steckt (Unterseite aufgesetzter Teile) */
export function prune(m, hide, e = 1) {
  const { P, T } = m, out = [], ins = (x, y, z) => hide(x, y, z) < -e;
  for (let t = 0; t < T.length; t += 3) { const c = [0, 1, 2].map((i) => [P[T[t + i] * 3], P[T[t + i] * 3 + 1], P[T[t + i] * 3 + 2]]); if (c.every((q) => ins(...q)) && ins((c[0][0] + c[1][0] + c[2][0]) / 3, (c[0][1] + c[1][1] + c[2][1]) / 3, (c[0][2] + c[1][2] + c[2][2]) / 3) && c.every((q, i) => ins(...q.map((v, k) => (v + c[(i + 1) % 3][k]) / 2)))) continue; out.push(T[t], T[t + 1], T[t + 2]); }
  return { P, T: new Int32Array(out), grad: m.grad };
}
/** Eine Form komplett bauen: {f, b: [x0,x1,y0,y1,z0,z1], g?, tol?} -> { hi, lo } */
export function build(name, F0) {
  if (F0.netz) { const N = F0.netz, hi = pack(N), lo = pack(F0.netzL || N); return { hi, lo, log: `${name}: ${hi.t} Dreiecke (fern ${lo.t}, fertiges Netz)` }; }   // schmale Leisten und Fugen (leisten.mjs)
  const t0 = Date.now(), m = mesh(F0.f, F0.b, F0.g ?? 0.6), a = simplify(m, F0.tol ?? 0.035, F0.len ?? 22), fo = { h: F0.h, angle: F0.angle }, vis = (m) => (F0.hide ? prune(m, F0.hide, F0.hideE) : m), hi = pack(finish(vis(a), F0.f, fo)), c = simplify(a, F0.ltol ?? 0.45, F0.llen ?? 400), lo = pack(finish(vis(c), F0.f, fo));
  return { hi, lo, log: `${name}: ${m.T.length / 3 | 0} -> ${hi.t} Dreiecke (fern ${lo.t}), ${(hi.d.length + lo.d.length) / 1024 | 0} KB, ${Date.now() - t0} ms` };
}
