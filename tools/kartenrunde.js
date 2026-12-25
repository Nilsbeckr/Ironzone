// Entwickler-Werkzeug: eine Karte nach dem Umbau prüfen. const R = await import('/tools/kartenrunde.js'); await R.runde('forest', [[[x, z, h], [x, z, h], fov], …])
// Wartet, bis die Karte steht, zeichnet Plan (<id>_plan.jpg) und Ansichten (<id>_1.jpg, Höhen über Grund) und liefert die Kennzahlen; Kampagne: zusätzlich missionstest.pruef()
import * as P from './kartenplan.js';
import * as HB from './hallenbild.js';
const G = window.G;
export async function runde(id, L, { cols = 2, W = 1000, H = 562, nr = 1, plan = true } = {}) {
  for (let i = 0; i < 100 && !(G.nav && G.player && G.running); i++) await new Promise((r) => setTimeout(r, 200)); if (!G.nav) return 'Karte lädt nicht'; G.settings.vol = 0.02; if (G.horde) G.horde.update = () => {}; const g = (x, z) => G.terrain.heightAt(x, z);
  if (plan) await P.plan(id + '_plan.jpg', 1300, { nav: true, gitter: G.map.size > 400 ? 50 : 20 });
  await HB.bild(`${id}_${nr}.jpg`, L.map(([a, b, f = 68]) => [[a[0], g(a[0], a[1]) + a[2], a[1]], [b[0], g(b[0], b[1]) + b[2], b[1]], f]), cols, W, H);
  const z = P.zahlen(); return { orte: z.orte, gebiete: z.gebiete.slice(0, 4), begehbar: z.begehbar, basen: (G.map.bases ?? []).map((q) => G.nav.erreichbar(q.x, q.z)), haeuser: z.haeuser, kollider: z.kollider };
}
