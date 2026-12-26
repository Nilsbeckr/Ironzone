import * as THREE from 'three';
import { bindung, gewichte, NR } from './haut.js';
import { BIND, hin, dreh } from './bindung.js';
import { wundflaeche } from './stumpf.js';
import { clothNormal, gewebe } from '../core/camo.js';

// Wunden: (1) Wundballistik – wie viel Energie ein Geschoss im Gewebe abgibt, Größe von Ein- und Austritt, Zerstörungsgrad am Kopf.
// (2) Darstellung – jede Figur trägt bis zu 24 Wunden, gespeichert je Baugruppe (Rumpf, Kopf, Oberarm …), die im Shader auf Stoff, Haut und Ausrüstung
//     gezeichnet werden: Loch mit ausgefranstem Rand, sich ausbreitender Blutfleck, nach unten laufende Rinnsale. Große Austritte sind
//     echte Öffnungen (Pixel ausgeschnitten) mit einer Wundhöhle dahinter. Gerechnet wird in der Bindehaltung (bindung.js): die Wunden
//     verformen sich mit dem Stoff, auch über Gelenke hinweg und im Ragdoll.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PATH = { head: 0.16, torso: 0.24, arm: 0.09, leg: 0.14 };   // Weg durch das Gewebe (m)

/** Energieabgabe und Wundmaße. Werte je Munition: jl/jh = J pro cm Gewebe langsam/schnell (Wundprofile nach Fackler),
 *  vt = Geschwindigkeit, ab der das Geschoss früh kippt bzw. zerlegt. level (Kopf): 1 Durchschuss, 2 Knochenbruch, 3 Schädel aufgerissen, 4 Großkaliber: ein großer Teil des Schädels fehlt (der Kopf bleibt erhalten) */
export function woundProfile(ammo, E, v, zone) {
  const path = PATH[zone] || 0.24, f = Math.max(0, Math.min(1, (v - (ammo.vt || 0) + 60) / 120));
  const jcm = (ammo.jl ?? 14) + ((ammo.jh ?? ammo.jl ?? 14) - (ammo.jl ?? 14)) * f;
  const want = jcm * path * 100 * (zone === 'head' ? ammo.kopf || 1 : 1), dep = Math.min(E, want), rest = E - dep, through = rest > 35;
  const dia = (ammo.dia || 8) / 1000, soft = ammo.pistol || ammo.sphere ? 0.36 : 1;
  const exit = through ? dia + soft * Math.sqrt(dep) * 0.00105 * (zone === 'arm' ? 1.15 : 1) : 0;
  // Darstellung nach Kaliber: Einschuss mit Schürfsaum (etwas größer als das Geschoss, langsame Pistolengeschosse stanzen breiter),
  // Blutfleck und Rinnsale wachsen mit Geschossdurchmesser und abgegebener Energie (9 mm: kleiner Fleck; 7,62 mm: deutlich; 12,7 mm: groß)
  const vIn = Math.max(0.0042, dia * (soft < 1 ? 0.86 : 0.92)), vSoak = 0.026 + 3.8 * dia + 0.026 * Math.min(2.6, Math.sqrt(dep / 500)), vRun = 0.1 + 0.06 * Math.min(3, dep / 700);
  return { dep, rest, through, jcm, dia, rIn: dia * 0.5, rOut: exit * 0.5, vIn, vSoak, vRun, level: zone === 'head' ? headLevel(dep) : 0, rifle: !(ammo.pistol || ammo.sphere || ammo.frag), p: ammo.mass * v, E, zone, wucht: zone === 'head' && !!ammo.kopf, stoss: ammo.stoss || 1 };
}
export const headLevel = (dep) => (dep < 230 ? 1 : dep < 620 ? 2 : dep < 2200 ? 3 : 4);

