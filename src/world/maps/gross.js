import * as THREE from 'three';
import { distToSeg, makeRng, makeNoise, MAT, sandbagFort } from './common.js';
import { meshShape } from '../physics.js';
import { SURF } from '../surface.js';
import { turmhelm, schallladen } from '../haus.js';
import { smoothstep, clamp } from '../../core/utils.js';

// Werkzeug für die großen Karten (Battle Royale): Straßennetz mit weich trassierten Höhen, eingeebnete Bauplätze, Hausplanung,
// dazu größere Bauwerke (Betonbrücke, Staumauer, Burg, Ruinen, Ölpumpe …). Reihenfolge: landschaft() → Orte, Plätze, Straßen → trassieren() → createWorld → bauen.
const LAUF = { bullet: false, sight: false };

/** roh(x, z): Naturgelände; nach(x, z, y): letzter Eingriff nach Plätzen und Straßen (Flussbett, Seebecken) */
export function landschaft({ size = 800, seed = 1, roh, nach = null }) {
  const H = size / 2, C = 2, N = size / C + 1, rng = makeRng(seed), noise = makeNoise(seed), pads = [], strassen = [], haeuser = [], orte = [], bruecken = [];
  const rD = new Float32Array(N * N).fill(99), rH = new Float32Array(N * N), rT = new Uint8Array(N * N), rB = new Float32Array(N * N);
  const L = { size, H, rng, noise, pads, strassen, haeuser, orte, bruecken };
  L.ort = (name, x, z, r, loot, o = {}) => { const p = { name, x, z, r, loot, ...o }; orte.push(p); return p; };
  L.beiOrt = (name) => orte.find((p) => p.name === name);
  /** lokales Koordinatensystem: p(lx, lz) → [x, z] */
  L.rahmen = (x, z, yaw = 0) => { const c = Math.cos(yaw), s = Math.sin(yaw); const f = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c]; f.yaw = yaw; return f; };

  // ---------------------------------------------------------------- Plätze (gedrehte Rechtecke oder Kreise)
  L.pad = (o) => { o.fall ??= 14; o.h ??= roh(o.x, o.z); o.c = Math.cos(o.yaw || 0); o.s = Math.sin(o.yaw || 0); o.R = (o.r ?? Math.hypot(o.w, o.d) / 2) + o.fall; pads.push(o); return o; };
  const padD = (f, x, z) => { if (f.r) return Math.hypot(x - f.x, z - f.z) - f.r; const dx = x - f.x, dz = z - f.z; return Math.max(Math.abs(dx * f.c - dz * f.s) - f.w / 2, Math.abs(dx * f.s + dz * f.c) - f.d / 2); };
  /** Einfluss der Plätze an der Stelle: [Höhe, Anteil 0…1] */
  const geebnet = (x, z) => { let y = roh(x, z), k = 0; for (const f of pads) { if (Math.abs(x - f.x) > f.R || Math.abs(z - f.z) > f.R) continue; const d = padD(f, x, z); if (d >= f.fall) continue; if (d <= 0) { y = f.h; k = 1; } else { const t = 1 - smoothstep(0, f.fall, d); y += (f.h - y) * t; k = Math.max(k, t); } } return [y, k]; };
  L.imPlatz = (x, z, rand = 0) => pads.some((f) => Math.abs(x - f.x) < f.R + rand && Math.abs(z - f.z) < f.R + rand && padD(f, x, z) < rand);

  // ---------------------------------------------------------------- Straßen: 0 Asphalt, 1 Schotter, 2 Gleis
  /** p: Stützpunkte [x, z, Höhe?]; gerade: ohne Rundung (Stadtraster); b: halbe Fahrbahnbreite; bruecke: { x, z, L, y } wird ausgespart */
  L.strasse = (t, p, o = {}) => {
    const P = [];
    if (o.gerade || p.length < 3) for (let i = 0; i < p.length - 1; i++) { const [ax, az, ah] = p[i], [bx, bz] = p[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 5)); for (let k = 0; k < n; k++) P.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n, k ? undefined : ah]); }
    else { const kurve = new THREE.CatmullRomCurve3(p.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); for (let i = 0; i < p.length - 1; i++) { const n = Math.max(1, Math.round(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) / 5)); for (let k = 0; k < n; k++) { const v = kurve.getPoint((i + k / n) / (p.length - 1)); P.push([v.x, v.z, k ? undefined : p[i][2]]); } } }
    P.push(p[p.length - 1].slice()); const s = { t, p: P, b: o.b ?? (t === 0 ? 3.6 : t === 1 ? 2.2 : 2.6), bruecke: o.bruecke || null, masten: o.masten }; strassen.push(s); if (s.bruecke) bruecken.push(s.bruecke); return s;
  };
  const aufBruecke = (s, x, z, e = 0) => s.bruecke && Math.hypot(x - s.bruecke.x, z - s.bruecke.z) < s.bruecke.L / 2 + e;
  const raster = (s) => {
    const E = 18; for (let i = 0; i < s.p.length - 1; i++) {
      const [ax, az, ah] = s.p[i], [bx, bz, bh] = s.p[i + 1]; if (aufBruecke(s, (ax + bx) / 2, (az + bz) / 2, -1)) continue;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - E + H) / C)), i1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx) + E + H) / C)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - E + H) / C)), j1 = Math.min(N - 1, Math.ceil((Math.max(az, bz) + E + H) / C)), ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
      for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const x = -H + k * C, z = -H + j * C, t = clamp(((x - ax) * ex + (z - az) * ez) / l2, 0, 1), d = Math.hypot(x - ax - ex * t, z - az - ez * t), q = j * N + k; if (d - s.b < rD[q] - rB[q]) { rD[q] = d; rH[q] = ah + (bh - ah) * t; rT[q] = s.t; rB[q] = s.b; } }
    }
  };
  const lin = (A, x, z) => { const gx = clamp((x + H) / C, 0, N - 1.001), gz = clamp((z + H) / C, 0, N - 1.001), i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, k = j * N + i; return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + N] * (1 - u) + A[k + N + 1] * u) * v; };
  const zelle = (x, z) => clamp(Math.round((z + H) / C), 0, N - 1) * N + clamp(Math.round((x + H) / C), 0, N - 1);
  L.roadD = (x, z) => lin(rD, x, z); L.roadT = (x, z) => rT[zelle(x, z)];
  /** Höhenverlauf der Straßen glätten (an Plätzen, Brücken und Einmündungen festgehalten) und ins Raster schreiben; danach ist L.hoehe gültig */
  L.trassieren = () => {
    for (const s of strassen) {
      const n = s.p.length, y = new Float64Array(n), fest = new Uint8Array(n);
      s.p.forEach(([x, z, h], i) => { const [g, k] = geebnet(x, z), q = zelle(x, z); y[i] = g; if (h !== undefined) { y[i] = h; fest[i] = 1; } else if (aufBruecke(s, x, z, 4)) { y[i] = s.bruecke.y; fest[i] = 1; } else if (rD[q] < 2.5) { y[i] = rH[q]; fest[i] = 1; } else if (k > 0.98) fest[i] = 1; });
      for (let r = 0; r < 60; r++) for (const v of [0, 1]) for (let i = 1 + v; i < n - 1; i += 2) if (!fest[i]) y[i] += ((y[i - 1] + y[i + 1]) / 2 - y[i]) * 0.8;
      s.p.forEach((p, i) => { p[2] = y[i]; }); raster(s);
    }
  };
  L.hoehe = (x, z) => { let [y, k] = geebnet(x, z); const d = Math.abs(x) < H + 1 && Math.abs(z) < H + 1 ? lin(rD, x, z) : 99; if (d < 18 && k < 1) { const b = rB[zelle(x, z)]; y += (lin(rH, x, z) - 0.04 - y) * (1 - smoothstep(b + 0.8, b + 10, d)) * (1 - k); } return nach ? nach(x, z, y) : y; };
  /** 1 = das Relief (relief.js) lässt die Stelle unverändert */
  L.fest = (x, z) => { const [, k] = geebnet(x, z), d = lin(rD, x, z), b = rB[zelle(x, z)]; return Math.max(k, d < 12 ? 1 - smoothstep(b + 0.5, b + 5, d) : 0); };
  /** Straßen für die Karte (Fahrspuren, Asphaltdecke), an Brücken unterbrochen */
  L.wege = () => { const R = []; for (const s of strassen) { if (s.t === 2) continue; let P = []; const ab = () => { if (P.length > 1) R.push(s.t === 0 ? { p: P, w: 3.2, art: 'asphalt', breite: s.b * 2 } : { p: P, w: 3 }); P = []; }; for (const [x, z] of s.p) { if (aufBruecke(s, x, z, -2)) ab(); else P.push([x, z]); } ab(); } return R; };

  // ---------------------------------------------------------------- Häuser planen
  L.passt = (x, z, w, d, luecke = 2) => haeuser.every((h) => Math.hypot(h.x - x, h.z - z) > (Math.hypot(h.w, h.d) + Math.hypot(w, d)) / 2 + luecke);
  L.haus = (x, z, w, d, yaw, o = {}, eben = false) => { const h = { x, z, w, d, yaw, o }; haeuser.push(h); if (eben) L.pad({ x, z, w: w + 4, d: d + 4, yaw, fall: 8 }); return h; };
  /** Häuserzeile beiderseits einer geraden Straße; art(rng) → { w, d, o }; frei(x, z) = hier nicht */
  L.zeile = (ax, az, bx, bz, art, { schritt = 16, ab = 5.2, luecke = 1.6, frei = null, seiten = [-1, 1] } = {}) => {
    const l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, n = Math.floor(l / schritt);
    for (let i = 0; i <= n; i++) for (const sd of seiten) { const { w, d, o } = art(rng), t = (i + 0.5) / (n + 1) * l + rng.range(-1.2, 1.2), off = ab + d / 2 + rng.range(0, 1), x = ax + ux * t - uz * off * sd, z = az + uz * t + ux * off * sd; if ((frei && frei(x, z)) || !L.passt(x, z, w, d, luecke)) continue; L.haus(x, z, w, d, Math.atan2(uz * sd, -ux * sd) + rng.range(-0.03, 0.03), o); }
  };
  /** Häuser im Ring um einen Platz, Front zur Mitte */
  L.ring = (cx, cz, n, r0, r1, art, { eben = true, luecke = 3, frei = null, start = 0.3 } = {}) => { for (let i = 0; i < n; i++) { const { w, d, o } = art(rng), a = i / n * Math.PI * 2 + start, r = rng.range(r0, r1), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if ((frei && frei(x, z)) || L.roadD(x, z) < 3 + Math.hypot(w, d) / 2 || !L.passt(x, z, w, d, luecke)) continue; L.haus(x, z, w, d, Math.atan2(-Math.cos(a), -Math.sin(a)), o, eben); } };
  return L;
}

