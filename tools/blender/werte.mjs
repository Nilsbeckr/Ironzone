// Werte der Grundform an gegebenen Punkten:  jsc -m werte.mjs -- anzug jacke <Datei mit JSON-Liste x,y,z,…>
// Ausgabe je Punkt: fest, aus, naht, weg, loch, Längsrichtung des Kleidungsstücks (3), Beuge 0…1 (Innenseite von Ellbogen und Knie, Achsel, Schritt: dort staucht sich der Stoff)
import { BIND, GRENZE, PUNKT, her, dreh } from '../../src/actors/bindung.js';
const [datei, teil, pfad] = [globalThis.arguments ?? scriptArgs].flat(); const M = await import(`../formen/figur/${datei}.mjs`), g = M.GRUND[teil], P = JSON.parse(readFile(pfad)), A = []; const r = (v) => Math.round(v * 100) / 100, k9 = (v) => Math.max(-90, Math.min(90, v));
const bein = teil.startsWith('hose'), ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, AX = {}; for (const n of Object.keys(BIND)) AX[n] = dreh(BIND[n], 0, 1, 0);
function lage(x, y, z) {
  const S = x < 0 ? 'L' : 'R', s = x < 0 ? -1 : 1, X = x / 1000, Y = y / 1000, Z = z / 1000, [a, b, g1, g2] = bein ? ['thigh', 'shin', 'huefte', 'knie'] : ['arm', 'fore', 'schulter', 'ellbogen'], h1 = GRENZE[g1 + S](X, Y, Z), h2 = GRENZE[g2 + S](X, Y, Z), t1 = ss(-0.03, 0.05, h1), t2 = ss(-0.05, 0.05, h2);
  const v = [0, 1, 2].map((i) => (i === 1 ? 1 - t1 : 0) + t1 * (AX[a + S][i] * (1 - t2) + AX[b + S][i] * t2)), l = Math.hypot(...v) || 1, q = her(BIND[b + S], X, Y, Z), innen = bein ? ss(0.0, 0.05, q[2]) : ss(0.005, -0.035, q[2]);
  let c = innen * Math.exp(-((h2 / 0.075) ** 2)) * (bein ? 0.75 : 1) * t1; const p = PUNKT[g1 + S];
  if (bein) c = Math.max(c, 0.55 * Math.exp(-(((Y + 0.085) / 0.07) ** 2)) * ss(0.02, -0.06, Z) * ss(0.02, 0.06, Math.abs(X)));   // Leiste
  else c = Math.max(c, 0.8 * Math.exp(-(((X - s * 0.185) / 0.06) ** 2 + ((Y - p[1] + 0.09) / 0.08) ** 2)));   // Achsel
  return [...v.map((q) => q / l), c];
}
for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; A.push(...[g.fest(x, y, z), g.aus(x, y, z), g.naht(x, y, z), g.weg ? k9(g.weg(x, y, z)) : -90, g.loch ? k9(g.loch(x, y, z)) : -90, ...lage(x, y, z)].map(r)); } print(JSON.stringify(A));
