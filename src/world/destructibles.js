import * as THREE from 'three';
import { G } from '../core/context.js';
import { paint, mergeGeoms, rand } from '../core/utils.js';
import { applySurface, SURF } from './surface.js';
import { glassMaterial } from '../combat/glass.js';
import { lochTreffer, lochWeg, lochNachbarn, zumPfeiler } from './mauerloch.js';

// Zerstörbare Objekte (Kisten, Tische, Glasscheiben). Darstellung als InstancedMesh pro Art,
// Treffer verbrauchen Trefferpunkte (absorbierte Energie in Joule), danach zerbricht das Objekt in Trümmer.

const _e = new THREE.Euler();
const d2w = (d, R) => (d >= R ? 0 : Math.min(1, (1 - d / R) * 1.6));   // Stärke der Verbeulung über den Abstand
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e2 = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

function unitCrate() {
  const parts = [];
  const add = (g, c) => parts.push(paint(g, c, 0.03));
  const b = new THREE.BoxGeometry(1, 1, 1); b.translate(0, 0.5, 0); add(b, 0xffffff);
  for (const y of [0.12, 0.88]) { const g = new THREE.BoxGeometry(1.02, 0.09, 1.02); g.translate(0, y, 0); add(g, 0x9a8a78); }
  for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.09, 0.8, 1.02); g.translate(s * 0.47, 0.5, 0); add(g, 0x9a8a78); }
  return mergeGeoms(parts);
}
function unitBox() { const g = paint(new THREE.BoxGeometry(1, 1, 1), 0xffffff, 0.02); g.translate(0, 0.5, 0); return g; }

const KINDS = {
  crate: { geo: unitCrate, mat: () => new THREE.MeshStandardMaterial({ vertexColors: true }), debris: 'wood', shadow: true },
  table: { geo: unitBox, mat: () => new THREE.MeshStandardMaterial({ vertexColors: true }), debris: 'wood', shadow: true },
  glass: { geo: unitBox, mat: () => glassMaterial({ color: 0x0d1716, opacity: 0.2, env: 1.4, spiegel: true }), debris: 'glass', shadow: false },
  wall: { geo: unitBox, mat: () => new THREE.MeshStandardMaterial({ vertexColors: true }), debris: 'wall', shadow: true },
};

export class Destructibles {
  constructor() { this.objs = []; this.kinds = {}; this.wer = null; this.fenster = []; }   // wer: Schütze des gerade verarbeiteten Treffers (Abschüsse durch Gasexplosionen)

  /** Objekt registrieren. Ursprung = Unterkante Mitte. cols = zugehörige Kollider */
  add(kind, x, y, z, sx, sy, sz, yaw, color, hp, cols = [], extra = {}) {
    const o = { kind, x, y, z, sx, sy, sz, yaw, color: new THREE.Color(color), hp, cols, alive: true, ...extra };
    for (const c of cols) c.dest = o;
    this.objs.push(o);
    return o;
  }

  finish(scene) {
    const byKind = {};
    for (const o of this.objs) (byKind[o.kind] = byKind[o.kind] || []).push(o);
    for (const k of Object.keys(byKind)) { byKind[k] = byKind[k].filter((o) => !o.req); if (!byKind[k].length) delete byKind[k]; }   // Kisten, Gasflaschen und Tanks stehen in G.req
    this.fenster = this.fenster.filter((f) => f.fenster);
    if (byKind.carglass) { this._carGlass(scene, byKind.carglass); delete byKind.carglass; }
    for (const [kind, list] of Object.entries(byKind)) {
      const K = KINDS[kind];
      const geo = K.geo(), textured = kind === 'wall' || kind === 'crate' || kind === 'table';
      if (textured) geo.setAttribute('isurf', new THREE.InstancedBufferAttribute(new Float32Array(list.map((o) => o.surf ?? SURF.planks)), 1));
      const im = new THREE.InstancedMesh(geo, textured ? applySurface(K.mat(), 'inst') : K.mat(), list.length);
      list.forEach((o, i) => {
        o.idx = i; o.im = im;
        if (o.q) _q.fromArray(o.q); else if (o.pitch || o.roll) _q.setFromEuler(_e.set(o.pitch || 0, o.yaw, o.roll || 0, 'YXZ')); else _q.setFromAxisAngle(_p.set(0, 1, 0), o.yaw);   // q: frei gedrehte Scheiben (Auto am Hang)
        _m.compose(_s.set(o.x, o.y, o.z), _q, _p.set(o.sx, o.sy, o.sz));
        im.setMatrixAt(i, _m); im.setColorAt(i, o.color);
      });
      im.castShadow = K.shadow; im.receiveShadow = true; im.renderOrder = kind === 'glass' ? 1 : 0;
      im.computeBoundingSphere();
      scene.add(im);
      this.kinds[kind] = im;
    }
  }