/** Spitzhelm mit Ziegeln auf einen Turm setzen: Kantenlänge w samt Überstand, Höhe h */
export function turmdach(b, x, y, z, yaw, w, h, farbe) { b.requisite(turmhelm(`helm:${w}:${h}:${farbe}`, { b: w, h, farbe }), x, z, yaw, null, y); }
/** Schallläden an allen vier Seiten eines Turms; r = halbe Kantenlänge */
export function schallfenster(b, x, y, z, yaw, r, w = 1.25, h = 2.1) { const k = schallladen(`schall:${w}:${h}`, { b: w, h }); for (let i = 0; i < 4; i++) { const a = yaw + i * Math.PI / 2; b.requisite(k, x + Math.sin(a) * r, z + Math.cos(a) * r, a, null, y); } }

/** Kirche: Langhaus mit Turm hinter dem Chor (Spitzhelm, Schallöffnungen, Kreuz) */
export function kirche(b, x0, z0, w, d, yaw, o = {}) {
  b.house(x0, z0, w, d, yaw, o); const s = Math.sin(yaw), c0 = Math.cos(yaw), v = -d / 2 - 2.3, x = x0 + v * s, z = z0 + v * c0, y = b.ground(x, z) - 0.2, c = o.color ?? 0xe6dfcf, T = o.turm ?? 15, M = o.mat ?? MAT.brick;
  b.box(x, y, z, 4.4, T, 4.4, yaw, c, M); b.box(x, y + T, z, 4.8, 0.35, 4.8, yaw, 0x8d897f, MAT.stone, { collide: false }); turmdach(b, x, y + T + 0.35, z, yaw, 5.0, 6.4, o.roof ?? 0x5c5048); schallfenster(b, x, y + T - 3.4, z, yaw, 2.2); b.belegt.push([x, z, 3.2]);
  const kr = { collide: false }; b.box(x, y + T + 6.7, z, 0.08, 1.3, 0.08, yaw, 0x2b2b2c, MAT.metal, kr); b.box(x, y + T + 7.45, z, 0.7, 0.08, 0.08, yaw, 0x2b2b2c, MAT.metal, kr);
}
/** geplante Häuser bauen (o.kirche: Turm mit Spitzhelm dazu) */
export function baueHaeuser(L, b) { for (const h of L.haeuser) (h.o.kirche ? kirche(b, h.x, h.z, h.w, h.d, h.yaw, h.o) : b.house(h.x, h.z, h.w, h.d, h.yaw, h.o)); }

