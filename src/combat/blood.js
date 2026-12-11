import * as THREE from 'three';
import { G } from '../core/context.js';
import { rand } from '../core/utils.js';

// Blut: fliegende Tropfen mit Flugbahn und Aufprall (jeder größere Tropfen hinterlässt dort, wo er auftrifft, seinen eigenen Fleck),
// feiner Sprühnebel, Spritzmuster nach Energieabgabe des Geschosses (schwache Pistole: Tropfen, schnelles Gewehr: Nebelkegel aus dem Austritt),
// pulsierende Blutungen, Rinnsale an Wänden, Lachen, die sich dem Boden anpassen. Flecken trocknen (dunkler, matter).

const D_CAP = 1100, S_CAP = 1000, B_CAP = 160, X = 4, Y = 2;   // Tropfen, Flecken, Gewebestücke, Kacheln der Fleckentextur
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color(), _z = new THREE.Vector3(0, 0, 1), _y = new THREE.Vector3(0, 1, 0);
const timeU = { value: 0 };

/** Fleckentextur: 8 Kacheln – 0/1 Aufprallfleck mit Zacken und Satelliten, 2/3 längliche Spritzer (Spitze nach oben), 4/5 feiner Sprühregen, 6 runder Tropfen, 7 Wischer/Rinnsal */
let TEX = null;
function splatTexture() {
  if (TEX) return TEX;
  const N = 256, c = document.createElement('canvas'); c.width = N * X; c.height = N * Y; const x = c.getContext('2d');
  let sd = 77123; const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  x.fillStyle = '#fff';
  /** unregelmäßiger Klecks */
  const blob = (cx, cy, rad, jag = 0.25, n = 26) => { x.beginPath(); const ph = r() * 7; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, k = rad * (1 + jag * (Math.sin(a * 3 + ph) * 0.35 + Math.sin(a * 7 + ph * 2) * 0.3 + (i % n ? Math.sin(i * 12.9898 + ph * 78) * 0.35 : Math.sin(ph * 78) * 0.35))); i ? x.lineTo(cx + Math.cos(a) * k, cy + Math.sin(a) * k) : x.moveTo(cx + Math.cos(a) * k, cy + Math.sin(a) * k); } x.closePath(); x.fill(); };
  /** Tropfenspur: Kopf am Anfang, dünner Hals, kleiner Tropfen an der Spitze */
  const tear = (cx, cy, a, len, w) => { const dx = Math.cos(a), dy = Math.sin(a); x.beginPath(); x.moveTo(cx - dy * w, cy + dx * w); x.quadraticCurveTo(cx + dx * len * 0.55 - dy * w * 0.5, cy + dy * len * 0.55 + dx * w * 0.5, cx + dx * len, cy + dy * len); x.quadraticCurveTo(cx + dx * len * 0.55 + dy * w * 0.5, cy + dy * len * 0.55 - dx * w * 0.5, cx + dy * w, cy - dx * w); x.closePath(); x.fill(); blob(cx, cy, w * 1.05, 0.12, 14); if (r() < 0.6) blob(cx + dx * len * (1.08 + r() * 0.25), cy + dy * len * (1.08 + r() * 0.25), w * (0.2 + r() * 0.25), 0.1, 8); };
  const cell = (i, fn) => { x.save(); x.beginPath(); x.rect((i % X) * N + 2, Math.floor(i / X) * N + 2, N - 4, N - 4); x.clip(); x.translate((i % X) * N + N / 2, Math.floor(i / X) * N + N / 2); fn(); x.restore(); };
  for (const i of [0, 1]) cell(i, () => { blob(0, 0, 40 + r() * 8, 0.3, 40); for (let k = 0; k < 6; k++) blob((r() - 0.5) * 50, (r() - 0.5) * 50, 10 + r() * 18, 0.3); for (let k = 0; k < 9; k++) { const a = r() * 6.283; tear(Math.cos(a) * 34, Math.sin(a) * 34, a, 8 + r() ** 2.5 * 40, 2 + r() * 4); } /* wenige, kurze Ausläufer (keine Comic-Sterne) */ for (let k = 0; k < 46; k++) { const a = r() * 6.283, d = 55 + r() ** 1.5 * 62; blob(Math.cos(a) * d, Math.sin(a) * d, 0.9 + r() ** 3 * 5, 0.15, 9); } });
  for (const i of [2, 3]) cell(i, () => { for (let k = 0; k < 15; k++) { const px = (r() - 0.5) * 110, py = 70 - r() * 120; tear(px, py, -Math.PI / 2 + px * 0.004 + (r() - 0.5) * 0.22, 22 + r() * 62, 2 + r() ** 2 * 8); } for (let k = 0; k < 30; k++) blob((r() - 0.5) * 190, (r() - 0.5) * 200, 0.8 + r() ** 2 * 3, 0.15, 8); });
  for (const i of [4, 5]) cell(i, () => { for (let k = 0; k < 420; k++) { const a = r() * 6.283, d = r() ** 0.8 * 116; const q = 0.5 + r() ** 5 * 5.5 * (1 - d / 150); x.beginPath(); x.ellipse(Math.cos(a) * d, Math.sin(a) * d, q, q * (1 + r() * 0.7), a, 0, 7); x.fill(); } });
  cell(6, () => { blob(0, 0, 62, 0.07, 48); for (let k = 0; k < 7; k++) { const a = r() * 6.283; tear(Math.cos(a) * 58, Math.sin(a) * 58, a, 8 + r() * 22, 1.5 + r() * 3); } for (let k = 0; k < 9; k++) { const a = r() * 6.283, d = 85 + r() * 30; blob(Math.cos(a) * d, Math.sin(a) * d, 1 + r() * 3.5, 0.1, 8); } });
  cell(7, () => { x.beginPath(); x.moveTo(-9, -118); x.bezierCurveTo(-13, -60, -5, -10, -8, 60); x.bezierCurveTo(-13, 92, -15, 112, 0, 118); x.bezierCurveTo(15, 112, 13, 92, 8, 60); x.bezierCurveTo(5, -10, 13, -60, 9, -118); x.closePath(); x.fill(); });
  TEX = new THREE.CanvasTexture(c); TEX.anisotropy = 8; TEX.generateMipmaps = true; return TEX;
}
/** Blutmaterial: frisch dunkelrot und nass glänzend, mit der Zeit braun und matt; Rand leicht erhaben */
function bloodMaterial(pool) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, map: pool ? null : splatTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, roughness: 0.2 });
  if (pool) m._pool = { value: new THREE.Vector4(0, 0, 0, 1) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBT = timeU; if (pool) sh.uniforms.uPool = m._pool;
    sh.vertexShader = (pool ? 'varying vec2 vPu;\n' : 'attribute vec4 iB; varying vec2 vB;\n') + sh.vertexShader.replace('#include <uv_vertex>', pool ? '#include <uv_vertex>\n vPu = uv * 2.0 - 1.0;' : `#include <uv_vertex>\n vMapUv = (uv * 0.984 + 0.008 + vec2(iB.x, ${Y - 1}.0 - iB.y)) / vec2(${X}.0, ${Y}.0); vB = iB.zw;`);
    sh.fragmentShader = `uniform float uBT; ${pool ? `varying vec2 vPu; uniform vec4 uPool;
      float ph(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float pn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(ph(i), ph(i+vec2(1,0)), f.x), mix(ph(i+vec2(0,1)), ph(i+vec2(1,1)), f.x), f.y); }` : 'varying vec2 vB;'}\n` + sh.fragmentShader
      .replace('#include <map_fragment>', pool ? `
        float pd = length(vPu) + (pn(vPu * 2.6 + uPool.y) - 0.5) * 0.42 + (pn(vPu * 7.0 + uPool.y) - 0.5) * 0.14;
        float bA = smoothstep(uPool.x, uPool.x - 0.035, pd), bAge = uBT - uPool.z, bThick = smoothstep(uPool.x, uPool.x - 0.16, pd);` : `
        float bA = smoothstep(0.35, 0.62, texture2D(map, vMapUv).a), bAge = uBT - vB.x, bThick = bA * vB.y;`)
      .replace('#include <color_fragment>', `
        float bDry = smoothstep(8.0, 90.0, bAge);
        vec3 fresh = mix(vec3(0.085, 0.003, 0.0026), vec3(0.03, 0.001, 0.001), bThick), old = mix(vec3(0.070, 0.010, 0.007), vec3(0.022, 0.0035, 0.003), bThick);
        diffuseColor.rgb = mix(fresh, old, bDry); diffuseColor.a = bA * mix(0.86, 0.97, bThick); if (diffuseColor.a < 0.02) discard;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(${pool ? '0.07' : '0.3'}, 0.66, bDry * ${pool ? '0.6' : '1.0'});`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); float bh = ${pool ? 'bThick * 0.004' : 'bA * 0.0011'};
          vec3 gr = sign(dt) * (dFdx(bh) * r1 + dFdy(bh) * r2); normal = normalize(abs(dt) * normal - gr); }`);
  };
  m.customProgramCacheKey = () => 'blood' + (pool ? 'P' : 'S');
  return m;
}

export class Blood {
  constructor(scene) {
    this.scene = scene; this.drops = []; this.bits = []; this.pools = []; this.emit = []; this.runs = [];
    this.dMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x3c0303, roughness: 0.12 }), D_CAP);
    this.dMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.dMesh.frustumCulled = false; this.dMesh.count = 0; scene.add(this.dMesh);
    const g = new THREE.PlaneGeometry(1, 1); this.iB = new THREE.InstancedBufferAttribute(new Float32Array(S_CAP * 4), 4); g.setAttribute('iB', this.iB);
    this.sMesh = new THREE.InstancedMesh(g, bloodMaterial(false), S_CAP); this.sMesh.frustumCulled = false; this.sMesh.count = 0; this.sMesh.receiveShadow = true; this.sMesh.renderOrder = 1; scene.add(this.sMesh);
    this.sIdx = 0; this.sCount = 0;
    // Gewebe-/Knochenstücke
    const bg = new THREE.IcosahedronGeometry(1, 1), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const k = 0.75 + 0.5 * Math.abs(Math.sin(bp.getX(i) * 9.1 + bp.getY(i) * 5.3 + bp.getZ(i) * 7.7)); bp.setXYZ(i, bp.getX(i) * k, bp.getY(i) * k, bp.getZ(i) * k); } bg.computeVertexNormals();
    this.bMesh = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ roughness: 0.3 }), B_CAP); this.bMesh.setColorAt(0, _c.set(0xffffff)); this.bMesh.frustumCulled = false; this.bMesh.count = 0; this.bMesh.castShadow = true; scene.add(this.bMesh);
    this.acc = 0;
  }
  clear() { this.drops.length = this.bits.length = this.emit.length = this.runs.length = 0; for (const p of this.pools) { this.scene.remove(p.m); p.m.geometry.dispose(); p.m.material.dispose(); } this.pools.length = 0; this.sIdx = this.sCount = this.sMesh.count = this.dMesh.count = this.bMesh.count = 0; }

  // ---------------------------------------------------------------- Bausteine
  drop(x, y, z, vx, vy, vz, r, mark = true) { if (this.drops.length >= D_CAP) return; this.drops.push({ x, y, z, vx, vy, vz, r, mark, life: 1.9, lx: x, ly: y, lz: z, k: (this.dk = ((this.dk || 0) + 1) % 3) }); }
  bit(x, y, z, vx, vy, vz, size, bone) {
    if (this.bits.length >= B_CAP) this.bits.shift();
    this.bits.push({ x, y, z, vx, vy, vz, sx: size * rand(0.6, 1.3), sy: size * rand(0.3, 0.7), sz: size * rand(0.6, 1.2), q: new THREE.Quaternion().random(), w: new THREE.Vector3(rand(-18, 18), rand(-18, 18), rand(-18, 18)), c: bone ? [0.26, 0.16, 0.11] : [rand(0.06, 0.16), 0.008, 0.007], life: 40, rest: false, trail: 0 });
  }
  /** feiner Sprühnebel */
  mist(x, y, z, dx, dy, dz, n, speed, size, alpha = 0.34) {
    const E = G.effects; if (!E) return;
    for (let i = 0; i < n; i++) { const sp = rand(0.15, 1) * speed, c = 0.3; E.smoke.spawn({ x: x + dx * 0.02, y: y + dy * 0.02, z: z + dz * 0.02, vx: (dx + rand(-c, c)) * sp, vy: (dy + rand(-c * 0.7, c)) * sp, vz: (dz + rand(-c, c)) * sp, color: new THREE.Color([0xa3190f, 0x86120b, 0xb82414][i % 3]), size: size * rand(0.5, 1), grow: size * rand(2.2, 4.2), life: rand(0.3, 0.8), alpha, drag: 5.5, fadeIn: 0.008, buoy: -0.25 }); }
  }
  /** Fleck auf einer Fläche. kind: 0 Aufprall, 1 länglich, 2 Sprühregen, 3 Tropfen, 4 Rinnsal; align = Richtung, in die der Fleck ausläuft */
  stain(x, y, z, nx, ny, nz, size, kind = 0, align = null, stretch = 1, thick = 1) {
    _n.set(nx, ny, nz); if (G.terrain && ny > 0.99 && Math.abs(G.terrain.heightAt(x, z) - y) < 0.06) { const t = G.terrain.normalAt(x, z); _n.set(t.x, t.y, t.z); }
    _q.setFromUnitVectors(_z, _n);
    let ang = Math.random() * 6.283;
    if (align) { _v.copy(align).addScaledVector(_n, -align.dot(_n)); if (_v.lengthSq() > 1e-5) { _v.normalize(); const ly = _y.clone().applyQuaternion(_q); ang = Math.atan2(ly.clone().cross(_v).dot(_n), ly.dot(_v)); } }
    _q.multiply(_q2.setFromAxisAngle(_z, ang));
    const lift = 0.008 + Math.random() * 0.006, i = this.sIdx, flip = kind === 4 ? 1 : Math.random() < 0.5 ? -1 : 1;
    _p.set(x, y, z).addScaledVector(_n, lift); _s.set(size * flip, size * stretch, 1);
    if (flip < 0) { _q.multiply(_q2.setFromAxisAngle(_z, 0)); _s.x = size; }   // (keine Spiegelung: sonst läge die Rückseite oben)
    this.sMesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    const cell = [Math.random() < 0.5 ? 0 : 1, Math.random() < 0.5 ? 2 : 3, Math.random() < 0.5 ? 4 : 5, 6, 7][kind];
    this.iB.setXYZW(i, cell % X, Math.floor(cell / X), timeU.value, thick);
    this.sIdx = (i + 1) % S_CAP; this.sCount = Math.min(S_CAP, this.sCount + 1); this.sMesh.count = this.sCount; this.sMesh.instanceMatrix.needsUpdate = true; this.iB.needsUpdate = true;
    return i;
  }
  /** Rinnsal an einer senkrechten Fläche: wächst langsam nach unten */
  run(x, y, z, nx, ny, nz, w, len) {
    if (Math.abs(ny) > 0.35 || this.runs.length > 40) return;
    w *= 7;   // (die Bahn füllt nur einen schmalen Streifen der Kachel)
    const i = this.stain(x, y - 0.02, z, nx, ny, nz, w, 4, new THREE.Vector3(0, 1, 0), 0.05 / w, 0.9);
    this.runs.push({ i, x, y, z, n: new THREE.Vector3(nx, ny, nz), w, len, t: 0, sp: rand(0.05, 0.16), stamp: this.iB.getZ(i) });
  }
  /** Blutlache: wächst, folgt dem Boden */
  pool(x, y, z, size = 0.7, rate = 1) {
    if (!G.world) return;
    if (this.pools.length >= 22) { const o = this.pools.shift(); this.scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); }
    // hangabwärts versetzt und gestreckt
    const t = G.terrain && Math.abs(G.terrain.heightAt(x, z) - y) < 0.15 ? G.terrain.normalAt(x, z) : { x: 0, y: 1, z: 0 }, sl = Math.hypot(t.x, t.z), ax = sl > 0.01 ? Math.atan2(t.x, t.z) : Math.random() * 6.283, k = 1 + Math.min(1.1, sl * 4);
    const cx = x + t.x * size * 0.9, cz = z + t.z * size * 0.9, N = 14, g = new THREE.PlaneGeometry(size * 1.5, size * 1.5 * k, N, N); g.rotateX(-Math.PI / 2); g.rotateY(ax);
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const wy = G.world.groundHeight(cx + p.getX(i), cz + p.getZ(i), y + 0.12, 0); p.setY(i, (Math.abs(wy - y) < 0.35 ? wy : y) - y + 0.012); }
    g.computeVertexNormals();
    const mat = bloodMaterial(true), m = new THREE.Mesh(g, mat); m.position.set(cx, y, cz); m.receiveShadow = true; m.renderOrder = 1; this.scene.add(m);
    this.pools.push({ m, t: 0, dur: 22 / rate, seed: Math.random() * 50, born: timeU.value });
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
    timeU.value += dt; const W = G.world;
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
      _p.set(p.x, p.y, p.z); const k = 1 + Math.min(Math.min(6, 0.016 / p.r), sp * 0.8), w = p.r / Math.sqrt(1 + (k - 1) * 0.45); _s.set(w, w, p.r * k);   // Bewegungsunschärfe: feine Tropfen als Striche, große bleiben rund this.dMesh.setMatrixAt(n++, _m.compose(_p, _q, _s));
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
      const r = this.runs[i]; r.t += dt; if (this.iB.getZ(r.i) !== r.stamp) { this.runs.splice(i, 1); continue; }
      const L = Math.min(r.len, 0.05 + r.sp * r.t * (1 - 0.35 * Math.min(1, r.t / 6))); _q.setFromUnitVectors(_z, r.n); const ly = _y.clone().applyQuaternion(_q), up = _y.clone().addScaledVector(r.n, -r.n.y).normalize(), ang = Math.atan2(ly.clone().cross(up).dot(r.n), ly.dot(up));
      _q.multiply(_q2.setFromAxisAngle(_z, ang)); _p.set(r.x, r.y, r.z).addScaledVector(up, -L * 0.5).addScaledVector(r.n, 0.012); _s.set(r.w, L, 1); this.sMesh.setMatrixAt(r.i, _m.compose(_p, _q, _s)); this.sMesh.instanceMatrix.needsUpdate = true;
      if (L >= r.len || r.t > 12) this.runs.splice(i, 1);
    }
    // Lachen
    for (const p of this.pools) { p.t += dt; p.m.material._pool.value.set(0.06 + 0.62 * Math.sqrt(Math.min(1, p.t / p.dur)), p.seed, p.born, 1); }
  }
  /** Tropfen trifft auf: runder Fleck bei senkrechtem, länglicher bei flachem Aufprall; an Wänden manchmal ein Rinnsal */
  _land(p, x, y, z, nx, ny, nz, sp) {
    const c = Math.abs(p.vx * nx + p.vy * ny + p.vz * nz) / (sp || 1), size = p.r * (9 + Math.min(16, sp * 2.2));
    if (c < 0.62) this.stain(x, y, z, nx, ny, nz, size * 1.5, p.r > 0.005 ? 1 : 3, new THREE.Vector3(p.vx, p.vy, p.vz), Math.min(3, 1 / Math.max(0.33, c)), 0.8);
    else this.stain(x, y, z, nx, ny, nz, size * (p.r > 0.006 ? 2 : 1.5), p.r > 0.006 ? 0 : 3, null, 1, 0.8);
    if (p.r > 0.0055 && Math.random() < 0.4) this.run(x, y, z, nx, ny, nz, p.r * 2.4, rand(0.05, 0.3));
  }
}
