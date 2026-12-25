import { wasserHoehe } from '../world/wasser.js';
import * as THREE from 'three';
import { G } from '../core/context.js';
import { AMMO } from './ballistics.js';
import { rand, gauss } from '../core/utils.js';
import { rocketMesh, VIER_ROHRE } from './guns/launchers.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const FWD = new THREE.Vector3(0, 0, -1);
const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

/** Kenndaten der Geschosse (Richtwerte der realen Vorbilder):
 *  v0 Ausstoßgeschwindigkeit, tIgn/tBurn/thrust Marschtriebwerk (zündet nach ≈ 11 m, beschleunigt auf ≈ 295 m/s),
 *  k Luftwiderstand (Beschleunigung = k·v²), arm Scharfschaltentfernung, life Selbstzerlegung, radius/dmg/frags Wirkung,
 *  windK: flügelstabilisierte Raketen drehen während des Brennens IN den Seitenwind (der Wind drückt auf das Leitwerk) */
export const ROCKETS = {
  rpg: { v0: 117, tIgn: 0.095, tBurn: 1.0, thrust: 215, k: 0.00048, arm: 5, life: 4.4, radius: 7.5, dmg: 175, frags: 70, power: 1.4, destr: [5.5, 62000], weapon: 'Raketenwerfer 40', windK: 0.6, zero: 100 },
  law: { v0: 255, tIgn: 0, tBurn: 0, thrust: 0, k: 0.00022, arm: 8, life: 6, radius: 7, dmg: 165, frags: 60, power: 1.3, destr: [5, 56000], weapon: 'Einwegwerfer 84', windK: 0, zero: 100 },
  quad: { v0: 135, tIgn: 0, tBurn: 0, thrust: 0, k: 0.00028, arm: 5, life: 6, radius: 6, dmg: 145, frags: 48, power: 1.12, destr: [4.4, 44000], weapon: 'Vierfachwerfer 66', windK: 0, zero: 100, baum: 1.2, blast: 0.6 },
};
/** Visier-Nullung: Abgangswinkel über der Visierlinie, bei dem die Flugbahn die Visierlinie in zero Metern wieder schneidet */
function zeroAngle(K) {
  let lo = 0, hi = 0.08;
  for (let it = 0; it < 30; it++) {
    const a = (lo + hi) / 2; let x = 0, y = 0, vx = Math.cos(a) * K.v0, vy = Math.sin(a) * K.v0, t = 0; const h = 1 / 240;
    while (x < K.zero && t < 6) {
      const v = Math.hypot(vx, vy), th = t >= K.tIgn && t < K.tIgn + K.tBurn ? K.thrust : 0;
      vx += (th * vx / v - K.k * v * vx) * h; vy += (th * vy / v - K.k * v * vy - 9.81) * h;
      x += vx * h; y += vy * h; t += h;
    }
    if (y > 0) hi = a; else lo = a;
  }
  return (lo + hi) / 2;
}
for (const K of Object.values(ROCKETS)) K.elev = zeroAngle(K);
AMMO.pg85 = { name: 'Überkaliber-Rakete 85 mm', mass: 2.2, launcher: true };
AMMO.he66 = { name: '66-mm-Sprengrakete', mass: 1.3, launcher: true };
AMMO.he84 = { name: '84-mm-Hohlladung', mass: 1.8, launcher: true };

/** Raketen und rückstoßfreie Geschosse: Flug mit Schwerkraft, Luftwiderstand, Triebwerk und Wind; Aufschlagzünder nach der Scharfschaltstrecke,
 *  Rückstrahl hinter dem Schützen, Hohlladung mit Splittermantel (Druckwelle, Splitter, Bauwerksschaden) */
export class Rockets {
  constructor(scene) {
    this.scene = scene; this.list = [];
    this.proto = { rpg: rocketMesh('rpg'), law: rocketMesh('law'), quad: rocketMesh('quad') };
  }
  clear() { for (const r of this.list) this.scene.remove(r.mesh); this.list.length = 0; }

