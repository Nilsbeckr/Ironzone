// Laden, ohne das Bild anzuhalten: Dateien holen und neben dem Hauptfaden entpacken, größere Arbeiten in Häppchen zerlegen.
// Im Menü geht es nur weiter, wenn der Browser gerade nichts zu tun hat; sobald jemand ein Gefecht startet (eile), ohne Pause.
import { G } from './context.js';
import { werk } from './textur.js';

const BASIS = new URL('../../assets/', import.meta.url), K = new MessageChannel(), WARTET = [];
let eilig = false; K.port1.onmessage = () => WARTET.shift()();
export const eile = (an) => { eilig = an; };
/** dem Browser Luft lassen, bevor es weitergeht */
export const luft = () => new Promise((ok) => { if (!eilig && window.requestIdleCallback) return requestIdleCallback(ok, { timeout: 200 }); WARTET.push(ok); K.port2.postMessage(0); });

/** warten, bis der Browser einmal gezeichnet hat – höchstens 60 ms, denn in einem verdeckten Fenster zeichnet er kaum noch */
export const gezeichnet = () => new Promise((ok) => {
  const t0 = performance.now(), dran = (f) => { WARTET.push(f); K.port2.postMessage(0); }; let fertig = false; const ende = () => { if (!fertig) { fertig = true; ok(); } };
  requestAnimationFrame(() => dran(ende)); const schau = () => { if (!fertig) performance.now() - t0 > 60 ? ende() : dran(schau); }; dran(schau);
});

/** Bild aus assets/ holen und entpacken. kippen: erste Zeile unten (so erwartet es die Grafikkarte) · vormal: Farbe mit der Deckung malgenommen · groesse: [Breite, Höhe], falls die Seiten nicht durch vier teilbar sind. null, wenn es fehlt */
export async function bild(pfad, { kippen = true, vormal = false, groesse = null } = {}) {
  try {
    const r = await fetch(new URL(pfad, BASIS)); if (!r.ok) throw new Error(r.status);
    return await createImageBitmap(await r.blob(), { imageOrientation: kippen ? 'flipY' : 'none', premultiplyAlpha: vormal ? 'premultiply' : 'none', colorSpaceConversion: 'none', ...(groesse ? { resizeWidth: groesse[0], resizeHeight: groesse[1], resizeQuality: 'high' } : {}) });
  } catch (e) { console.error('Bild fehlt:', pfad, e); return null; }
}
const TEXTUREN = new Map();
/** Bild laden und gepackt auf die Grafikkarte legen, jede Datei nur einmal (o: siehe bild() und Texturwerk.packe). null, wenn es fehlt */
export function textur(pfad, o = {}) {
  if (!TEXTUREN.has(pfad)) TEXTUREN.set(pfad, bild(pfad, o).then(async (b) => { if (!b) return null; await luft(); const t = werk(G.renderer).packe(b, o); b.close(); return t; })); return TEXTUREN.get(pfad);
}
