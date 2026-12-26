import * as THREE from 'three';
import { G } from '../core/context.js';
import { applySurface, SURF } from './surface.js';
import { MAT, meshShape } from './physics.js';
import { geos, liegendLaub } from './flora.js';
import { faellen as sichtFaellen } from '../ai/vision.js';

// Bäume fällen: Explodiert etwas direkt am Stamm, reißt er dort ab. Der Baum verschwindet aus der gemeinsamen Zeichenliste (flora.js) und wird
// zu zwei eigenen Stücken: einem zersplitterten Stumpf und dem Rest, der als starrer Körper um die Bruchstelle kippt, aufschlägt, nachfedert und
// liegen bleibt – als feste Deckung mit sichtgenauer Trefferform. Laub und Äste halten den Stamm dabei etwas über dem Boden.

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), rand = (a, b) => a + Math.random() * (b - a);
// H Höhe, Hs Höhe des Stamms (darüber nur Äste), hoch höchste Bruchstelle, ast(t) wie weit die Krone den liegenden Stamm bei t (0 … 1 der Höhe) vom Boden abhält, laub Kronenradius für die Deckung
const ART = {
  pine: { H: 10.6, Hs: 9, hoch: 1.25, laub: 1.5, k: 0.5, von: 0.14, ast: (t) => (t < 0.12 ? 0 : 0.55 * (1 - t) ** 0.6), blatt: [0x34502c, 0x3d5a30, 0x2c4426] },
  oak: { H: 7.4, Hs: 3, hoch: 1.9, laub: 2.5, k: 0.42, von: 0.4, ast: (t) => (t < 0.42 ? 0 : 1.35 * Math.sin(Math.min(1, (t - 0.42) / 0.36) * 1.57)), blatt: [0x4f7f33, 0x5f9040, 0x3f6b2c] },
  palm: { H: 6.2, Hs: 6, hoch: 2.4, laub: 1.4, k: 0.25, von: 0.86, ast: (t) => (t < 0.85 ? 0 : 0.5), blatt: [0x6f7f3a, 0x8a8446, 0x5d7434] },
  dead: { H: 6.4, Hs: 4.6, hoch: 1.9, laub: 0, k: 0, von: 1, ast: (t) => (t < 0.35 ? 0 : 0.42), blatt: [0x5a5044, 0x4a4238] },
};
const HOLZ = [[0.60, 0.43, 0.25], [0.52, 0.36, 0.20], [0.70, 0.53, 0.33], [0.42, 0.28, 0.155]];
let MATERIAL = null;
/** Rinde und Bruchholz: Oberfläche im Koordinatensystem des Stücks, damit die Rinde beim Kippen am Stamm haftet */
export function material() { return MATERIAL || (MATERIAL = applySurface(new THREE.MeshStandardMaterial({ vertexColors: true }), 'liegend')); }

/** Splittriger Riss rund um den Stamm: Höhe der Bruchkante über dem Winkel */
function riss(hb, seed, am) {
  const z = (a, n, s) => { const u = ((a / 6.28318 * n + s) % 1 + 1) % 1; return Math.abs(u * 2 - 1); };   // Zacken
  return (a) => hb + am * ((z(a, 3, seed) - 0.5) * 0.9 + (z(a, 7, seed * 3.1) - 0.5) * 0.8 + (z(a, 17, seed * 5.7) - 0.5) * 0.55);
}

