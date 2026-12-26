import * as THREE from 'three';
import { G } from '../core/context.js';
import { werk, prog } from '../core/textur.js';
import { bild, luft } from '../core/laden.js';

// Atmosphäre: Himmel mit Rayleigh-ähnlichem Verlauf, Sonnenscheibe und Mie-Schein, zwei Wolkenschichten (Haufen- und
// Schleierwolken, von der Sonne beleuchtet), Dunst mit Höhenabnahme und Aufhellung zur Sonne hin (Luftperspektive),
// ferne Bergketten in Dunstschichten. Aus dem Himmel wird das Umgebungslicht (IBL) für alle Materialien erzeugt.

/** Dunstfarbe in Blickrichtung: zur Sonne hin heller und wärmer – wird vom Himmel UND vom Nebel aller Materialien benutzt,
 *  damit ferne Geländeteile nahtlos in den Horizont übergehen. */
export const ATMO_GLSL = `
vec3 atmoHaze(vec3 base, vec3 dir, vec3 sun) {
  float sa = max(dot(dir, sun), 0.0);
  float low = 1.0 - smoothstep(0.0, 0.55, sun.y);
  vec3 warm = mix(vec3(1.0, 0.94, 0.82), vec3(1.0, 0.70, 0.42), low);
  float lum = dot(base, vec3(0.3333));
  return base * (1.0 + 0.22 * pow(sa, 3.0)) + warm * lum * (0.28 * pow(sa, 10.0) + 0.55 * pow(sa, 160.0));
}`;

// Nebel-Bausteine von three.js ersetzen. Lineare THREE.Fog-Objekte werden als Atmosphäre gedeutet:
//   fog.near = Dichte k. Negativ: klare Luft am Tag, Dunstanteil = 1 - exp(-|k|*d * Höhenfaktor) wie in der Natur. Positiv: Nebel und Nacht, 1 - exp(-(k*d)^2 * Höhenfaktor), hüllt ab einer Entfernung alles ein;  fog.far = Sonnenrichtung (Azimut*4096 + Elevation)
// THREE.FogExp2 verhält sich unverändert (Waffenschau im Menü).
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth;
  #ifndef FOG_EXP2
    varying vec3 vFogVec;
  #endif
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  #ifndef FOG_EXP2
    vFogVec = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
  #endif
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
    varying vec3 vFogVec;
    ${ATMO_GLSL}
  #endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  #else
    float fDist = length(vFogVec); vec3 fDir = vFogVec / max(fDist, 1e-4);
    float fAz = floor(fogFar / 4096.0), fEl = fogFar - fAz * 4096.0;
    fAz *= 6.2831853 / 4096.0; fEl *= 1.5707963 / 4095.0;
    vec3 fSun = vec3(cos(fEl) * cos(fAz), sin(fEl), cos(fEl) * sin(fAz));
    float fK = abs(fogNear) * fDist; if (fogNear > 0.0) fK *= fK;
    float fogFactor = 1.0 - exp(-fK * exp(-max(cameraPosition.y + vFogVec.y * 0.5, 0.0) * (fogNear > 0.0 ? 0.011 : 0.004)));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, atmoHaze(fogColor, fDir, fSun), fogFactor);
  #endif
#endif`;

/** Sonnenrichtung in eine Zahl packen (siehe oben) */
function packSun(d) {
  const az = (Math.atan2(d.z, d.x) + Math.PI * 2) % (Math.PI * 2), el = Math.asin(Math.max(0, Math.min(1, d.y)));
  return Math.min(4095, Math.round(az / (Math.PI * 2) * 4096)) % 4096 * 4096 + Math.round(el / (Math.PI / 2) * 4095);
}

