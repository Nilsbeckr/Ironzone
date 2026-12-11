import { createWorld, scatter, sandbagFort, addBase, nearRoad, makeRng, makeNoise, MAT } from './common.js';
import { smoothstep } from '../../core/utils.js';

/** Hügeldorf: Dorf im Tal, Bauernhof, Funkturm-Hügel, Steinbruch */
export function buildVillage(seed = 7) {
  const size = 260, H = size / 2;
  const rng = makeRng(seed), noise = makeNoise(seed);
  const roads = [[[-125, 4], [-60, 2], [-20, -2], [25, 0], [70, -6], [125, -4]], [[4, -110], [6, -40], [0, 0], [-4, 45], [-2, 115]], [[-60, 2], [-62, 34]]];
  // --- Häuser entlang der Straßen planen
  const houses = [];
  const tryHouse = (x, z, w, d, yaw) => {
    for (const h of houses) if (Math.hypot(h.x - x, h.z - z) < Math.max(w, d) / 2 + Math.max(h.w, h.d) / 2 + 2.5) return;
    if (nearRoad(roads, x, z) < Math.max(w, d) / 2 + 2.5) return;
    houses.push({ x, z, w, d, yaw });
  };
  for (let i = 0; i < 70; i++) {
    const x = rng.range(-38, 42), z = rng.range(-36, 38);
    const w = rng.range(6, 9.5), d = rng.range(5.5, 8);
    const yaw = Math.abs(z) < Math.abs(x) * 0.8 ? (z > 0 ? 0 : Math.PI) : (x > 0 ? Math.PI / 2 : -Math.PI / 2);
    tryHouse(x, z, w, d, yaw + rng.range(-0.08, 0.08));
    if (houses.length >= 15) break;
  }
  const points = [
    { name: 'A', label: 'Bauernhof', x: -62, z: 40, r: 11 },
    { name: 'B', label: 'Dorfplatz', x: 2, z: 2, r: 10 },
    { name: 'C', label: 'Funkturm', x: 58, z: -46, r: 10 },
    { name: 'D', label: 'Steinbruch', x: 48, z: 58, r: 12 },
    { name: 'E', label: 'Mühle', x: -48, z: -52, r: 10 },
  ];
  const bases = [{ x: -112, z: 0, yaw: -Math.PI / 2 }, { x: 112, z: -2, yaw: Math.PI / 2 }];
  const flats = houses.map((h) => ({ x: h.x, z: h.z, w: h.w + 3, d: h.d + 3, h: 0, fall: 7 }));
  const height = (x, z) => {
    let y = noise.fbm(x / 120 + 3, z / 120 + 7, 4) * 22 + noise.fbm(x / 35, z / 35, 3) * 3;
    const valley = 1 - smoothstep(30, 75, Math.hypot(x * 0.9, z));
    y = y * (1 - valley * 0.85);
    y += Math.exp(-((x - 58) ** 2 + (z + 46) ** 2) / 900) * 9; // Funkturm-Hügel
    y += smoothstep(H - 30, H - 2, Math.max(Math.abs(x), Math.abs(z))) * 14;
    return y;
  };
  // Häuser auf geglättete Höhe setzen
  for (const f of flats) { f.h = height(f.x, f.z); }
  flats.push(...bases.map((b) => ({ x: b.x, z: b.z, r: 14, h: height(b.x, b.z), fall: 10 })));
  flats.push(...points.map((p) => ({ x: p.x, z: p.z, r: p.r * 0.6, h: height(p.x, p.z), fall: 10 })));
  const color = (x, z, y, slope) => {
    const n = noise(x * 0.15, z * 0.15) * 0.5 + 0.5;
    if (nearRoad(roads, x, z) < 3.2) return n > 0.5 ? 0x9c8a66 : 0x8f7f5d;
    if (slope > 0.35) return n > 0.5 ? 0x7d7362 : 0x6e6656;
    if (slope > 0.2) return 0x6f7d3e;
    const r = noise(x * 0.04 + 9, z * 0.04) * 0.5 + 0.5;
    return r > 0.62 ? (n > 0.5 ? 0x8ea04d : 0x84984a) : (n > 0.5 ? 0x6f9a42 : 0x67913d);
  };
  const { b } = createWorld({ size, height, color, flats, seed });

  // --- Häuser
  const wallCols = [0xe0d4ba, 0xd8c7a0, 0xc9b79a, 0xe6dfcf, 0xbfa58a], roofCols = [0x9b4a35, 0x8a3f2e, 0x6e5a4a, 0x7a4234];
  for (const h of houses) b.house(h.x, h.z, h.w, h.d, h.yaw, { color: rng.pick(wallCols), roof: rng.pick(roofCols), doors: rng() < 0.5 ? ['front', 'back'] : ['front', 'left'] });
  // --- A: Bauernhof (Scheune + Zäune + Heuballen)
  b.house(-66, 46, 12, 8, 0.1, { color: 0x8a5a3a, roof: 0x5a4a3a, mat: MAT.wood, h: 3.6, doors: ['front', 'back', 'left'] });
  b.house(-52, 32, 7, 6, -0.4, { color: 0xe0d4ba, roof: 0x8a3f2e });
  b.fence(-80, 25, -80, 60); b.fence(-80, 60, -45, 62); b.fence(-45, 62, -44, 50);
  for (let i = 0; i < 6; i++) b.cyl(-58 + rng.range(-6, 6), b.ground(-58, 48) - 0.1, 50 + rng.range(-4, 4), 0.75, 1.2, 0xd8c070, 8, MAT.dirt, { yaw: rng() * 3 });
  b.crate(-60, 38); b.crate(-61.3, 38.4, 1, 0.3); b.car(-55, 44, 1.2, 0x5d7a3a);
  // --- B: Dorfplatz
  b.cyl(2, b.ground(2, 2) - 0.1, 2, 1.1, 0.9, 0x9d998f, 9, MAT.stone);
  b.sandbags(-6, -3, 4, 0.3); b.sandbags(9, 7, 4, -0.5); b.car(-3, 9, 0.4, 0x8a2f2f); b.car(10, -5, 2.2, 0x2f5a8a);
  b.crate(6, 10); b.crate(-8, 6, 1.1, 0.5);
  // --- C: Funkturm-Hügel mit Stellung
  sandbagFort(b, 58, -46, 6, 0.3);
  const ty = b.ground(58, -46);
  for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [1.2, 1.2], [-1.2, 1.2]]) b.cyl(58 + dx, ty, -46 + dz, 0.1, 22, 0x9a3a2a, 4, MAT.metal, { rTop: 0.05 });
  for (let k = 0; k < 7; k++) b.box(58, ty + 2 + k * 3, -46, 2.6, 0.12, 2.6, 0, k % 2 ? 0xdddddd : 0x9a3a2a, MAT.metal, { collide: false });
  b.house(64, -38, 5, 4, 0.6, { flat: true, color: 0xb5b0a0, mat: MAT.concrete, doors: ['front'] });
  // --- D: Steinbruch
  for (let i = 0; i < 16; i++) { const a = rng() * 6.28, r = rng.range(3, 15); b.rock(48 + Math.cos(a) * r, 58 + Math.sin(a) * r, rng.range(0.8, 2.2), 0x8b877e); }
  b.crate(44, 55); b.crate(52, 60, 1.2, 0.5); b.platform(56, 50, 0.4, 1.8, 3.2);
  // --- E: Mühle (Turm + Flügel)
  const my = b.ground(-48, -52);
  b.cyl(-48, my, -52, 3.0, 8, 0xd9cdb4, 10, MAT.brick, { rTop: 2.2 });
  b.cyl(-48, my + 8, -52, 2.5, 2.5, 0x6e4a32, 10, MAT.wood, { rTop: 0.3 });
  // Flügelkreuz: Achse, Holme, Sprossen und halb bespannte Gitter – um die Nabe gedreht
  const hy = my + 8.3, hz = -49.0, blade = (k, sx, sy, sz, ox, oy, col, oz = 0) => b.box(-48, hy, hz, sx, sy, sz, 0, col, MAT.wood, { collide: false, roll: k * Math.PI / 2 + 0.3, off: [ox, oy, oz] });
  b.box(-48, hy - 0.2, -50.2, 0.4, 0.4, 2.6, 0, 0x5a4330, MAT.wood, { collide: false });
  for (let k = 0; k < 4; k++) {
    blade(k, 6.2, 0.2, 0.18, 3.1, -0.1, 0x6a4f38); blade(k, 4.9, 0.06, 0.05, 3.7, 1.05, 0x7a5d42); blade(k, 4.9, 0.06, 0.05, 3.7, -0.45, 0x7a5d42);
    for (let i = 0; i < 13; i++) blade(k, 0.05, 1.55, 0.05, 1.28 + i * 0.405, -0.43, 0x7a5d42);
    blade(k, 2.6, 0.95, 0.02, 4.8, 0.1, 0xcfc4ac, 0.05);
  }
  sandbagFort(b, -42, -46, 4.5, 1.2, 1);
  b.fence(-60, -40, -36, -40);
  // --- Basen
  addBase(b, bases[0].x, bases[0].z, bases[0].yaw, 0);
  addBase(b, bases[1].x, bases[1].z, bases[1].yaw, 1);
  // --- Natur
  const avoid = [...houses.map((h) => [h.x, h.z, Math.max(h.w, h.d) * 0.9 + 2]), ...points.map((p) => [p.x, p.z, p.r + 3]), ...bases.map((q) => [q.x, q.z, 18])];
  const roadAvoid = (x, z) => nearRoad(roads, x, z) > 5;
  scatter(b, rng, 260, [-H + 6, -H + 6, H - 6, H - 6], avoid, (x, z) => {
    if (!roadAvoid(x, z)) return false;
    const inValley = Math.hypot(x, z) < 45; if (inValley && rng() < 0.85) return false;
    const n = noise(x * 0.02 + 4, z * 0.02) ; if (n < -0.05 && rng() < 0.8) return false; // Waldstücke
    b.tree(x, z, rng.range(0.8, 1.35), rng() < 0.55 ? 'pine' : 'oak');
  });
  scatter(b, rng, 140, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { if (!roadAvoid(x, z)) return false; b.bush(x, z, rng.range(0.7, 1.4)); });
  scatter(b, rng, 50, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { b.rock(x, z, rng.range(0.6, 1.6)); });
  // Deckungen im Gelände
  scatter(b, rng, 22, [-90, -90, 90, 90], avoid, (x, z) => { if (!roadAvoid(x, z)) return false; b.sandbags(x, z, rng.range(2.5, 4.5), rng() * 3, 1.0); });

  return {
    id: 'village', name: 'Hügeldorf', size, points, bases, cover: b.coverSpots, builder: b, viewDist: 170,
    bounds: { minX: -H + 4, maxX: H - 4, minZ: -H + 4, maxZ: H - 4 },
    env: { sky: 0x8fbce8, horizon: 0xdfe9f0, fog: 0xc9d8e2, fogNear: 60, fogFar: 330, sun: 0xfff2dd, sunI: 2.4, hemiSky: 0xcfe3ff, hemiGround: 0x5e6a3a, hemiI: 1.15, sunDir: [0.576, 0.741, 0.346], skyImg: 'kloofendal_48d_partly_cloudy', skyU: 0.5938 },
    wind: { x: rng.range(-4, 4), z: rng.range(-3, 3) },
  };
}
