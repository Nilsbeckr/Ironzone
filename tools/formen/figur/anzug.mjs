// Durchgehende Kleidung der Soldaten: Jacke (Rumpf + beide Ärmel), Hose (Becken + beide Beine), Stiefel (Schaft + Fuß), jeweils EIN Netz in der
// Bindehaltung (src/actors/bindung.js, hier in mm). haut.js teilt die Netze an den Gelenken in Baugruppen und bindet die Ecken weich an die Knochen.
import { U, SU, D, I, box, both, ss, mix, clamp, cone, grow } from '../sdf.mjs';
import { schlauch, falten, relief, auf, quer, und, noise, naht, legen } from '../stoff.mjs';
import { rumpf, becken, oberschenkel, unterschenkel, oberarm, unterarm, oberarmS, unterarmS } from './koerper.mjs';
import { schaft, fuss, aussen, seite } from './glieder.mjs';
import { platte } from './rumpf.mjs';
import { BIND, GRENZE } from '../../../src/actors/bindung.js';
const { abs, max, min, sqrt, atan2, exp, sin, cos } = Math;
/** Form f (Koordinaten der Baugruppe, mm) in die Bindehaltung setzen */
const an = (n, f) => { const { R, t } = BIND[n], a = R[0], b = R[1], c = R[2], d = R[3], e = R[4], g = R[5], h = R[6], i = R[7], j = R[8], X = t[0] * 1000, Y = t[1] * 1000, Z = t[2] * 1000; return (x, y, z) => { x -= X; y -= Y; z -= Z; return f(a * x + d * y + h * z, b * x + e * y + i * z, c * x + g * y + j * z); }; };
const gr = (n) => { const f = GRENZE[n]; return (x, y, z) => f(x * 0.001, y * 0.001, z * 0.001) * 1000; };
const ell = (cx, cy, cz, a, b, c) => (x, y, z) => { x -= cx; y -= cy; z -= cz; const k = sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2); if (k < 0.05) return -min(a, b, c); const g = sqrt((x / a / a) ** 2 + (y / b / b) ** 2 + (z / c / c) ** 2); return k * (k - 1) / g; };
/** Zugfalten, die von einem Punkt P ausstrahlen (Achsel, Schritt): n = ungefähre Zahl, r0…r1 = Bereich der größten Höhe */
const strahlen = (P, n, h, r0, r1, s) => (x, y, z) => { x -= P[0]; y -= P[1]; z -= P[2]; const l = sqrt(x * x + y * y + z * z) || 1; if (l > r1) return 0; const k = n / l, v = noise(x * k + s, y * k + 7, z * k + 3) + 0.35 * noise(x * k * 2 + 9, y * k * 2, z * k * 2 + s), r = max(0, 1 - abs(v) * 2.3); return h * ss(12, r0, l) * ss(r1, r0 * 1.1, l) * (r * r * (3 - 2 * r) - 0.3); };

