import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Handschuh-Hände mit Fingergliedern für die Ego-Ansicht und die Killcam.
// Jede Hand umgreift einen gedachten Zylinder (Griff, Handschutz, Magazin): Achse = lokale Y-Achse der Hand (Zeigefinger oben),
// Handfläche auf der +X-Seite. Finger und Handfläche werden als Gliederketten in der Schnittebene um den Zylinder gelegt –
// jedes Glied ist eine Sehne des Kreises mit Radius r + Fingerdicke, so umschließen die Finger jeden Durchmesser passend.
// Großer Radius = offene, flache Hand. Die linke Hand ist die gespiegelte rechte (Spiegelung der lokalen Z-Achse).

// Maße eines mittelgroßen Männer-Handschuhs (m): Länge der drei Glieder, Dicke, Höhe auf der Zylinderachse
const FINGERS = [
  { L: [0.046, 0.027, 0.022], r: 0.0098, y: 0.027 },   // Zeigefinger
  { L: [0.050, 0.031, 0.023], r: 0.0102, y: 0.008 },   // Mittelfinger
  { L: [0.047, 0.029, 0.022], r: 0.0096, y: -0.011 },  // Ringfinger
  { L: [0.037, 0.022, 0.020], r: 0.0086, y: -0.029 },  // kleiner Finger
];
const THUMB = { L: [0.040, 0.033, 0.027], r: [0.0135, 0.0115, 0.0108] };
const PALM = { L: [0.034, 0.032, 0.03], w: 0.086, t: 0.024 };
const PHI0 = 0.26;   // Fingergrundgelenke etwas vor der Handflächenmitte (rad, von +X Richtung -Z)

const _m = new THREE.Matrix4(), _e = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
// Richtung in der Schnittebene (x, z) für den Kurswinkel h: h = 0 zeigt nach -Z (vorn), wachsender Winkel dreht zur Zylindermitte hin (-X)
const dirH = (h, out) => out.set(-Math.sin(h), 0, -Math.cos(h));
const onCircle = (R, phi, y, out) => out.set(R * Math.cos(phi), y, -R * Math.sin(phi));

export class Hand {
  /** side 1 = rechts, -1 = links; mats: { glove, trim, pad } */
  constructor(side, mats) {
    this.side = side;
    this.root = new THREE.Group();                 // Lage: Mitte des umgriffenen Zylinders, Achsen wie oben
    this.inner = new THREE.Group(); this.inner.scale.z = side < 0 ? -1 : 1; this.root.add(this.inner);
    const cap = (r, L) => new THREE.CapsuleGeometry(r, L, 4, 10);
    const add = (g, m) => { const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; o.castShadow = false; this.inner.add(o); return o; };
    this.fingers = FINGERS.map((f, i) => f.L.map((L, j) => add(cap(f.r * (1 - j * 0.07), L), mats.glove)));
    this.thumb = THUMB.L.map((L, j) => add(cap(THUMB.r[j], L), mats.glove));
    this.palm = PALM.L.map((L, j) => add(new RoundedBoxGeometry(PALM.t * (1 - j * 0.04), PALM.w * (1 - j * 0.06), L + 0.012, 4, 0.0112), mats.glove));
    // Handschuh-Details: Knöchelschutz (Gummi) über den Grundgelenken, gepolsterte Fingerrücken, Handrückenblende, Klettband am Gelenk
    this.knuckle = add(new RoundedBoxGeometry(0.0085, 0.074, 0.024, 3, 0.0035), mats.trim);
    this.back = add(new RoundedBoxGeometry(0.006, 0.06, 0.034, 3, 0.0025), mats.trim);
    this.pads = FINGERS.map((f) => add(new RoundedBoxGeometry(0.005, f.r * 1.5, f.L[0] * 0.55, 2, 0.002), mats.trim));
    this.thumbPad = add(new RoundedBoxGeometry(0.005, 0.016, 0.022, 2, 0.002), mats.trim);
    this.palmPatch = add(new RoundedBoxGeometry(0.004, 0.07, 0.05, 2, 0.0018), mats.pad);
    this.wristL = new THREE.Vector3();             // Handgelenk (lokal) – Ziel für den Unterarm
    this.r = 0.02;
    this.pose(0.02);
  }

