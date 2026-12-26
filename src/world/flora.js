import * as THREE from 'three';
import { G } from '../core/context.js';
import { makeRng } from '../core/utils.js';
import { applySurface, SURF, surfaceTint } from './surface.js';
import { schnell } from './sicht.js';
import { geaest, laubplaetze, kronenlicht } from './geaest.js';
import { Fernbaeume, aufnehmen, werkzeugWeg } from './fernbaum.js';
import { DURCHLICHT, DECKUNG } from '../core/geteilt.js';
import { MAT, meshShape } from './physics.js';

// Vegetation: Bäume und Büsche mit Stamm, Ästen und Blattwerk aus vielen texturierten Blatt-/Zweigflächen (Alpha-Test),
// als Instanzen je Kartenbereich gezeichnet, mit zwei Detailstufen und Windbewegung im Vertex-Shader.

const HI_DIST = [0, 24, 38, 60], BILD_AB = [26, 40, 52, 68], SCHATTEN_BIS = 400;   // je Qualitätsstufe: Abstand, bis zu dem die volle Detailstufe gezeichnet wird; Abstand, ab dem ein Bild des Baums genügt (fernbaum.js). Schatten werfen auch die Bäume dahinter noch
export const floraTime = { value: 0 };
const windU = { value: new THREE.Vector2(0.6, 0.3) };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// ---------------------------------------------------------------- Geometrie-Helfer
class Geo {
  constructor(uv) { this.p = []; this.n = []; this.c = []; this.u = uv ? [] : null; this.i = []; }
  vert(p, n, c, u = 0, v = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c[0], c[1], c[2]); if (this.u) this.u.push(u, v); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.u) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
/** Glatter Schlauch entlang einer Punktfolge (Stamm, Ast) */
function tube(geo, pts, radii, seg, col, colTip = col) {
  let N = V(1, 0, 0); const T = V(), B = V(), n = V(), p = V();
  let prev = -1;
  for (let k = 0; k < pts.length; k++) {
    T.subVectors(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)]).normalize();
    N.sub(T.clone().multiplyScalar(N.dot(T))); if (N.lengthSq() < 1e-6) N.set(0, 0, 1); N.normalize();
    B.crossVectors(T, N);
    const t = k / (pts.length - 1), c = [col[0] + (colTip[0] - col[0]) * t, col[1] + (colTip[1] - col[1]) * t, col[2] + (colTip[2] - col[2]) * t];
    const base = geo.p.length / 3;
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * Math.PI * 2;
      n.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      p.copy(pts[k]).addScaledVector(n, radii[k]);
      geo.vert(p, n, c, j / seg, t);
    }
    if (prev >= 0) for (let j = 0; j < seg; j++) geo.quad(prev + j, prev + j + 1, base + j + 1, base + j);
    prev = base;
  }
}
/** Blattfläche: Mittelpunkt/Basis P, Breite entlang U, Länge entlang W; nrm = (kugelige) Schattierungsnormale */
function card(geo, P, U, W, w, len, uv, nrm, c0, c1, centered = false) {
  const a = P.clone().addScaledVector(U, -w / 2), b = P.clone().addScaledVector(U, w / 2);
  if (centered) { a.addScaledVector(W, -len / 2); b.addScaledVector(W, -len / 2); }
  const c = b.clone().addScaledVector(W, len), d = a.clone().addScaledVector(W, len);
  const i0 = geo.vert(a, nrm, c0, uv[0], uv[1]), i1 = geo.vert(b, nrm, c0, uv[2], uv[1]), i2 = geo.vert(c, nrm, c1, uv[2], uv[3]), i3 = geo.vert(d, nrm, c1, uv[0], uv[3]);
  geo.quad(i0, i1, i2, i3);
}
const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// ---------------------------------------------------------------- Texturen (gezeichnet, keine Dateien): Farbe mit Deckung, dazu Normalen je Blatt
/** Zwei Zeichenflächen (Farbe, Normalen) zu Texturen machen. Verkleinerte Stufen behalten ihre Deckung (ferne Kronen dünnen nicht aus). v = 0 ist unten */
function atlas(w, h, draw, avg) {
  const weich = (G.settings.quality ?? 2) >= 1;   // mit weicher Deckung (geteilt.js) bleibt die wahre Deckung stehen, sonst wird sie für die harte Schwelle angehoben
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.lineCap = 'round'; return x; }, X = mk(), Y = mk();
  Y.fillStyle = 'rgb(128,128,255)'; Y.fillRect(0, 0, w, h); draw(X, Y, w, h);
  const lies = (x, f) => { const d = x.getImageData(0, 0, w, h).data, o = new Uint8Array(d.length); for (let y = 0; y < h; y++) { const s = (h - 1 - y) * w * 4, t = y * w * 4; for (let i = 0; i < w * 4; i += 4) f(o, t + i, d, s + i); } return o; };
  const A = lies(X, (o, t, d, s) => { if (d[s + 3] < 12) { o[t] = avg[0]; o[t + 1] = avg[1]; o[t + 2] = avg[2]; o[t + 3] = 0; } else { o[t] = d[s]; o[t + 1] = d[s + 1]; o[t + 2] = d[s + 2]; o[t + 3] = d[s + 3]; } });
  const N = lies(Y, (o, t, d, s) => { o[t] = d[s]; o[t + 1] = d[s + 1]; o[t + 2] = d[s + 2]; o[t + 3] = 255; });
  const deck = (a, k) => { let c = 0; for (let i = 3; i < a.length; i += 4) if (a[i] * k > 102) c++; return c / (a.length / 4); }, ziel = deck(A, 1), M = [{ data: A, width: w, height: h }];
  for (let mw = w, mh = h, a = A; mw > 1 || mh > 1;) {
    const nw = Math.max(1, mw >> 1), nh = Math.max(1, mh >> 1), o = new Uint8Array(nw * nh * 4), dx = mw > 1 ? 4 : 0, dy = mh > 1 ? mw * 4 : 0;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {   // Farbe nach Deckung gewichtet (keine dunklen Säume)
      const i = (y * (mh > 1 ? 2 : 1) * mw + x * (mw > 1 ? 2 : 1)) * 4, q = (y * nw + x) * 4; let r = 0, g = 0, b = 0, s = 0, e = 0;
      for (const j of [i, i + dx, i + dy, i + dx + dy]) { const k = a[j + 3] + 1; r += a[j] * k; g += a[j + 1] * k; b += a[j + 2] * k; s += k; e += a[j + 3]; }
      o[q] = r / s; o[q + 1] = g / s; o[q + 2] = b / s; o[q + 3] = e / 4;
    }
    M.push({ data: o, width: nw, height: nh, roh: o }); a = o; mw = nw; mh = nh;
  }
  if (!weich) for (const m of M.slice(1)) { if (m.width * m.height < 16) continue; let lo = 0.5, hi = 4; for (let k = 0; k < 9; k++) { const c = (lo + hi) / 2; if (deck(m.data, c) < ziel) lo = c; else hi = c; } m.k = (lo + hi) / 2; }
  for (const m of M) if (m.k) { const d = m.data; for (let i = 3; i < d.length; i += 4) d[i] = Math.min(255, d[i] * m.k); }
  const t = new THREE.DataTexture(A, w, h, THREE.RGBAFormat); t.mipmaps = M.map(({ data, width, height }) => ({ data, width, height })); t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  const n = new THREE.DataTexture(N, w, h, THREE.RGBAFormat); n.generateMipmaps = true; n.minFilter = THREE.LinearMipmapLinearFilter; n.magFilter = THREE.LinearFilter; n.needsUpdate = true; t.userData.normale = n;
  return t;
}
const hsl = (h, s, l) => `hsl(${h.toFixed(0)},${s.toFixed(0)}%,${l.toFixed(1)}%)`;
const nrgb = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return `rgb(${Math.round(127.5 + 127.5 * x / l)},${Math.round(127.5 + 127.5 * y / l)},${Math.round(127.5 + 127.5 * z / l)})`; };
/** Bartflechte: herabhängende, nach unten ausdünnende Strähnen */
function flechte(X, Y, W, H, seed) {
  const R = makeRng(seed);
  for (let i = 0; i < 46; i++) { const x0 = W * (0.14 + R() * 0.72), mitte = 1 - Math.abs(x0 / W - 0.5) * 1.5, L = H * (0.2 + R() * 0.75) * mitte, f = R() * 6; let x = x0; const n = 16;
    for (let k = 0; k < n; k++) { const t = k / n, y = t * L, nx = x + (R() - 0.5) * W * 0.035 + Math.sin(f + t * 5) * W * 0.006, ny = (k + 1) / n * L, w = Math.max(1.4, W * 0.02 * (1 - t * 0.8)); X.strokeStyle = hsl(70 + R() * 14, 14 + R() * 8, 24 + R() * 16); X.lineWidth = w; X.beginPath(); X.moveTo(x, y); X.lineTo(nx, ny); X.stroke(); Y.strokeStyle = nrgb((R() - 0.5) * 0.8, 0.2, 1); Y.lineWidth = w; Y.beginPath(); Y.moveTo(x, y); Y.lineTo(nx, ny); Y.stroke();
      if (R() < 0.35) { const s = R() < 0.5 ? -1 : 1; X.lineWidth = 1.2; X.beginPath(); X.moveTo(x, y); X.lineTo(x + s * W * 0.045, y + H * 0.03); X.stroke(); } x = nx; } }
}
let TEX = null;
/** In Blender gerechnete Zweigbilder (tools/blender/pflanzen.py): Farbe mit Deckung (_f) und Normalen (_n) */
const BILD = Object.fromEntries(await Promise.all(['fichte', 'laub', 'busch', 'palme'].flatMap((a) => ['f', 'n'].map(async (k) => [a + k, await createImageBitmap(await (await fetch(new URL(`../../assets/pflanzen/${a}_${k}.webp`, import.meta.url))).blob(), { colorSpaceConversion: 'none' })]))));
const ausBild = (a, avg, k = 1) => atlas(BILD[a + 'f'].width * k, BILD[a + 'f'].height * k, (X, Y, w, h) => { X.drawImage(BILD[a + 'f'], 0, 0, w, h); Y.drawImage(BILD[a + 'n'], 0, 0, w, h); }, avg);
function textures() {
  if (TEX) return TEX;
  TEX = { oak: ausBild('laub', [62, 82, 38]), bush: ausBild('busch', [68, 82, 40]), pine: ausBild('fichte', [46, 60, 36]), flechte: atlas(256, 512, (X, Y, w, h) => flechte(X, Y, w, h, 3), [74, 78, 62]), palm: ausBild('palme', [94, 102, 50]) };
  return TEX;
}
const FELD = (k) => { const x = (k % 2) * 0.5, y = (Math.floor(k / 2) % 2) * 0.5; return [x + 0.004, y + 0.002, x + 0.496, y + 0.498]; };   // Feld k des Laubbilds: [u0, v0, u1, v1]

