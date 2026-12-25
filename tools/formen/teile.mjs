// Gemeinsame Bauteile für mehrere Waffen (wird von den Definitionsdateien eingebunden, erzeugt selbst keine Datei). Maße in mm, z ab Mündung.
import { ext, extz, rev, cylz, cylx, cyly, cone, box, planes, U, SU, D, I, grow, both, move, rotx, roty, rotz, fil, rrect, circ, curve, loop, clamp, mix, ss } from './sdf.mjs';
export const cut = (f, g) => I(0, f, g);
export const cm = (p) => p.map(([d, h, r]) => [d * 10, h * 10, r]);
/** n-fach um die z-Achse (Höhe cy) wiederholen: f wird für den Abschnitt um +x beschrieben */
export const radial = (n, f, off = 0, cy = 0) => (x, y, z) => { const a = Math.atan2(y - cy, x) - off, s = 2 * Math.PI / n, b = a - Math.round(a / s) * s, r = Math.hypot(x, y - cy); return f(r * Math.cos(b), r * Math.sin(b), z); };
/** n-fach längs z wiederholen (Abstand p ab z0) */
export const reihe = (n, z0, p, f) => (x, y, z) => { const q = clamp(Math.round((z - z0) / p), 0, n - 1); return f(x, y, z - q * p); };
/** Querschnitt an der x-Achse spiegeln: Punkte der rechten Hälfte von oben nach unten */
export const mir = (pts) => [...pts, ...pts.slice().reverse().map(([x, y, r]) => [-x, y, r])];

/** Streifen zwischen Vorder- und Rückkante eines gebogenen Magazins: a, b = Anteil quer, t0…t1 = Anteil längs */
export function streifen(A, B) {
  const L = (C) => { let l = 0; const s = [0]; for (let i = 1; i < C.length; i++) { l += Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]); s.push(l); } return s; }, sa = L(A), sb = L(B);
  const at = (C, s, t) => { const q = t * s[s.length - 1]; let i = 0; while (i < C.length - 2 && s[i + 1] < q) i++; const u = (q - s[i]) / Math.max(1e-6, s[i + 1] - s[i]); return [mix(C[i][0], C[i + 1][0], u), mix(C[i][1], C[i + 1][1], u)]; };
  return (a, b, t0, t1, n = 16) => { const P = [], Q = []; for (let i = 0; i <= n; i++) { const t = mix(t0, t1, i / n), p = at(A, sa, t), q = at(B, sb, t); P.push([mix(p[0], q[0], a), mix(p[1], q[1], a)]); Q.push([mix(p[0], q[0], b), mix(p[1], q[1], b)]); } return [...P, ...Q.reverse()]; };
}

