import * as THREE from 'three';

// Stoff der Einsatzhandschuhe: Handrücken aus gestricktem Gewebe, Handfläche aus Wildleder, dazwischen eine gesteppte Naht, dunkles Strickbündchen.
// Die Muster liegen dreiseitig projiziert auf der Grundhaltung (kein Verzerren beim Beugen); die Grenzen kommen aus dem Eckenwert aH (hands.js), damit bleiben sie gestochen scharf.
let TEX = null;
/** Höhenkarte (kachelbar, 40 mm): R Strick, G Lederkorn, B grobe Flecken */
function hoehe() {
  if (TEX) return TEX;
  const N = 512, d = new Uint8Array(N * N * 4); let s = 4711; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const gitter = (c) => { const g = new Float32Array(c * c).map(r); return (x, y) => { const fx = x / N * c, fy = y / N * c, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, a = tx * tx * (3 - 2 * tx), b = ty * ty * (3 - 2 * ty), q = (i, j) => g[((iy + j) % c) * c + (ix + i) % c]; return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b; }; };
  const n8 = gitter(8), n16 = gitter(16), n40 = gitter(40), n90 = gitter(90), n180 = gitter(180), M = 44, T = Math.PI * 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, u = x / N * M, v = y / N * M * 1.0, reihe = Math.floor(v), uu = u + (reihe & 1) * 0.5, m = Math.abs(((uu % 1) + 1) % 1 - 0.5) * 2, k = v - reihe;   // Maschen: versetzte V-Bögen
    const masche = Math.pow(Math.max(0, Math.sin((k + m * 0.34) * Math.PI)), 0.7) * (0.55 + 0.45 * Math.sin((uu % 1) * T + 0.6));
    const korn = Math.abs(n90(x, y) - 0.5) * 1.3 + Math.abs(n40(x, y) - 0.5) * 0.7 + n180(x, y) * 0.35;
    d[i] = Math.min(255, (masche * 0.85 + n180(x, y) * 0.15) * 255); d[i + 1] = Math.min(255, korn * 235); d[i + 2] = (n8(x, y) * 0.55 + n16(x, y) * 0.3 + n40(x, y) * 0.15) * 255; 
    // Köper der Uniform: schräge Rippen (0,6 mm), quer dazu die einzelnen Fäden, einzelne dickere Garne
    const kx = x / N * 44, ky = y / N * 44, rp = (kx + ky) % 1, fd = 0.5 + 0.5 * Math.cos((kx - ky) * T); d[i + 3] = Math.min(255, (Math.pow(Math.sin(rp * Math.PI), 0.8) * (0.62 + 0.26 * fd) + n180(x, y) * 0.12) * 255);
  }
  TEX = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); TEX.wrapS = TEX.wrapT = THREE.RepeatWrapping; TEX.generateMipmaps = true; TEX.minFilter = THREE.LinearMipmapLinearFilter; TEX.magFilter = THREE.LinearFilter; TEX.anisotropy = 8; TEX.needsUpdate = true; return TEX;
}
const V_KOPF = 'attribute vec4 aH; varying vec4 vH; varying vec3 vB; varying vec3 vBn;\n', F_KOPF = `varying vec4 vH; varying vec3 vB; varying vec3 vBn; uniform sampler2D tH;
vec3 dreis(vec3 p, vec3 w) { p *= 25.0; return texture2D(tH, p.yz).rgb * w.x + texture2D(tH, p.xz).rgb * w.y + texture2D(tH, p.xy).rgb * w.z; }
`;
// Höhe (mm) der Oberfläche aus Muster, Naht und Bündchen
const F_HOEHE = `
float handH(vec3 t, vec4 h, float dz) {
  t = mix(vec3(0.5), t, dz);
  float leder = smoothstep(-0.25, 0.25, h.x), bund = smoothstep(-9.0, -10.5, h.y);
  float o = mix(t.r * 0.34, t.g * 0.2, leder);
  float naht = smoothstep(1.15, 0.35, abs(h.x)), stich = smoothstep(0.42, 0.2, abs(fract((h.z + h.y * 0.6) * 0.42) - 0.5)) * smoothstep(0.55, 0.2, abs(h.x - 1.7));
  o -= naht * 0.42; o += stich * 0.26;
  o = mix(o, t.r * 0.3, bund);
  return o;
}
// Dehnung der Haut gegenüber der Grundhaltung (1 = ungedehnt, 0 = langgezogen): in gestreckten Falten blendet das Muster aus statt zu verschmieren
float dehn(vec3 ax, vec3 ay, vec3 sx, vec3 sy) {
  float E = dot(sx, sx), F = dot(sx, sy), G = dot(sy, sy), e = dot(ax, ax), f = dot(ax, ay), g = dot(ay, ay), D = max(E * G - F * F, 1e-20);
  float t = (G * e - 2.0 * F * f + E * g) / D * 0.5, d = (e * g - f * f) / D; return smoothstep(0.10, 0.42, t - sqrt(max(t * t - d, 0.0)));
}
`;
export function handschuh() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tH = { value: hoehe() };
    s.vertexShader = V_KOPF + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vH = aH; vB = position; vBn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + F_KOPF + F_HOEHE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 bw = pow(abs(normalize(vBn)), vec3(4.0)); bw /= bw.x + bw.y + bw.z; vec3 bt = dreis(vB, bw); float dz = dehn(dFdx(vB), dFdy(vB), dFdx(vViewPosition), dFdy(vViewPosition)); bt.rg = mix(vec2(0.5), bt.rg, dz); float leder = smoothstep(-0.25, 0.25, vH.x), bund = smoothstep(-9.0, -10.5, vH.y) ;
        float fleck = bt.b, grob = dreis(vB * 0.31, bw).b;
        vec3 ruecken = mix(vec3(0.030, 0.031, 0.028), vec3(0.058, 0.058, 0.050), bt.r * 0.8 + 0.2 * fleck);
        vec3 haut = mix(vec3(0.082, 0.066, 0.046), vec3(0.150, 0.124, 0.088), clamp(bt.g * 0.6 + grob * 0.55, 0.0, 1.0));
        float griffig = smoothstep(34.0, 6.0, vH.w); haut *= mix(1.0, 0.72, griffig * smoothstep(0.35, 0.65, grob + bt.g * 0.25));   // Fingerkuppen und Griffflächen abgegriffen und dunkler
        vec3 c = mix(ruecken, haut, leder); c = mix(c, vec3(0.022, 0.022, 0.021) * (0.7 + 0.6 * bt.r), bund);
        float naht = smoothstep(1.15, 0.35, abs(vH.x)), stich = smoothstep(0.42, 0.2, abs(fract((vH.z + vH.y * 0.6) * 0.42) - 0.5)) * smoothstep(0.55, 0.2, abs(vH.x - 1.7)) * (1.0 - bund);
        c *= 1.0 - 0.6 * naht * (1.0 - bund); c = mix(c, vec3(0.19, 0.165, 0.12), stich * 0.7);
        c = mix(c, vec3(0.20, 0.165, 0.12), 0.16 * smoothstep(0.42, 0.75, grob) * (1.0 - bund * 0.6));   // Staub
        diffuseColor.rgb *= c;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.94, 0.80 - 0.12 * griffig, leder * (1.0 - bund));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 ax = dFdx(vB), ay = dFdy(vB); vec4 hx = dFdx(vH), hy = dFdy(vH); bt = dreis(vB, bw); float h0 = handH(bt, vH, dz);
          vec2 dh = vec2(handH(dreis(vB + ax, bw), vH + hx, dz) - h0, handH(dreis(vB + ay, bw), vH + hy, dz) - h0) * 0.001;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1); vec3 gr = sign(det) * (dh.x * R1 + dh.y * R2);
          normal = normalize(abs(det) * normal - gr * faceDirection); }`);
  };
  m.customProgramCacheKey = () => 'handschuh2';
  return m;
}
/** Uniformstoff der Ego-Ärmel: Tarndruck auf Köpergewebe, Doppelnaht und Saum am Bündchen, ausgeblichene Faltenrücken, Staub, Faserflaum im Streiflicht.
 *  Die großen Falten sind geformt (glieder.mjs), hier kommt nur das Gewebe dazu. Koordinaten = Unterarm in m (Bündchen bei y -0.226 … -0.262) */
export function aermelstoff(camo) {
  const m = new THREE.MeshStandardMaterial({ map: camo, roughness: 0.95, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tH = { value: hoehe() };
    s.vertexShader = 'varying vec3 vB; varying vec3 vBn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = position; vBn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vB; varying vec3 vBn; uniform sampler2D tH;
float koeper(vec3 p, vec3 w) { p *= 38.0; return texture2D(tH, p.zy).a * w.x + texture2D(tH, p.xz).a * w.y + texture2D(tH, p.xy).a * w.z; }
float grobS(vec3 p, vec3 w) { p *= 7.0; return texture2D(tH, p.zy).b * w.x + texture2D(tH, p.xz).b * w.y + texture2D(tH, p.xy).b * w.z; }
float rille(float d) { return smoothstep(0.0011, 0.0003, abs(d)); }
float nahtS(float y) { return max(rille(y + 0.2308), max(rille(y + 0.2352), rille(y + 0.2585))); }
float stichS(vec3 p) { float a = atan(p.x, p.z) * 0.040; return smoothstep(0.5, 0.32, abs(fract(a / 0.0032) - 0.5) * 1.35); }
float stoffH(vec3 p, vec3 w) { float n = nahtS(p.y); return koeper(p, w) * 0.075 * (1.0 - n) - n * 0.55 + n * stichS(p) * 0.45; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 bw = pow(abs(normalize(vBn)), vec3(5.0)); bw /= bw.x + bw.y + bw.z; float ko = koeper(vB, bw), gb = grobS(vB, bw), nh = nahtS(vB.y);
        diffuseColor.rgb *= 0.62; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, 0.85);   // getragener, oft gewaschener Baumwollstoff schluckt mehr Licht als frisch bedruckter
        diffuseColor.rgb *= 0.80 + 0.28 * ko; diffuseColor.rgb *= 0.80 + 0.40 * gb;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.21, 0.18, 0.14), 0.05 + 0.17 * smoothstep(0.45, 0.72, gb));   // Staub
        diffuseColor.rgb *= 1.0 - 0.5 * nh * (1.0 - stichS(vB));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 ax = dFdx(vB), ay = dFdy(vB); float h0 = stoffH(vB, bw); vec2 dh = vec2(stoffH(vB + ax, bw) - h0, stoffH(vB + ay, bw) - h0) * 0.001;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1); vec3 gr = sign(det) * (dh.x * R1 + dh.y * R2);
          normal = normalize(abs(det) * normal - gr * faceDirection);
          float fl = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.012, fl); }   // Flaum`);
  };
  m.customProgramCacheKey = () => 'aermel3';
  return m;
}
/** Knöchelschutz und Klettriegel: mattes, fein genarbtes Gummi, an den Kanten abgegriffen */
export function gummi() {
  const m = new THREE.MeshStandardMaterial({ color: 0x191a19, roughness: 0.62, metalness: 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tH = { value: hoehe() };
    s.vertexShader = 'attribute float wear; varying float vW;\n' + V_KOPF + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vH = aH; vB = position; vBn = normal; vW = wear;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying float vW;\n' + F_KOPF)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 bw = pow(abs(normalize(vBn)), vec3(4.0)); bw /= bw.x + bw.y + bw.z; vec3 bt = dreis(vB * 1.6, bw); float klett = smoothstep(-2.0, -4.0, vH.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.030, 0.030, 0.027) * (0.6 + 0.8 * bt.r), klett); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.072, 0.064), vW * 0.55 * bt.b + 0.12 * smoothstep(0.5, 0.8, bt.b));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.55 + 0.25 * bt.g, 0.95, klett);');
  };
  m.customProgramCacheKey = () => 'handgummi1';
  return m;
}
