import * as THREE from 'three';
import { G } from '../../core/context.js';
import { createWorld, MAT } from './common.js';
import { meshShape } from '../physics.js';
import { SURF } from '../surface.js';
import '../schiessmoebel.js';
import { Bahn, Fallplatten, Messtafel, Schilder, bedienen, messwerte, kurz } from '../../game/schiessbahn.js';
import { buildGunLOD } from '../../combat/guns/index.js';
import { WEAPONS } from '../../combat/weapons.js';

// Schießhalle, komplett unter Dach. Schützenlinie bei z = F, geschossen wird nach -z.
//   Halle A (Mitte): 8 Bahnen bis 25 m mit Laufwagen und Trefferanzeige · Halle C (rechts): Tunnel mit 3 Langbahnen bis 300 m ·
//   Halle B (links): Materialproben, Fallplatten, Gasflaschen vor Sandfang · dahinter Schützenraum, hinter Glas Laden und Aufenthalt.
// Das Licht kommt aus einem vorberechneten Lichtraum (world/lichtraum.js, tools/lichtbacken.js).
const F = 140, H = 3.4, HT = 3.0;
const A = [-7.4, 7.4], B = [-19.7, -7.7], C = [7.7, 13.9];           // Hallen: x von … bis
const TA = 28.5, TB = 42, TC = 306, HI = 9, LA = 15;                  // Tiefen: Kugelfang A, B, Tunnel; Rückwand, Laden
const PUTZ = 0xdedcd5, BETON = 0xc2c0b8, SOCKEL = 0x7e878b, SCHAUM = 0x81878a, HOLZ = 0xc9a574, DECKE = 0xc4c6c2, RAHMEN = 0x5a6266;

