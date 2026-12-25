import * as THREE from 'three';
import { makeRng } from '../core/utils.js';

// Stadt rings um ein Hochhaus (Bürokarte): Straßenraster, Gehwege, Häuserblöcke aus Quadern, deren Fassaden
// im Shader entstehen (Geschosse, Fensterbänder, Lochfassaden, Klinker, Ladenzone im Erdgeschoss, Glas spiegelt den Himmel,
// einzelne Fenster sind beleuchtet), Dachaufbauten und Autos. Alles nur Bild (keine Kollision), ein Zeichenaufruf je Art.
// stil: 0 Lochfassade Beton, 1 Glasturm (Bandfenster), 2 Klinker, 3 Rasterfassade, 4 ohne Fenster (Aufbauten), 5 Auto

const FRAG_COMMON = `
varying vec3 vWP; varying vec3 vWN; varying vec2 vStil; uniform float uBase;
float hs(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;

function material() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBase = { value: m.userData.base ?? 0 };
    sh.vertexShader = 'attribute vec2 aStil; varying vec3 vWP; varying vec3 vWN; varying vec2 vStil;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { mat4 im = modelMatrix * instanceMatrix; vWP = (im * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(im) * objectNormal); vStil = aStil; }`);
    sh.fragmentShader = FRAG_COMMON + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 N = normalize(vWN); float st = vStil.x, dach = step(0.6, N.y), win = 0.0, licht = 0.0, rah = 0.0;
      float u = abs(N.x) > 0.5 ? vWP.z : vWP.x, v = vWP.y - uBase;
      if (st < 3.5 && dach < 0.5) {
        float ww = st < 0.5 ? 1.7 : st < 1.5 ? 1.5 : st < 2.5 ? 1.45 : 2.4, fh = st < 1.5 ? 3.6 : 3.3;
        float rx = st < 0.5 ? 0.58 : st < 1.5 ? 0.97 : st < 2.5 ? 0.5 : 0.8, y0 = st < 0.5 ? 0.3 : st < 1.5 ? 0.06 : st < 2.5 ? 0.3 : 0.18, y1 = st < 1.5 ? 0.93 : 0.84;
        vec2 c = vec2(floor(u / ww), floor(v / fh)), f = vec2(fract(u / ww), fract(v / fh));
        float laden = step(v, 4.6);
        if (laden > 0.5) { c.y = -1.0; f = vec2(fract(u / 5.0), v / 4.6); rx = 0.86; y0 = 0.04; y1 = 0.78; }
        float ex = (1.0 - rx) * 0.5, inX = step(ex, f.x) * step(f.x, 1.0 - ex), inY = step(y0, f.y) * step(f.y, y1);
        win = inX * inY;
        rah = win * (1.0 - step(0.012, min(min(f.x - ex, 1.0 - ex - f.x), min(f.y - y0, y1 - f.y)) * (st < 1.5 ? 1.0 : 0.6)));
        float h = hs(c + vStil.y * 17.3);
        licht = win * step(0.9, h) * (1.0 - laden);
        vec3 glas = mix(vec3(0.035, 0.045, 0.05), vec3(0.08, 0.095, 0.1), h) * (st > 0.5 && st < 1.5 ? vec3(0.8, 1.0, 1.05) : vec3(1.0));
        float zeile = 0.9 + 0.2 * hs(vec2(c.y, vStil.y));
        diffuseColor.rgb *= zeile * (1.0 - 0.18 * step(f.y, 0.04) * (1.0 - win));
        diffuseColor.rgb = mix(diffuseColor.rgb, glas, win);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.17, 0.18), rah);
      }
      if (dach > 0.5 && st < 4.5) diffuseColor.rgb *= 0.5 + 0.12 * hs(floor(vWP.xz * 0.5));
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = st > 4.5 ? 0.35 : mix(0.88, 0.05, win * (1.0 - rah));')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = st > 4.5 ? 0.4 : win * (1.0 - rah) * (st > 0.5 && st < 1.5 ? 0.9 : 0.55);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.82, 0.6) * licht * 0.22;');
  };
  m.customProgramCacheKey = () => 'stadt1';
  return m;
}

