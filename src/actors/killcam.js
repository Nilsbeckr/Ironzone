import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { G } from '../core/context.js';
import { buildGunModel } from '../combat/guns/index.js';
import { camoTexture } from '../core/camo.js';
import { aermelstoff } from './handstoff.js';
import { Hand, gloveMaterials, rightFrame, leftFrame, frameQuat, foreArm, layFore, haltung } from './hands.js';
import { formPiece } from './body.js';
import { HIP, ADS_Z, EYE_UP } from './viewmodel.js';

// Killcam: nach dem eigenen Tod sieht man aus den Augen des Schützen – mit dessen Waffe und Armen im Bild,
// Leuchtspur des tödlichen Schusses, kurzer Zeitlupe beim Fallen und Einblendung (Name, Waffe, Entfernung, Trefferzone).

const DUR = 4.2, SLOW = 1.5;          // Echtzeit-Sekunden: Gesamtdauer, davon Zeitlupe am Anfang
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
let ENV = null;

export class Killcam {
  constructor() {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.01, 10);
    if (!ENV && G.renderer) { const pm = new THREE.PMREMGenerator(G.renderer); ENV = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    this.scene.environment = ENV; this.scene.environmentIntensity = 0.55;
    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x4a4436, 0.15));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.3); sun.position.set(0.6, 1, 0.4); this.scene.add(sun);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.active = false; this.el = document.getElementById('killcam');
  }

  /** Startet die Killcam; false, wenn es keinen sinnvollen Schützen gibt (Zone, eigene Granate, Sturz) */
  start(killer, victim, info) {
    if (!killer || killer === victim || !killer.alive || !killer.weapon) return false;
    this.killer = killer; this.victim = victim; this.info = info; this.t0 = performance.now(); this.active = true;
    const eye = killer.eyePos(new THREE.Vector3());
    this.hit = (info.point ? info.point.clone() : victim.pos.clone().setY(victim.pos.y + 1.2));
    this.dist = eye.distanceTo(this.hit);
    this.look = this.hit.clone();
    killer.root.visible = false;                         // eigener Körper würde die Kamera verdecken
    this.fov0 = G.camera.fov;
    this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix();
    // Waffe und Arme des Schützen
    this.root.clear();
    const def = killer.weapon.def, m = def.model;
    this.ads = killer.adsT > 0.5;
    this.scope = def.sight === 'scope' && this.ads;
    const g = buildGunModel(def.mesh || m, true, true, def.att), ud = g.userData;
    if (this.ads) g.position.set(0, -(ud.sightY ?? 0.1) - (ud.reticle ? 0 : EYE_UP[m] || 0), ADS_Z[m] ?? -0.3);
    else { const h = HIP[m] || HIP.def; g.position.set(h[0], h[1], h[2]); g.rotation.set(0.02, 0.04, 0); }
    this.root.add(g);
    if (!this.scope) this._arms(g, killer);
    this.root.visible = !this.scope;
    // Leuchtspur des tödlichen Schusses (Mündung -> Einschlag); beim Messer keine
    if (!def.melee) {
    const from = killer.muzzlePos ? killer.muzzlePos().clone() : eye.clone();
    if (from.distanceTo(eye) > 3) from.copy(eye);
    const L = from.distanceTo(this.hit);
    const tg = new THREE.CylinderGeometry(0.01, 0.01, L, 6, 1, true); tg.translate(0, L / 2, 0);
    this.tracer = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 1.1), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.tracer.position.copy(from); this.tracer.quaternion.setFromUnitVectors(UP, _v.subVectors(this.hit, from).normalize());
    G.scene.add(this.tracer);
    }
    // Einblendung
    const zone = { head: 'Kopftreffer', torso: 'Rumpftreffer', arm: 'Armtreffer', leg: 'Beintreffer', neck: 'Halstreffer', pelv: 'Beckentreffer' }[info.zone] || '';
    // Warum hat er dich gesehen? (ai/bot.js legt es bei jedem Schuss ab)
    const R = killer.brain && killer.brain.report, WHY = { schuss: 'dein Schuss hat dich verraten', rennen: 'du bist gerannt', bewegung: 'du hast dich bewegt', offen: 'du warst in seinem Blickfeld', schritte: 'er hat deine Schritte gehört', ruf: 'ein Kamerad hat dich gemeldet', treffer: 'du hattest ihn getroffen', pfiff: 'du hattest auf ihn geschossen', sicht: 'er hat nach dir gesucht' };
    const why = R && R.who === victim && victim.isPlayer && !def.melee ? `<em>Sah dich seit ${R.since.toFixed(1).replace('.', ',')} s · ${Math.round(Math.min(1, R.v) * 100)} % von dir sichtbar · ${WHY[R.because] || WHY.offen}</em>` : '';
    if (this.el) {
      this.el.innerHTML = (this.scope ? '<div class="kc-scope"><div class="r"></div><div class="h"></div><div class="v"></div></div>' : '') + `<div class="kc-bar top"></div><div class="kc-bar bot"></div><div class="kc-tag"><i></i>KILLCAM</div>` +
        `<div class="kc-info"><b>${killer.name}</b><span>${def.name}${zone ? ' · ' + zone : ''} · ${Math.round(this.dist)} m</span><em>Gesundheit des Schützen: ${Math.max(1, Math.round(killer.health))}</em>${why}</div>`;
      this.el.classList.remove('hidden');
    }
    G.hud && G.hud.el.hud.classList.add('killcam');
    G.timeScale = 0.25;
    return true;
  }

  _arms(g, k) {
    const ud = g.userData, camo = camoTexture(k.look ?? k.team, false, 3, true).clone(); camo.repeat.set(1, 1); camo.needsUpdate = true;
    const sleeve = aermelstoff(camo);
    if (!this.gloveM) this.gloveM = gloveMaterials();
    const model = ud.model;
    // Hände mit Fingern an Griff und Handschutz (wie in der Ego-Ansicht), Arm vom Schulterpunkt zum Handgelenk
    const arm = (F, side, shoulder, opt) => {
      const h = new Hand(side, this.gloveM); h.pose(F.r, opt);
      h.setFrame(F.o.clone().applyQuaternion(g.quaternion).add(g.position), frameQuat(F.x.clone().applyQuaternion(g.quaternion), F.y.clone().applyQuaternion(g.quaternion)));
      this.root.add(h.root);
      const A = h.wrist(new THREE.Vector3()), f = new THREE.Vector3(...shoulder).sub(A).normalize(), F0 = foreArm(side, sleeve, this.gloveM); layFore(F0, A, f, new THREE.Vector3(side * 0.7, -1, 0.2)); h.bend(f);
      const up = new THREE.Mesh(formPiece('glieder', 'aermel', false, { uv: 'zyl', mir: side < 0 }), sleeve); up.quaternion.setFromUnitVectors(UP, f); up.position.copy(A).addScaledVector(f, 0.258 + 0.29); this.root.add(F0, up);
    };
    if (ud.grip) { const R = rightFrame(ud, model); arm(R, 1, [0.3, -0.55, 0.12], haltung(R)); }
    if (ud.fore) { const F = leftFrame(ud, model); arm(F, -1, [-0.22, -0.52, 0.0], haltung(F)); }
  }

  /** pro Bild: Kamera in die Augen des Schützen, Blick auf den Einschlag/Gefallenen; danach normal weiter */
  update() {
    if (!this.active) return;
    if (G.atmo && this.scene.environment !== G.atmo.envMap) { this.scene.environment = G.atmo.envMap; this.scene.environmentIntensity = 0.8; }
    const t = (performance.now() - this.t0) / 1000, k = this.killer, cam = G.camera;
    if (t > SLOW) G.timeScale = Math.min(1, 0.25 + (t - SLOW) * 1.5);
    if (t > DUR) { this.stop(); return; }
    const eye = k.alive ? k.eyePos(_v) : _v.copy(cam.position);
    cam.position.copy(eye);
    // Blick folgt langsam dem fallenden Körper (Becken des Ragdolls liegt nahe der Spielerposition)
    _w.set(this.victim.pos.x, this.victim.pos.y + 0.5, this.victim.pos.z);
    this.look.lerp(_w, Math.min(1, (G.dt || 0.016) * 1.2));
    cam.lookAt(this.look);
    // Bildausschnitt: im Zielfernrohr/Zielen gezoomt, auf Distanz so, dass der Körper sichtbar bleibt
    const base = G.settings.fov, def = k.weapon ? k.weapon.def : null;
    let fov = this.ads && def ? base * (def.sight === 'scope' ? def.adsFov : Math.min(def.adsFov, 0.66)) : base;   // 0.66 = ADS_FOV_MAX (player.js)
    if (this.dist > 45) fov = Math.min(fov, Math.max(6, 2 * Math.atan(4.5 / this.dist) * 180 / Math.PI));
    cam.fov = fov; cam.updateProjectionMatrix();
    this.root.visible = !this.scope && fov > 22;          // bei starkem Zoom ohne Zielfernrohr: Waffe ausblenden
    if (this.tracer) this.tracer.material.opacity = Math.max(0, 0.9 - t * 0.35);
  }

  stop() {
    if (!this.active) return;
    this.active = false; G.timeScale = 1;
    if (this.killer && this.killer.alive) this.killer.root.visible = true;
    if (this.tracer) { G.scene && G.scene.remove(this.tracer); this.tracer.geometry.dispose(); this.tracer = null; }
    this.root.clear();
    if (this.el) this.el.classList.add('hidden');
    G.hud && G.hud.el.hud.classList.remove('killcam');
    G.camera.fov = this.fov0 || G.settings.fov; G.camera.updateProjectionMatrix();
  }
}
