// Oberteile ohne Weste, jeweils EIN Netz aus Rumpf und beiden Ärmeln in der Bindehaltung (src/actors/bindung.js, mm) wie anzug.mjs:
//  - zerrissene Hemden und Jacke der Zombies (hagerer Körper, offene Risse, ausgefranste Säume)
//  - heile Zivilkleidung für Geiseln und Zielpersonen der Kampagne (Oberhemd mit Knopfleiste und Manschetten, offenes Sakko mit Revers)
import { SU, D, both, ss, cone } from '../sdf.mjs';
import { schlauch, relief, noise, naht, legen } from '../stoff.mjs';
import { oberarm, unterarm } from './koerper.mjs';
import { BIND, GRENZE } from '../../../src/actors/bindung.js';
const { abs, max, min, sqrt, atan2, exp, sin, cos } = Math;
const an = (n, f) => { const { R, t } = BIND[n], a = R[0], b = R[1], c = R[2], d = R[3], e = R[4], g = R[5], h = R[6], i = R[7], j = R[8], X = t[0] * 1000, Y = t[1] * 1000, Z = t[2] * 1000; return (x, y, z) => { x -= X; y -= Y; z -= Z; return f(a * x + d * y + h * z, b * x + e * y + i * z, c * x + g * y + j * z); }; };
const gr = (n) => { const f = GRENZE[n]; return (x, y, z) => f(x * 0.001, y * 0.001, z * 0.001) * 1000; };
const enger = (f, k) => (x, y, z) => f(x, y, z) + k;
const ell = (cx, cy, cz, a, b, c) => (x, y, z) => { x -= cx; y -= cy; z -= cz; const k = sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2); if (k < 0.05) return -min(a, b, c); const g = sqrt((x / a / a) ** 2 + (y / b / b) ** 2 + (z / c / c) ** 2); return k * (k - 1) / g; };
function SU2(a, b, k) { return a < k && b < k ? min(k, max(k, min(a, b))) - sqrt((k - a) ** 2 + (k - b) ** 2) : min(a, b); }
const mix2 = (a, b, t) => a + (b - a) * t, hinC = (x, y, z) => { const { R, t } = BIND.chest; return [R[0] * x + R[1] * y + R[2] * z + t[0] * 1000, R[3] * x + R[4] * y + R[5] * z + t[1] * 1000, R[6] * x + R[7] * y + R[8] * z + t[2] * 1000]; };
const strahlen = (P, n, h, r0, r1, s) => (x, y, z) => { x -= P[0]; y -= P[1]; z -= P[2]; const l = sqrt(x * x + y * y + z * z) || 1; if (l > r1) return 0; const k = n / l, v = noise(x * k + s, y * k + 7, z * k + 3) + 0.35 * noise(x * k * 2 + 9, y * k * 2, z * k * 2 + s), r = max(0, 1 - abs(v) * 2.3); return h * ss(12, r0, l) * ss(r1, r0 * 1.1, l) * (r * r * (3 - 2 * r) - 0.3); };
const riss = (s, thr, k = 0.021) => (x, y, z) => (noise(x * k + s, y * k * 0.7 + s * 2, z * k) + 0.32 * noise(x * 0.08 + s, y * 0.06, z * 0.08) - thr) * 34;
const fransen = (s, a) => (x, y, z) => { const w = atan2(x, z); return a * noise(cos(w) * 3 + s, 1, sin(w) * 3) + a * 0.55 * noise(cos(w) * 11 + s, 4, sin(w) * 11); };

