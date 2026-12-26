import { createWorld, sandbagFort, addBase, addWater, makeRng, makeNoise, MAT } from './common.js';
import { smoothstep } from '../../core/utils.js';

/** Hafen: Containerterminal mit Gassen, drei Stahlhallen, Frachtschiff am Kai, Portalkräne, Holzpier, Tanklager */
export function buildHarbor(seed = 33) {
  const size = 240, H = size / 2;
  const rng = makeRng(seed), noise = makeNoise(seed);
  const QUAY = 74;
  const points = [
    { name: 'A', label: 'Lagerhalle', x: -68, z: -40, r: 13 },
    { name: 'B', label: 'Containerterminal', x: 0, z: -8, r: 13 },
    { name: 'C', label: 'Kran', x: 58, z: 40, r: 12 },
    { name: 'D', label: 'Pier', x: -38, z: 92, r: 10 },
    { name: 'E', label: 'Tanklager', x: 66, z: -62, r: 13 },
  ];
  const bases = [{ x: -106, z: 20, yaw: -Math.PI / 2 }, { x: 106, z: -20, yaw: Math.PI / 2 }];
  const height = (x, z) => {
    let y = 0.6 + noise(x * 0.02, z * 0.02) * 0.15;
    y -= smoothstep(QUAY, QUAY + 2, z) * 6;
    y += smoothstep(H - 18, H - 2, Math.abs(x)) * 6 * (1 - smoothstep(QUAY - 44, QUAY - 8, z));
    y += smoothstep(-H + 18, -H + 2, z) * 6;
    return y;
  };
  const color = (x, z, y, slope) => {
    if (z > QUAY + 0.5) return 0x5a5a52;
    const n = noise(x * 0.3, z * 0.3) * 0.5 + 0.5;
    
    const aus = Math.max(Math.abs(x), -z) - (H - 15); if (aus > 0) return aus < 3 && n > 0.5 ? 0x7d7a62 : n > 0.5 ? 0x74894a : 0x6b7f43;   // hinter dem Hafengelände: Wiese
    if (slope > 0.3) return 0x6e7060;
    return n > 0.5 ? 0x8d8d86 : 0x84847d;
  };
  const { b } = createWorld({ size, height, color, seed });
  addWater(0, size, 0x2f6f8f);
  // Kaimauer
  b.box(0, -6, QUAY + 0.6, size, 6.75, 1.2, 0, 0x7a776e, MAT.concrete);
  b.box(0, 0.2, QUAY - 1.0, size, 0.545, 2.4, 0, 0x7a776e, MAT.concrete);   // Betonkante vor der Kaimauer
  for (let x = -100; x <= 100; x += 20) if (Math.abs(x + 38) > 7 && Math.abs(x + 84) > 5 && x < 8) b.poller(x, 0.75, QUAY + 0.5);
  const S = 0, N = Math.PI, O = Math.PI / 2, W = -Math.PI / 2, cols = [0x2f6a9a, 0x9a3a2f, 0x3a8a4a, 0xc9a23a, 0x8a8f92, 0xb5582a, 0x4a5a6a, 0x6a4a3a];
  // --- Kai: Frachtschiff, zwei Portalkräne auf ihrer Schiene, Holzpier und Fischerhafen
  const bruecken = b.frachter(50, 0, QUAY + 1.9 + 6.5, 0x2c3a3a, QUAY + 1.2, 0.75, 38);
  for (const [x, z, c, n] of [[38.6, 80, 0x3a8a4a, 1], [38.6, 84.6, 0xc9a23a, 2], [45, 82.4, 0x2f6a9a, 1], [55, 80.1, 0x9a3a2f, 2], [55, 82.7, 0x8a8f92, 1], [61, 84.8, 0x4a5a6a, 1], [69.4, 82.4, 0xb5582a, 2], [75.6, 80.2, 0x6a4a3a, 1]]) b.container(x, z, O, c, n, 3.05 + 0.92);   // Decksladung
  for (const z of [58, 70]) { b.box(10 + 47, 0.6, z, 98, 0.06, 0.5, 0, 0x6f6c64, MAT.concrete, { collide: false }); b.box(10 + 47, 0.62, z, 98, 0.09, 0.09, 0, 0x8a7a6a, MAT.metal, { collide: false }); }
  b.kran(58, 0.6, 64, 8, 6, 22, [-16, 24], [0, 14], 9); b.kran(92, 0.6, 64, 8, 6, 22, [-16, 24], [0, 4], 12);
  for (const [px, zl] of [[-38, 38], [-84, 26]]) { b.bruecke(px, 0.75, QUAY + 1 + zl / 2, zl, px === -38 ? 10 : 6, 5.5, false, O); b.world.addBox(px, 0.35, QUAY + 1 + zl / 2, px === -38 ? 10 : 6, 0.4, zl, 0, MAT.wood); for (const e of [-1, 1]) for (let k = 8; k < zl; k += 10) b.poller(px + e * (px === -38 ? 4.6 : 2.7), 0.75, QUAY + k); }
  b.kutter(-79.0, 0.35, 88, 0.05); b.kutter(-89.2, 0.3, 91, N - 0.04); b.kutter(-31.0, 0.35, 95, 0.03);
  for (const [x, z, s] of [[-41.6, 83, 1.2], [-41.4, 84.4, 1], [-34.6, 88, 1.2], [-35.8, 88.2, 1], [-35.2, 88.1, 0.9], [-41.5, 98, 1.1], [-34.8, 103, 1.2]]) b.crate(x, z, s, x * 3, s === 0.9 ? 1.9 : 0.75);
  for (const dx of [-3, -1, 1, 3]) b.ding('leitwand', -38 + dx, 107, 0, 0xffffff, { y: 0.75, deckung: true }); sandbagFort(b, -38, 92, 3.6, 0, 2);
  // --- A: Lagerhalle 1 (Stahlhalle mit Laufsteg), dahinter Kühlhaus am Kai und Werkstatt im Osten
  b.stahlhalle(-68, -40, 32, 19, 0, { h: 6.6, farbe: 0x80908e, tore: [{ s: 'front', at: -8, b: 4.6, h: 4.4 }, { s: 'front', at: 9, b: 4.6, h: 4.4, zu: 0.3 }, { s: 'back', at: 6, b: 4.6, h: 4.4 }, { s: 'left', at: 1, b: 3.4, h: 3.6 }, { s: 'right', at: -2, b: 3.4, h: 3.6 }], buehne: 'back' });
  b.container(-60, -41, O, 0x9a3a2f); b.crate(-70.5, -38.6, 1.3, 0.1); b.crate(-69, -38.4, 1.1, 0.4); b.crate(-70, -38.5, 0.9, 0.3, b.ground(-70, -38.5) + 1.42); b.crate(-77.4, -36.4, 1.2, 0.2);
  b.stahlhalle(-68, 51, 36, 15, 0, { h: 5.4, first: 1.3, farbe: 0xc6c8c0, dach: 0x8a8f8c, tore: [{ s: 'back', at: -12, b: 3.6, h: 3.4 }, { s: 'back', at: 0, b: 3.6, h: 3.4, zu: 0.4 }, { s: 'back', at: 12, b: 3.6, h: 3.4 }, { s: 'front', at: -6, b: 3.6, h: 3.4 }, { s: 'front', at: 10, b: 3.6, h: 3.4, zu: 0.25 }, { s: 'right', at: 0, b: 3.2, h: 3.2 }] });
  b.stahlhalle(72, -12, 24, 14, 0, { h: 5.8, first: 1.5, farbe: 0x8c7f66, tore: [{ s: 'front', at: -6, b: 4.4, h: 4.2 }, { s: 'front', at: 5, b: 4.4, h: 4.2, zu: 0.5 }, { s: 'back', at: 2, b: 4.4, h: 4.2 }, { s: 'left', at: 0, b: 3.2, h: 3.2 }, { s: 'right', at: 2, b: 3.2, h: 3.2 }], buehne: null });
  // --- B: Containerterminal: vier Blöcke aus drei Reihen, dazwischen Fahrgassen, enge Schlitze und Durchgänge durch offene Container
  const stapel = [[1, 2, 2, 0, 1, 3, 2, 2, 1, 1], [2, 3, 1, 9, 2, 2, 1, 9, 2, 1], [1, 2, 2, 0, 1, 1, 3, 2, 0, 1]], xB = [-25, -11.4, 8.4, 22], zB = [-56, -49.8, -43.6, -37.4, -26.4, -20.2, -5, 1.2, 7.4, 13.6], h01 = (i) => Math.abs(Math.sin(i * 91.7) * 4375.5) % 1;
  xB.forEach((x0, q) => zB.forEach((z, k) => { for (let r = 0; r < 3; r++) { const i = q * 31 + k * 7 + r * 3, x = x0 + (r - 1) * 2.62 + (r === 2 ? 0.55 : 0); if (Math.hypot(x - 0, z + 8) < 13 && (q === 1 ? r > 0 : q === 2 ? r < 2 : false)) continue;
    let s = stapel[(r + q) % 3][(k + q * 3) % 10]; const c = cols[Math.floor(h01(i) * cols.length)], w = (h01(i + 5) - 0.5) * 0.02; if (s === 0) continue; if (s === 9) { b.containerOffen(x, z, h01(i) < 0.5 ? 0 : N, c, 0); continue; } b.container(x, z, w, c, s); } }));
  // Platz in der Mitte: umgestürzter Containerturm als Stellung
  b.container(-5.2, -13.5, O + 0.32, 0xb5582a, 1); b.containerOffen(4.6, -3.2, O - 0.2, 0x4a5a6a, 1); b.container(4.2, -14.2, 0.35, 0x8a8f92, 1); b.sandbags(-4.4, -4.6, 3.4, 0.5); b.stelle('stapler', 0.4, -15, 0.7, 0xffffff, { stoff: MAT.metal, deckung: true });
  for (const [x, z] of [[-7.6, -9.4], [-6.3, -9.6], [-7.0, -8.4], [8.6, -9.6]]) b.crate(x, z, 1.1, x * 2);
  // Aufstiege auf die Stapel
  for (const [x, z, yaw] of [[-17.9, -34.5, N], [-17.9, 16.6, N], [15.6, -34.4, N], [15.6, 16.6, N]]) { const y = b.ground(x, z) - 0.05; b.stahltreppe(x, y, z, yaw, 2.64, { B: 1.1, L: 3.6 }); }
  // --- C: Umschlag unter dem Kran
  b.container(54, 44, O, 0x3a8a4a, 1); b.container(63.5, 44.4, O + 0.03, 0xc9a23a, 2); b.containerOffen(58, 50.6, O, 0x9a3a2f, 0); b.container(50, 63, 0.02, 0x2f6a9a, 1); b.container(66.4, 63.5, 0, 0x8a8f92, 1); b.container(74.2, 50, O, 0x6a4a3a, 1); b.sandbags(52.5, 36, 3.6, 0.1); b.sandbags(64, 36.5, 3.2, -0.15); b.crate(58.5, 37, 1.2, 0.2); b.crate(59.8, 37.3, 1, 0.6);
  // --- E: Tanklager in einer Betonwanne, Rohrbrücke zum Kai
  for (const [tx, tz, r] of [[56, -76, 7], [76, -75, 6.4], [77, -55, 5]]) b.lagertank(tx, tz, r, 9);
  { const y = b.ground(66, -64) - 0.3, w = (...q) => b.wall(q[0], q[1], q[2], q[3], y, 1.45, 0.3, 0xa39f94, MAT.concrete, q[4] || []); w(45, -87, 87, -87); w(45, -87, 45, -46, [{ at: 21, w: 4, y0: 0, y1: 3 }]); w(87, -87, 87, -46, [{ at: 27, w: 4, y0: 0, y1: 3 }]); w(45, -46, 87, -46, [{ at: 13, w: 3.4, y0: 0, y1: 3 }, { at: 32, w: 3.4, y0: 0, y1: 3 }]); }
  { const y = b.ground(66, -65.5); for (const x of [52, 58, 64, 70, 76]) b.ding('block', x, -65.5, 0, 0xffffff, { s: 0.42 }); b.rohrlauf(60.9, y + 0.5, -65.5, 15, [[-0.42, 0.24, 0x9a978c], [0.3, 0.2, 0x8a6a3a]], O); b.rohrlauf(75.9, y + 0.5, -65.5, 15, [[-0.42, 0.24, 0x9a978c], [0.3, 0.2, 0x8a6a3a]], O); b.world.addBox(68.4, y, -65.5, 30, 1.0, 1.3, 0, MAT.metal, { bullet: false, sight: false }); }
  b.rohrtrasse([[41.5, -66], [41.5, 18]], 5.2); b.house(57, -55, 7, 5.6, 0, { flat: true, h: 2.9, color: 0xb8b2a4, roof: 0x8a8676, mat: MAT.brick, doors: ['front', 'left'], raum: ['wache', 'lager'] }); for (const [x, z, c] of [[49, -58, 0x3d6a8a], [49.8, -57.6, 0x8a3d3d], [49.4, -58.8, 0x3d6a8a], [68, -83, 0x8a3d3d], [68.7, -83.4, 0x6a6a3d], [83, -49, 0x3d6a8a]]) b.barrel(x, z, c);
  // --- Basen
  addBase(b, bases[0].x, bases[0].z, bases[0].yaw, 0);
  addBase(b, bases[1].x, bases[1].z, bases[1].yaw, 1);
  // --- Verwaltung an der Nordstraße, Zollhaus am Kai, Pförtner
  b.house(-20, -78, 14, 9, 0, { flat: true, h: 3.2, color: 0xc8c2b4, roof: 0xa8a294, mat: MAT.brick, doors: ['front', 'back'], raum: ['buero', 'wache'] });
  b.house(16, -80, 13, 8.4, 0, { stock: 2, color: 0xb9654c, roof: 0x4c4a48, doors: ['front', 'back'], raum: ['buero', 'lager'] }); b.house(8, 43, 12.4, 8.2, 0, { stock: 2, color: 0xd6cdb8, roof: 0x6a4438, doors: ['front', 'back'], raum: ['buero', 'stube'] });
  b.house(-46, -99, 5.6, 4.6, 0, { flat: true, h: 2.8, color: 0xc8c2b4, mat: MAT.brick, doors: ['front'], raum: ['wache'] }); b.schranke(-42.4, -98, 6.4, 0);
  // Gleis mit Güterwagen am Nordrand
  b.gleis(-112, 40, -91.5); b.waggon(-92, b.ground(-92, -91.5) + 0.27, -91.5, 'gueterwagen', 0x6a4a38); b.waggon(-78.4, b.ground(-78, -91.5) + 0.27, -91.5, 'gueterwagen', 0x5a5f4a); b.waggon(-4, b.ground(-4, -91.5) + 0.27, -91.5, 'kesselwagen', 0xb8b4a8);
  // Containerdepots im Westen und Osten, Leercontainer am Kai
  const depot = (x0, z0, M) => M.forEach((z, k) => z.forEach((s, i) => { const x = x0 + i * 2.66 + (i > 1 ? 2.9 : 0), zz = z0 + k * 6.3, q = h01(x0 + i * 3 + k * 11); if (!s) return; s === 9 ? b.containerOffen(x, zz, 0, cols[Math.floor(q * 8)], 0) : b.container(x, zz, (q - 0.5) * 0.03, cols[Math.floor(q * 97) % 8], s); }));
  depot(-104, -78, [[2, 3, 1, 2], [1, 2, 9, 1], [2, 1, 0, 2]]); depot(-104, -44, [[1, 2, 2, 1], [2, 9, 1, 2], [0, 1, 2, 3]]); depot(-46, 38, [[1, 2, 1], [2, 9, 1], [1, 0, 2]]); depot(84, 26, [[2, 1, 1, 2], [1, 9, 2, 1], [0, 1, 1, 2]]); depot(94, -66, [[1, 2, 1, 0], [2, 9, 0, 1]]); depot(48, 4, [[1, 2, 0, 1], [9, 1, 2, 1]]);
  // LKW-Stellplätze, Fahrzeuge
  for (const [x, z, yaw, c] of [[-54, 9, 0.03, 0xb8b4a8], [-58, 9.3, 0, 0x3a3a3a], [-46, -14, O, 0x5a5f4a], [36, -38, 0.05, 0xdddddd], [-34.4, 4, N, 0x8a2f2f], [60, 24.4, O, 0x2f5a8a], [-10, 27.8, -O, 0xb8b4a8], [29, 52, 0.4, 0x3a3a3a], [90, -30, 0.1, 0x5a5f4a], [-88, 27.6, -O, 0x6a6e72]]) b.car(x, z, yaw, c);
  // --- Gas
  b.gastank(49, -24, 0); b.gastank(27, 44, O); b.gasgestell(-50, -45, O); b.gasgestell(57, -20.4, 0); b.gasgestell(-48, 60, 0); for (const [x, z] of [[-50.2, -30], [-49.9, -29.7], [58.8, -6], [59.1, -5.8]]) b.gasflasche(x, z, 'hochflasche');
  // --- Zaun um das Gelände (Tore an Nordstraße und Stützpunkten offen), Lichtmasten entlang der Straßen
  for (const q of [[-113, -101, -48, -101], [-33, -101, 113, -101], [-113, -101, -113, 6], [-113, 34, -113, 70], [113, -101, 113, -34], [113, -6, 113, 70]]) b.zaun(...q, 0x9a9d9c, 'draht');
  for (const x of [-98, -72, -46, -20, 6, 32, 58, 84]) b.laterne(x, 30.4, 9, x % 4 === 0, 0); for (const z of [-90, -64, -38, -12]) { b.laterne(-35.4, z, 9, false, O); b.laterne(39.2, z, 9, false, -O); } for (const x of [-60, -10, 30]) b.laterne(x, 72, 7, false, N);
  // --- Fahrspuren, Sperrflächen, Leitwände, Lagergut
  for (const z of [23.6, 28.4]) b.markierung(-108, z, 108, z, 0.16, 0xd8b03a); b.markierung(-108, 26, 108, 26, 0.12, 0xdcd8c8, [3, 3]); for (const x of [-34.2, -29.8, 34, 38.2]) b.markierung(x, -84, x, 20, 0.14, 0xd8b03a); for (const x of [-32, 36]) b.markierung(x, -84, x, 20, 0.12, 0xdcd8c8, [3, 3]); for (const z of [-86, -70]) b.markierung(-108, z, 44, z, 0.14, 0xdcd8c8, [4, 3]);
  for (let i = 0; i < 9; i++) { b.markierung(-64 + i * 3.4, 5.6, -64 + i * 3.4, 12.4, 0.11); b.markierung(-86 + i * 4, 40.4, -86 + i * 4, 34, 0.12); } for (let i = 0; i < 22; i++) b.markierung(12 + i * 4.2, 71.5, 14 + i * 4.2, 73, 0.24, 0xd8b03a); for (const x0 of xB) { b.markierung(x0 - 4.4, -59.6, x0 - 4.4, 17, 0.12, 0xd8b03a); b.markierung(x0 + 5, -59.6, x0 + 5, 17, 0.12, 0xd8b03a); }
  b.reihe('leitwand', -100, 20.4, -84, 20.4, 0xffffff, { fehlt: [3], schief: 0.08 }); b.reihe('leitwand', 66, 20.4, 100, 20.4, 0xffffff, { fehlt: [4, 5, 11], schief: 0.08 }); b.reihe('leitwand', -28, 34, -14, 34, 0xffffff, { fehlt: [3], schief: 0.12 });
  for (const [x, z, l, y] of [[-32, -30, 3.4, 0.05], [-32, -61, 3.4, 0], [36, -8, 3.4, 0], [36, -54, 3.2, 0.1], [-6, 25, 3.6, O], [30, 27, 3.4, O], [-72, 25.4, 3.6, O], [80, 25, 3.4, O], [-44, -70, 3.4, O], [2, -66, 3.6, 0.2], [30, -70, 3.2, O], [-20, 64, 3.6, 0.3], [20, 62, 3.4, 0], [84, 58, 3.4, O], [-60, 66, 3.6, 0]]) b.sandbags(x, z, l, y);
  b.wasser = 0; b.beleben({ wasser: 0, frei: [...points.map((p) => [p.x, p.z, p.r * 0.45]), ...bases.map((q) => [q.x, q.z, 13]), [-66, 14, 11]], gruppen: [['paletten', 20, [-105, -98, 105, 70]], ['stapler', 7, [-95, -95, 95, 70]], ['faesser', 8, [-105, -98, 105, 66]], ['sperre', 5, [-100, -98, 100, 62]], ['baustelle', 4, [-98, -98, 98, 62]], ['muell', 7, [-98, -98, 98, 62]], ['verkehr', 6, [-100, -98, 100, 64]], ['gitter', 6, [-100, -98, 100, 64]], ['reifen', 8, [-100, -98, 100, 70]]] });
  return {
    id: 'harbor', name: 'Hafen', umland: { arten: ['oak', 'oak', 'pine'], baeume: 260, hoch: 18 }, size, points, bases, cover: b.coverSpots, builder: b, bruecken, viewDist: 170, waterLevel: 0,
    bounds: { minX: -H + 6, maxX: H - 6, minZ: -H + 6, maxZ: QUAY + 36 },
    env: { sky: 0x86b2dc, sicht: 3200, sonne: 25, horizon: 0xd6e2ea, fog: 0xc0cdd6, fogNear: 50, fogFar: 300, sun: 0xfff0dc, sunI: 2.5, hemiSky: 0xd3e4f5, hemiGround: 0x6a6a60, hemiI: 1.2, sunDir: [0.475, 0.634, -0.610], skyImg: 'kloofendal_38d_partly_cloudy', skyU: 0.6016 },
    wind: { x: rng.range(-6, 6), z: rng.range(2, 6) },
  };
}
