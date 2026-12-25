import * as THREE from 'three';
import { G } from '../core/context.js';

/** Innenlicht: Karten in Gebäuden (map.innen) bekommen ihr Licht nicht von Sonne und Himmel, sondern aus einem vorberechneten Lichtraum.
 *  Ein Raster von Messpunkten (etwa alle 0,7 m) hält fest, wie viel Licht aus welcher Richtung ankommt – Deckenlampen, beleuchtete Wände und Böden,
 *  mehrfach zurückgeworfen. Berechnet wird es einmal mit tools/lichtbacken.js (die Grafikkarte fotografiert an jedem Punkt den Raum in alle Richtungen)
 *  und liegt in assets/licht/<karte>.bin. Im Spiel kostet es je Bildpunkt drei Zugriffe auf eine kleine 3D-Textur; Figuren, Waffen und bewegte
 *  Dinge werden genauso beleuchtet wie die Wände.
 *  Schalter ist eine LightProbe in der Szene: nur dann wird der Code unten übersetzt, ihre neun Farbwerte tragen die Lage des Rasters.
 *  Das Richtungslicht (die „Sonne“) leuchtet innen nicht, es liefert nur den weichen Schatten unter Gegenständen und Figuren. */
const S = THREE.ShaderChunk, tausch = (k, a, b, wo) => { const i = wo === 'letztes' ? S[k].lastIndexOf(a) : S[k].indexOf(a); if (i < 0) { console.warn('lichtraum: Stelle nicht gefunden', k); return; } S[k] = S[k].slice(0, i) + b + S[k].slice(i + a.length); };
{
  const RE = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  tausch('lights_fragment_begin', RE, `#ifdef USE_LIGHT_PROBES
    lvSchatten = min( lvSchatten, directLight.color.g / max( directionalLight.color.g, 1e-4 ) );
    if ( lightProbe[ 8 ].y > 0.5 ) { ${RE} }   // Haus mit Fenstern (map.innen.sonne): echte Sonnenflecken
    #else
    ${RE}
    #endif`, 'letztes');
  tausch('lights_fragment_begin', 'IncidentLight directLight;', 'IncidentLight directLight; float lvSchatten = 1.0;');
  tausch('lights_fragment_begin', 'irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );', '');
  S.lights_pars_begin += `
#ifdef USE_LIGHT_PROBES
uniform highp sampler3D lvTex;
/** mittleres Licht (rgb) und Hauptrichtung (xyz) am Ort p */
void lvLies( vec3 p, out vec3 A, out vec3 D ) {
  if ( p.z < lightProbe[ 7 ].x ) p.z = lightProbe[ 7 ].x - mod( lightProbe[ 7 ].x - p.z, lightProbe[ 7 ].y );   // langer Tunnel: das Licht wiederholt sich mit den Lampen
  vec3 u = clamp( ( p - lightProbe[ 5 ] ) * lightProbe[ 6 ], 0.0, 1.0 ), n = vec3( textureSize( lvTex, 0 ) ); float w = n.x * 0.5;
  vec3 t = ( u * ( vec3( w, n.yz ) - 1.0 ) + 0.5 ) / n; A = texture( lvTex, t ).rgb; t.x += 0.5; D = texture( lvTex, t ).xyz;
  vec3 q = max( lightProbe[ 5 ] - p, p - lightProbe[ 5 ] - 1.0 / lightProbe[ 6 ] ); float dr = lightProbe[ 8 ].z > 0.0 ? smoothstep( 1.5, 6.0, max( q.x, max( q.y, q.z ) ) ) : 0.0;   // draußen: Himmelslicht
  A = mix( A, vec3( 0.86, 0.98, 1.16 ) * lightProbe[ 8 ].z, dr ); D = mix( D, vec3( 0.0, 0.42, 0.0 ), dr );
}
#endif`;
  S.lights_fragment_maps += `
#if defined( USE_LIGHT_PROBES ) && defined( RE_IndirectDiffuse )
{
  mat3 lvV = mat3( viewMatrix ); vec3 lvP = cameraPosition + geometryPosition * lvV, lvN = geometryNormal * lvV, lvA, lvD;
  if ( lightProbe[ 4 ].x > 0.5 ) { mat3 M = mat3( lightProbe[ 1 ], lightProbe[ 2 ], lightProbe[ 3 ] ); lvP = lightProbe[ 0 ] + M * lvP; lvN = M * lvN; }   // Ego-Waffe: eigene Szene, Licht am Ort der Kamera
  lvLies( lvP + lvN * lightProbe[ 8 ].x, lvA, lvD );
  vec3 lvE = lvA * max( 1.0 + 2.0 * dot( lvD, lvN ), 0.12 );
  lvE *= mix( 1.0, lvSchatten, lightProbe[ 4 ].z * smoothstep( 0.0, 0.8, lvN.y ) );
  irradiance = vec3( 0.0 ); iblIrradiance = PI * lvE;
  #if defined( RE_IndirectSpecular )
  radiance *= min( dot( lvA, vec3( 0.2126, 0.7152, 0.0722 ) ) / lightProbe[ 4 ].y, 2.5 ) * mix( 1.0, lvSchatten, 0.4 * lightProbe[ 4 ].z );
  #endif
}
#endif`;
}
const neutral = () => { const t = new THREE.Data3DTexture(new Uint16Array(2 * 4 * 4).fill(THREE.DataUtils.toHalfFloat(0)), 4, 2, 1); return ein(t); };
function ein(t) { t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; t.isTexture = false; return t; }   // isTexture aus: Three.js würde die Textur sonst für jedes Material kopieren
const halter = { value: null };
// Alle Materialien teilen sich dieselbe Textur: ein Stellvertreter, dessen Inhalt je Karte wechselt
const TEX = neutral();
halter.value = TEX;
for (const k of ['standard', 'physical', 'phong', 'lambert', 'toon']) if (THREE.ShaderLib[k]) THREE.ShaderLib[k].uniforms.lvTex = { value: TEX };

