import * as THREE from 'three';
import { woundify } from './wounds.js';

// Gesichtshaut der sieben Köpfe (Form 'haupt' k0…k6, z0…z6 mit offenem Kragen; tools/blender/kopf.py): Farbe, Relief mit Rauheit und Haarmasken liegen in assets/figur.
// Die Haarmasken (R Brauen und Wimpern, G Kopfhaar, B Bartstoppeln) werden beim Laden in der Haarfarbe der Figur eingemischt.
const BASIS = new URL('../../assets/figur/', import.meta.url), bilder = new Map(), stoffe = new Map();
const TON = [[196, 146, 118], [170, 120, 88], [98, 64, 45], [190, 143, 118], [205, 157, 131], [204, 154, 128], [166, 114, 84]];
export const KOPFHAAR = ['#33261b', '#1b1512', '#100d0b', '#6f6a62', '#4a3422', '#3a2a1c', '#17110e'];   // übliche Haarfarbe je Kopf
const lade = (n) => { if (!bilder.has(n)) bilder.set(n, new Promise((ok, nein) => { const i = new Image(); i.onload = () => ok(i); i.onerror = nein; i.src = new URL(n + '.webp', BASIS); })); return bilder.get(n); };
const daten = (img, n) => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, n, n); return x.getImageData(0, 0, n, n); };
const leinwand = (n, farbe) => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.fillStyle = farbe; x.fillRect(0, 0, n, n); return [c, x]; };
const textur = (c, farbe) => { const t = new THREE.CanvasTexture(c); if (farbe) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export const gesichterFertig = () => Promise.allSettled([...stoffe.values()].map((m) => m.userData.fertig));
const reliefs = new Map();
/** Relief und Rauheit eines Kopfes (von allen Figuren mit diesem Kopf geteilt) */
function relief(v) {
  if (reliefs.has(v)) return reliefs.get(v);
  const n = 1024, k = 512, [cn, xn] = leinwand(n, '#8080ff'), [cr, xr] = leinwand(k, '#009900'), R = { nrm: textur(cn), rau: textur(cr) }; reliefs.set(v, R);
  R.fertig = lade('relief' + v).then((img) => {
    const a = daten(img, n), A = a.data, r = daten(img, k), B = r.data;
    for (let i = 0; i < A.length; i += 4) { const x = A[i] / 127.5 - 1, y = A[i + 1] / 127.5 - 1; A[i + 2] = 127.5 + 127.5 * Math.sqrt(Math.max(0, 1 - x * x - y * y)); }
    for (let i = 0; i < B.length; i += 4) { B[i + 1] = B[i + 2]; B[i] = B[i + 2] = 0; }
    xn.putImageData(a, 0, 0); xr.putImageData(r, 0, 0); R.nrm.needsUpdate = R.rau.needsUpdate = true;
  }); return R;
}
/** Haut für Kopf v: haar Farbe, kopfhaar/bart 0…1 wie dicht die Stoppeln gemalt sind */
export function gesicht(v, { haar = KOPFHAAR[v], kopfhaar = 1, bart = 1 } = {}) {
  const key = [v, haar, kopfhaar, bart].join(); if (stoffe.has(key)) return stoffe.get(key);
  const n = 1024, [c, x] = leinwand(n, `rgb(${TON[v]})`), t = textur(c, true), R = relief(v), h = parseInt(haar.slice(1), 16), H = [h >> 16, h >> 8 & 255, h & 255];
  const m = woundify(new THREE.MeshStandardMaterial({ map: t, normalMap: R.nrm, normalScale: new THREE.Vector2(1, 1), roughnessMap: R.rau, roughness: 1 }), undefined, 'skin'); stoffe.set(key, m);
  m.userData.fertig = Promise.all([lade('haut' + v), lade('haar' + v), R.fertig]).then(([a, b]) => {
    const p = daten(a, n), P = p.data, Q = daten(b, n).data;
    for (let i = 0; i < P.length; i += 4) { const k = Math.min(0.94, Math.max(Q[i], Q[i + 1] * kopfhaar, Q[i + 2] * bart) / 255); if (k > 0.01) for (let j = 0; j < 3; j++) P[i + j] += (H[j] - P[i + j]) * k; }
    x.putImageData(p, 0, 0); t.needsUpdate = true;
  }).catch((e) => console.error('Gesicht fehlt:', v, e));
  return m;
}
/** Zombiekopf v (Form 'zkopf' t0…t3, tools/blender/zombiekopf.py): fertig gemalte Haut mit Wunden, Augen, Mund und Zähnen; Bild 2:1, getönt über die Eckfarben */
export function zombiegesicht(v) {
  const key = 'z' + v; if (stoffe.has(key)) return stoffe.get(key);
  const bild = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = f; x.fillRect(0, 0, w, h); return [c, x]; }, [c, x] = bild(2048, 1024, '#86806a'), [cn, xn] = bild(2048, 1024, '#8080ff'), [cr, xr] = bild(1024, 512, '#009900'), t = textur(c, true), n = textur(cn), r = textur(cr);
  const m = woundify(new THREE.MeshStandardMaterial({ map: t, normalMap: n, normalScale: new THREE.Vector2(1, 1), roughnessMap: r, roughness: 1, vertexColors: true }), undefined, 'skin'); stoffe.set(key, m);
  m.userData.fertig = Promise.all([lade('zhaut' + v), lade('zrelief' + v)]).then(([a, b]) => {
    x.drawImage(a, 0, 0, 2048, 1024); t.needsUpdate = true; xn.drawImage(b, 0, 0, 2048, 1024); xr.drawImage(b, 0, 0, 1024, 512); const A = xn.getImageData(0, 0, 2048, 1024), B = xr.getImageData(0, 0, 1024, 512), p = A.data, q = B.data;
    for (let i = 0; i < p.length; i += 4) { const u = p[i] / 127.5 - 1, w = p[i + 1] / 127.5 - 1; p[i + 2] = 127.5 + 127.5 * Math.sqrt(Math.max(0, 1 - u * u - w * w)); }
    for (let i = 0; i < q.length; i += 4) { q[i + 1] = q[i + 2]; q[i] = q[i + 2] = 0; }
    xn.putImageData(A, 0, 0); xr.putImageData(B, 0, 0); n.needsUpdate = r.needsUpdate = true;
  }).catch((e) => console.error('Zombiegesicht fehlt:', v, e));
  return m;
}
/** Haare und Bärte: Strähnenkarten aus Blender (tools/blender/frisur.py, Form 'frisur'); Helligkeit und Deckung der Strähnen in assets/figur */
let _str = null;
export const STRAEHNEN = () => _str || (_str = (() => {
  const n = 1024, c = document.createElement('canvas'); c.width = c.height = 8; const t = textur(c, true), m = woundify(new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.34, side: THREE.DoubleSide, vertexColors: true, roughness: 0.55 }), undefined, 'cloth'); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8;
  Promise.all([lade('straehnen'), lade('straehnenA')]).then(([a, b]) => {
    c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0, n, n); const A = x.getImageData(0, 0, n, n).data; x.drawImage(a, 0, 0, n, n); const p = x.getImageData(0, 0, n, n); for (let i = 0; i < A.length; i += 4) p.data[i + 3] = A[i]; m.map = straehnenTex(p, n); m.needsUpdate = true; t.dispose();
  }).catch((e) => console.error('Haarbild fehlt:', e));
  return m;
})());
/** Bild mit eigenen Verkleinerungsstufen: die Deckung bleibt in jeder Stufe gleich groß, sonst lichten sich die Haare mit der Entfernung */
function straehnenTex(p, n) {
  const deckt = (d, k) => { let s = 0; for (let i = 3; i < d.length; i += 4) if (d[i] * k > 87) s++; return s / (d.length / 4); }, st = [{ data: new Uint8Array(p.data.buffer.slice(0)), width: n, height: n }], soll = deckt(st[0].data, 1);
  for (let w = n >> 1; w >= 1; w >>= 1) {
    const a = st[st.length - 1].data, W = w * 2, d = new Uint8Array(w * w * 4); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) { const i = (y * 2 * W + x * 2) * 4 + k; d[(y * w + x) * 4 + k] = (a[i] + a[i + 4] + a[i + W * 4] + a[i + W * 4 + 4] + 2) >> 2; }
    if (w >= 8) { let lo = 1, hi = 6; for (let q = 0; q < 9; q++) { const m = (lo + hi) / 2; if (deckt(d, m) < soll) lo = m; else hi = m; } for (let i = 3; i < d.length; i += 4) d[i] = Math.min(255, d[i] * hi); }
    st.push({ data: d, width: w, height: w });
  }
  const dreh = ({ data, width: w }) => { const o = new Uint8Array(data.length), z = w * 4; for (let y = 0; y < w; y++) o.set(data.subarray(y * z, y * z + z), (w - 1 - y) * z); return { data: o, width: w, height: w }; }, M = st.map(dreh);
  const t = new THREE.DataTexture(M[0].data, n, n); t.mipmaps = M; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t;
}
