import * as THREE from 'three';
import { G } from '../core/context.js';
import { gauss, rand } from '../core/utils.js';

// Patronenhülsen je Kaliber: Drehkörper nach Maßtabellen (Boden mit Zündhütchen und Schlagbolzendelle, Rand, Auszieherrille,
// Körper, Schulter, Hals, offener Mund mit Pulverschmauch), dazu Auswurf je Waffe (Richtung, Tempo, Drehung) und
// eine kleine Starrkörper-Physik in der Welt (aufprallen, springen, auf die Seite fallen, ausrollen).

/** Maße in Metern. rim = Randradius, rimH = Randhöhe, groove = Rillenradius (0: Randhülse ohne Rille), base = Radius über der Rille,
 *  sh = Radius an der Schulter, shY = Höhe der Schulter, neckY = Halsbeginn, neck = Halsradius, L = Länge, wall = Wandstärke am Mund */
export const CAL = {
  '556': { L: 0.0447, rim: 0.00480, rimH: 0.00114, groove: 0.00410, base: 0.00479, sh: 0.00450, shY: 0.0365, neckY: 0.0396, neck: 0.00321, wall: 0.00030, mat: 'brass', primer: 0.00265 },
  '762': { L: 0.0512, rim: 0.00601, rimH: 0.00137, groove: 0.00513, base: 0.00597, sh: 0.00577, shY: 0.0396, neckY: 0.0435, neck: 0.00436, wall: 0.00035, mat: 'brass', primer: 0.00265 },
  '338': { L: 0.0693, rim: 0.00747, rimH: 0.00152, groove: 0.00640, base: 0.00746, sh: 0.00691, shY: 0.0549, neckY: 0.0610, neck: 0.00470, wall: 0.00038, mat: 'brass', primer: 0.00265 },
  '762x39': { L: 0.0386, rim: 0.00567, rimH: 0.00150, groove: 0.00478, base: 0.00561, sh: 0.00503, shY: 0.0303, neckY: 0.0321, neck: 0.00432, wall: 0.00035, mat: 'steel', primer: 0.00270 },
  '9x39': { L: 0.0385, rim: 0.00567, rimH: 0.00150, groove: 0.00478, base: 0.00561, sh: 0.00520, shY: 0.0305, neckY: 0.0318, neck: 0.00513, wall: 0.00035, mat: 'steel', primer: 0.00270 },
  '127': { L: 0.0991, rim: 0.01020, rimH: 0.00210, groove: 0.00850, base: 0.01004, sh: 0.00902, shY: 0.0764, neckY: 0.0838, neck: 0.00700, wall: 0.00055, mat: 'brass', primer: 0.00440 },
  '9mm': { L: 0.01915, rim: 0.00498, rimH: 0.00127, groove: 0.00420, base: 0.00496, sh: 0.00483, shY: 0.0190, neckY: 0.0190, neck: 0.00483, wall: 0.00030, mat: 'brass', primer: 0.00220 },
  '50ae': { L: 0.0326, rim: 0.00653, rimH: 0.0013, groove: 0.0057, base: 0.00694, sh: 0.00686, shY: 0.0326, neckY: 0.0326, neck: 0.00686, wall: 0.0004, mat: 'brass', primer: 0.0026 },
  '57': { L: 0.0289, rim: 0.0039, rimH: 0.0011, groove: 0.00335, base: 0.00397, sh: 0.0039, shY: 0.0221, neckY: 0.0236, neck: 0.00316, wall: 0.0003, mat: 'brass', primer: 0.0022 },
  '357': { L: 0.0330, rim: 0.00559, rimH: 0.00152, groove: 0, base: 0.00481, sh: 0.00479, shY: 0.0329, neckY: 0.0329, neck: 0.00479, wall: 0.00030, mat: 'nickel', primer: 0.00220 },
  'slug': { L: 0.0700, rim: 0.01135, rimH: 0.00150, groove: 0, base: 0.01015, sh: 0.01010, shY: 0.0698, neckY: 0.0698, neck: 0.01030, wall: 0.00070, mat: 'brass', primer: 0.00310, hull: 0.0125 },
  'buck': { L: 0.0700, rim: 0.01135, rimH: 0.00150, groove: 0, base: 0.01015, sh: 0.01010, shY: 0.0698, neckY: 0.0698, neck: 0.01030, wall: 0.00070, mat: 'brass', primer: 0.00310, hull: 0.0125 },
};
const calOf = (ammo) => CAL[ammo] ? ammo : '556';