/** Freistehender Körper: sichtbar und für Geschosse dieselbe Form */
export function koerper(b, g, farbe, mat, { surf = -1, yaw = 0, flach = false, sicht = false, jitter = 0.03 } = {}) { b.world.addMesh(meshShape(g), mat, { sight: sicht }).genau = true; b.add(g, farbe, jitter, true, surf, yaw, flach); }
const lauf = (b, x, y, z, w, h, d, yaw = 0, mat = MAT.concrete) => b.world.addBox(x, y, z, w, h, d, yaw, mat, LAUF);

/** Betonbrücke: Mitte (x, z), Fahrbahn auf Höhe y, Länge L längs yaw (lokale x-Achse), Breite W. o: { pfeiler, farbe, asphalt } */
export function betonbruecke(b, { x, z, yaw, L, W, y }, { pfeiler = 1, farbe = 0xa9a69c, asphalt = true, stein = false } = {}) {
  const f = b.frame(x, z, yaw, y), M = stein ? MAT.stone : MAT.concrete;
  f.box(0, -0.95, 0, L, 0.9, W, farbe, M); if (asphalt) f.box(0, -0.05, 0, L - 0.02, 0.065, W - 1.7, 0x55544f, MAT.concrete, { surf: SURF.asphalt, collide: false }); else f.box(0, -0.05, 0, L - 0.02, 0.06, W - 1.7, 0x8f8a7d, MAT.stone, { surf: SURF.paving, collide: false });
  for (const s of [-1, 1]) { f.box(0, -0.05, s * (W / 2 - 0.43), L, 0.19, 0.84, 0xb5b2a8, M); f.box(0, -1.15, s * (W / 2 - 0.3), L, 0.22, 0.5, farbe, M, { collide: false });
    if (stein) { f.box(0, 0.14, s * (W / 2 - 0.2), L, 0.82, 0.38, farbe, M); f.box(0, 0.96, s * (W / 2 - 0.2), L, 0.12, 0.5, 0x9a968a, M); } else { const n = Math.round(L / 2); for (let i = 0; i <= n; i++) f.box(-L / 2 + 0.12 + (L - 0.24) * i / n, 0.14, s * (W / 2 - 0.12), 0.1, 0.92, 0.1, 0x8f9496, MAT.metal, { collide: false }); for (const h of [0.5, 0.78, 1.04]) f.box(0, h, s * (W / 2 - 0.12), L, h > 1 ? 0.07 : 0.045, h > 1 ? 0.1 : 0.05, 0x9aa0a2, MAT.metal, { collide: false }); const [u, v] = f.p(0, s * (W / 2 - 0.12)); lauf(b, u, y, v, L, 1.1, 0.14, yaw, MAT.metal); }
    const [u, v] = f.p(0, s * (W / 2 - 0.3)); b.coverSpots.push({ x: u, z: v, r: L / 2, h: 1, wall: true, yaw: yaw + Math.PI / 2 }); }
  for (const e of [-1, 1]) { const [u, v] = f.p(e * (L / 2 + 0.6), 0), g = Math.min(...[-1, 0, 1].map((s) => b.ground(...f.p(e * (L / 2 - 1), s * W / 2)))) - 0.8; b.box(u, g, v, 2.6, y - 0.06 - g, W + 0.7, yaw, farbe, M); for (const s of [-1, 1]) { const [p, q] = f.p(e * (L / 2 + 0.7), s * (W / 2 - 0.1)); b.box(p, y - 0.06, q, 1.1, 1.35, 0.55, yaw, farbe, M); } }
  for (let i = 1; i <= pfeiler; i++) { const lx = -L / 2 + L * i / (pfeiler + 1), [u, v] = f.p(lx, 0), g = b.ground(u, v) - 0.6; b.box(u, g, v, stein ? 1.8 : 1.1, y - 1.05 - g, W * 0.72, yaw, farbe, M); f.box(lx, -1.45, 0, stein ? 2.3 : 1.7, 0.5, W * 0.9, farbe, M, { collide: false }); for (const s of [-1, 1]) { const [p, q] = f.p(lx, s * W * 0.36); b.cyl(p, g, q, stein ? 0.9 : 0.55, y - 1.05 - g, farbe, 14, M); } }
}

