import * as THREE from 'three';
import { makeRng } from '../core/utils.js';
import { G } from '../core/context.js';

// Bodenkarte: eine Textur über die ganze Karte, aus den aufgestellten Dingen gezeichnet. Damit wirkt nichts „hingestellt“:
//   R Nähe zu Mauern, Stämmen und Gegenständen (Schatten in der Ecke, Schmutz)   G Laub- und Nadelstreu unter Bäumen
//   B abgetretener Boden: Fahrspuren, Hauseingänge, Fußwege                       A Feuchte (Pfützen in Senken und Fahrspuren)
// Der Geländeschader (surface.js) mischt danach Erde, Schotter, Streu und Wasser; Gras und Kleinkram (grass.js, streu.js) richten sich ebenso danach.
let DATEN = null;
const TEXTUR = { value: null };
export const bodenTex = TEXTUR;
/** glatte Asphaltstraßen (wege mit art 'asphalt' und breite in m): unabhängig vom groben Raster der Geländefarben */
export const strassenTex = { value: null };

/** Liegt die Stelle auf einer Asphaltstraße? (gleiche Daten wie im Geländeschader) */
export function aufStrasse(x, z) { const t = strassenTex.value, I = t && t.image; if (!I || I.width < 2 || !G.terrain) return false; const H = G.terrain.half, i = Math.floor((x + H) / (2 * H) * I.width), j = Math.floor((z + H) / (2 * H) * I.height); return i >= 0 && j >= 0 && i < I.width && j < I.height && I.data[j * I.width + i] > 90; }

