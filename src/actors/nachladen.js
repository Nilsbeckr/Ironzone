import * as THREE from 'three';
import { leftFrame, rightFrame, frameQuat } from './hands.js';

// Nachladen in der Ego-Ansicht: je Waffenart und Zustand (leer / mit Restpatronen) ein fertiger Bewegungsplan.
// Aufbau wie in der Handanimation von Ego-Shootern: kurze Gegenbewegung, Waffe in den „Arbeitsraum“ vor dem Gesicht (Schacht zum Schützen gekippt),
// Hand und Magazin bleiben im Bild, greifen genau aneinander, bewegen sich auf Bögen, und jeder Kontakt gibt der Waffe einen Stoß.
//  – Bahnen laufen durch ihre Stützpunkte hindurch (monotone Kubik) statt an jedem anzuhalten.
//  – Solange die Hand das Magazin hält, ist sie starr mit ihm verbunden (plan.halten).
//  – Ansehen: tools/nachladebogen.js

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Bahn durch Stützpunkte [[t, a, b, …], …]: jeder Wert läuft weich durch, ohne Überschwinger; gleiche Nachbarwerte = Halt */
export function bahn(ks, t, out = []) {
  const n = ks.length, m = ks[0].length - 1;
  if (t <= ks[0][0]) { for (let j = 0; j < m; j++) out[j] = ks[0][j + 1]; return out; }
  if (t >= ks[n - 1][0]) { for (let j = 0; j < m; j++) out[j] = ks[n - 1][j + 1]; return out; }
  let i = 1; while (ks[i][0] < t) i++;
  const A = ks[i - 1], B = ks[i], Z = ks[i - 2], N = ks[i + 1], h = B[0] - A[0], u = (t - A[0]) / h, u2 = u * u, u3 = u2 * u;
  for (let j = 1; j <= m; j++) {
    const d = (B[j] - A[j]) / h, d0 = Z ? (A[j] - Z[j]) / (A[0] - Z[0]) : 0, d1 = N ? (N[j] - B[j]) / (N[0] - B[0]) : 0;
    const ma = d0 * d > 0 ? 2 * d0 * d / (d0 + d) : 0, mb = d1 * d > 0 ? 2 * d1 * d / (d1 + d) : 0;
    out[j - 1] = (2 * u3 - 3 * u2 + 1) * A[j] + (u3 - 2 * u2 + u) * h * ma + (3 * u2 - 2 * u3) * B[j] + (u3 - u2) * h * mb;
  }
  return out;
}
const eins = (ks, t) => bahn(ks, t)[0];
/** Kontakt: kurzer gedämpfter Stoß ab t0 (s = Sekunden seither) */
const stoss = (s, f = 46, d = 17) => (s <= 0 ? 0 : Math.exp(-s * d) * Math.sin(s * f));

// ---------- Haltungen der Hand: [Mitte x y z, Drehung x y z w, Radius, Krümmung, Zeigefinger, Ballen, Tiefe, Daumen, Daumen hoch, phi, vor, Abzug x y z, Finger am Abzug, Schub, größte Beugung, Wand am Daumen, Anteil] ----------
const _q = new THREE.Quaternion();
const hand = (o, x, y, r, p = {}) => { frameQuat(x.clone(), y.clone(), _q); return [o.x, o.y, o.z, _q.x, _q.y, _q.z, _q.w, r, p.curl ?? 1, p.index ?? 1, p.drop ?? 0, p.tief ?? 0, p.thumb ?? 0.35, (p.up ?? 0.8) * 0.5, p.phi ?? 0.25, p.vor ?? 0.02, ...(p.abzug || [0, 0, 0]), p.abzug ? 1 : 0, p.schub ?? 0, p.hoch ?? 5, p.wand ?? 0.03, p.wand ? 1 : 0]; };
/** flache Hand: c = Berührpunkt der Handfläche, x zeigt von der Fläche weg zum Handrücken */
const flach = (c, x, y, r, p) => hand(c.clone().addScaledVector(x.clone().normalize(), -r), x, y, r, p);
/** Griffachse aus Handrückenrichtung x und Fingerrichtung c (das Handgelenk liegt entgegen c) */
const achse = (x, c) => c.clone().normalize().cross(x.clone().normalize());
const vonRahmen = (F) => hand(F.o, F.x, F.y, F.r, { curl: F.curl, index: F.index, drop: F.drop, tief: F.tief, thumb: F.thumb ?? 0, up: (F.thumbUp ?? 0.25) * 2, phi: F.phi, vor: F.vor, abzug: F.abzug, schub: F.schub, hoch: F.hoch, wand: F.wand });
/** Bahnwerte ab Stelle 7 für Hand.pose */
export const posenwerte = (h, wand) => ({ curl: h[8], index: h[9], drop: h[10], tief: h[11], thumb: h[12], thumbUp: h[13], phi: h[14], vor: h[15], abzug: h[19] > 0.01 ? [h[16], h[17], h[18]] : null, abzugW: h[19], schub: h[20], hoch: h[21], wand: wand?.wand && h[23] > 0.01 ? h[22] : null, wandW: h[23], wandR: wand?.wandR, wandS: wand?.wandS, kasten: wand?.kasten, kastenW: h[23] });
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _q2 = new THREE.Quaternion();
/** Lage des Magazins (Versatz, Drehung um seinen Sitz) als Matrix im Waffenraum */
const magM = (h, a, out) => out.compose(_p.set(h.x + a[0], h.y + a[1], h.z + a[2]), _q2.setFromEuler(_e.set(a[3], a[4], a[5])), _s);
/** Haltung am Magazin (bezogen auf dessen Sitz) in den Waffenraum setzen */
function anMag(home, a, G) { magM(home, a, _m); const o = V(G[0], G[1], G[2]).applyMatrix4(_m), q = new THREE.Quaternion().setFromRotationMatrix(_m).multiply(_q.set(G[3], G[4], G[5], G[6])); return [o.x, o.y, o.z, q.x, q.y, q.z, q.w, ...G.slice(7)]; }
/** Vorzeichen der Drehungen angleichen, damit die Bahn den kurzen Weg nimmt */
function glatt(K) { for (let i = 1; i < K.length; i++) { const a = K[i - 1], b = K[i]; if (a[4] * b[4] + a[5] * b[5] + a[6] * b[6] + a[7] * b[7] < 0) for (let j = 4; j < 8; j++) b[j] = -b[j]; } return K; }

/** Weg zurück an den Vorderschaft: im Bogen links unten herum, offen, schon in der Drehung des Griffs */
function rueckweg(K, H, t) { const l = K[K.length - 1], d = t - l[0]; if (d < 0.07) return; const m = H.slice(); m[0] = Math.min(l[1], H[0]) * 0.6 - 0.035; m[1] = Math.min(l[2], H[1]) - 0.035; m[2] = l[3] * 0.35 + H[2] * 0.65; m[7] = H[7] + 0.014; m[8] = H[8] * 0.7;
  _q.set(l[4], l[5], l[6], l[7]).normalize(); _q2.set(H[3], H[4], H[5], H[6]).normalize(); if (_q.dot(_q2) > -0.9) { _q.slerp(_q2, 0.68); m[3] = _q.x; m[4] = _q.y; m[5] = _q.z; m[6] = _q.w; } K.push([l[0] + d * 0.62, ...m]); }

