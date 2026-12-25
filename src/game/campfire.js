import * as THREE from 'three';
import { G } from '../core/context.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rand, makeRng } from '../core/utils.js';
import { applySurface, SURF } from '../world/surface.js';

/** Lagerfeuer des Monster-Modus: Steinring, verkohlte Scheite, Glutbett, animierte Flammen (Rauschen im Shader), Funkenflug, Rauch, flackerndes Licht.
 *  hp 0..100 = Glut; Zombies treten es aus (douse), ohne Bedrängung erholt es sich langsam. Bei 0 ist es aus. */
let glowTex = null;
function dotTex() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,220,160,0.8)'); g.addColorStop(1, 'rgba(255,140,40,0)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32); glowTex = new THREE.CanvasTexture(c); return glowTex;
}
/** Kohlestücke: quer = Hitze des Stücks, hoch = von der glühenden Unterseite zur veraschten Oberseite */
function kohleTex() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), I = x.createImageData(S, S), r = makeRng(31);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const heiss = i / S, oben = 1 - j / S, n = (r() - 0.5) * 0.16 + 0.1 * Math.sin(i * 0.9 + j * 0.31), k = Math.max(0, Math.min(1, (heiss * 1.15 - oben * 1.25 + n) * 1.3)), o = (j * S + i) * 4; I.data[o] = 255 * Math.min(1, k * 1.5); I.data[o + 1] = 255 * k * k * 0.52; I.data[o + 2] = 255 * k * k * k * 0.16; I.data[o + 3] = 255; }
  x.putImageData(I, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Glutrisse der Scheite: unten (v = 0) dicht, nach oben auslaufend */
function scheitTex() {
  const W = 128, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), r = makeRng(57); x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 230; i++) { const h = Math.pow(r(), 1.7) * 0.75, y = H * (1 - h), px = r() * W, l = 5 + r() * 16, hot = (1 - h / 0.75) * (0.35 + r() * 0.65); x.strokeStyle = `rgba(255,${60 + hot * 110 | 0},${10 + hot * 40 | 0},${0.25 + hot * 0.7})`; x.lineWidth = 0.7 + r() * 1.8 * hot; x.beginPath(); x.moveTo(px, y); { const w = r() < 0.6 ? 0.25 : 1; let qx = px, qy = y; for (let k = 0; k < 4; k++) { qx += (r() - 0.5) * l * w; qy -= (r() * 0.7 + 0.05) * l * (1.05 - w); x.lineTo(qx, qy); } } x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
/** unregelmäßiger Ast entlang +y, Fuß bei 0 */
function ast(L, r0, f, R) {
  const g = new THREE.CylinderGeometry(r0 * (0.72 + R() * 0.15), r0, L, 11, 9), p = g.attributes.position; g.translate(0, L / 2, 0); const kx = (R() - 0.5) * 0.09, kz = (R() - 0.5) * 0.09;
  for (let k = 0; k < p.count; k++) { const y = p.getY(k), t = y / L, a = Math.atan2(p.getZ(k), p.getX(k)), n = 1 + 0.12 * Math.sin(a * 3 + f) + 0.08 * Math.sin(a * 5 - f + y * 9) + 0.07 * Math.sin(y * 23 + f), b = Math.sin(t * Math.PI); p.setXYZ(k, p.getX(k) * n + kx * b, y + (t > 0.98 || t < 0.02 ? 0.02 * Math.sin(a + f) : 0), p.getZ(k) * n + kz * b); }
  g.computeVertexNormals(); return g;
}

export class Campfire {
  constructor(scene, x, z) {
    const y = G.terrain.heightAt(x, z);
    this.pos = new THREE.Vector3(x, y, z); this.hp = 100; this.out = false; this.k = 1; this.t = 0; this.smokeT = 0; this.crackT = 0; this.hitT = -9;
    const root = this.root = new THREE.Group(); root.position.copy(this.pos); scene.add(root);
    const R = makeRng(77);
    // Steinring: rund geschliffene Feldsteine verschiedener Größe, innen verrußt (Vertexfarben), zur Hälfte im Boden
    const stoneM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, vertexColors: true }); applySurface(stoneM, `const${SURF.rock}`);
    const col = new THREE.Color(), v = new THREE.Vector3();
    for (let i = 0; i < 13; i++) {
      const a = (i + (R() - 0.5) * 0.35) / 13 * Math.PI * 2, r0 = 0.13 + R() * 0.075, g = mergeVertices(new THREE.IcosahedronGeometry(1, 4).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, sx = 0.9 + R() * 0.45, sy = 0.62 + R() * 0.25, sz = 0.85 + R() * 0.3, f = i * 7.3, C = [];
      const rot = new THREE.Euler(R() * 0.5, R() * 6.3, R() * 0.5), ox = Math.cos(a) * (0.84 + R() * 0.06), oz = Math.sin(a) * (0.84 + R() * 0.06), ton = 0.30 + R() * 0.16;
      for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); const n = 1 + 0.13 * Math.sin(v.x * 2.3 + f) * Math.cos(v.y * 2.7 + f * 1.7) + 0.09 * Math.sin(v.z * 4.1 - f) * Math.sin(v.x * 3.7 + f) + 0.03 * Math.sin(v.y * 9 + f) * Math.sin(v.z * 8 + v.x * 7);
        for (const ax of ['x', 'y', 'z']) v[ax] = Math.sign(v[ax]) * Math.pow(Math.abs(v[ax]), 0.86); v.multiplyScalar(n * r0); v.x *= sx; v.y *= sy; v.z *= sz; v.applyEuler(rot); v.x += ox; v.y += r0 * 0.28; v.z += oz; p.setXYZ(k, v.x, v.y, v.z);
        const russ = Math.min(1, Math.max(0, (0.93 - Math.hypot(v.x, v.z)) * 7)) * 0.8, t = ton * (1 - russ); col.setRGB(t * 1.02, t * 0.97, t * 0.9); C.push(col.r, col.g, col.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, stoneM); m.castShadow = true; root.add(m);
    }
    // Asche (Rand liegt unter den Steinen) und Glutbett aus einzelnen Kohlestücken: unten glühend, oben grau verascht
    const ascheM = applySurface(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true }), `const${SURF.dirt}`), ag = new THREE.RingGeometry(0.001, 0.88, 40, 10); ag.rotateX(-Math.PI / 2);
    { const p = ag.attributes.position, C = []; for (let k = 0; k < p.count; k++) { const x0 = p.getX(k), z0 = p.getZ(k), d = Math.hypot(x0, z0), n = Math.sin(x0 * 9 + 1) * Math.sin(z0 * 8 + 2) + 0.6 * Math.sin(x0 * 21 + z0 * 17), t = 0.045 + 0.022 * n + 0.05 * Math.max(0, d - 0.6); C.push(t * 1.03, t, t * 0.95); p.setY(k, 0.012 * n * Math.max(0, 1 - d)); } ag.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); ag.computeVertexNormals(); }
    const ash = new THREE.Mesh(ag, ascheM); ash.position.y = 0.025; ash.receiveShadow = true; root.add(ash);
    this.emberM = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, emissive: 0xffffff, emissiveMap: kohleTex(), emissiveIntensity: 2.2 });
    for (let i = 0; i < 120; i++) {
      const rr = Math.sqrt(R()) * 0.56, a = R() * 6.283, g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, u = g.attributes.uv, C = [], s0 = 0.022 + R() * 0.03, q = new THREE.Euler(R() * 3, R() * 3, R() * 3), heiss = Math.min(0.98, (1 - rr / 0.62) * (0.55 + R() * 0.6)), f = R() * 9, hy = 0.035 + (1 - rr / 0.56) * 0.075 * R();
      for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); v.multiplyScalar(1 + 0.2 * Math.sin(v.x * 3 + f) * Math.sin(v.z * 4 + f * 2)); v.x *= 1.35; v.applyEuler(q); const o = Math.max(0, Math.min(1, v.y * 0.5 + 0.5)); u.setXY(k, heiss, o); const t = 0.004 + 0.035 * Math.max(0, v.y) ** 2 * (0.4 + heiss); C.push(t, t * 0.96, t * 0.91); p.setXYZ(k, v.x * s0 + Math.cos(a) * rr, v.y * s0 + hy, v.z * s0 + Math.sin(a) * rr); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); root.add(new THREE.Mesh(g, this.emberM));
    }
    // Scheite: ungleich lange, verkohlte Äste, die sich locker aneinanderlehnen; Glutrisse nur im unteren Teil
    this.logM = new THREE.MeshStandardMaterial({ color: 0x0b0806, roughness: 0.95, emissive: 0xffffff, emissiveMap: scheitTex(), emissiveIntensity: 0 });
    for (let i = 0; i < 7; i++) {
      const a = (i + (R() - 0.5) * 0.5) / 7 * Math.PI * 2, L = 0.62 + R() * 0.42, r0 = 0.032 + R() * 0.026, steil = i % 3 === 2 ? 0.3 : 0.62 + R() * 0.16, m = new THREE.Mesh(ast(L, r0, i * 3.7, R), this.logM), seit = (R() - 0.5) * 0.2;
      m.position.set(Math.cos(a) * 0.44, 0.03, Math.sin(a) * 0.44); m.lookAt(-Math.sin(a) * seit, steil * 0.9, Math.cos(a) * seit); m.rotateX(Math.PI / 2); m.castShadow = true; root.add(m);
    }
    // Holzvorrat neben dem Feuer
    const woodM = new THREE.MeshStandardMaterial({ color: 0x5d4632, roughness: 0.9 }); applySurface(woodM, `const${SURF.bark}`);
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(ast(0.9, 0.07 + R() * 0.018, i * 5.1, R).translate(0, -0.45, 0), woodM); m.rotation.z = Math.PI / 2; m.rotation.y = 0.5 + (R() - 0.5) * 0.2; m.position.set(1.55 + (i % 3) * 0.02, 0.08 + Math.floor(i / 3) * 0.14, -0.6 + (i % 3) * 0.15 + Math.floor(i / 3) * 0.07); m.castShadow = true; root.add(m); }
    // Performance: alle festen Teile je Material zu einem Mesh zusammenfassen (Steine, Asche, Glutbett, Scheite, Holzvorrat)
    const byMat = new Map();
    for (const m of [...root.children]) { if (!m.isMesh) continue; m.updateMatrix(); let g = m.geometry.clone().applyMatrix4(m.matrix); if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && !(k === 'color' && m.material.vertexColors)) g.deleteAttribute(k); if (!byMat.has(m.material)) byMat.set(m.material, { list: [], cast: m.castShadow }); byMat.get(m.material).list.push(g); root.remove(m); }
    for (const [mat, { list, cast }] of byMat) { const mm = new THREE.Mesh(mergeGeometries(list), mat); mm.castShadow = cast; mm.receiveShadow = true; root.add(mm); }
    // Flammen: drei gekreuzte Flächen je Zunge, drei Zungen
    this.flames = [];
    for (let j = 0; j < 3; j++) { const s = j ? 0.68 : 1, e = G.effects ? G.effects.brand.feuer(x + (j ? Math.cos(j * 2.4) * 0.24 : 0), y + 0.08, z + (j ? Math.sin(j * 2.4) * 0.24 : 0), 1.5 * s, 1.75 * s) : null; this.flames.push({ e, s }); }   // Bildfolge aus der Strömungssimulation (combat/feuer.js)
    // Licht (ohne Schatten: Punktlicht-Schatten wären sechs zusätzliche Durchgänge)
    this.light = new THREE.PointLight(0xff8a3a, 0, 32, 2); this.light.position.set(0, 1.25, 0); root.add(this.light);
    // Funken
    const N = this.N = 60; this.sp = []; const pg = new THREE.BufferGeometry(); this.spPos = new Float32Array(N * 3).fill(-999);
    pg.setAttribute('position', new THREE.BufferAttribute(this.spPos, 3));
    this.sparks = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffb060, size: 0.022, map: dotTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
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
    for (const f of this.flames) if (f.e) { f.e.glut = 1.9; f.e.b = 1.95 * f.s * (0.6 + 0.4 * k); f.e.h = 2.35 * f.s * (0.35 + 0.65 * k) * (0.94 + 0.08 * fl); f.e.deckung = Math.min(1, k * 1.8); }
    this.emberM.emissiveIntensity = (this.out ? 0.5 * Math.max(0, 1 - (t - this.hitT) / 40) : 3.2 + 3.4 * k) * (0.85 + 0.15 * fl);
    this.logM.emissiveIntensity = 2.6 * k * fl;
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
