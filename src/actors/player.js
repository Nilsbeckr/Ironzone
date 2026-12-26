import * as THREE from 'three';
import { G } from '../core/context.js';
import { Input } from '../core/input.js';
import { Soldier } from './soldier.js';
import { ViewModel, cloneGun } from './viewmodel.js';
import { Killcam } from './killcam.js';
import { WURF } from './nahkampf.js';
import { SECONDARIES, HEAVIES } from '../combat/weapons.js';
import { AMMO } from '../combat/ballistics.js';
const SECONDARY = new Set(SECONDARIES), HEAVY = new Set(HEAVIES);
export const ADS_FOV_MAX = 0.66;   // Kimme/Korn und Rotpunkt: im Anschlag mindestens so weit herangezoomt wie beim Bullpup-Gewehr (Zielfernrohre behalten ihre Vergrößerung)
import { clamp, lerp, gauss, rand, DEG } from '../core/utils.js';
import { ausTasche, passendeWaffe } from '../game/br.js';

const _v = new THREE.Vector3(), _r = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion();

/** Spieler: Steuerung, Ego-Kamera und Ego-Waffe */
export class Player {
  constructor(team, look = null) {
    const s = this.s = new Soldier(team, 'Du', true, look);
    s.player = this;
    this.camera = G.camera;
    this.yaw = 0; this.pitch = 0; this.scoped = false;
    this.recoilP = 0; this.recoilY = 0;
    this.punch = { p: 0, vp: 0, r: 0, vr: 0 };
    // Rückstoß der Visierlinie: Winkel und Winkelgeschwindigkeit (hoch/seitlich), Zeit seit dem Schuss, Abstützen im Dauerfeuer (0–1), Seitendrift, Stoß auf Schulter und Kopf (m)
    this.rc = { vp: 0, vy: 0, t: 9, brace: 0, dir: 0, back: 0, vb: 0 };
    this.eyeSmooth = 1.6; this.shake = 0; this.breath = 4; this.breathHold = false;
    this.sway = new THREE.Vector2(); this.nach = { x: 0, y: 0, zx: 0, zy: 0, kipp: 0, vx: 0, vy: 0 };   // Körperkamera: wie weit die Kamera noch hinter der Blickrichtung ist (updateCamera)
    this.nadeCool = 0; this.deadT = 0; this.foot = { g: 0, y: 0, v: 0, amt: 0, run: 0, on: false, up: 0, side: 0 }; this.pendingNade = null;
    this.wasGround = true; this.landed = 0;
    this.adsToggle = false; this.assistT = 0; this.assistTarget = null; this.assistVis = false;
    this.vm = new ViewModel(this);
    this.vmScene = this.vm.scene; this.vmCam = this.vm.cam; this.vmRoot = this.vm.root;
    const self = this;
    s.muzzlePos = function () { return self.camPos; };
    s.aimDir = function (out = new THREE.Vector3()) { return self.viewDir(out); };
    s.ejectCasing = function () { /* übernimmt die Ego-Waffe (sichtbare Hülsen) */ };
    this.camPos = new THREE.Vector3();
  }

  get alive() { return this.s.alive; }

  buildViewModel() { this.vm.setWeapon(this.s.weapon); }

  /** Killcam nach dem eigenen Tod (aus der Sicht des Schützen) */
  startKillcam(killer, info) {
    if (!this.kc) this.kc = G.killcam = new Killcam();
    return this.kc.start(killer, this.s, info);
  }

  spawn(x, z, yaw) {
    if (this.kc) this.kc.stop();
    this.s.spawn(x, z, yaw);
    this.spawned = true;
    this.pitch = 0; this.yaw = yaw; this.recoilP = this.recoilY = 0; Object.assign(this.rc, { vp: 0, vy: 0, t: 9, brace: 0, dir: 0, back: 0, vb: 0 });
    this.eyeSmooth = this.s.eyeY(); this.deadT = 0; this.breath = 4; this.pendingNade = null;
    this.vm.holster = 0; this.vm.switchTo = -1; this.vm.throwT = 0;
    this.buildViewModel();
  }

  viewDir(out) {
    const p = this.pitch + this.recoilP + this.sway.y, y = this.yaw + this.recoilY + this.sway.x;
    return out.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
  }

