import * as THREE from 'three';
import { blick } from './kartenstudio.js';
import { to } from './waffenstudio.js';
// Große Gasexplosion mit Umwerfen: await D.tank('x.jpg', D.tanks()[0], [0.05, 0.2, 0.5, 1, 2, 3.5], { bots: [[10, 0], [16, 0.4]] })  – Bots als [Abstand, Winkel]; D.spieler(tank, 14) prüft den Sturz des Spielers
const G = window.G, canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
export const tanks = (gross = true) => G.destruct.objs.filter((o) => o.kind === 'gas' && o.alive !== false && (!gross || (o.gas && o.gas.gross)));
function stelle(s, x, z, yaw) { s.pos.set(x, G.world.groundHeight(x, z, G.terrain.heightAt(x, z) + 1), z); s.vel.set(0, 0, 0); s.yaw = s.cy = yaw; s.setStance('stand'); s.onGround = true; }
export async function tank(name, o, zeiten, { bots = [], dist = 34, az = null, kh = 2.2, zh = 4, cols = 3, W = 800, H = 450, fov = 62, still = true } = {}) {
  const out = document.createElement('canvas'), x = out.getContext('2d'), src = canvas(); out.width = W * cols; out.height = H * Math.ceil(zeiten.length / cols); let t = 0;
  if (az === null) { let b = -1; for (let k = 0; k < 48; k++) { const a = k / 48 * 6.283; let n = 0; for (const h of [1, 3, 6]) for (const q of [-0.25, 0, 0.25]) if (G.world.lineClear(o.x + Math.cos(a) * dist, G.terrain.heightAt(o.x + Math.cos(a) * dist, o.z + Math.sin(a) * dist) + kh, o.z + Math.sin(a) * dist, o.x + Math.cos(a + 1.57) * q * 20 + Math.cos(a) * 3, o.y + h, o.z + Math.sin(a + 1.57) * q * 20 + Math.sin(a) * 3)) n++; if (n > b) { b = n; az = a; } } }
  const B = G.soldiers.filter((s) => s !== G.player.s && s.alive).slice(0, bots.length), P0 = [o.x + Math.cos(az) * dist, o.z + Math.sin(az) * dist];
  stelle(G.player.s, o.x - 90, o.z, 0); bots.forEach(([d, a], i) => { const s = B[i]; if (!s) return; stelle(s, o.x + Math.cos(a) * d, o.z + Math.sin(a) * d, Math.random() * 6); s.health = 100; if (still && s.brain) { s.brainAlt = s.brain; s.brain = null; } s.wish = null; });
  G.debugStep(1); G.gas.explodiere ? G.gas.explodiere(o, G.player.s) : null; const log = [];
  for (const [i, z] of zeiten.entries()) { while (t < z) { G.debugStep(1); t += 1 / 60; } G.flashFx = 0; const pp = G.paused; G.paused = true; blick([P0[0], P0[1], kh], [o.x, o.z, zh], fov); x.drawImage(src, (i % cols) * W, Math.floor(i / cols) * H, W, H); G.paused = pp; log.push([z, ...B.map((s) => (s.alive ? (s.down ? (s.down.rag ? 'liegt' : 'steht auf') : 'steht') : 'tot') + ' ' + Math.hypot(s.pos.x - o.x, s.pos.z - o.z).toFixed(1))]); }
  await to(name, out); return log;
}
/** Sturz des Spielers aus eigener Sicht: Bilder und Messwerte */
export async function spieler(name, k, zeiten, { vor = 1, cols = 3, W = 800, H = 450 } = {}) {
  const out = document.createElement('canvas'), x = out.getContext('2d'), src = canvas(), s = G.player.s, log = []; out.width = W * cols; out.height = H * Math.ceil(zeiten.length / cols); let t = 0; const y = G.player.yaw, D = [-Math.sin(y) * 14 * vor, -Math.cos(y) * 14 * vor]; s.umwerfen(s.pos.x + D[0], s.pos.y, s.pos.z + D[1], k);
  for (const [i, z] of zeiten.entries()) { while (t < z) { G.debugStep(1); t += 1 / 60; } x.drawImage(src, (i % cols) * W, Math.floor(i / cols) * H, W, H); log.push([z, s.stance, +G.player.eyeSmooth.toFixed(2), s.pos.toArray().map((v) => +v.toFixed(1)).join('/'), !!G.player.sturz]); }
  await to(name, out); return log;
}
/** Granate (p) oder große Gasexplosion (gross) aus der Nähe mit allen Blitzen: Bilder und mittlere Helligkeit 0…255 je Zeitpunkt; blitz=false schaltet den Bildschirmblitz ab */
export async function granate(name, x0, z0, zeiten, { p = 1, gross = 0, dist = 13, az = 0.6, kh = 1.7, zh = 1.4, hoch = 0.1, cols = 3, W = 800, H = 450, fov = 68 } = {}) {
  const out = document.createElement('canvas'), x = out.getContext('2d', { willReadFrequently: true }), src = canvas(), log = []; out.width = W * cols; out.height = H * Math.ceil(zeiten.length / cols); let t = 0; const y0 = G.terrain.heightAt(x0, z0), K = [x0 + Math.cos(az) * dist, z0 + Math.sin(az) * dist];
  blick([K[0], K[1], kh], [x0, z0, zh], fov); G.debugStep(1); blick([K[0], K[1], kh], [x0, z0, zh], fov); gross ? G.effects.grosseExplosion(x0, y0 + 0.5, z0, gross) : G.effects.explosion(x0, y0 + hoch, z0, p); let f = Math.max(G.flashFx || 0, 0); G.flashFx = f;
  for (const [i, z] of zeiten.entries()) { while (t < z) { G.debugStep(1); t += 1 / 60; } const pp = G.paused; G.paused = true; blick([K[0], K[1], kh], [x0, z0, zh], fov); const X = (i % cols) * W, Y = Math.floor(i / cols) * H; x.drawImage(src, X, Y, W, H); G.paused = pp; const d = x.getImageData(X, Y, W, H).data; let s = 0, n = 0, h = 0; for (let k = 0; k < d.length; k += 52) { const v = d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11; s += v; h += v > 235; n++; } log.push([z, Math.round(s / n), +(h / n * 100).toFixed(1)]); }
  await to(name, out); return { blitz: f, log };
}
