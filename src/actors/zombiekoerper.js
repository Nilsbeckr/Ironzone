import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FF } from './body.js';
import { woundify } from './wounds.js';
import { zombiegesicht, STRAEHNEN } from './gesicht.js';
import { weld } from '../core/weld.js';
import { her, HAND } from './bindung.js';
import { kleidung } from './haut.js';
import { makeRng } from '../core/utils.js';

// Körper der Zombies aus geformten Teilen (tools/formen/figur/zombie.mjs): ausgemergelter Leib, darüber zerrissene Kleidung als eigene Schicht.
// Farbe je Ecke (Haut, Leichenflecken, Blut, Dreck, in a die Rauheit) mal feine, kachelnde Textur (Poren, Adern bzw. Gewebe).

const T2 = Math.PI * 2, clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hs = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function nz(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hs(i, j, k), hs(i + 1, j, k), u), l(hs(i, j + 1, k), hs(i + 1, j + 1, k), u), v), l(l(hs(i, j, k + 1), hs(i + 1, j, k + 1), u), l(hs(i, j + 1, k + 1), hs(i + 1, j + 1, k + 1), u), v), w);
}
const fb = (x, y, z) => nz(x, y, z) * 0.6 + nz(x * 2.3 + 7, y * 2.3, z * 2.3) * 0.4;
const lin = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; }, mix = (a, b, t) => { a[0] += (b[0] - a[0]) * t; a[1] += (b[1] - a[1]) * t; a[2] += (b[2] - a[2]) * t; return a; };

