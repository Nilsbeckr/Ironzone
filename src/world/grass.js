import { wasserHoehe } from './wasser.js';
import * as THREE from 'three';
import { G } from '../core/context.js';
import { boden, aufStrasse } from './bodenkarte.js';

// Gras: Büschel aus drei gekreuzten, leicht nach außen gebogenen Flächen mit gezeichneten Halmen (Alpha-Test),
// als Instanzen je Bereich. Farbe aus der Geländefarbe an der Stelle, unten dunkler, zur Spitze heller;
// Wind im Vertex-Shader, zum Rand der Sichtweite schrumpfen die Büschel statt hart zu verschwinden.

const CHUNK = 20;
export const grassTime = { value: 0 };
const sonneU = { value: new THREE.Vector3(0, 1, 0) }, sonneC = { value: new THREE.Color(0, 0, 0) }, fadeU = { value: 70 }, windU = { value: new THREE.Vector2(0.5, 0.3) };

/** Pflanzenbilder, acht Felder nebeneinander: 0–2 feines Gras, 3 hohe Halme mit Rispen, 4 trockene Halme, 5 Kräuter, 6 Farn, 7 lichtes Gras mit kleinen Blüten.
 *  Hell gezeichnet – der Farbton kommt je Büschel aus dem Boden darunter. Verkleinerte Stufen behalten ihre Deckung. */
let TEX = null;
const FELDER = 8;
const WIESE = await createImageBitmap(await (await fetch(new URL('../../assets/pflanzen/wiese_f.webp', import.meta.url))).blob(), { colorSpaceConversion: 'none' });   // in Blender aus echten Halmen gerechnet (tools/blender/pflanzen.py)
function grassTexture() {
  if (TEX) return TEX;
  const S = G.settings.quality >= 2 ? 512 : 256, W = S * FELDER, H = S, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(WIESE, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, A = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 10) { A[i] = 118; A[i + 1] = 124; A[i + 2] = 84; } else { A[i] = d[i]; A[i + 1] = d[i + 1]; A[i + 2] = d[i + 2]; A[i + 3] = Math.min(255, d[i + 3] * 1.5); } }
  // Mipmaps selbst: Deckung je Stufe erhalten (sonst wird die Wiese in der Ferne licht)
  const deck = (a, k) => { let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i] * k > 97) n++; return n / (a.length / 4); }, ziel = deck(A, 1), M = [{ data: A, width: W, height: H }];
  for (let w = W, h = H, a = A; w > 1 || h > 1;) { const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), o = new Uint8Array(nw * nh * 4), dx = w > 1 ? 4 : 0, dy = h > 1 ? w * 4 : 0; for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) { const p = (j * (h > 1 ? 2 : 1) * w + i * (w > 1 ? 2 : 1)) * 4, t = (j * nw + i) * 4; let r0 = 0, g0 = 0, b0 = 0, s0 = 0, e = 0; for (const u of [p, p + dx, p + dy, p + dx + dy]) { const k = a[u + 3] + 1; r0 += a[u] * k; g0 += a[u + 1] * k; b0 += a[u + 2] * k; s0 += k; e += a[u + 3]; } o[t] = r0 / s0; o[t + 1] = g0 / s0; o[t + 2] = b0 / s0; o[t + 3] = e / 4; } M.push({ data: o, width: nw, height: nh }); a = o; w = nw; h = nh; }
  for (const m of M.slice(1)) { if (m.width * m.height < 64) continue; let lo = 0.6, hi = 3.5; for (let k = 0; k < 8; k++) { const f = (lo + hi) / 2; if (deck(m.data, f) < ziel) lo = f; else hi = f; } m.k = (lo + hi) / 2; } for (const m of M) if (m.k) for (let i = 3; i < m.data.length; i += 4) m.data[i] = Math.min(255, m.data[i] * m.k);
  TEX = new THREE.DataTexture(A, W, H, THREE.RGBAFormat); TEX.mipmaps = M.map(({ data, width, height }) => ({ data, width, height })); TEX.generateMipmaps = false;
  TEX.colorSpace = THREE.SRGBColorSpace; TEX.minFilter = THREE.LinearMipmapLinearFilter; TEX.magFilter = THREE.LinearFilter; TEX.anisotropy = 4; TEX.needsUpdate = true;
  return TEX;
}

