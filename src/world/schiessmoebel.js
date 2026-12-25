import { leer, dazu, rohr, quader, dreh, lage, drehx, drehy, drehz } from '../core/netz.js';
import { SURF as S } from './surface.js';
import { MOEBEL, LAUFFORM, moebelForm as M } from './moebel.js';

// Einrichtung der Schießhalle als Netze in Metern (gleiche Bauweise wie moebel.js: Ursprung = Mitte auf dem Boden, Vorderseite +z = Schützenseite).
const { PI, sin, cos, floor } = Math;
const ANT = 0x3a4044, GRAU = 0x8b9194, STAHL = 0x8d9294, ZINK = 0xa9b0b2, SCHWARZ = 0x141517, GUMMI = 0x1b1b1c, MESSING = 0xb08a3c, SCHAUM = 0x70767a, HOLZ = 0xc9a574;
const an = (x, y, z, yaw = 0) => drehy(yaw, x, y, z);
const schraube = (b, x, y, z, r = 0.009, f = null) => b.d(STAHL, S.steel, [[0, 0], [r, 0], [r, r * 0.5], [r * 0.7, r * 0.8], [0, r * 0.85]], 6, { f: f || an(x, y, z), fern: false });

Object.assign(MOEBEL, {
  /** Trennwand zwischen zwei Bahnen: Stahlrahmen, beidseitig Schaumstoffplatten */
  bahntrenner: M('bahntrenner', 14, (b) => {
    for (const z of [-0.78, 0.78]) b.q(ANT, S.paint, -0.03, 0.03, 0.03, 2.2, z - 0.03, z + 0.03, { c: 0.006, fern: true }); for (const y of [0.1, 1.02, 2.17]) b.q(ANT, S.paint, -0.028, 0.028, y - 0.028, y + 0.028, -0.75, 0.75, { c: 0.006 });
    b.q(GRAU, S.paint, -0.012, 0.012, 0.12, 2.15, -0.75, 0.75, { c: 0.002, fern: true });
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { const z = -0.5 + i * 0.5, y = 0.13 + j * 0.45 + (j > 1 ? 0.04 : 0); b.q(SCHAUM, S.carpet, s > 0 ? 0.012 : -0.036, s > 0 ? 0.036 : -0.012, y + 0.006, y + 0.434, z - 0.243, z + 0.243, { c: 0.011, fern: false }); }
    for (const s of [-1, 1]) b.q(SCHAUM, S.carpet, s > 0 ? 0.012 : -0.036, s > 0 ? 0.036 : -0.012, 0.13, 2.14, -0.745, 0.745, { klein: true, fern: true, c: 0.001 });
    for (const z of [-0.78, 0.78]) { b.q(ANT, S.paint, -0.09, 0.09, 0, 0.012, z - 0.09, z + 0.09, { c: 0.003 }); for (const [u, v] of [[-0.062, -0.062], [0.062, -0.062], [-0.062, 0.062], [0.062, 0.062]]) schraube(b, u, 0.012, z + v, 0.012); }
    b.q(0xd8d8d2, S.paint, 0.03, 0.034, 1.72, 1.86, 0.72, 0.84, { c: 0.001, fern: false });
  }),
  /** Ablage der Bahn: Stahlkonsole mit Gummimatte, Kante aus Aluminium */
  schiesstisch: M('schiesstisch', 12, (b) => {
    b.q(ANT, S.paint, -0.76, 0.76, 0.955, 0.985, -0.27, 0.27, { c: 0.006, fern: true }).q(0x9ea4a6, S.steel, -0.765, 0.765, 0.945, 0.995, 0.27, 0.285, { c: 0.005 }).q(GUMMI, S.plastic, -0.7, 0.7, 0.985, 0.991, -0.235, 0.235, { c: 0.002 });
    for (let i = 0; i < 27; i++) b.q(0x222223, S.plastic, -0.675 + i * 0.052 - 0.006, -0.675 + i * 0.052 + 0.006, 0.991, 0.9925, -0.225, 0.225, { klein: true, fern: false });
    for (const x of [-0.7, 0.7]) { b.q(ANT, S.paint, x - 0.02, x + 0.02, 0.62, 0.955, -0.25, -0.21, { c: 0.004 }).q(ANT, S.paint, x - 0.02, x + 0.02, 0.915, 0.955, -0.21, 0.25, { c: 0.004 }); b.r(ANT, S.paint, [[x, 0.65, -0.22], [x, 0.92, 0.2]], 0.014, 6); }
    b.q(GRAU, S.paint, -0.74, 0.74, 0.1, 0.94, -0.275, -0.258, { c: 0.003, fern: true }); for (const x of [-0.37, 0.37]) b.q(ANT, S.paint, x - 0.33, x + 0.33, 0.16, 0.88, -0.258, -0.251, { c: 0.003, fern: false });
    for (const x of [-0.45, 0.45]) b.r(STAHL, S.steel, [[x, 0.955, 0.24], [x, 0.9, 0.262], [x, 0.875, 0.29], [x, 0.895, 0.312]], 0.004, 5, { fern: false });
  }),
  /** Trefferanzeige: Bildschirm am Gelenkarm; Bildfläche 0,46 × 0,325 m, Mitte auf 1,3 m Höhe, 20° nach hinten geneigt */
  trefferanzeige: M('trefferanzeige', 9, (b) => {
    const k = drehx(-0.35, 0, 1.3, 0); b.q(0x1c1e20, S.plastic, -0.245, 0.245, -0.178, 0.178, -0.034, -0.002, { c: 0.008, f: k, fern: true }).q(0x101112, S.plastic, -0.17, 0.17, -0.12, 0.12, -0.055, -0.03, { c: 0.01, f: k }); for (const [x0, x1, y0, y1] of [[-0.245, -0.231, -0.178, 0.178], [0.231, 0.245, -0.178, 0.178], [-0.245, 0.245, 0.163, 0.178], [-0.245, 0.245, -0.178, -0.163]]) b.q(0x2a2d30, S.plastic, x0, x1, y0, y1, -0.004, 0.004, { c: 0.003, f: k, fern: false });
    b.r(ANT, S.steel, [[0, 1.285, -0.05], [0, 1.25, -0.11], [-0.03, 1.12, -0.13], [-0.05, 1.0, -0.13]], 0.014, 8, { fern: true }).d(ANT, S.steel, [[0, 0.985], [0.05, 0.985], [0.05, 0.996], [0.022, 1.005], [0, 1.005]], 14, { f: an(-0.05, 0, -0.13) }).d(STAHL, S.steel, [[0, -0.02], [0.02, -0.02], [0.02, 0.02], [0, 0.02]], 12, { f: (p) => { const q = drehz(PI / 2)(p); return [q[0], q[1] + 1.25, q[2] - 0.11]; }, fern: false });
    b.r(SCHWARZ, S.plastic, [[0.06, 1.24, -0.07], [0.05, 1.12, -0.16], [0.01, 1.03, -0.17], [-0.02, 0.99, -0.2]], 0.005, 5, { fern: false });
  }),
  /** dieselbe Anzeige niedrig auf einem Standfuß (Bahn für liegende Schützen) */
  trefferanzeige_tief: M('trefferanzeige_tief', 9, (b) => {
    const k = drehx(-0.3, 0, 0.42, 0); b.q(0x1c1e20, S.plastic, -0.245, 0.245, -0.178, 0.178, -0.034, -0.002, { c: 0.008, f: k, fern: true }).q(0x101112, S.plastic, -0.17, 0.17, -0.12, 0.12, -0.055, -0.03, { c: 0.01, f: k }); for (const [x0, x1, y0, y1] of [[-0.245, -0.231, -0.178, 0.178], [0.231, 0.245, -0.178, 0.178], [-0.245, 0.245, 0.163, 0.178], [-0.245, 0.245, -0.178, -0.163]]) b.q(0x2a2d30, S.plastic, x0, x1, y0, y1, -0.004, 0.004, { c: 0.003, f: k, fern: false });
    b.r(ANT, S.steel, [[0, 0.42, -0.04], [0, 0.3, -0.1], [0, 0.02, -0.12]], 0.015, 8).d(ANT, S.steel, [[0, 0], [0.15, 0], [0.15, 0.012], [0.03, 0.025], [0, 0.025]], 20, { f: an(0, 0, -0.12) });
  }),
  /** Laufschiene der Scheibenanlage, 3 m, hängt an der Decke (Ursprung = Unterkante, z = Schussrichtung) */
  laufschiene: M('laufschiene', 16, (b) => {
    for (const x of [-0.045, 0.045]) b.q(0xb4babc, S.steel, x - 0.012, x + 0.012, 0, 0.05, -1.5, 1.5, { c: 0.003, fern: true }).q(0x8d9496, S.steel, x - 0.022, x + 0.022, 0, 0.007, -1.5, 1.5, { klein: true, fern: false }); b.q(0x9aa0a2, S.steel, -0.06, 0.06, 0.05, 0.058, -1.5, 1.5, { klein: true, fern: true });
    for (const z of [-0.9, 0.9]) { b.q(ANT, S.paint, -0.08, 0.08, 0.058, 0.066, z - 0.03, z + 0.03, { c: 0.002, fern: false }); for (const x of [-0.065, 0.065]) b.r(STAHL, S.steel, [[x, 0.06, z], [x, 0.72, z]], 0.005, 5, { fern: false }); } b.r(SCHWARZ, S.plastic, [[0.085, 0.03, -1.5], [0.085, 0.03, 1.5]], 0.006, 5, { fern: false });
  }),
  /** Prallblende: schräge Stahlplatte mit Holzwolleplatten, fängt Schüsse zur Decke ab. 1,85 m breit, Ursprung = Unterkante */
  prallblende: M('prallblende', 18, (b) => {
    const k = drehx(0.62, 0, 0, 0); b.q(ANT, S.paint, -0.925, 0.925, 0, 0.82, -0.012, 0, { c: 0.002, f: k, fern: true }); for (let i = 0; i < 3; i++) b.q(i % 2 ? 0x8f8064 : 0x978868, S.carpet, -0.92 + i * 0.614, -0.92 + i * 0.614 + 0.606, 0.004, 0.816, 0, 0.035, { c: 0.006, f: k, fern: false }); b.q(0x93846a, S.carpet, -0.92, 0.92, 0.004, 0.816, 0, 0.034, { klein: true, f: k, fern: true });
    for (const x of [-0.75, 0, 0.75]) { b.q(ANT, S.paint, x - 0.02, x + 0.02, 0.02, 0.8, -0.05, -0.012, { c: 0.004, f: k }); b.r(STAHL, S.steel, [[x, 0.3, 0.13], [x, 0.85, 0.13]], 0.008, 5, { fern: false }); }
    b.q(0xd0a02c, S.paint, -0.925, 0.925, -0.014, 0.012, -0.016, 0.04, { c: 0.003, f: k });
  }),
  /** Leuchtenkörper 1,5 m; die leuchtende Fläche kommt als eigenes Netz darunter */
  lichtleiste: M('lichtleiste', 14, (b) => { b.q(0xdadcd8, S.paint, -0.75, 0.75, 0, 0.055, -0.065, 0.065, { c: 0.01, fern: true }).q(0x2c2f31, S.plastic, -0.765, -0.75, 0.004, 0.05, -0.055, 0.055, { c: 0.004 }).q(0x2c2f31, S.plastic, 0.75, 0.765, 0.004, 0.05, -0.055, 0.055, { c: 0.004 }); for (const x of [-0.5, 0.5]) b.r(STAHL, S.steel, [[x, 0.05, 0], [x, 0.3, 0]], 0.003, 4, { fern: false }); }),
  /** Kugelfang: überlappende Gummilamellen, 1,5 m breit, 3 m hoch, davor Granulatkante */
  gummilamellen: M('gummilamellen', 22, (b, R) => {
    b.r(ANT, S.paint, [[-0.75, 2.98, 0], [0.75, 2.98, 0]], 0.03, 8); for (let i = 0; i < 9; i++) { const x = -0.67 + i * 0.1675, w = 0.115, a = (R() - 0.5) * 0.05, dz = (i % 2) * 0.026 + R() * 0.008; b.q([0x1a1a1b, 0x202021, 0x171718][floor(R() * 3)], S.plastic, x - w, x + w, 0.03 + R() * 0.05, 2.99, dz, dz + 0.012, { c: 0.003, f: drehy(a, 0, 0, 0), fern: true }); schraube(b, x, 2.94, dz + 0.012, 0.012, (p) => [x + p[0], 2.94 + p[2], dz + 0.012 + p[1]]); }
  }),
  waffenwand: M('waffenwand', 14, (b) => {
    b.q(0x3a3f42, S.paint, -1.2, 1.2, 0.75, 2.35, -0.03, -0.012, { klein: true, fern: true }); for (let i = 0; i < 16; i++) b.q(0x5b6165, S.paint, -1.2, 1.2, 0.752 + i * 0.1, 0.752 + i * 0.1 + 0.086, -0.012, 0.004, { c: 0.004, fern: false }); b.q(0x5b6165, S.paint, -1.2, 1.2, 0.75, 2.35, -0.012, 0.002, { klein: true, fern: true }); for (const x of [-1.21, 1.21]) b.q(HOLZ, S.laminate, x - 0.025, x + 0.025, 0.72, 2.38, -0.04, 0.03, { c: 0.004 }); b.q(HOLZ, S.laminate, -1.235, 1.235, 2.35, 2.39, -0.04, 0.05, { c: 0.004 }).q(HOLZ, S.laminate, -1.235, 1.235, 0.7, 0.745, -0.04, 0.14, { c: 0.005 });
    b.q(0x4a5054, S.paint, -1.21, 1.21, 0, 0.7, -0.03, 0.4, { c: 0.006, fern: true }); for (let i = 0; i < 4; i++) { const x = -0.9 + i * 0.6; b.q(0x656c70, S.paint, x - 0.29, x + 0.29, 0.05, 0.67, 0.4, 0.418, { c: 0.005 }); b.r(STAHL, S.steel, [[x + 0.22, 0.42, 0.418], [x + 0.22, 0.42, 0.44], [x + 0.22, 0.56, 0.44], [x + 0.22, 0.56, 0.418]], 0.005, 5, { fern: false }); } b.q(HOLZ, S.laminate, -1.235, 1.235, 0.7, 0.73, -0.03, 0.43, { c: 0.006, fern: true });
  }),
  /** Ständer für fünf Langwaffen */
  waffenstaender: M('waffenstaender', 12, (b) => {
    b.q(HOLZ, S.laminate, -0.55, 0.55, 0.02, 0.07, -0.2, 0.22, { c: 0.006, fern: true }).q(HOLZ, S.laminate, -0.55, 0.55, 0.86, 0.92, -0.13, -0.05, { c: 0.006, fern: true }); for (const x of [-0.56, 0.56]) b.q(HOLZ, S.laminate, x - 0.016, x + 0.016, 0, 0.96, -0.19, 0.0, { c: 0.006, fern: true }); b.q(GUMMI, S.plastic, -0.52, 0.52, 0.07, 0.078, -0.12, 0.19, { c: 0.002 }); for (let i = 0; i < 6; i++) b.q(0x5a4128, S.cloth, -0.5 + i * 0.2 - 0.022, -0.5 + i * 0.2 + 0.022, 0.84, 0.94, -0.06, 0.0, { c: 0.008 });
  }),
  /** Gehörschutz (Kapseln) liegend */
  kapselgehoerschutz: M('kapselgehoerschutz', 6, (b) => {
    for (const s of [-1, 1]) { const f = (p) => { const q = drehz(s * PI / 2)(p); return [q[0] + s * 0.075, q[1] + 0.045, q[2]]; }; b.d(0xffffff, S.plastic, [[0, 0.03], [0.026, 0.028], [0.036, 0.02], [0.038, 0], [0, 0]], 16, { f, t: true, fern: true }).d(SCHWARZ, S.cloth, [[0.02, -0.018], [0.033, -0.016], [0.037, -0.006], [0.036, 0], [0.018, 0]], 16, { f, fern: false }); } b.r(SCHWARZ, S.plastic, Array.from({ length: 11 }, (_, i) => { const a = PI * i / 10; return [cos(a) * 0.09, 0.05 + sin(a) * 0.02, -sin(a) * 0.12]; }), 0.006, 6);
  }),
  /** Patronenschachtel 50 Stück, offen */
  patronenschachtel: M('patronenschachtel', 5, (b) => {
    b.q(0xffffff, S.paint, -0.062, 0.062, 0, 0.022, -0.034, 0.034, { c: 0.001, t: true, fern: true }).q(0x17181a, S.plastic, -0.058, 0.058, 0.02, 0.024, -0.031, 0.031, { klein: true }); for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) { if ((i * 7 + j * 3) % 11 === 0 || (i > 7 && j > 2)) continue; b.d(MESSING, S.steel, [[0, 0.03], [0.0044, 0.03], [0.0048, 0.029], [0.0048, 0.023]], 8, { f: an(-0.0515 + i * 0.01145, 0, -0.024 + j * 0.012), fern: false }); }
    b.q(0xffffff, S.paint, -0.062, 0.062, 0, 0.003, 0.036, 0.1, { klein: true, t: true, fern: false });
  }),
  hulseneimer: M('hulseneimer', 9, (b, R) => {
    b.d(0x2c3134, S.plastic, [[0, 0], [0.13, 0], [0.135, 0.01], [0.165, 0.33], [0.175, 0.335], [0.172, 0.345], [0.158, 0.34], [0.13, 0.02], [0, 0.02]], 22, { fern: true }).d(MESSING, S.steel, [[0, 0.225], [0.08, 0.215], [0.148, 0.18]], 14, { fern: true }); for (let i = 0; i < 90; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 0.135, w = R() * 6.28, n = (R() - 0.5) * 1.6; b.d(R() < 0.8 ? MESSING : 0x9a5a34, S.steel, [[0, 0], [0.0052, 0], [0.0052, 0.02], [0.0042, 0.02], [0.0042, 0.003], [0, 0.003]], 7, { f: (p) => { const q = drehz(PI / 2 + n * 0.5)(p), t = drehy(w)(q); return [t[0] + cos(a) * r, t[1] + 0.226 - r * 0.24 + R() * 0.0001, t[2] + sin(a) * r]; }, fern: false }); }
    b.r(STAHL, S.steel, [[-0.168, 0.32, 0], [-0.16, 0.2, 0.07], [0, 0.13, 0.17], [0.16, 0.2, 0.07], [0.168, 0.32, 0]], 0.003, 5, { fern: false });
  }),
  schiessmatte: M('schiessmatte', 12, (b) => { b.q(0x3c4434, S.cloth, -0.42, 0.42, 0, 0.024, -0.98, 0.98, { c: 0.01, fern: true }); for (const z of [-0.33, 0.33]) b.q(0x2c3228, S.cloth, -0.42, 0.42, 0.022, 0.0255, z - 0.012, z + 0.012, { klein: true, fern: false }); for (const x of [-0.2, 0.2]) b.q(0x26282a, S.carpet, x - 0.13, x + 0.13, 0.023, 0.03, -0.62, -0.38, { c: 0.004, fern: false }); }),
  spind: M('spind', 12, (b) => {
    b.q(0xffffff, S.paint, -0.4, 0.4, 0.08, 1.86, -0.25, 0.235, { c: 0.005, t: true, fern: true }); for (const s of [-1, 1]) { const x = s * 0.2; b.q(0xffffff, S.paint, x - 0.194, x + 0.194, 0.09, 1.85, 0.235, 0.252, { c: 0.005, t: true, fern: false }); for (const y of [0.24, 1.62]) for (let i = 0; i < 5; i++) b.q(0x17191a, S.paint, x - 0.09, x + 0.09, y + i * 0.022, y + i * 0.022 + 0.008, 0.25, 0.2535, { klein: true, fern: false }); b.q(STAHL, S.steel, x + 0.12, x + 0.15, 0.95, 1.07, 0.252, 0.268, { c: 0.005, fern: false }).q(0xe4e4de, S.paint, x - 0.045, x + 0.045, 1.42, 1.47, 0.252, 0.254, { klein: true, fern: false }); } for (const x of [-0.36, 0.36]) for (const z of [-0.2, 0.2]) b.q(ANT, S.steel, x - 0.02, x + 0.02, 0, 0.08, z - 0.02, z + 0.02, { klein: true });
  }),
  /** Lüftungsrohr 3 m (Ursprung = Rohrachse, Verlauf z) */
  lueftungsrohr: M('lueftungsrohr', 20, (b) => {
    b.r(ZINK, S.steel, [[0, 0, -1.5], [0, 0, 1.5]], 0.26, 26, { fern: true }); for (let i = 0; i < 12; i++) b.r(0x9ba2a4, S.steel, Array.from({ length: 24 }, (_, k) => { const a = k / 24 * 2 * PI; return [cos(a) * 0.261, sin(a) * 0.261, -1.38 + i * 0.25 + (k / 24) * 0]; }), 0.004, 4, { zu: true, fern: false }); for (const z of [-1.49, 1.49]) b.r(0x8f9698, S.steel, Array.from({ length: 24 }, (_, k) => { const a = k / 24 * 2 * PI; return [cos(a) * 0.268, sin(a) * 0.268, z]; }), 0.012, 6, { zu: true, fern: true });
    for (const z of [-0.8, 0.8]) for (const x of [-0.27, 0.27]) b.r(STAHL, S.steel, [[x, 0, z], [x, 0.6, z]], 0.005, 5, { fern: false });
  }),
  /** Zuluftwand: Lochblechfeld 1,2 × 1,0 m mit Lamellen (gleichmäßiger Luftstrom von hinten) */
  zuluftgitter: M('zuluftgitter', 12, (b) => { b.q(0x111314, S.paint, -0.58, 0.58, -0.48, 0.48, 0, 0.004, { klein: true, fern: true }); for (const [x0, x1, y0, y1] of [[-0.6, 0.6, 0.47, 0.5], [-0.6, 0.6, -0.5, -0.47], [-0.6, -0.57, -0.5, 0.5], [0.57, 0.6, -0.5, 0.5]]) b.q(0xc4c8c8, S.paint, x0, x1, y0, y1, 0, 0.03, { c: 0.004, fern: true }); for (let i = 0; i < 17; i++) b.q(0xbcc1c1, S.paint, -0.57, 0.57, -0.006, 0.006, -0.02, 0.02, { c: 0.002, f: drehx(-0.7, 0, -0.44 + i * 0.055, 0.016), fern: i % 2 === 0 }); }),
  stahltuer: M('stahltuer', 14, (b) => {
    for (const s of [-1, 1]) b.q(0x55595b, S.paint, s * 0.56 - 0.045, s * 0.56 + 0.045, 0, 2.14, -0.05, 0.07, { c: 0.006, fern: true }); b.q(0x55595b, S.paint, -0.605, 0.605, 2.06, 2.15, -0.05, 0.07, { c: 0.006, fern: true }).q(0xffffff, S.paint, -0.515, 0.515, 0.01, 2.06, -0.03, 0.03, { c: 0.004, t: true, fern: true }); b.r(0xb9bdbd, S.steel, [[-0.42, 1.0, 0.03], [-0.42, 1.0, 0.09], [0.42, 1.0, 0.09], [0.42, 1.0, 0.03]], 0.016, 8).q(ANT, S.plastic, -0.46, -0.38, 0.93, 1.07, 0.028, 0.05, { c: 0.006 }).q(ANT, S.plastic, 0.38, 0.46, 0.93, 1.07, 0.028, 0.05, { c: 0.006 }); for (const y of [0.3, 1.05, 1.8]) b.r(STAHL, S.steel, [[-0.53, y - 0.06, 0.045], [-0.53, y + 0.06, 0.045]], 0.011, 7, { fern: false }); b.q(STAHL, S.steel, -0.5, 0.5, 0.02, 0.22, 0.03, 0.033, { klein: true, fern: false });
  }),
  /** Ständer für Materialproben: Stahltisch 0,95 × 0,4 m, 0,78 m hoch */
  probenstand: M('probenstand', 14, (b) => { b.q(ANT, S.steel, -0.47, 0.47, 0.75, 0.78, -0.2, 0.2, { c: 0.004, fern: true }); for (const x of [-0.42, 0.42]) { b.q(ANT, S.paint, x - 0.025, x + 0.025, 0, 0.75, -0.025, 0.025, { c: 0.005, fern: true }).q(ANT, S.paint, x - 0.03, x + 0.03, 0, 0.03, -0.26, 0.26, { c: 0.005, fern: true }); } b.q(ANT, S.paint, -0.42, 0.42, 0.3, 0.34, -0.015, 0.015, { c: 0.004 }); }),
  /** Rahmen der Fallplatten: sechs Platten auf 1,2 m Höhe */
  fallrahmen: M('fallrahmen', 16, (b) => { b.q(0xc79a2a, S.paint, -1.35, 1.35, 1.08, 1.16, -0.03, 0.03, { c: 0.006, fern: true }); for (const x of [-1.3, 0, 1.3]) { b.q(ANT, S.paint, x - 0.035, x + 0.035, 0, 1.08, -0.035, 0.035, { c: 0.006, fern: true }).q(ANT, S.paint, x - 0.04, x + 0.04, 0, 0.04, -0.4, 0.4, { c: 0.006, fern: true }); b.r(ANT, S.paint, [[x, 0.05, -0.36], [x, 0.6, -0.03]], 0.016, 6); } b.q(0x4c5052, S.steel, -1.35, 1.35, 0.98, 1.2, 0.045, 0.057, { c: 0.003, f: drehx(-0.35, 0, 0.12, 0.35), fern: true }); }),
});
Object.assign(LAUFFORM, { laufschiene: [], prallblende: [], lichtleiste: [], lueftungsrohr: [], zuluftgitter: [], kapselgehoerschutz: [], patronenschachtel: [], schiessmatte: [], trefferanzeige: [[-0.22, 0.22, 1.15, 1.48, -0.1, 0.02]], schiesstisch: [[-0.77, 0.77, 0, 1.0, -0.28, 0.285]], fallrahmen: [[-1.35, 1.35, 0, 1.2, -0.06, 0.06]] });
void leer; void dazu; void rohr; void quader; void dreh; void lage;
