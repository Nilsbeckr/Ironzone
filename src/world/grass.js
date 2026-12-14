import * as THREE from 'three';
import { G } from '../core/context.js';
import { makeRng } from '../core/utils.js';
import { surfaceTint, SURF } from './surface.js';

// Gras: Büschel aus drei gekreuzten, leicht nach außen gebogenen Flächen mit gezeichneten Halmen (Alpha-Test),
// als Instanzen je Bereich. Farbe aus der Geländefarbe an der Stelle, unten dunkler, zur Spitze heller;
// Wind im Vertex-Shader, zum Rand der Sichtweite schrumpfen die Büschel statt hart zu verschwinden.

const CHUNK = 20;
export const grassTime = { value: 0 };
const fadeU = { value: 70 }, windU = { value: new THREE.Vector2(0.5, 0.3) };

/** Halmtextur: vier Varianten nebeneinander (die vierte mit Rispen und einzelnen Blüten), hell gezeichnet – der Farbton kommt je Büschel */
let TEX = null;
function grassTexture() {
  if (TEX) return TEX;
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), R = makeRng(31);
  x.lineCap = 'round';
  for (let v = 0; v < 4; v++) {
    const x0 = v * 256;
    x.save(); x.beginPath(); x.rect(x0 + 2, 0, 252, H); x.clip();
    const blades = [];
    for (let i = 0; i < 38; i++) blades.push({ bx: x0 + 16 + R() * 224, h: H * (0.3 + R() * 0.65) * (v === 3 ? 1 : 0.9), lean: (R() - 0.5) * 80, w: 1.5 + R() * 2.3, l: R() });   // schmale Halme: unten kein geschlossenes Band
    blades.sort((a, b) => a.l - b.l);
    for (const b of blades) {
      const tipx = b.bx + b.lean, tipy = H - b.h, mx = b.bx + b.lean * 0.25, my = H - b.h * 0.6;
      const g = x.createLinearGradient(0, H, 0, tipy), l = 150 + b.l * 80;
      g.addColorStop(0, `rgb(${l * 0.66 | 0},${l * 0.7 | 0},${l * 0.56 | 0})`); g.addColorStop(0.55, `rgb(${l * 0.86 | 0},${l * 0.9 | 0},${l * 0.72 | 0})`); g.addColorStop(1, `rgb(${Math.min(255, l * 1.12) | 0},${Math.min(255, l * 1.1) | 0},${l * 0.78 | 0})`);
      x.fillStyle = g; x.beginPath(); x.moveTo(b.bx - b.w, H); x.quadraticCurveTo(mx - b.w * 0.6, my, tipx, tipy); x.quadraticCurveTo(mx + b.w * 0.6, my, b.bx + b.w, H); x.closePath(); x.fill();
    }
    if (v === 3) {
      for (let i = 0; i < 7; i++) {   // Rispen (hohe Halme mit Samenstand)
        const bx = x0 + 30 + R() * 196, top = H * (0.04 + R() * 0.2), lean = (R() - 0.5) * 40;
        x.strokeStyle = 'rgb(196,188,140)'; x.lineWidth = 2; x.beginPath(); x.moveTo(bx, H); x.quadraticCurveTo(bx + lean * 0.3, H * 0.5, bx + lean, top); x.stroke();
        for (let k = 0; k < 9; k++) { x.fillStyle = `rgb(${205 + R() * 40 | 0},${190 + R() * 40 | 0},${130 + R() * 30 | 0})`; x.beginPath(); x.ellipse(bx + lean + (R() - 0.5) * 8 - lean * 0.02 * k, top + k * 5, 2.6, 5, (R() - 0.5), 0, 6.3); x.fill(); }
      }
      for (let i = 0; i < 5; i++) { const fx = x0 + 30 + R() * 196, fy = H * (0.3 + R() * 0.35); x.fillStyle = R() < 0.5 ? 'rgb(250,250,244)' : 'rgb(250,226,110)'; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283; x.beginPath(); x.ellipse(fx + Math.cos(a) * 4.5, fy + Math.sin(a) * 4.5, 3.4, 2.2, a, 0, 6.3); x.fill(); } x.fillStyle = 'rgb(240,190,60)'; x.beginPath(); x.arc(fx, fy, 2.6, 0, 6.3); x.fill(); }
    }
    x.restore();
  }
  const d = x.getImageData(0, 0, W, H).data, out = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 10) { out[i] = 150; out[i + 1] = 160; out[i + 2] = 125; out[i + 3] = 0; } else { out[i] = d[i]; out[i + 1] = d[i + 1]; out[i + 2] = d[i + 2]; out[i + 3] = Math.min(255, d[i + 3] * 1.3); } }
  TEX = new THREE.DataTexture(out, W, H, THREE.RGBAFormat);
  TEX.colorSpace = THREE.SRGBColorSpace; TEX.generateMipmaps = true; TEX.minFilter = THREE.LinearMipmapLinearFilter; TEX.magFilter = THREE.LinearFilter; TEX.anisotropy = 4; TEX.needsUpdate = true;
  return TEX;
}

