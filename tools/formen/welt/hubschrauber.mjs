// Mittlerer Transporthubschrauber (eigener Entwurf, cm): Rumpf mit offenen Schiebetüren, Kabine mit Sitzreihen, zwei Triebwerke auf dem Dach,
// Heckausleger mit Seitenflosse, starres Fahrwerk. x rechts, y hoch, z nach HINTEN (Nase bei −z), Boden y = 0. Rotoren sind eigene Teile um ihren Nullpunkt.
import { U, SU, D, I, ext, extz, box, both, cylx, cyly, cylz, cone, rev, poly, rrect, fil, move, rotx, roty, rotz, grow, clamp, ss, mix, circ } from '../sdf.mjs';
import { auf, und, noise, relief } from '../stoff.mjs';
import { baender } from '../leisten.mjs';
const { abs, max, min, sqrt, cos, sin, atan2, PI, hypot } = Math;
// ---- Rumpf: Querschnitte (Überellipse) entlang z, dazwischen weich verbunden. [z, Mitte y, halbe Breite, halbe Höhe, Eckigkeit]
const S = [[-402, 118, 4, 5, 2], [-396, 119, 28, 24, 2.1], [-376, 121, 52, 41, 2.3], [-340, 126, 76, 54, 2.6], [-290, 136, 95, 66, 3], [-236, 149, 107, 82, 3.6], [-180, 155, 111, 91, 4.4], [-120, 156, 112, 93, 5], [150, 156, 112, 93, 5], [205, 161, 108, 88, 4.4], [262, 175, 88, 72, 3.6], [330, 192, 60, 52, 3], [410, 203, 40, 37, 2.6], [560, 213, 30, 29, 2.3], [760, 224, 23, 23, 2.1], [900, 232, 18, 18, 2], [930, 234, 6, 6, 2]];
const an = (z) => { let i = 0; while (i < S.length - 2 && z > S[i + 1][0]) i++; const a = S[i], b = S[i + 1], t = clamp((z - a[0]) / (b[0] - a[0])), p = S[max(0, i - 1)], n = S[min(S.length - 1, i + 2)], h = b[0] - a[0], o = [];
  for (let k = 1; k < 5; k++) { const m0 = (b[k] - p[k]) / ((b[0] - p[0]) || 1) * h, m1 = (n[k] - a[k]) / ((n[0] - a[0]) || 1) * h, mono = (b[k] - a[k]) === 0 ? 0 : 1, t2 = t * t, t3 = t2 * t; o.push((2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 * mono + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * m1 * mono); } return o; };
const rumpfF = (d = 0) => (x, y, z) => { const [cy, w, h, e] = an(z), W = max(1, w + d), H = max(1, h + d), ax = abs(x) / W, ay = abs(y - cy) / H, q = max(1e-4, ax ** e + ay ** e), r = q ** (1 / e), g = sqrt((ax ** (e - 1) / W) ** 2 + (ay ** (e - 1) / H) ** 2) / (q ** (1 - 1 / e)) || 1 / min(W, H); return max((r - 1) / max(g, 1 / max(W, H)) * 0.92, -402 - d - z, z - 930 - d); };
const roh = rumpfF(0), kabine = (x, y, z) => max(rumpfF(-7)(x, y, z), 68 - y, -330 - z, z - 178);
// ---- Öffnungen
const TUER = [[-72, 74], [-72, 214], [104, 214], [104, 74]], tuer = (() => { const p = poly(fil(TUER, 9)); return (x, y, z) => max(p(z, y), 60 - abs(x)); })();
const COCKT = [[-252, 128], [-262, 186], [-232, 214], [-170, 216], [-160, 128]], cock = (() => { const p = poly(fil(COCKT, 10)); return (x, y, z) => max(p(z, y), 46 - abs(x)); })();
const SCHEIBE = fil([[6, 152], [6, 216], [50, 216], [70, 196], [80, 168], [64, 152], [34, 146]], 5), KINNP = fil([[24, 82], [28, 101], [60, 109], [80, 104], [76, 88], [58, 78]], 6);   // in der Vorderansicht
const vorn = (L, z0) => { const p = poly(L); return (x, y, z) => max(p(abs(x), y), z - z0); }, front = vorn(SCHEIBE, -255), KINN = vorn(KINNP, -285);
const FENSTER = [130, 170].map((z) => { const p = poly(rrect(z - 13, z + 13, 146, 194, 7)); return (x, y, zz) => max(p(zz, y), 60 - abs(x)); });
let huelle = D(0.8, roh, kabine); for (const o of [tuer, cock, front, KINN, ...FENSTER]) huelle = D(1.2, huelle, o);
// ---- Dachaufbau: Getriebeverkleidung, zwei Triebwerksgondeln mit Einläufen
const nacelle = (x, y, z) => { const a = abs(x) - 52, t = clamp((z + 74) / 300), R = 30 + 5 * sin(t * PI) - 9 * ss(0.72, 1, t), cy = 266 - 6 * t; return max((hypot(a, (y - cy) * 1.02) - R) * 0.96, -78 - z, z - 226); };
const einlauf = (x, y, z) => { const a = abs(x) - 52; return max(hypot(a, y - 266) - 20.5 + (z + 78) * 0.09, z + 34, -100 - z); };
const auspuffLoch = (x, y, z) => { const a = abs(x) - 58; return max(hypot(a - (z - 190) * 0.32, y - 262) - 15, 190 - z); };
const haubeP = [[-150, 236], [-134, 256, 14], [-98, 276, 20], [-40, 292, 24], [70, 292, 40], [200, 272, 60], [330, 244, 30], [340, 224], [-150, 224]];
const haube = ext(haubeP, (z, y) => 44 - 0.14 * max(0, y - 240) - 26 * ss(110, 330, z), 14, { fil: 12 });
const dachteile = SU(6, haube, nacelle);
let zelle = SU(5, (x, y, z) => huelle(x, y, z), (x, y, z) => max(dachteile(x, y, z), 60 - y, -(rumpfF(-4)(x, y, z)))); zelle = D(1.5, zelle, einlauf); zelle = D(1.2, zelle, auspuffLoch);
// ---- Heck: Seitenflosse (leicht geneigt), Höhenleitwerk
const profil = (t, c) => 0.6 * c * 0.14 * (2.969 * sqrt(max(0, t)) - 1.26 * t - 3.516 * t * t + 2.843 * t ** 3 - 1.036 * t ** 4) * 5 / 2.9;
const flosse = (x, y, z) => { const k = (y - 226) / 178, vor = 846 + 94 * k, tief = 118 - 34 * k, t = (z - vor) / tief, w = max(1.9, profil(clamp(t), tief)); return max((abs(x) - w) * 0.95, (vor - z) * 0.88, (z - vor - tief) * 0.88, 226 - y, y - 404); };
const leitwerk = (x, y, z) => { const a = abs(x), vor = 838 + a * 0.12, tief = 78 - a * 0.1, t = (z - vor) / tief, w = max(1.9, profil(clamp(t), tief)); return max((abs(y - 238) - w) * 0.95, vor - z, z - vor - tief, a - 212); };
const getriebe = SU(5, cylz(0.1, 0, 1), move((x, y, z) => hypot(x * 1.2, y, z * 0.5) - 17, 4, 392, 960), cylx(9, 0, 26, 392, 965, 2));
zelle = SU(7, zelle, flosse); zelle = SU(5, zelle, leitwerk); zelle = SU(5, zelle, getriebe);
// Bodenkante, Trittstufe unter der Tür, Türschienen
const F = {}; const BB = [-216, 216, 48, 420, -412, 1034];
F.zelle = { f: zelle, b: BB, g: 3.1, tol: 0.16, len: 90, ltol: 2.2, h: 1.6 };
const aussenH = (x, y, z) => min(roh(x, y, z), dachteile(x, y, z));
// Fugen und Nietreihen: Blechstöße, Klappen, Wartungsluken
const FU = [{ p: [[-110, 70], [-110, 236]] }, { p: [[126, 70], [126, 238]] }, { p: [[206, 82], [206, 240]] }, { p: [[330, 145], [330, 240]] }, { p: [[480, 178], [480, 244]] }, { p: [[640, 190], [640, 248]] }, { p: [[790, 200], [790, 250]] }, { p: [[-152, 76], [-152, 226]] }, { p: [[-252, 78], [-252, 120]] }, { p: [[-402 + 40, 118], [-252, 118]] }, { p: [[140, 88], [196, 88], [196, 132], [140, 132]], zu: true }, { p: [[222, 150], [288, 158], [288, 196], [222, 196]], zu: true }, { p: fil(COCKT.map(([z, y]) => [z + (z < -200 ? -5 : 5), y + (y < 150 ? -40 : 4)]), 8), zu: true }];
F.fugen = { netz: baender(roh, FU, { w: 0.9, lift: 0.2, from: 150 }), netzL: baender(roh, FU, { w: 1.4, lift: 0.5, st: 40, from: 150 }) };
const DI = [{ p: fil(TUER, 9), zu: true, w: 4, rund: true, lift: 0.7 }, { p: fil(COCKT, 10), zu: true, w: 3, rund: true, lift: 0.5 }, ...[130, 170].map((z) => ({ p: rrect(z - 13, z + 13, 146, 194, 7), zu: true, w: 2.8, rund: true, lift: 0.4 })), ...[1, -1].flatMap((s) => [SCHEIBE, KINNP].map((L) => ({ ax: 2, from: -430, to: -200, p: L.map(([x, y]) => [x * s, y]), zu: true, w: 3.4, rund: true, lift: 0.7 })))];
F.dichtung = { netz: baender(roh, DI, { st: 8, from: 150 }), netzL: baender(roh, DI, { st: 40, lift: 0.8, from: 150 }) };
// Schiebetüren, nach hinten geöffnet, außen am Rumpf
const TB = (() => { const p = poly(rrect(112, 282, 76, 216, 9)); return (x, y, z) => { const a = abs(x), d = rumpfF(5)(min(a, 118), y, min(z, 150)); return max(p(z, y), abs(a - 119 + 5 * ((y - 146) / 70) ** 2) - 2.2); }; })();
const TF = (() => { const p = poly(rrect(136, 188, 142, 196, 8)), q = poly(rrect(206, 258, 142, 196, 8)); return (x, y, z) => min(p(z, y), q(z, y)); })();
F.tuer = { f: U(D(0.6, TB, TF), both(cylz(1.6, 96, 290, { cx: 117, cy: 219 })), both(box(114, 121, 208, 219, 130, 138, 1)), both(box(114, 121, 208, 219, 256, 264, 1)), both(cylx(1.2, 121, 126, 124, 128)), both(cylx(1.2, 121, 126, 104, 128)), both(cyly(1.3, 103, 125, 126, 128))), b: [-130, 130, 70, 224, 92, 294], g: 1.6, tol: 0.08, len: 70, ltol: 1, h: 0.8 };
F.tuerglas = { f: (x, y, z) => { const a = abs(x); return max(TF(x, y, z), abs(a - 118.6 + 5 * ((y - 146) / 70) ** 2) - 0.5); }, b: [-130, 130, 138, 200, 130, 262], g: 1.1, tol: 0.06, len: 60, ltol: 0.6, h: 0.4 };
// Verglasung (dunkel getönt, folgt der Außenhaut)
const glas = (o) => (x, y, z) => max(o(x, y, z) - 0.6, abs(roh(x, y, z) + 3.2) - 1.7);
F.scheiben = { f: U(glas(cock), glas(front), glas(KINN), ...FENSTER.map(glas)), b: [-116, 116, 68, 236, -400, 190], g: 1.9, tol: 0.08, len: 40, ltol: 1, h: 0.8 };
// Boden, Schott, Cockpit, Dachverkleidung
const rillen = relief(box(-103, 103, 60, 70, -140, 178, 1), (x, y, z) => (y > 69 ? 0.5 * ss(0.3, 0.7, 0.5 + 0.5 * cos(x * PI / 7)) * (abs(z - 16) < 86 ? 1 : 1) : 0), 1.2);
F.boden = { f: (x, y, z) => max(rillen(x, y, z), rumpfF(-3)(x, y, z)), b: [-106, 106, 58, 72, -142, 180], g: 1.7, tol: 0.1, len: 90, ltol: 0.8, h: 1 };
const polster = relief((x, y, z) => max(abs(rumpfF(-8)(x, y, z)) - 1.4, y < 196 ? 1 + min(8, 196 - y) : 0, -146 - z, z - 172, -tuer(x, y, z)), (x, y, z) => -1.1 * ss(0.86, 1, max(abs(sin(x * PI / 30)), abs(sin(z * PI / 30)))), 3);
F.himmel = { f: U(polster, D(0.6, (x, y, z) => max(abs(z - 175) - 2, rumpfF(-7)(x, y, z), 68 - y), box(-1, 1, -10, -5, 0, 1))), b: [-108, 108, 64, 246, -150, 182], g: 2.3, tol: 0.2, len: 60, ltol: 1.8, h: 1.4 };
const sitzC = (cx) => move(U(box(-23, 23, 100, 111, -34, 12, 4), rotx(box(-23, 23, 108, 176, 8, 18, 4), 0.12, 110, 12), box(-14, 14, 178, 192, 16, 25, 4), box(-20, 20, 70, 100, -22, 6, 3)), cx, 0, -206);
const pult = U(SU(4, box(-78, 78, 124, 150, -330, -296, 6), box(-30, 30, 74, 136, -318, -262, 6)), box(-66, 66, 150, 156, -334, -300, 2), box(-12, 12, 74, 106, -262, -176, 3));
const knueppel = both(U(cone([40, 72, -262], [40, 118, -254], 1.6, 1.4), move((x, y, z) => hypot(x, y * 0.6, z) - 2.8, 40, 121, -254)));
F.cockpit = { f: und(U(pult, sitzC(-42), sitzC(42), knueppel, box(-104, 104, 60, 70, -330, -140, 1)), rumpfF(-4)), b: [-94, 94, 58, 196, -338, -138], g: 2.2, tol: 0.22, len: 60, ltol: 2, h: 1.2 };
// Segeltuchsitze an der Rückwand und quer in der Mitte: Rohrrahmen + Tuch
const reiheS = (z0, s) => { const T = [], R = []; for (let i = -3; i <= 3; i++) { const x = i * 26; if (i < 3) { T.push((px, py, pz) => { const u = (px - x - 13) / 12.2, d = (pz - z0) * s; return max(abs(py - (112 - 2.6 * (1 - u * u))) - 1, abs(px - x - 13) - 12.2, abs(d - 22) - 21); }, (px, py, pz) => { const u = (px - x - 13) / 12.2, d = (pz - z0) * s; return max(abs(d - (1.6 + 2 * (1 - u * u) * -0.6)) - 1, abs(px - x - 13) - 12.2, abs(py - 146) - 27); }); } R.push(cone([x, 71, z0 + s * 40], [x, 112, z0 + s * 44], 1.2), cone([x, 112, z0], [x, 178, z0], 1.2)); }
  R.push(cone([-78, 111, z0 + s * 43], [78, 111, z0 + s * 43], 1.3), cone([-78, 111.5, z0 + s * 1], [78, 111.5, z0 + s * 1], 1.3), cone([-78, 176, z0], [78, 176, z0], 1.3)); return [T, R]; };
const [T1, R1] = reiheS(168, -1), [T2, R2] = reiheS(-138, 1);
F.sitztuch = { f: U(...T1, ...T2), b: [-80, 80, 100, 176, -140, 170], g: 1.15, tol: 0.09, len: 26, ltol: 1, h: 0.9 };
F.sitzrahmen = { f: U(...R1, ...R2, both(cone([97, 208, -70], [97, 208, 104], 1.5)), both(cone([99, 92, -78], [99, 150, -78], 1.5))), b: [-104, 104, 68, 212, -142, 172], g: 1.1, tol: 0.08, len: 60, ltol: 0.7, h: 0.6 };
// Fahrwerk
const RAD = rev([[7, -11], [13, -11.4, 1], [29, -11.6, 6], [34, -7, 5], [34, 7, 5], [29, 11.6, 6], [13, 11.4, 1], [7, 11]], { fil: 1 }), radx = (cx, cy, cz, k = 1) => (x, y, z) => RAD((z - cz) / k, (y - cy) / k, (x - cx) / k) * k;
F.reifen = { f: U(both(radx(128, 34, -168)), radx(0, 23, 742, 0.66)), b: [-142, 142, -1, 70, -206, 768], g: 1.6, tol: 0.09, len: 24, ltol: 0.9, h: 0.8 };
const felgeF = (cx, cy, cz, k, s) => (x, y, z) => { const a = (x - cx) * s / k, r = hypot(y - cy, z - cz) / k; return max(r - 13.4, abs(a) - 9 + 4 * ss(4, 11, r) * (a > 0 ? 1 : 0.4)) * k; };
F.fahrwerk = { f: U(felgeF(128, 34, -168, 1, 1), felgeF(-128, 34, -168, 1, -1), felgeF(0, 23, 742, 0.66, 1), both(SU(3, cone([128, 34, -168], [92, 72, -88], 5, 7), cone([110, 34, -168], [140, 34, -168], 4), cone([112, 44, -160], [101, 108, -150], 4, 5.5), cone([112, 44, -160], [98, 72, -200], 3, 4))), SU(3, cone([0, 23, 742], [0, 58, 724], 3.4, 4), both(cone([11, 23, 742], [11, 48, 738], 2)), box(-12, 12, 46, 52, 731, 745, 2), cone([0, 52, 738], [0, 208, 690], 4.4, 6))), b: [-144, 144, 8, 214, -206, 768], g: 1.7, tol: 0.1, len: 60, ltol: 1.2, h: 0.8 };
// Abgasrohre, Einlaufgitter, Antennen, Drahtschneider, Lampe unter der Nase
F.abgas = { f: both((x, y, z) => { const a = x - 58 - (z - 190) * 0.32, r = hypot(a, y - 262); return max(abs(r - 14.4) - 1.5, 200 - z, z - 240); }), b: [-92, 92, 242, 282, 196, 244], g: 1.3, tol: 0.07, len: 30, ltol: 0.7, h: 0.5 };
F.schwarz = { f: U(both((x, y, z) => max(hypot(x - 52, y - 266) - 20, abs(z + 52) - 1)), both((x, y, z) => max(hypot(x - 52, y - 266) - 7 * sqrt(clamp((z + 84) / 30)), -84 - z, z + 48)), both((x, y, z) => max(hypot(x - 58 - (z - 190) * 0.32, y - 262) - 14, abs(z - 202) - 1))), b: [-80, 80, 240, 290, -88, 206], g: 1.4, tol: 0.08, len: 30, ltol: 0.8, h: 0.6 };
const blatt = (x0, y0, z0, h, c, s = 1) => (x, y, z) => { const k = (s * (y - y0)) / h, vor = z0 + k * h * 0.5; return max(abs(x - x0) - 0.9, -s * (y - y0), s * (y - y0) - h, vor - z, z - vor - c * (1 - 0.35 * k)); };
F.anbau = { f: U(blatt(0, 66, 60, 26, 24, -1), blatt(0, 238, 420, 24, 22), blatt(0, 176, 540, 22, 20, -1), cone([0, 212, -262], [0, 246, -286], 1.6, 1), both(U(cone([88, 182, -262], [102, 184, -268], 1.6, 1.4), cone([102, 184, -262], [102, 184, -312], 1.3, 0.8))), (x, y, z) => max(hypot(x - 26, y - 72, z + 312) - 9, 0), both(cone([60, 232, 300], [22, 250, 640], 0.8))), b: [-120, 120, 38, 266, -432, 700], g: 1.25, tol: 0.08, len: 80, ltol: 0.7, h: 0.6 };
// Rotorkopf (Nullpunkt = Nabe) und Blätter (entlang +x, Hinterkante +z)
const vier = (f) => (x, y, z) => { const a = abs(x) > abs(z) ? (x > 0 ? [x, z] : [-x, -z]) : (z > 0 ? [z, -x] : [-z, x]); return f(a[0], y, a[1]); };
F.kopf = { f: U(cyly(8, -52, 2, 0, 0, 1), SU(4, cyly(24, -7, 6, 0, 0, 2), cyly(16, 4, 15, 0, 0, 5)), cyly(20, -34, -28, 0, 0, 1.5), vier(U(SU(2, box(16, 70, -5, 5, -7, 7, 2.4), cylx(6.4, 44, 60, 0, 0, 1.5)), box(58, 92, -2.4, 2.4, -10, 10, 1.4), cone([20, -31, 11], [48, -6, 13], 1.6, 1.4), cone([34, -1, -10], [34, 5, -26], 2.4, 2), cylx(3.4, 22, 50, 1, -21, 1)))), b: [-94, 94, -54, 18, -94, 94], g: 1.6, tol: 0.08, len: 50, ltol: 1, h: 0.7 };
const fluegel = (r0, r1, c0, dick, spitze) => (x, y, z) => { const k = clamp((x - r0) / (r1 - r0)), c = c0 * (1 - 0.25 * ss(spitze, 1, k)), zz = z + c * 0.28 - (ss(spitze, 1, k) * c0 * 0.55), t = zz / c, w = profil(clamp(t), c) * dick, tw = (0.16 - 0.2 * k) * (z), yy = y + tw * 0.35; return max((abs(yy) - max(w, 0.25)) * 0.9, -zz, zz - c, r0 - x, x - r1); };
F.blatt = { f: SU(1, fluegel(104, 800, 53, 0.86, 0.93), fluegel(82, 130, 30, 1.1, 2)), b: [80, 803, -9, 9, -20, 72], g: 1.5, tol: 0.05, len: 160, ltol: 0.5, h: 1 };
F.heckkopf = { f: U(cylx(6, 0, 20, 0, 0, 1), cylx(10, 14, 22, 0, 0, 2), ...[0, 1, 2, 3].map((i) => rotx(cone([18, 0, 0], [18, 34, 0], 4, 2.6), i * PI / 2, 0, 0))), b: [-1, 24, -38, 38, -38, 38], g: 1.1, tol: 0.06, len: 20, ltol: 0.6, h: 0.5 };
F.heckblatt = { f: (x, y, z) => fluegel(30, 156, 25, 0.8, 0.95)(y, x - 18, z), b: [12, 24, 28, 158, -10, 34], g: 0.9, tol: 0.04, len: 60, ltol: 0.4, h: 0.6 };
export default F;
