import { pegel, wasserHoehe } from '../world/wasser.js';
import * as THREE from 'three';
import { G } from '../core/context.js';
import { MAT } from '../world/physics.js';
import { gauss } from '../core/utils.js';

// ---------------------------------------------------------------- Außenballistik
const RHO = 1.225;          // Luftdichte kg/m³ (Meereshöhe, 15 °C)
const C_SOUND = 343;        // Schallgeschwindigkeit m/s
const GRAV = 9.81;
const BC_SI = 703.07;       // lb/in² -> kg/m²

// G7-Referenz-Widerstandsbeiwert über Machzahl (Langgeschosse mit Boattail)
const G7 = [[0, .120], [.8, .119], [.9, .121], [.95, .130], [.975, .150], [1, .380], [1.025, .404], [1.05, .401], [1.1, .388],
  [1.2, .358], [1.35, .334], [1.5, .314], [1.75, .296], [2, .283], [2.5, .259], [3, .241], [4, .210]];
// Kugel (Schrotposten)
const SPHERE = [[0, .47], [.7, .50], [.9, .62], [1, .72], [1.2, .80], [1.5, .82], [2.5, .80]];

function cdAt(tab, m) {
  if (m <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (m < tab[i][0]) {
    const a = tab[i - 1], b = tab[i];
    return a[1] + (b[1] - a[1]) * (m - a[0]) / (b[0] - a[0]);
  }
  return tab[tab.length - 1][1];
}

/** Munitionsdaten. bc = ballistischer Koeffizient (G7, lb/in²), pen = Durchschlagsfaktor (kleiner = besser);
 *  Wundballistik (siehe actors/wounds.js): dia = Geschossdurchmesser (mm), jl/jh = Energieabgabe im Gewebe (J/cm) langsam/schnell, vt = Geschwindigkeit, ab der das Geschoss früh kippt oder sich zerlegt */
export const AMMO = {
  '556': { name: '5,56×45 mm', mass: 0.0040, bc: 0.151, pen: 1.0, dia: 5.7, jl: 15, jh: 58, vt: 740 },
  '762': { name: '7,62×51 mm', mass: 0.0097, bc: 0.243, pen: 0.8, dia: 7.8, jl: 28, jh: 50, vt: 690 },
  '338': { name: '8,6×70 mm', mass: 0.0162, bc: 0.381, pen: 0.6, dia: 8.6, jl: 52, jh: 80, vt: 650 },
  '9mm': { name: '9×19 mm', mass: 0.0080, bc: 0.142, pen: 1.5, pistol: true, dia: 9.0, jl: 12 },
  '50ae': { name: '.50 AE', mass: 0.0194, bc: 0.18, pen: 1.2, pistol: true, dia: 12.7, jl: 22, torsoKill: true, kopf: 4.4 },   // kopf: der Druck im geschlossenen Schädel vervielfacht die Wirkung (schwere Hohlspitze)
  '57': { name: '5,7×28 mm', mass: 0.0020, bc: 0.088, pen: 0.95, dia: 5.7, jl: 13, jh: 24, vt: 620 },
  '357': { name: '.357 Magnum', mass: 0.0103, bc: 0.16, pen: 1.25, pistol: true, dia: 9.1, jl: 20 },
  '762x39': { name: '7,62×39 mm', mass: 0.0079, bc: 0.135, pen: 0.95, dia: 7.9, jl: 18, jh: 25, vt: 640 },
  '9x39': { name: '9×39 mm Unterschall', mass: 0.0162, bc: 0.24, pen: 0.72, dia: 9.2, jl: 34, jh: 40, vt: 700 },
  '127': { name: '12,7×99 mm', mass: 0.042, bc: 0.33, pen: 0.35, dia: 13, jl: 180, jh: 270, vt: 600 },
  'buck': { name: '12/70 Posten', mass: 0.0035, diam: 0.00838, sphere: true, pen: 2.4, dia: 8.4, jl: 13 },
  'slug': { name: '12/70 Flintenlaufgeschoss', mass: 0.0284, bc: 0.06, pen: 0.95, dia: 18.5, jl: 110, torsoKill: true, kopf: 1.5, slug: true, stoss: 1.7 },   // 28 g weiches Blei, 18,5 mm: pilzt auf und gibt fast alle Energie ab
  'frag': { name: 'Geschosssplitter', mass: 0.0011, bc: 0.035, pen: 3.5, dia: 5, jl: 16, frag: true },
};
for (const a of Object.values(AMMO)) {
  a.k = a.sphere ? 0.5 * RHO * Math.PI * (a.diam / 2) ** 2 / a.mass : RHO * Math.PI / (8 * a.bc * BC_SI);
  a.tab = a.sphere ? SPHERE : G7;
}

/** Verzögerung durch Luftwiderstand (Betrag) bei Geschwindigkeit v */
export function dragAccel(ammo, v) { return ammo.k * cdAt(ammo.tab, v / C_SOUND) * v * v; }

/** Flugbahntabelle für Bots & Anzeige: Abfall und Flugzeit über Distanz */
const tables = new Map();
export function ballisticTable(ammo, v0) {
  const key = ammo.name + '|' + Math.round(v0);
  if (tables.has(key)) return tables.get(key);
  const step = 5, out = { step, drop: [0], tof: [0], vel: [v0] };
  let x = 0, y = 0, vx = v0, vy = 0, t = 0, next = step;
  const h = 1 / 1000;
  while (t < 4 && x < 1000) {
    const v = Math.hypot(vx, vy), a = dragAccel(ammo, v);
    vx -= a * vx / v * h; vy -= (a * vy / v + GRAV) * h;
    x += vx * h; y += vy * h; t += h;
    if (x >= next) { out.drop.push(-y); out.tof.push(t); out.vel.push(Math.hypot(vx, vy)); next += step; }
    if (v < 60) break;
  }
  tables.set(key, out);
  return out;
}
export function tableLookup(tab, arr, d) {
  const f = d / tab.step, i = Math.floor(f);
  if (i >= arr.length - 1) return arr[arr.length - 1] * (f / (arr.length - 1));
  return arr[i] + (arr[i + 1] - arr[i]) * (f - i);
}

// ---------------------------------------------------------------- Strahl-Hilfen für Trefferzonen
export function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const fx = ox - cx, fy = oy - cy, fz = oz - cz;
  const b = fx * dx + fy * dy + fz * dz, c = fx * fx + fy * fy + fz * fz - r * r;
  const h = b * b - c;
  if (h < 0) return -1;
  const t = -b - Math.sqrt(h);
  return t >= 0 ? t : (c < 0 ? 0 : -1);
}
export function rayCapsule(ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, r) {
  const bax = bx - ax, bay = by - ay, baz = bz - az, oax = ox - ax, oay = oy - ay, oaz = oz - az;
  const baba = bax * bax + bay * bay + baz * baz, bard = bax * dx + bay * dy + baz * dz, baoa = bax * oax + bay * oay + baz * oaz;
  const rdoa = dx * oax + dy * oay + dz * oaz, oaoa = oax * oax + oay * oay + oaz * oaz;
  const a = baba - bard * bard, b = baba * rdoa - baoa * bard, c = baba * oaoa - baoa * baoa - r * r * baba;
  let h = b * b - a * c;
  if (h >= 0 && a > 1e-9) {
    const t = (-b - Math.sqrt(h)) / a, y = baoa + t * bard;
    if (y > 0 && y < baba) return t;
  }
  // Kappen
  const t1 = raySphere(ox, oy, oz, dx, dy, dz, ax, ay, az, r), t2 = raySphere(ox, oy, oz, dx, dy, dz, bx, by, bz, r);
  if (t1 < 0) return t2; if (t2 < 0) return t1; return Math.min(t1, t2);
}

