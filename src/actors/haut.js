import { wundflaeche } from './stumpf.js';
import * as THREE from 'three';
import { BIND, GELENKE, GRENZE, PUNKT, TEILE, hin, her, dreh } from './bindung.js';

// Weiche Bindung der Figuren an ihre Knochen. Die Kleidung ist ein durchgehendes Netz in der Bindehaltung (tools/formen/figur/anzug.mjs):
//  - teile() schneidet es genau in den Gelenkebenen auseinander: jedes Dreieck gehört zu einer Baugruppe (Treffer, Wunden, Abtrennen), beide Seiten
//    teilen sich die Schnittlinie, deshalb ist keine Naht zu sehen.
//  - gewichte() hängt eine Ecke an ihre Baugruppe und – je näher am Gelenk – an einen Zwischenknochen, der sich halb mitdreht. So bleiben Ellbogen,
//    Knie und Schultern rund, statt wie zwei Rohre ineinanderzustecken. Die Gewichte hängen nur vom Ort ab: übereinanderliegende Schichten bewegen sich gleich.
const { min, max, abs, atan2, PI, hypot } = Math, clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Knochen: Baugruppen, dahinter die Zwischenknochen der Gelenke und je Arm ein Knochen ohne Eigendrehung: dreht sich der Oberarm um seine Achse, verteilt
 *  sich das auf den ganzen Ärmel, statt den Stoff an der Schulter zu verwringen */
export const KNOCHEN = [...TEILE, ...GELENKE.map((g) => g[0]), 'drehL', 'drehR', 'zeheL', 'zeheR'];
export const NR = Object.fromEntries(KNOCHEN.map((n, i) => [n, i]));
const J = GELENKE.map(([n, p, c, hp, hc]) => ({ k: NR[n], p: NR[p], c: NR[c], hp, hc, f: GRENZE[n], hand: n.startsWith('handgelenk') }));

// Welche Gelenke eine Baugruppe überhaupt spüren kann (von innen nach außen): ein Unterarm hängt in der Bindehaltung nah an der Hüfte, darf ihr aber nicht folgen
const NACH = {}; { const set = (t, ...n) => { NACH[t] = n.map((k) => J.find((j) => j.k === NR[k])); }; set('hips', 'taille', 'huefteL', 'huefteR'); set('chest', 'taille', 'hals', 'schulterL', 'schulterR', 'huefteL', 'huefteR'); set('head', 'hals'); set('helmet', 'hals');
  for (const S of ['L', 'R']) { set('arm' + S, 'hals', 'schulter' + S, 'ellbogen' + S); set('fore' + S, 'ellbogen' + S, 'handgelenk' + S); set('hand' + S, 'handgelenk' + S); set('thigh' + S, 'taille', 'huefteL', 'huefteR', 'knie' + S); set('shin' + S, 'knie' + S, 'knoechel' + S); set('foot' + S, 'knoechel' + S); } }
