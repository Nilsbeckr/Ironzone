import * as THREE from 'three';
import { G } from '../core/context.js';

// Gleitschirm (Fläche aus neun Kammern) mit Leinen, Tragegurten und Slider. Alle Schirme einer Runde sind ein einziges Netz mit Instanzen:
// die Form rechnet der Vertex-Shader aus Spannweite u, Tiefe v und Teil k – gepackt (auf = 0), aufgehend, voll (1), beim Abfangen (bremse) und
// zusammengesunken am Boden (lieg = 1). Nullpunkt = Schultern des Springers, Flugrichtung −z, Maße in Metern.
const ZELLEN = 9, JE = 5, TIEF = 14, REIHEN = [0.1, 0.36, 0.62, 0.88];
const R0 = 6.1, WINKEL = 0.63, SEHNE = 3.9;

function netz() {
  const uvk = [], extra = [], idx = [], add = (u, v, k, a = 0, b = 0, c = 0, d = 0) => { uvk.push(u, v, k); extra.push(a, b, c, d); return uvk.length / 3 - 1; };
  const NU = ZELLEN * JE, flaeche = (k, nv, v0) => { const o = uvk.length / 3; for (let i = 0; i <= NU; i++) for (let j = 0; j <= nv; j++) { const t = j / nv; add(i / NU * 2 - 1, v0 + (1 - v0) * (k ? t : t ** 1.5), k); } for (let i = 0; i < NU; i++) for (let j = 0; j < nv; j++) { const a = o + i * (nv + 1) + j, b = a + nv + 1; k ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1); } };
  flaeche(0, TIEF, 0); flaeche(1, 7, 0.05);
  for (let r = 0; r <= ZELLEN; r++) { const u = r / ZELLEN * 2 - 1, o = uvk.length / 3, n = 9; for (let j = 0; j <= n; j++) for (const s of [0, 1]) add(u, j / n, 2, s); for (let j = 0; j < n; j++) { const a = o + j * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }   // Rippen
  for (const s of [-1, 1]) { const o = uvk.length / 3, n = 10; for (let j = 0; j <= n; j++) for (const t of [0, 1]) add(s, 0.05 + 0.85 * j / n, 3, t); for (let j = 0; j < n; j++) { const a = o + j * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }   // Stabilisatoren an den Enden
  // Leinen: Dreikantschläuche. k = 4: vom Tragegurt zum Knoten, 5: vom Knoten zur Kappe, 6: Steuerleine zur Hinterkante. extra = [t, Umfangswinkel, Reihe A–D bzw. Paar, Seite]
  const leine = (u, k, p, st) => { const o = uvk.length / 3; for (let i = 0; i <= st; i++) for (let q = 0; q < 3; q++) add(u, k === 5 ? REIHEN[p] : k === 6 ? 1 : (REIHEN[p * 2] + REIHEN[p * 2 + 1]) / 2, k, i / st, q / 3 * Math.PI * 2, p, u < 0 ? -1 : 1); for (let i = 0; i < st; i++) for (let q = 0; q < 3; q++) { const a = o + i * 3 + q, b = o + i * 3 + (q + 1) % 3; idx.push(a, b, a + 3, b, b + 3, a + 3); } };
  for (let r = 0; r <= ZELLEN; r++) { const u = (r / ZELLEN * 2 - 1) || 1e-3; for (const p of [0, 1]) leine(u, 4, p, 1); for (const p of [0, 1, 2, 3]) leine(u, 5, p, 1); if (Math.abs(u) > 0.3) leine(u, 6, 0, 2); }
  // Tragegurte (k = 7) und Slider (k = 8): Bänder; extra = [t, quer ±1, Paar, Seite]
  for (const s of [-1, 1]) for (const p of [0, 1]) { const o = uvk.length / 3; for (let i = 0; i <= 2; i++) for (const q of [-1, 1]) add(0, 0, 7, i / 2, q, p, s); for (let i = 0; i < 2; i++) { const a = o + i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  { const o = uvk.length / 3, n = 4; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) add(i / n * 2 - 1, j / n * 2 - 1, 8); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = o + i * (n + 1) + j; idx.push(a, a + 1, a + n + 1, a + n + 1, a + 1, a + n + 2); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(uvk, 3)); g.setAttribute('extra', new THREE.Float32BufferAttribute(extra, 4)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(uvk.length), 3)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); g.boundingBox = new THREE.Box3(); return g;
}

const FORM = /* glsl */`
attribute vec4 extra; attribute vec4 iA; attribute vec4 iB; uniform float uZeit;
varying vec4 vTuch;
float wel(vec3 p) { return sin(p.x * 1.7 + p.z * 2.3) * 0.5 + sin(p.x * 3.9 - p.z * 3.1 + p.y) * 0.3 + sin(p.x * 7.7 + p.z * 6.1) * 0.2; }
/** Punkt der Kappe: u = −1 … 1 über die Spannweite, v = 0 Vorderkante … 1 Hinterkante, h = 0 Untersegel, 1 Obersegel */
vec3 kappe(float u, float v, float h) {
  float auf = iA.x, br = smoothstep(0.28, 1.0, auf), st = smoothstep(0.0, 0.3, auf), s = iA.w * 6.28;
  float sp = mix(0.07, 1.0, br * (1.0 + 0.1 * sin(br * 3.1416))), ph = u * ${WINKEL} * sp, c = ${SEHNE.toFixed(2)} * (1.0 - 0.13 * u * u) * mix(0.62, 1.0, br);
  float zl = fract((u * 0.5 + 0.5) * ${ZELLEN}.0), bau = 1.0 - pow(abs(zl * 2.0 - 1.0), 2.4);
  float dick = c * (0.6 * (2.0 * sqrt(max(v, 0.0) + 0.012) * (1.0 - v) * (1.0 - 0.45 * v))) * 0.265;            // Tragflächenprofil, vorn offen
  float hoch = h * dick + (h > 0.5 ? 0.125 : -0.06) * bau * (1.0 - v * 0.75) * br;
  hoch -= iA.z * max(0.0, v - 0.62) * (0.75 + 0.9 * abs(u));                                                    // Hinterkante beim Bremsen
  hoch += (0.012 + 0.035 * v * v) * sin(uZeit * 9.0 + v * 7.0 + u * 11.0 + s) * mix(3.0, 1.0, br);
  float falt = (1.0 - br); hoch += falt * 0.22 * wel(vec3(u * 9.0, s + uZeit * 5.0, v * 5.0)); ph += falt * 0.05 * sin(v * 17.0 + s + uZeit * 13.0);
  float r = mix(0.6, ${R0.toFixed(2)}, st) + hoch; float z = (v - 0.36) * c;
  vec3 p = vec3(sin(ph) * r, cos(ph) * r, z); p.y += -z * 0.07;                                                 // leicht nach vorn getrimmt
  float w = iB.w; p.xy = mat2(cos(w), sin(w), -sin(w), cos(w)) * p.xy;                                          // Pendeln der Kappe gegen den Springer
  return p;
}
/** zusammengesunken: liegt hinter dem Springer am Boden (iB = Gefälle x, Gefälle z, Höhe des Bodens unter den Schultern) */
vec3 liegt(vec3 p, float u, float v, float h) {
  float e = clamp(iA.y * 1.7 - (0.5 - 0.5 * abs(u)) * 0.5 - (1.0 - v) * 0.2, 0.0, 1.0); e = e * e * (3.0 - 2.0 * e); if (iA.y <= 0.0) return p;
  float s = iA.w * 40.0; vec2 q = vec2(u * 2.7 + 0.5 * sin(v * 4.0 + s), 2.6 + (v * 0.9 + 0.1) * 2.9 + 0.55 * sin(u * 3.0 + s));
  float f = wel(vec3(q.x * 1.6 + s, 0.0, q.y * 1.9)), k = wel(vec3(q.x * 4.1, s, q.y * 3.7 - s));
  float y = 0.05 + h * 0.03 + max(0.0, 0.13 + 0.16 * f + 0.06 * k) * (1.0 - 0.7 * smoothstep(0.55, 1.0, abs(u)));
  vec3 b = vec3(q.x + 0.16 * k, iB.z + iB.x * q.x + iB.y * q.y + y, q.y + 0.14 * f);
  vec3 m = mix(p, b, e); m.y += sin(e * 3.1416) * 0.9 * (1.0 - v); m.z += sin(e * 3.1416) * 0.8; return m;
}
vec3 tuch(float u, float v, float h) { return liegt(kappe(u, v, h), u, v, h); }
vec3 gurtfuss(float s) { vec3 a = vec3(s * 0.155, 0.02, 0.03); return mix(a, vec3(s * 0.42, iB.z + 0.03, 0.9), smoothstep(0.0, 0.3, iA.y)); }
vec3 gurtkopf(float s, float p) { return liegt(vec3(s * 0.235, 0.86, p < 0.5 ? -0.10 : 0.13), s * 0.1, 0.0, 0.0); }
vec3 schirmPunkt(out vec3 n) {
  float k = position.z, u = position.x, v = position.y; vec3 p; n = vec3(0.0, 1.0, 0.0); vTuch = vec4(u, v, k, iB.w);
  if (k < 1.5) { float e = 0.012; p = tuch(u, v, 1.0 - k); vec3 a = tuch(min(u + e, 1.0), v, 1.0 - k) - tuch(max(u - e, -1.0), v, 1.0 - k), b = tuch(u, min(v + e, 1.0), 1.0 - k) - tuch(u, max(v - e, 0.0), 1.0 - k); n = normalize(cross(b, a)) * (k < 0.5 ? 1.0 : -1.0); }
  else if (k < 2.5) { p = tuch(u, v, extra.x); n = normalize(tuch(u + 0.02, v, 0.5) - tuch(u - 0.02, v, 0.5)); }
  else if (k < 3.5) { p = tuch(u, v, 0.0); float l = extra.x * 0.5 * sin(3.1416 * pow((v - 0.05) / 0.86, 0.7)) * smoothstep(0.6, 1.0, iA.x) * (1.0 - iA.y); p += vec3(u * 0.10, -1.0, 0.0) * l; n = vec3(sign(u), 0.1, 0.0); }
  else if (k < 6.5) {
    float s = extra.w; vec3 A = gurtkopf(s, k > 5.5 ? 1.0 : (k > 4.5 ? floor(extra.z * 0.5 + 0.01) : extra.z)), B;
    if (k > 5.5) { vec3 T = tuch(u, 1.0, 0.0), M = mix(A, T, 0.55); vec3 F = vec3(s * 0.235, 0.62, 0.15); A = mix(F, A, step(0.4, extra.x)); B = extra.x < 0.25 ? F : (extra.x < 0.75 ? gurtkopf(s, 1.0) : T); p = B; }
    else { float vm = k < 4.5 ? v : (extra.z < 1.5 ? ${((REIHEN[0] + REIHEN[1]) / 2).toFixed(3)} : ${((REIHEN[2] + REIHEN[3]) / 2).toFixed(3)}); vec3 T = tuch(u, vm, 0.0), J = mix(A, T, 0.6); p = k < 4.5 ? mix(A, J, extra.x) : mix(J, tuch(u, v, 0.0), extra.x); B = T; }
    vec3 d = normalize(tuch(u, v, 0.0) - A + vec3(0.0, 1e-3, 0.0)), q = normalize(cross(d, vec3(0.0, 0.0, 1.0))), w = cross(d, q); n = q * cos(extra.y) + w * sin(extra.y);
    float fern = length((modelMatrix * instanceMatrix * vec4(p, 1.0)).xyz - cameraPosition); p += n * max(0.0019, min(fern, 60.0) * 0.00075);
  } else if (k < 7.5) { float s = extra.w; vec3 A = gurtfuss(s), B = gurtkopf(s, extra.z); A.z += extra.z < 0.5 ? -0.03 : 0.05; p = mix(A, B, extra.x); p.z += extra.y * 0.022; n = vec3(s, 0.0, 0.0); }
  else { float t = smoothstep(0.35, 0.95, iA.x), y = mix(5.6, 1.12, t); p = vec3(u * mix(0.42, 0.27, t), y + 0.05 * sin(u * 3.0) * sin(v * 3.0 + uZeit * 6.0), v * 0.15 + 0.02); p = liegt(p, u * 0.2, 0.0, 0.0); n = vec3(0.0, 1.0, 0.0); }
  if (iA.x <= 0.001) p = vec3(0.0);
  return p;
}`;
const zeit = { value: 0 };
const einbau = (sh, tiefe = false) => {
  sh.uniforms.uZeit = zeit;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + FORM);
  if (!tiefe) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 sN; vec3 sP = schirmPunkt(sN); vec3 objectNormal = sN;');
  sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', tiefe ? 'vec3 sN; vec3 transformed = schirmPunkt(sN);' : 'vec3 transformed = sP;');
};
function stoff() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    einbau(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTuch;').replace('#include <color_fragment>', `#include <color_fragment>
{ float k = vTuch.z; if (k < 3.6) {
    float z = (vTuch.x * 0.5 + 0.5) * ${ZELLEN}.0, r = abs(fract(z + 0.5) - 0.5), fw = fwidth(z) + 1e-4, naht = 1.0 - smoothstep(0.012, 0.012 + fw * 1.5, r), h = 1.0 - smoothstep(0.006, 0.006 + fw, abs(abs(fract(z) - 0.5)));
    float band = step(0.5, fract(floor(z) * 0.5 + 0.25)); diffuseColor.rgb *= mix(1.0, 0.86, band) * (1.0 - 0.38 * naht) * (1.0 - 0.13 * h);
    float ab = abs(vTuch.y - 0.1) , ab2 = abs(vTuch.y - 0.36), ab3 = abs(vTuch.y - 0.62), ab4 = abs(vTuch.y - 0.88), q = min(min(ab, ab2), min(ab3, ab4)); if (k > 0.5 && k < 1.5) diffuseColor.rgb *= 1.0 - 0.16 * (1.0 - smoothstep(0.004, 0.004 + fwidth(vTuch.y) * 1.5, q));
    if (k > 1.5 && k < 2.5) diffuseColor.rgb *= 0.55;
  } else if (k < 6.6) diffuseColor.rgb = vec3(0.34, 0.32, 0.27); else if (k < 7.6) diffuseColor.rgb = vec3(0.075, 0.08, 0.06); else diffuseColor.rgb *= 0.7; }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
if (vTuch.z < 3.6 || vTuch.z > 7.6) reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * max(0.0, dot(-geometryNormal, directionalLights[0].direction)) * 0.115;   // Sonne scheint durch das Tuch
#endif`);
  };
  return m;
}

