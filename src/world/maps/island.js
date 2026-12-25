import { schornsteinring, laternenhaus } from '../anlagen.js';
import { createWorld, scatter, sandbagFort, addWater, distToSeg, makeRng, makeNoise, MAT } from './common.js';
import { smoothstep, clamp } from '../../core/utils.js';

/** Insel „Sturmhaken" (800 × 800 m Gelände, Insel ca. 680 m): eigens für Battle Royale gebaut.
 *  Stadt, Kaserne, Flugfeld, Hafen, Dorf, Fabrik, drei Höfe, Tankstelle, Sägewerk, Funkberg, Burgruine, Leuchtturm, Waldsee;
 *  Straßennetz, Wälder, Strände. Keine Teams, keine Basen, keine Eroberungspunkte. */
export function buildIsland(seed = 91) {
  const size = 800, H = size / 2;
  const rng = makeRng(seed), noise = makeNoise(seed);

  // ---------------------------------------------------------------- Orte (für Beute, Karte und Bot-Ziele)
  const places = [
    { name: 'Neustadt', x: 120, z: 30, r: 62, loot: 10 }, { name: 'Kaserne', x: -195, z: -70, r: 50, loot: 9 },
    { name: 'Flugfeld', x: 150, z: -200, r: 55, loot: 7 }, { name: 'Hafen', x: 35, z: 262, r: 55, loot: 7 },
    { name: 'Altdorf', x: -150, z: 140, r: 38, loot: 4 }, { name: 'Fabrik', x: 150, z: -105, r: 36, loot: 6 },
    { name: 'Funkberg', x: -30, z: -140, r: 14, loot: 4 }, { name: 'Tankstelle', x: 6, z: 82, r: 16, loot: 3 },
    { name: 'Sägewerk', x: -255, z: 75, r: 22, loot: 3 }, { name: 'Nordhof', x: 255, z: -120, r: 22, loot: 3 },
    { name: 'Südhof', x: -60, z: 232, r: 22, loot: 3 }, { name: 'Osthof', x: 245, z: 165, r: 22, loot: 3 },
    { name: 'Burgruine', x: -255, z: -160, r: 16, loot: 3 }, { name: 'Leuchtturm', x: 338, z: 22, r: 12, loot: 2 },
    { name: 'Zeltplatz', x: -156, z: 52, r: 18, loot: 3 }, { name: 'Radarstation', x: 196, z: 226, r: 20, loot: 5 },
  ];
  const LAKE = { x: -105, z: 60 }, QZ = 300, HX = 35;   // Waldsee; Kaikante und Mitte des Hafenbeckens

  // ---------------------------------------------------------------- Straßen (0 = Asphalt, 1 = Schotter) + Abstandsfeld
  const roads = [
    { t: 0, p: [[-135, -64], [-112, -30], [-50, 28], [0, 62], [60, 44], [120, 30], [190, 24], [262, 24], [326, 22]] },
    { t: 0, p: [[130, -150], [104, -128], [100, -90], [118, -46], [120, 30], [96, 110], [70, 190], [40, 240]] },
    { t: 0, p: [[100, -100], [114, -100]] },
    { t: 0, p: [[62, -12], [182, -12]] }, { t: 0, p: [[62, 72], [182, 72]] }, { t: 0, p: [[70, -26], [70, 86]] }, { t: 0, p: [[170, -26], [170, 86]] },
    { t: 1, p: [[-150, 140], [-80, 108], [0, 62]] },
    { t: 1, p: [[-150, 140], [-215, 110], [-255, 75], [-246, 0], [-242, -30]] },
    { t: 1, p: [[-135, -64], [-110, -105], [-78, -118], [-52, -128], [-38, -137]] },
    { t: 1, p: [[40, 240], [20, 224], [-30, 220], [-60, 232], [-110, 190], [-150, 140]] },
    { t: 1, p: [[120, 30], [180, 100], [245, 165]] },
    { t: 1, p: [[188, -108], [215, -112], [255, -120], [275, -50], [262, 24]] },
    { t: 1, p: [[-150, 140], [-166, 92], [-154, 56]] }, { t: 1, p: [[245, 165], [226, 200], [202, 216]] },
    { t: 1, p: [[-222, -110], [-240, -135], [-255, -150]] },
  ];
  const RN = 400, RC = size / RN, rDist = new Float32Array(RN * RN).fill(99), rType = new Uint8Array(RN * RN);
  for (const r of roads) for (let i = 0; i < r.p.length - 1; i++) {
    const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1];
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - 12 + H) / RC)), i1 = Math.min(RN - 1, Math.ceil((Math.max(ax, bx) + 12 + H) / RC));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - 12 + H) / RC)), j1 = Math.min(RN - 1, Math.ceil((Math.max(az, bz) + 12 + H) / RC));
    for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
      const d = distToSeg(-H + ii * RC, -H + j * RC, ax, az, bx, bz), k = j * RN + ii;
      if (d < rDist[k]) { rDist[k] = d; rType[k] = r.t; }
    }
  }
  const roadD = (x, z) => {   // bilinear aus dem Abstandsfeld
    const gx = clamp((x + H) / RC, 0, RN - 1.001), gz = clamp((z + H) / RC, 0, RN - 1.001), i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * RN + i;
    return (rDist[k] * (1 - fx) + rDist[k + 1] * fx) * (1 - fz) + (rDist[k + RN] * (1 - fx) + rDist[k + RN + 1] * fx) * fz;
  };
  const roadT = (x, z) => rType[clamp(Math.round((z + H) / RC), 0, RN - 1) * RN + clamp(Math.round((x + H) / RC), 0, RN - 1)];

  // ---------------------------------------------------------------- Gelände
  const capes = [[0.06, 64, 0.2], [1.45, 34, 0.32], [-2.2, 28, 0.35], [2.6, 26, 0.3], [-0.95, 22, 0.3]];
  const coastR = (a) => {
    let r = 316 + noise.fbm(Math.cos(a) * 1.3 + 5, Math.sin(a) * 1.3 + 2, 3) * 40;
    for (const [ca, e, w] of capes) { const da = Math.atan2(Math.sin(a - ca), Math.cos(a - ca)); r += e * Math.exp(-(da * da) / (w * w)); }
    return r;
  };
  const mount = (x, z, cx, cz, h, s) => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s));
  const base = (x, z) => {
    const d = Math.hypot(x, z), inl = coastR(Math.atan2(z, x)) - d;       // > 0 = an Land
    let y = inl < 0 ? Math.max(-7, inl * 0.17) : Math.min(inl * 0.085, 2.2);   // Meeresgrund, Strand
    const k = smoothstep(8, 75, inl);
    y += k * (2.5 + (noise.fbm(x / 170 + 3, z / 170 + 7, 4) * 0.5 + 0.5) * 15 + noise.fbm(x / 42, z / 42, 3) * 2.0);
    y += k * (mount(x, z, -30, -140, 46, 62) + mount(x, z, -255, -160, 17, 48) + mount(x, z, 252, 85, 12, 45) + mount(x, z, -120, 252, 9, 40) + mount(x, z, 40, 150, 7, 36));
    return y;
  };
  // Ebenen unter Orten und Häusern (gedrehte Rechtecke oder Kreise), weich ins Gelände überblendet
  const pads = [];
  const pad = (o) => {
    if (o.h === undefined) o.h = base(o.x, o.z);
    o.c = Math.cos(o.yaw || 0); o.s = Math.sin(o.yaw || 0); o.R = (o.r ?? Math.hypot(o.w, o.d) / 2) + o.fall;
    pads.push(o); return o;
  };
  const padDist = (f, x, z) => {
    if (f.r) return Math.hypot(x - f.x, z - f.z) - f.r;
    const dx = x - f.x, dz = z - f.z, lx = dx * f.c - dz * f.s, lz = dx * f.s + dz * f.c;
    return Math.max(Math.abs(lx) - f.w / 2, Math.abs(lz) - f.d / 2);
  };
  const height = (x, z) => {
    let y = base(x, z);
    for (const f of pads) {
      if (Math.abs(x - f.x) > f.R || Math.abs(z - f.z) > f.R) continue;
      const d = padDist(f, x, z);
      if (d >= f.fall) continue;
      if (d <= 0) y = f.h; else { const t = d / f.fall; y += (f.h - y) * (1 - t * t * (3 - 2 * t)); }
    }
    // Waldsee (Senke unter den Wasserspiegel)
    const lk = 1 - smoothstep(20, 46, Math.hypot(x - LAKE.x, z - LAKE.z));
    if (lk > 0) y += (-2.3 - y) * lk;
    // Hafenbecken: südlich der Kaikante ausgebaggert
    const hb = (1 - smoothstep(78, 92, Math.abs(x - HX))) * smoothstep(QZ - 0.5, QZ + 1.5, z);
    if (hb > 0) y += (-6 - y) * hb;
    return y;
  };

  // ---------------------------------------------------------------- Orte planen (Ebenen, Häuser)
  const houses = [];
  const HOUSE_R = (h) => Math.hypot(h.w, h.d) / 2;
  const canPlace = (x, z, w, d, gap = 2) => houses.every((h) => Math.hypot(h.x - x, h.z - z) > HOUSE_R(h) + Math.hypot(w, d) / 2 + gap);
  const addHouse = (x, z, w, d, yaw, o = {}, padded = false) => { houses.push({ x, z, w, d, yaw, o }); if (padded) pad({ x, z, w: w + 4, d: d + 4, yaw, fall: 8 }); };
  const wallCols = [0xe0d4ba, 0xd8c7a0, 0xc9b79a, 0xe6dfcf, 0xbfa58a, 0xd6cdbb, 0xcbb9a0], roofCols = [0x9b4a35, 0x8a3f2e, 0x6e5a4a, 0x7a4234, 0x5c5048];
  // große Ebenen
  pad({ x: 120, z: 30, w: 176, d: 156, fall: 40 });                               // Neustadt
  pad({ x: -195, z: -70, w: 118, d: 98, fall: 30 });                              // Kaserne
  const RY = 0.927, rw = pad({ x: 150, z: -200, w: 30, d: 246, yaw: RY, fall: 26, h: base(150, -200) });   // Rollbahn (schräg)
  const rc = Math.cos(RY), rs = Math.sin(RY), RW = (lx, lz) => [150 + lx * rc + lz * rs, -200 - lx * rs + lz * rc];
  { const [ax, az] = RW(-34, 10); pad({ x: ax, z: az, w: 50, d: 120, yaw: RY, fall: 22, h: rw.h }); }      // Vorfeld
  pad({ x: HX, z: 262, w: 156, d: 76, fall: 24, h: 1.35 });                        // Hafengelände
  pad({ x: 150, z: -105, w: 82, d: 64, fall: 24 });                               // Fabrik
  for (const p of places) if (['Funkberg', 'Tankstelle', 'Sägewerk', 'Nordhof', 'Südhof', 'Osthof', 'Burgruine', 'Leuchtturm', 'Zeltplatz', 'Radarstation'].includes(p.name)) pad({ x: p.x, z: p.z, r: p.r, fall: p.name === 'Funkberg' ? 16 : 14 });
  // --- Neustadt: Häuser entlang der Straßen (Front zur Straße), Kirche und Rathaus am Markt
  addHouse(142, 6, 9, 17, 0, { h: 5.6, color: 0xe6dfcf, roof: 0x5c5048, doors: ['front'], church: true });
  addHouse(98, 8, 14, 10, 0, { h: 5.0, color: 0xd8c7a0, roof: 0x8a3f2e, doors: ['front', 'back', 'left'] });
  const street = (ax, az, bx, bz) => {
    const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, n = Math.floor(L / 16);
    for (let i = 0; i <= n; i++) for (const sd of [-1, 1]) {
      const w = rng.range(8, 11.5), d = rng.range(6.5, 8.5), t = (i + 0.5) / (n + 1) * L + rng.range(-1.5, 1.5), off = 5.2 + d / 2 + rng.range(0, 1.2);
      const x = ax + ux * t - uz * off * sd, z = az + uz * t + ux * off * sd;
      const yaw = Math.atan2(uz * sd, -ux * sd) + rng.range(-0.04, 0.04);   // Front (lokal +z) zeigt zur Straße
      if (Math.hypot(x - 120, z - 30) < 19 || !canPlace(x, z, w, d, 1.6)) continue;
      addHouse(x, z, w, d, yaw, { color: rng.pick(wallCols), roof: rng.pick(roofCols), h: rng() < 0.45 ? 4.6 : 2.9, balkon: rng() < 0.5, doors: rng() < 0.5 ? ['front', 'back'] : ['front', 'left'] });
    }
  };
  street(64, -12, 180, -12); street(64, 72, 180, 72); street(70, -4, 70, 64); street(170, -4, 170, 64); street(62, 42, 106, 32); street(134, 28, 186, 24); street(124, -6, 122, 14); street(116, 46, 104, 86);
  // --- Altdorf: Höfe im Kreis um den Dorfplatz
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + 0.3, r = rng.range(20, 34), x = -150 + Math.cos(a) * r, z = 140 + Math.sin(a) * r, w = rng.range(7, 10), d = rng.range(6, 8);
    if (canPlace(x, z, w, d, 3)) addHouse(x, z, w, d, Math.atan2(-Math.cos(a), -Math.sin(a)), { color: rng.pick(wallCols), roof: rng.pick(roofCols), doors: ['front', rng() < 0.5 ? 'back' : 'left'] }, true);
  }
  // --- Höfe: Wohnhaus + Scheune
  for (const [name, yaw] of [['Nordhof', 0.4], ['Südhof', -0.5], ['Osthof', 2.2]]) {
    const p = places.find((q) => q.name === name), c = Math.cos(yaw), s = Math.sin(yaw), L = (lx, lz) => [p.x + lx * c + lz * s, p.z - lx * s + lz * c];
    addHouse(...L(-8, -4), 9, 7, yaw, { color: rng.pick(wallCols), roof: rng.pick(roofCols) });
    addHouse(...L(9, 2), 13, 9, yaw + Math.PI / 2, { color: 0x8a5a3a, roof: 0x5a4a3a, mat: MAT.wood, h: 4.2, doors: ['front', 'back'], doorW: 3.2, doorH: 3.0, noWindows: true });
    p.yaw = yaw;
  }
  // --- einzelne Hütten im Gelände (Jagd-/Fischerhütten)
  const huts = [[-20, -40], [60, -80], [210, 90], [-200, 210], [-300, 10], [40, 150], [-120, -200], [250, -30], [-40, 320], [300, 110], [-10, -250]];
  for (const [x, z] of huts) if (base(x, z) > 2.4) addHouse(x, z, rng.range(4.6, 6), rng.range(4, 5), rng() * 6.28, { color: 0x7a5a3c, roof: 0x4f4338, mat: MAT.wood, doors: ['front'] }, true);

  // ---------------------------------------------------------------- Bodenfarben
  const paved = [   // [x, z, w, d, yaw, Farbe]
    [-195, -70, 112, 92, 0, 0x8f8c82], [HX, 262, 150, 72, 0, 0x8d8d86], [150, -105, 76, 58, 0, 0x8a8880],
  ].map(([x, z, w, d, yaw, col]) => ({ x, z, w, d, c: Math.cos(yaw), s: Math.sin(yaw), col }));
  const color = (x, z, y, slope) => {
    const n = noise(x * 0.15, z * 0.15) * 0.5 + 0.5;
    if (y < -0.4) return 0x6f6a55;                                         // Grund unter Wasser
    // Rollbahn und Vorfeld
    { const dx = x - 150, dz = z + 200, lx = dx * rc - dz * rs, lz = dx * rs + dz * rc;
      if (Math.abs(lz) < 116 && Math.abs(lx) < 9) return n > 0.5 ? 0x4b4b50 : 0x46464b;
      if (lx < -9 && lx > -58 && Math.abs(lz - 10) < 58) return n > 0.5 ? 0x74746f : 0x6e6e69; }
    const rd = roadD(x, z);
    if (rd < 4.4) { const t = roadT(x, z);  if (t === 1 && rd < 2.7) return n > 0.5 ? 0x9c8a66 : 0x8f7f5d; if (t === 0) return n > 0.5 ? 0x857c66 : 0x7b735f; }
    for (const p of paved) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx * p.c - dz * p.s) < p.w / 2 && Math.abs(dx * p.s + dz * p.c) < p.d / 2) return n > 0.5 ? p.col : p.col - 0x060606; }
    if (Math.hypot(x - 120, z - 30) < 15) return n > 0.5 ? 0x9a968c : 0x928e84;   // Marktplatz
    if (y < 0.5) return 0xb9a87a;                                           // nasser Sand
    if (y < 2.1 && slope < 0.2) return n > 0.5 ? 0xdccb98 : 0xd3c08c;      // Strand
    if (slope > 0.36) return n > 0.5 ? 0x7d7668 : 0x6e685b;                // Fels
    if (y > 44) return n > 0.4 ? 0x86806f : 0x7a8a50;                      // Gipfel
    if (slope > 0.2) return 0x6a7a3c;
    const f = noise.fbm(x / 140 + 11, z / 140 + 3, 3), r = noise(x * 0.04 + 9, z * 0.04) * 0.5 + 0.5;
    if (f > 0.1) return n > 0.5 ? 0x5a8438 : 0x527b34;                     // Waldboden
    return r > 0.62 ? (n > 0.5 ? 0x8ea04d : 0x84984a) : (n > 0.5 ? 0x6f9a42 : 0x67913d);
  };

  const { b } = createWorld({ size, res: 400, height, color, seed });
  addWater(0, size, 0x2f6f8f);
  const gy = (x, z) => b.ground(x, z);

  let schiff = [];
  // ---------------------------------------------------------------- Häuser bauen
  for (const h of houses) {
    b.house(h.x, h.z, h.w, h.d, h.yaw, h.o);
    if (h.o.church) {   // Kirchturm mit Spitzdach
      const c = Math.cos(h.yaw), s = Math.sin(h.yaw), tx = h.x + (-h.d / 2 - 2.3) * s, tz = h.z + (-h.d / 2 - 2.3) * c, y = gy(tx, tz) - 0.2;
      b.box(tx, y, tz, 4.4, 15, 4.4, h.yaw, 0xe6dfcf, MAT.brick);
      b.cyl(tx, y + 15, tz, 3.4, 5.2, 0x5c5048, 4, MAT.wood, { rTop: 0.05, yaw: h.yaw + Math.PI / 4, collide: false });
      b.box(tx, y + 11.2, tz, 4.5, 1.6, 1.4, h.yaw, 0x2a2a2a, MAT.wood, { collide: false });
    }
  }
  // ---------------------------------------------------------------- Neustadt: Markt, Fahrzeuge, Deckung
  { const y = gy(120, 30);
    b.cyl(120, y - 0.1, 30, 2.4, 0.7, 0x9d998f, 12, MAT.stone); b.cyl(120, y + 0.5, 30, 0.5, 1.6, 0x8d897f, 8, MAT.stone);
    for (const [x, z, a, c] of [[108, 24, 0.3, 0x8a2f2f], [131, 38, 2.0, 0x2f5a8a], [76, -8, 1.57, 0xdddddd], [164, 68, 0.1, 0x3a3a3a], [88, 66, 1.4, 0xc9a23a], [176, -2, 3.1, 0x5d7a3a], [150, 40, 1.2, 0x8a8f92]]) b.car(x, z, a, c);
    for (const [x, z, a] of [[112, 40, 0.4], [128, 20, -0.5], [100, -14, 0], [150, 74, 0.2], [72, 30, 1.5], [168, 30, 1.6]]) b.sandbags(x, z, 4, a, 1.0);
    for (let i = 0; i < 14; i++) { const x = 120 + rng.range(-78, 78), z = 30 + rng.range(-66, 66); if (roadD(x, z) > 4.5) b.crate(x, z, rng.range(0.9, 1.3), rng() * 3); }
    for (const [x, z] of [[64, -14], [182, -14], [64, 74], [182, 74], [120, -24], [120, 96]]) b.laterne(x, z, 6.5, true, rng() * 3);
  }
  // ---------------------------------------------------------------- Kaserne: Mauer mit drei Toren, Baracken, Fahrzeughalle, Stab, Wachtürme, Landeplatz
  { const cx = -195, cz = -70, y = gy(cx, cz), W = 54, D = 44, x0 = cx - W, x1 = cx + W, z0 = cz - D, z1 = cz + D;
    const seg = (ax, az, bx, bz) => b.wall(ax, az, bx, bz, y - 0.2, 2.3, 0.22, 0x8a8f86, MAT.concrete);
    seg(x0, z0, -226, z0); seg(-218, z0, x1, z0);                       // Nordmauer mit Tor (Weg zur Burgruine)
    seg(x0, z1, -246, z1); seg(-238, z1, x1, z1);                       // Südmauer mit Tor (Weg vom Sägewerk)
    seg(x0, z0, x0, z1); seg(x1, z0, x1, -68); seg(x1, -60, x1, z1);    // West; Ost mit Haupttor
    for (const bx of [-190, -168]) for (const bz of [-104, -91]) b.house(bx, bz, 16, 7, 0, { flat: true, h: 3.1, color: 0x9aa08c, roof: 0x7d8372, mat: MAT.concrete, doors: ['front', 'back'] });
    b.house(-222, -52, 22, 14, 0, { flat: true, h: 6.2, color: 0x7e8a80, roof: 0x66706a, mat: MAT.sheet, doors: ['front', 'back'], doorW: 6, doorH: 4.4, noWindows: true, inner: false });
    b.house(-160, -44, 13, 9, Math.PI / 2, { flat: true, stock: 2, raum: ['wache', 'buero'], color: 0xa8a694, roof: 0x8a8878, mat: MAT.concrete, doors: ['front', 'left'] });
    b.platform(x0 + 5, z0 + 5, -Math.PI / 2, 2.4, 3.6); b.platform(x1 - 5, z1 - 5, Math.PI / 2, 2.4, 3.6); b.platform(x1 - 5, z0 + 5, Math.PI / 2, 2.4, 3.6);
    for (const [x, z, a, c] of [[-204, -34, 0, 0x4f5a3a], [-196, -34, 0, 0x4f5a3a], [-188, -34, 0.05, 0x56603f], [-236, -84, 1.57, 0x4f5a3a]]) b.car(x, z, a, c);
    for (const [x, z, a, c, st] of [[-212, -98, 0, 0x4f5a3a, 1], [-208, -98, 0, 0x5a5f4a, 2], [-178, -76, 1.57, 0x6a6a5a, 1], [-150, -84, 0.2, 0x4f5a3a, 1]]) b.container(x, z, a, c, st);
    sandbagFort(b, x1 + 9, -64, 4, 0, 1); b.sandbags(-150, -70, 4, 0.2, 1.0); b.sandbags(-150, -58, 4, -0.2, 1.0); b.sandbags(-222, -108, 4, 1.57, 1.0);
    for (let i = 0; i < 14; i++) b.crate(cx + rng.range(-48, 48), cz + rng.range(-38, 38), rng.range(0.9, 1.3), rng() * 3);
    for (let i = 0; i < 8; i++) b.barrel(cx + rng.range(-48, 48), cz + rng.range(-38, 38), rng.pick([0x4f5a3a, 0x8a3d3d, 0x3d6a8a]));
    // Landeplatz mit H
    b.box(-195, y + 0.02, -62, 13, 0.06, 13, 0, 0x5a5a56, MAT.concrete, { collide: false, shadow: false });
    for (const dx of [-1.6, 1.6]) b.box(-195 + dx, y + 0.07, -62, 0.8, 0.04, 6.5, 0, 0xe8e4d0, MAT.concrete, { collide: false, shadow: false });
    b.box(-195, y + 0.07, -62, 3.2, 0.04, 0.8, 0, 0xe8e4d0, MAT.concrete, { collide: false, shadow: false });
    b.fahnenmast(-146, -74, 9, 1.7, 1.1, 0x4f5a3a, 0.3);
  }
  // ---------------------------------------------------------------- Flugfeld: Markierungen, Hallen, Kontrollturm, Tanklager
  { const y = rw.h;
    for (let i = -8; i <= 8; i++) { const [x, z] = RW(0, i * 13); b.box(x, y + 0.015, z, 0.5, 0.04, 6.5, RY, 0xe2e0d4, MAT.concrete, { collide: false, shadow: false }); }
    for (const e of [-1, 1]) for (let k = -3; k <= 3; k++) { const [x, z] = RW(k * 2.2, e * 108); b.box(x, y + 0.015, z, 1.1, 0.04, 9, RY, 0xe2e0d4, MAT.concrete, { collide: false, shadow: false }); }
    for (const sd of [-1, 1]) for (let i = -5; i <= 5; i++) { const [x, z] = RW(sd * 8.2, i * 21); b.box(x, y + 0.015, z, 0.3, 0.04, 16, RY, 0xe2e0d4, MAT.concrete, { collide: false, shadow: false }); }
    const HG = (lx, lz, w, d, o) => { const [x, z] = RW(lx, lz); b.house(x, z, w, d, RY + Math.PI / 2, o); };
    HG(-44, -22, 24, 18, { flat: true, h: 7, color: 0x8a9aa0, roof: 0x6d7b80, mat: MAT.sheet, doors: ['front', 'back'], doorW: 9, doorH: 5.2, noWindows: true, inner: false });
    HG(-44, 12, 20, 16, { flat: true, h: 6.4, color: 0x93a39a, roof: 0x74827a, mat: MAT.sheet, doors: ['front'], doorW: 8, doorH: 4.8, noWindows: true, inner: false });
    HG(-42, 42, 10, 8, { flat: true, h: 3.2, color: 0xc8c2b4, roof: 0xa8a294, mat: MAT.concrete, doors: ['front', 'left'] });
    { const [x, z] = RW(-26, 58); b.box(x, y - 0.2, z, 5, 10.5, 5, RY, 0xb9b5a8, MAT.concrete); b.box(x, y + 10.3, z, 6.6, 0.3, 6.6, RY, 0x8a8878, MAT.concrete);
      b.box(x, y + 10.6, z, 6, 2.2, 6, RY, 0x35505e, MAT.sheet, { collide: false }); b.box(x, y + 12.8, z, 6.8, 0.3, 6.8, RY, 0x8a8878, MAT.concrete, { collide: false }); b.cyl(x, y + 13.1, z, 0.06, 4, 0xcccccc, 5, MAT.metal, { collide: false }); }
    for (const [lx, lz, r] of [[-50, -52, 4.2], [-40, -54, 3.4]]) { const [x, z] = RW(lx, lz); b.lagertank(x, z, r, 5.5); }
    { const [x, z] = RW(-52, 30); b.gastank(x, z, RY); const [u, v] = RW(-36, 28); b.gasgestell(u, v, RY); }
    for (const [lx, lz, a, c] of [[-22, -40, 0.3, 0x2f6a9a], [-20, 30, 1.2, 0x9a3a2f], [-30, 2, 0, 0x3a8a4a]]) { const [x, z] = RW(lx, lz); b.container(x, z, RY + a, c); }
    for (const [lx, lz, a, c] of [[-16, -8, 0.2, 0xc9a23a], [-24, 46, 1.4, 0xdddddd]]) { const [x, z] = RW(lx, lz); b.car(x, z, RY + a, c); }
    for (let i = 0; i < 10; i++) { const [x, z] = RW(rng.range(-56, -12), rng.range(-50, 64)); b.crate(x, z, rng.range(0.9, 1.3), rng() * 3); }
    for (const e of [-1, 1]) { const [x, z] = RW(13, e * 60); b.sandbags(x, z, 5, RY, 1.0); }
    { const [x, z] = RW(11, -100); b.cyl(x, y, z, 0.07, 6, 0xdddddd, 6, MAT.metal); b.cyl(x, y + 5.2, z, 0.45, 1.6, 0xd8642a, 6, MAT.foliage, { rTop: 0.15, collide: false }); }   // Windsack
  }
  // ---------------------------------------------------------------- Hafen: Kaimauer, Piers, Hallen, Container, Kran, Boot
  { const y = 1.35, cols = [0x2f6a9a, 0x9a3a2f, 0x3a8a4a, 0xc9a23a, 0x8a8f92, 0xb5582a, 0x4a5a6a];
    b.box(HX, -6, QZ + 0.6, 172, 7.4, 1.2, 0, 0x7a776e, MAT.concrete);
    for (const px of [HX - 72, HX + 36]) {
      b.bruecke(px, 1.4, QZ + 22, 42, 8, 6.4, false, Math.PI / 2); for (const e of [-1, 1]) for (const k of [6, 20, 34]) b.poller(px + e * 3.6, 1.4, QZ + k);
      for (let i = 0; i < 3; i++) b.crate(px + rng.range(-2.5, 2.5), QZ + rng.range(8, 38), 1.0, rng() * 3, 1.4);
    }
    // Fischerboot am westlichen Pier (Rumpf, Deck, Steuerhaus)
    b.kutter(HX - 78.6, 0.62, QZ + 26);
    // Frachter am Kai mit Decksladung
    schiff = b.frachter(HX - 13, 0, QZ + 1.9 + 6.5, 0x2f3d46, QZ + 1.2, 1.4, HX - 25); for (const [dx, dz, c, n] of [[-11.4, -1.3, 0x3a8a4a, 1], [-11.4, 1.3, 0xc9a23a, 2], [-5, 0, 0x2f6a9a, 1], [5, -1.3, 0x9a3a2f, 2], [5, 1.3, 0x8a8f92, 1], [11, 0, 0x4a5a6a, 1], [19.4, -1.2, 0xb5582a, 2], [25.4, 0.9, 0x6a4a3a, 1]]) b.container(HX - 13 + dx, QZ + 8.4 + dz, Math.PI / 2, c, n, 3.05 + 0.92);
    b.house(HX - 44, 246, 30, 17, 0, { flat: true, h: 7, color: 0x8a9aa0, roof: 0x6d7b80, mat: MAT.sheet, doors: ['front', 'back', 'left', 'right'], doorW: 5, doorH: 4.5, noWindows: true, inner: false });
    b.house(HX + 50, 240, 20, 12, 0, { flat: true, h: 5.8, color: 0x9a8f80, roof: 0x7a7064, mat: MAT.sheet, doors: ['front', 'back'], doorW: 3.6, doorH: 3.4 });
    b.house(HX - 14, 236, 11, 7, 0, { flat: true, h: 3.1, color: 0xc8c2b4, roof: 0xa8a294, mat: MAT.brick, doors: ['front', 'left'] });
    for (let gx = -2; gx <= 3; gx++) for (let gz = 0; gz <= 1; gz++) { if (rng() < 0.15) continue; b.container(HX - 8 + gx * 8.6 + rng.range(-0.3, 0.3), 262 + gz * 9.4, rng.range(-0.04, 0.04), rng.pick(cols), rng() < 0.3 ? 2 : 1); }
    // Portalkran an der Kaikante
    { const kx = HX + 8, kz = 289;
      b.kran(kx, y, kz, 7, 6, 20, [-9, 25], [0, 20], 8.6); b.kran(HX + 60, y, kz, 7, 6, 20, [-9, 25], [0, 12], 11); }
    for (const [x, z, r] of [[HX - 66, 280, 5], [HX - 66, 268, 4]]) { b.lagertank(x, z, r, 7); }
    b.gastank(HX + 64, 246, 0.1); b.gasgestell(HX - 24, 250, Math.PI / 2);
    for (let i = 0; i < 12; i++) b.crate(HX + rng.range(-70, 70), rng.range(232, 294), rng.range(0.9, 1.3), rng() * 3);
    for (let i = 0; i < 8; i++) b.barrel(HX + rng.range(-70, 70), rng.range(232, 294), rng.pick([0x3d6a8a, 0x8a3d3d, 0x6a6a3d]));
    for (const [x, z, a, c] of [[HX + 20, 236, 0.2, 0xdddddd], [HX - 20, 268, 1.5, 0xc9a23a], [HX + 70, 262, 0.1, 0x2f5a8a]]) b.car(x, z, a, c);
    for (let i = -3; i <= 3; i++) b.poller(HX + i * 22, 1.4, QZ + 0.6);   // Poller auf der Kaimauer
    b.sandbags(HX + 24, 296, 5, 0, 1.0); b.sandbags(HX + 20, 250, 4, 0.3, 1.0);
  }
  // ---------------------------------------------------------------- Fabrik: Halle, Schornstein, Silos, Büro
  { const cx = 150, cz = -105, y = gy(cx, cz);
    b.stahlhalle(cx - 12, cz + 6, 36, 20, 0, { h: 7.2, first: 1.9, farbe: 0x8d7f70, dach: 0x6a625b, tore: [{ s: 'front', at: -8, b: 4.8, h: 4.5 }, { s: 'front', at: 9, b: 4.8, h: 4.5, zu: 0.4 }, { s: 'back', at: 2, b: 4.8, h: 4.5 }, { s: 'left', at: 2, b: 3.6, h: 3.6 }, { s: 'right', at: 2, b: 3.6, h: 3.6 }], buehne: 'back' });
    b.rohrtrasse([[cx + 9, cz + 14], [cx + 19, cz + 14]], 5); b.house(cx + 26, cz - 16, 11, 8, 0, { flat: true, stock: 2, raum: ['buero', 'buero'], color: 0xc8c2b4, roof: 0xa8a294, mat: MAT.brick, doors: ['front', 'left'] });
    b.cyl(cx - 34, y - 0.2, cz - 14, 1.7, 24, 0x9a5a48, 10, MAT.brick, { rTop: 1.1 }); b._anlage(schornsteinring(1.7, 1.1, 24), cx - 34, y - 0.2, cz - 14, 0, { treffer: false });
    for (const [dx, dz, r] of [[22, 16, 3.4], [30, 14, 3.0], [26, 23, 2.6]]) { b.cyl(cx + dx, y - 0.1, cz + dz, r, 9, 0xb9bcc0, 12, MAT.metal); b.cyl(cx + dx, y + 8.9, cz + dz, r, 1.6, 0xa9acb0, 12, MAT.metal, { rTop: 0.4, collide: false }); }
    for (const [dx, dz, a, c, st] of [[-2, -20, 0, 0x4a5a6a, 1], [6, -20, 0, 0xb5582a, 2], [-30, 22, 1.57, 0x3a8a4a, 1]]) b.container(cx + dx, cz + dz, a, c, st);
    for (let i = 0; i < 12; i++) b.crate(cx + rng.range(-36, 36), cz + rng.range(-28, 28), rng.range(0.9, 1.4), rng() * 3);
    for (let i = 0; i < 8; i++) b.barrel(cx + rng.range(-36, 36), cz + rng.range(-28, 28), rng.pick([0x3d6a8a, 0x8a3d3d, 0x6a6a3d]));
    b.gastank(cx + 16, cz + 28, 0); b.gasgestell(cx + 12, cz - 8, -Math.PI / 2); b.gasgestell(cx - 34, cz + 14, Math.PI / 2);
    b.car(cx + 10, cz + 26, 0.1, 0x8a2f2f); b.car(cx + 34, cz + 2, 1.5, 0x3a3a3a);
  }
  // ---------------------------------------------------------------- Funkberg: Sendemast, Bunker, Stellung
  { const p = places.find((q) => q.name === 'Funkberg'), y = gy(p.x, p.z);
    b.mast(p.x, p.z, 1.6, 0.4, 30);
    b.house(p.x + 7, p.z - 5, 6.5, 5, 0.6, { flat: true, h: 2.7, color: 0x9a9a8c, roof: 0x80806f, mat: MAT.concrete, doors: ['front'] });
    sandbagFort(b, p.x - 5, p.z + 5, 4.2, 0.3, 1);
    for (const a of [0.5, 2.2, 4.1]) { const x = p.x + Math.cos(a) * 9, z = p.z + Math.sin(a) * 9; b.cyl(x, gy(x, z), z, 0.9, 0.5, 0xd8d8d0, 10, MAT.metal, { rTop: 0.2, collide: false }); }
  }
  // ---------------------------------------------------------------- Tankstelle (südlich der Hauptstraße): Dach, Zapfsäulen, Laden
  { const x = 6, z = 82, y = gy(x, z) - 0.05, cz = z - 6;
    b.tankdach(x, y, cz, 0, 11, 8, 4.4, [[-4.5, -3], [4.5, -3], [-4.5, 3], [4.5, 3]], 0x9c2c22); for (const dx of [-2.4, 2.4]) b.zapfsaeule(x + dx, y, cz, Math.PI / 2, 0x9c2c22);
    b.house(x, z + 4, 9, 6, Math.PI, { flat: true, h: 3.0, color: 0xe2ddd0, roof: 0xb8352a, mat: MAT.brick, doors: ['front', 'left'] });
    b.car(x - 2.4, cz - 2.4, 0, 0x2f5a8a); b.car(x + 10, z + 3, 1.3, 0xc9a23a);
    b.cyl(x - 9, y, cz - 6, 0.12, 6.5, 0xcccccc, 6, MAT.metal); b.box(x - 9, y + 5.4, cz - 6, 2.2, 1.2, 0.2, 0.5, 0xb8352a, MAT.sheet, { collide: false });
    for (let i = 0; i < 4; i++) b.barrel(x - 7 + rng.range(-1, 1), z + 4 + rng.range(-1.5, 1.5), 0x8a3d3d);
    b.gastank(x + 9, z + 9, 0.1); b.gasgestell(x + 6.4, z + 2, Math.PI / 2);
  }
  // ---------------------------------------------------------------- Sägewerk: offene Halle, Stammholzstapel
  { const p = places.find((q) => q.name === 'Sägewerk'), y = gy(p.x, p.z);
    b.house(p.x - 4, p.z - 6, 15, 8, 0.3, { color: 0x8a6a45, roof: 0x5a4a3a, mat: MAT.wood, h: 3.8, doors: ['front', 'back', 'left'], doorW: 3.4, doorH: 3.0, noWindows: true });
    for (const [dx, dz, a] of [[8, 8, 0.2], [-10, 10, 1.3], [12, -2, 0.5]]) b.stammstapel(p.x + dx, p.z + dz, a, 6, 0.27, 3, 4);
    b.car(p.x - 14, p.z + 2, 0.9, 0x5d7a3a);
    for (let i = 0; i < 5; i++) b.crate(p.x + rng.range(-14, 14), p.z + rng.range(-12, 14), rng.range(0.9, 1.2), rng() * 3);
  }
  // ---------------------------------------------------------------- Höfe: Zäune, Heuballen, Traktor
  for (const name of ['Nordhof', 'Südhof', 'Osthof']) {
    const p = places.find((q) => q.name === name), c = Math.cos(p.yaw), s = Math.sin(p.yaw), L = (lx, lz) => [p.x + lx * c + lz * s, p.z - lx * s + lz * c];
    const F = (a, bb) => b.fence(...L(...a), ...L(...bb));
    F([-19, -16], [19, -16]); F([19, -16], [19, 14]); F([-19, -16], [-19, 16]); F([-19, 16], [6, 16]);
    for (let i = 0; i < 6; i++) { const [x, z] = L(rng.range(-14, 0), rng.range(6, 13)); b.heuballen(x, z, rng() * 3); }
    { const [x, z] = L(0, -9); b.car(x, z, p.yaw + 1.2, 0x5d7a3a); }
    for (let i = 0; i < 3; i++) { const [x, z] = L(rng.range(-16, 16), rng.range(-13, -5)); b.crate(x, z, 1.0, rng() * 3); }
    { const [x, z] = L(15, -11); b.brunnen(x, z, 1.05, p.yaw); }
  }
  // ---------------------------------------------------------------- Altdorf: Brunnen, Zäune
  { b.brunnen(-150, 140, 1.05, 0.4); b.car(-146, 148, 0.7, 0x8a2f2f); b.sandbags(-156, 134, 4, 0.4, 1.0);
    b.fence(-190, 118, -190, 162); b.fence(-190, 162, -168, 176); for (let i = 0; i < 5; i++) b.crate(-150 + rng.range(-24, 24), 140 + rng.range(-24, 24), 1.0, rng() * 3); }
  // ---------------------------------------------------------------- Zeltplatz am Waldsee, Radarstation auf der Südostkuppe
  { const p = places.find((q) => q.name === 'Zeltplatz'); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.5, r = i % 2 ? 11 : 14; b.zelt(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, -a + Math.PI / 2); } b.house(p.x + 1, p.z - 2, 7, 5.5, 0.3, { color: 0x7a5a3c, roof: 0x4f4338, mat: MAT.wood, doors: ['front', 'back'] }); b.stammstapel(p.x - 6, p.z + 6, 0.4, 3, 0.2, 3, 4); b.car(p.x + 7, p.z + 9, 0.8, 0x5d7a3a, 'transporter'); b.stelle('waescheleine', p.x - 5, p.z - 8, 0.5); for (let i = 0; i < 5; i++) b.crate(p.x + rng.range(-12, 12), p.z + rng.range(-12, 12), 0.9, rng() * 3); }
  { const p = places.find((q) => q.name === 'Radarstation'); b.house(p.x - 7, p.z - 5, 12, 8, 0.2, { flat: true, stock: 2, color: 0xb9b6aa, roof: 0x8a8878, mat: MAT.concrete, doors: ['front', 'left'], raum: ['buero', 'wache'] }); const y = gy(p.x + 9, p.z - 4); b.cyl(p.x + 9, y - 0.4, p.z - 4, 3.4, 5.4, 0xa8a698, 24, MAT.concrete); b.kuppel(p.x + 9, y + 5, p.z - 4, 4.2, 0.6, 0xecebe4); b.mast(p.x + 14, p.z + 8, 1.3, 0.4, 22);
    b.zaun(p.x - 18, p.z - 16, p.x + 18, p.z - 16, 0x8a8f92, 'draht'); b.zaun(p.x + 18, p.z - 16, p.x + 18, p.z + 16, 0x8a8f92, 'draht'); b.zaun(p.x - 18, p.z - 16, p.x - 18, p.z + 16, 0x8a8f92, 'draht'); b.car(p.x - 2, p.z + 9, 0.4, 0x4f5a3a, 'gelaende'); b.gastank(p.x + 3, p.z - 12, 0.2); sandbagFort(b, p.x + 6, p.z + 12, 3.6, 0.2, 1); b.fahnenmast(p.x - 14, p.z + 6, 7, 1.5, 0.95, 0x6a6f5a, 0.3); for (let i = 0; i < 6; i++) b.crate(p.x + rng.range(-14, 14), p.z + rng.range(2, 14), 1, rng() * 3); }
  // ---------------------------------------------------------------- Burgruine: Mauerring mit Lücken, Turmstumpf
  { const p = places.find((q) => q.name === 'Burgruine'), y = gy(p.x, p.z) - 0.3;
    for (let i = 0; i < 9; i++) {
      if (i === 2 || i === 6) continue;
      const a0 = i / 9 * Math.PI * 2, a1 = (i + 0.82) / 9 * Math.PI * 2;
      b.wall(p.x + Math.cos(a0) * 12, p.z + Math.sin(a0) * 12, p.x + Math.cos(a1) * 12, p.z + Math.sin(a1) * 12, y, rng.range(1.6, 3.6), 0.9, 0x8d8a80, MAT.stone);
    }
    b.cyl(p.x + 4, y, p.z - 3, 3.4, 6.5, 0x8d8a80, 10, MAT.stone, { rTop: 3.0 });
    for (let i = 0; i < 10; i++) { const a = rng() * 6.28, r = rng.range(3, 15); b.rock(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, rng.range(0.6, 1.4), 0x8b877e); }
  }
  // ---------------------------------------------------------------- Leuchtturm mit Wärterhaus
  { const p = places.find((q) => q.name === 'Leuchtturm'), y = gy(p.x, p.z) - 0.2;
    b.cyl(p.x, y, p.z, 2.7, 9, 0xeeeae0, 12, MAT.brick, { rTop: 2.3 }); b.cyl(p.x, y + 9, p.z, 2.3, 5, 0xb8352a, 12, MAT.brick, { rTop: 2.05, collide: false });
    b.cyl(p.x, y + 14, p.z, 2.05, 6, 0xeeeae0, 12, MAT.brick, { rTop: 1.8, collide: false }); b.galerie(p.x, y + 20.1, p.z, 1.75, 0.95); b._anlage(laternenhaus(), p.x, y + 20.1, p.z, 0, { treffer: false });
    b.house(p.x - 9, p.z + 5, 7, 6, 0.3, { color: 0xeeeae0, roof: 0x8a3f2e, doors: ['front'] });
  }

  // ---------------------------------------------------------------- Strommasten entlang der Hauptstraßen
  for (const r of roads.slice(0, 2)) {
    let acc = 0, letzter = null;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      for (let t = (45 - acc % 45) % 45; t < L; t += 45) {
        const x = ax + ux * t - uz * 6.2, z = az + uz * t + ux * 6.2;
        if (Math.hypot(x - 120, z - 30) < 80 || b.doorBlocked(x, z, 1.5)) continue;
        const yw = Math.atan2(ux, uz), K = b.strommast(x, z, yw); if (letzter && Math.hypot(K[0] - letzter[0], K[2] - letzter[2]) < 70) b.leitung(letzter, K, yw); letzter = K;
      }
      acc += L;
    }
  }

  // ---------------------------------------------------------------- Natur: Wälder, Palmen am Strand, Büsche, Felsen, Deckungen
  const avoid = [...houses.map((h) => [h.x, h.z, HOUSE_R(h) + 2.5]), [-195, -70, 76], [HX, 262, 88], [150, -105, 52], [120, 30, 30], [LAKE.x, LAKE.z, 40],
    ...places.filter((p) => p.r <= 22).map((p) => [p.x, p.z, p.r + 4])];
  const onRunway = (x, z) => { const dx = x - 150, dz = z + 200, lx = dx * rc - dz * rs, lz = dx * rs + dz * rc; return Math.abs(lz) < 126 && lx > -62 && lx < 18; };
  const free = (x, z, rd = 5) => roadD(x, z) > rd && !onRunway(x, z);
  const area = [-H + 30, -H + 30, H - 30, H - 30];
  scatter(b, rng, 1500, area, avoid, (x, z) => {
    const y = b.terrain.heightAt(x, z);
    if (y < 2.6 || !free(x, z) || b.terrain.slopeAt(x, z) > 0.3) return false;
    const f = noise.fbm(x / 140 + 11, z / 140 + 3, 3);
    if (f < 0.02 && rng() < 0.93) return false;                                     // außerhalb der Wälder nur Einzelbäume
    if (Math.hypot(x - 120, z - 30) < 96 && rng() < 0.9) return false;
    b.tree(x, z, rng.range(0.85, 1.45), y > 30 || rng() < 0.6 ? 'pine' : 'oak');
  });
  scatter(b, rng, 90, area, avoid, (x, z) => { const y = b.terrain.heightAt(x, z); if (y < 1.0 || y > 2.6 || !free(x, z)) return false; b.tree(x, z, rng.range(0.9, 1.3), 'palm'); });
  scatter(b, rng, 520, area, avoid, (x, z) => { if (b.terrain.heightAt(x, z) < 2.2 || !free(x, z, 4)) return false; b.bush(x, z, rng.range(0.7, 1.5)); });
  scatter(b, rng, 230, area, avoid, (x, z) => { const y = b.terrain.heightAt(x, z); if (y < 0.4 || !free(x, z, 4)) return false; b.rock(x, z, rng.range(0.6, y > 30 ? 2.6 : 1.7)); });
  scatter(b, rng, 34, area, avoid, (x, z) => { if (b.terrain.heightAt(x, z) < 2.6 || !free(x, z)) return false; b.sandbags(x, z, rng.range(2.5, 4.5), rng() * 3, 1.0); });
  scatter(b, rng, 9, area, avoid, (x, z) => { if (b.terrain.heightAt(x, z) < 4 || !free(x, z, 8) || b.terrain.slopeAt(x, z) > 0.12) return false; b.platform(x, z, rng() * 6.28, 2.2, 3.2); });   // Hochsitze
  // liegengebliebene Fahrzeuge am Straßenrand
  for (const r of roads) for (let i = 0; i < r.p.length - 1; i++) {
    if (rng() < 0.6) continue;
    const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], t = rng.range(0.25, 0.75), L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    const x = ax + (bx - ax) * t - uz * 3.4, z = az + (bz - az) * t + ux * 3.4;
    if (Math.hypot(x - 120, z - 30) > 90 && b.terrain.heightAt(x, z) > 2) b.car(x, z, Math.atan2(ux, uz) + rng.range(-0.3, 0.3), rng.pick([0x8a2f2f, 0x2f5a8a, 0xdddddd, 0x3a3a3a, 0xc9a23a, 0x5d7a3a]));
  }

  b.beleben({ wasser: 0.2, haus: 0.9, frei: places.map((p) => [p.x, p.z, 5]), gruppen: [['sperre', 14], ['holzschlag', 16], ['karren', 8], ['korb', 12], ['paletten', 14], ['faesser', 12], ['muell', 7, [40, -60, 200, 120]], ['reifen', 9], ['stapler', 4, [-120, 200, 120, 262]], ['verkehr', 6], ['baustelle', 5]] });

  return {
    id: 'insel', name: 'Insel Sturmhaken', size, points: places, cover: b.coverSpots, builder: b, wege: roads.map((q) => (q.t === 0 ? { p: q.p, w: 3.4, art: 'asphalt', breite: 7 } : { p: q.p, w: q.w ?? 3.4 })), viewDist: 170, waterLevel: 0, bruecken: schiff,
    bounds: { minX: -H + 26, maxX: H - 26, minZ: -H + 26, maxZ: H - 26 },
    zoneR: 385, zoneTime: 1.9, big: true,
    conceal: (x, z) => smoothstep(0.02, 0.2, noise.fbm(x / 140 + 11, z / 140 + 3, 3)) * (Math.hypot(x - 120, z - 30) < 96 ? 0.1 : 1),   // 0 = offen, 1 = dichter Wald
    env: { sky: 0x7fb4e6, horizon: 0xd9e8f2, fog: 0xc4d6e4, fogNear: 70, fogFar: 470, sun: 0xfff1da, sunI: 2.5, hemiSky: 0xcfe3ff, hemiGround: 0x625f48, hemiI: 1.15, sunDir: [0.565, 0.698, 0.439], skyImg: 'sunflowers', skyU: 0.6016, mountains: 6, mountainH: 0.4, mountainD: 1.3 },
    wind: { x: rng.range(-5, 5), z: rng.range(-4, 4) },
  };
}
