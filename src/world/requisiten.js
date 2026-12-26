import * as THREE from 'three';
import { G } from '../core/context.js';
import { applySurface } from './surface.js';
import { bauen, modell } from './modelle.js';
import { schnell } from './sicht.js';

// Alle gemodelten Gegenstände einer Karte in einem Netz (Multi-Draw): je Gegenstand eine Nah- und eine Fernform, Sichtprüfung je Stück
// (auch für den Schatten), Farbe je Stück nur auf den färbbaren Teilen. Verbeulte Autos werden herausgelöst und bekommen ein eigenes Netz.
const _s = new THREE.Vector3(), _c = new THREE.Color();
let MATERIAL = null, FEST = null;
const material = () => MATERIAL || (MATERIAL = applySurface(new THREE.MeshStandardMaterial({ vertexColors: true }), 'prop'));
const fest = () => FEST || (FEST = applySurface(new THREE.MeshStandardMaterial({ vertexColors: true }), 'attr'));
const NAH = [0.45, 0.7, 1, 1.25];   // Reichweite der Nahform je Grafikstufe

export class Requisiten {
  constructor() { this.liste = []; this.lose = []; this.n = 0; }
  /** Gegenstand aufstellen: art = Name aus modelle.js, m = Weltmatrix, farbe = Farbton der färbbaren Teile */
  add(art, m, farbe = 0xffffff) {
    const M = modell(art); _s.setFromMatrixScale(m);
    const e = m.elements, r = { art, m, farbe: new THREE.Color(farbe), x: e[12], y: e[13], z: e[14], M, gr: Math.max(_s.x, _s.y, _s.z), nah: false, da: true, id: -1 };
    this.liste.push(r); return r;
  }
  finish(scene) {
    this.scene = scene; const arten = new Map(); let nv = 0, ni = 0;
    for (const r of this.liste) if (!arten.has(r.art)) { const g = [bauen(r.art, r.M.teile, false), bauen(r.art, r.M.teile, true)]; arten.set(r.art, { g }); for (const q of g) { nv += q.attributes.position.count; ni += q.index.count; } }
    if (!this.liste.length) return;
    const b = this.netz = new THREE.BatchedMesh(this.liste.length, nv, ni, material()); b.sortObjects = false;
    for (const A of arten.values()) { A.id = A.g.map((g) => b.addGeometry(g)); A.r = A.g[0].boundingSphere.radius + A.g[0].boundingSphere.center.length() * 0.3; }
    this.arten = arten; for (const r of this.liste) { r.A = arten.get(r.art); r.id = b.addInstance(r.A.id[1]); r.rad = r.A.r * r.gr; b.setMatrixAt(r.id, r.m); b.setColorAt(r.id, r.farbe); if (r.aus) { r.da = false; b.setVisibleAt(r.id, false); } r.weit = Math.max(70, r.rad * 330); r.dNah = (r.M.nah ?? Math.min(26, 6 + r.rad * 5)); }
    b.castShadow = b.receiveShadow = true; b.matrixAutoUpdate = false; scene.add(b);
    const grob = [], von = []; for (const A of arten.values()) grob[A.id[0]] = grob[A.id[1]] = A.id[1]; for (const r of this.liste) von[r.id] = r;
    schnell(b, { fern: (g) => grob[g], boden: (x, z) => (G.terrain ? G.terrain.heightAt(x, z) : 0), klein: (i) => { const r = von[i]; return r.M.schattenlos ? 0 : G.map?.innen && r.y > 2.2 ? 0 : r.innen ? 16 + r.rad * 10 : r.rad < 0.3 ? 34 : Infinity; } });
  }
  /** Kleinkram in Häusern merken (Grundrisse aus den Deckungsdaten): von draußen und von weitem sieht man ihn nicht, also früher weglassen */
  innen(cover) {
    const H = (cover || []).filter((c) => c.building && c.w).map((c) => ({ ...c, c: Math.cos(c.yaw), s: Math.sin(c.yaw) }));
    for (const r of this.liste) for (const c of H) { const x = r.x - c.x, z = r.z - c.z; if (Math.abs(x * c.c - z * c.s) < c.w / 2 - 0.25 && Math.abs(x * c.s + z * c.c) < c.d / 2 - 0.25) { r.innen = true; r.weit = Math.min(r.weit, 26 + r.rad * 55); break; } }
  }
  /** Detailstufe nach Abstand (durch Zielfernrohre gesehen zählt der vergrößerte Abstand) */
  update(cam, fov = 75) {
    if (!this.netz || this.n++ % 5) return;
    const k = Math.tan(fov * Math.PI / 360) / 0.767, q = NAH[G.settings.quality] ?? 1, b = this.netz;
    for (const r of this.liste) {
      if (!r.da) continue; const d = Math.hypot(r.x - cam.x, r.y - cam.y, r.z - cam.z) * k - r.rad, vis = d < r.weit, nah = d < r.dNah * q * (r.nah ? 1.12 : 1);
      if (vis !== (r.vis !== false)) { r.vis = vis; b.setVisibleAt(r.id, vis); }
      if (nah !== r.nah) { r.nah = nah; b.setGeometryIdAt(r.id, r.A.id[nah ? 0 : 1]); }
    }
    for (const w of this.lose) { const d = Math.hypot(w.x - cam.x, w.z - cam.z) * k, nah = d < w.dNah * q + 3; w.hi.visible = nah; w.lo.visible = !nah; }
  }
  /** versteckt aufgestellten Gegenstand zeigen (r.aus beim Aufstellen gesetzt, z. B. Wrack eines Tanks) */
  zeig(r) { if (r.da) return; r.da = true; r.vis = true; this.netz.setVisibleAt(r.id, true); }
  /** andere Form zeigen (z. B. angebrochener Zaun); die Form muss über vorrat() angemeldet sein */
  wechsel(r, art) { const A = this.arten?.get(art); if (!A || r.id < 0) return; r.art = art; r.A = A; this.netz.setGeometryIdAt(r.id, A.id[r.nah ? 0 : 1]); }
  /** Form bereithalten, ohne sie aufzustellen */
  vorrat(art) { if (this.liste.some((r) => r.art === art)) return; this.add(art, new THREE.Matrix4()).aus = true; }
  /** Gegenstand verschwinden lassen (zerstört) */
  weg(r) { if (!r.da) return; r.da = false; if (r.id >= 0) this.netz.setVisibleAt(r.id, false); }
  /** Gegenstand als eigenes, verformbares Netz herauslösen: beide Detailstufen in Weltkoordinaten, je Dreieck eigene Ecken */
  loesen(r) {
    if (r.lose) return r.lose; const mk = (g) => {
      const I = g.index.array, n = I.length, A = g.attributes, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n), Y = new Float32Array(n), T = new Float32Array(n), e = r.m.elements, p = A.position.array, q = A.normal.array, c = A.color.array, yaw = Math.atan2(-e[2], e[0]);
      const k2 = 1 / (r.gr || 1);
      for (let i = 0; i < n; i++) { const v = I[i], a = v * 3, o = i * 3, x = p[a], y = p[a + 1], z = p[a + 2], u = q[a], w = q[a + 1], t = q[a + 2], tt = A.tint.array[v];
        P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        N[o] = (e[0] * u + e[4] * w + e[8] * t) * k2; N[o + 1] = (e[1] * u + e[5] * w + e[9] * t) * k2; N[o + 2] = (e[2] * u + e[6] * w + e[10] * t) * k2;
        const f = tt > 0 ? r.farbe : null; C[o] = c[a] * (f ? f.r : 1); C[o + 1] = c[a + 1] * (f ? f.g : 1); C[o + 2] = c[a + 2] * (f ? f.b : 1); S[i] = A.surf.array[v]; Y[i] = yaw; T[i] = tt; }
      const o = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['surf', S, 1], ['surfYaw', Y, 1], ['tint', T, 1]]) o.setAttribute(k, new THREE.BufferAttribute(a, s)); o.computeBoundingSphere();
      const m = new THREE.Mesh(o, fest()); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.scene.add(m); return m;
    };
    const hi = mk(r.A.g[0]), lo = mk(r.A.g[1]); hi.visible = r.nah; lo.visible = !r.nah; this.weg(r);
    r.lose = { hi, lo, x: r.x, z: r.z, dNah: r.dNah }; this.lose.push(r.lose); return r.lose;
  }
}
