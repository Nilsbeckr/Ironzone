// Entwickler-Werkzeug: Kosten in den Sekunden direkt nach dem Einsturz eines Hauses (Prozessor je Schritt, Zeichnen, Trümmer, Staub).
// const E = await import('/tools/einsturz.js'); E.lauf()
import { haeuser, kamera } from './ruinentest.js';
import { ms, zahl } from './bildzeit.js';
import { to } from './waffenstudio.js';
const G = window.G;
export function lauf({ i = 1, zeiten = [0.3, 1, 2, 4, 8], b = 2.4, d = 13 } = {}) {
  const h = haeuser()[i], out = [], R = G.post.render, P = G.player; G.player.s.damage = () => {}; kamera(h, d, b); const cp = G.camera.position.clone(), cq = G.camera.quaternion.clone(), up = P.update; P.update = () => { G.camera.position.copy(cp); G.camera.quaternion.copy(cq); G.camera.updateMatrixWorld(); };
  const mess = (t) => { G.paused = true; out.push({ t, ...ms(8, 2), ...zahl(), stuecke: G.effects.chunks.length, wach: G.effects.chunks.filter((p) => !p.rest).length, staub: G.effects.smoke.list.length }); G.paused = false; };
  mess('vorher'); for (let k = 0; k < 4; k++) { const o = h.o[(k * 7) % h.o.length]; G.destruct.blast(o.x + 0.6, o.y + 1, o.z + 0.6, 6, 30000); }
  let t = 0; for (const z of zeiten) { G.post.render = () => {}; const n = Math.round((z - t) * 60), a = performance.now(); let max = 0; for (let k = 0; k < n; k++) { const q = performance.now(); G.debugStep(1, 1 / 60); max = Math.max(max, performance.now() - q); } const s = (performance.now() - a) / n; t = z; G.post.render = R; mess(z); out[out.length - 1].sim = +s.toFixed(2); out[out.length - 1].simMax = +max.toFixed(1); }
  P.update = up; G.paused = true; return out;
}

/** Bildfolge des Einsturzes */
export async function bilder(name, { i = 1, zeiten = [0.25, 0.8, 2, 5], b = 2.4, d = 13, W = 900 } = {}) {
  const h = haeuser()[i], H = Math.round(W * 9 / 16), c = document.createElement('canvas'), n = Math.ceil(zeiten.length / 2); c.width = W * 2; c.height = H * n; const x = c.getContext('2d'), R = G.post.render, P = G.player; P.s.damage = () => {}; kamera(h, d, b);
  const cp = G.camera.position.clone(), cq = G.camera.quaternion.clone(), up = P.update; P.update = () => { G.camera.position.copy(cp); G.camera.quaternion.copy(cq); G.camera.updateMatrixWorld(); }; P.vmRoot.visible = false; G.paused = false;
  for (let k = 0; k < 4; k++) { const o = h.o[(k * 7) % h.o.length]; G.destruct.blast(o.x + 0.6, o.y + 1, o.z + 0.6, 6, 30000); } let t = 0, q = 0;
  for (const z of zeiten) { G.post.render = () => {}; G.debugStep(Math.round((z - t) * 60), 1 / 60); t = z; G.post.render = R; P.vmRoot.visible = false; G.flashFx = 0; G.debugStep(0); const cv = [...document.querySelectorAll('canvas')].sort((a, e) => e.width * e.height - a.width * a.height)[0]; x.drawImage(cv, (q % 2) * W, Math.floor(q / 2) * H, W, H); q++; }
  P.update = up; await to(name, c); return 'ok';
}
