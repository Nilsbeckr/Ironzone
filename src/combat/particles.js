import * as THREE from 'three';
import { G } from '../core/context.js';

// Weiche Billboard-Partikel (Rauch, Staub, Feuer) – instanziert, zur Kamera ausgerichtet, mit Nebel.

function canvasTex(draw, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const TEX = {};
export function makeTextures() {
  if (TEX.smoke) return TEX;
  // Rauch: gewellte Wolke aus Wertrauschen (4 Oktaven) mit weichem, ausgefranstem Rand statt runder Kleckse
  TEX.smoke = canvasTex((x, s) => {
    const N = 16, grid = Array.from({ length: 4 }, (_, o) => { const n = N << o, g = new Float32Array((n + 1) * (n + 1)); for (let i = 0; i < g.length; i++) g[i] = Math.random(); return { n, g }; });
    const val = ({ n, g }, u, v) => { const X = u * n, Y = v * n, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), i = y0 * (n + 1) + x0;
      return (g[i] * (1 - sx) + g[i + 1] * sx) * (1 - sy) + (g[i + n + 1] * (1 - sx) + g[i + n + 2] * sx) * sy; };
    const img = x.createImageData(s, s), d = img.data;
    for (let py = 0; py < s; py++) for (let px = 0; px < s; px++) {
      const u = px / s, v = py / s; let f = 0, a = 0.5;
      for (const o of grid) { f += val(o, u, v) * a; a *= 0.5; }
      const r = Math.hypot(u - 0.5, v - 0.5) * 2, edge = Math.max(0, 1 - r * (0.85 + f * 0.55));
      const al = Math.pow(edge, 1.3) * (0.45 + f * 0.9);
      const k = (py * s + px) * 4, sh = 205 + f * 50;   // dichtere Stellen etwas heller (vom Licht getroffen), dünne etwas grauer
      d[k] = d[k + 1] = d[k + 2] = Math.min(255, sh); d[k + 3] = Math.min(255, al * 255);
    }
    x.putImageData(img, 0, 0);
  });
  TEX.fire = canvasTex((x, s) => {
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,230,180,.85)'); g.addColorStop(0.6, 'rgba(255,150,60,.25)'); g.addColorStop(1, 'rgba(255,80,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
  });
  TEX.hole = canvasTex((x, s) => {   // Einschussloch: ausgefranster schwarzer Kern, aufgeworfener Kraterrand, grauer Abstreifring, feine Risse
    const c = s / 2, rnd = (a, b) => a + Math.random() * (b - a);
    const jag = (r0, dr, n) => { x.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, r = r0 + rnd(-dr, dr); i ? x.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r) : x.moveTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } x.closePath(); };
    let g = x.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, 'rgba(70,62,54,.55)'); g.addColorStop(0.45, 'rgba(80,72,64,.3)'); g.addColorStop(0.75, 'rgba(90,82,74,.1)'); g.addColorStop(1, 'rgba(90,80,70,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    for (let i = 0; i < 160; i++) { const a = rnd(0, 6.28), r = s * rnd(0.12, 0.42); x.fillStyle = `rgba(${Math.random() < 0.5 ? '30,26,22' : '200,190,175'},${rnd(0.08, 0.3) * (1 - r / s * 2)})`; x.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, rnd(1, 2.5), rnd(1, 2.5)); }
    x.strokeStyle = 'rgba(25,20,16,.6)';
    for (let i = 0; i < 9; i++) { let a = rnd(0, 6.28), r = s * 0.1, px = c + Math.cos(a) * r, py = c + Math.sin(a) * r; x.lineWidth = rnd(0.8, 1.8); x.beginPath(); x.moveTo(px, py);
      const L = s * rnd(0.16, 0.36); for (let k = 0; k < 4; k++) { a += rnd(-0.35, 0.35); r += L / 4; px = c + Math.cos(a) * r; py = c + Math.sin(a) * r; x.lineTo(px, py); } x.stroke(); }
    g = x.createRadialGradient(c, c, s * 0.08, c, c, s * 0.24); g.addColorStop(0, 'rgba(40,34,28,.95)'); g.addColorStop(0.6, 'rgba(110,100,90,.55)'); g.addColorStop(1, 'rgba(160,150,140,0)');
    x.fillStyle = g; jag(s * 0.22, s * 0.035, 22); x.fill();
    x.fillStyle = 'rgba(8,6,5,1)'; jag(s * 0.095, s * 0.022, 16); x.fill();
    g = x.createRadialGradient(c - s * 0.02, c - s * 0.02, 0, c, c, s * 0.08); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(14,11,9,1)'); x.fillStyle = g; jag(s * 0.07, s * 0.012, 12); x.fill();
  }, 128);
  TEX.blood = canvasTex((x, s) => { // Blutspritzer: Kern, Ausläufer, Tropfen (weiß, wird eingefärbt)
    const c = s / 2;
    const blob = (cx, cy, r, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.75, `rgba(255,255,255,${a * 0.9})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
    for (let i = 0; i < 9; i++) blob(c + (Math.random() - 0.5) * s * 0.18, c + (Math.random() - 0.5) * s * 0.18, s * (0.1 + Math.random() * 0.1), 0.9);
    for (let i = 0; i < 10; i++) { // Ausläufer in Spritzrichtung (oben)
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6, L = s * (0.18 + Math.random() * 0.26);
      for (let k = 0; k < 6; k++) { const t = k / 6; blob(c + Math.cos(a) * L * t, c + Math.sin(a) * L * t, s * 0.035 * (1 - t * 0.6), 0.85); }
      blob(c + Math.cos(a) * L * 1.1, c + Math.sin(a) * L * 1.1, s * (0.012 + Math.random() * 0.018), 0.9);
    }
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = s * (0.14 + Math.random() * 0.34); blob(c + Math.cos(a) * r, c + Math.sin(a) * r, s * (0.006 + Math.random() * 0.016), 0.85); }
  }, 128);
  TEX.pool = canvasTex((x, s) => { // Blutlache: weicher, leicht unregelmäßiger Rand
    const c = s / 2;
    for (let i = 0; i < 14; i++) { const cx = c + (Math.random() - 0.5) * s * 0.3, cy = c + (Math.random() - 0.5) * s * 0.3, r = s * (0.2 + Math.random() * 0.14);
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.8, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
  }, 128);
  TEX.chip = canvasTex((x, s) => { // abgeplatzte Stelle: heller, kantig ausgebrochener Krater mit Splittern am Rand
    const c = s / 2, rnd = (a, b) => a + Math.random() * (b - a);
    const poly = (cx, cy, r0, dr, n) => { x.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2 + rnd(-0.12, 0.12), r = r0 * rnd(1 - dr, 1 + dr); i ? x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); };
    x.filter = 'blur(0.7px)';   // Kanten nicht scherenschnittartig
    x.fillStyle = 'rgba(255,255,255,.3)'; poly(c, c, s * 0.4, 0.3, 23); x.fill();   // feiner Abrieb ganz außen
    x.fillStyle = 'rgba(255,255,255,1)'; poly(c, c, s * 0.31, 0.32, 19); x.fill();
    for (let i = 0; i < 5; i++) { const a = rnd(0, 6.28), r = s * rnd(0.3, 0.42); x.fillStyle = 'rgba(255,255,255,.9)'; poly(c + Math.cos(a) * r, c + Math.sin(a) * r, s * rnd(0.025, 0.06), 0.35, 5); x.fill(); }
    // Kraterwand: zur Mitte dunkler, Schattenkante oben links (Licht von oben)
    let g = x.createRadialGradient(c + s * 0.02, c + s * 0.03, 0, c, c, s * 0.24); g.addColorStop(0, 'rgba(95,82,70,1)'); g.addColorStop(0.55, 'rgba(165,150,135,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; poly(c, c, s * 0.24, 0.3, 15); x.fill();
    for (let i = 0; i < 220; i++) { const a = rnd(0, 6.28), r = s * Math.sqrt(Math.random()) * 0.36; x.fillStyle = Math.random() < 0.5 ? `rgba(120,108,96,${rnd(0.1, 0.35)})` : `rgba(255,255,255,${rnd(0.1, 0.3)})`; x.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, rnd(1, 2.2), rnd(1, 2.2)); }
    x.filter = 'none';
    g = x.createRadialGradient(c, c, 0, c, c, s * 0.07); g.addColorStop(0, 'rgba(40,32,26,1)'); g.addColorStop(1, 'rgba(80,70,60,0)'); x.fillStyle = g; x.fillRect(c - s * 0.07, c - s * 0.07, s * 0.14, s * 0.14);
  }, 128);
  TEX.scorch = canvasTex((x, s) => {
    for (let i = 0; i < 30; i++) {
      const r = s * (0.1 + Math.random() * 0.25), a = Math.random() * 6.28, d = Math.random() * s * 0.25, cx = s / 2 + Math.cos(a) * d, cy = s / 2 + Math.sin(a) * d;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, 'rgba(15,12,10,.35)'); g.addColorStop(1, 'rgba(15,12,10,0)');
      x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
    }
  });
  return TEX;
}

const VERT = `
attribute vec3 iPos; attribute vec4 iCol; attribute vec3 iSR;
varying float vGlut; varying vec2 vUv; varying vec4 vCol; varying float vDepth; varying vec2 vOff;
void main() {
  vUv = uv; vCol = iCol; vGlut = iSR.z;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float c = cos(iSR.y), s = sin(iSR.y);
  vOff = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
  mv.xy += vOff * iSR.x;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform sampler2D map; uniform vec3 fogCol, uSunV, uSunCol; uniform float fogNear, fogFar, uAdd;
varying float vGlut; varying vec2 vUv; varying vec4 vCol; varying float vDepth; varying vec2 vOff;
void main() {
  vec4 t = texture2D(map, vUv);
  float a = t.a * vCol.a * smoothstep(0.15, 1.2, vDepth);
  if (a < 0.004) discard;
  vec3 col = vCol.rgb * t.rgb;
  if (uAdd < 0.5) {
    // Licht: zur Sonne hin heller, abgewandt grauer; gegen die Sonne gesehen leuchtet dünner Rauch auf (Vorwärtsstreuung)
    float side = dot(vOff * 2.0, normalize(uSunV.xy + 1e-4)) * length(uSunV.xy);
    float lit = 0.74 + 0.3 * clamp(side, -1.0, 1.0) + pow(max(0.0, -uSunV.z), 6.0) * (1.0 - t.a) * 0.6;
    col *= lit * mix(vec3(1.0), uSunCol, 0.25);
    if (vGlut > 0.004) {   // brennendes Gas: dichte Ballen glühen am längsten, dazwischen zieht schon schwarzer Ruß durch
      float f = clamp((t.r - 0.61) / 0.39, 0.0, 1.0), m = smoothstep(0.0, 0.42, vGlut * 1.45 - f * 0.95), h = clamp(vGlut * m * 1.15 + (0.5 - f) * 0.3, 0.0, 1.0);
      vec3 feuer = mix(vec3(0.75, 0.10, 0.012), mix(vec3(1.0, 0.34, 0.06), vec3(1.0, 0.72, 0.36), smoothstep(0.5, 1.0, h)), smoothstep(0.1, 0.55, h)) * (0.35 + 2.1 * h * h);
      col = mix(col, feuer, m); a = mix(a, min(1.0, a * 1.5), m); }
  }
  float fk = abs(fogNear) * vDepth; float f = 1.0 - exp(fogNear > 0.0 ? -fk * fk : -fk);   // fogNear = Dunstdichte (siehe world/sky.js)
  col = mix(col, fogCol * (1.0 - uAdd), f);
  a *= 1.0 - f * uAdd;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class SoftParticles {
  constructor(scene, tex, additive, cap = 1500) {
    this.cap = cap; this.list = [];
    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.sr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.pos); g.setAttribute('iCol', this.col); g.setAttribute('iSR', this.sr);
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, fogCol: { value: new THREE.Color(0xcccccc) }, fogNear: { value: 50 }, fogFar: { value: 300 }, uAdd: { value: additive ? 1 : 0 }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 3 : 2;
    scene.add(this.mesh); this.geo = g;
  }
  clear() { this.list.length = 0; this.geo.instanceCount = 0; }
  /** p: {x,y,z,vx,vy,vz,size,grow,life,color(THREE.Color),alpha,rot,spin,drag,buoy,block,glut} – glut: so viele Sekunden brennt die Schwade, bevor sie zu Rauch wird */
  spawn(p) {
    if (this.list.length >= this.cap) this.list.shift();
    p.age = 0; p.rot = p.rot ?? Math.random() * 6.28; p.spin = p.spin ?? (Math.random() - 0.5) * 0.6;
    p.drag = p.drag ?? 0.6; p.buoy = p.buoy ?? 0; p.grow = p.grow ?? 0; p.alpha = p.alpha ?? 1; p.fadeIn = p.fadeIn ?? 0.08;
    this.list.push(p);
    return p;
  }
  update(dt) {
    const L = this.list, W = G.wind;
    if (G.scene && G.scene.fog) { const f = G.scene.fog; this.mat.uniforms.fogCol.value.copy(f.color); this.mat.uniforms.fogNear.value = f.near; this.mat.uniforms.fogFar.value = f.far; }
    if (G.atmo && G.camera) { this.mat.uniforms.uSunV.value.copy(G.atmo.sunDir).transformDirection(G.camera.matrixWorldInverse); if (G.atmo.sunCol) { const c = G.atmo.sunCol; const m = Math.max(c.r, c.g, c.b) || 1; this.mat.uniforms.uSunCol.value.setRGB(c.r / m, c.g / m, c.b / m); } }
    let n = 0;
    for (let i = L.length - 1; i >= 0; i--) { const p = L[i]; p.age += dt; if (p.age >= p.life) { L[i] = L[L.length - 1]; L.pop(); } }
    const P = this.pos.array, C = this.col.array, S = this.sr.array;
    for (const p of L) {
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx = (p.vx + (W.x * 0.3 - p.vx) * 0.0) * d + W.x * 0.12 * dt; p.vz = p.vz * d + W.z * 0.12 * dt; p.vy = p.vy * d + p.buoy * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      const t = p.age / p.life;
      const a = p.alpha * Math.min(1, p.age / p.fadeIn) * (1 - t) * (1 - t * 0.3);
      const size = p.size + p.grow * Math.sqrt(t);
      if (a < 0.012) continue;   // so gut wie unsichtbar: nicht zeichnen
      P[n * 3] = p.x; P[n * 3 + 1] = p.y; P[n * 3 + 2] = p.z;
      C[n * 4] = p.color.r; C[n * 4 + 1] = p.color.g; C[n * 4 + 2] = p.color.b; C[n * 4 + 3] = a;
      S[n * 3] = size; S[n * 3 + 1] = p.rot; S[n * 3 + 2] = p.glut ? Math.max(0, 1 - p.age / p.glut) : 0;
      n++;
    }
    this.geo.instanceCount = n;
    if (n || this.war) for (const [q, k] of [[this.pos, 3], [this.col, 4], [this.sr, 3]]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * k); q.needsUpdate = true; } this.war = n;   // nur belegte Plätze übertragen
  }
}
