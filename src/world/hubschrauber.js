import * as THREE from 'three';
import { G } from '../core/context.js';
import { WF, bauen } from './modelle.js';
import { SURF as S } from './surface.js';

// Transporthubschrauber (Form: tools/formen/welt/hubschrauber.mjs). Nase bei −z, Boden y = 0, Türen links und rechts offen. Drehende Rotoren als
// verwischte Scheiben mit schwach sichtbaren Blättern (einzelne Blätter würden bei 60 Bildern je Sekunde stroboskopisch springen).
export const NABE = [0, 3.36, 0.2], HECK = [0.22, 3.92, 9.65], BODEN = 0.70, TUER = { x: 1.12, z0: -0.72, z1: 1.04, y1: 2.14 };
const RAU = { [S.paint]: [0.62, 0.12], [S.steel]: [0.42, 0.75], [S.cloth]: [0.93, 0], [-1]: [0.82, 0], [S.plastic]: [0.08, 0.55] };
/** Farbteile: [Teil, Farbe, Oberfläche, {m, nah}] */
const TEILE = (lack) => { const H = 'hubschrauber', m = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  return [[H, 'zelle', lack, S.paint, { w: 0.18 }], [H, 'tuer', lack, S.paint, { w: 0.3 }], [H, 'fugen', 0x14150f, -1, {}], [H, 'dichtung', 0x0e0f0d, -1, {}], [H, 'scheiben', 0x0b1013, S.plastic, { w: 0 }], [H, 'tuerglas', 0x0b1013, S.plastic, { w: 0 }],
    [H, 'boden', 0x3a3c36, S.paint, { w: 0.9 }], [H, 'himmel', 0x555a48, S.cloth, {}], [H, 'cockpit', 0x17181a, -1, {}], [H, 'sitztuch', 0x5a4a34, S.cloth, {}], [H, 'sitzrahmen', 0x8a8c88, S.steel, {}], [H, 'reifen', 0x131314, -1, { w: 0.5 }],
    [H, 'fahrwerk', 0x33382a, S.paint, { w: 0.5 }], [H, 'abgas', 0x4a3a2f, S.steel, { w: 0.6 }], [H, 'schwarz', 0x030303, -1, { w: 0 }], [H, 'anbau', 0x1c1e18, S.paint, {}], [H, 'kopf', 0x2c2e28, S.steel, { m: m(...NABE), w: 0.5 }], [H, 'heckkopf', 0x2c2e28, S.steel, { m: m(HECK[0] - 0.2, HECK[1], HECK[2]), w: 0.5 }]]; };
let MAT = null;
/** Lack, Metall, Stoff in einem Stoff; Schmutz und feine Unebenheiten liegen im Modellraum (die Zelle bewegt sich) */
function stoff() {
  if (MAT) return MAT; const m = MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  const R = Object.entries(RAU).map(([k, v]) => `if (abs(surf - ${(+k).toFixed(1)}) < 0.5) vRM = vec2(${v.map((q) => q.toFixed(3)).join(', ')});`).join(' ');
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float surf; varying vec2 vRM; varying vec3 vOrt; varying vec3 vON;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvRM = vec2(0.8, 0.0); ${R} vOrt = position; vON = normal;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vRM; varying vec3 vOrt; varying vec3 vON;
float h31(vec3 p) { p = fract(p * 0.3183 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ns(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float grob = ns(vOrt * 1.3) * 0.6 + ns(vOrt * 5.1) * 0.4, fein = ns(vOrt * vec3(26.0, 9.0, 26.0)), lack = step(0.05, vRM.y) * step(vRM.y, 0.3);
{ float lauf = smoothstep(0.55, 0.9, ns(vec3(vOrt.x * 2.0, vOrt.y * 0.5, vOrt.z * 9.0))) * lack; diffuseColor.rgb *= 0.80 + 0.36 * grob; diffuseColor.rgb *= 1.0 - 0.22 * lauf * (1.0 - abs(vON.y));
  float russ = lack * smoothstep(2.0, 3.2, vOrt.z) * (1.0 - smoothstep(4.0, 9.0, vOrt.z)) * smoothstep(1.9, 2.5, vOrt.y); diffuseColor.rgb *= 1.0 - 0.55 * russ * (0.5 + 0.5 * grob);
  float n = abs(fract(vOrt.z * 11.0) - 0.5), q = abs(fract((vOrt.z - 0.06) / 0.52) - 0.5); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 zu = vec3(0.0, 1.5, 0.1) - vOrt; float innen = step(abs(vOrt.x), 1.12) * step(0.69, vOrt.y) * step(vOrt.y, 2.42) * step(-3.3, vOrt.z) * step(vOrt.z, 1.78) * smoothstep(-0.1, 0.5, dot(normalize(zu), vON)); totalEmissiveRadiance += diffuseColor.rgb * innen * vec3(0.62, 0.66, 0.70) * (0.55 + 0.45 * smoothstep(1.6, 0.0, abs(vOrt.z))); }   // Licht, das durch die offenen Türen hereinfällt und in der Kabine hin und her geworfen wird`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vRM.x + (vRM.x > 0.2 ? (fein - 0.5) * 0.16 + (grob - 0.5) * 0.2 : 0.0), 0.04, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;');
  };
  return m;
}
/** Rotorscheibe: verwischte Blätter; n Blätter, R Radius, innen r0 */
function scheibe(R, r0, n, farbe) {
  const g = new THREE.RingGeometry(r0, R, 72, 5); g.rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uW: { value: 0 }, uC: { value: new THREE.Color(farbe) }, uA: { value: 1 }, fogDensity: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP; uniform float uW, uA; uniform vec3 uC; void main() { float r = length(vP.xz), a = atan(vP.z, vP.x), t = fract((a + uW) / 6.28318 * ${n}.0);
      float wisch = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.04, 0.42, t)); float bel = ${(n * 0.53 / 6.28).toFixed(3)} * ${(R / 8).toFixed(3)} / max(r, 0.6) * 1.15; float al = clamp(bel * (0.75 + 1.5 * wisch), 0.0, 0.5) * smoothstep(${R.toFixed(2)}, ${(R * 0.985).toFixed(2)}, r) * smoothstep(${r0.toFixed(2)}, ${(r0 * 1.25).toFixed(2)}, r);
      float spitze = smoothstep(${(R * 0.965).toFixed(2)}, ${(R * 0.975).toFixed(2)}, r); gl_FragColor = vec4(mix(uC, vec3(0.42, 0.34, 0.08), spitze * 0.6), al * uA); }` });
  const o = new THREE.Mesh(g, m); o.userData.noAO = true; o.renderOrder = 3; return o;
}
/** Hubschrauber bauen: { root, update(dt) }; fern = grobe Form */
export function baueHubschrauber(fern = false, lack = 0x3b4230) {
  const root = new THREE.Group(), z = new THREE.Mesh(bauen('hubschrauber' + lack, TEILE(lack), fern), stoff()); z.castShadow = z.receiveShadow = !fern; root.add(z);
  const haupt = scheibe(8, 0.55, 4, 0x0c0d0b), heck = scheibe(1.56, 0.12, 4, 0x0c0d0b); haupt.position.set(...NABE); heck.position.set(...HECK); heck.rotation.z = Math.PI / 2; root.add(haupt, heck);
  let w = 0; return { root, zelle: z, haupt, update(dt) { w += dt; haupt.material.uniforms.uW.value = -(w * 5.3) % (Math.PI * 2); heck.material.uniforms.uW.value = (w * 11) % (Math.PI * 2); } };
}
export const hubschrauberDa = () => !!WF.meta && G.scene;
