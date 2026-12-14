import * as THREE from 'three';
import { G } from '../core/context.js';
import { makeRng } from '../core/utils.js';
import { applySurface, SURF } from './surface.js';
import { MAT, meshShape } from './physics.js';

// Vegetation: Bäume und Büsche mit Stamm, Ästen und Blattwerk aus vielen texturierten Blatt-/Zweigflächen (Alpha-Test),
// als Instanzen je Kartenbereich gezeichnet, mit zwei Detailstufen und Windbewegung im Vertex-Shader.

const CHUNK = 40, HI_DIST = [0, 24, 38, 70];   // Kachelgröße; Abstand, bis zu dem die volle Detailstufe gezeichnet wird (je Qualitätsstufe)
export const floraTime = { value: 0 };
const windU = { value: new THREE.Vector2(0.6, 0.3) };
const sunU = { value: new THREE.Vector3(0.5, 0.8, 0.3) }, sunColU = { value: new THREE.Color(1, 1, 1) };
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

// ---------------------------------------------------------------- Texturen (gezeichnet, keine Dateien)
function canvasTex(w, h, draw, avg, boost = 1.35) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); draw(x, w, h);
  const d = x.getImageData(0, 0, w, h).data, out = new Uint8Array(d.length);
  // durchsichtige Pixel bekommen die mittlere Blattfarbe (keine dunklen Säume); Deckung leicht anheben, damit ferne Bäume nicht ausdünnen
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 10) { out[i] = avg[0]; out[i + 1] = avg[1]; out[i + 2] = avg[2]; out[i + 3] = 0; }
    else { out[i] = d[i]; out[i + 1] = d[i + 1]; out[i + 2] = d[i + 2]; out[i + 3] = Math.min(255, d[i + 3] * boost); }
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const hsl = (h, s, l) => `hsl(${h.toFixed(0)},${s.toFixed(0)}%,${l.toFixed(0)}%)`;
function leafShape(x, w, len) {
  x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(w, len * 0.2, w * 0.9, len * 0.75, 0, len); x.bezierCurveTo(-w * 0.9, len * 0.75, -w, len * 0.2, 0, 0); x.closePath();
}
/** Zweig mit Laubblättern (von der Mitte nach außen) */
function drawLeafCluster(x, W, H, seed, hue, light) {
  const R = makeRng(seed), cx = W / 2, cy = H / 2, twigs = [], leaves = [];
  x.lineCap = 'round';
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * Math.PI * 2 + R() * 0.7, len = W * (0.3 + R() * 0.14), bend = (R() - 0.5) * 0.8;
    const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len, mx = cx + Math.cos(a + bend) * len * 0.5, my = cy + Math.sin(a + bend) * len * 0.5;
    x.strokeStyle = '#4a3b28'; x.lineWidth = W * 0.007; x.beginPath(); x.moveTo(cx, cy); x.quadraticCurveTo(mx, my, ex, ey); x.stroke();
    twigs.push({ a, mx, my, ex, ey });
  }
  for (let n = 0; n < 215; n++) {
    let px, py, ang;
    if (n >= 190) { const a = R() * 6.283, d = R() * W * 0.1; px = cx + Math.cos(a) * d; py = cy + Math.sin(a) * d; ang = a; }   // Mitte zudecken (Zweigansatz)
    else if (n < 130) { const t = twigs[n % twigs.length], u = 0.2 + R() * 0.8, v = 1 - u; px = v * v * cx + 2 * v * u * t.mx + u * u * t.ex; py = v * v * cy + 2 * v * u * t.my + u * u * t.ey; ang = t.a + (R() - 0.5) * 2.4; }
    else { const a = R() * 6.283, d = Math.sqrt(R()) * W * 0.4; px = cx + Math.cos(a) * d; py = cy + Math.sin(a) * d; ang = a + (R() - 0.5) * 2; }
    leaves.push({ px, py, ang, len: W * (0.075 + R() * 0.055), sh: R(), hu: hue + (R() - 0.5) * 22 });
  }
  leaves.sort((p, q) => p.sh - q.sh);
  for (const L of leaves) {
    x.save(); x.translate(L.px, L.py); x.rotate(L.ang - Math.PI / 2);
    const g = x.createLinearGradient(0, 0, 0, L.len);
    const l0 = light - 9 + L.sh * 13;
    g.addColorStop(0, hsl(L.hu, 46, l0 - 4)); g.addColorStop(1, hsl(L.hu - 6, 50, l0 + 5));
    leafShape(x, L.len * 0.34, L.len); x.fillStyle = g; x.fill();
    x.strokeStyle = hsl(L.hu - 8, 40, l0 + 11); x.lineWidth = Math.max(1, W * 0.003); x.beginPath(); x.moveTo(0, L.len * 0.06); x.lineTo(0, L.len * 0.92); x.stroke();
    x.restore();
  }
}
/** Nadelzweig (Basis unten, Spitze oben) */
function drawNeedleBranch(x, W, H, seed) {
  const R = makeRng(seed), cx = W / 2;
  x.lineCap = 'round';
  const needles = (x0, y0, x1, y1, n, len, tipLight) => {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    for (let k = 0; k < n; k++) {
      const t = k / n, px = x0 + dx * t, py = y0 + dy * t;
      for (const s of [-1, 1]) {
        const a = Math.atan2(uy, ux) + s * (0.55 + R() * 0.5), l = len * (0.7 + R() * 0.6);
        x.strokeStyle = hsl(118 + R() * 26, 30 + R() * 12, 21 + R() * 11 + (t > 0.7 ? tipLight : 0));
        x.lineWidth = W * 0.008; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
      }
    }
  };
  const n = 17;
  for (let i = 0; i < n; i++) {
    const t = 0.05 + i / n * 0.9, y = H - t * H, len = ((1 - t) * 0.44 + 0.07) * W * (0.85 + R() * 0.3);
    for (const s of [-1, 1]) {
      const a = -Math.PI / 2 + s * (0.85 + R() * 0.25), ex = cx + Math.cos(a) * len, ey = y + Math.sin(a) * len - len * 0.15;
      x.strokeStyle = '#3a2a1c'; x.lineWidth = W * 0.012; x.beginPath(); x.moveTo(cx, y); x.lineTo(ex, ey); x.stroke();
      needles(cx, y, ex, ey, Math.max(6, Math.round(len / (W * 0.016))), W * 0.05, 7);
    }
  }
  x.strokeStyle = '#3a2a1c'; x.lineWidth = W * 0.02; x.beginPath(); x.moveTo(cx, H); x.lineTo(cx, H * 0.03); x.stroke();
  needles(cx, H, cx, H * 0.02, 90, W * 0.06, 6);
}
/** Palmwedel (Basis unten) */
function drawFrond(x, W, H, seed) {
  const R = makeRng(seed), cx = W / 2;
  for (let y = H * 0.97; y > H * 0.02; y -= H * 0.011) {
    const t = 1 - y / H, len = Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI) ** 0.6 * W * 0.5 * (0.85 + R() * 0.2);
    for (const s of [-1, 1]) {
      const a = -Math.PI / 2 + s * (0.95 + R() * 0.15 - t * 0.3);
      x.fillStyle = hsl(78 + R() * 22, 38 + R() * 10, 29 + R() * 12);
      x.beginPath(); x.moveTo(cx, y + H * 0.006); x.lineTo(cx + Math.cos(a) * len, y + Math.sin(a) * len); x.lineTo(cx, y - H * 0.008); x.closePath(); x.fill();
    }
  }
  x.strokeStyle = '#6a6a34'; x.lineWidth = W * 0.035; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx, H); x.lineTo(cx, H * 0.02); x.stroke();
}
let TEX = null;
function textures() {
  if (TEX) return TEX;
  TEX = {
    oak: canvasTex(512, 512, (x, w, h) => drawLeafCluster(x, w, h, 11, 96, 34), [70, 104, 40]),
    bush: canvasTex(512, 512, (x, w, h) => drawLeafCluster(x, w, h, 23, 84, 35), [80, 104, 44]),
    pine: canvasTex(256, 512, (x, w, h) => drawNeedleBranch(x, w, h, 5), [48, 78, 50], 1.6),
    palm: canvasTex(128, 512, (x, w, h) => drawFrond(x, w, h, 7), [70, 92, 40], 1.3),
  };
  return TEX;
}

