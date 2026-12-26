import * as THREE from 'three';
import { G } from '../core/context.js';

// Nacht im Monster-Modus: Mond statt Sonne, dunkler, bläulicher Dunst, kürzere Sicht. Licht spendet fast nur die Lampe an der Waffe:
// ein Scheinwerfer mit Reflektorbild (Hotspot, Ringe, Streulicht) und echten Schatten, der dort hinzeigt, wohin die Waffe zeigt
// (beim Sprinten gesenkt, beim Nachladen verkantet, mit leichter Trägheit beim Herumschwenken).

/** Nachtfassung der Kartenumgebung */
export function nightEnv(env, map) {
  const horror = map && map.id === 'horror', sd = env.sunDir;
  const az = Math.atan2(sd[2], sd[0]) + Math.PI * 0.85, el = horror ? 0.5 : 0.62;   // Mond in einer anderen Himmelsrichtung als die Tagessonne
  return {
    ...env, night: true, skyImg: null,
    sunDir: [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)],
    sunI2: horror ? 0.36 : 0.42, moonCol: 0x9fb6ff,   // Mondlicht zeigt nur Umrisse; was man sehen will, muss man anleuchten
    fog: horror ? 0x070b10 : 0x0a0f16, hazeI: 1, bergSicht: horror ? 520 : 900,
    fogFar: Math.min(env.fogFar, horror ? 62 : 120),
    zenith: horror ? 0x020308 : 0x02040b, clouds: horror ? 0.62 : 0.45, cirrus: 0.25,
    envI: horror ? 0.95 : 1.0, exposure: (env.exposure ?? 0.62) * 1.3,
    hemiGround: 0x141a14, snow: (env.snow ?? 0.6) * 0.5,
  };
}