// Foto-Himmel (Poly Haven, CC0 – siehe assets/sky/QUELLEN.md): obere Hälfte eines Panoramas. Fehlt das Bild, bleibt der berechnete Himmel.
const SONNE_U = { kloofendal_48d_partly_cloudy: 0.5938, kloofendal_38d_partly_cloudy: 0.6016, kloofendal_43d_clear: 0.5996, sunflowers: 0.6016 };   // wo auf dem Foto die Sonne steht (Anteil der Breite)
const BILDER = new Map();   // Himmel und Berge der gewählten Karte, gepackt auf der Grafikkarte
/** Himmel und Berge einer Karte laden (karte.himmel, karte.berge – siehe maps/index.js); Bilder anderer Karten werden dabei freigegeben */
export async function ladeHimmel(karte, nacht = false) {
  const soll = new Map(), art = karte.innen ? null : karte.berge || 'alpen'; if (karte.himmel && !nacht) soll.set(karte.himmel, ladeFoto);
  if (art) { for (const l of [false, true]) soll.set(art + (l ? '_licht' : '_farbe'), (n) => ladeBerg(n, art === 'wueste' ? 6144 : 8192, l)); }
  for (const [n, t] of BILDER) if (!soll.has(n)) { BILDER.delete(n); t.then((x) => x && x.dispose()); }
  for (const [n, f] of soll) if (!BILDER.has(n)) BILDER.set(n, f(n)); const L = await Promise.all([...soll.keys()].map((n) => BILDER.get(n)));
  return { foto: L[karte.himmel && !nacht ? 0 : -1] || null, berge: art && L.at(-1) && L.at(-2) ? [L.at(-2), L.at(-1)] : null };
}
const HORIZONT = prog('horizont', 'uniform sampler2D uQ; layout( location = 0 ) out vec4 aus; void main() { vec2 g = vec2( textureSize( uQ, 0 ) ), z = floor( gl_FragCoord.xy ); vec3 s = vec3( 0.0 ); for ( int j = 0; j < 8; j ++ ) for ( int i = 0; i < 24; i ++ ) s += texelFetch( uQ, ivec2( vec2( ( z.x + ( float( i ) + 0.5 ) / 24.0 ) / 32.0, 0.01 + ( z.y + ( float( j ) + 0.5 ) / 8.0 ) / 16.0 * 0.09 ) * g ), 0 ).rgb; aus = vec4( s / 192.0, 1.0 ); }');
async function ladeFoto(n) {
  const b = await bild(`sky/${n}.jpg`); if (!b) return null; await luft(); const W = werk(G.renderer).auf(), q = W.bild(b, { stufen: 1 }), z = W.leer(32, 16, 'RGBA32F'); b.close();
  // mittlere Horizontfarbe: daraus entsteht der Dunst, damit ferne Geländeteile in den Himmel übergehen
  const h = W.hol(W.rechne('horizont', HORIZONT, z, { uQ: q }));
  const t = W.packe(q, { srgb: true, wickeln: 's', aniso: 1 }); W.loesche(q, z); W.zu(); W.leeren(); const d = await h, s = new THREE.Color(0, 0, 0), c = new THREE.Color(); for (let i = 0; i < d.length; i += 4) s.add(c.setRGB(d[i], d[i + 1], d[i + 2], THREE.SRGBColorSpace));
  t.userData = { hz: s.multiplyScalar(4 / d.length), u: SONNE_U[n] ?? 0.6 }; return t;
}
/** Rundbild der Berge (20° hoch, licht: drei Felder übereinander); Höhe auf ein Vielfaches von vier gebracht, weil in Blöcken gepackt wird */
async function ladeBerg(n, breit, licht) {
  const b = await bild(`berge/${n}.webp`, { vormal: !licht, groesse: [breit, Math.round(breit / (licht ? 6 : 18) / 4) * 4] }); if (!b) return null; await luft(); const W = werk(G.renderer).auf(), q = W.bild(b, { stufen: 1 }), t = W.packe(q, { art: licht ? 'zahl' : 'farbe', srgb: !licht, wickeln: 's', aniso: 1 }); b.close(); W.loesche(q); W.zu(); W.leeren(); return t;
}

