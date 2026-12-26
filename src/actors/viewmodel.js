import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { G } from '../core/context.js';
import { lichtEgo } from '../world/lichtraum.js';
import { mountLight } from '../game/night.js';
import { Input } from '../core/input.js';
import { buildGunModel, buildGrenadeModel } from '../combat/guns/index.js';
import { WEAPONS } from '../combat/weapons.js';
import { clamp, lerp, gauss, rand } from '../core/utils.js';
import { camoTexture } from '../core/camo.js';
import { aermelstoff } from './handstoff.js';
import { Hand, gloveMaterials, rightFrame, leftFrame, frameQuat, foreArm, layFore, haltung } from './hands.js';
import { formPiece, HAND_Y } from './body.js';
import { caseMesh, CAL, ejectState, spin } from '../combat/casings.js';
import { RETICLES, reticleMesh, GLASLICHT } from '../combat/guns/sights.js';
import { stelleZweibein } from '../combat/guns/rifles.js';
import { Flash, flashKind } from '../combat/muzzle.js';
import { posenwerte, plan, spiele, revolver, patrone, rohr } from './nachladen.js';
import { messer, messerGriff, angriff, wurf, WURF, NADE_Q, NADE_O, ringLage } from './nahkampf.js';
import { key, resetPose, boltCycle, pumpCycle, launcherReload } from './viewanims.js';

// Rückstoßprofile: Rückstoßweg (m), Hochschlag (rad), Federhärte/Dämpfung für Position und Drehung
const RECOIL = {
  rifle: { back: 0.034, up: 0.006, rot: 0.05, side: 0.014, roll: 0.025, k: 380, c: 26, rk: 300, rc: 21 },
  smg: { back: 0.022, up: 0.004, rot: 0.03, side: 0.012, roll: 0.02, k: 430, c: 29, rk: 360, rc: 25 },
  lmg: { back: 0.042, up: 0, rot: 0, side: 0, roll: 0, k: 330, c: 26, rk: 270, rc: 23, straight: true },   // nur Stoß nach hinten, kein Hochschlag
  dmr: { back: 0.055, up: 0.008, rot: 0.085, side: 0.016, roll: 0.035, k: 250, c: 19, rk: 200, rc: 16 },
  sniper: { back: 0.095, up: 0.012, rot: 0.17, side: 0.02, roll: 0.05, k: 150, c: 14, rk: 120, rc: 12 },
  shotgun: { back: 0.115, up: 0.016, rot: 0.24, side: 0.028, roll: 0.075, k: 145, c: 13.5, rk: 118, rc: 11.5 },
  pistol: { back: 0.03, up: 0.012, rot: 0.12, side: 0.02, roll: 0.04, k: 330, c: 22, rk: 260, rc: 18 },
  revolver: { back: 0.042, up: 0.016, rot: 0.19, side: 0.02, roll: 0.05, k: 250, c: 18, rk: 190, rc: 15 },
  ak: { back: 0.04, up: 0.008, rot: 0.065, side: 0.018, roll: 0.03, k: 340, c: 23, rk: 270, rc: 19 },
  bullpup: { back: 0.03, up: 0.005, rot: 0.04, side: 0.012, roll: 0.02, k: 400, c: 27, rk: 320, rc: 23 },
  battle: { back: 0.058, up: 0.01, rot: 0.095, side: 0.02, roll: 0.035, k: 260, c: 19, rk: 210, rc: 16 },
  amr: { back: 0.12, up: 0.012, rot: 0.14, side: 0.02, roll: 0.05, k: 120, c: 13, rk: 110, rc: 12 },
  // rückstoßfrei: kaum Rückstoß, aber der Ausstoß ruckt das Rohr auf der Schulter
  rpg: { back: 0.05, up: 0.008, rot: 0.05, side: 0.012, roll: 0.03, k: 170, c: 16, rk: 140, rc: 13 },
  quad: { back: 0.036, up: 0.006, rot: 0.034, side: 0.012, roll: 0.03, k: 210, c: 18, rk: 170, rc: 15 },
  law: { back: 0.045, up: 0.007, rot: 0.04, side: 0.012, roll: 0.03, k: 180, c: 17, rk: 150, rc: 14 },
  minigun: { back: 0.011, up: 0.0012, rot: 0.007, side: 0.007, roll: 0.012, k: 620, c: 24, rk: 520, rc: 21 },   // Dauerrütteln statt einzelner Stöße
  knife: { back: 0, up: 0, rot: 0, side: 0, roll: 0, k: 300, c: 22, rk: 260, rc: 20 },
};
const REF_KICK = {};   // Rückstoß der Grundwaffe je Waffenart (wird beim ersten Schuss gemerkt)
// Drehpunkt des Hochschlags im Waffen-System: Schulter (Schaftkappe) bzw. Handgelenk bei Kurzwaffen – der Schaft bleibt an der Schulter, die Mündung steigt
const PIVOT = { pistol: [0, -0.07, 0.15], revolver: [0, -0.07, 0.16], rifle: [0, -0.03, 0.3], smg: [0, -0.03, 0.24], ak: [0, -0.03, 0.31], bullpup: [0, -0.02, 0.2],
  battle: [0, -0.03, 0.32], dmr: [0, -0.03, 0.32], lmg: [0, -0.03, 0.32], sniper: [0, -0.03, 0.34], amr: [0, -0.03, 0.4], shotgun: [0, -0.03, 0.32],
  rpg: [0, 0.07, 0.42], quad: [0, 0.06, 0.3], minigun: [0, 0, 0.06], law: [0, 0.07, 0.42], knife: [0, 0, 0.08] };
// Verschlussschlag bzw. Pufferfeder: kurzes Nachzittern bei Selbstladern (m)
const BUZZ = { rifle: 0.0011, dmr: 0.0013, ak: 0.0016, battle: 0.0018, smg: 0.0009, bullpup: 0.0010, lmg: 0.0014, pistol: 0.0007, amr: 0.0015 };
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _ea = new THREE.Euler(), _pv = new THREE.Vector3(), _pw = new THREE.Vector3(), _cv = new THREE.Vector3();
export const HIP = { pistol: [0.13, -0.15, -0.38], revolver: [0.13, -0.15, -0.38], lmg: [0.165, -0.215, -0.47], sniper: [0.16, -0.21, -0.46], dmr: [0.16, -0.21, -0.45], amr: [0.17, -0.23, -0.52], battle: [0.16, -0.205, -0.46], rpg: [0.14, -0.2, -0.37], law: [0.14, -0.205, -0.37], quad: [0.225, -0.27, -0.44], minigun: [0.2, -0.275, -0.3], knife: [0.12, -0.16, -0.34], def: [0.16, -0.205, -0.44] };
/** Länge des Flammenkegels je Waffe (m) */
const FLASH_L = { pistol: 0.1, revolver: 0.14, smg: 0.13, rifle: 0.2, bullpup: 0.2, ak: 0.22, battle: 0.26, dmr: 0.24, lmg: 0.24, sniper: 0.3, amr: 0.42, shotgun: 0.4, rpg: 0.55, law: 0.42, quad: 0.36, minigun: 0.34 };
/** Reflexvisiere: im Anschlag rückt die Waffe etwas näher ans Auge (Wange weiter vorn am Schaft) – das Fenster füllt mehr vom Bild */
/** scheinbare Visiergröße im Anschlag: Abstand × tan(halber Bildwinkel) – Wert des Bullpup-Gewehrs */
const VM_SIGHT = 0.14;
/** Auge etwas über der Visierlinie: bei der Flinte schaut man über die Laufschiene auf das Korn (die Hände bleiben darunter) */
export const EYE_UP = { shotgun: 0.014 };
/** Vorderstes Visierteil auf der Visierlinie (Waffenkoordinaten, z nach hinten): Korn bzw. Kornschutz */
function sightFront(g) {
  const sy = g.userData.sightY || 0.1, sx = g.userData.sightX || 0, inv = new THREE.Matrix4(), m = new THREE.Matrix4(), v = new THREE.Vector3(); let zMin = Infinity;
  g.updateMatrixWorld(true); inv.copy(g.matrixWorld).invert();
  g.traverse((o) => {
    if (!o.isMesh || !o.geometry || o.userData.retDot || (o.material && o.material.transparent)) return;
    const pos = o.geometry.attributes.position; if (!pos) return; m.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); if (Math.abs(v.x - sx) < 0.008 && v.y > sy - 0.02 && v.y < sy + 0.004 && v.z < zMin) zMin = v.z; }
  });
  return zMin === Infinity ? -0.3 : zMin;
}
const OPTIC_PULL = { rotpunkt: 0.085, holo: 0.075, mikro: 0.07, kompakt: 0.06 };
export const ADS_Z = { rifle: -0.3, smg: -0.27, lmg: -0.3, dmr: -0.24, sniper: -0.22, shotgun: -0.3, pistol: -0.34, revolver: -0.34, ak: -0.3, bullpup: -0.17, battle: -0.32, amr: -0.37, rpg: -0.4, law: -0.42, quad: -0.51, minigun: -0.25, knife: -0.3, leise: -0.35, autoflinte: -0.36 };
const UP = new THREE.Vector3(0, 1, 0);
/** Kopie einer Ego-Waffe als Gegenstand für die Welt (ohne die Verweise in userData, ohne Rakete und Leuchtpunkte) */
export function cloneGun(g) {
  const ud = g.userData; g.userData = {}; const m = g.clone(true); g.userData = ud;
  const rk = ud.parts && ud.parts.rocket ? g.children.indexOf(ud.parts.rocket) : -1; if (rk >= 0) m.children[rk].visible = false;
  m.traverse((c) => { if (c.userData && c.userData.retDot) c.visible = false; });
  return m;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const _e2 = new THREE.Euler();
const _hq = new THREE.Quaternion(), _hq2 = new THREE.Quaternion(), _hq3 = new THREE.Quaternion(), _hw = new THREE.Vector3(), _hv = new THREE.Vector3();
const _poleR = new THREE.Vector3(0.7, -1, 0.25), _poleL = new THREE.Vector3(-0.7, -1, 0.1);
const WRIST = 0.66, _hb = new THREE.Vector3(), _hf = new THREE.Vector3(), _hx = new THREE.Vector3();   // größter Knick des Handgelenks (rad)
const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _u = new THREE.Vector3(), _p = new THREE.Vector3(), _dir = new THREE.Vector3(), _dv = new THREE.Vector3();

class Spring {
  constructor(k, c) { this.k = k; this.c = c; this.x = new THREE.Vector3(); this.v = new THREE.Vector3(); }
  update(dt) {
    const n = 4, h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v.x += (-this.k * this.x.x - this.c * this.v.x) * h; this.v.y += (-this.k * this.x.y - this.c * this.v.y) * h; this.v.z += (-this.k * this.x.z - this.c * this.v.z) * h;
      this.x.addScaledVector(this.v, h);
    }
  }
}

