import * as THREE from 'three';

/** Texturwerkstatt auf der Grafikkarte: Bilder umrechnen, Höhen aus Normalen gewinnen, verkleinerte Stufen bilden und zum Schluss packen.
 *  Gepackte Texturen (BC7 für Farbe, BC5 für Normalen) brauchen ein Viertel des Speichers und werden deutlich schneller gelesen: Auf einem M3 kostete der Boden
 *  der Karte „pass“ mit ungepackten Texturen 9,5 ms je Bild, gepackt gut 1 ms. Kann eine Grafikkarte die Formate nicht, bleibt alles ungepackt – gleiche Werte, nur größer.
 *  Alles läuft auf der Grafikkarte, der Prozessor wartet nirgends auf sie: Die gepackten Blöcke wandern von Puffer zu Puffer, zurückgelesen wird nur nebenher (hol). */
const VERT = `#version 300 es
void main() { gl_Position = vec4( gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0 ); }`;
const KOPF = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;\n`;

/* Die Blöcke eines Bildes liegen mit allen verkleinerten Stufen hintereinander in einem Zielbild (uBreit Blöcke je Zeile): ein Durchgang, ein Kopiervorgang.
   uTeil: je Stufe erster Block und Blöcke je Zeile · uFassung.x: Werte sind linear, gespeichert wird sRGB · .y: Farbe ist mit der Deckung malgenommen (laub) · uDeck: Faktor auf die Deckung je Stufe */
const BLOCK = `uniform sampler2D uQ; uniform int uAb, uBreit; uniform ivec2 uTeil[ 14 ]; uniform vec2 uFassung; uniform float uDeck[ 14 ]; vec4 P[ 16 ];
int nummer() { ivec2 o = ivec2( gl_FragCoord.xy ); return o.y * uBreit + o.x; }
void lade( int i ) { int l = 0; for ( int k = 1; k < 14; k ++ ) if ( i >= uTeil[ k ].x ) l = k; i -= uTeil[ l ].x; ivec2 b = ivec2( i % uTeil[ l ].y, i / uTeil[ l ].y ) * 4, s = textureSize( uQ, l + uAb ) - 1;
  for ( int k = 0; k < 16; k ++ ) { vec4 c = texelFetch( uQ, min( b + ivec2( k & 3, k >> 2 ), s ), l + uAb ); if ( uFassung.y > 0.5 ) c = vec4( c.rgb / c.a, ( c.a - 0.0039216 ) * uDeck[ l ] ); c = clamp( c, 0.0, 1.0 );
    if ( uFassung.x > 0.5 ) c.rgb = mix( c.rgb * 12.92, 1.055 * pow( c.rgb, vec3( 0.4166667 ) ) - 0.055, step( vec3( 0.0031308 ), c.rgb ) ); P[ k ] = c * 255.0; } }
void bit( inout uvec4 w, int ort, int wert, int n ) { int i = ort >> 5, r = ort & 31; w[ i ] |= uint( wert ) << r; if ( r + n > 32 ) w[ i + 1 ] |= uint( wert ) >> ( 32 - r ); }\n`;
/* BC5: zwei Kanäle, je acht Stufen zwischen zwei Eckwerten. Eckwerte nach außen gerundet: so bleiben auch Unterschiede unter 1/255 erhalten (glatter Lack) */
const KANAL = `layout( location = 0 ) out uvec4 aus;
uvec4 kanal( int k ) { float lo = 255.0, hi = 0.0; for ( int i = 0; i < 16; i ++ ) { lo = min( lo, P[ i ][ k ] ); hi = max( hi, P[ i ][ k ] ); }
  float r0 = min( 255.0, ceil( hi ) ), r1 = max( 0.0, floor( lo ) ); uvec4 w = uvec4( 0u ); bit( w, 0, int( r0 ), 8 ); bit( w, 8, int( r1 ), 8 ); if ( r0 <= r1 ) return w;
  for ( int i = 0; i < 16; i ++ ) { int t = int( floor( ( r0 - P[ i ][ k ] ) / ( r0 - r1 ) * 7.0 + 0.5 ) ); t = t <= 0 ? 0 : t >= 7 ? 1 : t + 1; bit( w, 16 + i * 3, t, 3 ); } return w; }