/** Eigendrehung: Gelenk -> [Knochen, Achse des Oberarms in der Bindehaltung] */
export const EIGEN = {}; for (const S of ['L', 'R']) EIGEN['schulter' + S] = [NR['dreh' + S], dreh(BIND['arm' + S], 0, -1, 0), BIND['arm' + S].t, NR['arm' + S]];
const DREH = { armL: EIGEN.schulterL, armR: EIGEN.schulterR };
/** Zehen: je Fuß ein Knochen, der sich am Ballen gegenüber dem Stiefel biegt (Winkel in userData.zehe der Fußgruppe, gang.js): Fuß -> [Knochen, Drehpunkt, Achse, Knochen des Fußes] */
export const ZEHEN = {}; for (const S of ['L', 'R']) ZEHEN['foot' + S] = [NR['zehe' + S], hin(BIND['foot' + S], 0, -0.05, -0.125), dreh(BIND['foot' + S], 1, 0, 0), NR['foot' + S]];
/** Gewichte einer Ecke der Baugruppe teil, Ort in der Bindehaltung (m): schreibt drei Knochen und ihre Anteile (Summe 255) nach I, W ab Stelle o; art: 1 = alle Gelenke außer dem Handgelenk, 2 = nur der nächste Zwischenknochen (Knieschützer), 3 = auch das Handgelenk */
const LK = [], LW = [];
export function gewichte(teil, x, y, z, I, W, o, art = 1) {
  const J = NACH[teil]; let eigen = J[0].p, m = 1, n = 0, bd = 1e9, bk = 0;
  for (let i = 0; i < J.length; i++) {
    const g = J[i]; if (g.hand && art !== 3) continue; const s = g.f(x, y, z), d = abs(s) / (s > 0 ? g.hc : g.hp); if (s > 0) eigen = g.c; if (abs(s) < bd) { bd = abs(s); bk = g.k; }
    if (d < 1) { const f = d * d * (3 - 2 * d); LK[n] = g.k; LW[n++] = 1 - f; m *= f; }
  }
  if (art === 2) { I[o] = bk; W[o] = 255; I[o + 1] = I[o + 2] = 0; W[o + 1] = W[o + 2] = 0; return; }
  const D = DREH[teil]; if (D && eigen === D[3]) { const t = clamp(((x - D[2][0]) * D[1][0] + (y - D[2][1]) * D[1][1] + (z - D[2][2]) * D[1][2] - 0.03) / 0.19); LK[n] = D[0]; LW[n++] = m * (1 - t); m *= t; }
  const Z = ZEHEN[teil]; if (Z && eigen === Z[3]) { const t = ss(0.103, 0.148, -her(BIND[teil], x, y, z)[2]); if (t > 0) { LK[n] = Z[0]; LW[n++] = m * t; m *= 1 - t; } }
  LK[n] = eigen; LW[n++] = m;
  let a = -1, b = -1, c = -1; for (let i = 0; i < n; i++) { if (a < 0 || LW[i] > LW[a]) { c = b; b = a; a = i; } else if (b < 0 || LW[i] > LW[b]) { c = b; b = i; } else if (c < 0 || LW[i] > LW[c]) c = i; }
  const wa = LW[a], wb = b < 0 ? 0 : LW[b], wc = c < 0 ? 0 : LW[c], q = 255 / (wa + wb + wc), B = Math.round(wb * q), C = Math.round(wc * q);
  I[o] = LK[a]; I[o + 1] = b < 0 ? 0 : LK[b]; I[o + 2] = c < 0 ? 0 : LK[c]; W[o] = 255 - B - C; W[o + 1] = B; W[o + 2] = C;
}

