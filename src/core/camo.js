import * as THREE from 'three';

// Uniformstoffe. Die Muster (assets/figur/tarn0 weiche Verläufe mit Zweigen und Lichtpunkten, tarn1 Fleckdruck; tools/blender/tarn.py) sind Masken: welcher der fünf
// Farbtöne wo gedruckt ist. Gemischt wird beim Laden, je Uniform eine Textur. Die Falten (assets/figur/knitter, tools/blender/knitter.py) sind gerechneter, gestauchter Stoff.
// Gedeckte, echte Tarnfarben statt Signalfarben; die Teamkennung ist zusätzlich eine farbige Armbinde.
const TONES = {   // [Muster, Grund, zweiter Grund, Flecken, dunkel, hell]
  0: [0, 0x6c6f62, 0x555b50, 0x434b3e, 0x262825, 0x8b8c7f],   // graugrün
  1: [1, 0x97815f, 0x7d6849, 0x68583f, 0x423427, 0xae9b7a],   // sandbraun
  // Battle Royale (keine Teams): jeder Spieler zufällig
  2: [0, 0x5c5a3c, 0x474a2f, 0x36421f, 0x231d14, 0x7c7857],   // Laubwald
  3: [1, 0xb39c74, 0x97805a, 0x867250, 0x5f4a33, 0xc7b591],   // Wüste
  4: [1, 0x74767a, 0x5d5f62, 0x4a4c4f, 0x2c2d2f, 0x93948f],   // Stadt
  5: [0, 0x877a58, 0x696547, 0x535f3a, 0x3e3022, 0xa9a184],   // Mehrzweck
  6: [0, 0x2a2b2c, 0x242526, 0x1f2021, 0x161718, 0x343536],   // schwarz
  7: [0, 0x555a3f, 0x50563c, 0x4b5138, 0x41462f, 0x5d6247],   // oliv
};
export const BR_LOOKS = 6;   // Tarnmuster 2..7
const cache = new Map(), BASIS = new URL('../../assets/figur/', import.meta.url);
const lade = (n) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { console.error('Stoff fehlt:', n); ok(null); }; i.src = new URL(n + '.webp', BASIS); });
const [TARN0, TARN1, FALTEN] = await Promise.all(['tarn0', 'tarn1', 'knitter'].map(lade));

const NACH_SRGB = new Uint8Array(4097).map((_, i) => { const v = i / 4096; return Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255); });
/** Tarntextur für eine Uniform (0/1 = Teams, 2..7 Battle Royale); dark = dunklere Variante (Hosen); nah = Ego-Ärmel in doppelter Auflösung.
 *  Eine Kachel ist 0,42 m breit und 0,84 m hoch; die Abwicklung zählt in beide Richtungen in 0,42 m, deshalb die halbe Wiederholung */
export function camoTexture(team, dark = false, nah = false) {
  const key = team + (dark ? 'd' : 'l') + (nah ? 'n' : ''); if (cache.has(key)) return cache.get(key);
  const [art, ...ton] = TONES[team], bild = art ? TARN1 : TARN0, w = nah ? 1024 : 512, h = w * 2, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true });
  const T = ton.map((v) => { const q = new THREE.Color(v); q.multiplyScalar(dark ? 0.62 : 0.76); return [q.r * 4096, q.g * 4096, q.b * 4096]; });   // (linear)
  if (bild) x.drawImage(bild, 0, 0, w, h); const D = x.getImageData(0, 0, w, h), d = D.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i] / 255, b = d[i + 1] / 255, q = d[i + 2] / 127.5 - 1, u = q < 0 ? -q : 0, v = q > 0 ? q : 0;
    for (let k = 0; k < 3; k++) { let f = T[0][k] + (T[1][k] - T[0][k]) * a; f += (T[2][k] - f) * b; f += (T[3][k] - f) * u; f += (T[4][k] - f) * v; d[i + k] = NACH_SRGB[f | 0]; }
    d[i + 3] = 255;
  }
  x.putImageData(D, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 0.5); t.anisotropy = 8; cache.set(key, t); return t;
}

