import * as THREE from 'three';
import { G } from '../core/context.js';
import { rand, makeRng } from '../core/utils.js';
import { applySurface, SURF } from './surface.js';
import { MAT } from './physics.js';

// Mauern brechen dort auf, wo sie getroffen werden: jedes Wandpaneel (destructibles.js, kind 'wall') besteht für Treffer aus kleinen Stücken (ca. 17 × 15 cm).
// Ist ein Stück mürbe geschossen, fällt es heraus: ein echtes Loch mit unregelmäßigem Rand, durch das man sehen und schießen kann. Am Rand platzt der Putz vom
// Ziegel, in Beton bleiben die Bewehrungsstäbe stehen. Stücke ohne Halt fallen mit; ist zu viel weg, stürzt das ganze Paneel ein.
let MATERIAL = null; const material = () => MATERIAL || (MATERIAL = applySurface(new THREE.MeshStandardMaterial({ vertexColors: true }), 'attr'));
const ART = (m) => (m === MAT.wood ? { kern: 0xc49a66, surf: SURF.planks, k: 2.2 } : m === MAT.concrete ? { kern: 0x8f8b84, surf: SURF.concrete, k: 2.6, eisen: true } : m === MAT.adobe ? { kern: 0xa07c55, surf: SURF.adobe, k: 3 } : { kern: 0x9a5c46, surf: SURF.brick, k: 2.8, putz: true });
const _c = new THREE.Color(), _w = new THREE.Color(0xd8d2c4);

/** Raster eines Paneels anlegen (beim ersten Treffer) */
function raster(o) {
  const quer = o.sx >= o.sz, L = quer ? o.sx : o.sz, th = quer ? o.sz : o.sx, c = Math.cos(o.yaw), s = Math.sin(o.yaw), A = ART(o.mat), holz = o.mat === MAT.wood, nu = Math.max(1, Math.round(L / (holz ? 0.27 : 0.17))), nv = Math.max(1, Math.round(o.sy / (holz ? 0.095 : 0.15)));   // Holz bricht in langen Stücken entlang der Maserung
  const R = makeRng(Math.abs(Math.round(o.x * 97 + o.y * 31 + o.z * 57)) + 1), P = new Float32Array((nu + 1) * (nv + 1) * 4);   // je Ecke: u, v vorn und Versatz hinten
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = (j * (nu + 1) + i) * 4, a = i && i < nu ? 1 : 0, b = j && j < nv ? 1 : 0; P[k] = -L / 2 + i / nu * L + a * (R() - 0.5) * 0.1; P[k + 1] = j / nv * o.sy + b * (R() - 0.5) * (holz ? 0.03 : 0.085); P[k + 2] = a * (R() - 0.5) * 0.06; P[k + 3] = b * (R() - 0.5) * 0.05; }
  o.loch = { quer, L, th, nu, nv, P, A, da: new Uint8Array(nu * nv).fill(1), D: new Float32Array(nu * nv), hp: o.hp0 / (nu * nv) * A.k, U: quer ? [c, -s] : [s, c], T: quer ? [s, c] : [c, -s], ab: new Uint8Array(nu * nv), mesh: null, R };
  // Hausecken tragen das Dach: der Streifen an der Ecke bricht an, fällt aber nie ganz heraus
  const e = eckseite(o); if (e) { const F = (o.loch.fest = new Uint8Array(nu * nv)); for (let j = 0; j < nv; j++) { const b = 0.3 + 0.2 * R(); for (let i = 0; i < nu; i++) { const a = ((i + 0.5) / nu - 0.5) * L; if (L / 2 - a * e < b || (e > 0 ? i === nu - 1 : i === 0)) F[j * nu + i] = 1; } } }
  return o.loch;
}
/** Liegt ein Ende des Paneels auf der Ecke eines Hauses? +1 / −1 = Seite, 0 = nein */
export function eckseite(o) {
  if (o.eck !== undefined) return o.eck; o.eck = 0; const B = G.map?.builder?.haeuser; if (!B) return 0; const quer = o.sx >= o.sz, L = (quer ? o.sx : o.sz) / 2, c = Math.cos(o.yaw), s = Math.sin(o.yaw), ux = quer ? c : s, uz = quer ? -s : c;
  for (const h of B) { if (Math.abs(h.cx - o.x) + Math.abs(h.cz - o.z) > h.w + h.d) continue; const hc = Math.cos(h.yaw), hs = Math.sin(h.yaw); for (const a of [-h.w / 2, h.w / 2]) for (const b of [-h.d / 2, h.d / 2]) { const x = h.cx + a * hc + b * hs, z = h.cz - a * hs + b * hc; for (const e of [1, -1]) if (Math.hypot(o.x + ux * L * e - x, o.z + uz * L * e - z) < 0.42) return (o.eck = e); } }
  return 0;
}
/** Eckpaneel stürzt ein: alles bis auf den tragenden Pfeiler bricht weg. Liefert false, wenn es keine Hausecke ist */
export function zumPfeiler(o) { if (!eckseite(o)) return false; if (!o.loch) raster(o); if (o.pfeiler) return true; o.pfeiler = true; o.loch.da.set(o.loch.fest); netz(o); kollision(o); return true; }