// ---------- Arbeitsraum je Waffenart: Versatz x y z, Drehung x (Mündung hoch) y (Mündung links) z (negativ: Schacht zum Schützen) ----------
const RAUM = {
  rifle: [-0.075, 0.112, -0.005, 0.3, 0.02, -0.5], dmr: [-0.075, 0.12, -0.02, 0.28, 0.02, -0.48], ak: [-0.075, 0.108, -0.01, 0.28, 0.02, -0.48], smg: [-0.075, 0.11, -0.03, 0.3, 0.0, -0.5],
  battle: [-0.075, 0.108, 0.0, 0.28, 0.02, -0.48], bullpup: [-0.09, 0.14, -0.18, 0.42, -0.1, -0.62], sniper: [-0.07, 0.11, -0.05, 0.2, 0.0, -0.5], amr: [-0.08, 0.12, -0.02, 0.2, 0.02, -0.42],
  pistol: [-0.075, 0.085, 0.02, 0.32, -0.1, -0.5], lmg: [-0.09, 0.12, -0.04, 0.16, 0.0, -0.34],
};
const mal = (P, k) => P.map((a) => a * k);
const plus = (P, D) => P.map((a, i) => a + (D[i] || 0));

/** Pläne liegen je Modell und Zustand einmal fertig */
const PLAENE = new WeakMap();
export function plan(model, ud, dur, empty) {
  let L = PLAENE.get(ud); if (!L) PLAENE.set(ud, (L = {})); const k = (empty ? 'l' : 'r') + dur;
  return L[k] || (L[k] = (ud.lader === 'oben' ? oben : ud.lader === 'hinten' ? vierfach : ud.lader === 'kasten' ? gurtkasten : model === 'pistol' ? pistole : model === 'lmg' ? mg : gewehr)(model, ud, dur, empty));
}

// plan.takt: Zeitpunkte der Geräusche als Anteil der Nachladezeit (Halter, Magazin raus, rein, rastet, Hebel, Verschluss vor)

