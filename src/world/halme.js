import * as THREE from 'three';
import { G } from '../core/context.js';
import { DURCHLICHT } from '../core/geteilt.js';

// Echte Halme rund um die Kamera: Jeder Halm ist ein kleiner gebogener Streifen, keine Bildkarte.
// Die Grafikkarte denkt sich jeden Halm aus seiner Nummer selbst aus (Ort, Länge, Biegung, Farbe); der Hauptprozessor sagt nur, welche Blöcke (2×2 m) zu sehen sind.
// Was wo wächst, steht in einer mitwandernden Karte von 64×64 m (25 cm je Punkt): Bodenhöhe, Wuchshöhe, Dichte, Trockenheit, Helligkeit des Bodens. Sie wird Block für Block nachgerechnet.
// Mit der Entfernung werden es weniger Halme, dafür breitere: auf dem Schirm ist jeder etwa gleich dick, die Wiese bleibt gleich dicht. Weiter weg übernehmen die Büschel (grass.js).
const BLOCK = 2, NB = 32, JE = 8, NT = NB * JE, C = BLOCK / JE;
/** je Grafikstufe: Halme je Block, Abstand bis zu dem alle stehen, Reichweite in m, Schatten */
const STUFEN = [null, null, { n: 1700, voll: 3.5, weit: 14, schatten: 7 }, { n: 2800, voll: 3.6, weit: 19, schatten: 9 }];
const LOD = [[0, 4], [3.6, 3], [6, 2], [9.5, 2], [14, 1]];   // ab welchem Abstand wie viele Glieder ein Halm hat

export const HALM = {
  uHoehe: { value: null }, uWuchs: { value: null }, uHorst: { value: null }, uAuge: { value: new THREE.Vector3() },
  uHalm: { value: new THREE.Vector4(1, 1, 1, 0.001) },   // Halme je Block, voll bis, Reichweite, Größe eines Bildpunkts je m Entfernung
  uWindH: { value: new THREE.Vector4(1, 0, 0.3, 0) }, uDruck: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
};

