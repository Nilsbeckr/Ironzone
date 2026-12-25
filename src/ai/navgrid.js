import { wasserHoehe, brueckeAn } from '../world/wasser.js';
import { G } from '../core/context.js';
// Navigationsraster (1 m Zellen) mit A*-Suche und Pfadglättung.
export class NavGrid {
  constructor(world, bounds, cell = 1, waterLevel = -99) {
    this.world = world; this.cell = cell;
    this.minX = bounds.minX; this.minZ = bounds.minZ;
    this.nx = Math.ceil((bounds.maxX - bounds.minX) / cell); this.nz = Math.ceil((bounds.maxZ - bounds.minZ) / cell);
    const N = this.nx * this.nz;
    this.walk = new Uint8Array(N); this.h = new Float32Array(N); this.cost = new Float32Array(N);
    this.g = new Float32Array(N); this.par = new Int32Array(N); this.gen = new Uint32Array(N); this.closed = new Uint32Array(N);
    this.curGen = 1;
    this.heap = new Int32Array(N); this.heapF = new Float32Array(N);
    this.waterLevel = waterLevel; this._tmp = []; this.tuer = new Map(); this.stufe = new Set();   // Türzellen; Zellen mit Eingangsstufen (dort darf der Höhensprung zwischen zwei Zellen größer sein)
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.computeCell(i, j);
    for (const d of [...(G.doorways || []), ...(G.innentueren || [])]) this._tuer(d);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.computeCost(i, j);
    this._gebiete();
  }
  /** Kopf- und Schulterfreiheit für eine Figur mit Halbmesser r auf dem Boden g? */
  _platz(x, z, g, r) { const w = this.world, tmp = this._tmp; w.query(x - 0.5, z - 0.5, x + 0.5, z + 0.5, tmp); for (const c of tmp) if (c.solid && c.minY <= g + 1.7 && w.insideFoot(c, x, z, r) && w.topAt(c, x, z) > g + 0.45) return false; return true; }
  /** Türen sind schmaler als das Raster: Zellen quer durch die Tür werden geöffnet und bekommen den Punkt auf der Türachse als Wegpunkt (sonst kämen Figuren nur in Häuser, deren Tür zufällig auf dem Raster liegt) */
  _tuer(d) {
    if (d.hw < 0.42 || d.hw > 1.3) return; const l = Math.hypot(d.nx, d.nz) || 1, ux = d.nx / l, uz = d.nz / l, K = [], y = d.y ?? this.world.heightAt(d.x, d.z) + 0.3, nx = this.nx;
    const punkt = (s) => { const x = d.x + ux * s, z = d.z + uz * s, [i, j] = this.cellOf(x, z); if (i < 0 || j < 0 || i >= nx || j >= this.nz) return null; const g = this.world.groundHeight(x, z, y + 0.5); return { x, z, i, j, k: j * nx + i, g, s, frei: this._platz(x, z, g, 0.3) }; };
    const T = [];
    for (const v of [1, -1]) { let alt = punkt(0), ok = false; if (!alt || !alt.frei) return; if (v > 0) K.push(alt); T.push(alt.k); let g = alt.g;
      for (let s = 0.08; s < 2.6; s += 0.08) { const p = punkt(s * v); if (!p || !p.frei || Math.abs(p.g - g) > 0.47) break; g = p.g; if (p.k === alt.k) { const c = this.minX + p.i + 0.5, e = this.minZ + p.j + 0.5; if (!ok && alt.s && Math.hypot(p.x - c, p.z - e) < Math.hypot(alt.x - c, alt.z - e)) Object.assign(alt, p); continue; }
        if (p.i !== alt.i && p.j !== alt.j) { const a = alt.j * nx + p.i, b = p.j * nx + alt.i; if (this.walk[a]) T.push(a); if (this.walk[b]) T.push(b); if (!ok && !this.walk[a] && !this.walk[b]) { K.push({ ...p, j: alt.j, k: a }); T.push(a); } }   // über Eck: Zwischenzelle, damit der Weg zusammenhängt
        T.push(p.k); if (!ok) { if (this.walk[p.k] && !this.tuer.has(p.k) && s > 0.4) ok = true; else K.push(p); } alt = p; }
      if (!ok) return; }
    for (const k of T) this.stufe.add(k);
    for (const p of K) if (!this.walk[p.k]) { this.tuer.set(p.k, { x: p.x, z: p.z, g: p.g }); this.walk[p.k] = 1; this.h[p.k] = p.g; }
  }
  /** größtes zusammenhängendes Gebiet (Stufen bis 0,5 m): nur dort steigen Figuren ein – nicht auf Tafelbergen oder in abgeschlossenen Höfen */
  _gebiete() {
    const N = this.nx * this.nz, R = new Int32Array(N), st = new Int32Array(N), nx = this.nx, h = this.h; let r = 0, best = 0, bn = 0;
    for (let s = 0; s < N; s++) { if (!this.walk[s] || R[s]) continue; let n = 0, t = 0; R[s] = ++r; st[t++] = s; while (t) { const k = st[--t], i = k % nx; n++; for (const q of [i ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (q >= 0 && q < N && this.walk[q] && !R[q] && (Math.abs(h[q] - h[k]) <= 0.5 || (Math.abs(h[q] - h[k]) < 1 && this.stufe.has(q) && this.stufe.has(k)))) { R[q] = r; st[t++] = q; } } if (n > bn) { bn = n; best = r; } }
    this.gebiet = R; this.haupt = best;
  }
  /** vom größten Gebiet aus zu Fuß erreichbar? */
  erreichbar(x, z) { const [i, j] = this.cellOf(x, z); return i >= 0 && j >= 0 && i < this.nx && j < this.nz && this.gebiet[j * this.nx + i] === this.haupt; }

  computeCell(i, j) {
    const world = this.world, cell = this.cell, tmp = this._tmp;
    const x = this.minX + (i + 0.5) * cell, z = this.minZ + (j + 0.5) * cell, k = j * this.nx + i;
    const th = world.heightAt(x, z);
    const wl = wasserHoehe(x, z), br = brueckeAn(x, z), g = world.groundHeight(x, z, br ? br.y + 0.5 : Math.max(th, wl) + 2.2);
    this.h[k] = g;
    let ok = g > wl + 0.15;
    if (ok && world.terrain && g - th < 0.05 && world.terrain.slopeAt(x, z) > 0.42) ok = false;
    if (ok) {
      world.query(x - 0.5, z - 0.5, x + 0.5, z + 0.5, tmp);
      for (const c of tmp) {
        if (!c.solid || c.minY > g + 1.7) continue;
        if (!world.insideFoot(c, x, z, 0.42)) continue;
        if (world.topAt(c, x, z) > g + 0.45) { ok = false; break; }
      }
    }
    if (!ok && this.tuer.size) { const t = this.tuer.get(k); if (t && this._platz(t.x, t.z, t.g, 0.3)) { ok = true; this.h[k] = t.g; } }
    this.walk[k] = ok ? 1 : 0;
  }
  // Kosten: Nähe zu Hindernissen leicht bestrafen (Bots laufen nicht an Wänden entlang)
  computeCost(i, j) {
    const k = j * this.nx + i; if (!this.walk[k]) return;
    let near = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!this.ok(i + di, j + dj)) near++; }
    this.cost[k] = 1 + near * 0.15;
  }
  /** Bereich neu berechnen (nach Zerstörung eines Hindernisses) */
  refresh(x0, z0, x1, z1) {
    const [i0, j0] = this.cellOf(x0 - 1, z0 - 1), [i1, j1] = this.cellOf(x1 + 1, z1 + 1);
    for (let j = Math.max(0, j0); j <= Math.min(this.nz - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(this.nx - 1, i1); i++) this.computeCell(i, j);
    for (let j = Math.max(0, j0 - 1); j <= Math.min(this.nz - 1, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(this.nx - 1, i1 + 1); i++) this.computeCost(i, j);
  }

  ok(i, j) { return i >= 0 && j >= 0 && i < this.nx && j < this.nz && this.walk[j * this.nx + i] === 1; }
  cellOf(x, z) { return [Math.floor((x - this.minX) / this.cell), Math.floor((z - this.minZ) / this.cell)]; }
  center(i, j) { const t = this.tuer.get(j * this.nx + i); if (t) return { x: t.x, z: t.z, eng: true }; return { x: this.minX + (i + 0.5) * this.cell, z: this.minZ + (j + 0.5) * this.cell }; }
  hoehe(x, z) { const [i, j] = this.cellOf(x, z); return this.ok(i, j) ? this.h[j * this.nx + i] : -99; }
  walkableAt(x, z) { const [i, j] = this.cellOf(x, z); return this.ok(i, j); }

  nearest(x, z, maxR = 12) {
    const [ci, cj] = this.cellOf(x, z);
    if (this.ok(ci, cj)) return [ci, cj];
    for (let r = 1; r <= maxR; r++) {
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.abs(di) !== r && Math.abs(dj) !== r) continue;
        if (this.ok(ci + di, cj + dj)) return [ci + di, cj + dj];
      }
    }
    return null;
  }