  /** Glied als Kapsel von A nach B (lokal) legen */
  _seg(mesh, A, B) {
    _a.subVectors(B, A); const len = _a.length();
    _q.setFromUnitVectors(UP, _a.divideScalar(len || 1));
    mesh.matrix.compose(_b.addVectors(A, B).multiplyScalar(0.5), _q, _c.set(1, 1, 1));
  }
  /** Quader mit Dicke entlang der Normalen n, Breite entlang Y, Länge entlang d */
  _plate(mesh, P, d, n, out = 0) {
    _c.crossVectors(UP, d).normalize();             // Dickenrichtung (in der Schnittebene, senkrecht zu d)
    if (_c.dot(n) < 0) _c.negate();
    _d.copy(P).addScaledVector(_c, out);
    _e.crossVectors(d, _c).normalize();              // senkrecht zu d (Glied darf aus der Schnittebene kippen)
    _m.makeBasis(_c, _e, d); mesh.matrix.copy(_m).setPosition(_d);
  }

  /** Griffhaltung: r = Radius des umgriffenen Zylinders (m), opt.index = Krümmung des Zeigefingers (0 gestreckt … 1 voll), opt.curl = Gesamtkrümmung */
  pose(r, opt = {}) {
    this.r = r;
    const idx = opt.index ?? 1, curlAll = opt.curl ?? 1, spread = opt.spread ?? 0;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), d = new THREE.Vector3();
    // Finger: Kette ab dem Grundgelenk, jedes Glied eine Sehne um den Kreis
    FINGERS.forEach((f, i) => {
      const R = r + f.r * 1.08, k = (i === 0 ? idx : 1) * curlAll;
      let h = PHI0 - spread * (i - 1.5) * 0.04;
      onCircle(r + 0.0125, PHI0, f.y, A); A.y = f.y;
      let total = 0;
      f.L.forEach((L, j) => {
        let D = 2 * Math.asin(Math.min(1, L / (2 * R))) * k;
        D = Math.min(D, 1.75, 4.3 - total); total += D;   // Gelenkgrenzen, Fingerspitzen nicht durch die Handfläche
        h += D / 2; B.copy(A).addScaledVector(dirH(h, d), L); B.y = f.y - j * 0.0015;
        this._seg(this.fingers[i][j], A, B);
        if (j === 0) this._padOut(this.pads[i], A, B, f.r);
        h += D / 2; A.copy(B);
      });
    });
    // Handfläche: vom Grundgelenk rückwärts (um die Rückseite des Griffs), Biegung begrenzt – die Mittelhand ist fast starr
    const Rp = r + PALM.t / 2, drop = opt.palmDrop ?? 0;   // palmDrop: Handballen tiefer als die Fingerwurzeln (Pistolengriff: Handgelenk unter der Visierlinie)
    let h = PHI0 + Math.PI; onCircle(Rp, PHI0, 0, A); A.y = -0.001;
    const joints = [A.clone()];
    PALM.L.forEach((L, j) => {
      const D = Math.min(2 * Math.asin(Math.min(1, L / (2 * Rp))), opt.palmBend ?? 0.2);   // Mittelhand biegt sich kaum
      h -= D / 2; B.copy(A).addScaledVector(dirH(h, d), L); B.y = A.y - drop * L;
      _a.subVectors(B, A).normalize();
      const mid = new THREE.Vector3().addVectors(A, B).multiplyScalar(0.5);
      this._plate(this.palm[j], mid, _a.clone(), mid.clone().setY(0));
      if (j === 0) { this._plate(this.knuckle, mid.clone().addScaledVector(_a, -0.006), _a.clone(), mid.clone().setY(0), PALM.t / 2 + 0.002); }
      if (j === 1) { this._plate(this.back, mid, _a.clone(), mid.clone().setY(0), PALM.t / 2 + 0.0015); this._plate(this.palmPatch, mid, _a.clone(), mid.clone().setY(0).negate(), PALM.t / 2 + 0.0008); }
      h -= D / 2; A.copy(B); joints.push(A.clone());
    });
    // Handgelenk: hinter dem Handballen, leicht zur Handrückenseite
    _a.subVectors(joints[3], joints[2]).normalize();
    this.wristL.copy(joints[3]).addScaledVector(_a, 0.02); this.wristL.y -= 0.004;
    if (this.side < 0) this.wristL.z *= -1;           // Spiegelung der inneren Gruppe
    // Daumen: beim Umgreifen läuft er von der Daumenwurzel weiter um den Griff (Gegenrichtung der Finger), offen zeigt er schräg nach vorn oben
    const f = opt.thumb ?? THREE.MathUtils.smoothstep(r, 0.04, 0.14);
    const base = joints[2].clone().lerp(joints[1], 0.35); base.y = 0.03;
    const Rt = r + 0.013;
    const grasp = [base.clone()], open = [base.clone()];
    let ht = h + 0.25 * curlAll; const P = base.clone();
    THUMB.L.forEach((L, j) => {
      const D = Math.min(2 * Math.asin(Math.min(1, L / (2 * Rt))), 1.25) * curlAll;
      ht -= D / 2; P.addScaledVector(dirH(ht, d), L); P.y = 0.03 + j * 0.002; ht -= D / 2; grasp.push(P.clone());
    });
    const fwd = dirH(PHI0, new THREE.Vector3()), od = fwd.clone().multiplyScalar(0.55).add(new THREE.Vector3(0, opt.thumbUp ?? 0.8, 0)).addScaledVector(onCircle(1, PHI0, 0, new THREE.Vector3()), 0.22).normalize();
    const Q = base.clone();
    THUMB.L.forEach((L, j) => { od.applyAxisAngle(UP, 0.12 * curlAll); Q.addScaledVector(od, L); open.push(Q.clone()); });
    for (let j = 0; j < 3; j++) {
      const p0 = grasp[j].clone().lerp(open[j], f), p1 = grasp[j + 1].clone().lerp(open[j + 1], f);
      this._seg(this.thumb[j], p0, p1);
      if (j === 1) this._padOut(this.thumbPad, p0, p1, THUMB.r[1]);
    }
  }
  /** Polster auf dem Rücken eines Glieds (außen, von der Zylinderachse weg) */
  _padOut(mesh, A, B, r) {
    const d = _a.subVectors(B, A).normalize().clone(), mid = new THREE.Vector3().addVectors(A, B).multiplyScalar(0.5);
    const out = mid.clone().setY(0);
    this._plate(mesh, mid, d, out, r + 0.0012);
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

export function gloveMaterials(clothNormal) {
  const glove = new THREE.MeshStandardMaterial({ color: 0x2b2926, roughness: 0.8 });
  if (clothNormal) { const n = clothNormal.clone(); n.repeat.set(6, 6); n.needsUpdate = true; glove.normalMap = n; glove.normalScale = new THREE.Vector2(0.45, 0.45); }
  return {
    glove,
    trim: new THREE.MeshStandardMaterial({ color: 0x1b1c1a, roughness: 0.55 }),     // Gummi-/TPR-Protektoren
    pad: new THREE.MeshStandardMaterial({ color: 0x3d342a, roughness: 0.95 }),      // Wildleder-Handfläche
  };
}

// --- Griffstellen an den Waffen (im Koordinatensystem der Waffe) ---
const HG_R = { rpg: 0.024, law: 0.05, rifle: 0.026, dmr: 0.03, ak: 0.024, smg: 0.022, battle: 0.025, lmg: 0.03, sniper: 0.027, amr: 0.03, bullpup: 0.024, shotgun: 0.025 };
const LOW_SIGHT = { ak: 1.2, battle: 1.3, shotgun: 1.7, smg: 1 };   // wie dicht die Visierlinie über dem Vorderschaft liegt (größer = Stützhand weiter nach unten gedreht)
const tilt = (m) => (m === 'pistol' ? 0.38 : m === 'revolver' ? 0.3 : m === 'ak' ? 0.3 : 0.34);
/** Schießhand am Pistolengriff: Achse mit dem Griffwinkel nach vorn geneigt, Handfläche rechts */
/** Messer im Hammergriff: Griffachse y (zur Klinge), Fingerwurzeln x; das Handgelenk liegt unter dem Griff, der Unterarm läuft nach unten aus dem Bild */
export const KNIFE_FRAME = { y: [0, 0.22, -0.975], x: [-1, 0, 0], o: -0.006, thumb: 0.75, thumbUp: 0.35 };
export function rightFrame(ud, model) {
  // Messer im Hammergriff: Griffachse nach vorn (Klinge oben aus der Faust), Zeigefinger umschließt den Griff
  if (model === 'knife') { const K = KNIFE_FRAME, y = new THREE.Vector3(...K.y).normalize(); return { o: ud.grip.clone().addScaledVector(y, K.o), x: new THREE.Vector3(...K.x), y, thumb: K.thumb, thumbUp: K.thumbUp, r: 0.0128, drop: 0.08, index: 1 }; }
  const a = tilt(model);
  const y = new THREE.Vector3(0, Math.cos(a), -Math.sin(a));
  const pist = model === 'pistol' || model === 'revolver';
  return { o: ud.grip.clone().addScaledVector(y, pist ? 0.004 : 0.012), x: new THREE.Vector3(1, 0, 0), y, thumb: 0, thumbUp: 0.8, r: model === 'ak' || model === 'revolver' ? 0.017 : 0.019, drop: pist ? 0.45 : 0.15 };   // Hand hoch am Griff, Zeigefinger am Abzug
}
/** Stützhand: Handschutz von unten (Daumen links, Finger rechts hoch), Senkrechtgriff, oder bei Kurzwaffen um die Schießhand */
export function leftFrame(ud, model, p = ud.fore) {
  if (model === 'pistol' || model === 'revolver') {
    const a = tilt(model);
    return { o: new THREE.Vector3(0, ud.grip.y - 0.012, ud.grip.z - 0.004), x: new THREE.Vector3(-1, 0, 0.15), y: new THREE.Vector3(0, Math.cos(a), -Math.sin(a)), r: 0.036, thumb: 0.75, thumbUp: 0.2, drop: 0.45 };
  }
  if (ud.foreKind === 'griff') return { o: new THREE.Vector3(0, p.y - 0.004, p.z - 0.004), x: new THREE.Vector3(-1, 0, 0), y: new THREE.Vector3(0, 1, -0.06), r: 0.016 };
  const r = HG_R[model] || 0.026;
  // MG: hoher, breiter Handschutz – die Hand liegt flach darunter (trägt das Gewicht), Finger nur an der rechten Unterkante hoch
  if (model === 'lmg') return { o: new THREE.Vector3(0.004, p.y + 0.013, p.z), x: new THREE.Vector3(0.28, -0.96, 0), y: new THREE.Vector3(-0.22, 0, -0.97), r: 0.03, thumb: 0.65, curl: 0.62 };
  // Die Waffe liegt auf der flachen Handfläche: Hand unter dem Handschutz, schräg nach hinten gedreht, damit der Unterarm von unten kommt; Finger rechts, Daumen links –
  // nie darüber, sonst verdecken sie im Anschlag Kimme und Korn (prüfen: tools/visiertest.js). Bei tiefer Visierlinie noch etwas weiter gedreht.
  const low = LOW_SIGHT[model] || 0, a = -(104 + low * 6) * Math.PI / 180;
  return { o: new THREE.Vector3(0, p.y + r + 0.011, p.z), x: new THREE.Vector3(Math.cos(a), Math.sin(a), 0), y: new THREE.Vector3(-0.48, -0.2, -0.95), r: r + 0.014, thumb: 0.8, thumbUp: 2.2, curl: 0.8, palmBend: 0.05,
    free: new THREE.Vector3(0.6, -0.8, 0) };   // free: Handfläche, wenn die Hand die Waffe loslässt (Nachladen, Wurf)
}
/** Drehung (Quaternion) aus Handflächen- und Achsrichtung */
export function frameQuat(x, y, out = new THREE.Quaternion()) {
  _b.copy(y).normalize(); _a.copy(x).addScaledVector(_b, -x.dot(_b)).normalize(); _c.crossVectors(_a, _b);
  return out.setFromRotationMatrix(_m.makeBasis(_a, _b, _c));
}