// ---------------------------------------------------------------- Pflanzen (lod 0 = nah, 1 = mittel, 2 = fern)
const BARK_PINE = [0.21, 0.155, 0.12], BARK_OAK = [0.235, 0.2, 0.16], BARK_PALM = [0.36, 0.30, 0.22];

/** Feld k der Fichtenzweige: 0–5 flache, 6–7 hängende (vier Spalten, zwei Zeilen; Zeile 0 = oben im Bild = obere v-Hälfte) */
const NFELD = (k) => { const x = (k % 4) * 0.25, y = k < 4 ? 0.5 : 0; return [x + 0.002, y + 0.003, x + 0.248, y + 0.497]; };
/** Fichte aus der Nähe (lod 0) und mittlerer Entfernung (lod 1): Astquirle mit hölzernen Ästen, daran einzelne Zweige – flach zu beiden Seiten, an den unteren Ästen zusätzlich hängend */
function fichteNah(seed, lod) {
  const R = makeRng(seed), bark = new Geo(false), leaf = new Geo(true), Ht = 10.2 + R() * 1.2, ph = R() * 6, pts = [], rad = [], K = [10, 5, 2][lod], fern = lod === 2;
  const axis = (y) => V(Math.sin(y * 0.3 + ph) * 0.1 * (y / Ht), y, Math.cos(y * 0.26 + ph) * 0.08 * (y / Ht));
  for (let k = 0; k <= K; k++) { const t = k / K; pts.push(axis(t * Ht)); rad.push(0.2 * (1 - t) ** 0.85 + 0.014 + (k === 0 ? 0.09 : 0)); }
  tube(bark, pts, rad, [10, 6, 4][lod], BARK_PINE, mulc(BARK_PINE, 0.8));
  if (!lod) for (let k = 0; k < 13; k++) { const y = 0.6 + k * 0.15 + R() * 0.1, a = R() * 6.28, o = V(Math.cos(a), -0.08 - R() * 0.25, Math.sin(a)), l = 0.3 + R() * 0.75, P = axis(y); tube(bark, [P, P.clone().addScaledVector(o, l * 0.6), P.clone().addScaledVector(o, l).add(V(0, 0.05, 0))], [0.02, 0.012, 0.004], 4, mulc(BARK_PINE, 0.8)); }
  const AST = [0.05, 0.047, 0.034];   // Äste in der Krone: dunkel und von Flechten grünlich
  const zweig = (P, D, len, w, feld, nG, c0, c1, U, seg) => {   // D Richtung, U Querrichtung der Zweigfläche
    const [u0, v0, u1, v1] = NFELD(feld); let v = null, p = P.clone(), d = D.clone().normalize(); const u = U.clone().addScaledVector(d, -U.dot(d)).normalize(), F = V().crossVectors(u, d); if (F.dot(nG) < 0) F.negate(); const n = nG.clone().multiplyScalar(0.8).addScaledVector(F, 0.42).normalize();
    for (let k = 0; k <= seg; k++) { const t = k / seg, m = c0.map((c, i) => c + (c1[i] - c) * t), knick = seg > 1 && k === 1 ? -0.05 * w : 0, a = leaf.vert(p.clone().addScaledVector(u, -w / 2).addScaledVector(UP, knick), n, m, u0, v0 + (v1 - v0) * t), b = leaf.vert(p.clone().addScaledVector(u, w / 2).addScaledVector(UP, knick), n, m, u1, v0 + (v1 - v0) * t); if (v) leaf.quad(v[0], v[1], b, a); v = [a, b]; d.y -= 0.2; d.normalize(); p = p.clone().addScaledVector(d, len / seg); }
  };
  const y0 = 1.75, step = [0.4, 0.5, 0.74][lod]; let off = R() * 6;
  for (let y = y0; y < Ht - 0.45; y += step * (0.8 + R() * 0.4) * (1.12 - 0.5 * (y - y0) / (Ht - y0))) {
    const t = (y - y0) / (Ht - y0), cnt = fern ? 5 : t < 0.75 ? 6 : 5; off += 1.1 + R() * 0.7;
    for (let j = 0; j < cnt; j++) {
      if (t < 0.12 && R() < 0.3) continue;   // unten lückig
      const a = off + j / cnt * Math.PI * 2 + (R() - 0.5) * 0.55, P0 = axis(y + (R() - 0.5) * step * 0.8), L = (2.45 * (1 - t) ** 0.8 * Math.min(1, 0.72 + t * 4) + 0.28) * (0.72 + R() * 0.46), out = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
      const s0 = 0.42 - (1 - t) * 0.62 + (R() - 0.5) * 0.24, SG = 4, P = [P0]; let p = P0, w = s0; for (let k = 1; k <= SG; k++) { p = p.clone().addScaledVector(out, Math.cos(w) * L / SG).addScaledVector(UP, Math.sin(w) * L / SG).addScaledVector(side, (R() - 0.5) * 0.05 * L); P.push(p); w += k < 3 ? -0.14 : 0.24; }   // sinkt, Spitze hebt sich
      const r0 = 0.012 + 0.011 * L; if (!lod) tube(bark, [P[0], P[2], P[3]], [r0 * 0.8, r0 * 0.4, 0.003], 4, AST); else if (L > 1.2 && !fern) tube(bark, [P[0], P[2]], [r0 * 0.6, 0.004], 3, AST);
      const am = (q) => { const f = Math.min(SG - 1e-4, q * SG), i = Math.floor(f); return P[i].clone().lerp(P[i + 1], f - i); }, hell = (0.8 + t * 0.26) * (0.86 + R() * 0.24), c = (q, k = 1) => [1, 1, 1].map((v) => v * k * hell * (0.62 + 0.52 * q ** 0.85));
      const nG = out.clone().multiplyScalar(0.55).addScaledVector(UP, 0.72).normalize(), vor = P[4].clone().sub(P[3]).normalize(), n = fern ? 1 : lod ? Math.max(1, Math.round(L / 0.62)) : Math.max(2, Math.round(L / 0.27)), gr = [1, 1.65, 2.5][lod];
      zweig(am([0.72, 0.55, 0.36][lod]), vor, [0.36, 0.55, 0.72][lod] * L + 0.16, (0.3 + 0.12 * L) * [1, 1.5, 2.1][lod], Math.floor(R() * 6), nG, c(0.75), c(1.05), side.clone().addScaledVector(UP, (R() - 0.5) * 0.5), lod ? 1 : 2);   // Spitze
      for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
        const q = 0.16 + 0.76 * (k + 0.3 + (s > 0 ? 0.45 : 0) + (R() - 0.5) * 0.3) / n, Q = am(q), len = (0.36 + 0.23 * L) * Math.sin(Math.min(1, (1 - q) * 1.25 + 0.24) * Math.PI / 2) * (0.75 + R() * 0.5) * gr, D = out.clone().multiplyScalar(0.72 + R() * 0.3).addScaledVector(side, s * (0.85 + R() * 0.3)).addScaledVector(UP, -0.12 - R() * 0.32);
        zweig(Q, D, len, len * (0.78 + R() * 0.2), Math.floor(R() * 6), nG.clone().addScaledVector(side, s * 0.3).normalize(), c(q * 0.8, 0.95), c(Math.min(1, q + 0.3)), V().crossVectors(D, UP).addScaledVector(UP, (R() - 0.5) * 0.9), 1);
      }
      const hn = fern ? (L > 1.1 && j % 2 ? 1 : 0) : lod ? (L > 1 ? 1 : 0) : Math.round(L * 1.7); for (let k = 0; k < hn; k++) { const q = 0.2 + 0.7 * (k + R()) / hn, len = (0.24 + 0.13 * L) * (0.7 + R() * 0.6) * gr, D = V((R() - 0.5) * 0.5, -1, (R() - 0.5) * 0.5).addScaledVector(out, 0.28); zweig(am(q), D, len, len * 0.8, R() < 0.5 ? 6 : 7, nG.clone().addScaledVector(UP, -0.45).normalize(), c(q * 0.7, 0.8), c(q, 0.72), R() < 0.6 ? out : side, 1); }   // hängend
    }
  }
  for (let k = 0; k < (fern ? 2 : 3); k++) { const a = k * Math.PI / (fern ? 2 : 3) + ph, s = V(Math.cos(a), 0, Math.sin(a)); zweig(axis(Ht - 1.05), UP.clone().addScaledVector(s, 0.02), 1.45, 0.62, k, V(s.z, 0.8, -s.x).normalize(), [0.8, 0.8, 0.8], [1.12, 1.12, 1.12], s, 1); }
  return { bark: bark.build(), leaf: leaf.build() };
}
/** Zweigfläche: Basis P, Richtung D (leicht durchhängend), Seite aus D und Zufall; zwei Abschnitte nah, einer fern */
function zweigkarte(leaf, R, P, D, len, w, feld, n0, c0, c1, seg, A = UP, streu = 2.2) {   // A: grobe Flächennormale
  const U = V().crossVectors(D, Math.abs(D.dot(A)) > 0.95 ? V(1, 0, 0.1) : A).normalize(), q = new THREE.Quaternion().setFromAxisAngle(D, (R() - 0.5) * streu); U.applyQuaternion(q); const F = V().crossVectors(U, D); if (F.y < 0) F.negate();
  const [u0, v0, u1, v1] = FELD(feld); let v = null, p = P.clone(), d = D.clone();
  for (let k = 0; k <= seg; k++) { const t = k / seg, m = [0, 1, 2].map((i) => c0[i] + (c1[i] - c0[i]) * t), n = n0.clone().addScaledVector(F, 0.22).normalize(), a = leaf.vert(p.clone().addScaledVector(U, -w / 2), n, m, u0, v0 + (v1 - v0) * t), b = leaf.vert(p.clone().addScaledVector(U, w / 2), n, m, u1, v0 + (v1 - v0) * t); if (v) leaf.quad(v[0], v[1], b, a); v = [a, b]; d.y -= 0.34; d.normalize(); p = p.clone().addScaledVector(d, len / seg); }
}
/** Laub an ein Geäst hängen: an jedem Platz ein Zweig in Wuchsrichtung, die Fläche zum Licht gedreht. M Kronenmitte, rad Halbachsen */
function laubwerk(leaf, B, R, M, rad, { abstand, dick, len, seg, ast = 0.034, streu = 1.1 }) {
  const S = laubplaetze(B, R, abstand, dick), P = S.map((k) => [B.x[k], B.y[k], B.z[k]]), licht = kronenlicht(P, [M.x, M.y, M.z]);
  // Laubmassen: alle Zweige desselben Asts bilden einen Ballen, der für sich rund beleuchtet wird – so liest das Auge einzelne Äste statt einer Kugel
  const wo = S.map((k) => { let q = k; while (B.e[q] >= 0 && B.r[B.e[q]] < ast) q = B.e[q]; return q; }), masse = new Map(); wo.forEach((q, i) => { let g = masse.get(q); if (!g) masse.set(q, g = [0, 0, 0, 0]); for (let k = 0; k < 3; k++) g[k] += P[i][k]; g[3]++; });
  S.forEach((k, i) => {
    const p = V(...P[i]), aus = V((p.x - M.x) / rad.x, (p.y - M.y) / rad.y, (p.z - M.z) / rad.z).normalize(), g = masse.get(wo[i]), rund = V(p.x - g[0] / g[3], p.y - g[1] / g[3], p.z - g[2] / g[3]), rl = rund.length(); if (rl > 1e-4) rund.multiplyScalar(Math.min(1, rl / 0.5) / rl);
    const D = V(B.rx[k], B.ry[k], B.rz[k]).multiplyScalar(0.8).addScaledVector(aus, 0.4).add(V((R() - 0.5) * 1.1, (R() - 0.5) * 0.8, (R() - 0.5) * 1.1)).normalize(), A = V((R() - 0.5) * 0.9, 0.62 + (R() - 0.5) * 0.5, (R() - 0.5) * 0.9).addScaledVector(aus, 0.6).normalize();
    const N = aus.clone().multiplyScalar(0.5).addScaledVector(rund, 0.55).addScaledVector(UP, 0.22).normalize(), l = len * (0.82 + R() * 0.36), li = licht[i], sh = (0.4 + 0.66 * li ** 0.85) * (0.9 + R() * 0.2), gelb = (R() - 0.4) * 0.16 * li, c = [sh * (1 + gelb), sh, sh * (1 - gelb * 0.9)];
    zweigkarte(leaf, R, p.addScaledVector(D, -l * 0.34), D, l, l, Math.floor(R() * 4), N, mulc(c, 0.72), mulc(c, 1.05), seg, A, streu);
  });
}
/** Äste als Schläuche: dünne Triebe stecken schon in den Zweigbildern und werden weggelassen */
function astwerk(bark, B, ab, lod, col, breit = null) {
  for (const K of B.ketten) { const pts = [], rad = []; for (let i = 0; i < K.length; i++) { const k = K[i], r = B.r[k]; if (i > 1 && r < ab) break; if (r < 0.032 && i % (lod ? 3 : 2) && i < K.length - 1 && i > 0) continue; pts.push(V(B.x[k], B.y[k], B.z[k])); rad.push((i === 0 && B.e[k] >= 0 ? Math.min(r, B.r[K[1]] * 1.5) : r) + (breit ? breit(B.y[k]) : 0)); } if (pts.length < 2 || rad[1] < ab) continue; const r = rad[Math.min(1, rad.length - 1)]; tube(bark, pts, rad, r > 0.1 ? [10, 6, 4][lod] : r > 0.045 ? [7, 4, 3][lod] : r > 0.018 ? [5, 3, 3][lod] : 3, r > 0.1 ? mulc(col, 0.88) : col, col); }
}
const GERUEST = {}, W3 = (R) => { const y = 2 * R() - 1, a = R() * 6.28318, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; };
/** Laubbaum: gerader Stamm, einige Leitäste, dann wächst das Geäst ins freie Licht der Krone (geaest.js). Beulen und Lücken in der Krone machen jeden Baum eigen */
function eiche(seed) {
  if (GERUEST[seed]) return GERUEST[seed]; const R = makeRng(seed), tH = 2.15 + R() * 0.4, lx = (R() - 0.5) * 0.5, lz = (R() - 0.5) * 0.5, M = V(lx * 1.2, 4.85, lz * 1.2), rad = V(2.35 + R() * 0.45, 2.25 + R() * 0.35, 2.35 + R() * 0.45), ph = R() * 6;
  const stamm = [], n0 = 11; for (let i = 0; i < n0; i++) { const t = i / (n0 - 1), y = -0.1 + t * (tH + 0.1); stamm.push([lx * t * t + Math.sin(t * 4 + ph) * 0.035 * t, y, lz * t * t + Math.cos(t * 3.4 + ph) * 0.035 * t]); }
  const oben = stamm[n0 - 1], achse = [], ziel = 4.6 + R() * 1.3, start = [{ von: -1, pts: stamm }]; let x = oben[0], z = oben[2], dx = (R() - 0.5) * 0.3, dz = (R() - 0.5) * 0.3; for (let y = tH + 0.22; y < ziel; y += 0.22) { dx += (R() - 0.5) * 0.22 - dx * 0.2; dz += (R() - 0.5) * 0.22 - dz * 0.2; x += dx * 0.22; z += dz * 0.22; achse.push([x, y, z]); }
  start.push({ von: n0 - 1, pts: achse }); const nL = 4 + Math.floor(R() * 2), a0 = R() * 6.28; for (let k = 0; k < nL; k++) { const von = n0 - 1 + Math.floor(k * 0.9 + R()), a = a0 + k * 2.39996 + (R() - 0.5) * 0.5, p = von < n0 ? oben : achse[Math.min(achse.length - 1, von - n0)], steil = 0.45 + R() * 0.5, pts = []; let q = [...p], w = steil; for (let i = 0; i < 6; i++) { w += (R() - 0.35) * 0.16; q = [q[0] + Math.cos(a + (R() - 0.5) * 0.3) * Math.cos(w) * 0.21, q[1] + Math.sin(w) * 0.21, q[2] + Math.sin(a + (R() - 0.5) * 0.3) * Math.cos(w) * 0.21]; pts.push(q); } start.push({ von, pts }); }
  const beule = Array.from({ length: 11 }, () => [W3(R), -0.16 + R() * 0.46]), loch = Array.from({ length: 6 }, () => W3(R));
  const krone = () => { for (;;) { const d = W3(R), f = R() ** 0.42; if (d[1] < -0.72 || (f > 0.5 && loch.some((h) => h[0] * d[0] + h[1] * d[1] + h[2] * d[2] > 0.945))) continue; let s = 1; for (const [b, k] of beule) { const c = b[0] * d[0] + b[1] * d[1] + b[2] * d[2]; if (c > 0) s += k * c ** 7; } return [M.x + d[0] * rad.x * f * s, M.y + d[1] * rad.y * f * (d[1] < 0 ? 0.86 : s), M.z + d[2] * rad.z * f * s]; } };
  const B = geaest(R, { start, krone, punkte: 1250, schritt: 0.19, nah: 0.29, weit: 1.6, traege: 0.55, hoch: 0.05, wirr: 0.3, spitze: 0.0062, fuss: 0.205 });
  return (GERUEST[seed] = { B, M, rad, tH });
}
function makeOak(seed, lod) {
  const { B, M, rad } = eiche(seed), R = makeRng(seed + 77 + lod), bark = new Geo(false), leaf = new Geo(true);
  astwerk(bark, B, [0.0085, 0.02, 0.045][lod], lod, BARK_OAK, (y) => 0.045 * Math.exp(-Math.max(0, y) * 1.1) + 0.12 * Math.exp(-Math.max(0, y + 0.1) * 5.5));
  if (!lod) for (let j = 0; j < 5; j++) { const a = j / 5 * 6.28 + R() * 0.6, o = V(Math.cos(a), 0, Math.sin(a)); tube(bark, [V(o.x * 0.1, 0.5, o.z * 0.1), V(o.x * 0.3, 0.16, o.z * 0.3), V(o.x * 0.62, -0.1, o.z * 0.62)], [0.14, 0.1, 0.04], 5, mulc(BARK_OAK, 0.8)); }
  laubwerk(leaf, B, R, M, rad, [{ abstand: 0.225, dick: 0.0135, len: 0.88, seg: 2 }, { abstand: 0.42, dick: 0.0135, len: 1.15, seg: 1 }, { abstand: 0.62, dick: 0.0135, len: 1.5, seg: 1 }][lod]);
  return { bark: bark.build(), leaf: leaf.build() };
}

