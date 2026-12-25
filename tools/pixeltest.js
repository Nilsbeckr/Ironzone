// Entwickler-Werkzeug: sucht beim Schießen einzelne helle Pixel, die in keinem Bild ohne Schuss vorkommen (fliegende Geschosse, Funken, Hülsen).
//   const P = await import('/tools/pixeltest.js'); await P.lauf('p.jpg', { waffe, schritte, von: [x, z], nach: [x, z, h], bots: false })
import { to } from './waffenstudio.js';
import { bild } from './spielbild.js?v=3';
const G = window.G, canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
export async function lauf(name, o = {}) {
  await bild('_px.jpg', { von: o.von || [-4, 40], nach: o.nach || [-4, 0, 1.2], waffe: o.waffe || 'sturmgewehr', ads: !!o.ads }); const S = G.player.s, W = 1280, H = 720, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = W; c.height = H; G.paused = false;
  const holen = () => { G.debugStep(0); x.drawImage(canvas(), 0, 0, W, H); return x.getImageData(0, 0, W, H).data; }, hell = (d, i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  const funde = []; let best = null, erst = true; const w = S.weapon || S.weapons[S.wi]; w.mag = 500;
  const ruhe = new Uint8Array(W * H); { const d = holen(); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (hell(d, (j * W + i) * 4) > 170) for (let b = -16; b <= 16; b += 2) for (let a = -16; a <= 16; a += 2) { const X = i + a, Y = j + b; if (X >= 0 && Y >= 0 && X < W && Y < H) ruhe[Y * W + X] = ruhe[Y * W + Math.min(W - 1, X + 1)] = 1; } }   // schon vorher helle Stellen (Himmel in Lücken) zählen nicht
  for (let n = 0; n < (o.schritte || 40); n++) {
    if (w.fire(S, erst)) G.player.onShot(w); erst = false; G.debugStep(1, 1 / 60); const d = holen(); let z = 0; const P = [];
    for (let j = 6; j < H - 6; j++) for (let i = 6; i < W - 6; i++) { if (ruhe[j * W + i] || (i > W * 0.42 && j > H * 0.52)) continue; const q = (j * W + i) * 4, h = hell(d, q); if (h < 205) continue; let k = 0; for (const [a, b] of [[5, 0], [-5, 0], [0, 5], [0, -5]]) if (hell(d, q + (a + b * W) * 4) < h - 70) k++; if (k === 4) { z++; P.push([i, j]); } }
    funde.push(z); if (!best || z > best.z) { const k = document.createElement('canvas'); k.width = W; k.height = H; const y = k.getContext('2d'); y.drawImage(c, 0, 0); y.strokeStyle = '#ff0'; for (const p of P.slice(0, 60)) y.strokeRect(p[0] - 9, p[1] - 9, 18, 18); best = { z, k }; }
  }
  await to(name, best.k); return JSON.stringify({ funde, summe: funde.reduce((a, b) => a + b, 0) });
}