/** Außen- und Innenkontur (r, y) vom Bodenmittelpunkt bis zur Achse im Inneren; ty: 0 Boden, 1 Körper, 2 Mund/Schmauch, 3 innen, 4 Zündhütchen */
function profile(c) {
  const P = [], add = (r, y, t) => P.push([Math.max(0, r), y, t]);
  const pr = c.primer, dent = Math.min(0.0004, pr * 0.15);
  add(0, dent, 4); add(pr * 0.28, dent * 0.6, 4); add(pr * 0.42, 0.00008, 4); add(pr, 0.00004, 4);   // Schlagbolzendelle im Zündhütchen
  add(pr + 0.00012, 0.00025, 0); add(pr + 0.00028, 0, 0);                                          // Ringfuge ums Zündhütchen
  add(c.rim - 0.0004, 0, 0); add(c.rim, 0.00035, 0); add(c.rim, c.rimH - 0.0002, 0); add(c.rim - 0.00025, c.rimH, 0);   // Rand mit Fase
  if (c.groove) {   // Auszieherrille mit schrägem Übergang zum Körper
    add(c.groove, c.rimH + 0.0001, 0); add(c.groove, c.rimH + 0.0009, 0); add(c.base, c.rimH + 0.0021, 1);
  } else { add(c.base, c.rimH + 0.00005, 1); }
  if (c.hull) add(c.base, c.hull, 1);                                   // Messingkopf der Schrotpatrone
  add(c.sh, c.shY, 1);
  if (c.neckY > c.shY + 0.0002) { add(c.neck + (c.sh - c.neck) * 0.15, c.shY + (c.neckY - c.shY) * 0.85, 1); add(c.neck, c.neckY, 1); }
  add(c.neck, c.L - 0.0004, 2); add(c.neck - c.wall * 0.3, c.L, 2);                 // Mund mit leichter Abrundung
  const ir = c.neck - c.wall;
  add(ir, c.L - 0.0002, 3); add(ir, c.L - Math.max(0.004, (c.L - c.neckY) * 0.9), 3); add(ir * 0.6, c.L * 0.45, 3); add(0, c.L * 0.42, 3);
  return P;
}

const _col = { 0: [0.92, 0.9, 0.86], 1: [1, 1, 1], 2: [0.62, 0.5, 0.42], 3: [0.18, 0.15, 0.13], 4: [1.12, 1.08, 1.02] };
const geoCache = new Map();
/** Geometrien einer Hülse (Achse +Y, Boden bei y=0, Mund oben): [{ geo, mat }] (Schrotpatrone: Messingkopf + Kunststoffhülse) */
export function caseParts(ammo, seg = 24) {
  ammo = calOf(ammo); const key = ammo + ':' + seg;
  if (geoCache.has(key)) return geoCache.get(key);
  const c = CAL[ammo], P = profile(c), out = [];
  const make = (pts, mat) => {
    const geo = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    const n = geo.attributes.position.count, colA = new Float32Array(n * 3), per = pts.length;
    for (let i = 0; i < n; i++) {
      const j = i % per, t = pts[j][2], y = pts[j][1];
      let cc = _col[t];
      if (t === 1 && y > c.neckY - 0.003 && mat !== 'hull') { const k = Math.min(1, (y - (c.neckY - 0.003)) / 0.004); cc = [1 - k * 0.3, 1 - k * 0.4, 1 - k * 0.48]; }   // Schmauch zieht sich vom Mund nach unten
      colA.set(cc, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colA, 3));
    out.push({ geo, mat });
  };
  if (c.hull) {
    const k = P.findIndex(([, y, t]) => t === 1 && y >= c.hull - 1e-6);
    make(P.slice(0, k + 1), 'brass');
    make([[c.base - 0.0003, c.hull - 0.0004, 1], ...P.slice(k)].map(([r, y, t]) => [t === 1 ? r - 0.0002 : r, y, t]), 'hull');
  } else make(P, c.mat);
  geoCache.set(key, out);
  return out;
}

