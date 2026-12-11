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
    this.waterLevel = waterLevel; this._tmp = [];
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.computeCell(i, j);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.computeCost(i, j);
  }

  computeCell(i, j) {
    const world = this.world, cell = this.cell, tmp = this._tmp;
    const x = this.minX + (i + 0.5) * cell, z = this.minZ + (j + 0.5) * cell, k = j * this.nx + i;
    const th = world.heightAt(x, z);
    const g = world.groundHeight(x, z, Math.max(th, this.waterLevel) + 2.2);
    this.h[k] = g;
    let ok = g > this.waterLevel + 0.15;
    if (ok && world.terrain && g - th < 0.05 && world.terrain.slopeAt(x, z) > 0.42) ok = false;
    if (ok) {
      world.query(x - 0.5, z - 0.5, x + 0.5, z + 0.5, tmp);
      for (const c of tmp) {
        if (!c.solid || c.minY > g + 1.7) continue;
        if (!world.insideFoot(c, x, z, 0.42)) continue;
        if (world.topAt(c, x, z) > g + 0.45) { ok = false; break; }
      }
    }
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
  center(i, j) { return { x: this.minX + (i + 0.5) * this.cell, z: this.minZ + (j + 0.5) * this.cell }; }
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
    let prev = null;
    for (let s = 0; s <= n; s++) {
      const t = s / (n || 1), x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      const [i, j] = this.cellOf(x, z);
      if (!this.ok(i, j)) return false;
      const h = this.h[j * this.nx + i];
      if (prev !== null && Math.abs(h - prev) > 0.5) return false;
      prev = h;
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
  findPath(sx, sz, tx, tz, maxIter = 9000) {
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
        if (this.closed[nk] === gen) continue;
        if (this.h[nk] - this.h[k] > 0.5) continue; // zu hohe Stufe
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
