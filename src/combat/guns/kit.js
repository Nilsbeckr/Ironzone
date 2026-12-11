import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { gunTexture, gunNoiseTexture } from './gtex.js';

// Baukasten für detaillierte Waffenmodelle.
// Koordinaten (Meter): Ursprung am Pistolengriff, Lauf zeigt nach -Z, Y oben, X rechts.

const DEF = {
  blk: [0x232427, 0.62, 0.0], gun: [0x43464b, 0.46, 0.8], dark: [0x141517, 0.6, 0.3], steel: [0xa3a7ad, 0.26, 0.95],
  fde: [0x8c7655, 0.78, 0.04], od: [0x4f5a3a, 0.78, 0.04], wood: [0x6b3d1d, 0.55, 0.0], wood2: [0x4e2f17, 0.55, 0.0],
  brass: [0xd2a447, 0.3, 1.0], rubber: [0x171717, 0.95, 0.0], lens: [0x152836, 0.06, 0.5], red: [0xa3231b, 0.5, 0.05],
  grey: [0x55595e, 0.55, 0.5], green: [0x3f4a33, 0.7, 0.1], bake: [0x5a2a16, 0.5, 0.05],
  fde2: [0x75613f, 0.55, 0.3], olive: [0x4c5536, 0.75, 0.05], walnut: [0x45240f, 0.5, 0.0], stain: [0x7e8389, 0.46, 0.9], rubber2: [0x1e1e1e, 0.9, 0.0], nitride: [0x2e3033, 0.42, 0.75], white: [0xf2f2ee, 0.5, 0.0], anod: [0x404347, 0.5, 0.62],
  coat: [0x0c161c, 0.04, 0.3], warn: [0xc9a12a, 0.6, 0.0], refl: [0xa9adb2, 0.28, 1.0],
  stain2: [0x5d6268, 0.44, 0.9], smoke: [0x343a35, 0.32, 0.05], park: [0x45474a, 0.62, 0.55], tan: [0xa48d68, 0.8, 0.03], hkgreen: [0x33382b, 0.72, 0.04],
};
/** Gebrauchsspuren auf Waffenoberflächen: fleckige Rauheit, Griff-/Ölspuren, feine Kratzer und – an den gefasten Kanten der Profilteile
 *  (Attribut wear) – abgegriffene Stellen: bei Metall blankes Material unter der Brünierung, bei Kunststoff und Holz aufgehellte Scheuerstellen.
 *  Die Muster werden im Koordinatensystem der Waffe projiziert (kein UV nötig). */
function gunSurface(mat, metal) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.gunNoise = { value: gunNoiseTexture() };
    sh.vertexShader = 'attribute float wear; attribute float ao; varying float vWear; varying float vAO; varying vec3 vGP; varying vec3 vGN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWear = wear; vAO = ao; vGP = position; vGN = normal;');
    sh.fragmentShader = `uniform sampler2D gunNoise; varying float vWear; varying float vAO; varying vec3 vGP; varying vec3 vGN;
      vec4 gunTri(vec3 p, vec3 n) { vec3 b = n * n; b /= (b.x + b.y + b.z + 1e-5); return texture2D(gunNoise, p.zy) * b.x + texture2D(gunNoise, p.xz) * b.y + texture2D(gunNoise, p.xy) * b.z; }\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 gN = normalize(vGN);
        vec4 g1 = gunTri(vGP * 7.0, gN), g2 = gunTri(vGP * 41.0, gN);
        float gScr = max(smoothstep(0.55, 0.95, g2.b) * smoothstep(0.4, 0.7, g1.a), smoothstep(0.45, 0.9, g1.b) * smoothstep(0.42, 0.62, g2.a) * 0.8);   // feine und gröbere Kratzer
        float gWear = clamp(vWear * smoothstep(0.2, 0.5, g1.a * 0.75 + g2.g * 0.45) + gScr * 0.45, 0.0, 1.0);
        // sehr dunkle Oberflächen (Brünierung, schwarzer Kunststoff) auf fotografisch plausibles Dunkelgrau anheben – sonst bleibt nur eine Silhouette
        float gLum = dot(diffuseColor.rgb, vec3(0.3333));
        diffuseColor.rgb = mix(diffuseColor.rgb * 1.75 + 0.014, diffuseColor.rgb, smoothstep(0.06, 0.25, gLum));
        diffuseColor.rgb *= (0.9 + 0.2 * g1.r) * (0.95 + 0.1 * g2.g);
        diffuseColor.rgb = mix(diffuseColor.rgb, ${metal ? 'vec3(0.55, 0.56, 0.58)' : 'diffuseColor.rgb * 2.2 + 0.045'}, gWear * ${metal ? '0.9' : '0.7'});
        // Schmutz und Ölreste sammeln sich in Ritzen, Fugen und Innenecken (gebackene Verdeckung), wo nichts abgegriffen wird
        float gAO = clamp(vAO, 0.0, 1.0), gDirt = (1.0 - smoothstep(0.35, 0.92, gAO)) * (0.55 + 0.45 * g1.a) * (1.0 - gWear);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.52, 0.48, 0.42) + vec3(0.012, 0.01, 0.007), gDirt * 0.75);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (0.76 + 0.5 * g1.r) + (g2.g - 0.5) * 0.14, 0.05, 1.0);
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.5, smoothstep(0.6, 0.78, g1.g) * 0.65);
        roughnessFactor = mix(roughnessFactor, ${metal ? '0.28' : 'min(1.0, roughnessFactor + 0.18)'}, gWear);
        roughnessFactor = mix(roughnessFactor, min(1.0, roughnessFactor + 0.25), gDirt);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { float dNV = saturate(dot(geometryNormal, geometryViewDir));
          reflectedLight.indirectDiffuse *= gAO;
          reflectedLight.indirectSpecular *= clamp(pow(dNV + gAO, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + gAO, 0.0, 1.0);
          reflectedLight.directDiffuse *= mix(0.35, 1.0, gAO); reflectedLight.directSpecular *= mix(0.25, 1.0, gAO); }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, ${metal ? '1.0' : 'metalnessFactor'}, gWear);`);
  };
  mat.customProgramCacheKey = () => 'gunsurf2' + (metal ? 'M' : 'P');
}

