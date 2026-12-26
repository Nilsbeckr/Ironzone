import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { formGeo } from './forms.js';
import { gunTexture, gunNoiseTexture, gunDetailTexture, markAtlas, markCell, DETAIL_TILE } from './gtex.js';

// Baukasten für detaillierte Waffenmodelle.
// Koordinaten (Meter): Ursprung am Pistolengriff, Lauf zeigt nach -Z, Y oben, X rechts.

// Grundfarben als echte Albedo-Werte: [Farbe, Rauheit, Metallanteil]. Schwarze Waffenoberflächen sind in Wirklichkeit dunkelgrau.
const DEF = {
  blk: [0x2e2f31, 0.62, 0.0], gun: [0x4a4c50, 0.4, 0.85], dark: [0x151618, 0.7, 0.1], steel: [0x9da0a5, 0.3, 0.95],
  fde: [0x84745b, 0.7, 0.0], od: [0x4b4f3b, 0.7, 0.0], wood: [0x5f2f1b, 0.42, 0.0], wood2: [0x5e3c22, 0.5, 0.0],
  brass: [0xc9a050, 0.3, 1.0], rubber: [0x232324, 0.86, 0.0], lens: [0x152836, 0.06, 0.5], red: [0x9a241c, 0.5, 0.0],
  grey: [0x65686d, 0.5, 0.5], green: [0x40463a, 0.65, 0.0], bake: [0x6a3220, 0.42, 0.0],
  fde2: [0x74664f, 0.55, 0.2], olive: [0x484a3b, 0.68, 0.0], walnut: [0x5c3921, 0.45, 0.0], nussbaum: [0x6e3f22, 0.36, 0.0], nusschk: [0x573019, 0.5, 0.0], polier: [0xb2b4b7, 0.24, 1.0], polier2: [0xa6a9ad, 0.3, 1.0], coyote: [0x6a5a45, 0.5, 0.3], coyotep: [0x84745c, 0.68, 0.0], coystip: [0x7c6c55, 0.8, 0.0], polym: [0x2b2c2e, 0.64, 0.0], polstip: [0x272829, 0.76, 0.0], leder2: [0x222223, 0.74, 0.0], stain: [0x9b9da0, 0.36, 0.95], rubber2: [0x2a2a2b, 0.82, 0.0], nitride: [0x414347, 0.38, 0.8], white: [0xf2f2ee, 0.5, 0.0], anod: [0x3d3f43, 0.46, 0.5],
  oliv4: [0x424537, 0.6, 0.08], pertinax: [0x553522, 0.42, 0.1], schaum: [0x1b1b1c, 0.95, 0.0], pflaume: [0x2b2628, 0.58, 0.0], pflstip: [0x282325, 0.74, 0.0], huelse: [0x7a1a14, 0.42, 0.0],
  coat: [0x0c161c, 0.04, 0.3], warn: [0xc9a12a, 0.6, 0.0], refl: [0xa9adb2, 0.28, 1.0],
  stain2: [0x74787d, 0.42, 0.9], smoke: [0x454b46, 0.3, 0.0], park: [0x505257, 0.56, 0.6], tan: [0x93846a, 0.72, 0.0], buche: [0x866040, 0.55, 0.0], leder: [0x38231a, 0.6, 0.0], gfk: [0x55573f, 0.66, 0.0], rakete: [0x4d5032, 0.5, 0.25], gurt: [0x8a7a2c, 0.85, 0.0], hkgreen: [0x3c3f34, 0.66, 0.0], patr: [0x6b5a34, 0.34, 0.25], bernst: [0x5a4a35, 0.26, 0.0], sage: [0x5b6053, 0.68, 0.0],
  check: [0x29292b, 0.6, 0.0], stip: [0x2c2d2f, 0.72, 0.0], blanc: [0x777775, 0.4, 0.9], satin: [0x9a9b9d, 0.4, 0.95], schk: [0x86878a, 0.46, 0.95], kupfer: [0xa8623f, 0.32, 1.0], ribs: [0x222223, 0.84, 0.0],
};
/** Feinstruktur je Oberfläche: [Art, Stärke] (Arten in gtex.js) */
const FINE = {
  gun: ['blast', 0.1], anod: ['blast', 0.13], park: ['blast', 0.24], grey: ['blast', 0.14], dark: ['blast', 0.1], nitride: ['blast', 0.07], fde2: ['blast', 0.14],
  steel: ['brush', 0.1], stain: ['brush', 0.11], stain2: ['brush', 0.12], rubber: ['stip', 0.5], stip: ['stip', 0.42], blanc: ['blast', 0.13], satin: ['blast', 0.1], schk: ['check', 0.6], kupfer: ['blast', 0.03], rubber2: ['stip', 0.34], check: ['check', 0.85], ribs: ['ribs', 0.8], bake: ['blast', 0.04],
  wood: ['blast', 0], wood2: ['blast', 0], walnut: ['blast', 0], nussbaum: ['blast', 0], nusschk: ['check', 0.8], polier: ['brush', 0.035], polier2: ['blast', 0.05], coyote: ['blast', 0.09], coyotep: ['blast', 0.1], coystip: ['stip', 0.5], polym: ['blast', 0.12], polstip: ['stip', 0.5], pflaume: ['blast', 0.12], pflstip: ['stip', 0.45], huelse: ['blast', 0.03], leder2: ['stip', 0.62], buche: ['blast', 0], leder: ['stip', 0.22], rakete: ['blast', 0.16], gurt: ['check', 0.5], smoke: ['blast', 0.02],
};
/** Waffenoberfläche: Feinstruktur (Korn, Narbung, Schliff) als Normale in echter Größe, schmale abgegriffene Linien genau auf den Kanten
 *  (Attribut wear), wenige feine Kratzer, Griffglanz und Schmutz in den Fugen (gebackene Verdeckung).
 *  Alles wird im Koordinatensystem der Waffe projiziert (kein UV nötig). */
