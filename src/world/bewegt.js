import * as THREE from 'three';
import { G } from '../core/context.js';
import { rand } from '../core/utils.js';
import { MAT } from './physics.js';

// Bewegliche Gegenstände: leichte Dinge (Stühle, Fässer, Kartons, Leitkegel, Kanister …) werden von Kugeln und Explosionen umgestoßen, rollen und bleiben liegen.
// Starrer Körper mit Eckpunkten als Kontakten; ruhende Gegenstände kosten nichts. Dargestellt werden sie weiter im gemeinsamen Netz (requisiten.js), nur ihre Matrix ändert sich.
// Art: m = Masse (kg), hp = Zerlegungsenergie (J, 0 = hält), stoff = Bruchstücke, rund = Zylinder (rollt), fest = kippt nicht, bricht nur. Besonderes: wasser, pulver, strom
const D = {
  stuhl: { m: 4.5, hp: 5200, stoff: 'holz' }, buerostuhl: { m: 12 }, papierkorb: { m: 1.2, rund: true }, karton: { m: 2.6, hp: 5200, stoff: 'karton' }, krug: { m: 1.6, hp: 1, stoff: 'ton' },
  feuerloescher: { m: 8, rund: true, pulver: true }, wasserspender: { m: 14, wasser: true }, pflanze: { m: 9, hp: 5000, stoff: 'ton' }, kabelrolle: { m: 38 }, schubkarre: { m: 15, schmal: 0.5 }, bauzaun: { m: 17, schmal: 0.6 }, sperrbake: { m: 7 }, fahrrad: { m: 12, schmal: 0.12 },
  tisch: { m: 20, hp: 11000, stoff: 'holz', fest: true }, kommode: { m: 40, hp: 15000, stoff: 'holz', fest: true }, regal: { m: 30, hp: 11000, stoff: 'holz', fest: true }, schrank: { m: 60, hp: 22000, stoff: 'holz', fest: true }, truhe: { m: 25, hp: 12000, stoff: 'holz', fest: true }, schreibtisch: { m: 35, hp: 16000, stoff: 'holz', fest: true },
  arbeitsplatz: { m: 12, fest: true, strom: true, hp: 6500, stoff: 'plastik' }, server: { m: 200, fest: true, strom: true }, kopierer: { m: 90, fest: true, strom: true }, automat: { m: 250, fest: true, strom: true, wasser: true }, schaltschrank: { m: 200, fest: true, strom: true }, klima: { m: 40, fest: true, strom: true },
  laden: { m: 6, hp: 9000, stoff: 'holz', halt: 900 }, tuerblatt: { m: 22, hp: 15000, stoff: 'holz', fest: true }, bild: { m: 1.6, hp: 4000, stoff: 'holz' }, muellcontainer: { m: 60 }, handkarren: { m: 60, hp: 20000, stoff: 'holz', fest: true }, ordnerregal: { m: 50, hp: 18000, stoff: 'holz', fest: true, papier: true }, werkbank: { m: 60, hp: 24000, stoff: 'holz', fest: true }, trennwand: { m: 14 }, tafel: { m: 9 },
  kanister: { m: 2.2, wasser: true }, kegel: { m: 1.8 }, tonne: { m: 9 }, fass: { m: 17, rund: true }, rostfass: { m: 17, rund: true }, munikiste: { m: 11 }, palette: { m: 18, hp: 12000, stoff: 'holz' }, gitter: { m: 16 }, bank: { m: 20, hp: 12000, stoff: 'holz' }, laterne: { m: 60, fest: true, strom: true },
};
const _c = new THREE.Color(), V = () => new THREE.Vector3(), _p = V(), _r = V(), _n = V(), _v = V(), _a = V(), _b = V(), _t = V(), _z = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _i = new THREE.Matrix4(), _d = new THREE.Matrix4(), EINS = new THREE.Vector3(1, 1, 1), H = 1 / 120;