/** Staumauer als Bogen von (x0, z0) nach (x1, z1); bogen: Stich zur Wasserseite; krone: Höhe; seite: +1, wenn die Luftseite bei +z liegt */
export function staumauer(b, x0, z0, x1, z1, bogen, krone, seite = 1) {
  const n = 22, P = [], l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l, nx = -uz * seite, nz = ux * seite;   // n zeigt zur Luftseite
  for (let i = 0; i <= n; i++) { const t = i / n, s = 4 * t * (1 - t) * bogen, x = x0 + ux * l * t - nx * s, z = z0 + uz * l * t - nz * s; P.push([x, z]); }
  const R = P.map((p, i) => { const a = P[Math.max(0, i - 1)], c = P[Math.min(n, i + 1)], dx = c[0] - a[0], dz = c[1] - a[1], q = Math.hypot(dx, dz); return [-dz / q * seite, dx / q * seite]; });
  const fuss = P.map(([x, z], i) => { let g = b.ground(x, z); for (const o of [-3, 3, 7, 11, 14]) g = Math.min(g, b.ground(x + R[i][0] * o, z + R[i][1] * o)); return g - 1.5; }), aussen = (h) => 3 + h * 0.42, pos = [];
  const pt = (i, o, y) => [P[i][0] + R[i][0] * o, y, P[i][1] + R[i][1] * o], tri = (a, c, d) => (seite > 0 ? pos.push(...a, ...d, ...c) : pos.push(...a, ...c, ...d)), quad = (a, c, d, e) => { tri(a, c, d); tri(a, d, e); };
  const S = 5, prof = (i) => { const H = krone - fuss[i], o = [pt(i, -3, krone), pt(i, 3, krone)]; for (let k = 1; k <= S; k++) o.push(pt(i, aussen(H * k / S), krone - H * k / S)); o.push(pt(i, -3, fuss[i])); return o; };
  const Q = P.map((_, i) => prof(i)); for (let i = 0; i < n; i++) for (let k = 0; k < Q[0].length; k++) { const m = (k + 1) % Q[0].length; quad(Q[i][k], Q[i + 1][k], Q[i + 1][m], Q[i][m]); }
  for (const [i, u] of [[0, 1], [n, -1]]) for (let k = 1; k < Q[0].length - 1; k++) u > 0 ? tri(Q[i][0], Q[i][k], Q[i][k + 1]) : tri(Q[i][0], Q[i][k + 1], Q[i][k]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); koerper(b, g, 0xa8a69d, MAT.concrete, { surf: SURF.concrete, sicht: true, yaw: Math.atan2(-uz, ux) });
  for (let i = 0; i < n; i++) {
    const [ax, az] = P[i], [cx, cz] = P[i + 1], mx = (ax + cx) / 2, mz = (az + cz) / 2, L = Math.hypot(cx - ax, cz - az) + 0.35, yaw = Math.atan2(-(cz - az), cx - ax), H = krone - Math.min(fuss[i], fuss[i + 1]), q = [(R[i][0] + R[i + 1][0]) / 2, (R[i][1] + R[i + 1][1]) / 2];
    lauf(b, mx, krone - H, mz, L, H, 6, yaw); for (let k = 0; k < S; k++) { const h = H * (k + 0.5) / S, w = aussen(h) - 2, o = 2 + w / 2; if (h < 2) continue; lauf(b, mx + q[0] * o, krone - H, mz + q[1] * o, L, H - h, w, yaw); }
    for (const o of [-2.85, 2.85]) { const X = mx + q[0] * o, Z = mz + q[1] * o; b.box(X, krone, Z, L, 1.02, 0.34, yaw, 0xb4b2a8, MAT.concrete); b.box(X + q[0] * 0.02 * Math.sign(o), krone + 1.02, Z + q[1] * 0.02 * Math.sign(o), L, 0.1, 0.5, yaw, 0x9d9b92, MAT.concrete, { collide: false }); b.box(X + q[0] * 0.25 * Math.sign(o), krone - 0.75, Z + q[1] * 0.25 * Math.sign(o), L, 0.7, 0.5, yaw, 0x9d9b92, MAT.concrete, { collide: false }); b.coverSpots.push({ x: X, z: Z, r: L / 2, h: 1.05, wall: true, yaw: yaw + Math.PI / 2 }); }
    b.box(mx, krone, mz, L, 0.03, 5.3, yaw, 0x5c5b56, MAT.concrete, { surf: SURF.asphalt, collide: false, shadow: false });
    // Rippen auf der Luftseite, in der Mitte die Überlaufrinnen
    const mitte = Math.abs(i - n / 2) < 4; if (i % 2 === 0 || mitte) { const h1 = krone - fuss[i], a = pt(i, 3, krone - 1.2), e = pt(i, aussen(h1) - 0.2, fuss[i]), len = Math.hypot(a[0] - e[0], a[1] - e[1], a[2] - e[2]), rg = new THREE.BoxGeometry(mitte ? 0.7 : 0.5, len, mitte ? 2.2 : 0.7), Y = new THREE.Vector3(a[0] - e[0], a[1] - e[1], a[2] - e[2]).normalize(), X = new THREE.Vector3(-R[i][1], 0, R[i][0]), Z = new THREE.Vector3().crossVectors(X, Y); rg.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z).setPosition((a[0] + e[0]) / 2, (a[1] + e[1]) / 2, (a[2] + e[2]) / 2)); koerper(b, rg.toNonIndexed(), 0xa09e95, MAT.concrete, { surf: SURF.concrete, flach: true }); }
  }
  return { P, R, fuss, punkt: (t, o = 0) => { const q = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(q)), u = q - i; return [P[i][0] + (P[i + 1][0] - P[i][0]) * u + R[i][0] * o, P[i][1] + (P[i + 1][1] - P[i][1]) * u + R[i][1] * o]; } };
}

/** Uferlinie eines Sees: von der Mittellinie xm(z) aus nach beiden Seiten, bis das Gelände über dem Spiegel liegt */
export function seeUmriss(b, y, z0, z1, xm, weit = 160, vorn = null) {
  const li = [], re = []; for (let z = z0; z <= z1 + 0.01; z += 4) { const m = xm(z); if (b.ground(m, z) > y) continue; let a = 0, c = 0; while (a < weit && b.ground(m - a, z) < y) a += 1.5; while (c < weit && b.ground(m + c, z) < y) c += 1.5; li.push([m - a - 2.5, z]); re.push([m + c + 2.5, z]); }
  return [...li, ...(vorn || []), ...re.reverse()];
}

