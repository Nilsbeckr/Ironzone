import * as THREE from 'three';
import { G } from '../core/context.js';
import { AMMO } from './ballistics.js';
import { rand } from '../core/utils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { formGeo } from './guns/forms.js';

// Splitter: kleine, unregelmäßige Stahlstücke (hoher Luftwiderstand)
AMMO.frag = { name: 'Splitter', mass: 0.0006, diam: 0.0055, sphere: true, pen: 3.5 };
AMMO.frag.k = 0.5 * 1.225 * Math.PI * (AMMO.frag.diam / 2) ** 2 / AMMO.frag.mass * 1.4;
AMMO.frag.tab = [[0, 0.6], [1, 0.9], [3, 0.9]];

const R = 0.045;
const _n = new THREE.Vector3(), _a = new THREE.Vector3();

/** Hand- und Rauchgranaten mit Starrkörper-Physik (Kugel, Abprallen, Rollen) */
export class Grenades {
  constructor(scene) {
    this.list = [];
    this.scene = scene;
    const bau = (parts) => mergeGeometries(parts.map(([n, dy, lod]) => formGeo('granate', n, lod).translate(0, dy, 0)));
    this.geo = { frag: bau([['ball', 0, true], ['fuze', 0, true]]), smoke: bau([['can', 0, true], ['fuze', 0.021, true]]), buegel: bau([['lever', 0, true]]), scharf: bau([['ball', 0, true], ['fuze', 0, true], ['lever', 0, true]]) };
    this.mat = { frag: new THREE.MeshStandardMaterial({ color: 0x3f4632, roughness: 0.65 }), smoke: new THREE.MeshStandardMaterial({ color: 0x7c8186, roughness: 0.55 }) };
  }
  clear() { for (const g of this.list) this.scene.remove(g.mesh); this.list.length = 0; }

  /** quat: Lage in der Hand beim Loslassen (Ego-Ansicht); der Sicherungsbügel springt ab */
  throw(owner, pos, vel, type = 'frag', fuse, quat = null) {
    const mesh = new THREE.Mesh(this.geo[type], this.mat[type]);
    mesh.castShadow = true; mesh.position.copy(pos); if (quat) mesh.quaternion.copy(quat);
    if (G.effects && G.effects.dropProp && G.camera && G.camera.position.distanceToSquared(pos) < 900) { const b = new THREE.Mesh(this.geo.buegel, this.mat[type]); b.position.copy(pos); b.quaternion.copy(mesh.quaternion); G.effects.dropProp(b, new THREE.Vector3(rand(-1.2, 1.2), rand(1, 2), rand(-1.2, 1.2)).addScaledVector(vel, 0.35)); }
    this.scene.add(mesh);
    const g = { owner, team: owner ? owner.team : -1, type, pos: pos.clone(), vel: vel.clone(), spin: new THREE.Vector3(rand(-15, 15), rand(-15, 15), rand(-15, 15)),
      fuse: fuse ?? (type === 'frag' ? 3.6 : 1.8), mesh, rest: false, bounces: 0 };
    this.list.push(g);
    if (!quat && !(owner && owner.wurfT)) G.audio && G.audio.pin(pos.x, pos.y, pos.z);   // bei Spieler und Soldaten klingt der Ring schon vorher (viewmodel.js, bot.js)
    return g;
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const g = this.list[i];
      g.fuse -= dt;
      const steps = 3, h = dt / steps;
      for (let k = 0; k < steps && !g.rest; k++) {
        // Luftwiderstand (Cd ~0.5, A ~ 0.0064 m², m 0.4 kg) + Schwerkraft
        const v = g.vel.length(), drag = 0.5 * 1.225 * 0.5 * 0.0064 / 0.4 * v;
        g.vel.x -= g.vel.x * drag * h; g.vel.z -= g.vel.z * drag * h;
        g.vel.y -= (9.81 + g.vel.y * drag) * h;
        g.pos.addScaledVector(g.vel, h);
        if (G.world.pushPoint(g.pos, R, _n)) {
          const vn = g.vel.dot(_n);
          if (vn < 0) {
            const e = Math.abs(vn) > 2 ? 0.32 : 0.1; // Stoßzahl
            _a.copy(_n).multiplyScalar(vn);
            g.vel.sub(_a).multiplyScalar(0.72).addScaledVector(_n, -vn * e); // Reibung tangential
            g.spin.multiplyScalar(0.6);
            if (Math.abs(vn) > 1.5) { g.bounces++; G.audio && G.audio.nadeBounce(g.pos.x, g.pos.y, g.pos.z, Math.abs(vn)); }
          }
          // Rollreibung
          if (_n.y > 0.6) { g.vel.multiplyScalar(1 - 2.5 * h); if (g.vel.lengthSq() < 0.02) { g.vel.set(0, 0, 0); g.rest = true; } }
        }
      }
      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += g.spin.x * dt; g.mesh.rotation.y += g.spin.y * dt; g.mesh.rotation.z += g.spin.z * dt;
      if (g.fuse <= 0) {
        this.scene.remove(g.mesh); this.list.splice(i, 1);
        if (g.type === 'frag') this.explode(g.pos.x, g.pos.y + 0.05, g.pos.z, g.owner);
        else { G.effects.smokeScreen(g.pos.x, g.pos.y, g.pos.z); G.audio && G.audio.smokePop(g.pos.x, g.pos.y, g.pos.z); }
      }
    }
  }

  /** Splitterexplosion: Druckwelle (Sichtlinie nötig) + ~70 echte Splitter-Projektile */
  explode(x, y, z, owner) {
    G.effects.explosion(x, y, z, 1);
    G.audio && G.audio.explosion(x, y, z);
    const radius = 7;
    for (const s of G.soldiers) {
      if (!s.alive) continue;
      const cy = s.pos.y + s.height() * 0.5;
      const d = Math.hypot(s.pos.x - x, cy - y, s.pos.z - z);
      if (d > radius) continue;
      if (!G.world.lineClear(x, y + 0.15, z, s.pos.x, cy, s.pos.z, 'bullet')) continue;
      const dmg = 140 * Math.pow(1 - d / radius, 1.6) * (s.stance === 'prone' ? 0.6 : 1);
      const dx = (s.pos.x - x) / (d || 1), dz = (s.pos.z - z) / (d || 1);
      s.damage(dmg, owner, { weapon: 'Handgranate', point: new THREE.Vector3(s.pos.x, cy, s.pos.z), ix: dx * 40, iy: 30, iz: dz * 40, blast: { x, y, z, d } });
    }
    if (G.ragdolls) G.ragdolls.blast(x, y, z, 120, 8);
    if (G.destruct) G.destruct.blast(x, y, z, 6, 26000, owner);
    if (G.flora && G.flora.druck) G.flora.druck(x, y, z, 1.25, owner);   // liegt die Granate am Stamm, fällt der Baum
    const pl = G.player;
    if (pl) { const d = pl.camPos.distanceTo(_a.set(x, y, z)); if (d < 30) pl.addShake(Math.max(0, 1.2 - d / 25)); }
    // Splitter
    const fr = AMMO.frag;
    for (let i = 0; i < 70; i++) {
      const u = rand(-0.25, 1), a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      G.ballistics.spawn(owner ? { team: owner.team, vel: null, isPlayer: owner.isPlayer, _frag: true, ref: owner } : null,
        x, y + 0.1, z, Math.cos(a) * r, u, Math.sin(a) * r, rand(900, 1400), fr, { weapon: 'Handgranate' });
    }
  }
}
