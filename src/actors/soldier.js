import { wasserHoehe } from '../world/wasser.js';
import { Beine, takt, wippen, beinStellen, LANG } from './gang.js';
import * as THREE from 'three';
import { randomAtt } from '../combat/attachments.js';
import { G, istEigen } from '../core/context.js';
import { Weapon, buildGun } from '../combat/weapons.js';
import { raySphere, rayCapsule } from '../combat/ballistics.js';
import { angleDiff, clamp, lerp, rand } from '../core/utils.js';
import { figurKit } from './zivil.js';
import { bodyKit, addKit, setLod, lodFor, handWrist, REST_HAND, HAND_Y } from './body.js';
import { rightFrame, leftFrame, frameQuat } from './hands.js';
import { messer, angriff, wurf, WURF, NADE_Q, NADE_O } from './nahkampf.js';
import { BodyBatch } from './batchbody.js';
import { WoundBody, woundProfile } from './wounds.js';
import { ejectState } from '../combat/casings.js';
import { Input } from '../core/input.js';
import { bewegt } from '../core/geteilt.js';

export const RADIUS = 0.33, STEP = 0.45;
const HEIGHTS = { stand: 1.8, crouch: 1.25, prone: 0.55 };
const EYES = { stand: 1.62, crouch: 1.12, prone: 0.42 };
export const HIP_H = { stand: 0.93, crouch: 0.6, prone: 0.185 };
const ZONE_MULT = { head: 3, torso: 1.0, arm: 0.5, leg: 0.65 };
const DMG_K = 1.35; // Schaden = DMG_K * Wurzel(Auftreffenergie in J) * Zonenfaktor

const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
let SID = 1;
const DOWN = new THREE.Vector3(0, -1, 0), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _el = new THREE.Vector3(), _sh = new THREE.Vector3(), _m = new THREE.Matrix4(), _hq = new THREE.Quaternion(), _qb1 = new THREE.Quaternion(), _qb2 = new THREE.Quaternion();
const _ax = new THREE.Vector3(), _ay = new THREE.Vector3(), _az = new THREE.Vector3();
/** Waffenhaltungen relativ zum Anschlag: Versatz x/y/z, Drehung x (Lauf hoch +), y (nach links +), z */
/** hinterstes Ende der Waffe (m, je Modell einmal gemessen): der Kolben liegt vor der Schulter an */
const BUTT = new Map(), _box = new THREE.Box3();
const buttZ = (key, gun) => { if (!BUTT.has(key)) { gun.updateMatrixWorld(true); BUTT.set(key, _box.setFromObject(gun).max.z); } return BUTT.get(key); };
const POSE = {
  long: { aim: [0, 0.05, 0, 0, 0, 0], ads: [-0.075, 0.155, 0.015, 0, 0, 0], low: [-0.02, -0.15, 0.04, -0.66, 0.42, 0.1], run: [-0.1, -0.19, 0.07, -0.42, 0.98, 0.3], load: [-0.03, -0.06, 0.07, 0.3, 0.2, 0.5] },
  pist: { aim: [0, 0.03, 0, 0, 0, 0], ads: [-0.04, 0.14, 0, 0, 0, 0], low: [0.0, -0.2, 0.17, -0.75, 0.12, 0], run: [0.02, -0.17, 0.24, -0.5, 0.5, 0.1], load: [0.0, -0.07, 0.16, 0.35, 0.15, 0.4] },
};
POSE.huefte = { ...POSE.long, aim: [0, 0, 0, 0, 0, 0], ads: [-0.02, 0.03, 0, 0, 0, 0], low: [0, -0.02, 0.02, -0.22, 0.1, 0], run: [-0.02, -0.02, 0.04, -0.2, 0.35, 0.05], load: [-0.02, 0.05, 0.02, 0.12, 0.1, 0.12] };
POSE.rohr = { ...POSE.long, aim: [0, 0, 0, 0, 0, 0], ads: [-0.015, 0.02, 0, 0, 0, 0], low: [0, -0.02, 0.03, 0.12, 0.08, 0], run: [0, -0.02, 0.04, 0.2, 0.2, 0], load: [0, -0.06, 0.05, 0.1, 0.1, 0.1] };
/** Kameraraum der Ego-Bahnen (nahkampf.js) -> Schulterraum des Soldaten; KLINGE = Winkel zwischen Unterarm und Klinge je Angriff (sonst 1,0); HAENGT = Waffe am Riemen, Lauf nach unten */
const augenraum = (h, out) => out.set(h[0], h[1] * 1.25 + 0.1, h[2] * 0.85), KLINGE = [0.8, 1.0, 1.0], HAENGT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.15, 0.5, 0.2, 'YXZ')), _hl = [];
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Schlüsselposen des Aufstehens nach einem Sturz (der Sturz selbst ist Physik, siehe _fall); up = Zeitpunkt, ab dem aufgestanden wird */
const DOWN_KEYS = (up) => {
  const k = (t, w, hy, hx, hw, hz, px, pz, sx, drop, hurt, good, fall = false) => ({ t, w, hy, hx, hw, hz, px, pz, sx, drop, hurt, good, fall });
  const lie = (t) => k(t, 1, 0.235, -1.4, 0.5, -0.06, 0.1, 0.0, 0.2, 0.0, [0.55, -1.15, 0.3, -0.5], [0.08, -0.3, 0.16, -0.9]);
  return [
    lie(0), lie(up),
    k(up + 0.5, 1, 0.44, -1.0, 0.05, 0, 0.03, 0.05, 0.12, 0.35, [1.0, -1.5, 0.08, -0.6], [1.15, -1.45, 0.1, -0.5]),
    k(up + 1.05, 1, 0.53, -0.4, 0, 0.04, 0, 0.0, -0.2, 0.3, [0.35, -1.6, 0.05, -0.9], [1.72, -1.62, 0.1, 0.3]),
    k(up + 1.55, 0.7, 0.8, -0.28, 0, 0.05, 0, 0, -0.12, 0.12, [0.45, -0.75, 0.05, 0], [0.8, -1.0, 0.06, 0.3]),
    k(up + 1.95, 0, 0.9, 0, 0, 0, 0, 0, 0, 0, [0.2, -0.4, 0.05, 0], [0.2, -0.4, 0.05, 0]),
  ];
};

const _ez = new THREE.Euler(0, 0, 0, 'ZYX');
/** Vorgaben für die Beine (gang.js), je Bild neu gefüllt */
const _pol = new THREE.Vector3(), _bo = { hinkt: [1, 1], boden: (x, z, y) => G.world.fussHoehe(x, z, y), auf: (i, Gt) => _bo.wer._auftritt(i, Gt) };
export const GAIT = { crouchLift: 0.18 };   // crouchLift: geduckt gehen = Knie gut 70° gebeugt und Oberkörper nach vorn, kein Entengang
export class Soldier {
  constructor(team, name, isPlayer = false, look = null) {
    this.id = SID++;
    this.team = team; this.name = name; this.isPlayer = isPlayer;
    this.figur = look && look.figur ? look : null; if (this.figur) look = 1;   // Kampagne: eigene Figur { figur, v } (zivil.js)
    this.look = look ?? (team > 1 ? team % 2 : team);   // Uniform (0 = Blau, 1 = Rot); im Battle Royale unabhängig vom Team
    this.medkits = 0; this.armor = 0; this.healT = 0;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.alive = false; this.health = 100;
    this.stance = 'stand'; this.hipH = HIP_H.stand; this.lean = 0; this.leanT = 0;
    this.onGround = true; this.sprinting = false; this.ads = false; this.adsT = 0;
    this.kills = 0; this.deaths = 0; this.score = 0;
    this.weapons = []; this.wi = 0; this.grenades = { frag: 2, smoke: 1 };
    this.loadout = 'sturmgewehr';
    this.suppression = 0; this.lastHurt = -99; this.lastThreat = null; this.lastThreatTime = -99;
    this.walkPhase = 0; this.respawnAt = 0; this.brain = null;
    this.wounds = new WoundBody();
    this.steig = 0; this.bn = new Beine(); this._takt = { lauf: 0, spr: 0, f: 1, D: 0.5, duty: 0.6, vorn: 0.2, ab: 0 }; this._gd = { x: 0, z: -1, rev: false }; this.rev = false; this.gait = Math.random(); this.gw = 0; this.accX = this.accZ = 0; this.down = null; this.stagger = 0;
    this.hr = { x: 0, y: 0, z: 0, n: 0, d: 0, vx: 0, vy: 0, vz: 0, vn: 0, vd: 0 };   // Federn der Trefferreaktion: Rumpf neigen/drehen/kippen, Kopf, Einsacken
    this.buildModel();
    this.bb = new BodyBatch(this, this.wounds.extras);   // Performance: Körper als wenige zusammengefasste Meshes zeichnen (siehe batchbody.js)
    this.wounds.zeigen(this.bb);
    this.hb = { head: new THREE.Vector3(), neck: new THREE.Vector3(), pelv: new THREE.Vector3(), pts: [] };
    this.muzzleWorld = new THREE.Vector3();
  }

