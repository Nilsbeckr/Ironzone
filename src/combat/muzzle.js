import * as THREE from 'three';
import { rand } from '../core/utils.js';

// Mündungsfeuer als kleine Gaswolke, die im Shader Schritt für Schritt durchlaufen wird – von hinten, von der Seite und von vorn stimmig, jeder Schuss anders.
// Aufbau wie bei echten Aufnahmen: weißglühender Kern direkt an der Mündung, dahinter eine dunkle Lücke (Stoßwelle), eine rötliche Scheibe wenige Zentimeter davor und
// dann das eigentliche Feuer: unverbranntes Pulvergas, das sich an der Luft neu entzündet und zerfranst. Ein Feuerdämpfer teilt es in kleine Zungen und lässt oft fast nichts übrig,
// eine Mündungsbremse bläst es zur Seite, kurze Läufe und Flinten zeigen einen großen Ball. Dauer rund 50 ms: hell und klein, dann größer, dunkler und in Fetzen.

let N3 = null;
/** nahtloses 3D-Rauschen (32³, zwei Oktaven) */
function rauschen() {
  if (N3) return N3;
  const n = 32, D = new Uint8Array(n * n * n), lat = (k, seed) => { const a = new Float32Array(k * k * k); let r = seed; for (let i = 0; i < a.length; i++) { r = (r * 16807) % 2147483647; a[i] = r / 2147483647; } return a; };
  const L = [[4, lat(4, 71), 0.6], [8, lat(8, 913), 0.4]], f = (t) => t * t * (3 - 2 * t);
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0;
    for (const [k, A, w] of L) {
      const s = k / n, X = x * s, Y = y * s, Z = z * s, i = X | 0, j = Y | 0, l = Z | 0, a = f(X - i), b = f(Y - j), c = f(Z - l), g = (p, q, r) => A[((r % k) * k + (q % k)) * k + (p % k)], m = (p, q, t) => p + (q - p) * t;
      v += w * m(m(m(g(i, j, l), g(i + 1, j, l), a), m(g(i, j + 1, l), g(i + 1, j + 1, l), a), b), m(m(g(i, j, l + 1), g(i + 1, j, l + 1), a), m(g(i, j + 1, l + 1), g(i + 1, j + 1, l + 1), a), b), c);
    }
    D[(z * n + y) * n + x] = Math.max(0, Math.min(255, (v - 0.5) * 1.7 * 255 + 127));
  }
  N3 = new THREE.Data3DTexture(D, n, n, n); N3.format = THREE.RedFormat; N3.minFilter = N3.magFilter = THREE.LinearFilter; N3.wrapS = N3.wrapT = N3.wrapR = THREE.RepeatWrapping; N3.unpackAlignment = 1; N3.needsUpdate = true;
  return N3;
}

/** Art des Mündungsfeuers je Waffe und Mündungsaufsatz */
export function flashKind(def) {
  if (def.suppressed) return 'sd';
  if (def.launcher) return 'rohr';                                     // Rohrmündung: weicher Feuerstoß, die Hauptflamme geht nach hinten
  if (def.att && def.att.muzzle === 'komp') return 'brake';
  if (def.model === 'ak') return 'schraeg';                            // schräg angeschnittene Bremse: bläst nach rechts oben
  if (def.model === 'amr') return 'brake';                             // Mündungsbremse des schweren Gewehrs
  if (def.model === 'pistol' || def.model === 'revolver') return 'ball';
  if (def.model === 'shotgun' || def.pellets) return 'shotgun';
  if (def.model === 'minigun' || def.model === 'sniper') return 'offen';   // glatte Mündung ohne Feuerdämpfer
  return 'hider';
}

/** feuer: [Mitte, Radius, halbe Länge, Stärke] des großen Feuers, kern: Größe des weißen Kerns, jets: Zungen [Winkel um den Lauf (0 = rechts, 90° = oben), Neigung nach vorn, Länge, Breite],
 *  streu: wie stark die Stärke von Schuss zu Schuss schwankt */
