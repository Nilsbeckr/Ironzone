// Entwickler-Werkzeug: Nahaufnahmen von Aufsätzen und Visieren im Studiolicht (für die Modellarbeit an Optiken, Laser, Kimme und Korn).
// Aufruf in der Konsole:  const A = await import('/tools/aufsatzstudio.js'); A.shot('sturmgewehr', { optic: 'holo' }, 'f34')
// focus: 'att' = alle Teile, die fitAttachments baut (Optik, Laser …), 'sight' = Visierlinie hinten bis vorn, oder [x, y, z, r].
import * as THREE from 'three';
import { platzhalter } from '../src/core/schatten.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildGunModel } from '../src/combat/guns/index.js';
import { WEAPONS } from '../src/combat/weapons.js';
import { Kit } from '../src/combat/guns/kit.js';

// Teile aus fitAttachments markieren (über den Aufrufstapel)
if (!Kit.prototype.__omA) {
  Kit.prototype.__omA = Kit.prototype.mesh;
  Kit.prototype.mesh = function (...a) { const m = this.__omA(...a); if (m && new Error().stack.includes('fitAttachments')) m.userData.isAtt = true; return m; };
}

let R2 = null, ENV = null;
const VIEWS = { f34: [0.75, 0.35, -0.75], r34: [-0.6, 0.35, 0.8], side: [1, 0.04, 0], left: [-1, 0.04, 0], front: [0.08, 0.06, -1], rear: [0.05, 0.05, 1], top: [0.1, 1, 0.12], low: [0.7, -0.35, -0.6] };

export function render(id, att = null, view = 'f34', focus = 'att', W = 1100, H = 760, zoomK = 1) {
  if (!R2) {
    R2 = platzhalter(new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })); R2.setPixelRatio(1); R2.toneMapping = THREE.NeutralToneMapping;
    const pm = new THREE.PMREMGenerator(R2); ENV = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  }
  R2.setSize(W, H, false); R2.setClearColor(0xaeb5bd, 1);
  const scene = new THREE.Scene(); scene.environment = ENV;
  scene.add(new THREE.HemisphereLight(0xdfe8f5, 0x3a3328, 0.7)); const l = new THREE.DirectionalLight(0xfff4e0, 2.2); l.position.set(1.2, 2.5, -0.8); scene.add(l);
  const g = buildGunModel(WEAPONS[id].mesh || WEAPONS[id].model, true, false, att);   // ungemischt: die Markierung der Aufsatzteile bleibt erhalten
  scene.add(g); g.updateMatrixWorld(true);
  const b = new THREE.Box3();
  if (Array.isArray(focus)) { b.setFromCenterAndSize(new THREE.Vector3(focus[0], focus[1], focus[2]), new THREE.Vector3(focus[3] * 2, focus[3] * 2, focus[3] * 2)); }
  else if (focus === 'sight') { const ud = g.userData, m = ud.mounts?.top; const y = ud.sightY ?? 0.08; b.set(new THREE.Vector3(-0.03, y - 0.04, (m?.z0 ?? -0.3) - 0.02), new THREE.Vector3(0.03, y + 0.02, (m?.z1 ?? 0.05) + 0.02)); }
  else { g.traverse((m) => { if (m.isMesh && m.userData.isAtt) b.expandByObject(m); }); if (b.isEmpty()) b.setFromObject(g); }
  const c = new THREE.Vector3(), s = new THREE.Vector3(); b.getCenter(c); b.getSize(s);
  const cam = new THREE.PerspectiveCamera(24, W / H, 0.002, 10);
  const d = new THREE.Vector3(...VIEWS[view]).normalize(), rad = s.length() * 0.5 / zoomK;
  cam.position.copy(c).addScaledVector(d, rad / Math.tan(cam.fov * Math.PI / 360) * 1.05); cam.lookAt(c);
  R2.render(scene, cam);
  g.traverse((m) => { if (m.isMesh) m.geometry.dispose(); });
  return R2.domElement;
}

/** Visierbild: Auge hinter der Waffe auf der Visierlinie (wie im Anschlag), schmaler Bildwinkel; oder schräg von oben hinten (view 'q') */
export function sightPic(id, att = null, W = 640, H = 440, view = 'eye') {
  render(id, att, 'f34', 'att', 4, 4);
  const scene = new THREE.Scene(); scene.environment = ENV;
  scene.add(new THREE.HemisphereLight(0xdfe8f5, 0x3a3328, 0.7)); const l = new THREE.DirectionalLight(0xfff4e0, 2.2); l.position.set(1.2, 2.5, -0.8); scene.add(l);
  const g = buildGunModel(WEAPONS[id].mesh || WEAPONS[id].model, true, false, att); scene.add(g); g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g), y = g.userData.sightY ?? 0.08, zr = b.max.z;
  const cam = new THREE.PerspectiveCamera(view === 'eye' ? 9 : 20, W / H, 0.002, 10);
  if (view === 'eye') { cam.position.set(0, y, zr + 0.06); cam.lookAt(0, y, -2); }
  else { cam.position.set(0.12, y + 0.12, zr + 0.18); cam.lookAt(0, y, (b.min.z + zr) / 2); }
  R2.setSize(W, H, false); R2.render(scene, cam);
  g.traverse((m) => { if (m.isMesh) m.geometry.dispose(); });
  return R2.domElement;
}

/** Aufnahme an den Bildempfänger (Port 8799) schicken */
export async function shot(name, id, att, view, focus, zoomK = 1) {
  const c = render(id, att, view, focus, 1100, 760, zoomK);
  const bl = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  await fetch('http://localhost:8799/' + name, { method: 'POST', body: bl });
  return name;
}

/** Mehrere Ansichten zu einem Bogen (2 × n) zusammensetzen und schicken */
export async function sheet(name, list, w = 640, h = 440) {
  const cols = 2, rows = Math.ceil(list.length / cols), out = document.createElement('canvas'); out.width = w * cols; out.height = h * rows;
  const x = out.getContext('2d');
  list.forEach(([id, att, view, focus, zk], i) => { const c = view === 'eye' || view === 'q' ? sightPic(id, att, w, h, view) : render(id, att, view, focus ?? 'att', w, h, zk ?? 1); x.drawImage(c, (i % cols) * w, Math.floor(i / cols) * h); });
  const bl = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.88));
  await fetch('http://localhost:8799/' + name, { method: 'POST', body: bl });
  return name;
}