const zinnen = (b, x0, z0, x1, z1, y, t, farbe) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / 1.9)), yaw = Math.atan2(x1 - x0, z1 - z0); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; b.box(x0 + (x1 - x0) * u, y, z0 + (z1 - z0) * u, t, 0.95, 1.05, yaw, farbe, MAT.stone, { collide: false }); } };
/** Burgmauer mit Zinnen (lichte Höhe h über dem höchsten Punkt); tore: [{ at, w }] */
export function burgmauer(b, x0, z0, x1, z1, h, { t = 1.5, farbe = 0x8d8a80, tore = [] } = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0), teile = []; let a = 0; for (const o of [...tore].sort((p, q) => p.at - q.at)) { teile.push([a, o.at - o.w / 2, 0]); teile.push([o.at - o.w / 2, o.at + o.w / 2, 1]); a = o.at + o.w / 2; } teile.push([a, L, 0]);
  const at = (s) => [x0 + (x1 - x0) * s / L, z0 + (z1 - z0) * s / L]; let hoch = -99; for (let s = 0; s <= L; s += 2) hoch = Math.max(hoch, b.ground(...at(s))); const Y = hoch + h;
  for (const [p, q, tor] of teile) { if (q - p < 0.2) continue; const n = Math.max(1, Math.round((q - p) / 7)); for (let i = 0; i < n; i++) { const s0 = p + (q - p) * i / n, s1 = p + (q - p) * (i + 1) / n, [mx, mz] = at((s0 + s1) / 2), g = Math.min(b.ground(...at(s0)), b.ground(...at(s1)), b.ground(mx, mz)) - 0.6, un = tor ? b.ground(mx, mz) + 3.1 : g; b.box(mx, un, mz, t, Y - un, s1 - s0 + 0.02, yaw, farbe, MAT.stone); if (!tor) b.coverSpots.push({ x: mx, z: mz, r: (s1 - s0) / 2, h, wall: true, yaw }); } }
  zinnen(b, x0, z0, x1, z1, Y, t * 0.42, farbe); return Y;
}
/** Runder Burgturm mit Kranz und Kegeldach oder Zinnen */
export function burgturm(b, x, z, r, h, { farbe = 0x8d8a80, dach = 0 } = {}) {
  const y = Math.min(b.ground(x, z), b.ground(x + r, z), b.ground(x - r, z), b.ground(x, z + r), b.ground(x, z - r)) - 0.6; b.cyl(x, y, z, r, h, farbe, 24, MAT.stone); b.cyl(x, y + h - 0.5, z, r + 0.05, 0.5, 0x7d7a70, 24, MAT.stone, { rTop: r + 0.4, collide: false }); b.cyl(x, y + h, z, r + 0.4, 0.5, farbe, 24, MAT.stone, { collide: false });
  if (dach) b.cyl(x, y + h + 0.5, z, r + 0.7, dach, 0x6a4034, 24, MAT.wood, { rTop: 0.04, collide: false }); else { const n = Math.round(r * 3.4); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; b.box(x + Math.cos(a) * (r + 0.16), y + h + 0.5, z + Math.sin(a) * (r + 0.16), 0.42, 0.95, 0.95, -a, farbe, MAT.stone, { collide: false }); } }
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + x, k = r + 0.015; b.box(x + Math.cos(a) * k, y + h * (0.35 + 0.16 * (i % 3)), z + Math.sin(a) * k, 0.06, 1.15, 0.16, -a, 0x1c1a18, MAT.stone, { collide: false, shadow: false }); } b.belegt.push([x, z, r + 0.6]);
}

/** Säule mit Basis, Kanneluren und Kapitell; h kleiner als 5 = abgebrochen */
export function saeule(b, x, z, h, r = 0.48, farbe = 0xcdbb98) {
  const y = b.world.groundHeight(x, z, b.ground(x, z) + 2) - 0.03, ganz = h >= 5; b.box(x, y, z, r * 2.9, 0.22, r * 2.9, 0, farbe, MAT.stone); b.cyl(x, y + 0.22, z, r * 1.32, 0.2, farbe, 18, MAT.stone, { rTop: r * 1.12, collide: false });
  const g = new THREE.CylinderGeometry(r * (ganz ? 0.85 : 0.94), r, h, 40, ganz ? 1 : 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), q = Math.hypot(p.getX(i), p.getZ(i)); if (q > 0.01) { const k = 1 - 0.055 * (0.5 + 0.5 * Math.cos(a * 20)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } if (!ganz && p.getY(i) > h / 2 - 0.01) p.setY(i, h / 2 - 0.35 * (0.5 + 0.5 * Math.sin(a * 2 + x))); } g.computeVertexNormals(); g.translate(x, y + 0.42 + h / 2, z); koerper(b, g, farbe, MAT.stone, { surf: SURF.rock }); b.world.addCyl(x, y, z, r, h + 0.4, MAT.stone, LAUF);
  if (ganz) { b.cyl(x, y + 0.42 + h, z, r * 0.88, 0.34, farbe, 18, MAT.stone, { rTop: r * 1.35, collide: false }); b.box(x, y + 0.76 + h, z, r * 3, 0.2, r * 3, 0, farbe, MAT.stone, { collide: false }); } b.coverSpots.push({ x, z, r, h: Math.min(h, 2) }); return y + 0.96 + h;
}

