import * as THREE from 'three';
import { G } from '../core/context.js';
import { Soldier, HIP_H } from './soldier.js';
import { UNIT, part, M, makeKit, addUnit, HEAD_H } from './body.js';
import { woundify } from './wounds.js';
import { clothNormal } from '../core/camo.js';
import { angleDiff, clamp, lerp, rand, makeRng } from '../core/utils.js';
import { raySphere, rayCapsule } from '../combat/ballistics.js';
import { exposure } from '../ai/vision.js';
const _see = new THREE.Vector3();

// Zombies: Körper wie die Soldaten (gleiche Baugruppen, Trefferzonen, Wunden und Ragdolls), aber mit verwester Haut, zerrissener,
// verdreckter und blutiger Kleidung. Haltung: vorgebeugt, Kopf schief, Arme greifen nach vorn oder hängen schlaff; manche humpeln,
// manche rennen, manche kriechen (mit oder ohne Unterschenkel) und ziehen sich mit den Armen über den Boden.
// Angriff: zupacken (bremst den Spieler), Kopf schnellt vor, Biss. Kopftreffer töten sofort, der Rumpf hält viel aus.

// ---------------------------------------------------------------- Texturen
const SKINS = [[120, 124, 102], [116, 106, 96], [102, 110, 90], [132, 122, 112], [92, 88, 78], [122, 118, 98]];   // fahl, grau-grünlich
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, rep = 1) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep !== 1) t.repeat.set(rep, rep); return t; };
function softDot(x, cx, cy, rx, ry, col, a) { x.save(); x.translate(cx, cy); x.scale(rx, ry); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); }
/** Haut: fleckig, Blutergüsse, durchscheinende Adern, Kratzer */
function skinBase(x, W, H, C, r, k = 1) {
  x.fillStyle = `rgb(${C})`; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 300 * k; i++) {
    const t = r(), col = t < 0.35 ? `${C[0] * 0.78 | 0},${C[1] * 0.8 | 0},${C[2] * 0.74 | 0}` : t < 0.55 ? `${C[0] * 0.9 + 14 | 0},${C[1] * 0.72 | 0},${C[2] * 0.86 + 10 | 0}` : t < 0.75 ? `${C[0] * 0.92 | 0},${C[1] * 1.02 | 0},${C[2] * 0.78 | 0}` : `${C[0] * 1.08 | 0},${C[1] * 1.06 | 0},${C[2] * 1.0 | 0}`;
    softDot(x, r() * W, r() * H, 8 + r() * 46 * k, 8 + r() * 46 * k, col, 0.12 + r() * 0.16);
  }
  for (let i = 0; i < 22 * k; i++) softDot(x, r() * W, r() * H, 12 + r() * 40, 10 + r() * 30, t3(r() < 0.5 ? [92, 60, 92] : [86, 92, 60]), 0.16 + r() * 0.18);   // Hämatome, grünliche Verfärbung
  // Adern: dunkle, verzweigte Linien
  x.lineCap = 'round';
  for (let i = 0; i < 26 * k; i++) {
    let px = r() * W, py = r() * H, a = r() * 6.28; const n = 8 + r() * 18;
    x.strokeStyle = `rgba(${48 + r() * 20 | 0},${44 + r() * 14 | 0},${70 + r() * 24 | 0},${0.18 + r() * 0.22})`; x.lineWidth = 0.8 + r() * 1.8;
    x.beginPath(); x.moveTo(px, py);
    for (let j = 0; j < n; j++) { a += (r() - 0.5) * 0.9; px += Math.cos(a) * 5; py += Math.sin(a) * 5; x.lineTo(px, py); if (r() < 0.12) { x.stroke(); x.lineWidth *= 0.7; x.beginPath(); x.moveTo(px, py); } }
    x.stroke();
  }
  // Poren / Unreinheiten
  for (let i = 0; i < 2600 * k; i++) { x.fillStyle = r() < 0.5 ? 'rgba(40,30,25,0.10)' : 'rgba(255,240,220,0.06)'; x.fillRect(r() * W, r() * H, 1 + r() * 1.5, 1 + r() * 1.5); }
}
const t3 = (c) => `${c[0]},${c[1]},${c[2]}`;
/** Relief aus der gemalten Textur: dunkel = tiefer (Wunden, Augenhöhlen, Falten), dazu feines Porenrauschen -> Normalenkarte (Tangentenraum) */
function normalFrom(src, k = 2.2, pores = 1, seed = 1) {
  const W = src.width, H = src.height, d = src.getContext('2d').getImageData(0, 0, W, H).data, h = new Float32Array(W * H), r = makeRng(seed);
  for (let i = 0; i < W * H; i++) h[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255 + (r() - 0.5) * 0.05 * pores;
  const [c, x] = canvas(W, H), img = x.createImageData(W, H), o = img.data;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const l = h[j * W + (i + W - 1) % W], rr = h[j * W + (i + 1) % W], u = h[((j + H - 1) % H) * W + i], dd = h[((j + 1) % H) * W + i];
    const nx = (l - rr) * k, ny = (dd - u) * k, L = Math.hypot(nx, ny, 1), q = (j * W + i) * 4;
    o[q] = (nx / L * 0.5 + 0.5) * 255; o[q + 1] = (ny / L * 0.5 + 0.5) * 255; o[q + 2] = (1 / L * 0.5 + 0.5) * 255; o[q + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** Blut: eingetrocknete, dunkle Flecken mit Rinnsalen nach unten (Bild unten = Körper unten) */
function blood(x, W, H, r, n, big = 1, wet = 0.5) {
  for (let i = 0; i < n; i++) {
    const cx = r() * W, cy = r() * H * 0.85, R = (14 + r() * 42) * big;
    for (let k = 0; k < 14; k++) softDot(x, cx + (r() - 0.5) * R * 1.4, cy + (r() - 0.5) * R, R * (0.3 + r() * 0.6), R * (0.25 + r() * 0.5), r() < wet ? '96,8,6' : '58,14,10', 0.25 + r() * 0.35);
    // Rinnsale
    for (let k = 0; k < 4 + r() * 6; k++) {
      let px = cx + (r() - 0.5) * R, py = cy; const len = 20 + r() * 110 * big; x.strokeStyle = `rgba(${70 + r() * 30 | 0},8,6,${0.35 + r() * 0.4})`; x.lineWidth = 1.5 + r() * 4;
      x.beginPath(); x.moveTo(px, py); for (let s = 0; s < len; s += 6) { px += (r() - 0.5) * 2.5; py += 6; x.lineTo(px, py); } x.stroke();
      x.fillStyle = x.strokeStyle; x.beginPath(); x.arc(px, py, x.lineWidth * 0.9, 0, 7); x.fill();
    }
  }
  for (let i = 0; i < 90 * big; i++) { x.fillStyle = `rgba(${80 + r() * 30 | 0},6,4,${0.4 + r() * 0.5})`; x.beginPath(); x.arc(r() * W, r() * H, 0.8 + r() * 2.8, 0, 7); x.fill(); }   // Spritzer
}
/** offene Wunde (Riss, Biss): rotes Fleisch, dunkler Grund, blasser Rand */
function gash(x, cx, cy, len, a, w, r) {
  x.save(); x.translate(cx, cy); x.rotate(a);
  const g = x.createLinearGradient(0, -w, 0, w); g.addColorStop(0, 'rgba(160,80,70,0)'); g.addColorStop(0.3, 'rgba(120,20,16,0.95)'); g.addColorStop(0.5, 'rgba(40,4,4,1)'); g.addColorStop(0.7, 'rgba(120,20,16,0.95)'); g.addColorStop(1, 'rgba(160,80,70,0)');
  x.fillStyle = g; x.beginPath(); x.moveTo(-len / 2, 0); for (let i = 0; i <= 10; i++) { const t = i / 10; x.lineTo(-len / 2 + t * len, -w * Math.sin(t * Math.PI) * (0.7 + r() * 0.5)); } for (let i = 10; i >= 0; i--) { const t = i / 10; x.lineTo(-len / 2 + t * len, w * Math.sin(t * Math.PI) * (0.7 + r() * 0.5)); } x.fill();
  x.restore();
}
/** Gesicht (UV des Kopfmodells, wie die Soldatengesichter): eingefallene Augen, milchige Pupillen, zurückgezogene Lippen, Zähne, Blut am Kinn */
function zombieFace(v) {
  const W = 1024, H = 512, [c, x] = canvas(W, H), r = makeRng(9001 + v * 131), C = SKINS[v % SKINS.length];
  const U = (px, d = 0.083) => W / 2 + Math.atan2(px, d) / (Math.PI * 2) * W, V = (py) => H - (py + HEAD_H) / (2 * HEAD_H) * H;
  skinBase(x, W, H, C, r, 1.9);
  for (let i = 0; i < 14; i++) softDot(x, r() * W, V(-0.09 + r() * 0.17), 20 + r() * 60, 16 + r() * 40, r() < 0.5 ? '70,78,52' : '96,70,84', 0.2 + r() * 0.2);   // Verwesungsflecken
  // Haare: schütter, verfilzt, kahle Stellen (oben und hinten)
  const hair = [[34, 28, 22], [52, 46, 40], [96, 90, 80], [20, 18, 16]][v % 4];
  for (let i = 0; i < 26000; i++) {
    const u = r(), py = -0.065 + r() * 0.19, a = Math.abs(u - 0.5) * 2, edge = a < 0.32 ? 0.068 : a < 0.5 ? 0.04 : a < 0.66 ? 0.0 : -0.055;
    if (py < edge) continue; if (Math.sin(u * 37 + v) * Math.cos(py * 90 + v * 3) > 0.55) continue;   // kahle Flecken
    x.strokeStyle = `rgba(${hair[0] + r() * 20 | 0},${hair[1] + r() * 18 | 0},${hair[2] + r() * 14 | 0},0.62)`; x.lineWidth = 1.7; const px = u * W, yy = V(py);
    x.beginPath(); x.moveTo(px, yy); x.lineTo(px + (r() - 0.5) * 6, yy + 3 + r() * 9); x.stroke();
  }
  // Augenhöhlen: tief, dunkel violett
  for (const sx of [-1, 1]) { softDot(x, U(sx * 0.031), V(0.008), 66, 40, '46,24,36', 0.8); softDot(x, U(sx * 0.031), V(0.006), 44, 26, '20,8,14', 0.85); softDot(x, U(sx * 0.036), V(-0.008), 40, 16, '60,30,44', 0.5); }   // tiefe, violette Augenhöhlen, Tränensäcke
  // Augen: milchig-gelb, verwaschene Iris, rote Äderchen
  for (const sx of [-1, 1]) {
    const ex = U(sx * 0.031), ey = V(0.0115), ew = 19, eh = 8 + v % 3;
    x.save(); x.beginPath(); x.ellipse(ex, ey, ew, eh, 0, 0, 7); x.clip();
    x.fillStyle = '#958b6c'; x.fillRect(ex - 40, ey - 20, 80, 40);
    softDot(x, ex, ey - 1, 11, 11, '150,150,140', 0.65); softDot(x, ex, ey - 1, 5, 5, '110,108,100', 0.5);
    x.strokeStyle = 'rgba(150,30,25,0.55)'; x.lineWidth = 1; for (let i = 0; i < 9; i++) { const a = r() * 6.28; x.beginPath(); x.moveTo(ex + Math.cos(a) * ew, ey + Math.sin(a) * eh); x.lineTo(ex + Math.cos(a) * ew * 0.4, ey + Math.sin(a) * eh * 0.4); x.stroke(); }
    x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(ex - 40, ey - 20, 80, 11); x.restore();
    x.strokeStyle = 'rgba(30,12,14,.9)'; x.lineWidth = 3; x.beginPath(); x.ellipse(ex, ey, ew, eh, 0, Math.PI * 1.02, Math.PI * 1.98); x.stroke();
  }
  // Nase: dunkle, eingesunkene Nasenlöcher, verfärbte Spitze
  softDot(x, U(0), V(-0.016), 18, 22, '90,52,56', 0.45);
  for (const sx of [-1, 1]) { x.fillStyle = 'rgba(20,6,6,.95)'; x.beginPath(); x.ellipse(U(sx * 0.0065), V(-0.0262), 4.5, 4, 0, 0, 7); x.fill(); }
  // Mund: zurückgezogene Lippen, Zahnfleisch, gelbe Zähne mit Lücken
  const mx = U(0), my = V(-0.048);
  x.fillStyle = '#1c0504'; x.beginPath(); x.ellipse(mx, my + 3, 38, 21, 0, 0, 7); x.fill();
  softDot(x, mx, my + 4, 26, 13, '0,0,0', 0.8);   // Rachen
  x.fillStyle = '#6a1712'; x.fillRect(mx - 33, my - 14, 66, 5); x.fillRect(mx - 31, my + 9, 62, 5);
  for (let i = 0; i < 11; i++) {
    if (r() < 0.14) continue; const tx = mx - 30 + i * 5.6, tw = 4.2;
    x.fillStyle = `rgb(${190 + r() * 30 | 0},${170 + r() * 25 | 0},${110 + r() * 30 | 0})`; x.fillRect(tx, my - 10, tw, 7 + r() * 3); if (r() > 0.2) x.fillRect(tx + 1, my + 3, tw, 6 + r() * 3);
  }
  x.strokeStyle = 'rgba(70,14,12,.9)'; x.lineWidth = 4; x.beginPath(); x.ellipse(mx, my + 3, 39, 22, 0, 0, 7); x.stroke();   // aufgesprungene Lippen
  // Blut: um den Mund verschmiert, über Kinn und Hals gelaufen
  softDot(x, mx, my + 8, 50, 26, '80,6,4', 0.75);
  for (let k = 0; k < 16; k++) {
    let px = mx + (r() - 0.5) * 64, py = my + 14; const len = 20 + r() ** 1.6 * 150, w0 = 1.5 + r() * 5, col = `${60 + r() * 40 | 0},${4 + r() * 6 | 0},3`;
    for (let q = 0; q < len; q += 3) { const w = w0 * (1 - q / len * 0.75); x.fillStyle = `rgba(${col},${0.85 - q / len * 0.3})`; x.beginPath(); x.ellipse(px, py, w / 2, 2.4, 0, 0, 7); x.fill(); px += (r() - 0.5) * 1.6; py += 3; }
    x.fillStyle = `rgba(${col},0.9)`; x.beginPath(); x.ellipse(px, py + 1, w0 * 0.45 + 1, w0 * 0.55 + 1.5, 0, 0, 7); x.fill();   // Tropfen am Ende
  }
  blood(x, W, H, r, 2 + v % 3, 0.7, 0.6);
  // Wunden: Riss an Wange oder Stirn
  for (let i = 0; i < 1 + v % 2; i++) { const sx = r() < 0.5 ? -1 : 1; gash(x, U(sx * (0.04 + r() * 0.03)), V(-0.01 + r() * 0.07), 40 + r() * 50, (r() - 0.5) * 1.5, 7 + r() * 6, r); }
  return tex(c);
}
/** Körperhaut (Arme, Hände, Füße) */
function bodySkin(v) {
  const W = 512, H = 512, [c, x] = canvas(W, H), r = makeRng(4401 + v * 77), C = SKINS[v % SKINS.length];
  skinBase(x, W, H, C, r, 0.8);
  for (let i = 0; i < 3; i++) { const cx = r() * W, cy = r() * H; for (let k = 0; k < 4; k++) gash(x, cx + k * 9, cy + k * 3, 40 + r() * 30, 1.1 + (r() - 0.5) * 0.3, 3 + r() * 2, r); }   // Kratzspuren
  { const cx = r() * W, cy = r() * H * 0.7; for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; gash(x, cx + Math.cos(a) * 26, cy + Math.sin(a) * 18, 10, a + 1.57, 4, r); } softDot(x, cx, cy, 22, 16, '100,10,8', 0.8); }   // Bisswunde
  for (let i = 0; i < 40; i++) softDot(x, r() * W, r() * H, 10 + r() * 30, 8 + r() * 26, '64,50,34', 0.15 + r() * 0.2);   // Erde
  blood(x, W, H, r, 4, 0.6, 0.5);
  return tex(c);
}
const CLOTH = {
  plaid: (x, W, H, r, v) => { const a = [[120, 28, 26], [38, 62, 98], [52, 80, 48]][v % 3]; x.fillStyle = `rgb(${a})`; x.fillRect(0, 0, W, H); for (let i = 0; i < W; i += 32) { x.fillStyle = 'rgba(15,15,15,0.42)'; x.fillRect(i, 0, 12, H); x.fillRect(0, i, W, 12); x.fillStyle = 'rgba(220,210,180,0.16)'; x.fillRect(i + 20, 0, 2, H); x.fillRect(0, i + 20, W, 2); } },
  tee: (x, W, H, r) => { x.fillStyle = 'rgb(196,186,160)'; x.fillRect(0, 0, W, H); for (let i = 0; i < 26; i++) softDot(x, r() * W, r() * H, 30 + r() * 60, 30 + r() * 60, '170,150,90', 0.25); },
  gown: (x, W, H, r) => { x.fillStyle = 'rgb(140,168,170)'; x.fillRect(0, 0, W, H); for (let j = 0; j < H; j += 18) for (let i = (j / 18 % 2) * 9; i < W; i += 18) { x.fillStyle = 'rgba(90,120,130,0.5)'; x.beginPath(); x.arc(i, j, 2.4, 0, 7); x.fill(); } },
  jacket: (x, W, H, r, v) => { x.fillStyle = v % 2 ? 'rgb(66,70,54)' : 'rgb(58,64,76)'; x.fillRect(0, 0, W, H); for (let i = 0; i < 3000; i++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.04)'; x.fillRect(r() * W, r() * H, 2, 2); } },
  office: (x, W, H, r) => { x.fillStyle = 'rgb(170,182,196)'; x.fillRect(0, 0, W, H); for (let i = 0; i < W; i += 10) { x.fillStyle = 'rgba(90,110,140,0.22)'; x.fillRect(i, 0, 2, H); } },
  jeans: (x, W, H, r) => { x.fillStyle = 'rgb(52,68,100)'; x.fillRect(0, 0, W, H); for (let i = -H; i < W; i += 4) { x.strokeStyle = r() < 0.5 ? 'rgba(20,30,50,0.25)' : 'rgba(160,175,200,0.12)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.stroke(); } for (let i = 0; i < 14; i++) softDot(x, r() * W, r() * H, 30 + r() * 50, 40 + r() * 70, '150,165,190', 0.18); },
  pants: (x, W, H, r) => { x.fillStyle = 'rgb(56,51,45)'; x.fillRect(0, 0, W, H); for (let i = 0; i < 3000; i++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.04)'; x.fillRect(r() * W, r() * H, 2, 1); } },
  khaki: (x, W, H, r) => { x.fillStyle = 'rgb(128,114,84)'; x.fillRect(0, 0, W, H); for (let i = 0; i < H; i += 3) { x.fillStyle = 'rgba(0,0,0,0.05)'; x.fillRect(0, i, W, 1); } },
};
/** Stoff: Grundmuster, Dreck (unten mehr), Blut, Risse mit Haut darunter */
function clothTex(kind, v, skinC) {
  const W = 512, H = 512, [c, x] = canvas(W, H), r = makeRng(7717 + v * 53 + kind.length * 11);
  CLOTH[kind](x, W, H, r, v);
  for (let i = 0; i < 60; i++) { const yb = r() ** 0.6 * H; softDot(x, r() * W, yb, 20 + r() * 70, 14 + r() * 50, r() < 0.6 ? '58,46,30' : '30,26,20', 0.08 + r() * 0.2 * (yb / H)); }   // Dreck
  blood(x, W, H, r, 3 + v % 3, 1.2, 0.45);
  // Risse und Löcher: ausgefranster Rand, darunter Haut (oder Dunkel)
  for (let i = 0; i < 5 + v % 4; i++) {
    const cx = r() * W, cy = r() * H, R = 8 + r() * 26, pts = []; for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; pts.push([cx + Math.cos(a) * R * (0.5 + r() * 0.8), cy + Math.sin(a) * R * (0.4 + r() * 0.9)]); }
    x.fillStyle = r() < 0.75 ? `rgb(${skinC[0] * 0.85 | 0},${skinC[1] * 0.85 | 0},${skinC[2] * 0.82 | 0})` : 'rgb(30,20,16)';
    x.beginPath(); x.moveTo(...pts[0]); for (const p of pts) x.lineTo(...p); x.fill();
    x.strokeStyle = 'rgba(225,215,190,0.35)'; x.lineWidth = 1; for (const p of pts) { x.beginPath(); x.moveTo(...p); x.lineTo(p[0] + (r() - 0.5) * 10, p[1] + (r() - 0.5) * 10); x.stroke(); }
    if (r() < 0.6) softDot(x, cx, cy, R * 0.8, R * 0.6, '90,8,6', 0.6);
  }
  return tex(c);
}
const MATS = new Map();
const cached = (k, fn) => { if (!MATS.has(k)) MATS.set(k, fn()); return MATS.get(k); };
const faceMat = (v) => cached('f' + v, () => { const t = zombieFace(v); return woundify(new THREE.MeshStandardMaterial({ map: t, normalMap: normalFrom(t.image, 2.4, 1, v), normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.6 }), undefined, 'skin'); });
const skinMat = (v) => cached('s' + v, () => { const t = bodySkin(v); return woundify(new THREE.MeshStandardMaterial({ map: t, normalMap: normalFrom(t.image, 2.6, 1.2, 50 + v), normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.62 }), undefined, 'skin'); });
const clothMat = (kind, v) => cached('c' + kind + v, () => woundify(new THREE.MeshStandardMaterial({ map: clothTex(kind, v, SKINS[v % SKINS.length]), normalMap: clothNormal(), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.93 }), undefined, 'cloth'));

// ---------------------------------------------------------------- Kopf und Haare
const gsn = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HEADS = new Map();
/** Zombiekopf: Schädel des Soldatenkopfs, aber hager – tiefe Augenhöhlen, eingefallene Wangen und Schläfen, spitze Jochbeine,
 *  herabhängender Unterkiefer (Mund offen, Mundhöhle eingezogen). Gesicht nach -Z, Koordinaten wie UNIT.head. */
function zombieHead(v) {
  if (HEADS.has(v)) return HEADS.get(v);
  const jaw = 0.006 + (v % 4) * 0.0042, HY = 0.135;
  const make = (src) => {
    const g = src.clone(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i) - HY, z = p.getZ(i);
      const f = Math.max(0, Math.min(1, (-z / 0.094 - 0.15) * 2)), ax = Math.abs(x);
      if (f > 0) {
        z += f * 0.0095 * gsn(ax, y, 0.031, 0.012, 0.017, 0.012);     // Augenhöhlen tiefer
        z -= f * 0.0040 * gsn(ax, y, 0.027, 0.029, 0.02, 0.007);      // Brauenwulst vor
        z += f * 0.0075 * gsn(ax, y, 0.041, -0.034, 0.014, 0.017);    // Wangen eingefallen
        z -= f * 0.0035 * gsn(ax, y, 0.049, -0.005, 0.011, 0.009);    // Jochbein spitz
        z += f * 0.0110 * gsn(x, y, 0, -0.051, 0.017, 0.010);         // Mundhöhle
        z -= f * 0.0030 * gsn(x, y, 0, -0.014, 0.004, 0.01);          // Nasenrücken schmal und spitz
      }
      x *= 1 - 0.07 * gsn(y, -z, 0.035, 0.03, 0.03, 0.04);            // Schläfen eingefallen
      // Unterkiefer nach unten und hinten (alles unterhalb der Mundspalte, zum Nacken hin auslaufend)
      const below = sstep(-0.045, -0.06, y) * (z < 0.02 ? 1 : Math.max(0, 1 - (z - 0.02) / 0.04));
      y -= below * jaw; z += below * jaw * 0.4;
      p.setXYZ(i, x, HY + y, z);
    }
    g.computeVertexNormals();
    return g;
  };
  const lo = UNIT.head.userData && UNIT.head.userData.low;
  const g = addUnit(make(UNIT.head), lo ? make(lo) : null);
  HEADS.set(v, g);
  return g;
}

const HAIRCOL = [[40, 33, 26], [58, 50, 42], [104, 98, 88], [22, 20, 18], [74, 58, 40], [86, 80, 72], [30, 26, 22], [62, 46, 32]];
/** Haartextur: Strähnen von oben nach unten (v), unten ausgefranst; Alpha = Haar vorhanden; kahle Stellen bei manchen Varianten */
function hairTex(v) {
  const W = 256, H = 256, [c, x] = canvas(W, H), r = makeRng(5150 + v * 29), C = HAIRCOL[v % HAIRCOL.length], bald = v % 4 === 2;
  for (let i = 0; i < 2600; i++) {
    const px = r() * W, len = 30 + r() * 160, py = r() * (H - len * 0.5) - 20, d = 0.6 + r() * 0.7;
    x.strokeStyle = `rgba(${C[0] * d | 0},${C[1] * d | 0},${C[2] * d | 0},${0.55 + r() * 0.45})`; x.lineWidth = 1 + r() * 2.2;
    x.beginPath(); x.moveTo(px, py); x.bezierCurveTo(px + (r() - 0.5) * 18, py + len * 0.33, px + (r() - 0.5) * 24, py + len * 0.66, px + (r() - 0.5) * 30, py + len); x.stroke();
  }
  // Verfilzung, Dreck und geronnenes Blut
  for (let i = 0; i < 40; i++) softDot(x, r() * W, r() * H, 8 + r() * 24, 6 + r() * 18, r() < 0.7 ? '20,16,12' : '70,8,6', 0.25 + r() * 0.35);
  // ausgefranster unterer Rand und Lücken (Kopfhaut scheint durch)
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < W; i += 3) { const h = 10 + r() * 55; x.fillStyle = 'rgba(0,0,0,1)'; x.fillRect(i, H - h, 2 + r() * 3, h); }
  for (let i = 0; i < (bald ? 16 : 5); i++) softDot(x, r() * W, r() * H * 0.85, 14 + r() * (bald ? 40 : 20), 12 + r() * (bald ? 34 : 16), '0,0,0', 0.9);
  x.globalCompositeOperation = 'source-over';
  const t = tex(c); t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
const hairMat = (v) => cached('h' + v, () => new THREE.MeshStandardMaterial({ map: hairTex(v), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78, metalness: 0 }));
const HAIRS = new Map();
/** Haarschopf als Geometrie (Silhouette): Kappe etwas über dem Schädel bis zum Haaransatz (vorn hoch, über den Ohren, hinten im Nacken),
 *  dazu herabhängende, verfilzte Strähnen. Stil je Variante: 0 kurz, 1 lang strähnig, 2 schütter, 3 halblang. */
function hairGeo(v) {
  if (HAIRS.has(v)) return HAIRS.get(v);
  const style = v % 4, r = makeRng(777 + v * 41), pos = [], uv = [], idx = [], HY = 0.135;
  const shell = (a, th, d) => {   // Punkt auf dem Schädel (wie headGeometry) plus Abstand d nach außen
    const ny = Math.cos(th), sr = Math.sin(th), nx = Math.sin(a) * sr, nz = -Math.cos(a) * sr, back = Math.max(0, nz);
    let x = nx * 0.0755, y = ny * HEAD_H, z = nz * 0.094;
    if (ny > -0.25) z += back * 0.010;
    if (ny < 0.15) { const k = Math.min(1, (0.15 - ny) / 0.9); x *= 1 - k * 0.2; z += back * k * -0.034; }
    const L = Math.hypot(x, y, z) || 1;
    return [x + x / L * d, HY + y + y / L * d, z + z / L * d];
  };
  const hairline = (a) => { const b = (1 - Math.cos(a)) / 2; return 0.98 + b * 1.12 + 0.12 * Math.sin(a * 5 + v); };   // Polarwinkel des Haaransatzes
  const C = 30, R = 9;
  for (let j = 0; j <= R; j++) for (let i = 0; i <= C; i++) {
    const a = (i / C * 2 - 1) * Math.PI, t = j / R, th = Math.max(0.001, t * hairline(a));
    const d = (style === 2 ? 0.004 : 0.008 + (style === 1 ? 0.004 : 0)) * (1 - t * 0.6) + (r() - 0.5) * 0.004;
    pos.push(...shell(a, th, d)); uv.push(i / C * 3, 1 - t * 0.85);
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const a = j * (C + 1) + i, b = a + 1, c = a + C + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
  // Strähnen: schmale, leicht gedrehte Bänder vom Haaransatz nach unten (lang: bis auf die Schultern)
  const n = [10, 34, 8, 22][style], len0 = [0.05, 0.2, 0.06, 0.11][style];
  for (let k = 0; k < n; k++) {
    let a = (r() - 0.5) * 2 * Math.PI; if (Math.abs(a) < 0.7) a = Math.sign(a || 1) * (0.7 + r() * 0.5);   // nicht vors Gesicht
    const th0 = hairline(a) * (0.55 + r() * 0.4), w = 0.012 + r() * 0.016, len = len0 * (0.5 + r() * 0.8), seg = 4, base = pos.length / 3, u0 = r() * 2.5;
    const top = shell(a, th0, 0.009), out = [Math.sin(a), 0, -Math.cos(a)], side = [Math.cos(a), 0, Math.sin(a)];
    for (let q = 0; q <= seg; q++) {
      const t = q / seg, sw = (r() - 0.5) * 0.01, px = top[0] + out[0] * (0.006 + t * 0.012) + sw, pz = top[2] + out[2] * (0.006 + t * 0.012) + sw, py = top[1] - len * t;
      const ww = w * (1 - t * 0.55) / 2;
      pos.push(px - side[0] * ww, py, pz - side[2] * ww, px + side[0] * ww, py, pz + side[2] * ww); uv.push(u0, 1 - t, u0 + 0.12, 1 - t);
      if (q) { const a0 = base + (q - 1) * 2; idx.push(a0, a0 + 2, a0 + 1, a0 + 1, a0 + 2, a0 + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  addUnit(g); HAIRS.set(v, g);
  return g;
}

// ---------------------------------------------------------------- Baukasten
export const ZVARIANTS = 8;
const SHIRTS = ['plaid', 'tee', 'office', 'jacket', 'gown', 'plaid', 'tee', 'jacket'], PANTS = ['jeans', 'pants', 'khaki', 'jeans', 'gown', 'pants', 'jeans', 'khaki'], SLEEVE = ['long', 'short', 'torn', 'long', 'short', 'torn', 'short', 'long'];
const kits = new Map();
/** amp: 0 = beide Beine ganz, 1 = links ohne Unterschenkel, 2 = rechts, 3 = beide */
export function zombieKit(v, amp = 0) {
  const key = v + ':' + amp; if (kits.has(key)) return kits.get(key);
  const face = faceMat(v), skin = skinMat(v), shirt = clothMat(SHIRTS[v], v), pants = clothMat(PANTS[v], v), sl = SLEEVE[v], bare = v === 4 || v === 6;
  const SHOE = M(0x2d2620), SOLE = M(0x141110), BELT = M(0x2b2018, 0.7), NAIL = M(0x3a3020, 0.5), GORE = M(0x4e0b08, 0.3), BONE = M(0xc9bd9c, 0.55);
  const hand = (g, s) => {   // verkrampfte, gekrümmte Finger mit dunklen Nägeln
    const y = -0.27;
    part(g, UNIT.pad, 0.074, 0.082, 0.03, 0, y - 0.03, 0, skin);
    for (let i = 0; i < 4; i++) { const fx = (i - 1.5) * 0.019, len = 0.068 - Math.abs(i - 1.4) * 0.007; part(g, UNIT.finger, 0.019, len, 0.019, fx, y - 0.088, -0.022, skin, 0.75, 0, 0); part(g, UNIT.finger, 0.016, len * 0.7, 0.016, fx, y - 0.112, -0.066, skin, 1.55, 0, 0); part(g, UNIT.pad, 0.013, 0.004, 0.012, fx, y - 0.118, -0.09, NAIL, 1.55); }
    part(g, UNIT.finger, 0.022, 0.058, 0.022, -s * 0.044, y - 0.04, -0.02, skin, 0.5, 0, -s * 0.7);
  };
  const stump = (g) => { part(g, UNIT.ball, 0.135, 0.085, 0.14, 0, -0.43, 0, GORE); part(g, UNIT.limb, 0.034, 0.05, 0.034, 0, -0.465, 0.005, BONE); };
  const head = (g) => {
    part(g, UNIT.neck, 0.104, 0.16, 0.108, 0, 0.02, 0.012, face);
    part(g, zombieHead(v), 1, 1, 1, 0, 0, 0, face);
    part(g, hairGeo(v), 1, 1, 1, 0, 0, 0, hairMat(v));
    for (const sx of [-1, 1]) part(g, UNIT.ball, 0.018, 0.052, 0.034, sx * 0.077, 0.128, 0.012, skin);   // Ohren
  };
  const kit = makeKit({
    hips: (g) => { part(g, UNIT.ball, 0.35, 0.26, 0.235, 0, -0.015, 0, pants); if (v !== 4) part(g, UNIT.torso, 0.372, 0.05, 0.245, 0, 0.07, 0, BELT); },
    chest: (g, hi) => {
      part(g, UNIT.torso, 0.39, 0.55, 0.222, 0, 0.26, 0, shirt);
      part(g, UNIT.ball, 0.33, 0.2, 0.212, 0, 0.0, 0, shirt);
      if (hi) part(g, UNIT.limb, sl === 'long' && v === 3 ? 0.16 : 0.112, sl === 'long' && v === 3 ? 0.05 : 0.1, sl === 'long' && v === 3 ? 0.16 : 0.105, 0, 0.53, 0.004, sl === 'long' && v === 3 ? shirt : skin);   // Kragen bzw. hagerer Hals
    },
    head, headAll: head, helmet: () => {},
    thighL: (g) => { part(g, UNIT.limb, 0.165, 0.52, 0.18, 0, -0.22, 0, pants); if (amp & 1) stump(g); },
    thighR: (g) => { part(g, UNIT.limb, 0.165, 0.52, 0.18, 0, -0.22, 0, pants); if (amp & 2) stump(g); },
    ...Object.fromEntries([-1, 1].flatMap((s) => {
      const L = s < 0 ? 'L' : 'R';
      return [['arm' + L, (g) => {
        part(g, UNIT.ball, 0.13, 0.13, 0.13, 0, 0, 0, sl === 'short' && v === 4 ? skin : shirt);
        if (sl === 'long') part(g, UNIT.limb, 0.112, 0.35, 0.112, 0, -0.145, 0, shirt);
        else { part(g, UNIT.limb, 0.122, sl === 'torn' ? 0.2 : 0.13, 0.122, 0, sl === 'torn' ? -0.07 : -0.035, 0, shirt); part(g, UNIT.limb, 0.1, 0.33, 0.1, 0, -0.16, 0, skin); }
      }], ['fore' + L, (g) => {
        part(g, UNIT.ball, 0.094, 0.094, 0.094, 0, 0, 0, sl === 'long' ? shirt : skin);
        part(g, UNIT.limb, 0.088, 0.3, 0.088, 0, -0.125, 0, sl === 'long' ? shirt : skin);
        if (sl === 'long') part(g, UNIT.limb, 0.07, 0.06, 0.07, 0, -0.255, 0, skin);
        hand(g, s);
      }]];
    })),
    shin: (g) => {
      part(g, UNIT.limb, 0.125, 0.40, 0.14, 0, -0.18, 0.006, pants); part(g, UNIT.ball, 0.14, 0.14, 0.14, 0, -0.005, 0, pants);
      if (bare) part(g, UNIT.limb, 0.08, 0.12, 0.09, 0, -0.38, 0.004, skin); else part(g, UNIT.limb, 0.112, 0.1, 0.125, 0, -0.385, 0.004, SHOE);
    },
    foot: (g) => { if (bare) part(g, UNIT.foot, 0.86, 0.75, 0.9, 0, -0.005, 0, skin); else { part(g, UNIT.foot, 0.96, 0.88, 0.95, 0, 0, 0, SHOE); part(g, UNIT.pad, 0.104, 0.022, 0.272, 0, -0.044, -0.062, SOLE); } },
  });
  kits.set(key, kit);
  return kit;
}

// ---------------------------------------------------------------- Zombie
const DOWN = new THREE.Vector3(0, -1, 0), _t = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _el = new THREE.Vector3(), _w = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion();
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let ZN = 0;
export class Zombie extends Soldier {
  constructor() {
    super(1, 'Zombie');
    this.zombie = true; this.loadout = null; this.secondary = null; this.noPickup = true;
    this.zv = this.id % ZVARIANTS;
    this.n = ZN++;
  }
  makeKit() { return zombieKit(this.id % ZVARIANTS, this._amp || 0); }
  attachGun() { this.gun = null; }
  /** kind: 'walk' | 'fast' | 'run' | 'crawl'; amp: fehlende Unterschenkel beim Kriecher */
  spawnAs(x, z, yaw, kind, hp, amp = 0) {
    this.kind = kind; this.crawler = kind === 'crawl'; this.amp = this.crawler ? amp : 0;
    // Haltung und Eigenheiten (jeder Zombie etwas anders) – vor spawn(), das schon einmal animiert
    const r = Math.random;
    this.hunch = rand(0.2, 0.5); this.tilt = rand(-0.35, 0.35); this.armStyle = Math.floor(r() * 4); this.twitchT = 0; this.twitch = 0;
    this.crawlPh = r(); this.bodyKind();
    this.spawn(x, z, yaw);
    this.weapons = []; this.wi = 0; this.grenades = { frag: 0, smoke: 0 };
    this.health = this.maxHp = hp; this.legDmg = 0;
    this.legWound = kind === 'walk' && r() < 0.55 ? Infinity : 0; this.limpSide = r() < 0.5 ? -1 : 1;
    if (this.crawler) { this.stance = 'prone'; this.hipH = HIP_H.prone; this.hipV = 0; }
    this.animate(0);
  }
  /** fehlende Unterschenkel: Unterschenkel und Füße ausblenden (der Stumpf gehört zum Oberschenkel-Baukasten) */
  bodyKind() {
    const amp = this.amp || 0;
    if ((this._amp || 0) !== amp) {   // anderer Baukasten (mit Stumpf): Meshes der Oberschenkel tauschen
      this._amp = amp; const kit = this.kit = zombieKit(this.zv, amp);
      for (const [i, n] of [[0, 'thighL'], [1, 'thighR']]) {
        const g = this.legs[i].thigh; for (const m of [...g.children]) if (m.isMesh) { g.remove(m); this.lodM.splice(this.lodM.indexOf(m), 1); }
        for (const { geo, lo, mat } of kit[n]) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.userData.lod = [geo, lo]; g.add(m); this.lodM.push(m); }
      }
      if (this.bb) this.bb.build();   // zusammengefassten Körper mit den neuen Teilen neu bilden
      this.wounds.clear();
    }
    this.legs[0].knee.visible = !(amp & 1); this.legs[1].knee.visible = !(amp & 2);
  }
  onRagdoll(r) {
    if (this.amp & 1) r.amputate('shinL'); if (this.amp & 2) r.amputate('shinR');
    r.helmetOff = true;
  }
  /** Rumpf hält viel aus, Kopftreffer töten (Soldier: Kopf mit Energie > 60 J = 999) */
  damage(amount, attacker, info = {}) {
    if (amount < 500 && !info.explosive && info.weapon !== 'Handgranate') amount *= info.zone === 'torso' ? 0.55 : info.zone === 'arm' ? 0.45 : info.zone === 'leg' ? 0.6 : 1;
    super.damage(amount, attacker, info);
  }
  update(dt) { if (!this.alive) return; const h = this.health; super.update(dt); this.health = Math.min(this.health, h); }   // keine Erholung
  /** Beintreffer: meist nur Straucheln; zerschossene Beine -> Sturz und Weiterkriechen */
  knockDown(point, W, dir) {
    this.legDmg += W.dep;
    if (this.stance === 'prone' || this.down) return;
    if (this.legDmg > 1100 + Math.random() * 900 || W.dep > 2600) {
      const P = this.hb.pts, s = point.distanceTo(P[11]) + point.distanceTo(P[9]) < point.distanceTo(P[12]) + point.distanceTo(P[10]) ? -1 : 1;
      this.crawler = true; this.kind = 'crawl'; this._fall(s, point, dir, W); this.down.up = rand(0.7, 1.3);
      if (this.brain) this.brain.speed = rand(0.45, 0.8);
      return;
    }
    const h = this.hr; h.vd += 5; h.vx -= 2.2; this.stagger = G.time + 0.55;
  }
  /** nach dem Sturz nicht aufstehen, sondern aus der Lage am Boden ins Kriechen übergehen */
  _downPose(dt) {
    if (!this.crawler) return super._downPose(dt);
    const d = this.down; d.t += dt;
    const none = { w: 0, s: d.s, yaw: d.yaw, turn: 0, hy: 0.2, hx: 0, hw: 0, hz: 0, px: 0, pz: 0, sx: 0, drop: 0, hurt: [0, 0, 0, 0], good: [0, 0, 0, 0] };
    if (d.rag) {
      const calm = Math.hypot(this.vel.x, this.vel.z) < 0.4;
      if (d.t < d.up || (!calm && d.t < d.up + 2)) return none;
      const P = d.rag.p, dx = P[1].x - P[2].x, dz = P[1].z - P[2].z; this._ragMove(); this.vel.set(0, 0, 0);
      d.yaw = Math.hypot(dx, dz) > 0.1 ? Math.atan2(-dx, -dz) : this.yaw; this.yaw = this.cy = d.yaw;
      this.root.position.copy(this.pos); this.root.rotation.y = d.yaw; this._ragCapture(d.rag); G.ragdolls.release(d.rag); d.rag = null; d.b = 0;
      this.stance = 'prone'; this.hipH = HIP_H.prone; this.hipV = 0;
    }
    d.b = Math.min(1, d.b + dt / 0.7);
    if (d.b >= 1) { this._restBones(); this.down = null; this.cy = this.yaw; return null; }
    none.turn = 1; return none;
  }
  /** Trefferzonen ohne fehlende Unterschenkel */
  raycast(ox, oy, oz, dx, dy, dz, maxT) {
    if (!this.amp) return super.raycast(ox, oy, oz, dx, dy, dz, maxT);
    const P = this.hb.pts; if (!P.length) return null;
    let best = maxT, zone = null, t;
    t = raySphere(ox, oy, oz, dx, dy, dz, P[0].x, P[0].y, P[0].z, 0.15); if (t >= 0 && t < best) { best = t; zone = 'head'; }
    t = rayCapsule(ox, oy, oz, dx, dy, dz, P[2].x, P[2].y, P[2].z, P[1].x, P[1].y, P[1].z, 0.2); if (t >= 0 && t < best) { best = t; zone = 'torso'; }
    const caps = [[3, 7, 0.07, 'arm'], [4, 8, 0.07, 'arm'], [9, 11, 0.09, 'leg'], [10, 12, 0.09, 'leg']];
    if (!(this.amp & 1)) caps.push([11, 13, 0.08, 'leg']); if (!(this.amp & 2)) caps.push([12, 14, 0.08, 'leg']);
    for (const [a, b, r, z] of caps) { t = rayCapsule(ox, oy, oz, dx, dy, dz, P[a].x, P[a].y, P[a].z, P[b].x, P[b].y, P[b].z, r); if (t >= 0 && t < best) { best = t; zone = z; } }
    return zone ? { t: best, zone } : null;
  }

  // ---------------------------------------------------------------- Haltung
  animate(dt) {
    super.animate(dt);
    if (this.down || !this.alive) return;
    if (this.stance === 'prone') this._crawlPose(dt); else this._walkPose(dt);
  }
  /** Zwei-Gelenk-IK eines Arms zu einem Ziel im Schulterraum (aim) */
  _arm(i, tx, ty, tz, pole = 0.55) {
    const A = this.arms[i], s = A.s, a = 0.29, b = 0.27, sh = (i ? this.mRSh : this.mLSh).position;
    _t.set(tx, ty, tz); _d.subVectors(_t, sh); let L = _d.length() || 1; _d.divideScalar(L); L = clamp(L, 0.12, (a + b) * 0.998);
    const cA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1); _p.set(s * pole, -1, 0.3); _p.addScaledVector(_d, -_p.dot(_d)).normalize();
    _el.copy(sh).addScaledVector(_d, a * cA).addScaledVector(_p, a * Math.sqrt(1 - cA * cA)); _t.copy(sh).addScaledVector(_d, L);
    A.up.position.copy(sh); A.up.quaternion.setFromUnitVectors(DOWN, _w.subVectors(_el, sh).normalize());
    A.fore.position.copy(_el); A.fore.quaternion.setFromUnitVectors(DOWN, _w.subVectors(_t, _el).normalize());
    (i ? this.mREl : this.mLEl).position.copy(_el); (i ? this.mRHa : this.mLHa).position.copy(_t);
  }
  /** Blick zum Ziel: Gierwinkel relativ zum Körper, Neigung */
  _lookAt(tgt) {
    if (!tgt) return [0, 0];
    const dx = tgt.x - this.pos.x, dz = tgt.z - this.pos.z, dy = tgt.y - (this.pos.y + (this.stance === 'prone' ? 0.4 : 1.55));
    return [clamp(angleDiff(this.yaw, Math.atan2(-dx, -dz)), -0.9, 0.9), clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.7, 0.7)];
  }
  _walkPose(dt) {
    const B = this.brain, TAU = Math.PI * 2, t = G.time + this.n * 3.7, g = this.gait, gw = this.gw, sp = Math.hypot(this.vel.x, this.vel.z), run = clamp((sp - 2.2) / 2, 0, 1);
    const atk = B ? B.lunge() : 0, grab = B ? B.grab() : 0, tgt = B && B.tgtPos;
    // Zucken: ab und zu ruckt der Kopf oder eine Schulter
    if ((this.twitchT -= dt) <= 0) { this.twitchT = rand(0.6, 3.5); this.twitch = rand(-1, 1); }
    this.twitch *= Math.exp(-dt * 7);
    const sw = Math.sin(TAU * g) * gw;
    // Rumpf: vorgebeugt, beim Rennen noch tiefer, beim Biss schnellt er vor
    this.spine.rotation.x += -this.hunch - 0.05 * Math.sin(TAU * 2 * g) * gw - run * 0.25 - atk * 0.42;
    this.spine.rotation.z += this.tilt * 0.35 + Math.sin(t * 0.6) * 0.04 + this.twitch * 0.06;
    this.spine.rotation.y += sw * 0.12;
    // Schultern folgen dem Rumpf (nicht dem Blick)
    this.aim.rotation.set(0.12 + this.hunch * 0.3, 0, 0); this.aim.position.y = 0.42;
    // Kopf: schief, nickt im Schritt, sucht das Ziel
    const [ly, lp] = this._lookAt(tgt);
    this.neck.rotation.set(lp + this.hunch * 0.9 + run * 0.2 - 0.1 + Math.sin(TAU * 2 * g + 1) * 0.06 * gw + atk * 0.55 + this.twitch * 0.25,
      ly * 0.75 + this.twitch * 0.3, this.tilt + Math.sin(t * 0.9) * 0.07 + this.twitch * 0.15);
    // Arme: greifen nach vorn / hängen / einer hoch, einer schlaff; rennend schlagen sie mit
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, ph = Math.sin(TAU * g + i * Math.PI) * gw, style = this.armStyle === 3 ? (i ? 0 : 1) : this.armStyle === 2 ? 1 : 0;
      let x, y, z;
      if (style === 0 && !run) { x = s * (0.17 + Math.sin(t * 0.7 + i) * 0.02); y = -0.06 + ph * 0.05 + Math.sin(t * 1.3 + i * 2) * 0.03; z = -0.47 + ph * 0.04; }   // nach vorn ausgestreckt
      else { x = s * (0.26 + run * 0.02); y = -0.5 + Math.abs(ph) * 0.06 * (1 + run * 3) + run * 0.18; z = 0.02 - ph * (0.12 + run * 0.3); }   // hängend, pendelnd
      if (grab > 0 && tgt) {   // Zupacken: Hände zu den Schultern des Ziels
        _v.set(tgt.x + s * 0.18 * Math.cos(this.yaw), tgt.y - 0.25, tgt.z - s * 0.18 * Math.sin(this.yaw)); this.aim.updateWorldMatrix(true, false); this.aim.worldToLocal(_v);
        x = lerp(x, _v.x, grab); y = lerp(y, _v.y, grab); z = lerp(z, Math.max(_v.z, -0.58), grab);
      }
      this._arm(i, x, y, z, style === 0 ? 0.35 : 0.6);
    }
  }
  _crawlPose(dt) {
    const B = this.brain, TAU = Math.PI * 2, t = G.time + this.n * 3.7, sp = Math.hypot(this.vel.x, this.vel.z), atk = B ? B.lunge() : 0, grab = B ? B.grab() : 0, tgt = B && B.tgtPos;
    this.crawlPh = (this.crawlPh + dt * (sp > 0.08 ? 0.35 + sp * 1.25 : 0.12)) % 1;
    const p0 = this.crawlPh, pull = (ph) => ph < 0.62;
    // Oberkörper auf die Arme gestützt, wiegt sich mit jedem Zug
    this.spine.rotation.x += 0.42 + Math.sin(TAU * 2 * p0) * 0.07 + atk * 0.25;
    this.spine.rotation.z += Math.sin(TAU * p0) * 0.09;
    this.hips.rotation.z += Math.sin(TAU * p0) * 0.07;
    const [ly, lp] = this._lookAt(tgt);
    this.neck.rotation.set(0.95 + lp - 0.2 + atk * 0.5 + Math.sin(t * 1.1) * 0.05, ly * 0.8, this.tilt * 0.6 + Math.sin(TAU * p0) * 0.08);
    this.aim.rotation.set(-(this.hips.rotation.x + this.spine.rotation.x), 0, 0); this.aim.position.y = 0.42;
    this.root.updateMatrixWorld(true); this.aim.getWorldPosition(_w);
    const gy = G.world.groundHeight(this.pos.x, this.pos.z, this.pos.y + 0.5) - _w.y + 0.035;
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, ph = (p0 + i * 0.5) % 1;
      let x, y, z;
      if (pull(ph)) { const u = ph / 0.62; x = s * (0.24 - u * 0.05); y = gy; z = lerp(-0.56, -0.04, u); }
      else { const u = smooth(0, 1, (ph - 0.62) / 0.38); x = s * 0.2; y = gy + Math.sin(u * Math.PI) * 0.2; z = lerp(-0.04, -0.58, u); }
      if (grab > 0 && tgt) { _v.set(tgt.x, tgt.y, tgt.z); this.aim.worldToLocal(_v); x = lerp(x, _v.x + s * 0.1, grab); y = lerp(y, Math.max(gy, _v.y), grab); z = lerp(z, Math.max(_v.z, -0.58), grab); }
      this._arm(i, x, y, z, 0.9);
    }
    // Beine schleifen nach, zucken manchmal
    for (let i = 0; i < 2; i++) {
      const L = this.legs[i], s = i ? 1 : -1;
      L.thigh.rotation.set(0.08 + Math.sin(TAU * p0 + i) * 0.05, 0, s * 0.2); L.knee.rotation.x = -0.25 - Math.max(0, Math.sin(TAU * p0 + i * 2)) * 0.25; L.foot.rotation.set(-1.15, 0, 0);
    }
  }
}

// ---------------------------------------------------------------- Verhalten
/** Wahrnehmung: im Dunkeln sieht ein Zombie nur nah; wer ihn mit der Lampe anleuchtet, verrät sich weit; wer auf ihn schießt, lockt ihn an. Schüsse auf andere hört er nicht.
 *  Jagd: in der Welle wittern sie grob, wo der Spieler ist; mit Kontakt verfolgen sie ihn genau. Angriff: zupacken, Kopf vor, Biss. */
export class ZombieBrain {
  constructor(s, o = {}) {
    this.s = s; s.brain = this; this.mode = 'hunt'; this.target = null;
    this.speed = o.speed ?? 1; this.run = !!o.run; this.dmg = o.dmg ?? 1; this.sense = o.sense ?? 1;
    this.reset();
  }
  reset() { this.state = 'hunt'; this.path = null; this.pathIdx = 0; this.repathT = 0; this.seenT = -99; this.lastSeen = null; this.atkT = 0; this.cool = rand(0.3, 1); this.thinkT = Math.random() * 0.3; this.groanT = rand(1, 6); this.tgtPos = null; this.stuckT = 0; this.lastP = null; this.wobble = rand(0, 6); this.huntOff = { x: rand(-10, 10), z: rand(-10, 10) }; }
  onDamaged(attacker) { if (attacker) { this.seenT = G.time; this.lastSeen = attacker.pos.clone(); this.state = 'chase'; } }
  onNearMiss(b) { const o = b.owner && (b.owner.ref || b.owner); if (o && o.pos) { this.lastSeen = o.pos.clone(); if (this.state !== 'chase') this.state = 'search'; } }
  /** Vorschnellen beim Biss (0..1) und Zupacken (0..1) für die Haltung */
  lunge() { const t = this.atkT; return t <= 0 ? 0 : t < 0.32 ? smooth(0, 0.32, t) * 0.35 : t < 0.52 ? 0.35 + smooth(0.32, 0.46, t) * 0.65 : 1 - smooth(0.52, 0.9, t); }
  grab() { const t = this.atkT; return t <= 0 ? 0 : smooth(0, 0.25, t) * (1 - smooth(0.7, 1.0, t)); }
  update(dt) {
    const s = this.s, P = G.player && G.player.s;
    if (!s.alive) return;
    if (s.down) { s.move(dt, 0, 0, false, false); return; }
    const crawl = s.stance === 'prone';
    // --- Wahrnehmung (gestaffelt)
    if ((this.thinkT -= dt) <= 0 && P) {
      this.thinkT = 0.25 + Math.random() * 0.1;
      if (P.alive) {
        const dx = P.pos.x - s.pos.x, dz = P.pos.z - s.pos.z, d = Math.hypot(dx, dz), F = G.flashlight;
        let range = (G.map && G.map.id === 'horror' ? 9 : 13) * this.sense;
        if (F && F.k > 0.5) {   // Lampe an: angeleuchtet sieht er den Spieler weit, die Lampe selbst verrät ihn auch von der Seite
          const L = F.dir, l = Math.max(d, 0.1), c = -(dx * L.x + dz * L.z) / l;
          range = Math.max(range, c > 0.9 ? 48 : c > 0.5 ? 30 : 18);
        }
        if (P.sprinting) range = Math.max(range, 14); else if (Math.hypot(P.vel.x, P.vel.z) > 0.5) range = Math.max(range, 6);
        if (this.goal === 'fire' && G.horde && !G.horde.camp.out) range = Math.min(range, 7);   // will zum Feuer: achtet nur auf ganz Nahes
        if (d < 2.2 || (d < range && exposure(_see.set(s.pos.x, s.pos.y + (crawl ? 0.4 : 1.6), s.pos.z), P, true).v > 0.12)) {
          if (this.state !== 'chase' && G.audio && Math.random() < 0.6) G.audio.zombie('alert', s.pos.x, s.pos.y + 1.4, s.pos.z, s.n);
          this.state = 'chase'; this.seenT = G.time; this.lastSeen = P.pos.clone();
        }
      }
      if (this.state === 'chase' && (!P.alive || G.time - this.seenT > 4)) this.state = this.lastSeen && P.alive ? 'search' : 'hunt';
    }
    // --- Stöhnen
    if ((this.groanT -= dt) <= 0) { this.groanT = this.state === 'chase' ? rand(2.5, 6) : rand(5, 13); if (G.audio) G.audio.zombie(this.state === 'chase' ? 'chase' : 'groan', s.pos.x, s.pos.y + (crawl ? 0.4 : 1.5), s.pos.z, s.n); }
    // --- Ziel
    let gx, gz, direct = false, want = this.speed;
    if (P && P.alive && this.state === 'chase') { gx = P.pos.x; gz = P.pos.z; direct = true; }
    else if (this.state !== 'search' && G.horde && G.horde.camp && !G.horde.camp.out && (this.goal === 'fire' || !(P && P.alive))) {   // zum Lagerfeuer, dort austreten
      const C = G.horde.camp.pos; if (this.fireA === undefined) this.fireA = Math.random() * Math.PI * 2;
      const dc = Math.hypot(C.x - s.pos.x, C.z - s.pos.z);
      if (dc < (crawl ? 1.45 : 1.75)) { this.atFire = true; gx = C.x; gz = C.z; } else { this.atFire = false; gx = C.x + Math.cos(this.fireA) * 1.2; gz = C.z + Math.sin(this.fireA) * 1.2; }
    }
    else if (this.state === 'search' && this.lastSeen) { gx = this.lastSeen.x; gz = this.lastSeen.z; if (Math.hypot(gx - s.pos.x, gz - s.pos.z) < 2) { this.state = 'hunt'; this.lastSeen = null; } }
    else if (P) { gx = P.pos.x + this.huntOff.x; gz = P.pos.z + this.huntOff.z; want *= 0.75; if (Math.hypot(gx - s.pos.x, gz - s.pos.z) < 4) { this.huntOff = { x: rand(-12, 12), z: rand(-12, 12) }; } }
    if (this.state === 'chase' || gx === undefined || !G.horde || Math.hypot(G.horde.camp.pos.x - gx, G.horde.camp.pos.z - gz) > 1.5) this.atFire = false;
    this.tgtPos = P && P.alive && this.state === 'chase' ? _tp.set(P.pos.x, P.pos.y + (crawl ? 0.25 : 1.45), P.pos.z) : this.atFire ? _tp.set(G.horde.camp.pos.x, G.horde.camp.pos.y + 0.15, G.horde.camp.pos.z) : null;
    // --- Angriff
    this.cool -= dt;
    if (this.atkT > 0) {
      const t0 = this.atkT; this.atkT += dt;
      if (t0 < 0.48 && this.atkT >= 0.48) { if (this.atkFire) this._douse(crawl); else this._bite(P, crawl); }
      if (this.atkT > 0.95) { this.atkT = 0; this.cool = this.atkFire ? rand(0.7, 1.3) : rand(0.45, 1.0); this.atkFire = false; }
    } else if (this.atFire && this.cool <= 0) {   // Erde und Asche ins Feuer schlagen
      const C = G.horde.camp.pos, face = Math.abs(angleDiff(s.yaw, Math.atan2(-(C.x - s.pos.x), -(C.z - s.pos.z))));
      if (face < 0.8) { this.atkT = 1e-4; this.atkFire = true; if (G.audio && Math.random() < 0.5) G.audio.zombie('attack', s.pos.x, s.pos.y + 1.4, s.pos.z, s.n); }
    } else if (P && P.alive && this.state === 'chase' && this.cool <= 0) {
      const dx = P.pos.x - s.pos.x, dz = P.pos.z - s.pos.z, d = Math.hypot(dx, dz), face = Math.abs(angleDiff(s.yaw, Math.atan2(-dx, -dz)));
      if (d < (crawl ? 1.15 : 1.25) && face < 0.9 && Math.abs(P.pos.y - s.pos.y) < 1.2) { this.atkT = 1e-4; if (G.audio) G.audio.zombie('attack', s.pos.x, s.pos.y + 1.4, s.pos.z, s.n); }
    }
    // --- Bewegung
    if (gx === undefined) { s.move(dt, 0, 0, false, false); return; }
    const near = Math.hypot(gx - s.pos.x, gz - s.pos.z);
    if (direct && (near > 22 || !G.nav.lineWalkable(s.pos.x, s.pos.z, gx, gz))) direct = false;
    let tx = gx, tz = gz;
    if (!direct) {
      const end = this.path && this.path[this.path.length - 1];
      if ((!this.path || this.pathIdx >= this.path.length || (end && Math.hypot(end.x - gx, end.z - gz) > 5)) && G.time > this.repathT && G.nav.budget > 0) {
        G.nav.budget--; this.path = G.nav.findPath(s.pos.x, s.pos.z, gx, gz, 4000); this.pathIdx = 1; this.repathT = G.time + rand(1.2, 2.2);
      }
      const p = this.path && this.path[this.pathIdx];
      if (p) { tx = p.x; tz = p.z; if (Math.hypot(p.x - s.pos.x, p.z - s.pos.z) < 0.9) this.pathIdx++; }
    }
    let dx = tx - s.pos.x, dz = tz - s.pos.z; const dl = Math.hypot(dx, dz);
    const stop = (this.state === 'chase' && P && Math.hypot(P.pos.x - s.pos.x, P.pos.z - s.pos.z) < (crawl ? 0.75 : 0.7)) || (this.atFire && Math.hypot(gx - s.pos.x, gz - s.pos.z) < (crawl ? 1.2 : 1.4));
    // drehen (Kriecher langsam), dann in Blickrichtung gehen; im Biss fast stehen bleiben
    const wantYaw = dl > 0.05 ? Math.atan2(-dx, -dz) : s.yaw, turn = (crawl ? 1.6 : 3.2) * dt, da = angleDiff(s.yaw, wantYaw);
    s.yaw += clamp(da, -turn, turn); s.pitch = 0;
    if (stop || dl < 0.05) { s.move(dt, 0, 0, false, false); return; }
    const k = Math.max(0, Math.cos(da)) ** 2 * (this.atkT > 0 ? 0.15 : 1);
    // Taumeln: Richtung schwankt etwas
    const wob = Math.sin(G.time * 0.9 + this.wobble) * (crawl ? 0.05 : 0.18), fx = -Math.sin(s.yaw + wob), fz = -Math.cos(s.yaw + wob);
    const runNow = this.run && this.state === 'chase' && !crawl;
    const max = crawl ? 0.8 : runNow ? 6.4 : 3.9, limp = s.legWound > G.time ? 0.67 : 1, v = Math.min(1, want / (max * limp)) * k;
    s.move(dt, fx * v, fz * v, runNow, false);
    // festgefahren: kurz zur Seite
    this.stuckT += dt;
    if (this.stuckT > 1.5) { const l = this.lastP; if (l && Math.hypot(l.x - s.pos.x, l.z - s.pos.z) < 0.25 && v > 0.1) { this.path = null; this.repathT = 0; s.yaw += rand(-1.2, 1.2); } this.lastP = { x: s.pos.x, z: s.pos.z }; this.stuckT = 0; }
  }
  /** Feuer austreten: Schaden an der Glut je nach Art (Kriecher schwächer) */
  _douse(crawl) {
    const C = G.horde && G.horde.camp; if (!C || C.out) return;
    const s = this.s; if (Math.hypot(C.pos.x - s.pos.x, C.pos.z - s.pos.z) > 2.1) return;
    C.douse((crawl ? 3 : 5) * this.dmg, s);
  }
  /** Biss: trifft, wenn der Spieler noch in Reichweite vor ihm ist */
  _bite(P, crawl) {
    const s = this.s; if (!P || !P.alive) return;
    const dx = P.pos.x - s.pos.x, dz = P.pos.z - s.pos.z, d = Math.hypot(dx, dz);
    if (d > (crawl ? 1.35 : 1.45) || Math.abs(angleDiff(s.yaw, Math.atan2(-dx, -dz))) > 1.1 || Math.abs(P.pos.y - s.pos.y) > 1.3) { if (G.audio) G.audio.zombie('snap', s.pos.x, s.pos.y + 1.4, s.pos.z, s.n); return; }
    const dmg = (crawl ? rand(9, 14) : rand(15, 22)) * this.dmg, hy = P.pos.y + (crawl ? 0.35 : 1.35);
    P.slowT = G.time + 0.6; P.slowK = crawl ? 0.7 : 0.45;
    P.damage(dmg, s, { weapon: crawl ? 'Biss ins Bein' : 'Biss', zone: crawl ? 'leg' : 'torso' });
    if (G.audio) G.audio.zombie('bite', P.pos.x, hy, P.pos.z, s.n);
    if (G.player) { G.player.addShake(crawl ? 0.25 : 0.45); G.player.flinch(25); }
    const E = G.effects; if (E) { const B = E.gore, ox = (s.pos.x + P.pos.x) / 2, oz = (s.pos.z + P.pos.z) / 2; B.mist(ox, hy, oz, -dx * 0.5, 0.4, -dz * 0.5, 5, 1.6, 0.06, 0.4); for (let i = 0; i < 8; i++) B.drop(ox, hy, oz, rand(-1.2, 1.2), rand(0, 1.5), rand(-1.2, 1.2), rand(0.003, 0.007)); }
  }
}
const _tp = new THREE.Vector3();
