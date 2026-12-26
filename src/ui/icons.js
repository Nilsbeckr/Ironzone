import * as THREE from 'three';
import { G } from '../core/context.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildAttachment, buildGunModel, buildGrenadeModel } from '../combat/guns/index.js';
import { GLASLICHT } from '../combat/guns/sights.js';
import { WEAPONS } from '../combat/weapons.js';
import { attKey, hasAtt } from '../combat/attachments.js';

// Bilder der Waffen für Menü, Inventar und Leiste. Grundwaffen, Granaten und einzelne Aufsätze liegen fertig in assets/waffen (aufgenommen mit tools/waffenbilder.js);
// nur eine Waffe MIT Aufsätzen entsteht hier bei Bedarf aus dem 3D-Modell – auf derselben Grafikkarten-Verbindung wie das Spiel, damit nichts doppelt im Speicher liegt.
const datei = (n) => `assets/waffen/${n}.webp`, fertig = new Map();

const raum = new WeakMap();
/** Umgebungslicht eines hellen Raums (Studio), einmal je Renderer berechnet */
export function raumlicht(r) { if (!raum.has(r)) { const pm = new THREE.PMREMGenerator(r); raum.set(r, pm.fromScene(new RoomEnvironment(), 0.04).texture); pm.dispose(); } return raum.get(r); }

let S = null;
function studio() {
  if (S) return S; const scene = new THREE.Scene(), licht = (f, i, x, y, z) => { const l = new THREE.DirectionalLight(f, i); l.position.set(x, y, z); scene.add(l); };
  scene.environment = raumlicht(G.renderer); scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3a3a, 1));
  licht(0xfff4e6, 2.3, 1.5, 3, 2.5); licht(0xffffff, 1, 0, 4, 0.5); licht(0x9fc4ff, 2.2, -2, 1.5, -2.5);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20); cam.position.set(0, 0, 5); cam.lookAt(0, 0, 0); return (S = { scene, cam });
}
/** Abbildung heller Werte wie THREE.NeutralToneMapping, danach sRGB */
const srgb = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
function abbilden(o, i, r, g, b) {
  const x = Math.min(r, g, b), ab = x < 0.08 ? x - 6.25 * x * x : 0.04; r -= ab; g -= ab; b -= ab; const p = Math.max(r, g, b);
  if (p > 0.76) { const n = 1 - 0.0576 / (p - 0.52), w = 1 - 1 / (0.15 * (p - n) + 1), k = n / p; r = r * k * (1 - w) + n * w; g = g * k * (1 - w) + n * w; b = b * k * (1 - w) + n * w; }
  o[i] = srgb(r); o[i + 1] = srgb(g); o[i + 2] = srgb(b);
}
/** Modell g seitlich aufnehmen: Zeichenfläche W × H mit durchsichtigem Grund. sicht: [Drehung, Neigung] für Aufsätze; fein: so viel größer gezeichnet und dann verkleinert */
export function aufnahme(g, { W = 560, H = 220, sicht = null, nade = false, fein = 1 } = {}) {
  const { scene, cam } = studio(), r = G.renderer, w = W * fein, h = H * fein, halb = new THREE.Group(), box = new THREE.Box3(), gr = new THREE.Vector3(), m = new THREE.Vector3();
  g.rotation.y = sicht ? sicht[0] : nade ? -0.6 : -Math.PI / 2 + 0.1; halb.rotation.x = sicht ? sicht[1] : nade ? 0.25 : 0.14; halb.add(g); scene.add(halb); halb.updateMatrixWorld(true);
  box.setFromObject(halb); box.getSize(gr); box.getCenter(m); const rand = nade ? 1.18 : 1.12, b2 = Math.max(gr.x, gr.y * W / H) * rand / 2, h2 = b2 * H / W;
  cam.left = m.x - b2; cam.right = m.x + b2; cam.top = m.y + h2; cam.bottom = m.y - h2; cam.updateProjectionMatrix();
  const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }), vor = r.getRenderTarget(), farbe = r.getClearColor(new THREE.Color()), deck = r.getClearAlpha(), gl = GLASLICHT.r, Z = new Uint16Array(w * h * 4);
  GLASLICHT.setScalar(1); r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, w, h, Z);   // Visierglas ist nachts gedimmt, im Bild nicht
  r.setRenderTarget(vor); r.setClearColor(farbe, deck); GLASLICHT.setScalar(gl); rt.dispose(); scene.remove(halb); halb.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  const f = THREE.DataUtils.fromHalfFloat, L = new Float32Array(Z.length); let hell = 0, n = 0; for (let i = 0; i < L.length; i++) L[i] = f(Z[i]);
  for (let i = 0; i < L.length; i += 4) if (L[i + 3] > 0.5) { hell += Math.min(1, L[i] * 0.2126 + L[i + 1] * 0.7152 + L[i + 2] * 0.0722); n++; }
  const k = Math.min(2.6, Math.max(0.9, (0.17 / Math.max(1e-3, hell / Math.max(1, n))) ** 0.62));   // schwarze Waffen länger belichten: auf dunklem Grund sonst kaum zu erkennen
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w; c.height = h; const D = x.createImageData(w, h), d = D.data;
  for (let y = 0; y < h; y++) for (let u = 0; u < w; u++) { const i = ((h - 1 - y) * w + u) * 4, j = (y * w + u) * 4, a = Math.min(1, L[i + 3]); if (a < 0.004) continue; abbilden(d, j, L[i] * k / a, L[i + 1] * k / a, L[i + 2] * k / a); d[j + 3] = a * 255; }
  x.putImageData(D, 0, 0); if (fein === 1) return c;
  const z = document.createElement('canvas'), q = z.getContext('2d'); z.width = W; z.height = H; q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, W, H); return z;
}
export const waffe = (id, att = null) => buildGunModel(WEAPONS[id].mesh || WEAPONS[id].model, true, true, att);
export const nade = (id) => buildGrenadeModel(id);
const AUF = { optic: [-Math.PI / 2 + 0.62, 0.24], muzzle: [-Math.PI / 2 + 0.45, 0.2], under: [-Math.PI / 2 + 0.55, 0.16], side: [-Math.PI / 2 + 0.7, 0.26], mag: [Math.PI / 2 - 0.75, 0.2] };
export const aufsatz = (slot, id, fein) => aufnahme(buildAttachment(slot, id), { W: 300, H: 190, sicht: AUF[slot], fein });

/** Bild einer Waffe (oder Granate: 'frag', 'smoke'), auf Wunsch mit ihren Aufsätzen (einmal aufgenommen, dann gemerkt) */
export function iconFor(id, att = null) {
  if (!hasAtt(att)) return datei(id); const k = id + ':' + attKey(att);
  if (!fertig.has(k)) { try { fertig.set(k, aufnahme(waffe(id, att)).toDataURL()); } catch (e) { console.error(e); return datei(id); } }
  return fertig.get(k);
}
/** Bild eines einzelnen Aufsatzes */
export const attIcon = (slot, id) => datei(`${slot}_${id}`);