export function buildRange(seed = 3) {
  G.wind = { x: 0, z: 0 };
  const size = 360, { b, mesh } = createWorld({ size, res: 90, height: () => 0, color: () => 0x7a7a78, seed }); mesh.visible = false; b.breakableWalls = false;
  const S = new Schilder(), lampen = [];
  const m = (art, x, z, yaw = 0, farbe = 0xffffff, o = {}) => b.moebel(art, x, z, yaw, farbe, { y: 0, frei: 1, stoff: MAT.metal, ...o }), haengt = (art, x, y, z, yaw = 0, farbe = 0xffffff, stoff = MAT.sheet) => b.moebel(art, x, z, yaw, farbe, { y, frei: 1, fest: false, stoff });
  /** Quader von … bis */
  const q = (x0, x1, y0, y1, z0, z1, farbe, mat = MAT.concrete, o = {}) => b.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, 0, farbe, mat, { jitter: 0.012, ...o });
  const opt = { collide: false, shadow: false };
  const lampe = (x, y, z, yaw = 0, k = 1) => { haengt('lichtleiste', x, y, z, yaw); lampen.push([x, y - 0.004, z, yaw, k]); };

  // ---------------------------------------------------------------- Boden, Decken
  q(-20, 14.2, -0.25, 0, F - TB - 2, F + LA, 0x9b9a95, MAT.concrete, { shadow: false }); q(C[0], C[1], -0.25, 0, F - TC - 1, F - TB - 2, 0x9b9a95, MAT.concrete, { shadow: false });
  q(-19.7, 13.9, 0, 0.004, F + 0.95, F + HI, 0x83898c, MAT.concrete, { ...opt, surf: SURF.carpet, jitter: 0.004 });             // Schützenraum: Nadelfilz
  q(-19.7, 13.9, 0, 0.006, F + HI + 0.15, F + LA - 0.3, HOLZ, MAT.wood, { ...opt, surf: SURF.laminate, jitter: 0.004 });         // Laden: Holzboden
  q(-20, C[0], H, H + 0.3, F - TB - 2, F + LA, DECKE, MAT.concrete, { shadow: false }); q(C[0], 14.2, H, H + 0.3, F - 0.6, F + LA, DECKE, MAT.concrete, { shadow: false }); q(C[0], 14.2, HT, HT + 0.3, F - TC - 1, F - 0.6, DECKE, MAT.concrete, { shadow: false }); q(C[0], C[1], HT, H, F - 0.75, F - 0.6, PUTZ, MAT.concrete, { shadow: false });
  // Ladendecke: abgehängte Holzlamellen
  for (let x = -19.4; x < 13.8; x += 0.32) q(x, x + 0.07, 2.92, 3.04, F + HI + 0.2, F + LA - 0.3, HOLZ, MAT.wood, { ...opt, surf: SURF.laminate });

  // ---------------------------------------------------------------- Wände
  const wandX = (x0, x1, z0, z1, h = H, farbe = BETON) => q(x0, x1, 0, h, z0, z1, farbe, MAT.concrete);
  wandX(-20, -19.7, F - TB - 2, F + LA, H); wandX(-7.7, -7.4, F - TB, F, H); wandX(7.4, 7.7, F - TB, F, H); wandX(13.9, 14.2, F - TC - 1, F + LA, H); wandX(7.4, 7.7, F - TC - 1, F - TB, HT);
  q(-20, 14.2, 0, H, F + LA - 0.3, F + LA, PUTZ, MAT.brick, { surf: SURF.brick }); q(-20, -7.4, 0, H, F - TB - 2, F - TB, BETON); q(A[0], A[1], 0, H, F - TA - 1, F - TA, BETON); q(C[0], C[1], 0, HT, F - TC - 1, F - TC, BETON);
  /** Schallschutz an einer Längswand (Fläche bei x, Normale s): unten gestrichener Sockel, darüber Platten auf Abstand */
  const schall = (x, s, z0, z1, h, breite = 1.2, holzBis = 0) => {
    const L = z1 - z0, n = max(1, Math.round(L / breite)), w = L / n; q(min(x, x + s * 0.012), max(x, x + s * 0.012), 0, 0.92, z0, z1, SOCKEL, MAT.concrete, { ...opt, surf: SURF.paint }); q(min(x, x + s * 0.03), max(x, x + s * 0.03), 0.92, 0.98, z0, z1, 0x2a2d2f, MAT.metal, { ...opt, surf: SURF.paint });
    const reihen = h > 3.2 ? 3 : 2, rh = (h - 1.0 - 0.06) / reihen; for (let i = 0; i < n; i++) for (let j = 0; j < reihen; j++) { const z = z0 + i * w, holz = z + w > F - holzBis, t = (i + j) % 2 ? 0.05 : 0.066; q(min(x, x + s * t), max(x, x + s * t), 1.0 + j * rh + 0.012, 1.0 + (j + 1) * rh - 0.012, z + 0.012, z + w - 0.012, holz ? [0xb58f5c, 0xbf9a66, 0xad8754][(i * 3 + j) % 3] : (i * 7 + j * 3) % 5 ? SCHAUM : 0x8e9497, MAT.dirt, { shadow: false, surf: holz ? SURF.laminate : SURF.carpet, jitter: 0.02 }); }
  };
  schall(A[0], 1, F - TA, F - 0.1, H, 1.19, 6); schall(A[1], -1, F - TA, F - 0.1, H, 1.19, 6); schall(B[1], -1, F - TB, F - 0.1, H, 1.2, 6); schall(B[0], 1, F - TB, F - 0.1, H, 1.2, 6);
  schall(C[0], 1, F - 50, F - 0.75, HT, 1.23, 6); schall(C[1], -1, F - 50, F - 0.75, HT, 1.23, 6); schall(C[0], 1, F - TC, F - 50, HT, 2.5); schall(C[1], -1, F - TC, F - 50, HT, 2.5);
  schall(-19.7, 1, F, F + HI, H, 1.5, -99); schall(13.9, -1, F, F + HI, H, 1.5, -99);
  // Stirnseiten der Zwischenwände: Kantenschutz
  for (const x of [-7.55, 7.55]) q(x - 0.17, x + 0.17, 0, H, F - 0.02, F + 0.02, 0x2a2d2f, MAT.metal, { surf: SURF.paint });

  // ---------------------------------------------------------------- Halle A: acht Bahnen bis 25 m
  const bahnen = [], zahl = (x, y, z, n) => S.text(x, y, z, 0, 0.34, 0.34, [[String(n), 0.74]], { grund: null, farbe: '#eceae3', px: 400 });
  q(A[0], A[1], H - 0.75, H, F - 0.42, F - 0.3, RAHMEN, MAT.metal, { shadow: false, surf: SURF.paint });                       // Sturz über der Schützenlinie
  const DA = [5, 7, 10, 15, 20, 25];
  for (let i = 0; i < 8; i++) {
    const x = -6.55 + i * 1.6; if (i === 0) m('bahntrenner', x - 0.8, F + 0.05); m('bahntrenner', x + 0.8, F + 0.05); m('schiesstisch', x, F - 0.42); m('trefferanzeige', x - 0.47, F - 0.5, 0.0);
    zahl(x, H - 0.37, F - 0.296, i + 1); for (let k = 0; k < 9; k++) haengt('laufschiene', x, 2.72, F - 1.3 - 1.5 - k * 3);
    bahnen.push(new Bahn(i + 1, x, F, DA, { start: [2, 1, 2, 3, 2, 4, 3, 5][i], art: i % 3 === 1 ? 'mann' : 'ring', monitor: [x - 0.47, 1.3, F - 0.5] }));
    if (i % 2 === 0) haengt('patronenschachtel', x + 0.42, 0.991, F - 0.5, 0.3 - i * 0.1, [0xc8c4b6, 0x5a6b74, 0xb9834a, 0x4e5a48][i / 2], MAT.wood); if (i % 3 !== 1) haengt('kapselgehoerschutz', x + 0.5, 0.991, F - 0.28, 0.8 + i, [0x2f3336, 0x6b4a2a, 0x3c4a3a][i % 3], MAT.wood);
    if (i % 3 === 0) m('hulseneimer', x + 0.55, F + 0.42, i);
  }
  for (const [k, z] of [3.4, 8.4, 13.4, 18.4, 23.4].entries()) { for (let i = 0; i < 8; i++) haengt('prallblende', A[0] + 0.925 + i * 1.85, 2.86, F - z, 0, 0xffffff, MAT.wood); for (let i = 0; i < 4; i++) lampe(-5.55 + i * 3.7, 3.22, F - z - 1.35, PI2, k > 3 ? 1.35 : 1); }
  for (let i = 0; i < 4; i++) lampe(-5.55 + i * 3.7, 3.2, F - 1.55, PI2, 1);
  for (let i = 0; i < 10; i++) haengt('gummilamellen', -6.66 + i * 1.48, 0, F - TA + 0.3 + (i % 2) * 0.02, 0, 0xffffff, MAT.dirt); q(A[0], A[1], 0, H, F - TA, F - TA + 0.27, 0x1b1b1c, MAT.dirt, { shadow: false, surf: SURF.plastic }); q(A[0], A[1], 3.0, H, F - TA + 0.27, F - TA + 0.42, 0x2a2d2f, MAT.metal, { shadow: false, surf: SURF.paint });
  granulat(b, A[0], A[1], F - TA + 0.3, 1.3, 0.42);
  for (const d of [5, 10, 15, 20, 25]) { q(A[0], A[1], 0.0005, 0.003, F - d - 0.03, F - d + 0.03, d === 25 ? 0xb8b6ae : 0x86857f, MAT.concrete, { ...opt, surf: SURF.paint }); for (const [x, y] of [[A[0] + 0.069, PI2], [A[1] - 0.069, -PI2]]) S.text(x, 1.5, F - d, y, 0.7, 0.28, [[d + ' m', 0.62]], { grund: null, farbe: '#d9d7cf', px: 200 }); }

  // ---------------------------------------------------------------- Halle C: Tunnel mit drei Langbahnen
  const DC = [50, 100, 150, 200, 300]; q(C[0], C[1], HT - 0.35, HT, F - 0.6, F - 0.48, RAHMEN, MAT.metal, { shadow: false, surf: SURF.paint });
  for (const [i, x] of [8.75, 10.65, 12.7].entries()) {
    if (i === 0) m('bahntrenner', x - 0.85, F + 0.05); if (i < 2) { m('bahntrenner', x + (i ? 0.9 : 0.95), F + 0.05); m('schiesstisch', x, F - 0.42); m('trefferanzeige', x - 0.47, F - 0.5); } else { haengt('schiessmatte', x, 0, F + 1.0, 0, 0xffffff, null); m('trefferanzeige_tief', x - 0.72, F - 0.12); }
    zahl(x, HT - 0.17, F - 0.476, i + 9); for (let k = 0; k < 101; k++) haengt('laufschiene', x, 2.42, F - 1.3 - 1.5 - k * 3); haengt('kapselgehoerschutz', x + 0.5, i < 2 ? 0.991 : 0, i < 2 ? F - 0.3 : F + 0.4, 1 + i, 0x3c4a3a, MAT.wood);
    bahnen.push(new Bahn(i + 9, x, F, DC, { start: i + 1, art: 'ring', gross: 2, schiene: 2.42, mitte: 1.42, tempo: 42, monitor: i < 2 ? [x - 0.47, 1.3, F - 0.5] : [x - 0.72, 0.42, F - 0.12], kipp: i < 2 ? 0.35 : 0.3 }));
  }
  for (let d = 6; d < TC - 4; d += 10) { for (let i = 0; i < 3; i++) haengt('prallblende', C[0] + 1.03 + i * 2.06, 2.56, F - d, 0, 0xffffff, MAT.wood); for (const x of [9.6, 11.9]) lampe(x, 2.84, F - d - 1.4, PI2, 1.15); }
  for (const x of [9.6, 11.9]) lampe(x, 2.84, F - 2, PI2, 1);
  for (let i = 0; i < 4; i++) haengt('gummilamellen', C[0] + 0.78 + i * 1.55, 0, F - TC + 0.3, 0, 0xffffff, MAT.dirt); q(C[0], C[1], 0, HT, F - TC, F - TC + 0.27, 0x1b1b1c, MAT.dirt, { shadow: false, surf: SURF.plastic }); granulat(b, C[0], C[1], F - TC + 0.3, 1.3, 0.42);
  for (let d = 25; d <= 300; d += 25) { q(C[0], C[1], 0.0005, 0.003, F - d - 0.04, F - d + 0.04, 0x86857f, MAT.concrete, { ...opt, surf: SURF.paint }); for (const [x, y] of [[C[0] + 0.069, PI2], [C[1] - 0.069, -PI2]]) S.text(x, 1.5, F - d, y, 1.0, 0.36, [[d + ' m', 0.7]], { grund: null, farbe: '#d9d7cf', px: 130 }); }

  // ---------------------------------------------------------------- Halle B: Materialproben, Fallplatten, Gas
  q(B[0], B[1], H - 0.75, H, F - 0.42, F - 0.3, RAHMEN, MAT.metal, { shadow: false, surf: SURF.paint }); S.text(-13.7, H - 0.37, F - 0.296, 0, 2.6, 0.34, [['Materialprobe', 0.7]], { grund: null, farbe: '#eceae3', px: 200 }); for (const x of [-17.6, -13.7, -9.8, -5.55, -1.85, 1.85, 5.55]) lampe(x, 3.0, F + 0.35, 0, 1); for (const x of [9.6, 11.9]) lampe(x, 3.0, F + 0.35, 0, 1);
  for (const x of [-18.6, -16.9, -15.2, -11.2, -9.5]) m('schiesstisch', x, F - 0.42); for (const x of [-19.45, -17.75, -16.05, -14.35, -12.05, -10.35, -8.65]) m('bahntrenner', x, F + 0.05);
  const pz = F - 10, PX = [-18.9, -17.5, -16.1, -14.7, -13.3, -11.9];
  const probe = (i, name) => S.text(PX[i], 0.42, pz + 0.23, 0, 0.62, 0.2, [[name, 0.52]], { grund: '#24282b', farbe: '#e9e7df', px: 300 });
  PX.forEach((x) => m('probenstand', x, pz));
  for (let i = 0; i < 4; i++) b.box(PX[0], 0.78 + i * 0.2, pz, 0.8, 0.198, 0.1, 0, [0xb08a58, 0xa67f4e, 0xb8935f, 0xa27a49][i], MAT.wood, { surf: SURF.planks }); probe(0, 'Holz 10 cm');
  b.box(PX[1], 0.78, pz, 0.8, 0.8, 0.012, 0, 0x7c8285, MAT.metal, { surf: SURF.steel, jitter: 0 }); b.box(PX[1], 0.78, pz - 0.06, 0.04, 0.8, 0.1, 0, 0x3a3e40, MAT.metal, {}); probe(1, 'Stahl 12 mm');
  { b.breakableWalls = true; b.wall(PX[2] - 0.42, pz, PX[2] + 0.42, pz, 0.78, 0.8, 0.24, 0x9c5a44, MAT.brick); b.breakableWalls = false; } probe(2, 'Ziegel 24 cm');
  b.box(PX[3], 0.78, pz, 0.8, 0.8, 0.25, 0, 0xb5b1a6, MAT.concrete); probe(3, 'Beton 25 cm');
  for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) b.box(PX[4] + (i - 0.5) * 0.41 + (j % 2) * 0.03, 0.78 + j * 0.17, pz, 0.4, 0.165, 0.32, 0, [0x9a8a62, 0xa2926a, 0x92835c][(i + j) % 3], MAT.dirt, { surf: SURF.cloth }); probe(4, 'Sand 32 cm');
  b.box(PX[5], 0.78, pz, 0.8, 0.8, 0.0016, 0, 0x9ba3a6, MAT.sheet, { surf: SURF.corrugated, jitter: 0 }); b.box(PX[5], 0.78, pz - 0.22, 0.8, 0.8, 0.0016, 0, 0x9ba3a6, MAT.sheet, { surf: SURF.corrugated, jitter: 0 }); probe(5, 'Blech 2 × 1 mm');
  // Zeugenscheiben hinter den Proben zeigen, was durchkommt
  const zeugen = PX.map((x) => new Zeuge(x, pz - 0.6));
  m('fallrahmen', -9.75, F - 15); const platten = new Fallplatten(-9.75, 1.16, F - 15);
  for (const [i, art] of ['propan', 'propan', 'hochflasche', 'propan'].entries()) b.gasflasche(-18.4 + i * 1.5, F - 31 - (i % 2) * 1.2, art); b.barrel(-12.4, F - 31, 0x8a3d3d); b.barrel(-11.6, F - 32.1, 0x8a3d3d); b.gasgestell(-9.4, F - 33.5, 0);
  q(-19.7, -7.7, 0, 0.62, F - 27.4, F - 27.0, BETON, MAT.concrete); for (let x = -19.2; x < -8; x += 1.2) q(x, x + 0.6, 0.2, 0.42, F - 27.0, F - 26.994, 0xcf9d2c, MAT.concrete, { ...opt, surf: SURF.paint });
  sandfang(b, B[0], B[1], F - TB, 6, 2.5);
  for (const z of [1.6, 5, 9, 13, 17.5, 22, 26.5, 31, 35.5]) for (const x of [-17.6, -13.7, -9.8]) lampe(x, 3.2, F - z, PI2, 1);
  for (const z of [6.8, 15.2, 24.2]) for (let i = 0; i < 6; i++) haengt('prallblende', B[0] + 1 + i * 2, 2.86, F - z, 0, 0xffffff, MAT.wood);

  // ---------------------------------------------------------------- Schützenraum
  q(-19.7, 13.9, 0.004, 0.007, F + 1.75, F + 1.83, 0xb23a2a, MAT.concrete, { ...opt, surf: SURF.paint, jitter: 0 });                                          // rote Linie: hinter ihr wird geladen und gewartet
  for (const x of [-16.4, -9.4, -2.4, 4.6, 11.2]) { lampe(x, 3.0, F + 2.4, 0, 1); lampe(x + 3, 3.0, F + 5.2, 0, 1); lampe(x, 3.0, F + 7.7, 0, 0.9); }
  for (let k = 0; k < 11; k++) { const x = -18.1 + k * 3.0; b.moebel('lueftungsrohr', x, F + 6.45, PI2, 0xffffff, { y: 2.98, frei: 1, fest: false, stoff: MAT.sheet }); }
  // Zuluft: Gitter an der Rückwand oben, darunter Glas zum Laden
  const glas = (x0, x1, tueren = []) => { const L = x1 - x0, n = Math.round(L / 1.6), w = L / n, ops = []; for (let i = 0; i < n; i++) { const at = (i + 0.5) * w; if (tueren.some((t) => abs(t - x0 - at) < w / 2)) ops.push({ at, w: w - 0.08, y0: 0.001, y1: 2.35 }); else ops.push({ at, w: w - 0.08, y0: 0.42, y1: 2.35, glass: true }); } b.wall(x0, F + HI + 0.07, x1, F + HI + 0.07, 0, H, 0.14, 0xb08a5c, MAT.wood, ops); };
  glas(-19.7, 13.9, [-12.5, 6.7]); for (let i = 0; i < 24; i++) haengt('zuluftgitter', -18.9 + i * 1.4, 2.86, F + HI, PI, 0xffffff);
  for (const x of [-17.2, -5.6, 1.2, 10.6]) { m('waffenstaender', x, F + HI - 0.24, PI); }
  waffen(b, [[-17.2, F + HI - 0.24], [-5.6, F + HI - 0.24], [1.2, F + HI - 0.24], [10.6, F + HI - 0.24]]);
  for (const [x, z, y] of [[-10.6, F + 5.6, 0], [-1.6, F + 5.6, 0], [3.4, F + 5.6, 0]]) { m('werkbank', x, z, y); m('buerostuhl', x + 0.2, z + 0.95, PI + 0.4, 0x2a2d30, { fest: false, stoff: MAT.wood }); }
  for (let i = 0; i < 5; i++) m('spind', -19.42, F + 3.4 + i * 0.81, PI2, 0x5e686c); for (let i = 0; i < 3; i++) m('spind', 13.62, F + 4.6 + i * 0.81, -PI2, 0x5e686c);
  m('feuerloescher', -7.55, F + 0.32, 0); m('feuerloescher', 7.55, F + 0.32, 0); m('papierkorb', -7.0, F + HI - 0.35, 0, 0x33383b); m('papierkorb', 5.0, F + HI - 0.35, 0, 0x33383b);
  const wand = new Messtafel(-13.2, 2.0, F + 0.02, 0, 1.55); q(-14.35, -12.05, 0, H - 0.75, F - 0.35, F - 0.05, RAHMEN, MAT.metal, { surf: SURF.paint }); q(-14.52, -11.88, 1.53, 2.47, F - 0.05, F + 0.012, 0x141618, MAT.metal, { surf: SURF.plastic });
  const wand2 = new Messtafel(6.62, 2.0, F - 0.26, 0, 1.3); q(5.93, 7.31, 1.58, 2.42, F - 0.33, F - 0.268, 0x141618, MAT.metal, { surf: SURF.plastic });
  S.text(7.55, 1.75, F + 0.024, 0, 0.3, 0.42, [['Gehörschutz', 0.13], ['tragen', 0.13]], { grund: '#2c5f8f', farbe: '#ffffff', px: 420 });
  S.text(-7.55, 1.75, F + 0.024, 0, 0.3, 0.42, [['Hinter der', 0.12], ['roten Linie', 0.12], ['warten', 0.12]], { grund: '#e9e7df', rand: '#b23a2a', px: 420 });
  for (const [x, y] of [[-19.7 + 0.075, PI2], [13.9 - 0.075, -PI2]]) S.text(x, 1.95, F + 1.6, y, 0.95, 1.25, [['Regeln am Stand', 0.085], ['', 0.03], ['Waffe immer in Richtung Scheibe', 0.05], ['Finger erst im Ziel an den Abzug', 0.05], ['Jede Waffe gilt als geladen', 0.05], ['Augen- und Gehörschutz tragen', 0.05], ['Vor die Linie erst bei „Sicherheit“', 0.05], ['', 0.03], ['Notruf 112', 0.07, '#b23a2a']], { links: true, px: 330 });

  // ---------------------------------------------------------------- Laden und Aufenthalt
  const LZ = F + LA - 0.32; for (const x of [-10.2, -7.6, -5.0]) m('waffenwand', x, LZ, PI); m('empfang', -7.6, F + 12.2, 0, 0x3a3f42, { stoff: MAT.wood }); m('buerostuhl', -7.2, F + 13.2, 2.6, 0x2a2d30, { fest: false, stoff: MAT.wood });
  auslage(b, [-10.2, -7.6, -5.0], LZ); m('automat', 13.4, F + 12.9, -PI2, 0x8c2f28); m('wasserspender', 13.6, F + 11.6, -PI2, 0xffffff, { stoff: MAT.sheet }); m('sofa', 9.6, F + 13.9, PI, 0x4a4f52, { stoff: MAT.wood }); m('sofa', 6.6, F + 13.9, PI, 0x4a4f52, { stoff: MAT.wood }); m('teppich', 8.1, F + 12.5, 0, 0x6a6d6f, { fest: false, stoff: null }); m('tisch', 8.1, F + 12.4, 0, 0xffffff, { stoff: MAT.wood }); m('pflanze', 4.6, F + 14.0, 0, 0xffffff, { stoff: MAT.dirt }); m('pflanze', 13.2, F + 14.1, 1, 0xffffff, { stoff: MAT.dirt }); m('pflanze', -2.9, F + 13.9, 2, 0xffffff, { stoff: MAT.dirt });
  for (const [i, x] of [-18.4, -16.9, -15.4].entries()) m('regal', x, LZ - 0.02, PI, [0x3a3f42, 0x3a3f42, 0x3a3f42][i], { stoff: MAT.wood }); for (let i = 0; i < 14; i++) haengt('patronenschachtel', -18.9 + (i % 7) * 0.62, 0.76, F + HI + 1.2 + Math.floor(i / 7) * 0.16, 0.05 * (i % 3), [0xc8c4b6, 0x5a6b74, 0xb9834a, 0x4e5a48, 0x7a3a32][i % 5], MAT.wood); for (const x of [-18.2, -16.4]) m('tisch', x, F + HI + 1.25, 0, 0xffffff, { stoff: MAT.wood });
  m('stahltuer', 0.4, F + LA - 0.34, PI, 0x6d7376); S.text(0.4, 2.42, F + LA - 0.306, PI, 0.66, 0.22, [['Ausgang', 0.6]], { grund: '#2f7a4a', farbe: '#ffffff', px: 300 }); S.text(-7.6, 2.72, F + LA - 0.306, PI, 3.4, 0.36, [['Ausgabe und Munition', 0.62]], { grund: null, farbe: '#eceae3', px: 160 });
  S.text(8.1, 1.95, F + LA - 0.306, PI, 1.9, 0.95, [['Bahnbelegung', 0.13], ['Bahn 1 bis 8   ·   5 bis 25 m', 0.09], ['Bahn 9 bis 11   ·   50 bis 300 m', 0.09], ['Materialprobe und Fallplatten links', 0.09]], { px: 260 });
  for (const x of [-17, -13.4, -9.8, -6.2, -2.6, 1, 4.6, 8.2, 11.8]) { lampe(x, 2.86, F + 10.9, 0, 0.7); lampe(x, 2.86, F + 13.3, 0, 0.7); }

  // ---------------------------------------------------------------- Leuchtflächen, Schilder
  { const g = new THREE.BoxGeometry(1.46, 0.012, 0.11), mat = new THREE.MeshBasicMaterial(), I = new THREE.InstancedMesh(g, mat, lampen.length), M = new THREE.Matrix4(), c = new THREE.Color(); lampen.forEach(([x, y, z, yaw, k], i) => { I.setMatrixAt(i, M.makeRotationY(yaw).setPosition(x, y, z)); I.setColorAt(i, c.setRGB(LICHT * k, LICHT * k * 0.955, LICHT * k * 0.87)); }); I.userData.noAO = true; I.frustumCulled = false; G.scene.add(I); }
  S.fertig();

  let zeit = 0;
  const map = {
    id: 'range', name: 'Schießhalle', innen: { auge: [-1, 1.7, F - 1.6], raster: { min: [-19.6, 0.12, F - 61], max: [13.8, 3.3, F + 14.6], schritt: [0.7, 0.62, 0.7], falte: [F - 50, 10] },
      raeume: [[A[0], A[1], H, F - TA + 0.3, F], [B[0], B[1], H, F - TB, F], [C[0], C[1], HT, F - 90, F - 0.6], [C[0], C[1], H, F - 0.6, F], [-19.7, 13.9, H, F - 0.3, F + LA - 0.3]] }, umland: false, size, points: [], bases: [{ x: 0, z: F + 3, yaw: 0 }, { x: 0, z: F + 3, yaw: 0 }], cover: b.coverSpots, builder: b, viewDist: 320,
    bounds: { minX: -19.6, maxX: 13.8, minZ: F - TC, maxZ: F + LA - 0.4 },
    env: { sky: 0x86b8e6, horizon: 0xe2ecf2, fog: 0x8a8d8f, fogNear: 400, fogFar: 9000, sun: 0xffffff, sunI: 1, sunI2: 1, hemiSky: 0xffffff, hemiGround: 0x777777, hemiI: 1, sunDir: [0.1, 0.985, 0.14], skyImg: 'kloofendal_43d_clear', skyU: 0.5996, exposure: 0.62 },
    wind: G.wind, spawnFixed: { x: -0.15, z: F + 1.5, yaw: 0 }, bahnen, platten, lampen, zeugen,
    /** jeder Schuss des Spielers: Werte auf Bahnanzeige und Messtafeln */
    schuss(s) { const w = messwerte(s); if (!w) return; const bn = s.ziel && s.ziel.bahn?.nr ? s.ziel.bahn : null; if (bn) { bn.mess = kurz(w); bn.male(); } const wo = bn ? 'Bahn ' + bn.nr : s.start.x < -7.7 ? 'Materialprobe' : ''; wand.zeig(w, wo); wand2.zeig(w, wo); },
    tick(dt, P) { zeit += dt; bedienen(bahnen, P); },
  };
  return map;
}
const LICHT = 9, PI = Math.PI, PI2 = Math.PI / 2, { min, max, abs, sin, cos } = Math;

