// Statische Kollisionswelt: konvexe Prismen (Grundriss-Polygon x Höhe, Dach optional schräg),
// senkrechte Zylinder und ein Höhenfeld-Terrain. Räumliches Hash-Gitter für schnelle Abfragen.

/** Materialien: cost = Energieverlust beim Durchschlagen in Joule pro cm,
 *  rico = Sinus des kritischen Auftreffwinkels für Querschläger. */
export const MAT = {
  concrete: { cost: 700, rico: 0.30, crit: 18, hard: true, puff: 0xc4beb2, spark: true, sound: 'hard' },
  brick: { cost: 600, rico: 0.26, crit: 15, hard: true, puff: 0xb5674c, spark: false, sound: 'hard' },
  adobe: { cost: 380, rico: 0.18, crit: 10, puff: 0xcfae7c, spark: false, sound: 'hard' },
  stone: { cost: 900, rico: 0.33, crit: 24, hard: true, puff: 0x9d998f, spark: true, sound: 'hard' },
  wood: { cost: 55, rico: 0.12, crit: 7, puff: 0x9b7b4f, spark: false, sound: 'wood' },
  metal: { cost: 520, rico: 0.42, crit: 28, hard: true, steel: true, puff: 0x9aa1a7, spark: true, sound: 'metal' },
  sheet: { cost: 0.9, rico: 0.30, crit: 20, hard: true, steel: true, puff: 0x9aa1a7, spark: true, sound: 'metal' }, // hohle Blechcontainer / Autos
  dirt: { cost: 260, rico: 0.08, crit: 8, soft: true, puff: 0x8a7552, spark: false, sound: 'soft' },   // Sandsäcke, Erdwälle
  ground: { cost: 1e6, rico: 0.10, crit: 9, soft: true, puff: 0x7a6c4e, spark: false, sound: 'soft' },
  sand: { cost: 1e6, rico: 0.07, crit: 6, soft: true, puff: 0xd9c491, spark: false, sound: 'soft' },
  foliage: { cost: 0, rico: 0, puff: 0x4f7a35, spark: false, sound: 'soft' },
  glass: { cost: 4, rico: 0, puff: 0xdff3ff, spark: false, sound: 'glass' },
  flesh: { cost: 0, rico: 0, puff: 0x8a1010, spark: false, sound: 'flesh' },
  water: { cost: 0, rico: 0, crit: 7, puff: 0xdfeef5, spark: false, sound: 'water' },
};

/** Dreiecksliste einer Geometrie für addMesh (Ecke + zwei Kanten je Dreieck). keep(y der drei Ecken) filtert Dreiecke */
export function meshShape(geom, keep = null) {
  const p = geom.attributes.position, ix = geom.index, n = ix ? ix.count : p.count, out = [], min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i += 3) {
    const k = [0, 1, 2].map((j) => (ix ? ix.getX(i + j) : i + j)), v = k.map((q) => [p.getX(q), p.getY(q), p.getZ(q)]);
    if (keep && !keep(v[0][1], v[1][1], v[2][1])) continue;
    out.push(...v[0], v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2], v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]);
    for (const q of v) for (let a = 0; a < 3; a++) { if (q[a] < min[a]) min[a] = q[a]; if (q[a] > max[a]) max[a] = q[a]; }
  }
  const S = { tri: new Float32Array(out), min, max, bvh: null }; if (out.length > 720) baum(S); return S;
}
/** Suchbaum über die Dreiecke großer Formen (ab 80): je Knoten Hüllquader + (Kind | Dreiecksbereich), Dreiecke werden umsortiert */
function baum(S) {
  const T = S.tri, n = T.length / 9, id = new Uint32Array(n), c = new Float32Array(n * 3), B = new Float32Array(n * 6), box = [], kind = [];
  for (let i = 0; i < n; i++) { id[i] = i; for (let a = 0; a < 3; a++) { const p = T[i * 9 + a], q = p + T[i * 9 + 3 + a], r = p + T[i * 9 + 6 + a]; B[i * 6 + a] = Math.min(p, q, r) - 1e-5; B[i * 6 + 3 + a] = Math.max(p, q, r) + 1e-5; c[i * 3 + a] = (p + q + r) / 3; } }
  const rec = (s, e) => {
    const k = kind.length / 2, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; kind.push(0, 0); for (let i = s; i < e; i++) for (let a = 0; a < 3; a++) { const o = id[i] * 6 + a; if (B[o] < b[a]) b[a] = B[o]; if (B[o + 3] > b[a + 3]) b[a + 3] = B[o + 3]; }
    for (let a = 0; a < 6; a++) box[k * 6 + a] = b[a];
    if (e - s <= 8) { kind[k * 2] = -(e - s); kind[k * 2 + 1] = s; return k; }
    let ax = 0; for (let a = 1; a < 3; a++) if (b[a + 3] - b[a] > b[ax + 3] - b[ax]) ax = a;
    id.subarray(s, e).sort((p, q) => c[p * 3 + ax] - c[q * 3 + ax]); const m = (s + e) >> 1; rec(s, m); kind[k * 2] = rec(m, e); return k;
  };
  rec(0, n); const O = new Float32Array(T.length); for (let i = 0; i < n; i++) O.set(T.subarray(id[i] * 9, id[i] * 9 + 9), i * 9);
  S.tri = O; S.bvh = { box: new Float32Array(box), kind: new Int32Array(kind) };
}
const _st = new Int32Array(64), _inv = (m) => { const e = m.elements; return [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10], e[12], e[13], e[14]]; };   // starre Lage: Achsen + Ort

