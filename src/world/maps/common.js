import * as THREE from 'three';
import { G, teamStoff } from '../../core/context.js';
import { PhysicsWorld, MAT } from '../physics.js';
import { Terrain } from '../terrain.js';
import { Builder } from '../builder.js';
import { makeRng, makeNoise, clamp } from '../../core/utils.js';
import { spiegelnd } from '../../core/spiegel.js';
import { DURCHLICHT } from '../../core/geteilt.js';

/** Erzeugt Terrain + Physikwelt + Builder für eine Karte */
export function createWorld({ size, res, height, color, flats = [], groundMat = MAT.ground, seed = 1, natur = null }) {
  const half = size / 2;
  const terrain = new Terrain({ size, res: res ?? size, height, color, flats, natur });
  const world = new PhysicsWorld(-half, -half, half, half, 8);
  world.terrain = terrain; world.groundMat = groundMat;
  const mesh = terrain.buildMesh();
  G.scene.add(mesh);
  const rng = makeRng(seed + 99);
  const b = new Builder(world, terrain, rng);
  G.world = world; G.terrain = terrain;
  return { terrain, world, b, rng, mesh };
}

export { wegeVerlaengern } from '../umland.js';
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
  const color = teamStoff(team);
  const y = b.ground(x, z);
  const f = b.frame(x, z, yaw, y);
  // Zelte
  for (const [lx, lz] of [[-6, 4], [6, 4]]) {
    b.zelt(...f.p(lx, lz), yaw);
  }
  for (let i = 0; i < 4; i++) { const [cx, cz] = f.p(-2 + i * 1.3, -3); b.crate(cx, cz, 1.0, yaw + 0.2 * i); }
  // Fahne
  const [fx, fz] = f.p(0, 0);
  b.fahnenmast(fx, fz, 7, 1.5, 0.95, color, 0.4);
  // Lagerleben: Munition, Kanister, Fässer, Sperren am Zugang
  for (const [lx, lz, a] of [[-3.4, 1.6, 0.2], [-3.3, 0.9, 0.05], [3.6, 1.2, 1.3]]) b.ding('munikiste', ...f.p(lx, lz), yaw + a, 0xffffff, { mat: MAT.wood, fest: false });
  for (const [lx, lz, a] of [[-2.7, 1.9, 0.6], [-2.4, 2.1, 1.4], [4.1, 0.7, 2.2]]) b.ding('kanister', ...f.p(lx, lz), yaw + a, 0xffffff, { mat: MAT.metal, fest: false });
  b.ding('palette', ...f.p(3.2, -2.9), yaw + 0.3, 0xffffff, { mat: MAT.wood, fest: false }); b.barrel(...f.p(8.6, 0.6), 0x4a5236); b.barrel(...f.p(9.2, 0.9), 0x4a5236);
  for (const s of [-1, 1]) b.ding('korb', ...f.p(s * 7.6, -7.2), yaw, 0xffffff, { mat: MAT.dirt, deckung: true, sicht: true });
  b.sandbags(...f.p(-4, -7), 4, yaw, 1); b.sandbags(...f.p(4, -7), 4, yaw, 1);
}