  /** Autoscheiben: alle in einem gemeinsamen Netz (echte Fensterformen, schwarzer Siebdruckrand an Front- und Heckscheibe); jede Scheibe kennt ihren Eckbereich */
  _carGlass(scene, list) {
    let nv = 0; for (const o of list) { o.v0 = nv; o.vn = o.geo.attributes.position.count; nv += o.vn; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 4);
    for (const o of list) { const g = o.geo; pos.set(g.attributes.position.array, o.v0 * 3); nor.set(g.attributes.normal.array, o.v0 * 3); col.set(g.attributes.color.array, o.v0 * 4); o.geo = null; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    geo.computeBoundingSphere();
    // leicht grünliches Glas: fast klar, spiegelt aber kräftig (Fresnel über die Umgebungskarte)
    const m = this.carGlass = new THREE.Mesh(geo, glassMaterial({ vertexColors: true, color: 0xffffff, roughness: 0.02, env: 0.8, spiegel: true }));
    m.renderOrder = 1; m.frustumCulled = false; scene.add(m);
    for (const o of list) o.mesh = m;
  }
  /** zerfallene Autoscheibe ausblenden: alle ihre Ecken auf einen Punkt */
  _hidePane(o) {
    const a = o.mesh.geometry.attributes.position, s = o.v0 * 3, e = (o.v0 + o.vn) * 3, A = a.array;
    for (let i = s; i < e; i++) A[i] = A[s + ((i - s) % 3)];
    a.clearUpdateRanges(); a.addUpdateRange(s, e - s); a.needsUpdate = true;
  }
  /** Sprungbild auf eine Scheibe: so groß wie es die Kanten erlauben, auf der Seite des Schützen */
  _crack(o, x, y, z, dx, dy, dz, size, nx, ny, nz, edge) {
    const GL = G.effects && G.effects.glass; if (!GL) return;
    const sg = dx * nx + dy * ny + dz * nz > 0 ? -1 : 1, sz = Math.min(size, 2 * edge + 0.06);
    GL.crack(o, x + nx * sg * 0.008, y + ny * sg * 0.008, z + nz * sg * 0.008, nx, ny, nz, sz);
  }

  /** Energie (J) auf ein Objekt übertragen. dy: senkrechte Schussrichtung; blast: Explosionsdruck statt Geschoss */
  hit(o, energy, x, y, z, dx, dz, dy = 0, blast = false) {
    if (!o || !o.alive) return;
    if (o.kind === 'gas') { if (G.gas) G.gas.treffer(o, energy, x, y, z, dx, dz, blast); return; }
    if (o.kind === 'carglass' || o.kind === 'glass') {   // dünne Scheibe: Ein- und Austritt desselben Geschosses zählen einmal
      if (!blast && o._ht === G.time && Math.abs(o._hx - x) + Math.abs(o._hy - y) + Math.abs(o._hz - z) < 0.1) return;
      o._ht = G.time; o._hx = x; o._hy = y; o._hz = z;
    }
    const GL = G.effects && G.effects.glass;
    if (o.kind === 'carglass') {
      if (blast) { const c = o.center; x = c.x + rand(-0.15, 0.15); y = c.y + rand(-0.1, 0.1); z = c.z + rand(-0.15, 0.15); }
      if (o.tempered) { // Seiten- und Heckscheiben: Einscheiben-Sicherheitsglas zerfällt schlagartig ganz in Krümel
        o.alive = false; for (const c of o.cols) { G.world.removeCollider(c); if (G.effects) G.effects.removeDecals(c); }
        this._hidePane(o); if (GL) { GL.removeCracks(o); GL.tempered(o.poly, x, y, z, dx || 0, dy || 0, dz || 0, blast); }
        return;
      }
      // Windschutzscheibe (Verbundglas): Sternbruch um das Loch, die Folie hält alles zusammen
      o.cracks = (o.cracks || 0) + 1;
      let edge = Infinity; const P = o.poly, h = _p.set(x, y, z);
      for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ab = _s.subVectors(b, a), t = Math.max(0, Math.min(1, _e2.subVectors(h, a).dot(ab) / ab.lengthSq())); edge = Math.min(edge, h.distanceTo(_e2.copy(a).addScaledVector(ab, t))); }
      const n = o.normal; this._crack(o, x, y, z, dx || 0, dy || 0, dz || 0, rand(0.24, 0.42), n.x, n.y, n.z, edge);
      if (GL && !blast) for (let k = 0; k < 4; k++) GL.crumb(x, y, z, (dx || 0) * rand(1, 3) + rand(-0.3, 0.3), (dy || 0) * rand(1, 3) + rand(-0.2, 0.3), (dz || 0) * rand(1, 3) + rand(-0.3, 0.3), rand(0.002, 0.004), 20);
      if (G.audio) G.audio.breakSound('crack', x, y, z);
      return;
    }
    if (o.kind === 'glass' && !blast && GL) {
      // Fensterglas hält einen Durchschuss oft aus (Loch mit Sternrissen); je mehr Wucht und je öfter getroffen, desto eher zerspringt es
      const c = Math.cos(o.yaw), s = Math.sin(o.yaw), ia = (x - o.x) * c - (z - o.z) * s, ib = y - o.y;
      const hold = Math.random() < (o.cracked ? 0.18 : energy < 1200 ? 0.6 : 0.3);
      if (hold) {
        o.cracked = (o.cracked || 0) + 1;
        const edge = Math.max(0, Math.min(o.sx / 2 - Math.abs(ia), ib, o.sy - ib));
        this._crack(o, x, y, z, dx || 0, dy || 0, dz || 0, rand(0.28, 0.6), s, 0, c, edge);
        for (let k = 0; k < 5; k++) GL.crumb(x, y, z, (dx || 0) * rand(1, 4) + rand(-0.4, 0.4), (dy || 0) * rand(1, 4) + rand(-0.3, 0.4), (dz || 0) * rand(1, 4) + rand(-0.4, 0.4), rand(0.002, 0.005), 25);
        if (G.audio) G.audio.breakSound('crack', x, y, z);
        return;
      }
    }
    if (o.kind === 'wall') {   // Mauern: Geschosse reißen einzelne Löcher, erst schwere Explosionen das ganze Paneel (mauerloch.js)
      if (blast) o.hp -= energy;
      if ((blast && o.hp <= 0) || lochTreffer(o, blast ? energy * 0.35 : energy, x, blast ? o.y + o.sy * rand(0.3, 0.7) : y, z, dx || 0, dz || 0, blast ? 0.45 : 0)) this.destroy(o, dx || 0, dz || 0, x, y, z, dy || 0, energy, blast);
      return;
    }
    o.hp -= energy;
    if (o.kind === 'glass' || o.hp <= 0) this.destroy(o, dx || 0, dz || 0, x, y, z, dy || 0, energy, blast);
  }

