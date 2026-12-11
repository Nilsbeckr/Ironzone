import * as THREE from 'three';
import { G } from '../../core/context.js';
import { PhysicsWorld, MAT } from '../physics.js';
import { Terrain } from '../terrain.js';
import { Builder } from '../builder.js';
import { makeRng, makeNoise, clamp } from '../../core/utils.js';

/** Erzeugt Terrain + Physikwelt + Builder für eine Karte */
export function createWorld({ size, res, height, color, flats = [], groundMat = MAT.ground, seed = 1 }) {
  const half = size / 2;
  const terrain = new Terrain({ size, res: res ?? Math.round(size / 2), height, color, flats });
  const world = new PhysicsWorld(-half, -half, half, half, 8);
  world.terrain = terrain; world.groundMat = groundMat;
  const mesh = terrain.buildMesh();
  G.scene.add(mesh);
  const rng = makeRng(seed + 99);
  const b = new Builder(world, terrain, rng);
  G.world = world; G.terrain = terrain;
  return { terrain, world, b, rng, mesh };
}

export function distToSeg(px, pz, ax, az, bx, bz) {
  const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
  let t = l2 ? ((px - ax) * ex + (pz - az) * ez) / l2 : 0; t = clamp(t, 0, 1);
  return Math.hypot(px - ax - ex * t, pz - az - ez * t);
}
export function nearRoad(roads, x, z) {
  let d = Infinity;
  for (const r of roads) for (let i = 0; i < r.length - 1; i++) d = Math.min(d, distToSeg(x, z, r[i][0], r[i][1], r[i + 1][0], r[i + 1][1]));
  return d;
}

/** Bäume/Büsche/Felsen verstreuen, wobei Sperrkreise frei bleiben */
export function scatter(b, rng, n, area, avoid, fn) {
  let placed = 0, tries = 0;
  while (placed < n && tries++ < n * 8) {
    const x = rng.range(area[0], area[2]), z = rng.range(area[1], area[3]);
    let ok = true;
    for (const a of avoid) if (Math.hypot(x - a[0], z - a[1]) < a[2]) { ok = false; break; }
    if (!ok) continue;
    if (fn(x, z) !== false) placed++;
  }
}

/** Sandsack-Stellung (Ring mit Lücken) */
export function sandbagFort(b, x, z, r, yaw = 0, gaps = 2) {
  const seg = 8;
  for (let i = 0; i < seg; i++) {
    if (gaps >= 1 && i === 0) continue;
    if (gaps >= 2 && i === seg / 2) continue;
    const a = yaw + (i + 0.5) / seg * Math.PI * 2;
    const len = 2 * r * Math.sin(Math.PI / seg) + 0.2;
    b.sandbags(x + Math.cos(a) * r, z + Math.sin(a) * r, len, -a, 1.0);
  }
}

/** Team-Basis (Hauptquartier) */
export function addBase(b, x, z, yaw, team) {
  const color = team === 0 ? 0x3567c4 : 0xbf4430;
  const y = b.ground(x, z);
  const f = b.frame(x, z, yaw, y);
  // Zelte
  for (const [lx, lz] of [[-6, 4], [6, 4]]) {
    const [wx, wz] = f.p(lx, lz);
    const g = new THREE.CylinderGeometry(1, 1, 4.5, 3); g.rotateX(-Math.PI / 2); g.scale(3.4 / 1.732, 2.2 / 1.5, 1); g.translate(0, 2.2 / 3, 0);
    g.rotateY(yaw); g.translate(wx, b.ground(wx, wz), wz);
    b.add(g, 0x5d6a43, 0.03);
    b.world.addBox(wx, b.ground(wx, wz), wz, 3.2, 1.6, 4.5, yaw, MAT.foliage, { solid: true, bullet: false });
  }
  for (let i = 0; i < 4; i++) { const [cx, cz] = f.p(-2 + i * 1.3, -3); b.crate(cx, cz, 1.0, yaw + 0.2 * i); }
  // Fahne
  const [fx, fz] = f.p(0, 0);
  b.cyl(fx, b.ground(fx, fz), fz, 0.06, 7, 0xcccccc, 6, MAT.metal);
  b.box(fx + 0.6, b.ground(fx, fz) + 5.9, fz, 1.2, 0.8, 0.04, 0, color, MAT.foliage, { collide: false });
  b.sandbags(...f.p(-4, -7), 4, yaw, 1); b.sandbags(...f.p(4, -7), 4, yaw, 1);
}