function gewehr(m, ud, dur, leer) {
  const P = ud.parts, mw = ud.magWell, home = P.mag.userData.home, H = vonRahmen(leftFrame(ud, m)), R = RAUM[m] || RAUM.rifle, B = P.mag.userData.kasten || (P.mag.userData.kasten = kasten(P.mag));
  const hk = (m === 'smg' || m === 'battle') && P.charge && !ud.hebelL, ak = m === 'ak', aug = m === 'bullpup' || !!ud.hebelL, schwer = m === 'amr', S = {}, frei = leer && !ud.hebelL && (m === 'rifle' || m === 'dmr');
  // Griff am Magazin: Handfläche links hinten, Finger vorn herum, Daumen links hoch – am unteren Drittel (kurze Magazine: von unten)
  const tief = B.min.y, kurz = B.max.y - B.min.y < 0.125, gy = Math.max(tief + 0.034, -0.105);
  const dick = B.max.x - B.min.x > 0.08, rT = dick ? (B.max.x - B.min.x) / 2 : 0, tx = V(-0.74, -0.67, 0);   // Trommel: die Hand liegt links unten an der Rundung, Finger nach vorn darunter
  const Gm = dick ? flach(V(tx.x * (rT + 0.004), B.min.y + rT + tx.y * (rT + 0.004), (B.min.z + B.max.z) / 2 + 0.03), tx, achse(tx, V(0.55, -0.35, -0.8)), 0.055, { thumb: 0.55, up: 0.4, curl: 0.55 }) : kurz ? hand(V(0, tief + 0.012, (B.min.z + B.max.z) / 2), V(-0.5, -0.82, 0.28), achse(V(-0.5, -0.82, 0.28), V(0.42, 0.12, -0.9)), 0.03, { thumb: 0.2, up: 0.7, curl: 0.95 })
    : hand(V(0, gy, B.min.z * 0.45 + B.max.z * 0.55 + (gy / tief) * (ak || aug ? -0.028 : -0.012)), V(-1, -0.05, 0.45), V(0.05, 1, ak || aug ? 0.32 : 0.12), 0.0215, { thumb: 0.1, up: 0.8 });
  const Go = Gm.slice(); Go[7] += 0.02; Go[8] *= 0.62;   // geöffnete Hand kurz vor dem Zugreifen
  const nah = (a, D, G = Go) => { const q = anMag(home, a, G); q[0] += D[0]; q[1] += D[1]; q[2] += D[2]; return q; };
  // Zeitplan
  const v = hk ? 0.13 : 0;   // HK: zuerst Spannhebel zurück
  const tG = 0.15 + v, tRaus = tG + (ak ? 0.08 : 0.055), tWeg = frei ? 0.27 : 0.33 + v * 0.8, tDa = frei ? 0.29 : tWeg + 0.02;
  const tEin = leer ? (hk ? 0.66 : 0.6) : (hk ? 0.66 : 0.645), tMund = tEin - (ak ? 0.1 : 0.065), tVor = tMund - 0.07, tLos = tEin + 0.035;
  const tz = ak ? 0.05 : 0.085, T = [-0.1, -0.38, 0.09, -0.35, 0.25, 0.55], rock = ak ? 0.62 : 0;   // Magazintasche links unten am Körper
  const alt = frei ? null : ak ? [[tG, 0, 0, 0, 0, 0, 0], [tG + 0.045, 0, -0.004, -0.004, 0.32, 0, 0], [tRaus, 0, -0.03, -0.016, 0.62, 0, 0.04], [(tRaus + tWeg) / 2, -0.05, -0.17, 0.0, 0.75, 0.1, 0.25], [tWeg, ...T]]
    : [[tG, 0, 0, 0, 0, 0, 0], [tG + 0.02, 0, -0.006, 0, 0, 0, 0], [tRaus, 0, -0.075, 0.004, 0, 0, 0], [(tRaus + tWeg) / 2, -0.045, -0.2, 0.03, -0.12, 0.08, 0.2], [tWeg, ...T]];
  const neu = [[tDa, ...T], [tDa + (tVor - tDa) * 0.55, -0.06, -0.215, 0.05, -0.22 + rock, 0.15, 0.32], [tVor, -0.014, -0.118 - (ak ? -0.03 : 0), 0.014, -0.07 + rock, 0.04, 0.08], [tMund, 0, -tz + (ak ? 0.012 : 0), ak ? -0.012 : 0.003, ak ? 0.5 : 0.02, 0, 0.01],
    ...(ak ? [[tEin - 0.045, 0, -0.012, -0.008, 0.4, 0, 0]] : [[tEin - 0.028, 0, -0.03, 0, 0, 0, 0]]), [tEin, 0, 0, 0, 0, 0, 0]];
  S.alt = alt; S.neu = neu; S.fall = frei ? [0.13, 0.13 + 0.42 / dur] : null; S.griff = Gm; S.home = home;
  S.halten = [[tDa, tLos]]; if (alt) S.halten.unshift([tG, tWeg]);
  // linke Hand
  const K = [[0, ...H], [0.025 + 0, ...H]];
  if (hk) K.length = 1;
  let ch = null, zug = 0;
  if (hk) {
    // Hand vom Vorderschaft an den Spannhebel oben links, durchziehen, oben einrasten
    ch = P.charge.userData.home; zug = m === 'battle' ? 0.085 : 0.07; const kb = P.charge.userData.kasten || (P.charge.userData.kasten = kasten(P.charge)), kx = ch.x + kb.min.x + 0.008, ky = ch.y + (kb.min.y + kb.max.y) / 2, kz = ch.z + (kb.min.z + kb.max.z) / 2;
    const zu = (dz, r = 0.013, dy = 0, dx = 0) => hand(V(kx + dx, ky + dy, kz + dz), V(-0.15, 0.5, 0.85), V(0.95, 0.12, 0.1), r, { thumb: 0.25, up: 0.4 });
    K.push([0.045, ...zu(-0.012, 0.024)], [0.06, ...zu(0)], [0.115, ...zu(zug)], [0.135, ...zu(zug - 0.004, 0.014, 0.012, 0.004)], [0.16, ...zu(zug + 0.02, 0.03, -0.01, -0.03)]);
    S.charge = [[0, 0], [0.06, 0], [0.115, zug], [0.13, zug - 0.006]]; S.chargeRot = [[0, 0], [0.112, 0], [0.135, 0.5]]; S.boltZ = [[0, leer ? 0.03 : 0], [0.06, leer ? 0.03 : 0], [0.115, zug], [0.13, zug - 0.006]];
  }
  if (!frei) K.push([tG - 0.045, ...nah([0, 0, 0, 0, 0, 0], [-0.03, -0.012, 0.005])], [tG, ...anMag(home, [0, 0, 0, 0, 0, 0], Gm)]);
  else K.push([0.09, ...nah([-0.05, -0.05, 0.03, 0, 0, 0], [-0.03, -0.03, 0])], [0.17, ...nah([-0.09, -0.26, 0.08, -0.2, 0.2, 0.4], [-0.01, 0, 0])]);
  if (alt) K.push([tWeg, ...anMag(home, T, Gm)]);
  K.push([tDa, ...anMag(home, T, Gm)], [tLos, ...anMag(home, [0, 0, 0, 0, 0, 0], Gm)]);
  // danach: Verschluss
  let tZug = 0, tZu = 0;
  if (frei && P.bolt) {
    // Handballen/Daumen schlägt auf den Verschlussfang links über dem Schacht
    tZu = 0.725; const c = V(-0.021, mw.y + (m === 'dmr' ? 0.068 : 0.034), mw.z + 0.052), x = V(-1, 0.12, 0.25), y = V(0.1, 0.8, 0.6), p = { thumb: 0.45, up: 0.7, curl: 0.75 };
    K.push([tZu - 0.045, ...flach(c.clone().add(V(-0.05, -0.012, 0.004)), x, y, 0.05, p)], [tZu, ...flach(c, x, y, 0.05, p)], [tZu + 0.02, ...flach(c.clone().add(V(-0.002, 0, 0)), x, y, 0.05, p)], [tZu + 0.09, ...flach(c.clone().add(V(-0.045, -0.03, -0.05)), x, V(-0.25, 0.85, 0.45), 0.045, p)]);
    S.boltZ = [[0, 0.03], [tZu, 0.03], [tZu + 0.012, 0]];
  } else if (hk) {
    // Hand holt über dem Rohr aus und schlägt den Hebel aus der Raste
    tZu = leer ? 0.815 : 0.83; const c = V(ch.x - 0.016, ch.y + 0.012, ch.z + zug - 0.012), x = V(-0.55, 0.8, 0.1), y = V(0.25, 0.25, 0.95), p = { thumb: 0.4, up: 0.4, curl: 0.35 };
    K.push([tZu - 0.055, ...flach(c.clone().add(V(-0.05, 0.075, 0.02)), x, y, 0.06, p)], [tZu, ...flach(c, x, y, 0.06, p)], [tZu + 0.035, ...flach(c.clone().add(V(-0.012, -0.055, -0.02)), V(-0.9, 0.35, 0.1), y, 0.05, p)]);
    S.charge.push([tZu - 0.004, zug - 0.006], [tZu + 0.012, 0]); S.chargeRot.push([tZu - 0.01, 0.5], [tZu, 0]); S.boltZ.push([tZu - 0.004, zug - 0.006], [tZu + 0.014, 0]);
  } else if (leer && aug && P.charge) {
    const h = P.charge.userData.home, kb = kasten(P.charge), k = V(h.x + kb.min.x + 0.014, h.y + 0.004, h.z + (kb.min.z + kb.max.z) / 2); zug = 0.075; tZug = 0.75; tZu = 0.835;
    const zu = (dz, r = 0.0135, D = V(0, 0, 0)) => hand(k.clone().add(V(0, 0, dz)).add(D), V(-0.15, 0.55, 0.8), V(0.95, 0.1, 0.1), r, { thumb: 0.2 });
    K.push([tZug - 0.05, ...zu(-0.03, 0.03, V(-0.03, 0.02, 0))], [tZug, ...zu(0)], [tZu - 0.01, ...zu(zug)], [tZu + 0.03, ...zu(zug + 0.03, 0.03, V(-0.025, 0.03, 0))]);
    S.charge = [[tZug, 0], [tZu - 0.01, zug], [tZu + 0.008, 0]]; S.boltZ = [[0, 0.03], [tZug + 0.03, 0.03], [tZu - 0.01, zug * 0.6], [tZu + 0.01, 0]];
  } else if (leer && (ak || schwer) && P.bolt) {
    const b = P.bolt.userData.home, kb = kasten(P.bolt), k = V(b.x + kb.max.x - 0.008, b.y + (kb.min.y + kb.max.y) / 2, b.z + kb.min.z + 0.012); zug = ak ? 0.088 : 0.115; tZug = ak ? 0.745 : 0.74; tZu = ak ? 0.825 : 0.84;
    S.boltZ = [[0, ak ? 0 : 0.03], [tZug, ak ? 0 : 0.03], [tZu - 0.012, zug], [tZu + 0.006, 0]];
    if (ak && !ud.optic) {
      // über den Gehäusedeckel greifen: Handfläche oben, Finger haken rechts vor dem Hebel ein
      const zu = (dz, r = 0.03, D = V(0, 0, 0)) => hand(V(0.006, k.y - 0.006, k.z - 0.03 + dz).add(D), V(-0.35, 0.94, 0), V(0.12, 0.05, 1), r, { thumb: 0.4, up: 0.2, curl: 0.95 });
      K.push([tLos + 0.05, ...zu(-0.03, 0.045, V(-0.07, 0.045, 0))], [tZug, ...zu(0)], [tZu - 0.012, ...zu(zug)], [tZu + 0.035, ...zu(zug + 0.005, 0.045, V(-0.05, 0.06, 0.01))]);
    } else {
      // rechte Hand vom Griff an den Hebel, die linke hält die Waffe am Vorderschaft
      const g = vonRahmen(rightFrame(ud, m)), zu = (dz, r = 0.013, D = V(0, 0, 0)) => hand(k.clone().add(V(0, 0, dz)).add(D), V(0.35, 0.25, 0.9), V(-0.2, 0.95, 0.1), r, { thumb: 0.3 });
      K.push([tZug - 0.06, ...H]); S.rechts = glatt([[tLos + 0.02, ...g], [tZug - 0.035, ...zu(-0.012, 0.028, V(0.03, 0, 0))], [tZug, ...zu(0)], [tZu - 0.012, ...zu(zug)], [tZu + 0.03, ...zu(zug + 0.02, 0.028, V(0.03, -0.02, 0))], [0.95, ...g], [1, ...g]]);
    }
  } else S.boltZ = leer && P.bolt && m !== 'sniper' ? [[0, 0.03], [tEin, 0]] : null;
  const tH = leer && m !== 'sniper' ? (hk ? 0.95 : 0.94) : hk ? 0.95 : 0.89;
  rueckweg(K, H, tH);
  K.push([tH, ...H], [1, ...H]); S.hand = glatt(K);
  // Waffe: Gegenbewegung, in den Arbeitsraum, unter dem Einhandgewicht leicht absinken, Magazin entgegenkommen, zurück mit kleinem Überschwinger
  const kF = leer ? 1 : 0.9, rr = leer && ak ? (ud.optic ? [0.02, -0.01, 0, 0, 0.05, 0.75] : [0.0, -0.035, 0, -0.05, 0.12, 0.62]) : leer && schwer ? [0.02, -0.02, 0, 0, 0.05, 0.6] : hk ? [0.01, -0.03, 0, -0.08, -0.02, 0.2] : aug && leer ? [0.03, -0.045, 0.05, -0.1, 0.12, 0.25] : frei ? [0.005, -0.01, 0.01, -0.02, 0.03, 0.1] : null;
  const W = mal(R, kF), Q = [[0, 0, 0, 0, 0, 0, 0], [0.035, 0.004, -0.012, 0.008, -0.035, 0.01, 0.035]];
  if (hk) Q.push([0.085, ...mal([-0.05, 0.07, -0.01, 0.12, -0.16, -0.18], 1)], [0.125, ...mal([-0.052, 0.074, 0.006, 0.1, -0.18, -0.2], 1)]);
  Q.push([0.15 + v, ...plus(W, [0, 0.008, 0, 0.03, 0, -0.03])], [0.24 + v, ...plus(W, [0.004, -0.01, 0.004, -0.045, 0.02, 0.02])], [tVor, ...plus(W, [0.002, -0.004, 0, -0.03, 0.015, -0.03])], [tMund, ...plus(W, [0, 0.002, 0, 0.01, 0, -0.045])], [tEin + 0.03, ...plus(W, [0, 0.006, 0, 0.02, 0, 0])]);
  if (rr) Q.push([tZu - (ak || schwer || aug ? 0.075 : 0.02), ...plus(W, rr)], [tZu + 0.02, ...plus(W, rr)]);
  Q.push([rr ? 0.92 : 0.86, ...mal(W, 0.2)], [0.965, 0.002, -0.006, 0.003, -0.018, -0.004, 0.014], [1, 0, 0, 0, 0, 0, 0]); S.pose = Q;
  // Stöße: [Zeitpunkt, y, z, rx, ry, rz]
  const g = schwer ? 0.6 : m === 'dmr' || m === 'battle' ? 0.8 : 1;
  S.stoesse = [[tEin - 0.008, 0.013 * g, 0, 0.05 * g, 0, 0.05 * g]]; if (alt) S.stoesse.push([tRaus - 0.03, -0.007, 0, -0.03, 0, -0.03]); if (hk) S.stoesse.push([0.11, 0, 0.01, 0.02, -0.03, 0]);
  if (tZu) S.stoesse.push(hk ? [tZu, -0.012, -0.006, -0.05, -0.02, -0.03] : frei ? [tZu, 0.002, -0.009, -0.025, -0.035, -0.02] : [tZu, 0, -0.011, -0.04, 0.01, 0.02]); if (tZug) S.stoesse.push([tZug + 0.02, 0, 0.008, 0.02, 0, 0]);
  S.takt = { halter: frei ? 0.12 : tG, raus: frei ? 0.14 : tRaus - 0.03, rein: tMund, ein: tEin, zug: hk ? 0.07 : tZug, vor: tZu }; S.wurf = frei ? null : tWeg; return S;
}