// ---- Jacke
const schulter = both(SU(26, cone([30, 545, 24], [150, 462, 26], 30, 40), ell(176, 432, 20, 66, 62, 66)));   // Trapezmuskel fällt zur Schulter ab, Deltamuskel rundet sie
const brustform = both(ell(74, 330, -62, 92, 84, 66)), blatt = both(ell(82, 330, 66, 88, 120, 58));
const leib = an('chest', SU(30, rumpf, schulter, brustform, blatt));
const faltenR = [legen([[7, 20, 60, 0, 3.1, 0.8, 14, 7, 26, 0], [6, 110, 40, 1.5, 2.6, 0.6, 15, 5, 40, 0], [4, 420, 30, 0, 3.1, 0.6, 16, 3.5, 30, 0]], { s: 2 }), strahlen([196, 336, 6], 3.4, 9, 90, 230, 3), strahlen([-196, 336, 6], 3.4, 9, 90, 230, 11)].map((f, i) => an('chest', f));
const arm = (S, s) => {
  const O = SU(5, oberarm, auf(oberarm, 9, aussen(-196, -84, 40), 5), auf(oberarm, 12, aussen(-106, -78, 42), 4)), sp = (f) => (s < 0 ? (x, y, z) => f(-x, y, z) : f);
  const o = an('arm' + S, sp(O)), u = an('fore' + S, sp(U(unterarm, auf(unterarm, 4, quer(-262, -224), 3)))), gE = gr('ellbogen' + S), gS = gr('schulter' + S);
  // im Ellbogen liegen die Falten innen dicht und tief, außen ist der Stoff gespannt; oben am Ärmel ziehen sie zur Achsel
  const F1 = legen([[4, -262, 34, 0.1, 0.35, 0.95, 11, 8.5, 6, 10], [3, -226, 40, 2.4, 1.2, 0.8, 12, 4.5, 30, 0], [4, -120, 80, 0.9, 2.2, 0.9, 15, 4.5, 62, 0], [4, 10, 40, -1.6, 0.8, 0.9, 13, 6, -50, 0]], { s: 31 + s * 9 }), F2 = legen([[4, -14, 36, 0, 0.35, 0.95, 11, 8.5, -6, -10], [4, -78, 40, 1.8, 2, 0.9, 13, 4.5, 46, 0], [6, -186, 34, 0, 3.1, 1.0, 9.5, 6.5, 14, 6], [3, -128, 30, -1.6, 1.6, 0.9, 12, 4.5, 34, 0]], { s: 47 + s * 5 }), fein = (x, y, z) => 0.8 * noise(x * 0.05, y * 0.04, z * 0.05 + s);
  const f1 = an('arm' + S, sp((x, y, z) => F1(x, y, z) * (x > 46 && y < -76 && y > -200 ? 0.3 : 1) + fein(x, y, z))), f2 = an('fore' + S, sp((x, y, z) => F2(x, y, z) * ss(-262, -214, y) + fein(x, y, z)));
  return { d: SU(22, o, u), h: (x, y, z) => { const t = ss(-34, 34, gE(x, y, z)); return (t < 1 ? f1(x, y, z) * (1 - t) : 0) + (t > 0 ? f2(x, y, z) * t : 0); }, gS };
};
const AL = arm('L', -1), AR = arm('R', 1);
const jackeR = (x, y, z) => SU2(leib(x, y, z), min(AL.d(x, y, z), AR.d(x, y, z)), 38);
function SU2(a, b, k) { return a < k && b < k ? min(k, max(k, min(a, b))) - sqrt((k - a) ** 2 + (k - b) ** 2) : min(a, b); }
const jacke = relief(jackeR, (x, y, z) => {
  const A = x < 0 ? AL : AR, g = A.gS(x, y, z), t = ss(-30, 40, g); let h = 0; if (t < 1) h += (faltenR[0](x, y, z) + faltenR[x < 0 ? 2 : 1](x, y, z)) * (1 - t); if (t > 0) h += A.h(x, y, z) * t;
  return h + 1.8 * ss(-3, 4, g) * ss(34, 10, g);   // Ärmelnaht: der eingesetzte Ärmel liegt etwas auf
}, 12);
// Stehkragen: vorn offen, hinten höher, oberer Rand umgeschlagen und abgesteppt
const KR = schlauch([[530, 104, 84, 25], [566, 86, 72, 28], [592, 74, 66, 29], [640, 69, 62, 26]], { p: 2.1, r: 6 }), KF = legen([[4, 574, 18, 0, 3.1, 0.7, 9, 3, 16, 0], [3, 600, 12, 3.1, 0.8, 0.8, 8, 2.5, 10, 0]], { s: 4, cz: 30 });
const rand = (x, y, z) => y - (606 + 0.2 * (z - 28));
const kragen = (x, y, z) => { const o = rand(x, y, z); if (o > 12) return o; const d = KR(x, y, z) - KF(x, y, z) - 1.8 * ss(-15, -11, o) + 1.2 * exp(-(((o + 13) / 2) ** 2)), v = 5 + 0.62 * max(0, y - 566) - abs(x + 0.02 * (y - 560)); return max(abs(d) - 2.2, o, z < 0 ? v : -1e3); };
// Halsausschnitt der Jacke: nichts ragt über einen flachen Kegel um den Halsansatz hinaus, dort setzt der Kragen an
const ausschnitt = (x, y, z) => (y < 520 ? 50 : (558 + 0.24 * (z - 30) + 0.85 * max(0, sqrt(x * x + ((z - 30) * 1.1) ** 2) - 78) - y) * 0.74);
// Dienstjacke der Offiziere (ohne Weste): Knopfleiste mit Knöpfen, zwei Brusttaschen mit Patten, Schulterklappen, Ordensspange; unten im Koppel
const taschen = an('chest', (x, y, z) => {
  if (z > 10) return 0; const a = abs(x), l = max(abs(a - 88) - 47, abs(y - 262) - 62), p = max(abs(a - 88) - 50, abs(y - 312 - 6 * ss(30, 0, abs(a - 88))) - 19), leiste = 2 * ss(19, 15, a) - 1.1 * exp(-(((a - 13) / 1.4) ** 2)); let kn = 9; for (let i = 0; i < 7; i++) kn = min(kn, sqrt(x * x + (y - 30 - i * 66) ** 2)); kn = min(kn, sqrt((a - 88) ** 2 + (y - 304) ** 2));
  const o = x < 0 ? max(abs(x + 90) - 40, abs(y - 356) - 11) : 9; return leiste + 3.4 * ss(1.5, -2.5, l) + 1.1 * ss(5, 3, abs(a - 88)) * ss(0, -3, l) + 2.6 * ss(1.2, -1.6, p) + 2.4 * ss(6.5, 4.8, kn) + 3 * ss(0.8, -0.8, o) + (o < 0 ? 0.6 * Math.sign(((x + 200) % 13.4) - 6.7) : 0); });
