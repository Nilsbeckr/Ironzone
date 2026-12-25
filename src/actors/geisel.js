import * as THREE from 'three';
import { G } from '../core/context.js';
import { Soldier } from './soldier.js';
import { REST_HAND } from './body.js';
import { angleDiff, clamp, lerp, rand } from '../core/utils.js';

// Unbewaffnete der Kampagne (Geiseln, Verletzte, Piloten). Körper, Trefferzonen, Wunden und Ragdoll wie bei den Soldaten; dazu eigene Haltungen
// (kniend gefesselt, Hände hinter dem Kopf, sitzend, kauernd, Hände hoch, geduckt laufend), die weich ineinander übergehen.
// Sie erschrecken bei Schüssen in der Nähe, ziehen den Kopf ein, kauern unter Beschuss und folgen dem Spieler, wenn er sie befreit hat.

// Haltungen: b Gewicht der eigenen Beinstellung · h Beckenhöhe · v Becken vor · k Becken kippen · r Rumpf beugen · n Kopf nicken
// f Füße [seitlich, Höhe, hinten, Neigung] · l/r Hände [seitlich, Höhe über der Schulter, hinten] · p Ellbogenrichtung [außen, hoch, hinten]
const P = {
  stehen: { b: 0, h: 0.93, v: 0, k: 0, r: -0.04, n: 0, f: [[0.13, 0.058, 0.02, 0], [0.13, 0.058, -0.04, 0]], H: [[0.232, -0.525, -0.035], [0.232, -0.525, -0.035]], p: [0.55, -0.1, 0.9] },
  knien: { b: 1, h: 0.36, v: 0.02, k: 0.05, r: -0.10, n: -0.30, f: [[0.11, 0.075, 0.07, -1.5], [0.12, 0.075, 0.05, -1.5]], H: [[0.045, -0.47, 0.215], [0.035, -0.45, 0.235]], p: [0.9, 0.1, 0.75] },
  kopf: { b: 1, h: 0.50, v: 0.10, k: 0, r: -0.02, n: -0.16, f: [[0.12, 0.075, 0.50, -1.5], [0.13, 0.075, 0.48, -1.5]], H: [[0.075, 0.235, 0.135], [0.06, 0.26, 0.14]], p: [1, 0.35, -0.25] },
  sitz: { b: 1, h: 0.135, v: 0, k: 0.30, r: -0.42, n: -0.12, f: [[0.12, 0.062, -0.50, 0.05], [0.13, 0.062, -0.42, 0.05]], H: [[-0.02, -0.33, -0.42], [0.05, -0.35, -0.40]], p: [0.9, -0.5, 0.3] },
  kauern: { b: 1, h: 0.33, v: 0.05, k: -0.35, r: -0.62, n: -0.55, f: [[0.13, 0.062, -0.12, -0.1], [0.14, 0.12, 0.20, -0.9]], H: [[0.07, 0.21, -0.02], [0.06, 0.24, 0.02]], p: [0.75, -0.55, -0.75] },
  haende: { b: 0, h: 0.93, v: 0, k: 0, r: 0.03, n: 0.02, f: [[0.13, 0.058, 0.02, 0], [0.13, 0.058, -0.04, 0]], H: [[0.33, 0.34, -0.14], [0.35, 0.31, -0.13]], p: [0.8, -0.8, 0.1] },
  tippen: { b: 0, h: 0.93, v: 0, k: 0, r: -0.10, n: -0.28, f: [[0.13, 0.058, 0.02, 0], [0.13, 0.058, -0.04, 0]], H: [[0.09, -0.22, -0.36], [0.10, -0.21, -0.36]], p: [0.8, -0.8, 0.2] },
};
export const HALTUNGEN = Object.keys(P);
const flach = (q) => [q.b, q.h, q.v, q.k, q.r, q.n, ...q.f[0], ...q.f[1], ...q.H[0], ...q.H[1], ...q.p], F = Object.fromEntries(Object.entries(P).map(([k, q]) => [k, flach(q)]));
const V3 = THREE.Vector3, _sh = new V3(), _t = new V3(), _d = new V3(), _p = new V3(), _el = new V3(), _v = new V3(), _w = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const OBER = 0.29, UNTER = 0.27;
const bindMat = new THREE.MeshStandardMaterial({ color: 0xd8d6cc, roughness: 0.45 }), bindGeo = new THREE.TorusGeometry(0.031, 0.0032, 6, 20).rotateX(Math.PI / 2);

