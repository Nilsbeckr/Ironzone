import { faser } from './maserung.js';
import { Baumfall } from './baumfall.js';
import * as THREE from 'three';
import { paint, mergeGeoms, boxGeom } from '../core/utils.js';
import { MAT, meshShape } from './physics.js';
import { Requisiten } from './requisiten.js';
import { modell, trefferform, AUTOS } from './modelle.js';
import { G } from '../core/context.js';
import { SURF, surfFor, applySurface } from './surface.js';
import { Flora } from './flora.js';
import { GAS } from './gas.js';
import { satteldach, giebelwand, pultdach } from './haus.js';
import { weld } from '../core/weld.js';
import { AUFBAUTEN } from './aufbauten.js';
import { GROSSBAUTEN } from './grossbauten.js';
import { LEBEN } from './leben.js';
import { hochstand } from './anlagen.js';

const CHUNK = 48;
const lageM = (x, y, z, yaw = 0, s = 1) => new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z);

/** Höhe einer Lage Sandsäcke (m) */
const SACKHOCH = 0.125;
/** vereinfachte Form eines Sandsacks für Treffer (geteilt) */
let BAGS = null;
function bagShape() {
  if (!BAGS) { const g = new THREE.SphereGeometry(1, 10, 6), p = g.attributes.position, f = (v, e) => Math.sign(v) * Math.abs(v) ** e; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z) || 1e-6, rr = f(r, 0.42); p.setXYZ(i, f(x / r, 0.55) * rr * 0.33, SACKHOCH / 2 + f(y, 0.6) * 0.068, f(z / r, 0.55) * rr * 0.19); } BAGS = meshShape(g); g.dispose(); }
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
    this.req = G.req = new Requisiten();   // gemodelte Gegenstände (Autos, Barrikaden, Container …), world/requisiten.js
    this.flora = new Flora();      // Bäume und Büsche (eigene Instanzen mit Detailstufen)
    G.doorways = this.doorways; this.innentueren = G.innentueren = [];
  }

  /** Liegt ein Kreis (x,z,r) im Durchgangskorridor einer Tür (innen 1,3 m, außen 1,8 m, Türbreite + Spiel)? */
  /** Plätze, auf denen schon ein Fahrzeug steht: [x, z, r] */
  belegt = [];
  /** alle Häuser mit Türen, Fenstern und Innenwand (für world/leben.js) */
  haeuser = [];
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
  /** liegt der Punkt in einem eingerichteten Haus (nicht in einer Halle)? */
  imHaus(x, z, rand = 0.5) { return this.haeuser.some((h) => { if (h.doorW) return false; const c = Math.cos(h.yaw), q = Math.sin(h.yaw), dx = x - h.cx, dz = z - h.cz; return Math.abs(dx * c - dz * q) < h.w / 2 + rand && Math.abs(dx * q + dz * c) < h.d / 2 + rand; }); }

  /** Fertig positionierte Geometrie hinzufügen */
  add(geom, color, jitter = 0.035, shadow = true, surf = -1, yaw = 0, flat = false) {
    const g = paint(geom, color, jitter, flat);
    g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(surf), 1));
    g.setAttribute('surfYaw', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(yaw), 1));   // Textur folgt der Drehung des Bauteils
    g.computeBoundingBox();
    const bb = g.boundingBox;
    const key = Math.floor((bb.min.x + bb.max.x) / 2 / CHUNK) + ',' + Math.floor((bb.min.z + bb.max.z) / 2 / CHUNK);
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
    this.add(this._place(bg, x, y, z, yaw), color, opts.jitter ?? 0.035, opts.shadow !== false, faser(opts.surf ?? surfFor(mat, color), sx, sy, sz, 0.3), yaw);
    if (opts.collide !== false) { const col = this.world.addBox(x, y, z, sx, sy, sz, yaw, mat, opts); if (col) { col.surf = opts.surf ?? surfFor(mat, color); col.genau = !opts.unsichtbar; col.farbe = color; } return col; }   // surf: Putz oder Ziegel sichtbar (Staubfarbe beim Einschlag)
    return null;
  }

  cyl(x, y, z, r, h, color, segs = 8, mat = MAT.wood, opts = {}) {
    const round = segs >= 6;   // runde Körper fein unterteilt und glatt schattiert, Kantprofile (Masten mit 3–5 Seiten) kantig
    const g = new THREE.CylinderGeometry(opts.rTop ?? r, r, h, round ? Math.max(segs, r > 1 ? 28 : 18) : segs);
    if (opts.lie) g.rotateZ(Math.PI / 2 + (opts.tilt || 0)); else g.translate(0, h / 2, 0);   // lie: liegender Stamm, x/y/z = Mitte
    this._place(g, x, y, z, opts.yaw || 0);
    // Geschosse prüfen die sichtbare Form, wenn ein senkrechter Zylinder sie nicht genau trifft (konisch, kantig, liegend) – auch bei Bauteilen ohne Laufkollision
    const exact = opts.lie || opts.collide === false || !round || (opts.rTop !== undefined && Math.abs(opts.rTop - r) > 0.03);
    if (exact && mat !== MAT.foliage) this.world.addMesh(meshShape(g), mat, { tag: opts.tag, sight: !!opts.lie }).genau = true;
    this.add(g, color, 0.04, opts.shadow !== false, opts.surf ?? surfFor(mat, color), opts.yaw || 0, !round);
    if (opts.collide !== false && !opts.lie) { const c = this.world.addCyl(x, y, z, r, h, mat, exact ? { ...opts, bullet: false } : opts); if (c) c.genau = true; return c; }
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

  tree(x, z, s = 1, kind = 'pine', ton = null) {   // ton: Farbstich des Laubs (Herbst)
    const y = this.ground(x, z) - 0.15, R = this.rng;
    // Darstellung: Vegetationssystem (world/flora.js); hier nur Kollision und Sichtschutz
    this.flora.add(kind === 'palm' || kind === 'pine' || kind === 'dead' ? kind : 'oak', x, y, z, s, R() * 6.283, ton);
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

  bush(x, z, s = 1, color = 0x4a7a32, max = 1.5) {
    const y = this.ground(x, z);
    // Farbstich relativ zum Standardgrün (trockene Wüstenbüsche gelblicher)
    const c = new THREE.Color(color), ref = new THREE.Color(0x4a7a32);
    const tint = new THREE.Color(Math.min(max, c.r / ref.r), Math.min(max, c.g / ref.g), Math.min(max, c.b / ref.b));
    this.flora.add('bush', x, y - 0.05, z, s, this.rng() * 6.283, tint);
    this.world.addCyl(x, y, z, 0.95 * s, 1.15 * s, MAT.foliage, { solid: false, bullet: false, leaf: true });
  }

  /** Felsbrocken (sechs Modelle fels0–5), halb im Boden, am Hang mitgeneigt */
  rock(x, z, s = 1, color = 0x8b8780) {
    if (this.belegt.some((b) => Math.hypot(b[0] - x, b[1] - z) < b[2] + s * 0.8)) return false;   // nicht in oder auf Fahrzeuge
    const R = this.rng, art = Math.floor(R() * 5.999), rot = R() * 6.283, gr = s * (0.92 + R() * 0.2), y = this.ground(x, z) - (0.2 + R() * 0.16) * s; R();   // (gleich viele Zufallszahlen wie früher: Karten bleiben, wie sie sind)
    this.req.add('fels' + art, lageM(x, y, z, rot, gr), color);
    this.world.addMesh(trefferform('fels' + art, [['fels', 'fels' + art, 0, 0]]), MAT.stone, { sight: true }, { x, y, z, rot, s: gr });   // Geschosse und Sicht: die sichtbare Form; der Zylinder ist nur fürs Laufen da
    this.world.addCyl(x, y, z, 0.85 * s, 1.25 * s, MAT.stone, { bullet: false, sight: false });
    this.coverSpots.push({ x, z, r: 0.85 * s, h: 1.05 * s });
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
  _wallLocal(f, c, a0, a1, h, t, color, mat, openings, axis, aus, stil) {   // aus: Drehung der Außenseite gegen das Haus (null = Innenwand, undefined = freie Mauer ohne Rahmen)
    const paneele = [];
    // Holz, Lehm, Ziegel, Beton: Wand in Paneele (ca. 1,2 × 1,45 m) zerlegt, die einzeln zerstört werden können
    const HP = mat === MAT.wood ? 1.6e4 : mat === MAT.adobe ? 3e4 : mat === MAT.brick ? 6e4 : mat === MAT.concrete ? 2.5e5 : 0;
    const breakable = HP > 0 && G.destruct && f.p && this.breakableWalls !== false;
    const put = (s0, s1, y0, y1) => {
      if (s1 - s0 < 0.02 || y1 - y0 < 0.02) return;
      const m = (s0 + s1) / 2, len = s1 - s0;
      if (!breakable) {
        const so = this.wandSurf === undefined ? undefined : { surf: mat === MAT.metal ? SURF.plastic : this.wandSurf, jitter: 0 };   // glatte Wände in Büros
        if (axis === 'x') f.box(m, y0, c, len, y1 - y0, t, color, mat, so);
        else f.box(c, y0, m, t, y1 - y0, len, color, mat, so);
        return;
      }
      const n = Math.max(1, Math.round(len / 1.2)), rows = Math.max(1, Math.round((y1 - y0) / 1.45));
      for (let i = 0; i < n; i++) {
        let below = null;
        for (let j = 0; j < rows; j++) {
          const a = s0 + len * i / n, b = s0 + len * (i + 1) / n, ya = y0 + (y1 - y0) * j / rows, yb = y0 + (y1 - y0) * (j + 1) / rows, mid = (a + b) / 2;
          const [lx, lz, sx, sz] = axis === 'x' ? [mid, c, b - a, t] : [c, mid, t, b - a];
          const [wx, wz] = f.p(lx, lz), wy = f.y0 + ya;
          const col = this.world.addBox(wx, wy, wz, sx, yb - ya, sz, f.yaw, mat); if (col) { col.surf = this.wandSurf ?? surfFor(mat, color); col.genau = true; col.farbe = color; }
          const tint = new THREE.Color(color).multiplyScalar(this.wandSurf === undefined ? 0.93 + this.rng() * 0.1 : 1).getHex();
          const o = G.destruct.add('wall', wx, wy, wz, sx, yb - ya, sz, f.yaw, tint, HP * (b - a) * (yb - ya), [col], { mat, hp0: HP * (b - a) * (yb - ya), surf: this.wandSurf ?? surfFor(mat, color) });
          paneele.push([o, a, b, ya, yb]); if (below) { below.above = o; o.below = below; }
          below = o;
        }
      }
    };
    const ops = openings.slice().sort((p, q) => p.at - q.at);
    const fc = this.frameColor ?? 0xe6e1d6, fs = this.wandSurf === undefined ? SURF.planks : SURF.paint;
    const bar = (sa, sb, ya, yb, depth) => { const m = (sa + sb) / 2, len = sb - sa; if (axis === 'x') f.box(m, ya, c, len, yb - ya, depth, fc, MAT.wood, { collide: false, surf: fs, jitter: 0.02 }); else f.box(c, ya, m, depth, yb - ya, len, fc, MAT.wood, { collide: false, surf: fs, jitter: 0.02 }); };
    let cur = a0; const teile = [];
    for (const o of ops) {
      const s0 = a0 + o.at - o.w / 2, s1 = a0 + o.at + o.w / 2;
      put(cur, s0, 0, h);
      put(s0, s1, 0, o.y0);          // Brüstung
      const ob = o.oben; put(s0, s1, o.y1, ob ? ob.y0 : h); if (ob) put(s0, s1, ob.y1, h);          // Sturz, darüber die Öffnung im Obergeschoss
      if (ob && aus !== undefined && f.p) { const q = { ...ob, at: o.at }, M = this._oeffnung(f, axis, c, a0 + o.at, q, t, h, aus, stil || {}, [a0, a1], ops.map((q) => [a0 + q.at - q.w / 2, a0 + q.at + q.w / 2])); if (M) teile.push([M, s0, s1, q.y0, q.y1]); if (q.glass) { const g = this.glassPane(f, axis, c, a0 + o.at, q.y0, q.y1, q.w); if (M) M.glas = g; } }
      const M = aus !== undefined && f.p ? this._oeffnung(f, axis, c, a0 + o.at, o, t, h, aus, stil || {}, [a0, a1], ops.map((q) => [a0 + q.at - q.w / 2, a0 + q.at + q.w / 2])) : null;
      if (M) teile.push([M, s0, s1, o.y0, o.y1]);
      if (!M && aus !== undefined && f.p && o.w < 3 && h > 1.5) { // Öffnung ohne passendes Modell: einfacher Rahmen, Fensterbank
        const fd = t + 0.06;
        bar(s0 - 0.065, s0 + 0.01, o.y0, Math.min(h, o.y1 + 0.065), fd); bar(s1 - 0.01, s1 + 0.065, o.y0, Math.min(h, o.y1 + 0.065), fd);
        if (o.y1 + 0.065 < h) bar(s0 - 0.065, s1 + 0.065, o.y1 - 0.01, o.y1 + 0.065, fd);
        if (o.y0 > 0) bar(s0 - 0.11, s1 + 0.11, o.y0 - 0.055, o.y0 + 0.01, t + 0.16);
      }
      if (o.glass && f.p) { const g = this.glassPane(f, axis, c, a0 + o.at, o.y0, o.y1, o.w); if (M) M.glas = g; }
      cur = s1;
    }
    put(cur, a1, 0, h);
    for (const [M, s0, s1, y0, y1] of teile) for (const [o, a, b, ya, yb] of paneele) if (a < s1 + 0.02 && b > s0 - 0.02 && ya < y1 + 0.02 && yb > y0 - 0.02) (o.anhang || (o.anhang = [])).push(M);   // reißt eines der Paneele heraus, fällt auch das Fenster
  }

  /** Fenster oder Tür mit allem Zubehör in eine Öffnung setzen (Mitte m entlang der Wand). Liefert die Gruppe für die Zerstörung oder null, wenn die Maße nicht passen */
  _oeffnung(f, axis, c, m, o, t, h, aus, stil, [a0, a1], andere) {
    const H = o.y1 - o.y0, istF = o.y0 > 0.3 && Math.abs(o.w - 1.2) < 0.02 && Math.abs(H - 1.1) < 0.02, istT = (o.y0 === 0 || o.tuer) && Math.abs(o.w - 1.15) < 0.02 && Math.abs(H - 2.15) < 0.02;
    if (!istF && !istT && !(o.y0 === 0 && o.w >= 2.4 && aus !== null)) return null;
    const [lx, lz] = axis === 'x' ? [m, c] : [c, m], [wx, wz] = f.p(lx, lz), Y = f.yaw + (aus ?? (axis === 'x' ? 0 : Math.PI / 2)), X0 = Math.cos(Y), X1 = -Math.sin(Y), Z0 = Math.sin(Y), Z1 = Math.cos(Y), y = f.y0 + o.y0, R = this.rng, fc = this.frameColor ?? 0xe6e1d6, holz = stil.holz;
    const P = (art, ds, dy, dn, ry = 0, farbe = fc, aus = false) => { const r = this.req.add(art, lageM(wx + X0 * ds + Z0 * dn, y + dy, wz + X1 * ds + Z1 * dn, Y + ry), farbe); if (aus) r.aus = true; M.req.push(r); return r; };
    const M = { req: [], x: wx, z: wz, y, h: H, nx: Z0, nz: Z1, hw: o.w / 2, farbe: fc, art: istF ? 'fenster' : 'tuer' }, sgn = aus === null ? (axis === 'x' ? 1 : -1) : aus === 0 || aus < 0 ? 1 : -1;
    const frei = (sd, ab, bis, rand = 0) => { const p = m + sgn * sd * ab, q = m + sgn * sd * bis, lo = Math.min(p, q), hi = Math.max(p, q); return lo > a0 + rand && hi < a1 - rand && andere.every(([u, v]) => (Math.abs((u + v) / 2 - m) < 0.01) || hi < u - 0.03 || lo > v + 0.03); };
    if (istF) {
      M.fenster = P('fenster', 0, 0, 0); M.rest = P('fensterrest', 0, 0, 0, 0, fc, true);
      if (stil.fasche) P(holz ? 'brettfasche' : 'fasche', 0, 0, t / 2, 0, stil.fasche); if (!holz) P('fensterbank', 0, 0, t / 2 - 0.03, 0, stil.bank ?? 0xb7b1a4); if (stil.sturz) P('sturz', 0, 0, t / 2, 0, stil.sturz);
      if (stil.laden && frei(1, 0.6, 1.26) && frei(-1, 0.6, 1.26)) { const w = stil.fasche ? 0.024 : 0; this._laden('laden', P('laden', 0.612, 0, t / 2 + 0.006 + w, -0.03 - R() * 0.09, stil.laden)); this._laden('laden', P('laden', -0.612, 0, t / 2 + 0.042 + w, Math.PI + 0.03 + R() * 0.09, stil.laden)); }
      G.destruct?.fenster.push(M); return M;
    }
    if (istT) {
      P('tuerrahmen', 0, 0, aus === null ? 0 : -(t / 2 - 0.056)); if (aus === null) return M;
      if (stil.fasche) P(holz ? 'brettuerfasche' : 'tuerfasche', 0, 0, t / 2, 0, stil.fasche); if (stil.lampe) P('lampe', 0, 2.42, t / 2, 0, 0xffffff);
      const sd = frei(1, 0.58, 1.66, axis === 'x' ? t : 0) ? 1 : frei(-1, 0.58, 1.66, axis === 'x' ? t : 0) ? -1 : 0, phi = sd ? 2.72 + R() * 0.28 : 1.62, s = sd || 1, ry = s < 0 ? phi : Math.PI - phi, dn = -(t / 2) - 0.008 - (s > 0 ? 0.045 : 0), blatt = stil.brett ? 'brettertuer' : 'tuerblatt';   // Blatt steht nach innen offen, wenn möglich an der Wand
      const tb = P(blatt, s * 0.515, 0.012, dn, ry, stil.tuer ?? fc);
      const a = Y + ry, dx = Math.cos(a), dz = -Math.sin(a), bx = wx + X0 * s * 0.515 + Z0 * dn + dx * 0.51 + Math.sin(a) * 0.021, bz = wz + X1 * s * 0.515 + Z1 * dn + dz * 0.51 + Math.cos(a) * 0.021;
      M.cols = [this.world.addBox(bx, y + 0.012, bz, 1.02, 2.07, 0.042, a, MAT.wood, { solid: false, sight: !sd })]; this._laden('tuerblatt', tb, M.cols); return M;
    }
    // breites Tor (Halle): Führungsschienen und Rollkasten mit eingerolltem Panzer
    const B = (ds, y0, dn, sx, sy, sz, col, surf, o2) => this.box(wx + X0 * ds + Z0 * dn, f.y0 + y0, wz + X1 * ds + Z1 * dn, sx, sy, sz, Y, col, MAT.metal, { surf, jitter: 0.01, ...o2 }), k = Math.min(0.55, h - H - 0.05);
    for (const s of [1, -1]) B(s * (o.w / 2 + 0.05), 0, t / 2 + 0.05, 0.12, H + 0.1, 0.1, 0x6f7478, SURF.steel, { collide: false }); if (k > 0.25) B(0, H, t / 2 + 0.19, o.w + 0.36, k, 0.38, stil.tor ?? 0x4d5a62, SURF.paint, { solid: false });
    for (let i = 0; i < 3; i++) B(0, H - 0.1 - i * 0.1, t / 2 + 0.05, o.w + 0.02, 0.094, 0.026, stil.tor ?? 0x4d5a62, SURF.paint, { collide: false }); B(0, H - 0.36, t / 2 + 0.05, o.w + 0.02, 0.06, 0.05, 0x202224, SURF.plastic, { collide: false });
    return M;
  }

  /** Glasscheibe in einer Fensteröffnung (zerspringt bei Treffern) */
  glassPane(f, axis, c, m, y0, y1, w) {
    if (!G.destruct) return;
    const [lx, lz] = axis === 'x' ? [m, c] : [c, m];
    const [wx, wz] = f.p(lx, lz);
    const yaw = f.yaw + (axis === 'x' ? 0 : Math.PI / 2), wy = f.y0 + y0, h = y1 - y0;
    const col = this.world.addBox(wx, wy, wz, w, h, 0.02, yaw, MAT.glass, { solid: false, sight: false }); if (col) col.genau = true;
    return G.destruct.add('glass', wx, wy, wz, w - 0.02, h - 0.02, 0.012, yaw, 0xffffff, 1, [col]);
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
    if (o.mat === MAT.sheet && o.doorW >= 3.4 && o.h >= 4.8) {   // Blechhalle: richtiger Stahlbau mit Rolltoren statt Blechkiste
      const h = +Math.max(o.h * 0.9, (o.doorH ?? 3.6) + 1).toFixed(1); return this.stahlhalle(cx, cz, w, d, yaw, { h, first: +Math.min(2.2, d * 0.09).toFixed(1), farbe: o.color, dach: o.roof, tore: (o.doors ?? ['front', 'back']).map((s, i) => ({ s, at: 0, b: o.doorW, h: o.doorH ?? 3.6, zu: i === 2 ? 0.35 : undefined })), buehne: h >= 5.4 && w >= 17 && d >= 11 ? (((o.doors ?? []).includes('back')) ? null : 'back') : null }); }
    const zwei = (o.stock === 2 || (o.stock === undefined && o.h >= 4.5 && !o.leer && !o.church && !o.kirche && !o.noWindows)) && !o.doorW && d >= 5.7 && w >= 5.6 && !((o.doors ?? []).includes('left') && (o.doors ?? []).includes('right')), H = zwei ? 5.75 : o.h ?? 2.9, t = 0.25, OG = 2.96;   // OG: Fußboden des Obergeschosses über dem Erdgeschoss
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
    const tr = zwei ? ((doors.includes('right') || (ix != null && ix > 0 && !doors.includes('left'))) ? -1 : 1) : 0, balkon = zwei && doorAt.front != null && o.balkon !== false && Math.abs(Math.sin(cx * 3.17 + cz * 5.31) * 913.7) % 1 < 0.55;   // Seite der Treppe
    // Öffnungen je Wand: front (lz=+d/2), back (-d/2), left (-w/2), right (+w/2)
    const mk = (len, side) => {
      const ops = [];
      if (doorAt[side] != null) { const q = door(doorAt[side]); if (zwei) q.oben = side === 'front' && balkon ? { w: 1.15, y0: OG, y1: OG + 2.15, tuer: true } : { ...win(0), y0: OG + 0.95, y1: OG + 2.05 }; ops.push(q); }
      const nWin = Math.floor(len / 3.2);
      for (let i = 0; i < nWin; i++) {
        const at = (i + 0.5) * len / nWin;
        const clearInner = ix == null || side === 'left' || side === 'right' || Math.abs(-w / 2 + at - ix) > 0.9;
        if (ops.every((q) => Math.abs(q.at - at) > q.w / 2 + 1.0) && at > 0.9 && at < len - 0.9 && !o.noWindows && clearInner) { const q = win(at), hoch = zwei ? { ...q, y0: OG + 0.95, y1: OG + 2.05 } : null; if (zwei && side === (tr > 0 ? 'right' : 'left')) ops.push(hoch); else ops.push(hoch ? { ...q, oben: hoch } : q); }   // an der Treppenwand nur oben Fenster
      }
      return ops;
    };
    const yy = 0.12;
    const wallH = H - yy;
    const fx = { box: (lx, ly, lz, sx, sy, sz, c2, m2) => f.box(lx, ly + yy, lz, sx, sy, sz, c2, m2), p: f.p.bind(f), y0: y0 + yy, yaw };
    // Stil: aus dem Ort berechnete Zufallszahl, damit die Zufallsfolge der Karten gleich bleibt
    const zf = (k) => Math.abs(Math.sin(cx * 12.9898 + cz * 78.233 + k * 37.719) * 43758.5453) % 1, pick = (k, L) => L[Math.floor(zf(k) * L.length)], putz = surfFor(mat, wallC) === SURF.plaster, stein = mat === MAT.brick || mat === MAT.stone, wohn = !o.flat && !o.doorW;
    const stil = { holz: mat === MAT.wood, brett: mat === MAT.wood || mat === MAT.adobe, tuer: mat === MAT.wood ? pick(1, [0x6b4a30, 0x4d3a2a]) : mat === MAT.adobe ? pick(1, [0x5f8a92, 0x7a5636, 0x4a6a52]) : pick(1, [0x5a3a26, 0x3d5244, 0x37475a, 0x6b2f26, 0xd8d2c4]),
      fasche: mat === MAT.wood ? pick(2, [0x7a5a3c, 0xcfc8b8]) : putz && wohn ? pick(2, [0xe9e3d4, 0xc9b592, 0xb8a58a, 0]) : 0, sturz: stein && !putz ? 0xb9b2a4 : 0, bank: mat === MAT.adobe ? 0xc2a274 : 0xb7b1a4,
      laden: (wohn && stein && zf(3) < 0.72) ? pick(4, [0x3f5a44, 0x4c6076, 0x5a3e28, 0x6e3428, 0x6a6f5a]) : mat === MAT.wood && !o.flat && zf(3) < 0.4 ? pick(4, [0x4a5a3c, 0x6e3428, 0x5a3e28]) : 0, lampe: !o.doorW && zf(5) < 0.6, tor: pick(6, [0x4d5a62, 0x6a7a80, 0x8a4a36, 0x3f5a4a]) };
    const OP = {}, oe = (len, side) => (OP[side] = mk(len, side));
    this._wallLocal(fx, d / 2 - t / 2, -w / 2, w / 2, wallH, t, wallC, mat, oe(w, 'front'), 'x', 0, stil);
    this._wallLocal(fx, -d / 2 + t / 2, -w / 2, w / 2, wallH, t, wallC, mat, oe(w, 'back'), 'x', Math.PI, stil);
    this._wallLocal(fx, -w / 2 + t / 2, -d / 2 + t, d / 2 - t, wallH, t, wallC, mat, oe(d - 2 * t, 'left'), 'z', -Math.PI / 2, stil);
    this._wallLocal(fx, w / 2 - t / 2, -d / 2 + t, d / 2 - t, wallH, t, wallC, mat, oe(d - 2 * t, 'right'), 'z', Math.PI / 2, stil);
    if (ix != null) this._wallLocal(fx, ix, -d / 2 + t, d / 2 - t, wallH, 0.18, o.inner ?? 0xcfc4ad, mat, [{ ...door((d - 2 * t) * 0.5), ...(zwei ? { oben: { w: 1.15, y0: OG, y1: OG + 2.15, tuer: true } } : {}) }], 'z', null, stil);
    if (ix != null) { const [ax, az] = f.p(ix, 0), [bx, bz] = f.p(ix + 1, 0); this.innentueren.push({ x: ax, z: az, nx: bx - ax, nz: bz - az, hw: (o.doorW ?? 1.15) / 2, y: y0 + yy }); }
    // Türen registrieren (Weltposition + Normale nach außen), damit nichts davor gebaut wird
    for (const side of doors) {
      const [lx, lz, nx, nz] = doorLocal(side, 0);
      const [wx, wz] = f.p(lx, lz), [px, pz] = f.p(lx + nx, lz + nz);
      this.doorways.push({ x: wx, z: wz, nx: px - wx, nz: pz - wz, hw: dw / 2, y: y0 + yy, h: o.doorH ?? 2.15 });
    }
    // Boden (dünn, nur Optik – Kollision über Fundament): Dielen in Wohnhäusern
    if (wohn || mat === MAT.adobe) f.box(0, 0.121, 0, w - 2 * t, 0.012, d - 2 * t, mat === MAT.adobe ? 0xb08a62 : pick(7, [0x7d5a3a, 0x9a7650, 0x5e4530]), MAT.wood, { collide: false, shadow: false, surf: mat === MAT.adobe ? SURF.clay : SURF.planks });
    const treppe = zwei ? this._obergeschoss(f, { w, d, t, tr, OG, mat, balkon, bx: balkon ? -w / 2 + doorAt.front : 0, holz: pick(7, [0x7d5a3a, 0x9a7650, 0x5e4530]), zf }) : null;
    if (wohn && !balkon && doorAt.front != null && zf(12) < 0.55) this._vordach(f, -w / 2 + doorAt.front, d / 2, o.roof ?? 0x9b4a35);
    // Dach
    if (o.flat) {
      f.box(0, H, 0, w + 0.4, 0.3, d + 0.4, o.roof ?? 0xb7a88e, MAT.concrete); if (!o.doorW) f.box(0, H - 0.012, 0, w - 2 * t, 0.012, d - 2 * t, mat === MAT.adobe ? 0x8f93a0 : 0xd2d6ea, MAT.brick, { collide: false, shadow: false, surf: mat === MAT.adobe ? SURF.planks : SURF.ceiling });
      // Brüstung
      f.box(0, H + 0.3, d / 2 + 0.1, w + 0.4, 0.5, 0.2, wallC, mat);
      f.box(0, H + 0.3, -d / 2 - 0.1, w + 0.4, 0.5, 0.2, wallC, mat);
      f.box(-w / 2 - 0.1, H + 0.3, 0, 0.2, 0.5, d, wallC, mat);
      f.box(w / 2 + 0.1, H + 0.3, 0, 0.2, 0.5, d, wallC, mat);
      // Mauerkrone, Balkenköpfe (Lehm) bzw. Klimagerät
      const kr = mat === MAT.adobe ? new THREE.Color(wallC).multiplyScalar(0.9).getHex() : mat === MAT.sheet ? 0x6d7478 : 0xaaa59a, ks = mat === MAT.adobe ? SURF.adobe : mat === MAT.sheet ? SURF.steel : SURF.concrete, K = { collide: false, surf: ks, jitter: 0.015 };
      for (const s of [1, -1]) { f.box(0, H + 0.8, s * (d / 2 + 0.1), w + 0.48, 0.05, 0.28, kr, mat, K); f.box(s * (w / 2 + 0.1), H + 0.8, 0, 0.28, 0.05, d + 0.08, kr, mat, K); }
      if (mat === MAT.adobe) { const n = Math.floor(w / 0.85); for (let i = 0; i < n; i++) { const lx = (i + 0.5) / n * w - w / 2, g = new THREE.CylinderGeometry(0.075, 0.08, d + 1.0 + zf(20 + i) * 0.14, 8); g.rotateX(Math.PI / 2); const [gx, gz] = f.p(lx, 0); this.add(this._place(g, gx, y0 + H - 0.14, gz, yaw), 0x6b4e34, 0.05, true, SURF.bark, yaw); } }
      else if (Math.min(w, d) > 4.5) for (let i = 0; i < (w * d > 90 ? 3 : 1); i++) if (zf(9 + i) < 0.75) { const [kx, kz] = f.p((zf(30 + i) - 0.5) * (w - 3), (zf(40 + i) - 0.5) * (d - 3)), ky = y0 + H + 0.3; this.requisite('klima', kx, kz, yaw + (zf(50 + i) < 0.5 ? 0 : Math.PI / 2), null, ky); }
    } else {
      f.box(0, H, 0, w + 0.2, 0.15, d + 0.2, 0x6d5a45, MAT.wood, { jitter: 0.02 }); if (mat !== MAT.wood) f.box(0, H - 0.012, 0, w - 2 * t, 0.012, d - 2 * t, 0xf2eee4, MAT.brick, { collide: false, shadow: false, surf: SURF.anstrich });
      const ridge = o.ridge ?? Math.min(w, d) * 0.38;
      const alongZ = d >= w;
      const span = alongZ ? w : d, len = (alongZ ? d : w) + 0.7;
      // Dach aus einzelnen Pfannen (world/haus.js); gleiche Maße (auf einen Meter gerundet) teilen sich eine Form, das Exemplar wird passend gestreckt
      const wl = len - 0.7, q = (v) => Math.max(1, Math.round(v)), sq = q(span), lq = q(wl), rq = Math.round(ridge * 2.5) / 2.5, blech = o.blech ?? (mat === MAT.wood && zf(8) < 0.35 ? 'rost' : false), key = `dach:${sq}:${lq}:${rq}:${roofC}:${blech}:${mat === MAT.wood}`, ys = y0 + H + 0.15, [wx, wz] = f.p(0, 0);
      satteldach(key, { sp: sq, len: lq + 0.7, giebel: lq, ridge: rq, farbe: roofC, holz: mat === MAT.wood ? 0x4a3828 : 0x6a5038, blech, seed: Math.round(sq * 7 + lq * 13), hoehe: H + 0.1 });
      const LM = new THREE.Matrix4().makeRotationY(yaw + (alongZ ? 0 : Math.PI / 2)).scale(new THREE.Vector3((span + 0.8) / (sq + 0.8), ridge / rq, len / (lq + 0.7))).setPosition(wx, ys, wz); this.req.add(key, LM);
      const gk = `giebel:${sq}:${lq}:${rq}:${surfFor(mat, wallC)}`; giebelwand(gk, { sp: sq, giebel: lq, ridge: rq, wandSurf: surfFor(mat, wallC) }); this.req.add(gk, new THREE.Matrix4().makeRotationY(yaw + (alongZ ? 0 : Math.PI / 2)).scale(new THREE.Vector3(span / sq, ridge / rq, wl / lq)).setPosition(wx, ys, wz), new THREE.Color(wallC).multiplyScalar(0.97).getHex());
      // Schornstein
      if (!o.noChimney && this.rng() < 0.8) {
        const sx2 = (alongZ ? 0 : (this.rng() < 0.5 ? -1 : 1) * span * 0.18), sz2 = (alongZ ? (this.rng() < 0.5 ? -1 : 1) * len * 0.22 : 0);
        const lx2 = alongZ ? span * 0.12 : (this.rng() < 0.5 ? -1 : 1) * (w * 0.25), lz2 = alongZ ? (this.rng() < 0.5 ? -1 : 1) * (d * 0.25) : span * 0.12;
        void sx2; void sz2;
        f.box(lx2, H, lz2, 0.55, ridge + 0.75, 0.55, 0x8a4f3c, MAT.brick, { collide: false, surf: SURF.brick });
        this.requisite('schornkopf', ...f.p(lx2, lz2), yaw, null, y0 + H + ridge + 0.75, 0.96);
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
    // Gasflaschen an der Hauswand (Küche): bei etwa jedem dritten Haus, eigene Zufallszahl aus dem Ort
    { const h = Math.abs(Math.sin(cx * 7.13 + cz * 3.77) * 4375.85) % 1; if (o.gas !== false && h < 0.36) { const sd = h < 0.18 ? 1 : -1, lz = (h * 50 % 1 - 0.5) * (d - 1.6); for (let i = 0; i < (h < 0.1 ? 2 : 1); i++) this.gasflasche(...f.p(sd * (w / 2 + 0.36), lz + i * 0.36)); } }
    this.coverSpots.push({ x: cx, z: cz, r: Math.max(w, d) / 2, h: H, building: true, w, d, yaw });
    const hoch = H > 4.2 && !o.doorW && !o.leer && !zwei, HI = hoch || zwei ? 2.88 : H; if (hoch) f.box(0, HI, 0, w - 2 * t, 0.05, d - 2 * t, mat === MAT.adobe ? 0x8f93a0 : 0xd2d6ea, MAT.wood, { solid: false, shadow: false, surf: mat === MAT.adobe ? SURF.planks : SURF.ceiling });   // hohe Gebäude: abgehängte Decke
    const haus = { cx, cz, yaw, w, d, H: HI, y0, t, dw, doorAt, ix, OP, mat, wohn, flat: !!o.flat, doorW: o.doorW, raum: o.raum, reserviert: treppe?.unten }; this.haeuser.push(haus); if (!o.doorW && !o.leer) this.einrichten(haus);
    if (zwei && !o.leer) { const OB = {}; for (const [k, L] of Object.entries(OP)) OB[k] = L.map((q) => (q.oben ? { ...q.oben, at: q.at } : q)); this.einrichten({ ...haus, y0: y0 + OG - 0.013, H: H - OG, doorAt: balkon ? { front: doorAt.front } : {}, OP: OB, raum: o.raumOben ?? ['schlafen', 'schlafen'], reserviert: treppe.oben, saat: 5 }); }
    this.frameColor = null;
    return { y0, H };
  }

  /** Obergeschoss: Holzdecke mit Treppenloch, gerade Treppe an der Seitenwand, Geländer, Balkon. Liefert die Flächen, die frei von Möbeln bleiben */
  _obergeschoss(f, { w, d, t, tr, OG, mat, balkon, bx, holz, zf }) {
    const D0 = 2.88, D1 = OG + 0.12, n = 14, tritt = 0.245, st = (D1 - 0.133) / n, B = 0.98, xw = w / 2 - t, xi = xw - B, dz = zf(14) < 0.5 ? 1 : -1, za = dz * (d / 2 - t - 0.92), ze = za - dz * n * tritt, zl = za + dz * 0.1, W = { surf: SURF.planks, jitter: 0.04 }, dunkel = new THREE.Color(holz).multiplyScalar(0.72).getHex();
    const box = (x0, x1, y0, y1, z0, z1, c, o) => f.box((x0 + x1) / 2, Math.min(y0, y1), (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), c, MAT.wood, o), nur = { ...W, collide: false };
    // Decke: große Fläche, dazu die Streifen vor und hinter dem Treppenloch; unten verputzt, darunter Balken
    for (const [x0, x1, z0, z1] of [[-tr * xw, tr * xi, -d / 2 + t, d / 2 - t], [tr * xi, tr * xw, dz * (d / 2 - t), zl], [tr * xi, tr * xw, ze, -dz * (d / 2 - t)]]) { box(x0, x1, D0 + 0.014, D1, z0, z1, holz, W); f.box((x0 + x1) / 2, D0, (z0 + z1) / 2, Math.abs(x1 - x0), 0.014, Math.abs(z1 - z0), mat === MAT.adobe ? 0x8f93a0 : 0xf2eee4, MAT.wood, { collide: false, shadow: false, surf: mat === MAT.adobe ? SURF.planks : SURF.anstrich }); }
    { const m = Math.max(3, Math.round(d / 1.25)); for (let i = 0; i < m; i++) { const z = -d / 2 + t + (i + 0.5) * (d - 2 * t) / m; box(-tr * xw, tr * xi, D0 - 0.13, D0, z - 0.06, z + 0.06, dunkel, { ...nur, shadow: false }); } }
    // Treppe: Setz- und Trittstufen, Wange, Handlauf mit Stäben
    for (let i = 0; i < n; i++) { const z0 = za - dz * i * tritt, z1 = z0 - dz * tritt, y = 0.133 + (i + 1) * st; box(tr * xi, tr * xw, 0.12, y - 0.035, z0 - dz * 0.025, z1 - dz * 0.025, 0xcfc6b4, { ...W, surf: SURF.paint }); if (i < n - 1) box(tr * (xi - 0.03), tr * xw, y - 0.035, y, z0 + dz * 0.012, z1, holz, W); }
    for (let i = 0; i < n - 1; i++) { const z = za - dz * (i + 0.5) * tritt, y = 0.133 + (i + 1) * st; if (y < D0 - 0.75) box(tr * (xi + 0.012), tr * (xi + 0.042), y, y + 0.86, z - 0.015, z + 0.015, dunkel, nur); }
    { const L = Math.floor((D0 - 0.88) / st) - 1, a = [za - dz * 0.5 * tritt, 0.133 + st + 0.86], b = [za - dz * (L - 0.5) * tritt, 0.133 + L * st + 0.86], len = Math.hypot(b[0] - a[0], b[1] - a[1]), g = new THREE.BoxGeometry(0.055, 0.05, len + 0.1); g.rotateX(Math.atan2(a[1] - b[1], b[0] - a[0])); const [wx, wz] = f.p(tr * (xi + 0.027), (a[0] + b[0]) / 2); this.add(this._place(g, wx, f.y0 + (a[1] + b[1]) / 2, wz, f.yaw), dunkel, 0.03, true, SURF.planks, f.yaw); box(tr * (xi - 0.03), tr * (xi + 0.06), 0.133, 1.12, za + dz * 0.0, za + dz * 0.09, dunkel, W); }
    // Geländer um das Loch
    const gel = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), m = Math.max(2, Math.round(l / 0.13)); for (let i = 0; i <= m; i++) { const x = x0 + (x1 - x0) * i / m, z = z0 + (z1 - z0) * i / m, e = i === 0 || i === m ? 0.04 : 0.014; box(x - e, x + e, D1, D1 + 0.92, z - e, z + e, dunkel, nur); } box(Math.min(x0, x1) - 0.032, Math.max(x0, x1) + 0.032, D1 + 0.9, D1 + 0.95, Math.min(z0, z1) - 0.032, Math.max(z0, z1) + 0.032, dunkel, nur); const [wx, wz] = f.p((x0 + x1) / 2, (z0 + z1) / 2); this.world.addBox(wx, f.y0 + D1, wz, Math.abs(x1 - x0) + 0.05, 0.94, Math.abs(z1 - z0) + 0.05, f.yaw, MAT.wood, { bullet: false, sight: false }); };
    gel(tr * (xi - 0.04), zl + dz * 0.04, tr * (xi - 0.04), ze); gel(tr * (xi - 0.04), zl + dz * 0.04, tr * (xw - 0.04), zl + dz * 0.04);
    if (balkon) {   // Betonplatte auf Konsolen, Stabgeländer aus Stahl
      const bw = 1.45, bt = 1.2, zv = d / 2, st2 = { surf: SURF.paint, collide: false, jitter: 0.01 }, ei = 0x2b2d2f, S = (x0, x1, y0, y1, z0, z1) => f.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, ei, MAT.metal, st2);
      f.box(bx, D1 - 0.17, zv + bt / 2, bw * 2, 0.15, bt, 0xb9b3a6, MAT.concrete); for (const s of [-1, 1]) f.box(bx + s * (bw - 0.3), D1 - 0.45, zv + 0.3, 0.16, 0.28, 0.6, 0xa8a296, MAT.concrete, { collide: false });
      for (let i = 0; i <= 24; i++) { const x = bx - bw + 0.05 + (bw * 2 - 0.1) * i / 24, e = i % 24 ? 0.007 : 0.018; S(x - e, x + e, D1 - 0.02, D1 + 0.98, zv + bt - 0.06 - e, zv + bt - 0.06 + e); } for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const z = zv + 0.03 + (bt - 0.09) * i / 10; S(bx + s * (bw - 0.05) - 0.007, bx + s * (bw - 0.05) + 0.007, D1 - 0.02, D1 + 0.98, z - 0.007, z + 0.007); }
      for (const y of [0.06, 0.98]) { S(bx - bw + 0.03, bx + bw - 0.03, D1 + y, D1 + y + 0.028, zv + bt - 0.08, zv + bt - 0.04); for (const s of [-1, 1]) S(bx + s * (bw - 0.05) - 0.02, bx + s * (bw - 0.05) + 0.02, D1 + y, D1 + y + 0.028, zv, zv + bt - 0.04); }
      const K = (x, z, sx, sz) => { const [wx, wz] = f.p(x, z); this.world.addBox(wx, f.y0 + D1 - 0.02, wz, sx, 1.03, sz, f.yaw, MAT.metal, { bullet: false, sight: false }); }; K(bx, zv + bt - 0.06, bw * 2, 0.05); for (const s of [-1, 1]) K(bx + s * (bw - 0.05), zv + bt / 2, 0.05, bt);
    }
    const q = (a, b, c, e) => [Math.min(a, b), Math.max(a, b), Math.min(c, e), Math.max(c, e)];
    return { unten: [q(tr * (xi - 0.12), tr * xw, dz * d / 2, ze - dz * 0.05), q(tr * (xi - 0.9), tr * xw, dz * d / 2, za)], oben: [q(tr * (xi - 0.12), tr * xw, dz * (d / 2 - t - 0.9), -dz * d / 2), q(tr * (xi - 0.9), tr * xw, ze + dz * 0.1, -dz * d / 2)] };
  }

  /** kleines Ziegeldach über der Haustür auf zwei Streben (haus.js) */
  _vordach(f, x, z, farbe) {
    const [wx, wz] = f.p(x, z), seed = 1 + Math.floor(Math.abs(Math.sin(wx * 3.7 + wz)) * 3); this.req.add(pultdach(`vordach:${farbe}:${seed}`, { len: 1.8, tief: 0.98, neig: 0.42, farbe, seed, streben: true }), lageM(wx, f.y0 + 2.5, wz, f.yaw));
  }

  sandbags(x, z, len, yaw, h = 1.0) {
    if (this.imHaus(x, z)) return false;
    { const c = Math.cos(yaw), sn = Math.sin(yaw); if (this._blockedSpans(x - c * len / 2, z + sn * len / 2, x + c * len / 2, z - sn * len / 2, 0.3).length) return false; }
    const y = this.ground(x, z) - 0.05;
    const RH = SACKHOCH, rows = Math.round(h / RH), f = this.frame(x, z, yaw, y), S = [], n = Math.max(1, Math.round(len / 0.62)), w = len / n, T = this.terrain;
    // Läuferverband: jede zweite Lage um einen halben Sack versetzt, die Lücken an den Enden füllt ein quer gelegter Sack. Am Hang folgt die Mauer dem Boden
    for (let r = 0; r < rows; r++) {
      const L = []; if (r % 2 && n > 1) { L.push([-len / 2 + 0.15, 1]); for (let i = 0; i < n - 1; i++) L.push([-len / 2 + (i + 1) * w, 0]); L.push([len / 2 - 0.15, 1]); } else for (let i = 0; i < n; i++) L.push([-len / 2 + (i + 0.5) * w, 0]);
      for (const [lx, quer] of L) {
        const u = this.rng(), v = this.rng(), k = this.rng(), oben = r === rows - 1; if (oben && k < 0.07 && n > 2) continue;   // hier und da fehlt oben einer
        const [wx, wz] = f.p(lx, (k - 0.5) * 0.03 * (1 + r * 0.25)), by = yaw + (quer ? Math.PI / 2 : 0) + (this.rng() - 0.5) * (oben ? 0.24 : 0.10), yy = y + r * RH;
        const col = this.world.addMesh(bagShape(), MAT.dirt, { tag: 'sandbag' }, { x: wx, y: yy, z: wz, rot: by }), q = by + (v < 0.5 ? Math.PI : 0), s = 1.0 + (v * 5 % 1) * 0.04;
        const m = new THREE.Matrix4().makeRotationY(q).scale(new THREE.Vector3(quer ? 0.9 : s * w / 0.62, 1.02, quer ? 0.86 : s)).setPosition(wx, yy, wz);
        const rq = this.req.add(oben ? 'oben' + Math.floor(u * 2) : 'sand' + Math.floor(u * 4), m, [0x8d836c, 0x978c73, 0x82785f, 0x9f947c, 0x8a8370, 0x7b7460][Math.floor(u * 36) % 6]);   // ausgeblichene Jute, jeder Sack etwas anders
        S.push({ r: rq, col, lx, reihe: r, x: wx, y: yy, z: wz, rot: by });
      }
    }
    const box = this.world.addBox(x, y, z, len, rows * RH, 0.42, yaw, MAT.dirt, { tag: 'sandbag', bullet: false }), deck = { x, z, r: len / 2, h: rows * RH, wall: true, yaw };
    this.coverSpots.push(deck); G.bewegt?.sandsaecke({ S, box, deck, x, y, z, len, yaw, h: rows * RH, rh: RH, form: bagShape() });
  }

  container(x, z, yaw, color, stack = 1, y0) {
    { const c = new THREE.Color(color), g = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; color = c.lerp(new THREE.Color(g, g, g), 0.16).multiplyScalar(0.66).getHex(); }   // Schiffslack (das Ausbleichen macht der Oberflächen-Shader)
    if (this.doorBlocked(x, z, 3.1)) return false;
    const base = y0 ?? this.ground(x, z) - 0.05;
    for (let s = 0; s < stack; s++) {
      const y = base + s * 2.6;
      this.req.add('container', lageM(x, y, z, yaw + (this.rng() < 0.5 ? Math.PI : 0)), color); this.world.addBox(x, y, z, 2.44, 2.59, 6.06, yaw, MAT.sheet);
    }
    this.coverSpots.push({ x, z, r: 3, h: 2.6 * stack, wall: true, yaw: yaw });
  }

  /** Holzkiste – zerstörbar (zerbricht nach genug Treffern/Explosion in Bretter) */
  crate(x, z, s = 1.1, yaw = 0, y0) {
    if (y0 === undefined && this.imHaus(x, z)) return false;
    if (this.doorBlocked(x, z, s * 0.72)) return false;
    const y = y0 ?? this.ground(x, z) - 0.03;
    const cover = { x, z, r: s / 2, h: s };
    this.coverSpots.push(cover);
    if (G.destruct) {
      const col = this.world.addBox(x, y, z, s, s, s, yaw, MAT.wood);
      const farbe = this.rng.pick([0xc2a071, 0xb08d5c, 0xcdae80]); G.destruct.add('crate', x, y, z, s, s, s, yaw, farbe, 9000 * s * s * s, [col], { cover, req: this.req.add('kiste', lageM(x, y, z, yaw, s), farbe) });
      return;
    }
    this.box(x, y, z, s, s, s, yaw, 0x9c7a48, MAT.wood);
  }

  barrel(x, z, color = 0x3d6a8a) {
    if (this.imHaus(x, z)) return false;
    if (this.doorBlocked(x, z, 0.32)) return false;
    const y = this.ground(x, z) - 0.02, c = new THREE.Color(color), M = lageM(x, y, z, Math.abs(Math.sin(x * 9.1 + z * 5.7)) * 6.28);
    if (c.r > c.g * 2) { this._gas('benzinfass', x, y, z, M, 0x9a1f1a); return; }   // rote Fässer: Kraftstoff, explodieren bei Beschuss
    const r = this.req.add(Math.abs(Math.sin(x * 3.3 + z * 7.9)) < 0.22 ? 'rostfass' : 'fass', M, color); r.col = this.world.addCyl(x, y, z, 0.293, 0.88, MAT.metal, { tag: 'barrel' }); this._bewegt('fass', r, [r.col], MAT.metal, 'barrel');
  }

  // ---------------------------------------------------------------- Gasflaschen und Gasbehälter (world/gas.js): explodieren bei Beschuss
  _gas(art, x, y, z, M, farbe, cols = null, wrack = null) {
    const A = GAS[art], r = this.req.add(art, M, farbe);
    if (!cols) { cols = [this.world.addCyl(x, y, z, A.r, A.h, MAT.sheet, { tag: art === 'benzinfass' ? 'barrel' : 'gas' })]; }
    if (!G.destruct) return null; return G.destruct.add('gas', x, y, z, A.r * 2, A.h, A.r * 2, 0, farbe, A.hp, cols, { req: r, gas: A, farbe, wrack });
  }
  /** Einzelne Gasflasche: art 'propan' (11 kg) oder 'hochflasche' (50 l). y = Standhöhe (sonst Gelände) */
  gasflasche(x, z, art = 'propan', farbe = null, y = null) {
    if (this.doorBlocked(x, z, 0.16)) return false; const R = Math.abs(Math.sin(x * 12.7 + z * 4.1) * 97.3) % 1; y = y ?? this.ground(x, z) - 0.015;
    return this._gas(art, x, y, z, lageM(x, y, z, R * 6.28), farbe ?? (art === 'propan' ? [0x9aa0a3, 0x9aa0a3, 0xa3261c, 0x2f5f94][(R * 4) | 0] : 0x8b9196));
  }
  /** gemodelten Gegenstand ohne eigene Kollision aufstellen (y = Höhe, sonst Gelände) */
  requisite(art, x, z, yaw = 0, farbe = null, y = null, s = 1) { return this.req.add(art, lageM(x, y ?? this.ground(x, z), z, yaw, s), farbe ?? 0xffffff); }
  /** ebenen, freien Platz für ein Rechteck w × d nahe (x,z) suchen: [x, z, höchster, tiefster Eckpunkt] oder null */
  _platz(x, z, w, d, yaw, hub, weit = 5) {
    const c = Math.cos(yaw), s = Math.sin(yaw), R = Math.hypot(w, d) / 2;
    const frei = (px, pz) => !this.doorBlocked(px, pz, R) && !this.houseRects.some((h) => { const hc = Math.cos(h.yaw), hs = Math.sin(h.yaw), dx = px - h.cx, dz = pz - h.cz; return Math.abs(dx * hc - dz * hs) < h.w / 2 + R * 0.8 && Math.abs(dx * hs + dz * hc) < h.d / 2 + R * 0.8; });
    for (let r = 0; r <= weit; r += 0.7) for (let k = 0; k < (r ? 12 : 1); k++) {
      const px = x + Math.cos(k * 0.5236) * r, pz = z + Math.sin(k * 0.5236) * r; if (!frei(px, pz)) continue;
      const g = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, 0]].map(([a, b]) => this.ground(px + a * c + b * s, pz - a * s + b * c)), hi = Math.max(...g), lo = Math.min(...g); if (hi - lo <= hub) return [px, pz, hi, lo];
    }
    return null;
  }
  /** Lagergestell mit n Propanflaschen (Rückwand bei -z) */
  gasgestell(x, z, yaw = 0, n = 7) {
    const P = this._platz(x, z, 1.26, 0.7, yaw, 0.14); if (!P) return false; [x, z] = P; const f = this.frame(x, z, yaw, 0);
    const y = P[2] - 0.04, M = lageM(x, y, z, yaw); this.req.add('gestell', M, 0x2f6b4a);
    this.world.addMesh(trefferform('gestell', [['gas', 'gestell', 0, 0]]), MAT.metal, { sight: false }, { m: M }); this.world.addBox(x, y, z, 1.28, 1.7, 0.74, yaw, MAT.metal, { bullet: false, sight: false });
    for (let i = 0; i < n; i++) { const [a, b] = f.p(-0.45 + (i % 4) * 0.3, i < 4 ? -0.16 : 0.16); this._gas('propan', a, y + 0.122, b, lageM(a, y + 0.122, b, yaw + (i % 4) - 1.4), i % 3 === 1 ? 0xa3261c : 0x9aa0a3); }
    this.coverSpots.push({ x, z, r: 0.6, h: 1.7 }); return true;
  }
  /** Stehender Lagertank (Radius r, Höhe h bis zum Dachrand) – explodiert nicht, zeigt nur Einschüsse */
  lagertank(x, z, r, h, farbe = 0xd9d6cc) {
    const y = this.ground(x, z) - 0.15; this.req.add('lagertank', new THREE.Matrix4().makeRotationY(Math.abs(Math.sin(x * 3.1 + z)) * 6.28).scale(new THREE.Vector3(r, h, r)).setPosition(x, y, z), farbe);
    this.coverSpots.push({ x, z, r, h }); return this.world.addCyl(x, y, z, r * 0.998, h, MAT.sheet);
  }
  /** Güterwagen auf dem Gleis (Achse = x). y = Schienenoberkante; art 'gueterwagen' | 'kesselwagen' */
  waggon(x, y, z, art, farbe) {
    const M = lageM(x, y, z, 0), B = (dx, y0, sx, sy, sz, o) => this.world.addBox(x + dx, y + y0, z, sx, sy, sz, 0, MAT.metal, o);
    for (const dx of [-4, 4]) B(dx, 0.05, 2.7, 0.9, 2.1); B(0, 0.86, 12.4, 0.32, 2.84); this.coverSpots.push({ x, z, r: 6, h: 4, wall: true, yaw: Math.PI / 2 });
    if (art === 'gueterwagen') { this.req.add(art, M, farbe); this.world.addBox(x, y + 1.18, z, 12.1, 3.0, 2.86, 0, MAT.wood, {}); return; }
    const w = this.req.add('kesselwagenwrack', M); w.aus = true;
    const cols = [this.world.addMesh(trefferform('kesselwagen', [['bahn', 'kessel', 0, 0], ['bahn', 'kesseldom', 0, 0]]), MAT.sheet, { tag: 'gas' }, { m: M }), this.world.addBox(x, y + 1.3, z, 11, 2.7, 2.3, 0, MAT.sheet, { bullet: false, sight: false })];
    const o = this._gas('kesselwagen', x, y, z, M, farbe, cols, { req: w, form: (W) => W.addBox(x, y + 1.18, z, 10, 1.9, 2.4, 0, MAT.metal) }); if (o) o.sy = 4.2;
  }
  /** Liegender Flüssiggastank 2700 l (Achse = lokales x). Hinterlässt ein aufgerissenes Wrack, das weiter Deckung gibt */
  gastank(x, z, yaw = 0) {
    const P = this._platz(x, z, 2.2, 1.16, yaw, 0.32, 8); if (!P) return false; [x, z] = P;
    const y = P[2] - 0.03, M = lageM(x, y, z, yaw), w = this.req.add('gastankwrack', M); w.aus = true;
    const cols = [this.world.addMesh(trefferform('gastank', [['gas', 'gastank', 0, 0], ['gas', 'haube', 0, 0]]), MAT.sheet, { tag: 'gas' }, { m: M }), this.world.addBox(x, y + 0.09, z, 2.36, 1.5, 1.14, yaw, MAT.sheet, { bullet: false, sight: false })];
    this._gas('gastank', x, y, z, M, 0xe6e5de, cols, { req: w, form: (W) => W.addBox(x, y + 0.09, z, 2.0, 0.92, 1.1, yaw, MAT.sheet) }); this.houseRects.push({ cx: x, cz: z, yaw, w: 2.6, d: 1.5 }); return true;
  }

  /** Auto (Modelle limousine, gelaende, transporter aus world/modelle.js). Ohne Angabe entscheidet der Ort über die Art, Olivgrün wird Geländewagen */
  car(x, z, yaw, color = 0x8a2f2f, art = null) {
    if (this.doorBlocked(x, z, 2.3) || this.imHaus(x, z, 2.2)) return false;
    if (!art) { const c = new THREE.Color(color), h = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1; art = c.g > c.r && c.g > c.b * 1.3 ? 'gelaende' : h < 0.6 ? 'limousine' : h < 0.8 ? 'gelaende' : 'transporter'; }
    const A = AUTOS[art], Mo = modell(art), R = Mo.meta.rad, f = this.frame(x, z, yaw, 0), wb = R.v - R.h, tr = R.x * 2;
    this.belegt.push([x, z, 2.5]);
    // Auf dem Gelände abstellen: Neigung aus den vier Radaufstandspunkten; zu steile Stellen bleiben frei
    const hw4 = [[R.x, R.v], [-R.x, R.v], [R.x, R.h], [-R.x, R.h]].map(([lx, lz]) => this.ground(...f.p(lx, lz)));
    const sp = (hw4[0] + hw4[1] - hw4[2] - hw4[3]) / 2 / wb, sr = (hw4[0] + hw4[2] - hw4[1] - hw4[3]) / 2 / tr;
    if (Math.abs(sp) > 0.24 || Math.abs(sr) > 0.18) return false;
    const y = (hw4[0] + hw4[1] + hw4[2] + hw4[3]) / 4 - 0.012 - (R.v + R.h) / 2 * sp;   // Reifen stehen auf
    const qW = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan(sp), 0, Math.atan(sr))));
    const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), qW, new THREE.Vector3(1, 1, 1)), _v = new THREE.Vector3(), W = (lx, ly, lz) => _v.set(lx, ly, lz).applyMatrix4(M);
    const rq = this.req.add(art, M, color);
    if (G.destruct) G.destruct.addCar(rq, x, y + 0.72, z, yaw);
    // Laufkollision: Unterbau (vorn/hinten getrennt, folgt der Neigung) und Kabine als Quader; Geschosse treffen die sichtbare Form
    for (const [b, y0, y1, z0, z1] of A.q) { const p = W(0, y0, (z0 + z1) / 2); this.world.addBox(p.x, p.y, p.z, b, y1 - y0, z1 - z0, yaw, MAT.sheet, { tag: 'car', bullet: false }); }
    rq.col = this.world.addMesh(trefferform(art, Mo.treffer), MAT.sheet, { tag: 'car' }, { m: M });
    // Scheiben: Frontscheibe Verbundglas (Sternbruch, bleibt drin), alle übrigen Einscheiben-Sicherheitsglas (zerfällt in Krümel), Leuchtengläser ebenso.
    // Front- und Heckscheibe mit schwarzem Siebdruckrand, der nach innen in Punkten ausläuft.
    const TINT = [0.03, 0.05, 0.046, 0.26], FRIT = [0.016, 0.017, 0.019, 0.97], KLAR = [0.5, 0.53, 0.55, 0.16], mid = W(0, 1.1, -0.4).clone();
    const chamfer = (pts, d) => { const o = []; for (let i = 0; i < pts.length; i++) { const a = new THREE.Vector3(...pts[i]), p = new THREE.Vector3(...pts[(i + pts.length - 1) % pts.length]), q = new THREE.Vector3(...pts[(i + 1) % pts.length]); o.push(a.clone().addScaledVector(p.sub(a).normalize(), d).toArray(), a.clone().addScaledVector(q.sub(a).normalize(), d).toArray()); } return o; };
    const pane = (pts, tempered, frit = 0, farbe = TINT) => {
      const V = pts.map((q) => W(...q).clone()), cen = V.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(V.length);
      const nrm = new THREE.Vector3().subVectors(V[1], V[0]).cross(new THREE.Vector3().subVectors(V[2], V[0])).normalize(); if (nrm.dot(new THREE.Vector3().subVectors(cen, mid)) < 0) nrm.negate();
      const P = [], C = [], tri = (a, b, c, ca, cb, cc) => { P.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); C.push(...ca, ...cb, ...cc); };
      const inset = (k) => V.map((v) => v.clone().addScaledVector(new THREE.Vector3().subVectors(cen, v).normalize(), k));
      const I1 = frit ? inset(frit) : V, I2 = frit ? inset(frit + 0.035) : V, FADE = [0.02, 0.025, 0.026, 0.6];
      for (let i = 1; i < I2.length - 1; i++) tri(I2[0], I2[i], I2[i + 1], farbe, farbe, farbe);
      if (frit) for (let i = 0; i < V.length; i++) { const j = (i + 1) % V.length; tri(V[i], V[j], I1[j], FRIT, FRIT, FRIT); tri(V[i], I1[j], I1[i], FRIT, FRIT, FRIT); tri(I1[i], I1[j], I2[j], FADE, FADE, farbe); tri(I1[i], I2[j], I2[i], FADE, farbe, farbe); }
      if (!G.destruct) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); this.add(g, 0x24313b, 0.004, false, SURF.paint, yaw); return; }
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(C, 4));
      rg.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).map((_, i) => nrm.getComponent(i % 3)), 3));
      // Trefferform: dünnes geschlossenes Prisma (6 mm). Alle Dreiecke müssen nach außen zeigen, sonst gilt für Schüsse von einer Seite schon die Luft vor der Scheibe als Glas
      const pr = [], off = (v, k) => [v.x + nrm.x * k, v.y + nrm.y * k, v.z + nrm.z * k];
      const U = new THREE.Vector3().subVectors(V[1], V[0]).cross(new THREE.Vector3().subVectors(V[2], V[0])).dot(nrm) < 0 ? V.slice().reverse() : V;
      for (let i = 1; i < U.length - 1; i++) { pr.push(...off(U[0], 0.003), ...off(U[i], 0.003), ...off(U[i + 1], 0.003)); pr.push(...off(U[0], -0.003), ...off(U[i + 1], -0.003), ...off(U[i], -0.003)); }
      for (let i = 0; i < U.length; i++) { const a = U[i], b = U[(i + 1) % U.length]; pr.push(...off(a, 0.003), ...off(a, -0.003), ...off(b, -0.003), ...off(a, 0.003), ...off(b, -0.003), ...off(b, 0.003)); }
      const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pr, 3));
      const col = this.world.addMesh(meshShape(cg), MAT.glass, { sight: false }); if (col) col.genau = true;
      G.destruct.add('carglass', cen.x, cen.y, cen.z, 0, 0, 0, yaw, 0xffffff, 1, [col], { tempered, poly: V, normal: nrm, center: cen, geo: rg });
    };
    for (const s of Mo.meta.scheiben) pane(s.t === 'seite' ? s.p : chamfer(s.p, 0.05), s.t !== 'front', s.t === 'seite' ? 0 : 0.05);
    for (const l of Mo.meta.lampen || []) pane(l, true, 0, KLAR);
    this.coverSpots.push({ x, z, r: 2, h: 1.4, wall: true, yaw });
  }

  /** Zaun: Holz, bei grauer Farbe Maschendraht (aufbauten.js) */
  fence(x0, z0, x1, z1, color = 0x8a6d47) { const c = new THREE.Color(color), grau = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < 0.03 && c.g > 0.08; this.zaun(x0, z0, x1, z1, grau ? 0xffffff : color === 0x8a6d47 ? 0xb39470 : color, grau ? 'draht' : 'holz'); }

  /** Erhöhte Plattform mit Rampe: erdgefüllter Kasten aus Rundholz mit Bretterbrüstung (z. B. Hochsitz, Wachstellung) */
  platform(x, z, yaw, h = 1.6, size = 3.5, color = 0xb39a78) {
    if (this.doorBlocked(x, z, size * 0.75 + 1.5)) return false;
    const y = this.ground(x, z) - 0.05, f = this.frame(x, z, yaw, y), B = (lx, ly, lz, w, hh, d) => { const [u, v] = f.p(lx, lz); this.world.addBox(u, y + ly, v, w, hh, d, yaw, MAT.wood); }, k = size / 2 - 0.08;
    this.req.add(hochstand(h, size).art, lageM(x, y, z, yaw), color); B(0, 0, 0, size, h, size);
    const [rx, rz] = f.p(0, -size / 2 - 2.2); this.world.addRamp(rx, y, rz, 1.4, 4.4, yaw, 0, h, MAT.wood);
    B(0, h, k, size, 1.0, 0.1); B(-k, h, 0, 0.1, 1.0, size); B(k, h, 0, 0.1, 1.0, size); return true;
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
    G.flora = this.flora.finish(scene, far, this.world); G.flora.fall = new Baumfall(G.flora);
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
    this.req.finish(scene);
    return out;
  }
}
Object.assign(Builder.prototype, AUFBAUTEN, LEBEN, GROSSBAUTEN);