// ---------------------------------------------------------------- Körper unter dem Stoff
const nacken = both(cone([36, 502, 22], [172, 452, 18], 34, 47));   // Trapezmuskel: fällt vom Hals gleichmäßig zur Schulter ab
const hager = SU(26, schlauch([[-124, 150, 104, 4], [-60, 158, 106, 3], [40, 158, 106, 0], [150, 170, 114, -3], [255, 180, 121, -5], [335, 180, 118, 0], [395, 160, 104, 7], [436, 124, 88, 11], [472, 84, 72, 12], [505, 66, 62, 9], [540, 60, 58, 4]], { p: 2.25, r: 14 }), both(cone([70, 446, 14], [150, 434, 17], 56, 54)), nacken);
const normal = SU(24, schlauch([[-124, 158, 112, 6], [-60, 160, 112, 4], [20, 156, 110, 1], [130, 168, 114, -3], [255, 184, 122, -4], [335, 186, 118, 0], [395, 168, 104, 7], [436, 132, 89, 11], [472, 88, 73, 12], [505, 70, 64, 9], [540, 64, 60, 4]], { p: 2.3, r: 14 }), both(cone([70, 450, 14], [152, 436, 17], 57, 56)), nacken, both(ell(72, 318, -52, 90, 82, 66)), both(ell(80, 330, 60, 84, 118, 56)));
/** Rumpf und Ärmel verschmolzen. kr/ko/ku = wie weit der Stoffkörper unter der Grundform liegt (Rumpf, Oberarm, Unterarm); F: Falten { rumpf, achsel, ober, unter } */
function kleid(rumpf, kr, ko, ku, k, sd, stark = 1) {
  const leib = an('chest', enger(rumpf, kr)), R = [legen([[6, -70, 34, 0, 3.1, 0.8, 15, 7, 24, 0], [7, 20, 60, 0, 3.1, 0.8, 15, 6.5, 26, 0], [6, 130, 40, 1.5, 2.6, 0.6, 16, 5, 40, 0], [5, 330, 60, 0, 3.1, 0.6, 16, 4, 34, 0], [3, 440, 24, 0, 3.1, 0.6, 14, 3, 22, 0]], { s: sd }), strahlen([186, 338, 6], 3.4, 8.5, 80, 220, sd + 1), strahlen([-186, 338, 6], 3.4, 8.5, 80, 220, sd + 9)].map((f) => an('chest', f));
  const arm = (S, s) => {
    const sp = (f) => (s < 0 ? (x, y, z) => f(-x, y, z) : f), o = an('arm' + S, sp((x, y, z) => oberarm(x, y, z) + ko + 9 * ss(-130, 0, y))), u = an('fore' + S, sp(enger(unterarm, ku))), gE = gr('ellbogen' + S), gS = gr('schulter' + S);
    const F1 = legen([[4, -262, 34, 0.1, 0.35, 0.95, 11, 8, 6, 10], [3, -226, 40, 2.4, 1.2, 0.8, 12, 4.5, 30, 0], [4, -120, 80, 0.9, 2.2, 0.9, 15, 5, 62, 0], [4, 10, 40, -1.6, 0.8, 0.9, 13, 6, -50, 0]], { s: sd * 3 + 31 + s * 9 }), F2 = legen([[4, -14, 36, 0, 0.35, 0.95, 11, 8, -6, -10], [4, -78, 40, 1.8, 2, 0.9, 13, 5, 46, 0], [6, -190, 32, 0, 3.1, 1.0, 10, 6.5, 14, 6], [3, -128, 30, -1.6, 1.6, 0.9, 12, 5, 34, 0]], { s: sd * 3 + 47 + s * 5 });
    const f1 = an('arm' + S, sp(F1)), f2 = an('fore' + S, sp((x, y, z) => F2(x, y, z) * ss(-254, -206, y)));
    return { S, d: SU(20, o, u), gS, gE, h: (x, y, z) => { const t = ss(-34, 34, gE(x, y, z)); return (t < 1 ? f1(x, y, z) * (1 - t) : 0) + (t > 0 ? f2(x, y, z) * t : 0); } };
  };
  const L = arm('L', -1), A = arm('R', 1);
  const f = (x, y, z) => SU2(leib(x, y, z), min(L.d(x, y, z), A.d(x, y, z)), k);
  const h = (x, y, z) => { const a = x < 0 ? L : A, g = a.gS(x, y, z), t = ss(-30, 40, g); let v = 0; if (t < 1) v += (R[0](x, y, z) + R[x < 0 ? 2 : 1](x, y, z)) * (1 - t); if (t > 0) v += a.h(x, y, z) * t; return stark * v + 0.9 * noise(x * 0.05, y * 0.045, z * 0.05 + sd) + 1.2 * ss(-3, 3, g) * ss(26, 8, g); };
  return { f, h, L, A, leib };
}
/** Zugehörigkeit einer Bedingung: wo = 'chest' | 'arm' | 'fore', Funktion in den Koordinaten der Baugruppe (rechts gerechnet), > 0 = weggelassen. Außerhalb des Bereichs −99 */
const nur = (K, o) => {
  const c = o.chest && an('chest', o.chest), a = {}; for (const A of [K.L, K.A]) { const s = A.S === 'L' ? -1 : 1, sp = (f) => (s < 0 ? (x, y, z) => f(-x, y, z) : f); a[A.S] = [o.arm && an('arm' + A.S, sp(o.arm)), o.fore && an('fore' + A.S, sp(o.fore))]; }
  return (x, y, z) => { const A = x < 0 ? K.L : K.A, g = A.gS(x, y, z); let r = -99; if (c) r = max(r, c(x, y, z) - max(0, g) * 1.2); if (g > -30) { const [p, q] = a[A.S], e = A.gE(x, y, z); if (p) r = max(r, p(x, y, z) - max(0, -g) * 1.2); if (q) r = max(r, q(x, y, z) - max(0, -e) * 1.2 - max(0, -g) * 1.2); } return r; };
};
/** dünner Stoff über dem Körper: Abstand a, loch > 0 = offen; innen 6 mm tiefe Mulde, deren Boden über hide wegfällt (siehe tuch in zombie.mjs) */
const tuch = (K, a, loch, extra = () => 0, m = 12) => { const h = (x, y, z) => K.h(x, y, z) + extra(x, y, z); return { f: relief((x, y, z) => { const d = K.f(x, y, z) - a; return max(d, min(loch(x, y, z), d + 6)); }, h, m), hide: relief((x, y, z) => K.f(x, y, z) - a + 3, h, m), hideE: 0 }; };
const saum = (y0, s, a) => { const f = fransen(s, a); return (x, y, z) => y0 + f(x, y, z) - y; };
const hals = (R, v, y0 = 420) => (x, y, z) => min(y - y0 + (z < 0 ? 30 : 0), R + (z < 0 ? v * ss(R, 0, abs(x)) * ss(400, 470, y) : 0) - sqrt(x * x + (z - 12) ** 2) - (z < 0 ? max(0, 470 - y) * 1.1 : 0));