  /** Reste angeschossener Nachbarpaneele prüfen, die ihren Halt verloren haben – gesammelt, damit ein Einsturz nicht für jedes Paneel einzeln rechnet */
  _nachbarn(o) { (this.pruef || (this.pruef = [])).push(o); if (this.pruef.length > 1) return; setTimeout(() => { const L = this.pruef; this.pruef = []; if (!G.destruct || G.destruct !== this) return; const W = this.objs.filter((q) => q.alive && q.kind === 'wall' && q.loch && q.loch.mesh); if (W.length) for (const q of L) lochNachbarn(q, W); }, 140); }
  destroy(o, dx = 0, dz = 0, hx, hy, hz, dy = 0, energy = 1500, blast = false) {
    if (!o.alive) return;
    if (o.kind === 'wall' && o.pfeiler) return;
    if (o.kind === 'wall' && zumPfeiler(o)) {   // Hausecke: ein zerfetzter Pfeiler bleibt stehen und trägt das Dach
      if (G.effects) { G.effects.removeDecals(o); for (const c of o.cols) G.effects.removeDecals(c); } if (o.anhang) for (const M of o.anhang) this._reisst(M, dx, dz); this._nachbarn(o); this._wallRubble(o, dx, dz); return;
    }
    o.alive = false;
    for (const c of o.cols) { G.world.removeCollider(c); if (G.effects) G.effects.removeDecals(c); }   // Einschusslöcher verschwinden mit dem Teil
    if (o.kind === 'wall') { lochWeg(o); if (G.effects) G.effects.removeDecals(o); this._nachbarn(o); }
    if (o.req) G.req.weg(o.req); else { o.im.setMatrixAt(o.idx, ZERO); o.im.instanceMatrix.needsUpdate = true; }
    if (o.anhang) for (const M of o.anhang) this._reisst(M, dx, dz);
    const E = G.effects;
    const kind = KINDS[o.kind].debris;
    if (kind === 'wall') { this._wallRubble(o, dx, dz); return; }
    if (kind === 'glass' && E && E.glass) {   // Floatglas: radiale Scherben vom Einschlag aus
      const c = Math.cos(o.yaw), s = Math.sin(o.yaw), w = o.sx + 0.02, h = o.sy + 0.02;
      const r = new THREE.Vector3(c, 0, -s), u = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(s, 0, c), O = new THREE.Vector3(o.x, o.y - 0.01, o.z);
      let ia = hx === undefined ? rand(-0.2, 0.2) * w : (hx - o.x) * c - (hz - o.z) * s, ib = hy === undefined ? h * rand(0.35, 0.65) : hy - O.y;
      if (blast) { ia = rand(-0.15, 0.15) * w; ib = h * rand(0.35, 0.65); }
      ia = Math.max(-w / 2 + 0.01, Math.min(w / 2 - 0.01, ia)); ib = Math.max(0.01, Math.min(h - 0.01, ib));
      const d = new THREE.Vector3(dx, dy, dz); if (d.lengthSq() < 1e-6) d.copy(n); d.normalize();
      E.glass.removeCracks(o);
      E.glass.shatter(O, r, u, n, w, h, 0.004, ia, ib, d, Math.min(1, energy / 3000), blast);
      return;
    }
    const n = kind === 'glass' ? Math.min(28, 6 + Math.round(o.sx * o.sy * 14)) : Math.min(24, 6 + Math.round(o.sx * o.sy * o.sz * 10));
    const c = Math.cos(o.yaw), s = Math.sin(o.yaw);
    for (let i = 0; i < n; i++) {
      const lx = rand(-0.5, 0.5) * o.sx, lz = rand(-0.5, 0.5) * o.sz, ly = rand(0.05, 0.95) * o.sy;
      const px = o.x + lx * c + lz * s, pz = o.z - lx * s + lz * c, py = o.y + ly;
      if (kind === 'glass') E.chunk(px, py, pz, dx * rand(1, 3) + rand(-1, 1), rand(-0.5, 1.5), dz * rand(1, 3) + rand(-1, 1), 0xbfdcec, rand(0.02, 0.07), 0.004, rand(0.02, 0.07), 20);
      else E.chunk(px, py, pz, dx * rand(1, 4) + rand(-2, 2), rand(1, 4), dz * rand(1, 4) + rand(-2, 2), o.color.clone().multiplyScalar(rand(0.7, 1.05)).getHex(), rand(0.05, 0.12), rand(0.015, 0.03), rand(0.25, 0.6), 30);
    }
    if (kind !== 'glass') E.puff(o.x, o.y + o.sy * 0.5, o.z, 0x9b8b6f, 0.4, 5, 0.6, 1.8, Math.max(o.sx, o.sz) * 0.4);
    if (G.audio) G.audio.breakSound(kind, o.x, o.y + o.sy / 2, o.z);
    // Navigation & Deckungspunkte anpassen
    if (o.kind !== 'glass' && G.nav) G.nav.refresh(o.x - o.sx, o.z - o.sz, o.x + o.sx, o.z + o.sz);
    if (o.cover && G.map) { const i = G.map.cover.indexOf(o.cover); if (i >= 0) G.map.cover.splice(i, 1); }
  }