const FAHNE = { value: new THREE.Vector2() };   // Zeit, Windstärke 0…1
/** Fahnentuch: grobes Gewebe, doppelt genähter Saum, Hohlsaum am Mast, breiter Streifen mit Ring, Flecken und Knicke. Grau gezeichnet, die Farbe gibt das Team */
let TUCH = null;
function tuchbild() {
  if (TUCH) return TUCH; const W = 512, H = 320, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }), g = (v) => `rgb(${v},${v},${v})`;
  x.fillStyle = g(208); x.fillRect(0, 0, W, H); x.fillStyle = g(74); x.fillRect(0, H * 0.36, W, H * 0.28); x.fillStyle = g(208); x.beginPath(); x.arc(W * 0.4, H / 2, H * 0.25, 0, 7); x.fill(); x.lineWidth = H * 0.05; x.strokeStyle = g(74); x.beginPath(); x.arc(W * 0.4, H / 2, H * 0.185, 0, 7); x.stroke();
  x.fillStyle = g(74); for (let k = 0; k < 3; k++) { x.beginPath(); const y = H * (0.44 + k * 0.055), m = W * 0.4, b = H * 0.085, s = H * 0.036; x.moveTo(m - b, y + s); x.lineTo(m, y - s * 0.4); x.lineTo(m + b, y + s); x.lineTo(m + b, y + s * 2); x.lineTo(m, y + s * 0.6); x.lineTo(m - b, y + s * 2); x.fill(); }   // drei Winkel im Ring
  const R = makeRng(77); for (let i = 0; i < 26; i++) { const r = 20 + R() * 90, a = R() * W, b = R() * H, q = x.createRadialGradient(a, b, 0, a, b, r), v = R() < 0.6 ? '70,58,40' : '255,250,240'; q.addColorStop(0, `rgba(${v},${0.05 + R() * 0.09})`); q.addColorStop(1, `rgba(${v},0)`); x.fillStyle = q; x.fillRect(0, 0, W, H); }
  x.fillStyle = 'rgba(0,0,0,0.16)'; for (const [a, b, w, h] of [[0, 0, W, 9], [0, H - 9, W, 9], [W - 11, 0, 11, H]]) x.fillRect(a, b, w, h); x.fillStyle = g(196); x.fillRect(0, 0, 22, H); x.strokeStyle = 'rgba(20,18,14,0.5)'; x.setLineDash([5, 3]); x.lineWidth = 1.4; for (const [a, b, u, v] of [[22, 9.5, W - 12, 9.5], [22, H - 9.5, W - 12, H - 9.5], [W - 12, 9, W - 12, H - 9], [22, 0, 22, H], [18, 0, 18, H]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(u, v); x.stroke(); }
  const d = x.getImageData(0, 0, W, H), p = d.data; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4, f = 0.95 + 0.05 * ((i ^ j) & 1) + (R() - 0.5) * 0.05; p[k] *= f; p[k + 1] *= f * 0.99; p[k + 2] *= f * 0.955; } x.putImageData(d, 0, 0);
  TUCH = new THREE.CanvasTexture(c); TUCH.colorSpace = THREE.SRGBColorSpace; TUCH.anisotropy = 8; return TUCH;
}
/** Fahnenstoff im Wind: Wellen laufen vom Mast zum freien Ende und werden dabei größer, bei wenig Wind hängt das Tuch durch; dünner Stoff lässt Gegenlicht durch */
const TUCH_VERT = `#include <common>
uniform vec2 uFahne;
vec3 tuch( vec2 p ) { float u = p.x / 1.7 + 0.5, v = 0.5 - p.y / 1.05, w = uFahne.y, t = uFahne.x * ( 3.2 + 4.0 * w ), a = p.x * 4.1 + v * 1.5 - t, b = p.x * 8.7 - v * 2.6 - t * 1.63, k = sqrt( max( u, 0.0 ) );
  float haengt = ( 1.0 - w ) * ( 1.0 - w ), z = k * ( ( 0.05 + 0.13 * w ) * sin( a ) + ( 0.02 + 0.035 * w ) * sin( b + 0.8 * sin( a * 0.5 ) ) ) + 0.05 * u * sin( v * 5.0 + t * 0.4 );
  return vec3( -0.85 + 1.7 * u * ( 0.97 - 0.42 * haengt ) , p.y - u * u * ( 0.10 + 0.95 * haengt ) - 0.03 * u * sin( a * 0.7 ), z * ( 1.0 + 0.6 * haengt ) ); }`;