// ---------------------------------------------------------------- Netz in den Gelenken teilen
const ST = 9;   // je Ecke: Ort, Normale, Abnutzung, Abwicklung (Schnittmuster aus tools/blender/schnitt.py, in Musterkacheln)
/** lose Dreiecke (ST Zahlen je Ecke) entlang f = 0 teilen: [f < 0, f > 0] */
function schneide(A, f) {
  const N = [], P = [], v = [0, 0, 0], n = A.length / ST; const eck = (L, i) => { for (let k = 0; k < ST; k++) L.push(A[i * ST + k]); };
  const misch = (i, j, t) => { const r = new Array(ST); for (let k = 0; k < ST; k++) r[k] = A[i * ST + k] + (A[j * ST + k] - A[i * ST + k]) * t; const l = hypot(r[3], r[4], r[5]) || 1; r[3] /= l; r[4] /= l; r[5] /= l; return r; };
  for (let t = 0; t < n; t += 3) {
    for (let k = 0; k < 3; k++) { v[k] = f(A[(t + k) * ST], A[(t + k) * ST + 1], A[(t + k) * ST + 2]); if (abs(v[k]) < 1e-6) v[k] = 1e-6; }
    const c = (v[0] > 0) + (v[1] > 0) + (v[2] > 0); if (c === 0 || c === 3) { const L = c ? P : N; for (let k = 0; k < 3; k++) eck(L, t + k); continue; }
    let e = 0; for (let k = 0; k < 3; k++) if ((v[k] > 0) === (c === 1)) e = k;   // die einzelne Ecke
    const a = t + e, i = (e + 1) % 3, j = (e + 2) % 3, b = t + i, d = t + j, X = misch(a, b, v[e] / (v[e] - v[i])), Y = misch(a, d, v[e] / (v[e] - v[j])), L1 = c === 1 ? P : N, L2 = c === 1 ? N : P;
    eck(L1, a); L1.push(...X, ...Y); L2.push(...X); eck(L2, b); eck(L2, d); L2.push(...X); eck(L2, d); L2.push(...Y);
  }
  return [N, P];
}
const lose = (g, mir, weit = 1) => { const P = g.attributes.position, N = g.attributes.normal, W = g.attributes.wear, Q = g.attributes.uv, I = g.index, A = new Array(I.count * ST), s = mir ? -1 : 1; for (let i = 0; i < I.count; i++) { const v = I.getX(mir ? i - (i % 3) + 2 - (i % 3) : i), o = i * ST; A[o] = P.getX(v) * s; A[o + 1] = P.getY(v); A[o + 2] = P.getZ(v); A[o + 3] = N.getX(v) * s; A[o + 4] = N.getY(v); A[o + 5] = N.getZ(v); A[o + 6] = W.getX(v); A[o + 7] = Q.getX(v) * weit; A[o + 8] = Q.getY(v) * weit; } return A; };
/** Armbinde: ein Streifen des Ärmels selbst, etwas abgehoben und an den Rändern angedrückt – liegt auf jeder Falte an und beugt sich genau wie der Stoff darunter */
function binde(A, S) {
  const g = GRENZE['schulter' + S], P = BIND['arm' + S], l = (x, y, z) => -her(P, x, y, z)[1], r = (x, y, z) => { const p = her(P, x, y, z); return hypot(p[0], p[2]); }; [, A] = schneide(A, g); [A] = schneide(A, (...p) => r(...p) - 0.088); for (const y of [0.084, 0.087, 0.125, 0.128]) { const [a, b] = schneide(A, (...p) => l(...p) - y); A = y === 0.084 ? b : y === 0.128 ? a : a.concat(b); }
  for (let i = 0; i < A.length; i += ST) { const y = l(A[i], A[i + 1], A[i + 2]), h = -0.001 + 0.0042 * ss(0.0842, 0.0868, y) * ss(0.1278, 0.1252, y) * ss(0.088, 0.082, r(A[i], A[i + 1], A[i + 2])); for (let k = 0; k < 3; k++) A[i + k] += A[i + 3 + k] * h; } return A;
}
const SCHNITT = {
  kragen: (A) => ({ chest: A }),
  hemd(A) { const R = {}; for (const S of ['L', 'R']) { let m; [A, m] = schneide(A, GRENZE['schulter' + S]); [R['arm' + S], R['fore' + S]] = schneide(m, GRENZE['ellbogen' + S]); } R.chest = A; return R; },   // hemden.bin: Oberteile ohne Weste, der Saum hängt über den Bund
  jacke(A) { const R = {}; for (const S of ['L', 'R']) R['binde' + S] = binde(A, S); [, A] = schneide(A, (x, y) => y - 0.064); for (const S of ['L', 'R']) { let m; [A, m] = schneide(A, GRENZE['schulter' + S]); [R['arm' + S], R['fore' + S]] = schneide(m, GRENZE['ellbogen' + S]); } R.chest = A; return R; },
  hose(A) { const R = {}; [A] = schneide(A, (x, y) => y - 0.094); for (const S of ['L', 'R']) { let m; [A, m] = schneide(A, GRENZE['huefte' + S]); [R['thigh' + S], R['shin' + S]] = schneide(m, GRENZE['knie' + S]); } const [l, r] = schneide(A, (x) => x); R.hips = l.concat(r); return R; },
  dienst(A) { return SCHNITT.jacke(A); },   // Dienstjacke der Offiziere
  hoseZ(A) { return SCHNITT.hose(A); },   // lange Zivilhose, fällt über den Schuh
  stiefel(A, S) { const [a, b] = schneide(A, GRENZE['knoechel' + S]); return { ['shin' + S]: a, ['foot' + S]: b }; },
};
// ---------------------------------------------------------------- Stoffverlauf (wie zugeschnitten: Ärmel, Hosenbeine und Rumpf je eine Bahn; die Bahn eines Beins reicht bis zum Bund)
const T2 = PI * 2, KACHEL = 0.42, winkel = (x, z) => atan2(x, -z) / T2, naht = (a, b, t) => { let d = b - a; d -= Math.round(d); return a + d * t; };
const BAHN = {
  chest: (x, y, z) => { const p = her(BIND.chest, x, y, z); return [winkel(p[0], p[2]) * 2, p[1] / KACHEL, 2]; },
  arm: (x, y, z, S) => { const a = her(BIND['arm' + S], x, y, z), b = her(BIND['fore' + S], x, y, z), t = ss(-0.05, 0.05, GRENZE['ellbogen' + S](x, y, z)); return [naht(winkel(a[0], a[2]), winkel(b[0], b[2]), t), (a[1] + (b[1] - 0.29 - a[1]) * t) / KACHEL, 1]; },
  bein: (x, y, z, S) => {
    const s = S === 'L' ? -1 : 1, a = her(BIND['thigh' + S], x, y, z), b = her(BIND['shin' + S], x, y, z), t = ss(-0.055, 0.055, GRENZE['knie' + S](x, y, z)), h = ss(0.07, -0.05, GRENZE['huefte' + S](x, y, z));
    const u = naht(winkel(a[0], a[2]), winkel(b[0], b[2]), t), v = a[1] + (b[1] - 0.45 - a[1]) * t; return [naht(u, winkel(x - s * 0.09, z - 0.004), h), (v + (y + 0.02 - v) * h) / KACHEL, 1];
  },
};
const versetzt = (f, S) => (S === 'L' ? (...p) => { const r = f(...p); r[1] += 0.71; return r; } : f);   // links andere Stelle des Stoffs als rechts
const bahn = (teil) => { const S = teil[teil.length - 1]; return teil === 'chest' ? BAHN.chest : /^(arm|fore)/.test(teil) ? versetzt((x, y, z) => BAHN.arm(x, y, z, S), S) : teil === 'hips' ? (x, y, z, m) => versetzt((...p) => BAHN.bein(...p, m < 0 ? 'L' : 'R'), m < 0 ? 'L' : 'R')(x, y, z) : versetzt((x, y, z) => BAHN.bein(x, y, z, S), S); };

