import { createWorld, scatter, sandbagFort, addBase, nearRoad, makeRng, makeNoise, MAT } from './common.js';
import { smoothstep } from '../../core/utils.js';

/** Industriepark: Werkshallen, Gleisanlage mit Güterwagen, Tanklager mit Rohrbrücke, Kesselhaus mit Schornstein, Verwaltung */
export function buildIndustrie(seed = 23) {
  const size = 260, H = size / 2;
  const rng = makeRng(seed), noise = makeNoise(seed);
  const RAIL_Z = -18;
  const roads = [[[-125, 14], [-60, 16], [0, 14], [60, 16], [125, 14]], [[-58, -110], [-56, -40], [-58, 14]], [[52, 14], [54, 70], [50, 110]], [[0, 14], [2, 70]]];
  const points = [
    { name: 'A', label: 'Lagerhalle', x: -60, z: 46, r: 12 },
    { name: 'B', label: 'Gleisanlage', x: 4, z: RAIL_Z, r: 11 },
    { name: 'C', label: 'Tanklager', x: 62, z: -58, r: 12 },
    { name: 'D', label: 'Kesselhaus', x: 58, z: 48, r: 11 },
    { name: 'E', label: 'Verwaltung', x: -60, z: -56, r: 11 },
  ];
  const bases = [{ x: -113, z: 0, yaw: -Math.PI / 2 }, { x: 113, z: 0, yaw: Math.PI / 2 }];
  // Bauwerke (Mittelpunkt, Maße) – der Boden darunter wird eingeebnet
  const halls = [
    { x: -62, z: 46, w: 30, d: 18, yaw: 0.0, h: 7.5, col: 0x8f9aa0, roof: 0x6b767c },
    { x: -2, z: 48, w: 24, d: 14, yaw: Math.PI / 2, h: 6.5, col: 0x9aa09a, roof: 0x707670 },
    { x: 8, z: -62, w: 26, d: 16, yaw: 0.05, h: 7.0, col: 0xa59a88, roof: 0x7a7064 },
  ];
  const blocks = [
    { x: -60, z: -58, w: 16, d: 10, yaw: 0, h: 6.2, col: 0xc9c2b4, roof: 0xa8a294, mat: MAT.concrete, doors: ['front', 'back', 'left'] },   // Verwaltung
    { x: 60, z: 52, w: 13, d: 10, yaw: 0.1, h: 6.0, col: 0x9a5a42, roof: 0x5a4a42, mat: MAT.brick, doors: ['front', 'back'] },                // Kesselhaus
    { x: -30, z: -62, w: 8, d: 6, yaw: 0, h: 3.0, col: 0xd0c8b8, roof: 0xa49c8c, mat: MAT.brick, doors: ['front'] },                       // Pförtner
    { x: 30, z: 52, w: 9, d: 7, yaw: -0.08, h: 3.2, col: 0xb5b0a0, roof: 0x8f8a7c, mat: MAT.concrete, doors: ['front', 'left'] },          // Werkstatt
  ];
  const flats = [...halls, ...blocks].map((h) => ({ x: h.x, z: h.z, w: h.w + 4, d: h.d + 4, h: 0, fall: 8 }));
  const height = (x, z) => {
    let y = noise.fbm(x / 140 + 1, z / 140 + 5, 3) * 3.5 + noise.fbm(x / 40, z / 40, 2) * 0.6;
    y += smoothstep(H - 34, H - 2, Math.max(Math.abs(x), Math.abs(z))) * 13;   // Böschung am Rand des Werksgeländes
    y *= 1 - Math.exp(-((z - RAIL_Z) ** 2) / 60) * 0.85;                     // Gleisbett eben
    return y;
  };
  for (const f of flats) f.h = height(f.x, f.z);
  flats.push(...bases.map((q) => ({ x: q.x, z: q.z, r: 14, h: height(q.x, q.z), fall: 10 })));
  flats.push(...points.map((p) => ({ x: p.x, z: p.z, r: p.r * 0.6, h: height(p.x, p.z), fall: 10 })));
  const color = (x, z, y, slope) => {
    const n = noise(x * 0.17, z * 0.17) * 0.5 + 0.5, r = noise(x * 0.035 + 7, z * 0.035) * 0.5 + 0.5;
    if (nearRoad(roads, x, z) < 4) return n > 0.5 ? 0x6e6c68 : 0x64625e;                 // Asphalt
    if (Math.abs(z - RAIL_Z) < 3.2 && Math.abs(x) < 104) return n > 0.5 ? 0x7a7268 : 0x6c655c;   // Schotter
    if (slope > 0.3) return n > 0.5 ? 0x77705f : 0x6a6454;
    if (r > 0.6) return n > 0.5 ? 0x7f8a4a : 0x748044;                                    // Brachfläche mit Gras
    return n > 0.5 ? 0x8a7c62 : 0x7e7058;                                                  // festgefahrener Boden
  };
  const { b } = createWorld({ size, height, color, flats, seed });

  // --- Hallen und Gebäude
  for (const h of halls) b.house(h.x, h.z, h.w, h.d, h.yaw, { flat: true, h: h.h, color: h.col, roof: h.roof, mat: MAT.sheet, doors: ['front', 'back', 'left', 'right'], doorW: 4.6, doorH: 4.2, noWindows: true, inner: false });
  for (const h of blocks) b.house(h.x, h.z, h.w, h.d, h.yaw, { flat: true, h: h.h, color: h.col, roof: h.roof, mat: h.mat, doors: h.doors });
  // Hallen innen: Kisten, Container, Paletten
  for (const h of halls) {
    const f = b.frame(h.x, h.z, h.yaw, b.ground(h.x, h.z));
    for (let i = 0; i < 5; i++) { const [x, z] = f.p(rng.range(-h.w / 2 + 3, h.w / 2 - 3), rng.range(-h.d / 2 + 3, h.d / 2 - 3)); b.crate(x, z, rng.range(0.9, 1.25), rng() * 3); }
    const [cx, cz] = f.p(-h.w / 4, -h.d / 4); b.container(cx, cz, h.yaw, rng.pick([0x2f6a9a, 0x9a3a2f, 0x3a8a4a]), 1);
  }

  // --- B: Gleisanlage – Schotterbett, Schwellen, Schienen, Güterwagen, Prellböcke
  const gy = (x) => b.ground(x, RAIL_Z);
  for (let x = -102; x <= 102; x += 0.9) b.box(x, gy(x) - 0.08, RAIL_Z, 0.26, 0.2, 2.5, 0, 0x5a4a3a, MAT.wood, { collide: false, jitter: 0.05 });
  for (let x0 = -102; x0 < 102; x0 += 12) for (const s of [-0.72, 0.72]) {
    const x1 = Math.min(102, x0 + 12), y = Math.min(gy(x0), gy(x1), gy((x0 + x1) / 2)) + 0.12;
    b.box((x0 + x1) / 2, y - 0.1, RAIL_Z + s, x1 - x0, 0.25, 0.08, 0, 0x5e5a56, MAT.metal, { collide: false, jitter: 0 });
  }
  for (const ex of [-103.5, 103.5]) b.box(ex, gy(ex) - 0.1, RAIL_Z, 1.2, 1.3, 2.8, 0, 0x8a3a2a, MAT.metal);
  const wagon = (x, col, tank) => {
    const y = Math.min(gy(x - 5), gy(x + 5), gy(x)) + 0.12 + 0.15;   // Schienenoberkante
    for (const dx of [-4, 4]) {
      for (const s of [-0.72, 0.72]) for (const w of [-0.8, 0.8]) b.cyl(x + dx + w, y + 0.42, RAIL_Z + s, 0.42, 0.12, 0x2a2a2a, 14, MAT.metal, { lie: true, yaw: Math.PI / 2, collide: false });
      b.box(x + dx, y + 0.55, RAIL_Z, 2.6, 0.5, 2.0, 0, 0x2f2f2f, MAT.metal);   // Drehgestell
    }
    b.box(x, y + 1.05, RAIL_Z, 12.4, 0.25, 2.9, 0, 0x2f2f2f, MAT.metal);       // Rahmen
    if (tank) { b.cyl(x, y + 2.75, RAIL_Z, 1.4, 11, col, 18, MAT.metal, { lie: true }); for (const dx of [-3.5, 0, 3.5]) b.box(x + dx, y + 1.3, RAIL_Z, 0.5, 0.25, 2.2, 0, 0x2f2f2f, MAT.metal); }
    else { b.box(x, y + 1.3, RAIL_Z, 12, 3.0, 2.8, 0, col, MAT.sheet); b.box(x, y + 4.3, RAIL_Z, 12.1, 0.18, 2.95, 0, 0x5a5a5a, MAT.sheet); }
  };
  wagon(-70, 0x7a3a2a, false); wagon(-56.5, 0x2f5a6a, false); wagon(-28, 0x9a9a92, true); wagon(18, 0x6a5a3a, false); wagon(31.5, 0x7a3a2a, false); wagon(66, 0x9a9a92, true);
  // Bahnsteig mit Laderampe (begehbar) und Stellwerk
  b.box(4, gy(4) - 0.2, RAIL_Z + 5.2, 26, 1.3, 4.4, 0, 0x8c8577, MAT.concrete);
  b.house(-6, RAIL_Z + 12, 6, 5, 0, { flat: true, h: 3.0, color: 0xb87a5a, roof: 0x7a5a4a, mat: MAT.brick, doors: ['front', 'back'] });
  for (let i = 0; i < 5; i++) b.crate(rng.range(-6, 14), RAIL_Z + 5.2 + rng.range(-1.2, 1.2), 1.0, rng() * 3, gy(4) + 1.1);
  sandbagFort(b, 10, RAIL_Z - 6, 3.6, 0.4, 1);

  // --- C: Tanklager mit Rohrbrücke
  const tanks = [[54, -66, 7], [72, -50, 6], [78, -70, 5.5], [48, -46, 4.5]];
  for (const [tx, tz, r] of tanks) {
    const y = b.ground(tx, tz) - 0.15;
    b.cyl(tx, y, tz, r + 0.4, 0.5, 0x8c8577, 16, MAT.concrete);
    b.cyl(tx, y + 0.5, tz, r, 8, 0xd9d6cc, 18, MAT.metal);
    b.cyl(tx, y + 8.5, tz, r, 1.0, 0xc9c6bc, 18, MAT.metal, { rTop: r * 0.55, collide: false });
    for (let k = 0; k < 7; k++) { const a = 0.4 + k * 0.32; b.box(tx + Math.cos(a) * (r + 0.25), y + 0.5 + k * 1.15, tz + Math.sin(a) * (r + 0.25), 0.9, 0.08, 0.5, -a, 0x5a5a5a, MAT.metal, { collide: false }); }   // Wendeltreppe außen
  }
  // Auffangwall um das Tanklager
  b.wall(40, -80, 90, -80, b.ground(65, -80) - 0.2, 1.1, 0.5, 0x8c8577, MAT.concrete);
  b.wall(90, -80, 90, -38, b.ground(90, -59) - 0.2, 1.1, 0.5, 0x8c8577, MAT.concrete);
  b.wall(40, -38, 40, -80, b.ground(40, -59) - 0.2, 1.1, 0.5, 0x8c8577, MAT.concrete, [{ at: 21, w: 5, y0: 0, y1: 1.1 }]);
  // Rohrbrücke vom Tanklager zum Kesselhaus: Stützen mit Querträger, darauf zwei Rohre
  const pz0 = -40, pz1 = 40, px = 46;
  for (let z = pz0; z <= pz1; z += 8) {
    if (Math.abs(z - RAIL_Z) < 4 || nearRoad(roads, px, z) < 4.5) continue;
    const y = b.ground(px, z) - 0.1;
    b.box(px, y, z, 0.45, 4.6, 0.45, 0, 0x6a6a64, MAT.metal);
    b.box(px, y + 4.6, z, 2.4, 0.3, 0.45, 0, 0x6a6a64, MAT.metal);
  }
  { const tops = []; for (let z = pz0; z <= pz1; z += 8) if (!(Math.abs(z - RAIL_Z) < 4 || nearRoad(roads, px, z) < 4.5)) tops.push(b.ground(px, z) - 0.1 + 4.9);
    const py = Math.max(...tops);
    // gleiche Rohrhöhe überall: Stützen dort aufstocken, wo der Boden tiefer liegt
    for (let z = pz0; z <= pz1; z += 8) { if (Math.abs(z - RAIL_Z) < 4 || nearRoad(roads, px, z) < 4.5) continue; const t = b.ground(px, z) - 0.1 + 4.9; if (py - t > 0.01) b.box(px, t, z, 0.45, py - t, 0.45, 0, 0x6a6a64, MAT.metal); b.box(px, py - 0.3, z, 2.4, 0.3, 0.45, 0, 0x6a6a64, MAT.metal); }
    for (const [dx, r, col] of [[-0.55, 0.32, 0x8a8a82], [0.55, 0.24, 0x9a6a3a]]) b.cyl(px + dx, py + r, (pz0 + pz1) / 2, r, pz1 - pz0, col, 14, MAT.metal, { lie: true, yaw: Math.PI / 2, collide: false });
  }

  // --- D: Kesselhaus mit Schornstein und Kohlenhalde
  { const sx = 72, sz = 63, y = b.ground(sx, sz) - 0.2;
    b.box(sx, y, sz, 5.2, 1.6, 5.2, 0, 0x8c8577, MAT.concrete);
    b.cyl(sx, y + 1.6, sz, 2.2, 30, 0x8a4a36, 18, MAT.brick, { rTop: 1.45 });
    for (const k of [10, 20, 29]) b.cyl(sx, y + 1.6 + k, sz, 2.24 - k * 0.0255, 0.5, 0x6a3a2a, 18, MAT.brick, { rTop: 2.2 - k * 0.0255, collide: false });
  }
  for (let i = 0; i < 10; i++) b.rock(44 + rng.range(-5, 5), 62 + rng.range(-4, 4), rng.range(0.6, 1.3), 0x2e2c2a);   // Kohlenhalde
  for (let i = 0; i < 6; i++) b.barrel(48 + rng.range(-3, 3), 42 + rng.range(-3, 3), rng.pick([0x3d6a8a, 0x8a3d3d, 0x6a6a3d]));
  sandbagFort(b, 56, 36, 4.2, 1.0, 2);

  // --- Wasserturm am Gleisdreieck
  { const wx = -24, wz = 4, y = b.ground(wx, wz) - 0.1;
    for (const [dx, dz] of [[-2.2, -2.2], [2.2, -2.2], [2.2, 2.2], [-2.2, 2.2]]) b.box(wx + dx, y, wz + dz, 0.35, 12.2, 0.35, 0, 0x5a5a56, MAT.metal);
    for (const h of [4, 8]) { b.box(wx, y + h, wz - 2.2, 4.8, 0.15, 0.15, 0, 0x5a5a56, MAT.metal, { collide: false }); b.box(wx, y + h, wz + 2.2, 4.8, 0.15, 0.15, 0, 0x5a5a56, MAT.metal, { collide: false }); }
    b.box(wx, y + 12.2, wz, 5.4, 0.3, 5.4, 0, 0x4a4a46, MAT.metal);
    b.cyl(wx, y + 12.5, wz, 2.9, 4.2, 0x7a8a8a, 18, MAT.metal);
    b.cyl(wx, y + 16.7, wz, 2.95, 1.2, 0x5a6a6a, 18, MAT.metal, { rTop: 0.4, collide: false });
  }

  // --- E: Verwaltung mit Parkplatz und Schranke
  for (let i = 0; i < 5; i++) b.car(-48 + i * 3.2, -44, rng.range(-0.08, 0.08),   /* nebeneinander in den Parkbuchten (vorher quer und ineinander) */ rng.pick([0x8a2f2f, 0x2f5a8a, 0xdddddd, 0x3a3a3a, 0x5d7a3a]));
  { const y = b.ground(-56, -34);
    b.box(-59.5, y - 0.1, -34, 0.4, 1.2, 0.4, 0, 0xdddddd, MAT.metal); b.box(-52.6, y - 0.1, -34, 0.25, 1.05, 0.25, 0, 0xdddddd, MAT.metal);
    b.box(-56.05, y + 0.95, -34, 6.9, 0.12, 0.12, 0, 0xcc3333, MAT.metal, { collide: false }); }
  b.fence(-80, -78, -40, -78, 0x6a6a64); b.fence(-80, -78, -80, -38, 0x6a6a64);

  // --- Containerlager zwischen den Hallen
  const cols = [0x2f6a9a, 0x9a3a2f, 0x3a8a4a, 0xc9a23a, 0x7a3a8a, 0xb5582a, 0x4a5a6a];
  for (let gx = 0; gx < 4; gx++) for (let gz = 0; gz < 2; gz++) { if (rng() < 0.2) continue; b.container(-36 + gx * 3.1, 22 + gz * 7, rng.range(-0.03, 0.03), rng.pick(cols), rng() < 0.35 ? 2 : 1); }
  for (let i = 0; i < 4; i++) b.container(20 + i * 7.5, 26 + rng.range(-1, 1), rng.range(-0.05, 0.05), rng.pick(cols), rng() < 0.3 ? 2 : 1);
  for (let i = 0; i < 14; i++) { const x = rng.range(-90, 90), z = rng.range(-90, 90); if (nearRoad(roads, x, z) > 5 && Math.abs(z - RAIL_Z) > 5) b.crate(x, z, rng.range(0.9, 1.3), rng() * 3); }
  for (let i = 0; i < 10; i++) { const x = rng.range(-90, 90), z = rng.range(-90, 90); if (nearRoad(roads, x, z) > 5 && Math.abs(z - RAIL_Z) > 5) b.barrel(x, z, rng.pick([0x3d6a8a, 0x8a3d3d, 0x6a6a3d])); }
  b.platform(-40, -20 + 10, 0.3, 2.4, 3.2); b.platform(80, 12, 2.6, 2.4, 3.2);

  // --- Basen
  addBase(b, bases[0].x, bases[0].z, bases[0].yaw, 0);
  addBase(b, bases[1].x, bases[1].z, bases[1].yaw, 1);
  // --- Natur und Deckung: Bäume vor allem auf der Böschung am Rand, Büsche und Schutt dazwischen
  const avoid = [...halls, ...blocks].map((h) => [h.x, h.z, Math.max(h.w, h.d) * 0.75 + 3])
    .concat(points.map((p) => [p.x, p.z, p.r + 2]), bases.map((q) => [q.x, q.z, 18]), tanks.map(([x, z, r]) => [x, z, r + 3]), [[72, 63, 5], [-24, 4, 5]]);
  const free = (x, z) => nearRoad(roads, x, z) > 5 && Math.abs(z - RAIL_Z) > 5 && !(Math.abs(x - px) < 3 && z > pz0 - 2 && z < pz1 + 2);
  scatter(b, rng, 150, [-H + 6, -H + 6, H - 6, H - 6], avoid, (x, z) => { if (!free(x, z) || Math.max(Math.abs(x), Math.abs(z)) < 86) return false; b.tree(x, z, rng.range(0.8, 1.3), rng() < 0.4 ? 'pine' : 'oak'); });
  scatter(b, rng, 24, [-86, -86, 86, 86], avoid, (x, z) => { if (!free(x, z)) return false; b.tree(x, z, rng.range(0.7, 1.0), 'oak'); });
  scatter(b, rng, 110, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { if (!free(x, z)) return false; b.bush(x, z, rng.range(0.6, 1.2), 0x5a7a36); });
  scatter(b, rng, 40, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { if (!free(x, z)) return false; b.rock(x, z, rng.range(0.5, 1.2), 0x8a8478); });
  scatter(b, rng, 20, [-90, -90, 90, 90], avoid, (x, z) => { if (!free(x, z)) return false; b.sandbags(x, z, rng.range(2.5, 4.5), rng() * 3, 1.0); });

  return {
    id: 'industrie', name: 'Industriepark', size, points, bases, cover: b.coverSpots, builder: b, viewDist: 170,
    bounds: { minX: -H + 4, maxX: H - 4, minZ: -H + 4, maxZ: H - 4 },
    env: { sky: 0x8aa6c0, horizon: 0xd2d8dc, fog: 0xbcc4c8, fogNear: 50, fogFar: 300, sun: 0xffeed8, sunI: 2.2, hemiSky: 0xc8d6e4, hemiGround: 0x5e5a4e, hemiI: 1.15, sunDir: [-0.52, 0.66, -0.54], skyImg: 'kloofendal_38d_partly_cloudy', skyU: 0.6016 },
    wind: { x: rng.range(-4, 4), z: rng.range(-4, 4) },
  };
}