/** Rinde an der Bruchstelle teilen. Liefert zwei Geometrien im Maßstab des Baums (Ursprung am Fuß): Stumpf und Rest */
function teile(kind, variant, s, sy, hb, farbe) {
  const g = geos(kind, variant, 0).bark, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, I = g.index, n = I.count, S = [s, sy, s];
  const ecke = (i) => [P.getX(i) * S[0], P.getY(i) * S[1], P.getZ(i) * S[2], N.getX(i), N.getY(i), N.getZ(i), C.getX(i) * farbe.r, C.getY(i) * farbe.g, C.getZ(i) * farbe.b];
  const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t), schnitt = [];
  const T = new Array(n / 3); for (let i = 0; i < n; i += 3) T[i / 3] = [ecke(I.getX(i)), ecke(I.getX(i + 1)), ecke(I.getX(i + 2))];
  for (const t of T) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if ((a[1] < hb) !== (b[1] < hb)) { const q = mix(a, b, (hb - a[1]) / (b[1] - a[1])); if (Math.hypot(q[0], q[2]) < 0.7 * s) schnitt.push(q); } }
  // Mitte und Halbmesser des Stamms auf dieser Höhe (dünne Äste zählen nicht)
  let cx = 0, cz = 0, r = 0.2 * s; const med = (l) => l.sort((a, b) => a - b)[l.length >> 1] ?? 0;
  if (schnitt.length > 6) { cx = med(schnitt.map((q) => q[0])); cz = med(schnitt.map((q) => q[2])); r = med(schnitt.map((q) => Math.hypot(q[0] - cx, q[2] - cz))); const gut = schnitt.filter((q) => Math.hypot(q[0] - cx, q[2] - cz) < r * 1.45); cx = gut.reduce((a, q) => a + q[0], 0) / gut.length; cz = gut.reduce((a, q) => a + q[2], 0) / gut.length; r = med(gut.map((q) => Math.hypot(q[0] - cx, q[2] - cz))); }
  const seed = Math.random() * 10, am = Math.min(0.17, r * 0.62), kante = riss(hb, seed, am), F = (v) => v[1] - kante(Math.atan2(v[2] - cz, v[0] - cx)), am2 = am * 1.3;
  const U = { p: [], n: [], c: [], s: [] }, O = { p: [], n: [], c: [], s: [] };
  const dazu = (M, a, b, c, w = SURF.bark) => { for (const v of [a, b, c]) { M.p.push(v[0], v[1], v[2]); M.n.push(v[3], v[4], v[5]); M.c.push(v[6], v[7], v[8]); M.s.push(w); } };
  const klippe = (t) => {   // Dreieck an der gezackten Kante teilen
    const f = t.map(F), oben = [], unten = []; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], fa = f[k], fb = f[(k + 1) % 3]; (fa >= 0 ? oben : unten).push(a); if ((fa >= 0) !== (fb >= 0)) { const q = mix(a, b, fa / (fa - fb)); oben.push(q); unten.push(q); } }
    for (let k = 2; k < oben.length; k++) dazu(O, oben[0], oben[k - 1], oben[k]); for (let k = 2; k < unten.length; k++) dazu(U, unten[0], unten[k - 1], unten[k]);
  };
  const fein = (t, l) => { if (!l) { klippe(t); return; } const a = mix(t[0], t[1], 0.5), b = mix(t[1], t[2], 0.5), c = mix(t[2], t[0], 0.5); fein([t[0], a, c], l - 1); fein([a, t[1], b], l - 1); fein([c, b, t[2]], l - 1); fein([a, b, c], l - 1); };
  for (const t of T) {
    const y0 = Math.min(t[0][1], t[1][1], t[2][1]), y1 = Math.max(t[0][1], t[1][1], t[2][1]), d = Math.min(...t.map((v) => Math.hypot(v[0] - cx, v[2] - cz)));
    if (y0 > hb + am2) dazu(O, ...t); else if (y1 < hb - am2) dazu(U, ...t); else if (d < r * 1.5) fein(t, 2); else dazu((y0 + y1) / 2 < hb ? U : O, ...t);
  }
  // Bruchfläche: vom Rand nach innen zerfasert, dazu lange Späne in Faserrichtung (oben und unten versetzt)
  const holz = (M, vz) => {
    const A = 72, R = 5, ring = []; const h0 = (a, q) => kante(a) + vz * ((1 - q) * 0.03 - 0.05 * Math.sin(q * 3) + 0.045 * Math.sin(a * 5 + q * 9 + seed) * (1 - q) + 0.03 * Math.sin(a * 11 - q * 17));
    for (let k = 0; k <= R; k++) { const q = 1 - k / R, l = []; for (let j = 0; j <= A; j++) { const a = j / A * 6.28318 - Math.PI, rr = r * (0.99 * q + 0.01), hh = k === 0 ? kante(a) : h0(a, q) * Math.min(1, q * 2) + (hb + vz * 0.02) * (1 - Math.min(1, q * 2)), f = HOLZ[(j * 7 + k * 3) % 4]; l.push([cx + Math.cos(a) * rr, hh, cz + Math.sin(a) * rr, 0, vz, 0, f[0] * (0.7 + 0.3 * q), f[1] * (0.7 + 0.3 * q), f[2] * (0.7 + 0.3 * q)]); } ring.push(l); }
    const flach = (a, b, c) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; let m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...m) || 1; m = m.map((v) => v / l); dazu(M, ...[a, b, c].map((v) => [v[0], v[1], v[2], ...m, v[6], v[7], v[8]]), 30); };
    const vier = (a, b, c, d) => { if (vz > 0) { flach(a, c, b); flach(b, c, d); } else { flach(a, b, c); flach(b, d, c); } };
    for (let k = 0; k < R; k++) for (let j = 0; j < A; j++) vier(ring[k][j], ring[k][j + 1], ring[k + 1][j], ring[k + 1][j + 1]);
    for (let i = 0; i < 46; i++) {   // Späne: schmale, spitz zulaufende Keile
      const a = rand(-3.14, 3.14), q = Math.sqrt(Math.random()) * 0.93, x = cx + Math.cos(a) * r * q, z = cz + Math.sin(a) * r * q, L = r * rand(0.25, 1) ** 2 * (i % 9 ? 1.7 : 3.2), w = r * rand(0.05, 0.13), y = kante(a) - vz * 0.05, kx = Math.cos(a) * rand(-0.05, 0.22) * L, kz = Math.sin(a) * rand(-0.05, 0.22) * L, f = HOLZ[i % 4], b = rand(0, 3.14), E = [];
      for (let k = 0; k < 4; k++) { const g2 = b + k * 1.5708, ww = k % 2 ? w * 0.4 : w; E.push([x + Math.cos(g2) * ww, y, z + Math.sin(g2) * ww, 0, 0, 0, f[0] * 0.8, f[1] * 0.8, f[2] * 0.8]); }
      const sp = [x + kx, y + vz * L, z + kz, 0, 0, 0, f[0] * 1.15, f[1] * 1.15, f[2] * 1.15]; for (let k = 0; k < 4; k++) vz > 0 ? flach(E[(k + 1) % 4], E[k], sp) : flach(E[k], E[(k + 1) % 4], sp);
    }
  };
  holz(U, 1); holz(O, -1);
  const bau = (M, dy) => { const q = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k); if (dy) { for (let i = 0; i < M.p.length; i += 3) { M.p[i] -= cx; M.p[i + 1] -= dy; M.p[i + 2] -= cz; } } q.setAttribute('position', f(M.p, 3)); q.setAttribute('normal', f(M.n, 3)); q.setAttribute('color', f(M.c, 3)); q.setAttribute('surf', f(M.s, 1)); q.computeBoundingSphere(); return q; };
  return { stumpf: bau(U, 0), rest: bau(O, hb), cx, cz, r };
}