function gunSurface(mat, metal, key) {
  const [fine, amt, dichte = { blast: 2.6, poly: 4.2, stip: 1.35 }[fine] || 1] = FINE[key] || ['poly', 0.15];
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.gunNoise = { value: gunNoiseTexture() }; sh.uniforms.gunFine = { value: gunDetailTexture(fine) }; sh.uniforms.gunAmt = { value: amt }; sh.uniforms.gunDens = { value: dichte / DETAIL_TILE };
    sh.vertexShader = 'attribute float wear; attribute float ao; varying float vWear; varying float vAO; varying vec3 vGP; varying vec3 vGN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWear = wear; vAO = ao; vGP = position; vGN = normal;');
    sh.fragmentShader = `uniform sampler2D gunNoise; uniform sampler2D gunFine; uniform float gunAmt; uniform float gunDens; uniform mat3 normalMatrix; varying float vWear; varying float vAO; varying vec3 vGP; varying vec3 vGN;\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gN = normalize(vGN), gA = abs(gN), gQ = vGP * gunDens, gQx = dFdx(gQ), gQy = dFdy(gQ);
        // Feinstruktur: Projektion entlang der vorherrschenden Achse (Ableitungen vorher gebildet -> keine Säume beim Achsenwechsel)
        vec4 gF; vec3 gT;
        if (gA.x >= gA.y && gA.x >= gA.z) { gF = textureGrad(gunFine, gQ.zy, gQx.zy, gQy.zy); gT = vec3(0.0, gF.g - 0.5, gF.r - 0.5); }
        else if (gA.y >= gA.z) { gF = textureGrad(gunFine, gQ.zx, gQx.zx, gQy.zx); gT = vec3(gF.g - 0.5, 0.0, gF.r - 0.5); }
        else { gF = textureGrad(gunFine, gQ.xy, gQx.xy, gQy.xy); gT = vec3(gF.r - 0.5, gF.g - 0.5, 0.0); }
        vec2 gU = vec2(vGP.z, vGP.y + vGP.x * 0.8);
        vec4 g1 = texture2D(gunNoise, gU * 6.0), g2 = texture2D(gunNoise, gU * 33.0 + 0.37);
        float gScr = smoothstep(0.5, 0.95, g1.b) * smoothstep(0.5, 0.7, g2.a) + smoothstep(0.6, 0.95, g2.b) * smoothstep(0.55, 0.75, g1.a) * 0.6;   // gröbere und feine Kratzer
        float gWear = clamp(smoothstep(0.5, 0.8, vWear * (0.42 + 0.5 * g1.a + 0.38 * g2.g)) * ${metal ? '0.85' : '0.6'} + gScr * ${metal ? '0.22' : '0.14'}, 0.0, 1.0);
        vec4 g0 = texture2D(gunNoise, gU * 1.7 + 0.21);   // große Flecken: ungleichmäßige Brünierung, Handschweiß
        gWear = max(gWear, smoothstep(0.30, 0.62, vWear * (0.35 + 0.9 * g1.a)) * smoothstep(0.35, 0.75, g0.r) * ${metal ? '0.55' : '0.3'});   // Kanten stellenweise breiter blank
        diffuseColor.rgb *= (0.86 + 0.28 * g0.g) * (0.95 + 0.1 * g1.r) * mix(1.0, 0.55 + 0.5 * gF.a, clamp(gunAmt, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, ${metal ? 'min(vec3(0.46, 0.465, 0.475), diffuseColor.rgb * 3.0 + 0.12)' : 'diffuseColor.rgb * 1.7 + 0.03'}, gWear);
        // Schmutz und Ölreste in Ritzen, Fugen und Innenecken (gebackene Verdeckung), wo nichts abgegriffen wird
        float gAO = clamp(vAO, 0.0, 1.0), gDirt = (1.0 - smoothstep(0.3, 0.85, gAO)) * (0.5 + 0.5 * g1.a) * (1.0 - gWear);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.52, 0.47) + vec3(0.008, 0.007, 0.005), gDirt * 0.7);
        // feiner Staub auf nach oben zeigenden Flächen und neben den Fugen, fleckig verwischt
        float gStaub = smoothstep(0.25, 0.95, gN.y * 0.8 + (1.0 - gAO) * 0.7) * smoothstep(0.38, 0.72, g0.a * 0.6 + g1.r * 0.4) * (1.0 - gWear) * 0.16;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.145, 0.11), gStaub);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (0.9 + 0.2 * g1.r) + (g2.g - 0.5) * 0.1 + (0.5 - gF.b) * 0.1, 0.05, 1.0);
        roughnessFactor *= (1.0 - 0.1 * smoothstep(0.42, 0.88, g1.g)) * (0.84 + 0.34 * g0.b);                                              // blank gegriffene Stellen
        roughnessFactor = mix(roughnessFactor, ${metal ? '0.3' : 'roughnessFactor * 0.85'}, gWear);
        roughnessFactor = mix(roughnessFactor, min(1.0, roughnessFactor + 0.25), max(gDirt, gStaub * 4.0));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal - normalMatrix * (gT - gN * dot(gN, gT)) * (gunAmt * 2.0 * (1.0 - 0.6 * gWear)));`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { float dNV = saturate(dot(geometryNormal, geometryViewDir));
          reflectedLight.indirectDiffuse *= gAO;
          reflectedLight.indirectSpecular *= clamp(pow(dNV + gAO, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + gAO, 0.0, 1.0);
          reflectedLight.directDiffuse *= mix(0.35, 1.0, gAO); reflectedLight.directSpecular *= mix(0.25, 1.0, gAO); }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, ${metal ? '0.95' : 'metalnessFactor'}, gWear);`);
  };
  mat.customProgramCacheKey = () => 'gunsurf6' + (metal ? 'M' : 'P');
}

const cache = new Map(), _abgedunkelt = new THREE.Color();
/** schwarze Oberflächen: brüniert, eloxiert oder Kunststoff. Im Tageslicht sind sie fast so dunkel wie ihr eigener Schatten */
const SCHWARZ = new Set(['blk', 'gun', 'dark', 'anod', 'nitride', 'polym', 'polstip', 'stip', 'check', 'park', 'grey', 'rubber', 'rubber2', 'ribs', 'pflaume', 'pflstip', 'leder2', 'schaum']);
/** Material nach Schlüssel. detailed = PBR (Ego-Ansicht), sonst Lambert (3. Person, günstig) */
export function gmat(key, detailed, smooth) {
  const id = key + (detailed ? 'D' : 'L') + (smooth ? 'S' : 'F');
  if (cache.has(id)) return cache.get(id);
  const [c0, r, m] = DEF[key] || DEF.blk, c = _abgedunkelt.set(c0); if (SCHWARZ.has(key)) c.multiplyScalar(0.6);
  let mat;
  if (detailed) {
    mat = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: !smooth });
    if (key === 'lens') { mat.emissive = new THREE.Color(0x0b2233); mat.envMapIntensity = 1.6; }
    else if (key === 'coat') {   // vergütete Optik-Linse: fast schwarz, spiegelt, mit grün-violettem Schimmer der Mehrschichtvergütung
      mat = new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [260, 520], clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 });
    } else if (key === 'refl') mat.side = THREE.DoubleSide;   // Reflektor (Hohlspiegel, man blickt hinein)
    else if (!['white', 'red', 'brass'].includes(key)) gunSurface(mat, m >= 0.3, key);
    const tex = gunTexture(key);
    if (tex) { if (tex.map) mat.map = tex.map; if (tex.normal) { mat.normalMap = tex.normal; mat.normalScale.set(0.7, 0.7); } if (tex.rough) mat.roughnessMap = tex.rough; if (tex.bump) { mat.bumpMap = tex.bump; mat.bumpScale = tex.bumpScale || 0.4; } }
  } else mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(m > 0.5 ? 1.25 : 1), flatShading: !smooth });
  mat.userData.key = key;
  cache.set(id, mat);
  return mat;
}
const cl01 = (v) => Math.min(1, Math.max(0, v));
const ccw = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; a += x0 * y1 - x1 * y0; } return a < 0 ? pts.slice().reverse() : pts; };
const addHoles = (s, holes) => { if (holes) for (const h of holes) { const path = new THREE.Path(); ccw(h).forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y))); s.holes.push(path); } };
export const basic = (color, hdr = 1) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(hdr), toneMapped: false }); m.userData.key = 'glow'; return m; };

/** Ecken eines Umrisses verrunden (Radius r, höchstens 40 % der anliegenden Kanten): gefräste und gegossene Teile haben keine Knicke */
export function fillet(pts, r, min = 0.06) {
  const n = pts.length, out = []; if (!(r > 0) || n < 3) return pts;
  for (let i = 0; i < n; i++) {
    const A = pts[(i + n - 1) % n], B = pts[i], C = pts[(i + 1) % n], ux = A[0] - B[0], uy = A[1] - B[1], vx = C[0] - B[0], vy = C[1] - B[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (lu < 1e-6 || lv < 1e-6) { out.push(B); continue; }
    const turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv))));
    const cut = Math.min(r * Math.tan(Math.min(turn, 2.6) / 2), 0.4 * Math.min(lu, lv));
    if (turn < min || cut < 1.2e-4) { out.push(B); continue; }
    const P0 = [B[0] + ux / lu * cut, B[1] + uy / lu * cut], P1 = [B[0] + vx / lv * cut, B[1] + vy / lv * cut], m = Math.max(1, Math.min(6, Math.round(turn / 0.36)));
    for (let k = 0; k <= m; k++) { const t = k / m, q = 1 - t; out.push([P0[0] * q * q + 2 * B[0] * q * t + P1[0] * t * t, P0[1] * q * q + 2 * B[1] * q * t + P1[1] * t * t]); }
  }
  return out;
}
/** Konvexer Querschnitt (x,y) von z0 bis z1 mit schmal gefasten, weich schattierten Kanten ringsum. b = Fasenbreite; keep = Längskanten scharf lassen */
function prismGeo(pts, z0, z1, b) {
  pts = ccw(pts);
  const n = pts.length, pos = [], nor = [], wear = [];
  const E = pts.map((p, i) => { const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, l]; });   // Kantennormalen (nach außen)
  // Umriss mit gebrochenen Längskanten: je Ecke zwei Punkte (a = Ende der vorigen, c = Anfang der nächsten Kante)
  const o = [], inn = [];
  for (let i = 0; i < n; i++) {
    const p0 = E[(i + n - 1) % n], p1 = E[i], c = Math.min(b, 0.3 * p0[2], 0.3 * p1[2]), B = pts[i];
    const a = [B[0] + p0[1] * c, B[1] - p0[0] * c], d = [B[0] - p1[1] * c, B[1] + p1[0] * c];   // Kantenrichtung = (-ny, nx)
    o.push([a, p0], [d, p1]); inn.push([a[0] - p0[0] * b, a[1] - p0[1] * b], [d[0] - p1[0] * b, d[1] - p1[1] * b]);
  }
  const V = (x, y, z, nx, ny, nz, w) => { pos.push(x, y, z); nor.push(nx, ny, nz); wear.push(w); };
  const quad = (A, B, C, D) => { V(...A); V(...B); V(...C); V(...A); V(...C); V(...D); };
  const m = o.length, za = z0 + b, zb = z1 - b;
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m, [P, N0] = o[i], [Q, N1] = o[j], w = i % 2 === 0 ? 1 : 0;   // gerade Indizes = Fase zwischen a und d derselben Ecke
    quad([P[0], P[1], zb, N0[0], N0[1], 0, w], [P[0], P[1], za, N0[0], N0[1], 0, w], [Q[0], Q[1], za, N1[0], N1[1], 0, w], [Q[0], Q[1], zb, N1[0], N1[1], 0, w]);
    const p = inn[i], q = inn[j];
    quad([p[0], p[1], z1, 0, 0, 1, 1], [P[0], P[1], zb, N0[0], N0[1], 0, 1], [Q[0], Q[1], zb, N1[0], N1[1], 0, 1], [q[0], q[1], z1, 0, 0, 1, 1]);
    quad([P[0], P[1], za, N0[0], N0[1], 0, 1], [p[0], p[1], z0, 0, 0, -1, 1], [q[0], q[1], z0, 0, 0, -1, 1], [Q[0], Q[1], za, N1[0], N1[1], 0, 1]);
  }
  for (let i = 1; i < m - 1; i++) {
    const A = inn[0], B = inn[i], C = inn[i + 1];
    V(A[0], A[1], z1, 0, 0, 1, 0); V(B[0], B[1], z1, 0, 0, 1, 0); V(C[0], C[1], z1, 0, 0, 1, 0);
    V(A[0], A[1], z0, 0, 0, -1, 0); V(C[0], C[1], z0, 0, 0, -1, 0); V(B[0], B[1], z0, 0, 0, -1, 0);
  }
  return bake3(pos, nor, wear);
}
function bake3(pos, nor, wear) {
  const g = new THREE.BufferGeometry(), n = pos.length / 3, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const ax = Math.abs(nor[i * 3]), ay = Math.abs(nor[i * 3 + 1]); uv[i * 2] = pos[i * 3 + 2]; uv[i * 2 + 1] = ax > ay ? pos[i * 3 + 1] : pos[i * 3]; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('wear', new THREE.Float32BufferAttribute(wear, 1));
  return g;
}
/** Drehkörper um Z aus [[r, z], …] (Umlaufsinn: Außenseite bei fallendem z rechts): scharfe Ecken bekommen eigene Normalen und eine schmale Fase */
function revolveGeo(pts, segs, cham) {
  const P = [];   // Punkte mit Kennung Fase
  const n = pts.length, closed = n > 3 && Math.hypot(pts[0][0] - pts[n - 1][0], pts[0][1] - pts[n - 1][1]) < 1e-6;
  const core = closed ? pts.slice(0, -1) : pts, M = core.length;
  for (let i = 0; i < M; i++) {
    const B = core[i], A = closed ? core[(i + M - 1) % M] : core[i - 1], C = closed ? core[(i + 1) % M] : core[i + 1];
    if (!A || !C || B[0] < 1e-4 || !(cham > 0)) { P.push([B[0], B[1], 0]); continue; }
    const ux = A[0] - B[0], uy = A[1] - B[1], vx = C[0] - B[0], vy = C[1] - B[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (lu < 1e-6 || lv < 1e-6) { P.push([B[0], B[1], 0]); continue; }
    const turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)))), convex = ux * vy - uy * vx > 0;
    const c = Math.min(cham, 0.3 * lu, 0.3 * lv);
    if (turn < 0.6 || !convex || c < 6e-5) { P.push([B[0], B[1], 0]); continue; }
    P.push([B[0] + ux / lu * c, B[1] + uy / lu * c, 1], [B[0] + vx / lv * c, B[1] + vy / lv * c, 2]);
  }
  if (closed) P.push(P[0].slice());
  const S = []; for (let i = 0; i < P.length - 1; i++) { const dr = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], l = Math.hypot(dr, dz); S.push(l < 1e-9 ? null : [-dz / l, dr / l, l, P[i][2] === 1 && P[i + 1][2] === 2]); }   // (nr, nz)
  const cs = [], sn = []; for (let k = 0; k <= segs; k++) { const a = k / segs * Math.PI * 2; cs.push(Math.cos(a)); sn.push(Math.sin(a)); }
  const pos = [], nor = [], uv = [], wear = [], idx = []; let L = 0;
  const vn = (a, b) => { const x = a[0] * a[2] + b[0] * b[2], y = a[1] * a[2] + b[1] * b[2], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const tot = S.reduce((q, v) => q + (v ? v[2] : 0), 0) || 1;
  for (let i = 0; i < S.length; i++) {
    const q = S[i]; if (!q) continue;
    if (P[i][0] < 2e-5 && P[i + 1][0] < 2e-5) { L += q[2]; continue; }
    const prev = S[i - 1] || (closed ? S[S.length - 1] : null), next = S[i + 1] || (closed ? S[0] : null), soft = (o) => o && (o[3] || q[3] || o[0] * q[0] + o[1] * q[1] > 0.83);
    // Fase: Normalen der Nachbarflächen übernehmen (wirkt gerundet); sanfte Knicke mitteln, harte trennen
    const at = (o) => (!soft(o) ? [q[0], q[1]] : q[3] ? [o[0], o[1]] : o[3] ? [q[0], q[1]] : vn(q, o));
    const n0 = at(prev), n1 = at(next), base = pos.length / 3;
    for (const [pt, nn, l] of [[P[i], n0, L], [P[i + 1], n1, L + q[2]]]) for (let k = 0; k <= segs; k++) { pos.push(pt[0] * cs[k], pt[0] * sn[k], pt[1]); nor.push(nn[0] * cs[k], nn[0] * sn[k], nn[1]); uv.push(k / segs, l / tot); wear.push(q[3] ? 1 : 0); }
    L += q[2];
    for (let k = 0; k < segs; k++) { const a = base + k, b = a + 1, c = a + segs + 1, d = c + 1; if (P[i][0] > 2e-5) idx.push(a, c, b); if (P[i + 1][0] > 2e-5) idx.push(b, c, d); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('wear', new THREE.Float32BufferAttribute(wear, 1)); g.setIndex(idx);
  return g;
}
let MARK = null;
function markMat() {
  if (MARK) return MARK;
  MARK = new THREE.MeshStandardMaterial({ map: markAtlas().texture, transparent: true, depthWrite: false, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  MARK.userData.key = 'mark'; return MARK;
}

export class Kit {
  constructor(root, detailed = true) {
    this.root = root; this.d = detailed; this.lod = !detailed; this.att = {};
    root.userData.parts = {};
  }
  mesh(p, g, key, smooth = false) {
    if (this.d && !g.attributes.wear) {
      // Abnutzung an gerundeten Kanten geformter Teile: dort weicht die (geglättete) Eckpunkt-Normale von der Flächennormale ab
      const P = g.attributes.position, Nn = g.attributes.normal, n = P.count, w = new Float32Array(n);
      if (!g.index && Nn && n % 3 === 0) {
        const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3(), vn = new THREE.Vector3();
        for (let i = 0; i < n; i += 3) {
          a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
          fn.subVectors(b, a).cross(c.sub(a)); if (fn.lengthSq() < 1e-16) continue; fn.normalize();
          for (let k = 0; k < 3; k++) { vn.fromBufferAttribute(Nn, i + k); w[i + k] = Math.max(0, Math.min(1, (1 - Math.abs(vn.dot(fn)) - 0.012) / 0.05)); }
        }
      }
      g.setAttribute('wear', new THREE.BufferAttribute(w, 1));
    }
    if (this.d && !g.attributes.ao) g.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
    const m = new THREE.Mesh(g, typeof key === 'string' ? gmat(key, this.d, smooth) : key);
    m.castShadow = this.lod; (p || this.root).add(m); return m;
  }
  /** Verschmolzener Körper aus forms/<file>.bin; (x, y, z) = Lage der Mündungsmitte im Koordinatensystem von p */
  form(p, key, file, part, x = 0, y = 0, z = 0) { const m = this.mesh(p, formGeo(file, part, this.lod), key, true); m.position.set(x, y, z); return m; }
  _rot(m, rx, ry, rz) { if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; return m; }

  box(p, key, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
    const b = Math.min(0.0005, 0.22 * Math.min(w, h, d)), cham = this.d && b > 1.6e-4 && key !== 'dark' && typeof key === 'string';
    const g = cham ? prismGeo([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], -d / 2, d / 2, b) : new THREE.BoxGeometry(w, h, d);
    const m = this.mesh(p, g, key, cham); m.position.set(x, y, z); return this._rot(m, rx, ry, rz);
  }
  /** Konvexer Querschnitt [[x, y], …] von z0 bis z1 mit gefasten Kanten (gefräste Klötze, Schienenfüße, Riegel) */
  prism(p, key, pts, z0, z1, b = 0.0005) {
    return this.mesh(p, prismGeo(pts, Math.min(z0, z1), Math.max(z0, z1), this.lod ? 1e-5 : Math.min(b, Math.abs(z1 - z0) * 0.3)), key, true);
  }
  /** Gravur oder aufgemaltes Zeichen: side 'r' (rechte Seite), 'l' (links), 'o' (oben); (x, y, z) = Mitte auf der Oberfläche, size = Versalhöhe in m
   *  align 0 = mittig, -1 = Text beginnt bei z/x, 1 = endet dort; rot dreht in der Fläche */
  mark(p, txt, side, x, y, z, size, paint = 'engrave', align = 0, rot = 0) {
    if (this.lod || typeof document === 'undefined') return null;
    const c = markCell(txt, paint); if (!c) return null;
    const h = size / c.cap, w = h * c.asp, g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv;
    for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) ? c.u1 : c.u0, u.getY(i) ? c.v1 : c.v0);
    g.translate(-align * w / 2, 0, 0.00006); if (rot) g.rotateZ(rot);
    if (side === 'r') g.rotateY(Math.PI / 2); else if (side === 'l') g.rotateY(-Math.PI / 2); else if (side === 'o') g.rotateX(-Math.PI / 2);
    g.translate(x, y, z); return this.mesh(p, g, markMat(), true);
  }
  /** Seitenprofil (z,y) als Polygon, entlang X auf Dicke t extrudiert, Kanten angefast */
  prof(p, key, pts, t, x = 0, b = 0.0016, holes = null) {
    if (!this.lod && b > 0.0004 && pts.length < 14) pts = fillet(pts, Math.min(0.0016, t * 0.5), 0.35);
    const s = new THREE.Shape();
    pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
    addHoles(s, holes);
    if (this.lod) b = 0;
    // Kanten großzügig runden statt nur anfasen: echte Gehäuse sind gegossen, gefräst oder gespritzt und haben nirgends messerscharfe Kanten.
    // Die Außenkontur (Seitenansicht) bleibt exakt wie bisher – gerundet wird nach innen, zur Deckfläche hin. Die Rundung ist durch die
    // Materialstärke und durch die schmalste Stelle des Profils begrenzt (Fläche/Umfang), damit feine Stege nicht umklappen.
    let B = b;
    if (b >= 0.0015) {
      let area = 0, per = 0;
      for (let i = 0; i < pts.length; i++) { const [z0, y0] = pts[i], [z1, y1] = pts[(i + 1) % pts.length]; area += z0 * y1 - z1 * y0; per += Math.hypot(z1 - z0, y1 - y0); }
      if (holes) for (const h of holes) for (let i = 0; i < h.length; i++) { const [z0, y0] = h[i], [z1, y1] = h[(i + 1) % h.length]; per += Math.hypot(z1 - z0, y1 - y0); }
      const rh = Math.abs(area) / 2 / Math.max(per, 1e-6);
      B = Math.max(b, Math.min(0.0036, t * 0.3, 0.8 * b + 0.55 * rh));
    }
    const round = B > b * 1.15;
    const depth = Math.max(0.0004, t - 2 * B);
    let g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: b > 0, bevelThickness: B, bevelSize: B * 0.8, bevelOffset: (b - B) * 0.8, bevelSegments: round ? 3 : 1, curveSegments: 3 });
    g.rotateY(-Math.PI / 2); g.translate(x + depth / 2, 0, 0);
    if (b > 0) {   // gerundete Kanten markieren: dort greift sich die Oberfläche zuerst ab
      const nr = g.attributes.normal, w = new Float32Array(nr.count);
      for (let i = 0; i < nr.count; i++) { const ax = Math.abs(nr.getX(i)); w[i] = ax > 0.2 && ax < 0.975 ? 1 : 0; }
      if (this.d) {   // glatte Rundungen statt sichtbarer Facetten: Normalen bis 40° gemittelt, harte Kanten bleiben hart
        g.deleteAttribute('normal'); g.scale(1000, 1000, 1000); g = toCreasedNormals(g, 0.7); g.scale(0.001, 0.001, 0.001);
        const nr2 = g.attributes.normal, w2 = new Float32Array(nr2.count);
        const ws = cl01((0.0048 - B) / 0.003); for (let i = 0; i < nr2.count; i++) w2[i] = ws * cl01(1.35 - Math.abs(Math.abs(nr2.getX(i)) - 0.7) / 0.28);   // schmale Linie in der Mitte der Rundung
        g.setAttribute('wear', new THREE.BufferAttribute(w2, 1));
        return this.mesh(p, g, key, true);
      }
      g.setAttribute('wear', new THREE.BufferAttribute(w, 1));
    }
    return this.mesh(p, g, key);
  }
  /** Quader mit gefasten Kanten */
  cbox(p, key, w, h, d, x, y, z, b = 0.0022) {
    const c = Math.min(b * 1.2, h / 4, d / 4), y0 = y - h / 2 + b, y1 = y + h / 2 - b, z0 = z - d / 2 + b, z1 = z + d / 2 - b;
    return this.prof(p, key, [[z0 + c, y0], [z1 - c, y0], [z1, y0 + c], [z1, y1 - c], [z1 - c, y1], [z0 + c, y1], [z0, y1 - c], [z0, y0 + c]], w, x, b);
  }
  /** Zylinder entlang Z (rFront = Radius am vorderen, -Z Ende) */
  cyl(p, key, r, len, x, y, z, segs = 12, rFront = r, axis = 'z', open = false) {
    let g;
    if (this.lod || open) {
      g = new THREE.CylinderGeometry(r, rFront, len, this.lod ? Math.min(segs, 7) : Math.max(segs * 2, 16), 1, open);
      if (axis === 'z') g.rotateX(Math.PI / 2); else if (axis === 'x') g.rotateZ(Math.PI / 2);
    } else {   // gefaste Stirnkanten
      const b = key === 'dark' || key === 'white' ? 0 : Math.min(0.0005, Math.min(r, rFront) * 0.16, len * 0.28);
      g = revolveGeo([[0, len / 2], [r, len / 2], [rFront, -len / 2], [0, -len / 2]], Math.min(44, Math.max(segs * 2, r < 0.0015 ? 10 : 16)), b);
      if (axis === 'x') g.rotateY(-Math.PI / 2); else if (axis === 'y') g.rotateX(-Math.PI / 2);
    }
    const m = this.mesh(p, g, key, true); m.position.set(x, y, z); return m;
  }
  ring(p, key, r, tube, x, y, z, axis = 'z') {
    const g = new THREE.TorusGeometry(r, tube, this.lod ? 5 : 8, this.lod ? 8 : 28);
    if (axis === 'y') g.rotateX(Math.PI / 2); else if (axis === 'x') g.rotateY(Math.PI / 2);
    const m = this.mesh(p, g, key, true); m.position.set(x, y, z); return m;
  }
  /** Picatinny-Schiene mit Querrippen */
  rail(p, len, x, y, z, key = 'gun') {
    // Maße nach MIL-STD-1913: 21,2 mm breit, 45°-Schwalbenschwanz, 10-mm-Teilung, Quernuten 5,2 mm breit und 3 mm tief
    if (this.lod) { this.box(p, key, 0.021, 0.005, len, x, y, z); return; }
    const W = 0.0106, T = 0.0078, F = 0.0084, yb = -0.0025, yg = 0.00275, yt = 0.00575, parts = [], n = Math.max(1, Math.floor((len + 0.0052) / 0.01)), off = (len - (n * 0.01 - 0.0052)) / 2;
    parts.push(prismGeo([[-F, yb], [F, yb], [F, 0.00015], [W, 0.00235], [W, yg], [-W, yg], [-W, 0.00235], [-F, 0.00015]], -len / 2, len / 2, 0.0003));
    for (let i = 0; i < n; i++) { const a = -len / 2 + off + i * 0.01; parts.push(prismGeo([[-W, yg - 0.0003], [W, yg - 0.0003], [W, 0.00305], [T, yt], [-T, yt], [-W, 0.00305]], a, a + 0.0048, 0.00032)); }
    const g = mergeGeometries(parts); g.translate(x, y, z); this.mesh(p, g, key, true);
  }
  /** Reihe von Schlitzen (dunkle Vertiefungen) z. B. Lüftung, Riffelung */
  slots(p, n, x, y, z0, dz, w, h, d, key = 'dark') {
    if (this.lod) return;
    const parts = [];
    for (let i = 0; i < n; i++) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z0 + i * dz); parts.push(g); }
    this.mesh(p, mergeGeometries(parts), key);
  }
  /** Loft: Körper aus Querschnitten entlang einer Achse (glatte Oberfläche, Ecken mit eigenem Radius, geschlossene Enden).
   *  stations: [{s, a0, a1, w, rt, rb, c}] – axis 'z': Schnitt in (x,y), y von a0 bis a1, x = c ± w (rt oben, rb unten);
   *  axis 'y': waagerechte Schnitte in (x,z), z von a0 (vorn) bis a1 (hinten), rt hinten, rb vorn. */
  loft(p, key, st, opt = {}) {
    const K = this.lod ? 1 : (opt.seg ?? 4), axis = opt.axis || 'z', flip = axis === 'y';
    const pos = [], uv = [], idx = [], wear = [];
    const ring = (S) => {
      const h = Math.max(1e-5, S.a1 - S.a0), w = Math.max(1e-5, S.w), c = S.c || 0;
      // Eckradien nie größer als halbe Höhe/Breite (sonst kreuzen sich die Bögen an spitzen Enden -> umgeklappte Splitter)
      const lim = Math.min(w, h / 2), rt = Math.min(lim, Math.max(2e-5, S.rt ?? 0.002)), rb = Math.min(lim, Math.max(2e-5, S.rb ?? S.rt ?? 0.002));
      const pts = [];
      const arc = (cx, cy, r, b0, b1) => { const q = cl01((0.0055 - r) / 0.004); for (let k = 0; k <= K; k++) { const a = b0 + (b1 - b0) * k / K; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, q * (1 - Math.abs(2 * k / K - 1))]); } };
      arc(c + w - rt, S.a1 - rt, rt, 0, Math.PI / 2); arc(c - w + rt, S.a1 - rt, rt, Math.PI / 2, Math.PI);
      arc(c - w + rb, S.a0 + rb, rb, Math.PI, 1.5 * Math.PI); arc(c + w - rb, S.a0 + rb, rb, 1.5 * Math.PI, 2 * Math.PI);
      return pts;
    };
    // Stirnkanten fasen (e0 vorn/unten, e1 hinten/oben; 0 = nahtloser Anschluss an ein weiteres Stück desselben Bauteils)
    const list = st.slice();
    const chamf = (S, T, want) => { const e = this.lod ? 0 : Math.min(want, 0.22 * Math.min(S.a1 - S.a0, 2 * S.w), 0.25 * Math.abs(T.s - S.s)); return e > 6e-5 ? e : 0; };
    const E0 = chamf(st[0], st[1], opt.e0 ?? opt.e ?? 0.00045), E1 = chamf(st[st.length - 1], st[st.length - 2], opt.e1 ?? opt.e ?? 0.00045);
    const inset = (S, e) => ({ ...S, a0: S.a0 + e, a1: S.a1 - e, w: S.w - e, rt: Math.max(2e-5, (S.rt ?? 0.002) - e), rb: Math.max(2e-5, (S.rb ?? S.rt ?? 0.002) - e), edge: 1 });
    if (E0) { const S = list.shift(); list.unshift(inset(S, E0), { ...S, s: S.s + E0, edge: 1 }); }
    if (E1) { const S = list.pop(); list.push({ ...S, s: S.s - E1, edge: 1 }, inset(S, E1)); }
    // opt.map: Verformung der fertigen Punkte (x, y, z) -> [x, y, z], z. B. schräg geschnittener Magazinschacht
    const P0 = (sv, u, v) => (axis === 'z' ? [u, v, sv] : [u, sv, v]), P = opt.map ? (sv, u, v) => opt.map(...P0(sv, u, v)) : P0;
    const rings = list.map(ring), M = rings[0].length, N = M + 1, n = rings.length;
    const put = (i) => {   // einen Querschnitt als Eckpunktreihe ablegen
      const R = rings[i], sv = list[i].s, e = list[i].edge ? 0.8 : 0; let L = 0; const base = pos.length / 3;
      for (let k = 0; k <= M; k++) { const q = R[k % M], o = R[(k + M - 1) % M]; if (k) L += Math.hypot(q[0] - o[0], q[1] - o[1]); pos.push(...P(sv, q[0], q[1])); uv.push(sv, L); wear.push(Math.max(e, q[2])); }
      return base;
    };
    // harter Knick im Längsverlauf (Stufe, Absatz): eigene Eckpunkte auf beiden Seiten, damit die Kante klar bleibt
    const hard = (i) => {
      if (this.lod || list[i].edge) return false;
      const sa = list[i].s - list[i - 1].s, sb = list[i + 1].s - list[i].s; let mx = 0;
      for (let k = 0; k < M; k += Math.max(1, K)) { const a = rings[i - 1][k], b = rings[i][k], c = rings[i + 1][k]; for (const q of [0, 1]) mx = Math.max(mx, Math.abs(Math.atan2(b[q] - a[q], sa) - Math.atan2(c[q] - b[q], sb))); }
      return mx > 0.62;
    };
    let cur = put(0);
    for (let i = 0; i < n - 1; i++) {
      const nx = put(i + 1);
      for (let k = 0; k < M; k++) { const a = cur + k, b = a + 1, c2 = nx + k, d = c2 + 1; if (flip) idx.push(a, c2, d, a, d, b); else idx.push(a, b, d, a, d, c2); }
      cur = i + 1 < n - 1 && hard(i + 1) ? put(i + 1) : nx;
    }
    const side = pos.length / 3;
    // Endkappen (eigene Eckpunkte, damit die Kanten nicht verschmiert schattiert werden)
    for (const [i, dir] of [[0, -1], [n - 1, 1]]) {
      const R = rings[i], S = list[i], base = pos.length / 3;
      const cu = R.reduce((q, v) => q + v[0], 0) / M, cv = R.reduce((q, v) => q + v[1], 0) / M;
      pos.push(...P(S.s, cu, cv)); uv.push(S.s, 0); wear.push(0);
      R.forEach(([u, v]) => { pos.push(...P(S.s, u, v)); uv.push(u, v); wear.push(0); });
      for (let k = 0; k < M; k++) {
        const a = base + 1 + k, b = base + 1 + (k + 1) % M;
        if ((dir > 0) !== flip) idx.push(base, a, b); else idx.push(base, b, a);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    // Umlaufnaht schließen: erster und letzter Punkt jeder Reihe bekommen dieselbe Normale (sonst eine sichtbare Linie längs der Seite)
    const Nn = g.attributes.normal;
    for (let b = 0; b < side; b += N) { const e = b + M, x = Nn.getX(b) + Nn.getX(e), y = Nn.getY(b) + Nn.getY(e), z = Nn.getZ(b) + Nn.getZ(e), l = Math.hypot(x, y, z) || 1; Nn.setXYZ(b, x / l, y / l, z / l); Nn.setXYZ(e, x / l, y / l, z / l); }
    if (this.d) g.setAttribute('wear', new THREE.Float32BufferAttribute(wear, 1));
    if (opt.x) g.translate(opt.x, 0, 0);
    return this.mesh(p, g, key, true);
  }
  /** Loft aus einem Seitenprofil-Polygon [[z,y],…]: an jeder Station Ober-/Unterkante (axis 'z') bzw. Vorder-/Hinterkante (axis 'y')
   *  aus dem Polygon; Breite w, Eckradien rt/rb und Mittenversatz c als Zahl oder Funktion der Station. */
  loftProfile(p, key, pts, opt = {}) {
    const axis = opt.axis || 'z', ix = axis === 'z' ? 0 : 1, iy = axis === 'z' ? 1 : 0;
    // Detailstufe: sanfte Knicke im Umriss (< ~26°) nach Chaikin abrunden – gebogene Magazine, Griffe und Schäfte werden glatt statt facettiert,
    // echte Ecken bleiben scharf (und bekommen je zwei dicht liegende Schnitte)
    let corners = pts;
    if (!this.lod && opt.fil) pts = corners = fillet(pts, opt.fil, 0.45);
    if (!this.lod && opt.smooth !== false && pts.length > 3) {
      corners = [];
      for (let it = 0; it < 3; it++) {
        const out = [], n = pts.length;
        for (let i = 0; i < n; i++) {
          const A = pts[(i + n - 1) % n], B = pts[i], C = pts[(i + 1) % n];
          const ux = B[0] - A[0], uy = B[1] - A[1], vx = C[0] - B[0], vy = C[1] - B[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
          const turn = lu > 1e-6 && lv > 1e-6 ? Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)))) : 0;
          if (turn < 0.004 || turn > 0.45) out.push(B);
          else out.push([B[0] - ux * 0.25, B[1] - uy * 0.25], [B[0] + vx * 0.25, B[1] + vy * 0.25]);
          if (it === 0 && turn > 0.45) corners.push(B);
        }
        pts = out;
      }
    }
    const lo = Math.min(...pts.map((q) => q[ix])), hi = Math.max(...pts.map((q) => q[ix]));
    const s0 = Math.max(lo, opt.from ?? lo) + 1e-5, s1 = Math.min(hi, opt.to ?? hi) - 1e-5, step = (opt.step ?? 0.005) * (this.lod ? 3 : 1);
    const set = new Set();
    for (let v = s0; v < s1; v += step) set.add(+v.toFixed(5));
    set.add(+s1.toFixed(5));
    if (!this.lod) for (const q of corners) if (q[ix] > s0 && q[ix] < s1) { set.add(+(q[ix] - 2e-4).toFixed(5)); set.add(+(q[ix] + 2e-4).toFixed(5)); }
    const ss = [...set].sort((a, b) => a - b), F = (f, v) => (typeof f === 'function' ? f(v) : f);
    const st = [];
    for (const v of ss) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const A = pts[i], B = pts[(i + 1) % pts.length];
        if ((A[ix] - v) * (B[ix] - v) > 0 || A[ix] === B[ix]) continue;
        const y = A[iy] + (B[iy] - A[iy]) * (v - A[ix]) / (B[ix] - A[ix]);
        mn = Math.min(mn, y); mx = Math.max(mx, y);
      }
      if (mx - mn < 1e-5) continue;
      st.push({ s: v, a0: mn, a1: mx, w: F(opt.w ?? 0.01, v), rt: F(opt.rt ?? 0.002, v), rb: F(opt.rb ?? opt.rt ?? 0.002, v), c: F(opt.c ?? 0, v) });
    }
    return st.length > 1 ? this.loft(p, key, st, opt) : null;
  }
  /** Streifen zwischen den Anteilen f0..f1 der Profilspanne (z. B. Sicken auf einem gebogenen Magazin), als Polygon */
  band(pts, f0, f1, opt = {}) {
    const axis = opt.axis || 'y', ix = axis === 'z' ? 0 : 1, iy = axis === 'z' ? 1 : 0;
    const lo = Math.min(...pts.map((q) => q[ix])) + (opt.cut0 ?? 0.004), hi = Math.max(...pts.map((q) => q[ix])) - (opt.cut1 ?? 0.004);
    const A = [], B = [];
    for (let v = lo; v <= hi + 1e-6; v += 0.004) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < pts.length; i++) { const P0 = pts[i], P1 = pts[(i + 1) % pts.length]; if ((P0[ix] - v) * (P1[ix] - v) > 0 || P0[ix] === P1[ix]) continue; const y = P0[iy] + (P1[iy] - P0[iy]) * (v - P0[ix]) / (P1[ix] - P0[ix]); mn = Math.min(mn, y); mx = Math.max(mx, y); }
      if (mx <= mn) continue;
      const a = mn + (mx - mn) * f0, b = mn + (mx - mn) * f1;
      if (axis === 'y') { A.push([a, v]); B.push([b, v]); } else { A.push([v, a]); B.push([v, b]); }
    }
    return [...A, ...B.reverse()];
  }
  /** Schraubenkopf mit Schlitz auf einer Seitenfläche (sx = ±1 = rechts/links) */
  screw(p, x, y, z, r = 0.0022, sx = 1, key = 'steel') {
    if (this.lod) return;
    this.cyl(p, key, r, 0.0012, x + sx * 0.0004, y, z, 12, r, 'x');
    this.box(p, 'dark', 0.0005, r * 1.72, r * 0.3, x + sx * 0.00088, y, z, 0.6);
  }
  /** Draufsicht-Profil (x,z) entlang Y auf Dicke t extrudiert (flache Hebel, Spannhebel, Abzugsbleche); Oberseite bei yTop */
  hprof(p, key, pts, t, yTop, r = 0.0006) {
    const s = new THREE.Shape();
    pts.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)));
    r = this.lod ? 0 : Math.min(r, t * 0.3, 0.0008);
    const depth = Math.max(0.0003, t - 2 * r);
    let g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: r > 0, bevelThickness: r, bevelSize: r, bevelOffset: 0, bevelSegments: 2, curveSegments: 8 });
    g.rotateX(Math.PI / 2); g.translate(0, yTop - r, 0);   // (u,v,w) -> (u,-w,v): Form in x/z, Dicke nach unten
    if (r > 0) { g.deleteAttribute('normal'); g.scale(1000, 1000, 1000); g = toCreasedNormals(g, 0.6); g.scale(0.001, 0.001, 0.001); }
    return this.mesh(p, g, key, r > 0);
  }
  /** Langloch (Stadionform) in der Seitenansicht: z0..z1, Mitte yc, Höhe h, als dünne Scheibe bei x (Lüftungsschlitze, Fenster, Gravuren) */
  oval(p, key, z0, z1, yc, h, x, t = 0.001) {
    if (this.lod) return null;
    const r = Math.min(h / 2, Math.abs(z1 - z0) / 2), za = Math.min(z0, z1) + r, zb = Math.max(z0, z1) - r, pts = [];
    for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI; pts.push([zb + Math.cos(a) * r, yc + Math.sin(a) * r]); }
    for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 + i / 8 * Math.PI; pts.push([za + Math.cos(a) * r, yc + Math.sin(a) * r]); }
    return this.prof(p, key, pts, t, x, 0);
  }
  /** Nieten/Stiftköpfe als flache Kuppen, alle in EINER Geometrie: list = [[x, y, z, sx]] (sx = ±1: Seite) */
  rivets(p, key, list, r = 0.0016, flat = 0.45) {
    if (this.lod || !list.length) return null;
    const gs = list.map(([x, y, z, sx = 1]) => { const g = new THREE.SphereGeometry(r, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2); g.rotateZ(-sx * Math.PI / 2); g.scale(flat, 1, 1); g.translate(x, y, z); return g; });
    return this.mesh(p, mergeGeometries(gs), key, true);
  }
  /** Rändelung/Rippen rund um eine Achse (Z): n Leisten auf Radius r von z0 bis z1 */
  knurl(p, key, n, r, z0, z1, x, y, w = 0.0012, h = 0.0012) {
    if (this.lod) return null;
    const gs = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, g = new THREE.BoxGeometry(w, h, Math.abs(z1 - z0)); g.translate(0, r, 0); g.rotateZ(a); g.translate(x, y, (z0 + z1) / 2); gs.push(g); }
    return this.mesh(p, mergeGeometries(gs), key);
  }
  /** Gerundetes Seitenprofil: Silhouette bleibt exakt (Rundung nach innen), glatte Normalen an den Rundungen.
   *  r = Kantenradius, opt.taper(z) skaliert die Breite entlang der Länge, opt.seg = Rundungssegmente */
  rprof(p, key, pts, t, x = 0, r = 0.003, opt = {}) {
    if (this.lod) return this.prof(p, key, pts, t, x, 0, opt.holes);
    if (opt.fil !== 0) pts = fillet(pts, opt.fil ?? 0.0022, 0.2);
    const s = new THREE.Shape();
    pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
    addHoles(s, opt.holes && opt.hfil !== 0 ? opt.holes.map((h) => fillet(h, opt.hfil ?? 0.0035, 0.2)) : opt.holes);
    // Kanten nur leicht gebrochen und NICHT nach innen versetzt: die Deckflächen bleiben exakt die Kontur (keine umgeklappten Dreiecke)
    r = Math.min(r, t * 0.3, 0.0012);
    const rt = Math.min(opt.rt ?? r, 0.0012), depth = Math.max(0.0004, t - 2 * rt);
    let g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: r > 0, bevelThickness: rt, bevelSize: r, bevelOffset: 0, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2);
    if (opt.taper) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setX(i, a.getX(i) * opt.taper(a.getZ(i), a.getY(i))); }
    g.translate(x, 0, 0);
    g.deleteAttribute('normal'); g.scale(1000, 1000, 1000); g = toCreasedNormals(g, opt.crease ?? 0.75); g.scale(0.001, 0.001, 0.001);
    return this.mesh(p, g, key, true);
  }
  /** Frontprofil (x,y), entlang Z auf Tiefe d extrudiert (Kimmen, Diopter, Ringe), mittig bei z */
  fprof(p, key, pts, d, z, r = 0.0005, holes = null) {
    const s = new THREE.Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    addHoles(s, holes);
    r = this.lod ? 0 : Math.min(r, d * 0.45, 0.0006);
    const depth = Math.max(0.0003, d - 2 * r);
    let g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: r > 0, bevelThickness: r, bevelSize: r * 0.5, bevelOffset: 0, bevelSegments: 2, curveSegments: 10 });
    g.translate(0, 0, z - depth / 2);
    if (r > 0) { g.deleteAttribute('normal'); g.scale(1000, 1000, 1000); g = toCreasedNormals(g, 0.6); g.scale(0.001, 0.001, 0.001); }
    return this.mesh(p, g, key, r > 0);
  }
  /** Gewölbte Linse (Kugelkappe) um die Z-Achse bei (x, y), Scheitel bei z + dir·sag: dir = -1 zeigt nach vorn (Objektiv), +1 nach hinten (Okular) */
  glass(p, r, x, y, z, dir = -1, sag = r * 0.12, key = 'coat') {
    const n = this.lod ? 3 : 8, pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([r * t, z + dir * sag * (1 - t * t)]); }
    pts.push([r, z - dir * 0.0006]);
    return this.lathe(p, key, pts, x, y, 32);
  }
  /** Kreis als Punktliste (für Löcher/Ringe in Profilen) */
  circle(cx, cy, r, n = 20, rev = false) {
    const out = []; for (let i = 0; i < n; i++) { const a = (rev ? -1 : 1) * i / n * Math.PI * 2; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return out;
  }
  /** U-Kimme: Platte (Breite w, von y0 bis Oberkante top) mit U-Kerbe (Halbbreite hw, Tiefe dep) */
  notch(p, key, w, y0, top, hw, dep, d, z, x = 0) {
    const pts = [[x - w / 2, y0], [x + w / 2, y0], [x + w / 2, top], [x + hw, top], [x + hw, top - dep + hw]];
    for (let i = 1; i < 10; i++) { const a = -i / 10 * Math.PI; pts.push([x + Math.cos(a) * hw, top - dep + hw + Math.sin(a) * hw]); }
    pts.push([x - hw, top - dep + hw], [x - hw, top], [x - w / 2, top]);
    return this.fprof(p, key, pts, d, z, 0.0004);
  }
  /** U-Band (z. B. weiße Umrandung einer U-Kimme) als Frontprofil, dünn auf der Rückseite */
  uband(p, key, top, hw, dep, t, d, z, x = 0) {
    const out = [[x - hw - t, top], [x - hw - t, top - dep + hw]], inn = [];
    for (let i = 0; i <= 10; i++) { const a = -Math.PI + i / 10 * Math.PI; out.push([x + Math.cos(a) * (hw + t), top - dep + hw + Math.sin(a) * (hw + t)]); }
    out.push([x + hw + t, top]);
    inn.push([x + hw, top]);
    for (let i = 10; i >= 0; i--) { const a = -Math.PI + i / 10 * Math.PI; inn.push([x + Math.cos(a) * hw, top - dep + hw + Math.sin(a) * hw]); }
    inn.push([x - hw, top]);
    return this.fprof(p, key, [...out, ...inn], d, z, 0);
  }
  /** Drehteil um die Z-Achse: pts = [[radius, z], ...] (z in Modellkoordinaten) */
  lathe(p, key, pts, x = 0, y = 0, segs = 20, caps = true) {   // caps = false: offene Enden bleiben offen (nahtloser Anschluss an ein weiteres Rohrstück)
    // Umlaufsinn prüfen: im (r, -z)-Schnitt gegen den Uhrzeigersinn = Normalen nach außen; sonst umdrehen (sonst ist das Teil "innen nach außen" und wirkt durchsichtig)
    // (über die Achse geschlossen, nach Volumen gewichtet: A = ∫ r² d(-z) – die Außenfläche überwiegt Innenwände/Bohrungen)
    // offene Enden (Radius > 0, kein geschlossener Umriss) mit einer Scheibe schließen, sonst sieht man durch das Teil hindurch
    // (Laufende im Mündungsfeuerdämpfer, Bohrungsboden, Rohrende im Gehäuse); reine Bänder aus zwei Punkten bleiben offen
    const f = pts[0], l = pts[pts.length - 1];
    if (caps && pts.length > 2 && !(Math.abs(f[0] - l[0]) < 1e-6 && Math.abs(f[1] - l[1]) < 1e-6)) {
      pts = pts.slice();
      if (f[0] > 1e-4) pts.unshift([0, f[1]]);
      if (l[0] > 1e-4) pts.push([0, l[1]]);
    }
    let A = 0;
    for (let i = 0; i < pts.length - 1; i++) { const [r0, z0] = pts[i], [r1, z1] = pts[i + 1]; A += (r0 * r0 + r0 * r1 + r1 * r1) * (z0 - z1); }
    if (A < 0) pts = pts.slice().reverse();
    let g;
    if (this.lod) { g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(Math.max(r, 1e-5), -z)), 7); g.rotateX(-Math.PI / 2); }
    else g = revolveGeo(pts, Math.min(48, Math.max(segs * 2, 24)), key === 'dark' || key === 'coat' || key === 'lens' ? 0 : 0.00035);
    const m = this.mesh(p, g, key, true); m.position.set(x, y, 0); return m;
  }
  /** Gebogenes Blech bzw. Rohrwand um die Laufachse (cx, cy) mit echten Durchbrüchen: Mittelwinkel a (0 = rechts, π/2 = oben), halber Öffnungswinkel half,
   *  Außenradius r, Wandstärke wall, von z0 bis z1. holes = Umrisse in [z, s] (s = Bogenlänge ab Mittelwinkel, m). outline ersetzt den rechteckigen Umriss. */
  shell(p, key, o, holes = []) {
    const { r, wall = 0.0015, z0, z1, a = 0, half = Math.PI, cx = 0, cy = 0 } = o, b = this.lod ? 0 : Math.min(o.b ?? 0.0004, wall * 0.3), S = half * r, full = half > 3.1;
    const shape = new THREE.Shape(), edge = o.outline || [[z0, -S], [z1, -S], [z1, S], [z0, S]];
    ccw(edge).forEach(([z, q], i) => (i ? shape.lineTo(z, q) : shape.moveTo(z, q)));
    if (!this.lod) addHoles(shape, holes);
    let g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(1e-4, wall - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 4 });
    for (const q of Object.keys(g.attributes)) if (q !== 'position') g.deleteAttribute(q);
    if (full && b > 0) { const A = g.attributes.position; for (let i = 0; i < A.count; i++) if (Math.abs(Math.abs(A.getY(i)) - S) < b * 1.01) A.setY(i, Math.sign(A.getY(i)) * S); }   // Rohr: Stoßkante ohne Fase schließen
    const step = this.lod ? 0.9 : o.step ?? 0.3;
    if (S > r * step * 0.6) g = new TessellateModifier(r * step, 7).modify(g);
    const A = g.attributes.position, n = A.count, lift = b;
    for (let i = 0; i < n; i++) { const q = a + A.getY(i) / r, R = r - wall + A.getZ(i) + lift, z = A.getX(i); A.setXYZ(i, Math.cos(q) * R, Math.sin(q) * R, z); }
    for (let i = 0; i < n; i += 3) { const x = A.getX(i + 1), y = A.getY(i + 1), z = A.getZ(i + 1); A.setXYZ(i + 1, A.getX(i + 2), A.getY(i + 2), A.getZ(i + 2)); A.setXYZ(i + 2, x, y, z); }   // Umlaufsinn (Abbildung spiegelt)
    g.scale(1000, 1000, 1000); g = toCreasedNormals(g, 0.5); g.scale(0.001, 0.001, 0.001);
    // Außen- und Innenwand: exakt radiale Normalen (kein sichtbares Dreiecksnetz, nahtloser Anschluss an Drehteile), Wear an den Lochkanten
    const B = g.attributes.position, N = g.attributes.normal, w = new Float32Array(B.count), uv = new Float32Array(B.count * 2);
    for (let i = 0; i < B.count; i++) {
      const R = Math.hypot(B.getX(i), B.getY(i)) || 1, ex = B.getX(i) / R, ey = B.getY(i) / R, d = N.getX(i) * ex + N.getY(i) * ey;
      if (d > 0.93 && R > r - b * 0.5) N.setXYZ(i, ex, ey, 0); else if (d < -0.93) N.setXYZ(i, -ex, -ey, 0); else if (d > 0.15) w[i] = 1;
      uv[i * 2] = B.getZ(i); uv[i * 2 + 1] = Math.atan2(ey, ex) * r;
    }
    g.setAttribute('wear', new THREE.BufferAttribute(w, 1)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.translate(cx, cy, 0);
    return this.mesh(p, g, key, true);
  }
  /** Rechteck mit runden Ecken als Punktliste in (u, v) */
  rrect(u0, u1, v0, v1, r, n = 5) {
    const out = [], R = Math.min(r, (u1 - u0) / 2, (v1 - v0) / 2);
    for (const [cx, cy, a] of [[u1 - R, v1 - R, 0], [u0 + R, v1 - R, 1], [u0 + R, v0 + R, 2], [u1 - R, v0 + R, 3]]) for (let i = 0; i <= n; i++) { const q = (a + i / n) * Math.PI / 2; out.push([cx + Math.cos(q) * R, cy + Math.sin(q) * R]); }
    return out;
  }
  /** Kleiner Stift/Niet quer zur Waffe (Achse X) */
  pin(p, r, x, y, z, key = 'steel', len = 0.002) {
    if (this.lod) return null;
    return this.cyl(p, key, r, len, x, y, z, 10, r, 'x');
  }
  part(name, x = 0, y = 0, z = 0) {
    const g = new THREE.Group(); g.position.set(x, y, z); this.root.add(g);
    this.root.userData.parts[name] = g; g.userData.home = g.position.clone(); g.userData.homeRot = g.rotation.clone();
    return g;
  }
  anchor(name, x, y, z) { this.root.userData[name] = new THREE.Vector3(x, y, z); }
  muzzle(x, y, z) { const o = new THREE.Object3D(); o.position.set(x, y, z); this.root.add(o); this.root.userData.muzzle = o; }
}

/** Ganzes Modell in EIN Netz mit Farbe, Rauheit/Metall/Abrieb (rm) und gebackener Verdeckung je Ecke zusammenfassen (Soldaten, liegende Waffen: ein Zeichenbefehl).
 *  Gepackt auf 24 Byte je Ecke: Ort 12, Normale 4, Farbe 4 (als Wurzel, damit dunkle Töne fein genug bleiben), rm 4. Gleiche Ecken werden dabei zusammengelegt.
 *  smooth: Normalen mit Knickwinkel glätten (grobe Stufe ohne Facettenlook). */
export function waffenNetz(group, smooth = 0) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), L = [], A = new THREE.Matrix4(), N = new THREE.Matrix3(); let nE = 0, nI = 0;
  group.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const M = o.material, glass = M.transparent && M.opacity < 0.5;
    if ((glass && M.isMeshBasicMaterial) || (M.transparent && M.map) || M.userData.key === 'mark') return;   // klare Scheiben (Rotpunkt, Holo) und Leuchtpunkte weglassen: man sieht hindurch
    let g = o.geometry; const ab = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    if (smooth || !g.attributes.normal) {
      const v = g; g = v.index ? v.toNonIndexed() : v.clone(); const { ao, wear } = g.attributes; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      g.applyMatrix4(ab); ab.identity(); if (smooth) g = toCreasedNormals(g, smooth); else g.computeVertexNormals(); if (ao) g.setAttribute('ao', ao); if (wear) g.setAttribute('wear', wear);
    }
    L.push([g, ab, M]); nE += g.attributes.position.count; nI += g.index ? g.index.count : g.attributes.position.count;
  });
  const F = new Float32Array(nE * 6), W = new Int32Array(F.buffer), I = new Uint32Array(nI), rund = (v) => (v < 0 ? 0 : v > 1 ? 255 : (v * 255 + 0.5) | 0); let e = 0, k = 0;
  for (const [g, ab, M] of L) {
    const P = g.attributes.position, Q = g.attributes.normal, ao = g.attributes.ao, wear = g.attributes.wear, n = P.count, m = ab.elements, q = N.getNormalMatrix(ab).elements, r = M.color ? M.color.r : 0.246, gr = M.color ? M.color.g : 0.246, b = M.color ? M.color.b : 0.246, rough = M.roughness ?? 0.6, metal = rund(M.metalness ?? 0) << 8, kippt = ab.determinant() < 0;
    if (g.index) { const J = g.index.array; for (let i = 0; i < J.length; i++) I[k + i] = e + J[i]; if (kippt) for (let i = 0; i < J.length; i += 3) { const t = I[k + i]; I[k + i] = I[k + i + 1]; I[k + i + 1] = t; } k += J.length; } else for (let i = 0; i < n; i++) I[k++] = e + i;
    for (let i = 0; i < n; i++, e++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), o = e * 6;
      F[o] = Math.round((m[0] * x + m[4] * y + m[8] * z + m[12]) * 32768) / 32768 + 0; F[o + 1] = Math.round((m[1] * x + m[5] * y + m[9] * z + m[13]) * 32768) / 32768 + 0; F[o + 2] = Math.round((m[2] * x + m[6] * y + m[10] * z + m[14]) * 32768) / 32768 + 0;   // 0,03 mm
      const u = Q.getX(i), v = Q.getY(i), w = Q.getZ(i); let a = q[0] * u + q[3] * v + q[6] * w, c = q[1] * u + q[4] * v + q[7] * w, d = q[2] * u + q[5] * v + q[8] * w; const l = 127 / (Math.sqrt(a * a + c * c + d * d) || 1);
      W[o + 3] = (Math.round(a * l) & 255) | (Math.round(c * l) & 255) << 8 | (Math.round(d * l) & 255) << 16;
      const h = ao && i < ao.count ? 0.25 + 0.75 * ao.getX(i) : 1; W[o + 4] = rund(Math.sqrt(r * h)) | rund(Math.sqrt(gr * h)) << 8 | rund(Math.sqrt(b * h)) << 16;
      W[o + 5] = rund(rough + (1 - h) * 0.3) | metal | rund(wear && i < wear.count ? wear.getX(i) : 0) << 16;
    }
  }
  // Gleiche Ecken zusammenlegen (offene Streutabelle über die sechs Wörter je Ecke), flache Dreiecke weglassen
  let cap = 16; while (cap < nE * 2) cap <<= 1; const T = new Int32Array(cap).fill(-1), zu = new Uint32Array(nE); let u = 0;
  for (let i = 0; i < nE; i++) {
    const o = i * 6, w0 = W[o], w1 = W[o + 1], w2 = W[o + 2], w3 = W[o + 3], w4 = W[o + 4], w5 = W[o + 5]; let h = Math.imul(w0, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15) ^ w1, 0x85ebca77); h = Math.imul(h ^ (h >>> 13) ^ w2, 0xc2b2ae3d); h = Math.imul(h ^ (h >>> 16) ^ w3, 0x27d4eb2f); h = Math.imul(h ^ (h >>> 15) ^ w4, 0x165667b1); h = Math.imul(h ^ (h >>> 13) ^ w5, 0x9e3779b1);
    for (let p = (h ^ (h >>> 16)) & (cap - 1); ; p = (p + 1) & (cap - 1)) {
      const j = T[p]; if (j < 0) { T[p] = zu[i] = u; const z = u++ * 6; W[z] = w0; W[z + 1] = w1; W[z + 2] = w2; W[z + 3] = w3; W[z + 4] = w4; W[z + 5] = w5; break; }
      const z = j * 6; if (W[z] === w0 && W[z + 1] === w1 && W[z + 2] === w2 && W[z + 3] === w3 && W[z + 4] === w4 && W[z + 5] === w5) { zu[i] = j; break; }
    }
  }
  let t = 0; for (let i = 0; i < k; i += 3) { const a = zu[I[i]], b = zu[I[i + 1]], c = zu[I[i + 2]]; if (a === b || b === c || a === c) continue; I[t++] = a; I[t++] = b; I[t++] = c; }
  const P = new Float32Array(u * 3), Q = new Int32Array(u), C = new Int32Array(u * 2), g = new THREE.BufferGeometry();
  for (let i = 0; i < u; i++) { const o = i * 6; P[i * 3] = F[o]; P[i * 3 + 1] = F[o + 1]; P[i * 3 + 2] = F[o + 2]; Q[i] = W[o + 3]; C[i * 2] = W[o + 4]; C[i * 2 + 1] = W[o + 5]; }
  const q4 = new THREE.InterleavedBuffer(new Int8Array(Q.buffer), 4), c8 = new THREE.InterleavedBuffer(new Uint8Array(C.buffer), 8);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(q4, 3, 0, true)); g.setAttribute('color', new THREE.InterleavedBufferAttribute(c8, 3, 0, true)); g.setAttribute('rm', new THREE.InterleavedBufferAttribute(c8, 3, 4, true));
  g.setIndex(new THREE.BufferAttribute(u < 65536 ? new Uint16Array(I.subarray(0, t)) : I.slice(0, t), 1)); return g;
}
/** Material dazu: Rauheit, Metallanteil und Kantenabrieb kommen je Eckpunkt aus dem Attribut rm; Korn, Kratzer, Handschweiß und Staub wie in der Ego-Ansicht (gunSurface), nur einfacher */
export function vertexGunMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gunNoise = { value: gunNoiseTexture() };
    sh.vertexShader = 'attribute vec3 rm; varying vec3 vRM, vGP, vGN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRM = rm; vGP = position; vGN = normal;').replace('#include <color_vertex>', '#include <color_vertex>\n vColor *= vColor;');   // Farbe liegt als Wurzel im Netz (waffenNetz)
    sh.fragmentShader = 'uniform sampler2D gunNoise; varying vec3 vRM, vGP, vGN;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 gU = vec2(vGP.z, vGP.y + vGP.x * 0.8); vec4 g0 = texture2D(gunNoise, gU * 1.7 + 0.21), g1 = texture2D(gunNoise, gU * 6.0), g2 = texture2D(gunNoise, gU * 33.0 + 0.37); float gM = step(0.3, vRM.y);
        float gWear = clamp(smoothstep(0.5, 0.8, vRM.z * (0.42 + 0.5 * g1.a + 0.38 * g2.g)) * mix(0.6, 0.85, gM) + (smoothstep(0.5, 0.95, g1.b) * smoothstep(0.5, 0.7, g2.a)) * mix(0.14, 0.22, gM), 0.0, 1.0);
        gWear = max(gWear, smoothstep(0.30, 0.62, vRM.z * (0.35 + 0.9 * g1.a)) * smoothstep(0.35, 0.75, g0.r) * mix(0.3, 0.55, gM));
        diffuseColor.rgb *= (0.80 + 0.32 * g0.g) * (0.92 + 0.16 * g1.r); diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.7 + 0.03, min(vec3(0.46, 0.465, 0.475), diffuseColor.rgb * 3.0 + 0.12), gM), gWear);
        float gStaub = smoothstep(0.2, 0.95, normalize(vGN).y) * smoothstep(0.36, 0.72, g0.a * 0.6 + g1.r * 0.4) * (1.0 - gWear) * 0.22; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.145, 0.11), gStaub);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(vRM.x * (0.84 + 0.34 * g0.b) * (0.92 + 0.16 * g1.r) + (g2.g - 0.5) * 0.12, 0.05, 1.0), mix(vRM.x * 0.85, 0.3, gM), gWear);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vRM.y, 0.95, gWear * gM);');
  };
  m.customProgramCacheKey = () => 'gunvtx3';
  return m;
}

/** Fasst alle Meshes eines Modells pro Material zusammen (wenige Draw-Calls für Bots) */
export function mergeByMaterial(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push(g);
  });
  const out = [];
  for (const [mat, list] of buckets) out.push({ geometry: mergeGeometries(list), material: mat });
  return out;
}