const r3 = Math.PI / 180, ART = {
  hider: { feuer: [0.44, 0.17, 0.27, 0.72], kern: 0.85, streu: 0.75, jets: [[-18, 38, 0.4, 0.15], [32, 42, 0.5, 0.17], [90, 45, 0.52, 0.17], [148, 42, 0.5, 0.17], [198, 38, 0.4, 0.15]] },
  schraeg: { feuer: [0.4, 0.17, 0.27, 0.95], kern: 1.05, streu: 0.5, jets: [[62, 34, 0.7, 0.24], [18, 50, 0.4, 0.17], [110, 48, 0.42, 0.18]] },
  brake: { feuer: [0.34, 0.12, 0.22, 0.7], kern: 1, streu: 0.35, jets: [[4, 10, 0.8, 0.24], [176, 10, 0.8, 0.24], [22, 22, 0.5, 0.18], [158, 22, 0.5, 0.18]] },
  ball: { feuer: [0.42, 0.25, 0.3, 0.95], kern: 0.9, streu: 0.6, jets: [] },
  offen: { feuer: [0.46, 0.22, 0.36, 1], kern: 1, streu: 0.5, jets: [] },
  rohr: { feuer: [0.34, 0.24, 0.3, 0.7], kern: 0.4, streu: 0.3, jets: [] },
  shotgun: { feuer: [0.6, 0.24, 0.46, 1.1], kern: 1.15, streu: 0.35, jets: [] },
};

