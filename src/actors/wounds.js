import * as THREE from 'three';

// Wunden: (1) Wundballistik – wie viel Energie ein Geschoss im Gewebe abgibt, Größe von Ein- und Austritt, Zerstörungsgrad am Kopf.
// (2) Darstellung – jede Baugruppe (Rumpf, Kopf, Oberarm …) trägt bis zu sechs Wunden, die im Shader auf Stoff, Haut und Ausrüstung
//     gezeichnet werden: Loch mit ausgefranstem Rand, sich ausbreitender Blutfleck, nach unten laufende Rinnsale. Große Austritte sind
//     echte Öffnungen (Pixel ausgeschnitten) mit einer Wundhöhle dahinter. Die Wunden folgen der Baugruppe, auch im Ragdoll.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const PATH = { head: 0.16, torso: 0.24, arm: 0.09, leg: 0.14 };   // Weg durch das Gewebe (m)

/** Energieabgabe und Wundmaße. Werte je Munition: jl/jh = J pro cm Gewebe langsam/schnell (Wundprofile nach Fackler),
 *  vt = Geschwindigkeit, ab der das Geschoss früh kippt bzw. zerlegt. level (Kopf): 1 Durchschuss, 2 Knochenbruch, 3 Schädel aufgerissen, 4 zerstört */
export function woundProfile(ammo, E, v, zone) {
  const path = PATH[zone] || 0.24, f = Math.max(0, Math.min(1, (v - (ammo.vt || 0) + 60) / 120));
  const jcm = (ammo.jl ?? 14) + ((ammo.jh ?? ammo.jl ?? 14) - (ammo.jl ?? 14)) * f;
  const want = jcm * path * 100, dep = Math.min(E, want), rest = E - dep, through = rest > 35;
  const dia = (ammo.dia || 8) / 1000, soft = ammo.pistol || ammo.sphere ? 0.36 : 1;
  const exit = through ? dia + soft * Math.sqrt(dep) * 0.00105 * (zone === 'arm' ? 1.15 : 1) : 0;
  // Darstellung nach Kaliber: Einschuss mit Schürfsaum (etwas größer als das Geschoss, langsame Pistolengeschosse stanzen breiter),
  // Blutfleck und Rinnsale wachsen mit Geschossdurchmesser und abgegebener Energie (9 mm: kleiner Fleck; 7,62 mm: deutlich; 12,7 mm: groß)
  const vIn = Math.max(0.003, dia * (soft < 1 ? 0.7 : 0.62)), vSoak = 0.026 + 3.8 * dia + 0.026 * Math.min(2.6, Math.sqrt(dep / 500)), vRun = 0.1 + 0.06 * Math.min(3, dep / 700);
  return { dep, rest, through, jcm, dia, rIn: dia * 0.5, rOut: exit * 0.5, vIn, vSoak, vRun, level: zone === 'head' ? headLevel(dep) : 0, rifle: !(ammo.pistol || ammo.sphere || ammo.frag), p: ammo.mass * v, E, zone };
}
export const headLevel = (dep) => (dep < 230 ? 1 : dep < 620 ? 2 : dep < 2200 ? 3 : 4);

