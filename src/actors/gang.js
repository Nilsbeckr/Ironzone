// Schrittzyklus nach Gangmessungen: Standphase mit am Boden abrollendem Fuß (Ferse → Sohle → Ballen), Schwungphase über Stützpunkte.
// Zielwerte fürs Knie (Beugung): Gehen – Aufsetzen 5–15°, Mitte des Stands 10–20°, Abstoß 35–45°, Schwung 60–65°.
//                               Laufen – Aufsetzen 15–25°, Mitte 40–45°, Abstoß 15–25°, Schwung 90–115°.
// Alle Bahnen laufen in Bewegungsrichtung. Rückwärts läuft derselbe Zyklus zeitlich rückwärts (so bewegen sich Menschen tatsächlich).
const klemm = (x, a, b) => (x < a ? a : x > b ? b : x), misch = (a, b, t) => a + (b - a) * t, weich = (a, b, x) => { const t = klemm((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const KNOECHEL = 0.058, BALLEN = 0.135, FERSE = 0.055;   // Höhe des Knöchels, Abstand zum Ballen und zur Ferse (m)
const T = [0, 0.15, 0.35, 0.55, 0.75, 0.9, 1];
//             Weg (0 = Abstoß, 1 = Aufsetzen)          Höhe über der Standhöhe (Anfang/Ende aus der Standphase)   Fußneigung (− = Spitze nach unten)
const GEHEN = { u: [0, 0.05, 0.29, 0.58, 0.86, 0.985, 1], y: [0, 0.150, 0.105, 0.052, 0.050, 0.030, 0], p: [0, -0.86, -0.45, -0.04, 0.22, 0.3, 0.28] };
const LAUFEN = { u: [0, -0.07, 0.12, 0.48, 0.90, 1.07, 1], y: [0, 0.27, 0.36, 0.30, 0.18, 0.075, 0], p: [0, -1.3, -1.25, -0.7, -0.2, 0.02, 0.1] };
const SPRINT = { u: [0, -0.1, 0.08, 0.46, 0.93, 1.1, 1], y: [0, 0.34, 0.50, 0.43, 0.26, 0.1, 0], p: [0, -1.4, -1.45, -0.85, -0.25, 0, 0.06] };
/** kubische Kurve durch die Stützpunkte (ungleich verteilt) */
function kurve(K, t) {
  let i = 0; while (i < T.length - 2 && t > T[i + 1]) i++; const n = T.length - 1, h = T[i + 1] - T[i], s = (t - T[i]) / h, m = (k) => (k <= 0 ? (K[1] - K[0]) / (T[1] - T[0]) : k >= n ? (K[n] - K[n - 1]) / (T[n] - T[n - 1]) : (K[k + 1] - K[k - 1]) / (T[k + 1] - T[k - 1]));
  const s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * K[i] + (s3 - 2 * s2 + s) * h * m(i) + (3 * s2 - 2 * s3) * K[i + 1] + (s3 - s2) * h * m(i + 1);
}
/** Schrittgrößen aus dem Tempo: f = Doppelschritte je Sekunde, D = Weg am Boden, duty = Anteil Stand, lauf/spr = 0…1 */
export function takt(sp, duck, out) {
  const lauf = weich(2.2, 3.1, sp), spr = weich(4.4, 6.2, sp);
  out.f = (sp < 2.3 ? 0.6 + 0.3 * sp : 1.29 + 0.07 * (sp - 2.3)) * (1 + 0.12 * duck); out.lauf = lauf; out.spr = spr;
  out.D = Math.min(misch(misch(0.9, 0.91, lauf), 0.66, duck), 0.66 * sp / out.f); out.duty = klemm(out.D * out.f / Math.max(sp, 0.05), 0.2, 0.66); out.D = out.duty * sp / out.f;
  out.vorn = misch(0.385, 0.33, lauf) * (out.D / misch(0.9, 0.94, lauf));   // Knöchel beim Aufsetzen vor der Hüfte
  return out;
}
/** Knöchel eines Beins: ph 0…1 (0 = Aufsetzen). Schreibt [Weg, Höhe über Boden, Neigung] */
export function fuss(ph, G, duck, heben, out) {
  const { lauf, spr, duty, D, vorn } = G, pAuf = misch(0.28, 0.1, lauf) * klemm(D / 0.5, 0, 1), pAb = -misch(0.92, 0.95, lauf) * klemm(D / 0.6, 0.25, 1);
  const stand = (t) => {   // Ballen bzw. Ferse bleibt am Boden stehen, der Knöchel dreht sich darum
    const roll = weich(misch(0.5, 0.42, lauf), 1.04, t), p = t < 0.16 ? pAuf * (1 - t / 0.16) : pAb * roll * roll * misch(1, 0.95, lauf) / 0.98, a = vorn - D * t;
    if (p >= 0) { out[0] = a - FERSE * (1 - Math.cos(p)) - KNOECHEL * Math.sin(p) * 0.5; out[1] = KNOECHEL * Math.cos(p) + FERSE * Math.sin(p); } else { out[0] = a + BALLEN * (1 - Math.cos(p)) - KNOECHEL * Math.sin(p); out[1] = KNOECHEL * Math.cos(p) - BALLEN * Math.sin(p); }
    out[2] = p; return out;
  };
  if (ph < duty) return stand(ph / duty);
  const t = (ph - duty) / (1 - duty); stand(1); const x0 = out[0], y0 = out[1], p0 = out[2]; stand(0); const x1 = out[0], y1 = out[1], p1 = out[2];
  const w = (k) => misch(misch(kurveMit(GEHEN[k], t, k), kurveMit(LAUFEN[k], t, k), lauf), kurveMit(SPRINT[k], t, k), spr);
  function kurveMit(K, t, k) { _k[0] = k === 'u' ? 0 : k === 'y' ? y0 - KNOECHEL : p0; for (let i = 1; i < 6; i++) _k[i] = k === 'y' ? K[i] * heben : K[i]; _k[6] = k === 'u' ? 1 : k === 'y' ? y1 - KNOECHEL : p1; return kurve(_k, t); }
  out[0] = x0 + (x1 - x0) * w('u'); out[1] = KNOECHEL + Math.max(0, w('y')) * (1 - duck * 0.25); out[2] = w('p') * (1 - duck * 0.2); return out;
}
const _k = new Float64Array(7);
/** Höhe des Beckens gegenüber der Standhöhe: Gehen – oben über dem Standbein; Laufen – unten über dem Standbein, oben im Flug */
export function wippen(g, G) { const c = Math.cos(Math.PI * 4 * (g - G.duty * 0.5)), k = klemm(G.D / 0.9, 0, 1); return misch(misch(0.027, -0.027, G.lauf), -0.03, G.spr) * c * k + misch(misch(0.013, -0.006, G.lauf), -0.004, G.spr); }