// ---------------------------------------------------------------- Zombies
const Z1 = kleid(hager, 5, 7, 2, 34, 3), Z2 = kleid(hager, 5, 6, 2, 34, 8), Z3 = kleid(hager, -5, 1, -3, 36, 13, 1.1);
const zh = (K, arm, fore, r) => tuch(K, 5, nur(K, { chest: (x, y, z) => max(saum(-112, 2, 20)(x, y, z), hals(80, 40)(x, y, z), riss(3.1, 0.66)(x, y, z)), arm, fore }), an('chest', (x, y, z) => naht(abs(x) + (z > 0 ? 100 : 0), 7, 1.6) * ss(-95, -80, y)));
const kurz = zh(Z2, (x, y, z) => max(saum(-150, 3, 12)(x, y, z), riss(3, 0.64)(x, y, z)), () => 50), fetzen = zh(Z2, (x, y, z) => max(saum(-232, 7, 40)(x, y, z), riss(7, 0.46)(x, y, z)), () => 50), lang = zh(Z1, riss(11, 0.66, 0.022), (x, y, z) => max(saum(-222, 5, 26)(x, y, z), riss(6.6, 0.62, 0.022)(x, y, z)));
const jackeZ = tuch(Z3, 8, nur(Z3, { chest: (x, y, z) => max(saum(-116, 6, 9)(x, y, z), z < 0 ? 40 + 26 * ss(460, 330, y) + 24 * ss(80, -100, y) + 9 * noise(1, y * 0.02, 1) - abs(x) : -99, hals(78, 0)(x, y, z), riss(8.4, 0.7)(x, y, z)), arm: riss(21, 0.7), fore: (x, y, z) => max(saum(-232, 9, 9)(x, y, z), riss(26, 0.72)(x, y, z)) }), an('chest', (x, y, z) => (z < 0 ? 2.5 * ss(16, 6, abs(abs(x) - 74)) : 0)));