function fahnentuch() {
  const m = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, map: tuchbild(), side: THREE.DoubleSide, roughness: 0.92 }); m.defines = { ...m.defines, LAUB: 1 };
  m.onBeforeCompile = (sh) => { sh.uniforms.uFahne = FAHNE;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', TUCH_VERT)
      .replace('#include <beginnormal_vertex>', 'vec3 tuP = tuch( position.xy ), objectNormal = normalize( cross( tuch( position.xy + vec2( 0.02, 0.0 ) ) - tuP, tuch( position.xy + vec2( 0.0, 0.02 ) ) - tuP ) );').replace('#include <begin_vertex>', 'vec3 transformed = tuP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${DURCHLICHT('vec3( 1.0, 0.96, 0.88 )', '0.42', '0.05', '0.35')}`); };
  m.customProgramCacheKey = () => 'fahne2'; return m;
}
function tuchschatten() { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (sh) => { sh.uniforms.uFahne = FAHNE; sh.vertexShader = sh.vertexShader.replace('#include <common>', TUCH_VERT).replace('#include <begin_vertex>', 'vec3 transformed = tuch( position.xy );'); }; m.customProgramCacheKey = () => 'fahne2t'; return m; }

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
  const pole = new THREE.Mesh(new THREE.LatheGeometry([[0.075, 0], [0.07, 1], [0.035, 8], [0.06, 8.04], [0.07, 8.1], [0.04, 8.16], [0, 8.17]].map(([r, h]) => new THREE.Vector2(r, h)), 12), new THREE.MeshStandardMaterial({ color: 0xc4c6c4, metalness: 0.6, roughness: 0.42 }));
  pole.castShadow = pole.receiveShadow = true; grp.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.05, 40, 16), fahnentuch());
  cloth.position.set(0.9, 7.4, 0); cloth.castShadow = cloth.receiveShadow = true; cloth.customDepthMaterial = tuchschatten(); cloth.visible = false; cloth.onBeforeRender = () => { const w = G.wind || { x: 0, z: 0 }; FAHNE.value.set(G.time, G.map?.innen ? 0.15 : Math.min(1, 0.35 + Math.hypot(w.x, w.z) * 0.16)); }; grp.add(cloth);
  const decke = G.world.ceilingAt(fx, fz, y + 1); if (G.map?.innen) grp.scale.setScalar(0.34); else if (decke < y + 9) grp.scale.setScalar(Math.max(0.34, (decke - y - 0.9) / 8.2));   // Zimmerfahne; in Hallen passt der Mast unter das Dach
  grp.position.set(fx, y, fz);
  G.scene.add(grp);
  p.flag = { grp, cloth, y: G.world.groundHeight(p.x, p.z, T.heightAt(p.x, p.z) + 1.0) };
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
/** Karte dessen, was sich im Wasser spiegelt: Oberkante (Alpha, 0–40 m über dem Wasser) und Farbe von Gelände, Bäumen und Bauten, 512 × 512 Felder */
function spiegelkarte(level) {
  const T = G.terrain, N = 512, H = T.size / 2 + 24, ce = 2 * H / N, d = new Uint8Array(N * N * 4), top = new Float32Array(N * N).fill(-1), W = G.world;
  const setze = (i, h, r, g, b) => { if (h <= top[i]) return; top[i] = h; const k = i * 4; d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = Math.max(0, Math.min(255, h / 40 * 255)); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) setze(j * N + i, T.heightAt(-H + (i + 0.5) * ce, -H + (j + 0.5) * ce) - level, 92, 84, 58);
  const feld = (x0, z0, x1, z1, fn) => { for (let j = Math.max(0, Math.floor((z0 + H) / ce)); j <= Math.min(N - 1, Math.floor((z1 + H) / ce)); j++) for (let i = Math.max(0, Math.floor((x0 + H) / ce)); i <= Math.min(N - 1, Math.floor((x1 + H) / ce)); i++) fn(j * N + i, -H + (i + 0.5) * ce, -H + (j + 0.5) * ce); };
  for (const c of W?.colliders || []) if (c.type === 1 && c.ymax - level > 0.6 && c.ymin - level < 3 && !c.tag) feld(c.x0 ?? c.minX, c.z0 ?? c.minZ, c.x1 ?? c.maxX, c.z1 ?? c.maxZ, (i, x, z) => { if (W.insideFoot(c, x, z)) setze(i, c.ymax - level, 128, 118, 100); });
  for (const b of G.flora?.batches || []) { const [ho, ra, r, g, bl] = { pine: [10.8, 2.6, 52, 66, 42], oak: [7.4, 3.4, 74, 90, 46], palm: [7, 2.4, 74, 84, 48], bush: [1.2, 1, 70, 84, 44] }[b.kind] || [6, 0.4, 70, 62, 52]; for (const t of b.list) { const R = ra * t.s; feld(t.x - R, t.z - R, t.x + R, t.z + R, (i, x, z) => { const q = Math.hypot(x - t.x, z - t.z) / R; if (q > 1) return; const k = 0.8 + 0.4 * Math.abs(Math.sin(i * 12.9)); setze(i, t.y - level + ho * t.s * (b.kind === 'pine' ? 1 - 0.8 * q : 0.55 + 0.45 * Math.sqrt(1 - q * q)) * (0.92 + 0.08 * k), r * k, g * k, bl * k); }); } }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return { t, s: 1 / (2 * H) };
}
export function addWater(level, size, color = 0x3a7fa8, { gischt = 1, kreis = null, form = null } = {}) {   // kreis [x, z, r]: nur ein Teich; form [[x, z], …]: See mit diesem Umriss
    // gischt: Schaumsaum am Ufer (Meer 1, Bach und Teich 0)
  const T = G.terrain, n = T.res + 1, dep = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) dep[i] = Math.max(0, Math.min(255, (level - T.h[i]) / 6 * 255));
  const depTex = new THREE.DataTexture(dep, n, n, THREE.RedFormat); depTex.magFilter = depTex.minFilter = THREE.LinearFilter; depTex.needsUpdate = true;
  const g = form ? new THREE.ShapeGeometry(new THREE.Shape(form.map(([x, z]) => new THREE.Vector2(x, -z)))) : kreis ? new THREE.CircleGeometry(kreis[2], 40) : new THREE.PlaneGeometry(Math.max(size * 3.4, 2900), Math.max(size * 3.4, 2900), 1, 1); g.rotateX(-Math.PI / 2); if (kreis) g.translate(kreis[0], 0, kreis[1]);
  const deep = new THREE.Color(color).multiplyScalar(0.16).lerp(new THREE.Color(0x02161f), 0.5), shallow = new THREE.Color(gischt ? 0x3f8f86 : 0x5c6c52).multiplyScalar(gischt ? 0.55 : 0.42); if (!gischt) deep.lerp(new THREE.Color(0x0b120c), 0.6);   // Bach und Teich: moorig statt türkis
  const U = { uTime: { value: 0 }, uDep: { value: depTex }, uWN: { value: waterNormals() }, uSizeI: { value: 1 / T.size }, uDeep: { value: deep }, uShallow: { value: shallow }, uGischt: { value: gischt }, uSp: { value: null }, uSpS: { value: 0 }, uSpL: { value: new THREE.Color(0, 0, 0) }, uPegel: { value: level } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.07, metalness: 0.0, transparent: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vWaterPos;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `uniform float uTime, uSizeI, uGischt; uniform sampler2D uDep, uWN, uSp; uniform float uSpS, uPegel; uniform vec3 uDeep, uShallow, uSpL; varying vec3 vWaterPos;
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
        diffuseColor.a = mix(0.0, 0.97, smoothstep(0.0, 0.10, depth) * mix(0.3, 1.0, dk));
        // Schaumsaum am Ufer, vom Wellengang bewegt
        float fl = depth + (w2.z - 0.5) * 0.25 + sin(uTime * 0.9 + wp.x * 0.15 + wp.y * 0.11) * 0.06;
        float foam = uGischt * smoothstep(0.13, 0.02, fl) * smoothstep(0.45, 0.95, w3.z + w2.z * 0.6) * step(0.004, depth) * 0.75;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.9), foam);
        diffuseColor.a = max(diffuseColor.a, foam * 0.9);`)
      // Spiegelung von Ufer, Bäumen und Bauten: Strahl durch die Höhenkarte, Schritte werden mit der Entfernung größer
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (uSpS > 0.0) { vec3 V0 = normalize(vWaterPos - cameraPosition), nW = normalize(vec3(wn.x, 1.0, wn.y)), Rw = reflect(V0, nW); Rw.y = max(Rw.y, 0.015); float tt = 0.9, tv = 0.0, treff = 0.0; vec3 sf = vec3(0.0);
          for (int i = 0; i < 20; i++) { vec3 p = vWaterPos + Rw * tt; vec4 q = texture2D(uSp, p.xz * uSpS + 0.5); float un = q.a * 40.0 - (p.y - uPegel); if (un > 0.0) { treff = 1.0; vec3 p2 = vWaterPos + Rw * (tv + tt) * 0.5; vec4 q2 = texture2D(uSp, p2.xz * uSpS + 0.5); sf = pow(q.rgb, vec3(2.2)) * (0.45 + 0.75 * smoothstep(0.0, 0.8, (p.y - uPegel) / max(q.a * 40.0, 0.5))); treff = smoothstep(0.0, 0.6, un); break; } tv = tt; tt *= 1.27; }
          float Fw = 0.02 + 0.98 * pow(1.0 - clamp(dot(-V0, nW), 0.0, 1.0), 5.0); treff *= 1.0 - smoothstep(60.0, 105.0, tt);
          #ifdef SPIEGEL
          treff *= 1.0 - spA;   // was im Bild zu sehen ist, spiegelt sich genau; die Höhenkarte füllt nur den Rest
          #endif

          reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, sf * uSpL * Fw, treff); reflectedLight.directSpecular *= 1.0 - treff; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.06, 0.7, foam);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(normalize(vec3(wn.x, 1.0, wn.y)), 0.0)).xyz);');
  };
  if (G.settings.quality >= 2) spiegelnd(mat); mat.customProgramCacheKey = () => 'water4';
  const m = new THREE.Mesh(g, mat);
  m.position.y = level; m.receiveShadow = true; m.name = 'water'; m.renderOrder = 1; m.userData.noAO = true;
  m.userData.animate = (t) => { U.uTime.value = t; if (!U.uSp.value && G.flora?.batches && G.atmo) { const k = spiegelkarte(level); U.uSp.value = k.t; U.uSpS.value = k.s; } if (G.atmo) { const n = G.atmo.night ? 0.03 : 0.42; U.uSpL.value.copy(G.atmo.sunCol).multiplyScalar(0.17).add(new THREE.Color(n, n * 1.06, n * 1.14)); } };
  if (G.water) { const vor = G.water.userData.animate, ich = m.userData.animate; m.userData.animate = (t) => { vor(t); ich(t); }; }   // mehrere Gewässer: alle bewegen
  G.scene.add(m); G.water = m;
  return m;
}

export { makeRng, makeNoise, MAT };
