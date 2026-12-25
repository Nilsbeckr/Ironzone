import * as THREE from 'three';
import { formPiece, FF, HAND_Y } from './body.js';
import { griff, neu, FINGER, DAUMEN, GRUND } from './griff.js';
import { schiesshand, stuetzhand } from './griffe.js';
import { handschuh, gummi } from './handstoff.js';

// Handschuh-Hände mit Fingergliedern für die Ego-Ansicht und die Killcam.
// Jede Hand umgreift einen gedachten Zylinder (Griff, Handschutz, Magazin): Achse = lokale Y-Achse der Hand (Zeigefinger oben), Handfläche auf der +X-Seite.
// Die Knochenlage rechnet griff.js (Finger schließen sich bis zur Berührung), die Form stammt aus tools/formen/figur/hand.mjs („ego“) und folgt per Skelett.
// Die linke Hand ist die gespiegelte rechte (Spiegelung der lokalen Z-Achse).

const _m = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const v3 = () => new THREE.Vector3(), _t = v3(), _u = v3(), _A = v3(), _B = v3(), _x = v3(), _y = v3(), _z = v3(), _qa = new THREE.Quaternion(), _qp = new THREE.Quaternion();
const NB = 17;   // 0 Mittelhand, 1 Stulpe, 2–13 Finger (je drei Glieder), 14–16 Daumen
const vec = (o, a) => o.set(a[0], a[1], a[2]);
const B0 = griff(neu(), ...GRUND);
/** Drehung der starren Mittelhand */
const palmQ = (g, out) => { vec(_x, g.nor); vec(_y, g.up); _z.crossVectors(_x, _y); _x.crossVectors(_y, _z); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };
const PQ0 = palmQ(B0, new THREE.Quaternion()).invert();
const KETTEN = (g) => [...g.F, g.T];   // Finger 0–3, Daumen 4
const DIR0 = KETTEN(B0).map((P) => [0, 1, 2].map((j) => new THREE.Vector3(P[j + 1][0] - P[j][0], P[j + 1][1] - P[j][1], P[j + 1][2] - P[j][2]).normalize()));
const FWD0 = vec(v3(), B0.fwd).negate();

const NAGEL0 = vec(new THREE.Vector3(), B0.D), DREH = [0.45, 0.85, 1], _n = v3(), _d = v3();

