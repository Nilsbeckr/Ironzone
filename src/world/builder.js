import * as THREE from 'three';
import { paint, mergeGeoms, boxGeom } from '../core/utils.js';
import { MAT, meshShape } from './physics.js';
import { G } from '../core/context.js';
import { SURF, surfFor, applySurface } from './surface.js';
import { Flora } from './flora.js';
import { weld } from '../core/weld.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const CHUNK = 48;

/** Sandsack: Kissenform (Superellipsoid) mit wenigen Flächen und glatten Normalen – ein Drittel der Dreiecke eines abgerundeten Quaders */
let BAG = null;
function sandbagGeom() {
  if (!BAG) {
    BAG = new THREE.SphereGeometry(1, 14, 8); const p = BAG.attributes.position, f = (v, e) => Math.sign(v) * Math.abs(v) ** e;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z) || 1e-6, rr = f(r, 0.42); p.setXYZ(i, f(x / r, 0.55) * rr * 0.315, f(y, 0.72) * 0.135, f(z / r, 0.55) * rr * 0.215); }
    BAG.computeVertexNormals();
  }
  return BAG.clone();
}

/** vereinfachte Form eines Sandsacks für Treffer (geteilt) */
let BAGS = null;
function bagShape() {
  if (!BAGS) { const g = new THREE.SphereGeometry(1, 10, 6), p = g.attributes.position, f = (v, e) => Math.sign(v) * Math.abs(v) ** e; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z) || 1e-6, rr = f(r, 0.42); p.setXYZ(i, f(x / r, 0.55) * rr * 0.32, 0.125 + f(y, 0.72) * 0.137, f(z / r, 0.55) * rr * 0.218); } BAGS = meshShape(g); g.dispose(); }
  return BAGS;
}

/** Baukasten für Karten: erzeugt die Geometrie der Bauwerke und Gegenstände (pro Bereich zusammengeführt) und ihre Kollider. */
export class Builder {
  constructor(world, terrain, rng) {
    this.world = world; this.terrain = terrain; this.rng = rng;
    this.chunks = new Map();      // schattenwerfend
    this.chunksNS = new Map();    // ohne Schatten (Büsche, Kleinkram)
    this.coverSpots = [];         // Deckungsobjekte für die KI
    this.extra = [];
    this.doorways = [];           // Türen (Mitte, Normale nach außen, halbe Breite) – werden freigehalten
    this.houseRects = []; this.stairs = [];
    this.cars = []; this._car = null;   // Autos: Karosserie je Wagen als eigenes Netz (Explosionen beulen sie ein)
    this.flora = new Flora();      // Bäume und Büsche (eigene Instanzen mit Detailstufen)
    G.doorways = this.doorways;
  }