// ================================================================== Rollenverschluss-Familie (Maschinenpistole, Kampfgewehr)
/** Blechgehäuse: oben rundes Rohr über dem Kasten, zwei Längssicken, Auswurffenster, Klauenaufnahmen, Punktschweißungen */
export function hkGehaeuse(o) {
  const { z0, z1, hw, bot, cy, r, sh } = o;
  let f = SU(5, cylz(r, z0, z1, { cy, r: 0.8 }), ext([[z0, bot, 1.2], [z0, sh], [z1, sh], [z1, bot, 1.2]], hw, 2.6));
  for (const [a, b, u, v] of o.sicken) f = D(1.3, f, both(ext(rrect(a, b, u, v, (v - u) / 2 - 0.1), 1.5, 0.6, { c: hw + 0.2 })));
  f = D(0.5, f, box(1.5, 40, o.port[2], o.port[3], o.port[0], o.port[1], 1.4));
  for (const z of o.klauen) f = D(0.5, f, both(box(hw - 3.2, hw + 4, sh - 2.5, sh + 1.6, z - 5, z + 5, 1)));
  f = SU(0.6, f, both(reihe(o.naht[1], o.naht[0], o.naht[2], (x, y, z) => Math.hypot((x - hw + 2.1) * 1.1, y - bot - 5, z - o.naht[0]) - 2.6)));
  return f;
}
/** Verschluss im Auswurffenster: Rundkörper mit Auszieherkralle */
export function hkVerschluss(o) { let f = cylz(o.r - 2.6, o.port[0] + 2, o.port[0] + 2 + o.len, { cy: o.cy, r: 1 }); f = D(0.3, f, box(5, 30, o.cy - 2.2, o.cy + 2.2, o.port[0] - 5, o.port[0] + 30, 0.5)); return SU(0.6, f, box(3, o.r - 3.6, o.cy - 1.8, o.cy + 1.8, o.port[0] + 2.4, o.port[0] + 28, 0.5)); }
/** Kornträger: Laufring, Kappe des Spannrohrs, schlanker Hals, Schutzring mit Korn (Spitze genau auf sy) */
export function hkKorn(o) {
  const { z0, z1, lr, ty, tr, sy, zh, ro, ri, dh } = o, m = (z0 + z1) / 2;
  let f = SU(4, cylz(lr, z0, z1, { r: 1.6 }), cylz(tr, z0 + 1, z1 + 1, { cy: ty, r: 3.2 }), ext([[z0 + 1.5, 0], [z0 + 2.5, ty], [z1 - 1, ty], [z1, 0]], Math.min(lr, tr) - 2.6, 2.4));
  f = SU(3.2, f, ext([[zh - dh / 2 + 0.2, ty], [zh - dh / 2 + 0.6, sy - ro + 2.4], [zh + dh / 2 - 0.6, sy - ro + 2.4], [z1 - 2, ty]], 5.6, 2));
  f = SU(2.6, f, cylz(ro, zh - dh / 2, zh + dh / 2, { cy: sy, r: 0.9 })); f = D(0.8, f, cylz(ri, zh - 20, zh + 20, { cy: sy, r: 0 }));
  f = SU(0.5, f, ext([[zh - 2.6, sy - ri - 2], [zh - 1.6, sy], [zh + 1.6, sy], [zh + 2.6, sy - ri - 2]], (z, y) => mix(1.9, 1.15, ss(sy - ri, sy - 2, y)), 0.25));
  return D(0.25, f, cylx(1.7, -30, -o.lr + 1.4, -2, m), cylx(1.7, o.lr - 1.4, 30, -2, m), cylx(2.4, -30, -tr + 1, ty, m + 2), cylx(2.4, tr - 1, 30, ty, m + 2));
}
/** Dioptervisier: geneigte Trommel mit Bohrungen zwischen zwei Schutzohren auf gewölbtem Sockel; Durchblick bei y = sy frei */
export function hkDiopter(o) {
  const { z, sy, top, hole } = o, dr = 11.4;
  let f = ext([[z - 20, top - 3], [z - 19, top + 1, 1.5], [z - 13, sy - 9.5, 2], [z + 13, sy - 9.5, 2], [z + 19, top + 1, 1.5], [z + 21, top - 3]], 12.6, 1.8);
  f = SU(1.8, f, both(ext([[z - 17, top - 3], [z - 13.5, sy - 1, 4], [z - 7, sy + 7.6, 4], [z + 6, sy + 7.6, 5], [z + 13, sy - 2, 4], [z + 17, top - 3]], 1.5, 0.7, { c: 14 })));
  return D(0.3, f, both(cylx(2.6, 13.6, 30, sy - 5, z)), cylx(2.1, 11, 30, top + 1.4, z + 13));
}
export function hkTrommel(o) {
  const { z, sy, hole } = o, dr = 11.2; let f = cyly(dr, sy - 9.2, sy + 6.4, 0, z, 0.9);
  f = D(0.5, f, cyly(8.4, sy - 6.6, sy + 30, 0, z, 0.6)); f = D(0.35, f, cylz(hole, z, z + 40, { cy: sy, r: 0 }), box(-7.6, 7.6, sy - hole - 1.2, sy + 30, z - 40, z, 2));
  f = D(0.35, f, ...[-1, 1].map((s) => cylx(2.6, s > 0 ? 4 : -30, s > 0 ? 30 : -4, sy, z)));
  return D(0.2, f, (x, y, zz) => { const a = Math.atan2(zz - z, x) * 24 / (2 * Math.PI), q = (a - Math.round(a)) * 2 * Math.PI * dr / 24; return Math.max(Math.hypot(q, Math.hypot(x, zz - z) - dr - 0.35) - 0.95, y - (sy - 6.4)); });
}
/** Spannhebel: Kniestück am Spannrohr mit gerändeltem Griff; Ursprung wie die Waffe, z = Drehpunkt */
export function hkHebel(o) {
  const { x, y, z, l } = o; let f = SU(1.6, ext([[z - l + 3, y - 3], [z - l + 3, y + 3.2, 2], [z - 4, y + 3.4, 2], [z + 5, y + 2.6, 2], [z + 5, y - 2.6, 2], [z - 4, y - 3.2, 2]], 2.4, 1, { c: x - 2 }), cone([x - 2, y, z - l + 4.5], [x - 15, y, z - l + 4.5], 4.6, 5.2));
  f = D(0.2, f, (a, b, c) => { const t = Math.atan2(b - y, c - (z - l + 4.5)) * 14 / (2 * Math.PI), q = (t - Math.round(t)) * 2 * Math.PI * 5 / 14; return Math.max(Math.hypot(q, Math.hypot(b - y, c - (z - l + 4.5)) - 5.6) - 0.75, a - (x - 7), (x - 17.5) - a); }); return f;
}
/** Griffstück: Kasten, Abzugsbügel und Pistolengriff aus einem Guss */
export function hkGriffstueck(o) {
  let f = ext(o.kasten, o.hw, 1.6, { fil: 2 });
  const gr = ext(o.griff, (z, y) => o.gw - 1.1 * ss(o.gy - 4, o.gy + 12, y) + 0.8 * ss(o.gy - 22, o.gy - 46, y), 9.5); f = SU(7, f, gr);
  f = SU(2.2, f, D(1.2, ext(o.buegel, 5.8, 1.6), ext(o.loch, 20, 0)));
  f = cut(f, (x, y, z) => y - o.top);
  f = D(0.5, f, ext(o.loch, 4, 0)); for (const [z, y] of o.bolzen) f = D(0.2, f, cylx(3.2, o.hw - 0.4, 40, y, z), cylx(3.2, -40, -o.hw + 0.4, y, z));
  return { f, narbe: I(0.25, grow(0.35, gr), o.feld) };
}
/** Sicherungshebel (Nabe und flacher Flügel), beidseitig */
export function hkSicherung(o) { const { z, y, hw } = o, a = o.a ?? 0.62; return both(SU(0.9, cylx(4.6, hw - 1, hw + 2.6, y, z, 0.8), rotx(ext([[z - 20, y - 2.4, 2.4], [z - 20, y + 2.4, 2.4], [z, y + 4], [z, y - 4]], 1.2, 0.8, { c: hw + 1.7 }), a, y, z))); }

