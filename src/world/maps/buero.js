import * as THREE from 'three';
import { G } from '../../core/context.js';
import { createWorld, makeRng, MAT } from './common.js';
import { SURF } from '../surface.js';
import { stadt } from '../stadt.js';
import { Schilder } from '../../game/schiessbahn.js';

// Bürohochhaus: oberste Etage (Fußboden etwa 44 m über der Straße).
// Grundriss nach dem Muster echter Büroetagen: zwei Aufzugslobbys an den Stirnseiten (Basen), zwei Flure längs durch das Haus,
// an der Fassade Großraumbüros mit Arbeitsinseln, in der Mitte Nebenräume (Server, Archiv, Küche, Kopierraum, Toiletten, Chefbüros)
// und ein zweigeschossiges Atrium mit Glasdach. Nach Süden eine Dachterrasse. Draußen liegt die Stadt (world/stadt.js).
// Wege: drei Längsachsen (Nordbüros, Flure, Südbüros), Querverbindungen durch Atrium, Küche und Lounge – kein Bereich ist eine Sackgasse.

const H = 3.0;                    // lichte Raumhöhe bis zur abgehängten Decke
const WEISS = 0xe9e7e2, ALU = 0xb4b8bb, BETON = 0xc9c6be;
const FX = 42, FZ = 27, TER = [-13.7, 13.7, 27, 33.7];   // Fassade bei |x| = 42, |z| = 27; Terrasse

