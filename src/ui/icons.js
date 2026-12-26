import * as THREE from 'three';
import { platzhalter } from '../core/schatten.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildAttachment, buildGunModel, buildGrenadeModel } from '../combat/guns/index.js';
import { GLASLICHT } from '../combat/guns/sights.js';
import { WEAPONS } from '../combat/weapons.js';
import { attKey, hasAtt } from '../combat/attachments.js';

/** Waffenbilder: werden einmalig aus den detaillierten 3D-Modellen gerendert (PNG als Data-URL). */
export const ICONS = {};


let S = null;   // gemeinsamer Bild-Renderer (bleibt erhalten: Bilder für ausgerüstete Waffen entstehen bei Bedarf)
function studio() {
  if (S) return S;
  const W = 560, H = 220;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const r = platzhalter(new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }));
  r.setPixelRatio(1); r.setSize(W, H, false);
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.05;
  r.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3a3a, 1.0));
  const key = new THREE.DirectionalLight(0xfff4e6, 2.3); key.position.set(1.5, 3, 2.5); scene.add(key);
  const top = new THREE.DirectionalLight(0xffffff, 1.0); top.position.set(0, 4, 0.5); scene.add(top);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 2.2); rim.position.set(-2, 1.5, -2.5); scene.add(rim);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20);
  cam.position.set(0, 0, 5); cam.lookAt(0, 0, 0);
  return (S = { W, H, canvas, r, scene, cam });
}

function shoot(id, g, sicht = null) {   // sicht: [Drehung, Neigung, Breite, Höhe] für Aufsätze
  const { canvas, r, scene, cam } = studio(), [W, H] = sicht ? sicht.slice(2) : [S.W, S.H]; if (canvas.width !== W || canvas.height !== H) r.setSize(W, H, false);
  const box = new THREE.Box3(), size = new THREE.Vector3(), ctr = new THREE.Vector3();
  const pivot = new THREE.Group();
  const nade = id === 'frag' || id === 'smoke';
  g.rotation.y = sicht ? sicht[0] : nade ? -0.6 : -Math.PI / 2 + 0.1;
  pivot.rotation.x = sicht ? sicht[1] : nade ? 0.25 : 0.14;
  pivot.add(g); scene.add(pivot);
  pivot.updateMatrixWorld(true);
  box.setFromObject(pivot); box.getSize(size); box.getCenter(ctr);
  const aspect = W / H, m = nade ? 1.18 : 1.12;
  let w = size.x * m, h = size.y * m;
  if (w / h > aspect) h = w / aspect; else w = h * aspect;
  cam.left = ctr.x - w / 2; cam.right = ctr.x + w / 2; cam.top = ctr.y + h / 2; cam.bottom = ctr.y - h / 2;
  cam.updateProjectionMatrix();
  const gl = GLASLICHT.r; GLASLICHT.setScalar(1); r.clear(); r.render(scene, cam); GLASLICHT.setScalar(gl);   // Visierglas nachts gedimmt: im Bild nicht
  const url = canvas.toDataURL('image/png');
  scene.remove(pivot);
  pivot.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  return url;
}

export function renderIcons() {
  try { studio(); } catch (e) { return ICONS; }
  for (const id of Object.keys(WEAPONS)) ICONS[id] = shoot(id, buildGunModel(WEAPONS[id].mesh || WEAPONS[id].model, true));
  for (const id of ['frag', 'smoke']) ICONS[id] = shoot(id, buildGrenadeModel(id));
  return ICONS;
}

/** Bild einer Waffe mit ihren Aufsätzen (einmal gerendert, dann zwischengespeichert) */
export function iconFor(id, att) {
  if (!hasAtt(att)) return ICONS[id] || '';
  const k = id + ':' + attKey(att);
  if (!ICONS[k]) { try { ICONS[k] = shoot(id, buildGunModel(WEAPONS[id].mesh || WEAPONS[id].model, true, true, att)); } catch (e) { return ICONS[id] || ''; } }
  return ICONS[k];
}

const AUF = { optic: [-Math.PI / 2 + 0.62, 0.24], muzzle: [-Math.PI / 2 + 0.45, 0.2], under: [-Math.PI / 2 + 0.55, 0.16], side: [-Math.PI / 2 + 0.7, 0.26], mag: [Math.PI / 2 - 0.75, 0.2] };
/** Bild eines einzelnen Aufsatzes (einmal gerendert, dann zwischengespeichert) */
export function attIcon(slot, id) {
  const k = 'att:' + slot + ':' + id;
  if (!ICONS[k]) { try { ICONS[k] = shoot(k, buildAttachment(slot, id), [...AUF[slot], 300, 190]); } catch (e) { console.error(e); return ''; } }
  return ICONS[k];
}