/** Ölpumpe (Pferdekopfpumpe) auf Betonsockel; Achse längs yaw (lokale x-Achse), stand: Stellung des Balkens −1 … 1 */
export function oelpumpe(b, x, z, yaw, stand = 0, farbe = 0x9a4a2a) {
  const y = b._tief(x, z, yaw, [[-3.4, -1], [3.4, -1], [3.4, 1], [-3.4, 1]]), F = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), dunkel = 0x35383a, V = (a) => new THREE.Vector3(...a), k = (g, M, c, s = SURF.paint) => { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(M).applyMatrix4(F); koerper(b, g, c, MAT.metal, { surf: s, flach: true }); }, I = () => new THREE.Matrix4();
  const stab = (a, e, w, d, c = farbe) => { const A = V(a), E = V(e), Y = E.clone().sub(A), l = Y.length(); Y.normalize(); const X = Math.abs(Y.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3().crossVectors(Y, new THREE.Vector3(0, 0, 1)).normalize(), Z = new THREE.Vector3().crossVectors(X, Y); k(new THREE.BoxGeometry(w, l, d), I().makeBasis(X, Y, Z).setPosition(A.add(E).multiplyScalar(0.5)), c); };
  b.box(x, y - 0.4, z, 7.4, 0.75, 2.3, yaw, 0xa5a196, MAT.concrete); const B = 0.35; for (const s of [-0.72, 0.72]) stab([-3.3, B + 0.12, s], [3.3, B + 0.12, s], 0.24, 0.16, dunkel);
  const top = [0.7, 4.15, 0]; for (const s of [-1, 1]) { stab([-0.5, B + 0.2, s * 0.8], [0.6, 4.05, s * 0.14], 0.18, 0.14); stab([2.0, B + 0.2, s * 0.8], [0.8, 4.05, s * 0.14], 0.18, 0.14); stab([0.1, 2.1, s * 0.5], [1.4, 2.1, s * 0.5], 0.1, 0.1); }
  const w = stand * 0.2, bk = (u, v) => [top[0] + u * Math.cos(w) - v * Math.sin(w), top[1] + 0.2 + u * Math.sin(w) + v * Math.cos(w), 0]; stab(bk(-2.9, 0), bk(2.6, 0), 0.42, 0.2);
  { const sh = new THREE.Shape(); sh.moveTo(0, 0.45); sh.absarc(-0.95, -0.25, 1.35, 0.55, -0.62, true); sh.lineTo(0, -0.75); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.34, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -0.17); k(g, I().makeRotationZ(w).setPosition(...bk(2.55, 0)), 0xb8a03a); const [hx, hy] = bk(2.95, -0.6); stab([hx, hy, 0], [hx, B + 1.1, 0], 0.035, 0.035, 0xb0b4b4); k(new THREE.CylinderGeometry(0.1, 0.13, 1.1, 10), I().setPosition(hx, B + 0.55, 0), 0x3f5a72); k(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 12), I().setPosition(hx, B + 0.8, 0), 0x3f5a72); }
  const kr = [-2.1, 1.75], a = stand * 1.4 + 0.6, kx = kr[0] + Math.cos(a) * 0.72, ky = kr[1] + Math.sin(a) * 0.72; for (const s of [-0.62, 0.62]) { stab([kr[0] - Math.cos(a) * 1.15, kr[1] - Math.sin(a) * 1.15, s], [kx, ky, s], 0.3, 0.12, dunkel); k(new THREE.CylinderGeometry(0.62, 0.62, 0.16, 18, 1, false, 0, Math.PI), I().makeRotationX(Math.PI / 2).premultiply(I().makeRotationZ(a)).setPosition(kr[0] - Math.cos(a) * 0.8, kr[1] - Math.sin(a) * 0.8, s * 1.02), farbe); stab([kx, ky, s], [bk(-2.8, 0)[0], bk(-2.8, 0)[1], s * 0.4], 0.09, 0.07, dunkel); }
  k(new THREE.BoxGeometry(1.0, 1.15, 0.85), I().setPosition(kr[0], B + 0.85, 0), 0x4a5e52); k(new THREE.CylinderGeometry(0.33, 0.33, 0.8, 14), I().makeRotationZ(Math.PI / 2).setPosition(-3.15, B + 0.62, 0), 0x3d5a78); lauf(b, x, y, z, 7.0, 1.9, 1.7, yaw, MAT.metal); b.coverSpots.push({ x, z, r: 3.4, h: 1.6, wall: true, yaw: yaw + Math.PI / 2 }); b.belegt.push([x, z, 4]);
}

/** Destillationskolonne oder Silo mit Ringen, Leiter und Bühnen */
export function kolonne(b, x, z, r, h, farbe = 0xb9bcc0, buehnen = 2) {
  const y = b.ground(x, z) - 0.1; b.cyl(x, y, z, r + 0.35, 0.5, 0xa5a196, 20, MAT.concrete); b.cyl(x, y + 0.5, z, r, h, farbe, 24, MAT.sheet); b.cyl(x, y + 0.5 + h, z, r, r * 0.7, farbe, 24, MAT.sheet, { rTop: r * 0.25, collide: false });
  for (let i = 1; i < h / 2.4; i++) b.cyl(x, y + 0.5 + i * 2.4, z, r + 0.045, 0.09, 0x8f9396, 24, MAT.metal, { collide: false }); for (let i = 1; i <= buehnen; i++) b.galerie(x, y + 0.5 + h * i / (buehnen + 0.35), z, r, 0.95);
  for (const s of [-0.22, 0.22]) b.box(x + s, y + 0.3, z + r + 0.16, 0.05, h, 0.05, 0, 0x7a7e80, MAT.metal, { collide: false }); for (let i = 0; i < h / 0.6; i++) b.box(x, y + 0.6 + i * 0.6, z + r + 0.16, 0.44, 0.035, 0.035, 0, 0x7a7e80, MAT.metal, { collide: false, shadow: false }); b.belegt.push([x, z, r + 1]);
}

/** Tankstelle: Dach mit Zapfsäulen, Laden dahinter, Gas und Fahrzeuge. Der Platz sollte eben sein (Radius ~16) */
export function tankstelle(b, x, z, yaw, farbe = 0x9c2c22, lehm = false) {
  const f = b.frame(x, z, yaw, 0), y = b.ground(x, z) - 0.02, D = f.p(0, 6); b.tankdach(D[0], y, D[1], yaw, 12, 8, 4.4, [[-4.8, -3], [4.8, -3], [-4.8, 3], [4.8, 3]], farbe); for (const u of [-2.6, 2.6]) { const [p, q] = f.p(u, 6); b.zapfsaeule(p, y, q, yaw + Math.PI / 2, farbe); }
  b.house(...f.p(0, -5), 10, 6.5, yaw, { flat: true, h: 3.1, color: lehm ? 0xe2d3b4 : 0xe2ddd0, roof: farbe, mat: lehm ? MAT.adobe : MAT.brick, doors: ['front', 'left'], raum: ['laden', 'lager'] }); const C = (u, v, a, c, t) => b.car(...f.p(u, v), yaw + a, c, t);
  C(-2.6, 8.6, Math.PI / 2, 0x2f5a8a, 'limousine'); C(10, 0, 0.3, 0xc9a23a); C(-10.5, 2, -0.4, 0x5d7a3a); b.gastank(...f.p(9, -6), yaw + 0.05); b.gasgestell(...f.p(6.4, -3.2), yaw + Math.PI / 2); for (const [u, v] of [[-7, -3], [-7.7, -3.4], [-7.2, -4]]) b.barrel(...f.p(u, v), 0x8a3d3d);
  { const [p, q] = f.p(-9.5, 11); b.cyl(p, y, q, 0.13, 6.8, 0xc4c6c6, 12, MAT.metal); b.box(p, y + 5.4, q, 2.3, 1.5, 0.24, yaw + 0.3, farbe, MAT.sheet, { collide: false }); b.box(p, y + 4.5, q, 1.9, 0.75, 0.2, yaw + 0.3, 0xe6e4da, MAT.sheet, { collide: false }); }
}

