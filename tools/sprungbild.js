// Entwickler-Werkzeug: Absprung im Battle Royale in Einzelbildern. Seite mit ?test&sprung&map=…&mode=br&players=… laden.
//   const S = await import('/tools/sprungbild.js'); await S.bogen('sprung.jpg', [0.6, 1.8, 2.6, 3.4, 4.6, 6, 8, 10.4, 11], 3, 960)
import { to } from './waffenstudio.js';
/** Bilder zu Zeiten t (Sekunden seit Beginn); x/z = Landepunkt, blick = Mausversatz [x, y] unter dem Schirm */
export async function bogen(name, T, cols = 3, W = 960, o = {}) {
  const G = window.G, P = G.player, A = G.absprung; G.timeScale = 0; if (o.x != null) { P.s.pos.set(o.x, G.world.groundHeight(o.x, o.z, G.world.heightAt(o.x, o.z) + 1), o.z); }
  if (!o.weiter) { if (P.s.fall) A.landen(false); A.start(P); } const cv = G.renderer.domElement, H = Math.round(W * cv.height / cv.width), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * cols; c.height = H * Math.ceil(T.length / cols); let t = o.weiter ? o.weiter : 0;
  for (let i = 0; i < T.length; i++) { const n = Math.max(1, Math.round((T[i] - t) * 60)); for (let k = 0; k < n; k += 30) { G.debugStep(Math.min(30, n - k), 1 / 60); } t = T[i]; if (o.blick) { A.um.x = o.blick[0]; A.um.y = o.blick[1]; } G.debugStep(1, 1 / 600); x.drawImage(cv, (i % cols) * W, Math.floor(i / cols) * H, W, H); x.fillStyle = '#fff'; x.font = '20px sans-serif'; x.fillText(T[i].toFixed(1), (i % cols) * W + 10, Math.floor(i / cols) * H + 24); await new Promise((r) => setTimeout(r)); }
  return to(name, c);
}
/** freie Kamera im laufenden Sprung: K = [[von, nach, fov], …] (Weltpunkte oder Funktion der Figur) */
export async function frei(name, K, cols = 3, W = 960) {
  const G = window.G, cam = G.camera, cv = G.renderer.domElement, H = Math.round(W * cv.height / cv.width), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * cols; c.height = H * Math.ceil(K.length / cols); const p = cam.position.clone(), q = cam.quaternion.clone(), f = cam.fov, vm = G.player.vmRoot.visible, sv = G.player.s.root.visible; G.player.vmRoot.visible = false; if (G.player.s.fall) G.player.s.root.visible = true;
  K.forEach(([a, b, fov], i) => { cam.position.set(...a); cam.lookAt(...b); cam.fov = fov || 50; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); for (let k = 0; k < 6; k++) { G.frame += 2; G.debugStep(0); } x.drawImage(cv, (i % cols) * W, Math.floor(i / cols) * H, W, H); });
  cam.position.copy(p); cam.quaternion.copy(q); cam.fov = f; cam.updateProjectionMatrix(); G.player.vmRoot.visible = vm; G.player.s.root.visible = sv; return to(name, c);
}