export function baueBodenkarte(T, map, hoch = true) {
  if (TEXTUR.value) TEXTUR.value.dispose(); const n = hoch ? 2048 : 1024, half = T ? T.half : 100, k = n / (2 * half), R = makeRng(91);
  const flaeche = () => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, n, n); x.globalCompositeOperation = 'lighter'; x.lineCap = x.lineJoin = 'round'; return x; }, X = flaeche(), W = flaeche();
  const P = (x, z) => [(x + half) * k, (z + half) * k], b = map?.builder;
  const fleck = (x, z, r, farbe, a, kern = 0.15) => { const [u, v] = P(x, z), q = Math.max(1.2, r * k), g = X.createRadialGradient(u, v, q * kern, u, v, q); g.addColorStop(0, `rgba(${farbe},${a})`); g.addColorStop(0.6, `rgba(${farbe},${a * 0.45})`); g.addColorStop(1, `rgba(${farbe},0)`); X.fillStyle = g; X.fillRect(u - q, v - q, q * 2, q * 2); };
  const ROT = '255,0,0', GRUEN = '0,255,0', BLAU = '0,0,255';
  if (b) {
    for (const t of b.flora.items) { if (t.kind === 'bush') { fleck(t.x, t.z, 1.0 * t.s, ROT, 0.55); continue; } fleck(t.x, t.z, 0.75 * t.s, ROT, 0.85); if (t.kind !== 'palm') { const r = (t.kind === 'pine' ? 3.4 : 3.9) * t.s; fleck(t.x, t.z, r, GRUEN, t.kind === 'dead' ? 0.35 : 0.8); for (let i = 0; i < 3; i++) { const a = R() * 6.28; fleck(t.x + Math.cos(a) * r * 0.7, t.z + Math.sin(a) * r * 0.7, r * 0.5, GRUEN, 0.3); } fleck(t.x, t.z, r, ROT, 0.16, 0.4); } }
    const kasten = (x, z, w, d, yaw, aussen, farbe, a) => { const [u, v] = P(x, z); X.save(); X.translate(u, v); X.rotate(-yaw); for (let i = 1; i <= 5; i++) { const e = aussen * i / 5 * 2; X.fillStyle = `rgba(${farbe},${a / 5})`; X.beginPath(); X.roundRect(-(w + e) / 2 * k, -(d + e) / 2 * k, (w + e) * k, (d + e) * k, e * 0.4 * k); X.fill(); } X.restore(); };
    for (const h of b.houseRects) { kasten(h.cx, h.cz, h.w, h.d, h.yaw, 0.55, ROT, 1); kasten(h.cx, h.cz, h.w, h.d, h.yaw, 1.5, BLAU, 0.62); }
    for (const c of b.coverSpots) { if (c.wall) { const [u, v] = P(c.x, c.z); X.save(); X.translate(u, v); X.rotate(-(c.yaw || 0)); const l = c.r * k, q = 0.75 * k, g = X.createLinearGradient(0, -q, 0, q); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(0.35, 'rgba(255,0,0,0.6)'); g.addColorStop(0.65, 'rgba(255,0,0,0.6)'); g.addColorStop(1, 'rgba(255,0,0,0)'); X.fillStyle = g; X.fillRect(-l, -q, 2 * l, 2 * q); X.restore(); } else fleck(c.x, c.z, c.r * 1.75, ROT, 0.8, 0.45); }
    for (const t of b.doorways) for (let i = 0; i < 6; i++) fleck(t.x + t.nx * (0.4 + i * 0.7) + (R() - 0.5) * 0.7, t.z + t.nz * (0.4 + i * 0.7) + (R() - 0.5) * 0.7, t.hw + 0.5 + R() * 0.4, BLAU, 0.42 - i * 0.05);
  }
  // Wege: abgefahrene Fläche, zwei Fahrspuren; in den Spuren steht stellenweise Wasser
  const nass = map?.env?.nass ?? 0.3;
  for (const w of map?.wege || []) {
    const linie = (off, br, stil, a, x = X) => { x.strokeStyle = `rgba(${stil},${a})`; x.lineWidth = br * k; x.beginPath(); const L = w.p; for (let i = 0; i < L.length - 1; i++) { const [ax, az] = L[i], [bx, bz] = L[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, ox = -(bz - az) / l * off, oz = (bx - ax) / l * off, m = Math.ceil(l / 3); for (let j = i ? 1 : 0; j <= m; j++) { const t = j / m, s = Math.sin((ax + (bx - ax) * t) * 0.23 + (az + (bz - az) * t) * 0.19) * 0.16, [u, v] = P(ax + (bx - ax) * t + ox + s, az + (bz - az) * t + oz + s); i + j ? x.lineTo(u, v) : x.moveTo(u, v); } } x.stroke(); };
    const br = w.w ?? 3.2; if (w.art !== 'asphalt') { linie(0, br * 1.7, BLAU, 0.16); linie(0, br * 1.25, BLAU, 0.2); } for (const s of [-0.78, 0.78]) { for (const q of [0.62, 0.42, 0.24]) linie(s, q, w.art === 'asphalt' ? ROT : BLAU, w.art === 'asphalt' ? 0.08 : 0.24); linie(s, 0.3, '255,255,255', 0.55, W); }
  }
  if (strassenTex.value) strassenTex.value.dispose(); const Q = flaeche(), str = (map?.wege || []).filter((w) => w.breite); Q.globalCompositeOperation = 'source-over'; Q.strokeStyle = '#fff';
  for (const w of str) { Q.lineWidth = w.breite * k; Q.beginPath(); w.p.forEach(([x, z], i) => { const [u, v] = P(x, z); i ? Q.lineTo(u, v) : Q.moveTo(u, v); }); Q.stroke(); }
  { const d = str.length ? Q.getImageData(0, 0, n, n).data : null, m = d ? n : 1, o = new Uint8Array(m * m); if (d) for (let i = 0; i < o.length; i++) o[i] = d[i * 4]; const s = new THREE.DataTexture(o, m, m, THREE.RedFormat); s.unpackAlignment = 1; s.generateMipmaps = !!d; s.minFilter = d ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; s.magFilter = THREE.LinearFilter; s.anisotropy = 4; s.needsUpdate = true; strassenTex.value = s; }
  for (const e of map?.streu || []) fleck(e[0], e[1], e[2], { laub: GRUEN, schutt: BLAU, dunkel: ROT }[e[3]] || BLAU, e[4] ?? 0.7);
  // Feuchte: Senken des Geländes, unruhige Ränder
  const D = X.getImageData(0, 0, n, n).data, F = W.getImageData(0, 0, n, n).data, N = 256, rn = new Float32Array(N * N); for (let i = 0; i < rn.length; i++) rn[i] = R();
  const wert = (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, a = fx * fx * (3 - 2 * fx), c = fy * fy * (3 - 2 * fy), g = (p, q) => rn[(q & 255) * N + (p & 255)]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - c) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * c; };
  const G2 = 512, S = new Float32Array(G2 * G2); if (T) for (let j = 0; j < G2; j++) for (let i = 0; i < G2; i++) { const x = (i + 0.5) / G2 * 2 * half - half, z = (j + 0.5) / G2 * 2 * half - half, h = T.heightAt(x, z), q = 2.2; S[j * G2 + i] = Math.max(0, 1 - T.slopeAt(x, z) * 60) * (0.5 + 3 * ((T.heightAt(x + q, z) + T.heightAt(x - q, z) + T.heightAt(x, z + q) + T.heightAt(x, z - q)) / 4 - h)); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, wx = x / k, wz = y / k, fein = wert(wx * 1.7, wz * 1.7), grob = wert(wx * 0.16 + 40, wz * 0.16) * 0.62 + wert(wx * 0.55, wz * 0.55 + 9) * 0.38, eben = Math.max(0, Math.min(1, S[Math.min(G2 - 1, y * G2 / n | 0) * G2 + Math.min(G2 - 1, x * G2 / n | 0)]));
    const spur = F[i] / 255, nz = (grob - 0.60 + spur * 0.12) * 5 + (fein - 0.5) * 0.35; D[i + 3] = Math.max(0, Math.min(1, nz * eben * 1.6)) * 255 * Math.min(1, nass * 2.2);
    const u = 0.72 + 0.56 * fein; D[i + 1] = Math.min(255, D[i + 1] * u); D[i + 2] = Math.min(255, D[i + 2] * (1.44 - u * 0.44));
  }
  const t = new THREE.DataTexture(new Uint8Array(D.buffer), n, n, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; TEXTUR.value = t; DATEN = { D, n, k, half };
  return t;
}
const _o = [0, 0, 0, 0];
/** Werte der Bodenkarte an der Stelle (x, z): [Ecke, Streu, abgetreten, nass], je 0…1 (das zurückgegebene Feld wird wiederverwendet) */
export function boden(x, z) { if (!DATEN || Math.abs(x) > DATEN.half || Math.abs(z) > DATEN.half) { _o[0] = _o[1] = _o[2] = _o[3] = 0; return _o; } const { D, n, k, half } = DATEN, u = Math.min(n - 1, Math.max(0, (x + half) * k | 0)), v = Math.min(n - 1, Math.max(0, (z + half) * k | 0)), i = (v * n + u) * 4; _o[0] = D[i] / 255; _o[1] = D[i + 1] / 255; _o[2] = D[i + 2] / 255; _o[3] = D[i + 3] / 255; return _o; }