let GEO = null;
/** Netz der Handschuhhand mit Knochengewichten und Stoffkoordinaten je Ecke: aH = (Seite: + Handfläche / − Handrücken in mm, Weg ab Handgelenk in mm, Weg ab Fingerwurzel, Fingerkuppe) */
function gloveGeo() {
  if (GEO) return GEO;
  const K = KETTEN(B0).map((P) => P.map((p) => vec(v3(), p))), W = vec(v3(), B0.W), F = vec(v3(), B0.fwd), Up = vec(v3(), B0.up), N0 = vec(v3(), B0.nor), ab = v3(), n = v3(), p = v3(), ss = THREE.MathUtils.smoothstep;
  const Q = [...FINGER.map((f) => [f.q, f.q, f.q]), DAUMEN.q], strahl = [0, 1, 2, 3].map((i) => [W.clone().addScaledVector(F, 0.006).addScaledVector(Up, [0.013, 0.0055, -0.0035, -0.0115][i]), K[i][0]]);
  const ab2 = (A, B) => { ab.subVectors(B, A); const t = Math.max(0, Math.min(1, n.subVectors(p, A).dot(ab) / ab.lengthSq())); return n.copy(A).addScaledVector(ab, t).distanceTo(p); };
  const dn = K.map((P) => [0, 1, 2].map((j) => { const e = P[j + 1].clone().sub(P[j]).normalize(), l = new THREE.Vector3(0, 1, 0).addScaledVector(e, -e.y).normalize(), d = e.clone().cross(l), M = P[j].clone().lerp(P[j + 1], 0.5); if (d.x * M.x + d.z * M.z < 0) d.negate(); return d; }));
  const bis = K.map((P, i) => [0, 1, 2].map((j) => (j === 0 ? DIR0[i][0].clone().add(i < 4 ? F : DIR0[i][0]) : DIR0[i][j].clone().add(DIR0[i][j - 1])).normalize()));   // Teilungsebenen in den Gelenken
  const mk = (name) => {
    const g = FF.geo('hand', name), P = g.attributes.position, c = P.count, si = new Uint16Array(c * 4), sw = new Float32Array(c * 4), aH = new Float32Array(c * 4);
    for (let i = 0; i < c; i++) {
      p.fromBufferAttribute(P, i); const w = new Float32Array(NB), lW = n.subVectors(p, W).dot(F);
      const dP = Math.min(...strahl.map(([A, B]) => ab2(A, B) - 0.0125)), dK = K.map((k, f) => Math.min(...[0, 1, 2].map((j) => ab2(k[j], k[j + 1]) - Q[f][j])));
      // Anteil jeder Kette nach Nähe, innerhalb der Kette weicher Übergang an den Gelenkebenen
      const roh = [dP, ...dK].map((d) => ((Math.max(0, d) + 0.0018) / 0.01) ** -4), sum = roh.reduce((a, b) => a + b, 0); w[0] = roh[0] / sum;
      let seite = 0, lang = 0, kuppe = 0, ges = 0; const sP = n.subVectors(p, W).dot(N0) * 1000 + 1; seite += sP * w[0]; ges += w[0];
      for (let f = 0; f < 5; f++) {
        const a = roh[f + 1] / sum; if (a < 0.004) continue; const k = K[f], T = f === 4, br = T ? [0.016, 0.0095, 0.008] : [0.0095, 0.0075, 0.0065], s = [0, 1, 2].map((j) => ss(n.subVectors(p, k[j]).dot(bis[f][j]), -br[j], br[j]));
        const g0 = s[0], g1 = s[0] * s[1], g2 = g1 * s[2], o = 2 + f * 3; w[0] += a * (1 - g0); w[o] += a * (g0 - g1); w[o + 1] += a * (g1 - g2); w[o + 2] += a * g2;
        const j = g2 > 0.5 ? 2 : g1 > 0.5 ? 1 : 0, dl = dn[f][j], S = -n.subVectors(p, k[j]).dot(dl) * 1000 + 1.5; let l = n.subVectors(p, k[j]).dot(DIR0[f][j]); for (let q = 0; q < j; q++) l += (T ? DAUMEN : FINGER[f]).L[q]; const b = a * g0; seite += S * b + sP * a * (1 - g0); ges += a; lang += l * 1000 * b; kuppe += ((T ? DAUMEN : FINGER[f]).L.reduce((x, y) => x + y) - l) * 1000 * b + 90 * a * (1 - g0);
      }
      kuppe += 90 * w[0] * (roh[0] / sum); const cu = 1 - ss(lW, -0.016, 0.006); if (cu > 0) { for (let k = 0; k < NB; k++) w[k] *= 1 - cu; w[1] += cu; }
      const L = [...w].map((v, k) => [k, v]).sort((a, b) => b[1] - a[1]).slice(0, 3), t = L.reduce((a, l) => a + l[1], 0); L.forEach(([k, v], j) => { si[i * 4 + j] = k; sw[i * 4 + j] = v / t; }); si[i * 4 + 3] = L[0][0];   // drei Gewichte, der vierte Platz nennt den Hauptknochen (batchbody.js)
      aH[i * 4] = seite / ges; aH[i * 4 + 1] = lW * 1000; aH[i * 4 + 2] = lang; aH[i * 4 + 3] = kuppe;
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setAttribute('aH', new THREE.BufferAttribute(aH, 4)); return g;
  };
  return (GEO = [mk('ego'), mk('egoS')]);
}

export class Hand {
  /** side 1 = rechts, -1 = links; mats: { glove, trim } */
  constructor(side, mats) {
    this.side = side;
    this.root = new THREE.Group();                 // Lage: Mitte des umgriffenen Zylinders, Achsen wie oben
    this.inner = new THREE.Group(); this.inner.scale.z = side < 0 ? -1 : 1; this.root.add(this.inner);
    this.bones = Array.from({ length: NB }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; this.inner.add(b); return b; });
    const sk = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4())), [g, s] = gloveGeo();
    for (const [geo, m] of [[g, mats.glove], [s, mats.trim]]) { const o = new THREE.SkinnedMesh(geo, m); o.frustumCulled = false; o.castShadow = false; o.bind(sk, new THREE.Matrix4()); this.inner.add(o); }
    this.J = neu(); this.R = Array.from({ length: NB }, () => new THREE.Quaternion());
    this.wristL = new THREE.Vector3(); this.knL = new THREE.Vector3();             // Handgelenk und Mitte der Fingerwurzeln (lokal) – Ziel für den Unterarm
    this.r = 0.02;
    this.pose(0.02);
  }

  _set(k, q, A, A0) { _u.set(A0[0], A0[1], A0[2]).applyQuaternion(q); this.bones[k].matrix.makeRotationFromQuaternion(q).setPosition(A[0] - _u.x, A[1] - _u.y, A[2] - _u.z); }
  /** Griffhaltung einnehmen; opt siehe griff() in griff.js */
  pose(r, opt) {
    this.r = r; const J = griff(this.J, r, opt), R = this.R; palmQ(J, R[0]).multiply(PQ0); this._set(0, R[0], J.K, B0.K); this._set(1, R[1].copy(R[0]), J.W, B0.W);
    for (let i = 0; i < 5; i++) { const P = i < 4 ? J.F[i] : J.T, P0 = i < 4 ? B0.F[i] : B0.T; let v = R[0];
      for (let j = 0; j < 3; j++) { const k = 2 + i * 3 + j, q = R[k].copy(v), A = P[j], B = P[j + 1]; _t.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize(); _u.copy(DIR0[i][j]).applyQuaternion(q); q.premultiply(_qa.setFromUnitVectors(_u, _t));
        if (i === 4) { _n.copy(NAGEL0).applyQuaternion(q); _n.addScaledVector(_t, -_n.dot(_t)); vec(_d, J.D); _d.addScaledVector(_t, -_d.dot(_t)); if (_n.lengthSq() > 0.02 && _d.lengthSq() > 0.02) { const w = Math.atan2(_u.crossVectors(_n, _d).dot(_t), _n.dot(_d)); q.premultiply(_qa.setFromAxisAngle(_t, w * DREH[j])); } }   // Daumen dreht sich um seine Längsachse: Nagel zeigt vom Griff weg
        this._set(k, q, A, P0[j]); v = q; } }
    vec(this.wristL, J.W); vec(this.knL, J.K); if (this.side < 0) { this.wristL.z *= -1; this.knL.z *= -1; }   // Spiegelung der inneren Gruppe
  }
  /** Stulpe biegt sich zum Unterarm: f = Richtung Handgelenk -> Ellbogen im Koordinatensystem des Elternobjekts */
  bend(f) {
    _B.copy(f).applyQuaternion(_qp.copy(this.root.quaternion).invert()); if (this.side < 0) _B.z *= -1;
    const q = this.R[1].copy(this.R[0]); _A.copy(FWD0).applyQuaternion(q); _B.lerp(_A, 0.25).normalize(); q.premultiply(_qa.setFromUnitVectors(_A, _B)); this._set(1, q, this.J.W, B0.W);
  }

  /** Hand in der Welt (bzw. im Kameraraum) ablegen: Ursprung = Zylindermitte, x = Richtung zur Handfläche, y = Zylinderachse (Zeigefingerseite) */
  place(origin, x, y) {
    _b.copy(y).normalize(); _a.copy(x).addScaledVector(_b, -x.dot(_b)).normalize(); _c.crossVectors(_a, _b);
    _m.makeBasis(_a, _b, _c); this.root.quaternion.setFromRotationMatrix(_m); this.root.position.copy(origin);
  }
  /** Lage direkt setzen (Ursprung, Drehung) */
  setFrame(origin, quat) { this.root.position.copy(origin); this.root.quaternion.copy(quat); }
  /** Handgelenk im Koordinatensystem des Elternobjekts */
  wrist(out) { this.root.updateMatrix(); return out.copy(this.wristL).applyMatrix4(this.root.matrix); }
}

