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
