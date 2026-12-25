// Schrotflinte: von Hand nachmodelliert nach „Remington 870 Police Magnum“ von 8sianDude (Sketchfab, CC BY 4.0), ohne Herstellerzeichen.
// z = mm ab Mündung, y = mm über der Laufachse.
import { ext, extz, rev, cylz, cylx, cyly, box, planes, U, SU, D, I, grow, both, rrect, circ, curve, loop, clamp, mix, ss } from './sdf.mjs';
const cut = (f, g) => I(0, f, g);

// ---------------------------------------------------------------- Gehäuse: ein Stück, flache Seiten, runder Rücken, hinten abfallend
const top = [[364, 12.6, 1], [545, 12.6], ...curve([[552, 12.5], [566, 10.6], [580, 5], [591, -2]], 5)];
const side = [...top, [581, -46, 1.5], [364, -46, 1.5]];
// Rückenhöhe über z für den runden Querschnitt
const hump = (z) => (z < 545 ? 12.6 : z < 566 ? mix(12.6, 10.6, ss(545, 566, z)) : mix(10.6, -2, clamp((z - 566) / 25) ** 1.15));
const dome = (x, y, z) => { const t = hump(z), q = Math.max(0, y - (t - 17)); return Math.sqrt(x * x + q * q) - 17.0 - 0.35 * clamp((-y - 5) / 40); };
let rc = I(0.6, ext(side, 60, 0), dome);
const port = rrect(379, 463, -15, 8.6, 9);
rc = D(0.9, rc, cut(ext(port, 60, 0), box(3, 60, -30, 60, 300, 520, 0)));                                     // Auswurföffnung, reicht in den Rücken
rc = D(0.5, rc, box(-12.6, 12.6, -60, -36, 384, 512, 3));                                                       // Ladeöffnung unten
rc = D(0.4, rc, cylz(14.2, 368, 480, { cy: -3, r: 0.5 }), cylz(10.6, 350, 380, { r: 0 }));
rc = D(0.9, rc, cylz(2.6, 300, 600, { cy: 13.9, r: 0 }));                   // Verschlussraum, Visiernut

// ---------------------------------------------------------------- Abzugsgruppe: Platte, schlanker Bügel mit ovaler Öffnung
const bow = loop([[590, -50], [591, -58], [586, -68], [572, -76.5], [552, -79.3], [534, -74.5], [521, -62], [511, -53.5], [520, -47], [556, -45], [580, -45.5]], 6);
const hol = loop([[583, -60], [577, -69.5], [563, -74.8], [547, -75], [533, -69], [525.5, -59.5], [530, -54.4], [550, -53.8], [570, -53.6], [580, -55]], 6);
let tg = SU(6, ext(bow, (z) => 5.2 + 3 * ss(570, 589, z), 1.6), ext([[430, -45.9], [430, -47.4, 1], [480, -49.2, 12], [516, -54, 4], [520, -45.9]], (z) => 5.4 + 4 * ss(512, 470, z), 1.2));
tg = SU(2.5, tg, box(-10.8, 10.8, -51, -45.9, 498, 590, 1.1));
tg = D(1.5, tg, ext(hol, 99, 0)); tg = I(0, tg, (x, y) => y + 45.9);
tg = SU(1.2, tg, cylx(4.6, -11.6, 11.6, -53.6, 583.5, 0.6));

// ---------------------------------------------------------------- Schaft und Pistolengriff in einem Stück (Kunststoff)
const stTop = curve([[566, -1.2], [590, -3], [602, -8.6], [622, -17], [650, -22.4], [700, -25.2], [780, -30], [914, -38.5], [934, -39.8]], 6), under = [[934, -180], [850, -145], [730, -97], [672, -74, 26]];
const gRear = curve([[655, -90], [663, -112], [675, -139], [688, -160]], 6), gFront = curve([[628, -164], [619.5, -146], [607, -112], [598, -84], [592.5, -62]], 6);
const stP = [...stTop, ...under, ...gRear, [693.5, -169.5, 5], [630, -175, 5], ...gFront, [587, -46, 1], [566, -46]];
const inGrip = (z, y) => ss(-66, -92, y) * ss(715, 685, z);
// Kolben im Querschnitt bauchig: in der Mitte am breitesten, nach oben und unten schmaler
const belly = (z, y) => { const t = mix(-20, -38.5, clamp((z - 640) / 274)), b = mix(-70, -172, clamp((z - 660) / 254)), m = mix(t, b, 0.42), h = (t - b) * 0.58; return ((y - m) / h) ** 2; };
const sw = (z, y) => { const s = 17 - 2 * ss(596, 640, z) + 7.4 * ss(680, 905, z) - 5.5 * ss(640, 760, z) * Math.min(1.4, belly(z, y)), g = 15.2 + 0.8 * ss(-95, -130, y) + 3 * ss(-148, -170, y); return mix(s, g, inGrip(z, y)); };
let st = ext(stP, sw, (z, y) => mix(14.6, 12.4 - 6 * ss(-158, -171, y), inGrip(z, y)));
st = I(0.3, st, (x, y, z) => (591.25 + (y + 2) * 0.2273 - z) * 0.975); st = I(0.7, st, (x, y, z) => z - 914);                                               // liegt bündig an der schrägen Gehäuserückseite an
st = D(0.8, st, ext([[640, -190], [640, -166], [680, -163], [680, -190]], 9, 4));                               // hohler Griffboden
st = D(0.2, st, cylx(1.2, -99, -15, -60, 900));
const pan = ext([...curve([[601.5, -84], [609, -108], [620, -138], [626, -155]], 5), [676, -148], ...curve([[673, -143], [662, -117], [653, -92]], 5), [643, -80, 6]], 99, 0, { fil: 4 });
const stip = I(0.4, grow(0.35, st), pan);
// Schaftkappe mit zwei Schrauben und umlaufender Fuge
let pad = ext([[895, -37.3], [936, -40.6, 5], [938, -108, 60], [934, -174.5, 5], [895, -164.5]], (z, y) => 22.4 - 5.5 * Math.min(1.4, belly(914, y)) - 0.4 * ss(920, 938, z), 13);
pad = I(0.6, pad, (x, y, z) => 914.6 - z);
pad = D(0.6, pad, (x, y, z) => Math.max(Math.abs(z - 919) - 0.9, -(Math.abs(x) - 60), -pad0(x, y, z) - 1.1));
function pad0(x, y, z) { return Math.max(Math.abs(x) - 22.4 + 5.5 * Math.min(1.4, belly(914, y)), Math.abs(y + 106) - 67); }
for (const y of [-58, -156]) pad = D(0.5, pad, cylz(4.4, 931, 950, { cy: y }));

