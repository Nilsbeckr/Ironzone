// Köpfe und Kleinteile der Figuren ohne Helm (Kampagne: Geiseln, Anführer, Miliz): Haarschnitte, Bärte, Barett, Strickmütze, Schirmmütze, Brillen, Gürtel.
// Koordinaten des Kopfes wie kopf.mjs (mm, Ursprung = Halsansatz, Augen 146, Scheitel 250, -z vorn), Gürtel wie glieder.mjs (Beckenmitte)
import { U, SU, D, box, cone, both, ss, mix, clamp } from '../sdf.mjs';
import { schlauch, relief, auf, quer, naht, noise, fbm } from '../stoff.mjs';
import { kopf, kopfOhr, ohr, schaedel } from './kopf.mjs';
import { becken } from './koerper.mjs';
const { abs, max, min, sqrt, exp, atan2, sin, cos, PI } = Math;
const ell = (cx, cy, cz, a, b, c) => (x, y, z) => { x -= cx; y -= cy; z -= cz; const k = sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2); if (k < 0.05) return -min(a, b, c); const g = sqrt((x / a / a) ** 2 + (y / b / b) ** 2 + (z / c / c) ** 2); return k * (k - 1) / g; };
// ---- Haare: Schale über dem Schädel. ansatz > 0 = behaart (mm über dem Haaransatz), dick = Länge der Haare dort, dazu Strähnen in Kämmrichtung
const wink = (x, z) => abs(atan2(x, -(z - 8))) / PI;
const ansatz = (stirn, nacken) => (x, y, z) => { const a = wink(x, z), k = a < 0.27 ? stirn + 7 * ss(0.12, 0.25, a) : a < 0.36 ? stirn + 7 - (a - 0.27) / 0.09 * (stirn - 158) : a < 0.44 ? 165 - (a - 0.36) / 0.08 * 47 : a < 0.62 ? 166 + 3 * sin((a - 0.44) / 0.18 * PI) : a < 0.7 ? 166 - (a - 0.62) / 0.08 * 66 : 100 - (a - 0.7) / 0.3 * (100 - nacken); return y - k; };
const H0 = SU(10, kopf, ell(0, 120, 24, 62, 90, 74));
/** seiten/deck = Haarlänge an den Seiten und oben, scheitel = Lage des Seitenscheitels (x) oder null (nach vorn/hinten gekämmt) */
function haar({ stirn = 208, nacken = 62, seiten = 7, deck = 20, scheitel = null, welle = 1, s = 1, lang = 0 }) {
  const A = ansatz(stirn, nacken);
  const dick = (x, y, z) => { const a = A(x, y, z), o = ss(196, 236, y), v = ss(-30, -78, z), h = mix(seiten, deck, o) * (0.75 + 0.35 * v * o); let t = h * ss(-3, z < -40 ? 26 : 34, a) ** 0.8 + 0.5; if (scheitel !== null) { const d = x - scheitel; t += o * (5 * ss(4, 26, abs(d)) - 5 * exp(-((d / 4) ** 2))); } return t; };
  // Strähnen: entlang der Kämmrichtung langgezogenes Rauschen; seitlich fallen sie nach unten, oben laufen sie quer (Scheitel) oder nach hinten
  const str = (x, y, z) => { const o = ss(196, 232, y), u = scheitel !== null ? z * 0.11 + 0.02 * x : x * 0.11, v = scheitel !== null ? x * 0.022 : z * 0.022, a = atan2(x, z) * 7.5; const n1 = noise(u + s, v, 3.1), n2 = noise(u * 2.3, v * 1.8 + s, 1.7), m1 = noise(a + s, y * 0.02, 5.3), m2 = noise(a * 2.4, y * 0.035 + s, 2.2); return welle * ((n1 * 2.6 + n2 * 1.3) * o + (m1 * 1.5 + m2 * 0.9) * (1 - o)); };
  const f = (x, y, z) => { const d = H0(x, y, z); if (d > 60 || d < -30) return max(d - 24, 0) || d; const t = dick(x, y, z); return max(d - t - str(x, y, z) * min(1, t / 7), -A(x, y, z) - 1.5 - 3 * noise(x * 0.16 + s, 1, z * 0.16) - 1.5 * noise(x * 0.4, y * 0.1 + s, z * 0.4), y < 178 ? (0.345 - wink(x, z)) * 220 + 0.05 * (178 - y) : -99); };
  return lang ? SU(9, f, nackenhaar(lang, s)) : f;
}
/** längere Haare im Nacken, zusammengebunden */
const nackenhaar = (L, s) => (x, y, z) => relief(SU(7, ell(0, 128, 96, 34, 30, 20), ell(0, 112, 116, 12, 12, 12), cone([0, 108, 118], [6, 108 - L, 128], 15, 7)), (x, y, z) => 1.6 * noise(x * 0.22 + s, y * 0.03, z * 0.22) + 0.8 * noise(x * 0.5, y * 0.05, z * 0.5 + s), 5)(x, y, z);
const innen = (x, y, z) => H0(x, y, z) - 0.5;
const haarK = haar({ seiten: 4.5, deck: 13, s: 3, welle: 0.8, stirn: 192 }), haarS = haar({ seiten: 8, deck: 21, scheitel: 30, s: 8, welle: 1.1, stirn: 193 }), haarN = haar({ seiten: 10, deck: 17, s: 14, welle: 1.2, stirn: 191, nacken: 56, lang: 74 });
const haarU0 = haar({ seiten: 4, deck: 3, s: 5, welle: 0.6 }), haarU = (x, y, z) => max(haarU0(x, y, z), y - 222 + 0.12 * (z - 10));
// ---- Bart: Wangen, Oberlippe, Kinn; Mund und Unterlippe bleiben frei
const bartF = (lang, s) => { const fl = (x, y, z) => { const a = wink(x, z), W = a < 0.16 ? 104 - 40 * ss(0.03, 0.16, a) + 38 * ss(0.05, 0.16, a) : a < 0.36 ? 102 + (a - 0.16) / 0.2 * 40 : 142; return min(W - y, (y - 30 - 26 * ss(-62, -16, z)) * 0.8 + 3 * noise(x * 0.1, 2, z * 0.1), (0.43 - a) * 240); };
  const mund = (x, y, z) => sqrt((x / 27) ** 2 + ((y - 86) / 11.5) ** 2) * 10 - 10; const f = (x, y, z) => { const d = kopf(x, y, z), m = min(fl(x, y, z), z < -40 ? mund(x, y, z) * 1.2 : 99), t = 0.35 + lang * ss(0, 17, m) * (0.5 + 0.8 * ss(84, 56, y) * ss(-20, -70, z)) * mix(0.35, 1, ss(28, 50, y)); return max(d - t - (0.9 * noise(x * 0.28 + s, y * 0.07, z * 0.28) + 0.5 * noise(x * 0.6, y * 0.12, z * 0.6 + s)) * min(1, t / 4), -m, d < -9 ? 6 : -99); }; return f; };
