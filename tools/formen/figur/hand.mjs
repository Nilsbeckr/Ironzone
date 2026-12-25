// Hände im Einsatzhandschuh. Die Knochenlage kommt aus src/actors/griff.js (dieselbe Rechnung wie im Spiel), darum herum wird die Hand anatomisch aufgebaut:
// Mittelhand mit Knöchelbogen, Daumen- und Kleinfingerballen, Schwimmhaut zum Daumen, Finger mit Polstern zwischen den Beugefalten; darauf der Handschuh mit
// Knöchel- und Fingerprotektoren (Gummi), Strickbündchen und Klettriegel. Achse des umgriffenen Zylinders = y, Handfläche auf der +x-Seite, mm. m.w = Handgelenk
import { U, SU, D, cone, clamp, ss, mix } from '../sdf.mjs';
import { relief, auf, noise } from '../stoff.mjs';
import { griff, neu, FINGER, DAUMEN, GRUND } from '../../../src/actors/griff.js';
const { abs, max, min, sqrt, hypot, sin, exp, PI } = Math;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], len = (a) => hypot(...a), nor = (a) => mul(a, 1 / (len(a) || 1)), lerp = (a, b, t) => add(mul(a, 1 - t), b, t), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mm = (p) => mul(p, 1000);
/** Koordinaten eines Glieds: s längs, u quer (zum Zeigefinger), w nach außen (Streckseite) */
function glied(A, B) { const e = nor(sub(B, A)), lt = nor(sub([0, 1, 0], mul(e, e[1]))); let dn = kreuz(e, lt); const M = lerp(A, B, 0.5); if (dn[0] * M[0] + dn[2] * M[2] < 0) dn = mul(dn, -1); return { A, B, e, lt, dn, L: len(sub(B, A)) }; }
const lok = (g, x, y, z) => { const a = x - g.A[0], b = y - g.A[1], c = z - g.A[2]; return [a * g.e[0] + b * g.e[1] + c * g.e[2], a * g.lt[0] + b * g.lt[1] + c * g.lt[2], a * g.dn[0] + b * g.dn[1] + c * g.dn[2]]; };
const rbox = (u, v, hu, hv, r) => { const a = abs(u) - hu + r, b = abs(v) - hv + r; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - r; };