const DATEN = new Map();
/** Lichtraum einer Karte laden (vor dem Bau der Karte); fehlt die Datei, gilt gleichmäßiges Licht */
export function lichtLaden(id) {
  if (!DATEN.has(id)) DATEN.set(id, fetch(`assets/licht/${id}.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => {
    if (!b) return null; const k = new Float32Array(b, 0, 16), n = [k[0], k[1], k[2]]; return { n, min: [k[3], k[4], k[5]], schritt: [k[6], k[7], k[8]], falte: [k[9], k[10]], mittel: k[11], d: new Uint16Array(b, 64) };
  }).catch(() => null));
  return DATEN.get(id);
}
/** Rasterdaten in die gemeinsame Textur schreiben. L = { n, min, schritt, falte: [z, Länge], mittel, d: Halbzahlen 6 je Punkt (rgb, xyz) } */
export function lichtSetzen(L) {
  const [nx, ny, nz] = L.n, d = new Uint16Array(nx * 2 * ny * nz * 4), eins = THREE.DataUtils.toHalfFloat(1);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = ((z * ny + y) * nx + x) * 6, o = ((z * ny + y) * nx * 2 + x) * 4; for (let k = 0; k < 3; k++) { d[o + k] = L.d[i + k]; d[o + nx * 4 + k] = L.d[i + 3 + k]; } d[o + 3] = d[o + nx * 4 + 3] = eins; }
  TEX.dispose(); TEX.image = { data: d, width: nx * 2, height: ny, depth: nz }; TEX.needsUpdate = true; aktiv = L;
}
let aktiv = null;
let sonne = 0;   // map.innen.sonne: Helligkeit des Himmels vor den Fenstern (0 = Haus ohne Fenster)
const sonde = (fest) => { const p = new THREE.LightProbe(), c = p.sh.coefficients, L = aktiv, s = L.schritt, g = [0, 1, 2].map((k) => Math.max(1e-3, (L.n[k] - 1) * s[k]));
  c[4].set(fest ? 1 : 0, Math.max(1e-3, L.mittel), fest || sonne ? 0 : 0.6); c[5].set(...L.min); c[6].set(1 / g[0], 1 / g[1], 1 / g[2]); c[7].set(L.falte[1] ? L.falte[0] : -1e6, L.falte[1] || 1, 0); c[8].set(0.3 * Math.min(...s), sonne && !fest ? 1 : 0, sonne); return p; };
let welt = null, ego = null;
/** beim Kartenstart: Lichtraum einschalten (map.innen) */
export async function lichtAn(scene, map, L) {
  welt = ego = null; if (!map.innen) return; sonne = map.innen.sonne || 0;
  lichtSetzen(L || { n: [2, 2, 2], min: [-1e3, -1e3, -1e3], schritt: [2e3, 2e3, 2e3], falte: [0, 0], mittel: 0.5, d: new Uint16Array(48).map((_, i) => (i % 6 < 3 ? THREE.DataUtils.toHalfFloat(0.5) : i % 6 === 4 ? THREE.DataUtils.toHalfFloat(0.25) : 0)) });
  scene.add(welt = sonde(false));
}
/** nach Änderungen am Raster (Berechnung) die Lage neu eintragen */
export function lichtNeu(scene, L) { lichtSetzen(L); if (welt) scene.remove(welt); scene.add(welt = sonde(false)); }
/** Spiegelbild des Raumes (für glänzende Flächen) vom Punkt auge aus aufnehmen */
export function raumSpiegel(renderer, scene, atmo, auge) {
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }), cam = new THREE.CubeCamera(0.05, 400, rt), pm = new THREE.PMREMGenerator(renderer), alt = renderer.shadowMap.autoUpdate;
  scene.environment = null; cam.position.set(...auge); renderer.shadowMap.autoUpdate = true; if (G.req) for (let i = 0; i < 6; i++) G.req.update(cam.position, 75); cam.update(renderer, scene); renderer.shadowMap.autoUpdate = alt;
  const t = pm.fromCubemap(rt.texture).texture; pm.dispose(); rt.dispose(); if (atmo.envMap) atmo.envMap.dispose(); atmo.envMap = t; scene.environment = t; scene.environmentIntensity = 1;
}
const _m = new THREE.Matrix4();
/** Ego-Ansicht: Licht am Ort der Kamera, in Blickrichtung gedreht */
export function lichtEgo(scene, cam) {
  if (!G.map?.innen) { if (ego) { ego.removeFromParent(); ego = null; } return false; }
  if (!ego || ego.parent !== scene) { if (ego) ego.removeFromParent(); scene.add(ego = sonde(true)); }
  const c = ego.sh.coefficients, e = _m.makeRotationFromQuaternion(cam.quaternion).elements; c[0].copy(cam.position); c[1].set(e[0], e[1], e[2]); c[2].set(e[4], e[5], e[6]); c[3].set(e[8], e[9], e[10]); return true;
}