/** Netz des angeschlagenen Paneels: Vorder- und Rückseite, raue Bruchkanten, Bewehrung */
function netz(o) {
  const G0 = o.loch, { nu, nv, P, th, da, U, T, A } = G0, pos = [], nor = [], col = [], surf = [], yaw = [];
  const W = (u, v, t) => [o.x + U[0] * u + T[0] * t, o.y + v, o.z + U[1] * u + T[1] * t], E = (i, j, h) => { const k = (j * (nu + 1) + i) * 4; return h ? [P[k] + P[k + 2], P[k + 1] + P[k + 3]] : [P[k], P[k + 1]]; };
  const ecke = (p, n, c, s) => { pos.push(...p); nor.push(...n); col.push(c.r, c.g, c.b); surf.push(s); yaw.push(o.yaw); };
  const viereck = (a, b, c, d, n, farbe, s) => { const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], g = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], um = g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0; for (const q of um ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) ecke(q, n, farbe, s); };
  const wand = o.color, kern = new THREE.Color(A.kern), tief = kern.clone().multiplyScalar(0.62), rost = new THREE.Color(0x5a3a28), N1 = [T[0], 0, T[1]], N0 = [-T[0], 0, -T[1]], da2 = (i, j) => i >= 0 && j >= 0 && i < nu && j < nv && da[j * nu + i], fehlt = (i, j) => i >= 0 && j >= 0 && i < nu && j < nv && !da[j * nu + i];
  const h = th / 2, rauh = (i, j, q) => (((Math.sin(i * 127.1 + j * 311.7 + q * 74.7 + o.x) * 43758.5453) % 1) + 1) % 1;
  const Bl = new Int8Array(nu * nv * 2).fill(-1), blank = (i, j, s) => { const k = j * nu + i, q = k * 2 + s; if (Bl[q] >= 0) return Bl[q]; let r = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (fehlt(i + a, j + b)) r += a && b ? 0.6 : 1; return (Bl[q] = (A.putz && o.surf === SURF.plaster && r && rauh(i, j, s) < 0.32 + r * 0.25) || (G0.ab[k] & (s ? 1 : 2)) ? 1 : 0); };
  // Kante (i, j) nach rechts (d = 0) oder nach oben (d = 1): gebrochen, wenn dahinter etwas fehlt oder Putz an Ziegel grenzt; dann ausgezackt statt gerade
  const TEIL = 5, vor = U[0] * T[1] - U[1] * T[0] < 0 ? 1 : 0, bruch = (i, j, d, s) => { const a = da2(i, j), b = d ? da2(i - 1, j) : da2(i, j - 1); return a && b ? blank(i, j, s) !== (d ? blank(i - 1, j, s) : blank(i, j - 1, s)) : (a || b) ? (d ? fehlt(i, j) || fehlt(i - 1, j) : fehlt(i, j) || fehlt(i, j - 1)) : false; };
  const linie = (i, j, d, s, auf) => { const a = E(i, j, !s), b = d ? E(i, j + 1, !s) : E(i + 1, j, !s); if (!auf) return [a, b]; const L = []; for (let q = 0; q <= TEIL; q++) { const z = q / TEIL, m = q && q < TEIL ? 1 : 0, faser = o.mat === MAT.wood, x = m * (rauh(i * 7 + q, j * 3 + d, 11 + s) - 0.5) * (faser ? (d ? 0.23 : 0.012) : q % 2 ? 0.05 : 0.03), y = m * (rauh(i * 3 + d, j * 7 + q, 17 + s) - 0.5) * (faser ? 0.008 : 0.02); L.push([a[0] + (b[0] - a[0]) * z + (d ? x : y), a[1] + (b[1] - a[1]) * z + (d ? y : x)]); } return L; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const k = j * nu + i;
    if (!da[k]) { if (A.eisen) { const u = -G0.L / 2 + i / nu * G0.L, v = j / nv * o.sy, u2 = u + G0.L / nu, v2 = v + o.sy / nv, r = 0.005; if (i % 2) for (const s of [-r, r]) viereck(W(u - r, v - 0.03, s), W(u + r, v - 0.03, s), W(u + r, v2 + 0.03, s), W(u - r, v2 + 0.03, s), s > 0 ? N1 : N0, rost, SURF.rust); if (j % 2) for (const s of [-r, r]) viereck(W(u - 0.03, v - r, s), W(u2 + 0.03, v - r, s), W(u2 + 0.03, v + r, s), W(u - 0.03, v + r, s), s > 0 ? N1 : N0, rost, SURF.rust); } continue; }
    for (const s of [1, 0]) {   // Seiten: am Lochrand ist der Putz ab, der Ziegel liegt frei
      const t = s ? h : -h, F = blank(i, j, s) ? kern : wand, f = blank(i, j, s) ? A.surf : o.surf ?? A.surf, N = s ? N1 : N0, K = [[i, j, 0], [i + 1, j, 1], [i, j + 1, 0], [i, j, 1]].map((q) => bruch(...q, s));
      if (!K.some((q) => q)) { viereck(W(...E(i, j, !s), t), W(...E(i + 1, j, !s), t), W(...E(i + 1, j + 1, !s), t), W(...E(i, j + 1, !s), t), N, F, f); continue; }
      const R = [...linie(i, j, 0, s, K[0]).slice(0, -1), ...linie(i + 1, j, 1, s, K[1]).slice(0, -1), ...linie(i, j + 1, 0, s, K[2]).reverse().slice(0, -1), ...linie(i, j, 1, s, K[3]).reverse().slice(0, -1)], a = E(i, j, !s), b = E(i + 1, j + 1, !s), M = W((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, t);
      for (let q = 0; q < R.length; q++) { const x = W(...R[q], t), y = W(...R[(q + 1) % R.length], t); for (const e of s !== vor ? [M, x, y] : [M, y, x]) ecke(e, N, F, f); }
    }
    for (const [di, dj, a, b, e] of [[-1, 0, [i, j], [i, j + 1], [i, j, 1]], [1, 0, [i + 1, j], [i + 1, j + 1], [i + 1, j, 1]], [0, -1, [i, j], [i + 1, j], [i, j, 0]], [0, 1, [i, j + 1], [i + 1, j + 1], [i, j + 1, 0]]]) {
      if (da2(i + di, j + dj)) continue; const innen = fehlt(i + di, j + dj), n = [U[0] * di, dj, U[1] * di];
      if (!innen) { viereck(W(...E(...a, 0), h), W(...E(...b, 0), h), W(...E(...b, 1), -h), W(...E(...a, 1), -h), n, wand, o.surf ?? A.surf); continue; }
      // Bruchkante in drei Streifen mit unregelmäßigem Vorsprung, entlang der ausgezackten Linien von Vorder- und Rückseite
      const v = linie(...e, 1, true), r = linie(...e, 0, true), m = (z, w) => v.map((p, q) => { const d = (rauh(e[0] * 5 + (e[2] ? 0 : q), e[1] * 5 + (e[2] ? q : 0), w) - 0.35) * Math.min(0.07, th * 0.4); return [p[0] + (r[q][0] - p[0]) * z + di * d, p[1] + (r[q][1] - p[1]) * z + dj * d]; });
      const S = [[v, h], [m(0.33, 3), h * 0.34], [m(0.67, 5), -h * 0.34], [r, -h]]; for (let z = 0; z < 3; z++) { const g = (z - 1) * -0.35, nn = [n[0] + T[0] * g, n[1], n[2] + T[1] * g], l = Math.hypot(...nn), N = nn.map((q) => q / l); for (let q = 0; q < TEIL; q++) viereck(W(...S[z][0][q], S[z][1]), W(...S[z][0][q + 1], S[z][1]), W(...S[z + 1][0][q + 1], S[z + 1][1]), W(...S[z + 1][0][q], S[z + 1][1]), N, z === 1 ? tief : kern, A.surf); }
    }
  }
  const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['surf', surf, 1], ['surfYaw', yaw, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); g.computeBoundingSphere();
  if (G0.mesh) { G0.mesh.geometry.dispose(); G0.mesh.geometry = g; } else { const m = (G0.mesh = new THREE.Mesh(g, material())); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; G.scene.add(m); o.im.setMatrixAt(o.idx, new THREE.Matrix4().makeScale(0, 0, 0)); o.im.instanceMatrix.needsUpdate = true; }
}

