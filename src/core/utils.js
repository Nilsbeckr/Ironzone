import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const choose = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** Gauss-verteilte Zufallszahl (Box-Muller) */
export function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
}

/** Deterministischer Zufallsgenerator (für reproduzierbare Karten) */
export function makeRng(seed) {
  let a = seed >>> 0;
  const rng = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (lo, hi) => lo + rng() * (hi - lo);
  rng.int = (lo, hi) => Math.floor(lo + rng() * (hi - lo + 1));
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length)];
  return rng;
}

/** 2D Value-Noise mit fBm */
export function makeNoise(seed) {
  const rng = makeRng(seed);
  const N = 256, perm = new Uint8Array(N * 2), vals = new Float32Array(N);
  for (let i = 0; i < N; i++) { perm[i] = i; vals[i] = rng() * 2 - 1; }
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < N; i++) perm[i + N] = perm[i];
  const v = (x, y) => vals[perm[(perm[x & 255] + y) & 511]];
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    const a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), w);
  };
  noise.fbm = (x, y, oct = 4, lac = 2, gain = 0.5) => {
    let s = 0, amp = 1, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { s += noise(x * f, y * f) * amp; norm += amp; amp *= gain; f *= lac; }
    return s / norm;
  };
  return noise;
}

const _c = new THREE.Color();
/** Macht eine Geometrie nicht-indiziert und färbt sie (leichte Helligkeitsstreuung je Objekt, nicht je Dreieck).
 *  Vorhandene Normalen bleiben erhalten (runde Formen bleiben glatt); flat = true erzwingt kantige Flächen. */
export function paint(geom, color, jitter = 0.04, flat = false) {
  let g = geom.index ? geom.toNonIndexed() : geom;
  if (geom.index) geom.dispose();
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  _c.set(color);
  const j = 1 + (Math.random() * 2 - 1) * jitter * 1.6;
  const r = clamp(_c.r * j, 0, 1), gg = clamp(_c.g * j, 0, 1), b = clamp(_c.b * j, 0, 1);
  for (let i = 0; i < pos.count; i++) { col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (flat || !g.attributes.normal) g.computeVertexNormals();
  return g;
}

/** Fügt nicht-indizierte Geometrien (position/normal/color) zu einer zusammen. */
export function mergeGeoms(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  // weitere Attribute mit einer Komponente (z. B. surf, surfYaw) übernehmen, wenn alle Teile sie haben
  const extra = Object.keys(list[0] ? list[0].attributes : {}).filter((k) => !['position', 'normal', 'color'].includes(k) && list.every((g) => g.attributes[k] && g.attributes[k].itemSize === 1));
  const ex = extra.map(() => new Float32Array(n));
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    extra.forEach((k, i) => ex[i].set(g.attributes[k].array, o));
    o += g.attributes.position.count;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  extra.forEach((k, i) => m.setAttribute(k, new THREE.BufferAttribute(ex[i], 1)));
  m.computeBoundingSphere();
  m.computeBoundingBox();
  return m;
}

/** Box-Geometrie, deren Ursprung unten-mittig liegt */
export function boxGeom(sx, sy, sz) {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  g.translate(0, sy / 2, 0);
  return g;
}

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export function fmt1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