/** Landeplatz: 16 Betonplatten mit Fugen, darauf H und Kreis aufgemalt */
export function landeplatz(b, x, z, yaw) {
  const H = b.frame(x, z, yaw, b.ground(x, z)), W = 0xd6d2c2, T = [0x77746b, 0x6e6b63, 0x7d7a71, 0x726f68];
  for (let i = 0; i < 16; i++) H.box((i % 4 - 1.5) * 3.2, -0.09, (Math.floor(i / 4) - 1.5) * 3.2, 3.17, 0.12, 3.17, T[(i * 7 + (i >> 2)) % 4], MAT.concrete, { collide: false, shadow: false });
  for (const u of [-1.35, 1.35]) b.markierung(...H.p(u, -2.4), ...H.p(u, 2.4), 0.55, W, null, 0.036);
  b.markierung(...H.p(-1.08, 0), ...H.p(1.08, 0), 0.55, W, null, 0.036); b.ring(x, z, 5.2, 0.32, W, 0.036); b.ring(x, z, 5.95, 0.14, 0xc8a23a, 0.036);
}

/** Militärlager: Schutzkörbe als Ringmauer mit zwei Toren, Zelte, Container, Wachtürme, Fahrzeuge, Landeplatz. w × d in m */
export function lager(b, L, x, z, yaw, w, d, { tuch = null, farbe = 0x4f5a3a, haeuser = true } = {}) {
  const f = L.rahmen(x, z, yaw), R = L.rng, W = w / 2, D = d / 2, reihe = (x0, z0, x1, z1) => { const n = Math.floor(Math.hypot(x1 - x0, z1 - z0) / 1.14), a = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i <= n; i++) { const [p, q] = f(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n); b.ding('korb', p, q, yaw + a, 0xffffff, { mat: MAT.dirt, deckung: i % 3 === 1, sicht: true, neigen: false, schutz: false }); } };
  reihe(-W, -D, W, -D); reihe(-W, D, -4, D); reihe(4, D, W, D); reihe(-W, -D + 1.2, -W, D - 1.2); reihe(W, -D + 1.2, W, -4); reihe(W, 4, W, D - 1.2); void tuch;
  for (const [u, v, a] of [[-W + 4, -D + 4, -Math.PI * 0.75], [W - 4, -D + 4, Math.PI * 0.75], [W - 4, D - 4, Math.PI * 0.25]]) b.platform(...f(u, v), yaw + a, 2.6, 3.4);
  for (let i = 0; i < 6; i++) b.zelt(...f(-W + 12 + (i % 3) * 5.4, -D + 7 + Math.floor(i / 3) * 8.5), yaw);
  if (haeuser) { b.house(...f(W - 13, -D + 9), 14, 7, yaw, { flat: true, h: 3.1, color: 0xa8a48e, roof: 0x8a8772, mat: MAT.concrete, doors: ['front', 'left'], raum: ['wache', 'buero'] }); b.house(...f(-W + 12, D - 10), 12, 8, yaw + Math.PI, { flat: true, h: 3.0, color: 0x9c9a86, roof: 0x7f7d6a, mat: MAT.concrete, doors: ['front', 'back'], raum: ['wache', 'wache'] }); }
  for (const [u, v, a, c, s] of [[W - 6, 9, 0, farbe, 1], [W - 6, 16, 0, 0x6b6652, 2], [W - 18, 1.5, Math.PI / 2, 0x5a5f4a, 1]]) if (Math.abs(v) < D - 5) b.container(...f(u, v), yaw + a, c, s);
  for (const [u, v, a] of [[3, -5, 0.1], [6.4, -5, 0.04], [9.8, -5, -0.05], [-W + 8, 3, 1.4]]) b.car(...f(u, v), yaw + a, farbe, 'gelaende'); b.car(...f(-W + 9, 9), yaw + 1.5, farbe, 'transporter');
  { const [p, q] = f(-6, D - 13 > 6 ? 9 : 4), y = b.ground(p, q); landeplatz(b, p, q, yaw); b.heli(p, q, yaw + 0.5, new THREE.Color(farbe).multiplyScalar(0.62).getHex()); }
  sandbagFort(b, ...f(0, D + 8), 3.8, -yaw, 1); b.sandbags(...f(W + 7, 0), 4, yaw + Math.PI / 2, 1); b.schranke(...f(-3.8, D), 7.4, yaw); b.fahnenmast(...f(6, D - 5), 9, 1.7, 1.1, farbe, 0.3); b.gasgestell(...f(W - 13, -D + 15), yaw);
  for (let i = 0; i < 12; i++) b.crate(...f(R.range(-W + 5, W - 5), R.range(-D + 5, D - 5)), R.range(0.9, 1.25), R() * 3); for (let i = 0; i < 7; i++) b.barrel(...f(R.range(-W + 5, W - 5), R.range(-D + 5, D - 5)), R.pick([0x4f5a3a, 0x8a3d3d, 0x3d6a8a])); for (const [u, v] of [[-2, -D + 8], [-2, -D + 16], [W - 22, 6]]) for (let k = 0; k < 3; k++) b.ding('munikiste', ...f(u + k * 0.9, v + (k % 2) * 0.5), yaw + R(), 0xffffff, { mat: MAT.wood, fest: false });
}