let NEXT_ID = 1;

export class PhysicsWorld {
  constructor(minX, minZ, maxX, maxZ, cellSize = 8) {
    this.minX = minX; this.minZ = minZ; this.maxX = maxX; this.maxZ = maxZ;
    this.cs = cellSize;
    this.nx = Math.ceil((maxX - minX) / cellSize); this.nz = Math.ceil((maxZ - minZ) / cellSize);
    this.cells = Array.from({ length: this.nx * this.nz }, () => []);
    this.colliders = [];
    this.terrain = null; this.groundMat = MAT.ground;
    this.stamp = 1;
    this.hit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, col: null, mat: null, tExit: 0 };
    this._h2 = { t: 0, tExit: 0, nx: 0, ny: 0, nz: 0 };
  }

  heightAt(x, z) { return this.terrain ? this.terrain.heightAt(x, z) : 0; }

  // ---------------------------------------------------------------- Erzeugung
  _insert(c) {
    c.id = NEXT_ID++; c._s = 0;
    this.colliders.push(c);
    const x0 = Math.max(0, Math.floor((c.minX - this.minX) / this.cs)), x1 = Math.min(this.nx - 1, Math.floor((c.maxX - this.minX) / this.cs));
    const z0 = Math.max(0, Math.floor((c.minZ - this.minZ) / this.cs)), z1 = Math.min(this.nz - 1, Math.floor((c.maxZ - this.minZ) / this.cs));
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) this.cells[j * this.nx + i].push(c);
    if (this.melden) this.melden(c);   // indirektes Licht (core/indirekt.js): hier hat sich etwas geändert
    return c;
  }

  /** Konvexes Prisma. pts: [[x,z],...] beliebige Umlaufrichtung. top: Zahl (flach) oder {a,b,c} mit y=a*x+b*z+c.
   *  opts.licht: lässt Licht durch (Lichtplatten im Hallendach); opts.dicke: nur eine Platte dieser Stärke (senkrecht gemessen) unter der Oberseite, darunter ist frei – für Dächer, in deren Dachraum man hineinsieht */
  addPrism(pts, ymin, top, mat = MAT.concrete, opts = {}) {
    // Umlaufrichtung auf CCW (in x/z, y-up gesehen) normieren
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }
    if (area > 0) pts = pts.slice().reverse();
    const n = pts.length, poly = new Float32Array(n * 2), en = new Float32Array(n * 3);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < n; i++) {
      poly[i * 2] = pts[i][0]; poly[i * 2 + 1] = pts[i][1];
      minX = Math.min(minX, pts[i][0]); maxX = Math.max(maxX, pts[i][0]);
      minZ = Math.min(minZ, pts[i][1]); maxZ = Math.max(maxZ, pts[i][1]);
    }
    let cx = 0, cz = 0;
    for (let i = 0; i < n; i++) { cx += poly[i * 2] / n; cz += poly[i * 2 + 1] / n; }
    for (let i = 0; i < n; i++) {
      const ax = poly[i * 2], az = poly[i * 2 + 1], bx = poly[((i + 1) % n) * 2], bz = poly[((i + 1) % n) * 2 + 1];
      let ex = bx - ax, ez = bz - az; const l = Math.hypot(ex, ez) || 1; ex /= l; ez /= l;
      // Außennormale; Vorzeichen per Schwerpunkt (liegt bei konvexen Polygonen immer innen) prüfen
      let nx = -ez, nz = ex;
      if (nx * (cx - ax) + nz * (cz - az) > 0) { nx = -nx; nz = -nz; }
      en[i * 3] = nx; en[i * 3 + 1] = nz; en[i * 3 + 2] = nx * ax + nz * az;
    }
    const t = typeof top === 'number' ? { a: 0, b: 0, c: top } : top;
    let ymax = -Infinity, tief = Infinity; const di = opts.dicke || 0;
    for (let i = 0; i < n; i++) { const y = t.a * poly[i * 2] + t.b * poly[i * 2 + 1] + t.c; ymax = Math.max(ymax, y); tief = Math.min(tief, y); }
    const tl = Math.hypot(t.a, 1, t.b);
    return this._insert({
      type: 0, n, poly, en, ymin, di, ta: t.a, tb: t.b, tc: t.c, tl, flat: t.a === 0 && t.b === 0,
      minX, maxX, minZ, maxZ, minY: di ? Math.max(ymin, tief - di) : ymin, maxY: ymax, mat, licht: !!opts.licht,
      solid: opts.solid !== false, sight: opts.sight !== false, bullet: opts.bullet !== false, tag: opts.tag || null, leaf: !!opts.leaf,
    });
  }

  /** Quader mit Drehung um Y (yaw). y0 = Unterkante. */
  addBox(cx, y0, cz, sx, sy, sz, yaw = 0, mat = MAT.concrete, opts = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = sx / 2, hz = sz / 2;
    const pts = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => [cx + x * c + z * s, cz - x * s + z * c]);
    return this.addPrism(pts, y0, y0 + sy, mat, opts);
  }

  /** Rampe: rechteckiger Grundriss, Oberseite steigt entlang lokaler +z von hLow auf hHigh.
   *  opts.tritt = { n, vor, ab }: sichtbar ist eine Treppe mit n Stufen (vor: Stufe am unteren Ende in Stufenlängen, ab: Tritt gegenüber i/n der Höhe) – die Füße stehen auf den Stufen (fussHoehe), gelaufen wird auf der Rampe */
  addRamp(cx, y0, cz, sx, sz, yaw, hLow, hHigh, mat = MAT.concrete, opts = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw), hx = sx / 2, hz = sz / 2;
    const pts = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z]) => [cx + x * c + z * s, cz - x * s + z * c]);
    // lokale z-Achse in Weltkoordinaten: (s, c)
    const slope = (hHigh - hLow) / sz;
    const a = slope * s, b = slope * c;
    const cc = y0 + (hLow + hHigh) / 2 - a * cx - b * cz;
    const col = this.addPrism(pts, y0, { a, b, c: cc }, mat, opts); if (opts.tritt) { const { n, vor, ab } = opts.tritt; col.tritt = { a: s / sz * n, b: c / sz * n, c: (0.5 - (cx * s + cz * c) / sz) * n + vor, n, y: y0 + ab, h: hHigh / n }; }
    return col;
  }

  addCyl(x, y0, z, r, h, mat = MAT.wood, opts = {}) {
    return this._insert({
      type: 1, x, z, r, ymin: y0, ymax: y0 + h,
      minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, minY: y0, maxY: y0 + h, mat,
      solid: opts.solid !== false, sight: opts.sight !== false, bullet: opts.bullet !== false, tag: opts.tag || null, leaf: !!opts.leaf,
    });
  }

  /** Sichtbare Form als Trefferform (nur Geschosse und Sicht, nicht fürs Laufen). shape = meshShape(geometrie), wird geteilt;
   *  xf = { x, y, z, s, sy, rot }: Lage, Größe und Drehung um Y (ohne xf stehen die Punkte schon in Weltkoordinaten). */
  addMesh(shape, mat = MAT.stone, opts = {}, xf = null) {
    const o = { minX: shape.min[0], minY: shape.min[1], minZ: shape.min[2], maxX: shape.max[0], maxY: shape.max[1], maxZ: shape.max[2] };
    let X = null;
    if (xf && xf.m) {   // beliebige starre Lage (Matrix4 ohne Maßstab), z. B. Autos am Hang
      const e = _inv(xf.m); X = { e }; o.minX = o.minY = o.minZ = Infinity; o.maxX = o.maxY = o.maxZ = -Infinity;
      for (const a of [shape.min[0], shape.max[0]]) for (const b of [shape.min[1], shape.max[1]]) for (const c of [shape.min[2], shape.max[2]]) { const x = e[0] * a + e[3] * b + e[6] * c + e[9], y = e[1] * a + e[4] * b + e[7] * c + e[10], z = e[2] * a + e[5] * b + e[8] * c + e[11]; o.minX = Math.min(o.minX, x); o.maxX = Math.max(o.maxX, x); o.minY = Math.min(o.minY, y); o.maxY = Math.max(o.maxY, y); o.minZ = Math.min(o.minZ, z); o.maxZ = Math.max(o.maxZ, z); }
    } else if (xf) {
      const c = Math.cos(xf.rot || 0), s = Math.sin(xf.rot || 0), k = xf.s ?? 1, ky = xf.sy ?? k; X = { x: xf.x, y: xf.y, z: xf.z, c, s, k, ky };
      o.minX = o.minZ = Infinity; o.maxX = o.maxZ = -Infinity; o.minY = xf.y + shape.min[1] * ky; o.maxY = xf.y + shape.max[1] * ky;
      for (const lx of [shape.min[0], shape.max[0]]) for (const lz of [shape.min[2], shape.max[2]]) { const wx = xf.x + (lx * c + lz * s) * k, wz = xf.z + (-lx * s + lz * c) * k; o.minX = Math.min(o.minX, wx); o.maxX = Math.max(o.maxX, wx); o.minZ = Math.min(o.minZ, wz); o.maxZ = Math.max(o.maxZ, wz); }
    }
    return this._insert({ type: 2, shape, X, ...o, ymin: o.minY, ymax: o.maxY, flat: true, mat, solid: false, sight: !!opts.sight, bullet: opts.bullet !== false, tag: opts.tag || null, leaf: false, genau: opts.tag === 'tree' });   // genau: Trefferform = gezeichnete Fläche (halt.js)
  }

  /** Kollider entfernen (z. B. zerstörtes Objekt) */
  removeCollider(c) {
    if (c.removed) return; if (c.bullet || c.solid) (this.entfernt || (this.entfernt = [])).push(c);   // Flecken darauf prüfen (effects.js)
    c.removed = true; c.solid = c.sight = c.bullet = c.leaf = false;
    const i = this.colliders.indexOf(c); if (i >= 0) this.colliders.splice(i, 1);
    const x0 = Math.max(0, Math.floor((c.minX - this.minX) / this.cs)), x1 = Math.min(this.nx - 1, Math.floor((c.maxX - this.minX) / this.cs));
    const z0 = Math.max(0, Math.floor((c.minZ - this.minZ) / this.cs)), z1 = Math.min(this.nz - 1, Math.floor((c.maxZ - this.minZ) / this.cs));
    for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) { const cell = this.cells[b * this.nx + a], k = cell.indexOf(c); if (k >= 0) cell.splice(k, 1); }
    if (this.melden) this.melden(c);
  }

  // ---------------------------------------------------------------- Abfragen
  topAt(c, x, z) { return c.type === 1 ? c.ymax : c.ta * x + c.tb * z + c.tc; }
  /** Unterseite: bei Platten (dicke) folgt sie der Oberseite */
  untenAt(c, x, z) { return c.di ? Math.max(c.ymin, c.ta * x + c.tb * z + c.tc - c.di) : c.minY; }

  _cellsAABB(x0, z0, x1, z1, fn) {
    const i0 = Math.max(0, Math.floor((x0 - this.minX) / this.cs)), i1 = Math.min(this.nx - 1, Math.floor((x1 - this.minX) / this.cs));
    const j0 = Math.max(0, Math.floor((z0 - this.minZ) / this.cs)), j1 = Math.min(this.nz - 1, Math.floor((z1 - this.minZ) / this.cs));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cell = this.cells[j * this.nx + i];
      for (let k = 0; k < cell.length; k++) { const c = cell[k]; if (c._s !== this.stamp) { c._s = this.stamp; fn(c); } }
    }
  }

  /** Alle Kollider in einem Rechteck (x/z) */
  query(x0, z0, x1, z1, out = []) {
    this.stamp++; out.length = 0;
    this._cellsAABB(x0, z0, x1, z1, (c) => out.push(c));
    return out;
  }

  insideFoot(c, x, z, m = 0) {
    if (c.type === 1) { const dx = x - c.x, dz = z - c.z; return dx * dx + dz * dz <= (c.r + m) * (c.r + m); }
    const en = c.en;
    for (let i = 0; i < c.n; i++) if (en[i * 3] * x + en[i * 3 + 1] * z > en[i * 3 + 2] + m) return false;
    return true;
  }

  /** Höchster begehbarer Boden unter (x,z), der nicht höher als maxY liegt. */
  groundHeight(x, z, maxY, margin = 0.15) {
    let g = this.heightAt(x, z);
    this.stamp++;
    this._cellsAABB(x, z, x, z, (c) => {
      if (!c.solid) return;
      if (!this.insideFoot(c, x, z, margin)) return;
      const t = this.topAt(c, x, z);
      if (t <= maxY && t > g) g = t;
    });
    return g;
  }

  /** Boden unter einem Fuß: wie groundHeight, aber ohne Rand um die Kanten und mit den sichtbaren Stufen von Treppen */
  fussHoehe(x, z, maxY) {
    let g = this.heightAt(x, z);
    this.stamp++;
    this._cellsAABB(x, z, x, z, (c) => {
      if (!c.solid || !this.insideFoot(c, x, z, 0.004)) return;
      let t = this.topAt(c, x, z); const q = c.tritt; if (q) { const i = Math.floor(x * q.a + z * q.b + q.c); if (i < 1) return; t = q.y + Math.min(i, q.n) * q.h; }
      if (t <= maxY && t > g) g = t;
    });
    return g;
  }

  /** Unterkante des niedrigsten Hindernisses über y an (x,z) (für Kopf-Kollision) */
  ceilingAt(x, z, y, r = 0.25) {
    let ceil = Infinity;
    this.stamp++;
    this._cellsAABB(x - r, z - r, x + r, z + r, (c) => {
      if (!c.solid) return; const u = this.untenAt(c, x, z); if (u <= y) return;
      if (u < ceil && this.insideFoot(c, x, z, r * 0.5)) ceil = u;
    });
    return ceil;
  }

  /** Schiebt einen senkrechten Zylinder (Füße bei pos.y) aus allen Hindernissen. Gibt true bei Kontakt zurück. */
  pushOut(pos, r, height, stepH) {
    let hitAny = false;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      this.stamp++;
      this._cellsAABB(pos.x - r, pos.z - r, pos.x + r, pos.z + r, (c) => {
        if (!c.solid) return;
        if (this.untenAt(c, pos.x, pos.z) >= pos.y + height - 0.05) return;
        if (this.topAt(c, pos.x, pos.z) <= pos.y + stepH && c.flat) return;
        if (c.type === 1) {
          if (c.ymax <= pos.y + stepH) return;
          const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), rr = c.r + r;
          if (d < rr) {
            const k = d > 1e-5 ? (rr - d) / d : 0;
            if (d > 1e-5) { pos.x += dx * k; pos.z += dz * k; } else pos.x += rr;
            moved = hitAny = true;
          }
          return;
        }
        if (this._pushPoly(c, pos, r, stepH)) moved = hitAny = true;
      });
      if (!moved) break;
    }
    return hitAny;
  }

  _pushPoly(c, pos, r, stepH) {
    const en = c.en, poly = c.poly, n = c.n;
    let maxS = -Infinity, maxI = 0;
    for (let i = 0; i < n; i++) {
      const s = en[i * 3] * pos.x + en[i * 3 + 1] * pos.z - en[i * 3 + 2];
      if (s > maxS) { maxS = s; maxI = i; }
    }
    if (maxS > r) return false;
    let px, pz, nx, nz, pen;
    if (maxS <= 0) { // Mittelpunkt innen
      nx = en[maxI * 3]; nz = en[maxI * 3 + 1]; pen = r - maxS;
      px = pos.x + nx * pen; pz = pos.z + nz * pen;
    } else {
      // nächster Punkt auf dem Rand
      let best = Infinity, bx = 0, bz = 0;
      for (let i = 0; i < n; i++) {
        const ax = poly[i * 2], az = poly[i * 2 + 1], cx = poly[((i + 1) % n) * 2], cz = poly[((i + 1) % n) * 2 + 1];
        const ex = cx - ax, ez = cz - az, l2 = ex * ex + ez * ez;
        let t = l2 > 0 ? ((pos.x - ax) * ex + (pos.z - az) * ez) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = ax + ex * t, qz = az + ez * t, d2 = (pos.x - qx) ** 2 + (pos.z - qz) ** 2;
        if (d2 < best) { best = d2; bx = qx; bz = qz; }
      }
      const d = Math.sqrt(best);
      if (d >= r) return false;
      // Rampe/Dach am Kontaktpunkt niedrig genug -> begehbar, nicht blockieren
      if (!c.flat && this.topAt(c, bx, bz) <= pos.y + stepH) return false;
      nx = (pos.x - bx) / (d || 1); nz = (pos.z - bz) / (d || 1); pen = r - d;
      px = pos.x + nx * pen; pz = pos.z + nz * pen;
    }
    if (!c.flat && maxS <= 0 && this.topAt(c, pos.x, pos.z) <= pos.y + stepH) return false;
    pos.x = px; pos.z = pz;
    return true;
  }

  // ---------------------------------------------------------------- Strahltests
  /** Strahl gegen einzelnes Prisma/Zylinder. Ergebnis in this._h2, gibt true bei Treffer (tEnter <= maxT). */
  _rayCol(c, ox, oy, oz, dx, dy, dz, maxT) {
    const h = this._h2;
    let tE = -Infinity, tX = Infinity, nx = 0, ny = 0, nz = 0;
    if (c.type === 0) {
      const en = c.en;
      for (let i = 0; i < c.n; i++) {
        const Nx = en[i * 3], Nz = en[i * 3 + 1];
        const num = en[i * 3 + 2] - (Nx * ox + Nz * oz), den = Nx * dx + Nz * dz;
        if (den === 0) { if (num < 0) return false; continue; }
        const t = num / den;
        if (den < 0) { if (t > tE) { tE = t; nx = Nx; ny = 0; nz = Nz; } } else if (t < tX) tX = t;
        if (tE > tX) return false;
      }
      // Boden: -y <= -ymin
      { const num = -c.ymin + oy, den = -dy;
        if (den === 0) { if (num < 0) return false; } else { const t = num / den; if (den < 0) { if (t > tE) { tE = t; nx = 0; ny = -1; nz = 0; } } else if (t < tX) tX = t; } }
      if (c.di) { const num = c.di - c.tc + oy - c.ta * ox - c.tb * oz, den = c.ta * dx - dy + c.tb * dz;   // Unterseite der Platte: y >= a x + b z + c - dicke
        if (den === 0) { if (num < 0) return false; } else { const t = num / den; if (den < 0) { if (t > tE) { tE = t; nx = c.ta / c.tl; ny = -1 / c.tl; nz = c.tb / c.tl; } } else if (t < tX) tX = t; } }
      // Dach: y - a x - b z <= c
      { const Nx = -c.ta, Nz = -c.tb, num = c.tc - (Nx * ox + oy + Nz * oz), den = Nx * dx + dy + Nz * dz;
        if (den === 0) { if (num < 0) return false; } else { const t = num / den; if (den < 0) { if (t > tE) { tE = t; nx = Nx / c.tl; ny = 1 / c.tl; nz = Nz / c.tl; } } else if (t < tX) tX = t; } }
      if (tE > tX) return false;
    } else if (c.type === 2) { return this._rayMesh(c, ox, oy, oz, dx, dy, dz, maxT);
    } else {
      const fx = ox - c.x, fz = oz - c.z, a = dx * dx + dz * dz;
      let s0 = -Infinity, s1 = Infinity;
      if (a < 1e-12) { if (fx * fx + fz * fz > c.r * c.r) return false; }
      else {
        const b = 2 * (fx * dx + fz * dz), cc = fx * fx + fz * fz - c.r * c.r, disc = b * b - 4 * a * cc;
        if (disc < 0) return false;
        const sq = Math.sqrt(disc); s0 = (-b - sq) / (2 * a); s1 = (-b + sq) / (2 * a);
      }
      let y0, y1;
      if (dy !== 0) { y0 = (c.ymin - oy) / dy; y1 = (c.ymax - oy) / dy; if (y0 > y1) { const t = y0; y0 = y1; y1 = t; } }
      else { if (oy < c.ymin || oy > c.ymax) return false; y0 = -Infinity; y1 = Infinity; }
      tE = Math.max(s0, y0); tX = Math.min(s1, y1);
      if (tE > tX) return false;
      if (tE === s0) { const hx = fx + dx * tE, hz = fz + dz * tE, l = Math.hypot(hx, hz) || 1; nx = hx / l; ny = 0; nz = hz / l; }
      else { nx = 0; ny = dy < 0 ? 1 : -1; nz = 0; }
    }
    if (tX < 0 || tE > maxT) return false;
    h.innen = tE < 0;
    if (tE < 0) { tE = 0; nx = -dx; ny = -dy; nz = -dz; } // Start innerhalb
    h.t = tE; h.tExit = tX; h.nx = nx; h.ny = ny; h.nz = nz;
    return true;
  }

  /** Strahl gegen die Dreiecke einer sichtbaren Form: erst Hüllquader, dann Eintritt und nächster Austritt */
  _rayMesh(c, ox, oy, oz, dx, dy, dz, maxT) {
    let a = 0, b = maxT, t0, t1;
    if (dx !== 0) { t0 = (c.minX - ox) / dx; t1 = (c.maxX - ox) / dx; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; } if (t0 > a) a = t0; if (t1 < b) b = t1; } else if (ox < c.minX || ox > c.maxX) return false;
    if (a > b) return false;
    if (dz !== 0) { t0 = (c.minZ - oz) / dz; t1 = (c.maxZ - oz) / dz; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; } if (t0 > a) a = t0; if (t1 < b) b = t1; } else if (oz < c.minZ || oz > c.maxZ) return false;
    if (a > b) return false;
    if (dy !== 0) { t0 = (c.minY - oy) / dy; t1 = (c.maxY - oy) / dy; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; } if (t0 > a) a = t0; if (t1 < b) b = t1; } else if (oy < c.minY || oy > c.maxY) return false;
    if (a > b) return false;
    const X = c.X; let px = ox, py = oy, pz = oz, vx = dx, vy = dy, vz = dz;
    if (X && X.e) { const e = X.e, qx = ox - e[9], qy = oy - e[10], qz = oz - e[11]; px = qx * e[0] + qy * e[1] + qz * e[2]; py = qx * e[3] + qy * e[4] + qz * e[5]; pz = qx * e[6] + qy * e[7] + qz * e[8]; vx = dx * e[0] + dy * e[1] + dz * e[2]; vy = dx * e[3] + dy * e[4] + dz * e[5]; vz = dx * e[6] + dy * e[7] + dz * e[8]; }
    else if (X) { const qx = ox - X.x, qz = oz - X.z; px = (qx * X.c - qz * X.s) / X.k; pz = (qx * X.s + qz * X.c) / X.k; py = (oy - X.y) / X.ky; vx = (dx * X.c - dz * X.s) / X.k; vz = (dx * X.s + dz * X.c) / X.k; vy = dy / X.ky; }
    const T = c.shape.tri, n = T.length; let tE = Infinity, tX = Infinity, hi = -1, back = false;   // T: je Dreieck Ecke, Kante 1, Kante 2
    const V = c.shape.bvh, ix = 1 / vx, iy = 1 / vy, iz = 1 / vz; let sp = 0, von = 0, bis = n; if (V) _st[sp++] = 0;
    while (true) {
    if (V) {   // nächstes Blatt des Suchbaums, dessen Quader der Strahl vor dem bisherigen Austritt trifft
      bis = -1;
      while (sp) {
        const k = _st[--sp], q = k * 6, N = V.box; let lo = 0, up = tX, s0 = (N[q] - px) * ix, s1 = (N[q + 3] - px) * ix; if (s0 > s1) { const w = s0; s0 = s1; s1 = w; } if (s0 > lo) lo = s0; if (s1 < up) up = s1;
        s0 = (N[q + 1] - py) * iy; s1 = (N[q + 4] - py) * iy; if (s0 > s1) { const w = s0; s0 = s1; s1 = w; } if (s0 > lo) lo = s0; if (s1 < up) up = s1;
        s0 = (N[q + 2] - pz) * iz; s1 = (N[q + 5] - pz) * iz; if (s0 > s1) { const w = s0; s0 = s1; s1 = w; } if (s0 > lo) lo = s0; if (s1 < up) up = s1;
        if (lo > up) continue; const a = V.kind[k * 2]; if (a > 0) { _st[sp++] = a; _st[sp++] = k + 1; continue; }
        von = V.kind[k * 2 + 1] * 9; bis = von - a * 9; break;
      }
      if (bis < 0) break;
    }
    for (let i = von; i < bis; i += 9) {
      const e1x = T[i + 3], e1y = T[i + 4], e1z = T[i + 5], e2x = T[i + 6], e2y = T[i + 7], e2z = T[i + 8];
      const hx = vy * e2z - vz * e2y, hy = vz * e2x - vx * e2z, hz = vx * e2y - vy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
      if (det > -1e-12 && det < 1e-12) continue;
      const f = 1 / det, sx = px - T[i], sy = py - T[i + 1], sz = pz - T[i + 2], u = f * (sx * hx + sy * hy + sz * hz);
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (vx * qx + vy * qy + vz * qz);
      if (v < 0 || u + v > 1) continue;
      const t = f * (e2x * qx + e2y * qy + e2z * qz); if (t < 0) continue;
      if (t < tE) { if (tE - t > 1e-5) tX = tE; tE = t; hi = i; back = det < 0; } else if (t < tX && t - tE > 1e-5) tX = t;
    }
    if (!V) break;
    }
    if (hi < 0) return false;
    const h = this._h2;
    if (back) { if (tE > 0.0005) { h.innen = true; h.t = 0; h.tExit = tE; h.nx = -dx; h.ny = -dy; h.nz = -dz; return true; } return false; }   // Start im Körper
    if (tE > maxT) return false;
    const ax = T[hi + 3], ay = T[hi + 4], az = T[hi + 5], bx = T[hi + 6], by = T[hi + 7], bz = T[hi + 8];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    if (X && X.e) { const e = X.e, a = nx, b2 = ny, c2 = nz; nx = e[0] * a + e[3] * b2 + e[6] * c2; ny = e[1] * a + e[4] * b2 + e[7] * c2; nz = e[2] * a + e[5] * b2 + e[8] * c2; }
    else if (X) { nx /= X.k; nz /= X.k; ny /= X.ky; const wx = nx * X.c + nz * X.s; nz = -nx * X.s + nz * X.c; nx = wx; }
    let l = Math.hypot(nx, ny, nz) || 1; if (nx * dx + ny * dy + nz * dz > 0) l = -l;
    h.innen = false; h.t = tE; h.tExit = tX === Infinity ? tE + 0.05 : tX; h.nx = nx / l; h.ny = ny / l; h.nz = nz / l;
    return true;
  }

  /** Terrain-Schnitt per Ray-Marching + Bisektion. Liefert t oder -1. dir muss normiert sein. */
  rayTerrain(ox, oy, oz, dx, dy, dz, maxT) {
    if (!this.terrain) {
      if (dy >= 0 || oy < 0) return oy < 0 ? 0 : -1;
      const t = -oy / dy; return t <= maxT ? t : -1;
    }
    const top = this.terrain.maxH + 0.1;
    if (oy > top && dy >= 0) return -1;
    let t0 = 0;
    if (oy > top) { t0 = (oy - top) / -dy; if (t0 > maxT) return -1; }
    const step = 0.8;
    let prevT = t0, prevD = (oy + dy * t0) - this.heightAt(ox + dx * t0, oz + dz * t0);
    if (prevD < 0) return t0;
    for (let t = t0 + step; ; t += step) {
      const tt = Math.min(t, maxT);
      const y = oy + dy * tt, d = y - this.heightAt(ox + dx * tt, oz + dz * tt);
      if (d < 0) {
        let a = prevT, b = tt;
        for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (oy + dy * m - this.heightAt(ox + dx * m, oz + dz * m) < 0) b = m; else a = m; }
        return b;
      }
      if (tt >= maxT) return -1;
      if (y > top && dy >= 0) return -1;
      prevT = tt; prevD = d;
    }
  }

  /** Nächster Treffer entlang eines Strahls (dir normiert). filter: 'bullet' | 'sight' | 'solid'.
   *  skip: Kollider, die ignoriert werden (Set oder null). Ergebnis ist this.hit (wird wiederverwendet!) oder null. */
  raycast(ox, oy, oz, dx, dy, dz, maxT, filter = 'bullet', skip = null, terrain = true) {
    const hit = this.hit;
    let best = maxT, found = false;
    const h = this._h2;
    this.stamp++;
    const ex = ox + dx * maxT, ez = oz + dz * maxT;
    this._walk(ox, oz, ex, ez, (c) => {
      if (!c[filter]) return;
      if (skip && skip.has(c)) return;
      if (this._rayCol(c, ox, oy, oz, dx, dy, dz, best) && h.t <= best) {
        best = h.t; found = true;
        hit.t = h.t; hit.tExit = h.tExit; hit.nx = h.nx; hit.ny = h.ny; hit.nz = h.nz; hit.col = c; hit.mat = c.mat; hit.innen = h.innen;
      }
    });
    if (terrain) {
      const tt = this.rayTerrain(ox, oy, oz, dx, dy, dz, best);
      if (tt >= 0 && tt <= best) {
        best = tt; found = true; hit.t = tt; hit.tExit = Infinity; hit.innen = false; hit.col = null; hit.mat = this.groundMat;
        const n = this.terrain ? this.terrain.normalAt(ox + dx * tt, oz + dz * tt) : { x: 0, y: 1, z: 0 };
        hit.nx = n.x; hit.ny = n.y; hit.nz = n.z;
      }
    }
    if (!found) return null;
    hit.x = ox + dx * hit.t; hit.y = oy + dy * hit.t; hit.z = oz + dz * hit.t;
    return hit;
  }

  /** Austrittsstelle eines Durchschusses: von (x,y,z) knapp hinter dem Körper c rückwärts auf seine Oberfläche. Ergebnis {x,y,z,nx,ny,nz} oder null, wenn dort keine Fläche ist */
  austritt(c, x, y, z, dx, dy, dz, max = 0.12) {
    const h = this._h2; if (!c || !this._rayCol(c, x, y, z, -dx, -dy, -dz, max) || h.innen) return null;
    return { x: x - dx * h.t, y: y - dy * h.t, z: z - dz * h.t, nx: h.nx, ny: h.ny, nz: h.nz };
  }

  /** Sichtlinie frei? */
  lineClear(ax, ay, az, bx, by, bz, filter = 'sight') {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz);
    if (L < 1e-4) return true;
    return !this.raycast(ax, ay, az, dx / L, dy / L, dz / L, L - 0.05, filter);
  }

  /** Weg frei für den Schall? Rechnet mit eigenem Ergebnis: der Ton fragt oft mitten in einer Trefferrechnung, die this.hit noch braucht */
  schallFrei(ax, ay, az, bx, by, bz) { const h = this.hit; this.hit = this._hitS ||= {}; const f = this.lineClear(ax, ay, az, bx, by, bz, 'bullet'); this.hit = h; return f; }

  /** Gitterzellen entlang eines 2D-Segments (Amanatides & Woo) */
  _walk(x0, z0, x1, z1, fn) {
    const cs = this.cs;
    let cx = Math.floor((x0 - this.minX) / cs), cz = Math.floor((z0 - this.minZ) / cs);
    const ex = Math.floor((x1 - this.minX) / cs), ez = Math.floor((z1 - this.minZ) / cs);
    const dx = x1 - x0, dz = z1 - z0;
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(cs / dx) : Infinity, tdz = dz !== 0 ? Math.abs(cs / dz) : Infinity;
    let tmx = dx !== 0 ? (sx > 0 ? (this.minX + (cx + 1) * cs - x0) : (x0 - (this.minX + cx * cs))) / Math.abs(dx) : Infinity;
    let tmz = dz !== 0 ? (sz > 0 ? (this.minZ + (cz + 1) * cs - z0) : (z0 - (this.minZ + cz * cs))) / Math.abs(dz) : Infinity;
    let n = Math.min(400, Math.abs(ex - cx) + Math.abs(ez - cz) + 1);
    for (; n > 0; n--) {
      if (cx >= 0 && cz >= 0 && cx < this.nx && cz < this.nz) {
        const cell = this.cells[cz * this.nx + cx];
        for (let k = 0; k < cell.length; k++) { const c = cell[k]; if (c._s !== this.stamp) { c._s = this.stamp; fn(c); } }
      }
      if (tmx < tmz) { tmx += tdx; cx += sx; } else { tmz += tdz; cz += sz; }
    }
  }

  /** Schiebt einen Punkt (Kugel mit Radius r) aus Hindernissen und Terrain. Gibt Normale zurück oder null. */
  pushPoint(p, r, out) {
    let hitN = null;
    const g = this.heightAt(p.x, p.z);
    if (p.y < g + r) {
      p.y = g + r; hitN = out; const n = this.terrain ? this.terrain.normalAt(p.x, p.z) : { x: 0, y: 1, z: 0 };
      out.set(n.x, n.y, n.z);
    }
    this.stamp++;
    this._cellsAABB(p.x - r, p.z - r, p.x + r, p.z + r, (c) => {
      if (!c.solid || p.y - r > c.maxY || p.y + r < c.minY) return;
      let best = -Infinity, nx = 0, ny = 0, nz = 0;
      if (c.type === 1) {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
        const sSide = d - c.r, sTop = p.y - c.ymax, sBot = c.ymin - p.y;
        if (sSide > r || sTop > r || sBot > r) return;
        best = sSide; nx = dx / (d || 1); nz = dz / (d || 1); ny = 0;
        if (sTop > best) { best = sTop; nx = 0; ny = 1; nz = 0; }
        if (sBot > best) { best = sBot; nx = 0; ny = -1; nz = 0; }
      } else {
        const en = c.en;
        for (let i = 0; i < c.n; i++) {
          const s = en[i * 3] * p.x + en[i * 3 + 1] * p.z - en[i * 3 + 2];
          if (s > r) return;
          if (s > best) { best = s; nx = en[i * 3]; ny = 0; nz = en[i * 3 + 1]; }
        }
        const sTop = (p.y - this.topAt(c, p.x, p.z)) / c.tl;
        if (sTop > r) return;
        if (sTop > best) { best = sTop; nx = -c.ta / c.tl; ny = 1 / c.tl; nz = -c.tb / c.tl; }
        const sBot = c.ymin - p.y;
        if (sBot > r) return;
        if (sBot > best) { best = sBot; nx = 0; ny = -1; nz = 0; }
      }
      const push = r - best;
      p.x += nx * push; p.y += ny * push; p.z += nz * push;
      hitN = out; out.set(nx, ny, nz);
    });
    return hitN;
  }
}
