import * as THREE from 'three';
import * as A from './anlagen.js';
import { G } from '../core/context.js';
import { MAT, meshShape } from './physics.js';
import { bauen, modell, trefferform } from './modelle.js';
import { MOEBEL, LAUFFORM } from './moebel.js';

// Aufstellen der Bauwerke aus anlagen.js und der gemodelten Gegenstände: Darstellung über Requisiten, Geschosse treffen die sichtbare Form,
// zum Laufen gibt es einfache Quader. Die Funktionen werden dem Builder angehängt (world/builder.js).
const lageM = (x, y, z, yaw = 0, s = 1) => new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z);
const FORM = new Map(), _box = new THREE.Box3();
/** Trefferform eines Modells aus der Fernfassung (wenige Dreiecke), mit Hüllquader */
function form(art) { if (!FORM.has(art)) { const g = bauen(art, modell(art).teile, true); g.computeBoundingBox(); FORM.set(art, { s: meshShape(g), b: g.boundingBox.clone() }); } return FORM.get(art); }
/** Hüllquader eines Möbels oder gemodelten Gegenstands */
export const mass = (art) => form(art in MOEBEL ? MOEBEL[art]().art : art).b;
const LAUF = { bullet: false, sight: false };

export const AUFBAUTEN = {
  /** Modell aus anlagen.js mit Trefferform aufstellen */
  _anlage(a, x, y, z, yaw = 0, { farbe = 0xffffff, mat = MAT.metal, treffer = true, sight = false } = {}) {
    const M = lageM(x, y, z, yaw), r = this.req.add(a.art, M, farbe); if (treffer) this.world.addMesh(a.form, mat, { sight }, { m: M }); return r;
  },
  /** Fensterladen oder Türblatt: Trefferform (cols null) und Anmeldung */
  _laden(art, r, cols) { this._bewegt(art, r, cols || [this.world.addMesh(form(r.art).s, MAT.wood, { sight: false }, { m: r.m })], MAT.wood); },
  /** Gegenstand bei der Treffer-Physik anmelden (world/bewegt.js) */
  _bewegt(art, r, cols, mat, tag = null) { if (!G.bewegt || !mat) return; const F = form(r.art), o = G.bewegt.add(art, r, cols, F.b, F.s, mat); if (o) o.tag = tag; },
  /** tiefster Bodenpunkt unter den Stützen (lokale Punkte) */
  _tief(x, z, yaw, P) { const f = this.frame(x, z, yaw, 0); return Math.min(...P.map((p) => this.ground(...f.p(...p)))); },
  /** gemodelter Gegenstand (modelle.js) mit Kollision; steht auf dem Gelände und neigt sich mit. fest: Laufkollision, deckung: Deckung für die Gegner */
  ding(art, x, z, yaw = 0, farbe = 0xffffff, { mat = MAT.concrete, y = null, fest = true, deckung = false, s = 1, sicht = false, neigen = true, schutz = true } = {}) {
    const F = form(art), b = F.b, w = (b.max.x - b.min.x) * s, d = (b.max.z - b.min.z) * s, h = b.max.y * s; if (schutz && this.doorBlocked(x, z, Math.hypot(w, d) / 2)) return false;
    const auf = y !== null, y0 = auf ? y : this.ground(x, z) - 0.015, M = lageM(x, y0, z, yaw, s); let N = null;
    if (!auf && neigen) { const n = this.terrain.normalAt(x, z), v = new THREE.Vector3(n.x, n.y, n.z); if (v.y < 0.9) return false; N = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v)); M.copyPosition(new THREE.Matrix4()); M.premultiply(N).setPosition(x, y0, z); }
    const r = this.req.add(art, M, farbe), C = []; if (mat) C.push(this.world.addMesh(F.s, mat, { sight: sicht }, s === 1 ? { m: M } : { x, y: y0, z, rot: yaw, s }));
    if (fest) { const c = _box.copy(b), cx = (c.min.x + c.max.x) / 2 * s, cz = (c.min.z + c.max.z) / 2 * s, q = Math.cos(yaw), t = Math.sin(yaw); C.push(this.world.addBox(x + cx * q + cz * t, y0, z - cx * t + cz * q, w * 0.96, h, d * 0.96, yaw, mat || MAT.concrete, LAUF)); }
    if (s === 1) this._bewegt(art, r, C, mat);
    if (deckung) this.coverSpots.push({ x, z, r: Math.max(w, d) / 2, h, wall: true, yaw: w > d ? yaw : yaw + Math.PI / 2 }); return r;
  },
  /** Möbel/Hofgegenstand aus moebel.js. y = Höhe der Standfläche (null: Gelände), stoff = Material für Geschosse, fest/deckung wie bei ding */
  moebel(art, x, z, yaw = 0, farbe = 0xffffff, { y = null, stoff = MAT.wood, fest = true, deckung = false, frei = 0 } = {}) {
    if (stoff === null && fest === false) stoff = { haengelampe: MAT.sheet, bild: MAT.wood }[art] ?? null;
    const a = MOEBEL[art](), F = form(a.art).b, L = LAUFFORM[art], y0 = y ?? this.ground(x, z) - 0.01, M = lageM(x, y0, z, yaw), q = Math.cos(yaw), t = Math.sin(yaw), ort = (u, v) => [x + u * q + v * t, z - u * t + v * q];
    if (y === null && !frei && this.doorBlocked(x, z, Math.hypot(F.max.x - F.min.x, F.max.z - F.min.z) / 2)) return false; if (y === null && this.terrain.normalAt(x, z).y < 0.93) return false;
    const r = this.req.add(a.art, M, farbe), C = []; if (stoff !== null) C.push(this.world.addMesh(a.form, stoff, { sight: false }, { m: M }));
    if (fest) for (const [x0, x1, h0, h1, z0, z1] of L || [[F.min.x, F.max.x, 0, F.max.y, F.min.z, F.max.z]]) { const [u, v] = ort((x0 + x1) / 2, (z0 + z1) / 2); C.push(this.world.addBox(u, y0 + h0, v, x1 - x0, h1 - h0, z1 - z0, yaw, stoff ?? MAT.wood, LAUF)); }
    if (art === 'haengelampe') G.bewegt?.pendel(r, C[0], a.form, MAT.sheet); else this._bewegt(art, r, C, stoff);
    if (deckung) { const w = F.max.x - F.min.x, d = F.max.z - F.min.z; this.coverSpots.push({ x, z, r: Math.max(w, d) / 2, h: F.max.y, wall: true, yaw: w > d ? yaw : yaw + Math.PI / 2 }); } return r;
  },
  /** Reihe gleicher Gegenstände (z. B. Betonleitwände) von (x0,z0) nach (x1,z1); laengs = Achse des Modells in der Reihe ('x' | 'z') */
  reihe(art, x0, z0, x1, z1, farbe, o = {}) { const F = form(art).b, l = (o.laengs === 'z' ? F.max.z - F.min.z : F.max.x - F.min.x) + (o.luecke ?? 0.04), L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.floor(L / l)), a = Math.atan2(x1 - x0, z1 - z0) + (o.laengs === 'z' ? 0 : -Math.PI / 2); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (o.fehlt?.includes(i)) continue; this.ding(art, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, a + (this.rng() - 0.5) * (o.schief ?? 0.05), farbe, { deckung: true, ...o }); } },

  /** Gittermast mit halber Breite a0 (unten) und a1 (oben), Höhe H */
  mast(x, z, a0, a1, H, yaw = 0) { const P = [[-a0, -a0], [a0, -a0], [a0, a0], [-a0, a0]], y = this._tief(x, z, yaw, P), f = this.frame(x, z, yaw, 0); this._anlage(A.gittermast(a0, a1, H), x, y, z, yaw); for (const p of P) { const [u, v] = f.p(...p); this.world.addBox(u, y, v, 0.3, 2.6, 0.3, yaw, MAT.metal, LAUF); } },
  wasserturm(x, z, L, H, R, TH, farbe = 0xb9b4a4) { const P = [[-L, -L], [L, -L], [L, L], [-L, L]], y = this._tief(x, z, 0, P); this._anlage(A.wasserturm(L, H, R, TH, farbe), x, y, z, 0, { mat: MAT.sheet }); for (const [u, v] of P) this.world.addBox(x + u, y, z + v, 0.28, H, 0.28, 0, MAT.metal, LAUF); this.world.addBox(x, y, z, 0.4, H, 0.4, 0, MAT.metal, LAUF); },
  /** Portalkran; boom = [z0, z1] Ausleger längs z oder null; katze = [x, z]; haken = Hakenhöhe über y */
  kran(x, y, z, w, d, H, boom, katze, haken) { this._anlage(A.portalkran(w, d, H, boom, katze, haken), x, y, z); for (const u of [-w, w]) { for (const v of [-d, d]) { this.world.addBox(x + u, y + 1.2, z + v, 1, H - 1.2, 1, 0, MAT.metal, LAUF); this.world.addBox(x + u, y, z + v, 0.7, 1.25, 2.7, 0, MAT.metal, LAUF); } this.world.addBox(x + u, y + 1.2, z, 0.8, 0.9, 2 * d + 2.6, 0, MAT.metal, LAUF); } },
  /** Abgestellter Hubschrauber (Nase bei lokal −z), Kabine begehbar; Geschosse treffen die sichtbare Form */
  heli(x, z, yaw = 0, farbe = 0x3b4230) {
    const y = this.ground(x, z), f = this.frame(x, z, yaw, 0), M = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z), T = modell('heli').teile.filter((t) => ['zelle', 'tuer', 'boden', 'scheiben', 'reifen', 'fahrwerk', 'kopf', 'anbau'].includes(t[1])), L = { bullet: false, tag: 'car' };
    const r = this.req.add('heli', M, farbe), Q = (u, y0, y1, v0, v1, w) => { const [p, q] = f.p(u, (v0 + v1) / 2); this.world.addBox(p, y + y0, q, w, y1 - y0, v1 - v0, yaw, MAT.sheet, L); };
    Q(0, 0.45, 2.3, -3.7, -1.5, 2.1); Q(0, 0.45, 2.5, 1.35, 3.6, 2.2); Q(0, 0.4, 0.7, -1.5, 1.35, 2.24); Q(0, 2.44, 3.1, -1.7, 2.6, 1.9); Q(0, 1.7, 2.6, 3.6, 8.8, 0.6); Q(0, 1.9, 4.2, 8.8, 10.2, 0.3); for (const s of [-1, 1]) Q(s * 1.3, 0, 0.8, -1.7, -0.9, 0.35);
    this.world.addMesh(trefferform('heli', T), MAT.sheet, { tag: 'car' }, { m: M }); this.belegt.push([x, z, 4], [...f.p(0, 6), 2.5]); this.houseRects.push({ cx: x, cz: z, yaw, w: 2.8, d: 7.6 }); this.coverSpots.push({ x, z, r: 2.2, h: 1.5 }); return r;
  },
  laterne(x, z, H = 7, doppelt = false, yaw = 0) { const y = this.ground(x, z); this._anlage(A.lichtmast(H, doppelt), x, y, z, yaw); this.world.addCyl(x, y, z, 0.1, H, MAT.metal, LAUF); },
  strommast(x, z, yaw = 0, H = 8) { const y = this.ground(x, z); this._anlage(A.strommast(H), x, y, z, yaw, { mat: MAT.wood }); this.world.addCyl(x, y, z, 0.14, H, MAT.wood, LAUF); return [x, y + H - 0.44, z]; },
  /** drei durchhängende Drähte zwischen zwei Strommasten (Köpfe aus strommast), quer = Richtung der Traverse */
  leitung(P, Q, yaw) { const c = Math.cos(yaw), s = -Math.sin(yaw); for (const o of [-1, -0.5, 0.5, 1]) { const p = [], n = 12, L = Math.hypot(Q[0] - P[0], Q[2] - P[2]), h = L * 0.022; for (let i = 0; i <= n; i++) { const t = i / n; p.push(new THREE.Vector3(P[0] + o * c + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t - 4 * h * t * (1 - t), P[2] + o * s + (Q[2] - P[2]) * t)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), n, 0.012, 3, false); this.add(g, 0x1c1c1c, 0, false, -1); } },
  zelt(x, z, yaw = 0) { const y = this._tief(x, z, yaw, [[-1.6, -2.2], [1.6, -2.2], [1.6, 2.2], [-1.6, 2.2]]) + 0.02; this._anlage(A.zelt(), x, y, z, yaw, { mat: MAT.foliage, treffer: false }); this.world.addBox(x, y, z, 3.2, 1.6, 4.5, yaw, MAT.foliage, { solid: true, bullet: false }); },
  fahnenmast(x, z, H, b, h, farbe, yaw = 0) { const y = this.ground(x, z); this._anlage(A.fahne(H, b, h), x, y, z, yaw, { farbe, treffer: false }); this.world.addCyl(x, y, z, 0.06, H, MAT.metal); },
  heuballen(x, z, yaw = 0) { return this.ding('ballen', x, z, yaw, 0xffffff, { mat: MAT.dirt, deckung: true, sicht: true }); },
  brunnen(x, z, r = 1.05, yaw = 0) { const y = this.ground(x, z) - 0.05; this._anlage(A.brunnen(r), x, y, z, yaw, { mat: MAT.stone }); this.world.addCyl(x, y, z, r, 0.88, MAT.stone, LAUF); const f = this.frame(x, z, yaw, 0); for (const s of [-1, 1]) { const [u, v] = f.p(s * (r - 0.12), 0); this.world.addBox(u, y, v, 0.13, 2.35, 0.13, yaw, MAT.wood); } },
  marktstand(x, z, yaw, farbe) { const y = this.ground(x, z) - 0.02, f = this.frame(x, z, yaw, 0), v = Math.floor(Math.abs(Math.sin(x * 7.3 + z)) * 3); this._anlage(A.marktstand(farbe, v), x, y, z, yaw, { mat: MAT.wood, treffer: false }); const [u, w] = f.p(0, 0.72); this.world.addBox(u, y, w, 2.6, 0.86, 1.0, yaw, MAT.wood); for (const [a, b] of [[-1.35, -1.1], [1.35, -1.1], [-1.35, 1.1], [1.35, 1.1]]) { const [p, q] = f.p(a, b); this.world.addCyl(p, y, q, 0.045, 2.3, MAT.wood); } this.coverSpots.push({ x: u, z: w, r: 1.3, h: 0.86, wall: true, yaw }); },
  /** liegender Stamm, Achse = lokales x; ohne y am Hang aufgelegt */
  stamm(x, z, len, r, yaw = 0, { y = null, v = 0, fest = true, deckung = false } = {}) {
    const ex = Math.cos(yaw) * len * 0.43, ez = -Math.sin(yaw) * len * 0.43, h0 = this.ground(x - ex, z - ez), h1 = this.ground(x + ex, z + ez), k = y === null ? Math.atan2(h1 - h0, len * 0.86) : 0, my = y ?? (h0 + h1) / 2 + r * 0.72, a = A.stamm(len, r, v);
    const M = new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeRotationZ(k)).setPosition(x, my, z); this.req.add(a.art, M); this.world.addMesh(a.form, MAT.wood, { sight: true }, { m: M });
    if (fest) this.world.addBox(x, my - r, z, r * 1.95, r * 2, len, yaw + Math.PI / 2, MAT.wood, LAUF); if (deckung) this.coverSpots.push({ x, z, r: 0.4, h: 0.8, wall: true, yaw });
  },
  /** Stammholzstapel: reihen Lagen, unterste Lage mit basis Stämmen, dazu Stützpfosten */
  stammstapel(x, z, yaw, len = 5, r = 0.22, reihen = 3, basis = 4) {
    const f = this.frame(x, z, yaw, 0), y = this._tief(x, z, yaw, [[0, 0], [-1, -1], [1, 1]]); let i = 0; for (let k = 0; k < reihen; k++) for (let c = 0; c < basis - k; c++) { const [u, v] = f.p((this.rng() - 0.5) * 0.25, (c - (basis - k - 1) / 2) * r * 2.04); this.stamm(u, v, len, r, yaw + (i % 2 ? Math.PI : 0), { y: y + r * 0.92 + k * r * 1.75, v: i++ % 3, fest: false }); }
    this.world.addBox(x, y, z, len * 0.98, r * 1.75 * reihen + r * 0.3, basis * r * 2, yaw, MAT.wood, LAUF); this.coverSpots.push({ x, z, r: len / 2, h: r * 1.75 * reihen, wall: true, yaw });
  },
  stumpf(x, z, h, r) { const y = this.ground(x, z); this._anlage(A.stumpf(h, r, Math.floor(Math.abs(Math.sin(x + z * 3)) * 3)), x, y, z, x * 3, { mat: MAT.wood }); this.world.addCyl(x, y, z, r * 1.1, h, MAT.wood, LAUF); },
  /** Zaun aus Feldern zu etwa 2,2 m, folgt dem Gelände; art 'holz' oder 'draht' */
  zaun(x0, z0, x1, z1, farbe = 0xb08f66, art = 'holz') {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.2)), P = Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; return new THREE.Vector3(x, this.ground(x, z), z); }), q = new THREE.Vector3((z1 - z0) / L, 0, -(x1 - x0) / L), Y = new THREE.Vector3(0, 1, 0), yaw = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i < n; i++) { const a = P[i], b = P[i + 1], Z = new THREE.Vector3().subVectors(b, a), M = new THREE.Matrix4().makeBasis(q, Y, Z).setPosition(a), v = art === 'holz' ? [0, 2, 0, 1, 3][Math.floor(Math.abs(Math.sin(a.x * 3.1 + a.z * 1.7)) * 5)] : 0; const r = this.req.add(A.zaunfeld(art, v).art, M, farbe), C = []; if (art === 'holz') { const m = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2]; for (const h of [0.45, 0.91]) C.push(this.world.addBox(m[0] + q.x * 0.07, m[1] + h, m[2] + q.z * 0.07, 0.045, 0.11, L / n, yaw, MAT.wood, { solid: false, sight: false })); for (const k of [5, 6, 7]) this.req.vorrat(A.zaunfeld('holz', k).art); G.bewegt?.zaun(r, C, a.clone(), Z.clone(), q.clone(), farbe); } }
    for (let i = 0; i <= n; i++) this.world.addBox(P[i].x, P[i].y, P[i].z, art === 'holz' ? 0.12 : 0.06, art === 'holz' ? 1.2 : 1.95, art === 'holz' ? 0.12 : 0.06, 0, art === 'holz' ? MAT.wood : MAT.metal, { solid: false, sight: false });
    this.req.add(A.zaunfeld(art, 4).art, new THREE.Matrix4().makeBasis(q, Y, new THREE.Vector3((x1 - x0) / L * 0.02, 0, (z1 - z0) / L * 0.02)).setPosition(P[n]), farbe);
  },
  /** Holzbrücke oder Steg: Mitte (x, z), Belag auf Höhe y, Länge L in Richtung yaw (0 = längs x) */
  bruecke(x, y, z, L, W, tief, gel = true, yaw = 0) {
    this._anlage(A.bruecke(L, W, tief, gel), x, y, z, yaw, { mat: MAT.wood }); this.world.addBox(x, y - 0.33, z, L, 0.33, W, yaw, MAT.wood, { bullet: false }); const f = this.frame(x, z, yaw, 0);
    if (gel) for (const s of [-1, 1]) { const [u, v] = f.p(0, s * (W / 2 - 0.06)); this.world.addBox(u, y, v, L - 0.2, 1.06, 0.14, yaw, MAT.wood, LAUF); }
  },
  /** Gleis längs x von x0 bis x1 bei z (Schienenoberkante 27 cm über dem Gelände) */
  gleis(x0, x1, z, s = 0.75) { const L = 3.6, n = Math.round((x1 - x0) / L), a = A.gleisjoch(s, L), g = (x) => this.ground(x, z) + 0.27; for (let i = 0; i < n; i++) { const u = x0 + (x1 - x0) * i / n, v = x0 + (x1 - x0) * (i + 1) / n, p = g(u), q = g(v), M = new THREE.Matrix4().makeBasis(new THREE.Vector3((v - u) / L, (q - p) / L, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)).setPosition((u + v) / 2, (p + q) / 2, z); this.req.add(a.art, M); } },
  poller(x, y, z) { this._anlage(A.poller(), x, y, z, x, { mat: MAT.metal }); this.world.addCyl(x, y, z, 0.24, 0.66, MAT.metal, LAUF); },
  schranke(x, z, L, yaw = 0) { const y = this._tief(x, z, yaw, [[0, 0], [L, 0]]) + 0.02, f = this.frame(x, z, yaw, 0); this._anlage(A.schranke(L), x, y, z, yaw); this.world.addBox(x, y, z, 0.4, 1.2, 0.5, yaw, MAT.metal, LAUF); const [u, v] = f.p(L, 0); this.world.addBox(u, y, v, 0.2, 0.98, 0.25, yaw, MAT.metal, LAUF); },
  zapfsaeule(x, y, z, yaw = 0, farbe = 0xa32a20) { this._anlage(A.zapfsaeule(farbe), x, y, z, yaw, { mat: MAT.sheet }); this.world.addBox(x, y, z, 0.96, 1.9, 0.5, yaw, MAT.sheet, LAUF); this.coverSpots.push({ x, z, r: 0.5, h: 1.8 }); },
  tankdach(x, y, z, yaw, B, T, H, stuetzen, farbe) { this._anlage(A.tankdach(B, T, H, stuetzen, farbe), x, y, z, yaw); const f = this.frame(x, z, yaw, 0); for (const p of stuetzen) { const [u, v] = f.p(...p); this.world.addBox(u, y, v, 0.42, H, 0.42, yaw, MAT.metal, LAUF); } this.world.addBox(x, y + H, z, B, 0.5, T, yaw, MAT.metal, { bullet: false }); },
  rohrstuetze(x, y, z, H, yaw = 0) { this._anlage(A.rohrstuetze(+H.toFixed(1)), x, y, z, yaw); const f = this.frame(x, z, yaw, 0); for (const s of [-1, 1]) { const [u, v] = f.p(s * 0.86, 0); this.world.addBox(u, y, v, 0.22, H, 0.22, yaw, MAT.metal, LAUF); } },
  rohrlauf(x, y, z, L, rohre, yaw = 0) { this._anlage(A.rohrlauf(L, rohre), x, y, z, yaw); },
  kutter(x, y, z, yaw = 0) { this._anlage(A.kutter(), x, y, z, yaw, { mat: MAT.wood, sight: true }); const f = this.frame(x, z, yaw, 0), B = (lx, y0, lz, w, h, d) => { const [u, v] = f.p(lx, lz); this.world.addBox(u, y + y0, v, w, h, d, yaw, MAT.wood, LAUF); }; B(0, -0.9, -0.6, 3.5, 0.9, 11.6); B(0, 0, -3.85, 2.8, 2.16, 3.3); for (const s of [-1, 1]) B(s * 1.95, 0, -0.9, 0.16, 0.62, 10.6); B(0, 0, 5.2, 1.6, 0.95, 0.3); },
  grabmal(x, z, yaw, art, neig = 0, farbe = 0x9d998f) { const y = this.ground(x, z) - 0.05, a = A.grabmal(art), M = lageM(x, y, z, yaw).multiply(new THREE.Matrix4().makeRotationZ(neig)).multiply(new THREE.Matrix4().makeRotationX(neig * 0.6)); this.req.add(a.art, M, farbe); this.world.addMesh(a.form, art === 3 ? MAT.wood : MAT.stone, { sight: false }, { m: M }); if (art !== 3) this.world.addBox(x, y, z, 0.62, 1.0, 0.2, yaw, MAT.stone, LAUF); },
  grab(x, z, yaw, offen = false) { this._anlage(A.grab(offen), x, this.ground(x, z), z, yaw, { treffer: false }); },
  galerie(x, y, z, r, b) { this._anlage(A.galerie(r, b), x, y, z); },
};