/** Kollision: verbliebene Stücke zu möglichst großen Rechtecken zusammenfassen */
function kollision(o) {
  const { nu, nv, L, th, da, U, quer } = o.loch, frei = Uint8Array.from(da), a = o.cols[0], opt = { mat: a.mat, surf: a.surf }; for (const c of o.cols) G.world.removeCollider(c); o.cols = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (!frei[j * nu + i]) continue; let w = 1, h = 1; while (i + w < nu && frei[j * nu + i + w]) w++; for (; j + h < nv; h++) { let voll = true; for (let q = 0; q < w; q++) if (!frei[(j + h) * nu + i + q]) { voll = false; break; } if (!voll) break; }
    for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) frei[(j + y) * nu + i + q] = 0;
    const u = -L / 2 + (i + w / 2) / nu * L, l = w / nu * L, c = G.world.addBox(o.x + U[0] * u, o.y + j / nv * o.sy, o.z + U[1] * u, quer ? l : th, h / nv * o.sy, quer ? th : l, o.yaw, opt.mat); c.genau = true; c.surf = opt.surf; c.dest = o; o.cols.push(c);
  }
}

const wuerfel = (i, j, s) => { const q = Math.sin(i * 127.1 + j * 311.7 + s * 53.3) * 43758.5453; return q - Math.floor(q); };
/** weiches Zufallsfeld 0,45 … 1,5 */
function feld(x, y, s) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return 0.45 + 1.05 * ((wuerfel(i, j, s) * (1 - u) + wuerfel(i + 1, j, s) * u) * (1 - v) + (wuerfel(i, j + 1, s) * (1 - u) + wuerfel(i + 1, j + 1, s) * u) * v); }