export function hand(r, o, fein = false) {
  const H = griff(neu(), r, o), F = H.F.map((P) => P.map(mm)), T = H.T.map(mm), W = mm(H.W), fwd = H.fwd, up = H.up, aus = mul(H.nor, -1), pal = H.nor, R = r * 1000, tf = (o.tief ?? 0) * 1000;
  const pt = (a, y, n) => add(add(add(W, fwd, a), up, y), aus, n);   // Punkt der Mittelhand: a mm vor dem Handgelenk, y zum Zeigefinger, n zum Handrücken
  // ---- Finger: Knochenkette mit Polstern auf der Beugeseite und kräftigen Gelenken
  const kette = (P, q, dau) => {
    const S = [0, 1, 2].map((j) => glied(P[j], P[j + 1])), teile = [];
    const R3 = dau ? [q[0] * 0.98, q[1], q[2] * 1.02, q[2] * 0.86] : [q * 1.0, q * 0.99, q * 0.95, q * 0.82], Q = (j) => (dau ? q[j] : q);
    S.forEach((g, j) => { const e = j === 2 ? add(g.B, g.e, -R3[3] * 0.55) : g.B; teile.push(cone(g.A, e, R3[j], R3[j + 1]));
      if (dau && j === 0) return; const a = lerp(g.A, e, j === 2 ? 0.42 : 0.38), b = lerp(g.A, e, j === 2 ? 0.86 : 0.66), k = Q(j) * (j === 2 ? 0.88 : 0.86); teile.push(cone(add(a, g.dn, -Q(j) * 0.2), add(b, g.dn, -Q(j) * 0.2), k, k * 0.96)); });
    for (const j of [1, 2]) teile.push(cone(add(P[j], add(S[j - 1].dn, S[j].dn), Q(j) * 0.07), add(P[j], add(S[j - 1].dn, S[j].dn), Q(j) * 0.08), R3[j] * 0.99, R3[j] * 0.98));   // Gelenkkuppe
    const f = SU(3, ...teile), kn = [1, 2].map((j) => ({ P: P[j], e: nor(add(S[j - 1].e, S[j].e)), dn: nor(add(S[j - 1].dn, S[j].dn)) }));
    // Beugefalten innen (Rille), Stauchfalten außen über dem Gelenk; Naht um die Fingerkuppe
    return { S, f: relief(f, (x, y, z) => { let h = 0; for (const k of kn) { const a = x - k.P[0], b = y - k.P[1], c = z - k.P[2], s = a * k.e[0] + b * k.e[1] + c * k.e[2]; if (abs(s) > 12) continue; const w = a * k.dn[0] + b * k.dn[1] + c * k.dn[2]; h -= 1.2 * ss(2.2, 0.3, abs(s)) * ss(1, -4, w); h += 0.42 * sin(s * 1.75 + noise(x * 0.13, y * 0.13, z * 0.13) * 1.6) * ss(9, 4, abs(s)) * ss(0.5, 5, w); } return h; }, 2.4) };
  };
  const fi = F.map((P, i) => kette(P, FINGER[i].q * 1000)), da = kette(T, DAUMEN.q.map((q) => q * 1000), true), finger = U(...fi.map((k) => k.f));
  // ---- Mittelhand: vier Strahlen zum Handgelenk, Ballen, Schwimmhaut
  const yw = [13, 5.5, -3.5, -11.5], C = yw.map((y, i) => pt(6, y, [0, 1.5, 1, -1][i])), strahl = SU(9, ...F.map((P, i) => cone(P[0], C[i], [11.4, 11.8, 11.4, 10.6][i], 13.2)));
  const gelenk = SU(5, cone(pt(12, 9, 0), pt(-46, 9, 0), 15, 16.5), cone(pt(12, -9, 0), pt(-46, -9, 0), 14.5, 16.5));
  const daumenb = cone(lerp(T[0], T[1], -0.1), lerp(T[0], T[1], 0.62), 15.5, 13.6), klein = cone(pt(16, -19, -4), pt(52, -25, -3), 11.5, 10.2), polster = cone(add(F[1][0], pal, 3.4), add(F[3][0], pal, 2.4), 9.6, 9);
  const haut = cone(lerp(F[0][0], C[0], 0.4), lerp(T[0], T[1], 0.72), 9.6, 9.4);
  let koerper = SU(7, SU(11, strahl, daumenb, haut), klein, gelenk); koerper = SU(3, koerper, polster); koerper = SU(6, koerper, da.f);
  let alles = SU(3.2, koerper, finger);
  if (!fein) { const ex = max(0, -tf), ez = max(0, tf), fr = R - ex; alles = D(3, alles, (x, y, z) => hypot(max(abs(x) - ex, 0), max(abs(z) - ez, 0)) - fr + 0.4); }   // feste Griffhaltungen: die Hand gibt am Griff nach
  // ---- Bündchen: Strick mit Rippen, darüber der Klettriegel
  const L = (x, y, z) => (x - W[0]) * fwd[0] + (y - W[1]) * fwd[1] + (z - W[2]) * fwd[2], Yw = (x, y, z) => (x - W[0]) * up[0] + (y - W[1]) * up[1] + (z - W[2]) * up[2], Nw = (x, y, z) => (x - W[0]) * aus[0] + (y - W[1]) * aus[1] + (z - W[2]) * aus[2];
  const stulpe = relief((x, y, z) => { const l = L(x, y, z); return max(gelenk(x, y, z) - 2.2, l - 4, -l - 40); }, (x, y, z) => { const l = L(x, y, z); return 0.55 * sin(l * 1.9) * ss(-26, -29, l) + 1.1 * ss(-35.5, -37, l) - 0.7 * noise(x * 0.09, y * 0.09, z * 0.09) * ss(-30, -10, l); }, 3);
  const glove = relief(SU(4, alles, stulpe), (x, y, z) => 0.45 * noise(x * 0.11, y * 0.11, z * 0.11) + 0.2 * noise(x * 0.31, y * 0.31, z * 0.31), 1.5);
  // ---- Gummi: Knöchelkappen, Fingerrücken, Daumenrücken; Klettriegel am Handgelenk
  const kappen = F.map((P, i) => auf(koerper, (x, y, z) => { const a = L(x, y, z) - L(...P[0]), b = Yw(x, y, z) - Yw(...P[0]); return 3.4 - 0.022 * (a * a + b * b); }, (x, y, z) => max(rbox(L(x, y, z) - L(...P[0]) + 3, Yw(x, y, z) - Yw(...P[0]), 11.5, [9.6, 9.3, 8.8, 8.8][i], 5), 4 - Nw(x, y, z) + Nw(...P[0])), 1.6));
  const streifen = (k, i, j, a, b, hw, t) => { const g = k.S[j]; return auf(k.f, t, (x, y, z) => { const [s, u, w] = lok(g, x, y, z), m = (a + b) / 2 * g.L; return max(rbox(s - m, u, (b - a) / 2 * g.L, hw, 2.6), 1.5 - w); }, 0.8); };
  const riegel = (x, y, z) => { const l = L(x, y, z), d = gelenk(x, y, z) - 2.2 - (1.7 + 0.9 * ss(-4, -2, Yw(x, y, z)) * ss(0, 4, Nw(x, y, z))); return max(d, abs(l + 13) - 9.5, -(d + 5)); };
  const schutz = U(...kappen, ...fi.flatMap((k, i) => [streifen(k, i, 0, 0.36, 0.82, [5.6, 5.8, 5.4, 4.8][i], 1.7), streifen(k, i, 1, 0.2, 0.74, [4.9, 5.1, 4.7, 4.1][i], 1.3)]), streifen(da, 4, 1, 0.12, 0.72, 6.6, 1.7), riegel);
  // ---- bloße Hand (Zivilfiguren): Haut mit Sehnen, Knöcheln und Adern statt Handschuh, dazu Fingernägel
  const sehne = (x, y, z) => { const l = L(x, y, z), n = Nw(x, y, z); if (n < 2 || l < 8) return 0; let h = 0; F.forEach((P, i) => { const a = L(...P[0]), t = (l - 8) / (a - 8); if (t < 1.25) { const u = Yw(x, y, z) - (yw[i] + (Yw(...P[0]) - yw[i]) * min(1, t)); h += 0.75 * exp(-((u / 1.7) ** 2)) * ss(0, 0.25, t) * ss(1.25, 0.95, t) + 1.1 * exp(-((u / 4.6) ** 2) - (((l - a) / 5) ** 2)); } }); return h * ss(2, 7, n); };
  const ader = (x, y, z) => { const n = Nw(x, y, z), l = L(x, y, z); if (n < 3) return 0; const v = noise(x * 0.055 + 3, y * 0.075, z * 0.055), r = max(0, 1 - abs(v) * 9); return 0.5 * r * r * ss(3, 8, n) * ss(75, 40, l); };
  const bloss = relief(alles, (x, y, z) => sehne(x, y, z) + ader(x, y, z) + 0.18 * noise(x * 0.4, y * 0.4, z * 0.4), 2.5);
  const nagel = (k, r) => { const g = k.S[2]; return auf(k.f, 0.5, (x, y, z) => { const [s, u, w] = lok(g, x, y, z); return max(rbox(s - g.L * 0.76, u, g.L * 0.25, r, 2.4), 1.2 - w); }, 0.35); };
  const naegel = U(...fi.map((k, i) => nagel(k, [4.7, 4.9, 4.6, 3.9][i])), nagel(da, 6));
  return { f: glove, s: schutz, h: bloss, n: naegel, W };
}
// Feste Haltungen für Soldaten und Ragdolls: Schießhand am Griff (Finger am Abzug), Kurzwaffe, Stützhand unter dem Handschutz, Senkrechtgriff, um die Schießhand, Faust (Messer), entspannt.
// Die Werte müssen zu FEST in src/actors/hands.js passen.
import { FEST } from '../../../src/actors/griffe.js';
const out = {};
for (const [n, [r, o]] of Object.entries(FEST)) { const h = hand(r, o), b = [-85, 85, -75, 118, -130, 130]; out[n] = { f: h.f, b, g: 2, tol: 0.4, len: 50, ltol: 2.4, h: 1.6, m: { w: h.W.map((v) => +v.toFixed(2)), r } }; out[n + 'S'] = { f: h.s, b, g: 1.8, tol: 0.35, len: 45, ltol: 3, h: 1.2, hide: h.f, hideE: 0.6 };
  out[n + 'H'] = { f: h.h, b, g: 1.9, tol: 0.3, len: 45, ltol: 2.2, h: 1.6 }; out[n + 'N'] = { f: h.n, b, g: 1.1, tol: 0.15, len: 30, ltol: 3, h: 1, hide: h.h, hideE: 0.2 }; }
// Bewegliche Hand für die Ego-Ansicht in halb offener Grundhaltung (GRUND); hands.js legt sie per Skelett um den Griff
{ const h = hand(...GRUND, true), b = [-85, 85, -75, 118, -130, 130];
  out.ego = { f: h.f, b, g: 1.1, tol: 0.07, len: 7, ltol: 1.5, h: 1.2 }; out.egoS = { f: h.s, b, g: 1.0, tol: 0.06, len: 9, ltol: 2, h: 1, hide: h.f, hideE: 0.8 }; }
export default out;
