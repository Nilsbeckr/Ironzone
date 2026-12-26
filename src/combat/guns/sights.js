import * as THREE from 'three';

// Leuchtabsehen der Reflexvisiere und vergütete Gläser.
// Ein Rotpunkt- oder Holo-Absehen liegt optisch im Unendlichen: Es zeigt immer in Richtung der Visierachse, egal wo das Auge sitzt,
// und ist nur durch das Fenster zu sehen. Die Ego-Ansicht zeichnet es deshalb weit vorn auf der Visierachse (das Gehäuse verdeckt
// alles außerhalb des Fensters) und blendet es aus, sobald das Auge die Achse verlässt (aus der Hüfte).

const cache = {};
function tex(name, size, draw) {
  if (cache[name]) return cache[name];
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return (cache[name] = t);
}

/** Leuchtpunkt: scharf begrenzter Kern, sehr schmaler Saum, kaum Lichthof – ein echter Punkt wirkt klein und liegt im Glas,
 *  ein breiter Schein ließe ihn wie eine Kugel vor dem Visier schweben. core = Kernradius relativ zur halben Bildgröße */
function dotTex(core) {
  return tex('dot' + core, 128, (x, s) => {
    const c = s / 2, g = x.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,235,225,1)'); g.addColorStop(core * 0.45, 'rgba(255,120,95,1)'); g.addColorStop(core * 0.85, 'rgba(255,40,22,1)');
    g.addColorStop(core * 1.1, 'rgba(255,30,15,.35)'); g.addColorStop(core * 1.7, 'rgba(255,25,10,.05)'); g.addColorStop(Math.min(1, core * 2.4), 'rgba(255,20,10,0)'); g.addColorStop(1, 'rgba(255,20,10,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
  });
}
/** Holo-Absehen: Ring 65 MOA mit vier kurzen Strichen, 1-MOA-Punkt in der Mitte */
function holoTex() {
  return tex('holo', 256, (x, s) => {
    const c = s / 2, R = s * 0.36;
    x.globalCompositeOperation = 'lighter';
    const glow = (w, a) => { x.strokeStyle = w < 12 ? `rgba(255,120,95,${a})` : `rgba(255,45,25,${a})`; x.lineWidth = w; x.beginPath(); x.arc(c, c, R, 0, 7); x.stroke();
      for (const a2 of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) { x.beginPath(); x.moveTo(c + Math.cos(a2) * (R + w * 0.2), c + Math.sin(a2) * (R + w * 0.2)); x.lineTo(c + Math.cos(a2) * (R + s * 0.07), c + Math.sin(a2) * (R + s * 0.07)); x.stroke(); } };
    // (die Kachel erscheint nur etwa 40 Bildpunkte groß: Linien entsprechend kräftig, sonst verschwinden sie in den Mip-Stufen)
    glow(30, 0.07); glow(18, 0.2); glow(10, 0.95);
    const g = x.createRadialGradient(c, c, 0, c, c, s * 0.075);
    g.addColorStop(0, 'rgba(255,245,240,1)'); g.addColorStop(0.35, 'rgba(255,70,40,1)'); g.addColorStop(1, 'rgba(255,30,15,0)');
    x.fillStyle = g; x.fillRect(c - s * 0.075, c - s * 0.075, s * 0.15, s * 0.15);
  });
}

/** Absehen je Visier: ang = Bildwinkel der ganzen Kachel (rad), col = Leuchtfarbe (HDR, für den Lichthof im Bloom) */
export const RETICLES = {
  dot: { tex: () => dotTex(0.3), ang: 0.42 * Math.PI / 180, col: 4.5 },    // 2 MOA (Kern ≈ 7 MOA: am Bildschirm sonst kaum zu sehen)
  rmr: { tex: () => dotTex(0.34), ang: 0.42 * Math.PI / 180, col: 4.5 },   // 3,25 MOA
  holo: { tex: holoTex, ang: 1.5 * Math.PI / 180, col: 7 },                  // Ring 65 MOA = 1,08°
};

/** Kachel für die Ego-Ansicht (additiv, leuchtet über das Bloom) */
export function reticleMesh() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  m.renderOrder = -1; m.visible = false; m.frustumCulled = false;   // vor den (durchsichtigen) Gläsern zeichnen: das Glas liegt über dem Punkt, er sitzt optisch im Visier
  return m;
}

/** Helligkeit der Spiegelungen in allen Visiergläsern: im Dunkeln spiegelt sich nichts */
export const GLASLICHT = new THREE.Color(1, 1, 1);
/** Vergütetes Glas: in der Mitte klar, zum Rand hin leicht bläulich-violett gespiegelt, oben ein schwacher Lichtreflex */
export function lensMaterial(tint = [150, 185, 255], rect = false) {
  const t = tex('lens' + tint.join() + rect, 128, (x, s) => {
    const c = s / 2;
    if (rect) {   // Holo-Fenster: eben, gleichmäßig leicht getönt, zu den Kanten etwas dichter
      x.fillStyle = `rgba(${tint},0.05)`; x.fillRect(0, 0, s, s);
      for (const [x0, y0, x1, y1] of [[0, 0, s, 0], [0, 0, 0, s]]) { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(60,50,110,0.16)'); g.addColorStop(0.12, 'rgba(60,50,110,0)'); g.addColorStop(0.88, 'rgba(60,50,110,0)'); g.addColorStop(1, 'rgba(60,50,110,0.16)'); x.fillStyle = g; x.fillRect(0, 0, s, s); }
    } else {
      const g = x.createRadialGradient(c, c, 0, c, c, c);
      g.addColorStop(0, `rgba(${tint},0.02)`); g.addColorStop(0.7, `rgba(${tint},0.04)`); g.addColorStop(0.92, 'rgba(110,90,170,0.1)'); g.addColorStop(1, 'rgba(20,24,30,0.28)');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    }
    const h = x.createRadialGradient(c * 0.7, c * 0.55, 0, c * 0.7, c * 0.55, c * 0.5);
    h.addColorStop(0, 'rgba(255,255,255,0.1)'); h.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = h; x.beginPath(); x.arc(c, c, c * 0.95, Math.PI * 1.05, Math.PI * 1.6); x.arc(c, c, c * 0.72, Math.PI * 1.6, Math.PI * 1.05, true); x.fill();
  });
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false }); m.color = GLASLICHT; return m;
}