const cache = new Map();
/** Material nach Schlüssel. detailed = PBR (Ego-Ansicht), sonst Lambert (3. Person, günstig) */
export function gmat(key, detailed, smooth) {
  const id = key + (detailed ? 'D' : 'L') + (smooth ? 'S' : 'F');
  if (cache.has(id)) return cache.get(id);
  const [c, r, m] = DEF[key] || DEF.blk;
  let mat;
  if (detailed) {
    mat = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: !smooth });
    if (key === 'lens') { mat.emissive = new THREE.Color(0x0b2233); mat.envMapIntensity = 1.6; }
    else if (key === 'coat') {   // vergütete Optik-Linse: fast schwarz, spiegelt, mit grün-violettem Schimmer der Mehrschichtvergütung
      mat = new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [260, 520], clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 });
    } else if (key === 'refl') mat.side = THREE.DoubleSide;   // Reflektor (Hohlspiegel, man blickt hinein)
    else if (!['white', 'red', 'brass'].includes(key)) gunSurface(mat, m >= 0.3);
    const tex = gunTexture(key);
    if (tex) { if (tex.map) mat.map = tex.map; if (tex.normal) { mat.normalMap = tex.normal; mat.normalScale.set(0.7, 0.7); } if (tex.rough) mat.roughnessMap = tex.rough; if (tex.bump) { mat.bumpMap = tex.bump; mat.bumpScale = tex.bumpScale || 0.4; } }
  } else mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(m > 0.5 ? 1.25 : 1), flatShading: !smooth });
  mat.userData.key = key;
  cache.set(id, mat);
  return mat;
}
const ccw = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; a += x0 * y1 - x1 * y0; } return a < 0 ? pts.slice().reverse() : pts; };
const addHoles = (s, holes) => { if (holes) for (const h of holes) { const path = new THREE.Path(); ccw(h).forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y))); s.holes.push(path); } };
export const basic = (color, hdr = 1) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(hdr), toneMapped: false }); m.userData.key = 'glow'; return m; };

export class Kit {
  constructor(root, detailed = true) {
    this.root = root; this.d = detailed; this.lod = !detailed; this.att = {};
    root.userData.parts = {};
  }
  mesh(p, g, key, smooth = false) {
    if (this.d && !g.attributes.wear) {
      // Abnutzung an gerundeten Kanten geformter Teile: dort weicht die (geglättete) Eckpunkt-Normale von der Flächennormale ab
      const P = g.attributes.position, Nn = g.attributes.normal, n = P.count, w = new Float32Array(n);
      if (!g.index && Nn && n % 3 === 0) {
        const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3(), vn = new THREE.Vector3();
        for (let i = 0; i < n; i += 3) {
          a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
          fn.subVectors(b, a).cross(c.sub(a)); if (fn.lengthSq() < 1e-16) continue; fn.normalize();
          for (let k = 0; k < 3; k++) { vn.fromBufferAttribute(Nn, i + k); w[i + k] = Math.max(0, Math.min(1, (1 - Math.abs(vn.dot(fn)) - 0.012) / 0.05)); }
        }
      }
      g.setAttribute('wear', new THREE.BufferAttribute(w, 1));
    }
    if (this.d && !g.attributes.ao) g.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
    const m = new THREE.Mesh(g, typeof key === 'string' ? gmat(key, this.d, smooth) : key);
    m.castShadow = this.lod; (p || this.root).add(m); return m;
  }
  _rot(m, rx, ry, rz) { if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; return m; }

