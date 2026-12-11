import * as THREE from 'three';
import { G } from '../core/context.js';
import { Weapon } from '../combat/weapons.js';
import { MAT } from '../world/physics.js';
import { paint, mergeGeoms, rand } from '../core/utils.js';

// Battle Royale: Munitionskisten mit Beute und schrumpfende Zone.

/** Beutetabelle (Gewichte = Häufigkeit) */
const LOOT = [['mp', 11], ['schrot', 9], ['ak', 10], ['sturmgewehr', 9], ['kampfgewehr', 6], ['bullpup', 6], ['dmr', 4], ['mg', 3], ['sniper', 2], ['amr', 1]];
function pickLoot() {
  const tot = LOOT.reduce((a, l) => a + l[1], 0);
  let r = Math.random() * tot;
  for (const [id, w] of LOOT) if ((r -= w) < 0) return id;
  return 'ak';
}

function crateGeo() {
  const parts = [];
  const add = (sx, sy, sz, x, y, z, c) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z); parts.push(paint(g, c, 0.02)); };
  add(0.9, 0.4, 0.5, 0, 0.2, 0, 0x4d5a36);                                   // Kasten (oliv)
  for (const x of [-0.3, 0.3]) add(0.05, 0.402, 0.505, x, 0.2, 0, 0x2f3424); // Spannbänder
  for (const s of [-1, 1]) add(0.12, 0.04, 0.04, s * 0.46, 0.3, 0, 0x22251c);  // Tragegriffe
  add(0.5, 0.12, 0.005, 0, 0.22, 0.2525, 0xd8d4c4);                          // Beschriftungsfeld
  return mergeGeoms(parts);
}
function lidGeo() {
  const g = paint(new THREE.BoxGeometry(0.92, 0.07, 0.52), 0x56643c, 0.02); g.translate(0, 0.035, 0.26); // Scharnier hinten (z = 0)
  return g;
}

