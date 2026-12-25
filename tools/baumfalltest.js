import * as THREE from 'three';
import { explodeWarhead, ROCKETS } from '../src/combat/rockets.js';
import { blick } from './kartenstudio.js';
import { to } from './waffenstudio.js';
// Bäume fällen: B.faelle('x.jpg', B.baum('pine', 0, 0), [0.1, 0.8, 1.6, 2.4, 4], { h: 1.1, art: 'rpg' })  – sprengt am Stamm und hält den Sturz in Bildern fest; danach B.nah('y.jpg') für Bruchstelle und Stamm
const G = window.G, canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
export function baum(kind, x, z) { let b = null, bd = 1e9; for (const g of G.flora.batches) if (g.kind === kind) for (const it of g.list) { if (it.weg || it.aussen) continue; const d = Math.hypot(it.x - x, it.z - z); if (d < bd) { bd = d; b = it; } } return b; }
export async function faelle(name, it, zeiten, { h = 1.1, art = 'rpg', az = 0.6, dist = 13, kh = 1.7, cols = 3, W = 800, H = 450, fov = 60, seite = 2.2 } = {}) {
  const out = document.createElement('canvas'), x = out.getContext('2d'), src = canvas(); out.width = W * cols; out.height = H * Math.ceil(zeiten.length / cols); let t = 0;
  const ex = it.x + Math.cos(seite) * 0.45, ez = it.z + Math.sin(seite) * 0.45, K = art === 'nade' ? null : ROCKETS[art]; G.player.s.pos.set(it.x + 60, G.terrain.heightAt(it.x + 60, it.z), it.z);
  if (K) explodeWarhead(ex, it.y + h, ez, G.player.s, K); else G.grenades ? G.grenades.explode(ex, it.y + 0.2, ez, G.player.s) : G.flora.druck(ex, it.y + 0.2, ez, 1.25, null);
  G.debugStep(1); const P = [it.x + Math.cos(az) * dist, it.z + Math.sin(az) * dist], ms = [];
  for (const [i, z] of zeiten.entries()) { while (t < z) { const q = performance.now(); G.debugStep(1); ms.push(performance.now() - q); t += 1 / 60; } G.flashFx = 0; const pp = G.paused; G.paused = true; blick([P[0], P[1], kh], [it.x, it.z, 2.6], fov); x.drawImage(src, (i % cols) * W, Math.floor(i / cols) * H, W, H); G.paused = pp; }
  await to(name, out); const F = G.flora.fall; return { faellt: F.faellt.length, liegt: F.liegt.length, max: +Math.max(...ms).toFixed(1), erste: ms.slice(0, 6).map((v) => +v.toFixed(1)) };
}
export async function nah(name, f = G.flora.fall.liegt.at(-1), W = 900, H = 506) {
  const out = document.createElement('canvas'), x = out.getContext('2d'), src = canvas(); out.width = W * 2; out.height = H * 2; const it = f.it, D = f.D, S = [-D.z, D.x], g = f.g.position, m = G.flora.fall.punkt(f, f.H * 0.5);
  const V = [[[it.x - D.x * 1.6 + S[0] * 0.9, it.z - D.z * 1.6 + S[1] * 0.9, 1.7], [it.x, it.z, 0.6]], [[g.x + S[0] * 2 - D.x * 0.8, g.z + S[1] * 2 - D.z * 0.8, 1.3], [g.x, g.z, 0.4]], [[m.x + S[0] * 7, m.z + S[1] * 7, 1.7], [m.x, m.z, 0.8]], [[it.x - D.x * 5 + S[0] * 2.5, it.z - D.z * 5 + S[1] * 2.5, 2.4], [m.x, m.z, 0.8]]];
  const pp = G.paused; G.paused = true; for (const [i, [a, b]] of V.entries()) { blick(a, b, 60); x.drawImage(src, (i % 2) * W, (i >> 1) * H, W, H); } G.paused = pp; await to(name, out);
  return { th: +f.th.toFixed(2), th1: +f.th1.toFixed(2), r: +f.r.toFixed(3), H: +f.H.toFixed(1) };
}