  box(p, key, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = this.mesh(p, new THREE.BoxGeometry(w, h, d), key); m.position.set(x, y, z); return this._rot(m, rx, ry, rz);
  }
  /** Seitenprofil (z,y) als Polygon, entlang X auf Dicke t extrudiert, Kanten angefast */
  prof(p, key, pts, t, x = 0, b = 0.0016, holes = null) {
    const s = new THREE.Shape();
    pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
    addHoles(s, holes);
    if (this.lod) b = 0;
    // Kanten großzügig runden statt nur anfasen: echte Gehäuse sind gegossen, gefräst oder gespritzt und haben nirgends messerscharfe Kanten.
    // Die Außenkontur (Seitenansicht) bleibt exakt wie bisher – gerundet wird nach innen, zur Deckfläche hin. Die Rundung ist durch die
    // Materialstärke und durch die schmalste Stelle des Profils begrenzt (Fläche/Umfang), damit feine Stege nicht umklappen.
    let B = b;
    if (b >= 0.0015) {
      let area = 0, per = 0;
      for (let i = 0; i < pts.length; i++) { const [z0, y0] = pts[i], [z1, y1] = pts[(i + 1) % pts.length]; area += z0 * y1 - z1 * y0; per += Math.hypot(z1 - z0, y1 - y0); }
      if (holes) for (const h of holes) for (let i = 0; i < h.length; i++) { const [z0, y0] = h[i], [z1, y1] = h[(i + 1) % h.length]; per += Math.hypot(z1 - z0, y1 - y0); }
      const rh = Math.abs(area) / 2 / Math.max(per, 1e-6);
      B = Math.max(b, Math.min(0.0036, t * 0.3, 0.8 * b + 0.55 * rh));
    }
    const round = B > b * 1.15;
    const depth = Math.max(0.0004, t - 2 * B);
    let g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: b > 0, bevelThickness: B, bevelSize: B * 0.8, bevelOffset: (b - B) * 0.8, bevelSegments: round ? 3 : 1, curveSegments: 3 });
    g.rotateY(-Math.PI / 2); g.translate(x + depth / 2, 0, 0);
    if (b > 0) {   // gerundete Kanten markieren: dort greift sich die Oberfläche zuerst ab
      const nr = g.attributes.normal, w = new Float32Array(nr.count);
      for (let i = 0; i < nr.count; i++) { const ax = Math.abs(nr.getX(i)); w[i] = ax > 0.2 && ax < 0.975 ? 1 : 0; }
      if (this.d) {   // glatte Rundungen statt sichtbarer Facetten: Normalen bis 40° gemittelt, harte Kanten bleiben hart
        g.deleteAttribute('normal'); g.scale(1000, 1000, 1000); g = toCreasedNormals(g, 0.7); g.scale(0.001, 0.001, 0.001);
        const nr2 = g.attributes.normal, w2 = new Float32Array(nr2.count);
        for (let i = 0; i < nr2.count; i++) { const ax = Math.abs(nr2.getX(i)); w2[i] = ax > 0.2 && ax < 0.975 ? 1 : 0; }
        g.setAttribute('wear', new THREE.BufferAttribute(w2, 1));
        return this.mesh(p, g, key, true);
      }
      g.setAttribute('wear', new THREE.BufferAttribute(w, 1));
    }
    return this.mesh(p, g, key);
  }
  /** Quader mit gefasten Kanten */
  cbox(p, key, w, h, d, x, y, z, b = 0.0022) {
    const c = Math.min(b * 1.2, h / 4, d / 4), y0 = y - h / 2 + b, y1 = y + h / 2 - b, z0 = z - d / 2 + b, z1 = z + d / 2 - b;
    return this.prof(p, key, [[z0 + c, y0], [z1 - c, y0], [z1, y0 + c], [z1, y1 - c], [z1 - c, y1], [z0 + c, y1], [z0, y1 - c], [z0, y0 + c]], w, x, b);
  }
  /** Zylinder entlang Z (rFront = Radius am vorderen, -Z Ende) */
  cyl(p, key, r, len, x, y, z, segs = 12, rFront = r, axis = 'z', open = false) {
    const g = new THREE.CylinderGeometry(r, rFront, len, this.lod ? Math.min(segs, 7) : Math.max(segs * 2, 16), 1, open);
    if (axis === 'z') g.rotateX(Math.PI / 2); else if (axis === 'x') g.rotateZ(Math.PI / 2);
    const m = this.mesh(p, g, key, true); m.position.set(x, y, z); return m;
  }
  ring(p, key, r, tube, x, y, z, axis = 'z') {
    const g = new THREE.TorusGeometry(r, tube, this.lod ? 5 : 8, this.lod ? 8 : 28);
    if (axis === 'y') g.rotateX(Math.PI / 2); else if (axis === 'x') g.rotateY(Math.PI / 2);
    const m = this.mesh(p, g, key, true); m.position.set(x, y, z); return m;
  }
  /** Picatinny-Schiene mit Querrippen */
  rail(p, len, x, y, z, key = 'gun') {
    this.box(p, key, 0.021, 0.005, len, x, y, z);
    if (this.lod) return;
    const n = Math.floor(len / 0.01), parts = [];
    for (let i = 0; i < n; i++) { const g = new THREE.BoxGeometry(0.023, 0.0035, 0.0052); g.translate(x, y + 0.004, z - len / 2 + 0.005 + i * 0.01); parts.push(g); }
    if (parts.length) this.mesh(p, mergeGeometries(parts), key);
  }
  /** Reihe von Schlitzen (dunkle Vertiefungen) z. B. Lüftung, Riffelung */
  slots(p, n, x, y, z0, dz, w, h, d, key = 'dark') {
    if (this.lod) return;
    const parts = [];
    for (let i = 0; i < n; i++) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z0 + i * dz); parts.push(g); }
    this.mesh(p, mergeGeometries(parts), key);
  }
  /** Loft: Körper aus Querschnitten entlang einer Achse (glatte Oberfläche, Ecken mit eigenem Radius, geschlossene Enden).
   *  stations: [{s, a0, a1, w, rt, rb, c}] – axis 'z': Schnitt in (x,y), y von a0 bis a1, x = c ± w (rt oben, rb unten);
   *  axis 'y': waagerechte Schnitte in (x,z), z von a0 (vorn) bis a1 (hinten), rt hinten, rb vorn. */
  loft(p, key, st, opt = {}) {
    const K = this.lod ? 1 : (opt.seg ?? 4), axis = opt.axis || 'z', flip = axis === 'y';
    const pos = [], uv = [], idx = [];
    const ring = (S) => {
      const h = Math.max(1e-5, S.a1 - S.a0), w = Math.max(1e-5, S.w), c = S.c || 0;
      // Eckradien nie größer als halbe Höhe/Breite (sonst kreuzen sich die Bögen an spitzen Enden -> umgeklappte Splitter)
      const lim = Math.min(w, h / 2), rt = Math.min(lim, Math.max(2e-5, S.rt ?? 0.002)), rb = Math.min(lim, Math.max(2e-5, S.rb ?? S.rt ?? 0.002));
      const pts = [];
      const arc = (cx, cy, r, b0, b1) => { for (let k = 0; k <= K; k++) { const a = b0 + (b1 - b0) * k / K; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
      arc(c + w - rt, S.a1 - rt, rt, 0, Math.PI / 2); arc(c - w + rt, S.a1 - rt, rt, Math.PI / 2, Math.PI);
      arc(c - w + rb, S.a0 + rb, rb, Math.PI, 1.5 * Math.PI); arc(c + w - rb, S.a0 + rb, rb, 1.5 * Math.PI, 2 * Math.PI);
      return pts;
    };
    const P = (sv, u, v) => (axis === 'z' ? [u, v, sv] : [u, sv, v]);
    const rings = st.map(ring), M = rings[0].length;
    rings.forEach((R, i) => {
      let L = 0;
      R.forEach(([u, v], k) => { if (k) L += Math.hypot(u - R[k - 1][0], v - R[k - 1][1]); pos.push(...P(st[i].s, u, v)); uv.push(st[i].s, L); });
      pos.push(...P(st[i].s, R[0][0], R[0][1])); uv.push(st[i].s, L + Math.hypot(R[0][0] - R[M - 1][0], R[0][1] - R[M - 1][1]));
    });
    const N = M + 1;
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < M; k++) {
      const a = i * N + k, b = a + 1, c2 = a + N, d = c2 + 1;
      if (flip) idx.push(a, c2, d, a, d, b); else idx.push(a, b, d, a, d, c2);
    }
    // Endkappen (eigene Eckpunkte, damit die Kanten nicht verschmiert schattiert werden)
    for (const [i, dir] of [[0, -1], [rings.length - 1, 1]]) {
      const R = rings[i], S = st[i], base = pos.length / 3;
      const cu = R.reduce((q, v) => q + v[0], 0) / M, cv = R.reduce((q, v) => q + v[1], 0) / M;
      pos.push(...P(S.s, cu, cv)); uv.push(S.s, 0);
      R.forEach(([u, v]) => { pos.push(...P(S.s, u, v)); uv.push(u, v); });
      for (let k = 0; k < M; k++) {
        const a = base + 1 + k, b = base + 1 + (k + 1) % M;
        if ((dir > 0) !== flip) idx.push(base, a, b); else idx.push(base, b, a);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    if (opt.x) g.translate(opt.x, 0, 0);
    return this.mesh(p, g, key, true);
  }
  /** Loft aus einem Seitenprofil-Polygon [[z,y],…]: an jeder Station Ober-/Unterkante (axis 'z') bzw. Vorder-/Hinterkante (axis 'y')
   *  aus dem Polygon; Breite w, Eckradien rt/rb und Mittenversatz c als Zahl oder Funktion der Station. */
  loftProfile(p, key, pts, opt = {}) {
    const axis = opt.axis || 'z', ix = axis === 'z' ? 0 : 1, iy = axis === 'z' ? 1 : 0;
    // Detailstufe: sanfte Knicke im Umriss (< ~26°) nach Chaikin abrunden – gebogene Magazine, Griffe und Schäfte werden glatt statt facettiert,
    // echte Ecken bleiben scharf (und bekommen je zwei dicht liegende Schnitte)
    let corners = pts;
    if (!this.lod && opt.smooth !== false && pts.length > 3) {
      corners = [];
      for (let it = 0; it < 3; it++) {
        const out = [], n = pts.length;
        for (let i = 0; i < n; i++) {
          const A = pts[(i + n - 1) % n], B = pts[i], C = pts[(i + 1) % n];
          const ux = B[0] - A[0], uy = B[1] - A[1], vx = C[0] - B[0], vy = C[1] - B[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
          const turn = lu > 1e-6 && lv > 1e-6 ? Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)))) : 0;
          if (turn < 0.004 || turn > 0.45) out.push(B);
          else out.push([B[0] - ux * 0.25, B[1] - uy * 0.25], [B[0] + vx * 0.25, B[1] + vy * 0.25]);
          if (it === 0 && turn > 0.45) corners.push(B);
        }
        pts = out;
      }
    }
    const lo = Math.min(...pts.map((q) => q[ix])), hi = Math.max(...pts.map((q) => q[ix]));
    const s0 = Math.max(lo, opt.from ?? lo) + 1e-5, s1 = Math.min(hi, opt.to ?? hi) - 1e-5, step = (opt.step ?? 0.005) * (this.lod ? 3 : 1);
    const set = new Set();
    for (let v = s0; v < s1; v += step) set.add(+v.toFixed(5));
    set.add(+s1.toFixed(5));
    if (!this.lod) for (const q of corners) if (q[ix] > s0 && q[ix] < s1) { set.add(+(q[ix] - 2e-4).toFixed(5)); set.add(+(q[ix] + 2e-4).toFixed(5)); }
    const ss = [...set].sort((a, b) => a - b), F = (f, v) => (typeof f === 'function' ? f(v) : f);
    const st = [];
    for (const v of ss) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const A = pts[i], B = pts[(i + 1) % pts.length];
        if ((A[ix] - v) * (B[ix] - v) > 0 || A[ix] === B[ix]) continue;
        const y = A[iy] + (B[iy] - A[iy]) * (v - A[ix]) / (B[ix] - A[ix]);
        mn = Math.min(mn, y); mx = Math.max(mx, y);
      }
      if (mx - mn < 1e-5) continue;
      st.push({ s: v, a0: mn, a1: mx, w: F(opt.w ?? 0.01, v), rt: F(opt.rt ?? 0.002, v), rb: F(opt.rb ?? opt.rt ?? 0.002, v), c: F(opt.c ?? 0, v) });
    }
    return st.length > 1 ? this.loft(p, key, st, opt) : null;
  }
  /** Streifen zwischen den Anteilen f0..f1 der Profilspanne (z. B. Sicken auf einem gebogenen Magazin), als Polygon */
  band(pts, f0, f1, opt = {}) {
    const axis = opt.axis || 'y', ix = axis === 'z' ? 0 : 1, iy = axis === 'z' ? 1 : 0;
    const lo = Math.min(...pts.map((q) => q[ix])) + (opt.cut0 ?? 0.004), hi = Math.max(...pts.map((q) => q[ix])) - (opt.cut1 ?? 0.004);
    const A = [], B = [];
    for (let v = lo; v <= hi + 1e-6; v += 0.004) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < pts.length; i++) { const P0 = pts[i], P1 = pts[(i + 1) % pts.length]; if ((P0[ix] - v) * (P1[ix] - v) > 0 || P0[ix] === P1[ix]) continue; const y = P0[iy] + (P1[iy] - P0[iy]) * (v - P0[ix]) / (P1[ix] - P0[ix]); mn = Math.min(mn, y); mx = Math.max(mx, y); }
      if (mx <= mn) continue;
      const a = mn + (mx - mn) * f0, b = mn + (mx - mn) * f1;
      if (axis === 'y') { A.push([a, v]); B.push([b, v]); } else { A.push([v, a]); B.push([v, b]); }
    }
    return [...A, ...B.reverse()];
  }
  /** Schraubenkopf mit Schlitz auf einer Seitenfläche (sx = ±1 = rechts/links) */
  screw(p, x, y, z, r = 0.0022, sx = 1, key = 'steel') {
    if (this.lod) return;
    this.cyl(p, key, r, 0.0012, x + sx * 0.0004, y, z, 12, r, 'x');
    this.box(p, 'dark', 0.0014, r * 1.7, r * 0.32, x + sx * 0.0008, y, z, 0.6);
  }
  /** Draufsicht-Profil (x,z) entlang Y auf Dicke t extrudiert (flache Hebel, Spannhebel, Abzugsbleche); Oberseite bei yTop */
  hprof(p, key, pts, t, yTop, r = 0.0006) {
    const s = new THREE.Shape();
    pts.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)));
    r = this.lod ? 0 : Math.min(r, t * 0.3, 0.0008);
    const depth = Math.max(0.0003, t - 2 * r);
    let g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: r > 0, bevelThickness: r, bevelSize: r, bevelOffset: 0, bevelSegments: 2, curveSegments: 8 });
    g.rotateX(Math.PI / 2); g.translate(0, yTop - r, 0);   // (u,v,w) -> (u,-w,v): Form in x/z, Dicke nach unten
    if (r > 0) { g.deleteAttribute('normal'); g.scale(1000, 1000, 1000); g = toCreasedNormals(g, 0.6); g.scale(0.001, 0.001, 0.001); }
    return this.mesh(p, g, key, r > 0);
  }
  /** Langloch (Stadionform) in der Seitenansicht: z0..z1, Mitte yc, Höhe h, als dünne Scheibe bei x (Lüftungsschlitze, Fenster, Gravuren) */
  oval(p, key, z0, z1, yc, h, x, t = 0.001) {
    if (this.lod) return null;
    const r = Math.min(h / 2, Math.abs(z1 - z0) / 2), za = Math.min(z0, z1) + r, zb = Math.max(z0, z1) - r, pts = [];
    for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI; pts.push([zb + Math.cos(a) * r, yc + Math.sin(a) * r]); }
    for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 + i / 8 * Math.PI; pts.push([za + Math.cos(a) * r, yc + Math.sin(a) * r]); }
    return this.prof(p, key, pts, t, x, 0);
  }
  /** Nieten/Stiftköpfe als flache Kuppen, alle in EINER Geometrie: list = [[x, y, z, sx]] (sx = ±1: Seite) */
  rivets(p, key, list, r = 0.0016, flat = 0.45) {
    if (this.lod || !list.length) return null;
    const gs = list.map(([x, y, z, sx = 1]) => { const g = new THREE.SphereGeometry(r, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2); g.rotateZ(-sx * Math.PI / 2); g.scale(flat, 1, 1); g.translate(x, y, z); return g; });
    return this.mesh(p, mergeGeometries(gs), key, true);
  }
  /** Rändelung/Rippen rund um eine Achse (Z): n Leisten auf Radius r von z0 bis z1 */
  knurl(p, key, n, r, z0, z1, x, y, w = 0.0012, h = 0.0012) {
    if (this.lod) return null;
    const gs = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, g = new THREE.BoxGeometry(w, h, Math.abs(z1 - z0)); g.translate(0, r, 0); g.rotateZ(a); g.translate(x, y, (z0 + z1) / 2); gs.push(g); }
    return this.mesh(p, mergeGeometries(gs), key);
  }
  /** Gerundetes Seitenprofil: Silhouette bleibt exakt (Rundung nach innen), glatte Normalen an den Rundungen.
   *  r = Kantenradius, opt.taper(z) skaliert die Breite entlang der Länge, opt.seg = Rundungssegmente */
  rprof(p, key, pts, t, x = 0, r = 0.003, opt = {}) {
    const s = new THREE.Shape();
    pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
    addHoles(s, opt.holes);
    if (this.lod) return this.prof(p, key, pts, t, x, 0, opt.holes);
    // Kanten nur leicht gebrochen und NICHT nach innen versetzt: die Deckflächen bleiben exakt die Kontur (keine umgeklappten Dreiecke)
    r = Math.min(r, t * 0.3, 0.0012);
    const rt = Math.min(opt.rt ?? r, 0.0012), depth = Math.max(0.0004, t - 2 * rt);
    let g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: r > 0, bevelThickness: rt, bevelSize: r, bevelOffset: 0, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2);
    if (opt.taper) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) a.setX(i, a.getX(i) * opt.taper(a.getZ(i), a.getY(i))); }
    g.translate(x, 0, 0);
    g.deleteAttribute('normal'); g.scale(1000, 1000, 1000); g = toCreasedNormals(g, opt.crease ?? 0.6); g.scale(0.001, 0.001, 0.001);
    return this.mesh(p, g, key, true);
  }
  /** Frontprofil (x,y), entlang Z auf Tiefe d extrudiert (Kimmen, Diopter, Ringe), mittig bei z */
  fprof(p, key, pts, d, z, r = 0.0005, holes = null) {
    const s = new THREE.Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    addHoles(s, holes);
    r = this.lod ? 0 : Math.min(r, d * 0.45, 0.0006);
    const depth = Math.max(0.0003, d - 2 * r);
    let g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: r > 0, bevelThickness: r, bevelSize: r * 0.5, bevelOffset: 0, bevelSegments: 2, curveSegments: 10 });
    g.translate(0, 0, z - depth / 2);
    if (r > 0) { g.deleteAttribute('normal'); g.scale(1000, 1000, 1000); g = toCreasedNormals(g, 0.6); g.scale(0.001, 0.001, 0.001); }
    return this.mesh(p, g, key, r > 0);
  }
  /** Gewölbte Linse (Kugelkappe) um die Z-Achse bei (x, y), Scheitel bei z + dir·sag: dir = -1 zeigt nach vorn (Objektiv), +1 nach hinten (Okular) */
  glass(p, r, x, y, z, dir = -1, sag = r * 0.12, key = 'coat') {
    const n = this.lod ? 3 : 8, pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([r * t, z + dir * sag * (1 - t * t)]); }
    pts.push([r, z - dir * 0.0006]);
    return this.lathe(p, key, pts, x, y, 32);
  }
  /** Kreis als Punktliste (für Löcher/Ringe in Profilen) */
  circle(cx, cy, r, n = 20, rev = false) {
    const out = []; for (let i = 0; i < n; i++) { const a = (rev ? -1 : 1) * i / n * Math.PI * 2; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return out;
  }
  /** U-Kimme: Platte (Breite w, von y0 bis Oberkante top) mit U-Kerbe (Halbbreite hw, Tiefe dep) */
  notch(p, key, w, y0, top, hw, dep, d, z, x = 0) {
    const pts = [[x - w / 2, y0], [x + w / 2, y0], [x + w / 2, top], [x + hw, top], [x + hw, top - dep + hw]];
    for (let i = 1; i < 10; i++) { const a = -i / 10 * Math.PI; pts.push([x + Math.cos(a) * hw, top - dep + hw + Math.sin(a) * hw]); }
    pts.push([x - hw, top - dep + hw], [x - hw, top], [x - w / 2, top]);
    return this.fprof(p, key, pts, d, z, 0.0004);
  }
  /** U-Band (z. B. weiße Umrandung einer U-Kimme) als Frontprofil, dünn auf der Rückseite */
  uband(p, key, top, hw, dep, t, d, z, x = 0) {
    const out = [[x - hw - t, top], [x - hw - t, top - dep + hw]], inn = [];
    for (let i = 0; i <= 10; i++) { const a = -Math.PI + i / 10 * Math.PI; out.push([x + Math.cos(a) * (hw + t), top - dep + hw + Math.sin(a) * (hw + t)]); }
    out.push([x + hw + t, top]);
    inn.push([x + hw, top]);
    for (let i = 10; i >= 0; i--) { const a = -Math.PI + i / 10 * Math.PI; inn.push([x + Math.cos(a) * hw, top - dep + hw + Math.sin(a) * hw]); }
    inn.push([x - hw, top]);
    return this.fprof(p, key, [...out, ...inn], d, z, 0);
  }
  /** Drehteil um die Z-Achse: pts = [[radius, z], ...] (z in Modellkoordinaten) */
  lathe(p, key, pts, x = 0, y = 0, segs = 20) {
    // Umlaufsinn prüfen: im (r, -z)-Schnitt gegen den Uhrzeigersinn = Normalen nach außen; sonst umdrehen (sonst ist das Teil "innen nach außen" und wirkt durchsichtig)
    // (über die Achse geschlossen, nach Volumen gewichtet: A = ∫ r² d(-z) – die Außenfläche überwiegt Innenwände/Bohrungen)
    // offene Enden (Radius > 0, kein geschlossener Umriss) mit einer Scheibe schließen, sonst sieht man durch das Teil hindurch
    // (Laufende im Mündungsfeuerdämpfer, Bohrungsboden, Rohrende im Gehäuse); reine Bänder aus zwei Punkten bleiben offen
    const f = pts[0], l = pts[pts.length - 1];
    if (pts.length > 2 && !(Math.abs(f[0] - l[0]) < 1e-6 && Math.abs(f[1] - l[1]) < 1e-6)) {
      pts = pts.slice();
      if (f[0] > 1e-4) pts.unshift([0, f[1]]);
      if (l[0] > 1e-4) pts.push([0, l[1]]);
    }
    let A = 0;
    for (let i = 0; i < pts.length - 1; i++) { const [r0, z0] = pts[i], [r1, z1] = pts[i + 1]; A += (r0 * r0 + r0 * r1 + r1 * r1) * (z0 - z1); }
    if (A < 0) pts = pts.slice().reverse();
    const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(Math.max(r, 1e-5), -z)), this.lod ? 7 : Math.max(segs * 2, 24));
    g.rotateX(-Math.PI / 2);
    const m = this.mesh(p, g, key, true); m.position.set(x, y, 0); return m;
  }
  /** Kleiner Stift/Niet quer zur Waffe (Achse X) */
  pin(p, r, x, y, z, key = 'steel', len = 0.002) {
    if (this.lod) return null;
    return this.cyl(p, key, r, len, x, y, z, 10, r, 'x');
  }
  part(name, x = 0, y = 0, z = 0) {
    const g = new THREE.Group(); g.position.set(x, y, z); this.root.add(g);
    this.root.userData.parts[name] = g; g.userData.home = g.position.clone(); g.userData.homeRot = g.rotation.clone();
    return g;
  }
  anchor(name, x, y, z) { this.root.userData[name] = new THREE.Vector3(x, y, z); }
  muzzle(x, y, z) { const o = new THREE.Object3D(); o.position.set(x, y, z); this.root.add(o); this.root.userData.muzzle = o; }
}