/** Munitionskisten: zu öffnen mit F (Bots im Vorbeigehen). Inhalt: Waffe (als Bodenbeute), dazu ggf. Verband, Weste, Granate */
export class LootCrates {
  constructor(scene, count) {
    this.list = [];
    const spots = [];
    const M = G.map;
    // in Gebäuden (Grundriss aus den Deckungsdaten), an Kartenpunkten, sonst verstreut
    for (const c of M.cover) if (c.building && c.w) {
      const n = Math.random() < 0.5 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const lx = rand(-1, 1) * Math.max(0.2, c.w / 2 - 0.9), lz = rand(-1, 1) * Math.max(0.2, c.d / 2 - 0.9), cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
        spots.push({ x: c.x + lx * cs + lz * sn, z: c.z - lx * sn + lz * cs, inside: true, yaw: c.yaw + (Math.random() < 0.5 ? 0 : Math.PI / 2) });
      }
    }
    const wl0 = (M.waterLevel ?? -99) + 0.3;
    for (const p of M.points || []) for (let i = 0; i < (p.loot ?? 3); i++) { const q = G.nav.randomNear(p.x, p.z, p.r); if (G.terrain.heightAt(q.x, q.z) > wl0) spots.push({ x: q.x, z: q.z, yaw: rand(0, 6.28) }); }
    const B = M.bounds, wl = (M.waterLevel ?? -99) + 0.4;
    let guard = 0;
    while (spots.length < count && guard++ < count * 8) { const q = G.nav.randomNear(rand(B.minX, B.maxX) * 0.94, rand(B.minZ, B.maxZ) * 0.94, 20); if (G.terrain.heightAt(q.x, q.z) > wl && G.nav.walkableAt(q.x, q.z)) spots.push({ x: q.x, z: q.z, yaw: rand(0, 6.28) }); }
    // zu dicht liegende Kisten aussortieren
    const sel = [];
    for (const s of spots.sort(() => Math.random() - 0.5)) { if (sel.length >= count) break; if (sel.every((o) => Math.hypot(o.x - s.x, o.z - s.z) > 3)) sel.push(s); }
    this.body = new THREE.InstancedMesh(crateGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }), sel.length);
    this.lid = new THREE.InstancedMesh(lidGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true }), sel.length);
    for (const m of [this.body, this.lid]) { m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    sel.forEach((s, i) => {
      const y = G.world.groundHeight(s.x, s.z, G.terrain.heightAt(s.x, s.z) + 4);
      const c = { x: s.x, y, z: s.z, yaw: s.yaw, open: 0, opened: false, idx: i };
      c.col = G.world.addBox(s.x, y, s.z, 0.9, 0.47, 0.5, s.yaw, MAT.wood);
      this.list.push(c); this._place(c);
    });
    this.body.computeBoundingSphere(); this.lid.computeBoundingSphere();
  }

  _place(c) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.yaw), m = new THREE.Matrix4();
    m.compose(new THREE.Vector3(c.x, c.y, c.z), q, new THREE.Vector3(1, 1, 1)); this.body.setMatrixAt(c.idx, m);
    // Deckel: Scharnier an der Rückkante, klappt beim Öffnen nach hinten
    const hinge = new THREE.Vector3(0, 0.4, -0.25).applyQuaternion(q).add(new THREE.Vector3(c.x, c.y, c.z));
    const lq = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -c.open * 1.9));
    m.compose(hinge, lq, new THREE.Vector3(1, 1, 1)); this.lid.setMatrixAt(c.idx, m);
    this.body.instanceMatrix.needsUpdate = true; this.lid.instanceMatrix.needsUpdate = true;
  }

  nearestClosed(x, z, maxD = 1e9, filter) {
    let best = null, bd = maxD;
    for (const c of this.list) { if (c.opened || (filter && !filter(c))) continue; const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = c; } }
    return best ? { c: best, d: bd } : null;
  }

  /** Kiste öffnen: Waffe liegt danach auf der Kiste, Kleinteile gehen direkt an den Öffnenden */
  open(c, s) {
    if (c.opened) return;
    c.opened = true;
    const w = new Weapon(pickLoot());
    w.reserve = Math.round(w.def.mag * (1 + Math.random() * 1.5));
    const pos = new THREE.Vector3(c.x, c.y + 0.5, c.z);
    const p = G.pickups.drop(w, pos, new THREE.Vector3(0, 0.6, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, c.yaw + Math.PI / 2, Math.PI / 2)));
    if (p) p.loot = true;
    const got = [];
    if (Math.random() < 0.45) { s.medkits = (s.medkits || 0) + 1; got.push('Verband'); }
    if (Math.random() < 0.22 && (s.armor || 0) < 60) { s.armor = 100; got.push('Schutzweste'); }
    if (Math.random() < 0.3) { s.grenades.frag++; got.push('Handgranate'); }
    for (const ow of s.weapons) if (ow && Math.random() < 0.6) { ow.reserve = Math.min(ow.def.reserve, ow.reserve + ow.def.mag); }
    if (s.isPlayer && G.hud) G.hud.notify(`Kiste geöffnet: ${w.def.name}${got.length ? ' · ' + got.join(', ') : ''}`, 'good');
    if (G.audio) G.audio.breakSound('crack', c.x, c.y + 0.4, c.z);
  }

  update(dt) {
    for (const c of this.list) if (c.opened && c.open < 1) { c.open = Math.min(1, c.open + dt * 3); this._place(c); }
    // Bots öffnen Kisten im Vorbeigehen
    for (const s of G.soldiers) {
      if (!s.alive || s.isPlayer) continue;
      const n = this.nearestClosed(s.pos.x, s.pos.z, 1.7);
      if (n) this.open(n.c, s);
    }
  }
}

/** Schrumpfende Zone: Wartezeit, dann Schrumpfen auf einen zufälligen Kreis innerhalb des alten; außerhalb Schaden pro Sekunde */
const PHASES = [{ wait: 80, shrink: 55, f: 0.6, dps: 1.5 }, { wait: 60, shrink: 45, f: 0.55, dps: 3 }, { wait: 50, shrink: 40, f: 0.5, dps: 5 },
  { wait: 40, shrink: 35, f: 0.45, dps: 8 }, { wait: 30, shrink: 30, f: 0.35, dps: 12 }, { wait: 25, shrink: 25, f: 0.0, dps: 20 }];

