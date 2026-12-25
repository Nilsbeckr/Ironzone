import * as THREE from 'three';
import { frameQuat } from './hands.js';
import { bahn } from './nachladen.js';
import { griff, neu } from './griff.js';
import { OESE, RING_R } from '../combat/guns/others.js';

// Messer und Handgranate in der Ego-Ansicht: beide Hände laufen auf durchgehenden Bahnen im Kameraraum (m: x rechts, y oben, −z vorn; Zeiten in Sekunden).
//  – Messer: Säbelgriff, Schneide unten, Unterarm kommt von rechts unten hinter dem Griff; die linke Hand deckt vor der Brust.
//  – Granate: Waffe hängt am Riemen, rechte Hand holt die Granate, linke Hand zieht den Ring, Ausholen neben dem Kopf, Wurf über die Schulter.
// Ansehen und einstellen: tools/nahbogen.js

const { sin, cos, atan, PI } = Math, V = (a) => new THREE.Vector3(a[0], a[1], a[2]), _q = new THREE.Quaternion(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3(), _x = new THREE.Vector3(), _m = new THREE.Matrix4();
/** Haltung einer Hand als Zahlenreihe (Aufbau wie in nachladen.js): o Mitte des Gegriffenen, w Richtung zum Ellbogen, y Richtung der Zeigefingerseite, r Radius des Gegriffenen */
export function handlage(seite, o, w, y, r, p = {}) {
  const Y = V(y), W = V(w).normalize(); Y.addScaledVector(W, -Y.dot(W)).normalize(); frameQuat(seite > 0 ? Y.clone().cross(W) : W.clone().cross(Y), Y, _q);
  return [o[0], o[1], o[2], _q.x, _q.y, _q.z, _q.w, r, p.curl ?? 1, p.index ?? 1, p.drop ?? 0, p.tief ?? 0, p.thumb ?? 0.35, p.up ?? 0.4, p.phi ?? 0.25, p.vor ?? 0.02, 0, 0, 0, 0, p.schub ?? 0, p.hoch ?? 9, 0, 0, p.spreiz ?? 0];
}
/** Vorzeichen der Drehungen angleichen, damit die Bahn den kurzen Weg nimmt (ab: Stelle der Drehung) */
const glatt = (K, ab = 4) => { for (let i = 1; i < K.length; i++) { const a = K[i - 1], b = K[i]; let d = 0; for (let j = ab; j < ab + 4; j++) d += a[j] * b[j]; if (d < 0) for (let j = ab; j < ab + 4; j++) b[j] = -b[j]; } return K; };
/** zwei Handlagen mischen */
export function misch(a, b, k, out = []) { let d = 0; for (let j = 3; j < 7; j++) d += a[j] * b[j]; for (let j = 0; j < a.length; j++) { const v = j > 2 && j < 7 && d < 0 ? -b[j] : b[j]; out[j] = a[j] + (v - a[j]) * k; } return out; }
const weich = (a, b, t) => { const u = Math.max(0, Math.min(1, (t - a) / (b - a))); return u * u * (3 - 2 * u); };

// ------------------------------------------------------------------ Messer
const PHI = atan(0.5);   // so schräg liegt der Griff in der Hand
/** Rahmen der Schießhand am Messer (Waffenraum: Klinge −z, Rücken +y): Handfläche rechts am Griff; knick = Handgelenk zum Kleinfinger hin geneigt */
export const messerGriff = (knick) => ({ o: new THREE.Vector3(0, -0.0016, -0.008), x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, sin(PHI), -cos(PHI)), r: 0.0122, tief: 0.0028, schub: 0.5, drop: knick, thumb: 0, thumbUp: 0.1 + 0.52 * weich(0.02, 0.32, knick), dq: 0.010 * (1 - weich(0.02, 0.32, knick)), index: 1, phi: 0.2 });   // gestrecktes Handgelenk: Daumen liegt vorn am Griff; gerades: er schließt sich über die Finger
/** Lage des Messers: o Griffmitte, f Richtung des Unterarms (Ellbogen -> Hand), p Einwärtsdrehung (0 = Daumen oben, + = Handrücken nach oben), w Winkel zwischen Unterarm und Klinge */
const lage = (t, o, f, p, w) => [t, ...o, ...f, p, w];
const OFFEN = { curl: 0.44, thumb: 0.5, up: 0.5, spreiz: 0.32 }, LOCKER = { curl: 0.66, thumb: 0.42, up: 0.45, spreiz: 0.2 };
export const T = {   // Zahlen zum Einstellen (tools/nahbogen.js ändert sie im laufenden Spiel und ruft baue())
  ruhe: [[0.185, -0.185, -0.41], [-0.36, 0.36, -0.86], 0.62, 0.78], ruheL: [[-0.205, -0.195, -0.43], [-0.42, -0.78, 0.46], [0.90, -0.33, 0.27], 0.066, OFFEN],
  lauf: [[0.17, -0.235, -0.35], [-0.28, 0.62, -0.73], 0.45, 0.95], laufL: [[-0.18, -0.25, -0.35], [-0.22, -0.72, 0.66], [0.6, 0.45, 0.66], 0.022, { curl: 1, thumb: 0.05, up: 0.2 }],
  nade: { WR: [0.74, -0.46, 0.49], YR: [-0.02, 0.90, 0.42], WL: [-0.73, -0.54, 0.42], YL: [0.58, -0.08, 0.80], griff: 0.008, haken: { curl: 1, index: 0.47, thumb: 0, up: 0.25 } },
};
/** Angriffe: Bahn des Messers und der linken Hand; hit = Klinge ist am weitesten vorn */
const ANGRIFF = [
  { dauer: 0.58, hit: 0.16, messer: (R) => [lage(0, ...R), lage(0.085, [0.235, -0.18, -0.30], [-0.22, 0.16, -0.96], 0.55, 0.6), lage(0.155, [0.075, -0.125, -0.62], [-0.18, 0.16, -0.97], 0.95, 0.5), lage(0.2, [0.065, -0.12, -0.635], [-0.18, 0.16, -0.97], 1.08, 0.5), lage(0.34, [0.165, -0.175, -0.45], [-0.32, 0.26, -0.91], 0.8, 0.66), lage(0.58, ...R)],
    links: (L) => [[0, ...handlage(-1, ...L)], [0.09, ...handlage(-1, [-0.175, -0.165, -0.47], [-0.38, -0.72, 0.58], L[2], 0.066, OFFEN)], [0.19, ...handlage(-1, [-0.235, -0.255, -0.32], [-0.42, -0.70, 0.58], L[2], 0.045, LOCKER)], [0.36, ...handlage(-1, [-0.215, -0.215, -0.39], L[1], L[2], 0.045, LOCKER)], [0.58, ...handlage(-1, ...L)]] },
  // Schnitt von rechts nach links, Handfläche oben, Schneide voran, die Klinge schleppt nach
  { dauer: 0.62, hit: 0.18, messer: (R) => [lage(0, ...R), lage(0.1, [0.295, -0.07, -0.40], [0.05, 0.42, -0.90], -0.35, 1.05), lage(0.155, [0.20, -0.045, -0.50], [-0.10, 0.26, -0.96], -0.9, 1.1), lage(0.205, [0.01, -0.09, -0.52], [-0.42, 0.10, -0.90], -0.95, 1.08), lage(0.265, [-0.145, -0.165, -0.45], [-0.70, 0.02, -0.71], -0.6, 0.95), lage(0.42, [0.07, -0.225, -0.40], [-0.50, 0.30, -0.81], 0.25, 0.85), lage(0.62, ...R)],
    links: (L) => [[0, ...handlage(-1, ...L)], [0.12, ...handlage(-1, [-0.185, -0.18, -0.44], L[1], L[2], 0.066, OFFEN)], [0.25, ...handlage(-1, [-0.27, -0.29, -0.33], [-0.42, -0.72, 0.55], L[2], 0.045, LOCKER)], [0.42, ...handlage(-1, [-0.23, -0.235, -0.38], L[1], L[2], 0.042, LOCKER)], [0.62, ...handlage(-1, ...L)]] },
  // Rückhand von links nach rechts, Handrücken oben
  { dauer: 0.62, hit: 0.19, messer: (R) => [lage(0, ...R), lage(0.11, [-0.075, -0.105, -0.40], [-0.78, 0.24, -0.58], 1.25, 0.95), lage(0.165, [0.0, -0.085, -0.50], [-0.52, 0.18, -0.83], 1.45, 1.08), lage(0.215, [0.185, -0.10, -0.53], [-0.10, 0.15, -0.98], 1.45, 1.05), lage(0.28, [0.29, -0.155, -0.46], [0.16, 0.18, -0.97], 1.2, 0.95), lage(0.42, [0.235, -0.195, -0.42], [-0.18, 0.30, -0.94], 0.85, 0.82), lage(0.62, ...R)],
    links: (L) => [[0, ...handlage(-1, ...L)], [0.11, ...handlage(-1, [-0.245, -0.245, -0.38], L[1], L[2], 0.042, LOCKER)], [0.24, ...handlage(-1, [-0.185, -0.17, -0.45], [-0.36, -0.74, 0.57], L[2], 0.066, OFFEN)], [0.62, ...handlage(-1, ...L)]] },
];