/** Fasst ein ganzes Modell zu EINER Geometrie mit Vertexfarben zusammen (1 Draw-Call pro Waffe) */
/** Ganzes Modell in EIN Mesh mit Farbe, Rauheit/Metall (Attribut rm) und gebackener Verdeckung je Eckpunkt zusammenfassen
 *  (Soldaten, liegende Waffen: ein Draw-Call). smooth: Normalen mit Knickwinkel glätten (grobe Stufe ohne Facettenlook). */
export function mergeToVertexColors(group, smooth = 0) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), list = [], c = new THREE.Color();
  group.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const M = o.material, glass = M.transparent && M.opacity < 0.5;
    if (glass && M.isMeshBasicMaterial) return;   // Glasscheiben/Leuchtpunkte aus der Ferne weglassen
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    const ao = g.attributes.ao;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (smooth) g = toCreasedNormals(g, smooth);
    else if (!g.attributes.normal) g.computeVertexNormals();
    c.copy(M.color || c.set(0x888888));
    // wie im Detail-Shader: sehr dunkle Oberflächen auf plausibles Dunkelgrau anheben
    const lum = (c.r + c.g + c.b) / 3, t = Math.min(1, Math.max(0, (lum - 0.06) / 0.19)), lift = t * t * (3 - 2 * t);
    const cr = c.r * 1.75 + 0.014, cg = c.g * 1.75 + 0.014, cb = c.b * 1.75 + 0.014;
    c.setRGB(cr + (c.r - cr) * lift, cg + (c.g - cg) * lift, cb + (c.b - cb) * lift);
    const n = g.attributes.position.count, col = new Float32Array(n * 3), rm = new Float32Array(n * 2);
    const rough = M.roughness ?? 0.6, metal = M.metalness ?? 0;
    for (let i = 0; i < n; i++) {
      const a = ao && i < ao.count ? 0.25 + 0.75 * ao.getX(i) : 1;
      col[i * 3] = c.r * a; col[i * 3 + 1] = c.g * a; col[i * 3 + 2] = c.b * a;
      rm[i * 2] = Math.min(1, rough + (1 - a) * 0.3); rm[i * 2 + 1] = metal;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('rm', new THREE.BufferAttribute(rm, 2));
    list.push(g);
  });
  return mergeGeometries(list);
}
/** Material dazu: Rauheit und Metallanteil kommen je Eckpunkt aus dem Attribut rm */
export function vertexGunMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec2 rm; varying vec2 vRM;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRM = rm;');
    sh.fragmentShader = 'varying vec2 vRM;\n' + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;');
  };
  m.customProgramCacheKey = () => 'gunvtx1';
  return m;
}

/** Fasst alle Meshes eines Modells pro Material zusammen (wenige Draw-Calls für Bots) */
export function mergeByMaterial(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push(g);
  });
  const out = [];
  for (const [mat, list] of buckets) out.push({ geometry: mergeGeometries(list), material: mat });
  return out;
}
