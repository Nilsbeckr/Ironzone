import * as THREE from 'three';

/** Texturwerkstatt auf der Grafikkarte: Bilder umrechnen, Höhen aus Normalen gewinnen, verkleinerte Stufen bilden und zum Schluss packen.
 *  Gepackte Texturen (BC7 für Farbe, BC5 für Normalen) brauchen ein Viertel des Speichers und werden deutlich schneller gelesen: Auf einem M3 kostete der Boden
 *  der Karte „pass“ mit ungepackten Texturen 9,5 ms je Bild, gepackt gut 1 ms. Kann eine Grafikkarte die Formate nicht, bleibt alles ungepackt – gleiche Werte, nur größer. */
const VERT = `#version 300 es
void main() { gl_Position = vec4( gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0 ); }`;
const KOPF = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;\n`;

const BLOCK = `uniform sampler2D uQ; uniform int uStufe; uniform ivec2 uOrt; vec4 P[ 16 ];
void lade() { ivec2 b = ( ivec2( gl_FragCoord.xy ) - uOrt ) * 4, s = textureSize( uQ, uStufe ); for ( int i = 0; i < 16; i ++ ) P[ i ] = clamp( texelFetch( uQ, min( b + ivec2( i & 3, i >> 2 ), s - 1 ), uStufe ), 0.0, 1.0 ) * 255.0; }
void bit( inout uvec4 w, int ort, int wert, int n ) { int i = ort >> 5, r = ort & 31; w[ i ] |= uint( wert ) << r; if ( r + n > 32 ) w[ i + 1 ] |= uint( wert ) >> ( 32 - r ); }\n`;
/* BC5: zwei Kanäle, je acht Stufen zwischen zwei Eckwerten. Eckwerte nach außen gerundet: so bleiben auch Unterschiede unter 1/255 erhalten (glatter Lack) */
const BC5 = KOPF + BLOCK + `layout( location = 0 ) out uvec4 aus;
uvec4 kanal( int k ) { float lo = 255.0, hi = 0.0; for ( int i = 0; i < 16; i ++ ) { lo = min( lo, P[ i ][ k ] ); hi = max( hi, P[ i ][ k ] ); }
  float r0 = min( 255.0, ceil( hi ) ), r1 = max( 0.0, floor( lo ) ); uvec4 w = uvec4( 0u ); bit( w, 0, int( r0 ), 8 ); bit( w, 8, int( r1 ), 8 ); if ( r0 <= r1 ) return w;
  for ( int i = 0; i < 16; i ++ ) { int t = int( floor( ( r0 - P[ i ][ k ] ) / ( r0 - r1 ) * 7.0 + 0.5 ) ); t = t <= 0 ? 0 : t >= 7 ? 1 : t + 1; bit( w, 16 + i * 3, t, 3 ); } return w; }
void main() { lade(); aus = uvec4( kanal( 0 ).xy, kanal( 1 ).xy ); }`;
/* BC7: je Block das bessere von zwei Verfahren. Modus 6: 16 Stufen auf einer Geraden durch alle vier Kanäle; Modus 5: vier Stufen für die Farbe, vier eigene für den vierten Kanal */
const BC7 = KOPF + BLOCK + `uniform vec4 uGewicht; layout( location = 0 ) out uvec4 aus;
const float W4[ 16 ] = float[ 16 ]( 0.0, 4.0, 9.0, 13.0, 17.0, 21.0, 26.0, 30.0, 34.0, 38.0, 43.0, 47.0, 51.0, 55.0, 60.0, 64.0 ), W2[ 4 ] = float[ 4 ]( 0.0, 21.0, 43.0, 64.0 );
vec4 achse( vec4 m, vec4 g ) { mat4 C = mat4( 0.0 ); for ( int i = 0; i < 16; i ++ ) { vec4 d = ( P[ i ] - m ) * g; C += outerProduct( d, d ); } int s = 0; for ( int k = 1; k < 4; k ++ ) if ( C[ k ][ k ] > C[ s ][ s ] ) s = k; vec4 a = C[ s ];
  for ( int k = 0; k < 8; k ++ ) { float l = max( max( abs( a.x ), abs( a.y ) ), max( abs( a.z ), abs( a.w ) ) ); if ( l < 1e-5 ) return vec4( 0.0 ); a = C * ( a / l ); } float l = length( a ); return l < 1e-5 ? vec4( 0.0 ) : a / l; }
