import * as THREE from 'three';
import { G } from '../core/context.js';
import { AMMO, ballisticTable, tableLookup } from '../combat/ballistics.js';
import { angleDiff, clamp, gauss, rand } from '../core/utils.js';
import { PRIMARIES } from '../combat/weapons.js';
import { Learn } from './learn.js';
const PRIM = new Set(PRIMARIES);

/** Schwierigkeitsgrade: Reaktionszeit (s), Anfangs-Zielfehler (mrad), Einschwingrate (1/s), Drehrate (rad/s),
 *  sway = bleibendes Zittern/Nachführfehler (mrad, Standardabweichung) – ein Mensch hält nie perfekt still,
 *  head = Anteil der Gefechte, in denen bewusst auf den Kopf gezielt wird (sonst Brustmitte) */
export const DIFF = {
  leicht: { react: 0.95, err: 60, settle: 1.0, turn: 3.0, lead: 0.4, drop: 0.5, nade: 0.04, spot: 0.7, sway: 13, head: 0 },
  normal: { react: 0.6, err: 40, settle: 1.5, turn: 4.5, lead: 0.65, drop: 0.8, nade: 0.1, spot: 1.0, sway: 9, head: 0.03 },
  schwer: { react: 0.42, err: 28, settle: 2.1, turn: 6.0, lead: 0.85, drop: 0.95, nade: 0.18, spot: 1.25, sway: 6.5, head: 0.07 },
  elite: { react: 0.3, err: 20, settle: 2.8, turn: 7.5, lead: 0.95, drop: 1.0, nade: 0.25, spot: 1.5, sway: 4.8, head: 0.12 },
};
const KEEP = 1.0;   // s: so lange bleibt ein Ziel nach dem Verlust der Sichtlinie „im Gefecht“ (kein Flackern zwischen Kampf und Suche)
export const RANGE = { pistol: 55, revolver: 70, smg: 70, shotgun: 32, rifle: 220, ak: 200, bullpup: 240, lmg: 220, battle: 300, dmr: 350, sniper: 650, amr: 800 };
const _eye = new THREE.Vector3(), _t = new THREE.Vector3();

function smokeBlocks(ax, ay, az, bx, by, bz) {
  for (const s of G.smokes) {
    if (s.r < 1) continue;
    const dx = bx - ax, dy = by - ay, dz = bz - az, L2 = dx * dx + dy * dy + dz * dz;
    let t = ((s.x - ax) * dx + (s.y - ay) * dy + (s.z - az) * dz) / (L2 || 1); t = clamp(t, 0, 1);
    const qx = ax + dx * t - s.x, qy = ay + dy * t - s.y, qz = az + dz * t - s.z;
    if (qx * qx + qy * qy * 2 + qz * qz < s.r * s.r) return true;
  }
  return false;
}

export class Bot {
  constructor(soldier, diff = 'normal') {
    this.s = soldier; soldier.brain = this;
    this.k = DIFF[diff] || DIFF.normal;
    this.aimErr = new THREE.Vector2(); this.sway = new THREE.Vector2(); this.lastSol = null;
    this.lastKnown = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.target = null; this.targetVisible = false; this.lastSeen = -99; this.reactAt = 0;
    this.path = null; this.pathIdx = 0; this.goal = null; this.goalT = 0; this.repathT = 0;
    this.thinkT = Math.random() * 0.3; this.mode = 'objective';
    this.cover = null; this.coverCheckT = 0; this.peekT = 0; this.peeking = false;
    this.burst = 0; this.burstPause = 0; this.nextShot = 0; this.strafe = 1; this.strafeT = 0;
    this.stuckT = 0; this.stuckPos = new THREE.Vector3(Infinity, 0, 0); this.stuckN = 0;
    this.nadeT = G.time + rand(8, 20); this.threat = null; this.aimHead = false; this.sway.set(0, 0); this.lastSol = null; this.glance = null; this.glanceNext = G.time + rand(2, 6);
    this.holdT = 0; this.stabAt = 0; this.direct = false;
  }

