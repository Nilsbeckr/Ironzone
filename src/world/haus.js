import { maserung } from './maserung.js';
import * as THREE from 'three';
import { quader, rohr, zug, dazu, leer, lage } from '../core/netz.js';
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
    for (let i = 0; i < N.vp.length; i++) { const p = N.vp[i], n = N.vn[i], k = (v + i) * 3, h = N.vc ? N.vc[i] : 1 + 0.25 * (N.vw[i] || 0); P[k] = p[0]; P[k + 1] = p[1]; P[k + 2] = p[2]; Q[k] = n[0]; Q[k + 1] = n[1]; Q[k + 2] = n[2]; C[k] = r * h; C[k + 1] = g * h; C[k + 2] = b * h; S[v + i] = surf; T[v + i] = o.t ? 1 : 0; }
    for (let i = 0; i < N.idx.length; i++) I[q + i] = N.idx[i] + v; v += N.vp.length; q += N.idx.length;
  }
  maserung(P, I, S); const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); G.setAttribute('color', new THREE.BufferAttribute(C, 3)); G.setAttribute('surf', new THREE.BufferAttribute(S, 1)); G.setAttribute('tint', new THREE.BufferAttribute(T, 1)); G.setIndex(new THREE.BufferAttribute(I, 1)); G.computeBoundingSphere(); G.computeBoundingBox(); return G;
}
const zufall = (s) => { let a = (s * 7919 + 13) % 2147483647 || 1; return () => ((a = (a * 16807) % 2147483647) / 2147483647); };

/** Satteldach: First längs z. sp = Spannweite der Wände (ohne Überstand), len = Länge samt Überstand, ridge = Firsthöhe, ue = Überstand Traufe.
 *  Ursprung = Mitte, Oberkante Mauer; die Dachfläche liegt auf der Ebene (±hs, 0) – (0, ridge) */
