import * as THREE from 'three';
import { G } from '../core/context.js';
import { Soldier, HIP_H } from './soldier.js';
import { zombieTeile } from './zombiekoerper.js';
import { angleDiff, clamp, lerp, rand } from '../core/utils.js';
import { raySphere, rayCapsule } from '../combat/ballistics.js';
import { exposure } from '../ai/vision.js';
import { REST_HAND } from './body.js';
const _see = new THREE.Vector3();

// Zombies: Körper wie die Soldaten (gleiche Baugruppen, Trefferzonen, Wunden und Ragdolls), aber mit verwester Haut, zerrissener,
// verdreckter und blutiger Kleidung. Haltung: vorgebeugt, Kopf schief, Arme greifen nach vorn oder hängen schlaff; manche humpeln,
// manche rennen, manche kriechen (mit oder ohne Unterschenkel) und ziehen sich mit den Armen über den Boden.
// Angriff: zupacken (bremst den Spieler), Kopf schnellt vor, Biss. Kopftreffer töten sofort, der Rumpf hält viel aus.

// ---------------------------------------------------------------- Baukasten
export const ZVARIANTS = 8;
const kits = new Map();
/** amp: 0 = beide Beine ganz, 1 = links ohne Unterschenkel, 2 = rechts, 3 = beide */
export function zombieKit(v, amp = 0) {
  const key = v + ':' + amp; if (!kits.has(key)) kits.set(key, zombieTeile(v, amp));
  return kits.get(key);
}

