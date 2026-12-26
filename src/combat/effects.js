import { anlegen, haltAttribute, schneide, tragweite, tuch, tuchNeu, umkreis } from './halt.js';
import * as THREE from 'three';
import { G } from '../core/context.js';
import { MAT } from '../world/physics.js';
import { SURF } from '../world/surface.js';
import { rand } from '../core/utils.js';
import { SoftParticles, makeTextures, TEX } from './particles.js';
import { starTexture } from '../actors/viewmodel.js';
import { Blood } from './blood.js';
import { WorldCasings } from './casings.js';
import { WorldFlashes, schussKraft } from './muzzle.js';
import { GlassFX } from './glass.js';
import { Brand } from './feuer.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _e = new THREE.Euler(), _c = new THREE.Color(), _z = new THREE.Vector3(0, 0, 1), _n = new THREE.Vector3(), _w = new THREE.Vector3();
const col = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);

/** Partikel, Einschusslöcher, Mündungsfeuer, Hülsen, Magazine, Explosionen, Rauch */
/** Bruchstück: Würfel mit gebrochenen, ungleichmäßigen Ecken statt eines sauberen Quaders (44 Dreiecke) */
function brocken() {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2), P = g.attributes.position, h = (a, b, c, k) => { const s = Math.sin(a * 12.9 + b * 78.2 + c * 37.7 + k * 17.3) * 43758.5; return s - Math.floor(s) - 0.5; };
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = (x ? 1 : 0) + (y ? 1 : 0) + (z ? 1 : 0), k = n === 3 ? 0.8 : n === 2 ? 0.96 : 1.04; P.setXYZ(i, x * k + h(x, y, z, 1) * 0.17, y * k + h(x, y, z, 2) * 0.17, z * k + h(x, y, z, 3) * 0.17); }
  g.computeVertexNormals(); return g;
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    makeTextures();
    // Splitter/Erdbrocken (kleine Würfel)
    this.P_CAP = 2500; this.parts = [];
    this.pMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.62, 0), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.95 }), this.P_CAP);
    this.pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.pMesh.setColorAt(0, _c.set(0xffffff));
    this.pMesh.frustumCulled = false; this.pMesh.count = 0; scene.add(this.pMesh);
    // Trümmer, die liegen bleiben (Splitter, Brocken, Glasscherben, Blätter)
    this.CH_CAP = 900; this.chunks = [];
    this.chMesh = new THREE.InstancedMesh(brocken(), new THREE.MeshStandardMaterial({ flatShading: true }), this.CH_CAP);
    this.chMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.chMesh.setColorAt(0, _c.set(0xffffff));
    this.chMesh.frustumCulled = false; this.chMesh.count = 0; this.chMesh.castShadow = true; this.chMesh.receiveShadow = true; scene.add(this.chMesh);
    // Funken (hell, HDR -> Bloom)
    this.sparks = [];
    this.sMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: col(0xffc870, 4), toneMapped: false }), 700);
    this.sMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.sMesh.frustumCulled = false; this.sMesh.count = 0; scene.add(this.sMesh);
    // Weiche Partikel
    this.smoke = new SoftParticles(scene, TEX.smoke, false, 1800);
    this.fire = new SoftParticles(scene, TEX.fire, true, 500);
    this.stars = new SoftParticles(scene, starTexture(), true, 120);
    this.brand = new Brand(scene);   // Feuer, Explosionen, Staub als Bildfolgen (feuer.js)
    // Einschusslöcher
    this.D_CAP = 1600; this.dIdx = 0; this.dCount = 0; this.dOwn = []; this.d2Own = []; this._own = null;   // Own: Körper, auf dem das Loch sitzt
    this.dMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), schneide(new THREE.MeshStandardMaterial({
      map: TEX.hole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    })), this.D_CAP); this.dHalt = haltAttribute(this.dMesh.geometry, this.D_CAP);
    this.dMesh.setColorAt(0, _c.set(0xffffff)); this.dMesh.count = 0; this.dMesh.frustumCulled = false; this.dMesh.receiveShadow = true;
    scene.add(this.dMesh);
    // helle Absplitterungen (freiliegendes Holz, Stein, Putz)
    this.d2Idx = 0; this.d2Count = 0;
    this.d2Mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), schneide(new THREE.MeshStandardMaterial({
      map: TEX.chip, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, emissive: 0x060606,
    })), 900); this.d2Halt = haltAttribute(this.d2Mesh.geometry, 900);
    this.d2Mesh.setColorAt(0, _c.set(0xffffff)); this.d2Mesh.count = 0; this.d2Mesh.frustumCulled = false; this.d2Mesh.receiveShadow = true;
    scene.add(this.d2Mesh);
    this.scorch = [];
    this.gore = new Blood(scene);
    this.glass = new GlassFX(scene);   // Sprungbilder, Scherben, Glaskrümel (glass.js)   // Blut: Tropfen, Flecken, Nebel, Lachen (blood.js)
    // Hülsen
    this.wc = new WorldCasings(scene);   // je Kaliber eigenes Modell (casings.js)
    this.wf = new WorldFlashes(scene);   // Mündungsfeuer der Bots (muzzle.js)
    // Druckwellen-Ringe
    this.rings = [];
    // Lichtblitze (feste Anzahl -> keine Shader-Neukompilierung)
    this.lights = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffb060, 0, 18, 2); scene.add(l); this.lights.push({ l, life: 0, max: 0.06, peak: 0 }); }
    this.lightIdx = 0;
    this.props = [];
    G.smokes = [];
  }

  clear() {
    this.gore.clear(); this.glass.clear();
    if (this.fahnen) this.fahnen.length = 0; this.chunks.length = 0; this.d2Count = 0; this.d2Idx = 0; this.d2Mesh.count = 0;
    this.parts.length = 0; this.sparks.length = 0; this.wc.list.length = 0; this.wc.update(0); this.wf.clear();
    this.smoke.clear(); this.fire.clear(); this.stars.clear(); this.brand.ball.clear(); this.brand.staub.clear(); this.brand.luft.clear();   // (Flammen gehören ihrem Besitzer: Lagerfeuer, Gas)
    this.dCount = 0; this.dIdx = 0; this.dMesh.count = 0;
    for (const p of this.props) this.scene.remove(p.mesh); this.props.length = 0;
    G.smokes = [];
  }

  // ---------------------------------------------------------------- Erzeugung
  particle(x, y, z, vx, vy, vz, color, size, life, grav = 1, drag = 0.5) {
    if (this.parts.length >= this.P_CAP) return;
    this.parts.push({ x, y, z, vx, vy, vz, color, size, life, max: life, grav, drag, rx: Math.random() * 6, ry: Math.random() * 6, spin: rand(-12, 12) });
  }
  /** Trümmerstück mit Größe (sx, sy, sz), fällt, prallt ab und bleibt liegen */
  chunk(x, y, z, vx, vy, vz, color, sx, sy, sz, life = 25, grav = 1) {
    const p = { x, y, z, vx, vy, vz, color, sx, sy, sz, life, max: life, grav, rx: rand(0, 6.28), ry: rand(0, 6.28), rz: rand(0, 6.28),
      wx: rand(-14, 14), wy: rand(-10, 10), wz: rand(-14, 14), rest: false, leaf: grav < 0.3, ph: rand(0, 6.28), neu: 1, bn: 0, bx: 1e9, bz: 0, bh: 0, g: 0 };
    if (this.chunks.length < this.CH_CAP) this.chunks.push(p); else { this.chN = ((this.chN || 0) + 1) % this.CH_CAP; this.chunks[this.chN] = p; }   // voll: der Reihe nach ersetzen
  }
  _stueck(i, p) {
    const f = Math.min(1, p.life / 1.5); _e.set(p.rx, p.ry, p.rz); _q.setFromEuler(_e); _p.set(p.x, p.y, p.z); _s.set(p.sx * f, p.sy * f, p.sz * f);
    _m.compose(_p, _q, _s); this.chMesh.setMatrixAt(i, _m); this.chMesh.setColorAt(i, _c.set(p.color));
  }
  /** Staub beim Bruch von Mauern: wenige große Schwaden statt vieler kleiner. Stürzt viel auf einmal ein, teilen sich alle Paneele ein festes Maß an Schwaden */
  staub(x, y, z, breit, hoch, dx, dz, color, n = 5) {
    const t = G.time; if (t - (this.stT || 0) > 0.5) { this.stT = t; this.stN = 0; } const frei = Math.max(0, 46 - this.stN); let k = Math.min(n, Math.ceil(n * frei / 46)); if (!k && Math.random() < 0.12) k = 1; this.stN += k;
    const c = G.camera ? G.camera.position : null, nah = c ? Math.hypot(x - c.x, z - c.z) : 20, gr = 1 + 0.5 * (1 - k / n); if (nah < 4) k = Math.min(k, 2);   // dicht vor der Kamera füllt jede Schwade das ganze Bild
    for (let i = 0; i < k; i++) this.smoke.spawn({ x: x + rand(-0.5, 0.5) * breit, y: y + rand(0.1, 0.9) * hoch, z: z + rand(-0.5, 0.5) * breit, vx: dx * rand(0.3, 1.5) + rand(-0.5, 0.5), vy: rand(0.1, 0.8), vz: dz * rand(0.3, 1.5) + rand(-0.5, 0.5),
      color, size: rand(0.6, 0.95) * gr, grow: rand(1.9, 2.9) * gr, life: rand(2.6, 5), alpha: 0.74, drag: 1.4, fadeIn: 0.05, buoy: 0.05 });
  }
  /** Blätter, die beim Durchschuss aus Baumkronen/Büschen rieseln */
  leaves(x, y, z, n = 4) {
    for (let i = 0; i < n; i++) this.chunk(x + rand(-0.3, 0.3), y + rand(-0.2, 0.3), z + rand(-0.3, 0.3), rand(-0.6, 0.6), rand(-0.2, 0.4), rand(-0.6, 0.6),
      [0x4f7f33, 0x5f9040, 0x3f6b2c, 0x7a8f3a][Math.floor(Math.random() * 4)], rand(0.035, 0.06), 0.004, rand(0.025, 0.045), 9, 0.08);
  }

  spark(x, y, z, vx, vy, vz, life = 0.25) {
    if (this.sparks.length >= 700) return;
    this.sparks.push({ x, y, z, vx, vy, vz, life, max: life });
  }
  /** Funkenregen: heiße Abriebteilchen, bevorzugt entlang dir (Abpraller) bzw. der Flächennormale, prallen am Boden ab */
  sparkBurst(x, y, z, nx, ny, nz, n, dir = null) {
    for (let i = 0; i < n; i++) {
      const sp = rand(4, 16), a = dir ? 0.75 : 0;
      const vx = nx * (1 - a) * 0.8 + (dir ? dir.x * a : 0) + rand(-0.55, 0.55), vy = ny * (1 - a) * 0.8 + (dir ? Math.abs(dir.y) * a : 0) + rand(-0.2, 0.8), vz = nz * (1 - a) * 0.8 + (dir ? dir.z * a : 0) + rand(-0.55, 0.55);
      this.spark(x + nx * 0.01, y + ny * 0.01, z + nz * 0.01, vx * sp, vy * sp, vz * sp, rand(0.12, 0.5));
    }
  }
  /** Wassertreffer: schmale Fontäne, Tropfen, Gischt; flacher Abpraller = flache, lange Spritzspur */
  splash(x, y, z, k = 1, dx = 0, dz = 0, skip = false) {
    const near = G.camera ? G.camera.position.distanceToSquared(_p.set(x, y, z)) : 0, lod = near > 100 * 100 ? 0.35 : 1;
    const n = Math.ceil(16 * k * lod);
    for (let i = 0; i < n; i++) {
      const up = skip ? rand(1, 3) : rand(3, 8) * k, fw = skip ? rand(2, 6) : rand(-0.6, 0.6);
      this.particle(x + rand(-0.04, 0.04), y + 0.02, z + rand(-0.04, 0.04), dx * fw + rand(-0.5, 0.5), up, dz * fw + rand(-0.5, 0.5), [0xe8f2f6, 0xd2e4ec, 0xf6fbfd][i % 3], rand(0.01, 0.03), rand(0.5, 1.1), 1, 0.25);
    }
    for (let i = 0; i < Math.ceil(3 * k * lod); i++) this.smoke.spawn({ x, y: y + 0.1, z, vx: dx * (skip ? 1.5 : 0.2) + rand(-0.3, 0.3), vy: rand(0.8, 2.2) * k, vz: dz * (skip ? 1.5 : 0.2) + rand(-0.3, 0.3),
      color: col(0xf0f6f8), size: rand(0.1, 0.18) * k, grow: rand(0.5, 0.9) * k, life: rand(0.6, 1.2), alpha: 0.6, drag: 3, fadeIn: 0.02 });
  }

  /** Staub-/Rauchwolke */
  puff(x, y, z, color, size = 0.5, n = 1, rise = 0.6, life = 1.4, spread = 0.4) {
    const c = col(color);
    for (let i = 0; i < n; i++) {
      this.smoke.spawn({ x: x + rand(-spread, spread), y: y + rand(-spread, spread) * 0.5, z: z + rand(-spread, spread), vx: rand(-0.4, 0.4), vy: rand(0.2, 1) * rise, vz: rand(-0.4, 0.4),
        color: c, size: size * rand(0.8, 1.3) * 1.6, grow: size * 2.6, life: life * rand(0.8, 1.25), alpha: 0.75, drag: 1.2 });
    }
  }

  /** Einschussloch/Spur. stretch > 1 = länglich (z. B. aufgeplatzte Rinde), upright = Längsachse senkrecht */
  decal(x, y, z, nx, ny, nz, size, color, stretch = 1, upright = false, chip = false, align = null) {
    _w.set(x, y, z); _n.set(nx, ny, nz); if (!anlegen(_w, _n, size * stretch)) return;   // hier ist nichts zu sehen: kein Loch in der Luft
    x = _w.x; y = _w.y; z = _w.z; nx = _n.x; ny = _n.y; nz = _n.z; _q.setFromUnitVectors(_z, _n);
    if (align) {
      const ly = new THREE.Vector3(0, 1, 0).applyQuaternion(_q), a = align.clone().addScaledVector(_n, -align.dot(_n));
      if (a.lengthSq() > 1e-6) { a.normalize(); const ang = Math.atan2(ly.clone().cross(a).dot(_n), ly.dot(a)); _q.multiply(new THREE.Quaternion().setFromAxisAngle(_z, ang)); }
    } else if (upright) {
      // lokale Y-Achse der Spur nach oben (in die Flächenebene projiziert) drehen
      const ly = new THREE.Vector3(0, 1, 0).applyQuaternion(_q), up = new THREE.Vector3(0, 1, 0).addScaledVector(_n, -_n.y);
      if (up.lengthSq() > 1e-4) { up.normalize(); const ang = Math.atan2(ly.clone().cross(up).dot(_n), ly.dot(up)); _q.multiply(new THREE.Quaternion().setFromAxisAngle(_z, ang + (Math.random() - 0.5) * 0.25)); }
    } else _q.multiply(new THREE.Quaternion().setFromAxisAngle(_z, Math.random() * 6.28));
        let halt = tragweite(_w, _q, size / 2, size * stretch / 2); if (!halt) return;
    if (chip || stretch === 1) { const k = Math.max(0.4, Math.min(...halt)); if (k < 0.95) { size *= k; halt = tragweite(_w, _q, size / 2, size * stretch / 2); if (!halt) return; } }   // auf Ästen, Latten und an Kanten kleiner statt halb abgeschnitten
    _s.set(size, size * stretch, size); _p.set(x + nx * 0.009, y + ny * 0.009, z + nz * 0.009); _m.compose(_p, _q, _s);
    if (chip) {
      _p.set(x + nx * 0.006, y + ny * 0.006, z + nz * 0.006); _m.compose(_p, _q, _s); this.d2Halt.set(this.d2Idx, halt);
      this.d2Own[this.d2Idx] = this._own; this.d2Mesh.setMatrixAt(this.d2Idx, _m); this.d2Mesh.setColorAt(this.d2Idx, _c.set(color));
      this.d2Idx = (this.d2Idx + 1) % 900; this.d2Count = Math.min(this.d2Count + 1, 900);
      this.d2Mesh.count = this.d2Count; this.d2Mesh.instanceMatrix.needsUpdate = true; this.d2Mesh.instanceColor.needsUpdate = true;
      return;
    }
    this.dHalt.set(this.dIdx, halt); this.dOwn[this.dIdx] = this._own; this.dMesh.setMatrixAt(this.dIdx, _m); this.dMesh.setColorAt(this.dIdx, _c.set(color));
    this.dIdx = (this.dIdx + 1) % this.D_CAP; this.dCount = Math.min(this.dCount + 1, this.D_CAP);
    this.dMesh.count = this.dCount; this.dMesh.instanceMatrix.needsUpdate = true;
    if (this.dMesh.instanceColor) this.dMesh.instanceColor.needsUpdate = true;
  }

  /** Löcher eines Körpers entfernen (Scheibe zersprungen, Kiste zerbrochen, Blech verbeult). ort(x,y,z) grenzt auf eine Stelle ein */
  removeDecals(col, ort = null) {
    for (const [M, own] of [[this.dMesh, this.dOwn], [this.d2Mesh, this.d2Own]]) { let any = false; const A = M.instanceMatrix.array; for (let i = 0; i < own.length; i++) if (own[i] === col && (!ort || ort(A[i * 16 + 12], A[i * 16 + 13], A[i * 16 + 14]))) { own[i] = null; for (let k = 0; k < 12; k++) A[i * 16 + k] = 0; any = true; } if (any) M.instanceMatrix.needsUpdate = true; }
  }

  /** Untergrund hat sich verändert (Körper entfernt, verschoben, durchlöchert): alle Flecken dort neu prüfen. Was keinen Halt mehr hat, verschwindet */
  _nachsehen() {
    const W = G.world, L = W && W.entfernt; if (!L || !L.length) return; const C = L.splice(0, 60), g = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const c of C) { g[0] = Math.min(g[0], c.minX); g[1] = Math.min(g[1], c.minY); g[2] = Math.min(g[2], c.minZ); g[3] = Math.max(g[3], c.maxX); g[4] = Math.max(g[4], c.maxY); g[5] = Math.max(g[5], c.maxZ); }
    const r = 0.06, da = (x, y, z) => { if (x < g[0] - r || x > g[3] + r || y < g[1] - r || y > g[4] + r || z < g[2] - r || z > g[5] + r) return false; for (const c of C) if (x > c.minX - r && x < c.maxX + r && y > c.minY - r && y < c.maxY + r && z > c.minZ - r && z < c.maxZ + r) return true; return false; };
    const B = this.gore; for (const [M, H, hoch] of [[this.dMesh, this.dHalt, 0.009], [this.d2Mesh, this.d2Halt, 0.006], [B.sMesh, B.halt, 0.0075]]) {
      const A = M.instanceMatrix.array; let any = false; for (let i = 0; i < M.count; i++) { const o = i * 16; if ((!A[o] && !A[o + 1] && !A[o + 2]) || !da(A[o + 12], A[o + 13], A[o + 14])) continue;
        M.getMatrixAt(i, _m); _m.decompose(_p, _q, _s); _n.set(0, 0, 1).applyQuaternion(_q); _p.addScaledVector(_n, -hoch); umkreis(_p.x, _p.y, _p.z, Math.max(_s.x, _s.y)); const h = tragweite(_p, _q, _s.x / 2, _s.y / 2); if (h) { H.set(i, h); continue; } for (let k = 0; k < 12; k++) A[o + k] = 0; any = true; }
      if (any) M.instanceMatrix.needsUpdate = true; }
    for (const p of B.pools) if (da(p.m.position.x, p.m.position.y, p.m.position.z)) if (tuchNeu(p.m.geometry) < 0.25) p.m.visible = false;
    for (const m of this.scorch) if (da(m.position.x, m.position.y, m.position.z)) if (tuchNeu(m.geometry) < 0.25) m.visible = false;
    for (const c of this.chunks) if (c.rest && da(c.x, c.y, c.z)) { c.rest = false; c.bx = 1e9; }   // liegende Brocken fallen nach
  }
  /** Einschlag: materialtypisch (Erdfontäne, Staubstoß, Funkenregen, Holzsplitter), Loch/Schleifspur, Geräusch.
   *  tdir = Flugrichtung entlang der Fläche bei Abprallern (Schleifspur, Sprühkegel) */
  impact(x, y, z, nx, ny, nz, mat, energy, bullet, rico = false, exit = false, tdir = null) {
    const near = G.camera ? G.camera.position.distanceToSquared(_p.set(x, y, z)) : 0; this._own = (bullet && bullet.lastCol) || null; if (this._own?.dest?.kind === 'wall') this._own = this._own.dest;
    if (bullet && bullet.frag) { // Splitter: nur ein Hauch Staub
      if (near < 40 * 40) this.puff(x + nx * 0.03, y + ny * 0.03, z + nz * 0.03, mat.puff, 0.025, 1, 0.3, 0.6, 0.01);
      return;
    }
    const k = Math.min(1.6, 0.4 + energy / 2500);
    const lod = near > 120 * 120 ? 0.3 : near > 50 * 50 ? 0.6 : 1;
    // verputzte Ziegelwand: Putzstaub und helle Abplatzung statt Ziegelrot
    const plaster = mat === MAT.brick && bullet && bullet.lastSurf === SURF.plaster;
    const c = new THREE.Color(plaster ? 0xd2c8b4 : mat.puff);
    if (mat === MAT.foliage) {
      for (let i = 0; i < 3; i++) this.particle(x, y, z, rand(-1, 1), rand(0, 1), rand(-1, 1), 0x3f6b2a, rand(0.04, 0.08), 1.2, 0.25, 2.5);
    } else if (mat.soft) {
      // Erdfontäne: Brocken im Kegel nach oben/vorn (bei flachem Treffer in Flugrichtung), Staubwolke treibt mit dem Wind ab
      let ux = nx, uy = ny, uz = nz;
      if (tdir) { ux = nx * 0.45 + tdir.x * 0.8; uy = ny * 0.45 + 0.35; uz = nz * 0.45 + tdir.z * 0.8; }
      else if (bullet) { const v = bullet.vel, L = v.length() || 1; ux = nx * 0.85 - v.x / L * 0.3; uy = ny * 0.85 + 0.3; uz = nz * 0.85 - v.z / L * 0.3; }
      const L = Math.hypot(ux, uy, uz); ux /= L; uy /= L; uz /= L;
      const n = Math.ceil(13 * k * lod);
      for (let i = 0; i < n; i++) {
        const sp = rand(1.8, 6.5) * k;
        this.particle(x, y + 0.02, z, (ux + rand(-0.3, 0.3)) * sp, (uy + rand(-0.1, 0.45)) * sp, (uz + rand(-0.3, 0.3)) * sp, c.clone().multiplyScalar(rand(0.5, 0.88)).getHex(), 0.004 + 0.018 * Math.random() ** 2, rand(0.5, 1.1), 1, 0.35);
      }
      for (let i = 0; i < Math.ceil(4 * k * lod); i++) this.smoke.spawn({ x, y: y + 0.05, z, vx: ux * rand(0.4, 2.4), vy: uy * rand(0.8, 2.2) + 0.25, vz: uz * rand(0.4, 2.4),
        color: c.clone().lerp(_c.set(0xd8cfbd), 0.3), size: rand(0.1, 0.2) * k, grow: rand(0.6, 1.1) * k, life: rand(1.6, 2.8), alpha: 0.55, drag: 2.6, fadeIn: 0.04, buoy: 0.15 });
    } else if (mat.steel) {
      // Stahl/Blech: Funkenregen (prallen am Boden ab), kurzer Lichtblitz in der Nähe, Rauchfaden
      this.sparkBurst(x, y, z, nx, ny, nz, Math.ceil((rico ? 14 : 9) * k * lod), tdir);
      if (near < 60 * 60) this.stars.spawn({ x: x + nx * 0.03, y: y + ny * 0.03, z: z + nz * 0.03, vx: 0, vy: 0, vz: 0, color: col(0xffe2b0, 3), size: 0.11 * k, life: 0.03, alpha: 1, fadeIn: 0.001, drag: 0 });
      if (near < 25 * 25 && energy > 600) this.flash(x + nx * 0.1, y + ny * 0.1, z + nz * 0.1, 2.5 * k, 0.035, 0xffd6a0, 6);
      this.puff(x + nx * 0.04, y + ny * 0.04, z + nz * 0.04, 0x8a8e93, 0.035 * k, Math.ceil(2 * lod), 0.5, 1.1, 0.02);
    } else {
      // Mauerwerk/Stein/Holz/Lehm: Staubstoß senkrecht zur Fläche, der abbremst und als Schwebstaub stehen bleibt
      const wood = mat === MAT.wood;
      for (let i = 0; i < Math.ceil((wood ? 3 : 6) * k * lod); i++) {
        const sp = rand(1.4, 4.2) * k * (exit ? 1.3 : 1);
        this.smoke.spawn({ x: x + nx * 0.03, y: y + ny * 0.03, z: z + nz * 0.03, vx: (nx + rand(-0.45, 0.45)) * sp, vy: (ny + rand(-0.25, 0.55)) * sp, vz: (nz + rand(-0.45, 0.45)) * sp,
          color: c.clone().lerp(_c.set(0xffffff), wood ? 0.15 : 0.2), size: rand(0.04, 0.09) * k, grow: rand(0.3, 0.6) * k, life: rand(1.2, 2.6), alpha: wood ? 0.45 : 0.7, drag: 4.2, fadeIn: 0.03, buoy: 0.08 });
      }
      // schneller, enger Staubstrahl: zwischen Flächennormale und gespiegelter Flugrichtung, bremst nach wenigen Dezimetern ab
      if (near < 80 * 80) {
        let jx = nx, jy = ny, jz = nz;
        if (bullet) { const v = bullet.vel, L = v.length() || 1, dn = (v.x * nx + v.y * ny + v.z * nz) / L; jx = nx * 0.6 + (v.x / L - 2 * dn * nx) * 0.4; jy = ny * 0.6 + (v.y / L - 2 * dn * ny) * 0.4; jz = nz * 0.6 + (v.z / L - 2 * dn * nz) * 0.4; }
        const JL = Math.hypot(jx, jy, jz) || 1; jx /= JL; jy /= JL; jz /= JL;
        for (let i = 0; i < (wood ? 2 : 3); i++) { const sp = rand(7, 13) * k;
          this.smoke.spawn({ x: x + nx * 0.02, y: y + ny * 0.02, z: z + nz * 0.02, vx: (jx + rand(-0.12, 0.12)) * sp, vy: (jy + rand(-0.08, 0.12)) * sp, vz: (jz + rand(-0.12, 0.12)) * sp,
            color: c.clone().lerp(_c.set(0xffffff), 0.3), size: rand(0.02, 0.04) * k, grow: rand(0.5, 0.8) * k, life: rand(0.5, 0.9), alpha: wood ? 0.4 : 0.6, drag: 7, fadeIn: 0.005, buoy: 0.05 });
        }
        // kurzer Aufblitz beim Zerplatzen des Geschosses auf hartem Grund
        if (!wood && near < 60 * 60) this.stars.spawn({ x: x + nx * 0.03, y: y + ny * 0.03, z: z + nz * 0.03, vx: 0, vy: 0, vz: 0, color: col(0xfff0d8, 2.2), size: 0.07 * k, life: 0.025, alpha: 0.9, fadeIn: 0.001, drag: 0 });
      }
      const nChunks = Math.ceil((wood ? 8 : 16) * k * lod);   // viele feine Körner statt weniger Klötzchen
      for (let i = 0; i < nChunks; i++) {
        const sp = rand(2, 6) * k;
        this.particle(x, y, z, (nx + rand(-0.6, 0.6)) * sp, (ny + rand(-0.2, 0.9)) * sp, (nz + rand(-0.6, 0.6)) * sp, c.clone().multiplyScalar(rand(0.7, 1.1)).getHex(), 0.0022 + 0.0085 * Math.random() ** 2.4, rand(0.4, 0.95), 1, 0.9);
      }
      if ((mat === MAT.stone || mat === MAT.concrete) && (rico || (energy > 2500 && Math.random() < 0.3))) this.sparkBurst(x, y, z, nx, ny, nz, Math.ceil((rico ? 5 : 3) * lod), tdir);
    }
    // Schleifspur des Abprallers
    if (rico && tdir && mat !== MAT.foliage) this.decal(x, y, z, nx, ny, nz, mat.soft ? 0.07 : 0.035, mat.steel ? 0xc9ccd0 : new THREE.Color(mat.puff).lerp(_c.set(0xffffff), 0.3).getHex(), mat.soft ? 3.5 : 4.5, false, !mat.soft, tdir);
    // Herausgebrochene Teile: je nach Material Brocken, Splitter oder Erdklumpen, die liegen bleiben
    if (near < 70 * 70) this.breakOut(x, y, z, nx, ny, nz, mat, energy, bullet && bullet.lastTag);
    const tag = bullet && bullet.lastTag, eK = Math.min(2, Math.sqrt(energy / 1500));
    if (tag === 'tree') {
      // Rinde platzt auf: helles Holz, länglich in Faserrichtung, kleines Loch in der Mitte
      this.decal(x, y, z, nx, ny, nz, (0.045 + 0.03 * eK) * (exit ? 1.3 : 1), 0xe8cc98, 2.2, true, true);
      this.decal(x, y, z, nx, ny, nz, 0.022, 0x3a2a1a);
    } else if (tag === 'car') {
      // Blech: kleines Loch mit blanker Kante + flache Delle drumherum
      this.decal(x, y, z, nx, ny, nz, 0.03, 0x2a2a2a);
      if (!exit) this.decal(x - nx * 0.002, y - ny * 0.002, z - nz * 0.002, nx, ny, nz, 0.09 + 0.07 * eK, 0x8a8f96);
    } else if (mat.cost > 0 && mat !== MAT.glass) {
      const stone = mat === MAT.stone;
      const sz = (exit ? 0.13 : mat === MAT.wood ? 0.085 : mat === MAT.sheet || mat === MAT.metal ? 0.05 : stone ? 0.045 : 0.1) * (bullet && bullet.ammo.sphere ? 0.7 : 1);
      const tint = mat === MAT.metal || mat === MAT.sheet ? 0xb8bcc2 : mat === MAT.wood ? 0xc89a62 : mat === MAT.ground || mat === MAT.sand || mat === MAT.dirt ? 0x9a8462 : stone ? 0xe6e2da : 0xd8d2c4;
      if (stone || mat === MAT.brick || mat === MAT.concrete || mat === MAT.adobe) {
        // abgeplatzte Oberfläche (heller) + kleineres dunkles Loch
        this.decal(x, y, z, nx, ny, nz, sz * (stone ? 1.1 : plaster ? 1.5 : 1.25) * (rico ? 0.6 : 1), c.clone().multiplyScalar(mat === MAT.concrete ? 0.68 : 1).lerp(_c.set(0xffffff), plaster ? 0.1 : 0.12).getHex(), 1, false, true);
        if (plaster && !rico) this.decal(x, y, z, nx, ny, nz, sz * 0.7, 0x9a5c48, 1, false, true);   // darunter freigelegter Ziegel
        if (!stone) this.decal(x, y, z, nx, ny, nz, sz * 0.45, 0x2a2420);
      } else this.decal(x, y, z, nx, ny, nz, sz * (rico ? 0.6 : 1), tint);
    }
    this._own = null;
    if (tag === 'barrel' && !exit && !rico) this.leak(x, y, z, nx, nz);
    if (G.audio) G.audio.impact(mat.sound, x, y, z, energy);
  }

  breakOut(x, y, z, nx, ny, nz, mat, energy, tag) {
    const big = Math.min(2, Math.sqrt(energy / 1500));
    const n = Math.min(8, Math.round(rand(1, 2.5) * big + (energy > 5000 ? 3 : 0)));
    const out = (sp) => [(nx + rand(-0.7, 0.7)) * sp, (ny + rand(0, 0.9)) * sp + 0.5, (nz + rand(-0.7, 0.7)) * sp];
    if (tag === 'car') { // nur winzige Lacksplitter
      for (let i = 0; i < 2; i++) { const v = out(rand(1, 3)); this.chunk(x, y, z, v[0], v[1], v[2], 0x9a9a9a, 0.006, 0.0015, 0.006, 10); }
      return;
    }
    if (tag === 'sandbag') { // Sand rieselt aus dem Loch
      for (let i = 0; i < 10; i++) this.chunk(x + nx * 0.02, y - i * 0.004, z + nz * 0.02, nx * rand(0.1, 0.5), rand(-0.6, 0.1), nz * rand(0.1, 0.5), 0xcab88a, 0.006, 0.006, 0.006, 15);
      return;
    }
    if (mat === MAT.brick || mat === MAT.concrete || mat === MAT.adobe || mat === MAT.stone) {
      const col = new THREE.Color(mat.puff), stone = mat === MAT.stone;
      const cnt = stone ? Math.min(4, 1 + Math.round(big * 1.2)) : n;
      for (let i = 0; i < cnt; i++) {
        // Stein: nur kleine Splitter; Ziegel/Beton/Lehm: kleine Brocken, bei sehr hoher Energie etwas größer
        const s = stone ? rand(0.002, 0.006) : (0.0035 + 0.0095 * Math.random() ** 2) * (1 + big * 0.35), v = out(rand(1.5, 4.5));
        this.chunk(x + nx * 0.02, y + ny * 0.02, z + nz * 0.02, v[0], v[1], v[2], col.clone().multiplyScalar(rand(0.75, 1.1)).getHex(), s * rand(0.8, 1.4), s * rand(0.6, 1), s * rand(0.8, 1.3), 25);
      }
    } else if (mat === MAT.wood) {
      const tree = tag === 'tree';
      for (let i = 0; i < n + 1; i++) {
        const v = out(rand(2, 5)), bark = tree && i % 2 === 0;
        this.chunk(x + nx * 0.02, y + ny * 0.02, z + nz * 0.02, v[0], v[1], v[2], bark ? 0x4a3524 : [0xc9a575, 0xb8935f, 0xd8b98a][i % 3],
          bark ? rand(0.01, 0.022) : rand(0.004, 0.009), bark ? rand(0.003, 0.006) : rand(0.003, 0.006), bark ? rand(0.01, 0.022) : rand(0.02, 0.05) * big, 25);
      }
    } else if (mat === MAT.ground || mat === MAT.dirt || mat === MAT.sand) {
      for (let i = 0; i < Math.min(5, n); i++) {
        const v = out(rand(1, 3)), s = rand(0.01, 0.025);
        this.chunk(x, y + 0.02, z, v[0], v[1], v[2], new THREE.Color(mat.puff).multiplyScalar(rand(0.7, 0.95)).getHex(), s, s * 0.8, s, 12);
      }
    }
  }

  /** Leck in einem Fass: Flüssigkeitsstrahl + wachsende Pfütze */
  leak(x, y, z, nx, nz) {
    this.leaks = this.leaks || [];
    if (this.leaks.length > 12) return;
    const g = G.world ? G.world.groundHeight(x, z, y, 0) : y - 0.5;
    this.gore.pool(x + nx * 0.4, g, z + nz * 0.4, rand(0.6, 0.85), 1.3, true);   // Pfütze folgt dem Boden wie eine Blutlache
    this.leaks.push({ x, y, z, nx, nz, t: 0, acc: 0 });
  }

  /** Mündungsfeuer (Welt). Beim Spieler übernimmt die Ego-Waffe die Darstellung, hier nur Licht. */
  muzzle(pos, dir, scale = 1, light = false, isPlayer = false, kind = 'hider') {
    const near = G.camera ? G.camera.position.distanceToSquared(pos) : 0;
    const kraft = this.schuss = schussKraft(kind);   // dieselbe Stärke für Flamme und Lichtschein
    if (!isPlayer) {
      // Flamme – weit weg nur noch ein Lichtpunkt
      if (near < 160 * 160) this.wf.fire(pos, dir, kind, 0.26 * scale, kraft);
      else this.stars.spawn({ x: pos.x, y: pos.y, z: pos.z, vx: 0, vy: 0, vz: 0, color: col(0xffd8a0, 3), size: 0.4 * scale, life: 0.04, alpha: 1, fadeIn: 0.001, drag: 0 });
    }
    // Pulvergas: ein schneller Stoß nach vorn, der abbremst und als hellgraue Wolke stehen bleibt; Bremse: zur Seite
    if (near < 90 * 90) {
      const o = isPlayer ? 0.75 : 0.12, n = isPlayer ? 2 : 3, brake = kind === 'brake';
      for (let i = 0; i < n; i++) {
        const side = brake ? (i % 2 ? 1 : -1) : 0, sp = rand(3, 7) * (brake ? 0.6 : 1);
        const sx = -dir.z * side, sz = dir.x * side;
        this.smoke.spawn({ x: pos.x + dir.x * o, y: pos.y + dir.y * o - (isPlayer ? 0.1 : 0), z: pos.z + dir.z * o,
          vx: (dir.x * (brake ? 0.4 : 1) + sx) * sp + rand(-0.3, 0.3), vy: dir.y * sp + rand(0.1, 0.5), vz: (dir.z * (brake ? 0.4 : 1) + sz) * sp + rand(-0.3, 0.3),
          color: col(0xd6d2ca), size: 0.07 * scale, grow: rand(0.5, 0.8) * scale, life: rand(0.9, 1.6), alpha: isPlayer ? 0.16 : 0.28, drag: 5.5, fadeIn: 0.02, buoy: 0.12 });
      }
    }
    if (light) this.flash(pos.x + dir.x * 0.4, pos.y + dir.y * 0.4, pos.z + dir.z * 0.4, (isPlayer ? 4.5 : 7) * (G.night ? 2.4 : 1) * scale * (0.35 + 0.8 * kraft), 0.055, 0xffa452);
  }
  /** Schalldämpfer: kein Feuer, nur ein Hauch Gas an der Mündung */
  muzzleGas(pos, dir, isPlayer = false) {
    const o = isPlayer ? 0.8 : 0.15;
    this.smoke.spawn({ x: pos.x + dir.x * o, y: pos.y + dir.y * o - (isPlayer ? 0.1 : 0), z: pos.z + dir.z * o, vx: dir.x * 1.2, vy: 0.2, vz: dir.z * 1.2,
      color: col(0xd8d4cc), size: 0.05, grow: 0.3, life: 0.8, alpha: isPlayer ? 0.1 : 0.18, drag: 4, fadeIn: 0.03, buoy: 0.1 });
  }
  /** Rauchfaden aus einem heißgeschossenen Lauf (steigt auf, kräuselt sich im Wind) */
  barrelWisp(x, y, z, k = 1) {
    this.smoke.spawn({ x, y, z, vx: rand(-0.05, 0.05), vy: rand(0.25, 0.5), vz: rand(-0.05, 0.05), color: col(0xb9bcc0), size: 0.025, grow: 0.2 * k, life: rand(1.4, 2.2), alpha: 0.3 * k, drag: 1.5, fadeIn: 0.15, buoy: 0.2, spin: rand(-1.5, 1.5) });
  }

  flash(x, y, z, intensity, dur, color = 0xffb060, dist = 18) {
    const L = this.lights[this.lightIdx = (this.lightIdx + 1) % this.lights.length];
    L.l.position.set(x, y, z); L.l.color.set(color); L.l.distance = dist;
    L.peak = intensity; L.life = dur; L.max = dur; L.l.intensity = intensity;
  }

  /** Hülse in die Welt: ammo = Kaliber-ID (oder alt: true = groß), quat/ang = Lage und Drehung aus dem Auswurf */
  casing(pos, vel, ammo = '556', quat = null, ang = null) { this.wc.add(pos, vel, ammo, quat, ang); }

  /** Herabfallende Gegenstände (z. B. leere Magazine) mit einfacher Starrkörper-Physik */
  dropProp(mesh, vel) {
    if (this.props.length >= 16) { const o = this.props.shift(); this.scene.remove(o.mesh); }
    mesh.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(mesh);
    this.props.push({ mesh, v: vel.clone(), w: new THREE.Vector3(rand(-6, 6), rand(-6, 6), rand(-6, 6)), life: 30, rest: false });
  }

  explosion(x, y, z, power = 1, rauch = true) {
    const groundC = G.world ? G.world.groundMat.puff : 0x7a6c4e, gc = col(groundC); this.flash(x, y + 0.5, z, 30 * power, 0.13, 0xffa050, 34);
    // Zündblitz: ein, zwei Bilder lang gleißend; danach Feuerball, Erdgarben und Rauch als Bildfolgen
    for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28; this.fire.spawn({ x: x + rand(-0.2, 0.2), y: y + rand(0.1, 0.5), z: z + rand(-0.2, 0.2), vx: Math.cos(a) * 3, vy: 2, vz: Math.sin(a) * 3, color: col(0xffd9a0, 2.2), size: rand(0.7, 1.2) * power, grow: 1.6 * power, life: rand(0.03, 0.06), alpha: 0.8, fadeIn: 0.004, drag: 4 }); }
    // Höhe über dem, was darunter liegt (Boden, Dach, Decke): darüber gibt es keine Erdgarbe und keinen Brandfleck
    const W = G.world, unten = W ? W.groundHeight(x, z, y + 0.3, 0) : y, hoch = y - unten, frei = hoch > 1.2;
    if (rauch) { if (frei) this.brand.luftdetonation(x, y, z, power, this._wandBei(x, y, z)); else this.brand.detonation(x, y, z, power, gc); }
    if (frei) {
      // Splitter und Rußbrocken nach allen Seiten, einige ziehen einen dünnen Rauchfaden
      for (let i = 0; i < 44 * power; i++) { const u = rand(-1, 1), a = Math.random() * 6.28, r = Math.sqrt(1 - u * u), sp = rand(6, 22) * power; this.particle(x, y, z, Math.cos(a) * r * sp, u * sp, Math.sin(a) * r * sp, i % 4 ? 0x24211f : 0x4a4642, 0.006 + 0.035 * Math.random() ** 3, rand(0.8, 2), 1, 0.3); }
      for (let i = 0; i < 9; i++) { const u = rand(-0.9, 0.9), a = Math.random() * 6.28, r = Math.sqrt(1 - u * u), sp = rand(14, 26) * power; for (let k = 0; k < 4; k++) this.smoke.spawn({ x, y, z, vx: Math.cos(a) * r * sp * (1 - k * 0.17), vy: u * sp * (1 - k * 0.17), vz: Math.sin(a) * r * sp * (1 - k * 0.17), color: col(0x6a6662), size: 0.12 * power, grow: 0.5 * power, life: rand(1.1, 2), alpha: 0.3 - k * 0.04, drag: 5, fadeIn: 0.03, buoy: 0.05 }); }
      // Druckwelle fegt Staub vom Boden darunter, umso schwächer, je höher gezündet wurde
      const k = 1 - hoch / (6 * power); if (k > 0.05) { const c = gc.clone().lerp(col(0xcfc6b4), 0.35); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28 + rand(-0.2, 0.2), v = rand(4, 8) * power; this.smoke.spawn({ x: x + Math.cos(a) * 0.8, y: unten + 0.2, z: z + Math.sin(a) * 0.8, vx: Math.cos(a) * v, vy: rand(0.1, 0.5), vz: Math.sin(a) * v, color: c, size: 0.5 * power, grow: 1.3 * power, life: rand(1.4, 2.6), alpha: 0.34 * k, drag: 2.6, fadeIn: 0.08, buoy: 0.05 }); } }
    } else for (let i = 0; i < 60 * power; i++) {
      const a = Math.random() * 6.28, up = rand(0.2, 1), sp = rand(4, 16) * power;
      this.particle(x, y + 0.2, z, Math.cos(a) * sp * (1 - up * 0.5), up * sp, Math.sin(a) * sp * (1 - up * 0.5), i % 3 ? groundC : 0x2b2b2b, 0.008 + 0.055 * Math.random() ** 3, rand(1, 2.4), 1, 0.3);
    }
    for (let i = 0; i < 34; i++) { const sp = rand(10, 30); this.spark(x, y + 0.3, z, rand(-1, 1) * sp, rand(frei ? -1 : 0, 1) * sp, rand(-1, 1) * sp, rand(0.2, 0.5)); }
    // Druckwelle
    this.druckwelle(x, y, z, 7 * power);
    // Brandfleck
    if (hoch < 1.8) this.decalScorch(x, unten, z, 3.4 * power);
    if (G.camera) { const d = G.camera.position.distanceTo(_p.set(x, y, z)); G.flashFx = Math.max(G.flashFx || 0, Math.max(0, 0.16 - d / 110)); }
  }
  /** steht dicht neben der Explosion eine Mauer? Richtung von ihr weg und ihre Staubfarbe */
  _wandBei(x, y, z) {
    if (!G.world) return null; let b = 1.1, w = null;
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, dx = Math.cos(a), dz = Math.sin(a), h = G.world.raycast(x, y, z, dx, 0, dz, b, 'solid'); if (h && h.t < b) { b = h.t; w = { nx: -dx, nz: -dz, c: col((h.mat && h.mat.puff) || 0x9a9288).clone() }; } }
    if (w) w.ton = [w.c.r * 0.6, w.c.g * 0.6, w.c.b * 0.6]; return w;
  }
  /** Druckwelle: für einen Augenblick sichtbare Schale verdichteter Luft (nur ihr Rand bricht das Licht) */
  druckwelle(x, y, z, R, dauer = 0.12 + R * 0.006) {
    if (!this.dwGeo) this.dwGeo = new THREE.SphereGeometry(1, 40, 24);
    const m = new THREE.Mesh(this.dwGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 } },
      vertexShader: 'varying float vR; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vR = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float k; varying float vR; void main(){ float a = pow(smoothstep(0.7, 1.0, vR), 3.0) * k; if (a < 0.004) discard; gl_FragColor = vec4(vec3(1.0, 0.97, 0.92) * 0.9, a * 0.15); }' }));
    m.position.set(x, y, z); m.scale.setScalar(0.01); m.renderOrder = 4; m.userData.noAO = true; this.scene.add(m); this.rings.push({ m, t: 0, R, dauer });
  }
  /** Große Gasexplosion (Tank, Kesselwagen): Feuerball, der sich vom Boden löst und als Pilz aufsteigt, umlaufende Staubwand, brennende Trümmer mit Rauchfahnen */
  grosseExplosion(x, y, z, p) {
    const gy = G.world ? G.world.heightAt(x, z) : y, gc = col(G.world ? G.world.groundMat.puff : 0x7a6c4e), q = Math.sqrt(p);
    this.flash(x, y + 3, z, 80 * p, 0.24, 0xffa858, 80); this.druckwelle(x, y, z, 17 * p, 0.34);
    for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, u = Math.random(); this.fire.spawn({ x: x + Math.cos(a) * u * p, y: y + rand(0, 1) * p, z: z + Math.sin(a) * u * p, vx: Math.cos(a) * 5, vy: 5, vz: Math.sin(a) * 5, color: col(0xffb060, 1.8), size: rand(1.4, 2.3) * p, grow: 2 * p, life: rand(0.07, 0.15), alpha: 0.8, fadeIn: 0.01, drag: 2 }); }   // Zündblitz
    // Feuerball: ein großer, drei kleinere versetzt dazu; die Glut löst sich vom Boden, steigt als Pilz auf und verrußt
    const B = this.brand; B.feuerball(x, y, z, 6.4 * p, 4.2, { w: 0.3 });
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + rand(-0.4, 0.4), d = rand(1.1, 1.8) * p; B.feuerball(x + Math.cos(a) * d, y, z + Math.sin(a) * d, rand(3.4, 4.6) * p, rand(3, 3.8), { warte: rand(0.03, 0.16), vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, drag: 1.6 }); }
    B.feuerball(x, y + 1.6 * p, z, 4.8 * p, 5.6, { warte: 0.14, vy: 3.3 * q, drag: 0.5, auf: 0.6, glut: 1.6, w: 0.9 });
    for (let i = 0; i < 9; i++) B.wolke(x + rand(-0.8, 0.8) * p, y + rand(1, 3.2) * p + i * 0.25 * p, z + rand(-0.8, 0.8) * p, rand(2.4, 3.6) * p, rand(9, 14), [0.045, 0.042, 0.04], 0.92, rand(1.6, 3.4) * q, 0.9 + i * 0.22);   // Säule aus fettem, schwarzem Rauch
    // Staubwand läuft ringförmig über den Boden
    for (let i = 0; i < 22; i++) { const a = i / 22 * 6.28 + rand(-0.1, 0.1), v = rand(17, 27) * q, X = x + Math.cos(a) * p, Z = z + Math.sin(a) * p; this.smoke.spawn({ x: X, y: (G.world ? G.world.heightAt(X, Z) : gy) + 0.5, z: Z, vx: Math.cos(a) * v, vy: rand(0.2, 1.1), vz: Math.sin(a) * v, color: gc.clone().lerp(col(0xcfc6b4), 0.35), size: rand(0.8, 1.3) * p, grow: rand(2.2, 3.4) * p, life: rand(2.2, 4), alpha: 0.62, drag: 2.3, fadeIn: 0.04, buoy: 0.1 }); }
    for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, up = rand(0.25, 1), sp = rand(8, 26) * q; this.particle(x, y + 0.4, z, Math.cos(a) * sp * (1 - up * 0.5), up * sp, Math.sin(a) * sp * (1 - up * 0.5), i % 3 ? 0x2b2826 : gc.getHex(), 0.02 + 0.1 * Math.random() ** 2, rand(1.5, 3.5), 1, 0.25); }
    for (let i = 0; i < 60; i++) { const sp = rand(14, 42); this.spark(x, y + 0.6, z, rand(-1, 1) * sp, rand(0.1, 1) * sp, rand(-1, 1) * sp, rand(0.4, 1)); }
    (this.fahnen || (this.fahnen = [])); for (let i = 0; i < 7; i++) { const a = Math.random() * 6.28, v = rand(9, 20) * q; this.fahnen.push({ x, y: y + 0.8, z, vx: Math.cos(a) * v, vy: rand(9, 18) * q, vz: Math.sin(a) * v, t: rand(1.4, 2.6), a: 0 }); }
    this.decalScorch(x, gy, z, 9 * p); if (G.camera) { const d = G.camera.position.distanceTo(_p.set(x, y, z)); G.flashFx = Math.max(G.flashFx || 0, Math.max(0, 0.26 - d / 200)); }
  }
  decalScorch(x, y, z, size) {
    const T = G.terrain, t = T && Math.abs(T.heightAt(x, z) - y) < 0.3 ? T.normalAt(x, z) : { x: 0, y: 1, z: 0 }, g = tuch(x, G.world ? G.world.groundHeight(x, z, y + 0.4, 0) : y, z, size, size, Math.random() * 6, Math.min(40, Math.max(8, Math.round(size / 0.4))), 0.022, t, 0.16);
    if (!this.brandMat) { this.brandMat = new THREE.MeshBasicMaterial({ map: TEX.scorch, transparent: true, opacity: 0.74, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); this.brandMat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute float halt; varying float vHalt;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvHalt = halt;'); sh.fragmentShader = 'varying float vHalt;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= smoothstep(0.5, 0.95, vHalt);'); }; this.brandMat.customProgramCacheKey = () => 'brandfleck'; }
    const m = new THREE.Mesh(g, this.brandMat); m.position.set(x, g.userData.y, z);
    this.scene.add(m); this.scorch.push(m); if (G.grass) G.grass.verbrannt(x, z, size * 0.42);
    if (this.scorch.length > 20) { const o = this.scorch.shift(); this.scene.remove(o); o.geometry.dispose(); }
  }

  /** Rauchgranate: dichte Wolke, die Sicht blockiert */
  smokeScreen(x, y, z, dur = 22) {
    const vol = { x, y: y + 1.5, z, r: 0.5, until: G.time + dur };
    G.smokes.push(vol);
    let t = 0;
    const emit = () => {
      if (t > 4.5 || !G.running) return;
      t += 0.15;
      vol.r = Math.min(6, 1 + t * 1.3);
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * 6.28, d = Math.random() * vol.r * 0.7;
        this.smoke.spawn({ x: x + Math.cos(a) * d, y: y + rand(0.3, 1.8), z: z + Math.sin(a) * d, vx: Math.cos(a) * 0.7, vy: rand(0.05, 0.3), vz: Math.sin(a) * 0.7,
          color: col([0xe0e0dc, 0xd2d2cc, 0xebebe6][Math.floor(Math.random() * 3)]), size: rand(2, 3), grow: rand(3, 4.5), life: dur - t, alpha: 0.9, fadeIn: 0.6, drag: 0.5, spin: rand(-0.15, 0.15) });
      }
      setTimeout(emit, 150);
    };
    emit();
  }

  // ---------------------------------------------------------------- Update
  update(dt) {
    this._nachsehen(); this.glass.update(dt);
    const W = G.world;
    let n = 0;
    const ps = this.parts;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]; p.life -= dt;
      if (p.life <= 0) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
      p.vy -= 9.81 * p.grav * dt;
      const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (W) { if (p.bg === undefined || --p.bn < 0) { p.bg = W.groundHeight(p.x, p.z, p.y + 0.3, 0); p.bn = 3; } const g = p.bg; if (p.y < g + p.size * 0.5) { p.y = g + p.size * 0.5; p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; p.spin *= 0.5; } }
      p.rx += p.spin * dt; p.ry += p.spin * 0.7 * dt;
    }
    for (const p of ps) {
      const s = p.size * Math.min(1, p.life / p.max * 3);
      _e.set(p.rx, p.ry, 0); _q.setFromEuler(_e); _p.set(p.x, p.y, p.z); _s.set(s, s, s);
      _m.compose(_p, _q, _s); this.pMesh.setMatrixAt(n, _m); this.pMesh.setColorAt(n, _c.set(p.color)); n++;
    }
    this.pMesh.count = n; this.pMesh.instanceMatrix.needsUpdate = true; if (this.pMesh.instanceColor) this.pMesh.instanceColor.needsUpdate = true;
    this.gore.update(dt);
    // Lecks
    if (this.leaks) for (let i = this.leaks.length - 1; i >= 0; i--) {
      const L = this.leaks[i]; L.t += dt; L.acc += dt;
      const rate = Math.max(0, 1 - L.t / 8);
      while (L.acc > 0.04 && rate > 0) { L.acc -= 0.04; this.chunk(L.x, L.y, L.z, L.nx * 1.3 * rate + rand(-0.05, 0.05), rand(-0.1, 0.1), L.nz * 1.3 * rate + rand(-0.05, 0.05), 0x5a4a32, 0.007, 0.007, 0.007, 0.9); }
      if (L.t > 9) this.leaks.splice(i, 1);
    }
    // Trümmer: Stück i der Liste steht an Stelle i im Netz. Was liegt, kostet nichts mehr – nur bewegte Stücke werden gerechnet und neu geschrieben
    const ch = this.chunks; let a0 = Infinity, a1 = -1;
    for (let i = ch.length - 1; i >= 0; i--) {
      const p = ch[i]; p.life -= dt;
      if (p.life <= 0) { const L = ch.pop(); if (L !== p) { ch[i] = L; L.neu = 2; this._stueck(i, L); if (i < a0) a0 = i; if (i > a1) a1 = i; } continue; }
      if (p.rest) { if (p.life > 1.5 && !p.neu) continue; }   // (die letzten anderthalb Sekunden schrumpft es weg)
      else {
        if (p.leaf) { // Blätter: segeln mit Luftwiderstand und Wind
          p.vy += (-9.81 * p.grav - p.vy * 2.2) * dt; p.vx += (G.wind.x * 0.25 - p.vx) * dt * 1.5 + Math.sin(G.time * 5 + p.ph) * 0.6 * dt; p.vz += (G.wind.z * 0.25 - p.vz) * dt * 1.5;
        } else { p.vy -= 9.81 * p.grav * dt; const dr = 1 - 0.15 * dt; p.vx *= dr; p.vz *= dr; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
        if (W) {
          // Boden unter dem Stück nur neu suchen, wenn es ein Stück weitergeflogen ist
          if (p.bn-- <= 0 || Math.abs(p.x - p.bx) > 0.2 || Math.abs(p.z - p.bz) > 0.2 || p.y > p.bh) { p.g = W.groundHeight(p.x, p.z, p.y + 0.25, 0); p.bx = p.x; p.bz = p.z; p.bh = p.y + 0.6; p.bn = 12; }
          const half = Math.min(p.sx, p.sy, p.sz) * 0.5;
          if (p.y < p.g + half) {
            p.y = p.g + half;
            if (Math.abs(p.vy) > 1.2 && !p.leaf) { p.vy *= -0.3; p.vx *= 0.5; p.vz *= 0.5; p.wx *= 0.5; p.wz *= 0.5; }
            else { p.rest = true; p.rx = Math.round(p.rx / 1.5708) * 1.5708; p.rz = Math.round(p.rz / 1.5708) * 1.5708; }
          }
        }
      }
      p.neu = 0; this._stueck(i, p); if (i < a0) a0 = i; if (i > a1) a1 = i;
    }
    this.chMesh.count = ch.length;
    if (a1 >= 0) for (const [q, k] of [[this.chMesh.instanceMatrix, 16], [this.chMesh.instanceColor, 3]]) { q.addUpdateRange(a0 * k, (a1 - a0 + 1) * k); q.needsUpdate = true; }
    // Funken
    n = 0;
    const sk = this.sparks;
    for (let i = sk.length - 1; i >= 0; i--) {
      const p = sk[i]; p.life -= dt;
      if (p.life <= 0) { sk[i] = sk[sk.length - 1]; sk.pop(); continue; }
      p.vy -= 9.81 * dt; const dr = 1 - 1.2 * dt; p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.vy < 0 && G.terrain) { const g = G.terrain.heightAt(p.x, p.z); if (p.y < g) { p.y = g + 0.005; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; } }
    }
    const kx = G.camera ? G.camera.position.x : 0, ky = G.camera ? G.camera.position.y : 0, kz = G.camera ? G.camera.position.z : 0;
    for (const p of sk) {
      _p.set(p.x, p.y, p.z); const br = Math.max(0.0011, Math.min(0.014, Math.hypot(p.x - kx, p.y - ky, p.z - kz) * 0.00115));   // haarfein: aus der Nähe gut 1 mm, in der Ferne gerade noch einen Bildpunkt breit
      _n.set(p.vx, p.vy, p.vz); const sp = _n.length(); _n.divideScalar(sp || 1);
      _q.setFromUnitVectors(_z, _n); _s.set(br, br, Math.min(0.32, sp * 0.009) * (p.life / p.max) + br);
      _m.compose(_p, _q, _s); this.sMesh.setMatrixAt(n++, _m);
    }
    this.sMesh.count = n; this.sMesh.instanceMatrix.needsUpdate = true;
    this.smoke.update(dt); this.fire.update(dt); this.stars.update(dt); this.brand.update(dt);
    G.smokes = G.smokes.filter((v) => v.until > G.time);
    // Hülsen
    this.wc.update(dt); this.wf.update(dt);
    // Magazine & Co.
    for (let i = this.props.length - 1; i >= 0; i--) {
      const p = this.props[i]; p.life -= dt;
      if (p.life <= 0) { this.scene.remove(p.mesh); this.props.splice(i, 1); continue; }
      if (p.rest) continue;
      p.v.y -= 9.81 * dt; p.mesh.position.addScaledVector(p.v, dt);
      p.mesh.rotation.x += p.w.x * dt; p.mesh.rotation.y += p.w.y * dt; p.mesh.rotation.z += p.w.z * dt;
      const g = W ? W.groundHeight(p.mesh.position.x, p.mesh.position.z, p.mesh.position.y + 0.3, 0) : 0;
      if (p.mesh.position.y < g + 0.02) {
        p.mesh.position.y = g + 0.02; p.v.y *= -0.25; p.v.x *= 0.5; p.v.z *= 0.5; p.w.multiplyScalar(0.4);
        if (Math.abs(p.v.y) < 0.4) { p.rest = true; p.mesh.rotation.x = Math.PI / 2 * Math.round(p.mesh.rotation.x / (Math.PI / 2)); p.mesh.rotation.z = Math.PI / 2; }
        if (G.audio) G.audio.impact('hard', p.mesh.position.x, p.mesh.position.y, p.mesh.position.z, 200);
      }
    }
    if (this.fahnen) for (let i = this.fahnen.length - 1; i >= 0; i--) {   // brennende Stücke ziehen Feuer und Rauch hinter sich her
      const f = this.fahnen[i]; f.t -= dt; f.a += dt; f.vy -= 9.81 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; if (f.t <= 0 || (G.terrain && f.y < G.terrain.heightAt(f.x, f.z))) { this.fahnen.splice(i, 1); continue; }
      const k = Math.min(1, f.t), v = Math.hypot(f.vx, f.vy, f.vz) || 1; f.a += v * dt - dt; for (; f.a > 0.34; f.a -= 0.34) { const q = f.a / v;   // nach Wegstrecke statt nach Zeit: geschlossene Fahne statt einzelner Punkte
        this.smoke.spawn({ x: f.x - f.vx * q, y: f.y - f.vy * q, z: f.z - f.vz * q, vx: rand(-0.15, 0.15), vy: 0.25, vz: rand(-0.15, 0.15), color: col(0x35302c), size: 0.3 * k + 0.16, grow: 0.95, life: rand(1, 1.7), alpha: 0.42 * k, drag: 1, fadeIn: 0.004, buoy: 0.2, glut: 0.13 * k }); }
    }
    // Druckwellen
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt;
      const u = r.t / r.dauer, R = r.R * (1 - (1 - u) ** 2.2); r.m.scale.setScalar(Math.max(0.01, R)); r.m.material.uniforms.k.value = 0.75 * (1 - u) ** 1.6;
      if (u >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); }
    }
    for (const L of this.lights) if (L.life > 0) { L.life -= dt; L.l.intensity = Math.max(0, L.peak * Math.max(0, L.life / L.max) ** 2); }
  }
}