  /** Splitter eines Holzrahmens */
  _holz(M, n, dx, dz) { const E = G.effects; if (!E) return; for (let i = 0; i < n; i++) { const a = rand(-M.hw, M.hw); E.chunk(M.x + M.nz * a, M.y + rand(0.1, 0.95) * M.h, M.z - M.nx * a, dx * rand(1, 3.5) + rand(-0.7, 0.7), rand(0.3, 2.2), dz * rand(1, 3.5) + rand(-0.7, 0.7), M.farbe, rand(0.025, 0.05), rand(0.015, 0.03), rand(0.2, 0.7), 30); } }
  /** Fenster oder Tür fällt mit der Wand heraus */
  _reisst(M, dx, dz) {
    if (M.weg) return; M.weg = true; for (const r of M.req) { if (r.bew?.A.halt) G.bewegt.loese(r.bew); else { G.req.weg(r); if (r.bew) r.bew.weg = true; } } for (const c of M.cols || []) { G.world.removeCollider(c); if (G.effects) G.effects.removeDecals(c); }
    if (M.glas && M.glas.alive) this.destroy(M.glas, dx, dz, undefined, undefined, undefined, 0, 1500, true); this._holz(M, M.art === 'tuer' ? 14 : 9, dx, dz);
  }
  /** Flügel und Sprossen brechen heraus, der Blendrahmen bleibt (Spieler springt hindurch, Druckwelle) */
  _fluegel(M, dx, dz) {
    if (M.weg || M.offen) return; M.offen = true; G.req.weg(M.fenster); G.req.zeig(M.rest); this._holz(M, 10, dx, dz); if (G.audio) G.audio.breakSound('wood', M.x, M.y + 0.5, M.z);
    if (M.glas && M.glas.alive) this.destroy(M.glas, dx, dz, undefined, undefined, undefined, 0, 1500, true);
  }
  /** Springt jemand durch ein Fenster, brechen Glas und Sprossen */
  durchs(p, v) {
    for (const M of this.fenster) { if (M.offen || M.weg) continue; const dx = p.x - M.x, dz = p.z - M.z; if (dx > 1 || dx < -1 || dz > 1 || dz < -1) continue; const u = dx * M.nx + dz * M.nz; if (Math.abs(u) < 0.42 && Math.abs(dx * M.nz - dz * M.nx) < M.hw && p.y > M.y - 0.35 && p.y < M.y + 0.8) this._fluegel(M, v ? v.x * 0.3 : 0, v ? v.z * 0.3 : 0); }
  }

