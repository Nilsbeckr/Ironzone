import { anlegen, haltAttribute, tragweite, umkreis, traegt, tuch, HALT_VERT, HALT_VMAIN, HALT_FRAG } from './halt.js';
import * as THREE from 'three';
import { G } from '../core/context.js';
import { rand } from '../core/utils.js';
import { feucht } from '../actors/wounds.js';

// Blut: fliegende Tropfen mit Flugbahn und Aufprall (jeder größere Tropfen hinterlässt dort, wo er auftrifft, seinen eigenen Fleck),
// feiner Sprühnebel, Spritzmuster nach Energieabgabe des Geschosses (schwache Pistole: Tropfen, schnelles Gewehr: Nebelkegel aus dem Austritt),
// pulsierende Blutungen, Rinnsale an Wänden, Lachen, die sich dem Boden anpassen. Flecken trocknen (dunkler, matter).

const D_CAP = 1100, S_CAP = 2200, B_CAP = 160, X = 4, Y = 2;   // Tropfen, Flecken, Gewebestücke, Kacheln der Fleckentextur
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color(), _z = new THREE.Vector3(0, 0, 1), _y = new THREE.Vector3(0, 1, 0);
const timeU = { value: 0 };

/** berechnete Blutbilder (tools/blut/blut.py). flecken: 8 Kacheln – 0/1 Aufprall, 2/3 längliche Spritzer (Schweif nach oben), 4/5 Sprühregen, 6 einzelner Tropfen, 7 Rinnsal; R = Dicke, G = Relief, A = Deckung.
 *  spritzer: 8×8 Bilder, 0–31 von der Seite, 32–63 entlang der Flugbahn */
const BILD = {}, bild = (n) => BILD[n] || (BILD[n] = new Promise((ok) => { const t = new THREE.TextureLoader().load(new URL(`../../assets/blut/${n}.webp`, import.meta.url).href, () => ok(t), undefined, () => { console.warn('Blutbild fehlt:', n); ok(t); }); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; BILD['_' + n] = t; }));
export const ladeBlut = () => Promise.all(['flecken', 'spritzer'].map(bild));
const textur = (n) => (bild(n), BILD['_' + n]);
/** Blutmaterial: frisch dunkelrot und nass glänzend, mit der Zeit braun und matt; Rand leicht erhaben */
function bloodMaterial(pool) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, map: pool ? null : textur('flecken'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, roughness: 0.2 });
  if (pool) m._pool = { value: new THREE.Vector4(0, 0, 0, 1) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBT = timeU; if (pool) sh.uniforms.uPool = m._pool;
    sh.vertexShader = (pool ? 'attribute float halt; varying float vHalt; varying vec2 vPu;\n' : HALT_VERT + 'attribute vec4 iU; attribute vec4 iB; varying vec2 vB;\n') + sh.vertexShader.replace('#include <uv_vertex>', pool ? '#include <uv_vertex>\n vPu = uv * 2.0 - 1.0; vHalt = halt;' : `#include <uv_vertex>\n ${HALT_VMAIN} vMapUv = ((iU.xy + uv * iU.zw) * 0.984 + 0.008 + vec2(iB.x, ${Y - 1}.0 - iB.y)) / vec2(${X}.0, ${Y}.0); vB = iB.zw;`);
    sh.fragmentShader = `uniform float uBT; ${pool ? `varying float vHalt; varying vec2 vPu; uniform vec4 uPool;
      float ph(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float pn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(ph(i), ph(i+vec2(1,0)), f.x), mix(ph(i+vec2(0,1)), ph(i+vec2(1,1)), f.x), f.y); }` : HALT_FRAG + 'varying vec2 vB;'}\n` + sh.fragmentShader
      .replace('#include <map_fragment>', pool ? `
        float pd = length(vPu) + (pn(vPu * 2.6 + uPool.y) - 0.5) * 0.42 + (pn(vPu * 7.0 + uPool.y) - 0.5) * 0.14;
        float bA = smoothstep(uPool.x, uPool.x - 0.035, pd) * smoothstep(0.6, 0.95, vHalt), bAge = uBT - uPool.z, bThick = smoothstep(uPool.x, uPool.x - 0.16, pd);` : `
        vec4 bT = texture2D(map, vMapUv); vec2 bW = fwidth(vMapUv) * vec2(2048.0, 1024.0); float bS = clamp(max(bW.x, bW.y) * 0.16, 0.1, 0.5), bA = smoothstep(0.5 - bS, 0.5 + bS, bT.a) * haltK(), bAge = uBT - vB.x, bThick = clamp(bT.r * 1.15, 0.0, 1.0) * vB.y;`)
      .replace('#include <color_fragment>', `
        float bDry = smoothstep(8.0, 90.0, bAge);
        vec3 fresh = mix(vec3(0.085, 0.003, 0.0026), vec3(0.03, 0.001, 0.001), bThick), old = mix(vec3(0.070, 0.010, 0.007), vec3(0.022, 0.0035, 0.003), bThick);
        diffuseColor.rgb = mix(fresh, old, bDry); diffuseColor.a = bA * mix(${pool ? '0.86' : '0.66'}, 0.98, smoothstep(0.0, 0.7, bThick));${pool ? ' if (uPool.w < 0.5) { diffuseColor.rgb = mix(vec3(0.05, 0.042, 0.03), vec3(0.013, 0.011, 0.008), bThick); diffuseColor.a = bA * mix(0.5, 0.86, bThick); }' : ''} if (diffuseColor.a < 0.02) discard;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(${pool ? '0.07' : 'mix(0.5, 0.2, bThick)'}, 0.7, bDry * ${pool ? '0.6' : '1.0'});`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= ${pool ? '0.38' : '0.10'}; reflectedLight.directSpecular *= mix(0.25, 0.7, bThick);`)   // flach gesehen spiegelte Blut am Boden den Himmel und wirkte weiß
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); float bh = ${pool ? 'bThick * 0.004' : 'bThick * 0.0014'};
          vec3 gr = sign(dt) * (dFdx(bh) * r1 + dFdy(bh) * r2); normal = normalize(abs(dt) * normal - gr); }`);
  };
  m.customProgramCacheKey = () => 'blood2' + (pool ? 'P' : 'S');
  return m;
}