export class Bewegt {
  constructor() { this.alle = []; this.wach = []; this.strahl = []; this.pendelnd = []; }
  /** Gegenstand anmelden: r = Eintrag in requisiten.js, cols = Kollider (Trefferform zuerst), box = Hüllquader im Modell, form = Trefferform, mat = Material */
  add(art, r, cols, box, form, mat) {
    const A = D[art]; if (!A || !r) return; const o = { art, A, r, cols: cols.filter(Boolean), box, form, mat, schaden: 0, weg: false, ruhe: 0, voll: 1 }; for (const c of o.cols) c.bew = o; r.bew = o; this.alle.push(o); return o;
  }
  /** hängendes Teil (Fensterladen) von der Wand lösen */
  loese(o) { o.frei = true; this.wecken(o); }
  /** Zaunfeld aus zwei Latten (cols: unten, oben); a = Anfang, Z = Richtung mal Länge, q = Querrichtung */
  zaun(r, cols, a, Z, q, farbe) {
    const S = [0, 0], hin = [false, false], o = { art: 'zaun', A: { fest: true, m: 20 }, r, weg: false, wach: false, schaden: 0 }; this.alle.push(o);
    const bruch = (i, t, dx, dz) => { if (hin[i]) return; hin[i] = true; const E = G.effects; if (E) E.removeDecals(cols[i]); G.world.removeCollider(cols[i]); G.req.wechsel(r, 'zaunfeld_holz_' + (hin[0] && hin[1] ? 7 : i ? 5 : 6)); if (hin[0] && hin[1]) o.weg = true;
      const L = Z.length(), F = new THREE.Color(farbe).multiply(_c.set(0xa09078)); if (E) { for (const [u, l] of [[t * 0.5 + 0.06, t], [t + (1 - t) * 0.5 - 0.06, 1 - t]]) if (l > 0.25) E.chunk(a.x + Z.x * u + q.x * 0.09, a.y + Z.y * u + (i ? 0.95 : 0.5), a.z + Z.z * u + q.z * 0.09, dx * 1.2 + rand(-0.3, 0.3), 0.6, dz * 1.2 + rand(-0.3, 0.3), F.getHex(), 0.035, 0.09, (l - 0.2) * L * 0.9, 60);
        for (let k = 0; k < 9; k++) E.chunk(a.x + Z.x * t, a.y + Z.y * t + (i ? 0.95 : 0.5), a.z + Z.z * t, dx * rand(1, 4) + rand(-1, 1), rand(0, 2.2), dz * rand(1, 4) + rand(-1, 1), F.clone().multiplyScalar(rand(0.8, 1.2)).getHex(), rand(0.006, 0.014), rand(0.006, 0.014), rand(0.05, 0.2), 30); } if (G.audio) G.audio.breakSound('wood', a.x + Z.x * t, a.y + 0.7, a.z + Z.z * t); };
    cols.forEach((c, i) => { c.bew = { hieb: (x, y, z, dx, dy, dz, p, E) => { S[i] += E; if (S[i] > 820) bruch(i, Math.max(0, Math.min(1, ((x - a.x) * Z.x + (z - a.z) * Z.z) / (Z.x * Z.x + Z.z * Z.z))), dx, dz); } }; });
    o.druck = (e, t) => { if (e > 2200) for (const i of [0, 1]) bruch(i, rand(0.3, 0.7), t.x * 3, t.z * 3); };
  }
  /** Hängelampe: pendelt am Kabel, die Birne platzt */
  pendel(r, col, form, mat) {
    const o = { r, x: 0, z: 0, vx: 0, vz: 0, n: 0, an: false, art: 'haengelampe', A: { fest: true, m: 2 }, wach: false, weg: false, schaden: 0, heil: true }, P = new THREE.Vector3(r.x, r.y, r.z), q0 = new THREE.Quaternion(); r.m.decompose(_a, q0, _b); this.alle.push(o);
    const stoss = (vx, vz) => { o.vx += vx; o.vz += vz; const l = Math.hypot(o.vx, o.vz); if (l > 6) { o.vx *= 6 / l; o.vz *= 6 / l; } if (!o.an) { o.an = true; this.pendelnd.push(o); } if (o.heil) { o.heil = false; const E = G.effects; if (E?.glass) for (let i = 0; i < 10; i++) E.glass.crumb(P.x, P.y - 0.78, P.z, rand(-1.5, 1.5), rand(-1, 1), rand(-1.5, 1.5), rand(0.002, 0.005), 15); if (G.audio) G.audio.breakSound('crack', P.x, P.y - 0.8, P.z); } };
    const huelle = () => { const E = G.effects; if (E && col) E.removeDecals(col); if (col) G.world.removeCollider(col); col = G.world.addMesh(form, mat, { sight: false }, { m: r.m }); col.bew = o; }; if (col) col.bew = o;
    o.hieb = (x, y, z, dx, dy, dz, p) => stoss(dx * p * 1.6, dz * p * 1.6); o.druck = (e, t) => stoss(t.x * e / 1500, t.z * e / 1500);
    o.tick = (dt) => { for (let i = 0; i < 2; i++) { const h = dt / 2; o.vx -= (o.x * 12.5 + o.vx * 0.32) * h; o.vz -= (o.z * 12.5 + o.vz * 0.32) * h; o.x += o.vx * h; o.z += o.vz * h; } const w = Math.hypot(o.x, o.z); _q.setFromAxisAngle(_a.set(-o.z, 0, o.x).divideScalar(w || 1), Math.min(1.35, w)).multiply(q0); r.m.compose(P, _q, EINS); if (r.id >= 0) G.req.netz.setMatrixAt(r.id, r.m); if (++o.n % 6 === 0) huelle(); if (w < 0.004 && Math.hypot(o.vx, o.vz) < 0.01) { o.an = false; huelle(); return false; } return true; };
  }
  /** Sandsackwall: getroffene Säcke laufen aus und sacken zusammen, was darüber liegt, rutscht nach; Explosionen reißen Säcke heraus */
  sandsaecke(W) {
    const nah = W.len / Math.max(1, Math.round(W.len / 0.62)) * 0.99; for (const s of W.S) { s.f = s.ziel = 1; s.y0 = s.y; s.m0 = s.r.m.clone(); s.unten = W.S.filter((q) => q.reihe === s.reihe - 1 && Math.abs(q.lx - s.lx) < nah); s.col.bew = { hieb: (x, y, z, dx, dy, dz, p, E, nx, ny, nz) => { s.ziel = Math.max(0.42, s.ziel - E * 2.4e-5); if (this.strahl.length < 14 && s.ziel > 0.45) this._strahl({ r: s.r, weg: false }, x, y, z, nx, ny, nz, 'sand', 1.6); if (!W.an) { W.an = true; this.pendelnd.push(W); } } }; }
    const o = { art: 'sandsack', A: { fest: true, m: 500 }, r: W.S[0].r, W, weg: false, wach: false, schaden: 0 }; this.alle.push(o); W.weit = W.len / 2;
    o.sprengen = (x, y, z, R, power) => { let n = 0; for (const s of W.S) { if (s.weg) continue; const d = Math.hypot(s.x - x, s.y + 0.12 - y, s.z - z); if (d > R) continue; const e = power * (1 - d / R) ** 2; if (e < 2500) continue; n++; if (e > 17000) { s.weg = true; G.req.weg(s.r); G.world.removeCollider(s.col); const E = G.effects; if (E) { E.removeDecals(s.col); E.puff(s.x, s.y + 0.1, s.z, 0xb8a578, 0.25, 4, 0.7, 2.4, 0.25); for (let k = 0; k < 7; k++) E.chunk(s.x, s.y + 0.1, s.z, (s.x - x) / (d + 0.3) * rand(1, 5) + rand(-1, 1), rand(1, 4), (s.z - z) / (d + 0.3) * rand(1, 5) + rand(-1, 1), k % 2 ? 0x857a60 : 0xa8946a, rand(0.02, 0.11), 0.007, rand(0.02, 0.11), 50); } } else s.ziel = Math.max(0.42, s.ziel - e / 20000); } if (n && !W.an) { W.an = true; this.pendelnd.push(W); } };
    W.tick = (dt) => {
      let lebt = false, top = 0, k = 0; for (const s of W.S) {   // Reihen von unten nach oben (so angelegt)
        if (s.f > s.ziel) { s.f = Math.max(s.ziel, s.f - dt * 0.35); lebt = true; } let ab = 0; if (s.unten.length) { for (const q of s.unten) ab += q.ab; ab /= s.unten.length; } s.fall = (s.fall ?? 0) + Math.min(ab - (s.fall ?? 0), dt * 1.6); if (ab - s.fall > 1e-4) lebt = true; s.ab = s.fall + 0.25 * (s.weg ? 1 : 1 - s.f); if (s.weg) continue;
        s.y = s.y0 - s.fall; const b = 1 + (1 - s.f) * 0.2, m = s.r.m.copy(s.m0), e = m.elements; for (const i of [0, 1, 2, 8, 9, 10]) e[i] *= b; for (const i of [4, 5, 6]) e[i] *= s.f; e[13] -= s.fall; if (s.r.id >= 0) G.req.netz.setMatrixAt(s.r.id, m); top = Math.max(top, s.y + 0.25 * s.f); k++;
      }
      if (lebt) return true; W.an = false; for (const s of W.S) if (!s.weg && (s.f < (s.cf ?? 1) - 0.02 || Math.abs((s.cy ?? s.y0) - s.y) > 0.01)) { const alt = s.col, E = G.effects, dy = s.y - (s.cy ?? s.y0), kf = s.f / (s.cf ?? 1), y1 = s.cy ?? s.y0; s.cf = s.f; s.cy = s.y; s.col = G.world.addMesh(W.form, alt.mat, { tag: 'sandbag' }, { x: s.x, y: s.y, z: s.z, rot: s.rot, sy: s.f }); s.col.bew = alt.bew; if (E) for (const [M, own] of [[E.dMesh, E.dOwn], [E.d2Mesh, E.d2Own]]) for (let i = 0; i < own.length; i++) if (own[i] === alt) { own[i] = s.col; M.getMatrixAt(i, _m); _m.elements[13] = y1 + dy + (_m.elements[13] - y1) * kf; M.setMatrixAt(i, _m); M.instanceMatrix.needsUpdate = true; } G.world.removeCollider(alt); }
      const h = k ? top - W.y : 0; if (h < W.h - 0.08) { G.world.removeCollider(W.box); W.h = h; W.deck.h = h; if (h > 0.2) W.box = G.world.addBox(W.x, W.y, W.z, W.len, h, 0.45, W.yaw, MAT.dirt, { tag: 'sandbag', bullet: false }); else { const i = G.map.cover.indexOf(W.deck); if (i >= 0) G.map.cover.splice(i, 1); } if (G.nav) G.nav.refresh(W.x - W.weit, W.z - W.weit, W.x + W.weit, W.z + W.weit); } return false;
    };
  }
  _koerper(o) {
    if (o.pos) return; const b = o.box, c = (o.c = b.getCenter(V())), h = (o.h = b.getSize(V()).multiplyScalar(0.5)), m = o.A.m; o.q = new THREE.Quaternion(); o.pos = V(); o.r.m.decompose(o.pos, o.q, _a); o.pos.add(_a.copy(c).applyQuaternion(o.q)); o.v = V(); o.w = V();
    o.I = o.A.rund ? new THREE.Vector3(12 / m / (3 * h.x * h.x + 4 * h.y * h.y), 2 / m / (h.x * h.x), 12 / m / (3 * h.x * h.x + 4 * h.y * h.y)) : new THREE.Vector3(3 / m / (h.y * h.y + h.z * h.z), 3 / m / (h.x * h.x + h.z * h.z), 3 / m / (h.x * h.x + h.y * h.y)); o.P = [];
    if (o.A.rund) for (let i = 0; i < 10; i++) for (const s of [-1, 1]) o.P.push(new THREE.Vector3(Math.cos(i * 0.6283) * h.x, s * h.y, Math.sin(i * 0.6283) * h.z)); else for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) o.P.push(new THREE.Vector3(x * h.x * (y > 0 ? 0.9 : o.A.schmal ?? 1), y * h.y, z * h.z * (y > 0 ? 0.9 : 1)));
    // Schwerpunkt etwas unter der Mitte, damit Dinge nicht wie Bälle taumeln
    o.s = h.y * 0.15; for (const p of o.P) p.y += o.s; o.pos.sub(_a.set(0, o.s, 0).applyQuaternion(o.q));
  }
  wecken(o) {
    if (o.weg || o.A.fest || (o.A.halt && !o.frei)) return false; o.ruhe = 0; if (o.wach) return true; if (this.wach.length >= 22) return false; this._koerper(o); o.wach = true; o.t = 0; this.wach.push(o); this._loecher(o, o.cols); for (const c of o.cols) G.world.removeCollider(c); o.cols = []; this._huelle(o); if (G.nav && o.h.y > 0.25) G.nav.refresh(o.pos.x - 0.6, o.pos.z - 0.6, o.pos.x + 0.6, o.pos.z + 0.6);
    // was darauf stand, fällt herunter
    for (const p of this.alle) if (!p.wach && !p.weg && !p.A.fest && p !== o && Math.abs(p.r.x - o.pos.x) < o.h.x + 0.2 && Math.abs(p.r.z - o.pos.z) < o.h.z + 0.2 && p.r.y > o.pos.y) this.wecken(p);
    return true;
  }
  /** Einschusslöcher hängen am Gegenstand und wandern mit */
  _loecher(o, cols) { const E = G.effects; if (!E) return; o.dec = o.dec || []; _i.copy(o.r.m).invert(); for (const [M, own] of [[E.dMesh, E.dOwn], [E.d2Mesh, E.d2Own]]) for (let i = 0; i < own.length; i++) if (own[i] && cols.includes(own[i])) { own[i] = o; const L = new THREE.Matrix4(); M.getMatrixAt(i, L); L.premultiply(_i); o.dec.push([M, own, i, L]); } }
  _huelle(o) { if (o.lauf) { G.world.removeCollider(o.lauf); o.lauf = null; } const c = G.world.addMesh(o.form, o.mat, { sight: false }, { m: o.r.m }); c.bew = o; if (o.tag) c.tag = o.tag; if (o.cols[0]) { this._loecher(o, [o.cols[0]]); G.world.removeCollider(o.cols[0]); } o.cols = [c]; }
  /** Geschosstreffer: Impuls am Einschlag (für die Lesbarkeit verstärkt), Schaden, Besonderheiten */
  treffer(o, x, y, z, dx, dy, dz, p, E, nx, ny, nz) {
    if (o.weg) return; if (o.hieb) { o.hieb(x, y, z, dx, dy, dz, p, E, nx, ny, nz); return; } const A = o.A; o.schaden += Math.min(E, 2600);
    if (A.papier && G.effects) for (let i = 0; i < 4; i++) G.effects.chunk(x + nx * 0.05, y, z + nz * 0.05, nx * rand(0.4, 1.8) + rand(-0.6, 0.6), rand(0.4, 1.8), nz * rand(0.4, 1.8) + rand(-0.6, 0.6), 0xe8e6de, 0.2, 0.0015, 0.28, 40);
    if (A.strom) this._strom(o, x, y, z, nx, ny, nz); if (A.wasser && o.voll > 0 && this.strahl.length < 14) { o.voll -= 0.34; this._strahl(o, x, y, z, nx, ny, nz, 'wasser', 5); }
    if (A.pulver && o.voll > 0) { o.voll = 0; this._strahl(o, x, y, z, nx, ny, nz, 'pulver', 3.2); }
    if (A.hp && o.schaden >= A.hp * 0.6) { this.zerlegen(o, dx, dy, dz); return; }
    if (A.halt && !o.frei) { if (o.schaden < A.halt) return; o.frei = true; }
    if (!this.wecken(o)) return; this._loecher(o, o.cols); const j = p * 3.1; _p.set(x, y, z); this._stoss(o, _p, _v.set(dx * j, dy * j + j * 0.12, dz * j)); const l = o.w.length(); if (l > 16) o.w.multiplyScalar(16 / l); if (o.v.length() > 9) o.v.setLength(9);
  }
  _stoss(o, p, J) { o.v.addScaledVector(J, 1 / o.A.m); _r.subVectors(p, o.pos); this._dreh(o, _a.crossVectors(_r, J)); }
  _dreh(o, L) { _q.copy(o.q).invert(); L.applyQuaternion(_q).multiply(o.I).applyQuaternion(o.q); o.w.add(L); }
  zerlegen(o, dx = 0, dy = 0, dz = 0) {
    if (o.weg) return; this._koerper(o); o.weg = true; o.wach = false; const E = G.effects; for (const c of o.cols) { G.world.removeCollider(c); if (E) E.removeDecals(c); } if (E) E.removeDecals(o); if (o.lauf) G.world.removeCollider(o.lauf); G.req.weg(o.r);
    const s = o.A.stoff, h = o.h, V3 = h.x * h.y * h.z * 8, n = Math.min(26, 7 + Math.round((h.x + h.y + h.z) * 9)), F = new THREE.Color(o.r.farbe); if (s === 'holz') F.multiply(new THREE.Color(0xa88458)); if (s === 'karton') F.set(0xa8825a); if (s === 'ton') F.set(0x9a5a3c); if (s === 'plastik') F.set(0x24262a);
    if (E) for (let i = 0; i < n; i++) { _a.set(rand(-1, 1) * h.x, rand(-1, 1) * h.y, rand(-1, 1) * h.z).applyQuaternion(o.q).add(o.pos); const g = s === 'holz' ? [rand(0.03, 0.09), rand(0.012, 0.03), rand(0.15, 0.55)] : s === 'karton' ? [rand(0.1, 0.25), 0.005, rand(0.1, 0.3)] : [rand(0.03, 0.09), rand(0.008, 0.02), rand(0.03, 0.09)], t = rand(0.3, 2.6);
      E.chunk(_a.x, _a.y, _a.z, dx * t + rand(-1.2, 1.2), rand(0.2, 2.4) + dy * t, dz * t + rand(-1.2, 1.2), F.clone().multiplyScalar(rand(0.6, 1.1)).getHex(), ...g, 45); }
    if (E && V3 > 0.01) E.puff(o.pos.x, o.pos.y, o.pos.z, 0x9b8b6f, 0.2, 4, 0.5, 1.6, Math.max(h.x, h.z) * 0.6); if (s === 'plastik' && E?.glass) for (let i = 0; i < 14; i++) E.glass.crumb(o.pos.x, o.pos.y + 0.1, o.pos.z, rand(-2, 2), rand(0, 2), rand(-2, 2), rand(0.003, 0.008), 20);
    if (G.audio) G.audio.breakSound(s === 'ton' ? 'ton' : s === 'plastik' ? 'glass' : 'wood', o.pos.x, o.pos.y, o.pos.z); if (G.nav) G.nav.refresh(o.pos.x - 1.2, o.pos.z - 1.2, o.pos.x + 1.2, o.pos.z + 1.2);
    for (const p of this.alle) if (!p.weg && !p.wach && !p.A.fest && Math.abs(p.r.x - o.pos.x) < h.x + 0.25 && Math.abs(p.r.z - o.pos.z) < h.z + 0.25 && p.r.y > o.pos.y - h.y + 0.1) this.wecken(p);
  }
  _strom(o, x, y, z, nx, ny, nz) { const E = G.effects; if (!E) return; E.sparkBurst(x, y, z, nx, ny, nz, 14); E.flash(x + nx * 0.1, y, z + nz * 0.1, 3, 0.06, 0xa8c8ff, 6); if (!o.schmort) { o.schmort = true; this._strahl(o, x, y, z, nx, ny, nz, 'schmor', 5); } }
  _strahl(o, x, y, z, nx, ny, nz, art, dauer) { _i.copy(o.r.m).invert(); this.strahl.push({ o, art, t: 0, dauer, acc: 0, p: new THREE.Vector3(x, y, z).applyMatrix4(_i), n: new THREE.Vector3(nx, ny, nz).transformDirection(_i) }); }
  blast(x, y, z, radius, power) {
    for (const o of this.alle) { if (o.weg) continue; if (o.sprengen) { if (Math.hypot(o.W.x - x, o.W.z - z) < radius + o.W.weit) o.sprengen(x, y, z, radius, power); continue; } const px = o.wach ? o.pos.x : o.r.x, py = o.wach ? o.pos.y : o.r.y + 0.3, pz = o.wach ? o.pos.z : o.r.z, d = Math.hypot(px - x, py - y, pz - z), R = radius * 1.25; if (d > R) continue; const k = 1 - d / R, A = o.A, e = power * k * k; if (o.druck) { o.druck(e, _t.set((px - x) / (d || 1), 0, (pz - z) / (d || 1))); continue; } o.schaden += e; if (A.halt && e > 1500) o.frei = true; _t.set((px - x) / (d || 1), (py - y) / (d || 1), (pz - z) / (d || 1));
      if (A.hp && o.schaden > A.hp * 0.55) { this.zerlegen(o, _t.x * 3, 1, _t.z * 3); continue; } if (!this.wecken(o)) continue; const v = Math.min(11, e / 900 / Math.sqrt(A.m)); o.v.addScaledVector(_t, v); o.v.y += v * 0.55; o.w.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(v * 1.6); }
  }
  _schritt(o) {
    o.v.y -= 9.81 * H; o.pos.addScaledVector(o.v, H); const w = o.w.length(); if (w > 1e-5) { _q.setFromAxisAngle(_a.copy(o.w).divideScalar(w), w * H); o.q.premultiply(_q).normalize(); }
    let kx = 0, ky = 0, kz = 0, n = 0; const W = G.world;
    for (const P of o.P) {
      _r.copy(P).applyQuaternion(o.q); _p.addVectors(o.pos, _r); const ax = _p.x, ay = _p.y, az = _p.z; if (!W.pushPoint(_p, 0.004, _n)) continue; let tx = _p.x - ax, ty = _p.y - ay, tz = _p.z - az; const tief = Math.hypot(tx, ty, tz); if (tief > 0.6) continue; kx += tx; ky += ty; kz += tz; n++;
      _v.crossVectors(o.w, _r).add(o.v); const vn = _v.dot(_n); if (vn > 0) continue;
      const inv = (d) => { _a.crossVectors(_r, d); _q.copy(o.q).invert(); _a.applyQuaternion(_q).multiply(o.I).applyQuaternion(o.q); return 1 / o.A.m + _b.crossVectors(_a, _r).dot(d); }, e = vn < -1.2 ? 0.28 : 0, jn = -(1 + e) * vn / inv(_n);
      _z.copy(_v).addScaledVector(_n, -vn); const vt = _z.length(); this._stoss2(o, _n, jn); if (vt > 1e-4) { _z.divideScalar(vt); this._stoss2(o, _z, -Math.min(vt / inv(_z), jn * 0.55)); } if (vn < -1.4 && (o.laut ?? 0) < G.time) { o.laut = G.time + 0.16; if (G.audio) G.audio.impact(o.mat.sound, _p.x, _p.y, _p.z, Math.min(900, 60 * -vn * Math.sqrt(o.A.m))); }
    }
    if (n) { o.pos.x += kx / n * 0.6; o.pos.y += ky / n * 0.6; o.pos.z += kz / n * 0.6; o.w.multiplyScalar(0.988); o.v.multiplyScalar(0.998); } else o.w.multiplyScalar(0.9995);
    return n;
  }
  _stoss2(o, d, j) { o.v.addScaledVector(d, j / o.A.m); this._dreh(o, _a.crossVectors(_r, d).multiplyScalar(j)); }
  _setzen(o) {
    _a.copy(o.c); _a.y -= -o.s; _a.applyQuaternion(o.q); _t.copy(o.pos).add(_b.set(0, o.s, 0).applyQuaternion(o.q)).sub(_a.copy(o.c).applyQuaternion(o.q)); o.r.m.compose(_t, o.q, EINS); o.r.x = _t.x; o.r.y = _t.y; o.r.z = _t.z; if (o.r.id >= 0) G.req.netz.setMatrixAt(o.r.id, o.r.m);
    if (o.dec) for (const e of o.dec) { const [M, own, i, L] = e; if (own[i] !== o) continue; _d.multiplyMatrices(o.r.m, L); M.setMatrixAt(i, _d); M.instanceMatrix.needsUpdate = true; }
  }
  update(dt) {
    const n = Math.min(4, Math.max(1, Math.round(dt / H)));
    for (let i = this.wach.length - 1; i >= 0; i--) {
      const o = this.wach[i]; if (o.weg) { this.wach.splice(i, 1); continue; } let k = 0; for (let s = 0; s < n; s++) k = this._schritt(o); this._setzen(o); if (++o.t % 5 === 0) this._huelle(o);
      const e = o.v.lengthSq() + o.w.lengthSq() * o.h.lengthSq(); o.ruhe = k && e < 0.03 ? o.ruhe + dt : 0;
      if (o.ruhe > 0.35 || o.t > 1500 || o.pos.y < -80) { this.wach.splice(i, 1); o.wach = false; o.v.set(0, 0, 0); o.w.set(0, 0, 0); this._huelle(o);
        _a.set(0, 0, 0); let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const P of o.P) { _b.copy(P).applyQuaternion(o.q).add(o.pos); x0 = Math.min(x0, _b.x); x1 = Math.max(x1, _b.x); y0 = Math.min(y0, _b.y); y1 = Math.max(y1, _b.y); z0 = Math.min(z0, _b.z); z1 = Math.max(z1, _b.z); }
        if (y1 - y0 > 0.3) o.lauf = G.world.addBox((x0 + x1) / 2, y0, (z0 + z1) / 2, (x1 - x0) * 0.8, (y1 - y0) * 0.96, (z1 - z0) * 0.8, 0, o.mat, { bullet: false, sight: false }); if (G.nav) G.nav.refresh(x0, z0, x1, z1); }
    }
    for (let i = this.pendelnd.length - 1; i >= 0; i--) if (!this.pendelnd[i].tick(Math.min(dt, 0.05))) this.pendelnd.splice(i, 1);
    // auslaufendes Wasser, Sand, Löschpulver, Schmorrauch
    const E = G.effects; if (E) for (let i = this.strahl.length - 1; i >= 0; i--) {
      const S = this.strahl[i]; S.t += dt; S.acc += dt; if (S.t > S.dauer || S.o.weg) { this.strahl.splice(i, 1); continue; } const k = 1 - S.t / S.dauer; _p.copy(S.p).applyMatrix4(S.o.r.m); _n.copy(S.n).transformDirection(S.o.r.m);
      if (S.art === 'wasser') while (S.acc > 0.03) { S.acc -= 0.03; E.particle(_p.x, _p.y, _p.z, _n.x * 1.7 * k + rand(-0.08, 0.08), _n.y * 1.2 * k + rand(-0.05, 0.1), _n.z * 1.7 * k + rand(-0.08, 0.08), 0xb8c8cc, rand(0.008, 0.014), 0.9, 1, 0.05); }
      else if (S.art === 'sand') while (S.acc > 0.03) { S.acc -= 0.03; E.particle(_p.x + rand(-0.008, 0.008), _p.y, _p.z + rand(-0.008, 0.008), _n.x * 0.35 * k + rand(-0.05, 0.05), rand(-0.1, 0.05), _n.z * 0.35 * k + rand(-0.05, 0.05), 0xc4ae80, rand(0.004, 0.009), 0.9, 1, 0.05); }
      else if (S.art === 'pulver') { if (S.o.wach || this.wecken(S.o)) { S.o.v.addScaledVector(_n, -dt * 26 * k); S.o.w.y += dt * 30 * k; S.o.ruhe = 0; } while (S.acc > 0.035) { S.acc -= 0.035; E.smoke.spawn({ x: _p.x, y: _p.y, z: _p.z, vx: _n.x * 6 + rand(-1, 1), vy: _n.y * 6 + rand(-0.4, 1), vz: _n.z * 6 + rand(-1, 1), color: new THREE.Color(0xe6e6e2), size: 0.12, grow: 1.5, life: rand(1.6, 3), alpha: 0.5 * k + 0.15, drag: 2.6, fadeIn: 0.03 }); } }
      else while (S.acc > 0.16) { S.acc -= 0.16; E.smoke.spawn({ x: _p.x, y: _p.y, z: _p.z, vx: _n.x * 0.2, vy: rand(0.3, 0.6), vz: _n.z * 0.2, color: new THREE.Color(0x3a3a3c), size: 0.04, grow: 0.3, life: 1.8, alpha: 0.35 * k, drag: 1, fadeIn: 0.1 }); if (Math.random() < 0.12) E.sparkBurst(_p.x, _p.y, _p.z, _n.x, _n.y, _n.z, 4); }
    }
  }
}
