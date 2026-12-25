import * as THREE from 'three';
import { G } from '../core/context.js';

// Halt für Flecken: Einschusslöcher, Abplatzungen, Blut und Brandspuren sind flache Bilder, die auf einer Oberfläche liegen. Reicht die Oberfläche nicht so
// weit wie das Bild (Kante, Pfosten, Latte, Ast), hinge der Rest in der Luft. Deshalb wird beim Aufbringen in acht Richtungen nachgemessen, wie weit die
// Fläche trägt; der Shader schneidet dort ab. Verschwindet die Fläche später (Loch in der Wand, Auto verbeult, Baum gefallen), wird neu gemessen.

const X = new THREE.Vector3(), Y = new THREE.Vector3(), N = new THREE.Vector3(), RICHT = Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]), FREI = 1.6, e = new Float32Array(8), HIT = {};
// ---- Sichtbare Oberfläche: Trefferformen sind oft einfacher als das gezeichnete Modell (Kiste mit vertieften Brettern, Ladewand mit Lücken). Gemessen wird deshalb am gezeichneten Netz.
/** Dreiecke eines Netzes in ein Würfelgitter einsortiert; kurze Strahlen prüfen nur die paar Zellen, durch die sie laufen */
class Netzgitter {
  constructor(g) {
    const P = g.attributes.position.array, I = g.index ? g.index.array : null, n = (I ? I.length : P.length / 3) / 3; g.boundingBox || g.computeBoundingBox(); const b = g.boundingBox, sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z;
    const h = this.h = Math.max(0.12, Math.cbrt(sx * sy * sz / 40000), Math.max(sx, sy, sz) / 90), nx = this.nx = Math.floor(sx / h) + 1, ny = this.ny = Math.floor(sy / h) + 1; this.nz = Math.floor(sz / h) + 1; this.b = b; this.P = P; this.I = I;
    const Z = new Uint32Array(nx * ny * this.nz + 1), F = (t, fn) => { let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let k = 0; k < 3; k++) { const v = (I ? I[t * 3 + k] : t * 3 + k) * 3, x = P[v], y = P[v + 1], z = P[v + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      const c = (v, m) => Math.floor((v - m) / h); for (let k = c(z0, b.min.z), kk = c(z1, b.min.z); k <= kk; k++) for (let j = c(y0, b.min.y), jj = c(y1, b.min.y); j <= jj; j++) for (let i = c(x0, b.min.x), ii = c(x1, b.min.x); i <= ii; i++) fn((k * ny + j) * nx + i); };
    for (let t = 0; t < n; t++) F(t, (c) => { Z[c + 1]++; }); for (let c = 1; c < Z.length; c++) Z[c] += Z[c - 1]; const L = new Uint32Array(Z[Z.length - 1]), W = Z.slice(); for (let t = 0; t < n; t++) F(t, (c) => { L[W[c]++] = t; }); this.Z = Z; this.L = L;
  }
  /** Strecke o + t·d, 0 ≤ t ≤ len: Treffer, der ziel am nächsten liegt. Ergebnis in ST (t, Normale) oder false */
  strahl(ox, oy, oz, dx, dy, dz, len, ziel) {
    const { h, b, nx, ny, nz, P, I, Z, L } = this, c = (v, m, n) => Math.max(0, Math.min(n - 1, Math.floor((v - m) / h))), ex = ox + dx * len, ey = oy + dy * len, ez = oz + dz * len, r = 0.002;
    if (Math.max(ox, ex) < b.min.x - r || Math.min(ox, ex) > b.max.x + r || Math.max(oy, ey) < b.min.y - r || Math.min(oy, ey) > b.max.y + r || Math.max(oz, ez) < b.min.z - r || Math.min(oz, ez) > b.max.z + r) return false;
    const i0 = c(Math.min(ox, ex), b.min.x, nx), i1 = c(Math.max(ox, ex), b.min.x, nx), j0 = c(Math.min(oy, ey), b.min.y, ny), j1 = c(Math.max(oy, ey), b.min.y, ny), k0 = c(Math.min(oz, ez), b.min.z, nz), k1 = c(Math.max(oz, ez), b.min.z, nz); let best = 1e9;
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const z = (k * ny + j) * nx + i; for (let q = Z[z], e = Z[z + 1]; q < e; q++) {
      const t = L[q] * 3, A = (I ? I[t] : t) * 3, B = (I ? I[t + 1] : t + 1) * 3, C = (I ? I[t + 2] : t + 2) * 3, ax = P[A], ay = P[A + 1], az = P[A + 2], ux = P[B] - ax, uy = P[B + 1] - ay, uz = P[B + 2] - az, wx = P[C] - ax, wy = P[C + 1] - ay, wz = P[C + 2] - az;
      const hx = dy * wz - dz * wy, hy = dz * wx - dx * wz, hz = dx * wy - dy * wx, det = ux * hx + uy * hy + uz * hz; if (det < 1e-13) continue;   // nur Vorderseiten: Rückseiten werden nicht gezeichnet
      const f = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = f * (sx * hx + sy * hy + sz * hz); if (u < -1e-5 || u > 1.00001) continue; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = f * (dx * qx + dy * qy + dz * qz); if (v < -1e-5 || u + v > 1.00001) continue;
      const T = f * (wx * qx + wy * qy + wz * qz); if (T < 0 || T > len || Math.abs(T - ziel) >= Math.abs(best - ziel)) continue; best = T; ST.x = uy * wz - uz * wy; ST.y = uz * wx - ux * wz; ST.z = ux * wy - uy * wx; } }
    if (best > 1e8) return false; ST.t = best; const l = Math.hypot(ST.x, ST.y, ST.z) || 1; ST.x /= l; ST.y /= l; ST.z /= l; return true;
  }
}
const ST = { t: 0, x: 0, y: 0, z: 0 }, SF = { d: 0, x: 0, y: 1, z: 0 }, GITTER = new WeakMap(), IV = new THREE.Matrix4(), NAH = [], UM = { bild: -1, q: null, x: 0, y: 0, z: 0, L: [] };
const gitter = (g) => { const v = g.attributes.position.version; let e = GITTER.get(g); if (!e || e.v !== v) GITTER.set(g, e = { v, n: new Netzgitter(g) }); return e.n; };
/** alle Gitter der Karte beim Laden anlegen, damit der erste Treffer nicht ruckelt */
export function gitterBauen() { if (G.req?.arten) for (const A of G.req.arten.values()) gitter(A.g[0]); }
/** Gegenstände im Umkreis R merken; gilt für alle folgenden Messungen bis zum nächsten Aufruf */
export function umkreis(x, y, z, R) {
  NAH.length = 0; const Q = G.req; if (!Q || !Q.netz) return;
  if (UM.bild !== G.frame || UM.q !== Q || R > 1.5 || Math.hypot(x - UM.x, y - UM.y, z - UM.z) + R > 2.5) {   // Vorauswahl im Umkreis von 2,5 m gilt für alle Flecken eines Bildes
    const W = Math.max(2.5, R + 1); UM.bild = G.frame; UM.q = Q; UM.x = x; UM.y = y; UM.z = z; UM.L.length = 0;
    for (const r of Q.liste) { const e = r.m.elements, dx = e[12] - x, dy = e[13] - y, dz = e[14] - z, w = r.rad * 1.35 + W + 0.1; if (dx * dx + dy * dy + dz * dz < w * w) UM.L.push(r); }
  }
  for (const r of UM.L) { if ((!r.da && !r.lose) || !r.A) continue; const e = r.m.elements, dx = e[12] - x, dy = e[13] - y, dz = e[14] - z, w = r.rad * 1.35 + R + 0.1; if (dx * dx + dy * dy + dz * dz > w * w) continue; if (r.lose) { NAH.push({ g: r.lose.hi.geometry, m: null, k: 1, r }); continue; } NAH.push({ g: r.A.g[0], m: IV.copy(r.m).invert().elements.slice(), k: 1 / (r.gr || 1), w: e, r }); }
}
/** gezeichnete Fläche nahe (x,y,z) entlang der Normalen: vor/tief = Suchstrecke davor/dahinter. Ergebnis SF: d = Abstand der Fläche (+ = davor) und ihre Normale, oder null */
export function sichtbar(x, y, z, nx, ny, nz, vor = 0.02, tief = 0.02) {
  const W = G.world, T = G.terrain; let best = 1e9, drin = false; const nimm = (d, a, b, c) => { if (Math.abs(d) >= Math.abs(best)) return; best = d; SF.d = d; SF.x = a; SF.y = b; SF.z = c; };
  if (T && ny > 0.3) { const d = (T.heightAt(x, z) - y) * ny; if (d < vor && d > -tief) { const n = T.normalAt(x, z); nimm(d, n.x, n.y, n.z); } }
  for (const o of NAH) {
    const m = o.m, len = vor + tief; let ox = x + nx * vor, oy = y + ny * vor, oz = z + nz * vor, dx = -nx, dy = -ny, dz = -nz, L = len;
    if (m) { const a = ox, b = oy, c = oz, e = dx, f = dy, g = dz; ox = m[0] * a + m[4] * b + m[8] * c + m[12]; oy = m[1] * a + m[5] * b + m[9] * c + m[13]; oz = m[2] * a + m[6] * b + m[10] * c + m[14]; dx = m[0] * e + m[4] * f + m[8] * g; dy = m[1] * e + m[5] * f + m[9] * g; dz = m[2] * e + m[6] * f + m[10] * g; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; L = len * l; }
    const N = gitter(o.g), s = L / len; if (!drin) { const B = N.b, q = vor * s, a = ox + dx * q, b = oy + dy * q, c = oz + dz * q; drin = a > B.min.x && a < B.max.x && b > B.min.y && b < B.max.y && c > B.min.z && c < B.max.z; }
    if (!N.strahl(ox, oy, oz, dx, dy, dz, L, vor * s)) continue; const d = vor - ST.t / s; if (Math.abs(d) >= Math.abs(best)) continue; const e = o.w; if (e) { const a = ST.x, b = ST.y, c = ST.z, k = o.k; nimm(d, (e[0] * a + e[4] * b + e[8] * c) * k, (e[1] * a + e[5] * b + e[9] * c) * k, (e[2] * a + e[6] * b + e[10] * c) * k); } else nimm(d, ST.x, ST.y, ST.z);
  }
  if (best > 0.004 || best < -0.004) { const alt = W.hit; W.hit = HIT; const r = W.raycast(x + nx * vor, y + ny * vor, z + nz * vor, -nx, -ny, -nz, vor + tief, 'bullet', null, false); W.hit = alt;   // eigenes Ergebnisfeld: der Aufrufer liest seines noch
    if (r && !r.innen && (r.col.genau || !drin)) nimm(vor - r.t, r.nx, r.ny, r.nz); }   // Trefferform zählt nur, wo sie dem Bild entspricht (Mauern, Stämme) oder kein Modell steht
  return best < 1e8 ? SF : null;
}
/** Trägt die Fläche an diesem Punkt? weit = Abstand von der Fleckmitte: gewölbte Flächen dürfen außen etwas zurückweichen */
export const traegt = (x, y, z, nx, ny, nz, weit = 0) => { const t = Math.min(0.014, 0.007 + weit * 0.12); return !!sichtbar(x, y, z, nx, ny, nz, t + 0.004, t); };
/** Fleck auf die gezeichnete Fläche setzen: verschiebt p und dreht n; false = dort ist nichts zu sehen */
export function anlegen(p, n, R = 0.1) {   // R = 0: Umkreis wurde schon gemessen
  if (!G.world) return true; if (R) umkreis(p.x, p.y, p.z, R); const f = sichtbar(p.x, p.y, p.z, n.x, n.y, n.z, 0.06, 0.13); if (!f) return false; p.addScaledVector(n, f.d); if (f.x * n.x + f.y * n.y + f.z * n.z > 0.25) n.set(f.x, f.y, f.z); return true;
}
/** Tragweite um p in der Ebene q (lokale x/y-Achse), hx/hy = halbe Größe des Bilds. Ergebnis: acht Werte (1 = halbe Bildbreite, 1.6 = unbegrenzt) oder null, wenn schon die Mitte frei hängt */
export function tragweite(p, q, hx, hy) {
  if (!G.world) return e.fill(FREI); X.set(1, 0, 0).applyQuaternion(q); Y.set(0, 1, 0).applyQuaternion(q); N.set(0, 0, 1).applyQuaternion(q);
  const da = (k, f) => { const a = RICHT[k][0] * hx * f, b = RICHT[k][1] * hy * f; return traegt(p.x + X.x * a + Y.x * b, p.y + X.y * a + Y.y * b, p.z + X.z * a + Y.z * b, N.x, N.y, N.z, Math.hypot(a, b)); };
  if (!traegt(p.x, p.y, p.z, N.x, N.y, N.z)) return null;
  const klein = Math.max(hx, hy) < 0.025; let gut = true; for (let k = 0; k < 8 && gut; k += klein ? 2 : 1) gut = da(k, 1) && (klein || Math.max(hx, hy) < 0.12 || da(k, 0.5)); if (gut) return e.fill(FREI);
  for (let k = 0; k < 8; k++) { let a = 0, b = FREI; for (const f of [0.35, 0.7, 1, 1.45]) if (!da(k, f)) { b = f; break; } else a = f; if (b === FREI) { e[k] = FREI; continue; } for (let i = 0; i < 4; i++) { const m = (a + b) / 2; if (da(k, m)) a = m; else b = m; } e[k] = Math.max(0.02, a); }
  return e;
}
/** Instanz-Attribute für n Flecken anlegen und den Schnitt in das Material einbauen */
export function haltAttribute(geo, n) { const a = new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true), b = new THREE.InstancedBufferAttribute(new Uint8Array(n * 4), 4, true); geo.setAttribute('hA', a); geo.setAttribute('hB', b); return { a, b, set(i, w) { for (let k = 0; k < 4; k++) { a.array[i * 4 + k] = w[k] / FREI * 255; b.array[i * 4 + k] = w[k + 4] / FREI * 255; } a.needsUpdate = b.needsUpdate = true; } }; }
export const HALT_VERT = 'attribute vec4 hA; attribute vec4 hB; varying vec4 vHA; varying vec4 vHB; varying vec2 vHp;\n', HALT_VMAIN = `vHA = hA * ${FREI}; vHB = hB * ${FREI}; vHp = uv * 2.0 - 1.0;`;
export const HALT_FRAG = `varying vec4 vHA; varying vec4 vHB; varying vec2 vHp;
float haltK() {   // zwischen zwei Messrichtungen verläuft die Kante gerade
  float a = atan(vHp.y, vHp.x) * 1.2732395; if (a < 0.0) a += 8.0; int i = int(min(a, 7.999)), j = (i + 1) % 8; float f = (a - float(i)) * 0.7853982, e1 = i < 4 ? vHA[i] : vHB[i - 4], e2 = j < 4 ? vHA[j] : vHB[j - 4];
  if (e1 > 1.55 && e2 > 1.55) return 1.0; float r = 0.7071068 / (sin(0.7853982 - f) / max(e1, 0.02) + sin(f) / max(e2, 0.02)); return smoothstep(r, r - 0.03, length(vHp)); }
`;
export function schneide(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = HALT_VERT + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n' + HALT_VMAIN);
    sh.fragmentShader = HALT_FRAG + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= haltK(); if (diffuseColor.a < 0.004) discard;');
  };
  mat.customProgramCacheKey = () => 'fleck-halt'; return mat;
}
/** Tuch, das sich auf den Boden legt (Blutlache, Brandfleck): Gitter mit Höhe je Eckpunkt; Attribut 'halt' = 0, wo der Untergrund wegbricht (Stufe, Dachkante, Grube) */
export function tuch(cx, y, cz, bx, bz, ax, n, hoch = 0.012, t = { x: 0, y: 1, z: 0 }, stufe = 0.07) {
  const g = new THREE.PlaneGeometry(bx, bz, n, n); g.rotateX(-Math.PI / 2); g.rotateY(ax); g.setAttribute('halt', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1)); g.userData = { cx, y, cz, hoch, t, stufe }; tuchNeu(g); return g;
}
export function tuchNeu(g) {
  const { cx, y, cz, hoch, t, stufe } = g.userData, p = g.attributes.position, h = g.attributes.halt, W = G.world; let n = 0; g.boundingSphere || g.computeBoundingSphere(); umkreis(cx, y, cz, g.boundingSphere.radius);
  for (let i = 0; i < p.count; i++) { const px = p.getX(i), pz = p.getZ(i), soll = y - (t.x * px + t.z * pz) / Math.max(0.3, t.y), wy = W.groundHeight(cx + px, cz + pz, soll + 0.12 + stufe * 0.5, 0), f = Math.abs(wy - soll) < stufe + Math.hypot(px, pz) * 0.12 && sichtbar(cx + px, wy, cz + pz, 0, 1, 0, 0.06, 0.07), gut = !!f; p.setY(i, (gut ? wy + f.d : soll) - y + hoch); h.setX(i, gut ? 1 : 0); if (gut) n++; }
  g.computeVertexNormals(); p.needsUpdate = h.needsUpdate = true; return n / p.count;
}
