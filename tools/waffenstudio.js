// Entwickler-Werkzeug: große Vergleichsbilder der Waffen im Studiolicht und aus der Ego-Ansicht (für die Arbeit an Formen und Oberflächen).
// Aufruf in der Konsole (Spiel mit ?test geladen):
//   const W = await import('/tools/waffenstudio.js');
//   await W.bogen('seite.jpg', ['sturmgewehr', 'ak'], 'side')       – mehrere Waffen untereinander
//   await W.nah('ar.jpg', 'sturmgewehr', [0.0, 0.04, -0.05, 0.09])  – Ausschnitt [x, y, z, Radius in m], view = 'r' rechts, 'l' links, 'fp', 'o' oben
//   await W.ego('ego.jpg', ['sturmgewehr', 'ak'], false)            – so sieht der Spieler die Waffe (true = im Visier)
// Die Bilder gehen an einen Empfänger auf 127.0.0.1:8799 (POST /name), ohne Empfänger liefert to() das Canvas zurück.
import * as THREE from 'three';
import { platzhalter } from '../src/core/schatten.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildGunModel } from '../src/combat/guns/index.js';
import { WEAPONS } from '../src/combat/weapons.js';

const VIEWS = { r: [1, 0.12, 0.05], l: [-1, 0.12, 0.05], side: [1, 0, 0], left: [-1, 0, 0], fp: [0.5, 0.5, 1], fpl: [-0.45, 0.5, 1], o: [0.15, 1, 0.35], v: [0.7, 0.35, -0.8], h: [0.25, 0.2, 1] };
let R = null, ENV = null;
const models = new Map();

function setup(W, H) {
  if (!R) {
    R = platzhalter(new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })); R.setPixelRatio(1); R.toneMapping = THREE.NeutralToneMapping;
    ENV = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture;
  }
  R.setSize(W, H, false); R.setClearColor(0x74777b, 1);
}
function model(id, att) {
  const key = id + JSON.stringify(att || {});
  if (!models.has(key)) models.set(key, buildGunModel(WEAPONS[id].mesh || WEAPONS[id].model, true, true, att));
  return models.get(key);
}
/** Eine Waffe zeichnen. focus = null (ganze Waffe) oder [x, y, z, r] */
export function bild(id, view = 'side', W = 1200, H = 420, focus = null, att = null) {
  setup(W, H);
  const scene = new THREE.Scene(); scene.environment = ENV; scene.environmentIntensity = 0.9;
  const l = new THREE.DirectionalLight(0xfffdf8, 2.4); l.position.set(view === 'l' || view === 'left' ? -1.4 : 1.4, 2.4, 0.9); scene.add(l);
  const rim = new THREE.DirectionalLight(0xbcd4ff, 0.9); rim.position.set(-1.5, 1, -2); scene.add(rim);
  const g = model(id, att); scene.add(g); g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g), c = new THREE.Vector3(), s = new THREE.Vector3(); b.getCenter(c); b.getSize(s);
  const d = new THREE.Vector3(...VIEWS[view]).normalize(), cam = new THREE.PerspectiveCamera(16, W / H, 0.01, 20), t = Math.tan(8 * Math.PI / 180);
  let rad;
  if (focus) { c.set(focus[0], focus[1], focus[2]); rad = focus[3]; } else rad = Math.max(s.z * 0.515 / (W / H), s.y * 0.54);
  cam.position.copy(c).addScaledVector(d, rad / t); cam.lookAt(c); R.render(scene, cam); scene.remove(g);
  return R.domElement;
}
export async function to(name, c) {
  const bl = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
  try { await fetch((new URLSearchParams(location.search).has('pruefung') ? '/__pruefung/' : 'http://127.0.0.1:8799/') + name, { method: 'POST', body: bl }); return name; } catch (e) { return c; }   // Empfänger: tools/kartentest.py --warte, sonst tools/bildempfang.py
}
/** Vergleichsblatt einer Waffe: rechte Seite, linke Seite, schräg von hinten, vorn, oben und das Visierbild */
export async function sechs(name, id, att = null, W = 1000, H = 600) { const c = document.createElement('canvas'), x = c.getContext('2d'), V = ['side', 'left', 'h', 'v', 'fpl', 'o']; c.width = W * 2; c.height = H * 3; V.forEach((v, i) => x.drawImage(bild(id, v, W, H, null, att), (i % 2) * W, Math.floor(i / 2) * H)); return to(name, c); }
export async function bogen(name, ids, view = 'side', W = 1200, H = 420, cols = 1) {
  const out = document.createElement('canvas'), x = out.getContext('2d'); out.width = W * cols; out.height = H * Math.ceil(ids.length / cols);
  ids.forEach((id, i) => { const X = (i % cols) * W, Y = Math.floor(i / cols) * H; x.drawImage(bild(id, view, W, H), X, Y); x.fillStyle = '#fff'; x.font = '20px sans-serif'; x.fillText(id, X + 10, Y + 26); });
  return to(name, out);
}
export const nah = (name, id, focus, view = 'r', W = 1400, H = 900, att = null) => to(name, bild(id, view, W, H, focus, att));
/** Ego-Ansicht aus dem laufenden Spiel (volle Auflösung, Ausschnitt rechts unten bzw. Mitte) */
export async function ego(name, ids, aim = false, W = 900, H = 600, cols = 2) {
  const G = window.G, S = await import('./spielbogen.js'); S.calm();
  const src = [...document.querySelectorAll('canvas')].filter((c) => c.id !== 'spielbogen').sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const out = document.createElement('canvas'), x = out.getContext('2d'); out.width = W * cols; out.height = H * Math.ceil(ids.length / cols);
  ids.forEach((e, i) => {
    const [id, att] = Array.isArray(e) ? e : [e]; G.debugGive(id, att); G.player.adsToggle = aim; G.debugStep(80);
    const f = aim ? 0.6 : 0.72, w = src.width * f, h = w * H / W, sx = aim ? (src.width - w) / 2 : src.width - w, sy = aim ? (src.height - h) * 0.5 : src.height - h, X = (i % cols) * W, Y = Math.floor(i / cols) * H;
    x.drawImage(src, sx, Math.max(0, sy), w, Math.min(h, src.height), X, Y, W, H); x.fillStyle = '#fff'; x.font = '20px sans-serif'; x.fillText(id, X + 10, Y + 26);
  });
  return to(name, out);
}

/** Prüfblatt einer Waffe: rechte und linke Seite groß, dazu schräg von vorn und aus Sicht des Schützen */
export async function blatt(name, id, att = null) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1600; c.height = 1800;
  for (const [v, X, Y, w] of [['side', 0, 0, 1600], ['left', 0, 600, 1600], ['v', 0, 1200, 800], ['fp', 800, 1200, 800]]) x.drawImage(bild(id, v, w, 600, null, att), X, Y);
  return to(name, c);
}
/** Mehrere Nahaufnahmen auf einem Bild: list = [[[x, y, z, Radius], Ansicht], …] */
export async function nahe(name, id, list, att = null, W = 800, H = 600) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * 2; c.height = H * Math.ceil(list.length / 2);
  list.forEach(([f, v], i) => x.drawImage(bild(id, v, W, H, f, att), (i % 2) * W, (i >> 1) * H)); return to(name, c);
}