  /** Abschuss: o = Mündung bzw. Auge, dir = Visierlinie (Einheitsvektor), def = Waffendaten */
  fire(shooter, o, dir, def) {
    const K = ROCKETS[def.launcher];
    // Nullung: die Rakete verlässt das Rohr etwas über der Visierlinie
    const d = dir.clone(); const side = _a.crossVectors(d, _up); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
    const upv = _b.crossVectors(side, d).normalize(); d.addScaledVector(upv, K.elev).normalize();
    const isP = shooter && shooter.isPlayer;
    const start = o.clone().addScaledVector(dir, isP ? 0.55 : 0.1);
    const zelle = def.launcher === 'quad' ? VIER_ROHRE[3 - ((shooter?.weapon?.mag ?? 0) & 3)] : null;   // Vierfachwerfer: jedes Rohr hat seinen Platz
    if (isP) start.addScaledVector(upv, zelle ? -0.118 + zelle[1] : -0.07).addScaledVector(side, zelle ? 0.058 + zelle[0] : 0.04);   // Rohr liegt unter und neben dem Auge
    else if (zelle) start.addScaledVector(upv, zelle[1]).addScaledVector(side, zelle[0]);
    const mesh = this.proto[def.launcher].clone(); mesh.position.copy(start); mesh.quaternion.setFromUnitVectors(FWD, d);
    this.scene.add(mesh);
    const vel = d.multiplyScalar(K.v0); if (shooter && shooter.vel) vel.add(shooter.vel);
    const r = { K, kind: def.launcher, owner: shooter, pos: start, vel, t: 0, dist: 0, mesh, trail: 0, lit: false, spin: rand(0, 6), weapon: K.weapon };
    this.list.push(r);
    this.backblast(shooter, o, dir, def, isP);
    G.audio && G.audio.launcher && G.audio.launcher(o.x, o.y, o.z, isP, def.launcher);
    return r;
  }

