import * as THREE from 'three';
import { G } from '../core/context.js';
import { rand } from '../core/utils.js';
import { spiegelnd } from '../core/spiegel.js';

/** Glas, wie es wirklich bricht:
 *  - Sprungbild: Einschussloch mit zermahlenem Rand, Radialrissen und Ringrissen (Fensterscheibe, die hält; Windschutzscheibe aus Verbundglas)
 *  - Scherben: eine Floatglasscheibe zerfällt vom Einschlag aus in keilförmige Stücke (Radial- und Ringrisse), die einzeln aus dem Rahmen
 *    kippen, fallen, sich drehen, am Boden weiter zerspringen und liegen bleiben; kleine Reste bleiben im Rahmen stecken
 *  - Krümel: Einscheiben-Sicherheitsglas (Seiten- und Heckscheiben von Autos) zerfällt schlagartig in viele kleine Würfel, die herabrieseln */

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(),
  _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color(), Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const MAXP = 10, VPS = ((MAXP - 2) + MAXP * 2 + MAXP * 2) * 3;   // Ecken je Scherbe, Ecken je Speicherplatz (Fläche als Fächer, heller Saum entlang der Bruchkante, Bruchkanten als Vierecke)
const SLOTS = 340, CRUMBS = 1600, CRACKS = 220;

/** Glas als Material, wie es sich wirklich verhält: kaum eigene Farbe, die Durchsicht wird nur leicht gedämpft und getönt,
 *  die Spiegelung (Himmel, Sonne) bleibt aber voll erhalten statt mit der Deckkraft zu verblassen. Zum flachen Blickwinkel hin
 *  spiegelt es immer mehr und lässt immer weniger durch (Fresnel) – so wirkt eine Scheibe von schräg wie ein Spiegel, von vorn klar. */
