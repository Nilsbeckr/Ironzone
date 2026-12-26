import * as THREE from 'three';
import { TEIL, gib, stell, zeig, leere, tausch, S } from './geteilt.js';
import { Schritt, ORT_GLSL, vorab } from './bild.js';
import { MAT } from '../world/physics.js';
import { surfaceTint } from '../world/surface.js';

/** Indirektes Licht: Himmelslicht, das durch Fenster und Türen fällt, und Sonnenlicht, das Böden und Wände zurückwerfen (mehrfach).
 *
 *  So geht es: Die Kollisionskörper der Karte werden in zwei Raster aus Würfeln übertragen (25 cm rund um den Spieler, 1 m für die weitere Umgebung).
 *  Darin verfolgt die Grafikkarte Lichtstrahlen. Messpunkte alle 50 cm (in der Ferne alle 2 m) halten fest, wie viel Licht welcher Farbe aus welcher Richtung kommt.
 *  Weil Sonne und Häuser stehen bleiben, sammelt jeder Messpunkt nach und nach tausende Strahlen und ruht dann; gerechnet wird nur, wo der Spieler hinkommt
 *  oder wo sich etwas geändert hat (eine Wand ist weg, eine Tür steht offen).
 *  Messpunkte gibt es nur dort, wo Flächen oder überdachte Räume sind. Ein Verzeichnis (uGiIdx) sagt, unter welcher Nummer sie im Speicher (uGiPool) liegen.
 *  Beim Zeichnen wird je Bildpunkt (halbe Auflösung) zwischen den acht nächsten Messpunkten gemittelt – nur zwischen denen, die ihn sehen können:
 *  sonst schiene das Tageslicht durch die Hauswand.
 *  Alle Raster laufen ringförmig um: Geht der Spieler weiter, werden nur die neu hinzugekommenen Spalten gefüllt. */

// s: Würfelgröße, ps: Abstand der Messpunkte, km: Breite einer Spalte, hoch: Höhe des Rasters, ny/py: Würfel/Messpunkte in der Höhe, ab: Lage im Verzeichnis, dy: Schrittweite in der Höhe
const STUFEN = [{ s: 0.25, ps: 0.5, km: 4, hoch: 32, ny: 128, py: 64, ab: 0, dy: 4 }, { s: 1, ps: 2, km: 16, hoch: 64, ny: 64, py: 32, ab: 64, dy: 8 }];
const MAX = 131072, AW = 64, AH = 64, R = 48;   // Speicherplätze; Aufträge je Bild (Breite × Höhe); Strahlen je Auftrag
const RAND = 2, B = 16 + 2 * RAND;              // Würfel Rand um jede Spalte, damit Messpunkte ihre Nachbarn kennen
const { abs, min, max, floor, ceil, hypot, sqrt } = Math;

Object.assign(TEIL, {
  uGiA: stell(), uGiB: stell(),   // Licht der sichtbaren Flächen in halber Bildgröße: Farbe und Sicherheit; Hauptrichtung und Entfernung
  uGi: new Float32Array(16),   // je Stufe: gültiger Bereich von (xyz) bis (xyz) in m; uGi[0].w: an
  uGiH: new Float32Array(4),   // freier Himmel: Hauptrichtung und mittlere Helligkeit
});
for (const k of ['uGiA', 'uGiB', 'uGi', 'uGiH']) gib(k, TEIL[k]);

/** Beleuchtung einer Fläche mit Richtung n, bezogen auf das mittlere Licht; D: Hauptrichtung, Länge 0 (von überall gleich) bis 1 (nur aus einer Richtung) */
const FORM_GLSL = 'float giForm( vec3 D, vec3 n ) { float l = length( D ); if ( l < 0.001 ) return 1.0; float q = 0.5 + 0.5 * dot( D, n ) / l; l = min( l, 0.95 ); float a = ( 1.0 - l ) / ( 1.0 + l ); return a + ( 1.0 - a ) * ( 2.0 + 2.0 * l ) * pow( max( q, 1e-4 ), 1.0 + 2.0 * l ); }';
/** Messpunkt finden und lesen. Ein Messpunkt speichert das mittlere Licht (R0) und je Farbe die Richtung, aus der es überwiegend kommt (R1) */
const GI_GLSL = `
int giPlatz( ivec3 i, int st ) { vec4 t = texelFetch( uGiIdx, st == 0 ? ivec3( i.x & 127, i.y & 63, i.z & 127 ) : ivec3( i.x & 127, 64 + ( i.y & 31 ), i.z & 127 ), 0 ) * 255.0 + 0.5; return int( t.r ) + int( t.g ) * 256 + int( t.b ) * 65536; }
void giSonde( int s, float w, inout vec3 R0, inout mat3 R1 ) {
  ivec2 o = ivec2( ( s & 511 ) * 2, ( s >> 9 ) * 2 ); vec4 a = texelFetch( uGiPool, o, 0 ), b = texelFetch( uGiPool, o + ivec2( 1, 0 ), 0 ), c = texelFetch( uGiPool, o + ivec2( 0, 1 ), 0 );
  R0 += a.rgb * w; R1 += mat3( b.xyz, c.xyz, vec3( a.w, b.w, c.w ) ) * w;
}
${FORM_GLSL}
vec3 giFarbig( vec3 R0, mat3 R1, vec3 n ) { return vec3( R0.r * giForm( R1[ 0 ] / max( R0.r, 1e-6 ), n ), R0.g * giForm( R1[ 1 ] / max( R0.g, 1e-6 ), n ), R0.b * giForm( R1[ 2 ] / max( R0.b, 1e-6 ), n ) ); }
/** R0/R1 zusammenfassen: Farbe für die Flächenrichtung n (rgb) und Hauptrichtung der Helligkeit */
void giKurz( vec3 R0, mat3 R1, vec3 n, out vec3 A, out vec3 D ) { const vec3 h = vec3( 0.2126, 0.7152, 0.0722 ); D = R1 * h / max( dot( R0, h ), 1e-6 ); float l = length( D ); if ( l > 0.95 ) D *= 0.95 / l; A = giFarbig( R0, R1, n ) / giForm( D, n ); }`;

// ------------------------------------------------------------------ Einbau in alle Materialien
// So wenig wie möglich: Code, den die Grafikkarte nur im Notfall braucht, bremst sie in jedem Bildpunkt (die Messpunkte selbst liest deshalb nur FLAECHEN, einmal je Bild)
S.lights_pars_begin += `
#if defined( STANDARD ) && ! defined( USE_LIGHT_PROBES )
#define INDIREKT
uniform highp sampler2D uGiA, uGiB; uniform vec4 uGi[ 4 ]; uniform vec4 uGiH;
${FORM_GLSL}
#endif
vec3 giA = vec3( 0.0 ), giD = vec3( 0.0 ); float giW = 0.0, giHinten = 0.0;   // Ergebnis für diesen Bildpunkt; giHinten: Anteil auf der Rückseite (Durchlicht der Blätter)`;
S.lights_fragment_maps = `
#if defined( INDIREKT ) && defined( RE_IndirectDiffuse )
vec3 giNrm = geometryNormal * blickZuWelt; float giOffen = 1.0;
if ( uGi[ 0 ].w > 0.5 ) {
	// Der Punkt wird im vorigen Bild gesucht. War er dort nicht zu sehen (frisch aufgedeckt, Bildrand), gilt das Licht der nächsten Nachbarn: im selben Raum ist es ähnlich
	vec2 giUv = vorZ > 0.0 ? vorUv : gl_FragCoord.xy * uGroesse.zw; float giZ = vorZ > 0.0 ? vorZ : - geometryPosition.z; vec4 giP = texture2D( uGiA, giUv ), giQ = texture2D( uGiB, giUv );
	if ( uBild.w < 0.5 && abs( giQ.w - giZ ) > 0.035 * giZ ) {   // Kante: Nachbarn in gleicher Entfernung zählen am meisten
		vec2 gp = giUv * vec2( textureSize( uGiB, 0 ) ) - 0.5, gf = fract( gp ); ivec2 gi = ivec2( floor( gp ) ), gr = textureSize( uGiB, 0 ) - 1; vec4 sa = vec4( 0.0 ), sb = vec4( 0.0 ); float gs = 0.0;
		for ( int k = 0; k < 4; k ++ ) { ivec2 go = ivec2( k & 1, k >> 1 ), gc = clamp( gi + go, ivec2( 0 ), gr ); vec4 gb = texelFetch( uGiB, gc, 0 ); float ge = ( gb.w - giZ ) / giZ, w = gb.w > 0.0 ? ( abs( float( 1 - go.x ) - gf.x ) * abs( float( 1 - go.y ) - gf.y ) + 0.02 ) / ( 1e-4 + ge * ge ) : 0.0; sa += texelFetch( uGiA, gc, 0 ) * w; sb += gb * w; gs += w; }
		if ( gs > 0.0 ) { giP = sa / gs; giQ = sb / gs; }
	}
	giA = giP.rgb; giW = giP.a; giD = giQ.xyz; giHinten = giForm( giD, - giNrm );
}
#endif
${S.lights_fragment_maps}
#if defined( INDIREKT ) && defined( USE_CLEARCOAT ) && defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
clearcoatRadiance *= mix( 1.0, giOffen, giW );
#endif`;
// Wo das indirekte Licht gilt, spart es die Abfragen des Himmelsbildes
tausch('lights_fragment_maps', 'iblIrradiance += getIBLIrradiance( geometryNormal );', `
		#ifdef INDIREKT
		if ( giW < 0.999 ) iblIrradiance += getIBLIrradiance( geometryNormal );
		if ( giW > 0.0 ) iblIrradiance = mix( iblIrradiance, PI * giA * giForm( giD, giNrm ), giW );
		#else
		iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif`);
