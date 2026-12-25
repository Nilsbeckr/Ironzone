import * as THREE from 'three';
import { G } from '../core/context.js';
import { makeRng } from '../core/utils.js';
import { applySurface, SURF } from './surface.js';
import { boden } from './bodenkarte.js';
import { rohr, dazu, leer } from '../core/netz.js';

// Kleinkram am Boden rund um die Kamera: Steinchen, Zweige, gefallenes Laub, Bruchstücke von Ziegeln und Beton. Ort und Form hängen nur von der
// Zelle ab (kein Speicher für die ganze Karte); sobald die Kamera weitergeht, werden die Zellen neu verteilt. Je Art ein Zeichenaufruf.
const ZELLE = 1.25;
const hash = (i, j, k) => { let n = (i * 374761393 + j * 668265263 + k * 1440865359) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); n = Math.imul(n ^ (n >>> 16), 2246822519); return ((n ^ (n >>> 13)) >>> 0) / 4294967296; };
const geo = (A, surf) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A.vp.flat(), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(A.vn.flat(), 3)); g.setIndex(A.idx); return [g, surf]; };
/** kantiger Brocken: abgeschnittener, verzerrter Ikosaeder */
function brocken(seed, sy, teil, schnitt) {
  const R = makeRng(seed), g = new THREE.IcosahedronGeometry(1, teil).toNonIndexed(), p = g.attributes.position, E = Array.from({ length: schnitt }, () => { const a = R() * 6.28, y = R() * 2 - 1, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r, 0.55 + R() * 0.3]; }), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [a, b, c, d] of E) { const t = v.x * a + v.y * b + v.z * c - d; if (t > 0) v.set(v.x - a * t, v.y - b * t, v.z - c * t); } p.setXYZ(i, v.x, v.y * sy, v.z * (0.7 + 0.2 * (seed % 3))); }
  g.deleteAttribute('uv'); if (teil > 0) { const q = new THREE.BufferGeometry(); q.setAttribute('position', p); q.computeVertexNormals(); return q; } g.computeVertexNormals(); return g;
}
function zweig(seed) {
  const R = makeRng(seed), A = leer(), P = [[-0.5, 0.012, 0]]; let w = 0; for (let i = 1; i <= 5; i++) { w += (R() - 0.5) * 0.5; const q = P[i - 1]; P.push([q[0] + 0.2 * Math.cos(w), 0.012 + R() * 0.03, q[2] + 0.2 * Math.sin(w)]); }
  dazu(A, rohr(P, (t) => 0.014 * (1.1 - t * 0.7), 5)); for (const k of [2, 3, 4]) { const q = P[k], a = (k % 2 ? 1 : -1) * (0.7 + R() * 0.4); dazu(A, rohr([q, [q[0] + 0.12 * Math.cos(a), 0.03 + R() * 0.05, q[2] + 0.12 * Math.sin(a)], [q[0] + 0.2 * Math.cos(a * 0.8), 0.02 + R() * 0.07, q[2] + 0.22 * Math.sin(a * 0.8)]], (t) => 0.006 * (1.2 - t), 4)); } return A;
}
/** Blatt: vier Dreiecke, an der Rippe geknickt, Spitze hochgebogen */
function blatt() { const A = leer(), P = [[-0.5, 0.03, 0], [-0.1, 0, 0], [0.5, 0.1, 0], [-0.05, 0.075, 0.27], [-0.05, 0.075, -0.27], [0.24, 0.06, 0.17], [0.24, 0.06, -0.17]]; for (const p of P) { A.vp.push(p); A.vn.push([-p[0] * 0.2, 1, -p[2] * 0.7].map((v) => v)); A.vw.push(0); } A.idx.push(0, 3, 1, 3, 5, 1, 5, 2, 1, 0, 1, 4, 4, 1, 6, 6, 1, 2); return A; }

