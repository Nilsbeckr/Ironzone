import * as THREE from 'three';
import { MAT } from './physics.js';
import { G } from '../core/context.js';
import { baueBodenkarte, bodenTex, strassenTex } from './bodenkarte.js';
import { spiegelnd } from '../core/spiegel.js';
import { werk, prog } from '../core/textur.js';
import { bild, luft } from '../core/laden.js';
import { ausgleich, DEPTH, LAYERS, RAUSCH, ROUGH, SIZE, SURF } from './kacheln.js';
import { DRUCK, DRUCK_GLSL, druckbild } from './druck.js';
export { SURF };

// PBR-Oberflächen aus Fotos oder berechnet, je Oberfläche eine Lage in zwei gepackten Textur-Stapeln (core/textur.js):
//   surfA (BC7): Farbe als Abweichung vom Mittelwert (Wurzel aus einem Viertel, 0,5 = Mittel) und im vierten Kanal die Höhe des Reliefs –
//                oder, bei berechneten Oberflächen mit festen Farben (Mörtel, Rost, Moos), der Anteil dieser festen Farbe
//   surfB (BC5): Normale (xy)
// Mittelwert, Kachelmaß, Metall, Relieftiefe und die Rauheit (aus Helligkeit, Höhe und Farbstich geschätzt) stehen je Lage in kleinen Tabellen.
// Projiziert wird in Weltkoordinaten (gedrehte Gebäude: im Gebäude-Koordinatensystem), eingebaut in das Standardmaterial von three.js.
// Fotos (siehe assets/textures/QUELLEN.md): Farbe, Normale, Rauheit je Oberfläche; alle anderen Lagen werden berechnet (kacheln.js). ABS = wie stark die echte Farbe des Fotos die gemalte Grundfarbe der Karte ersetzt (0 = nur Struktur).
const PHOTO = { 0: 'plaster', 1: 'backstein', 2: 'planks', 3: 'adobe', 4: 'concrete', 5: 'ziegel', 6: 'corrugated', 7: 'rock', 8: 'wiese', 9: 'erde', 10: 'sand', 11: 'bark', 14: 'kies', 15: 'paving', 16: 'lack', 17: 'asphalt', 18: 'wald', 26: 'bruchstein', 30: 'fels', 31: 'schutt', 32: 'jute', 33: 'schotter' };
const ABS = [0.12, 0.8, 0.5, 0.3, 0.5, 0.78, 0.0, 0.6, 0.55, 0.62, 0.35, 0.85, 0, 0, 0.68, 0.7, 0, 0.7, 0.85, 0, 0, 0, 0, 0, 0, 0, 0.62, 0, 0, 0, 0.7, 0.8, 0.5, 0.8];
/** Farbsättigung einzelner Fotos zurücknehmen (die Bretter und die Rinde sind sonst zu rot) */
const SATT = { 2: 0.62, 11: 0.26 };
const NORM_K = [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.8, 1.0, 1.0, 1.0, 1.2, 1, 1, 1.0, 1.0, 1, 1.0, 1.0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
const MEAN = Array.from({ length: LAYERS }, () => [1, 1, 1]);
const METAL = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.9, 0.05, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
/** Tabellen je Lage für den Shader: stA Mittelfarbe + ihr Anteil, stB 1/Kachelmaß, Maske im vierten Kanal (0/1), Metall, Relieftiefe in m, stR Rauheit = x + y·Helligkeit + z·Höhe + w·Farbstich */
const ST = { a: MEAN.map((_, i) => new THREE.Vector4(1, 1, 1, ABS[i])), b: SIZE.map((g, i) => new THREE.Vector4(1 / g, 0, METAL[i], DEPTH[i])), r: ROUGH.map((g) => new THREE.Vector4(g, 0, 0, 0)) };
const G_FARBE = prog('farbe', `uniform sampler2D uD, uM; uniform float uSatt; layout( location = 0 ) out vec4 aus;
void main() { vec3 c = textureLod( uD, gl_FragCoord.xy / 1024.0, 0.0 ).rgb; if ( uSatt < 0.999 ) { vec3 q = pow( max( c, vec3( 0.0 ) ), vec3( 1.0 / 2.2 ) ); q = mix( vec3( dot( q, vec3( 0.3, 0.59, 0.11 ) ) ), q, uSatt ); c = pow( max( q, vec3( 0.0 ) ), vec3( 2.2 ) ); } aus = vec4( c, textureLod( uM, gl_FragCoord.xy / 1024.0, 0.0 ).r ); }`);
const G_NORMAL = prog('normal', `uniform sampler2D uN; uniform float uK; layout( location = 0 ) out vec4 aus; void main() { vec3 n = textureLod( uN, gl_FragCoord.xy / 1024.0, 0.0 ).xyz * 2.0 - 1.0; n.xy *= uK; aus = vec4( clamp( n.xy, -1.0, 1.0 ) * 0.5 + 0.5, 0.0, 1.0 ); }`);
const G_STEIG = prog('steig', `uniform sampler2D uN; layout( location = 0 ) out vec4 aus; void main() { vec2 n = texelFetch( uN, ivec2( gl_FragCoord.xy ), 0 ).xy * 2.0 - 1.0; aus = vec4( - n / max( 0.25, sqrt( max( 0.0, 1.0 - dot( n, n ) ) ) ), 0.0, 1.0 ); }`);
/* berechnete Lagen: Höhe in m -> Normale; vergrößert von 512 auf 1024 */
const G_RELIEF = prog('relief', `uniform sampler2D uH; uniform float uK; layout( location = 0 ) out vec4 aus; float h( vec2 p ) { return textureLod( uH, p / 1024.0, 0.0 ).r; } void main() { vec2 p = gl_FragCoord.xy; aus = vec4( clamp( vec2( h( p - vec2( 2.0, 0.0 ) ) - h( p + vec2( 2.0, 0.0 ) ), h( p - vec2( 0.0, 2.0 ) ) - h( p + vec2( 0.0, 2.0 ) ) ) * uK, -1.0, 1.0 ) * 0.5 + 0.5, 0.0, 1.0 ); }`);
/* Höhe: sehr breite Wellen heraus (sie verschöben sonst ganze Flächen), Quadrat für die Streuung */
const G_HOEHE = prog('hoehe', `uniform highp sampler2D uH; uniform float uWeg; layout( location = 0 ) out vec4 aus; void main() { float h = texelFetch( uH, ivec2( gl_FragCoord.xy ), 0 ).r; aus = vec4( h, h * h, 0.0, 1.0 ); }`);
const G_FLACH = prog('flach', `uniform sampler2D uH; layout( location = 0 ) out vec4 aus; void main() { vec2 p = gl_FragCoord.xy / 1024.0, e = vec2( 1.0 / 32.0, 0.0 ); float b = 0.0; for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) b += textureLod( uH, p + vec2( i, j ) * e.x, 5.0 ).r / 9.0; float h = textureLod( uH, p, 0.0 ).r - 0.8 * b; aus = vec4( h, h * h, 0.0, 1.0 ); }`);
const G_LAGE = prog('lage', `uniform sampler2D uD, uH; uniform int uStufe; uniform float uArt, uEcht; layout( location = 0 ) out vec4 aus;
void main() {   // uArt 0: Höhe, 1: Maske, 2: reines Rauschen; uEcht: Farbe auf den Mittelwert des Fotos beziehen (kleinste Stufe)
  ivec2 p = ivec2( gl_FragCoord.xy ); float h = texelFetch( uH, p, uStufe ).r; if ( uArt > 1.5 ) { aus = vec4( h ); return; }
  vec2 e = textureLod( uH, vec2( 0.5 ), 20.0 ).rg; vec4 f = texelFetch( uD, p, uStufe ); vec3 c = uEcht > 0.5 ? f.rgb / textureLod( uD, vec2( 0.5 ), 20.0 ).rgb : f.rgb;
  aus = vec4( sqrt( clamp( c * 0.25, 0.0, 1.0 ) ), uArt > 0.5 ? f.a : clamp( 0.5 + ( h - e.x ) / ( 6.0 * sqrt( max( 1e-10, e.y - e.x * e.x ) ) ), 0.0, 1.0 ) ); }`);
const G_MITTE = prog('mitte', 'uniform sampler2D uD, uH; layout( location = 0 ) out vec4 aus; void main() { aus = gl_FragCoord.x < 1.0 ? textureLod( uD, vec2( 0.5 ), 20.0 ) : textureLod( uH, vec2( 0.5 ), 20.0 ); }');
const G_KLEIN = prog('klein', 'uniform sampler2D uL, uR; layout( location = 0 ) out vec4 aus; void main() { vec4 l = textureLod( uL, gl_FragCoord.xy / 128.0, 3.0 ); aus = vec4( l.r, l.g, l.b, textureLod( uR, gl_FragCoord.xy / 128.0, 3.0 ).r ); }');
const G_HOCH = prog('hoch', 'uniform sampler2D uL; layout( location = 0 ) out vec4 aus; void main() { aus = vec4( textureLod( uL, gl_FragCoord.xy / 128.0, 3.0 ).a ); }');
const G_GROSS = prog('gross', `uniform sampler2D uD; layout( location = 0 ) out vec4 aus; void main() { aus = textureLod( uD, gl_FragCoord.xy / 1024.0, 0.0 ); }`);

let FADEN = null, nr = 0; const FRAGE = new Map();
/** berechnete Kachel aus dem Hintergrundfaden holen (geht der nicht, rechnet der Hauptfaden) */
function kachel(id) {
  if (FADEN === null) try { FADEN = new Worker(new URL('./kachelwerk.js', import.meta.url), { type: 'module' }); FADEN.onmessage = (e) => { const [n, k] = e.data; FRAGE.get(n)[1](k); FRAGE.delete(n); }; FADEN.onerror = () => { FADEN = false; for (const [i, ok] of FRAGE.values()) ok(kachel(i)); FRAGE.clear(); }; } catch { FADEN = false; }
  if (!FADEN) return import('./kacheln.js').then((m) => m.kachel(id)); return new Promise((ok) => { FRAGE.set(++nr, [id, ok]); FADEN.postMessage([nr, id]); });
}
const FOTO_ARTEN = ['diff', 'nor', 'rough', 'mask'], fotos = (id) => Promise.all(FOTO_ARTEN.map((a) => (a !== 'mask' || +id === SURF.paint ? bild(`textures/${PHOTO[id]}_${a}.jpg`) : null))).then((L) => (L[0] && L[1] && L[2] ? L : kachel(SURF.anstrich)));   // lack_mask: Abplatzer (je höher, desto früher sichtbar)
const texA = { value: null }, texB = { value: null }; let LAUF = null;
/** Textur-Stapel füllen, eine Lage nach der anderen; die Materialien dürfen schon vorher entstehen. hi = 1024er-Auflösung (sonst 512). Läuft im Menü nebenher, ein Gefecht wartet auf das Ergebnis */
export function ladeFlaechen(hi) {
  if (LAUF && LAUF.hi === hi) return LAUF.fertig; const L = LAUF = { hi, n: 0 }, alt = [texA.value, texB.value], W = werk(G.renderer).auf(), NA = hi ? 1024 : 512, an = [2, 4, 8, 8][G.settings.quality] ?? 8;
  const SA = W.stapel('farbe', NA, NA, LAYERS, { gewicht: [1, 1, 1, 0.8] }), SB = W.stapel('normale', NA, NA, LAYERS); texA.value = W.fertig(SA, { aniso: an }); texB.value = W.fertig(SB, { aniso: an }); W.zu(); for (const t of alt) if (t) t.dispose();
  return (L.fertig = (async () => {
    const alle = [...Array(LAYERS).keys()], P = alle.filter((i) => PHOTO[i]), K = alle.filter((i) => !PHOTO[i]), ids = [], vorrat = new Map(), T = [], hole = (i) => { const id = ids[i]; if (id !== undefined && !vorrat.has(id)) vorrat.set(id, PHOTO[id] ? fotos(id) : kachel(id)); return vorrat.get(id); };
    while (P.length || K.length) ids.push(...P.splice(0, 2), ...K.splice(0, 1));   // zwei Fotos, eine berechnete: Bildentpacker und Hintergrundfaden arbeiten gleichzeitig
    for (let i = 0; i < LAYERS; i++) { for (let k = 0; k < 5; k++) hole(i + k); const q = await hole(i); await luft(); if (LAUF !== L) return; T.push(lage(W, SA, SB, ids[i], q, hi ? 0 : 1)); vorrat.delete(ids[i]); L.n = i + 1; }
    await Promise.all(T); W.auf(); if (SA.B) W.loesche(SA.B, SB.B); W.zu(); W.leeren(); if (FADEN) { FADEN.terminate(); FADEN = null; }
  })());
}
/** Eine Lage rechnen und packen; danach die Werte für die Tabellen zurücklesen, sobald die Grafikkarte so weit ist */
function lage(W, SA, SB, id, q, ab) {
  W.auf(); const B = 1024, voll = () => W.leer(B, B, 'RGBA16F', 0), farbe = voll(), nor = voll(), roh = voll(), ziel = voll(), alt = [farbe, nor, roh, ziel], F = Array.isArray(q) ? q : null; let maske = 0, tief = SIZE[id] / B, echt = 1, liesRau = null;
  if (F) {
    const [d, n, g, mk] = F.map((b, i) => b && W.bild(b, { srgb: i === 0 })), steig = voll(), hh = voll(); alt.push(d, n, g, steig, hh); if (mk) { alt.push(mk); maske = 1; echt = 0; } for (const b of F) if (b) b.close();
    W.mips(W.rechne('farbe', G_FARBE, farbe, { uD: d, uM: mk ?? g, uSatt: SATT[id] ?? 1 })); W.mips(W.rechne('normal', G_NORMAL, nor, { uN: n, uK: NORM_K[id] })); W.mips(W.rechne('steig', G_STEIG, steig, { uN: nor }));
    const h = W.hoehe(steig); alt.push(h); W.mips(W.rechne('hoehe', G_HOEHE, hh, { uH: h })); W.mips(W.rechne('flach', G_FLACH, roh, { uH: hh })); liesRau = g;
  } else {
    const a = W.zahlen(q.a, q.n, q.n), b = W.zahlen(q.b, q.n, q.n); alt.push(a, b); maske = q.maske; echt = 0; tief = DEPTH[id];
    W.mips(W.rechne('gross', G_GROSS, farbe, { uD: a })); W.mips(W.rechne('gross', G_GROSS, roh, { uD: b })); W.mips(W.rechne('relief', G_RELIEF, nor, { uH: b, uK: DEPTH[id] / (SIZE[id] / q.n) * 0.5 })); if (q.rau) ST.r[id].set(...q.rau);
  }
  for (let l = 0; l < 11; l++) W.rechne('lage', G_LAGE, ziel, { uD: farbe, uH: roh, uStufe: l, uArt: maske, uEcht: echt }, l);
  W.fuelle(SA, ziel, id, { ab }); W.fuelle(SB, nor, id, { ab });
  const z = W.leer(2, 1, 'RGBA32F'), T = [W.hol(W.rechne('mitte', G_MITTE, z, { uD: farbe, uH: roh }))]; alt.push(z);
  if (liesRau) { const k = W.leer(128, 128, 'RGBA16F'), a = W.leer(128, 128, 'RGBA16F'); alt.push(k, a); T.push(W.hol(W.rechne('klein', G_KLEIN, k, { uL: ziel, uR: liesRau })), W.hol(W.rechne('hoch', G_HOCH, a, { uL: ziel }))); }
  W.loesche(...alt); W.zu();
  return Promise.all(T).then(([e, k, a]) => {
    const m = echt ? [e[0], e[1], e[2]] : [1, 1, 1], hs = Math.sqrt(Math.max(1e-10, e[5] - e[4] * e[4])); MEAN[id] = m; ST.a[id].set(...m, ABS[id]); ST.b[id].set(1 / SIZE[id], maske === 1 ? 1 : 0, METAL[id], maske ? 0 : tief * 6 * hs);
    if (k) ST.r[id].set(...ausgleich(128 * 128, (i) => { const r = 4 * k[i * 4] ** 2, g = 4 * k[i * 4 + 1] ** 2, b = 4 * k[i * 4 + 2] ** 2; return [(r + g + b) / 3, a[i * 4], r - b, k[i * 4 + 3]]; }));
  });
}

/** Geländehöhe als Textur: Wände, Kisten und Mauern wissen damit, wie hoch sie über dem Boden sind (Schmutz am Sockel) */
const GROUND = { tex: { value: null }, half: { value: 100 } };
const WETTER = { value: 1 };   // 0 = Innenraumkarte: keine Regenspuren
export function setWeathering(v) { WETTER.value = v; }
const MOOS = { value: 1 };   // Moos auf Felsen (Wüste 0)
export function setMoos(v) { MOOS.value = v; }
export function setGroundMap(T, map = null) {
  baueBodenkarte(T, map, G.settings.quality >= 2);
  const boden = G.scene?.getObjectByName('terrain'); if (boden?.material && G.settings.quality >= 2 && (map?.env?.nass ?? 0.3) > 0 && !map?.innen) spiegelnd(boden.material);   // Pfützen spiegeln, was im Bild ist
  if (GROUND.tex.value) GROUND.tex.value.dispose(); const n = 256, d = new Uint16Array(n * n), half = T ? T.half : 100;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] = THREE.DataUtils.toHalfFloat(T ? T.heightAt((i + 0.5) / n * 2 * half - half, (j + 0.5) / n * 2 * half - half) : -50);
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; GROUND.tex.value = t; GROUND.half.value = half;
}