// ---------------------------------------------------------------- Texturen
const leinwand = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d', { willReadFrequently: true })]; };
const alsTex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
/** kachelnd zeichnen: alles, was über den Rand ragt, erscheint gegenüber wieder */
const rundum = (x, n, px, py, R, fn) => { for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) if (px + ox > -R && px + ox < n + R && py + oy > -R && py + oy < n + R) { x.save(); x.translate(px + ox, py + oy); fn(); x.restore(); } };
const fleck = (x, n, px, py, r, col, a) => rundum(x, n, px, py, r, () => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.5, `rgba(${col},${a * 0.5})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(-r, -r, 2 * r, 2 * r); });
function relief(hoehe, n, k) {   // Höhenbild -> Normalenkarte
  const d = hoehe.getImageData(0, 0, n, n).data, [c, x] = leinwand(n), I = x.createImageData(n, n), o = I.data, h = (i, j) => d[(((j + n) % n) * n + (i + n) % n) * 4] / 255;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const dx = (h(i - 1, j) - h(i + 1, j)) * k, dy = (h(i, j + 1) - h(i, j - 1)) * k, l = Math.hypot(dx, dy, 1), q = (j * n + i) * 4; o[q] = (dx / l * 0.5 + 0.5) * 255; o[q + 1] = (dy / l * 0.5 + 0.5) * 255; o[q + 2] = (0.5 / l + 0.5) * 255; o[q + 3] = 255; }
  x.putImageData(I, 0, 0); return alsTex(c, false);
}
/** Haut: Poren, Pergamentfalten, durchscheinende Adern, kleine Risse; fast weiß, die Farbe kommt aus den Ecken */
function hautTex() {
  const n = 1024, [c, x] = leinwand(n), [hc, h] = leinwand(n), r = makeRng(611);
  x.fillStyle = '#dcd8d0'; x.fillRect(0, 0, n, n); h.fillStyle = '#808080'; h.fillRect(0, 0, n, n);
  for (let i = 0; i < 520; i++) fleck(x, n, r() * n, r() * n, 14 + r() * 70, ['150,120,112', '190,196,160', '120,112,124', '236,226,206'][i & 3], 0.1 + r() * 0.16);
  for (let i = 0; i < 260; i++) fleck(h, n, r() * n, r() * n, 6 + r() * 26, r() < 0.5 ? '40,40,40' : '200,200,200', 0.12 + r() * 0.12);
  const ast = (px, py, a, b, len) => { for (let s = 0; s < len; s++) { a += (r() - 0.5) * 0.5; const qx = px + Math.cos(a) * 7, qy = py + Math.sin(a) * 7; rundum(x, n, px, py, 12, () => { x.strokeStyle = `rgba(64,70,96,${0.1 + b * 0.05})`; x.lineCap = 'round'; x.lineWidth = b * 2.4; x.beginPath(); x.moveTo(0, 0); x.lineTo(qx - px, qy - py); x.stroke(); x.strokeStyle = `rgba(62,58,88,${0.1 + b * 0.05})`; x.lineWidth = b; x.stroke(); }); rundum(h, n, px, py, 12, () => { h.strokeStyle = 'rgba(255,255,255,0.1)'; h.lineCap = 'round'; h.lineWidth = b * 1.8; h.beginPath(); h.moveTo(0, 0); h.lineTo(qx - px, qy - py); h.stroke(); }); px = qx; py = qy; if (b > 0.9 && r() < 0.12) ast(px, py, a + (r() < 0.5 ? 0.8 : -0.8), b * 0.62, len * 0.5); } };
  for (let i = 0; i < 15; i++) ast(r() * n, r() * n, r() * T2, 1.4 + r() * 1.6, 20 + r() * 22);
  for (let i = 0; i < 1500; i++) { const px = r() * n, py = r() * n, a = (r() - 0.5) * 0.7 + (i % 5 ? 0 : 1.5), l = 8 + r() * 26; rundum(h, n, px, py, 34, () => { h.strokeStyle = `rgba(20,20,20,${0.08 + r() * 0.16})`; h.lineWidth = 0.8 + r() * 1.2; h.beginPath(); h.moveTo(0, 0); h.quadraticCurveTo(Math.cos(a) * l * 0.5, Math.sin(a) * l * 0.5 + 3, Math.cos(a) * l, Math.sin(a) * l); h.stroke(); }); }
  for (let i = 0; i < 26000; i++) { const px = r() * n, py = r() * n, s = 0.7 + r() * 1.3; h.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.22})`; h.fillRect(px, py, s, s); if (i % 3 === 0) { x.fillStyle = `rgba(80,58,50,${0.06 + r() * 0.14})`; x.fillRect(px, py, s, s); } }
  for (let i = 0; i < 9; i++) { const px = r() * n, py = r() * n, a = r() * T2, l = 14 + r() * 40; for (const [k, w, col] of [[x, 6, 'rgba(92,44,40,0.3)'], [x, 1.6, 'rgba(60,16,14,0.6)'], [h, 3, 'rgba(0,0,0,0.6)']]) rundum(k, n, px, py, 60, () => { k.strokeStyle = col; k.lineWidth = w; k.lineCap = 'round'; k.beginPath(); k.moveTo(0, 0); k.lineTo(Math.cos(a) * l, Math.sin(a) * l); k.stroke(); }); }   // Kratzer
  return [alsTex(c), relief(h, n, 3.2)];
}
/** Stoffe: Muster (Farbe), Schmutz, Löcher im Alphakanal mit ausgefransten Fäden */
const MUSTER = {
  flanell: (x, n, r, v) => { const [a, b] = [['#4a2724', '#1d1c1c'], ['#33403a', '#171b1a'], ['#3b414b', '#1b1c22']][v % 3]; x.fillStyle = a; x.fillRect(0, 0, n, n); const f = n / 8; for (let i = 0; i < 8; i++) { x.fillStyle = b; x.globalAlpha = 0.55; x.fillRect(i * f, 0, f * 0.42, n); x.fillRect(0, i * f, n, f * 0.42); x.globalAlpha = 0.28; x.fillStyle = '#a89c80'; x.fillRect(i * f + f * 0.68, 0, f * 0.06, n); x.fillRect(0, i * f + f * 0.68, n, f * 0.06); } x.globalAlpha = 1; },
  shirt: (x, n, r, v) => { x.fillStyle = ['#8d8674', '#5b5f5e', '#6d5a4c'][v % 3]; x.fillRect(0, 0, n, n); },
  hemd: (x, n, r) => { x.fillStyle = '#7f868b'; x.fillRect(0, 0, n, n); x.fillStyle = 'rgba(52,62,82,0.4)'; for (let i = 0; i < 64; i++) x.fillRect(i * n / 64, 0, n / 256, n); },
  kittel: (x, n, r) => { x.fillStyle = '#74827f'; x.fillRect(0, 0, n, n); x.fillStyle = 'rgba(52,70,76,0.6)'; for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { x.beginPath(); x.arc((i + (j & 1) / 2) * n / 32, j * n / 32, n / 330, 0, 7); x.fill(); } },
  jacke: (x, n, r, v) => { x.fillStyle = ['#34382e', '#2b2d33', '#3d3329'][v % 3]; x.fillRect(0, 0, n, n); },
  jeans: (x, n, r) => { x.fillStyle = '#35414f'; x.fillRect(0, 0, n, n); x.lineWidth = 1; for (let i = -n; i < n; i += 4) for (const o of [0]) { x.strokeStyle = i % 8 ? 'rgba(16,22,34,0.35)' : 'rgba(150,165,185,0.13)'; x.beginPath(); x.moveTo(i + o, 0); x.lineTo(i + n + o, n); x.stroke(); } for (let i = 0; i < 40; i++) fleck(x, n, r() * n, r() * n, 40 + r() * 90, '130,142,156', 0.14); },
  hose: (x, n, r, v) => { x.fillStyle = ['#3a352e', '#2a2a2c', '#5e543f'][v % 3]; x.fillRect(0, 0, n, n); },
};
function stoffTex(art, v, loecher) {
  const n = 1024, [c, x] = leinwand(n), r = makeRng(900 + v * 71 + art.length * 13);
  MUSTER[art](x, n, r, v);
  for (let i = 0; i < 24000; i++) { x.fillStyle = r() < 0.55 ? 'rgba(0,0,0,0.13)' : 'rgba(235,228,205,0.07)'; const q = r() < 0.5; x.fillRect(r() * n, r() * n, q ? 5 : 1.4, q ? 1.4 : 5); }   // Fäden
  for (let i = 0; i < 90; i++) fleck(x, n, r() * n, r() * n, 20 + r() * 120, ['58,46,32', '30,26,20', '92,80,60'][i % 3], 0.12 + r() * 0.2);
  for (let i = 0; i < 60; i++) { const px = r() * n, py = r() * n, s = 1 + r() ** 3 * 7; rundum(x, n, px, py, 12, () => { x.fillStyle = `rgba(38,9,7,${0.4 + r() * 0.4})`; x.beginPath(); x.ellipse(0, 0, s, s * (1 + r() * 0.8), 0, 0, 7); x.fill(); }); }
  for (let i = 0; i < loecher; i++) {   // Risse: längs aufgegangen, Fäden quer darüber
    const px = r() * n, py = r() * n, L = 18 + r() * 74, B = L * (0.16 + r() * 0.42), a = (r() - 0.5) * 1.3 + (r() < 0.3 ? 1.57 : 0), P = Array.from({ length: 30 }, (_, k) => { const t = k / 30 * T2, q = 0.72 + r() * 0.42; return [Math.cos(t) * B * q, Math.sin(t) * L * q]; });
    rundum(x, n, px, py, L * 1.3, () => { x.rotate(a); x.beginPath(); P.forEach((p, k) => x[k ? 'lineTo' : 'moveTo'](p[0] * 1.16, p[1] * 1.06)); x.closePath(); x.fillStyle = 'rgba(150,140,118,0.4)'; x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); P.forEach((p, k) => x[k ? 'lineTo' : 'moveTo'](...p)); x.closePath(); x.fillStyle = '#000'; x.fill(); x.globalCompositeOperation = 'source-over'; });
    const faden = Array.from({ length: 3 + (L / 12 | 0) }, () => [(r() - 0.5) * 1.7 * L, r(), (r() - 0.5) * 12]);
    rundum(x, n, px, py, L * 1.3, () => { x.rotate(a); x.strokeStyle = 'rgba(128,120,102,1)'; x.lineWidth = 1.6; for (const [y, q, d] of faden) { const w = B * Math.sqrt(Math.max(0, 1 - (y / L) ** 2)); x.beginPath(); x.moveTo(-w * 1.1, y); if (q < 0.45) x.lineTo(w * 1.1, y + d); else x.lineTo(-w * (1 - q), y + d); x.stroke(); } });
  }
  return alsTex(c);
}
function gewebe() {
  const n = 1024, [c, x] = leinwand(n), r = makeRng(77), I = x.createImageData(n, n), d = I.data;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (j * n + i) * 4, u = Math.sin(i / n * T2 * 170) * Math.sin(j / n * T2 * 170); d[q] = d[q + 1] = d[q + 2] = 128 + u * 13 + (r() - 0.5) * 16; d[q + 3] = 255; }
  x.putImageData(I, 0, 0); for (let i = 0; i < 420; i++) fleck(x, n, r() * n, r() * n, 14 + r() * 60, i & 1 ? '0,0,0' : '255,255,255', 0.1 + r() * 0.14);
  return relief(x, n, 2.4);
}
const MATS = new Map(), einmal = (k, f) => { if (!MATS.has(k)) MATS.set(k, f()); return MATS.get(k); };
export const HAUT = () => einmal('haut', () => { const [map, nrm] = hautTex(); return woundify(new THREE.MeshStandardMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(0.8, 0.8), vertexColors: true, roughness: 0.7 }), undefined, 'skin'); });
export const NASS = () => einmal('nass', () => woundify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), undefined, 'skin'));   // Augen, Zähne, Fleisch, Schuhe
const STOFF = (art, v, l) => einmal(art + v + l, () => woundify(new THREE.MeshStandardMaterial({ map: stoffTex(art, v, l), normalMap: einmal('gewebe', gewebe), normalScale: new THREE.Vector2(0.8, 0.8), vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.93 }), undefined, 'cloth'));
export { STOFF, einmal, alsTex, leinwand, fb, nz, ss, lin, mix, relief, fleck, rundum, leer };