export function buildBuero(seed = 11) {
  const rng = makeRng(seed);
  const size = 92, innen = (x, z) => (Math.abs(x) <= 42.6 && Math.abs(z) <= 27.6) || (Math.abs(x) <= 14.6 && z >= 27 && z <= 34.6);
  const height = (x, z) => (innen(x, z) ? 0 : -44);
  const color = (x, z) => (innen(x, z) ? 0x8a8780 : 0x3a3c3e);
  const { b, mesh } = createWorld({ size, res: 92, height, color, seed });
  b.wandSurf = SURF.anstrich; b.frameColor = 0xc9cccb;   // glatt gestrichene Wände statt Dorfputz
  mesh.visible = false;   // Fußböden sind eigene Flächen

  // ---------------------------------------------------------------- Bauteile
  const STIL = { tuer: 0xd9d4c8, fasche: 0, lampe: false };
  /** Wand von (x0,z0) nach (x1,z1); Öffnungen {at, w, y0, y1, glass} (at = Abstand vom Anfang) */
  const wand = (x0, z0, x1, z1, ops = [], o = {}) => {
    const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0), f = b.frame(x0, z0, yaw, 0), h = o.h ?? H + 0.03;
    b._wallLocal(f, 0, 0, L, h, o.t ?? 0.14, o.farbe ?? WEISS, o.mat ?? MAT.brick, ops, 'z', o.frei ? undefined : Math.PI / 2, o.stil ?? STIL);
    for (const q of ops) if (q.y0 < 0.01 && q.y1 > 2) { const [dx, dz] = f.p(0, q.at), nx = Math.cos(yaw), nz = -Math.sin(yaw); for (const s of [1, -1]) b.doorways.push({ x: dx, z: dz, nx: nx * s, nz: nz * s, hw: q.w / 2, y: 0, h: q.y1 }); }
    if (h >= 0.9 && L > 1.5) b.coverSpots.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: L / 2, h, wall: true, yaw });
  };
  const tuer = (at) => ({ at, w: 1.15, y0: 0, y1: 2.15 });
  const breit = (at, w = 2.4) => ({ at, w, y0: 0.001, y1: 2.6 });
  /** Glaswand (Aluprofile, Scheiben zerspringen); tueren = Abstände der Türöffnungen */
  const glaswand = (x0, z0, x1, z1, tueren = []) => {
    const L = Math.hypot(x1 - x0, z1 - z0), ops = tueren.map((a) => ({ at: a, w: 1.2, y0: 0.001, y1: 2.3 })), n = Math.max(1, Math.round(L / 1.5)), sw = L / n;
    for (let i = 0; i < n; i++) { const at = (i + 0.5) * sw; if (ops.some((q) => q.y1 === 2.3 && Math.abs(q.at - at) < q.w / 2 + sw / 2 - 0.03)) continue; ops.push({ at, w: sw - 0.06, y0: 0.1, y1: 2.7, glass: true }); }
    const T = ops.filter((q) => q.y1 === 2.3); for (const q of T) for (let i = 0; i < n; i++) { const at = (i + 0.5) * sw; if (Math.abs(q.at - at) < q.w / 2 + sw / 2 - 0.03) { const lo = Math.max(i * sw + 0.03, 0.03), hi = Math.min((i + 1) * sw - 0.03, L - 0.03), parts = [[lo, q.at - q.w / 2 - 0.03], [q.at + q.w / 2 + 0.03, hi]]; for (const [a, e] of parts) if (e - a > 0.25) ops.push({ at: (a + e) / 2, w: e - a, y0: 0.1, y1: 2.7, glass: true }); } }
    const alt = b.breakableWalls; b.breakableWalls = false; wand(x0, z0, x1, z1, ops, { mat: MAT.metal, farbe: ALU, frei: true, t: 0.08 }); b.breakableWalls = alt;
  };
  /** Außenwand mit Fensterband (Brüstung 0,85 m), Türen = Abstände der Terrassentüren */
  const fassade = (x0, z0, x1, z1, tueren = []) => {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 1.8), sw = L / n, ops = tueren.map((a) => ({ at: a, w: 2.2, y0: 0.001, y1: 2.6 }));
    for (let i = 0; i < n; i++) { const at = (i + 0.5) * sw; if (at < 0.6 || at > L - 0.6 || ops.some((q) => Math.abs(q.at - at) < q.w / 2 + sw / 2 - 0.1)) continue; ops.push({ at, w: sw - 0.3, y0: 0.85, y1: 2.75, glass: true }); }
    const alt = b.breakableWalls; b.breakableWalls = false; wand(x0, z0, x1, z1, ops, { mat: MAT.concrete, farbe: 0xd4d1c9, frei: true, t: 0.3 }); b.breakableWalls = alt;
    const yaw = Math.atan2(x1 - x0, z1 - z0), f = b.frame(x0, z0, yaw, 0), nIn = Math.sign((x0 + x1) * Math.cos(yaw) - (z0 + z1) * Math.sin(yaw)) || 1;
    for (const q of ops) if (q.glass) { f.box(-nIn * 0.2, 0.82, q.at, 0.16, 0.035, q.w + 0.06, 0xdedbd2, MAT.wood, { collide: false, surf: SURF.paint }); f.box(-nIn * 0.18, 0.06, q.at, 0.08, 0.55, q.w - 0.2, 0xe6e6e2, MAT.metal, { collide: false, surf: SURF.paint }); }   // Fensterbank, Heizkörper
  };
  const boden = (x0, z0, x1, z1, farbe, surf) => b.box((x0 + x1) / 2, -0.035, (z0 + z1) / 2, x1 - x0, 0.035, z1 - z0, 0, farbe, MAT.concrete, { collide: false, shadow: false, surf, jitter: 0.01 });
  const leisten = [];
  /** Deckenfeld mit Rohdecke darüber */
  const decke = (x0, z0, x1, z1) => {
    b.box((x0 + x1) / 2, H, (z0 + z1) / 2, x1 - x0, 0.04, z1 - z0, 0, 0xe2e2de, MAT.wood, { collide: false, shadow: false, surf: SURF.ceiling, jitter: 0.008 });
    b.box((x0 + x1) / 2, H + 0.003, (z0 + z1) / 2, x1 - x0, 0.457, z1 - z0, 0, 0x8a8880, MAT.concrete, { jitter: 0 });
    b.box((x0 + x1) / 2, H + 0.2, (z0 + z1) / 2, x1 - x0 - 0.02, 0.1, z1 - z0 - 0.02, 0, 0x8a8880, MAT.concrete, { collide: false, jitter: 0 });   // wirft den Schatten höher: sonst sickert Sonne an der Oberkante der Wände durch
    leisten.push([x0, z0, x1, z1]);
  };
  const m = (art, x, z, yaw = 0, farbe = 0xffffff, o = {}) => b.moebel(art, x, z, yaw, farbe, o);
  const wandbild = (art, x, z, yaw, y, farbe = 0xffffff) => b.moebel(art, x, z, yaw, farbe, { y, fest: false, stoff: null, frei: 1 });

  // ---------------------------------------------------------------- Rohbau: Fassade, Decken, Böden
  fassade(-FX, -FZ, FX, -FZ);                                  // Nord
  fassade(FX, FZ, -FX, FZ, [FX + 4.5, FX - 4.5]);              // Süd mit zwei Türen zur Terrasse (bei x = ∓4,5)
  fassade(-FX, FZ, -FX, -FZ); fassade(FX, -FZ, FX, FZ);
  decke(-FX, -FZ, FX, -9); decke(-FX, 9, FX, FZ); decke(-FX, -9, -9, 9); decke(9, -9, FX, 9);
  // Atrium: zweigeschossig, Glasdach auf 7 m
  { const AH = 7.2;
    for (const [x0, z0, x1, z1] of [[-9, -9, 9, -9], [9, 9, -9, 9], [-9, 9, -9, -9], [9, -9, 9, 9]]) {
      const yaw = Math.atan2(x1 - x0, z1 - z0), L = Math.hypot(x1 - x0, z1 - z0), f = b.frame(x0, z0, yaw, 0);
      f.box(0, H + 0.04, L / 2, 0.42, AH - H - 0.04, L + 0.42, 0xdedbd3, MAT.concrete, { surf: SURF.anstrich, jitter: 0 });
      for (let i = 0; i < 5; i++) { const at = (i + 0.5) * L / 5; f.box(0.22, H + 1.1, at, 0.02, 1.9, L / 5 - 0.5, 0x1c2328, MAT.glass, { collide: false, surf: SURF.steel }); }   // Bürofenster der Galerie darüber
      f.box(0.22, H + 0.5, L / 2, 0.06, 0.08, L, ALU, MAT.metal, { collide: false, surf: SURF.steel });
    }
    // Stahlträger und Glas
    for (let i = -2; i <= 2; i++) { b.box(i * 4.2, AH - 0.35, 0, 0.18, 0.35, 18.4, 0, 0x3c4246, MAT.metal, { collide: false, surf: SURF.steel }); b.box(0, AH - 0.25, i * 4.2, 18.4, 0.22, 0.14, 0, 0x3c4246, MAT.metal, { collide: false, surf: SURF.steel }); }
    const glas = new THREE.Mesh(new THREE.PlaneGeometry(18.4, 18.4), new THREE.MeshStandardMaterial({ color: 0xbfd2d8, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false }));
    glas.rotation.x = -Math.PI / 2; glas.position.y = AH - 0.02; glas.userData.noAO = true; G.scene.add(glas);
  }
  // Böden: Teppich in Büros, geschliffener Estrich in Fluren und Lobbys, Fliesen in Küche und Toiletten
  const TEP = 0x7c868e, TEP2 = 0x8f8375, FLUR = 0xb9b6ae, STEIN = 0xcfcac0;
  /** Plattenfugen */
  const fugen = (x0, z0, x1, z1, d) => { const nx = Math.round((x1 - x0) / d), nz = Math.round((z1 - z0) / d), F = (x, z, sx, sz) => b.box(x, 0, z, sx, 0.0085, sz, 0, 0x8b867c, MAT.concrete, { collide: false, shadow: false, surf: SURF.concrete, jitter: 0 }); for (let i = 1; i < nx; i++) F(x0 + i * (x1 - x0) / nx, (z0 + z1) / 2, 0.007, z1 - z0); for (let i = 1; i < nz; i++) F((x0 + x1) / 2, z0 + i * (z1 - z0) / nz, x1 - x0, 0.007); };
  boden(-FX, -FZ, FX, FZ, FLUR, SURF.concrete);
  for (const [x0, z0, x1, z1, f] of [[-32, -FZ, -8, -12, TEP], [8, -FZ, 32, -12, TEP], [-8, -FZ, 8, -12, TEP2], [-32, 12, -10, FZ, TEP], [10, 12, 21, FZ, TEP2], [21, 12, 32, FZ, TEP], [20, -9, 32, 9, TEP2], [-42, -27, -32, -12, TEP2], [32, -27, 42, -12, TEP2], [-42, 12, -32, 27, TEP], [32, 12, 42, 27, TEP]])
    b.box((x0 + x1) / 2, -0.013, (z0 + z1) / 2, x1 - x0, 0.02, z1 - z0, 0, f, MAT.concrete, { collide: false, shadow: false, surf: SURF.carpet, jitter: 0.02 });
  for (const [x0, z0, x1, z1] of [[-20, -9, -9, 9], [9, 0, 20, 9]]) { b.box((x0 + x1) / 2, -0.013, (z0 + z1) / 2, x1 - x0, 0.02, z1 - z0, 0, 0xcfcac0, MAT.concrete, { collide: false, shadow: false, surf: SURF.paint, jitter: 0 }); fugen(x0, z0, x1, z1, 0.55); }
  b.box(0, -0.013, 0, 18, 0.02, 18, 0, STEIN, MAT.concrete, { collide: false, shadow: false, surf: SURF.concrete, jitter: 0 }); fugen(-9, -9, 9, 9, 1.2);
  b.box(-26, -0.013, -4.5, 12, 0.02, 9, 0, 0xb4b8ba, MAT.metal, { collide: false, shadow: false, surf: SURF.laminate, jitter: 0 });   // Doppelboden im Serverraum

  // ---------------------------------------------------------------- Innenwände (an = Abstand vom Anfang der Wand, bei Längswänden also x − x0)
  const quer = (z, x0, x1, tueren = [], weit = []) => wand(x0, z, x1, z, [...tueren.map((x) => tuer(x - x0)), ...weit.map((x) => breit(x - x0))]);
  const laengs = (x, z0, z1, tueren = [], weit = []) => wand(x, z0, x, z1, [...tueren.map((z) => tuer(z - z0)), ...weit.map((z) => breit(z - z0))]);
  // Nordstreifen
  quer(-12, -FX, -32, [-36.5]); quer(-12, -32, -8, [], [-28, -13]); glaswand(-8, -12, 8, -12, [3.5, 12.5]); quer(-12, 8, 32, [], [13, 28]); quer(-12, 32, FX, [36.5]);
  laengs(-32, -FZ, -12, [-19.5]); glaswand(-8, -FZ, -8, -12, [12.5]); glaswand(8, -FZ, 8, -12, [12.5]); laengs(32, -FZ, -12, [-19.5]);
  // Mitte
  laengs(-32, -9, 9); laengs(32, -9, 9); quer(-9, -32, -20, [-22.5]); quer(9, -32, -20, [-22.5]); quer(0, -32, -20, [-30.5]); laengs(-20, -9, 9);
  quer(-9, -20, -9, [], [-15]); quer(9, -20, -9, [], [-15]); glaswand(-9, -9, -9, -2); glaswand(-9, 2, -9, 9); glaswand(-9, -9, -2, -9); glaswand(2, -9, 9, -9); glaswand(-9, 9, -2, 9); glaswand(2, 9, 9, 9);
  laengs(9, -9, 9, [-4.5]); quer(-9, 9, 20, [], [14]); quer(0, 9, 20); quer(9, 9, 20, [14.5]); laengs(20, -9, 9);
  glaswand(20, -9, 32, -9, [6.5]); glaswand(20, 9, 32, 9, [6.5]); quer(0, 20, 32, [30.5]);
  // Südstreifen
  quer(12, -FX, -32, [-36.5]); quer(12, -32, -10, [], [-27, -14]); glaswand(-10, 12, -3, 12); glaswand(3, 12, 10, 12); quer(12, 10, 21, [12.5, 19.5]); quer(12, 21, 32, [], [27]); quer(12, 32, FX, [36.5]);
  laengs(-32, 12, FZ, [19.5]); laengs(-10, 12, FZ, [], [20]); laengs(10, 12, FZ, [19.5]); laengs(21, 12, FZ, [19.5]); laengs(32, 12, FZ, [19.5]);

  // ---------------------------------------------------------------- Einrichtung
  const PI = Math.PI, PI2 = PI / 2, los = { fest: false }, dreht = () => (rng() - 0.5) * 1.1, STUHL = [0x23272a, 0x2b3a44, 0x3a3f42];
  /** Arbeitsinsel: n Plätze je Seite, Rücken an Rücken an einer Trennwand */
  const insel = (cx, cz, n, tuch = 0x6d7f86) => { for (let i = 0; i < n; i++) { const x = cx + (i - (n - 1) / 2) * 1.62; m('trennwand', x, cz, 0, tuch, { stoff: MAT.wood });
    for (const s of [1, -1]) { const y = s > 0 ? 0 : PI; m('schreibtisch', x, cz + s * 0.41, y, 0xffffff, { stoff: MAT.wood }); m('arbeitsplatz', x, cz + s * 0.41, y, 0xffffff, los); m('buerostuhl', x + (rng() - 0.5) * 0.4, cz + s * (1.08 + rng() * 0.25), y + PI + dreht(), STUHL[(i + n) % 3], { ...los, stoff: MAT.wood }); if (rng() < 0.4) m('papierkorb', x + 0.66, cz + s * 0.62, 0, 0x2e3234, los); } } };
  const pflanze = (...L) => { for (const [x, z] of L) m('pflanze', x, z, rng() * 6, 0xffffff, { stoff: MAT.dirt }); };
  const schraenke = (art, x0, z0, dx, dz, n, yaw, farbe) => { for (let i = 0; i < n; i++) m(art, x0 + dx * i, z0 + dz * i, yaw, farbe ?? 0xffffff, { stoff: MAT.sheet }); };
  // Großraumbüros
  for (const [cx, cz] of [[-27, -23.5], [-20, -23.5], [-13, -23.5], [-26.5, -17], [-19.5, -17]]) insel(cx, cz, 3); for (const [cx, cz] of [[13, -23.5], [20, -23.5], [27, -23.5], [20, -17], [27, -17]]) insel(cx, cz, 3, 0x8a7f6d);
  for (const [cx, cz] of [[-27.4, 23], [-20.2, 23], [-20.2, 16.8], [-27.4, 16.8]]) insel(cx, cz, 3, 0x7a8478); insel(24.6, 23, 2, 0x7d7486); insel(29.4, 17.6, 1, 0x7d7486); insel(24.6, 17, 2, 0x7d7486);
  schraenke('aktenschrank', -24.6, -12.4, 0.48, 0, 8, PI, 0xb9bcbc); schraenke('aktenschrank', 17.2, -12.4, 0.48, 0, 9, PI, 0xb9bcbc); schraenke('ordnerregal', -22.6, 12.32, 1.04, 0, 6, 0, 0xffffff); schraenke('aktenschrank', 22.2, 12.4, 0.48, 0, 5, 0, 0xb9bcbc);
  m('kopierer', -9.4, -15.8, -PI2, 0xffffff, { stoff: MAT.sheet }); m('kopierer', 9.4, -15.8, PI2, 0xffffff, { stoff: MAT.sheet }); m('kopierer', -11.1, 25.6, PI, 0xffffff, { stoff: MAT.sheet });
  pflanze([-31.3, -26.2], [-8.8, -26.2], [-31.3, -12.8], [8.8, -26.2], [31.3, -26.2], [31.3, -12.8], [-31.2, 26.2], [-10.8, 13], [21.8, 26.2], [31.2, 26.2]);
  // Konferenzraum Nord, zwei lange Tische; Schulungsraum
  for (const x of [-3.4, 0.2, 3.8]) { m('besprechungstisch', x - 0.2, -20.4, 0, 0xffffff, { stoff: MAT.wood }); for (const s of [1, -1]) for (const d of [-1.1, 0, 1.1]) m('buerostuhl', x - 0.2 + d, -20.4 + s * (1.15 + rng() * 0.2), (s > 0 ? PI : 0) + dreht() * 0.5, 0x1f2326, { ...los, stoff: MAT.wood }); }
  wandbild('tafel', 0, -12.12, PI, 0); pflanze([-7.2, -26.2], [7.2, -26.2]);
  for (const [x, z] of [[13.6, 17], [13.6, 20], [13.6, 23], [17.4, 17], [17.4, 20], [17.4, 23]]) { m('schreibtisch', x, z, 0, 0xffffff, { stoff: MAT.wood }); for (const d of [-0.4, 0.4]) m('schalenstuhl', x + d, z + 0.78, PI + dreht() * 0.4, 0x3c4a50, { ...los, stoff: MAT.wood }); }
  wandbild('tafel', 15.5, 12.1, 0, 0); wandbild('tafel', 10.1, 15.4, PI2, 0); pflanze([20.2, 26.2]);
  // Lobbys mit Aufzügen
  for (const s of [-1, 1]) { const y = s < 0 ? PI2 : -PI2, X = (d) => s * (32 + d);
    for (const z of [-6.2, -2.1, 2.1, 6.2]) { b.box(X(0.1), 0, z, 0.06, 2.28, 1.72, 0, 0x8f9598, MAT.metal, { collide: false, surf: SURF.steel }); for (const k of [-1, 1]) b.box(X(0.125), 0.02, z + k * 0.36, 0.05, 2.16, 0.7, 0, 0xc3c8ca, MAT.metal, { collide: false, surf: SURF.steel, jitter: 0.01 }); b.box(X(0.1), 0.95, z + 1.12, 0.03, 0.24, 0.1, 0, 0x2a2d2f, MAT.metal, { collide: false, surf: SURF.plastic }); }
    m('empfang', X(7.4), 0, y + PI, 0x6b5a48, { stoff: MAT.wood }); m('buerostuhl', X(8.6), 0.4, y + PI + 0.3, 0x1f2326, { ...los, stoff: MAT.wood });
    for (const z of [-10.4, 10.4]) { m('sofa', X(7.6), z, z < 0 ? 0 : PI, 0x4b555b, { stoff: MAT.wood }); m('couchtisch', X(7.6), z * 0.84, 0, 0xcbb797, { stoff: MAT.wood }); } pflanze([X(9.2), -11.2], [X(9.2), 11.2], [X(0.7), -8.3], [X(0.7), 8.3], [X(9.2), 3.4]); m('wasserspender', X(9.5), -4.4, y + PI, 0xffffff, { stoff: MAT.sheet }); m('feuerloescher', X(0.16), -4.2, y, 0xffffff, los); m('feuerloescher', X(0.16), 4.2, y, 0xffffff, los);
  }
  m('schreibtisch', -20.52, -3.6, -PI2, 0xffffff, { stoff: MAT.wood }); m('buerostuhl', -21.5, -3.9, PI2 + 0.5, 0x1f2326, { ...los, stoff: MAT.wood });
  // Mitte: Server, Archiv, Küche, Kopierraum, Toiletten, zwei Chefbüros
  for (const z of [-6.9, -4.3, -1.9]) schraenke('server', -29.6, z, 0.62, 0, 10, PI, 0x1d2022); for (const z of [2.1, 4.6, 7.0]) schraenke('ordnerregal', -29.4, z, 1.04, 0, 6, z < 5 ? 0 : PI, 0xffffff); for (const [x, z] of [[-31.2, 7.9], [-31.1, 6.7], [-21, 1.2]]) m('karton', x, z, rng(), 0xffffff, { stoff: MAT.wood });
  for (const x of [-18.9, -17, -12, -10.1]) m('kueche', x, -8.55, 0, 0xe6e3da, { stoff: MAT.wood }); m('automat', -19.5, 5.6, PI2, 0x8c5a28, { stoff: MAT.sheet }); m('automat', -19.5, 4.4, PI2, 0x3a4a52, { stoff: MAT.sheet }); m('wasserspender', -19.6, 3.3, PI2, 0xffffff, { stoff: MAT.sheet });
  for (const [x, z] of [[-16.8, -3.4], [-12.4, -3.6], [-16.8, 3.2], [-12.4, 3.4]]) { m('bistrotisch', x, z, 0, 0xe6e2d8, { stoff: MAT.wood }); for (const s of [1, -1]) for (const d of [-0.36, 0.36]) m('schalenstuhl', x + d * 1.3, z + s * 0.66, (s > 0 ? PI : 0) + d * s * 1.4 + dreht() * 0.4, d > 0 ? 0xd8d4c8 : 0x4f6b70, { ...los, stoff: MAT.wood }); } pflanze([-9.7, 8.2], [-19.3, 8.2]);
  for (const x of [16.6, 18.2]) m('kopierer', x, -0.6, PI, 0xffffff, { stoff: MAT.sheet }); schraenke('regal', 10.4, -0.4, 1.0, 0, 5, PI, 0xb9bcbc); for (const [x, z] of [[19.2, -7.6], [19.1, -6.4], [10.3, -8.2]]) m('karton', x, z, rng(), 0xffffff, { stoff: MAT.wood }); m('schreibtisch', 16.2, -4.3, 0, 0xffffff, { stoff: MAT.wood });
  for (let i = 0; i < 4; i++) { const x = 10.3 + i * 1.25; m('wc', x, 0.55, 0, 0xffffff, { stoff: MAT.concrete }); if (i) b.box(x - 0.625, 0.12, 1.0, 0.04, 1.95, 1.7, 0, 0xc9ccc8, MAT.wood, { surf: SURF.laminate }); } b.box(9.72 + 5 , 0.12, 1.0, 0.04, 1.95, 1.7, 0, 0xc9ccc8, MAT.wood, { surf: SURF.laminate });
  m('waschtisch', 19.65, 3.2, -PI2, 0xffffff, { stoff: MAT.concrete }); m('waschtisch', 19.65, 5.6, -PI2, 0xffffff, { stoff: MAT.concrete }); m('papierkorb', 19.6, 7.2, 0, 0xb9bcbc, los);
  for (const s of [-1, 1]) { m('teppich', 26, s * 4.6, PI2, 0x5b4a42, { ...los, stoff: null }); m('schreibtisch', 26, s * 3.2, s < 0 ? PI : 0, 0xffffff, { stoff: MAT.wood }); m('arbeitsplatz', 26, s * 3.2, s < 0 ? PI : 0, 0xffffff, los); m('buerostuhl', 26, s * 2.1, s < 0 ? 0.3 : PI - 0.2, 0x1a1c1e, { ...los, stoff: MAT.wood }); for (const d of [-0.6, 0.6]) m('schalenstuhl', 26 + d, s * 4.9, s < 0 ? 0 : PI, 0x2f3335, { ...los, stoff: MAT.wood });
    schraenke('ordnerregal', 21, s * 0.3, 1.04, 0, 3, s < 0 ? PI : 0, 0xffffff); m('sofa', 31.3, s * 5.2, -PI2, 0x5a4a3e, { stoff: MAT.wood }); pflanze([20.8, s * 8.2], [31.2, s * 8.2]); wandbild('bild', 20.1, s * 4.6, PI2, 1.5); wandbild('bild', 24.6, s * 0.09, s < 0 ? PI : 0, 1.55); }
  // Atrium: Pflanzkübel mit Sitzkanten als Deckung, Mitte frei
  for (const [x, z] of [[-5.6, -5.6], [5.6, -5.6], [-5.6, 5.6], [5.6, 5.6]]) { b.box(x, 0, z, 3.0, 0.5, 1.5, 0, 0xd2cec4, MAT.concrete, { surf: SURF.concrete }); b.box(x, 0.5, z, 2.7, 0.03, 1.2, 0, 0x4a3b2c, MAT.dirt, { collide: false, surf: SURF.dirt }); for (const d of [-0.85, 0, 0.85]) b.moebel('pflanze', x + d, z + (rng() - 0.5) * 0.3, rng() * 6, 0xffffff, { y: 0.32, stoff: null, fest: false, frei: 1 }); b.coverSpots.push({ x, z, r: 1.6, h: 0.55, wall: false, yaw: 0 }); }
  for (const [x, z, y] of [[-6.8, 0, PI2], [6.8, 0, -PI2]]) m('sofa', x, z, y, 0x6b7a80, { stoff: MAT.wood });
  // Eckräume: Bibliothek, Chefin, Lager, Besprechung
  schraenke('ordnerregal', -40.9, -12.35, 1.04, 0, 4, PI, 0xffffff); schraenke('ordnerregal', -32.4, -25.8, 0, 1.04, 6, -PI2, 0xffffff); m('besprechungstisch', -37.4, -20, 0, 0xffffff, { stoff: MAT.wood }); for (const s of [1, -1]) for (const d of [-1.1, 0, 1.1]) m('schalenstuhl', -37.4 + d, -20 + s, s > 0 ? PI : 0, 0xcfc9ba, { ...los, stoff: MAT.wood }); pflanze([-41.2, -26.2]);
  m('teppich', 37, -20.6, 0, 0x4a5458, { ...los, stoff: null }); m('schreibtisch', 37, -22.4, PI, 0xffffff, { stoff: MAT.wood }); m('arbeitsplatz', 37, -22.4, PI, 0xffffff, los); m('buerostuhl', 37, -23.5, 0.2, 0x1a1c1e, { ...los, stoff: MAT.wood }); m('sofa', 41.1, -16.4, -PI2, 0x5a4a3e, { stoff: MAT.wood }); schraenke('ordnerregal', 38.9, -12.35, 1.04, 0, 3, PI, 0xffffff); pflanze([41.2, -26.2], [32.8, -26.2]);
  for (const x of [-40.6, -39.5, -38.4]) m('regal', x, 12.4, 0, 0xb9bcbc, { stoff: MAT.sheet }); for (const [x, z] of [[-33.2, 14.2], [-33.4, 15.6], [-40.8, 24.4], [-39.6, 25.2], [-41, 23], [-38.2, 25.4]]) m('karton', x, z, rng(), 0xffffff, { stoff: MAT.wood }); for (const z of [17.4, 21.6]) schraenke('aktenschrank', -40.4, z, 0.48, 0, 7, 0, 0x9a9e9e); m('handkarren', -34.6, 24.6, 0.6, 0xffffff, { stoff: MAT.metal });
  m('besprechungstisch', 37.2, 20.6, PI2, 0xffffff, { stoff: MAT.wood }); for (const s of [1, -1]) for (const d of [-1.1, 0, 1.1]) m('buerostuhl', 37.2 + s * 1.15, 20.6 + d, (s > 0 ? -PI2 : PI2) + dreht() * 0.4, 0x23272a, { ...los, stoff: MAT.wood }); wandbild('tafel', 39, 12.1, 0, 0); pflanze([41.2, 26.2]);
  // Lounge und Dachterrasse
  for (const s of [-1, 1]) { m('teppich', s * 6.4, 18.6, 0, 0x6e6a5e, { ...los, stoff: null }); m('sofa', s * 6.4, 16.8, 0, s < 0 ? 0x3f5a5e : 0x7a5a3e, { stoff: MAT.wood }); m('sofa', s * 6.4, 20.4, PI, s < 0 ? 0x3f5a5e : 0x7a5a3e, { stoff: MAT.wood }); m('couchtisch', s * 6.4, 18.6, 0, 0xcbb797, { stoff: MAT.wood }); pflanze([s * 9.3, 13], [s * 9.3, 26], [s * 1.6, 26.2]); }
  m('empfang', 0, 22.6, 0, 0x4d4238, { stoff: MAT.wood });
  { const [x0, x1, z0, z1] = TER; b.box((x0 + x1) / 2, -0.03, (z0 + z1) / 2 + 0.1, x1 - x0, 0.03, z1 - z0, 0, 0x9a7a58, MAT.wood, { collide: false, surf: SURF.planks, jitter: 0.02 });
    const alt = b.breakableWalls; b.breakableWalls = false; for (const [a, c, d, e] of [[x0, z0, x0, z1], [x0, z1, x1, z1], [x1, z1, x1, z0]]) wand(a, c, d, e, [], { h: 1.05, t: 0.22, mat: MAT.concrete, farbe: 0xcfccc3, frei: true }); b.breakableWalls = alt;
    for (const [a, c, d, e] of [[x0, z0 + 0.3, x0, z1], [x0, z1, x1, z1], [x1, z1, x1, z0 + 0.3]]) { const L = Math.hypot(d - a, e - c), f = b.frame(a, c, Math.atan2(d - a, e - c), 0); f.box(0, 1.05, L / 2, 0.26, 0.04, L + 0.2, 0x8d9294, MAT.metal, { collide: false, surf: SURF.steel }); }
    for (const x of [-9, 9]) { m('sonnensegel', x, 30.6, 0, 0xe4dccb, { ...los, stoff: null }); m('bistrotisch', x, 30.4, 0, 0xb9bcbc, { stoff: MAT.wood }); for (const s of [1, -1]) m('schalenstuhl', x, 30.4 + s * 0.75, s > 0 ? PI : 0, 0xe0dccf, { ...los, stoff: MAT.wood }); }
    for (const x of [-12.6, -2.4, 2.4, 12.6]) { b.box(x, 0, 32.7, 1.6, 0.6, 0.8, 0, 0xb9b4a8, MAT.concrete, { surf: SURF.concrete }); for (const d of [-0.4, 0.4]) b.moebel('pflanze', x + d, 32.7, rng() * 6, 0xffffff, { y: 0.42, stoff: null, fest: false, frei: 1 }); } }

  // ---------------------------------------------------------------- Deckenleuchten, Fluchtweg- und Türschilder
  const lampen = [], feld = (x0, z0, x1, z1, k = 1, quer_ = false) => { const nx = Math.max(1, Math.round((x1 - x0) / 3.1)), nz = Math.max(1, Math.round((z1 - z0) / 3)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) lampen.push([x0 + (i + 0.5) * (x1 - x0) / nx, z0 + (j + 0.5) * (z1 - z0) / nz, quer_, k * (rng() < 0.035 ? 0.02 : 1)]); };
  for (const [x0, z0, x1, z1, k, q] of [[-42, -27, -32, -12, 0.8], [-32, -27, -8, -12], [-8, -27, 8, -12, 0.9], [8, -27, 32, -12], [32, -27, 42, -12, 0.8], [-32, -12, 32, -9, 0.75], [-32, 9, 32, 12, 0.75], [-42, -12, -32, 12], [32, -12, 42, 12], [-32, -9, -20, 0, 0.8], [-32, 0, -20, 9, 0.7], [-20, -9, -9, 9], [9, -9, 20, 0, 0.8], [9, 0, 20, 9, 0.9], [20, -9, 32, 0, 0.8], [20, 0, 32, 9, 0.8], [-42, 12, -32, 27, 0.6], [-32, 12, -10, 27], [-10, 12, 10, 27, 0.7], [10, 12, 21, 27], [21, 12, 32, 27], [32, 12, 42, 27, 0.9]]) feld(x0, z0, x1, z1, k, q);
  { const g = new THREE.BoxGeometry(1.18, 0.012, 0.28), rg = new THREE.BoxGeometry(1.26, 0.016, 0.36), M = new THREE.Matrix4(), c = new THREE.Color(), I = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), lampen.length), J = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ color: 0xd8dad8, roughness: 0.5 }), lampen.length);
    lampen.forEach(([x, z, , k], i) => { I.setMatrixAt(i, M.makeTranslation(x, H - 0.017, z)); J.setMatrixAt(i, M.makeTranslation(x, H - 0.008, z)); I.setColorAt(i, c.setRGB(LICHT * k, LICHT * k * 0.97, LICHT * k * 0.92)); }); I.userData.back = 3; for (const q of [I, J]) { q.userData.noAO = true; q.frustumCulled = false; G.scene.add(q); } }
  const S = new Schilder(), schild = (x, z, yaw, t) => S.text(x, 1.62, z, yaw, 0.34, 0.16, [[t, 0.34]], { grund: '#eceae4', farbe: '#23282b', rand: '#9aa0a2', px: 620 });
  const flucht = (x, z, yaw) => { for (const d of [0, PI]) S.text(x + Math.sin(yaw + d) * 0.03, 2.72, z + Math.cos(yaw + d) * 0.03, yaw + d, 0.62, 0.22, [['Notausgang', 0.5]], { grund: '#1f7a45', farbe: '#f4fff6', px: 420 }); b.box(x, 2.59, z, 0.64, 0.25, 0.045, yaw, 0x1f7a45, MAT.wood, { collide: false, surf: SURF.plastic, shadow: false }); };
  for (const s of [-1, 1]) for (const z of [-10.5, 10.5]) flucht(s * 31.2, z, PI2); flucht(-4.5, 26.2, 0); flucht(4.5, 26.2, 0); flucht(0, 10.6, PI2);
  const V = 0.085; for (const [x, z, y, t] of [[-37.6, -12 + V, 0, 'Bibliothek'], [37.6, -12 + V, 0, 'Leitung'], [-23.6, -9 - V, PI, 'Server'], [-23.6, 9 + V, 0, 'Archiv'], [15.8, 9 + V, 0, 'WC'], [15.8, -9 - V, PI, 'Druck'], [-37.6, 12 - V, PI, 'Lager'], [37.6, 12 - V, PI, 'Raum 4'], [13.6, 12 - V, PI, 'Schulung']]) schild(x, z, y, t);
  for (const s of [-1, 1]) S.text(s * 32 - s * -0.1, 2.62, 0, s < 0 ? -PI2 : PI2, 2.4, 0.3, [['Etage 12', 0.62]], { grund: null, farbe: '#3a4246', px: 260 });
  S.fertig();

  // ---------------------------------------------------------------- Stadt vor den Fenstern, Rumpf des eigenen Hauses
  stadt(G.scene, { aus: [-FX, FX, -FZ, TER[3]], y0: -44, unterbau: [[0, -44, 0, 84.6, 43.6, 54.6, 0, 0xc4c0b6, 3], [0, -44, 30.6, 27.8, 43.6, 6.6, 0, 0xb0aca2, 0]] });

  const map = {
    id: 'buero', name: 'Bürohochhaus', size, umland: false,
    innen: { sonne: 0.95, auge: [-20, 1.7, -20.3], raster: { min: [-41.9, 0.15, -26.9], max: [41.9, 6.9, 33.7], schritt: [1.0, 0.75, 1.0], falte: [0, 0] },
      raeume: [[-FX, FX, H, -FZ, FZ], [-9, 9, 7.1, -9, 9], [TER[0], TER[1], 7.1, TER[2] + 0.2, TER[3]]] },
    points: [{ id: 'A', name: 'A', label: 'Büro Nordwest', x: -20, z: -20.3, r: 6 }, { id: 'B', name: 'B', label: 'Büro Südwest', x: -23.8, z: 19.9, r: 6 }, { id: 'C', name: 'C', label: 'Atrium', x: 0, z: 0, r: 6.5 }, { id: 'D', name: 'D', label: 'Büro Nordost', x: 20, z: -20.3, r: 6 }, { id: 'E', name: 'E', label: 'Schulung', x: 15.5, z: 25, r: 6 }],
    bases: [{ x: -36.5, z: 3, yaw: -PI2 }, { x: 36.5, z: 3, yaw: PI2 }], cover: b.coverSpots, builder: b, viewDist: 95, bounds: { minX: -FX + 0.3, maxX: FX - 0.3, minZ: -FZ + 0.3, maxZ: TER[3] - 0.2 },
    env: { sky: 0x86b8e6, horizon: 0xe2ecf2, fog: 0xc4d2dc, fogNear: 90, fogFar: 1100, sun: 0xfff2dd, sunI: 2.4, hemiSky: 0xcfe3ff, hemiGround: 0x777777, hemiI: 1.1, sunDir: [0.5, 0.56, 0.66], skyImg: 'kloofendal_43d_clear', skyU: 0.5996, nass: 0 },
    wind: { x: rng.range(-3, 3), z: rng.range(-3, 3) },
  };
  return map;
}
const LICHT = 7;