export class Geisel extends Soldier {
  constructor(o = {}) {
    super(o.team ?? 2, o.name || 'Geisel', false, { figur: o.figur || 'geisel', v: o.v || 0 });
    this.zivil = true; this.loadout = null; this.secondary = null; this.noPickup = true; this.haltung = o.haltung || 'knien'; this.hw = F[this.haltung].slice(); this.gefesselt = !!o.gefesselt;
    this.bind = this.arms.map((A) => { const m = new THREE.Mesh(bindGeo, bindMat); m.castShadow = true; m.position.y = 0.012; A.hand.parent.add(m); m.position.copy(A.hand.position); m.position.y += 0.022; return m; });
    this.zitter = 0; this.ph = Math.random() * 9; new GeiselBrain(this);
  }
  attachGun() { this.gun = null; }
  onRagdoll(r) { r.helmetOff = true; }
  spawn(x, z, yaw) { super.spawn(x, z, yaw); this.weapons = []; this.wi = 0; this.grenades = { frag: 0, smoke: 0 }; if (this.haltung === 'sitz' || this.haltung === 'knien' || this.haltung === 'kopf') { this.stance = 'crouch'; this.hipH = 0.6; } this.hw = F[this.haltung].slice(); this.animate(0); }
  get weapon() { return null; }
  eyeY() { return this.hw && this.hw[0] > 0.5 ? this.hw[1] + 0.62 : super.eyeY(); }
  height() { return this.hw && this.hw[0] > 0.5 ? this.hw[1] + 0.85 : super.height(); }
  /** Beschuss durch die Wachen trifft Zivilisten nur schwach: verirrte Kugeln sollen eine Mission nicht zufällig beenden */
  damage(n, wer, info = {}) { if (wer && wer.team === 1 && !info.explosive) { n = Math.min(n * 0.25, 14); if (this.health - n < 12) n = 0; } super.damage(n, wer, info); }
  woundArm() { this.armWound = G.time + 25; }
  schreck(k) { const h = this.hr; h.vx -= 3.2 * k; h.vn -= 5 * k; h.vd += 1.6 * k; h.vz += rand(-2, 2) * k; h.hunchT = Math.min(0.45, (h.hunchT || 0) + 0.2 * k); this.zitter = Math.min(1, this.zitter + 0.6 * k); }

