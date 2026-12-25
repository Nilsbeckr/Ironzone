import * as THREE from 'three';
import { G } from '../core/context.js';
import { Input } from '../core/input.js';
import { MAT } from '../world/physics.js';
import { zuGeo } from '../world/haus.js';
import { applySurface, SURF as S } from '../world/surface.js';
import { Bau } from '../world/moebel.js';
import { drehz } from '../core/netz.js';

// Technik der Schießhalle: Papierscheiben mit echten Löchern, Laufwagen an der Deckenschiene, Trefferanzeige an jeder Bahn, Fallplatten, Messtafel.
const { PI, min, max, abs, hypot, round, sin, cos } = Math;
const SCHRIFT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', AMBER = '#e0913f';
const zahl = (v, n = 1) => v.toFixed(n).replace('.', ',');
const leinwand = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const bild = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// ---------------------------------------------------------------- Scheiben: Maße in Metern, Ursprung = Mitte, y nach oben
/** Ringscheibe: Ring 10 außen r = 25 mm · k, jeder weitere Ring 25 mm · k breiter. Mannscheibe: Umriss mit Wertungszonen 10 bis 7. */
export const SCHEIBEN = {
  ring: { name: 'Ringscheibe', b: 0.55, h: 0.55 },
  mann: { name: 'Mannscheibe', b: 0.55, h: 0.82 },
};
const UMRISS = (x, k) => { x.beginPath(); const P = [[-0.225, -0.41], [-0.232, -0.06], [-0.222, 0.06], [-0.17, 0.125], [-0.085, 0.15], [-0.07, 0.185], [-0.092, 0.235], [-0.095, 0.295], [-0.066, 0.35], [0, 0.372], [0.066, 0.35], [0.095, 0.295], [0.092, 0.235], [0.07, 0.185], [0.085, 0.15], [0.17, 0.125], [0.222, 0.06], [0.232, -0.06], [0.225, -0.41]];
  x.moveTo(P[0][0] * k, -P[0][1] * k); for (let i = 1; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; x.quadraticCurveTo(a[0] * k, -a[1] * k, (a[0] + b[0]) / 2 * k, -(a[1] + b[1]) / 2 * k); } x.lineTo(P.at(-1)[0] * k, -P.at(-1)[1] * k); x.closePath(); };