/** Steht hinter dem Paneelrand wirklich etwas (Nachbarpaneel, Boden, Decke, Sturz)? Kurzer Strahl quer durch die Mauerflucht knapp jenseits des Randes */
function gehalten(o, a, b) { const { U, T, th } = o.loch, w = th / 2 + 0.06, px = o.x + U[0] * a, pz = o.z + U[1] * a, y = o.y + b; if (y < G.world.heightAt(px, pz) + 0.12) return true; return !!G.world.raycast(px + T[0] * w, y, pz + T[1] * w, -T[0], 0, -T[1], w * 2, 'bullet', null, false); }
/** Stücke ohne Halt fallen mit heraus: Halt gibt nur ein Rand, an dem wirklich etwas anschließt. Dünne Zacken, die nur noch an einer Kante hängen, brechen ebenfalls ab */
function haltlos(o, weg) {
  const { nu, nv, L, da } = o.loch, n = nu * nv, R = new Uint8Array(n), e = 0.07, raus = (k) => { da[k] = 0; weg.push(k); };
  for (let i = 0; i < nu; i++) { const a = ((i + 0.5) / nu - 0.5) * L; if (da[i] && gehalten(o, a, -e)) R[i]++; const k = (nv - 1) * nu + i; if (da[k] && gehalten(o, a, o.sy + e)) R[k]++; }
  for (let j = 0; j < nv; j++) { const b = (j + 0.5) / nv * o.sy, k = j * nu; if (da[k] && gehalten(o, -L / 2 - e, b)) R[k]++; if (da[k + nu - 1] && gehalten(o, L / 2 + e, b)) R[k + nu - 1]++; }
  for (let lauf = 0, neu = true; neu && lauf < 6; lauf++) { neu = false; for (let k = 0; k < n; k++) { if (!da[k]) continue; const i = k % nu; if (o.loch.fest?.[k]) continue; if (R[k] + (i && da[k - 1]) + (i < nu - 1 && da[k + 1]) + (k >= nu && da[k - nu]) + (k < n - nu && da[k + nu]) < 2) { raus(k); neu = true; } } }
  const halt = new Uint8Array(n), S = []; for (let k = 0; k < n; k++) if (da[k] && (R[k] || o.loch.fest?.[k])) { halt[k] = 1; S.push(k); }
  while (S.length) { const k = S.pop(), i = k % nu; for (const [ok, m] of [[i, k - 1], [i < nu - 1, k + 1], [k >= nu, k - nu], [k < n - nu, k + nu]]) if (ok && da[m] && !halt[m]) { halt[m] = 1; S.push(m); } }
  for (let k = 0; k < n; k++) if (da[k] && !halt[k] && !o.loch.fest?.[k]) raus(k);
}

