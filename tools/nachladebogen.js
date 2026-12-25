// Entwickler-Werkzeug: Nachladen Bild für Bild als Bilderbogen (Ego-Ansicht, aus dem laufenden Spiel: index.html?test&map=village&bots=0).
//   const N = await import('/tools/nachladebogen.js');
//   await N.bogen('ak.jpg', 'ak', { leer: true, n: 24 })      – n Bilder gleichmäßig über den Ablauf
//   await N.bogen('ak2.jpg', 'ak', { von: 0.5, bis: 0.7, n: 16 })   – Ausschnitt genauer
//   N.tempo('ak', true)                                       – Weg, Tempo und Ruck der linken Hand (Sprünge finden)
// Bilder gehen an den Empfänger auf 127.0.0.1:8799 (siehe waffenstudio.js).
import * as THREE from 'three';
import { to } from './waffenstudio.js';
const G = window.G;
const canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
function start(id, leer, att) {
  G.paused = false; G.player.s.damage = () => {}; G.player.adsToggle = false;
  if (!G.player.s.weapon || G.player.s.weapon.id !== id || att) G.debugGive(id, att); const w = G.player.s.weapon; w.reloadT = 0; w.shellMode = false; w.reserve = 200; w.mag = w.def.mag;
  for (let i = 0; i < 30; i++) G.debugStep.call(null, 1);
  w.mag = leer ? 0 : Math.max(1, w.def.mag - (w.def.shellReload ? 2 : 4)); w.cycleT = 0; w.startReload(); return w;
}
export async function bogen(name, id, { leer = false, n = 24, cols = 6, von = 0, bis = 1, W = 400, H = 290, att = null, nach = 0 } = {}) {
  const src = canvas(), out = document.createElement('canvas'), x = out.getContext('2d'); out.width = W * cols; out.height = H * Math.ceil(n / cols);
  const w = start(id, leer, att), T = w.reloadTotal, dt = T * (1 + nach) * (bis - von) / (n - 1); if (von > 0) for (let t = 0, h = 1 / 60; t < T * von; t += h) G.debugStep(1, Math.min(h, T * von - t));
  for (let i = 0; i < n; i++) {
    if (i) { const k = Math.max(1, Math.ceil(dt * 60)); G.debugStep(k, dt / k); } else G.debugStep(1, 1e-4);
    const k = Math.max(W / src.width, H / src.height), sw = W / k, sh = H / k, X = (i % cols) * W, Y = Math.floor(i / cols) * H; x.drawImage(src, src.width - sw, src.height - sh, sw, sh, X, Y, W, H);
    const s = `${id}${leer ? ' leer' : ''} ${(von + (bis - von) * (1 + nach) * i / (n - 1)).toFixed(3)}`; x.font = '17px sans-serif'; x.lineWidth = 3; x.strokeStyle = '#000'; x.fillStyle = '#fff'; x.strokeText(s, X + 6, Y + 18); x.fillText(s, X + 6, Y + 18);
  }
  return to(name, out);
}
/** linke Hand im Kameraraum: größtes Tempo (m/s) und größter Sprung der Richtung/Drehung je Bild */
export function tempo(id, leer) {
  const w = start(id, leer), V = G.player.vm, h = V.arms.l.hand.root, T = w.reloadTotal, L = [], q = new THREE.Quaternion(), p = new THREE.Vector3(); let t = 0;
  G.debugStep(1, 1e-4); p.copy(h.position); q.copy(h.quaternion);
  while (t < T - 1 / 60) { G.debugStep(1); t += 1 / 60; L.push([(t / T).toFixed(2), +(h.position.distanceTo(p) * 60).toFixed(2), Math.round(h.quaternion.angleTo(q) * 180 / Math.PI)]); p.copy(h.position); q.copy(h.quaternion); }
  return L.map((a) => a.join(':')).join(' ');
}
