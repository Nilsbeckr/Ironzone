import { maserung } from './maserung.js';
import * as THREE from 'three';
import { quader, rohr, zug, dazu, leer, lage, dreh, stab } from '../core/netz.js';
import { SURF, surfaceTint } from './surface.js';
import { eigen } from './modelle.js';

// Dächer und Fassadenteile in echter Geometrie: jede Dachpfanne einzeln (S-Profil, leicht verrutscht, eigener Farbton), Firstziegel,
// Ortgangbretter, Sparrenköpfe, Dachrinne mit Haltern und Fallrohr, Giebelwand. Aus der Ferne: glatte Dachflächen mit Fototextur.
const { PI, cos, sin, max, min, hypot, atan2, round, floor } = Math;
const _c = new THREE.Color();
/** Netzteile [Netz, Farbe, Oberfläche, färben je Ecke?] zu einer Geometrie (Meter) mit color/surf/tint zusammenfassen */
export function zuGeo(teile) {
  let nv = 0, ni = 0; for (const [N] of teile) { nv += N.vp.length; ni += N.idx.length; }
  const P = new Float32Array(nv * 3), Q = new Float32Array(nv * 3), C = new Float32Array(nv * 3), S = new Float32Array(nv), T = new Float32Array(nv), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, q = 0;
  for (const [N, farbe, surf, o = {}] of teile) {
    _c.set(farbe); const r = _c.r, g = _c.g, b = _c.b;
    for (let i = 0; i < N.vp.length; i++) { const p = N.vp[i], n = N.vn[i], k = (v + i) * 3, h = N.vc ? N.vc[i] : 1 + 0.25 * (N.vw[i] || 0); P[k] = p[0]; P[k + 1] = p[1]; P[k + 2] = p[2]; Q[k] = n[0]; Q[k + 1] = n[1]; Q[k + 2] = n[2]; if (N.vk) { C[k] = N.vk[i][0]; C[k + 1] = N.vk[i][1]; C[k + 2] = N.vk[i][2]; } else { C[k] = r * h; C[k + 1] = g * h; C[k + 2] = b * h; } S[v + i] = surf; T[v + i] = o.t ? 1 : 0; }
    for (let i = 0; i < N.idx.length; i++) I[q + i] = N.idx[i] + v; v += N.vp.length; q += N.idx.length;
  }
  maserung(P, I, S); const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); G.setAttribute('color', new THREE.BufferAttribute(C, 3)); G.setAttribute('surf', new THREE.BufferAttribute(S, 1)); G.setAttribute('tint', new THREE.BufferAttribute(T, 1)); G.setIndex(new THREE.BufferAttribute(I, 1)); G.computeBoundingSphere(); G.computeBoundingBox(); return G;
}
const zufall = (s) => { let a = (s * 7919 + 13) % 2147483647 || 1; return () => ((a = (a * 16807) % 2147483647) / 2147483647); };