  /** Rückstrahl: Gasstrahl, Staub und Rauch nach hinten; wer dahinter steht, wird verletzt */
  backblast(shooter, o, dir, def, isP) {
    const E = G.effects; if (!E) return;
    const back = _c.copy(dir).negate();
    const rear = _d.copy(o).addScaledVector(dir, isP ? -0.25 : -0.92); if (isP) rear.y -= 0.1;
    for (let i = 0; i < 26; i++) {
      const sp = rand(7, 24), j = 0.35;
      E.smoke.spawn({ x: rear.x, y: rear.y, z: rear.z, vx: (back.x + gauss() * j) * sp, vy: (back.y + gauss() * j * 0.6) * sp + rand(0, 1), vz: (back.z + gauss() * j) * sp,
        color: col(i % 3 ? 0xcfcbc2 : 0xa59d8f), size: rand(0.25, 0.45), grow: rand(2, 3.2), life: rand(2.2, 4.2), alpha: isP ? 0.45 : 0.6, drag: 2.6, fadeIn: 0.02, buoy: 0.12, spin: rand(-0.6, 0.6) });
    }
    for (let i = 0; i < 7; i++) { const sp = rand(10, 30); E.fire.spawn({ x: rear.x, y: rear.y, z: rear.z, vx: back.x * sp + rand(-1, 1), vy: back.y * sp + rand(-1, 1), vz: back.z * sp + rand(-1, 1), color: col(i % 2 ? 0xff9a3a : 0xffd890, 3), size: rand(0.25, 0.5), grow: 1.4, life: rand(0.06, 0.13), alpha: 1, fadeIn: 0.005, drag: 5 }); }
    // Staub vom Boden, wenn der Strahl ihn trifft
    const gy = G.world.groundHeight(rear.x, rear.z, rear.y + 0.1, 0);
    if (rear.y - gy < 2.2) {
      const gc = G.world.groundMat ? G.world.groundMat.puff : 0x7a6c4e;
      for (let i = 0; i < 14; i++) { const a = Math.atan2(back.z, back.x) + gauss() * 0.7, sp = rand(3, 11); E.smoke.spawn({ x: rear.x + back.x * 1.2, y: gy + 0.15, z: rear.z + back.z * 1.2, vx: Math.cos(a) * sp, vy: rand(0.3, 1.6), vz: Math.sin(a) * sp, color: col(gc), size: rand(0.35, 0.6), grow: rand(2.2, 3.4), life: rand(2.5, 4.5), alpha: 0.6, drag: 2.2, buoy: 0.05 }); }
    }
    // Mündung: kurzer Feuerball, Treibgase nach vorn
    const m = _a.copy(o).addScaledVector(dir, isP ? 0.9 : 0.15);
    for (let i = 0; i < 6; i++) { const sp = rand(3, 9); E.smoke.spawn({ x: m.x, y: m.y - (isP ? 0.1 : 0), z: m.z, vx: dir.x * sp + gauss(), vy: dir.y * sp + rand(0, 0.6), vz: dir.z * sp + gauss(), color: col(0xd6d2ca), size: 0.2, grow: 1.6, life: rand(1.2, 2.2), alpha: isP ? 0.25 : 0.45, drag: 3.5, buoy: 0.1 }); }
    E.flash(rear.x, rear.y, rear.z, isP ? 5 : 9, 0.09, 0xffb060, 16);
    // Gefahrenbereich hinter dem Rohr: ca. 8 m, Kegel 60°
    for (const s of G.soldiers) {
      if (!s.alive || s === shooter) continue;
      const cy = s.pos.y + s.height() * 0.55, vx = s.pos.x - rear.x, vy = cy - rear.y, vz = s.pos.z - rear.z;
      const along = vx * back.x + vy * back.y + vz * back.z; if (along <= 0 || along > 8) continue;
      const lat = Math.hypot(vx - back.x * along, vy - back.y * along, vz - back.z * along);
      if (lat > 0.6 + along * 0.55) continue;
      if (!G.world.lineClear(rear.x, rear.y, rear.z, s.pos.x, cy, s.pos.z, 'bullet')) continue;
      const dmg = 85 * (1 - along / 8) ** 1.2;
      s.damage(dmg, shooter, { weapon: 'Rückstrahl', explosive: true, point: new THREE.Vector3(s.pos.x, cy, s.pos.z), ix: back.x * 30, iy: 8, iz: back.z * 30, blast: { x: rear.x, y: rear.y, z: rear.z, d: along } });
    }
    if (isP && G.player) G.player.addShake(0.35);
  }

