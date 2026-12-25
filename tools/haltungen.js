// Entwickler-Werkzeug: Soldat mit verschiedenen Waffen im Studio (Hände, Anschlag). H.blatt('name.jpg', [ids], { ads, view, box, pose(b) })
import { Weapon } from '../src/combat/weapons.js';
import * as K from './kartenstudio.js';
import * as T from './trefferstudio.js';
import { to } from './waffenstudio.js';
const G = window.G;
export const start = () => T.start();
export function blatt(name, ids, o = {}) {
  const b = o.b || T.bots[0], views = o.views || [[0.75, 0.15, -0.7], [-0.8, 0.05, -0.6]], W = o.W || 600, H = o.H || 600, cols = o.cols || 4, out = document.createElement('canvas'), x = out.getContext('2d');
  out.width = W * Math.min(cols, ids.length); out.height = H * views.length * Math.ceil(ids.length / cols);
  ids.forEach((id, i) => {
    T.place(b, -40, 2, 0); b.alive = true; G.camera.position.copy(b.pos).add({ x: 2, y: 1.6, z: 2 }); if (id) { b.weapons = [new Weapon(id, o.att)]; b.wi = 0; b.attachGun(); } if (o.stance) { b.stance = o.stance; }
    for (let k = 0; k < 90; k++) { b.lastThreatTime = o.low ? -99 : G.time; b.ads = o.ads ?? true; if (o.pre) o.pre(b); b.animate(1 / 60); }
    const root = b.root, par = root.parent; b.lodM.forEach((m) => { if (m.userData.lod) m.geometry = m.userData.lod[0]; }); b.bb.setLod(0); root.position.set(0, 0, 0); root.rotation.y = 0; root.updateMatrixWorld(true);
    views.forEach((v, j) => x.drawImage(K.studio(root, v, o.box || [0, 1.35, -0.28, 0.42], W, H), (i % cols) * W, (Math.floor(i / cols) * views.length + j) * H)); par.add(root); b.lod = -1;
  });
  return to(name, out);
}

/** Bewegung eines Soldaten von außen als Bilderbogen: was = 'wurf' oder 0/1/2 (Stich, Schnitt, Rückhand); zeiten in Sekunden, je Blickrichtung eine Zeile */
export function reihe(name, id, was, zeiten, { views = [[0.75, 0.15, -0.7], [-0.8, 0.1, -0.6]], W = 420, H = 480, box = [0, 1.35, -0.2, 0.62] } = {}) {
  const b = T.bots[0], out = document.createElement('canvas'), x = out.getContext('2d'); out.width = W * zeiten.length; out.height = H * views.length; x.font = '18px sans-serif';
  T.place(b, -40, 2, 0); b.alive = true; G.camera.position.copy(b.pos).add({ x: 2, y: 1.6, z: 2 }); b.weapons = [new Weapon(id)]; b.wi = 0; b.attachGun(); const setz = (t) => { if (was === 'wurf') b.wurfT = t < 0 ? 0 : G.time - t; else { b.stabKind = was; b.stabT = t < 0 ? 0 : G.time - t; } };
  const tick = (n) => { for (let k = 0; k < n; k++) { b.lastThreatTime = G.time; b.ads = false; b.animate(1 / 60); } }; setz(-1); tick(60); let vor = 0;
  zeiten.forEach((t, i) => {
    for (let u = vor; u <= t; u += 1 / 60) { setz(Math.max(0.001, u)); tick(1); } vor = t; const root = b.root, par = root.parent; b.lodM.forEach((m) => { if (m.userData.lod) m.geometry = m.userData.lod[0]; }); b.bb.setLod(0); root.position.set(0, 0, 0); root.rotation.y = 0; root.updateMatrixWorld(true);
    views.forEach((v, j) => { x.drawImage(K.studio(root, v, box, W, H), i * W, j * H); x.fillStyle = '#fff'; x.fillText(t.toFixed(2) + ' s', i * W + 8, j * H + 22); }); par.add(root); b.lod = -1;
  }); setz(-1); tick(2); return to(name, out);
}