const klappen = ['L', 'R'].map((S) => { const s = S === 'L' ? -1 : 1, d = an('chest', (x, y, z) => max(abs(z - 14 + 0.05 * (s * x - 110)) - 26 + 5 * ss(150, 196, s * x), abs(s * x - 138) - 58)); return d; });
const dienst = relief(jacke, (x, y, z) => { const k = klappen[x < 0 ? 0 : 1](x, y, z); return taschen(x, y, z) + (y > 480 ? 4 * ss(1.4, -1.6, k) : 0); }, 9);
const ausschnittD = (x, y, z) => (y < 520 ? 50 : (560 + 0.24 * (z - 30) + 0.85 * max(0, sqrt(x * x + ((z - 30) * 1.1) ** 2) - 68) - y) * 0.74);   // ohne Weste sieht man den Kragenansatz: Stoff reicht näher heran
const plattenlage = an('chest', grow(-4, platte));

// ---- Hose
const gesaess = both(ell(62, -30, 46, 84, 88, 84)), huefte = SU(26, becken, gesaess);
const hosenrohr = schlauch([[-470, 70, 84, 2], [-446, 71, 86, 3], [-380, 70, 82, 6], [-268, 71, 80, 9], [-200, 72, 82, 11], [-120, 69, 79, 11], [-50, 64, 72, 6], [0, 62, 68, 3], [40, 52, 58, 2], [66, 34, 40, 0], [78, 14, 16, 0]], { p: 2.1, r: 10 });
const bein = (S, s, zivil = false) => {
  const sp = (f) => (s < 0 ? (x, y, z) => f(-x, y, z) : f), O = zivil ? oberschenkel : SU(7, oberschenkel, auf(oberschenkel, 20, seite(-350, -196, 66), 9), auf(oberschenkel, 25, seite(-226, -186, 69), 6));
  const o = an('thigh' + S, sp(O)), u = an('shin' + S, sp(zivil ? hosenrohr : unterschenkel)), gK = gr('knie' + S), gH = gr('huefte' + S);
  const F1 = legen([[4, -430, 42, 3.14, 0.4, 0.95, 13, 9, 6, 12], [4, -400, 60, 0, 1.6, 0.8, 15, 5, 40, 0], [5, -200, 110, -0.9, 1.4, 1.0, 18, 5.5, -90, 0], [4, -250, 110, 2.6, 1.0, 0.9, 18, 5, 80, 0], [4, -40, 50, -0.8, 0.7, 0.9, 14, 7, -44, 0]], { s: 11 + s * 6 }), F2 = legen([[4, -26, 40, 3.14, 0.4, 0.95, 13, 9, -6, -12], [3, -92, 24, 0, 0.9, 0.9, 13, 5.5, 20, 0], [5, -160, 50, 0, 3.1, 0.95, 14, 5.5, 44, 0], [8, -252, 42, 0, 3.1, 1.05, 11, 8.5, 16, 8]], { s: 23 + s * 4, cz: 6 }), fein = (x, y, z) => 0.9 * noise(x * 0.045, y * 0.035, z * 0.045 + s);
  const f1 = an('thigh' + S, sp((x, y, z) => { const t = !zivil && x > 50 && y < -190 && y > -346 && abs(z - 6) < 62; return F1(x, y, z) * (t ? 0.35 : 1) + fein(x, y, z) + (!zivil && x > 60 && y < -230 ? naht(abs(abs(z - 6) - 22), 3, 2) * ss(-226, -236, y) * ss(-352, -340, y) : 0); }));
  const F3 = zivil ? legen([[4, -26, 40, 3.14, 0.4, 0.95, 13, 8, -6, -12], [3, -92, 24, 0, 0.9, 0.9, 13, 4, 20, 0], [4, -190, 80, 0, 3.1, 0.95, 16, 4, 70, 0], [6, -392, 40, 0, 1.7, 1.05, 12, 7.5, 12, 6]], { s: 61 + s * 4, cz: 6 }) : F2;   // lange Hose: staucht sich erst über dem Schuh
  const f2 = an('shin' + S, sp((x, y, z) => F3(x, y, z) + fein(x, y, z) + (zivil ? naht(y + 424, 3, 1.4) + naht(abs(z - 6) < 60 ? z - 6 : 99, 2.4, 1.2) * ss(40, 60, abs(x)) : 0)));
  return { d: SU(24, o, u), h: (x, y, z) => { const t = ss(-36, 36, gK(x, y, z)); return (t < 1 ? f1(x, y, z) * (1 - t) : 0) + (t > 0 ? f2(x, y, z) * t : 0); }, gH };
};
const BL = bein('L', -1), BR = bein('R', 1), FH = legen([[6, 30, 50, 0, 3.1, 0.55, 14, 4.5, 34, 0], [4, -50, 26, 3.14, 0.9, 0.7, 14, 5, 30, 0]], { s: 5, cz: 6 }), SV = strahlen([0, -96, -20], 3.2, 8, 110, 250, 5), SH = strahlen([0, -100, 50], 2.8, 7, 110, 240, 8);
const hoseAus = (BL, BR) => relief((x, y, z) => SU2(huefte(x, y, z), SU2(BL.d(x, y, z), BR.d(x, y, z), 7), 26), (x, y, z) => {
  const B = x < 0 ? BL : BR, g = B.gH(x, y, z), t = ss(-40, 40, g); let h = 0; if (t < 1) h += (FH(x, y, z) + (z < 10 ? SV(x, y, z) : SH(x, y, z))) * (1 - t); if (t > 0) h += B.h(x, y, z) * t;
  return h + (z < 0 && y > -80 ? naht(x - 5 * ss(-70, -20, y), 4, 2.2) * ss(-84, -60, y) : 0) + (z > 40 && y > -110 ? naht(x, 5, 3) : 0) + naht((x < 0 ? -x : x) - 128 - (y - 60) * -0.42 + (z < 0 ? 0 : 1e3), 3.4, 2) * ss(-34, -20, y) * ss(78, 66, y);   // Hosenschlitz, Gesäßnaht, Eingriff der Taschen
}, 12);
const hose = hoseAus(BL, BR), hoseZ = hoseAus(bein('L', -1, true), bein('R', 1, true));
const unten = ['L', 'R'].map((S) => an('shin' + S, (x, y) => -446 - y));
const stiefelR = SU(9, an('shinR', schaft), an('footR', fuss));