let ENV = null, STAR = null;
function envMap() {
  if (!ENV && G.renderer) { const pm = new THREE.PMREMGenerator(G.renderer); ENV = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
  return ENV;
}
export function starTexture() {
  if (STAR) return STAR;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.18, 'rgba(255,220,140,.95)'); g.addColorStop(0.45, 'rgba(255,140,40,.35)'); g.addColorStop(1, 'rgba(255,90,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + Math.random() * 0.3, L = 40 + Math.random() * 22;
    x.save(); x.translate(64, 64); x.rotate(a);
    const sg = x.createLinearGradient(0, 0, L, 0); sg.addColorStop(0, 'rgba(255,230,160,.9)'); sg.addColorStop(1, 'rgba(255,120,20,0)');
    x.fillStyle = sg; x.beginPath(); x.moveTo(0, -5); x.lineTo(L, 0); x.lineTo(0, 5); x.fill(); x.restore();
  }
  STAR = new THREE.CanvasTexture(c); STAR.colorSpace = THREE.SRGBColorSpace;
  return STAR;
}

/** Teile der Ego-Ansicht werfen und empfangen Schatten: Visier auf dem Gehäuse, Waffe auf dem Ärmel */
const schattenAn = (root) => { root.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && !o.material.transparent && !o.material.isMeshBasicMaterial && !o.material.isShaderMaterial) o.castShadow = o.receiveShadow = true; }); return root; };
/** Ego-Waffe: Modell, Arme mit 2-Gelenk-IK, Federn für Rückstoß/Trägheit, Nachlade- und Repetierabläufe */
export class ViewModel {
  constructor(player) {
    this.P = player;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.01, 10);
    this.scene.environment = envMap(); this.scene.environmentIntensity = 0.55;
    this.hemi = new THREE.HemisphereLight(0xdfe8ff, 0x4a4436, 0.75); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.9); this.scene.add(this.sun, this.sun.target);
    this.fill = new THREE.DirectionalLight(0xbfd4ff, 0.5); this.fill.position.set(-1, 0.3, 1); this.scene.add(this.fill);
    this.flashLight = new THREE.PointLight(0xffa850, 0, 3, 2); this.scene.add(this.flashLight);
    this.spill = new THREE.PointLight(0xfff1de, 0, 3, 2); this.spill.position.set(0.05, -0.02, -0.9); this.scene.add(this.spill);   // Nacht: Licht der Waffenlampe, von der Umgebung zurückgeworfen
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.ret = reticleMesh(); this.scene.add(this.ret); this.retKind = null;
    this.pivot = new THREE.Group(); this.root.add(this.pivot);
    const camo = camoTexture(player.s.look ?? player.s.team, false, true);   // Ärmel im Tarnmuster des Spielers (Battle Royale: ohne Teamfarbe)
    this.sleeve = aermelstoff(camo);
    this.arms = { r: this.makeArm(1), l: this.makeArm(-1) };
    this.posS = new Spring(380, 26); this.rotS = new Spring(300, 21);
    // schneller Stoß (in wenigen Hundertstelsekunden am weitesten hinten/oben), darüber die langsame Körperbewegung von posS/rotS
    this.kickP = new Spring(2600, 80); this.kickR = new Spring(1900, 64); this.buzz = new Spring(9000, 26); this.lagS = new Spring(150, 15); this.landS = new Spring(220, 17);
    this.cyc = []; this.load = 0;   // Verschlussweg nach dem Schuss (Aufschlag hinten, Zuschlagen vorn), zusammengedrückte Schulter im Dauerfeuer
    this.pose = resetPose({});
    this.models = new Map();
    this.casings = [];
    this.vf = new Flash(this.scene, 192); this.heat = 0; this.wispT = 0;   // Mündungsfeuer (muzzle.js), Laufhitze für Rauchfäden
    this.flashT = 0; this.boltT = 0; this.trig = 0; this.holster = 0; this.switchTo = -1; this.throwT = 0; this.throwType = 'frag';
    this.wallT = 0; this.bipod = 0; this.strafe = 0; this.drumRot = 0; this.drumTarget = 0; this.modeT = 0; this.magDropped = false; this.ejected = false;
    this.nades = { frag: buildGrenadeModel('frag'), smoke: buildGrenadeModel('smoke') };
    for (const n of Object.values(this.nades)) { n.visible = false; this.root.add(schattenAn(n)); }
    [this.ring, this.splint] = ['ring', 'splint'].map((k) => { const o = this.nades.frag.userData.parts[k].clone(true); o.visible = false; o.matrixAutoUpdate = false; this.root.add(o); return o; }); this.splintRel = new THREE.Matrix4();   // Ring und Splint: erst an der Granate, dann in der linken Hand
    this.kn = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), knick: 0.4, links: null }; this.wf = {}; this.stabKind = 2; this.versatz = new THREE.Vector3();   // Messer und Wurf (nahkampf.js)
  }

  makeArm(side) {
    if (!this.gloveM) this.gloveM = gloveMaterials();
    const upper = new THREE.Mesh(formPiece('glieder', 'aermel', false, { uv: 'zyl', mir: side < 0 }), this.sleeve), fore = foreArm(side, this.sleeve, this.gloveM), hand = new Hand(side, this.gloveM);
    if (side < 0) {   // Uhr außen am Ärmelbündchen
      const M = new THREE.MeshStandardMaterial({ color: 0x1a1b1c, roughness: 0.42, metalness: 0.35 }), w = new THREE.Group(), add = (g, y, m = M) => { const e = new THREE.Mesh(g, m); e.position.y = y; w.add(e); };
      add(new THREE.CylinderGeometry(0.0195, 0.021, 0.009, 28), 0); add(new THREE.TorusGeometry(0.0182, 0.0022, 8, 30).rotateX(Math.PI / 2), 0.0048); add(new THREE.CylinderGeometry(0.0162, 0.0162, 0.0008, 28), 0.0049, new THREE.MeshStandardMaterial({ color: 0x0a0d0c, roughness: 0.08 }));
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.0462, 0.0016, 8, 48).scale(1, 1, 5.5).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.78 })); band.scale.set(1, 1, 0.96);   // Armband liegt außen um den Ärmel band.position.y = -0.214; fore.add(band);
      w.rotation.z = Math.PI / 2; w.position.set(-0.0455, -0.214, 0); fore.add(w);
    }
    this.root.add(upper, fore, hand.root); schattenAn(upper); schattenAn(fore); schattenAn(hand.root);
    return { upper, fore, hand, side, S: side > 0 ? new THREE.Vector3(0.3, -0.52, 0.06) : new THREE.Vector3(-0.16, -0.48, -0.1) };
  }

  /** Arm per IK vom Schulterpunkt zum Ziel ausrichten (alles im Kamera-Raum) */
  solveArm(arm, T, pole) {
    const a = 0.32, b = 0.28;   // Oberarm, Unterarm bis zum Handgelenk (die Hand sitzt davor)
    const S = _S.copy(arm.S);
    let d = _dv.subVectors(T, S), L = d.length();
    if (L > (a + b) * 0.985) { S.copy(T).addScaledVector(d.normalize(), -(a + b) * 0.985); d = _dv.subVectors(T, S); L = d.length(); }
    const dir = _dir.copy(d).divideScalar(L || 1);
    const cosA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    const p = _p.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
    const E = _E.copy(S).addScaledVector(dir, a * cosA).addScaledVector(p, a * sinA);
    // Handgelenk nie weiter als natürlich knicken: der Unterarm schwenkt zur Hand hin (der Oberarm liegt außerhalb des Bilds und gleicht es aus)
    if (arm.hand) { const h = arm.hand, hb = _hb.copy(h.knL).sub(h.wristL).applyQuaternion(h.root.quaternion).normalize().negate(), f = _hf.subVectors(E, T).normalize(), w = f.angleTo(hb); if (w > WRIST) { _hx.crossVectors(f, hb); if (_hx.lengthSq() > 1e-6) E.copy(T).addScaledVector(f.applyAxisAngle(_hx.normalize(), w - WRIST), b); } }
    _u.subVectors(E, T).normalize(); layFore(arm.fore, T, _u, pole); arm.hand.bend(_u);
    E.copy(T).addScaledVector(_u, -HAND_Y); arm.upper.quaternion.setFromUnitVectors(UP, _dv.subVectors(S, E).normalize()); arm.upper.position.copy(E).addScaledVector(_dv, 0.29);
  }
  /** Hände an Griff, Handschutz, Magazin oder frei (Nachladen, Wurf) legen, Finger um das Gegriffene schließen, dann die Arme per IK zu den Handgelenken */
  placeHands(g, ud, model, o, parts, wf = null) {
    const gq = g.getWorldQuaternion(_hq), W = (v) => g.localToWorld(v), D = (v) => v.applyQuaternion(gq);
    const legen = (A, h, pole) => { A.hand.pose(h[7], posenwerte(h, A.side < 0 && ud.fore ? ud.wand || (ud.wand = leftFrame(ud, model)) : null)); A.hand.setFrame(W(_hv.set(h[0], h[1], h[2])), _hq2.copy(gq).multiply(_hq3.set(h[3], h[4], h[5], h[6]).normalize())); this.solveArm(A, A.hand.wrist(_hw), pole); };
    const frei = (A, h, pole, D3) => { const w = posenwerte(h, null); w.spreiz = h[24]; A.hand.pose(h[7], w); A.hand.setFrame(_hv.set(h[0], h[1], h[2]).add(D3), _hq2.set(h[3], h[4], h[5], h[6]).normalize()); this.solveArm(A, A.hand.wrist(_hw), pole); };   // Hand frei im Kameraraum (Messer, Wurf)
    if (wf && wf.rechts) frei(this.arms.r, wf.rechts, _poleR, this.schwank);
    else if (o.handR) legen(this.arms.r, o.handR, _poleR);
    // rechte Hand: Pistolengriff, beim Repetieren zum Kammerstängel
    else { const R = model === 'knife' ? messerGriff(this.kn.knick) : rightFrame(ud, model), hr = this.arms.r.hand, rb = o.rh && o.rhBlend ? o.rhBlend : 0;
    const ro = rb ? R.o.clone().lerp(o.rh, rb) : R.o;
    const ab = R.abzug; if (ab) { ab[2] += 0.0035 * this.trig; ab[1] -= 0.0008 * this.trig; }   // Finger zieht den Abzug
    hr.pose(lerp(R.r, 0.013, rb), haltung(R, { tief: (R.tief || 0) * (1 - rb), drop: R.drop * (1 - rb), thumbUp: lerp(R.thumbUp, 0.35, rb), abzugW: 1 - rb }));
    hr.setFrame(W(ro.clone()), frameQuat(D(R.x.clone()), D(R.y.clone()), _hq2));
    this.solveArm(this.arms.r, hr.wrist(_hw), _poleR); }
    if (wf && wf.links) { frei(this.arms.l, wf.links, _poleL, this.schwank); return; }
    if (model === 'knife') { frei(this.arms.l, this.kn.links, _poleL, this.versatz); return; }
    if (o.hand) { legen(this.arms.l, o.hand, _poleL); return; }
    // linke Hand
    const hl = this.arms.l.hand;
    let lhLocal = o.lh || ud.fore;
    if (!o.lh && parts.pump) lhLocal = ud.fore.clone().add(_hv.set(0, 0, o.pump));
    const F = leftFrame(ud, model, lhLocal), Fx = F.free || F.x, Fq = frameQuat(D(F.x.clone()), D(F.y.clone()), _hq2);
    const home = leftFrame(ud, model).o, dist = F.o.distanceTo(home) - (o.lh ? 0 : 1);
    const wHome = 1 - THREE.MathUtils.smoothstep(dist, 0.015, 0.07);
    // am Magazin: Hand seitlich links am Magazinkörper, Finger vorn herum
    let wMag = 0; const mw = ud.magWell;
    if (o.lh && mw && parts.mag && model !== 'lmg') { const v = _hv.subVectors(lhLocal, mw); wMag = (1 - THREE.MathUtils.smoothstep(Math.hypot(v.x + 0.01, v.z), 0.04, 0.1)) * THREE.MathUtils.smoothstep(-v.y, 0.03, 0.08) * (1 - THREE.MathUtils.smoothstep(-v.y, 0.3, 0.42)) * (1 - wHome); }
    let r = lerp(0.048, F.r, wHome), origin = W(F.o.clone()), q = Fq.clone();
    if (wHome < 1) {
      // frei: Handfläche am Zielpunkt, locker gekrümmt, gleiche Ausrichtung zur Waffe wie am Handschutz
      const pd = D(Fx.clone()).normalize(), free = W(lhLocal.clone()).addScaledVector(pd, -0.048);
      origin.lerp(free, 1 - wHome); if (F.free) q.slerp(frameQuat(D(Fx.clone()), D(F.y.clone())), 1 - wHome);
    }
    if (wMag > 0) {
      const mo = W(_hv.set(mw.x, lhLocal.y, mw.z).clone()), mq = frameQuat(D(new THREE.Vector3(-1, 0, 0.2)), D(new THREE.Vector3(0, 1, 0)), _hq3);
      origin.lerp(mo, wMag); q.slerp(mq, wMag); r = lerp(r, 0.021, wMag);
    }
    if (o.lhR) r = lerp(r, o.lhR, o.lhRw ?? 1);
    const tief = (F.tief || 0) * wHome;
    hl.pose(r, { thumb: lerp(0.4, F.thumb ?? 0.3, wHome), thumbUp: lerp(0.4, F.thumbUp ?? 0.3, wHome), curl: lerp(lerp(0.8, F.curl ?? 1, wHome), 1, wMag), drop: (F.drop || 0) * wHome, tief: tief * (1 - wMag), phi: lerp(0.25, F.phi ?? 0.25, wHome), vor: lerp(0.02, F.vor ?? 0.02, wHome), schub: (F.schub || 0) * wHome, hoch: F.hoch ? lerp(5, F.hoch, wHome) : 9, wand: F.wand && wHome > 0.01 ? F.wand : null, wandW: wHome, wandR: F.wandR, wandS: F.wandS, kasten: F.kasten, kastenW: wHome });
    hl.setFrame(origin, q);
    this.solveArm(this.arms.l, hl.wrist(_hw), _poleL);
  }

  setWeapon(w) {
    if (this.gun) this.pivot.remove(this.gun);
    const mk = w.id + ':' + (w.def.attKey || '');
    let g = this.models.get(mk);
    if (!g) { g = schattenAn(buildGunModel(w.def.mesh || w.def.model, true, true, w.att)); this.models.set(mk, g); }
    this.gun = g; this.pivot.add(g); this.def = w.def; this.w = w; this.zb = 0; if (g.userData.parts.bipodL) stelleZweibein(g.userData.parts, 0, 0.25);
    if (G.night) mountLight(g, w.def.mesh || w.def.model); if (g.userData.lightMesh) g.userData.lightMesh.visible = !!G.night; this.lightLens = G.night ? g.userData.lightLens || null : null;   // Monster-Modus: Lampe am Vorderschaft
    if (g.userData.sightZ === undefined) g.userData.sightZ = sightFront(g);
    // Leuchtabsehen: die Punkte im Modell (für Außenansichten) ausblenden, die Ego-Ansicht zeichnet das Absehen im Unendlichen
    g.traverse((o) => { if (o.userData.retDot) o.visible = false; });
    const rk = g.userData.reticle && g.userData.reticle.kind;
    if (rk && rk !== this.retKind) { const R = RETICLES[rk]; this.ret.material.map = R.tex(); this.ret.material.color.setScalar(R.col); this.ret.material.needsUpdate = true; }
    this.retKind = rk || null;
    this.rec = RECOIL[w.def.model] || RECOIL.rifle;
    this.stabT = 0; this.thrown = false;
    this.posS.k = this.rec.k; this.posS.c = this.rec.c; this.rotS.k = this.rec.rk; this.rotS.c = this.rec.rc;
    this.drumRot = this.drumTarget = 0;
    if (!this.loader && w.def.model === 'revolver') {
      this.loader = new THREE.Group();
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.03, 8), this.nades.frag.children[0].material); c.material = new THREE.MeshStandardMaterial({ color: 0xd2a447, metalness: 1, roughness: 0.3 }); c.rotation.x = Math.PI / 2; c.position.set(Math.cos(a) * 0.011, Math.sin(a) * 0.011, 0); this.loader.add(c); }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.01, 12), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.6 })); hub.rotation.x = Math.PI / 2; hub.position.z = 0.02; this.loader.add(hub);
    }
    if (this.loader) { this.loader.visible = false; if (w.def.model === 'revolver') g.add(this.loader); }
  }

  /** Messer: Stich, Schnitt nach links, Rückhand (nahkampf.js); gibt Dauer und Trefferzeitpunkt zurück */
  stab() { this.stabT = 0.0001; this.stabKind = (this.stabKind + 1) % 3; return angriff(this.stabKind); }
  /** Klinge trifft eine Wand: kurzer Prellschlag zurück */
  stabBlock() { this.kickP.v.z += 0.9; this.kickR.v.x -= 0.6; }
  /** Leeres Einwegrohr beim Nachladen in die Welt werfen */
  throwTube(g) {
    if (!G.effects || !G.effects.dropProp) return;
    const cam = G.camera, m = cloneGun(g); g.updateMatrixWorld(true);
    this.inWelt(g, m.position, m.quaternion);
    G.effects.dropProp(m, new THREE.Vector3(1.6, -0.6, 0.4).applyQuaternion(cam.quaternion).add(this.P.s.vel));
  }

  /** Zeitpunkte der Kontakte beim laufenden Nachladen (Geräusche) */
  takt() { const w = this.w, m = this.def.model; return this.gun && this.gun.userData.parts.mag && !w.shellMode && m !== 'revolver' ? plan(m, this.gun.userData, w.reloadTotal, w.mag === 0).takt : null; }

  /** Beim Waffenwechsel: wegstecken, dann neue Waffe ziehen */
  beginSwitch(i) { if (this.switchTo < 0) { this.switchTo = i; this.holster = 0.0001; } }
  throwGrenade(type) { this.throwT = 0.0001; this.throwType = type; }
  modeSwitch() { this.modeT = 0.25; }

  onFire(auto = false, brace = 0, dir = 0) {
    const r0 = this.rec, P = this.P, s = P.s;
    // Dauerfeuer: Stoß mehr nach hinten, Hochschlag, Drehen und Seitenausschlag deutlich kleiner (das MG ist ohnehin rein gerade)
    const r = auto && !r0.straight ? { ...r0, back: r0.back * 1.4, up: r0.up * 0.4, rot: r0.rot * (0.6 - 0.28 * brace), side: r0.side * 0.6, roll: r0.roll * 0.5 } : r0;
    // Stärke nach dem wirklichen Impuls: Kaliber, Waffengewicht, Mündungsbremse und Griff zählen (Bezug: Grundwaffe derselben Art)
    const ref = REF_KICK[this.def.model] || (REF_KICK[this.def.model] = Object.values(WEAPONS).find((w) => w.model === this.def.model).kick || 1), hard = clamp((this.def.kick / ref) ** 0.6 || 1, 0.55, 1.6);
    const ads = s.adsT, k = (s.stance === 'prone' ? 0.6 : s.stance === 'crouch' ? 0.85 : 1) * 0.6 * hard; // reduzierter Rückstoß
    const wk = Math.sqrt(this.posS.k), rk = Math.sqrt(this.rotS.k), fk = Math.sqrt(this.kickP.k), fr = Math.sqrt(this.kickR.k);
    const v = rand(0.88, 1.12);
    // 1) schneller Stoß entlang der Laufachse nach hinten in die Schulter, Mündung schlägt hoch (Drehpunkt an der Schulter, siehe PIVOT)
    this.kickP.v.z += r.back * fk * 1.25 * (1 - ads * 0.35) * k * v;
    this.kickP.v.y += r.up * fk * 0.9 * (1 - ads * 0.5) * k;
    this.kickR.v.x += r.rot * fr * 1.05 * (1 - ads * 0.5) * k * v;
    this.kickR.v.z += (0.55 + gauss() * 0.45) * r.roll * fr * 0.7 * (1 - ads * 0.4);   // Drall: dreht immer in dieselbe Richtung
    // 2) langsamer: Schulter und Oberkörper geben nach und bringen die Waffe zurück (kleiner Überschwinger unter die Ruhelage)
    this.posS.v.z += r.back * wk * 0.6 * (1 - ads * 0.45) * k;
    this.posS.v.y += r.up * wk * 0.45 * (1 - ads * 0.6) * k;
    this.posS.v.x -= dir * r.side * 0.3 * wk * (1 - ads * 0.5);   // seitlich mit der Visierlinie (player.js), nicht gegen sie
    this.rotS.v.x += r.rot * rk * 0.6 * (1 - ads * 0.55) * k * rand(0.85, 1.15);
    this.rotS.v.y += dir * r.side * rk * (1 - ads * 0.5);
    this.rotS.v.z += (0.45 + gauss() * 0.5) * r.roll * rk * 0.6 * (1 - ads * 0.4);
    // Selbstlader: Der Verschluss schlägt hinten an (zweiter, kleinerer Stoß), dann fällt er zu und zieht die Waffe nach vorn, die Mündung nickt
    this.load = Math.min(1, this.load + (auto ? 0.3 : 0.12)); this.cyc.length = 0;
    if (!this.def.bolt && !this.def.pump && !this.def.revolver && !this.def.launcher && !this.def.melee) {
      const T = Math.min(0.095, 60 / this.def.rpm), pist = this.def.model === 'pistol';
      this.cyc.push({ t: T * 0.4, z: r.back * 0.34 * k, r: r.rot * (pist ? 0.3 : 0.2) * k }, { t: T * 0.84, z: -r.back * 0.5 * k, r: -r.rot * (pist ? 0.5 : 0.42) * k });
    }
    // 3) Verschluss läuft auf: kurzes hochfrequentes Nachzittern
    const bz = BUZZ[this.def.model] || 0; if (bz) { const q = Math.sqrt(this.buzz.k); this.buzz.v.z += bz * q * rand(0.7, 1.3); if (!r.straight) this.buzz.v.y += bz * q * gauss() * 0.4; }
    this.flashT = 0.04; this.boltT = 0.065; this.trig = 1; this.heat += this.def.model === 'pistol' || this.def.model === 'revolver' ? 0.6 : 1;
    if (this.def.revolver) this.drumTarget += Math.PI / 3;
    // Hülse im Kamera-Raum auswerfen
    const d = this.def;
    if (!d.bolt && !d.pump && !d.revolver && !(d.anlauf && this.P.s.weapon.shots % 3)) this.ejectCasing();
    const mz = this.gun.userData.muzzle;
    if (d.suppressed) { this.flashT = 0; return; }
    _a.setFromMatrixPosition(mz.matrixWorld); _b.set(0, 0, -1).transformDirection(this.gun.matrixWorld);
    const sz = FLASH_L[d.model] || 0.2;
    this.vf.fire(_a, _b, flashKind(d), sz, G.effects ? G.effects.schuss : undefined);
    this.flashLight.position.copy(_a).addScaledVector(_b, 0.1 + sz * 0.35); this.flashLight.position.y += 0.03; this.flashLight.intensity = 5.5 * this.vf.kraft * (0.6 + sz);
  }

  /** Hülse aus dem Auswurffenster: Modell je Kaliber, Richtung/Tempo/Drehung je Waffe (casings.js). ammo: sonst das Kaliber der Waffe */
  ejectCasing(ammo = null) {
    const ep = this.gun.userData.ejectPort; if (!ep) return;
    if (this.casings.length > 12) { const c = this.casings.shift(); this.scene.remove(c.m); }
    ammo = ammo || this.def.ammo;
    const m = caseMesh(ammo), gq = this.gun.getWorldQuaternion(_qa);
    const c = { m, p: this.gun.localToWorld(_a.copy(ep)).clone(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), t: 0, ammo, L: (CAL[ammo] || CAL['556']).L };
    ejectState(this.def.auswurf || this.def.model, gq, c.v, c.q, c.w);
    this.scene.add(m); this.casings.push(c); this._placeCase(c);
  }
  _placeCase(c) { c.m.quaternion.copy(c.q); c.m.position.copy(c.p).addScaledVector(_cv.set(0, 1, 0).applyQuaternion(c.q), -c.L / 2); }

  /** Hülsen fliegen zuerst in der Ego-Szene; sobald sie aus dem Bild sind (spätestens nach 0,6 s), übernimmt die Welt (dort bleiben sie liegen) */
  updateCasings(dt) {
    const cam = G.camera;
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i]; c.t += dt;
      c.v.y -= 9.81 * dt; c.p.addScaledVector(c.v, dt); spin(c.q, c.w, dt); this._placeCase(c);
      _cv.copy(c.p).applyMatrix4(this.cam.matrixWorldInverse).applyMatrix4(this.cam.projectionMatrix);
      const out = Math.abs(_cv.x) > 1.08 || Math.abs(_cv.y) > 1.08 || c.p.z > -0.05;
      if (c.t > 0.6 || (out && c.t > 0.05)) {
        const wp = this.zurWelt(c.p.clone());
        const wv = c.v.clone().applyQuaternion(cam.quaternion).add(this.P.s.vel);
        const wq = c.q.clone().premultiply(cam.quaternion), ww = c.w.clone().applyQuaternion(cam.quaternion);
        G.effects.casing(wp, wv, c.ammo, wq, ww);
        this.scene.remove(c.m); this.casings.splice(i, 1);
      }
    }
  }

  dropMagazine(part) {
    if (!G.effects || !G.effects.dropProp) return;
    const cam = G.camera;
    part.updateMatrixWorld(true);
    const mesh = part.clone(true);
    const wp = this.zurWelt(part.getWorldPosition(new THREE.Vector3()));
    mesh.position.copy(wp);
    mesh.quaternion.copy(cam.quaternion).multiply(part.getWorldQuaternion(new THREE.Quaternion()));
    G.effects.dropProp(mesh, new THREE.Vector3(0, -1.5, 0).applyQuaternion(cam.quaternion).add(this.P.s.vel));
  }

  update(dt, ctx) {
    const P = this.P, s = P.s, w = s.weapon, d = this.def, g = this.gun; if (!g) return;
    const ud = g.userData, parts = ud.parts, o = resetPose(this.pose);
    // --- Licht an die Weltbeleuchtung koppeln (Sonne relativ zur Blickrichtung)
    lichtEgo(this.scene, G.camera);   // Karten in Gebäuden: Licht aus dem Lichtraum statt Sonne und Himmel
    if (G.atmo) {
      const A = G.atmo;
      _q.copy(G.camera.quaternion).invert();
      this.sun.position.copy(A.sunDir).applyQuaternion(_q).multiplyScalar(5);
      // im Schatten (Haus, Baum, Hang) fällt kein direktes Sonnenlicht auf Waffe und Arme
      const echt = G.schatten && G.schatten.an;   // Schatten der Umgebung liest das Material selbst (schatten.js); nur auf der niedrigsten Stufe entscheidet eine einzelne Sichtlinie
      if (echt) this.shadeTarget = this.shade = 1; else if ((this.shadeT = (this.shadeT || 0) - dt) <= 0) { this.shadeT = 0.12; const c = G.camera.position, sd = A.sunDir; this.shadeTarget = G.world.raycast(c.x, c.y, c.z, sd.x, sd.y, sd.z, 150, 'sight') ? 0.05 : 1; }
      this.shade = (this.shade ?? 1) + ((this.shadeTarget ?? 1) - (this.shade ?? 1)) * Math.min(1, dt * 7);
      this.sun.color.copy(A.sunCol); this.sun.intensity = this.shade;
      // Umgebungslicht und Spiegelungen aus dem Himmel der Karte, in die Blickrichtung gedreht
      if (this.scene.environment !== A.envMap) { this.scene.environment = A.envMap; this.scene.environmentIntensity = G.scene.environmentIntensity * 0.9; this.hemi.intensity = 0; this.fill.intensity = 0.42; this.fill.color.set(0xf1f2f4); this.fill.position.set(-0.8, 0.9, 1.2); }   // leichte Aufhellung von der Kameraseite: die Waffe bleibt lesbar
      _e2.setFromQuaternion(G.camera.quaternion, 'YXZ'); this.scene.environmentRotation.set(-_e2.x, -_e2.y, -_e2.z, 'YXZ');
      if (G.night) { this.fill.intensity = 0.05; const F = G.flashlight; this.spill.intensity = F ? F.k * F.adapt * (0.035 + 0.6 / (1 + (F.weit / 1.7) ** 2)) : 0; }   // nachts keine Aufhellung, nur das zurückgeworfene Lampenlicht: vor einer nahen Wand viel, ins Freie fast nichts
      GLASLICHT.setScalar(G.night ? 0.02 : 1);
    }
    // --- Federn: Mausträgheit, Landung, Rückstoß
    const tr = 0.0042 * (1 - s.adsT * 0.6) * (1 - 0.35 * (G.settings.kamera ?? 2)); this.lagS.v.y += -Input.mouse.dx * tr; this.lagS.v.x += -Input.mouse.dy * tr;   // mit der Körperkamera führt die Waffe, statt nachzuhängen (player.js, _nachziehen)
    if (ctx.landed) this.landS.v.y -= Math.min(1.2, ctx.landed * 0.11);
    for (let i = this.cyc.length - 1; i >= 0; i--) { const e = this.cyc[i]; if ((e.t -= dt) > 0) continue; this.cyc.splice(i, 1); this.kickP.v.z += e.z * Math.sqrt(this.kickP.k) * (1 - s.adsT * 0.3); this.kickR.v.x += e.r * Math.sqrt(this.kickR.k) * (1 - s.adsT * 0.5); }
    this.load = Math.max(0, this.load - dt * 3.2);
    this.posS.update(dt); this.rotS.update(dt); this.lagS.update(dt); this.landS.update(dt); this.kickP.update(dt); this.kickR.update(dt); this.buzz.update(dt);
    // --- Nachladen / Repetieren / Pumpen
    const model = d.model;
    const reloading = w.reloading;
    if (reloading) {
      const t = clamp(1 - w.reloadT / w.reloadTotal, 0, 1);
      const c = { model, ud, dur: w.reloadTotal, empty: w.mag === 0 && !w.shellMode, blend: 1 };
      if (w.shellMode) { this.shellBlend = Math.min(1, (this.shellBlend || 0) + dt * 6); c.blend = this.shellBlend; patrone(t, c, o); }
      else if (model === 'revolver') revolver(t, c, o);
      else if (model === 'rpg') launcherReload(t, c, o);
      else if (model === 'law') rohr(t, c, o);
      else spiele(plan(model, ud, c.dur, c.empty), t, c.dur, o);
      if (o.tubeThrow && !this.thrown) { this.thrown = true; this.throwTube(g); }
      if (o.magAb && !this.magDropped && parts.mag) { this.magDropped = true; this.dropMagazine(parts.mag); }
      if (o.ejectAll && !this.ejected) { this.ejected = true; for (let i = 0; i < 6; i++) this.ejectCasingRevolver(); }
    } else {
      this.magDropped = false; this.ejected = false; this.thrown = false;
      if (this.shellBlend > 0) { this.shellBlend = Math.max(0, this.shellBlend - dt * 5); patrone(1, { model, ud, dur: 1, blend: this.shellBlend }, o); o.shell = null; o.hand = null; }
      if (w.cycleT > 0) {
        const c = 1 - w.cycleT / (d.bolt || d.pump);
        if (d.bolt) { boltCycle(c, o, ud); if (c > 0.42 && !this.boltEject) { this.boltEject = true; this.ejectCasing(); } }
        if (d.pump) { pumpCycle(c, o); if (c > 0.4 && !this.boltEject) { this.boltEject = true; this.ejectShell(); } }
      } else this.boltEject = false;
    }
    // --- Verschluss / Schlitten beim Schuss, offen bei leerem Magazin
    this.boltT = Math.max(0, this.boltT - dt);
    const blow = this.boltT > 0 ? Math.sin((1 - this.boltT / 0.065) * Math.PI) : 0;
    const locked = w.mag === 0 && !reloading;
    if (parts.bolt && !d.bolt && !d.pump) o.boltZ = Math.max(o.boltZ, locked ? 0.03 : blow * 0.034);
    if (parts.slide) o.slide = Math.max(o.slide, locked ? 0.028 : blow * 0.03);
    this.trig = Math.max(ctx.firing ? 0.6 : 0, this.trig - dt * 8);
    this.drumRot += (this.drumTarget - this.drumRot) * Math.min(1, dt * 22);
    // --- Basispose: Hüfte <-> Zielen
    const hip = HIP[model] || HIP.def, a = s.adsT;
    const sy = (ud.sightY || 0.1) + (ud.reticle ? 0 : EYE_UP[model] || 0);
    let px = lerp(hip[0], -(ud.sightX || 0), a), py = lerp(hip[1], -sy, a), pz = lerp(hip[2], (ADS_Z[d.mesh] || ADS_Z[model] || -0.3) + (OPTIC_PULL[ud.optic] || 0), a);
    let rx = 0, ry = 0.045 * (1 - a), rz = 0;
    if (this.stabT > 0 && (this.stabT += dt) >= angriff(this.stabKind).dauer) this.stabT = 0;
    const kn = model === 'knife' ? messer({ art: this.stabKind, t: this.stabT > 0 ? this.stabT : -1, lauf: this.sprintT || 0, ph: ctx.bob, gehen: ctx.bobAmt, zeit: G.time }, this.kn) : null; if (kn) px = py = pz = ry = 0;   // Messer: Haltung und Hiebe kommen aus nahkampf.js, hier nur noch die Trägheit
    // Bewegung: Achter-Wippen, Seitneigung, Atmung
    const bobA = ctx.bobAmt * (1 - a * 0.97), ph = ctx.bob;   // im Anschlag bleibt das Visier ruhig in der Bildmitte
    // Waffe folgt dem Körper mit etwas Verzug: pendelt zum Standbein, sackt beim Aufsetzen nach und federt zurück
    const still = 1 - a * 0.97; this.stepLag = lerp(this.stepLag || 0, ctx.stepUp || 0, Math.min(1, dt * 11));
    px += Math.sin(ph - 0.45) * 0.012 * bobA; py += (this.stepLag - (ctx.stepUp || 0)) * 0.7 * still + (ctx.stepY || 0) * 0.75 * still - 0.004 * bobA;
    rz += Math.sin(ph - 0.45) * 0.022 * bobA; ry += Math.sin(ph - 0.7) * 0.009 * bobA; rx += (ctx.stepY || 0) * 1.1 * still;
    this.strafe = lerp(this.strafe, ctx.lateral, Math.min(1, dt * 6));
    rz += -this.strafe * 0.012 * (1 - a * 0.7); px += -this.strafe * 0.003;
    const br = Math.sin(G.time * 1.5) * (1 - a * 0.95);
    py += br * 0.0016; rx += br * 0.004;
    // Sprinten
    this.sprintT = lerp(this.sprintT || 0, ctx.sprint ? 1 : 0, Math.min(1, dt * 7));
    const spr = kn ? 0 : this.sprintT, pist = model === 'pistol' || model === 'revolver';
    px += spr * (pist ? -0.03 : 0.04); py += spr * (pist ? -0.12 : -0.05) + spr * Math.abs(Math.sin(ph)) * 0.02; pz += spr * 0.05;
    rx += spr * (pist ? -0.9 : -0.32); ry += spr * (pist ? 0.1 : 0.75); rz += spr * (pist ? 0.2 : 0.4) + spr * Math.sin(ph) * 0.06;
    // Liegen: Waffe tiefer, Zweibein ausklappen
    const prone = s.stance === 'prone' ? 1 : 0;
    this.bipod = lerp(this.bipod, prone, Math.min(1, dt * 5));
    py -= this.bipod * 0.012 * (1 - a); if (parts.bipodL) py += (this.zb || 0) * 0.035 * (1 - a);   // auf dem Zweibein liegt die Waffe höher
    // Wand vor der Mündung -> Waffe hochnehmen
    const cam = G.camera; cam.getWorldDirection(_a);
    const hit = G.world.raycast(cam.position.x, cam.position.y, cam.position.z, _a.x, _a.y, _a.z, 1.0, 'solid', null, false);
    this.wallT = lerp(this.wallT, hit && !reloading && model !== 'knife' ? clamp(1 - hit.t / (d.launcher ? 1.0 : 0.9), 0, 1) : 0, Math.min(1, dt * 8));
    rx += this.wallT * 0.75; py -= this.wallT * 0.05; pz += this.wallT * 0.08; ry -= this.wallT * 0.15;
    // Wegstecken / Ziehen
    if (this.holster > 0) {
      this.holster += dt / 0.2;
      if (this.holster >= 1) { const i = this.switchTo; this.holster = 0; this.switchTo = -1; P.finishSwitch(i); return; }
    }
    const hol = Math.min(1, Math.max(this.holster, s.drawT > 0 ? s.drawT / 0.45 : 0));
    const he = hol * hol * (3 - 2 * hol);
    py -= he * 0.28; rx -= he * 0.9; rz += he * 0.35;
    // Granatwurf: Waffe an den Riemen, Granate holen, Ring ziehen, ausholen (gedrückte Taste hält an), werfen
    let wf = null, los = false;
    if (this.throwT > 0) {
      const t0 = this.throwT; this.throwT += dt; if (this.halten && t0 <= WURF.halt && this.throwT > WURF.halt) this.throwT = WURF.halt; const t = this.throwT;
      if (t0 < WURF.ring && t >= WURF.ring) { this.lagS.v.y += 0.25; P.punch.vr -= 0.05; if (G.audio) { const c = G.camera.position; G.audio.pin(c.x, c.y, c.z); } }
      if (t0 < WURF.halt + 0.06 && t >= WURF.halt + 0.06) { P.punch.vp -= 0.35; P.punch.vr += 0.22; if (G.audio && G.audio.knife) G.audio.knife('swing'); }   // Oberkörper geht mit
      los = t0 < WURF.los && t >= WURF.los;
      if (t >= WURF.ende) this.throwT = 0; else { wf = wurf(t, G.time, this.wf); const w = wf.waffe; px += w[0]; py += w[1]; pz += w[2]; rx += w[3]; ry += w[4]; rz += w[5]; }
    }
    this.wurfAn = !!wf;
    // Feuermodus-Wechsel
    if (this.modeT > 0) { this.modeT -= dt; rz += Math.sin((1 - this.modeT / 0.25) * Math.PI) * 0.12; if (parts.selector) parts.selector.rotation.z = (w.mode ? 1 : 0) * 0.8; }
    // im Dauerfeuer drückt es die Waffe tiefer in die Schulter, der Schütze lehnt sich dagegen
    { const q = this.load * this.load; pz += q * this.rec.back * 0.32 * (1 - a * 0.35); py -= q * 0.004 * (1 - a); rx -= q * 0.012 * (1 - a); }
    // --- Zusammensetzen
    const L = this.lagS.x, R2 = this.rotS.x, Pp = this.posS.x;
    const K = this.kickP.x, KR = this.kickR.x, B = this.buzz.x;
    this.pivot.position.set(px + o.px + Pp.x + K.x + L.y * 0.02, py + o.py + Pp.y + K.y + B.y + this.landS.x.y * 0.06, pz + o.pz + Pp.z + K.z + B.z);
    const bx = rx + o.rx + L.x * 0.5 + this.landS.x.y * 0.4, by = ry + o.ry + L.y * 0.6, bzr = rz + o.rz + L.y * 0.4;
    this.versatz.copy(this.pivot.position); this.schwank = this.schwank || new THREE.Vector3(); this.schwank.set(L.y * 0.02 + (ctx.bobAmt || 0) * Math.sin(ph - 0.45) * 0.008, this.landS.x.y * 0.06 - (ctx.bobAmt || 0) * Math.abs(Math.sin(ph)) * 0.006, 0);
    this.pivot.rotation.set(bx + R2.x + KR.x, by + R2.y + KR.y, bzr + R2.z + KR.z, 'YXZ');
    // Hochschlag um die Schulter statt um die Waffenmitte: Drehpunkt bleibt (zu 80 %) stehen, die Mündung steigt
    const pv = PIVOT[model] || PIVOT.rifle;
    _qa.setFromEuler(_ea.set(bx, by, bzr, 'YXZ')); _qb.copy(this.pivot.quaternion);
    _pv.set(pv[0], pv[1], pv[2]).applyQuaternion(_qa); _pw.set(pv[0], pv[1], pv[2]).applyQuaternion(_qb);
    this.pivot.position.addScaledVector(_pv.sub(_pw), 0.8); if (kn) { this.pivot.position.add(kn.pos); this.pivot.quaternion.multiply(kn.quat); }
    // Lage des Okulars zum Auge (für den Schattenrand im Zielfernrohr): Versatz aus der Grundlage im Anschlag plus Kippung
    this.eyeOff = this.eyeOff || new THREE.Vector2();
    this.eyeOff.set(this.pivot.position.x + this.pivot.rotation.y * 0.05, this.pivot.position.y + sy - this.pivot.rotation.x * 0.05);
    // --- bewegliche Teile
    const set = (p, dx, dy, dz) => { if (p) p.position.set(p.userData.home.x + dx, p.userData.home.y + dy, p.userData.home.z + dz); };
    set(parts.bolt, 0, 0, o.boltZ); if (parts.bolt && d.bolt) parts.bolt.rotation.z = o.boltRot;
    set(parts.slide, 0, 0, o.slide); set(parts.charge, 0, 0, o.charge); if (parts.charge) parts.charge.rotation.z = (parts.charge.userData.homeRot ? parts.charge.userData.homeRot.z : 0) - (o.chargeRot || 0) * Math.sign(parts.charge.userData.home.x || -1); set(parts.pump, 0, 0, o.pump);
    if (parts.cover) parts.cover.rotation.x = o.cover;
    if (parts.trigger) parts.trigger.rotation.x = this.trig * 0.35;
    if (parts.hammer) parts.hammer.rotation.x = d.revolver ? -this.trig * 0.8 : (this.boltT > 0 ? -0.6 : 0);
    if (parts.drum) { set(parts.drum, -0.03 * o.drum, -0.012 * o.drum, 0); parts.drum.rotation.z = this.drumRot + o.drum * 0.4; }
    if (parts.bipodL) {   // Zweibein: im Liegen ausklappen, Füße auf den Boden vor dem Schützen
      const auf = prone && !(this.holster > 0) ? 1 : 0, alt = this.zb || 0; this.zb = clamp(alt + (auf ? dt / 0.55 : -dt / 0.4), 0, 1);
      if (alt < 0.68 && this.zb >= 0.68 && auf && G.audio) G.audio.click();
      // ruhig liegend: die linke Hand geht vom Vorderschaft an den Kolben (die Waffe steht ja auf dem Zweibein)
      const still = this.zb > 0.6 && !reloading && !wf && !o.lh && !o.hand && Math.hypot(s.vel.x, s.vel.z) < 0.15;
      this.zbH = clamp((this.zbH || 0) + (still ? dt / 0.45 : -dt / 0.3), 0, 1); if (this.zbH > 0 && !o.lh && !o.hand && !wf && ud.fore) { const u = this.zbH * this.zbH * (3 - 2 * this.zbH), G0 = ud.grip; o.lh = new THREE.Vector3(lerp(ud.fore.x, G0.x, u), lerp(ud.fore.y, G0.y - 0.02, u) - Math.sin(u * Math.PI) * 0.09, lerp(ud.fore.z, G0.z + 0.17, u)); }
      if (this.zb > 0 || alt > 0) {
        cam.getWorldDirection(_a); const nick = Math.asin(clamp(_a.y, -1, 1)), h = parts.bipodL.userData.home; g.updateWorldMatrix(true, false); _b.set(0, h.y, h.z).applyMatrix4(g.matrixWorld);
        const fern = -_b.z, gy = G.world.groundHeight(cam.position.x + _a.x * fern, cam.position.z + _a.z * fern, cam.position.y);
        stelleZweibein(parts, this.zb, cam.position.y - gy + _b.y * Math.cos(nick) + fern * Math.sin(nick), nick + this.pivot.rotation.x);
      }
    }
    if (parts.mag) {
      if (reloading && o.mag) { const M = o.mag; set(parts.mag, M[0], M[1], M[2]); parts.mag.rotation.set(M[3], M[4], M[5]); parts.mag.visible = o.magVis; }
      else if (reloading && o.magOut) { set(parts.mag, -o.magDrop * 0.15, -o.magDrop, o.magDrop * 0.2); parts.mag.rotation.x = -o.magDrop * 2 + o.magRot; parts.mag.visible = o.magDrop < 0.6; }
      else if (reloading && o.newMag) { set(parts.mag, 0, o.magIn, -o.magIn * 0.15 + o.magZ); parts.mag.rotation.x = o.magIn * 0.6 + o.magRot; parts.mag.visible = true; }
      else if (reloading && o.magRot) { set(parts.mag, 0, 0, 0); parts.mag.rotation.x = o.magRot; }   // AK: altes Magazin nach vorn herausdrehen
      else if (reloading && !o.magOut && !o.newMag && w.reloadT < w.reloadTotal * 0.9 && (model !== 'revolver' && model !== 'shotgun')) { parts.mag.visible = w.reloadT > w.reloadTotal * 0.6; set(parts.mag, 0, 0, 0); parts.mag.rotation.x = 0; }
      else { set(parts.mag, 0, 0, 0); parts.mag.rotation.set(0, 0, 0); parts.mag.visible = true; }
    }
    if (parts.shell) { parts.shell.visible = !!o.shell; if (o.shell) { parts.shell.position.copy(o.shell); if (o.shellR) parts.shell.rotation.set(o.shellR[0], o.shellR[1], 0); } }
    if (parts.rocket) { const show = reloading ? !!o.rocketVis : w.mag > 0; parts.rocket.visible = show; const f = o.rocketOff; set(parts.rocket, f ? f.x : 0, f ? f.y : 0, f ? f.z : 0); }
    if (parts.rohre) { this.dreh = ((this.dreh || 0) + (w.spin || 0) * dt * 35) % (Math.PI * 2); parts.rohre.rotation.z = -this.dreh; if (G.audio) G.audio.motor('ich', null, w.spin || 0); }   // Läufe drehen mit der Drehzahl des Motors
    if (ud.zellen) {   // Vierfachwerfer: leere Rohre ohne Rakete, die Mündung wandert zum nächsten Rohr
      const voll = reloading && o.neuDa ? 4 : w.mag, n = ud.zellen.length, m = ud.zellen[Math.min(n - 1, n - Math.max(1, w.mag))].userData.home, M = parts.mag;
      ud.zellen.forEach((q, i) => { const h = q.userData.home, zu = ud.magWell; q.visible = i >= n - voll && M.visible; q.position.copy(_a.set(h.x - zu.x, h.y - zu.y, h.z - zu.z).applyEuler(M.rotation)).add(M.position); q.rotation.copy(M.rotation); });
      ud.muzzle.position.x = m.x; ud.muzzle.position.y = m.y;
    }
    if (this.loader) { this.loader.visible = !!o.loader; if (o.loader) this.loader.position.copy(o.loader); }
    // --- Arme (IK)
    g.visible = !(wf && wf.weg); this.root.updateMatrixWorld(true);
    this.placeHands(g, ud, model, o, parts, wf); this.wurfTeile(wf, los);
    // --- Mündungsfeuer
    this.flashT = Math.max(0, this.flashT - dt);
    const fl = this.flashT > 0;
    if (this.vf.t > 0) { ud.muzzle.getWorldPosition(this.vf.p); this.vf.d.set(0, 0, -1).transformDirection(g.matrixWorld); }
    this.vf.update(dt);
    // heißgeschossener Lauf: nach längeren Feuerstößen steigen dünne Rauchfäden aus der Mündung (in der Welt, hinter der Ego-Waffe)
    this.heat = Math.max(0, this.heat - dt * (0.6 + this.heat * 0.08));
    if (this.heat > 5 && G.time - (w.lastShot || 0) > 0.25 && (this.wispT -= dt) <= 0) {
      this.wispT = rand(0.05, 0.12);
      const p = this.zurWelt(ud.muzzle.getWorldPosition(_c));
      G.effects.barrelWisp(p.x, p.y + 0.02, p.z, Math.min(1.4, (this.heat - 5) / 10 + 0.4));
    }
    this.flashLight.intensity = Math.max(0, this.flashLight.intensity - dt * 120);
    this.updateCasings(dt);
    this.updateReticle(g, ud, a);
    this.root.visible = !ctx.scoped;
    // Im Anschlag wird auch die Waffe herangezoomt: das Visier erscheint so groß wie beim Bullpup-Gewehr (Korn 0,36 m vor dem Auge) –
    // aus dem Abstand des vordersten Visierteils zum Auge folgt der Bildwinkel der Waffenansicht
    let vf = 46 * (1 - (1 - Math.min(1, d.adsFov || 0.8)) * 0.3);
    if (d.sight === 'none') vf = 50; else if (d.sight !== 'scope') { const D = -((ADS_Z[d.mesh] || ADS_Z[model] || -0.3) + (OPTIC_PULL[ud.optic] || 0) + (ud.sightZ ?? -0.3)); vf = Math.max(d.launcher ? 40 : model === 'shotgun' ? 32 : 24, Math.min(vf, ud.optic ? 36 : 2 * Math.atan(VM_SIGHT / Math.max(0.2, D)) * 180 / Math.PI)); }
    this.cam.fov = lerp(56, vf, a);
    this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix();
  }

  /** Granate in der rechten, gezogener Ring in der linken Hand; beim Loslassen übernimmt die Welt */
  wurfTeile(wf, los) {
    const typ = this.throwType, n = this.nades[typ], h = this.arms.r.hand.root, l = this.arms.l.hand.root, alt = this.ringArt || 0, P = n.userData.parts, r = this.ring, s = this.splint; this.nades.frag.visible = this.nades.smoke.visible = r.visible = s.visible = false; this.ringArt = wf ? wf.ring : 0; if (!wf && !los) return;
    n.quaternion.copy(h.quaternion).multiply(NADE_Q); n.position.copy(NADE_O).applyQuaternion(h.quaternion).add(h.position); n.updateMatrix(); n.visible = !!(wf && wf.nade && wf.rechts); P.ring.visible = P.splint.visible = false;
    if (wf && wf.links && wf.rechts && wf.ring < 2) {
      l.updateMatrix(); P.ring.updateMatrix(); P.splint.updateMatrix(); r.visible = s.visible = true;
      r.matrix.multiplyMatrices(l.matrix, ringLage()); if (wf.haken < 1) { _m.multiplyMatrices(n.matrix, P.ring.matrix); _m.decompose(_a, _qa, _b); r.matrix.decompose(_c, _qb, _b); r.matrix.compose(_a.lerp(_c, wf.haken), _qa.slerp(_qb, wf.haken), _b); }   // der Finger richtet den hängenden Ring auf
      if (wf.ring === 1) { if (alt !== 1) this.splintRel.copy(r.matrix).invert().multiply(n.matrix).multiply(P.splint.matrix); s.matrix.multiplyMatrices(r.matrix, this.splintRel); } else s.matrix.multiplyMatrices(n.matrix, P.splint.matrix);
    }
    if (!los) return; const cam = G.camera, k = Math.tan(cam.fov * Math.PI / 360) / Math.tan(this.cam.fov * Math.PI / 360);   // die Welt hat einen anderen Bildwinkel als die Ego-Ansicht: gleiche Stelle im Bild
    const p = h.position.clone().applyMatrix4(this.cam.matrixWorldInverse); p.x *= k; p.y *= k; this.P.nadeLos(typ, cam.localToWorld(p), new THREE.Quaternion().copy(this.cam.quaternion).invert().premultiply(cam.quaternion).multiply(n.quaternion));
  }

  /** Punkt aus dem Raum der Ego-Waffe in die Welt (die Waffenkamera kann gegen die Weltkamera gedreht sein, player.js _nachziehen) */
  zurWelt(p) { return G.camera.localToWorld(p.applyMatrix4(this.cam.matrixWorldInverse)); }
  /** Lage eines Teils der Ego-Waffe in der Welt */
  inWelt(o, p, q) { this.zurWelt(o.getWorldPosition(p)); q.copy(this.cam.quaternion).invert().premultiply(G.camera.quaternion).multiply(o.getWorldQuaternion(_qa)); }

  /** Leuchtabsehen weit vorn auf der Visierachse (wirkt wie im Unendlichen, das Gehäuse schneidet es auf das Fenster zu);
   *  sichtbar nur, solange das Auge nahe der Achse ist – aus der Hüfte sieht man keinen Punkt in der Luft */
  updateReticle(g, ud, a) {
    const rt = ud.reticle, m = this.ret;
    if (!rt || !this.retKind || a < 0.3) { m.visible = false; return; }
    const L = 3, D = RETICLES[this.retKind];
    rt.p.updateWorldMatrix(true, false);
    _a.copy(rt.c).applyMatrix4(rt.p.matrixWorld);                    // Fenster (Kamerakoordinaten: Auge im Ursprung)
    _b.set(0, 0, -1).transformDirection(g.matrixWorld);            // Visierachse
    _c.copy(_a).negate(); _c.addScaledVector(_b, -_c.dot(_b));     // Abstand des Auges von der Achse
    const off = _c.length(), vis = clamp((rt.r * 1.05 - off) / (rt.r * 0.45), 0, 1) * clamp((a - 0.3) / 0.4, 0, 1);
    m.visible = vis > 0.01; if (!m.visible) return;
    m.position.copy(_a).addScaledVector(_b, L); m.quaternion.copy(this.cam.quaternion);
    const S = 2 * L * Math.tan(D.ang / 2) * (this.retKind === 'holo' ? 1 : 1 + (1 - a) * 0.2); m.scale.set(S, S, 1);
    m.material.opacity = vis;
  }

  ejectCasingRevolver() {
    const ep = this.gun.userData.ejectPort;
    const wp = this.zurWelt(this.gun.localToWorld(_a.copy(ep)).clone());
    // Ausstoßerstange: alle sechs fallen mit dem Boden nach oben aus der geschwenkten Trommel
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI * rand(0.85, 1.15)).premultiply(G.camera.quaternion);
    G.effects.casing(wp, new THREE.Vector3(rand(-0.4, 0.4), rand(-1.2, -0.4), rand(-0.4, 0.4)).add(this.P.s.vel), '357', q, new THREE.Vector3(gauss() * 8, gauss() * 8, gauss() * 8));
  }
  ejectShell() { if (this.gun.userData.ejectPort) this.ejectCasing(this.def.ammo); }

}