  /** Wandpaneel bricht heraus: Brocken/Bretter fliegen, Schuttstücke bleiben liegen, Staubwolke; das Paneel darüber stürzt nach */
  _wallRubble(o, dx, dz) {
    const E = G.effects, wood = o.mat && o.mat.sound === 'wood';
    const c = Math.cos(o.yaw), s = Math.sin(o.yaw), area = o.sx * o.sy + o.sz * o.sy;
    const n = Math.min(34, 10 + Math.round(area * 9));
    for (let i = 0; i < n; i++) {
      const lx = rand(-0.5, 0.5) * o.sx, lz = rand(-0.5, 0.5) * o.sz, ly = rand(0.05, 0.95) * o.sy;
      const px = o.x + lx * c + lz * s, pz = o.z - lx * s + lz * c, py = o.y + ly;
      const col = o.color.clone().multiplyScalar(rand(0.65, 1.05)).getHex(), sp = rand(0.5, 3.5); for (let q = 0; q < 3; q++) E.particle(px, py, pz, dx * sp + rand(-1.6, 1.6), rand(-0.3, 2.6), dz * sp + rand(-1.6, 1.6), col, rand(0.003, 0.011), rand(0.7, 1.4), 1, 0.6);
      if (wood) E.chunk(px, py, pz, dx * sp + rand(-1, 1), rand(0.5, 3), dz * sp + rand(-1, 1), col, rand(0.02, 0.12), rand(0.008, 0.025), rand(0.12, 0.8), 40);
      else { const sz = 0.018 + 0.13 * Math.random() ** 2.4; E.chunk(px, py, pz, dx * sp + rand(-1.2, 1.2), rand(0, 2.5), dz * sp + rand(-1.2, 1.2), col, sz * rand(0.8, 1.6), sz * rand(0.5, 0.9), sz, 60); }
    }
    E.staub(o.x, o.y, o.z, Math.max(o.sx, o.sz), o.sy, dx, dz, o.color.clone().lerp(new THREE.Color(0xd8d2c4), 0.4));
    if (G.audio) G.audio.breakSound(wood ? 'wood' : 'wall', o.x, o.y + o.sy / 2, o.z);
    if (G.nav) G.nav.refresh(o.x - 1.5, o.z - 1.5, o.x + 1.5, o.z + 1.5);
    // ohne Auflage stürzt das Paneel darüber nach
    if (o.above && o.above.alive) { const up = o.above; setTimeout(() => this.destroy(up, dx * 0.3, dz * 0.3), 150 + Math.random() * 250); }
  }

