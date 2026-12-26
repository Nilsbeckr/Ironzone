import * as THREE from 'three';
import { G } from '../core/context.js';

// Feuer, Explosion und Staub als Bildfolgen aus einer echten Strömungssimulation (tools/blender/feuer.py, feuerpack.py).
// Jeder Atlas hat 8×8 Bilder: R = Licht von oben, G = Licht von links, B = Glut (Wurzel), A = Deckung. Ein Körper ist EIN Bild statt Dutzender weicher Kleckse:
// er wallt, reißt auf und verrußt wirklich, wird von der Sonne beleuchtet und kostet weniger Füllrate als vorher.
const BILDER = {};
/** einmal je Programmstart laden (main.js wartet beim Kartenaufbau darauf, damit das erste Feuer nicht stockt) */
const lade = (n) => BILDER[n] || (BILDER[n] = new Promise((ok) => { const t = new THREE.TextureLoader().load(new URL(`../../assets/feuer/${n}.webp`, import.meta.url).href, () => ok(t), undefined, () => { console.warn('Bildfolge fehlt:', n); ok(t); }); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter; BILDER['_' + n] = t; }));
export const ladeFeuer = () => Promise.all(['ball', 'flamme', 'staub', 'luft'].map(lade));

const VERT = `
attribute vec3 iPos; attribute vec4 iForm, iBild; attribute vec3 iTon;
varying vec2 vUv; varying vec4 vBild; varying vec3 vTon; varying float vTiefe;
uniform float uAuf;
void main() {
  vBild = iBild; vTon = iTon; vUv = vec2(iBild.w < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
  vec3 c = (viewMatrix * vec4(iPos, 1.0)).xyz, oben = normalize(mix(vec3(0.0, 1.0, 0.0), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, uAuf)), rechts = normalize(cross(oben, normalize(-c)));
  float s = sin(iForm.z), k = cos(iForm.z); vec2 p = vec2(position.x, position.y + iForm.w); p = vec2(p.x * k - p.y * s, p.x * s + p.y * k);
  vec3 v = c + rechts * p.x * iForm.x + oben * p.y * iForm.y; v += normalize(-c) * min(iForm.x * 0.22, length(c) * 0.4);   // etwas zur Kamera: schneidet Boden und Wände nicht als harte Linie
  vTiefe = -c.z; gl_Position = projectionMatrix * vec4(v, 1.0);
}`;
const FRAG = `
uniform sampler2D map; uniform vec3 fogCol, uSonneV, uSonne, uHimmel; uniform float fogNear, uGlut, uLauf, uRiss, uRuss;
varying vec2 vUv; varying vec4 vBild; varying vec3 vTon; varying float vTiefe;
float zz(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float rau(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(zz(i), zz(i + vec2(1.0, 0.0)), f.x), mix(zz(i + vec2(0.0, 1.0)), zz(i + vec2(1.0, 1.0)), f.x), f.y); }
vec4 bild(float f) { float s = mod(f, 8.0), z = floor(f / 8.0); vec2 u = clamp(vUv, 0.004, 0.996); return texture2D(map, vec2((s + u.x) / 8.0, 1.0 - (z + 1.0 - u.y) / 8.0)); }
void main() {
  float f = vBild.x, f0 = floor(f), f1 = uLauf > 0.5 ? mod(f0 + 1.0, 64.0) : min(63.0, f0 + 1.0); vec4 a0 = bild(f0), a1 = bild(f1); float u = f - f0;
  float A = mix(a0.a, a1.a, u); if (A < 0.004) discard; vec3 t = min(vec3(1.0), mix(a0.rgb * a0.a, a1.rgb * a1.a, u) / A); float fuss = 1.0; if (uLauf > 0.5) fuss = smoothstep(0.035, 0.17, vUv.y - 0.25 * pow(abs(vUv.x - 0.5) * 2.0, 2.0) * (1.0 - vUv.y));   // Fuß der Flamme läuft aus, statt auf einer Scheibe zu stehen
  A *= fuss;
  if (uRiss > 0.0) {   // Ränder reißen in feine Fetzen auf (die Simulation ist gröber als echter Staub); mit dem Alter immer stärker
    vec2 q = vUv * vec2(vBild.w < 0.0 ? -1.0 : 1.0, 1.0) + vBild.w * 3.1; float n = rau(q * 11.0 + vec2(0.0, -f * 0.03)) * 0.5 + rau(q * 27.0 + vec2(f * 0.04, -f * 0.05)) * 0.32 + rau(q * 61.0) * 0.18, e = uRiss * (0.45 + 0.55 * f / 63.0);
    A = smoothstep(n * e, n * e + 0.62, A) * (1.0 - 0.25 * e * n); t.rg *= 1.0 - 0.38 * e * (n - 0.35); }
  if (A * vBild.z < 0.004) discard;
  // Rauch: Himmelslicht von oben, Sonne je nach Richtung; Gegenlicht hellt dünne Ränder auf
  vec3 S = uSonneV; float hinten = max(0.0, -S.z), sonne = max(0.0, S.y) * t.r + abs(S.x) * t.g + max(0.0, S.z) * (0.35 + 0.65 * max(t.r, t.g)) + pow(hinten, 3.0) * (1.0 - A) * 0.8;
  vec3 c = vTon * (uHimmel * (0.28 + 0.62 * t.r) + uSonne * sonne);
  // Glut: dunkelrot über orange nach gelbweiß, wie ein glühender Körper
  float h = t.b * t.b * vBild.y * mix(1.0, 0.30 + 0.95 * t.r, 1.0 - uLauf) * (1.0 - 0.22 * smoothstep(0.55, 1.0, t.g)), q = clamp(h, 0.0, 1.0); vec3 feuer = mix(vec3(0.85, 0.10, 0.012), mix(vec3(1.0, 0.24, 0.018), vec3(1.0, 0.50, 0.10), smoothstep(0.35, 1.0, q)), smoothstep(0.02, 0.36, q)) * (0.20 * smoothstep(0.004, 0.10, h) + 0.42 * smoothstep(0.08, 0.5, h) + 0.75 * h * h) * uGlut * fuss * smoothstep(0.0, 0.25, A);
  if (uLauf < 0.5 && vBild.y > 0.01) A *= mix(smoothstep(0.02, 0.30, h), 1.0, smoothstep(uRuss, uRuss * 2.25, f));
  float a = A * vBild.z * smoothstep(0.25, 1.6, vTiefe), fk = abs(fogNear) * vTiefe, n = 1.0 - exp(fogNear > 0.0 ? -fk * fk : -fk);
  gl_FragColor = vec4(mix(c, fogCol, n) * a + feuer * vBild.z * (1.0 - n * 0.7) * smoothstep(0.25, 1.6, vTiefe), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Bildfolge {
  constructor(scene, name, cap, { auf = 0.6, glut = 1, lauf = false, ordnung = 2, riss = 0, russ = 12 } = {}) {
    this.cap = cap; this.list = []; this.lauf = lauf; const g = this.geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; this.aP = A('iPos', 3); this.aF = A('iForm', 4); this.aB = A('iBild', 4); this.aT = A('iTon', 3); g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ uniforms: { map: { value: (lade(name), BILDER['_' + name]) }, fogCol: { value: new THREE.Color() }, fogNear: { value: 0 }, uSonneV: { value: new THREE.Vector3(0, 1, 0) }, uSonne: { value: new THREE.Color(1, 1, 1) }, uHimmel: { value: new THREE.Color(0.5, 0.55, 0.62) }, uGlut: { value: glut }, uLauf: { value: lauf ? 1 : 0 }, uRiss: { value: riss }, uRuss: { value: russ },   /* ab diesem Bild ist auch Rauch ohne Glut zu sehen */
       uAuf: { value: auf } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = ordnung; this.mesh.userData.noAO = true; scene.add(this.mesh);
  }
  clear() { this.list.length = 0; this.geo.instanceCount = 0; }
  /** p: {x,y,z, b,h (m), w=Wachstum, vx,vy,vz, drag, auf=Auftrieb, warte, dauer, von,bis (Bild), rot, spin, ton, glut, deckung, aus=Anteil zum Ausblenden, unten=true: Bildunterkante auf y}
   *  Schleifen (Flammen): bps = Bilder je Sekunde; dauer kann vom Besitzer laufend verändert werden (tot = true beendet) */
  spawn(p) {
    if (this.list.length >= this.cap) { let w = this.list.findIndex((q) => q.glut === 0); if (w < 0) w = this.list.findIndex((q) => q.dauer < 1e8); this.list.splice(w < 0 ? 0 : w, 1); }   // voll: zuerst Rauch opfern, nie den Feuerball
    p.t = -(p.warte || 0); p.h = p.h ?? p.b; p.vx = p.vx || 0; p.vy = p.vy || 0; p.vz = p.vz || 0; p.drag = p.drag ?? 1; p.rot = p.rot || 0; p.spin = p.spin || 0; p.von = p.von ?? 0; p.bis = p.bis ?? 63; p.glut = p.glut ?? 1; p.deckung = p.deckung ?? 1; p.w = p.w || 0; p.aus = p.aus ?? 0.35;
    if (p.seite === undefined) { let s = Math.random() < 0.5 ? 1 : -1; if (!this.lauf && G.atmo && G.camera) { _s.copy(G.atmo.sunDir).transformDirection(G.camera.matrixWorldInverse); if (Math.abs(_s.x) > 0.15) s = _s.x < 0 ? 1 : -1; } p.seite = s; }   // Licht steckt im Bild „von links“: steht die Sonne rechts, wird gespiegelt
    this.list.push(p); return p;
  }
  update(dt) {
    const L = this.list, U = this.mat.uniforms, cam = G.camera; if (!L.length) { this.geo.instanceCount = 0; return; }
    if (G.scene && G.scene.fog) { U.fogCol.value.copy(G.scene.fog.color); U.fogNear.value = G.scene.fog.near; }
    if (G.atmo && cam) { U.uSonneV.value.copy(G.atmo.sunDir).transformDirection(cam.matrixWorldInverse); const c = G.atmo.sunCol; if (c) { const m = Math.max(c.r, c.g, c.b) || 1, k = G.night ? 0.02 : 0.95; U.uSonne.value.setRGB(c.r / m * k, c.g / m * k, c.b / m * k); } const n = G.night ? 0.035 : 1; U.uHimmel.value.setRGB(0.42 * n, 0.47 * n, 0.55 * n); }
    for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.t += dt; if (p.tot || p.t >= p.dauer) { L.splice(i, 1); continue; } if (p.t < 0) continue; const d = Math.max(0, 1 - p.drag * dt); if (this.lauf) { if (cam) p._d = (p.x - cam.position.x) ** 2 + (p.y - cam.position.y) ** 2 + (p.z - cam.position.z) ** 2; continue; }   /* Flammen brennen an ihrem Ort, der Wind trägt nur Wolken fort */ p.vx = p.vx * d + G.wind.x * 0.05 * dt; p.vz = p.vz * d + G.wind.z * 0.05 * dt; p.vy = p.vy * d + (p.auf || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt; if (cam) p._d = (p.x - cam.position.x) ** 2 + (p.y - cam.position.y) ** 2 + (p.z - cam.position.z) ** 2; }
    L.sort((a, b) => b._d - a._d); const P = this.aP.array, F = this.aF.array, B = this.aB.array, T = this.aT.array; let n = 0;
    for (const p of L) { if (p.t < 0) continue; const u = this.lauf ? 0 : p.t / p.dauer, g = 1 + p.w * Math.sqrt(u), o = n * 4, a = p.deckung * (this.lauf ? 1 : Math.min(1, (1 - u) / p.aus)) * (p.ein ? Math.min(1, p.t / p.ein) : 1);
      P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z; F[o] = p.b * g; F[o + 1] = p.h * g; F[o + 2] = p.rot; F[o + 3] = p.unten ? 0.5 : 0; B[o] = this.lauf ? (p.von + p.t * p.bps) % 64 : p.von + (p.bis - p.von) * (p.kurve ? u ** p.kurve : u); B[o + 1] = this.lauf ? p.glut : p.glut * Math.exp(-((p.t / (p.kuehl ?? p.dauer * 0.42)) ** 1.6)); B[o + 2] = a; B[o + 3] = p.seite; T[n * 3] = p.ton ? p.ton[0] : 0.1; T[n * 3 + 1] = p.ton ? p.ton[1] : 0.095; T[n * 3 + 2] = p.ton ? p.ton[2] : 0.09; n++; }
    this.geo.instanceCount = n; for (const [q, k] of [[this.aP, 3], [this.aF, 4], [this.aB, 4], [this.aT, 3]]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * k); q.needsUpdate = true; }
  }
}
const _s = new THREE.Vector3(), z = (a, b) => a + Math.random() * (b - a);

/** Alle Brände und Explosionen des Spiels (G.effects.brand) */
export class Brand {
  constructor(scene) { this.staub = new Bildfolge(scene, 'staub', 90, { auf: 0.7, ordnung: 2, riss: 0.85 }); this.ball = new Bildfolge(scene, 'ball', 240, { auf: 0.5, glut: 0.68, ordnung: 3, riss: 0.3 }); this.luft = new Bildfolge(scene, 'luft', 40, { auf: 0.35, glut: 0.6, ordnung: 3, riss: 0.55, russ: 2.5 }); this.flamme = new Bildfolge(scene, 'flamme', 90, { auf: 0.92, lauf: true, ordnung: 4 }); }
  clear() { this.staub.clear(); this.ball.clear(); this.luft.clear(); this.flamme.clear(); }
  update(dt) { this.staub.update(dt); this.ball.update(dt); this.luft.update(dt); this.flamme.update(dt); }
  /** Handgranate, Gefechtskopf: harter Blitz, kurzer Feuerball, darüber steile Garben aus Erde und Staub, die als Wolke stehen bleiben */
  detonation(x, y, z_, p, boden, feuer = 1) {
    const e = [boden.r * 0.62, boden.g * 0.6, boden.b * 0.58], d = [boden.r * 0.42 + 0.05, boden.g * 0.42 + 0.05, boden.b * 0.42 + 0.05];
    this.ball.spawn({ x, y: y - 1.0 * p, z: z_, b: 3.6 * p * feuer, unten: true, dauer: 1.0, kurve: 0.75, ton: d, glut: 1.5, aus: 0.6, w: 0.25 });
    this.staub.spawn({ x, y: y - 0.25, z: z_, b: 6.4 * p, h: 6.8 * p, unten: true, dauer: 3.4, kurve: 0.62, ton: e, aus: 0.6, w: 0.12 }); this.staub.spawn({ x: x + z(-0.4, 0.4), y: y - 0.2, z: z_ + z(-0.4, 0.4), b: 4.6 * p, h: 4.4 * p, unten: true, dauer: 4.6, kurve: 0.6, ton: d, aus: 0.7, w: 0.3, warte: 0.03 });
    for (let i = 0; i < 3; i++) this.wolke(x + z(-0.8, 0.8) * p, y + z(0.6, 1.6) * p, z_ + z(-0.8, 0.8) * p, z(1.6, 2.4) * p, z(4, 6.5), i ? e : d, 0.5, 0.35);
  }
  /** Zündung im Freien (über dem Boden): kein Erdauswurf, sondern ein nach allen Seiten aufgerissener grauschwarzer Rauchballen, der im Wind steht und zerfasert.
   *  wand = {nx,nz,ton}: an einer Mauer gezündet, Rauch und Mauerstaub werden von ihr weggedrückt */
  luftdetonation(x, y, z_, p, wand = null) {
    const r = [0.085, 0.08, 0.076], h = [0.17, 0.165, 0.16], nx = wand ? wand.nx : 0, nz = wand ? wand.nz : 0, q = wand ? 0.8 * p : 0; x += nx * q; z_ += nz * q;
    this.luft.spawn({ x, y, z: z_, b: 6.2 * p, dauer: 6.5, kurve: 0.42, ton: r, glut: 1.7, kuehl: 0.12, aus: 0.8, w: 0.3, rot: z(-0.6, 0.6), vx: nx * 2, vz: nz * 2, drag: 1.5, auf: 0.03, spin: z(-0.02, 0.02) });
    this.luft.spawn({ x: x + z(-0.3, 0.3) * p, y: y + z(-0.2, 0.3) * p, z: z_ + z(-0.3, 0.3) * p, b: 4.6 * p, dauer: 8, kurve: 0.4, ton: h, glut: 0.8, kuehl: 0.12, deckung: 0.7, aus: 0.85, w: 0.7, rot: z(2.6, 3.6), vx: nx * 3, vz: nz * 3, drag: 1.5, auf: 0.02 });
    if (wand) for (let i = 0; i < 3; i++) this.wolke(x, y + z(-0.6, 0.3) * p, z_, z(1.8, 2.6) * p, z(3.5, 5.5), wand.ton, 0.5, -0.25).vx = nx * z(1, 3);
  }
  /** Feuerball (Gasflasche, Fass, Tank): größe = Bildkante in m */
  feuerball(x, y, z_, g, dauer, o = {}) { return this.ball.spawn({ x, y: y - g * 0.2, z: z_, b: g, unten: true, dauer, kurve: 0.8, ton: [0.075, 0.07, 0.066], glut: 1.35, aus: 0.45, w: 0.2, rot: z(-0.1, 0.1), ...o }); }
  /** Rauchwolke ohne Glut (späte Bilder des Feuerballs) */
  wolke(x, y, z_, g, dauer, ton = [0.07, 0.066, 0.062], deckung = 0.8, steig = 0.8, warte = 0) { return this.ball.spawn({ x, y, z: z_, b: g, dauer, von: z(38, 46), bis: 63, glut: 0, ton, deckung, aus: 0.75, ein: 0.5, w: 1.1, vy: steig, drag: 0.15, rot: z(-0.5, 0.5), spin: z(-0.08, 0.08), warte }); }
  /** brennt, bis der Besitzer dauer/tot setzt; liefert den Eintrag */
  feuer(x, y, z_, b, h = b * 1.05, dauer = 1e9) { return this.flamme.spawn({ x, y: y - 0.04, z: z_, b, h, unten: true, dauer, bps: z(24, 31), von: Math.floor(z(0, 63)), ton: [0.06, 0.055, 0.05], glut: 1.1 }); }
}
