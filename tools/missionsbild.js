// Entwickler-Werkzeug: Bilder aus der laufenden Mission.
//   const B = await import('/tools/missionsbild.js');
//   await B.reihe('name.jpg', [{ von: [x, z], nach: [x, z], h, zh, fov, zeit, tu: () => … }, …], spalten, W, H)
//   h/zh = Höhe über dem Gelände (hoch: 'nav' = über der begehbaren Fläche), zeit = Sekunden Spielzeit vorher
//   ich: true = aus Spielersicht mit Waffe (Spieler wird versetzt)
import { to } from './waffenstudio.js';
const G = window.G, canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
export async function reihe(name, L, cols = 2, W = 960, H = 540) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), P = G.player, K = G.camera, S = P.s; c.width = W * cols; c.height = H * Math.ceil(L.length / cols); x.imageSmoothingQuality = 'high'; S.damage = () => {}; G.timeScale = 0;
  L.forEach((o, i) => {
    if (o.tu) o.tu(); for (let k = 0; k < (o.zeit || 0) * 6; k++) G.debugStep(5, 1 / 30);
    const y = (p, a) => (o.hoch === 'nav' ? Math.max(G.nav.hoehe(p[0], p[1]), G.world.heightAt(p[0], p[1])) : G.world.heightAt(p[0], p[1])) + a, up = P.update, vm = P.vm.root;
    if (o.ich) { S.pos.set(o.von[0], y(o.von, 0.05), o.von[1]); S.vel.set(0, 0, 0); P.yaw = Math.atan2(-(o.nach[0] - o.von[0]), -(o.nach[1] - o.von[1])); P.pitch = Math.atan2(y(o.nach, o.zh ?? 1.2) - y(o.von, 1.65), Math.hypot(o.nach[0] - o.von[0], o.nach[1] - o.von[1])); for (let k = 0; k < 4; k++) G.debugStep(3, 1 / 60); }
    else { P.update = () => { K.position.set(o.von[0], y(o.von, o.h ?? 1.7), o.von[1]); K.lookAt(o.nach[0], y(o.nach, o.zh ?? 1.1), o.nach[1]); K.fov = o.fov ?? 50; K.updateProjectionMatrix(); K.updateMatrixWorld(); vm.visible = false; }; G.debugStep(1, 0.001); G.debugStep(1, 0.001); P.update(); G.frame = 0; G.debugStep(0); }
    const src = canvas(), q = Math.max(W / src.width, H / src.height), w = W / q, h = H / q; x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, (i % cols) * W, Math.floor(i / cols) * H, W, H);
    P.update = up; vm.visible = true;
  });
  return to(name, c);
}
