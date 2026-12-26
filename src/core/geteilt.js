import * as THREE from 'three';

/** Werte, die alle Materialien gemeinsam lesen: Ergebnisse des vorigen Bildes (Umgebungsverdeckung, Kontaktschatten, Farbe für Spiegelungen).
 *  three.js kopiert Uniforms je Material. Damit trotzdem alle dieselben Werte sehen, stehen hier Felder fester Länge (Float32Array wird nicht kopiert, nur der Inhalt wechselt)
 *  und Stellvertreter-Texturen: Objekte, hinter denen je Bild eine andere Textur der Grafikkarte liegt (zeig()).
 *  Der Trick dahinter: Die Beleuchtung eines Bildes darf ansehen, was das vorige Bild schon weiß. Der Punkt wird dafür dorthin zurückgerechnet, wo er im vorigen Bild lag. */
export const stell = () => { const t = new THREE.Texture(); t.isTexture = false; t.isRenderTargetTexture = true; return t; };   // isTexture aus: sonst kopierte three.js sie für jedes Material
export const TEIL = {
  uVorVP: new Float32Array(16),        // Welt -> Bildraum des vorigen Bildes (ohne Verwackeln)
  uBild: new Float32Array(4),          // x: Daten des vorigen Bildes gültig (0/1), y: Bildnummer (für wechselndes Rauschen), z: Stärke der Umgebungsverdeckung, w: Ego-Waffe wird gezeichnet
  uGroesse: new Float32Array(4),       // Bildgröße intern (x, y) und Kehrwert
  uMip: new Float32Array([0, 1, 0, 0]),   // Schärfe der Texturen: Verschiebung der Verkleinerungsstufe (x) und Faktor für Ableitungen (y). Die zeitliche Hochskalierung (bild.js) sammelt feinere Punkte ein, als ein einzelnes Bild hat – also dürfen auch die Texturen feiner sein
  uEgo: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),   // Raum der Ego-Waffe -> Welt (nur wenn uBild.w an ist)
  uAO: stell(),                        // r: Umgebungsverdeckung, g: Kontaktschatten, b: Entfernung, a: gültig
  uVorBild: stell(),                   // fertiges voriges Bild (HDR), schon durch das Objektiv verzeichnet (LINSE_GLSL)
  uLinse: new Float32Array([0, 0, 0, 0]),   // Objektiv des vorigen Bildes, siehe LINSE_GLSL
};
/** Weitwinkelobjektiv: Gerechnet wird ein gerades Bild, der Schirm zeigt ein gewölbtes (wie eine Fischaugen- oder Körperkamera: Die Mitte ist größer, Linien am Rand biegen sich, dafür wird am Rand nichts in die Breite gezogen).
 *  Werte: x Öffnung a (Bogenmaß an der Bildecke, 0 = aus), y tan(a), z/w halbe Bildbreite und -höhe, so dass die Ecke bei 1 liegt. Ecken bleiben Ecken. */
export const LINSE_GLSL = `
vec2 gerade( vec2 uv, vec4 L ) { vec2 n = uv * 2.0 - 1.0; float r = length( n * L.zw ); return L.x > 0.0 && r > 1e-5 ? 0.5 + 0.5 * n * tan( L.x * r ) / ( r * L.y ) : uv; }   // Schirm -> gerechnetes Bild
vec2 krumm( vec2 uv, vec4 L ) { vec2 n = uv * 2.0 - 1.0; float r = length( n * L.zw ); return L.x > 0.0 && r > 1e-5 ? 0.5 + 0.5 * n * atan( r * L.y ) / ( r * L.x ) : uv; }   // gerechnetes Bild -> Schirm`;
/** Dasselbe für Anzeigen über dem Bild: Bildraum (-1 … 1) des gerechneten Bildes -> Schirm */
export function durchLinse(x, y, L = TEIL.uLinse) { const r = Math.hypot(x * L[2], y * L[3]); if (!(L[0] > 0) || r < 1e-5) return [x, y]; const k = Math.atan(r * L[1]) / (r * L[0]); return [x * k, y * k]; }
/** Stellvertreter leeren, bevor seine Textur gelöscht wird */
export function leere(renderer, stand) { renderer.properties.get(stand).__webglTexture = undefined; }
/** Stellvertreter auf eine echte Textur (Zieltextur eines Durchgangs) zeigen lassen */
export function zeig(renderer, stand, tex) { const q = renderer.properties.get(tex).__webglTexture; if (q) { const p = renderer.properties.get(stand); p.__webglTexture = q; p.__webglInit = true; } }
const LIT = ['standard', 'physical', 'lambert', 'phong', 'toon'];
/** Uniform allen beleuchteten Materialien mitgeben (vor dem ersten Übersetzen aufrufen) */
export function gib(name, wert) { for (const k of LIT) if (THREE.ShaderLib[k]) THREE.ShaderLib[k].uniforms[name] = { value: wert }; }
for (const k in TEIL) gib(k, TEIL[k]);
for (const k of ['basic', 'sprite']) THREE.ShaderLib[k].uniforms.uMip = { value: TEIL.uMip };