const MAT_DEF = {
  brass: { color: 0xc9a457, metalness: 1, roughness: 0.3 },
  steel: { color: 0x5f604a, metalness: 0.55, roughness: 0.42 },   // lackierte Stahlhülse (7,62×39)
  nickel: { color: 0xc4c2bb, metalness: 1, roughness: 0.22 },
  hull: { color: 0x8a1c17, metalness: 0, roughness: 0.55 },       // Kunststoffhülse der Schrotpatrone
};
const matCache = new Map();
/** Werkstoffe; world=true für die Welt (Nebel), false für die Ego-Ansicht */
export function caseMat(name, world) {
  const key = name + (world ? ':w' : ':v');
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ ...MAT_DEF[name], vertexColors: true, fog: world }));
  return matCache.get(key);
}
/** Mesh(es) einer Hülse für die Ego-Ansicht */
export function caseMesh(ammo) {
  const parts = caseParts(ammo, 22);
  if (parts.length === 1) return new THREE.Mesh(parts[0].geo, caseMat(parts[0].mat, false));
  const g = new THREE.Group(); for (const p of parts) g.add(new THREE.Mesh(p.geo, caseMat(p.mat, false))); return g;
}

/** Auswurf je Waffe (Richtung im Waffen-System: +x rechts, +y oben, +z hinten), Tempo (m/s), Drehrate (rad/s) */
export const EJECT = {
  rifle: { dir: [1, 0.42, 0.18], v: [3.2, 4.4], spin: [110, 170] },    // AR-Verschluss: nach rechts, leicht nach hinten
  dmr: { dir: [1, 0.38, 0.1], v: [3.6, 5.0], spin: [100, 150] },
  ak: { dir: [1, 0.32, -0.42], v: [4.5, 6.2], spin: [90, 140] },        // kräftig schräg nach vorn rechts
  battle: { dir: [1, 0.45, -0.32], v: [6.0, 8.0], spin: [120, 180] },   // Rollenverschluss: schleudert weit
  smg: { dir: [1, 0.55, -0.1], v: [3.0, 4.4], spin: [120, 180] },
  bullpup: { dir: [1, 0.28, 0.22], v: [3.0, 4.0], spin: [100, 150] },
  lmg: { dir: [0.12, -1, 0.06], v: [1.4, 2.4], spin: [40, 80] },       // MG: Hülsen fallen nach unten aus dem Gehäuse
  pistol: { dir: [1, 0.95, 0.35], v: [2.6, 3.6], spin: [120, 190] },   // Schlitten: hoch und nach hinten rechts über die Schulter
  sniper: { dir: [1, 0.35, 0.3], v: [1.2, 2.0], spin: [25, 50] },      // von Hand repetiert: fällt langsam heraus
  amr: { dir: [1, 0.35, 0], v: [4.0, 5.5], spin: [60, 100] },
  minigun: { dir: [0.35, -1, 0.1], v: [2.2, 3.4], spin: [50, 100] },
  unten: { dir: [0.06, -1, 0.1], v: [1.8, 2.8], spin: [60, 110] },    // Auswurf nach unten durch den Schaft
  shotgun: { dir: [1, 0.5, 0.1], v: [1.8, 2.7], spin: [30, 60] },
};
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _a = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0), MOUTH_FWD = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);   // +Y (Mund) -> -Z (nach vorn)

/** Startzustand eines Auswurfs relativ zur Waffe: Geschwindigkeit, Lage (Mund nach vorn), Drehachse vor allem senkrecht (Hülse kippt um den Auswerfer) */
export function ejectState(model, gunQuat, outVel, outQuat, outAng) {
  const E = EJECT[model] || EJECT.rifle;
  outVel.set(E.dir[0] + gauss() * 0.08, E.dir[1] + gauss() * 0.1, E.dir[2] + gauss() * 0.1).normalize().multiplyScalar(rand(E.v[0], E.v[1])).applyQuaternion(gunQuat);
  outQuat.copy(gunQuat).multiply(MOUTH_FWD);
  const s = rand(E.spin[0], E.spin[1]);
  outAng.set(gauss() * s * 0.12, -s, gauss() * s * 0.15).applyQuaternion(gunQuat);   // -y: Mund schwenkt nach rechts aus
  return E;
}
/** Lage um Winkelgeschwindigkeit ω (Welt-/Kameraraum) weiterdrehen */
export function spin(q, w, dt) {
  const a = w.length() * dt; if (a < 1e-6) return;
  _q.setFromAxisAngle(_a.copy(w).divideScalar(w.length()), a); q.premultiply(_q);
}