export function satteldach(key, { sp, len, giebel, ridge, ue = 0.4, farbe = 0x9b4a35, holz = 0x5a4632, blech = false, seed = 1, rinne = true, hoehe = 2.9 }) {
  const R = zufall(seed), hs = sp / 2 + ue, sl = hypot(hs, ridge), ca = hs / sl, sa = ridge / sl, L2 = len / 2, st = surfaceTint(SURF.roof), ton = new THREE.Color(farbe).lerp(new THREE.Color().setRGB(st.mean[0], st.mean[1], st.mean[2]), st.abs * 0.75);
  const auf = (s, d, h, z) => [s * (hs - d * ca + h * sa), d * sa + h * ca, z];   // d = Weg von der Traufe hinauf, h = Höhe über der Dachfläche
  const pf = leer(); pf.vc = [];
  if (!blech) {
    const reihen = round(sl / 0.33), rh = sl / reihen, sp2 = round(len / 0.215), sb = len / sp2, SEG = 5, prof = (u) => 0.021 * cos((u - 0.3) * 2 * PI) + 0.012 * cos((u - 0.3) * 4 * PI);
    for (const s of [1, -1]) for (let r = 0; r < reihen; r++) for (let c = 0; c < sp2; c++) {
      const j = R(), dh = (R() - 0.5) * 0.008, dd = (R() < 0.015 ? -0.07 : (R() - 0.5) * 0.02), dz = (R() - 0.5) * 0.004, f = (0.78 + j * 0.36) * (R() < 0.05 ? 0.7 : 1), z0 = -L2 + c * sb, d0 = r * rh - 0.035 + dd, d1 = (r + 1) * rh + 0.02, k = pf.vp.length;
      for (let i = 0; i <= SEG; i++) { const u = i / SEG, z = z0 + (u + 0.0) * sb * 1.02 + dz, h = prof(u), g = -0.021 * 2 * PI * sin((u - 0.3) * 2 * PI) - 0.024 * 2 * PI * sin((u - 0.3) * 4 * PI) * 1, nz = -g / sb * 0.8, nl = hypot(1, nz);
        const a = auf(s, d0, h + 0.03 + dh, z), b = auf(s, d1, h + 0.004 + dh, z), e = auf(s, d0 + 0.004, h - 0.004, z); pf.vp.push(a, b, a, e); const N = [s * sa / nl, ca / nl, nz / nl], M = [s * ca, -sa, 0]; pf.vn.push(N, N, M, M); pf.vw.push(0, 0, 0, 0); pf.vc.push(f, f * 0.82, f * 0.9, f * 0.5); }
      for (let i = 0; i < SEG; i++) { const a = k + i * 4, b = a + 4; s > 0 ? pf.idx.push(a, b + 1, b, a, a + 1, b + 1, a + 2, b + 2, b + 3, a + 2, b + 3, a + 3) : pf.idx.push(a, b, b + 1, a, b + 1, a + 1, a + 2, b + 3, b + 2, a + 2, a + 3, b + 3); }
    }
    // Firstziegel: halbrunde Hohlziegel, überlappend
    const nf = round(len / 0.36), fl = len / nf; for (let i = 0; i < nf; i++) { const f = 0.8 + R() * 0.32, z0 = -L2 + i * fl - 0.02, z1 = z0 + fl + 0.05, k = pf.vp.length, dy = (R() - 0.5) * 0.008; for (let q = 0; q <= 7; q++) { const a = PI * (q / 7), x = cos(a) * 0.125, y = sin(a) * 0.105 - 0.03 + ridge + dy; pf.vp.push([x, y + 0.012, z0], [x * 0.9, y, z1], [x, y + 0.012, z0], [x * 0.86, y - 0.012, z0]); const N = [cos(a), sin(a), 0]; pf.vn.push(N, N, [0, 0, -1], [0, 0, -1]); pf.vw.push(0, 0, 0, 0); pf.vc.push(f, f * 0.9, f * 0.9, f * 0.6); }
      for (let q = 0; q < 7; q++) { const a = k + q * 4, b = a + 4; pf.idx.push(a, b + 1, b, a, a + 1, b + 1, a + 2, b + 2, b + 3, a + 2, b + 3, a + 3); } }
  } else {   // Wellblech: Bahnen mit Überlappung, Firstblech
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
  const hi = zuGeo([[pf, blech ? farbe : ton, blech ? (blech === 'rost' ? SURF.rust : SURF.paint) : SURF.clay], [bal, holz, SURF.planks], [unter, holz, SURF.planks], [luke, 0x15181a, SURF.paint], [lukeR, holz, SURF.planks], [zink, 0x9da3a6, SURF.paint]].filter((t) => t[0].vp.length));
  // Fernform: zwei Dachplatten mit Fototextur, Bretter, Giebel
  const pl = leer(); for (const s of [1, -1]) { const k = pl.vp.length, n = [s * sa, ca, 0]; pl.vp.push(auf(s, -0.03, 0.03, -L2), auf(s, sl, 0.03, -L2), auf(s, sl, 0.03, L2), auf(s, -0.03, 0.03, L2)); for (let i = 0; i < 4; i++) { pl.vn.push(n); pl.vw.push(0); } s > 0 ? pl.idx.push(k, k + 1, k + 2, k, k + 2, k + 3) : pl.idx.push(k, k + 2, k + 1, k, k + 3, k + 2); const r = [s * ca, -sa, 0], j = pl.vp.length; pl.vp.push(auf(s, -0.03, 0.03, -L2), auf(s, -0.03, 0.03, L2), auf(s, -0.03, -0.17, L2), auf(s, -0.03, -0.17, -L2)); for (let i = 0; i < 4; i++) { pl.vn.push(r); pl.vw.push(0); } s > 0 ? pl.idx.push(j, j + 1, j + 2, j, j + 2, j + 3) : pl.idx.push(j, j + 2, j + 1, j, j + 3, j + 2); }
  const ob = leer(); for (const s of [1, -1]) for (const e of [1, -1]) dazu(ob, lage(quader(-0.03, sl - 0.02, -0.19, 0.03, e > 0 ? L2 - 0.03 : -L2, e > 0 ? L2 : -L2 + 0.03, 0.008), (p) => auf(s, p[0], p[1], p[2])));
  const fr = leer(); if (rinne) for (const s of [1, -1]) dazu(fr, rohr([[s * (gb + 0.06), -0.4, s * (gz - 0.14)], [s * (gb + 0.06), -hoehe + 0.2, s * (gz - 0.14)]], 0.045, 4));
  const lo = zuGeo([[pl, farbe, blech ? SURF.corrugated : SURF.roof], [ob, holz, SURF.planks], [unter, holz, SURF.planks], [luke, 0x15181a, SURF.paint], [fr, 0x9da3a6, SURF.paint]].filter((t) => t[0].vp.length));
  return eigen(key, [hi, lo], { nah: 20 });
}

/** Giebelwände zum Satteldach (färbbar, Oberfläche wie die Hauswand) */
export function giebelwand(key, { sp, giebel, ridge, ue = 0.4, wandSurf = SURF.plaster }) {
  const gw = leer(), hs = sp / 2 + ue, dn = 0.035 * hypot(hs, ridge) / hs, gz = giebel / 2, gb = sp / 2, y1 = ue * ridge / hs - dn;
  for (const e of [1, -1]) { const k = gw.vp.length; gw.vp.push([-gb, -0.2, e * gz], [gb, -0.2, e * gz], [gb, y1, e * gz], [0, ridge - dn, e * gz], [-gb, y1, e * gz]); for (let i = 0; i < 5; i++) { gw.vn.push([0, 0, e]); gw.vw.push(0); } e > 0 ? gw.idx.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 3, k + 4) : gw.idx.push(k, k + 2, k + 1, k, k + 3, k + 2, k, k + 4, k + 3); }
  const g = zuGeo([[gw, 0xffffff, wandSurf, { t: true }]]); return eigen(key, [g, g], { nah: 5 });
}
