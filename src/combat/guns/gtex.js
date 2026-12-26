import * as THREE from 'three';

// Prozedurale Oberflächen für die Waffen in der Ego-Ansicht: Holzmaserung, Bakelit, Brünierung/Parkerisierung, Polymer.
// UV-Koordinaten der Profilteile sind Meter (Seitenansicht z/y) -> Wiederholung pro Meter.

function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }   // im Arbeitsspeicher zeichnen: von der Grafikkarte zurücklesen kostete eine Viertelsekunde
function tex(c, rx, ry, srgb) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Holzmaserung (Graustufen, wird mit der Materialfarbe multipliziert); lam = Schichtholz (AKM) */
function wood(seed, lam) {
  const W = 1024, H = 256, [c, x] = canvas(W, H), r = rnd(seed);
  x.fillStyle = '#e2e2e2'; x.fillRect(0, 0, W, H);
  // breite Jahresring-Bänder
  for (let i = 0; i < 26; i++) {
    const y0 = r() * H, amp = 4 + r() * 14, f = (1 + r() * 2.5) * Math.PI * 2 / W, ph = r() * 7, w = 3 + r() * 12, v = 150 + r() * 70;
    x.strokeStyle = `rgba(${v * 0.9 | 0},${v * 0.9 | 0},${v * 0.9 | 0},${0.25 + r() * 0.35})`; x.lineWidth = w; x.beginPath();
    for (let u = 0; u <= W; u += 8) { const yy = y0 + Math.sin(u * f + ph) * amp + Math.sin(u * f * 3.1 + ph * 2) * amp * 0.25; u ? x.lineTo(u, yy) : x.moveTo(u, yy); }
    x.stroke();
  }
  // feine Fasern
  for (let i = 0; i < 520; i++) {
    const y0 = r() * H, len = 60 + r() * 400, u0 = r() * W, v = 120 + r() * 90, sl = (r() - 0.5) * 0.04;
    x.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},${0.12 + r() * 0.25})`; x.lineWidth = 0.6 + r() * 1.2; x.beginPath(); x.moveTo(u0, y0); x.lineTo(u0 + len, y0 + len * sl); x.stroke();
  }
  // Poren
  for (let i = 0; i < 2600; i++) { const v = 90 + r() * 80; x.fillStyle = `rgba(${v | 0},${v | 0},${v | 0},0.35)`; x.fillRect(r() * W, r() * H, 1 + r() * 3, 1); }
  if (lam) for (let y = 0; y < H; y += 9 + (r() * 6 | 0)) { x.fillStyle = 'rgba(70,70,70,0.22)'; x.fillRect(0, y, W, 1); }
  return tex(c, 2.6, 9, true);
}
/** fleckiges Rauschen für Rauheit / Farbvariation */
function noise(seed, base, amp, blobs, W = 256) {
  const [c, x] = canvas(W, W), r = rnd(seed), img = x.createImageData(W, W);
  for (let i = 0; i < W * W; i++) { const v = base + (r() - 0.5) * amp; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  x.putImageData(img, 0, 0);
  for (let i = 0; i < blobs; i++) {
    const px = r() * W, py = r() * W, rad = 6 + r() * 30, v = base + (r() - 0.5) * amp * 1.6;
    const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(${v | 0},${v | 0},${v | 0},0.35)`); g.addColorStop(1, `rgba(${v | 0},${v | 0},${v | 0},0)`);
    x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  return c;
}

/** Echtes Holz: Ausschnitt einer Foto-Textur (Poly Haven „wood_table_worn“, CC0) ersetzt die gezeichnete Maserung, sobald sie geladen ist.
 *  Die Helligkeit wird auf den Mittelwert bezogen – der Farbton des Holzes kommt weiter aus der Materialfarbe der Waffe. */
function photoWood(t, oy) {
  const [nc, nx] = canvas(1024, 256); nx.fillStyle = 'rgb(128,128,255)'; nx.fillRect(0, 0, 1024, 256);
  t.normal = tex(nc, 2.6, 9, false);
  const load = (suf, cb) => { const im = new Image(); im.onload = () => cb(im); im.src = 'assets/textures/gunwood_' + suf + '.jpg'; };
  load('diff', (im) => {
    const c = t.map.image, x = c.getContext('2d'); x.drawImage(im, 40, oy, 717, 207, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data; let m = [0, 0, 0];
    for (let i = 0; i < p.length; i += 4) { m[0] += p[i]; m[1] += p[i + 1]; m[2] += p[i + 2]; }
    m = m.map((v) => v / (p.length / 4));
    for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) p[i + k] = Math.min(255, p[i + k] / m[k] * 208);
    x.putImageData(d, 0, 0);
    t.map.wrapS = t.map.wrapT = THREE.MirroredRepeatWrapping; t.map.needsUpdate = true;
  });
  load('nor', (im) => { nx.drawImage(im, 40, oy, 717, 207, 0, 0, 1024, 256); t.normal.wrapS = t.normal.wrapT = THREE.MirroredRepeatWrapping; t.normal.needsUpdate = true; });
  return t;
}