/** Vierfachwerfer: von der Schulter nehmen und quer drehen (Heck nach links), leeres Rohrpaket nach hinten herausziehen, neues ansetzen und einschieben */
function vierfach(m, ud, dur) {
  const home = ud.parts.mag.userData.home, H = vonRahmen(leftFrame(ud, m)), S = {}, N = [0, 0, 0, 0, 0, 0], W = [0.12, 0.02, -0.27, -0.1, -0.95, 0.06], T = [-0.12, -0.5, 0.44, 0.5, 0.2, 0];
  const Gm = hand(V(-0.0372, -0.0372, 0.118), V(-0.55, -0.83, 0.05), V(0, 0, 1), 0.0385, { thumb: 0.2, up: 0.5, curl: 0.95 }), Go = Gm.slice(); Go[7] += 0.02; Go[8] *= 0.6;
  const nah = (a, D) => { const q = anMag(home, a, Go); q[0] += D[0]; q[1] += D[1]; q[2] += D[2]; return q; };
  const tG = 0.17, tWeg = 0.35, tDa = 0.38, tEin = 0.68;
  S.alt = [[tG, ...N], [tG + 0.025, 0, 0, 0.012, 0, 0, 0], [0.28, 0, 0, 0.27, 0, 0, 0], [0.31, 0, -0.012, 0.4, 0.05, 0, 0], [tWeg, ...T]];
  S.neu = [[tDa, ...T], [0.47, -0.02, -0.07, 0.42, 0.12, 0.03, 0], [0.52, 0, -0.004, 0.33, 0.02, 0, 0], [0.55, 0, 0, 0.3, 0, 0, 0], [0.62, 0, 0, 0.1, 0, 0, 0], [tEin - 0.02, 0, 0, 0.012, 0, 0, 0], [tEin, ...N]];
  S.griff = Gm; S.home = home; S.halten = [[tG, tWeg], [tDa, tEin + 0.02]];
  const K = [[0, ...H], [0.035, ...H], [tG - 0.045, ...nah(N, [-0.05, -0.03, 0.02])], [tG, ...anMag(home, N, Gm)], [tWeg, ...anMag(home, T, Gm)], [tDa, ...anMag(home, T, Gm)], [tEin + 0.02, ...anMag(home, N, Gm)], [tEin + 0.06, ...nah(N, [-0.06, -0.035, 0])]];
  rueckweg(K, H, 0.9); K.push([0.9, ...H], [1, ...H]); S.hand = glatt(K);
  S.pose = [[0, 0, 0, 0, 0, 0, 0], [0.035, 0, 0.012, 0.01, 0.04, 0, 0.02], [tG - 0.03, ...plus(W, [0, 0.01, 0, 0, 0, 0])], [0.22, ...W], [0.31, ...plus(W, [-0.02, -0.005, 0.01, 0.03, 0.05, -0.02])], [0.5, ...plus(W, [0.01, 0, 0, -0.02, -0.03, 0.02])], [tEin, ...W], [tEin + 0.05, ...plus(W, [0, 0, -0.01, 0, 0, 0])],
    [0.88, 0.012, 0.02, -0.03, 0.05, -0.12, 0.02], [0.955, 0, -0.012, 0.004, -0.02, 0.01, -0.01], [1, 0, 0, 0, 0, 0, 0]];
  S.stoesse = [[tG + 0.02, 0, 0.004, 0.01, -0.02, 0], [0.53, 0.004, 0, 0.012, 0, 0.02], [tEin - 0.008, -0.005, -0.014, 0.02, 0.035, 0], [0.945, -0.01, 0.004, 0.012, 0, 0.012]];
  S.takt = { halter: tG, raus: 0.2, rein: 0.55, ein: tEin, zug: 0, vor: 0.945 }; S.wurf = tWeg; return S;
}