// ---- Ziegelflächen. Die Eckfarbe trägt hier keine Farbe, sondern die Stelle im Ziegelbild (Pfanne quer, Reihe hinauf) und eine Kennzahl; die Farbe jeder Pfanne holt der
// Shader (surface.js, SURF.roof). Einzelne Pfannen (nah) und glatte Dachplatte (fern) zeigen deshalb genau dieselben Ziegel
/** Dachfarbe -> [Alter 0…1 (rot … graubraun), Helligkeit] */
const dachton = (farbe) => { const r = (farbe >> 16 & 255) / 255, b = (farbe & 255) / 255; return [min(1, max(0, 1 - (r - b) / max(r, 0.01) / 0.66)), min(1.12, 0.35 + 0.65 * r / 0.6)]; };
const kenn = (T, hell, nah) => floor(T[0] * 15) + min(0.96, max(0.02, T[1] * hell * 0.5)) + (nah ? 32 : 0);
/** Farbe für Firste und Grate aus gebranntem Ton, passend zur Dachfläche */
const firstfarbe = (T) => { const m = surfaceTint(SURF.roof).mean, g = m[0] * 0.3 + m[1] * 0.59 + m[2] * 0.11, a = T[0] * 0.8; return new THREE.Color().setRGB((m[0] + (g * 1.08 - m[0]) * a) * T[1], (m[1] + (g * 0.98 - m[1]) * a) * T[1], (m[2] + (g * 0.86 - m[2]) * a) * T[1]); };
/** ebene Dachfläche: Ecke o an der Traufe, a hinauf, q quer (Einheitsvektoren), n nach außen */
const ebene = (o, a, q) => { const k = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; let n = k(q, a), recht = true; if (n[1] < 0) { n = n.map((x) => -x); recht = false; } return { a, q, n, recht, p: (d, h, t) => [o[0] + a[0] * d + n[0] * h + q[0] * t, o[1] + a[1] * d + n[1] * h + q[1] * t, o[2] + a[2] * d + n[2] * h + q[2] * t] }; };
const BREIT = 0.22, REIHE = 0.33, _reihen = (sl) => max(1, round(sl / REIHE)), _spalten = (b) => max(1, round(b / BREIT));
/** jede Pfanne einzeln: S-Profil, leicht verrutscht, mit dicker Unterkante */
function pfannen(N, E, sl, breit, T, R) {
  N.vk ??= []; const re = _reihen(sl), rh = sl / re, sp = _spalten(breit), sb = breit / sp, SEG = 5, M = E.a.map((x) => -x);
  for (let r = 0; r < re; r++) for (let c = 0; c < sp; c++) {
    const dh = (R() - 0.5) * 0.008, dd = R() < 0.015 ? -0.07 : (R() - 0.5) * 0.018, dz = (R() - 0.5) * 0.004, f = 0.95 + R() * 0.1, d0 = r * rh - 0.035 + dd, d1 = (r + 1) * rh + 0.02, k = N.vp.length, v0 = r - 0.075, v1 = v0 + (d1 - d0) / rh * 0.95;
    for (let i = 0; i <= SEG; i++) { const u = i / SEG, z = c * sb + u * sb * 1.02 + dz, h = 0.021 * cos((u - 0.3) * 2 * PI) + 0.012 * cos((u - 0.3) * 4 * PI), g = (0.021 * 2 * PI * sin((u - 0.3) * 2 * PI) + 0.024 * 2 * PI * sin((u - 0.3) * 4 * PI)) / sb * 0.8, l = hypot(1, g), n = [0, 1, 2].map((j) => (E.n[j] + E.q[j] * g) / l), x = c + 0.008 + u * 0.984;
      N.vp.push(E.p(d0, h + 0.03 + dh, z), E.p(d1, h + 0.004 + dh, z), E.p(d0, h + 0.03 + dh, z), E.p(d0 + 0.004, h - 0.004, z)); N.vn.push(n, n, M, M); N.vw.push(0, 0, 0, 0); N.vk.push([x, v0, kenn(T, f, true)], [x, v1, kenn(T, f * 0.84, true)], [x, v0, kenn(T, f * 0.85, true)], [x, v0 + 0.03, kenn(T, f * 0.4, true)]); }
    for (let i = 0; i < SEG; i++) { const a = k + i * 4, b = a + 4; E.recht ? N.idx.push(a, b, b + 1, a, b + 1, a + 1, a + 2, b + 3, b + 2, a + 2, a + 3, b + 3) : N.idx.push(a, b + 1, b, a, a + 1, b + 1, a + 2, b + 2, b + 3, a + 2, b + 3, a + 3); }
  }
}
/** dieselbe Fläche als glatte Platte (oben auf die Breite oben2 verjüngt: Turmdach), Kante an der Traufe */
function platte(N, E, sl, breit, T, spitz = false) {
  N.vk ??= []; const re = _reihen(sl), sp = _spalten(breit), k = N.vp.length, w = kenn(T, 0.97, false), L = [[-0.03, 0], [-0.03, breit], [sl, spitz ? breit / 2 : breit], [sl, spitz ? breit / 2 : 0]].slice(0, spitz ? 3 : 4), M = E.a.map((x) => -x);
  for (const [d, z] of L) { N.vp.push(E.p(d, 0.03, z)); N.vn.push(E.n); N.vw.push(0); N.vk.push([z / breit * sp, d / sl * re, w]); } const dr = spitz ? [[0, 1, 2]] : [[0, 1, 2], [0, 2, 3]]; for (const [a, b, c] of dr) E.recht ? N.idx.push(k + a, k + b, k + c) : N.idx.push(k + a, k + c, k + b);
  const j = N.vp.length; for (const [h, z] of [[0.03, 0], [0.03, breit], [-0.04, breit], [-0.04, 0]]) { N.vp.push(E.p(-0.03, h, z)); N.vn.push(M); N.vw.push(0); N.vk.push([z / breit * sp, 0, kenn(T, 0.5, false)]); } E.recht ? N.idx.push(j, j + 2, j + 1, j, j + 3, j + 2) : N.idx.push(j, j + 1, j + 2, j, j + 2, j + 3);
}
/** Firstziegel von A nach B: halbrunde Hohlziegel, überlappend; oben = Richtung nach oben */
function firste(N, A, B, R, { r = 0.125, grob = false, fl = 0.36 } = {}) {
  N.vc ??= []; const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = hypot(...d), t = d.map((x) => x / L), s0 = [t[2], 0, -t[0]], sl = hypot(...s0) || 1, s = s0.map((x) => x / sl), o = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]], u = o[1] < 0 ? o.map((x) => -x) : o, hand = (s[1] * u[2] - s[2] * u[1]) * t[0] + (s[2] * u[0] - s[0] * u[2]) * t[1] + (s[0] * u[1] - s[1] * u[0]) * t[2] > 0;
  const P = (x, y, z) => [0, 1, 2].map((i) => A[i] + s[i] * x + u[i] * y + t[i] * z), D = (x, y) => [0, 1, 2].map((i) => s[i] * x + u[i] * y), Q = grob ? 3 : 7, n = grob ? 1 : max(1, round(L / fl)), w = L / n, back = t.map((x) => -x);
  for (let i = 0; i < n; i++) { const f = grob ? 0.95 : 0.82 + R() * 0.28, z0 = i * w - (grob ? 0 : 0.02), z1 = (i + 1) * w + (grob ? 0 : 0.03), k = N.vp.length, dy = grob ? 0 : (R() - 0.5) * 0.008; for (let q = 0; q <= Q; q++) { const a = PI * q / Q, x = cos(a) * r, y = sin(a) * r * 0.84 - r * 0.24 + dy, m = D(cos(a), sin(a)); N.vp.push(P(x, y + 0.012, z0), P(x * 0.9, y, z1), P(x, y + 0.012, z0), P(x * 0.86, y - 0.012, z0)); N.vn.push(m, m, back, back); N.vw.push(0, 0, 0, 0); N.vc.push(f, f * 0.9, f * 0.9, f * 0.6); }
    for (let q = 0; q < Q; q++) { const a = k + q * 4, b = a + 4; hand ? N.idx.push(a, b + 1, a + 1, a, b, b + 1, a + 2, b + 3, b + 2, a + 2, a + 3, b + 3) : N.idx.push(a, a + 1, b + 1, a, b + 1, b, a + 2, b + 2, b + 3, a + 2, b + 3, a + 3); } }
}

