// Entwickler-Werkzeug: Waffe mit beiden Händen frei im Raum, von mehreren Seiten – zeigt, ob Finger, Daumen und Handflächen wirklich anliegen.
//   const S = await import('/tools/griffbild.js'); await S.bogen('datei.jpg', ['sturmgewehr', 'pistole'], { seiten: ['l', 'r', 'u', 'o'] })
import * as THREE from 'three';
import { platzhalter } from '../src/core/schatten.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildGunModel } from '../src/combat/guns/index.js';
import { WEAPONS } from '../src/combat/weapons.js';
import { Hand, gloveMaterials, rightFrame, leftFrame, haltung, frameQuat } from '../src/actors/hands.js';
let R = null, ENV = null; const MAT = {};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Blickrichtungen: l links, r rechts, u von unten, o oben, v vorn, h hinten, a schräg hinten links (Auge des Schützen) */
const B = { l: [-1, 0.12, 0.15], r: [1, 0.12, 0.15], u: [-0.25, -1, 0.2], o: [-0.05, 1, 0.12], v: [-0.45, 0.25, -1], h: [-0.1, 0.25, 1], a: [-0.7, 0.55, 0.75], b: [0.75, 0.3, -0.6] };
export function bild(id, seite, wo = 'l', W = 640, H = 420, o = {}) {
  if (!R) { R = platzhalter(new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })); R.toneMapping = THREE.AgXToneMapping; R.toneMappingExposure = 1.25; const pm = new THREE.PMREMGenerator(R); ENV = pm.fromScene(new RoomEnvironment(), 0.04).texture; MAT.g = gloveMaterials(); }
  R.setSize(W, H, false); const d = WEAPONS[id], g = buildGunModel(d.mesh || d.model, true, true, o.att || {}), ud = g.userData, sc = new THREE.Scene(); sc.background = new THREE.Color(0x9aa3ae); sc.environment = ENV; sc.environmentIntensity = 0.9; const l = new THREE.DirectionalLight(0xfff4e4, 2.4); l.position.set(-1, 2, 0.6); sc.add(l, g);
  const F = { r: rightFrame(ud, d.model), l: ud.fore && !d.melee ? leftFrame(ud, d.model) : null };
  for (const k of ['r', 'l']) { if (!F[k] || (o.nur && o.nur !== k)) continue; const h = new Hand(k === 'r' ? 1 : -1, MAT.g); h.pose(F[k].r, haltung(F[k])); h.setFrame(F[k].o, frameQuat(F[k].x, F[k].y)); sc.add(h.root); }
  const z = F[wo] ? F[wo].o : F.r.o, cam = new THREE.PerspectiveCamera(22, W / H, 0.01, 10), v = V(...B[seite]).normalize(); cam.up.set(0, 1, Math.abs(v.y) > 0.9 ? -0.4 : 0).normalize(); cam.position.copy(z).addScaledVector(v, o.weit || 0.75); cam.lookAt(z); R.render(sc, cam); return R.domElement;
}
export async function bogen(name, ids, o = {}) {
  const W = o.W || 560, H = o.H || 400, S = o.seiten || ['l', 'r', 'u', 'a'], wo = o.wo || ['l'], c = document.createElement('canvas'); c.width = W * S.length * wo.length; c.height = H * ids.length; const x = c.getContext('2d');
  ids.forEach((id, j) => wo.forEach((w, k) => S.forEach((s, i) => { const X = (k * S.length + i) * W; x.drawImage(bild(id, s, w, W, H, o), X, j * H); x.fillStyle = '#000'; x.font = '18px sans-serif'; x.fillText(id + ' ' + w + s, X + 8, j * H + 20); })));
  await new Promise((r) => c.toBlob(async (b) => { await fetch('http://127.0.0.1:8799/' + name, { method: 'POST', body: b }); r(); }, 'image/jpeg', 0.9)); return c.width + 'x' + c.height;
}
