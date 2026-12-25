// Griffstellen aller Waffen: gemessen am fertigen Modell (tools/griffmass.js, mm im Koordinatensystem der Waffe: y oben, −z Mündung), daraus die Lage beider Hände.
// Reines Rechnen ohne Three.js (auch tools/formen/figur/hand.mjs nutzt es).
const { cos, sin, hypot, max, min } = Math;
const nor = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); }, kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** g: Griff in zwei Höhen [y, vorn, hinten, y, vorn, hinten], b halbe Breite, h Höhe der Handmitte, t Abzug [y, z]; v: Vorderschaft [unten, oben, halbe Breite, z] */
export const MASS = {
  rifle: { g: [-19, 40, 92, -49, 52, 110], b: 14.8, h: -4, t: [23, -12.4], v: [50, 106, 27, -232] },
  smg: { g: [-23, 18, 78, -68, 44, 96], b: 15.2, h: -28, t: [-4, -17.3], v: [44.6, 100, 19.6, -215] },
  lmg: { g: [-80, 38, 90, -125, 44, 104], b: 16.1, h: -64, t: [-39.5, 6.5], v: [-6.5, 62, 42, -300] },
  dmr: { g: [-31, 48, 108, -61, 64, 126], b: 15.8, h: -18, t: [9.8, -5.2], v: [37.2, 112, 28.8, -240] },
  sniper: { g: [-46, 68, 124, -91, 78, 138], b: 17.6, h: -32, phi: 0.08, t: [3.5, 35.3], v: [25.2, 88, 25.4, -285] },
  shotgun: { g: [-31, 34, 88, -76, 50, 108], b: 16.1, h: -19, phi: 0.1, t: [8.8, -21.2], v: [15.4, 62, 22.3, -374] },
  pistol: { g: [-21, -30, 20, -51, -24, 30], b: 15.7, h: -8, t: [12.6, -57.7] },
  revolver: { g: [-29, 24, 70, -59, 28, 78], b: 15.4, h: -20, t: [-7.3, -22.9] },
  ak: { g: [1, 45, 83, -44, 61, 97], b: 14.8, h: 9, phi: 0.12, t: [31, -4], v: [46, 100, 23.6, -235] },
  bullpup: { g: [-28, -32, 24, -58, -20, 34], b: 16.2, h: -16, phi: 0.1, t: [15.8, -73.3], sg: [-45, -234, 16] },
  battle: { g: [-17, 22, 76, -47, 36, 94], b: 15.4, h: -10, phi: 0.12, t: [2.5, -28], v: [57.3, 105, 21, -325] },
  amr: { g: [-30, 32, 86, -75, 60, 108], b: 17.8, h: -43, phi: 0.12, t: [-23.5, -13.7], v: [46, 112, 24.6, -360] },
  modular: { g: [-17, 20, 74, -47, 34, 90], b: 16, h: -9, phi: 0.14, t: [13.1, -32.8], v: [43, 104, 21, -344] },
  heavypistol: { g: [-24, -24.5, 43.5, -54, -20.5, 53.5], b: 16, h: -10, t: [20.7, -45.6] },
  autopistol: { g: [-21, -24, 26, -51, -14, 36], b: 15.1, h: -8, t: [17.9, -53.9] },
  polymer: { g: [-23, 27, 83, -53, 41, 97], b: 15.4, h: -12, phi: 0.12, t: [19, -14.5], v: [42, 107, 24.3, -275] },
  pdw: { g: [10, -46, -4, -30, -22, 34], b: 17, h: -4, phi: 0.12, t: [20, -62], sg: [-12, -119, 17] },
  rpg: { g: [-18, 4, 48, -63, 4, 48], b: 18, h: -14, t: [36, -14], sg: [-14, 167, 17] },
  quad: { g: [0, -5, 41, -60, -6, 41], b: 15.6, h: -6, t: [31, -25], sg: [-31, -157, 13] },
  minigun: { g: [-8, 37, 82, -78, 41, 84], b: 16, h: -28, t: [-8, 22], sg: [133, -293, 14.5], trag: [[0, 0.8, 0.6], [1, 0, 0]] },
  leise: { g: [3, 30, 78, -48, 40, 86], b: 14.6, h: -28, phi: 0.12, t: [14, 2], v: [14, 70, 24.4, -150] },
  autoflinte: { g: [2, 24, 72, -72, 42, 96], b: 17, h: -36, phi: 0.12, t: [8, -5], v: [46, 118, 29.4, -270] },
  law: { g: [-22, 8, 40, -67, 8, 42], b: 12.7, h: -28, t: [5.6, -1.7], v: [38, 130, 46, -86] },
};
const KURZ = new Set(['pistol', 'revolver', 'heavypistol', 'autopistol']), kurz = (form, model) => KURZ.has(model) || KURZ.has(form);
const mass = (form, model) => MASS[form] || MASS[model] || MASS.rifle;
/** Einstellbare Werte der Stützhand (rad / Anteile), mit tools/griffstudio.js und spielbild.js eingestellt */
/** w = Winkel der Hand zur Querrichtung (0 = quer unter der Waffe, π/2 = längs), hoch = Hand steigt nach vorn an, roll = Handfläche von unten (0) zur linken Seite (π/2) gedreht.
 *  Vorbild sind die Ruhehaltungen aktueller Shooter: Hand greift von links unten um den Handschutz, Handrücken und Unterarm bilden eine Linie, Daumen liegt oben an der linken Kante, Finger verschwinden unter der Waffe. */
