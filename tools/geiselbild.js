// Entwickler-Werkzeug: Haltungen der Unbewaffneten (Geiseln). index.html?test&map=industrie&bots=6
//   const Z = await import('/tools/geiselbild.js');
//   await Z.bild('g.jpg', x, z, [{ haltung: 'knien', v: 0, um, d, h, y, fov, fessel: true, lauf: m/s, knall: 0…1, nach: Bilder, figur }], cols, W, H)
import { to } from './waffenstudio.js';
import { wach } from './spielbild.js?v=3';
const G = window.G, canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
const NEU = new Map();
export async function bild(name, x0, z0, L, cols = 4, W = 420, H = 480) {
  const { Geisel } = await import('../src/actors/geisel.js'), { setLod } = await import('../src/actors/body.js');
  await wach(); const c = document.createElement('canvas'), x = c.getContext('2d'), P = G.player, S = P.s, K = G.camera, up = P.update; c.width = W * cols; c.height = H * Math.ceil(L.length / cols); x.imageSmoothingQuality = 'high'; G.paused = false; S.damage = () => {};
  for (const s of G.soldiers) if (s !== S) { s.brain = null; s.damage = () => {}; s.root.visible = false; s.pos.set(400, -40, 400); }
  for (const [i, o] of L.entries()) {
    const k = (o.figur || 'geisel') + (o.v || 0); let s = NEU.get(k); if (!s) { s = new Geisel({ figur: o.figur, v: o.v || 0, haltung: o.haltung }); NEU.set(k, s); s.brain = null; }
    for (const q of NEU.values()) q.root.visible = false;
    const v = o.lauf || 0; s.haltung = o.haltung || 'stehen'; s.gefesselt = !!o.fessel; s.brain = null; s.spawn(x0, z0, 0); s.root.visible = true; s.stance = o.duck ? 'crouch' : s.stance; s.blick = o.blick || 0; const X0 = z0 + v * 1.2, y0 = G.terrain.heightAt(x0, z0); s.pos.z = v ? X0 : z0;
    const n = v ? 60 + (o.phase || 0) : 40, dt = v ? 0.02 : 0.03; for (let j = 0; j < n; j++) { s.vel.set(0, 0, -v); s.pos.z -= v * dt; s.pos.y = G.terrain.heightAt(x0, s.pos.z); s.sprinting = v > 5; s.onGround = true; if (o.knall && j === n - (o.nach ?? 5)) s.schreck(o.knall); s.animate(dt); }
    P.update = () => { const a = Math.PI + (o.um ?? 0), d = o.d ?? 2.2, z = s.pos.z; K.position.set(x0 + Math.sin(a) * d, y0 + (o.h ?? 1.3), z + Math.cos(a) * d); K.lookAt(x0, y0 + (o.y ?? 0.8), z); K.fov = o.fov ?? 42; K.updateProjectionMatrix(); K.updateMatrixWorld(); P.vm.root.visible = false; };
    s.lod = 0; setLod(s.lodM, 0); if (s.bb) s.bb.setLod(0); S.pos.set(x0 + 25, G.terrain.heightAt(x0 + 25, z0 + 25), z0 + 25); s.root.updateMatrixWorld(true); G.debugStep(2, 0.001); P.update(); G.frame = 0; G.debugStep(0);
    const src = canvas(), q = Math.max(W / src.width, H / src.height), w = W / q, h = H / q; x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, (i % cols) * W, Math.floor(i / cols) * H, W, H);
  }
  for (const q of NEU.values()) q.root.visible = false; P.update = up; P.vm.root.visible = true; return to(name, c);
}