  onDamaged(attacker) {
    if (attacker && attacker.team !== this.s.team && attacker.alive) {
      this.threat = attacker; this.lastKnown.copy(attacker.pos); this.lastSeen = Math.max(this.lastSeen, G.time - 2);
      if (!this.target) { this.target = attacker; this.reactAt = G.time + this.k.react * 1.3; }
      if (attacker.isPlayer) Learn.playerHit(attacker.pos);
    }
    // getroffen: Zusammenzucken – Ziel verrissen, kurz kein Schuss
    this.aimErr.x += gauss() * 0.02; this.aimErr.y += gauss() * 0.015;
    this.reactAt = Math.max(this.reactAt, G.time + rand(0.12, 0.3));
  }
  onNearMiss(b) {
    const o = b.owner && b.owner.ref ? b.owner.ref : b.owner;
    if (o && o.alive && o.team !== this.s.team && !this.targetVisible) { this.threat = o; this.lastKnown.copy(o.pos); if (!this.target) this.lastSeen = G.time - 3; }
  }

  // ---------------------------------------------------------------- Wahrnehmung
  perceive() {
    const s = this.s, eye = s.eyePos(_eye), vd = G.map.viewDist;
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    let best = null, bestScore = Infinity;
    const grace = G.match.graceUntil && G.time < G.match.graceUntil, conceal = G.map.conceal;
    for (const e of G.soldiers) {
      if (!e.alive || e.team === s.team) continue;
      if (grace && e !== s.lastThreat && e !== this.threat) continue;   // Battle Royale: Schonfrist beim Aufwachen (wer beschossen wird, wehrt sich)
      const dx = e.pos.x - s.pos.x, dz = e.pos.z - s.pos.z, d = Math.hypot(dx, dz);
      if (d > vd) continue;
      const loud = e.weapon && G.time - e.weapon.lastShot < 1.2 && d < (e.weapon.def.suppressed ? 35 : 90); // Schalldämpfer: schwerer zu orten
      // Wald verdeckt: je dichter der Bewuchs am Standort des Gegners (und am eigenen), desto kürzer die Sichtweite
      const cv = conceal && !loud && e !== this.target ? Math.max(conceal(e.pos.x, e.pos.z), conceal(s.pos.x, s.pos.z) * 0.7) : 0;
      if (cv > 0 && d > 45 + (1 - cv) * 125) continue;
      const facing = (dx * fx + dz * fz) / (d || 1);
      if (facing < 0.2 && d > 7 && !loud && e !== this.threat && e !== this.target) continue;
      const hy = e.pos.y + e.eyeY(), cy = e.pos.y + e.height() * 0.5;
      const vis = G.world.lineClear(eye.x, eye.y, eye.z, e.pos.x, hy, e.pos.z) || G.world.lineClear(eye.x, eye.y, eye.z, e.pos.x, cy, e.pos.z);
      if (!vis || smokeBlocks(eye.x, eye.y, eye.z, e.pos.x, hy, e.pos.z)) continue;
      if (e !== this.target) {
        let p = this.k.spot * clamp(1.3 - d / vd, 0.12, 1);
        if (e.stance === 'prone') p *= 0.35; else if (e.stance === 'crouch') p *= 0.7;
        if (loud) p *= 2.5;
        if (Math.hypot(e.vel.x, e.vel.z) > 1) p *= 1.4;
        if (facing < 0.2) p *= 0.5;
        if (cv > 0) p *= 1 - 0.55 * cv;
        if (e.isPlayer) p *= 1 + 0.4 * Learn.expect(e.pos.x, e.pos.z);   // gelernt: „dort schießt er gern“ – dort schauen sie genauer hin
        if (Math.random() > p) continue;
      }
      const score = d * (e === this.target ? 0.6 : 1) * (e === s.lastThreat ? 0.6 : 1);
      if (score < bestScore) { bestScore = score; best = e; }
    }
    if (best) {
      if (best !== this.target || !this.targetVisible) {
        const d = best.pos.distanceTo(s.pos), fresh = best !== this.target || G.time - this.lastSeen > KEEP;
        if (best !== this.target) this.aimHead = d < 60 && Math.random() < this.k.head;
        this.target = best;
        if (fresh) {   // nur bei neuem Ziel bzw. nach echtem Sichtverlust neu reagieren – kurzes Verdecken (Baum, Zaun) setzt nichts zurück
          const m = best.isPlayer ? Learn.skillMul() : 1;
          this.reactAt = G.time + this.k.react * m * rand(0.75, 1.35) * (1 + s.suppression);
          this.aimErr.set(gauss(), gauss()).multiplyScalar(this.k.err * m * 0.001 * (1 + d / 120) * (1 + s.suppression));
        }
      }
      this.targetVisible = true; this.lastSeen = G.time; this.lastKnown.copy(best.pos);
    } else {
      this.targetVisible = false;
      if (this.target && (!this.target.alive || G.time - this.lastSeen > 7)) this.target = null;
    }
    // gelernt: ohne Ziel ab und zu zur Stelle schauen, von der aus der Spieler zuletzt geschossen hat
    const P = G.player && G.player.s;
    if (!this.target && P && P.team !== s.team && G.time > this.glanceNext) {
      this.glanceNext = G.time + rand(4, 9);
      const sp = Learn.likelySpot(s.pos.x, s.pos.z);
      this.glance = sp && Math.random() < 0.6 ? { x: sp.x, z: sp.z, until: G.time + rand(1, 2.2) } : null;
    }
  }

