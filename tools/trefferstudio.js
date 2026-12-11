// Entwickler-Werkzeug: Treffer, Ragdolls und Lauf-Animation als Bildreihen prüfen.
// Aufruf in der Konsole einer Testkarte (index.html?test&map=village&mode=tdm&bots=6):  const S = await import('/tools/trefferstudio.js'); S.start();
import * as THREE from 'three';
import { AMMO } from '../src/combat/ballistics.js';
const G = window.G; export let bots = [];
export function start() {
  const P = G.player; G.debugSetQuality(2); G.testMode = true; G.hud.el.hud.style.display = 'none'; P.vmRoot.visible = false; G.match.update = () => {}; P.s.damage = () => {};
  bots = G.soldiers.filter((s) => s !== P.s); for (const s of bots) { s.brain = null; s.alive = false; s.root.visible = false; }
}
export function sheet(imgs, w) {
  document.getElementById('dbgw')?.remove(); const d = document.createElement('div'); d.id = 'dbgw'; d.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#222;width:100vw;height:100vh;display:flex;flex-wrap:wrap;align-content:flex-start;gap:2px'; document.body.appendChild(d);
  for (const u of imgs) { const i = new Image(); i.src = u; i.style.cssText = `width:${w}px;display:block`; d.appendChild(i); }
}
/** Einzelbild: Kameraposition, Blickpunkt, Bildwinkel, Seitenverhältnis */
export function snap(p, l, fov = 40, asp = null) {
  G.paused = true; G.player.vmRoot.visible = false; const c = G.camera; c.position.set(...p); c.up.set(0, 1, 0); c.lookAt(...l); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); G.debugStep(1);
  const cv = G.renderer.domElement, o = document.createElement('canvas'), h = cv.height, w = asp ? h * asp : cv.width; o.height = 520; o.width = Math.round(520 * w / h); o.getContext('2d').drawImage(cv, (cv.width - w) / 2, 0, w, h, 0, 0, o.width, o.height); G.paused = false; return o.toDataURL('image/jpeg', 0.9);
}
export function place(s, x, z, yaw = 0) { s.spawn(x, z, yaw); s.vel.set(0, 0, 0); s.root.visible = true; s.animate(0.016); s.updateHitboxes(); }
export function clean() { for (const s of bots) { s.alive = false; s.root.visible = false; } G.ragdolls.clear(); G.effects.gore.clear(); }
/** Schuss auf eine Zone; ak = Munition, v = Auftreffgeschwindigkeit, off = Versatz, dir = Richtung */
export function shoot(b, ak, v, zone, off, dir) {
  const A = AMMO[ak], d = new THREE.Vector3(...dir).normalize(), P = b.hb.pts, c = zone === 'head' ? P[0] : zone === 'torso' ? P[1].clone().lerp(P[2], 0.3) : zone === 'leg' ? P[9].clone().lerp(P[11], 0.6) : P[5].clone();
  const aim = c.clone().add(new THREE.Vector3(...off)), o = aim.clone().addScaledVector(d, -1.2), r = b.raycast(o.x, o.y, o.z, d.x, d.y, d.z, 3), pt = r ? o.clone().addScaledVector(d, r.t) : aim;
  return b.onBulletHit({ ammo: A, vel: d.clone().multiplyScalar(v), owner: null, weapon: 'x' }, 0.5 * A.mass * v * v, zone, pt.x, pt.y, pt.z, d.x, d.y, d.z);
}
/** Bildreihe eines Treffers. opt: X, Z, yaw, vel, hp, fov, asp, ly, steps (Vorlauf), follow */
export function seq(b, ak, v, zone, off, dir, times, cam, opt = {}) {
  if (!opt.keep) clean(); const X = opt.X ?? -40, Z = opt.Z ?? 2; place(b, X, Z, opt.yaw || 0); if (opt.vel) b.vel.set(...opt.vel); for (let i = 0; i < 30; i++) b.animate(1 / 60); b.health = opt.hp ?? 1; b.updateHitboxes();
  const y = b.pos.y, W = shoot(b, ak, v, zone, off, dir), im = []; let t = 0;
  for (const T of times) {
    const n = Math.max(1, Math.round((T - t) * 60)); if (b.alive) { for (let i = 0; i < n; i++) { b.move(1 / 60, 0, 0, false, false); G.debugStep(1); } } else G.debugStep(n); t = T;
    const rg = G.ragdolls.list[G.ragdolls.list.length - 1], p = rg && !b.alive ? rg.p[opt.at ?? 2] : b.pos, k = opt.follow ? 1 : 0.5;
    im.push(snap([X + cam[0] + (opt.follow ? p.x - X : 0), (opt.follow ? p.y : y) + cam[1], Z + cam[2] + (opt.follow ? p.z - Z : 0)], [X + (p.x - X) * k, opt.follow ? p.y : y + (opt.ly ?? 0.7), Z + (p.z - Z) * k], opt.fov || 46, opt.asp || 0.9));
  }
  return { im, W };
}
/** Laufzyklus: Tempo sp, Richtung ang (0 = vorwärts, PI = rückwärts), Sprint */
export function gait(b, sp, ang, spr, n = 6, camA = 0) {
  clean(); const X = -40, Z = 2, im = []; place(b, X, Z, 0); const run = () => { b.vel.set(Math.sin(ang) * sp, 0, -Math.cos(ang) * sp); b.sprinting = spr; b.animate(1 / 60); };
  for (let i = 0; i < 90; i++) run(); const st = Math.round(60 / (0.74 + 0.165 * sp) / n);
  for (let k = 0; k < n; k++) { for (let i = 0; i < st; i++) run(); b.updateHitboxes(); im.push(snap([X + 3.1 * Math.cos(camA), b.pos.y + 1.05, Z + 3.1 * Math.sin(camA)], [X, b.pos.y + 0.92, Z], 38, 0.62)); }
  return im;
}
