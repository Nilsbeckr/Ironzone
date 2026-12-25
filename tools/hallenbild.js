// Entwickler-Werkzeug: Bilder einer Karte in Gebäuden mit freier Kamera. const H = await import('/tools/hallenbild.js'); await H.bild('h.jpg', [[[x, y, z], [zx, zy, zz], fov], …], cols, W, H)
import { to } from './waffenstudio.js';
const G = window.G, canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
export async function bild(name, L, cols = 2, W = 960, H = 540, waffe = false) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), P = G.player, K = G.camera, up = P.update; c.width = W * cols; c.height = H * Math.ceil(L.length / cols); x.imageSmoothingQuality = 'high'; G.paused = false; const ts = G.timeScale; G.timeScale = 0;
  for (const [i, [von, nach, fov = 65, tu]] of L.entries()) {
    P.update = () => { K.position.set(...von); K.lookAt(...nach); K.fov = fov; K.updateProjectionMatrix(); K.updateMatrixWorld(); P.vm.root.visible = waffe; P.vmRoot.visible = waffe; }; if (tu) tu(); for (let k = 0; k < 6; k++) G.debugStep(1, 0.001); P.update(); G.frame = 0; G.debugStep(0);
    const s = canvas(), q = Math.max(W / s.width, H / s.height), w = W / q, h = H / q; x.drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, (i % cols) * W, Math.floor(i / cols) * H, W, H);
  }
  P.update = up; P.vm.root.visible = true; P.vmRoot.visible = true; G.timeScale = ts; return to(name, c);
}
