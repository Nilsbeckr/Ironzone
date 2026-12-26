import { muehlenfluegel } from '../anlagen.js';
import { createWorld, scatter, sandbagFort, addBase, nearRoad, wegeVerlaengern, makeRng, makeNoise, MAT } from './common.js';
import { smoothstep } from '../../core/utils.js';
import { kirche } from './gross.js';

/** Hügeldorf: Dorf im Tal, Bauernhof, Funkturm-Hügel, Steinbruch */
export function buildVillage(seed = 7) {
  const size = 260, H = size / 2;
  const rng = makeRng(seed), noise = makeNoise(seed);
  const roads = [[[-125, 4], [-60, 2], [-20, -2], [25, 0], [70, -6], [125, -4]], [[4, -110], [6, -40], [0, 0], [-4, 45], [-2, 115]], [[-60, 2], [-62, 34]]];
  // --- Dorfkern: Häuserzeilen an vier Straßen um einen Markt, dahinter Höfe mit Mauern und schmale Gassen als Umgehung
  //     [x, z, Breite, Tiefe, Blickrichtung der Haustür, Geschosse]
  const S = 0, N = Math.PI, O = Math.PI / 2, W = -Math.PI / 2;
  const houses = [
    [-54, -9.5, 9.2, 7.4, S, 1], [-43.6, -9.2, 8.6, 7.6, S, 2], [-33.4, -9.8, 8.4, 6.8, S, 1], [-22.6, -10.2, 9.4, 7.4, S, 2],   // Nordseite der Weststraße
    [-49.5, 12.6, 9, 7.2, N, 2], [-38.8, 12.2, 8.6, 7, N, 1], [-28.2, 11.6, 9, 7.6, N, 2],   // Südseite
    [26, -12.2, 9.4, 7.6, S, 2], [36.8, -13.2, 8.4, 7, S, 1], [47.4, -14.2, 9, 7.4, S, 2],   // Oststraße
    [24.6, 10.6, 9.2, 7.4, N, 1], [35.4, 9.6, 9, 7.6, N, 2], [46.2, 8.8, 8.4, 6.8, N, 1],
    [-4.4, -25.5, 9, 7.4, O, 2], [-3.6, -36, 8.4, 7, O, 1], [-3.2, -46.4, 8.8, 7.4, O, 2], [15.4, -48.5, 8.6, 7.2, W, 1],   // Nordstraße (gegenüber die Kirche)
    [-10.6, 24.6, 9, 7.4, O, 2], [-11.4, 35.2, 8.4, 7, O, 1], [7.2, 26, 9.4, 7.6, W, 2], [6.6, 36.8, 8.6, 7, W, 1], [5.6, 47.4, 8.8, 7.4, W, 2],   // Südstraße
    [-16.8, -31, 7, 5.8, N, 1], [-36.5, 25.5, 7.4, 6, S, 1], [36, -27.5, 7.6, 6, S, 1], [22.5, 25, 7, 5.8, O, 1],   // Hinterhäuser und Schuppen
  ].map(([x, z, w, d, yaw, stock], i) => ({ x, z, w, d, stock, yaw: yaw + Math.sin(i * 7.3) * 0.035 }));
  const points = [
    { name: 'A', label: 'Bauernhof', x: -62, z: 42, r: 11 },
    { name: 'B', label: 'Dorfplatz', x: 2, z: 2, r: 10 },
    { name: 'C', label: 'Funkturm', x: 58, z: -46, r: 10 },
    { name: 'D', label: 'Steinbruch', x: 50, z: 61, r: 12 },
    { name: 'E', label: 'Mühle', x: -48, z: -52, r: 10 },
  ];
  const bases = [{ x: -112, z: 0, yaw: -Math.PI / 2 }, { x: 112, z: -2, yaw: Math.PI / 2 }];
  const flats = houses.map((h) => ({ x: h.x, z: h.z, w: h.w + 3, d: h.d + 3, h: 0, fall: 7 }));
  const height = (x, z) => {
    let y = noise.fbm(x / 120 + 3, z / 120 + 7, 4) * 22 + noise.fbm(x / 35, z / 35, 3) * 3;
    const valley = 1 - smoothstep(30, 75, Math.hypot(x * 0.9, z));
    y = y * (1 - valley * 0.85); const kern = 1 - smoothstep(48, 74, Math.hypot(x * 0.86, z)); y = y * (1 - kern * 0.8);   // Dorfkern fast eben, damit die Zeilen auf einer Höhe stehen
    y += Math.exp(-((x - 58) ** 2 + (z + 46) ** 2) / 900) * 9; // Funkturm-Hügel
    // Steinbruch: in den Hang gesprengt, zwei Stufen, Zufahrt vom Dorf her offen
    { const dx = x - 52, dz = z - 64, q = Math.hypot(dx, dz) + noise(x * 0.12 + 5, z * 0.12) * 1.6, offen = smoothstep(-0.1, 0.45, (dx * 0.62 + dz * 0.78) / (q + 1) + 0.35), rand = 1 - smoothstep(34, 58, q); y = y * smoothstep(8, 30, q) * 1.0 + (smoothstep(15.5, 17.8, q) * 4.2 + smoothstep(23, 25.4, q) * 4.6) * offen * rand; }
    y += smoothstep(H - 30, H - 2, Math.max(Math.abs(x), Math.abs(z))) * 14;
    return y;
  };
  // Häuser auf geglättete Höhe setzen
  for (const f of flats) { f.h = height(f.x, f.z); }
  flats.push(...bases.map((b) => ({ x: b.x, z: b.z, r: 14, h: height(b.x, b.z), fall: 10 })));
  flats.push(...points.map((p) => ({ x: p.x, z: p.z, r: p.r * 0.6, h: height(p.x, p.z), fall: 10 })));
  const weit = wegeVerlaengern(roads.map((r) => r.slice()), H);   // Straßen laufen im Umland weiter
  const color = (x, z, y, slope) => {
    const n = noise(x * 0.15, z * 0.15) * 0.5 + 0.5;
    if (nearRoad(weit, x, z) < 3.2) return n > 0.5 ? 0x9c8a66 : 0x8f7f5d;
    if (slope > 0.35) return n > 0.5 ? 0x7d7362 : 0x6e6656;
    if (slope > 0.2) return 0x6f7d3e;
    const r = noise(x * 0.04 + 9, z * 0.04) * 0.5 + 0.5;
    return r > 0.62 ? (n > 0.5 ? 0x8ea04d : 0x84984a) : (n > 0.5 ? 0x6f9a42 : 0x67913d);
  };
  const { b, terrain: gelaende } = createWorld({ size, height, color, flats, seed, natur: { seed, wege: weit.map((p) => ({ p, w: 3.4 })), stufen: 1, fest: (x, z) => 0.55 * (1 - smoothstep(26, 60, Math.hypot(x * 0.9, z))) } });
  gelaende.wegAbstand = (x, z) => nearRoad(weit, x, z);

  // --- Häuser
  const wallCols = [0xe0d4ba, 0xd8c7a0, 0xc9b79a, 0xe6dfcf, 0xbfa58a], roofCols = [0x9b4a35, 0x8a3f2e, 0x6e5a4a, 0x7a4234];
  for (const h of houses) b.house(h.x, h.z, h.w, h.d, h.yaw, { color: rng.pick(wallCols), roof: rng.pick(roofCols), doors: rng() < 0.5 ? ['front', 'back'] : ['front', 'left'], stock: h.stock });
  kirche(b, 17.4, -27.5, 10, 18, S, { h: 6.6, ridge: 5, color: 0xe4ddcc, roof: 0x5c4a42, mat: MAT.stone, leer: true, doors: ['front', 'left'], base: 0x9d998f, turm: 17 });
  { const y = b.haeuser[b.haeuser.length - 1].y0 + 0.13; for (let i = 0; i < 6; i++) for (const q of [-1, 1]) b.ding('bank', 17.4 + q * 2.3, -23.2 - i * 1.55, N, 0xffffff, { mat: MAT.wood, y }); b.moebel('tisch', 17.4, -34.6, 0, 0xe8e0d0, { y }); b.moebel('teppich', 17.4, -32.6, O, 0x8a2f28, { y, fest: false }); }
  // Hofmauern aus Bruchstein (Lücken = Gassen), Gartenzäune, Obstbäume in den Höfen
  const mauer = (x0, z0, x1, z1, h = 1.9) => b.wall(x0, z0, x1, z1, b.ground((x0 + x1) / 2, (z0 + z1) / 2) - 0.25, h + 0.25, 0.42, 0xa39b8a, MAT.stone);
  for (const q of [[-59, -19.4, -50.6, -19.4], [-47.6, -19.4, -29.8, -19.4], [-26.6, -19.4, -17.6, -19.4], [-59, -19.4, -59, -13.6], [-38.4, -19.4, -38.4, -13.4], [-17.6, -19.4, -17.6, -14.2],
    [-54.4, 22, -45.4, 22], [-42.4, 22, -40.6, 22], [-32.4, 22, -22.6, 22], [-54.4, 22, -54.4, 16.6], [-33.4, 22, -33.4, 15.8], [-22.6, 22, -22.6, 15.6],
    [30.6, -21.4, 31.8, -21.4], [40.4, -21.4, 52.4, -21.4], [52.4, -21.4, 52.4, -18.2], [31.4, -21.4, 31.4, -16.4], [20.4, 18.6, 29.4, 18.6], [32.4, 18.6, 50.6, 18.6], [50.6, 18.6, 50.6, 12.4], [40.6, 18.6, 40.6, 13.6],
    [-12.4, -52, -12.4, -41], [-12.4, -24.2, -12.4, -20.6], [21.6, -53, 21.6, -44], [-18.8, 20, -18.8, 27.6], [-18.8, 30.8, -18.8, 39.6], [14.8, 21.4, 14.8, 29.4], [14.8, 32.6, 14.8, 52]]) mauer(...q);
  for (const [x, z] of [[-54.6, -16.2], [-34, -16.8], [-49.6, 19.2], [-28.4, 19.4], [45.6, 15.6], [47, -18.6], [-9.4, -51.4], [11.4, 41.6]]) b.tree(x, z, 0.62 + rng() * 0.2, 'oak');
  for (const q of [[-10.4, -20.4, 10.8, -20.4], [-22, 30, -22, 44], [-22, 44, -6, 45]]) b.fence(...q);
  // --- A: Bauernhof (Scheune + Zäune + Heuballen)
  b.house(-68, 49, 15, 9.4, 0.1, { color: 0x7c6a56, roof: 0x5a4a3a, mat: MAT.wood, h: 4.8, ridge: 3.6, doors: ['front', 'back', 'left'], doorW: 3.6, doorH: 3.4, noWindows: true });
  b.house(-53, 33, 9, 7, W + 0.1, { color: 0xe0d4ba, roof: 0x8a3f2e, stock: 2, doors: ['front', 'back'] }); b.house(-76, 34, 7.4, 5.6, O, { color: 0x86705a, roof: 0x5a4a3a, mat: MAT.wood, doors: ['front'] });
  mauer(-84, 28, -84, 40, 1.3); mauer(-84, 28, -72, 25.6, 1.3); mauer(-66, 25, -58, 25, 1.3); b.fence(-84, 44, -83, 62); b.fence(-83, 62, -48, 63); b.fence(-48, 63, -46, 44);
  for (let i = 0; i < 9; i++) b.heuballen(-57 + rng.range(-5, 6), 55 + rng.range(-4, 5), rng() * 3);
  b.crate(-62, 39); b.crate(-63.3, 39.4, 1, 0.3); b.car(-60, 33.5, 1.4, 0x5d7a3a); b.stelle('handkarren', -66.5, 38.6, 0.8); b.stelle('holz', -74, 40, 0.3);
  b.gastank(-78.5, 44.5, 0.1); b.gasflasche(-59.4, 41.6); b.gasflasche(-59.05, 41.75);
  // --- B: Marktplatz mit Brunnen, Ständen, zwei alten Eichen und Stellungen an den Straßen
  b.brunnen(2, 2, 1.05, 0.5);
  [[-10, 6.8, 0.2, 0x8d4a34], [-12.4, -6.6, O + 0.1, 0x4c6a5c], [11.4, 8.4, N - 0.2, 0xb99a5a], [12.6, -8.2, -0.4, 0x6a7a86], [-4.6, -10.4, 0.1, 0xd8cdb4]].forEach((q) => b.marktstand(...q));
  b.tree(-14.8, 10.6, 1.15, 'oak'); b.tree(8.4, -14, 1.05, 'oak'); b.stelle('bank', -13, 9.2, -2.3); b.stelle('bank', 6.4, -12.8, 0.6); b.stelle('bank', 4.6, 3.4, -2.2);
  b.sandbags(-7.4, -2.6, 3.8, 0.3); b.sandbags(9.4, 3.4, 4, O + 0.2); b.car(-3.6, 10.8, 0.5, 0x8a2f2f); b.car(15.4, 1.8, 1.7, 0x2f5a8a); b.car(-31, 3.6, O + 0.05, 0xb8b4a8); b.car(41, -5, O - 0.1, 0x3c4a3a); b.car(2.2, -35, 0.08, 0x6a6e72);
  b.crate(6.2, 11.4); b.crate(7.4, 11.2, 0.9, 0.4); b.crate(-15.4, -3.4, 1.1, 0.5); b.crate(-15.3, -2.2, 0.9, 0.1); b.gasgestell(17.6, -14.4, 0.05); b.barrel(8.6, 12.4, 0x8a3d3d); b.barrel(9.2, 12.1, 0x3d6a8a); b.barrel(-21, 5.6, 0x8a3d3d);
  b.stelle('handkarren', -18.2, 4.6, 1.2); b.stelle('handkarren', 21.4, -3.2, 0.5); b.sandbags(-56, 3.6, 3.6, O); b.sandbags(-56, -3.4, 3, O); b.sandbags(53, -8, 3.4, O); b.sandbags(53, 1.6, 3.2, O); b.sandbags(1.6, -52, 3.6, 0); b.sandbags(-5.8, 52, 3.4, 0); b.sandbags(1.4, 51, 2.6, 0);
  // --- C: Funkturm-Hügel mit Stellung
  sandbagFort(b, 58, -46, 6, 0.3);
  b.mast(58, -46, 1.3, 0.35, 22);
  b.house(64, -38, 5, 4, 0.6, { flat: true, color: 0xb5b0a0, mat: MAT.concrete, doors: ['front'] });
  // --- D: Steinbruch
  for (let i = 0; i < 15; i++) { const a = rng() * 6.28, r = rng.range(5, 14); b.rock(52 + Math.cos(a) * r, 64 + Math.sin(a) * r, rng.range(0.7, 1.9), 0x8b877e); }
  b.house(39, 60, 7, 5.6, O, { flat: true, color: 0xb0a890, roof: 0x8a8676, mat: MAT.brick, doors: ['front'], raum: ['wache', 'lager'] }); b.crate(46, 57); b.crate(47.2, 57.6, 1.2, 0.5); b.crate(56, 66, 1.3, 0.2); b.platform(58, 56, -0.7, 1.8, 3.2); b.stelle('stapler', 49, 66, 0.8); b.stelle('kabelrolle', 54, 58, 0.4); b.barrel(45, 63, 0x8a3d3d); b.barrel(45.7, 63.3, 0x8a3d3d);
  // --- E: Mühle (Turm + Flügel)
  const my = b.ground(-48, -52);
  b.cyl(-48, my, -52, 3.0, 8, 0xd9cdb4, 10, MAT.brick, { rTop: 2.2 });
  b.cyl(-48, my + 8, -52, 2.5, 2.5, 0x6e4a32, 10, MAT.wood, { rTop: 0.3 });
  b._anlage(muehlenfluegel(7), -48, my + 8.3, -49.0, 0, { mat: MAT.wood }); b.galerie(-48, my + 4.6, -52, 2.56, 1.0);
  sandbagFort(b, -42, -46, 4.5, 1.2, 1);
  b.fence(-60, -40, -36, -40);
  // --- Basen
  addBase(b, bases[0].x, bases[0].z, bases[0].yaw, 0);
  addBase(b, bases[1].x, bases[1].z, bases[1].yaw, 1);
  // --- Natur
  const avoid = [[17, -30, 13], [-68, 46, 20], [52, 64, 17], ...houses.map((h) => [h.x, h.z, Math.max(h.w, h.d) * 0.9 + 2]), ...points.map((p) => [p.x, p.z, p.r + 3]), ...bases.map((q) => [q.x, q.z, 18])];
  const roadAvoid = (x, z) => nearRoad(roads, x, z) > 5;
  scatter(b, rng, 260, [-H + 6, -H + 6, H - 6, H - 6], avoid, (x, z) => {
    if (!roadAvoid(x, z)) return false;
    const inValley = Math.hypot(x, z) < 45; if (inValley) return false;
    const n = noise(x * 0.02 + 4, z * 0.02) ; if (n < -0.05 && rng() < 0.8) return false; // Waldstücke
    b.tree(x, z, rng.range(0.8, 1.35), rng() < 0.55 ? 'pine' : 'oak');
  });
  scatter(b, rng, 140, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { if (!roadAvoid(x, z) || Math.hypot(x, z) < 26) return false; b.bush(x, z, rng.range(0.7, 1.4)); });
  scatter(b, rng, 50, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { if (Math.hypot(x, z) < 56) return false; b.rock(x, z, rng.range(0.6, 1.6)); });
  // Deckungen im Gelände
  scatter(b, rng, 22, [-90, -90, 90, 90], avoid, (x, z) => { if (!roadAvoid(x, z)) return false; b.sandbags(x, z, rng.range(2.5, 4.5), rng() * 3, 1.0); });

  // --- Leben: Möbel, Hof und Dorfplatz
  b.moebel('briefkasten', -17.2, -5.4, 0.4); b.stelle('schild', 12.5, 3.6, -1.4);
  b.beleben({ frei: [...points.map((p) => [p.x, p.z, p.r * 0.45]), ...bases.map((q) => [q.x, q.z, 13])], gruppen: [['sperre', 3, [-80, -80, 80, 80]], ['karren', 5, [-75, -75, 75, 75]], ['holzschlag', 9], ['faesser', 4, [-70, -70, 70, 70]], ['korb', 5], ['muell', 2, [-50, -50, 50, 50]], ['paletten', 4, [-75, 20, -40, 65]], ['reifen', 3, [-70, -70, 70, 70]]] });
  return {
    id: 'village', name: 'Hügeldorf', size, points, bases, cover: b.coverSpots, builder: b, wege: roads.map((p) => ({ p, w: 3.0 })), viewDist: 170,
    bounds: { minX: -H + 4, maxX: H - 4, minZ: -H + 4, maxZ: H - 4 },
    env: { sky: 0x8fbce8, sicht: 4500, sonne: 31, horizon: 0xdfe9f0, fog: 0xc9d8e2, fogNear: 60, fogFar: 330, sun: 0xfff2dd, sunI: 2.4, hemiSky: 0xcfe3ff, hemiGround: 0x625f48, hemiI: 1.15, sunDir: [0.576, 0.741, 0.346], skyImg: 'kloofendal_48d_partly_cloudy', skyU: 0.5938 },
    wind: { x: rng.range(-4, 4), z: rng.range(-3, 3) },
  };
}