export class Streu {
  constructor(scene, map, quality) {
    this.R = map.innen ? 0 : [0, 14, 24, 32][quality] || 0; this.arten = []; if (!this.R) return; this.wo = null; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color(); this.u = new THREE.Vector3(0, 1, 0); this.nv = new THREE.Vector3(); this.nq = new THREE.Quaternion();
    this.karte = map; const wueste = map.id === 'desert' || !!map.wueste, stadt = ['harbor', 'industrie'].includes(map.id), wald = !wueste;
    const art = (g, surf, max, wo) => { const mat = applySurface(new THREE.MeshStandardMaterial({ side: surf === SURF.leaves ? THREE.DoubleSide : THREE.FrontSide }), 'const' + surf), m = new THREE.InstancedMesh(g, mat, max); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.userData.noAO = true; m.setColorAt(0, this.c.set(0xffffff)); scene.add(m); this.arten.push({ m, max, wo, n: 0 }); };
    const steinfarbe = wueste ? [0.42, 0.31, 0.2] : [0.27, 0.255, 0.235];
    // wo(z, grün, sandig, befestigt, b, r) -> Größe in m oder 0; Zufallswerte r1…r3 aus der Zelle
    const stein = (min, max, dicht) => (B, g, sa, p, r1, r2) => (r1 < dicht * (0.35 + B[2] * 1.4 + (1 - g) * 0.8) * (1 - p * 0.8) ? min + (max - min) * r2 ** 4 : 0);
    art(brocken(11, 0.62, 1, 7), SURF.rock, 900, { f: stein(0.018, 0.13, 0.5), farbe: steinfarbe, tief: 0.35 }); art(brocken(23, 0.5, 1, 9), SURF.rock, 700, { f: stein(0.014, 0.085, 0.5), farbe: steinfarbe, tief: 0.3 });
    if (wald) { art(geo(zweig(5), 11)[0], SURF.bark, 420, { f: (B, g, sa, p, r1, r2) => (r1 < 0.05 + B[1] * 0.8 ? 0.22 + r2 * 0.75 : 0), farbe: [0.2, 0.15, 0.11], tief: 0 }); art(geo(zweig(9), 11)[0], SURF.bark, 300, { f: (B, g, sa, p, r1, r2) => (r1 < B[1] * 0.55 ? 0.15 + r2 * 0.5 : 0), farbe: [0.16, 0.125, 0.095], tief: 0 });
      art(geo(blatt(), 12)[0], SURF.leaves, 1500, { f: (B, g, sa, p, r1, r2) => (r1 < 0.05 + B[1] * 1.3 + B[0] * 0.35 ? 0.05 + r2 * 0.055 : 0), farbe: null, tief: 0, mal: 2 }); }
    if (stadt || ['village', 'insel', 'pass', 'desert', 'provinz', 'herbsttal'].includes(map.id)) art(brocken(31, 0.42, 0, 4), stadt ? SURF.concrete : SURF.clay, 420, { f: (B, g, sa, p, r1, r2) => (r1 < B[0] * 0.55 + (stadt ? 0.05 : 0) ? 0.02 + 0.09 * r2 ** 3 : 0), farbe: stadt ? [0.4, 0.38, 0.35] : wueste ? [0.5, 0.36, 0.22] : [0.38, 0.17, 0.11], tief: 0.25 });
  }
  update(cam) {
    if (!this.R || !this.arten.length || !G.terrain) return; if (this.wo && Math.hypot(cam.x - this.wo[0], cam.z - this.wo[1]) < 2.2) return; this.wo = [cam.x, cam.z];
    const T = G.terrain, R = this.R, i0 = Math.floor((cam.x - R) / ZELLE), i1 = Math.floor((cam.x + R) / ZELLE), j0 = Math.floor((cam.z - R) / ZELLE), j1 = Math.floor((cam.z + R) / ZELLE), nass = this.karte.waterLevel; for (const a of this.arten) a.n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) * ZELLE - cam.x, dz = (j + 0.5) * ZELLE - cam.z, d = Math.hypot(dx, dz); if (d > R) continue; const nah = 1 - (d / R) ** 2; let B = null, gr = 0, sa = 0, be = 0;
      for (let k = 0; k < this.arten.length; k++) { const A = this.arten[k], W = A.wo; for (let w = 0; w < (W.mal || 1); w++) {
        const s = k * 17 + w * 5 + 1, r1 = hash(i, j, s), x = (i + hash(i, j, s + 1)) * ZELLE, z = (j + hash(i, j, s + 2)) * ZELLE; if (A.n >= A.max) continue;
        if (!B) { const h = T.heightAt(x, z), sl = T.slopeAt(x, z); this.c.set(T.colorFn(x, z, h, sl)); gr = this.c.g > this.c.r * 1.08 && this.c.g > this.c.b * 1.2 ? 1 : 0; const mx = Math.max(this.c.r, this.c.g, this.c.b), mn = Math.min(this.c.r, this.c.g, this.c.b); be = (mx - mn) / mx < 0.15 ? 1 : 0; sa = this.c.r > this.c.b * 1.5 ? 1 : 0; B = boden(x, z).slice(); }
        const gs = W.f(B, gr, sa, be, r1, hash(i, j, s + 3)); if (!gs || (nah < 0.35 && gs < 0.03)) continue; const y = T.heightAt(x, z); if (nass !== undefined && y < nass - 0.15) continue; if (G.world.groundHeight(x, z, y + 0.4) > y + 0.04) continue;
        const n = T.normalAt(x, z); this.nv.set(n.x, n.y, n.z); this.nq.setFromUnitVectors(this.u, this.nv); this.q.setFromAxisAngle(this.u, hash(i, j, s + 4) * 6.283).premultiply(this.nq); const g = gs * Math.min(1, nah * 2.5); this.p.set(x, y - g * W.tief + (W.farbe ? 0 : 0.006), z); this.s.setScalar(g);
        A.m.setMatrixAt(A.n, this.m.compose(this.p, this.q, this.s)); const f = 0.72 + hash(i, j, s + 5) * 0.56, L = W.farbe; if (L) this.c.setRGB(L[0] * f, L[1] * f, L[2] * f); else { const h = hash(i, j, s + 6); this.c.setRGB((0.17 + 0.16 * h) * f, (0.105 + 0.07 * h) * f, 0.045 * f); } A.m.setColorAt(A.n++, this.c);
      } }
    }
    for (const A of this.arten) { A.m.count = A.n; A.m.instanceMatrix.needsUpdate = true; A.m.instanceColor.needsUpdate = true; }
  }
}