/** Satteldach: First längs z. sp = Spannweite der Wände (ohne Überstand), len = Länge samt Überstand, ridge = Firsthöhe, ue = Überstand Traufe.
 *  Ursprung = Mitte, Oberkante Mauer; die Dachfläche liegt auf der Ebene (±hs, 0) – (0, ridge) */
export function satteldach(key, { sp, len, giebel, ridge, ue = 0.4, farbe = 0x9b4a35, holz = 0x5a4632, blech = false, seed = 1, rinne = true, hoehe = 2.9 }) {
  const R = zufall(seed), hs = sp / 2 + ue, sl = hypot(hs, ridge), ca = hs / sl, sa = ridge / sl, L2 = len / 2, T = dachton(farbe);
  const auf = (s, d, h, z) => [s * (hs - d * ca + h * sa), d * sa + h * ca, z], E = [1, -1].map((s) => ebene([s * hs, 0, -L2], [-s * ca, sa, 0], [0, 0, 1]));   // d = Weg von der Traufe hinauf, h = Höhe über der Dachfläche
  const pf = leer(), fi = leer(), fiFern = leer();
  if (!blech) {
    for (const e of E) pfannen(pf, e, sl, len, T, R);
    firste(fi, [0, ridge, -L2], [0, ridge, L2], R); firste(fiFern, [0, ridge, -L2], [0, ridge, L2], R, { grob: true });
  } else { pf.vc = [];   // Wellblech: Bahnen mit Überlappung, Firstblech
    const n = round(len / 0.076); for (const s of [1, -1]) { const k = pf.vp.length; for (let i = 0; i <= n * 4; i++) { const z = -L2 + i / (n * 4) * len, w = i / 4 * 2 * PI, h = 0.009 * cos(w) + 0.012, nz = 0.74 * sin(w), nl = hypot(1, nz); for (const d of [-0.03, sl * 0.52, sl]) { pf.vp.push(auf(s, d, h, z)); pf.vn.push([s * sa / nl, ca / nl, nz / nl]); pf.vw.push(0); pf.vc.push(0.9 + 0.12 * cos(w) + 0.06 * sin(i * 0.013 + d)); } } for (let i = 0; i < n * 4; i++) for (const q of [0, 1]) { const a = k + i * 3 + q, b = a + 3; s > 0 ? pf.idx.push(a, b + 1, b, a, a + 1, b + 1) : pf.idx.push(a, b, b + 1, a, b + 1, a + 1); } }
    const F = zug([[-0.2, ridge - 0.2 * sa / ca + 0.03], [0, ridge + 0.035], [0.2, ridge - 0.2 * sa / ca + 0.03]], (a, b, z) => [a, b, z], -L2, L2, { um: true }); F.vc = F.vp.map(() => 0.95); const k = pf.vp.length; pf.vp.push(...F.vp); pf.vn.push(...F.vn); pf.vw.push(...F.vw); pf.vc.push(...F.vc); for (const i of F.idx) pf.idx.push(k + i);
  }
  // Schalung (Unterseite), Ortgangbretter, Sparrenköpfe, Pfetten
  const bal = leer(), unter = leer(), dn = 0.035;
  for (const s of [1, -1]) { const k = unter.vp.length, n = [-s * sa, -ca, 0]; unter.vp.push(auf(s, -0.02, -dn, -L2 + 0.02), auf(s, sl, -dn, -L2 + 0.02), auf(s, sl, -dn, L2 - 0.02), auf(s, -0.02, -dn, L2 - 0.02)); for (let i = 0; i < 4; i++) { unter.vn.push(n); unter.vw.push(0); } s > 0 ? unter.idx.push(k, k + 2, k + 1, k, k + 3, k + 2) : unter.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    const bw = atan2(ridge, hs), brett = (z0, z1, h0, h1, d0, d1) => lage(quader(d0, d1, h0, h1, z0, z1, 0.008), (p) => auf(s, p[0], p[1], p[2])); void bw;
    for (const e of [1, -1]) dazu(bal, brett(e > 0 ? L2 - 0.03 : -L2, e > 0 ? L2 : -L2 + 0.03, -0.19, 0.012, -0.03, sl - 0.02));   // Ortgang
    const ns = max(2, round((len - 0.3) / 0.75)); for (let i = 0; i <= ns; i++) { const z = -L2 + 0.15 + (len - 0.3) * i / ns; dazu(bal, brett(z - 0.04, z + 0.04, -dn - 0.13, -dn, 0.0, (ue + 0.12) / ca)); }   // Sparrenköpfe
    if (blech || !rinne) dazu(bal, brett(-L2, L2, -0.15, 0.0, -0.035, -0.005)); }
  const gz = giebel / 2, gb = sp / 2;
  for (const s of [1, -1]) dazu(bal, quader(s > 0 ? gb - 0.04 : -gb, s > 0 ? gb : 0.04 - gb, -0.02, ue * sa / ca - dn / ca, -gz, gz, 0.004));   // Traufbrett zwischen Mauerkrone und Dach
  const luke = leer(), lukeR = leer(); if (ridge > 1.5) for (const e of [1, -1]) { const z = (a, b) => (e > 0 ? [gz + a, gz + b] : [-gz - b, -gz - a]), y = ridge * 0.34; dazu(luke, quader(-0.26, 0.26, y, y + 0.55, ...z(-0.01, 0.012), 0.004)); dazu(lukeR, ...[[-0.33, -0.26, y - 0.07, y + 0.62], [0.26, 0.33, y - 0.07, y + 0.62], [-0.26, 0.26, y + 0.55, y + 0.62], [-0.26, 0.26, y - 0.07, y], [-0.02, 0.02, y, y + 0.55]].map(([a, b, c, d]) => quader(a, b, c, d, ...z(0, 0.035), 0.006))); }
  // Dachrinne (halbrund, Zink) mit Haltern, zwei Fallrohre über Eck
  const zink = leer(); if (rinne) { const r = 0.065; for (const s of [1, -1]) { const x = s * (hs + 0.055), y = -0.035, B = Array.from({ length: 9 }, (_, i) => [x + cos(PI + i / 8 * PI) * r, y + sin(PI + i / 8 * PI) * r]); dazu(zink, zug(B, (a, b, z) => [a, b, z], -L2 - 0.02, L2 + 0.02, { um: false }), zug(B.slice().reverse(), (a, b, z) => [a, b, z], -L2 - 0.02, L2 + 0.02, { um: false }), rohr([[x + s * r, y, -L2 - 0.02], [x + s * r, y, L2 + 0.02]], 0.008, 5));
      for (const e of [1, -1]) { const k = zink.vp.length; zink.vp.push([x, y, e * (L2 + 0.02)]); zink.vn.push([0, 0, e]); zink.vw.push(0); for (const [a, b] of B) { zink.vp.push([a, b, e * (L2 + 0.02)]); zink.vn.push([0, 0, e]); zink.vw.push(0); } for (let i = 1; i < 9; i++) zink.idx.push(k, k + i, k + i + 1, k, k + i + 1, k + i); }
      const zf = s * (gz - 0.14), xw = s * (gb + 0.06); dazu(zink, rohr([[x, y - r + 0.01, zf], [x, y - r - 0.09, zf], [xw, y - 0.42, zf], [xw, -hoehe + 0.28, zf], [xw + s * 0.09, -hoehe + 0.16, zf]], 0.042, 8, { kappen: false }), ...[0.75, hoehe * 0.55, hoehe - 0.45].map((h) => rohr(Array.from({ length: 9 }, (_, i) => [xw + cos(i / 8 * 2 * PI) * 0.048, -h, zf + sin(i / 8 * 2 * PI) * 0.048]), 0.008, 4))); } }
  const hi = zuGeo([[pf, blech ? farbe : 0xffffff, blech ? (blech === 'rost' ? SURF.rust : SURF.paint) : SURF.roof], [fi, firstfarbe(T), SURF.clay], [bal, holz, SURF.planks], [unter, holz, SURF.planks], [luke, 0x15181a, SURF.paint], [lukeR, holz, SURF.planks], [zink, 0x9da3a6, SURF.paint]].filter((t) => t[0].vp.length));
  // Fernform: zwei Dachplatten mit Fototextur, Bretter, Giebel
  const pl = leer(); if (!blech) for (const e of E) platte(pl, e, sl, len, T); else for (const s of [1, -1]) { const k = pl.vp.length, n = [s * sa, ca, 0]; pl.vp.push(auf(s, -0.03, 0.03, -L2), auf(s, sl, 0.03, -L2), auf(s, sl, 0.03, L2), auf(s, -0.03, 0.03, L2)); for (let i = 0; i < 4; i++) { pl.vn.push(n); pl.vw.push(0); } s > 0 ? pl.idx.push(k, k + 1, k + 2, k, k + 2, k + 3) : pl.idx.push(k, k + 2, k + 1, k, k + 3, k + 2); const r = [s * ca, -sa, 0], j = pl.vp.length; pl.vp.push(auf(s, -0.03, 0.03, -L2), auf(s, -0.03, 0.03, L2), auf(s, -0.03, -0.17, L2), auf(s, -0.03, -0.17, -L2)); for (let i = 0; i < 4; i++) { pl.vn.push(r); pl.vw.push(0); } s > 0 ? pl.idx.push(j, j + 1, j + 2, j, j + 2, j + 3) : pl.idx.push(j, j + 2, j + 1, j, j + 3, j + 2); }
  const ob = leer(); for (const s of [1, -1]) for (const e of [1, -1]) dazu(ob, lage(quader(-0.03, sl - 0.02, -0.19, 0.03, e > 0 ? L2 - 0.03 : -L2, e > 0 ? L2 : -L2 + 0.03, 0.008), (p) => auf(s, p[0], p[1], p[2])));
  const fr = leer(); if (rinne) for (const s of [1, -1]) dazu(fr, rohr([[s * (gb + 0.06), -0.4, s * (gz - 0.14)], [s * (gb + 0.06), -hoehe + 0.2, s * (gz - 0.14)]], 0.045, 4));
  const lo = zuGeo([[pl, farbe, blech ? SURF.corrugated : SURF.roof], [fiFern, firstfarbe(T), SURF.clay], [ob, holz, SURF.planks], [unter, holz, SURF.planks], [luke, 0x15181a, SURF.paint], [fr, 0x9da3a6, SURF.paint]].filter((t) => t[0].vp.length));
  return eigen(key, [hi, lo], { nah: 20 });
}