export class Baumfall {
  constructor(flora) { this.flora = flora; this.warte = []; this.faellt = []; this.liegt = []; this.t = null; this.n = 0; }

  /** Explosion bei (x, y, z): Stämme im Umkreis R brechen. Die Druckwelle braucht einen Augenblick bis zum Stamm, dichte Wälder fallen nacheinander */
  druck(x, y, z, R, owner) {
    let i = 0; for (const b of this.flora.batches) { const A = ART[b.kind]; if (!A) continue; for (const it of b.list) {
      if (it.weg || it.aussen) continue; const d = Math.hypot(it.x - x, it.z - z) - 0.22 * it.s; if (d > R || y < it.y - 1.5 || y > it.y + A.Hs * it.s) continue;
      if (R > 3 && d > R * (0.6 + 0.4 * Math.abs(Math.sin(it.x * 7.3 + it.z * 3.1)))) continue;   // am Rand der Druckwelle halten manche Stämme
      it.weg = true; this.warte.push({ it, b, x, y, z, owner, k: Math.max(0, 1 - d / (R + 0.5)), t: G.time + Math.max(0, d) / 340 + (i++ ? rand(0.03, 0.12) * i : 0) });
    } }
  }

  update(dt, cam) {
    for (let i = 0; i < this.warte.length; i++) if (G.time >= this.warte[i].t) { this.brich(this.warte.splice(i, 1)[0]); break; }   // höchstens ein Baum je Bild
    for (let i = this.faellt.length - 1; i >= 0; i--) if (this.kippe(this.faellt[i], dt)) this.liegt.push(this.faellt.splice(i, 1)[0]);
    if (this.n++ % 12 === 0) for (const L of [this.liegt, this.faellt]) for (const f of L) this.stufe(f, cam);
  }
  stufe(f, cam) {   // Detailstufe des Laubs nach Entfernung
    const d = Math.hypot(f.m.position.x - cam.x, f.m.position.z - cam.z), l = d < 26 ? 0 : d < 75 ? 1 : 2; if (l === f.l) return; f.l = l; f.laub.geometry = geos(f.kind, f.it.variant, l).leaf;
  }