/** Mittlere Fotofarbe einer Oberfläche und ihr Anteil an der Endfarbe (für Gras, das zur Bodenfarbe passen soll) */
export function surfaceTint(id) { return { mean: MEAN[id], abs: ABS[id] }; }

/** Physikmaterial + Farbe -> Oberfläche */
export function surfFor(mat, color) {
  const c = new THREE.Color(color), lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  if (mat === MAT.brick) return lum > 0.3 ? SURF.plaster : SURF.brick;
  if (mat === MAT.concrete) return SURF.concrete;
  if (mat === MAT.adobe) return SURF.adobe;
  if (mat === MAT.stone) return SURF.mauer;
  if (mat === MAT.wood) return SURF.planks;
  if (mat === MAT.sheet) return SURF.corrugated;
  if (mat === MAT.metal) return SURF.steel;
  if (mat === MAT.dirt) return SURF.cloth;
  if (mat === MAT.ground) return SURF.dirt;
  if (mat === MAT.sand) return SURF.sand;
  if (mat === MAT.foliage) return SURF.cloth;
  return SURF.paint;
}

const surfGLSL = (tiefe) => `
uniform highp sampler2DArray surfA, surfB; uniform vec4 stA[ ${LAYERS} ], stB[ ${LAYERS} ], stR[ ${LAYERS} ]; uniform sampler2D gndTex, bodenTex, strTex; uniform float gndHalf, uWetter, uMoos;
varying float vSurf; varying vec3 vWPos; varying vec3 vWNrm; varying vec2 vSurfRot;
vec3 sDurch = vec3(0.0); float sWurf = 0.5, sMikro = 1.0;   // Zufallszahl des Bildpunkts (wechselt von Bild zu Bild, die zeitliche Glättung mittelt); Sonnenanteil nach dem feinen Relief
float rausch(vec2 p) { return texture(surfA, vec3(p, ${RAUSCH}.0)).a; }
float surfScale(float t) { return stB[int(t + 0.5)].x; }
float surfMetal(float t) { return stB[int(t + 0.5)].z; }
float surfAbs(float t) { return stA[int(t + 0.5)].w; }
vec3 surfMean(float t) { return stA[int(t + 0.5)].rgb; }
vec4 entpackt(vec4 a) { return vec4(4.0 * a.rgb * a.rgb, a.a); }   // rgb: Abweichung von der mittleren Farbe (1 = gleich)
float festAnteil(float t, vec4 A) { return A.a * stB[int(t + 0.5)].y; }
float surfRauh(float t, vec4 A) { return clamp(dot(stR[int(t + 0.5)], vec4(1.0, dot(A.rgb, vec3(0.33333)), A.a, A.r - A.b)), 0.04, 1.0); }
${tiefe ? `/** Blick in die Tiefe: Der Sehstrahl wird durch das Relief verfolgt, uv wandert zum Treffpunkt. zug = Verschiebung (uv) über die ganze Tiefe; Rückgabe: Höhe dort (0…1).
 *  Danach dasselbe Richtung Sonne (licht): Steinchen und Fugen werfen feine Schatten */
