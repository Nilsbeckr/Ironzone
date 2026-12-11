import * as THREE from 'three';
import { G } from '../core/context.js';
import { buildGunLOD } from './guns/index.js';
import { rand } from '../core/utils.js';

const _v = new THREE.Vector3();

/** Herumliegende Waffen (fallen gelassen oder von Gefallenen) – fallen physikalisch und können aufgehoben werden */
export class Pickups {
  constructor(scene) { this.scene = scene; this.list = []; }

  clear() { for (const p of this.list) this.scene.remove(p.mesh); this.list.length = 0; }

  drop(weapon, pos, vel, quat) {
    if (!weapon) return null;
    if (this.list.length >= 40) this.remove(this.list[0]);
    weapon.cancelReload(); weapon.reloadT = 0; weapon.cycleT = 0;
    const mesh = buildGunLOD(weapon.def.mesh || weapon.def.model, weapon.att);
    mesh.position.copy(pos);
    if (quat) mesh.quaternion.copy(quat); else mesh.rotation.set(rand(-0.5, 0.5), rand(0, 6.28), rand(-0.5, 0.5));
    this.scene.add(mesh);
    const p = { mesh, w: weapon, v: vel.clone(), spin: new THREE.Vector3(rand(-5, 5), rand(-3, 3), rand(-5, 5)), rest: false, age: 0, claimed: null };
    this.list.push(p);
    return p;
  }

  remove(p) {
    const i = this.list.indexOf(p); if (i >= 0) this.list.splice(i, 1);
    this.scene.remove(p.mesh);
  }

  take(p) { this.remove(p); return p.w; }

  /** Nächste Waffe innerhalb maxD (optional nur Primärwaffen) */
  nearest(x, y, z, maxD, filter) {
    let best = null, bd = maxD;
    for (const p of this.list) {
      if (filter && !filter(p)) continue;
      const m = p.mesh.position, d = Math.hypot(m.x - x, (m.y - y) * 0.5, m.z - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best ? { p: best, d: bd } : null;
  }

  update(dt) {
    const W = G.world;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.age += dt;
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
  }
}
