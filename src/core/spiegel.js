import { S, LINSE_GLSL } from './geteilt.js';
import './indirekt.js';   // zuerst: dessen Eingriff in denselben Shader-Baustein

/** Spiegelungen in glatten Flächen (Wasser, Pfützen, Glas, blanke Böden): Der gespiegelte Blick wird durch das vorige Bild verfolgt, bis er dort auf etwas trifft.
 *  Was nicht im Bild ist, kann sich so nicht spiegeln – dann bleibt es beim Himmelsbild. Nur Materialien mit spiegelnd() bekommen den Zusatz, er kostet sonst überall Zeit. */
S.lights_pars_begin += `
#ifdef SPIEGEL
uniform highp sampler2D uVorBild; uniform vec4 uLinse; float spA = 0.0;   // spA: wie sicher die Spiegelung aus dem Bild kommt
${LINSE_GLSL}
vec4 imVorigen( vec3 p ) { vec4 c = uVorVP * vec4( p, 1.0 ); return vec4( c.xy / c.w * 0.5 + 0.5, c.w, c.w > 0.06 && max( abs( c.x ), abs( c.y ) ) < c.w ? 1.0 : 0.0 ); }
float amRand( vec2 uv ) { vec2 r = smoothstep( vec2( 0.5 ), vec2( 0.43, 0.45 ), abs( uv - 0.5 ) ); return r.x * r.y; }
/** p: Ort, r: gespiegelte Richtung; Rückgabe: Farbe und Sicherheit */
vec4 spiegelbild( vec3 p, vec3 r, float zufall ) {
  float tv = 0.0, t = 0.12 + 0.2 * zufall;
  for ( int i = 0; i < 20; i ++ ) {
    vec4 q = imVorigen( p + r * t ); if ( q.w < 0.5 ) break; vec2 za = textureLod( uAO, q.xy, 0.0 ).ba; float z = za.y > 0.9 ? za.x : 0.0, d = q.z - z;   // unter 0.9: hinter der Ego-Waffe
    if ( z > 0.0 && d > 0.0 && d < 0.15 + ( t - tv ) * 1.4 ) {
      for ( int k = 0; k < 5; k ++ ) { float m = ( tv + t ) * 0.5; vec4 h = imVorigen( p + r * m ); float y = textureLod( uAO, h.xy, 0.0 ).b; if ( y > 0.0 && h.z > y ) { t = m; q = h; } else tv = m; }
      return vec4( min( textureLod( uVorBild, krumm( q.xy, uLinse ), 0.0 ).rgb, vec3( 60.0 ) ), amRand( q.xy ) * smoothstep( 160.0, 110.0, t ) );
    }
    tv = t; t *= 1.36;
  }
  vec4 c = uVorVP * vec4( r, 0.0 ); if ( c.w <= 0.0 || max( abs( c.x ), abs( c.y ) ) >= c.w ) return vec4( 0.0 ); vec2 uv = c.xy / c.w * 0.5 + 0.5;   // ins Freie: Himmel und Berge aus dem Bild
  return textureLod( uAO, uv, 0.0 ).b > 250.0 ? vec4( min( textureLod( uVorBild, krumm( uv, uLinse ), 0.0 ).rgb, vec3( 60.0 ) ), amRand( uv ) ) : vec4( 0.0 );
}
#endif`;
S.lights_fragment_maps += `
#if defined( SPIEGEL ) && defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
if ( uBild.x > 0.5 && uBild.w < 0.5 && material.roughness < 0.4 ) {
  vec4 spB = spiegelbild( weltOrt, reflect( - geometryViewDir, geometryNormal ) * blickZuWelt, ign( gl_FragCoord.xy, uBild.y ) );
  spA = spB.a * smoothstep( 0.4, 0.22, material.roughness ); radiance = mix( radiance, spB.rgb, spA );
}
#endif`;

/** Material soll seine Umgebung spiegeln (vor dem ersten Zeichnen aufrufen) */
export function spiegelnd(m) { m.defines = { ...(m.defines || {}), SPIEGEL: 1 }; m.needsUpdate = true; return m; }