const bart = bartF(9.5, 4), bartK = bartF(4, 9);
// ---- Barett: Lederrand, weicher Filz, nach rechts gezogen; Abzeichen über dem linken Auge
const rand0 = (x, y, z) => y - 205 + 0.1 * (z - 10) - 3 * ss(0, 60, abs(x)) * (z < 0 ? 1 : 0.4);
const BK = ell(0, 176, 12, 82, 78, 104);
const barettB = (x, y, z) => max(abs(BK(x, y, z) - 2.5) - 3, abs(rand0(x, y, z)) - 7);
const barettF = relief(SU(16, (x, y, z) => max(BK(x, y, z) - 7, -rand0(x, y, z) - 2), ell(30, 236, 14, 104, 24, 108), ell(74, 218, 12, 52, 32, 78)), (x, y, z) => 2.6 * noise(x * 0.028, y * 0.04, z * 0.028) + 1.3 * noise(x * 0.07 + 4, y * 0.05, z * 0.07), 8);
const barett = SU(3, barettB, (x, y, z) => max(barettF(x, y, z), 200 - y + 0.1 * (z - 10) * -1 - 2 * 0));
const abzeichen = (x, y, z) => { const a = (x + 32) / 11, b = (y - 222) / 14; return max(sqrt(a * a + b * b) * 11 - 11, abs(barett(x, y, z) - 1) - 2.2, z + 50); };
// ---- Strickmütze: Bund umgeschlagen, senkrechte Rippen
const MK = SU(8, ell(0, 178, 12, 84, 84, 106), ell(0, 210, 18, 66, 66, 84));
const rippen = (n, h) => (x, y, z) => h * sin(atan2(x, z - 12) * n);
const muetzeR = (x, y, z) => y - 178 + 0.16 * (z - 10) - 14 * ss(40, 78, abs(x)) * -0.4;
const muetze = SU(2, relief((x, y, z) => max(MK(x, y, z) - 5 - 3 * ss(230, 262, y), -muetzeR(x, y, z), -(MK(x, y, z) + 6)), (x, y, z) => rippen(46, 0.9)(x, y, z) * ss(276, 240, y) + 1.6 * noise(x * 0.03, y * 0.05, z * 0.03), 4), relief((x, y, z) => max(abs(MK(x, y, z) - 8) - 3.2, abs(muetzeR(x, y, z) - 21) - 20), (x, y, z) => rippen(46, 1.2)(x, y, z), 4));
// ---- Schirmmütze: sechs Bahnen mit Nähten, Knopf, gewölbter Schirm
const KK = ell(0, 178, 14, 85, 84, 108), kappeR = (x, y, z) => y - 186 + 0.12 * (z - 10) - 4 * ss(20, 80, abs(x));
const schirm = (x, y, z) => { const r = sqrt((x / 74) ** 2 + ((z + 72) / 92) ** 2), Y = 199 - 0.0021 * x * x + 0.16 * (z + 86); return max(abs(y - Y) - 2.4, (r - 1) * 74, z + 60 - 0.0045 * x * x); };
const kappe = SU(2.5, relief((x, y, z) => max(KK(x, y, z) - 5, -kappeR(x, y, z), -(KK(x, y, z) + 5)), (x, y, z) => { const a = atan2(x, z - 14) / PI * 3; return naht((a - Math.round(a)) * 60 * ss(262, 200, y) + 0, 2.2, 1) + 1.4 * noise(x * 0.035, y * 0.03, z * 0.035); }, 4), schirm, ell(0, 268, 14, 6, 4, 6));
// ---- Brillen: feines Gestell (Korrektur) und große dunkle Gläser
const rr = (u, v, a, b, r) => { const p = abs(u) - a + r, q = abs(v) - b + r; return min(max(p, q), 0) + sqrt(max(p, 0) ** 2 + max(q, 0) ** 2) - r; };
const glasZ = (x) => -97.5 + 0.0042 * x * x;   // Lage der Gläser vor den Augen, seitlich zurückgebogen
const fassung = (a, b, r, d) => (x, y, z) => { const X = abs(x); return max(abs(rr(X - 33, y - 143 - 0.04 * (X - 33), a, b, r)) - d, abs(z - glasZ(x)) - d * 0.9); };
const buegel = both(U(cone([60, 148, -84], [81, 151, -2], 1.7, 1.5), cone([81, 151, -2], [79, 138, 34], 1.5, 2.2))), steg = (x, y, z) => { const p = sqrt((y - 149 + 0.05 * x * x * 0.1) ** 2 + (z - glasZ(0) + 1.5) ** 2) - 1.5; return max(p, abs(x) - 14); };
const brille = U(fassung(23, 16.5, 8, 1.35), buegel, steg), glaeser = (x, y, z) => max(rr(abs(x) - 33, y - 143, 22.4, 16, 7.6), abs(z - glasZ(x)) - 0.7);
const sonnen = U(fassung(28, 20, 12, 1.5), buegel, steg), sonnenG = (x, y, z) => max(rr(abs(x) - 33, y - 141, 27.4, 19.4, 11.6), abs(z - glasZ(x)) - 0.9);
// ---- Gürtel mit Schnalle und Schlaufen
const G = auf(becken, 7.5, quer(63, 95), 1.6), guertel = SU(1, relief(G, (x, y) => naht(abs(y - 79) - 12.6, 1.4, 0.8), 3), ...[-112, -62, 62, 112].map((x0) => auf(becken, 10, (x, y, z) => max(abs(x - x0) - 5, abs(y - 79) - 21, z), 1.4)), auf(becken, 10, (x, y, z) => max(abs(x) - 5, abs(y - 79) - 21, -z), 1.4));
const schnalle = (x, y, z) => { const d = becken(x, y, z) - 10.5; return max(abs(d) - 1.8, rr(x, y - 79, 24, 19, 4), -rr(x, y - 79, 18.5, 13.5, 3), z); }, dorn = (x, y, z) => max(abs(becken(x, y, z) - 11) - 1.4, abs(x - 6) - 17, abs(y - 79) - 1.7, z);
const HB = [-104, 104, 30, 286, -122, 148];
export default {
  haarK: { f: haarK, b: HB, g: 2.4, tol: 0.4, len: 60, ltol: 3, h: 2, hide: innen, hideE: 1 }, haarS: { f: haarS, b: HB, g: 2.4, tol: 0.4, len: 60, ltol: 3, h: 2, hide: innen, hideE: 1 }, haarN: { f: haarN, b: [-104, 104, 10, 286, -122, 156], g: 2.4, tol: 0.4, len: 60, ltol: 3, h: 2, hide: innen, hideE: 1 },
  haarU: { f: haarU, b: HB, g: 2.4, tol: 0.4, len: 60, ltol: 3, h: 2, hide: innen, hideE: 1 },
  bart: { f: bart, b: [-90, 90, 16, 152, -124, 40], g: 2, tol: 0.35, len: 50, ltol: 2.6, h: 1.8, hide: kopf, hideE: 0.5 }, bartK: { f: bartK, b: [-90, 90, 16, 152, -124, 40], g: 2, tol: 0.35, len: 50, ltol: 2.6, h: 1.8, hide: kopf, hideE: 0.5 },
  barett: { f: barett, b: [-104, 146, 186, 272, -118, 134], g: 2.6, tol: 0.4, len: 70, ltol: 3, h: 2.2, hide: kopf, hideE: 1 }, abzeichen: { f: abzeichen, b: [-52, -12, 200, 244, -118, -50], g: 1.4, tol: 0.2, len: 40, ltol: 3, h: 1.2, hide: barett, hideE: 0.8 },
  muetze: { f: muetze, b: [-108, 108, 156, 294, -122, 136], g: 2.2, tol: 0.3, len: 60, ltol: 3, h: 1.8, hide: (x, y, z) => MK(x, y, z) + 1, hideE: 0.5 },
  kappe: { f: kappe, b: [-104, 104, 160, 282, -178, 136], g: 2.4, tol: 0.35, len: 70, ltol: 3, h: 2, hide: (x, y, z) => KK(x, y, z) + 1, hideE: 0.5 },
  brille: { f: brille, b: [-92, 92, 118, 172, -108, 44], g: 1.3, tol: 0.18, len: 60, ltol: 1.2, h: 1 }, glaeser: { f: glaeser, b: [-64, 64, 120, 168, -104, -74], g: 1.4, tol: 0.15, len: 60, ltol: 2, h: 1 },
  sonnen: { f: sonnen, b: [-92, 92, 112, 172, -108, 44], g: 1.4, tol: 0.18, len: 60, ltol: 1.2, h: 1 }, sonnenG: { f: sonnenG, b: [-66, 66, 114, 166, -104, -74], g: 1.4, tol: 0.15, len: 60, ltol: 2, h: 1 },
  guertel: { f: guertel, b: [-196, 196, 50, 108, -136, 140], g: 2.4, tol: 0.3, len: 80, ltol: 4, h: 1.8, hide: becken, hideE: 3 }, schnalle: { f: U(schnalle, dorn), b: [-34, 34, 54, 104, -144, -100], g: 1.4, tol: 0.2, len: 60, ltol: 3, h: 1.2 },
};