void hinein(float t, inout vec2 uv, vec2 zug, vec2 licht, float lod, float staerke) {
  const int N = 9; float dz = 0.94 / float(N), d = 0.04 + dz * sWurf, hv = 1.0, dv = 0.0, h = 0.5; uv += zug * 0.5;
  for (int i = 0; i <= N; i++) { h = textureLod(surfA, vec3(uv - zug * d, t), lod).a; if (h >= 1.0 - d) { float a0 = max(1.0 - dv - hv, 0.0), a1 = h - 1.0 + d; d = mix(dv, d, a0 / max(a0 + a1, 1e-4)); break; } hv = h; dv = d; d = min(d + dz, 1.0); }
  uv -= zug * d; float h0 = 1.0 - d, s = 0.0; if (licht.x > 90.0) return;
  for (int i = 0; i < 4; i++) { float q = (float(i) + 0.35 + 0.65 * sWurf) * 0.25; q *= q * (1.0 - h0) + 0.02; s = max(s, (textureLod(surfA, vec3(uv + licht * q, t), lod).a - h0 - q) * 7.0); }
  sMikro = 1.0 - clamp(s, 0.0, 1.0) * staerke;
}
/** Richtung zur Sonne (Welt) */
vec3 zurSonne() {
#if NUM_DIR_LIGHTS > 0
  return (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz;
#else
  return vec3(0.0, 1.0, 0.0);
#endif
}` : ''}
/** Oberfläche an Wänden und Gegenständen: Je Bildpunkt wird eine der drei Projektionen (von der Seite, von oben, von vorn) nach ihrem Gewicht ausgewürfelt.
 *  A: Farbe (Abweichung vom Mittel) und Höhe bzw. Maske; blick, sonne: Richtungen im selben Koordinatensystem wie w und n; nah: 0…1, wie viel Relief */
void surfTri(float t, vec3 w, vec3 n, vec3 blick, vec3 sonne, float nah, vec2 versatz, out vec4 A, out vec3 nrm, out float rough) {
  vec3 b = n * n; b *= b; b *= b; b /= b.x + b.y + b.z + 1e-5; float s = surfScale(t); vec3 dxw = dFdx(w) * s * uMip.y, dyw = dFdy(w) * s * uMip.y; int k = sWurf < b.x ? 0 : sWurf < b.x + b.y ? 1 : 2;
  vec2 uv, dx, dy, v, l; if (k == 0) { uv = w.zy; dx = dxw.zy; dy = dyw.zy; v = blick.zy; l = sonne.zy; } else if (k == 1) { uv = w.xz; dx = dxw.xz; dy = dyw.xz; v = blick.xz; l = sonne.xz; } else { uv = w.xy; dx = dxw.xy; dy = dyw.xy; v = blick.xy; l = sonne.xy; }
  uv = uv * s + versatz;
  if (t == 1.0 && k != 1) { float zr = floor(uv.y * 36.0), h1 = fract(sin(zr * 12.9898 + 4.1) * 43758.5453); uv += vec2(floor(h1 * 12.0) / 12.0, floor(fract(h1 * 61.7) * 9.0) / 9.0); }   // Backstein: jede Schicht greift woanders ins Bild, der Verband bleibt
  ${tiefe ? `float rel = stB[int(t + 0.5)].w * nah; if (rel > 0.0015) { float vn = max(dot(blick, n), 0.22), ln = dot(sonne, n), lod = max(0.0, 10.0 + 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-12)); hinein(t, uv, v / vn * rel * s, ln > 0.02 ? l / max(ln, 0.16) * rel * s : vec2(99.0), lod, nah); }` : ''}
  A = entpackt(textureGrad(surfA, vec3(uv, t), dx, dy)); vec2 q = textureGrad(surfB, vec3(uv, t), dx, dy).rg * 2.0 - 1.0; rough = surfRauh(t, A);
  nrm = normalize(k == 0 ? vec3(n.x, n.y + q.y, n.z + q.x) : k == 1 ? vec3(n.x + q.x, n.y, n.z + q.y) : vec3(n.x + q.x, n.y + q.y, n.z));
}`;