// ---------------------------------------------------------------- Shader
const MAXW = 24;
const mkU = () => ({
  wN: { value: 0 }, wInv: { value: new THREE.Matrix4() },
  wPos: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) },    // xyz in der Bindehaltung, w = Lochradius
  wDat: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) },    // Fleckradius, Öffnung (0/1), Zufall, Rinnsallänge
  wDir: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) },    // Richtung "unten" beim Treffer, w = Gewebering (Faktor)
});
const ZERO = mkU();
const PARS = `
uniform int wN; uniform vec4 wPos[${MAXW}]; uniform vec4 wDat[${MAXW}]; uniform vec4 wDir[${MAXW}]; varying vec3 vWP;
float wH(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float wNz(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wH(i), wH(i + vec3(1,0,0)), f.x), mix(wH(i + vec3(0,1,0)), wH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wH(i + vec3(0,0,1)), wH(i + vec3(1,0,1)), f.x), mix(wH(i + vec3(0,1,1)), wH(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
const BODY = `
// wAbs: wie stark der Untergrund Blut aufsaugt (Uniformstoff 1, Helmbezug 0,6, Nylon-Ausrüstung 0,3, Haut 0,15); wGear: Ausrüstung (kein Fleisch im Loch)
float wBlood = 0.0, wFlesh = 0.0, wHole = 0.0, wEdge = 0.0, wFray = 0.0, wSoot = 0.0, wBruise = 0.0, wSatt = 0.0; vec3 wBump = vec3(0.0);
float wSkin = 1.0 - smoothstep(0.15, 0.28, wAbs);
for (int i = 0; i < ${MAXW}; i++) { if (i >= wN) break;
  vec3 d = vWP - wPos[i].xyz; float dist = length(d), seed = wDat[i].z, r = wPos[i].w;
  float R = wDat[i].x * (0.3 + 0.7 * wAbs), runL = wDat[i].w * (1.7 - 0.7 * wAbs);
  bool isOpen = mod(wDat[i].y, 2.0) > 0.5 && wGear < 0.5, isExit = wDat[i].y > 1.5;   // in Ausrüstung nur ein dunkles Loch, kein Durchblick
  if (dist > R * 2.6 + runL + r * 4.0 + 0.02) continue;
  vec3 dn = wDir[i].xyz; float al = dot(d, dn); vec3 lat = d - dn * al; float ll = length(lat);
  float n1 = wNz(vWP * 42.0 + seed) * 0.6 + wNz(vWP * 120.0 + seed) * 0.4, n2 = wNz(vWP * 260.0 + seed * 2.0);
  // in den Stoff gezogener Fleck: nach unten gestreckt, ausgefranster Rand, am Saugrand etwas dunkler (das Blut sammelt sich an der Front)
  float ell = length(vec2(ll, al > 0.0 ? al * 0.62 : al * 1.15)) + (n1 - 0.5) * R * 0.9;
  ell += (wNz(vWP * 420.0 + seed) - 0.5) * R * 0.16;   // die Front folgt den Fäden
  float soak = smoothstep(R, R * 0.86, ell); wSatt = max(wSatt, smoothstep(R * 0.98, R * 0.3, ell));
  wEdge = max(wEdge, soak * smoothstep(R * 0.45, R * 0.85, ell));
  // Rinnsale: auf Haut und glatter Ausrüstung länger, auf saugendem Stoff kurz
  float lane = wNz(lat * 95.0 + seed * 3.1) * 0.75 + wNz(lat * 260.0 + seed) * 0.25;
  float run = al > 0.0 ? smoothstep(0.56, 0.64, lane) * step(al, runL * (0.25 + lane)) * smoothstep(R * 0.75 + 0.012, R * 0.25, ll) : 0.0;
  // feine Spritzer: kräftig um den Ausschuss, am Einschuss nur ein paar Tropfen vom Rückspritzer
  float dots = smoothstep(isExit ? 0.80 : 0.85, isExit ? 0.86 : 0.9, wNz(vWP * 170.0 + seed * 5.0)) * smoothstep(R * 2.2 + 0.02, R * 0.6, dist) * (isExit ? 0.9 : 0.75);
  wBlood = max(wBlood, max(soak, max(run, dots)));
  if (r > 0.0) {
    vec3 dq = d / max(dist, 1e-5);
    float star = wNz(dq * 3.6 + seed * 1.7) * 0.7 + wNz(dq * 8.0 + seed) * 0.3;   // Richtung um das Loch: Stoff und Nylon reißen in kurzen Schlitzen auf, Haut kaum
    float rr = r * (0.78 + 0.45 * n2 + (isOpen ? 0.35 * (n1 - 0.4) : 0.0) + (1.0 - wSkin) * 1.5 * smoothstep(0.52, 0.74, star));
    float q = dist / rr;
    wHole = max(wHole, smoothstep(1.0, 0.8, q) * (isOpen ? 2.0 : 1.0));
    wFlesh = max(wFlesh, smoothstep(wDir[i].w, wDir[i].w * 0.55 + 0.45, q) * (1.0 - wGear) * (1.0 - 0.7 * step(0.9, wAbs)));   // Schürfsaum nur auf Haut, im Stoff ein schmaler blutnasser Rand
    wBruise = max(wBruise, wSkin * smoothstep(4.2, 1.2, q + (n1 - 0.5) * 1.6));                                                      // Haut ringsum gestaucht und blutunterlaufen
    wSoot = max(wSoot, (1.0 - wSkin) * smoothstep(2.0, 1.05, q + (n2 - 0.5) * 0.5));                                               // Schmutzsaum: das Geschoss wischt sich am Rand ab
    wFray = max(wFray, max(wGear, step(0.9, wAbs) * 0.8) * smoothstep(1.75, 1.15, q) * smoothstep(0.85, 1.05, q) * smoothstep(0.35, 0.6, n2));   // ausgefranste Fasern (Ausrüstung und Uniformstoff)
    wBump += dq * (smoothstep(0.75, 1.05, q) * smoothstep(1.9, 1.05, q)) * (0.75 + 0.5 * n2) - dq * smoothstep(0.35, 0.9, q) * smoothstep(1.05, 0.9, q) * 0.9;   // aufgeworfener Rand, Trichter ins Loch
  }
}
if (wHole > 1.2) discard;
// Blut dunkelt den Untergrund ab (auf dunklem Stoff fast schwarz-braun, auf hellem dunkelrot); frisch etwas röter, auf Haut am rötesten
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.30, 0.34), wBruise * 0.75);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.34, wSoot * 0.8);
vec3 wTint = mix(mix(vec3(0.20, 0.022, 0.018), vec3(0.30, 0.034, 0.026), 1.0 - wAbs), vec3(0.055, 0.004, 0.0035), wSatt * (0.55 + 0.45 * wAbs));   // dünner Rand rotbraun, durchtränkte Mitte fast schwarzrot
vec3 wDark = diffuseColor.rgb * wTint + mix(vec3(0.020, 0.0014, 0.0012), vec3(0.046, 0.0032, 0.0026), 1.0 - wAbs);
diffuseColor.rgb = mix(diffuseColor.rgb, wDark * (1.0 - 0.25 * wEdge), min(1.0, wBlood * 0.95));
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.03, wFray * (1.0 - wBlood * 0.6));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.009, 0.007) * (0.55 + 0.9 * wNz(vWP * 420.0)), wFlesh * 0.85);   // Gewebe im Lochrand: dunkel, nicht leuchtend rot
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.010, 0.001, 0.001), min(wHole, 1.0));
`;
// Stoffe mit der Faltenkarte (camo.js clothNormal: RG Neigung, B Tal bis Rücken): Falten, Gewebe aus der Nähe, Schmutz nach dem Ort am Körper (vWP = Bindehaltung), Flaum im Streiflicht.
// Ausrüstung (wGear) mit hoher Rauheit ist Nylon, mit niedriger Kunststoff oder Metall und bleibt glatt
const FALTEN_FARBE = `
vec2 stUv = vNormalMapUv; vec3 stK = texture2D(normalMap, stUv).rgb, stW = texture2D(tWebe, stUv * 15.0).rgb; float stG = texture2D(normalMap, stUv * 0.31 + 0.17, 2.5).b, stD = texture2D(normalMap, vWP.xy * vec2(1.7, 1.3) + vWP.z * 1.1, 1.5).b, stS = 1.0;
#ifdef USE_COLOR_ALPHA
 stS = smoothstep(0.66, 0.84, vColor.a);
