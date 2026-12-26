import * as THREE from 'three';
import { applySurface } from './surface.js';
import { kacheln } from './sicht.js';
import { makeNoise, makeRng, clamp } from '../core/utils.js';

// Umland: Land hinter dem Kartenrand bis gut 1200 m. Das Gelände läuft mit denselben Höhen- und Farbregeln der Karte weiter, geht in sanfte Wiesen, bewaldete Hügel
// und Vorberge über; dahinter steht das Bergpanorama (sky.js). Nur Kulisse: betreten kann man es nicht (map.bounds), Geschosse treffen den Boden aber auch dort (Terrain.heightAt).
const ABSTAND = [0, 2, 4.5, 8, 12, 17, 23, 30, 38, 48, 60, 74, 90, 110, 134, 162, 196, 236, 284, 336, 390, 446, 504, 564, 626, 690, 756, 824, 894, 966, 1040, 1120, 1210];
const weich = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Straßen, die am Kartenrand enden, in das Umland weiterführen (vor dem Bau der Karte aufrufen; ändert die Liste) */
export function wegeVerlaengern(roads, half, weit = 260) {
  for (const r of roads) for (const vorn of [true, false]) {
    const e = vorn ? r[0] : r[r.length - 1], v = vorn ? r[1] : r[r.length - 2]; if (Math.max(Math.abs(e[0]), Math.abs(e[1])) < half - 24) continue;
    let dx = e[0] - v[0], dz = e[1] - v[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; let x = e[0], z = e[1], w = Math.atan2(dz, dx);
    for (let s = 0; s < weit; s += 24) { x += Math.cos(w) * 24; z += Math.sin(w) * 24; w += Math.sin((x + z) * 0.021 + s) * 0.16; vorn ? r.unshift([x, z]) : r.push([x, z]); }
  }
  return roads;
}

/** Höhe außerhalb der Karte; wird dem Gelände als T.aussen übergeben */
export function umlandHoehe(T, map) {
  const noise = makeNoise(311), H = T.half, U = map.umland || {}, hoch = (U.hoch ?? 15) * 0.5, wasser = map.waterLevel, V = U.vorberge ?? 64;
  return (x, z) => {
    const kx = clamp(x, -H, H), kz = clamp(z, -H, H), d = Math.max(Math.abs(x) - H, Math.abs(z) - H, 0), rand = T.innen(kx, kz), roh = T.heightFn(x, z), nah = Math.min(d, 210);
    let y = rand + (roh - rand) * weich(0, 26, d); y = clamp(y, rand - 14 - nah * 0.1, rand + 10 + nah * 0.22);   // Höhenregel der Karte weiterführen, ohne wegzulaufen
    if (wasser !== undefined && y < wasser - 0.4 && !U.land) return y - Math.min(d, 400) * 0.02;                  // Meer und Bäche bleiben Wasser
    const k = weich(8, 150, d), r = U.flach ? 0 : (0.55 + 0.75 * noise.fbm(x / 130 + 4, z / 130 - 2, 3)) * hoch;
    y += k * Math.max(-2, r) + weich(4, 40, d) * noise.fbm(x / 26, z / 26, 2) * 1.3;
    if (d > 120) {   // Hügel und Vorberge: einzelne Kuppen und lange Rücken, dazwischen bleibt der Blick auf die Berge frei
      const e = Math.hypot(x, z) - H, f = weich(130, 900, e); if (f > 0) { const g = noise.fbm(x / 420 + 9, z / 420 - 5, 4), q = 1 - 2 * Math.abs(noise.fbm(x / 680 - 3, z / 680 + 8, 3)); y += f * V * Math.max(-0.12, 0.10 + 1.05 * g + 0.62 * q) + f * noise.fbm(x / 90, z / 90, 2) * 5; }
    }
    return y;
  };
}

export function umland(scene, T, map, flora, dichte = 1, nacht = false) {
  if (map.umland === false || ((map.big || T.size > 700) && !map.umland)) return null;
  const H = T.half, n = T.res, aussen = (T.aussen = umlandHoehe(T, map)), hoehe = (x, z) => T.heightAt(x, z), weit = nacht ? 240 : 1250, D = ABSTAND.filter((d) => d <= weit), U = map.umland || {}, R = makeRng(817);
  // Rand als Umlauf (4·n Punkte), je Ring nach außen gestreckt; der innerste Ring liegt genau auf den Randpunkten des Geländes, weiter draußen werden die Ringe rund
  const P4 = 4 * n, K = D.length, pos = new Float32Array(K * P4 * 3), col = new Float32Array(K * P4 * 3), c = new THREE.Color(), N = new THREE.Vector3(), dunkel = new THREE.Color(U.waldboden ?? 0x3a3f26);
  const punkt = (i, d) => { const h = H + d, s = Math.floor(i / n), t = ((i % n) / n * 2 - 1) * h; let x = s === 0 ? t : s === 1 ? h : s === 2 ? -t : -h, z = s === 0 ? -h : s === 1 ? t : s === 2 ? h : -t; const k = weich(40, 420, d); if (k) { const f = 1 + (h * 1.04 / Math.hypot(x, z) - 1) * k; x *= f; z *= f; } return [x, z]; };
  const umlauf = (x, z) => { const m = Math.max(Math.abs(x), Math.abs(z)) || 1, u = x / m, v = z / m; return Math.floor((v <= -1 ? (u + 1) / 2 : u >= 1 ? 1 + (v + 1) / 2 : v >= 1 ? 2 + (1 - u) / 2 : 3 + (1 - v) / 2) * n) % P4; };   // zu welchem Randpunkt gehört die Richtung
  const normale = (x, z, e) => N.set(hoehe(x - e, z) - hoehe(x + e, z), 2 * e, hoehe(x, z - e) - hoehe(x, z + e)).normalize();
  const wald = makeNoise(97), arten = U.arten || (() => { const z = {}; for (const t of flora.items) if (t.kind !== 'bush') z[t.kind] = (z[t.kind] || 0) + 1; const l = Object.entries(z).flatMap(([a, w]) => Array(Math.max(1, Math.round(w / Math.max(1, flora.items.length) * 20))).fill(a)); return l.length ? l : ['pine']; })();
  /** wie dicht der Wald an dieser Stelle steht (0…1): in Flächen mit Lichtungen, an Hängen und auf Hügeln mehr */
  const bewaldet = (x, z, e, ny) => { if (U.wald === 0) return 0; const f = wald.fbm(x / 260 + 3, z / 260 - 7, 3) + wald.fbm(x / 60, z / 60, 2) * 0.16 + 0.16 * weich(200, 900, e) + Math.min(0.3, (1 - ny) * 1.6) - 0.05 + (U.wald ?? 0); return weich(-0.02, 0.10, f) * weich(0.60, 0.72, ny); };
  for (let k = 0; k < K; k++) for (let i = 0; i < P4; i++) { const o = (k * P4 + i) * 3, [x, z] = punkt(i, D[k]); pos[o] = x; pos[o + 1] = k ? aussen(x, z) : T.innen(x, z); pos[o + 2] = z; }
  const idx = []; for (let k = 0; k < K - 1; k++) for (let i = 0; i < P4; i++) { const a = k * P4 + i, b = k * P4 + (i + 1) % P4, e = a + P4, f = b + P4; idx.push(a, b, e, b, f, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const nor = g.attributes.normal;
  for (let k = 0; k < K; k++) for (let i = 0; i < P4; i++) {
    const q = k * P4 + i, o = q * 3, x = pos[o], z = pos[o + 2]; if (k < 12) { normale(x, z, 1 + D[k] * 0.03); nor.setXYZ(q, N.x, N.y, N.z); } const ny = nor.getY(q); c.set(T.colorFn(x, z, pos[o + 1], 1 - ny));
    if (!nacht && D[k] > 60 && (wald0(c) || U.grau)) c.lerp(dunkel, 0.82 * bewaldet(x, z, Math.hypot(x, z) - H, ny) * weich(60, 130, D[k])); col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = kacheln(g, applySurface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 'terrain'), (x, z) => Math.floor((Math.atan2(z, x) / 6.2832 + 0.5) * 16) * 10 + (Math.max(Math.abs(x), Math.abs(z)) > H + 60 ? Math.hypot(x, z) > H + 420 ? 2 : 1 : 0), 'umland'); for (const k of m.children) k.receiveShadow = true; scene.add(m);
  // Randnormalen des Geländes angleichen, sonst zeichnet sich die Naht im Licht ab
  const G = scene.getObjectByName('terrain'); if (G) { const A = G.geometry.attributes.normal, r = n + 1; for (let i = 0; i <= n; i++) for (const [a, b] of [[i, 0], [i, n], [0, i], [n, i]]) { normale(-H + a * T.cell, -H + b * T.cell, 1); A.setXYZ(b * r + a, N.x, N.y, N.z); } A.needsUpdate = true; }
  // Bewuchs vorn: dieselben Arten wie auf der Karte, einzeln und in Gruppen
  const soll = Math.round((U.baeume ?? 420) * dichte), C = new THREE.Color(); let da = 0;
  for (let v = 0; v < soll * 9 && da < soll; v++) {
    const d = 3 + R() ** 1.7 * 170, [x, z] = punkt(R() * P4, d), y = aussen(x, z); if (map.waterLevel !== undefined && y < map.waterLevel + 0.4) continue;
    if (R() > 0.12 + 1.5 * Math.max(0, wald.fbm(x / 48, z / 48, 2) + 0.15 + d * 0.0022)) continue; normale(x, z, 1.5); if (N.y < 0.72) continue;
    C.set(T.colorFn(x, z, y, 0.05)); if (!wald0(C) && !U.grau) continue;   // nicht auf Asphalt
    if (T.wegAbstand && T.wegAbstand(x, z) < 5) continue;
    flora.add(arten[Math.floor(R() * arten.length)], x, y - 0.15, z, 0.85 + R() * 0.6, R() * 6.283, U.toene ? U.toene(x, z, R) : null); flora.items[flora.items.length - 1].aussen = true; da++;
  }
  if (nacht || U.wald === 0) return m;
  // Wälder dahinter: nur als Bilder (fernbaum.js), Zehntausende. Was hinter einem Hügel steht und von der Karte aus nie zu sehen ist, wird weggelassen
  const auge = T.innen(0, 0) + 15, sicht = new Float32Array(K * P4); for (let i = 0; i < P4; i++) { let a = -9; for (let k = 0; k < K; k++) { sicht[k * P4 + i] = a; const o = (k * P4 + i) * 3; a = Math.max(a, (pos[o + 1] - auge) / Math.hypot(pos[o], pos[o + 2])); } }
  const raster = dichte < 0.6 ? 17 : dichte < 0.9 ? 13 : dichte < 1.1 ? 10.5 : 9, W = H + 1200; let zahl = 0;
  for (let gz = -W; gz < W; gz += raster) for (let gx = -W; gx < W; gx += raster) {
    const x = gx + R() * raster, z = gz + R() * raster, r = Math.hypot(x, z), d = Math.max(Math.abs(x), Math.abs(z)) - H; if (d < 95 || r > W) continue; const e = r - H; if (R() > 1.1 - 0.35 * weich(300, 1200, e)) continue;
    let k = K - 1; const i = umlauf(x, z); while (k > 0 && Math.hypot(pos[(k * P4 + i) * 3], pos[(k * P4 + i) * 3 + 2]) > r) k--; const q = k * P4 + i, ny = nor.getY(q); if (R() > bewaldet(x, z, e, ny)) continue;
    const y = aussen(x, z), s = 1.05 + R() * 0.75; if ((map.waterLevel !== undefined && y < map.waterLevel + 0.6) || (y + 13 * s - auge) / r < sicht[q] - 0.012) continue; C.set(T.colorFn(x, z, y, 0.05)); if (!wald0(C) && !U.grau) continue;
    if (e < 260 && T.wegAbstand && T.wegAbstand(x, z) < 6) continue; const a = arten[Math.floor((R() * 0.45 + (wald.fbm(x / 140 + 50, z / 140, 2) * 0.9 + 0.5) * 0.55) * arten.length)] || arten[0];
    flora.fern(a, x, y - 0.4, z, s, R() * 6.283, U.toene ? U.toene(x, z, R) : null); zahl++;
  }
  m.userData.baeume = zahl; const ebene = scene.getObjectByName('plain'); if (ebene) ebene.visible = false;   // die flache Scheibe am Horizont braucht es hier nicht mehr
  return m;
}
/** Boden, auf dem etwas wächst (kein Asphalt, kein Beton) */
const wald0 = (c) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) >= 0.05;