  update(dt) {
    if (!this.list.length) return;
    const W = G.world, wind = G.wind || { x: 0, z: 0 };
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i], K = r.K;
      const n = Math.max(1, Math.ceil(r.vel.length() * dt / 1.5)), h = dt / n;
      let done = false;
      for (let s = 0; s < n && !done; s++) {
        const burn = r.t >= K.tIgn && r.t < K.tIgn + K.tBurn;
        if (K.tBurn && !r.lit && r.t >= K.tIgn) { r.lit = true; this.ignite(r); }
        const v = r.vel.length(), ax = r.vel.x / v, ay = r.vel.y / v, az = r.vel.z / v;
        const th = burn ? K.thrust : 0, dr = K.k * v;
        const wx = burn ? -wind.x * K.windK : 0, wz = burn ? -wind.z * K.windK : 0;
        r.vel.x += (th * ax - dr * r.vel.x + wx) * h; r.vel.y += (th * ay - dr * r.vel.y - 9.81) * h; r.vel.z += (th * az - dr * r.vel.z + wz) * h;
        // Segment prüfen: Welt (Kugel-Filter wie Geschosse) und Soldaten
        const L = r.vel.length() * h, dx = r.vel.x / r.vel.length(), dy = r.vel.y / r.vel.length(), dz = r.vel.z / r.vel.length();
        const hit = W.raycast(r.pos.x, r.pos.y, r.pos.z, dx, dy, dz, L, 'bullet');
        const sh = this.hitSoldier(r, dx, dy, dz, hit ? hit.t : L);
        const wl = wasserHoehe(r.pos.x, r.pos.z);
        if (sh) { r.pos.addScaledVector(_a.set(dx, dy, dz), sh.t); done = this.impact(r, i, null, sh.s); }
        else if (hit) { r.pos.set(hit.x, hit.y, hit.z); done = this.impact(r, i, hit, null); }
        else if (r.pos.y + dy * L < wl) { r.pos.addScaledVector(_a.set(dx, dy, dz), (r.pos.y - wl) / Math.max(1e-3, -dy)); G.effects.splash(r.pos.x, wl, r.pos.z, 3); done = this.impact(r, i, null, null, true); }
        else { r.pos.x += dx * L; r.pos.y += dy * L; r.pos.z += dz * L; r.dist += L; }
        r.t += h;
        if (!done && r.t > K.life) { done = true; if (r.dist > K.arm) this.detonate(r, i, null, true); else this.remove(i); }   // Selbstzerlegung
      }
      if (done) continue;
      // Darstellung: Lage entlang der Flugrichtung, Drall um die Längsachse; Triebwerksflamme, Rauchspur
      r.spin += dt * 12;
      r.mesh.position.copy(r.pos); r.mesh.quaternion.setFromUnitVectors(FWD, _a.copy(r.vel).normalize()); r.mesh.rotateZ(r.spin);
      this.trail(r, dt);
    }
  }

  ignite(r) {
    const E = G.effects, p = r.pos;
    E.flash(p.x, p.y, p.z, 6, 0.06, 0xffc070, 14);
    for (let i = 0; i < 8; i++) E.smoke.spawn({ x: p.x, y: p.y, z: p.z, vx: gauss() * 2, vy: gauss() * 1.5 + 0.4, vz: gauss() * 2, color: col(0xdedad2), size: 0.3, grow: 1.8, life: rand(2, 3.5), alpha: 0.55, drag: 2, buoy: 0.1 });
    G.audio && G.audio.rocketMotor && G.audio.rocketMotor(p.x, p.y, p.z);
  }
  trail(r, dt) {
    const E = G.effects, K = r.K, burn = r.t >= K.tIgn && r.t < K.tIgn + K.tBurn;
    const dir = _a.copy(r.vel).normalize(), tail = _b.copy(r.pos).addScaledVector(dir, r.kind === 'rpg' ? -0.55 : -0.22);
    if (burn) {
      E.fire.spawn({ x: tail.x, y: tail.y, z: tail.z, vx: -dir.x * 20, vy: -dir.y * 20, vz: -dir.z * 20, color: col(0xffc070, 4), size: 0.22, grow: 0.6, life: 0.035, alpha: 1, fadeIn: 0.002, drag: 0 });
      E.stars.spawn({ x: tail.x, y: tail.y, z: tail.z, vx: 0, vy: 0, vz: 0, color: col(0xffd8a0, 3), size: 0.55, life: 0.03, alpha: 1, fadeIn: 0.001, drag: 0 });
    }
    // Rauchspur: in festen Abständen entlang der geflogenen Strecke, solange das Triebwerk brennt (kurz auch beim rückstoßfreien Geschoss)
    const smoky = burn || (r.kind === 'law' && r.t < 0.08) || (r.kind === 'quad' && r.t < 0.55) || (r.kind === 'rpg' && r.t < K.tIgn);
    if (!smoky) return;
    const step = burn ? 0.9 : 0.6, v = r.vel.length();
    r.trail += v * dt;
    let k = 0;
    while (r.trail > step && k++ < 12) {
      r.trail -= step;
      const back = r.trail;   // Abstand hinter der aktuellen Lage
      E.smoke.spawn({ x: tail.x - dir.x * back + gauss() * 0.04, y: tail.y - dir.y * back + gauss() * 0.04, z: tail.z - dir.z * back + gauss() * 0.04,
        vx: gauss() * 0.25 - dir.x * 0.8, vy: gauss() * 0.2 + 0.05, vz: gauss() * 0.25 - dir.z * 0.8,
        color: col(burn ? 0xe4e1da : 0xcdc9c0), size: burn ? 0.24 : 0.14, grow: rand(1.8, 2.6), life: rand(3.5, 6.5), alpha: burn ? 0.62 : 0.38, drag: 0.9, fadeIn: 0.02, buoy: 0.06, spin: rand(-0.4, 0.4) });
    }
  }

  /** Treffer auf einen Soldaten: Strecke gegen eine stehende Kapsel (liegend: Kugel), ohne den Schützen in den ersten Metern */
  hitSoldier(r, dx, dy, dz, L) {
    let best = null;
    for (const s of G.soldiers) {
      if (!s.alive || (s === r.owner && r.dist < 3)) continue;
      const h = s.height(), R = s.stance === 'prone' ? 0.42 : 0.33;
      const ax = s.pos.x, az = s.pos.z, y0 = s.pos.y + (s.stance === 'prone' ? 0.15 : 0.25), y1 = s.pos.y + Math.max(0.2, h - 0.12);
      // grob vorab: Abstand der Mitte zur Strecke
      const mx = ax - r.pos.x, my = (y0 + y1) / 2 - r.pos.y, mz = az - r.pos.z;
      const tc = Math.max(0, Math.min(L, mx * dx + my * dy + mz * dz));
      if (Math.hypot(mx - dx * tc, my - dy * tc, mz - dz * tc) > 1.5) continue;
      // fein: Strecke in kleinen Schritten gegen die Kapsel
      for (let t = 0; t <= L; t += 0.08) {
        const px = r.pos.x + dx * t, py = r.pos.y + dy * t, pz = r.pos.z + dz * t;
        const cy = Math.max(y0, Math.min(y1, py));
        if ((px - ax) ** 2 + (py - cy) ** 2 + (pz - az) ** 2 < R * R) { if (!best || t < best.t) best = { s, t }; break; }
      }
    }
    return best;
  }

  impact(r, i, hit, soldier, water = false) {
    if (r.dist < r.K.arm) {
      // noch nicht scharf: Geschoss prallt ab oder bleibt stecken (Blindgänger)
      G.effects.sparkBurst && hit && G.effects.sparkBurst(r.pos.x, r.pos.y, r.pos.z, hit.nx, hit.ny, hit.nz, 8);
      G.audio && G.audio.impact && G.audio.impact('metal', r.pos.x, r.pos.y, r.pos.z, 2000);
      if (soldier) soldier.damage(60, r.owner, { weapon: r.weapon, zone: 'torso', point: r.pos.clone(), ix: r.vel.x * 0.3, iy: 2, iz: r.vel.z * 0.3, dir: r.vel.clone().normalize() });
      const m = r.mesh; this.list.splice(i, 1);
      if (!water && G.effects.dropProp) { const v = r.vel.clone().multiplyScalar(-0.12); if (hit) v.addScaledVector(_a.set(hit.nx, hit.ny, hit.nz), 2); G.effects.dropProp(m, v); }
      else this.scene.remove(m);
      return true;
    }
    this.detonate(r, i, soldier, false, hit);
    return true;
  }
  remove(i) { const r = this.list[i]; this.scene.remove(r.mesh); this.list.splice(i, 1); }

  detonate(r, i, direct, air = false, hit = null) {
    this.remove(i);
    // Zündpunkt etwas vor der Oberfläche (Hohlladung zündet beim Aufschlag der Spitze)
    const p = r.pos.clone(); if (hit) p.addScaledVector(_a.set(hit.nx, hit.ny, hit.nz), 0.15); else p.addScaledVector(_a.copy(r.vel).normalize(), -0.2);
    explodeWarhead(p.x, p.y, p.z, r.owner, r.K, direct, r.vel, air);
  }
}