  /** Explosionsdruck */
  // ---------------------------------------------------------------- Autos: Dellen durch Explosionen
  addCar(req, x, y, z, yaw) { (this.cars || (this.cars = [])).push({ req, x, y, z, fx: Math.sin(yaw), fz: Math.cos(yaw) }); }

  /** Dreiecke nahe (x,y,z) fein teilen (Kanten unter ~20 cm), damit sich das Blech biegen kann: jedes Dreieck wird so lange an seiner
   *  längsten Kante halbiert, bis es klein genug ist. Die Delle ist eine glatte Funktion des Ortes, daher bleiben Fugen zwischen
   *  verschieden fein geteilten Nachbarn unter einem Millimeter. Nur beim ersten Treffer einer Stelle. */
  _refine(mesh, x, y, z, R, kante) {
    const E2 = kante * kante, g = mesh.geometry, keys = Object.keys(g.attributes), A = keys.map((k) => g.attributes[k]), S = A.map((a) => a.itemSize);
    const W = S.reduce((a, b) => a + b, 0), PO = S.slice(0, keys.indexOf('position')).reduce((a, b) => a + b, 0), n0 = g.attributes.position.count;
    const V = [], pa = g.attributes.position.array, ti = g.attributes.tint?.array, fern = [];   // V: nur die Ecken der zu teilenden Dreiecke, alle anderen Dreiecke werden unverändert übernommen
    const D = (a, b) => Math.hypot(pa[a] - pa[b], pa[a + 1] - pa[b + 1], pa[a + 2] - pa[b + 2]);
    const L2 = (a, b) => { const ia = a * W + PO, ib = b * W + PO, dx = V[ia] - V[ib], dy = V[ia + 1] - V[ib + 1], dz = V[ia + 2] - V[ib + 2]; return dx * dx + dy * dy + dz * dz; };
    const mid = (a, b) => { const c = V.length / W; for (let j = 0; j < W; j++) V.push((V[a * W + j] + V[b * W + j]) / 2); return c; };
    const out = []; let any = false;
    const rec = (a, b, c, dep) => {
      const ab = L2(a, b), bc = L2(b, c), ca = L2(c, a), m = Math.max(ab, bc, ca);
      if (m <= E2 || dep > 16) { out.push(a, b, c); return; }
      if (m === ab) { const d = mid(a, b); rec(a, d, c, dep + 1); rec(d, b, c, dep + 1); }
      else if (m === bc) { const d = mid(b, c); rec(a, b, d, dep + 1); rec(a, d, c, dep + 1); }
      else { const d = mid(c, a); rec(a, b, d, dep + 1); rec(d, b, c, dep + 1); }
    };
    for (let i = 0; i < n0; i += 3) {
      const a = i * 3, b = a + 3, c = a + 6, L = Math.max(D(a, b), D(b, c), D(c, a));
      if (L * L > E2 && !(ti && ti[i] < 0) && Math.hypot((pa[a] + pa[b] + pa[c]) / 3 - x, (pa[a + 1] + pa[b + 1] + pa[c + 1]) / 3 - y, (pa[a + 2] + pa[b + 2] + pa[c + 2]) / 3 - z) - L < R) {
        any = true; const v = V.length / W; for (let j = i; j < i + 3; j++) for (let k = 0; k < A.length; k++) for (let q = 0; q < S[k]; q++) V.push(A[k].array[j * S[k] + q]); rec(v, v + 1, v + 2, 0);
      } else fern.push(i);
    }
    if (!any) return g;
    const nf = fern.length * 3, outs = A.map((a) => new Float32Array((nf + out.length) * a.itemSize));
    for (let k = 0; k < A.length; k++) { const s3 = S[k] * 3, src = A[k].array, dst = outs[k]; for (let f = 0; f < fern.length; f++) { const p = fern[f] * S[k], o = f * s3; for (let j = 0; j < s3; j++) dst[o + j] = src[p + j]; } }
    for (let o = 0; o < out.length; o++) { let q = out[o] * W; for (let k = 0; k < A.length; k++) { const sk = S[k], dst = outs[k]; for (let j = 0; j < sk; j++) dst[(nf + o) * sk + j] = V[q++]; } }
    const ng = new THREE.BufferGeometry(); keys.forEach((k, i) => ng.setAttribute(k, new THREE.BufferAttribute(outs[i], A[i].itemSize)));
    g.dispose(); mesh.geometry = ng; return ng;
  }