/** Mit Stoffsimulation gerechnete Kleidung (tools/blender/stoff.py) liegt in stoff.bin, der Rest dort, wo er geformt wurde */
const GERECHNET = new Set(['jacke', 'dienst', 'hose', 'hoseZ', 'oberhemd', 'sakko']), quelle = (name, datei) => (GERECHNET.has(name) ? 'stoff' : datei);
const schnitte = new Map(), stuecke = new Map(), _c = new THREE.Color();
/** Stück der Kleidung für eine Baugruppe als lose Dreiecke in deren Koordinaten (wie formPiece in body.js). name = Form in anzug.bin, o.c/o.r = Farbe und Rauheit (Ausrüstung), sonst Uniformstoff */
export function kleidung(FF, name, teil, lod, o = {}) {
  const key = [name, teil, lod, o.c, o.r, o.binde, o.file].join(); let g = stuecke.get(key); if (g) return g;
  const S = teil[teil.length - 1], mir = name === 'stiefel' && S === 'L', k2 = name + lod + mir, D = quelle(name, o.file || 'anzug'), weit = (FF.meta(D, name) || {}).uv || 0; if (!schnitte.has(k2)) schnitte.set(k2, SCHNITT[o.file ? 'hemd' : name](lose(FF.raw(D, name, lod), mir, weit || 1), S));
  const A = schnitte.get(k2)[o.binde ? 'binde' + S : teil], n = A.length / ST, B = BIND[teil], p = new Float32Array(n * 3), q = new Float32Array(n * 3), uv = new Float32Array(n * 2), w = new Float32Array(n).fill(1), col = o.c === undefined ? null : new Float32Array(n * 4), f = bahn(teil); if (col) _c.set(o.c);
  const I = { R: B.R, t: [0, 0, 0] };
  for (let t = 0; t < n; t += 3) {
    const m = A[t * ST] + A[(t + 1) * ST] + A[(t + 2) * ST], U = []; let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < 3; k++) {
      const i = t + k, a = i * ST; p.set(her(B, A[a], A[a + 1], A[a + 2]), i * 3); q.set(her(I, A[a + 3], A[a + 4], A[a + 5]), i * 3); nx += A[a + 3]; ny += A[a + 4]; nz += A[a + 5];
      if (col) { const h = 1 + 0.35 * (o.w ?? 1) * A[a + 6]; col[i * 4] = min(1, _c.r * h); col[i * 4 + 1] = min(1, _c.g * h); col[i * 4 + 2] = min(1, _c.b * h); col[i * 4 + 3] = o.r ?? 0.86; } else if (weit) { uv[i * 2] = A[a + 7]; uv[i * 2 + 1] = A[a + 8]; } else U.push(f(A[a], A[a + 1], A[a + 2], m));
    }
    if (col) { const ax = abs(nx), ay = abs(ny), az = abs(nz); for (let k = 0; k < 3; k++) { const i = t + k; uv[i * 2] = (ax > ay && ax > az ? p[i * 3 + 2] : p[i * 3]) / 0.28; uv[i * 2 + 1] = (ay >= ax && ay >= az ? p[i * 3 + 2] : p[i * 3 + 1]) / 0.28; } } else if (!weit) {
      const r = U[0][2], mx = max(U[0][0], U[1][0], U[2][0]); for (let k = 0; k < 3; k++) { let u = U[k][0]; while (mx - u > r * 0.5) u += r; uv[(t + k) * 2] = u; uv[(t + k) * 2 + 1] = U[k][1]; } }   // eine Bahn schließt sich nach r Kacheln
  }
  if (o.file) for (let i = 0; i < n; i++) w[i] = A[i * ST + 6];   // Oberteile werden erst danach bemalt (zombiekoerper.js teil): Abnutzung mitgeben, die Bindung kommt dort dazu
  g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', p, 3], ['normal', q, 3], ['uv', uv, 2], [o.file ? 'wear' : 'weich', w, 1]]) g.setAttribute(k, new THREE.BufferAttribute(a, s)); if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  stuecke.set(key, g); return g;
}