/** Büschel: 3 Flächen im Stern, je 2 Abschnitte (oben nach außen geneigt), Normale nach oben */
function tuftGeometry() {
  const pos = [], uv = [], nor = [], idx = [], W = 0.8, H = 0.6;
  for (let b = 0; b < 3; b++) {
    const a = b / 3 * Math.PI + 0.3, ca = Math.cos(a), sa = Math.sin(a), u0 = b * 0.25 + 0.004 + (b === 2 ? 0.25 : 0), u1 = u0 + 0.242, base = pos.length / 3;
    for (let r = 0; r < 3; r++) {
      const t = r / 2, lean = t * t * 0.2 - 0.05;   // oben nach außen geneigt: von oben gesehen deckt das Büschel mehr Boden
      for (const s of [-1, 1]) {
        pos.push(ca * W / 2 * s - sa * lean, t * H, sa * W / 2 * s + ca * lean);
        uv.push(s < 0 ? u0 : u1, 1 - t); nor.push(-sa * 0.25, 1, ca * 0.25);
      }
    }
    for (let r = 0; r < 2; r++) { const k = base + r * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

export class Grass {
  constructor(scene, terrain, world, map, quality) {
    this.chunks = [];
    const density = [0, 0.9, 2.1, 3.4][quality] || 0;
    this.maxDist = [0, 38, 60, 85][quality] || 0; fadeU.value = this.maxDist; this.density = 0;
    const desert = map.id === 'desert', cG = new THREE.Color();
    // wächst hier Gras? (auch für die Sicht der Gegner, ai/vision.js – dieselbe Regel wie beim Pflanzen unten)
    this.grows = (x, z) => {
      const h = terrain.heightAt(x, z), slope = terrain.slopeAt(x, z); if (slope > 0.3 || (map.waterLevel !== undefined && h < map.waterLevel + 0.25)) return false;
      cG.set(terrain.colorFn(x, z, h, slope)); const green = cG.g > cG.r * 1.08 && cG.g > cG.b * 1.2; return green !== desert && world.groundHeight(x, z, h + 0.4) <= h + 0.05;
    };
    if (!density || map.id === 'harbor') return;
    this.density = density * (desert ? 0.12 * 0.5 : 1);
    const geo = tuftGeometry();
    const mat = new THREE.MeshStandardMaterial({ map: grassTexture(), alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.86, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = grassTime; sh.uniforms.uFade = fadeU; sh.uniforms.uWind = windU;
      sh.vertexShader = 'uniform float uTime; uniform float uFade; uniform vec2 uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 ip = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sw = sin(uTime * 1.7 + ip.x * 0.31 + ip.z * 0.23) * 0.6 + sin(uTime * 3.3 + ip.x * 0.8 + ip.z * 0.5) * 0.25 + 0.35;
        float hh = position.y * position.y;
        vec2 wl = (vec4(uWind.x, 0.0, uWind.y, 0.0) * instanceMatrix).xz;
        transformed.xz += wl * sw * 0.55 * hh;
        transformed.y *= 1.0 - smoothstep(uFade * 0.6, uFade, distance(cameraPosition, ip.xyz));`);
      // Normale nicht je Flächenseite umdrehen: Gras wird wie der Boden darunter beleuchtet
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    mat.customProgramCacheKey = () => 'grass2';
    this.scene = scene; this.geo = geo; this.mat = mat;
    const T = terrain, half = T.size / 2, n = Math.ceil(T.size / CHUNK);
    this.lazy = T.size > 300;   // große Karten: nur Kacheln in Kameranähe halten
    const c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), nq = new THREE.Quaternion(), nv = new THREE.Vector3();
    this._build = (ch) => {
      ch.built = true;
      const x0 = ch.cx - CHUNK / 2, z0 = ch.cz - CHUNK / 2, items = [];
      // gleichmäßig verteilt (versetztes Raster statt reinem Zufall – keine kahlen Flecken), danach gemischt (für das Ausdünnen in der Ferne)
      const cell = 1 / Math.sqrt(density * (desert ? 0.12 : 1)), nc = Math.ceil(CHUNK / cell);
      for (let k = 0; k < nc * nc; k++) {
        const x = x0 + ((k % nc) + Math.random()) * cell, z = z0 + (Math.floor(k / nc) + Math.random()) * cell;
        if (x >= x0 + CHUNK || z >= z0 + CHUNK) continue;
        const h = T.heightAt(x, z), slope = T.slopeAt(x, z);
        if (slope > 0.3 || (map.waterLevel !== undefined && h < map.waterLevel + 0.25)) continue;
        c.set(T.colorFn(x, z, h, slope));
        const green = c.g > c.r * 1.08 && c.g > c.b * 1.2;
        if (!desert && !green) continue;
        if (desert && green) continue;
        if (world.groundHeight(x, z, h + 0.4) > h + 0.05) continue; // nicht in Gebäuden/auf Objekten
        // wie das Gelände darunter: entsättigt und abgedunkelt (siehe surface.js), mit etwas Streuung; einzelne Büschel trockener
        const lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11, k2 = 0.66 * (0.92 + Math.random() * 0.34), dry = Math.random() < 0.18 ? 0.3 + Math.random() * 0.3 : 0;
        let r = (lum + (c.r - lum) * 0.82) * k2, g = (lum + (c.g - lum) * 0.82) * k2, b = (lum + (c.b - lum) * 0.82) * k2;
        const st = surfaceTint(SURF.grass); r += (st.mean[0] * k2 / 0.66 - r) * st.abs; g += (st.mean[1] * k2 / 0.66 - g) * st.abs; b += (st.mean[2] * k2 / 0.66 - b) * st.abs;   // Anteil der Foto-Grasfarbe wie im Gelände-Shader
        if (desert) { r = 0.42 + Math.random() * 0.1; g = 0.36 + Math.random() * 0.08; b = 0.17; }
        r += (g * 1.05 - r) * dry; b *= 1 - dry * 0.3;
        const sz = desert ? 0.5 + Math.random() * 0.4 : 0.55 + Math.random() * 0.75 + (Math.random() < 0.06 ? 0.6 : 0);
        items.push([x, h - 0.03, z, sz, r * 1.5, g * 1.5, b * 1.5]);
      }
      if (!items.length) return;
      for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = items[i]; items[i] = items[j]; items[j] = t; }
      const im = new THREE.InstancedMesh(geo, mat, items.length);
      items.forEach((it, i) => {
        const tn = T.normalAt(it[0], it[2]); nv.set(tn.x, tn.y, tn.z);
        nq.setFromUnitVectors(up, nv); q.setFromAxisAngle(up, Math.random() * 6.28).premultiply(nq);
        p.set(it[0], it[1], it[2]); s.set(it[3] * (0.8 + Math.random() * 0.5), it[3], it[3] * (0.8 + Math.random() * 0.5));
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
        else if (ch.built && d > R * 2.2) { if (ch.im) { this.scene.remove(ch.im); ch.im.dispose(); ch.im = null; } ch.built = false; }
      }
      if (ch.im) {
        ch.im.visible = d < R;
        // mit der Entfernung ausdünnen (Instanzen liegen in zufälliger Reihenfolge)
        ch.im.count = Math.max(1, Math.round(ch.n * Math.min(1, Math.max(0.3, 1.25 - d / this.maxDist))));
      }
    }
  }
}
