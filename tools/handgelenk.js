// Entwickler-Werkzeug: Knick der Handgelenke messen (Grad zwischen Unterarm und Handrichtung Handgelenk -> Fingerwurzeln). Natürlich sind bis etwa 45°.
//   const H = await import('/tools/handgelenk.js'); H.ego(ids) / H.figur(b, ids)
import * as THREE from 'three';
import { Weapon } from '../src/combat/weapons.js';
const G = window.G, deg = (a) => Math.round(a * 180 / Math.PI);
/** Handrichtung im Handrahmen: Handgelenk -> Mitte der Fingerwurzeln */
const achse = (w, r, s) => new THREE.Vector3((r + 0.0125) * Math.cos(0.26), 0, -s * (r + 0.0125) * Math.sin(0.26)).sub(w).normalize();
export function figur(b, ids) {
  const out = {};
  G.camera.position.copy(b.pos).add(new THREE.Vector3(2, 1.6, 2));   // nah genug, sonst rechnet die Figur nicht jedes Bild
  for (const id of ids) {
    b.weapons = [new Weapon(id)]; b.wi = 0; b.alive = true; b.down = null; b.sprinting = false; b.attachGun(); const row = {}, ell = [];
    for (const [n, low, ads] of [['aim', 0, false], ['ads', 0, true], ['low', 1, false]]) {
      for (let k = 0; k < 90; k++) { b.lastThreatTime = low ? -99 : G.time; b.ads = ads; b.animate(1 / 60); }
      ell.push(b.arms.map((A) => deg(new THREE.Vector3(0, 1, 0).applyQuaternion(A.up.quaternion).angleTo(new THREE.Vector3(0, -1, 0).applyQuaternion(A.fore.quaternion)))).join('/'));   // Innenwinkel der Ellbogen (180 = gestreckt)
      row[n] = b.arms.map((A) => { if (!A.hq) return null; const r = { griff: 0.019, kurz: 0.019, unter: 0.039, senkrecht: 0.016, um: 0.036, faust: 0.0128 }[A.form] || 0.03, d = achse(A.w, r, A.s).applyQuaternion(A.hand.quaternion); return deg(d.angleTo(new THREE.Vector3(0, -1, 0))); }).join('/');
    }
    row.ell = ell.join(' '); row.gun = b.gun.position.toArray().map((v) => +v.toFixed(3)).join(','); out[id] = row;
  }
  return out;
}
export function ego(ids) {
  const V = G.player.vm || G.viewmodel || G.player.viewmodel, out = {};
  for (const id of ids) {
    G.debugGive(id); const row = {};
    for (const [n, a] of [['hip', false], ['ads', true]]) { G.player.adsToggle = a; G.debugStep(70);
      row[n] = ['l', 'r'].map((k) => { const A = V.arms[k], h = A.hand, d = achse(h.wristL, h.r, h.side).applyQuaternion(h.root.quaternion), f = new THREE.Vector3(0, -1, 0).applyQuaternion(A.fore.quaternion); return deg(d.angleTo(f)); }).join('/'); }
    out[id] = row;
  }
  return out;
}