// ---------------------------------------------------------------- Zombie
const _yy = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _el = new THREE.Vector3(), _w = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion();
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let ZN = 0;
export class Zombie extends Soldier {
  constructor() {
    super(1, 'Zombie');
    this.zombie = true; this.loadout = null; this.secondary = null; this.noPickup = true;
    this.zv = this.id % ZVARIANTS;
    this.n = ZN++;
  }
  makeKit() { return zombieKit(this.id % ZVARIANTS, this._amp || 0); }
  attachGun() { this.gun = null; }
  /** kind: 'walk' | 'fast' | 'run' | 'crawl'; amp: fehlende Unterschenkel beim Kriecher */
  spawnAs(x, z, yaw, kind, hp, amp = 0) {
    this.kind = kind; this.crawler = kind === 'crawl'; this.amp = this.crawler ? amp : 0;
    // Haltung und Eigenheiten (jeder Zombie etwas anders) – vor spawn(), das schon einmal animiert
    const r = Math.random;
    this.hunch = rand(0.2, 0.5); this.tilt = rand(-0.35, 0.35); this.armStyle = Math.floor(r() * 4); this.twitchT = 0; this.twitch = 0;
    this.crawlPh = r(); this.bodyKind();
    this.spawn(x, z, yaw);
    this.weapons = []; this.wi = 0; this.grenades = { frag: 0, smoke: 0 };
    this.health = this.maxHp = hp; this.legDmg = 0;
    this.legWound = kind === 'walk' && r() < 0.55 ? Infinity : 0; this.limpSide = r() < 0.5 ? -1 : 1;
    if (this.crawler) { this.stance = 'prone'; this.hipH = HIP_H.prone; this.hipV = 0; }
    this.animate(0);
  }
  /** fehlende Unterschenkel: Unterschenkel und Füße ausblenden (der Stumpf gehört zum Oberschenkel-Baukasten) */
  bodyKind() {
    const amp = this.amp || 0;
    if ((this._amp || 0) !== amp) {   // anderer Baukasten (mit Stumpf): Meshes der Oberschenkel tauschen
      this._amp = amp; const kit = this.kit = zombieKit(this.zv, amp);
      for (const [i, n] of [[0, 'thighL'], [1, 'thighR']]) {
        const g = this.legs[i].thigh; for (const m of [...g.children]) if (m.isMesh) { g.remove(m); this.lodM.splice(this.lodM.indexOf(m), 1); }
        for (const { geo, lo, mat } of kit[n]) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.userData.lod = [geo, lo]; g.add(m); this.lodM.push(m); }
      }
      if (this.bb) this.bb.build();   // zusammengefassten Körper mit den neuen Teilen neu bilden
      this.wounds.clear();
    }
    this.legs[0].knee.visible = !(amp & 1); this.legs[1].knee.visible = !(amp & 2);
  }
  onRagdoll(r) {
    if (this.amp & 1) r.amputate('shinL'); if (this.amp & 2) r.amputate('shinR');
    r.helmetOff = true;
  }
  /** Rumpf hält viel aus, Kopftreffer töten (Soldier: Kopf mit Energie > 60 J = 999) */
  damage(amount, attacker, info = {}) {
    if (amount < 500 && !info.explosive && info.weapon !== 'Handgranate') amount *= info.zone === 'torso' ? 0.55 : info.zone === 'arm' ? 0.45 : info.zone === 'leg' ? 0.6 : 1;
    super.damage(amount, attacker, info);
  }
  update(dt) { if (!this.alive) return; const h = this.health; super.update(dt); this.health = Math.min(this.health, h); }   // keine Erholung
  /** Beintreffer: meist nur Straucheln; zerschossene Beine -> Sturz und Weiterkriechen */
  knockDown(point, W, dir) {
    this.legDmg += W.dep;
    if (this.stance === 'prone' || this.down) return;
    if (this.legDmg > 1100 + Math.random() * 900 || W.dep > 2600) {
      const P = this.hb.pts, s = point.distanceTo(P[11]) + point.distanceTo(P[9]) < point.distanceTo(P[12]) + point.distanceTo(P[10]) ? -1 : 1;
      this.crawler = true; this.kind = 'crawl'; this._fall(s, point, dir, W); this.down.up = rand(0.7, 1.3);
      if (this.brain) this.brain.speed = rand(0.45, 0.8);
      return;
    }
    const h = this.hr; h.vd += 5; h.vx -= 2.2; this.stagger = G.time + 0.55;
  }
  umwerfen(x, y, z, k) { if (k > 0.55 && this.stance !== 'prone') { this.crawler = true; this.kind = 'crawl'; if (this.brain) this.brain.speed = rand(0.45, 0.8); } super.umwerfen(x, y, z, k); }
  /** nach dem Sturz nicht aufstehen, sondern aus der Lage am Boden ins Kriechen übergehen */
  _downPose(dt) {
    if (!this.crawler) return super._downPose(dt);
    const d = this.down; d.t += dt;
    const none = { w: 0, s: d.s, yaw: d.yaw, turn: 0, hy: 0.2, hx: 0, hw: 0, hz: 0, px: 0, pz: 0, sx: 0, drop: 0, hurt: [0, 0, 0, 0], good: [0, 0, 0, 0] };
    if (d.rag) {
      const calm = Math.hypot(this.vel.x, this.vel.z) < 0.4;
      if (d.t < d.up || (!calm && d.t < d.up + 2)) return none;
      const P = d.rag.p, dx = P[1].x - P[2].x, dz = P[1].z - P[2].z; this._ragMove(); this.vel.set(0, 0, 0);
      d.yaw = Math.hypot(dx, dz) > 0.1 ? Math.atan2(-dx, -dz) : this.yaw; this.yaw = this.cy = d.yaw;
      this.root.position.copy(this.pos); this.root.rotation.y = d.yaw; this._ragCapture(d.rag); G.ragdolls.release(d.rag); d.rag = null; d.b = 0;
      this.stance = 'prone'; this.hipH = HIP_H.prone; this.hipV = 0;
    }
    d.b = Math.min(1, d.b + dt / 0.7);
    if (d.b >= 1) { this._restBones(); this.down = null; this.cy = this.yaw; return null; }
    none.turn = 1; return none;
  }
  /** Trefferzonen ohne fehlende Unterschenkel */
  raycast(ox, oy, oz, dx, dy, dz, maxT) {
    if (!this.amp) return super.raycast(ox, oy, oz, dx, dy, dz, maxT);
    const P = this.hb.pts; if (!P.length) return null;
    let best = maxT, zone = null, t;
    t = raySphere(ox, oy, oz, dx, dy, dz, P[0].x, P[0].y, P[0].z, 0.15); if (t >= 0 && t < best) { best = t; zone = 'head'; }
    t = rayCapsule(ox, oy, oz, dx, dy, dz, P[2].x, P[2].y, P[2].z, P[1].x, P[1].y, P[1].z, 0.2); if (t >= 0 && t < best) { best = t; zone = 'torso'; }
    const caps = [[3, 7, 0.07, 'arm'], [4, 8, 0.07, 'arm'], [9, 11, 0.09, 'leg'], [10, 12, 0.09, 'leg']];
    if (!(this.amp & 1)) caps.push([11, 13, 0.08, 'leg']); if (!(this.amp & 2)) caps.push([12, 14, 0.08, 'leg']);
    for (const [a, b, r, z] of caps) { t = rayCapsule(ox, oy, oz, dx, dy, dz, P[a].x, P[a].y, P[a].z, P[b].x, P[b].y, P[b].z, r); if (t >= 0 && t < best) { best = t; zone = z; } }
    return zone ? { t: best, zone } : null;
  }

  // ---------------------------------------------------------------- Haltung
  animate(dt) {
    super.animate(dt);
    if (this.down || !this.alive) return;
    if (this.stance === 'prone') this._crawlPose(dt); else this._walkPose(dt);
  }
  /** Zwei-Gelenk-IK eines Arms zu einem Ziel im Schulterraum (aim) */
  _arm(i, tx, ty, tz, pole = 0.55) {
    const A = this.arms[i], s = A.s, a = 0.29, b = 0.27, sh = (i ? this.mRSh : this.mLSh).position;
    _t.set(tx, ty, tz); _d.subVectors(_t, sh); let L = _d.length() || 1; _d.divideScalar(L); L = clamp(L, 0.12, (a + b) * 0.998);
    const cA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1); _p.set(s * pole, -1, 0.3); _p.addScaledVector(_d, -_p.dot(_d)).normalize();
    _el.copy(sh).addScaledVector(_d, a * cA).addScaledVector(_p, a * Math.sqrt(1 - cA * cA)); _t.copy(sh).addScaledVector(_d, L);
    this._armLage(A, sh, _el, _t, _p); _w.subVectors(_t, _el).normalize();
    A.hand.quaternion.setFromAxisAngle(_yy, s * 1.5 * clamp(-_w.z, 0, 1)).multiply(REST_HAND[i]);   // hängend zeigt die Handfläche zum Bein, ausgestreckt nach unten
   
    (i ? this.mREl : this.mLEl).position.copy(_el); (i ? this.mRHa : this.mLHa).position.copy(_t);
  }
  /** Blick zum Ziel: Gierwinkel relativ zum Körper, Neigung */
  _lookAt(tgt) {
    if (!tgt) return [0, 0];
    const dx = tgt.x - this.pos.x, dz = tgt.z - this.pos.z, dy = tgt.y - (this.pos.y + (this.stance === 'prone' ? 0.4 : 1.55));
    return [clamp(angleDiff(this.yaw, Math.atan2(-dx, -dz)), -0.9, 0.9), clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.7, 0.7)];
  }
  _walkPose(dt) {
    const B = this.brain, TAU = Math.PI * 2, t = G.time + this.n * 3.7, g = this.gait, gw = this.gw, sp = Math.hypot(this.vel.x, this.vel.z), run = clamp((sp - 2.2) / 2, 0, 1);
    const atk = B ? B.lunge() : 0, grab = B ? B.grab() : 0, tgt = B && B.tgtPos;
    // Zucken: ab und zu ruckt der Kopf oder eine Schulter
    if ((this.twitchT -= dt) <= 0) { this.twitchT = rand(0.6, 3.5); this.twitch = rand(-1, 1); }
    this.twitch *= Math.exp(-dt * 7);
    const sw = Math.sin(TAU * g) * gw;
    // Rumpf: vorgebeugt, beim Rennen noch tiefer, beim Biss schnellt er vor
    this.spine.rotation.x += -this.hunch - 0.05 * Math.sin(TAU * 2 * g) * gw - run * 0.25 - atk * 0.42;
    this.spine.rotation.z += this.tilt * 0.35 + Math.sin(t * 0.6) * 0.04 + this.twitch * 0.06;
    this.spine.rotation.y += sw * 0.12;
    // Schultern folgen dem Rumpf (nicht dem Blick)
    this.aim.rotation.set(0.12 + this.hunch * 0.3, 0, 0); this.aim.position.y = 0.42;
    // Kopf: schief, nickt im Schritt, sucht das Ziel
    const [ly, lp] = this._lookAt(tgt);
    this.neck.rotation.set(lp + this.hunch * 0.9 + run * 0.2 - 0.1 + Math.sin(TAU * 2 * g + 1) * 0.06 * gw + atk * 0.55 + this.twitch * 0.25,
      ly * 0.75 + this.twitch * 0.3, this.tilt + Math.sin(t * 0.9) * 0.07 + this.twitch * 0.15);
    // Arme: greifen nach vorn / hängen / einer hoch, einer schlaff; rennend schlagen sie mit
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, ph = Math.sin(TAU * g + i * Math.PI) * gw, style = this.armStyle === 3 ? (i ? 0 : 1) : this.armStyle === 2 ? 1 : 0;
      let x, y, z;
      if (style === 0 && !run) { x = s * (0.17 + Math.sin(t * 0.7 + i) * 0.02); y = -0.06 + ph * 0.05 + Math.sin(t * 1.3 + i * 2) * 0.03; z = -0.47 + ph * 0.04; }   // nach vorn ausgestreckt
      else { x = s * (0.26 + run * 0.02); y = -0.5 + Math.abs(ph) * 0.06 * (1 + run * 3) + run * 0.18; z = 0.02 - ph * (0.12 + run * 0.3); }   // hängend, pendelnd
      if (grab > 0 && tgt) {   // Zupacken: Hände zu den Schultern des Ziels
        _v.set(tgt.x + s * 0.18 * Math.cos(this.yaw), tgt.y - 0.25, tgt.z - s * 0.18 * Math.sin(this.yaw)); this.aim.updateWorldMatrix(true, false); this.aim.worldToLocal(_v);
        x = lerp(x, _v.x, grab); y = lerp(y, _v.y, grab); z = lerp(z, Math.max(_v.z, -0.58), grab);
      }
      this._arm(i, x, y, z, style === 0 ? 0.35 : 0.6);
    }
  }
  _crawlPose(dt) {
    const B = this.brain, TAU = Math.PI * 2, t = G.time + this.n * 3.7, sp = Math.hypot(this.vel.x, this.vel.z), atk = B ? B.lunge() : 0, grab = B ? B.grab() : 0, tgt = B && B.tgtPos;
    this.crawlPh = (this.crawlPh + dt * (sp > 0.08 ? 0.35 + sp * 1.25 : 0.12)) % 1;
    const p0 = this.crawlPh, pull = (ph) => ph < 0.62;
    // Oberkörper auf die Arme gestützt, wiegt sich mit jedem Zug
    this.spine.rotation.x += 0.42 + Math.sin(TAU * 2 * p0) * 0.07 + atk * 0.25;
    this.spine.rotation.z += Math.sin(TAU * p0) * 0.09;
    this.hips.rotation.z += Math.sin(TAU * p0) * 0.07;
    const [ly, lp] = this._lookAt(tgt);
    this.neck.rotation.set(0.95 + lp - 0.2 + atk * 0.5 + Math.sin(t * 1.1) * 0.05, ly * 0.8, this.tilt * 0.6 + Math.sin(TAU * p0) * 0.08);
    this.aim.rotation.set(-(this.hips.rotation.x + this.spine.rotation.x), 0, 0); this.aim.position.y = 0.42;
    this.root.updateMatrixWorld(true); this.aim.getWorldPosition(_w);
    const gy = G.world.groundHeight(this.pos.x, this.pos.z, this.pos.y + 0.5) - _w.y + 0.035;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, ph = (p0 + i * 0.5) % 1;
      let x, y, z;
      if (pull(ph)) { const u = ph / 0.62; x = s * (0.24 - u * 0.05); y = gy; z = lerp(-0.56, -0.04, u); }
      else { const u = smooth(0, 1, (ph - 0.62) / 0.38); x = s * 0.2; y = gy + Math.sin(u * Math.PI) * 0.2; z = lerp(-0.04, -0.58, u); }
      if (grab > 0 && tgt) { _v.set(tgt.x, tgt.y, tgt.z); this.aim.worldToLocal(_v); x = lerp(x, _v.x + s * 0.1, grab); y = lerp(y, Math.max(gy, _v.y), grab); z = lerp(z, Math.max(_v.z, -0.58), grab); }
      this._arm(i, x, y, z, 0.9);
    }
    // Beine schleifen nach, zucken manchmal
    for (let i = 0; i < 2; i++) {
      const L = this.legs[i], s = i ? 1 : -1;
      L.thigh.rotation.set(0.08 + Math.sin(TAU * p0 + i) * 0.05, 0, s * 0.2); L.knee.rotation.x = -0.25 - Math.max(0, Math.sin(TAU * p0 + i * 2)) * 0.25; L.foot.rotation.set(-1.15, 0, 0);
    }
  }
}