`;
const BC5 = KOPF + BLOCK + KANAL + 'void main() { lade( nummer() ); aus = uvec4( kanal( 0 ).xy, kanal( 1 ).xy ); }';
/* BC4: ein Kanal, acht Byte je Block – zwei Blöcke je Bildpunkt */
const BC4 = KOPF + BLOCK + KANAL + 'void main() { int i = nummer() * 2; lade( i ); uvec2 a = kanal( 0 ).xy; lade( i + 1 ); aus = uvec4( a, kanal( 0 ).xy ); }';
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
void main() { lade( nummer() ); uvec4 a, b; float fa = modus6( a ), fb = modus5( b ); aus = fa <= fb ? a : b; }`;

/* ohne Packen: Stufe für Stufe übernehmen (in eine sRGB-Textur schreibt die Grafikkarte selbst richtig um; roh: Werte sind schon sRGB und müssen erst zurück) */
const ROH = KOPF + `uniform sampler2D uQ; uniform int uStufe, uZiel; uniform vec2 uFassung; uniform float uDeck[ 14 ], uRoh; layout( location = 0 ) out vec4 aus;
void main() { vec4 c = texelFetch( uQ, ivec2( gl_FragCoord.xy ), uStufe ); if ( uFassung.y > 0.5 ) c = vec4( c.rgb / c.a, ( c.a - 0.0039216 ) * uDeck[ uZiel ] ); c = clamp( c, 0.0, 1.0 ); if ( uRoh > 0.5 ) c.rgb = mix( c.rgb / 12.92, pow( ( c.rgb + 0.055 ) / 1.055, vec3( 2.4 ) ), step( vec3( 0.04045 ), c.rgb ) ); aus = c; }`;
/** GLSL: sRGB-Werte in lineare Farbe umrechnen */
export const LINEAR = 'vec3 linear( vec3 c ) { return mix( c / 12.92, pow( ( c + 0.055 ) / 1.055, vec3( 2.4 ) ), step( vec3( 0.04045 ), c ) ); }\n';
const PACK = { farbe: BC7, normale: BC5, zahl: BC4 }, EINS = new Array(14).fill(1);

const VORRAT = new Map();
/** Programm der Werkstatt anmelden (beim Import eines Moduls): Sobald die Werkstatt öffnet, übersetzt der Treiber alle zugleich und nebenher – beim ersten Gebrauch wartet dann niemand. Gibt den vollständigen Quelltext für rechne() und male() zurück */
export const prog = (name, frag) => { const q = KOPF + frag; if (VORRAT.has(name)) console.warn('Texturwerk: Name doppelt', name); VORRAT.set(name, q); return q; };
let WERK = null;
/** die eine Werkstatt des Spiels (ihre Programme bleiben erhalten); bereite() stößt das Übersetzen aller angemeldeten Programme an */
export const werk = (renderer) => WERK || (WERK = new Texturwerk(renderer).bereite());

// Höhe aus Steigungen: Vorgabe aus der gröberen Stufe, dann Ausgleichsschritte
const HSTART = prog('hstart', `uniform highp sampler2D uA; uniform float uDa; layout( location = 0 ) out vec4 aus; float g( ivec2 p, int m ) { return texelFetch( uA, ivec2( ( p.x + m ) % m, ( p.y + m ) % m ), 0 ).r; } void main() { if ( uDa < 0.5 ) { aus = vec4( 0.0 ); return; } int m = textureSize( uA, 0 ).x; vec2 q = gl_FragCoord.xy * 0.5 - 0.5; ivec2 b = ivec2( floor( q ) ); vec2 f = q - floor( q ); aus = vec4( mix( mix( g( b, m ), g( b + ivec2( 1, 0 ), m ), f.x ), mix( g( b + ivec2( 0, 1 ), m ), g( b + 1, m ), f.x ), f.y ) ); }`);
const HSCHRITT = prog('hschritt', `uniform highp sampler2D uH; uniform sampler2D uS; uniform int uStufe; uniform float uF; layout( location = 0 ) out vec4 aus; void main() { ivec2 p = ivec2( gl_FragCoord.xy ); int m = textureSize( uH, 0 ).x - 1; ivec2 r = ivec2( ( p.x + 1 ) & m, p.y ), l = ivec2( ( p.x + m ) & m, p.y ), o = ivec2( p.x, ( p.y + 1 ) & m ), u = ivec2( p.x, ( p.y + m ) & m );
        float d = 0.5 * uF * ( texelFetch( uS, r, uStufe ).x - texelFetch( uS, l, uStufe ).x + texelFetch( uS, o, uStufe ).y - texelFetch( uS, u, uStufe ).y ); aus = vec4( ( texelFetch( uH, r, 0 ).r + texelFetch( uH, l, 0 ).r + texelFetch( uH, o, 0 ).r + texelFetch( uH, u, 0 ).r - d ) * 0.25 ); }`);