/** Abgestorbener Baum (Horrorwald): kahler, verdrehter, geneigter Stamm, knorrige Äste in zwei bis drei Ordnungen, abgebrochene Spitze;
 *  an manchen Astenden hängen dunkle, verfilzte Flechtensträhnen */
const BARK_DEAD = [0.16, 0.145, 0.13];
function makeDead(seed, stufe) {
  const lod = stufe > 0;
  const R = makeRng(seed), bark = new Geo(false), leaf = new Geo(true), seg = lod ? 5 : 8, Ht = 5.2 + R() * 2.6, K = lod ? 5 : 10;
  const lx = (R() - 0.5) * 1.1, lz = (R() - 0.5) * 1.1, ph = R() * 6, pts = [], rad = [];
  for (let k = 0; k <= K; k++) {
    const t = k / K, y = t * Ht;
    pts.push(V(lx * t * t * 1.4 + Math.sin(t * 5 + ph) * 0.14 * t, y, lz * t * t * 1.4 + Math.cos(t * 4.3 + ph) * 0.14 * t));
    rad.push(0.3 * (1 - t) ** 0.85 + 0.035 + (k === 0 ? 0.13 : 0) + (lod ? 0 : 0.02 * Math.sin(t * 23 + ph)));
  }
  tube(bark, pts, rad, seg, mulc(BARK_DEAD, 0.75), BARK_DEAD);
  // Wurzelanläufe
  if (!lod) for (let j = 0; j < 4; j++) { const a = j / 4 * Math.PI * 2 + ph, o = V(Math.cos(a), 0, Math.sin(a)); tube(bark, [V(o.x * 0.12, 0.45, o.z * 0.12), V(o.x * 0.45, 0.12, o.z * 0.45), V(o.x * 0.85, -0.12, o.z * 0.85)], [0.13, 0.09, 0.03], 5, mulc(BARK_DEAD, 0.7)); }
  const moss = (P, len) => {   // hängende Flechte: zwei gekreuzte Flächen nach unten
    for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2 + R(), side = V(Math.cos(a), 0, Math.sin(a)), d = 0.18 + R() * 0.12; card(leaf, P, side, V((R() - 0.5) * 0.2, -1, (R() - 0.5) * 0.2).normalize(), 0.34, len * 0.72, [0.02, 1.0, 0.98, 0.0], V(side.z, 0.4, -side.x).normalize(), [d, d * 1.02, d * 0.9], [d * 0.7, d * 0.7, d * 0.62]); }
  };
  const branch = (P, dir, len, r, depth) => {
    const n = lod ? 3 : 5, ps = [P.clone()], rs = [r], d = dir.clone();
    let p = P.clone();
    for (let i = 1; i <= n; i++) { d.add(V((R() - 0.5) * 0.7, (R() - 0.42) * 0.55, (R() - 0.5) * 0.7)).normalize(); p = p.clone().addScaledVector(d, len / n); ps.push(p); rs.push(r * (1 - i / n) * 0.85 + 0.01); }
    tube(bark, ps, rs, lod ? 4 : 6, BARK_DEAD, mulc(BARK_DEAD, 1.12));
    if (depth < (lod ? 1 : 2)) {
      const kids = 2 + (R() < 0.45 ? 1 : 0);
      for (let k = 0; k < kids; k++) { const j = 1 + Math.floor(R() * (n - 1)), nd = d.clone().add(V((R() - 0.5) * 1.5, R() * 0.5 - 0.1, (R() - 0.5) * 1.5)).normalize(); branch(ps[j], nd, len * (0.42 + R() * 0.22), rs[j] * 0.75, depth + 1); }
    } else if (!lod && R() < 0.3) moss(p, 0.7 + R() * 1.1);
  };
  const nb = lod ? 4 : 7;
  for (let b = 0; b < nb; b++) {
    const t = 0.35 + b / nb * 0.6, i = Math.round(t * K), a = b * 2.39 + R() * 0.7, dir = V(Math.cos(a), 0.25 + R() * 0.7, Math.sin(a)).normalize();
    branch(pts[i], dir, (2.8 - t * 1.5) * (0.75 + R() * 0.45), rad[i] * 0.62, 0);
  }
  moss(pts[Math.round(K * 0.6)].clone().add(V(0.2, 0, 0)), 0.9);   // immer mindestens eine Fläche (Laubgeometrie nie leer)
  return { bark: bark.build(), leaf: leaf.build() };
}