void enden( vec4 m, vec4 g, vec4 a, out vec4 e0, out vec4 e1 ) { float t0 = 1e9, t1 = -1e9; for ( int i = 0; i < 16; i ++ ) { float t = dot( ( P[ i ] - m ) * g, a ); t0 = min( t0, t ); t1 = max( t1, t ); } vec4 q = a / max( g, vec4( 1e-4 ) ) * step( vec4( 1e-3 ), g ); e0 = clamp( m + q * t0, 0.0, 255.0 ); e1 = clamp( m + q * t1, 0.0, 255.0 ); }
ivec4 runde6( vec4 e, out int p, out vec4 r ) { vec4 q0 = clamp( floor( e * 0.5 + 0.5 ), 0.0, 127.0 ), q1 = clamp( floor( ( e - 1.0 ) * 0.5 + 0.5 ), 0.0, 127.0 ), r0 = q0 * 2.0, r1 = q1 * 2.0 + 1.0, d0 = ( r0 - e ) * uGewicht, d1 = ( r1 - e ) * uGewicht; if ( dot( d1, d1 ) < dot( d0, d0 ) ) { p = 1; r = r1; return ivec4( q1 ); } p = 0; r = r0; return ivec4( q0 ); }
float modus6( out uvec4 w ) {
  vec4 m = vec4( 0.0 ); for ( int i = 0; i < 16; i ++ ) m += P[ i ] / 16.0; vec4 e0, e1; enden( m, uGewicht, achse( m, uGewicht ), e0, e1 ); float best = 1e18; w = uvec4( 0u );
  for ( int lauf = 0; lauf < 3; lauf ++ ) { int p0, p1; vec4 r0, r1; ivec4 q0 = runde6( e0, p0, r0 ), q1 = runde6( e1, p1, r1 ); int I[ 16 ]; vec4 d = ( r1 - r0 ) * uGewicht; float l = dot( d, d ), f = 0.0, a = 0.0, b = 0.0, c = 0.0; vec4 x = vec4( 0.0 ), y = vec4( 0.0 );
    for ( int i = 0; i < 16; i ++ ) { float t = l > 0.0 ? clamp( dot( ( P[ i ] - r0 ) * uGewicht, d ) / l, 0.0, 1.0 ) : 0.0; I[ i ] = int( t * 15.0 + 0.5 ); float k = W4[ I[ i ] ] / 64.0; vec4 z = ( mix( r0, r1, k ) - P[ i ] ) * uGewicht; f += dot( z, z ); a += ( 1.0 - k ) * ( 1.0 - k ); b += k * ( 1.0 - k ); c += k * k; x += P[ i ] * ( 1.0 - k ); y += P[ i ] * k; }
    if ( f < best ) { best = f; if ( I[ 0 ] > 7 ) { ivec4 q = q0; q0 = q1; q1 = q; int p = p0; p0 = p1; p1 = p; for ( int i = 0; i < 16; i ++ ) I[ i ] = 15 - I[ i ]; }
      w = uvec4( 0u ); bit( w, 0, 64, 7 ); for ( int k = 0; k < 4; k ++ ) { bit( w, 7 + k * 14, q0[ k ], 7 ); bit( w, 14 + k * 14, q1[ k ], 7 ); } bit( w, 63, p0, 1 ); bit( w, 64, p1, 1 ); bit( w, 65, I[ 0 ], 3 ); for ( int i = 1; i < 16; i ++ ) bit( w, 64 + i * 4, I[ i ], 4 ); }
    float D = a * c - b * b; if ( D < 1e-4 ) break; e0 = clamp( ( x * c - y * b ) / D, 0.0, 255.0 ); e1 = clamp( ( y * a - x * b ) / D, 0.0, 255.0 ); }
  return best; }
