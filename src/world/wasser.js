import { G } from '../core/context.js';

// Wasserstände: Die Karte hat höchstens einen allgemeinen Pegel (map.waterLevel: Meer, Fluss). Seen darüber (Stausee) stehen in map.seen = [{ y, form: [[x, z], …] }].
// Brücken über tiefen Stellen (map.bruecken = [{ x, z, yaw, L, W, y }], L längs der lokalen x-Achse) gelten für die Wegsuche als Boden.
const drin = (P, x, z) => { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [c, e] = P[j]; if ((b > z) !== (e > z) && x < (c - a) * (z - b) / (e - b) + a) d = !d; } return d; };
/** Wasserspiegel an der Stelle (−99: hier ist kein Wasser) */
export function wasserHoehe(x, z, map = G.map) { if (map?.seen) for (const s of map.seen) if (drin(s.form, x, z)) return s.y; return map?.waterLevel ?? -99; }
/** alle Pegel der Karte */
export const pegel = () => { const M = G.map; return M._pegel || (M._pegel = [...(G.water && !M.seen ? [G.water.position.y] : []), ...(M.seen ? [...(M.waterLevel !== undefined ? [M.waterLevel] : []), ...M.seen.map((s) => s.y)] : [])]); };
/** Brücke über der Stelle oder null */
export function brueckeAn(x, z) { const L = G.map?.bruecken; if (L) for (const b of L) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z; if (Math.abs(dx * c - dz * s) < b.L / 2 && Math.abs(dx * s + dz * c) < b.W / 2) return b; } return null; }
