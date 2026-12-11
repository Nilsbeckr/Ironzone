// Entwickler-Werkzeug: vier Ansichten einer Testkarte als Kontaktbogen.  const R = await import('/tools/rundblick.js'); R.go();
import * as S from './trefferstudio.js';
const G = window.G;
/** pts: [[x, z, Blick-x, Blick-z, Höhe, Blickhöhe], …]; ohne Angabe Rundumblick vom Spieler aus */
export function go(pts, fov = 70, w = 600) {
  S.start(); const p = G.player.s.pos, im = [], h = (x, z) => G.terrain.heightAt(x, z);
  pts = pts || [0, 1, 2, 3].map((k) => { const a = k * Math.PI / 2; return [p.x, p.z, p.x + Math.sin(a) * 40, p.z + Math.cos(a) * 40, 1.7, null]; });
  for (const [x, z, lx, lz, e = 1.7, l = 1.7] of pts) { const y = h(x, z) + e; im.push(S.snap([x, y, z], [lx, l === null ? y + 5 : h(lx, lz) + l, lz], fov)); G.paused = true; }
  S.sheet(im, w); return im.length;
}
