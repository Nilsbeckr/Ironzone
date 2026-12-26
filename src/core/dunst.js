import * as THREE from 'three';
import { TEIL } from './geteilt.js';
import { Schritt, ORT_GLSL } from './bild.js';

/** Staub und Dunst in der Luft: Wo die Sonne hineinscheint, leuchtet er (Lichtschächte durch Fenster, Türen und Baumkronen), im Schatten bleibt er dunkel.
 *  Nachts macht er den Kegel der Waffenlampe sichtbar.
 *
 *  Je Bildpunkt (Viertelgröße) läuft ein Strahl vom Auge bis zur ersten Fläche. An einem guten Dutzend Stellen wird gefragt: scheint hier die Sonne (Schattenkarte),
 *  wie hell ist die Umgebung (indirektes Licht), wie viel Staub hängt in der Luft (drinnen deutlich mehr als draußen)? Die Stellen wechseln von Bild zu Bild, das Ergebnis wird über die Zeit gemittelt.
 *  Eingerechnet wird es bei der zeitlichen Glättung (bild.js, ZEIT), dort entfernungsgetreu: An Kanten zählt nur, was gleich weit weg ist.
 *
 *  Der Lichtkegel der Lampe bewegt sich mit jedem Blick. Er wird deshalb getrennt und in jedem Bild neu gerechnet, ohne Verlauf – sonst bliebe altes Licht in der Luft stehen.
 *  Rauschfrei geht das, weil Kegel und Staub glatt sind: Die Stellen liegen fest und dort am dichtesten, wo das Licht am stärksten abfällt. */