export const STUETZ = { w: 0.73, hoch: 0.43, roll: 0.88, daumen: 0, daumenHoch: 0.7, curl: 1, vor: 0.027, finger: 9 };
/** Achsen der Waffe (links, vorn, oben) im Handrahmen der linken Hand (ungespiegelt) – für den Daumen an der Wand */
const achsen = (x, y) => { const z = kreuz(x, y); return [[-1, 0, 0], [0, 0, -1], [0, 1, 0]].map((v) => [dot(v, x), dot(v, y), -dot(v, z)]); };
/** Richtung der drei Daumenglieder an der Wand: [hoch, vor] */
const DAUMEN_LANG = [[0.62, 0.78], [0.3, 0.95], [0.02, 1]], DAUMEN_KURZ = [[0.5, 0.87], [0.14, 1], [0.02, 1]];
const V3 = (a) => a.map((v) => v / 1000);

/** Schießhand am Griffstück: o Mitte, x zur Handfläche, y Griffachse (Zeigefinger oben), r/opt für griff() */
export function schiesshand(form, model) {
  const M = mass(form, model), [y1, a1, b1, y2, a2, b2] = M.g, c1 = (a1 + b1) / 2, c2 = (a2 + b2) / 2, y = nor([0, y1 - y2, c1 - c2]), t = (M.h - y1) / (y2 - y1), o = [0, M.h, c1 + (c2 - c1) * t], pist = kurz(form, model);
  const tief = ((b1 + b2) - (a1 + a2)) / 4 * y[1] - M.b, x = [1, 0, 0], z = kreuz(x, y), d = [0, M.t[0] - o[1], M.t[1] - o[2]];
  return { o: V3(o), x, y, r: M.b / 1000, tief: tief / 1000, abzug: V3([0, dot(d, y), dot(d, z) - 9]), drop: pist ? 0.24 : 0.26, thumb: 0, thumbUp: pist ? 0.5 : 0.16, phi: M.phi ?? 0.28 };
}
/** Stützhand: Kurzwaffe um die Schießhand, Senkrechtgriff oder unter dem Handschutz. fore = Griffstelle der Waffe (m), griffig = Senkrechtgriff */
export function stuetzhand(form, model, fore, griffig) {
  const M = mass(form, model), S = STUETZ;
  if (kurz(form, model)) {   // Beidhandgriff: linker Handballen füllt die freie linke Griffseite, Finger liegen vorn über denen der rechten Hand, Daumen zeigt nach vorn. Neigung unabhängig vom Griffwinkel, sonst hebt ein schräger Griff den Unterarm ins Bild
    const R = schiesshand(form, model), k = max(0, 0.46 - Math.atan2(-R.y[2], R.y[1])), y = nor([0, R.y[1] * cos(k) + R.y[2] * sin(k), R.y[2] * cos(k) - R.y[1] * sin(k)]);
    const x = nor([-1, 0, 0.1]), yy = kreuz(kreuz(x, y), x);
    return { o: [R.o[0] + 0.002, R.o[1] - 0.006, R.o[2] - 0.006], x, y: yy, r: R.r + 0.0165, tief: R.tief + 0.002, phi: 0.3, drop: 0.35, thumb: 0.1, thumbUp: 0.42, curl: 1, wand: R.r + 0.0015, wandR: achsen(x, yy), wandS: DAUMEN_KURZ };
  }
  if (griffig) { const r = (M.sg?.[2] ?? 16) / 1000; return { o: [0, M.sg && Math.abs(fore[2] * 1000 - M.sg[1]) < 30 ? M.sg[0] / 1000 : fore[1] - 0.004, fore[2] - 0.002], x: nor(M.trag?.[0] || [-1, 0, 0.12]), y: nor(M.trag?.[1] || [0, 1, -0.05]), r, tief: 0, drop: 0.12, thumb: 0, thumbUp: 0.3 }; }
  const v = M.v || [fore[1] * 1000, fore[1] * 1000 + 50, 24, fore[2] * 1000], breit = v[2] / 1000, hb = (v[1] - v[0]) / 2000, w = S.w - 0.11 * min(1, max(0, (27 - v[2]) / 5)), a = S.roll, c = cos(w), F = nor([c * cos(a), -c * sin(a) + S.hoch, -sin(w)]);   // Fingerrichtung: unter der Waffe hindurch und schräg nach vorn; schmale Handschütze umfasst die Hand weiter
  let x = [-sin(a), -cos(a), 0]; const k = dot(x, F); x = nor([x[0] - F[0] * k, x[1] - F[1] * k, x[2] - F[2] * k]); const y = kreuz(F, x), A = achsen(x, y), r = min(breit, hb);
  return { wand: breit, wandR: A, wandS: DAUMEN_LANG, kasten: { l: A[0], u: A[2], b: breit, h: hb, r: r * 0.62 }, o: [0, v[0] / 1000 + hb, fore[2]], x, y, r, tief: 0, phi: 0, drop: 0, thumb: S.daumen, thumbUp: S.daumenHoch, curl: S.curl, vor: S.vor, hoch: S.finger, free: [0.6, -0.8, 0] };
}

const fest = ({ r, tief, phi, drop, thumb, thumbUp, curl, vor, abzug, schub, hoch, wand, wandR, wandS, kasten }) => [r, { tief, phi, drop, thumb, thumbUp, curl, vor, abzug, schub, hoch, wand, wandR, wandS, kasten }];
/** Feste Haltungen der Soldatenhände (Form „figur/hand“) */
export const FEST = {
  griff: fest(schiesshand('rifle', 'rifle')), kurz: fest(schiesshand('pistol', 'pistol')), unter: fest(stuetzhand('rifle', 'rifle', [0, 0.05, -0.227])), senkrecht: fest(stuetzhand('', '', [0, 0, 0], true)), um: fest(stuetzhand('pistol', 'pistol')),
  faust: [0.0128, { thumb: 0, thumbUp: 0.02, dq: 0.015 }], locker: [0.03, { curl: 0.62, thumb: 0.35, thumbUp: 0.4 }],
};
