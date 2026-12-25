import * as THREE from 'three';
import { AMMO } from '../src/combat/ballistics.js';
import { blick } from './kartenstudio.js';
import { to } from './waffenstudio.js';
// Gastest: schießt auf einen Gasbehälter und hält die Bilder danach fest. await T.schuss('x.jpg', G.destruct.objs.filter(o => o.kind === 'gas')[0], [0.05, 0.3, 0.6, 1, 2, 5])
const G = window.G, canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
export async function schuss(name, o, zeiten, { dist = 7, cal = '556', n = 1, az = 0.7, h = 1.6, fov = 60, kam = null, W = 900, H = 506, cols = 3 } = {}) {
  const out = document.createElement('canvas'), x = out.getContext('2d'), src = canvas(); out.width = W * cols; out.height = H * Math.ceil(zeiten.length / cols); let t = 0; const P = [o.x + Math.cos(az) * dist, o.z + Math.sin(az) * dist], log = [];
  const y0 = G.world.groundHeight(P[0], P[1], G.terrain.heightAt(P[0], P[1]) + 1) + h, ziel = new THREE.Vector3(o.x, o.y + o.sy * 0.5, o.z), a = new THREE.Vector3(P[0], y0, P[1]).lerp(ziel, 0.25), d = ziel.clone().sub(a).normalize();
  const p0 = G.paused; for (let i = 0; i < n; i++) { G.ballistics.spawn(G.player.s, a.x, a.y, a.z, d.x, d.y, d.z, 850, AMMO[cal], { weapon: 'Test' }); }
  for (const [i, z] of zeiten.entries()) { while (t < z) { G.debugStep(1); t += 1 / 60; } G.paused = true; blick(kam ? [o.x + Math.cos(kam[0]) * kam[1], o.z + Math.sin(kam[0]) * kam[1], kam[2] ?? h] : [P[0], P[1], h, y0 - h], [ziel.x, ziel.z, 0, ziel.y], fov); const k = Math.max(W / src.width, H / src.height), w = W / k, hh = H / k; x.drawImage(src, (src.width - w) / 2, (src.height - hh) / 2, w, hh, (i % cols) * W, Math.floor(i / cols) * H, W, H); G.paused = p0; log.push([z, o.alive, +o.hp.toFixed(0)]); }
  await to(name, out); return log;
}