/** Sechsläufiges MG: Waffe anheben und zum Schützen rollen, leeren Gurtkasten nach unten ausklinken, vollen einhängen, Blechkanal am Zuführer einrasten */
function gurtkasten(m, ud, dur) {
  const home = ud.parts.mag.userData.home, H = vonRahmen(leftFrame(ud, m)), B = kasten(ud.parts.mag), S = {}, N = [0, 0, 0, 0, 0, 0], W = [-0.13, 0.27, -0.14, 0.2, -0.32, -0.3], T = [-0.12, -0.5, 0.12, -0.15, 0.1, 0.4];
  const x = V(-0.45, -0.88, 0.12), Gm = hand(V(-0.035, B.min.y + 0.036, -0.01), x, achse(x, V(0.6, 0, -0.8)), 0.042, { thumb: 0.25, up: 0.5, curl: 0.72 }), Go = Gm.slice(); Go[7] += 0.02; Go[8] *= 0.65;
  const nah = (a, D) => { const q = anMag(home, a, Go); q[0] += D[0]; q[1] += D[1]; q[2] += D[2]; return q; }, tG = 0.16, tWeg = 0.32, tDa = 0.35, tEin = 0.58, tK = 0.78;
  S.alt = [[tG, ...N], [tG + 0.03, 0, -0.008, 0, 0.02, 0, 0.02], [0.23, -0.012, -0.07, 0.01, 0.05, 0, 0.1], [tWeg, ...T]];
  S.neu = [[tDa, ...T], [0.46, -0.05, -0.2, 0.05, -0.05, 0.05, 0.22], [0.53, -0.006, -0.055, 0.008, 0.02, 0, 0.05], [tEin - 0.02, 0, -0.01, 0, 0.01, 0, 0], [tEin, ...N]];
  S.griff = Gm; S.home = home; S.halten = [[tG, tWeg], [tDa, tEin + 0.02]];
  const y = V(-0.96, 0.22, 0.1), kn = (dx, dy, r = 0.05) => flach(V(home.x - 0.126 + dx, home.y + 0.055 + dy, home.z - 0.03), y, achse(y, V(0.2, 0.75, -0.62)), r, { thumb: 0.3, up: 0.6, curl: 0.62 });   // Hand drückt den Kanal von links an den Zuführer
  const K = [[0, ...H], [0.03, ...H], [tG - 0.05, ...nah(N, [-0.05, -0.04, 0])], [tG, ...anMag(home, N, Gm)], [tWeg, ...anMag(home, T, Gm)], [tDa, ...anMag(home, T, Gm)], [tEin + 0.02, ...anMag(home, N, Gm)], [tK - 0.07, ...kn(-0.06, -0.03, 0.06)], [tK - 0.02, ...kn(-0.014, -0.006)], [tK, ...kn(0, 0)], [tK + 0.03, ...kn(-0.004, 0)]];
  rueckweg(K, H, 0.94); K.push([0.94, ...H], [1, ...H]); S.hand = glatt(K);
  S.pose = [[0, ...N], [0.03, 0.003, -0.01, 0.006, -0.02, 0, 0.02], [tG, ...plus(W, [0, 0.004, 0, 0.02, 0, 0])], [0.24, ...plus(W, [0.006, 0.016, 0, 0.04, 0.02, 0.03])], [0.42, ...W], [tEin, ...plus(W, [0, 0.004, 0, -0.01, 0, -0.03])], [tK, ...plus(W, [0.02, -0.03, 0.02, -0.03, 0.03, 0.12])], [0.93, ...mal(W, 0.16)], [0.97, 0, -0.008, 0.003, -0.014, 0, 0.008], [1, ...N]];
  S.stoesse = [[tG + 0.02, 0.008, 0, 0.018, 0, 0.02], [tEin - 0.006, 0.014, 0, 0.03, 0, 0.03], [tK - 0.004, 0, 0, 0, -0.03, -0.03]];
  S.takt = { halter: tG, raus: 0.2, rein: 0.53, ein: tEin, zug: 0.7, vor: tK }; S.wurf = tWeg; return S;
}

/** Magazin liegt oben auf dem Gehäuse (Kompakt-MP): Waffe zum Schützen gerollt, Magazin hinten anheben, nach links oben wegnehmen, neues vorn einhängen und hinten hinunterdrücken; leer: Spannhebel links durchziehen */
function oben(m, ud, dur, leer) {
  const P = ud.parts, home = P.mag.userData.home, H = vonRahmen(leftFrame(ud, m)), B = kasten(P.mag), S = {}, N = [0, 0, 0, 0, 0, 0], T = [-0.2, -0.3, 0.1, -0.3, 0.5, 0.6], W = [-0.065, 0.055, -0.05, 0.26, 0.02, 0.3];
  const Gm = hand(V(0, B.max.y - 0.018, B.max.z - 0.062), V(-0.5, 0.84, 0.2), V(0.3, 0.05, 0.95), 0.0245, { thumb: 0.15, up: 0.3, curl: 0.95 }), Go = Gm.slice(); Go[7] += 0.02; Go[8] *= 0.6;
  const nah = (a, D) => { const q = anMag(home, a, Go); q[0] += D[0]; q[1] += D[1]; q[2] += D[2]; return q; };
  const tG = 0.13, tRaus = 0.2, tWeg = 0.32, tDa = 0.34, tEin = leer ? 0.58 : 0.68, tMund = tEin - 0.09, tVor = tMund - 0.07;
  S.alt = [[tG, ...N], [tG + 0.025, 0, 0.002, 0.003, -0.05, 0, 0], [tRaus, 0, 0.017, 0.045, -0.075, 0, 0], [(tRaus + tWeg) / 2, -0.03, 0.045, 0.15, -0.14, 0.12, 0.15], [tWeg, ...T]];
  S.neu = [[tDa, ...T], [tDa + (tVor - tDa) * 0.6, -0.05, 0.05, 0.16, -0.16, 0.14, 0.18], [tVor, 0, 0.026, 0.095, -0.1, 0.01, 0.02], [tMund, 0, 0.014, 0.012, -0.075, 0, 0], [tEin - 0.02, 0, 0.0045, 0, -0.035, 0, 0], [tEin, ...N]];
  S.griff = Gm; S.home = home; S.halten = [[tG, tWeg], [tDa, tEin + 0.03]];
  const K = [[0, ...H], [0.02, ...H], [tG - 0.045, ...nah(N, [-0.035, 0.03, 0.01])], [tG, ...anMag(home, N, Gm)], [tWeg, ...anMag(home, T, Gm)], [tDa, ...anMag(home, T, Gm)], [tEin + 0.03, ...anMag(home, N, Gm)]];
  let tZug = 0, tZu = 0;
  if (leer && P.charge) {
    const h = P.charge.userData.home, kb = kasten(P.charge), k = V(h.x + kb.min.x + 0.006, h.y + (kb.min.y + kb.max.y) / 2, h.z + kb.min.z + 0.004), zug = 0.058; tZug = 0.74; tZu = 0.83;
    const zu = (dz, r = 0.0135, D = V(0, 0, 0)) => hand(k.clone().add(V(0, 0, dz)).add(D), V(-0.6, 0.1, 0.8), V(0.1, 0.99, 0.05), r, { thumb: 0.25 });
    K.push([tZug - 0.05, ...zu(-0.02, 0.028, V(-0.035, 0.01, 0))], [tZug, ...zu(0)], [tZu - 0.01, ...zu(zug)], [tZu + 0.03, ...zu(zug + 0.02, 0.028, V(-0.03, 0.0, 0))]);
    S.charge = [[tZug, 0], [tZu - 0.01, zug], [tZu + 0.008, 0]];
  }
  const tH = 0.93; rueckweg(K, H, tH); K.push([tH, ...H], [1, ...H]); S.hand = glatt(K);
  const Q = [[0, ...N], [0.035, 0.003, -0.01, 0.006, -0.03, 0.01, -0.03], [0.14, ...plus(W, [0, 0.006, 0, 0.02, 0, 0.03])], [0.24, ...plus(W, [0.004, -0.008, 0.002, -0.03, 0.01, -0.02])], [tMund, ...plus(W, [0, 0, 0, 0.02, 0, 0.03])], [tEin + 0.02, ...plus(W, [0, -0.01, 0, -0.02, 0, 0])]];
  if (leer) Q.push([tZug, ...plus(mal(W, 0.8), [0.02, -0.005, 0.02, -0.12, -0.16, -0.12])], [tZu + 0.01, ...plus(mal(W, 0.8), [0.02, -0.005, 0.026, -0.12, -0.16, -0.12])]);
  Q.push([0.92, ...mal(W, 0.18)], [0.968, 0.002, -0.006, 0.003, -0.015, -0.004, -0.01], [1, ...N]); S.pose = Q;
  S.stoesse = [[tEin - 0.006, -0.012, 0, -0.03, 0, -0.02], [tRaus - 0.03, 0.006, 0, 0.02, 0, 0.02]]; if (leer) S.stoesse.push([tZu, 0, -0.01, -0.03, 0.02, 0]);
  S.boltZ = null; S.takt = { halter: tG, raus: tRaus - 0.02, rein: tMund, ein: tEin, zug: tZug, vor: tZu }; S.wurf = tWeg; return S;
}