/** Zeugenscheibe hinter einer Probe: weiße Pappe, die nur Löcher zeigt */
class Zeuge extends Bahn { constructor(x, z) { super(0, x, z, [0], { art: 'mann', schiene: 1.9, mitte: 1.28, monitor: [0, -5, 0] }); this.grp.position.y = 1.9; } male() {} feld() { return -1; } }

/** Gummigranulat vor dem Kugelfang: flache, unebene Böschung */
function granulat(b, x0, x1, z, tief, h) { boeschung(b, x0, x1, z, tief, h, 0x232324, SURF.gravel, MAT.dirt); }
/** Sandfang: hoher Sandhang vor der Rückwand */
function sandfang(b, x0, x1, z, tief, h) { boeschung(b, x0, x1, z, tief, h, 0xb39b72, SURF.sand, MAT.sand); }
function boeschung(b, x0, x1, z, tief, h, farbe, surf, mat) {
  const nx = Math.ceil((x1 - x0) / 0.22), nz = Math.max(5, Math.ceil(tief / 0.22)), g = new THREE.PlaneGeometry(1, 1, nx, nz), p = g.attributes.position; g.rotateX(-PI2);
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = p.getZ(i) + 0.5, x = u * (x1 - x0), t = v * tief, n = sin(x * 2.1 + t) * 0.35 + sin(x * 5.3 - t * 3.1) * 0.22 + sin(x * 11.7 + t * 8.3) * 0.12; p.setXYZ(i, x0 + x, max(-0.02, h * (1 - v) ** 1.15 + n * 0.07 * h * sin(PI * min(1, v * 1.1)) - (v > 0.98 ? 0.05 : 0)), z + t); }
  g.computeVertexNormals(); const C2 = b.add(g.toNonIndexed(), farbe, 0.03, true, surf, 0); void C2;
  const n = 6; for (let i = 0; i < n; i++) { const a = i / n * tief, y = h * (1 - (i + 0.5) / n) ** 1.15; b.world.addBox((x0 + x1) / 2, -0.1, z + a + tief / n / 2, x1 - x0, y + 0.1, tief / n, 0, mat, { bullet: false }); }
  b.world.addMesh(meshShape(g), mat, { sight: true });
}
const GEWEHRE = ['sturmgewehr', 'ak', 'dmr', 'schrot', 'bullpup', 'mp', 'sniper', 'kampfgewehr', 'polymergewehr', 'autoflinte', 'modulgewehr', 'leisegewehr', 'pdw', 'amr', 'mg'], PISTOLEN = ['pistole', 'revolver', 'schwerepistole', 'reihenpistole'];
/** Waffe als Ausstellungsstück: nah genau, fern einfach. M = Lage */
function stueck(id, M) { const o = buildGunLOD(WEAPONS[id].mesh || WEAPONS[id].model, null); o.levels[1].distance = 4.5; o.traverse((m) => { if (m.isMesh) m.receiveShadow = true; }); o.applyMatrix4(M); G.scene.add(o); return o; }
const kasten = (id) => { const g = buildGunLOD(WEAPONS[id].mesh || WEAPONS[id].model, null).levels[1].object.geometry; g.computeBoundingBox(); return g.boundingBox; };
/** Gewehre aufrecht in die Ständer, Kolben unten */
function waffen(b, L) { let k = 0; const M = new THREE.Matrix4(); for (const [x, z] of L) for (let i = 0; i < 4; i++) { const id = GEWEHRE[k++ % 11], bb = kasten(id); M.makeRotationX(PI2 - 0.1).setPosition(x - 0.3 + i * 0.2, 0.085 + bb.max.z * 0.995, z - 0.02); stueck(id, M); } }
/** Waffen an der Ladenwand: waagerecht, unten die Pistolen */
function auslage(b, X, z) { const M = new THREE.Matrix4(); let k = 0; for (const x of X) for (let j = 0; j < 4; j++) { const pist = j === 0, n = pist ? 4 : 2; for (let i = 0; i < n; i++) { const id = pist ? PISTOLEN[(k + i) % 4] : GEWEHRE[(k * 2 + i) % GEWEHRE.length], bb = kasten(id); M.makeRotationY(PI2).setPosition(x + (i - (n - 1) / 2) * (pist ? 0.55 : 1.14) + (bb.min.z + bb.max.z) / -2, 1.0 + j * 0.37, z - 0.07); stueck(id, M); } k++; } }
