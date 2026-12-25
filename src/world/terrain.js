import * as THREE from 'three';
import { applySurface } from './surface.js';
import { kacheln } from './sicht.js';
import { clamp } from '../core/utils.js';
import { relief, woelbung } from './relief.js';

/** Höhenfeld-Terrain. Die Dreiecksaufteilung des Meshes ist identisch mit heightAt(),
 *  damit Physik und Grafik exakt übereinstimmen. */
export class Terrain {
  constructor({ size, res, height, color, flats = [], natur = null }) {   // natur: Optionen für relief.js (Regen, Stufen, Wege)
    this.size = size; this.res = res; this.half = size / 2; this.cell = size / res;
    const n = res + 1;
    this.h = new Float32Array(n * n);
    let maxH = -Infinity, minH = Infinity;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.h[j * n + i] = height(-this.half + i * this.cell, -this.half + j * this.cell);
    this.fluss = natur ? relief(this.h, n, this.cell, this.half, natur) : null;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -this.half + i * this.cell, z = -this.half + j * this.cell;
      let y = this.h[j * n + i];
      // Ebene Flächen (z. B. unter Häusern) einblenden
      for (const f of flats) {
        const d = f.w ? Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.d / 2, 0) : Math.max(0, Math.hypot(x - f.x, z - f.z) - f.r);
        const fall = f.fall ?? 8;
        if (d < fall) { const t = d / fall; const k = 1 - t * t * (3 - 2 * t); y = y + (f.h - y) * k; }
      }
      this.h[j * n + i] = y;
      if (y > maxH) maxH = y; if (y < minH) minH = y;
    }
    this.maxH = maxH; this.minH = minH;
    this.colorFn = color; this.heightFn = height; this.aussen = null;   // aussen: Höhe hinter dem Kartenrand (umland.js)
    this._n = { x: 0, y: 1, z: 0 };
  }

  _hi(i, j) { const n = this.res + 1; return this.h[clamp(j, 0, this.res) * n + clamp(i, 0, this.res)]; }

  heightAt(x, z) { return this.aussen && (x < -this.half || x > this.half || z < -this.half || z > this.half) ? this.aussen(x, z) : this.innen(x, z); }
  /** Höhe im Raster der Karte (außerhalb: Wert am Rand) */
  innen(x, z) {
    const gx = clamp((x + this.half) / this.cell, 0, this.res - 1e-4), gz = clamp((z + this.half) / this.cell, 0, this.res - 1e-4);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
    const n = this.res + 1, h = this.h;
    const h00 = h[j * n + i], h10 = h[j * n + i + 1], h01 = h[(j + 1) * n + i], h11 = h[(j + 1) * n + i + 1];
    if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }

  normalAt(x, z) {
    if (this.aussen && (x < -this.half || x > this.half || z < -this.half || z > this.half)) { const dx = (this.aussen(x + 0.8, z) - this.aussen(x - 0.8, z)) / 1.6, dz = (this.aussen(x, z + 0.8) - this.aussen(x, z - 0.8)) / 1.6, l = Math.hypot(dx, 1, dz), o = this._n; o.x = -dx / l; o.y = 1 / l; o.z = -dz / l; return o; }
    const gx = clamp((x + this.half) / this.cell, 0, this.res - 1e-4), gz = clamp((z + this.half) / this.cell, 0, this.res - 1e-4);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
    const n = this.res + 1, h = this.h, c = this.cell;
    const h00 = h[j * n + i], h10 = h[j * n + i + 1], h01 = h[(j + 1) * n + i], h11 = h[(j + 1) * n + i + 1];
    let dx, dz;
    if (fx + fz <= 1) { dx = (h10 - h00) / c; dz = (h01 - h00) / c; } else { dx = (h11 - h01) / c; dz = (h11 - h10) / c; }
    const l = Math.hypot(dx, 1, dz);
    const o = this._n; o.x = -dx / l; o.y = 1 / l; o.z = -dz / l;
    return o;
  }

  slopeAt(x, z) { return 1 - this.normalAt(x, z).y; }

  buildMesh() {
    // weiches Gelände: indiziertes Gitter, Farben und Steigung je Eckpunkt (fließende Übergänge), Struktur per Shader
    const r = this.res, n = r + 1, c = this.cell, H = this.half;
    const pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), tmp = new THREE.Color();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 3, x = -H + i * c, z = -H + j * c, y = this.h[j * n + i];
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
      const hl = this.h[j * n + Math.max(0, i - 1)], hr = this.h[j * n + Math.min(n - 1, i + 1)], hd = this.h[Math.max(0, j - 1) * n + i], hu = this.h[Math.min(n - 1, j + 1) * n + i];
      const gx = (hr - hl) / (2 * c), gz = (hu - hd) / (2 * c), slope = 1 - 1 / Math.sqrt(1 + gx * gx + gz * gz);
      tmp.set(this.colorFn(x, z, y, slope));
      col[k] = tmp.r; col[k + 1] = tmp.g; col[k + 2] = tmp.b;
    }
    const idx = new Uint32Array(r * r * 6); let o = 0;
    for (let j = 0; j < r; j++) for (let i = 0; i < r; i++) {
      const a = j * n + i, b = a + 1, d = a + n, e = d + 1;
      idx[o++] = a; idx[o++] = d; idx[o++] = b; idx[o++] = b; idx[o++] = d; idx[o++] = e;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('relief', new THREE.BufferAttribute(woelbung(this.h, n, c, this.fluss), 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    const K = Math.max(36, this.size / 8);   // Kacheln von rund 36 m: was hinter der Kamera liegt, wird nicht gezeichnet
    const m = kacheln(g, applySurface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 'terrain'), (x, z) => Math.floor((x + H) / K) * 100 + Math.floor((z + H) / K), 'terrain');
    for (const k of m.children) k.receiveShadow = true;
    return m;
  }
}