const SKY_FRAG = `
uniform vec3 uSun, uSunCol, uFog, uZenith, uGround; uniform float uTime, uDisc, uCover, uCirrus; uniform vec2 uWind;
#ifdef PHOTO
uniform sampler2D uPhoto; uniform float uRot, uGain, uSpread, uHub;
#endif
varying vec3 vDir;
${ATMO_GLSL}
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 3.7); a *= 0.5; } return s; }
float fbm3(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = p * 2.1 + vec2(7.3, 1.9); a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir); float h = d.y;
  vec3 flat3 = normalize(vec3(d.x, 0.0, d.z) + 1e-5);
  vec3 hz = atmoHaze(uFog, flat3, uSun);
  float sa = max(dot(d, uSun), 0.0);
  vec3 col;
#ifdef PHOTO
  if (h >= 0.0) {
    float el = asin(clamp(h, 0.0, 1.0)) / 1.5707963; el *= (1.0 + uHub) / (1.0 + uHub * el);   // steht die Sonne tiefer als auf dem Foto, wird das Bild weich nach unten gezogen
    vec3 ph = texture2D(uPhoto, vec2(atan(d.z, d.x) / 6.2831853 + uRot, clamp(el, 0.002, 0.998))).rgb;
    float pl = dot(ph, vec3(0.3, 0.59, 0.11)); ph = mix(vec3(pl), ph, 0.80) * (1.0 + uSpread * pl * pl * pl) * uGain;   // Lichter des Fotos wieder aufspreizen
    col = mix(hz, ph, smoothstep(0.0, 0.14, h));
    col += uSunCol * (0.10 * pow(sa, 90.0) + 0.5 * pow(sa, 1200.0)) + uSunCol * uDisc * 40.0 * smoothstep(0.99990, 0.99997, sa);
  } else col = mix(hz, uGround, smoothstep(0.0, -0.25, h));
#elif defined(NIGHT)
  if (h >= 0.0) {
    // Nacht: Horizont im Dunst etwas heller (Mondlicht im Nebel), Zenit fast schwarz-blau
    col = mix(hz, uZenith, pow(h, 0.42));
    // Sterne: je Himmelszelle höchstens einer, Helligkeit und Funkeln zufällig, am Horizont im Dunst verschluckt
    vec3 sc = d * 300.0, ce = floor(sc); vec3 sf = sc - ce - 0.5;
    float sr = hash(ce.xy + ce.z * 17.13);
    if (sr > 0.975) {
      vec3 so = vec3(hash(ce.xy + 3.1 + ce.z), hash(ce.zy + 7.7), hash(ce.xz + 1.3)) - 0.5;
      float sd = length(sf - so * 0.5), b = (sr - 0.975) / 0.025; b *= b;   // viele schwache, wenige helle
      float tw = 0.7 + 0.3 * sin(uTime * (1.5 + sr * 9.0) + sr * 91.0);
      col += mix(vec3(1.0, 0.86, 0.72), vec3(0.78, 0.86, 1.0), hash(ce.xz)) * smoothstep(0.28, 0.0, sd) * (0.05 + b * b * 1.1) * tw * smoothstep(0.05, 0.42, h) * uDisc;
    }
    // Mond: Scheibe mit Maren (dunkle Flecken), Hof im Dunst
    float ma = acos(clamp(dot(d, uSun), -1.0, 1.0));
    vec3 mT = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), mB = cross(mT, uSun);
    vec2 mp = vec2(dot(d, mT), dot(d, mB)) / 0.0105;
    float mare = smoothstep(0.42, 0.62, fbm(mp * 1.6 + 4.0)) * 0.42 + (fbm3(mp * 6.0) - 0.5) * 0.12;
    float limb = sqrt(max(0.0, 1.0 - dot(mp, mp)));
    col = mix(col, vec3(1.0, 0.98, 0.93) * (0.95 - mare) * (0.72 + 0.28 * limb) * 2.6 * uDisc, smoothstep(0.0108, 0.0098, ma));
    col += uSunCol * (0.05 * pow(sa, 24.0) + 0.22 * pow(sa, 400.0));   // Hof um den Mond
    // Wolkenfetzen: vom Mond angeleuchtete Ränder, sonst dunkel vor den Sternen
    vec2 p = d.xz / (h + 0.11), uv = p * 0.42 + uWind * uTime;
    float n = fbm(uv), dens = smoothstep(uCover, uCover + 0.24, n + (fbm3(uv * 3.3 + 4.0) - 0.5) * 0.2);
    if (dens > 0.001) {
      vec2 sdir = normalize(uSun.xz + vec2(1e-4));
      float lit = clamp(0.5 + (n - fbm(uv + sdir * 0.14)) * 3.2, 0.0, 1.0), thick = smoothstep(uCover, uCover + 0.45, n);
      vec3 cc = mix(uZenith * 0.7 + uFog * 0.25, uSunCol * 0.18 + uFog * 0.5, lit * (1.0 - thick * 0.5));
      cc += uSunCol * 0.35 * pow(sa, 8.0) * (1.0 - thick);
      col = mix(col, mix(hz, cc, smoothstep(0.0, 0.22, h)), dens * smoothstep(0.005, 0.07, h));
    }
  } else col = mix(hz, uGround, smoothstep(0.0, -0.25, h));
#else
  if (h >= 0.0) {
    // Verlauf Horizont -> Zenit; nahe der Sonne heller, gegenüber tiefer blau
    float t = pow(h, 0.36);
    vec3 zen = uZenith * (0.82 + 0.3 * pow(sa, 2.0));
    col = mix(hz, zen, t);
    col += uSunCol * (0.035 * pow(sa, 5.0) + 0.16 * pow(sa, 60.0) + 0.5 * pow(sa, 900.0));
    col += uSunCol * uDisc * 55.0 * smoothstep(0.99990, 0.99997, sa);
    // Haufenwolken: Rauschen auf einer Ebene, Beleuchtung durch Dichteunterschied in Sonnenrichtung
    vec2 p = d.xz / (h + 0.11);
    vec2 uv = p * 0.42 + uWind * uTime;
    float n = fbm(uv);
    float dens = smoothstep(uCover, uCover + 0.22, n + (fbm3(uv * 3.3 + 4.0) - 0.5) * 0.2);
    if (dens > 0.001) {
      vec2 sdir = normalize(uSun.xz + vec2(1e-4));
      float n2 = fbm(uv + sdir * 0.14);
      float lit = clamp(0.5 + (n - n2) * 3.2, 0.0, 1.0);
      float thick = smoothstep(uCover, uCover + 0.45, n);
      vec3 cShade = mix(uZenith, uFog, 0.55) * 0.62;
      vec3 cLit = uSunCol * 0.33 + uFog * 0.55;
      vec3 cc = mix(cShade, cLit, lit * (1.0 - thick * 0.45) + 0.12);
      cc += uSunCol * 0.5 * pow(sa, 10.0) * (1.0 - thick) ;          // Silberrand zur Sonne
      cc = mix(hz, cc, smoothstep(0.0, 0.22, h));                     // am Horizont im Dunst
      col = mix(col, cc, dens * smoothstep(0.005, 0.07, h));
    }
    // hohe Schleierwolken
    float ci = fbm(p * vec2(0.11, 0.42) + uWind * uTime * 0.4 + 9.0);
    ci = smoothstep(0.52, 0.85, ci) * uCirrus * smoothstep(0.03, 0.3, h);
    col = mix(col, uFog * 1.05 + uSunCol * 0.1, ci * 0.45);
  } else {
    col = mix(hz, uGround, smoothstep(0.0, -0.25, h));
  }
#endif
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Ferne Berge: Rundbild eines abgetragenen Gebirges mit Wald (tools/blender/berge.py). Farbe und Licht liegen getrennt vor, damit Tageszeit, Dunst und Mond der Karte darauf wirken.
const BERG_VERT = `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w * 0.999995; }`;   // immer ganz hinten: davor liegt das Umland
const BERG_FRAG = `uniform sampler2D uFarbe, uLicht; uniform vec3 uSun, uSunCol, uFog, uZenith; uniform float uDreh, uWeit, uSchnee; varying vec2 vUv; varying vec3 vW;
${ATMO_GLSL}
void main(){
  vec2 p = vec2(vUv.x - uDreh + 0.5, clamp(vUv.y, 0.065, 0.998)); vec4 f = texture2D(uFarbe, p); if (f.a < 0.004) discard;
  float v = p.y / 3.0, sonne = texture2D(uLicht, vec2(p.x, v + 2.0 / 3.0)).r / f.a, himmel = texture2D(uLicht, vec2(p.x, v + 1.0 / 3.0)).r / f.a, w = texture2D(uLicht, vec2(p.x, v)).r / f.a;
  vec3 alb = f.rgb / f.a; float weiss = smoothstep(0.42, 0.62, min(alb.r, alb.b)); alb = mix(alb, vec3(0.2, 0.19, 0.18), weiss * (1.0 - uSchnee));
  vec3 lit = alb * (uSunCol * sonne * sonne * 0.3183 * 1.25 + (uZenith * 0.42 + uFog * 0.3) * himmel * himmel * 1.2);
  vec3 d = normalize(vW), hz = atmoHaze(uFog, normalize(vec3(d.x, 0.0, d.z)), uSun); float weit = w * w * 8000.0;
  float dunst = 1.0 - exp(-weit / uWeit * (0.75 + 0.9 * exp(-max(vUv.y - 0.075, 0.0) * 16.0)));   // Dunst wächst mit der Entfernung und sammelt sich in den Tälern
  gl_FragColor = vec4(mix(lit, hz * vec3(0.93, 0.975, 1.03), dunst), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor *= f.a;
}`;

export class Atmosphere {
  /** env: Kartenwerte (sunDir, fog, fogFar, ...); renderer für die Umgebungskarte; opts.foto, opts.berge: geladene Bilder (ladeHimmel) */
  constructor(scene, renderer, env, opts = {}) {
    this.scene = scene; this.env = env;
    const sunDir = this.sunDir = new THREE.Vector3(...env.sunDir).normalize();
    // env.sonne: gewünschte Sonnenhöhe in Grad. Tiefer als auf dem Himmelsfoto: lange Schatten, warmes Streiflicht
    let hub = 0; if (!env.night && env.sonne) { const a = Math.atan2(sunDir.z, sunDir.x), e0 = Math.asin(sunDir.y) / (Math.PI / 2), e1 = env.sonne / 90, c = Math.cos(e1 * Math.PI / 2); hub = (e0 - e1) / (e1 * (1 - e0)); sunDir.set(c * Math.cos(a), Math.sin(e1 * Math.PI / 2), c * Math.sin(a)); }
    const el = sunDir.y;
    // Sonnenfarbe nach Sonnenstand (tief = wärmer), Stärke: Verhältnis Sonne zu Himmel wie an einem klaren Tag
    const sunCol = this.sunCol = env.night ? new THREE.Color(env.moonCol ?? 0x9db4ff).multiplyScalar(env.sunI2 ?? 0.5)   // Nacht: kühles, schwaches Mondlicht
      : new THREE.Color().setRGB(1.0, 0.94 - (1 - el) * 0.16, 0.86 - (1 - el) * 0.34).multiplyScalar(env.sunI2 ?? 4.6);
    this.night = !!env.night;
    const fogCol = this.fogCol = new THREE.Color(env.fog).multiplyScalar(env.hazeI ?? 0.86);
    const photo = env.night ? null : opts.foto || null, gain = env.skyGain ?? 1.4;
    if (photo) fogCol.copy(photo.userData.hz).multiplyScalar(gain * 0.84);
    const zen = this.zenith = env.night ? new THREE.Color(env.zenith ?? 0x03060d) : new THREE.Color().setRGB(0.06, 0.21, 0.66).multiplyScalar(env.zenithI ?? 1.25);
    // Boden im Umgebungslicht: von Sonne und Himmel beschienene Erde wirft Licht zurück (hellt Schattenseiten und Unterseiten auf)
    const ground = new THREE.Color(env.hemiGround).multiplyScalar(1.15); { const l = ground.r * 0.3 + ground.g * 0.59 + ground.b * 0.11; ground.lerp(new THREE.Color(l, l, l), 0.62); }   // Rücklicht ist blasser als der Boden selbst (sonst werden Zimmerdecken grün oder orange)
    // Dunst: am Tag nach der Sichtweite der Karte (env.sicht: Weg in m, nach dem knapp zwei Drittel des Bildes Luftlicht sind), nachts eine Wand aus Dunkelheit bei fogFar
    this.k = env.night ? 1.5 / env.fogFar : -1 / (env.sicht ?? 4200);
    scene.fog = new THREE.Fog(0x000000, this.k, packSun(sunDir));
    scene.fog.color.copy(fogCol);
    scene.background = null;
    const U = this.uniforms = {
      uSun: { value: sunDir }, uSunCol: { value: sunCol }, uFog: { value: fogCol }, uZenith: { value: zen }, uGround: { value: ground },
      uTime: { value: 0 }, uDisc: { value: 1 }, uCover: { value: 0.70 - (env.clouds ?? 0.4) * 0.34 }, uCirrus: { value: env.cirrus ?? 0.7 },
      uWind: { value: new THREE.Vector2(0.004, 0.0025) },
    };
    if (photo) Object.assign(U, { uPhoto: { value: photo }, uGain: { value: gain * 1.3 }, uSpread: { value: (env.skySpread ?? 1.6) * 2.4 }, uRot: { value: photo.userData.u - Math.atan2(sunDir.z, sunDir.x) / (Math.PI * 2) }, uHub: { value: hub } });
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: U, defines: photo ? { PHOTO: 1 } : env.night ? { NIGHT: 1 } : {}, vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 48, 24), this.skyMat);
    this.sky.renderOrder = 9;   // zuletzt: nur noch dort rechnen, wo wirklich Himmel zu sehen ist
     this.sky.frustumCulled = false; this.sky.userData.noAO = true; scene.add(this.sky);
    // Umgebungslicht aus dem Himmel (ohne Sonnenscheibe – die Sonne ist ein eigenes Licht)
    if (renderer) {
      const pm = new THREE.PMREMGenerator(renderer), s2 = new THREE.Scene();
      const m2 = this.skyMat.clone(); m2.uniforms = { ...U, uDisc: { value: 0 }, ...(photo ? { uGain: { value: gain }, uSpread: { value: env.skySpread ?? 1.6 } } : {}) };   // Das Himmelsfoto hat weniger Helligkeitsumfang als der echte Himmel: Zu sehen ist er heller (Verhältnis zum besonnten Boden wie im Freien gemessen), das Umgebungslicht ist schon darauf abgestimmt
      if (!env.night) m2.fragmentShader = m2.fragmentShader.replace(/\}\s*$/, ' gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722))), gl_FragColor.rgb, 0.62); }');   // Weißabgleich: Schatten sind auf Fotos nur leicht bläulich
      s2.add(new THREE.Mesh(this.sky.geometry, m2));
      this.envMap = pm.fromScene(s2, 0, 1, 3000).texture; pm.dispose(); m2.dispose();
      scene.environment = this.envMap; scene.environmentIntensity = env.envI ?? 1.0;
    }
    // Sonne
    const sun = this.sun = new THREE.DirectionalLight(sunCol, 1);
    sun.userData.dir = sunDir;
    sun.castShadow = true; sun.shadow.camera.near = 1; sun.shadow.camera.far = 600;
    sun.shadow.bias = -0.00005; sun.shadow.normalBias = 0.04;   // der Versatz gilt je Einheit der 600 m tiefen Schattenkamera: 0,0004 waren 24 cm, die Schatten lösten sich vom Boden
    scene.add(sun); scene.add(sun.target);
    if (opts.berge) this._mountains(env, opts.bergY ?? 6, ...opts.berge);
    this._plain(env, opts.plainY ?? -2, opts.plainColor);
  }

  /** Fernes Gebirge: Rundbild auf einem Zylinder; die Sonnenseite des Bildes wird zur Sonne der Karte gedreht. y0 = Höhe des Horizonts */
  _mountains(env, y0, farbe, licht) {
    const R = 1140, SEG = 96, H = env.mountainH ?? 1, U = this.uniforms, pos = [], uv = [], idx = [], grad = [-14, -1.5, 0, 3, 6, 9, 12, 15, 18.5], n = grad.length;
    for (let i = 0; i <= SEG; i++) for (const e of grad) { const a = i / SEG * Math.PI * 2; pos.push(Math.cos(a) * R, y0 + Math.tan(e * Math.PI / 180) * R * (e > 0 ? H : 1), Math.sin(a) * R); uv.push(i / SEG, (e + 1.5) / 20); }
    for (let i = 0; i < SEG; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + n; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uSun: U.uSun, uSunCol: U.uSunCol, uFog: U.uFog, uZenith: U.uZenith, uFarbe: { value: farbe }, uLicht: { value: licht }, uDreh: { value: Math.atan2(this.sunDir.z, this.sunDir.x) / (Math.PI * 2) }, uWeit: { value: env.bergSicht ?? (env.sicht ?? 4200) * 1.5 }, uSchnee: { value: env.snow ?? 1 } },
      vertexShader: BERG_VERT, fragmentShader: BERG_FRAG, side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    m.renderOrder = -5; m.frustumCulled = false; m.userData.noAO = true; m.name = 'berge';   // vor allen anderen durchscheinenden Dingen, aber nach dem Himmel
    this.mountains = m; this.scene.add(m);
  }

  /** Ebene bis zum Horizont (Land hinter dem Kartenrand), verschwindet im Dunst */
  _plain(env, y, color) {
    const g = new THREE.RingGeometry(40, 1300, 64, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: color ?? env.hemiGround, roughness: 1 }));
    m.position.y = y; m.receiveShadow = false; m.frustumCulled = false; m.name = 'plain'; m.userData.noAO = true;
    this.plain = m; this.scene.add(m);
  }

  update(camPos, time, wind) {
    this.sky.position.copy(camPos);
    if (this.mountains) this.mountains.position.set(camPos.x, 0, camPos.z);
    if (this.plain) { this.plain.position.x = camPos.x; this.plain.position.z = camPos.z; }
    this.uniforms.uTime.value = time;
    if (wind) this.uniforms.uWind.value.set(wind.x * 0.0012 + 0.002, wind.z * 0.0012 + 0.001);
  }
}