// Die Gaswolke wird vor dem eigentlichen Bild in eine kleine Textur gerechnet (sonst kostet sie beim Zielen, wo sie groß im Bild steht, viele Millisekunden) und dann als Fläche eingeblendet.
const LAGE = /* glsl */`uniform vec3 uP, uZ, uR, uU; uniform vec2 uB; uniform float uS; varying vec3 vW; varying vec2 vUv;
vec3 lage() { float hz = uB.y * 0.5 + 0.05; vUv = position.xy + 0.5; return uP + uZ * uS * (hz - 0.1) + (uR * position.x + uU * position.y) * uS * 2.2 * sqrt(uB.x * uB.x * 2.0 + hz * hz); }`;   // Bildfläche in der Mitte der Wolke, zur Kamera gedreht
const VS = LAGE + /* glsl */`void main() { vW = lage(); gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`;
const VS2 = LAGE + /* glsl */`void main() { vW = lage(); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`;
const FS2 = /* glsl */`uniform sampler2D uT; uniform vec3 uP, uX, uY, uZ, uSeed, uCam; uniform float uS, uAge, uFunken; varying vec2 vUv; varying vec3 vW;
void main() {
  vec4 c = texture2D(uT, vUv); vec3 F = vec3(0.0);
  if (uFunken > 0.5) { mat3 B = mat3(uX, uY, uZ); vec3 o = ((uCam - uP) / uS) * B, v = normalize(vW - uCam) * B;
    // glühende Pulverkörner: kurze Striche, die nach vorn wegfliegen
    for (int i = 0; i < 6; i++) { if (float(i) >= uFunken) break; vec3 z = fract(sin(vec3(1.0, 2.0, 3.0) * (float(i) * 7.13 + uSeed.x * 91.7)) * 43758.5453), D = normalize(vec3((z.xy * 2.0 - 1.0) * 0.5, 1.0)), n = cross(v, D); float q = length(n), ab = abs(dot(o, n)) / q, u = dot(cross(v, o), n) / (q * q), sp = (0.1 + uAge * 0.75) * (0.6 + z.z * 0.7), w = max(0.0035, fwidth(ab) * 0.7);
    F += vec3(1.0, 0.5, 0.13) * exp(-ab * ab / (w * w)) * smoothstep(sp - 0.13, sp - 0.02, u) * step(u, sp) * 7.0 * (1.0 - uAge * 0.7); }
  }
  if (max(max(c.r, c.a), F.r) < 0.006) discard; gl_FragColor = vec4(c.rgb + F * (1.0 - c.a), c.a);
}`;
const FS = /* glsl */`precision highp sampler3D; uniform sampler3D uN; uniform vec3 uP, uX, uY, uZ, uSeed, uCam; uniform vec2 uOff, uB; uniform vec4 uF; uniform vec4 uJ[5]; uniform float uJw[5]; uniform float uS, uAge, uKern, uKraft; varying vec3 vW;
vec2 gas(vec3 q) {   // x: Dichte, y: Hitze
  float r = length(q.xy), a = uAge, w = max(q.z, 0.0);
  // Rauschen in Strömungsrichtung gestreckt: vom Lauf weg ziehen sich Schlieren, erst weiter außen verwirbelt das Gas
  float R = length(q + vec3(0.0, 0.0, 0.1)); vec3 D0 = (q + vec3(0.0, 0.0, 0.1)) / max(R, 1e-3), s = D0 * 0.62 + uSeed + vec3(0.0, 0.0, R * 0.55 - a * 0.3), s2 = q * 1.7 + uSeed.zxy - D0 * a * 0.3;
  float n = texture(uN, s).r, m = texture(uN, D0 * 1.7 + uSeed.yzx + vec3(0.0, R * 0.8 - a * 0.4, 0.0)).r, w2 = texture(uN, s2).r, w3 = texture(uN, s2 * 2.6).r;
  float e = mix(n * 0.5 + m * 0.5, w2 * 0.6 + w3 * 0.4, smoothstep(0.25, 0.95, R) * (0.35 + 0.4 * a)) * 2.0 - 1.0, d = 0.0, T = 0.0;
  // Kern: schmaler, weißglühender Kegel; er verlischt als Erstes
  float kr = (0.03 + w * 0.42) * uKern, k = clamp(1.0 - r / kr, 0.0, 1.0) * smoothstep(-0.03, 0.01, q.z) * smoothstep(0.19, 0.05, q.z) * (1.0 - smoothstep(0.15, 0.6, a)); d += k * 5.0; T += k * 1.6;
  // rötliche Scheibe hinter der Stoßwelle
  float sch = clamp(1.0 - r / (0.12 * uKern), 0.0, 1.0) * exp(-pow((q.z - 0.235 - a * 0.05) / 0.022, 2.0)) * (1.0 - a); d += sch * 1.6; T += sch * 0.55;
  // großes Feuer: verwirbelter Ballen, wächst, rückt nach vorn und reißt auf
  vec3 f = (q - vec3(uOff, uF.x + a * 0.16)) / (vec3(uF.y, uF.y, uF.z) * (1.0 + a * 0.55)); float L = length(f), b = 1.0 - L + e * (0.95 + a * 0.5) - 0.12 - a * 0.42;
  b = clamp(b, 0.0, 1.0) * uF.w * smoothstep(0.03, 0.2, q.z); d += b * b * 3.4; T += b * (1.05 - L * 0.3) * (1.0 - a * 0.55);
  // Zungen aus den Schlitzen
  for (int i = 0; i < 5; i++) { if (uJ[i].w <= 0.0) break; vec3 D = uJ[i].xyz; float t = dot(q, D), l = uJ[i].w * (1.0 + a * 0.3), u = clamp(t / l, 0.0, 1.0), rr = length(q - D * t), br = uJw[i] * (0.22 + u * 1.05) * (1.0 + a * 0.4);
    float j = clamp(1.0 - rr / br + e * (0.4 + u * 0.9) - u * u * 0.75 - a * 0.45, 0.0, 1.0) * step(0.0, t) * smoothstep(1.25, 0.8, t / l); d += j * j * 3.6; T += j * (1.25 - u * 0.75) * (1.0 - a * 0.5); }
  return vec2(d, T);
}
void main() {
  vec3 o = (uCam - uP) / uS, v = normalize(vW - uCam); mat3 B = mat3(uX, uY, uZ); o = o * B; v = v * B;
  // Kasten um die Flamme (halbe Breite, Länge): kurze Wege, feine Schritte
  vec3 iv = 1.0 / v, ta = (vec3(-uB.x, -uB.x, -0.1) - o) * iv, tb = (vec3(uB.x, uB.x, uB.y) - o) * iv, tn = min(ta, tb), tf = max(ta, tb);
  float t0 = max(max(tn.x, tn.y), max(tn.z, 0.0)), t1 = min(tf.x, min(tf.y, tf.z));
  const int N = 32; float st = max(t1 - t0, 0.0) / float(N), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + floor(uSeed.xy * 71.0), vec2(0.06711056, 0.00583715)))), t = t0 + st * (0.3 + j * 0.4), A = 0.0; vec3 C = vec3(0.0);
  for (int i = 0; i < N; i++) {
    vec2 g = gas(o + v * t); t += st; if (g.x < 0.004) continue;
    float a = 1.0 - exp(-g.x * st * 9.0), T = clamp(g.y, 0.0, 1.5);
    vec3 e = mix(vec3(0.95, 0.17, 0.012), vec3(1.0, 0.4, 0.05), smoothstep(0.05, 0.4, T)); e = mix(e, vec3(1.0, 0.6, 0.17), smoothstep(0.35, 0.8, T)); e = mix(e, vec3(1.0, 0.86, 0.55), smoothstep(0.8, 1.35, T));
    C += (1.0 - A) * a * e * (0.35 + 7.6 * T * T); A += (1.0 - A) * a;
    if (A > 0.985) break;
  }
  float K = uKraft * mix(1.0, 0.42, uAge); 
  gl_FragColor = vec4(C * K, A * 0.4 * min(1.0, K));
}`;
/** Stärke eines Schusses (0,2…1): Feuerdämpfer lassen oft fast nichts übrig, manche Schüsse zünden kräftig nach */
export function schussKraft(kind) { const A = ART[kind]; if (!A) return 0; const r = Math.random(); return 1 - A.streu * (0.2 + 0.65 * r * r) + rand(-0.06, 0.06); }
const FLAECHE = new THREE.PlaneGeometry(1, 1);