/** Palme: gebogener Stamm mit Blattnarben, Wedel dachförmig gefaltet und überhängend, unten vertrocknete */
function makePalm(seed, lod) {
  const R = makeRng(seed), bark = new Geo(false), leaf = new Geo(true), H = 6, la = R() * 6.283, lean = 0.5 + R() * 0.7, pts = [], rad = [], K = [26, 5, 3][lod];
  for (let k = 0; k <= K; k++) { const t = k / K; pts.push(V(Math.cos(la) * lean * t * t, t * H, Math.sin(la) * lean * t * t)); rad.push(0.185 - t * 0.055 + 0.08 * Math.exp(-t * 14) + (t > 0.94 ? 0.05 : 0) + (lod ? 0 : (k % 2 ? 0.009 : -0.004))); }
  tube(bark, pts, rad, [10, 5, 4][lod], mulc(BARK_PALM, 0.85), BARK_PALM);
  const top = pts[K], nF = [24, 14, 9][lod], S = [6, 3, 2][lod];
  for (let i = 0; i < nF; i++) {
    const a = i * 2.39996 + R() * 0.35, alt = i / nF, tot = alt > 0.86, up0 = 1.15 - alt * 1.55 + (R() - 0.5) * 0.2, L = (2.7 + 0.8 * Math.sin(Math.min(1, alt + 0.3) * 2.2)) * (0.88 + R() * 0.2), wdt = 1.0 * [1, 1.1, 1.3][lod], out = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
    let P = top.clone().addScaledVector(out, 0.06), sl = up0, prev = null; const f = tot ? [0.95, 0.74, 0.5] : [1, 1, 1];
    for (let s = 0; s <= S; s++) {
      const t = s / S, c = mulc(f, 0.6 + 0.42 * t), falt = 0.28 + t * 0.22 + (tot ? 0.4 : 0), v = [];
      const d = out.clone().multiplyScalar(Math.cos(sl)).addScaledVector(UP, Math.sin(sl)), auf = V().crossVectors(side, d).negate(); if (auf.y < 0 && !tot) auf.negate();
      for (const q of [-1, 0, 1]) { const n = auf.clone().multiplyScalar(0.8).addScaledVector(side, q * 0.45).addScaledVector(UP, 0.3).normalize(); v.push(leaf.vert(P.clone().addScaledVector(side, q * wdt * 0.5 * Math.cos(falt)).addScaledVector(auf, -Math.abs(q) * wdt * 0.5 * Math.sin(falt)), n, c, 0.5 + q * 0.495, t)); }
      if (prev) { leaf.quad(prev[0], prev[1], v[1], v[0]); leaf.quad(prev[1], prev[2], v[2], v[1]); } prev = v;
      P = P.clone().addScaledVector(d, L / S); sl -= (0.24 + t * 0.34) * 6 / S * (tot ? 0.5 : 1);
    }
  }
  return { bark: bark.build(), leaf: leaf.build() };
}