  get weapon() { return this.weapons[this.wi]; }
  height() { return HEIGHTS[this.stance]; }
  eyeHeight() { return EYES[this.stance]; }
  eyePos(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.eyeY(), this.pos.z); }
  eyeY() { return this._eyeY ?? EYES[this.stance]; }

  // ---------------------------------------------------------------- Modell
  buildModel() {
    const tone = this.id % 7 === 0 ? 2 : this.id % 5 === 0 ? 4 : this.id % 3 === 0 ? 1 : this.id % 8 === 2 ? 3 : 0, kit = this.kit = this.makeKit ? this.makeKit() : this.figur ? figurKit(this.figur) : bodyKit(this.look, this.look < 2 && this.team < 2 ? (istEigen(this.team) ? 0 : 1) : -1, tone, this.id % 3 === 1, this.id % 4 !== 0, this.id % 3 !== 1 && this.id % 5 === 2);   // makeKit: eigener Körper (Zombies)
    this.lodM = []; this.lod = 0;   // jede Gruppe trägt ihren Namen (userData.teil), danach findet batchbody.js den Knochen
    const grp = (parent, x, y, z, list) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); if (list) this.lodM.push(...addKit(g, list)); return g; };
    const root = this.root = new THREE.Group();
    const hips = this.hips = grp(root, 0, HIP_H.stand, 0, kit.hips), spine = this.spine = grp(hips, 0, 0.08, 0, kit.chest), neck = this.neck = grp(spine, 0, 0.525, 0, kit.head), helmet = grp(neck, 0, 0, 0, kit.helmet);
    this.aim = grp(spine, 0, 0.44, 0); this.arms = []; this.legs = [];
    for (const s of [-1, 1]) {
      const thigh = grp(hips, s * 0.1, -0.02, 0, s < 0 ? kit.thighL : kit.thighR), knee = grp(thigh, 0, -0.45, 0, kit.shin || (s < 0 ? kit.shinL : kit.shinR)), foot = grp(knee, 0, -0.44, 0, kit.foot || (s < 0 ? kit.footL : kit.footR));
      thigh.rotation.order = 'ZYX'; this.legs.push({ thigh, knee, foot, s });
    }
    for (const s of [-1, 1]) { const k = s < 0 ? 'L' : 'R'; this.arms.push({ s, up: grp(this.aim, s * 0.205, 0, 0.02, kit['arm' + k]), fore: grp(this.aim, s * 0.25, -0.2, -0.1, kit['fore' + k]) }); }
    for (const A of this.arms) { A.hand = grp(A.fore, 0, HAND_Y, 0); A.hand.quaternion.copy(REST_HAND[A.s < 0 ? 0 : 1]); A.hand.userData.teil = A.s < 0 ? 'handL' : 'handR'; }
    if (kit.handL) for (const A of this.arms) this._setHand(A, 'locker');
    // Marker für Trefferzonen & Ragdoll (Reihenfolge = Ragdoll-Indizes)
    const mk = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
    this.mHead = mk(neck, 0, 0.15, 0); this.mNeck = mk(spine, 0, 0.52, 0); this.mPelv = mk(hips, 0, 0, 0);
    this.mLSh = mk(this.aim, -0.205, 0, 0.02); this.mRSh = mk(this.aim, 0.205, 0, 0.02);
    this.mLEl = mk(this.aim, -0.25, -0.2, -0.1); this.mREl = mk(this.aim, 0.25, -0.2, -0.1);
    this.mLHa = mk(this.aim, -0.05, -0.05, -0.4); this.mRHa = mk(this.aim, 0.12, -0.08, -0.25);
    const L = this.legs;
    this.markers = [this.mHead, this.mNeck, this.mPelv, this.mLSh, this.mRSh, this.mLEl, this.mREl, this.mLHa, this.mRHa, L[0].thigh, L[1].thigh, L[0].knee, L[1].knee, L[0].foot, L[1].foot,
      mk(spine, 0, 0, 0), mk(neck, 0, 0.15, -0.12), mk(L[0].foot, 0, -0.012, -0.17), mk(L[1].foot, 0, -0.012, -0.17), mk(spine, 0, 0.3, 0.25), mk(spine, 0, 0.24, -0.14)];
    // Baugruppen, die Wunden tragen können
    for (const [n, g] of [['hips', hips], ['chest', spine], ['head', neck], ['armL', this.arms[0].up], ['foreL', this.arms[0].fore], ['armR', this.arms[1].up], ['foreR', this.arms[1].fore], ['thighL', L[0].thigh], ['thighR', L[1].thigh], ['shinL', L[0].knee], ['shinR', L[1].knee], ['footL', L[0].foot], ['footR', L[1].foot], ['helmet', helmet]]) { this.wounds.frame(n, g); g.userData.teil = n; }
    // Baugruppen des Ragdolls -> Gruppen des Soldaten (Eltern vor Kindern); Ruhelage merken
    const A = this.arms; this.bones = [['hips', hips], ['chest', spine], ['head', neck], ['thighL', L[0].thigh], ['shinL', L[0].knee], ['footL', L[0].foot], ['thighR', L[1].thigh], ['shinR', L[1].knee], ['footR', L[1].foot], ['armL', A[0].up], ['foreL', A[0].fore], ['armR', A[1].up], ['foreR', A[1].fore]]
      .map(([n, g]) => ({ n, g, rest: g.position.clone(), q: new THREE.Quaternion(), p: new THREE.Vector3() }));
    G.scene.add(root);
    root.visible = false;
  }

  /** Hand in einer anderen Griffhaltung einsetzen (Geometrie tauschen) */
  _setHand(A, form) {
    if (A.form === form) return false; A.form = form;
    for (const m of [...A.hand.children]) { A.hand.remove(m); this.lodM.splice(this.lodM.indexOf(m), 1); }
    this.lodM.push(...addKit(A.hand, this.kit['hand' + (A.s < 0 ? 'L' : 'R') + form])); A.w = handWrist(form, A.s, new THREE.Vector3()); return true;
  }
  /** Waffe in die Hände legen; die Arme folgen ihr pro Bild (_holdGun) */
  attachGun() {
    if (this.gun) this.aim.remove(this.gun);
    const def = this.weapon.def, gun = this.gun = bewegt(buildGun(this.weapon)), ud = gun.userData, pistol = def.model === 'pistol' || def.model === 'revolver';
    this.gunHome = new THREE.Vector3(pistol ? 0.06 : 0.15, pistol ? -0.02 : -0.06, pistol ? -0.55 : -0.345); this.pose = pistol ? POSE.pist : POSE.long;
    if (!pistol && !def.launcher && !def.melee) this.gunHome.z = Math.min(-0.3, -0.115 - buttZ(def.mesh || def.model, gun));   // Kolben an der Schulter: so bleibt der Schießarm offen und das Handgelenk gerade
    if (def.launcher) { this.gunHome.set(0.19, 0.035, -0.34); this.pose = POSE.rohr; }   // Werfer liegt auf der rechten Schulter, Visier vor dem Auge
    if (def.melee) { this.gunHome.set(0.17, -0.3, -0.33); this.pose = POSE.pist; }
    this.blade = def.melee ? 0.3 : def.anlauf ? 0.3 : def.launcher ? 0.25 : pistol ? 0.12 : 0.5;   // Schützenstellung: linke Schulter vorn, so erreicht die Stützhand den Handschutz und der Schießarm bleibt offen
    if (def.anlauf) { this.gunHome.set(0.2, -0.4, -0.16); this.pose = POSE.huefte; }   // Sechsläufiges MG: an der Hüfte geführt
    this.gp = this.gp || [0, 0, 0, 0, 0, 0]; this.eyeUp = def.launcher || def.melee || def.anlauf || ud.sightY == null ? 0 : 0.1 - ud.sightY;   // hohe und tiefe Visiere: im Anschlag liegt immer die Visierlinie vor dem Auge
    this.magAt = ud.magWell ? ud.magWell.clone().add(_v.set(0, -0.07, 0.01)) : ud.grip.clone().lerp(ud.fore, 0.4).add(_v.set(0, -0.05, 0));
    // Hände: dieselben Griffstellen wie in der Ego-Ansicht (hands.js) – die Handfläche liegt am Griff an, die Finger umschließen ihn; der Unterarm führt zum Handgelenk
    if (this.kit.handL) {
      const F = this._form = [def.melee ? 'locker' : pistol ? 'um' : ud.foreKind === 'griff' || ud.foreKind === 'trag' ? 'senkrecht' : 'unter', def.melee ? 'faust' : pistol ? 'kurz' : 'griff'], [L, R] = this.arms, a = this._setHand(R, F[1]), b = this._setHand(L, F[0]); this._wh = false; if (this.wurfT) this._wurfEnde(); if ((a || b) && this.bb) this.bb.build();
      const set = (A, F) => { if (!F) { A.hq = null; return; } A.hq = frameQuat(F.x, F.y).clone(); A.hw = A.w.clone().applyQuaternion(A.hq).add(F.o); };
      set(R, rightFrame(ud, def.model)); set(L, def.melee || !ud.fore ? null : leftFrame(ud, def.model));
    }
    this.aim.add(gun); this._holdGun(0, 1, 0, 0);
  }

  /** Waffe je nach Lage halten (Anschlag, gesenkt, Sprint, Nachladen) und beide Arme per Zwei-Gelenk-IK an Griff und Vorderschaft führen */
  /** Ellbogen (nach _el) zum Handgelenk ziel; zu weite Ziele werden auf Armlänge herangezogen */
  _ellbogen(i, ziel) {
    const A = this.arms[i], a = 0.29, b = -HAND_Y, sh = (i ? this.mRSh : this.mLSh).position; _d.subVectors(ziel, sh); const l = _d.length() || 1, L = clamp(l, 0.12, (a + b) * 0.998); _d.divideScalar(l); ziel.copy(sh).addScaledVector(_d, L);
    const cA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1); if (A.pol) _p.copy(A.pol); else _p.set(A.s * (i ? 0.95 : 0.6), -1, 0.25); _p.addScaledVector(_d, -_p.dot(_d)).normalize(); return _el.copy(sh).addScaledVector(_d, a * cA).addScaledVector(_p, a * Math.sqrt(1 - cA * cA));
  }
  /** Hand ohne Waffe nach einer Handlage der Ego-Bahnen führen (nahkampf.js): Handgelenk nach A.ziel, Drehung nach A.frei; das Handgelenk knickt höchstens so weit wie ein echtes */
  _freieHand(i, h) {
    const A = this.arms[i], q = (A.frei || (A.frei = new THREE.Quaternion())).set(h[3], h[4], h[5], h[6]).normalize(), z = A.ziel || (A.ziel = new THREE.Vector3());
    for (let n = 0; n < 3; n++) {
      z.copy(A.w).applyQuaternion(q).add(augenraum(h, _w)); this._ellbogen(i, z); if (n === 2) break;
      _d.subVectors(_el, z).normalize(); _hq.setFromUnitVectors(_w.set(0, 0, A.s).applyQuaternion(q), _d); const w = 2 * Math.acos(Math.min(1, Math.abs(_hq.w))); if (w > 0.45) q.premultiply(_qb1.identity().slerp(_hq, (w - 0.45) / w));
    }
  }
  /** Messer wie in der Ego-Ansicht (nahkampf.js): die Bahn gibt Ort und Drehung vor, die Klinge folgt dem Unterarm */
  _messer(g, spr) {
    const K = this._kn || (this._kn = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), f: new THREE.Vector3(), p: 0 }), A = this.arms[1], art = this.stabKind || 0, t = this.stabT ? G.time - this.stabT : -1, an = t >= 0 && t < angriff(art).dauer, kl = lerp(1.0, KLINGE[art], an ? smooth(0, 0.12, t) * (1 - smooth(0.3, 0.55, t)) : 0), cw = Math.cos(kl), sw = Math.sin(kl);
    messer({ art, t: an ? t : -1, lauf: spr, ph: this.gait * Math.PI * 2, gehen: this.gw, zeit: G.time + this.id * 1.7 }, K); augenraum(K.pos.toArray(_hl), K.pos); g.position.copy(K.pos);
    const z = A.ziel || (A.ziel = new THREE.Vector3()), f = K.f, u = _ay, b = _az;
    for (let n = 0; n < 3; n++) {
      u.set(-Math.sin(K.p), Math.cos(K.p), 0); u.addScaledVector(f, -u.dot(f)).normalize(); b.copy(f).multiplyScalar(cw).addScaledVector(u, sw); u.multiplyScalar(cw).addScaledVector(f, -sw); _ax.crossVectors(b, u);
      g.quaternion.setFromRotationMatrix(_m.makeBasis(_ax, u, b.negate())); z.copy(A.hw).applyQuaternion(g.quaternion).add(K.pos); this._ellbogen(1, z); f.subVectors(z, _el).normalize();
    }
    g.position.copy(z).sub(_w.copy(A.hw).applyQuaternion(g.quaternion)); this._freieHand(0, K.links);
  }
  /** Granatwurf: beide Hände auf den Bahnen der Ego-Ansicht, die Waffe hängt solange am Riemen vor dem Bauch */
  _wurf(g, t) {
    const F = wurf(t, G.time, this._wf || (this._wf = {}), true), [L, R] = this.arms, hang = smooth(0.04, 0.3, t) * (1 - smooth(WURF.zurueck, WURF.ende, t)), los = t > 0.12 && t < 1.22;
    if (los !== !!this._wh) { this._wh = los; const a = this._setHand(L, los ? 'locker' : this._form[0]), b = this._setHand(R, los ? 'locker' : this._form[1]); if ((a || b) && this.bb) this.bb.build(); }
    if (hang > 0) { g.position.lerp(_w.set(0.05, -0.27, -0.2), hang); g.quaternion.slerp(HAENGT, hang); }
    (R.pol || (R.pol = new THREE.Vector3())).set(0.95, -1 + 0.8 * smooth(0.52, 0.72, t) * (1 - smooth(0.92, 1.1, t)), 0.25); this._freieHand(1, F.rechts); this._freieHand(0, F.links);
    R.frk = smooth(0.03, 0.2, t) * (1 - smooth(1.1, 1.4, t)); L.frk = smooth(0.03, 0.2, t) * (1 - smooth(1.02, 1.34, t));
    let n = this.nade; if (!n && G.grenades) { n = this.nade = bewegt(new THREE.Mesh(G.grenades.geo.scharf, G.grenades.mat.frag)); n.castShadow = true; this.aim.add(n); }
    if (n) { n.visible = t > 0.2 && t < WURF.los; n.quaternion.copy(R.frei).multiply(NADE_Q); n.position.copy(NADE_O).sub(R.w).applyQuaternion(R.frei).add(R.ziel); }
  }
  /** Wurf beendet oder abgebrochen: Hände zurück an die Waffe */
  _wurfEnde() { this.wurfT = 0; if (this.nade) this.nade.visible = false; for (const A of this.arms) { A.pol = null; A.frk = 0; } if (this._wh) { this._wh = false; for (const i of [0, 1]) this._setHand(this.arms[i], this._form[i]); if (this.bb) this.bb.build(); } }
  _holdGun(dt, ready, spr, bob) {
    const g = this.gun, W = this.weapon; if (!g || !W) return;
    if (g.userData.rohre) { const w = W.spin * dt * 35; for (const m of g.userData.rohre) m.rotation.z -= w; if (G.audio && !this.isPlayer && (W.spin > 0 || this._mot)) { this._mot = W.spin > 0; G.audio.motor(this.name || this, this.pos, W.spin); } }   // drehende Läufe
    const P = this.pose, G6 = this.gp, rl = W.reloading, k = 1 - Math.exp(-dt * (ready > 0.5 ? 13 : 7)), ud = g.userData;
    for (let i = 0; i < 6; i++) { let v = lerp(P.low[i], lerp(P.aim[i], P.ads[i] + (i === 1 ? this.eyeUp : 0), this.adsT), ready); v = lerp(v, P.run[i], spr); if (rl) v = lerp(v, P.load[i], 1 - spr * 0.5); if (dt === 0) G6[i] = v; else G6[i] += (v - G6[i]) * k; }
    this.kick = (this.kick || 0) * Math.exp(-dt * 16); const kk = Math.min(1.6, this.kick), H = this.gunHome;
    g.position.set(H.x + G6[0] + bob * 0.006, H.y + G6[1] - Math.abs(bob) * 0.012, H.z + G6[2] + kk * 0.018); g.rotation.set(G6[3] + kk * 0.03 + bob * 0.015, G6[4] + bob * 0.02, G6[5] + bob * 0.02);
    if (P === POSE.long && this.bl) { const b = this.bl; g.position.x += (0.09 * Math.sin(b) - 0.14 * (1 - Math.cos(b))) * (1 - this.adsT); g.position.z += 0.14 * Math.sin(b) + 0.09 * (1 - Math.cos(b)); }   // Schulterbeuge wandert mit der Brust
    const melee = W.def.melee, hand = this.kit.handL, wt = this.wurfT ? G.time - this.wurfT : -1; for (const A of this.arms) A.frk = 0;
    if (hand && melee) { this._messer(g, spr); this.arms[0].frk = 1; }
    if (hand && this.wurfT) { if (wt >= 0 && wt < WURF.ende) this._wurf(g, wt); else this._wurfEnde(); }
    if (melee && !hand && this.stabT) {   // Figuren ohne Einzelfinger: kurz ausholen, dann Klinge nach vorn-oben stoßen und zurückziehen
      const u = (G.time - this.stabT) / 0.42;
      if (u >= 0 && u < 1) { const back = u < 0.25 ? Math.sin(u / 0.25 * Math.PI / 2) : 0, th = u < 0.25 ? 0 : Math.sin((u - 0.25) / 0.75 * Math.PI) ** 0.7;
        g.position.z += back * 0.08 - th * 0.4; g.position.y += th * 0.23 - back * 0.03; g.position.x -= th * 0.07; g.rotation.x += th * 0.45 - back * 0.2; }
    }
    g.updateMatrix();
    // Reichweite: kommt die Stützhand nicht bis zum Vorderschaft, schiebt sich zuerst die Schulter vor, dann zieht der Soldat die Waffe näher heran
    this.reach = 0; const La = this.arms[0];
    if (La.hw && !melee && !rl && !La.frk) { _t.copy(La.hw).applyMatrix4(g.matrix); _d.subVectors(_t, this.mLSh.position); const L = _d.length(); let over = L - 0.525; if (this.slide) this.slide = 0; if (over > 0) { this.slide = La.form === 'unter' ? Math.min(0.07, over) : 0; over -= this.slide; this.reach = Math.min(0.035, Math.max(0, over)); if (over > this.reach) { g.position.addScaledVector(_d, -(over - this.reach) / L); g.updateMatrix(); } } }
    // linke Hand: beim Nachladen Magazin -> Magazintasche -> Magazin -> Vorderschaft
    for (let i = 0; i < 2; i++) {
      const A = this.arms[i];
      if (i) { _t.copy(A.hw || ud.grip).applyMatrix4(g.matrix); if (A.frk) _t.lerp(A.ziel, A.frk); }
      else {
        if (melee) _t.set(-0.17 + G6[0] * 0.3, -0.24 + G6[1] * 0.5, -0.27 + G6[2] * 0.4);   // Messer: linke Hand frei als Deckung vor der Brust
        else { _t.copy(A.hw || ud.fore); if (this.slide) _t.z += this.slide; _t.applyMatrix4(g.matrix); }   // lange Handschütze fasst der Soldat etwas weiter hinten
        if (rl && !melee) {
          const u = 1 - W.reloadT / (W.reloadTotal || 1), shell = W.shellMode, m = _d.copy(this.magAt).applyMatrix4(g.matrix), pouch = _p.set(-0.1, -0.36, -0.2);
          if (shell) _t.copy(pouch).lerp(m, smooth(0.2, 0.75, u));
          else if (u < 0.2) _t.lerp(m, smooth(0, 0.18, u)); else if (u < 0.5) _t.copy(m).lerp(pouch, smooth(0.22, 0.42, u)); else if (u < 0.78) _t.copy(pouch).lerp(m, smooth(0.5, 0.7, u)); else _t.lerp(m, 1 - smooth(0.8, 1, u));
        }
        if (A.frk) _t.lerp(A.ziel, A.frk);
        if (!this._lh) this._lh = _t.clone(); else if (dt > 0) _t.copy(this._lh.lerp(_t, 1 - Math.exp(-dt * 24))); else this._lh.copy(_t);
      }
      const s = A.s, a = 0.29, b = A.hw ? -HAND_Y : 0.27, sh = _sh.copy((i ? this.mRSh : this.mLSh).position); _d.subVectors(_t, sh); let L = _d.length() || 1; _d.divideScalar(L); if (!i && this.reach) { sh.addScaledVector(_d, this.reach); L -= this.reach; } L = clamp(L, 0.12, (a + b) * 0.998);
      const cA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1); if (A.pol) _p.copy(A.pol); else _p.set(s * (i ? 0.95 : 0.6), -1, 0.25); _p.addScaledVector(_d, -_p.dot(_d)).normalize();
      _el.copy(sh).addScaledVector(_d, a * cA).addScaledVector(_p, a * Math.sqrt(1 - cA * cA)); _t.copy(sh).addScaledVector(_d, L);
      this._armLage(A, sh, _el, _t, _p);
      (i ? this.mREl : this.mLEl).position.copy(_el); (i ? this.mRHa : this.mLHa).position.copy(_t);
      // Hand am Griff ausrichten; löst sie sich (Nachladen, freie Hand), folgt sie locker dem Unterarm
      const free = i ? 0 : melee || !A.hq ? 1 : rl ? 0.65 : 0; A.free = dt === 0 ? free : (A.free ?? free) + (free - (A.free ?? free)) * (1 - Math.exp(-dt * 14));
      if (A.hq) { _hq.copy(A.fore.quaternion).invert().multiply(g.quaternion).multiply(A.hq); A.hand.quaternion.copy(_hq).slerp(REST_HAND[i], A.free); } else A.hand.quaternion.copy(REST_HAND[i]);
      if (A.frk) A.hand.quaternion.slerp(_hq.copy(A.fore.quaternion).invert().multiply(A.frei), A.frk);
    }
  }

  /** Ober- und Unterarm als Scharnier ausrichten (alles im Schulterraum): sh/el/ha = Schulter, Ellbogen, Hand, pol = Richtung, in die der Ellbogen zeigt. Beide Teile drehen sich um dieselbe Achse, der Ärmel verdrillt sich nicht */
  _armLage(A, sh, el, ha, pol) {
    for (const [g, a, b] of [[A.up, sh, el], [A.fore, el, ha]]) { _ay.subVectors(a, b).normalize(); _az.copy(pol).addScaledVector(_ay, -pol.dot(_ay)).normalize(); _ax.crossVectors(_ay, _az); g.position.copy(a); g.quaternion.setFromRotationMatrix(_m.makeBasis(_ax, _ay, _az)); }
  }

  setWeapon(i) {
    if (i < 0 || i >= this.weapons.length || !this.weapons[i]) return;
    if (this.weapon) this.weapon.cancelReload();
    this.wi = i;
    this.attachGun();
    this.drawT = 0.45;
  }

  // ---------------------------------------------------------------- Lebenszyklus
  /** Aufsätze: Spieler aus der Waffenkammer, Bots zufällig und plausibel (nur Hauptwaffe) – sie behalten sie das ganze Gefecht über, sonst entstünden beim Wiedereinstieg immer neue Modelle */
  aufsaetze(id) { if (this.att) return this.att[id]; if (this.isPlayer || id !== this.loadout) return null; const F = this._fest || (this._fest = {}); return F[id] || (F[id] = randomAtt(id)); }
  /** null: im Gefechtsmenü keine Seitenwaffe gewählt; 'keine': Battle Royale, nur das Messer */
  get seitenwaffe() { return this.secondary === 'keine' || (this.secondary === null && !this.isPlayer) ? null : this.secondary || 'pistole'; }
  /** Womit dieser Soldat ins Gefecht geht: [[Waffe, Aufsätze], …] (für das Vorbereiten der Modelle beim Laden) */
  get ausruestung() { const s = this.seitenwaffe, L = []; if (this.loadout) L.push([this.loadout, this.aufsaetze(this.loadout)]); if (s) L.push([s, this.aufsaetze(s)]); else if (!this.isPlayer && !this.zombie && !this.zivil) L.push(['messer', null]); return L; }
  spawn(x, z, yaw) {
    const y = G.world.groundHeight(x, z, Math.max(G.world.heightAt(x, z) + 1.0, G.nav ? G.nav.hoehe(x, z) + 0.4 : -99));   // auf Mauerkronen, Brücken und Decks: oben stehen, nicht darunter
    this.pos.set(x, y + 0.05, z); this.vel.set(0, 0, 0);
    this.yaw = yaw; this.pitch = 0;
    this.alive = true; this.health = 100; this.stance = 'stand'; this.hipH = HIP_H.stand; this.hipV = 0; this.lean = 0; this.leanT = 0; this.cy = yaw; this.bn.neu = true; this.gw = 0; this.ready = 0; this.kick = 0; this.tired = 0;
    this.suppression = 0; this.lastHurt = -99; this.ads = false; this.adsT = 0; this.onGround = true;
    this.armWound = 0; this.legWound = 0; if (this.down && this.down.rag) G.ragdolls.release(this.down.rag); this.down = null; this._restBones(); this.stagger = 0; this.headDep = 0; this.wounds.clear();
    for (const k in this.hr) this.hr[k] = 0;
    const att = (id) => this.aufsaetze(id), sec = this.seitenwaffe;
    this.weapons = [this.loadout ? new Weapon(this.loadout, att(this.loadout)) : null, sec ? new Weapon(sec, att(sec)) : null];
    if (this.isPlayer) this.weapons.push(this.heavy ? new Weapon(this.heavy) : null, new Weapon('messer'));   // Platz 3: Werfer, Platz 4: Messer
    else if (!sec) this.weapons.push(null, new Weapon('messer'));   // Bot ohne Seitenwaffe: Messer auf Platz 4 (ohne Hauptwaffe seine einzige Waffe)
    this.grenades = { frag: this.isPlayer ? 2 : 1, smoke: 1 };
    if (!this.isPlayer && !this.weapons[0] && !this.weapons[1]) this.grenades.frag = 0;   // „nur Messer“: auch keine Handgranate
    this.wi = this.weapons[0] ? 0 : this.weapons[1] ? 1 : 3; this.attachGun(); this.drawT = 0.5; this.healT = 0;
    this.root.visible = !this.isPlayer;
    this.spawnTime = G.time;
    this.animate(0);
  }

  // ---------------------------------------------------------------- Bewegung
  setStance(s) {
    if (s === this.stance) return true;
    const need = HEIGHTS[s];
    if (need > HEIGHTS[this.stance]) {
      const c = G.world.ceilingAt(this.pos.x, this.pos.z, this.pos.y + 0.3);
      if (this.pos.y + need > c) return false;
    }
    this.stance = s;
    return true;
  }

  move(dt, wx, wz, sprint, jump) {
    const st = this.stance;
    const limp = this.legWound > G.time;
    if (this.down) { wx = wz = 0; sprint = jump = false; }   // am Boden oder beim Aufstehen
    if (this.down && this.down.rag) { this._ragMove(); return; }
    this.sprinting = sprint && st === 'stand' && !this.ads && (wx || wz) && !limp;
    let max = st === 'prone' ? 0.8 : st === 'crouch' ? 2.1 : this.sprinting ? 6.4 : 3.9;
    if (this.ads) max *= 0.55;
    max *= this.weapon ? this.weapon.def.moveMul : 1;
    if (this.health < 35) max *= 0.85;
    if (limp) max *= 0.62 + 0.1 * Math.sin(this.gait * Math.PI * 2); // Humpeln im Schritttakt
    if (this.stagger > G.time && !this.isPlayer) max *= 0.4;                // Treffer bringt aus dem Tritt
    if (this.slowT > G.time) max *= this.slowK ?? 0.6;                       // festgehalten (Zombie hat zugepackt)
    const nei = Math.abs(this.bn.hang) > Math.abs(this.steig) ? this.bn.hang : this.steig; if (nei > 0.12 || nei < -0.16) max *= 1 - (nei > 0 ? 0.3 : 0.26) * smooth(0.12, 0.6, Math.abs(nei)) - 0.18 * smooth(0.5, 0.72, Math.abs(nei));   // steile Hänge kosten Tempo, Treppen noch mehr
    const tx = wx * max, tz = wz * max;
    const accel = this.onGround ? (this.isPlayer ? (wx || wz ? 28 : 20) : (wx || wz ? 10 : 9)) : 2.5;   // Bots mit Körpermasse: kein schlagartiges Anlaufen und Wenden
    const acc = this.shoveT > G.time && !this.isPlayer ? accel * 0.3 : accel;   // nach einem Treffer fängt er sich erst nach einem Schritt
    let dvx = tx - this.vel.x, dvz = tz - this.vel.z;
    const dl = Math.hypot(dvx, dvz), lim = acc * dt;
    if (dl > lim) { dvx *= lim / dl; dvz *= lim / dl; }
    this.vel.x += dvx; this.vel.z += dvz;
    if (jump && this.onGround && st === 'stand') { this.vel.y = 3.5; this.onGround = false; G.audio && this.isPlayer && G.audio.step(this, 1.5); }
    this.vel.y -= 9.81 * dt;
    const H = this.height(), bx = this.pos.x, bz = this.pos.z, by = this.pos.y;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    const n = Math.max(1, Math.ceil(sp * dt / 0.12));
    let hit = false;
    for (let i = 0; i < n; i++) {
      this.pos.x += this.vel.x * dt / n; this.pos.z += this.vel.z * dt / n;
      if (G.world.pushOut(this.pos, RADIUS, H, this.onGround ? STEP : 0.25)) hit = true;
    }
    if (hit && dt > 0) { const x = (this.pos.x - bx) / dt, z = (this.pos.z - bz) / dt, l = Math.hypot(x, z), k = l > sp ? sp / l : 1; this.vel.x = x * k; this.vel.z = z * k; }   // Hindernisse bremsen und lenken ab, sie schleudern niemanden weg
    // Kartengrenzen
    const B = G.map.bounds;
    if (this.pos.x < B.minX) { this.pos.x = B.minX; this.vel.x = 0; } if (this.pos.x > B.maxX) { this.pos.x = B.maxX; this.vel.x = 0; }
    if (this.pos.z < B.minZ) { this.pos.z = B.minZ; this.vel.z = 0; } if (this.pos.z > B.maxZ) { this.pos.z = B.maxZ; this.vel.z = 0; }
    // Vertikal
    const ground = G.world.groundHeight(this.pos.x, this.pos.z, this.pos.y + STEP);
    const vyBefore = this.vel.y;
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= ground) {
      if (!this.onGround && vyBefore < -8.5 && G.time - (this.spawnTime || 0) > 2) this.damage((-vyBefore - 8.5) * 14, null, { weapon: 'Sturz' });
      this.pos.y = ground; this.vel.y = 0; this.onGround = true;
    } else if (this.onGround && this.vel.y <= 0 && this.pos.y - ground < 0.42) {
      this.pos.y = ground; this.vel.y = 0;
    } else this.onGround = false;
    if (dt > 0) { const w = Math.hypot(this.pos.x - bx, this.pos.z - bz); this.steig += ((this.onGround && w > 0.3 * dt ? clamp((this.pos.y - by) / w, -3, 3) : 0) - this.steig) * (1 - Math.exp(-dt * 5)); }   // Steigung in Laufrichtung, gemittelt
    if (this.vel.y > 0) {
      const c = G.world.ceilingAt(this.pos.x, this.pos.z, this.pos.y + 0.2);
      if (this.pos.y + H > c) { this.pos.y = c - H; this.vel.y = 0; }
    }
    if (this.pos.y < wasserHoehe(this.pos.x, this.pos.z) - 1.2) this.damage(200, null, { weapon: 'Ertrunken' });
  }

  // ---------------------------------------------------------------- Animation
  /** Körperhaltung pro Bild. Gehen/Laufen: Fußbahnen mit Stand- und Schwungphase (Fuß steht am Boden fest), Beine per Zwei-Gelenk-IK,
   *  Becken federt, kippt und dreht, Oberkörper gleicht aus und lehnt sich in die Beschleunigung; seitwärts und rückwärts dreht die Hüfte mit. */
  animate(dt) {
    const st = this.stance, sp = Math.hypot(this.vel.x, this.vel.z), TAU = Math.PI * 2, damp = (a, b, k) => a + (b - a) * (1 - Math.exp(-k * dt)), D = this.down ? this._downPose(dt) : null, near = G.camera && G.camera.position.distanceToSquared(this.pos) < 45 * 45;
    if (G.camera && !this.isPlayer) { const l = lodFor(G.camera.position.distanceTo(this.pos), G.camera.fov); if (l !== this.lod) { this.lod = l; setLod(this.lodM, l); this.bb.setLod(l); } }
    for (let i = 0, n = Math.max(1, Math.ceil(dt / 0.017)); i < n; i++) {
      this.hipV = (this.hipV || 0) + ((HIP_H[st] - this.hipH) * 95 - (this.hipV || 0) * 18) * dt / n; const v = (st === 'prone' ? (this.hipH > 0.6 ? 1.6 : 0.66) : this.hipH < 0.585 ? 0.62 : 9) * (this.isPlayer ? 1.5 : 1);   // Hinlegen und Aufstehen dauern: erst auf ein Knie, dann der Rest
      this.hipV = clamp(this.hipV, -v, v); this.hipH += this.hipV * dt / n;
    }
    const B = this.brain, alert = this.isPlayer || this.ads || this.suppression > 0.15 || (B && (B.mode === 'combat' || B.target || B.alert)) || G.time - this.lastThreatTime < 4 || G.time - this.lastHurt < 4 || G.time - (this._shot ?? -9) < 3;
    this.ready = damp(this.ready || 0, alert ? 1 : 0, alert ? 13 : 3); this.tired = damp(this.tired || 0, this.sprinting ? 1 : 0, this.sprinting ? 0.35 : 0.12);
    this.lean = lerp(this.lean, st === 'prone' ? 0 : this.leanT, Math.min(1, dt * 9));
    this.adsT = clamp(this.adsT + (this.ads ? dt : -dt) / (this.weapon ? this.weapon.def.adsTime : 0.2), 0, 1);
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; if (D) this.root.rotation.y = D.yaw + angleDiff(D.yaw, this.yaw) * D.turn;
    const prone = clamp((HIP_H.crouch - this.hipH) / (HIP_H.crouch - HIP_H.prone), 0, 1), crouch = clamp((HIP_H.stand - this.hipH) / (HIP_H.stand - HIP_H.crouch), 0, 1) * (1 - prone);
    // --- Trefferfedern
    const h = this.hr, n = Math.max(1, Math.ceil(dt / 0.012)), q = dt / n;
    for (let i = 0; i < n; i++) { h.vx += (-h.x * 190 - h.vx * 17) * q; h.x += h.vx * q; h.vz += (-h.z * 190 - h.vz * 17) * q; h.z += h.vz * q; h.vy += (-h.y * 150 - h.vy * 15) * q; h.y += h.vy * q; h.vn += (-h.n * 260 - h.vn * 18) * q; h.n += h.vn * q; h.vd += (-h.d * 90 - h.vd * 13) * q; h.d += h.vd * q; }
    h.hunchT = Math.max(0, (h.hunchT || 0) - dt * 0.3); h.hunch = damp(h.hunch || 0, h.hunchT, 5); h.x = clamp(h.x, -0.55, 0.55); h.y = clamp(h.y, -0.8, 0.8); h.z = clamp(h.z, -0.5, 0.5);
    if (this.onGround && this._air) { h.vd += clamp(-(this._vy || 0) * 0.45, 0, 2.6); this.fedV = Math.max(this.fedV || 0, clamp(-(this._vy || 0), 0, 5.5) * lerp(1, 0.55, clamp(sp / 3, 0, 1))); }   // Landung: das Becken schwingt durch und federt zurück
    if (this.fedV || this.fed) { for (let i = 0; i < n; i++) { this.fedV += (-(this.fed || 0) * 115 - this.fedV * 14.6) * q; this.fed = (this.fed || 0) + this.fedV * q; } if (Math.abs(this.fed) + Math.abs(this.fedV) < 0.002) this.fed = this.fedV = 0; }
    this._air = !this.onGround; this._vy = this.vel.y;
    // --- Schrittzyklus (gang.js): Gangart mit Spielraum umschalten, damit niemand zwischen Gehen und Laufen hängen bleibt
    const ya = this.root.rotation.y, c = Math.cos(ya), sn = Math.sin(ya), vf = -sn * this.vel.x - c * this.vel.z, vr = c * this.vel.x - sn * this.vel.z, run = clamp((sp - 1.6) / 2.6, 0, 1), spr = this.sprinting && st !== 'prone' ? 1 : 0, limp = this.legWound > G.time ? 1 : 0;
    const bn = this.bn, Gt = this._takt; this.laeuft = !(crouch > 0.5 || limp || prone > 0.3 || (bn.nS && bn.hang < -0.2)) && sp > (this.laeuft ? 1.95 : 2.3); Gt.lauf = damp(Gt.lauf, this.laeuft ? 1 : 0, 10); if (Math.abs(Gt.lauf - 0.5) > 0.496) Gt.lauf = Math.round(Gt.lauf); Gt.spr = smooth(4.4, 6, sp) * Gt.lauf;
    takt(sp, crouch, this.rev ? -bn.hang : bn.hang, this.quer || 0, Gt); const walk = this.onGround && sp > (bn.geht ? 0.2 : 0.32) && !D && prone < 0.12;
    const ang0 = sp > 0.2 ? Math.atan2(vr, vf) : (this._ang || 0); if (walk) this.rev = Math.abs(ang0) > (this.rev ? 1.65 : 1.95);   // rückwärts: derselbe Schritt, zeitlich rückwärts
    const ang = this._ang = ang0, twist = this.rev ? ang - Math.sign(ang) * Math.PI : ang, gw = this.gw = damp(this.gw, walk ? 1 : 0, 11), F = bn.F;
    this.hipYaw = damp(this.hipYaw || 0, -clamp(twist * 0.55, -0.82, 0.82) * gw + clamp((angleDiff(ya, F[0].a) + angleDiff(ya, F[1].a)) / 2, -0.8, 0.8) * (1 - gw), gw < 0.5 ? 14 : 9);
    if (prone > 0.97 || D) bn.neu = true;
    if (prone < 0.97 || dt === 0) {   // Füße setzen
      const o = _bo, sg = this.rev ? -1 : 1, quer = Math.abs(Math.sin(ang + this.hipYaw)), D2 = this._gd; this.quer = damp(this.quer || 0, quer * gw, 12); if (sp > 0.05) { const k = this.rev !== D2.rev || !bn.geht ? 1 : 1 - Math.exp(-dt * 14), tx = this.vel.x / sp * sg, tz = this.vel.z / sp * sg; if (k === 1) { D2.x = tx; D2.z = tz; } else { const a = Math.atan2(D2.x * tz - D2.z * tx, D2.x * tx + D2.z * tz) * k, ca = Math.cos(a), sa = Math.sin(a), x = D2.x; D2.x = x * ca - D2.z * sa; D2.z = x * sa + D2.z * ca; } D2.rev = this.rev; }   // Laufrichtung dreht über den Winkel nach (auch bei einer Kehrtwende um genau 180°)
      o.dt = dt; o.x = this.pos.x; o.y = this.pos.y; o.z = this.pos.z; o.yaw = ya; o.vx = this.vel.x; o.vy = this.vel.y; o.vz = this.vel.z; o.sp = sp; o.dx = D2.x; o.dz = D2.z; o.rev = !!this.rev; o.G = Gt; o.g = this.gait; o.duck = prone > 0.02 ? 1 : crouch; o.quer = quer * gw; o.huefte = ya + this.hipYaw; o.breit = lerp(0.1, 0.065, run); o.heben = (1 - 0.35 * quer - (this.rev ? 0.3 : 0)) * (1 - 0.45 * Gt.ab) * lerp(0.75, 1, clamp(Gt.D / 0.7, 0, 1)); o.luft = !this.onGround; o.hy = this.hipH; o.geht = walk; const lk = limp ? (this.limpSide > 0 ? 1 : 0) : 2; o.hinkt[0] = lk === 0 ? 0.6 : 1; o.hinkt[1] = lk === 1 ? 0.6 : 1; o.wer = this;
      this.gait = bn.schritt(o);
    }
    const g = this.gait, duty = Gt.duty;
    const spine0 = angleDiff(this.yaw, this.cy = this.yaw + clamp(angleDiff(this.yaw, (this.cy ?? this.yaw)) * Math.exp(-dt * (this.ready > 0.5 ? 15 : 6.5)), -0.65, 0.65));   // Brust folgt dem Blick verzögert
    this.accX = damp(this.accX, dt > 0 ? clamp((vf - (this._vf || 0)) / dt, -12, 12) : 0, 6); this._vf = vf;
    const mid = g - duty / 2, limpDip = limp * gw * 0.045 * Math.max(0, Math.cos(TAU * (mid + (this.limpSide > 0 ? 0.5 : 0))));
    const now = G.time + this.id * 7.3, idle = (1 - gw) * (1 - prone), sway = Math.sin(now * 0.47) * 0.6 + Math.sin(now * 0.21 + 2) * 0.4, breath = Math.sin(now * (1.5 + this.tired * 1.6)) * (0.35 + this.tired);
    const rd = this.ready; let hy = this.hipH + crouch * gw * GAIT.crouchLift - (0.012 * rd - 0.02 * (1 - rd) * (1 - crouch)) * (1 - prone) * (1 - gw * 0.8) + wippen(g, Gt) * gw * (1 - prone) * (1 - crouch * 0.5) - (Math.max(0, h.d) * 0.32 + clamp(this.fed || 0, 0, 0.3)) * (1 - prone) - limpDip;
    const bl = this.bl = damp(this.bl ?? 0, (this.weapon ? this.blade || 0 : 0) * lerp(0.45, 1, rd) * (1 - spr * 0.8) * (1 - prone * 0.75) * (D ? 1 - D.w : 1), 9);
    const lead = (0.03 + 0.1 * run + 0.12 * spr) * gw * Math.max(-0.5, Math.cos(ang)) + clamp(this.accX * 0.012, -0.12, 0.14), Cg = Math.cos(TAU * g);
    this.hips.rotation.set(-prone * (Math.PI / 2 - 0.08) - (lead * 0.35 + crouch * gw * 0.17) * (1 - prone), this.hipYaw - bl * 0.35 * (1 - gw) * (1 - prone) - Cg * (0.06 + 0.06 * run) * gw * (1 - prone), (-Math.cos(TAU * mid) * 0.045 * gw + h.z * 0.25 + sway * 0.028 * idle) * (1 - prone));
    if (prone > 0.02) {   // liegend: Rumpf folgt dem Hang, beim Robben windet sich das Becken
      const rob = sp > 0.12 && prone > 0.8 && !D ? 1 : 0; this.rw = damp(this.rw || 0, rob, 7); if (this.rw > 0.01) this.robb = (((this.robb || 0) + dt * (Math.abs(vf) > Math.abs(vr) * 0.5 ? Math.sign(vf) : 1) * sp / 1.05) % 1 + 1) % 1; else this.robb = 0;
      if (near) { const h = (d) => G.world.groundHeight(this.pos.x - sn * d, this.pos.z - c * d, this.pos.y + 0.6); this.hangL = damp(this.hangL || 0, clamp(Math.atan2(h(0.55) - h(-0.75), 1.3), -0.5, 0.5), 7); }
      this.hips.rotation.x += prone * (this.hangL || 0); this.hips.rotation.y += prone * this.rw * Math.sin(TAU * (this.robb || 0)) * 0.1; this.hips.rotation.z += prone * this.rw * Math.cos(TAU * (this.robb || 0)) * 0.07;
    } else this.rw = 0;
    this.hips.position.set(Math.cos(TAU * mid) * -0.018 * gw * (1 - run * 0.5) + sway * 0.022 * idle, hy - Math.abs(sway) * 0.006 * idle, Math.sin(now * 0.33) * 0.008 * idle);
    // --- Becken: ruhige Bahn über dem Boden, aber nie höher, als beide Beine reichen
    if (prone < 0.3) {
      const b0 = bn.yS - this.pos.y; let gr = 9, ha = 9; const ab = 0.09 + 0.3 * Math.min(0.6, Math.abs(bn.hang)) + (F[0].zs || F[1].zs ? 0.12 : 0);   // tiefer geht das Becken den Beinen nicht nach: lieber rutscht einmal ein Fuß, als dass die Figur in die Knie sackt
      if (this.onGround) for (let i = 0; i < 2; i++) {
        const f = F[i], X = f.X - this.pos.x, Z = f.Z - this.pos.z; _v.set(i ? 0.1 : -0.1, -0.02, 0).applyQuaternion(this.hips.quaternion); const lx = c * X - sn * Z - _v.x - this.hips.position.x, lz = sn * X + c * Z - _v.z - this.hips.position.z;
        ha = Math.min(ha, f.Y - bn.yS + Math.sqrt(Math.max(0.05, LANG * LANG - lx * lx - lz * lz)) - _v.y); if (f.reicht < 90) gr = Math.min(gr, f.reicht - bn.yS - _v.y);
      }
      hy = lerp(bn.becken(dt, hy, Math.max(gr, hy - ab), Math.max(ha, hy - ab), 1.5 + 3 * Gt.ab) + b0, hy, smooth(0.05, 0.3, prone));
    }
    // Hocken: das hintere Knie liegt auf dem Boden auf, auch am Hang (Regelung über die Lage aus dem letzten Bild)
    if (near && crouch > 0.9 && gw < 0.3 && this.onGround && F[1].stand) { const kn = this.hb.pts[12]; if (kn && Math.hypot(kn.x - this.pos.x, kn.z - this.pos.z) < 0.6) this.knieAb = clamp((this.knieAb || 0) + (kn.y - G.world.groundHeight(kn.x, kn.z, this.pos.y + 0.42) - 0.095) * Math.min(1, dt * 9), 0, 0.27); }
    else this.knieAb = damp(this.knieAb || 0, 0, 12);
    this.hips.position.y = hy = hy - this.knieAb;
    // --- Oberkörper
    const wT = this.wurfT ? G.time - this.wurfT : -1, sT = this.stabT && this.weapon && this.weapon.def.melee ? G.time - this.stabT : -1, dreh = wT > 0 && wT < WURF.ende ? -0.5 * smooth(0.5, 0.74, wT) * (1 - smooth(0.78, 0.92, wT)) + 0.38 * smooth(0.8, 0.95, wT) * (1 - smooth(1.0, 1.4, wT)) : sT > 0 && sT < 0.62 ? [0.32, 0.4, -0.35][this.stabKind || 0] * smooth(0.06, 0.18, sT) * (1 - smooth(0.24, 0.55, sT)) : 0;   // Schultern gehen bei Wurf und Stich mit
    const lag = spine0 * (1 - prone), sY = -this.hips.rotation.y + Cg * (0.03 + 0.05 * run) * gw + h.y + dreh + lag, sX = -crouch * (0.18 + 0.2 * gw) - lead * 0.8 * (1 - prone) - clamp(this.fed || 0, 0, 0.3) * 1.3 * (1 - prone) - (h.hunch || 0) - breath * 0.008 - (1 - this.ready) * 0.03 * (1 - prone);
    this.spine.rotation.set(sX + h.x, sY, -this.lean * 0.38 - this.hips.rotation.z * 0.8 + h.z);
    this.spine.position.x = this.lean * 0.05;
    const want = clamp(this.pitch, -1.2, 1.2) - spr * 0.12 - Math.abs(h.x) * 0.5 - (h.hunch || 0) * 0.5;
    this.aim.rotation.set(want - this.hips.rotation.x - sX, -lag * this.ready - Cg * 0.03 * gw * this.ready + (spr * Cg * 0.14 + Math.sin(TAU * 2 * g) * 0.012 * run) * gw, this.lean * 0.38 + spr * Math.sin(TAU * g) * 0.07);
    this.aim.position.y = 0.44 - Math.cos(TAU * 2 * mid + 0.6) * 0.012 * run * gw + breath * 0.004;
    const cheek = this.adsT * this.ready * (this.pose === POSE.long ? 1 : this.pose === POSE.rohr ? 0.35 : 0.5);   // im Anschlag geht der Kopf zur Waffe: Wange an den Schaft, Auge hinter das Visier
    this.neck.rotation.set(-cheek * 0.24 + clamp(this.pitch * 0.6, -0.8, 0.8) - this.hips.rotation.x * 0.9 - sX * 0.9 + h.n + this._look(dt, alert, gw).y * 1, -h.y * 0.6 - dreh * 0.8 - lag - Cg * 0.03 * gw + this.lk.x, -this.spine.rotation.z * 0.5 - cheek * 0.24);
    // Brust eindrehen; Waffe und Kopf bleiben auf das Ziel gerichtet, die Schultern gehen mit der Brust
    _qb1.copy(this.spine.quaternion); this.spine.rotation.y -= bl; _qb2.copy(this.spine.quaternion).invert().multiply(_qb1); this.aim.quaternion.premultiply(_qb2); this.neck.quaternion.premultiply(_qb2);
    { const cb = Math.cos(bl), sb = Math.sin(bl); this.mLSh.position.set(-0.205 * cb - 0.02 * sb, 0, 0.02 * cb - 0.205 * sb); this.mRSh.position.set(0.205 * cb - 0.02 * sb, 0, 0.02 * cb + 0.205 * sb); }
    if (near || this.lod < 2 || (G.frame + this.id) % 3 === 0 || dt === 0) this._holdGun(dt, Math.max(this.ready, smooth(0.3, 0.9, prone)), spr, Math.sin(TAU * g) * gw * (0.4 + run * 0.6 + spr * 0.6));
    // --- Sturz und Aufstehen überlagern
    const w = D ? D.w : 0;
    if (D) {
      const H = this.hips; H.position.y = lerp(hy, D.hy, w); H.position.x = lerp(H.position.x, D.px * D.s, w); H.position.z = D.pz * w;
      H.rotation.set(lerp(H.rotation.x, D.hx, w), lerp(H.rotation.y, D.hw * D.s, w), lerp(H.rotation.z, D.hz * D.s, w));
      this.spine.rotation.x = lerp(this.spine.rotation.x, D.sx + h.x, w); this.spine.rotation.y = lerp(this.spine.rotation.y, -D.hw * D.s * 0.35 + h.y, w); this.spine.rotation.z = lerp(this.spine.rotation.z, h.z - D.hz * D.s * 0.3, w);
      this.neck.rotation.x = lerp(this.neck.rotation.x, clamp(-D.hx * 0.62 - D.sx, -0.7, 0.95) + h.n, w); this.neck.rotation.y = lerp(this.neck.rotation.y, 0, w);
      this.aim.rotation.x = lerp(this.aim.rotation.x, clamp(want - D.hx - D.sx, -0.6, 1.5) - D.drop, w); this.aim.rotation.y *= 1 - w;
    }
    if (this.gun && this.gun.userData.zweibein) this.gun.userData.zweibein(prone > 0.7);   // liegt der Soldat, steht das Zweibein
    // --- Beine
    this.hips.updateMatrix(); _q.copy(this.hips.quaternion).invert();
    for (let i = 0; i < 2; i++) {
      const L = this.legs[i], s = L.s, f = F[i];
      const lie = prone > 0 ? (i ? smooth(0.04, 0.74, prone) : smooth(0.22, 0.97, prone)) : 0, ri = angleDiff(ya, f.a), kn = this.hips.rotation.y * (1 - prone) + 0.5 * angleDiff(this.hips.rotation.y * (1 - prone), ri) - s * 0.05;   // lie: Bein liegt hinten (erst das rechte, dann das linke)
      if (lie <= 0) {
        const zi = (X, Y, Z, p) => { X -= this.pos.x; Z -= this.pos.z; return beinStellen(L, this.hips, _q, c * X - sn * Z, Y - this.pos.y, sn * X + c * Z, p, ri, f.nq, kn); };
        const mehr = zi(f.X, f.Y, f.Z, f.neig); if (mehr > 0.01 && f.stand) { const r = bn.ferseHoch(f, mehr); zi(r.x, r.y, r.z, f.neig - mehr); L.foot.userData.zehe = Math.min(bn.zehen, Math.max(0, mehr - f.p)); } else L.foot.userData.zehe = f.zehe;
      } else {   // liegend: Beine flach auf dem Boden, beim Robben zieht das Knie zur Seite und schiebt dann ab
        const X = f.X - this.pos.x, Z = f.Z - this.pos.z, ph = ((this.robb || 0) + i * 0.5) % 1, u = (this.rw || 0) * (ph < 0.42 ? smooth(0, 0.42, ph) : 1 - smooth(0.42, 1, ph)), lx = s * (0.17 + 0.22 * u), lz = 0.865 - 0.42 * u, gy = near ? clamp(G.world.groundHeight(this.pos.x + c * lx + sn * lz, this.pos.z - sn * lx + c * lz, this.pos.y + 0.5) - this.pos.y, -0.4, 0.4) : 0, hub = Math.sin(Math.PI * lie) * (i ? 0.03 : 0.07);
        _pol.set(lerp(-Math.sin(kn), s * (0.22 + u * 1.6), lie), lerp(0.12, -1 + u * 0.8, lie), lerp(-Math.cos(kn), -0.25, lie));
        beinStellen(L, this.hips, _q, lerp(c * X - sn * Z, lx, lie), lerp(f.Y - this.pos.y, 0.092 + gy, lie) + hub, lerp(sn * X + c * Z, lz, lie), lerp(f.neig, -1.45, lie), ri * (1 - lie), 0, kn, _pol);
        const k = smooth(0.45, 1, lie); L.foot.rotation.set(lerp(L.foot.rotation.x, -0.98, k), lerp(L.foot.rotation.y, 0, k), lerp(L.foot.rotation.z, s * 0.22, k)); L.foot.userData.zehe = f.zehe * (1 - lie);
      }
      if (w > 0) { const K = (s > 0) === (D.s > 0) ? D.hurt : D.good; L.thigh.rotation.x = lerp(L.thigh.rotation.x, K[0], w); L.thigh.rotation.z = lerp(L.thigh.rotation.z, K[2] * s, w); L.knee.rotation.x = lerp(L.knee.rotation.x, K[1], w); L.foot.rotation.x = lerp(L.foot.rotation.x, K[3], w); }
    }
    if (w > 0) {   // Knie und Füße nicht in den Boden drücken: Becken anheben, bis alles aufliegt
      let up = 0; const H = this.hips;
      for (const L of this.legs) {
        _w.set(0, -0.45, 0).applyQuaternion(L.thigh.quaternion); _v.set(L.s * 0.1, -0.02, 0).add(_w); up = Math.max(up, 0.075 - H.position.y - _w.copy(_v).applyQuaternion(H.quaternion).y);
        _w.set(0, -0.44, 0).applyQuaternion(L.knee.quaternion).applyQuaternion(L.thigh.quaternion).add(_v); up = Math.max(up, 0.062 - H.position.y - _w.applyQuaternion(H.quaternion).y);
      }
      H.position.y += Math.min(0.25, up) * w;
    }
    if (D) this._ragBlend(D);
    if (this.flug) this._flugPose(this.flug);
  }

  /** Haltung am Fallschirm (F.fall = 1: freier Fall auf dem Bauch, 0: aufrecht im Gurt mit den Händen an den Steuergriffen; F.land: Beine zum Aufsetzen vor) */
  _flugPose(F) {
    const f = F.fall, H = this.hips, l = F.land, t = G.time + this.id * 3.1, f2 = f * Math.sin(t * 9) * 0.02;
    this.root.rotation.set(0, this.yaw, 0); this.root.position.copy(this.pos); this.root.rotation.z = F.roll;
    H.position.set(0, lerp(HIP_H.stand, 1.15, f), lerp(0.02, 0, f)); H.rotation.set(-1.32 * f + (1 - f) * (F.nick * 0.7 + 0.06), 0, f2);
    this.spine.rotation.set(lerp(-0.06 - F.nick * 0.2, 0.3, f), 0, -f2); this.spine.position.x = 0; this.neck.rotation.set(lerp(-0.34 + l * 0.05, 0.62, f), 0, 0); this.aim.rotation.set(0, 0, 0); this.aim.position.y = 0.44; this.aim.quaternion.identity();
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, w = Math.sin(t * 7 + i * 2) * 0.05 * f, L = this.legs[i], a = (i ? 0.10 : -0.04) * (1 - l);
      L.thigh.rotation.set(lerp(lerp(0.34, 0.62, l) + a + F.bein * 0.9, -0.16 + w, f), 0, s * lerp(0.06, 0.24, f)); L.knee.rotation.x = -lerp(lerp(0.52, 0.72, l) + a * 0.8 + Math.max(0, F.bein) * 0.5, 0.95 + w, f); L.foot.rotation.set(lerp(lerp(-0.42, 0.1, l), -0.95, f), 0, 0);
      const A = this.arms[i], sh = _sh.set(s * 0.205, 0.02, 0.02), br = l * 0.34;
      _t.set(s * lerp(0.27, 0.56, f), lerp(0.40 - br, 0.24 + w, f), lerp(-0.16 - br * 0.3, -0.02, f)); if (i) this.mRSh.position.copy(sh); else this.mLSh.position.copy(sh);
      _d.subVectors(_t, sh); let R = _d.length(); _d.divideScalar(R); const u = 0.29, b = 0.27; R = Math.min(R, (u + b) * 0.995); const cA = clamp((u * u + R * R - b * b) / (2 * u * R), -1, 1);
      _p.set(s * lerp(0.9, 1, f), lerp(-0.7, -0.9, f), lerp(-0.45, 0.15, f)); _p.addScaledVector(_d, -_p.dot(_d)).normalize(); _el.copy(sh).addScaledVector(_d, u * cA).addScaledVector(_p, u * Math.sqrt(1 - cA * cA)); _t.copy(sh).addScaledVector(_d, R);
      this._armLage(A, sh, _el, _t, _p); (i ? this.mREl : this.mLEl).position.copy(_el); (i ? this.mRHa : this.mLHa).position.copy(_t); A.hand.quaternion.copy(REST_HAND[i]);
    }
    this.gw = 0; this.bn.neu = true;
  }

  /** Ein Fuß setzt auf (Gt = Schrittgrößen, null beim Umsetzen im Stehen): Schritte der anderen sind zu hören */
  _auftritt(i, Gt) { if (this.isPlayer || !G.audio) return; G.audio.step(this, !Gt ? 0.25 : this.sprinting ? 1.15 : this.stance === 'crouch' ? 0.35 : 0.5 + 0.35 * Gt.lauf); }
  /** Umsehen: ohne Feindkontakt wandert der Blick in unregelmäßigen Abständen */
  _look(dt, alert, gw) {
    const l = this.lk || (this.lk = { x: 0, y: 0, tx: 0, ty: 0, t: 0 }); l.t -= dt;
    if (alert || this.sprinting) { l.tx = l.ty = 0; l.t = Math.min(l.t, 0.6); } else if (l.t <= 0) { const on = Math.random() < 0.7; l.tx = on ? rand(-0.85, 0.85) * (1 - gw * 0.45) : 0; l.ty = on ? rand(-0.12, 0.1) : 0; l.t = rand(0.9, 3.2); }
    const k = 1 - Math.exp(-dt * (alert ? 12 : 4.5)); l.x += (l.tx - l.x) * k; l.y += (l.ty - l.y) * k; return l;
  }

  /** Sturz nach Beintreffer, Teil 1: Physik. Ein unsichtbarer Ragdoll startet mit Haltung und Schwung des Soldaten und führt sein Skelett –
   *  wer rennt, stolpert und rutscht weiter, wer steht, sackt über dem getroffenen Bein zusammen; Hang, Treppe und Wände wirken mit. */
  _fall(s, point, dir, W) {
    if (this.down && this.down.rag) G.ragdolls.release(this.down.rag);
    this.updateHitboxes(); const v = this.vel.clone(); v.y = Math.min(0, v.y);
    this._hin(G.ragdolls.live(this.hb.pts, v, this.kit, this, { point, dir, W, s }), s, rand(1.5, 2.9));
  }
  _hin(rag, s, up) {
    const g = this.gun, f = this.arms[1].fore; f.updateMatrix(); if (g) { g.updateMatrix(); this.gunRel = f.matrix.clone().invert().multiply(g.matrix); }
    this.down = { t: 0, s, up, rag, yaw: this.yaw, b: 0 }; this.bn.neu = true; this.ready = 0;
  }
  /** Druckwelle eines großen Behälters: reißt von den Beinen. (x, y, z) = Zentrum, k = Stärke 0 … 1 */
  umwerfen(x, y, z, k) {
    if (!this.alive) return; if (this.isPlayer) { if (this.player && this.player.sturzen) this.player.sturzen(x, z, k); return; }
    const dx = this.pos.x - x, dz = this.pos.z - z, l = Math.hypot(dx, dz) || 1, v = 2.4 + 6.2 * k, up = 1.3 + 2.6 * k, d = this.down; this.suppression = 1;
    if (d && d.rag) { for (let i = 0; i < d.rag.p.length; i++) d.rag.vel(i, dx / l * v * 0.7, up * 0.5, dz / l * v * 0.7); d.rag.sleep = false; d.up = d.t + 1.6; return; }
    this.updateHitboxes(); const rag = G.ragdolls.druck(this.hb.pts, this.vel, this.kit, this, dx / l, dz / l, v * (this.stance === 'prone' ? 0.35 : 1), up * (this.stance === 'prone' ? 0.3 : 1));
    this._hin(rag, Math.random() < 0.5 ? -1 : 1, rand(1.7, 2.6) + k * 1.4);
  }
  _ragMove() {
    const P = this.down.rag.p[2], o = this.down.rag.o[2]; this.vel.set((P.x - o.x) * 90, 0, (P.z - o.z) * 90);
    this.pos.x = P.x; this.pos.z = P.z; this.pos.y = G.world.groundHeight(P.x, P.z, P.y + 0.35); this.onGround = true; this._air = false;
  }
  /** Lage der Ragdoll-Baugruppen in die Gruppen des Soldaten umrechnen (lokal zur jeweiligen Elterngruppe) */
  _ragCapture(rag) {
    this.root.position.copy(this.pos); this.aim.position.set(0, 0.44, 0); this.aim.rotation.set(0, 0, 0);
    this.root.updateMatrixWorld(false); this.root.updateWorldMatrix(true, false);
    for (const b of this.bones) {
      const part = rag.parts[b.n], par = b.g.parent; par.updateWorldMatrix(true, false); _m.copy(par.matrixWorld).invert();
      b.p.copy(part.position).applyMatrix4(_m); b.q.setFromRotationMatrix(par.matrixWorld).invert().multiply(part.quaternion);
      b.g.position.copy(b.p); b.g.quaternion.copy(b.q); b.g.updateMatrix(); b.g.updateMatrixWorld(true);
    }
  }
  _restBones() { for (const b of this.bones) if (b.n !== 'hips' && !/^(arm|fore)/.test(b.n)) b.g.position.copy(b.rest); }
  _ragHands() {
    for (const [A, el, ha] of [[this.arms[0], this.mLEl, this.mLHa], [this.arms[1], this.mREl, this.mRHa]]) { el.position.copy(A.fore.position); ha.position.copy(DOWN).multiplyScalar(0.27).applyQuaternion(A.fore.quaternion).add(A.fore.position); }
  }
  _ragBlend(D) {
    const d = this.down; if (!d) return;
    if (d.rag) {
      this.root.rotation.y = d.yaw; this._ragCapture(d.rag); this._ragHands();
      if (this.gun && this.gunRel) { this.arms[1].fore.updateMatrix(); _m.copy(this.arms[1].fore.matrix).multiply(this.gunRel).decompose(this.gun.position, this.gun.quaternion, _p); }
      return;
    }
    const e = smooth(0, 1, d.b); if (e >= 1) { if (!d.rest) { d.rest = true; this._restBones(); } return; }
    for (const b of this.bones) { b.g.quaternion.copy(_q.copy(b.q).slerp(b.g.quaternion, e)); b.g.position.lerpVectors(b.p, /^(hips|arm|fore)/.test(b.n) ? b.g.position : b.rest, e); }
    if (this.hips.position.y < 0.15) this.hips.position.y = 0.15; this._ragHands();
    if (this.gun && this.gunRel) { this.arms[1].fore.updateMatrix(); _m.copy(this.arms[1].fore.matrix).multiply(this.gunRel).decompose(_t, _q, _p); this.gun.position.lerp(_t, 1 - e); this.gun.quaternion.slerp(_q, 1 - e); }
  }
  /** Teil 2: Aufstehen. Die Ragdoll-Lage geht weich in die Schlüsselposen über (dreht sich dabei auf den Bauch, stützt sich hoch) */
  _downPose(dt) {
    const d = this.down; d.t += dt; this.limpSide = d.s;
    if (d.rag) {
      const calm = Math.hypot(this.vel.x, this.vel.z) < 0.4;
      if (d.t < d.up || (!calm && d.t < d.up + 2)) return { w: 0, s: d.s, yaw: d.yaw, turn: 0, hy: 0.2, hx: 0, hw: 0, hz: 0, px: 0, pz: 0, sx: 0, drop: 0, hurt: [0, 0, 0, 0], good: [0, 0, 0, 0] };
      const P = d.rag.p, dx = P[1].x - P[2].x, dz = P[1].z - P[2].z; this._ragMove(); this.vel.set(0, 0, 0);
      if (Math.hypot(dx, dz) > 0.12) d.yaw = Math.atan2(-dx, -dz);
      this.root.position.copy(this.pos); this.root.rotation.y = d.yaw; this._ragCapture(d.rag); G.ragdolls.release(d.rag); d.rag = null; d.t = d.up - 0.45; d.b = 0;
    }
    d.b = Math.min(1, d.b + dt / 0.85);
    const K = DOWN_KEYS(d.up); if (d.t >= K[K.length - 1].t) { this.down = null; this.cy = this.yaw; return null; }
    let i = 0; while (i < K.length - 2 && d.t > K[i + 1].t) i++;
    const a = K[i], b = K[i + 1], u = clamp((d.t - a.t) / (b.t - a.t), 0, 1), e = u * u * (3 - 2 * u), o = { s: d.s, yaw: d.yaw, turn: smooth(d.up + 0.7, d.up + 1.7, d.t) };
    for (const k of ['w', 'hy', 'hx', 'hw', 'hz', 'px', 'pz', 'sx', 'drop']) o[k] = lerp(a[k], b[k], e);
    o.hurt = a.hurt.map((v, j) => lerp(v, b.hurt[j], e)); o.good = a.good.map((v, j) => lerp(v, b.good[j], e));
    return o;
  }

  /** Weltpositionen der Trefferzonen aktualisieren (nach animate) */
  updateHitboxes() {
    this.root.updateMatrixWorld(true);
    const P = this.hb.pts;
    for (let i = 0; i < this.markers.length; i++) { if (!P[i]) P[i] = new THREE.Vector3(); this.markers[i].getWorldPosition(P[i]); }
    if (this.gun) this.gun.userData.muzzle.getWorldPosition(this.muzzleWorld);
    if (this.wounds.active) this.wounds.update(G.dt || 0.016);
  }

  raycast(ox, oy, oz, dx, dy, dz, maxT) {
    const P = this.hb.pts; if (!P.length) return null;
    let best = maxT, zone = null, t;
    t = raySphere(ox, oy, oz, dx, dy, dz, P[0].x, P[0].y, P[0].z, 0.15); if (t >= 0 && t < best) { best = t; zone = 'head'; }
    t = rayCapsule(ox, oy, oz, dx, dy, dz, P[2].x, P[2].y, P[2].z, P[1].x, P[1].y, P[1].z, 0.2); if (t >= 0 && t < best) { best = t; zone = 'torso'; }
    const caps = [[3, 7, 0.07, 'arm'], [4, 8, 0.07, 'arm'], [9, 11, 0.09, 'leg'], [11, 13, 0.08, 'leg'], [10, 12, 0.09, 'leg'], [12, 14, 0.08, 'leg']];
    for (const [a, b, r, z] of caps) {
      t = rayCapsule(ox, oy, oz, dx, dy, dz, P[a].x, P[a].y, P[a].z, P[b].x, P[b].y, P[b].z, r);
      if (t >= 0 && t < best) { best = t; zone = z; }
    }
    return zone ? { t: best, zone } : null;
  }

  // ---------------------------------------------------------------- Kampf
  muzzlePos() { return this.muzzleWorld; }
  aimDir(out = _aim) { return out.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)); }

  spreadMrad(w) {
    const d = w.def;
    let s = lerp(d.hip, 0.8, this.adsT);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    s += sp * (this.adsT > 0.5 ? 0.35 : 1.5);   // im Gehen über Kimme und Korn nur wenig ungenauer
    if (!this.onGround) s += 25;
    if (this.stance === 'crouch') s *= 0.8; else if (this.stance === 'prone') s *= 0.6;
    s += w.bloom * (this.stance === 'prone' ? 0.4 : 0.8);
    s += this.suppression * 6;
    if (this.armWound > G.time) s = s * 1.6 + 4;
    if (this.down) s = s * 1.5 + 14;
    return s;
  }

  /** Hülse aus dem Auswurffenster der Waffe in der Hand (Modell und Auswurf je Kaliber/Waffe wie in der Ego-Ansicht); weit weg: nichts */
  ejectCasing(def) {
    const g = this.gun, cp = G.camera.position;
    if (!g || (this.pos.x - cp.x) ** 2 + (this.pos.z - cp.z) ** 2 > 45 * 45) return;
    g.updateWorldMatrix(true, false); g.getWorldQuaternion(_q);
    const ep = g.userData.ejectPort, p = ep ? g.localToWorld(_w.copy(ep)) : _w.copy(this.muzzleWorld).addScaledVector(this.aimDir(_w2), -0.45);
    const vel = new THREE.Vector3(), quat = new THREE.Quaternion(), ang = new THREE.Vector3();
    ejectState(def.auswurf || def.model, _q, vel, quat, ang); vel.add(this.vel);
    G.effects.casing(p.clone(), vel, def.ammo, quat, ang);
  }

  /** Geschosstreffer. Gibt das Wundprofil zurück (Restenergie für den Durchschuss) */
  onBulletHit(b, E, zone, x, y, z, dx, dy, dz) {
    let dmg = b.dmg ?? DMG_K * Math.sqrt(E) * ZONE_MULT[zone];   // b.dmg: fester Schaden (Messer)
    if (zone === 'head' && E > 60 && !b.frag && b.dmg == null) dmg = 999; // Kopftreffer mit relevanter Energie: sofort tödlich (Splitter nicht)
    if ((zone === 'arm' || zone === 'leg') && E > 9000 && !b.frag) dmg = Math.max(dmg, 130); // 12,7 mm reißt Glieder ab: tödliche Verletzung
    if (zone === 'torso' && b.ammo.torsoKill && E > 900 && !b.frag && !(b.ammo.slug && this.isPlayer)) dmg = 999;   // (Slugs der Gegner töten den Spieler nicht auf einen Schlag)
    // .50 AE in den Oberkörper: ein Treffer genügt (nach Durchschuss durch Deckung mit wenig Restenergie nicht)
    const atk = b.owner && b.owner.ref ? b.owner.ref : b.owner, W = woundProfile(b.ammo, E, b.vel.length(), zone), p = W.p;
    const point = new THREE.Vector3(x, y, z), dir = new THREE.Vector3(dx, dy, dz);
    // Schutzphase oder eigenes Team: kein Schaden, also auch kein Blut
    const safe = (G.match && G.match.safeUntil > G.time) || (atk && atk !== this && atk.team === this.team && !(G.match && G.match.friendlyFire));
    if (G.audio) G.audio.fleshHit(x, y, z, b.owner && b.owner.isPlayer);
    if (safe) { G.effects.puff(x, y, z, 0x7d7565, 0.05, 1, 0.2, 0.4, 0.02); return W; }
    this.damage(dmg, atk, { weapon: b.weapon, zone, E, W, point, ix: dx * p, iy: dy * p, iz: dz * p, dir });
    if (this.alive) { // (tödliche Treffer stellt der Ragdoll dar)
      this._hitWound(zone, point, dir, W);
      this._hitReact(zone, point, dir, W);
    }
    // Verwundungen (Waffe fällt aus der Hand, Hinfallen, Humpeln) nur bei NPCs – der Spieler behält Waffe und Beweglichkeit
    if (this.alive && E > 200 && !this.isPlayer) {
      if (zone === 'arm') this.woundArm(dx, dz);
      else if (zone === 'leg') { this.legWound = G.time + 25; this.knockDown(point, W, dir); }
    }
    if (b.owner && b.owner.isPlayer && G.hud) G.hud.hitmarker(!this.alive, zone === 'head');
    return W;
  }

  /** Wunde am lebenden Soldaten: Einschuss, Ausschuss, Blutspritzer, Nachbluten */
  _hitWound(zone, point, dir, W) {
    const F = this.wounds.frames, P = this.hb.pts, near = !this.isPlayer && G.camera && G.camera.position.distanceTo(point) < 130;
    const left = zone === 'leg' ? point.distanceTo(P[11]) < point.distanceTo(P[12]) : false, names = zone === 'head' ? ['head'] : zone === 'arm' ? (Math.min(point.distanceTo(P[5]), point.distanceTo(P[7]), point.distanceTo(P[3])) < Math.min(point.distanceTo(P[6]), point.distanceTo(P[8]), point.distanceTo(P[4])) ? ['armL', 'foreL'] : ['armR', 'foreR']) : zone === 'leg' ? (left ? ['thighL', 'shinL', 'footL'] : ['thighR', 'shinR', 'footR']) : ['chest', 'hips'];
    const tr = near ? this.wounds.trace(names.map((n) => F.get(n).obj), point, dir) : null, entry = tr ? tr.entry : point, exit = W.through ? (tr && tr.exit ? tr.exit : point.clone().addScaledVector(dir, zone === 'torso' ? 0.25 : 0.12)) : null;
    G.effects.gore.hit(entry, exit, dir, W);
    if (!tr) return;
    // Einschuss: kleines Loch, Fleck breitet sich langsam aus (Zeitkonstante 6 s); Ausschuss: größer, blutet stärker, Spritzer drumherum
    const fr = (o) => [...F.values()].find((f) => f.obj === o), soak = W.vSoak, gear = (k) => k === 'gear' || k === 'helm';
    this.wounds.add(fr(tr.inObj), entry, { r: W.vIn, soak, run: W.vRun, ring: 1.35, rate: 3.5 });
    if (exit && tr.exit) this.wounds.add(fr(tr.outObj), tr.exit, { r: Math.max(0.005, W.rOut), soak: soak * 1.8, run: W.vRun * 1.6, open: W.rOut > 0.0125, exit: true, gear: gear(tr.outKind), dir, ring: 1.5, rate: 2.5 });
    { const g = tr.inObj; G.effects.gore.bleed(g, g.worldToLocal(entry.clone()), dir.clone().negate().transformDirection(g.matrixWorld.clone().invert()), (zone === 'torso' && W.dep < 500 ? 0.07 : 0.12) + W.dep / 4000, rand(1.5, 3), 1.8); }   // jede Wunde blutet sichtbar nach
  }

  /** Zucken: der Körper wird an der getroffenen Stelle weggestoßen – Schulter dreht, Rumpf krümmt sich, Bein knickt ein */
  _hitReact(zone, point, dir, W) {
    const h = this.hr, c = Math.cos(this.yaw), sn = Math.sin(this.yaw), f = -sn * dir.x - c * dir.z, r = c * dir.x - sn * dir.z, off = c * (point.x - this.pos.x) - sn * (point.z - this.pos.z);   // vorwärts/rechts relativ zur Blickrichtung
    const k = Math.min(11, 2.4 + Math.sqrt(W.dep) * 0.21) * (zone === 'head' ? 1.2 : zone === 'leg' ? 0.35 : zone === 'arm' ? 0.6 : 1);
    h.vx -= f * k; h.vz -= r * k * 0.8; h.vy += off * f * k * 11; h.vn -= f * k * 0.7;
    h.vd += zone === 'leg' ? 2.2 : zone === 'torso' ? 0.5 + k * 0.12 : 0.2;
    if (zone === 'torso') h.hunchT = Math.min(0.5, (h.hunchT || 0) + 0.16 + W.dep / 5000);   // krümmt sich danach nach vorn
    // Schusswucht: ein Schritt nach hinten (je nach Kaliber), die Füße rutschen kurz nach – der Spieler selbst wird nie weggestoßen
    if (!this.isPlayer) { const hl = Math.hypot(dir.x, dir.z) || 1, sv = Math.min(1.7, 0.3 + 0.05 * W.p + 0.3 * Math.sqrt(W.dep / 1000)) * (zone === 'leg' ? 0.5 : zone === 'arm' ? 0.6 : 1);
      this.stagger = G.time + 0.25 + Math.min(0.35, W.dep / 3000); this.vel.x += dir.x / hl * sv; this.vel.z += dir.z / hl * sv; this.shoveT = G.time + 0.28 + sv * 0.12; }
  }

  /** Beintreffer: Das Bein gibt nach. Leichte Treffer: Einknicken und Straucheln; schwere oder im Lauf: Sturz (_fall), liegen bleiben, wieder hochkämpfen */
  knockDown(point, W, dir) {
    const P = this.hb.pts, s = point.distanceTo(P[11]) + point.distanceTo(P[9]) < point.distanceTo(P[12]) + point.distanceTo(P[10]) ? -1 : 1, d = this.down;
    if (d && d.rag) { let k = 2, bd = 9; for (let i = 0; i < 19; i++) { const e = d.rag.p[i].distanceToSquared(point); if (e < bd) { bd = e; k = i; } } d.rag.impulse(k, dir.x * W.p * 1.6, dir.y * W.p, dir.z * W.p * 1.6); d.up = Math.min(d.up + 0.8, d.t + 3); return; }
    if (this.stance === 'prone') return; this.limpSide = s;
    const run = Math.hypot(this.vel.x, this.vel.z);
    if (d || Math.random() < 0.35 + W.dep / 700 + run * 0.06) { this._fall(s, point, dir, W); return; }
    const h = this.hr; h.vd += 7.5; h.vx -= 2.6 + run * 0.35; h.vz -= s * 2.4; h.vn -= 1.5; this.stagger = G.time + 0.75;   // strauchelt, fängt sich
  }
  /** kann gerade nicht schießen oder nachladen (am Boden, beim Aufstehen) */
  get helpless() { return !!this.down; }

  /** Verbandskasten anlegen (3 s, +45 Leben, wird durch Treffer abgebrochen) */
  useMedkit() {
    if (this.medkits <= 0 || this.health >= 100 || this.healT > 0) return false;
    this.medkits--; this.healT = 3;
    return true;
  }

  /** Armtreffer: Waffe fällt aus der Hand (die letzte Waffe wird festgehalten) */
  woundArm(dx = 0, dz = 0) {
    if (this.isPlayer) return;
    this.armWound = G.time + 25;
    if (this.dropCurrentWeapon(dx, dz) && this.isPlayer && G.hud) G.hud.notify(`Am Arm getroffen – Waffe fallen gelassen! [${Input.label('use')}] aufheben`, 'bad');
  }

  dropCurrentWeapon(dx = 0, dz = 0) {
    const other = 1 - this.wi;
    if (!this.weapons[other] || !G.pickups) return false;
    const w = this.weapons[this.wi];
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion();
    if (this.gun && !this.isPlayer) { this.gun.getWorldPosition(pos); this.gun.getWorldQuaternion(quat); }
    else { this.eyePos(pos); pos.y -= 0.35; pos.addScaledVector(this.aimDir(new THREE.Vector3()), 0.4); quat.setFromEuler(new THREE.Euler(0, this.yaw, 0)); }
    G.pickups.drop(w, pos, new THREE.Vector3(this.vel.x + dx * 1.2, 0.8, this.vel.z + dz * 1.2), quat);
    this.weapons[this.wi] = null;
    this.setWeapon(other);
    if (this.isPlayer && this.player) this.player.buildViewModel();
    return true;
  }

  damage(amount, attacker, info = {}) {
    if (!this.alive) return;
    if (G.match && G.match.safeUntil > G.time && info.weapon !== 'Ertrunken') return;   // Battle Royale: Schutzphase nach dem Aufwachen
    if (attacker && attacker !== this && attacker.team === this.team && !(G.match && G.match.friendlyFire)) return;
    if (this.armor > 0 && amount < 500 && (info.zone === 'torso' || info.weapon === 'Handgranate' || info.explosive)) { const a = Math.min(this.armor, amount * 0.55); this.armor -= a; amount -= a; }
    if (this.freund) amount *= 0.45;   // Kampagne: der begleitete Trupp hält mehr aus, der Spieler soll ihn retten können
    this.health -= amount;
    this.lastHurt = G.time; this.healT = 0;
    if (attacker && attacker !== this) { this.lastThreat = attacker; this.lastThreatTime = G.time; }
    if (this.isPlayer && G.hud) G.hud.damaged(attacker, amount, info);
    if (this.brain) this.brain.onDamaged(attacker, info);
    if (this.health <= 0) this.die(attacker, info);
  }

  die(attacker, info) {
    this.alive = false; this.health = 0; this.deaths++;
    if (this.wurfT) { const t = G.time - this.wurfT; if (this.brain && this.brain.wurf && t > WURF.ring && t < WURF.los && G.grenades) G.grenades.throw(this, this.eyePos().add(_w.set(0, -0.25, 0)), new THREE.Vector3(rand(-0.6, 0.6), 0.3, rand(-0.6, 0.6)).add(this.vel), 'frag'); this._wurfEnde(); }   // Ring schon gezogen: die scharfe Granate fällt ihm aus der Hand
    if (this.brain) this.brain.wurf = null;
    this.updateHitboxes();
    const pts = this.hb.pts.map((v) => v.clone());
    // Waffe fällt als aufhebbares Objekt zu Boden
    if (this.gun && G.pickups && this.weapon && !this.weapon.def.melee) {
      const pos = new THREE.Vector3(), quat = new THREE.Quaternion();
      this.gun.getWorldPosition(pos); this.gun.getWorldQuaternion(quat);
      G.pickups.drop(this.weapon, pos, new THREE.Vector3(this.vel.x + rand(-0.6, 0.6), 0.5, this.vel.z + rand(-0.6, 0.6)), quat);
    }
    if (this.gun) { this.aim.remove(this.gun); this.gun = null; }
    const expl = (info.weapon === 'Handgranate' || info.explosive) && !info.W;
    const hit = !info.point ? null : expl ? { explosive: true, ix: info.ix, iy: info.iy, iz: info.iz, blast: info.blast, point: info.point } : { zone: info.zone || 'torso', point: info.point, dir: info.dir, W: info.W };
    if (G.ragdolls) { const r = G.ragdolls.spawn(pts, this.vel.clone(), this.kit, hit, this.wounds); if (this.onRagdoll) this.onRagdoll(r, info); }
    this.wounds.clear(); if (this.down && this.down.rag) G.ragdolls.release(this.down.rag); this.down = null; this._restBones();
    this.root.visible = false;
    if (G.match) G.match.onKill(this, attacker, info);
  }

  nearMiss(b, dist) {
    const k = (1 - dist / 2.5) * (0.35 + b.ammo.mass * 25);
    this.suppression = Math.min(1, this.suppression + k * 0.5);
    if (b.owner) { this.lastThreat = b.owner; this.lastThreatTime = G.time; }
    if (this.brain) this.brain.onNearMiss(b);
  }

  update(dt) {
    if (!this.alive) return;
    this.suppression = Math.max(0, this.suppression - dt * 0.35);
    if (this.healT > 0) { const d = Math.min(dt, this.healT); this.healT -= d; this.health = Math.min(100, this.health + 15 * d); }
    // Blutspur: schwer Verwundete tropfen beim Laufen
    if (this.health < 55 && G.effects) {
      this._bleed = (this._bleed || 0) + Math.hypot(this.vel.x, this.vel.z) * dt + dt * 0.15;
      if (this._bleed > 1.4) { this._bleed = 0; const gx = this.pos.x + rand(-0.15, 0.15), gz = this.pos.z + rand(-0.15, 0.15); G.effects.gore.stain(gx, G.world.groundHeight(gx, gz, this.pos.y + 0.3, 0), gz, 0, 1, 0, rand(0.05, 0.11) * (1.4 - this.health / 55), 3); }
    }
    // Realistischer: nur leichte Erholung (bis 65), schwere Treffer bleiben
    if (G.time - this.lastHurt > 9 && this.health < 65) this.health = Math.min(65, this.health + 6 * dt);
    if (this.drawT > 0) this.drawT -= dt;
    for (const w of this.weapons) {
      if (!w) continue;
      const r = w.update(dt);
      if (r && G.audio && this.isPlayer) G.audio.reloadDone(r, w.def);
    }
  }
}
const _aim = new THREE.Vector3(), _w2 = new THREE.Vector3();
export { HEIGHTS, EYES };