// ---------------------------------------------------------------- Bindehaltung
/** Lage einer Baugruppe in der Bindehaltung; unbekannte Teile (eigene Wesen) bekommen einen eigenen Platz weit weg, damit sich Wunden nicht überlagern */
export const bindung = (teil, i = 0) => BIND[teil] || { R: BIND.hips.R, t: [4 + i * 3, 0, 0] };
/** Geometrie einer Baugruppe in die Bindehaltung setzen und binden. b = Nummer der Baugruppe unter den Knochen */
export function gebunden(geo, teil, b) {
  const n = geo.attributes.position.count, P = geo.attributes.position, N = geo.attributes.normal, w = geo.attributes.weich, B = bindung(teil, b), p = new Float32Array(n * 3), q = new Float32Array(n * 3), I = new Uint8Array(n * 4), W = new Uint8Array(n * 4), kennt = !!BIND[teil];
  for (let i = 0; i < n; i++) {
    const h = hin(B, P.getX(i), P.getY(i), P.getZ(i)); p.set(h, i * 3); q.set(dreh(B, N.getX(i), N.getY(i), N.getZ(i)), i * 3); const a = w && kennt ? w.getX(i) : 0;
    if (a > 0) gewichte(teil, h[0], h[1], h[2], I, W, i * 4, a); else { I[i * 4] = b; W[i * 4] = 255; } I[i * 4 + 3] = b;
  }
  const g = new THREE.BufferGeometry(); for (const k of Object.keys(geo.attributes)) if (k !== 'weich') g.setAttribute(k, geo.attributes[k]); if (geo.index) g.setIndex(geo.index);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); return g;
}