/** Pistole: Magazin fällt bzw. wird gezogen, neues aus der Gürteltasche, bei leerer Waffe Schlitten von hinten oben greifen und schnellen lassen */
function pistole(m, ud, dur, leer) {
  const P = ud.parts, home = P.mag.userData.home, H = vonRahmen(leftFrame(ud, m)), R = RAUM.pistol, B = kasten(P.mag), S = {}, lang = B.min.y < -0.06, a0 = 0.34;
  const zm = (B.min.z + B.max.z) / 2, by = B.min.y;   // Boden des Magazins; das Rohr folgt der Griffneigung
  const Gm = hand(V(0, by + (lang ? 0.03 : 0.012), zm + (lang ? 0.012 : 0.022)), V(-0.85, -0.35, 0.5), V(0.15, 0.93, -0.3), lang ? 0.02 : 0.0185, { thumb: 0.12, up: 0.7 });
  const Go = Gm.slice(); Go[7] += 0.018; Go[8] *= 0.62;
  const ax = [0, Math.cos(a0), -Math.sin(a0)], weg = (d) => [0, -ax[1] * d, -ax[2] * d];
  const tEin = leer ? 0.58 : 0.66, tMund = tEin - 0.075, tVor = tMund - 0.08, tLos = tEin + 0.035, tDa = 0.27, T = [-0.1, -0.36, 0.06, -0.3, 0.2, 0.5];
  S.alt = null; S.fall = [0.11, 0.11 + 0.4 / dur]; S.griff = Gm; S.home = home; S.halten = [[tDa, tLos]];
  S.neu = [[tDa, ...T], [tDa + (tVor - tDa) * 0.55, -0.055, -0.21, 0.075, -0.2, 0.12, 0.3], [tVor, -0.01, weg(0.135)[1], weg(0.135)[2] + 0.006, -0.04, 0.03, 0.06], [tMund, ...weg(0.1), 0, 0, 0], [tEin - 0.02, ...weg(0.024), 0, 0, 0], [tEin, 0, 0, 0, 0, 0, 0]];
  const an = (a, D) => { const q = anMag(home, a, Go); q[0] += D[0]; q[1] += D[1]; q[2] += D[2]; return q; };
  const K = [[0, ...H], [0.03, ...H], [0.1, ...an([-0.05, -0.04, 0.02, 0, 0, 0], [-0.02, 0, 0])], [0.18, ...an([-0.09, -0.24, 0.05, -0.2, 0.15, 0.4], [0, 0, 0])], [tDa, ...anMag(home, T, Gm)], [tLos, ...anMag(home, [0, 0, 0, 0, 0, 0], Gm)]];
  let tZug = 0, tZu = 0; const W = R;
  const Q = [[0, 0, 0, 0, 0, 0, 0], [0.04, 0.004, -0.01, 0.006, -0.04, 0.01, 0.04], [0.15, ...plus(W, [0, 0.008, 0, 0.04, 0, -0.04])], [0.26, ...plus(W, [0.004, -0.006, 0, -0.04, 0.02, 0.02])], [tMund, ...plus(W, [0, 0, 0, 0.01, 0, -0.05])], [tEin + 0.03, ...plus(W, [0, 0.008, 0, 0.03, 0, 0])]];
  S.stoesse = [[tEin - 0.008, 0.013, 0, 0.09, 0, 0.05]];
  if (leer && P.slide) {
    const h = P.slide.userData.home, kb = kasten(P.slide), top = h.y + kb.max.y, hz = h.z + kb.max.z - 0.028; tZug = 0.72; tZu = 0.79;
    // Überhandgriff: Handfläche oben auf dem Schlitten, Finger rechts, Daumen links
    const zu = (dz, r = 0.0155, D = V(0, 0, 0)) => hand(V(0, top - 0.013, hz + dz).add(D), V(-0.45, 0.85, 0.3), V(0.35, -0.05, 0.94), r, { thumb: 0.15, up: 0.3, curl: 0.95 });
    K.push([tZug - 0.055, ...zu(-0.012, 0.036, V(-0.05, 0.035, 0))], [tZug, ...zu(0.0)], [tZu - 0.01, ...zu(0.032)], [tZu + 0.03, ...zu(0.075, 0.03, V(-0.02, 0.03, 0))]);
    S.slide = [[0, 0.028], [tZug, 0.028], [tZu - 0.01, 0.036], [tZu + 0.004, 0]]; S.stoesse.push([tZu, 0, -0.012, -0.08, 0, 0], [tZug + 0.01, 0, 0.006, 0.03, 0, 0]);
    Q.push([tZug, ...plus(mal(W, 0.8), [0.005, -0.012, 0, -0.1, 0.02, 0.18])], [tZu + 0.01, ...plus(mal(W, 0.8), [0.005, -0.012, 0.004, -0.1, 0.02, 0.18])]);
  }
  rueckweg(K, H, 0.93);
  K.push([0.93, ...H], [1, ...H]); S.hand = glatt(K); Q.push([0.91, ...mal(W, 0.16)], [0.965, 0, -0.005, 0.003, -0.02, 0, 0.012], [1, 0, 0, 0, 0, 0, 0]); S.pose = Q;
  S.takt = { halter: 0.1, raus: 0.12, rein: tMund, ein: tEin, zug: tZug, vor: tZu }; S.wurf = null; return S;
}