  brich({ it, b, x, y, z, owner, k }) {
    const F = this.flora, W = G.world, A = ART[b.kind], s = it.s, sy = it.sy ?? s, E = G.effects;
    b.bark.setVisibleAt(it.ib, false); b.leafHi.setVisibleAt(it.ih, false); b.leafLo.setVisibleAt(it.il, false); b.bild.sichtbar(it.ibild, false);
    if (it.col) W.removeCollider(it.col); const alt = []; W.stamp++; W._cellsAABB(it.x, it.z, it.x, it.z, (c) => { if (c.type === 1 && Math.abs(c.x - it.x) < 0.02 && Math.abs(c.z - it.z) < 0.02 && (c.tag === 'tree' || c.leaf)) alt.push(c); }); for (const c of alt) W.removeCollider(c);
    sichtFaellen(it);
    const hb = Math.max(0.32, Math.min(A.hoch * s, y - it.y + rand(-0.05, 0.15))), T = teile(b.kind, it.variant, s, sy, hb, it.farbe || new THREE.Color(1, 1, 1)), qR = new THREE.Quaternion().setFromAxisAngle(UP, it.rot), g = new THREE.Group();
    const st = new THREE.Mesh(T.stumpf, material()); st.position.set(it.x, it.y, it.z); st.quaternion.copy(qR); st.castShadow = st.receiveShadow = true; F.scene.add(st);
    W.addCyl(it.x, it.y - 0.3, it.z, T.r * 1.1, hb + 0.3, MAT.wood, { tag: 'tree', bullet: false }); W.addMesh(meshShape(T.stumpf), MAT.wood, { tag: 'tree', sight: true }, { x: it.x, y: it.y, z: it.z, s: 1, sy: 1, rot: it.rot });
    const stamm = new THREE.Mesh(T.rest, material()), laub = new THREE.Mesh(geos(b.kind, it.variant, 1).leaf, liegendLaub(b.kind, it.laubfarbe)); stamm.castShadow = stamm.receiveShadow = laub.castShadow = laub.receiveShadow = true; laub.userData.noAO = true;
    laub.position.set(-T.cx, -hb, -T.cz); laub.scale.set(s, sy, s); g.add(stamm, laub);
    // Fallrichtung: weg von der Explosion, bei Treffern genau am Stamm entscheidet der Zufall mit
    let dx = it.x - x, dz = it.z - z; const l = Math.hypot(dx, dz); if (l < 0.05) { dx = rand(-1, 1); dz = rand(-1, 1); } const a = this.richtung(it, Math.atan2(dz, dx) + rand(-0.2, 0.2), A.H * sy), D = V(Math.cos(a), 0, Math.sin(a));
    const fuss = V(T.cx, hb, T.cz).applyQuaternion(qR).add(V(it.x, it.y, it.z)), f = { it, kind: b.kind, A, g, m: g, stamm, laub, l: 1, qR, D, achse: V(D.z, 0, -D.x), P0: fuss, th: 0.03, om: 0.3 + 0.45 * k, H: A.H * sy - hb, r: T.r, s, owner, dreh: rand(-0.35, 0.35), prall: 0, T, t: 0 };
    this.ziel(f); g.position.copy(fuss); this.lage(f); F.scene.add(g); this.faellt.push(f); this.stufe(f, G.camera ? G.camera.position : fuss);
    if (G.audio && G.audio.baumBricht) G.audio.baumBricht(fuss.x, fuss.y, fuss.z);
    for (let i = 0; i < 26; i++) { const w = rand(0, 6.28), v = rand(2, 8), h = HOLZ[i % 4], c = new THREE.Color(h[0], h[1], h[2]).getHex(), L = rand(0.05, 0.22); E.chunk(fuss.x + Math.cos(w) * T.r, fuss.y + rand(-0.2, 0.2), fuss.z + Math.sin(w) * T.r, Math.cos(w) * v + D.x * 2, rand(1, 6), Math.sin(w) * v + D.z * 2, i % 4 ? c : 0x4a3524, rand(0.008, 0.02), rand(0.006, 0.014), L, 30); }
    for (let i = 0; i < 5; i++) E.smoke.spawn({ x: fuss.x + rand(-0.3, 0.3), y: fuss.y + rand(-0.2, 0.3), z: fuss.z + rand(-0.3, 0.3), vx: rand(-1, 1), vy: rand(0.2, 1), vz: rand(-1, 1), color: new THREE.Color(0xb8a27e), size: 0.4, grow: 1.1, life: rand(0.8, 1.6), alpha: 0.4, drag: 2, buoy: 0 });
    this.blaetter(f, 12);
  }

