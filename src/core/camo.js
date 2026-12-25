import * as THREE from 'three';

// Tarnstoffe: organische Fleckenmuster (mehrere Rauschschichten mit Schwellen, nahtlos kachelbar) mit feiner Gewebestruktur,
// dazu eine Normal-Map für Gewebe und Falten. Team Blau trägt ein blaugraues, Team Rot ein rotbraunes Muster –
// gedeckte, echte Tarnfarben statt Signalfarben; die Teamkennung ist zusätzlich eine farbige Armbinde.
const TONES = {
  0: [0x585f66, 0x41474e, 0x747a7f, 0x2b2f34, 0x8b8f90],   // blaugrau (Marine/Stadt), ausgewaschen
  1: [0x8b6a52, 0x6a4a38, 0xa98a6e, 0x45302a, 0xbfa88c],   // rotbraun (Trockengebiet)
  // Battle Royale (keine Teams): jeder Spieler zufällig
  2: [0x4b5a32, 0x3a4528, 0x6a6a45, 0x2a2a1e, 0x5c4a32],   // Woodland
  3: [0xb59c72, 0x9a7f56, 0xc9b48a, 0x6f5b3e, 0x8d8a6a],   // Wüste
  4: [0x6b6e70, 0x55585a, 0x8a8c8c, 0x3a3c3e, 0x7a7466],   // Urban
  5: [0x8a8460, 0x6a6a4a, 0xa69a72, 0x4a4632, 0x7b6a48],   // Mehrfarb
  6: [0x2c2e30, 0x232527, 0x3c3e40, 0x18191a, 0x34363a],   // Schwarz
  7: [0x556040, 0x4a5538, 0x60694a, 0x3c4430, 0x585a44],   // Oliv
};
export const BR_LOOKS = 6;   // Tarnmuster 2..7
const cache = new Map(), N = 256;

function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
/** kachelbares fBm (Wertrauschen) */
function fbm(r, oct, base, N = 256) {
  const out = new Float32Array(N * N); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const cells = base << o, g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * cells, fy = y / N * cells, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = g[(iy % cells) * cells + ix % cells], b = g[(iy % cells) * cells + (ix + 1) % cells], c = g[((iy + 1) % cells) * cells + ix % cells], d = g[((iy + 1) % cells) * cells + (ix + 1) % cells];
      out[y * N + x] += (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * amp;
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

/** Tarntextur für ein Muster (0/1 = Teams, 2..7 Battle Royale); dark = dunklere Variante (Hosen) */
export function camoTexture(team, dark = false, seed = 3, nah = false) {
  const key = team + (dark ? 'd' : 'l') + seed + (nah ? 'n' : ''), N = nah ? 512 : 256;   // nah = Ego-Ärmel: doppelte Auflösung, weiche Druckkanten, ohne Gewebe (kommt aus dem Material)
  if (cache.has(key)) return cache.get(key);
  const r = rnd(seed * 97 + team * 13 + (dark ? 7 : 0) + 11);
  const n1 = fbm(r, 4, 3, N), n2 = fbm(r, 4, 5, N), n3 = fbm(r, 3, 10, N), fine = fbm(r, 2, 64, N), kante = nah ? 0.006 : 0.0001, K = [0, 0, 0], rein = (v, s) => Math.max(0, Math.min(1, (v - s) / kante + 0.5)), misch = (t, a) => { for (let k = 0; k < 3; k++) K[k] += (t[k] - K[k]) * a; };
  const tones = TONES[team].map((h) => { const c = new THREE.Color(h); if (dark) c.multiplyScalar(0.8); return [c.r, c.g, c.b]; });   // (linear)
  const data = new Uint8Array(N * N * 4), lin2srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    misch(tones[0], 1); misch(tones[1], rein(n1[i], 0.56)); misch(tones[2], rein(n2[i], 0.6)); misch(tones[3], Math.min(rein(-n1[i], -0.38), rein(n3[i], 0.5))); misch(tones[4], rein(n3[i], 0.68)); const t = K;
    // Gewebe: feine Leinwandbindung + leichte Ausbleichung
    const weave = nah ? (n2[(y * N + ((x + 194) & (N - 1)))] - 0.5) * 0.12 : ((x & 1) ^ (y & 1) ? 0.04 : -0.04) + (fine[i] - 0.5) * 0.16 + (n2[(y * N + ((x + 97) & (N - 1)))] - 0.5) * 0.1;
    for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.max(0, Math.min(255, lin2srgb(t[k] * (1 + weave)) * 255));
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  cache.set(key, t);
  return t;
}

/** Normal-Map für Stoff: Gewebe (fein) und Falten (grob, in Zugrichtung gestreckt) */
let CLOTH = null;
export function clothNormal() {
  if (CLOTH) return CLOTH;
  const r = rnd(77), w1 = fbm(r, 3, 4), w2 = fbm(r, 3, 9), H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    // Falten: Grate aus verzerrtem Rauschen (keine regelmäßigen Streifen), quer dazu weiche Beulen
    const wx = (x + Math.round(w2[i] * 46)) & 255, wy = (y + Math.round(w1[i] * 38)) & 255, rg = 1 - Math.min(1, Math.abs(w1[wy * N + wx] - 0.5) * 7);
    const fold = rg * rg * 0.5 + (w2[wy * N + wx] - 0.5) * 1.5;
    const k = 64, weave = Math.sin(x / N * Math.PI * 2 * k) * Math.sin(y / N * Math.PI * 2 * k);
    H[i] = fold * 1.0 + weave * 0.012;
  }
  const data = new Uint8Array(N * N * 4), M = N - 1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = (H[y * N + ((x + 1) & M)] - H[y * N + ((x - 1) & M)]) * 1.6, dy = (H[((y + 1) & M) * N + x] - H[((y - 1) & M) * N + x]) * 1.6;
    const l = Math.hypot(dx, dy, 1);
    data[i * 4] = (-dx / l * 0.5 + 0.5) * 255; data[i * 4 + 1] = (-dy / l * 0.5 + 0.5) * 255; data[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; data[i * 4 + 3] = 255;
  }
  CLOTH = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  CLOTH.wrapS = CLOTH.wrapT = THREE.RepeatWrapping; CLOTH.generateMipmaps = true; CLOTH.minFilter = THREE.LinearMipmapLinearFilter; CLOTH.magFilter = THREE.LinearFilter; CLOTH.anisotropy = 4; CLOTH.needsUpdate = true;
  return CLOTH;
}