const WEIT = 160;   // so weit reichen die Strahlen (m); dahinter übernimmt der Dunst der Atmosphäre (sky.js)
const STRAHL = (N) => `layout( location = 1 ) out vec4 aus1; uniform sampler2D uTief, uAlt, uAltZ, uGiPool; uniform sampler3D uGiIdx; uniform sampler2DArrayShadow uSch; uniform mat3 uSchR; uniform vec4 uSchK[ 4 ], uGi[ 4 ], uGiH, uStaub; uniform mat4 uZuWelt, uZurueck; uniform vec3 uSonne, uLicht, uHimmel; uniform float uNr, uNeu, uMitSonne, uGiAn;
#define PI 3.141592653589793
${ORT_GLSL}
float hg( float c, float g ) { float q = 1.0 + g * g - 2.0 * g * c; return ( 1.0 - g * g ) / ( 4.0 * PI * q * sqrt( q ) ); }
/** Staub streut vor allem nach vorn: Gegen die Sonne leuchtet er am stärksten */
float streuung( float c ) { return 0.7 * hg( c, 0.76 ) + 0.3 * hg( c, - 0.1 ); }
float sonne( vec3 l ) {
  for ( int i = 0; i < 4; i ++ ) { vec2 d = ( l.xy - uSchK[ i ].xy ) * uSchK[ i ].z; if ( max( abs( d.x ), abs( d.y ) ) < 0.49 ) return texture( uSch, vec4( d + 0.5, float( i ), ( 1200.0 - l.z ) / 2400.0 ) ); }
  return 1.0;
}
int platz( ivec3 i, int st ) { vec4 t = texelFetch( uGiIdx, st == 0 ? ivec3( i.x & 127, i.y & 63, i.z & 127 ) : ivec3( i.x & 127, 64 + ( i.y & 31 ), i.z & 127 ), 0 ) * 255.0 + 0.5; return int( t.r ) + int( t.g ) * 256 + int( t.b ) * 65536; }
/** Licht der Umgebung an einem Ort (rgb) und ob er in einem Raum liegt (a) */
vec4 umgebung( vec3 p ) {
  if ( uGiAn < 0.5 ) return vec4( uHimmel, uStaub.w ); int s = 0;
  if ( all( greaterThan( p, uGi[ 0 ].xyz + 0.3 ) ) && all( lessThan( p, uGi[ 1 ].xyz - 0.3 ) ) ) s = platz( ivec3( floor( p * 2.0 + 0.25 ) ), 0 );
  if ( s == 0 && all( greaterThan( p, uGi[ 2 ].xyz + 1.0 ) ) && all( lessThan( p, uGi[ 3 ].xyz - 1.0 ) ) ) s = platz( ivec3( floor( p * 0.5 + 0.25 ) ), 1 );
  if ( s == 0 ) return vec4( uHimmel, uStaub.w ); vec3 R = texelFetch( uGiPool, ivec2( ( s & 511 ) * 2, ( s >> 9 ) * 2 ), 0 ).rgb; return vec4( R, 1.0 - smoothstep( 0.1, 0.42, hell( R ) / uGiH.w ) );
}
void main() {
  // Von den vier Entfernungen, die in diesen Punkt fallen, abwechselnd die nächste und die weiteste nehmen: An Kanten gibt es so für beide Seiten ein passendes Ergebnis
  ivec2 g = ivec2( gl_FragCoord.xy ), b = g * 2, gr = textureSize( uTief, 0 ) - 1; vec4 d = vec4( texelFetch( uTief, min( b, gr ), 0 ).r, texelFetch( uTief, min( b + ivec2( 1, 0 ), gr ), 0 ).r, texelFetch( uTief, min( b + ivec2( 0, 1 ), gr ), 0 ).r, texelFetch( uTief, min( b + 1, gr ), 0 ).r );
  d = mix( abs( d ), vec4( 0.5 ), lessThan( d, vec4( -9000.0 ) ) ); float z = ( ( g.x + g.y ) & 1 ) == 0 ? min( min( d.x, d.y ), min( d.z, d.w ) ) : max( max( d.x, d.y ), max( d.z, d.w ) );
  vec3 p = ort( vUv, z ), v = mat3( uZuWelt ) * p, o = uZuWelt[ 3 ].xyz; float lang = length( v ); v /= lang; float L = min( lang, ${WEIT.toFixed(1)} ), r = ign( gl_FragCoord.xy, mod( uNr, 64.0 ) );
  float ph = streuung( dot( v, uSonne ) ), T = 1.0; vec3 S = vec3( 0.0 );
  for ( int i = 0; i < ${N}; i ++ ) {
    float a = ( float( i ) + r ) / ${N}.0, t = L * pow( a, 1.7 ), dt = L * 1.7 * pow( a, 0.7 ) / ${N}.0; vec3 q = o + v * t; vec4 U = umgebung( q );
    float dichte = mix( uStaub.x * exp( - max( q.y - uStaub.z, 0.0 ) * 0.03 ), uStaub.y, U.a ); vec3 E = U.rgb;
    if ( uMitSonne > 0.5 ) E += uLicht * ph * sonne( uSchR * q );
    float e = exp( - dichte * dt ); S += T * E * ( 1.0 - e ); T *= e;
  }
  // mit dem Verlauf mitteln
  float k = 1.0; if ( uNeu < 0.5 ) { vec4 c = uZurueck * vec4( p, 1.0 ); vec2 av = c.xy / c.w * 0.5 + 0.5; if ( c.w > 0.0 && max( abs( av.x - 0.5 ), abs( av.y - 0.5 ) ) < 0.5 ) { vec4 A = textureLod( uAlt, av, 0.0 ); vec2 Z = textureLod( uAltZ, av, 0.0 ).rg; if ( abs( Z.r - c.w ) < 0.12 * c.w ) { k = min( Z.g, 13.0 ) + 1.0; S = mix( A.rgb, S, 1.0 / k ); T = mix( A.a, T, 1.0 / k ); } } }
  aus = vec4( S, T ); aus1 = vec4( z, k, 0.0, 1.0 );
}`;
const GLATT = `layout( location = 1 ) out vec4 aus1; uniform sampler2D uT, uZ; uniform vec4 uStaub; uniform mat4 uZuWelt; uniform vec3 uLO, uLR, uLF; uniform float uLC;
${ORT_GLSL}
/** Licht der Lampe, das der Staub auf dem Weg bis zur Entfernung z zum Auge streut */
vec3 kegel( float z ) {
  vec3 v = mat3( uZuWelt ) * ort( vUv, z ), o = uZuWelt[ 3 ].xyz; float L = length( v ); v /= L; L = min( L, 60.0 ); float a = 1.41421, b = a - 1.0 / sqrt( L + 0.5 ), S = 0.0, rw = acos( uLC ), mu = - dot( v, uLR );
  for ( int i = 0; i < 20; i ++ ) {   // Stellen nach dem Abfall des Lichts (Abstand hoch -1,5) verteilt
    float s = a - b * ( float( i ) + 0.5 ) / 20.0, t = 1.0 / ( s * s ) - 0.5; vec3 q = o + v * t, w = q - uLO; float e = length( w ), c = dot( w, uLR ) / max( e, 1e-3 ); if ( c <= uLC ) continue;
    float f = acos( min( c, 1.0 ) ) / rw, k = 0.72 * exp( - f * f * 44.0 ) + 0.24 * exp( - f * f * 7.7 ) + 0.1 * ( 1.0 - f * f ), n = uStaub.x * exp( - max( q.y - uStaub.z, 0.0 ) * 0.03 ); S += k * n * exp( - n * ( t + e ) ) / pow( max( e, 0.5 ), 1.5 ) * 2.0 / ( s * s * s );
  }
  float g = 1.0 + 0.5776 + 1.52 * mu * - 1.0, h = 1.01 + 0.2 * mu; return uLF * S * b / 20.0 * ( 0.7 * 0.4224 / ( g * sqrt( g ) ) + 0.3 * 0.99 / ( h * sqrt( h ) ) ) / 12.566371;
}
void main() {
  ivec2 g = ivec2( gl_FragCoord.xy ), gr = textureSize( uT, 0 ) - 1; vec4 M = texelFetch( uT, g, 0 ), Z = texelFetch( uZ, g, 0 ), S = M; float W = 1.0; int r = Z.g < 4.0 ? 2 : 1;
  for ( int y = - r; y <= r; y ++ ) for ( int x = - r; x <= r; x ++ ) { if ( x == 0 && y == 0 ) continue; ivec2 q = clamp( g + ivec2( x, y ), ivec2( 0 ), gr ); float z = texelFetch( uZ, q, 0 ).r, w = exp( - abs( z - Z.r ) / ( 0.04 * Z.r + 0.02 ) - float( x * x + y * y ) * 0.25 ); S += texelFetch( uT, q, 0 ) * w; W += w; }
  aus = S / W; aus1 = Z; if ( uLC > 0.0 ) aus.rgb += kegel( Z.r );
}`;

