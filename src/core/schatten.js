import * as THREE from 'three';
import { TEIL, gib, S, tausch, stell } from './geteilt.js';
import { alleZeigen } from '../world/sicht.js';

/** Sonnenschatten in vier Stufen: ganz nah auf den Zentimeter genau, dann immer gröber bis über die Hügel hinaus.
 *  Jede Stufe ist eine Aufnahme der Welt aus Sicht der Sonne; alle liegen als Lagen in EINER Textur (die Grafikkarte erlaubt nur 16 Texturen je Material).
 *  Nahe Stufen entstehen jedes Bild neu, ferne seltener, die fernste nur, wenn man weit gelaufen ist.
 *  Der Rand wird mit dem Abstand zum Hindernis breiter, wie es die Größe der Sonnenscheibe verlangt: am Pfosten unten scharf, an der Dachkante weich.
 *  Dazu ziehen große, weiche Wolkenschatten über das Land.
 *  Alles rechnet in „Sonnenkoordinaten“: x und y quer zum Licht, z zur Sonne hin. Sie gelten für alle Stufen, jede ist nur ein Ausschnitt davon. */
const Z0 = 1200, N = 4, EGO = 4, GI = 5;   // halbe Tiefe des erfassten Raums; Stufen der Welt; Lage für den Eigenschatten der Ego-Waffe; Lage rund um den Spieler für das indirekte Licht (indirekt.js)
const AUS = [13, 42, 135, 420];    // halbe Kantenlänge der Stufen in m

Object.assign(TEIL, {
  uSch: stell(), uSchRoh: stell(),
  uSchR: new Float32Array(9),      // Welt -> Sonnenkoordinaten
  uSchK: new Float32Array(16),     // je Stufe: Mitte x, y; 1 / Kantenlänge; Größe eines Schattenpunkts in m
  uSchZ: new Float32Array(4),      // x: an, y: 1 / (2 Z0), z: Halbschatten je m Abstand, w: Ego-Eigenschatten an
  uSchER: new Float32Array(9), uSchE: new Float32Array(4),   // dasselbe für die Ego-Waffe
  uWolk: new Float32Array(4),      // Wolkenschatten: Versatz x, y; Stärke; Bedeckung
  uSchG: new Float32Array([0, 0, 1e6, 0]),   // Ausschnitt für das indirekte Licht: Mitte x, y; 1 / Kantenlänge; Abstand gegen Selbstschatten in m
});
for (const k of ['uSch', 'uSchRoh', 'uSchR', 'uSchK', 'uSchZ', 'uSchER', 'uSchE', 'uWolk']) gib(k, TEIL[k]);

