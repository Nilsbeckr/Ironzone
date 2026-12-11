import * as THREE from 'three';
import { G } from '../../core/context.js';
import { createWorld, sandbagFort, makeRng, makeNoise, MAT } from './common.js';

const FIRE_Z = 230;

/** Pendelnde Stahlscheibe: echte Drehimpuls-Übertragung beim Treffer */
class SteelTarget {
  constructor(x, pivotY, z, size, L) {
    this.p = new THREE.Vector3(x, pivotY, z); this.size = size; this.L = L;
    this.m = 10 + size * 12;                  // kg
    this.I = this.m * L * L + this.m * size * size / 12;
    this.th = 0; this.w = 0;
    this.grp = new THREE.Group(); this.grp.position.copy(this.p);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(size, size, 0.02), new THREE.MeshStandardMaterial({ color: 0xf0f0ea, flatShading: true }));
    plate.position.y = -L; plate.castShadow = true; this.grp.add(plate);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(size * 0.18, 12), new THREE.MeshBasicMaterial({ color: 0xd03030 }));
    dot.position.set(0, -L, 0.012); this.grp.add(dot);
    const chainM = new THREE.MeshStandardMaterial({ color: 0x555555 });
    for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.02, L - size / 2, 0.02), chainM); c.position.set(s * size * 0.35, -(L - size / 2) / 2, 0); this.grp.add(c); }
    G.scene.add(this.grp);
    this.flash = 0; this.plate = plate;
  }
  raycast(ox, oy, oz, dx, dy, dz, maxT) {
    // Strahl ins lokale System (Drehung um X um -th, Ursprung = Scheibenmitte)
    const c = Math.cos(-this.th), s = Math.sin(-this.th);
    const rx = ox - this.p.x, ry0 = oy - this.p.y, rz0 = oz - this.p.z;
    const ry = ry0 * c - rz0 * s + this.L, rz = ry0 * s + rz0 * c;
    const ey = dy * c - dz * s, ez = dy * s + dz * c;
    const h = [this.size / 2, this.size / 2, 0.012], o = [rx, ry, rz], d = [dx, ey, ez];
    let t0 = 0, t1 = maxT;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(d[k]) < 1e-9) { if (Math.abs(o[k]) > h[k]) return -1; continue; }
      let a = (-h[k] - o[k]) / d[k], b = (h[k] - o[k]) / d[k]; if (a > b) { const t = a; a = b; b = t; }
      t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return -1;
    }
    return t0;
  }
  onHit(x, y, z, b, E, dx, dy, dz) {
    const J = b.ammo.mass * b.vel.length() * 1.6; // Geschoss + Splitter-Rückprall
    const rx = x - this.p.x, ry = y - this.p.y, rz = z - this.p.z;
    const tx = ry * (dz * J) - rz * (dy * J);
    this.w += tx / this.I;
    this.flash = 0.15;
    G.effects.impact(x, y, z, -dx, -dy, -dz, MAT.metal, E * 0.5, b, true);
    // Hall: helles „Pling“ mit Laufzeitverzögerung (Audio berechnet die Verzögerung über die Entfernung)
    if (G.audio && G.audio.ctx) { G.audio.budget = Math.max(G.audio.budget, 1); G.audio.impact('metal', x, y, z, 3000); }
  }
  update(dt) {
    const n = 4, h = dt / n;
    for (let i = 0; i < n; i++) { const a = -(9.81 / this.L) * Math.sin(this.th) - 0.35 * this.w; this.w += a * h; this.th += this.w * h; }
    this.grp.rotation.x = this.th;
    if (this.flash > 0) { this.flash -= dt; this.plate.material.color.setHex(this.flash > 0 ? 0xffd27a : 0xf0f0ea); }
  }
}

function label(text, x, y, z) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#f5f1e6'; ctx.fillRect(0, 0, 256, 96); ctx.fillStyle = '#222';
  ctx.font = 'bold 64px Rajdhani, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 128, 52);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }));
  m.position.set(x, y, z); G.scene.add(m);
}