// ---------------------------------------------------------------- Pflanzen
const BARK_PINE = [0.21, 0.15, 0.11], BARK_OAK = [0.24, 0.19, 0.14], BARK_PALM = [0.36, 0.30, 0.22];

/** Fichte: Stamm, Astquirle mit hängenden Zweigen (je Ast eine flache und eine herabhängende Fläche) */
function makeSpruce(seed, lod) {
  const R = makeRng(seed), bark = new Geo(false), leaf = new Geo(true);
  const Ht = 8.0, ph = R() * 6, pts = [], rad = [], K = lod ? 4 : 8;
  const axis = (y) => V(Math.sin(y * 0.35 + ph) * 0.09 * (y / Ht), y, Math.cos(y * 0.3 + ph) * 0.07 * (y / Ht));
  for (let k = 0; k <= K; k++) { const t = k / K; pts.push(axis(t * Ht)); rad.push(0.215 * (1 - t) ** 0.85 + 0.018 + (k === 0 ? 0.08 : 0)); }
  tube(bark, pts, rad, lod ? 5 : 9, BARK_PINE, mulc(BARK_PINE, 0.8));
  const y0 = 1.25, step = lod ? 0.72 : 0.34;
  let off = R() * 6;
  for (let y = y0; y < Ht - 0.35; y += step * (0.85 + R() * 0.3)) {
    const t = (y - y0) / (Ht - y0), cnt = lod ? 4 : 5 + (R() < 0.5 ? 1 : 0), P0 = axis(y);
    off += 0.9 + R() * 0.6;
    for (let j = 0; j < cnt; j++) {
      const a = off + j / cnt * Math.PI * 2 + (R() - 0.5) * 0.5;
      const L = (2.45 * (1 - t) ** 0.8 + 0.32) * (0.82 + R() * 0.34) * (lod ? 1.12 : 1);
      const out = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
      const s0 = 0.16 - (1 - t) * 0.42 + (R() - 0.5) * 0.15, s1 = s0 - 0.38;
      const d0 = out.clone().multiplyScalar(Math.cos(s0)).addScaledVector(UP, Math.sin(s0)), d1 = out.clone().multiplyScalar(Math.cos(s1)).addScaledVector(UP, Math.sin(s1));
      const nrm = out.clone().multiplyScalar(0.72).addScaledVector(UP, 0.7).normalize();
      const sh = 0.72 + t * 0.3, cIn = mulc([1, 1, 1], 0.42 * sh), cMid = mulc([1, 1, 1], 0.8 * sh), cOut = mulc([1, 1, 1], 1.0 * sh);
      const W = L * (lod ? 0.62 : 0.52), P1 = P0.clone().addScaledVector(d0, L * 0.5);
      // flache Astfläche in zwei Abschnitten (erst leicht steigend, dann hängend)
      card(leaf, P0, side, d0, W, L * 0.5, [0, 1, 1, 0.5], nrm, cIn, cMid);
      card(leaf, P1, side, d1, W, L * 0.5, [0, 0.5, 1, 0], nrm, cMid, cOut);
      if (!lod) {   // herabhängende Zweige unter dem Ast
        const down = V(0, -1, 0).addScaledVector(out, 0.15).normalize();
        const n2 = out.clone().multiplyScalar(0.6).addScaledVector(side, (j % 2 ? 0.5 : -0.5)).addScaledVector(UP, 0.4).normalize();
        const a0 = P0.clone().addScaledVector(d0, L * 0.12), len = L * 0.82, dir = P1.clone().addScaledVector(d1, L * 0.5).sub(a0).normalize();
        const i0 = leaf.vert(a0, n2, cIn, 0.5, 0.95), i1 = leaf.vert(a0.clone().addScaledVector(down, W * 0.5), n2, mulc(cIn, 0.9), 1, 0.95);
        const e = a0.clone().addScaledVector(dir, len), i2 = leaf.vert(e.clone().addScaledVector(down, W * 0.42), n2, mulc(cOut, 0.85), 1, 0.08), i3 = leaf.vert(e, n2, cOut, 0.5, 0.08);
        leaf.quad(i0, i1, i2, i3);
      }
    }
  }
  // Wipfel
  for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2 + ph, side = V(Math.cos(a), 0, Math.sin(a)); card(leaf, axis(Ht - 0.75), side, UP, 0.7, 1.45, [0, 1, 1, 0], V(side.z, 0.8, -side.x).normalize(), [0.8, 0.8, 0.8], [1.05, 1.05, 1.05]); }
  return { bark: bark.build(), leaf: leaf.build() };
}