tausch('lights_fragment_maps', 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `
		#ifdef INDIREKT
		float giRau = smoothstep( 0.45, 0.85, material.roughness ); if ( giW * giRau < 0.999 ) radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
		if ( giW > 0.0 ) {   // Spiegelungen: Der Himmel spiegelt sich nur so weit, wie er von hier zu sehen ist. Raue Flächen spiegeln das Licht der Umgebung selbst
			vec3 giRefl = reflect( - geometryViewDir, geometryNormal ) * blickZuWelt; float giFm = giForm( giD, giRefl ); giOffen = min( dot( giA, vec3( 0.2126, 0.7152, 0.0722 ) ) * giFm / max( uGiH.w * giForm( uGiH.xyz, giRefl ), 1e-5 ), 1.25 );
			radiance = mix( radiance, mix( radiance * giOffen, giA * giFm, giRau ), giW );
		}
		#else
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif`);

// ------------------------------------------------------------------ Schritte auf der Grafikkarte
const OKTA = `
vec2 okta( vec3 d ) { d /= abs( d.x ) + abs( d.y ) + abs( d.z ); vec2 p = d.xz; if ( d.y < 0.0 ) p = ( 1.0 - abs( p.yx ) ) * vec2( p.x >= 0.0 ? 1.0 : - 1.0, p.y >= 0.0 ? 1.0 : - 1.0 ); return p * 0.5 + 0.5; }
vec3 oktaRichtung( vec2 uv ) { vec2 p = uv * 2.0 - 1.0; vec3 d = vec3( p.x, 1.0 - abs( p.x ) - abs( p.y ), p.y ); if ( d.y < 0.0 ) d.xz = ( 1.0 - abs( d.zx ) ) * vec2( d.x >= 0.0 ? 1.0 : - 1.0, d.z >= 0.0 ? 1.0 : - 1.0 ); return normalize( d ); }`;
// Himmel einmal je Karte in ein kleines Bild übertragen, das die Strahlen schnell lesen können
const HIMMEL = `uniform sampler2D envMap; uniform float uStark;
#define texture2D texture
#define saturate( a ) clamp( a, 0.0, 1.0 )
#define PI 3.141592653589793
#define ENVMAP_TYPE_CUBE_UV
${THREE.ShaderChunk.cube_uv_reflection_fragment}
${OKTA}
void main() { aus = vec4( textureCubeUV( envMap, oktaRichtung( vUv ), 0.3 ).rgb * uStark, 1.0 ); }`;

/** Richtung des i-ten Strahls im k-ten Durchgang. Alle Messpunkte schauen in dieselben, sehr gleichmäßig verteilten Richtungen: Nachbarn unterscheiden sich dann nicht zufällig, es gibt keine Flecken */
const RICHTUNG = `
vec3 richtung( float durchgang, int i ) { float k = durchgang * ${R}.0 + float( i ) + 0.5, z = 1.0 - 2.0 * fract( k * 0.7548776662 ), p = 6.2831853 * fract( k * 0.5698402910 ), r = sqrt( max( 1.0 - z * z, 0.0 ) ); vec3 d = vec3( r * cos( p ), z, r * sin( p ) ); return d + vec3( lessThan( abs( d ), vec3( 1e-5 ) ) ) * 2e-5; }`;
// Ein Bildpunkt = ein Strahl. Das Bild besteht aus 8 × 6 Kacheln, je Strahlnummer eine; in der Kachel liegen die Aufträge nebeneinander (benachbarte Bildpunkte laufen so fast denselben Weg, das kann die Grafikkarte am schnellsten)
const SPUR = `uniform sampler2D uAuftrag, uPalette, uHimmel, uGiPool; uniform sampler3D uFein, uGrob, uGiIdx; uniform sampler2DArrayShadow uSch; uniform mat3 uSchR; uniform vec4 uSchK[ 4 ], uSchG, uGi[ 4 ]; uniform vec3 uSonne, uSonnenlicht; uniform float uMitSonne, uOben; uniform int uReihen;
#define PI 3.141592653589793
${GI_GLSL}
${OKTA}
${RICHTUNG}
float sonneBei( vec3 p ) {
  vec3 l = uSchR * p; vec4 K = uSchG; float lage = 5.0; vec2 d = abs( l.xy - K.xy ) * K.z; if ( max( d.x, d.y ) > 0.49 ) { K = uSchK[ 3 ]; lage = 3.0; d = abs( l.xy - K.xy ) * K.z; if ( max( d.x, d.y ) > 0.49 ) return 1.0; }
  return texture( uSch, vec4( ( l.xy - K.xy ) * K.z + 0.5, lage, ( 1200.0 - l.z - K.w ) / 2400.0 ) );
}
/** Licht, das eine getroffene Fläche weitergibt. farbe: 1–7 Laub, ab 128 Erdboden */
vec3 fund( vec3 p, vec3 n, int farbe, float dicht, float s ) {
  vec3 alb = texelFetch( uPalette, ivec2( farbe, 0 ), 0 ).rgb, E = vec3( 0.0 ); bool laub = farbe < 8; if ( farbe > 127 ) { n = vec3( 0.0, 1.0, 0.0 ); if ( dicht < 0.99 ) p.y = max( p.y, ( floor( ( p.y + 0.01 ) / s ) + dicht ) * s ); }
  float nl = laub ? 0.4 : dot( n, uSonne ); if ( nl > 0.0 && uMitSonne > 0.5 ) E += uSonnenlicht * nl * sonneBei( p + n * ( 0.06 + 0.2 * s ) );
  vec3 q = p + n * 0.34, R0 = vec3( 0.0 ); mat3 R1 = mat3( 0.0 ); int pl = 0; if ( all( greaterThan( q, uGi[ 0 ].xyz ) ) && all( lessThan( q, uGi[ 1 ].xyz ) ) ) { ivec3 i = ivec3( floor( q * 2.0 + 0.25 ) ); pl = giPlatz( i, 0 ); if ( pl == 0 ) pl = giPlatz( i + ivec3( n ), 0 ); }
  if ( pl == 0 ) { q = p + n * 1.2; if ( all( greaterThan( q, uGi[ 2 ].xyz ) ) && all( lessThan( q, uGi[ 3 ].xyz ) ) ) { ivec3 i = ivec3( floor( q * 0.5 + 0.25 ) ); pl = giPlatz( i, 1 ); if ( pl == 0 ) pl = giPlatz( i + ivec3( n ), 1 ); } }
  if ( pl > 0 ) { giSonde( pl, 1.0, R0, R1 ); E += PI * max( R0 + 2.0 * ( laub ? vec3( 0.0 ) : n ) * R1, 0.1 * R0 ); }
  return alb / PI * E;
}
/** Leere Würfel tragen im zweiten Kanal, wie groß der leere Block ist, in dem sie liegen: So überspringt der Strahl freie Luft in Schritten von bis zu 8 m */
vec3 strahl( vec3 o, vec3 d ) {
  vec3 inv = 1.0 / d, vor = step( 0.0, d ), sg = sign( d ), L = vec3( 0.0 ), n = - d; float T = 1.0, t = 0.0;
  for ( int i = 0; i < 110; i ++ ) {
    vec3 p = o + d * ( t + 0.002 ); if ( any( lessThan( p, uGi[ 2 ].xyz ) ) || any( greaterThanEqual( p, uGi[ 3 ].xyz ) ) || d.y > 0.0 && p.y > uOben ) break;
    vec2 g = texelFetch( uGrob, ivec3( floor( p ) ) & ivec3( 255, 63, 255 ), 0 ).rg; int f = int( g.g * 255.0 + 0.5 ); float s = 1.0;
    if ( g.r <= 0.0 ) s = float( 1 << f );
    else if ( f > 7 && all( greaterThanEqual( p, uGi[ 0 ].xyz ) ) && all( lessThan( p, uGi[ 1 ].xyz ) ) ) { g = texelFetch( uFein, ivec3( floor( p * 4.0 ) ) & ivec3( 255, 127, 255 ), 0 ).rg; f = int( g.g * 255.0 + 0.5 ); s = g.r <= 0.0 ? 0.25 * float( 1 << f ) : 0.25; }
    if ( g.r > 0.0 && t > 0.0 ) { L += T * g.r * fund( o + d * t, n, f, g.r, s ); T *= 1.0 - g.r; if ( T < 0.04 ) return L; }
    vec3 e = ( ( floor( p / s ) + vor ) * s - o ) * inv; float m = min( e.x, min( e.y, e.z ) ); n = - sg * ( m == e.x ? vec3( 1.0, 0.0, 0.0 ) : m == e.y ? vec3( 0.0, 1.0, 0.0 ) : vec3( 0.0, 0.0, 1.0 ) ); t = max( m, t + 0.001 );
  }
  return L + T * textureLod( uHimmel, okta( d ), 0.0 ).rgb;
}
void main() {
  ivec2 g = ivec2( gl_FragCoord.xy ), a = ivec2( g.x & ${AW - 1}, g.y % uReihen ); vec4 A = texelFetch( uAuftrag, ivec2( a.x, a.y * 2 ), 0 ), I = texelFetch( uAuftrag, ivec2( a.x, a.y * 2 + 1 ), 0 ); if ( I.x < 1.0 ) discard;
  aus = vec4( strahl( A.xyz, richtung( I.y, g.x / ${AW} + 8 * ( g.y / uReihen ) ) ), 1.0 );
}`;
// die 48 Strahlen eines Auftrags zusammenfassen und mit dem bisherigen Ergebnis des Messpunkts mitteln
const SUMME = `layout( location = 1 ) out vec4 aus1; layout( location = 2 ) out vec4 aus2; uniform sampler2D uAuftrag, uStrahlen, uGiPool; uniform sampler3D uGiIdx; uniform int uReihen;
#define PI 3.141592653589793
${GI_GLSL}
${RICHTUNG}
void main() {
  ivec2 a = ivec2( gl_FragCoord.xy ); vec4 I = texelFetch( uAuftrag, ivec2( a.x, a.y * 2 + 1 ), 0 ); if ( I.x < 1.0 ) discard; vec3 R0 = vec3( 0.0 ), a0 = vec3( 0.0 ); mat3 R1 = mat3( 0.0 ), a1 = mat3( 0.0 );
  for ( int i = 0; i < ${R}; i ++ ) { vec3 L = texelFetch( uStrahlen, ivec2( a.x + ${AW} * ( i & 7 ), a.y + uReihen * ( i >> 3 ) ), 0 ).rgb, d = richtung( I.y, i ); R0 += L; R1 += mat3( d * L.r, d * L.g, d * L.b ); }
  R0 /= ${R}.0; R1 *= 1.0 / ${R}.0; if ( I.z < 1.0 ) { giSonde( int( I.x ), 1.0, a0, a1 ); R0 = mix( a0, R0, I.z ); R1 = a1 * ( 1.0 - I.z ) + R1 * I.z; }
  aus = vec4( R0, R1[ 2 ].x ); aus1 = vec4( R1[ 0 ], R1[ 2 ].y ); aus2 = vec4( R1[ 1 ], R1[ 2 ].z );
}`;