  animate(dt) {
    super.animate(dt); if (!this.hw) return;
    const W = this.hw, Z = F[this.haltung] || F.stehen, k = dt > 0 ? 1 - Math.exp(-dt * (this.haltung === 'kauern' ? 9 : 5)) : 0; for (let i = 0; i < W.length; i++) W[i] += (Z[i] - W[i]) * k;
    this.zitter = Math.max(0, this.zitter - dt * 0.12);
    const b = W[0] * (this.down ? 1 - (this.down.w ?? 1) : 1), t = G.time + this.ph, h = this.hr, H = this.hips, atem = Math.sin(t * (1.7 + this.zitter * 1.6)), zit = this.zitter * (Math.sin(t * 31) * 0.5 + Math.sin(t * 23.7) * 0.5);
    for (const m of this.bind) m.visible = this.gefesselt;
    if (b > 0.003) {
      const n1 = this.neck.rotation.y;
      H.position.set(lerp(H.position.x, h.z * 0.05, b), lerp(H.position.y, W[1] - Math.max(0, h.d) * 0.12, b), lerp(H.position.z, -W[2], b));
      H.rotation.set(lerp(H.rotation.x, W[3], b), lerp(H.rotation.y, 0, b), lerp(H.rotation.z, h.z * 0.12, b));
      this.spine.rotation.set(lerp(this.spine.rotation.x, W[4] + h.x - (h.hunch || 0) + atem * 0.012 + zit * 0.004, b), lerp(this.spine.rotation.y, h.y * 0.7 + Math.sin(t * 0.4) * 0.03, b), lerp(this.spine.rotation.z, h.z * 0.7 + Math.sin(t * 0.53) * 0.02, b));
      this.neck.rotation.set(lerp(this.neck.rotation.x, W[5] + h.n - (h.hunch || 0) * 0.5 + Math.sin(t * 0.61) * 0.05 + zit * 0.008, b), lerp(n1, clamp(this.blick || 0, -0.9, 0.9) + Math.sin(t * 0.37) * 0.12, b), lerp(this.neck.rotation.z, Math.sin(t * 0.29) * 0.04, b));
      this.aim.rotation.set(0, 0, 0); this.aim.position.y = 0.44 + atem * 0.004;
      // Beine: Füße an festen Stellen, Knie nach vorn (Zwei-Gelenk-IK wie beim Soldaten)
      H.updateMatrix(); _q.copy(H.quaternion).invert();
      for (let i = 0; i < 2; i++) {
        const L = this.legs[i], s = L.s, o = 6 + i * 4; _v.set(s * W[o], W[o + 1], W[o + 2] - W[2]).sub(H.position).applyQuaternion(_q); _v.x -= s * 0.1; _v.y += 0.02;
        const az = Math.atan2(_v.x, -_v.y), d = Math.hypot(_v.x, _v.y), R = clamp(Math.hypot(d, _v.z), 0.16, 0.886), al = Math.atan2(-_v.z, _v.y > 0 ? -d : d), be = Math.acos(clamp((0.2025 + R * R - 0.1936) / (0.9 * R), -1, 1)), kn = Math.PI - Math.acos(clamp((0.2025 + 0.1936 - R * R) / 0.396, -1, 1));
        _q2.setFromEuler(_e.set(al + be, 0, clamp(az, -0.8, 0.8), 'ZYX')); L.thigh.quaternion.slerp(_q2, b); L.knee.rotation.x = lerp(L.knee.rotation.x, -kn, b); L.foot.rotation.set(lerp(L.foot.rotation.x, clamp(W[o + 3] - (H.rotation.x + al + be - kn), -1.15, 0.75), b), lerp(L.foot.rotation.y, 0, b), lerp(L.foot.rotation.z, 0, b));
      }
      let up = 0;   // Knie und Füße auf den Boden, nicht hinein
      for (const L of this.legs) { _w.set(0, -0.45, 0).applyQuaternion(L.thigh.quaternion); _v.set(L.s * 0.1, -0.02, 0).add(_w); up = Math.max(up, 0.072 - H.position.y - _w.copy(_v).applyQuaternion(H.quaternion).y); }
      H.position.y += Math.min(0.2, up) * b;
    } else { this.neck.rotation.x += W[5]; this.neck.rotation.y += clamp(this.blick || 0, -0.9, 0.9) * (1 - this.gw); }
    // Arme: Handziele im Schulterraum; beim Gehen und Laufen schwingen sie mit
    const fest = clamp(1 - Math.abs(W[15] + 0.5) * 3.2, 0, 1), sp = Math.hypot(this.vel.x, this.vel.z), lauf = clamp((sp - 2.6) / 2.4, 0, 1), sw = this.gw * fest, g = this.gait * Math.PI * 2; if (this.down && this.down.rag) return;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, o = 14 + i * 3, A = this.arms[i], sh = i ? this.mRSh.position : this.mLSh.position; if (b > 0.5) sh.set(s * 0.205, 0, 0.02); _sh.copy(sh);
      const ph = Math.sin(g + (i ? Math.PI : 0) + 0.4) * (this.rev ? -1 : 1);
      _t.set(s * W[o], W[o + 1], W[o + 2]);
      if (sw > 0.01) { _t.x = lerp(_t.x, s * lerp(0.25, 0.17, lauf), sw); _t.y += sw * (lerp(0.02, 0.27, lauf) + Math.max(0, -ph) * lerp(0.05, 0.10, lauf)); _t.z += sw * (lerp(0, -0.16, lauf) + ph * lerp(0.13, 0.24, lauf)); }
      _t.x += zit * 0.004; _t.y += atem * 0.004 + zit * 0.004 - h.d * 0.04;
      _d.subVectors(_t, _sh); let R = _d.length(); _d.divideScalar(R); R = clamp(R, 0.09, (OBER + UNTER) * 0.995); const cA = clamp((OBER * OBER + R * R - UNTER * UNTER) / (2 * OBER * R), -1, 1);
      _p.set(s * W[20], W[21], W[22]); _p.addScaledVector(_d, -_p.dot(_d)).normalize(); _el.copy(_sh).addScaledVector(_d, OBER * cA).addScaledVector(_p, OBER * Math.sqrt(1 - cA * cA)); _t.copy(_sh).addScaledVector(_d, R);
      this._armLage(A, _sh, _el, _t, _p); (i ? this.mREl : this.mLEl).position.copy(_el); (i ? this.mRHa : this.mLHa).position.copy(_t); A.hand.quaternion.copy(REST_HAND[i]);
      if (this.haltung === 'haende') A.hand.quaternion.multiply(_q2.setFromEuler(_e.set(-0.25, 0, 0)));
    }
  }
}

