import * as THREE from 'three';
import { G } from '../core/context.js';
import { Texturwerk, KOPF } from '../core/textur.js';
import { cordura } from '../core/camo.js';
import { woundify, PLUS } from './wounds.js';

// Ausrüstung der Soldaten: Weste, Taschen, Rucksack, Koppel, Helm, Schützer. Hochaufgelöst gebaut (tools/blender/ausruestung.py: gerechneter Stoff, Nähte, Schnallen),
// dann in EINEN gemeinsamen Satz Karten gebacken (tools/blender/backen.py). Alle Teile einer Uniform teilen sich dieses Material.
//  ausr_f  Farbe, dort wo die Uniformfarbe gilt nur ein neutraler Faktor · ausr_n  Normale x | y · ausr_m  Verdeckung | Rauheit mit Kennung „eingefärbt“
const BASIS = new URL('../../assets/figur/', import.meta.url);
const lade = (n) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { console.error('Ausrüstung fehlt:', n); ok(null); }; i.src = new URL(n + '.webp', BASIS); });
const BILDER = await Promise.all(['ausr_f', 'ausr_n', 'ausr_m'].map(lade));
export const DA = BILDER.every(Boolean);

/** Uniformfarbe der Ausrüstung je Muster (camo.js TONES): Ranger-Grün, Coyote, dazu passende Töne für Battle Royale */
export const AUSRFARBE = [0x474a3b, 0x6a5a43, 0x43462f, 0x78674e, 0x46484a, 0x5b5640, 0x26282a, 0x474b34];

let KARTEN = null;
const GEWEBE_JE_KARTE = 60;   // so oft passt eine Kachel Cordura (40 mm) in die Breite der Karte (2,4 m)
/** Karten auf der Grafikkarte zusammensetzen und packen (BC7 Farbe + Kennung, BC5 Normalen, BC5 Verdeckung + Rauheit) */
function karten() {
  if (KARTEN) return KARTEN; const W = new Texturwerk(G.renderer).auf(), [f, n, m] = BILDER.map((b) => W.bild(b, { mips: false })), N = f.w, fertig = (art, frag, werte) => {
    const z = W.leer(N, N, 'RGBA8', 0); W.rechne('ausr' + art + Object.keys(werte).join(), KOPF + `uniform sampler2D uF, uN, uM; layout( location = 0 ) out vec4 aus; void main() { ivec2 p = ivec2( gl_FragCoord.xy ), q = p + ivec2( textureSize( uF, 0 ).x, 0 ); ${frag} }`, z, { uF: f, uN: n, uM: m }); W.mips(z); const S = W.stapel(art, N, N, 1); W.fuelle(S, 0, z); return W.fertig(S, { flach: true, aniso: 8, wickeln: false }); };
  try {
    // der Übersetzer entfernt unbenutzte Textur-Variablen; uF wird überall für die Breite gebraucht
    KARTEN = [fertig('farbe', 'float c = texelFetch( uM, q, 0 ).r; aus = vec4( texelFetch( uF, p, 0 ).rgb, step( 0.5, c ) );', { a: 0 }), fertig('normale', 'aus = vec4( texelFetch( uN, p, 0 ).r, texelFetch( uN, q, 0 ).r, 0.0, 1.0 );', { b: 0 }), fertig('normale', 'float c = texelFetch( uM, q, 0 ).r; aus = vec4( texelFetch( uM, p, 0 ).r, c > 0.5 ? clamp( ( c - 0.58 ) / 0.42, 0.0, 1.0 ) : clamp( c / 0.42, 0.0, 1.0 ), 0.0, 1.0 );', { c: 0 })];
  } finally { W.ende(); W.zu(); }
  return KARTEN;
}

PLUS.ausr = {
  uniforms: () => ({ tAR: { value: karten()[2] }, tWebe: { value: cordura() } }),
  kopf: 'uniform sampler2D tAR, tWebe;\n',
  // Farbe: Faktor mal Uniformfarbe, Gewebe aus der Nähe, Staub und getrockneter Schlamm nach dem Ort am Körper (vWP = Bindehaltung)
  map: `vec4 auF = texture2D( map, vMapUv ); vec2 auR = texture2D( tAR, vMapUv ).rg; float auS = smoothstep( 0.4, 0.8, auF.a ) * smoothstep( 0.68, 0.82, auR.y ); vec3 auW = texture2D( tWebe, vMapUv * ${GEWEBE_JE_KARTE.toFixed(1)} ).rgb;
 { vec3 c = pow( auF.rgb, vec3( 2.2 ) ) * mix( vec3( 1.0 ), diffuse, auF.a ); c *= 1.0 + ( auW.b - 0.5 ) * 0.55 * auS;
   float n = wNz( vWP * 11.0 ) * 0.6 + wNz( vWP * 37.0 ) * 0.4, blei = wNz( vWP * 5.0 + 3.7 ); c *= 0.80 + 0.36 * blei; c = mix( c, vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ) * 1.1, 0.22 * auF.a * blei );   // ungleich ausgeblichen
   float bein = smoothstep( -0.30, -0.95, vWP.y ), knie = exp( - pow( ( vWP.y + 0.48 ) / 0.09, 2.0 ) ), dreck = clamp( ( bein * 0.8 + knie * 0.7 ) * smoothstep( 0.30, 0.66, n + 0.16 * bein ) + 0.30 * smoothstep( 0.55, 0.82, n ), 0.0, 1.0 );
   c = mix( c, vec3( 0.185, 0.152, 0.112 ) * ( 0.65 + 0.5 * n ), dreck * mix( 0.24, 0.42, auS ) ); diffuseColor.rgb = c; diffuseColor.a = 1.0; }`,
  rau: 'roughnessFactor = auR.y;',
  normale: `{ vec2 q = ( texture2D( normalMap, vNormalMapUv ).rg * 2.0 - 1.0 ) * normalScale + ( auW.xy * 2.0 - 1.0 ) * 0.34 * auS; normal = normalize( tbn * vec3( q, sqrt( max( 0.03, 1.0 - dot( q, q ) ) ) ) );
   float stF = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ); stF *= stF; diffuseColor.rgb *= 1.0 + 0.45 * stF * stF * auS; }`,
  ende: 'reflectedLight.indirectDiffuse *= auR.x; reflectedLight.indirectSpecular *= auR.x * auR.x;',
};
const cache = new Map();
/** Material der gebackenen Ausrüstung für eine Uniform */
export function AUSR(look) {
  if (cache.has(look)) return cache.get(look); const K = karten(), m = new THREE.MeshStandardMaterial({ color: AUSRFARBE[look] ?? AUSRFARBE[0], map: K[0], normalMap: K[1], roughness: 1 }); m.userData.plus = 'ausr'; woundify(m, undefined, 'gear'); cache.set(look, m); return m;
}