// ---------------------------------------------------------------- Geschosse
const MAX_BULLETS = 900;
const _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 0, 1);

export class Ballistics {
  constructor(scene) {
    this.bullets = [];
    this.pool = [];
    const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0, -0.5);
    this.streaks = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0x9a978f, transparent: true, opacity: 0.1, depthWrite: false }), MAX_BULLETS);
    this.tracers = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a1c).multiplyScalar(2.2), toneMapped: false }), 300);
    for (const m of [this.streaks, this.tracers]) { m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    this.onShotData = null; // Callback für den Schießstand
  }

  clear() { for (const b of this.bullets) this.pool.push(b); this.bullets.length = 0; }

  /** Ein Geschoss abfeuern. dir normiert. */
  spawn(owner, ox, oy, oz, dx, dy, dz, v0, ammo, opts = {}) {
    if (this.bullets.length >= MAX_BULLETS) return null;
    const b = this.pool.pop() || { pos: new THREE.Vector3(), vel: new THREE.Vector3(), start: new THREE.Vector3(), whizzed: false };
    b.pos.set(ox, oy, oz); b.start.copy(b.pos);
    b.vel.set(dx * v0, dy * v0, dz * v0);
    if (owner && owner.vel) b.vel.add(owner.vel); // Eigenbewegung des Schützen
    b.ammo = ammo; b.owner = owner; b.team = owner ? owner.team : -1;
    b.age = 0; b.alive = true; b.tracer = !!opts.tracer; b.weapon = opts.weapon || '';
    b.pens = 0; b.ricos = 0; b.whizzed = !!opts.frag && Math.random() > 0.2; b.frameLen = 0; b.dist = 0; b.leafed = false; b.lastTag = null;
    b.tumble = false; b.frag = !!opts.frag; b.maxAge = opts.frag ? 0.45 : 5;
    b.track = opts.track ? [b.pos.clone()] : null; b.trackT = 0; b.hitPos = null; b.ziel = null; b.hitVel = 0;
    b.v0 = v0;
    this.bullets.push(b);
    return b;
  }

  update(dt) {
    const W = G.wind;
    const bs = this.bullets;
    for (let i = bs.length - 1; i >= 0; i--) {
      const b = bs[i];
      const speed0 = b.vel.length();
      const n = Math.min(10, Math.max(1, Math.ceil(speed0 * dt / 6)));
      const h = dt / n;
      const sx = b.pos.x, sy = b.pos.y, sz = b.pos.z;
      for (let k = 0; k < n && b.alive; k++) this._step(b, h, W);
      b.frameLen = Math.hypot(b.pos.x - sx, b.pos.y - sy, b.pos.z - sz);
      b.age += dt;
      if (b.alive && (b.age > b.maxAge || b.pos.y < -30 || b.vel.lengthSq() < (b.frag ? 30 * 30 : 45 * 45))) b.alive = false;
      if (!b.alive) {
        if (b.track && this.onShotData) this.onShotData(b);
        bs[i] = bs[bs.length - 1]; bs.pop(); this.pool.push(b);
      }
    }
    this._draw();
  }

  _accel(b, vx, vy, vz, W, out) {
    const rx = vx - W.x, ry = vy, rz = vz - W.z;
    const v = Math.hypot(rx, ry, rz) || 1;
    const a = dragAccel(b.ammo, v) / v * (b.tumble ? 3.5 : 1);
    out.x = -a * rx; out.y = -a * ry - GRAV; out.z = -a * rz;
  }

  _step(b, h, W) {
    // Runge-Kutta 2 (Mittelpunkt)
    const a1 = _acc1; this._accel(b, b.vel.x, b.vel.y, b.vel.z, W, a1);
    const mvx = b.vel.x + a1.x * h / 2, mvy = b.vel.y + a1.y * h / 2, mvz = b.vel.z + a1.z * h / 2;
    const a2 = _acc2; this._accel(b, mvx, mvy, mvz, W, a2);
    const px = b.pos.x, py = b.pos.y, pz = b.pos.z;
    let ex = px + mvx * h, ey = py + mvy * h, ez = pz + mvz * h;
    b.vel.x += a2.x * h; b.vel.y += a2.y * h; b.vel.z += a2.z * h;
    let segX = ex - px, segY = ey - py, segZ = ez - pz;
    const L = Math.hypot(segX, segY, segZ);
    if (L < 1e-6) return;
    const dx = segX / L, dy = segY / L, dz = segZ / L;

    // --- Welt
    const wh = G.world.raycast(px, py, pz, dx, dy, dz, L, 'bullet');
    let bestT = wh ? wh.t : L;
    let hitW = wh ? { ...wh } : null;
    // Blattwerk in Kameranähe: Blätter rieseln, Zweige lenken minimal ab
    if (!b.leafed && G.camera && G.camera.position.distanceToSquared(b.pos) < 3600) {
      const lh = G.world.raycast(px, py, pz, dx, dy, dz, bestT, 'leaf', null, false);
      if (lh) { b.leafed = true; G.effects.leaves(lh.x, lh.y, lh.z, 3 + Math.floor(Math.random() * 4)); this._deflect(b, 0.006); }
    }
    // --- Wasser: flacher Winkel -> Abpraller, sonst taucht das Geschoss ein und wird nach kurzer Strecke gestoppt
    if (G.water && dy < 0) for (const wl of pegel()) {
      if (py >= wl && py + dy * bestT < wl) {
        const tw = (py - wl) / -dy, wx = px + dx * tw, wz = pz + dz * tw;
        if (G.terrain.heightAt(wx, wz) < wl - 0.05 && (!G.map.seen || wasserHoehe(wx, wz) === wl)) { this._water(b, wx, wl, wz, dx, dy, dz); return; }
      }
    }
    // --- Soldaten (und Beinahe-Treffer)
    let hitS = null, hitZone = null;
    for (const s of G.soldiers) {
      if (!s.alive || s === b.owner) continue;
      if (s.isPlayer && !b.whizzed) this._vorbei(b, px, py, pz, dx, dy, dz, Math.min(L, bestT));
      // Beinahe-Treffer -> Unterdrückung / Überschallknall
      const cx = s.pos.x - px, cy = s.pos.y + 1.4 - py, cz = s.pos.z - pz;
      let tc = cx * dx + cy * dy + cz * dz; tc = tc < 0 ? 0 : tc > L ? L : tc;
      const qx = px + dx * tc - s.pos.x, qy = py + dy * tc - s.pos.y - 1.4, qz = pz + dz * tc - s.pos.z;
      const d2 = qx * qx + qy * qy + qz * qz;
      if (d2 > 9) continue;
      if (d2 < 6.25 && s.team !== b.team && tc < bestT) s.nearMiss(b, Math.sqrt(d2));
      const r = s.raycast(px, py, pz, dx, dy, dz, bestT);
      if (r) { bestT = r.t; hitS = s; hitZone = r.zone; }
    }
    // --- Ragdolls & Ziele
    if (G.ragdolls) { const rh = G.ragdolls.raycast(px, py, pz, dx, dy, dz, bestT); if (rh) { bestT = rh.t; hitS = null; hitW = null; this._ragHit(b, rh, dx, dy, dz); b.alive = false; return; } }
    for (const tg of G.targets) {
      const t = tg.raycast(px, py, pz, dx, dy, dz, bestT);
      if (t >= 0) { const e = 0.5 * b.ammo.mass * b.vel.lengthSq(); if (tg.onHit(px + dx * t, py + dy * t, pz + dz * t, b, e, dx, dy, dz) === 'durch') { b.pos.set(px + dx * (t + 0.01), py + dy * (t + 0.01), pz + dz * (t + 0.01)); return; } this._record(b, px + dx * t, py + dy * t, pz + dz * t); b.alive = false; return; }
    }
    if (hitS) {
      const hx = px + dx * bestT, hy = py + dy * bestT, hz = pz + dz * bestT;
      const v2 = b.vel.lengthSq(), E = 0.5 * b.ammo.mass * v2;
      const W = hitS.onBulletHit(b, E, hitZone, hx, hy, hz, dx, dy, dz);
      this._record(b, hx, hy, hz);
      // Durchschuss: Restenergie nach der Wundballistik. Durch Arm oder Bein kann das Geschoss weiter in den Rumpf gehen.
      if (W && W.through && !b.frag) {
        const skip = (hitZone === 'arm' || hitZone === 'leg') && !hitS.isPlayer ? 0.2 : 0.45;
        this._scaleEnergy(b, W.rest / E); b.tumble = true; this._deflect(b, W.rifle ? 0.07 : 0.03); b.pos.set(hx + dx * skip, hy + dy * skip, hz + dz * skip);
      } else b.alive = false;
      return;
    }
    if (hitW) { this._impact(b, hitW, dx, dy, dz); return; }
    b.pos.set(ex, ey, ez);
    b.dist += L;
    if (b.track) { b.trackT += h; if (b.trackT > 0.012) { b.trackT = 0; b.track.push(b.pos.clone()); } }
    // Kartenrand
    const M = G.world; if (b.pos.x < M.minX - 60 || b.pos.x > M.maxX + 60 || b.pos.z < M.minZ - 60 || b.pos.z > M.maxZ + 60) b.alive = false;
  }

  _scaleEnergy(b, f) { b.vel.multiplyScalar(Math.sqrt(Math.max(0, f))); }

  _record(b, x, y, z) { if (b.track) { b.track.push(new THREE.Vector3(x, y, z)); b.hitPos = new THREE.Vector3(x, y, z); b.hitVel = b.vel.length(); } }

  _ragHit(b, rh, dx, dy, dz) {
    const v = b.vel.length();
    G.ragdolls.bulletHit(rh, b, 0.5 * b.ammo.mass * v * v, v, new THREE.Vector3(b.pos.x + dx * rh.t, b.pos.y + dy * rh.t, b.pos.z + dz * rh.t), new THREE.Vector3(dx, dy, dz));
    if (G.audio) G.audio.fleshHit(b.pos.x + dx * rh.t, b.pos.y + dy * rh.t, b.pos.z + dz * rh.t, false);
  }

  /** Aufprall auf Weltgeometrie: Querschläger, Durchschlag oder Stecken bleiben */
  _impact(b, hit, dx, dy, dz) {
    const mat = hit.mat || MAT.concrete;
    const speed = b.vel.length();
    const E = 0.5 * b.ammo.mass * speed * speed;
    const cosI = -(dx * hit.nx + dy * hit.ny + dz * hit.nz); // = sin(Auftreffwinkel zur Fläche)
    const hx = hit.x, hy = hit.y, hz = hit.z;
    this._record(b, hx, hy, hz); const col = hit.col, innen = hit.innen; b.lastCol = col;   // lastCol: Einschusslöcher gehören zu diesem Körper und verschwinden mit ihm
    b.lastTag = hit.col ? hit.col.tag : null; b.lastSurf = hit.col ? hit.col.surf : undefined;
    const dest = hit.col && hit.col.dest && G.destruct ? hit.col.dest : null; if (dest) G.destruct.wer = b.owner;
    // Glas wird durchschlagen (leichte Ablenkung), Austritt hinter der Scheibe – Scheibe zerspringt
    if (mat === MAT.glass) {
      if (innen) { b.pos.set(hx + dx * 0.02, hy + dy * 0.02, hz + dz * 0.02); return; }   // Geschoss ist schon in der Scheibe: kein zweiter Sprung
      G.effects.impact(hx, hy, hz, hit.nx, hit.ny, hit.nz, mat, E * 0.2, b);
      if (dest) G.destruct.hit(dest, E, hx, hy, hz, dx, dz, dy);
      const th = Math.min(Math.max(0, hit.tExit - hit.t), 0.5) + 0.02;
      b.pos.set(hx + dx * th, hy + dy * th, hz + dz * th);
      this._scaleEnergy(b, 0.92); this._deflect(b, 0.04);
      return;
    }
    if (b.frag) { G.effects.impact(hx, hy, hz, hit.nx, hit.ny, hit.nz, mat, E, b); if (dest) G.destruct.hit(dest, E * 0.5, hx, hy, hz, dx, dz); b.alive = false; return; }
    // Querschläger: Wahrscheinlichkeit über den Auftreffwinkel zur Fläche relativ zum kritischen Winkel des Materials.
    // Runde/weiche Geschosse (Pistole, Posten) und taumelnde Geschosse prallen leichter ab.
    const theta = Math.asin(Math.min(1, Math.max(0, cosI))) * 57.2958;
    const crit = (mat.crit || 0) * (b.ammo.sphere ? 1.35 : b.ammo.pistol ? 1.2 : 1) * (b.tumble ? 1.3 : 1) * (b.frag ? 1.4 : 1);
    if (crit > 0 && b.ricos < 3 && cosI > 0 && !innen) {
      const p = theta <= crit * 0.55 ? 1 : theta >= crit * 1.25 ? 0 : 1 - (theta - crit * 0.55) / (crit * 0.7);
      if (Math.random() < p) { if (dest && dest.kind === 'gas') G.destruct.hit(dest, E * 0.7, hx, hy, hz, dx, dz); this._ricochet(b, hit, mat, theta, crit, E, dx, dy, dz); return; }
    }
    // Steiler Einschlag auf Stahl/Stein/Beton: Geschoss zerlegt sich, Splitter spritzen flach über die Oberfläche
    if (!innen && mat.hard && !b.frag && E > 900 && !b.ammo.sphere && Math.random() < (mat.steel ? 0.75 : 0.4)) this._fragments(b, hit, mat, E, dx, dy, dz);
    // Durchschlag: benötigte Energie = Kosten * Dicke (cm) * Faktor, schräger Einschuss = längerer Weg; deformierte/taumelnde Geschosse schlechter
    const thick = Math.max(0, hit.tExit - hit.t);
    const need = mat.cost * thick * 100 * b.ammo.pen * (b.tumble ? 1.8 : 1) * (b.frag ? 2 : 1);
    if (!innen) G.effects.impact(hx, hy, hz, hit.nx, hit.ny, hit.nz, mat, E, b);   // steckt das Geschoss schon im Körper, gibt es hier keine Oberfläche (sonst schwebt das Loch in der Luft)
    if (dest) {
      // Wände: geleistete Zerstörungsarbeit = Materialarbeit entlang des Schusskanals, größere Kaliber reißen größere Löcher
      const work = isFinite(need) ? need / (b.ammo.pen * (b.tumble ? 1.8 : 1) * (b.frag ? 2 : 1)) : E;
      G.destruct.hit(dest, dest.kind === 'gas' ? E : dest.kind === 'wall' ? Math.min(E, work * Math.sqrt(b.ammo.mass / 0.004)) : Math.min(E, isFinite(need) ? need : E), hx, hy, hz, dx, dz);
    }
    if (col && col.bew && !innen && G.bewegt) G.bewegt.treffer(col.bew, hx, hy, hz, dx, dy, dz, b.ammo.mass * speed * (isFinite(need) && E > need ? Math.max(0.35, 1 - Math.sqrt((E - need) / E)) : 1), isFinite(need) ? Math.min(E, need * 1.5 + 250) : E, hit.nx, hit.ny, hit.nz);
    if (isFinite(need) && E > need && thick < 3) {
      const rest = (E - need) / E;
      this._scaleEnergy(b, rest);
      this._deflect(b, (1 - rest) * 0.12);
      const ox = hx + dx * (thick + 0.02), oy = hy + dy * (thick + 0.02), oz = hz + dz * (thick + 0.02);
      b.pos.set(ox, oy, oz);
      b.pens++;
      if (thick > 0.12 || (thick > 0.04 && Math.random() < 0.6)) b.tumble = true;   // nach dickem Ziel taumelt das Geschoss
      if (thick > 0.03) { const q = G.world.austritt(col, ox, oy, oz, dx, dy, dz); if (q) G.effects.impact(q.x, q.y, q.z, q.nx, q.ny, q.nz, mat, E * rest * 0.6, b, false, true); }   // Austrittsloch genau auf der Rückseite
      return;
    }
    b.alive = false;
  }

  /** Abpraller: flacherer Abgangswinkel (harte Flächen) bzw. Aufsteigen aus dem Boden (weiche), Streuung in der Fläche,
   *  Geschwindigkeitsverlust abhängig vom Winkel, danach taumelnd (hoher Luftwiderstand, schlechterer Durchschlag) */
  _ricochet(b, hit, mat, theta, crit, E, dx, dy, dz) {
    const n = _n.set(hit.nx, hit.ny, hit.nz), dn = dx * n.x + dy * n.y + dz * n.z;
    const t = _t.set(dx - dn * n.x, dy - dn * n.y, dz - dn * n.z);
    if (t.lengthSq() < 1e-8) t.set(1, 0, 0).cross(n);
    t.normalize();
    const bn = _bn.copy(n).cross(t);
    const soft = !!mat.soft, f = Math.min(1, theta / crit);
    const out = (soft ? theta * (0.6 + Math.random() * 0.9) + 1 + Math.random() * 3 : theta * (0.25 + Math.random() * 0.4)) / 57.2958;
    const psi = gauss() * (soft ? 0.17 : 0.08);
    const speed = b.vel.length() * (soft ? 0.65 - 0.35 * f : 0.86 - 0.36 * f) * (0.9 + Math.random() * 0.12);
    const c = Math.cos(out), sOut = Math.sin(out), cp = Math.cos(psi), sp = Math.sin(psi);
    b.vel.set((t.x * cp + bn.x * sp) * c + n.x * sOut, (t.y * cp + bn.y * sp) * c + n.y * sOut, (t.z * cp + bn.z * sp) * c + n.z * sOut).multiplyScalar(speed);
    b.pos.set(hit.x + n.x * 0.02, hit.y + n.y * 0.02, hit.z + n.z * 0.02);
    b.ricos++; b.tumble = true;
    G.effects.impact(hit.x, hit.y, hit.z, hit.nx, hit.ny, hit.nz, mat, E * (soft ? 0.6 : 0.4), b, true, false, t);
    if (G.audio) G.audio.ricochet(hit.x, hit.y, hit.z, mat.steel ? 2 : mat.hard ? 1 : 0, b);
    // auf Stahl zerbricht ein Teil der Geschosse beim Abprallen
    if (mat.steel && !b.frag && E > 1200 && Math.random() < 0.35) this._fragments(b, hit, mat, E * 0.6, dx, dy, dz);
  }

  /** Fliegt das Geschoss in diesem Schritt am Kopf des Spielers vorbei (bis 7 m)? Dann hört er es: Überschall knallt, langsamere zischen */
  _vorbei(b, px, py, pz, dx, dy, dz, weit) {
    const c = G.camera && G.camera.position; if (!c || !G.audio) return; const t = (c.x - px) * dx + (c.y - py) * dy + (c.z - pz) * dz; if (t <= 0 || t >= weit) return;
    const x = px + dx * t, y = py + dy * t, z = pz + dz * t, d = Math.hypot(x - c.x, y - c.y, z - c.z); if (d > 7) return;
    b.whizzed = true; G.audio.whiz(b.vel.length() > 343, d, { x, y, z }, b);
  }

  /** Geschosssplitter (Spall): 2–5 leichte Teile, flach über die Oberfläche gestreut, können noch verletzen */
  _fragments(b, hit, mat, E, dx, dy, dz) {
    if (this.bullets.length > MAX_BULLETS - 8) return;
    const n = _n.set(hit.nx, hit.ny, hit.nz), dn = dx * n.x + dy * n.y + dz * n.z;
    const r = _t.set(dx - 2 * dn * n.x, dy - 2 * dn * n.y, dz - 2 * dn * n.z);   // gespiegelte Richtung
    const cnt = 2 + Math.floor(Math.random() * 4), v0 = Math.sqrt(2 * E / b.ammo.mass);
    for (let i = 0; i < cnt; i++) {
      const vx = r.x + gauss() * 0.6 - n.x * 0.55, vy = r.y + gauss() * 0.6 - n.y * 0.55, vz = r.z + gauss() * 0.6 - n.z * 0.55;   // eher entlang der Fläche
      let fx = vx + n.x * 0.12, fy = vy + n.y * 0.12, fz = vz + n.z * 0.12;
      const dot = fx * n.x + fy * n.y + fz * n.z; if (dot < 0.05) { fx -= n.x * (dot - 0.05); fy -= n.y * (dot - 0.05); fz -= n.z * (dot - 0.05); }
      const L = Math.hypot(fx, fy, fz) || 1;
      const fb = this.spawn(b.owner, hit.x + n.x * 0.03, hit.y + n.y * 0.03, hit.z + n.z * 0.03, fx / L, fy / L, fz / L, v0 * (0.25 + Math.random() * 0.3), AMMO.frag, { frag: true, weapon: b.weapon });
      if (fb) { fb.tumble = true; if (b.owner && b.owner.vel) fb.vel.sub(b.owner.vel); }
    }
    G.effects.sparkBurst(hit.x, hit.y, hit.z, hit.nx, hit.ny, hit.nz, mat.steel ? 18 : 8, r);
  }

  /** Wassertreffer: Abpraller unter ca. 7° (Posten/Pistole mehr), sonst Eintauchen und Stopp nach kurzer Strecke */
  _water(b, x, y, z, dx, dy, dz) {
    const theta = Math.asin(Math.min(1, -dy)) * 57.2958;
    const crit = 7 * (b.ammo.sphere ? 1.6 : b.ammo.pistol ? 1.3 : 1);
    const E = 0.5 * b.ammo.mass * b.vel.lengthSq();
    this._record(b, x, y, z);
    G.effects.splash(x, y, z, Math.min(1.6, 0.4 + E / 2500), dx, dz, theta < crit);
    if (G.audio) G.audio.impact('water', x, y, z, E);
    if (theta < crit && b.ricos < 3 && Math.random() < 1.2 - theta / crit) {
      const out = theta * (0.5 + Math.random() * 0.6) / 57.2958, h = Math.hypot(dx, dz) || 1;
      const psi = gauss() * 0.06, c = Math.cos(psi), s2 = Math.sin(psi), ux = dx / h, uz = dz / h;
      const speed = b.vel.length() * (0.7 + Math.random() * 0.15);
      b.vel.set((ux * c - uz * s2) * Math.cos(out), Math.sin(out), (uz * c + ux * s2) * Math.cos(out)).multiplyScalar(speed);
      b.pos.set(x, y + 0.03, z); b.ricos++; b.tumble = true;
      if (G.audio) G.audio.ricochet(x, y, z, 0, b);
      return;
    }
    b.alive = false;
  }

  _deflect(b, ang) {
    const s = b.vel.length();
    b.vel.x += gauss() * ang * s; b.vel.y += gauss() * ang * s; b.vel.z += gauss() * ang * s;
    b.vel.setLength(s);
  }

  _draw() {
    let ns = 0, nt = 0;
    for (const b of this.bullets) {
      if (b.age < 0.012 || b.frag) continue; // nicht direkt vor der Mündung zeichnen; Splitter unsichtbar
      // Ein Geschoss ist im Flug praktisch unsichtbar. Nur quer vorbeifliegende (fremde) hinterlassen einen hauchdünnen Schlieren; eigene sah man von hinten als helle Bildpunkte
      _d.copy(b.vel).normalize(); if (!b.tracer && (b.owner === (G.player && G.player.s) || (G.camera && Math.abs(_s.subVectors(b.pos, G.camera.position).normalize().dot(_d)) > 0.9))) continue;
      _q.setFromUnitVectors(_up, _d);
      const len = Math.min(b.frameLen * (b.tracer ? 0.9 : 0.6), b.tracer ? 14 : 8, b.dist);
      if (len < 0.05) continue;
      // Box zeigt entlang -Z; Ursprung am vorderen Ende -> Rotation so, dass -Z = -Flugrichtung
      if (b.tracer && nt < 300) {
        _s.set(0.02, 0.02, len); _m.compose(b.pos, _q, _s); this.tracers.setMatrixAt(nt++, _m);
      } else if (ns < MAX_BULLETS) {
        _s.set(0.012, 0.012, len); _m.compose(b.pos, _q, _s); this.streaks.setMatrixAt(ns++, _m);
      }
    }
    this.streaks.count = ns; this.tracers.count = nt;
    this.streaks.instanceMatrix.needsUpdate = true; this.tracers.instanceMatrix.needsUpdate = true;
  }
}
const _acc1 = { x: 0, y: 0, z: 0 }, _acc2 = { x: 0, y: 0, z: 0 };
const _n = new THREE.Vector3(), _t = new THREE.Vector3(), _bn = new THREE.Vector3();
export { C_SOUND, GRAV };