export const S = THREE.ShaderChunk;
/** Stelle in einem Shader-Baustein von three.js ersetzen; fehlt sie (neue Version), bleibt alles beim Alten und es gibt einen Hinweis */
export function tausch(k, a, b, wo) { const i = wo === 'letztes' ? S[k].lastIndexOf(a) : S[k].indexOf(a); if (i < 0) { console.warn('Shader-Baustein: Stelle nicht gefunden', k, a.slice(0, 60)); return false; } S[k] = S[k].slice(0, i) + b + S[k].slice(i + a.length); return true; }

/** BatchedMesh: ein Zeichenbefehl malt alle Stücke gleicher Form auf einmal (sicht.js, schnell). In der Liste steht vorn je Zeichenbefehl, ab welcher Stelle seine Stücke kommen */
tausch('batching_pars_vertex', 'return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );\n\t}', 'return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );\n\t}\n\tfloat stueckNr() { return getIndirectIndex( int( getIndirectIndex( gl_DrawID ) ) + gl_InstanceID ); }');
tausch('batching_vertex', 'getIndirectIndex( gl_DrawID )', 'stueckNr()');
tausch('color_vertex', 'getIndirectIndex( gl_DrawID )', 'stueckNr()');

S.common += '\nuniform vec4 uMip;';
tausch('map_fragment', 'texture2D( map, vMapUv )', 'texture2D( map, vMapUv, uMip.x )');
tausch('normal_fragment_maps', 'texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;\n\tmapN', 'texture2D( normalMap, vNormalMapUv, uMip.x ).xyz * 2.0 - 1.0;\n\tmapN.z = sqrt( max( 1.0 - dot( mapN.xy, mapN.xy ), 0.0 ) );\n\tmapN');   // z aus x und y: gepackte Normalen (BC5) haben nur zwei Kanäle
tausch('roughnessmap_fragment', 'texture2D( roughnessMap, vRoughnessMapUv )', 'texture2D( roughnessMap, vRoughnessMapUv, uMip.x )');
tausch('metalnessmap_fragment', 'texture2D( metalnessMap, vMetalnessMapUv )', 'texture2D( metalnessMap, vMetalnessMapUv, uMip.x )');

/** Schattenaufnahme: nur teilweise gedeckte Punkte (Nadeln, Blattränder) werfen anteilig Schatten – je Punkt gewürfelt, der weiche Schattenrand mittelt es */
{ const L = THREE.ShaderLib.depth; L.fragmentShader = L.fragmentShader.replace('#include <alphatest_fragment>', '#ifdef USE_ALPHATEST\nif ( diffuseColor.a < 0.08 + 0.84 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) + gl_FragCoord.z * 913.0 ) ) discard;\n#endif'); }
/** Weiche Deckung für Laub, Nadeln und Gräser: Statt bei einer festen Schwelle hart auszustanzen, entscheidet je Bild ein Wurf; über einige Bilder gemittelt (bild.js)
 *  bleibt jede Nadel fein und halb gedeckte Punkte halb durchsichtig. Ohne zeitliche Glättung (niedrigste Stufe) bleibt es bei der festen Schwelle */
export const DECKUNG = `#ifdef WEICHE_DECKUNG
if ( diffuseColor.a < 0.06 + 0.88 * fract( ign( gl_FragCoord.xy, uBild.y ) + vViewPosition.z * 3.7 ) ) discard;
#else
#include <alphatest_fragment>
#endif`;

/** Rauschen je Bildpunkt, das von Bild zu Bild wandert: die zeitliche Glättung (bild.js) mittelt es weg */
export const RAUSCH_GLSL = 'float ign( vec2 p, float n ) { return fract( 52.9829189 * fract( dot( p + 5.588238 * n, vec2( 0.06711056, 0.00583715 ) ) ) ); }';