/** Busch: viele Ruten aus einem Wurzelstock, die sich nach außen neigen und dort verzweigen */
function strauch(seed) {
  if (GERUEST[seed]) return GERUEST[seed]; const R = makeRng(seed), start = [{ von: -1, pts: [[0, -0.05, 0], [0, 0.02, 0]] }], n = 7 + Math.floor(R() * 3), M = V(0, 0.5, 0), rad = V(0.72 + R() * 0.14, 0.62 + R() * 0.12, 0.72 + R() * 0.14), a0 = R() * 6.28;
  for (let k = 0; k < n; k++) { const a = a0 + k * 2.39996 + R() * 0.6, st = 0.25 + 0.7 * Math.sqrt((k + 0.4) / n), pts = []; let q = [0, 0.02, 0], w = 1.45 - st * 0.75; for (let i = 0; i < 4; i++) { q = [q[0] + Math.cos(a) * Math.cos(w) * 0.1, q[1] + Math.sin(w) * 0.1, q[2] + Math.sin(a) * Math.cos(w) * 0.1]; w -= 0.05 + R() * 0.1; pts.push(q); } start.push({ von: 1, pts }); }
  const beule = Array.from({ length: 7 }, () => [W3(R), -0.2 + R() * 0.55]), krone = () => { for (;;) { const d = W3(R), f = R() ** 0.45; if (d[1] < -0.55) continue; let s = 1; for (const [b, k] of beule) { const c = b[0] * d[0] + b[1] * d[1] + b[2] * d[2]; if (c > 0) s += k * c ** 6; } return [d[0] * rad.x * f * s, Math.max(0.12, M.y + d[1] * rad.y * f * s), d[2] * rad.z * f * s]; } };
  return (GERUEST[seed] = { B: geaest(R, { start, krone, punkte: 420, schritt: 0.09, nah: 0.115, weit: 0.8, traege: 0.6, hoch: 0.08, wirr: 0.34, spitze: 0.0032, fuss: 0.03, grenze: 900 }), M, rad });
}
function makeBush(seed, lod) {
  const { B, M, rad } = strauch(seed), R = makeRng(seed + 91 + lod), bark = new Geo(false), leaf = new Geo(true); if (lod < 2) astwerk(bark, B, [0.0042, 0.009][lod], lod, BARK_OAK);
  laubwerk(leaf, B, R, M, rad, [{ abstand: 0.1, dick: 0.0075, len: 0.42, seg: 2, ast: 0.012, streu: 1.6 }, { abstand: 0.19, dick: 0.0075, len: 0.56, seg: 1, ast: 0.012, streu: 1.6 }, { abstand: 0.31, dick: 0.009, len: 0.8, seg: 1, ast: 0.012, streu: 1.6 }][lod]);
  if (!bark.i.length) tube(bark, [V(0, 0, 0), V(0, 0.2, 0)], [0.02, 0.01], 3, BARK_OAK);
  return { bark: bark.build(), leaf: leaf.build() };
}

