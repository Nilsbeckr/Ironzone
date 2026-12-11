import { createWorld, scatter, sandbagFort, addBase, addWater, distToSeg, makeRng, makeNoise, MAT } from './common.js';
import { smoothstep } from '../../core/utils.js';

/** Waldfront: dichter Wald, Bach mit Brücken, Schützengräben, Bunker */
export function buildForest(seed = 21) {
  const size = 260, H = size / 2;
  const rng = makeRng(seed), noise = makeNoise(seed);
  const WATER = -1.2;
  const creekX = (z) => Math.sin(z / 38) * 18 + Math.sin(z / 13) * 3;
  // Schützengräben (Polylinien)
  const trenches = [[[-70, -40], [-62, -30], [-66, -18], [-58, -6], [-62, 6]], [[64, 20], [58, 30], [63, 42], [56, 52]]];
  const trenchD = (x, z) => { let d = Infinity; for (const t of trenches) for (let i = 0; i < t.length - 1; i++) d = Math.min(d, distToSeg(x, z, t[i][0], t[i][1], t[i + 1][0], t[i + 1][1])); return d; };
  const points = [
    { name: 'A', label: 'Bunker', x: -62, z: -18, r: 12 },
    { name: 'B', label: 'Brücke', x: creekX(0), z: 0, r: 11 },
    { name: 'C', label: 'Holzfällerlager', x: 10, z: 70, r: 12 },
    { name: 'D', label: 'Schützengraben', x: 60, z: 36, r: 12 },
    { name: 'E', label: 'Steinkreis', x: -6, z: -72, r: 11 },
  ];
  const bases = [{ x: -114, z: 6, yaw: -Math.PI / 2 }, { x: 114, z: -6, yaw: Math.PI / 2 }];
  const bridges = [-70, 0, 62].map((z) => ({ z, x: creekX(z) }));
  const height = (x, z) => {
    let y = noise.fbm(x / 95 + 11, z / 95 - 4, 4) * 20 + noise.fbm(x / 28, z / 28, 2) * 2.2;
    const cd = Math.abs(x - creekX(z));
    y = y * smoothstep(4, 30, cd) + (WATER - 0.9) * (1 - smoothstep(3, 8, cd)) + 2 * smoothstep(8, 30, cd) * 0;
    const td = trenchD(x, z);
    if (td < 1.6) y -= 1.45 * (1 - smoothstep(0.9, 1.6, td));
    y += smoothstep(H - 28, H - 2, Math.max(Math.abs(x), Math.abs(z))) * 16;
    return y;
  };
  const DECK = WATER + 1.1;
  const flats = bridges.flatMap((br) => [{ x: br.x - 8.5, z: br.z, r: 2.5, h: DECK, fall: 6 }, { x: br.x + 8.5, z: br.z, r: 2.5, h: DECK, fall: 6 }]);
  for (const p of points) if (p.name !== 'D' && p.name !== 'B') flats.push({ x: p.x, z: p.z, r: p.r * 0.7, h: height(p.x, p.z), fall: 10 });
  for (const b of bases) flats.push({ x: b.x, z: b.z, r: 14, h: height(b.x, b.z), fall: 10 });
  const color = (x, z, y, slope) => {
    const n = noise(x * 0.2, z * 0.2) * 0.5 + 0.5;
    if (y < WATER + 0.25) return n > 0.5 ? 0x6b5f45 : 0x5f553e;
    if (trenchD(x, z) < 1.7) return n > 0.5 ? 0x6a5638 : 0x5e4c31;
    if (slope > 0.38) return n > 0.5 ? 0x6e6a5c : 0x625e52;
    const m = noise(x * 0.03 - 7, z * 0.03) * 0.5 + 0.5;
    return m > 0.55 ? (n > 0.5 ? 0x5b7d36 : 0x527331) : (n > 0.5 ? 0x4c6f2f : 0x46672b);
  };
  const { b } = createWorld({ size, res: 200, height, color, flats, seed });
  addWater(WATER, size, 0x3d6f7a);

  // --- Brücken (Holz)
  for (const br of bridges) {
    const y = DECK - 0.25;
    b.box(br.x, y, br.z, 18, 0.25, 3.4, 0, 0x8a6a45, MAT.wood);
    for (const s of [-1, 1]) b.box(br.x, DECK, br.z + s * 1.6, 15, 0.9, 0.12, 0, 0x6e5232, MAT.wood);
    for (const s of [-1, 1]) for (const e of [-6, 0, 6]) b.cyl(br.x + e, WATER - 1.5, br.z + s * 1.5, 0.15, DECK - WATER + 1.3, 0x5a4430, 6, MAT.wood);
  }
  // --- A: Betonbunker mit Sehschlitzen
  b.house(-62, -18, 9, 7, 0.2, { flat: true, h: 2.6, color: 0x9a978c, roof: 0x8a877c, mat: MAT.concrete, doors: ['back'], base: 0x8a877c });
  sandbagFort(b, -62, -18, 9, 0.2, 2);
  // --- B: Brücke – Sandsäcke an beiden Ufern
  b.sandbags(points[1].x - 9, -5, 3.5, 0.2); b.sandbags(points[1].x + 9, 5, 3.5, 0.2); b.crate(points[1].x - 10, 6); b.crate(points[1].x + 10, -6, 1.1, 0.4);
  // --- C: Holzfällerlager
  b.house(6, 76, 8, 6, 0.3, { color: 0x8a6a45, roof: 0x5a4632, mat: MAT.wood, doors: ['front', 'left'] });
  b.house(18, 64, 6, 5, -0.5, { color: 0x7d5f3e, roof: 0x5a4632, mat: MAT.wood, doors: ['front'] });
  for (let k = 0; k < 4; k++) {
    const lx = rng.range(-6, 14), lz = rng.range(58, 72), yaw = rng() * 3;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4 - r; c++) {
      const f = b.frame(lx, lz, yaw, b.ground(lx, lz));
      const [wx, wz] = f.p((c - (3 - r) / 2) * 0.5, 0);
      b.cyl(wx, b.ground(lx, lz) + r * 0.42 + 0.21, wz, 0.22, 5, 0x7a5a38, 7, MAT.wood, { lie: true, yaw: yaw - Math.PI / 2 });
    }
    b.world.addBox(lx, b.ground(lx, lz), lz, 2.2, 1.25, 5, yaw, MAT.wood, { bullet: false, sight: false });
  }
  // --- D: Schützengraben mit Sandsäcken
  for (const t of trenches) for (let i = 0; i < t.length - 1; i++) {
    const [ax, az] = t[i], [bx, bz] = t[i + 1];
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, yaw = Math.atan2(bx - ax, bz - az) + Math.PI / 2;
    const nx = Math.cos(yaw), nz = -Math.sin(yaw);
    b.sandbags(mx + nx * 1.9, mz + nz * 1.9, Math.hypot(bx - ax, bz - az) * 0.8, yaw, 0.5);
  }
  b.platform(66, 30, -1.2, 2.2, 3.4);
  // --- E: Steinkreis
  for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; b.rock(-6 + Math.cos(a) * 9, -72 + Math.sin(a) * 9, rng.range(1.1, 1.8), 0x8e8a80); }
  b.rock(-6, -72, 1.4, 0x7d796f);
  // --- Basen
  addBase(b, bases[0].x, bases[0].z, bases[0].yaw, 0);
  addBase(b, bases[1].x, bases[1].z, bases[1].yaw, 1);
  // --- Dichter Wald
  const avoid = [...points.map((p) => [p.x, p.z, p.r + 2]), ...bases.map((q) => [q.x, q.z, 18]), ...bridges.map((q) => [q.x, q.z, 12])];
  scatter(b, rng, 900, [-H + 5, -H + 5, H - 5, H - 5], avoid, (x, z) => {
    if (Math.abs(x - creekX(z)) < 7 || trenchD(x, z) < 3 || b.ground(x, z) < WATER + 0.4) return false;   // keine Bäume im Bach oder in Tümpeln
    const n = noise(x * 0.025 + 1, z * 0.025 + 3);
    if (n < -0.25 && rng() < 0.7) return false; // Lichtungen
    b.tree(x, z, rng.range(0.85, 1.5), rng() < 0.7 ? 'pine' : 'oak');
  });
  scatter(b, rng, 380, [-H + 5, -H + 5, H - 5, H - 5], avoid, (x, z) => { if (Math.abs(x - creekX(z)) < 5 || b.ground(x, z) < WATER + 0.3) return false; b.bush(x, z, rng.range(0.7, 1.5), rng() < 0.5 ? 0x4a7a32 : 0x3f6b2c); });
  scatter(b, rng, 90, [-H + 5, -H + 5, H - 5, H - 5], avoid, (x, z) => { if (Math.abs(x - creekX(z)) < 5) return false; b.rock(x, z, rng.range(0.6, 1.9)); });
  // Umgestürzte Baumstämme als Deckung
  scatter(b, rng, 40, [-100, -100, 100, 100], avoid, (x, z) => {
    if (Math.abs(x - creekX(z)) < 7 || b.ground(x, z) < WATER + 0.4) return false;
    const yaw = rng() * 3, ex = Math.cos(yaw) * 2.6, ez = -Math.sin(yaw) * 2.6, h0 = b.ground(x - ex, z - ez), h1 = b.ground(x + ex, z + ez), y = (h0 + h1) / 2;   // liegt am Hang auf
    b.cyl(x, y + 0.3, z, 0.38, 6, 0x6a4e32, 7, MAT.wood, { lie: true, tilt: Math.atan2(h1 - h0, 5.2), yaw });
    b.world.addBox(x, y - 0.05, z, 0.75, 0.75, 6, yaw + Math.PI / 2, MAT.wood, { bullet: false, sight: false });
    b.coverSpots.push({ x, z, r: 0.4, h: 0.8, wall: true, yaw });
  });

  return {
    id: 'forest', name: 'Waldfront', size, points, bases, cover: b.coverSpots, builder: b, viewDist: 120, waterLevel: WATER,
    bounds: { minX: -H + 4, maxX: H - 4, minZ: -H + 4, maxZ: H - 4 },
    env: { sky: 0x7fa7c9, horizon: 0xc9d6d8, fog: 0xa9b8b4, fogNear: 30, fogFar: 210, sun: 0xffe8c8, sunI: 2.1, hemiSky: 0xbcd3e6, hemiGround: 0x3d4a2a, hemiI: 1.1, sunDir: [-0.483, 0.634, 0.604], skyImg: 'kloofendal_38d_partly_cloudy', skyU: 0.6016 },
    wind: { x: rng.range(-3, 3), z: rng.range(-3, 3) },
  };
}
