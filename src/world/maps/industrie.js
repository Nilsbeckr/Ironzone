import { schornsteinring } from '../anlagen.js';
import { createWorld, scatter, sandbagFort, addBase, nearRoad, wegeVerlaengern, makeRng, makeNoise, MAT } from './common.js';
import { smoothstep } from '../../core/utils.js';

/** Industriepark: Werkshallen, Gleisanlage mit Güterwagen, Tanklager mit Rohrbrücke, Kesselhaus mit Schornstein, Verwaltung */
export function buildIndustrie(seed = 23) {
  const size = 260, H = size / 2;
  const rng = makeRng(seed), noise = makeNoise(seed);
  const RAIL_Z = -18, N = Math.PI, O = Math.PI / 2, W = -Math.PI / 2;
  const roads = [[[-125, 14], [-60, 16], [0, 14], [60, 16], [125, 14]], [[-42, -110], [-41, -40], [-42, 14]], [[84, 14], [83, 70], [78, 110]], [[14, 14], [15, 98]], [[-88, 68], [15, 69], [83, 71]]];
  const points = [
    { name: 'A', label: 'Lagerhalle', x: -60, z: 46, r: 12 },
    { name: 'B', label: 'Gleisanlage', x: 4, z: RAIL_Z, r: 11 },
    { name: 'C', label: 'Tanklager', x: 62, z: -58, r: 12 },
    { name: 'D', label: 'Kesselhaus', x: 58, z: 41, r: 11 },
    { name: 'E', label: 'Verwaltung', x: -58, z: -49, r: 11 },
  ];
  const bases = [{ x: -113, z: 0, yaw: -Math.PI / 2 }, { x: 113, z: 0, yaw: Math.PI / 2 }];
  // Bauwerke (Mittelpunkt, Maße) – der Boden darunter wird eingeebnet
  const halls = [
    { x: -62, z: 46, w: 30, d: 18, yaw: 0.0, h: 7.5, col: 0x8f9aa0, roof: 0x6b767c },
    { x: -2, z: 48, w: 24, d: 14, yaw: Math.PI / 2, h: 6.5, col: 0x9aa09a, roof: 0x707670 },
    { x: 8, z: -62, w: 26, d: 16, yaw: 0.05, h: 7.0, col: 0xa59a88, roof: 0x7a7064 },
  ];
  halls.push({ x: -36, z: 86, w: 32, d: 16, yaw: 0, h: 6.6, col: 0x7d8a86, roof: 0x6b767c }, { x: 44, z: 88, w: 30, d: 16, yaw: N, h: 6.8, col: 0x9a8f7a, roof: 0x707670 });
  const blocks = [
    { x: -80, z: -2, w: 12, d: 9, yaw: 0, h: 3.0, stock: 2, col: 0x9a5a42, roof: 0x8a8478, mat: MAT.brick, doors: ['front', 'back'], raum: ['kochen', 'stube'] },   // Werkswohnhaus
    { x: 66, z: -2, w: 11, d: 7.5, yaw: 0, h: 3.0, stock: 2, col: 0xc9c2b4, roof: 0xa8a294, mat: MAT.concrete, doors: ['front', 'left'], raum: ['buero', 'wache'] },    // Labor
    { x: 28, z: -28, w: 8, d: 6, yaw: 0, h: 3.1, col: 0xb87a5a, roof: 0x8a8478, mat: MAT.brick, doors: ['front', 'right'], raum: ['lager', 'wache'] },               // Lokschuppen-Anbau
    { x: -60, z: -58, w: 16, d: 10, yaw: 0, h: 6.2, col: 0xc9c2b4, roof: 0xa8a294, mat: MAT.concrete, doors: ['front', 'back', 'left'], raum: ['buero', 'buero'] },   // Verwaltung
    { x: 60, z: 52, w: 13, d: 10, yaw: 0.1, h: 6.0, col: 0x9a5a42, roof: 0x5a4a42, mat: MAT.brick, doors: ['front', 'back'], raum: ['lager', 'lager'] },                // Kesselhaus
    { x: -30, z: -60, w: 8, d: 6, yaw: 0, h: 3.0, col: 0xd0c8b8, roof: 0xa49c8c, mat: MAT.brick, doors: ['front'], raum: ['wache', 'wache'] },                       // Pförtner
    { x: 30, z: 52, w: 9, d: 7, yaw: -0.08, h: 3.2, col: 0xb5b0a0, roof: 0x8f8a7c, mat: MAT.concrete, doors: ['front', 'left'], raum: ['lager', 'wache'] },          // Werkstatt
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
  const weit = wegeVerlaengern(roads.map((r) => r.slice()), H);   // Straßen laufen im Umland weiter
  const HOF = [[-62, 40, 25, 24], [-2, 44, 15, 24], [33, 44, 24, 22], [58, 50, 18, 22], [8, -56, 24, 20], [65, -59, 28, 24], [-58, -52, 26, 26], [4, -8, 24, 8], [-32, 24, 16, 12], [30, 24, 18, 9], [-36, 84, 24, 16], [44, 86, 24, 16], [-80, -2, 13, 11], [66, 0, 18, 11], [28, -30, 14, 9]];
  const color = (x, z, y, slope) => {
    const n = noise(x * 0.17, z * 0.17) * 0.5 + 0.5, r = noise(x * 0.035 + 7, z * 0.035) * 0.5 + 0.5;
    if (nearRoad(weit, x, z) < 4) return n > 0.5 ? 0x6e6c68 : 0x64625e;                 // Asphalt
    if (Math.abs(z - RAIL_Z) < 3.2 && Math.abs(x) < 104) return n > 0.5 ? 0x7a7268 : 0x6c655c;   // Schotter
    if (slope > 0.3) return n > 0.5 ? 0x77705f : 0x6a6454;
    const hof = Math.max(Math.abs(x), Math.abs(z)) < 86 + n * 5 && Math.min(...HOF.map(([a, c, w, d]) => Math.max(Math.abs(x - a) - w, Math.abs(z - c) - d))) + noise(x * 0.09, z * 0.09 + 4) * 2.2 < 0;
    if (hof || (r < 0.6 && Math.max(Math.abs(x), Math.abs(z)) < 90 + n * 6 && Math.abs(z - RAIL_Z) > 6)) return n > 0.5 ? 0x7f7e79 : 0x757470;                                         // befestigte Höfe um Hallen und Tanklager
    if (r > 0.52) return n > 0.5 ? 0x7f8a4a : 0x748044;                                    // Brachfläche mit Gras
    return n > 0.5 ? 0x8a7c62 : 0x7e7058;                                                  // festgefahrener Boden
  };
  const { b, terrain: gelaende } = createWorld({ size, height, color, flats, seed, natur: { seed, regen: 0.6, buckel: 0.7, wege: weit.map((p) => ({ p, w: 7, graben: 0.5 })), fest: (x, z) => Math.exp(-((z - RAIL_Z) ** 2) / 40) } });
  gelaende.wegAbstand = (x, z) => nearRoad(weit, x, z);

  // --- Hallen (Stahlbau mit Bindern, Lichtbändern und Laufsteg) und Gebäude
  const TORE = [[{ s: 'front', at: -7, b: 4.6, h: 4.4 }, { s: 'front', at: 8, b: 4.6, h: 4.4, zu: 0.45 }, { s: 'back', at: 0, b: 4.6, h: 4.4 }, { s: 'left', at: 0, b: 4.2, h: 4 }, { s: 'right', at: -2, b: 4.2, h: 4 }], [{ s: 'front', at: 4, b: 4.4, h: 4.2 }, { s: 'back', at: -4, b: 4.4, h: 4.2, zu: 0.3 }, { s: 'left', at: 1, b: 3.8, h: 3.8 }, { s: 'right', at: 0, b: 3.8, h: 3.8 }], [{ s: 'front', at: 5, b: 4.6, h: 4.4 }, { s: 'front', at: -7, b: 4.6, h: 4.4, zu: 0.5 }, { s: 'back', at: -5, b: 4.6, h: 4.4 }, { s: 'left', at: 0, b: 4, h: 4 }, { s: 'right', at: 0, b: 4, h: 4 }]];
  halls.forEach((h, i) => b.stahlhalle(h.x, h.z, h.w, h.d, h.yaw, { h: h.h - 0.6, first: h.d * 0.1, farbe: h.col, dach: h.roof, tore: TORE[i % 3], buehne: ['back', 'front', 'back', 'front', 'back'][i] }));
  for (const h of blocks) b.house(h.x, h.z, h.w, h.d, h.yaw, { flat: true, h: h.h, color: h.col, roof: h.roof, mat: h.mat, doors: h.doors, raum: h.raum, stock: h.stock });
  // Hallen innen: Kisten, Container, Paletten
  for (const h of halls) {
    const f = b.frame(h.x, h.z, h.yaw, b.ground(h.x, h.z));
    for (let i = 0; i < 5; i++) { const [x, z] = f.p(rng.range(-h.w / 2 + 3, h.w / 2 - 3), rng.range(-h.d / 2 + 3, h.d / 2 - 3)); b.crate(x, z, rng.range(0.9, 1.25), rng() * 3); }
    const [cx, cz] = f.p(-h.w / 4, -h.d / 4); b.container(cx, cz, h.yaw, rng.pick([0x2f6a9a, 0x9a3a2f, 0x3a8a4a]), 1);
  }

  // --- B: Gleisanlage – Schotterbett, Schwellen, Schienen, Güterwagen, Prellböcke
  const gy = (x) => b.ground(x, RAIL_Z);
  b.gleis(-102, 102, RAIL_Z);
  for (const ex of [-102, 102]) { b.requisite('prellbock', ex, RAIL_Z, ex < 0 ? Math.PI : 0, null, gy(ex) + 0.12); b.world.addBox(ex, gy(ex) - 0.1, RAIL_Z, 0.9, 1.3, 2.8, 0, MAT.wood); }
  const wagon = (x, col, tank) => b.waggon(x, Math.min(gy(x - 5), gy(x + 5), gy(x)) + 0.27, RAIL_Z, tank ? 'kesselwagen' : 'gueterwagen', col);   // y = Schienenoberkante
  wagon(-70, 0x7a3a2a, false); wagon(-56.5, 0x2f5a6a, false); wagon(-28, 0x9a9a92, true); wagon(14, 0x6a5a3a, false); wagon(35.5, 0x7a3a2a, false); wagon(66, 0x9a9a92, true);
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
    b.lagertank(tx, tz, r, 8.6);
    for (let k = 0; k < 7; k++) { const a = 0.4 + k * 0.32; b.box(tx + Math.cos(a) * (r + 0.25), y + 0.5 + k * 1.15, tz + Math.sin(a) * (r + 0.25), 0.9, 0.08, 0.5, -a, 0x5a5a5a, MAT.metal, { collide: false }); }   // Wendeltreppe außen
  }
  // Auffangwall um das Tanklager
  b.wall(40, -80, 90, -80, b.ground(65, -80) - 0.2, 1.1, 0.5, 0x8c8577, MAT.concrete);
  b.wall(90, -80, 90, -38, b.ground(90, -59) - 0.2, 1.1, 0.5, 0x8c8577, MAT.concrete);
  b.wall(40, -38, 40, -80, b.ground(40, -59) - 0.2, 1.1, 0.5, 0x8c8577, MAT.concrete, [{ at: 21, w: 5, y0: 0, y1: 1.1 }]);
  // Rohrbrücke vom Tanklager zum Kesselhaus: Stützen mit Querträger, darauf zwei Rohre
  const pz0 = -40, pz1 = 40, px = 46;
  { const Z = []; for (let z = pz0; z <= pz1; z += 8) if (!(Math.abs(z - RAIL_Z) < 4 || nearRoad(roads, px, z) < 4.5)) Z.push(z);
    const py = Math.max(...Z.map((z) => b.ground(px, z))) + 4.8;   // gleiche Rohrhöhe überall, Stützen reichen bis zum Boden
    for (const z of Z) { const y = b.ground(px, z) - 0.05; b.rohrstuetze(px, y, z, py - y - 0.2); } for (let z = pz0 + 4; z < pz1; z += 8) b.rohrlauf(px, py, z, 8, [[-0.55, 0.32, 0x8f8f88], [0.55, 0.24, 0x8d6236]]);
  }

  // Gasflaschen und Flüssiggastanks
  b.gastank(86, -42, 0.2); b.gasgestell(38, 46, 0); b.gasgestell(-44, 38, -1.4); b.gastank(-22, -70, 0.1); b.gasgestell(29, -9, 0.1); for (const [x, z] of [[35.4, 48], [35.7, 48.3], [35.3, 48.7]]) b.gasflasche(x, z, 'hochflasche');
  // --- D: Kesselhaus mit Schornstein und Kohlenhalde
  { const sx = 72, sz = 63, y = b.ground(sx, sz) - 0.2;
    b.box(sx, y, sz, 5.2, 1.6, 5.2, 0, 0x8c8577, MAT.concrete);
    b.cyl(sx, y + 1.6, sz, 2.2, 30, 0x8a4a36, 18, MAT.brick, { rTop: 1.45 });
    b._anlage(schornsteinring(2.2, 1.45, 30), sx, y + 1.6, sz, 0, { treffer: false });
  }
  for (let i = 0; i < 10; i++) b.rock(44 + rng.range(-5, 5), 62 + rng.range(-4, 4), rng.range(0.6, 1.3), 0x2e2c2a);   // Kohlenhalde
  for (let i = 0; i < 6; i++) b.barrel(48 + rng.range(-3, 3), 42 + rng.range(-3, 3), rng.pick([0x3d6a8a, 0x8a3d3d, 0x6a6a3d]));
  sandbagFort(b, 66, 38, 4.2, 1.0, 2);

  // Kühlturm als Landmarke, Rohrtrasse von der Produktionshalle, Laufbrücke zwischen den Hallen
  b.kuehlturm(-84, -84, 11, 27); b.rohrtrasse([[-10, -40], [30, -40]], 5); b.rohrtrasse([[24, 34.6], [24, 66]], 5);
  { const y = b.ground(-30, 46) - 0.05, H = 3.4; b.steg(-30, y + H, 54, 26, 1.6, 0, { stuetzen: H }); b.stahltreppe(-14.6 + 0.1, y, 54, W, H, { B: 1.3, L: 4.6 }); b.stahltreppe(-45.3, y, 54, O, H, { B: 1.3, L: 4.6 }); }
  { const y = gy(20) - 0.05, H = 5.2; b.steg(24.6, y + H, RAIL_Z, 14, 1.8, O, { stuetzen: H }); b.stahltreppe(24.6, y, RAIL_Z + 7 + 3.5, N, H, { B: 1.5, L: 7 }); b.stahltreppe(24.6, y, RAIL_Z - 7 - 3.5, 0, H, { B: 1.5, L: 7 }); }   // Fußgängerbrücke über das Gleis
  // --- Wasserturm am Gleisdreieck
  b.wasserturm(-24, 4, 2.2, 12.2, 2.9, 4.2, 0x71807e);

  // --- E: Verwaltung mit Parkplatz und Schranke
  for (let i = 0; i < 5; i++) b.car(-78 + i * 3.2, -44, rng.range(-0.08, 0.08),   /* nebeneinander in den Parkbuchten (vorher quer und ineinander) */ rng.pick([0x8a2f2f, 0x2f5a8a, 0xdddddd, 0x3a3a3a, 0x5d7a3a]));
  b.schranke(-45.2, -34, 6.9);
  b.fence(-70, -78, -47, -78, 0x6a6a64); b.fence(-37, -78, -14, -78, 0x6a6a64);
  // Werksmauer mit Toren, Zäune um die Lagerplätze, Beleuchtung entlang der Straßen
  for (const [x0, z0, x1, z1, L] of [[-92, 20, -92, 64, []], [-88, 100, -8, 100, [{ at: 40, w: 6, y0: 0, y1: 2.3 }]], [22, 100, 72, 100, []], [94, 22, 94, 62, [{ at: 20, w: 5, y0: 0, y1: 2.3 }]], [-20, 74, -20, 76, []]]) b.wall(x0, z0, x1, z1, b.ground((x0 + x1) / 2, (z0 + z1) / 2) - 0.2, 2.3, 0.3, 0x9a5f48, MAT.brick, L);
  for (const [x0, z0, x1, z1] of [[-48, 21, -48, 33], [-22, 20, -22, 33], [20, 38, 42, 38], [-14, -44, -14, -76], [34, -80, 34, -44]]) b.zaun(x0, z0, x1, z1, 0x8a8f8c, 'draht');
  for (const x of [-96, -72, -30, -6, 32, 58, 100]) b.laterne(x, 20.2, 7, false, N); for (const z of [-88, -64, -36, -4]) b.laterne(-36.2, z, 7, false, W); for (const z of [40, 62, 84]) b.laterne(20.6, z, 7, false, W); for (const x of [-70, -46, -12, 44, 66]) b.laterne(x, 73.8, 7, false, N);
  for (const [x0, z0, x1, z1] of [[-120, 15.2, -46, 15.2], [-37, 14.8, 10, 14.2], [19, 14.6, 79, 15.4], [90, 14.6, 122, 14]]) b.markierung(x0, z0, x1, z1, 0.14, 0xd8d6cc, [3, 4]);
  // Umspannfeld hinter dem Labor, Freilager mit Regalen und Rohren
  for (let i = 0; i < 4; i++) b.moebel('schaltschrank', 60 + i * 1.5, -9.2, N, 0x8f9a94, { stoff: MAT.sheet, deckung: true });
  for (const [x, z, y] of [[-64, 72 + 5, 0], [-67, 82, 0], [-67, 88, 0], [64, 82, O], [66, 90, 0]]) b.container(x, z, y, [0x2f6a9a, 0xb5582a, 0x8a8f92, 0x3a8a4a, 0xc9a23a][Math.abs(x + z) % 5 | 0], z > 85 ? 2 : 1);

  // --- Containerlager zwischen den Hallen
  const cols = [0x2f6a9a, 0x9a3a2f, 0x3a8a4a, 0xc9a23a, 0x8a8f92, 0xb5582a, 0x4a5a6a];
  for (let gx = 0; gx < 4; gx++) for (let gz = 0; gz < 2; gz++) { if (rng() < 0.2) continue; b.container(-36 + gx * 3.1, 22 + gz * 7, rng.range(-0.03, 0.03), rng.pick(cols), rng() < 0.35 ? 2 : 1); }
  for (let i = 0; i < 4; i++) b.container(20 + i * 7.5, 26 + rng.range(-1, 1), rng.range(-0.05, 0.05), rng.pick(cols), rng() < 0.3 ? 2 : 1);
  for (let i = 0; i < 14; i++) { const x = rng.range(-90, 90), z = rng.range(-90, 90); if (nearRoad(roads, x, z) > 5 && Math.abs(z - RAIL_Z) > 5) b.crate(x, z, rng.range(0.9, 1.3), rng() * 3); }
  for (let i = 0; i < 10; i++) { const x = rng.range(-90, 90), z = rng.range(-90, 90); if (nearRoad(roads, x, z) > 5 && Math.abs(z - RAIL_Z) > 5) b.barrel(x, z, rng.pick([0x3d6a8a, 0x8a3d3d, 0x6a6a3d])); }
  b.platform(-31, -20 + 10, 0.3, 2.4, 3.2); b.platform(80, 12, 2.6, 2.4, 3.2);

  // --- Basen
  addBase(b, bases[0].x, bases[0].z, bases[0].yaw, 0);
  addBase(b, bases[1].x, bases[1].z, bases[1].yaw, 1);
  // --- Natur und Deckung: Bäume vor allem auf der Böschung am Rand, Büsche und Schutt dazwischen
  const avoid = [...halls, ...blocks].map((h) => [h.x, h.z, Math.max(h.w, h.d) * 0.75 + 3])
    .concat(points.map((p) => [p.x, p.z, p.r + 2]), bases.map((q) => [q.x, q.z, 18]), tanks.map(([x, z, r]) => [x, z, r + 3]), [[72, 63, 5], [-24, 4, 5], [-84, -84, 15], [-30, 54, 9], [-42, 54, 6], [-17, 54, 6], [24.6, -8, 5], [24.6, -28, 5], [24, 50, 4], [10, -40, 5], [-4, -40, 5], [24, -40, 5], ...[-96, -72, -30, -6, 32, 58, 100].map((x) => [x, 20, 2]), [-66, 82, 9], [65, 86, 8], [63, -9, 5]]);
  const free = (x, z) => nearRoad(roads, x, z) > 5 && Math.abs(z - RAIL_Z) > 5 && !(Math.abs(x - px) < 3 && z > pz0 - 2 && z < pz1 + 2);
  scatter(b, rng, 150, [-H + 6, -H + 6, H - 6, H - 6], avoid, (x, z) => { if (!free(x, z) || Math.max(Math.abs(x), Math.abs(z)) < 86) return false; b.tree(x, z, rng.range(0.8, 1.3), rng() < 0.4 ? 'pine' : 'oak'); });
  const gruen = (x, z) => noise(x * 0.035 + 7, z * 0.035) * 0.5 + 0.5 > 0.62 && !HOF.some(([a, c, w, d]) => Math.abs(x - a) < w + 3 && Math.abs(z - c) < d + 3);   // Bäume und Büsche nur auf den Grünflächen
  scatter(b, rng, 24, [-86, -86, 86, 86], avoid, (x, z) => { if (!free(x, z) || !gruen(x, z)) return false; b.tree(x, z, rng.range(0.7, 1.0), 'oak'); });
  scatter(b, rng, 110, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { if (!free(x, z) || (Math.max(Math.abs(x), Math.abs(z)) < 90 && !gruen(x, z))) return false; b.bush(x, z, rng.range(0.6, 1.2), 0x5a7a36); });
  scatter(b, rng, 40, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { if (!free(x, z) || (Math.max(Math.abs(x), Math.abs(z)) < 90 && !gruen(x, z))) return false; b.rock(x, z, rng.range(0.5, 1.2), 0x8a8478); });
  scatter(b, rng, 20, [-90, -90, 90, 90], avoid, (x, z) => { if (!free(x, z)) return false; b.sandbags(x, z, rng.range(2.5, 4.5), rng() * 3, 1.0); });

  // --- Werksgelände: Markierungen, Lagerplätze, Baustellen, Sperren
  for (let i = 0; i < 7; i++) b.markierung(-79.7 + i * 3.2, -46.8, -79.7 + i * 3.2, -41.4, 0.11);
  b.beleben({ frei: [...points.map((p) => [p.x, p.z, p.r * 0.45]), ...bases.map((q) => [q.x, q.z, 13])], gruppen: [['paletten', 28, [-88, -88, 88, 88]], ['stapler', 9, [-80, -80, 80, 80]], ['faesser', 14, [-88, -88, 88, 88]], ['sperre', 6, [-92, -92, 92, 92]], ['baustelle', 7, [-85, -85, 85, 85]], ['muell', 10, [-80, -80, 80, 80]], ['verkehr', 5, [-85, -85, 85, 85]], ['gitter', 9, [-85, -85, 85, 85]], ['reifen', 7, [-88, -88, 88, 88]], ['korb', 4]] });
  return {
    id: 'industrie', name: 'Industriepark', size, points, bases, cover: b.coverSpots, builder: b, wege: roads.map((p) => ({ p, w: 4, art: 'asphalt' })), viewDist: 170,
    bounds: { minX: -H + 4, maxX: H - 4, minZ: -H + 4, maxZ: H - 4 },
    env: { sky: 0x8aa6c0, sicht: 2400, sonne: 25, horizon: 0xd2d8dc, fog: 0xbcc4c8, fogNear: 50, fogFar: 300, sun: 0xffeed8, sunI: 2.2, hemiSky: 0xc8d6e4, hemiGround: 0x5e5a4e, hemiI: 1.15, sunDir: [-0.52, 0.66, -0.54], skyImg: 'kloofendal_38d_partly_cloudy', skyU: 0.6016 },
    wind: { x: rng.range(-4, 4), z: rng.range(-4, 4) },
  };
}