// ---- Grundformen für die Stoffsimulation (tools/blender/stoff.py): glatte Körper ohne Falten, dazu Nähte und Bereiche. fest 0…1 = Stoff liegt an (unter Weste,
// Gurten, Schützern, am Bund), weite = Anteil mehr Stoff als der Körper braucht, aus/ein = wie weit eine Falte höchstens hinaus und hinein darf (mm)
const arme = (o, u) => { const f = ['L', 'R'].map((S) => { const sp = (f) => (S === 'L' ? (x, y, z) => f(-x, y, z) : f); return { gS: gr('schulter' + S), gE: gr('ellbogen' + S), o: an('arm' + S, sp(o)), u: an('fore' + S, sp(u)) }; }); return (x, y, z, sonst) => { const A = f[x < 0 ? 0 : 1], g = A.gS(x, y, z); if (g < 0) return sonst; return A.gE(x, y, z) > 0 ? A.u(x, y, z) : A.o(x, y, z); }; };
const tascheArm = (x, y, z) => ss(38, 46, x) * ss(-212, -200, y) * ss(-68, -80, y);
const festArm = arme((x, y, z) => max(0.75 * tascheArm(x, y, z), 0.8 * ss(-262, -280, y) * ss(18, 34, z)), (x, y, z) => max(ss(-236, -250, y), 0.85 * ss(-44, -28, y) * ss(14, 30, z)));
const weste = (x, y, z) => max(ss(34, 12, plattenlage(x, y, z)), ss(520, 545, y), ss(96, 74, y));
const naehteArm = arme((x, y, z) => naht(z > 0 ? x : 99, 3, 1.6), (x, y, z) => naht(z > 0 ? x : 99, 3, 1.6) + naht(y + 226, 3.5, 2.2));
// Kampfhemd der Soldaten: schlanke Schultern und Arme, Oberarmtaschen, Bündchen
const schulterS = both(SU(26, cone([30, 545, 24], [150, 460, 26], 30, 37), ell(178, 430, 20, 54, 55, 57))), leibS = an('chest', SU(30, rumpf, schulterS, brustform, blatt));
const armeS = ['L', 'R'].map((S) => { const sp = (f) => (S === 'L' ? (x, y, z) => f(-x, y, z) : f); return SU(20, an('arm' + S, sp(SU(4, oberarmS, auf(oberarmS, 5.5, aussen(-196, -84, 40), 3.5), auf(oberarmS, 8, aussen(-106, -78, 42), 3)))), an('fore' + S, sp(U(unterarmS, auf(unterarmS, 3, quer(-262, -224), 2.5))))); });
const jackeS = (x, y, z) => SU2(leibS(x, y, z), min(armeS[0](x, y, z), armeS[1](x, y, z)), 34), jackeSG = D(7, jackeS, ausschnitt);
const jackeG = D(7, jackeR, ausschnitt), jackeN = (x, y, z) => { const A = x < 0 ? AL : AR, g = A.gS(x, y, z); return 1.8 * ss(-3, 4, g) * ss(34, 10, g) + naehteArm(x, y, z, 0); };
const beine = (o, u) => { const f = ['L', 'R'].map((S) => { const sp = (f) => (S === 'L' ? (x, y, z) => f(-x, y, z, S) : (x, y, z) => f(x, y, z, S)); return { gH: gr('huefte' + S), gK: gr('knie' + S), o: an('thigh' + S, sp(o)), u: an('shin' + S, sp(u)) }; }); return (x, y, z, sonst) => { const A = f[x < 0 ? 0 : 1]; if (A.gH(x, y, z) < 0) return sonst; return A.gK(x, y, z) > 0 ? A.u(x, y, z) : A.o(x, y, z); }; };
const tascheBein = (x, y, z) => ss(40, 52, x) * ss(-362, -350, y) * ss(-182, -192, y) * ss(74, 60, abs(z - 6)), knieV = (y, z) => ss(6, -14, z) * ss(-104, -86, y) * ss(76, 60, y);
const festBein = beine((x, y, z, S) => max(0.7 * tascheBein(x, y, z), knieV(y + 450, z), S === 'R' ? max(0.8 * ss(44, 56, x) * ss(-240, -220, y), ss(17, 11, abs(y + 122)), ss(17, 11, abs(y + 212))) : 0), (x, y, z) => max(knieV(y, z), ss(-262, -290, y)));
const hoseNaht = (x, y, z) => (z < 0 && y > -80 ? naht(x - 5 * ss(-70, -20, y), 4, 2.2) * ss(-84, -60, y) : 0) + (z > 40 && y > -110 ? naht(x, 5, 3) : 0) + naht((x < 0 ? -x : x) - 128 - (y - 60) * -0.42 + (z < 0 ? 0 : 1e3), 3.4, 2) * ss(-34, -20, y) * ss(78, 66, y);
const nahtBein = beine((x, y, z) => (abs(z - 6) < 60 ? naht(z - 6, 2.4, 1.6) * ss(40, 52, x) * ss(-196, -170, y) : 0), (x, y, z) => (abs(z - 6) < 60 ? naht(z - 6, 2.4, 1.6) * ss(40, 52, x) : 0)), zivilU = (x, y, z) => naht(y + 424, 3, 1.4);
const nahtZivil = beine(() => 0, zivilU), festZivil = beine(() => 0, () => 0), grundHose = (BL, BR) => (x, y, z) => SU2(huefte(x, y, z), SU2(BL.d(x, y, z), BR.d(x, y, z), 7), 26);
const hoseZG = grundHose(bein('L', -1, true), bein('R', 1, true)), klinge = (x, y, z) => (y < -600 ? unten[x < 0 ? 0 : 1](x, y, z) : -1e3);
export const GRUND = {
  jacke: { b: [-512, 512, -50, 662, -352, 168], f: jackeSG, naht: jackeN, fest: (x, y, z) => festArm(x, y, z, weste(x, y, z)), weg: (x, y, z) => max(-U(plattenlage, (x, y, z) => y - 62)(x, y, z), 62 - y), aus: (x, y, z) => festArm(x, y, z, -1) < 0 ? 4 : 12, weite: 0.055 },
  dienst: { b: [-512, 512, -50, 662, -352, 168], f: D(7, jackeR, ausschnittD), naht: (x, y, z) => jackeN(x, y, z) + taschen(x, y, z) + (y > 480 ? 4 * ss(1.4, -1.6, klappen[x < 0 ? 0 : 1](x, y, z)) : 0), fest: (x, y, z) => festArm(x, y, z, max(ss(520, 545, y), ss(96, 74, y))), weg: (x, y, z) => 62 - y, aus: () => 17, weite: 0.07 },
  hose: { b: [-262, 262, -816, 134, -170, 156], f: grundHose(BL, BR), naht: (x, y, z) => hoseNaht(x, y, z) + nahtBein(x, y, z, 0), fest: (x, y, z) => festBein(x, y, z, ss(46, 66, y)), weg: (x, y, z) => y - 96, aus: (x, y, z) => 14, weite: 0.06 },
  hoseZ: { b: [-262, 262, -990, 134, -190, 156], f: hoseZG, naht: (x, y, z) => hoseNaht(x, y, z) + nahtBein(x, y, z, 0) + nahtZivil(x, y, z, 0), fest: (x, y, z) => festZivil(x, y, z, ss(46, 66, y)), weg: (x, y, z) => y - 96, loch: klinge, tief: 3, aus: () => 17, weite: 0.055 },
};