/** Rauschtextur für Gebrauchsspuren (kachelbar): R = große Helligkeitsflecken, G = feines Korn/Griffspuren, B = Kratzer, A = Abnutzungsflecken */
let GUN_NOISE = null;
export function gunNoiseTexture() {
  if (GUN_NOISE) return GUN_NOISE;
  const N = 256, r = rnd(909);
  const fbm = (oct, base) => {
    const out = new Float32Array(N * N); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const cells = base << o, g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r();
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = x / N * cells, fy = y / N * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = g[(iy % cells) * cells + ix % cells], b = g[(iy % cells) * cells + (ix + 1) % cells], c = g[((iy + 1) % cells) * cells + ix % cells], d = g[((iy + 1) % cells) * cells + (ix + 1) % cells];
        out[y * N + x] += (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * amp;
      }
      tot += amp; amp *= 0.5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  };
  const R = fbm(4, 3), Gc = fbm(4, 10), A = fbm(5, 4);
  // Kratzer: dünne, meist längs laufende Striche (an den Rändern umgebrochen gezeichnet -> nahtlos)
  const [sc, sx] = canvas(N, N); sx.fillStyle = '#000'; sx.fillRect(0, 0, N, N); sx.lineCap = 'round';
  for (let i = 0; i < 150; i++) {
    const x0 = r() * N, y0 = r() * N, a = (r() < 0.7 ? (r() - 0.5) * 0.5 : r() * 6.283), len = 8 + r() * 46, v = 120 + r() * 135;
    sx.strokeStyle = `rgb(${v | 0},${v | 0},${v | 0})`; sx.lineWidth = 0.5 + r() * 0.7;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { sx.beginPath(); sx.moveTo(x0 + ox, y0 + oy); sx.lineTo(x0 + ox + Math.cos(a) * len, y0 + oy + Math.sin(a) * len); sx.stroke(); }
  }
  const sd = sx.getImageData(0, 0, N, N).data, d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { d[i * 4] = R[i] * 255; d[i * 4 + 1] = Gc[i] * 255; d[i * 4 + 2] = sd[i * 4]; d[i * 4 + 3] = Math.max(0, Math.min(255, (A[i] - 0.5) * 2.2 * 255 + 127)); }
  GUN_NOISE = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  GUN_NOISE.wrapS = GUN_NOISE.wrapT = THREE.RepeatWrapping; GUN_NOISE.generateMipmaps = true; GUN_NOISE.minFilter = THREE.LinearMipmapLinearFilter; GUN_NOISE.magFilter = THREE.LinearFilter; GUN_NOISE.anisotropy = 4; GUN_NOISE.needsUpdate = true;
  return GUN_NOISE;
}

/** Feinstruktur der Oberflächen in echter Größe (eine Kachel = DETAIL_TILE Meter): RG = Steigung (für die Normale), B = Höhe, A = Vertiefung.
 *  blast = gestrahltes/eloxiertes Metall, poly = genarbter Kunststoff, brush = längs geschliffener Stahl, check = Fischhaut (Rauten),
 *  stip = grobe Punktnarbung, ribs = waagerechte Rillen (Schaftkappe) */