  /** Der Baum fällt dorthin, wo zwischen den Nachbarn am meisten Platz ist (höchstens gut 40° neben der Druckrichtung) */
  richtung(it, a0, L) {
    const nb = []; for (const b of this.flora.batches) if (ART[b.kind]) for (const o of b.list) if (o !== it && !o.weg) { const x = o.x - it.x, z = o.z - it.z, d = Math.hypot(x, z); if (d < L) nb.push([Math.atan2(z, x), d]); }
    let best = a0, bw = -1e9; for (let k = 0; k <= 12; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.125; let platz = 1.6; for (const [w, d] of nb) { const q = Math.cos(w - a) * d; if (q > 0) platz = Math.min(platz, Math.abs(Math.sin(w - a)) * d); } const wert = platz - Math.abs(a - a0) * 0.35; if (wert > bw) { bw = wert; best = a; } }
    return best;
  }
  /** Auflage unter dem fallenden Stamm: Boden, Mauern, Dächer, Autos – stehende Bäume zählen nicht */
  boden(x, z, maxY) { const W = G.world; let g = W.heightAt(x, z); W.stamp++; W._cellsAABB(x, z, x, z, (c) => { if (!c.solid || c.tag === 'tree' || !W.insideFoot(c, x, z, 0.05)) return; const t = W.topAt(c, x, z); if (t <= maxY && t > g) g = t; }); return g; }
  /** Endlage bestimmen: Das untere Ende rutscht vom Stumpf, der Stamm legt sich auf Boden, Mauern oder Dächer; die Krone federt ihn ab */
  ziel(f) {
    const W = G.world, D = f.D, B = V(f.P0.x + D.x * (f.r * 2 + 0.35), 0, f.P0.z + D.z * (f.r * 2 + 0.35)); B.y = this.boden(B.x, B.z, f.P0.y + 0.3) + f.r * 0.92; if (B.y > f.P0.y) B.y = f.P0.y;
    let best = Math.PI * 0.72, hart = null; const n = 18; for (let i = 3; i <= n; i++) {
      const l = f.H * i / n, t = (l + f.P0.y - f.it.y) / (f.H + f.P0.y - f.it.y), nah = f.A.ast(t) * f.s + f.r * (1 - t) * 0.9;
      let th = best; for (let k = 0; k < 4; k++) { const x = B.x + D.x * Math.sin(th) * l, z = B.z + D.z * Math.sin(th) * l, h = this.boden(x, z, B.y + l) + nah, c = Math.max(-0.95, Math.min(0.995, (h - B.y) / l)); th = Math.acos(c); }
      if (th < best) { best = th; const x = B.x + D.x * Math.sin(th) * l, z = B.z + D.z * Math.sin(th) * l; hart = this.boden(x, z, B.y + l) > W.heightAt(x, z) + 0.6 ? V(x, B.y + Math.cos(th) * l, z) : null; }
    }
    f.P1 = B; f.th1 = Math.max(0.25, best); f.hart = hart;
  }
  lage(f) {
    const e = Math.max(0, Math.min(1, (f.th - 0.8) / Math.max(0.2, f.th1 - 0.8))), k = e * e * (3 - 2 * e);
    f.g.position.lerpVectors(f.P0, f.P1, k); f.g.position.y += Math.sin(k * Math.PI) * 0.12;
    f.g.quaternion.setFromAxisAngle(f.achse, f.th).multiply(_q.setFromAxisAngle(UP, f.dreh * k)).multiply(f.qR);
  }
  kippe(f, dt) {
    f.t += dt; const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n;
    for (let i = 0; i < n; i++) {
      f.om += (14.7 / f.H * Math.sin(Math.min(f.th, 1.6)) - (f.A.laub ? 0.3 : 0.05) * f.om * Math.abs(f.om)) * h; f.th += f.om * h;
      if (f.th >= f.th1) { f.th = f.th1; if (f.prall === 0) this.aufschlag(f, f.om); if (f.prall++ > 3 || f.om < 0.14) { f.om = 0; this.lage(f); this.ruhe(f); return true; } f.om *= -0.2; }
    }
    this.lage(f); if (Math.random() < dt * 14) this.blaetter(f, 1); return false;
  }
  punkt(f, l, o = V()) { return o.set(0, 1, 0).applyAxisAngle(f.achse, f.th).multiplyScalar(l).add(f.g.position); }
  blaetter(f, n) { const E = G.effects, p = V(); for (let i = 0; i < n; i++) { this.punkt(f, f.H * rand(0.3, 1), p); const R = f.A.laub * f.s * 0.6; E.chunk(p.x + rand(-R, R), p.y + rand(-R, R) * 0.6, p.z + rand(-R, R), rand(-1, 1), rand(-0.5, 0.6), rand(-1, 1), f.A.blatt[i % f.A.blatt.length], rand(0.03, 0.055), 0.003, rand(0.02, 0.05), 9, f.A.laub ? 0.08 : 1); } }

