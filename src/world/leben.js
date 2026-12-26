import * as THREE from 'three';
import { MAT } from './physics.js';
import { SURF } from './surface.js';
import { mass } from './aufbauten.js';
import { MOEBEL } from './moebel.js';

// Leben in den Karten: Häuser richten sich selbst ein (Möbel an den Wänden, Türen, Fenster und Wege bleiben frei), an den Hauswänden und auf
// freien Plätzen stehen passende Dinge. Alles ist aus dem Ort berechnet, damit die Zufallsfolge der Karten gleich bleibt.
const PI = Math.PI, zufall = (x, z, k = 0) => { let a = Math.abs(Math.floor(Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 1e8)) % 2147483646 + 1; return () => ((a = (a * 16807) % 2147483647) / 2147483647); };
const STOFF = [0x6d4038, 0x4a5c4c, 0x46586c, 0x8a7a5c, 0x5c4a5e], DECKE = [0x8a3a34, 0x41566e, 0xb8ac90, 0x5f7050, 0x9a6a3c], KUECHE = [0xe4e0d2, 0x9fb0a4, 0xc9a878, 0x8fa3b0], TEPPICH = [0x8a2f28, 0x2f4a5c, 0xa8683a, 0x5a3a48];
/** Einrichtung je Raum: feste Liste, was nicht passt entfällt */
const RAEUME = {
  stube: ['ofen', 'sofa', 'kommode', 'regal', 'truhe'], schlafen: ['bett', 'schrank', 'truhe', 'kommode', 'bett'], kochen: ['kueche', 'ofen', 'schrank', 'regal'],
  lehm: ['bett', 'truhe', 'krug', 'regal', 'krug'], lehm2: ['ofen', 'krug', 'truhe', 'schrank', 'krug'], huette: ['ofen', 'bett', 'truhe', 'werkbank', 'karton', 'regal'],
  wache: ['schreibtisch', 'aktenschrank', 'bett', 'ordnerregal', 'karton', 'aktenschrank'], buero: ['schreibtisch', 'ordnerregal', 'aktenschrank', 'kopierer', 'pflanze', 'schreibtisch', 'aktenschrank', 'wasserspender'], lager: ['werkbank', 'karton', 'regal', 'karton', 'schaltschrank', 'karton'], laden: ['regal', 'automat', 'regal', 'empfang', 'regal', 'karton'],
};
const MITTE = { stube: 'tisch', kochen: 'tisch', lehm2: 'tisch', huette: 0, wache: 'tisch', buero: 0, schlafen: 0, lehm: 0, lager: 0, laden: 0 };