/** Treffer: Energie auf das getroffene Stück und seine Nachbarn. Liefert true, wenn das ganze Paneel einstürzen soll */
export function lochTreffer(o, energie, x, y, z, dx, dz, weit = 0) {
  const Q = o.loch || raster(o), { nu, nv, L, th, da, D, U, T, A } = Q, u = (x - o.x) * U[0] + (z - o.z) * U[1], v = y - o.y, ci = Math.max(0, Math.min(nu - 1, Math.floor((u / L + 0.5) * nu))), cj = Math.max(0, Math.min(nv - 1, Math.floor(v / o.sy * nv))), weg = [];
  const gib = (i, j, e) => { if (i < 0 || j < 0 || i >= nu || j >= nv) return; const k = j * nu + i; if (!da[k] || Q.fest?.[k]) return; D[k] += e; if (D[k] >= Q.hp) { da[k] = 0; weg.push(k); } };
  // Druckwelle: zusammenhängende Ausbrüche statt einzelner Lücken wie auf einem Schachbrett
  if (weit) { const wurf = Math.random() * 90; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = ((i + 0.5) / nu - 0.5) * L - u, b = (j + 0.5) / nv * o.sy - v; gib(i, j, energie * Math.exp(-(a * a + b * b) / (weit * weit)) * feld(i / 2.7, j / 2.7, wurf)); } }
  else { gib(ci, cj, energie); for (const [i, j, k] of [[1, 0, 0.22], [-1, 0, 0.22], [0, 1, 0.22], [0, -1, 0.22], [1, 1, 0.1], [-1, 1, 0.1], [1, -1, 0.1], [-1, -1, 0.1]]) gib(ci + i, cj + j, energie * k * (0.6 + Math.random() * 0.8)); }
  const vorn = (x - o.x) * T[0] + (z - o.z) * T[1] > 0, k0 = cj * nu + ci; if (A.putz && o.surf === SURF.plaster && D[k0] > Q.hp * 0.45 && !(Q.ab[k0] & (vorn ? 1 : 2))) { Q.ab[k0] |= vorn ? 1 : 2; if (!weg.length && Q.mesh) netz(o); }   // Putz fällt vor dem Ziegel
  if (!weg.length) return false;
  haltlos(o, weg);
  let rest = 0; for (const q of da) rest += q; if (rest < nu * nv * 0.4 && !o.pfeiler) return true;
  // Brocken und Staub nach beiden Seiten, der größere Teil fliegt mit dem Geschoss hinaus
  const E = G.effects, holz = o.mat === MAT.wood; if (E) for (const k of weg) {
    const i = k % nu, j = (k - i) / nu, a = ((i + 0.5) / nu - 0.5) * L, px = o.x + U[0] * a, py = o.y + (j + 0.5) / nv * o.sy, pz = o.z + U[1] * a, n = holz ? 3 : 4;
    const viel = weg.length > 12 ? 0.45 : 1;   // viele kleine Krümel, wenige Brocken: die Größe fällt steil ab
    for (let q = 0; q < Math.ceil(n * 1.5 * viel); q++) { const s = q % 3 ? 1 : -0.7, t = rand(0.6, 3.2) * s, g = 0.009 + 0.05 * Math.random() ** 3.2; _c.set(q % 2 ? A.kern : o.color.getHex()).multiplyScalar(rand(0.7, 1.05));
      E.chunk(px + rand(-0.06, 0.06), py + rand(-0.06, 0.06), pz + rand(-0.06, 0.06), dx * t + rand(-0.6, 0.6), rand(0, 1.8), dz * t + rand(-0.6, 0.6), _c.getHex(), holz ? rand(0.008, 0.028) : g * rand(0.9, 1.5), holz ? rand(0.004, 0.012) : g * rand(0.5, 0.9), holz ? rand(0.03, 0.18) : g, 60); }
    for (let q = 0; q < 12 * viel; q++) { const s = q % 3 ? 1 : -0.7, t = rand(0.8, 4.5) * s; _c.set(q % 3 ? A.kern : o.color.getHex()).multiplyScalar(rand(0.65, 1.1)); E.particle(px + rand(-0.07, 0.07), py + rand(-0.07, 0.07), pz + rand(-0.07, 0.07), dx * t + rand(-0.9, 0.9), rand(-0.2, 2.2), dz * t + rand(-0.9, 0.9), _c.getHex(), rand(0.0025, 0.008), rand(0.6, 1.3), 1, 0.7); }
    if (weg.length < 6) E.puff(px, py, pz, A.kern, holz ? 0.06 : 0.12, 2, 0.4, 2.2, th * 0.4); else if (k % 9 === 0) E.staub(px, py - 0.3, pz, 0.7, 0.7, dx, dz, _c.set(A.kern).lerp(_w, 0.5).clone(), 2);
  }
  if (E) E.removeDecals(o, (a, b, c) => { const p = (a - o.x) * U[0] + (c - o.z) * U[1], i = Math.floor((p / L + 0.5) * nu), j = Math.floor((b - o.y) / o.sy * nv); return !da[Math.max(0, Math.min(nv - 1, j)) * nu + Math.max(0, Math.min(nu - 1, i))]; });
  if (G.audio && weg.length > 1) G.audio.breakSound(holz ? 'wood' : 'brocken', x, y, z);
  netz(o); kollision(o); if (G.nav) G.nav.refresh(o.x - 1, o.z - 1, o.x + 1, o.z + 1);
  return false;
}
/** Paneel ist eingestürzt: Netz entfernen */
export function lochWeg(o) { if (o.loch?.mesh) { G.scene.remove(o.loch.mesh); o.loch.mesh.geometry.dispose(); o.loch.mesh = null; } }
/** Paneel verschwunden: hängen die Reste angeschossener Nachbarn jetzt in der Luft? */
export function lochNachbarn(o, alle) {
  for (const q of alle) { if (q === o || !q.alive || !q.loch || !q.loch.mesh || Math.abs(q.x - o.x) > 4 || Math.abs(q.z - o.z) > 4 || Math.abs(q.y - o.y) > 4) continue;
    const weg = []; haltlos(q, weg); if (!weg.length) continue; let rest = 0; for (const v of q.loch.da) rest += v; if (!rest) { for (const c of q.cols) G.world.removeCollider(c); q.cols = []; q.alive = false; lochWeg(q); } else { netz(q); kollision(q); } if (G.effects) G.effects.removeDecals(q); }
}