export const WOLKEN_GLSL = `
float wHash( vec2 p ) { vec3 q = fract( p.xyx * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float wRausch( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( wHash( i ), wHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( wHash( i + vec2( 0.0, 1.0 ) ), wHash( i + 1.0 ), f.x ), f.y ); }
/** Anteil der Sonne, den die Wolken an dieser Stelle durchlassen; l = Ort in Sonnenkoordinaten */
float wolkenLicht( vec2 l ) { if ( uWolk.z <= 0.0 ) return 1.0; vec2 q = l * 0.0062 + uWolk.xy; float n = wRausch( q ) * 0.62 + wRausch( q * 2.7 + 5.3 ) * 0.27 + wRausch( q * 6.1 + 1.7 ) * 0.11; return 1.0 - uWolk.z * smoothstep( uWolk.w, uWolk.w + 0.16, n ); }`;
export const SCHATTEN_KOPF = 'uniform highp sampler2DArrayShadow uSch; uniform highp sampler2DArray uSchRoh; uniform mat3 uSchR, uSchER; uniform vec4 uSchK[ 4 ]; uniform vec4 uSchZ, uSchE, uWolk;';
S.lights_pars_begin += `
${SCHATTEN_KOPF}
${WOLKEN_GLSL}
const vec2 SCH5[ 5 ] = vec2[ 5 ]( vec2( 0.316, 0.0 ), vec2( - 0.404, 0.370 ), vec2( 0.0618, - 0.7044 ), vec2( 0.5092, 0.6639 ), vec2( - 0.9342, - 0.1653 ) );
/** Sonnenlicht am Ort l (Sonnenkoordinaten) auf einer Fläche mit Richtung n; die Tiefe jedes Abgriffs folgt der Neigung der Fläche, deshalb braucht es kaum Abstand */
float schattenLage( vec3 l, vec3 n, vec4 K, float lage, float zufall, float weit ) {
  n *= n.z < 0.0 ? - 1.0 : 1.0; l += n * K.w * mix( 1.5, 0.6, n.z ) + vec3( 0.0, 0.0, min( K.w, 0.004 ) + K.w * 0.25 );
  vec2 g = - n.xy / max( n.z, 0.17 ), uv = ( l.xy - K.xy ) * K.z + 0.5; float w = zufall * 6.2831853, cs = cos( w ), sn = sin( w ), s = 0.0, c = 0.0; mat2 D = mat2( cs, sn, - sn, cs );
  #ifdef LAUB
  // Halme und Blätter: zwei verstreute Abgriffe genügen, die zeitliche Glättung macht daraus einen weichen Rand
  { float a = ( ${Z0.toFixed(1)} - l.z ) * uSchZ.y; vec2 o = D * vec2( max( K.w * 1.1, 0.02 ), 0.0 ); return 0.5 * ( texture( uSch, vec4( uv + o * K.z, lage, a ) ) + texture( uSch, vec4( uv - o * K.z, lage, a ) ) ); }
  #endif
  for ( int i = 0; i < 4; i ++ ) { vec2 o = D * SCH5[ i ] * weit * 1.2; float h = texture( uSchRoh, vec3( uv + o * K.z, lage ) ).r, d = ${Z0.toFixed(1)} - h * ${(Z0 * 2).toFixed(1)} - ( l.z + dot( g, o ) ); if ( d > 0.01 + K.w * 1.2 ) { s += d; c += 1.0; } }
  float ref = ( ${Z0.toFixed(1)} - l.z ) * uSchZ.y, mitte = texture( uSch, vec4( uv, lage, ref ) );
  if ( c < 0.5 || ( c > 3.5 && mitte < 0.01 && s < 4.0 * 1.2 ) ) return mitte;   // rundum frei oder dicht hinter dem Hindernis: der weiche Filter bringt nichts
  float r = clamp( s / c * uSchZ.z, K.w * 0.9, weit ), e = 0.0;
  for ( int i = 0; i < 5; i ++ ) { vec2 o = D * SCH5[ i ] * r; e += texture( uSch, vec4( uv + o * K.z, lage, ref - dot( g, o ) * uSchZ.y ) ); }
  return ( e + mitte * 0.5 ) / 5.5;
}
/** welt: Ort, n: echte Flächenrichtung (Welt) */
float sonnenSchatten( vec3 welt, vec3 n, float zufall ) {
  vec3 l = uSchR * welt; float wolke = wolkenLicht( l.xy );
  for ( int i = uBild.w > 0.5 ? 1 : 0; i < 4; i ++ ) { vec2 d = abs( l.xy - uSchK[ i ].xy ) * uSchK[ i ].z; if ( max( d.x, d.y ) + zufall * 0.025 < 0.485 ) return wolke * schattenLage( l, uSchR * n, uSchK[ i ], float( i ), zufall, max( uSchK[ i ].w * 1.2, min( 0.30, uSchK[ i ].w * 14.0 ) ) ); }
  return wolke;
}`;
// In die Lichtschleife einsetzen: nur das erste Richtungslicht ist die Sonne
tausch('lights_fragment_begin', 'getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
		#if UNROLLED_LOOP_INDEX == 0
		if ( uSchZ.x > 0.5 && receiveShadow ) directLight.color *= sonnenAnteil;
		#endif`);
tausch('lights_fragment_begin', '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	float sonnenAnteil = 1.0;
	if ( uSchZ.x > 0.5 && receiveShadow ) {
		vec3 fn = normalize( cross( dFdx( geometryPosition ), dFdy( geometryPosition ) ) ), flaeche = fn * blickZuWelt; float zufall = ign( gl_FragCoord.xy, uBild.y ), zuSonne = 1.0;
		#ifndef LAUB
		zuSonne = smoothstep( -0.10, 0.02, dot( fn, directionalLights[ 0 ].direction ) ); sonnenAnteil = zuSonne;   // Liegt die Fläche selbst im Schatten, hilft auch ein Relief nicht, das sich zur Sonne neigt (Wellblech von unten)
		#endif
		#ifdef DURCHSCHEIN
		bool durch = sDurch.g > 0.0; if ( durch ) zuSonne = 1.0;   // Lichtplatten: Die Sonne kann auch von hinten kommen
		#else
		const bool durch = false;
		#endif
		if ( zuSonne > 0.0
		#ifndef DOUBLE_SIDED
		&& ( durch || dot( geometryNormal, directionalLights[ 0 ].direction ) > 0.0 )   // abgewandte Flächen bekommen ohnehin keine Sonne
		#endif
		) {
			sonnenAnteil = min( sonnenSchatten( weltOrt, flaeche, zufall ), vorVerd.y ) * zuSonne;
			if ( uSchZ.w > 0.5 ) { vec3 el = uSchER * ( cameraPosition + geometryPosition * mat3( viewMatrix ) ); sonnenAnteil = min( sonnenAnteil, schattenLage( el, uSchER * ( normalize( cross( dFdx( geometryPosition ), dFdy( geometryPosition ) ) ) * mat3( viewMatrix ) ), uSchE, ${EGO.toFixed(1)}, zufall, 0.006 ) ); }
			#ifdef MIKRO
			sonnenAnteil *= sMikro;   // feines Relief der Oberfläche (world/surface.js)
			#endif
		}
	}`);

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _o = new THREE.Vector3(1, 0, 0), _f = new THREE.Vector3(), _c = new THREE.Vector3(), _w = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function achsen(dir, R) { _z.copy(dir).normalize(); _x.crossVectors(UP, _z); if (_x.lengthSq() < 1e-6) _x.copy(_o); _x.normalize(); _y.crossVectors(_z, _x); R[0] = _x.x; R[1] = _y.x; R[2] = _z.x; R[3] = _x.y; R[4] = _y.y; R[5] = _z.y; R[6] = _x.z; R[7] = _y.z; R[8] = _z.z; }

/** Tiefentextur mit mehreren Lagen; vergleich: die Grafikkarte vergleicht beim Lesen selbst (weiche Kanten ohne Mehrkosten) */
function feld(renderer, g, lagen, vergleich) {
  const gl = renderer.getContext(), st = renderer.state, t = gl.createTexture(), p = (a, b) => gl.texParameteri(gl.TEXTURE_2D_ARRAY, a, b), f = vergleich ? gl.LINEAR : gl.NEAREST; st.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, g, g, lagen);
  p(gl.TEXTURE_MIN_FILTER, f); p(gl.TEXTURE_MAG_FILTER, f); p(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); p(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (vergleich) { p(gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); p(gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); } st.unbindTexture(); return t;
}
const binde = (renderer, t, tr) => { for (const [k, x] of [['uSch', t], ['uSchRoh', tr]]) { const p = renderer.properties.get(TEIL[k]); p.__webglTexture = x; p.__webglInit = true; } };
/** für weitere Renderer (Waffenbilder, Studios der Werkzeuge): ohne gebundene Schattentextur zeichnet die Grafikkarte nichts */
export function platzhalter(renderer) { binde(renderer, feld(renderer, 1, 1, true), feld(renderer, 1, 1, false)); return renderer; }

export class Schatten {
  constructor(renderer) {
    this.r = renderer; this.gl = renderer.getContext(); this.an = false; this.n = 0; this.nr = 0; this.faellig = []; this.neu = true; this.leib = null; this.halme = null; this.egoAn = false; this.bereich = 1; this.wolke = { x: 0, y: 0, k: 0, c: 0.5 };
    this._felder(1, 1, 1);   // Platzhalter: Schattentexturen müssen immer gebunden sein, auch im Menü
    this.L = AUS.map((a, i) => this._licht(a, i)); this.LE = this._licht(0.6, EGO); this.LG = this._licht(40, GI); this.giAn = this.giNeu = false;
    const M = renderer.shadowMap, alt = M.render, ich = this;
    M.render = function (lichter, scene, camera) {
      if (ich.an && ich.faellig.length && (scene === ich.scene || scene === ich.egoScene)) {
        const w = M.needsUpdate, rest = [], ziel = renderer.getRenderTarget(); if (ich.bereich < 1) ich.gl.depthRange(0, 1);   // die Ego-Waffe wird in einen schmalen Tiefenbereich gezeichnet, ihre Schattenaufnahme braucht den ganzen
        for (const l of ich.faellig) { if (l.scene !== scene) { rest.push(l); continue; } ich._lage(l.lage); if (l.alle) alleZeigen(true); const leib = l.lage === 0 ? ich.leib : null; if (leib) leib.visible = true; if (ich.halme) for (const m of ich.halme) m.castShadow = l.lage === 0;   // der eigene Körper ist unsichtbar, wirft aber Schatten (nur in der nächsten Stufe)
          M.needsUpdate = true; l.shadow.needsUpdate = true; alt.call(M, [l], scene, camera); if (l.alle) alleZeigen(false); if (leib) leib.visible = false; ich._kopie(l.lage); }
        ich.faellig = rest; M.needsUpdate = w; renderer.setRenderTarget(ziel); if (ich.bereich < 1) ich.gl.depthRange(0, ich.bereich);
      }
      alt.call(M, lichter, scene, camera);
    };
  }
  _licht(a, i) { const l = new THREE.DirectionalLight(), c = l.shadow.camera; c.left = c.bottom = -a; c.right = c.top = a; c.near = 0; c.far = 2 * Z0; c.updateProjectionMatrix(); l.lage = i; l.weite = a; l.dreh = new THREE.Vector3(9, 9, 9); l.fokus = new THREE.Vector3(1e9, 0, 0); return l; }
  /** Schattentexturen anlegen: n Punkte Kantenlänge, m für die grobe Kopie (Suche nach Hindernissen) */
  _felder(n, m, lagen) {
    const gl = this.gl;
    if (this.t) { gl.deleteTexture(this.t); gl.deleteTexture(this.tr); } this.t = feld(this.r, n, lagen, true); this.tr = feld(this.r, m, lagen, false); this.n = n; this.m = m;
    binde(this.r, this.t, this.tr);
    if (!this.fbR) { this.fbR = gl.createFramebuffer(); this.fbW = gl.createFramebuffer(); }
    if (this.rt) { this.rt.dispose(); this.rt = null; } if (n < 2) return;
    this.rt = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RedFormat, depthBuffer: false }); this.r.initRenderTarget(this.rt);
    for (const l of [...this.L, this.LE, this.LG]) { l.shadow.map = this.rt; l.shadow.mapSize.set(n, n); }
  }
  /** Tiefe der nächsten Aufnahme landet in dieser Lage */
  _lage(i) { const r = this.r, gl = this.gl; r.setRenderTarget(this.rt); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.t, 0, i); }
  _kopie(i) {
    const gl = this.gl, st = this.r.state; st.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbR); gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.t, 0, i); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fbW); gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.tr, 0, i);
    gl.blitFramebuffer(0, 0, this.n, this.n, 0, 0, this.m, this.m, gl.DEPTH_BUFFER_BIT, gl.NEAREST); st.bindFramebuffer(gl.READ_FRAMEBUFFER, null); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }

  /** scene: Welt, dir: Richtung zur Sonne, q: Grafikstufe; wolken: Stärke 0…1 */
  einrichten(scene, dir, q, wolken = 0, bedeckung = 0.5) {
    this.scene = scene; this.an = q > 0 && !!dir; TEIL.uSchZ[0] = 0; this.faellig.length = 0; if (!this.an) return; const n = q >= 2 ? 2048 : 1024; if (this.n !== n) this._felder(n, n / 2, N + 2);
    this.stufen = q >= 2 ? 4 : 3; achsen(dir, TEIL.uSchR); this.dir = dir.clone().normalize(); TEIL.uSchZ[1] = 1 / (2 * Z0); TEIL.uSchZ[2] = 0.0047 * 1.7; this.wolke.k = wolken; this.wolke.c = bedeckung; this.neu = true;
    for (let i = this.stufen; i < N; i++) TEIL.uSchK.set([0, 0, 1e6, 1], i * 4);
  }
  /** alle Stufen im nächsten Bild neu aufnehmen (Einsturz, Schnitt) */
  auffrischen() { this.neu = true; }
  /** nur die fernste Stufe (ein Haus ist eingestürzt, ein Baum gefallen) */
  fernNeu() { this.fern = true; }

  /** vor jedem Bild: Ausschnitte der Kamera nachführen und festlegen, was neu aufgenommen wird. ziel: Entfernung, auf die man durch ein Zielfernrohr schaut */
  folge(cam, zeit, wind, ziel = 0) {
    if (!this.an) return; const R = TEIL.uSchR, K = TEIL.uSchK, nr = this.nr++; cam.getWorldDirection(_f); this.faellig.length = 0;
    TEIL.uWolk[0] = this.wolke.x = zeit * ((wind ? wind.x : 0) * 0.002 + 0.028); TEIL.uWolk[1] = this.wolke.y = zeit * ((wind ? wind.z : 0) * 0.002 + 0.016); TEIL.uWolk[2] = this.wolke.k; TEIL.uWolk[3] = this.wolke.c;
    const fov = cam.fov, fs = this.fov && Math.abs(fov / this.fov - 1) > 0.04; this.fov = fov;
    for (let i = 0; i < this.stufen; i++) {
      const l = this.L[i], e = l.weite, letzte = i === 3; _c.copy(cam.position); if (letzte) _c.addScaledVector(_f, 0); else if (ziel > e && i < 2) _c.addScaledVector(_f, ziel); else _c.addScaledVector(_f, e * (i ? 0.62 : 0.55));
      const weg = l.dreh.distanceTo(_f), schritt = _c.distanceTo(l.fokus), takt = i === 0 || (i === 1 ? nr % 2 === 1 : i === 2 && nr % 4 === 2);   // zweite Stufe jedes zweite, dritte jedes vierte Bild
      if (!(this.neu || takt || (letzte ? this.fern || schritt > e * 0.09 : weg > 0.11 || fs || schritt > e * 0.12))) continue; if (letzte) this.fern = false;
      l.dreh.copy(_f); l.fokus.copy(_c); const t = 2 * e / this.n, x = Math.round((R[0] * _c.x + R[3] * _c.y + R[6] * _c.z) / t) * t, y = Math.round((R[1] * _c.x + R[4] * _c.y + R[7] * _c.z) / t) * t;   // auf ganze Schattenpunkte einrasten: der Rand flimmert beim Gehen nicht
      this._stell(l, R, x, y); K[i * 4] = x; K[i * 4 + 1] = y; K[i * 4 + 2] = 1 / (2 * e); K[i * 4 + 3] = t; l.scene = this.scene; l.alle = letzte; this.faellig.push(l);
    }
    if (this.giAn && this.stufen > 3 && (this.neu || this.giNeu || cam.position.distanceTo(this.LG.fokus) > 8)) {
      const l = this.LG, e = l.weite, t = 2 * e / this.n, p = cam.position, x = Math.round((R[0] * p.x + R[3] * p.y + R[6] * p.z) / t) * t, y = Math.round((R[1] * p.x + R[4] * p.y + R[7] * p.z) / t) * t; this.giNeu = false;
      l.fokus.copy(p); this._stell(l, R, x, y); TEIL.uSchG.set([x, y, 1 / (2 * e), 0.05]); l.scene = this.scene; l.alle = true; this.faellig.push(l);
    }
    this.neu = false;
  }
  _stell(l, R, x, y) { const p = (z, o) => o.set(R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z); p(Z0, l.position); p(0, l.target.position); l.updateMatrixWorld(true); l.target.updateMatrixWorld(true); }
  /** Eigenschatten der Ego-Waffe: Aufnahme ihrer Szene aus Richtung der Sonne (dir im Raum der Waffenkamera) */
  waffe(scene, dir, mitte) {
    this.egoScene = scene; this.egoAn = !!(this.an && scene && this.stufen > 3); if (!this.egoAn) return; const R = TEIL.uSchER, l = this.LE; achsen(dir, R); const e = l.weite, x = R[0] * mitte.x + R[3] * mitte.y + R[6] * mitte.z, y = R[1] * mitte.x + R[4] * mitte.y + R[7] * mitte.z;
    this._stell(l, R, x, y); TEIL.uSchE.set([x, y, 1 / (2 * e), 2 * e / this.n]); l.scene = scene; l.alle = true; this.faellig.push(l);
  }
  /** Anteil der Sonne an einem Ort, nur Wolken (für Ton, Belichtung und die Sonnenscheibe) */
  wolkeBei(p) {
    if (!this.an || !this.wolke.k) return 1; const R = TEIL.uSchR, lx = R[0] * p.x + R[3] * p.y + R[6] * p.z, ly = R[1] * p.x + R[4] * p.y + R[7] * p.z, fr = (v) => v - Math.floor(v);
    const H = (x, y) => { let a = fr(x * 0.1031), b = fr(y * 0.1031), c = fr(x * 0.1031); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
    const ra = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v; };
    const x = lx * 0.0062 + this.wolke.x, y = ly * 0.0062 + this.wolke.y, n = ra(x, y) * 0.62 + ra(x * 2.7 + 5.3, y * 2.7 + 5.3) * 0.27 + ra(x * 6.1 + 1.7, y * 6.1 + 1.7) * 0.11, t = Math.max(0, Math.min(1, (n - this.wolke.c) / 0.16)); return 1 - this.wolke.k * t * t * (3 - 2 * t);
  }
}