// ------------------------------------------------------------------ Granate
/** Zeitplan (s): Ring gezogen, ausgeholt (hier hält die gedrückte Taste an), losgelassen, Waffe kommt zurück, fertig */
export const WURF = { ring: 0.5, halt: 0.74, los: 0.90, zurueck: 1.0, ende: 1.46 };
/** Lage der Granate in der rechten Hand: Zünder zur Zeigefingerseite, Bügel in der Handfläche, Ring vom Handgelenk weg; sie sitzt etwas höher als die Handmitte, der Zeigefinger liegt unter dem Zünder */
export const NADE_Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V([0, 0, -1]), V([0, 1, 0]), V([1, 0, 0]))), NADE_O = new THREE.Vector3(0, 0.011, 0);
const RUND = { curl: 1, thumb: 0.05, up: 0.5, phi: 0.3 };
/** Mitte und Richtung des letzten Zeigefingerglieds einer Handlage */
function kuppe(h, seite) { const J = griff(neu(), h[7], { curl: h[8], index: h[9], drop: h[10], tief: h[11], thumb: h[12], thumbUp: h[13], phi: h[14], vor: h[15] }), a = V(J.F[0][2]), b = V(J.F[0][3]), q = new THREE.Quaternion(h[3], h[4], h[5], h[6]); for (const p of [a, b]) { if (seite < 0) p.z *= -1; p.applyQuaternion(q); } return { ort: a.clone().lerp(b, 0.42), vor: b.sub(a).normalize() }; }
function wurfbahnen() {
  const { WR, YR, WL, YL, griff: RG, haken: HAKEN } = T.nade, R = (t, o, w, y, r = 0.031, p = RUND) => [t, ...handlage(1, o, w, y, r, p)], L = (t, o, w, y, r, p) => [t, ...handlage(-1, o, w, y, r, p)];
  const rechts = glatt([
    R(0.2, [0.24, -0.44, -0.32], [0.45, -0.75, 0.5], [-0.2, 0.7, -0.4]), R(0.37, [0.082, -0.148, -0.432], WR, YR), R(0.47, [0.076, -0.142, -0.428], WR, YR), R(0.525, [0.098, -0.138, -0.42], [0.77, -0.42, 0.48], [-0.05, 0.92, 0.38]),
    R(0.63, [0.27, -0.055, -0.375], [0.42, -0.84, 0.34], [-0.62, 0.45, 0.05]), R(0.74, [0.43, 0.06, -0.16], [0.10, -0.98, -0.12], [-0.92, 0.05, -0.35]),
    R(0.805, [0.36, 0.165, -0.31], [0.12, -0.96, 0.18], [-0.95, 0.0, -0.25]), R(0.85, [0.225, 0.17, -0.48], [0.18, -0.88, 0.42], [-0.95, -0.05, 0.0]), R(0.90, [0.085, 0.105, -0.62], [0.24, -0.72, 0.65], [-0.93, -0.12, 0.2], 0.034, { ...RUND, curl: 0.8 }),
    R(0.945, [0.0, 0.0, -0.65], [0.33, -0.5, 0.8], [-0.88, -0.3, 0.2], 0.055, { curl: 0.4, thumb: 0.65, up: 0.4, spreiz: 0.3 }), R(1.02, [-0.10, -0.17, -0.57], [0.48, -0.36, 0.8], [-0.8, -0.5, 0.2], 0.05, { curl: 0.45, thumb: 0.6, up: 0.4, spreiz: 0.2 }), R(1.13, [-0.13, -0.44, -0.42], [0.5, -0.5, 0.7], [-0.75, -0.5, 0.2], 0.05, { curl: 0.55, thumb: 0.5, up: 0.4 }),
  ]);
  // Der linke Zeigefinger greift von oben durch den Ring: Ringmitte liegt einen Ringradius vor der Öse, in Zugrichtung (vom rechten Handgelenk weg)
  const q = new THREE.Quaternion(rechts[2][4], rechts[2][5], rechts[2][6], rechts[2][7]).normalize(), zug = V([0, 0, -1]).applyQuaternion(q), oese = V(OESE).applyQuaternion(NADE_Q).add(NADE_O).applyQuaternion(q).add(V(rechts[2].slice(1, 4)));
  const ziel = oese.clone().addScaledVector(zug, RING_R + 0.001), an = (t, d, r, p, w = WL, y = YL) => { const h = handlage(-1, [0, 0, 0], w, y, r, p), k = kuppe(h, -1).ort; for (let i = 0; i < 3; i++) h[i] = ziel.getComponent(i) + d[i] - k.getComponent(i); return [t, ...h]; };
  const links = glatt([
    L(0.2, [-0.22, -0.44, -0.30], [-0.55, -0.7, 0.45], [0.3, 0.3, 0.9], 0.03, { curl: 0.7 }), an(0.35, [-0.055, 0.03, 0.02], 0.022, { ...HAKEN, curl: 0.75, index: 0.4 }), an(0.42, [-0.002, 0.004, 0], RG + 0.0015, HAKEN), an(0.475, [0, 0, 0], RG, HAKEN),
    an(0.53, [zug.x * 0.12, zug.y * 0.04 - 0.02, zug.z * 0.03 + 0.02], RG, HAKEN, [-0.84, -0.36, 0.40], [0.25, 0.35, 0.90]), L(0.63, [-0.225, -0.155, -0.42], [-0.55, -0.68, 0.48], [0.5, 0.2, 0.84], 0.022, { curl: 0.85, thumb: 0.3 }),
    L(0.76, [-0.17, -0.105, -0.56], [-0.34, -0.62, 0.71], [0.92, -0.25, 0.22], 0.066, OFFEN), L(0.84, [-0.185, -0.14, -0.52], [-0.36, -0.66, 0.66], [0.90, -0.25, 0.26], 0.06, OFFEN),
    L(0.96, [-0.235, -0.31, -0.36], [-0.42, -0.75, 0.50], [0.85, -0.1, 0.4], 0.045, LOCKER), L(1.06, [-0.22, -0.48, -0.30], [-0.42, -0.75, 0.50], [0.85, -0.1, 0.4], 0.045, LOCKER),
  ]);
  // Ring am Zeigefinger (im Rahmen der linken Hand): Öse zeigt zur Granate, der Finger steht senkrecht in der Ringebene
  const h = links[3].slice(1), K = kuppe(h, -1), N = K.vor.clone().addScaledVector(zug, -K.vor.dot(zug)).normalize(), Y = zug.clone().negate(), M = new THREE.Matrix4().makeBasis(N, Y, N.clone().cross(Y)), c = V(h).add(K.ort).addScaledVector(zug, -RING_R); M.setPosition(c);
  const ringRel = new THREE.Matrix4().compose(V(h), new THREE.Quaternion(h[3], h[4], h[5], h[6]).normalize(), new THREE.Vector3(1, 1, 1)).invert().multiply(M);
  return { rechts, links, ringRel };
}
/** Lage des Rings in der linken Hand */
export const ringLage = () => daten().wurf.ringRel;
/** Waffe während des Wurfs: kurz anheben, dann am Riemen nach rechts unten aus dem Bild, am Ende mit kleinem Überschwinger zurück [x y z, Drehung x y z] */
const WEG = [0.075, -0.42, 0.02, -0.55, 0.22, 0.42], NULL6 = [0, 0, 0, 0, 0, 0];
const waffenbahn = () => [[0, ...NULL6], [0.05, 0.002, 0.007, 0.004, 0.03, 0, -0.02], [0.2, ...WEG], [WURF.zurueck, ...WEG], [WURF.ende - 0.13, 0.006, -0.012, -0.004, 0.035, 0.01, 0.03], [WURF.ende, ...NULL6]];