/** Flagge/Markierung eines Eroberungspunkts (dynamisch eingefärbt) */
export function makePointFlag(p) {
  // Fahne auf dem Boden, nicht auf Dächern/Türmen: steht in der Mitte ein Bauwerk (z. B. Mühle), rückt der Mast ins Freie daneben
  const T = G.terrain, free = (x, z) => (G.nav ? G.nav.walkableAt(x, z) : true) && G.world.groundHeight(x, z, T.heightAt(x, z) + 2.5) - T.heightAt(x, z) < 0.35;
  let fx = p.x, fz = p.z;
  if (!free(fx, fz)) {
    search: for (let r = 1.5; r <= p.r; r += 1) for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (free(x, z) && free(x + 0.6, z) && free(x, z + 0.6)) { fx = x; fz = z; break search; }
    }
  }
  const y = G.world.groundHeight(fx, fz, T.heightAt(fx, fz) + 1.0);
  const grp = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 8, 6), new THREE.MeshStandardMaterial({ color: 0xdddddd }));
  pole.position.y = 4; pole.castShadow = true; grp.add(pole);
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 0.04), new THREE.MeshStandardMaterial({ color: 0xaaaaaa, flatShading: true }));
  cloth.position.set(0.82, 7.4, 0); cloth.castShadow = true; grp.add(cloth);
  // Bodenring
  const ring = new THREE.Mesh(new THREE.RingGeometry(p.r - 0.25, p.r, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.15; grp.add(ring);
  grp.position.set(fx, y, fz);
  ring.position.x = p.x - fx; ring.position.z = p.z - fz;   // Bodenring bleibt um den Punkt zentriert
  G.scene.add(grp);
  p.flag = { grp, cloth, ring, y: G.world.groundHeight(p.x, p.z, T.heightAt(p.x, p.z) + 1.0) };
  // Ring an das Terrain anpassen: einfach etwas höher legen
  ring.position.y = 0.3;
  return grp;
}

/** Normal-Map für Wasserwellen (kachelbar, aus mehreren Rauschschichten) */
let WATER_N = null;
function waterNormals() {
  if (WATER_N) return WATER_N;
  const N = 256, M = N - 1, H = new Float32Array(N * N), r = makeRng(404);
  for (let o = 0; o < 4; o++) {
    const cells = 6 << o, g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * cells, fy = y / N * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const p = g[(iy % cells) * cells + ix % cells], q = g[(iy % cells) * cells + (ix + 1) % cells], u = g[((iy + 1) % cells) * cells + ix % cells], v = g[((iy + 1) % cells) * cells + (ix + 1) % cells];
      H[y * N + x] += (p + (q - p) * sx + (u - p) * sy + (p - q - u + v) * sx * sy) * 0.5 ** o;
    }
  }
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = (H[y * N + ((x + 1) & M)] - H[y * N + ((x - 1) & M)]) * 5, dy = (H[((y + 1) & M) * N + x] - H[((y - 1) & M) * N + x]) * 5;
    d[i * 4] = Math.max(0, Math.min(255, 127.5 - dx * 127.5)); d[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 - dy * 127.5)); d[i * 4 + 2] = H[i] * 133; d[i * 4 + 3] = 255;
  }
  WATER_N = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  WATER_N.wrapS = WATER_N.wrapT = THREE.RepeatWrapping; WATER_N.generateMipmaps = true; WATER_N.minFilter = THREE.LinearMipmapLinearFilter; WATER_N.magFilter = THREE.LinearFilter; WATER_N.anisotropy = 8; WATER_N.needsUpdate = true;
  return WATER_N;
}