/** Falten und Knicke des Stoffs: RG = Neigung, B = Tal (dunkel) bis Faltenrücken (hell). wounds.js liest alle Stoffe in dieser Belegung */
let CLOTH = null;
export function clothNormal() {
  if (CLOTH) return CLOTH;
  let q = FALTEN; if (!q) { q = document.createElement('canvas'); q.width = q.height = 4; const x = q.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 4, 4); }
  CLOTH = new THREE.Texture(q); CLOTH.wrapS = CLOTH.wrapT = THREE.RepeatWrapping; CLOTH.anisotropy = 8; CLOTH.needsUpdate = true; return CLOTH;
}
/** Gewebe aus der Nähe (Köper, 0,9 mm je Rippe): RG = Neigung, B = Höhe; eine Kachel ist 28 mm breit */
let WEBE = null;
export function gewebe() {
  if (WEBE) return WEBE; const N = 256, R = 32, H = new Float32Array(N * N), d = new Uint8Array(N * N * 4), T = Math.PI * 2; let s = 991; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const dick = new Float32Array(R * 2).map(() => 0.9 + 0.2 * r()), korn = new Float32Array(N * N).map(r);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * R, v = y / N * R, p = ((u + v) % 1 + 1) % 1, f = 0.5 + 0.5 * Math.cos((u - v) * T), rippe = Math.pow(Math.sin(p * Math.PI), 0.8) * dick[Math.floor(u + v) % R];
    H[y * N + x] = rippe * (0.66 + 0.34 * f) + korn[y * N + x] * 0.16;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, a = (H[y * N + ((x + 1) & 255)] - H[y * N + ((x + 255) & 255)]) * 0.75, b = (H[((y + 1) & 255) * N + x] - H[((y + 255) & 255) * N + x]) * 0.75, l = Math.hypot(a, b, 1); d[i * 4] = 127.5 - a / l * 127.5; d[i * 4 + 1] = 127.5 - b / l * 127.5; d[i * 4 + 2] = Math.min(255, H[i] * 220); d[i * 4 + 3] = 255; }
  WEBE = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); WEBE.wrapS = WEBE.wrapT = THREE.RepeatWrapping; WEBE.generateMipmaps = true; WEBE.minFilter = THREE.LinearMipmapLinearFilter; WEBE.magFilter = THREE.LinearFilter; WEBE.anisotropy = 8; WEBE.needsUpdate = true; return WEBE;
}
/** Cordura der Ausrüstung aus der Nähe: Leinwandbindung aus dicken, ungleichen Fäden (0,9 mm); Belegung wie gewebe(), eine Kachel ist 40 mm breit */
let CORDURA = null;
export function cordura() {
  if (CORDURA) return CORDURA; const N = 256, R = 44, H = new Float32Array(N * N), d = new Uint8Array(N * N * 4), PI = Math.PI; let s = 4711; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const kett = new Float32Array(R).map(() => 0.82 + 0.36 * r()), schuss = new Float32Array(R).map(() => 0.82 + 0.36 * r()), korn = new Float32Array(N * N).map(r);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * R, v = y / N * R, i = Math.floor(u) % R, j = Math.floor(v) % R, a = Math.sin((u % 1) * PI), b = Math.sin((v % 1) * PI), oben = (i + j) & 1;   // abwechselnd liegt der Kett- oder der Schussfaden oben
    H[y * N + x] = (oben ? Math.sqrt(a) * kett[i] * (0.55 + 0.45 * b) : Math.sqrt(b) * schuss[j] * (0.55 + 0.45 * a)) + korn[y * N + x] * 0.12;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, a = (H[y * N + ((x + 1) & 255)] - H[y * N + ((x + 255) & 255)]) * 0.7, b = (H[((y + 1) & 255) * N + x] - H[((y + 255) & 255) * N + x]) * 0.7, l = Math.hypot(a, b, 1); d[i * 4] = 127.5 - a / l * 127.5; d[i * 4 + 1] = 127.5 - b / l * 127.5; d[i * 4 + 2] = Math.min(255, H[i] * 190); d[i * 4 + 3] = 255; }
  CORDURA = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); CORDURA.wrapS = CORDURA.wrapT = THREE.RepeatWrapping; CORDURA.generateMipmaps = true; CORDURA.minFilter = THREE.LinearMipmapLinearFilter; CORDURA.magFilter = THREE.LinearFilter; CORDURA.anisotropy = 8; CORDURA.needsUpdate = true; return CORDURA;
}