#endif
{ float zug = mix(0.6, 1.15, smoothstep(0.42, 0.58, stG)) * stS, tal = (stK.b - 0.5) * zug; vec3 c = diffuseColor.rgb;
  c *= 1.0 + (tal < 0.0 ? tal * 1.15 : tal * 0.45); c *= 1.0 + (stW.b - 0.42) * 0.55 * stS;
  c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))) * 1.12, clamp(tal * 0.9, 0.0, 0.35));                 // Faltenrücken abgewetzt und ausgeblichen
  float bein = smoothstep(-0.42, -0.95, vWP.y), knie = exp(-pow((vWP.y + 0.46) / 0.075, 2.0)) * smoothstep(0.03, -0.05, vWP.z), dreck = clamp((bein * 0.85 + knie * 0.75) * smoothstep(0.30, 0.62, stD + 0.18 * bein) + 0.22 * smoothstep(0.52, 0.72, stD), 0.0, 1.0);
  c = mix(c, vec3(0.185, 0.150, 0.108) * (0.55 + 0.9 * stK.b), dreck * (wGear > 0.5 ? 0.42 : 0.55)); diffuseColor.rgb = c; }
`, FALTEN_NORMALE = `
 { vec2 q = (stK.xy * 2.0 - 1.0) * normalScale * mix(0.6, 1.15, smoothstep(0.42, 0.58, stG)) + (stW.xy * 2.0 - 1.0) * 0.42; normal = normalize(tbn * vec3(q, sqrt(max(0.04, 1.0 - dot(q, q)))));
   float stF = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); stF *= stF; diffuseColor.rgb *= 1.0 + 0.55 * stF * stF * stS; }