/** Laubbaum: Stamm, geschwungene Hauptäste, Krone aus Blattbüscheln (Schattierung über Kugelnormalen der Krone) */
function makeOak(seed, lod) {
  const R = makeRng(seed), bark = new Geo(false), leaf = new Geo(true);
  const tH = 2.6, top = V((R() - 0.5) * 0.25, tH, (R() - 0.5) * 0.25), seg = lod ? 5 : 9;
  tube(bark, [V(0, 0, 0), V(top.x * 0.2, 0.35, top.z * 0.2), V(top.x * 0.6, tH * 0.55, top.z * 0.6), top], [0.4, 0.29, 0.25, 0.21], seg, mulc(BARK_OAK, 0.85), BARK_OAK);
  const C = V(top.x, tH + 2.05, top.z), rad = V(2.55, 2.05, 2.55), ends = [];
  const limbs = lod ? 3 : 5;
  for (let k = 0; k < limbs; k++) {
    const a = k / limbs * Math.PI * 2 + R() * 0.8, d = 1.1 + R() * 0.9, hy = tH + 1.3 + R() * 1.7;
    const e = V(top.x + Math.cos(a) * d, hy, top.z + Math.sin(a) * d), m = top.clone().lerp(e, 0.5).add(V(Math.cos(a) * 0.25, -0.25, Math.sin(a) * 0.25));
    const s = top.clone().add(V(0, -0.35 * R(), 0));
    tube(bark, [s, s.clone().lerp(m, 0.6), m, m.clone().lerp(e, 0.55).add(V(0, 0.12, 0)), e], [0.15, 0.125, 0.1, 0.07, 0.03], lod ? 4 : 6, BARK_OAK, mulc(BARK_OAK, 0.9));
    ends.push(e);
    if (!lod) for (let q = 0; q < 2; q++) { const e2 = m.clone().add(V((R() - 0.5) * 1.8, 0.5 + R() * 1.2, (R() - 0.5) * 1.8)); tube(bark, [m, m.clone().lerp(e2, 0.5).add(V(0, 0.1, 0)), e2], [0.06, 0.045, 0.02], 4, BARK_OAK); ends.push(e2); }
  }
  tube(bark, [top, top.clone().add(V(0.1, 1.2, -0.05)), top.clone().add(V(-0.05, 2.6, 0.1))], [0.17, 0.1, 0.03], lod ? 4 : 6, BARK_OAK);
  const n = lod ? 44 : 150, dir = V(), P = V(), U = V(), W = V(), nr = V(), q = new THREE.Quaternion(), ax = V();
  for (let k = 0; k < n; k++) {
    // Punkt in der Kronenschale (außen dichter), ein Teil der Büschel sitzt an den Astenden
    let f;
    if (k < ends.length * 2 && !lod) { const e = ends[k % ends.length]; P.copy(e).add(V((R() - 0.5) * 0.7, (R() - 0.3) * 0.6, (R() - 0.5) * 0.7)); dir.subVectors(P, C); dir.set(dir.x / rad.x, dir.y / rad.y, dir.z / rad.z); f = Math.min(1, dir.length()); dir.normalize(); }
    else {
      const u = R() * 2 - 0.42, a = R() * 6.283, rr = Math.sqrt(Math.max(0, 1 - Math.min(1, u) ** 2));
      dir.set(Math.cos(a) * rr, Math.min(1, u), Math.sin(a) * rr).normalize();
      f = 0.52 + 0.48 * Math.sqrt(R());
      P.set(C.x + dir.x * rad.x * f, C.y + dir.y * rad.y * f, C.z + dir.z * rad.z * f);
    }
    // Fläche grob nach außen gerichtet, zufällig verkippt
    ax.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); q.setFromAxisAngle(ax, (R() - 0.5) * 1.9);
    nr.copy(dir).applyQuaternion(q);
    U.crossVectors(nr, Math.abs(nr.y) > 0.9 ? V(1, 0, 0) : UP).normalize(); W.crossVectors(U, nr).normalize();
    q.setFromAxisAngle(nr, R() * 6.283); U.applyQuaternion(q); W.applyQuaternion(q);
    const size = (lod ? 2.7 : 1.75) * (0.8 + R() * 0.45);
    const sh = (0.46 + 0.54 * f * f) * (0.78 + 0.22 * (dir.y * 0.5 + 0.5)) * (0.9 + R() * 0.2);
    const sn = dir.clone().multiplyScalar(0.86).addScaledVector(nr, 0.14).addScaledVector(UP, 0.12).normalize();
    card(leaf, P, U, W, size, size, [0, 0, 1, 1], sn, mulc([1, 1, 1], sh), mulc([1, 1, 1], sh * 1.06), true);
  }
  return { bark: bark.build(), leaf: leaf.build() };
}

