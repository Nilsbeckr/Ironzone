// Handhaltung: Knochenlage einer Hand, die einen gedachten Zylinder (Griff, Handschutz, Magazin) umgreift. Reines Rechnen ohne Three.js –
// dieselben Formeln nutzen die Ego-Hand (hands.js) und das Modellierwerkzeug (tools/formen/figur/hand.mjs).
// Koordinaten der rechten Hand (m): Zylinderachse = y (Zeigefinger oben), Handfläche auf der +x-Seite, Handgelenk hinten (+z), Finger laufen vorn (−z) herum nach links (−x).
// Die Mittelhand ist starr und liegt an der Zylinderwand an; die Finger schließen sich Glied für Glied, bis sie den Zylinder berühren (Gelenkgrenzen wie beim Menschen).
const { sin, cos, sqrt, min, max, hypot, abs } = Math;
/** Fingerglieder: L = Längen, q = halbe Dicke samt Handschuh, y = Lage auf der Zylinderachse, a = Fingerwurzel vor/hinter der Reihe, n = Wölbung der Mittelhand */
export const FINGER = [
  { L: [0.045, 0.026, 0.024], q: 0.0100, y: 0.0295, a: 0.000, n: 0.0005 },
  { L: [0.049, 0.030, 0.025], q: 0.0103, y: 0.0098, a: 0.0035, n: 0.0025 },
  { L: [0.046, 0.028, 0.024], q: 0.0098, y: -0.0100, a: -0.0015, n: 0.0015 },
  { L: [0.036, 0.021, 0.022], q: 0.0088, y: -0.0283, a: -0.0105, n: -0.002 },
];
export const DAUMEN = { L: [0.044, 0.034, 0.028], q: [0.0145, 0.0122, 0.0112] };
export const PALM = { t: 0.0145, vor: 0.020, lang: 0.093, phi: 0.25 };   // halbe Dicke, Berührpunkt bis Fingerwurzeln, Handgelenk bis Fingerwurzeln, Lage des Berührpunkts (rad hinter +x)
const AUFLAGE = [[-0.004, 0.02, 0], [-0.004, -0.02, 0], [-0.03, 0.012, 0], [-0.03, -0.02, 0], [-0.055, 0, -0.002]];   // Punkte der Mittelhand (vor/hinter den Fingerwurzeln, längs, Zugabe), die auf dem Kasten aufliegen können
const LIM = [1.3, 1.7, 1.0];   // größte Beugung Grund-, Mittel-, Endgelenk (rad)
const V = () => [0, 0, 0], zeile = (n) => Array.from({ length: n }, V), set = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; };
/** Leere Haltung: F[i][0..3] Fingergelenke, T[0..3] Daumen, K Mitte der Fingerwurzeln, W Handgelenk, S Ende der Stulpe, D = Richtung, in die der Daumennagel zeigt, fwd/nor/up = Achsen der starren Mittelhand (nor zeigt zum Zylinder) */
export const neu = () => ({ F: FINGER.map(() => zeile(4)), T: zeile(4), K: V(), W: V(), S: V(), D: V(), fwd: V(), nor: V(), up: V() });

/** Zwei-Glieder-Kette von A zum Ziel B, Knick zur Seite p; schreibt das Gelenk nach out */
function knick(A, B, a, b, p, out) {
  let x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], L = hypot(x, y, z) || 1e-6; x /= L; y /= L; z /= L; L = min(L, (a + b) * 0.999);
  const c = max(-1, min(1, (a * a + L * L - b * b) / (2 * a * L))), s = sqrt(1 - c * c), d = p[0] * x + p[1] * y + p[2] * z; let u = p[0] - d * x, v = p[1] - d * y, w = p[2] - d * z; const l = hypot(u, v, w) || 1;
  return set(out, A[0] + a * (c * x + s * u / l), A[1] + a * (c * y + s * v / l), A[2] + a * (c * z + s * w / l));
}

/**
 * r = Radius des Zylinders (m); o:
 *  curl 0…1 Schluss aller Finger, index Schluss des Zeigefingers (1 = wie die anderen), drop = Handgelenk tiefer als die Fingerwurzeln (rad, Neigung der Hand um die Handflächennormale),
 *  abzug [x, y, z] = Punkt am Abzug, auf den sich die Fingerkuppe des Zeigefingers legt, thumb 0 = Daumen liegt an, 1 = abgespreizt, thumbUp = Anteil, mit dem der Daumen längs der Achse nach oben zeigt,
 *  tief = Griff ist so viel tiefer als breit (halbe Maße, m; Querschnitt mit runden Enden), vor = Fingerwurzeln vor der Griffmitte,
 *  spreiz = Finger gespreizt (Anteil), wand/wandR/wandS = Daumen liegt an einer Wand (Abstand, Achsen, Richtungen der Glieder; siehe griffe.js),
 *  schub = Schräglage des Griffs in der Hand (tan des Winkels),
 *  hoch = größte Beugung bis zur Fingerkuppe (rad; Stützhand: Finger liegen an der Seite hoch, greifen nie über die Waffe),
 *  phi = Berührpunkt der Handfläche (rad hinter +x), dq = zusätzliche Dicke unter dem Daumen (er liegt auf den Fingern)
 */