`;
/** Material um die Wunddarstellung erweitern (U = eigene Wunddaten; ohne: keine Wunden). kind = Untergrund: cloth, helm, gear, skin.
 *  Alle so erweiterten Materialien teilen sich ein Programm. */
const KIND = { cloth: [1, 0], helm: [0.6, 1], gear: [0.3, 1], skin: [0.15, 0] };
/** eigene Shaderteile eines Materials, unter dem Namen mat.userData.plus (übersteht clone()): uniforms(), kopf, map, rau, normale, ende (siehe ausruestung.js) */
export const PLUS = {};
export function woundify(mat, U = ZERO, kind = null) {
  mat._w = U;
  if (kind) mat.userData.wk = kind;
  const [abs, gear] = KIND[mat.userData.wk] || KIND.cloth, falten = !!mat.normalMap && mat.normalMap === clothNormal(), plus = PLUS[mat.userData.plus];
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat._w); sh.uniforms.wAbs = { value: abs }; sh.uniforms.wGear = { value: gear }; if (falten) sh.uniforms.tWebe = { value: gewebe() }; if (plus) Object.assign(sh.uniforms, plus.uniforms());
    sh.vertexShader = 'uniform mat4 wInv; varying vec3 vWP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n #ifdef USE_SKINNING\n vWP = position;\n#else\n vWP = (wInv * modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
    sh.fragmentShader = 'uniform float wAbs; uniform float wGear;\n' + (falten ? 'uniform sampler2D tWebe;\n' : '') + (plus ? plus.kopf : '') + PARS + (plus ? sh.fragmentShader.replace('#include <map_fragment>', () => plus.map).replace('#include <aomap_fragment>', () => '#include <aomap_fragment>\n' + plus.ende) : sh.fragmentShader).replace('#include <color_fragment>', '#include <color_fragment>\n' + (falten ? FALTEN_FARBE : '') + BODY)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n#ifdef USE_COLOR_ALPHA\n roughnessFactor = vColor.a;\n#endif\n' + (plus ? plus.rau : '') + ' roughnessFactor = mix(roughnessFactor, mix(0.42, 0.26, 1.0 - wAbs), max(wBlood * 0.85, wFlesh));')   // nasses Blut glänzt, auf Nylon und Haut stärker
      .replace('#include <normal_fragment_maps>', (falten ? FALTEN_NORMALE : plus ? plus.normale : '#include <normal_fragment_maps>') + '\n#ifdef USE_COLOR_ALPHA\n normal = normalize(mix(nonPerturbedNormal, normal, smoothstep(0.66, 0.84, vColor.a)));\n#endif\n vec3 wV1 = dFdx(vViewPosition), wV2 = dFdy(vViewPosition); vec2 wB = vec2(dot(wBump, dFdx(vWP)), dot(wBump, dFdy(vWP)));\n if (dot(wBump, wBump) > 1e-6) { vec3 wR1 = cross(wV2, normal), wR2 = cross(normal, wV1); float wDt = dot(wV1, wR1); normal = normalize(normal + (wR1 * wB.x + wR2 * wB.y) / (abs(wDt) > 1e-12 ? wDt : 1e-12) * 0.85); }');   // Lochrand steht auf: Neigung aus der Bindehaltung über die Ableitungen in die Ansicht übertragen
  };
  mat.customProgramCacheKey = () => 'wound8' + falten + (mat.userData.plus || '');
  return mat;
}

// ---------------------------------------------------------------- Geometrie: Wundhöhle, aufgerissener Rand, Stumpf
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
function vcol(g, fn) { const p = g.attributes.position, c = new Float32Array(p.count * 3), v = V(); for (let i = 0; i < p.count; i++) { const k = fn(v.fromBufferAttribute(p, i)); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2]; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
const nz3 = (x, y, z) => Math.sin(x * 1.9 + y * 2.7) * Math.sin(y * 2.3 - z * 1.7 + 1.3) * Math.sin(z * 2.9 + x * 1.3 + 0.7);
/** Höhle: Halbkugel, Öffnung nach +Z, unregelmäßig; innen Gewebe, zur Tiefe dunkel */
const CAVITY = (() => {
  const g = new THREE.SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5); g.rotateX(-Math.PI / 2);   // Rand genau in der Öffnungsebene (ragte früher heraus)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.2 * nz3(x * 2, y * 2, z * 2) + 0.16 * nz3(x * 4.5 + 2, y * 4.5, z * 4.5) + 0.1 * nz3(x * 9, y * 9 + 3, z * 9); p.setXYZ(i, x * k, y * k, z * k); }
  g.computeVertexNormals();
  return vcol(g, (v) => { const t = Math.max(0, Math.min(1, 1 + v.z)), n = 0.5 + 0.6 * nz3(v.x * 7, v.y * 7, v.z * 7) + 0.5 * nz3(v.x * 19, v.y * 19, v.z * 11), k = 0.02 + t * t * 0.15 * (0.5 + n) * (1 - 0.8 * Math.max(0, Math.min(1, (t - 0.8) / 0.2))); return [k, k * 0.055, k * 0.05]; });   // Wände rot, Rand blutgetränkt dunkel
})();
/** schmaler, unregelmäßig eingerissener Rand (liegt flach an, nur wenige Fetzen stehen ab) */
const RIM = (() => {
  const pos = [], idx = [], n = 60, R = (a, f, s) => 0.5 + 0.5 * Math.sin(a * f + s) * Math.sin(a * (f * 0.5 | 0) + s * 2.1);
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), h = R(a, 7, 1) * 0.6 + R(a, 17, 4) * 0.4, fl = Math.max(0, R(a, 5, 2.2) - 0.62) * 1.5, r0 = 0.74 + h * 0.12, r1 = 0.92 + h * 0.14, r2 = 1.02 + h * 0.2 + fl * 0.2; pos.push(c * r0, s * r0, -0.16, c * r1, s * r1, 0.025 + fl * 0.08, c * r2, s * r2, 0.0 + fl * 0.1); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k, b = a + 1, c = a + 3, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return vcol(g, (v) => { const r = Math.hypot(v.x, v.y), n = 0.5 + 0.5 * nz3(v.x * 9, v.y * 9, 1), k = r < 0.95 ? 0.03 * (0.6 + n) : 0.013 * (0.6 + n); return [k, k * 0.075, k * 0.06]; });   // dunkel wie blutgetränkter Stoff
})();
/** runder Stumpf für Körper ohne Anzug (Einheitskreis, Fläche nach -Y) */
export const STUMP = (() => {
  const E = [], NB = 40, k = 0.06; for (let i = 0; i < NB; i++) { const a = i / NB * Math.PI * 2; E.push([Math.cos(a), 0, Math.sin(a)]); }
  const F = wundflaeche(E, [0, 0, 0], [0, -1, 0], [1, 0, 0], [0, 0, 1], k, { fetzen: false, maßstab: 1 / k }), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(F.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(F.col, 3)); g.setIndex(F.idx); g.computeVertexNormals(); return g;
})();
/** Blut und Gewebe sind dunkel und nass: nur schwache Spiegelung des Himmels, sonst wirken sie grau wie Metall */
export const feucht = (m, k = 0.3) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n reflectedLight.indirectSpecular *= ${k.toFixed(2)}; reflectedLight.directSpecular *= 0.6;`); }; m.customProgramCacheKey = () => 'feucht' + k; return m; };
export const GORE = feucht(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, side: THREE.DoubleSide }));
const GORE_IN = feucht(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.BackSide }));
// eingerissener Rand: matter als Gewebe im Inneren (spiegelte sonst den Himmel rosa wider)
const GORE_RIM = feucht(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), 0.2);