/** Abgestorbener Baum (Horrorwald): kahler, verdrehter, geneigter Stamm, knorrige Äste in zwei bis drei Ordnungen, abgebrochene Spitze;
 *  an manchen Astenden hängen dunkle, verfilzte Flechtensträhnen */
const BARK_DEAD = [0.16, 0.145, 0.13];
function makeDead(seed, lod) {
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
    for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2 + R(), side = V(Math.cos(a), 0, Math.sin(a)), d = 0.18 + R() * 0.12; card(leaf, P, side, V((R() - 0.5) * 0.2, -1, (R() - 0.5) * 0.2).normalize(), 0.42, len, [0, 0, 1, 1], V(side.z, 0.4, -side.x).normalize(), [d, d * 1.02, d * 0.9], [d * 0.7, d * 0.7, d * 0.62]); }
  };
  const branch = (P, dir, len, r, depth) => {
    const n = lod ? 3 : 5, ps = [P.clone()], rs = [r], d = dir.clone();
    let p = P.clone();
    for (let i = 1; i <= n; i++) { d.add(V((R() - 0.5) * 0.7, (R() - 0.42) * 0.55, (R() - 0.5) * 0.7)).normalize(); p = p.clone().addScaledVector(d, len / n); ps.push(p); rs.push(r * (1 - i / n) * 0.85 + 0.01); }
    tube(bark, ps, rs, lod ? 4 : 6, BARK_DEAD, mulc(BARK_DEAD, 1.12));
    if (depth < (lod ? 1 : 2)) {
      const kids = 2 + (R() < 0.45 ? 1 : 0);
      for (let k = 0; k < kids; k++) { const j = 1 + Math.floor(R() * (n - 1)), nd = d.clone().add(V((R() - 0.5) * 1.5, R() * 0.5 - 0.1, (R() - 0.5) * 1.5)).normalize(); branch(ps[j], nd, len * (0.42 + R() * 0.22), rs[j] * 0.75, depth + 1); }
    } else if (!lod && R() < 0.45) moss(p, 0.7 + R() * 1.1);
  };
  const nb = lod ? 4 : 7;
  for (let b = 0; b < nb; b++) {
    const t = 0.35 + b / nb * 0.6, i = Math.round(t * K), a = b * 2.39 + R() * 0.7, dir = V(Math.cos(a), 0.25 + R() * 0.7, Math.sin(a)).normalize();
    branch(pts[i], dir, (2.8 - t * 1.5) * (0.75 + R() * 0.45), rad[i] * 0.62, 0);
  }
  moss(pts[Math.round(K * 0.6)].clone().add(V(0.2, 0, 0)), 0.9);   // immer mindestens eine Fläche (Laubgeometrie nie leer)
  return { bark: bark.build(), leaf: leaf.build() };
}