/** Maschinengewehr: Spannhebel, Deckel auf, Gurtkasten abnehmen und neuen einhängen, Gurt einlegen, Deckel zuschlagen */
function mg(m, ud, dur, leer) {
  const P = ud.parts, home = P.mag.userData.home, H = vonRahmen(leftFrame(ud, m)), W = RAUM.lmg, B = kasten(P.mag), cov = P.cover.userData.home, S = {};
  const Gm = hand(V(B.min.x + 0.022, B.min.y + 0.03, (B.min.z + B.max.z) / 2), V(-0.4, -0.9, 0.1), achse(V(-0.4, -0.9, 0.1), V(0.6, 0, -0.8)), 0.04, { thumb: 0.2, up: 0.5, curl: 0.75 }), Go = Gm.slice(); Go[7] += 0.02; Go[8] *= 0.7;
  const T = [-0.14, -0.42, 0.08, -0.15, 0.1, 0.35], N = [0, 0, 0, 0, 0, 0];
  const auf = 0.17, tG = 0.26, tWeg = 0.37, tDa = 0.4, tMund = 0.53, tEin = 0.58, tGurt = 0.68, tZu = 0.83;
  const dK = kasten(P.cover), rand = (w, dx = 0, r = 0.03) => { const c = Math.cos(w), n = Math.sin(w), L = dK.max.z - 0.02, y = dK.max.y * 0.7; return hand(V(-0.02 + dx, cov.y + y * c + L * n, cov.z - y * n + L * c), V(-0.45, 0.75, 0.45), V(0.8, 0.1, 0.55), r, { thumb: 0.5, up: 0.4, curl: 0.8 }); };   // Hinterkante des Deckels bei Öffnungswinkel w
  S.cover = [[0, 0], [0.1, 0], [auf, -1.0], [auf + 0.03, -1.2], [auf + 0.06, -1.15], [tZu - 0.07, -1.15], [tZu, 0]];
  S.alt = [[tG, ...N], [tG + 0.02, -0.004, -0.008, 0, 0, 0, 0.03], [tG + 0.05, -0.035, -0.06, 0, 0, 0, 0.12], [tWeg, ...T]];
  S.neu = [[tDa, ...T], [0.47, -0.085, -0.17, 0.03, -0.05, 0.05, 0.22], [tMund, -0.02, -0.04, 0.004, 0, 0, 0.05], [tEin, ...N]];
  S.griff = Gm; S.home = home; S.halten = [[tG, tWeg], [tDa, tEin + 0.02]];
  const f = V(-0.004, cov.y - 0.004, cov.z + 0.045), gurt = (x, y, r = 0.02) => hand(f.clone().add(V(x, y, 0)), V(-0.7, 0.7, 0.15), V(0.25, -0.1, 0.95), r, { thumb: 0.3, up: 0.3, curl: 0.8 });
  const K = [[0, ...H], [0.025, ...H], [0.075, ...rand(0, -0.02, 0.045)], [0.1, ...rand(0)], [0.14, ...rand(0.55)], [auf + 0.01, ...rand(1.05)], [tG - 0.03, ...anMag(home, [-0.035, -0.01, 0, 0, 0, 0], Go)], [tG, ...anMag(home, N, Gm)], [tWeg, ...anMag(home, T, Gm)], [tDa, ...anMag(home, T, Gm)], [tEin + 0.02, ...anMag(home, N, Gm)],
    [tGurt - 0.035, ...gurt(-0.055, 0.03, 0.035)], [tGurt, ...gurt(-0.012, 0.014)], [tGurt + 0.035, ...gurt(0.008, 0.012)], [tZu - 0.075, ...rand(1.15, -0.01, 0.04)], [tZu - 0.035, ...rand(0.55, 0, 0.045)], [tZu, ...rand(0, 0, 0.05)], [tZu + 0.03, ...rand(-0.02, 0, 0.05)], [0.94, ...H], [1, ...H]];
  S.hand = glatt(K);
  S.pose = [[0, 0, 0, 0, 0, 0, 0], [0.03, 0.003, -0.01, 0.006, -0.025, 0, 0.02], [0.1, ...plus(mal(W, 0.85), [0, -0.01, 0, 0.04, 0, 0.1])], [auf, ...plus(W, [0, 0.004, 0, 0.03, 0, 0.12])], [tG, ...plus(W, [0, 0, 0, 0, 0, -0.04])], [0.42, ...plus(W, [0.004, 0.01, 0, 0.03, 0, 0.02])], [tMund, ...plus(W, [0, 0.004, 0, 0, 0, -0.06])], [tGurt, ...plus(W, [-0.01, -0.03, 0.01, -0.02, 0, 0.16])], [tZu, ...plus(W, [0, -0.02, 0, -0.03, 0, 0.2])], [0.93, ...mal(W, 0.18)], [0.97, 0, -0.006, 0.003, -0.012, 0, 0.008], [1, 0, 0, 0, 0, 0, 0]];
  S.stoesse = [[0.1, 0.004, 0, 0.012, 0, 0], [tG + 0.03, 0.006, 0, 0.015, 0, -0.02], [tEin - 0.006, 0.008, 0, 0.02, 0, 0.03], [tZu, -0.014, 0, -0.035, 0, 0.012]];
  S.boltZ = null; S.takt = { halter: 0.1, raus: tG + 0.02, rein: tMund, ein: tEin, zug: tGurt, vor: tZu, deckel: auf }; S.wurf = tWeg; return S;
}

/** Revolver: Trommel nach links ausschwenken, Mündung hoch und mit dem Handballen auf die Ausstoßerstange, Mündung senken, Schnelllader einsetzen, Trommel zudrücken */
export function revolverPlan(ud) {
  if (PLAENE.has(ud)) return PLAENE.get(ud);
  const S = {}, H = vonRahmen(leftFrame(ud, 'revolver')), D = ud.parts.drum.userData.home, T = V(D.x - 0.03, D.y - 0.012, D.z);   // ausgeschwenkte Trommel
  const x1 = V(-0.85, -0.45, 0.25), c1 = V(0.15, 0.55, -0.82), unter = (dx, dy, r) => hand(T.clone().add(V(dx, dy, 0.004)), x1, achse(x1, c1), r, { thumb: 0.15, up: 0.5, curl: 0.9 });
  const x2 = V(-0.15, 0.1, -1), c2 = V(0.85, 0.45, 0), stoss2 = (dz, D2 = V(0, 0, 0)) => flach(V(T.x, T.y, T.z - 0.04 + dz).add(D2), x2, achse(x2, c2), 0.05, { thumb: 0.35, up: 0.4, curl: 0.7 });
  // Schnelllader: Hand hält den Knopf hinter den Patronen
  const x3 = V(0.5, -0.72, 0.6), c3 = V(0.8, 0.35, -0.25), G = hand(V(0, -0.002, 0.03), x3, achse(x3, c3), 0.0165, { thumb: 0.35, up: 1, curl: 0.95 }), am = (a, b, c, G2 = G) => { const q = G2.slice(); q[0] += a; q[1] += b; q[2] += c; return q; };
  const L = [[0.36, -0.11, -0.3, 0.1], [0.46, T.x - 0.045, T.y - 0.09, 0.05], [0.53, T.x, T.y, 0.022], [0.58, T.x, T.y, T.z + 0.006], [0.62, T.x, T.y, T.z + 0.001]]; S.lader = L;
  const K = [[0, ...H], [0.05, ...unter(0.012, 0, 0.034)], [0.13, ...unter(-0.004, 0, 0.03)], [0.185, ...stoss2(-0.05, V(-0.04, 0.02, 0))], [0.225, ...stoss2(-0.006)], [0.25, ...stoss2(0.014)], [0.285, ...stoss2(-0.02, V(-0.03, 0, 0))], [0.36, ...am(...L[0].slice(1))], [0.46, ...am(...L[1].slice(1))], [0.53, ...am(...L[2].slice(1))], [0.58, ...am(...L[3].slice(1))], [0.62, ...am(...L[4].slice(1))],
    [0.68, ...unter(-0.03, -0.01, 0.036)], [0.73, ...unter(-0.012, 0, 0.032)], [0.79, ...unter(0.026, 0.008, 0.032)], [0.92, ...H], [1, ...H]];
  S.hand = glatt(K); S.drum = [[0, 0], [0.06, 0], [0.13, 1], [0.735, 1], [0.79, 0]]; S.auswurf = [0.235, 0.27];
  const A = [-0.085, 0.09, 0.02, 0.62, 0.02, -0.12], B = [-0.095, 0.075, -0.13, 0.02, -0.2, -0.2];
  S.pose = [[0, 0, 0, 0, 0, 0, 0], [0.03, 0.003, -0.008, 0.004, -0.03, 0, 0.03], [0.12, ...plus(A, [0.01, -0.01, 0, -0.25, 0, -0.12])], [0.21, ...A], [0.27, ...plus(A, [0, 0, 0, 0.05, 0, 0])], [0.38, ...B], [0.62, ...plus(B, [0.003, -0.004, 0, 0.03, 0, -0.02])], [0.73, ...plus(B, [0.005, -0.005, 0, 0.1, 0.03, 0.06])], [0.8, ...plus(mal(B, 0.85), [0, 0, 0, 0.12, 0, 0.12])], [0.93, ...mal(B, 0.12)], [0.965, 0, -0.004, 0.002, -0.014, 0, 0.01], [1, 0, 0, 0, 0, 0, 0]];
  S.stoesse = [[0.05, 0, 0, 0, 0, 0.03], [0.225, -0.006, 0.006, 0.05, 0, 0], [0.575, 0.006, -0.008, 0.03, 0, 0], [0.785, 0, 0, 0.02, 0.03, -0.06]]; S.halten = [];
  PLAENE.set(ud, S); return S;
}
export function revolver(t, c, o) {
  const S = revolverPlan(c.ud); bahn(S.pose, t, _pose); [o.px, o.py, o.pz, o.rx, o.ry, o.rz] = _pose; stoesse(S, t, c.dur, o);
  o.drum = eins(S.drum, t); o.ejectAll = t > S.auswurf[0] && t < S.auswurf[1]; o.hand = bahn(S.hand, t, _hand);
  if (t >= S.lader[0][0] && t < 0.64) { const l = bahn(S.lader, t, _mag); o.loader = _p2.set(l[0], l[1], l[2]); }
}
const _p2 = new THREE.Vector3(), _p3 = new THREE.Vector3();

