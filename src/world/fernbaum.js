import * as THREE from 'three';
import { G } from '../core/context.js';
import { S, DURCHLICHT } from '../core/geteilt.js';
import { werk } from '../core/textur.js';

/** Ferne Bäume als Fotos ihrer selbst. Beim Laden wird jede Baumform aus acht Himmelsrichtungen und drei Höhen aufgenommen: Farbe mit Deckung, Richtung der
 *  Blattflächen, Tiefe. Ab einigen Dutzend Metern zeigt das Spiel dann eine einzige Fläche mit der passenden Aufnahme statt Tausender Dreiecke.
 *  Weil Richtung und Tiefe mit gespeichert sind, reagieren die Bilder auf Sonne, Schatten und Dunst wie der echte Baum.
 *  Zwischen zwei Richtungen wird punktweise gewürfelt; die zeitliche Glättung (core/bild.js) macht daraus einen weichen Übergang. */
const RI = 8, HOCH = [0, 0.52, 1.08], SS = 4;   // Himmelsrichtungen; Blickhöhen (Bogenmaß); Überabtastung bei der Aufnahme
const AUFNAHME_VERT = `precision highp float; in vec3 position, normal, color; in vec2 uv; uniform vec3 uU, uV, uF; uniform vec4 uM; out vec3 vN, vC, vP; out vec2 vT;
void main() { vec3 q = position - vec3( 0.0, uM.y * 0.5, 0.0 ); vP = vec3( dot( q, uU ), dot( q, uV ), dot( q, uF ) ); vN = vec3( dot( normal, uU ), dot( normal, uV ), dot( normal, uF ) ); vC = color; vT = uv; gl_Position = vec4( vP.x / uM.x, vP.y / uM.z, - vP.z / uM.w * 0.98, 1.0 ); }`;
const AUFNAHME_FRAG = `precision highp float; in vec3 vN, vC, vP; in vec2 vT; uniform vec4 uM; uniform float uLaub, uWeich; uniform sampler2D uFarbe, uNormal; uniform vec4 uTon; layout( location = 0 ) out vec4 o0; layout( location = 1 ) out vec4 o1;
void main() {
  vec3 n = normalize( vN ), c = mix( vC, uTon.rgb, uTon.a );
  if ( uLaub > 0.5 ) {
    vec3 q0 = dFdx( vP ), q1 = dFdy( vP ), fl = normalize( cross( q0, q1 ) ); vec4 t = texture( uFarbe, vT ); if ( t.a * smoothstep( 0.16, 0.5, abs( fl.z ) + 0.02 ) < mix( 0.4, 0.06 + 0.88 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) + vP.z * 3.7 ), uWeich ) ) discard; c = t.rgb * vC;
    vec2 s0 = dFdx( vT ), s1 = dFdy( vT ); vec3 a0 = cross( q1, n ), a1 = cross( n, q0 ), T = a0 * s0.x + a1 * s1.x, B = a0 * s0.y + a1 * s1.y; float dt = max( dot( T, T ), dot( B, B ) ), sc = dt == 0.0 ? 0.0 : inversesqrt( dt ); vec2 m = texture( uNormal, vT ).xy * 2.0 - 1.0; n = normalize( T * sc * m.x + B * sc * m.y + n * sqrt( max( 1.0 - dot( m, m ), 0.1225 ) ) );
  } else if ( n.z < 0.0 ) n = - n;
  if ( n.z < 0.0 ) { n.z = 0.0; n = normalize( n + vec3( 0.0, 0.0, 1e-3 ) ); }
  o0 = vec4( sqrt( clamp( c, 0.0, 1.0 ) ), 1.0 ); o1 = vec4( n.xy * 0.5 + 0.5, clamp( vP.z / uM.w, - 1.0, 1.0 ) * 0.5 + 0.5, uLaub );
}`;
const KLEIN_FRAG = `precision highp float; uniform sampler2D uA, uB; uniform float uStufe; in vec2 vT; layout( location = 0 ) out vec4 o0; layout( location = 1 ) out vec4 o1; void main() { o0 = textureLod( uA, vT, uStufe ); o1 = textureLod( uB, vT, uStufe ); }`;

