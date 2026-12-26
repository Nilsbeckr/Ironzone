import * as THREE from 'three';
import { G } from '../core/context.js';
import { werk, spaeter, LINEAR, prog } from '../core/textur.js';
import { bild, luft, textur } from '../core/laden.js';
import { woundify } from './wounds.js';

// Gesichtshaut der sieben Köpfe (Form 'haupt' k0…k6, z0…z6 mit offenem Kragen; tools/blender/kopf.py): Farbe, Relief mit Rauheit und Haarmasken liegen in assets/figur.
// Die Haarmasken (R Brauen und Wimpern, G Kopfhaar, B Bartstoppeln) werden beim Laden in der Haarfarbe der Figur eingemischt.
const stoffe = new Map(), reliefs = new Map(), offen = [];
export const KOPFHAAR = ['#33261b', '#1b1512', '#100d0b', '#6f6a62', '#4a3422', '#3a2a1c', '#17110e'];   // übliche Haarfarbe je Kopf
/** warten, bis alle angeforderten Gesichter gemalt sind (vor dem ersten Bild eines Gefechts) */
export const gesichterFertig = () => Promise.all(offen);
const PIXEL = 'layout( location = 0 ) out vec4 aus; void main() { ivec2 p = ivec2( gl_FragCoord.xy ); ';
const HAUTRAU = prog('hautrau', 'uniform sampler2D uA; ' + PIXEL + 'aus = vec4( 0.0, texelFetch( uA, p, 1 ).b, 0.0, 1.0 ); }');
const HAARKARTE = prog('haarkarte', 'uniform sampler2D uA, uB; ' + PIXEL + 'float k = texelFetch( uB, p, 0 ).r + 0.0039216; aus = vec4( texelFetch( uA, p, 0 ).rgb * k, k ); }');
const HAUT = prog('haut', LINEAR + 'uniform sampler2D uA, uB; uniform vec3 uH; uniform vec2 uK; ' + PIXEL + 'vec3 h = texelFetch( uB, p, 0 ).rgb; float k = min( 0.94, max( h.r, max( h.g * uK.x, h.b * uK.y ) ) ); aus = vec4( linear( mix( texelFetch( uA, p, 0 ).rgb, uH / 255.0, k ) ), 1.0 ); }');
const stoff = (map, R) => woundify(new THREE.MeshStandardMaterial({ map, normalMap: R[0], roughnessMap: R[1], roughness: 1 }), undefined, 'skin');
/** Bilder laden, hochladen, damit arbeiten, wegräumen */
const male = (namen, f) => offen.push(Promise.all(namen.map((n) => bild(`figur/${n}.webp`))).then(async (B) => { if (!B.every(Boolean)) return; await luft(); const W = werk(G.renderer).auf(), Q = B.map((b) => W.bild(b)); f(W, ...Q); W.loesche(...Q); W.zu(); for (const b of B) b.close(); }));
/** Relief (R, G) und Rauheit (B) eines Bildes, von allen Figuren mit diesem Kopf geteilt: [Normalen, Rauheit in halber Größe] */
function relief(n) {
  if (reliefs.has(n)) return reliefs.get(n); const R = [spaeter(), spaeter()]; reliefs.set(n, R);
  male([n], (W, q) => { W.packe(q, { art: 'normale', aniso: 8, ziel: R[0] }); W.male('hautrau', HAUTRAU, { uA: q }, q.w >> 1, q.h >> 1, { art: 'normale', ziel: R[1] }); }); return R;
}
/** Haut für Kopf v: haar Farbe, kopfhaar/bart 0…1 wie dicht die Stoppeln gemalt sind */
export function gesicht(v, { haar = KOPFHAAR[v], kopfhaar = 1, bart = 1 } = {}) {
  const key = [v, haar, kopfhaar, bart].join(); if (stoffe.has(key)) return stoffe.get(key);
  const t = spaeter(), h = parseInt(haar.slice(1), 16), m = stoff(t, relief('relief' + v)); stoffe.set(key, m);
  male(['haut' + v, 'haar' + v], (W, uA, uB) => W.male('haut', HAUT, { uA, uB, uH: [h >> 16, h >> 8 & 255, h & 255], uK: [kopfhaar, bart] }, uA.w, uA.h, { srgb: true, aniso: 8, ziel: t }));
  return m;
}
/** Zombiekopf v (Form 'zkopf' t0…t3, tools/blender/zombiekopf.py): fertig gemalte Haut mit Wunden, Augen, Mund und Zähnen; Bild 2:1, getönt über die Eckfarben */
export function zombiegesicht(v) {
  const key = 'z' + v; if (stoffe.has(key)) return stoffe.get(key); const t = spaeter(), m = stoff(t, relief('zrelief' + v)); m.vertexColors = true; stoffe.set(key, m);
  offen.push(textur(`figur/zhaut${v}.webp`, { srgb: true, aniso: 8, ziel: t })); return m;
}
/** Haare und Bärte: Strähnenkarten aus Blender (tools/blender/frisur.py, Form 'frisur'); Helligkeit und Deckung der Strähnen in assets/figur.
 *  Verkleinert wird nach Deckung gewichtet, damit die Lücken zwischen den Strähnen nicht mit abfärben */
let _str = null;
export const STRAEHNEN = () => _str || (_str = (() => {
  const t = spaeter(), m = woundify(new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.34, side: THREE.DoubleSide, vertexColors: true, roughness: 0.55 }), undefined, 'cloth');
  male(['straehnen', 'straehnenA'], (W, uA, uB) => W.male('haarkarte', HAARKARTE, { uA, uB }, uA.w, uA.h, { srgb: true, aniso: 8, wickeln: false, deckung: [1], ziel: t })); return m;
})());
