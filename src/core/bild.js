import * as THREE from 'three';
import { TEIL, zeig, leere, RAUSCH_GLSL, LINSE_GLSL } from './geteilt.js';
import { gezeichnet, luft } from './laden.js';

// Vom gerechneten Bild zum fertigen Foto. Ablauf je Bild:
//   Szene (leicht verwackelt, HDR, mit Tiefe) + Ego-Waffe im selben Durchgang
//   -> Entfernungen in halber Größe -> Umgebungsverdeckung und Kontaktschatten (das NÄCHSTE Bild beleuchtet damit, siehe geteilt.js)
//   -> Lichtschächte in Viertelgröße (dunst.js)
//   -> zeitliche Glättung und Hochskalierung: Jedes Bild ist um Bruchteile eines Bildpunkts versetzt. Aus gut einem Dutzend Bildern entsteht so eines mit
//      viel mehr echten Abtastpunkten, in voller Bildschirmauflösung – Kanten, Gras und Laub werden ruhig und scharf, obwohl weniger Punkte gerechnet werden
//   -> Leuchten (fünf Stufen) und Belichtung (das Auge gewöhnt sich an hell und dunkel)
//   -> Entwickeln: schärfen, Objektivfehler, Filmkurve (AgX), Korn
// Die Ego-Waffe liegt im vordersten Zwanzigstel des Tiefenpuffers (depthRange): sie steckt nie in Wänden, und jeder Schritt erkennt sie an ihrer Tiefe.

