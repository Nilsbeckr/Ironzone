import * as THREE from 'three';
import { G } from '../core/context.js';
import { rand } from '../core/utils.js';

// Mündungsfeuer: prozedurale Flammenbilder in mehreren Varianten, gemeinsam für die Ego-Waffe und die Waffen der Bots.
// Echte Mündungsfeuer sind kurz (1–2 ms, im Spiel ein bis zwei Bilder), von hinten ein heller Kern mit Zacken aus den
// Schlitzen des Feuerdämpfers, von der Seite ein Kegel mit heller Machscheibe kurz vor der Mündung. Eine Mündungsbremse bläst
// das Gas seitlich aus (zwei Strahlen quer zur Laufachse), ein Schalldämpfer zeigt fast nichts, Kurzwaffen einen runden Ball.

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let T = null;
/** Texturen: star[4] (von hinten), cone[3] (von der Seite, Mündung links), jet (Bremse), ball (Kurzwaffe) */
export function flashTextures() {
  if (T) return T;
  const star = (prongs, seed) => canvas(128, 128, (x, s) => {
    let r = seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const c = s / 2;
    x.globalCompositeOperation = 'lighter';
    const g = x.createRadialGradient(c, c, 0, c, c, c * 0.55);
    g.addColorStop(0, 'rgba(255,255,235,1)'); g.addColorStop(0.25, 'rgba(255,225,150,.9)'); g.addColorStop(0.6, 'rgba(255,140,40,.3)'); g.addColorStop(1, 'rgba(255,90,10,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    // Zacken aus den Schlitzen: schmale, sich verjüngende Flammenzungen, leicht ungleich lang
    for (let i = 0; i < prongs; i++) {
      const a = i / prongs * Math.PI * 2 + (rnd() - 0.5) * 0.35, L = c * (0.62 + rnd() * 0.36), w = 4 + rnd() * 5;
      x.save(); x.translate(c, c); x.rotate(a);
      const sg = x.createLinearGradient(0, 0, L, 0); sg.addColorStop(0, 'rgba(255,245,200,.95)'); sg.addColorStop(0.45, 'rgba(255,170,60,.6)'); sg.addColorStop(1, 'rgba(255,90,10,0)');
      x.fillStyle = sg; x.beginPath(); x.moveTo(0, -w); x.quadraticCurveTo(L * 0.5, -w * 0.7, L, (rnd() - 0.5) * 3); x.quadraticCurveTo(L * 0.5, w * 0.7, 0, w); x.fill(); x.restore();
    }
    // Funken/Glutkörner
    for (let i = 0; i < 14; i++) { const a = rnd() * 6.28, d = c * (0.2 + rnd() * 0.7); x.fillStyle = `rgba(255,${180 + rnd() * 60 | 0},90,${0.3 + rnd() * 0.5})`; x.fillRect(c + Math.cos(a) * d, c + Math.sin(a) * d, 1.5, 1.5); }
  });
  const cone = (seed, long) => canvas(256, 64, (x, w, h) => {
    let r = seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const cy = h / 2; x.globalCompositeOperation = 'lighter';
    // Gaskegel: von der Mündung (links) breiter werdend, dann ausfransend
    for (let i = 0; i < 26; i++) {
      const t = i / 26, px = 4 + t * w * (long ? 0.95 : 0.8), rad = 5 + t * h * 0.42 * (0.7 + rnd() * 0.5), a = (1 - t) * 0.35 + 0.05;
      const g = x.createRadialGradient(px, cy + (rnd() - 0.5) * t * 10, 0, px, cy, rad);
      g.addColorStop(0, `rgba(255,${200 - t * 90 | 0},${110 - t * 90 | 0},${a})`); g.addColorStop(1, 'rgba(255,90,10,0)');
      x.fillStyle = g; x.fillRect(px - rad, 0, rad * 2, h);
    }
    // Machscheibe: heller, schmaler Fleck kurz vor der Mündung, dahinter ein zweiter, schwächerer
    for (const [px, k] of [[w * 0.2, 1], [w * 0.38, 0.45]]) {
      const g = x.createRadialGradient(px, cy, 0, px, cy, h * 0.3); g.addColorStop(0, `rgba(255,255,230,${0.95 * k})`); g.addColorStop(0.4, `rgba(255,210,120,${0.5 * k})`); g.addColorStop(1, 'rgba(255,120,20,0)');
      x.fillStyle = g; x.save(); x.translate(px, cy); x.scale(0.55, 1); x.translate(-px, -cy); x.fillRect(px - h, 0, h * 2, h); x.restore();
    }
    const g = x.createLinearGradient(0, 0, 18, 0); g.addColorStop(0, 'rgba(255,250,220,.9)'); g.addColorStop(1, 'rgba(255,200,100,0)');
    x.fillStyle = g; x.fillRect(0, cy - 6, 18, 12);
  });
  const jet = canvas(128, 64, (x, w, h) => {
    x.globalCompositeOperation = 'lighter'; const cy = h / 2;
    for (let i = 0; i < 16; i++) { const t = i / 16, px = t * w * 0.9, rad = 4 + t * h * 0.45, g = x.createRadialGradient(px, cy, 0, px, cy, rad); g.addColorStop(0, `rgba(255,${210 - t * 100 | 0},90,${0.4 * (1 - t) + 0.05})`); g.addColorStop(1, 'rgba(255,90,10,0)'); x.fillStyle = g; x.fillRect(px - rad, 0, rad * 2, h); }
  });
  const ball = canvas(128, 128, (x, s) => {
    const c = s / 2, g = x.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(0.2, 'rgba(255,215,140,.9)'); g.addColorStop(0.5, 'rgba(255,130,40,.35)'); g.addColorStop(1, 'rgba(255,80,10,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
  });
  T = { star: [star(4, 11), star(5, 29), star(6, 47), star(3, 83)], cone: [cone(7, false), cone(19, true), cone(31, false)], jet, ball };
  return T;
}

/** Art des Mündungsfeuers je Waffe und Mündungsaufsatz */
export function flashKind(def) {
  if (def.suppressed) return 'sd';
  if (def.att && def.att.muzzle === 'komp') return 'brake';
  if (def.model === 'ak' || def.model === 'amr') return 'brake';      // AK-Kompensator, Mündungsbremse des schweren Gewehrs
  if (def.model === 'pistol' || def.model === 'revolver') return 'ball';
  if (def.model === 'shotgun') return 'shotgun';
  return 'hider';
}

const add = (map, col) => new THREE.MeshBasicMaterial({ map, color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });

/** Ein Mündungsfeuer als Gruppe: Stern (zur Kamera), zwei gekreuzte Flammenkegel entlang der Laufachse, zwei Seitenstrahlen (Bremse) */
export class Flash {
  constructor(parent) {
    const t = flashTextures();
    this.star = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), add(t.star[0], new THREE.Color(2.2, 1.7, 1.15)));
    const cg = new THREE.PlaneGeometry(1, 0.25); cg.translate(0.5, 0, 0);   // Ursprung an der Mündung, Kegel entlang +x
    this.cones = [0, 1].map(() => new THREE.Mesh(cg, add(t.cone[0], new THREE.Color(1.9, 1.35, 0.85))));
    const jg = new THREE.PlaneGeometry(1, 0.5); jg.translate(0.5, 0, 0);
    this.jets = [0, 1].map(() => new THREE.Mesh(jg, add(t.jet, new THREE.Color(1.7, 1.2, 0.75))));
    this.all = [this.star, ...this.cones, ...this.jets];
    for (const m of this.all) { m.visible = false; m.renderOrder = 15; m.frustumCulled = false; parent.add(m); }
    this.t = 0; this.max = 0.04; this.kind = 'hider'; this.size = 1;
    this.p = new THREE.Vector3(); this.d = new THREE.Vector3(0, 0, -1); this.camQ = new THREE.Quaternion(); this.camP = new THREE.Vector3();
  }
  /** pos/dir im Raum des Elternobjekts; size ≈ Länge des Flammenkegels in m */
  fire(pos, dir, kind, size, camQ, camP = null) {
    const t = flashTextures();
    this.kind = kind; this.size = size * rand(0.8, 1.2); this.t = this.max = kind === 'shotgun' ? 0.05 : 0.035;
    this.p.copy(pos); this.d.copy(dir).normalize(); if (camQ) this.camQ.copy(camQ); if (camP) this.camP.copy(camP); else this.camP.set(0, 0, 0);
    this.star.material.map = t.star[Math.floor(Math.random() * 4)];
    this.star.material.map = kind === 'shotgun' ? t.ball : kind === 'ball' ? (Math.random() < 0.5 ? t.ball : t.star[3]) : this.star.material.map;   // Schrot: runder Feuerball, kein Stern
    const cm = t.cone[Math.floor(Math.random() * 3)]; for (const c of this.cones) c.material.map = cm;
    this.roll = Math.random() * Math.PI;
    this.update(0);
  }
  update(dt) {
    this.t -= dt;
    const on = this.t > 0 && this.kind !== 'sd';
    for (const m of this.all) m.visible = on;
    if (!on) return;
    const k = this.t / this.max, f = 0.55 + 0.45 * k, S = this.size;   // im zweiten Bild schwächer und etwas größer
    const brake = this.kind === 'brake', ball = this.kind === 'ball', sg = this.kind === 'shotgun';
    // Stern: zur Kamera gedreht, um die Laufachse zufällig verdreht
    this.star.position.copy(this.p).addScaledVector(this.d, S * 0.12);
    this.star.quaternion.copy(this.camQ); this.star.rotateZ(this.roll);
    const ss = S * (ball ? 0.9 : sg ? 0.8 : brake ? 0.6 : 0.85) * (1.15 - k * 0.15); this.star.scale.set(ss, ss, 1);
    this.star.material.opacity = f;
    // Kegel entlang der Laufachse, um die Achse zur Kamera gedreht (von hinten fast unsichtbar, von der Seite voll)
    const side = axisFace(_q, this.d, _v.copy(this.camP).sub(this.p));
    this.cones.forEach((c, i) => {
      c.visible = !ball && side > 0.05;
      c.position.copy(this.p); c.quaternion.copy(_q); if (i) c.rotateX(0.5 + this.roll * 0.3);
      const L = S * (sg ? 1.5 : brake ? 0.55 : 1) * (1.1 - k * 0.1); c.scale.set(L, L * (sg ? 1.6 : 1) * (i ? 0.8 : 1), 1); c.material.opacity = f * side * (i ? 0.5 : 1);
    });
    // Seitenstrahlen der Bremse: quer zur Achse nach links/rechts (waagerecht zur Waffe)
    this.jets.forEach((j, i) => {
      j.visible = brake;
      if (!brake) return;
      _w.set(0, 1, 0).cross(this.d).normalize().multiplyScalar(i ? 1 : -1).addScaledVector(this.d, 0.25).normalize();
      j.position.copy(this.p).addScaledVector(this.d, -S * 0.04);
      const sj = axisFace(_q2, _w, _v.copy(this.camP).sub(j.position)); j.quaternion.copy(_q2);
      const L = S * 0.6 * (1.1 - k * 0.1); j.scale.set(L, L, 1); j.material.opacity = f * (0.35 + 0.65 * sj);
    });
  }
}
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3(), _bm = new THREE.Matrix4();
/** Drehung einer Fläche mit Längsachse x = axis, deren Vorderseite möglichst zur Kamera zeigt; gibt zurück, wie seitlich man sie sieht (0…1) */
function axisFace(out, axis, toCam) {
  _bx.copy(axis).normalize(); const L = toCam.length() || 1;
  _bz.copy(toCam).addScaledVector(_bx, -toCam.dot(_bx)); const side = _bz.length() / L;
  if (side < 1e-4) _bz.set(0, 1, 0).addScaledVector(_bx, -_bx.y);
  _bz.normalize(); _by.crossVectors(_bz, _bx);
  out.setFromRotationMatrix(_bm.makeBasis(_bx, _by, _bz));
  return Math.min(1, side * 1.6);
}

/** Mündungsfeuer der Bots in der Welt: kleiner Vorrat an Flash-Gruppen (nur sichtbar, solange sie leuchten) */
export class WorldFlashes {
  constructor(scene, n = 8) { this.pool = Array.from({ length: n }, () => new Flash(scene)); this.i = 0; }
  fire(pos, dir, kind, size) { const f = this.pool[this.i = (this.i + 1) % this.pool.length]; f.fire(pos, dir, kind, size, G.camera ? G.camera.quaternion : null, G.camera ? G.camera.position : null); }
  update(dt) { for (const f of this.pool) if (f.t > 0) { if (G.camera) { f.camQ.copy(G.camera.quaternion); f.camP.copy(G.camera.position); } f.update(dt); } }
  clear() { for (const f of this.pool) { f.t = 0; f.update(0); } }
}