  /** Von einer Druckwelle umgeworfen: fliegt ein Stück, liegt benommen am Boden, rappelt sich auf */
  sturzen(x, z, k) {
    const s = this.s; if (!s.alive || (this.sturz && this.sturz.t < 0.5)) return; const dx = s.pos.x - x, dz = s.pos.z - z, l = Math.hypot(dx, dz) || 1, c = Math.cos(this.yaw), n = Math.sin(this.yaw), dauer = 1.7 + k * 1.3;
    this.sturz = { t: 0, dauer, vor: -(n * dx + c * dz) / l, seit: (c * dx - n * dz) / l, k, alt: s.stance === 'prone' ? 'prone' : 'stand', auf: false };
    s.vel.x += dx / l * (2.5 + 5 * k); s.vel.z += dz / l * (2.5 + 5 * k); s.vel.y += 1.6 + 2 * k; s.onGround = false; s.setStance('prone'); s.drawT = Math.max(s.drawT, dauer); if (s.weapon && s.weapon.cancelReload) s.weapon.cancelReload();
    this.adsToggle = false; s.suppression = 1; this.addShake(1.5); if (G.audio && G.audio.pfeifen) G.audio.pfeifen(0.5 + 0.5 * k);
  }
  _sturz(dt) {
    const S = this.sturz; if (!S) return null; S.t += dt; if (S.t > S.dauer * 0.72 && !S.auf) { S.auf = true; if (S.alt !== 'prone') this.s.setStance('crouch'); } this.s.suppression = Math.max(this.s.suppression, 1 - S.t / S.dauer);
    if (S.t >= S.dauer) { if (S.alt !== 'prone') this.s.setStance('stand'); this.sturz = null; return null; } return S;
  }
  addShake(k) { this.shake = Math.min(1.5, this.shake + k); }
  flinch(amount) { this.punch.vp += rand(0.5, 1) * amount * 0.012; this.punch.vr += gauss() * amount * 0.01; }

