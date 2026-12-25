import { wasserHoehe } from '../world/wasser.js';
import { G } from '../core/context.js';
import { leafSamples } from '../world/flora.js';

// Sehen: Welcher Anteil eines Körpers ist von einem Auge aus wirklich zu erkennen (0 … 1)?
// Gemessen wird an neun Punkten des Skeletts. Jeder Sehstrahl endet an Wänden, Stämmen und am Gelände und verliert
// unterwegs Licht an Laub, hohes Gras und Rauch. Die Laubdichte stammt aus der gezeichneten Baumform,
// die Grasdichte aus derselben Regel, nach der das Gras wächst: Was dich auf dem Bildschirm verdeckt, verdeckt dich auch für die Gegner.
// Prüfen lässt sich das mit tools/sichttest.js (vergleicht mit echten Bildpunkten).

const CELL = 8, DR = 0.3, DY = 0.4;              // m: Pflanzenraster, Ringe und Höhenstufen des Dichteprofils
const PARTS = [                                   // [Punkt a, Punkt b, Anteil dazwischen, Gewicht am sichtbaren Körper]
  [0, 0, 0, 0.12], [1, 2, 0.35, 0.22], [1, 2, 0.8, 0.18], [3, 3, 0, 0.09], [4, 4, 0, 0.09], [11, 11, 0, 0.09], [12, 12, 0, 0.09], [11, 13, 0.6, 0.06], [12, 14, 0.6, 0.06],
];
let map = null, cells = null, nx = 0, nz = 0, ox = 0, oz = 0, grassK = null, gn = 0, gh = 0;
const PROFILE = {};

/** Dichteprofil einer Pflanze: verdeckende Blattfläche je Kubikmeter, nach Abstand vom Stamm und Höhe */
function profile(kind, variant) {
  const key = kind + variant; if (PROFILE[key]) return PROFILE[key];
  const S = leafSamples(kind, variant); let R = 0, H = 0;
  for (let i = 0; i < S.length; i += 4) { R = Math.max(R, S[i]); H = Math.max(H, S[i + 1]); }
  const nr = Math.ceil(R / DR) + 1, ny = Math.ceil(H / DY) + 1, k = new Float32Array(nr * ny);
  for (let i = 0; i < S.length; i += 4) if (S[i + 1] > 0) k[Math.floor(S[i + 1] / DY) * nr + Math.floor(S[i] / DR)] += S[i + 2] * (0.637 * S[i + 3] + 0.12 * (1 - S[i + 3]));   // überwiegend waagerechte Blicke
  for (let y = 0; y < ny; y++) for (let r = 0; r < nr; r++) k[y * nr + r] /= Math.PI * ((r + 1) ** 2 - r * r) * DR * DR * DY;
  return (PROFILE[key] = { nr, ny, k, R: nr * DR, H: ny * DY });
}