// Ergebnisse an ihren Platz im Speicher schreiben: je Auftrag ein Punkt von 2 × 2 Bildpunkten
const ABLAGE_VS = `precision highp float; precision highp int; uniform highp sampler2D uAuftrag; flat out ivec2 vA; flat out ivec2 vO;
void main() { ivec2 a = ivec2( gl_VertexID % ${AW}, gl_VertexID / ${AW} ); int s = int( texelFetch( uAuftrag, ivec2( a.x, a.y * 2 + 1 ), 0 ).x ); vA = a; vO = ivec2( ( s & 511 ) * 2, ( s >> 9 ) * 2 ); gl_Position = s < 1 ? vec4( 9.0, 9.0, 9.0, 1.0 ) : vec4( ( vec2( vO ) + 1.0 ) / vec2( 512.0, 256.0 ) - 1.0, 0.0, 1.0 ); gl_PointSize = 2.0; }`;
const ABLAGE_FS = `precision highp float; precision highp int; uniform highp sampler2D uT0, uT1, uT2; flat in ivec2 vA; flat in ivec2 vO; layout( location = 0 ) out vec4 aus;
void main() { ivec2 k = ivec2( gl_FragCoord.xy ) - vO; if ( k.x + k.y > 1 ) discard; aus = k.y == 1 ? texelFetch( uT2, vA, 0 ) : k.x == 1 ? texelFetch( uT1, vA, 0 ) : texelFetch( uT0, vA, 0 ); }`;

// Messpunkte, die den Ort q wirklich sehen (zwischen ihnen liegt kein fester Würfel)
const LESEN = `uniform sampler3D uFein, uGrob, uGiIdx; uniform sampler2D uGiPool; uniform vec4 uGi[ 4 ];
#define PI 3.141592653589793
${GI_GLSL}
bool fest( vec3 p, int st ) { ivec3 i = ivec3( floor( st == 0 ? p * 4.0 : p ) ); return ( st == 0 ? texelFetch( uFein, i & ivec3( 255, 127, 255 ), 0 ).r : texelFetch( uGrob, i & ivec3( 255, 63, 255 ), 0 ).r ) > 0.45; }
/** Liegt der Messort in einem festen Würfel (Ecken, Nischen, Möbel vor der Wand), schrittweise auf die Kamera zugehen: Zwischen ihr und dem Bildpunkt ist sicher freie Luft, so gerät man nie auf die andere Seite einer Wand */
vec3 raus( vec3 q, vec3 p, vec3 v, int st ) {
  if ( ! fest( q, st ) ) return q; float s = st == 0 ? 0.2 : 0.8; for ( float k = 1.0; k < 7.0; k ++ ) { vec3 c = p + v * s * k; if ( ! fest( c, st ) ) return c; } return p + v * s * 7.0;
}
float mittel( vec3 q, int st, inout vec3 R0, inout mat3 R1 ) {
  float ps = st == 0 ? 0.5 : 2.0, W = 0.0; vec3 g = q / ps - 0.25, f = fract( g ); ivec3 b = ivec3( floor( g ) );
  for ( int k = 0; k < 8; k ++ ) {
    ivec3 o = ivec3( k & 1, ( k >> 1 ) & 1, k >> 2 ); vec3 w3 = mix( 1.0 - f, f, vec3( o ) ); float w = w3.x * w3.y * w3.z; if ( w < 0.003 ) continue; int s = giPlatz( b + o, st ); if ( s == 0 ) continue;
    vec3 x = ( vec3( b + o ) + 0.25 ) * ps; if ( fest( mix( q, x, 0.34 ), st ) || fest( mix( q, x, 0.68 ), st ) ) w *= 0.003; giSonde( s, w, R0, R1 ); W += w;   // verdeckte zählen nur, wenn es keinen sichtbaren gibt (enge Spalten)
  }
  return W;
}
float randlos( vec3 q, int st ) { vec3 a = min( q - uGi[ st * 2 ].xyz, uGi[ st * 2 + 1 ].xyz - q ); float m = min( a.x, min( a.y, a.z ) ); return st == 0 ? smoothstep( 0.6, 4.0, m ) : smoothstep( 2.5, 22.0, m ); }
/** gemittelte Messwerte an der Fläche p mit Richtung n; Rückgabe: wie sicher (0 = nichts bekannt) */
float licht( vec3 p, vec3 n, vec3 v, vec3 streu, out vec3 R0, out mat3 R1 ) {
  R0 = vec3( 0.0 ); R1 = mat3( 0.0 ); vec3 q = p + normalize( n + v * 0.5 ) * 0.36; float a = randlos( q, 0 ), W = 0.0;   // ein Stück zur Kamera hin: weg von der Nachbarwand in Ecken
  if ( a > 0.0 ) {
    q = raus( q + streu, p + streu, v, 0 ); W = mittel( q, 0, R0, R1 ); for (   // erst streuen, dann prüfen: Die Grenzen der Würfel verschwimmen, statt als Streifen in den Ecken zu stehen
      float k = 1.0; k < 4.0 && W <= 0.0; k ++ ) W = mittel( q + v * 0.45 * k, 0, R0, R1 );
    a *= step( 1e-6, W ); if ( W > 0.0 ) { R0 /= W; R1 *= 1.0 / W; }
  }
  if ( a > 0.99 ) return 1.0;
  vec3 S0 = vec3( 0.0 ); mat3 S1 = mat3( 0.0 ); q = p + n * 1.15; float b = randlos( q, 1 ); if ( b > 0.0 ) { W = mittel( raus( q, p, v, 1 ), 1, S0, S1 ); b *= step( 1e-6, W ); if ( W > 0.0 ) { S0 /= W; S1 *= 1.0 / W; } }
  float g = a + ( 1.0 - a ) * b; if ( g <= 0.0 ) return 0.0; float k = a / g; R0 = mix( S0, R0, k ); R1 = S1 * ( 1.0 - k ) + R1 * k; return g;
}`;
const FLAECHEN = `layout( location = 1 ) out vec4 aus1; uniform sampler2D uTief; uniform vec4 uGr; uniform mat4 uZuWelt; uniform float uNr;
${ORT_GLSL}
${LESEN}
float tf( vec2 uv ) { return textureLod( uTief, uv, 0.0 ).r; }
void main() {
  float z = tf( vUv ); if ( z < -9000.0 || z > 135.0 ) { aus = vec4( 0.0 ); aus1 = vec4( 0.0, 0.0, 0.0, max( z, 0.0 ) ); return; } z = abs( z );   // negativ: Fläche hinter der Ego-Waffe (bild.js, TIEFE)
  vec3 p = ort( vUv, z ); vec2 px = uGr.zw; float zl = abs( tf( vUv - vec2( px.x, 0.0 ) ) ), zr = abs( tf( vUv + vec2( px.x, 0.0 ) ) ), zu = abs( tf( vUv - vec2( 0.0, px.y ) ) ), zo = abs( tf( vUv + vec2( 0.0, px.y ) ) );
  vec3 dx = abs( zl - z ) < abs( zr - z ) ? p - ort( vUv - vec2( px.x, 0.0 ), zl ) : ort( vUv + vec2( px.x, 0.0 ), zr ) - p, dy = abs( zu - z ) < abs( zo - z ) ? p - ort( vUv - vec2( 0.0, px.y ), zu ) : ort( vUv + vec2( 0.0, px.y ), zo ) - p;
  vec3 n = mat3( uZuWelt ) * normalize( cross( dx, dy ) ), w = ( uZuWelt * vec4( p, 1.0 ) ).xyz; float r1 = ign( gl_FragCoord.xy, mod( uNr, 64.0 ) ), r2 = ign( gl_FragCoord.yx + 31.0, mod( uNr, 61.0 ) );
  vec3 t = normalize( abs( n.y ) < 0.8 ? cross( n, vec3( 0.0, 1.0, 0.0 ) ) : cross( n, vec3( 1.0, 0.0, 0.0 ) ) ), R0; mat3 R1; float g = licht( w, n, normalize( uZuWelt[ 3 ].xyz - w ), ( t * ( r1 - 0.5 ) + cross( n, t ) * ( r2 - 0.5 ) ) * 0.44, R0, R1 );
  if ( g <= 0.0 ) { aus = vec4( 0.0 ); aus1 = vec4( 0.0, 0.0, 0.0, z ); return; }
  vec3 A, D; giKurz( R0, R1, n, A, D ); aus = vec4( A, g ); aus1 = vec4( D, z );
}`;
const EGO = `layout( location = 1 ) out vec4 aus1; uniform vec3 uOrt, uBlick;
${LESEN}
void main() {
  vec3 R0, S0; mat3 R1, S1; vec3 q = uOrt; float g = licht( q - uBlick * 0.36, uBlick, - uBlick, vec3( 0.0 ), R0, R1 ), h = licht( q, vec3( 0.0, - 1.0, 0.0 ), vec3( 0.0, 1.0, 0.0 ), vec3( 0.0 ), S0, S1 ); if ( g + h > 0.0 ) { R0 = ( R0 * g + S0 * h ) / ( g + h ); R1 = ( R1 * g + S1 * h ) * ( 1.0 / ( g + h ) ); }
  vec3 A, D; giKurz( R0, R1, uBlick, A, D ); aus = vec4( A, g + h > 0.0 ? 1.0 : 0.0 ); aus1 = vec4( D, 1.0 );
}`;