const KINDS = {
  pine: { make: fichteNah, variants: 3, tex: 'pine', surf: SURF.bark, rough: 0.82 },
  oak: { make: makeOak, variants: 3, tex: 'oak', surf: SURF.bark, rough: 0.72 },
  palm: { make: makePalm, variants: 2, tex: 'palm', surf: SURF.bark, rough: 0.6 },
  bush: { make: makeBush, variants: 3, tex: 'bush', surf: SURF.bark, rough: 0.95 },
  dead: { make: makeDead, variants: 4, tex: 'flechte', surf: SURF.bark, rough: 0.9 },
};
const GEOS = {}, MATS = {};
export function geos(kind, variant, lod) {
  lod = +lod; const k = kind + variant + ':' + lod;
  if (!GEOS[k]) GEOS[k] = KINDS[kind].make(100 + variant * 31 + kind.length * 7, lod);
  return GEOS[k];
}
/** Laubflächen als Stichproben für die Sicht der Gegner (ai/vision.js): je vier Werte – Abstand vom Stamm, Höhe, Fläche, waagerechter Anteil der Normale.
 *  Durchsichtige Stellen der Blatttextur zählen nicht mit. */
export function leafSamples(kind, variant) {
  const g = geos(kind, variant, false).leaf, P = g.attributes.position, T = g.attributes.uv, I = g.index, img = textures()[KINDS[kind].tex].image, out = [], A = V(), B = V(), C = V(), U = V(), W = V(), N = V();
  for (let i = 0; i < I.count; i += 3) {
    const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); A.fromBufferAttribute(P, a); B.fromBufferAttribute(P, b); C.fromBufferAttribute(P, c);
    N.crossVectors(U.subVectors(B, A), W.subVectors(C, A)); const area = N.length() / 2; if (area < 1e-6) continue; const nh = Math.hypot(N.x, N.z) / (area * 2), n = Math.max(2, Math.ceil(Math.sqrt(area / 0.012)));
    for (let p = 0; p < n; p++) for (let q = 0; q < n - p; q++) {
      const u = (p + 1 / 3) / n, v = (q + 1 / 3) / n, w = 1 - u - v, tu = T.getX(a) * w + T.getX(b) * u + T.getX(c) * v, tv = T.getY(a) * w + T.getY(b) * u + T.getY(c) * v;
      const ix = Math.min(img.width - 1, Math.max(0, Math.floor(tu * img.width))), iy = Math.min(img.height - 1, Math.max(0, Math.floor(tv * img.height))); if (img.data[(iy * img.width + ix) * 4 + 3] < 110) continue;
      const x = A.x * w + B.x * u + C.x * v, y = A.y * w + B.y * u + C.y * v, z = A.z * w + B.z * u + C.z * v; out.push(Math.hypot(x, z), y, area * 2 / (n * (n + 1)), nh);
    }
  }
  return out;
}
const TRUNKS = {};
/** Stammform für Treffer (ohne Krone und dünne Äste), je Art und Variante einmal */
function trunkShape(kind, variant) { const k = kind + variant, top = kind === 'oak' ? 2.9 : kind === 'dead' ? 3.6 : 99; return TRUNKS[k] || (TRUNKS[k] = meshShape(geos(kind, variant, false).bark, (a, b, c) => Math.max(a, b, c) < top)); }
const WIND_PARS = 'uniform float uFloraTime; uniform vec2 uFloraWind;\n#ifdef USE_BATCHING\n#define FLORA_IM batchingMatrix\n#elif defined(USE_INSTANCING)\n#define FLORA_IM instanceMatrix\n#else\n#define FLORA_IM modelMatrix\n#endif\n';
const WIND_VERT = (leaf) => `
  { vec4 ip = FLORA_IM * vec4(0.0, 0.0, 0.0, 1.0); float ph = ip.x * 0.13 + ip.z * 0.17;
    float hy = max(transformed.y, 0.0);
    float sway = sin(uFloraTime * 1.15 + ph) * 0.6 + sin(uFloraTime * 2.3 + ph * 1.7) * 0.3;
    vec2 wl = (vec4(uFloraWind.x, 0.0, uFloraWind.y, 0.0) * FLORA_IM).xz;     // Wind im Koordinatensystem der Pflanze
    transformed.xz += wl * sway * 0.0042 * hy * hy;
    ${leaf ? `float fl = sin(uFloraTime * 4.3 + transformed.x * 2.9 + transformed.z * 2.3 + transformed.y * 1.7 + ph);
    transformed += normal * fl * 0.018 * length(uFloraWind) * min(1.0, hy * 0.5);
    transformed.y += sin(uFloraTime * 1.9 + ph + length(transformed.xz) * 1.3) * 0.006 * dot(transformed.xz, transformed.xz) * length(uFloraWind);` : ''} }`;