const ZONEN = [[10, 0, -0.02, 0.05, 0.075], [9, 0, -0.03, 0.1, 0.14], [8, 0, -0.05, 0.155, 0.225]], KOPF = [10, 0, 0.29, 0.042, 0.055];
/** Scheibe zeichnen; k = Bildpunkte je Meter, Mitte bei (0,0) der Leinwand; fein = Papierkorn, Kleingedrucktes */
export function zeichne(x, art, k, fein = true) {
  const A = SCHEIBEN[art], w = A.b * k, h = A.h * k; x.fillStyle = '#e6dfcc'; x.fillRect(-w / 2, -h / 2, w, h);
  if (fein) { let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5200; i++) { x.fillStyle = R() < 0.5 ? 'rgba(120,100,60,.05)' : 'rgba(255,255,250,.09)'; const l = 1 + R() * 5; x.fillRect((R() - 0.5) * w, (R() - 0.5) * h, R() < 0.5 ? l : 1, R() < 0.5 ? 1 : l); } }
  const kreis = (r, f, s, lw) => { x.beginPath(); x.arc(0, 0, r * k, 0, 2 * PI); if (f) { x.fillStyle = f; x.fill(); } if (s) { x.strokeStyle = s; x.lineWidth = lw; x.stroke(); } }, lw = max(1, 0.0012 * k); x.textAlign = 'center'; x.textBaseline = 'middle';
  if (art === 'ring') {
    kreis(0.1, '#17181a'); for (let r = 1; r <= 10; r++) kreis((11 - r) * 0.025, null, r >= 7 ? '#d8d2c0' : '#222', lw); kreis(0.0125, null, '#d8d2c0', lw * 0.8);
    x.font = `600 ${0.013 * k}px ${SCHRIFT}`; for (let r = 1; r <= 9; r++) { const d = (10.5 - r) * 0.025 * k; x.fillStyle = r >= 7 ? '#d8d2c0' : '#222'; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) x.fillText(r, u * d, v * d); }
  } else {
    UMRISS(x, k); x.fillStyle = '#4b5153'; x.fill(); x.strokeStyle = '#1d1f20'; x.lineWidth = lw * 1.6; x.stroke(); x.save(); UMRISS(x, k); x.clip();
    for (const [n, cx, cy, rx, ry] of [...ZONEN].reverse().concat([KOPF])) { x.beginPath(); x.ellipse(cx * k, -cy * k, rx * k, ry * k, 0, 0, 2 * PI); x.strokeStyle = '#d6d2c6'; x.lineWidth = lw; x.stroke(); x.fillStyle = '#d6d2c6'; x.font = `600 ${0.02 * k}px ${SCHRIFT}`; x.fillText(n, cx * k, (-cy + ry - 0.014) * k); } x.fillText('7', -0.19 * k, 0.3 * k); x.fillText('7', 0.19 * k, 0.3 * k); x.restore();
  }
  if (fein) { x.fillStyle = 'rgba(30,30,28,.8)'; x.font = `500 ${0.0085 * k}px ${SCHRIFT}`; x.textAlign = 'left'; x.fillText(art === 'ring' ? 'RINGSCHEIBE  25 m' : 'MANNSCHEIBE  25 m', -w / 2 + 0.012 * k, h / 2 - 0.013 * k); x.textAlign = 'right'; x.fillText('NAME ____________   DATUM ________', w / 2 - 0.012 * k, h / 2 - 0.013 * k); x.strokeStyle = 'rgba(30,30,28,.35)'; x.lineWidth = lw * 0.7; x.strokeRect(-w / 2 + 0.006 * k, -h / 2 + 0.006 * k, w - 0.012 * k, h - 0.012 * k); }
}
/** Wertung am Ort (u, v) in Metern der Grundgröße; r = halber Geschossdurchmesser (angerissene Ringe zählen) */
export function wertung(art, u, v, r) {
  if (art === 'ring') { const d = max(0, hypot(u, v) - r); return d > 0.25 ? 0 : min(10, 10 - Math.floor(d / 0.025)); }
  for (const [n, cx, cy, rx, ry] of [KOPF, ...ZONEN]) if (((u - cx) / (rx + r)) ** 2 + ((v - cy) / (ry + r)) ** 2 <= 1) return n;
  const w = v < 0.1 ? 0.228 : v < 0.15 ? 0.17 : v < 0.2 ? 0.075 : v < 0.37 ? 0.093 : 0; return w && abs(u) <= w + r ? 7 : 0;
}
const VORLAGE = new Map();
const vorlage = (art) => { if (!VORLAGE.has(art)) { const A = SCHEIBEN[art], k = 1860, c = leinwand(round(A.b * k), round(A.h * k)), x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); zeichne(x, art, k); VORLAGE.set(art, { c, k, t: bild(c) }); } return VORLAGE.get(art); };

// ---------------------------------------------------------------- Laufwagen
const WAGEN = new Map();
/** Laufwagen mit Halter; L = Abstand Schiene bis Oberkante Scheibe */
const wagenForm = (L) => { const key = L.toFixed(3); if (WAGEN.has(key)) return WAGEN.get(key); const b = new Bau(3), l = L - 0.45, ANT = 0x26292c, ST = 0x9aa0a3;
  b.q(ANT, S.plastic, -0.085, 0.085, -0.115, -0.012, -0.11, 0.11, { c: 0.012 }).q(0x33383b, S.plastic, -0.06, 0.06, -0.135, -0.11, -0.08, 0.08, { c: 0.008 }).q(ST, S.steel, -0.088, 0.088, -0.09, -0.05, 0.108, 0.114, { c: 0.002 }); for (const x of [-0.045, 0.045]) for (const z of [-0.075, 0.075]) b.d(0x1a1a1b, S.plastic, [[0, -0.012], [0.02, -0.012], [0.022, 0], [0.02, 0.012], [0, 0.012]], 14, { f: (p) => { const q = drehz(PI / 2)(p); return [q[0] + x, q[1] + 0.012, q[2] + z]; } });
  for (const x of [-0.05, 0.05]) b.r(ST, S.steel, [[x, -0.13, 0], [x, -0.42 - l, 0]], 0.009, 8); b.q(ST, S.steel, -0.36, 0.36, -0.45 - l, -0.42 - l, -0.011, 0.011, { c: 0.003 }); for (const x of [-0.2, 0.2]) b.q(ANT, S.plastic, x - 0.035, x + 0.035, -0.49 - l, -0.42 - l, -0.016, 0.016, { c: 0.005 }).q(0xd0a02c, S.plastic, x - 0.02, x + 0.02, -0.44 - l, -0.41 - l, 0.014, 0.024, { c: 0.004 });
  const g = zuGeo(b.fertig().nah); WAGEN.set(key, g); return g; };
