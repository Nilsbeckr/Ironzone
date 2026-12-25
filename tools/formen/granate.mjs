// Handgranaten: Kugel, Zünderkopf, Bügel und Ring nach „M67“ von Firewarden3D (Sketchfab, CC BY 4.0); die Rauchgranate trägt denselben Zünder auf einem Zylinder.
// Ursprung in der Kugelmitte, y oben, Bügel hinten (+z); mm.
import { ext, extz, exty, rev, cylz, cylx, cyly, cone, box, planes, U, SU, D, I, grow, both, rotx, roty, rotz, rrect, circ, curve, loop, fil, clamp, mix, ss } from './sdf.mjs';
import { cut, mir, radial, reihe } from './teile.mjs';
const { abs, hypot, max, min } = Math;
const dy = (pts, o) => { const f = rev(pts, o); return (x, y, z) => f(x, z, y); };                          // Drehkörper um die Hochachse: [Radius, Höhe]
let ku = SU(2.2, (x, y, z) => hypot(x, y, z) - 32, (x, y, z) => hypot(hypot(x, z) - 31.6, y) - 1.5, dy([[0, 20, 0], [11.4, 20, 0], [11.4, 37, 0.6], [0, 37, 0]])); ku = SU(0.6, ku, (x, y, z) => hypot(hypot(x, z) - 11, y - 35.6) - 1.2);
// Zünderkopf: gegossener Block mit Rippen, Lagerbock vorn, Hakennase hinten
let zu = SU(1.6, dy([[0, 36.6, 0], [12.4, 36.6, 0.8], [12.4, 39.4, 1], [9.6, 42.4, 2], [0, 42.4, 0]]), ext([[-11, 38, 1], [-11, 61, 1], [17, 61, 1.4], [25, 38.4, 1], [23.4, 35.2, 1], [16, 37, 1], [11, 40, 2]], 7.6, 0.9));
zu = SU(1, zu, both(cylx(1.7, 0, 9, 41, -5, 0.4)), both(box(6, 9, 40, 60.6, -7.4, -4.6, 0.8)), both(box(6, 9, 40, 60.6, 1, 3.6, 0.8))); zu = D(0.4, zu, cylx(1.5, -20, 20, 54, 6), cylx(1.9, -20, 20, 50, 13.4), box(-4.6, 4.6, 34, 44, 15.4, 30, 0.6), box(-5, 5, 56, 70, -20, -5, 0.8));
zu = U(zu, cylx(3.2, -8.8, 8.8, 57.6, -12.4, 0.6), both(cylx(4.2, 6.4, 8.4, 57.6, -12.4, 0.5)));
// Bügel: abgekantetes Blech über dem Kopf, liegt bis unter den Wulst an der Kugel an
const bg = (d) => { const K = [[-13, 61.6], [14, 62.4], [20, 58], [31.2, 28], [35.6, 12], [36.4, 0], [35, -12], [31, -24]], A = curve(K.slice(2), 6); const M = [[-13, 61.6], [14, 62.4], ...A]; const O = M.map(([z, y], i) => { const a = M[max(0, i - 1)], b = M[min(M.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; return [z + n[0] * d, y + n[1] * d]; }); return [...M, ...O.reverse()]; };
const bw = (z, y) => 6.6 - 1.6 * ss(50, 26, y); let bu = ext(bg(1.1), bw, 0.4); bu = U(bu, D(0.2, ext(bg(-2.2), (z, y) => bw(z, y) * ss(-26, -6, y + 0) + 0.01, 0.3), ext(bg(-3), (z, y) => max(0.01, bw(z, y) - 1), 0))); bu = D(0.4, bu, (x, y, z) => hypot(x, z - 21, y - 54) - 2.4);
// Splint mit doppeltem Ring an der rechten Seite
const rg = (x, y, z) => { const a = rotz(roty((p, q, r) => { const t = hypot(q - 39, r - 14) - 13.6; return min(hypot(t, p - 15.4) - 1.15, hypot(t, p - 17.7) - 1.15); }, 0.32, 15, 8), 0.12, 15, 52); return a(x, y, z); };
const spl = U(rg, cone([-9.6, 54, 6], [13, 54, 6], 1.0), cone([13, 54, 6], [16, 52.4, 9], 1.0), cone([-9.6, 54, 6], [-11.4, 52, 3.4], 0.9), cone([-9.6, 54, 6], [-11.4, 55.4, 8.8], 0.9));
// Rauchkörper: Blechzylinder mit gebördelten Rändern
let ra = dy([[0, -59, 0], [27, -59, 0], [28, -56.4, 1], [30.4, -57, 1], [31.4, -55, 1], [30.6, -53, 1], [30.6, 47, 1], [31.4, 49, 1], [30.4, 51, 1], [28, 50.4, 1], [27, 53, 2], [12.4, 55, 2], [12.4, 59, 0.6], [0, 59, 0]]); ra = D(0.4, ra, ...[0, 1, 2, 3].map((i) => { const a = i * Math.PI / 2 + 0.78; return cyly(2.6, 45, 70, Math.cos(a) * 20, Math.sin(a) * 20, 0); }));
export default {
  ball: { f: ku, b: [-35, 35, -33, 39, -35, 35], g: 0.8, tol: 0.06 }, fuze: { f: zu, b: [-11, 11, 33, 64, -18, 27], g: 0.5 }, lever: { f: bu, b: [-8, 8, -28, 65, -15, 40], g: 0.5 }, ring: { f: spl, b: [-14, 27, 22, 58, -4, 31], g: 0.45, tol: 0.08 },
  can: { f: ra, b: [-33, 33, -60, 60.5, -33, 33], g: 0.95, tol: 0.06 },
};