let BAHN = null;
/** alle Bahnen aus den Zahlen oben rechnen */
export function baue() { BAHN = { wurf: wurfbahnen(), waffe: waffenbahn(), ruheL: handlage(-1, ...T.ruheL), laufL: handlage(-1, ...T.laufL), angriff: ANGRIFF.map((A) => ({ dauer: A.dauer, hit: A.hit, messer: A.messer(T.ruhe), links: glatt(A.links(T.ruheL)) })) }; return BAHN; }
const daten = () => BAHN || baue();
export const angriff = (i) => daten().angriff[i % ANGRIFF.length];
export { ANGRIFF };

const _l = [], _h = [], _hl = [], _w = [], _r = [], _li = [];
/** Messer und linke Hand für dieses Bild. s: { art, t (Zeit seit Beginn des Angriffs oder −1), lauf 0…1, ph Schrittphase, gehen 0…1, zeit }.
 *  Ergebnis: pos/quat des Messers im Kameraraum, knick des Handgelenks, links = Handlage */
export function messer(s, out) {
  const D = daten(), A = s.t >= 0 ? D.angriff[s.art % D.angriff.length] : null, R = T.ruhe, r = [...R[0], ...R[1], R[2], R[3]], k = s.lauf, S = sin(s.ph), a = A ? 1 - weich(A.dauer - 0.2, A.dauer, s.t) * 1 : 0, lauf = k * (1 - a);
  const Z = [...T.lauf[0], ...T.lauf[1], T.lauf[2], T.lauf[3]]; Z[0] += S * 0.018; Z[1] += S * 0.05; Z[2] -= S * 0.085; Z[4] += S * 0.16;   // Sprint: Arme schwingen gegengleich
  const p = A ? bahn(A.messer, s.t, _l) : r; for (let i = 0; i < 8; i++) _h[i] = p[i] + (Z[i] - p[i]) * lauf;
  const atem = sin(s.zeit * 1.35), g = s.gehen * (1 - lauf); _h[0] += sin(s.ph - 0.5) * 0.006 * g; _h[1] += atem * 0.0022 - Math.abs(sin(s.ph - 0.3)) * 0.007 * g; _h[2] -= sin(s.ph - 0.5) * 0.008 * g; _h[6] += sin(s.zeit * 0.9 + 1) * 0.02;
  _f.set(_h[3], _h[4], _h[5]).normalize(); _u.set(-sin(_h[6]), cos(_h[6]), 0).addScaledVector(_f, -(-sin(_h[6]) * _f.x + cos(_h[6]) * _f.y)).normalize(); const w = _h[7];
  _b.copy(_f).multiplyScalar(cos(w)).addScaledVector(_u, sin(w)); _s.copy(_f).multiplyScalar(-sin(w)).addScaledVector(_u, cos(w)); _x.crossVectors(_b, _s);   // Klinge, Rücken
  out.quat.setFromRotationMatrix(_m.makeBasis(_x, _s, _u.copy(_b).negate())); out.pos.set(_h[0], _h[1], _h[2]); if (out.f) { out.f.copy(_f); out.p = _h[6]; } out.knick = Math.max(-0.1, PI / 2 - PHI - w);
  const lz = D.laufL.slice(); lz[0] -= S * 0.015; lz[1] -= S * 0.05; lz[2] += S * 0.085; const li = A ? bahn(A.links, s.t, _hl) : D.ruheL; misch(li, lz, lauf, _li); _li[0] -= sin(s.ph - 0.5) * 0.004 * g; _li[1] += sin(s.zeit * 1.35 - 0.5) * 0.0026 - Math.abs(sin(s.ph + 1.2)) * 0.006 * g; _li[2] += sin(s.ph - 0.5) * 0.008 * g; out.links = _li;
  return out;
}
/** Granatwurf zum Zeitpunkt t: rechts/links = Handlagen (null: Hand ist an der Waffe), waffe = Versatz der Waffe, nade = Granate in der Hand, ring: 0 Splint steckt, 1 gezogen, 2 weggeworfen; immer = auch außerhalb des Bildes (Soldaten von außen) */
export function wurf(t, zeit, out, immer = false) {
  const D = daten(), da = t > 0.2, R = D.wurf.rechts, L = D.wurf.links; out.waffe = bahn(D.waffe, t, _w); out.rechts = immer || (da && t < R[R.length - 1][0]) ? bahn(R, Math.max(0.2, Math.min(R[R.length - 1][0], t)), _r) : null; out.links = immer || (da && t < L[L.length - 1][0]) ? bahn(L, Math.max(0.2, Math.min(L[L.length - 1][0], t)), _hl) : null; out.weg = t > 0.15 && t < WURF.zurueck + 0.06;
  const h = weich(WURF.ring + 0.12, WURF.halt, t) * (1 - weich(WURF.halt, WURF.halt + 0.06, t)); if (h > 0 && out.links) { out.links[1] += sin(zeit * 2.1) * 0.003 * h; out.links[0] += sin(zeit * 1.3) * 0.002 * h; }
  out.nade = da && t < WURF.los; out.haken = weich(0.36, 0.425, t); out.ring = t < WURF.ring - 0.025 ? 0 : t < WURF.ring + 0.15 ? 1 : 2; return out;   // haken: wie weit der Zeigefinger den Ring schon aufgerichtet hat
}