export const LEBEN = {
  /** Haus von innen einrichten; h = Angaben aus Builder.house */
  einrichten(h) {
    const { cx, cz, yaw, w, d, H, y0, t, dw, doorAt, ix, OP, mat, wohn } = h, R = zufall(cx, cz, h.saat ?? 3), f = this.frame(cx, cz, yaw, y0), yB = y0 + 0.133, T = [...(h.reserviert || [])], wahl = (L) => L[Math.floor(R() * L.length)];
    for (const [s, at] of Object.entries(doorAt)) { const b = dw / 2 + 0.3, x = -w / 2 + at, z = -d / 2 + t + at; T.push(s === 'front' ? [x - b, x + b, d / 2 - t - 1.35, d / 2] : s === 'back' ? [x - b, x + b, -d / 2, -d / 2 + t + 1.35] : s === 'left' ? [-w / 2, -w / 2 + t + 1.35, z - b, z + b] : [w / 2 - t - 1.35, w / 2, z - b, z + b]); }
    if (ix !== null) T.push([ix - 1.35, ix + 1.35, -dw / 2 - 0.3, dw / 2 + 0.3]);
    const art = h.raum || (mat === MAT.adobe ? ['lehm', 'lehm2'] : mat === MAT.wood ? ['huette', 'schlafen'] : wohn ? (R() < 0.5 ? ['stube', 'schlafen'] : ['kochen', 'schlafen']) : ['wache', 'lager']); if (R() < 0.5 && !h.raum) art.reverse();
    const RM = ix !== null ? [[-w / 2 + t, ix - 0.09], [ix + 0.09, w / 2 - t]] : [[-w / 2 + t, w / 2 - t]];
    RM.forEach(([a, b], i) => {
      const A = art[i % art.length], Z0 = -d / 2 + t, Z1 = d / 2 - t, belegt = [...T], frei = (q, e = 0.04) => q[0] >= a - 0.01 && q[1] <= b + 0.01 && q[2] >= Z0 - 0.01 && q[3] <= Z1 + 0.01 && !belegt.some((p) => q[0] < p[1] + e && q[1] > p[0] - e && q[2] < p[3] + e && q[3] > p[2] - e);
      const fenster = (seite, m, hw) => (OP[seite] || []).some((o) => !(o.y0 === 0) && Math.abs((seite === 'front' || seite === 'back' ? -w / 2 : -d / 2 + t) + o.at - m) < o.w / 2 + hw - 0.05);
      const setz = (was) => {
        const F = mass(was); if (F.max.y > H - 0.3 && was !== 'ofen') return null; if (was === 'ofen' && (H > 3.3 || H < 2.85)) return null; const hw = Math.max(-F.min.x, F.max.x), tief = F.max.z - F.min.z;
        for (let k = 0; k < 26; k++) {
          const s = Math.floor(R() * 4), lang = s < 2 ? b - a : Z1 - Z0; if (lang < hw * 2 + 0.05) continue; const eck = R() < 0.55 ? (R() < 0.5 ? 0.04 : 1) : R(), m = (s < 2 ? a : Z0) + hw + 0.03 + (lang - hw * 2 - 0.06) * Math.min(1, eck);
          const q = s === 0 ? [m - hw, m + hw, Z1 - tief - 0.02, Z1] : s === 1 ? [m - hw, m + hw, Z0, Z0 + tief + 0.02] : s === 2 ? [a, a + tief + 0.02, m - hw, m + hw] : [b - tief - 0.02, b, m - hw, m + hw]; if (!frei(q)) continue;
          const seite = s === 0 ? 'front' : s === 1 ? 'back' : s === 2 && a < -w / 2 + t + 0.1 ? 'left' : s === 3 && b > w / 2 - t - 0.1 ? 'right' : null; if (seite && F.max.y > 1.02 && fenster(seite, m, hw)) continue;
          const ly = [PI, 0, PI / 2, -PI / 2][s], g = 0.015 - F.min.z, lx = s < 2 ? m : s === 2 ? a + g : b - g, lz = s === 0 ? Z1 - g : s === 1 ? Z0 + g : m; belegt.push(q); return { lx, lz, ly };
        } return null;
      };
      const stell = (was, lx, lz, ly, farbe, o = {}) => this.moebel(was, ...f.p(lx, lz), yaw + ly, farbe, { y: yB, frei: 1, stoff: ['ofen', 'server', 'aktenschrank'].includes(was) ? MAT.metal : ['teppich', 'bild'].includes(was) ? null : MAT.wood, ...o });
      const mi = MITTE[A], mx = (a + b) / 2, mz = 0; if (mi && b - a > 3.3 && Z1 - Z0 > 3.6) { for (const [px, pz, ly] of [[mx, mz, 0], [mx, mz, PI / 2], [mx + 0.4, mz + 0.5, 0], [mx - 0.4, mz - 0.5, 0], [mx, Z0 + 1.3, 0], [mx, Z1 - 1.3, 0]]) { const e = ly ? [px - 0.45, px + 0.45, pz - 0.76, pz + 0.76] : [px - 0.76, px + 0.76, pz - 0.45, pz + 0.45]; if (!frei(e, 0.15)) continue; const c = Math.cos(ly), s = Math.sin(ly), o = (u, v) => [px + u * c + v * s, pz - u * s + v * c]; stell('tisch', px, pz, ly); for (const [u, v, k] of [[-0.3, 0.62, PI], [0.32, -0.62, 0], [0.98, 0.05, -PI / 2]]) if (R() < 0.8) stell('stuhl', ...o(u + (R() - 0.5) * 0.12, v), ly + k + (R() - 0.5) * 0.5, 0xffffff, { fest: false }); belegt.push([e[0] - 0.35, e[1] + 0.35, e[2] - 0.35, e[3] + 0.35]); break; } }
      for (const was of RAEUME[A]) {
        if (R() < 0.12) continue; const p = setz(was); if (!p) continue; const farbe = was === 'sofa' ? wahl(STOFF) : was === 'bett' ? wahl(DECKE) : was === 'kueche' ? wahl(KUECHE) : was === 'aktenschrank' || was === 'schaltschrank' ? wahl([0x9aa29c, 0xc9c7bc, 0x7a8a80]) : was === 'schreibtisch' ? 0xd8c8a8 : 0xffffff; stell(was, p.lx, p.lz, p.ly, farbe);
        if (was === 'schreibtisch') { stell('arbeitsplatz', p.lx, p.lz, p.ly); const e = 0.72, s = Math.sin(p.ly), c = Math.cos(p.ly); stell('buerostuhl', p.lx + s * e, p.lz + c * e, p.ly + PI + (R() - 0.5), 0x34383e, { fest: false }); }
      }
      if (b - a > 2.8 && ['stube', 'schlafen', 'lehm', 'lehm2'].includes(A) && R() < 0.8) stell('teppich', mx, mz, R() < 0.5 ? 0 : PI / 2, wahl(TEPPICH), { fest: false });
      if (!['lehm', 'lehm2'].includes(A) || R() < 0.4) { const [x, z] = f.p(mx + 0.2, 0); this.moebel('haengelampe', x, z, yaw, 0xffffff, { y: y0 + H - 0.02, frei: 1, stoff: null, fest: false }); }
      if (wohn && mat !== MAT.wood) for (let k = 0; k < 2; k++) { const s = R() < 0.5 ? 1 : 0, x = a + 0.7 + R() * (b - a - 1.4), sei = s ? 'front' : 'back'; if (fenster(sei, x, 0.4) || (doorAt[sei] != null && Math.abs(-w / 2 + doorAt[sei] - x) < dw / 2 + 0.5) || belegt.some((p) => p !== T[0] && x > p[0] - 0.4 && x < p[1] + 0.4 && (s ? p[3] > Z1 - 0.1 : p[2] < Z0 + 0.1))) continue; stell('bild', x, s ? Z1 : Z0, s ? PI : 0, 0xffffff, { y: yB + 1.62, fest: false }); break; }
    });
  },
  /** freier, ebener Platz für ein Rechteck hw × hd (halbe Maße)? */
  platzFrei(x, z, hw, hd, yaw = 0, hub = 0.22, haus = false) {   // haus: Dachüberstände darüber stören nicht
    if (this.doorBlocked(x, z, Math.max(hw, hd))) return false; const c = Math.cos(yaw), s = Math.sin(yaw), T = this.terrain, m = this.ground(x, z), H = T.size / 2 - 6; if (Math.abs(x) > H || Math.abs(z) > H || m < Math.max(this.wasser ?? -99, this.pegelAn ? this.pegelAn(x, z) : -99) + 0.35) return false;
    if (this.wegAn && !this.aufWeg && this.wegAn(x, z) < 4 + Math.min(hw, hd)) return false;   // große Karten: Fahrbahnen frei lassen (außer Straßensperren)
    if (this.belegt.some((b) => Math.hypot(b[0] - x, b[1] - z) < b[2] + Math.min(hw, hd))) return false; const nx = Math.ceil(hw / 0.35), nz = Math.ceil(hd / 0.35);
    for (let i = -nx; i <= nx; i++) for (let k = -nz; k <= nz; k++) { const u = i / nx * hw, v = k / nz * hd, px = x + u * c + v * s, pz = z - u * s + v * c, g = this.ground(px, pz); if (Math.abs(g - m) > hub + (Math.abs(u) + Math.abs(v)) * 0.16 || this.world.groundHeight(px, pz, g + 2.4, 0.03) > g + 0.1 || (!haus && this.world.groundHeight(px, pz, g + 60, 0.15) > g + 0.1)) return false; }
    return true;
  },
  /** Gegenstand (Möbel oder gemodeltes Ding) nur auf freien Platz stellen */
  stelle(was, x, z, yaw = 0, farbe = 0xffffff, o = {}) {
    const F = mass(was), m = was in MOEBEL, hw = (F.max.x - F.min.x) / 2, hd = (F.max.z - F.min.z) / 2; if (!this.platzFrei(x, z, hw + (o.rand ?? 0.08), hd + (o.rand ?? 0.08), yaw, o.hub, o.haus)) return false; const { rand, hub, haus, ...p } = o; void rand; void hub; void haus;
    const r = m ? this.moebel(was, x, z, yaw, farbe, p) : this.ding(was, x, z, yaw, farbe, { mat: ['holz', 'bank', 'palette', 'munikiste', 'holzbarrikade', 'reiter', 'kiste'].includes(was) ? MAT.wood : ['rohr', 'leitwand', 'block'].includes(was) ? MAT.concrete : ['korb', 'ballen'].includes(was) ? MAT.dirt : MAT.metal, ...p }); if (r) this.belegt.push([x, z, Math.min(hw, hd) + 0.1]); return r;
  },
  /** Dinge rund um die Häuser und auf freien Flächen. gruppen: [[Name, Anzahl, [x0, z0, x1, z1]?], …]; frei: Kreise, die leer bleiben */
  beleben({ gruppen = [], frei = [], haus = 1, wasser = -99 } = {}) {
    this.wasser = wasser;
    for (const h of this.haeuser) { if (h.doorW && h.w > 11) this._halle(h); this._umfeld(h, haus); } const H = this.terrain.size / 2 - 14;
    gruppen.forEach(([name, n, area = [-H, -H, H, H]], i) => { const R = zufall(n + i * 3.7, name.length * 5.1, i); this.aufWeg = name === 'sperre' || name === 'verkehr'; for (let k = 0, v = 0; k < n && v < n * 14; v++) { const x = area[0] + R() * (area[2] - area[0]), z = area[1] + R() * (area[3] - area[1]); if (frei.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2])) continue; if (this.platzFrei(x, z, 0.8, 0.8) && this.gruppe(name, x, z, R() * 6.28, R)) k++; } this.aufWeg = false; });
  },
  /** Halle: Schwerlastregale und Werkbänke an den Wänden, Stapler und Paletten auf der Fläche; Tore und Fahrwege bleiben frei */
  _halle(h) {
    const { cx, cz, yaw, w, d, H, y0, t } = h, R = zufall(cx, cz, 23), f = this.frame(cx, cz, yaw, y0), yB = y0 + 0.125;
    const frei = (lx, lz, hw, hd) => { if (Math.abs(lx) + hw > w / 2 - t || Math.abs(lz) + hd > d / 2 - t) return false; const [mx, mz] = f.p(lx, lz); if (this.doorBlocked(mx, mz, Math.max(hw, hd) * 0.8 + 0.3)) return false; const nx = Math.ceil(hw / 0.4), nz = Math.ceil(hd / 0.4); for (let i = -nx; i <= nx; i++) for (let k = -nz; k <= nz; k++) { const [px, pz] = f.p(lx + i / nx * hw, lz + k / nz * hd); if (this.world.groundHeight(px, pz, y0 + H - 0.5, 0.05) > yB + 0.12) return false; } return true; };
    const setz = (was, lx, lz, ly, farbe = 0xffffff, o = {}) => { const F = mass(was), q = Math.abs(Math.cos(ly)) > 0.7, hw = (F.max.x - F.min.x) / 2 + 0.05, hd = (F.max.z - F.min.z) / 2 + 0.05; if (F.max.y > H - 0.4 || !frei(lx, lz, q ? hw : hd, q ? hd : hw)) return false; const [x, z] = f.p(lx, lz); return was in MOEBEL ? this.moebel(was, x, z, yaw + ly, farbe, { y: yB, frei: 1, stoff: MAT.metal, deckung: true, ...o }) : this.ding(was, x, z, yaw + ly, farbe, { y: yB, mat: MAT.wood, schutz: false, ...o }); };
    for (const s of [1, -1]) for (let x = -w / 2 + 2.1; x < w / 2 - 1.6; x += 2.98) if (R() < 0.62) setz('schwerlastregal', x, s * (d / 2 - t - 0.62), s > 0 ? PI : 0);
    for (const s of [1, -1]) for (let z = -d / 2 + 2.6; z < d / 2 - 2; z += 2.6) { const q = R(); if (q < 0.35) setz('werkbank', s * (w / 2 - t - 0.42), z, s > 0 ? -PI / 2 : PI / 2); else if (q < 0.6) setz('schaltschrank', s * (w / 2 - t - 0.3), z, s > 0 ? -PI / 2 : PI / 2, 0xaab0a6); }
    let n = 0; for (let k = 0; k < 90 && n < 12; k++) { const L = [['stapler'], ['palette', 0xffffff, { fest: false }], ['karton'], ['kabelrolle'], ['palette', 0xffffff, { fest: false }], ['reifenstapel'], ['muellcontainer', 0x3f5a4a]], e = L[n % L.length]; if (setz(e[0], (R() - 0.5) * (w - 4), (R() - 0.5) * (d - 4), Math.floor(R() * 4) * PI / 2 + (R() - 0.5) * 0.2, e[1], e[2])) n++; }
    for (let i = 0; i < Math.floor(w / 6); i++) for (const z of [-d / 4, d / 4]) { const [x, zz] = f.p(-w / 2 + (i + 0.5) * w / Math.floor(w / 6), z); this.moebel('haengelampe', x, zz, yaw, 0xffffff, { y: y0 + H, frei: 1, stoff: null, fest: false }); }
  },
  /** Fahrbahnmarkierung: Linie der Breite b, folgt dem Gelände; strich = [Länge, Lücke] */
  ring(x, z, r, b = 0.3, farbe = 0xd8d4c4, hoch) { const n = Math.max(12, Math.round(r * 6.28 / 0.5)); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, c = (i + 1.02) / n * 2 * PI; this.markierung(x + Math.cos(a) * r, z + Math.sin(a) * r, x + Math.cos(c) * r, z + Math.sin(c) * r, b, farbe, null, hoch); } },
  markierung(x0, z0, x1, z1, b = 0.12, farbe = 0xd8d4c4, strich = null, hoch = 0.014) {
    const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, P = []; const pk = (t, s) => { const x = x0 + ux * t - uz * s, z = z0 + uz * t + ux * s; return [x, this.ground(x, z) + hoch, z]; };
    for (let t = 0; t < L; t += 0.5) { if (strich && t % (strich[0] + strich[1]) > strich[0] - 0.01) continue; if (Math.abs(Math.sin(t * 12.7 + x0) * 43.7) % 1 < 0.06) continue; const e = Math.min(L, t + 0.5), a = pk(t, -b / 2), c = pk(e, -b / 2), q = pk(e, b / 2), r = pk(t, b / 2); P.push(...a, ...r, ...q, ...a, ...q, ...c); }
    if (!P.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < P.length; i += 9) for (let k = 0; k < 3; k++) [P[i + 3 + k], P[i + 6 + k]] = [P[i + 6 + k], P[i + 3 + k]]; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); } g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); this.add(g, farbe, 0.08, false, SURF.asphalt);
  },
  _umfeld(h, dichte) {
    const { cx, cz, yaw, w, d, mat, flat, dw, doorAt, doorW } = h, R = zufall(cx, cz, 11), f = this.frame(cx, cz, yaw, 0), wahl = (L) => L[Math.floor(R() * L.length)], halle = !!doorW, lehm = mat === MAT.adobe, holz = mat === MAT.wood;
    const L = halle ? [['palette', 0], ['muellcontainer', 0x3f5a4a], ['kabelrolle', 0], ['reifenstapel', 0], ['schaltschrank', 0xb9beb6], ['karton', 0], ['kabelrolle', 0], ['palette', 0]] : lehm ? [['krug', 0], ['bank', 0], ['holz', 0], ['krug', 0], ['karton', 0], ['fahrrad', 0x3a5a6a]] : flat ? [['tonne', 0x3d4a40], ['muellcontainer', 0x4a5a62], ['schaltschrank', 0xaab0a6], ['palette', 0], ['karton', 0], ['fahrrad', 0x7a2f28]] : [['holz', 0], ['bank', 0], ['tonne', 0x3a4148], ['fahrrad', wahl([0x7a2f28, 0x2f4a6a, 0x3f5a3c])], ['schubkarre', 0], ['tonne', 0x5a4632], ['krug', 0]];
    const wand = (was, farbe) => { const F = mass(was), quer = was === 'fahrrad' || was === 'schubkarre', hw = quer ? (F.max.z - F.min.z) / 2 : (F.max.x - F.min.x) / 2, tief = quer ? 0.3 : -F.min.z;
      for (let k = 0; k < 9; k++) { const s = Math.floor(R() * 4), len = s < 2 ? w : d; if (len < hw * 2 + 0.4) continue; const m = (R() - 0.5) * (len - hw * 2 - 0.3), sei = ['front', 'back', 'left', 'right'][s], tuer = doorAt[sei]; if (tuer != null && Math.abs((s < 2 ? -w / 2 : -d / 2 + 0.25) + tuer - m) < dw / 2 + hw + 0.35) continue; const e = (s < 2 ? d : w) / 2 + 0.24 + tief, ly = [0, PI, -PI / 2, PI / 2][s], p = f.p(s === 0 ? m : s === 1 ? m : s === 2 ? -e : e, s === 0 ? e : s === 1 ? -e : m); if (this.stelle(was, p[0], p[1], yaw + ly + (quer ? PI / 2 : 0) + (halle ? (R() - 0.5) * 0.3 : 0), farbe || 0xffffff, { rand: -0.04, haus: true, fest: was !== 'fahrrad', deckung: ['muellcontainer', 'kabelrolle', 'holz'].includes(was) })) return true; } return false; };
    let n = Math.round((halle ? 5 : 2.6 + R() * 1.6) * dichte); const o = Math.floor(R() * L.length); for (let i = 0; i < L.length && n > 0; i++) if (wand(...L[(i + o) % L.length])) n--;
    // etwas abseits: Wäscheleine, Sonnensegel, Karren
    if (halle || dichte < 1) return; const ab = (was, e, farbe, o = {}) => { for (let k = 0; k < 8; k++) { const a = R() * 6.28, r = Math.max(w, d) / 2 + e + R() * 2, [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; if (this.stelle(was, x, z, yaw + (R() < 0.5 ? 0 : PI / 2) + (R() - 0.5) * 0.3, farbe, o)) return true; } return false; };
    if (lehm) { if (R() < 0.42 && ab('sonnensegel', 2.2, wahl([0xb98a4a, 0xc9b890, 0x8a4a3a, 0x5c7480]), { stoff: null })) void 0; if (R() < 0.3) ab('handkarren', 1.6, 0xffffff, { deckung: true }); if (R() < 0.3) ab('waescheleine', 2.6, 0xffffff, { stoff: null }); } else if (!flat) { if (R() < 0.5) ab('waescheleine', 3, 0xffffff, { stoff: null }); if (R() < (holz ? 0.4 : 0.22)) ab('handkarren', 2, 0xffffff, { deckung: true }); }
  },
  /** kleine zusammengehörige Aufstellung; gibt true zurück, wenn das Hauptstück Platz hatte */
  gruppe(name, x, z, yaw, R = Math.random) {
    const c = Math.cos(yaw), s = Math.sin(yaw), o = (u, v) => [x + u * c + v * s, z - u * s + v * c], S = (was, u, v, a = 0, farbe, p) => this.stelle(was, ...o(u, v), yaw + a, farbe, p), D = { deckung: true }, w = (e) => (R() - 0.5) * e;
    switch (name) {
      case 'sperre': { if (!S('leitwand', 0, 0, w(0.1), 0xffffff, D)) return false; S('leitwand', 2.15, 0.1, w(0.15), 0xffffff, D); S('reiter', -2.4, 0.6, w(0.4)); S('igel', 0.2, 2.1, R() * 3, 0xffffff, D); S('igel', 2.6, 1.9, R() * 3, 0xffffff, D); S('kegel', -1.4, -1.2, 0, 0xffffff, { fest: false }); S('kegel', 1.2, -1.3, 0, 0xffffff, { fest: false }); return true; }
      case 'baustelle': { if (!S('bauzaun', 0, 0, 0, 0xffffff)) return false; S('bauzaun', 3.32, 0.12, w(0.1)); S('bauzaun', -1.75, 1.75, PI / 2); S('sperrbake', 1.6, -1.5, w(0.2)); S('kabelrolle', 0.2, 1.5, w(1), 0xffffff, D); S('schubkarre', 1.8, 1.4, R() * 6); S('rohr', 3.4, 2.2, w(0.3), 0xffffff, D); S('kegel', -0.4, -1.4, 0, 0xffffff, { fest: false }); S('kegel', 3.8, -1.3, 0, 0xffffff, { fest: false }); return true; }
      case 'paletten': { if (!S('palette', 0, 0, 0, 0xffffff, { rand: 0.2 })) return false; const [px, pz] = o(0, 0), y = this.ground(px, pz) + 0.12; this.moebel('karton', px, pz, yaw, 0xffffff, { y, frei: 1, deckung: true }); S('palette', 1.6, 0.2, w(0.4)); S('reifenstapel', 0.3, 1.8, w(3)); S('karton', 1.8, 1.9, w(3)); return true; }
      case 'stapler': { if (!S('stapler', 0, 0, 0, 0xffffff, { stoff: MAT.metal, deckung: true })) return false; S('palette', w(0.5), 2.9, w(0.3)); S('karton', 2.2, 1.2, w(2)); S('palette', 2.3, -0.8, w(1)); return true; }
      case 'faesser': { if (!this.platzFrei(x, z, 0.9, 0.9)) return false; for (let i = 0; i < 5; i++) { const [u, v] = o(w(1.3), w(1.3)); if (this.platzFrei(u, v, 0.3, 0.3)) this.barrel(u, v, [0x3d6a8a, 0x5a6a4a, 0x8a5a2a, 0x6a6a6a][Math.floor(R() * 4)]); } S('palette', 1.5, 0.3, w(0.5)); return true; }
      case 'muell': { if (!S('muellcontainer', 0, 0, 0, [0x3f5a4a, 0x4a5a62, 0x6a4a38][Math.floor(R() * 3)], D)) return false; S('muellcontainer', 1.75, w(0.2), w(0.15), 0x3f5a4a, D); S('karton', -1.3, 0.3, w(2)); S('tonne', 3.0, 0.1, w(1), 0x3a4148); return true; }
      case 'verkehr': { if (!S('sperrbake', 0, 0, 0)) return false; for (let i = 0; i < 4; i++) S('kegel', 1.5 + i * 1.3, i * 0.45, 0, 0xffffff, { fest: false }); return true; }
      case 'gitter': { if (!S('gitter', 0, 0, 0)) return false; S('gitter', 2.3, 0.05, w(0.1)); S('gitter', -2.3, 0.1, w(0.16)); return true; }
      case 'karren': { if (!S('handkarren', 0, 0, 0, 0xffffff, D)) return false; S('krug', 1.7, 0.4, w(3)); S('karton', 1.6, -1.1, w(3)); return true; }
      case 'segel': { if (!S('sonnensegel', 0, 0, 0, [0xb98a4a, 0xc9b890, 0x8a4a3a, 0x5c7480][Math.floor(R() * 4)], { stoff: null })) return false; const [u, v] = o(0, 0), y = this.ground(u, v); this.moebel('tisch', u, v, yaw, 0xffffff, { y, frei: 1 }); this.moebel('stuhl', ...o(-0.3, 0.7), yaw + PI + w(0.6), 0xffffff, { y, frei: 1, fest: false }); this.moebel('stuhl', ...o(1.05, 0.1), yaw - PI / 2 + w(0.6), 0xffffff, { y, frei: 1, fest: false }); this.moebel('krug', ...o(-1.15, -0.9), yaw, 0xffffff, { y, frei: 1 }); return true; }
      case 'holzschlag': { if (!S('holz', 0, 0, 0, 0xffffff, D)) return false; const [u, v] = o(1.6, 1.2); if (this.platzFrei(u, v, 0.4, 0.4)) this.stumpf(u, v, 0.45, 0.28); S('schubkarre', -1.5, 1.4, R() * 6); return true; }
      case 'reifen': return !!S('reifenstapel', 0, 0, 0, 0xffffff, D);
      case 'korb': { if (!S('korb', 0, 0, 0, 0xffffff, { ...D, sicht: true })) return false; S('korb', 1.12, 0, 0, 0xffffff, { ...D, sicht: true }); S('munikiste', -0.9, 0.7, w(1)); return true; }
    } return false;
  },
};