  update(dt) {
    const s = this.s;
    if (!s.alive) {
      if (this.vm && this.vm.throwT > 0) { if (this.vm.throwT > WURF.ring && this.vm.throwT < WURF.los) G.grenades.throw(s, this.camPos.clone(), new THREE.Vector3(gauss() * 0.6, 0.4, gauss() * 0.6).add(s.vel), this.vm.throwType); this.vm.throwT = 0; }   // scharfe Granate fällt dem Getroffenen aus der Hand
      this.sturz = null; this.deadCam(dt); return;
    }
    if (s.fall) { s.fall.update(dt, this); return; }   // Absprung (game/absprung.js) führt Kamera und Körper
    const liegt = this._sturz(dt);
    const set = G.settings;
    const w = s.weapon;
    // --- Blick
    const zoom = this.camera.fov / set.fov;
    const sens = 0.0022 * set.sens * (s.adsT > 0.5 ? Math.max(zoom, 0.2) : 1) * this.aimAssist(dt) * (liegt ? 0.35 : 1);
    this.yaw -= Input.mouse.dx * sens;
    this.pitch -= Input.mouse.dy * sens * (set.invert ? -1 : 1);
    this.pitch = clamp(this.pitch, -1.45, 1.45);
    this._recoil(dt);
    // --- Haltung
    if (liegt) { /* keine Haltungswechsel, solange man benommen am Boden liegt */ } else if (Input.actHit('crouch')) s.setStance(s.stance === 'crouch' ? 'stand' : 'crouch');
    if (!liegt && Input.actHit('prone')) s.setStance(s.stance === 'prone' ? 'crouch' : 'prone');
    s.leanT = (Input.act('leanR') ? 1 : 0) - (Input.act('leanL') ? 1 : 0);
    let jump = false;
    if (!liegt && Input.actHit('jump')) { if (s.stance !== 'stand') s.setStance(s.stance === 'prone' ? 'crouch' : 'stand'); else jump = true; }
    let sprint = !liegt && Input.act('sprint');
    const firing = Input.act('fire');
    const busy = this.vm.holster > 0 || this.vm.throwT > 0 || !!liegt;
    // Zielen: Taste T schaltet um (Touchpad-freundlich), rechte Maustaste hält
    if (Input.actHit('adsToggle')) this.adsToggle = !this.adsToggle;
    if (Input.actHit('ads') && this.adsToggle) this.adsToggle = false;
    if (sprint && Input.act('fwd')) this.adsToggle = false; // Sprinten beendet das Zielen
    // (kein automatisches Anlegen mehr beim Schießen in der Bewegung: gezielt wird nur mit der Zieltaste)
    s.ads = (Input.act('ads') || this.adsToggle) && !s.sprinting && s.drawT <= 0 && !busy && !w.def.melee;
    if (w.def.anlauf && s.ads && !w.reloading && w.mag > 0) w.dreh = G.time;   // Zielen hält die Läufe in Drehung
    if (sprint && s.stance !== 'stand' && Input.act('fwd')) s.setStance('stand');
    if (firing || s.ads || Input.act('back')) sprint = false;
    this.breathHold = s.ads && (Input.act('sprint')) && this.breath > 0;
    if (this.breathHold) this.breath -= dt; else this.breath = Math.min(4, this.breath + dt * 0.8);
    if (this.breathHold) sprint = false;
    // --- Bewegung
    let fx = 0, fz = 0;
    if (Input.act('fwd')) fz -= 1; if (Input.act('back')) fz += 1;
    if (Input.act('left')) fx -= 1; if (Input.act('right')) fx += 1;
    if (liegt) fx = fz = 0;
    const l = Math.hypot(fx, fz);
    let wx = 0, wz = 0;
    if (l > 0) {
      fx /= l; fz /= l;
      const c = Math.cos(this.yaw), sn = Math.sin(this.yaw);
      wx = fx * c + fz * sn; wz = -fx * sn + fz * c;
      if (fz > 0) { wx *= 0.85; wz *= 0.85; }
    }
    const vyBefore = s.vel.y;
    s.move(dt, wx, wz, sprint && fz < 0, jump);
    s.yaw = this.yaw; s.pitch = this.pitch + this.recoilP;
    // Landung erkennen (Kamera- und Waffenstoß)
    this.landed = 0;
    if (!this.wasGround && s.onGround && vyBefore < -2.5) {
      this.landed = -vyBefore; this.addShake(Math.min(0.5, -vyBefore * 0.04)); this.punch.vp -= Math.min(0.6, -vyBefore * 0.04);
      G.audio && G.audio.step(s, 1.6);
    }
    this.wasGround = s.onGround;
    this._gait(dt);
    // --- Waffe
    if (!busy) {
      if (Input.actHit('w1')) this.switchTo(0);
      if (Input.actHit('w2')) this.switchTo(1);
      if (Input.actHit('w3')) this.switchTo(2);
      if (Input.actHit('w4')) this.switchTo(3);
      if (Input.mouse.wheel) { const n = s.weapons.length, dir = Input.mouse.wheel > 0 ? 1 : -1; for (let k = 1; k < n; k++) { const i = (s.wi + dir * k + n * 4) % n; if (s.weapons[i]) { this.switchTo(i); break; } } }
      this.pickHint = G.pickups ? G.pickups.gemeint(s.pos, this.camPos, this.viewDir(_v), 2.1) : null;
      if (Input.actHit('use') && this.pickHint) this.pickHint.p.art === 'waffe' ? this.pickUp(this.pickHint.p) : this.nimm(this.pickHint.p);
      if (Input.actHit('heal')) {
        if (s.useMedkit()) { G.hud && G.hud.notify('Verband wird angelegt …'); G.audio && G.audio.click(); }
        else if (G.hud && s.medkits <= 0 && G.match && G.match.mode === 'br') G.hud.notify('Kein Verbandskasten', 'bad');
      }
    }
    if (Input.actHit('mode') && w.def.modes.length > 1) { w.switchMode(); this.vm.modeSwitch(); G.audio && G.audio.click(); }
    if (Input.actHit('reload') && !busy && w.startReload()) G.audio && G.audio.reload(w.def, w.reloadTotal, w.mag === 0, this.vm.takt());
    // Messer: Stich mit der Feuertaste (gehalten: weiter zustechen), Treffer kurz nach dem Ausholen
    if (w.def.melee) { if (firing && s.drawT <= 0 && !busy) this.melee(w); }
    else if (firing && s.drawT <= 0 && !s.sprinting && !busy && this.vm.wallT < 0.6) {
      let n = 0;
      while (n < 3 && w.fire(s, Input.actHit('fire') && n === 0)) { n++; this.onShot(w); if (!w.auto) break; }
      if (w.mag === 0 && Input.actHit('fire') && w.reserve > 0 && w.startReload()) G.audio && G.audio.reload(w.def, w.reloadTotal, w.mag === 0, this.vm.takt());
    }
    if (this.meleeT > 0 && (this.meleeT -= dt) <= 0) this.meleeHit();
    // leeres Einwegrohr: nach dem Schuss wegwerfen, zur nächsten Waffe wechseln
    if (w.def.disposable && w.mag === 0 && w.reserve === 0 && !w.reloading && G.time - w.lastShot > 0.9 && this.vm.holster === 0) this.dropTube();
    // --- Granaten (Wurf-Animation, Auslösung beim Loslassen)
    this.nadeCool -= dt;
    if ((Input.actHit('frag') || Input.actHit('smoke')) && this.nadeCool <= 0 && !busy && !w.reloading) {
      const type = Input.actHit('frag') ? 'frag' : 'smoke';
      if (s.grenades[type] > 0) {
        s.grenades[type]--; this.nadeCool = WURF.ende + 0.1; this.nadeTaste = type;
        this.vm.throwGrenade(type); s.wurfT = G.time;
      }
    }
    this.vm.halten = this.vm.throwT > 0 && Input.act(this.nadeTaste);   // Taste gedrückt halten: Granate bleibt scharf in der Hand, Loslassen wirft
    this.updateCamera(dt, firing);
  }