// ---------------------------------------------------------------- Zivil
/** Halsausschnitt: nichts ragt über einen flachen Kegel um den Halsansatz hinaus, dort setzt der Kragen an (wie in anzug.mjs) */
const kegel = (y0) => (x, y, z) => (y < 440 ? -50 : (y - y0 - 0.24 * (z - 30) - 0.85 * max(0, sqrt(x * x + ((z - 30) * 1.1) ** 2) - 68)) * 0.74);
const C1 = kleid(normal, 4, 11, 4, 40, 21, 0.85), weit = SU(24, schlauch([[-240, 206, 150, 8], [-150, 200, 145, 8], [-80, 188, 135, 6], [20, 164, 118, 2], [130, 172, 118, -3], [255, 188, 125, -4], [335, 188, 120, 0], [395, 168, 104, 7], [436, 132, 89, 11], [472, 88, 73, 12], [505, 70, 64, 9], [540, 64, 60, 4]], { p: 2.3, r: 14 }), both(cone([70, 450, 14], [152, 436, 17], 57, 56)), nacken, both(ell(72, 318, -52, 90, 82, 66)), both(ell(80, 330, 60, 84, 118, 56))), C2 = kleid(weit, -8, -2, -5, 38, 34, 0.75);
// Oberhemd: Knopfleiste, Manschetten, in die Hose gesteckt (unten verdeckt der Bund den Saum)
const leiste = an('chest', (x, y, z) => (z < 0 && y < 470 ? 1.7 * ss(18, 14, abs(x)) - 1.1 * exp(-(((abs(x) - 13.2) / 1.3) ** 2)) : 0) + (z > 0 ? naht(y - 408 - 0.05 * abs(x), 4, 2) * ss(170, 140, abs(x)) : 0));
const manschette = (K) => { const f = (A, s) => an('fore' + A.S, (x, y, z) => 3.4 * ss(-196, -201, y) - 1.2 * exp(-(((y + 204) / 1.4) ** 2)) - 1.2 * exp(-(((y + 250) / 1.4) ** 2)), s), l = f(K.L), r = f(K.A); return (x, y, z) => { const A = x < 0 ? K.L : K.A; return A.gE(x, y, z) > 40 ? (x < 0 ? l : r)(x, y, z) : 0; }; };
const m1 = manschette(C1), lochH = nur(C1, { chest: (x, y, z) => max(-34 + 17 * ss(-10, 50, z) - y, kegel(482)(x, y, z), z < 0 ? min(y - 484, 0.5 * (y - 484) - abs(x)) : -99), fore: (x, y) => -256 - y }), oberhemd = tuch(C1, 4, lochH, (x, y, z) => leiste(x, y, z) + m1(x, y, z), 10);
// Hemd unter dem Sakko: nur der sichtbare Einsatz auf der Brust
const vorn = an('chest', (x, y, z) => max(abs(x) - 104 + 0.1 * max(0, 250 - y), z + 6)), einsatz = { ...oberhemd, f: (x, y, z) => { const d = oberhemd.f(x, y, z), v = vorn(x, y, z); return v > 40 ? v : max(d, v); }, hide: (x, y, z) => max(oberhemd.hide(x, y, z), -99) };
// Umlegekragen des Hemds: Steg am Hals, darüber die nach außen fallende Lage mit zwei Spitzen
const KH = schlauch([[440, 104, 84, 22], [470, 90, 72, 23], [494, 76, 66, 26], [516, 69, 62, 26], [552, 65, 59, 23]], { p: 2.05, r: 6 }), oben = (x, y, z) => y - 529 - 0.2 * (z - 28);
const steg = (x, y, z) => { const o = oben(x, y, z); return max(abs(KH(x, y, z) - 1.5) - 1.8, o, 466 - y, z < 0 ? 4 + 0.36 * max(0, y - 484) - abs(x) : -99); };
const lage = (x, y, z) => { const o = oben(x, y, z) - 2, t = max(0, -o), w = atan2(x, -(z - 20)), spitze = 36 + 30 * ss(1.0, 0.35, abs(w)); return max(abs(KH(x, y, z) - 6 - t * 0.1 - 1.5 * exp(-((t / 6) ** 2))) - 1.8, o, t - spitze, z < 0 ? 7 + 0.42 * t - abs(x) : -99); };
const kragenS = an('chest', (x, y, z) => { const o = oben(x, y, z) + 9, t = max(0, -o), w = abs(atan2(x, -(z - 20))); return max(abs(KH(x, y, z) - 11.5 - t * 0.16 - 1.5 * exp(-((t / 6) ** 2))) - 2.6, o, t - 46 - 10 * ss(1.4, 0.9, w), (0.62 - w) * 70 - 0.35 * t); });   // Kragen des Sakkos bis zur Kerbe am Revers
const kragenH = an('chest', (x, y, z) => min(steg(x, y, z), lage(x, y, z)));
// Krawatte: Knoten zwischen den Kragenspitzen, darunter die Bahn über der Knopfleiste, nach unten breiter, unten spitz
const krawatte = an('chest', (x, y, z) => { if (z > -20) return 40; const w = mix2(12, 41, ss(480, 20, y)), sp = y < -20 ? (-20 - y) * 0.9 : 0, d = C1.leib(...hinC(x, y, z)) , falte = 1.4 * exp(-((x / 5) ** 2)) * ss(380, 460, y); return max(abs(d - 11 + falte) - 2.4, abs(x) - w + sp, y - 488, -62 - y); });
const knoten = an('chest', (x, y, z) => { const k = ss(476, 512, y), X = x / (12.5 + 7.5 * k), Y = (y - 496) / 19, Z = (z + 50 - (y - 496) * 0.55) / 12; return (sqrt(sqrt(X ** 4 + Y ** 4 + Z ** 4)) - 1) * 12; });
// Sakko: offen, Revers, aufgesetzte Kanten, zwei Pattentaschen, Brusttasche
const front = (y) => 26 + 40 * ss(150, 400, y) + 34 * ss(60, -110, y), revers = an('chest', (x, y, z) => { if (z > 30) return naht(x, 4, 2) * ss(420, 400, y); const f = front(y), a = abs(x) - f, br = 46 * ss(150, 300, y) * ss(470, 420, y) + 0.01, kerbe = ss(5, 2, abs(y - 392 + (a - 30) * 0.5)) * (a > 24 ? 1 : 0); let h = 4.5 * ss(br, br - 4, a) * ss(150, 170, y) * (1 - kerbe); h += 1.4 * ss(6, 2, a); h += 3.2 * ss(66, 62, abs(abs(x) - 104)) * ss(20, 17, abs(y - 26 - 0.08 * abs(x))) * ss(-10, -30, z); h += x < 0 ? 1.6 * ss(46, 43, abs(x + 112)) * ss(10, 8, abs(y - 312 + 0.1 * x)) : 0; return h; });
const m2 = (K) => { const f = (A) => an('fore' + A.S, (x, y, z) => 1.6 * exp(-(((y + 236) / 2) ** 2)) * 0 + (z > 20 ? 1.5 * [-232, -214, -196].reduce((s, q) => s + ss(6, 4, sqrt((y - q) ** 2 + (x + 14) ** 2)), 0) : 0)), l = f(K.L), r = f(K.A); return (x, y, z) => { const A = x < 0 ? K.L : K.A; return A.gE(x, y, z) > 60 ? (x < 0 ? l : r)(x, y, z) : 0; }; }, mk = m2(C2);
const lochS = nur(C2, { chest: (x, y, z) => max(-176 - y - 0.03 * abs(x), z < 0 ? front(y) - abs(x) : -99, kegel(480)(x, y, z)), fore: (x, y) => -246 - y }), sakko = tuch(C2, 7, lochS, (x, y, z) => revers(x, y, z) + mk(x, y, z), 14);

