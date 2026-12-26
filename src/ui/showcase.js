import * as THREE from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildGunModel } from '../combat/guns/index.js';
import { WEAPONS } from '../combat/weapons.js';
import { AMMO } from '../combat/ballistics.js';
import { effDef, attKey } from '../combat/attachments.js';
import { GLASLICHT } from '../combat/guns/sights.js';
import { raumlicht } from './icons.js';

// Startbildschirm: dunkles Studio mit Drehteller, die detaillierten Waffenmodelle wechseln sich ab (Überblendung),
// Staub schwebt im Scheinwerferlicht, die Kamera kreist langsam. Rendert in den Hauptcanvas hinter dem Menü.

const ORDER = ['sturmgewehr', 'minigun', 'ak', 'polymergewehr', 'kampfgewehr', 'leisegewehr', 'modulgewehr', 'pdw', 'bullpup', 'vierfachwerfer', 'mp', 'autoflinte', 'mg', 'dmr', 'sniper', 'amr', 'schrot', 'pistole', 'reihenpistole', 'schwerepistole', 'revolver'];
const HOLD = 6.5;   // Sekunden je Waffe

export class Showcase {
  constructor(renderer) {
    this.renderer = renderer;
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0d12);
    scene.fog = new THREE.FogExp2(0x0a0d12, 0.19);
    scene.environment = raumlicht(renderer);
    scene.environmentIntensity = 0.45;
    this.cam = new THREE.PerspectiveCamera(22, innerWidth / innerHeight, 0.05, 30);
    // Licht: warmer Hauptscheinwerfer von oben, kühles Gegenlicht, schwaches Füllicht
    const key = new THREE.SpotLight(0xffe2b8, 38, 9, 0.5, 0.65, 1.6); key.position.set(0.8, 3.2, 1.2); key.target.position.set(0, 0.25, 0); scene.add(key, key.target);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005;
    const rim = new THREE.DirectionalLight(0x7fb4ff, 1.4); rim.position.set(-2, 1.4, -2.5); scene.add(rim);
    scene.add(new THREE.HemisphereLight(0x8090a8, 0x0a0a0c, 0.35));
    // Drehteller: dunkle Scheibe mit Leuchtring
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.06, 64), new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.35, metalness: 0.6 }));
    disc.receiveShadow = true; disc.position.y = -0.03; scene.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.975, 0.006, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.44, 0.34), toneMapped: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.001; scene.add(ring);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.MeshStandardMaterial({ color: 0x0c0f13, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.06; floor.receiveShadow = true; scene.add(floor);
    // Schwebender Staub im Licht
    const N = 420, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 4; pos[i * 3 + 1] = Math.random() * 2.4; pos[i * 3 + 2] = (Math.random() - 0.5) * 4; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffe7c0, size: 0.008, transparent: true, opacity: 0.55, depthWrite: false }));
    scene.add(this.dust);
    this.turn = new THREE.Group(); this.turn.position.y = 0.36; scene.add(this.turn);
    this.idx = -1; this.t = 0; this.fade = 1; this.next();
  }

  /** bestimmte Waffe zeigen und stehen lassen (Waffenkammer) */
  show(id, att = null) {
    const i = ORDER.indexOf(id), k = attKey(effDef(WEAPONS[id] || {}, att).att);
    if (i < 0 || (this.hold && this.current && this.current.id === id && this.current.key === k)) return;
    const same = this.hold && this.current && this.current.id === id;   // nur Aufsatz gewechselt: nicht neu einschweben, Drehung beibehalten
    this.idx = i - 1; if (!same) this.t = 0; this.hold = true; this.att = att; this.next();
  }

  /** nächste Waffe auf den Drehteller (Länge auf ca. 1,2 m skaliert, damit Pistole und Barrett gleich groß wirken) */
  next() {
    this.idx = (this.idx + 1) % ORDER.length;
    const id = ORDER[this.idx], att = this.hold ? this.att : null, def = effDef(WEAPONS[id], att);
    this.turn.clear();
    const g = buildGunModel(def.mesh || def.model, true, true, def.att || null);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const box = new THREE.Box3().setFromObject(g), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    // Maßstab nach der Grundwaffe (ein Schalldämpfer verlängert die Waffe sichtbar, statt sie zu verkleinern)
    const base = def.att ? new THREE.Box3().setFromObject(this.bare(id)).getSize(new THREE.Vector3()).z : size.z;
    const k = Math.min(1.02 / Math.max(base, 0.2), 3.6);
    g.scale.setScalar(k); g.position.set(-c.x * k, -c.y * k, -c.z * k);
    this.turn.add(g); this.gun = g;
    this.current = { id, def, key: attKey(def.att), ammo: AMMO[def.ammo] ? AMMO[def.ammo].name : def.ammo, len: size.z };
    this.onChange && this.onChange(this.current);
  }

  bare(id) { this.bares = this.bares || {}; return this.bares[id] || (this.bares[id] = buildGunModel(WEAPONS[id].mesh || WEAPONS[id].model, false)); }

  /** Gefecht beginnt: großes Zwischenbild freigeben (bis 150 MB) */
  ruhe() { if (this.rt) { this.rt.dispose(); this.rt = null; } }

  render(dt) {
    this.t += dt; GLASLICHT.setScalar(1);   // Visierglas hell, auch nach einer Nachtkarte
    if (this.t > HOLD && !this.hold) { this.t = 0; this.next(); }
    // Überblenden: am Anfang aus der Tiefe einschweben, am Ende abtauchen
    const a = Math.min(1, this.t / 0.6), b = this.hold ? 1 : Math.min(1, (HOLD - this.t) / 0.5), e = Math.min(a, b);
    this.turn.scale.setScalar(0.85 + 0.15 * e); this.turn.position.y = 0.36 - (1 - e) * 0.25;
    // ruhiges Schwenken um die Seitenansicht (Mündung nach rechts), mal schräg von vorn, mal von hinten
    this.turn.rotation.y = -Math.PI / 2 + Math.sin(this.t * 0.42 + 0.6) * 0.75;
    this.turn.rotation.z = Math.sin(this.t * 0.8) * 0.03;
    const T = performance.now() / 1000, cam = this.cam;
    cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
    // Kamera rechts neben dem Menü: Waffe bei ca. 70 % der Bildbreite und etwas über der Mitte (über der Infotafel)
    cam.position.set(Math.sin(T * 0.07) * 0.35 + 0.1, 1.1 + Math.sin(T * 0.11) * 0.06, 3.4);
    cam.lookAt(-0.3 * Math.min(1.9, cam.aspect), 0.1, 0);
    const p = this.dust.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * 0.03; if (y > 2.4) y = 0; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(T * 0.5 + i) * dt * 0.01); }
    p.needsUpdate = true;
    // in einen 4×-MSAA-Puffer zeichnen und mit Tonwertkorrektur ausgeben (die Leinwand selbst hat keine Kantenglättung)
    const r = this.renderer, sz = r.getDrawingBufferSize(new THREE.Vector2()).multiplyScalar(Math.min(1, 1.5 / r.getPixelRatio())).floor();   // Menü: höchstens 1,5-fache Pixeldichte (4×-MSAA in voller Retina-Größe kostet unnötig viel)
    if (!this.rt || this.rt.width !== sz.x || this.rt.height !== sz.y) { if (this.rt) this.rt.dispose(); this.rt = new THREE.WebGLRenderTarget(sz.x, sz.y, { type: THREE.HalfFloatType, samples: 4 }); if (!this.out) { this.out = new OutputPass(); this.out.renderToScreen = true; } }
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, cam); this.out.render(r, null, this.rt);
  }
}