// ---------------------------------------------------------------- Wunden eines Körpers
const _ray = new THREE.Raycaster(), _m = new THREE.Matrix4(), _a = V(), _b = V(), _q = new THREE.Quaternion(), Z = V(0, 0, 1);
class Frame {
  constructor(name, obj) { this.name = name; this.obj = obj; this.list = []; this.extras = []; this.B = bindung(name, 40); this.b = NR[name] ?? 0; }
}
const DREH = { R: null, t: [0, 0, 0] };
const _dn = V();
export class WoundBody {
  constructor() { this.frames = new Map(); this.active = false; this.t = 0; this.U = null; this.extras = []; }   // extras = Höhlen und Ränder aller Baugruppen, werden vom Skelett auf der verformten Haut mitgeführt (batchbody.js)
  frame(name, obj) { let f = this.frames.get(name); if (!f) { f = new Frame(name, obj); this.frames.set(name, f); } else f.obj = obj; return f; }
  clear() { for (const f of this.frames.values()) { for (const e of f.extras) e.removeFromParent(); f.extras.length = 0; f.list.length = 0; } this.extras.length = 0; this.active = false; this.t = 0; if (this.U) { this.U = null; if (this.onClear) this.onClear(); } }
  /** eigene Wunddaten anlegen: ab jetzt trägt die Figur Kopien ihrer Stoffe (gleiches Shader-Programm) */
  binden() { if (this.U) return; this.U = mkU(); if (this.onBind) this.onBind(this.U); }