export function glassMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? 0x0b1312, roughness: o.roughness ?? 0.02, metalness: 0, envMapIntensity: o.env ?? 1.3, transparent: true, opacity: o.opacity ?? 1,
    depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, vertexColors: !!o.vertexColors });   // ein Durchgang: three zeichnet sonst Rück- und Vorderseite getrennt und stellt das Material dafür zweimal je Bild um
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;   // vormultipliertes Alpha
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float gF = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 5.0);
      float gA = diffuseColor.a + (1.0 - diffuseColor.a) * gF * 0.92;
      gl_FragColor = vec4((totalDiffuse + totalEmissiveRadiance) * diffuseColor.a + totalSpecular, gA);`)
      .replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace(/fogColor, fogFactor \)/, 'fogColor * gl_FragColor.a, fogFactor )').replace('atmoHaze(fogColor, fDir, fSun), fogFactor', 'atmoHaze(fogColor, fDir, fSun) * gl_FragColor.a, fogFactor'));
  };
  if (o.spiegel && G.settings.quality >= 2) spiegelnd(m);
  m.customProgramCacheKey = () => 'glas-v1';
  return m;
}

/** Sprungbild als Textur: zermahlener Kern, gezackte Radialrisse, Ringrisse zwischen benachbarten Radialrissen */
function crackTexture() {
  const N = 512, C = N / 2, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'); g.lineCap = 'round'; g.lineJoin = 'round';
  const nr = 15, rays = [], main = [];
  for (let i = 0; i < nr; i++) {
    let a = (i + rand(0.15, 0.85)) / nr * Math.PI * 2, r = 0; const pts = [[C, C]], L = C * rand(0.55, 0.97);
    while (r < L) { r += rand(7, 20); a += rand(-0.07, 0.07); pts.push([C + Math.cos(a) * r, C + Math.sin(a) * r]); }
    rays.push(pts); main.push(pts);
    if (Math.random() < 0.55) {   // Verzweigung
      const k = 2 + Math.floor(Math.random() * (pts.length - 3)); let [x, y] = pts[Math.max(1, k)], b = a + rand(-0.6, 0.6), rr = 0; const br = [[x, y]], BL = rand(20, 80);
      while (rr < BL) { rr += rand(6, 14); b += rand(-0.1, 0.1); x += Math.cos(b) * 10; y += Math.sin(b) * 10; br.push([x, y]); }
      rays.push(br);
    }
  }
  const at = (pts, R) => { for (const p of pts) if (Math.hypot(p[0] - C, p[1] - C) >= R) return p; return null; };
  const stroke = (pts, w, a0) => { g.lineWidth = w; for (let i = 1; i < pts.length; i++) { const f = Math.min(1, Math.hypot(pts[i][0] - C, pts[i][1] - C) / C); g.strokeStyle = `rgba(236,244,247,${a0 * (1 - f * 0.8)})`; g.beginPath(); g.moveTo(pts[i - 1][0], pts[i - 1][1]); g.lineTo(pts[i][0], pts[i][1]); g.stroke(); } };
  for (const p of rays) stroke(p, 5, 0.1);     // Lichtsaum der Bruchfläche
  for (const p of rays) stroke(p, 1.5, 0.9);
  for (const R of [0.06, 0.13, 0.22, 0.33, 0.47, 0.62]) {   // Ringrisse: kurze, leicht nach innen gebogene Bögen
    for (let i = 0; i < nr; i++) {
      if (Math.random() < 0.3 + R * 0.6) continue;
      const A = at(main[i], R * C * rand(0.85, 1.15)), B = at(main[(i + 1) % nr], R * C * rand(0.85, 1.15)); if (!A || !B) continue;
      const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2; g.lineWidth = 1.2; g.strokeStyle = `rgba(236,244,247,${0.8 * (1 - R)})`;
      g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo(C + (mx - C) * 0.9, C + (my - C) * 0.9, B[0], B[1]); g.stroke();
    }
  }
  // zermahlener Kern: milchiger Hof mit feinen Rissen, in der Mitte das Loch
  const rg = g.createRadialGradient(C, C, 0, C, C, C * 0.085); rg.addColorStop(0, 'rgba(242,248,250,0.95)'); rg.addColorStop(0.5, 'rgba(228,238,242,0.65)'); rg.addColorStop(1, 'rgba(228,238,242,0)');
  g.fillStyle = rg; g.beginPath(); g.arc(C, C, C * 0.085, 0, 7); g.fill();
  g.lineWidth = 0.8; for (let i = 0; i < 90; i++) { const a = rand(0, 6.28), r0 = rand(3, C * 0.05), r1 = r0 + rand(3, 12); g.strokeStyle = 'rgba(250,252,253,0.7)'; g.beginPath(); g.moveTo(C + Math.cos(a) * r0, C + Math.sin(a) * r0); g.lineTo(C + Math.cos(a + rand(-0.2, 0.2)) * r1, C + Math.sin(a + rand(-0.2, 0.2)) * r1); g.stroke(); }
  g.fillStyle = 'rgba(30,34,36,0.75)'; g.beginPath(); g.arc(C, C, C * 0.014, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** konvexes Polygon (flaches Array x,y,...) an Halbebene a*x + b*y <= c beschneiden (Sutherland-Hodgman) */
function clipHalf(P, a, b, c) {
  const out = [], n = P.length / 2;
  for (let i = 0; i < n; i++) {
    const x0 = P[i * 2], y0 = P[i * 2 + 1], j = (i + 1) % n, x1 = P[j * 2], y1 = P[j * 2 + 1];
    const d0 = a * x0 + b * y0 - c, d1 = a * x1 + b * y1 - c;
    if (d0 <= 0) out.push(x0, y0);
    if ((d0 <= 0) !== (d1 <= 0)) { const t = d0 / (d0 - d1); out.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t); }
  }
  return out;
}
function polyArea(P) { let A = 0; const n = P.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; A += P[i * 2] * P[j * 2 + 1] - P[j * 2] * P[i * 2 + 1]; } return A / 2; }
function centroid(P) {
  let A = 0, cx = 0, cy = 0; const n = P.length / 2;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, cr = P[i * 2] * P[j * 2 + 1] - P[j * 2] * P[i * 2 + 1]; A += cr; cx += (P[i * 2] + P[j * 2]) * cr; cy += (P[i * 2 + 1] + P[j * 2 + 1]) * cr; }
  if (Math.abs(A) < 1e-12) { let x = 0, y = 0; for (let i = 0; i < n; i++) { x += P[i * 2]; y += P[i * 2 + 1]; } return [x / n, y / n]; }
  return [cx / (3 * A), cy / (3 * A)];
}
/** Polygon ohne fast doppelte Ecken, höchstens MAXP Ecken, gegen den Uhrzeigersinn */
function tidy(P) {
  const o = [], n = P.length / 2;
  for (let i = 0; i < n; i++) { const x = P[i * 2], y = P[i * 2 + 1], k = o.length; if (k && Math.hypot(x - o[k - 2], y - o[k - 1]) < 0.002) continue; o.push(x, y); }
  while (o.length > 4 && Math.hypot(o[0] - o[o.length - 2], o[1] - o[o.length - 1]) < 0.002) o.length -= 2;
  while (o.length / 2 > MAXP) {   // kürzeste Kante zusammenlegen
    let bi = 0, bd = Infinity; const m = o.length / 2;
    for (let i = 0; i < m; i++) { const j = (i + 1) % m, d = Math.hypot(o[i * 2] - o[j * 2], o[i * 2 + 1] - o[j * 2 + 1]); if (d < bd) { bd = d; bi = i; } }
    o.splice(bi * 2, 2);
  }
  if (polyArea(o) < 0) { const r = []; for (let i = o.length / 2 - 1; i >= 0; i--) r.push(o[i * 2], o[i * 2 + 1]); return r; }
  return o;
}

export class GlassFX {
  constructor(scene) {
    this.scene = scene;
    // ---- Sprungbilder (Einschüsse in Scheiben, die halten)
    this.crMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: crackTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.3, emissive: 0x15191b }), CRACKS);
    for (let i = 0; i < CRACKS; i++) this.crMesh.setMatrixAt(i, ZERO);
    this.crMesh.frustumCulled = false; this.crMesh.renderOrder = 3; this.crOwner = new Array(CRACKS).fill(null); this.crIdx = 0; scene.add(this.crMesh);
    // ---- Krümel (Sicherheitsglas, feiner Splitt): glänzende, blass grüne Würfel
    this.cu = { p: new Float32Array(CRUMBS * 3), v: new Float32Array(CRUMBS * 3), r: new Float32Array(CRUMBS * 3), w: new Float32Array(CRUMBS * 3), s: new Float32Array(CRUMBS), life: new Float32Array(CRUMBS),
      g: new Float32Array(CRUMBS * 3), st: new Uint8Array(CRUMBS), b: new Uint8Array(CRUMBS) };
    this.cuMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.0, envMapIntensity: 2.2 }), CRUMBS);
    for (let i = 0; i < CRUMBS; i++) { this.cuMesh.setMatrixAt(i, ZERO); this.cuMesh.setColorAt(i, _c.set(0xffffff)); }
    this.cuMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.cuMesh.frustumCulled = false; this.cuMesh.receiveShadow = true; this.cuIdx = 0; scene.add(this.cuMesh);
    // ---- Scherben: ein gemeinsamer Puffer, jede Scherbe belegt einen festen Platz
    const nv = SLOTS * VPS, geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(nv * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos); geo.setAttribute('normal', this.nor); geo.setAttribute('color', this.col);
    this.shMesh = new THREE.Mesh(geo, glassMaterial({ vertexColors: true, color: 0xffffff, roughness: 0.04, env: 1.5 }));
    this.shMesh.frustumCulled = false; this.shMesh.renderOrder = 2; scene.add(this.shMesh);
    this.pieces = []; this.free = []; for (let i = SLOTS - 1; i >= 0; i--) this.free.push(i);
    this.dirty = [Infinity, -1]; this.cdirty = [Infinity, -1]; this.tinkT = 0;
  }

  clear() {
    for (let i = 0; i < CRACKS; i++) { this.crMesh.setMatrixAt(i, ZERO); this.crOwner[i] = null; } this.crMesh.instanceMatrix.needsUpdate = true;
    this.cu.st.fill(0); for (let i = 0; i < CRUMBS; i++) this.cuMesh.setMatrixAt(i, ZERO); this.cuMesh.instanceMatrix.needsUpdate = true;
    for (const pc of this.pieces) this._wipe(pc.slot); this.pieces.length = 0; this.free.length = 0; for (let i = SLOTS - 1; i >= 0; i--) this.free.push(i);
    this.pos.array.fill(0); this.pos.clearUpdateRanges(); this.pos.needsUpdate = true;
  }

  /** Shader vorab übersetzen (sonst ruckelt der erste Glasbruch) */
  prewarm(x, y, z) {
    this.crack(null, x, y, z, 0, 0, 1, 0.3);
    this.crumb(x, y, z, 0, 0, 0, 0.01, 1);
    const P = [-0.1, 0, 0.1, 0, 0, 0.15];
    this._piece(P, 0.004, new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), 0, 5);
    this._flush();
  }

  // ---------------------------------------------------------------- Sprungbilder
  /** Sprungbild an (x,y,z) auf einer Scheibe mit Normale n; owner = Scheibe (Sprünge verschwinden, wenn sie bricht) */
  crack(owner, x, y, z, nx, ny, nz, size) {
    const i = this.crIdx; this.crIdx = (i + 1) % CRACKS;
    _n.set(nx, ny, nz).normalize(); _q.setFromUnitVectors(Z, _n); _q2.setFromAxisAngle(_n, rand(0, Math.PI * 2)); _q.premultiply(_q2);
    _m.compose(_v.set(x, y, z), _q, _s.set(size, size, 1)); this.crMesh.setMatrixAt(i, _m); this.crMesh.instanceMatrix.needsUpdate = true; this.crOwner[i] = owner;
  }
  removeCracks(owner) {
    let any = false; for (let i = 0; i < CRACKS; i++) if (this.crOwner[i] === owner) { this.crMesh.setMatrixAt(i, ZERO); this.crOwner[i] = null; any = true; }
    if (any) this.crMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- Krümel
  crumb(x, y, z, vx, vy, vz, size, life = 45) {
    const C = this.cu, i = this.cuIdx; this.cuIdx = (i + 1) % CRUMBS;
    C.p[i * 3] = x; C.p[i * 3 + 1] = y; C.p[i * 3 + 2] = z; C.v[i * 3] = vx; C.v[i * 3 + 1] = vy; C.v[i * 3 + 2] = vz;
    C.r[i * 3] = rand(0, 6.28); C.r[i * 3 + 1] = rand(0, 6.28); C.r[i * 3 + 2] = rand(0, 6.28); C.w[i * 3] = rand(-25, 25); C.w[i * 3 + 1] = rand(-25, 25); C.w[i * 3 + 2] = rand(-25, 25);
    C.s[i] = size; C.life[i] = life; C.st[i] = 1; C.b[i] = 0; C.g[i * 3] = NaN;
    this.cuMesh.setColorAt(i, _c.setHSL(0.44 + rand(-0.03, 0.03), rand(0.1, 0.22), rand(0.58, 0.8))); this.cuMesh.instanceColor.needsUpdate = true;
  }

  /** Einscheiben-Sicherheitsglas: die ganze Scheibe zerfällt auf einmal in Würfel; am Einschuss spritzen sie in Schussrichtung, sonst rieseln sie herab */
  tempered(poly, hx, hy, hz, dx, dy, dz, blast = false) {
    const n = poly.length, tri = []; let A = 0;
    for (let i = 1; i < n - 1; i++) { const a = _v.subVectors(poly[i], poly[0]), b = _w.subVectors(poly[i + 1], poly[0]), ar = a.cross(b).length() / 2; A += ar; tri.push([i, A]); }
    const cnt = Math.round(Math.min(190, Math.max(60, A * 520)));
    for (let k = 0; k < cnt; k++) {
      const r = Math.random() * A, t = tri.find((q) => q[1] >= r) || tri[tri.length - 1], i = t[0]; let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const P = poly[0], B = poly[i], Cc = poly[i + 1];
      const x = P.x + (B.x - P.x) * u + (Cc.x - P.x) * v, y = P.y + (B.y - P.y) * u + (Cc.y - P.y) * v, z = P.z + (B.z - P.z) * u + (Cc.z - P.z) * v;
      const d = Math.hypot(x - hx, y - hy, z - hz), sp = blast ? rand(2, 6) : Math.max(0, 3.2 - d * 14) * rand(0.6, 1.4) + rand(0, 0.35);
      this.crumb(x, y, z, dx * sp + rand(-0.25, 0.25), dy * sp + rand(-0.4, 0.15), dz * sp + rand(-0.25, 0.25), rand(0.005, 0.011), rand(35, 55));
    }
    if (G.audio) G.audio.breakSound('glass', hx, hy, hz);
  }

  // ---------------------------------------------------------------- Scherben
  /** Floatglasscheibe bricht. Rahmen: Ursprung O (Unterkante Mitte), Achsen r (waagrecht), u (hoch), n (Normale); Breite w, Höhe h, Dicke t.
   *  (ia, ib) = Einschlag in Scheibenkoordinaten, d = Schussrichtung (Welt), power: Wucht 0..1 */
  shatter(O, r, u, n, w, h, t, ia, ib, d, power = 0.5, blast = false) {
    const W2 = w / 2, nr = Math.round(rand(9, 14)), ang = [];
    for (let i = 0; i < nr; i++) ang.push((i + rand(0.2, 0.8)) / nr * Math.PI * 2 + rand(-0.1, 0.1));
    const rings = [0.032, rand(0.08, 0.13), rand(0.18, 0.28), rand(0.34, 0.5), rand(0.6, 0.85), 4];
    const R = ang.map(() => rings.map((x, k) => (k === rings.length - 1 ? x : x * rand(0.8, 1.22))));
    const P = (i, rr) => [ia + Math.cos(ang[i]) * rr, ib + Math.sin(ang[i]) * rr];
    const rect = (poly) => { let p = clipHalf(poly, 1, 0, W2); p = clipHalf(p, -1, 0, W2); p = clipHalf(p, 0, 1, h); p = clipHalf(p, 0, -1, 0); return p; };
    const qP = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(r, u, n));
    const cells = [];
    for (let i = 0; i < nr; i++) {
      const j = (i + 1) % nr;
      for (let k = 0; k < rings.length; k++) {
        const poly = k === 0 ? [ia, ib, ...P(i, R[i][0]), ...P(j, R[j][0])] : [...P(i, R[i][k - 1]), ...P(i, R[i][k]), ...P(j, R[j][k]), ...P(j, R[j][k - 1])];
        let c = rect(poly); if (c.length < 6) continue;
        if (polyArea(c) < 0) { const rv = []; for (let q = c.length / 2 - 1; q >= 0; q--) rv.push(c[q * 2], c[q * 2 + 1]); c = rv; }
        const A = polyArea(c); if (A < 2e-6) continue;
        if (k === 0) { cells.push({ c, A, crush: true }); continue; }
        if (A > 0.05) {   // große Stücke: ein Nebenriss quer durch
          const [cx, cy] = centroid(c), a = ang[i] + Math.PI / 2 + rand(-0.5, 0.5), ca = Math.cos(a), sa = Math.sin(a), cc = ca * cx + sa * cy;
          for (const half of [clipHalf(c, ca, sa, cc), clipHalf(c, -ca, -sa, -cc)]) { const ha = polyArea(half); if (half.length >= 6 && ha > 2e-6) cells.push({ c: half, A: ha }); }
        } else cells.push({ c, A });
      }
    }
    for (const cl of cells) {
      const [cx, cy] = centroid(cl.c), dist = Math.hypot(cx - ia, cy - ib);
      const wp = _v.copy(O).addScaledVector(r, cx).addScaledVector(u, cy);
      if (cl.crush) {   // zermahlener Kern: feiner Splitt fliegt in Schussrichtung aus
        for (let k = 0; k < 6; k++) this.crumb(wp.x + rand(-0.02, 0.02), wp.y + rand(-0.02, 0.02), wp.z + rand(-0.02, 0.02), d.x * rand(2, 6) + rand(-0.6, 0.6), d.y * rand(2, 6) + rand(-0.4, 0.6), d.z * rand(2, 6) + rand(-0.6, 0.6), rand(0.003, 0.007), rand(20, 40));
        continue;
      }
      const loc = []; for (let q = 0; q < cl.c.length; q += 2) loc.push(cl.c[q] - cx, cl.c[q + 1] - cy);
      const L = tidy(loc); if (L.length < 6) continue;
      // Anstoß: nahe am Loch drückt das Geschoss die Stücke hinaus, weiter außen fallen sie nur
      const push = blast ? power * rand(4, 9) / (1 + dist * 0.6) : (2.4 / (1 + dist * 8)) * (0.6 + power) + rand(0, 0.15);
      const v = new THREE.Vector3().copy(d).multiplyScalar(push).addScaledVector(n, rand(-0.2, 0.2) * (blast ? 0.3 : 1)).addScaledVector(r, rand(-0.12, 0.12)); v.y += rand(-0.05, 0.25);
      const tip = (Math.random() < 0.5 ? -1 : 1) * rand(1.5, 6) / Math.sqrt(1 + cl.A * 40), wv = new THREE.Vector3().copy(r).multiplyScalar(tip).addScaledVector(u, rand(-2, 2)).addScaledVector(n, rand(-1.5, 1.5));
      const edge = loc.some((_, q) => q % 2 === 0 && (Math.abs(cl.c[q]) > W2 - 0.002 || cl.c[q + 1] < 0.002 || cl.c[q + 1] > h - 0.002));
      let tRel = blast ? rand(0, 0.02) : rand(0, 0.03) + dist * rand(0.05, 0.22) + (1 - cy / h) * rand(0, 0.35);
      let life = 75;
      if (!blast && edge && cl.A < 0.025 && Math.random() < 0.3) { tRel = Infinity; life = 600; }   // Rest steckt im Rahmen fest
      this._piece(L, t, wp.clone(), qP.clone(), v, wv, tRel, life, cl.A);
    }
    this._flush();
    if (G.audio) G.audio.breakSound('glass', O.x + u.x * ib, O.y + ib, O.z);
  }

  _alloc() {
    if (this.free.length) return this.free.pop();
    let best = null; for (const pc of this.pieces) if (pc.state === 2 && (!best || pc.born < best.born)) best = pc;   // ältestes liegendes Stück weicht
    if (!best) for (const pc of this.pieces) if (!best || pc.born < best.born) best = pc;
    if (!best) return -1;
    this.pieces.splice(this.pieces.indexOf(best), 1); return best.slot;
  }
  _piece(L, t, p, q, v, w, tRel, life, A = Math.abs(polyArea(L))) {
    const slot = this._alloc(); if (slot < 0) return null;
    let R = 0; for (let i = 0; i < L.length; i += 2) R = Math.max(R, Math.hypot(L[i], L[i + 1]));
    const pc = { slot, L, n: L.length / 2, t, p, q, v, w, state: 0, tRel: G.time + tRel, life, A, R, splits: 0, bounces: 0, born: G.time, gy: NaN, gx: 0, gz: 0 };
    this.pieces.push(pc); this._wipe(slot); this._write(pc, 1, true); return pc;
  }
  _wipe(slot) { this.pos.array.fill(0, slot * VPS * 3, (slot + 1) * VPS * 3); this._mark(slot); }
  _mark(slot, col = false) { const d = col ? this.cdirty : this.dirty; if (slot < d[0]) d[0] = slot; if (slot > d[1]) d[1] = slot; }
  /** Scherbe in ihren Pufferplatz schreiben: Ober- und Unterseite (fast klar), Bruchkanten (grünlich, kräftiger – so sieht man die Risse) */
  _write(pc, f = 1, cols = false) {
    const P = this.pos.array, N = this.nor.array, C = this.col.array, n = pc.n, L = pc.L, h = pc.t / 2, b = pc.slot * VPS; let k = b;
    _m.makeRotationFromQuaternion(pc.q); const e = _m.elements, px = pc.p.x, py = pc.p.y, pz = pc.p.z;
    const X = (a, c, z) => px + e[0] * a + e[4] * c + e[8] * z, Y = (a, c, z) => py + e[1] * a + e[5] * c + e[9] * z, Zz = (a, c, z) => pz + e[2] * a + e[6] * c + e[10] * z;
    const put = (a, c, z, nx, ny, nz, rgba) => {
      a *= f; c *= f; P[k * 3] = X(a, c, z); P[k * 3 + 1] = Y(a, c, z); P[k * 3 + 2] = Zz(a, c, z);
      N[k * 3] = e[0] * nx + e[4] * ny + e[8] * nz; N[k * 3 + 1] = e[1] * nx + e[5] * ny + e[9] * nz; N[k * 3 + 2] = e[2] * nx + e[6] * ny + e[10] * nz;
      if (cols) { C[k * 4] = rgba[0]; C[k * 4 + 1] = rgba[1]; C[k * 4 + 2] = rgba[2]; C[k * 4 + 3] = rgba[3]; }
      k++;
    };
    // Fläche fast klar; entlang der Bruchkante ein schmaler heller Saum (dort bricht sich das Licht – so sieht man Risse und liegende Scherben); Kante grünlich
    const FACE = [0.035, 0.055, 0.05, 0.17], RIM = [0.5, 0.64, 0.6, 0.62], EDGE = [0.3, 0.5, 0.43, 0.85];
    const I = pc.I || (pc.I = L.map((v, q) => { const x = L[q - (q & 1)], y = L[q - (q & 1) + 1], r = Math.hypot(x, y) || 1, k = Math.max(0.45, 1 - 0.0035 / r); return v * k; }));
    for (let i = 1; i < n - 1; i++) { put(I[0], I[1], h, 0, 0, 1, FACE); put(I[i * 2], I[i * 2 + 1], h, 0, 0, 1, FACE); put(I[i * 2 + 2], I[i * 2 + 3], h, 0, 0, 1, FACE); }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      put(L[i * 2], L[i * 2 + 1], h, 0, 0, 1, RIM); put(L[j * 2], L[j * 2 + 1], h, 0, 0, 1, RIM); put(I[j * 2], I[j * 2 + 1], h, 0, 0, 1, FACE);
      put(L[i * 2], L[i * 2 + 1], h, 0, 0, 1, RIM); put(I[j * 2], I[j * 2 + 1], h, 0, 0, 1, FACE); put(I[i * 2], I[i * 2 + 1], h, 0, 0, 1, FACE);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = L[i * 2], ay = L[i * 2 + 1], bx = L[j * 2], by = L[j * 2 + 1], el = Math.hypot(bx - ax, by - ay) || 1, nx = (by - ay) / el, ny = -(bx - ax) / el;
      put(ax, ay, h, nx, ny, 0, EDGE); put(ax, ay, -h, nx, ny, 0, EDGE); put(bx, by, -h, nx, ny, 0, EDGE);
      put(ax, ay, h, nx, ny, 0, EDGE); put(bx, by, -h, nx, ny, 0, EDGE); put(bx, by, h, nx, ny, 0, EDGE);
    }
    this._mark(pc.slot); if (cols) this._mark(pc.slot, true);
  }
  _flush() {
    const d = this.dirty, c = this.cdirty;
    if (d[1] >= 0) { for (const a of [this.pos, this.nor]) { a.clearUpdateRanges(); a.addUpdateRange(d[0] * VPS * 3, (d[1] - d[0] + 1) * VPS * 3); a.needsUpdate = true; } d[0] = Infinity; d[1] = -1; }
    if (c[1] >= 0) { this.col.clearUpdateRanges(); this.col.addUpdateRange(c[0] * VPS * 4, (c[1] - c[0] + 1) * VPS * 4); this.col.needsUpdate = true; c[0] = Infinity; c[1] = -1; }
  }

  /** Scherbe schlägt hart auf: entlang einer Linie nahe der Mitte in zwei Stücke, die abspringen */
  _split(pc, g) {
    const a = rand(0, Math.PI), ca = Math.cos(a), sa = Math.sin(a), off = rand(-0.2, 0.2) * pc.R, vs = Math.abs(pc.v.y);
    const halves = [clipHalf(pc.L, ca, sa, off), clipHalf(pc.L, -ca, -sa, -off)].filter((hp) => hp.length >= 6 && Math.abs(polyArea(hp)) > 4e-6);
    if (halves.length < 2) return false;
    const idx = this.pieces.indexOf(pc); if (idx >= 0) this.pieces.splice(idx, 1); this.free.push(pc.slot); this._wipe(pc.slot);
    for (const hp of halves) {
      const [cx, cy] = centroid(hp), L = []; for (let i = 0; i < hp.length; i += 2) L.push(hp[i] - cx, hp[i + 1] - cy);
      const T = tidy(L); if (T.length < 6) continue;
      const p = pc.p.clone().add(_v.set(cx, cy, 0).applyQuaternion(pc.q)); p.y = Math.max(p.y, g + pc.R * 0.5);
      const v = new THREE.Vector3(pc.v.x * 0.35 + rand(-0.6, 0.6), vs * rand(0.12, 0.3), pc.v.z * 0.35 + rand(-0.6, 0.6)), w = new THREE.Vector3(rand(-9, 9), rand(-4, 4), rand(-9, 9));
      const np = this._piece(T, pc.t, p, pc.q.clone(), v, w, 0, pc.life); if (np) { np.splits = pc.splits + 1; np.state = 1; np.bounces = 1; }
    }
    for (let k = 0; k < 4; k++) this.crumb(pc.p.x, g + 0.01, pc.p.z, rand(-0.8, 0.8), rand(0.3, 1.2), rand(-0.8, 0.8), rand(0.003, 0.006), 30);
    return true;
  }
  _settle(pc, g) {
    _n.set(0, 0, 1).applyQuaternion(pc.q); _q2.setFromUnitVectors(_n, _n.y >= 0 ? UP : DOWN); pc.q.premultiply(_q2);
    pc.p.y = g + pc.t / 2 + 0.0015; pc.v.set(0, 0, 0); pc.w.set(0, 0, 0); pc.state = 2;
  }
  _tink(x, y, z) { if (G.audio && G.audio.glassTink && G.time > this.tinkT) { this.tinkT = G.time + 0.03; G.audio.glassTink(x, y, z); } }

  /** Explosion: steckengebliebene Reste im Umkreis lösen sich */
  blast(x, y, z, radius) {
    for (const pc of this.pieces) if (pc.state === 0 && pc.p.distanceTo(_v.set(x, y, z)) < radius) { pc.tRel = G.time; pc.v.set(pc.p.x - x, pc.p.y - y + 0.5, pc.p.z - z).normalize().multiplyScalar(rand(2, 5)); }
  }

  update(dt) {
    if (dt <= 0) return;
    const W = G.world, now = G.time;
    // ---- Scherben
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const pc = this.pieces[i];
      pc.life -= dt;
      if (pc.life <= 0) { this.pieces.splice(i, 1); this.free.push(pc.slot); this._wipe(pc.slot); continue; }
      if (pc.state === 2) { if (pc.life < 2) this._write(pc, pc.life / 2); continue; }
      if (pc.state === 0) { if (now < pc.tRel) continue; pc.state = 1; }
      const v = pc.v, p = pc.p;
      v.y -= 9.81 * dt;
      _n.set(0, 0, 1).applyQuaternion(pc.q);
      const vn = v.dot(_n); v.addScaledVector(_n, -vn * Math.min(1, 2.2 * dt));   // flache Platte: Luft bremst quer zur Fläche stärker (Flattern)
      v.multiplyScalar(1 - 0.12 * dt);
      p.addScaledVector(v, dt);
      const wl = pc.w.length(); if (wl > 1e-4) { _q2.setFromAxisAngle(_w.copy(pc.w).divideScalar(wl), wl * dt); pc.q.premultiply(_q2); pc.w.multiplyScalar(1 - 0.25 * dt); }
      if (W) {
        if (!(pc.gy === pc.gy) || Math.abs(p.x - pc.gx) + Math.abs(p.z - pc.gz) > 0.08) { pc.gy = W.groundHeight(p.x, p.z, p.y + 0.04, 0); pc.gx = p.x; pc.gz = p.z; }
        const g = pc.gy, ext = pc.R * Math.sqrt(Math.max(0, 1 - _n.y * _n.y)) + pc.t / 2;
        if (p.y - ext <= g) {
          const vs = -v.y;
          if (vs > 2.3 && pc.A > 0.0012 && pc.splits < 2 && this._split(pc, g)) { this._tink(p.x, g, p.z); continue; }
          if (vs > 1.3 && pc.bounces < 1) { pc.bounces++; v.set(v.x * 0.4, vs * 0.16, v.z * 0.4); pc.w.multiplyScalar(0.4); p.y = g + ext; this._tink(p.x, g, p.z); }
          else { this._settle(pc, g); if (vs > 0.8) this._tink(p.x, g, p.z); }
        }
      }
      this._write(pc);
    }
    this._flush();
    // ---- Krümel
    const C = this.cu; let dirty = false;
    for (let i = 0; i < CRUMBS; i++) {
      const st = C.st[i]; if (!st) continue;
      C.life[i] -= dt; const i3 = i * 3;
      if (C.life[i] <= 0) { C.st[i] = 0; this.cuMesh.setMatrixAt(i, ZERO); dirty = true; continue; }
      if (st === 2 && C.life[i] > 1.5) continue;
      if (st === 1) {
        C.v[i3 + 1] -= 9.81 * dt; const dr = 1 - 0.5 * dt; C.v[i3] *= dr; C.v[i3 + 2] *= dr;
        C.p[i3] += C.v[i3] * dt; C.p[i3 + 1] += C.v[i3 + 1] * dt; C.p[i3 + 2] += C.v[i3 + 2] * dt;
        C.r[i3] += C.w[i3] * dt; C.r[i3 + 1] += C.w[i3 + 1] * dt; C.r[i3 + 2] += C.w[i3 + 2] * dt;
        if (W) {
          if (!(C.g[i3] === C.g[i3]) || Math.abs(C.p[i3] - C.g[i3 + 1]) + Math.abs(C.p[i3 + 2] - C.g[i3 + 2]) > 0.1) { C.g[i3] = W.groundHeight(C.p[i3], C.p[i3 + 2], C.p[i3 + 1] + 0.03, 0); C.g[i3 + 1] = C.p[i3]; C.g[i3 + 2] = C.p[i3 + 2]; }
          const half = C.s[i] * 0.5;
          if (C.p[i3 + 1] - half < C.g[i3]) {
            C.p[i3 + 1] = C.g[i3] + half;
            if (Math.abs(C.v[i3 + 1]) > 1.0 && C.b[i] < 2) { C.b[i]++; C.v[i3 + 1] *= -0.25; C.v[i3] *= 0.45; C.v[i3 + 2] *= 0.45; C.w[i3] *= 0.5; C.w[i3 + 2] *= 0.5; }
            else { C.st[i] = 2; C.r[i3] = Math.round(C.r[i3] / 1.5708) * 1.5708; C.r[i3 + 2] = Math.round(C.r[i3 + 2] / 1.5708) * 1.5708; }
          }
        }
      }
      const f = Math.min(1, C.life[i] / 1.5) * C.s[i];
      _e.set(C.r[i3], C.r[i3 + 1], C.r[i3 + 2]); _q.setFromEuler(_e);
      _m.compose(_v.set(C.p[i3], C.p[i3 + 1], C.p[i3 + 2]), _q, _s.set(f, f * 0.8, f * 1.1)); this.cuMesh.setMatrixAt(i, _m); dirty = true;
    }
    if (dirty) this.cuMesh.instanceMatrix.needsUpdate = true;
  }
}