// ---------------------------------------------------------------- Schnittflächen abgetrennter Glieder
const STUMPF = new Map();
/** Wunde genau in der Trennlinie des Stoffs: eine unebene Fläche, die den Schnitt des Gelenks verschließt (Stoffrand, Fett, Muskel, Knochen).
 *  teil = Baugruppe, an der sie sitzt. Ergebnis in deren Koordinaten: { geo, mitte, r } */
export function stumpf(FF, gelenk, teil) {
  const key = gelenk + teil; let q = STUMPF.get(key); if (q) return q;
  const A = lose(FF.raw('stoff', /^(schulter|ellbogen)/.test(gelenk) ? 'jacke' : 'hose', false)), f = GRENZE[gelenk], [, , kind] = GELENKE.find((g) => g[0] === gelenk), P = PUNKT[gelenk], n = dreh(BIND[kind], 0, -1, 0), aussen = teil === kind ? -1 : 1, weit = /^huefte/.test(gelenk) ? 0.2 : /^schulter/.test(gelenk) ? 0.24 : 0.14, NB = 40;
  let u = [n[1], -n[0], 0], l = hypot(u[0], u[1]); u = u.map((v) => v / l); const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], S = [];
  for (let t = 0; t < A.length; t += ST * 3) {
    const e = []; for (let k = 0; k < 3; k++) { const a = t + k * ST, b = t + ((k + 1) % 3) * ST, fa = f(A[a], A[a + 1], A[a + 2]), fb = f(A[b], A[b + 1], A[b + 2]); if ((fa > 0) === (fb > 0)) continue; const m = fa / (fa - fb); e.push([0, 1, 2].map((i) => A[a + i] + (A[b + i] - A[a + i]) * m)); }
    if (e.length === 2 && hypot(e[0][0] - P[0], e[0][1] - P[1], e[0][2] - P[2]) < weit) S.push(e);
  }
  const C = [0, 0, 0]; let sum = 0; for (const [a, b] of S) { const g = hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); sum += g; for (let i = 0; i < 3; i++) C[i] += (a[i] + b[i]) / 2 * g; } for (let i = 0; i < 3; i++) C[i] /= sum || 1;
  const E = new Array(NB).fill(null), R = new Float32Array(NB), pol = (p) => { const d = [p[0] - C[0], p[1] - C[1], p[2] - C[2]], a = d[0] * u[0] + d[1] * u[1] + d[2] * u[2], b = d[0] * w[0] + d[1] * w[1] + d[2] * w[2]; return [((Math.atan2(b, a) / (PI * 2) + 1) % 1) * NB, hypot(a, b)]; };
  for (const [a, b] of S) for (let i = 0; i <= 8; i++) { const p = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * i / 8), [g, r] = pol(p), j = Math.floor(g) % NB; if (r > R[j]) { R[j] = r; E[j] = p; } }
  for (let j = 0; j < NB; j++) if (!E[j]) { let a = 1, b = 1; while (a < NB && !R[(j - a + NB) % NB]) a++; while (b < NB && !R[(j + b) % NB]) b++; const p = E[(j - a + NB) % NB], q2 = E[(j + b) % NB]; if (p && q2) E[j] = p.map((v, k) => v + (q2[k] - v) * a / (a + b)); }
  const mr = R.reduce((a, b) => a + b, 0) / NB || 0.05, B = BIND[teil], F = wundflaeche(E.map((e) => e || C), C, n.map((v) => v * aussen), u, w, mr, { knochen: /^huefte/.test(gelenk) ? 0.0165 : /^knie/.test(gelenk) ? 0.0155 : 0.0118, zwei: /^(ellbogen|knie)/.test(gelenk), seed: gelenk.length * 7 + (aussen > 0 ? 3 : 0) + (gelenk.endsWith('R') ? 11 : 0) }), pos = [], col = F.col, idx = F.idx;
  for (let i = 0; i < F.pos.length; i += 3) pos.push(...her(B, F.pos[i], F.pos[i + 1], F.pos[i + 2]));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  STUMPF.set(key, (q = { geo, mitte: new THREE.Vector3(...her(B, ...C)), r: mr })); return q;
}