/** Hülsen in der Welt: ein InstancedMesh je Kaliber und Werkstoff */
export class WorldCasings {
  constructor(scene) {
    this.scene = scene; this.list = []; this.meshes = new Map(); this.CAP = 220;
  }
  _meshes(ammo) {
    if (!this.meshes.has(ammo)) {
      const ms = caseParts(ammo, 10).map((p) => {
        const m = new THREE.InstancedMesh(p.geo, caseMat(p.mat, true), 90);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.castShadow = true; m.visible = false; this.scene.add(m);
        return m;
      });
      this.meshes.set(ammo, ms);
    }
    return this.meshes.get(ammo);
  }
  add(pos, vel, ammo = '556', quat = null, ang = null) {
    if (typeof ammo === 'boolean') ammo = ammo ? '762' : '556';
    ammo = calOf(ammo); this._meshes(ammo);
    if (this.list.length >= this.CAP) this.list.shift();
    const q = quat ? quat.clone() : new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)));
    const w = ang ? ang.clone() : new THREE.Vector3(gauss() * 20, gauss() * 60, gauss() * 20);
    const c = CAL[ammo];
    this.list.push({ p: pos.clone(), v: vel.clone(), q, w, ammo, life: 20, bounced: 0, rest: false, roll: 0, r: c.base, L: c.L });
  }
  update(dt) {
    const W = G.world;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i]; c.life -= dt;
      if (c.life <= 0) { this.list.splice(i, 1); continue; }
      if (c.rest) {
        if (c.roll > 0.02) {   // auf der Seite liegend ausrollen (senkrecht zur Hülsenachse)
          const ax = _a.set(0, 1, 0).applyQuaternion(c.q); ax.y = 0; ax.normalize();
          const d = _v.set(-ax.z, 0, ax.x).multiplyScalar(c.rollDir);
          c.p.addScaledVector(d, c.roll * dt); spin(c.q, _w.copy(ax).multiplyScalar(-c.rollDir * c.roll / c.r), dt);
          c.roll *= Math.exp(-dt * 3.2);
        }
        continue;
      }
      c.v.y -= 9.81 * dt; c.v.multiplyScalar(1 - 0.25 * dt);   // etwas Luftwiderstand
      c.p.addScaledVector(c.v, dt); spin(c.q, c.w, dt);
      const g = W ? W.groundHeight(c.p.x, c.p.z, c.p.y + 0.1, 0) : 0;
      if (c.p.y < g + c.r) {
        c.p.y = g + c.r;
        const sp = Math.hypot(c.v.x, c.v.z);
        c.v.y = Math.abs(c.v.y) * rand(0.2, 0.38); c.v.x *= 0.5; c.v.z *= 0.5;
        // Aufprall auf Boden oder Kante: Drehung bricht ab und wechselt die Achse
        c.w.multiplyScalar(0.45).add(_w.set(gauss(), gauss(), gauss()).multiplyScalar(6 + sp * 8));
        c.bounced++;
        if (c.bounced === 1 && G.audio) G.audio.casing(c.p.x, c.p.y, c.p.z, c.ammo);
        if (c.bounced >= 3 || c.v.y < 0.25) {
          // liegt auf der Seite: Achse waagerecht, behält ihre Richtung
          const ax = _a.set(0, 1, 0).applyQuaternion(c.q); ax.y *= 0.05; ax.normalize();
          c.q.setFromUnitVectors(Y, ax); spin(c.q, _w.copy(ax).multiplyScalar(1), rand(0, 6.28));
          c.rest = true; c.roll = Math.min(1.2, sp * 0.5 + 0.1); c.rollDir = Math.random() < 0.5 ? -1 : 1; c.p.y = g + c.r;
          if (G.audio && c.bounced > 1) G.audio.casing(c.p.x, c.p.y, c.p.z, c.ammo, c.bounced);
        }
      }
    }
    // zeichnen
    const counts = new Map();
    for (const c of this.list) {
      const ms = this.meshes.get(c.ammo); let n = counts.get(c.ammo) || 0;
      if (n >= 90) continue;
      // Ursprung der Geometrie ist der Boden: um die halbe Länge zur Mitte versetzt zeichnen
      _v.set(0, -c.L / 2, 0).applyQuaternion(c.q).add(c.p);
      _M.compose(_v, c.q, _S);
      for (const m of ms) m.setMatrixAt(n, _M);
      counts.set(c.ammo, n + 1);
    }
    for (const [ammo, ms] of this.meshes) { const n = counts.get(ammo) || 0; for (const m of ms) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; } }
  }
}
const _M = new THREE.Matrix4(), _S = new THREE.Vector3(1, 1, 1);
