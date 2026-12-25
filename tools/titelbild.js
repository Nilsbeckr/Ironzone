// Entwickler-Werkzeug: Menübilder (assets/menu) aussuchen und aufnehmen. index.html?test&map=…&mode=tdm&bots=12
//   const T = await import('/tools/titelbild.js'); T.start();
//   await T.probe('p.jpg', T.punkte(6))                 – Vorschläge: Kamera vor den Punkten der Karte, Soldaten davor, Sonne im Rücken oder seitlich
//   await T.probe('p.jpg', [{ x, z, e, lx, lz, le, fov, leute: [[x, z, blick, haltung?, tempo?, waffe?], …] }], cols)
//   await T.nimm('village', { … })                      – fertiges Bild 1920 × 1080 als WebP
import * as S from './trefferstudio.js';
import { to } from './waffenstudio.js';
import { Weapon } from '../src/combat/weapons.js';
const G = window.G, boden = (x, z) => G.world.groundHeight(x, z, G.world.heightAt(x, z) + 1.3);
const canvas = () => G.renderer.domElement;
export function start() { S.start(); G.settings.vol = 0.02; G.debugSetQuality(3); G.settings.rscale = 1; dispatchEvent(new Event('resize')); G.player.s.root.visible = false; if (G.hud?.root) G.hud.root.style.visibility = 'hidden'; }
function leute(L) {
  S.clean(); (L || []).forEach(([x, z, yaw, st = 'stand', v = 0, w], i) => {
    const b = S.bots[i]; if (!b) return; S.place(b, x, z, yaw); if (w) { b.weapons[0] = new Weapon(w); b.wi = -1; b.setWeapon(0); }   // (Battle Royale: spawn gibt nur das Messer)
     b.drawT = 0; b.stance = st; b.pos.y = G.world.groundHeight(x, z, b.pos.y + 0.3, 0); b.ads = st === 'crouch' || !v; b.pitch = 0;
    for (let k = 0; k < 90 + i * 17; k++) { b.vel.set(-Math.sin(b.yaw) * v, 0, -Math.cos(b.yaw) * v); b.sprinting = v > 5; b.animate(1 / 60); } b.vel.set(0, 0, 0); b.updateHitboxes();
  });
}
/** Vorschlag i mit Änderungen */
export const aus = (L, i, o = {}) => ({ ...L[i], ...o });
export function szene(o) {
  leute(o.leute); const p = [o.x, (o.y ?? boden(o.x, o.z)) + (o.e ?? 1.6), o.z], q = [o.lx, (o.ly ?? boden(o.lx, o.lz)) + (o.le ?? 1.5), o.lz];
  G.camera.position.set(...p); if (G.flora) G.flora.lodN = 0; if (G.req) G.req.n = 0; for (let i = 0; i < 6; i++) { G.frame = 0; if (o.tu) o.tu(i); if (G.grass?.update) G.grass.update(); S.snap(p, q, o.fov || 55); }
}
const zeichne = (x, X, Y, W, H) => { const c = canvas(), k = Math.max(W / c.width, H / c.height), w = W / k, h = H / k; x.drawImage(c, (c.width - w) / 2, (c.height - h) / 2, w, h, X, Y, W, H); };
export async function probe(name, L, cols = 3, W = 900) { const H = Math.round(W * 9 / 16), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * cols; c.height = H * Math.ceil(L.length / cols); x.imageSmoothingQuality = 'high'; L.forEach((o, i) => { szene(o); zeichne(x, (i % cols) * W, Math.floor(i / cols) * H, W, H); x.fillStyle = '#fff'; x.font = '28px sans-serif'; x.fillText(i, (i % cols) * W + 10, Math.floor(i / cols) * H + 34); }); return to(name, c); }
export async function nimm(name, o, q = 0.86) { szene(o); const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1920; c.height = 1080; x.imageSmoothingQuality = 'high'; zeichne(x, 0, 0, 1920, 1080); const b = await new Promise((r) => c.toBlob(r, 'image/webp', q)); await fetch('http://127.0.0.1:8799/' + name + '.webp', { method: 'POST', body: b }); return name + ' ' + Math.round(b.size / 1024) + ' KB'; }
/** Vorschläge vor den Punkten (oder den übergebenen Orten [[x, z], …]) */
export function punkte(n = 6, orte = null, { d = 15, e = 1.5, fov = 52 } = {}) {
  const P = orte || (G.map.points || []).map((p) => [p.x, p.z]), sx = G.atmo.sunDir.x, sz = G.atmo.sunDir.z, sl = Math.hypot(sx, sz) || 1, aus = [];
  let saat = 7; const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647;   // immer dieselben Vorschläge
  for (let i = 0; aus.length < n && i < n * 3; i++) {
    const [px, pz] = P[i % P.length]; let best = null;
    for (let k = 0; k < 36; k++) { const a = (k + i * 0.37) / 36 * 6.283, D = d * (0.8 + (k % 3) * 0.25), x = px + Math.cos(a) * D, z = pz + Math.sin(a) * D; if (!G.nav.walkableAt(x, z)) continue; const y = boden(x, z) + e, y1 = boden(px, pz) + 1.4; if (!G.world.lineClear(x, y, z, px, y1, pz)) continue; const licht = (Math.cos(a) * sx + Math.sin(a) * sz) / sl, neu = aus.every((o) => Math.hypot(o.x - x, o.z - z) > 9); const w = 1 - Math.abs(licht - 0.45) + (neu ? 0.6 : 0) + zufall() * 0.25; if (!best || w > best.w) best = { w, x, z, a }; }
    if (!best) continue; const { x, z, a } = best, fx = -Math.cos(a), fz = -Math.sin(a), blick = Math.atan2(-fx, -fz), ort = (v, s) => [x + fx * v - fz * s, z + fz * v + fx * s], L = [];
    for (const [v, s, st, t, w] of [[4.2, 1.5, 'crouch', 0, 'sturmgewehr'], [6.5, -1.7, 'stand', 2.6, 'kampfgewehr'], [9.5, 0.7, 'stand', 0, 'ak'], [12, -3.2, 'stand', 4, 'mp']]) { const [bx, bz] = ort(v, s); if (G.nav.walkableAt(bx, bz) && Math.abs(boden(bx, bz) - boden(x, z)) < 1.2) L.push([bx, bz, blick + (s > 0 ? 0.25 : -0.3), st, t, w]); }
    aus.push({ x, z, e, lx: px, lz: pz, le: 2.2, fov, leute: L });
  }
  return aus;
}