  /** Zielhilfe: bremst die Maus über Gegnern und zieht leicht mit (abschaltbar). Gibt Empfindlichkeitsfaktor zurück. */
  aimAssist(dt) {
    const s = this.s;
    if (!G.settings.aimAssist || !s.alive) return 1;
    const fwd = this.viewDir(_v), eye = this.camPos;
    const cone = s.adsT > 0.5 ? 0.07 : 0.035;
    let best = null, bestA = cone, bx = 0, by = 0, bz = 0;
    for (const e of G.soldiers) {
      if (!e.alive || e.team === s.team) continue;
      const tx = e.pos.x - eye.x, ty = e.pos.y + e.height() * 0.62 - eye.y, tz = e.pos.z - eye.z, d = Math.hypot(tx, ty, tz);
      if (d > 160 || d < 1.2) continue;
      const a = Math.acos(clamp((tx * fwd.x + ty * fwd.y + tz * fwd.z) / d, -1, 1)) - Math.atan2(0.35, d);
      if (a < bestA) { bestA = a; best = e; bx = tx; by = ty; bz = tz; }
    }
    if (best !== this.assistTarget) { this.assistTarget = best; this.assistT = 0; }
    if (!best) return 1;
    this.assistT -= dt;
    if (this.assistT <= 0) { this.assistT = 0.15; this.assistVis = G.world.lineClear(eye.x, eye.y, eye.z, eye.x + bx, eye.y + by, eye.z + bz); }
    if (!this.assistVis) return 1;
    const k = 1 - clamp(bestA / cone, 0, 1);
    // sanftes Mitziehen Richtung Brust
    const wantYaw = Math.atan2(-bx, -bz), wantPitch = Math.atan2(by, Math.hypot(bx, bz));
    const rate = (s.adsT > 0.5 ? 0.45 : 0.18) * k * dt;
    let dy = wantYaw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += clamp(dy, -rate, rate); this.pitch += clamp(wantPitch - this.pitch, -rate * 0.7, rate * 0.7);
    return 1 - 0.45 * k;
  }