let stoffW = null; const wagenStoff = () => stoffW ||= applySurface(new THREE.MeshStandardMaterial({ vertexColors: true }), 'prop');

/** Bahn: x = Mitte, linie = z der Schützenlinie, dist = wählbare Entfernungen, gross = Maßstab der Scheibe, auge = Höhe der Scheibenmitte */
export class Bahn {
  constructor(nr, x, linie, dist, { start = 0, art = 'ring', gross = 1, schiene = 2.72, mitte = 1.55, monitor, kipp = 0.35, tempo = 9 } = {}) {
    Object.assign(this, { nr, x, linie, dist, i: start, art, gross0: gross, mitte, tempo }); this.treffer = []; this.v = 0; this.wink = 0; this.ww = 0; this.d = dist[start]; this.an = -1; this.z = linie - this.d;
    const g = this.grp = new THREE.Group(); g.position.set(x, schiene, this.z); const w = this.wagen = new THREE.Mesh(wagenForm(0.6), wagenStoff()); w.castShadow = w.receiveShadow = true; g.add(w); this.schiene = schiene;
    this.pap = new THREE.Group(); g.add(this.pap); this.papier = null; G.scene.add(g); G.targets.push(this); this.neu(true);
    // Trefferanzeige
    const c = this.c = leinwand(736, 520); this.tex = bild(c); this.schirm = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.325), new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(1.15, 1.15, 1.15) })); this.schirm.position.set(...monitor); this.schirm.rotation.set(-kipp, 0, 0); this.schirm.translateZ(0.0005); this.schirm.updateMatrixWorld(); this.schirm.userData.noAO = true; G.scene.add(this.schirm); this.male();
  }
  /** neue Scheibe aufhängen */
  neu(still) {
    const A = SCHEIBEN[this.art], V = vorlage(this.art), g = this.gross = this.art === 'ring' ? this.gross0 : 1 + (this.gross0 - 1) * 0.5, geo = new THREE.PlaneGeometry(A.b * g, A.h * g, 10, 10), p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.012 * g * cos(p.getX(i) / (A.b * g) * 2.6 + 0.4) - 0.02 * (0.5 - p.getY(i) / (A.h * g)) ** 2); geo.computeVertexNormals();
    if (this.papier) { this.papier.geometry.dispose(); this.papier.removeFromParent(); if (this.eigen) this.eigen.t.dispose(); } this.eigen = null; this.treffer = [];
    const mat = this.stoff ||= new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.86, alphaTest: 0.5 }); mat.map = V.t; mat.needsUpdate = true; const m = this.papier = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.position.y = -(A.h * g) / 2;
    const L = this.schiene - this.mitte - A.h * g / 2; this.wagen.geometry = wagenForm(L); this.pap.position.y = -L; this.my = this.mitte; this.pap.add(m); if (!still) this.male();   // Halter so lang, dass die Scheibenmitte auf Augenhöhe hängt
    this.wink += still ? 0 : 0.12;
  }
  raycast(ox, oy, oz, dx, dy, dz, T) { if (abs(dz) < 1e-6) return -1; const t = (this.z - oz) / dz; if (t < 0 || t > T) return -1; const A = SCHEIBEN[this.art], g = this.gross; return abs(ox + dx * t - this.x) <= A.b * g / 2 && abs(oy + dy * t - this.my) <= A.h * g / 2 ? t : -1; }
  onHit(x, y, z, b, E, dx, dy, dz) {
    const g = this.gross, u = (x - this.x) / g, v = (y - this.my) / g, dia = (b.ammo.dia || 8) / 1000;
    if (!this.eigen) { const V = vorlage(this.art), c = leinwand(V.c.width, V.c.height), q = c.getContext('2d'); q.drawImage(V.c, 0, 0); q.translate(c.width / 2, c.height / 2); this.eigen = { c, q, k: V.k, t: bild(c) }; this.stoff.map = this.eigen.t; }
    this.loch(u, v, dia / g, b.tumble); const F = b.vel.length(), spieler = b.owner && b.owner.isPlayer; this.ww += min(5, b.ammo.mass * F * 0.55) * (dz < 0 ? -1 : 1);
    if (spieler) { const n = wertung(this.art, u, v, dia / 2 / g); this.treffer.push({ u, v, n, dia: dia / g }); b.ziel = { x, y, z, v: F, bahn: this }; }
    const e = G.effects; if (e) for (let i = 0; i < 3; i++) e.chunk(x, y, z - 0.02, (Math.random() - 0.5) * 1.2, Math.random() * 0.8, dz * (0.6 + Math.random()), 0xe6dfcc, 0.008, 0.001, 0.01, 30); if (!spieler) this.male(); return 'durch';
  }
  /** Loch ins Papier stanzen: ausgefranster Rand, Bleisaum, aufgeworfene Fasern */
  loch(u, v, d, quer) {
    const { q, k, t } = this.eigen, r = max(2.2, d * k / 2 * 0.92), x = u * k, y = -v * k, n = 14, a0 = Math.random() * 6; q.save(); q.translate(x, y); if (quer) { q.rotate(Math.random() * 3); q.scale(1, 1.9); }
    const zug = (f, s) => { q.beginPath(); for (let i = 0; i <= n; i++) { const a = a0 + i / n * 2 * PI, R = r * f * (1 + s * sin(i * 7.3 + a0 * 9)); q.lineTo(cos(a) * R, sin(a) * R); } q.closePath(); };
    q.fillStyle = 'rgba(236,230,214,.9)'; zug(1.42, 0.2); q.fill(); const w = q.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 1.35); w.addColorStop(0, 'rgba(38,36,34,.85)'); w.addColorStop(1, 'rgba(60,56,50,0)'); q.fillStyle = w; zug(1.35, 0.1); q.fill();
    for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28, l = r * (1.4 + Math.random() * 1.1); q.strokeStyle = 'rgba(70,62,50,.6)'; q.lineWidth = max(0.7, r * 0.1); q.beginPath(); q.moveTo(cos(a) * r * 0.9, sin(a) * r * 0.9); q.lineTo(cos(a + 0.1) * l, sin(a + 0.1) * l); q.stroke(); }
    q.globalCompositeOperation = 'destination-out'; q.fillStyle = '#000'; zug(1, 0.09); q.fill(); q.restore(); t.needsUpdate = true;
  }
  fahre(i) { i = max(0, min(this.dist.length - 1, i)); if (i === this.i) return; this.i = i; if (G.audio) G.audio.click(); this.male(); }
  update(dt) {
    // Laufwagen: beschleunigt, bremst rechtzeitig, Scheibe schwingt nach
    const ziel = this.dist[this.i], weg = ziel - this.d, vm = this.tempo, a = vm * 1.4;
    if (abs(weg) > 0.004 || abs(this.v) > 0.01) { const soll = Math.sign(weg) * min(vm, Math.sqrt(2 * a * abs(weg)) * 0.95), dv = max(-a * dt, min(a * dt, soll - this.v)); this.v += dv; this.d += this.v * dt; if (abs(ziel - this.d) < 0.02 && abs(this.v) < 0.5) { this.d = ziel; this.v = 0; this.male(); } this.ww += dv * 0.5; this.z = this.linie - this.d; this.grp.position.z = this.z; if ((this.mt = (this.mt || 0) - dt) <= 0) { this.mt = 0.12; this.male(); } }
    if (abs(this.wink) > 1e-4 || abs(this.ww) > 1e-4) { this.ww += (-this.wink * 46 - this.ww * 2.6) * dt; this.wink += this.ww * dt; this.wink = max(-0.7, min(0.7, this.wink)); this.pap.rotation.x = -this.wink; }
  }
  /** Bild der Trefferanzeige neu zeichnen */
  male() {
    if (!this.c) return; const x = this.c.getContext('2d'), W = 736, H = 520, T = this.treffer, A = SCHEIBEN[this.art]; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#0d0f10'; x.fillRect(0, 0, W, H);
    // Ausschnitt: enge Gruppen werden vergrößert
    const f0 = 392 / max(A.b, A.h), weit = T.length ? max(...T.map((t) => max(abs(t.u), abs(t.v)))) + 0.01 : 1; let zoom = 1; if (T.length) for (const q of [2, 3]) if (weit * f0 * q < 190) zoom = q;
    x.save(); x.beginPath(); x.rect(14, 14, 400, 400); x.clip(); x.fillStyle = '#17191b'; x.fillRect(14, 14, 400, 400); x.translate(214, 214); zeichne(x, this.art, f0 * zoom, false);
    T.forEach((t, i) => { const l = i === T.length - 1, r = max(l ? 7 : 5, t.dia * f0 * zoom / 2); x.beginPath(); x.arc(t.u * f0 * zoom, -t.v * f0 * zoom, r, 0, 2 * PI); x.fillStyle = l ? AMBER : 'rgba(245,246,244,.95)'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#0d0f10'; x.stroke(); if (l) { x.beginPath(); x.arc(t.u * f0 * zoom, -t.v * f0 * zoom, r + 7, 0, 2 * PI); x.strokeStyle = AMBER; x.lineWidth = 3; x.stroke(); } }); x.restore();
    if (zoom > 1) { x.fillStyle = 'rgba(13,15,16,.8)'; x.fillRect(22, 380, 46, 26); x.fillStyle = '#eef1ef'; x.font = `600 17px ${SCHRIFT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(zoom + '×', 45, 394); }
    // Werte
    const L = 438, zeile = (y, k, v, gr = 24, farbe = '#eef1ef') => { x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = '#8d9492'; x.font = `500 16px ${SCHRIFT}`; x.fillText(k, L, y); x.fillStyle = farbe; x.font = `600 ${gr}px ${SCHRIFT}`; x.fillText(v, L, y + gr + 5); };
    x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = '#eef1ef'; x.font = `600 24px ${SCHRIFT}`; x.fillText('Bahn ' + this.nr, L, 40); x.textAlign = 'right'; x.fillText(round(this.d) + ' m', W - 20, 40); x.fillStyle = '#2a2e30'; x.fillRect(L, 54, W - L - 20, 2);
    const e = T.at(-1), g = this.gross; if (e) { x.textAlign = 'left'; x.fillStyle = AMBER; x.font = `700 84px ${SCHRIFT}`; x.fillText(e.n || '0', L - 4, 136); const lx = e.u * g * 100, ly = e.v * g * 100, X = L + (e.n === 10 ? 108 : 66); x.fillStyle = '#c9cecb'; x.font = `500 18px ${SCHRIFT}`; x.fillText(`${zahl(abs(lx))} cm ${lx < 0 ? 'links' : 'rechts'}`, X, 100); x.fillText(`${zahl(abs(ly))} cm ${ly < 0 ? 'tief' : 'hoch'}`, X, 126); }
    else { x.textAlign = 'left'; x.fillStyle = '#8d9492'; x.font = `500 20px ${SCHRIFT}`; x.fillText('Bereit.', L, 100); x.fillText('Noch kein Treffer.', L, 126); }
    const s = T.reduce((q, t) => q + t.n, 0); let gr = 0; for (let i = 0; i < T.length; i++) for (let j = 0; j < i; j++) gr = max(gr, hypot(T[i].u - T[j].u, T[i].v - T[j].v)); zeile(172, 'Treffer', String(T.length)); x.textAlign = 'left'; const sp = L + 140; x.fillStyle = '#8d9492'; x.font = `500 16px ${SCHRIFT}`; x.fillText('Ringe', sp, 172); x.fillStyle = '#eef1ef'; x.font = `600 24px ${SCHRIFT}`; x.fillText(String(s), sp, 201);
    zeile(236, 'Schnitt', T.length ? zahl(s / T.length, 1) : '–'); x.fillStyle = '#8d9492'; x.font = `500 16px ${SCHRIFT}`; x.fillText('Streukreis', sp, 236); x.fillStyle = '#eef1ef'; x.font = `600 24px ${SCHRIFT}`; x.fillText(T.length > 1 ? zahl(gr * g * 100) + ' cm' : '–', sp, 265);
    const M = this.mess; x.fillStyle = '#2a2e30'; x.fillRect(L, 284, W - L - 20, 2); x.font = `500 16px ${SCHRIFT}`; (M || [['Geschoss', '–'], ['Auftreffen', '–'], ['Energie', '–'], ['Abfall', '–']]).forEach(([k, v], i) => { const y = 312 + i * 26; x.textAlign = 'left'; x.fillStyle = '#8d9492'; x.fillText(k, L, y); x.textAlign = 'right'; x.fillStyle = '#c9cecb'; x.fillText(v, W - 20, y); });
    // Berührfelder
    const B = ['Näher', 'Weiter', 'Scheibe', 'Neu']; B.forEach((t, i) => { const [a, b, w, h] = FELD(i), aus = (i === 0 && this.i === 0) || (i === 1 && this.i === this.dist.length - 1); x.fillStyle = this.an === i && !aus ? '#eef1ef' : '#1f2325'; x.beginPath(); x.roundRect(a, b, w, h, 8); x.fill(); x.fillStyle = aus ? '#4a5052' : this.an === i ? '#0d0f10' : '#eef1ef'; x.font = `600 23px ${SCHRIFT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, a + w / 2, b + h / 2 + 1); });
    this.tex.needsUpdate = true;
  }
  /** Blick auf ein Berührfeld? Rückgabe 0…3 oder -1 */
  feld(p, d) {
    const e = this.schirm.matrixWorld.elements, nx = e[8], ny = e[9], nz = e[10], q = this.schirm.position, dn = d.x * nx + d.y * ny + d.z * nz; if (dn > -0.05) return -1; const t = ((q.x - p.x) * nx + (q.y - p.y) * ny + (q.z - p.z) * nz) / dn; if (t < 0 || t > 2.1) return -1;
    const rx = p.x + d.x * t - q.x, ry = p.y + d.y * t - q.y, rz = p.z + d.z * t - q.z, u = (rx * e[0] + ry * e[1] + rz * e[2]) / 0.46 + 0.5, v = 0.5 - (rx * e[4] + ry * e[5] + rz * e[6]) / 0.325; if (u < 0 || u > 1 || v < 0 || v > 1) return -1;
    if (v < 0.79) return -2; return min(3, Math.floor(u * 4));
  }
  druecke(i) { if (i === 0) this.fahre(this.i - 1); else if (i === 1) this.fahre(this.i + 1); else if (i === 2) { this.art = this.art === 'ring' ? 'mann' : 'ring'; this.neu(); } else if (i === 3) { this.mess = null; this.neu(); } if (i > 1 && G.audio) G.audio.click(); }
  hinweis(i) { return ['Scheibe näher holen', 'Scheibe weiter weg', this.art === 'ring' ? 'Mannscheibe aufhängen' : 'Ringscheibe aufhängen', 'Neue Scheibe'][i]; }
}
const FELD = (i) => [14 + i * 179.5, 430, 169.5, 74];