/** Straßenbelag: Asphalt mit Mittellinie und Randstreifen (eine Kachel = 16 m Straße) */
function strassenTextur() {
  const S = 512, c = document.createElement('canvas'); c.width = S; c.height = S / 4; const x = c.getContext('2d'), R = makeRng(4);
  x.fillStyle = '#2d2f31'; x.fillRect(0, 0, S, S / 4);
  for (let i = 0; i < 2600; i++) { const g = 34 + R() * 26; x.fillStyle = `rgba(${g},${g},${g + 2},0.5)`; x.fillRect(R() * S, R() * S / 4, 1 + R() * 2, 1 + R() * 2); }
  x.fillStyle = '#b8b4a6'; for (let i = 0; i < 4; i++) x.fillRect(i * 128 + 20, 61, 64, 6);   // Mittellinie gestrichelt
  x.fillStyle = '#9c988c'; x.fillRect(0, 6, S, 4); x.fillRect(0, S / 4 - 10, S, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

/**
 * Stadt bauen. aus = Grundfläche des eigenen Hauses [x0, x1, z0, z1] (dort steht stattdessen dessen Unterbau),
 * y0 = Straßenhöhe, R = Radius. Liefert die Materialien (envMap wird später gesetzt).
 */
export function stadt(scene, { aus, y0 = -44, R = 900, seed = 5, unterbau = [] }) {
  const rng = makeRng(seed), P = 64, STR = 14, GEH = 3.5;
  const X0 = aus[1] + STR / 2 + GEH + 2, Z0 = aus[3] + STR / 2 + GEH + 2, X1 = aus[0] - STR / 2 - GEH - 2, Z1 = aus[2] - STR / 2 - GEH - 2;
  // Straßenlinien: das eigene Haus steht in einem großen Block
  const xs = [], zs = []; for (let k = 0; k < 16; k++) { xs.push(X0 + k * P, X1 - k * P); zs.push(Z0 + k * P, Z1 - k * P); }
  xs.sort((a, b) => a - b); zs.sort((a, b) => a - b);
  const mat = material(); mat.userData.base = y0;
  const items = [];   // [x, y, z, sx, sy, sz, yaw, farbe, stil]
  const FARBEN = [[0xcfc8b8, 0xb9b2a2, 0xd8d4cc, 0xa8a59c, 0xe2dccd], [0x9fb0b6, 0x7e9098, 0xa8b4b0, 0x6f8088], [0x8a4a36, 0x9a5a40, 0x7a4030, 0xa86a50], [0xc4c0b6, 0x8a8a86, 0xb0a894, 0x6d6e6a]];
  for (const u of unterbau) items.push(u);
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const bx0 = xs[i] + STR / 2 + GEH, bx1 = xs[i + 1] - STR / 2 - GEH, bz0 = zs[j] + STR / 2 + GEH, bz1 = zs[j + 1] - STR / 2 - GEH;
    const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2, d = Math.hypot(cx, cz);
    if (bx1 - bx0 < 8 || bz1 - bz0 < 8 || d > R) continue;
    if (bx0 < aus[1] + 1 && bx1 > aus[0] - 1 && bz0 < aus[3] + 1 && bz1 > aus[2] - 1) continue;
    // Block in 1–4 Grundstücke teilen
    const teile = rng() < 0.3 ? [[bx0, bx1, bz0, bz1]] : rng() < 0.5 ? [[bx0, cx - 1, bz0, bz1], [cx + 1, bx1, bz0, bz1]] : [[bx0, cx - 1, bz0, cz - 1], [cx + 1, bx1, bz0, cz - 1], [bx0, cx - 1, cz + 1, bz1], [cx + 1, bx1, cz + 1, bz1]];
    for (const [a0, a1, c0, c1] of teile) {
      if (rng() < 0.06) continue;   // freie Fläche (Platz, Parkplatz)
      const nah = Math.max(0, 1 - d / R), st = rng() < 0.22 + nah * 0.25 ? 1 : rng() < 0.3 ? 2 : rng() < 0.5 ? 3 : 0;
      const h = (st === 2 ? 14 + rng() * 16 : 18 + (rng() ** 2.2) * (60 + nah * 110)) * (0.8 + rng() * 0.4), w = a1 - a0 - rng() * 3, dd = c1 - c0 - rng() * 3;
      const x = (a0 + a1) / 2, z = (c0 + c1) / 2, farbe = FARBEN[st][Math.floor(rng() * FARBEN[st].length)];
      items.push([x, y0, z, w, h, dd, 0, farbe, st]);
      if (st === 1 && rng() < 0.5 && h > 50) items.push([x, y0 + h, z, w * 0.72, 4 + rng() * 10, dd * 0.72, 0, farbe, 1]);   // zurückgesetzter Turmkopf
      for (let k = 0; k < 1 + rng() * 4; k++) items.push([x + (rng() - 0.5) * w * 0.6, y0 + h, z + (rng() - 0.5) * dd * 0.6, 1.5 + rng() * 4, 1.2 + rng() * 3, 1.5 + rng() * 4, 0, 0x8e8f8c, 4]);   // Aufbauten
    }
  }
  // Autos auf den Straßen
  const AUTO = [0x1d2226, 0xd8d8d4, 0x8a2a24, 0x2c4a70, 0x6d7174, 0xb9b4a6, 0x1f3b2a];
  const auto = (x, z, yaw) => { const f = AUTO[Math.floor(rng() * AUTO.length)]; items.push([x, y0, z, 1.8, 0.75, 4.4, yaw, f, 5]); items.push([x - Math.sin(yaw) * 0.25, y0 + 0.75, z - Math.cos(yaw) * 0.25, 1.62, 0.6, 2.3, yaw, 0x15181b, 5]); };
  for (const x of xs) if (Math.abs(x) < R) for (let z = -R; z < R; z += 9 + rng() * 30) if (rng() < 0.55) auto(x + (rng() < 0.5 ? -1.8 : 1.8), z, 0);
  for (const z of zs) if (Math.abs(z) < R) for (let x = -R; x < R; x += 9 + rng() * 30) if (rng() < 0.55) auto(x, z + (rng() < 0.5 ? -1.8 : 1.8), Math.PI / 2);
  const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0);
  const im = new THREE.InstancedMesh(g, mat, items.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), C = new THREE.Color(), A = new Float32Array(items.length * 2);
  items.forEach(([x, y, z, sx, sy, sz, yaw, farbe, st], i) => { Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw); im.setMatrixAt(i, M4.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(sx, sy, sz))); im.setColorAt(i, C.set(farbe)); A[i * 2] = st; A[i * 2 + 1] = (i * 0.618) % 1; });
  g.setAttribute('aStil', new THREE.InstancedBufferAttribute(A, 2));
  im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.userData.noAO = false; scene.add(im);
  // Boden: Gehwege/Plätze, darauf die Straßen
  const boden = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.6, R * 2.6), new THREE.MeshStandardMaterial({ color: 0x8b8880, roughness: 0.95 }));
  boden.rotation.x = -Math.PI / 2; boden.position.y = y0 - 0.02; boden.receiveShadow = true; scene.add(boden);
  const tex = strassenTextur(), smat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), L = R * 2.4;
  tex.repeat.set(L / 16, 1);
  for (const x of xs) if (Math.abs(x) < R) { const s = new THREE.Mesh(new THREE.PlaneGeometry(L, STR), smat); s.rotation.set(-Math.PI / 2, 0, Math.PI / 2); s.position.set(x, y0 + 0.01, 0); s.receiveShadow = true; scene.add(s); }
  for (const z of zs) if (Math.abs(z) < R) { const s = new THREE.Mesh(new THREE.PlaneGeometry(L, STR), smat); s.rotation.x = -Math.PI / 2; s.position.set(0, y0 + 0.012, z); s.receiveShadow = true; scene.add(s); }
  return { mats: [mat, smat, boden.material], mesh: im };
}