float modus5( out uvec4 w ) {
  vec4 g = vec4( uGewicht.rgb, 0.0 ), m = vec4( 0.0 ); for ( int i = 0; i < 16; i ++ ) m += P[ i ] / 16.0; vec4 e0, e1; enden( m, g, achse( m, g ), e0, e1 ); float best = 1e18, fa = 0.0; w = uvec4( 0u ); uvec4 wf = uvec4( 0u );
  for ( int lauf = 0; lauf < 3; lauf ++ ) { ivec3 q0 = ivec3( floor( e0.rgb * 127.0 / 255.0 + 0.5 ) ), q1 = ivec3( floor( e1.rgb * 127.0 / 255.0 + 0.5 ) ); vec3 r0 = vec3( ( q0 << 1 ) | ( q0 >> 6 ) ), r1 = vec3( ( q1 << 1 ) | ( q1 >> 6 ) ), d = ( r1 - r0 ) * g.rgb; int I[ 16 ]; float l = dot( d, d ), f = 0.0, a = 0.0, b = 0.0, c = 0.0; vec4 x = vec4( 0.0 ), y = vec4( 0.0 );
    for ( int i = 0; i < 16; i ++ ) { float t = l > 0.0 ? clamp( dot( ( P[ i ].rgb - r0 ) * g.rgb, d ) / l, 0.0, 1.0 ) : 0.0; I[ i ] = int( t * 3.0 + 0.5 ); float k = W2[ I[ i ] ] / 64.0; vec3 z = ( mix( r0, r1, k ) - P[ i ].rgb ) * g.rgb; f += dot( z, z ); a += ( 1.0 - k ) * ( 1.0 - k ); b += k * ( 1.0 - k ); c += k * k; x += P[ i ] * ( 1.0 - k ); y += P[ i ] * k; }
    if ( f < best ) { best = f; if ( I[ 0 ] > 1 ) { ivec3 q = q0; q0 = q1; q1 = q; for ( int i = 0; i < 16; i ++ ) I[ i ] = 3 - I[ i ]; } wf = uvec4( 0u ); for ( int k = 0; k < 3; k ++ ) { bit( wf, 8 + k * 14, q0[ k ], 7 ); bit( wf, 15 + k * 14, q1[ k ], 7 ); } bit( wf, 66, I[ 0 ], 1 ); for ( int i = 1; i < 16; i ++ ) bit( wf, 65 + i * 2, I[ i ], 2 ); }
    float D = a * c - b * b; if ( D < 1e-4 ) break; e0 = clamp( ( x * c - y * b ) / D, 0.0, 255.0 ); e1 = clamp( ( y * a - x * b ) / D, 0.0, 255.0 ); }
  w = wf; bit( w, 0, 32, 6 ); float lo = 255.0, hi = 0.0; for ( int i = 0; i < 16; i ++ ) { lo = min( lo, P[ i ].a ); hi = max( hi, P[ i ].a ); } float a0 = floor( lo + 0.5 ), a1 = floor( hi + 0.5 ); int A[ 16 ];
  for ( int i = 0; i < 16; i ++ ) { float t = a1 > a0 ? clamp( ( P[ i ].a - a0 ) / ( a1 - a0 ), 0.0, 1.0 ) : 0.0; A[ i ] = int( t * 3.0 + 0.5 ); float z = ( mix( a0, a1, W2[ A[ i ] ] / 64.0 ) - P[ i ].a ) * uGewicht.a; fa += z * z; } if ( A[ 0 ] > 1 ) { float q = a0; a0 = a1; a1 = q; for ( int i = 0; i < 16; i ++ ) A[ i ] = 3 - A[ i ]; }
  bit( w, 50, int( a0 ), 8 ); bit( w, 58, int( a1 ), 8 ); bit( w, 97, A[ 0 ], 1 ); for ( int i = 1; i < 16; i ++ ) bit( w, 96 + i * 2, A[ i ], 2 ); return best + fa; }