/** Palme: gebogener Stamm, Wedel als nach unten gebogene Bänder */
function makePalm(seed, lod) {
  const R = makeRng(seed), bark = new Geo(false), leaf = new Geo(true);
  const H = 6, la = R() * 6.283, lean = 0.5 + R() * 0.7, pts = [], rad = [], K = lod ? 4 : 9;
  for (let k = 0; k <= K; k++) { const t = k / K; pts.push(V(Math.cos(la) * lean * t * t, t * H, Math.sin(la) * lean * t * t)); rad.push(0.2 - t * 0.06 + (k === 0 ? 0.07 : 0) + (k === K ? 0.04 : 0)); }
  tube(bark, pts, rad, lod ? 5 : 9, mulc(BARK_PALM, 0.85), BARK_PALM);
  const top = pts[K], nF = lod ? 8 : 15, S = lod ? 3 : 6;
  for (let i = 0; i < nF; i++) {
    const a = i / nF * Math.PI * 2 + R() * 0.4, up0 = 0.25 + R() * 0.85 - (i % 3 === 0 ? 0.5 : 0), L = 3.3 * (0.8 + R() * 0.35), wdt = 1.05;
    const out = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a));
    let P = top.clone(), sl = up0, prev = null;
    const dead = up0 < 0.05 ? 0.75 : 1;
    for (let s = 0; s <= S; s++) {
      const t = s / S, c = mulc([dead, dead * (dead < 1 ? 0.85 : 1), dead < 1 ? 0.6 : 1], 0.7 + 0.3 * t), nrm = out.clone().multiplyScalar(Math.sin(sl) * -0.4 + 0.25).addScaledVector(UP, 0.9).normalize();
      const w = wdt * (0.55 + 0.45 * Math.sin(Math.min(1, t * 1.1 + 0.1) * Math.PI));
      const i0 = leaf.vert(P.clone().addScaledVector(side, -w / 2).addScaledVector(UP, -0.12 * w), nrm, c, 0, 1 - t), i1 = leaf.vert(P.clone().addScaledVector(side, w / 2).addScaledVector(UP, -0.12 * w), nrm, c, 1, 1 - t);
      if (prev) leaf.quad(prev[0], prev[1], i1, i0);
      prev = [i0, i1];
      const d = out.clone().multiplyScalar(Math.cos(sl)).addScaledVector(UP, Math.sin(sl));
      P = P.clone().addScaledVector(d, L / S); sl -= 0.42 + t * 0.25;
    }
  }
  return { bark: bark.build(), leaf: leaf.build() };
}