/** Rollbahn mit Markierung, Hallen, Kontrollturm und Vorfeld auf ebenem Platz; Bahn längs der lokalen z-Achse, Vorfeld bei −x. l: halbe Länge */
export function flugplatz(b, L, x, z, yaw, l, { halle = 0x8a9aa0 } = {}) {
  const f = L.rahmen(x, z, yaw), y = b.ground(x, z), R = L.rng, M = (u, v, w, d) => b.markierung(...f(u, v - d / 2), ...f(u, v + d / 2), w, 0xcfccbe, null, 0.018);
  for (let v = -l + 26; v <= l - 26; v += 13) M(0, v, 0.5, 6.5); for (const e of [-1, 1]) for (let k = -3; k <= 3; k++) if (k) M(k * 2.1, e * (l - 9), 1.1, 9); for (const s of [-1, 1]) for (let v = -l + 12; v <= l - 12; v += 19) M(s * 8.3, v, 0.28, 15);
  const HA = (u, v, w, d, o, q = Math.PI / 2) => b.house(...f(u, v), w, d, yaw + q, o); HA(-46, -26, 26, 19, { flat: true, h: 7.2, color: halle, roof: 0x6d7b80, mat: MAT.sheet, doors: ['front', 'back'], doorW: 10, doorH: 5.4, noWindows: true, inner: false }); HA(-45, 6, 21, 17, { flat: true, h: 6.4, color: 0x98a096, roof: 0x74827a, mat: MAT.sheet, doors: ['front'], doorW: 8, doorH: 4.8, noWindows: true, inner: false }); HA(-43, 32, 12, 8, { flat: true, h: 3.2, color: 0xd0c6ae, roof: 0xa8a294, mat: MAT.concrete, doors: ['front', 'left'], raum: ['buero', 'wache'] });
  { const T = b.frame(...f(-27, 44), yaw, y); T.box(0, -0.2, 0, 5, 11, 5, 0xc4bca8, MAT.concrete); T.box(0, 10.8, 0, 7, 0.35, 7, 0x8a8878, MAT.concrete); T.box(0, 11.15, 0, 5.9, 0.8, 5.9, 0xb9b2a0, MAT.concrete, { collide: false }); T.box(0, 11.95, 0, 5.7, 1.5, 5.7, 0x2c4450, MAT.sheet, { collide: false }); for (const s of [-1, 1]) for (const t of [-1, 0, 1]) { T.box(s * 2.88, 11.95, t * 2.8, 0.14, 1.5, 0.14, 0xe0dccc, MAT.metal, { collide: false }); T.box(t * 2.8, 11.95, s * 2.88, 0.14, 1.5, 0.14, 0xe0dccc, MAT.metal, { collide: false }); } T.box(0, 13.45, 0, 6.9, 0.3, 6.9, 0x8a8878, MAT.concrete, { collide: false }); const [p, q] = f(-27, 44); b.cyl(p, y + 13.7, q, 0.05, 4, 0xcccccc, 8, MAT.metal, { collide: false }); for (const [u, v, h] of [[-2.6, 0, 1.0], [2.6, 0, 1.0], [0, 2.6, 1.0], [0, -2.6, 1.0]]) T.box(u * 1.3, 11.15 + h, v * 1.3, u ? 0.05 : 6.8, 0.05, v ? 0.05 : 6.8, 0x9aa0a2, MAT.metal, { collide: false }); b.belegt.push([p, q, 4.5]); }
  for (const [u, v, r] of [[-52, -52, 4], [-42, -54, 3.3]]) if (Math.abs(v) < l) b.lagertank(...f(u, v), r, 5.5); b.gastank(...f(-54, 24), yaw); b.gasgestell(...f(-37, 25), yaw);
  for (const [u, v, a, c] of [[-22, -38, 0.3, 0x2f6a9a], [-24, 24, 1.2, 0x9a3a2f], [-31, -8, 0, 0x3a8a4a]]) b.container(...f(u, v), yaw + a, c); for (const [u, v, a, c, t] of [[-17, -10, 0.2, 0xc9a23a, 'transporter'], [-25, 36, 1.4, 0xdddddd, null], [-20, 10, 2.2, 0x5d7a3a, 'gelaende']]) b.car(...f(u, v), yaw + a, c, t);
  for (let i = 0; i < 10; i++) b.crate(...f(R.range(-56, -14), R.range(-48, 52)), R.range(0.9, 1.3), R() * 3); for (const e of [-1, 1]) b.sandbags(...f(13, e * l * 0.55), 5, yaw + Math.PI / 2, 1);
  { const [p, q] = f(12, -l + 14); b.cyl(p, y, q, 0.07, 6, 0xdddddd, 10, MAT.metal); b.cyl(p, y + 5.2, q, 0.45, 1.6, 0xd8642a, 12, MAT.foliage, { rTop: 0.18, collide: false }); }
}

/** Strommasten mit Leitung neben einer Straße; frei(x, z) = hier keinen Mast */
export function strommasten(L, b, s, { abstand = 45, ab = 6.4, frei = null } = {}) {
  let acc = 0, letzter = null; for (let i = 0; i < s.p.length - 1; i++) { const [ax, az] = s.p[i], [bx, bz] = s.p[i + 1], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l; acc += l; if (acc < abstand) continue; acc = 0;
    const x = ax - uz * ab, z = az + ux * ab; if (Math.abs(x) > L.H - 12 || Math.abs(z) > L.H - 12) continue; if (frei && frei(x, z)) { letzter = null; continue; } if (b.doorBlocked(x, z, 1.5) || L.roadD(x, z) < 4.5 || b.belegt.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + 0.5)) continue; const yw = Math.atan2(ux, uz), K = b.strommast(x, z, yw); if (letzter && Math.hypot(K[0] - letzter[0], K[2] - letzter[2]) < abstand * 1.7) b.leitung(letzter, K, yw); letzter = K; }
}
/** liegengebliebene Fahrzeuge am Straßenrand; frei(x, z) = hier keine */
export function wracks(L, b, n, frei = null, farben = [0x8a2f2f, 0x2f5a8a, 0xdddddd, 0x3a3a3a, 0xc9a23a, 0x5d7a3a]) {
  const S = L.strassen.filter((s) => s.t < 2), R = L.rng; for (let v = 0, k = 0; v < n * 8 && k < n; v++) { const s = R.pick(S), i = R.int(2, s.p.length - 3); if (!(s.p.length > 6)) continue; const [ax, az] = s.p[i], [bx, bz] = s.p[i + 1], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, e = (R() < 0.5 ? -1 : 1) * (s.t ? R.range(0.4, 3) : R.range(1.6, 3.6)), x = ax - uz * e, z = az + ux * e; if (Math.max(Math.abs(x), Math.abs(z)) > L.H - 34 || L.bruecken.some((q) => Math.hypot(q.x - x, q.z - z) < q.L / 2 + 8) || (frei && frei(x, z))) continue; if (b.car(x, z, Math.atan2(ux, uz) + R.range(-0.35, 0.35) + (e > 0 ? Math.PI : 0), R.pick(farben)) !== false) k++; }
}
/** Bodenflächen für die Farbregel: Liste [x, z, w, d, yaw, Farbe] → fn(x, z) = Farbe oder 0 */
export function flaechen(liste) { const F = liste.map(([x, z, w, d, yaw, col]) => ({ x, z, w: w / 2, d: d / 2, c: Math.cos(yaw), s: Math.sin(yaw), col })); return (x, z) => { for (const p of F) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx * p.c - dz * p.s) < p.w && Math.abs(dx * p.s + dz * p.c) < p.d) return p.col; } return 0; }; }
export { distToSeg };