// ---------------------------------------------------------------- Teile
/** Lose Dreiecke eines Teils: Farbe male(p, n, w) -> [r, g, b, Rauheit], Abwicklung um die y-Achse. o: mir (x gespiegelt), d (Verschiebung), achse 'z' (Abwicklung um die z-Achse), rep (Wiederholungen am Umfang), T (Höhe einer Kachel) */
export function teil(src, male, o = {}) {
  const P = src.attributes.position, N = src.attributes.normal, W = src.attributes.wear, U = o.uv && src.attributes.uv, I = src.index, n = I ? I.count : P.count, m = o.mir ? -1 : 1, d = o.d || [0, 0, 0], rep = o.rep || 1, T = o.T || 0.42, cz = o.cz || 0;
  const p = new Float32Array(n * 3), q = new Float32Array(n * 3), uv = new Float32Array(n * 2), c = new Float32Array(n * 4), memo = new Map();
  for (let t = 0; t < n; t += 3) {
    const A = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const e = t + (o.mir ? 2 - k : k), v = I ? I.getX(e) : e, i = t + k;
      p[i * 3] = P.getX(v) * m + d[0]; p[i * 3 + 1] = P.getY(v) + d[1]; p[i * 3 + 2] = P.getZ(v) + d[2]; q[i * 3] = N.getX(v) * m; q[i * 3 + 1] = N.getY(v); q[i * 3 + 2] = N.getZ(v);
      let f = memo.get(v); if (!f) memo.set(v, (f = male([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]], W ? W.getX(v) : 0).slice())); c.set(f, i * 4);
      A[k] = Math.atan2(p[i * 3], o.achse === 'z' ? p[i * 3 + 1] : -(p[i * 3 + 2] - cz)) / T2;
    }
    if (U) { for (let k = 0; k < 3; k++) { const e = t + (o.mir ? 2 - k : k), v = I ? I.getX(e) : e; uv[(t + k) * 2] = U.getX(v); uv[(t + k) * 2 + 1] = U.getY(v); } continue; }
    const mx = Math.max(...A); for (let k = 0; k < 3; k++) { if (mx - A[k] > 0.5) A[k] += 1; uv[(t + k) * 2] = A[k] * rep; uv[(t + k) * 2 + 1] = p[(t + k) * 3 + (o.achse === 'z' ? 2 : 1)] / T; }
  }
  if (o.hand) { const B = handlage(o.hand), I = { R: B.R, t: [0, 0, 0] }; for (let i = 0; i < n * 3; i += 3) { p.set(her(B, p[i], p[i + 1], p[i + 2]), i); q.set(her(I, q[i], q[i + 1], q[i + 2]), i); } }   // Hand: am Unterarm geformt, hängt aber an der eigenen Handgruppe
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', p, 3], ['normal', q, 3], ['uv', uv, 2], ['color', c, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, s)); if (o.ohneRau) { const d = new Float32Array(n * 3); for (let i = 0; i < n; i++) d.set(c.subarray(i * 4, i * 4 + 3), i * 3); g.setAttribute('color', new THREE.BufferAttribute(d, 3)); }   // Rauheit kommt aus dem Bild
  if (o.weich) g.setAttribute('weich', new THREE.BufferAttribute(new Float32Array(n).fill(o.weich), 1)); return g;
}
/** Lage der Handgruppe am Unterarm (Ruhelage wie BIND.hand*), zurückgedreht um die Mittelstellung: hängend zeigt die Handfläche zum Bein */
const handlage = (s) => { const c = Math.cos(s * -1.4), d = Math.sin(s * -1.4), R = [s, 0, 0, 0, 0, s, 0, -1, 0], Y = [c, 0, d, 0, 1, 0, -d, 0, c], o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(Y[i * 3] * R[j] + Y[i * 3 + 1] * R[3 + j] + Y[i * 3 + 2] * R[6 + j]); return { R: o, t: [0, HAND, 0] }; };
/** ein Dreieck ohne Fläche mit denselben Attributen: in der Ferne weggelassene Teile */
const leer = (geo) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * a.itemSize), a.itemSize)); g.setIndex([0, 1, 2]); return g; };
/** Liste [Material, Name oder Geometrie, male, o] -> [{ geo, lo, mat }] wie in body.js; o.nah = nur in der Nähe, o.file = andere Formdatei */
export function bau(L) {
  const by = new Map(); for (const it of L) if (it) { if (!by.has(it[0])) by.set(it[0], []); by.get(it[0]).push(it); }
  return [...by].map(([mat, list]) => {
    const mk = (lod) => { const G = list.filter((l) => !lod || !(l[3] || {}).nah).map(([, n, male, o = {}]) => teil(o.an ? kleidung(FF, n, o.an, lod, { file: 'hemden' }) : typeof n === 'string' ? FF.raw(o.file || 'zombie', n, lod) : n, male, { weich: 1, uv: !!o.an, ...o })); /* weich über die Gelenke gebunden (haut.js) */ return G.length ? weld(mergeGeometries(G)) : null; };
    const geo = mk(false); return { geo, lo: mk(true) || leer(geo), mat };
  });
}