/** Büschel: 3 Flächen im Stern, je 2 Abschnitte; uv.x = Feldanteil + Nummer der Fläche (das Bildfeld bestimmt der Shader je Pflanze) */
function tuftGeometry() {
  const pos = [], uv = [], nor = [], idx = [], W = 0.8, H = 0.6;
  for (let b = 0; b < 3; b++) {
    const a = b / 3 * Math.PI + 0.3, ca = Math.cos(a), sa = Math.sin(a), base = pos.length / 3;
    for (let r = 0; r < 3; r++) { const t = r / 2; for (const s of [-1, 1]) { pos.push(ca * W / 2 * s, t * H, sa * W / 2 * s); uv.push(b * 2 + (s < 0 ? 0.008 : 0.992), 1 - t); nor.push(-sa * 0.32 + ca * 0.18 * s * t, 1, ca * 0.32 + sa * 0.18 * s * t); } }
    for (let r = 0; r < 2; r++) { const k = base + r * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
// weiches Rauschen (Weltkoordinaten, unabhängig von der Kachel): Büschel, trockene Stellen, Blumeninseln
const rausch = (x, z, m, s) => { x = x / m + s; z = z / m - s * 1.7; const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, a = fx * fx * (3 - 2 * fx), b = fz * fz * (3 - 2 * fz), h = (p, q) => { let n = (p * 374761393 + q * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }; return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };

export class Grass {
  constructor(scene, terrain, world, map, quality) {
    this.chunks = [];
    if (G.horde?.camp) this.frei = [[G.horde.camp.pos.x, G.horde.camp.pos.z, 2.1]];   // Feuerstelle im Monster-Modus steht schon: dort wächst nichts
    const density = [0, 1.4, 3.4, 5.4][quality] || 0;
    this.maxDist = [0, 38, 60, 85][quality] || 0; fadeU.value = this.maxDist; this.density = 0;
    const wueste = map.id === 'desert' || !!map.wueste, cG = new THREE.Color();
    // wächst hier Gras? (auch für die Sicht der Gegner, ai/vision.js – dieselbe Regel wie beim Pflanzen unten)
    this.grows = (x, z) => {
      const h = terrain.heightAt(x, z), slope = terrain.slopeAt(x, z); if (slope > 0.3 || h < wasserHoehe(x, z, map) + 0.25) return false;
      cG.set(terrain.colorFn(x, z, h, slope)); const green = cG.g > cG.r * 1.08 && cG.g > cG.b * 1.2; return (green || wueste) && world.groundHeight(x, z, h + 0.4) <= h + 0.05;
    };
    if (!density) return;
    this.density = density * (wueste ? 0.12 * 0.5 : 1); const oase = (cx, cz) => [[0, 0], [-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]].some(([u, v]) => { const x = cx + u * CHUNK, z = cz + v * CHUNK; cG.set(terrain.colorFn(x, z, terrain.heightAt(x, z), 0)); return cG.g > cG.r * 1.08 && cG.g > cG.b * 1.2; });
    const geo = tuftGeometry();
    const mat = new THREE.MeshStandardMaterial({ map: grassTexture(), alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.78, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = grassTime; sh.uniforms.uFade = fadeU; sh.uniforms.uWind = windU; sh.uniforms.uGSun = sonneU; sh.uniforms.uGCol = sonneC; const au = G.atmo?.uniforms; if (au) { sonneU.value.copy(au.uSun.value); sonneC.value.copy(au.uSunCol.value); }
      sh.vertexShader = 'uniform float uTime; uniform float uFade; uniform vec2 uWind; attribute vec4 aFeld;\n' + sh.vertexShader
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n{ float kt = floor(uv.x * 0.5 + 0.001); vMapUv = vec2((aFeld.x + mod(kt + aFeld.w, aFeld.y) + uv.x - kt * 2.0) / 8.0, uv.y); }')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 ip = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sw = sin(uTime * 1.7 + ip.x * 0.31 + ip.z * 0.23) * 0.6 + sin(uTime * 3.3 + ip.x * 0.8 + ip.z * 0.5) * 0.25 + 0.35;
        float kn = position.y / 0.6; transformed.xz += normalize(vec2(normal.x, normal.z) + 1e-5) * (kn * kn * aFeld.z - 0.05);   // nach außen geneigt (Farn und Kräuter stark)
        float hh = position.y * position.y;
        vec2 wl = (vec4(uWind.x, 0.0, uWind.y, 0.0) * instanceMatrix).xz;
        transformed.xz += wl * sw * 0.55 * hh;
        transformed.y *= 1.0 - smoothstep(uFade * 0.6, uFade, distance(cameraPosition, ip.xyz));`);
      // Normale nicht je Flächenseite umdrehen: Gras wird wie der Boden darunter beleuchtet
      sh.fragmentShader = 'uniform vec3 uGSun, uGCol;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      // ganz nah wird das Bild vergrößert: dünne Halme zerfielen dort zu Perlenschnüren; ein weicher (kubischer) Zugriff hält sie glatt
      { vec2 gr = vec2(textureSize(map, 0)), gt = vMapUv * gr; float mg = max(length(dFdx(gt)), length(dFdy(gt))); vec4 gc = texture2D(map, vMapUv);
        if (mg < 0.75) { vec2 f = fract(gt - 0.5), b = floor(gt - 0.5) + 0.5, f2 = f * f, f3 = f2 * f, w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, h0 = (b - 1.0 + w1 / g0) / gr, h1 = (b + 1.0 + w3 / g1) / gr;
          vec4 k = (textureLod(map, h0, 0.0) * g0.x + textureLod(map, vec2(h1.x, h0.y), 0.0) * g1.x) * g0.y + (textureLod(map, vec2(h0.x, h1.y), 0.0) * g0.x + textureLod(map, h1, 0.0) * g1.x) * g1.y;
          k.a = min(1.0, k.a * 1.45); gc = mix(k, gc, smoothstep(0.5, 0.75, mg)); }
        diffuseColor *= gc; }`).replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 Ls = normalize((viewMatrix * vec4(uGSun, 0.0)).xyz); float back = pow(max(dot(-normalize(vViewPosition), Ls), 0.0), 2.0);   // Gegenlicht scheint durch die Halme
        reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.1, 1.15, 0.5) * uGCol * back * 0.07; }`);
    };
    mat.customProgramCacheKey = () => 'grass4';
    this.scene = scene; this.geo = geo; this.mat = mat;
    const T = terrain, rand = T.aussen && T.size <= 300 ? CHUNK : 0, half = T.size / 2 + rand, n = Math.ceil(half * 2 / CHUNK);   // rand: eine Kachelreihe Gras auch im Umland
    this.lazy = T.size > 300;   // große Karten: nur Kacheln in Kameranähe halten
    const c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), nq = new THREE.Quaternion(), nv = new THREE.Vector3();
    this._build = (ch) => {
      ch.built = true;
      const x0 = ch.cx - CHUNK / 2, z0 = ch.cz - CHUNK / 2, items = [];
      const desert = wueste && !oase(ch.cx, ch.cz);   // in der Wüste nur dürre Büschel, um Wasser und Felder richtige Wiese
      // gleichmäßig verteilt (versetztes Raster statt reinem Zufall – keine kahlen Flecken), danach gemischt (für das Ausdünnen in der Ferne)
      const cell = 1 / Math.sqrt(density * (desert ? 0.12 : 1)), nc = Math.ceil(CHUNK / cell);
      for (let k = 0; k < nc * nc; k++) {
        const x = x0 + ((k % nc) + Math.random()) * cell, z = z0 + (Math.floor(k / nc) + Math.random()) * cell;
        if (x >= x0 + CHUNK || z >= z0 + CHUNK) continue;
        const h = T.heightAt(x, z), slope = T.slopeAt(x, z);
        if (slope > 0.3 || h < wasserHoehe(x, z, map) + 0.25) continue;
        c.set(T.colorFn(x, z, h, slope));
        const green = c.g > c.r * 1.08 && c.g > c.b * 1.2;
        if (!desert && !green) continue;
        if (desert && green) continue;
        if (world.groundHeight(x, z, h + 0.4) > h + 0.05) continue; // nicht in Gebäuden/auf Objekten
        if (G.beute && G.beute.platt(x, z)) continue;               // nicht über herumliegender Beute
        // Pflanzenart nach Ort: Büschel und Lichtungen, trockene Stellen, Kräuter an Wegen und Mauern, Farn unter Bäumen
        const B = boden(x, z), streu = B[1], weg = B[2], ecke = B[0], n1 = rausch(x, z, 9, 3), n2 = rausch(x, z, 1.9, 11), n3 = rausch(x, z, 26, 7), z1 = Math.random(), z2 = Math.random();
        if (aufStrasse(x, z) || (this.frei && this.frei.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] * (0.8 + 0.4 * Math.random())))) continue;
        if (desert && weg > 0.12 && z1 < 0.55 + weg) continue;   // Fahrbahnen und Pisten bleiben auch in der Wüste kahl
        if (!desert && (z1 < weg * 1.5 || z1 < streu * 0.86)) { if (!(streu > 0.3 && weg < 0.2 && z2 < 0.05 + 0.16 * (n1 > 0.55))) continue; }
        const wald = streu > 0.3; let feld = 0, viele = 3, neig = 0.2, sz = 0.42 + 0.62 * n2 * (0.5 + n1) + Math.random() * 0.16, trocken = Math.max(0, n3 - 0.52) * 1.6 + (z2 < 0.07 ? 0.5 : 0);
        if (desert) { feld = 4; viele = 1; sz = 0.45 + Math.random() * 0.45; }
        else if (wald) { feld = z2 < 0.13 ? 6 : 5; viele = 1; neig = feld === 6 ? 0.5 : 0.24; sz = feld === 6 ? 0.8 + Math.random() * 0.7 : 0.5 + Math.random() * 0.4; trocken *= 0.3; }
        else if (z2 > 0.978 - (weg + ecke) * 0.2) { feld = 5; viele = 1; neig = 0.26; sz *= 0.95; trocken = 0; }
        else if (n1 > 0.62 && z2 > 0.6) { feld = 3; viele = 1; sz = sz * 1.15 + 0.15; }
        else if (n1 < 0.33 && z2 > 0.62) { feld = 7; viele = 1; }
        else if (n3 > 0.62 && z2 > 0.55) { feld = 4; viele = 1; trocken += 0.35; }
        if (weg > 0.06) sz *= 1 - Math.min(0.55, weg);
        // Farbe wie das Gelände darunter: entsättigt und abgedunkelt (siehe surface.js), mit etwas Streuung
        const lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11, k2 = 0.62 * (0.88 + Math.random() * 0.24) * (0.86 + 0.28 * n1);
        let r = (lum + (c.r - lum) * 0.62) * k2, g = (lum + (c.g - lum) * 0.62) * k2, b = (lum + (c.b - lum) * 0.62) * k2;
        const tr = n3 > 0.55 ? (n3 - 0.55) * 1.6 : 0, wr = 0.56 + 0.2 * tr, wg = 0.66, wb = 0.26 + 0.1 * tr, gm = 0.86 * k2 / 0.62;   // satte und trockene Wiese wie im Gelände-Shader
        r = r * 0.35 + lum * wr * gm * 0.65; g = g * 0.35 + lum * wg * gm * 0.65; b = b * 0.35 + lum * wb * gm * 0.65;
        if (desert) { r = 0.30 + Math.random() * 0.08; g = 0.25 + Math.random() * 0.06; b = 0.13; }
        const dry = Math.min(0.85, trocken), hl = r * 0.3 + g * 0.6 + b * 0.1; r += (hl * 1.32 - r) * dry; g += (hl * 1.04 - g) * dry; b += (hl * 0.55 - b) * dry;
        if (feld === 6 || feld === 5) { const m = r * 0.3 + g * 0.6 + b * 0.1; r = (r * 0.4 + m * 0.6) * 1.2; g = (g * 0.4 + m * 0.6) * 1.2; b = (b * 0.4 + m * 0.5) * 1.2; }
        items.push([x, h - 0.055, z, sz, r * 1.9, g * 1.9, b * 1.9, feld, viele, neig]);
      }
      if (!items.length) return;
      for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = items[i]; items[i] = items[j]; items[j] = t; }
      const gg = geo.clone(), F = new Float32Array(items.length * 4); items.forEach((it, i) => { F[i * 4] = it[7]; F[i * 4 + 1] = it[8]; F[i * 4 + 2] = it[9]; F[i * 4 + 3] = i % 3; }); gg.setAttribute('aFeld', new THREE.InstancedBufferAttribute(F, 4));
      const im = new THREE.InstancedMesh(gg, mat, items.length);
      items.forEach((it, i) => {
        const tn = T.normalAt(it[0], it[2]); nv.set(tn.x, tn.y, tn.z);
        nq.setFromUnitVectors(up, nv); q.setFromAxisAngle(up, Math.random() * 6.28).premultiply(nq);
        p.set(it[0], it[1], it[2]); const br = 0.42 + it[3] * 0.62; s.set(br * (0.85 + Math.random() * 0.4), it[3] * 1.12, br * (0.85 + Math.random() * 0.4));
        im.setMatrixAt(i, m.compose(p, q, s)); im.setColorAt(i, c.setRGB(it[4], it[5], it[6]));
      });
      im.receiveShadow = true; im.castShadow = false; im.userData.noAO = true;
      im.computeBoundingSphere();
      scene.add(im); ch.im = im; ch.n = items.length;
    };
    for (let cj = 0; cj < n; cj++) for (let ci = 0; ci < n; ci++) {
      const ch = { im: null, built: false, n: 0, cx: -half + ci * CHUNK + CHUNK / 2, cz: -half + cj * CHUNK + CHUNK / 2 };
      this.chunks.push(ch);
      if (!this.lazy) this._build(ch);
    }
  }
  update() {
    grassTime.value = G.time;
    const cam = G.camera; if (!cam) return;
    const w = G.wind || { x: 0, z: 0 }; windU.value.set(w.x * 0.06 + 0.1, w.z * 0.06 + 0.06);
    const R = this.maxDist + CHUNK * 0.7;
    let budget = 4;
    for (const ch of this.chunks) {
      const d = Math.hypot(ch.cx - cam.position.x, ch.cz - cam.position.z);
      if (this.lazy) {
        if (!ch.built && d < R && budget > 0) { this._build(ch); budget--; }
        else if (ch.built && d > R * 2.2) { if (ch.im) { this.scene.remove(ch.im); ch.im.geometry.dispose(); ch.im.dispose(); ch.im = null; } ch.built = false; }
      }
      if (ch.im) {
        ch.im.visible = d < R;
        // mit der Entfernung ausdünnen (Instanzen liegen in zufälliger Reihenfolge)
        ch.im.count = Math.max(1, Math.round(ch.n * Math.min(1, Math.max(0.3, 1.25 - d / this.maxDist))));
      }
    }
  }
}