export const DETAIL_TILE = 0.032;
const DETAIL = new Map();
export function gunDetailTexture(type) {
  if (DETAIL.has(type)) return DETAIL.get(type);
  const N = 256, r = rnd(type.length * 977 + type.charCodeAt(0)), h = new Float32Array(N * N);
  const value = (cx, cy, amp) => {   // kachelbares Wertrauschen mit cx × cy Zellen
    const g = new Float32Array(cx * cy); for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * cx, fy = y / N * cy, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = g[iy * cx + ix], b = g[iy * cx + (ix + 1) % cx], c = g[((iy + 1) % cy) * cx + ix], d = g[((iy + 1) % cy) * cx + (ix + 1) % cx];
      h[y * N + x] += (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * amp;
    }
  };
  const cells = (n, fn) => {   // Zellstruktur: Abstand zum nächsten und übernächsten Keim (je Rasterfeld ein Keim)
    const px = new Float32Array(n * n), py = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { px[i] = 0.12 + r() * 0.76; py[i] = 0.12 + r() * 0.76; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * n, fy = y / N * n, ix = Math.floor(fx), iy = Math.floor(fy); let d1 = 9, d2 = 9;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
        const k = ((iy + v + n) % n) * n + (ix + u + n) % n, dx = ix + u + px[k] - fx, dy = iy + v + py[k] - fy, q = Math.sqrt(dx * dx + dy * dy);
        if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q;
      }
      h[y * N + x] += fn(d1, d2);
    }
  };
  const tri = (v) => 1 - Math.abs((v - Math.floor(v)) * 2 - 1);
  if (type === 'blast') { value(44, 44, 0.45); value(88, 88, 0.35); value(128, 128, 0.2); }
  else if (type === 'poly') { cells(30, (a, b) => Math.min(1, (b - a) * 1.9) * 0.8); value(90, 90, 0.2); }
  else if (type === 'stip') { cells(20, (a) => Math.max(0, 1 - a * a * 2.4)); value(90, 90, 0.1); }
  else if (type === 'brush') { value(5, 128, 0.5); value(11, 90, 0.35); value(40, 128, 0.15); }
  else if (type === 'check') for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = Math.min(1, 1.25 * Math.min(tri(x / N * 17 + y / N * 10), tri(x / N * 17 - y / N * 10)));
  else if (type === 'ribs') for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] = Math.min(1, 1.6 * tri(y / N * 14));
  const d = new Uint8Array(N * N * 4), b8 = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, gx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * 2.4, gy = (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * 2.4;
    d[i * 4] = b8(127.5 + gx * 127.5); d[i * 4 + 1] = b8(127.5 + gy * 127.5); d[i * 4 + 2] = b8(h[i] * 255); d[i * 4 + 3] = b8(Math.min(1, h[i] * 1.6) * 255);
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  DETAIL.set(type, t); return t;
}

/** Schriftatlas für Gravuren und aufgemalte Zeichen: jede Beschriftung wird einmal gezeichnet und als Ausschnitt geliefert */
let ATLAS = null;
export function markAtlas() {
  if (ATLAS) return ATLAS;
  const W = 2048, H = 1024, [c, x] = canvas(W, H), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  ATLAS = { texture: t, cx: 4, cy: 4, W, H, x, map: new Map() };
  return ATLAS;
}
const PAINT = { engrave: ['rgba(8,8,9,0.82)', 'rgba(205,208,214,0.30)'], white: ['rgba(226,226,220,0.92)', null], red: ['rgba(190,38,28,0.95)', null], light: ['rgba(196,199,204,0.6)', null], yellow: ['rgba(206,176,62,0.92)', null] };
export function markCell(txt, paint = 'engrave') {
  const A = markAtlas(), key = paint + '|' + txt;
  if (A.map.has(key)) return A.map.get(key);
  const px = 44, font = `600 ${px}px "Helvetica Neue", Arial, sans-serif`, x = A.x; x.font = font;
  const w = Math.ceil(x.measureText(txt).width) + 10, h = px + 12;
  if (A.cx + w > A.W) { A.cx = 4; A.cy += h + 4; }
  if (A.cy + h > A.H) return null;
  const [dark, lite] = PAINT[paint] || PAINT.engrave; x.textBaseline = 'middle';
  if (lite) { x.fillStyle = lite; x.fillText(txt, A.cx + 5, A.cy + h / 2 + 2.5); }
  x.fillStyle = dark; x.fillText(txt, A.cx + 5, A.cy + h / 2);
  const cell = { u0: A.cx / A.W, u1: (A.cx + w) / A.W, v0: 1 - (A.cy + h) / A.H, v1: 1 - A.cy / A.H, asp: w / h, cap: px * 0.72 / h };
  A.cx += w + 4; A.texture.needsUpdate = true; A.map.set(key, cell); return cell;
}

const cache = new Map();
export function gunTexture(key) {
  if (typeof document === 'undefined') return null;
  if (cache.has(key)) return cache.get(key);
  let t = null;
  if (key === 'wood' || key === 'wood2') t = photoWood({ map: wood(key === 'wood' ? 7 : 11, true) }, key === 'wood' ? 120 : 420);
  else if (key === 'buche') t = photoWood({ map: wood(31, false) }, 420);
  else if (key === 'nussbaum' || key === 'nusschk') t = photoWood({ map: wood(23, false) }, 210);
  else if (key === 'walnut') t = photoWood({ map: wood(23, false) }, 700);
  else if (key === 'bake') t = { map: tex(noise(5, 225, 40, 90), 14, 14, true), rough: tex(noise(6, 200, 70, 60), 10, 10) };
  cache.set(key, t);
  return t;
}
