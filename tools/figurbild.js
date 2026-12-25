// Entwickler-Werkzeug: Soldaten von allen Seiten mit freier Kamera. index.html?test&map=industrie&bots=6
//   const F = await import('/tools/figurbild.js');
//   await F.nah('f.jpg', x, z, [{ um: 0 (Winkel um die Figur, 0 = von vorn), d: Abstand, h: Kamerahöhe, y: Blickhöhe, fov, haltung: 'stand'|'crouch'|'prone', lauf: m/s, waffe, wer: 0…5, ziel: true }], cols, W, H)
import { to } from './waffenstudio.js';
import { wach } from './spielbild.js?v=3';
import { Zombie, ZombieBrain } from '../src/actors/zombie.js';
const G = window.G, canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
const NEU = new Map();
export async function nah(name, x0, z0, L, cols = 4, W = 480, H = 600) {
  await wach(); const c = document.createElement('canvas'), x = c.getContext('2d'), P = G.player, S = P.s, K = G.camera, up = P.update; c.width = W * cols; c.height = H * Math.ceil(L.length / cols); x.imageSmoothingQuality = 'high';
  G.paused = false; S.damage = () => {}; const frei = G.soldiers.filter((s) => s !== S); for (const s of frei) { s.brain = null; s.damage = () => {}; }
  for (const s of NEU.values()) frei.push(s);
  for (const [i, o] of L.entries()) {
    let s = frei[(o.wer || 0) % frei.length]; if (o.figur) { const k = o.figur + (o.v || 0); s = NEU.get(k); if (!s) { const f = frei[0]; s = new f.constructor(1, k, false, { figur: o.figur, v: o.v || 0 }); s.loadout = f.loadout; s.secondary = 'pistole'; s.spawn(x0, z0, 0); s.damage = () => {}; NEU.set(k, s); frei.push(s); } }
    for (const q of frei) { q.root.visible = false; q.pos.set(400, -40, 400); }
    s.alive = true; s.root.visible = true; if (o.waffe && s._wf !== o.waffe) { s._wf = o.waffe; s.weapons[0] = new S.weapons[0].constructor(o.waffe); s.wi = -1; s.setWeapon(0); } s.drawT = 0; s.stance = o.haltung || 'stand'; s.ads = !!o.ziel; s.yaw = 0; s.pitch = o.neig || 0; s.down = null;
    const y0 = G.terrain.heightAt(x0, z0), v = o.lauf || 0, X0 = z0 + v * 1.2, up2 = s.update;
    s.update = (dt) => { s.vel.set(0, 0, -v); s.pos.z -= v * dt; s.pos.x = x0; s.pos.y = G.terrain.heightAt(x0, s.pos.z); s.sprinting = v > 5; s.lastThreatTime = o.ruhig ? -99 : G.time; s.onGround = true; s.animate(dt); }; s.pos.set(x0, y0, v ? X0 : z0); s.vel.set(0, 0, 0);
    P.update = () => { const a = Math.PI + (o.um ?? 0), d = o.d ?? 2.4, z = s.pos.z; K.position.set(x0 + Math.sin(a) * d, y0 + (o.h ?? 1.5), z + Math.cos(a) * d); K.lookAt(x0 + (o.x || 0), y0 + (o.y ?? 1.0), z); K.fov = o.fov ?? 45; K.updateProjectionMatrix(); K.updateMatrixWorld(); P.vm.root.visible = false; };
    S.pos.set(x0 + 25, G.terrain.heightAt(x0 + 25, z0 + 25), z0 + 25); const n = v ? 60 + (o.phase || 0) : 40; for (let k = 0; k < n; k++) G.debugStep(1, v ? 0.02 : 0.03); if (o.nachher) { o.nachher(s); G.debugStep(1, 0.001); } P.update(); G.frame = 0; G.debugStep(0);
    const src = canvas(), k = Math.max(W / src.width, H / src.height), w = W / k, h = H / k; x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, (i % cols) * W, Math.floor(i / cols) * H, W, H); s.update = up2;
  }
  P.update = up; P.vm.root.visible = true; return to(name, c);
}

/** Tote rundum: o.tun(r) verändert den Körper (abtrennen, schießen), danach nahe Bilder. L: [{ tun, warte (Schritte), um, d, h, y, an (Punkt 0…20, um den die Kamera kreist) }] */
export async function tot(name, x0, z0, L, cols = 4, W = 480, H = 480) {
  await wach(); const c = document.createElement('canvas'), x = c.getContext('2d'), P = G.player, S = P.s, K = G.camera, up = P.update; c.width = W * cols; c.height = H * Math.ceil(L.length / cols); x.imageSmoothingQuality = 'high'; G.paused = false; S.damage = () => {};
  const T = await import('three'), frei = G.soldiers.filter((s) => s !== S); for (const s of frei) { s.brain = null; s.damage = () => {}; s.root.visible = false; s.pos.set(400, -40, 400); } let r = null;
  for (const [i, o] of L.entries()) {
    if (o.neu || !r) { G.ragdolls.clear(); let s = frei[(o.wer || 0) % frei.length]; if (o.z != null) { do { s = new Zombie(); } while (s.zv !== o.z); new ZombieBrain(s); s.spawnAs(x0, z0, 0, 'walk', 120, 0); s.damage = () => {}; s.brain.reset(); s.brain.update = () => {}; } s.alive = true; s.pos.set(x0, G.terrain.heightAt(x0, z0), z0); s.yaw = 0; s.stance = 'stand'; s.vel.set(0, 0, 0); s.root.visible = true; for (let k = 0; k < 30; k++) s.animate(0.03); s.root.updateMatrixWorld(true); s.updateHitboxes(); r = G.ragdolls.spawn(s.hb.pts.map((v) => v.clone()), new T.Vector3(), s.kit, o.hit ? o.hit(s) : null, s.wounds); s.root.visible = false; s.pos.set(400, -40, 400); }
    S.pos.set(x0 + 25, G.terrain.heightAt(x0 + 25, z0 + 25), z0 + 25); if (o.tun) o.tun(r, T);
    P.update = () => { const q = o.gib != null && G.ragdolls.gibs[o.gib] ? G.ragdolls.gibs[o.gib].p[0] : r.p[o.an ?? 15], a = Math.PI + (o.um ?? 0), d = o.d ?? 1.4; K.position.set(q.x + Math.sin(a) * d, q.y + (o.h ?? 0.7), q.z + Math.cos(a) * d); K.lookAt(q.x, q.y + (o.y || 0), q.z); K.fov = o.fov ?? 45; K.updateProjectionMatrix(); K.updateMatrixWorld(); P.vm.root.visible = false; };
    for (let k = 0; k < (o.warte ?? 60); k++) G.debugStep(1, 1 / 60); P.update(); G.frame = 0; G.debugStep(0);
    const src = canvas(), k = Math.max(W / src.width, H / src.height), w = W / k, h = H / k; x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, (i % cols) * W, Math.floor(i / cols) * H, W, H);
  }
  P.update = up; P.vm.root.visible = true; return to(name, c);
}