export default {
  jacke: { f: D(7, jacke, ausschnitt), b: [-512, 512, -50, 662, -352, 168], g: 4, tol: 0.6, len: 60, ltol: 5, h: 3, hide: U(plattenlage, (x, y, z) => y - 62), hideE: 0 },
  dienst: { f: D(7, dienst, ausschnittD), b: [-512, 512, -50, 662, -352, 168], g: 3.6, tol: 0.5, len: 60, ltol: 5, h: 2.4, hide: (x, y, z) => y - 62, hideE: 0 },
  kragen: { f: kragen, b: [-114, 114, 532, 640, -72, 130], g: 2.2, tol: 0.4, len: 40, ltol: 2.5, h: 2, hide: (x, y, z) => max(leib(x, y, z), -ausschnitt(x, y, z)) + 5, hideE: 0 },
  hose: { f: hose, b: [-262, 262, -816, 134, -170, 156], g: 4, tol: 0.6, len: 60, ltol: 5, h: 3, hide: (x, y, z) => 96 - y, hideE: 0 },
  hoseZ: { f: (x, y, z) => max(hoseZ(x, y, z), y < -600 ? unten[x < 0 ? 0 : 1](x, y, z) : -1e3), b: [-262, 262, -990, 134, -190, 156], g: 4, tol: 0.6, len: 60, ltol: 5, h: 3, hide: (x, y, z) => min(96 - y, y < -600 ? 3 - unten[x < 0 ? 0 : 1](x, y, z) - 6 : 1e3), hideE: 0 },
  stiefel: { f: stiefelR, b: [60, 250, -990, -690, -230, 130], g: 3.2, tol: 0.7, len: 70, ltol: 4, h: 2.5 },
};