// ------------------------------------------------------------------ Körper in Würfel übertragen
const NYM = 128 + 2 * RAND, DI = new Uint8Array(B * NYM * B), FA = new Uint8Array(B * NYM * B), BE = new Uint8Array(B * NYM * B), NA = new Uint8Array(B * NYM * B), NB = new Uint8Array(B * NYM * B), LISTE = [];
const LEER = [1, 2, 4, 8].map((k) => new Uint8Array((16 / k) * (128 / k) * (16 / k)));   // je Größe: ist dieser Block ganz leer?
const HOCH = new Uint8Array(16 * 128 * 16 * 2), HIDX = new Uint8Array(8 * 64 * 8 * 4);
let NY = 0, X0 = 0, Y0 = 0, Z0 = 0, SG = 1, jLo = 0, jHi = 0;   // Lage des Arbeitsfeldes
const setz = (o, q, f) => { const v = DI[o] + q; DI[o] = v > 255 ? 255 : v; if (q >= BE[o]) { BE[o] = q; FA[o] = f; } };
/** Rechteck im Grundriss? [Mitte x, z, Achse x, z, halbe Längen] */
function rechteck(c) {
  if (c.giQ !== undefined) return c.giQ; const p = c.poly; if (c.n !== 4) return (c.giQ = null); const ax = p[2] - p[0], az = p[3] - p[1], bx = p[4] - p[2], bz = p[5] - p[3], a = hypot(ax, az), b = hypot(bx, bz);
  if (a < 1e-4 || b < 1e-4 || abs(ax * bx + az * bz) > 0.01 * a * b) return (c.giQ = null); return (c.giQ = [(p[0] + p[4]) / 2, (p[1] + p[5]) / 2, ax / a, az / a, a / 2, b / 2]);
}
/** Ein Würfel gilt als so dicht, wie der Körper den Blick durch ihn verstellt. Wände sind immer lückenlos, auch schräg stehende und dünne */
function prisma(c, f) {
  const s = SG, hs = s / 2, Q = rechteck(c); const i0 = max(0, floor((c.minX - X0) / s - 0.75)), i1 = min(B - 1, floor((c.maxX - X0) / s + 0.75)), k0 = max(0, floor((c.minZ - Z0) / s - 0.75)), k1 = min(B - 1, floor((c.maxZ - Z0) / s + 0.75));
  const hw = Q ? hs * (abs(Q[2]) + abs(Q[3])) : hs, tu = Q ? max(Q[4] + 0.15 * s, hw) : 0, tv = Q ? max(Q[5] + 0.15 * s, hw) : 0, vu = Q ? min(1, 2 * Q[4] / s) : 1, vv = Q ? min(1, 2 * Q[5] / s) : 1;
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
    const x = X0 + (i + 0.5) * s, z = Z0 + (k + 0.5) * s; let cu, cv;
    if (Q) { const dx = x - Q[0], dz = z - Q[1], du = abs(dx * Q[2] + dz * Q[3]), dv = abs(dz * Q[2] - dx * Q[3]); if (du > tu || dv > tv) continue; cu = max(0, min(vu, (Q[4] + hs - du) / s)); cv = max(0, min(vv, (Q[5] + hs - dv) / s)); }
    else { let d = -1e9; const e = c.en; for (let q = 0; q < c.n; q++) { const v = e[q * 3] * x + e[q * 3 + 1] * z - e[q * 3 + 2]; if (v > d) d = v; } cu = cv = max(0, min(1, 0.5 - d / s)); if (cu <= 0) continue; }
    const yt = c.flat ? c.tc : c.ta * x + c.tb * z + c.tc, yu = c.di ? max(c.ymin, yt - c.di) : c.ymin, hy = (yt - yu) / 2; if (hy <= 0) continue; const yc = yu + hy, ty = max(hy + 0.15 * s, hs), vy = min(1, 2 * hy / s), j0 = max(0, ceil((yc - ty - Y0) / s - 0.5)), j1 = min(NY - 1, floor((yc + ty - Y0) / s - 0.5)); if (j1 < j0) continue; if (j0 < jLo) jLo = j0; if (j1 > jHi) jHi = j1;
    const flach = cu * cv, breit = max(cu, cv); let o = (k * NY + j0) * B + i;
    for (let j = j0; j <= j1; j++, o += B) { const cy = max(0, min(vy, (hy + hs - abs(Y0 + (j + 0.5) * s - yc)) / s)), d = max(breit * cy, flach); if (d > 0.004) setz(o, ceil(d * 255), f); }
  }
}
function zylinder(c, f, dichte) {
  const s = SG, hs = s / 2, t = max(c.r + 0.1 * s, hs * 1.2), v = min(1, 2 * c.r / s), i0 = max(0, floor((c.minX - X0) / s - 0.5)), i1 = min(B - 1, floor((c.maxX - X0) / s + 0.5)), k0 = max(0, floor((c.minZ - Z0) / s - 0.5)), k1 = min(B - 1, floor((c.maxZ - Z0) / s + 0.5));
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
    const d = hypot(X0 + (i + 0.5) * s - c.x, Z0 + (k + 0.5) * s - c.z); if (d > t) continue; const cu = max(0, min(v, (c.r + hs - d) / s)); if (cu <= 0.02) continue; const j0 = max(0, floor((c.ymin - Y0) / s)), j1 = min(NY - 1, floor((c.ymax - Y0) / s)); if (j1 < j0) continue; if (j0 < jLo) jLo = j0; if (j1 > jHi) jHi = j1; let o = (k * NY + j0) * B + i;
    for (let j = j0; j <= j1; j++, o += B) { const y = Y0 + j * s, cy = max(0, min(1, (min(c.ymax, y + s) - max(c.ymin, y)) / s)); setz(o, ceil(cu * (dichte < 1 ? cy * dichte : cy) * 255), f); }
  }
}
/** Oberfläche eines Netzes als Punkte mit Flächeninhalt (je Form einmal) */
function flecken(S, k) {
  const g = k > 2.2 ? 2 : k > 1.2 ? 1 : 0; S.giF = S.giF || []; if (S.giF[g]) return S.giF[g]; const T = S.tri, n = T.length / 9, A = []; let h = 0.17 / [1.2, 2.2, 4][g], ges = 0; for (let i = 0; i < T.length; i += 9) ges += hypot(T[i + 4] * T[i + 8] - T[i + 5] * T[i + 7], T[i + 5] * T[i + 6] - T[i + 3] * T[i + 8], T[i + 3] * T[i + 7] - T[i + 4] * T[i + 6]) / 2; h = max(h, sqrt(ges / 5000));
  for (let q = 0; q < n; q++) { const o = q * 9, ax = T[o + 3], ay = T[o + 4], az = T[o + 5], bx = T[o + 6], by = T[o + 7], bz = T[o + 8], fl = hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2; if (fl < 1e-7) continue; const m = max(1, min(32, ceil(max(hypot(ax, ay, az), hypot(bx, by, bz), hypot(bx - ax, by - ay, bz - az)) / h)));
    for (let i = 0; i < m; i++) for (let j = 0; j < m - i; j++) for (const e of i + j < m - 1 ? [1 / 3, 2 / 3] : [1 / 3]) { const u = (i + e) / m, v = (j + e) / m; A.push(T[o] + ax * u + bx * v, T[o + 1] + ay * u + by * v, T[o + 2] + az * u + bz * v, fl / (m * m)); } }
  return (S.giF[g] = new Float32Array(A));
}
function netz(c, f) {
  const X = c.X, k = X && !X.e ? X.k : 1, P = flecken(c.shape, k), s = SG, fl = 255 * k * k * 1.15 / (s * s);
  for (let i = 0; i < P.length; i += 4) { let x = P[i], y = P[i + 1], z = P[i + 2]; if (X) { if (X.e) { const e = X.e, a = x, b = y, q = z; x = e[0] * a + e[3] * b + e[6] * q + e[9]; y = e[1] * a + e[4] * b + e[7] * q + e[10]; z = e[2] * a + e[5] * b + e[8] * q + e[11]; } else { const a = x, q = z; x = X.x + (a * X.c + q * X.s) * k; z = X.z + (-a * X.s + q * X.c) * k; y = X.y + y * X.ky; } }
    const u = floor((x - X0) / s), v = floor((y - Y0) / s), w = floor((z - Z0) / s); if (u < 0 || w < 0 || v < 0 || u >= B || w >= B || v >= NY) continue; if (v < jLo) jLo = v; if (v > jHi) jHi = v; setz((w * NY + v) * B + u, ceil(P[i + 3] * fl), f); }
}
/** ausweiten: jeder Würfel übernimmt das Größte aus r Nachbarn je Richtung */
function weiten(A, H, r, schritt, j0, j1) { for (let k = 0; k < B; k++) for (let j = j0; j <= j1; j++) for (let i = 0, o = (k * NY + j) * B; i < B; i++, o++) { const n = schritt === 1 ? i : schritt === B ? j - j0 : k, m = schritt === B ? j1 - j0 + 1 : B; let v = 0; for (let q = max(-r, -n), e = min(r, m - 1 - n); q <= e; q++) if (A[o + q * schritt]) { v = 1; break; } H[o] = v; } }