/** Ein Mündungsfeuer; pos/dir im Raum des Elternobjekts, size ≈ Länge der Flamme in m */
export class Flash {
  constructor(parent, px = 128) {
    const J = Array.from({ length: 5 }, () => new THREE.Vector4());
    this.u = { uN: { value: rauschen() }, uP: { value: new THREE.Vector3() }, uX: { value: new THREE.Vector3(1, 0, 0) }, uY: { value: new THREE.Vector3(0, 1, 0) }, uZ: { value: new THREE.Vector3(0, 0, -1) }, uSeed: { value: new THREE.Vector3() }, uOff: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2(1, 1) }, uFunken: { value: 0 },
      uF: { value: new THREE.Vector4() }, uJ: { value: J }, uJw: { value: [0, 0, 0, 0, 0] }, uS: { value: 1 }, uAge: { value: 0 }, uKern: { value: 1 }, uKraft: { value: 1 } };
    Object.assign(this.u, { uCam: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() } });
    this.rt = new THREE.WebGLRenderTarget(px, px, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }); const { uP, uX, uY, uZ, uB, uS, uR, uU, uSeed, uCam, uAge, uFunken } = this.u;
    this.vor = new THREE.Mesh(FLAECHE, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false })); this.vor.frustumCulled = false;
    this.m = new THREE.Mesh(FLAECHE, new THREE.ShaderMaterial({ uniforms: { uT: { value: this.rt.texture }, uP, uX, uY, uZ, uB, uS, uR, uU, uSeed, uCam, uAge, uFunken }, vertexShader: VS2, fragmentShader: FS2, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, toneMapped: false }));
    this.m.visible = false; this.m.renderOrder = 15; this.m.frustumCulled = false; this.m.userData.noAO = true; parent.add(this.m);
    this.t = 0; this.max = 0.05; this.kind = 'hider'; this.p = this.u.uP.value; this.d = this.u.uZ.value; this.kraft = 1;
  }
  fire(pos, dir, kind, size, kraft = schussKraft(kind)) {
    const A = ART[kind], u = this.u; this.kind = kind; if (!A) { this.t = 0; this.m.visible = false; this.kraft = 0; return; }
    const k = this.kraft = kraft;
    this.t = this.max = kind === 'shotgun' ? 0.062 : 0.05; this.p.copy(pos); this.d.copy(dir).normalize();
    u.uS.value = size * (0.85 + k * 0.35); u.uKern.value = A.kern * rand(0.9, 1.15); u.uKraft.value = 0.65 + 0.5 * k; u.uSeed.value.set(Math.random(), Math.random(), Math.random()); u.uOff.value.set(rand(-0.05, 0.05), rand(-0.02, 0.06));
    const F = A.feuer; u.uF.value.set(F[0] * rand(0.88, 1.12), F[1] * rand(0.85, 1.2), F[2] * rand(0.85, 1.2), F[3] * (0.45 + 0.6 * k));
    for (let i = 0; i < 5; i++) { const j = A.jets[i], v = u.uJ.value[i]; if (!j) { v.set(0, 0, 1, 0); continue; } const a = (j[0] + rand(-9, 9)) * r3, n = (j[1] + rand(-6, 6)) * r3; v.set(Math.cos(a) * Math.cos(n), Math.sin(a) * Math.cos(n), Math.sin(n), j[2] * rand(0.55, 1.15) * (0.6 + 0.5 * k)); u.uJw.value[i] = j[3] * rand(0.8, 1.2); }
    // Kasten: Reichweite von Feuer und Zungen einschließlich Wachstum
    let lat = F[1] * 2 + 0.08, len = F[0] * 1.12 + 0.18 + F[2] * 2; for (let i = 0; i < A.jets.length; i++) { const v = u.uJ.value[i], l = v.w * 1.45, w = u.uJw.value[i] * 1.1; lat = Math.max(lat, l * Math.max(Math.abs(v.x), Math.abs(v.y)) + w); len = Math.max(len, l * v.z + w); }
    u.uB.value.set(lat, len); u.uFunken.value = Math.floor(Math.random() * (kind === 'shotgun' ? 7 : 4) * (0.4 + k));
    this.update(0);
  }
  /** Gaswolke für dieses Bild vorab rechnen (vor dem Zeichnen der Szene) */
  male(renderer, cam) {
    cam.updateMatrixWorld(); const u = this.u, e = cam.matrixWorld.elements; u.uCam.value.setFromMatrixPosition(cam.matrixWorld); u.uR.value.set(e[0], e[1], e[2]).normalize(); u.uU.value.set(e[4], e[5], e[6]).normalize();
    renderer.setRenderTarget(this.rt); renderer.render(this.vor, cam);
  }
  update(dt) {
    this.t -= dt; const on = this.t > 0 && this.kind !== 'sd'; this.m.visible = on; if (!on) return;
    const u = this.u, z = this.d, x = u.uX.value, y = u.uY.value; u.uAge.value = 1 - this.t / this.max;
    x.set(-z.z, 0, z.x); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); y.crossVectors(x, z).normalize();   // rechts und oben zur Laufachse
  }
}

