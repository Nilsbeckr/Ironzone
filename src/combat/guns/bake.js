import * as THREE from 'three';

// Umgebungsverdeckung je Eckpunkt („gebackenes AO“) für die Waffenmodelle, einmalig auf der Grafikkarte berechnet:
// Das ganze Modell wird aus N Richtungen (gleichmäßig über die Kugel) als Tiefenbild gezeichnet; dann prüft ein Punkte-Durchgang für
// jeden Eckpunkt, ob er aus dieser Richtung sichtbar ist (Schattentest mit 4 Proben), gewichtet mit dem Kosinus zur Normale, und
// addiert das in eine Gleitkomma-Textur (ein Bildpunkt pro Eckpunkt). Ergebnis: Ritzen, Fugen, Innenkanten und verdeckte Teile
// werden dunkler – das, was eine Waffe in der Ego-Ansicht ohne Schattenwurf am stärksten „echt“ aussehen lässt.

let R = null, DEPTH = null, PTS = null;
const cache = new Map();

function renderer() {
  if (R) return R;
  const c = document.createElement('canvas'); c.width = c.height = 4;
  R = new THREE.WebGLRenderer({ canvas: c, antialias: false, alpha: false, powerPreference: 'high-performance' });
  R.setPixelRatio(1); R.autoClear = false;
  DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking, side: THREE.DoubleSide });
  PTS = new THREE.ShaderMaterial({
    uniforms: { depthTex: { value: null }, sm: { value: new THREE.Matrix4() }, dir: { value: new THREE.Vector3() }, W: { value: 1 }, H: { value: 1 }, bias: { value: 0.002 }, texel: { value: 1 / 512 } },
    vertexShader: `uniform sampler2D depthTex; uniform mat4 sm; uniform vec3 dir; uniform float W, H, bias, texel;
      attribute vec3 nrm; attribute float vid; varying vec2 vOut;
      void main() {
        float x = mod(vid, W), y = floor(vid / W);
        gl_Position = vec4((x + 0.5) / W * 2.0 - 1.0, (y + 0.5) / H * 2.0 - 1.0, 0.0, 1.0); gl_PointSize = 1.0;
        float ndl = dot(nrm, dir);
        if (ndl <= 0.0) { vOut = vec2(0.0); return; }
        vec4 sp = sm * vec4(position + nrm * bias + dir * bias * 0.5, 1.0);
        vec3 c = sp.xyz / sp.w * 0.5 + 0.5;
        float vis = 0.0;
        for (int i = 0; i < 4; i++) {
          vec2 o = vec2(i == 1 ? 1.0 : i == 2 ? -1.0 : 0.0, i == 0 ? 1.0 : i == 3 ? -1.0 : 0.0) * texel * 0.75;
          float d = 1.0 - texture2D(depthTex, c.xy + o).r;
          vis += c.z <= d + 0.0015 ? 0.25 : 0.0;
        }
        vOut = vec2(vis * ndl, ndl);
      }`,
    fragmentShader: 'varying vec2 vOut; void main() { gl_FragColor = vec4(vOut, 0.0, 1.0); }',
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    depthTest: false, depthWrite: false,
  });
  return R;
}

/** Fibonacci-Kugel: n gleichmäßig verteilte Richtungen */
function dirs(n) {
  const out = [], ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = i * ga; out.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
  return out;
}