// ================================================================== Gehäuse der Sturmgewehr-Familie (Maße des 5,56er-Gewehrs, nach „Colt M4A1 Carbine“ von 8sianDude, CC BY 4.0)
const inf = 60;
/** Oberteil: Verschlussbahn, Schienensockel, Auswurffenster, Hülsenabweiser, Schließhilfe */
export function arOberteil() {
const port = rrect(502, 568, -6.2, 11.6, 3.2);
let up = SU(3, cylz(14.7, 437, 612), ext([[441.5, -19.5], [441.5, -6], [618, -6], [618, -19.5]], 11.4, 0.5));      // Verschlussbahn (Rohr) über geraden Seiten
up = SU(2.2, up, extz([[-10.6, 4], [10.6, 4], [9.4, 24.2], [-9.4, 24.2]], 438.5, 618.5, 0.6));                        // Schienensockel
up = SU(4, up, I(0.8, cylz(16.2, 602, 631, { cy: 0.4 }), ext([[590, -19.5], [590, 30], [631, 30], [631, -19.5]], 99, 0)), ext([[603, -19.5], [603, -2], [631, -2], [631, -19.5]], 14.4, 1));   // Kragen hinten
up = SU(1, up, cylz(16.2, 437, 443.4));
up = SU(1.5, up, ext(circ(449, -13.5, 5.6), 12.1, 0.5));                                                              // Lager des Zerlegestifts
up = SU(1.2, up, box(-16.1, -8, 5.5, 14.5, 463, 489, 1.1));                                                           // Schmiedewulst links
up = SU(0.5, up, I(0.4, cylz(15.5, 480, 590, { r: 0 }), ext(rrect(498, 572.5, -9.6, 15, 5), 8, 0.3, { c: 16 })));       // erhabener Rahmen des Auswurffensters
up = SU(1.6, up, planes([[0, 0, -1, 14, 5, 572.5], [1, 0, -0.95, 21.5, 5, 577], [1, 0, 0.42, 21.5, 5, 581], [0.35, 1, 0, 18, 13.6, 580], [0.35, -1, 0, 18, -1.5, 580], [-1, 0, 0, 8, 5, 580], [0, 0, 1, 14, 5, 602]], 0.7));   // Hülsenabweiser (Keil)
up = SU(3, up, I(0.5, cone([14.6, 2.6, 577], [18.6, 2.6, 616], 6.3), box(0, 40, -20, 20, 560, 611.5, 0)));              // Gehäuse der Schließhilfe
up = D(0.5, up, ext(port, 20, 0, { c: 24.5 }));                                                                       // Auswurffenster (durch die Wand)
up = D(0.2, up, cylz(12.5, 486, 586, { r: 0 }), box(-6.8, 6.8, 16.4, 23, 590, 640, 0.3), cylz(4.8, 606, 640, { cx: 17.9, cy: 2.6, r: 0 }), box(-17, -15.4, 4, 16, 475.6, 476.4, 0));

  return up;
}
/** Unterteil mit Magazinschacht (bot(z) = Unterkante des Schachts), Bügel, Pufferturm */
export function arUnterteil(bot) {
let lo = ext([[512, -19.6], [512, -45.5, 2], [569, -46, 3], [578, -51.5, 5], [602, -50, 4], [610, -42, 8], [616, -31, 10], [624, -24, 4], [624, -19.6]], 11.4, 1.3);
const well = ext([[441, -19.6], [441, bot(441)], [516, bot(516)], [516, -19.6]], 13.3, 2.9);
lo = SU(2.2, lo, I(0.2, well, box(-inf, inf, -200, -19.6, 0, 900, 0)));
lo = SU(0.9, lo, ext([[439.9, bot(441) + 4.6], [439.9, bot(441) - 0.1], [517.1, bot(516) - 0.1], [517.1, bot(516) + 4.6]], 14.4, 1.2));   // Wulst am Schachtrand
const guard = D(0.9, ext([[513, -44], [513, -74.5, 4], [519, -78.8, 5], [567, -80.5, 7], [577, -73, 8], [582, -47]], 5.2, 1.1), ext([[521, -46], [519.5, -71.5, 5], [525, -75.3, 4], [563.5, -76.8, 6], [570.5, -70.5, 8], [573, -47]], 99, 0, { fil: 4 }));
lo = SU(2, lo, guard);
lo = SU(6, lo, cylz(17.6, 618, 632, { r: 0.8 }));                                                                      // Pufferturm
lo = SU(1.6, lo, ext(circ(449, -25.4, 5.2), 12.6, 0.6), ext(circ(613, -23.5, 5), 12.4, 0.6));                             // Augen der Zerlegestifte
// rechts: Schutzleiste um den Magazinhalter; links: Lager des Verschlussfangs, Mulde des Magazinhalter-Arms
lo = SU(0.8, lo, D(0.4, ext(rrect(505, 521.5, -42.5, -25, 3), 4.6, 0.6, { c: 11 }), ext(rrect(507.4, 519.1, -39.9, -27.4, 2), 40, 0)));
lo = SU(1, lo, ext(rrect(509.5, 522.5, -35.5, -29.5, 1), 3.4, 0.6, { c: -11 }));
lo = D(0.3, lo, I(0, ext(rrect(468, 498, -37, -29.6, 3.4), 99, 0), box(-99, -12.5, -99, 99, 0, 900, 0)), I(0, ext(circ(471.5, -33.2, 6.6), 99, 0), box(-99, -12.1, -99, 99, 0, 900, 0)));
lo = D(0.3, lo, cylx(5.2, -99, -10.9, -29.5, 589), cylx(4.4, 10.9, 99, -29.5, 589));
lo = D(0.5, lo, ext([[445.5, -95], [445.5, -24], [511.5, -24], [511.5, -95]], 11.5, 2.2), cylz(13, 605, 650, { r: 0 }), I(0, ext([[535, -60], [535, -40], [556, -40], [556, -60]], 4, 0), box(-99, 99, -99, 0, 0, 900, 0)));
lo = I(0, lo, (x, y, z) => Math.min(Math.max(y + 19.55, 612 - z) , y + 19.55 + 0 * z) < 0 || z > 616 ? -5 : y + 19.55);

  return lo;
}
/** Körper strecken: Punkt z1 entsteht aus z0 der Vorlage, dy hebt ihn an */
export const strecke = (f, sx, sy, sz, z0, z1, dy = 0) => { const m = Math.min(sx, sy, sz); return (x, y, z) => f(x / sx, (y - dy) / sy, (z - z1) / sz + z0) * m; };
/** Griff A2: ergonomischer Körper mit Fingerstütze und Fischhaut-Belag */
export function arGriff() {
const gripL = curve([[575, -47], [577.5, -60], [582.5, -73], [588.5, -85.5]], 6), gripN = [[589.3, -90.6, 2.5], [594.8, -93.6, 2.2], [597.5, -98.5, 5]], gripF = curve([[600.5, -106], [606, -123], [610.5, -141]], 6);
const gripR = curve([[667.5, -126.5], [659, -112], [647.5, -93], [636.5, -74], [626.5, -56], [616, -42.5], [606, -37.5]], 6);
const gripP = [...gripL, ...gripN, ...gripF, [613, -145.5, 3], [664, -133.5, 3], ...gripR];
const gw = (z, y) => 14.6 - 2.2 * ss(-75, -45, y) + 0.9 * ss(-128, -143, y);
let gr = ext(gripP, gw, (z, y) => mix(9.6, 7.4, ss(-120, -142, y)));
gr = D(0.5, gr, cyly(5.5, -160, -139, 0, 640));
const panel = ext([...curve([[592, -68], [603, -88], [613, -108], [621, -127]], 5), [649, -121.5], ...curve([[649, -120], [637.5, -101], [626, -82], [616.5, -66]], 5)], 99, 0, { fil: 3 });
const chk = I(0.35, grow(0.45, gr), panel);

  return { gr, chk };
}
