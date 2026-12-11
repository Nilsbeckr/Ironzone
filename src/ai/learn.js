import { G } from '../core/context.js';

// Begrenztes Lernen der Gegner über ein Gefecht hinweg (gilt für alle Bots gemeinsam, beginnt in jeder Runde neu).
// Die Bots merken sich, von wo aus der Spieler schießt, und erwarten ihn dort eher; dazu eine „Form“, die steigt,
// wenn der Spieler sie dominiert, und fällt, wenn sie ihn ausschalten. Alles ist gedeckelt und wird vergessen:
// die Bots werden nie besser als ihre Schwierigkeitsstufe plus ein kleiner Zuschlag.

const CELL = 12;              // m: Raster für die Stellungen des Spielers
const HALF_LIFE = 120;        // s: Erinnerung an eine Stellung halbiert sich
const MAX_SPOTS = 24;
export const FORM_MAX = 0.12, FORM_MIN = -0.2;   // höchstens 12 % genauer und schneller, höchstens 20 % schwächer

let match = null, spots = new Map(), form = 0, formT = 0;

function check() {
  if (G.match !== match) { match = G.match; spots = new Map(); form = 0; formT = G.time; }
  // Form klingt langsam aus (Halbwertszeit 3 min): ein Lauf des Spielers wirkt nur eine Weile nach
  const dt = G.time - formT; if (dt > 0) { form *= Math.pow(0.5, dt / 180); formT = G.time; }
}
const keyOf = (x, z) => Math.round(x / CELL) + ',' + Math.round(z / CELL);
const weight = (sp) => sp.w * Math.pow(0.5, (G.time - sp.t) / HALF_LIFE);

export const Learn = {
  /** Spieler hat aus dieser Stellung einen Bot getroffen (kill = ausgeschaltet) */
  playerHit(pos, kill = false) {
    check();
    const k = keyOf(pos.x, pos.z);
    const sp = spots.get(k) || { x: pos.x, z: pos.z, w: 0, t: G.time };
    sp.w = Math.min(4, weight(sp) + (kill ? 1 : 0.35)); sp.t = G.time; sp.x += (pos.x - sp.x) * 0.3; sp.z += (pos.z - sp.z) * 0.3;
    spots.set(k, sp);
    if (spots.size > MAX_SPOTS) { let wk = null, ww = Infinity; for (const [kk, s] of spots) { const w = weight(s); if (w < ww) { ww = w; wk = kk; } } spots.delete(wk); }
    if (kill) form += 0.008 * (1 - form / FORM_MAX);           // langsam und abnehmend: nach 10 Abschüssen etwa die Hälfte der Grenze, die nie erreicht wird
  },
  /** ein Bot hat den Spieler ausgeschaltet */
  botKilledPlayer() { check(); form = Math.max(FORM_MIN, form - 0.05); },
  /** Faktor auf Zielfehler und Reaktionszeit: < 1 = besser */
  skillMul() { check(); return 1 - form; },
  form() { check(); return form; },
  /** wie sehr die Bots den Spieler an dieser Stelle erwarten (0 … 1) */
  expect(x, z) {
    check();
    let best = 0;
    for (const sp of spots.values()) { const d = Math.hypot(sp.x - x, sp.z - z); if (d < CELL * 1.2) best = Math.max(best, weight(sp) * (1 - d / (CELL * 1.2))); }
    return Math.min(1, best / 2);
  },
  /** bekannteste Stellung des Spielers in Reichweite (zum Hinschauen) oder null */
  likelySpot(x, z, maxD = 70) {
    check();
    let best = null, bw = 0.3;
    for (const sp of spots.values()) { const d = Math.hypot(sp.x - x, sp.z - z); if (d > maxD || d < 6) continue; const w = weight(sp); if (w > bw) { bw = w; best = sp; } }
    return best;
  },
};
