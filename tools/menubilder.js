// Entwickler-Werkzeug: Bilder für Startbildschirm und Karten (assets/menu) direkt aus dem Spiel aufnehmen.
// Testkarte öffnen, dann:  const M = await import('/tools/menubilder.js'); M.start(); M.squad([...]); await M.shot('name', {...})
// Zum Speichern muss ein kleiner lokaler Empfänger auf Port 8799 laufen, der die Bilddaten (POST /<name>) nach assets/menu schreibt.
import * as S from './trefferstudio.js';
const G = window.G, h = (x, z) => G.terrain.heightAt(x, z);
export function start() { S.start(); G.debugSetQuality(3); G.settings.rscale = 1; dispatchEvent(new Event('resize')); }
/** Soldaten aufstellen: [{ x, z, yaw, v: Tempo, st: Haltung, spr: sprintet, ph: Vorlauf in Schritten }] */
export function squad(list) {
  S.clean(); list.forEach((o, i) => {
    const b = S.bots[i]; if (!b) return; S.place(b, o.x, o.z, o.yaw || 0); b.stance = o.st || 'stand';
    for (let k = 0; k < 90 + (o.ph || 0); k++) { const v = o.v || 0; b.vel.set(-Math.sin(b.yaw) * v, 0, -Math.cos(b.yaw) * v); b.sprinting = !!o.spr; b.animate(1 / 60); }
    b.updateHitboxes();
  });
}
export function view(o) { return S.snap([o.x, (o.y ?? h(o.x, o.z)) + (o.e ?? 1.7), o.z], [o.lx, (o.ly ?? h(o.lx, o.lz)) + (o.le ?? 1.5), o.lz], o.fov || 55); }
export async function shot(name, o, w = 1920, hgt = 1080, q = 0.86) {
  view(o); const cv = G.renderer.domElement, c = document.createElement('canvas'); c.width = w; c.height = hgt; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  const k = Math.max(w / cv.width, hgt / cv.height), sw = w / k, sh = hgt / k; x.drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, 0, 0, w, hgt);
  const b = await new Promise((r) => c.toBlob(r, 'image/webp', q)); const r = await fetch('http://localhost:8799/' + name, { method: 'POST', body: b }); return name + ' ' + await r.text();
}