const KOPF = `
uniform highp sampler2D uHoehe; uniform sampler2D uWuchs, uHorst; uniform vec3 uAuge; uniform vec4 uHalm, uWindH; uniform vec4 uDruck[ 8 ]; attribute vec2 block;
uvec3 pcg3( uvec3 v ) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
float bodenHoehe( vec2 p ) {
  vec2 g = p * ${(1 / C).toFixed(1)} - 0.5, f = floor( g ); ivec2 i = ivec2( f ); f = g - f; const int M = ${NT - 1};
  float a = texelFetch( uHoehe, i & M, 0 ).r, b = texelFetch( uHoehe, ( i + ivec2( 1, 0 ) ) & M, 0 ).r, c = texelFetch( uHoehe, ( i + ivec2( 0, 1 ) ) & M, 0 ).r, d = texelFetch( uHoehe, ( i + 1 ) & M, 0 ).r;
  return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y );
}
vec3 hP, hN; vec4 hF;
void halm() {
  float nr = position.x, seite = position.y, t = position.z; ivec2 bl = ivec2( floor( block * ${(1 / BLOCK).toFixed(2)} + 0.5 ) ) + 65536;
  uvec3 k = pcg3( uvec3( bl, int( nr ) ) ), kb = pcg3( uvec3( bl, 911 ) ); vec3 r1 = vec3( k >> 8u ) / 16777216.0; k = pcg3( k ); vec3 r2 = vec3( k >> 8u ) / 16777216.0; vec2 rb = vec2( kb.xy >> 8u ) / 16777216.0;
  hP = vec3( block.x, -9999.0, block.y ); hN = vec3( 0.0, 1.0, 0.0 ); hF = vec4( 0.0 );
  // gleichmäßig gestreut: Auch die ersten n Halme allein füllen den Block ohne Lücken
  vec2 ort = block + ${BLOCK.toFixed(1)} * fract( rb + nr * vec2( 0.7548776662, 0.5698402910 ) + ( r1.xy - 0.5 ) * 0.03 );
  float ab = distance( ort, uAuge.xz ), soll = uHalm.x * min( 1.0, uHalm.y / ab );
  float da = clamp( ( soll - nr ) / ( soll * 0.15 ), 0.0, 1.0 ) * smoothstep( uHalm.z, uHalm.z * 0.72, ab + ( r2.z - 0.5 ) * 2.0 ); if ( da <= 0.0 ) return;
  vec4 wu = textureLod( uWuchs, ort * ${(1 / (BLOCK * NB)).toFixed(6)}, 0.0 ), ho = textureLod( uHorst, ort * 0.25, 0.0 );   // Horste: Halme wachsen büschelweise aus gemeinsamen Mitten
  if ( ho.a > wu.g * 1.12 || r1.z > wu.g * 1.6 + 0.12 ) return;
  vec2 raus = ( ho.rg * 2.0 - 1.0 ) * 1.0; float fern = smoothstep( 5.0, 14.0, ab );
  float L = wu.r * 1.2 * ( 0.34 + 0.86 * sqrt( r2.x ) ) * ( 0.62 + 0.62 * ho.b ) * da; if ( L < 0.015 ) return;
  float phi = r2.y * 6.2831853; vec2 dir = normalize( vec2( cos( phi ), sin( phi ) ) + raus * 1.7 + 1e-4 );
  float th0 = 0.05 + 0.34 * r2.z + 0.22 * length( raus ), bg = ( 0.22 + 1.75 * r1.x * r1.x ) * ( 0.45 + 2.0 * L );
  // Wind: Böen laufen als Wellen über die Wiese, dazu zittert jeder Halm für sich
  float zeit = uWindH.w, boe = 0.5 + 0.5 * sin( dot( ort, uWindH.xy ) * 0.55 - zeit * 1.9 + sin( dot( ort, vec2( - uWindH.y, uWindH.x ) ) * 0.23 + zeit * 0.31 ) * 1.6 ); boe *= 0.55 + 0.45 * sin( dot( ort, uWindH.xy ) * 0.13 - zeit * 0.47 );
  float wi = uWindH.z * ( 0.25 + boe ) + sin( zeit * ( 4.0 + 3.0 * r1.y ) + r2.x * 6.28 ) * 0.045 * ( 0.4 + uWindH.z );
  // niedergedrückt von Körpern und Stiefeln
  for ( int i = 0; i < 8; i ++ ) { vec4 d = uDruck[ i ]; if ( d.w <= 0.0 ) break; vec2 q = ort - d.xy; float l = length( q ); if ( l > d.z ) continue; float f = smoothstep( d.z, d.z * 0.4, l ) * d.w; th0 += f * 1.35; dir = normalize( mix( dir, q / max( l, 1e-3 ), f * 0.8 ) + 1e-4 ); L *= 1.0 - 0.3 * f; wi *= 1.0 - f; }
  float th = min( th0 + bg * t, 2.5 ), bo = bodenHoehe( ort );
  vec2 aus = dir * ( L * ( cos( th0 ) - cos( th ) ) / bg ) + uWindH.xy * ( wi * t * t * L * 0.8 ); float hoch = L * ( sin( th ) - sin( th0 ) ) / bg; hoch = max( hoch - wi * wi * t * L * 0.3, 0.004 * t );
  hP = vec3( ort.x + aus.x, bo - 0.008 + hoch, ort.y + aus.y );
  vec3 T = normalize( vec3( dir.x * sin( th ) + uWindH.x * wi * t, cos( th ), dir.y * sin( th ) + uWindH.y * wi * t ) ), S = vec3( - dir.y, 0.0, dir.x ), N = cross( S, T ); N *= N.y < 0.0 ? - 1.0 : 1.0;
  #ifndef HALM_SCHATTEN
  // von der Schmalseite gesehen verschwände der Halm: zur Kamera drehen, aber nur so weit, dass jeder seine eigene Richtung behält
  { vec3 q = normalize( cross( hP - uAuge, T ) + 1e-5 ); S = normalize( S + q * ( dot( S, q ) < 0.0 ? - 0.8 : 0.8 ) ); }
  #endif
  float breit = ( 0.0034 + 0.0042 * r1.y * r1.y ) * ( 0.75 + 0.9 * L ) * max( 1.0, ab / uHalm.y ); breit = max( breit, ab * uHalm.w ) * ( 0.62 + 0.38 * da );
  hP += S * ( seite * 0.5 * breit * min( 1.0, 0.72 + t * 1.1 ) * ( 1.0 - t * t * t ) );
  hN = normalize( mix( normalize( N + S * seite * 0.55 ), vec3( 0.0, 1.0, 0.0 ), 0.22 + 0.38 * fern ) );
  #ifndef HALM_SCHATTEN
  // Farbe: frisch, oliv oder strohig; unten bleich und braun, Spitzen oft vertrocknet
  float hell = clamp( wu.a * 3.4, 0.55, 1.45 ), tr = wu.b, stroh = step( r1.x * 0.6 + r2.y * 0.4, 0.13 + 0.80 * tr ) * step( 0.04, r2.x );
  vec3 gr = mix( mix( vec3( 0.050, 0.079, 0.019 ), vec3( 0.092, 0.108, 0.032 ), r2.z ), vec3( 0.125, 0.122, 0.044 ), clamp( ho.b * 0.5 + tr * 0.9 - 0.15, 0.0, 1.0 ) ) * hell, st = mix( vec3( 0.300, 0.232, 0.128 ), vec3( 0.205, 0.150, 0.085 ), r2.z );
  vec3 f = mix( gr, st, stroh ); f = mix( f, st, ( 1.0 - stroh ) * smoothstep( 0.74, 1.0, t ) * step( 0.62, r1.z * 0.7 + r2.z * 0.3 + tr * 0.4 ) * 0.8 ); f = mix( mix( f, vec3( 0.150, 0.118, 0.070 ), 0.6 ), f, smoothstep( 0.0, 0.30, t ) );
  float rel = clamp( hoch / max( wu.r * 0.72, 0.03 ), 0.0, 1.0 );   // wie tief im Bewuchs: unten kommt wenig Himmel an
  hF = vec4( f * ( 0.78 + 0.44 * r1.y ), mix( 1.0, mix( 0.20, 1.0, smoothstep( 0.0, 0.85, rel ) ), 0.35 + 0.65 * wu.g ) );
  #endif
}
`;