void main() { lade(); uvec4 a, b; float fa = modus6( a ), fb = modus5( b ); aus = fa <= fb ? a : b; }`;

const ROH = KOPF + `uniform sampler2D uQ; uniform int uStufe; uniform ivec2 uOrt; layout( location = 0 ) out vec4 aus; void main() { aus = texelFetch( uQ, ivec2( gl_FragCoord.xy ) - uOrt, uStufe ); }`;

export class Texturwerk {
  constructor(renderer) {
    const gl = this.gl = renderer.getContext(); this.r = renderer; this.P = {}; gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
    this.bc7 = gl.getExtension('EXT_texture_compression_bptc'); this.bc5 = gl.getExtension('EXT_texture_compression_rgtc'); this.packt = !!(this.bc7 && this.bc5); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.fb = gl.createFramebuffer(); this.vao = gl.createVertexArray(); this.weg = [];
  }
  /** Beginn und Ende der Arbeit am Zeichenzustand von three.js vorbei */
  auf() { const gl = this.gl; gl.bindVertexArray(this.vao); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); return this; }
  zu() { const gl = this.gl; gl.bindVertexArray(null); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.r.resetState(); this.r.setRenderTarget(this.r.getRenderTarget()); }
  ende() { const gl = this.gl; for (const t of this.weg) gl.deleteTexture(t); for (const k in this.P) gl.deleteProgram(this.P[k].p); gl.deleteFramebuffer(this.fb); gl.deleteVertexArray(this.vao); this.weg = []; this.P = {}; }
  programm(name, frag) {
    if (this.P[name]) return this.P[name]; const gl = this.gl, p = gl.createProgram(); for (const [art, q] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(art); gl.shaderSource(s, q); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Texturwerk ' + name + ': ' + gl.getShaderInfoLog(s)); gl.deleteShader(s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Texturwerk ' + name + ': ' + gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; } return (this.P[name] = { p, u });
  }
  /** leere Textur; format z. B. 'RGBA16F'. stufen: Zahl der verkleinerten Stufen (0 = alle) */
  leer(w, h, format, stufen = 1, bleibt = false) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); const n = stufen || Math.floor(Math.log2(Math.max(w, h))) + 1; gl.texStorage2D(gl.TEXTURE_2D, n, gl[format], w, h); this.regeln(gl.TEXTURE_2D, n, !/32UI|32F/.test(format)); if (!bleibt) this.weg.push(t); return { t, w, h, n, z: gl.TEXTURE_2D }; }
  regeln(ziel, n, weich, wickeln = true) { const gl = this.gl; gl.texParameteri(ziel, gl.TEXTURE_MIN_FILTER, weich ? (n > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR) : gl.NEAREST); gl.texParameteri(ziel, gl.TEXTURE_MAG_FILTER, weich ? gl.LINEAR : gl.NEAREST); const w = wickeln ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(ziel, gl.TEXTURE_WRAP_S, w); gl.texParameteri(ziel, gl.TEXTURE_WRAP_T, w); }
  /** Bild (Image, ImageBitmap, Canvas) hochladen; srgb: Farben werden beim Lesen linear; kippen: erste Bildzeile nach oben */
  bild(im, { srgb = false, mips = true, kippen = true } = {}) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, kippen); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); const n = mips ? Math.floor(Math.log2(Math.max(im.width, im.height))) + 1 : 1; if (mips) gl.generateMipmap(gl.TEXTURE_2D); this.regeln(gl.TEXTURE_2D, n, true); this.weg.push(t); return { t, w: im.width, h: im.height, n, z: gl.TEXTURE_2D }; }
  /** Zahlenfeld hochladen (Float32Array, vier Kanäle) */
  zahlen(a, w, h) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, a); gl.generateMipmap(gl.TEXTURE_2D); this.regeln(gl.TEXTURE_2D, 2, true); this.weg.push(t); return { t, w, h, n: Math.floor(Math.log2(w)) + 1, z: gl.TEXTURE_2D }; }
  mips(x) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(x.z, x.t); gl.generateMipmap(x.z); return x; }
  loesche(...L) { for (const x of L) { this.gl.deleteTexture(x.t); const i = this.weg.indexOf(x.t); if (i >= 0) this.weg.splice(i, 1); } }
  /** Programm auf eine Stufe einer Textur anwenden. werte: { name: Zahl | Feld | Textur }, wo: [x, y, w, h] im Ziel */
  rechne(name, frag, ziel, werte = {}, stufe = 0, wo = null, lage = -1) {
    const gl = this.gl, { p, u } = this.programm(name, frag); gl.useProgram(p); if (lage >= 0) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, ziel.t, stufe, lage); else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ziel.t, stufe);
    let e = 0; for (const [k, v] of Object.entries(werte)) { const q = u[k] || u[k + '[0]']; if (!q) continue; const [o, art] = q; if (v && v.t) { gl.activeTexture(gl.TEXTURE0 + e); gl.bindTexture(v.z, v.t); gl.uniform1i(o, e++); } else if (art === gl.INT) gl.uniform1i(o, v); else if (art === gl.INT_VEC2) gl.uniform2i(o, v[0], v[1]); else if (art === gl.FLOAT) gl.uniform1f(o, v); else if (art === gl.FLOAT_VEC2) gl.uniform2fv(o, v); else if (art === gl.FLOAT_VEC3) gl.uniform3fv(o, v); else gl.uniform4fv(o, v); }
    const w = Math.max(1, ziel.w >> stufe), h = Math.max(1, ziel.h >> stufe); wo ? gl.viewport(...wo) : gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); return ziel;
  }
  /** Werte einer Stufe zurücklesen (vier Kanäle, Float32Array) */
  lies(x, stufe = 0) { const gl = this.gl, w = Math.max(1, x.w >> stufe), h = Math.max(1, x.h >> stufe), a = new Float32Array(w * h * 4); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x.t, stufe); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, a); return a; }

  /** Höhe aus einer Textur mit Steigungen (xy = dh/dx, dh/dy je Bildpunkt): grob beginnen, Stufe um Stufe verfeinern. Ergebnis: Mittel 0, Einheit = Bildpunkte */
  hoehe(steig) {
    const W = steig.w, n = Math.log2(W); let a = null;
    for (let l = n - 2; l >= 0; l--) { const s = W >> l, z = [this.leer(s, s, 'R32F'), this.leer(s, s, 'R32F')]; let i = 0;
      this.rechne('hstart', KOPF + `uniform highp sampler2D uA; uniform float uDa; layout( location = 0 ) out vec4 aus; float g( ivec2 p, int m ) { return texelFetch( uA, ivec2( ( p.x + m ) % m, ( p.y + m ) % m ), 0 ).r; } void main() { if ( uDa < 0.5 ) { aus = vec4( 0.0 ); return; } int m = textureSize( uA, 0 ).x; vec2 q = gl_FragCoord.xy * 0.5 - 0.5; ivec2 b = ivec2( floor( q ) ); vec2 f = q - floor( q ); aus = vec4( mix( mix( g( b, m ), g( b + ivec2( 1, 0 ), m ), f.x ), mix( g( b + ivec2( 0, 1 ), m ), g( b + 1, m ), f.x ), f.y ) ); }`, z[0], { uA: a || z[1], uDa: a ? 1 : 0 });
      const runden = l === n - 2 ? 24 : l > 2 ? 14 : 8; for (let k = 0; k < runden; k++) { this.rechne('hschritt', KOPF + `uniform highp sampler2D uH; uniform sampler2D uS; uniform int uStufe; uniform float uF; layout( location = 0 ) out vec4 aus; void main() { ivec2 p = ivec2( gl_FragCoord.xy ); int m = textureSize( uH, 0 ).x - 1; ivec2 r = ivec2( ( p.x + 1 ) & m, p.y ), l = ivec2( ( p.x + m ) & m, p.y ), o = ivec2( p.x, ( p.y + 1 ) & m ), u = ivec2( p.x, ( p.y + m ) & m );
        float d = 0.5 * uF * ( texelFetch( uS, r, uStufe ).x - texelFetch( uS, l, uStufe ).x + texelFetch( uS, o, uStufe ).y - texelFetch( uS, u, uStufe ).y ); aus = vec4( ( texelFetch( uH, r, 0 ).r + texelFetch( uH, l, 0 ).r + texelFetch( uH, o, 0 ).r + texelFetch( uH, u, 0 ).r - d ) * 0.25 ); }`, z[1 - i], { uH: z[i], uS: steig, uStufe: l, uF: 2 ** l }); i = 1 - i; }
      if (a) this.loesche(a); a = z[i]; this.loesche(z[1 - i]); }
    return a;
  }

  /** Stapel gleich großer Bilder, der Lage für Lage gefüllt wird. art: 'farbe' (vier Kanäle, BC7) oder 'normale' (zwei Kanäle, BC5) */
  stapel(art, w, h, lagen, { stufen = 0, gewicht = [1, 1, 1, 1] } = {}) {
    const gl = this.gl, n = stufen || Math.floor(Math.log2(Math.max(w, h))) + 1, S = { art, w, h, lagen, n, gewicht, z: gl.TEXTURE_2D_ARRAY };
    if (this.packt) { S.B = Array.from({ length: n }, (_, l) => { const b = Math.max(1, (w >> l) + 3 >> 2), k = Math.max(1, (h >> l) + 3 >> 2); return this.leer(b, k * lagen, 'RGBA32UI'); }); }
    else { S.t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(S.z, S.t); gl.texStorage3D(S.z, n, art === 'farbe' ? gl.RGBA8 : gl.RG8, w, h, lagen); }
    return S;
  }
  /** eine Lage aus einer Textur mit allen Stufen füllen (Werte 0…1) */
  fuelle(S, lage, quelle, ab = 0) {
    for (let l = 0; l < S.n; l++) { if (!this.packt) { this.rechne('roh', ROH, S, { uQ: quelle, uStufe: l + ab, uOrt: [0, 0] }, l, null, lage); continue; }
      const b = Math.max(1, (S.w >> l) + 3 >> 2), k = Math.max(1, (S.h >> l) + 3 >> 2); this.rechne(S.art === 'farbe' ? 'bc7' : 'bc5', S.art === 'farbe' ? BC7 : BC5, S.B[l], { uQ: quelle, uStufe: l + ab, uOrt: [0, lage * k], uGewicht: S.gewicht }, 0, [0, lage * k, b, k]); }
  }
  /** fertige Blöcke in die eigentliche Textur schieben (ohne Umweg über den Hauptspeicher) und als three.js-Textur verpacken. flach: einfache Textur statt Stapel */
  fertig(S, { aniso = 4, wickeln = true, flach = false } = {}) {
    const gl = this.gl, ziel = flach ? gl.TEXTURE_2D : gl.TEXTURE_2D_ARRAY;
    if (this.packt) { const F = S.art === 'farbe' ? this.bc7.COMPRESSED_RGBA_BPTC_UNORM_EXT : this.bc5.COMPRESSED_RED_GREEN_RGTC2_EXT; S.t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(ziel, S.t); if (flach) gl.texStorage2D(ziel, S.n, F, S.w, S.h); else gl.texStorage3D(ziel, S.n, F, S.w, S.h, S.lagen);
      S.B.forEach((B, l) => { const byte = B.w * B.h * 16, puffer = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, puffer); gl.bufferData(gl.PIXEL_PACK_BUFFER, byte, gl.STREAM_COPY); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, B.t, 0); gl.readPixels(0, 0, B.w, B.h, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, puffer); const w = Math.max(1, S.w >> l), h = Math.max(1, S.h >> l); if (flach) gl.compressedTexSubImage2D(ziel, l, 0, 0, w, h, F, byte, 0); else gl.compressedTexSubImage3D(ziel, l, 0, 0, 0, w, h, S.lagen, F, byte, 0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.deleteBuffer(puffer); }); this.loesche(...S.B); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(ziel, S.t); this.regeln(ziel, S.n, true, wickeln); if (this.aniso) gl.texParameterf(ziel, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return huelle(this.r, S.t, S.w, S.h, flach ? 0 : S.lagen);
  }
}
/** eigene WebGL-Textur als three.js-Textur: Version 0 heißt, three lädt nichts hoch und bindet einfach, was hinterlegt ist */
export function huelle(renderer, t, w, h, lagen = 0) { const x = lagen ? new THREE.DataArrayTexture(null, w, h, lagen) : new THREE.Texture(); if (!lagen) x.image = { width: w, height: h }; x.generateMipmaps = false; x.colorSpace = THREE.NoColorSpace; x.version = 0; const p = renderer.properties.get(x); p.__webglTexture = t; p.__webglInit = true; return x; }
export { KOPF };
