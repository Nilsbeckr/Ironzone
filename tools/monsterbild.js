// Entwickler-Werkzeug: Zombies und Monster vor der Waffe des Spielers. index.html?test&map=horror&mode=monster
//   const M = await import('/tools/monsterbild.js'); await M.bogen('m.jpg', [{ von: [x, z], blick: rad, z: [[vor, seite, 'walk'|'fast'|'run'|'crawl', dreh?], …], m: [vor, seite, dreh?], schritte: 40, waffe }], 2, 1000)
import { to } from './waffenstudio.js';
import { Zombie, ZombieBrain } from '../src/actors/zombie.js';
import { Monster } from '../src/actors/monster.js';
const G = window.G, canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
export async function bogen(name, L, cols = 2, W = 1000) {
  const H = Math.round(W * 9 / 16), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * cols; c.height = H * Math.ceil(L.length / cols);
  if (G.horde) { G.horde.update = () => {}; } G.paused = false; const P = G.player, S = P.s; S.damage = () => {};
  L.forEach((o, i) => {
    for (const s of G.soldiers) if (s !== S) { s.alive = false; if (s.root) s.root.visible = false; s.pos.set(400, -40, 400); }
    if (o.waffe) G.debugGive(o.waffe); const f = [-Math.sin(o.blick), -Math.cos(o.blick)], r = [-f[1], f[0]], ort = (a, b) => [o.von[0] + f[0] * a + r[0] * b, o.von[1] + f[1] * a + r[1] * b], neu = [];
    for (const [a, b, art, d = 0] of o.z || []) { const z = new Zombie(); new ZombieBrain(z); G.soldiers.push(z); z.damage = () => {}; const [px, pz] = ort(a, b); z.spawnAs(px, pz, o.blick + Math.PI + d, art, 120, 0); z.brain.reset(); z.brain.speed = 0.8; neu.push(z); }
    if (o.m) { const m = new Monster(); G.soldiers.push(m); const [px, pz] = ort(o.m[0], o.m[1]); m.spawn(px, pz, o.blick + Math.PI + (o.m[2] || 0), 1300); neu.push(m); }
    const setz = () => { S.pos.set(o.von[0], G.world.groundHeight(o.von[0], o.von[1], G.terrain.heightAt(...o.von) + 1.2), o.von[1]); S.vel.set(0, 0, 0); P.yaw = o.blick; P.pitch = o.neig || 0; S.yaw = P.yaw; S.pitch = P.pitch; };
    for (let k = 0; k < (o.schritte || 40); k++) { setz(); G.frame = 0; G.debugStep(1); } setz(); G.debugStep(1); G.debugStep(0);
    const src = canvas(), k = Math.max(W / src.width, H / src.height), w = W / k, h = H / k; x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, (i % cols) * W, Math.floor(i / cols) * H, W, H);
  });
  await to(name, c);
}

/** Nahaufnahmen ohne Waffe mit freier Kamera: L = [{ art, v (Figur 0–7), amp, um: Winkel um die Figur, d: Abstand, h: Kamerahöhe, y: Blickhöhe, fov, dreh, monster }], x/z = Standort. Bei Tag eine normale Karte nehmen */
export async function nah(name, x0, z0, L, cols = 4, W = 500, H = 600) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), P = G.player, S = P.s, K = G.camera, up = P.update; c.width = W * cols; c.height = H * Math.ceil(L.length / cols);
  if (G.horde) G.horde.update = () => {}; G.paused = false; S.damage = () => {}; const da = new Map(), y0 = G.terrain.heightAt(x0, z0);
  for (const s of G.soldiers) if (s !== S && s.root) { s.root.visible = false; s.pos.set(400, -40, 400); s.alive = false; }
  for (const [i, o] of L.entries()) {
    const key = o.monster ? 'm' : (o.art || 'walk') + (o.v || 0) + (o.amp || 0); let z = da.get(key);
    if (!z) { if (o.monster) { z = new Monster(); G.soldiers.push(z); z.damage = () => {}; } else { do { z = new Zombie(); } while (z.zv !== (o.v || 0)); new ZombieBrain(z); G.soldiers.push(z); z.damage = () => {}; } da.set(key, z); }
    for (const q of da.values()) if (q !== z) { q.alive = false; q.root.visible = false; q.pos.set(400, -40, 400); }
    if (o.monster) { z.update = () => {}; z.spawn(x0, z0, o.dreh || 0, 1300); z.state = o.zustand || 'stalk'; z.stateT = o.zeit ?? 0; } else { z.spawnAs(x0, z0, o.dreh || 0, o.art || 'walk', 120, o.amp || 0); z.brain.reset(); z.brain.update = () => {}; z.armStyle = o.arm ?? i % 4; z.hunch = 0.3; }
    P.update = () => { const a = (o.um ?? 0) + (o.dreh || 0), d = o.d ?? 2.4; K.position.set(x0 - Math.sin(a) * d, y0 + (o.h ?? 1.5), z0 - Math.cos(a) * d); K.lookAt(x0, y0 + (o.y ?? 1.0), z0); K.fov = o.fov ?? 45; K.updateProjectionMatrix(); K.updateMatrixWorld(); P.vm.root.visible = false; };
    { const a = o.dreh || 0, X = x0 - Math.sin(a) * 30, Z = z0 - Math.cos(a) * 30; S.pos.set(X, G.terrain.heightAt(X, Z), Z); } for (let k = 0; k < 4; k++) { z.vel.set(0, 0, 0); G.debugStep(3); } P.update(); G.debugStep(0);
    const src = canvas(), k = Math.max(W / src.width, H / src.height), w = W / k, h = H / k; x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, (i % cols) * W, Math.floor(i / cols) * H, W, H);
  }
  P.update = up; P.vm.root.visible = true; for (const z of da.values()) { z.alive = false; z.root.visible = false; } return to(name, c);
}