/** Schrotflinte: Unterseite zum Schützen gedreht, je Durchlauf eine Patrone vom Gürtel holen, an die Ladeöffnung setzen und mit dem Daumen nach vorn drücken */
export function patrone(t, c, o) {
  const k = c.blend, mw = c.ud.magWell, P = V(mw.x, mw.y - 0.01, mw.z + 0.012);
  o.px = -0.07 * k; o.py = 0.085 * k; o.pz = 0; o.rx = 0.14 * k; o.ry = 0.03 * k; o.rz = -0.72 * k;
  const S = c.ud.patr || (c.ud.patr = (() => {
    const w = [[0, -0.085, -0.25, 0.09, -0.5, 0.3], [0.22, P.x - 0.03, P.y - 0.1, P.z + 0.045, -0.3, 0.12], [0.42, P.x, P.y - 0.03, P.z + 0.02, 0.22, 0], [0.55, P.x, P.y - 0.006, P.z - 0.004, 0.1, 0], [0.7, P.x, P.y + 0.004, P.z - 0.05, 0, 0]];
    return { w, stoesse: [[0.56, 0.006, -0.004, 0.02, 0, 0.03]] };
  })());
  stoesse(S, t, c.dur, o);
  const x = V(-0.55, -0.82, 0.16), q = achse(x, V(0.42, 0.08, -0.9)), G = hand(V(0, 0, 0), x, q, 0.0135, { thumb: 0.15, up: 0.55, curl: 0.85 }), auf = (a, r = 0) => { const h = G.slice(); h[0] += a[1] - 0.002; h[1] += a[2] - 0.003; h[2] += a[3] + 0.02; h[7] += r; h[8] -= r * 14; return h; };
  o.shell = t < 0.7 ? (bahn(S.w, t, _mag), _p3.set(_mag[0], _mag[1], _mag[2])) : null; o.shellR = [_mag[3], _mag[4]];
  if (t < 0.7) o.hand = auf([0, ..._mag]); else { const e = S.w[S.w.length - 1], a = S.w[0]; o.hand = bahn(glatt([[0.7, ...auf(e)], [0.8, ...auf([0, e[1] - 0.02, e[2] - 0.05, e[3] + 0.03], 0.012)], [1, ...auf(a)]]), t, _hand); }
}

/** Einwegrohr: leeres Rohr nach rechts unten wegwerfen, neues aus der Rückentrage nach vorn holen, vor dem Körper entsichern, auf die Schulter nehmen und spannen */
const ROHR = [[0, 0, 0, 0, 0, 0, 0], [0.04, 0, 0.012, 0.01, 0.05, 0, 0.03], [0.1, 0.03, -0.12, 0.02, -0.2, -0.1, -0.2], [0.19, 0.14, -0.55, 0.04, -0.7, -0.3, -0.6], [0.27, -0.05, -0.6, 0.02, 1.1, 0.1, 0.3], [0.43, -0.13, -0.02, -0.02, 0.8, 0.28, -0.28], [0.5, -0.13, 0.0, -0.02, 0.72, 0.28, -0.34], [0.66, -0.125, -0.005, -0.015, 0.7, 0.26, -0.3], [0.82, -0.01, 0.02, 0.0, 0.08, 0.02, -0.03], [0.88, 0, -0.006, 0.004, -0.015, 0, 0.01], [1, 0, 0, 0, 0, 0, 0]];
const ROHRSTOSS = [[0.56, 0.004, 0, 0.02, 0, 0.03], [0.84, -0.01, 0.008, 0.01, 0, 0], [0.92, 0, 0.004, 0.01, 0.01, 0]];
export function rohr(t, c, o) {
  bahn(ROHR, t, _pose); [o.px, o.py, o.pz, o.rx, o.ry, o.rz] = _pose; stoesse({ stoesse: ROHRSTOSS }, t, c.dur, o);
  o.tubeThrow = t > 0.17 && t < 0.27; o.charge = eins([[0, 0], [0.89, 0], [0.92, 0.022], [0.945, 0]], t);
  // linke Hand: am neuen Rohr nach vorn, Sicherungsstift ziehen, zurück an den Vordergriff
  const F = c.ud.fore, s = eins([[0, 0], [0.46, 0], [0.53, 1], [0.57, 1], [0.66, 0]], t); if (s > 0.001) o.lh = V(F.x - 0.035 * s - (t > 0.55 ? 0.06 * s : 0), F.y + 0.045 * s, F.z + 0.09 * s);
}
function stoesse(S, t, dur, o) { for (const s of S.stoesse) { const q = stoss((t - s[0]) * dur); if (q) { o.py += s[1] * q; o.pz += s[2] * q; o.rx += s[3] * q; o.ry += s[4] * q; o.rz += s[5] * q; } } }

/** Hüllkasten eines beweglichen Teils, bezogen auf seinen Sitz */
export function kasten(p) {
  const b = new THREE.Box3(), inv = new THREE.Matrix4(), m = new THREE.Matrix4(); p.updateWorldMatrix(true, true); inv.copy(p.matrixWorld).invert();
  p.traverse((o) => { if (o.isMesh && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld))); } }); return b;
}

const _pose = [], _hand = [], _mag = [], _hr = [];
/** Plan zum Zeitpunkt t (0…1) in die Pose o schreiben */
export function spiele(S, t, dur, o) {
  bahn(S.pose, t, _pose); [o.px, o.py, o.pz, o.rx, o.ry, o.rz] = _pose;
  stoesse(S, t, dur, o);
  for (const k of ['charge', 'chargeRot', 'boltZ', 'slide', 'cover']) if (S[k]) o[k] = eins(S[k], t);
  // Magazin
  let M = null; o.magVis = true;
  if (S.fall && t >= S.fall[0]) { if (t < S.fall[1]) { const s = (t - S.fall[0]) * dur, y = 4.9 * s * s + 0.25 * s; M = [-0.12 * s * Math.min(1, s * 6), -y, y * 0.12, -Math.max(0, s - 0.06) * 1.6, 0, Math.max(0, s - 0.06) * 1.2]; } else o.magVis = false; }
  else if (S.alt && t >= S.alt[0][0] && t < S.wurf) M = bahn(S.alt, t, _mag);
  else if (S.alt && t >= S.wurf) o.magVis = false;
  o.neuDa = t >= S.neu[0][0];
  if (t >= S.neu[0][0]) { M = bahn(S.neu, t, _mag); o.magVis = true; }
  o.mag = M || [0, 0, 0, 0, 0, 0];
  o.magAb = S.fall ? t >= S.fall[0] + 0.24 / dur : false;   // ab hier liegt das alte Magazin in der Welt
  // Hände
  let h = null; for (const [a, b] of S.halten) if (t >= a && t <= b) h = anMag(S.home, o.mag, S.griff);
  o.hand = h || bahn(S.hand, t, _hand); if (S.rechts) o.handR = bahn(S.rechts, t, _hr);
  return o;
}
