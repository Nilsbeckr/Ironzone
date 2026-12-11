import { createWorld, scatter, sandbagFort, addBase, addWater, makeRng, makeNoise, MAT } from './common.js';
import { smoothstep } from '../../core/utils.js';

/** Hafen: Containerterminal, Lagerhalle, Kran, Pier, Tanklager */
export function buildHarbor(seed = 33) {
  const size = 240, H = size / 2;
  const rng = makeRng(seed), noise = makeNoise(seed);
  const QUAY = 74;
  const points = [
    { name: 'A', label: 'Lagerhalle', x: -68, z: -40, r: 13 },
    { name: 'B', label: 'Containerterminal', x: 0, z: -8, r: 13 },
    { name: 'C', label: 'Kran', x: 58, z: 36, r: 12 },
    { name: 'D', label: 'Pier', x: -38, z: 92, r: 10 },
    { name: 'E', label: 'Tanklager', x: 66, z: -62, r: 13 },
  ];
  const bases = [{ x: -106, z: 20, yaw: -Math.PI / 2 }, { x: 106, z: -20, yaw: Math.PI / 2 }];
  const height = (x, z) => {
    let y = 0.6 + noise(x * 0.02, z * 0.02) * 0.15;
    y -= smoothstep(QUAY, QUAY + 2, z) * 6;
    y += smoothstep(H - 18, H - 2, Math.abs(x)) * 6 * (1 - smoothstep(QUAY - 10, QUAY, z));
    y += smoothstep(-H + 18, -H + 2, z) * 6;
    return y;
  };
  const color = (x, z, y, slope) => {
    if (z > QUAY + 0.5) return 0x5a5a52;
    const n = noise(x * 0.3, z * 0.3) * 0.5 + 0.5;
    if (Math.abs(((x + 300) % 24) - 12) < 0.4 && z < 60 && z > -90) return 0xd8b640; // Fahrspur-Markierung
    if (slope > 0.3) return 0x6e7060;
    return n > 0.5 ? 0x8d8d86 : 0x84847d;
  };
  const { b } = createWorld({ size, height, color, seed });
  addWater(0, size, 0x2f6f8f);
  // Kaimauer
  b.box(0, -6, QUAY + 0.6, size, 6.75, 1.2, 0, 0x7a776e, MAT.concrete);
  // --- Piers
  for (const px of [-38, 40]) {
    b.box(px, 0.45, QUAY + 20, 10, 0.3, 38, 0, 0x8a6a45, MAT.wood);
    for (let k = 0; k < 7; k++) for (const s of [-1, 1]) b.cyl(px + s * 4.6, -5, QUAY + 4 + k * 6, 0.22, 5.5, 0x5a4430, 6, MAT.wood);
  }
  for (let i = 0; i < 6; i++) b.crate(-38 + rng.range(-3.5, 3.5), 86 + rng.range(-8, 8), rng.range(0.9, 1.3), rng() * 3, 0.75);
  b.box(-38, 0.75, 104, 8, 1.2, 0.4, 0, 0x6e5232, MAT.wood);
  sandbagFort(b, -38, 92, 3.6, 0, 2);
  // --- A: Lagerhalle (Blechwände, große Tore)
  b.house(-68, -40, 30, 18, 0, { flat: true, h: 7, color: 0x8a9aa0, roof: 0x6d7b80, mat: MAT.sheet, doors: ['front', 'back', 'left', 'right'], doorW: 5, doorH: 4.5, noWindows: false, inner: 0x7d8c92 });
  for (let i = 0; i < 8; i++) b.crate(-68 + rng.range(-12, 12), -40 + rng.range(-7, 7), rng.range(1, 1.4), rng() * 3);
  b.container(-74, -36, 0, 0x2f6a9a); b.container(-62, -44, Math.PI / 2, 0x9a3a2f);
  // --- B: Containerterminal
  const cols = [0x2f6a9a, 0x9a3a2f, 0x3a8a4a, 0xc9a23a, 0x7a3a8a, 0xb5582a, 0x4a5a6a];
  for (let gx = -2; gx <= 2; gx++) for (let gz = -3; gz <= 3; gz++) {
    if (rng() < 0.22) continue;
    const x = gx * 9 + rng.range(-0.3, 0.3), z = gz * 9 - 8;
    if (Math.hypot(x, z + 8) < 6) continue;
    b.container(x, z, Math.PI / 2 * (rng() < 0.15 ? 1 : 0) + rng.range(-0.04, 0.04), rng.pick(cols), rng() < 0.3 ? 2 : rng() < 0.12 ? 3 : 1);
  }
  // --- C: Kran über Containern
  const cy = 0.6;
  for (const [dx, dz] of [[-8, -6], [8, -6], [-8, 6], [8, 6]]) b.box(58 + dx, cy, 36 + dz, 1, 22, 1, 0, 0xd8a83a, MAT.metal);
  b.box(58, cy + 22, 30, 18, 1.5, 1.2, 0, 0xd8a83a, MAT.metal); b.box(58, cy + 22, 42, 18, 1.5, 1.2, 0, 0xd8a83a, MAT.metal);
  b.box(58, cy + 23.5, 36, 3, 2.5, 13, 0, 0xc9963a, MAT.metal); b.box(60, cy + 20.5, 36, 2.5, 3, 3, 0, 0x2d3a44, MAT.metal);   // Laufkatze direkt unter dem Ausleger
  // Kranseile hängen an der Laufkatze (x 60), unten Hakenflasche mit Haken
  for (const dz of [-0.35, 0.35]) b.box(60, cy + 7.2, 36 + dz, 0.06, 13.3, 0.06, 0, 0x222222, MAT.metal, { collide: false });
  b.box(60, cy + 6.3, 36, 0.5, 0.9, 1.0, 0, 0xd8a83a, MAT.metal, { collide: false });
  b.box(60, cy + 5.7, 36, 0.12, 0.6, 0.12, 0, 0x2a2a2a, MAT.metal, { collide: false });
  b.container(58, 36, 0, 0x3a8a4a, 1); b.container(52, 30, Math.PI / 2, 0xc9a23a); b.container(64, 44, Math.PI / 2, 0x2f6a9a, 2);
  // --- E: Tanklager
  for (const [tx, tz, r] of [[56, -72, 7], [76, -70, 6], [66, -52, 5]]) {
    b.cyl(tx, 0.4, tz, r, 9, 0xd9d6cc, 14, MAT.metal);
    b.cyl(tx, 9.4, tz, r, 1.2, 0xc9c6bc, 14, MAT.metal, { rTop: r * 0.6, collide: false });
  }
  for (let i = 0; i < 3; i++) b.box(66, 0.6 + i * 0.01, -61 + i * 0.3, 30, 0.5, 0.5, 0.15 * i, 0x8a8a7a, MAT.metal);
  for (let i = 0; i < 10; i++) b.barrel(rng.range(48, 84), rng.range(-84, -46), rng.pick([0x3d6a8a, 0x8a3d3d, 0x6a6a3d]));
  // --- Basen
  addBase(b, bases[0].x, bases[0].z, bases[0].yaw, 0);
  addBase(b, bases[1].x, bases[1].z, bases[1].yaw, 1);
  // --- Verstreute Deckung
  const avoid = [...points.map((p) => [p.x, p.z, p.r + 3]), ...bases.map((q) => [q.x, q.z, 16]), [0, -8, 38], [-68, -40, 20]];
  scatter(b, rng, 34, [-100, -95, 100, 68], avoid, (x, z) => { b.container(x, z, rng() < 0.5 ? 0 : Math.PI / 2, rng.pick(cols), rng() < 0.25 ? 2 : 1); });
  scatter(b, rng, 30, [-105, -100, 105, 70], avoid, (x, z) => { b.crate(x, z, rng.range(0.9, 1.3), rng() * 3); if (rng() < 0.5) b.crate(x + 1.2, z + rng.range(-0.3, 0.3), 1, rng() * 3); });
  scatter(b, rng, 12, [-100, -95, 100, 68], avoid, (x, z) => { b.car(x, z, rng() * 6, rng.pick([0x8a2f2f, 0x2f5a8a, 0xdddddd, 0x3a3a3a, 0xc9a23a])); });
  scatter(b, rng, 20, [-105, -100, 105, 70], avoid, (x, z) => { b.sandbags(x, z, rng.range(2.5, 4), rng() * 3); });
  scatter(b, rng, 24, [-110, -105, 110, 70], [], (x, z) => { b.cyl(x, b.ground(x, z), z, 0.1, 9, 0x6a6a6a, 5, MAT.metal); b.box(x, b.ground(x, z) + 9, z + 0.3, 0.3, 0.2, 0.8, 0, 0xdddddd, MAT.metal, { collide: false }); });
  // Bürogebäude
  b.house(-20, -78, 14, 9, 0, { flat: true, h: 3.2, color: 0xc8c2b4, roof: 0xa8a294, mat: MAT.brick, doors: ['front', 'back'] });
  b.house(22, 56, 10, 7, 0.0, { flat: true, h: 3.0, color: 0xb8b2a4, roof: 0x9a9488, mat: MAT.brick, doors: ['front', 'left'] });

  return {
    id: 'harbor', name: 'Hafen', size, points, bases, cover: b.coverSpots, builder: b, viewDist: 160, waterLevel: 0,
    bounds: { minX: -H + 6, maxX: H - 6, minZ: -H + 6, maxZ: QUAY + 36 },
    env: { sky: 0x86b2dc, horizon: 0xd6e2ea, fog: 0xc0cdd6, fogNear: 50, fogFar: 300, sun: 0xfff0dc, sunI: 2.5, hemiSky: 0xd3e4f5, hemiGround: 0x6a6a60, hemiI: 1.2, sunDir: [0.475, 0.634, -0.610], skyImg: 'kloofendal_38d_partly_cloudy', skyU: 0.6016 },
    wind: { x: rng.range(-6, 6), z: rng.range(2, 6) },
  };
}