/** Bedienung aller Anzeigen: Blick auf ein Feld hebt es hervor, die Aktionstaste drückt es */
export function bedienen(bahnen, P) {
  const p = G.camera.position; let wer = null, was = -1; const d = G.camera.getWorldDirection(_d); if (P.s.alive) for (const b of bahnen) { const q = b.schirm.position; if (abs(q.x - p.x) > 2 || abs(q.z - p.z) > 2.2) continue; const f = b.feld(p, d); if (f >= 0) { wer = b; was = f; } }
  for (const b of bahnen) { const a = b === wer ? was : -1; if (b.an !== a) { b.an = a; b.male(); } }
  G.map.hinweis = wer ? `<b>${Input.label('use')}</b> ${wer.hinweis(was)}` : null; if (wer && Input.actHit('use')) wer.druecke(was);
}
const _d = new THREE.Vector3();

/** Messwerte eines Schusses als Zeilen */
export function messwerte(b) {
  const z = b.ziel || b.hitPos; if (!z) return null; const x = z.x - b.start.x, y = z.z - b.start.z, dist = hypot(x, y), v1 = b.ziel ? b.ziel.v : b.hitVel, e0 = 0.5 * b.ammo.mass * b.v0 * b.v0, e1 = 0.5 * b.ammo.mass * v1 * v1; let drop = 0;
  if (b.track && b.track[1]) { const t = _d.copy(b.track[1]).sub(b.track[0]).normalize(), l = (z.x - b.start.x) * t.x + (z.y - b.start.y) * t.y + (z.z - b.start.z) * t.z; drop = b.start.y + t.y * l - z.y; }
  return { dist, v0: b.v0, v1, e0, e1, drop, name: b.ammo.name, pens: b.pens, ricos: b.ricos };
}
/** kleine Messwerte unter den Treffern der Bahn */
export const kurz = (m) => [[m.name, `${round(m.v0)} m/s`], ['Auftreffen', `${round(m.v1)} m/s`], ['Energie', `${round(m.e0)} → ${round(m.e1)} J`], ['Abfall', `${zahl(max(0, m.drop) * 100)} cm`]];

