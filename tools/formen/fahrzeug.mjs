// Autos aus einem Guss (cm): Unterbau aus Seitenprofil × Breitenverlauf, Dachaufbau mit nach innen geneigten Scheiben, ausgehöhlter Innenraum,
// ausgeschnittene Fenster und Radhäuser; Stoßfänger, Leisten und Leuchten folgen der Karosserie (auf), Fugen und Dichtungen sind Bänder (leisten.mjs).
// x rechts, y hoch, z nach vorn, Boden y = 0
import { U, SU, D, I, ext, extz, box, both, cylx, cyly, cylz, cone, rev, body, fil, poly, clamp, ss, mix, move, rotx, planes, norm } from './sdf.mjs';
import { auf, und, noise, relief } from './stoff.mjs';
import { baender } from './leisten.mjs';
const { abs, max, min, sqrt, cos, sin, atan2, PI } = Math;
const ln = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** Streifen der Dicke d um die Strecke a–b in der Seitenansicht (Öffnung für Front- und Heckscheibe) */
const streifen = (a, b, t0, t1, d) => { const p = ln(a, b, t0), q = ln(a, b, t1), l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [-(q[1] - p[1]) / l * d, (q[0] - p[0]) / l * d]; return [[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]]; };
export function auto(P) {
  const { AV, AH, RW, WY, unten, W, dach, Wd, fs, rs, seiten, tueren } = P, zc = P.zc ?? -20;
  const lower = ext(unten, W, P.rk ?? 8, { fil: P.fu ?? 6 }), ober = ext(dach, Wd, P.rd ?? 8, { fil: P.fd ?? 7 }), roh = SU(P.kante ?? 3, lower, ober);
  // Radhäuser mit umgelegter Kante
  const RR = RW + 5.5, rad = (r) => (x, y, z) => min(Math.hypot(y - WY, z - AV), Math.hypot(y - WY, z - AH)) - r, seite = (x) => 54 - abs(x);
  const kragen = und(rad(RR + 3.2), (x, y, z) => -rad(RR + 0.4)(x, y, z), (x, y) => P.boden + 2 - y, (x) => 70 - abs(x));
  // Innenraum: Dachaufbau minus Blechstärke, darunter eine Wanne
  const hohl = SU(5, (x, y, z) => ober(x, y, z) + (P.wand ?? 4.6), box(-W(0, 60) + 10, W(0, 60) - 10, P.boden + 10, P.guertel + 3, P.kz0, P.kz1, 8));
  // Öffnungen
  const wsH = (z, y) => Wd(z, y) - (P.as ?? 7), wind = fs && ext(streifen(fs[0], fs[1], fs[2] ?? 0.08, fs[3] ?? 0.92, 15), wsH, 5, { fil: 5 }), heck = rs && ext(streifen(rs[0], rs[1], rs[2] ?? 0.1, rs[3] ?? 0.9, 15), (z, y) => Wd(z, y) - (P.hs ?? 9), 5, { fil: 5 });
  const fenster = seiten.map((s) => { const p = poly(fil(s.p, s.r ?? 4)); return (x, y, z) => max(p(z, y), 40 - abs(x)); });
  let k = SU(0.6, roh, relief(auf(roh, 1.1, kragen, 1), () => 0)); k = D(1, k, und(rad(RR), seite)); k = D(1.2, k, hohl); for (const o of [wind, heck, ...fenster]) if (o) k = D(0.8, k, o);
  if (P.schnitt) k = P.schnitt(k, roh); // Aussparungen für Grill, Leuchten, Kennzeichen
  const aussen = P.schnitt ? P.schnitt(roh, roh) : roh, F = {};
  const L = 262, bb = P.box, voll = { b: bb, g: P.g ?? 1.7, tol: 0.09, len: 60, ltol: 1.3, h: 1.4 };
  F.karosse = { ...voll, f: k };
  // Radhausschalen und Unterboden (schwarz)
  F.unterboden = { f: U(und(rad(RR + 0.2), (x, y, z) => -rad(RR - 2.4)(x, y, z), (x, y) => WY - 12 - y, (x) => 52 - abs(x), (x, y, z) => abs(x) - W(z, 50) + 3), und(rad(RR), (x) => 50 - abs(x), (x) => abs(x) - 53), box(-66, 66, P.boden - 5, P.boden + 3, AH + RR, AV - RR, 3), box(-48, 48, P.boden - 2, P.boden + 8, bb[4] + 12, AH - RR - 2, 3), box(-48, 48, P.boden - 2, P.boden + 8, AV + RR + 2, bb[5] - 14, 3), cylz(3, bb[4] + 6, AV - 30, { cx: -34, cy: P.boden - 5, r: 0.6 }), cylz(8, AH - RR - 30, AH - RR + 4, { cx: -34, cy: P.boden - 3, r: 3 }), cylx(4, -52, 52, WY, AH, 1), cylx(3.4, -52, 52, WY, AV, 1), cylz(11, AH - 11, AH + 11, { cy: WY, r: 6 })), b: [-90, 90, P.boden - 14, WY + RR + 3, bb[4], bb[5]], g: 2.4, tol: 0.4, len: 80, ltol: 3, h: 2 };
  // Fugen: Türen, Haube, Kofferraum; Dichtungen um die Scheiben
  const fugen = [...tueren.map((p) => ({ p: fil(p, 5), zu: true })), ...(P.fugen || [])];
  F.fugen = { netz: baender(aussen, fugen, { w: 0.75, lift: 0.17 }), netzL: baender(aussen, fugen, { w: 1.1, lift: 0.3, st: 22 }) };
  const dicht = seiten.map((s) => ({ p: fil(s.p, s.r ?? 4), zu: true, w: 2.6, rund: true, lift: 0.35 })); F.dichtung = { netz: baender(roh, dicht, { st: 7 }), netzL: baender(roh, dicht, { st: 30, lift: 0.5 }) };
  // Scheiben (m): Eckpunkte knapp innerhalb der Öffnung
  const scheiben = []; const X = (z, y) => { let a = 120, b = 0; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (roh(m, y, z) > 0) a = m; else b = m; } return a; };
  const quer = (s, art, e) => { const [a, b, t0, t1] = [s[0], s[1], s[2] ?? (art ? 0.1 : 0.08), s[3] ?? (art ? 0.9 : 0.92)], d = 1.4, l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], sg = n[1] > 0 ? 1 : -1, off = -1.6 * sg, u = ln(a, b, t0 - d / l), o = ln(a, b, t1 + d / l), pt = (p, s2) => [s2 * (Wd(p[0], p[1]) - e + 1.2), p[1] + n[1] * off, p[0] + n[0] * off]; return [pt(u, -1), pt(u, 1), pt(o, 1), pt(o, -1)]; };
  if (fs) scheiben.push({ t: 'front', p: quer(fs, 0, P.as ?? 7) }); if (rs) scheiben.push({ t: 'heck', p: quer(rs, 1, P.hs ?? 9) });
  for (const s of seiten) { const c = s.p.reduce((a, q) => [a[0] + q[0] / s.p.length, a[1] + q[1] / s.p.length], [0, 0]), g = s.p.map((q) => { const l = Math.hypot(q[0] - c[0], q[1] - c[1]); return [q[0] + (q[0] - c[0]) / l * 1.6, q[1] + (q[1] - c[1]) / l * 1.6]; });
    const A = g.map((q) => [X(q[0], q[1]) - 1.7, q[1], q[0]]), e = [[0, 0, 0], [0, 0, 0]]; let sx = 0, sy = 0, sxy = 0, syy = 0; for (const q of A) { sx += q[0]; sy += q[1]; sxy += q[0] * q[1]; syy += q[1] * q[1]; } const n = A.length, m = (n * sxy - sx * sy) / (n * syy - sy * sy), t = (sx - m * sy) / n;   // ebene Scheibe: Neigung als Ausgleichsgerade über die Höhe
    for (const v of [1, -1]) scheiben.push({ t: 'seite', p: A.map((q) => [v * (t + m * q[1]), q[1], q[2]]) }); }
  F.karosse.m = { scheiben: scheiben.map((s) => ({ t: s.t, p: s.p.map((q) => q.map((v) => +(v / 100).toFixed(4))) })), rad: { v: AV / 100, h: AH / 100, x: (P.spur ?? 75.5) / 100, y: WY / 100 }, sitz: P.sitz };
  return { F, roh, lower, ober, aussen, k, rad, RR };
}
/** Reifen und Felge, Achse = z, Außenseite +z. R = Radius, b = Breite, f = Felgenradius */
export function radsatz(R, b, f, o = {}) {
  const h = b / 2, prof = rev([[f - 1.4, -h + 1.2, 0.6], [f + 1, -h + 0.2, 0.8], [(R + f) / 2, -h - 0.7, 3], [R - 2.2, -h + 0.7, 2], [R, -h + 2.6, 1.2], [R, h - 2.6, 1.2], [R - 2.2, h - 0.7, 2], [(R + f) / 2, h + 0.7, 3], [f + 1, h - 0.2, 0.8], [f - 1.4, h - 1.2, 0.6]], { fil: 1 }), N = o.n ?? 44;
  const reifen = (x, y, z) => { const d = prof(x, y, z); if (d > 2 || d < -2) return d; const r = Math.hypot(x, y), a = atan2(y, x) / (2 * PI) * N, q = a - Math.floor(a), zq = abs(z), tief = r > R - 1.1; if (!tief) return d + (r > f + 1.5 && r < R - 3 ? 0.12 * ss(0.35, 0.15, abs(r - (f + 3))) : 0);
    const s = Math.min(abs(zq - h * 0.34) - 0.42, zq > h * 0.36 ? abs(((a + z * 0.12) % 1 + 1) % 1 - 0.5) * 2 * PI * R / N - 0.42 : o.grob ? abs(((a * 1 + 0.5 - z * 0.12) % 1 + 1) % 1 - 0.5) * 2 * PI * R / N - 0.42 : 9); return max(d, min(0.8, -s) ); };
  const t = o.tief ?? 3.2, schuessel = rev([[0, h - t - 3.2], [6.4, h - t - 3.2, 1], [7, h - t - 1.2, 0.8], [f - 6, h - t - 2.4, 2], [f - 2.6, h - t + 0.6, 1.4], [f - 1.2, h - 0.9, 0.6], [f + 0.5, h - 0.3, 0.4], [f + 0.5, h - 1.4, 0.4], [f - 0.6, h - 2.4, 0.5], [f - 1.6, -h + 2, 1], [f - 3, -h + 2], [f - 3.6, h - t - 2.6, 1], [f - 6.5, h - t - 4.4, 1], [0, h - t - 4.4]]);
  const NL = o.loecher ?? 8, felge = D(0.4, schuessel, (x, y, z) => { const a = atan2(y, x), q = 2 * PI / NL, w = a - Math.round(a / q) * q, r = Math.hypot(x, y); return Math.hypot(r * sin(w) / (o.lang ?? 1.5), (r * cos(w) - (f * 0.66)) / 1) - (o.lr ?? 1.9); });
  const muttern = (x, y, z) => { let d = Math.max(Math.hypot(x, y) - 4.2, abs(z - (h - t - 1.6)) - 1.9) ; for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI + 0.3; d = min(d, max(Math.hypot(x - cos(a) * 6.2 * 0.86, y - sin(a) * 6.2 * 0.86) - 0.95, abs(z - (h - t - 2.2)) - 1.5)); } return d; };
  const B = [-R - 1, R + 1, -R - 1, R + 1, -h - 1.5, h + 1.5];
  return { reifen: { f: reifen, b: B, g: 0.95, tol: 0.15, len: 16, ltol: 1.1, h: 0.6 }, felge: { f: felge, b: [-f - 1.5, f + 1.5, -f - 1.5, f + 1.5, -h, h + 0.6], g: 0.8, tol: 0.06, len: 16, ltol: 0.8, h: 0.6 }, muttern: { f: muttern, b: [-9, 9, -9, 9, h - t - 5, h - t + 1.6], g: 0.45, tol: 0.04, len: 8, ltol: 0.5, h: 0.4 } };
}
/** Vordersitz (Sitzfläche mit Wangen, Lehne, Kopfstütze) um x = 0, Sitzkante vorn bei z = 0, Boden der Sitzfläche y = 0 */
export function sitz(o = {}) {
  const w = o.w ?? 24, n = (f) => relief(f, (x, y, z) => 0.5 * noise(x * 0.09, y * 0.09, z * 0.09), 1);
  const naht = (x) => min(abs(abs(x) - (w - 7)), 4), fl = SU(3, box(-w, w, 0, 12, -48, 0, 5), both(box(w - 8, w, 4, 16, -46, -4, 4)));
  const le = rotx(SU(3, box(-w, w, 4, 62, -58, -48, 5), both(box(w - 7, w, 10, 50, -54, -43, 4))), -0.2, 6, -50), ks = rotx(U(box(-12, 12, 66, 82, -58, -49, 4), cyly(0.7, 58, 70, -6, -53.5), cyly(0.7, 58, 70, 6, -53.5)), -0.2, 6, -50);
  return n(D(0.8, U(fl, le, ks), (x, y, z) => max(naht(x) - 0.25, -1)));
}
/** Griffmulde: flache Schale (Halbachsen a, b, Tiefe t) auf der Karosserie, Liste [[z, y], …] */
export const mulden = (k, roh, L, a = 9.5, b = 3.6, t = 1.7) => D(0.6, k, (x, y, z) => { let d = 99; for (const [z0, y0] of L) d = min(d, (sqrt(((z - z0) / a) ** 2 + ((y - y0) / b) ** 2 + (roh(x, y, z) / t) ** 2) - 1) * t * 1.4); return max(d, 40 - abs(x)); });
export const lenkrad = (cx, y, z, a, R = 18.5) => { const c = cos(a), s = sin(a); return (px, py, pz) => { const x = px - cx, dy = py - y, dz = pz - z, v = dy * c - dz * s, w = dy * s + dz * c, r = Math.hypot(x, v), t = Math.hypot(r - R, w) - 1.55, sp = max(min(max(abs(v) - 2, abs(x) - R), max(abs(x) - 2.2, v, -v - R)), abs(w + 0.6) - 1), nab = max(r - 6.5, abs(w + 0.6) - 2.6), st = max(r - 3, abs(w - 14) - 14); return min(t, sp, nab, st); }; };