const windL = { value: new THREE.Vector2() };
/** Laub eines umgestürzten Baums: eigener Farbstich, kaum Wind */
export function liegendLaub(kind, farbe) {
  const L = materials(kind).leaf, m = L.clone(); m.defines = { ...L.defines }; m.onBeforeCompile = (sh, r) => { L.onBeforeCompile(sh, r); sh.uniforms.uFloraWind = windL; }; m.customProgramCacheKey = L.customProgramCacheKey; if (farbe) m.color.copy(farbe); return m;
}
function materials(kind) {
  if (MATS[kind]) return MATS[kind];
  const K = KINDS[kind], T = textures();
  const bark = applySurface(new THREE.MeshStandardMaterial({ vertexColors: true }), 'const' + K.surf);
  const prev = bark.onBeforeCompile;
  bark.onBeforeCompile = (sh, r) => {
    prev(sh, r); sh.uniforms.uFloraTime = floraTime; sh.uniforms.uFloraWind = windU;
    sh.vertexShader = WIND_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + WIND_VERT(false));
  };
  bark.customProgramCacheKey = () => 'flora-bark' + K.surf;
  const leaf = new THREE.MeshStandardMaterial({ map: T[K.tex], alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: K.rough, metalness: 0 });
  leaf.onBeforeCompile = (sh) => {
    sh.uniforms.uFloraTime = floraTime; sh.uniforms.uFloraWind = windU; sh.uniforms.uFloraN = { value: T[K.tex].userData.normale };
    sh.vertexShader = WIND_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + WIND_VERT(true));
    sh.fragmentShader = 'uniform sampler2D uFloraN;\n' + sh.fragmentShader
      // Kronen-Normalen nicht je nach Flächenseite umdrehen (weiche, volumenhafte Schattierung)
      // Flächen, die man fast von der Kante sieht, verschwinden (sonst schmale, verzerrte Streifen)
      .replace('#include <alphatest_fragment>', 'diffuseColor.a *= smoothstep(0.16, 0.5, abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))) + 0.02);\n' + DECKUNG)
      .replace('#include <normal_fragment_begin>', `vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;
#ifdef FLORA_N
      { // jedes Blatt hat seine eigene Neigung (Normalen aus dem Zweigbild)
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv); vec3 a0 = cross(q1, normal), a1 = cross(normal, q0), Tg = a0 * s0.x + a1 * s1.x, Bt = a0 * s0.y + a1 * s1.y;
        float dt = max(dot(Tg, Tg), dot(Bt, Bt)), sc = dt == 0.0 ? 0.0 : inversesqrt(dt); vec3 mN = texture2D(uFloraN, vMapUv, uMip.x).xyz * 2.0 - 1.0; normal = normalize(Tg * sc * mN.x + Bt * sc * mN.y + normal * max(mN.z, 0.35)); }
#endif`)
      // Durchlicht: gegen die Sonne gesehen leuchten Blätter gelbgrün auf
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.4; material.specularF90 = 0.07;')   // Wachsschicht: matter Schimmer, aber kein weißer Glanz im Streiflicht
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.indirectDiffuse *= vec3(1.08, 1.06, 0.98);   // Streulicht zwischen den Blättern: Laub im Schatten ist nie schwarz
${DURCHLICHT('vec3(1.12, 1.16, 0.30)', '0.72', '0.55', '0.5')}`);
  };
  leaf.customProgramCacheKey = () => 'flora-leaf-nah2';
  leaf.defines = { ...leaf.defines, FLORA_N: 1, LAUB: 1 }; if ((G.settings.quality ?? 2) >= 1) leaf.defines.WEICHE_DECKUNG = 1;
  const leafLo = leaf.clone(); leafLo.defines = { ...leafLo.defines }; delete leafLo.defines.FLORA_N; leafLo.alphaTest = 0.4; leafLo.onBeforeCompile = leaf.onBeforeCompile; leafLo.customProgramCacheKey = () => 'flora-leaf-fern2';   // fern: mehr Deckung
  return (MATS[kind] = { bark, leaf, leafLo });
}

export class Flora {
  constructor() { this.items = []; this.weit = []; this.fall = null; }
  /** Explosion am Stamm: Bäume im Umkreis R (m) brechen und stürzen um (world/baumfall.js) */
  druck(x, y, z, R, owner) { if (this.fall) this.fall.druck(x, y, z, R, owner); }
  /** Pflanze vormerken: kind = pine | oak | palm | bush; tint = Farbstich des Laubs (THREE.Color oder null) */
  add(kind, x, y, z, s, rot, tint) { this.items.push({ kind, x, y, z, s, rot, tint, v: this.items.length }); }

  /** Baum weit hinter dem Kartenrand: gibt es nur als Bild */
  fern(kind, x, y, z, s, rot, tint) { this.weit.push({ kind, x, y, z, s, rot, tint }); }

  /** Performance: je Pflanzenart ein BatchedMesh für Rinde und je eines für nahes/fernes Laub – alle Varianten und Detailstufen
   *  in einem Zeichenaufruf (Multi-Draw), Sichtprüfung je Pflanze. Vorher: eine Instanzgruppe je Kachel, Art und Variante (Hunderte Aufrufe). */
  finish(scene, far = 400, world = null) {
    this.scene = scene; this.far = far; this.batches = []; this.lodN = 0;
    const byKind = new Map();
    for (const it of this.items) {
      it.variant = Math.floor(Math.abs(Math.sin(it.x * 12.9898 + it.z * 78.233) * 43758.5453) % 1 * KINDS[it.kind].variants);
      if (!byKind.has(it.kind)) byKind.set(it.kind, []);
      byKind.get(it.kind).push(it);
    }
    for (const it of this.weit) if (!byKind.has(it.kind)) byKind.set(it.kind, []);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V(), s = V(), c = new THREE.Color(), R = makeRng(4242);
    const count = (gs, k) => gs.reduce((a, g) => [a[0] + g[k].attributes.position.count, a[1] + g[k].index.count], [0, 0]);
    for (const [kind, list] of byKind) {
      const K = KINDS[kind], mats = materials(kind), n = list.length, hiG = [], loG = [];
      for (let v = 0; v < K.variants; v++) hiG.push(geos(kind, v, 0)); for (const l of [1, 2]) for (let v = 0; v < K.variants; v++) loG.push(geos(kind, v, l));   // loG: erst alle mittleren, dann alle fernen
      const [bv, bi] = count([...hiG, ...loG], 'bark'), [hv, hi] = count(hiG, 'leaf'), [lv, li] = count(loG, 'leaf');
      const bark = new THREE.BatchedMesh(n, bv, bi, mats.bark), leafHi = new THREE.BatchedMesh(n, hv, hi, mats.leaf), leafLo = new THREE.BatchedMesh(n, lv, li, mats.leafLo);
      const idB = [...hiG, ...loG].map((g) => bark.addGeometry(g.bark)), idH = hiG.map((g) => leafHi.addGeometry(g.leaf)), idL = loG.map((g) => leafLo.addGeometry(g.leaf));
      for (const it of list) {
        q.setFromAxisAngle(UP, it.rot); p.set(it.x, it.y, it.z); s.set(it.s, it.s * (0.92 + R() * 0.16), it.s); m.compose(p, q, s);
        if (world && kind !== 'bush' && !it.aussen) it.col = world.addMesh(trunkShape(kind, it.variant), MAT.wood, { tag: 'tree' }, { x: it.x, y: it.y, z: it.z, s: it.s, sy: s.y, rot: it.rot });   // Treffer am sichtbaren Stamm
        const v = 0.86 + R() * 0.26, hue = R();
        it.ib = bark.addInstance(idB[K.variants + it.variant]); it.ih = leafHi.addInstance(idH[it.variant]); it.il = leafLo.addInstance(idL[it.variant]);
        bark.setMatrixAt(it.ib, m); leafHi.setMatrixAt(it.ih, m); leafLo.setMatrixAt(it.il, m);
        c.setRGB(v, v * 0.98, v * 0.95); bark.setColorAt(it.ib, c); it.sy = s.y; it.farbe = c.clone();
        c.setRGB(v * (0.92 + hue * 0.2), v, v * (0.82 + (1 - hue) * 0.2)); if (it.tint) c.multiply(it.tint); leafHi.setColorAt(it.ih, c); leafLo.setColorAt(it.il, c); it.laubfarbe = c.clone();
        leafHi.setVisibleAt(it.ih, false); it.hi = false; it.vis = true; it.fern = false;
      }
      for (const b of [bark, leafHi, leafLo]) { b.castShadow = true; b.receiveShadow = true; scene.add(b); }
      const bo = (x, z) => (G.terrain ? G.terrain.heightAt(x, z) : 0), nv = K.variants;   // Schatten: ab 9 m Abstand reicht die mittlere, ab da nie die feinste Form
      schnell(bark, { boden: bo, fern: (g) => { const k = idB.indexOf(g); return k < nv ? idB[k + nv] : g; } }); schnell(leafHi, { boden: bo }); schnell(leafLo, { boden: bo });
      leafHi.userData.noAO = leafLo.userData.noAO = true;
      const weit = this.weit.filter((w) => w.kind === kind), rt = surfaceTint(K.surf), rindenton = [...rt.mean, rt.abs], atlas = aufnehmen(kind, hiG, textures()[K.tex], rindenton), bild = new Fernbaeume(kind, n, atlas, floraTime, windU, K.rough);
      list.forEach((it, i) => { it.ibild = i; it.alsBild = false; bild.setze(i, it.x, it.y, it.z, it.s, it.sy, it.rot, it.variant, it.laubfarbe, false); });
      // Wald im Umland: in Himmelsrichtungen geteilt, was hinter der Kamera liegt, wird nicht gezeichnet
      const sekt = Array.from({ length: 12 }, () => []); for (const it of weit) sekt[Math.floor((Math.atan2(it.z, it.x) / 6.28319 + 0.5) * 11.999)].push(it);
      for (const L of sekt) { if (!L.length) continue; const w = new Fernbaeume(kind, L.length, atlas, floraTime, windU, K.rough, bild.netz.material); L.forEach((it, i) => { const v = 0.80 + R() * 0.36, hue = R(); c.setRGB(v * (0.92 + hue * 0.2), v, v * (0.82 + (1 - hue) * 0.2)); if (it.tint) c.multiply(it.tint); w.setze(i, it.x, it.y, it.z, it.s, it.s * (0.88 + R() * 0.26), it.rot, Math.floor(R() * K.variants), c, true); w.art.array[i * 4 + 3] = 2; }); w.gruppe(); w.netz.name = 'wald:' + kind; scene.add(w.netz); }
      bild.fertig(); scene.add(bild.netz);
      this.batches.push({ kind, list, bark, leafHi, leafLo, idB, idL, nv: K.variants, bild });
    }
    this.items = []; this.weit = []; werkzeugWeg();
    return this;
  }

  update(cam, time) {
    floraTime.value = time;
    const w = G.wind || { x: 0, z: 0 }; windU.value.set(w.x * 0.35 + 0.3, w.z * 0.35 + 0.15);
    windL.value.copy(windU.value).multiplyScalar(0.2); if (this.fall) { const dt = Math.max(0, Math.min(0.05, time - (this.t0 ?? time))); this.t0 = time; if (dt > 0) this.fall.update(dt, cam); }
    if ((this.lodN++ % 6) !== 0) return;   // Detailstufen nur alle sechs Bilder prüfen
    const Q = G.settings.quality, K = G.camera, zoom = K && G.settings.fov ? Math.min(7, Math.max(1, Math.tan(G.settings.fov * 0.00872665) / Math.tan(K.fov * 0.00872665))) : 1, hiD = (HI_DIST[Q] || 0) * zoom, biD = this.bildAb ?? (BILD_AB[Q] || 50) * zoom;   // durchs Zielfernrohr zählt die scheinbare Entfernung
    for (const b of this.batches) for (const it of b.list) {
      if (it.weg) continue;
      const d = Math.hypot(it.x - cam.x, it.z - cam.z) - 4 * it.s, bild = d > biD - (it.alsBild ? 3 : 0), hi = !bild && d < hiD, vis = !bild || d < SCHATTEN_BIS;
      if (hi === it.hi && vis === it.vis && bild === it.alsBild) continue;   // nur Änderungen schreiben
      if (hi !== it.hi || bild !== it.alsBild) { b.bark.setGeometryIdAt(it.ib, b.idB[(hi ? 0 : bild ? 2 * b.nv : b.nv) + it.variant]); if (!hi) b.leafLo.setGeometryIdAt(it.il, b.idL[(bild ? b.nv : 0) + it.variant]); }
      if (bild !== it.alsBild) { it.alsBild = bild; b.bild.sichtbar(it.ibild, bild); b.bark.nurSchatten[it.ib] = b.leafLo.nurSchatten[it.il] = bild ? 1 : 0; }
      if (vis !== it.vis) b.bark.setVisibleAt(it.ib, vis);
      it.hi = hi; it.vis = vis; b.leafHi.setVisibleAt(it.ih, hi); b.leafLo.setVisibleAt(it.il, vis && !hi);
    }
  }
}