S.lights_pars_begin += `
${RAUSCH_GLSL}
uniform mat4 uVorVP, uEgo; uniform vec4 uBild; uniform vec4 uGroesse; uniform highp sampler2D uAO;
vec2 vorUv = vec2( 0.0 ); float vorZ = 0.0;   // wo dieser Punkt im vorigen Bild lag und wie weit weg er war (0: nicht im Bild)
/** Umgebungsverdeckung (x) und Kontaktschatten (y) aus dem vorigen Bild. War der Punkt dort verdeckt oder außerhalb, gilt 1 */
vec2 vorigeVerdeckung( vec3 welt ) {
  if ( uBild.x < 0.5 ) return vec2( 1.0 );
  vec4 c = uVorVP * vec4( welt, 1.0 ); if ( c.w <= 0.0 ) return vec2( 1.0 ); vec2 uv = c.xy / c.w * 0.5 + 0.5;
  vec2 r = abs( uv - 0.5 ); if ( max( r.x, r.y ) > 0.5 ) return vec2( 1.0 );
  vorUv = uv; vorZ = c.w; vec4 a = texture2D( uAO, uv ); return mix( vec2( 1.0 ), a.xy, a.w * ( 1.0 - smoothstep( 0.03, 0.10, abs( a.z - c.w ) / c.w ) ) );
}`;
// Die Ego-Waffe liegt in einer eigenen Szene, bekommt aber das Licht der Stelle, an der sie wirklich ist (uEgo)
tausch('lights_fragment_begin', 'IncidentLight directLight;', 'mat3 blickZuWelt = mat3( viewMatrix ); vec3 weltOrt = cameraPosition + geometryPosition * blickZuWelt; if ( uBild.w > 0.5 ) { weltOrt = ( uEgo * vec4( weltOrt, 1.0 ) ).xyz; blickZuWelt = blickZuWelt * transpose( mat3( uEgo ) ); } vec2 vorVerd = vorigeVerdeckung( weltOrt );\nIncidentLight directLight;');
// Verdeckung gilt nur für das Licht aus der Umgebung, nicht für die Sonne. Helle Flächen werfen sich in Ecken selbst Licht zu (Mehrfachreflexion), deshalb dunkeln sie dort weniger und färben sich
S.lights_fragment_end += `
#if defined( RE_IndirectDiffuse )
{
  float ao = mix( 1.0, vorVerd.x, uBild.z );
  #ifdef LAUB
  ao = mix( 1.0, ao, 0.5 );   // Blätter und Halme lassen Licht durch: dichtes Grün wird innen nicht schwarz
  #endif
  #if defined( STANDARD )
  vec3 al = min( material.diffuseColor, vec3( 0.9 ) ), aoF = max( vec3( ao ), ( ( ao * ( 2.0404 * al - 0.3324 ) + ( -4.7951 * al + 0.6417 ) ) * ao + ( 2.7552 * al + 0.6903 ) ) * ao );
  reflectedLight.indirectDiffuse *= aoF;
  float nv = clamp( dot( geometryNormal, geometryViewDir ), 0.0, 1.0 ); reflectedLight.indirectSpecular *= clamp( pow( nv + ao, exp2( -16.0 * material.roughness - 1.0 ) ) - 1.0 + ao, 0.0, 1.0 );
  #else
  reflectedLight.indirectDiffuse *= ao;
  #endif
}
#endif`;

/** Bewegtes (Figuren) kennzeichnen: die zeitliche Glättung verlässt sich dort weniger auf ältere Bilder, sonst zögen Soldaten Schlieren */
S.opaque_fragment += `
#ifdef BEWEGT
gl_FragColor.a = 0.0;
#endif`;
export function bewegtStoff(m) { if (m && !m.transparent && !m.isShaderMaterial && m.defines?.BEWEGT === undefined) { m.defines = { ...(m.defines || {}), BEWEGT: '' }; m.needsUpdate = true; } return m; }
export function bewegt(root) { root.traverse((o) => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) bewegtStoff(m); }); return root; }

/** Licht, das durch dünne Blätter scheint (nach lights_fragment_end einsetzen): Sonne auf der Rückseite, Streuung nach vorn beim Blick gegen die Sonne und das Umgebungslicht der anderen Seite.
 *  farbe: Farbe des durchscheinenden Lichts gegenüber der Blattfarbe */
export const DURCHLICHT = (farbe, hinten, vorn, umgebung) => `
	{
		vec3 dl = diffuseColor.rgb * ${farbe} * RECIPROCAL_PI;
		#if NUM_DIR_LIGHTS > 0
		{ vec3 sL = directionalLights[ 0 ].direction; float g = max( dot( - geometryViewDir, sL ), 0.0 ), g2 = g * g; reflectedLight.directDiffuse += dl * directionalLights[ 0 ].color * sonnenAnteil * ( max( - dot( geometryNormal, sL ), 0.0 ) * ${hinten} + g2 * g2 * g2 * ${vorn} ); }
		#endif
		#if defined( USE_ENVMAP ) && defined( STANDARD )
		{ vec3 h = PI * giA * giHinten * giW; if ( giW < 0.999 ) h += getIBLIrradiance( - geometryNormal ) * ( 1.0 - giW ); reflectedLight.indirectDiffuse += dl * h * ${umgebung} * mix( 1.0, vorVerd.x, uBild.z * 0.5 ); }
		#endif
	}`;
