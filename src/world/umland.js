import * as THREE from 'three';
import { applySurface } from './surface.js';
import { kacheln } from './sicht.js';
import { makeNoise, makeRng, clamp } from '../core/utils.js';

// Umland: Land hinter dem Kartenrand. Das Gelände läuft mit denselben Höhen- und Farbregeln der Karte weiter, steigt zu bewaldeten Rücken an und
// verschwindet im Dunst. Nur Kulisse: betreten kann man es nicht (map.bounds), Geschosse treffen den Boden aber auch dort (Terrain.heightAt).
const ABSTAND = [0, 2, 4.5, 8, 12, 17, 23, 30, 38, 48, 60, 74, 90, 110, 134, 162, 196, 236, 284, 340, 410];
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
  const noise = makeNoise(311), H = T.half, U = map.umland || {}, hoch = U.hoch ?? 15, wasser = map.waterLevel;
  return (x, z) => {
    const kx = clamp(x, -H, H), kz = clamp(z, -H, H), d = Math.max(Math.abs(x) - H, Math.abs(z) - H, 0), rand = T.innen(kx, kz), roh = T.heightFn(x, z);
    let y = rand + (roh - rand) * weich(0, 26, d); y = clamp(y, rand - 14 - d * 0.1, rand + 10 + d * 0.22);   // Höhenregel der Karte weiterführen, ohne wegzulaufen
    if (wasser !== undefined && y < wasser - 0.4 && !U.land) return y - d * 0.02;                                  // Meer und Bäche bleiben Wasser
    const k = weich(8, 150, d), r = U.flach ? 0 : (0.55 + 0.75 * noise.fbm(x / 130 + 4, z / 130 - 2, 3)) * hoch;
    return y + k * Math.max(-2, r) + weich(4, 40, d) * noise.fbm(x / 26, z / 26, 2) * 1.3;
  };
}

export function umland(scene, T, map, flora, dichte = 1) {
  if (map.umland === false || ((map.big || T.size > 700) && !map.umland)) return null;
  const H = T.half, n = T.res, aussen = (T.aussen = umlandHoehe(T, map)), hoehe = (x, z) => T.heightAt(x, z), weit = Math.min(410, map.env.fogFar * 1.3), D = ABSTAND.filter((d) => d <= weit);
  // Rand als Umlauf (4·n Punkte), je Ring nach außen gestreckt; der innerste Ring liegt genau auf den Randpunkten des Geländes
  const P4 = 4 * n, pos = new Float32Array(D.length * P4 * 3), col = new Float32Array(D.length * P4 * 3), nor = new Float32Array(D.length * P4 * 3), c = new THREE.Color(), N = new THREE.Vector3();
  const punkt = (i, h) => { const s = Math.floor(i / n), t = ((i % n) / n * 2 - 1) * h; return s === 0 ? [t, -h] : s === 1 ? [h, t] : s === 2 ? [-t, h] : [-h, -t]; };
  const normale = (x, z, e) => N.set(hoehe(x - e, z) - hoehe(x + e, z), 2 * e, hoehe(x, z - e) - hoehe(x, z + e)).normalize();
  for (let k = 0; k < D.length; k++) for (let i = 0; i < P4; i++) {
    const o = (k * P4 + i) * 3, [x, z] = punkt(i, H + D[k]), y = k ? aussen(x, z) : T.innen(x, z); normale(x, z, 1 + D[k] * 0.03);
    pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; nor[o] = N.x; nor[o + 1] = N.y; nor[o + 2] = N.z; c.set(T.colorFn(x, z, y, 1 - N.y)); col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
  }
  const idx = []; for (let k = 0; k < D.length - 1; k++) for (let i = 0; i < P4; i++) { const a = k * P4 + i, b = k * P4 + (i + 1) % P4, e = a + P4, f = b + P4; idx.push(a, b, e, b, f, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  const m = kacheln(g, applySurface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 'terrain'), (x, z) => Math.floor((Math.atan2(z, x) / 6.2832 + 0.5) * 20) * 10 + (Math.max(Math.abs(x), Math.abs(z)) > H + 60 ? 1 : 0), 'umland'); for (const k of m.children) k.receiveShadow = true; scene.add(m);
  // Randnormalen des Geländes angleichen, sonst zeichnet sich die Naht im Licht ab
  const G = scene.getObjectByName('terrain'); if (G) { const A = G.geometry.attributes.normal, r = n + 1; for (let i = 0; i <= n; i++) for (const [a, b] of [[i, 0], [i, n], [0, i], [n, i]]) { normale(-H + a * T.cell, -H + b * T.cell, 1); A.setXYZ(b * r + a, N.x, N.y, N.z); } A.needsUpdate = true; }
  // Bewuchs: dieselben Arten wie auf der Karte, vorn einzeln, auf den Rücken als Wald
  const U = map.umland || {}, R = makeRng(817), arten = U.arten || (() => { const z = {}; for (const t of flora.items) if (t.kind !== 'bush') z[t.kind] = (z[t.kind] || 0) + 1; const l = Object.entries(z).flatMap(([a, w]) => Array(Math.max(1, Math.round(w / Math.max(1, flora.items.length) * 20))).fill(a)); return l.length ? l : ['pine']; })();
  const wald = makeNoise(97), soll = Math.round((U.baeume ?? 420) * dichte), C = new THREE.Color(); let da = 0;
  for (let v = 0; v < soll * 9 && da < soll; v++) {
    const d = 3 + R() ** 1.7 * Math.min(170, weit * 0.55), [x, z] = punkt(R() * P4, H + d), y = aussen(x, z); if (map.waterLevel !== undefined && y < map.waterLevel + 0.4) continue;
    if (R() > 0.12 + 1.5 * Math.max(0, wald.fbm(x / 48, z / 48, 2) + 0.15 + d * 0.0022)) continue; normale(x, z, 1.5); if (N.y < 0.72) continue;
    C.set(T.colorFn(x, z, y, 0.05)); if (Math.max(C.r, C.g, C.b) - Math.min(C.r, C.g, C.b) < 0.05 && !U.grau) continue;   // nicht auf Asphalt
    if (T.wegAbstand && T.wegAbstand(x, z) < 5) continue;
    flora.add(arten[Math.floor(R() * arten.length)], x, y - 0.15, z, 0.85 + R() * 0.6, R() * 6.283, U.toene ? U.toene(x, z, R) : null); flora.items[flora.items.length - 1].aussen = true; da++;
  }
  return m;
}
