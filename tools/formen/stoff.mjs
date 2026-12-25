// Weiche Körper und Stoff: Rauschen, Schläuche aus Querschnitten (Ärmel, Hosenbeine, Rumpf), Falten, Gurte, Gewebebänder.
// Falten entstehen wie an echter Kleidung: dort, wo ein Gelenk den Stoff staucht (Ellbogen, Knie, Leiste), liegen sie dicht und tief quer zur Achse,
// dazwischen laufen wenige lange Züge schräg.
import { clamp, mix, ss } from './sdf.mjs';
const { abs, max, min, sqrt, floor, exp, atan2, cos, sin } = Math;
const PM = new Uint8Array(512), GV = new Float32Array(256); { let s = 90127; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); const a = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) PM[i] = a[i & 255]; for (let i = 0; i < 256; i++) GV[i] = r() * 2 - 1; }
/** Werterauschen −1 … 1 (C²-glatt) */
export function noise(x, y, z) {
  const X = floor(x), Y = floor(y), Z = floor(z); x -= X; y -= Y; z -= Z; const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
  const h = (a, b, c) => GV[PM[PM[PM[(X + a) & 255] + ((Y + b) & 255)] + ((Z + c) & 255)]];
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
export const fbm = (x, y, z) => noise(x, y, z) * 0.62 + noise(x * 2.1 + 7, y * 2.1, z * 2.1 + 3) * 0.28 + noise(x * 4.3, y * 4.3 + 5, z * 4.3) * 0.1;
/** Schlauch entlang y aus Querschnitten [y, rx, rz, cz = 0, cx = 0, p = 2.3] (y aufsteigend), Übergänge glatt; Enden rund mit Radius r */
export function schlauch(rings, o = {}) {
  const n = 256, y0 = rings[0][0], y1 = rings[rings.length - 1][0], T = [0, 1, 2, 3, 4].map(() => new Float64Array(n + 1)), R = rings.map((q) => [q[0], q[1], q[2], q[3] ?? 0, q[4] ?? 0, q[5] ?? o.p ?? 2.3]);
  for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; let k = 0; while (k < R.length - 2 && y > R[k + 1][0]) k++; const a = R[max(0, k - 1)], b = R[k], c = R[k + 1], d = R[min(R.length - 1, k + 2)], t = (y - b[0]) / (c[0] - b[0]), h = c[0] - b[0];
    for (let q = 0; q < 5; q++) { const s0 = (c[q + 1] - b[q + 1]) / h, sa = k > 0 ? (b[q + 1] - a[q + 1]) / (b[0] - a[0]) : s0, sc = k < R.length - 2 ? (d[q + 1] - c[q + 1]) / (d[0] - c[0]) : s0; const lim = (u, v) => (u * v <= 0 ? 0 : 2 * u * v / (u + v)); const m0 = lim(sa, s0) * h, m1 = lim(s0, sc) * h, t2 = t * t, t3 = t2 * t; T[q][i] = (2 * t3 - 3 * t2 + 1) * b[q + 1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[q + 1] + (t3 - t2) * m1; } }
  const e = o.r ?? 6, ym = (y0 + y1) / 2, yh = (y1 - y0) / 2;
  return (x, y, z) => {
    const u = clamp((y - y0) / (y1 - y0)) * n, i = min(n - 1, floor(u)), t = u - i, L = (q) => T[q][i] + (T[q][i + 1] - T[q][i]) * t, rx = L(0), rz = L(1), p = L(4), X = abs(x - L(3)) / rx, Z = abs(z - L(2)) / rz;
    let d; const m = max(X, Z); if (m < 0.05) d = -min(rx, rz) * 0.95; else { const a = (X / m) ** (p - 1), b = (Z / m) ** (p - 1), q = m * (a * X / m + b * Z / m) ** (1 / p), k = q / m, g = sqrt((a / rx) ** 2 + (b / rz) ** 2) / k ** (p - 1); d = max((q - 1) / g, -min(rx, rz)); }
    const c = abs(y - ym) - yh, A = d + e, B = c + e; return (A > B ? (A > 0 ? 0 : A) : (B > 0 ? 0 : B)) + sqrt(max(A, 0) ** 2 + max(B, 0) ** 2) - e;
  };
}
/** Faltenhöhe für Schläuche entlang y: J = [[y, Breite, Höhe], …] Stauchzonen, o.a = Grundhöhe dazwischen, o.f = Faltenabstand (mm), o.s = Zufallslage, o.cz/cx = Achse */
export function falten(J, o = {}) {
  const a0 = o.a ?? 1.2, F = 1 / (o.f ?? 34), s = o.s ?? 0, cx = o.cx ?? 0, cz = o.cz ?? 0, k = o.k ?? 1.35;
  return (x, y, z) => {
    const X = x - cx, Z = z - cz, l = sqrt(X * X + Z * Z) || 1, c = X / l, n = Z / l; let A = 0; for (const [yj, w, h] of J) A += h * exp(-(((y - yj) / w) ** 2));
    const w = noise(c * 1.1 + s, y * 0.009, n * 1.1 + 4) * 1.3, v = noise(c * k + s * 1.7, y * F + w + c * 0.5, n * k + 9), r = max(0, 1 - abs(v) * 2.5), v2 = noise(c * 0.8 + 3 + s, y * F * 0.33 + c * 1.6 + w, n * 0.8 + 2), r2 = max(0, 1 - abs(v2) * 2.8);
    return A * (r * r * (3 - 2 * r) - 0.34) + a0 * (r2 * r2 - 0.25);
  };
}
/** Weicher, schwerer Stoff aus der Nähe (Ego-Ärmel): runde Wülste quer zur Achse, die sich gabeln und auslaufen, dazwischen flache Mulden. Z = [[y, Breite, Höhe], …], o.a Grundhöhe, o.f Abstand (mm) */
export function wulst(Z, o = {}) {
  const F = 1 / (o.f ?? 24), s = o.s ?? 0, a0 = o.a ?? 0.8;
  return (x, y, z) => {
    const l = sqrt(x * x + z * z) || 1, c = x / l, n = z / l; let A = a0; for (const [yj, w, h] of Z) A += h * exp(-(((y - yj) / w) ** 2));
    const w = noise(c * 1.3 + s, y * 0.012, n * 1.3 + 4) * 0.9 + 0.35 * noise(c * 2.6, y * 0.03 + s, n * 2.6), p = (y * F + w + c * 0.28 - n * 0.2) * Math.PI * 2, st = 0.5 + 0.5 * noise(c * 1.7 + s * 2, y * F * 0.6, n * 1.7 + 11);   // Stärke wechselt um den Arm: Wülste laufen aus
    const r = 0.5 + 0.5 * cos(p), ry = r * r * (3 - 2 * r), q = 0.5 + 0.5 * cos(p * 0.5 + 2.1 + w * 3);
    return A * (ry * (0.35 + 0.95 * st) + 0.35 * q - 0.55) + 0.35 * noise(x * 0.07, y * 0.07, z * 0.07 + s) + 0.5 * noise(x * 0.028 + s, y * 0.028, z * 0.028);
  };
}
/** Einzeln gelegte Falten um einen Schlauch entlang y, wie ein Bildhauer sie setzt: jede ist ein kurzer Wulst mit steiler und flacher Seite, läuft an beiden Enden aus und hat eine Mulde daneben.
 *  G = Gruppen [Zahl, y-Mitte, y-Streuung, Winkel-Mitte (0 = vorn, + = rechts), Winkel-Streuung, halbe Länge (rad), Breite (mm), Höhe (mm), Steigung (mm je rad), Bogen (mm je rad²)]; o: { s = Zufallslage, cx, cz } */
export function legen(G, o = {}) {
  let q = (o.s ?? 1) * 7919 + 13; const R = () => ((q = (q * 1103515245 + 12345) % 2147483648) / 2147483648), F = [], cx = o.cx ?? 0, cz = o.cz ?? 0;
  for (const [n, y, dy, a, da, L, w, h, st = 0, bo = 0] of G) for (let i = 0; i < n; i++) { const k = 0.7 + 0.6 * R(); F.push([y + (n > 1 ? (i / (n - 1) * 2 - 1) * dy : 0) + (R() - 0.5) * w * 1.6, a + (R() * 2 - 1) * da, L * (0.7 + 0.6 * R()), w * (0.75 + 0.5 * R()), h * k, st * (0.5 + R()) * (st && R() < 0.35 ? -0.6 : 1), bo * (0.6 + 0.8 * R()), R() < 0.5 ? -1 : 1]); }
  return (x, y, z) => {
    const a = atan2(x - cx, cz - z); let s = 0;
    for (const f of F) { const dy = y - f[0]; if (dy > 95 || dy < -95) continue; let u = a - f[1]; u -= Math.round(u / 6.283185) * 6.283185; const e = (u / f[2]) ** 2; if (e > 5) continue; const t = (dy - f[5] * u - f[6] * u * u) / (f[3] * (0.55 + 0.45 * exp(-e))) * f[7]; if (t > 3.4 || t < -2.4) continue; s += f[4] * exp(-e) * (exp(-t * t * (t > 0 ? 0.55 : 1.5)) * 1.12 - 0.42 * exp(-(((t + 1.5) / 0.95) ** 2)) - 0.12); }
    return s;
  };
}
/** Relief auf eine Fläche legen: h(x, y, z) in mm, m = größte Höhe (nur nahe der Oberfläche gerechnet) */
export const relief = (f, h, m = 8) => (x, y, z) => { const d = f(x, y, z); return d > m * 2.5 || d < -m * 2.5 ? d : d - h(x, y, z); };
const join = (a, b, r) => { const u = a + r, v = b + r; return (u > v ? (u > 0 ? 0 : u) : (v > 0 ? 0 : v)) + sqrt(max(u, 0) ** 2 + max(v, 0) ** 2) - r; };
/** Auflage: der Körper f um t verdickt, aber nur im Bereich reg (Abstandsfunktion), Kanten mit Radius r */
export const auf = (f, t, reg, r = 3) => (x, y, z) => join(f(x, y, z) - (typeof t === 'function' ? t(x, y, z) : t), reg(x, y, z), min(r, typeof t === 'function' ? r : t * 0.9));
/** Band quer zur y-Achse von y0 bis y1 */ export const quer = (y0, y1) => { const m = (y0 + y1) / 2, h = abs(y1 - y0) / 2; return (x, y) => abs(y - m) - h; };
/** Band längs in x von x0 bis x1 */ export const laengs = (x0, x1) => { const m = (x0 + x1) / 2, h = abs(x1 - x0) / 2; return (x) => abs(x - m) - h; };
export const und = (...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) { const e = f[i](x, y, z); if (e > d) d = e; } return d; };
/** Gewebereihen (MOLLE): 25-mm-Bänder alle 38 mm quer, alle 38 mm abgenäht; liefert Reliefhöhe. u, v = Koordinaten auf der Fläche */
export const molle = (y0, h = 2.2) => (u, v) => { const q = abs(((v - y0) % 38 + 38) % 38 - 19), b = ss(13.4, 11.6, q), t = abs(((u % 38) + 38) % 38 - 19); return b * h * (1 - 0.8 * ss(18, 18.8, t)); };
/** Reißverschluss/Naht als schmale Rille: d = Abstand zur Linie */ export const naht = (d, w = 1.6, t = 1.2) => -t * (1 - ss(w * 0.4, w, abs(d)));