/** Große Messtafel an der Wand: Werte des letzten Schusses */
export class Messtafel {
  constructor(x, y, z, yaw, b = 1.5) { const c = this.c = leinwand(960, 540); this.t = bild(c); const m = new THREE.Mesh(new THREE.PlaneGeometry(b, b * 0.5625), new THREE.MeshBasicMaterial({ map: this.t, color: new THREE.Color(1.1, 1.1, 1.1) })); m.position.set(x, y, z); m.rotation.y = yaw; m.userData.noAO = true; G.scene.add(m); this.zeig(null); }
  zeig(m, wo = '') {
    const x = this.c.getContext('2d'); x.fillStyle = '#0d0f10'; x.fillRect(0, 0, 960, 540); x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillStyle = '#eef1ef'; x.font = `600 34px ${SCHRIFT}`; x.fillText('Letzter Schuss', 44, 66); x.textAlign = 'right'; x.fillStyle = AMBER; x.fillText(wo, 916, 66); x.fillStyle = '#2a2e30'; x.fillRect(44, 88, 872, 3);
    const L = m ? [['Munition', m.name], ['Entfernung', zahl(m.dist) + ' m'], ['Mündung', round(m.v0) + ' m/s'], ['Auftreffen', round(m.v1) + ' m/s'], ['Energie', `${round(m.e0)} → ${round(m.e1)} J`], ['Geschossabfall', zahl(max(0, m.drop) * 100) + ' cm'], ['Durchschläge', String(m.pens)], ['Abpraller', String(m.ricos)]] : [['Bereit', '–']];
    L.forEach(([k, v], i) => { const s = i % 2 * 448, y = 146 + Math.floor(i / 2) * 104; x.textAlign = 'left'; x.fillStyle = '#8d9492'; x.font = `500 26px ${SCHRIFT}`; x.fillText(k, 44 + s, y); x.fillStyle = '#eef1ef'; x.font = `600 ${v.length > 18 ? 30 : 40}px ${SCHRIFT}`; x.fillText(v, 44 + s, y + 46); }); this.t.needsUpdate = true;
  }
}

