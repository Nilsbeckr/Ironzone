// Entwickler-Werkzeug: Verdeckt die Stützhand die Ziellinie? Blick durch Kimme und Korn, je Waffe ohne Aufsatz.
//   const T = await import('/tools/visiertest.js'); T.measure()  → höchster Punkt der Hand unter (−) oder über (+) der Ziellinie in Grad
//   T.sheet()  → Kontaktbogen aller Waffen (legt ihn über die Seite), T.sheet('seite') = von links, T.sheet('vorn') = von vorn
import * as THREE from 'three';
import { platzhalter } from '../src/core/schatten.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildGunModel } from '../src/combat/guns/index.js';
import { WEAPONS } from '../src/combat/weapons.js';
import { Hand, gloveMaterials, leftFrame, rightFrame, frameQuat } from '../src/actors/hands.js';
import { ADS_Z, EYE_UP } from '../src/actors/viewmodel.js';
let R = null, M = null, T_ = null;
/** Haltung zum Ausprobieren: { a: Winkel der Handfläche (−90 = genau darunter), curl, thumb, up, dy, dx, dr } */
export const tune = (o) => { T_ = o; };
export const ids = () => Object.keys(WEAPONS).filter((id) => { const d = WEAPONS[id]; return !d.melee && d.sight !== 'scope'; });
function build(id) {
  const d = WEAPONS[id], model = d.model, g = buildGunModel(d.mesh || model, true, true, null), ud = g.userData, root = new THREE.Group(); M = M || gloveMaterials(null); root.add(g);
  g.position.set(0, -(ud.sightY ?? 0.1) - (EYE_UP[model] || 0), ADS_Z[model] ?? -0.3);
  const hand = (F, side, opt) => { const h = new Hand(side, M); h.pose(F.r, opt); h.setFrame(F.o.clone().add(g.position), frameQuat(F.x.clone(), F.y.clone())); root.add(h.root); return h; };
  const L = ud.fore ? leftFrame(ud, model) : null; if (L && T_ && !/pistol|revolver|lmg/.test(model) && ud.foreKind !== 'griff') { const a = T_.a * Math.PI / 180; L.x.set(Math.cos(a), Math.sin(a), 0); L.curl = T_.curl; L.thumb = T_.thumb; L.thumbUp = T_.up; L.o.y += T_.dy || 0; L.o.x += T_.dx || 0; L.r += T_.dr || 0; if (T_.y) L.y.set(...T_.y); if (T_.pb != null) L.palmBend = T_.pb; }
  const l = L && hand(L, -1, { thumb: L.thumb, curl: L.curl, palmDrop: L.drop, thumbUp: L.thumbUp, palmBend: L.palmBend }), r = ud.grip && hand(rightFrame(ud, model), 1, { index: 0.9, thumb: rightFrame(ud, model).thumb, thumbUp: rightFrame(ud, model).thumbUp, palmDrop: rightFrame(ud, model).drop });
  root.updateMatrixWorld(true); return { root, g, ud, l, r, model };
}
/** höchster Punkt der linken Hand im Blickkorridor ±w Grad um das Korn, in Grad zur Ziellinie */
export function measure(w = 2.5) {
  const v = new THREE.Vector3(), out = {};
  for (const id of ids()) {
    const B = build(id); if (!B.l) { out[id] = 'keine Stützhand'; continue; } let mid = -99, wide = -99, topY = -99;
    B.l.root.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); if (v.z > -0.05) continue; const e = Math.atan2(v.y, -v.z) * 57.3, a = Math.abs(Math.atan2(v.x, -v.z)) * 57.3; if (a < w) mid = Math.max(mid, e); if (a < 10) wide = Math.max(wide, e); topY = Math.max(topY, v.y - B.g.position.y); } });
    const wr = B.l.wrist(new THREE.Vector3()).sub(B.g.position);   // Handgelenk zum Vorderschaft: links/rechts, Höhe, vor/zurück
    out[id] = { modell: B.model, gelenk: [wr.x, wr.y - B.ud.fore.y, wr.z - B.ud.fore.z].map((q) => +q.toFixed(3)), gelenkVisier: +(wr.y - (B.ud.sightY ?? 0.1)).toFixed(3), mitte: +mid.toFixed(1), rand: +wide.toFixed(1), handOben: +topY.toFixed(3), visier: +(B.ud.sightY ?? 0.1).toFixed(3), schaftY: +B.ud.fore.y.toFixed(3), art: B.ud.foreKind || '' };
  }
  return out;
}
export function sheet(view = 'ziel', only = null, W = 300, H = 230) {
  if (!R) { R = platzhalter(new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })); R.toneMapping = THREE.NeutralToneMapping; }
  R.setSize(W, H, false); const L = only || ids(), n = Math.ceil(Math.sqrt(L.length * 0.9)), c = document.createElement('canvas'); c.width = W * n; c.height = H * Math.ceil(L.length / n); const x = c.getContext('2d');
  const pm = new THREE.PMREMGenerator(R), env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  L.forEach((id, i) => {
    const B = build(id), sc = new THREE.Scene(); sc.background = new THREE.Color(0xa9b8c6); sc.environment = env; const l = new THREE.DirectionalLight(0xffffff, 2); l.position.set(-1, 2, 1.5); sc.add(l, B.root);
    const cam = new THREE.PerspectiveCamera(view === 'ziel' ? 26 : 24, W / H, 0.01, 10), f = B.ud.fore ? B.ud.fore.clone().add(B.g.position) : new THREE.Vector3(0, 0, -0.5);
    if (view === 'seite') { cam.position.set(f.x - 0.75, f.y + 0.08, f.z + 0.1); cam.lookAt(f.x, f.y + 0.02, f.z + 0.1); } else if (view === 'vorn') { cam.position.set(f.x - 0.25, f.y + 0.08, f.z - 0.6); cam.lookAt(f.x, f.y + 0.02, f.z); } else if (view === 'rechts') { cam.position.set(f.x + 0.75, f.y + 0.08, f.z + 0.1); cam.lookAt(f.x, f.y + 0.02, f.z + 0.1); } else cam.lookAt(0, 0, -1);
    R.render(sc, cam); x.drawImage(R.domElement, (i % n) * W, Math.floor(i / n) * H); x.fillStyle = '#000'; x.font = '16px sans-serif'; x.fillText(id, (i % n) * W + 6, Math.floor(i / n) * H + 18);
  });
  const old = document.getElementById('visiertest'); if (old) old.remove(); c.id = 'visiertest'; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#222;z-index:99999'; document.body.append(c); return [c.width, c.height];
}
