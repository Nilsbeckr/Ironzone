import * as THREE from 'three';
import { G } from '../core/context.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand, makeRng } from '../core/utils.js';

/** Lagerfeuer des Monster-Modus: Steinring, verkohlte Scheite, Glutbett, animierte Flammen (Rauschen im Shader), Funkenflug, Rauch, flackerndes Licht.
 *  hp 0..100 = Glut; Zombies treten es aus (douse), ohne Bedrängung erholt es sich langsam. Bei 0 ist es aus. */
const FLAME_VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FLAME_FS = `
uniform float uTime, uK, uSeed; varying vec2 vUv;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
void main() {
  float y = vUv.y, t = uTime * 1.5 + uSeed * 13.0;
  float wob = (fbm(vec2(y * 2.6 - t * 0.7, uSeed * 7.0)) - 0.5) * 0.42 * y;      // Flamme züngelt seitlich
  float x = abs(vUv.x - 0.5 + wob) * 2.0;
  float w = (1.0 - pow(y, 0.75)) * (0.62 + 0.38 * uK);                            // unten breit, oben spitz
  float nz = fbm(vec2(vUv.x * 3.6 + uSeed, y * 2.8 - t * 2.4));
  float shape = smoothstep(w, w * 0.25, x) * smoothstep(0.0, 0.07, y);
  float heat = clamp(shape * (nz * 1.25 + 0.42 - y * (1.05 - uK * 0.35)), 0.0, 1.0);
  if (heat < 0.015) discard;
  vec3 c = mix(vec3(0.45, 0.05, 0.01), vec3(1.0, 0.33, 0.04), smoothstep(0.05, 0.4, heat));
  c = mix(c, vec3(1.0, 0.72, 0.32), smoothstep(0.4, 0.75, heat));
  c = mix(c, vec3(1.0, 0.95, 0.8), smoothstep(0.78, 1.0, heat));
  gl_FragColor = vec4(c * heat * 2.4 * uK, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
let glowTex = null;
function dotTex() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,220,160,0.8)'); g.addColorStop(1, 'rgba(255,140,40,0)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32); glowTex = new THREE.CanvasTexture(c); return glowTex;
}
/** Glutbett: glimmende Holzkohle (Leuchttextur, Stärke folgt der Glut) */
function emberTex() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), r = makeRng(31);
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    const px = r() * S, py = r() * S, d = Math.hypot(px - S / 2, py - S / 2) / (S / 2); if (d > 0.95) continue;
    const g = x.createRadialGradient(px, py, 0, px, py, 4 + r() * 14), hot = (1 - d) * (0.4 + r() * 0.6);
    g.addColorStop(0, `rgba(255,${120 + hot * 120 | 0},${30 + hot * 60 | 0},${0.5 + hot * 0.5})`); g.addColorStop(1, 'rgba(120,20,0,0)');
    x.fillStyle = g; x.fillRect(px - 20, py - 20, 40, 40);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Campfire {
  constructor(scene, x, z) {
    const y = G.terrain.heightAt(x, z);
    this.pos = new THREE.Vector3(x, y, z); this.hp = 100; this.out = false; this.k = 1; this.t = 0; this.smokeT = 0; this.crackT = 0; this.hitT = -9;
    const root = this.root = new THREE.Group(); root.position.copy(this.pos); scene.add(root);
    const R = makeRng(77);
    // Steinring
    const stoneM = new THREE.MeshStandardMaterial({ color: 0x6a665e, roughness: 0.92 }), sootM = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.95 });
    for (let i = 0; i < 11; i++) {
      const a = i / 11 * Math.PI * 2 + R() * 0.2, g = new THREE.IcosahedronGeometry(0.17 + R() * 0.07, 1), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) p.setXYZ(k, p.getX(k) * (0.85 + R() * 0.3), p.getY(k) * (0.6 + R() * 0.3), p.getZ(k) * (0.85 + R() * 0.3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, i % 3 ? stoneM : sootM); m.position.set(Math.cos(a) * 0.82, 0.06, Math.sin(a) * 0.82); m.rotation.set(R() * 3, R() * 3, R() * 3); m.castShadow = m.receiveShadow = true; root.add(m);
    }
    // Asche und Glutbett
    const ash = new THREE.Mesh(new THREE.CircleGeometry(0.7, 24), new THREE.MeshStandardMaterial({ color: 0x3b3835, roughness: 1 }));
    ash.rotation.x = -Math.PI / 2; ash.position.y = 0.02; ash.receiveShadow = true; root.add(ash);
    this.emberM = new THREE.MeshStandardMaterial({ color: 0x140c08, roughness: 0.9, emissive: 0xffffff, emissiveMap: emberTex(), emissiveIntensity: 2.2 });
    const bed = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.emberM);
    bed.scale.set(1, 0.18, 1); bed.position.y = 0.02; root.add(bed);
    // Scheite: Pyramide aus verkohlten Ästen, die unteren Enden glimmen
    this.logM = new THREE.MeshStandardMaterial({ color: 0x1b130d, roughness: 0.85, emissive: 0xff5a10, emissiveIntensity: 0.0 });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.3, g = new THREE.CylinderGeometry(0.045, 0.065, 1.05, 7); g.translate(0, 0.52, 0);
      const m = new THREE.Mesh(g, this.logM); m.position.set(Math.cos(a) * 0.42, 0.02, Math.sin(a) * 0.42); m.lookAt(0, 0.9, 0); m.rotateX(Math.PI / 2); m.castShadow = true; root.add(m);
    }
    // Holzvorrat neben dem Feuer
    const woodM = new THREE.MeshStandardMaterial({ color: 0x5d4632, roughness: 0.9 });
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.9, 7), woodM); m.rotation.z = Math.PI / 2; m.rotation.y = 0.5 + (R() - 0.5) * 0.2; m.position.set(1.55 + (i % 3) * 0.02, 0.08 + Math.floor(i / 3) * 0.14, -0.6 + (i % 3) * 0.15 + Math.floor(i / 3) * 0.07); m.castShadow = true; root.add(m); }
    // Performance: alle festen Teile je Material zu einem Mesh zusammenfassen (Steine, Asche, Glutbett, Scheite, Holzvorrat)
    const byMat = new Map();
    for (const m of [...root.children]) { if (!m.isMesh) continue; m.updateMatrix(); let g = m.geometry.clone().applyMatrix4(m.matrix); if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); if (!byMat.has(m.material)) byMat.set(m.material, { list: [], cast: m.castShadow }); byMat.get(m.material).list.push(g); root.remove(m); }
    for (const [mat, { list, cast }] of byMat) { const mm = new THREE.Mesh(mergeGeometries(list), mat); mm.castShadow = cast; mm.receiveShadow = true; root.add(mm); }
    // Flammen: drei gekreuzte Flächen je Zunge, drei Zungen
    this.flames = [];
    const fg = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    for (let j = 0; j < 3; j++) {
      const mat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uK: { value: 1 }, uSeed: { value: j * 1.37 + 0.2 } }, vertexShader: FLAME_VS, fragmentShader: FLAME_FS,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const grp = new THREE.Group(), s = j ? 0.65 : 1;
      for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(fg, mat); m.rotation.y = k * Math.PI / 3 + j; m.userData.noAO = true; m.renderOrder = 5; grp.add(m); }
      grp.scale.set(0.95 * s, 1.55 * s, 0.95 * s); grp.position.set(j ? Math.cos(j * 2.4) * 0.22 : 0, 0.05, j ? Math.sin(j * 2.4) * 0.22 : 0);
      root.add(grp); this.flames.push({ grp, mat, s });
    }
    // Licht (ohne Schatten: Punktlicht-Schatten wären sechs zusätzliche Durchgänge)
    this.light = new THREE.PointLight(0xff8a3a, 0, 32, 2); this.light.position.set(0, 0.85, 0); root.add(this.light);
    // Funken
    const N = this.N = 60; this.sp = []; const pg = new THREE.BufferGeometry(); this.spPos = new Float32Array(N * 3).fill(-999);
    pg.setAttribute('position', new THREE.BufferAttribute(this.spPos, 3));
    this.sparks = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffb060, size: 0.045, map: dotTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    this.sparks.frustumCulled = false; this.sparks.userData.noAO = true; root.add(this.sparks);
    for (let i = 0; i < N; i++) this.sp.push({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0 });
  }
  /** Zombie tritt Erde und Asche ins Feuer */
  douse(amount, by) {
    if (this.out) return;
    this.hp = Math.max(0, this.hp - amount); this.hitT = G.time;
    const P = this.pos, E = G.effects;
    if (E) { E.puff(P.x + rand(-0.3, 0.3), P.y + 0.3, P.z + rand(-0.3, 0.3), 0x8a8580, 0.35, 3, 1.1, 1.8, 0.35); E.puff(P.x, P.y + 0.15, P.z, 0x4a3c2e, 0.25, 2, 0.4, 1.2, 0.5); }
    for (let i = 0; i < 10; i++) this._spark(rand(2, 4));
    if (G.audio && G.audio.fire) G.audio.fire('douse', P.x, P.y + 0.3, P.z);
    if (this.hp <= 0) { this.out = true; if (G.audio && G.audio.fire) G.audio.fire('out', P.x, P.y + 0.3, P.z); if (E) E.puff(P.x, P.y + 0.4, P.z, 0xb0aca6, 0.6, 8, 1.6, 4, 0.5); }
  }
  _spark(up = 1) {
    const s = this.sp.find((o) => o.life <= 0); if (!s) return;
    s.x = rand(-0.3, 0.3); s.y = rand(0.2, 0.6); s.z = rand(-0.3, 0.3); s.vx = rand(-0.35, 0.35); s.vy = rand(0.9, 2.2) * up; s.vz = rand(-0.35, 0.35); s.life = rand(0.8, 2.4);
  }
  /** threat: Zahl der Zombies am Feuer */
  update(dt, threat = 0) {
    this.t += dt;
    if (!this.out && threat === 0 && G.time - this.hitT > 4) this.hp = Math.min(100, this.hp + 1.2 * dt);   // erholt sich, solange niemand daran ist
    const want = this.out ? 0 : 0.25 + 0.75 * (this.hp / 100);
    this.k += (want - this.k) * Math.min(1, dt * 2.5);
    const k = this.k, t = G.time, fl = 0.8 + 0.1 * Math.sin(t * 9.1) + 0.06 * Math.sin(t * 23.7 + 1.3) + 0.07 * Math.sin(t * 3.3 + 0.4) + (G.time - this.hitT < 0.3 ? -0.35 : 0);
    this.light.intensity = 55 * k * Math.max(0.2, fl) + (this.out ? 2.5 * Math.max(0, 1 - (t - this.hitT) / 30) : 0);
    for (const f of this.flames) { f.mat.uniforms.uTime.value = t; f.mat.uniforms.uK.value = k; f.grp.visible = k > 0.03; f.grp.scale.y = 1.55 * f.s * (0.55 + 0.45 * k) * (0.92 + 0.1 * fl); }
    this.emberM.emissiveIntensity = (this.out ? 0.5 * Math.max(0, 1 - (t - this.hitT) / 40) : 1.2 + 1.4 * k) * (0.85 + 0.15 * fl);
    this.logM.emissiveIntensity = 0.35 * k * fl;
    // Funken: steigen auf, treiben mit dem Wind, verglühen
    if (!this.out && Math.random() < dt * 14 * k) this._spark(0.7 + k * 0.5);
    const w = G.wind || { x: 0, z: 0 };
    for (let i = 0; i < this.N; i++) {
      const s = this.sp[i];
      if (s.life > 0) { s.life -= dt; s.vy += (1.1 - s.vy * 0.6) * dt; s.vx += (w.x * 0.25 - s.vx) * dt * 0.8 + rand(-1, 1) * dt; s.vz += (w.z * 0.25 - s.vz) * dt * 0.8 + rand(-1, 1) * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; }
      this.spPos[i * 3] = s.x; this.spPos[i * 3 + 1] = s.life > 0 ? s.y : -999; this.spPos[i * 3 + 2] = s.z;
    }
    this.sparks.geometry.attributes.position.needsUpdate = true;
    // Rauch und Knistern
    if ((this.smokeT -= dt) <= 0 && G.effects) { this.smokeT = this.out ? 0.5 : 0.32; const P = this.pos; G.effects.puff(P.x + rand(-0.15, 0.15), P.y + 1.1 + k * 0.5, P.z + rand(-0.15, 0.15), this.out ? 0x77736e : 0x3e3a36, 0.28, 1, 1.5, 3.2, 0.15); }
    if (!this.out && (this.crackT -= dt) <= 0) { this.crackT = rand(0.08, 0.5) / Math.max(0.3, k); if (G.audio && G.audio.fire) G.audio.fire('crackle', this.pos.x, this.pos.y + 0.4, this.pos.z, k); }
  }
}

/** Platz für das Lager: möglichst nahe der Kartenmitte, an Land, eben, frei (kein Dach, Platz ringsum) */
export function campSpot(M, match) {
  if (M.camp) return { x: M.camp.x, z: M.camp.z };
  const B = M.bounds, cx = (B.minX + B.maxX) / 2, cz = (B.minZ + B.maxZ) / 2, T = G.terrain;
  const ok = (x, z) => {
    if (!match.onLand(x, z)) return false;
    const y = T.heightAt(x, z);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, x2 = x + Math.cos(a) * 3, z2 = z + Math.sin(a) * 3;
      if (!match.onLand(x2, z2) || !G.nav.lineWalkable(x, z, x2, z2) || Math.abs(T.heightAt(x2, z2) - y) > 0.55) return false;
    }
    return !G.world.raycast(x, y + 0.4, z, 0, 1, 0, 15, 'bullet', null, false);   // nicht unter einem Dach
  };
  for (let r = 0; r < 110; r += 2.5) {
    const n = Math.max(1, Math.round(r * 0.9));
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + r * 0.37, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (ok(x, z)) return { x, z }; }
  }
  return { x: cx, z: cz };
}