const VOLL = new Float32Array(8).fill(1.6);

/** Blutspritzer in der Luft: jede Garbe ist ein Bildpaar (von der Seite und entlang der Flugbahn), überblendet nach Blickrichtung; längs der Bahn perspektivisch verkürzt */
const SP_CAP = 48;
class Spritzer {
  constructor(scene) {
    this.list = []; const g = this.geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(SP_CAP * 2 * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.aP = A('iPos', 4); this.aD = A('iDir', 4); this.aB = A('iBild', 4); g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ uniforms: { map: { value: textur('spritzer') }, fogCol: { value: new THREE.Color() }, fogNear: { value: 0 }, uSonneV: { value: new THREE.Vector3(0, 1, 0) }, uSonne: { value: new THREE.Color(1, 1, 1) }, uHimmel: { value: new THREE.Color(0.42, 0.47, 0.55) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 iPos, iDir, iBild; varying vec2 vUv; varying vec3 vBild; varying float vTiefe;
void main() {
  vec3 c = (viewMatrix * vec4(iPos.xyz, 1.0)).xyz, d = normalize((viewMatrix * vec4(iDir.xyz, 0.0)).xyz), blick = normalize(c); float laengs = abs(dot(d, blick)), quer = sqrt(max(0.0, 1.0 - laengs * laengs)), ende = iDir.w, g = ende > 0.5 ? smoothstep(0.55, 0.88, laengs) : 1.0 - smoothstep(0.72, 0.97, laengs);
  vec3 q = d - blick * dot(d, blick), r = length(q) > 0.02 ? normalize(q) : normalize(cross(blick, vec3(0.0, 1.0, 0.01))), o = normalize(cross(r, blick)); vUv = vec2(uv.x, iBild.z < 0.0 ? 1.0 - uv.y : uv.y); vBild = vec3(iBild.x + ende * 32.0, iBild.y * g, ende);
  vec3 v = ende > 0.5 ? c + (r * position.x + o * position.y) * iPos.w * 0.8 + d * iPos.w * 0.12 * iBild.w : c + r * (position.x + 0.45) * iPos.w * max(0.3, quer) + o * position.y * iPos.w;
  vTiefe = -c.z; gl_Position = g < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * vec4(v, 1.0);
}`,
      fragmentShader: `uniform sampler2D map; uniform vec3 fogCol, uSonneV, uSonne, uHimmel; uniform float fogNear; varying vec2 vUv; varying vec3 vBild; varying float vTiefe;
vec4 b(float f) { float s = mod(f, 8.0), z = floor(f / 8.0); vec2 u = clamp(vUv, 0.006, 0.994); return texture2D(map, vec2((s + u.x) / 8.0, 1.0 - (z + 1.0 - u.y) / 8.0)); }
void main() {
  float e = vBild.z > 0.5 ? 63.0 : 31.0, f0 = floor(vBild.x), u = vBild.x - f0; vec4 a0 = b(min(e, f0)), a1 = b(min(e, f0 + 1.0)); float A = mix(a0.a, a1.a, u); if (A * vBild.y < 0.01) discard; vec2 t = mix(a0.rg * a0.a, a1.rg * a1.a, u) / A;
  float dick = t.x, oben = t.y * 2.0 - 1.0, hinten = max(0.0, -uSonneV.z);
  vec3 blut = mix(vec3(0.17, 0.012, 0.008), vec3(0.045, 0.0022, 0.0018), smoothstep(0.03, 0.55, dick));   // dünn durchscheinend rot, dick dunkel
  vec3 c = blut * (uHimmel * (0.75 + 0.5 * oben) + uSonne * (0.35 + 0.65 * clamp(0.5 + oben, 0.0, 1.0)) * (0.55 + 0.45 * abs(uSonneV.y))) + blut * uSonne * hinten * (1.0 - dick) * 0.9;
  float a = A * vBild.y * smoothstep(0.12, 0.6, vTiefe), fk = abs(fogNear) * vTiefe, n = 1.0 - exp(fogNear > 0.0 ? -fk * fk : -fk); gl_FragColor = vec4(mix(c, fogCol, n) * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.userData.noAO = true; scene.add(this.mesh);
  }
  clear() { this.list.length = 0; this.geo.instanceCount = 0; }
  /** Ursprung, Flugrichtung, Reichweite L (m), Dauer (s), Deckung */
  spawn(x, y, z, dx, dy, dz, L, dauer, deckung = 1) { const l = Math.hypot(dx, dy, dz) || 1; if (this.list.length >= SP_CAP) this.list.shift(); this.list.push({ x, y, z, dx: dx / l, dy: dy / l, dz: dz / l, L, dauer, deckung, t: 0, s: Math.random() < 0.5 ? -1 : 1 }); }
  update(dt) {
    const L = this.list, U = this.mat.uniforms; for (let i = L.length - 1; i >= 0; i--) if (L[i].t >= L[i].dauer) L.splice(i, 1); if (!L.length) { this.geo.instanceCount = 0; return; }
    if (G.scene && G.scene.fog) { U.fogCol.value.copy(G.scene.fog.color); U.fogNear.value = G.scene.fog.near; }
    if (G.atmo && G.camera) { U.uSonneV.value.copy(G.atmo.sunDir).transformDirection(G.camera.matrixWorldInverse); const c = G.atmo.sunCol, k = G.night ? 0.03 : 0.95; if (c) { const m = Math.max(c.r, c.g, c.b) || 1; U.uSonne.value.setRGB(c.r / m * k, c.g / m * k, c.b / m * k); } const n = G.night ? 0.05 : 1; U.uHimmel.value.setRGB(0.42 * n, 0.47 * n, 0.55 * n); }
    let n = 0; const P = this.aP.array, D = this.aD.array, B = this.aB.array;
    for (const p of L) { p.t += dt; const u = Math.min(1, p.t / p.dauer), f = 31 * Math.pow(u, 0.8), sink = 1.6 * p.t * p.t; for (let e = 0; e < 2; e++, n++) { const o = n * 4; P[o] = p.x; P[o + 1] = p.y - sink; P[o + 2] = p.z; P[o + 3] = p.L; D[o] = p.dx; D[o + 1] = p.dy; D[o + 2] = p.dz; D[o + 3] = e; B[o] = f; B[o + 1] = p.deckung; B[o + 2] = p.s; B[o + 3] = u; } }
    this.geo.instanceCount = n; for (const q of [this.aP, this.aD, this.aB]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * 4); q.needsUpdate = true; }
  }
}
export class Blood {
  constructor(scene) {
    this.scene = scene; this.drops = []; this.bits = []; this.pools = []; this.emit = []; this.runs = []; this.warten = [];
    this.dMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), feucht(new THREE.MeshStandardMaterial({ color: 0x6e0605, roughness: 0.22 }), 0.2), D_CAP);
    this.dMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.dMesh.frustumCulled = false; this.dMesh.count = 0; scene.add(this.dMesh);
    const g = new THREE.PlaneGeometry(1, 1); this.iB = new THREE.InstancedBufferAttribute(new Float32Array(S_CAP * 4), 4); g.setAttribute('iB', this.iB); this.iU = new THREE.InstancedBufferAttribute(new Float32Array(S_CAP * 4), 4); g.setAttribute('iU', this.iU); this.halt = haltAttribute(g, S_CAP);
    this.sMesh = new THREE.InstancedMesh(g, bloodMaterial(false), S_CAP); this.sMesh.frustumCulled = false; this.sMesh.count = 0; this.sMesh.receiveShadow = true; this.sMesh.renderOrder = 1; scene.add(this.sMesh);
    this.sIdx = 0; this.sCount = 0; this.spritzer = new Spritzer(scene);
    // Gewebe-/Knochenstücke
    const bg = new THREE.IcosahedronGeometry(1, 1), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const k = 0.75 + 0.5 * Math.abs(Math.sin(bp.getX(i) * 9.1 + bp.getY(i) * 5.3 + bp.getZ(i) * 7.7)); bp.setXYZ(i, bp.getX(i) * k, bp.getY(i) * k, bp.getZ(i) * k); } bg.computeVertexNormals();
    this.bMesh = new THREE.InstancedMesh(bg, feucht(new THREE.MeshStandardMaterial({ roughness: 0.34 }), 0.2), B_CAP); this.bMesh.setColorAt(0, _c.set(0xffffff)); this.bMesh.frustumCulled = false; this.bMesh.count = 0; this.bMesh.castShadow = true; scene.add(this.bMesh);
    this.acc = 0;
  }
  clear() { this.spritzer.clear(); this.warten.length = this.drops.length = this.bits.length = this.emit.length = this.runs.length = 0; for (const p of this.pools) { this.scene.remove(p.m); p.m.geometry.dispose(); p.m.material.dispose(); } this.pools.length = 0; this.sIdx = this.sCount = this.sMesh.count = this.dMesh.count = this.bMesh.count = 0; }

  // ---------------------------------------------------------------- Bausteine
  drop(x, y, z, vx, vy, vz, r, mark = true) { if (this.drops.length >= D_CAP) return; this.drops.push({ x, y, z, vx, vy, vz, r, mark, life: 1.9, lx: x, ly: y, lz: z, k: (this.dk = ((this.dk || 0) + 1) % 3) }); }
  bit(x, y, z, vx, vy, vz, size, bone) {
    if (this.bits.length >= B_CAP) this.bits.shift();
    this.bits.push({ x, y, z, vx, vy, vz, sx: size * rand(0.6, 1.3), sy: size * rand(0.3, 0.7), sz: size * rand(0.6, 1.2), q: new THREE.Quaternion().random(), w: new THREE.Vector3(rand(-18, 18), rand(-18, 18), rand(-18, 18)), c: bone ? [0.26, 0.16, 0.11] : [rand(0.06, 0.16), 0.008, 0.007], life: 40, rest: false, trail: 0 });
  }
  /** Sprühnebel: eine berechnete Bildfolge (gerissene Fäden, Perlen, Nebel) statt weicher roter Wolken; dazu ein Hauch Dunst. Menge n, Tempo speed und Größe size bestimmen die Reichweite */
  mist(x, y, z, dx, dy, dz, n, speed, size, alpha = 0.34) {
    const l = Math.hypot(dx, dy, dz) || 1, L = Math.min(1.0, 0.12 + speed * 0.072 + size * 0.9) * rand(0.8, 1.2); dx /= l; dy /= l; dz /= l;
    this.spritzer.spawn(x, y, z, dx, dy, dz, L, rand(0.15, 0.21) + L * 0.07, Math.min(0.85, 0.36 + alpha * 0.6 + n * 0.014)); if (n > 6) this.spritzer.spawn(x, y, z, dx + rand(-0.35, 0.35), dy + rand(-0.15, 0.4), dz + rand(-0.35, 0.35), L * rand(0.5, 0.7), rand(0.2, 0.28), 0.55);
    const E = G.effects; if (!E) return; const m = Math.min(3, Math.ceil(n / 4));
    for (let i = 0; i < m; i++) { const sp = rand(0.3, 1) * speed; E.smoke.spawn({ x, y, z, vx: dx * sp, vy: dy * sp, vz: dz * sp, color: new THREE.Color(0x5c1410), size: size * rand(0.5, 0.9), grow: size * rand(2.6, 4.2), life: rand(0.35, 0.8), alpha: alpha * 0.28, drag: 5.5, fadeIn: 0.02, buoy: -0.25 }); }
  }
  /** Fleck auf einer Fläche. kind: 0 Aufprall, 1 länglich, 2 Sprühregen, 3 Tropfen, 4 Rinnsal; align = Richtung, in die der Fleck ausläuft */
  stain(x, y, z, nx, ny, nz, size, kind = 0, align = null, stretch = 1, thick = 1) {
    _n.set(nx, ny, nz); if (G.terrain && ny > 0.99 && Math.abs(G.terrain.heightAt(x, z) - y) < 0.06) { const t = G.terrain.normalAt(x, z); _n.set(t.x, t.y, t.z); }
    _p.set(x, y, z); if (kind !== 4) { if (!anlegen(_p, _n, size * stretch)) return -1; x = _p.x; y = _p.y; z = _p.z; } _q.setFromUnitVectors(_z, _n);
    let ang = Math.random() * 6.283;
    if (align) { _v.copy(align).addScaledVector(_n, -align.dot(_n)); if (_v.lengthSq() > 1e-5) { _v.normalize(); const ly = _y.clone().applyQuaternion(_q); ang = Math.atan2(ly.clone().cross(_v).dot(_n), ly.dot(_v)); } }
    _q.multiply(_q2.setFromAxisAngle(_z, ang));
    const cell = [Math.random() < 0.5 ? 0 : 1, Math.random() < 0.5 ? 2 : 3, Math.random() < 0.5 ? 4 : 5, 6, 7][kind], hoehe = size * stretch;
    if (kind === 4) return this._fleck(_p, _q, _n, size, hoehe, cell, thick, 0, 0, 1, 1, VOLL);
    if (Math.max(size, hoehe) < 0.09) { const h = tragweite(_p, _q, size / 2, hoehe / 2); return h ? this._fleck(_p, _q, _n, size, hoehe, cell, thick, 0, 0, 1, 1, h) : -1; }
    // größerer Fleck: in Kacheln zerlegt, die sich einzeln an die Oberfläche legen (Sandsäcke, Felsen, Karosserie); wo sie nicht ganz aufliegen, wird weiter unterteilt, der Rest an der Kante abgeschnitten
    const nu = Math.min(6, Math.ceil(size / 0.18)), nv = Math.min(6, Math.ceil(hoehe / 0.18)), Q = _q.clone(), K = [];
    for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) K.push([a / nu, b / nv, 1 / nu, 1 / nv]); K.sort((a, b) => Math.hypot(b[0] + b[2] / 2 - 0.5, b[1] + b[3] / 2 - 0.5) - Math.hypot(a[0] + a[2] / 2 - 0.5, a[1] + a[3] / 2 - 0.5));   // von der Mitte aus
    this.warten.push({ P: _p.clone(), Q, N: _n.clone(), U: new THREE.Vector3(1, 0, 0).applyQuaternion(Q), V: new THREE.Vector3(0, 1, 0).applyQuaternion(Q), size, hoehe, cell, thick, K }); if (this.warten.length > 40) this.warten.shift(); return -1;
  }
  /** wartende große Flecken auftragen, höchstens ms Millisekunden je Bild (das Blut kommt ohnehin nicht auf einen Schlag an) */
  _auftragen(ms) {
    const t0 = performance.now(); while (this.warten.length) {
      const W = this.warten[0], { size, hoehe, K } = W; umkreis(W.P.x, W.P.y, W.P.z, Math.hypot(size, hoehe) / 2);
      while (K.length) {
        const [u0, v0, du, dv] = K.pop(), u = u0 + du / 2 - 0.5, v = v0 + dv / 2 - 0.5; if (Math.hypot(u, v) > 0.5 + 0.35 * Math.max(du, dv)) continue;
        _p.copy(W.P).addScaledVector(W.U, u * size).addScaledVector(W.V, v * hoehe); _n.copy(W.N); let h = null; if (anlegen(_p, _n, 0)) { _q.setFromUnitVectors(W.N, _n).multiply(W.Q); h = tragweite(_p, _q, du * size / 2, dv * hoehe / 2); }
        if (Math.max(du * size, dv * hoehe) > 0.1 && (!h || h.some((w) => w < 1.5))) for (let a = 0; a < 4; a++) K.push([u0 + (a & 1) * du / 2, v0 + (a >> 1) * dv / 2, du / 2, dv / 2]);
        else if (h) this._fleck(_p, _q, _n, du * size, dv * hoehe, W.cell, W.thick, u0, v0, du, dv, h);
        if (performance.now() - t0 > ms) return;
      }
      this.warten.shift();
    }
  }
  /** eine Kachel ablegen: u0/v0/du/dv = Ausschnitt des Fleckbilds, halt = Tragweite je Richtung (halt.js) */
  _fleck(p, q, n, sx, sy, cell, thick, u0, v0, du, dv, halt) {
    const i = this.sIdx; this.halt.set(i, halt); if (du < 1 || dv < 1) { sx *= 1.04; sy *= 1.04; u0 -= du * 0.02; v0 -= dv * 0.02; du *= 1.04; dv *= 1.04; }   // Kacheln überlappen etwas, sonst bleibt auf schrägem Boden ein heller Spalt
    p.addScaledVector(n, 0.005 + Math.random() * 0.005); _s.set(sx, sy, 1); this.sMesh.setMatrixAt(i, _m.compose(p, q, _s));
    this.iB.setXYZW(i, cell % X, Math.floor(cell / X), timeU.value, thick); this.iU.setXYZW(i, u0, v0, du, dv); this.iU.needsUpdate = true;
    this.sIdx = (i + 1) % S_CAP; this.sCount = Math.min(S_CAP, this.sCount + 1); this.sMesh.count = this.sCount; this.sMesh.instanceMatrix.needsUpdate = true; this.iB.needsUpdate = true;
    return i;
  }
  /** Rinnsal an einer senkrechten Fläche: wächst langsam nach unten */
  run(x, y, z, nx, ny, nz, w, len) {
    if (Math.abs(ny) > 0.35 || this.runs.length > 40) return;
    _p.set(x, y, z); _n.set(nx, ny, nz); if (!anlegen(_p, _n, len) || Math.abs(_n.y) > 0.35) return; x = _p.x; y = _p.y; z = _p.z; nx = _n.x; ny = _n.y; nz = _n.z;
    let weit = 0; while (weit < len && traegt(x, y - weit - 0.03, z, nx, ny, nz, weit < 0.02 ? 0 : 0.03) && traegt(x - nz * w * 0.6, y - weit - 0.03, z + nx * w * 0.6, nx, ny, nz, 0.03)) weit += 0.03; len = Math.min(len, weit); if (len < 0.05) return;   // läuft nur so weit, wie die Fläche reicht
    w *= 7;   // (die Bahn füllt nur einen schmalen Streifen der Kachel)
    const i = this.stain(x, y - 0.02, z, nx, ny, nz, w, 4, new THREE.Vector3(0, 1, 0), 0.05 / w, 0.9);
    if (i < 0) return; this.runs.push({ i, x, y, z, n: new THREE.Vector3(nx, ny, nz), w, len, t: 0, sp: rand(0.05, 0.16), stamp: this.iB.getZ(i) });
  }
  /** Fleck wurde entfernt, weil sein Untergrund weg ist (effects.js _nachsehen) */
  _leer(i) { const A = this.sMesh.instanceMatrix.array, o = i * 16; return !A[o] && !A[o + 1] && !A[o + 2]; }
  /** Blutlache: wächst, folgt dem Boden */
  pool(x, y, z, size = 0.7, rate = 1, oel = false) {   // oel: Pfütze unter einem leckenden Fass
    if (!G.world) return;
    if (this.pools.length >= 22) { const o = this.pools.shift(); this.scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); }
    // hangabwärts versetzt und gestreckt
    const t = G.terrain && Math.abs(G.terrain.heightAt(x, z) - y) < 0.15 ? G.terrain.normalAt(x, z) : { x: 0, y: 1, z: 0 }, sl = Math.hypot(t.x, t.z), ax = sl > 0.01 ? Math.atan2(t.x, t.z) : Math.random() * 6.283, k = 1 + Math.min(1.1, sl * 4);
    let cx = x + t.x * size * 0.9, cz = z + t.z * size * 0.9; if (Math.abs(G.world.groundHeight(cx, cz, y + 0.12, 0) - y) > 0.2) { cx = x; cz = z; }
    const cy = G.world.groundHeight(cx, cz, y + 0.12, 0), g = tuch(cx, cy, cz, size * 1.5, size * 1.5 * k, ax, 22, 0.012, t);   // bricht an Stufen und Kanten ab
    const mat = bloodMaterial(true), m = new THREE.Mesh(g, mat); m.position.set(cx, cy, cz); m.receiveShadow = true; m.renderOrder = 1; this.scene.add(m);
    this.pools.push({ m, oel, t: 0, dur: 22 / rate, seed: Math.random() * 50, born: timeU.value });
  }

  // ---------------------------------------------------------------- Treffer
  /** Geschosstreffer am Körper. entry/exit = Weltpositionen (exit null = Steckschuss), dir = Schussrichtung, W = woundProfile */
  hit(entry, exit, dir, W) {
    const cam = G.camera ? G.camera.position.distanceTo(entry) : 0, lod = cam > 110 ? 0.25 : cam > 60 ? 0.55 : 1;
    const d = dir, e = Math.min(1.6, Math.sqrt(W.dep / 900)), head = W.zone === 'head', x = entry.x, y = entry.y, z = entry.z;
    // Eintritt: Staub aus dem Stoff, wenige feine Tropfen zurück (nur bei hoher Energie mehr)
    if (!head && G.effects) G.effects.smoke.spawn({ x: x - d.x * 0.03, y, z: z - d.z * 0.03, vx: -d.x * 0.9, vy: 0.2, vz: -d.z * 0.9, color: new THREE.Color(0x7d7565), size: 0.05, grow: 0.22, life: 0.5, alpha: 0.3, drag: 4, fadeIn: 0.01 });
    // (Blut ist im Spiel deutlich sichtbar: kräftigerer Rückspritzer und Sprühnebel am Einschuss)
    const back = Math.ceil((4 + 14 * e * (head ? 1.5 : 1)) * lod);
    for (let i = 0; i < back; i++) { const s = rand(0.6, 2.6 + 2 * e); this.drop(x - d.x * 0.03, y - d.y * 0.03, z - d.z * 0.03, (-d.x + rand(-0.6, 0.6)) * s, (-d.y + rand(-0.3, 0.7)) * s, (-d.z + rand(-0.6, 0.6)) * s, rand(0.0015, 0.0042), i % 2 === 0); }
    this.mist(x, y, z, -d.x, -d.y, -d.z, Math.ceil((head ? 3 : 2) * e + 1), 1 + e, 0.05 + 0.03 * e, 0.34);
    if (!exit) return;
    // Austritt: Kegel in Schussrichtung; Menge, Tempo und Feinheit nach abgegebener Energie
    const q = exit, n = Math.ceil((14 + 92 * e * (head ? 1.35 : 1)) * lod), cone = head ? 0.3 + 0.12 * e : 0.22 + 0.14 * e;
    for (let i = 0; i < n; i++) {
      const fine = Math.random() < 0.35 + 0.35 * Math.min(1, e), s = (fine ? rand(3, 11) : rand(1.2, 6)) * (0.55 + 0.5 * e), c = fine ? cone * 1.2 : cone;
      this.drop(q.x, q.y, q.z, (d.x + rand(-c, c)) * s, (d.y + rand(-c * 0.7, c * 0.9)) * s + (fine ? 0 : 0.3), (d.z + rand(-c, c)) * s, fine ? rand(0.0011, 0.0027) : (0.0022 + 0.0062 * Math.random() ** 2.6) * (0.75 + 0.35 * e), !fine || i % 4 === 0);
    }
    this.mist(q.x, q.y, q.z, d.x, d.y, d.z, Math.ceil((W.rifle ? 5 + 7 * e : 3) * (head ? 1.5 : 1) * lod), 2 + 5 * e, 0.06 + 0.055 * e, W.rifle ? 0.46 : 0.34);
    // Gewebe- und Knochenstücke nur bei hoher Energieabgabe
    if (W.dep > 600 || W.level >= 3) for (let i = 0; i < Math.ceil((head ? 5 + W.level * 2 : 3) * e * lod); i++) { const s = rand(1.5, 5.5); this.bit(q.x, q.y, q.z, (d.x + rand(-0.6, 0.6)) * s, (d.y + rand(-0.1, 0.8)) * s, (d.z + rand(-0.6, 0.6)) * s, rand(0.003, 0.0085), head && i % 3 === 0); }
    if (!G.world || cam > 80) return;
    // Wand dahinter: zusammenhängendes Muster (die Einzeltropfen ergänzen es)
    const h = G.world.raycast(q.x, q.y, q.z, d.x, d.y, d.z, 1.4 + 2.4 * e, 'bullet');
    if (h) {
      const hx = h.x, hy = h.y, hz = h.z, nx = h.nx, ny = h.ny, nz = h.nz, t = h.t, k = e * (head ? 1.25 : 1) / (1 + t * 0.35);
      const graze = Math.abs(d.x * nx + d.y * ny + d.z * nz), st = Math.min(2.6, 1 / Math.max(0.35, graze)), al = new THREE.Vector3(d.x, d.y, d.z);
      this.stain(hx, hy, hz, nx, ny, nz, 0.22 + 0.4 * k, 0, graze < 0.8 ? al : null, st, 1);
      this.stain(hx, hy, hz, nx, ny, nz, 0.5 + 0.8 * k + t * 0.18, 2, null, 1, 0.5); if (k > 0.6) this.stain(hx, hy, hz, nx, ny, nz, 0.4 + 0.5 * k, 2, null, 1, 0.6);
      if (Math.abs(ny) < 0.35) for (let i = 0; i < 1 + Math.round(3 * k); i++) this.run(hx + rand(-0.09, 0.09) * k * -nz + 0, hy + rand(-0.06, 0.04), hz + rand(-0.09, 0.09) * k * nx, nx, ny, nz, rand(0.014, 0.03), rand(0.1, 0.55) * (0.5 + k * 0.6));
    }
  }
  /** pulsierende Blutung aus einer Baugruppe: obj = Object3D, pos/dir lokal, k = Stärke, dur = Sekunden, hz = Puls */
  bleed(obj, pos, dir, k, dur, hz = 1.5) { if (this.emit.length > 46) this.emit.shift(); this.emit.push({ obj, pos: pos.clone(), dir: dir.clone(), k, dur, hz, t: 0, acc: 0 }); }

  // ---------------------------------------------------------------- Simulation
  update(dt) {
    timeU.value += dt; this.spritzer.update(dt); const W = G.world; if (this.warten.length) this._auftragen(1.2);
    // Blutungen: Stoß im Pulstakt, dazwischen tropft es; die Stärke lässt nach
    for (let i = this.emit.length - 1; i >= 0; i--) {
      const e = this.emit[i]; e.t += dt; if (e.t > e.dur || !e.obj.parent) { this.emit.splice(i, 1); continue; }
      const f = 1 - e.t / e.dur, ph = (e.t * e.hz) % 1, jet = e.hz > 0 ? Math.max(0, Math.sin(Math.min(1, ph * 2.6) * Math.PI)) : 0; e.acc += dt * (3 + 46 * e.k * jet * f) * (G.camera && G.camera.position.distanceToSquared(e.obj.getWorldPosition(_p)) > 900 ? 0.25 : 1);
      if (e.acc < 1) continue;
      _p.copy(e.pos).applyMatrix4(e.obj.matrixWorld); _v.copy(e.dir).transformDirection(e.obj.matrixWorld);
      while (e.acc >= 1) { e.acc--; const s = jet > 0.1 ? (0.5 + 2.1 * e.k * jet * f) * rand(0.75, 1.1) : rand(0.02, 0.15), c = jet > 0.1 ? 0.16 : 0.5; this.drop(_p.x, _p.y, _p.z, (_v.x + rand(-c, c)) * s, (_v.y + rand(-c, c)) * s, (_v.z + rand(-c, c)) * s, rand(0.002, 0.0048), Math.random() < 0.55); }
    }
    // Tropfen
    // Kollision je Tropfen nur jedes dritte Bild, dafür für die ganze seitdem geflogene Strecke (reihum verteilt)
    let n = 0; this.tick = ((this.tick || 0) + 1) % 3;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const p = this.drops[i]; p.life -= dt; let dead = p.life <= 0;
      const sp0 = Math.hypot(p.vx, p.vy, p.vz), dr = Math.max(0, 1 - dt * (0.25 + 0.0042 / p.r * (0.2 + sp0 * 0.12))); p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - 9.81 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (!dead && W && p.k === this.tick) {
        const mx = p.x - p.lx, my = p.y - p.ly, mz = p.z - p.lz, L = Math.hypot(mx, my, mz);
        if (p.mark && sp0 > 0.5 && L > 1e-4) {
          const h = W.raycast(p.lx, p.ly, p.lz, mx / L, my / L, mz / L, L + 0.004, 'bullet');
          if (h) { this._land(p, h.x, h.y, h.z, h.nx, h.ny, h.nz, sp0); dead = true; }
        } else if (p.y - W.heightAt(p.x, p.z) < 0.004) dead = true;
        p.lx = p.x; p.ly = p.y; p.lz = p.z;
      }
      if (dead) { this.drops[i] = this.drops[this.drops.length - 1]; this.drops.pop(); continue; }
    }
    for (const p of this.drops) {
      _n.set(p.vx, p.vy, p.vz); const sp = _n.length(); _n.divideScalar(sp || 1); _q.setFromUnitVectors(_z, _n);
      _p.set(p.x, p.y, p.z); const r0 = 0.0007 + p.r * 0.36, k = 1 + Math.min(Math.min(7, 0.011 / r0), sp * 0.9), w = r0 / Math.sqrt(1 + (k - 1) * 0.6); _s.set(w, w, r0 * k);   // Bewegungsunschärfe: feine Tropfen als Striche, große bleiben rund
      this.dMesh.setMatrixAt(n++, _m.compose(_p, _q, _s));
    }
    this.dMesh.count = n; this.dMesh.instanceMatrix.needsUpdate = true;
    // Stücke
    if (this.bits.length) {
      n = 0;
      for (let i = this.bits.length - 1; i >= 0; i--) { const p = this.bits[i]; p.life -= dt; if (p.life <= 0) { this.bits.splice(i, 1); continue; } if (p.rest) continue;
        p.vy -= 9.81 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; _v.copy(p.w); const a = _v.length() * dt; if (a > 1e-5) p.q.premultiply(_q.setFromAxisAngle(_v.normalize(), a));
        if ((p.trail += dt) > 0.05 && Math.random() < 0.6) { p.trail = 0; this.drop(p.x, p.y, p.z, p.vx * 0.4, p.vy * 0.4, p.vz * 0.4, 0.002); }
        const g = W ? W.groundHeight(p.x, p.z, p.y + 0.2, 0) : 0; if (p.y < g + p.sy) { p.y = g + p.sy * 0.7; if (p.vy < -1.2) { p.vy *= -0.18; p.vx *= 0.4; p.vz *= 0.4; p.w.multiplyScalar(0.3); this.stain(p.x, g, p.z, 0, 1, 0, rand(0.04, 0.1), 3); } else p.rest = true; } }
      for (const p of this.bits) { const f = Math.min(1, p.life); _p.set(p.x, p.y, p.z); _s.set(p.sx * f, p.sy * f, p.sz * f); this.bMesh.setMatrixAt(n, _m.compose(_p, p.q, _s)); this.bMesh.setColorAt(n++, _c.setRGB(...p.c)); }
      this.bMesh.count = n; this.bMesh.instanceMatrix.needsUpdate = true; if (this.bMesh.instanceColor) this.bMesh.instanceColor.needsUpdate = true;
    } else this.bMesh.count = 0;
    // Rinnsale
    for (let i = this.runs.length - 1; i >= 0; i--) {
      const r = this.runs[i]; r.t += dt; if (this.iB.getZ(r.i) !== r.stamp || this._leer(r.i)) { this.runs.splice(i, 1); continue; }
      const L = Math.min(r.len, 0.05 + r.sp * r.t * (1 - 0.35 * Math.min(1, r.t / 6))); _q.setFromUnitVectors(_z, r.n); const ly = _y.clone().applyQuaternion(_q), up = _y.clone().addScaledVector(r.n, -r.n.y).normalize(), ang = Math.atan2(ly.clone().cross(up).dot(r.n), ly.dot(up));
      _q.multiply(_q2.setFromAxisAngle(_z, ang)); _p.set(r.x, r.y, r.z).addScaledVector(up, -L * 0.5).addScaledVector(r.n, 0.012); _s.set(r.w, L, 1); this.sMesh.setMatrixAt(r.i, _m.compose(_p, _q, _s)); this.sMesh.instanceMatrix.needsUpdate = true;
      if (L >= r.len || r.t > 12) this.runs.splice(i, 1);
    }
    // Lachen
    for (const p of this.pools) { p.t += dt; if (!p.m.visible) continue; p.m.material._pool.value.set(0.06 + 0.62 * Math.sqrt(Math.min(1, p.t / p.dur)), p.seed, p.born, p.oel ? 0 : 1); }
  }
  /** Tropfen trifft auf: runder Fleck bei senkrechtem, länglicher bei flachem Aufprall; an Wänden manchmal ein Rinnsal */
  _land(p, x, y, z, nx, ny, nz, sp) {
    const c = Math.abs(p.vx * nx + p.vy * ny + p.vz * nz) / (sp || 1), size = p.r * (6 + Math.min(13, sp * 1.9)) * rand(0.6, 1.25);
    if (c < 0.62) this.stain(x, y, z, nx, ny, nz, size * 1.5, p.r > 0.005 ? 1 : 3, new THREE.Vector3(p.vx, p.vy, p.vz), Math.min(3, 1 / Math.max(0.33, c)), 0.8);
    else this.stain(x, y, z, nx, ny, nz, size * (p.r > 0.006 ? 2 : 1.5), p.r > 0.006 ? 0 : 3, null, 1, 0.8);
    if (p.r > 0.0055 && Math.random() < 0.4) this.run(x, y, z, nx, ny, nz, p.r * 2.4, rand(0.05, 0.3));
  }
}