export class Zone {
  constructor(scene) {
    const size = G.terrain.size;
    this.cx = 0; this.cz = 0; this.r = G.map.zoneR ?? size * 0.72;
    this.ts = G.map.zoneTime ?? 1;   // Zeitfaktor: große Karten brauchen längere Phasen
    this.phase = 0; this.state = 'wait'; this.t = PHASES[0].wait * this.ts;
    this.from = { cx: this.cx, cz: this.cz, r: this.r };
    this.to = this._next(this.from, PHASES[0].f);
    this.acc = 0;
    const tex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(110,170,255,0)'); g.addColorStop(0.55, 'rgba(110,170,255,0.08)'); g.addColorStop(0.68, 'rgba(110,170,255,0.16)'); g.addColorStop(1, 'rgba(150,200,255,0.3)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 256); for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(200,225,255,0.07)'; x.fillRect(0, i * 42 + 10, 64, 3); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
    this.tex = tex;
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 128, 1, true), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    this.mesh.renderOrder = 3; scene.add(this.mesh);
    this._sync();
  }

  _next(c, f) {
    const r2 = c.r * f, half = G.terrain.size / 2 - 10;
    for (let i = 0; i < 40; i++) {
      const a = rand(0, 6.28), d = Math.sqrt(Math.random()) * (c.r - r2) * 0.9;
      const cx = THREE.MathUtils.clamp(c.cx + Math.cos(a) * d, -half + r2 * 0.5, half - r2 * 0.5), cz = THREE.MathUtils.clamp(c.cz + Math.sin(a) * d, -half + r2 * 0.5, half - r2 * 0.5);
      if (G.terrain.heightAt(cx, cz) > (G.map.waterLevel ?? -99) + 0.3 || r2 > 40) return { cx, cz, r: r2 };
    }
    return { cx: c.cx, cz: c.cz, r: r2 };
  }
  get dps() { return PHASES[Math.min(this.phase, PHASES.length - 1)].dps; }
  inside(x, z, m = 0) { return Math.hypot(x - this.cx, z - this.cz) < this.r - m; }

  update(dt) {
    this.t -= dt;
    if (this.state === 'wait' && this.t <= 0 && this.phase < PHASES.length) {
      this.state = 'shrink'; this.t = PHASES[this.phase].shrink * this.ts; this.from = { cx: this.cx, cz: this.cz, r: this.r };
      if (G.hud) G.hud.notify('Die Zone zieht sich zusammen!', 'bad');
    } else if (this.state === 'shrink') {
      const T = PHASES[this.phase].shrink * this.ts, k = 1 - Math.max(0, this.t) / T;
      this.cx = this.from.cx + (this.to.cx - this.from.cx) * k; this.cz = this.from.cz + (this.to.cz - this.from.cz) * k; this.r = this.from.r + (this.to.r - this.from.r) * k;
      if (this.t <= 0) {
        this.phase++;
        this.state = 'wait';
        const P = PHASES[Math.min(this.phase, PHASES.length - 1)];
        this.t = this.phase < PHASES.length ? P.wait * this.ts : 1e9;
        if (this.phase < PHASES.length) this.to = this._next({ cx: this.cx, cz: this.cz, r: this.r }, P.f);
      }
    }
    this.tex.offset.y = (G.time * 0.05) % 1;
    this._sync();
    // Schaden außerhalb
    this.acc += dt;
    if (this.acc >= 1) {
      this.acc = 0;
      for (const s of G.soldiers) if (s.alive && !this.inside(s.pos.x, s.pos.z)) s.damage(this.dps, null, { weapon: 'Zone' });
    }
  }
  _sync() { this.mesh.position.set(this.cx, 40, this.cz); this.mesh.scale.set(Math.max(0.5, this.r), 220, Math.max(0.5, this.r)); }
  dispose() { this.mesh.parent && this.mesh.parent.remove(this.mesh); }
}