function eintragen(p) {
  for (let cz = Math.max(0, Math.floor((p.z - p.R - oz) / CELL)); cz <= Math.min(nz - 1, Math.floor((p.z + p.R - oz) / CELL)); cz++)
    for (let cx = Math.max(0, Math.floor((p.x - p.R - ox) / CELL)); cx <= Math.min(nx - 1, Math.floor((p.x + p.R - ox) / CELL)); cx++) (cells[cz * nx + cx] || (cells[cz * nx + cx] = [])).push(p);
}
/** Ein Baum ist gefallen: seine Krone verdeckt oben nichts mehr, dafür verdecken die liegenden Zweige. neu: [{ x, y, z, R, H, k }] mit gleichmäßiger Dichte k */
export function faellen(it, neu = []) {
  if (!cells || map !== G.map) return; if (it && it.sicht) it.sicht.weg = true;
  for (const v of neu) { const nr = Math.ceil(v.R / DR) + 1, ny = Math.ceil(v.H / DY) + 1; eintragen({ x: v.x, y: v.y, z: v.z, s: 1, R: v.R, top: v.y + v.H, pr: { nr, ny, k: new Float32Array(nr * ny).fill(v.k), R: v.R, H: v.H }, n: 0 }); }
}
/** Pflanzen der Karte einsortieren; läuft einmal je Karte beim Laden */
export function build() {
  map = G.map; const b = map.bounds || { minX: -200, maxX: 200, minZ: -200, maxZ: 200 }, half = G.terrain ? G.terrain.size / 2 : 200;
  ox = Math.min(b.minX, -half); oz = Math.min(b.minZ, -half); nx = Math.ceil((Math.max(b.maxX, half) - ox) / CELL); nz = Math.ceil((Math.max(b.maxZ, half) - oz) / CELL);
  cells = new Array(nx * nz).fill(null);
  for (const g of G.flora ? G.flora.batches : []) for (const it of g.list) {
    const pr = profile(g.kind, it.variant), R = pr.R * it.s, p = { x: it.x, y: it.y, z: it.z, s: it.s, R, top: it.y + pr.H * it.s, pr, n: 0, weg: !!it.weg }; it.sicht = p; eintragen(p);
  }
  gn = G.terrain ? Math.ceil(G.terrain.size) : 0; gh = gn / 2; grassK = new Uint8Array(gn * gn);
}
/** wächst an dieser Stelle Gras? (Raster 1 m, wird beim ersten Hinsehen berechnet) */
function grassy(x, z) {
  const i = Math.floor(x + gh), j = Math.floor(z + gh); if (!G.grass || i < 0 || j < 0 || i >= gn || j >= gn) return false;
  const k = j * gn + i; if (!grassK[k]) grassK[k] = G.grass.grows(i - gh + 0.5, j - gh + 0.5) ? 2 : 1;
  return grassK[k] === 2;
}
/** verdeckende Halmfläche je Meter Weg in Höhe h über dem Boden (unten dicht, ab 0,75 m fast nichts) */
const grassAt = (h) => { const u = 1 - h / 0.75; return u > 0 ? 0.95 * u * u : 0; };

let stamp = 0;
/** Durchblick von a nach b: 1 = frei, 0 = verdeckt */
export function clearness(ax, ay, az, bx, by, bz, smoke = true) {
  if (map !== G.map) build();
  const W = G.world, dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); if (L < 0.05) return 1;
  const ux = dx / L, uy = dy / L, uz = dz / L, end = L - 0.05;
  let tau = 0, blocked = false;
  // Rauch
  if (smoke) for (const s of G.smokes) {
    if (s.r < 1) continue; const t = Math.max(0, Math.min(L, (s.x - ax) * ux + (s.y - ay) * uy + (s.z - az) * uz)), qx = ax + ux * t - s.x, qy = ay + uy * t - s.y, qz = az + uz * t - s.z;
    if (qx * qx + qy * qy * 2 + qz * qz < s.r * s.r) return 0;
  }
  // unter Wasser: von oben nicht zu sehen
  { const wa = wasserHoehe(ax, az), wb = wasserHoehe(bx, bz); if ((by < wb) !== (ay < wa)) return 0; }
  // feste Hindernisse: Bäume mit der sichtbaren Stammform (Laub wird unten genauer gerechnet)
  W.stamp++;
  W._walk(ax, az, bx, bz, (c) => { if (!blocked && (c.tag === 'tree' ? c.bullet : c.sight) && !c.leaf && W._rayCol(c, ax, ay, az, ux, uy, uz, end)) blocked = true; });
  if (blocked) return 0;
  // Gelände und Gras
  const T = G.terrain;
  if (T) {
    const top = T.maxH + 0.9, dens = G.grass ? G.grass.density || 0 : 0;
    for (let t = 0.4; t < end; t += 0.8) {
      const y = ay + uy * t; if (y > top) { if (uy >= 0) break; continue; }
      const x = ax + ux * t, z = az + uz * t, h = y - T.heightAt(x, z); if (h < 0) return 0;
      if (h < 0.75 && dens && grassy(x, z)) { tau += grassAt(h) * dens * 0.8; if (tau > 4) return 0; }
    }
  }
  // Laub: Weg durch jede Krone mit der Dichte an dieser Stelle
  stamp++;
  const dh = Math.hypot(ux, uz) || 1e-6; let cx = Math.floor((ax - ox) / CELL), cz = Math.floor((az - oz) / CELL); const ex = Math.floor((bx - ox) / CELL), ez = Math.floor((bz - oz) / CELL), sx = ux > 0 ? 1 : -1, sz = uz > 0 ? 1 : -1;
  const tdx = ux ? Math.abs(CELL / ux) : Infinity, tdz = uz ? Math.abs(CELL / uz) : Infinity;
  let tmx = ux ? ((ux > 0 ? (cx + 1) * CELL : cx * CELL) + ox - ax) / ux : Infinity, tmz = uz ? ((uz > 0 ? (cz + 1) * CELL : cz * CELL) + oz - az) / uz : Infinity;
  for (let n = Math.abs(ex - cx) + Math.abs(ez - cz) + 1; n > 0; n--) {
    const list = cx >= 0 && cz >= 0 && cx < nx && cz < nz ? cells[cz * nx + cx] : null;
    if (list) for (const p of list) {
      if (p.n === stamp || p.weg) continue; p.n = stamp;
      const px = p.x - ax, pz = p.z - az, m = (px * ux + pz * uz) / (dh * dh), qx = px - ux * m, qz = pz - uz * m, q2 = qx * qx + qz * qz; if (q2 > p.R * p.R) continue;
      const w = Math.sqrt(p.R * p.R - q2) / dh, t0 = Math.max(0, m - w), t1 = Math.min(end, m + w); if (t1 <= t0) continue;
      const N = Math.max(1, Math.ceil((t1 - t0) / (0.35 * p.s))), st = (t1 - t0) / N, P = p.pr;
      for (let i = 0; i < N; i++) {
        const t = t0 + (i + 0.5) * st, y = (ay + uy * t - p.y) / p.s; if (y < 0 || y >= P.H) continue;
        const r = Math.hypot(ax + ux * t - p.x, az + uz * t - p.z) / p.s; if (r >= P.R) continue;
        tau += P.k[Math.floor(y / DY) * P.nr + Math.floor(r / DR)] * st / p.s;
      }
      if (tau > 4) return 0;
    }
    if (tmx < tmz) { tmx += tdx; cx += sx; } else { tmz += tdz; cz += sz; }
  }
  return Math.exp(-tau);
}