/** AO für alle Meshes unter root berechnen und als Attribut 'ao' (0..1) speichern. key = Cache-Schlüssel (gleiches Modell -> gleiche Werte) */
export function bakeAO(root, key = null, n = 72, cachedOnly = false) {
  const meshes = [];
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse((o) => { if (o.isMesh && o.geometry.attributes.position && o.geometry.attributes.ao) meshes.push(o); });
  if (!meshes.length) return;
  if (key && cache.has(key)) {
    const arrs = cache.get(key);
    if (arrs.length === meshes.length && arrs.every((a, i) => a.length === meshes[i].geometry.attributes.ao.count)) {
      meshes.forEach((m, i) => { m.geometry.attributes.ao.array.set(arrs[i]); m.geometry.attributes.ao.needsUpdate = true; });
      return;
    }
  }
  if (cachedOnly) return;
  let r;
  try { r = renderer(); } catch (e) { return; }
  // Verdecker-Szene (nur undurchsichtige Teile) und Abtastpunkte (alle Eckpunkte in Modellkoordinaten)
  const occ = new THREE.Scene(), box = new THREE.Box3();
  let N = 0;
  const rel = meshes.map((m) => { const M = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld); N += m.geometry.attributes.position.count; return M; });
  meshes.forEach((m, i) => {
    if (m.material.transparent || m.material.isMeshBasicMaterial) return;
    const o = new THREE.Mesh(m.geometry, DEPTH); o.matrixAutoUpdate = false; o.matrix.copy(rel[i]); o.matrixWorld.copy(rel[i]); occ.add(o);
    m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(rel[i]));
  });
  const W = Math.ceil(Math.sqrt(N)), H = Math.ceil(N / W);
  const pos = new Float32Array(N * 3), nrm = new Float32Array(N * 3), vid = new Float32Array(N), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let k = 0;
  meshes.forEach((m, i) => {
    const P = m.geometry.attributes.position, Nn = m.geometry.attributes.normal; nm.getNormalMatrix(rel[i]);
    for (let j = 0; j < P.count; j++, k++) {
      v.fromBufferAttribute(P, j).applyMatrix4(rel[i]); pos.set([v.x, v.y, v.z], k * 3);
      if (Nn) v.fromBufferAttribute(Nn, j).applyMatrix3(nm).normalize(); else v.set(0, 1, 0);
      nrm.set([v.x, v.y, v.z], k * 3); vid[k] = k;
    }
  });
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('nrm', new THREE.BufferAttribute(nrm, 3)); pg.setAttribute('vid', new THREE.BufferAttribute(vid, 1));
  const pts = new THREE.Points(pg, PTS); pts.frustumCulled = false;
  const ps = new THREE.Scene(); ps.add(pts);
  const sph = box.getBoundingSphere(new THREE.Sphere()), rad = sph.radius * 1.02, res = rad > 0.5 ? 1024 : 768;
  const depthRT = new THREE.WebGLRenderTarget(res, res, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
  const accRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const cam = new THREE.OrthographicCamera(-rad, rad, rad, -rad, 0.001, rad * 4);
  const U = PTS.uniforms; U.depthTex.value = depthRT.texture; U.W.value = W; U.H.value = H; U.texel.value = 1 / res; U.bias.value = Math.max(0.0012, rad * 2 / res * 1.2);
  r.setClearColor(0x000000, 0); r.setRenderTarget(accRT); r.clear(true, false, false);
  for (const d of dirs(n)) {
    cam.position.copy(sph.center).addScaledVector(d, rad * 2); cam.up.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0); cam.lookAt(sph.center); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    r.setClearColor(0x000000, 1); r.setRenderTarget(depthRT); r.clear(); r.render(occ, cam);
    U.sm.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); U.dir.value.copy(d);
    r.setRenderTarget(accRT); r.render(ps, cam);
  }
  const buf = new Uint16Array(W * H * 4);
  r.readRenderTargetPixels(accRT, 0, 0, W, H, buf);
  r.setRenderTarget(null);
  const arrs = [];
  k = 0;
  for (const m of meshes) {
    const A = m.geometry.attributes.ao, a = A.array;
    for (let j = 0; j < A.count; j++, k++) {
      const s = THREE.DataUtils.fromHalfFloat(buf[k * 4]), w = THREE.DataUtils.fromHalfFloat(buf[k * 4 + 1]);
      a[j] = w > 1e-4 ? Math.min(1, Math.pow(s / w, 0.8) * 1.04) : 1;
    }
    A.needsUpdate = true; arrs.push(a.slice());
  }
  if (key) cache.set(key, arrs);
  depthRT.dispose(); accRT.dispose(); pg.dispose();
}