  // ---------------------------------------------------------------- Entscheidungen
  decide() {
    const s = this.s, w = s.weapon;
    if (!this.targetVisible && !w.reloading && w.mag < w.def.mag * 0.4 && w.reserve > 0) w.startReload();
    if (w.mag === 0 && w.reserve === 0 && s.wi === 0 && s.weapons[1]) s.setWeapon(1);
    else if (w.mag === 0 && w.reserve === 0 && !w.def.melee && s.weapons[3]) s.setWeapon(3);   // leergeschossen und ohne Seitenwaffe: Messer ziehen
    if (s.wi === 1 && !this.targetVisible && s.weapons[0] && s.weapons[0].mag + s.weapons[0].reserve > 0) s.setWeapon(0);
    // Primärwaffe verloren (Armtreffer)? -> nächste herumliegende Waffe aufheben
    if (!s.weapons[0] && G.pickups && !s.noPickup) {
      const near = G.pickups.nearest(s.pos.x, s.pos.y, s.pos.z, 40, (p) => PRIM.has(p.w.id) && (!p.claimed || p.claimed === s || !p.claimed.alive));
      if (near) {
        if (near.d < 1.6) { s.weapons[0] = G.pickups.take(near.p); s.setWeapon(0); this.goal = null; this.path = null; }
        else if (!this.targetVisible || near.d < 10) {
          near.p.claimed = s; this.mode = 'objective'; this.cover = null;
          if (!this.goal || this.goal.pickup !== near.p) {
            const m = near.p.mesh.position;
            this.goal = { x: m.x, z: m.z, r: 1.2, pickup: near.p }; this.goalT = G.time + 15; this.setPath(m.x, m.z);
          }
          return;
        }
      }
    }
    const t = this.target, br = G.match.mode === 'br';
    // Messer: Gegner direkt anlaufen (im Zickzack, ohne Deckung) und aus der Nähe zustechen
    if (s.weapon && s.weapon.def.melee) {
      if (t && t.alive && (this.targetVisible || G.time - this.lastSeen < 7)) {
        this.mode = 'melee'; this.cover = null; this.engageR = Infinity;
        if (s.stance !== 'stand') s.setStance('stand');
        const to = this.targetVisible ? t.pos : this.lastKnown, d = to.distanceTo(s.pos);
        this.direct = this.targetVisible && d < 20 && G.world.lineClear(s.pos.x, s.pos.y + 0.5, s.pos.z, t.pos.x, t.pos.y + 0.5, t.pos.z);
        if (!this.direct && (!this.path || this.pathIdx >= this.path.length || G.time > this.repathT)) { this.setPath(to.x, to.z); this.repathT = G.time + 1; }
        return;
      }
      if (this.mode === 'melee') { this.mode = 'objective'; this.goal = null; this.path = null; this.direct = false; }
    }
    // Battle Royale: jeder ist auf sich gestellt -> Gefechte nur auf kürzere Distanz suchen (wer beschossen wird, wehrt sich immer)
    // Zurückhaltende Bots (60 %) und alle in der Anfangsphase (Aufwachen, Plündern) kämpfen nur auf kurze Distanz.
    const passive = br && (s.id % 10 < 6 || G.match.time < 100);
    let engageR = Math.min(RANGE[w.def.model] || 150, G.map.viewDist) * (br && t !== s.lastThreat ? (passive ? 0.17 : 0.5) : 0.8);
    if (passive && t !== s.lastThreat) engageR = Math.min(engageR, G.match.time < 100 ? 12 : 30);   // Plünderphase: nur Nahbegegnungen
    this.engageR = br ? engageR : Infinity;
    const tDist = t ? t.pos.distanceTo(s.pos) : Infinity;
    // nur mit Pistole gegen einen Gewehrschützen: ausweichen und weiter nach Waffen suchen statt anzugreifen
    if (br && t && this.targetVisible && !s.weapons[0] && t.weapons[0] && tDist > 14 && G.time > (this.evadeT || 0)) {
      this.evadeT = G.time + 8; this.mode = 'objective'; this.cover = null; this.target = null; this.targetVisible = false;
      const dx = s.pos.x - t.pos.x, dz = s.pos.z - t.pos.z, l = Math.hypot(dx, dz) || 1, q = G.nav.randomNear(s.pos.x + dx / l * 45, s.pos.z + dz / l * 45, 12);
      this.goal = { x: q.x, z: q.z, r: 4 }; this.goalT = G.time + 12; this.setPath(q.x, q.z);
      return;
    }
    const seen = t && (this.targetVisible || G.time - this.lastSeen < KEEP) && t.alive;
    if (seen && tDist < engageR) {
      this.mode = 'combat';
      const d = tDist;
      if (!this.cover && G.time > this.coverCheckT && d > 12) {
        this.coverCheckT = G.time + rand(3, 6);
        const c = this.findCover(t);
        if (c) { this.cover = c; this.setPath(c.x, c.z); }
      }
      // Haltung auf Distanz
      if (!this.cover && G.time > this.holdT) {
        this.holdT = G.time + rand(2, 5);
        const def = w.def.model;
        const r = Math.random();
        if (d > 45 && (def === 'sniper' || def === 'lmg' || def === 'dmr') && r < 0.6) s.setStance('prone');
        else if (d > 25 && r < 0.55) s.setStance('crouch');
        else s.setStance('stand');
      }
      if (G.time > this.nadeT && s.grenades.frag > 0 && d > 12 && d < 32 && Math.random() < this.k.nade) {
        this.nadeT = G.time + rand(12, 25); this.throwGrenade(t.pos.x, t.pos.z);
      }
    } else if (t && !this.targetVisible && G.time - this.lastSeen < 7 && tDist < 70 && !(passive && t !== s.lastThreat)) {   // zurückhaltende Bots verfolgen nur, wer sie angegriffen hat
      this.mode = 'hunt';
      if (this.cover && G.time - this.lastSeen > 4) this.cover = null;
      if (!this.cover && (!this.path || G.time > this.repathT)) { this.setPath(this.lastKnown.x, this.lastKnown.z); this.repathT = G.time + 4; }
      if (G.time > this.nadeT && s.grenades.frag > 0 && Math.random() < this.k.nade * 2) {
        const d = this.lastKnown.distanceTo(s.pos);
        if (d > 10 && d < 30) { this.nadeT = G.time + rand(12, 25); this.throwGrenade(this.lastKnown.x, this.lastKnown.z); }
      }
      if (!this.cover && s.stance === 'prone') s.setStance('crouch');
    } else {
      if (this.mode !== 'objective') { this.mode = 'objective'; this.cover = null; this.goal = null; }
      if (s.stance !== 'stand' && s.suppression < 0.3) s.setStance('stand');
      const g = this.goal;
      const arrived = g && Math.hypot(g.x - s.pos.x, g.z - s.pos.z) < (g.r || 3);
      if (!g || G.time > this.goalT || (arrived && G.time > this.goalT - (g.hold ? 0 : 15))) {   // hold: am Ziel abwarten (Battle Royale: Stellung halten statt ständig weiterziehen)
        this.goal = G.match.assignGoal(this);
        this.goalT = G.time + (this.goal && this.goal.ttl ? this.goal.ttl : rand(25, 45));   // weite Wege (große Karte) bekommen mehr Zeit
        if (this.goal) this.setPath(this.goal.x, this.goal.z);
      } else if (!arrived && (!this.path || this.pathIdx >= this.path.length) && G.time > this.repathT) {
        this.setPath(g.x, g.z); this.repathT = G.time + 3;
      }
    }
    if (s.suppression > 0.7 && s.stance === 'stand' && this.mode !== 'objective') s.setStance('crouch');
  }