/** Mündungsfeuer der Bots in der Welt: kleiner Vorrat an Flash-Gruppen (nur sichtbar, solange sie leuchten) */
export class WorldFlashes {
  constructor(scene, n = 8) { this.pool = Array.from({ length: n }, () => new Flash(scene)); this.i = 0; }
  fire(pos, dir, kind, size, kraft) { const f = this.pool[this.i = (this.i + 1) % this.pool.length]; f.fire(pos, dir, kind, size, kraft); return f; }
  update(dt) { for (const f of this.pool) if (f.t > 0) f.update(dt); }
  clear() { for (const f of this.pool) { f.t = 0; f.update(0); } }
}

/** Vor jedem Bild: alle leuchtenden Mündungsfeuer vorab rechnen */
export function flashVorab(renderer, welt, cam, ego, egoCam) {
  let da = false; const alt = renderer.getRenderTarget(), ac = renderer.autoClear, sm = renderer.shadowMap.needsUpdate, au = renderer.shadowMap.autoUpdate; renderer.autoClear = false; renderer.shadowMap.needsUpdate = renderer.shadowMap.autoUpdate = false;
  if (welt) for (const f of welt.pool) if (f.m.visible) { f.male(renderer, cam); da = true; }
  if (ego && ego.m.visible) { ego.male(renderer, egoCam); da = true; }
  if (da) renderer.setRenderTarget(alt); renderer.autoClear = ac; renderer.shadowMap.needsUpdate = sm; renderer.shadowMap.autoUpdate = au;
}