export class Texturwerk {
  constructor(renderer) {
    const gl = this.gl = renderer.getContext(); this.r = renderer; this.P = {}; this.V = {}; gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
    this.bc7 = gl.getExtension('EXT_texture_compression_bptc'); this.bc5 = gl.getExtension('EXT_texture_compression_rgtc'); this.packt = !!(this.bc7 && this.bc5); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic'); this.anisoMax = this.aniso ? gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
    this.fb = gl.createFramebuffer(); this.vao = gl.createVertexArray(); this.lager = new Map(); this.offen = 0;
  }
  bereite() { if (this.packt) for (const k in PACK) this.uebersetze('pack ' + k, PACK[k]); for (const [n, q] of VORRAT) this.uebersetze(n, q); this.gl.flush(); return this; }
  /** Beginn und Ende der Arbeit am Zeichenzustand von three.js vorbei (dürfen geschachtelt sein) */
  auf() { if (this.offen++) return this; const gl = this.gl; gl.bindVertexArray(this.vao); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); return this; }
  zu() { if (--this.offen) return; clearTimeout(this.uhr); this.uhr = setTimeout(() => this.leeren(), 1500); const gl = this.gl; gl.bindVertexArray(null); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.r.resetState(); this.r.setRenderTarget(this.r.getRenderTarget()); }
  /** Zwischenbilder der Werkstatt freigeben (sie werden sonst wiederverwendet); geschieht von selbst, wenn eine Weile nichts zu tun war */
  leeren() { for (const L of this.lager.values()) for (const x of L) this.gl.deleteTexture(x.t); this.lager.clear(); }
  uebersetze(name, frag) { if (this.V[name] || this.P[name]) return; const gl = this.gl, p = gl.createProgram(); for (const [art, q] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(art); gl.shaderSource(s, q); gl.compileShader(s); gl.attachShader(p, s); } gl.linkProgram(p); this.V[name] = p; }
  programm(name, frag) {
    if (this.P[name]) return this.P[name]; const gl = this.gl; this.uebersetze(name, frag); const p = this.V[name]; delete this.V[name];
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Texturwerk ' + name + ': ' + gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join('\n'));
    for (const s of gl.getAttachedShaders(p)) { gl.detachShader(p, s); gl.deleteShader(s); }
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; } return (this.P[name] = { p, u });
  }
  /** Textur auf Vorrat holen oder anlegen; format z. B. 'RGBA16F'. stufen: Zahl der verkleinerten Stufen (0 = alle). Mit loesche() geht sie ins Lager zurück */
  leer(w, h, format, stufen = 1) {
    const gl = this.gl, n = stufen || Math.floor(Math.log2(Math.max(w, h))) + 1, k = `${w}×${h}×${n} ${format}`, L = this.lager.get(k); if (L && L.length) return L.pop();
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, n, gl[format], w, h); this.regeln(gl.TEXTURE_2D, n, !/32UI|32F/.test(format)); return { t, w, h, n, k, z: gl.TEXTURE_2D };
  }
  /** wickeln: true = in beide Richtungen, 's' = nur waagerecht */
  regeln(ziel, n, weich, wickeln = true) { const gl = this.gl; gl.texParameteri(ziel, gl.TEXTURE_MIN_FILTER, weich ? (n > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR) : gl.NEAREST); gl.texParameteri(ziel, gl.TEXTURE_MAG_FILTER, weich ? gl.LINEAR : gl.NEAREST); gl.texParameteri(ziel, gl.TEXTURE_WRAP_S, wickeln ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(ziel, gl.TEXTURE_WRAP_T, wickeln === true ? gl.REPEAT : gl.CLAMP_TO_EDGE); }
  /** Bild hochladen (ImageBitmap: schon richtig herum entpackt, siehe laden.js; Leinwand: wird hier gekippt). srgb: Farben werden beim Lesen linear; stufen: 0 = alle */
  bild(im, { srgb = false, stufen = 0 } = {}) {
    const gl = this.gl, x = this.leer(im.width, im.height, srgb ? 'SRGB8_ALPHA8' : 'RGBA8', stufen); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !(im instanceof ImageBitmap)); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); if (x.n > 1) gl.generateMipmap(gl.TEXTURE_2D); return x;
  }
  /** Zahlenfeld hochladen (Float32Array, vier Kanäle) */
  zahlen(a, w, h) { const gl = this.gl, x = this.leer(w, h, 'RGBA16F', 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x.t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, a); gl.generateMipmap(gl.TEXTURE_2D); return x; }
  mips(x) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(x.z, x.t); gl.generateMipmap(x.z); return x; }
  loesche(...L) { for (const x of L) { if (!x.k) { this.gl.deleteTexture(x.t); continue; } const l = this.lager.get(x.k); if (l) l.push(x); else this.lager.set(x.k, [x]); } }
  /** Programm auf eine Stufe einer Textur anwenden. werte: { name: Zahl | Feld | Textur (auch eine fertige three.js-Textur) }, wo: [x, y, w, h] im Ziel */
  rechne(name, frag, ziel, werte = {}, stufe = 0, wo = null, lage = -1) {
    const gl = this.gl, { p, u } = this.programm(name, frag); gl.useProgram(p); if (lage >= 0) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, ziel.t, stufe, lage); else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ziel.t, stufe);
    let e = 0; for (const [k, v] of Object.entries(werte)) { const q = u[k] || u[k + '[0]']; if (!q || v == null) continue; const [o, art] = q; if (v && v.isTexture) { gl.activeTexture(gl.TEXTURE0 + e); gl.bindTexture(gl.TEXTURE_2D, this.r.properties.get(v).__webglTexture); gl.uniform1i(o, e++); } else if (v && v.t) { gl.activeTexture(gl.TEXTURE0 + e); gl.bindTexture(v.z, v.t); gl.uniform1i(o, e++); } else if (art === gl.INT) gl.uniform1i(o, v); else if (art === gl.INT_VEC2) gl.uniform2iv(o, v); else if (art === gl.FLOAT) v.length ? gl.uniform1fv(o, v) : gl.uniform1f(o, v); else if (art === gl.FLOAT_VEC2) gl.uniform2fv(o, v); else if (art === gl.FLOAT_VEC3) gl.uniform3fv(o, v); else gl.uniform4fv(o, v); }
    const w = Math.max(1, ziel.w >> stufe), h = Math.max(1, ziel.h >> stufe); wo ? gl.viewport(...wo) : gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); return ziel;
  }
  /** Werte einer Stufe zurücklesen (vier Kanäle, Float32Array), ohne auf die Grafikkarte zu warten: Das Versprechen löst sich ein, wenn sie so weit ist */
  hol(x, stufe = 0) {
    const gl = this.gl, w = Math.max(1, x.w >> stufe), h = Math.max(1, x.h >> stufe), p = gl.createBuffer(); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x.t, stufe);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p); gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 16, gl.STREAM_READ); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    return new Promise((ok) => { const schau = () => { if (gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED && !gl.isContextLost()) return setTimeout(schau, 2); gl.deleteSync(s); const a = new Float32Array(w * h * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, a); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(p); ok(a); }; setTimeout(schau, 1); });
  }

  /** Höhe aus einer Textur mit Steigungen (xy = dh/dx, dh/dy je Bildpunkt): grob beginnen, Stufe um Stufe verfeinern. Ergebnis: Mittel 0, Einheit = Bildpunkte */
  hoehe(steig) {
    const W = steig.w, n = Math.log2(W); let a = null;
    for (let l = n - 2; l >= 0; l--) { const s = W >> l, z = [this.leer(s, s, 'R32F'), this.leer(s, s, 'R32F')]; let i = 0;
      this.rechne('hstart', HSTART, z[0], { uA: a || z[1], uDa: a ? 1 : 0 });
      const runden = l === n - 2 ? 24 : l > 2 ? 14 : 8; for (let k = 0; k < runden; k++) { this.rechne('hschritt', HSCHRITT, z[1 - i], { uH: z[i], uS: steig, uStufe: l, uF: 2 ** l }); i = 1 - i; }
      if (a) this.loesche(a); a = z[i]; this.loesche(z[1 - i]); }
    return a;
  }

  /** Zieltextur anlegen. art: 'farbe' (vier Kanäle, BC7), 'normale' (zwei, BC5) oder 'zahl' (einer, BC4). lagen: 0 = einfache Textur, sonst Stapel gleich großer Bilder, der Lage für Lage gefüllt wird. srgb: Farben werden beim Lesen linear */
  stapel(art, w, h, lagen = 0, { stufen = 0, gewicht = [1, 1, 1, 1], srgb = false } = {}) {
    const gl = this.gl, n = stufen || Math.floor(Math.log2(Math.max(w, h))) + 1, z = lagen ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, S = { art, w, h, lagen, n, gewicht, srgb, z, t: gl.createTexture() };
    S.f = this.packt ? (art === 'farbe' ? (srgb ? this.bc7.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT : this.bc7.COMPRESSED_RGBA_BPTC_UNORM_EXT) : art === 'normale' ? this.bc5.COMPRESSED_RED_GREEN_RGTC2_EXT : this.bc5.COMPRESSED_RED_RGTC1_EXT) : art === 'farbe' ? (srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8) : art === 'normale' ? gl.RG8 : gl.R8;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(z, S.t); if (lagen) gl.texStorage3D(z, n, S.f, w, h, lagen); else gl.texStorage2D(z, n, S.f, w, h);
    if (this.packt) { let i = 0; S.teil = []; S.byte = art === 'zahl' ? 8 : 16; for (let l = 0; l < 14; l++) { if (l >= n) { S.teil.push(1 << 30, 1); continue; } const b = Math.max(1, (w >> l) + 3 >> 2), k = Math.max(1, (h >> l) + 3 >> 2); S.teil.push(i, b); i += b * k; } S.bloecke = i; const q = Math.ceil(i * S.byte / 16), b = Math.min(512, q); S.B = this.leer(b, Math.ceil(q / b), 'RGBA32UI'); }
    return S;
  }
  /** Bild mit allen Stufen in eine Lage übernehmen (Werte 0…1). ab: erste Stufe der Quelle · linear: Quelle enthält lineare Farben, gespeichert wird sRGB · deckung: Farbe ist mit (Deckung + 1/255) malgenommen, Feld = Faktor je Stufe */
  fuelle(S, quelle, lage = 0, { ab = 0, linear = false, deckung = null } = {}) {
    const gl = this.gl, uFassung = [linear ? 1 : 0, deckung ? 1 : 0], uDeck = Array.isArray(deckung) ? EINS.map((e, l) => deckung[l] ?? deckung[deckung.length - 1]) : EINS;
    if (!this.packt) { for (let l = 0; l < S.n; l++) this.rechne('roh', ROH, S, { uQ: quelle, uStufe: l + ab, uZiel: l, uFassung, uDeck, uRoh: S.srgb && !linear ? 1 : 0 }, l, null, S.lagen ? lage : -1); return S; }
    const B = S.B, p = gl.createBuffer(); this.rechne('pack ' + S.art, PACK[S.art], B, { uQ: quelle, uAb: ab, uBreit: B.w, uTeil: S.teil, uGewicht: S.gewicht, uFassung, uDeck });
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, p); gl.bufferData(gl.PIXEL_PACK_BUFFER, B.w * B.h * 16, gl.STREAM_COPY); gl.readPixels(0, 0, B.w, B.h, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(S.z, S.t);
    for (let l = 0; l < S.n; l++) { const w = Math.max(1, S.w >> l), h = Math.max(1, S.h >> l), o = S.teil[l * 2] * S.byte, m = ((l + 1 < S.n ? S.teil[l * 2 + 2] : S.bloecke) - S.teil[l * 2]) * S.byte; if (S.lagen) gl.compressedTexSubImage3D(S.z, l, 0, 0, lage, w, h, 1, S.f, m, o); else gl.compressedTexSubImage2D(S.z, l, 0, 0, w, h, S.f, m, o); }
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.deleteBuffer(p); return S;
  }
  /** Zieltextur als three.js-Textur (darf vor dem Füllen geschehen). ziel: vorbereitete Textur (spaeter()), hinter der sie erscheinen soll */
  fertig(S, { aniso = 4, wickeln = true, ziel } = {}) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(S.z, S.t); this.regeln(S.z, S.n, true, wickeln); if (this.aniso) gl.texParameterf(S.z, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, this.anisoMax)); return huelle(this.r, S.t, S.w, S.h, S.lagen, ziel); }

  /** Kurzform: ein Bild (oder eine schon hochgeladene Textur) verkleinern, packen und als three.js-Textur zurückgeben. Seiten müssen durch vier teilbar sein; stufen: 1 = nicht verkleinern */
  packe(im, { art = 'farbe', srgb = false, stufen = 0, gewicht, aniso = 4, wickeln = true, ziel } = {}) {
    this.auf(); const q = im.t ? im : this.bild(im, { srgb: srgb && stufen !== 1, stufen }), S = this.stapel(art, q.w, q.h, 0, { stufen: q.n, gewicht, srgb }); this.fuelle(S, q, 0, { linear: /SRGB/.test(q.k) }); const t = this.fertig(S, { aniso, wickeln, ziel }); if (q !== im) this.loesche(q); if (S.B) this.loesche(S.B); this.zu(); return t;
  }
  /** Kurzform: Textur aus anderen berechnen (frag: siehe prog(), schreibt „aus“; bei srgb lineare Farben), verkleinern, packen */
  male(name, frag, werte, w, h, { art = 'farbe', srgb = false, stufen = 0, gewicht, aniso = 4, wickeln = true, deckung = null, ziel } = {}) {
    this.auf(); const z = this.leer(w, h, srgb || deckung ? 'RGBA16F' : 'RGBA8', stufen); this.rechne(name, frag, z, werte); if (z.n > 1) this.mips(z); const S = this.stapel(art, w, h, 0, { stufen: z.n, gewicht, srgb }); this.fuelle(S, z, 0, { linear: srgb && !deckung, deckung }); const t = this.fertig(S, { aniso, wickeln, ziel }); this.loesche(z); if (S.B) this.loesche(S.B); this.zu(); return t;
  }
}
/** Textur, deren Inhalt erst später kommt: Materialien dürfen sie schon benutzen */
export const spaeter = () => { const x = new THREE.Texture(); x.generateMipmaps = false; return x; };
/** eigene WebGL-Textur als three.js-Textur: Version 0 heißt, three lädt nichts hoch und bindet einfach, was hinterlegt ist */
export function huelle(renderer, t, w, h, lagen = 0, x = lagen ? new THREE.DataArrayTexture(null, w, h, lagen) : spaeter()) {
  if (!lagen) x.image = { width: w, height: h }; x.generateMipmaps = false; x.colorSpace = THREE.NoColorSpace; x.version = 0; const p = renderer.properties.get(x); p.__webglTexture = t; p.__webglInit = true;
  x.addEventListener('dispose', () => { renderer.getContext().deleteTexture(t); renderer.properties.remove(x); }); return x;
}
export { KOPF };
