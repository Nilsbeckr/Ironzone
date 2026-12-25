import * as THREE from 'three';
import { createWorld, scatter, addWater, makeRng, makeNoise, MAT } from './common.js';
import { smoothstep } from '../../core/utils.js';
import { G } from '../../core/context.js';

/** Horrorwald (nur Monster-Modus): dichter, abgestorbener Wald in einer Senke, Sumpfteich, verlassene Hütte mit Lagerfeuer (Startplatz),
 *  alter Friedhof mit schiefen Grabsteinen und Kreuzen hinter rostigem Zaun, Kapellenruine, Waldweg mit ausgebranntem Auto, Hochsitz. */
export function buildHorror(seed = 66) {
  const size = 220, H = size / 2;
  const rng = makeRng(seed), noise = makeNoise(seed);
  const WATER = -0.9;
  const pond = { x: -38, z: 14, r: 17 };
  const road = (z) => 30 + Math.sin(z / 34) * 14;   // Waldweg (x in Abhängigkeit von z)
  const cabin = { x: 5, z: 10, yaw: 0.35 }, fire = { x: 1, z: 1 };   // Lager in der Kartenmitte (Feuer: game/campfire.js)
  const yard = { x: 52, z: -46, w: 34, d: 26, yaw: -0.25 };   // Friedhof
  const chapel = { x: -48, z: -52, yaw: 0.6 };
  const height = (x, z) => {
    let y = 3 + noise.fbm(x / 70 + 5, z / 70 - 9, 4) * 6 + noise.fbm(x / 18, z / 18, 2) * 1.1;
    y = Math.max(y, WATER + 0.8 + 0.3 * smoothstep(WATER + 0.8, WATER - 2, y));   // nur der Teich liegt unter Wasser
    const pd = Math.hypot((x - pond.x) / 1.25, z - pond.z);
    y = y * smoothstep(pond.r * 0.6, pond.r * 1.8, pd) + (WATER - 1.3) * (1 - smoothstep(pond.r * 0.55, pond.r, pd));   // Teich
    const rd = Math.abs(x - road(z)); y -= 0.25 * (1 - smoothstep(1.5, 4, rd));   // Fahrspur leicht eingesunken
    y += smoothstep(H - 26, H - 2, Math.max(Math.abs(x), Math.abs(z))) * 14;   // Rand: Hügel
    return y;
  };
  const villa = { x: 66, z: 34, yaw: -0.5 };   // verlassenes Gutshaus am Waldweg
  const flats = [
    { x: villa.x, z: villa.z, r: 11, h: height(villa.x, villa.z), fall: 9 },
    { x: cabin.x, z: cabin.z, r: 9, h: height(cabin.x, cabin.z), fall: 8 }, { x: fire.x, z: fire.z, r: 4, h: height(cabin.x, cabin.z) - 0.05, fall: 6 },
    { x: yard.x, z: yard.z, r: 18, h: height(yard.x, yard.z), fall: 10 }, { x: chapel.x, z: chapel.z, r: 9, h: height(chapel.x, chapel.z), fall: 8 },
  ];
  const color = (x, z, y, slope) => {
    const n = noise(x * 0.25, z * 0.25) * 0.5 + 0.5, m = noise(x * 0.04 - 3, z * 0.04 + 8) * 0.5 + 0.5;
    if (y < WATER + 0.35) return n > 0.5 ? 0x3b3526 : 0x332e22;                     // Schlamm am Ufer
    if (Math.abs(x - road(z)) < 2.6) return n > 0.5 ? 0x5a4c38 : 0x4f4331;           // Fahrspur
    if (slope > 0.4) return n > 0.5 ? 0x5a564a : 0x4f4c42;
    return m > 0.6 ? (n > 0.5 ? 0x4a4a2c : 0x424226) : m > 0.35 ? (n > 0.5 ? 0x4f4630 : 0x463e2a) : (n > 0.5 ? 0x3e4a28 : 0x384324);   // Laub, welkes Gras, Moos
  };
  const { b } = createWorld({ size, height, color, flats, seed, natur: { seed, regen: 0.9, wege: [{ p: Array.from({ length: 56 }, (_, i) => [road(-110 + i * 4), -110 + i * 4]), w: 3 }], fest: (x, z) => 1 - smoothstep(pond.r * 1.5, pond.r * 2.1, Math.hypot((x - pond.x) / 1.25, z - pond.z)) } });
  addWater(WATER, size, 0x232a22, { gischt: 0 });

  // --- Hütte mit Veranda, Lagerfeuer davor (Startplatz), Holzstapel, Laternen
  b.house(cabin.x, cabin.z, 7.5, 5.5, cabin.yaw, { color: 0x5e4a36, roof: 0x3a3029, mat: MAT.wood, doors: ['front'], h: 2.6 });
  { const f = b.frame(cabin.x, cabin.z, cabin.yaw, b.ground(cabin.x, cabin.z));
    f.box(0, 0, -3.8, 7.5, 0.18, 2.2, 0x4a3a2a, MAT.wood); for (const lx of [-3.5, 3.5]) f.box(lx, 0.18, -4.75, 0.16, 2.3, 0.16, 0x3e2f22, MAT.wood);
    f.box(0, 2.45, -3.9, 7.9, 0.12, 2.6, 0x2f2721, MAT.wood, { collide: false });
    b.requisite('holz', ...f.p(4.5, -0.4), cabin.yaw + Math.PI / 2); b.stammstapel(...f.p(6.6, 0.4), cabin.yaw + Math.PI / 2, 2.6, 0.17, 3, 4); b.stumpf(...f.p(5.6, -3.2), 0.5, 0.3); }
  b.stamm(fire.x - 2.5, fire.z + 1.2, 1.9, 0.24, 1.2); b.stamm(fire.x + 2.2, fire.z + 1.6, 1.7, 0.22, -0.8, { v: 1 });   // Sitzstämme
  b.gastank(cabin.x + 9, cabin.z + 5, 0.4); b.gasflasche(road(-18) + 1.6, -20.5); b.barrel(road(-18) + 2.2, -19.8, 0x8a3d3d);
  // --- Friedhof: rostiger Zaun, schiefe Grabsteine, Kreuze, offene Gräber, Gruft
  const yf = b.frame(yard.x, yard.z, yard.yaw, b.ground(yard.x, yard.z)), Y = (lx, lz) => b.ground(...yf.p(lx, lz));
  { const c = [[-yard.w / 2, -yard.d / 2], [yard.w / 2, -yard.d / 2], [yard.w / 2, yard.d / 2], [-yard.w / 2, yard.d / 2]];
    for (let i = 0; i < 4; i++) { const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4]; if (i === 3) { b.fence(...yf.p(ax, az), ...yf.p(ax, (az + bz) / 2 + 3)); b.fence(...yf.p(ax, (az + bz) / 2 - 3), ...yf.p(bx, bz)); continue; } b.fence(...yf.p(ax, az), ...yf.p(bx, bz), 0x3a2a22); } }
  for (let row = 0; row < 5; row++) for (let col = 0; col < 9; col++) {
    if (rng() < 0.15) continue;
    const lx = -yard.w / 2 + 4 + col * 3.4 + (rng() - 0.5) * 0.6, lz = -yard.d / 2 + 4 + row * 4.4 + (rng() - 0.5) * 0.5, [x, z] = yf.p(lx, lz), y = Y(lx, lz), yaw = yard.yaw + (rng() - 0.5) * 0.35;
    const kind = rng(), stone = rng() < 0.5 ? 0x6d6b64 : 0x5c5a54;
    const tilt = (rng() - 0.5) * 0.35;
    if (kind < 0.55) { const v = rng(); b.grabmal(x, z, yaw, v < 0.4 ? 0 : v < 0.7 ? 1 : v < 0.88 ? 2 : 4, tilt * 0.7, stone); }
    else if (kind < 0.85) b.grabmal(x, z, yaw, 3, tilt);
    else { const [ox, oz] = yf.p(lx, lz + 1.4); b.grab(ox, oz, yaw, true); }   // offenes Grab mit Erdhaufen
    if (rng() < 0.5) { const [mx, mz] = yf.p(lx, lz + 1.1); if (kind < 0.85) b.grab(mx, mz, yaw); }   // Grabhügel
  }
  { const [gx, gz] = yf.p(yard.w / 2 - 6, 0), gy = Y(yard.w / 2 - 6, 0);   // Gruft
    b.house(gx, gz, 4.2, 5, yard.yaw + Math.PI / 2, { color: 0x6a675e, roof: 0x55524a, mat: MAT.stone, doors: ['front'], flat: true, h: 2.8, base: 0x55524a });
    void gy; }
  b.torbogen(...yf.p(-yard.w / 2, 0), yard.yaw + Math.PI / 2, 2.6, 2.9, 0.8, 0x6a675e, MAT.stone);   // Friedhofstor
  b.house(villa.x, villa.z, 13, 9.5, villa.yaw, { color: 0x6f6a5e, roof: 0x34302c, mat: MAT.brick, stock: 2, balkon: true, doors: ['front', 'back', 'left'], ridge: 4.2, raum: ['stube', 'kochen'], raumOben: ['schlafen', 'lager'], gas: false });
  { const f = b.frame(villa.x, villa.z, villa.yaw, 0); for (const [x0, z0, x1, z1] of [[-12, 13, -2.4, 13], [2.4, 13, 12, 13], [-12, 13, -12, -10], [12, 13, 12, -2]]) b.wall(...f.p(x0, z0), ...f.p(x1, z1), b.ground(...f.p(x0, z0)) - 0.4, 1.3, 0.45, 0x6a675e, MAT.stone); b.torbogen(...f.p(0, 13), villa.yaw, 2.8, 3.0, 0.8, 0x6a675e, MAT.stone); b.brunnen(...f.p(7.4, 7.6), 1.05, 0.4); b.tree(...f.p(-8.4, 8.2), 1.3, 'dead'); }
  // --- Kapellenruine: Mauerreste ohne Dach, Glockenturmstumpf, Schutt
  { const cf = b.frame(chapel.x, chapel.z, chapel.yaw, b.ground(chapel.x, chapel.z)), y0 = b.ground(chapel.x, chapel.z) - 0.1, W = 7, D = 12, col = 0x7a7468;
    const seg = (ax, az, bx, bz, h, open) => { const [x0, z0] = cf.p(ax, az), [x1, z1] = cf.p(bx, bz); b.wall(x0, z0, x1, z1, y0, h, 0.55, col, MAT.stone, open); };
    seg(-W / 2, -D / 2, -W / 2, D / 2 - 3, 3.6, [{ at: 2.5, w: 1.1, y0: 1.2, y1: 2.8 }, { at: 6, w: 1.1, y0: 1.2, y1: 2.8 }]);
    seg(W / 2, -D / 2 + 2, W / 2, D / 2, 2.4, [{ at: 4, w: 1.1, y0: 1.2, y1: 2.4 }]);
    seg(-W / 2, D / 2, -0.9, D / 2, 4.2, []); seg(0.9, D / 2, W / 2, D / 2, 1.6, []);
    seg(-W / 2, -D / 2, W / 2 - 3.5, -D / 2, 5.2, [{ at: 1.7, w: 1.6, y0: 2, y1: 4.3 }]);
    cf.box(-W / 2 + 1.4, -0.1, -D / 2 - 1.4, 2.8, 6.5, 2.8, col, MAT.stone);   // Turmstumpf
    for (let k = 0; k < 14; k++) { const [x, z] = cf.p((rng() - 0.5) * W * 1.3, (rng() - 0.5) * D * 1.2); b.rock(x, z, rng.range(0.3, 0.8), 0x6e695e); }
    const [ax, az] = cf.p(0, -D / 2 + 1.5); b.box(ax, y0, az, 2.2, 1.0, 0.9, chapel.yaw, 0x8a8478, MAT.stone);   // Altarstein
  }
  // --- Waldweg mit ausgebranntem Auto und umgestürztem Baum quer über dem Weg
  b.car(road(-18) - 0.8, -18, 0.25, 0x262220);
  { const z = 22, x = road(z); b.stamm(x, z, 9, 0.42, 0.2); }
  for (const z of [-80, -40, 0, 40, 80]) { const x = road(z) + 3.2; b.stumpf(x, z, 1.4, 0.075); }   // alte Wegpfosten
  // --- Hochsitz am Teich
  b.platform(pond.x + 22, pond.z - 10, 0.8, 3.2, 2.6, 0x4a3b2c);
  // --- Teich: abgestorbenes Schilf, Baumstümpfe im Wasser
  scatter(b, rng, 90, [pond.x - pond.r * 1.4, pond.z - pond.r * 1.2, pond.x + pond.r * 1.4, pond.z + pond.r * 1.2], [], (x, z) => {
    const g = b.ground(x, z); if (g > WATER + 0.25 || g < WATER - 0.6) return false;
    b.cyl(x, g, z, 0.012, rng.range(0.9, 1.7), 0x6a6040, 3, MAT.foliage, { collide: false, rTop: 0.004 });
  });
  for (let k = 0; k < 6; k++) { const a = rng() * 6.28, r = rng.range(3, pond.r * 0.7), x = pond.x + Math.cos(a) * r * 1.25, z = pond.z + Math.sin(a) * r; b.stumpf(x, z, Math.round(rng.range(1, 2.4) * 4) / 4, Math.round(rng.range(0.2, 0.35) * 20) / 20); }

  // --- Wald: überwiegend abgestorben, dazwischen dunkle Fichten; Unterholz, Felsen, umgestürzte Stämme
  const avoid = [[villa.x, villa.z, 17], [cabin.x, cabin.z, 9], [fire.x, fire.z, 6], [yard.x, yard.z, 22], [chapel.x, chapel.z, 11], [pond.x, pond.z, pond.r * 1.1]];
  scatter(b, rng, 1100, [-H + 4, -H + 4, H - 4, H - 4], avoid, (x, z) => {
    if (Math.abs(x - road(z)) < 4 || b.ground(x, z) < WATER + 0.3) return false;
    const n = noise(x * 0.03 + 4, z * 0.03 - 2);
    if (n < -0.35 && rng() < 0.6) return false;   // kleine Lichtungen
    const dead = rng() < 0.68;
    b.tree(x, z, dead ? rng.range(0.85, 1.35) : rng.range(0.9, 1.45), dead ? 'dead' : 'pine');
  });
  scatter(b, rng, 420, [-H + 4, -H + 4, H - 4, H - 4], avoid, (x, z) => { if (Math.abs(x - road(z)) < 3 || b.ground(x, z) < WATER + 0.3) return false; b.bush(x, z, rng.range(0.6, 1.3), rng() < 0.5 ? 0x3a4a26 : 0x4a4428); });
  scatter(b, rng, 80, [-H + 4, -H + 4, H - 4, H - 4], avoid, (x, z) => { if (Math.abs(x - road(z)) < 3) return false; b.rock(x, z, rng.range(0.5, 1.8), 0x5a574e); });
  scatter(b, rng, 50, [-H + 10, -H + 10, H - 10, H - 10], avoid, (x, z) => {
    if (Math.abs(x - road(z)) < 5 || b.ground(x, z) < WATER + 0.4) return false;
    const yaw = rng() * 3, ex = Math.cos(yaw) * 2.6, ez = -Math.sin(yaw) * 2.6, h0 = b.ground(x - ex, z - ez), h1 = b.ground(x + ex, z + ez), y = (h0 + h1) / 2;
    void y; b.stamm(x, z, 6, 0.36, yaw, { v: Math.floor(Math.abs(x)) % 3 });
    b.coverSpots.push({ x, z, r: 0.4, h: 0.8, wall: true, yaw });
  });

  // Feuer und Laterne: echtes, flackerndes Licht (die einzigen Lichtquellen außer Mond und Waffenlampe)
  const lights = [];
  const setupMode = () => {
    const S = G.scene;
    const [lx, lz] = b.frame(cabin.x, cabin.z, cabin.yaw, 0).p(-3.4, -4.7), ly = b.ground(cabin.x, cabin.z) + 2.1;
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), new THREE.MeshBasicMaterial({ color: 0xffd28a })); lamp.position.set(lx, ly, lz); S.add(lamp);
    const L2 = new THREE.PointLight(0xffc070, 6, 12, 2); L2.position.set(lx, ly - 0.05, lz); S.add(L2);
    lights.push({ L: L2, base: 6, k: 0 });
  };
  const tick = (dt) => {
    const t = G.time;
    for (const o of lights) {
      const f = o.flame ? 0.78 + 0.12 * Math.sin(t * 9.3) + 0.08 * Math.sin(t * 23.1 + 1) + 0.06 * Math.sin(t * 3.7) : (Math.sin(t * 0.7) > 0.97 ? 0.3 : 1);
      o.L.intensity = o.base * f; if (o.flame) { o.flame.scale.set(1 + 0.1 * Math.sin(t * 11), 0.85 + 0.25 * f, 1 + 0.1 * Math.cos(t * 13)); }
    }
  };

  b.beleben({ frei: [[0, 0, 14], [-90, 90, 13], [90, -90, 13]], gruppen: [['holzschlag', 9], ['karren', 3], ['faesser', 2], ['reifen', 2]] });
  return {
    id: 'horror', name: 'Horrorwald', size, points: [], bases: [{ x: -90, z: 90, yaw: 0 }, { x: 90, z: -90, yaw: 0 }], cover: b.coverSpots, builder: b, wege: [{ p: Array.from({ length: 23 }, (_, i) => [road(-104 + i * 9.5), -104 + i * 9.5]), w: 2.4 }], viewDist: 90, waterLevel: WATER,
    bounds: { minX: -H + 4, maxX: H - 4, minZ: -H + 4, maxZ: H - 4 },
    monsterStart: { x: fire.x + 1.6, z: fire.z - 2.2, yaw: Math.PI * 0.95 }, camp: { x: fire.x, z: fire.z },
    setupMode, tick,
    env: { sky: 0x2a3340, horizon: 0x3a4450, fog: 0x55606a, fogNear: 20, fogFar: 140, sun: 0xbfd0ff, sunI: 0.6, hemiSky: 0x3a4658, hemiGround: 0x1a1d14, hemiI: 0.4, sunDir: [0.42, 0.55, -0.72], snow: 0.2 },
    wind: { x: rng.range(-1.5, 1.5), z: rng.range(-1.5, 1.5) },
  };
}