const DU = { stehen: 0.33, knien: 0, kopf: 0, sitz: 0 };
/** Verhalten: gefesselt warten – befreit folgen – unter Beschuss kauern – einsteigen */
export class GeiselBrain {
  constructor(s) { this.s = s; s.brain = this; this.mode = 'gefangen'; this.reset(); }
  reset() { this.target = null; this.path = null; this.i = 0; this.pT = 0; this.angst = 0; this.kT = 0; this.lauf = false; this.stuck = 0; this.lx = 0; this.lz = 0; this.off = rand(-0.8, 0.8); this.ruhe = this.s.haltung; this.ziel = null; }
  onDamaged() { this.angst = 1; this.kT = G.time + rand(1.2, 2.4); this.s.schreck(1); }
  onNearMiss() { if (this.angst < 0.75) this.s.schreck(0.7); this.angst = Math.min(1, this.angst + 0.45); if (this.mode !== 'gefangen' && this.angst > 0.8 && G.time > this.kT) this.kT = G.time + rand(0.9, 2); }
  /** Knall in der Nähe (Schuss oder Explosion): zusammenzucken */
  knall(d, k = 1) { const w = clamp(1 - d / (28 * k), 0, 1); if (w > 0.05) { if (this.angst < 0.5) this.s.schreck(0.35 + w * 0.8); this.angst = Math.min(1, this.angst + w * 0.35); if (k > 1.5 && w > 0.3) this.kT = G.time + rand(1, 2.2); } }
  befreien() { const s = this.s; s.gefesselt = false; this.mode = 'folgen'; this.kT = 0; s.setStance('stand'); s.haltung = 'stehen'; }
  gehZu(x, z) { this.mode = 'gehen'; this.ziel = { x, z }; this.path = null; }
  update(dt) {
    const s = this.s, P = G.player && G.player.s; if (!s.alive) return; this.angst = Math.max(0, this.angst - dt * 0.09); s.pitch = 0;
    if (s.down) { s.move(dt, 0, 0, false, false); return; }
    if (this.mode === 'gefangen') {   // schaut zum Befreier, wenn er nah ist
      if (s.haltung === 'stehen' && this.angst > 0.6) s.haltung = 'kauern'; else if (this.ruhe && s.haltung === 'kauern' && this.angst < 0.15) s.haltung = this.ruhe;
      const d = P && P.alive ? Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z) : 99, z = d < 7 ? angleDiff(s.yaw, Math.atan2(-(P.pos.x - s.pos.x), -(P.pos.z - s.pos.z))) : 0; s.blick = lerp(s.blick || 0, Math.abs(z) < 1.9 ? z : 0, 1 - Math.exp(-dt * 3)); s.move(dt, 0, 0, false, false); return;
    }
    if (G.time < this.kT) { s.haltung = 'kauern'; s.setStance('crouch'); s.move(dt, 0, 0, false, false); return; }
    let gx, gz, halt;
    if (this.mode === 'folgen' && P) { const l = 1.9 + (s.id % 3) * 0.7, a = P.yaw + Math.PI + this.off; gx = P.pos.x - Math.sin(a) * l; gz = P.pos.z - Math.cos(a) * l; halt = 1.1; if (!P.alive) { gx = s.pos.x; gz = s.pos.z; } } else if (this.ziel) { gx = this.ziel.x; gz = this.ziel.z; halt = 0.7; } else { gx = s.pos.x; gz = s.pos.z; halt = 1; }
    const d = Math.hypot(gx - s.pos.x, gz - s.pos.z), ruht = d < halt * (this.geht ? 1 : 2.1);
    if (this.mode === 'gehen' && d < halt) this.da = true;
    this.lauf = this.mode === 'gehen' ? d > 4 : this.lauf ? d > 3.5 : d > 7.5; const duck = this.mode === 'folgen' && P && P.stance !== 'stand' && d < 9 && !this.lauf; s.setStance(duck || (this.angst > 0.7 && ruht) ? 'crouch' : 'stand'); s.haltung = ruht && this.angst > 0.6 ? 'kauern' : 'stehen'; s.hr.hunchT = Math.max(s.hr.hunchT || 0, this.angst * 0.3 + (this.mode === 'folgen' ? 0.1 : 0));
    this.geht = !ruht; if (ruht) { if (P) { const y = Math.atan2(-(P.pos.x - s.pos.x), -(P.pos.z - s.pos.z)); s.yaw += clamp(angleDiff(s.yaw, y), -1.6 * dt, 1.6 * dt); } s.blick = 0; s.move(dt, 0, 0, false, false); return; }
    // Weg: frei -> geradeaus, sonst Wegnetz
    let tx = gx, tz = gz; if ((this.gT = (this.gT || 0) - dt) <= 0) { this.gT = 0.3; this.gerade = d < 14 && G.nav.lineWalkable(s.pos.x, s.pos.z, gx, gz); }
    if (!this.gerade) {
      const e = this.path && this.path[this.path.length - 1]; if ((!this.path || this.i >= this.path.length || Math.hypot(e.x - gx, e.z - gz) > 4) && G.time > this.pT && G.nav.budget > 0) { G.nav.budget--; this.path = G.nav.findPath(s.pos.x, s.pos.z, gx, gz, 6000); this.i = 1; this.pT = G.time + 1; }
      const p = this.path && this.path[Math.min(this.i, this.path.length - 1)]; if (p) { tx = p.x; tz = p.z; if (Math.hypot(p.x - s.pos.x, p.z - s.pos.z) < (p.eng ? 0.35 : 0.8)) this.i++; }
    }
    if ((this.stuck += dt) > 0.8) { if (Math.hypot(s.pos.x - this.lx, s.pos.z - this.lz) < 0.35) { this.gerade = false; this.path = null; this.pT = 0; this.seit = G.time + 0.5; this.sr = Math.random() < 0.5 ? 1 : -1; } this.stuck = 0; this.lx = s.pos.x; this.lz = s.pos.z; }
    let dx = tx - s.pos.x, dz = tz - s.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (this.seit > G.time) [dx, dz] = [dx * 0.4 - dz * this.sr, dz * 0.4 + dx * this.sr];
    const da = angleDiff(s.yaw, Math.atan2(-dx, -dz)); s.yaw += clamp(da, -5 * dt, 5 * dt); const v = Math.max(0.15, Math.cos(da)) * (this.lauf ? 0.92 : clamp(0.42 + d * 0.06, 0.4, 0.75)); s.blick = 0; s.move(dt, dx * v, dz * v, this.lauf && !duck, false);
  }
}