  /** Explosion beult Autos ein: Bleche werden weg von der Explosion zur Wagenmitte hin eingedrückt (auf der abgewandten Seite heben sich
   *  Druck und Mitte auf), gehämmerte Flächen fangen das Licht unregelmäßig, der Lack nahe am Zentrum verrußt */
  _dentCars(x, y, z, power) {
    const p = power / 26000, Rd = 1.2 + Math.sqrt(p), depth = Math.min(0.38, 0.21 * Math.pow(p, 0.6)), Rs = 0.8 + 0.7 * Math.sqrt(p);
    const H = (a, b, c) => { let h = (Math.round(a * 90) * 374761393 + Math.round(b * 90) * 668265263 + Math.round(c * 90) * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5; };
    for (const car of this.cars || []) {
      if (Math.hypot(car.x - x, car.y - y, car.z - z) > Rd + 2.9) continue;
      if (car.req.col && G.effects) G.effects.removeDecals(car.req.col, (a, b, c) => Math.hypot(a - x, b - y, c - z) < Rd);   // das Blech wandert, alte Löcher blieben in der Luft stehen
      const L = G.req.loesen(car.req); for (const [mesh, kante] of [[L.hi, 0.12], [L.lo, 0.3]]) {   // beide Detailstufen verbeulen
      const g = this._refine(mesh, x, y, z, Rd + 0.1, kante), TI = g.attributes.tint?.array, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, n = P.length / 3;
      const moved = new Uint8Array(n); let any = false;
      for (let i = 0; i < n; i++) {
        if (TI && TI[i] < 0) continue;   // Räder bleiben starr
        const i3 = i * 3, vx = P[i3], vy = P[i3 + 1], vz = P[i3 + 2], dx = vx - x, dy = vy - y, dz = vz - z, d = Math.hypot(dx, dy, dz);
        if (d >= Rd) continue;
        const t = Math.max(-1.7, Math.min(1.7, (vx - car.x) * car.fx + (vz - car.z) * car.fz)), cx = car.x + car.fx * t - vx, cy = car.y - vy, cz = car.z + car.fz * t - vz, cl = Math.hypot(cx, cy, cz) || 1, id = d || 1;
        const ux = dx / id + cx / cl, uy = dy / id + cy / cl, uz = dz / id + cz / cl, ul = Math.hypot(ux, uy, uz);
        if (ul < 1e-3) continue;
        const f = 1 - d / Rd, push = depth * Math.pow(f, 1.6) * (ul / 2);
        P[i3] += ux / ul * push; P[i3 + 1] += uy / ul * push; P[i3 + 2] += uz / ul * push; moved[i] = 1; any = true;
        if (d < Rs) { const s = 1 - 0.78 * Math.pow(1 - d / Rs, 1.1); C[i3] *= s; C[i3 + 1] *= s; C[i3 + 2] *= s; }
      }
      if (!any) continue;
      for (let i = 0; i < n; i += 3) {   // bewegte Dreiecke: neue Flächennormale, leicht verbeult (gleiche Ecke = gleiche Abweichung, also keine Nähte)
        if (!moved[i] && !moved[i + 1] && !moved[i + 2]) continue;
        const a = i * 3, b = a + 3, c = a + 6, e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
        let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        for (const v of [a, b, c]) {
          const dd = Math.hypot(P[v] - x, P[v + 1] - y, P[v + 2] - z), w = d2w(dd, Rd) * 0.5;
          let mx = nx + H(P[v], P[v + 1], P[v + 2]) * w, my = ny + H(P[v + 1], P[v + 2], P[v]) * w, mz = nz + H(P[v + 2], P[v], P[v + 1]) * w; const ml = Math.hypot(mx, my, mz) || 1;
          N[v] = mx / ml; N[v + 1] = my / ml; N[v + 2] = mz / ml;
        }
      }
      for (const k of ['position', 'normal', 'color']) g.attributes[k].needsUpdate = true;
      g.computeBoundingSphere();
      }
    }
  }

  blast(x, y, z, radius, power, wer = null) {
    this.wer = wer; if (G.bewegt) G.bewegt.blast(x, y, z, radius, power);
    if (this.cars && this.cars.length) this._dentCars(x, y, z, power);
    if (G.effects && G.effects.glass) G.effects.glass.blast(x, y, z, radius * 1.6);   // steckengebliebene Scherben fallen heraus
    for (const M of this.fenster) { const d = Math.hypot(M.x - x, M.y + 0.5 - y, M.z - z), k = 1 - d / (radius * 1.1); if (k > 0 && power * k * k > 2500) this._fluegel(M, (M.x - x) / (d || 1), (M.z - z) / (d || 1)); }
    for (const o of this.objs) {
      if (!o.alive) continue;
      const d = Math.hypot(o.x - x, o.y + o.sy / 2 - y, o.z - z);
      const r = o.kind === 'glass' || o.kind === 'carglass' ? radius * 1.6 : radius;
      if (d > r) continue;
      const k = 1 - d / r;
      this.hit(o, power * k * k, o.x, o.y + (o.sy || 0) / 2, o.z, (o.x - x) / (d || 1), (o.z - z) / (d || 1), (o.y + (o.sy || 0) / 2 - y) / (d || 1), true);
    }
  }
}