  /** Granate verlässt die Hand (Ort und Lage aus der Wurfbewegung, viewmodel.js) */
  nadeLos(type, p, q) {
    const s = this.s, d = this.viewDir(new THREE.Vector3()), e = this.camPos; if (!G.world.lineClear(e.x, e.y, e.z, p.x, p.y, p.z)) p.copy(e).addScaledVector(d, 0.12);
    G.grenades.throw(s, p, d.multiplyScalar(s.stance === 'prone' ? 10 : 16).add(new THREE.Vector3(0, 2.2, 0)).add(s.vel), type, undefined, q);
  }
  /** Messerstich auslösen (Trefferzeitpunkt aus der Bewegung, siehe meleeHit) */
  melee(w) {
    if (w.cool > 0) return;
    const A = this.vm.stab(); this.s.stabT = G.time; this.s.stabKind = this.vm.stabKind; w.cool = A.dauer; w.lastShot = G.time; this.meleeT = A.hit;
    G.audio && G.audio.knife && G.audio.knife('swing');
  }
  /** Stich: Ziel im Kegel vor dem Auge bis 1,8 m, Körperzone aus der Trefferhöhe; von hinten oder in den Hals tödlich, sonst zwei Stiche */
  meleeHit() {
    const s = this.s, eye = this.camPos, f = this.viewDir(new THREE.Vector3());
    // Ziel: der Körperpunkt, der der Blicklinie am nächsten liegt (dorthin geht die Klinge), höchstens 1,85 m entfernt
    let best = null, bs = Infinity;
    for (const e of G.soldiers) {
      if (!e.alive || e === s) continue;
      const h = e.height(), prone = e.stance === 'prone';
      for (let k = 0; k <= 8; k++) {
        const py = e.pos.y + (prone ? 0.25 : 0.2 + (h - 0.3) * k / 8);
        const tx = e.pos.x - eye.x, ty = py - eye.y, tz = e.pos.z - eye.z, d = Math.hypot(tx, ty, tz), al = tx * f.x + ty * f.y + tz * f.z;
        if (d > 1.85 || al < 0.15) continue;
        const perp = Math.sqrt(Math.max(0, d * d - al * al));
        if (perp < 0.34 + al * 0.1 && perp + d * 0.05 < bs) { bs = perp + d * 0.05; best = { e, py, d }; }
      }
    }
    if (best && !G.world.lineClear(eye.x, eye.y, eye.z, best.e.pos.x, best.py, best.e.pos.z, 'bullet')) best = null;
    if (!best) {
      const h = G.world.raycast(eye.x, eye.y, eye.z, f.x, f.y, f.z, 1.5, 'bullet');
      if (h) { G.effects.impact(h.x, h.y, h.z, h.nx, h.ny, h.nz, h.mat, 30, { vel: f.clone().multiplyScalar(4), lastTag: h.col && h.col.tag, lastSurf: h.col && h.col.surf, ammo: AMMO.knife, frag: false }); G.audio && G.audio.knife && G.audio.knife('wall'); this.vm.stabBlock(); }
      return;
    }
    const e = best.e, rel = (best.py - e.pos.y) / Math.max(0.4, e.height());
    const zone = e.stance === 'prone' ? 'torso' : rel > 0.84 ? 'head' : rel < 0.47 ? 'leg' : 'torso';
    const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw), ax = eye.x - e.pos.x, az = eye.z - e.pos.z, al = Math.hypot(ax, az) || 1;
    const behind = (fx * ax + fz * az) / al < -0.3;
    const dmg = behind ? 160 : zone === 'head' ? 130 : zone === 'leg' ? 34 : 56;
    const pt = new THREE.Vector3(e.pos.x, best.py, e.pos.z).addScaledVector(f, -0.12);
    const b = { ammo: AMMO.knife, vel: f.clone().multiplyScalar(5), owner: s, weapon: 'Kampfmesser', frag: false, dmg };
    e.onBulletHit(b, 140, zone, pt.x, pt.y, pt.z, f.x, f.y, f.z);
    G.audio && G.audio.knife && G.audio.knife('flesh');
    this.addShake(0.05);
  }
  /** leeres Einwegrohr wegwerfen (fällt als Gegenstand zu Boden), danach die nächste vorhandene Waffe */
  dropTube() {
    const s = this.s, i = s.wi, g = this.vm.gun;
    if (g && G.effects.dropProp) {
      const m = cloneGun(g), cam = G.camera; g.updateMatrixWorld(true);
      this.vm.inWelt(g, m.position, m.quaternion);
      G.effects.dropProp(m, new THREE.Vector3(1.2, 0.8, 0).applyQuaternion(cam.quaternion).add(s.vel));
    }
    s.weapons[i] = null;
    const next = [0, 1, 3, 2].find((k) => s.weapons[k]);
    if (next != null) { s.wi = -1; s.setWeapon(next); this.buildViewModel(); }
    G.audio && G.audio.click();
  }
  switchTo(i) {
    const s = this.s;
    if (i === s.wi || i >= s.weapons.length || !s.weapons[i]) return;
    s.weapon.cancelReload();
    this.vm.beginSwitch(i);
    G.audio && G.audio.click();
  }
  /** Waffe vom Boden aufheben (ersetzt die Waffe im passenden Platz, die alte fällt zu Boden) */
  pickUp(p) {
    const s = this.s, w = G.pickups.take(p);
    const slot = SECONDARY.has(w.id) ? 1 : HEAVY.has(w.id) ? 2 : 0;
    const old = s.weapons[slot];
    if (old) {
      const pos = s.eyePos(new THREE.Vector3()); pos.y -= 0.6;
      G.pickups.drop(old, pos, new THREE.Vector3(s.vel.x, 0.5, s.vel.z), null);
    }
    const dazu = ausTasche(s, w); s.weapons[slot] = w; s.wi = -1; s.setWeapon(slot); this.buildViewModel();
    G.audio && G.audio.click();
    G.hud && G.hud.notify(`${w.def.name} aufgenommen${dazu.length ? ' · ' + dazu.join(', ') + ' angebracht' : ''}`);
    this.pickHint = null;
  }
  /** Aufsatz, Verband, Weste, Granate oder Munition vom Boden nehmen */
  nimm(p) {
    const s = this.s, w = s.weapon, vorher = w.def, txt = G.beute ? G.beute.nimm(s, p) : null;
    if (!txt) { G.hud && G.hud.notify({ weste: 'Deine Weste ist noch ganz', munition: 'Deine Munition ist voll' }[p.art] || 'Deine Tasche ist voll', 'bad'); return; }
    if (w.def !== vorher) { w.cancelReload(); w.reloadT = 0; s.setWeapon(s.wi); this.buildViewModel(); }
    G.audio && G.audio.click(); G.hud && G.hud.notify(txt, 'good'); this.pickHint = null;
  }
  /** Eingesteckten Aufsatz i anbringen (Inventar offen, Tasten 5–9); der bisherige kommt in die Tasche */
  tausche(i) {
    const s = this.s, T = s.tasche, e = T && T[i]; if (!e) return; const w = passendeWaffe(s, e.slot, e.id); if (!w) { G.hud && G.hud.notify('Passt an keine deiner Waffen', 'bad'); return; }
    const alt = w.montiere(e.slot, e.id); if (alt) T[i] = { slot: e.slot, id: alt }; else T.splice(i, 1);
    if (w === s.weapon) { w.cancelReload(); w.reloadT = 0; s.setWeapon(s.wi); this.buildViewModel(); } G.audio && G.audio.click();
  }
  finishSwitch(i) { this.s.setWeapon(i); this.buildViewModel(); }

  /** Rückstoß der Visierlinie als gedämpfte Drehung um die Schulter: in den ersten Hundertstelsekunden bremst nur die Trägheit und der Griff
   *  (die Mündung schnellt hoch), nach der Reaktionszeit von knapp einer Zehntelsekunde zieht der Schütze zurück und schwingt ganz leicht nach. */
  _recoil(dt) {
    const R = this.rc, n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let i = 0; i < n; i++) {
      R.t += h; const w = Math.min(1, Math.max(0, (R.t - 0.03) / 0.07)), k = 30 + 110 * w, c = 17 + 2 * w;
      R.vp += (-k * this.recoilP - c * R.vp) * h; this.recoilP += R.vp * h;
      R.vy += (-k * 0.8 * this.recoilY - c * R.vy) * h; this.recoilY += R.vy * h;
      R.vb += (-520 * R.back - 34 * R.vb) * h; R.back += R.vb * h;   // Schulter und Kopf geben nach (sehr kleiner Weg)
    }
    if (R.t > 0.16) R.brace = Math.max(0, R.brace - dt * 2.4);   // Feuerpause: der Schütze entspannt sich wieder
  }

  onShot(w) {
    const d = w.def, s = this.s;
    const R = this.rc; R.t = 0;
    R.vb += Math.min(1.1, 0.03 * d.recoilImpulse) * (s.stance === 'prone' ? 0.6 : 1);   // Stoß in die Schulter: der Kopf geht ein paar Millimeter mit
    if (d.model === 'lmg') { R.brace = Math.min(1, R.brace + 0.25); this.addShake(Math.min(0.05, d.kick * 0.005)); this.vm.onFire(true, R.brace, 0); return; }   // MG: Rückstoß nur nach hinten in die Schulter (leichtes Rütteln), Visierlinie bleibt stehen
    if (d.anlauf) { R.brace = Math.min(1, R.brace + 0.1); R.vp += 0.0022 * rand(0.2, 1.3) * 24 * DEG * 10; R.vy += gauss() * 0.0016 * 24 * DEG * 10; this.addShake(0.016); this.vm.onFire(true, R.brace, gauss() * 0.4); return; }   // Sechsläufiges MG: schwer genug, dass es nur drückt und rüttelt
    let k = d.kick * 0.24 * DEG; // reduzierter Rückstoß (Schütze fängt die Waffe ab); Bots behalten 0.27 (bot.js), damit sie nicht stärker werden
    if (s.stance === 'prone') k *= 0.55 * (d.proneRecoil || 1); else if (s.stance === 'crouch') k *= 0.8;   // Zweibein: im Liegen aufgestützt, Rückstoß nochmals stark gemindert
    if (s.adsT < 0.5) k *= 1.1;
    // Dauerfeuer: Der erste Schuss trifft den Schützen locker und reißt am stärksten, danach stemmt er sich dagegen (brace) – die Visierlinie steigt
    // die ersten Schüsse an und pendelt sich dann ein; der größte Teil geht nach hinten in die Schulter
    const fa = w.auto ? (d.model === 'pistol' ? 0.42 - 0.2 * R.brace : 0.6 - 0.26 * R.brace) : 1 - 0.2 * R.brace;
    // Seitlich wandert die Waffe, statt zu würfeln: jeder Schuss knüpft an die Richtung des vorigen an, Rechtsschützen ziehen leicht nach rechts oben
    R.dir = R.dir * 0.62 + gauss() * 0.5 - 0.11;
    R.vp += k * rand(0.86, 1.12) * fa * 24;   // (24: Anstoß, bei dem der Gipfel nach knapp 0,1 s genau k erreicht)
    R.vy += R.dir * k * 0.3 * fa * 24;
    this.pitch += k * 0.2 * fa * (1 - 0.55 * R.brace);   // ein Rest bleibt stehen, den muss man selbst ausgleichen
    this.punch.vr -= (0.6 + gauss() * 0.5) * k * 2.2 * fa;   // der Drall des Geschosses verdreht die Waffe immer in dieselbe Richtung
    R.brace = Math.min(1, R.brace + (w.auto ? 0.26 : 0.12));
    this.addShake(Math.min(0.06, d.kick * 0.005) * (w.auto ? 0.6 : 1));
    this.vm.onFire(w.auto, R.brace, R.dir);
  }

  /** Schrittzyklus der Ego-Ansicht: gait zählt Schritte (ganze Zahl = Fuß setzt auf). Geräusch, Kameranicken und Waffe hängen an derselben Uhr. */
  _gait(dt) {
    const s = this.s, sp = Math.hypot(s.vel.x, s.vel.z), F = this.foot, on = s.onGround && sp > 0.4, prone = s.stance === 'prone';
    const amt = on ? Math.min(1, sp / 3.2) * (s.stance === 'stand' ? 1 : prone ? 0.5 : 0.7) : 0;
    F.amt += (amt - F.amt) * Math.min(1, dt * (amt > F.amt ? 7 : 5)); F.run += ((s.sprinting ? 1 : 0) - F.run) * Math.min(1, dt * 5);
    if (on) {
      if (!F.on) F.g = Math.floor(F.g) + 0.45;   // beim Losgehen schwingt das erste Bein schon nach vorn
      const before = Math.floor(F.g); F.g += dt * 2 * (0.74 + 0.165 * sp) * Math.min(1, 0.45 + sp * 0.4) * (prone ? 0.6 : 1);   // gleiche Schrittfolge wie bei den sichtbaren Soldaten
      if (Math.floor(F.g) > before) {
        const k = (s.sprinting ? 1.2 : s.stance === 'stand' ? 0.8 : 0.4) * (0.9 + Math.random() * 0.2); if (G.audio) G.audio.step(s, k);
        F.v -= (0.16 + 0.2 * F.run) * F.amt * (0.85 + Math.random() * 0.3);   // Aufsetzen: kurzer, gedämpfter Stoß nach unten
      }
    }
    F.on = on;
    for (let i = 0, h = dt / 2; i < 2; i++) { F.v += (-420 * F.y - 24 * F.v) * h; F.y += F.v * h; }
    // Körper: am tiefsten kurz nach dem Aufsetzen, am höchsten über dem Standbein; dazu Gewichtsverlagerung von Fuß zu Fuß
    const u = F.g - Math.floor(F.g), up = -Math.cos((u - 0.12) * Math.PI * 2) * 0.82 - Math.cos((u - 0.12) * Math.PI * 4) * 0.18;
    F.up = up * (0.013 + 0.012 * F.run) * F.amt; F.side = Math.sin(F.g * Math.PI) * (0.012 + 0.006 * F.run) * F.amt;
  }

  updateCamera(dt, firing = false) {
    const s = this.s, cam = this.camera, set = G.settings;
    this.eyeSmooth = lerp(this.eyeSmooth, s.eyeHeight(), Math.min(1, dt * 12));
    s._eyeY = this.eyeSmooth;
    const F = this.foot, calm = 1 - s.adsT * 0.93;   // im Anschlag fast ruhig
    _r.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const leanOff = s.lean * 0.38;
    cam.position.set(s.pos.x, s.pos.y + this.eyeSmooth + (F.up + F.y) * calm - Math.abs(s.lean) * 0.06, s.pos.z).addScaledVector(_r, leanOff + F.side * calm);
    const L = G.world.raycast(s.pos.x, cam.position.y, s.pos.z, _r.x * Math.sign(leanOff || 1), 0, _r.z * Math.sign(leanOff || 1), Math.abs(leanOff) + 0.15, 'solid', null, false);
    if (L && leanOff) cam.position.addScaledVector(_r, -Math.sign(leanOff) * (Math.abs(leanOff) + 0.15 - L.t));
    // Atem-Schwanken beim Zielen
    const t = G.time;
    let swayK = (s.stance === 'prone' ? 0.3 : s.stance === 'crouch' ? 0.6 : 1) * (1 + s.suppression * 2);
    if (this.breathHold) swayK *= 0.12; else if (this.breath < 0.5) swayK *= 2.5;
    if (this.scoped) swayK *= 0.5;   // im Zielfernrohr halb so stark (die Vergrößerung verstärkt jedes Schwanken)
    const tx = (Math.sin(t * 0.9) * 0.0028 + Math.sin(t * 2.1) * 0.001) * swayK * s.adsT;
    const ty = (Math.sin(t * 1.25) * 0.0022 + Math.cos(t * 1.9) * 0.0008) * swayK * s.adsT;
    this.sway.x = lerp(this.sway.x, tx, Math.min(1, dt * 4)); this.sway.y = lerp(this.sway.y, ty, Math.min(1, dt * 4));
    // Kamera-Stoß (Feder, rein optisch) und Wackeln
    const P = this.punch, n = 3, h = dt / n;
    for (let i = 0; i < n; i++) { P.vp += (-170 * P.p - 17 * P.vp) * h; P.vr += (-150 * P.r - 15 * P.vr) * h; P.p += P.vp * h; P.r += P.vr * h; }
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const sh = this.shake * this.shake * 0.02;
    const N = this._nachziehen(dt), kw = N.k;
    _e.set(N.zy - N.vy + P.p + F.y * (0.22 + 0.3 * kw) * calm + gauss() * sh, N.zx - N.vx + gauss() * sh, -s.lean * 0.09 + P.r - F.side * (0.28 + 0.5 * kw) * calm + N.kipp);
    const U = this.sturz; if (U) {   // Sturz: nach hinten geworfen schaut man kurz in den Himmel, nach vorn ins Gras; der Kopf schlägt auf, dann rappelt man sich auf
      const u = U.t, a = Math.min(1, u / 0.32), e = a * a * (3 - 2 * a), z = Math.max(0, Math.min(1, (u - U.dauer * 0.55) / (U.dauer * 0.42))), h = 1 - z * z * (3 - 2 * z), stoss = Math.exp(-(((u - 0.5) / 0.09) ** 2)), ben = Math.sin(u * 2.7) * 0.06 * h;
      _e.x += e * h * (U.vor < 0 ? 0.85 * -U.vor : -0.45 * U.vor) - stoss * 0.16 * Math.sign(-U.vor || 1) + ben; _e.z += e * h * (-U.seit * 0.75 + (U.vor < 0 ? 0.28 : -0.34)) + ben * 0.7; cam.position.y -= e * h * 0.1; }
    cam.quaternion.setFromEuler(_e);
    if (Math.abs(this.rc.back) > 1e-5) cam.position.add(_v.set(0, 0, 1).applyQuaternion(cam.quaternion).multiplyScalar(Math.min(0.03, this.rc.back)));   // Kopf geht mit der Schulter zurück
    this.camPos.copy(cam.position);
    // Zoom
    const def = s.weapon.def;
    const scoped = def.sight === 'scope' && s.adsT > 0.9;
    const targetFov = set.fov * (def.sight === 'scope' ? (s.adsT > 0.9 ? def.adsFov : lerp(1, 0.8, s.adsT)) : lerp(1, Math.min(def.adsFov, ADS_FOV_MAX), s.adsT)) * (s.sprinting ? 1.06 : 1);
    cam.fov = lerp(cam.fov, targetFov, scoped ? 1 : Math.min(1, dt * 14));
    cam.updateProjectionMatrix();
    this.scoped = scoped;
    // Ego-Waffe
    const right = _v.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const lateral = s.vel.x * right.x + s.vel.z * right.z;
    cam.updateMatrixWorld();
    { const k = Math.tan(this.vmCam.fov * Math.PI / 360) / Math.tan(cam.fov * Math.PI / 360); this.vmCam.rotation.set(-Math.atan(Math.tan(N.vy) * k), -Math.atan(Math.tan(N.vx) * k), 0, 'YXZ'); this.vmCam.updateMatrixWorld(); }   // beide Ansichten haben verschiedene Bildwinkel: gleiche Stelle im Bild
    this.vm.update(dt, { bob: F.g * Math.PI, bobAmt: F.amt, stepY: F.y, stepUp: F.up, lateral, sprint: s.sprinting, firing, scoped, landed: this.landed });
    // Zielfernrohr: Einblenden beim Ansetzen, Versatz der Austrittspupille aus der Lage der Waffe (Wackeln, Rückstoß, Schritte)
    this.scopeT = scoped ? Math.min(1, (this.scopeT || 0) + dt * 6) : 0;
    const eo = this.vm.eyeOff, k = (22 + (1 - (def.adsFov || 0.3)) * 14) * 0.5;   // stärkere Vergrößerung = kleinere Austrittspupille = empfindlicher; halbe Stärke (Spielerwunsch)
    this.scopeOff = this.scopeOff || { x: 0, y: 0 };
    if (eo) { this.scopeOff.x = clamp(eo.x * k, -0.3, 0.3); this.scopeOff.y = clamp(eo.y * k, -0.3, 0.3); }
  }

  /** Körperkamera: Geschossen wird immer dahin, wohin man zielt (viewDir) – die Waffe zeigt sofort dorthin, die am Körper getragene Kamera zieht erst einen Augenblick später nach
   *  und schwankt mit Atem und Schritten. Der Unterschied (vx, vy) dreht die Ego-Ansicht der Waffe, damit Visier und Treffer zusammenbleiben. Im Anschlag klein, im Zielfernrohr null. */
  _nachziehen(dt) {
    const N = this.nach, s = this.s, F = this.foot, k = N.k = (G.settings.kamera ?? 2) / 2, a = s.adsT, zx = this.yaw + this.recoilY + this.sway.x, zy = this.pitch + this.recoilP + this.sway.y, fern = this.scoped ? 0 : 1;
    let dx = zx - N.zx, dy = zy - N.zy; N.zx = zx; N.zy = zy; if (Math.abs(dx) > 1.2 || Math.abs(dy) > 1.2) { dx = dy = 0; N.x = N.y = 0; }   // Einstieg oder Sprung der Blickrichtung
    const q = Math.exp(-dt * lerp(13, 24, a)), g = 0.092 * k * (1 - 0.72 * a) * fern; N.x = (N.x + dx) * q; N.y = (N.y + dy) * q; const l = Math.hypot(N.x, N.y); if (l > g) { const m = g / Math.max(l, 1e-6); N.x *= m; N.y *= m; }
    const t = G.time, b = F.amt, u = 0.0042 * k * (1 - 0.8 * a) * fern * (0.5 + 1.3 * b + 1.4 * s.suppression);
    N.vx = N.x + (Math.sin(t * 0.83) * 0.6 + Math.sin(t * 1.71 + 1.3) * 0.4 + Math.sin(t * 4.3 + 0.7) * 0.3 * b) * u; N.vy = N.y + (Math.sin(t * 1.07 + 2.1) * 0.55 + Math.sin(t * 2.03 + 0.4) * 0.35 + Math.sin(t * 5.1) * 0.3 * b) * u;
    const r = clamp(dx / Math.max(dt, 1e-3), -5, 5), quer = s.vel.x * Math.cos(this.yaw) - s.vel.z * Math.sin(this.yaw); N.kipp = lerp(N.kipp, (r * 0.011 - quer * 0.0075) * k * (1 - 0.8 * a) * fern, Math.min(1, dt * 6)); return N;
  }

  /** Todeskamera: schaut auf den Gegner bzw. folgt dem Ragdoll */
  deadCam(dt) {
    const cam = this.camera;
    this.vmRoot.visible = false;
    if (this.kc && this.kc.active) { this.kc.update(); if (this.kc.active) return; this.deadT = Math.max(this.deadT, 2.45); }   // danach direkt Einsatz-/Endbildschirm
    this.deadT += dt;
    const k = this.killer;
    const from = this.s.pos;
    const base = new THREE.Vector3(from.x, from.y + 1.8 + Math.min(this.deadT, 2) * 0.8, from.z);
    cam.position.lerp(base, Math.min(1, dt * 3));
    if (k && k.alive) { _v.copy(k.pos); _v.y += 1.2; } else _v.set(from.x, from.y, from.z);
    const m = new THREE.Matrix4().lookAt(cam.position, _v, new THREE.Vector3(0, 1, 0));
    _q.setFromRotationMatrix(m);
    cam.quaternion.slerp(_q, Math.min(1, dt * 4));
    cam.fov = lerp(cam.fov, G.settings.fov, dt * 5); cam.updateProjectionMatrix();
  }
}