/** Lichtbild des Reflektors: heller Kern, ein Ring vom Reflektor, weiches Streulicht, zum Rand hin wärmer */
function beamTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), img = x.createImageData(S, S), d = img.data;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = (i + 0.5) / S * 2 - 1, v = (j + 0.5) / S * 2 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u);
    let k = 0.72 * Math.exp(-((r / 0.15) ** 2)) + 0.24 * Math.exp(-((r / 0.36) ** 2)) + 0.1 * (1 - r * r * 0.8) + 0.03 * Math.exp(-(((r - 0.27) / 0.035) ** 2));   // enger Kern, weicher Hof, breites Streulicht
    k *= 1 + 0.035 * Math.sin(a * 7 + r * 9) * Math.min(1, r * 3);   // kleine Unregelmäßigkeiten des Reflektors
    { const t = Math.max(0, Math.min(1, (r - 0.5) / 0.5)); k *= 1 - t * t * (3 - 2 * t); }
    const w = Math.min(1, r * 1.4);
    d[(j * S + i) * 4] = Math.min(255, k * 255 * (0.97 + 0.03 * w)); d[(j * S + i) * 4 + 1] = Math.min(255, k * 255 * (0.97 - 0.02 * w)); d[(j * S + i) * 4 + 2] = Math.min(255, k * 255 * (0.95 - 0.08 * w)); d[(j * S + i) * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;   // Werte sind schon linear (sonst würde das Streulicht fast schwarz)
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
/** Lampe an der Waffe des Spielers */
export class Flashlight {
  constructor(scene, quality = 2) {
    const L = this.light = new THREE.SpotLight(0xfff3e2, 0, 85, 0.66, 0.9, 1.5);   // flacherer Abfall: nahe Gegner nicht weiß überstrahlt (keine Belichtungsautomatik)
    L.map = beamTexture();
    L.castShadow = true;
    const n = quality >= 3 ? 2048 : quality >= 1 ? 1024 : 512;
    L.shadow.mapSize.set(n, n); L.shadow.camera.near = 0.25; L.shadow.camera.far = 45; L.shadow.bias = -0.00012; L.shadow.normalBias = 0.025; L.shadow.radius = 2;
    scene.add(L, L.target);
    this.on = true; this.k = 0; this.dir = new THREE.Vector3(0, 0, -1); this.pos = new THREE.Vector3(); this.flick = 0; this.adapt = 1; this.weit = 30;   // weit: Entfernung der angestrahlten Fläche (m)
    this.power = 300;   // Lichtstärke im Kern (bei Abfall 1,5: ~4 in 13 m wie physikalisch 700 cd)
  }
  toggle() { this.on = !this.on; if (G.audio) G.audio.click(); }
  /** Lage aus der Ego-Waffe übernehmen: Linse und Laufrichtung im Raum der Waffenkamera -> Welt */
  update(dt, player) {
    const L = this.light, cam = G.camera, alive = player && player.s.alive;
    this.k += ((this.on && alive ? 1 : 0) - this.k) * Math.min(1, dt * 75);   // eine LED ist sofort an und sofort aus
    // Flackern selten und kurz (Wackelkontakt bei harten Stößen)
    if (this.flick > 0) this.flick -= dt;
    L.intensity = this.power * this.k * this.adapt * (this.flick > 0 ? 0.25 + 0.75 * (Math.sin(G.time * 90) > 0 ? 1 : 0) : 1);
    L.shadow.autoUpdate = this.k > 0.01;
    if (!alive) return;
    const vm = player.vm, lens = vm && vm.lightLens, want = _b;
    if (lens && vm.root.visible) {
      // Waffenkamera steht im Ursprung und blickt nach -Z: deren Raum = Kameraraum der Welt
      vm.cam.updateMatrixWorld(); _m.copy(vm.cam.matrixWorld).invert();
      lens.updateWorldMatrix(true, false);
      _a.setFromMatrixPosition(lens.matrixWorld).applyMatrix4(_m);
      want.set(0, 0, -1).transformDirection(lens.matrixWorld).transformDirection(_m);
      this.pos.copy(_a).applyMatrix4(cam.matrixWorld);
      want.transformDirection(cam.matrixWorld);
    } else {   // ohne Ego-Waffe (Messer, Werfer): Lampe etwa an der rechten Schulter
      this.pos.set(0.14, -0.16, -0.25).applyMatrix4(cam.matrixWorld);
      want.set(0, 0, -1).transformDirection(cam.matrixWorld);
    }
    this.dir.copy(want).normalize();   // sitzt fest an der Waffe: Was sich beim Herumreißen träge bewegt, ist die Waffe selbst
    // Helligkeitsanpassung des Auges: trifft der Kern eine nahe Fläche oder einen Gegner, regelt sich die Lampe herunter (sonst wäre Nahes weiß überstrahlt)
    const d = this.dir, p = this.pos, h = G.world.raycast(p.x, p.y, p.z, d.x, d.y, d.z, 30, 'bullet');
    let dh = h ? h.t : 30;
    for (const s of G.soldiers) {
      if (!s.alive || s.isPlayer) continue;
      const ox = s.pos.x - p.x, oz = s.pos.z - p.z; if (ox * ox + oz * oz > 144) continue;
      const oy = s.pos.y + (s.monster ? 1.4 : s.stance === 'prone' ? 0.35 : 1.15) - p.y, t = ox * d.x + oy * d.y + oz * d.z;
      if (t <= 0 || t >= dh) continue;
      if (Math.hypot(ox - d.x * t, oy - d.y * t, oz - d.z * t) < (s.monster ? 1.2 : 0.45) + t * 0.12) dh = t;
    }
    this.weit = dh; const aw = Math.min(1, Math.max(0.2, (dh / 9) ** 1.1));
    this.adapt += (aw - this.adapt) * Math.min(1, dt * (aw < this.adapt ? 24 : 9));
    L.position.copy(this.pos);
    L.target.position.copy(this.pos).addScaledVector(this.dir, 10);
    L.target.updateMatrixWorld();
  }
  dispose() { const L = this.light; L.parent && L.parent.remove(L, L.target); L.shadow.map && L.shadow.map.dispose(); L.map.dispose(); }
}

/** Lampenkörper an die Ego-Waffe schrauben (rechts am Vorderschaft, bei Pistolen unter dem Lauf). Gibt die Linse zurück (Lichtaustritt, -Z = Leuchtrichtung). */
const LMAT = { body: null, lens: null, ring: null };
export function mountLight(gun, model) {
  if (!gun || gun.userData.lightLens !== undefined) return gun && gun.userData.lightLens;
  const ud = gun.userData, mz = ud.muzzle, fore = ud.fore, grip = ud.grip;
  if (!mz || !fore || model === 'knife' || model === 'rpg' || model === 'law' || model === 'quad') { ud.lightLens = null; return null; }
  if (!LMAT.body) {
    LMAT.body = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.42, metalness: 0.55 });
    LMAT.ring = new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.3, metalness: 0.8 });
    LMAT.lens = new THREE.MeshStandardMaterial({ color: 0xfff6e6, emissive: 0xfff2dc, emissiveIntensity: 0, roughness: 0.05 });
  }
  const m = mz.position, pistol = /pistol|revolver/.test(model);
  const ax = grip ? _a.subVectors(m, grip).setY(0).normalize() : _a.set(0, 0, Math.sign(m.z - fore.z) || -1);   // Laufrichtung im Waffenraum (waagerecht)
  const p = model === 'minigun' ? new THREE.Vector3(0.062, m.y + 0.062, fore.z + 0.02) : pistol ? fore.clone().lerp(m, 0.55).add(new THREE.Vector3(0, -0.032, 0)) : fore.clone().lerp(m, 0.3).setY(fore.y * 0.25 + m.y * 0.75).add(new THREE.Vector3(0.033, 0, 0));
  if (pistol) p.y = Math.min(p.y, m.y - 0.03);
  const g = new THREE.Group(); g.position.copy(p); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), ax);
  const cyl = (r0, r1, len, z, mat, seg = 18) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, seg), mat); c.rotation.x = -Math.PI / 2; c.position.z = z; g.add(c); return c; };
  const R = pistol ? 0.0125 : 0.0135, len = pistol ? 0.06 : 0.115;
  cyl(R, R, len, 0, LMAT.body);                                   // Körper
  cyl(R, R * 1.45, 0.03, -len / 2 - 0.012, LMAT.body);           // Kopf (Reflektorgehäuse)
  cyl(R * 1.45, R * 1.5, 0.006, -len / 2 - 0.029, LMAT.ring);    // Lünette
  for (let i = 0; i < 6; i++) { const k = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.0035, 0.02), LMAT.ring); const a = i / 6 * Math.PI * 2; k.position.set(Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.02, -len / 2 + 0.006); k.rotation.z = a; g.add(k); }   // Kühlrippen
  const lens = new THREE.Mesh(new THREE.CircleGeometry(R * 1.3, 20), LMAT.lens); lens.position.z = -len / 2 - 0.0325; lens.rotation.y = Math.PI; g.add(lens);
  const mount = new THREE.Mesh(new THREE.BoxGeometry(pistol ? 0.02 : 0.012, pistol ? 0.012 : 0.02, len * 0.6), LMAT.body); mount.position.set(pistol ? 0 : -R * 0.9, pistol ? R * 0.9 : 0, 0); g.add(mount);
  const sw = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.006, 0.014), LMAT.ring); sw.position.set(0, -R * 0.95, len / 2 - 0.012); g.add(sw);   // Druckschalter hinten
  gun.add(g);
  const marker = new THREE.Object3D(); marker.position.z = -len / 2 - 0.04; g.add(marker);
  ud.lightLens = marker; ud.lightMesh = g;
  return marker;
}
export function setLensGlow(k) { if (LMAT.lens) LMAT.lens.emissiveIntensity = k * 9; }