// ---------------------------------------------------------------- Verhalten
/** Wahrnehmung: im Dunkeln sieht ein Zombie nur nah; wer ihn mit der Lampe anleuchtet, verrät sich weit; wer auf ihn schießt, lockt ihn an. Schüsse auf andere hört er nicht.
 *  Jagd: in der Welle wittern sie grob, wo der Spieler ist; mit Kontakt verfolgen sie ihn genau. Angriff: zupacken, Kopf vor, Biss. */
export class ZombieBrain {
  constructor(s, o = {}) {
    this.s = s; s.brain = this; this.mode = 'hunt'; this.target = null;
    this.speed = o.speed ?? 1; this.run = !!o.run; this.dmg = o.dmg ?? 1; this.sense = o.sense ?? 1;
    this.reset();
  }
  reset() { this.state = 'hunt'; this.path = null; this.pathIdx = 0; this.repathT = 0; this.seenT = -99; this.lastSeen = null; this.atkT = 0; this.cool = rand(0.3, 1); this.thinkT = Math.random() * 0.3; this.groanT = rand(1, 6); this.tgtPos = null; this.stuckT = 0; this.lastP = null; this.wobble = rand(0, 6); this.huntOff = { x: rand(-10, 10), z: rand(-10, 10) }; }
  onDamaged(attacker) { if (attacker) { this.seenT = G.time; this.lastSeen = attacker.pos.clone(); this.state = 'chase'; } }
  onNearMiss(b) { const o = b.owner && (b.owner.ref || b.owner); if (o && o.pos) { this.lastSeen = o.pos.clone(); if (this.state !== 'chase') this.state = 'search'; } }
  /** Vorschnellen beim Biss (0..1) und Zupacken (0..1) für die Haltung */
  lunge() { const t = this.atkT; return t <= 0 ? 0 : t < 0.32 ? smooth(0, 0.32, t) * 0.35 : t < 0.52 ? 0.35 + smooth(0.32, 0.46, t) * 0.65 : 1 - smooth(0.52, 0.9, t); }
  grab() { const t = this.atkT; return t <= 0 ? 0 : smooth(0, 0.25, t) * (1 - smooth(0.7, 1.0, t)); }
  update(dt) {
    const s = this.s, P = G.player && G.player.s;
    if (!s.alive) return;
    if (s.down) { s.move(dt, 0, 0, false, false); return; }
    const crawl = s.stance === 'prone';
    // --- Wahrnehmung (gestaffelt)
    if ((this.thinkT -= dt) <= 0 && P) {
      this.thinkT = 0.25 + Math.random() * 0.1;
      if (P.alive) {
        const dx = P.pos.x - s.pos.x, dz = P.pos.z - s.pos.z, d = Math.hypot(dx, dz), F = G.flashlight;
        let range = (G.map && G.map.id === 'horror' ? 9 : 13) * this.sense;
        if (F && F.k > 0.5) {   // Lampe an: angeleuchtet sieht er den Spieler weit, die Lampe selbst verrät ihn auch von der Seite
          const L = F.dir, l = Math.max(d, 0.1), c = -(dx * L.x + dz * L.z) / l;
          range = Math.max(range, c > 0.9 ? 48 : c > 0.5 ? 30 : 18);
        }
        if (P.sprinting) range = Math.max(range, 14); else if (Math.hypot(P.vel.x, P.vel.z) > 0.5) range = Math.max(range, 6);
        if (this.goal === 'fire' && G.horde && !G.horde.camp.out) range = Math.min(range, 7);   // will zum Feuer: achtet nur auf ganz Nahes
        if (d < 2.2 || (d < range && exposure(_see.set(s.pos.x, s.pos.y + (crawl ? 0.4 : 1.6), s.pos.z), P, true).v > 0.12)) {
          if (this.state !== 'chase' && G.audio && Math.random() < 0.6) G.audio.zombie('alert', s.pos.x, s.pos.y + 1.4, s.pos.z, s.n);
          this.state = 'chase'; this.seenT = G.time; this.lastSeen = P.pos.clone();
        }
      }
      if (this.state === 'chase' && (!P.alive || G.time - this.seenT > 4)) this.state = this.lastSeen && P.alive ? 'search' : 'hunt';
    }
    // --- Stöhnen
    if ((this.groanT -= dt) <= 0) { this.groanT = this.state === 'chase' ? rand(2.5, 6) : rand(5, 13); if (G.audio) G.audio.zombie(this.state === 'chase' ? 'chase' : 'groan', s.pos.x, s.pos.y + (crawl ? 0.4 : 1.5), s.pos.z, s.n); }
    // --- Ziel
    let gx, gz, direct = false, want = this.speed;
    if (P && P.alive && this.state === 'chase') { gx = P.pos.x; gz = P.pos.z; direct = true; }
    else if (this.state !== 'search' && G.horde && G.horde.camp && !G.horde.camp.out && (this.goal === 'fire' || !(P && P.alive))) {   // zum Lagerfeuer, dort austreten
      const C = G.horde.camp.pos; if (this.fireA === undefined) this.fireA = Math.random() * Math.PI * 2;
      const dc = Math.hypot(C.x - s.pos.x, C.z - s.pos.z);
      if (dc < (crawl ? 1.45 : 1.75)) { this.atFire = true; gx = C.x; gz = C.z; } else { this.atFire = false; gx = C.x + Math.cos(this.fireA) * 1.2; gz = C.z + Math.sin(this.fireA) * 1.2; }
    }
    else if (this.state === 'search' && this.lastSeen) { gx = this.lastSeen.x; gz = this.lastSeen.z; if (Math.hypot(gx - s.pos.x, gz - s.pos.z) < 2) { this.state = 'hunt'; this.lastSeen = null; } }
    else if (P) { gx = P.pos.x + this.huntOff.x; gz = P.pos.z + this.huntOff.z; want *= 0.75; if (Math.hypot(gx - s.pos.x, gz - s.pos.z) < 4) { this.huntOff = { x: rand(-12, 12), z: rand(-12, 12) }; } }
    if (this.state === 'chase' || gx === undefined || !G.horde || Math.hypot(G.horde.camp.pos.x - gx, G.horde.camp.pos.z - gz) > 1.5) this.atFire = false;
    this.tgtPos = P && P.alive && this.state === 'chase' ? _tp.set(P.pos.x, P.pos.y + (crawl ? 0.25 : 1.45), P.pos.z) : this.atFire ? _tp.set(G.horde.camp.pos.x, G.horde.camp.pos.y + 0.15, G.horde.camp.pos.z) : null;
    // --- Angriff
    this.cool -= dt;
    if (this.atkT > 0) {
      const t0 = this.atkT; this.atkT += dt;
      if (t0 < 0.48 && this.atkT >= 0.48) { if (this.atkFire) this._douse(crawl); else this._bite(P, crawl); }
      if (this.atkT > 0.95) { this.atkT = 0; this.cool = this.atkFire ? rand(0.7, 1.3) : rand(0.45, 1.0); this.atkFire = false; }
    } else if (this.atFire && this.cool <= 0) {   // Erde und Asche ins Feuer schlagen
      const C = G.horde.camp.pos, face = Math.abs(angleDiff(s.yaw, Math.atan2(-(C.x - s.pos.x), -(C.z - s.pos.z))));
      if (face < 0.8) { this.atkT = 1e-4; this.atkFire = true; if (G.audio && Math.random() < 0.5) G.audio.zombie('attack', s.pos.x, s.pos.y + 1.4, s.pos.z, s.n); }
    } else if (P && P.alive && this.state === 'chase' && this.cool <= 0) {
      const dx = P.pos.x - s.pos.x, dz = P.pos.z - s.pos.z, d = Math.hypot(dx, dz), face = Math.abs(angleDiff(s.yaw, Math.atan2(-dx, -dz)));
      if (d < (crawl ? 1.15 : 1.25) && face < 0.9 && Math.abs(P.pos.y - s.pos.y) < 1.2) { this.atkT = 1e-4; if (G.audio) G.audio.zombie('attack', s.pos.x, s.pos.y + 1.4, s.pos.z, s.n); }
    }
    // --- Bewegung
    if (gx === undefined) { s.move(dt, 0, 0, false, false); return; }
    const near = Math.hypot(gx - s.pos.x, gz - s.pos.z);
    if (direct && (near > 22 || !G.nav.lineWalkable(s.pos.x, s.pos.z, gx, gz))) direct = false;
    let tx = gx, tz = gz;
    if (!direct) {
      const end = this.path && this.path[this.path.length - 1];
      if ((!this.path || this.pathIdx >= this.path.length || (end && Math.hypot(end.x - gx, end.z - gz) > 5)) && G.time > this.repathT && G.nav.budget > 0) {
        G.nav.budget--; this.path = G.nav.findPath(s.pos.x, s.pos.z, gx, gz, 4000); this.pathIdx = 1; this.repathT = G.time + rand(1.2, 2.2);
      }
      const p = this.path && this.path[this.pathIdx];
      if (p) { tx = p.x; tz = p.z; if (Math.hypot(p.x - s.pos.x, p.z - s.pos.z) < (p.eng ? 0.35 : 0.9)) this.pathIdx++; }
    }
    let dx = tx - s.pos.x, dz = tz - s.pos.z; const dl = Math.hypot(dx, dz);
    const stop = (this.state === 'chase' && P && Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z) < (crawl ? 0.75 : 0.7)) || (this.atFire && Math.hypot(gx - s.pos.x, gz - s.pos.z) < (crawl ? 1.2 : 1.4));
    // drehen (Kriecher langsam), dann in Blickrichtung gehen; im Biss fast stehen bleiben
    const wantYaw = dl > 0.05 ? Math.atan2(-dx, -dz) : s.yaw, turn = (crawl ? 1.6 : 3.2) * dt, da = angleDiff(s.yaw, wantYaw);
    s.yaw += clamp(da, -turn, turn); s.pitch = 0;
    if (stop || dl < 0.05) { s.move(dt, 0, 0, false, false); return; }
    const k = Math.max(0, Math.cos(da)) ** 2 * (this.atkT > 0 ? 0.15 : 1);
    // Taumeln: Richtung schwankt etwas
    const wob = Math.sin(G.time * 0.9 + this.wobble) * (crawl ? 0.05 : 0.18), fx = -Math.sin(s.yaw + wob), fz = -Math.cos(s.yaw + wob);
    const runNow = this.run && this.state === 'chase' && !crawl;
    const max = crawl ? 0.8 : runNow ? 6.4 : 3.9, limp = s.legWound > G.time ? 0.67 : 1, v = Math.min(1, want / (max * limp)) * k;
    s.move(dt, fx * v, fz * v, runNow, false);
    // festgefahren: kurz zur Seite
    this.stuckT += dt;
    if (this.stuckT > 1.5) { const l = this.lastP; if (l && Math.hypot(l.x - s.pos.x, l.z - s.pos.z) < 0.25 && v > 0.1) { this.path = null; this.repathT = 0; s.yaw += rand(-1.2, 1.2); } this.lastP = { x: s.pos.x, z: s.pos.z }; this.stuckT = 0; }
  }
  /** Feuer austreten: Schaden an der Glut je nach Art (Kriecher schwächer) */
  _douse(crawl) {
    const C = G.horde && G.horde.camp; if (!C || C.out) return;
    const s = this.s; if (Math.hypot(C.pos.x - s.pos.x, C.pos.z - s.pos.z) > 2.1) return;
    C.douse((crawl ? 3 : 5) * this.dmg, s);
  }
  /** Biss: trifft, wenn der Spieler noch in Reichweite vor ihm ist */
  _bite(P, crawl) {
    const s = this.s; if (!P || !P.alive) return;
    const dx = P.pos.x - s.pos.x, dz = P.pos.z - s.pos.z, d = Math.hypot(dx, dz);
    if (d > (crawl ? 1.35 : 1.45) || Math.abs(angleDiff(s.yaw, Math.atan2(-dx, -dz))) > 1.1 || Math.abs(P.pos.y - s.pos.y) > 1.3) { if (G.audio) G.audio.zombie('snap', s.pos.x, s.pos.y + 1.4, s.pos.z, s.n); return; }
    const dmg = (crawl ? rand(9, 14) : rand(15, 22)) * this.dmg, hy = P.pos.y + (crawl ? 0.35 : 1.35);
    P.slowT = G.time + 0.6; P.slowK = crawl ? 0.7 : 0.45;
    P.damage(dmg, s, { weapon: crawl ? 'Biss ins Bein' : 'Biss', zone: crawl ? 'leg' : 'torso' });
    if (G.audio) G.audio.zombie('bite', P.pos.x, hy, P.pos.z, s.n);
    if (G.player) { G.player.addShake(crawl ? 0.25 : 0.45); G.player.flinch(25); }
    const E = G.effects; if (E) { const B = E.gore, ox = (s.pos.x + P.pos.x) / 2, oz = (s.pos.z + P.pos.z) / 2; B.mist(ox, hy, oz, -dx * 0.5, 0.4, -dz * 0.5, 5, 1.6, 0.06, 0.4); for (let i = 0; i < 8; i++) B.drop(ox, hy, oz, rand(-1.2, 1.2), rand(0, 1.5), rand(-1.2, 1.2), rand(0.003, 0.007)); }
  }
}
const _tp = new THREE.Vector3();