export function griff(out, r, o = {}) {
  const phi = o.phi ?? PALM.phi, ca = o.curl ?? 1, dr = o.drop ?? 0, tf = o.tief ?? 0, ex = tf < 0 ? -tf : 0, ez = tf > 0 ? tf : 0, fr = r - ex, sb = o.schub ?? 0, hm = o.hoch ?? 9;   // Querschnitt: Kreis mit Radius fr, um ex/ez in die Länge gezogen
  const kw = (o.kastenW ?? 1) > 0 ? o.kasten : null, KG = kw ? o.kastenW ?? 1 : 0;   // kasten = { l, u, b, h, r }: Handschutz als Kasten mit runden Kanten (halbe Breite b, halbe Höhe h), l/u = seine Quer- und Hochachse im Handrahmen; seine Längsachse darf beliebig schräg durch die Hand laufen
  const dist = (x, z, y) => { const a = KG < 1 ? hypot(max(abs(x) - ex, 0), max(abs(z + y * sb) - ez, 0)) - fr : 0; if (!kw) return a; const p = abs(x * kw.l[0] + y * kw.l[1] + z * kw.l[2]) - kw.b + kw.r, q = abs(x * kw.u[0] + y * kw.u[1] + z * kw.u[2]) - kw.h + kw.r, d = hypot(max(p, 0), max(q, 0)) + min(max(p, q), 0) - kw.r; return a + (d - a) * KG; };   // schub: der Griff läuft schräg durch die Hand
  // größter Winkel, bis zu dem ein Glied (Anfang x/z, Länge L, halbe Dicke q) aus der Richtung h zum Griff hin schwenken kann, ohne einzudringen; s = +1 Finger, −1 Daumen
  const frei = (x, z, y, dy, h, L, q) => { const u = -sin(h), v = -cos(h); for (let i = 1; i < 5; i++) if (dist(x + u * L * i / 4, z + v * L * i / 4, y + dy * i / 4) < q) return false; return true; };
  const zu = (x, z, y, dy, h, L, q, m, s) => { let a = -0.35, b = m; if (frei(x, z, y, dy, h + s * b, L, q)) return b; for (let i = 0; i < 9; i++) { const c = (a + b) / 2; if (frei(x, z, y, dy, h + s * c, L, q)) a = c; else b = c; } return a; };
  let R0 = ex * cos(phi) + ez * sin(phi) + fr + PALM.t; if (kw) { const v = o.vor ?? PALM.vor; let a = 0.01, b = 0.13; for (let i = 0; i < 11; i++) { const c = (a + b) / 2; let d = 1; for (const s of AUFLAGE) d = min(d, dist(c * cos(phi) + sin(phi) * (v + s[0]), c * sin(phi) - cos(phi) * (v + s[0]), s[1]) - s[2]); if (d < PALM.t * 0.9) a = c; else b = c; } R0 += (b - R0) * KG; }   // Handfläche so weit heran, bis Ballen oder Fingerwurzeln aufliegen
  const cx = R0 * cos(phi), cz = R0 * sin(phi), fx = sin(phi), fz = -cos(phi), nx = -cos(phi), nz = -sin(phi), cd = cos(dr), sd = sin(dr);
  // starre Mittelhand: a = nach vorn, y = zum Zeigefinger, n = zum Zylinder hin; um drop um die Normale durch den Berührpunkt gedreht
  const pt = (O, a, y, n) => { const A = a * cd - y * sd, Y = a * sd + y * cd; return set(O, cx + fx * A + nx * n, Y, cz + fz * A + nz * n); };
  set(out.fwd, fx * cd, sd, fz * cd); set(out.up, -fx * sd, cd, -fz * sd); set(out.nor, nx, 0, nz);
  const v = o.vor ?? PALM.vor, w = v - PALM.lang; pt(out.K, v, 0, 0); pt(out.W, w, -0.004, 0.001); pt(out.S, w - 0.05, -0.004, 0.001);
  const h0 = -phi;
  for (let i = 0; i < 4; i++) {
    const f = FINGER[i], P = out.F[i], A = pt(P[0], v + f.a, f.y, -f.n);
    const ay = A[1], dy = (f.y * (1 + (o.spreiz ?? 0)) - 0.004 - ay), k = ca * (i ? 1 : o.index ?? 1); let x = A[0], z = A[2], h = h0, y = ay;
    for (let j = 0; j < 3; j++) {
      const q = dy * (j === 0 ? 0.5 : 0.25), L = sqrt(max(1e-8, f.L[j] ** 2 - q * q));
      h += min(zu(x, z, y, q, h, L, f.q * (j === 2 ? 0.92 : 1), LIM[j], 1) * k, max(0, h0 + hm + j * 0.09 - h)); x -= sin(h) * L; z -= cos(h) * L; y += q; set(P[j + 1], x, y, z);
    }
  }
  if (o.abzug && (o.abzugW ?? 1) > 0) {   // Zeigefinger am Abzug: Kuppe vor dem Züngel, letztes Glied quer davor, Mittelgelenk nach außen
    const P = out.F[0], f = FINGER[0], t = o.abzug, g = o.abzugW ?? 1, m = [t[0] + f.L[2] * 0.62, t[1] + 0.001, t[2] + 0.004], a = V(), b = m, D = hypot(m[0] - P[0][0], m[1] - P[0][1], m[2] - P[0][2]), M = f.L[0] + f.L[1]; if (D > M * 0.995) { const s = M * 0.995 / D; for (let i = 0; i < 3; i++) b[i] = P[0][i] + (m[i] - P[0][i]) * s; }
    knick(P[0], b, f.L[0], f.L[1], [1, 0.05, -0.25], a); let ex = t[0] - f.L[2] * 0.35 - b[0], ey = t[1] - b[1], ez = t[2] - b[2]; const l = hypot(ex, ey, ez) || 1, k = f.L[2] / l;
    for (let i = 0; i < 3; i++) { P[1][i] += (a[i] - P[1][i]) * g; P[2][i] += (b[i] - P[2][i]) * g; P[3][i] += (b[i] + [ex, ey, ez][i] * k - P[3][i]) * g; }
  }
  // Daumen: Sattelgelenk an der Mittelhand, legt sich gegenläufig zu den Fingern um den Zylinder und steigt dabei schräg nach oben (thumbUp)
  const T = out.T, up = o.thumbUp ?? 0.25, off = o.thumb ?? max(0, min(1, (r - 0.045) / 0.09)); pt(T[0], w + 0.024, 0.0185, 0.007); let x = T[0][0], y = T[0][1], z = T[0][2], h = h0;
  for (let j = 0; j < 3; j++) {
    const s = min(0.94, up * [0.75, 1, 1.05][j] + off * [0.25, 0.2, 0.1][j]), Lz = DAUMEN.L[j], L = Lz * sqrt(1 - s * s), q = DAUMEN.q[j] * 0.98 + (o.dq ?? 0) * (j ? 1 : 0.5);
    if (j === 0) { let a = 0.1, b = 1.2; for (let i = 0; i < 9; i++) { const c = (a + b) / 2; if (frei(x, z, y, Lz * s, h0 + c, L, q)) b = c; else a = c; } h = h0 + b + max(0, 0.8 - b) * off; }   // Mittelhandknochen: so weit abgespreizt, dass er am Griffrücken vorbeikommt
    else h -= max(-0.12, zu(x, z, y, Lz * s, h, L, q, j === 1 ? 0.75 : 1.1, -1)) * (1 - off * 0.75);
    x -= sin(h) * L; z -= cos(h) * L; y += Lz * s; set(T[j + 1], x, y, z);
  }
  { const mx = (T[1][0] + T[3][0]) / 2, mz = (T[1][2] + T[3][2]) / 2 + sb * (T[1][1] + T[3][1]) / 2, l = hypot(mx, mz) || 1; set(out.D, mx / l, 0, mz / l); }
  if (o.wand && (o.wandW ?? 1) > 0) {   // Daumen flach an der linken Wand des Handschutzes, nach vorn zeigend: jedes Glied endet genau auf der Wand
    const [l, f, u] = o.wandR, g = o.wandW ?? 1, S = o.wandS; let p = [...T[0]]; for (let i = 0; i < 3; i++) out.D[i] += (l[i] - out.D[i]) * g;
    for (let j = 0; j < 3; j++) {
      const L = DAUMEN.L[j], ziel = o.wand + DAUMEN.q[j] * (j ? 0.92 : 1.05), ab = p[0] * l[0] + p[1] * l[1] + p[2] * l[2] - ziel, b = max(-0.85, min(j ? 0.6 : 0.8, ab / L)), c = sqrt(1 - b * b), k = hypot(...S[j]);
      p = [0, 1, 2].map((i) => p[i] + L * (-b * l[i] + c * (S[j][0] * u[i] + S[j][1] * f[i]) / k)); for (let i = 0; i < 3; i++) T[j + 1][i] += (p[i] - T[j + 1][i]) * g;
    }
  }
  return out;
}
/** Grundhaltung, in der die bewegliche Hand gemodelt ist */
export const GRUND = [0.03, { curl: 0.7, thumb: 1, thumbUp: 0.3, spreiz: 0.45 }];