export function buildRange(seed = 3) {
  const size = 560, H = size / 2;
  const rng = makeRng(seed), noise = makeNoise(seed);
  const wind = { x: rng.range(-4, 4), z: rng.range(-1, 1) };
  G.wind = wind;
  const height = (x, z) => {
    let y = noise(x * 0.01, z * 0.01) * 0.3;
    const side = Math.max(0, Math.abs(x) - 40); y += side * side * 0.004; // Wälle an den Seiten
    if (z < FIRE_Z - 440) y += (FIRE_Z - 440 - z) * 0.35; // Kugelfang
    return y;
  };
  const color = (x, z, y, slope) => {
    const n = noise(x * 0.2, z * 0.2) * 0.5 + 0.5;
    if (Math.abs(x) < 2 && z < FIRE_Z) return 0x9a8a62;
    if (slope > 0.25) return 0x7a6a4c;
    return n > 0.5 ? 0x77a048 : 0x6f9842;
  };
  const { b } = createWorld({ size, res: 140, height, color, seed });
  // Schützenstand
  const gy = b.ground(0, FIRE_Z);
  b.box(0, gy, FIRE_Z + 3, 30, 0.15, 6, 0, 0x8c8577, MAT.concrete);
  b.box(0, gy + 3, FIRE_Z + 3, 30, 0.2, 6, 0, 0x6d5a45, MAT.wood);
  for (const x of [-15, 15]) for (const z of [0.2, 5.8]) b.box(x, gy, FIRE_Z + z, 0.25, 3, 0.25, 0, 0x6d5a45, MAT.wood);
  for (let i = -2; i <= 2; i++) { b.box(i * 5, gy, FIRE_Z - 0.6, 1.6, 0.95, 0.8, 0, 0x8a6a45, MAT.wood); b.sandbags(i * 5, FIRE_Z - 0.6, 1.4, 0, 0.25); }
  // Stahlziele auf Gestellen
  const dists = [25, 50, 100, 200, 300, 400, 500];
  dists.forEach((d, i) => {
    const x = (i - 3) * 5.5, z = FIRE_Z - d, y = b.ground(x, z);
    const size = d <= 100 ? 0.5 : d <= 200 ? 0.7 : d <= 300 ? 0.9 : d <= 400 ? 1.1 : 1.3;
    const top = y + 1.4 + size;
    for (const s of [-1, 1]) b.box(x + s * (size / 2 + 0.4), y, z, 0.15, top - y + 0.1, 0.15, 0, 0x5a4a3a, MAT.wood);
    b.box(x, top, z, size + 1.0, 0.12, 0.12, 0, 0x5a4a3a, MAT.wood);
    G.targets.push(new SteelTarget(x, top, z, size, 0.35 + size / 2));
    label(`${d} m`, x, y + 0.5, z + 0.4);
    b.sandbags(x, z + 1.2, size + 1, 0, 0.5);
  });
  // Durchschuss-Station (30 m): Holz, Blech, Sandsäcke, Beton
  const pz = FIRE_Z - 30;
  b.box(16, b.ground(16, pz), pz, 1.6, 1.8, 0.1, 0, 0x9c7a48, MAT.wood); label('Holz 10 cm', 16, 2.1, pz + 0.2);
  b.container(21, pz - 1.5, Math.PI / 2, 0x2f6a9a); label('Blech', 21, 3.2, pz + 0.1);
  b.box(27, b.ground(27, pz), pz, 1.8, 1.8, 0.25, 0, 0xb5b0a0, MAT.concrete); label('Beton 25 cm', 27, 2.1, pz + 0.2);
  b.box(31, b.ground(31, pz), pz, 1.6, 1.2, 0.45, 0, 0xb4a072, MAT.dirt); label('Erde 45 cm', 31, 1.5, pz + 0.3);
  for (const x of [16, 21, 27, 31]) G.targets.push(new SteelTarget(x, b.ground(x, pz - 6) + 2.2, pz - 6, 0.6, 0.6));
  // Windfahnen
  for (const d of [100, 200, 300, 400]) {
    const x = -30, z = FIRE_Z - d, y = b.ground(x, z);
    b.cyl(x, y, z, 0.06, 5, 0xdddddd, 6, MAT.metal);
    const f = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.03), new THREE.MeshStandardMaterial({ color: 0xff5a2a }));
    f.position.set(x, y + 4.6, z); G.scene.add(f);
    const ang = Math.atan2(-G.wind.z, G.wind.x);
    f.rotation.y = ang; f.position.x += Math.cos(ang) * 0.9; f.position.z -= Math.sin(ang) * 0.9;
  }
  // Bäume hinter dem Kugelfang
  for (let i = 0; i < 160; i++) b.tree(rng.range(-H + 20, H - 20) * (rng() < 0.5 ? 1 : 1), rng() < 0.5 ? rng.range(-H + 10, FIRE_Z - 460) : rng.range(FIRE_Z + 20, H - 10), rng.range(0.9, 1.4), rng() < 0.6 ? 'pine' : 'oak');
  for (let i = 0; i < 120; i++) { const s = rng() < 0.5 ? -1 : 1; b.tree(s * rng.range(50, H - 10), rng.range(-H + 10, H - 10), rng.range(0.9, 1.4), rng() < 0.6 ? 'pine' : 'oak'); }
  sandbagFort(b, -12, FIRE_Z - 150, 3.2, 0, 1);

  return {
    id: 'range', name: 'Schießstand', size, points: [], bases: [{ x: 0, z: FIRE_Z + 2, yaw: 0 }, { x: 0, z: FIRE_Z + 2, yaw: 0 }], cover: b.coverSpots, builder: b, viewDist: 300,
    bounds: { minX: -40, maxX: 40, minZ: FIRE_Z - 520, maxZ: FIRE_Z + 8 },
    env: { sky: 0x86b8e6, horizon: 0xe2ecf2, fog: 0xd2dee6, fogNear: 150, fogFar: 700, sun: 0xfff2dd, sunI: 2.5, hemiSky: 0xcfe3ff, hemiGround: 0x5e6a3a, hemiI: 1.15, sunDir: [0.628, 0.681, 0.377], skyImg: 'kloofendal_43d_clear', skyU: 0.5996, skySpread: 0.25, skyGain: 1.25 },
    wind,
    spawnFixed: { x: 0, z: FIRE_Z + 1.2, yaw: 0 },
  };
}