  aufschlag(f, om) {
    const E = G.effects, wucht = Math.min(1.3, om * f.H / 14), m = this.punkt(f, f.H * 0.6);
    if (G.audio && G.audio.baumFaellt) G.audio.baumFaellt(m.x, m.y, m.z, wucht); this.blaetter(f, f.A.laub ? 46 : 10);
    for (let i = 0; i < 9; i++) { const p = this.punkt(f, f.H * (0.15 + 0.1 * i)), y = G.world.heightAt(p.x, p.z); E.smoke.spawn({ x: p.x, y: y + 0.25, z: p.z, vx: rand(-1.6, 1.6), vy: rand(0.2, 0.8), vz: rand(-1.6, 1.6), color: new THREE.Color(G.world.groundMat.puff).lerp(new THREE.Color(0xc8bea8), 0.3), size: rand(0.6, 1), grow: 1.5, life: rand(1.4, 2.6), alpha: 0.4 * wucht, drag: 1.8, fadeIn: 0.06, buoy: 0.05 }); }
    if (G.player) { const d = G.player.camPos.distanceTo(m); if (d < 30) G.player.addShake(0.55 * wucht * (1 - d / 30)); }
    if (f.hart && G.destruct) G.destruct.blast(f.hart.x, f.hart.y, f.hart.z, 1.4, 9000 * wucht, f.owner);
    // Wer unter dem Stamm steht, wird erschlagen; die Äste daneben reißen nur um
    const a = f.g.position, b = this.punkt(f, f.H * 0.92), dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
    for (const s of G.soldiers) { if (!s.alive) continue; const t = Math.max(0, Math.min(1, ((s.pos.x - a.x) * dx + (s.pos.z - a.z) * dz) / L2)), d = Math.hypot(a.x + dx * t - s.pos.x, a.z + dz * t - s.pos.z), y = a.y + (b.y - a.y) * t; if (y > s.pos.y + s.height() + 0.5 || y < s.pos.y - 1) continue;
      if (d < 0.5 && t < 0.85) s.damage(400, f.owner, { weapon: 'Umstürzender Baum', zone: 'torso', point: V(s.pos.x, s.pos.y + 1, s.pos.z), ix: f.D.x * 20, iy: -30, iz: f.D.z * 20, explosive: true });
      else if (d < f.A.laub * f.s * 0.55 && t > f.A.von) { s.damage(18, f.owner, { weapon: 'Umstürzender Baum', zone: 'torso' }); if (s.alive && s.umwerfen) s.umwerfen(s.pos.x - f.D.x, s.pos.y, s.pos.z - f.D.z, 0.1); } }
  }
  /** Der Baum liegt: Trefferform aus dem sichtbaren Stamm, begehbare Klötze entlang der Achse, Deckung durch die Krone, Wege neu rechnen */
  ruhe(f) {
    const W = G.world, g = f.g, dick = f.r * 1.4; g.updateMatrixWorld(true);
    const P = f.T.rest.attributes.position, tri = [], M = new THREE.BufferGeometry(), t0 = f.A.Hs * f.s; for (let i = 0; i < P.count; i += 3) { let w = 0; for (let k = 0; k < 3; k++) w = Math.max(w, Math.hypot(P.getX(i + k), P.getZ(i + k))); if (w < dick + P.getY(i) * 0.05 && P.getY(i) < t0) for (let k = 0; k < 3; k++) tri.push(P.getX(i + k), P.getY(i + k), P.getZ(i + k)); }
    if (tri.length) { M.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); W.addMesh(meshShape(M), MAT.wood, { tag: 'tree', sight: true }, { m: g.matrixWorld }); }
    const yaw = Math.atan2(f.D.x, f.D.z), n = Math.ceil(f.H * 0.8 / 0.9); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) { const l = (i + 0.5) / n * f.H * 0.8, p = this.punkt(f, l), r = f.r * (1 - l / f.H) ** 0.8; if (r < 0.07) break; const len = f.H * 0.8 / n * Math.sin(f.th), steig = Math.abs(Math.cos(f.th)) * f.H * 0.8 / n / 2; W.addBox(p.x, p.y - r - steig, p.z, r * 1.8, (r + steig) * 2, len, yaw, MAT.wood, { tag: 'tree', bullet: false }); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    if (f.A.laub) sichtFaellen(null, Array.from({ length: 6 }, (_, i) => { const t = f.A.von + (0.96 - f.A.von) * (i + 0.5) / 6, p = this.punkt(f, f.H * t); return { x: p.x, y: p.y - f.A.laub * f.s * 0.6, z: p.z, R: f.A.laub * f.s * (f.kind === 'pine' ? 1.15 * (1 - t) ** 0.7 + 0.2 : 0.8), H: f.A.laub * f.s * 1.3 * (f.kind === 'pine' ? 1.1 - t * 0.7 : 1), k: f.A.k }; }));
    if (G.nav && G.nav.refresh && x1 > x0) G.nav.refresh(Math.min(x0, f.it.x) - 1, Math.min(z0, f.it.z) - 1, Math.max(x1, f.it.x) + 1, Math.max(z1, f.it.z) + 1);
    for (const o of [f.stamm, f.laub]) { o.updateMatrixWorld(true); } g.matrixAutoUpdate = false; g.updateMatrix();
  }
  /** Shader der liegenden Stücke beim Laden übersetzen; gibt die Wegräumfunktion zurück */
  vorwaermen(x, y, z) {
    const g = new THREE.Group(); this.flora.batches.forEach((b, i) => { if (!ART[b.kind]) return; const m = new THREE.Mesh(geos(b.kind, 0, 1).leaf, liegendLaub(b.kind, null)); m.position.set(x + i * 0.3, y, z); m.scale.setScalar(0.1); m.castShadow = m.receiveShadow = true; m.userData.noAO = true; g.add(m); });
    if (g.children.length) { const q = new THREE.BoxGeometry(0.2, 0.2, 0.2), n = q.attributes.position.count; q.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(0.5), 3)); q.setAttribute('surf', new THREE.Float32BufferAttribute(new Array(n).fill(SURF.bark), 1)); const m = new THREE.Mesh(q, material()); m.position.set(x, y + 0.5, z); m.castShadow = m.receiveShadow = true; g.add(m); }
    this.flora.scene.add(g); return () => g.removeFromParent();
  }
}
const _q = new THREE.Quaternion();