/** Wasserfläche: spiegelt den Himmel (Fresnel), laufende Wellen als Normalen, am Ufer flach durchsichtig mit Schaumsaum,
 *  zur Tiefe hin dunkel – die Wassertiefe kommt aus dem Höhenfeld des Geländes. */
export function addWater(level, size, color = 0x3a7fa8) {
  const T = G.terrain, n = T.res + 1, dep = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) dep[i] = Math.max(0, Math.min(255, (level - T.h[i]) / 6 * 255));
  const depTex = new THREE.DataTexture(dep, n, n, THREE.RedFormat); depTex.magFilter = depTex.minFilter = THREE.LinearFilter; depTex.needsUpdate = true;
  const g = new THREE.PlaneGeometry(size * 3.4, size * 3.4, 1, 1); g.rotateX(-Math.PI / 2);
  const deep = new THREE.Color(color).multiplyScalar(0.16).lerp(new THREE.Color(0x02161f), 0.5), shallow = new THREE.Color(0x3f8f86).multiplyScalar(0.55);
  const U = { uTime: { value: 0 }, uDep: { value: depTex }, uWN: { value: waterNormals() }, uSizeI: { value: 1 / T.size }, uDeep: { value: deep }, uShallow: { value: shallow } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.07, metalness: 0.0, transparent: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vWaterPos;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `uniform float uTime, uSizeI; uniform sampler2D uDep, uWN; uniform vec3 uDeep, uShallow; varying vec3 vWaterPos;
      vec3 wSample(vec2 p) { return texture2D(uWN, p).xyz; }\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 wp = vWaterPos.xz;
        vec2 duv = wp * uSizeI + 0.5;
        float depth = (duv.x < 0.0 || duv.x > 1.0 || duv.y < 0.0 || duv.y > 1.0) ? 6.0 : texture2D(uDep, duv).r * 6.0;
        // Wellen: drei gegeneinander laufende Schichten (große Dünung, mittlere Wellen, Kräuseln)
        vec3 w1 = wSample(wp * 0.021 + uTime * vec2(0.011, 0.006)), w2 = wSample(wp * 0.073 + uTime * vec2(-0.021, 0.017)), w3 = wSample(wp * 0.27 + uTime * vec2(0.05, -0.04));
        float calm = smoothstep(0.0, 1.6, depth);                       // im Flachen ruhiger
        vec2 wn = ((w1.xy - 0.5) * 0.9 + (w2.xy - 0.5) * 0.7 + (w3.xy - 0.5) * 0.45) * (0.35 + 0.65 * calm);
        float dist = length(vWaterPos - cameraPosition);
        wn *= 1.0 / (1.0 + dist * 0.004);                              // in der Ferne glatter (kein Flimmern)
        float dk = 1.0 - exp(-depth * 0.75);
        diffuseColor.rgb = mix(uShallow, uDeep, dk);
        diffuseColor.a = mix(0.28, 0.97, dk);
        // Schaumsaum am Ufer, vom Wellengang bewegt
        float fl = depth + (w2.z - 0.5) * 0.25 + sin(uTime * 0.9 + wp.x * 0.15 + wp.y * 0.11) * 0.06;
        float foam = smoothstep(0.28, 0.02, fl) * smoothstep(0.25, 0.6, w3.z + w2.z * 0.5) * step(0.004, depth);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.9), foam);
        diffuseColor.a = max(diffuseColor.a, foam * 0.9);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.06, 0.7, foam);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(normalize(vec3(wn.x, 1.0, wn.y)), 0.0)).xyz);');
  };
  mat.customProgramCacheKey = () => 'water2';
  const m = new THREE.Mesh(g, mat);
  m.position.y = level; m.receiveShadow = true; m.name = 'water'; m.renderOrder = 1; m.userData.noAO = true;
  m.userData.animate = (t) => { U.uTime.value = t; };
  G.scene.add(m); G.water = m;
  return m;
}

export { makeRng, makeNoise, MAT };
