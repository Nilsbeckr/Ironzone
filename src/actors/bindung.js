// Bindehaltung der Figuren: Lage jeder Baugruppe, in der die durchgehende Kleidung geformt ist (tools/formen/figur/anzug.mjs) und in der die
// Ecken an die Knochen gebunden werden (haut.js). Meter, Ursprung = Beckenmitte, x rechts, y oben, −z vorn. Rein rechnerisch, ohne three.js.
// Gelenke leicht gebeugt, Arme etwas vor und neben dem Körper: so liegt die Haltung in der Mitte aller Bewegungen, der Stoff wird am wenigsten verzerrt.
const { cos, sin, sqrt, min, max, abs } = Math, D = Math.PI / 180;
const mul = (a, b) => { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return o; };
const rx = (a) => [1, 0, 0, 0, cos(a), -sin(a), 0, sin(a), cos(a)], rz = (a) => [cos(a), -sin(a), 0, sin(a), cos(a), 0, 0, 0, 1], EINS = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const an = (P, t, R) => ({ R: mul(P.R, R), t: hin(P, ...t) });
/** Baugruppe -> Bindehaltung */ export const hin = (B, x, y, z) => { const R = B.R, t = B.t; return [R[0] * x + R[1] * y + R[2] * z + t[0], R[3] * x + R[4] * y + R[5] * z + t[1], R[6] * x + R[7] * y + R[8] * z + t[2]]; };
/** Bindehaltung -> Baugruppe */ export const her = (B, x, y, z) => { const R = B.R, t = B.t; x -= t[0]; y -= t[1]; z -= t[2]; return [R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z]; };
/** Richtung drehen */ export const dreh = (B, x, y, z) => { const R = B.R; return [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z]; };

export const ARM = 0.29, HAND = -0.258;   // Länge des Oberarms, Handgelenk unter dem Ellbogen
export const BIND = { hips: { R: EINS, t: [0, 0, 0] } };
BIND.chest = an(BIND.hips, [0, 0.08, 0], EINS); BIND.head = an(BIND.chest, [0, 0.525, 0], EINS); BIND.helmet = BIND.head;
for (const s of [-1, 1]) {
  const S = s < 0 ? 'L' : 'R';
  const a = BIND['arm' + S] = an(BIND.chest, [s * 0.205, 0.44, 0.02], mul(rz(s * 34 * D), rx(18 * D))), f = BIND['fore' + S] = an(a, [0, -ARM, 0], rx(38 * D));
  BIND['hand' + S] = an(f, [0, HAND, 0], [s, 0, 0, 0, 0, s, 0, -1, 0]);   // Ruhelage der Hand (REST_HAND in body.js)
  const t = BIND['thigh' + S] = an(BIND.hips, [s * 0.1, -0.02, 0], mul(rz(s * 3.5 * D), rx(8 * D))), k = BIND['shin' + S] = an(t, [0, -0.45, 0], rx(-16 * D)); BIND['foot' + S] = an(k, [0, -0.44, 0], rx(8 * D));
}
/** Gelenke [Name, Eltern, Kind, Halbbreite des Übergangs auf der Seite der Eltern / des Kindes (m)]; in jedem Gelenk liegt ein gedachter Zwischenknochen mit halber Drehung */
export const GELENKE = [['taille', 'hips', 'chest', 0.05, 0.07], ['hals', 'chest', 'head', 0.055, 0.05]];
for (const S of ['L', 'R']) GELENKE.push(['schulter' + S, 'chest', 'arm' + S, 0.07, 0.11], ['ellbogen' + S, 'arm' + S, 'fore' + S, 0.085, 0.085], ['huefte' + S, 'hips', 'thigh' + S, 0.09, 0.13], ['knie' + S, 'thigh' + S, 'shin' + S, 0.1, 0.095], ['knoechel' + S, 'shin' + S, 'foot' + S, 0.06, 0.055]);
/** Handgelenk nackter Arme (Zombies): die Drehung der Hand verteilt sich auf den ganzen Unterarm */
for (const S of ['L', 'R']) GELENKE.push(['handgelenk' + S, 'fore' + S, 'hand' + S, 0.2, 0.03]);
export const TEILE = ['hips', 'chest', 'head', 'helmet', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
/** Drehpunkt eines Gelenks = Ursprung des Kindes */ export const PUNKT = Object.fromEntries(GELENKE.map(([n, , c]) => [n, BIND[c].t]));

// ---- Trennflächen: vorzeichenbehafteter Abstand (m) zur Grenze zwischen Eltern und Kind, positiv auf der Seite des Kindes
const nor = (v) => { const l = sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2); return v.map((q) => q / l); }, eb = (n, p) => { const d = n[0] * p[0] + n[1] * p[1] + n[2] * p[2]; return (x, y, z) => n[0] * x + n[1] * y + n[2] * z - d; };
const achse = (n) => dreh(BIND[n], 0, -1, 0), halb = (a, b) => nor(achse(a).map((v, i) => v + achse(b)[i]));
const strahl = (p, d) => (x, y, z) => { x -= p[0]; y -= p[1]; z -= p[2]; const l = max(0, x * d[0] + y * d[1] + z * d[2]); return sqrt((x - d[0] * l) ** 2 + (y - d[1] * l) ** 2 + (z - d[2] * l) ** 2); };
export const GRENZE = { taille: (x, y, z) => y - 0.115, hals: (x, y, z) => y - 0.605 + 0.02 - 0.35 * (z - 0.01) };
for (const s of [-1, 1]) {
  const S = s < 0 ? 'L' : 'R', da = achse('arm' + S), P = BIND['arm' + S].t, e1 = eb(nor([da[0] + s * 1.0, da[1] * 0.75, da[2] * 0.75]), [P[0] - s * 0.018, P[1], P[2]]), r1 = strahl(P, da), r2 = strahl(BIND['fore' + S].t, achse('fore' + S));
  GRENZE['schulter' + S] = (x, y, z) => min(e1(x, y, z), (0.105 - min(r1(x, y, z), r2(x, y, z))) * 5);   // auf dem Ärmel zählt der Abstand zur Schulterebene, am Rumpf daneben der Abstand zum Arm
  GRENZE['ellbogen' + S] = both(eb(halb('arm' + S, 'fore' + S), BIND['fore' + S].t), GRENZE['schulter' + S]);
  GRENZE['handgelenk' + S] = both(eb(achse('fore' + S), BIND['hand' + S].t), GRENZE['ellbogen' + S]);
  const dt = achse('thigh' + S), e2 = eb(nor([dt[0] + s * 0.5, dt[1], dt[2] * 0.4]), [s * 0.1, -0.05, 0]);
  GRENZE['huefte' + S] = (x, y, z) => { const u = s * x, t = max(0, -0.105 - y); return min(e2(x, y, z), u > 0 ? u + t : u - t); };   // unterhalb des Schritts sind die Beine getrennt: das andere Bein ist weit weg
  GRENZE['knie' + S] = both(eb(halb('thigh' + S, 'shin' + S), BIND['shin' + S].t), GRENZE['huefte' + S]);
  GRENZE['knoechel' + S] = both(eb(nor([0, -1, -0.55]), BIND['foot' + S].t), GRENZE['knie' + S]);
}
function both(f, g) { return (x, y, z) => min(f(x, y, z), g(x, y, z)); }