/** Halm-Netz: n Halme mit g Gliedern; position = (Nummer, Seite, Höhe am Halm) */
function netz(n, g) {
  const je = g * 2 + 1, P = new Float32Array(n * je * 3), I = [], ix = new Uint32Array(n * (g * 2 - 1) * 3);
  for (let r = 0; r < g; r++) { const a = r * 2; if (r === g - 1) I.push(a, a + 1, a + 2); else I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  for (let h = 0, p = 0, q = 0; h < n; h++) { for (let r = 0; r < g; r++) for (const s of [-1, 1]) { P[p++] = h; P[p++] = s; P[p++] = (r / g) ** 0.85; } P[p++] = h; P[p++] = 0; P[p++] = 1; for (const i of I) ix[q++] = h * je + i; }
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(new THREE.BufferAttribute(ix, 1)); return geo;
}
/** Horste: 4×4 m gekachelt; je Punkt Richtung von der Mitte des nächsten Horstes (rg), zwei Zufallswerte des Horstes (b, a) */
function horste() {
  const n = 128, k = 17, D = new Uint8Array(n * n * 4), M = []; for (let i = 0; i < k * k; i++) M.push([Math.random(), Math.random(), Math.random(), Math.random()]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5) / n * k, v = (y + 0.5) / n * k, a = Math.floor(u), b = Math.floor(v); let best = 9, bx = 0, by = 0, m = null;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = M[((b + j + k) % k) * k + (a + i + k) % k], dx = u - (a + i + q[0]), dy = v - (b + j + q[1]), d = dx * dx + dy * dy; if (d < best) { best = d; bx = dx; by = dy; m = q; } }
    const o = (y * n + x) * 4; D[o] = 127.5 + Math.max(-1, Math.min(1, bx)) * 127; D[o + 1] = 127.5 + Math.max(-1, Math.min(1, by)) * 127; D[o + 2] = m[2] * 255; D[o + 3] = m[3] * 255;
  }
  const t = new THREE.DataTexture(D, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _b = new THREE.Box3();

export class Halme {
  /** regel(x, z, o): schreibt nach o { h, hoch, dicht, trocken, lum } */
  constructor(scene, regel, q) {
    const st = this.st = STUFEN[q]; this.an = !!st; if (!st) return; this.regel = regel; this.scene = scene;
    const tex = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
    this.H = tex(new THREE.DataTexture(new Float32Array(NT * NT), NT, NT, THREE.RedFormat, THREE.FloatType)); this.W = tex(new THREE.DataTexture(new Uint8Array(NT * NT * 4), NT, NT, THREE.RGBAFormat)); this.W.minFilter = this.W.magFilter = THREE.LinearFilter;
    this.kH = new Float32Array(JE * JE); this.kW = new Uint8Array(JE * JE * 4);
    HALM.uHoehe.value = this.H; HALM.uWuchs.value = this.W; HALM.uHorst.value = horste(); HALM.uHalm.value.set(st.n, st.voll, st.weit, 0.001);
    this.slot = Array.from({ length: NB * NB }, () => ({ i: 1e9, j: 1e9, lo: 0, hi: 0, w: 0 })); this.o = { h: 0, hoch: 0, dicht: 0, trocken: 0, lum: 0 };
    // Reihenfolge der Blöcke rund um die Kamera: nahe zuerst
    this.ring = []; const R = Math.ceil((st.weit + 5) / BLOCK); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.hypot(i, j) <= R + 0.5 && Math.abs(i) < NB / 2 - 1 && Math.abs(j) < NB / 2 - 1) this.ring.push([i, j, Math.hypot(i, j)]); this.ring.sort((a, b) => a[2] - b[2]);
    this.brand = [];   // verbrannte Stellen [x, z, r]
    const mat = this.mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, metalness: 0 }); mat.defines = { ...mat.defines, LAUB: 1 };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, HALM);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vHalm;\n' + KOPF).replace('#include <beginnormal_vertex>', 'halm(); vHalm = hF; vec3 objectNormal = hN;').replace('#include <begin_vertex>', 'vec3 transformed = hP;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vHalm;').replace('#include <color_fragment>', 'diffuseColor.rgb = vHalm.rgb;')
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); if ( dot( normal, vViewPosition ) < 0.0 ) normal = - normal; vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.7; material.specularF90 = 0.3;')   // viele Halme zusammen glänzen im Streiflicht weniger als eine glatte Fläche
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
${DURCHLICHT('vec3( 1.25, 1.2, 0.42 )', '0.55', '0.7', '0.45')}
	reflectedLight.indirectDiffuse *= vHalm.a; reflectedLight.indirectSpecular *= vHalm.a * vHalm.a;`);
    };
    mat.customProgramCacheKey = () => 'halm2';
    const tief = this.tief = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, depthPacking: THREE.BasicDepthPacking }); tief.defines = { ...tief.defines, HALM_SCHATTEN: 1 };
    tief.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, HALM); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + KOPF).replace('#include <begin_vertex>', 'halm(); vec3 transformed = hP;'); }; tief.customProgramCacheKey = () => 'halm1t';
    // je Stufe ein Netz: weiter weg weniger Halme mit weniger Gliedern
    this.netze = []; for (let l = 0; l < LOD.length; l++) {
      const [ab, g] = LOD[l]; if (ab >= st.weit) break; const n = Math.ceil(st.n * Math.min(1, st.voll / Math.max(ab, 0.1))), geo = netz(n, g), a = new THREE.InstancedBufferAttribute(new Float32Array(NB * NB * 2), 2); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('block', a); geo.instanceCount = 0;
      const m = new THREE.Mesh(geo, mat); m.customDepthMaterial = tief; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.name = 'halme:' + l; m.userData.noAO = true; m.userData.ab = ab; m.matrixAutoUpdate = false; scene.add(m); this.netze.push(m);
    }
    this.werfer = this.netze.filter((m) => m.userData.ab < st.schatten);
  }

  /** einen Block der Karte neu berechnen und hochladen */
  _rechne(bi, bj) {
    const s = this.slot[(bj & (NB - 1)) * NB + (bi & (NB - 1))], o = this.o, H = this.kH, W = this.kW; let lo = 1e9, hi = -1e9, w = 0;
    for (let j = 0; j < JE; j++) for (let i = 0; i < JE; i++) {
      const x = bi * BLOCK + (i + 0.5) * C, z = bj * BLOCK + (j + 0.5) * C, k = j * JE + i; o.hoch = o.dicht = o.trocken = 0; o.lum = 0.15; this.regel(x, z, o);
      for (const b of this.brand) { const d = Math.hypot(b[0] - x, b[1] - z) / b[2]; if (d < 1) { o.hoch *= d < 0.55 ? 0 : (d - 0.55) / 0.45; o.trocken = 1; } }
      H[k] = o.h; W[k * 4] = Math.min(255, o.hoch / 1.2 * 255); W[k * 4 + 1] = Math.min(1, o.dicht) * 255; W[k * 4 + 2] = Math.min(1, o.trocken) * 255; W[k * 4 + 3] = Math.min(255, o.lum * 510);
      if (o.h < lo) lo = o.h; if (o.h > hi) hi = o.h; if (o.hoch * Math.min(1, o.dicht * 9) > w) w = o.hoch;
    }
    s.i = bi; s.j = bj; s.lo = lo; s.hi = hi; s.w = w;
    // unmittelbar hochladen: renderer.copyTextureToTexture fragt je Aufruf fünf Einstellungen der Grafikkarte ab und wartet jedes Mal auf sie
    const r = G.renderer, gl = r.getContext(), x = (bi & (NB - 1)) * JE, y = (bj & (NB - 1)) * JE, t = (T, f, a, d) => { r.state.bindTexture(gl.TEXTURE_2D, r.properties.get(T).__webglTexture); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, JE, JE, f, a, d); };
    r.state.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); t(this.H, gl.RED, gl.FLOAT, H); t(this.W, gl.RGBA, gl.UNSIGNED_BYTE, W);
  }
  /** Feuer und Sprengungen: hier wächst nichts mehr */
  verbrannt(x, z, r) { if (!this.an) return; this.brand.push([x, z, r]); if (this.brand.length > 60) this.brand.shift(); for (const s of this.slot) if (s.i < 1e8 && Math.hypot((s.i + 0.5) * BLOCK - x, (s.j + 0.5) * BLOCK - z) < r + 1.5) s.i = 1e9; }

  update(cam) {
    if (!this.an) return; const st = this.st, P = cam.position, ci = Math.floor(P.x / BLOCK), cj = Math.floor(P.z / BLOCK);
    if (!this.H.version || !G.renderer.properties.get(this.H).__webglTexture) { G.renderer.initTexture(this.H); G.renderer.initTexture(this.W); }
    HALM.uAuge.value.copy(P); const w = G.wind || { x: 0, z: 0 }, wx = w.x + 1.2, wz = w.z + 0.8, wl = Math.hypot(wx, wz) || 1; HALM.uWindH.value.set(wx / wl, wz / wl, Math.min(0.9, 0.12 + wl * 0.075), G.time);
    HALM.uHalm.value.w = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(400, G.renderer.domElement.height) * 0.75;
    // Karte nachrechnen: im Vorbeigehen wenige Blöcke je Bild, nach einem Sprung (Einstieg, Kamerawechsel) alle nahen auf einmal
    let frei = 3, neu = 0; for (const [i, j, d] of this.ring) { const bi = ci + i, bj = cj + j, s = this.slot[(bj & (NB - 1)) * NB + (bi & (NB - 1))]; if (s.i === bi && s.j === bj) continue; if (frei-- <= 0 && d * BLOCK > 7) break; this._rechne(bi, bj); neu++; if (neu > 260) break; }
    // sichtbare Blöcke auf die Stufen verteilen
    cam.updateMatrixWorld(); _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _f.setFromProjectionMatrix(_m); const L = this.netze, z = L.map(() => 0);
    for (const [i, j] of this.ring) {
      const bi = ci + i, bj = cj + j, s = this.slot[(bj & (NB - 1)) * NB + (bi & (NB - 1))]; if (s.i !== bi || s.j !== bj || s.w < 0.03) continue;
      const x = bi * BLOCK, y = bj * BLOCK, dx = Math.max(x - P.x, 0, P.x - x - BLOCK), dz = Math.max(y - P.z, 0, P.z - y - BLOCK), d = Math.hypot(dx, dz); if (d > st.weit) continue;
      _b.min.set(x - 0.4, s.lo - 0.05, y - 0.4); _b.max.set(x + BLOCK + 0.4, s.hi + s.w * 1.3, y + BLOCK + 0.4); if (!_f.intersectsBox(_b)) continue;
      let l = L.length - 1; while (l > 0 && L[l].userData.ab > d) l--; const a = L[l].geometry.attributes.block.array; a[z[l] * 2] = x; a[z[l] * 2 + 1] = y; z[l]++;
    }
    L.forEach((m, l) => { const g = m.geometry, a = g.attributes.block; g.instanceCount = z[l]; m.visible = z[l] > 0; if (z[l]) { a.clearUpdateRanges(); a.addUpdateRange(0, z[l] * 2); a.needsUpdate = true; } });
    this._druck(P);
  }
  /** wer in der Nähe steht, liegt oder läuft, drückt die Halme nieder */
  _druck(P) {
    const U = HALM.uDruck.value; let n = 0; const dazu = (x, z, r, k) => { if (n < 8) U[n++].set(x, z, r, k); }, sp = G.player && G.player.s;
    if (sp && sp.alive && Math.hypot(sp.pos.x - P.x, sp.pos.z - P.z) < 3) { const liegt = sp.stance === 'prone', yaw = sp.yaw || 0, vx = -Math.sin(yaw), vz = -Math.cos(yaw); dazu(sp.pos.x, sp.pos.z, liegt ? 0.75 : 0.42, 1); if (liegt) { dazu(sp.pos.x + vx * 0.7, sp.pos.z + vz * 0.7, 0.6, 1); dazu(sp.pos.x - vx * 0.8, sp.pos.z - vz * 0.8, 0.55, 1); } }
    const nah = []; for (const s of G.soldiers) { if (s === sp) continue; const d = Math.hypot(s.pos.x - P.x, s.pos.z - P.z); if (d < 14) nah.push([d, s]); } nah.sort((a, b) => a[0] - b[0]);
    for (const [, s] of nah) { if (n >= 8) break; const flach = !s.alive || s.stance === 'prone'; dazu(s.pos.x, s.pos.z, flach ? 0.8 : 0.4, 1); }
    for (; n < 8; n++) U[n].w = 0;
  }
}