  /** Liegt ein Kreis (x,z,r) im Durchgangskorridor einer Tür (innen 1,3 m, außen 1,8 m, Türbreite + Spiel)? */
  doorBlocked(x, z, r = 0.5) {
    for (const d of this.doorways) {
      const dx = x - d.x, dz = z - d.z, u = dx * d.nx + dz * d.nz, v = -dx * d.nz + dz * d.nx;
      if (u > -1.3 - r && u < 1.8 + r && Math.abs(v) < d.hw + 0.2 + r) return true;
    }
    return false;
  }
  /** Abschnitte [t0,t1] (0..1) einer Strecke, die eine Tür blockieren würden */
  _blockedSpans(x0, z0, x1, z1, r) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.ceil(L / 0.25)), out = [];
    let s = -1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, b = this.doorBlocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, r);
      if (b && s < 0) s = t; if (!b && s >= 0) { out.push([s, t]); s = -1; }
    }
    if (s >= 0) out.push([s, 1]);
    return out;
  }

  ground(x, z) { return this.terrain.heightAt(x, z); }

  /** Fertig positionierte Geometrie hinzufügen */
  add(geom, color, jitter = 0.035, shadow = true, surf = -1, yaw = 0, flat = false) {
    const g = paint(geom, color, jitter, flat);
    g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(surf), 1));
    g.setAttribute('surfYaw', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(yaw), 1));   // Textur folgt der Drehung des Bauteils
    g.computeBoundingBox();
    const bb = g.boundingBox;
    const key = Math.floor((bb.min.x + bb.max.x) / 2 / CHUNK) + ',' + Math.floor((bb.min.z + bb.max.z) / 2 / CHUNK);
    if (this._car && shadow) { this._car.push(g); return g; }
    const map = shadow ? this.chunks : this.chunksNS;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(g);
    return g;
  }

  _place(g, x, y, z, yaw = 0) {
    if (yaw) g.rotateY(yaw);
    g.translate(x, y, z);
    return g;
  }

  // ---------------------------------------------------------------- Grundformen
  box(x, y, z, sx, sy, sz, yaw, color, mat = MAT.concrete, opts = {}) {
    const bg = boxGeom(sx, sy, sz); if (opts.off) bg.translate(opts.off[0], opts.off[1], opts.off[2] || 0); if (opts.roll) bg.rotateZ(opts.roll);   // off/roll: nur Darstellung (z. B. Mühlenflügel)
    this.add(this._place(bg, x, y, z, yaw), color, opts.jitter ?? 0.035, opts.shadow !== false, opts.surf ?? surfFor(mat, color), yaw);
    if (opts.collide !== false) { const col = this.world.addBox(x, y, z, sx, sy, sz, yaw, mat, opts); if (col) col.surf = opts.surf ?? surfFor(mat, color); return col; }   // surf: Putz oder Ziegel sichtbar (Staubfarbe beim Einschlag)
    return null;
  }

  cyl(x, y, z, r, h, color, segs = 8, mat = MAT.wood, opts = {}) {
    const round = segs >= 6;   // runde Körper fein unterteilt und glatt schattiert, Kantprofile (Masten mit 3–5 Seiten) kantig
    const g = new THREE.CylinderGeometry(opts.rTop ?? r, r, h, round ? Math.max(segs, r > 1 ? 28 : 18) : segs);
    if (opts.lie) g.rotateZ(Math.PI / 2 + (opts.tilt || 0)); else g.translate(0, h / 2, 0);   // lie: liegender Stamm, x/y/z = Mitte
    this._place(g, x, y, z, opts.yaw || 0);
    // Geschosse prüfen die sichtbare Form, wenn ein senkrechter Zylinder sie nicht genau trifft (konisch, kantig, liegend) – auch bei Bauteilen ohne Laufkollision
    const exact = opts.lie || opts.collide === false || !round || (opts.rTop !== undefined && Math.abs(opts.rTop - r) > 0.03);
    if (exact && mat !== MAT.foliage) this.world.addMesh(meshShape(g), mat, { tag: opts.tag, sight: !!opts.lie });
    this.add(g, color, 0.04, opts.shadow !== false, opts.surf ?? surfFor(mat, color), opts.yaw || 0, !round);
    if (opts.collide !== false && !opts.lie) return this.world.addCyl(x, y, z, r, h, mat, exact ? { ...opts, bullet: false } : opts);
    return null;
  }

  /** Lokales Koordinatensystem (für gedrehte Gebäude) */
  frame(cx, cz, yaw, y0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const self = this;
    return {
      y0, yaw,
      p(lx, lz) { return [cx + lx * c + lz * s, cz - lx * s + lz * c]; },
      box(lx, ly, lz, sx, sy, sz, color, mat, opts = {}) {
        const [x, z] = this.p(lx, lz);
        return self.box(x, y0 + ly, z, sx, sy, sz, yaw + (opts.yaw || 0), color, mat, opts);
      },
    };
  }

  // ---------------------------------------------------------------- Natur
  /** Unregelmäßige Silhouette: Eckpunkte zufällig verschieben (bleibt geschlossen, da nicht indiziert verschoben wird per Position-Hash) */
  _jag(g, amt) {
    const p = g.attributes.position, R = this.rng, map = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = Math.round(p.getX(i) * 100) + ',' + Math.round(p.getY(i) * 100) + ',' + Math.round(p.getZ(i) * 100);
      if (!map.has(k)) map.set(k, [(R() - 0.5) * amt, (R() - 0.5) * amt * 0.6, (R() - 0.5) * amt]);
      const d = map.get(k); p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
    }
    g.computeVertexNormals();
    return g;
  }

  tree(x, z, s = 1, kind = 'pine') {
    const y = this.ground(x, z) - 0.15, R = this.rng;
    // Darstellung: Vegetationssystem (world/flora.js); hier nur Kollision und Sichtschutz
    this.flora.add(kind === 'palm' || kind === 'pine' || kind === 'dead' ? kind : 'oak', x, y, z, s, R() * 6.283, null);
    R(); R();   // (Zufallsfolge der Karten stabil halten)
    if (kind === 'pine') {
      const trunkH = 2.2 * s;
      this.world.addCyl(x, y, z, 0.185 * s, trunkH + 1, MAT.wood, { tag: 'tree', bullet: false });
      this.world.addCyl(x, y + trunkH * 0.6, z, 1.6 * s, 5.2 * s, MAT.foliage, { solid: false, bullet: false, leaf: true });
    } else if (kind === 'dead') {   // kahler Baum: nur der Stamm hält auf und verdeckt
      this.world.addCyl(x, y, z, 0.2 * s, 4.2 * s, MAT.wood, { tag: 'tree', bullet: false });
    } else if (kind === 'palm') {
      this.world.addCyl(x, y, z, 0.22 * s, 6 * s, MAT.wood, { tag: 'tree', bullet: false });
    } else {
      const trunkH = 2.6 * s;
      this.world.addCyl(x, y, z, 0.215 * s, trunkH + 0.8, MAT.wood, { tag: 'tree', bullet: false });
      this.world.addCyl(x, y + trunkH, z, 2.2 * s, 3.4 * s, MAT.foliage, { solid: false, bullet: false, leaf: true });
    }
  }

  bush(x, z, s = 1, color = 0x4a7a32) {
    const y = this.ground(x, z);
    // Farbstich relativ zum Standardgrün (trockene Wüstenbüsche gelblicher)
    const c = new THREE.Color(color), ref = new THREE.Color(0x4a7a32);
    const tint = new THREE.Color(Math.min(1.5, c.r / ref.r), Math.min(1.5, c.g / ref.g), Math.min(1.5, c.b / ref.b));
    this.flora.add('bush', x, y - 0.05, z, s, this.rng() * 6.283, tint);
    this.world.addCyl(x, y, z, 0.95 * s, 1.15 * s, MAT.foliage, { solid: false, bullet: false, leaf: true });
  }

  /** Felsbrocken: fein unterteilte, verformte Kugel mit glatten Normalen; die Struktur kommt aus der Felsoberfläche */
  rock(x, z, s = 1, color = 0x8b8780) {
    const y = this.ground(x, z) - 0.25 * s, R = this.rng;
    const g = mergeVertices(new THREE.IcosahedronGeometry(s, 2).deleteAttribute('uv').deleteAttribute('normal'), 1e-3);
    const p = g.attributes.position, o1 = R() * 10, o2 = R() * 10, o3 = R() * 10, fl = 0.55 + R() * 0.3;
    const nz = (a, b, c) => Math.sin(a * 1.7 + o1) * Math.sin(b * 1.9 + o2) * Math.sin(c * 1.5 + o3);
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i) / s, vy = p.getY(i) / s, vz = p.getZ(i) / s;
      let k = 1 + nz(vx, vy, vz) * 0.3 + nz(vx * 2.3 + 2, vy * 2.3, vz * 2.3 + 1) * 0.13 + nz(vx * 5 + 4, vy * 5 + 1, vz * 5) * 0.05;
      // einzelne abgeplattete Seiten (Bruchflächen)
      const cut = vx * 0.6 + vy * 0.3 + vz * 0.74; if (cut > 0.62) k *= 1 - (cut - 0.62) * 0.7;
      p.setXYZ(i, vx * k * s, vy * k * fl * s, vz * k * s);
    }
    g.computeVertexNormals();
    g.rotateY(R() * 6.283);
    g.translate(x, y + 0.5 * s, z);
    this.world.addMesh(meshShape(g), MAT.stone, { sight: true });   // Geschosse und Sicht: die sichtbare Form; der Zylinder ist nur fürs Laufen da
    this.add(g, color, 0.05, true, SURF.rock);
    this.world.addCyl(x, y, z, 0.85 * s, 1.25 * s, MAT.stone, { bullet: false, sight: false });
    this.coverSpots.push({ x, z, r: 0.85 * s, h: 1.25 * s - 0.25 * s });
  }

  // ---------------------------------------------------------------- Bauwerke
  /** Wand zwischen zwei Punkten mit optionalen Öffnungen [{at, w, y0, y1}] */
  wall(x0, z0, x1, z1, y, h, t, color, mat = MAT.brick, openings = []) {
    // Am Hang folgt die Mauer dem Gelände: Abschnitte von etwa 4 m, jeder reicht bis in den Boden (nie schwebend)
    const L = Math.hypot(x1 - x0, z1 - z0), ns = Math.max(2, Math.ceil(L / 0.5)), gs = [];
    for (let i = 0; i <= ns; i++) gs.push(this.ground(x0 + (x1 - x0) * i / ns, z0 + (z1 - z0) * i / ns));
    if (Math.min(...gs) < y + 0.02 && Math.max(...gs) - Math.min(...gs) > 0.12) {
      const n = Math.max(1, Math.round(L / 4)), cuts = [0];
      for (let i = 1; i < n; i++) {
        let c = L * i / n;
        for (const o of openings) if (c > o.at - o.w / 2 - 0.25 && c < o.at + o.w / 2 + 0.25) c = o.at + o.w / 2 + 0.25;
        if (c > cuts[cuts.length - 1] + 1 && c < L - 1) cuts.push(c);
      }
      cuts.push(L);
      for (let k = 0; k < cuts.length - 1; k++) {
        const a = cuts[k], e = cuts[k + 1], i0 = Math.floor(a / L * ns), i1 = Math.ceil(e / L * ns);
        let gmin = Infinity, gmax = -Infinity; for (let i = i0; i <= i1; i++) { gmin = Math.min(gmin, gs[i]); gmax = Math.max(gmax, gs[i]); }
        const base = Math.min(y, gmin - 0.12), ph = h + (gmax - gmin);   // überall mindestens so hoch wie geplant
        const ops = openings.filter((o) => o.at > a && o.at < e).map((o) => ({ ...o, at: o.at - a, y1: o.y1 >= h - 0.01 ? ph + 1 : o.y1 }));
        this._wallSeg(x0 + (x1 - x0) * a / L, z0 + (z1 - z0) * a / L, x0 + (x1 - x0) * e / L, z0 + (z1 - z0) * e / L, base, ph, t, color, mat, ops);
      }
      if (h >= 0.9 && L > 1.5) this.coverSpots.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: L / 2, h, wall: true, yaw: Math.atan2(x1 - x0, z1 - z0) });
      return;
    }
    this._wallSeg(x0, z0, x1, z1, y, h, t, color, mat, openings);
    if (h >= 0.9 && L > 1.5) this.coverSpots.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: L / 2, h, wall: true, yaw: Math.atan2(x1 - x0, z1 - z0) });
  }

  _wallSeg(x0, z0, x1, z1, y, h, t, color, mat, openings) {
    const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
    for (const [a, b] of this._blockedSpans(x0, z0, x1, z1, t / 2 + 0.1)) openings = [...openings.filter((o) => o.at + o.w / 2 < a * L || o.at - o.w / 2 > b * L), { at: (a + b) / 2 * L, w: (b - a) * L + 0.4, y0: 0, y1: h + 1 }];
    const f = this.frame(x0, z0, yaw, y);
    this._wallLocal(f, 0, 0, L, h, t, color, mat, openings, 'z');
  }

  /** Wandstück im lokalen Rahmen. axis 'x': verläuft entlang lokal x bei lz=c; 'z': entlang z bei lx=c */
  _wallLocal(f, c, a0, a1, h, t, color, mat, openings, axis) {
    // Holz, Lehm, Ziegel, Beton: Wand in Paneele (ca. 1,2 × 1,45 m) zerlegt, die einzeln zerstört werden können
    const HP = mat === MAT.wood ? 1.6e4 : mat === MAT.adobe ? 3e4 : mat === MAT.brick ? 6e4 : mat === MAT.concrete ? 2.5e5 : 0;
    const breakable = HP > 0 && G.destruct && f.p && this.breakableWalls !== false;
    const put = (s0, s1, y0, y1) => {
      if (s1 - s0 < 0.02 || y1 - y0 < 0.02) return;
      const m = (s0 + s1) / 2, len = s1 - s0;
      if (!breakable) {
        if (axis === 'x') f.box(m, y0, c, len, y1 - y0, t, color, mat);
        else f.box(c, y0, m, t, y1 - y0, len, color, mat);
        return;
      }
      const n = Math.max(1, Math.round(len / 1.2)), rows = Math.max(1, Math.round((y1 - y0) / 1.45));
      for (let i = 0; i < n; i++) {
        let below = null;
        for (let j = 0; j < rows; j++) {
          const a = s0 + len * i / n, b = s0 + len * (i + 1) / n, ya = y0 + (y1 - y0) * j / rows, yb = y0 + (y1 - y0) * (j + 1) / rows, mid = (a + b) / 2;
          const [lx, lz, sx, sz] = axis === 'x' ? [mid, c, b - a, t] : [c, mid, t, b - a];
          const [wx, wz] = f.p(lx, lz), wy = f.y0 + ya;
          const col = this.world.addBox(wx, wy, wz, sx, yb - ya, sz, f.yaw, mat); if (col) col.surf = surfFor(mat, color);
          const tint = new THREE.Color(color).multiplyScalar(0.93 + this.rng() * 0.1).getHex();
          const o = G.destruct.add('wall', wx, wy, wz, sx, yb - ya, sz, f.yaw, tint, HP * (b - a) * (yb - ya), [col], { mat, hp0: HP * (b - a) * (yb - ya), surf: surfFor(mat, color) });
          if (below) { below.above = o; o.below = below; }
          below = o;
        }
      }
    };
    const ops = openings.slice().sort((p, q) => p.at - q.at);
    const fc = this.frameColor ?? 0xe6e1d6;
    const bar = (sa, sb, ya, yb, depth) => { const m = (sa + sb) / 2, len = sb - sa; if (axis === 'x') f.box(m, ya, c, len, yb - ya, depth, fc, MAT.wood, { collide: false, surf: SURF.planks, jitter: 0.02 }); else f.box(c, ya, m, depth, yb - ya, len, fc, MAT.wood, { collide: false, surf: SURF.planks, jitter: 0.02 }); };
    let cur = a0;
    for (const o of ops) {
      const s0 = a0 + o.at - o.w / 2, s1 = a0 + o.at + o.w / 2;
      put(cur, s0, 0, h);
      put(s0, s1, 0, o.y0);          // Brüstung
      put(s0, s1, o.y1, h);          // Sturz
      if (f.p && o.w < 3 && h > 1.5) { // Fenster-/Türrahmen (beidseitig sichtbar), Fensterbank
        const fd = t + 0.06;
        bar(s0 - 0.065, s0 + 0.01, o.y0, Math.min(h, o.y1 + 0.065), fd); bar(s1 - 0.01, s1 + 0.065, o.y0, Math.min(h, o.y1 + 0.065), fd);
        if (o.y1 + 0.065 < h) bar(s0 - 0.065, s1 + 0.065, o.y1 - 0.01, o.y1 + 0.065, fd);
        if (o.y0 > 0) bar(s0 - 0.11, s1 + 0.11, o.y0 - 0.055, o.y0 + 0.01, t + 0.16);
      }
      if (o.glass && f.p) this.glassPane(f, axis, c, a0 + o.at, o.y0, o.y1, o.w);
      if (o.glass && o.y0 > 0) { // Fensterrahmen (dünn, nur Optik)
        // nichts – offene Fenster sind spielerisch besser
      }
      cur = s1;
    }
    put(cur, a1, 0, h);
  }

  /** Glasscheibe in einer Fensteröffnung (zerspringt bei Treffern) */
  glassPane(f, axis, c, m, y0, y1, w) {
    if (!G.destruct) return;
    const [lx, lz] = axis === 'x' ? [m, c] : [c, m];
    const [wx, wz] = f.p(lx, lz);
    const yaw = f.yaw + (axis === 'x' ? 0 : Math.PI / 2), wy = f.y0 + y0, h = y1 - y0;
    const col = this.world.addBox(wx, wy, wz, w, h, 0.02, yaw, MAT.glass, { solid: false, sight: false });
    G.destruct.add('glass', wx, wy, wz, w - 0.02, h - 0.02, 0.012, yaw, 0xffffff, 1, [col]);
  }

  /** Zerstörbarer Tisch / Kasten aus Holz */
  table(x, y, z, sx, sy, sz, yaw, color = 0x8a6a45) {
    if (this.doorBlocked(x, z, Math.hypot(sx, sz) / 2)) return false;
    const col = this.world.addBox(x, y, z, sx, sy, sz, yaw, MAT.wood);
    const cover = { x, z, r: Math.max(sx, sz) / 2, h: sy };
    this.coverSpots.push(cover);
    if (G.destruct) G.destruct.add('table', x, y, z, sx, sy, sz, yaw, color, 5000 * sx * sy * sz + 1500, [col], { cover });
    else this.add(this._place(boxGeom(sx, sy, sz), x, y, z, yaw), color);
  }

  /** Begehbares Haus mit Tür(en), Fenstern und Dach. */
  house(cx, cz, w, d, yaw, o = {}) {
    const H = o.h ?? 2.9, t = 0.25;
    this.frameColor = o.frame ?? ((o.mat ?? MAT.brick) === MAT.wood ? 0x3e2c1d : (o.mat === MAT.adobe ? 0x6b4a2e : [0xe8e4da, 0x4a3424, 0x2f4f6a][this.rng.int(0, 2)]));
    const wallC = o.color ?? 0xd9cdb4, roofC = o.roof ?? 0x9b4a35, mat = o.mat ?? MAT.brick;
    const win = (at) => ({ at, w: 1.2, y0: 0.95, y1: 2.05, glass: Math.random() < 0.8 });
    const door = (at) => ({ at, w: o.doorW ?? 1.15, y0: 0, y1: o.doorH ?? 2.15 });
    const R = this.rng, dw = o.doorW ?? 1.15;
    const doors = o.doors ?? ['front', 'back'];
    // Türpositionen (Abstand vom Wandanfang); Vorder-/Rücktür nie dort, wo die Innenwand ansetzt
    const doorAt = {};
    for (const side of doors) {
      const len = side === 'front' || side === 'back' ? w : d - 2 * t;
      doorAt[side] = o.doorW ? len / 2 : len * (0.3 + R() * 0.4);
    }
    const doorLocal = (side, out = 0) => {
      const at = doorAt[side];
      return side === 'front' ? [-w / 2 + at, d / 2 + out, 0, 1] : side === 'back' ? [-w / 2 + at, -d / 2 - out, 0, -1]
        : side === 'left' ? [-w / 2 - out, -d / 2 + t + at, -1, 0] : [w / 2 + out, -d / 2 + t + at, 1, 0];
    };
    // Bodenhöhe am Hang: nie unter dem Gelände an Ecken und vor den Türen (sonst Tür im Hang), Fundament bis zum tiefsten Punkt
    const f0 = this.frame(cx, cz, yaw, 0);
    let gMax = this.ground(cx, cz), gMin = gMax;
    for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) { const g = this.ground(...f0.p(lx, lz)); gMax = Math.max(gMax, g - 0.05); gMin = Math.min(gMin, g); }
    for (const side of doors) { const [lx, lz] = doorLocal(side, 1.2); const g = this.ground(...f0.p(lx, lz)); gMax = Math.max(gMax, g - 0.3); gMin = Math.min(gMin, g); }
    const y0 = o.y0 ?? gMax;
    const f = this.frame(cx, cz, yaw, y0);
    const fh = Math.max(0.6, y0 - gMin + 0.35);
    f.box(0, -fh, 0, w + 0.3, fh + 0.12, d + 0.3, o.base ?? 0x8c8577, MAT.concrete);
    // Stufen vor Türen, die über dem Gelände liegen
    for (const side of doors) {
      const [lx, lz, nx, nz] = doorLocal(side, 0.15);
      const drop = y0 + 0.12 - this.ground(...f0.p(lx + nx * 0.9, lz + nz * 0.9));
      if (drop < 0.32) continue;
      const n = Math.ceil(drop / 0.28) - 1, rise = drop / (n + 1), sw = dw + 0.5;
      this.stairs.push({ f, lx, lz, nx, nz, n, rise, sw, fh, color: o.base ?? 0x8c8577, house: this.houseRects.length });
    }
    this.houseRects.push({ cx, cz, yaw, w: w + 0.3, d: d + 0.3 });
    // Innenwand (Häuser > 7 m): Lage so wählen, dass sie keine Vorder-/Rücktür trifft
    let ix = null;
    if (w > 7 && o.inner !== false) {
      const fb = ['front', 'back'].filter((sd) => doorAt[sd] != null).map((sd) => -w / 2 + doorAt[sd]);
      for (const c of [0, -0.18 * w, 0.18 * w, -0.3 * w, 0.3 * w]) if (fb.every((dx) => Math.abs(dx - c) > dw / 2 + 0.55)) { ix = c; break; }
    }
    // Öffnungen je Wand: front (lz=+d/2), back (-d/2), left (-w/2), right (+w/2)
    const mk = (len, side) => {
      const ops = [];
      if (doorAt[side] != null) ops.push(door(doorAt[side]));
      const nWin = Math.floor(len / 3.2);
      for (let i = 0; i < nWin; i++) {
        const at = (i + 0.5) * len / nWin;
        const clearInner = ix == null || side === 'left' || side === 'right' || Math.abs(-w / 2 + at - ix) > 0.9;
        if (ops.every((q) => Math.abs(q.at - at) > q.w / 2 + 1.0) && at > 0.9 && at < len - 0.9 && !o.noWindows && clearInner) ops.push(win(at));
      }
      return ops;
    };
    const yy = 0.12;
    const wallH = H - yy;
    const fx = { box: (lx, ly, lz, sx, sy, sz, c2, m2) => f.box(lx, ly + yy, lz, sx, sy, sz, c2, m2), p: f.p.bind(f), y0: y0 + yy, yaw };
    this._wallLocal(fx, d / 2 - t / 2, -w / 2, w / 2, wallH, t, wallC, mat, mk(w, 'front'), 'x');
    this._wallLocal(fx, -d / 2 + t / 2, -w / 2, w / 2, wallH, t, wallC, mat, mk(w, 'back'), 'x');
    this._wallLocal(fx, -w / 2 + t / 2, -d / 2 + t, d / 2 - t, wallH, t, wallC, mat, mk(d - 2 * t, 'left'), 'z');
    this._wallLocal(fx, w / 2 - t / 2, -d / 2 + t, d / 2 - t, wallH, t, wallC, mat, mk(d - 2 * t, 'right'), 'z');
    if (ix != null) this._wallLocal(fx, ix, -d / 2 + t, d / 2 - t, wallH, 0.18, o.inner ?? 0xcfc4ad, mat, [door((d - 2 * t) * 0.5)], 'z');
    // Türen registrieren (Weltposition + Normale nach außen), damit nichts davor gebaut wird
    for (const side of doors) {
      const [lx, lz, nx, nz] = doorLocal(side, 0);
      const [wx, wz] = f.p(lx, lz), [px, pz] = f.p(lx + nx, lz + nz);
      this.doorways.push({ x: wx, z: wz, nx: px - wx, nz: pz - wz, hw: dw / 2, y: y0 + yy, h: o.doorH ?? 2.15 });
    }
    // Boden (dünn, nur Optik – Kollision über Fundament)
    // Dach
    if (o.flat) {
      f.box(0, H, 0, w + 0.4, 0.3, d + 0.4, o.roof ?? 0xb7a88e, MAT.concrete);
      // Brüstung
      f.box(0, H + 0.3, d / 2 + 0.1, w + 0.4, 0.5, 0.2, wallC, mat);
      f.box(0, H + 0.3, -d / 2 - 0.1, w + 0.4, 0.5, 0.2, wallC, mat);
      f.box(-w / 2 - 0.1, H + 0.3, 0, 0.2, 0.5, d, wallC, mat);
      f.box(w / 2 + 0.1, H + 0.3, 0, 0.2, 0.5, d, wallC, mat);
    } else {
      f.box(0, H, 0, w + 0.2, 0.15, d + 0.2, 0x6d5a45, MAT.wood, { jitter: 0.02 });
      const ridge = o.ridge ?? Math.min(w, d) * 0.38;
      const alongZ = d >= w;
      const span = alongZ ? w : d, len = (alongZ ? d : w) + 0.7;
      const g = new THREE.CylinderGeometry(1, 1, len, 3);
      g.rotateX(-Math.PI / 2);
      g.scale((span + 0.8) / 1.732, ridge / 1.5, 1);
      g.translate(0, 0.5 * ridge / 1.5, 0);
      if (!alongZ) g.rotateY(Math.PI / 2);
      const [wx, wz] = f.p(0, 0);
      g.rotateY(yaw); g.translate(wx, y0 + H + 0.15, wz);
      this.add(g, roofC, 0.03, true, SURF.roof, yaw + (alongZ ? Math.PI / 2 : 0), true);
      // Schornstein
      if (!o.noChimney && this.rng() < 0.8) {
        const sx2 = (alongZ ? 0 : (this.rng() < 0.5 ? -1 : 1) * span * 0.18), sz2 = (alongZ ? (this.rng() < 0.5 ? -1 : 1) * len * 0.22 : 0);
        const lx2 = alongZ ? span * 0.12 : (this.rng() < 0.5 ? -1 : 1) * (w * 0.25), lz2 = alongZ ? (this.rng() < 0.5 ? -1 : 1) * (d * 0.25) : span * 0.12;
        void sx2; void sz2;
        f.box(lx2, H, lz2, 0.55, ridge + 0.75, 0.55, 0x8a4f3c, MAT.brick, { collide: false, surf: SURF.brick });
        f.box(lx2, H + ridge + 0.75, lz2, 0.7, 0.09, 0.7, 0x5c5752, MAT.concrete, { collide: false });
      }
      // Dachkollision: zwei Rampen
      const yy0 = y0 + H + 0.15, hs = (span + 0.8) / 2;
      for (const side of [-1, 1]) {
        let rx, rz, ry;
        if (alongZ) { [rx, rz] = f.p(side * hs / 2, 0); ry = yaw + (side < 0 ? Math.PI / 2 : -Math.PI / 2); }
        else { [rx, rz] = f.p(0, side * hs / 2); ry = yaw + (side < 0 ? 0 : Math.PI); }
        this.world.addRamp(rx, yy0, rz, len, hs, ry, 0, ridge, MAT.wood);
      }
    }
    this.coverSpots.push({ x: cx, z: cz, r: Math.max(w, d) / 2, h: H, building: true, w, d, yaw });
    this.frameColor = null;
    return { y0, H };
  }

  sandbags(x, z, len, yaw, h = 1.0) {
    { const c = Math.cos(yaw), sn = Math.sin(yaw); if (this._blockedSpans(x - c * len / 2, z + sn * len / 2, x + c * len / 2, z - sn * len / 2, 0.3).length) return false; }
    const y = this.ground(x, z) - 0.05;
    const rows = Math.round(h / 0.25);
    const f = this.frame(x, z, yaw, y);
    for (let r = 0; r < rows; r++) {
      const n = Math.max(1, Math.round(len / 0.62));
      for (let i = 0; i < n; i++) {
        const lx = -len / 2 + (i + 0.5 + (r % 2) * 0.5) * (len / n);
        if (lx > len / 2) continue;
        const [wx, wz] = f.p(lx, 0);
        // prall gefüllter Sack: abgerundeter Quader, leicht durchhängend und unregelmäßig
        const g = sandbagGeom(); g.translate(0, 0.125, 0);
        const sy = 0.9 + this.rng() * 0.2, by = yaw + (this.rng() - 0.5) * 0.16;
        g.scale(0.95 + this.rng() * 0.1, sy, 0.95 + this.rng() * 0.1);
        this.world.addMesh(bagShape(), MAT.dirt, { tag: 'sandbag' }, { x: wx, y: y + r * 0.25, z: wz, rot: by });
        this.add(this._place(g, wx, y + r * 0.25, wz, by), 0x9c8c64, 0.07, true, SURF.cloth, by);
      }
    }
    this.world.addBox(x, y, z, len, rows * 0.25, 0.45, yaw, MAT.dirt, { tag: 'sandbag', bullet: false });
    this.coverSpots.push({ x, z, r: len / 2, h: rows * 0.25, wall: true, yaw });
  }

  container(x, z, yaw, color, stack = 1, y0) {
    if (this.doorBlocked(x, z, 3.1)) return false;
    const base = y0 ?? this.ground(x, z) - 0.05;
    for (let s = 0; s < stack; s++) {
      const y = base + s * 2.6;
      const f = this.frame(x, z, yaw, y);
      f.box(0, 0, 0, 2.44, 2.59, 6.06, color, MAT.sheet, { jitter: 0.02 });
      // Rippen (nur Optik)
      for (let i = -5; i <= 5; i += 2) {
        f.box(1.24, 0.15, i * 0.5, 0.06, 2.3, 0.18, color, MAT.sheet, { collide: false, jitter: 0 });
        f.box(-1.24, 0.15, i * 0.5, 0.06, 2.3, 0.18, color, MAT.sheet, { collide: false, jitter: 0 });
      }
      f.box(0, 0.1, 3.05, 2.3, 2.4, 0.06, 0x3a3a3a, MAT.sheet, { collide: false });
    }
    this.coverSpots.push({ x, z, r: 3, h: 2.6 * stack, wall: true, yaw: yaw });
  }

  /** Holzkiste – zerstörbar (zerbricht nach genug Treffern/Explosion in Bretter) */
  crate(x, z, s = 1.1, yaw = 0, y0) {
    if (this.doorBlocked(x, z, s * 0.72)) return false;
    const y = y0 ?? this.ground(x, z) - 0.03;
    const cover = { x, z, r: s / 2, h: s };
    this.coverSpots.push(cover);
    if (G.destruct) {
      const col = this.world.addBox(x, y, z, s, s, s, yaw, MAT.wood);
      G.destruct.add('crate', x, y, z, s, s, s, yaw, this.rng.pick([0x9c7a48, 0x8f6f40, 0xa88552]), 9000 * s * s * s, [col], { cover });
      return;
    }
    this.box(x, y, z, s, s, s, yaw, 0x9c7a48, MAT.wood);
  }

  barrel(x, z, color = 0x3d6a8a) {
    if (this.doorBlocked(x, z, 0.32)) return false;
    const y = this.ground(x, z) - 0.02;
    this.cyl(x, y, z, 0.3, 0.9, color, 9, MAT.metal, { tag: 'barrel', surf: -1 });
  }

  car(x, z, yaw, color = 0x8a2f2f) {
    if (this.doorBlocked(x, z, 2.3)) return false;
    const f = this.frame(x, z, yaw, 0);
    // Auf dem Gelände abstellen: Neigung aus den vier Radaufstandspunkten (Radstand 2,70 m, Spur 1,51 m); zu steile Stellen bleiben frei
    const hw4 = [[0.755, 1.37], [-0.755, 1.37], [0.755, -1.33], [-0.755, -1.33]].map(([lx, lz]) => this.ground(...f.p(lx, lz)));
    const sp = (hw4[0] + hw4[1] - hw4[2] - hw4[3]) / 2 / 2.7, sr = (hw4[0] + hw4[2] - hw4[1] - hw4[3]) / 2 / 1.51;
    if (Math.abs(sp) > 0.24 || Math.abs(sr) > 0.18) return false;
    const y = (hw4[0] + hw4[1] + hw4[2] + hw4[3]) / 4 - 0.02;   // Reifen federn ein wenig ein
    const qW = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan(sp), 0, Math.atan(sr))));
    const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), qW, new THREE.Vector3(1, 1, 1)), _v = new THREE.Vector3();
    const W = (lx, ly, lz) => _v.set(lx, ly, lz).applyMatrix4(M);
    this._car = []; this.cars.push({ list: this._car, x, y: y + 0.72, z, yaw });
    // Laufkollision: Unterbau (vorn/hinten getrennt, folgt der Neigung) und Kabine als Quader; Geschosse treffen die geformten Teile
    for (const lz of [1.11, -1.11]) { const p = W(0, 0.22, lz); this.world.addBox(p.x, p.y - 0.03, p.z, 1.76, 0.71, 2.22, yaw, MAT.sheet, { tag: 'car', bullet: false }); }
    { const p = W(0, 0.9, -0.42); this.world.addBox(p.x, p.y, p.z, 1.5, 0.52, 2.0, yaw, MAT.sheet, { tag: 'car', bullet: false }); }
    const place = (g) => g.applyMatrix4(M);
    const lb = (lx, ly, lz, sx, sy, sz, col, surf = -1, jit = 0.01) => this.add(place(boxGeom(sx, sy, sz).translate(lx, ly, lz)), col, jit, true, surf, yaw);   // Anbauteil ohne Kollision
    const hit = (g) => { this.world.addMesh(meshShape(g), MAT.sheet, { tag: 'car' }); return g; };
    const prof = (pts, width, bevel, warp = null) => {   // Seitenprofil (z, y) über die Breite (x) gezogen
      const sh = new THREE.Shape(); pts.forEach(([pz, py], i) => (i ? sh.lineTo(pz, py) : sh.moveTo(pz, py))); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 });
      g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2);
      if (warp) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * warp(p.getY(i))); g.computeVertexNormals(); }
      return place(g);
    };
    const bar = (a, b, w, t, col, surf = SURF.paint) => {   // schmale Leiste von a nach b (lokal: x rechts, y hoch, z vorn)
      const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(), g = new THREE.BoxGeometry(w, L, t);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize())); g.translate(A.x + (b[0] - a[0]) / 2, A.y + (b[1] - a[1]) / 2, A.z + (b[2] - a[2]) / 2);
      this.add(place(g), col, 0.01, true, surf, yaw);
    };
    const taper = (py) => 1 - 0.15 * Math.max(0, Math.min(1, (py - 0.9) / 0.52));   // Fensterpartie neigt sich nach innen (Dach schmaler als Schulter)
    const hw = (py) => 0.8 * taper(py);
    // Unterbau: flache Front mit Haube, Gürtellinie, Kofferraum; Radausschnitte (Radstand 2,70 m)
    const R = 0.46, WY = 0.33, arch = (cz) => { const o = [[cz - R, 0.26]]; for (let k = 0; k <= 10; k++) { const t = Math.PI * (1 - k / 10); o.push([cz + R * Math.cos(t), WY + R * Math.sin(t)]); } o.push([cz + R, 0.26]); return o; };
    hit(this.add(prof([[2.2, 0.26], [2.245, 0.42], [2.225, 0.6], [2.13, 0.72], [1.6, 0.8], [0.86, 0.875], [-1.3, 0.9], [-1.52, 0.905], [-2.06, 0.885], [-2.2, 0.8], [-2.245, 0.56], [-2.2, 0.26], ...arch(-1.33), ...arch(1.37)], 1.76, 0.06), color, 0.02, true, SURF.paint, yaw));
    // Innenraum (durch die Scheiben sichtbar, nach dem Einschießen offen): Verkleidung, Armaturenbrett, Lenkrad, Sitze, Hutablage, Himmel
    const ib = (lx, ly, lz, sx, sy, sz, col, rx = 0, surf = -1) => { const g = new THREE.BoxGeometry(sx, sy, sz); if (rx) g.rotateX(rx); g.translate(lx, ly, lz); this.add(place(g), col, 0.012, false, surf, yaw); };
    const SEAT = 0x2b2b2e, TRIM = 0x1c1d1f;
    ib(0, 0.944, -0.32, 1.58, 0.02, 2.36, 0x202123, 0.0106);                  // Verkleidung/Boden auf der Brüstung (deckt die Karosserieoberkante ab)
    ib(0, 0.985, 0.56, 1.44, 0.07, 0.28, TRIM);                                  // Armaturenbrett
    ib(-0.37, 1.04, 0.55, 0.34, 0.05, 0.14, 0x141517);                          // Hutze über den Instrumenten
    ib(0, 0.975, 0.2, 0.2, 0.08, 0.56, TRIM);                                   // Mittelkonsole
    { const wh = new THREE.TorusGeometry(0.18, 0.016, 6, 22); wh.rotateX(0.433); wh.translate(-0.37, 1.09, 0.36); this.add(place(wh), 0x131313, 0.01, false, -1, yaw);
      const hub = new THREE.CylinderGeometry(0.055, 0.06, 0.05, 12); hub.rotateX(Math.PI / 2 + 0.433); hub.translate(-0.37, 1.09, 0.37); this.add(place(hub), 0x18191a, 0.01, false, -1, yaw);
      const col = new THREE.CylinderGeometry(0.03, 0.035, 0.2, 8); col.rotateX(Math.PI / 2 + 0.433); col.translate(-0.37, 1.05, 0.46); this.add(place(col), 0x18191a, 0.01, false, -1, yaw); }   // Lenkrad links (Linkslenker)
    for (const sx of [-0.37, 0.37]) {
      ib(sx, 0.975, -0.28, 0.5, 0.05, 0.48, SEAT, 0, SURF.cloth);               // Vordersitz: Sitzfläche, Lehne, Kopfstütze
      ib(sx, 1.11, -0.557, 0.5, 0.3, 0.11, SEAT, -0.25, SURF.cloth);
      ib(sx, 1.31, -0.61, 0.26, 0.13, 0.09, SEAT, -0.25, SURF.cloth);
    }
    ib(0, 0.972, -0.9, 1.36, 0.045, 0.4, SEAT, 0, SURF.cloth); ib(0, 1.1, -1.138, 1.36, 0.24, 0.11, SEAT, -0.15, SURF.cloth);   // Rückbank
    ib(0, 0.97, -1.33, 1.3, 0.016, 0.26, 0x1e1f21);                             // Hutablage
    ib(0, 1.392, -0.45, 1.3, 0.01, 0.95, 0x7a766f, 0, SURF.cloth);             // Dachhimmel
    ib(0, 1.33, 0.13, 0.22, 0.055, 0.025, 0x111111);                            // Innenspiegel
    this.add(prof([[0.06, 1.39], [-0.03, 1.452], [-0.5, 1.476], [-0.95, 1.452], [-1.04, 1.39], [-0.5, 1.425]], 1.66, 0.025, taper), color, 0.02, true, SURF.paint, yaw);
    for (const sx of [-1, 1]) {
      bar([sx * (hw(0.88) - 0.02), 0.87 + 0.854 * 0.05, 0.86 + 0.52 * 0.05], [sx * (hw(1.37) - 0.02), 1.375 + 0.854 * 0.05, 0.03 + 0.52 * 0.05], 0.07, 0.05, color);            // A-Säule
      bar([sx * (hw(0.9) + 0.004), 0.9, -0.45], [sx * (hw(1.4) + 0.004), 1.405, -0.45], 0.03, 0.08, 0x111417);         // B-Säule (schwarz)
      bar([sx * (hw(0.9) - 0.03), 0.9 + 0.72 * 0.04, -1.47 - 0.69 * 0.04], [sx * (hw(1.37) - 0.03), 1.375 + 0.72 * 0.04, -0.98 - 0.69 * 0.04], 0.08, 0.16, color);             // C-Säule
      bar([sx * (hw(0.905) + 0.004), 0.905, 0.84], [sx * (hw(0.905) + 0.004), 0.905, -1.46], 0.012, 0.018, 0xb4b8bc, SURF.steel);   // Fensterleiste
    }
    // Scheiben in Fensterform. Frontscheibe: Verbundglas (Sternbruch, bleibt drin); Seiten- und Heckscheibe: Einscheiben-Sicherheitsglas (zerfällt in Krümel).
    // Kanten liegen unter Säulen, Dach und Brüstung. Front- und Heckscheibe mit schwarzem Siebdruckrand, der nach innen in Punkten ausläuft.
    const roofB = (lz) => (lz > -0.5 ? 1.39 + (0.06 - lz) / 0.56 * 0.035 : 1.425 - (-0.5 - lz) / 0.54 * 0.035) + 0.012;
    const TINT = [0.03, 0.05, 0.046, 0.26], FRIT = [0.016, 0.017, 0.019, 0.97], mid = W(0, 1.1, -0.4).clone();
    const chamfer = (pts, d) => { const o = []; for (let i = 0; i < pts.length; i++) { const a = new THREE.Vector3(...pts[i]), p = new THREE.Vector3(...pts[(i + pts.length - 1) % pts.length]), q = new THREE.Vector3(...pts[(i + 1) % pts.length]); o.push(a.clone().addScaledVector(p.sub(a).normalize(), d).toArray(), a.clone().addScaledVector(q.sub(a).normalize(), d).toArray()); } return o; };
    const pane = (pts, tempered, frit = 0) => {
      const V = pts.map((q) => W(...q).clone()), cen = V.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(V.length);
      const nrm = new THREE.Vector3().subVectors(V[1], V[0]).cross(new THREE.Vector3().subVectors(V[2], V[0])).normalize(); if (nrm.dot(new THREE.Vector3().subVectors(cen, mid)) < 0) nrm.negate();
      const P = [], C = [], tri = (a, b, c, ca, cb, cc) => { P.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); C.push(...ca, ...cb, ...cc); };
      const inset = (k) => V.map((v) => v.clone().addScaledVector(new THREE.Vector3().subVectors(cen, v).normalize(), k));
      const I1 = frit ? inset(frit) : V, I2 = frit ? inset(frit + 0.035) : V, FADE = [0.02, 0.025, 0.026, 0.6];
      for (let i = 1; i < I2.length - 1; i++) tri(I2[0], I2[i], I2[i + 1], TINT, TINT, TINT);
      if (frit) for (let i = 0; i < V.length; i++) { const j = (i + 1) % V.length; tri(V[i], V[j], I1[j], FRIT, FRIT, FRIT); tri(V[i], I1[j], I1[i], FRIT, FRIT, FRIT); tri(I1[i], I1[j], I2[j], FADE, FADE, TINT); tri(I1[i], I2[j], I2[i], FADE, TINT, TINT); }
      if (!G.destruct) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); this.add(g, 0x24313b, 0.004, false, SURF.paint, yaw); return; }
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
      rg.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).map((_, i) => nrm.getComponent(i % 3)), 3));
      const pr = [], off = (v, k) => [v.x + nrm.x * k, v.y + nrm.y * k, v.z + nrm.z * k];   // Trefferform: dünnes Prisma (3 mm stark)
      for (let i = 1; i < V.length - 1; i++) for (const k of [0.003, -0.003]) pr.push(...off(V[0], k), ...off(V[i], k), ...off(V[i + 1], k));
      for (let i = 0; i < V.length; i++) { const a = V[i], b = V[(i + 1) % V.length]; pr.push(...off(a, 0.003), ...off(a, -0.003), ...off(b, -0.003), ...off(a, 0.003), ...off(b, -0.003), ...off(b, 0.003)); }
      const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pr, 3));
      const col = this.world.addMesh(meshShape(cg), MAT.glass, { sight: false });
      G.destruct.add('carglass', cen.x, cen.y, cen.z, 0, 0, 0, yaw, 0xffffff, 1, [col], { tempered, poly: V, normal: nrm, center: cen, geo: rg });
    };
    const xw = (py) => hw(py) - 0.035, xr = (py) => hw(py) - 0.05;
    pane(chamfer([[-xw(0.875), 0.875, 0.962], [xw(0.875), 0.875, 0.962], [xw(1.413), 1.413, 0.077], [-xw(1.413), 1.413, 0.077]], 0.05), false, 0.055);   // Frontscheibe
    pane(chamfer([[xr(0.892), 0.892, -1.568], [-xr(0.892), 0.892, -1.568], [-xr(1.404), 1.404, -1.034], [xr(1.404), 1.404, -1.034]], 0.045), true, 0.05);   // Heckscheibe
    const zA = (py) => 0.886 - 1.642 * (py - 0.913) - 0.023, zC = (py) => -1.4976 + 1.0316 * (py - 0.9288) + 0.072;   // Glaskante unter A- bzw. C-Säule
    let yA = 1.4, yC = 1.4; for (let k = 0; k < 6; k++) { yA = roofB(zA(yA)); yC = roofB(zC(yC)); }
    for (const sx of [-1, 1]) {
      const X = (py) => sx * (hw(py) - 0.006), sp = (zy) => zy.map(([lz, py]) => [X(py), py, lz]);
      pane(sp([[zA(0.88), 0.88], [zA(yA), yA], [-0.2, roofB(-0.2)], [-0.44, roofB(-0.44)], [-0.44, 0.88]]), true);    // vordere Seitenscheibe
      pane(sp([[-0.46, 0.88], [-0.46, roofB(-0.46)], [-0.72, roofB(-0.72)], [zC(yC), yC], [zC(0.88), 0.88]]), true);   // hintere Seitenscheibe
    }
    // Räder: Reifen mit gerundeter Flanke, Stahlfelge mit Löchern und Nabe, dunkle Radhausschale (starr: gehören nicht zum verformbaren Blech)
    const carList = this._car; this._car = null;
    for (const [lx, lz] of [[0.755, 1.37], [-0.755, 1.37], [0.755, -1.33], [-0.755, -1.33]]) {
      const s = Math.sign(lx), at = (g, ox = 0) => { g.translate(lx + ox, WY, lz); return place(g); };
      const tyre = new THREE.TorusGeometry(0.268, 0.066, 8, 24); tyre.scale(1, 1, 1.55); tyre.rotateY(Math.PI / 2); at(tyre);
      hit(this.add(tyre, 0x171717, 0.015, true, -1, yaw));
      const rim = new THREE.CylinderGeometry(0.205, 0.205, 0.17, 18); rim.rotateZ(Math.PI / 2); this.add(at(rim), 0x8e9297, 0.01, false, SURF.steel, yaw);   // Schatten wirft der Reifen
      const dish = new THREE.CylinderGeometry(0.11, 0.13, 0.03, 18); dish.rotateZ(-s * Math.PI / 2); this.add(at(dish, s * 0.095), 0x9da1a6, 0.01, false, SURF.steel, yaw);
      const cap = new THREE.CylinderGeometry(0.045, 0.05, 0.03, 12); cap.rotateZ(-s * Math.PI / 2); this.add(at(cap, s * 0.115), 0x6e7277, 0.01, false, SURF.steel, yaw);
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, h = new THREE.CylinderGeometry(0.026, 0.026, 0.012, 8); h.rotateZ(Math.PI / 2); h.translate(0, Math.sin(a) * 0.165, Math.cos(a) * 0.165); this.add(at(h, s * 0.083), 0x15171a, 0, false, -1, yaw); }
      const sh = new THREE.Shape(); sh.moveTo(R - 0.064, 0); sh.absarc(0, 0, R - 0.064, 0, Math.PI, false); sh.lineTo(-R + 0.085, 0); sh.absarc(0, 0, R - 0.085, Math.PI, 0, true); sh.closePath();
      const well = new THREE.ExtrudeGeometry(sh, { depth: 0.36, bevelEnabled: false, curveSegments: 10 }); well.translate(0, 0, -0.18); well.rotateY(-Math.PI / 2); well.translate(lx * 0.93, WY, lz); this.add(place(well), 0x0e0e0e, 0, false, -1, yaw);
    }
    this._car = carList;
    lb(0, 0.15, -0.0, 1.5, 0.11, 3.9, 0x121314);                                                                         // Unterboden
    // Stoßfänger (Kunststoff), Grill, Leuchten, Kennzeichen, Spiegel, Griffe, Fugen, Zierleisten
    hit(this.add(prof([[2.1, 0.2], [2.27, 0.23], [2.305, 0.33], [2.28, 0.445], [2.1, 0.47]], 1.84, 0.035), 0x2a2c2f, 0.01, true, SURF.paint, yaw));
    hit(this.add(prof([[-2.1, 0.2], [-2.27, 0.23], [-2.305, 0.33], [-2.28, 0.445], [-2.1, 0.47]], 1.84, 0.035), 0x2a2c2f, 0.01, true, SURF.paint, yaw));
    lb(0, 0.49, 2.255, 0.8, 0.17, 0.1, 0x131416);                                                                        // Kühlergrill
    for (const gy of [0.485, 0.655]) lb(0, gy, 2.29, 0.82, 0.016, 0.05, 0xc3c7cb, SURF.steel, 0);
    lb(0, 0.565, 2.295, 0.78, 0.01, 0.03, 0x8d9196, SURF.steel, 0);
    for (const sx of [-1, 1]) {
      lb(sx * 0.6, 0.545, 2.255, 0.38, 0.13, 0.1, 0xdedbd0);                                                             // Scheinwerfer
      lb(sx * 0.62, 0.565, 2.3, 0.15, 0.085, 0.03, 0xfaf8ef, SURF.steel, 0);
      lb(sx * 0.835, 0.55, 2.235, 0.1, 0.11, 0.1, 0xd4861f);                                                               // Blinker
      lb(sx * 0.6, 0.6, -2.265, 0.44, 0.15, 0.1, 0x8f130e);                                                               // Rückleuchten
      lb(sx * 0.86, 0.6, -2.25, 0.09, 0.15, 0.1, 0xc9761a);
      lb(sx * 0.42, 0.62, -2.275, 0.07, 0.11, 0.08, 0xe9e9e4);                                                            // Rückfahrlicht
      lb(sx * 0.9, 0.93, 0.7, 0.07, 0.03, 0.04, 0x141414); lb(sx * 0.975, 0.92, 0.69, 0.09, 0.11, 0.065, color);   // Spiegel
      for (const hz of [0.22, -0.7]) lb(sx * 0.882, 0.8, hz, 0.014, 0.026, 0.13, 0xbfc3c7, SURF.steel, 0);                           // Türgriffe
      for (const sz of [0.66, -0.44, -1.27]) lb(sx * 0.881, 0.3, sz, 0.006, 0.6, 0.012, 0x101010);                     // Türfugen
      lb(sx * 0.884, 0.47, -0.3, 0.012, 0.045, 2.5, 0x1b1c1e);                                                            // Schutzleiste
      lb(sx * 0.3, 0.88, 0.8, 0.5, 0.012, 0.02, 0x0f0f0f);                                                                // Wischer
    }
    lb(0, 0.27, 2.345, 0.52, 0.12, 0.015, 0xeeeeee); lb(0, 0.47, -2.305, 0.52, 0.12, 0.015, 0xeeeeee);   // Kennzeichen
    { const ex = new THREE.CylinderGeometry(0.03, 0.03, 0.16, 10); ex.rotateX(Math.PI / 2); ex.translate(-0.48, 0.17, -2.3); this.add(place(ex), 0x4d4f52, 0, true, SURF.steel, yaw); }   // Auspuff
    this._car = null;
    this.coverSpots.push({ x, z, r: 2, h: 1.4, wall: true, yaw });
  }

  fence(x0, z0, x1, z1, color = 0x8a6d47) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.2));
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n;
      this.box(x, this.ground(x, z) - 0.1, z, 0.12, 1.25, 0.12, 0, color, MAT.wood, { solid: false, sight: false });
    }
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i < n; i++) {
      const xa = x0 + (x1 - x0) * (i + 0.5) / n, za = z0 + (z1 - z0) * (i + 0.5) / n;
      const yb = this.ground(xa, za);
      for (const hy of [0.45, 0.9]) this.box(xa, yb + hy, za, 0.05, 0.12, L / n, yaw, color, MAT.wood, { solid: false, sight: false });
    }
  }

  /** Erhöhte Plattform mit Rampe (z. B. Wachturm-Ersatz, Hügelstellung) */
  platform(x, z, yaw, h = 1.6, size = 3.5, color = 0x7d6646) {
    if (this.doorBlocked(x, z, size * 0.75 + 1.5)) return false;
    const y = this.ground(x, z) - 0.05;
    const f = this.frame(x, z, yaw, y);
    f.box(0, 0, 0, size, h, size, color, MAT.wood);
    const [rx, rz] = f.p(0, -size / 2 - 2.2);
    this.world.addRamp(rx, y, rz, 1.4, 4.4, yaw, 0, h, MAT.wood);
    const rg = boxGeom(1.4, 0.15, 4.6); rg.rotateX(Math.atan2(h, 4.4)); rg.translate(0, h / 2 - 0.1, 0);
    this.add(this._place(rg, rx, y, rz, yaw), color, 0.03, true, SURF.planks);
    // Brüstung
    f.box(0, h, size / 2 - 0.08, size, 1.0, 0.16, color, MAT.wood);
    f.box(-size / 2 + 0.08, h, 0, 0.16, 1.0, size, color, MAT.wood);
    f.box(size / 2 - 0.08, h, 0, 0.16, 1.0, size, color, MAT.wood);
  }

  /** Treppen vor erhöhten Türen; Stufen, die in ein anderes Haus ragen würden, entfallen */
  _buildStairs() {
    const inHouse = (x, z, skip) => this.houseRects.some((h, i) => {
      if (i === skip) return false;
      const c = Math.cos(h.yaw), s = Math.sin(h.yaw), dx = x - h.cx, dz = z - h.cz;
      return Math.abs(dx * c - dz * s) < h.w / 2 + 0.25 && Math.abs(dx * s + dz * c) < h.d / 2 + 0.25;
    });
    for (const st of this.stairs) {
      const { f, lx, lz, nx, nz, n, rise, sw, fh } = st;
      for (let i = 0; i < n; i++) {
        const top = 0.12 - (i + 1) * rise, off = i * 0.3 + 0.15, bottom = -fh;
        const px = lx + nx * off, pz = lz + nz * off;
        const [wx, wz] = f.p(px, pz);
        if (inHouse(wx, wz, st.house)) break;
        f.box(px - nx * 0.02, bottom, pz - nz * 0.02, nx ? 0.34 : sw, top - bottom, nx ? sw : 0.34, st.color, MAT.concrete);
      }
    }
    this.stairs.length = 0;
  }

  finish(scene, far) {
    this._buildStairs();
    G.flora = this.flora.finish(scene, far, this.world);
    const mat = applySurface(new THREE.MeshStandardMaterial({ vertexColors: true }), 'attr');
    const out = [];
    for (const [map, shadow] of [[this.chunks, true], [this.chunksNS, false]]) {
      for (const list of map.values()) {
        const m = new THREE.Mesh(weld(mergeGeoms(list)), mat);   // gleiche Ecken zusammenlegen: ~3,5× weniger Eckenberechnungen (Bild, Schatten, Verdeckung)
        for (const g of list) g.dispose();
        m.castShadow = shadow; m.receiveShadow = true;
        m.matrixAutoUpdate = false; m.updateMatrix();
        scene.add(m); out.push(m);
      }
    }
    for (const c of this.cars) {   // je Auto ein Netz: verformbar, ohne die ganze Kachel neu hochladen zu müssen
      if (!c.list.length) continue;
      const m = new THREE.Mesh(mergeGeoms(c.list), mat);
      for (const g of c.list) g.dispose();
      m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
      scene.add(m); out.push(m);
      if (G.destruct) G.destruct.addCar(m, c.x, c.y, c.z, c.yaw);
    }
    return out;
  }
}