// ---------------------------------------------------------------- Bemalung (Farben linear, Längen in m)
const BLUT = lin('#3a0b08'), BLUTALT = lin('#22100b'), DRECK = lin('#2a2219'), FAUL = lin('#4b4a34'), BLAU = lin('#4c3f4c');
const HAEUTE = ['#8d8a76', '#857a6c', '#7a8069', '#968a7c', '#6f6a5c', '#8c877a', '#7f7465', '#888d7c'].map(lin);
/** Haut: fahl, Leichenflecken, Grünfäule, Dreck; ort(p) = zusätzliches Blut 0…1 */
const haut = (v, ort = () => 0, dunkel = () => 0, hell = 1.15) => (p, n, w) => {
  const c = HAEUTE[(v + 8) % 8].slice(), s = v * 3.7, a = fb(p[0] * 9 + s, p[1] * 8, p[2] * 9), b = fb(p[0] * 17 + s, p[1] * 15 + 4, p[2] * 17);
  mix(c, BLAU, ss(0.5, 0.75, a) * 0.6); mix(c, FAUL, ss(0.52, 0.78, b) * 0.6); mix(c, DRECK, ss(0.45, 0.8, fb(p[0] * 6, p[1] * 6 + s, p[2] * 6)) * 0.55);
  const d = dunkel(p, n), bl = ort(p, n), t = clamp(bl * 1.6 - b * 0.75); mix(c, BLAU, d * 0.4); const k = 1 - d * 0.62; c[0] *= k * 0.96; c[1] *= k; c[2] *= k; mix(c, a > 0.5 ? BLUT : BLUTALT, t * 0.94);
  return [...c.map((x) => x * (1 + w * 0.12) * hell), 0.8 - t * 0.3];
};
/** Stoff: weiß mal Textur; Blut von oben herab, Dreck am Saum */
const stoff = (v, ort = () => 0, saum = () => 0) => (p, n, w) => {
  const s = v * 2.3, a = fb(p[0] * 7 + s, p[1] * 4.2, p[2] * 7), b = fb(p[0] * 26 + s, p[1] * 9, p[2] * 26), c = [1, 1, 1], t = clamp(ort(p, n) * 1.7 - a * 0.75 - b * 0.3) * 0.93;
  const k = 0.72 + a * 0.45 + w * 0.25; c[0] *= k; c[1] *= k; c[2] *= k; const d = clamp(saum(p) + ss(0.55, 0.85, a) * 0.5) * 0.75; mix(c, [0.32, 0.26, 0.19], d); mix(c, [0.2, 0.045, 0.036], t); return [...c, 0.94 - t * 0.2];
};
const glatt = (hex, r, k = 0.3) => { const f = lin(hex); return (p, n, w) => { const a = 1 - k + 2 * k * fb(p[0] * 30, p[1] * 30, p[2] * 30) + w * 0.3; return [f[0] * a, f[1] * a, f[2] * a, r]; }; };
const leder = (hex) => { const f = lin(hex); return (p, n, w) => { const c = f.slice(), a = fb(p[0] * 18, p[1] * 18, p[2] * 18); mix(c, lin('#3a3024'), ss(0.35, 0.7, a) * 0.8); return [...c.map((x) => x * (1 + w * 0.5)), 0.88]; }; };
const fleisch = (p, n) => { const a = fb(p[0] * 42, p[1] * 42, p[2] * 42), c = lin('#54130e'); mix(c, lin('#7a4a34'), ss(0.62, 0.8, a) * 0.7); mix(c, lin('#1c0504'), ss(0.45, 0.2, a)); return [...c, 0.34]; };
/** Tönung des fertig gemalten Kopfes passend zur Haut des Körpers */
const MITTEL = [0, 1, 2].map((i) => HAEUTE.reduce((s, h) => s + h[i], 0) / 8), ton = (v) => { const c = HAEUTE[v].map((x, i) => 0.55 + 0.42 * x / MITTEL[i]); return () => [...c, 1]; };
const HAAR = ['#3c3026', '#4a3f33', '#77706a', '#2a231e', '#5a4632', '#6d655b', '#332b25', '#54402c'].map(lin), haarM = (v) => (p, n, w) => { const a = 0.35 + 3.0 * w, d = ss(0.35, 0.75, fb(p[0] * 22 + v, p[1] * 9, p[2] * 22)), c = HAAR[v].map((x) => x * a); mix(c, DRECK, d * 0.55); return [...c, 0.62]; };

