import { createWorld, scatter, sandbagFort, addBase, makeRng, makeNoise, MAT } from './common.js';
import { smoothstep } from '../../core/utils.js';

/** Wüstenstadt: Lehmhäuser mit Flachdächern, Marktplatz, Oase, Tankstelle, Kaserne */
export function buildDesert(seed = 47) {
  const size = 260, H = size / 2;
  const rng = makeRng(seed), noise = makeNoise(seed);
  const points = [
    { name: 'A', label: 'Marktplatz', x: -8, z: 4, r: 11 },
    { name: 'B', label: 'Wasserturm', x: 36, z: -34, r: 10 },
    { name: 'C', label: 'Oase', x: -52, z: 58, r: 12 },
    { name: 'D', label: 'Tankstelle', x: 62, z: 52, r: 11 },
    { name: 'E', label: 'Kaserne', x: -60, z: -56, r: 13 },
  ];
  const bases = [{ x: -114, z: 0, yaw: -Math.PI / 2 }, { x: 114, z: 0, yaw: Math.PI / 2 }];
  // Stadtraster mit Gassen
  const houses = [];
  for (let gx = -4; gx <= 4; gx++) for (let gz = -4; gz <= 4; gz++) {
    const x = gx * 12 + rng.range(-1.5, 1.5) - 4, z = gz * 12 + rng.range(-1.5, 1.5);
    if (Math.hypot(x + 8, z - 4) < 14) continue; // Marktplatz frei
    if (Math.hypot(x - 36, z + 34) < 10) continue;
    if (rng() < 0.28) continue;
    houses.push({ x, z, w: rng.range(6, 9), d: rng.range(6, 8.5), yaw: (rng() < 0.5 ? 0 : Math.PI / 2) + rng.range(-0.03, 0.03) });
  }
  const height = (x, z) => {
    let y = noise.fbm(x / 70, z / 70, 3) * 5 + Math.max(0, noise.fbm(x / 30 + 5, z / 30, 2)) * 4;
    const town = 1 - smoothstep(76, 100, Math.hypot(x, z)); // ganze Stadt eben (Häuser bis r≈71 m)
    y *= 1 - town * 0.9;
    y += smoothstep(H - 30, H - 2, Math.max(Math.abs(x), Math.abs(z))) * 15;
    if (Math.hypot(x + 52, z - 58) < 7) y -= 1.6 * (1 - Math.hypot(x + 52, z - 58) / 7); // Oasenteich
    return y;
  };
  const flats = houses.map((h) => ({ x: h.x, z: h.z, w: h.w + 2, d: h.d + 2, h: height(h.x, h.z), fall: 5 }));
  for (const p of points) if (p.name !== 'C') flats.push({ x: p.x, z: p.z, r: p.r * 0.7, h: height(p.x, p.z), fall: 8 });
  for (const q of bases) flats.push({ x: q.x, z: q.z, r: 14, h: height(q.x, q.z), fall: 10 });
  const color = (x, z, y, slope) => {
    const n = noise(x * 0.18, z * 0.18) * 0.5 + 0.5;
    if (Math.hypot(x + 52, z - 58) < 13) return n > 0.5 ? 0x9aa652 : 0x8c9a4a;
    if (slope > 0.3) return n > 0.5 ? 0xc29a68 : 0xb58e5e;
    return n > 0.5 ? 0xe0c48e : 0xd8bc86;
  };
  const { b } = createWorld({ size, height, color, flats, seed, groundMat: MAT.sand });
  // Teich als kleine Wasserfläche
  { const pond = b.box(-52, height(-52, 58) + 0.6, 58, 9, 0.05, 9, 0.3, 0x3f8f9a, MAT.foliage, { collide: false }); void pond; }
  // --- Häuser
  const wc = [0xd9b98a, 0xcfae7c, 0xe2c79c, 0xc9a474, 0xdcc199];
  for (const h of houses) {
    b.house(h.x, h.z, h.w, h.d, h.yaw, { flat: true, h: rng() < 0.2 ? 5.6 : 3.0, color: rng.pick(wc), roof: 0xbf9e6e, mat: MAT.adobe, doors: rng() < 0.5 ? ['front', 'back'] : ['left', 'right'], base: 0xb89a6a });
    if (rng() < 0.35) { // Hofmauer
      const f = b.frame(h.x, h.z, h.yaw, b.ground(h.x, h.z));
      const [x0, z0] = f.p(-h.w / 2 - 1.5, h.d / 2 + 0.3), [x1, z1] = f.p(-h.w / 2 - 1.5, h.d / 2 + 4.5);
      b.wall(x0, z0, x1, z1, b.ground(x0, z0) - 0.1, 2.0, 0.35, 0xcfae7c, MAT.adobe);
    }
  }
  // --- A: Marktplatz mit Ständen
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, x = -8 + Math.cos(a) * 7, z = 4 + Math.sin(a) * 7, y = b.ground(x, z);
    for (const [dx, dz] of [[-1.2, -1], [1.2, -1], [-1.2, 1], [1.2, 1]]) b.box(x + dx, y, z + dz, 0.1, 2.3, 0.1, 0, 0x7a5a38, MAT.wood, { collide: false });
    b.box(x, y + 2.3, z, 2.8, 0.06, 2.4, a, rng.pick([0xb83a3a, 0x3a6ab8, 0xd8a83a, 0x3a9a5a]), MAT.foliage, { collide: false });
    b.table(x, y, z, 2.2, 0.9, 1.0, a, 0x8a6a45);
  }
  b.cyl(-8, b.ground(-8, 4), 4, 1.4, 1.0, 0xbfa57e, 10, MAT.stone);
  // --- B: Wasserturm
  const wy = b.ground(36, -34);
  for (const [dx, dz] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) b.box(36 + dx, wy, -34 + dz, 0.35, 9, 0.35, 0, 0x7a7a72, MAT.metal);
  b.cyl(36, wy + 9, -34, 3.2, 4, 0xc9c2b2, 12, MAT.metal);
  b.cyl(36, wy + 13, -34, 3.4, 1.2, 0xb0a898, 12, MAT.metal, { rTop: 0.4, collide: false });
  sandbagFort(b, 36, -34, 6.5, 0.5, 2);
  // --- C: Oase
  for (let i = 0; i < 14; i++) { const a = rng() * 6.28, r = rng.range(7, 14); b.tree(-52 + Math.cos(a) * r, 58 + Math.sin(a) * r, rng.range(0.9, 1.3), 'palm'); }
  for (let i = 0; i < 10; i++) { const a = rng() * 6.28, r = rng.range(8, 15); b.bush(-52 + Math.cos(a) * r, 58 + Math.sin(a) * r, rng.range(0.7, 1.2), 0x6a8a3a); }
  b.house(-40, 66, 6, 5, 0.4, { flat: true, color: 0xd9b98a, roof: 0xbf9e6e, mat: MAT.adobe, doors: ['front'] });
  // --- D: Tankstelle
  const ty = b.ground(62, 52);
  b.box(62, ty + 4.2, 52, 14, 0.4, 8, 0.2, 0xdddddd, MAT.metal);
  for (const [dx, dz] of [[-5, -2.5], [5, -2.5], [-5, 2.5], [5, 2.5]]) { const f = b.frame(62, 52, 0.2, ty); const [x, z] = f.p(dx, dz); b.box(x, ty, z, 0.4, 4.2, 0.4, 0.2, 0xcc3333, MAT.metal); }
  for (const dx of [-2.5, 2.5]) { const f = b.frame(62, 52, 0.2, ty); const [x, z] = f.p(dx, 0); b.box(x, ty, z, 0.8, 1.6, 0.6, 0.2, 0xcc3333, MAT.metal); }
  b.house(66, 64, 9, 6, 0.2, { flat: true, color: 0xe8e2d4, roof: 0xcc3333, mat: MAT.brick, doors: ['front'] });
  b.car(56, 48, 1.8, 0xdddddd); b.car(68, 44, 0.3, 0x2f5a8a);
  // --- E: Kaserne (ummauertes Gelände)
  const kx = -60, kz = -56, R = 16;
  for (const [x0, z0, x1, z1, gate] of [[kx - R, kz - R, kx + R, kz - R, 1], [kx + R, kz - R, kx + R, kz + R, 0], [kx + R, kz + R, kx - R, kz + R, 1], [kx - R, kz + R, kx - R, kz - R, 0]]) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    b.wall(x0, z0, x1, z1, b.ground((x0 + x1) / 2, (z0 + z1) / 2) - 0.2, 2.6, 0.5, 0xcfae7c, MAT.adobe, gate ? [{ at: len / 2, w: 4, y0: 0, y1: 2.6 }] : [{ at: len * 0.3, w: 1.6, y0: 1.4, y1: 2.0 }, { at: len * 0.7, w: 1.6, y0: 1.4, y1: 2.0 }]);
  }
  b.house(kx - 5, kz, 10, 7, Math.PI / 2, { flat: true, h: 3.2, color: 0xc9a474, roof: 0xbf9e6e, mat: MAT.adobe, doors: ['front', 'back'] });
  b.house(kx + 7, kz - 6, 7, 6, 0, { flat: true, color: 0xd9b98a, roof: 0xbf9e6e, mat: MAT.adobe, doors: ['front'] });
  b.platform(kx + 12, kz + 12, Math.PI, 2.6, 3);
  sandbagFort(b, kx + 4, kz + 6, 3.5, 0, 1);
  // --- Basen
  addBase(b, bases[0].x, bases[0].z, bases[0].yaw, 0);
  addBase(b, bases[1].x, bases[1].z, bases[1].yaw, 1);
  // --- Umgebung
  const avoid = [...houses.map((h) => [h.x, h.z, Math.max(h.w, h.d) * 0.85]), ...points.map((p) => [p.x, p.z, p.r + 2]), ...bases.map((q) => [q.x, q.z, 18]), [kx, kz, R + 3]];
  scatter(b, rng, 70, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { b.rock(x, z, rng.range(0.7, 2.2), 0xb09070); });
  scatter(b, rng, 50, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { if (Math.hypot(x, z) < 60) return false; b.bush(x, z, rng.range(0.5, 0.9), 0x8a8a4a); });
  scatter(b, rng, 26, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { b.tree(x, z, rng.range(0.8, 1.2), 'palm'); });
  scatter(b, rng, 14, [-90, -90, 90, 90], avoid, (x, z) => { b.car(x, z, rng() * 6, rng.pick([0xdddddd, 0x8a2f2f, 0xc9a23a, 0x5a6a3a])); });
  scatter(b, rng, 30, [-95, -95, 95, 95], avoid, (x, z) => { b.sandbags(x, z, rng.range(2.5, 4.5), rng() * 3); });
  scatter(b, rng, 20, [-80, -80, 80, 80], avoid, (x, z) => { b.crate(x, z, rng.range(0.9, 1.2), rng() * 3); });

  return {
    id: 'desert', name: 'Wüstenstadt', size, points, bases, cover: b.coverSpots, builder: b, viewDist: 190,
    bounds: { minX: -H + 4, maxX: H - 4, minZ: -H + 4, maxZ: H - 4 },
    env: { sky: 0x7fb3e0, horizon: 0xf0dfc0, fog: 0xe8d6b4, fogNear: 70, fogFar: 380, sun: 0xfff0d0, sunI: 2.9, hemiSky: 0xdce9f5, hemiGround: 0x9a7a52, hemiI: 1.15, sunDir: [0.610, 0.681, 0.406], skyImg: 'kloofendal_43d_clear', skyU: 0.5996, skySpread: 0.25, skyGain: 1.25 },
    wind: { x: rng.range(-5, 5), z: rng.range(-5, 5) },
  };
}
