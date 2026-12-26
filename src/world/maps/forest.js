import { createWorld, scatter, sandbagFort, addBase, addWater, distToSeg, nearRoad, makeRng, makeNoise, MAT } from './common.js';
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
    { name: 'A', label: 'Bunker', x: -64, z: -10, r: 13 },
    { name: 'B', label: 'Brücke', x: creekX(0), z: 0, r: 11 },
    { name: 'C', label: 'Holzfällerlager', x: -12, z: 70, r: 12 },
    { name: 'D', label: 'Schützengraben', x: 60, z: 36, r: 12 },
    { name: 'E', label: 'Steinkreis', x: -6, z: -72, r: 11 },
  ];
  const bases = [{ x: -114, z: 6, yaw: -Math.PI / 2 }, { x: 114, z: -6, yaw: Math.PI / 2 }];
  const bridges = [-70, 0, 62].map((z) => ({ z, x: creekX(z) }));
  // Forstwege: vom Westlager über die Brücke zum Schützengraben, Abzweig zum Holzfällerlager
  const wege = [[[-122, 6], [-96, 9], [-62, 13], [-34, 8], [creekX(0) - 10, 0], [creekX(0) + 10, 0], [34, 6], [60, 10], [92, 1], [122, -6]], [[-30, 7], [-22, 28], [-24, 48], [-20, 64], [-27, 82], [-24, 122]], [[24, 4], [27, -30], [18, -62], [6, -72]]];
  const height = (x, z) => {
    let y = noise.fbm(x / 95 + 11, z / 95 - 4, 4) * 20 + noise.fbm(x / 28, z / 28, 2) * 2.2;
    const cd = Math.abs(x - creekX(z));
    y = y * smoothstep(4, 30, cd) + (WATER - 0.9) * (1 - smoothstep(3, 8, cd)) + 2 * smoothstep(8, 30, cd) * 0;
    const hd = smoothstep(22, 38, Math.hypot(x - 60, z - 36)); y = Math.max(y, WATER + 2.4) * (1 - hd) + y * hd;   // Schützengraben bleibt trocken
    const td = trenchD(x, z);
    if (td < 1.6) y -= 1.45 * (1 - smoothstep(0.9, 1.6, td));
    y += smoothstep(H - 28, H - 2, Math.max(Math.abs(x), Math.abs(z))) * 16;
    return y;
  };
  const DECK = WATER + 1.1;
  const saege = { x: -40, z: 73, w: 19, d: 11, yaw: 0.06 };
  const flats = bridges.flatMap((br) => [{ x: br.x - 8.5, z: br.z, r: 2.5, h: DECK, fall: 6 }, { x: br.x + 8.5, z: br.z, r: 2.5, h: DECK, fall: 6 }]);
  for (const p of points) if (p.name !== 'D' && p.name !== 'B') flats.push({ x: p.x, z: p.z, r: p.r * 0.7, h: Math.max(height(p.x, p.z), WATER + 0.9), fall: 10 });
  flats.push({ x: saege.x, z: saege.z, w: saege.w + 5, d: saege.d + 5, h: Math.max(height(saege.x, saege.z), WATER + 0.9), fall: 8 }, { x: 90, z: 76, r: 9, h: Math.max(height(90, 76), WATER + 0.9), fall: 8 });
  for (const b of bases) flats.push({ x: b.x, z: b.z, r: 14, h: height(b.x, b.z), fall: 10 });
  const color = (x, z, y, slope) => {
    const n = noise(x * 0.2, z * 0.2) * 0.5 + 0.5;
    if (y < WATER + 0.25) return n > 0.5 ? 0x6b5f45 : 0x5f553e;
    if (trenchD(x, z) < 1.7) return n > 0.5 ? 0x6a5638 : 0x5e4c31;
    if (nearRoad(wege, x, z) < 1.7 + n * 0.5) return n > 0.5 ? 0x75613f : 0x685638;   // Forstweg
    if (slope > 0.38) return n > 0.5 ? 0x6e6a5c : 0x625e52;
    const m = noise(x * 0.03 - 7, z * 0.03) * 0.5 + 0.5;
    return m > 0.55 ? (n > 0.5 ? 0x5b7d36 : 0x527331) : (n > 0.5 ? 0x4c6f2f : 0x46672b);
  };
  const { b } = createWorld({ size, height, color, flats, seed, natur: { seed, regen: 0.9, wege: wege.map((p) => ({ p, w: 3 })), fest: (x, z) => Math.max(1 - smoothstep(9, 16, Math.abs(x - creekX(z))), 1 - smoothstep(2.6, 5, trenchD(x, z))) } });
  addWater(WATER, size, 0x3d6f7a, { gischt: 0 });

  // --- Brücken (Holz)
  for (const br of bridges) {
    b.bruecke(br.x, DECK, br.z, 18, 3.4, 2.4, true);
  }
  // --- A: Betonbunker mit Sehschlitzen
  b.house(-62, -18, 9, 7, 0.2, { flat: true, h: 2.6, color: 0x9a978c, roof: 0x8a877c, mat: MAT.concrete, doors: ['back'], base: 0x8a877c });
  b.house(-78, -26, 6.5, 5.5, 0.25, { flat: true, h: 2.6, color: 0x9a978c, roof: 0x8a877c, mat: MAT.concrete, doors: ['front'], raum: ['wache'], base: 0x8a877c }); b.mast(-84, -12, 1.1, 0.35, 17); b.zelt(-73, -5, 0.3); b.zelt(-79, -4, 0.15); b.fahnenmast(-54, -12, 7, 1.6, 1, 0x6a6f5a, 0.4);
  sandbagFort(b, -62, -18, 9, 0.2, 2);
  // --- B: Brücke – Sandsäcke an beiden Ufern
  b.sandbags(points[1].x - 9, -5, 3.5, 0.2); b.sandbags(points[1].x + 9, 5, 3.5, 0.2); b.crate(points[1].x - 10, 6); b.crate(points[1].x + 10, -6, 1.1, 0.4);
  // --- C: Holzfällerlager
  b.house(-14, 80, 9, 7, 0.3, { color: 0x7d6142, roof: 0x4a3c30, mat: MAT.wood, stock: 2, doors: ['front', 'left'] });
  b.stahlhalle(saege.x, saege.z, saege.w, saege.d, saege.yaw, { h: 4.6, first: 1.3, farbe: 0x7a6a55, dach: 0x6d4a36, tore: [{ s: 'front', at: -4, b: 4.2, h: 3.8 }, { s: 'back', at: 4, b: 4.2, h: 3.8 }, { s: 'right', at: 0, b: 4, h: 3.8 }], buehne: 'back' });   // Sägewerk
  b.stammstapel(-39, 85, 0.1, 6, 0.26, 4, 5); b.stammstapel(-48, 85, -0.05, 6, 0.24, 3, 5); b.heli(90, 76, 2.2, 0x2a2b26); for (const [x, z] of [[84, 72], [95, 82], [86, 83]]) b.requisite('rostfass', x, z, x, 0x4a3a2e);   // Sägewerk, abgeschossener Hubschrauber
  b.house(-4, 64, 6, 5, -0.5, { color: 0x7d5f3e, roof: 0x5a4632, mat: MAT.wood, doors: ['front'] });
  for (const [lx, lz, yaw] of [[-24, 70, 0.3], [-22, 61, 1.2], [-5, 72.5, 0.15], [-12, 59, 0.05]]) b.stammstapel(lx, lz, yaw, 5, 0.22, 3, 4);
  b.stamm(-13, 68.5, 4.2, 0.3, 0.9, { deckung: true }); for (const [x, z] of [[-9.5, 70], [-15.6, 66.6], [-18, 64], [-20.4, 74], [-6, 69.6]]) b.stumpf(x, z, 0.45, 0.28); b.requisite('holz', ...b.frame(-14, 80, 0.3, 0).p(4.95, 1.6), 0.3 + Math.PI / 2);
  b.gastank(-4, 86, 0.4); b.gasflasche(-7.4, 66); b.gasflasche(-7.1, 66.3); b.barrel(-20, 68, 0x8a3d3d); b.barrel(-19.3, 68.3, 0x8a3d3d); b.gasgestell(-52, -12, 0.2);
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
  b.rock(-7, -76.5, 1.9, 0x7d796f); b.rock(-3.4, -75.8, 1.3, 0x7d796f);
  // --- Basen
  addBase(b, bases[0].x, bases[0].z, bases[0].yaw, 0);
  addBase(b, bases[1].x, bases[1].z, bases[1].yaw, 1);
  // --- Dichter Wald
  const avoid = [[saege.x, saege.z, 14], [-14, 80, 8], [-78, -26, 7], [-84, -12, 4], [-76, -4, 6], [90, 76, 10], [-43, 85, 7], ...points.map((p) => [p.x, p.z, p.r + 2]), ...bases.map((q) => [q.x, q.z, 18]), ...bridges.map((q) => [q.x, q.z, 12])];
  scatter(b, rng, 900, [-H + 5, -H + 5, H - 5, H - 5], avoid, (x, z) => {
    if (nearRoad(wege, x, z) < 3.4 || Math.abs(x - creekX(z)) < 7 || trenchD(x, z) < 3 || b.ground(x, z) < WATER + 0.4) return false;   // keine Bäume im Bach oder in Tümpeln
    const n = noise(x * 0.025 + 1, z * 0.025 + 3);
    if (n < -0.25 && rng() < 0.7) return false; // Lichtungen
    b.tree(x, z, rng.range(0.85, 1.5), rng() < 0.7 ? 'pine' : 'oak');
  });
  scatter(b, rng, 380, [-H + 5, -H + 5, H - 5, H - 5], avoid, (x, z) => { if (nearRoad(wege, x, z) < 2.6 || Math.abs(x - creekX(z)) < 5 || b.ground(x, z) < WATER + 0.3) return false; b.bush(x, z, rng.range(0.7, 1.5), rng() < 0.5 ? 0x4a7a32 : 0x3f6b2c); });
  scatter(b, rng, 90, [-H + 5, -H + 5, H - 5, H - 5], avoid, (x, z) => { if (nearRoad(wege, x, z) < 3 || Math.abs(x - creekX(z)) < 5) return false; b.rock(x, z, rng.range(0.6, 1.9)); });
  // Umgestürzte Baumstämme als Deckung
  let placed = 0;
  scatter(b, rng, 40, [-100, -100, 100, 100], avoid, (x, z) => {
    if (nearRoad(wege, x, z) < 5 || Math.abs(x - creekX(z)) < 7 || b.ground(x, z) < WATER + 0.4) return false;
    const yaw = rng() * 3, ex = Math.cos(yaw) * 2.6, ez = -Math.sin(yaw) * 2.6, h0 = b.ground(x - ex, z - ez), h1 = b.ground(x + ex, z + ez), y = (h0 + h1) / 2;   // liegt am Hang auf
    void y; b.stamm(x, z, 6, 0.38, yaw, { v: placed++ % 3 });
    b.coverSpots.push({ x, z, r: 0.4, h: 0.8, wall: true, yaw });
  });

  b.beleben({ frei: [...points.map((p) => [p.x, p.z, p.r * 0.45]), ...bases.map((q) => [q.x, q.z, 13])], wasser: WATER, gruppen: [['holzschlag', 14], ['korb', 9], ['sperre', 4], ['faesser', 4], ['karren', 2], ['paletten', 4]] });
  return {
    id: 'forest', name: 'Waldfront', size, points, bases, cover: b.coverSpots, builder: b, wege: wege.map((p) => ({ p, w: 1.8 })), viewDist: 120, waterLevel: WATER,
    bounds: { minX: -H + 4, maxX: H - 4, minZ: -H + 4, maxZ: H - 4 },
    env: { sky: 0x7fa7c9, sicht: 1800, sonne: 28, horizon: 0xc9d6d8, fog: 0xa9b8b4, fogNear: 30, fogFar: 210, sun: 0xffe8c8, sunI: 2.1, hemiSky: 0xbcd3e6, hemiGround: 0x3d4a2a, hemiI: 1.1, sunDir: [-0.483, 0.634, 0.604], skyImg: 'kloofendal_38d_partly_cloudy', skyU: 0.6016, exposure: 0.8 },
    wind: { x: rng.range(-3, 3), z: rng.range(-3, 3) },
  };
}
