import { createWorld, scatter, sandbagFort, addBase, nearRoad, makeRng, makeNoise, MAT } from './common.js';
import { smoothstep } from '../../core/utils.js';
import { turmdach, schallfenster } from './gross.js';

/** Gebirgspass: Talstraße über einen Sattel zwischen steilen Bergflanken – Almhütten, Kapelle am Hang, Grenzposten auf der Passhöhe,
 *  Bunker in der Gegenflanke, Burgruine am Talausgang. Die Berge trennen die Täler: Gefechte über kurze und mittlere Distanz. */
export function buildPass(seed = 41) {
  const size = 280, H = size / 2;
  const rng = makeRng(seed), noise = makeNoise(seed);
  const zc = (x) => 16 * Math.sin(x / 52) + 6 * Math.sin(x / 23 + 1.3);   // Mittellinie des Tals
  const road = []; for (let x = -136; x <= 136; x += 8) road.push([x, zc(x)]);
  const roads = [road], weit = [[]]; for (let x = -420; x <= 420; x += 10) weit[0].push([x, zc(x)]);
  const points = [
    { name: 'A', label: 'Almhütten', x: -84, z: zc(-84) + 10, r: 12 },
    { name: 'B', label: 'Kapelle', x: -40, z: zc(-40) - 24, r: 10 },
    { name: 'C', label: 'Grenzposten', x: 2, z: zc(2) + 2, r: 11 },
    { name: 'D', label: 'Bunker', x: 44, z: zc(44) + 24, r: 10 },
    { name: 'E', label: 'Burgruine', x: 86, z: zc(86) - 13, r: 12 },
  ];
  const bases = [{ x: -118, z: zc(-118), yaw: -Math.PI / 2 }, { x: 118, z: zc(118), yaw: Math.PI / 2 }];
  // Gebäude (eingeebnete Flächen)
  const huts = [[-90, zc(-90) + 16, 6, 5, 0.2], [-78, zc(-78) + 18, 5, 4.5, -0.3], [-96, zc(-96) + 3, 7, 5, 0.05]];
  const gasthof = [-60, zc(-60) + 14, 13, 9, 0.08], post = [[-6, zc(-6) - 8, 4, 3.2, 0], [10, zc(10) + 10, 11, 7.5, 0.1], [-2, zc(-2) + 11, 4, 3.2, 0]];
  const bunkers = [[38, zc(38) + 22, 6.5, 5, 0.2], [52, zc(52) + 27, 5.5, 4.5, -0.25]];
  const chapel = { x: -42, z: zc(-42) - 26, w: 6, d: 9, yaw: 0.15 };
  const flats = [gasthof, ...huts, ...post, ...bunkers].map(([x, z, w, d]) => ({ x, z, w: w + 4, d: d + 4, h: 0, fall: 8 }));
  flats.push({ x: chapel.x, z: chapel.z, w: 14, d: 16, h: 0, fall: 10 });
  const height = (x, z) => {
    const dz = Math.abs(z - zc(x)), side = smoothstep(14, 78, dz);
    let y = 4 + 13 * (1 - smoothstep(8, 112, Math.abs(x)));                       // Passstraße steigt zum Sattel
    y += side ** 1.45 * 48 + noise.fbm(x / 64 + 2, z / 64 + 9, 4) * 11 * side;      // Bergflanken
    y += noise.fbm(x / 20, z / 20, 2) * (0.5 + side * 1.6);
    y += smoothstep(H - 24, H - 2, Math.abs(x)) * 10;
    return y;
  };
  for (const f of flats) f.h = height(f.x, f.z);
  flats.push(...bases.map((q) => ({ x: q.x, z: q.z, r: 14, h: height(q.x, q.z), fall: 10 })));
  flats.push(...points.map((p) => ({ x: p.x, z: p.z, r: p.r * 0.7, h: height(p.x, p.z), fall: 12 })));
  const color = (x, z, y, slope) => {
    const n = noise(x * 0.16, z * 0.16) * 0.5 + 0.5, r = noise(x * 0.03 + 5, z * 0.03 + 2) * 0.5 + 0.5;
    if (nearRoad(weit, x, z) < 3.4) return n > 0.5 ? 0x8f8571 : 0x857b67;                 // Schotterstraße
    if (slope > 0.55) return y > 34 ? (n > 0.5 ? 0x77736b : 0x6a665f) : (n > 0.5 ? 0x67625a : 0x5c5850);   // Fels
    if (slope > 0.42) return n > 0.5 ? 0x6a6c4e : 0x5e6046;                               // Geröll mit Gras
    if (y > 44) return n > 0.5 ? 0x74804e : 0x687446;                                     // karge Hochlagen
    if (slope > 0.3) return n > 0.5 ? 0x5f763a : 0x566c35;
    return r > 0.58 ? (n > 0.5 ? 0x8aa04c : 0x80964a) : (n > 0.5 ? 0x6c9440 : 0x648a3c);  // Almwiese
  };
  const { b, terrain: gelaende } = createWorld({ size, height, color, flats, seed, natur: { seed, regen: 1.3, tief: 1.8, fels: 1, wege: weit.map((p) => ({ p, w: 4 })) } });
  gelaende.wegAbstand = (x, z) => nearRoad(weit, x, z);

  // --- A: Almhütten (Holz), Zäune, Heuballen, Hochsitz
  for (const [x, z, w, d, yaw] of huts) b.house(x, z, w, d, yaw, { color: 0x7a5236, roof: 0x4a3a2e, mat: MAT.wood, h: 2.7, doors: ['front', 'left'], ridge: 1.9 });
  b.house(...gasthof, { color: 0xe2dac6, roof: 0x5a4036, mat: MAT.brick, stock: 2, balkon: true, doors: ['front', 'left'], ridge: 3.0, raum: ['kochen', 'stube'], raumOben: ['schlafen', 'schlafen'] }); { const f = b.frame(gasthof[0], gasthof[1], gasthof[4], 0); for (const lx of [-4.6, 3.4]) { const [x, z] = f.p(lx, -7); b.moebel('tisch', x, z, gasthof[4], 0x7a5a3a); } b.stelle('fahrrad', ...f.p(5.9, 5.2), 0.2); b.car(gasthof[0] + 11, zc(gasthof[0] + 11) + 9, 0.4, 0x8a2f2f); }   // Gasthof am Pass
  b.fence(-104, zc(-104) + 22, -70, zc(-70) + 26); b.fence(-104, zc(-104) + 22, -104, zc(-104) + 9);
  for (let i = 0; i < 7; i++) { const x = -86 + rng.range(-8, 8), z = zc(-86) + 9 + rng.range(-3, 3); b.heuballen(x, z, rng() * 3); }
  b.stammstapel(-71, zc(-71) + 12, 0, 3.6, 0.18, 3, 4); b.stumpf(-75, zc(-75) + 11, 0.5, 0.24);
  b.crate(-88, zc(-88) + 5); b.car(-98, zc(-98) - 6, 0.3, 0x5d7a3a);

  // --- B: Kapelle mit Glockenturm und kleinem Friedhof
  b.house(chapel.x, chapel.z, chapel.w, chapel.d, chapel.yaw, { color: 0xe4ddcc, roof: 0x5a4a42, mat: MAT.stone, h: 3.6, leer: true, doors: ['front'], ridge: 3.2, base: 0x9d998f });
  { const f = b.frame(chapel.x, chapel.z, chapel.yaw, 0), [tx, tz] = f.p(0, -chapel.d / 2 - 1.5), y = b.ground(tx, tz) - 0.3;
    b.box(tx, y, tz, 2.8, 10.5, 2.8, chapel.yaw, 0xd8d0be, MAT.stone);
    turmdach(b, tx, y + 10.5, tz, chapel.yaw, 3.3, 3.6, 0x5a4a42); schallfenster(b, tx, y + 8.3, tz, chapel.yaw, 1.4, 0.8, 1.5);
    for (let i = 0; i < 9; i++) { const [cx, cz] = f.p(rng.range(-5, 5) + (i % 3) * 0.2, chapel.d / 2 + 3 + Math.floor(i / 3) * 1.8), gy = b.ground(cx, cz) - 0.15;
      void gy; b.grabmal(cx, cz, chapel.yaw + Math.PI + (rng() - 0.5) * 0.1, [0, 2, 1, 0, 4, 2, 0, 1, 2][i], (rng() - 0.5) * 0.08); b.grab(cx + Math.sin(chapel.yaw) * 1.4, cz + Math.cos(chapel.yaw) * 1.4, chapel.yaw); }
    b.wall(...f.p(-7, chapel.d / 2 + 8.5), ...f.p(7, chapel.d / 2 + 8.5), b.ground(...f.p(0, chapel.d / 2 + 8.5)) - 0.2, 1.0, 0.45, 0x9d998f, MAT.stone, [{ at: 7, w: 1.6, y0: 0, y1: 1.0 }]);
  }
  sandbagFort(b, -36, zc(-36) - 16, 3.6, 0.6, 1);

  // --- C: Grenzposten auf der Passhöhe: Kontrollhäuschen, Zollgebäude, Schlagbaum, Sandsäcke, Wachturm
  for (const [x, z, w, d, yaw] of post) b.house(x, z, w, d, yaw, { flat: true, h: w > 6 ? 3.3 : 2.7, color: 0xd4d0c4, roof: 0x8f8a7c, mat: MAT.concrete, stock: w > 6 ? 2 : 1, doors: w > 6 ? ['front', 'back', 'left'] : ['front', 'back'], raum: w > 6 ? ['buero', 'wache'] : ['wache', 'wache'] });
  b.schranke(2, zc(2) + 4, 8, Math.PI / 2);
  sandbagFort(b, 16, zc(16) - 6, 3.8, 0.2, 2); b.sandbags(-12, zc(-12) + 5, 4, 1.4, 1.0);
  b.platform(-14, zc(-14) - 12, 0.2, 3.4, 3.2);
  b.car(14, zc(14) + 2, Math.PI / 2 + 0.1, 0xdddddd); b.car(-18, zc(-18) - 2.5, Math.PI / 2 - 0.05, 0x2f5a8a);
  for (let i = 0; i < 6; i++) b.barrel(6 + rng.range(-3, 3), zc(6) + 15 + rng.range(-2, 2), rng.pick([0x3d6a8a, 0x8a3d3d, 0x6a6a3d]));

  b.gastank(-8, zc(-8) + 14, 0.1); b.gasgestell(10, zc(10) + 11, 0); b.gastank(-78, zc(-78) + 18, 0.3); b.gasflasche(-64, zc(-64) + 9);
  // --- D: Bunker in der Gegenflanke mit Schützenstellungen
  for (const [x, z, w, d, yaw] of bunkers) b.house(x, z, w, d, yaw, { flat: true, h: 2.4, color: 0x8f8c84, roof: 0x7a7870, mat: MAT.concrete, doors: ['front'], base: 0x7a7870 });
  sandbagFort(b, 46, zc(46) + 18, 4.0, 0.9, 1); b.sandbags(32, zc(32) + 16, 5, 0.2, 1.0); b.sandbags(58, zc(58) + 20, 4, -0.3, 1.0);
  for (let i = 0; i < 5; i++) b.crate(44 + rng.range(-5, 5), zc(44) + 25 + rng.range(-2, 2), rng.range(0.9, 1.2), rng() * 3);

  // --- E: Burgruine: Ringmauer in unterschiedlicher Höhe (folgt dem Gelände), Bergfried, Schutt
  { const p = points[4];
    for (let i = 0; i < 9; i++) { if (i === 3 || i === 7) continue;   // Lücken (eingestürzt / Tor)
      const a0 = i / 9 * Math.PI * 2, a1 = (i + 1) / 9 * Math.PI * 2, R = 13;
      b.wall(p.x + Math.cos(a0) * R, p.z + Math.sin(a0) * R, p.x + Math.cos(a1) * R, p.z + Math.sin(a1) * R, b.ground(p.x + Math.cos(a0) * R, p.z + Math.sin(a0) * R) - 0.3, rng.range(1.4, 3.8), 0.9, 0x8d8a80, MAT.stone); }
    { const a = 7.5 / 9 * Math.PI * 2; b.torbogen(p.x + Math.cos(a) * 12.4, p.z + Math.sin(a) * 12.4, Math.PI / 2 - a, 3.4, 3.4, 1.3, 0x8d8a80, MAT.stone); }   // Burgtor
    const tx = p.x + 4, tz = p.z - 3, ty = b.ground(tx, tz) - 0.4;
    b.cyl(tx, ty, tz, 3.2, 9.5, 0x8d8a80, 16, MAT.stone);
    b.cyl(tx, ty + 9.5, tz, 3.3, 0.6, 0x7d7a70, 16, MAT.stone, { rTop: 3.1 });
    for (let i = 0; i < 14; i++) { const a = rng() * 6.28, r = rng.range(4, 16); b.rock(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, rng.range(0.4, 1.1), 0x8d8a80); }
  }

  // Trockenmauern an der Straße
  for (const [x0, x1, s] of [[-66, -50, 1], [24, 36, -1], [60, 72, 1]]) b.wall(x0, zc(x0) + s * 5.5, x1, zc(x1) + s * 5.5, b.ground((x0 + x1) / 2, zc((x0 + x1) / 2) + s * 5.5) - 0.2, 0.95, 0.6, 0x8d8a80, MAT.stone);

  // --- Basen
  addBase(b, bases[0].x, bases[0].z, bases[0].yaw, 0);
  addBase(b, bases[1].x, bases[1].z, bases[1].yaw, 1);

  // --- Natur: Bergwald an den Flanken, Latschen und Felsen in der Höhe, Wiese im Tal
  const avoid = [gasthof, ...huts, ...post, ...bunkers].map(([x, z, w, d]) => [x, z, Math.max(w, d) * 0.8 + 3])
    .concat(points.map((p) => [p.x, p.z, p.r + 3]), bases.map((q) => [q.x, q.z, 18]), [[chapel.x, chapel.z, 12]]);
  const offRoad = (x, z) => nearRoad(roads, x, z) > 5.5;
  scatter(b, rng, 420, [-H + 6, -H + 6, H - 6, H - 6], avoid, (x, z) => {
    if (!offRoad(x, z)) return false;
    const y = b.terrain.heightAt(x, z), sl = b.terrain.slopeAt(x, z), dz = Math.abs(z - zc(x));
    if (y > 50 || sl > 0.35 || (dz < 18 && rng() < 0.8)) return false;
    if (noise(x * 0.025 + 3, z * 0.025) < -0.25 && rng() < 0.7) return false;   // Lichtungen
    b.tree(x, z, rng.range(0.85, 1.45), y > 30 || rng() < 0.8 ? 'pine' : 'oak');
  });
  scatter(b, rng, 170, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { if (!offRoad(x, z)) return false; const y = b.terrain.heightAt(x, z); b.bush(x, z, rng.range(0.6, 1.3), y > 34 ? 0x4a6a34 : 0x4a7a32); });
  scatter(b, rng, 160, [-H + 6, -H + 6, H - 6, H - 6], avoid, (x, z) => { if (!offRoad(x, z)) return false; const y = b.terrain.heightAt(x, z); b.rock(x, z, rng.range(0.6, y > 30 ? 2.8 : 1.6), 0x8b8780); });
  scatter(b, rng, 18, [-100, -60, 100, 60], avoid, (x, z) => { if (!offRoad(x, z) || b.terrain.slopeAt(x, z) > 0.08) return false; b.sandbags(x, z, rng.range(2.5, 4.5), rng() * 3, 1.0); });

  b.beleben({ frei: [...points.map((p) => [p.x, p.z, p.r * 0.45]), ...bases.map((q) => [q.x, q.z, 13])], gruppen: [['sperre', 5], ['holzschlag', 8], ['korb', 5], ['faesser', 4], ['karren', 3], ['paletten', 3], ['gitter', 2], ['reifen', 2]] });
  return {
    id: 'pass', name: 'Gebirgspass', size, points, bases, cover: b.coverSpots, builder: b, wege: roads.map((p) => ({ p, w: 3.2 })), viewDist: 180,
    bounds: { minX: -H + 4, maxX: H - 4, minZ: -H + 4, maxZ: H - 4 },
    env: { sky: 0x86b4e2, sicht: 6500, sonne: 34, horizon: 0xdce8f2, fog: 0xc6d4de, fogNear: 70, fogFar: 360, sun: 0xfff4e4, sunI: 2.6, hemiSky: 0xd2e4f6, hemiGround: 0x605e4a, hemiI: 1.15, sunDir: [0.42, 0.78, 0.46], skyImg: 'kloofendal_48d_partly_cloudy', skyU: 0.5938 },
    wind: { x: rng.range(-6, 6), z: rng.range(-4, 4) },
  };
}