/** Pultdach auf Sparren: Traufe unten bei z = tief (y = 0), oben an der Wand bei z = 0; Breite len längs x um die Mitte. stuetzen: Streben zur Wand (Vordach) */
export function pultdach(key, { len, tief, neig = 0.38, farbe = 0x9b4a35, holz = 0x5a4430, seed = 1, streben = false, balken = true }) {
  if (eigen.hat(key)) return key; const R = zufall(seed), c = cos(neig), s = sin(neig), sl = tief / c, y1 = sl * s, T = dachton(farbe), E = ebene([-len / 2, 0, tief], [0, s, -c], [1, 0, 0]), pf = leer(), pl = leer(), H = leer(), dn = 0.03;
  pfannen(pf, E, sl, len, T, R); platte(pl, E, sl, len, T); const brett = (u0, u1, h0, h1, d0, d1) => lage(quader(d0, d1, h0, h1, u0, u1, 0.006), (p) => E.p(p[0], p[1], p[2]));
  dazu(H, brett(0, len, -dn, -dn + 0.022, 0.0, sl)); const ns = max(2, round(len / 0.7) + 1); for (let i = 0; i < ns; i++) { const u = 0.05 + (len - 0.1) * i / (ns - 1); dazu(H, brett(u - 0.035, u + 0.035, -dn - 0.1, -dn, 0.02, sl)); } for (const u of [[-0.022, 0], [len, len + 0.022]]) dazu(H, brett(...u, -dn - 0.12, 0.05, -0.02, sl));
  if (balken) dazu(H, quader(-len / 2 + 0.02, len / 2 - 0.02, -0.17 + 0.16 * s, -0.07 + 0.16 * s, tief - 0.2, tief - 0.11, 0.008));
  if (streben) for (const x of [-len / 2 + 0.14, len / 2 - 0.14]) dazu(H, quader(x - 0.045, x + 0.045, y1 - 0.92, y1 - 0.14, 0, 0.08, 0.008), stab([x, y1 - 0.84, 0.05], [x, -0.1 + 0.16 * s, tief - 0.16], 0.07, 0.08, 0.006));
  return eigen(key, [zuGeo([[pf, 0xffffff, SURF.roof], [H, holz, SURF.planks]]), zuGeo([[pl, 0xffffff, SURF.roof], [H, holz, SURF.planks]])], { nah: 16 });
}
/** Turmhelm: vier Dachflächen bis zur Spitze, Grate mit Hohlziegeln, Traufkasten. b = Kantenlänge samt Überstand, h = Höhe */
export function turmhelm(key, { b, h, farbe = 0x5c4a42, holz = 0x4a3a2c, seed = 1 }) {
  if (eigen.hat(key)) return key; const R = zufall(seed), T = dachton(farbe), m = b / 2, sl = hypot(m, h), ca = m / sl, sa = h / sl, pl = leer(), gr = leer(), gf = leer(), H = leer();
  for (const [x, z] of [[1, 0], [0, -1], [-1, 0], [0, 1]]) platte(pl, ebene([x * m + z * m, 0, z * m - x * m], [-x * ca, sa, -z * ca], [-z, 0, x]), sl, b, T, true);
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { firste(gr, [x * m, 0.0, z * m], [0, h, 0], R, { r: 0.09, fl: 0.34 }); firste(gf, [x * m, 0.0, z * m], [0, h, 0], R, { r: 0.09, grob: true }); }
  dazu(H, quader(-m + 0.04, m - 0.04, -0.12, 0.0, -m + 0.04, m - 0.04, 0.02)); const k = dreh([[0.14, h - 0.22], [0.11, h - 0.05], [0.05, h + 0.04], [0.075, h + 0.12], [0.05, h + 0.2], [0.0, h + 0.22]], 10), z = leer(); dazu(z, k);
  return eigen(key, [zuGeo([[pl, 0xffffff, SURF.roof], [gr, firstfarbe(T), SURF.clay], [H, holz, SURF.planks], [z, 0x6f7a74, SURF.paint]]), zuGeo([[pl, 0xffffff, SURF.roof], [gf, firstfarbe(T), SURF.clay], [H, holz, SURF.planks]])], { nah: 40 });
}
/** Schallladen eines Glockenturms: Steinrahmen mit Bogen, dahinter dunkel, davor schräge Bretter. b × h m, Vorderseite +z, Ursprung unten Mitte an der Wand */
export function schallladen(key, { b = 1.2, h = 2, stein = 0xb8b0a0, holz = 0x3f342a }) {
  if (eigen.hat(key)) return key; const S = leer(), H = leer(), D = leer(), r = b / 2, hs = h - r, n = max(5, round(h / 0.2));
  dazu(D, quader(-r, r, 0, h, -0.02, 0.004, 0)); dazu(S, quader(-r - 0.16, -r, -0.04, hs, -0.02, 0.09, 0.012), quader(r, r + 0.16, -0.04, hs, -0.02, 0.09, 0.012), quader(-r - 0.24, r + 0.24, -0.17, -0.02, -0.02, 0.15, 0.014));
  const st = 9; for (let i = 0; i < st; i++) { const a0 = PI * i / st + 0.012, a1 = PI * (i + 1) / st - 0.012, k = S.vp.length, vor = i === 4 ? 0.125 : 0.09, A = i === 4 ? 0.2 : 0.16, Q = [[a0, r], [a1, r], [a1, r + A], [a0, r + A]].map(([a, q]) => [cos(a) * q, hs + sin(a) * q]); for (const [x, y] of Q) { S.vp.push([x, y, vor]); S.vn.push([0, 0, 1]); S.vw.push(0); } S.idx.push(k, k + 2, k + 1, k, k + 3, k + 2); for (let j = 0; j < 4; j++) { const [p, q] = [Q[j], Q[(j + 1) % 4]], l = hypot(q[0] - p[0], q[1] - p[1]) || 1, m = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l, 0], o = S.vp.length; S.vp.push([...p, vor], [...q, vor], [...q, -0.02], [...p, -0.02]); for (let w = 0; w < 4; w++) { S.vn.push(m); S.vw.push(0); } S.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); } }
  for (let i = 0; i < n; i++) { const y = 0.03 + (h - 0.1) * i / n, w = y > hs ? Math.sqrt(max(0.02, r * r - (y - hs) ** 2)) : r; dazu(H, lage(quader(-w, w, -0.011, 0.011, -0.075, 0.075, 0.003), (p) => [p[0], y + 0.06 + p[1] * 0.72 - p[2] * 0.7, 0.045 + p[2] * 0.72 * 0.62 + p[1] * 0.7])); }
  const g = zuGeo([[S, stein, SURF.concrete], [D, 0x0d0b0a, SURF.paint], [H, holz, SURF.planks]]); return eigen(key, [g, g], { nah: 30 });
}

/** Giebelwände zum Satteldach (färbbar, Oberfläche wie die Hauswand) */
export function giebelwand(key, { sp, giebel, ridge, ue = 0.4, wandSurf = SURF.plaster }) {
  const gw = leer(), hs = sp / 2 + ue, dn = 0.035 * hypot(hs, ridge) / hs, gz = giebel / 2, gb = sp / 2, y1 = ue * ridge / hs - dn;
  for (const e of [1, -1]) { const k = gw.vp.length; gw.vp.push([-gb, -0.2, e * gz], [gb, -0.2, e * gz], [gb, y1, e * gz], [0, ridge - dn, e * gz], [-gb, y1, e * gz]); for (let i = 0; i < 5; i++) { gw.vn.push([0, 0, e]); gw.vw.push(0); } e > 0 ? gw.idx.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 3, k + 4) : gw.idx.push(k, k + 2, k + 1, k, k + 3, k + 2, k, k + 4, k + 3); }
  const g = zuGeo([[gw, 0xffffff, wandSurf, { t: true }]]); return eigen(key, [g, g], { nah: 5 });
}