  /** Sichtbare Oberfläche entlang der Schussbahn: Eintritt und Austritt (Weltkoordinaten) – oder null, wenn der Strahl die Baugruppe verfehlt */
  trace(objs, point, dir, strict = false) {
    const meshes = []; for (const o of objs) { o.updateWorldMatrix(true, false); for (const m of o.children) if (m.isMesh && m.material._w) { m.updateWorldMatrix(false, false); meshes.push(m); } }
    if (!meshes.length) return null;
    const cast = (o, d) => { _ray.set(o, d); _ray.near = 0; _ray.far = 1.1; const h = _ray.intersectObjects(meshes, false); return h.length ? h[0] : null; };
    let h = cast(_a.copy(point).addScaledVector(dir, -0.4), dir);
    let off = null;
    if (!h && strict) return null;
    if (!h) {   // Trefferzone ist etwas größer als der Körper: Bahn zur Mitte der Baugruppe hin versetzen
      const c = new THREE.Box3(); for (const m of meshes) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); c.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); }
      const mid = c.getCenter(V()); off = mid.sub(point); off.addScaledVector(dir, -off.dot(dir));
      for (const k of [0.35, 0.7, 0.95]) { h = cast(_a.copy(point).addScaledVector(off, k).addScaledVector(dir, -0.4), dir); if (h) { off = off.clone().multiplyScalar(k); break; } }
      if (!h) return null;
    }
    const o = point.clone(); if (off) o.add(off);
    const x = cast(_a.copy(o).addScaledVector(dir, 0.7), _b.copy(dir).negate());
    return { entry: h.point.clone(), inObj: h.object.parent, inKind: h.object.material.userData.wk, exit: x ? x.point.clone() : null, outObj: x ? x.object.parent : null, outKind: x ? x.object.material.userData.wk : null };
  }

  /** Wunde eintragen. world = Weltposition, o: {r, soak, run, open, depth, dir (Richtung aus dem Körper heraus, Welt), ring} */
  add(frame, world, o) {
    const f = frame; if (!f) return;
    this.binden(); f.obj.updateWorldMatrix(true, false); _m.copy(f.obj.matrixWorld).invert();
    const pos = world.clone().applyMatrix4(_m), down = V(0, -1, 0).transformDirection(_m);
    const w = { pos, down, r: o.r || 0, soak: o.soak || 0.04, run: o.run || 0, open: !!o.open, exit: !!o.exit, ring: o.ring || 1.7, seed: o.seed ?? Math.random() * 40, t: o.t || 0, rate: o.rate || 5 };
    let n = 0, kl = null, ki = 0; for (const q of this.frames.values()) for (let i = 0; i < q.list.length; i++) { n++; const e = q.list[i]; if (!kl || e.r * 3 + e.soak < kl.list[ki].r * 3 + kl.list[ki].soak) { kl = q; ki = i; } }
    if (n >= MAXW) kl.list.splice(ki, 1);   // die unscheinbarste Wunde weicht
    f.list.push(w); this.active = true; this._fill();   // sofort sichtbar: schon das nächste gezeichnete Bild zeigt Loch und ersten Blutfleck
    if (o.open && o.dir && !o.gear) {   // (in Weste/Rucksack kein Fleisch, nur das Loch im Stoff)
      const out = o.dir.clone().transformDirection(_m); _q.setFromUnitVectors(Z, out);
      const c = new THREE.Mesh(CAVITY, GORE_IN); c.position.copy(pos).addScaledVector(out, -o.r * 0.3); c.quaternion.copy(_q); c.scale.set(o.r * 1.32, o.r * 1.32, o.depth || o.r * 1.5); this._extra(f, c);   // etwas versenkt: an gewölbten Gliedern steht der Rand nicht vor
      const rim = new THREE.Mesh(RIM, GORE_RIM); rim.position.copy(pos); rim.quaternion.copy(_q); rim.scale.set(o.r * 1.02, o.r * 1.02, o.r); rim.rotateZ(w.seed); this._extra(f, rim);
    }
    return w;
  }
  /** Baugruppen samt ihren Wunden herauslösen (abgerissenes Glied, Helm): sie bekommen einen eigenen Wundkörper */
  loesen(namen) {
    const B = new WoundBody(); for (const n of namen) { const f = this.frames.get(n); if (!f) continue; this.frames.delete(n); B.frames.set(n, f); if (f.list.length) B.active = true; for (const o of f.extras) { const i = this.extras.findIndex((e) => e.o === o); if (i >= 0) B.extras.push(...this.extras.splice(i, 1)); } }
    this._fill(); return B;
  }
  /** zeigt die Wunden auf den Netzen bb (batchbody.js) */
  zeigen(bb) { this.onBind = (U) => bb.wunden(U); this.onClear = () => bb.wunden(null); if (this.active) { this.binden(); this._fill(); } }
  /** Höhle oder Rand an eine Baugruppe hängen; Lage in der Bindehaltung und Knochengewichte merken */
  _extra(f, o) {
    f.obj.add(o); f.extras.push(o); o.updateMatrix(); o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; f.obj.updateWorldMatrix(true, false); o.matrixWorld.multiplyMatrices(f.obj.matrixWorld, o.matrix);
    const { R, t } = f.B, p = hin(f.B, o.position.x, o.position.y, o.position.z), I = [f.b, 0, 0], W = [255, 0, 0]; if (BIND[f.name] && f.name !== 'helmet') gewichte(f.name, p[0], p[1], p[2], I, W, 0);
    this.extras.push({ o, b: f.b, I, W, M: new THREE.Matrix4().set(R[0], R[1], R[2], t[0], R[3], R[4], R[5], t[1], R[6], R[7], R[8], t[2], 0, 0, 0, 1).multiply(o.matrix) });
  }
  /** Wunden (z. B. vom lebenden Soldaten) an gleichnamige Baugruppen eines anderen Körpers übergeben */
  copyTo(other) {
    for (const f of this.frames.values()) { const g = other.frames.get(f.name); if (!f.list.length || !g) continue; other.binden(); other.active = true; for (const w of f.list) g.list.push({ ...w, pos: w.pos.clone(), down: w.down.clone() }); for (const e of f.extras) { const c = e.clone(); c.position.copy(e.position); other._extra(g, c); } }
    if (other.active) other._fill();
  }
  _fill() {
    const U = this.U; if (!U) return; let i = 0;
    for (const f of this.frames.values()) for (const w of f.list) {
      if (i >= MAXW) break; DREH.R = f.B.R; const k = 0.36 + 0.2 * (1 - Math.exp(-w.t / 0.12)) + 0.44 * (1 - Math.exp(-w.t / w.rate)), p = hin(f.B, w.pos.x, w.pos.y, w.pos.z), d = dreh(DREH, w.down.x, w.down.y, w.down.z);   // im Moment des Treffers steht der erste Fleck, dann zieht das Blut langsam weiter
      U.wPos.value[i].set(p[0], p[1], p[2], w.r); U.wDat.value[i].set(Math.max(w.r * 1.6, w.soak * k), (w.open ? 1 : 0) + (w.exit ? 2 : 0), w.seed, Math.min(w.run, 0.008 + (w.rt ?? w.t) * 0.06)); U.wDir.value[i++].set(d[0], d[1], d[2], w.ring);
    }
    U.wN.value = i;
  }
  /** pro Bild: Flecken wachsen, Rinnsale laufen; Lage der Baugruppen an den Shader geben */
  update(dt, moving = true) {
    if (!this.active || !this.U) return; this.t += dt; let grow = false;
    for (const f of this.frames.values()) {
      if (!f.list.length) continue;
      // Schwerkraft: Rinnsale laufen immer nach unten. Kippt die Baugruppe (Sturz, Ragdoll) deutlich, beginnt ein neues Rinnsal in der neuen Richtung
      if (moving) { f.obj.updateWorldMatrix(true, false); _dn.set(0, -1, 0).transformDirection(_m.copy(f.obj.matrixWorld).invert()); for (const w of f.list) if (w.run > 0 && w.down.dot(_dn) < 0.8) { w.down.copy(_dn); w.rt = 0; grow = true; } }
      for (const w of f.list) { if (w.t < 30) { w.t += dt; grow = true; } if (w.rt !== undefined && w.rt < 30) { w.rt += dt; grow = true; } }   // Flecken breiten sich über eine halbe Minute aus
    }
    if (grow) this._fill();
  }
}