/** Grundformen für die Stoffsimulation (tools/blender/stoff.py), siehe anzug.mjs */
const armnaht = (K) => (x, y, z) => { const g = (x < 0 ? K.L : K.A).gS(x, y, z); return 1.2 * ss(-3, 3, g) * ss(26, 8, g); }, nA = armnaht(C1), nS = armnaht(C2), auge = (K, f) => { const l = an('foreL', (x, y, z) => f(-x, y, z)), r = an('foreR', f); return (x, y, z) => { const A = x < 0 ? K.L : K.A; return A.gE(x, y, z) > 40 ? (x < 0 ? l : r)(x, y, z) : 0; }; };
const endeH = auge(C1, (x, y) => ss(-190, -204, y)), endeS = auge(C2, (x, y) => 0.5 * ss(-215, -240, y)), hoch = an('chest', (x, y) => ss(400, 440, y)), bund = an('chest', (x, y) => ss(24, 2, y)), hochS = an('chest', (x, y) => ss(380, 430, y));
export const GRUND = {
  oberhemd: { b: [-520, 520, -80, 600, -360, 170], f: (x, y, z) => C1.f(x, y, z) - 4, loch: lochH, naht: (x, y, z) => leiste(x, y, z) + m1(x, y, z) + nA(x, y, z), fest: (x, y, z) => max(hoch(x, y, z), bund(x, y, z), endeH(x, y, z)), aus: () => 18, weite: 0.075, tief: 3 },
  sakko: { b: [-524, 524, -150, 600, -364, 200], f: (x, y, z) => C2.f(x, y, z) - 7, loch: lochS, naht: (x, y, z) => (z < 0 && y > 210 ? 0 : revers(x, y, z)) + mk(x, y, z) + nS(x, y, z), fest: (x, y, z) => max(hochS(x, y, z), endeS(x, y, z), z < 0 ? 0.75 * ss(-60, -20, lochS(x, y, z)) : 0), aus: () => 13, weite: 0.035, tief: 4, steif: 6 },
};
const krawatteF = (x, y, z) => min(krawatte(x, y, z), knoten(x, y, z));
const B = [-520, 520, -80, 600, -360, 170];
export default {
  hemdL: { ...lang, b: B, g: 4, tol: 0.75, len: 70, ltol: 5, h: 3 }, hemdK: { ...kurz, b: B, g: 4, tol: 0.75, len: 70, ltol: 5, h: 3 }, hemdT: { ...fetzen, b: B, g: 4, tol: 0.75, len: 70, ltol: 5, h: 3 },
  jackeZ: { ...jackeZ, b: B, g: 4.2, tol: 0.8, len: 70, ltol: 5, h: 3 },
  einsatz: { ...einsatz, b: [-130, 130, 20, 600, -190, 20], g: 3, tol: 0.5, len: 60, ltol: 4, h: 2.2 },
  oberhemd: { ...oberhemd, b: B, g: 3.8, tol: 0.6, len: 70, ltol: 5, h: 2.5 }, kragenH: { f: kragenH, b: [-130, 130, 510, 640, -90, 130], g: 1.8, tol: 0.35, len: 40, ltol: 2.5, h: 1.5 },
  kragenS: { f: kragenS, b: [-130, 130, 500, 620, -90, 130], g: 1.9, tol: 0.35, len: 50, ltol: 2.5, h: 1.6 },
  krawatte: { f: krawatteF, b: [-60, 60, 0, 600, -190, -20], g: 1.8, tol: 0.3, len: 60, ltol: 3, h: 1.6 },
  sakko: { ...sakko, b: [-524, 524, -150, 600, -364, 200], g: 4, tol: 0.65, len: 70, ltol: 5, h: 3 },
};
