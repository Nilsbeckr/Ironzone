import { createWorld, scatter, sandbagFort, addBase, makeRng, makeNoise, MAT, addWater, nearRoad } from './common.js';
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
  // --- Altstadt: Basarstraße (z = 4) von Tor zu Tor, je zwei enge Gassen nördlich und südlich, Quergassen bei x = −34, −8 und 18.
  //     Häuser stehen Wand an Wand in Zeilen; über Treppen und Bohlen führt ein zweiter Weg über die Dächer.
  const S = 0, N = Math.PI, O = Math.PI / 2, W = -Math.PI / 2, houses = [], FELD = [[-60, -36.2], [-31.8, -10.6], [-5.4, 15.8], [20.2, 49.6]];
  const zeilen = [[-3.2, S], [-13.3, N], [-24.8, S], [-36.4, N], [11.2, N], [21.3, S], [32.7, N], [44.4, S]];
  for (const [zr, yaw] of zeilen) for (const [x0, x1] of FELD) {
    let x = x0; while (x1 - x > 6.2) { let w = rng.range(6.6, 9.2); if (x1 - x - w < 6.6) w = Math.min(9.6, x1 - x); const cx = x + w / 2, z = zr + rng.range(-0.3, 0.3); x += w + 0.56;
      if (Math.abs(z - 4) < 9 && Math.abs(cx + 8) < 14.5) continue;                       // Marktplatz
      if (Math.hypot(cx - 36, z + 34) < 11 || (cx < -38 && z < -30)) continue;             // Platz am Wasserturm, Vorfeld der Kaserne
      if (cx < -10 && cx > -28 && z > 14 && z < 27) continue;                              // Kuppelbau
      if (zr === 44.4 && (cx < -30 || cx > 40)) continue; if (rng() < 0.08) continue;      // Oase, Lücken als Höfe
      houses.push({ x: cx, z, w, d: rng.range(6.6, 7.4), yaw: yaw + rng.range(-0.012, 0.012), stock: rng() < 0.36 ? 2 : 1, zr }); } }
  const height = (x, z) => {
    let y = noise.fbm(x / 70, z / 70, 3) * 5 + Math.max(0, noise.fbm(x / 30 + 5, z / 30, 2)) * 4;
    const town = 1 - smoothstep(76, 100, Math.hypot(x, z)); // ganze Stadt eben (Häuser bis r≈71 m)
    y *= 1 - town * 0.96;
    y += smoothstep(H - 30, H - 2, Math.max(Math.abs(x), Math.abs(z))) * 15;
    if (Math.hypot(x + 52, z - 58) < 7) y -= 1.6 * (1 - Math.hypot(x + 52, z - 58) / 7); // Oasenteich
    return y;
  };
  const flats = houses.map((h) => ({ x: h.x, z: h.z, w: h.w + 2, d: h.d + 2, h: height(h.x, h.z), fall: 3 }));
  for (const p of points) if (p.name !== 'C') flats.push({ x: p.x, z: p.z, r: p.r * 0.7, h: height(p.x, p.z), fall: 8 });
  for (const q of bases) flats.push({ x: q.x, z: q.z, r: 14, h: height(q.x, q.z), fall: 10 });
  const color = (x, z, y, slope) => {
    const n = noise(x * 0.18, z * 0.18) * 0.5 + 0.5;
    if (Math.hypot(x + 52, z - 58) < 13) return n > 0.5 ? 0x9aa652 : 0x8c9a4a;
    if (slope > 0.3) return n > 0.5 ? 0xc29a68 : 0xb58e5e;
    return n > 0.5 ? 0xe0c48e : 0xd8bc86;
  };
  // Straßen und Gassen: festgetretener Boden ohne Bewuchs
  const wege = [[[[-118, 0], [-90, 3], [-62, 4], [52, 4], [90, 2], [118, 0]], 3.4], [[[-17, 4], [1, 4]], 10], [[[-60, -19.1], [50, -19.1]], 2.2], [[[-60, 27.1], [50, 27.1]], 2.2], [[[-34, -30.6], [50, -30.6]], 2.2], [[[-34, 38.6], [46, 38.6]], 2.2], [[[-34, -42], [-34, 48]], 2], [[[-8, -70], [-8, 70]], 2.8], [[[18, -42], [18, 50]], 2], [[[58, -40], [58, 30], [62, 52]], 4]].map(([p, w]) => ({ p, w }));
  const { b, terrain: gelaende } = createWorld({ size, height, color, flats, seed, groundMat: MAT.sand, natur: { seed, regen: 0.12, stufen: 0.5, buckel: 0.7, duenen: (x, z) => (Math.hypot(x, z) - 76) / 22, fest: (x, z) => 1 - smoothstep(9, 14, Math.hypot(x + 52, z - 58)) } });
  gelaende.wegAbstand = (x, z) => Math.min(...wege.map((q) => nearRoad([q.p], x, z) - q.w + 3));
  // Teich als kleine Wasserfläche
  addWater(height(-52, 58) + 1.25, size, 0x3a7a70, { gischt: 0, kreis: [-52, 58, 8] });
  // --- Häuser
  const wc = [0xd3bd9c, 0xc4aa84, 0xe6dccb, 0xb99a78, 0xdacbb0, 0xeee6d8, 0xc7b298];
  const dach = new Map();
  for (const h of houses) { const q = b.house(h.x, h.z, h.w, h.d, h.yaw, { flat: true, h: 3.0, stock: h.stock, color: (h.farbe = rng.pick(wc)), roof: 0xbf9e6e, mat: MAT.adobe, doors: rng() < 0.55 ? ['front', 'back'] : ['front'], base: 0xb89a6a }); h.y = q.y0 + q.H + 0.85; dach.set(h, h.y); }
  // Treppen auf die Dächer an den Gassenecken, Bohlen über die Gassen
  const amRand = (zr, x, seite) => houses.filter((h) => h.zr === zr && h.stock === 1).map((h) => [h, Math.abs(h.x + seite * h.w / 2 - x)]).sort((a, c) => a[1] - c[1]).filter((q) => q[1] < 1.2)[0]?.[0];
  for (const [x, seite] of [[-36.2, 1], [-31.8, -1], [-10.6, 1], [-5.4, -1], [15.8, 1], [20.2, -1], [49.6, 1]]) for (const zr of [-13.3, -24.8, 21.3, 32.7, -3.2]) { const h = amRand(zr, x, seite); if (!h || rng() < 0.35) continue; const X = h.x + seite * (h.w / 2 + 0.85), g = b.ground(X, h.z), H = h.y - g; if (H > 4.6 || Math.abs(X + 34) < 0.6) continue; b.lehmtreppe(X, g, h.z, rng() < 0.5 ? 0 : N, H, h.farbe); }
  for (const [za, zb] of [[-13.3, -24.8], [21.3, 32.7], [-3.2, -13.3], [11.2, 21.3]]) for (const h of houses) { if (h.zr !== za || h.stock !== 1) continue; const g = houses.find((q) => q.zr === zb && q.stock === 1 && Math.abs(q.x - h.x) < 3 && Math.abs(q.y - h.y) < 0.35); if (!g || rng() < 0.4) continue; const s = Math.sign(zb - za), x = (h.x + g.x) / 2; b.bohlen(x, h.z + s * (h.d / 2 - 0.1), x, g.z - s * (g.d / 2 - 0.1), Math.max(h.y, g.y) + 0.01); }
  // Kuppelbau am Markt mit schlankem Turm
  { const q = b.house(-19.6, 21, 12.4, 10.4, N, { flat: true, h: 4.9, color: 0xe6dccb, roof: 0xc9b48e, mat: MAT.adobe, doors: ['front', 'left'], leer: true, inner: false, base: 0xb89a6a }); b.kuppel(-19.6, q.y0 + q.H + 0.28, 21, 3.7, 1.5, 0xe6dccb); b.rundturm(-11.2, 25.4, 1.05, 14.5, 0xe6dccb); b.moebel('teppich', -19.6, 21, 0, 0x7a2f28, { y: q.y0 + 0.13, fest: false }); b.moebel('teppich', -22.4, 21, 0, 0x7a2f28, { y: q.y0 + 0.13, fest: false }); b.moebel('teppich', -16.8, 21, 0, 0x7a2f28, { y: q.y0 + 0.13, fest: false }); }
  // Stadttore, Bögen über den Gassen
  b.torbogen(-62.4, 4, O, 5.0, 4.6, 1.6, 0xcdb591); b.torbogen(51.8, 4, O, 5.0, 4.6, 1.6, 0xcdb591); for (const [x, z, yaw] of [[-34, -8.4, 0], [18, 16.4, 0], [-47, -19.1, O], [27, 27.1, O], [-8, -14, 0], [7, -19.1, O]]) b.torbogen(x, z, yaw, 2.5, 2.9, 0.8, rng.pick(wc));
  // Reste der Stadtmauer im Westen und Süden
  for (const [x0, z0, x1, z1, h] of [[-62.4, -0.2, -62.4, -18, 3.6], [-62.4, 8.2, -62.4, 26, 3.4], [-62.4, 30, -62.4, 41, 2.2], [51.8, 8.2, 51.8, 17, 3.2], [51.8, -0.2, 51.8, -8, 3.4]]) b.wall(x0, z0, x1, z1, b.ground((x0 + x1) / 2, (z0 + z1) / 2) - 0.2, h, 0.6, 0xc6b08e, MAT.adobe);
  for (const h of houses) if (rng() < 0.22) { const f = b.frame(h.x, h.z, h.yaw, 0), [x, z] = f.p(rng.range(-1, 1), -h.d / 2 - 1.2); b.stelle('krug', x, z, rng() * 6); }   // Vorratskrüge in den Höfen
  // --- A: Basar: Stände auf dem Platz und entlang der Straße, Tuchbahnen darüber
  const TUCH = [0xa8542e, 0xb98a30, 0xc9b890, 0x4f6f68, 0x8a4a3a, 0xd8cdb4];
  for (const [x, z, yaw] of [[-18.4, -2.6, 0.1], [-13.6, -3.2, -0.05], [-3, -3.4, 0.05], [2.4, -2.4, -0.2], [-18.8, 9.6, N], [-3.4, 11.6, N + 0.1], [2.6, 10.4, N - 0.2], [-13.2, 12, N], [-28.6, 1.6, 0], [-44, 6.6, N], [-52, 1.5, 0], [12.4, 1.6, 0], [26, 6.5, N], [37, 1.5, 0], [44, 6.6, N]]) b.marktstand(x, z, yaw, rng.pick(TUCH));
  for (const x of [-56, -48, -40.5, -28, -23.4, 8.6, 14, 24, 31, 39.6, 46]) b.tuchbahn(x, 3.5 + rng.range(-0.15, 0.2), 4, O + rng.range(-0.08, 0.08), 6.8, 3.4, rng.pick(TUCH));
  for (const [x, z] of [[-50, -19.1], [-24, -19.1], [2, -19.1], [30, 27.1], [-20, -30.6], [8, 38.6], [-46, 27.1]]) b.tuchbahn(x, 3.3, z, O, 3.9, 2.8, rng.pick(TUCH));
  b.brunnen(-11, 6.4, 1.3, 0.3); b.sandbags(-15, 4.6, 3.4, O); b.sandbags(-1.2, 3, 3.2, O + 0.2); b.sandbags(-60, 8.6, 2.6, O); b.sandbags(49.2, -0.8, 2.6, O); for (const [x, z] of [[-5, 8.4], [-5.9, 8.9], [-12, 0.2], [20.5, 1.4], [-35, 5.6]]) b.crate(x, z, rng.range(0.9, 1.15), rng() * 3);
  // --- B: Wasserturm
  b.wasserturm(36, -34, 2, 9, 3.2, 4, 0xb8ad96);
  sandbagFort(b, 36, -34, 6.5, 0.5, 2);
  // --- C: Oase
  for (let i = 0; i < 14; i++) { const a = rng() * 6.28, r = rng.range(7, 14); const x = -52 + Math.cos(a) * r, z = 58 + Math.sin(a) * r, s = rng.range(0.9, 1.3); if (Math.hypot(x + 40, z - 66) > 5.2 && !houses.some((h) => Math.hypot(x - h.x, z - h.z) < Math.hypot(h.w, h.d) / 2 + 0.8)) b.tree(x, z, s, 'palm'); }
  for (let i = 0; i < 10; i++) { const a = rng() * 6.28, r = rng.range(8, 15); b.bush(-52 + Math.cos(a) * r, 58 + Math.sin(a) * r, rng.range(0.7, 1.2), 0x6a8a3a); }
  b.house(-40, 66, 6, 5, 0.4, { flat: true, color: 0xd9b98a, roof: 0xbf9e6e, mat: MAT.adobe, doors: ['front'] });
  // --- D: Tankstelle
  const ty = b.ground(62, 52);
  { const yy = Math.min(...[[-6, -3], [6, -3], [6, 3], [-6, 3]].map((p) => b.ground(...b.frame(62, 52, 0.2, 0).p(...p)))); b.tankdach(62, yy, 52, 0.2, 14, 8, ty - yy + 4.2, [[-5, -2.5], [5, -2.5], [-5, 2.5], [5, 2.5]], 0xa32a20); for (const dx of [-2.5, 2.5]) { const [x, z] = b.frame(62, 52, 0.2, 0).p(dx, 0); b.zapfsaeule(x, ty, z, 0.2 + Math.PI / 2); } }
  b.house(66, 64, 9, 6, 0.2, { flat: true, color: 0xe8e2d4, roof: 0xcc3333, mat: MAT.brick, doors: ['front'], raum: ['laden', 'lager'] });
  b.gastank(74, 60, 1.7); b.gasgestell(60, 60.4, 0.2); b.barrel(58.4, 58.2, 0x8a3d3d); b.barrel(59.1, 58.5, 0x8a3d3d); b.gasgestell(-24.6, 7.2, O); b.gasflasche(-1, 14.2); b.gasflasche(-0.7, 14.5); b.gastank(-68, -44, 0);
  b.car(56, 48, 1.8, 0xdddddd); b.car(68, 44, 0.3, 0x2f5a8a);
  // --- E: Kaserne (ummauertes Gelände)
  const kx = -60, kz = -56, R = 16;
  for (const [x0, z0, x1, z1, gate] of [[kx - R, kz - R, kx + R, kz - R, 1], [kx + R, kz - R, kx + R, kz + R, 0], [kx + R, kz + R, kx - R, kz + R, 1], [kx - R, kz + R, kx - R, kz - R, 0]]) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    b.wall(x0, z0, x1, z1, b.ground((x0 + x1) / 2, (z0 + z1) / 2) - 0.2, 2.6, 0.5, 0xc6b08e, MAT.adobe, gate ? [{ at: len / 2, w: 4, y0: 0, y1: 2.6 }] : [{ at: len * 0.3, w: 1.6, y0: 1.4, y1: 2.0 }, { at: len * 0.7, w: 1.6, y0: 1.4, y1: 2.0 }]);
  }
  b.house(kx - 5, kz, 10, 7, Math.PI / 2, { flat: true, h: 3.2, color: 0xc9a474, roof: 0xbf9e6e, mat: MAT.adobe, doors: ['front', 'back'] });
  b.house(kx + 7, kz - 6, 7, 6, 0, { flat: true, color: 0xd9b98a, roof: 0xbf9e6e, mat: MAT.adobe, doors: ['front'] });
  b.platform(kx + 12, kz + 12, Math.PI, 2.6, 3);
  sandbagFort(b, kx + 4, kz + 6, 3.5, 0, 1);
  // --- Basen
  addBase(b, bases[0].x, bases[0].z, bases[0].yaw, 0);
  addBase(b, bases[1].x, bases[1].z, bases[1].yaw, 1);
  // --- Umgebung
  const avoid = [[-6, 4, 66], ...houses.map((h) => [h.x, h.z, Math.max(h.w, h.d) * 0.85]), ...points.map((p) => [p.x, p.z, p.r + 2]), ...bases.map((q) => [q.x, q.z, 18]), [kx, kz, R + 3]];
  scatter(b, rng, 70, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { b.rock(x, z, rng.range(0.7, 2.2), 0xb09070); });
  scatter(b, rng, 50, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { if (Math.hypot(x, z) < 60) return false; b.bush(x, z, rng.range(0.5, 0.9), 0x8a8a4a); });
  scatter(b, rng, 26, [-H + 8, -H + 8, H - 8, H - 8], avoid, (x, z) => { b.tree(x, z, rng.range(0.8, 1.2), 'palm'); });
  scatter(b, rng, 14, [-90, -90, 90, 90], avoid, (x, z) => { b.car(x, z, rng() * 6, rng.pick([0xdddddd, 0x8a2f2f, 0xc9a23a, 0x5a6a3a])); });
  for (const [x, z, y] of [[-34, -19, 0.7], [18, -19, -0.6], [18, 27, 0.5], [-34, 27, 2.4], [-8, -32, 0], [-8, 40, 0], [57, 20, 0.3], [58, -6, 0], [-34, 4, O], [18, 4.5, O]]) b.sandbags(x, z, 2.2, y);
  for (const [x, z, y] of [[55, 26, 0.1], [57.5, -18, 0.2], [-66, 12, 0.3], [27, 52, 1.5], [54, 10, N]]) b.car(x, z, y, rng.pick([0xdddddd, 0x8a2f2f, 0xc9a23a, 0x5a6a3a]));
  scatter(b, rng, 26, [-95, -95, 95, 95], avoid, (x, z) => { b.sandbags(x, z, rng.range(2.5, 4.5), rng() * 3); });
  scatter(b, rng, 20, [-80, -80, 80, 80], avoid, (x, z) => { b.crate(x, z, rng.range(0.9, 1.2), rng() * 3); });

  b.beleben({ frei: [...points.map((p) => [p.x, p.z, p.r * 0.45]), ...bases.map((q) => [q.x, q.z, 13])], gruppen: [['segel', 7, [-68, -68, 68, 68]], ['karren', 9, [-72, -72, 72, 72]], ['sperre', 5, [-85, -85, 85, 85]], ['korb', 6], ['faesser', 6, [-80, -80, 80, 80]], ['muell', 4, [-65, -65, 65, 65]], ['reifen', 5, [-80, -80, 80, 80]], ['paletten', 5, [-75, -75, 75, 75]], ['baustelle', 2, [-70, -70, 70, 70]]] });
  return {
    id: 'desert', name: 'Wüstenstadt', umland: { baeume: 46, hoch: 22, wald: 0, vorberge: 46 }, size, points, bases, cover: b.coverSpots, builder: b, wege, viewDist: 190,
    bounds: { minX: -H + 4, maxX: H - 4, minZ: -H + 4, maxZ: H - 4 },
    env: { sky: 0x7fb3e0, sicht: 5000, sonne: 34, horizon: 0xf0dfc0, fog: 0xe8d6b4, fogNear: 70, fogFar: 380, sun: 0xfff0d0, sunI: 2.9, hemiSky: 0xdce9f5, hemiGround: 0x9a7a52, hemiI: 1.15, sunDir: [0.610, 0.681, 0.406], skyImg: 'kloofendal_43d_clear', skyU: 0.5996, nass: 0, berge: 'wueste', snow: 0, skySpread: 0.25, skyGain: 1.25 },
    wind: { x: rng.range(-5, 5), z: rng.range(-5, 5) },
  };
}