export class Indirekt {
  constructor(renderer, schatten) { this.r = renderer; this.gl = renderer.getContext(); this.schatten = schatten; this.an = false; this.zeit = 0; this.zugesagt = new Set(); this.probe = { bau: 0, auf: 0, frisch: 0 }; this.stufen = STUFEN; }

  _tex3(w, h, d, f, stand) { const gl = this.gl, st = this.r.state, t = gl.createTexture(); st.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, f, w, h, d); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, a, b); st.unbindTexture(); const p = this.r.properties.get(stand); p.__webglTexture = t; p.__webglInit = true; return t; }
  _hoch3(t, x, y, z, w, h, d, f, daten) { const gl = this.gl, st = this.r.state; st.bindTexture(gl.TEXTURE_3D, t); this._packung(); gl.texSubImage3D(gl.TEXTURE_3D, 0, x, y, z, w, h, d, f, gl.UNSIGNED_BYTE, daten); st.unbindTexture(); }
  _packung() { const gl = this.gl; gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); }
  /** Speicher auf der Grafikkarte anlegen (einmal) */
  _anlegen() {
    if (this.pool) return; const gl = this.gl, T = () => ({ value: null }), V = (n) => ({ value: new THREE['Vector' + n]() }), U = (v) => ({ value: v }); this.sFein = stell(); this.sGrob = stell(); this.sAuf = stell(); this.sPal = stell();
    this.tFein = this._tex3(256, 128, 256, gl.RG8, this.sFein); this.tGrob = this._tex3(256, 64, 256, gl.RG8, this.sGrob); this.sIdx = stell(); this.tIdx = this._tex3(128, 96, 128, gl.RGBA8, this.sIdx); STUFEN[0].t = this.tFein; STUFEN[1].t = this.tGrob;
    const flach = (w, h, f, stand) => { const st = this.r.state, t = gl.createTexture(); st.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); for (const a of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, a, gl.NEAREST); st.unbindTexture(); const p = this.r.properties.get(stand); p.__webglTexture = t; p.__webglInit = true; return t; };
    this.tAuf = flach(AW, AH * 2, gl.RGBA32F, this.sAuf); this.tPal = flach(256, 1, gl.RGBA8, this.sPal); this.auf = new Float32Array(AW * AH * 2 * 4);
    const nah = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false };
    this.pool = new THREE.WebGLRenderTarget(1024, 512, nah); this.strahlen = new THREE.WebGLRenderTarget(AW * 8, AH * 6, nah); this.werk = new THREE.WebGLRenderTarget(AW, AH, { ...nah, count: 3 }); this.ego = new THREE.WebGLRenderTarget(1, 1, { ...nah, count: 2 }); this.himmel = new THREE.WebGLRenderTarget(64, 64, { ...nah, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.uGi = U(TEIL.uGi); const gem = { uFein: U(this.sFein), uGrob: U(this.sGrob), uGiIdx: U(this.sIdx), uGiPool: U(this.pool.texture), uGi: this.uGi };
    this.sSpur = new Schritt(SPUR, { ...gem, uAuftrag: U(this.sAuf), uPalette: U(this.sPal), uHimmel: U(this.himmel.texture), uSch: U(TEIL.uSch), uSchR: U(TEIL.uSchR), uSchK: U(TEIL.uSchK), uSchG: U(TEIL.uSchG), uSonne: V(3), uSonnenlicht: V(3), uMitSonne: U(1), uOben: U(1e9), uReihen: (this.uReihen = U(1)) });
    this.sSumme = new Schritt(SUMME, { uAuftrag: U(this.sAuf), uStrahlen: U(this.strahlen.texture), uGiPool: gem.uGiPool, uGiIdx: gem.uGiIdx, uReihen: this.uReihen });
    this.sFlaechen = new Schritt(FLAECHEN, { ...gem, uTief: T(), uGr: V(4), uP: U(new THREE.Vector4()), uZuWelt: U(new THREE.Matrix4()), uNr: U(0) }); this.sEgo = new Schritt(EGO, { ...gem, uOrt: V(3), uBlick: V(3) });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(AW * AH * 3), 3)); this.punkte = new THREE.Points(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: ABLAGE_VS, fragmentShader: ABLAGE_FS, uniforms: { uAuftrag: U(this.sAuf), uT0: U(this.werk.textures[0]), uT1: U(this.werk.textures[1]), uT2: U(this.werk.textures[2]) }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false })); this.punkte.frustumCulled = false; this.kam = new THREE.Camera();
    this.px = new Int32Array(MAX); this.py = new Int32Array(MAX); this.pz = new Int32Array(MAX); this.ps = new Uint8Array(MAX); this.nr = new Uint16Array(MAX); this.gen = new Uint16Array(MAX); this.belegt = new Uint8Array(MAX); this.sp = new Uint16Array(MAX); this.letzt = new Int32Array(MAX);
    for (const L of STUFEN) L.idx = new Uint32Array(128 * L.py * 128);
    for (const rt of [this.pool, this.werk, this.strahlen, this.ego, this.himmel]) this.r.initRenderTarget(rt);
    for (const x of [this.sSpur, this.sSumme, this.sFlaechen, this.sEgo]) x.vorab(this.r); vorab(this.r, this.punkte, new THREE.Camera());
  }

  /** beim Kartenstart. welt: Kollisionswelt, gelaende: Höhenfeld, atmo: Himmel, sonne: Richtungslicht */
  einrichten({ scene, welt, gelaende, atmo, wasser = -1e9 }) {
    if (!this.gl.getExtension('EXT_color_buffer_float') || this.gl.getParameter(this.gl.MAX_DRAW_BUFFERS) < 3) return this.aus();   // sehr alte Grafikkarte: Licht wie bisher aus dem Himmelsbild
    this._anlegen(); this.scene = scene; this.welt = welt; this.T = gelaende; this.atmo = atmo; this.wasser = wasser; this.an = true; this.schatten.giAn = true; this.schatten.giNeu = true;
    this.frei = new Int32Array(MAX); for (let i = 0; i < MAX - 1; i++) this.frei[i] = MAX - 1 - i; this.nFrei = MAX - 1; this.belegt.fill(0); this.letzt.fill(-1); this.hoechst = 1; this.zeiger = 1; this.frisch = []; this.fk = 0; this.fertig = []; this.schmutz = new Map(); this.nrBild = 0; this.nah = this.nah || new Int32Array(MAX); this.nNah = this.nahZ = 0; this.nahBild = -99; this.nahOrt = new THREE.Vector3(1e9, 0, 0); this.blick = new THREE.Quaternion();
    this.pal = new Uint8Array(1024); this.palN = [8, 128]; this.palK = new Map(); this.palNeu = true; this.version = (this.version || 0) + 1; this._palette(1, [0.075, 0.13, 0.03]);
    for (const L of STUFEN) { L.idx.fill(0); L.sp = Array.from({ length: 256 }, (_, i) => ({ i, cx: 1e9, cz: 1e9, y0: 1e9, offen: 0 })); L.gilt = null; L.ziel = null; L.bau = []; }
    TEIL.uGi.fill(0); this._himmel(); const c = atmo.sunCol, k = 0.82; this.sSpur.u.uSonne.value.copy(atmo.sunDir); this.sSpur.u.uSonnenlicht.value.set(c.r * k, c.g * k, c.b * k); welt.melden = (o) => this.melden(o); this.zugesagt.clear();
  }
  aus() { this.an = false; this.schatten.giAn = false; TEIL.uGi.fill(0); if (this.welt) this.welt.melden = null; this.welt = this.T = this.scene = null; }
  _himmel() {
    const e = this.atmo.envMap, H = e.image.height, mip = Math.log2(H) - 2, r = this.r; const s = new Schritt(`#define CUBEUV_TEXEL_WIDTH ${1 / (3 * max(2 ** mip, 112))}\n#define CUBEUV_TEXEL_HEIGHT ${1 / H}\n#define CUBEUV_MAX_MIP ${mip.toFixed(1)}\n${HIMMEL}`, { envMap: { value: e }, uStark: { value: this.scene.environmentIntensity } }), z = r.getRenderTarget(); s.rechne(r, this.himmel);
    const b = new Uint16Array(64 * 64 * 4), h = THREE.DataUtils.fromHalfFloat; r.readRenderTargetPixels(this.himmel, 0, 0, 64, 64, b); r.setRenderTarget(z); s.weg(); let W = 0, L = 0, X = 0, Y = 0, Z = 0;
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { let x = (i + 0.5) / 32 - 1, z = (j + 0.5) / 32 - 1; const y = 1 - abs(x) - abs(z); if (y < 0) { const a = x; x = (1 - abs(z)) * (a >= 0 ? 1 : -1); z = (1 - abs(a)) * (z >= 0 ? 1 : -1); } const l = hypot(x, y, z), w = 1 / (l * l * l), o = (j * 64 + i) * 4, v = (h(b[o]) * 0.2126 + h(b[o + 1]) * 0.7152 + h(b[o + 2]) * 0.0722) * w; W += w; L += v; X += v * x / l; Y += v * y / l; Z += v * z / l; }
    TEIL.uGiH.set([X / L, Y / L, Z / L, L / W]);
  }

  /** Farbe (linear) -> Nummer in der Palette; boden: eigener Bereich, dort zeigt die Fläche immer nach oben */
  _palette(i, c) { this.pal[i * 4] = min(255, c[0] * 255 + 0.5); this.pal[i * 4 + 1] = min(255, c[1] * 255 + 0.5); this.pal[i * 4 + 2] = min(255, c[2] * 255 + 0.5); this.pal[i * 4 + 3] = 255; this.palNeu = true; return i; }
  _nummer(r, g, b, boden) {
    const q = (v) => Math.round(sqrt(max(0, min(1, v))) * 18), k = (q(r) * 400 + q(g) * 20 + q(b)) * 2 + (boden ? 1 : 0); let n = this.palK.get(k); if (n !== undefined) return n; const z = boden ? 1 : 0;
    if (this.palN[z] < (boden ? 256 : 128)) n = this._palette(this.palN[z]++, [r, g, b]); else { let bd = 1e9; for (let i = boden ? 128 : 8; i < (boden ? 256 : 128); i++) { const d = abs(this.pal[i * 4] / 255 - r) + abs(this.pal[i * 4 + 1] / 255 - g) + abs(this.pal[i * 4 + 2] / 255 - b); if (d < bd) { bd = d; n = i; } } }
    this.palK.set(k, n); return n;
  }
  _farbe(c) {
    if (c.giV === this.version) return c.giN; c.giV = this.version; if (c.leaf || c.mat === MAT.foliage) return (c.giN = 1); const o = _c.set(c.farbe ?? c.mat.puff ?? 0x999999), t = c.surf !== undefined && c.surf >= 0 ? surfaceTint(c.surf) : null;
    if (t && t.mean) { if (c.farbe === undefined) o.setRGB(t.mean[0], t.mean[1], t.mean[2]); else o.lerp(_d.setRGB(t.mean[0], t.mean[1], t.mean[2]), t.abs || 0); } const m = min(1, 0.72 / max(o.r, o.g, o.b, 0.01)); return (c.giN = this._nummer(o.r * m, o.g * m, o.b * m, false));
  }

  /** eine Spalte füllen: Würfel und Messpunkte */
  _baue(L, cx, cz) {
    const { s, km, ny, py, ps } = L, T = this.T, y0 = L.ziel.y0, sp = L.sp[(cz & 15) * 16 + (cx & 15)], gr = s === 1; NY = ny + 2 * RAND; SG = s; X0 = cx * km - RAND * s; Z0 = cz * km - RAND * s; Y0 = y0 - RAND * s; const n = B * NY * B; DI.fill(0, 0, n); BE.fill(0, 0, n); jLo = NY; jHi = 0;
    // Erdboden
    const raster = gr ? 2 : 4; let f = 128;
    for (let k = 0; k < B; k++) for (let i = 0; i < B; i++) {
      const x = X0 + (i + 0.5) * s, z = Z0 + (k + 0.5) * s, h = T ? T.heightAt(x, z) : -1e9; if (k % raster === 0 && i % raster === 0 || h < this.wasser) f = h < this.wasser ? this._nummer(0.02, 0.035, 0.04, true) : this._bodenfarbe(x, z, h); FB[k * B + i] = f; const ff = k % raster && FB[(k - k % raster) * B + i - i % raster] && h >= this.wasser ? FB[(k - k % raster) * B + i - i % raster] : f;
      const t = (h - Y0) / s, j1 = min(NY, floor(t)); let o = k * NY * B + i; for (let j = 0; j < j1; j++, o += B) { DI[o] = 255; BE[o] = 255; FA[o] = ff; } if (t > 0 && j1 < NY) { const r = t - floor(t); if (r > 0.03) { DI[o] = BE[o] = ceil(r * 255); FA[o] = ff; } if (j1 < jLo) jLo = max(0, j1); if (j1 > jHi) jHi = j1; }
    }
    // Bauten, Felsen, Fahrzeuge, Baumkronen
    this.welt.query(X0, Z0, X0 + B * s, Z0 + B * s, LISTE); const yo = Y0 + NY * s;
    for (const c of LISTE) { if (c.removed || c.licht || c.mat === MAT.glass || c.mat === MAT.water || !(c.leaf || c.bullet) || c.maxX < X0 || c.minX > X0 + B * s || c.maxZ < Z0 || c.minZ > Z0 + B * s || c.minY > yo || c.maxY < Y0) continue; const fa = this._farbe(c); if (c.type === 0) prisma(c, fa); else if (c.type === 2) netz(c, fa); else if (fa !== 1) zylinder(c, fa, 1); else if (gr) zylinder(c, 1, 0.42); }
    jLo = max(0, jLo - 3); jHi = min(NY - 1, jHi + 3);
    // Würfel hochladen (in der Höhe umlaufend)
    const M = gr ? 3 : 2; { const E = LEER[0]; let top = 0; for (let k = 0, e = 0; k < 16; k++) for (let j = 0; j < ny; j++) { let o = ((k + RAND) * NY + j + RAND) * B + RAND; for (let i = 0; i < 16; i++, o++, e++) if (DI[o]) { E[e] = 0; if (j >= top) top = j + 1; } else E[e] = 1; } sp.oben = y0 + top * s; }
    for (let m = 1; m <= M; m++) { const E = LEER[m - 1], F = LEER[m], n1 = 16 >> (m - 1), y1 = ny >> (m - 1), n2 = n1 >> 1, y2 = y1 >> 1; for (let k = 0, f = 0; k < n2; k++) for (let j = 0; j < y2; j++) for (let i = 0; i < n2; i++, f++) { const e = (2 * k * y1 + 2 * j) * n1 + 2 * i, z = y1 * n1; F[f] = E[e] & E[e + 1] & E[e + n1] & E[e + n1 + 1] & E[e + z] & E[e + z + 1] & E[e + z + n1] & E[e + z + n1 + 1]; } }
    const yb = (y0 / s) & (ny - 1), leer = (i, j, k) => { for (let m = M; m > 0; m--) if (LEER[m][((k >> m) * (ny >> m) + (j >> m)) * (16 >> m) + (i >> m)]) return m; return 0; };
    for (let k = 0; k < 16; k++) for (let j = 0; j < ny; j++) { let o = ((k + RAND) * NY + j + RAND) * B + RAND, q = ((k * ny + ((yb + j) & (ny - 1))) * 16) * 2; for (let i = 0; i < 16; i++, o++) { HOCH[q++] = DI[o]; HOCH[q++] = DI[o] ? FA[o] : leer(i, j, k); } }
    this._hoch3(L.t, (cx & 15) * 16, 0, (cz & 15) * 16, 16, ny, 16, this.gl.RG, HOCH);
    // Wo braucht es Messpunkte? Nahe an Flächen und in niedrigen Räumen
    const grenze = gr ? 40 : 115; for (let k = 0; k < B; k++) for (let j = jLo; j <= jHi; j++) for (let i = 0, o = (k * NY + j) * B; i < B; i++, o++) NA[o] = DI[o] >= grenze ? 1 : 0;
    weiten(NA, NB, 2, 1, jLo, jHi); weiten(NB, NA, 2, B, jLo, jHi); weiten(NA, NB, 2, B * NY, jLo, jHi);
    const iy0 = y0 / ps, neu = !(sp.cx === cx && sp.cz === cz), sn = (L.ab ? 256 : 0) + sp.i; sp.cx = cx; sp.cz = cz; sp.y0 = y0; sp.gen = (sp.gen || 0) + 1; sp.offen = 0;
    for (let c = 0; c < 8; c++) for (let a = 0; a < 8; a++) {
      const i = RAND + 2 * a, k = RAND + 2 * c, ix = cx * 8 + a, iz = cz * 8 + c; let decke = -1;   // unterste feste Schicht über dem Punkt
      for (let b = py - 1, jv = NY - 1; b >= 0; b--) {
        const j = RAND + 2 * b, o = (k * NY + j) * B + i, t = ((iz & 127) * py + ((iy0 + b) & (py - 1))) * 128 + (ix & 127), alt = L.idx[t]; let ja = false;
        if (!gr) for (; jv > j; jv--) if (DI[(k * NY + jv) * B + i] >= 115) decke = jv;
        if (j >= jLo && j <= jHi && DI[o] < 115) { ja = NB[o] === 1; if (!ja && decke > 0 && decke - j < 14) { let u = j; while (u > max(0, decke - 15) && DI[(k * NY + u) * B + i] < 115) u--; ja = u > decke - 15; } }
        const gleich = alt && !neu && this.px[alt] === ix && this.py[alt] === iy0 + b && this.pz[alt] === iz;
        if (alt && !(gleich && ja)) { this._freigeben(alt); L.idx[t] = 0; }
        if (ja && !(gleich && ja)) { if (this.nFrei <= 0) continue; const p = this.frei[--this.nFrei]; this.px[p] = ix; this.py[p] = iy0 + b; this.pz[p] = iz; this.ps[p] = L.ab ? 1 : 0; this.nr[p] = 0; this.belegt[p] = 1; this.sp[p] = sn; if (p >= this.hoechst) this.hoechst = p + 1; L.idx[t] = p; this.frisch.push(p, this.gen[p]); sp.offen++; }
        else if (ja && this.nr[alt] === 0) sp.offen++;   // wartet noch auf das erste Licht
      }
    }
    this._verzeichnis(L, sp); this.probe.bau++;
  }
  _freigeben(p) { this.belegt[p] = 0; this.gen[p]++; this.frei[this.nFrei++] = p; }
  /** Verzeichnis einer Spalte hochladen; Messpunkte ohne Licht bleiben unsichtbar */
  _verzeichnis(L, sp) {
    const { py, ab } = L, H = HIDX, tx = (sp.cx & 15) * 8, tz = (sp.cz & 15) * 8; let q = 0; for (let c = 0; c < 8; c++) for (let b = 0; b < py; b++) for (let a = 0, t = ((tz + c) * py + b) * 128 + tx; a < 8; a++, t++) { const v = L.idx[t], z = v && this.nr[v] ? v : 0; H[q++] = z & 255; H[q++] = (z >> 8) & 255; H[q++] = z >> 16; H[q++] = 255; }
    this._hoch3(this.tIdx, tx, ab, tz, 8, py, 8, this.gl.RGBA, H);
  }
  _bodenfarbe(x, z, h) { const k = `${Math.round(x)},${Math.round(z)}`; let n = this.palK.get(k); if (n !== undefined) return n; const T = this.T, c = _c.set(T.colorFn(x, z, h, T.slopeAt ? T.slopeAt(x, z) : 0)); 
    // dieselbe Umrechnung wie im Bodenstoff (surface.js, 'terrain'): aus der gemalten Grundfarbe wird die wirkliche Helligkeit von Gras und Erde
    const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11, g = max(0, min(1, (c.g - max(c.r, c.b)) * 6)), m = (v, w) => { const e = (l + (v - l) * 0.62) * 0.62; return e + (e * 0.7 * 0.3 + l * w * 0.7 - e) * g; };
    n = this._nummer(m(c.r, 0.38), m(c.g, 0.418), m(c.b, 0.166), true); if (this.palK.size > 60000) this.palK.clear(); this.palK.set(k, n); return n; }

  /** Etwas ist dazugekommen oder verschwunden */
  melden(c) {
    if (!this.an || c.mat === MAT.glass || !(c.leaf || c.bullet || c.removed)) return; const a = c.maxX - c.minX, b = c.maxY - c.minY, d = c.maxZ - c.minZ; if (a * b + b * d + a * d < 0.8) return;
    const jetzt = performance.now(); for (const L of STUFEN) { if (L.ab && a * b + b * d + a * d < 2.5) continue; const e = L.s * RAND; for (let z = floor((c.minZ - e) / L.km); z <= floor((c.maxZ + e) / L.km); z++) for (let x = floor((c.minX - e) / L.km); x <= floor((c.maxX + e) / L.km); x++) { const s = L.sp[(z & 15) * 16 + (x & 15)]; if (s.cx === x && s.cz === z) this.schmutz.set((L.ab ? 256 : 0) + s.i, { L, s, x, z, t: jetzt, o: [(c.minX + c.maxX) / 2, (c.minY + c.maxY) / 2, (c.minZ + c.maxZ) / 2] }); } }
  }
  /** Messpunkte rund um eine Änderung sollen schnell umlernen */
  _wecken(o, r) { const r2 = r * r; for (let p = 1; p < this.hoechst; p++) if (this.belegt[p] && this.nr[p] > 5) { const ps = STUFEN[this.ps[p]].ps, x = this.px[p] * ps - o[0], y = this.py[p] * ps - o[1], z = this.pz[p] * ps - o[2]; if (x * x + y * y + z * z < r2) this.nr[p] = 5; } }

  /** vor jedem Bild: Raster nachführen (kostet Rechenzeit nur, wenn sich etwas bewegt hat) */
  folge(cam) {
    if (!this.an) return; const p = cam.position, t0 = performance.now(); let grenze = 1.6;
    for (const L of STUFEN) {
      const fx = p.x / L.km, fz = p.z / L.km, Z = L.ziel; let cx = Z ? Z.cx : 1e9, cz = Z ? Z.cz : 1e9, y0 = Z ? Z.y0 : 1e9; if (abs(fx - cx) > 0.8) cx = Math.round(fx); if (abs(fz - cz) > 0.8) cz = Math.round(fz); if (abs(p.y - (y0 + L.hoch / 2)) > L.hoch * 0.24) y0 = Math.round((p.y - L.hoch / 2 + (L.ab ? 8 : 2)) / L.dy) * L.dy;
      if (Z && cx === Z.cx && cz === Z.cz && y0 === Z.y0) continue;
      L.ziel = { cx, cz, y0 }; const neu = [(cx - 8) * L.km, y0, (cz - 8) * L.km, (cx + 8) * L.km, y0 + L.hoch, (cz + 8) * L.km], g = L.gilt; if (g) { for (let i = 0; i < 3; i++) { g[i] = max(g[i], neu[i]); g[i + 3] = min(g[i + 3], neu[i + 3]); } if (g[0] >= g[3] || g[1] >= g[4] || g[2] >= g[5]) L.gilt = null; } L.neu = neu;
      L.bau.length = 0; for (let z = cz - 8; z < cz + 8; z++) for (let x = cx - 8; x < cx + 8; x++) { const s = L.sp[(z & 15) * 16 + (x & 15)]; if (s.cx !== x || s.cz !== z || s.y0 !== y0) L.bau.push([(x + 0.5 - fx) ** 2 + (z + 0.5 - fz) ** 2, x, z]); } L.bau.sort((a, b) => b[0] - a[0]); this._grenzen();
    }
    if (!STUFEN[0].gilt || !STUFEN[1].gilt) grenze = 9; if (this.grenze) grenze = this.grenze;   // Kartenstart oder weiter Sprung: zügig aufbauen
    for (const L of [STUFEN[1], STUFEN[0]]) while (L.bau.length && performance.now() - t0 < grenze) { const [, x, z] = L.bau.pop(); this._baue(L, x, z); if (!L.bau.length) { L.gilt = L.neu.slice(); this._grenzen(); if (L.ab) this._oben(); } }
    if (this.schmutz.size && performance.now() - t0 < grenze) for (const [k, d] of this.schmutz) { if (t0 - d.t < (d.L.ab ? 700 : 180)) continue; this.schmutz.delete(k); if (d.s.cx === d.x && d.s.cz === d.z && d.L.ziel) { this._baue(d.L, d.x, d.z); if (d.L.ab) this._oben(); else { this._wecken(d.o, 9); this.schatten.giNeu = true; } } break; }
  }
  /** alles rund um die Kamera sofort aufbauen (Kartenstart, Einsatz an anderer Stelle): dauert einen Augenblick, dafür stimmt das Licht vom ersten Bild an */
  sofort(cam) { if (!this.an) return 0; const t = performance.now(); this.grenze = 1e9; this.folge(cam); this.grenze = 0; this.vor = 90; return performance.now() - t; }
  /** höchster Bau im Umkreis: Strahlen, die darüber nach oben fliegen, sind im Himmel */
  _oben() { let o = -1e9; for (const s of STUFEN[1].sp) if (s.oben > o) o = s.oben; this.oben = o; }
  _grenzen() { STUFEN.forEach((L, i) => { const g = L.gilt || [0, 0, 0, 0, 0, 0]; TEIL.uGi.set([g[0], g[1], g[2]], i * 8); TEIL.uGi.set([g[3], g[4], g[5]], i * 8 + 4); }); }

  _umkreis(p) {
    const N = this.nah, b = _r; let n = 0; b.set(0, 0, -1).applyQuaternion(this.blick); for (let s = 1; s < this.hoechst; s++) if (this.belegt[s] && this.nr[s] < 130) { const L = STUFEN[this.ps[s]], x = this.px[s] * L.ps - p.x, y = this.py[s] * L.ps - p.y, z = this.pz[s] * L.ps - p.z, d = x * x + y * y + z * z, r = L.ab ? 26 : x * b.x + y * b.y + z * b.z > 0 ? 15 : 8; if (d < r * r) N[n++] = s; }
    this.nNah = n; this.nahBild = this.nrBild; this.nahOrt.copy(p); if (this.nahZ >= n) this.nahZ = 0;
  }
  /** Aufträge für dieses Bild: erst Messpunkte ohne Licht, dann die, die noch Strahlen brauchen (nah am Spieler mehr) */
  _auftraege(K, p) {
    const A = this.auf, F = this.frisch, nr = this.nrBild; let n = 0;
    const setze = (s) => { const L = STUFEN[this.ps[s]], x = n % AW, y = floor(n / AW), o = (y * 2 * AW + x) * 4, q = o + AW * 4, k = this.nr[s]; A[o] = this.px[s] * L.ps + L.s / 2; A[o + 1] = this.py[s] * L.ps + L.s / 2; A[o + 2] = this.pz[s] * L.ps + L.s / 2; A[o + 3] = this.ps[s]; A[q] = s; A[q + 1] = k; A[q + 2] = max(1.7 / (k + 1.7), 1 / 72);   // jüngere Durchgänge zählen mehr: Die ersten kannten das mehrfach geworfene Licht noch nicht
       this.letzt[s] = nr; this.nr[s] = k + 1; n++; if (!k) { const S = STUFEN[this.sp[s] >> 8].sp[this.sp[s] & 255]; if (--S.offen === 0) this.fertig.push(this.sp[s]); } };
    while (n < K && this.fk < F.length) { const s = F[this.fk], g = F[this.fk + 1]; this.fk += 2; if (this.belegt[s] && this.gen[s] === g && this.nr[s] === 0) setze(s); } if (this.fk >= F.length) { F.length = 0; this.fk = 0; } else if (this.fk > 40000) { this.frisch = F.slice(this.fk); this.fk = 0; }
    this.probe.frisch = (F.length - this.fk) / 2;
    // dann rund um den Spieler (vor allem in Blickrichtung), der Rest reihum
    const N = this.nah; if (nr - this.nahBild > 45 || p.distanceTo(this.nahOrt) > 1.5) this._umkreis(p); { let i = 0; const M = this.nNah, ziel = n + (K - n) * 0.75; for (; i < M && n < ziel; i++) { this.nahZ = (this.nahZ + 1) % M; const s = N[this.nahZ]; if (this.belegt[s] && this.nr[s] && this.nr[s] < 130 && this.letzt[s] !== nr) setze(s); } }
    let z = this.zeiger; const H = this.hoechst; for (let i = 0; i < 30000 && i < H && n < K; i++) { if (++z >= H) z = 1; const k = this.nr[z]; if (this.belegt[z] && k > 0 && k < 44 && this.letzt[z] !== nr) setze(z); } this.zeiger = z;
    for (let i = n; i % AW; i++) A[(floor(i / AW) * 2 + 1) * AW * 4 + (i % AW) * 4] = 0;   // Rest der letzten Zeile leer
    return n;
  }

  /** Strahlen verfolgen und die Messpunkte auf den neuesten Stand bringen */
  _sammeln(cam) {
    const r = this.r, gl = this.gl, st = r.state; this.nrBild++; this.probe.auf = 0;
    if (STUFEN[1].gilt && STUFEN[0].gilt) {
      if (this.palNeu) { st.bindTexture(gl.TEXTURE_2D, this.tPal); this._packung(); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pal); st.unbindTexture(); this.palNeu = false; }
      this.blick.copy(cam.quaternion); const n = this._auftraege(this.frisch.length > this.fk + 4000 ? 4096 : this.menge || 2048, cam.position); this.probe.auf = n;
      if (n) {
        const z = ceil(n / AW); st.bindTexture(gl.TEXTURE_2D, this.tAuf); this._packung(); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, AW, z * 2, gl.RGBA, gl.FLOAT, this.auf); st.unbindTexture();
        this.sSpur.u.uMitSonne.value = this.schatten.an ? 1 : 0; this.uReihen.value = z; this.sSpur.u.uOben.value = this.oben; this.strahlen.viewport.set(0, 0, AW * 8, z * 6); this.sSpur.rechne(r, this.strahlen); this.werk.viewport.set(0, 0, AW, z); this.sSumme.rechne(r, this.werk); this.punkte.geometry.setDrawRange(0, n); r.setRenderTarget(this.pool); r.render(this.punkte, this.kam);
        for (const k of this.fertig) { const L = STUFEN[k >> 8], s = L.sp[k & 255]; if (s.offen === 0) this._verzeichnis(L, s); } this.fertig.length = 0;
      }
    }
  }
  /** nach dem Zeichnen der Szene (Tiefe und Schatten sind frisch): Strahlen verfolgen und das Licht für die sichtbaren Flächen auslesen */
  rechne(bild, cam, G) {
    const r = this.r; this._sammeln(cam); if (this.vor) { const m = this.menge; this.menge = 4096; for (let i = 0; i < this.vor && this.probe.auf; i++) this._sammeln(cam); this.menge = m; this.vor = 0; }   // nach einem Sprung (Einsatz): in einem Rutsch vorsammeln, das kostet einmalig rund eine Zehntelsekunde
    const w = bild.tief.width, h = bild.tief.height; if (!this.flaechen || this.flaechen.width !== w || this.flaechen.height !== h) { if (this.flaechen) { leere(r, TEIL.uGiA); leere(r, TEIL.uGiB); this.flaechen.dispose(); } this.flaechen = new THREE.WebGLRenderTarget(w, h, { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }); r.initRenderTarget(this.flaechen); }
    const F = this.sFlaechen.u; F.uTief.value = bild.tief.texture; F.uGr.value.set(w, h, 1 / w, 1 / h); F.uP.value.copy(G.uP.value); F.uZuWelt.value.copy(cam.matrixWorld); F.uNr.value = G.uNr.value; this.sFlaechen.rechne(r, this.flaechen); 
    const E = this.sEgo.u; E.uOrt.value.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(E.uBlick.value); this.sEgo.rechne(r, this.ego);
  }
  /** Für wen gilt das Licht? 0: niemand, 1: die Welt, 2: die Ego-Waffe – sie bekommt das Licht am Ort der Kamera, es liegt dann als 1 × 1 Punkt großes Bild an derselben Stelle */
  fuer(w) { TEIL.uGi[3] = w && this.an && this.flaechen && STUFEN[1].gilt ? 1 : 0; if (!TEIL.uGi[3]) return; const b = (w === 2 ? this.ego : this.flaechen).textures; zeig(this.r, TEIL.uGiA, b[0]); zeig(this.r, TEIL.uGiB, b[1]); }
}
const _c = new THREE.Color(), _d = new THREE.Color(), _r = new THREE.Vector3(), FB = new Uint8Array(B * B);