/** Ausstattung der acht Figuren: Kopfform, Oberteil (jacke über Hemd), Ärmel, Hose, Schuhe oder barfuß, offenes Knie */
export const FIGUREN = [
  { stoff: 'flanell', arm: 'L', hose: 'jeans', schuh: '#2c241c', knie: 1 }, { stoff: 'shirt', arm: 'K', hose: 'hose', schuh: '#1f1d1b' },
  { stoff: 'hemd', arm: 'T', hose: 'hose', schuh: '#241c16', knie: 1 }, { stoff: 'shirt', arm: 'L', jacke: 1, hose: 'jeans', schuh: '#2b2723' },
  { stoff: 'kittel', arm: 'K', hose: 'hose', barfuss: 1 }, { stoff: 'flanell', arm: 'T', hose: 'hose', schuh: '#32271d', knie: 1 },
  { stoff: 'shirt', arm: 'T', hose: 'jeans', barfuss: 1 }, { stoff: 'hemd', arm: 'L', jacke: 1, hose: 'hose', schuh: '#241f1a' }];
/** Kopf und Haar: Figur 0–3 und 4–7 teilen sich die vier Köpfe, tragen aber anderes Haar */
export const kopfForm = (v) => v % 4;
export function zombieTeile(v, amp) {
  const F = FIGUREN[v], H = HAUT(), N = NASS(), SA = STOFF(F.stoff, v % 3, 7 + v % 3 * 3), SJ = F.jacke ? STOFF('jacke', v % 3, 4) : null, SH = STOFF(F.hose, v % 3, 5), kit = {}, gl = { file: 'glieder' };
  const kf = kopfForm(v); kit.head = bau([[zombiegesicht(kf), 't' + kf, ton(v), { file: 'zkopf', uv: true, ohneRau: true }], [STRAEHNEN(), 'h' + kf, haarM(v), { file: 'zkopf', uv: true, nah: true }]]);
  kit.headAll = kit.head; kit.helmet = [];
  const hemd = F.jacke ? 'hemdK' : 'hemd' + F.arm, aermel = F.jacke ? 'jackeZ' : hemd;   // Rumpf und Ärmel sind ein Netz (hemden.mjs)
  const latz = (p) => (p[2] < 0.02 ? ss(0.15, 0.04, Math.abs(p[0] + 0.02 * Math.sin(v))) * ss(-0.05 + (v % 3) * 0.12, 0.44, p[1]) : 0), biss = (p) => ss(0.12, 0.03, Math.hypot(p[0] - (v % 2 ? 0.09 : -0.11), p[1] - 0.16 - (v % 4) * 0.05, p[2] + 0.1));
  kit.chest = bau([[H, 'brust', haut(v, (p) => Math.max(latz(p) * (1 - 0.5 * ss(0.4, 0.49, p[1])), biss(p)), undefined, 1.1), { rep: 4, T: 0.26 }], [SA, hemd, stoff(v, (p) => Math.max(latz(p), biss(p) * 1.2), (p) => ss(0.05, -0.12, p[1]) * 0.7), { an: 'chest' }], F.jacke && [SJ, 'jackeZ', stoff(v + 3, (p) => latz(p) * 0.8, (p) => ss(0.05, -0.12, p[1]) * 0.6), { an: 'chest' }], F.jacke && [SJ, 'kragenJ', stoff(v + 3, (p) => (p[2] < 0 ? 0.6 : 0)), { rep: 1 }]]);
  kit.hips = bau([[SH, 'hose', stoff(v + 1, (p) => (p[2] < 0 ? 0.3 : 0)), { rep: 2, file: 'glieder' }], v % 3 !== 1 && [N, 'koppel', leder('#241a13'), gl]]);
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'L' : 'R', mir = s < 0, ab = amp & (mir ? 1 : 2), lang = F.arm === 'L', SO = F.jacke ? SJ : SA, handBlut = (p) => ss(-0.2, -0.33, p[1]) * (0.75 + 0.2 * ((v + s) % 3)) + ss(0.05, 0.015, Math.hypot(p[1] + 0.13 + 0.02 * s, p[0] - 0.03 * s)) * 0.9;
    kit['arm' + S] = bau([[H, 'armO', haut(v + s), { mir, T: 0.26 }], [SO, aermel, stoff(v + s, (p) => (p[2] < 0 ? 0.4 : 0.1), (p) => ss(-0.1, -0.3, p[1]) * 0.4), { an: 'arm' + S }]]);
    kit['fore' + S] = bau([[H, 'armU', haut(v + s, handBlut), { mir, T: 0.26, weich: 3 }], lang && [SO, aermel, stoff(v + s, (p) => ss(-0.1, -0.24, p[1]) * 0.8, (p) => ss(-0.12, -0.24, p[1]) * 0.6), { an: 'fore' + S, weich: 3 }]]);
    kit['hand' + S] = kit['hand' + S + 'locker'] = bau([[H, 'hand', haut(v + s, handBlut, (p) => ss(-0.34, -0.42, p[1]) * 0.5), { mir: !mir, T: 0.26, hand: s, weich: 3 }], [N, 'naegel', glatt('#2b2115', 0.45), { mir: !mir, nah: true, hand: s, weich: 0 }]]);
    kit['thigh' + S] = bau([[H, 'hautO', haut(v), { mir, rep: 2, T: 0.26 }], [SH, ab ? 'beinS' : 'bein', stoff(v + s, ab ? (p) => ss(-0.2, -0.38, p[1]) * 1.1 : (p) => 0.35 * ss(0.1, -0.2, p[2]), (p) => ss(-0.25, -0.5, p[1]) * 0.5), { mir }], ab && [N, 'fleisch', fleisch, { mir }], ab && [N, 'knochen', glatt('#8d7d5c', 0.5), { mir }]].map((t) => (t && ab && t[1] === 'hautO' ? null : t)));
  }
  const matsch = (p) => ss(-0.15, -0.42, p[1]) * 0.95 + ss(0.1, 0.02, Math.hypot(p[0], p[1] + 0.02)) * (p[2] < 0 ? 0.6 : 0);
  kit.shin = bau([[H, 'hautU', haut(v, F.knie ? (p) => ss(0.07, 0.02, Math.hypot(p[0], p[1] + 0.02)) * (p[2] < 0 ? 1.1 : 0) : undefined), { rep: 1, T: 0.26 }], [SH, F.knie ? 'wadeK' : 'wade', stoff(v + 2, (p) => (F.knie ? ss(0.12, 0.05, Math.hypot(p[0], p[1] + 0.05)) * (p[2] < 0 ? 0.8 : 0) : 0.2), matsch), {}], F.barfuss ? [H, 'knoechel', haut(v, undefined, () => 0.3), { T: 0.26 }] : [N, 'schaft', leder(F.schuh), gl]]);
  kit.foot = bau(F.barfuss ? [[H, 'fuss', haut(v, (p) => 0.35, (p) => ss(0, -0.05, p[1]) * 0.6), { T: 0.26 }]] : [[N, 'fuss', leder(F.schuh), gl], [N, 'sohle', leder('#15120f'), gl]]);
  return kit;
}
