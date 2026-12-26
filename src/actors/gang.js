import * as THREE from 'three';

// Gehen, Laufen, Stehen: Schrittzyklus nach Gangmessungen, Füße mit festem Platz in der Welt, Becken über den Beinen.
//  - Takt: Schrittlänge, Schrittzahl und Standanteil aus dem Tempo. Die Uhr richtet sich nach dem Weg, den der stehende Fuß wirklich zurückgelegt hat.
//  - Jeder Fuß steht oder schwingt. Ein stehender Fuß bleibt in der Welt, wo er aufgesetzt wurde, und rollt ab (Ferse → Sohle → Ballen, die Zehen bleiben flach);
//    ein schwingender zielt auf den Punkt, an dem er landen wird, und kennt dort Höhe und Neigung des Bodens (Hang, Treppe).
//  - Becken: folgt einer ruhigen Bahn, steigt aber nie höher, als beide Beine reichen. So streckt sich kein Bein bis zum Anschlag und keines knickt weg.
// Zielwerte fürs Knie (Beugung): Gehen – Aufsetzen 5–15°, Mitte des Stands 10–20°, Abstoß 35–45°, Schwung 60–65°.
//                               Laufen – Aufsetzen 15–25°, Mitte 40–45°, Abstoß 15–25°, Schwung 90–115°.
// Rückwärts läuft derselbe Zyklus zeitlich rückwärts (so bewegen sich Menschen tatsächlich).
const { sin, cos, min, max, abs, hypot, sqrt, atan2, exp, PI } = Math;
const klemm = (x, a, b) => (x < a ? a : x > b ? b : x), misch = (a, b, t) => a + (b - a) * t, weich = (a, b, x) => { const t = klemm((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, zu = (a, b, k, dt) => a + (b - a) * (1 - exp(-k * dt)), dreh = (a, b) => { let d = (b - a) % (2 * PI); if (d > PI) d -= 2 * PI; else if (d < -PI) d += 2 * PI; return d; };
export const OBEN = 0.45, UNTEN = 0.44, LANG = 0.8877;   // Ober- und Unterschenkel; größte Länge des Beins (8° Beugung)
export const KNOECHEL = 0.06, BALLEN = 0.125, ZEHE = 0.08, FERSE = 0.082, BIEGE = 0.62;   // Knöchel über der Sohle, Abstand zum Ballen, Länge der Zehen, Abstand zur Ferse (m), größte Biegung der Zehen
const T = [0, 0.15, 0.35, 0.55, 0.75, 0.9, 1];
//             Weg (0 = Abstoß, 1 = Aufsetzen)          Höhe über der Standhöhe (Anfang/Ende aus der Standphase)   Fußneigung (− = Spitze nach unten)
const GEHEN = { u: [0, 0.05, 0.29, 0.58, 0.86, 0.985, 1], y: [0, 0.158, 0.118, 0.060, 0.050, 0.030, 0], p: [0, -0.90, -0.48, -0.05, 0.20, 0.26, 0.25] };
const LAUFEN = { u: [0, -0.07, 0.12, 0.48, 0.90, 1.07, 1], y: [0, 0.27, 0.36, 0.30, 0.18, 0.075, 0], p: [0, -1.3, -1.25, -0.7, -0.2, 0.02, 0.1] };
const SPRINT = { u: [0, -0.1, 0.08, 0.46, 0.93, 1.1, 1], y: [0, 0.34, 0.50, 0.43, 0.26, 0.1, 0], p: [0, -1.4, -1.45, -0.85, -0.25, 0, 0.06] };
/** Beine in der Luft über die Flugzeit: v = Weg in Sprungrichtung, y = Höhe des Knöchels über der Unterkante des Körpers, p = Fußneigung. V = Bein, das vorangeht, H = das andere, S = Sprung aus dem Stand */
const FLUG = {
  V: { v: [0.10, 0.30, 0.41, 0.43, 0.40, 0.35, 0.30], y: [0.26, 0.37, 0.40, 0.33, 0.19, 0.095, 0.062], p: [-0.3, -0.28, -0.12, 0.02, 0.08, 0.1, 0.1] },
  H: { v: [-0.45, -0.52, -0.50, -0.44, -0.37, -0.32, -0.29], y: [0.10, 0.17, 0.29, 0.38, 0.40, 0.37, 0.34], p: [-1.0, -1.25, -1.35, -1.32, -1.25, -1.2, -1.15] },
  S: { v: [0, 0, 0.04, 0.07, 0.08, 0.07, 0.05], y: [0.06, 0.055, 0.12, 0.155, 0.12, 0.075, 0.062], p: [-0.5, -0.95, -0.72, -0.5, -0.36, -0.26, -0.2] },
};
/** kubische Kurve durch die Stützpunkte (ungleich verteilt); a, b ersetzen Anfang und Ende */
const _k = new Float64Array(7);
function kurve(K, a, b, h, t) {
  _k[0] = a; for (let i = 1; i < 6; i++) _k[i] = K[i] * h; _k[6] = b;
  let i = 0; while (i < 5 && t > T[i + 1]) i++; const d = T[i + 1] - T[i], s = (t - T[i]) / d, m = (k) => (k <= 0 ? (_k[1] - _k[0]) / (T[1] - T[0]) : k >= 6 ? (_k[6] - _k[5]) / (T[6] - T[5]) : (_k[k + 1] - _k[k - 1]) / (T[k + 1] - T[k - 1]));
  const s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * _k[i] + (s3 - 2 * s2 + s) * d * m(i) + (3 * s2 - 2 * s3) * _k[i + 1] + (s3 - s2) * d * m(i + 1);
}
const bahn = (G, k, a, b, h, t) => { const g = G.lauf < 1 ? kurve(GEHEN[k], a, b, h, t) : 0, l = G.lauf > 0 ? misch(kurve(LAUFEN[k], a, b, h, t), G.spr > 0 ? kurve(SPRINT[k], a, b, h, t) : 0, G.spr) : 0; return misch(g, l, G.lauf); };

/** Schrittgrößen aus dem Tempo: f = Doppelschritte je Sekunde, D = Weg am Boden, duty = Anteil Stand, vorn = Aufsetzen vor der Hüfte. out.lauf und out.spr (0…1) stehen schon fest.
 *  hang = Steigung in Laufrichtung (+ bergauf): kürzere, schnellere Schritte; bergauf setzt der Fuß weiter vorn auf und bleibt weniger weit zurück; ab (0…1) = wie steil es hinuntergeht: tieferes Becken, kaum Abdruck, der hintere Fuß geht früher mit; quer (0…1) = seitwärts: kleinere Schritte */
export function takt(sp, duck, hang, quer, out) {
  const { lauf, spr } = out, auf = weich(0.08, 0.5, hang), ab = out.ab = weich(0.08, 0.5, -hang), kurz = (1 - 0.36 * auf - 0.38 * weich(0.1, 0.55, -hang)) * (1 - 0.3 * quer), fg = 0.58 + 0.345 * min(sp, 2.6), fl = 1.3 + 0.09 * (sp - 2.5), fd = 0.62 + 0.5 * sp, f = misch(misch(fg, fl, lauf), fd, duck) * misch(1, 1 / kurz, hang < 0 ? 0.9 : 0.7);
  const D = misch(misch(min(0.86, 0.62 * sp / fg), min(misch(0.76, 0.8, spr), 0.45 * sp / fl), lauf), min(0.64, 0.62 * sp / fd), duck) * kurz * (1 - 0.14 * ab);
  out.f = f; out.duty = klemm(D * f / max(sp, 0.05), 0.18, 0.64); out.D = max(0.02, out.duty * sp / f); out.vorn = out.D * (misch(misch(0.42, 0.33, lauf), 0.46, duck) + 0.13 * auf + 0.07 * ab); return out;
}
/** Abrollen: Neigung p → Knöchel gegenüber seinem Platz über dem Fußpunkt: [vor, hoch]. Bis z biegen sich die Zehen und bleiben flach, danach steht der Fuß auf der Zehenspitze */
const _r = [0, 0], _v = { x: 0, y: 0, z: 0 };
export function abrollen(p, z = BIEGE) {
  if (p >= 0) { _r[0] = -FERSE * (1 - cos(p)) - KNOECHEL * sin(p); _r[1] = KNOECHEL * cos(p) + FERSE * sin(p); return _r; }
  const d = max(0, -p - z); _r[0] = BALLEN * (1 - cos(p)) - KNOECHEL * sin(p) + ZEHE * (1 - cos(d)); _r[1] = KNOECHEL * cos(p) - BALLEN * sin(p) + ZEHE * sin(d); return _r;
}
/** Neigung des Fußes im Stand, t = 0 (Aufsetzen) … 1 (Abstoß) */
function standNeigung(t, G, duck, rev) {
  const auf = misch(0.25, 0.08, G.lauf) * klemm(G.D / 0.5, 0, 1) * (1 - duck), ab = -misch(0.95, 1.0, G.lauf) * klemm(G.D / 0.6, 0.3, 1) * (1 - 0.25 * duck) * (rev ? 0.58 : 1) * (1 - 0.45 * G.ab);
  if (t < 0.16) return auf * (1 - max(0, t) / 0.16); const r = weich(misch(0.42, 0.4, G.lauf), 1.05, t); return ab * r * r;
}
/** Höhe des Beckens gegenüber der Standhöhe: Gehen – oben über dem Standbein; Laufen – unten über dem Standbein, oben im Flug; bergab tiefer */
export function wippen(g, G) { const c = cos(PI * 4 * (g - G.duty * 0.5)), k = klemm(G.D / 0.75, 0, 1), a = 1 - 0.6 * G.ab; return misch(misch(0.017 * k + 0.018 * G.ab, -0.032 * a * k, G.lauf), -0.034 * a * k, G.spr) * c + misch(misch(0.017, 0.004, G.lauf), -0.006, G.spr) - 0.058 * G.ab; }

const PLATZ = [{ x: -0.14, z: -0.12, a: 0.06, kx: -0.14, kz: -0.24, p: 0 }, { x: 0.15, z: 0.13, a: -0.42, kx: 0.15, kz: 0.405, p: -0.95 }];   // Füße im Stehen und Hocken (rechts hinten auf dem Ballen)
const KANTE = [0, -0.045, 0.045, -0.09, 0.09, -0.135, 0.135, -0.18, 0.18], _kv = new Float32Array(9), _kf = new Float32Array(9), _kz = new Float32Array(9);
const neuerFuss = () => ({ stand: true, frei: false, x: 0, z: 0, g: 0, a: 0, p: 0, nk: 0, nq: 0,   // Fußpunkt (Welt), Bodenhöhe, Richtung, Neigung durchs Abrollen, Hangneigung längs und quer
  sx: 0, sz: 0, sy: 0, hx: 0, hz: 0, sg: 0, sp: 0, sa: 0, sk: 0, sq: 0, rx: 0, rz: 0, zx: 0, zz: 0, zg: 0, zk: 0, zq: 0, zs: false, ss: false, zd: false, n: 0, t: 0, ab: -1, weit: false, dauer: 0.3, ende: 1,   // Schwung: Anfang (gegenüber der Figur, Höhe in der Welt), Ziel, Fortschritt
  wX: 0, wY: 0, wZ: 0, X: 0, Y: 0, Z: 0, vX: 0, vY: 0, vZ: 0, ox: 0, oy: 0, oz: 0, neig: 0, zehe: 0, reicht: 9 });   // Ergebnis: Knöchel in der Welt, Ausgleich nach Sprüngen, Neigung, Biegung der Zehen, Höchstmaß fürs Becken
export class Beine {
  constructor() { this.F = [neuerFuss(), neuerFuss()]; this.neu = true; this.geht = false; this.rev = false; this.yS = 0; this.vS = 0; this.hang = 0; this.ruhT = 0; this.px = this.py = this.pz = 0; this.luft = false; this.zehen = BIEGE; this.bE = this.bO = this.bV = 0; this.bA = this.bS = this.bX = this.bXa = 0; this.bNeu = true; this.nS = 0; this.nF = 0; this.tS = 0.29; this.kS = 1; this.f0 = 1; this.hN = 0; this.tL = 0; this.voran = 0; }
  /** ein Bild weiter. o: dt, x, y, z, yaw, vx, vz, sp, dx, dz (Laufrichtung in der Welt, rückwärts entgegen der Bewegung), rev, G (Takt), g (Schrittphase), duck, quer, huefte (Richtung des Beckens), breit, heben, luft, hy (Höhe der Hüfte über dem Boden),
   *  geht, hinkt [links, rechts], boden(x, z, hoechstens), auf(i, kraft). Gibt die neue Schrittphase zurück */
  schritt(o) {
    const F = this.F, dt = o.dt; let g = o.g;
    if (this.neu || hypot(o.x - this.px, o.z - this.pz) > 0.9 + o.sp * dt * 2 || abs(o.y - this.py) > 1.6) this._hinstellen(o);
    this.px = o.x; this.py = o.y; this.pz = o.z;
    if (dt > 0) this._linie(o);
    if (o.luft) { this._springen(o); return g; } if (this.luft) g = this._landen(o, g);
    if (o.geht !== this.geht || o.rev !== this.rev) g = this._wechsel(o, g);
    if (this.geht) g = this._gehen(o, g); else this._stehen(o);
    for (let i = 0; i < 2; i++) this._ergebnis(o, i);
    return g;
  }
  /** Ruhige Bodenlinie unter der Figur (yS, Steiggeschwindigkeit vS, Steigung hang in Laufrichtung): Ausgleichsgerade durch fünf Punkte vor und hinter ihr. An Stufen und Kanten wird daraus eine Rampe, das Becken steigt schon vor der Stufe */
  _linie(o) {
    const dt = o.dt, F = this.F; if (o.luft) { this.yS = o.y; this.vS = 0; return; } let m = o.y + klemm((F[0].g + F[1].g) / 2 - o.y, -0.25, 0.25), st = 0;   // im Stehen: Mitte zwischen den Füßen (Mulde, Kuppe, schräger Hang)
    if (o.sp > 0.3) {
      const dx = o.vx / o.sp * 0.2, dz = o.vz / o.sp * 0.2, h0 = o.boden(o.x, o.z, o.y + 0.3); m = h0;
      for (let q = -1; q < 2; q += 2) { let y = h0, d = 0; for (let j = 1; j < 3; j++) { const e = o.boden(o.x + dx * j * q, o.z + dz * j * q, y + 0.46) - y; if (abs(e) < 0.46) d = e; else d *= 0.5; y += d; m += y; st += q * j * y; } }
      m /= 5; st = klemm(st / 2, -0.9, 0.9); if (abs(m - o.y) > 0.4) m = o.y;
    }
    this.hang = zu(this.hang, st, 8, dt); this.vS = this.hang * o.sp; this.yS = zu(this.yS + this.vS * dt, m, 13, dt); if (abs(o.y - this.yS) > 0.5) this.yS = o.y;
  }
  /** Höhe des Beckens über der Bodenlinie: frei = wie es Haltung und Gangart wollen, grenze = so hoch reichen beide Beine beim nächsten Aufsetzen, hart = so hoch reichen sie jetzt. Der Abstand bleibt über die Schritte stehen, statt bei jedem Aufsetzen neu zu entstehen; Sprünge der freien Bahn (Gangwechsel) klingen weich ab */
  becken(dt, frei, grenze, hart, rate = 1.5) {
    this.hN = this.yS + frei - 0.02; const soll = max(0, frei - min(grenze, hart) - 0.007); if (this.bNeu || dt <= 0) { if (this.bNeu) { this.bE = this.bO = soll; this.bV = 0; this.bA = frei; this.bS = 0; this.bX = 0; this.bNeu = false; } return this.bA + this.bX - max(this.bO, soll); }
    const ist = this.bA + this.bX + this.bS * dt - frei, gr = 0.004 + 60 * dt * dt; this.bX *= exp(-dt * 10); if (abs(ist - this.bX) > gr) this.bX = ist - Math.sign(ist - this.bX) * gr; this.bX = klemm(this.bX, -0.25, 0.25); this.bS = klemm((frei + this.bX - this.bA - this.bXa) / dt, -3, 3); this.bA = frei; this.bXa = this.bX;
    this.bE = max(soll, this.bE * exp(-(rate + 70 * max(0, this.bE - 0.035)) * dt)); const w = 24, n = Math.ceil(dt / 0.012), h = dt / n; for (let i = 0; i < n; i++) { this.bV += ((this.bE - this.bO) * w * w - 2 * w * this.bV) * h; this.bO += this.bV * h; }
    const nm = frei - hart - 0.02; if (this.bO < nm) { this.bV = max(this.bV, min(1.5, (nm - this.bO) / dt)); this.bO = nm; } return frei + this.bX - this.bO;
  }
  _hinstellen(o) {
    const c = cos(o.yaw), s = sin(o.yaw), k = o.duck > 0.5; this.neu = false; this.geht = false; this.luft = false; this.hN = 0; this.yS = o.y; this.vS = 0; this.hang = 0; this.ruhT = 0; this.bNeu = true; this.nS = 0; this.kS = 1;
    for (let i = 0; i < 2; i++) { const P = PLATZ[i], F = this.F[i], x = k ? P.kx : P.x, z = k ? P.kz : P.z; F.stand = true; F.frei = false; F.x = o.x + c * x + s * z; F.z = o.z - s * x + c * z; F.a = o.yaw + P.a; F.p = k ? P.p : 0; this._boden(o, F, F.x, F.z, F.a, o.y); F.g = F.zg; F.nk = F.zk; F.nq = F.zq; F.ox = F.oy = F.oz = 0; this._stand(F); F.X = F.wX; F.Y = F.wY; F.Z = F.wZ; F.vX = F.vY = F.vZ = 0; }
  }
  /** Boden an einem Platz: Höhe (zg), Neigung längs (zk) und quer (zq). Liegt eine Stufenkante unter der Sohle, rückt der Fuß ganz auf eine der Stufen (F.zx, F.zz) */
  _boden(o, F, x, z, a, y, neben = null) {
    const fx = -sin(a), fz = -cos(a), h = (d, q = 0) => o.boden(x + fx * d - fz * q, z + fz * d + fx * q, y + 0.56); F.zx = x; F.zz = z; let v = h(0.1), f = h(-0.05), z0 = h(0.19); const m = h(0.025);
    F.zs = abs(m - (v + f) / 2) > 0.022 || abs(z0 - 2 * v + m) > 0.05;
    if (F.zs) {   // Kante unter der Sohle: Ferse und Ballen auf dieselbe Stufe, die Spitze darf vorn überstehen, aber nicht in der nächsten Stufe stecken
      const nah = o.geht ? (o.rev ? 1 : -1) * Math.sign(fx * o.dx + fz * o.dz) : 0; let b = 9, bj = 0, H = 9, m = 0;   // lieber näher an der Figur als weiter weg: sonst muss das Becken tief hinunter. H = Stufenhöhe
      for (let j = 0; j < KANTE.length; j++) { const d = KANTE[j], v2 = _kv[j] = h(0.1 + d), f2 = _kf[j] = h(-0.05 + d); _kz[j] = h(0.2 + d); let e = abs(v2 - f2); if (e > 0.06 && e < H) H = e; e = abs(v2 - _kv[0]); if (e > 0.06 && e < H) H = e; }
      if (neben && H < 0.3 && abs(this.hang) > 0.2) { const q = o.sp / (2 * this.f0) * abs(this.hang) / H; if (!this.nS || abs(q - this.nS) > 0.75) this.nS = max(1, Math.floor(q + 0.32)); this.tS = H / abs(this.hang); m = this.nS * Math.sign(this.hang); }   // auf der Treppe: gleichmäßig jede (oder jede zweite) Stufe, gezählt vom anderen Fuß
      for (let j = 0; j < KANTE.length; j++) { const d = KANTE[j], v2 = _kv[j], f2 = _kf[j], k = abs(d) * (d * nah < 0 ? 2.4 : 1) + (abs(v2 - f2) > 0.04 ? (v2 > f2 ? 0.35 : 0.5) : 0) + (_kz[j] > v2 + 0.04 ? 0.6 : 0) + (m ? 0.24 * abs((v2 - neben.g) / H - m) : 0); if (k < b - 1e-4) { b = k; bj = j; } }
      const d = KANTE[bj]; v = _kv[bj]; f = _kf[bj]; F.zx = x + fx * d; F.zz = z + fz * d; if (abs(v - f) > 0.04) v = f = max(v, f);
    }
    F.zg = v * 0.333 + f * 0.667; F.zk = klemm(atan2(v - f, 0.15), -0.6, 0.6); const q = o.sp > 5 ? 0 : h(0.02, 0.045) - h(0.02, -0.045); F.zq = abs(q) < 0.07 ? klemm(atan2(q, 0.09), -0.35, 0.35) : 0;
  }
  /** Übergang Stehen ↔ Gehen und Wechsel der Laufrichtung: die Schrittphase zu den Füßen passend wählen */
  _wechsel(o, g) {
    const F = this.F, G = o.G, a = (i) => (F[i].X - o.x) * o.dx + (F[i].Z - o.z) * o.dz, start = !this.geht; this.geht = o.geht; this.rev = o.rev;
    if (!o.geht) { this.ruhT = 0.4; for (const f of F) if (!f.stand) this._abheben(o, f, true, 0.24); return g; }
    let i;
    if (start) { i = !F[0].stand ? 0 : !F[1].stand ? 1 : (a(0) < a(1)) === !o.rev ? 0 : 1; for (const f of F) if (!f.stand) { this._abheben(o, f, false); } g = o.rev ? 0.9999 - i * 0.5 : G.duty + 0.0001 - i * 0.5; }   // der hintere Fuß geht zuerst
    else { i = F[0].stand && F[1].stand ? (a(0) > a(1) ? 0 : 1) : F[0].stand ? 0 : 1; g = klemm((G.vorn - a(i)) / G.D, 0.02, 0.98) * G.duty - i * 0.5; for (const f of F) if (!f.stand) this._abheben(o, f, false); }
    return ((g % 1) + 1) % 1;
  }
  /** Fuß löst sich: Anfang der Bahn ist die Lage von jetzt */
  _abheben(o, f, frei, dauer = 0.3) { f.stand = false; f.frei = frei; f.sx = f.X - o.x; f.sz = f.Z - o.z; f.sy = f.Y; f.sg = f.g; f.sp = f.p; f.sa = f.a; f.sk = f.nk; f.sq = f.nq; f.ss = f.zs; f.ab = -1; f.weit = false; f.t = 0; f.dauer = dauer; f.zd = false; f.n = 0; f.hx = f.X; f.hz = f.Z; }
  _gehen(o, g) {
    const F = this.F, G = o.G, sg = o.rev ? -1 : 1, dt = o.dt; let e = 0, n = 0;
    // Treppe: Schrittzahl so wählen, dass jeder Schritt gleich viele Stufen nimmt
    this.f0 = G.f; this.kS = zu(this.kS, this.nS ? klemm(o.sp / (2 * this.nS * this.tS * G.f), 0.6, 1.75) : 1, 10, dt); if (abs(this.kS - 1) > 0.01) { const d = this.kS ** -0.8; G.f *= this.kS; G.D *= d; G.vorn *= d; G.duty = klemm(G.D * G.f / max(o.sp, 0.05), 0.2, 0.64); }
    for (let i = 0; i < 2; i++) { const f = F[i], ph = (g + i * 0.5) % 1; if (!f.stand || ph >= G.duty) continue; e += (G.vorn - ((f.x - o.x) * o.dx + (f.z - o.z) * o.dz)) / G.D - ph / G.duty; n++; }
    const rate = G.f * klemm(1 + 1.7 * sg * (n ? e / n : 0), 0.75, 2); g = (((g + sg * rate * dt) % 1) + 1) % 1;
    for (let i = 0; i < 2; i++) {
      const f = F[i], s = i ? 1 : -1, ph = (g + i * 0.5) % 1, soll = ph < G.duty && !(f.ab >= 0 && (o.rev ? ph <= f.ab : ph >= f.ab)), hx = o.x + cos(o.huefte) * s * 0.1, hz = o.z - sin(o.huefte) * s * 0.1;
      if (f.stand && !soll) this._abheben(o, f, false);
      else if (f.stand && f.weit) { this._abheben(o, f, false); f.ab = ph; }   // Bein gestreckt, der Körper ist weiter: früher abheben (Abbiegen, Bremsen, Antritt), statt das Becken herunterzuziehen
      else if (!f.stand && soll) {   // aufsetzen: ab jetzt bleibt der Fuß, wo er ist
        f.stand = true; if (!f.zd) this._ziel(o, f, i, s, 0); f.x = f.zx; f.z = f.zz; f.g = f.zg; f.nk = f.zk; f.nq = f.zq; f.a = o.huefte - s * 0.1; if (o.auf) o.auf(i, G);
      }
      if (f.stand) {
        const t = ph / G.duty; f.p = standNeigung(t, G, o.duck, o.rev) * (1 - 0.45 * o.quer);
        const w = dreh(o.huefte, f.a); if (abs(w) > 0.55) f.a = o.huefte + 0.55 * Math.sign(w);   // Körper dreht weiter: der Fuß dreht auf dem Ballen mit
        const ax = f.x - hx, az = f.z - hz, a = hypot(ax, az); if (a > 0.68) { const q = 0.68 / a - 1; f.x += ax * q; f.z += az * q; }   // hoffnungslos zurückgeblieben (weggestoßen, scharf abgebogen): nachziehen
        this._stand(f); f.weit = false;
        if (this.hN) {   // Bein fast gestreckt: der Fuß rollt weiter ab – hinten über den Ballen, vorn (rückwärts gehen) über die Ferse. Reicht das nicht, hebt er früher ab
          const vorn = -sin(f.a) * (f.wX - hx) - cos(f.a) * (f.wZ - hz) > 0; let e = hypot(f.wX - hx, f.wY - this.hN + 0.025, f.wZ - hz) - LANG;
          for (let k = 0; k < 2 && e > 0 && f.p > -1.2 && f.p < 0.5; k++) { f.p = klemm(f.p + (vorn ? 1 : -1) * min(0.4, e * 9), -1.2, 0.5); this._stand(f); e = hypot(f.wX - hx, f.wY - this.hN + 0.025, f.wZ - hz) - LANG; } f.weit = e > 0.028 && ((f.wX - hx) * o.vx + (f.wZ - hz) * o.vz < 0 || (o.sp < 0.9 && F[1 - i].stand));
        }
      } else {
        const a = f.ab, lang = a < 0 ? 1 - G.duty : o.rev ? a + 1 - G.duty : 1 - a, q = klemm(a < 0 ? (o.rev ? 1 - ph : ph - G.duty) / lang : (o.rev ? (a - ph + 1) % 1 : ph - a) / lang, 0, 1), t = o.rev ? 1 - q : q, rest = (1 - q) * lang / G.f;   // t: Stelle im Schrittbild, q: Fortschritt des Schwungs
        if (f.zd && q < 0.93) { const w = o.hinkt[i], v = (o.rev ? G.vorn - G.D : G.vorn) * w; if (hypot(f.zx - o.x - o.vx * rest - o.dx * v - cos(o.huefte) * s * o.breit, f.zz - o.z - o.vz * rest - o.dz * v + sin(o.huefte) * s * o.breit) > (f.zs ? 0.3 : 0.13)) f.zd = false; }   // gebremst oder abgebogen: neues Ziel
        f.t = q; if (!f.zd && (q > 0.42 || f.n % 5 === 0)) { this._ziel(o, f, i, s, rest); f.zd = q > 0.42; } f.n++;
        if (!f.zd) { const w = o.hinkt[i], v = (o.rev ? G.vorn - G.D : G.vorn) * w; f.rx = o.dx * v + cos(o.huefte) * s * o.breit; f.rz = o.dz * v - sin(o.huefte) * s * o.breit; } else { f.rx = f.zx - o.x - o.vx * rest; f.rz = f.zz - o.z - o.vz * rest; }
        const za = o.huefte - s * 0.1, pe = standNeigung(o.rev ? 1 : 0, G, o.duck, o.rev) * (1 - 0.45 * o.quer), r = abrollen(pe, this.zehen), c = cos(f.zk), n = sin(f.zk), vor = r[0] * c - r[1] * n, ye = f.zg + r[1] * c + r[0] * n, ex = f.rx - sin(za) * vor, ez = f.rz - cos(za) * vor;
        const u = bahn(G, 'u', 0, 1, 1, t), k = o.rev ? 1 - u : u, dg = f.zg - f.sg, a0 = f.sy - f.sg - KNOECHEL, a1 = ye - f.zg - KNOECHEL; f.wX = o.x + f.sx + (ex - f.sx) * k; f.wZ = o.z + f.sz + (ez - f.sz) * k;
        // Bodenlinie: nach dem Weg über Grund vom alten zum neuen Platz; an Stufen steigt sie früh und fällt spät, dazu etwas mehr Höhe über die Kante
        const gx = f.zx - f.hx, gz = f.zz - f.hz, gl = gx * gx + gz * gz, w = gl > 0.02 ? klemm(((f.wX - f.hx) * gx + (f.wZ - f.hz) * gz) / gl, 0, 1) : q, st = (f.zs || f.ss) && abs(dg) > 0.05 ? 1 : 0, sw = sin(PI * w), gr = f.sg + dg * klemm(w + st * (dg > 0 ? 0.24 : -0.2) * sw, 0, 1);
        const y = bahn(G, 'y', o.rev ? a1 : a0, o.rev ? a0 : a1, o.heben * (1 - 0.25 * o.duck), t) + st * (dg > 0 ? 0.09 : 0.05) * sin(PI * q); f.p = bahn(G, 'p', o.rev ? pe : f.sp, o.rev ? f.sp : pe, (1 - 0.45 * o.quer) * (1 - 0.25 * o.duck) * o.heben, t);
        f.wY = gr + KNOECHEL + max(min(a0, a1, 0), y); const b = weich(0, 0.8, q); f.a = f.sa + dreh(f.sa, za) * b; f.nk = misch(f.sk, f.zk, b); f.nq = misch(f.sq, f.zq, b); f.zehe = min(this.zehen, max(0, -f.p)) * (1 - weich(0.02, 0.3, t));
        const H = f.zg + r[1] + sqrt(max(0.05, LANG * LANG - ((o.rev ? G.D - G.vorn - 0.06 : G.vorn - 0.02) * o.hinkt[i]) ** 2)); f.reicht = f.zd ? H - this.vS * rest + 0.7 * max(0, rest - 0.085) : 99;   // bis zum Aufsetzen muss das Becken so weit unten sein (0,085 s: so lange braucht becken())
      }
    }
    return g;
  }
  /** Landepunkt des schwingenden Fußes: dort, wo die Hüfte beim Aufsetzen sein wird, eine halbe Schrittlänge voraus */
  _ziel(o, f, i, s, rest) {
    const G = o.G, v = (o.rev ? G.vorn - G.D : G.vorn) * o.hinkt[i], c = cos(o.huefte), n = sin(o.huefte), nb = this.F[1 - i].stand ? this.F[1 - i] : null, y = this.yS + this.vS * rest; let x = o.x + o.vx * rest + o.dx * v + c * s * o.breit, z = o.z + o.vz * rest + o.dz * v - n * s * o.breit;
    if (nb && !this.nS && o.sp > 0.3 && o.sp < 2.4) for (let k = 0; k < 4 && abs(o.boden(x, z, y + 0.56) - nb.g) > 0.3; k++) { x -= o.vx / o.sp * 0.09; z -= o.vz / o.sp * 0.09; }   // erster Schritt auf eine Treppe oder steile Kante: kürzer treten statt zwei Stufen auf einmal
    this._boden(o, f, x, z, o.huefte - s * 0.1, y, nb); if (f.zs) this.nF = 0; else if (this.nS && (++this.nF > 9 || abs(this.hang) < 0.15)) this.nS = 0;   // Treppe zu Ende
  }
  /** Lage eines stehenden Fußes aus Fußpunkt, Abrollen und Hangneigung */
  _stand(f) { const r = abrollen(f.p, this.zehen), c = cos(f.nk), n = sin(f.nk), vor = r[0] * c - r[1] * n; f.wX = f.x - sin(f.a) * vor; f.wZ = f.z - cos(f.a) * vor; f.wY = f.g + r[1] * c + r[0] * n; f.zehe = min(this.zehen, max(0, -f.p)); f.reicht = 99; }
  /** Knöchel, wenn die Ferse zusätzlich um den Winkel m angehoben wird (tiefe Hocke: das Fußgelenk gibt nicht mehr nach) */
  ferseHoch(f, m) { const r = abrollen(f.p - m, this.zehen), c = cos(f.nk), n = sin(f.nk), vor = r[0] * c - r[1] * n; _v.x = f.x - sin(f.a) * vor + f.ox; _v.z = f.z - cos(f.a) * vor + f.oz; _v.y = f.g + r[1] * c + r[0] * n + f.oy; return _v; }
  /** Stehen: beide Füße bleiben fest; weicht einer zu weit ab (Drehung, Anhalten), setzt er mit einem eigenen kleinen Schritt um */
  _stehen(o) {
    const F = this.F, c = cos(o.yaw), s = sin(o.yaw), k = o.duck > 0.5, dt = o.dt, soll = (i) => { const P = PLATZ[i], x = k ? P.kx : P.x, z = k ? P.kz : P.z; return [o.x + c * x + s * z, o.z - s * x + c * z, o.yaw + P.a, k ? P.p : 0]; }; this.ruhT += dt;
    if (F[0].stand && F[1].stand) { let b = this.ruhT > 0.7 ? 0.09 : 0.15, w = -1; for (let i = 0; i < 2; i++) { const [x, z, a] = soll(i), e = hypot(x - F[i].x, z - F[i].z) + abs(dreh(F[i].a, a)) * 0.16; if (e > b) { b = e; w = i; } } if (w >= 0) { this._abheben(o, F[w], true, 0.3 + min(0.12, b * 0.25)); this.ruhT = 0; } }
    for (let i = 0; i < 2; i++) {
      const f = F[i], [x, z, a, p] = soll(i);
      if (f.stand) { f.p = zu(f.p, p, 11, dt); if (hypot(f.x - o.x, f.z - o.z) > 0.8) { const q = 0.8 / hypot(f.x - o.x, f.z - o.z); f.x = o.x + (f.x - o.x) * q; f.z = o.z + (f.z - o.z) * q; } this._stand(f); continue; }
      f.t = min(1, f.t + dt / f.dauer); const t = f.t, e = t * t * (3 - 2 * t); if (t < 0.7 && f.n++ % 4 === 0) this._boden(o, f, x, z, a, o.y); const r = abrollen(p, this.zehen), n = sin(f.zk), q = cos(f.zk), vor = r[0] * q - r[1] * n, ex = f.zx - sin(a) * vor, ez = f.zz - cos(a) * vor, ye = f.zg + r[1] * q + r[0] * n, d = hypot(ex - f.hx, ez - f.hz), l = sin(PI * t);
      f.wX = f.hx + (ex - f.hx) * e; f.wZ = f.hz + (ez - f.hz) * e; f.wY = f.sy + (ye - f.sy) * e + l * (0.03 + min(0.07, d * 0.2)) + max(0, f.zg - f.sg) * l * 0.3; f.p = misch(f.sp, p, e) - l * 0.3 * (1 - t); f.a = f.sa + dreh(f.sa, a) * e; f.nk = misch(f.sk, f.zk, e); f.nq = misch(f.sq, f.zq, e); f.zehe = min(this.zehen, max(0, -f.p)) * abs(1 - 2 * t); f.reicht = 99;
      if (t >= 1) { f.stand = true; f.frei = false; f.x = f.zx; f.z = f.zz; f.g = f.zg; f.nk = f.zk; f.nq = f.zq; f.a = a; this._stand(f); if (o.auf) o.auf(i, null); }
    }
  }
  /** In der Luft: Das Abstoßbein streckt sich, im Flug sind die Beine nur leicht angezogen, vor dem Aufkommen strecken sie sich dem Boden entgegen. Im Laufen geht ein Bein voran (es landet zuerst), aus dem Stand landen beide zusammen */
  _springen(o) {
    const F = this.F, dt = o.dt, sp = o.sp;
    if (!this.luft) {
      this.luft = true; this.tL = 0; const a = (i) => (F[i].X - o.x) * o.vx + (F[i].Z - o.z) * o.vz; this.voran = F[0].stand === F[1].stand ? (a(0) > a(1) ? 0 : 1) : F[0].stand ? 1 : 0;
      for (const f of F) { f.fest = f.stand; f.stand = false; f.sx = f.X - (f.fest ? 0 : o.x); f.sz = f.Z - (f.fest ? 0 : o.z); f.sy = f.Y - (f.fest ? 0 : o.y); f.sp = f.p; }   // der Fuß am Boden bleibt dort, bis das Bein gestreckt ist
    }
    this.tL += dt; const h = max(0, o.y - o.boden(o.x, o.z, o.y + 0.1)), tl = (o.vy + sqrt(max(0, o.vy * o.vy + 19.62 * h))) / 9.81, ganz = this.tL + max(0, tl), u = klemm(this.tL / (ganz + 1e-4), 0, 1), k = klemm(ganz / 0.55, 0.2, 1), w = weich(0.7, 3, sp), c = cos(o.yaw), s = sin(o.yaw);
    const rx = sp > 0.3 ? o.vx / sp : -s, rz = sp > 0.3 ? o.vz / sp : -c, r = -(rx * s + rz * c), m = (r > 0 ? misch(0.5, 1, r) : 0.5) * misch(0.5, 1, k), e = weich(0, 0.17, this.tL);
    for (let i = 0; i < 2; i++) {
      const f = this.F[i], q = i ? 1 : -1, v = i === this.voran, B = v ? FLUG.V : FLUG.H, K = (n) => misch(kurve(FLUG.S[n], FLUG.S[n][0], FLUG.S[n][6], 1, u), kurve(B[n], B[n][0], B[n][6], 1, u), w), weg = K('v') * m + (1 - w) * (v ? 0.07 : -0.09), y = KNOECHEL + (K('y') - KNOECHEL) * k, X0 = f.sx + (f.fest ? 0 : o.x), Z0 = f.sz + (f.fest ? 0 : o.z), Y0 = f.sy + (f.fest ? 0 : o.y);
      const X = misch(X0, o.x + c * q * 0.1 + rx * weg, e), Z = misch(Z0, o.z - s * q * 0.1 + rz * weg, e), Y = misch(Y0, o.y + y, e); if (dt > 0) { f.vX = (X - f.X) / dt; f.vY = (Y - f.Y) / dt; f.vZ = (Z - f.Z) / dt; } f.X = f.wX = X; f.Y = f.wY = Y; f.Z = f.wZ = Z;
      f.p = misch(f.sp, K('p'), e); f.neig = f.p; f.a += dreh(f.a, o.yaw - q * 0.12) * (1 - exp(-10 * dt)); f.nk = f.nq = 0; f.zehe = zu(f.zehe, 0, 12, dt); f.reicht = 99; f.ox = f.oy = f.oz = 0;
    }
  }
  /** Aufkommen. Im Laufen steht das vordere Bein, das hintere schwingt gleich weiter; aus dem Stand stehen beide */
  _landen(o, g) {
    const F = this.F, setz = (f) => { f.stand = true; f.frei = false; f.ab = -1; f.weit = false; this._boden(o, f, f.X, f.Z, f.a, o.y); f.x = f.zx; f.z = f.zz; f.g = f.zg; f.nk = f.zk; f.nq = f.zq; }; this.luft = false; this.yS = o.y; this.vS = 0; this.nS = 0;
    if (!o.geht) { this.geht = false; this.ruhT = 0.3; F.forEach((f, i) => { setz(f); if (o.auf) o.auf(i, null); }); return g; }
    const G = o.G, i = this.voran, f = F[i], h = F[1 - i]; this.geht = true; this.rev = o.rev; setz(f); if (o.auf) o.auf(i, G);
    const a = (f.x - o.x) * o.dx + (f.z - o.z) * o.dz, ph = klemm((G.vorn - a) / G.D, 0.02, 0.9) * G.duty; h.g = f.g; this._abheben(o, h, false); h.ab = (ph + 0.5) % 1; return (ph - i * 0.5 + 1) % 1;
  }
  /** Sprünge der Vorgabe (Richtungswechsel, abgebrochener Schritt) weich ausgleichen: der Abstand zur erwarteten Lage klingt in gut einer Zehntelsekunde ab */
  _ergebnis(o, i) {
    const f = this.F[i], dt = o.dt; if (dt > 0) {
      const ax = f.X + f.vX * dt - f.wX, ay = f.Y + f.vY * dt - f.wY, az = f.Z + f.vZ * dt - f.wZ, d = hypot(ax - f.ox, ay - f.oy, az - f.oz), gr = 0.028 + 95 * dt * dt * (1 + o.G.spr);   // ox: alter Ausgleich
      const k = exp(-dt * 15); f.ox *= k; f.oy *= k; f.oz *= k; if (d > gr) { const q = 1 - gr / d; f.ox += (ax - f.ox) * q; f.oy += (ay - f.oy) * q; f.oz += (az - f.oz) * q; }
      const X = f.wX + f.ox, Y = f.wY + f.oy, Z = f.wZ + f.oz; f.vX = (X - f.X) / dt; f.vY = (Y - f.Y) / dt; f.vZ = (Z - f.Z) / dt; f.X = X; f.Y = Y; f.Z = Z;
    } else { f.X = f.wX; f.Y = f.wY; f.Z = f.wZ; }
    f.neig = f.p + f.nk;
  }
}

// ---------------------------------------------------------------- Bein aus Hüfte und Knöchel
const _h = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _f = new THREE.Quaternion(), _e = new THREE.Euler();
/** Ein Bein stellen. L = { thigh, knee, foot, s }, H = Hüfte (Gruppe) mit Umkehrdrehung hq; Ziel (x, y, z) = Knöchel im Wurzelsystem; neig, richt, roll = Lage des Fußes dort; knie = Richtung, in die das Knie zeigt (Gierwinkel im Wurzelsystem).
 *  pol: Richtung, in die das Knie zeigt, als Vektor (liegend: nach unten oder zur Seite) statt knie. Gibt zurück, um wie viel der Fuß die Ferse weiter heben müsste, damit das Fußgelenk nicht überdehnt wird */
export function beinStellen(L, H, hq, x, y, z, neig, richt, roll, knie, pol = null) {
  _h.set(L.s * 0.1, -0.02, 0).applyQuaternion(H.quaternion).add(H.position); _d.set(x, y, z).sub(_h); let R = _d.length() || 1; if (R > LANG && abs(_d.y) < LANG * 0.95) { const q = sqrt((LANG * LANG - _d.y * _d.y) / max(1e-6, _d.x * _d.x + _d.z * _d.z)); _d.x *= q; _d.z *= q; R = LANG; }   // zu weit weg: am Boden heran, nicht in die Luft
  _d.divideScalar(R);
  const w = 0.012; if (R > LANG - w) R = LANG - w * exp(-(R - LANG + w) / w); R = max(R, 0.2);   // kurz vor dem Durchstrecken weich abbremsen
  const cA = klemm((OBEN * OBEN + R * R - UNTEN * UNTEN) / (2 * OBEN * R), -1, 1), sA = sqrt(1 - cA * cA), kn = PI - Math.acos(klemm((OBEN * OBEN + UNTEN * UNTEN - R * R) / (2 * OBEN * UNTEN), -1, 1));
  if (pol) _p.copy(pol); else _p.set(-sin(knie), 0.12, -cos(knie)); _p.addScaledVector(_d, -_p.dot(_d)).normalize(); _y.copy(_d).multiplyScalar(-cA).addScaledVector(_p, -sA); _x.crossVectors(_d, _p).normalize(); _z.crossVectors(_x, _y);
  L.thigh.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)).premultiply(hq); L.knee.rotation.set(-kn, 0, 0);
  // Fuß: gewünschte Lage im Wurzelsystem, umgerechnet auf den Unterschenkel und auf das begrenzt, was ein Fußgelenk kann
  _q.copy(H.quaternion).multiply(L.thigh.quaternion).multiply(L.knee.quaternion).invert(); _f.setFromEuler(_e.set(neig, richt, roll, 'YXZ')); _e.setFromQuaternion(_q.multiply(_f), 'XYZ');
  L.foot.rotation.set(klemm(_e.x, -1.05, 0.62), klemm(_e.y, -0.55, 0.55), klemm(_e.z, -0.42, 0.42)); return max(0, _e.x - 0.6);
}
