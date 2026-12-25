// Gegenstände der Kampagne (cm): Sprengladung mit Zünder, Zeitbombe, aufgeklappter Laptop, Aktenmappe
import { U, SU, D, box, ss } from '../sdf.mjs';
import { noise } from '../stoff.mjs';
import { quader, rohr, dreh, dazu, leer, lage } from '../raster.mjs';
const { abs, max, min, cos, sin, PI, hypot } = Math, F = {};
// ---------------- Sprengladung 26×8×17 (liegt auf dem Boden oder klebt an): vier Blöcke in Folie, Gewebeband, Zünder mit Leuchte, Kabel
const block = (cx, cz) => (x, y, z) => box(cx - 6.1, cx + 6.1, 0.1, 5.4, cz - 3.9, cz + 3.9, 0.7)(x, y, z) + 0.16 * noise(x * 0.5 + cx, y * 0.7, z * 0.5) - 0.05;
const stapel = U(block(-6.3, -4.1), block(6.3, -4.1), block(-6.3, 4.1), block(6.3, 4.1));
F.block = { f: stapel, b: [-13.4, 13.4, -0.5, 6.4, -9, 9], g: 0.3, tol: 0.03, len: 8, ltol: 0.3, h: 0.25 };
const huelle = (x, y, z) => box(-12.5, 12.5, 0, 5.55, -8.15, 8.15, 0.9)(x, y, z) + 0.06 * noise(x * 0.8, y, z * 0.8);
F.klebeband = { f: (x, y, z) => max(abs(huelle(x, y, z) - 0.06) - 0.17, min(abs(abs(x) - 7.2) - 2.35, abs(z) - 1.9)), b: [-13.4, 13.4, -0.6, 6.5, -9, 9], g: 0.24, tol: 0.03, len: 8, ltol: 0.25, h: 0.2 };
F.zuender = { netz: dazu(leer(), quader(-4.6, 4.6, 5.5, 8.3, -3.1, 3.1, 0.35), quader(-3.9, 1.1, 8.28, 8.5, -2.2, 0.4, 0.08), quader(4.55, 5.1, 6.1, 7.6, -1.6, 1.6, 0.12), lage(dreh([[0, 0], [0.62, 0], [0.62, 0.35], [0.5, 0.45], [0, 0.45]], 12), (p) => [2.9 + p[0], 8.28 + p[1], 1.4 + p[2]])) };
F.anzeige = { netz: quader(-3.6, 0.8, 8.49, 8.53, -1.9, 0.1, 0.02) };
F.leuchte = { netz: lage(dreh([[0, 0], [0.36, 0], [0.36, 0.3], [0.26, 0.52], [0, 0.6]], 10), (p) => [2.9 + p[0], 8.28 + p[1], -1.5 + p[2]]) };
F.schalter = { netz: dazu(leer(), ...[-3.2, -2.1, -1].map((x) => quader(x - 0.35, x + 0.35, 8.28, 8.55, 1.3, 1.9, 0.08))) };
F.kabelrot = { netz: dazu(leer(), rohr([[-4.6, 7.2, -1.2], [-6.4, 7.6, -1.6], [-8.6, 6.4, -3], [-8.9, 5.2, -4.2]], 0.16, 6), rohr([[5, 7, 0.9], [7.2, 7.8, 2.6], [8.6, 6.5, 4.2], [8.4, 5.2, 4.8]], 0.16, 6)) };
F.kabelschwarz = { netz: dazu(leer(), rohr([[-4.6, 6.8, 1], [-6.6, 7.2, 2.8], [-7.4, 6.2, 4.6], [-7.2, 5.2, 5]], 0.16, 6), rohr([[5, 6.6, -0.8], [6.8, 7.4, -2.6], [7.9, 6.3, -4.4], [7.6, 5.2, -4.9]], 0.16, 6)) };
F.sprengkapsel = { netz: dazu(leer(), ...[[-8.9, -4.2], [8.4, 4.8], [-7.2, 5], [7.6, -4.9]].map(([x, z]) => lage(dreh([[0, 0], [0.34, 0], [0.34, 1.5], [0.2, 1.6], [0, 1.6]], 8), (p) => [x + p[0], 4.6 + p[1], z + p[2]]))) };
// ---------------- Laptop 34×24, Bildschirm 105° offen (Gelenk hinten bei z = -12)
{ const w = 1.83 - PI / 2, kipp = (p) => [p[0], 1.6 + p[2] * cos(w) - p[1] * sin(w), -11.6 - p[2] * sin(w) - p[1] * cos(w)], T = leer(), B = leer();
  dazu(B, quader(-17, 17, 0.25, 1.75, -12, 12, 0.5), quader(-14.5, 14.5, 1.3, 2.0, -12.3, -11.1, 0.3), ...[[-14, -9], [14, -9], [-14, 9], [14, 9]].map(([x, z]) => quader(x - 1, x + 1, 0, 0.3, z - 0.6, z + 0.6, 0.1)), lage(quader(-17, 17, -0.35, 0.45, 0.2, 22.6, 0.3), kipp));
  for (let r = 0; r < 5; r++) for (let k = 0; k < 14; k++) dazu(T, quader(-14.6 + k * 2.09, -14.6 + k * 2.09 + 1.75, 1.72, 1.93, -8.6 + r * 2.0, -8.6 + r * 2.0 + 1.65, 0.1)); dazu(T, quader(-6, 6, 1.72, 1.92, 1.4, 3, 0.1));
  F.laptop = { netz: B }; F.tasten = { netz: T, netzL: quader(-14.6, 14.6, 1.72, 1.9, -8.6, 3, 0.05) }; F.tastfeld = { netz: quader(-4.8, 4.8, 1.74, 1.79, 4.4, 10.4, 0.02) }; F.schirm = { netz: lage(quader(-15.7, 15.7, -0.4, -0.33, 1.7, 21.2, 0.02), kipp) }; }
// ---------------- Aktenmappe 24×32 mit herausschauenden Blättern, Gummiband
{ const P = leer(), M = leer(); const dreh2 = (a, dx, dz, y) => (p) => [dx + p[0] * cos(a) - p[2] * sin(a), y + p[1], dz + p[0] * sin(a) + p[2] * cos(a)];
  for (let i = 0; i < 9; i++) dazu(P, lage(quader(-10.5, 10.5, 0, 0.09, -14.8, 14.8, 0.02), dreh2(((i * 37) % 9 - 4) * 0.018, ((i * 13) % 5 - 2) * 0.35, ((i * 7) % 5 - 2) * 0.3, 0.32 + i * 0.13)));
  dazu(M, quader(-11.8, 11.8, 0, 0.3, -16, 16, 0.08), quader(-12, -11.6, 0, 1.75, -16, 16, 0.12), lage(quader(0, 23.6, 0, 0.26, -16, 16, 0.08), (p) => [-11.8 + p[0] * 0.999, 1.5 + p[0] * 0.02 + p[1], p[2]]));
  F.mappe = { netz: M }; F.blaetter = { netz: P }; F.gummi = { netz: dazu(leer(), quader(9, 9.8, 2.12, 2.24, -16.1, 16.1, 0.04), quader(9, 9.8, 0, 2.2, 16, 16.15, 0.04), quader(9, 9.8, 0, 2.2, -16.15, -16, 0.04)) }; F.etikett = { netz: quader(-6, 5, 1.98, 2.08, -11.5, -5, 0.02) }; }
export default F;