export class Dunst {
  constructor(renderer, schatten, indirekt) { this.r = renderer; this.schatten = schatten; this.indirekt = indirekt; this.an = false; this.w = this.h = 0; }

  /** beim Kartenstart. staub: [draußen, drinnen] Streuung je m; innen: Karte spielt ganz in Gebäuden */
  einrichten({ atmo, q, staub, innen = false, boden = 0 }) {
    this.weg(); if (q < 2 || !atmo) return; this.an = true; const U = (v) => ({ value: v }), V = (n) => U(new THREE['Vector' + n]()), I = this.indirekt, leer3 = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1), leer = new THREE.DataTexture(new Uint8Array(4), 1, 1); leer3.needsUpdate = leer.needsUpdate = true;
    this.leer3 = leer3; this.leer = leer; this.atmo = atmo;
    this.strahl = new Schritt(STRAHL(q > 2 ? 16 : 12), { uTief: U(null), uAlt: U(null), uAltZ: U(null), uGiPool: U(leer), uGiIdx: U(leer3), uSch: U(TEIL.uSch), uSchR: U(TEIL.uSchR), uSchK: U(TEIL.uSchK), uGi: U(TEIL.uGi), uGiH: U(TEIL.uGiH), uStaub: V(4), uZuWelt: U(new THREE.Matrix4()), uZurueck: U(null), uP: U(null),
      uSonne: V(3), uLicht: V(3), uHimmel: V(3), uNr: U(0), uNeu: U(1), uMitSonne: U(0), uGiAn: U(0) });
    const u = this.strahl.u; this.glatt = new Schritt(GLATT, { uT: U(null), uZ: U(null), uStaub: u.uStaub, uZuWelt: u.uZuWelt, uP: U(null), uLO: V(3), uLR: V(3), uLF: V(3), uLC: U(0) }); u.uStaub.value.set(staub[0], staub[1], boden, innen ? 1 : 0); u.uSonne.value.copy(atmo.sunDir); u.uLicht.value.set(atmo.sunCol.r, atmo.sunCol.g, atmo.sunCol.b); u.uHimmel.value.set(atmo.fogCol.r, atmo.fogCol.g, atmo.fogCol.b); if (innen) u.uHimmel.value.multiplyScalar(0.05);
    if (I && I.sIdx) this._gi(); this.strahl.vorab(this.r); this.glatt.vorab(this.r);
  }
  _gi() { const u = this.strahl.u, I = this.indirekt, an = I.an && I.pool && I.stufen[1].gilt; u.uGiAn.value = an ? 1 : 0; u.uGiIdx.value = an ? I.sIdx : this.leer3; u.uGiPool.value = an ? I.pool.texture : this.leer; }

  groesse(W, H) {
    const w = Math.ceil(W / 4), h = Math.ceil(H / 4); if (!this.an || (this.w === w && this.h === h)) return; this._ziele(); this.w = w; this.h = h;
    const Z = () => new THREE.WebGLRenderTarget(w, h, { count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }); this.alt = [Z(), Z()]; this.fertig = Z(); for (const t of this.alt) t.textures[0].minFilter = t.textures[0].magFilter = THREE.LinearFilter; this.neu = true;
  }
  _ziele() { for (const t of [...(this.alt || []), this.fertig]) if (t) t.dispose(); this.alt = this.fertig = null; this.w = this.h = 0; }
  weg() { this._ziele(); if (this.strahl) { this.strahl.weg(); this.glatt.weg(); this.leer.dispose(); this.leer3.dispose(); this.strahl = this.glatt = null; } this.an = false; }

  /** nach dem indirekten Licht: Streulicht und Durchlass je Bildpunkt; Rückgabe: Bild mit zwei Texturen (Licht + Durchlass, Entfernung) */
  rechne(bild, cam, neu) {
    if (!this.an || !this.alt) return null; const u = this.strahl.u, G = bild.G, [a, b] = this.alt; this._gi(); u.uTief.value = bild.tief.texture; u.uAlt.value = b.textures[0]; u.uAltZ.value = b.textures[1]; u.uZurueck.value = G.uZurueck.value; u.uP.value = G.uP.value; u.uZuWelt.value.copy(cam.matrixWorld); u.uNr.value = G.uNr.value; u.uNeu.value = neu || this.neu ? 1 : 0; this.neu = false;
    u.uMitSonne.value = this.schatten.an ? 1 : 0; const L = this.lampe && this.lampe(), k = this.glatt.u; k.uP.value = G.uP.value; if (L && L.k > 0.01) { k.uLC.value = L.cos; k.uLO.value.copy(L.pos); k.uLR.value.copy(L.dir); k.uLF.value.set(L.farbe.r, L.farbe.g, L.farbe.b).multiplyScalar(L.k); } else k.uLC.value = 0;
    if (!u.uMitSonne.value && !k.uLC.value && !u.uGiAn.value && !u.uStaub.value.w) { this.neu = true; return null; }
    this.strahl.rechne(this.r, a); this.glatt.u.uT.value = a.textures[0]; this.glatt.u.uZ.value = a.textures[1]; this.glatt.rechne(this.r, this.fertig); this.alt = [b, a]; return this.fertig;
  }
}