export class Schirme {
  constructor(scene, n) {
    const g = netz(), m = this.mesh = new THREE.InstancedMesh(g, stoff(), n); this.n = n; this.frei = 0;
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.B = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('iA', this.A); g.setAttribute('iB', this.B);
    m.setColorAt(0, new THREE.Color(1, 1, 1)); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.noAO = true; m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.customDepthMaterial.onBeforeCompile = (sh) => einbau(sh, true);
    scene.add(m);
  }
  neu(farbe, seed = Math.random()) { const i = this.frei++ % this.n; this.mesh.count = Math.max(this.mesh.count, i + 1); this.mesh.setColorAt(i, new THREE.Color(farbe)); this.mesh.instanceColor.needsUpdate = true; this.A.setXYZW(i, 0, 0, 0, seed); this.B.setXYZW(i, 0, 0, 0, 0); return i; }
  /** Zustand eines Schirms setzen: Lage (Matrix an den Schultern), auf, lieg, bremse, Pendelwinkel, Boden [gx, gz, y] */
  setze(i, M, auf, lieg = 0, bremse = 0, pendel = 0, boden = null) {
    this.mesh.setMatrixAt(i, M); this.A.setX(i, auf); this.A.setY(i, lieg); this.A.setZ(i, bremse); if (boden) this.B.setXYZ(i, boden[0], boden[1], boden[2]); this.B.setW(i, pendel);
    this.mesh.instanceMatrix.needsUpdate = this.A.needsUpdate = this.B.needsUpdate = true;
  }
  weg(i) { this.A.setX(i, 0); this.A.needsUpdate = true; }
  update() { zeit.value = G.time; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