  setPath(x, z) {
    if (G.nav.budget <= 0) { this.repathT = G.time + 0.3; return false; }
    G.nav.budget--;
    const p = G.nav.findPath(this.s.pos.x, this.s.pos.z, x, z);
    this.path = p; this.pathIdx = p ? 1 : 0;
    if (!p && this.mode === 'objective') { this.goal = null; this.repathT = G.time + 1; } // unerreichbar -> neues Ziel
    return !!p;
  }

  findCover(enemy) {
    const s = this.s; let best = null, bd = Infinity;
    for (const c of G.map.cover) {
      if (c.building || c.h > 1.75 || c.h < 0.75) continue;
      const d = Math.hypot(c.x - s.pos.x, c.z - s.pos.z);
      if (d > 16) continue;
      const ex = c.x - enemy.pos.x, ez = c.z - enemy.pos.z, el = Math.hypot(ex, ez) || 1;
      if (el < 8) continue;
      const off = c.wall ? 0.75 : c.r + 0.6;
      const px = c.x + ex / el * off, pz = c.z + ez / el * off;
      if (!G.nav.walkableAt(px, pz)) continue;
      const gy = G.world.groundHeight(px, pz, s.pos.y + 2);
      if (G.world.lineClear(enemy.pos.x, enemy.pos.y + 1.5, enemy.pos.z, px, gy + 0.85, pz, 'bullet')) continue;
      let score = d;
      for (const o of G.soldiers) if (o !== s && o.alive && o.team === s.team && Math.hypot(o.pos.x - px, o.pos.z - pz) < 1.5) score += 12;
      if (score < bd) { bd = score; best = { x: px, z: pz, h: c.h }; }
    }
    return best;
  }