/** Unterarm im gemodelten Ärmel (Falten, Bündchen mit Klettlasche, Ellbogenschutz); links mit Uhr */
export function foreArm(side, sleeve, mats) {
  const g = new THREE.Group(), o = { mir: side < 0 }, add = (n, m, uv) => { const e = new THREE.Mesh(formPiece('glieder', n, false, { ...o, ...uv }), m); e.castShadow = false; g.add(e); return e; };
  add('unterarmE', sleeve, { uv: 'zyl' }); add('lascheE', sleeve, { uv: 'zyl' }); add('ellbogen', mats.trim); return g;
}
/** Unterarm vom Handgelenk W in Richtung f (zum Ellbogen) legen, pole = Seite, zu der der Ellbogen zeigt */
export function layFore(g, W, f, pole) {
  _c.copy(pole).addScaledVector(f, -pole.dot(f)).normalize(); _a.crossVectors(f, _c); g.quaternion.setFromRotationMatrix(_m.makeBasis(_a, f, _c)); g.position.copy(W).addScaledVector(f, -HAND_Y);
}

export function gloveMaterials() { return { glove: handschuh(), trim: gummi() }; }

// --- Griffstellen an den Waffen (im Koordinatensystem der Waffe), Maße in griffe.js ---
/** Messer in der Faust (Soldaten von außen; Ego-Ansicht: nahkampf.js): Griffachse y zeigt zur Klinge, die Handfläche liegt rechts am Griff, die Schneide zeigt vom Unterarm weg */
export const KNIFE_FRAME = { y: [0, 0, -1], x: [1, 0, 0], o: -0.004, thumb: 0, thumbUp: 0.02, dq: 0.015 };
const rahmen = (F) => ({ ...F, o: new THREE.Vector3(...F.o), x: new THREE.Vector3(...F.x), y: new THREE.Vector3(...F.y), free: F.free && new THREE.Vector3(...F.free) });
/** Schießhand am Pistolengriff: Griffachse und Dicke nach Maß, Zeigefinger am Abzug */
export function rightFrame(ud, model) {
  if (model === 'knife') { const K = KNIFE_FRAME, y = new THREE.Vector3(...K.y).normalize(); return { o: ud.grip.clone().addScaledVector(y, K.o), x: new THREE.Vector3(...K.x), y, thumb: K.thumb, thumbUp: K.thumbUp, dq: K.dq, r: 0.0128, drop: 0.08, index: 1 }; }
  return rahmen(schiesshand(ud.model, model));
}
/** Stützhand: unter dem Handschutz (Daumen links, Finger rechts hoch), Senkrechtgriff oder um die Schießhand; p = Griffstelle, wenn sie vom Vorderschaft abweicht (Pumpen) */
export const leftFrame = (ud, model, p = ud.fore) => { const F = rahmen(stuetzhand(ud.model, model, ud.fore.toArray(), ud.foreKind === 'griff' || ud.foreKind === 'trag')); if (p !== ud.fore) F.o.add(p).sub(ud.fore); return F; };
/** Einstellungen eines Rahmens für Hand.pose */
export const haltung = (F, mehr) => ({ curl: F.curl, index: F.index, drop: F.drop, tief: F.tief, phi: F.phi, vor: F.vor, dq: F.dq, thumb: F.thumb, thumbUp: F.thumbUp, abzug: F.abzug, schub: F.schub, hoch: F.hoch, wand: F.wand, wandR: F.wandR, wandS: F.wandS, kasten: F.kasten, ...mehr });
/** Drehung (Quaternion) aus Handflächen- und Achsrichtung */
export function frameQuat(x, y, out = new THREE.Quaternion()) {
  _b.copy(y).normalize(); _a.copy(x).addScaledVector(_b, -x.dot(_b)).normalize(); _c.crossVectors(_a, _b);
  return out.setFromRotationMatrix(_m.makeBasis(_a, _b, _c));
}