const res = { v: 0, x: 0, y: 0, z: 0, head: 0 };
/** Sichtbarer Anteil des Körpers von e aus der Augenposition; dazu der Schwerpunkt des Sichtbaren (dorthin kann man zielen).
 *  Das Ergebnisobjekt wird wiederverwendet. quick: nach drei verdeckten Punkten abbrechen (meistens steht ohnehin eine Wand dazwischen) */
export function exposure(eye, e, quick = false) {
  const P = e.hb && e.hb.pts; res.v = res.head = 0; res.x = e.pos.x; res.y = e.pos.y + e.height() * 0.6; res.z = e.pos.z;
  if (!P || P.length < 15) { const c = clearness(eye.x, eye.y, eye.z, e.pos.x, e.pos.y + e.height() * 0.7, e.pos.z); res.v = c; return res; }
  let sx = 0, sy = 0, sz = 0;
  for (let i = 0; i < PARTS.length; i++) {
    const [a, b, t, w] = PARTS[i], A = P[a], B = P[b], x = A.x + (B.x - A.x) * t, y = A.y + (B.y - A.y) * t, z = A.z + (B.z - A.z) * t, c = clearness(eye.x, eye.y, eye.z, x, y, z) * w;
    res.v += c; sx += x * c; sy += y * c; sz += z * c; if (i === 0) res.head = c / w;
    if (quick && i === 3 && res.v < 1e-3) return res;
  }
  if (res.v > 1e-3) { res.x = sx / res.v; res.y = sy / res.v; res.z = sz / res.v; }
  return res;
}
/** Dunst: Kontrast eines Ziels in dieser Entfernung (1 = klar, 0 = im Nebel verschwunden) */
export function haze(d) { const E = G.map.env; return E && E.fogFar ? Math.max(0, Math.min(1, 1 - 0.85 * Math.max(0, d - E.fogNear) / (E.fogFar - E.fogNear))) : 1; }
/** Regel für tools/sichttest.js */
export const rule = (eye, e) => exposure(eye, e).v;