/** Sechs runde Fallplatten: kippen beim Treffer nach hinten und stellen sich wieder auf, wenn alle liegen */
export class Fallplatten {
  constructor(x, y, z) {
    this.P = []; const g = new THREE.CylinderGeometry(0.11, 0.11, 0.012, 28); g.rotateX(PI / 2); g.translate(0, 0.115, 0); const m = new THREE.MeshStandardMaterial({ color: 0xd9d9d3, roughness: 0.5, metalness: 0.2 }), s = new THREE.MeshStandardMaterial({ color: 0x7a7f82, roughness: 0.45, metalness: 0.9 });
    for (let i = 0; i < 6; i++) { const h = new THREE.Group(), k = new THREE.Mesh(g, m.clone()), f = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), s); k.castShadow = k.receiveShadow = true; h.add(k, f); h.position.set(x - 1.125 + i * 0.45, y, z); G.scene.add(h); this.P.push({ h, k, x: h.position.x, a: 0, w: 0, um: false, n: 0 }); } this.y = y + 0.115; this.z = z; this.t = 0; G.targets.push(this);
  }
  raycast(ox, oy, oz, dx, dy, dz, T) { if (abs(dz) < 1e-6) return -1; const t = (this.z - oz) / dz; if (t < 0 || t > T) return -1; const x = ox + dx * t, y = oy + dy * t; for (const p of this.P) if (!p.um && hypot(x - p.x, y - this.y) < 0.11) { this.p = p; return t; } return -1; }
  onHit(x, y, z, b, E, dx, dy, dz) { const p = this.p; p.w += min(16, 3 + b.ammo.mass * b.vel.length() * 2.2) * (dz < 0 ? 1 : -1); p.um = true; p.n++; b.ziel = { x, y, z, v: b.vel.length() }; G.effects.impact(x, y, z, -dx, -dy, -dz, MAT.metal, E * 0.4, b, true); if (G.audio && G.audio.ctx) { G.audio.budget = max(G.audio.budget, 1); G.audio.impact('metal', x, y, z, 2600); } const v = 0.85 - min(0.35, p.n * 0.02); p.k.material.color.setRGB(v, v, v * 0.97); }
  update(dt) {
    let liegt = 0; for (const p of this.P) { if (p.um) { p.w += 26 * sin(max(0.2, p.a)) * dt; p.a += p.w * dt; if (p.a > 1.5) { p.a = 1.5; p.w *= -0.28; if (abs(p.w) < 0.6) p.w = 0; } if (p.a > 1.4) liegt++; } p.h.rotation.x = -p.a; }
    if (liegt === 6) { this.t += dt; if (this.t > 1.6) { let auf = true; for (const p of this.P) { p.a = max(0, p.a - dt * 2.4); p.w = 0; if (p.a > 0) auf = false; } if (auf) { for (const p of this.P) p.um = false; this.t = 0; } else for (const p of this.P) p.h.rotation.x = -p.a; } } else if (this.t > 1.6) { let auf = true; for (const p of this.P) { p.a = max(0, p.a - dt * 2.4 - 26 * sin(max(0.2, p.a)) * dt * dt); p.w = 0; if (p.a > 0) auf = false; p.h.rotation.x = -p.a; } if (auf) { for (const p of this.P) p.um = false; this.t = 0; } }
  }
}

