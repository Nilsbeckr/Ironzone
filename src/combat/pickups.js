import * as THREE from 'three';
import { G } from '../core/context.js';
import { rand } from '../core/utils.js';
import { beuteModell } from './beute.js';

const _v = new THREE.Vector3(), LOSE = 40;   // höchstens so viele fallen gelassene Waffen gleichzeitig

/** Herumliegende Dinge. list = Waffen (fallen gelassen, von Gefallenen oder als Beute ausgelegt), dinge = Aufsätze, Verband, Weste, Granaten, Munition.
 *  Ausgelegte Beute (loot) bleibt liegen, bis sie jemand nimmt; ihr Modell gibt es nur in der Nähe der Kamera. Fallen gelassene Waffen fallen
 *  physikalisch und verschwinden nach zwei Minuten. */
export class Pickups {
  constructor(scene) { this.scene = scene; this.list = []; this.dinge = []; this.n = 0; this.funkeln = null; }

  clear() { for (const p of [...this.list, ...this.dinge]) if (p.mesh) this.scene.remove(p.mesh); this.list.length = this.dinge.length = 0; if (this.funkeln) this.funkeln.geometry.setDrawRange(0, 0); }

  drop(weapon, pos, vel, quat) {
    if (!weapon) return null;
    const lose = this.list.filter((p) => !p.loot); if (lose.length >= LOSE) this.remove(lose[0]);
    weapon.cancelReload(); weapon.reloadT = 0; weapon.cycleT = 0;
    const p = { art: 'waffe', w: weapon, v: vel.clone(), spin: new THREE.Vector3(rand(-5, 5), rand(-3, 3), rand(-5, 5)), rest: false, age: 0, claimed: null }, mesh = p.mesh = beuteModell(p);
    mesh.position.copy(pos); p.pos = mesh.position;
    if (quat) mesh.quaternion.copy(quat); else mesh.rotation.set(rand(-0.5, 0.5), rand(0, 6.28), rand(-0.5, 0.5));
    this.scene.add(mesh); this.list.push(p);
    return p;
  }

