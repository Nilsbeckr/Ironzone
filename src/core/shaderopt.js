import * as THREE from 'three';

/** Globale Shader-Abkürzungen (wird vor dem ersten Kompilieren geladen).
 *  Punkt- und Spotlichter: three.js rechnet die volle Lichtformel für jedes Licht in jedem Pixel – auch für ausgeschaltete
 *  (Mündungsfeuer-/Explosionslichter warten mit Stärke 0) und außerhalb ihrer Reichweite. Unsichtbare Lichter (Farbe 0) werden hier übersprungen;
 *  die Verzweigung ist in großen Bildbereichen einheitlich und kostet daher fast nichts. Richtungslichter bleiben unverändert. */
const RE = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
const L = THREE.ShaderChunk.lights_fragment_begin, cut = L.indexOf('#if ( NUM_DIR_LIGHTS > 0 )');
export const patched = cut > 0 ? L.slice(0, cut).split(RE).length - 1 : 0;
if (patched === 2) THREE.ShaderChunk.lights_fragment_begin = L.slice(0, cut).split(RE).join('if ( directLight.visible ) ' + RE) + L.slice(cut);
else console.warn('shaderopt: Lichtschleifen nicht gefunden, unverändert');

/** Sonnenschatten: three.js liest für den weichen Rand an jedem Bildpunkt 16 Stellen der Schattenkarte. Die meisten Punkte liegen ganz im Licht oder ganz im
 *  Schatten: sechs verteilte Stellen (jede ein Texel breite Linie trifft mindestens eine) genügen dort, der volle Filter läuft nur noch an den Rändern. */
{
  const S = THREE.ShaderChunk, k = 'shadowmap_pars_fragment', a = S[k].indexOf('uv -= f * texelSize;'), b = S[k].indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', a);
  if (a > 0 && b > 0) S[k] = S[k].slice(0, a) + `uv -= f * texelSize; float z = shadowCoord.z;
      #define TX( i, j ) texture2DCompare( shadowMap, uv + vec2( i, j ) * texelSize, z )
      float a00 = TX( -1.0, -1.0 ), a30 = TX( 2.0, -1.0 ), a03 = TX( -1.0, 2.0 ), a33 = TX( 2.0, 2.0 ), a11 = TX( 0.0, 0.0 ), a22 = TX( 1.0, 1.0 ), su = a00 + a30 + a03 + a33 + a11 + a22;
      if ( su < 0.5 ) shadow = 0.0; else if ( su > 5.5 ) shadow = 1.0; else
        shadow = ( a11 + TX( 1.0, 0.0 ) + TX( 0.0, 1.0 ) + a22 + mix( TX( -1.0, 0.0 ), TX( 2.0, 0.0 ), f.x ) + mix( TX( -1.0, 1.0 ), TX( 2.0, 1.0 ), f.x )
          + mix( TX( 0.0, -1.0 ), TX( 0.0, 2.0 ), f.y ) + mix( TX( 1.0, -1.0 ), TX( 1.0, 2.0 ), f.y ) + mix( mix( a00, a30, f.x ), mix( a03, a33, f.x ), f.y ) ) * ( 1.0 / 9.0 );
    ` + S[k].slice(b); else console.warn('shaderopt: Schattenfilter nicht gefunden, unverändert');
  // von der Sonne abgewandte Flächen bekommen ohnehin kein direktes Licht: Schattenkarte dort nicht lesen (Laub und Gras sind doppelseitig und lassen Licht durch)
  const n = 'lights_fragment_begin', V = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]', t = S[n].split(V);
  if (t.length === 2) S[n] = t[0] + `#ifdef DOUBLE_SIDED
    bool dreht = true;
    #else
    bool dreht = dot( geometryNormal, directLight.direction ) > 0.0;
    #endif
    ` + V.replace('receiveShadow', 'receiveShadow && dreht') + t[1]; else console.warn('shaderopt: Sonnenlicht nicht gefunden, unverändert');
}