let W = null;   // Werkzeug für die Aufnahmen, wird nach dem Laden wieder abgebaut
function werkzeug() {
  if (W) return W; const M = (o) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false, ...o });
  const U = { uU: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3() }, uM: { value: new THREE.Vector4() }, uWeich: { value: (G.settings.quality ?? 2) >= 1 ? 1 : 0 } };
  const rinde = M({ vertexShader: AUFNAHME_VERT, fragmentShader: AUFNAHME_FRAG, uniforms: { ...U, uLaub: { value: 0 }, uFarbe: { value: null }, uNormal: { value: null }, uTon: { value: new THREE.Vector4(1, 1, 1, 0) } } });
  const laub = M({ vertexShader: AUFNAHME_VERT, fragmentShader: AUFNAHME_FRAG, uniforms: { ...U, uLaub: { value: 1 }, uFarbe: { value: null }, uNormal: { value: null }, uTon: { value: new THREE.Vector4(1, 1, 1, 0) } } });
  const klein = M({ vertexShader: 'in vec3 position; out vec2 vT; void main() { vT = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: KLEIN_FRAG, uniforms: { uA: { value: null }, uB: { value: null }, uStufe: { value: Math.log2(SS) } }, depthTest: false, depthWrite: false });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const s1 = new THREE.Scene(), s2 = new THREE.Scene(), a = new THREE.Mesh(g, rinde), b = new THREE.Mesh(g, laub), c = new THREE.Mesh(g, klein); a.frustumCulled = b.frustumCulled = c.frustumCulled = false; s1.add(a, b); s2.add(c);
  return (W = { U, rinde, laub, klein, s1, s2, a, b, kam: new THREE.Camera() });
}
export function werkzeugWeg() { if (!W) return; for (const m of [W.rinde, W.laub, W.klein]) m.dispose(); W = null; }

const BILDER = {};
/** Aufnahmen einer Baumart: formen = je Spielart { bark, leaf }, tex = Zweigbild mit Normalen in userData.normale, ton = mittlere Farbe des Rindenfotos und ihr Anteil (surfaceTint) */
export function aufnehmen(kind, formen, tex, ton) {
  if (BILDER[kind]) return BILDER[kind];
  const r = G.renderer, w = werkzeug(), mass = formen.map((f) => { let R = 0, H = 0; for (const g of [f.bark, f.leaf]) { const p = g.attributes.position.array; for (let i = 0; i < p.length; i += 3) { R = Math.max(R, Math.hypot(p[i], p[i + 2])); H = Math.max(H, p[i + 1]); } } return { R: R * 1.03, H: H * 1.02 }; });
  const FH = kind === 'bush' ? 64 : 256, FB = Math.max(32, Math.min(256, Math.round(FH * Math.max(...mass.map((m) => 2 * m.R / m.H)) / 16) * 16)), n = formen.length, nz = HOCH.length;
  const bild = new THREE.WebGLRenderTarget(FB * RI, FH * nz * n, { count: 2, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const gross = new THREE.WebGLRenderTarget(FB * SS, FH * SS, { count: 2, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const alt = r.getRenderTarget(), auto = r.autoClear, fa = new THREE.Color(), al = r.getClearAlpha(); r.getClearColor(fa); r.autoClear = false; r.setClearColor(0, 0);
  w.laub.uniforms.uFarbe.value = tex; w.laub.uniforms.uNormal.value = tex.userData.normale; w.rinde.uniforms.uTon.value.set(...ton); w.klein.uniforms.uA.value = gross.textures[0]; w.klein.uniforms.uB.value = gross.textures[1];
  for (let v = 0; v < n; v++) { w.a.geometry = formen[v].bark; w.b.geometry = formen[v].leaf; const m = mass[v];
    for (let e = 0; e < nz; e++) { const th = HOCH[e], hh = halbhoch(m, e); w.U.uM.value.set(m.R, m.H, hh, Math.max(m.R, m.H * 0.5) * 1.1);
      for (let k = 0; k < RI; k++) { const a = k / RI * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); w.U.uF.value.set(x * Math.cos(th), Math.sin(th), z * Math.cos(th)); w.U.uU.value.set(z, 0, -x); w.U.uV.value.crossVectors(w.U.uF.value, w.U.uU.value);
        r.setRenderTarget(gross); r.clear(); r.render(w.s1, w.kam);
        bild.viewport.set(k * FB, (v * nz + e) * FH, FB, FH); bild.scissor.copy(bild.viewport); bild.scissorTest = true; r.setRenderTarget(bild); r.render(w.s2, w.kam); } } }
  bild.viewport.set(0, 0, bild.width, bild.height); bild.scissorTest = false; r.setRenderTarget(null); gross.dispose();
  // verkleinerte Stufen bis 1/16 (darunter liefen die Aufnahmen ineinander), dann packen: ein Viertel des Speichers
  const W2 = werk(r).auf(), L = bild.textures.map((t) => { const q = { t: r.properties.get(t).__webglTexture, w: bild.width, h: bild.height, n: 5, k: '', z: W2.gl.TEXTURE_2D }; W2.gl.activeTexture(W2.gl.TEXTURE0); W2.gl.bindTexture(q.z, q.t); W2.gl.texParameteri(q.z, W2.gl.TEXTURE_MAX_LEVEL, 4); W2.mips(q); return W2.packe(q, { aniso: 1, wickeln: false }); });
  W2.zu(); bild.dispose(); r.setRenderTarget(alt); r.autoClear = auto; r.setClearColor(fa, al);
  return (BILDER[kind] = { farbe: L[0], form: L[1], mass, FB, FH, n });
}
/** halbe Höhe des Bildausschnitts bei Blickhöhe e */
const halbhoch = (m, e) => 0.5 * (m.H * Math.cos(HOCH[e]) + 2 * m.R * Math.sin(HOCH[e]));

/** Zeichenobjekt für alle fernen Bäume einer Art. Belegt wird es mit setze(i, …); sichtbar(i, ja) schaltet einzelne Bäume um */
export class Fernbaeume {
  constructor(kind, anzahl, A, zeit, wind, rau, stoff = null) {   // stoff: Material einer anderen Gruppe derselben Art mitbenutzen
    this.n = anzahl; const g = this.g = new THREE.InstancedBufferGeometry(); g.instanceCount = anzahl;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.ort = new THREE.InstancedBufferAttribute(new Float32Array(anzahl * 4), 4); this.art = new THREE.InstancedBufferAttribute(new Float32Array(anzahl * 4), 4); this.ton = new THREE.InstancedBufferAttribute(new Float32Array(anzahl * 4), 4);
    g.setAttribute('fOrt', this.ort); g.setAttribute('fArt', this.art); g.setAttribute('fTon', this.ton); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const m = stoff || new THREE.MeshStandardMaterial({ roughness: rau, metalness: 0, side: THREE.DoubleSide }); if (!stoff) m.defines = { ...m.defines, LAUB: 1 }; if (!stoff && (G.settings.quality ?? 2) < 1) m.defines.OHNE_GLAETTUNG = 1;
    const M = A.mass.map((q) => new THREE.Vector4(q.R, q.H, 0, Math.max(q.R, q.H * 0.5) * 1.1)), HH = A.mass.map((q) => new THREE.Vector3(...HOCH.map((_, e) => halbhoch(q, e))));
    if (!stoff) m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uFA: { value: A.farbe }, uFB: { value: A.form }, uFM: { value: M }, uFH: { value: HH }, uFG: { value: new THREE.Vector4(A.FB, A.FH, 1 / RI, 1 / (HOCH.length * A.n)) }, uFloraTime: zeit, uFloraWind: wind });
      sh.vertexShader = `attribute vec4 fOrt, fArt, fTon; uniform vec4 uFM[ ${A.n} ]; uniform vec3 uFH[ ${A.n} ]; uniform float uFloraTime; uniform vec2 uFloraWind; varying vec2 vLok; flat varying vec4 vFr; flat varying vec3 vVor, vTon;\n` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `int fv = int( fArt.z + 0.5 ); vec4 fM = uFM[ fv ]; float fS = fOrt.w; vec3 fC = fOrt.xyz + vec3( 0.0, fM.y * 0.5 * fS * fTon.w, 0.0 ), zK = cameraPosition - fC;
        float hd = max( length( zK.xz ), 1e-3 ), el = atan( zK.y, hd ); vec2 f2 = zK.xz / hd; int fe = el < 0.26 ? 0 : el < 0.8 ? 1 : 2; float th = fe == 0 ? ${HOCH[0].toFixed(3)} : fe == 1 ? ${HOCH[1].toFixed(3)} : ${HOCH[2].toFixed(3)};
        vVor = vec3( f2.x * cos( th ), sin( th ), f2.y * cos( th ) ); vec3 fU = vec3( f2.y, 0.0, - f2.x ), fV = cross( vVor, fU ), objectNormal = vVor;
        vec2 fo = vec2( f2.x * fArt.x - f2.y * fArt.y, f2.x * fArt.y + f2.y * fArt.x );   // Blickrichtung im Koordinatensystem des Baums
        vFr = vec4( fract( atan( fo.y, fo.x ) / 6.2831853 + 1.0 ) * ${RI.toFixed(1)}, float( fv * ${HOCH.length} + fe ), fM.w * fS, fArt.w > 1.5 ? 1.0 : 0.0 ); vLok = position.xy * 0.5 + 0.5; vTon = fTon.rgb;`)
        .replace('#include <begin_vertex>', `vec3 transformed = fC + fU * position.x * fM.x * fS + fV * position.y * uFH[ fv ][ fe ] * fS * mix( 1.0, fTon.w, cos( th ) );
        { float hy = max( transformed.y - fOrt.y, 0.0 ), ph = fOrt.x * 0.13 + fOrt.z * 0.17; transformed.xz += uFloraWind * ( sin( uFloraTime * 1.15 + ph ) * 0.6 + sin( uFloraTime * 2.3 + ph * 1.7 ) * 0.3 ) * 0.0042 * hy * hy; }
        if ( fArt.w < 0.5 ) transformed = vec3( 0.0, -1e5, 0.0 );`);
      sh.fragmentShader = `uniform sampler2D uFA, uFB; uniform vec4 uFG; varying vec2 vLok; flat varying vec4 vFr; flat varying vec3 vVor, vTon;\n` + sh.fragmentShader
        .replace('#include <map_fragment>', `
        #ifdef OHNE_GLAETTUNG
        float fz1 = 0.5, fz2 = 0.45;
        #else
        float fz1 = ign( gl_FragCoord.xy, uBild.y ), fz2 = ign( gl_FragCoord.yx + 31.0, uBild.y );
        #endif
        float fI = floor( vFr.x ); fI = mod( fI + step( fz1, smoothstep( 0.2, 0.8, vFr.x - fI ) ), ${RI.toFixed(1)} );
        vec2 pD = dFdx( vLok * uFG.xy ), pE = dFdy( vLok * uFG.xy ); float fLod = clamp( 0.5 * log2( max( dot( pD, pD ), dot( pE, pE ) ) + 1e-8 ) + uMip.x, 0.0, 4.0 );
        vec2 fUv = ( vec2( fI, vFr.y ) + clamp( vLok, 0.01, 0.99 ) ) * uFG.zw; vec4 fA = textureLod( uFA, fUv, fLod ), fB = textureLod( uFB, fUv, fLod );
        if ( fA.a < mix( 0.1, 0.88, fz2 ) ) discard;
        fB /= fA.a; { vec3 q = fA.rgb / fA.a; float lb = clamp( fB.w, 0.0, 1.0 ); diffuseColor.rgb = q * q * mix( vec3( 0.55 ), vTon, lb ); if ( vFr.w > 0.5 ) diffuseColor.rgb *= mix( 0.30, 1.0, smoothstep( 0.05, 0.75, vLok.y ) ); }   // Stamm und Äste liegen im Schatten der eigenen Zweige; im geschlossenen Wald kommt unten kaum Licht an`)
        .replace('#include <normal_fragment_begin>', `vec3 normal; { vec2 q = fB.xy * 2.0 - 1.0; vec3 u = normalize( vec3( vVor.z, 0.0, - vVor.x ) ), v = cross( vVor, u ); normal = normalize( ( viewMatrix * vec4( u * q.x + v * q.y + vVor * sqrt( max( 1.0 - dot( q, q ), 0.04 ) ), 0.0 ) ).xyz ); } vec3 nonPerturbedNormal = normal;`)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.4; material.specularF90 = 0.07;')
        // Für den Schatten zählt nicht die flache Bildebene, sondern die gespeicherte Tiefe: Die Krone verschattet sich selbst
        .replace('#include <lights_fragment_begin>', S.lights_fragment_begin.replace('vorigeVerdeckung( weltOrt );', 'vorigeVerdeckung( weltOrt );\nweltOrt += vVor * ( clamp( fB.z, 0.0, 1.0 ) * 2.0 - 1.0 ) * vFr.z;\n#if NUM_DIR_LIGHTS > 0\nweltOrt += directionalLights[ 0 ].direction * blickZuWelt * 0.45;\n#endif\n'))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse *= vec3( 1.08, 1.06, 0.98 );
        ${DURCHLICHT('vec3(1.12, 1.16, 0.30)', '0.72', '0.55', '0.5')}`);
    };
    if (!stoff) m.customProgramCacheKey = () => 'fernbaum2' + A.n;
    const o = this.netz = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.castShadow = false; o.renderOrder = 4; o.name = 'fern:' + kind; o.userData.noAO = true; o.matrixAutoUpdate = false;
  }
  /** x, y, z: Fußpunkt; s: Maßstab; sy: Maßstab in der Höhe; rot: Drehung; v: Spielart; c: Farbstich */
  setze(i, x, y, z, s, sy, rot, v, c, an) { this.ort.setXYZW(i, x, y, z, s); this.art.setXYZW(i, Math.cos(rot), Math.sin(rot), v, an ? 1 : 0); this.ton.setXYZW(i, c.r, c.g, c.b, sy / s); }
  sichtbar(i, an) { const a = this.art, q = i * 4 + 3; if (a.array[q] === (an ? 1 : 0)) return; a.array[q] = an ? 1 : 0; a.addUpdateRange(q, 1); a.needsUpdate = true; }
  fertig() { this.ort.needsUpdate = this.art.needsUpdate = this.ton.needsUpdate = true; }
  /** feste Gruppe (Wald im Umland): als Ganzes ausblenden, wenn sie nicht im Bild ist */
  gruppe() { const O = this.ort.array, n = this.n, c = this.g.boundingSphere.center.set(0, 0, 0); for (let i = 0; i < n; i++) { c.x += O[i * 4] / n; c.y += O[i * 4 + 1] / n; c.z += O[i * 4 + 2] / n; } let r = 0; for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(O[i * 4] - c.x, O[i * 4 + 1] - c.y, O[i * 4 + 2] - c.z)); this.g.boundingSphere.radius = r + 45; this.netz.frustumCulled = true; this.fertig(); return this; }
}