  /** Beute auslegen: p = { art, … } (siehe beute.js), liegt an (x, y, z) auf dem Untergrund mit der Normalen n */
  lege(p, x, y, z, yaw, n = null) {
    const q = new THREE.Quaternion().setFromAxisAngle(_v.set(0, 1, 0), yaw); if (n) q.premultiply(new THREE.Quaternion().setFromUnitVectors(_v.set(0, 1, 0), n));
    if (p.art === 'waffe') { q.multiply(new THREE.Quaternion().setFromAxisAngle(_v.set(0, 0, 1), Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1))); y += 0.035; }
    Object.assign(p, { pos: new THREE.Vector3(x, y, z), q, loot: true, rest: true, mesh: null, age: 0, claimed: null }); (p.art === 'waffe' ? this.list : this.dinge).push(p); return p;
  }

  remove(p) {
    for (const L of [this.list, this.dinge]) { const i = L.indexOf(p); if (i >= 0) L.splice(i, 1); }
    if (p.mesh) this.scene.remove(p.mesh); p.weg = true;
  }

  /** Waffe nehmen */
  take(p) { this.remove(p); return p.w; }

  /** Nächste Waffe innerhalb maxD (optional nur Primärwaffen) */
  nearest(x, y, z, maxD, filter) {
    let best = null, bd = maxD;
    for (const p of this.list) {
      if (filter && !filter(p)) continue;
      const m = p.pos, d = Math.hypot(m.x - x, (m.y - y) * 0.5, m.z - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best ? { p: best, d: bd } : null;
  }

  /** Was der Spieler gerade meint: in Reichweite (maxD vom Fußpunkt) und möglichst nah an der Blickrichtung */
  gemeint(fuss, auge, blick, maxD) {
    let best = null, bs = 1e9;
    for (const L of [this.list, this.dinge]) for (const p of L) {
      const m = p.pos, d = Math.hypot(m.x - fuss.x, (m.y - fuss.y - 0.5) * 0.5, m.z - fuss.z); if (d > maxD) continue;
      _v.set(m.x - auge.x, m.y - auge.y, m.z - auge.z).normalize(); const s = d * 0.25 + (1 - _v.dot(blick)) * 2.5; if (s < bs) { bs = s; best = p; }
    }
    return best ? { p: best, d: bs } : null;
  }

  update(dt) {
    const W = G.world;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; if (p.loot) continue; p.age += dt;
      if (p.age > 120) { this.remove(p); continue; }
      if (p.rest) continue;
      const m = p.mesh;
      p.v.y -= 9.81 * dt;
      m.position.addScaledVector(p.v, dt);
      m.rotation.x += p.spin.x * dt; m.rotation.y += p.spin.y * dt; m.rotation.z += p.spin.z * dt;
      const g = W.groundHeight(m.position.x, m.position.z, m.position.y + 0.4, 0.05);
      if (m.position.y < g + 0.03) {
        m.position.y = g + 0.03;
        if (Math.abs(p.v.y) > 1.2) G.audio && G.audio.impact('metal', m.position.x, m.position.y, m.position.z, 120);
        p.v.y *= -0.25; p.v.x *= 0.45; p.v.z *= 0.45; p.spin.multiplyScalar(0.35);
        if (Math.abs(p.v.y) < 0.5) {
          // auf die Seite legen
          p.rest = true;
          _v.set(0, 0, -1).applyQuaternion(m.quaternion);
          m.rotation.set(0, Math.atan2(-_v.x, -_v.z), Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1));
          m.position.y = g + 0.035;
        }
      }
    }
    if ((this.n++ % 12 === 0 || this.offen && this.n % 3 === 0) && (this.dinge.length || this.funkeln)) this._sicht();
  }

  /** Modelle der ausgelegten Beute nur in Kameranähe halten (höchstens drei neue je Durchgang, keine weiteren nach 3 ms; der Rest folgt gleich darauf), dazu ein schwaches Glimmen über Kleinteilen */
  _sicht() {
    const c = G.camera.position, k = Math.tan((G.camera.fov || 75) * Math.PI / 360) / 0.767; let neu = 3, n = 0; const t0 = performance.now(); this.offen = false;
    if (!this.funkeln) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(192), 3)); g.setDrawRange(0, 0);
      this.funkeln = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.055, color: 0xfff4d8, transparent: true, opacity: 0.55, depthWrite: false, map: punkt(), fog: true })); this.funkeln.frustumCulled = false; this.scene.add(this.funkeln);
    }
    const P = this.funkeln.geometry.attributes.position;
    for (const L of [this.list, this.dinge]) for (const p of L) {
      if (!p.loot) continue; const d = Math.hypot(p.pos.x - c.x, p.pos.y - c.y, p.pos.z - c.z), R = (p.art === 'waffe' ? 75 : p.art === 'weste' ? 55 : 32) / k;
      if (!p.mesh && d < R) { if (neu <= 0) { this.offen = true; continue; } neu--; p.mesh = beuteModell(p); p.mesh.position.copy(p.pos); p.mesh.quaternion.copy(p.q); this.scene.add(p.mesh); if (performance.now() - t0 > 3) neu = 0; }
      else if (p.mesh && d > R * 1.2) { this.scene.remove(p.mesh); p.mesh = null; }
      if (d > 2.5 && d < 22 && n < 64) P.setXYZ(n++, p.pos.x, p.pos.y + 0.16, p.pos.z);
    }
    this.funkeln.geometry.setDrawRange(0, n); P.needsUpdate = true;
  }
}
let PUNKT = null;
function punkt() { if (PUNKT) return PUNKT; const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return (PUNKT = new THREE.CanvasTexture(c)); }