const DREI = new THREE.BufferGeometry(); DREI.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const KAM = new THREE.Camera(), VS = 'in vec3 position; out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const KOPF = `precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DArray; precision highp sampler2DArrayShadow;
in vec2 vUv; layout( location = 0 ) out vec4 aus;
${RAUSCH_GLSL}
float hell( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
`;
export const VORN = 0.05;   // Anteil des Tiefenpuffers für die Ego-Waffe
/** Ein Vollbild-Durchgang */
export class Schritt {
  constructor(frag, uniforms = {}, o = {}) {
    this.u = uniforms; this.m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: KOPF + frag, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...o });
    this.q = new THREE.Mesh(DREI, this.m); this.q.frustumCulled = false;
  }
  rechne(r, ziel) { r.setRenderTarget(ziel); r.render(this.q, KAM); }
  vorab(r, leinwand = false) { vorab(r, this.q, KAM, leinwand); return this; }
  weg() { this.m.dispose(); }
}
let VORAB = null;
/** Shader schon anstoßen, bevor sie gebraucht werden: Der Treiber übersetzt sie nebenher und mehrere gleichzeitig, während der Prozessor weiterbaut. leinwand: wird direkt auf den Bildschirm gezeichnet (andere Farbraum-Fassung) */
export function vorab(r, ding, cam, leinwand = false) {
  const alt = r.getRenderTarget(); r.setRenderTarget(leinwand ? null : VORAB || (VORAB = ziel(1, 1))); ding.traverse = (f) => alles.call(ding, (o) => { if (!o.userData.nurTreffer) f(o); });   // Einzelteile der Körper werden nie gezeichnet, nur getroffen (batchbody.js)
  r.compile(ding, cam); delete ding.traverse; r.setRenderTarget(alt); r.getContext().flush();
}
const alles = THREE.Object3D.prototype.traverse;
/** warten, bis der Treiber mit dem Übersetzen fertig ist; der Browser bleibt dabei bedienbar. melde(Anteil 0…1); nach ms Millisekunden geht es auch so weiter */
export async function uebersetzt(r, melde = null, ms = 25000) {
  for (const t0 = performance.now(); performance.now() - t0 < ms;) { const P = r.info.programs; let offen = 0; for (const p of P) if (!p.isReady()) offen++; if (!offen) { for (const p of P) { p.getUniforms(); p.getAttributes(); } return; } if (melde) melde(1 - offen / P.length); await gezeichnet(); }
}
/** warten, bis die Grafikkarte alles bisher Aufgetragene gerechnet hat, ohne den Browser anzuhalten */
export async function gerechnet(r, ms = 10000) { const gl = r.getContext(), s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t0 = performance.now(); gl.flush(); do await luft(); while (gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - t0 < ms && !gl.isContextLost()); gl.deleteSync(s); }
const ziel = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });

// Entfernung in m. Hinter der Ego-Waffe steht mit Minuszeichen, wie weit die verdeckte Fläche dort vermutlich weg ist (nächster freier Nachbar):
// Bewegt sich die Waffe, ist für den frisch aufgedeckten Streifen dann schon Verdeckung und indirektes Licht da. NICHTS: tief im Inneren der Waffe
export const NICHTS = -9999;
const TIEFE = `uniform sampler2D uTiefe; uniform vec2 uNF; uniform int uTeiler;
float meter( float d ) { return 2.0 * uNF.x * uNF.y / ( uNF.y + uNF.x - ( d * 2.0 - 1.0 ) * ( uNF.y - uNF.x ) ); }
void main() {
  ivec2 g = textureSize( uTiefe, 0 ) - 1, p = ivec2( gl_FragCoord.xy ) * uTeiler; float d = texelFetch( uTiefe, min( p, g ), 0 ).r; if ( d >= ${VORN.toFixed(3)} ) { aus = vec4( meter( d ), 0.0, 0.0, 1.0 ); return; }
  float R = 5.0, b = 2.0; for ( int r = 0; r < 5; r ++ ) {
    for ( int i = 0; i < 8; i ++ ) { float a = ( float( i ) + float( r & 1 ) * 0.5 ) * 0.7853982; ivec2 q = p + ivec2( vec2( cos( a ), sin( a ) ) * R ); if ( any( lessThan( q, ivec2( 0 ) ) ) || any( greaterThan( q, g ) ) ) continue; float e = texelFetch( uTiefe, q, 0 ).r; if ( e >= ${VORN.toFixed(3)} ) b = min( b, e ); }
    if ( b < 1.5 ) break; R *= 2.0;
  }
  aus = vec4( b < 1.5 ? - meter( b ) : ${NICHTS.toFixed(1)}, 0.0, 0.0, 1.0 );
}`;

/** Ort im Kameraraum aus Bildpunkt und Entfernung. uP: 1/P00, 1/P11, P02, P12 (die letzten beiden enthalten das Verwackeln) */
export const ORT_GLSL = 'uniform vec4 uP; vec3 ort( vec2 uv, float z ) { return vec3( ( uv * 2.0 - 1.0 + uP.zw ) * uP.xy * z, - z ); }';

// Umgebungsverdeckung nach dem Horizontverfahren (GTAO, Jimenez 2016): in zwei Richtungen je Bildpunkt wird gesucht, wie hoch die Umgebung über die Fläche ragt.
// Dazu Kontaktschatten: ein kurzer Strahl zur Sonne durch das Tiefenbild findet die feinen Schatten, für die die Schattenkarte zu grob ist (Halme, Steinchen, Schraubenköpfe)
const AO = `uniform sampler2D uTief, uAlt; uniform mat4 uZurueck; uniform vec2 uP2; uniform vec4 uGr; uniform vec3 uSonne; uniform float uNr, uRad, uNeu, uKontakt;
${ORT_GLSL}
const float PI = 3.14159265, HP = 1.57079633;
float tf( vec2 uv ) { return textureLod( uTief, uv, 0.0 ).r; }
void main() {
  float z = tf( vUv ); if ( z < ${(NICHTS + 1).toFixed(1)} || z > 260.0 ) { aus = vec4( 1.0, 1.0, max( z, 0.0 ), 1.0 ); return; } z = abs( z );
  vec3 p = ort( vUv, z ); vec2 px = uGr.zw;
  // Flächenrichtung aus den Nachbarn: je Achse der Nachbar mit dem kleineren Tiefensprung (sonst runden sich Kanten)
  float zl = abs( tf( vUv - vec2( px.x, 0.0 ) ) ), zr = abs( tf( vUv + vec2( px.x, 0.0 ) ) ), zu = abs( tf( vUv - vec2( 0.0, px.y ) ) ), zo = abs( tf( vUv + vec2( 0.0, px.y ) ) );
  vec3 dx = abs( zl - z ) < abs( zr - z ) ? p - ort( vUv - vec2( px.x, 0.0 ), zl ) : ort( vUv + vec2( px.x, 0.0 ), zr ) - p, dy = abs( zu - z ) < abs( zo - z ) ? p - ort( vUv - vec2( 0.0, px.y ), zu ) : ort( vUv + vec2( 0.0, px.y ), zo ) - p;
  vec3 n = normalize( cross( dx, dy ) ), v = normalize( - p );
  float r1 = ign( gl_FragCoord.xy, mod( uNr, 64.0 ) ), r2 = ign( gl_FragCoord.yx + 17.0, mod( uNr, 61.0 ) ), sicht = 0.0, R = min( uRad * uP2.y * 0.5 * uGr.y / z, 0.12 * uGr.y );
  if ( R < 1.5 ) sicht = 1.0; else {
    for ( int s = 0; s < 2; s ++ ) {
      float phi = ( float( s ) + r1 ) * HP; vec2 om = vec2( cos( phi ), sin( phi ) ); vec3 d3 = vec3( om, 0.0 ), quer = d3 - dot( d3, v ) * v, ax = normalize( cross( d3, v ) ), pn = n - ax * dot( n, ax ); float pl = length( pn ), cn = clamp( dot( pn, v ) / max( pl, 1e-4 ), 0.0, 1.0 ), nn = sign( dot( quer, pn ) ) * acos( cn );
      float h[ 2 ];
      for ( int q = 0; q < 2; q ++ ) {
        float se = q == 0 ? - 1.0 : 1.0, tief = cos( nn + se * HP ), hc = tief;
        for ( int t = 0; t < 4; t ++ ) {
          float f = ( float( t ) + r2 ) * 0.25; f = max( f * f, 1.4 / R * ( 1.0 + float( t ) * 0.5 ) ); vec2 uv = vUv + om * se * f * R * px; float sz = tf( uv ); if ( sz < 0.0 ) continue;
          vec3 d = ort( uv, sz ) - p; float l = length( d ), w = clamp( 1.6 - 1.6 * l / uRad, 0.0, 1.0 ); w *= clamp( 1.0 - ( z - sz - uRad * 0.55 ) / ( uRad * 0.6 ), 0.0, 1.0 );   // dünne Dinge weit davor (Halme, Zäune) verdecken nicht die ganze Umgebung
          hc = max( hc, mix( tief, dot( d / max( l, 1e-4 ), v ), w ) );
        }
        h[ q ] = se * acos( clamp( hc, - 1.0, 1.0 ) );
      }
      float h0 = nn + max( h[ 0 ] - nn, - HP ), h1 = nn + min( h[ 1 ] - nn, HP );
      sicht += pl * ( cn + 2.0 * h0 * sin( nn ) - cos( 2.0 * h0 - nn ) + cn + 2.0 * h1 * sin( nn ) - cos( 2.0 * h1 - nn ) ) * 0.25;
    }
    sicht = clamp( sicht * 0.5, 0.0, 1.0 ); sicht = mix( sicht, 1.0, smoothstep( 90.0, 180.0, z ) );
  }
  float kontakt = 1.0;
  if ( uKontakt > 0.0 && z < 45.0 && dot( n, uSonne ) > 0.02 ) {
    float len = clamp( z * 0.045, 0.10, 0.55 ); vec3 a = p + n * ( 0.004 + 0.0022 * z );
    for ( int i = 0; i < 8; i ++ ) {
      vec3 q = a + uSonne * len * ( ( float( i ) + r1 ) * 0.125 ); if ( q.z > - 0.06 ) break; vec2 uv = ( vec2( q.x * uP2.x, q.y * uP2.y ) / - q.z - uP.zw ) * 0.5 + 0.5; if ( max( abs( uv.x - 0.5 ), abs( uv.y - 0.5 ) ) > 0.5 ) break;
      float sz = tf( uv ), dz = - q.z - sz; if ( sz > 0.0 && dz > 0.004 + 0.0018 * z && dz < 0.10 + 0.02 * z ) { kontakt = float( i ) * 0.06; break; }
    }
    kontakt = mix( kontakt, 1.0, smoothstep( 30.0, 45.0, z ) );
  }
  // mit dem Verlauf mitteln: derselbe Punkt im vorigen Bild, wenn er dort sichtbar war
  vec4 c = uZurueck * vec4( p, 1.0 ); vec2 av = c.xy / c.w * 0.5 + 0.5; vec4 alt = textureLod( uAlt, av, 0.0 ); float gut = uNeu < 0.5 && c.w > 0.0 && max( abs( av.x - 0.5 ), abs( av.y - 0.5 ) ) < 0.5 && abs( alt.z - c.w ) < 0.02 + 0.04 * c.w ? 1.0 : 0.0, k = gut * min( alt.w * 32.0, 20.0 ) + 1.0;
  aus = vec4( mix( alt.xy, vec2( sicht, kontakt ), 1.0 / k ), z, k / 32.0 );
}`;
const GLATT = `uniform sampler2D uAo, uTief; uniform vec4 uGr;
void main() {
  vec4 m = textureLod( uAo, vUv, 0.0 ); if ( m.z <= 0.0 ) { aus = vec4( 1.0, 1.0, 0.0, 0.0 ); return; }
  float frisch = clamp( 1.0 - ( m.w * 32.0 - 1.0 ) / 8.0, 0.0, 1.0 ), W = 1.0; vec2 S = m.xy;
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) { if ( x == 0 && y == 0 ) continue; vec4 a = textureLod( uAo, vUv + vec2( x, y ) * uGr.zw * ( 1.0 + 1.5 * frisch ), 0.0 ); float w = ( 0.35 + 0.65 * frisch ) * exp( - abs( a.z - m.z ) / ( 0.015 * m.z + 0.01 ) ) * step( 0.001, a.z ); S += a.xy * w; W += w; }
  aus = vec4( S / W, m.z, textureLod( uTief, vUv, 0.0 ).r < 0.0 ? 0.75 : 1.0 );   // 0.75: hinter der Waffe, nur geschätzt (Spiegelungen dürfen dort nicht nachsehen)
}`;

// Zeitliche Glättung mit Hochskalierung. Gerechnet wird in gestauchten Helligkeiten (sonst flackern Glanzlichter) und getrennt nach Helligkeit und Farbe (YCoCg).
// Das Bild merkt sich im vierten Kanal neben dem Gewicht (unter 32), was hier zu sehen war: + 32 am Rand der Ego-Waffe, + 64 die Waffe selbst, + 96 eine Figur.
// Gibt die Waffe oder eine Figur ein Stück Hintergrund frei, wird das Alte dort verworfen – sonst zöge sie einen Schatten hinter sich her
const ZEIT = `uniform sampler2D uJetzt, uTiefe, uAlt, uDunst, uDunstZ; uniform vec4 uP; uniform mat4 uZurueck; uniform vec2 uEin, uAus, uVersatz, uNF; uniform float uNeu, uBel, uDunstAn; uniform mat4 uZuWelt, uVorVP; uniform vec4 uWo[ 24 ], uWoher[ 24 ], uLinse, uLinseAlt, uEgoP; uniform vec2 uEgoNF; uniform mat4 uEgoZurueck; uniform int uZahl;
${LINSE_GLSL}
vec3 rein( vec3 c ) { c = max( c, 0.0 ) * uBel; c /= 1.0 + hell( c ); return vec3( dot( c, vec3( 0.25, 0.5, 0.25 ) ), dot( c, vec3( 0.5, 0.0, - 0.5 ) ), dot( c, vec3( - 0.25, 0.5, - 0.25 ) ) ); }
vec3 raus( vec3 t ) { vec3 c = max( vec3( t.x + t.y - t.z, t.x + t.z, t.x - t.y - t.z ), 0.0 ); return c / max( 1.0 - hell( c ), 2e-3 ) / uBel; }
vec3 verlauf( vec2 uv ) {   // Catmull-Rom aus fünf Abgriffen: bleibt über viele Bilder scharf
  vec2 sp = uv * uAus, tc = floor( sp - 0.5 ) + 0.5, f = sp - tc, w0 = f * ( - 0.5 + f * ( 1.0 - 0.5 * f ) ), w1 = 1.0 + f * f * ( - 2.5 + 1.5 * f ), w2 = f * ( 0.5 + f * ( 2.0 - 1.5 * f ) ), w3 = f * f * ( - 0.5 + 0.5 * f );
  vec2 w12 = w1 + w2, t0 = ( tc - 1.0 ) / uAus, t3 = ( tc + 2.0 ) / uAus, t12 = ( tc + w2 / w12 ) / uAus; float a = w12.x * w0.y, b = w0.x * w12.y, m = w12.x * w12.y, d = w3.x * w12.y, e = w12.x * w3.y;
  vec3 c = ( textureLod( uAlt, vec2( t12.x, t0.y ), 0.0 ).rgb * a + textureLod( uAlt, vec2( t0.x, t12.y ), 0.0 ).rgb * b + textureLod( uAlt, t12, 0.0 ).rgb * m + textureLod( uAlt, vec2( t3.x, t12.y ), 0.0 ).rgb * d + textureLod( uAlt, vec2( t12.x, t3.y ), 0.0 ).rgb * e ) / ( a + b + m + d + e ); return max( c, 0.0 );
}
float meter( float d, vec2 nf ) { return 2.0 * nf.x * nf.y / ( nf.y + nf.x - ( d * 2.0 - 1.0 ) * ( nf.y - nf.x ) ); }
/** Streulicht (rgb) und Durchlass (a) aus den vier nächsten Punkten, gewichtet danach, ob sie gleich weit weg sind */
vec4 dunst( vec2 uv, float z ) {
  ivec2 g = textureSize( uDunst, 0 ); vec2 q = uv * vec2( g ) - 0.5, f = fract( q ); ivec2 i = ivec2( floor( q ) ); vec4 S = vec4( 0.0 ); float W = 0.0;
  for ( int k = 0; k < 4; k ++ ) { ivec2 o = ivec2( k & 1, k >> 1 ), c = clamp( i + o, ivec2( 0 ), g - 1 ); float w = ( abs( float( 1 - o.x ) - f.x ) * abs( float( 1 - o.y ) - f.y ) + 1e-3 ) / ( 0.02 + abs( texelFetch( uDunstZ, c, 0 ).r - z ) / z ); S += texelFetch( uDunst, c, 0 ) * w; W += w; }
  return S / W;
}
void main() {
  // Das Objektiv verzeichnet gleich hier, beim Einsammeln: so wird das Bild nur einmal abgetastet und bleibt scharf
  vec2 su = gerade( vUv, uLinse ), p = su * uEin + uVersatz; ivec2 m = ivec2( floor( p ) ), rand = ivec2( uEin ) - 1; vec2 f = p - vec2( m ) - 0.5; float s = uAus.y / uEin.y * ( length( vUv - 0.5 ) + 1e-4 ) / ( length( su - 0.5 ) + 1e-4 ), S2 = 2.29 * s * s;
  vec3 S = vec3( 0.0 ), m1 = vec3( 0.0 ), m2 = vec3( 0.0 ), mn = vec3( 1e9 ), mx = vec3( - 1e9 ), nah = vec3( 0.0 ); float W = 0.0, wn = - 1.0, zm = 2.0, zc = 2.0, am = 1.0, ac = 1.0; ivec2 zi = m;
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) {
    ivec2 q = clamp( m + ivec2( x, y ), ivec2( 0 ), rand ); vec4 c = texelFetch( uJetzt, q, 0 ); vec3 t = rein( c.rgb ); float d = texelFetch( uTiefe, q, 0 ).r; vec2 o = vec2( x, y ) - f; float w = exp( - dot( o, o ) * S2 );
    S += t * w; W += w; m1 += t; m2 += t * t; mn = min( mn, t ); mx = max( mx, t ); am = min( am, c.a ); if ( w > wn ) { wn = w; nah = t; zc = d; ac = c.a; } if ( d < zm ) { zm = d; zi = q; }
  }
  vec3 jetzt = W > 1e-3 ? S / W : nah; m1 /= 9.0; vec3 sg = sqrt( max( m2 / 9.0 - m1 * m1, 0.0 ) );
  if ( uDunstAn > 0.5 && zc > ${VORN.toFixed(3)} ) {   // Lichtschächte liegen in Viertelgröße vor und werden erst hier eingerechnet
    vec4 D = dunst( su, meter( zc, uNF ) ); vec3 a0 = raus( jetzt ) * D.a + D.rgb, a1 = raus( m1 ) * D.a + D.rgb; vec3 n0 = rein( a0 ), v1 = rein( a1 ) - m1; mn += v1; mx += v1; m1 += v1; jetzt = n0;
  }
  // Wo war dieser Punkt im vorigen Bild? Maßgeblich ist der vorderste Nachbar, damit Kanten mitwandern
  bool waffe = zm < ${VORN.toFixed(3)}, kennt = false; vec2 dv = vec2( 0.0 );
  if ( waffe ) {   // Die Waffe wippt und schwenkt im Bild: Ihre Punkte wandern mit ihr
    float z = meter( zm / ${VORN.toFixed(3)}, uEgoNF ); vec4 c = uEgoZurueck * vec4( ( ( vec2( zi ) + 0.5 ) / uEin * 2.0 - 1.0 + uEgoP.zw ) * uEgoP.xy * z, - z, 1.0 ); if ( c.w > 0.0 ) dv = c.xy / c.w * 0.5 + 0.5 - ( vec2( zi ) + 0.5 - uVersatz ) / uEin;
  } else { float z = meter( zm, uNF ); vec2 u0 = ( vec2( zi ) + 0.5 ) / uEin; vec4 o = vec4( ( u0 * 2.0 - 1.0 + uP.zw ) * uP.xy * z, - z, 1.0 ), c = uZurueck * o;
    if ( uZahl > 0 && texelFetch( uJetzt, zi, 0 ).a < 0.5 ) {   // Figur: Sie ist seit dem vorigen Bild weitergegangen und hat sich gedreht
      vec3 q = ( uZuWelt * o ).xyz; for ( int i = 0; i < uZahl; i ++ ) { vec3 d = q - uWo[ i ].xyz; if ( dot( d.xz, d.xz ) < uWo[ i ].w * uWo[ i ].w && abs( d.y - 0.9 ) < 1.7 ) { float a = uWoher[ i ].w, cs = cos( a ), sn = sin( a ); c = uVorVP * vec4( uWoher[ i ].xyz + vec3( d.x * cs + d.z * sn, d.y, d.z * cs - d.x * sn ), 1.0 ); kennt = true; break; } }
    }
    dv = c.xy / c.w * 0.5 + 0.5 - ( vec2( zi ) + 0.5 - uVersatz ) / uEin; }
  vec2 uv = krumm( su + dv, uLinseAlt ); float weg = length( dv * uAus ); bool drin = uNeu < 0.5 && uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0;
  float mal = drin ? texelFetch( uAlt, clamp( ivec2( uv * uAus ), ivec2( 0 ), ivec2( uAus ) - 1 ), 0 ).a : 0.0, war = floor( mal / 32.0 ), ga = mal - war * 32.0, ist = zc < ${VORN.toFixed(3)} ? 2.0 : waffe ? 1.0 : ac < 0.5 ? 3.0 : 0.0, merk = ist * 32.0;
  if ( ga <= 0.0 || ( ist < 0.5 && ( war == 2.0 || war == 3.0 && am > 0.5 ) ) || ( ist == 2.0 && ( war == 0.0 || war == 3.0 ) ) ) { aus = vec4( raus( mix( m1, jetzt, 0.55 ) ), merk + 0.4 ); return; }   // ohne (passende) Vorgeschichte lieber weich als mit sichtbarem Punktraster
  vec3 A = verlauf( uv );
  // Altes auf das begrenzen, was die Nachbarschaft jetzt zeigt: verhindert Schlieren hinter Bewegtem. Steht das Bild still, darf der Spielraum größer sein (feine Halme flimmern sonst)
  float g = mix( 1.75, 1.0, smoothstep( 0.05, 2.5, weg ) ); if ( am < 0.5 ) g = 0.9; vec3 lo = max( m1 - sg * g, mn ), hi = min( m1 + sg * g, mx ), alt = rein( A ), mi = ( lo + hi ) * 0.5, e = ( hi - lo ) * 0.5 + 1e-5, dd = ( alt - mi ) / e; float ma = max( abs( dd.x ), max( abs( dd.y ), abs( dd.z ) ) ); if ( ma > 1.0 ) alt = mi + ( alt - mi ) / ma;
  float wmax = am < 0.5 ? ( kennt ? 5.0 : 2.2 ) : waffe ? 8.0 : war > 0.5 ? 4.0 : mix( 15.0, 9.0, smoothstep( 1.0, 24.0, weg ) ), wa = min( ga, wmax ) * ( 1.0 - 0.45 * clamp( ma - 1.0, 0.0, 1.0 ) ), wj = clamp( W, 0.06, 1.2 );
  aus = vec4( raus( ( alt * wa + jetzt * wj ) / ( wa + wj ) ), merk + min( wa + wj, 24.0 ) );
}`;

// Leuchten: helle Stellen streuen im Objektiv. Verkleinern in Stufen, danach weich wieder zusammensetzen
const KLEIN = `uniform sampler2D uT; uniform vec2 uPx; uniform float uErst;
void main() {
  vec3 S = vec3( 0.0 ); float W = 0.0; const vec3 K[ 13 ] = vec3[ 13 ]( vec3( 0.0, 0.0, 0.125 ), vec3( - 1.0, - 1.0, 0.125 ), vec3( 1.0, - 1.0, 0.125 ), vec3( - 1.0, 1.0, 0.125 ), vec3( 1.0, 1.0, 0.125 ), vec3( - 2.0, - 2.0, 0.03125 ), vec3( 2.0, - 2.0, 0.03125 ), vec3( - 2.0, 2.0, 0.03125 ), vec3( 2.0, 2.0, 0.03125 ), vec3( 0.0, - 2.0, 0.0625 ), vec3( 0.0, 2.0, 0.0625 ), vec3( - 2.0, 0.0, 0.0625 ), vec3( 2.0, 0.0, 0.0625 ) );
  for ( int i = 0; i < 13; i ++ ) { vec3 c = min( textureLod( uT, vUv + K[ i ].xy * uPx, 0.0 ).rgb, vec3( 400.0 ) ); float w = K[ i ].z * ( uErst > 0.5 ? 1.0 / ( 1.0 + hell( c ) * 0.25 ) : 1.0 ); S += c * w; W += w; } aus = vec4( S / W, 1.0 ); }`;
const GROSS = `uniform sampler2D uT; uniform vec2 uPx; uniform float uK;
void main() { vec3 S = vec3( 0.0 ); for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) S += textureLod( uT, vUv + vec2( x, y ) * uPx, 0.0 ).rgb * ( x == 0 ? 2.0 : 1.0 ) * ( y == 0 ? 2.0 : 1.0 ); aus = vec4( S / 16.0 * uK, 1.0 ); }`;
// Belichtung: mittlere Helligkeit (Bildmitte zählt mehr), an die sich das Auge langsam gewöhnt – an Helles schneller als an Dunkles
const MESSEN = `uniform sampler2D uT, uAlt; uniform float uDt, uNeu; uniform vec2 uGrenz;
void main() {
  float S = 0.0, W = 0.0; for ( int y = 0; y < 9; y ++ ) for ( int x = 0; x < 16; x ++ ) { vec2 q = ( vec2( x, y ) + 0.5 ) / vec2( 16.0, 9.0 ), d = q - vec2( 0.5, 0.46 ); float w = 0.35 + exp( - dot( d, d ) * 7.0 ); S += log2( clamp( hell( textureLod( uT, q, 0.0 ).rgb ), 0.004, 12.0 ) ) * w; W += w; }
  float L = clamp( S / W, uGrenz.x, uGrenz.y ), a = texelFetch( uAlt, ivec2( 0 ), 0 ).r; aus = vec4( uNeu > 0.5 ? L : a + ( L - a ) * ( 1.0 - exp( - uDt * ( L > a ? 3.2 : 1.5 ) ) ), 0.0, 0.0, 1.0 );
}`;

// Örtliche Belichtung: Wie hell ist die Umgebung eines Bildpunkts? Weichgezeichnet wird nur innerhalb ähnlich heller Flächen, sonst bekämen Kanten einen Schein. r: weich, g: ungeglättet (beides log2)
const UMGEBUNG = `uniform sampler2D uT; uniform float uSchritt, uErst;
vec2 wert( ivec2 p ) { vec4 c = texelFetch( uT, clamp( p, ivec2( 0 ), textureSize( uT, 0 ) - 1 ), 0 ); return uErst > 0.5 ? vec2( log2( clamp( hell( c.rgb ), 0.0015, 60.0 ) ) ) : c.rg; }
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ); vec2 m = wert( p ); float S = m.r, W = 1.0; int d = int( uSchritt );
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) { if ( x == 0 && y == 0 ) continue; float v = wert( p + ivec2( x, y ) * d ).r, w = exp( - ( v - m.r ) * ( v - m.r ) * 0.30 ) * ( x * y == 0 ? 0.8 : 0.55 ); S += v * w; W += w; }
  aus = vec4( S / W, m.g, 0.0, 1.0 );
}`;

// Objektiv und Sensor (uKam): x Bildkreis kleiner als das Bild (dunkle Ecken), y Rauschen des Sensors, z Farbsaum und Unschärfe zum Rand hin, w Farbentwicklung einer Körperkamera
const ENTWICKELN = `uniform sampler2D tDiffuse, tBloom, tHell, tUmgebung; uniform vec4 uLokal, uKam, uLinse; uniform mat3 uSchwenk; uniform vec2 uTan; uniform float uWisch, uNr; uniform float uBloom, uTeil, uSat, uContrast, uVignette, uHurt, uSupp, uFlash, uTime, uSharp, uScope, uScopeR, uAspect, uAuto, uMitte; uniform vec3 uTint; uniform vec2 uPx, uScopeOff, uKurve, uBlende;
#include <tonemapping_pars_fragment>
${LINSE_GLSL}
uint pcg( uint v ) { uint s = v * 747796405u + 2891336453u, w = ( ( s >> ( ( s >> 28u ) + 4u ) ) ^ s ) * 277803737u; return ( w >> 22u ) ^ w; }
/** Filmkorn, -1 bis 1 (kleine Werte häufiger); ganze Zahlen statt Sinus und Brüche, sonst entsteht ein Webmuster */
float korn( ivec2 p, int bild ) { uint h = pcg( uint( p.x ) + pcg( uint( p.y ) + pcg( uint( bild ) ) ) ); return float( h & 65535u ) / 65535.0 + float( h >> 16u ) / 65535.0 - 1.0; }
vec3 zu( vec3 c ) { return c / ( 1.0 + hell( c ) ); }
/** Farben wie aus einer Überwachungs- oder Körperkamera: blass, Grün geht ins Olive und Trockene, Himmelblau ins Graue */
vec3 blass( vec3 c, float k ) {
  float l = hell( c ), g = clamp( ( c.g - max( c.r, c.b ) ) / max( c.g, 1e-4 ) * 2.5, 0.0, 1.0 ), b = clamp( ( c.b - max( c.r, c.g ) ) / max( c.b, 1e-4 ) * 1.6, 0.0, 1.0 );
  c = mix( c, l * vec3( 1.10, 0.99, 0.78 ), g * 0.42 * k ); c = mix( c, l * vec3( 0.93, 1.0, 1.12 ), b * 0.55 * k ); return mix( vec3( hell( c ) ), c, 1.0 - 0.22 * k );
}
void main() {
  // Zielfernrohr: Bild nur im Okular (Radius in Bildhöhen), zum Rand hin Verzeichnung und Farbsaum; die Austrittspupille wandert mit dem Auge
  vec2 uv = vUv, sp = ( vUv - 0.5 ) * vec2( uAspect, 1.0 ), dc = vUv - 0.5; float sr = length( sp ) / uScopeR, ra = length( sp ) * 2.0 / length( vec2( uAspect, 1.0 ) ), r2 = ra * ra;   // ra: Bildmitte 0, Ecke 1
  vec2 saum = dc * r2 * ( 0.0011 + r2 * uKam.z ), wi = vec2( 0.0 );
  if ( uScope > 0.0 ) { uv = 0.5 + sp * ( 1.0 - 0.07 * sr * sr ) / vec2( uAspect, 1.0 ); saum = sp / vec2( uAspect, 1.0 ) * smoothstep( 0.5, 1.0, sr ) * 0.008; }
  // Schwenk: Während der Verschluss offen ist, wandert das Bild weiter. Die Waffe bewegt sich mit der Kamera und bleibt scharf
  if ( uWisch > 0.0 ) { vec2 q = gerade( uv, uLinse ); float w = texelFetch( tDiffuse, clamp( ivec2( uv / uPx ), ivec2( 0 ), textureSize( tDiffuse, 0 ) - 1 ), 0 ).a; if ( w < 32.0 || w >= 96.0 ) { vec3 d = uSchwenk * vec3( ( q * 2.0 - 1.0 ) * uTan, - 1.0 ); wi = ( krumm( 0.5 - 0.5 * d.xy / ( d.z * uTan ), uLinse ) - uv ) * uWisch; wi *= min( 1.0, 0.045 / max( length( wi ), 1e-5 ) ); } }
  float weit = length( saum / uPx ), wl = length( wi / uPx ); bool weich = max( weit, wl ) > 1.2; vec3 roh = textureLod( tDiffuse, uv, 0.0 ).rgb;
  if ( weich ) {   // Farbsaum, Randunschärfe und Schwenk in einem: Proben entlang der Strecke, Rot zählt außen mehr, Blau innen
    vec3 S = vec3( 0.0 ), W = vec3( 0.0 ); float v = korn( ivec2( gl_FragCoord.xy ), int( uNr ) ) * 0.5 * smoothstep( 6.0, 20.0, max( weit, wl ) ), bunt = 0.9 * weit / ( weit + wl ); int n = wl > 34.0 ? 14 : 8; float st = 2.0 / float( n );   // unregelmäßig versetzt: ein festes Raster wäre als Netz zu sehen
    for ( int i = 0; i < n; i ++ ) { float t = ( float( i ) + 0.5 + v ) * st - 1.0; vec2 q = uv + saum * t + wi * t * 0.5; vec3 w = vec3( 1.0 + bunt * t, 1.0, 1.0 - bunt * t ); vec4 c = textureLod( tDiffuse, q, 0.0 ); if ( wl > 1.2 && c.a > 27.0 && c.a < 95.0 ) w *= 0.02; S += min( c.rgb, vec3( 400.0 ) ) * w; W += w; }
    roh = S / W;
  }
  float bel = exp2( clamp( ( uMitte - texelFetch( tHell, ivec2( 0 ), 0 ).r ) * uAuto, uBlende.x, uBlende.y ) );
  if ( uLokal.x + uLokal.y > 0.0 ) {   // dunkle Bereiche (Hauseingang) etwas aufhellen, sehr helle (Blick aus dem Fenster) etwas zurücknehmen
    float L = log2( max( hell( roh ), 1e-4 ) ), S = 0.0, W = 0.0; vec2 g = uv * vec2( textureSize( tUmgebung, 0 ) ) - 0.5, f = fract( g ); ivec2 b = ivec2( floor( g ) ), rand = textureSize( tUmgebung, 0 ) - 1;
    for ( int i = 0; i < 4; i ++ ) { ivec2 o = ivec2( i & 1, i >> 1 ); float v = texelFetch( tUmgebung, clamp( b + o, ivec2( 0 ), rand ), 0 ).r; vec2 q = mix( 1.0 - f, f, vec2( o ) ); float w = ( q.x * q.y + 0.02 ) * ( exp( - ( v - L ) * ( v - L ) * 0.25 ) + 0.01 ); S += v * w; W += w; }
    float e = uMitte - log2( bel ) - S / W; bel *= exp2( clamp( max( e - uLokal.z, 0.0 ) * uLokal.x + min( e + uLokal.w, 0.0 ) * uLokal.y, - 1.5, 1.8 ) );
  }
  if ( ! weich ) { // Schärfen: kontrastabhängig (RCAS), damit harte Kanten keine Säume bekommen
    vec3 e = zu( roh * bel ), b = zu( textureLod( tDiffuse, uv + vec2( 0.0, - uPx.y ), 0.0 ).rgb * bel ), d = zu( textureLod( tDiffuse, uv + vec2( - uPx.x, 0.0 ), 0.0 ).rgb * bel ), f = zu( textureLod( tDiffuse, uv + vec2( uPx.x, 0.0 ), 0.0 ).rgb * bel ), h = zu( textureLod( tDiffuse, uv + vec2( 0.0, uPx.y ), 0.0 ).rgb * bel );
    vec3 mn = min( min( b, d ), min( f, h ) ), mx = max( max( b, d ), max( f, h ) ), l0 = min( mn, e ) / max( 4.0 * mx, 1e-4 ), l1 = ( 1.0 - max( mx, e ) ) / min( 4.0 * mn - 4.0, - 1e-4 ), l = max( - l0, l1 );
    float w = max( - 0.1875, min( max( l.r, max( l.g, l.b ) ), 0.0 ) ) * uSharp; vec3 t = max( ( w * ( b + d + f + h ) + e ) / ( 4.0 * w + 1.0 ), 0.0 ); roh = t / max( 1.0 - hell( t ), 2e-3 ); } else roh *= bel;
  vec3 lb = textureLod( tBloom, uv, 0.0 ).rgb * uTeil * bel, col = mix( roh, lb, uBloom ); if ( uKam.w > 0.0 ) col = blass( col, uKam.w ); col *= uTint; float l = hell( col );
  col = mix( vec3( l ), col, uSat * ( 1.0 - uHurt * 0.65 - uSupp * 0.4 ) );
  vec2 d = vUv - 0.5; float r = length( d * vec2( 1.25, 1.0 ) ); col *= mix( 1.0, smoothstep( 0.95, 0.25, r ), uVignette + uSupp * 0.3 + uHurt * 0.2 );
  col = mix( col, col * vec3( 1.35, 0.5, 0.45 ), uHurt * smoothstep( 0.2, 0.75, r ) ); col += uFlash;
  if ( uScope > 0.0 ) {
    float tube = smoothstep( 1.0, 0.965, sr ), pr = length( sp - uScopeOff ) / ( uScopeR * 0.985 ), pupil = smoothstep( 1.0, 0.8, pr ); col *= tube * pupil * mix( 1.0, 0.62, smoothstep( 0.62, 1.0, sr ) ) * 0.94;
    float rim = smoothstep( 1.0, 1.02, sr ) * smoothstep( 1.11, 1.04, sr ); col += rim * vec3( 0.022, 0.024, 0.027 ) * ( 0.6 + 0.8 * max( 0.0, dot( normalize( sp + 1e-5 ), vec2( - 0.6, 0.8 ) ) ) ); col = mix( vec3( 0.0 ), col, clamp( uScope * 1.6 - 0.25, 0.0, 1.0 ) );
  }
  if ( uKam.x > 0.0 && uScope <= 0.0 ) { float R = mix( 1.16, 0.972, uKam.x ); col *= smoothstep( vec3( R + 0.040, R + 0.030, R + 0.022 ), vec3( R - 0.030, R - 0.042, R - 0.054 ), vec3( ra ) ); }   // Bildkreis: Rot reicht am weitesten, daher der orange Saum
  { ivec2 p = ivec2( gl_FragCoord.xy ); int n = int( uTime * 60.0 ); float gr = korn( p, n ), k = 0.014 + uKam.y * smoothstep( 0.0, 4.0, log2( bel ) ); vec3 bu = vec3( gr ); if ( uKam.y > 0.0 ) bu = mix( bu, vec3( korn( p + 911, n ), gr, korn( p + 377, n ) ), 0.5 ); col += bu * k * ( 0.25 + sqrt( max( l, 0.0 ) ) * 0.5 ); }   // Filmkorn; je dunkler die Szene, desto mehr muss der Sensor verstärken
  col = AgXToneMapping( max( col, 0.0 ) ); float tl = hell( col ); col = max( mix( vec3( tl ), col, mix( 0.78, 1.17, smoothstep( 0.0, 0.20, tl ) ) ), 0.0 );   // tiefe Schatten blasser (Film): schwarze Waffen bleiben schwarz statt blau
  col = mix( pow( col, vec3( uKurve.x ) ), col * pow( max( tl, 1e-4 ), uKurve.x - 1.0 ), 0.45 ) * uKurve.y; col = clamp( col, 0.0, 1.0 );
  aus = vec4( mix( pow( col, vec3( 0.41666 ) ) * 1.055 - 0.055, col * 12.92, vec3( lessThanEqual( col, vec3( 0.0031308 ) ) ) ), 1.0 );
}`;

export const QUALITY_NAMES = ['Niedrig', 'Mittel', 'Hoch', 'Ultra'];
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _o = new THREE.Matrix4(), _r = new THREE.Matrix3(), _v = new THREE.Vector3(), _q = new THREE.Vector3();

export class Bild {
  constructor(renderer) { this.r = renderer; this.an = false; this.q = -1; this.ipr = 0; this.nr = 0; this.sharp = 0.6; this.mip = 0.5; this.woelbung = 0; this.wisch = 0; this.vorR = new THREE.Matrix3(); this.schnitt = true; this.dunst = null; this.schatten = null; this.indirekt = null; this.vorVP = new THREE.Matrix4(); this.wo = new Float32Array(24 * 4); this.woher = new Float32Array(24 * 4); this.figuren = []; this.letzte = new Map(); this.egoP = new THREE.Matrix4(); this.egoG = new THREE.Matrix4(); this.egoHalt = null; }
  /** interne Pixeldichte der Szene (Ausgabe: Pixeldichte des Renderers) */
  get pr() { return this.ipr || this.r.getPixelRatio(); }

  setup(q, scene, camera, getVM) {
    this.dispose(); this.q = q; this.scene = scene; this.camera = camera; this.getVM = getVM; if (q <= 0) return; this.an = true;
    const M4 = () => ({ value: new THREE.Matrix4() }), V = (n) => ({ value: new THREE['Vector' + n]() }), T = () => ({ value: null }), Z = (v = 0) => ({ value: v });
    this.G = { uP: V(4), uP2: V(2), uZurueck: M4(), uNF: V(2), uNeu: Z(1), uNr: Z(0) };   // Kamerawerte, die mehrere Schritte teilen
    const { uP, uP2, uZurueck, uNF, uNeu, uNr } = this.G;
    this.tiefPass = new Schritt(TIEFE, { uTiefe: T(), uNF, uTeiler: Z(2) });
    if (q >= 2) { this.aoPass = new Schritt(AO, { uTief: T(), uAlt: T(), uZurueck, uP, uP2, uGr: V(4), uSonne: V(3), uNr, uRad: Z(1.35), uNeu, uKontakt: Z(1) }); this.aoGlatt = new Schritt(GLATT, { uAo: T(), uTief: T(), uGr: V(4) }); }
    this.zeit = new Schritt(ZEIT, { uJetzt: T(), uTiefe: T(), uAlt: T(), uDunst: T(), uDunstZ: T(), uDunstAn: Z(0), uP, uZurueck, uEin: V(2), uAus: V(2), uVersatz: V(2), uNF, uNeu, uBel: Z(1), uZuWelt: M4(), uVorVP: { value: this.vorVP }, uEgoP: V(4), uEgoNF: V(2), uEgoZurueck: M4(), uWo: { value: this.wo }, uWoher: { value: this.woher }, uZahl: Z(0), uLinse: V(4), uLinseAlt: { value: TEIL.uLinse } });
    this.klein = new Schritt(KLEIN, { uT: T(), uPx: V(2), uErst: Z(0) }); this.gross = new Schritt(GROSS, { uT: T(), uPx: V(2), uK: Z(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.messen = new Schritt(MESSEN, { uT: T(), uAlt: T(), uDt: Z(0), uNeu, uGrenz: { value: new THREE.Vector2(-8, 3) } });
    this.dev = new Schritt(ENTWICKELN, {
      tDiffuse: T(), tBloom: T(), tHell: T(), uBloom: Z(0.055), uTeil: Z(1), uSat: Z(1), uContrast: Z(1), uVignette: Z(0.24), uKurve: { value: new THREE.Vector2(1.65, 1.28) }, toneMappingExposure: Z(1), uSharp: Z(0.6), uTime: Z(0), uPx: V(2), uTint: { value: new THREE.Vector3(1.02, 1.0, 0.97) },
      uHurt: Z(0), uSupp: Z(0), uFlash: Z(0), uScope: Z(0), uScopeR: Z(0.33), uScopeOff: V(2), uAspect: Z(16 / 9), uAuto: Z(0.85), uMitte: Z(-1.68), uKam: V(4), uLinse: V(4), uSchwenk: { value: new THREE.Matrix3() }, uTan: V(2), uWisch: Z(0), uNr: Z(0), uBlende: { value: new THREE.Vector2(-1.8, 4.6) }, tUmgebung: T(), uLokal: { value: new THREE.Vector4(0.32, 0.2, 0.9, 1.6) } });   // uLokal: Aufhellen, Abdunkeln (Anteil), ab wie vielen Blendenstufen darunter / darüber
    this.umg = new Schritt(UMGEBUNG, { uT: T(), uSchritt: Z(1), uErst: Z(1) }); this.grade = { material: this.dev.m };
    this.hell = [ziel(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), ziel(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })];
    this.setSize(innerWidth, innerHeight); this.schnitt = true;
    for (const s of [this.tiefPass, this.aoPass, this.aoGlatt, this.zeit, this.klein, this.gross, this.messen, this.umg, this.dev]) if (s) s.vorab(this.r, s === this.dev);
  }

  setSize(w, h) {
    if (!this.an) return; const pr = this.pr, oben = this.r.getPixelRatio(), W = Math.floor(w * pr), H = Math.floor(h * pr), AW = Math.floor(w * oben), AH = Math.floor(h * oben);
    if (this.W !== W || this.H !== H) {
      this.W = W; this.H = H; leere(this.r, TEIL.uAO); const weg = [this.szene, this.tief, ...(this.ao || []), this.aoZ]; for (const t of weg) if (t) { t.dispose(); t.depthTexture?.dispose(); }
      this.szene = ziel(W, H, { depthBuffer: true, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
      const w2 = Math.ceil(W / 2), h2 = Math.ceil(H / 2); this.tief = ziel(w2, h2, { format: THREE.RedFormat, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      if (this.aoPass) { this.ao = [ziel(w2, h2), ziel(w2, h2)]; this.aoZ = ziel(w2, h2); for (const s of [this.aoPass, this.aoGlatt]) s.u.uGr.value.set(w2, h2, 1 / w2, 1 / h2); }
      if (this.dunst) this.dunst.groesse(W, H); this.aoNeu = true;
    }
    if (this.AW !== AW || this.AH !== AH) {
      this.AW = AW; this.AH = AH; leere(this.r, TEIL.uVorBild); for (const t of [...(this.alt || []), ...(this.mips || [])]) t.dispose(); this.alt = [ziel(AW, AH), ziel(AW, AH)]; this.mips = []; let a = AW / 4, b = AH / 4; for (let i = 0; i < 6 && b >= 6; i++, a /= 2, b /= 2) this.mips.push(ziel(Math.round(a), Math.round(b))); for (const t of this.umgZ || []) t.dispose(); this.umgZ = [0, 1].map(() => ziel(Math.round(AW / 8), Math.round(AH / 8), { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); this.schnitt = true;
    }
    this.zeit.u.uEin.value.set(W, H); this.zeit.u.uAus.value.set(AW, AH); this.dev.u.uPx.value.set(1 / AW, 1 / AH);
  }

  /** Zielfernrohr-Durchsicht: on (0…1), Radius in Bildhöhen, Versatz der Austrittspupille (Bildhöhen) */
  setScope(on, r, ox, oy) { if (!this.an) return false; const u = this.dev.u; u.uScope.value = on; u.uScopeR.value = r; u.uScopeOff.value.set(ox, oy); return true; }
  setEffects(hurt, supp, flash) { if (!this.an) return; const u = this.dev.u; u.uHurt.value = hurt; u.uSupp.value = supp; u.uFlash.value = flash; }

  /** gemessene mittlere Helligkeit (log2), für die Prüfwerkzeuge */
  messwert() { if (!this.hell) return NaN; const b = new Uint16Array(4); this.r.readRenderTargetPixels(this.hell[1], 0, 0, 1, 1, b); return THREE.DataUtils.fromHalfFloat(b[0]); }
  /** Bewegungstabelle: wo die nächsten Figuren jetzt sind und wo sie im vorigen Bild waren (L: { pos, yaw, r }) */
  _bewegung(L, cam) {
    const c = cam.position, d = (s) => (s.pos.x - c.x) ** 2 + (s.pos.y - c.y) ** 2 + (s.pos.z - c.z) ** 2, A = L.length > 24 ? L.slice().sort((a, b) => d(a) - d(b)).slice(0, 24) : L, neu = new Map(); let n = 0;
    for (const s of A) { const v = this.letzte.get(s) || [s.pos.x, s.pos.y, s.pos.z, s.yaw], w = [s.pos.x, s.pos.y, s.pos.z, s.yaw]; neu.set(s, w); if (Math.hypot(v[0] - w[0], v[1] - w[1], v[2] - w[2]) > 1.5) continue; this.wo.set([w[0], w[1], w[2], s.breit || 0.95], n * 4); this.woher.set([v[0], v[1], v[2], v[3] - w[3]], n * 4); n++; }
    this.letzte = neu; this.zeit.u.uZahl.value = n; this.zeit.u.uZuWelt.value.copy(cam.matrixWorld);
  }

  /** Wohin sich die Ego-Waffe seit dem vorigen Bild bewegt hat (starr an v.halt; ohne halt zählt nur die Kamera) */
  _egoWeg(v, neu) {
    const Z = this.zeit.u, p = v.cam.projectionMatrix.elements, G = _n.copy(v.cam.matrixWorldInverse); if (v.halt) G.multiply(v.halt.matrixWorld);
    Z.uEgoP.value.set(1 / p[0], 1 / p[5], p[8], p[9]); Z.uEgoNF.value.set(v.cam.near, v.cam.far); if (neu || this.egoHalt !== (v.halt || v.scene) || this.nr - this.egoNr > 1) { this.egoG.copy(G); this.egoP.copy(v.cam.projectionMatrix); this.egoP.elements[8] = this.egoP.elements[9] = 0; }
    Z.uEgoZurueck.value.multiplyMatrices(this.egoP, this.egoG).multiply(_o.copy(G).invert()); this.egoG.copy(G); this.egoHalt = v.halt || v.scene; this.egoNr = this.nr;
  }

  render(dt) {
    const r = this.r, gl = r.getContext(), cam = this.camera, u = this.G, P = cam.projectionMatrix, W = this.W, H = this.H, auto = r.autoClear; r.autoClear = false; cam.updateMatrixWorld(); this.nr++;
    // Schnitt (Einstieg, Killcam, Sprung über mehrere Meter): kein altes Bild benutzen
    _v.setFromMatrixPosition(cam.matrixWorld); if (_v.distanceTo(_q) > 4 || this.kam !== cam) this.schnitt = true; _q.copy(_v); this.kam = cam; const neu = this.schnitt; this.schnitt = false;
    const VP = _m.multiplyMatrices(P, cam.matrixWorldInverse).clone(); if (neu) this.vorVP.copy(VP);
    const n = Math.min(32, Math.max(8, Math.round(8 * (this.AW / W) ** 2))), jx = halton(this.nr % n + 1, 2) - 0.5, jy = halton(this.nr % n + 1, 3) - 0.5;   // je stärker hochskaliert wird, desto mehr verschiedene Versätze
    TEIL.uVorVP.set(this.vorVP.elements); TEIL.uBild[1] = this.nr % 64; TEIL.uGroesse.set([W, H, 1 / W, 1 / H]); { const b = Math.log2(W / this.AW) - this.mip; TEIL.uMip[0] = b; TEIL.uMip[1] = 2 ** b; }
    if (this.aoZ) { zeig(r, TEIL.uAO, this.aoZ.texture); TEIL.uBild[0] = neu || this.aoNeu || this.aoAus ? 0 : 1; TEIL.uBild[2] = 1; } else TEIL.uBild[0] = 0;
    const wackeln = (c, k) => { c.projectionMatrix.elements[8] -= k * 2 * jx / W; c.projectionMatrix.elements[9] -= k * 2 * jy / H; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); };

    const SZ = TEIL.uSchZ, sa = this.schatten && this.schatten.an ? 1 : 0, GI = this.indirekt && this.indirekt.an && !this.giAus ? this.indirekt : null; if (GI) GI.fuer(1); wackeln(cam, 1); SZ[0] = sa; r.setRenderTarget(this.szene); r.clear(); r.render(this.scene, cam);
    u.uP.value.set(1 / P.elements[0], 1 / P.elements[5], P.elements[8], P.elements[9]); u.uP2.value.set(P.elements[0], P.elements[5]); u.uNF.value.set(cam.near, cam.far); u.uZurueck.value.multiplyMatrices(this.vorVP, cam.matrixWorld); u.uNeu.value = neu ? 1 : 0; u.uNr.value = this.nr % 1024;
    const v = this.getVM && this.getVM(); if (v) { const g = TEIL.uBild[0]; TEIL.uBild[0] = 0; SZ[0] = v.ego ? sa : 0; SZ[3] = v.ego && sa && this.schatten.egoAn ? 1 : 0; if (v.ego) { TEIL.uBild[3] = 1; v.cam.updateMatrixWorld(); TEIL.uEgo.set(_m.copy(v.cam.matrixWorld).invert().premultiply(cam.matrixWorld).elements); } gl.depthRange(0, VORN); if (this.schatten) this.schatten.bereich = VORN; if (GI) GI.fuer(v.ego ? 2 : 0); wackeln(v.cam, 1); r.setRenderTarget(this.szene); r.render(v.scene, v.cam); this._egoWeg(v, neu); wackeln(v.cam, -1); this.egoP.copy(v.cam.projectionMatrix); gl.depthRange(0, 1); if (this.schatten) this.schatten.bereich = 1; TEIL.uBild[0] = g; TEIL.uBild[3] = 0; } SZ[0] = SZ[3] = 0; if (GI) GI.fuer(0);   // außerhalb der Welt (Menü, Waffenschau) gibt es weder Sonnenschatten noch indirektes Licht

    if (this.aoPass || GI) { this.tiefPass.u.uTiefe.value = this.szene.depthTexture; this.tiefPass.rechne(r, this.tief); }
    if (this.aoPass && !this.aoAus) {
      const [a, b] = this.ao, A = this.aoPass.u; A.uTief.value = this.tief.texture; A.uAlt.value = b.texture; if (this.aoNeu) u.uNeu.value = 1;
      if (this.sonne) A.uSonne.value.copy(this.sonne).transformDirection(cam.matrixWorldInverse); A.uKontakt.value = this.sonne ? 1 : 0; this.aoPass.rechne(r, a); this.aoGlatt.u.uAo.value = a.texture; this.aoGlatt.u.uTief.value = this.tief.texture; this.aoGlatt.rechne(r, this.aoZ); this.ao = [b, a]; this.aoNeu = false; u.uNeu.value = neu ? 1 : 0;
    }
    if (GI) GI.rechne(this, cam, u);
    const D = this.dunst && !this.dunstAus ? this.dunst.rechne(this, cam, neu) : null;
    { const [a, b] = this.alt, Z = this.zeit.u; Z.uJetzt.value = this.szene.texture; Z.uTiefe.value = this.szene.depthTexture; Z.uAlt.value = b.texture; Z.uDunst.value = D ? D.textures[0] : null; Z.uDunstZ.value = D ? D.textures[1] : null; Z.uDunstAn.value = D ? 1 : 0; Z.uVersatz.value.set(jx, jy); Z.uBel.value = r.toneMappingExposure; this._bewegung(this.figuren, cam);
      const tx = 1 / P.elements[0], ty = 1 / P.elements[5], ecke = Math.hypot(tx, ty), w = this.woelbung * Math.atan(ecke), L = Z.uLinse.value; if (w > 0.01) L.set(w, Math.tan(w), tx / ecke, ty / ecke); else L.set(0, 0, 0, 0); if (neu) L.toArray(TEIL.uLinse);
      this.zeit.rechne(r, a); L.toArray(TEIL.uLinse); this.alt = [b, a]; this.fertig = a; }
    wackeln(cam, -1); this.vorVP.copy(VP); zeig(r, TEIL.uVorBild, this.fertig.texture);

    const K = this.klein.u, M = this.mips; let q = this.fertig; for (let i = 0; i < M.length; i++) { K.uT.value = q.texture; K.uPx.value.set(1 / q.width, 1 / q.height).multiplyScalar(i ? 1 : 1.6); K.uErst.value = i ? 0 : 1; this.klein.rechne(r, M[i]); q = M[i]; }
    { const [a, b] = this.hell, X = this.messen.u; X.uT.value = M[M.length - 1].texture; X.uAlt.value = b.texture; X.uDt.value = this.hellNeu ? 1e3 : Math.min(dt || 0, 0.25); this.hellNeu = false; this.messen.rechne(r, a); this.hell = [b, a]; this.dev.u.tHell.value = a.texture; }
    { const Q = this.umg.u; let q = M[1]; for (let i = 0; i < 5; i++) { Q.uT.value = q.texture; Q.uErst.value = i ? 0 : 1; Q.uSchritt.value = [1, 2, 4, 8, 3][i]; const z = this.umgZ[i & 1]; this.umg.rechne(r, z); q = z; } this.dev.u.tUmgebung.value = q.texture; }
    const U = this.gross.u; for (let i = M.length - 1; i > 0; i--) { U.uT.value = M[i].texture; U.uPx.value.set(1 / M[i].width, 1 / M[i].height); U.uK.value = 0.85; this.gross.rechne(r, M[i - 1]); }
    let sum = 0; for (let i = 0; i < M.length; i++) sum += 0.85 ** i;
    const E = this.dev.u; E.uAspect.value = this.AW / this.AH; E.uLinse.value.fromArray(TEIL.uLinse); E.uTan.value.set(1 / P.elements[0], 1 / P.elements[5]); E.uNr.value = this.nr % 64;
    _r.setFromMatrix4(cam.matrixWorld); E.uSchwenk.value.multiplyMatrices(this.vorR, _r); const sw = E.uSchwenk.value.elements, dreht = Math.hypot(sw[2], sw[6], sw[1]); E.uWisch.value = this.wisch > 0 && !neu && dreht > 0.0015 && dt > 0 && (this.aoPass || GI) ? Math.min(1, this.wisch / dt) : 0; this.vorR.setFromMatrix4(cam.matrixWorldInverse);
    E.uTime.value += dt || 0; E.tDiffuse.value = this.fertig.texture; E.tBloom.value = M[0].texture; E.toneMappingExposure.value = r.toneMappingExposure; E.uSharp.value = this.sharp; E.uBloom.value = this.leuchten ?? 0.055; E.uTeil.value = 1 / sum; this.dev.rechne(r, null);
    r.autoClear = auto;
  }

  dispose() {
    TEIL.uMip[0] = 0; TEIL.uMip[1] = 1; TEIL.uLinse.fill(0); if (!this.an) return; this.an = false; leere(this.r, TEIL.uAO); leere(this.r, TEIL.uVorBild); for (const t of [this.szene, this.tief, ...(this.ao || []), this.aoZ, ...(this.alt || []), ...(this.mips || []), ...(this.hell || []), ...(this.umgZ || [])]) if (t) { t.dispose(); t.depthTexture?.dispose(); }
    for (const s of [this.tiefPass, this.aoPass, this.aoGlatt, this.zeit, this.klein, this.gross, this.messen, this.dev, this.umg]) if (s) s.weg();
    this.szene = this.tief = this.aoZ = this.aoPass = this.aoGlatt = this.grade = null; this.ao = this.alt = this.mips = this.umgZ = null; this.W = this.H = this.AW = this.AH = 0; this._bt = 0; TEIL.uBild[0] = 0;
  }
}