/** Busch: Blattbüschel in einer flachen Halbkugel, ein paar dünne Triebe */
function makeBush(seed, lod) {
  const R = makeRng(seed), bark = new Geo(false), leaf = new Geo(true);
  const n = lod ? 9 : 22, dir = V(), P = V(), U = V(), W = V(), nr = V(), q = new THREE.Quaternion(), ax = V(), C = V(0, 0.35, 0);
  for (let k = 0; k < 4 && !lod; k++) { const a = R() * 6.283; tube(bark, [V(0, 0, 0), V(Math.cos(a) * 0.2, 0.4, Math.sin(a) * 0.2), V(Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5)], [0.035, 0.025, 0.01], 4, BARK_OAK); }
  for (let k = 0; k < n; k++) {
    const u = R(), a = R() * 6.283, rr = Math.sqrt(1 - u * u), f = 0.45 + 0.55 * Math.sqrt(R());
    dir.set(Math.cos(a) * rr, u, Math.sin(a) * rr);
    P.set(dir.x * 0.95 * f, 0.3 + dir.y * 0.7 * f, dir.z * 0.95 * f);
    ax.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); q.setFromAxisAngle(ax, (R() - 0.5) * 1.6); nr.copy(dir).applyQuaternion(q);
    U.crossVectors(nr, Math.abs(nr.y) > 0.9 ? V(1, 0, 0) : UP).normalize(); W.crossVectors(U, nr).normalize();
    q.setFromAxisAngle(nr, R() * 6.283); U.applyQuaternion(q); W.applyQuaternion(q);
    const size = (lod ? 1.5 : 1.05) * (0.8 + R() * 0.4), sh = (0.5 + 0.5 * f) * (0.75 + 0.25 * dir.y);
    card(leaf, P, U, W, size, size, [0, 0, 1, 1], dir.clone().multiplyScalar(0.8).addScaledVector(UP, 0.3).normalize(), mulc([1, 1, 1], sh), mulc([1, 1, 1], sh), true);
  }
  if (!bark.i.length) tube(bark, [V(0, 0, 0), V(0, 0.2, 0)], [0.02, 0.01], 3, BARK_OAK);
  return { bark: bark.build(), leaf: leaf.build() };
}