/** Gefechtskopf: Druckwelle (Sichtlinie), Splittermantel (echte Splitter-Projektile), Bauwerksschaden, Ragdolls, Erschütterung.
 *  direct = Soldat, den die Spitze getroffen hat (überlebt nicht) */
export function explodeWarhead(x, y, z, owner, K, direct = null, vel = null, air = false) {
  const gy = G.world.heightAt(x, z), nearGround = y - gy < 1.2;
  G.effects.explosion(x, y, z, Math.min(K.power, 1.6), !K.umwurf);
  if (!nearGround) G.effects.flash(x, y, z, 22, 0.11, 0xffa050, 32);
  G.audio && G.audio.explosion(x, y, z, K.umwurf ? K.power : 1);
  for (const s of G.soldiers) {
    if (!s.alive) continue;
    const cy = s.pos.y + s.height() * 0.5, d = Math.hypot(s.pos.x - x, cy - y, s.pos.z - z);
    if (s !== direct && d > K.radius) continue;
    if (s !== direct && !G.world.lineClear(x, y + 0.1, z, s.pos.x, cy, s.pos.z, 'bullet')) continue;
    const dmg = s === direct ? 900 : K.dmg * Math.pow(Math.max(0, 1 - d / K.radius), 1.4) * (s.stance === 'prone' ? 0.6 : 1);
    if (dmg < 1) continue;
    const dx = (s.pos.x - x) / (d || 1), dz = (s.pos.z - z) / (d || 1), pk = s === direct ? 70 : 50 * (1 - d / K.radius) + 15;
    s.damage(dmg, owner, { weapon: K.weapon, explosive: true, point: new THREE.Vector3(s.pos.x, cy, s.pos.z), ix: dx * pk + (vel ? vel.x * 0.05 : 0), iy: pk * 0.75, iz: dz * pk + (vel ? vel.z * 0.05 : 0), blast: { x, y, z, d } });
  }
  if (G.ragdolls) G.ragdolls.blast(x, y, z, K.umwurf ? 420 : 150, K.umwurf ? K.umwurf * 0.8 : 9);
  if (K.umwurf) for (const s of G.soldiers) {   // Druckwelle großer Behälter reißt von den Beinen, hinter Mauern nur in der Nähe
    if (!s.alive || !s.umwerfen) continue; const cy = s.pos.y + s.height() * 0.5, d = Math.hypot(s.pos.x - x, cy - y, s.pos.z - z); if (d > K.umwurf) continue;
    const frei = G.world.lineClear(x, y + 1.2, z, s.pos.x, cy, s.pos.z, 'bullet'), k = 1 - d / (frei ? K.umwurf : K.umwurf * 0.5); if (k > 0) s.umwerfen(x, y, z, k);
  }
  if (G.destruct) G.destruct.blast(x, y, z, K.destr[0], K.destr[1], owner);
  if (G.flora && G.flora.druck) G.flora.druck(x, y, z, K.baum ?? 1.4, owner);
  const pl = G.player;
  if (pl) { const d = pl.camPos.distanceTo(_a.set(x, y, z)), w = K.umwurf ? 110 : 45; if (d < w) pl.addShake(Math.max(0, 1.5 - d / (w * 0.62))); }
  // Splitter: Hohlladung mit Splittermantel – kegelförmig nach vorn verstärkt
  const fr = AMMO.frag, fv = vel ? _b.copy(vel).normalize() : null;
  for (let i = 0; i < K.frags; i++) {
    let ux, uy, uz;
    if (fv && i < K.frags * 0.35) { ux = fv.x + gauss() * 0.35; uy = fv.y + gauss() * 0.35; uz = fv.z + gauss() * 0.35; }
    else { const u = rand(air ? -1 : -0.2, 1), a = Math.random() * Math.PI * 2, rr = Math.sqrt(1 - u * u); ux = Math.cos(a) * rr; uy = u; uz = Math.sin(a) * rr; }
    const l = Math.hypot(ux, uy, uz) || 1;
    G.ballistics.spawn(owner ? { team: owner.team, vel: null, isPlayer: owner.isPlayer, _frag: true, ref: owner } : null,
      x, y + 0.05, z, ux / l, uy / l, uz / l, rand(900, 1500), fr, { weapon: K.weapon });
  }
}