// ---------------------------------------------------------------- Vorderschaft: Schale um das Magazinrohr, senkrechte Rippen, hinten hochgezogener Flansch
const uo = [[-21.5, -14.5, 3.5], [-22.6, -30], ...curve([[-21.6, -40], [-15.5, -50.5], [0, -54.6], [15.5, -50.5], [21.6, -40]], 5), [22.6, -30], [21.5, -14.5, 3.5]];
let fe = extz(uo, 122, 272, 2.6);
fe = SU(1.6, fe, extz(uo.map(([a, b, c]) => [a * 1.085, b < -15 ? b * 1.03 - 0.4 : -5.5, c]), 262.5, 274.5, 1.6));   // Flansch
fe = SU(3, fe, both(box(8, 21, -19, -11.2, 130, 262, 2)));                                                          // glatter Rücken neben dem Lauf
const ribs = (x, y, z) => { const n = 25, p = 4.4; let q = (z - 140) / p; q = (q - Math.round(clamp(q, 0, n - 1))) * p; return Math.max(Math.hypot(q, (Math.abs(x) - 24.4) * 0.6) - 1.75, Math.abs(y + 33.5) - 12.5); };
fe = D(0.45, fe, ribs, cylz(12.9, 100, 300, { cy: -30.5, r: 0 }), cylz(11.8, 100, 300, { r: 0 }));
fe = D(0.5, fe, box(-11, 11, -16, 10, 100, 300, 0.2));

// ---------------------------------------------------------------- Lauf-/Magazinschelle mit Riemenauge, Rampe mit Korn
let cl = SU(2.5, cylz(13.6, 36, 52, { r: 0.8 }), cylz(15.2, 36, 52, { cy: -30.5, r: 0.8 }), box(-7.5, 7.5, -22, -8, 36, 52, 0.8));
cl = SU(1, cl, box(8, 14.6, -19.5, -9.5, 37.5, 50.5, 1), ext(rrect(40, 48, -55, -42, 3.6), 3.6, 0.7));
cl = D(0.35, cl, cylz(10.75, 0, 99, { r: 0 }), cylz(12.4, 0, 99, { cy: -30.5, r: 0 }), box(0, 30, -15.1, -13.9, 0, 99, 0), cylx(1.7, -20, 20, -51.2, 44));
let fs = SU(1.4, cut(cylz(11.8, 8, 34, { r: 0.6 }), box(-6, 6, 6, 30, 0, 99, 0)), ext([[8.5, 9], [8.5, 13, 1], [12, 15.4, 1], [33, 11.4, 2], [33, 9]], 3.9, 0.7), ext([[11, 12], [11.6, 16.5, 0.5], [13.2, 16.5, 0.4], [20, 13], [20, 11]], 1.15, 0.25));
fs = D(0.1, fs, cylz(10.6, 0, 99, { r: 0 }));

export default {
  receiver: { f: rc, b: [-19, 19, -48, 15, 362, 594], g: 0.6 },
  trigger: { f: tg, b: [-14, 14, -82, -44, 428, 593], g: 0.6 },
  stock: { f: st, b: [-24, 24, -180, -1, 583, 915], g: 0.8, tol: 0.05 },
  stipple: { f: stip, b: [-20, 20, -160, -76, 596, 680], g: 0.7 },
  pad: { f: pad, b: [-24, 24, -177, -36, 913, 940], g: 0.7, tol: 0.05 },
  pump: { f: fe, b: [-26, 26, -59, -3, 120, 276], g: 0.55, tol: 0.04 },
  clamp: { f: cl, b: [-17, 17, -57, 15, 34, 54], g: 0.5 },
  ramp: { f: fs, b: [-7, 7, 5, 18, 6, 36], g: 0.4 },
};