  /** Gerade begehbar? (Bresenham über Zellen, mit Körperbreite) */
  lineWalkable(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (this.cell * 0.5));
    let prev = null, pk = 0;
    for (let s = 0; s <= n; s++) {
      const t = s / (n || 1), x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      const [i, j] = this.cellOf(x, z);
      if (!this.ok(i, j)) return false;
      if (this.tuer.size) { const q = this.tuer.get(j * this.nx + i); if (q && Math.abs((q.x - ax) * (bz - az) - (q.z - az) * (bx - ax)) / (d || 1) > 0.17) return false; }   // durch Türen nur mittig
      const kk = j * this.nx + i, h = this.h[kk];
      if (prev !== null && Math.abs(h - prev) > 0.5 && !(Math.abs(h - prev) < 1 && this.stufe.has(kk) && this.stufe.has(pk))) return false;
      prev = h; pk = kk;
    }
    return true;
  }

  _push(k, f) {
    let i = this.hn++;
    const H = this.heap, F = this.heapF;
    while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; H[i] = H[p]; F[i] = F[p]; i = p; }
    H[i] = k; F[i] = f;
  }
  _pop() {
    const H = this.heap, F = this.heapF, top = H[0];
    const last = H[--this.hn], lf = F[this.hn];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1; if (c >= this.hn) break;
      if (c + 1 < this.hn && F[c + 1] < F[c]) c++;
      if (F[c] >= lf) break;
      H[i] = H[c]; F[i] = F[c]; i = c;
    }
    H[i] = last; F[i] = lf;
    return top;
  }

  /** A* von (sx,sz) nach (tx,tz). Liefert geglättete Wegpunkte [{x,z}] oder null. */
  findPath(sx, sz, tx, tz, maxIter = 9000, breit = false) {   // breit: große Körper meiden schmale Türen
    const s = this.nearest(sx, sz, 6), t = this.nearest(tx, tz, 12);
    if (!s || !t) return null;
    const nx = this.nx, gen = ++this.curGen;
    const start = s[1] * nx + s[0], goal = t[1] * nx + t[0];
    const ti = t[0], tj = t[1];
    const hfn = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz); };
    this.hn = 0;
    this.g[start] = 0; this.gen[start] = gen; this.par[start] = -1;
    this._push(start, hfn(s[0], s[1]));
    let found = false, iter = 0, bestK = start, bestH = Infinity;
    while (this.hn > 0 && iter++ < maxIter) {
      const k = this._pop();
      if (this.closed[k] === gen) continue;
      this.closed[k] = gen;
      if (k === goal) { found = true; break; }
      const i = k % nx, j = (k - i) / nx;
      const hh = hfn(i, j); if (hh < bestH) { bestH = hh; bestK = k; }
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (!this.ok(ni, nj)) continue;
        if (di && dj && (!this.ok(i + di, j) || !this.ok(i, j + dj))) continue;
        const nk = nj * nx + ni;
        if (this.closed[nk] === gen || (breit && this.tuer.has(nk))) continue;
        if (this.h[nk] - this.h[k] > 0.5 && !(this.h[nk] - this.h[k] < 1 && this.stufe.has(nk) && this.stufe.has(k))) continue; // zu hohe Stufe
        const step = (di && dj ? 1.4142 : 1) * this.cost[nk] + Math.max(0, this.h[nk] - this.h[k]) * 0.6;
        const ng = this.g[k] + step;
        if (this.gen[nk] !== gen || ng < this.g[nk]) {
          this.gen[nk] = gen; this.g[nk] = ng; this.par[nk] = k;
          this._push(nk, ng + hfn(ni, nj) * 1.05);
        }
      }
    }
    let k = found ? goal : bestK;
    if (k === start && !found) return null;
    const pts = [];
    while (k !== -1) { const i = k % nx, j = (k - i) / nx; pts.push(this.center(i, j)); k = this.par[k]; }
    pts.reverse();
    if (found) pts[pts.length - 1] = { x: tx, z: tz };
    // Glätten: so weit wie möglich geradeaus
    const out = [pts[0]];
    let a = 0;
    while (a < pts.length - 1) {
      let b = Math.min(pts.length - 1, a + 40);
      while (b > a + 1 && !this.lineWalkable(pts[a].x, pts[a].z, pts[b].x, pts[b].z)) b--;
      out.push(pts[b]); a = b;
    }
    return out;
  }

  /** Zufällige begehbare Position in einem Kreis */
  randomNear(x, z, r, rng = Math.random) {
    for (let k = 0; k < 20; k++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * r;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (this.walkableAt(px, pz)) return { x: px, z: pz };
    }
    const n = this.nearest(x, z, Math.ceil(r) + 6);
    return n ? this.center(n[0], n[1]) : { x, z };
  }
}