/** Oberflächen in ein MeshStandardMaterial einbauen.
 *  mode 'attr' = Oberfläche + Drehung je Eckpunkt (Attribute surf, surfYaw), 'inst' = je Instanz (isurf, Drehung aus der Instanzmatrix),
 *  'liegend' = Oberfläche je Eckpunkt, Muster haftet am bewegten Stück (umgestürzte Bäume, world/baumfall.js),
 *  'prop' = Oberfläche und Färbbarkeit je Eckpunkt (surf, tint), Drehung und Farbe je Stück (BatchedMesh, world/requisiten.js),
 *  'const<n>' = feste Oberfläche n (z. B. Baumrinde), 'terrain' = aus Vertexfarbe und Hangneigung abgeleitet (Gras, Erde, Sand, Fels) */
export function applySurface(material, mode = 'attr') {
  const feste = mode.startsWith('const') ? { value: +mode.slice(5) } : null; if (feste) mode = 'const';   // die Nummer ist nur ein Wert: alle festen Oberflächen teilen sich ein Shaderprogramm
  ladeFlaechen(G.settings.quality >= 2); const Q = G.settings.quality ?? 2, tiefe = Q >= 2 && mode !== 'liegend';   // Relief mit echter Tiefe ab Stufe 2
  if (tiefe) material.defines = { ...(material.defines || {}), MIKRO: 1 };
  const platten = mode === 'prop' || mode === 'attr'; if (platten) material.defines = { ...(material.defines || {}), DURCHSCHEIN: 1 };   // kann Lichtplatten enthalten (SURF.licht)
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uWetter = WETTER; sh.uniforms.bodenTex = bodenTex; sh.uniforms.strTex = strassenTex; sh.uniforms.uMoos = MOOS; sh.uniforms.gndTex = GROUND.tex; sh.uniforms.gndHalf = GROUND.half; sh.uniforms.surfA = texA; sh.uniforms.surfB = texB; sh.uniforms.stA = { value: ST.a }; sh.uniforms.stB = { value: ST.b }; sh.uniforms.stR = { value: ST.r }; if (feste) sh.uniforms.uFlaeche = feste; if (platten) { druckbild([2, 4, 8, 8][Q] ?? 8); sh.uniforms.druckTex = DRUCK; }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
${mode === 'attr' ? 'attribute float surf; attribute float surfYaw;' : mode === 'liegend' ? 'attribute float surf;' : mode === 'prop' ? 'attribute float surf; attribute float tint;' : mode === 'inst' ? 'attribute float isurf;' : mode === 'terrain' ? 'attribute vec2 relief;' : feste ? 'uniform float uFlaeche;' : ''}
varying float vSurf; varying vec3 vWPos; varying vec3 vWNrm; varying vec2 vSurfRot;${mode === 'prop' ? ' varying vec3 vStueck;' : ''}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
{ vec4 wp = vec4(transformed, 1.0); mat3 nm = mat3(modelMatrix); vSurfRot = vec2(1.0, 0.0);
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp; nm = nm * mat3(instanceMatrix);
  vSurfRot = normalize(vec2(instanceMatrix[0].x, -instanceMatrix[0].z) + vec2(1e-6, 0.0));
#endif
#ifdef USE_BATCHING
  wp = batchingMatrix * wp; nm = nm * mat3(batchingMatrix);
  vSurfRot = normalize(vec2(batchingMatrix[0].x, -batchingMatrix[0].z) + vec2(1e-6, 0.0));
#endif
  wp = modelMatrix * wp; vWPos = wp.xyz; vWNrm = normalize(nm * objectNormal);
  ${mode === 'attr' ? 'vSurf = surf; vSurfRot = vec2(cos(surfYaw), sin(surfYaw));' : mode === 'prop' ? 'vSurf = surf;' : mode === 'liegend' ? 'vSurf = surf; vWPos = transformed; vWNrm = objectNormal;' : mode === 'inst' ? 'vSurf = isurf;' : mode === 'terrain' ? 'vSurf = relief.x; vSurfRot = vec2(relief.y, 0.0);' : 'vSurf = uFlaeche;'} }`);
    if (mode === 'prop') sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `vColor = color;
#ifdef USE_BATCHING_COLOR
  vStueck = getBatchingColor(stueckNr()); if (surf < 33.5) vColor *= mix(vec3(1.0), vStueck, clamp(tint, 0.0, 1.0));   // Farbe des Stücks nur auf färbbaren Teilen
#endif
#ifdef USE_BATCHING
  if (surf > 33.5) { vec3 bo = getBatchingMatrix(stueckNr())[3].xyz; vColor.z += fract(sin(dot(floor(bo * 8.0 + 0.5), vec3(12.9898, 39.346, 78.233))) * 43758.5453) * 0.98; }   // bedruckt: Ort und Kennzahl statt Farbe, Nachkommastellen = Zufallszahl des Stücks
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${mode === 'liegend' ? 'uniform mat4 modelMatrix;\n' : ''}${mode === 'prop' ? 'varying vec3 vStueck;   // nicht flat: ANGLE/Metal baut dafür je Zeichenaufruf die Punktliste um und stürzt ab\n' : ''}${platten ? DRUCK_GLSL : ''}`)
      .replace('void main() {', surfGLSL(tiefe) + '\nvoid main() {')
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 sNw; float sRough; float sMetal = 0.0;
{ vec3 n = normalize(vWNrm);
  ${Q >= 1 ? 'sWurf = ign(gl_FragCoord.xy, uBild.y);' : ''} vec3 zuK = cameraPosition - vWPos; float abst = length(zuK); vec3 blick = zuK / abst; float nah = ${tiefe ? 'smoothstep(9.0, 5.0, abst)' : '0.0'}; vec3 sonne = ${tiefe ? 'zurSonne()' : 'vec3(0.0, 1.0, 0.0)'};
  // großräumige Helligkeits-/Schmutzvariation
  vec2 mp = vWPos.xz + vWPos.y * vec2(0.37, 0.61);
  float macro = rausch(mp * 0.019) * 0.6 + rausch(mp.yx * 0.083 + 0.3) * 0.4;
${mode === 'terrain' ? `
  // Gelände: Gras/Erde/Sand aus der Vertexfarbe, Fels an steilen Hängen
  vec3 vc = diffuseColor.rgb;
  float green = clamp((vc.g - max(vc.r, vc.b)) * 6.0 + (macro - 0.5) * 0.3, 0.0, 1.0);
  float sandy = clamp((vc.r - vc.b) * 3.0 - 0.6, 0.0, 1.0) * (1.0 - green);
  float rock = smoothstep(0.80, 0.60, n.y + (macro - 0.5) * 0.12), mulde = clamp(vSurf, 0.0, 1.0), kuppe = clamp(-vSurf, 0.0, 1.0), rinne = vSurfRot.x;
  rock *= 1.0 - smoothstep(1.9, 2.8, vc.r / max(vc.b, 1e-3)) * smoothstep(0.22, 0.15, vc.r);   // dunkelbraune Böschungen (Gräben) bleiben Erde
  float far = smoothstep(14.0, 70.0, abst), lum = dot(vc, vec3(0.3, 0.59, 0.11)), fl = rausch(vWPos.xz * 0.21), fein = rausch(vWPos.zx * 0.93 + 0.21), w2 = fract(sWurf + 0.618), w3 = fract(sWurf + 0.236);
  vec3 col;
  // Wiederholungen brechen: Flächen von einigen Metern greifen an verschiedenen Stellen ins Foto, die Grenzen verlaufen sich
  vec2 versatz; { float vz = rausch(vWPos.xz * 0.0137 + 0.61) * 14.0 + fl * 0.8, vi = floor(vz) + step(w2, smoothstep(0.3, 0.7, fract(vz))); versatz = fract(vec2(vi * 0.379, vi * 0.713)); }
  if (rock + (fein - 0.5) * 0.5 * step(0.01, rock) * step(rock, 0.99) > 0.5) {
    vec3 vf = mix(vec3(lum), vc, 0.62) * 0.62; bool fern = w3 < smoothstep(60.0, 220.0, abst); vec4 ra; vec3 rn; float rr; surfTri(30.0, fern ? vWPos * 0.23 + 5.3 : vWPos, n, blick, sonne, nah, versatz, ra, rn, rr);
    if (abst < 22.0) { float k = smoothstep(22.0, 9.0, abst); vec4 fa; vec3 fn; float fr; surfTri(7.0, vWPos * 1.7, n, blick, sonne, 0.0, versatz.yx, fa, fn, fr); ra.rgb *= mix(vec3(1.0), fa.rgb, k * 0.75); rn = normalize(rn + (fn - n) * k * 0.8); }   // aus der Nähe: Korn und Flechten des Gesteins
    vec3 rc = mix(mix(vec3(lum), vf, 0.35) * 0.9, surfMean(30.0), surfAbs(30.0)) * ra.rgb;
    float band = rausch(vec2(vWPos.y * 0.11 + (vWPos.x * 0.14 - vWPos.z * 0.09) * 0.11, (vWPos.x + vWPos.z) * 0.006)), rf = rausch((vWPos.xz + vWPos.y * vec2(0.4, 0.7)) * 0.035);
    rc *= (1.0 - 0.55 * mulde + 0.18 * kuppe) * (0.72 + 0.56 * smoothstep(0.35, 0.65, band)) * (0.78 + 0.44 * smoothstep(0.3, 0.7, rf)) * (1.0 - 0.25 * rinne); rc *= mix(mix(vec3(1.42, 0.92, 0.60), vec3(1.24, 1.02, 0.78), smoothstep(0.36, 0.62, band)), vec3(1.0), uMoos);   // Schichten, Klüfte, Wasserstreifen; in der Wüste roter und heller Sandstein
    col = rc; sNw = rn; sRough = rr;
  } else {
  // graue (ungesättigte) Flächen sind befestigt: Asphalt/Beton (Hafen, Straßen, Flugfeld)
  float vmx = max(vc.r, max(vc.g, vc.b)), vmn = min(vc.r, min(vc.g, vc.b));
  float paved = smoothstep(0.2, 0.09, (vmx - vmn) / max(vmx, 1e-3)) * (1.0 - green) * (1.0 - sandy);
  vc = mix(vec3(lum), vc, 0.62) * 0.62;   // gemalte Grundfarben auf natürliche Albedo bringen
  float nahB = smoothstep(16.0, 5.0, abst);
  // Bodenkarte: Streu unter Bäumen, abgetretene Wege, Nässe, Ecken
  vec4 bk = texture2D(bodenTex, vWPos.xz / (2.0 * gndHalf) + 0.5) * smoothstep(gndHalf + 0.5, gndHalf - 1.5, max(abs(vWPos.x), abs(vWPos.z)));
  float teer = smoothstep(0.38, 0.62, texture2D(strTex, vWPos.xz / (2.0 * gndHalf) + 0.5).r + (fl - 0.5) * 0.35); green *= 1.0 - teer; sandy *= 1.0 - teer; paved = max(paved, teer); vc = mix(vc, vec3(0.115, 0.116, 0.12), teer); vmx = mix(vmx, 0.3, teer);
  float streu = smoothstep(0.12, 0.62, bk.g + (fl - 0.5) * 0.5) * (1.0 - paved * 0.85) * (1.0 - sandy * 0.7), weg = smoothstep(0.18, 0.62, bk.b + (fl - 0.5) * 0.45) * (1.0 - paved);
  // offene Erde: an Böschungen, Kanten und in ausgewaschenen Rinnen; ausgefranst über das feine Rauschen
  float blank = smoothstep(0.42, 0.66, smoothstep(0.945, 0.80, n.y) * 0.8 + kuppe * 0.42 + rinne * 0.75 + (fl - 0.5) * 0.7 + (fein - 0.5) * 0.35) * (1.0 - paved) * (1.0 - sandy);
  green *= 1.0 - 0.9 * blank;
  float wG = green * (1.0 - 0.92 * streu) * (1.0 - weg), wS = sandy * (1.0 - 0.45 * weg) * (1.0 - streu), wP = paved, wF = streu * (1.0 - 0.75 * weg), rest = max(0.0, 1.0 - wG - wS - wP - wF);
  float wK = rest * clamp(smoothstep(0.50, 0.72, macro + (fl - 0.5) * 0.3 + rinne * 0.35) * 0.7 + weg * 0.45, 0.0, 0.85) + wP * bk.b * 0.25, wD = rest - min(rest, wK);
  float trocken = smoothstep(0.50, 0.74, macro + (fl - 0.5) * 0.25 + kuppe * 0.22 - mulde * 0.25 - rinne * 0.3);
  vec3 wiese = lum * mix(vec3(0.35, 0.40, 0.135), vec3(0.54, 0.47, 0.24), trocken);   // satte und trockene Stellen
  // Je Bildpunkt gilt genau eine Bodenart. Nah entscheidet die Höhe (Steine schauen aus der Erde, Erde liegt in den Fugen), fern wird nach Gewicht gewürfelt
  vec2 bp = vWPos.xz, bx = dFdx(bp), by = dFdy(bp); float ff = max(dot(bx, bx), dot(by, by)) * uMip.y * uMip.y, typ = 9.0, best = -1e9, schaerfe = mix(4.0, 1.0, smoothstep(8.0, 40.0, abst));
  float bt[ 6 ] = float[ 6 ](8.0, 9.0, 14.0, 18.0, 10.0, 17.0), bw[ 6 ] = float[ 6 ](wG, wD, wK, wF, wS, wP);
  for (int i = 0; i < 6; i++) { if (bw[i] < 0.03) continue; float s = surfScale(bt[i]), h = abst < 40.0 ? textureLod(surfA, vec3((bp * s + versatz), bt[i]), clamp(11.0 + 0.5 * log2(ff * s * s + 1e-12), 0.0, 9.0)).a : 0.5, u = clamp(fract(sWurf + float(i) * 0.618), 0.02, 0.98), p = (log(bw[i]) + (h - 0.5) * 3.2) * schaerfe${Q >= 1 ? ' - log(-log(u))' : ''}; if (p > best) { best = p; typ = bt[i]; } }
  float istG = typ == 8.0 ? 1.0 : 0.0, istS = typ == 10.0 ? 1.0 : 0.0, istP = typ == 17.0 ? 1.0 : 0.0, s = surfScale(typ);
  vec3 grund = typ == 8.0 ? mix(vc * 0.7, wiese, 0.7) : typ == 14.0 ? mix(vc, vec3(lum) * 0.62, 0.5) : typ == 17.0 ? vc * (0.5 + vmx * 0.9) : vc; float relief = typ == 8.0 ? 1.15 : typ == 17.0 ? 1.1 : typ == 10.0 ? 0.75 : 1.5;
  vec2 p2 = mat2(0.94, 0.34, -0.34, 0.94) * bp * s * 0.19 + 0.37 + versatz; vec4 a2 = entpackt(texture(surfA, vec3(p2, typ), uMip.x)), A; vec2 tn;
  if (w3 < far) { A = a2; tn = texture(surfB, vec3(p2, typ), uMip.x).rg; }   // weit weg: größerer Maßstab gegen sichtbare Wiederholung
  else { vec2 uv = bp * s + versatz, dx = bx * s * uMip.y, dy = by * s * uMip.y;
    ${tiefe ? `float rel = stB[int(typ + 0.5)].w * nah; if (rel > 0.0015) { float vn = max(dot(blick, n), 0.22), ln = dot(sonne, n); hinein(typ, uv, blick.xz / vn * rel * s, ln > 0.02 ? sonne.xz / max(ln, 0.16) * rel * s : vec2(99.0), clamp(10.0 + 0.5 * log2(ff * s * s + 1e-12), 0.0, 9.0), nah); }` : ''}
    A = entpackt(textureGrad(surfA, vec3(uv, typ), dx, dy)); tn = textureGrad(surfB, vec3(uv, typ), dx, dy).rg; A.rgb *= mix(1.0, dot(a2.rgb, vec3(0.33333)), 0.5); }
  vec3 Ns = vec3((tn * 2.0 - 1.0) * relief, 0.0); sRough = clamp(surfRauh(typ, A), 0.3, 1.0);
  { vec3 b = mix(grund, surfMean(typ), typ == 8.0 ? mix(surfAbs(typ), 0.15, far) : surfAbs(typ)), tc = A.rgb; tc *= mix(1.0, clamp(0.55 + dot(tc, vec3(0.33333)) * 0.5, 0.0, 1.1), 0.6); col = mix(b * tc, tc, festAnteil(typ, A)); }
  col *= 1.0 - 0.45 * smoothstep(0.42, 0.12, A.a) * (1.0 - far);   // tief im Relief kommt weniger Licht an
  // Mulden schattiger und feuchter, Kuppen ausgeblichen; auf Entfernung Grasbüschel und Flecken statt einer glatten Fläche
  col *= 1.0 - (0.30 + 0.24 * istG) * wG * (1.0 - 0.5 * far);   // zwischen den Halmen kommt wenig Licht an
  col *= 1.0 - 0.30 * mulde - 0.14 * rinne + 0.10 * kuppe;
  { float bu = smoothstep(0.30, 0.70, fein * 0.55 + fl * 0.45); col *= mix(1.0, mix(0.70, 1.22, bu), far * (1.0 - paved) * 0.85); float fk = rausch(vWPos.xz * 0.0083 + 0.4); col *= mix(vec3(1.0), mix(vec3(0.84, 0.90, 0.80), vec3(1.14, 1.08, 0.98), smoothstep(0.36, 0.64, fk)), 1.0 - paved); }
  // Sandrippeln quer zum Wind
  if (istS > 0.5) { float ph = (vWPos.x * 0.86 + vWPos.z * 0.5) * 34.0 + (fl - 0.5) * 26.0 + (fein - 0.5) * 7.0, st = wS * nahB * smoothstep(0.35, 0.6, macro + (fl - 0.5) * 0.4) * (1.0 - weg) * smoothstep(1.2, 0.5, fwidth(ph)); Ns.xy += vec2(0.86, 0.5) * cos(ph) * 0.26 * st; col *= 1.0 + 0.07 * sin(ph) * st; }
  // Nässe: dunkler Rand, darin spiegelnde Pfützen (sie füllen zuerst die Tiefen des Reliefs)
  float nassK = bk.a * (1.0 - wG * 0.85) * smoothstep(0.93, 0.985, n.y), pf = smoothstep(0.52, 0.68, nassK + (0.5 - A.a) * 0.22);
  col *= 1.0 - 0.42 * smoothstep(0.08, 0.45, nassK); sRough = mix(sRough, 0.55, smoothstep(0.1, 0.5, nassK) * 0.7); col = mix(col, col * 0.32 + vec3(0.010, 0.009, 0.007), pf); sRough = mix(sRough, 0.05, pf); Ns.xy *= 1.0 - pf; sMikro = mix(sMikro, 1.0, pf);
  col *= 1.0 - 0.6 * bk.r;
  sNw = normalize(vec3(n.x + Ns.x, n.y, n.z + Ns.y)); }
  diffuseColor.rgb = col * (0.80 + 0.40 * macro);` : `
  float sT = floor(vSurf + 0.5), fas = floor((vSurf - sT) * 10.0 + 0.5); if (sT < 0.0) sT = 16.0;   // Zehntelstelle: Faserrichtung (maserung.js)
${platten ? `  float drA = 0.0, blech = 0.0; vec3 drC = vec3(0.03, 0.032, 0.036); if (sT == 34.0) {   // bedruckt: Die Eckfarbe nennt den Ort auf dem Gegenstand (druck.js)
    vec3 z = vColor; float k = floor(z.z); drA = druck(z, dFdx(z.xy) * uMip.y, dFdy(z.xy) * uMip.y); vec3 st = ${mode === 'prop' ? 'vStueck' : 'vec3(0.4)'}; sT = k > 4.5 && k < 8.5 ? 2.0 : 16.0; diffuseColor.rgb = k == 4.0 ? vec3(0.74, 0.74, 0.70) : st;
    blech = step(k, 3.5); if (k < 3.5 || k > 9.5) { drC = dot(st, vec3(0.3, 0.59, 0.11)) > 0.27 ? vec3(0.035, 0.045, 0.08) : vec3(0.72, 0.72, 0.69); drA *= 0.45 + 0.55 * smoothstep(0.30, 0.55, rausch(z.xy * 0.37 + fract(z.z) * 9.0)); } else if (k > 4.5) drA *= 0.35 + 0.55 * smoothstep(0.34, 0.6, rausch(z.xy * 0.7 + fract(z.z) * 9.0)); }` : ''}
  if (sT == 5.0) {   // Dachziegel (haus.js): Die Eckfarbe nennt die Pfanne (quer, Reihe) und eine Kennzahl. Jede Spalte greift woanders ins Bild, so wiederholt sich nichts
    vec3 z = diffuseColor.rgb; float einzeln = step(31.5, z.b), kz = z.b - 32.0 * einzeln, alter = floor(kz) / 15.0, sp = floor(z.r), h1 = fract(sin(sp * 12.9898 + 4.1) * 43758.5453), h2 = fract(h1 * 61.7);
    vec2 uv = vec2((floor(h1 * 12.0) + z.r - sp) / 12.0, (z.g + floor(h2 * 8.0)) * 0.125), dx = dFdx(z.rg) * vec2(0.083333, 0.125), dy = dFdy(z.rg) * vec2(0.083333, 0.125);
    vec4 A = entpackt(textureGrad(surfA, vec3(uv, 5.0), dx * uMip.y, dy * uMip.y)); vec2 q = textureGrad(surfB, vec3(uv, 5.0), dx * uMip.y, dy * uMip.y).rg * 2.0 - 1.0;
    if (einzeln > 0.5) q -= textureLod(surfB, vec3(uv, 5.0), 4.0).rg * 2.0 - 1.0;   // die einzelne Pfanne ist schon gewölbt: aus dem Bild nur das Feine
    vec3 p1 = cross(dFdy(vWPos), n), p0 = cross(n, dFdx(vWPos)), tq = p1 * dx.x * 12.0 + p0 * dy.x * 12.0, th = p1 * dx.y * 8.0 + p0 * dy.y * 8.0; float l = max(dot(tq, tq), dot(th, th));
    sNw = l > 0.0 ? normalize(n + (tq * q.x + th * q.y) * inversesqrt(l) * (gl_FrontFacing ? 1.0 : -1.0)) : n; sRough = clamp(surfRauh(5.0, A), 0.5, 1.0);
    vec3 c = surfMean(5.0) * A.rgb; float g = dot(c, vec3(0.3, 0.59, 0.11)), mo = smoothstep(0.48, 0.74, macro) * smoothstep(0.2, 0.6, n.y);
    c = mix(c, g * vec3(1.08, 0.98, 0.86), alter * 0.8) * fract(kz) * 2.0 * mix(vec3(1.0), vec3(0.66, 0.68, 0.60), mo * (0.35 + 0.5 * alter)); diffuseColor.rgb = c * (0.86 + 0.28 * macro);
  } else {
 ${mode === 'liegend' ? ' bool bruch = sT > 29.0; if (bruch) sT = 11.0; vec3 holzC = diffuseColor.rgb;' : ''}
  ${platten ? 'bool lichtpl = sT == 29.0; if (lichtpl) sT = 6.0;' : ''}
  vec2 rt = vSurfRot; mat3 dreh = mat3(rt.x, 0.0, rt.y, 0.0, 1.0, 0.0, -rt.y, 0.0, rt.x);   // Welt -> Achsen des Gebäudes
  vec3 w2 = dreh * vWPos, n2 = dreh * n, k2 = dreh * blick, l2 = dreh * sonne, w3 = w2; vec2 versatz = vec2(0.0); float fleck = 0.0;${platten ? '' : ' float blech = 0.0;'}
  if (sT == 0.0 || sT == 3.0) {   // Putz und Lehm: kein Muster, das sich alle zwei Meter wiederholt; stellenweise ist er abgefallen
    float vz = rausch((w2.xz + w2.y * vec2(0.6, 0.9)) * 0.041 + 0.17) * 11.0, vi = floor(vz) + step(fract(sWurf + 0.618), smoothstep(0.35, 0.65, fract(vz))); versatz = fract(vec2(vi * 0.379, vi * 0.713)); }
  float abn = sT == 16.0 ? fas : 0.0; if (sT == 16.0) fas = 0.0;   // beim Lack ist die Zehntelstelle die Abnutzung: 0 üblich, 1 neu, 2 stark, 3 Schrott, 4 Klarlack (Autos)
  if (fas > 0.5) { if (fas < 1.5) { w3 = w3.yxz; n2 = n2.yxz; k2 = k2.yxz; l2 = l2.yxz; } else if (fas < 2.5) { w3 = w3.xzy; n2 = n2.xzy; k2 = k2.xzy; l2 = l2.xzy; } else { w3 = w3.zyx; n2 = n2.zyx; k2 = k2.zyx; l2 = l2.zyx; } }
  vec4 A; vec3 nl; surfTri(sT, w3, n2, k2, l2, nah, versatz, A, nl, sRough); nl = fas < 0.5 ? nl : fas < 1.5 ? nl.yxz : fas < 2.5 ? nl.xzy : nl.zyx;
  if (sT == 0.0) {   // Putz: überwiegend heil, abgeplatzt nur in Flecken und unten am Sockel
    float fl = rausch((w2.xy + w2.zy) * 0.11 + 0.17), da = smoothstep(0.53, 0.66, fl * 0.75 + macro * 0.32);
    A.rgb = mix(vec3(1.07) + (A.rgb - 1.0) * 0.2, A.rgb, da); vec3 nw = fas < 0.5 ? n2 : fas < 1.5 ? n2.yxz : fas < 2.5 ? n2.xzy : n2.zyx; nl = normalize(mix(nw, nl, 0.3 + 0.7 * da)); }
  sNw = vec3(nl.x * rt.x + nl.z * rt.y, nl.y, -nl.x * rt.y + nl.z * rt.x);
  if (sT == 1.0) {   // Backstein: über Jahrzehnte verrußt, stellenweise ausgewaschen und nachgebessert; nie eine gleichmäßig rote Fläche
    vec2 bv = w2.xy + w2.zy; float a1 = rausch(bv * 0.105 + 0.43), a2 = rausch(vec2(bv.x * 0.31, bv.y * 0.12) + 0.71), g = dot(A.rgb, vec3(0.3333));
    float russ = smoothstep(0.40, 0.70, a1 * 0.6 + a2 * 0.4), hell = smoothstep(0.60, 0.36, a1 * 0.45 + a2 * 0.55); A.rgb = mix(vec3(g), A.rgb, mix(0.80, 0.55, russ)) * mix(0.86, 0.50, russ) * mix(vec3(1.0), vec3(1.10, 1.09, 1.06), hell); sRough = min(1.0, sRough + 0.04 * russ); }
  vec3 tintAlt = diffuseColor.rgb;
  if (sT == 16.0) {   // Lack: Abplatzer mit Rost, blanke Kratzer, Rostfahnen; oben ausgeblichen und staubig, unten am stärksten mitgenommen
    float hb = vWPos.y - texture2D(gndTex, vWPos.xz / (2.0 * gndHalf) + 0.5).r, M = A.a, fl = rausch((w2.xy + w2.zy) * 0.23 + 0.37), klar = step(3.5, abn), ab = klar > 0.5 ? 0.0 : abn < 0.5 ? 0.34 : abn < 1.5 ? 0.0 : abn < 2.5 ? 0.66 : 0.95;
    ab = clamp(ab * (0.45 + 1.25 * smoothstep(0.30, 0.68, fl * 0.7 + macro * 0.3)) + step(0.01, ab) * 0.22 * smoothstep(0.5, 0.0, hb) * step(-0.6, hb), 0.0, 1.0) * uWetter;
    float sw = mix(1.08, 0.36, ab), cp = smoothstep(sw - 0.03, sw + 0.05, M), frei = smoothstep(0.30, 0.12, M), wand = smoothstep(0.75, 0.3, n.y), fa, sz; { vec2 q = clamp(1.02 - A.gb / max(A.r, 0.05), 0.0, 1.0); fa = q.x * 1.4 * frei * wand * min(ab * 1.6, 1.0); sz = max(q.y - 0.04, 0.0) * frei * ab; } vec3 lk = ${platten ? 'mix(diffuseColor.rgb, drC, drA)' : 'diffuseColor.rgb'} * mix(1.0, 0.80, uWetter * step(0.01, ab)) * mix(0.86, A.r, frei) * (1.0 - sz);
    float oben = smoothstep(0.4, 0.95, n.y) * uWetter, gr = dot(lk, vec3(0.3, 0.59, 0.11)); lk = mix(lk, vec3(gr) * 1.08 + 0.008, 0.08 + 0.20 * oben); lk = mix(lk, vec3(0.150, 0.128, 0.100), oben * step(0.01, ab) * (0.08 + 0.34 * smoothstep(0.35, 0.65, rausch(w2.xz * 0.61))));
    lk = mix(lk, vec3(0.150, 0.074, 0.036), fa * 0.85); vec3 rst = A.rgb;
    if (abn > 1.5) {   // stark mitgenommen: dieselbe Zeichnung noch einmal fünfmal so groß. Handgroße Rostflächen und meterlange Fahnen sieht man auch von weitem
      vec2 g2 = (abs(n2.x) > abs(n2.z) ? w2.zy : w2.xy) * 0.083 + 0.31 + versatz; vec4 A2 = entpackt(texture(surfA, vec3(g2, 16.0), uMip.x)); float f1 = rausch((w2.xy + w2.zy) * 2.3 + w2.y), s2 = mix(1.0, 0.44, ab), c2 = smoothstep(s2 - 0.03, s2 + 0.03, A2.a + (f1 - 0.5) * 0.42) * step(0.10, A2.a), fr2 = smoothstep(0.30, 0.12, A2.a);
      lk = mix(lk, vec3(0.165, 0.086, 0.044), clamp(1.0 - A2.g / max(A2.r, 0.05), 0.0, 1.0) * 1.4 * fr2 * wand * ab * 0.75); rst = mix(rst, mix(vec3(0.120, 0.052, 0.028), vec3(0.270, 0.125, 0.055), smoothstep(0.36, 0.62, f1)), c2 * (1.0 - cp)); cp = max(cp, c2); }
    diffuseColor.rgb = vec3(1.0); A = vec4(mix(lk, rst, cp), 0.0); sRough = mix(0.40 + 0.22 * ab + 0.25 * oben + 0.2 * fa, 0.86, cp); nl = normalize(mix(n2, nl, cp));
    if (klar > 0.5) {   // Autolack unter Klarlack: spiegelt scharf, wo er sauber ist. Obenauf liegt Staub mit eingetrockneten Regentropfen, unten Spritzdreck von der Straße
      vec2 su = abs(n2.x) > abs(n2.z) ? w2.zy : w2.xy; float s1 = rausch(w2.xz * 0.83 + 0.2), s2 = rausch(w2.xz * 7.3), s3 = rausch(su * vec2(5.1, 3.7)), lauf = rausch(vec2(su.x * 3.9, su.y * 0.22)),
      s4 = rausch(w2.xz * 23.0), s5 = rausch(w2.xz * 61.0), korn = clamp(0.5 + (s2 - 0.5) * 0.9 + (s4 - 0.5) * 1.5 + (s5 - 0.5) * 1.3, 0.0, 1.0); float st = uWetter * (oben * (0.05 + 0.26 * korn * (0.35 + 0.65 * smoothstep(0.30, 0.70, s1))) + wand * 0.10 * smoothstep(0.42, 0.72, lauf)), sp = uWetter * step(-0.6, hb) * smoothstep(0.62, 0.08, hb + (s3 - 0.5) * 0.55 + (s1 - 0.5) * 0.3) * wand * 0.72;
      vec3 bl = pow(max(${platten ? 'mix(tintAlt, drC, drA)' : 'tintAlt'}, 0.0), vec3(1.4)); A.rgb = mix(mix(bl * (0.97 + 0.06 * s1), vec3(0.205, 0.178, 0.140), st), vec3(0.128, 0.103, 0.074) * (0.75 + 0.5 * s3), sp); sRough = clamp(0.11 + 0.75 * st + 0.8 * sp, 0.11, 0.95); nl = n2; }
    if (blech > 0.5 && klar < 0.5) { vec2 dp = (abs(n2.x) > abs(n2.z) ? w2.zy : w2.xy) * vec2(0.17, 0.12) + versatz; float d0 = rausch(dp); vec2 dg = vec2(rausch(dp + vec2(0.012, 0.0)) - d0, rausch(dp + vec2(0.0, 0.012)) - d0) * 1.5; nl = normalize(nl + (abs(n2.x) > abs(n2.z) ? vec3(0.0, dg.y, dg.x) : vec3(dg.x, dg.y, 0.0))); } }   // Beulen im dünnen Blech
  vec3 tintC = A.rgb;
  diffuseColor.rgb = mix(mix(diffuseColor.rgb, surfMean(sT), surfAbs(sT)) * tintC, tintC, festAnteil(sT, A)) * (0.84 + 0.32 * macro);
  ${platten ? 'if (sT == 2.0) diffuseColor.rgb = mix(diffuseColor.rgb, drC, drA);' : ''}
  if (sT == 25.0) {   // gebrannter Ton: Brandflecken, Kalkausblühungen, feine Drehrillen, unten Erde; an Dachteilen stellenweise Moos und Ruß
    float gl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), mo = smoothstep(0.5, 0.75, macro) * max(n.y, 0.0), t1 = rausch(w2.xz * 1.9 + w2.y * vec2(0.9, 1.3)), t2 = rausch((w2.xy + w2.zy) * 7.3), t3 = rausch(vec2((w2.x + w2.z) * 0.9, w2.y * 21.0)), kalk = smoothstep(0.50, 0.80, t1 * 0.6 + t2 * 0.4) * (1.0 - abs(n.y));
    diffuseColor.rgb = mix(vec3(gl), diffuseColor.rgb, 0.74 - 0.2 * mo) * mix(vec3(0.95), vec3(0.66, 0.70, 0.58), mo) * (0.66 + 0.5 * t1 + 0.22 * t2) * (0.93 + 0.14 * t3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.26, 0.21), kalk * 0.34);
    sRough = 0.93; sNw = normalize(sNw + vec3(0.0, (t3 - 0.5) * 0.55 * (1.0 - abs(n.y)), 0.0) + (t2 - 0.5) * 0.12); }
  if (sT == 7.0) { float mo = smoothstep(0.62, 0.86, n.y + (macro - 0.5) * 0.9 + (A.r - 1.0) * 0.125) * uMoos; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.052, 0.068, 0.022) * (0.6 + A.g * 0.5), mo * 0.85); }   // Fels: oben bemoost
  sRough = clamp(sRough + (macro - 0.5) * 0.12, 0.04, 1.0);
  sMetal = surfMetal(sT);
  ${mode === 'liegend' ? `if (bruch) {   // frisch gerissenes Holz: helle Fasern in Längsrichtung, dazwischen dunklere Risse
    float f1 = rausch(vec2(vWPos.x * 2.3 + vWPos.z * 1.1, vWPos.y * 0.16)), f2 = rausch(vec2(vWPos.z * 5.1 - vWPos.x * 3.7, vWPos.y * 0.3 + 0.4));
    float f3 = rausch(vec2((vWPos.x + vWPos.z * 0.7) * 11.0, vWPos.y * 0.7)); diffuseColor.rgb = holzC * (0.5 + 0.9 * f1) * mix(0.5, 1.1, smoothstep(0.36, 0.58, f2)) * mix(0.66, 1.14, smoothstep(0.38, 0.6, f3)); sRough = 0.86; sMetal = 0.0; sNw = normalize(n + vec3((f2 - 0.5) * 0.7, 0.0, (f1 - 0.5) * 0.7)); }
  sNw = normalize(mat3(modelMatrix) * sNw); if (false)` : ''}
  { // Verwitterung: Spritzschmutz am Sockel, senkrechte Regenspuren, Staub auf waagerechten Flächen
    float hg = vWPos.y - texture2D(gndTex, vWPos.xz / (2.0 * gndHalf) + 0.5).r, wall = smoothstep(0.75, 0.35, abs(n.y));
    float ax = smoothstep(0.35, 0.65, n.x * n.x / max(n.x * n.x + n.z * n.z, 1e-4));   // Seite x oder z, weich überblendet (runde Flächen: keine verzerrten Schlieren)
    vec2 vH = (ax > fract(sWurf + 0.382) ? vWPos.zy : vWPos.xy); float ns = rausch(vH * 0.31), st = rausch(vec2(vH.x * 0.55, vH.y * 0.035 + 0.2));
    float grime = wall * smoothstep(0.95, 0.0, hg + (ns - 0.5) * 1.3) * 0.62 * step(-0.6, hg) * max(uWetter, 0.1), run = wall * smoothstep(0.52, 0.78, st) * 0.34 * (1.0 - sMetal) * uWetter;
    vec3 dirtC = vec3(0.105, 0.086, 0.062);
    diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - run), dirtC * (0.7 + 0.6 * ns), grime);
    sRough = mix(sRough, 0.96, grime); sMetal *= 1.0 - grime; }
  ${platten ? `if (lichtpl) {   // Lichtplatte: Kunststoff mit Glasfasern, vergilbt, mit Algen und Schmutz, der sich längs des Gefälles abgesetzt hat. Von innen sieht man das Tageslicht hindurch
    float sch = rausch(vec2(w2.x * 1.3, w2.z * 0.06 + 0.3)), al = smoothstep(0.42, 0.78, rausch(w2.xz * 0.27) * 0.55 + sch * 0.55); vec3 pl = mix(vec3(0.70, 0.71, 0.60), vec3(0.22, 0.23, 0.13), al * 0.8) * (0.9 + 0.2 * rausch(w2.xz * 2.1));
    diffuseColor.rgb = pl * 0.7; sRough = 0.55; sMetal = 0.0; sDurch = pl * pl * 0.5; }` : ''}
  }`}
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = sRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = sMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(sNw, 0.0)).xyz);');
    if (platten) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
if (sDurch.g > 0.0) {   // Licht von der anderen Seite: Sonne, wo sie hinscheint, und Himmel, wenn man selbst im Dunkeln steht
  vec3 hd = RECIPROCAL_PI * directionalLights[0].color * sonnenAnteil * max(-dot(geometryNormal, directionalLights[0].direction), 0.0);
  #ifdef INDIREKT
  hd += (1.0 - smoothstep(0.35, 0.9, dot(giA, vec3(0.2126, 0.7152, 0.0722)) / max(uGiH.w, 1e-4))) * uGiH.w * vec3(0.88, 1.0, 1.14);
  #endif
  reflectedLight.directDiffuse += sDurch * hd;
}
#endif`);
  };
  material.customProgramCacheKey = () => 'surf33-' + mode;
  material.needsUpdate = true;
  return material;
}

/** Abwärtskompatibel: alter Name des Atlas (wird nirgends mehr als 2D-Textur gebraucht) */