const KINDS = {
  pine: { make: makeSpruce, variants: 3, tex: 'pine', surf: SURF.bark, rough: 0.82 },
  oak: { make: makeOak, variants: 3, tex: 'oak', surf: SURF.bark, rough: 0.72 },
  palm: { make: makePalm, variants: 2, tex: 'palm', surf: SURF.bark, rough: 0.6 },
  bush: { make: makeBush, variants: 3, tex: 'bush', surf: SURF.bark, rough: 0.74 },
  dead: { make: makeDead, variants: 4, tex: 'pine', surf: SURF.bark, rough: 0.9 },
};
const GEOS = {}, MATS = {};
function geos(kind, variant, lod) {
  const k = kind + variant + (lod ? 'l' : 'h');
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
function trunkShape(kind, variant) { const k = kind + variant, top = kind === 'oak' ? 2.75 : kind === 'dead' ? 3.6 : 99; return TRUNKS[k] || (TRUNKS[k] = meshShape(geos(kind, variant, false).bark, (a, b, c) => Math.max(a, b, c) < top)); }
const WIND_PARS = 'uniform float uFloraTime; uniform vec2 uFloraWind;\n#ifdef USE_BATCHING\n#define FLORA_IM batchingMatrix\n#else\n#define FLORA_IM instanceMatrix\n#endif\n';
const WIND_VERT = (leaf) => `
  { vec4 ip = FLORA_IM * vec4(0.0, 0.0, 0.0, 1.0); float ph = ip.x * 0.13 + ip.z * 0.17;
    float hy = max(transformed.y, 0.0);
    float sway = sin(uFloraTime * 1.15 + ph) * 0.6 + sin(uFloraTime * 2.3 + ph * 1.7) * 0.3;
    vec2 wl = (vec4(uFloraWind.x, 0.0, uFloraWind.y, 0.0) * FLORA_IM).xz;     // Wind im Koordinatensystem der Pflanze
    transformed.xz += wl * sway * 0.0042 * hy * hy;
    ${leaf ? `float fl = sin(uFloraTime * 4.3 + transformed.x * 2.9 + transformed.z * 2.3 + transformed.y * 1.7 + ph);
    transformed += normal * fl * 0.018 * length(uFloraWind) * min(1.0, hy * 0.5);
    transformed.y += sin(uFloraTime * 1.9 + ph + length(transformed.xz) * 1.3) * 0.006 * dot(transformed.xz, transformed.xz) * length(uFloraWind);` : ''} }`;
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
    sh.uniforms.uFloraTime = floraTime; sh.uniforms.uFloraWind = windU; sh.uniforms.uFloraSun = sunU; sh.uniforms.uFloraSunCol = sunColU;
    sh.vertexShader = WIND_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + WIND_VERT(true));
    sh.fragmentShader = 'uniform vec3 uFloraSun; uniform vec3 uFloraSunCol;\n' + sh.fragmentShader
      // Kronen-Normalen nicht je nach Flächenseite umdrehen (weiche, volumenhafte Schattierung)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      // Durchlicht: gegen die Sonne gesehen leuchten Blätter gelbgrün auf
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 Ls = normalize((viewMatrix * vec4(uFloraSun, 0.0)).xyz); float back = pow(max(dot(-normalize(vViewPosition), Ls), 0.0), 3.0);
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.15, 1.2, 0.55) * uFloraSunCol * back * 0.05; }`);
  };
  leaf.customProgramCacheKey = () => 'flora-leaf';
  const leafLo = leaf.clone(); leafLo.alphaTest = 0.2; leafLo.onBeforeCompile = leaf.onBeforeCompile; leafLo.customProgramCacheKey = leaf.customProgramCacheKey;   // fern: mehr Deckung
  return (MATS[kind] = { bark, leaf, leafLo });
}

export class Flora {
  constructor() { this.items = []; this.chunks = []; }
  /** Pflanze vormerken: kind = pine | oak | palm | bush; tint = Farbstich des Laubs (THREE.Color oder null) */
  add(kind, x, y, z, s, rot, tint) { this.items.push({ kind, x, y, z, s, rot, tint, v: this.items.length }); }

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
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V(), s = V(), c = new THREE.Color(), R = makeRng(4242);
    const count = (gs, k) => gs.reduce((a, g) => [a[0] + g[k].attributes.position.count, a[1] + g[k].index.count], [0, 0]);
    for (const [kind, list] of byKind) {
      const K = KINDS[kind], mats = materials(kind), n = list.length, hiG = [], loG = [];
      for (let v = 0; v < K.variants; v++) { hiG.push(geos(kind, v, false)); loG.push(geos(kind, v, true)); }
      const [bv, bi] = count([...hiG, ...loG], 'bark'), [hv, hi] = count(hiG, 'leaf'), [lv, li] = count(loG, 'leaf');
      const bark = new THREE.BatchedMesh(n, bv, bi, mats.bark), leafHi = new THREE.BatchedMesh(n, hv, hi, mats.leaf), leafLo = new THREE.BatchedMesh(n, lv, li, mats.leafLo);
      const idB = [...hiG, ...loG].map((g) => bark.addGeometry(g.bark)), idH = hiG.map((g) => leafHi.addGeometry(g.leaf)), idL = loG.map((g) => leafLo.addGeometry(g.leaf));
      for (const it of list) {
        q.setFromAxisAngle(UP, it.rot); p.set(it.x, it.y, it.z); s.set(it.s, it.s * (0.92 + R() * 0.16), it.s); m.compose(p, q, s);
        if (world && kind !== 'bush') world.addMesh(trunkShape(kind, it.variant), MAT.wood, { tag: 'tree' }, { x: it.x, y: it.y, z: it.z, s: it.s, sy: s.y, rot: it.rot });   // Treffer am sichtbaren Stamm
        const v = 0.86 + R() * 0.26, hue = R();
        it.ib = bark.addInstance(idB[K.variants + it.variant]); it.ih = leafHi.addInstance(idH[it.variant]); it.il = leafLo.addInstance(idL[it.variant]);
        bark.setMatrixAt(it.ib, m); leafHi.setMatrixAt(it.ih, m); leafLo.setMatrixAt(it.il, m);
        c.setRGB(v, v * 0.98, v * 0.95); bark.setColorAt(it.ib, c);
        c.setRGB(v * (0.92 + hue * 0.2), v, v * (0.82 + (1 - hue) * 0.2)); if (it.tint) c.multiply(it.tint); leafHi.setColorAt(it.ih, c); leafLo.setColorAt(it.il, c);
        leafHi.setVisibleAt(it.ih, false); it.hi = false; it.vis = true;
      }
      for (const b of [bark, leafHi, leafLo]) { b.castShadow = true; b.receiveShadow = true; scene.add(b); }
      leafHi.userData.noAO = leafLo.userData.noAO = true;
      this.batches.push({ kind, list, bark, leafHi, leafLo, idB, nv: K.variants });
    }
    this.items = [];
    return this;
  }

  update(cam, time) {
    floraTime.value = time;
    const w = G.wind || { x: 0, z: 0 }; windU.value.set(w.x * 0.35 + 0.3, w.z * 0.35 + 0.15);
    if (G.atmo) { sunU.value.copy(G.atmo.sunDir); sunColU.value.copy(G.atmo.sunCol); }
    if ((this.lodN++ % 6) !== 0) return;   // Detailstufen nur alle sechs Bilder prüfen
    const hiD = HI_DIST[G.settings.quality] || 0, far = this.far;
    for (const b of this.batches) for (const it of b.list) {
      const d = Math.hypot(it.x - cam.x, it.z - cam.z) - 4 * it.s, vis = d < far, hi = vis && d < hiD;
      if (hi === it.hi && vis === it.vis) continue;   // nur Änderungen schreiben (jede Änderung erzwingt neues Sortieren)
      if (hi !== it.hi) b.bark.setGeometryIdAt(it.ib, b.idB[(hi ? 0 : b.nv) + it.variant]);
      if (vis !== it.vis) b.bark.setVisibleAt(it.ib, vis);
      it.hi = hi; it.vis = vis; b.leafHi.setVisibleAt(it.ih, hi); b.leafLo.setVisibleAt(it.il, vis && !hi);
    }
  }
}