  throwGrenade(tx, tz) {
    const s = this.s; if (s.grenades.frag <= 0) return;
    const eye = s.eyePos(new THREE.Vector3());
    const ty = G.world.groundHeight(tx, tz, G.world.heightAt(tx, tz) + 1.0);
    const dx = tx - eye.x, dz = tz - eye.z, d = Math.hypot(dx, dz) * 1.06, dy = ty - eye.y;
    const v = 15.5, g = 9.81;
    const disc = v ** 4 - g * (g * d * d + 2 * dy * v * v);
    const th = disc >= 0 ? Math.atan((v * v - Math.sqrt(disc)) / (g * d)) : Math.PI / 4;
    const k = d / 1.06 || 1;
    const vel = new THREE.Vector3(dx / k * v * Math.cos(th), v * Math.sin(th), dz / k * v * Math.cos(th));
    vel.x += gauss() * 0.6; vel.z += gauss() * 0.6;
    eye.y += 0.2;
    G.grenades.throw(s, eye, vel, 'frag');
    s.grenades.frag--;
  }

  // ---------------------------------------------------------------- Zielen
  aimSolution(e) {
    const s = this.s, eye = s.eyePos(_eye);
    if (s.weapon.def.melee) {   // Messer: auf die Brust, ohne Ballistik
      const ty = e.pos.y + (e.stance === 'prone' ? 0.3 : e.height() * 0.62), dx = e.pos.x - eye.x, dz = e.pos.z - eye.z, d = Math.hypot(dx, dz);
      return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(ty - eye.y, d), d };
    }
    const def = s.weapon.def, tab = ballisticTable(AMMO[def.ammo], def.v0);
    let ty;
    if (e.stance === 'prone') ty = e.pos.y + 0.3; else ty = e.pos.y + (this.aimHead ? e.eyeY() + 0.05 : e.height() * 0.6);
    const d0 = Math.hypot(e.pos.x - eye.x, e.pos.z - eye.z);
    const tof = tableLookup(tab, tab.tof, d0);
    const tx = e.pos.x + e.vel.x * tof * this.k.lead, tz = e.pos.z + e.vel.z * tof * this.k.lead;
    const drop = tableLookup(tab, tab.drop, d0) * this.k.drop;
    const dx = tx - eye.x, dz = tz - eye.z, dy = ty - eye.y + drop, d = Math.hypot(dx, dz);
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, d), d: d0 };
  }

  // ---------------------------------------------------------------- Handeln (jedes Frame)
  update(dt) {
    const s = this.s; if (!s.alive) return;
    this.thinkT -= dt;
    if (this.thinkT <= 0) { this.thinkT = 0.2 + Math.random() * 0.12; this.perceive(); this.decide(); }
    if (this.stabAt && G.time >= this.stabAt) { this.stabAt = 0; this.stabHit(); }
    const w = s.weapon;
    let wx = 0, wz = 0, sprint = false, jump = false;
    // --- Bewegung
    const following = this.path && this.pathIdx < this.path.length;
    const inCombat = this.mode === 'combat';
    if (inCombat && this.cover) {
      const dc = Math.hypot(this.cover.x - s.pos.x, this.cover.z - s.pos.z);
      if (dc > 0.6 && following) [wx, wz] = this.follow();
      else {
        // in Deckung: abwechselnd ducken und auftauchen
        this.peekT -= dt;
        if (this.peekT <= 0) { this.peeking = !this.peeking; this.peekT = this.peeking ? rand(1.4, 3) : rand(0.9, 2.2) * (1 + s.suppression); }
        s.setStance(this.peeking && !w.reloading ? 'stand' : 'crouch');
      }
    } else if (inCombat) {
      this.strafeT -= dt;
      const t = this.target;
      if (this.strafeT <= 0) {
        // seitlich ausweichen: meist weiter in dieselbe Richtung oder kurz stehen bleiben (stehend trifft man besser), selten abrupt umkehren
        const far = t && t.pos.distanceTo(s.pos) > 40, r = Math.random();
        this.strafeT = far ? rand(1.4, 3.4) : rand(1.0, 2.6);
        this.strafe = r < (far ? 0.45 : 0.25) ? 0 : r < 0.75 ? (this.strafe || (Math.random() < 0.5 ? -1 : 1)) : -(this.strafe || 1);
      }
      if (t && s.stance !== 'prone' && this.strafe) {
        const dx = t.pos.x - s.pos.x, dz = t.pos.z - s.pos.z, d = Math.hypot(dx, dz) || 1;
        wx = -dz / d * this.strafe; wz = dx / d * this.strafe;
        if (!G.nav.walkableAt(s.pos.x + wx * 1.2, s.pos.z + wz * 1.2)) { this.strafe = -this.strafe; wx = -wx; wz = -wz; }
        if (d < 8 && w.def.model === 'shotgun') { wx += dx / d * 0.6; wz += dz / d * 0.6; }
      }
    } else if (this.mode === 'melee' && this.target) {
      const t = this.target, dx = t.pos.x - s.pos.x, dz = t.pos.z - s.pos.z, d = Math.hypot(dx, dz) || 1;
      if (this.direct || !following) { const k = clamp((d - 1.05) / 1.2, 0, 1); wx = dx / d * k; wz = dz / d * k; }   // vor dem Gegner abbremsen, nicht in ihn hineinlaufen
      else [wx, wz] = this.follow();
      if (this.direct && d > 7) { const k = Math.sin(G.time * 2.1 + s.id * 1.7) * 0.45; wx += -dz / d * k; wz += dx / d * k; }   // im Zickzack anlaufen
      sprint = d > 3.8 && s.suppression < 0.9;
    } else if (following) {
      [wx, wz] = this.follow();
      const g = this.goal;
      sprint = this.mode === 'objective' && g && Math.hypot(g.x - s.pos.x, g.z - s.pos.z) > 14 && s.suppression < 0.3;
    }
    // Abstand zu Kameraden
    for (const o of G.soldiers) {
      if (o === s || !o.alive) continue;
      const dx = s.pos.x - o.pos.x, dz = s.pos.z - o.pos.z, d2 = dx * dx + dz * dz;
      if (d2 < 1.4 && d2 > 1e-4) { const d = Math.sqrt(d2); wx += dx / d * 0.6; wz += dz / d * 0.6; }
    }
    const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
    // Festgefahren?
    this.stuckT += dt;
    if (this.stuckT > 1.5) {
      const moved = Math.hypot(s.pos.x - this.stuckPos.x, s.pos.z - this.stuckPos.z);
      if (wl > 0.3 && moved < 0.4) {
        this.stuckN++; jump = true;
        if (this.stuckN > 2) { this.stuckN = 0; this.path = null; this.goal = null; this.cover = null; this.repathT = 0; }
      } else this.stuckN = 0;
      this.stuckT = 0; this.stuckPos.copy(s.pos);
    }
    s.ads = inCombat && this.target && s.drawT <= 0 && !s.sprinting && this.target.pos.distanceTo(s.pos) > 12;
    s.move(dt, wx, wz, sprint, jump);
    // --- Zielen & Feuern
    const t = this.target;
    let wantYaw = s.yaw, wantPitch = 0;
    if (t && t.alive && (this.targetVisible || (G.time - this.lastSeen < KEEP && this.lastSol))) {
      // sichtbar: Lösung neu rechnen; kurz verdeckt: auf die letzte Stelle halten (kein Mitführen durch die Deckung)
      const sol = this.targetVisible ? (this.lastSol = this.aimSolution(t)) : this.lastSol;
      this.aimErr.multiplyScalar(Math.exp(-this.k.settle * dt));
      const lat = Math.hypot(t.vel.x, t.vel.z);
      if (lat > 2) this.aimErr.x += gauss() * 0.0006 * lat * dt * 10;
      // bleibendes Zittern und Nachführfehler (Ornstein-Uhlenbeck-Rauschen): größer in Bewegung, im Stehen, ohne Visier, unter Beschuss
      const own = Math.hypot(s.vel.x, s.vel.z), stF = s.stance === 'prone' ? 0.55 : s.stance === 'crouch' ? 0.8 : 1;
      let sig = this.k.sway * 0.001 * (1 + own * 0.3) * stF * (1 + s.suppression * 1.5) * (s.ads ? 1 : 1.5) * (1 + lat * 0.08);
      if (t.isPlayer) sig *= Learn.skillMul();
      const a = Math.exp(-1.8 * dt), q = sig * Math.sqrt(1 - a * a);
      this.sway.x = this.sway.x * a + gauss() * q; this.sway.y = this.sway.y * a + gauss() * q * 0.8;
      wantYaw = sol.yaw + this.aimErr.x + this.sway.x; wantPitch = sol.pitch + this.aimErr.y + this.sway.y;
      this.turn(dt, wantYaw, wantPitch);
      const err = Math.abs(angleDiff(s.yaw, wantYaw)) + Math.abs(s.pitch - wantPitch);
      const range = RANGE[w.def.model] || 150;
      const canShoot = this.targetVisible && G.time > this.reactAt && err < 0.06 && sol.d < range && (sol.d < (this.engageR ?? Infinity) || t === s.lastThreat) && s.drawT <= 0 && !s.sprinting
        && (!this.cover || this.peeking || s.stance === 'stand');
      if (w.def.melee) { if (this.targetVisible && G.time > this.reactAt && sol.d < 1.6 && err < 0.45 && s.drawT <= 0 && !this.stabAt) this.stab(w); }
      else if (canShoot) this.trigger(w, sol.d);
      else this.burst = 0;
    } else {
      if (t && G.time - this.lastSeen < 7) {
        const dx = this.lastKnown.x - s.pos.x, dz = this.lastKnown.z - s.pos.z;
        wantYaw = Math.atan2(-dx, -dz);
      } else if (this.glance && G.time < this.glance.until) wantYaw = Math.atan2(-(this.glance.x - s.pos.x), -(this.glance.z - s.pos.z));
      else if (Math.hypot(s.vel.x, s.vel.z) > 0.6) wantYaw = Math.atan2(-s.vel.x, -s.vel.z);
      // ohne Ziel weich drehen: Drehgeschwindigkeit baut sich auf und läuft aus
      const want = clamp(angleDiff(s.yaw, wantYaw) * 5, -this.k.turn * 0.8, this.k.turn * 0.8); this.av = (this.av || 0) + clamp(want - (this.av || 0), -22 * dt, 22 * dt); s.yaw += this.av * dt;
      s.pitch += clamp((wantPitch - s.pitch) * 5, -3, 3) * dt; return;
    }
  }

  follow() {
    const s = this.s, wp = this.path[this.pathIdx];
    const dx = wp.x - s.pos.x, dz = wp.z - s.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.9) { this.pathIdx++; return [0, 0]; }
    return [dx / d, dz / d];
  }

  /** Zielbewegung wie ein Mensch: Drehgeschwindigkeit baut sich auf und läuft beim Ziel aus (kein Einrasten mit fester Rate) */
  turn(dt, yaw, pitch) {
    const s = this.s, W = this.k.turn;
    const want = clamp(angleDiff(s.yaw, yaw) * 9, -W, W);
    this.av = (this.av || 0) + clamp(want - (this.av || 0), -W * 6 * dt, W * 6 * dt);
    s.yaw += this.av * dt;
    s.pitch += clamp((pitch - s.pitch) * 9, -W * 0.7, W * 0.7) * dt;
  }

  /** Messerstich: ausholen, zustechen; ob er trifft, entscheidet sich 0,22 s später (stabHit) – wer ausweicht, entgeht ihm */
  stab(w) {
    const s = this.s;
    if (w.cool > 0 || G.match.safeUntil > G.time) return;
    w.cool = 60 / w.def.rpm * rand(1, 1.5); this.stabAt = G.time + 0.22; s.stabT = G.time;   // lastShot bleibt: ein Messer ist lautlos
    G.audio && G.audio.knife && G.audio.knife('swing', s.pos.x, s.pos.y + 1.3, s.pos.z);
  }
  stabHit() {
    const s = this.s, t = this.target, w = s.weapon;
    if (!t || !t.alive || !w || !w.def.melee) return;
    const eye = s.eyePos(_eye), dx = t.pos.x - s.pos.x, dz = t.pos.z - s.pos.z, d = Math.hypot(dx, dz) || 1;
    if (d > 1.85 || (dx * -Math.sin(s.yaw) + dz * -Math.cos(s.yaw)) / d < 0.55 || Math.abs(t.pos.y - s.pos.y) > 1.1) return;   // zu weit oder ausgewichen: ins Leere
    const h = t.height(), prone = t.stance === 'prone', r = Math.random();
    const zone = prone ? 'torso' : r < 0.08 ? 'head' : r < 0.2 ? 'leg' : 'torso';
    const py = t.pos.y + (prone ? 0.25 : zone === 'head' ? h - 0.13 : zone === 'leg' ? h * 0.32 : h * 0.64);
    if (!G.world.lineClear(eye.x, eye.y, eye.z, t.pos.x, py, t.pos.z, 'bullet')) return;
    // wie beim Spieler: von hinten tödlich, Kopf schwer, sonst zwei Stiche
    const behind = (Math.sin(t.yaw) * dx + Math.cos(t.yaw) * dz) / d < -0.3;
    const dmg = behind ? 160 : zone === 'head' ? 130 : zone === 'leg' ? 34 : 56;
    const f = _t.set(t.pos.x - eye.x, py - eye.y, t.pos.z - eye.z).normalize();
    const b = { ammo: AMMO.knife, vel: f.clone().multiplyScalar(5), owner: s, weapon: 'Kampfmesser', frag: false, dmg };
    t.onBulletHit(b, 140, zone, t.pos.x - f.x * 0.12, py - f.y * 0.12, t.pos.z - f.z * 0.12, f.x, f.y, f.z);
    G.audio && G.audio.knife && G.audio.knife('flesh', t.pos.x, py, t.pos.z);
  }

  trigger(w, d) {
    const s = this.s, def = w.def;
    if (G.match.safeUntil > G.time) return;   // Battle Royale: in der Schutzphase schießt niemand
    if (w.mag === 0) { if (w.reserve > 0) w.startReload(); return; }
    if (G.time < this.burstPause) return;
    let fired = false;
    if (def.modes[w.mode] === 'AUTO') {
      if (this.burst <= 0) this.burst = d < 18 ? 12 : d < 60 ? Math.floor(rand(3, 7)) : Math.floor(rand(2, 4));
      fired = w.fire(s, true);
      if (fired && --this.burst <= 0) this.burstPause = G.time + rand(0.25, 0.7) * (d / 40 + 0.5);
    } else {
      if (G.time < this.nextShot) return;
      if (def.model === 'sniper' && this.aimErr.length() > 0.0025) return;
      fired = w.fire(s, true);
      if (fired) this.nextShot = G.time + (def.model === 'sniper' ? rand(0.3, 0.8) : rand(0.2, 0.5) * (d / 50 + 0.6));
    }
    if (fired) {
      // Bots kämpfen ebenfalls mit dem Rückstoß
      const k = def.kick * 0.27 * Math.PI / 180 * (s.stance === 'prone' ? 0.5 : s.stance === 'crouch' ? 0.8 : 1);
      this.aimErr.y += k * rand(0.5, 1); this.aimErr.x += gauss() * k * 0.4;
    }
  }
}