/** Beschriftungen: alle Schilder einer Karte in einem Bild und einem Netz. w × h in Metern; text = Zeilen [Text, Größe (Anteil der Höhe), Farbe?] */
export class Schilder {
  constructor(N = 2048) { this.c = leinwand(N, N); this.x = this.c.getContext('2d'); this.N = N; this.px = 4; this.py = 4; this.zh = 0; this.P = []; this.U = []; this.Q = []; }
  setze(x, y, z, yaw, w, h, malen, { flach = false, px = 260 } = {}) {
    const W = round(w * px), H = round(h * px), N = this.N; if (this.px + W + 4 > N) { this.px = 4; this.py += this.zh + 6; this.zh = 0; } if (this.py + H > N) { console.warn('Schilder: Bild voll'); return; } const X = this.x; X.save(); X.beginPath(); X.rect(this.px, this.py, W, H); X.clip(); X.translate(this.px, this.py); malen(X, W, H); X.restore();
    const u0 = this.px / N, u1 = (this.px + W) / N, v0 = 1 - (this.py + H) / N, v1 = 1 - this.py / N, c = cos(yaw), s = sin(yaw), K = (a, b) => (flach ? [x + a * c - b * s, y, z - a * s - b * c] : [x + a * c, y + b, z - a * s]), A = K(-w / 2, -h / 2), B = K(w / 2, -h / 2), C = K(w / 2, h / 2), D = K(-w / 2, h / 2), n = flach ? [0, 1, 0] : [s, 0, c];
    this.P.push(...A, ...B, ...C, ...A, ...C, ...D); this.U.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); for (let i = 0; i < 6; i++) this.Q.push(...n); this.px += W + 6; this.zh = max(this.zh, H);
  }
  text(x, y, z, yaw, w, h, zeilen, { grund = '#e9e7df', farbe = '#1b1d1f', rand = null, links = false, ...o } = {}) {
    this.setze(x, y, z, yaw, w, h, (X, W, H) => { if (grund) { X.fillStyle = grund; X.fillRect(0, 0, W, H); } if (rand) { X.strokeStyle = rand; X.lineWidth = H * 0.035; X.strokeRect(H * 0.04, H * 0.04, W - H * 0.08, H - H * 0.08); } let y0 = (H - zeilen.reduce((q, l) => q + l[1] * 1.25, 0) * H) / 2; X.textBaseline = 'middle'; X.textAlign = links ? 'left' : 'center'; for (const [t, g, f] of zeilen) { X.fillStyle = f || farbe; X.font = `${g > 0.13 ? 700 : 500} ${g * H}px ${SCHRIFT}`; X.fillText(t, links ? H * 0.09 : W / 2, y0 + g * H * 0.625, W * 0.94); y0 += g * H * 1.25; } }, o);
  }
  fertig() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.Q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); const t = bild(this.c), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, alphaTest: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; m.userData.noAO = true; G.scene.add(m); return m; }
}