// ---------------------------------------------------------------- Shader
const MAXW = 8;
const mkU = () => ({
  wN: { value: 0 }, wInv: { value: new THREE.Matrix4() },
  wPos: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) },    // xyz im Baugruppen-System, w = Lochradius
  wDat: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) },    // Fleckradius, Öffnung (0/1), Zufall, Rinnsallänge
  wDir: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) },    // Richtung "unten" beim Treffer, w = Gewebering (Faktor)
});
const ZERO = mkU();
const PARS = `
uniform int wN; uniform vec4 wPos[${MAXW}]; uniform vec4 wDat[${MAXW}]; uniform vec4 wDir[${MAXW}]; varying vec3 vWP;
float wH(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float wNz(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wH(i), wH(i + vec3(1,0,0)), f.x), mix(wH(i + vec3(0,1,0)), wH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wH(i + vec3(0,0,1)), wH(i + vec3(1,0,1)), f.x), mix(wH(i + vec3(0,1,1)), wH(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
const BODY = `
// wAbs: wie stark der Untergrund Blut aufsaugt (Uniformstoff 1, Helmbezug 0,6, Nylon-Ausrüstung 0,3, Haut 0,15); wGear: Ausrüstung (kein Fleisch im Loch)
float wBlood = 0.0, wFlesh = 0.0, wHole = 0.0, wEdge = 0.0, wFray = 0.0;
for (int i = 0; i < ${MAXW}; i++) { if (i >= wN) break;
  vec3 d = vWP - wPos[i].xyz; float dist = length(d), seed = wDat[i].z, r = wPos[i].w;
  float R = wDat[i].x * (0.3 + 0.7 * wAbs), runL = wDat[i].w * (1.7 - 0.7 * wAbs);
  bool isOpen = mod(wDat[i].y, 2.0) > 0.5 && wGear < 0.5, isExit = wDat[i].y > 1.5;   // in Ausrüstung nur ein dunkles Loch, kein Durchblick
  if (dist > R * 2.6 + runL + r * 3.0 + 0.02) continue;
  vec3 dn = wDir[i].xyz; float al = dot(d, dn); vec3 lat = d - dn * al; float ll = length(lat);
  float n1 = wNz(vWP * 42.0 + seed) * 0.6 + wNz(vWP * 120.0 + seed) * 0.4, n2 = wNz(vWP * 260.0 + seed * 2.0);
  // in den Stoff gezogener Fleck: nach unten gestreckt, ausgefranster Rand, am Saugrand etwas dunkler (das Blut sammelt sich an der Front)
  float ell = length(vec2(ll, al > 0.0 ? al * 0.62 : al * 1.15)) + (n1 - 0.5) * R * 0.9;
  float soak = smoothstep(R, R * 0.62, ell);
  wEdge = max(wEdge, soak * smoothstep(R * 0.45, R * 0.85, ell));
  // Rinnsale: auf Haut und glatter Ausrüstung länger, auf saugendem Stoff kurz
  float lane = wNz(lat * 95.0 + seed * 3.1) * 0.75 + wNz(lat * 260.0 + seed) * 0.25;
  float run = al > 0.0 ? smoothstep(0.56, 0.64, lane) * step(al, runL * (0.25 + lane)) * smoothstep(R * 0.75 + 0.012, R * 0.25, ll) : 0.0;
  // feine Spritzer nur um den Ausschuss (Austrittsseite), nicht am Einschuss
  float dots = isExit ? smoothstep(0.82, 0.88, wNz(vWP * 170.0 + seed * 5.0)) * smoothstep(R * 2.2 + 0.02, R * 0.6, dist) * 0.85 : 0.0;
  wBlood = max(wBlood, max(soak, max(run, dots)));
  if (r > 0.0) {
    float rr = r * (0.72 + 0.62 * n2 + (isOpen ? 0.35 * (n1 - 0.4) : 0.0));
    wHole = max(wHole, smoothstep(rr, rr * 0.8, dist) * (isOpen ? 2.0 : 1.0));
    wFlesh = max(wFlesh, smoothstep(rr * wDir[i].w, rr * (wDir[i].w * 0.55 + 0.45), dist) * (1.0 - wGear) * (1.0 - 0.85 * step(0.9, wAbs)));   // Schürfsaum nur auf Haut; im Stoff kein roter Ring
    wFray = max(wFray, max(wGear, step(0.9, wAbs) * 0.8) * smoothstep(rr * 1.45, rr * 1.05, dist) * smoothstep(rr * 0.8, rr * 1.0, dist) * step(0.45, n2));   // ausgefranste Fasern (Ausrüstung und Uniformstoff)
  }
}
if (wHole > 1.2) discard;
// Blut dunkelt den Untergrund ab (auf dunklem Stoff fast schwarz-braun, auf hellem dunkelrot); frisch etwas röter, auf Haut am rötesten
vec3 wTint = mix(vec3(0.21, 0.035, 0.03), vec3(0.36, 0.045, 0.035), 1.0 - wAbs);
vec3 wDark = diffuseColor.rgb * wTint + vec3(0.012, 0.001, 0.001) * (1.0 - wAbs * 0.6);
diffuseColor.rgb = mix(diffuseColor.rgb, wDark * (1.0 - 0.25 * wEdge), min(1.0, wBlood * 0.95));
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.15 + 0.012, wFray * (1.0 - wBlood * 0.7));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.008, 0.006) * (0.55 + 0.9 * wNz(vWP * 420.0)), wFlesh * 0.85);   // Gewebe im Lochrand: dunkel, nicht leuchtend rot
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.001, 0.001), min(wHole, 1.0));
`;
/** Material um die Wunddarstellung erweitern (U = eigene Wunddaten; ohne: keine Wunden). kind = Untergrund: cloth, helm, gear, skin.
 *  Alle so erweiterten Materialien teilen sich ein Programm. */
const KIND = { cloth: [1, 0], helm: [0.6, 1], gear: [0.3, 1], skin: [0.15, 0] };
export function woundify(mat, U = ZERO, kind = null) {
  mat._w = U;
  if (kind) mat.userData.wk = kind;
  const [abs, gear] = KIND[mat.userData.wk] || KIND.cloth;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat._w); sh.uniforms.wAbs = { value: abs }; sh.uniforms.wGear = { value: gear };
    sh.vertexShader = 'uniform mat4 wInv; varying vec3 vWP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWP = (wInv * modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform float wAbs; uniform float wGear;\n' + PARS + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + BODY)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, mix(0.42, 0.26, 1.0 - wAbs), max(wBlood * 0.85, wFlesh));');   // nasses Blut glänzt, auf Nylon und Haut stärker
  };
  mat.customProgramCacheKey = () => 'wound2';
  return mat;
}

// ---------------------------------------------------------------- Geometrie: Wundhöhle, aufgerissener Rand, Stumpf
const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
function vcol(g, fn) { const p = g.attributes.position, c = new Float32Array(p.count * 3), v = V(); for (let i = 0; i < p.count; i++) { const k = fn(v.fromBufferAttribute(p, i)); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2]; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
const nz3 = (x, y, z) => Math.sin(x * 1.9 + y * 2.7) * Math.sin(y * 2.3 - z * 1.7 + 1.3) * Math.sin(z * 2.9 + x * 1.3 + 0.7);
/** Höhle: Halbkugel, Öffnung nach +Z, unregelmäßig; innen Gewebe, zur Tiefe dunkel */
const CAVITY = (() => {
  const g = new THREE.SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.5); g.rotateX(-Math.PI / 2);   // Rand genau in der Öffnungsebene (ragte früher heraus)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.2 * nz3(x * 2, y * 2, z * 2) + 0.16 * nz3(x * 4.5 + 2, y * 4.5, z * 4.5) + 0.1 * nz3(x * 9, y * 9 + 3, z * 9); p.setXYZ(i, x * k, y * k, z * k); }
  g.computeVertexNormals();
  return vcol(g, (v) => { const t = Math.max(0, Math.min(1, 1 + v.z)), n = 0.5 + 0.5 * nz3(v.x * 7, v.y * 7, v.z * 7) + 0.25 * nz3(v.x * 15, v.y * 15, v.z * 15), k = 0.02 + t * t * 0.15 * (0.5 + n) * (1 - 0.8 * Math.max(0, Math.min(1, (t - 0.8) / 0.2))); return [k, k * 0.055, k * 0.05]; });   // Wände rot, Rand blutgetränkt dunkel
})();
/** schmaler, unregelmäßig eingerissener Rand (liegt flach an, nur wenige Fetzen stehen ab) */
const RIM = (() => {
  const pos = [], idx = [], n = 60, R = (a, f, s) => 0.5 + 0.5 * Math.sin(a * f + s) * Math.sin(a * (f * 0.5 | 0) + s * 2.1);
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), h = R(a, 7, 1) * 0.6 + R(a, 17, 4) * 0.4, fl = Math.max(0, R(a, 5, 2.2) - 0.62) * 1.5, r0 = 0.74 + h * 0.12, r1 = 0.92 + h * 0.14, r2 = 1.02 + h * 0.2 + fl * 0.2; pos.push(c * r0, s * r0, -0.16, c * r1, s * r1, 0.025 + fl * 0.08, c * r2, s * r2, 0.0 + fl * 0.1); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k, b = a + 1, c = a + 3, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return vcol(g, (v) => { const r = Math.hypot(v.x, v.y), n = 0.5 + 0.5 * nz3(v.x * 9, v.y * 9, 1), k = r < 0.95 ? 0.03 * (0.6 + n) : 0.013 * (0.6 + n); return [k, k * 0.075, k * 0.06]; });   // dunkel wie blutgetränkter Stoff
})();
/** Stumpf: unregelmäßige Gewebefläche mit Knochen in der Mitte, Fläche nach -Y */
export const STUMP = (() => {
  const pos = [0, 0.1, 0], idx = [], R = 6, S = 16;
  for (let j = 1; j <= R; j++) for (let i = 0; i < S; i++) { const a = i / S * Math.PI * 2, t = j / R, h = hash(i, j), w = t > 0.95 ? 0.9 + hash(i, 5) * 0.22 : t; const y = t < 0.3 ? -0.55 : t < 0.42 ? -0.12 : -0.2 - 0.4 * h * Math.sin(t * 3); pos.push(Math.cos(a) * w, t > 0.95 ? 0.25 : y, Math.sin(a) * w); }
  pos[1] = -0.5;
  for (let i = 0; i < S; i++) idx.push(0, 1 + i, 1 + (i + 1) % S);
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < S; i++) { const a = 1 + j * S + i, b = 1 + j * S + (i + 1) % S, c = a + S, d = b + S; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return vcol(g, (v) => { const r = Math.hypot(v.x, v.z), k = hash(Math.round(v.x * 11), Math.round(v.z * 11)); return r < 0.3 ? [0.52, 0.40, 0.28] : r < 0.4 ? [0.3, 0.1, 0.07] : [0.16 * (0.5 + k), 0.011 * (0.6 + k), 0.009]; });
})();
export const GORE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, side: THREE.DoubleSide });
const GORE_IN = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, envMapIntensity: 0.4, side: THREE.BackSide });
// eingerissener Rand: matter als Gewebe im Inneren (spiegelte sonst den Himmel rosa wider)
const GORE_RIM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, envMapIntensity: 0.4, side: THREE.DoubleSide });

// ---------------------------------------------------------------- Wunden eines Körpers
const _ray = new THREE.Raycaster(), _m = new THREE.Matrix4(), _a = V(), _b = V(), _q = new THREE.Quaternion(), Z = V(0, 0, 1);
class Frame {
  constructor(name, obj) { this.name = name; this.obj = obj; this.list = []; this.U = null; this.extras = []; this.meshes = []; this.dirty = true; }
  /** Meshes der Baugruppe auf eigene Wunddaten umstellen (Kopien der Materialien, gleiches Shader-Programm) */
  bind() {
    if (!this.U) this.U = mkU();
    for (const m of this.obj.children) if (m.isMesh && m.material._w && m.material._w !== this.U) { m.userData.base = m.userData.base || m.material; const c = m.userData.base.clone(); woundify(c, this.U); m.material = c; this.meshes.push(m); }
  }
  release() {
    for (const m of this.meshes) if (m.userData.base) { m.material.dispose(); m.material = m.userData.base; }
    for (const e of this.extras) this.obj.remove(e);
    this.meshes.length = 0; this.extras.length = 0; this.list.length = 0; this.U = null;
  }
}
const _dn = V();
export class WoundBody {
  constructor() { this.frames = new Map(); this.active = false; this.t = 0; }
  frame(name, obj) { let f = this.frames.get(name); if (!f) { f = new Frame(name, obj); this.frames.set(name, f); } else f.obj = obj; return f; }
  clear() { for (const f of this.frames.values()) f.release(); this.active = false; this.t = 0; if (this.onClear) this.onClear(); }

  /** Sichtbare Oberfläche entlang der Schussbahn: Eintritt und Austritt (Weltkoordinaten) – oder null, wenn der Strahl die Baugruppe verfehlt */
  trace(objs, point, dir, strict = false) {
    const meshes = []; for (const o of objs) { o.updateWorldMatrix(true, false); for (const m of o.children) if (m.isMesh && m.material._w) { m.updateWorldMatrix(false, false); meshes.push(m); } }
    if (!meshes.length) return null;
    const cast = (o, d) => { _ray.set(o, d); _ray.near = 0; _ray.far = 1.1; const h = _ray.intersectObjects(meshes, false); return h.length ? h[0] : null; };
    let h = cast(_a.copy(point).addScaledVector(dir, -0.4), dir);
    let off = null;
    if (!h && strict) return null;
    if (!h) {   // Trefferzone ist etwas größer als der Körper: Bahn zur Mitte der Baugruppe hin versetzen
      const c = new THREE.Box3(); for (const m of meshes) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); c.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); }
      const mid = c.getCenter(V()); off = mid.sub(point); off.addScaledVector(dir, -off.dot(dir));
      for (const k of [0.35, 0.7, 0.95]) { h = cast(_a.copy(point).addScaledVector(off, k).addScaledVector(dir, -0.4), dir); if (h) { off = off.clone().multiplyScalar(k); break; } }
      if (!h) return null;
    }
    const o = point.clone(); if (off) o.add(off);
    const x = cast(_a.copy(o).addScaledVector(dir, 0.7), _b.copy(dir).negate());
    return { entry: h.point.clone(), inObj: h.object.parent, inKind: h.object.material.userData.wk, exit: x ? x.point.clone() : null, outObj: x ? x.object.parent : null, outKind: x ? x.object.material.userData.wk : null };
  }

  /** Wunde eintragen. world = Weltposition, o: {r, soak, run, open, depth, dir (Richtung aus dem Körper heraus, Welt), ring} */
  add(frame, world, o) {
    const f = frame; if (!f) return;
    if (this.onBind) this.onBind();   // Figur zeigt ab jetzt ihre Einzelteile (eigene Wundmaterialien je Gruppe)
    f.obj.updateWorldMatrix(true, false); _m.copy(f.obj.matrixWorld).invert(); f.bind();
    const pos = world.clone().applyMatrix4(_m), down = V(0, -1, 0).transformDirection(_m);
    const w = { pos, down, r: o.r || 0, soak: o.soak || 0.04, run: o.run || 0, open: !!o.open, exit: !!o.exit, ring: o.ring || 1.7, seed: o.seed ?? Math.random() * 40, t: o.t || 0, rate: o.rate || 5 };
    if (f.list.length >= MAXW) { let k = 0; for (let i = 1; i < MAXW; i++) if (f.list[i].r + f.list[i].soak < f.list[k].r + f.list[k].soak) k = i; f.list.splice(k, 1); }
    f.list.push(w); this.active = true; f.dirty = true;
    if (o.open && o.dir && !o.gear) {   // (in Weste/Rucksack kein Fleisch, nur das Loch im Stoff)
      const out = o.dir.clone().transformDirection(_m); _q.setFromUnitVectors(Z, out);
      const c = new THREE.Mesh(CAVITY, GORE_IN); c.position.copy(pos).addScaledVector(out, -o.r * 0.3); c.quaternion.copy(_q); c.scale.set(o.r * 1.32, o.r * 1.32, o.depth || o.r * 1.5); f.obj.add(c); f.extras.push(c);   // etwas versenkt: an gewölbten Gliedern steht der Rand nicht vor
      const rim = new THREE.Mesh(RIM, GORE_RIM); rim.position.copy(pos); rim.quaternion.copy(_q); rim.scale.set(o.r * 1.02, o.r * 1.02, o.r); rim.rotateZ(w.seed); f.obj.add(rim); f.extras.push(rim);
    }
    return w;
  }
  /** Wunden (z. B. vom lebenden Soldaten) an gleichnamige Baugruppen eines anderen Körpers übergeben */
  copyTo(other, map = (n) => n) {
    for (const f of this.frames.values()) { if (!f.list.length) continue; const g = other.frames.get(map(f.name)); if (!g) continue; if (other.onBind) other.onBind(); g.bind(); for (const w of f.list) if (g.list.length < MAXW) g.list.push({ ...w, pos: w.pos.clone(), down: w.down.clone() }); for (const e of f.extras) { const c = e.clone(); g.obj.add(c); g.extras.push(c); } other.active = true; g.dirty = true; }
  }
  /** Wunden aller Baugruppen in Weltkoordinaten (für zusammengefasste, ruhende Körper); skip = Namen, die nicht mehr am Körper sind */
  worldU(skip = []) {
    const U = mkU(), L = []; for (const f of this.frames.values()) { if (skip.includes(f.name)) continue; f.obj.updateWorldMatrix(true, false); for (const w of f.list) L.push({ w, pos: w.pos.clone().applyMatrix4(f.obj.matrixWorld), down: w.down.clone().transformDirection(f.obj.matrixWorld) }); }
    L.sort((a, b) => b.w.r * 3 + b.w.soak - a.w.r * 3 - a.w.soak); L.length = Math.min(L.length, MAXW); this.bk = { U, L }; this._fill(U, L.map((l) => ({ ...l.w, pos: l.pos, down: l.down }))); return U;
  }
  _fill(U, list) {
    U.wN.value = list.length;
    list.forEach((w, i) => {
      const k = 1 - Math.exp(-w.t / w.rate);
      U.wPos.value[i].set(w.pos.x, w.pos.y, w.pos.z, w.r); U.wDat.value[i].set(Math.max(w.r * 1.3, w.soak * (0.16 + 0.84 * k)), (w.open ? 1 : 0) + (w.exit ? 2 : 0), w.seed, Math.min(w.run, (w.rt ?? w.t) * 0.05)); U.wDir.value[i].set(w.down.x, w.down.y, w.down.z, w.ring);
    });
  }
  /** pro Bild: Flecken wachsen, Rinnsale laufen; Lage der Baugruppen an den Shader geben */
  update(dt, moving = true) {
    if (!this.active) return; this.t += dt;
    for (const f of this.frames.values()) {
      if (!f.list.length) continue;
      if (moving || f.dirty) { f.obj.updateWorldMatrix(true, false); f.U.wInv.value.copy(f.obj.matrixWorld).invert(); }
      let grow = f.dirty; f.dirty = false;
      // Schwerkraft: Rinnsale laufen immer nach unten. Kippt die Baugruppe (Sturz, Ragdoll) deutlich, beginnt ein neues Rinnsal in der neuen Richtung
      if (moving) { _dn.set(0, -1, 0).transformDirection(f.U.wInv.value); for (const w of f.list) if (w.run > 0 && w.down.dot(_dn) < 0.8) { w.down.copy(_dn); w.rt = 0; grow = true; } }
      for (const w of f.list) { if (w.t < 30) { w.t += dt; grow = true; } if (w.rt !== undefined && w.rt < 30) { w.rt += dt; grow = true; } }   // Flecken breiten sich über eine halbe Minute aus
      if (!grow) continue;
      this._fill(f.U, f.list);
    }
    if (this.bk && this.t < 60) this._fill(this.bk.U, this.bk.L.map((l) => ({ ...l.w, pos: l.pos, down: l.down })));
  }
}
