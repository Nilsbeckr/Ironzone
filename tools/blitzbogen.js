// Entwickler-Werkzeug: Mündungsfeuer in allen Stufen, wie es der Spieler sieht und von der Seite. index.html?test&map=industrie&bots=0
//   const Z = await import('/tools/blitzbogen.js');
//   await Z.ego('a.jpg', ['sturmgewehr', 'ak'], { ads: false, alter: [0, 0.35, 0.7], schuss: 1 })     – je Waffe eine Zeile, je Alter (0…1) eine Spalte
//   await Z.seite('b.jpg', ['hider', 'brake', 'ball'], { alter: [0, 0.35, 0.7], winkel: 90, W: 500 })   – Feuer allein, von der Seite (winkel 0 = von hinten)
import { to } from './waffenstudio.js';
import * as B from './spielbild.js?v=3';
const G = window.G;
const canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
const ORT = { von: [-4, 30], nach: [-4, 0, 1.6] };
const text = (x, t, X, Y) => { x.font = '18px sans-serif'; x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 3; x.strokeText(t, X + 8, Y + 22); x.fillText(t, X + 8, Y + 22); };
export async function ego(name, ids, o = {}) {
  const A = o.alter || [0, 0.35, 0.7], W = o.W || 520, H = Math.round(W * 9 / 16), n = o.schuss || 1, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * A.length * n; c.height = H * ids.length;
  for (let r = 0; r < ids.length; r++) {
    await B.bild('_leer.jpg', { ...(o.ort || ORT), waffe: ids[r], att: o.att, ads: o.ads, W: 320 });
    const P = G.player, S = P.s, vm = P.vm, p0 = S.pos.clone();
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < 40; i++) { S.pos.copy(p0); S.vel.set(0, 0, 0); G.debugStep(1); }
      const w = S.weapon; w.mag = Math.max(w.mag, 5); w.cool = 0; w.nextShot = 0; const ok = w.fire(S, true); if (ok) P.onShot(w);
      const f = vm.vf; let t = f.max;
      for (let i = 0; i < A.length; i++) {
        const soll = f.max * (1 - A[i]) - 1e-4; G.debugStep(1, Math.max(1e-4, t - soll)); t = soll; G.debugStep(0);
        const src = canvas(), a = o.aus || [0.4, 0.4, 0.3, 0.3]; x.drawImage(src, a[0] * src.width, a[1] * src.height, a[2] * src.width, a[3] * src.height, (s * A.length + i) * W, r * H, W, H); text(x, `${ids[r]} ${A[i]}${ok ? '' : ' –'}`, (s * A.length + i) * W, r * H);
      }
    }
  }
  await to(name, c); return 'ok';
}
export async function seite(name, arten, o = {}) {
  const A = o.alter || [0, 0.35, 0.7], W = o.W || 420, H = Math.round(W * 0.7), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * A.length; c.height = H * arten.length;
  await B.bild('_leer.jpg', { ...(o.ort || ORT), waffe: 'messer', W: 320 }); const C = G.camera, V = C.position.constructor, wf = G.effects.wf, u = (o.winkel ?? 90) * Math.PI / 180;
  const f3 = C.getWorldDirection(new V()), r3 = new V(1, 0, 0).applyQuaternion(C.quaternion), d = f3.clone().multiplyScalar(Math.cos(u)).addScaledVector(r3, Math.sin(u)), L = o.laenge || 0.28;
  for (let r = 0; r < arten.length; r++) {
    const p = C.position.clone().addScaledVector(f3, o.weite || 1.1).addScaledVector(d, -L * 0.45), f = wf.fire(p, d, arten[r], L); let t = f.max;
    for (let i = 0; i < A.length; i++) { const soll = f.max * (1 - A[i]) - 1e-4; f.update(t - soll); t = soll; G.debugStep(0); const src = canvas(), h = (o.hoehe || 0.34) * src.height, w = h / 0.7; x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, i * W, r * H, W, H); text(x, `${arten[r]} ${A[i]}`, i * W, r * H); }
    f.t = 0; f.update(0);
  }
  await to(name, c); return 'ok';
}
/** Kosten eines Blitzes im Ego-Bild (ms je Bild, abwechselnd mit und ohne) */
export async function kosten(waffe = 'ak', ads = true, o = {}) {
  await B.bild('_leer.jpg', { ...ORT, waffe, ads, W: 320 }); const Q = await import('./bildzeit.js?v=3'), vm = G.player.vm, f = vm.vf, up = f.update; G.paused = true;
  vm.gun.userData.muzzle.getWorldPosition(f.p); f.d.set(0, 0, -1).transformDirection(vm.gun.matrixWorld); f.fire(f.p.clone(), f.d.clone(), o.art || 'schraeg', o.laenge || 0.22, 0.95); f.t = f.max * 0.8; f.update(0); f.update = () => {};
  const r = Q.ab(() => { f.m.visible = true; }, () => { f.m.visible = false; }, { pr: 1.25, ...o }); f.update = up; f.t = 0; f.update(0); G.paused = false; return r;
}
