// Entwickler-Werkzeug: Wunden aus der Nähe. const B = await import('/tools/wundbild.js'); await B.bild('wu.jpg', [B.F.pistole, …]) – je Fall eine Zeile, Spalten = Zeiten
import * as THREE from 'three';
import * as S from './trefferstudio.js';
import { to } from './waffenstudio.js';
const G = window.G;
export const F = {
  pistole: { ak: '9mm', v: 370, zone: 'torso', off: [0, -0.02, 0] }, gewehr: { ak: '762', v: 780, zone: 'torso', off: [0, 0, 0] }, rueck: { ak: '762', v: 780, zone: 'torso', off: [0, 0, 0], az: 3.14 }, bein: { ak: '556', v: 880, zone: 'leg', off: [0, 0, 0] }, arm: { ak: '762', v: 780, zone: 'arm', off: [0, 0, 0] },
  kopf: { ak: '9mm', v: 370, zone: 'head', off: [0, 0.02, 0] }, kopfg: { ak: '556', v: 880, zone: 'head', off: [0, 0.03, 0] }, kopfs: { ak: '127', v: 850, zone: 'head', off: [0, 0.02, 0] }, ab: { ak: '127', v: 850, zone: 'arm', off: [0, 0, 0], tot: 1 }, abbein: { ak: '127', v: 850, zone: 'leg', off: [0, 0, 0], tot: 1 },
};
/** o: {zeiten, d, fov, W, H}; hp 1000 = Figur bleibt stehen, 1 = fällt */
export async function bild(name, L, { zeiten = [0.05, 1.5, 8], d = 0.8, fov = 40, W = 620, H = 520, hp = 1000 } = {}) {
  if (!S.bots.length) S.start(); G.paused = false; const c = document.createElement('canvas'); c.width = W * zeiten.length; c.height = H * L.length; const x = c.getContext('2d'), X = window.WX ?? -40, Z = window.WZ ?? 2, PL = G.player, up = PL.update, k = G.camera, info = [];
  for (let j = 0; j < L.length; j++) {
    const f = { ...F.pistole, ...L[j] }, b = S.bots[(f.wer ?? j) % S.bots.length], ub = b.update; S.clean(); S.place(b, X, Z, 0); b.update = (dt) => { b.vel.set(0, 0, 0); b.animate(dt); b.wounds?.update?.(dt); };
    let q = null; const zone = f.zone, P = b.hb.pts, mitte = () => (zone === 'head' ? P[0] : zone === 'torso' ? P[1].clone().lerp(P[2], 0.3) : zone === 'leg' ? P[9].clone().lerp(P[11], 0.6) : P[5]).clone();
    PL.update = () => { const rg = G.ragdolls.list[G.ragdolls.list.length - 1], z = b.alive ? mitte() : rg ? rg.p[f.at ?? (zone === 'head' ? 0 : 2)] : q || mitte(), a = (f.az || 0) + 0.35, dd = f.d ?? d; k.up.set(0, 1, 0); k.position.set(z.x - Math.sin(a) * dd, z.y + (b.alive ? f.el ?? 0.15 : f.el ?? 0.8) * dd, z.z - Math.cos(a) * dd);
      const gy = G.terrain.heightAt(k.position.x, k.position.z) + 0.25; if (k.position.y < gy) k.position.y = gy; k.lookAt(z.x, z.y, z.z); k.fov = f.fov ?? fov; k.updateProjectionMatrix(); k.updateMatrixWorld(); PL.vm.root.visible = false; };
    G.debugStep(20); b.health = f.tot ? 1 : hp; b.updateHitboxes(); q = mitte(); const W0 = S.shoot(b, f.ak, f.v, zone, f.off, f.dir || [0, 0, 1]); let t = 0;
    for (let n = 1; n < (f.n || 1); n++) S.shoot(b, f.ak, f.v, zone, f.off.map((v) => v + (Math.random() - 0.5) * 0.16), f.dir || [0, 0, 1]);
    for (let i = 0; i < zeiten.length; i++) { G.debugStep(Math.max(1, Math.round((zeiten[i] - t) * 60))); t = zeiten[i]; PL.update(); G.flashFx = 0; G.frame = 0; G.debugStep(0); const cv = G.renderer.domElement, h = cv.height, w = h * W / H; x.drawImage(cv, (cv.width - w) / 2, 0, w, h, i * W, j * H, W, H); }
    b.update = ub; x.fillStyle = '#fff'; x.font = '16px sans-serif'; x.fillText(`${f.ak} ${zone} ${W0 ? 'r ' + (W0.rOut * 1000).toFixed(0) + ' mm, Stufe ' + W0.level : ''}`, 6, j * H + 18); info.push(b.alive);
  }
  PL.update = up; await to(name, c); return info;
}
