// Kampfmesser: nach „Fighting Ka-Bar knifes“ von vitvitskyi (Sketchfab, CC BY 4.0), das Stück mit Ledergriff und schwarzem Beschlag.
// Koordinaten wie im Spiel: Ursprung in der Griffmitte, Klinge nach -z, Schneide unten (mm).
import { ext, extz, exty, rev, cylz, cylx, cyly, cone, box, planes, U, SU, D, I, grow, both, rotx, roty, rotz, rrect, circ, curve, loop, fil, clamp, mix, ss } from './sdf.mjs';
import { cut, mir, radial, reihe } from './teile.mjs';
const { abs, hypot, max, min } = Math;
// Klinge: Rücken 4,4 mm, Ansatz voll stark, flacher Hohlschliff bis zur Schneide, Entenschnabel-Spitze mit Rückenschliff, Hohlkehle
const un = (z) => (z > -158 ? -19 : -19 + 20.6 * clamp((-158 - z) / 78) ** 2.1), ob = (z) => (z > -146 ? 11 : 11 - 9.4 * clamp((-146 - z) / 90) ** 0.72), Z = Array.from({ length: 27 }, (_, i) => -58 - i * (178 / 26));
const P = [[-50, 8], [-50, -14], [-58, -14], [-58.2, -18.6], ...Z.slice(1).map((z) => [z, un(z)]), ...Z.slice(1).reverse().map((z) => [z, ob(z)]), [-58, 11], [-58, 8]];
const hw = (z, y) => { const a = 0.14 + max(0, y - un(z)) * 0.158, b = 0.3 + max(0, ob(z) - y) * 0.42, k = ss(-71, -76, z), s = ss(-146, -156, z); return min(2.2, mix(2.2, a, k), mix(2.2, b, s)); };
let kl = ext(P, hw, 0.12); kl = D(0.35, kl, both((x, y, z) => { const t = clamp((-84 - z) / 56) * 56, r = hypot(z + 84 + t, y - 4.4); return hypot(max(0, r - 1.4), x - 4.6) - 3.15; }));
// Parierstange: ovale Scheibe, oben und unten leicht nach hinten gebogen
const pa = (() => { const f = extz(loop([[0, 20.5], [6.2, 17.4], [9.4, 8], [9.8, -4], [8.8, -17], [5.4, -26.6], [0, -29.4], [-5.4, -26.6], [-8.8, -17], [-9.8, -4], [-9.4, 8], [-6.2, 17.4]], 5), -1.8, 1.8, 0.9); return (x, y, z) => f(x, y, z + 55.6 - ((y + 4) / 24) ** 2 * 1.6) * 0.97; })();
// Griff aus Lederscheiben: oval, in der Mitte dicker, sechs umlaufende Rillen; vorn kantig auf die Parierstange zulaufend
const R = (z) => 12.4 + 2.2 * Math.sin(clamp((z + 54) / 112) * Math.PI) ** 0.8 - 0.8 * ss(-44, -54, z); let gr = (x, y, z) => max((hypot(x * 1.26, y + 1.6) - R(z)) * 0.84, abs(z - 2) - 56);
gr = D(0.9, gr, reihe(7, -36.5, 13.4, (x, y, z) => hypot(hypot(x * 1.26, y + 1.6) - R(z) - 0.5, (z + 36.5) * 1.15) - 1.75));
gr = I(0.6, gr, (x, y, z) => max(abs(x) - 8.6 - ss(-50, -30, z) * 4, abs(y + 1.6) - 11 - ss(-50, -30, z) * 6));
// Knauf: Stahlkappe mit Stift
let kn = (x, y, z) => hypot(x * 1.2, y + 1.6); kn = ((q) => { const f = rev([[0, 56.5, 0], [13.2, 56.5, 0.8], [14.4, 60, 2], [14.2, 68, 2.4], [11.4, 72.4, 3], [0, 73.4, 0]]); return (x, y, z) => f(q(x, y, z), 0, z) * 0.86; })(kn); kn = D(0.3, kn, both((x, y, z) => hypot(y + 1.6, z - 64.4) - 2.5 + max(0, 11.3 - x) * 9)); const st = cylx(2.2, -11.9, 11.9, -1.6, 64.4, 0.5);
// Nieten-/Zwischenringe vorn und hinten
const zr = (z0, z1, r) => (x, y, z) => max((hypot(x * 1.26, y + 1.6) - r) * 0.84, abs(z - (z0 + z1) / 2) - (z1 - z0) / 2);
export default {
  blade: { f: kl, b: [-3.2, 3.2, -20.5, 12.5, -238, -49], g: 0.5 }, guard: { f: pa, b: [-11, 11, -31, 22, -59, -50], g: 0.45 }, grip: { f: gr, b: [-13, 13, -18, 15, -55, 59], g: 0.5 },
  cap: { f: U(kn, st), b: [-13, 13, -17.5, 14.5, 55, 75], g: 0.45 }, spacer: { f: U(zr(-54.4, -52.4, 12.9), zr(55.2, 57, 13.3)), b: [-12, 12, -16, 13, -55.5, 58], g: 0.5 },
};
