import * as THREE from 'three';
import { G } from '../core/context.js';
import { werk, prog } from '../core/textur.js';
import { bild } from '../core/laden.js';
import { cordura } from '../core/camo.js';
import { woundify, PLUS } from './wounds.js';

// Ausrüstung der Soldaten: Weste, Taschen, Rucksack, Koppel, Helm, Schützer. Hochaufgelöst gebaut (tools/blender/ausruestung.py: gerechneter Stoff, Nähte, Schnallen),
// dann in EINEN gemeinsamen Satz Karten gebacken (tools/blender/backen.py). Alle Teile einer Uniform teilen sich dieses Material.
//  ausr_f  Farbe, dort wo die Uniformfarbe gilt nur ein neutraler Faktor · ausr_n  Normale x | y · ausr_m  Verdeckung | Rauheit mit Kennung „eingefärbt“
/** Uniformfarbe der Ausrüstung je Muster (camo.js TONES): Ranger-Grün, Coyote, dazu passende Töne für Battle Royale */
export const AUSRFARBE = [0x474a3b, 0x6a5a43, 0x43462f, 0x78674e, 0x46484a, 0x5b5640, 0x26282a, 0x474b34];

let KARTEN = null, LAUF = null;
const AUSRBILD = Object.fromEntries(Object.entries({ f: ['uF, uM', 'uF', 'aus = vec4( texelFetch( uF, p, 0 ).rgb, step( 0.5, texelFetch( uM, q, 0 ).r ) );'], n: ['uN', 'uN', 'aus = vec4( texelFetch( uN, p, 0 ).r, texelFetch( uN, q, 0 ).r, 0.0, 1.0 );'],
  r: ['uM', 'uM', 'float c = texelFetch( uM, q, 0 ).r; aus = vec4( texelFetch( uM, p, 0 ).r, c > 0.5 ? clamp( ( c - 0.58 ) / 0.42, 0.0, 1.0 ) : clamp( c / 0.42, 0.0, 1.0 ), 0.0, 1.0 );'] })
  .map(([n, [bilder, breite, frag]]) => [n, prog('ausr' + n, `uniform sampler2D ${bilder}; layout( location = 0 ) out vec4 aus; void main() { ivec2 p = ivec2( gl_FragCoord.xy ), q = p + ivec2( textureSize( ${breite}, 0 ).${breite === 'uF' ? 'x' : 'x / 2'}, 0 ); ${frag} }`)]));
const GEWEBE_JE_KARTE = 60;   // so oft passt eine Kachel Cordura (40 mm) in die Breite der Karte (2,4 m)
/** Karten auf der Grafikkarte zusammensetzen und packen: Farbe + Kennung, Normalen, Verdeckung + Rauheit (die Quellbilder haben je zwei Hälften nebeneinander) */
export const ladeAusruestung = () => LAUF || (LAUF = Promise.all(['ausr_f', 'ausr_n', 'ausr_m'].map((n) => bild(`figur/${n}.webp`))).then((B) => {
  if (!B.every(Boolean)) return; const W = werk(G.renderer).auf(), [uF, uN, uM] = B.map((b) => W.bild(b, { stufen: 1 })), N = uF.w, mal = (name, art, werte) => W.male('ausr' + name, AUSRBILD[name], werte, N, N, { art, aniso: 8, wickeln: false });
  KARTEN = [mal('f', 'farbe', { uF, uM }), mal('n', 'normale', { uN }), mal('r', 'normale', { uM })];
  W.loesche(uF, uN, uM); for (const b of B) b.close(); W.zu(); W.leeren();
}));

PLUS.ausr = {
  uniforms: () => ({ tAR: { value: KARTEN[2] }, tWebe: { value: cordura() } }),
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
  if (cache.has(look)) return cache.get(look); const K = KARTEN, m = new THREE.MeshStandardMaterial({ color: AUSRFARBE[look] ?? AUSRFARBE[0], map: K[0], normalMap: K[1], roughness: 1 }); m.userData.plus = 'ausr'; woundify(m, undefined, 'gear'); cache.set(look, m); return m;
}
