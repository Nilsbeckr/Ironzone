// Arme und Beine: Uniformstoff mit Falten an den Gelenken, Taschen, Knie- und Ellbogenschützer, Stiefel mit Schnürung, Holster
import { U, SU, D, I, box, cone, poly, fil, curve, ext, exty, both, cylx, cyly, cylz, ss, mix, clamp, move, rotx, rotz, body, norm, loop } from '../sdf.mjs';
import { schlauch, falten, relief, wulst, auf, quer, und, naht, noise } from '../stoff.mjs';
import { becken, oberschenkel, unterschenkel, oberarm, unterarm } from './koerper.mjs';
const { abs, max, min, sqrt, atan2 } = Math;
// --- Hose
const hose = relief(becken, falten([[-60, 46, 7], [30, 40, 3]], { a: 2.5, f: 40, s: 5, k: 2.2, cz: 6 }), 10);
const koppel = U(auf(becken, 7, quer(64, 104), 3)), koppelzeug = (() => {
  const t = (x0, x1, y0, y1, z0, z1, r, kl) => relief(U(box(x0, x1, y0, y1, z0, z1, r), box(x0 - 2, x1 + 2, y1 - kl, y1 + 2, z0 - (z0 < 0 ? 4 : 0), z1 + (z0 < 0 ? 0 : 4), r * 0.7)), (x, y, z) => 1.8 * noise(x * 0.03, y * 0.03, z * 0.03), 4);
  return U(t(-176, -108, 28, 112, -168, -108, 9, 30), t(-60, 74, 22, 114, 116, 166, 12, 36), t(100, 142, 40, 118, -160, -114, 9, 26), t(148, 184, 40, 118, -128, -80, 9, 26)); })();
const schloss = U(box(-26, 26, 66, 102, -133, -118, 4), box(-15, 15, 72, 96, -137, -130, 2), ...[-90, -40, 56, 92].map((c) => box(c - 6, c + 6, 60, 108, -130, -112, 2)));
// --- Oberschenkel mit Beintasche (Außenseite = +x, linke Seite wird im Spiel gespiegelt)
const seite = (y0, y1, w) => und(quer(y0, y1), (x, y, z) => abs(z - 6) - w, (x) => -x);
const bein = relief(SU(7, oberschenkel, auf(oberschenkel, 20, seite(-350, -196, 66), 9), auf(oberschenkel, 25, seite(-226, -186, 69), 6)), (x, y, z) => { const t = x > 50 && y < -190 && y > -346 && abs(z - 6) < 62; return FO(x, y, z) * (t ? 0.45 : 1) + (x > 60 && y < -230 ? naht(abs(abs(z - 6) - 22), 3, 2) * ss(-226, -236, y) * ss(-352, -340, y) : 0); }, 10);
const FO = falten([[-30, 60, 6], [-420, 70, 7.5], [-180, 120, 2]], { a: 3.2, f: 42, s: 11, k: 1.6 });
// Holster: Pistole im Kunststoffholster auf der Beinplatte, zwei Beinriemen
const hol = U(auf(oberschenkel, 12, und(quer(-250, -96), (x, y, z) => abs(z) - 52, (x) => -x), 6), rotx(SU(4, box(100, 134, -216, -78, -24, 26, 8), box(103, 131, -232, -200, -20, 14, 7)), -0.06, -140, 0));
const holpist = rotx(U(box(106, 128, -92, -44, -20, 22, 3), body([[14, -92], [40, -88], [66, -34], [40, -24], [18, -50]], 12, 9, { c: 117, fil: 5 })), -0.06, -140, 0);
const holriemen = auf(oberschenkel, 3.5, U(quer(-132, -112), quer(-222, -202)), 1.5);
// --- Unterschenkel, über dem Stiefel gerafft
const wade = relief(unterschenkel, falten([[-262, 38, 8], [30, 54, 5], [-60, 50, 5]], { a: 3.2, f: 36, s: 23, k: 1.7, cz: 6 }), 11);
const kapsel = (x, y, z) => { const a = x / 64, b = (y + 14) / 78, c = (z + 34) / 66; const q = (abs(a) ** 2.6 + abs(b) ** 2.6 + abs(c) ** 2.6) ** (1 / 2.6); return (q - 1) * 62; };
const schuetzer = relief(D(3, (x, y, z) => max(kapsel(x, y, z), z + 46), box(-90, 90, -52, -47, -120, -92, 1), box(-90, 90, 18, 23, -120, -92, 1)), (x, y, z) => (z < -80 ? 1.6 * ss(30, 26, abs(x)) * ss(26, 22, abs(y + 14)) : 0), 4);
const knieriemen = auf(unterschenkel, 5, und(U(quer(-66, -44), quer(18, 40)), (x, y, z) => -40 - z), 2);
// --- Stiefel: Schaft (Unterschenkelgruppe) und Fuß (Fußgruppe)
const schaftK = schlauch([[-470, 40, 48, 2], [-436, 45, 53, 3], [-390, 45, 54, 5], [-330, 50, 60, 8], [-276, 57, 67, 9], [-258, 56, 66, 9]], { p: 2.15, r: 7 });
const schaft = relief(U(schaftK, auf(schaftK, 6, quer(-284, -262), 5), auf(schaftK, 4, und((x, y, z) => z + 14, (x) => abs(x) - 26), 3), auf(schaftK, 4, und((x, y, z) => 26 - z, (x) => abs(x) - 17), 3)), (x, y, z) => 1.1 * noise(x * 0.05, y * 0.03, z * 0.05) + (abs(y + 400) < 26 ? -1.6 * max(0, Math.cos((y + 400) * 0.42)) * ss(-6, -30, z) : 0), 4);
const schnur = (pts, r) => U(...pts.slice(1).map((p, i) => cone(pts[i], p, r)));
const oese = (x, y, z) => cylz(4, z - 5, z + 2, { cx: x, cy: y, r: 1.4 });
const zv = (y) => -58 - 0.06 * (y + 380) * -1;   // Vorderkante des Schafts
const vk = (y) => { let a = -120, b = 0; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (schaftK(0, y, m) > 0) a = m; else b = m; } return (a + b) / 2; };
const reihen = [-296, -318, -340, -362, -384, -406, -428];
const schnuerS = U(...reihen.slice(1).map((y, i) => U(schnur([[-20, reihen[i], vk(reihen[i]) - 2.5], [0, (y + reihen[i]) / 2, vk(y + 11) - 7.5], [20, y, vk(y) - 2.5]], 2.3), schnur([[20, reihen[i], vk(reihen[i]) - 2.5], [0, (y + reihen[i]) / 2, vk(y + 11) - 6.2], [-20, y, vk(y) - 2.5]], 2.3))), schnur([[0, -292, -70], [-16, -284, -74], [-26, -300, -72], [-4, -296, -72]], 2.2), schnur([[0, -292, -70], [16, -286, -74], [24, -304, -72], [4, -296, -72]], 2.2));
const oesenS = both(U(...reihen.map((y) => oese(21, y, vk(y) + 1))));
const umriss = loop([[0, 80], [30, 70], [37, 40], [35, -10], [42, -70], [51, -120], [49, -165], [32, -198], [0, -208], [-32, -198], [-49, -165], [-51, -120], [-42, -70], [-35, -10], [-37, 40], [-30, 70]], 5);
const sohle = D(2, U(exty(umriss, -60, -34, 5), I(3, exty(umriss.map(([x, z]) => [x * 1.02, z * 1.01]), -46, -30, 4), (x, y, z) => -200 - z)), box(-80, 80, -80, -52, -36, 6, 5), ...[-184, -164, -144, -124, -104, -84, -62, 22, 42, 60].map((z) => box(-80, 80, -64, -55.5, z - 3.5, z + 3.5, 1.5)));
const seitenprofil = [[78, -40], [82, -8], [72, 26], [66, 74], [-46, 74], [-58, 44], [-84, 24], [-118, 8], [-156, -4], [-188, -12], [-206, -30], [-206, -42]];
const pU = poly(umriss.map(([x, z]) => [x * 0.97, z * 0.985])), pS = poly(fil(seitenprofil, 14));
const ober = norm((x, y, z) => { const t = clamp((y + 40) / 110), s = mix(1, z > -60 ? 0.93 : 0.8, ss(0, 0.9, t)), a = pU(x / s, z) * 0.95, b = pS(z, y), k = 24; const u = a + k, v = b + k; return min(max(u, v), 0) + sqrt(max(u, 0) ** 2 + max(v, 0) ** 2) - k; }, 0.5);
const zehe = und((x, y, z) => z + 158, (x, y) => -y - 60), ferse = und((x, y, z) => 34 - z, (x, y) => y - 22 + 0);
const fuss = relief(U(ober, auf(ober, 3.2, zehe, 2.5), auf(ober, 3.2, ferse, 2.5), auf(ober, 3, und((x, y, z) => abs(z + 62) - 14, (x, y) => y - 6), 2.5), auf(ober, 3.5, und((x, y, z) => abs(x) - 27, (x, y, z) => z + 40, (x, y, z) => -z - 128), 3)), (x, y, z) => 1.0 * noise(x * 0.05, y * 0.05, z * 0.04) + (z < -118 && z > -156 ? -1.3 * max(0, Math.cos((z + 137) * 0.36)) * ss(-14, 0, y) : 0), 4);
const oy = (z) => { let a = -40, b = 90; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (ober(0, m, z) < 0) a = m; else b = m; } return (a + b) / 2; };
const fr = [-52, -70, -88, -106, -122];
const schnuerF = U(...fr.slice(1).map((z, i) => U(schnur([[-20, oy(fr[i]) + 1.5, fr[i]], [0, oy((z + fr[i]) / 2) + 7, (z + fr[i]) / 2], [20, oy(z) + 1.5, z]], 2.3), schnur([[20, oy(fr[i]) + 1.5, fr[i]], [0, oy((z + fr[i]) / 2) + 5.6, (z + fr[i]) / 2], [-20, oy(z) + 1.5, z]], 2.3))));
// --- Arme (rechts; links gespiegelt)
const aussen = (y0, y1, w) => und(quer(y0, y1), (x, y, z) => abs(z) - w, (x) => -x);
const FA = falten([[-270, 60, 6.5], [20, 44, 5], [-60, 50, 3]], { a: 3, f: 34, s: 31, k: 1.7 });
const aermel = relief(SU(5, oberarm, auf(oberarm, 9, aussen(-196, -84, 40), 5), auf(oberarm, 12, aussen(-106, -78, 42), 4)), (x, y, z) => FA(x, y, z) * (x > 46 && y < -80 && y > -196 ? 0.35 : 1), 9);
const klett = auf(oberarm, 11.5, aussen(-182, -120, 30), 1.6);
const binde = relief(auf(oberarm, 5, quer(-66, -22), 3), (x, y, z) => 1.2 * noise(atan2(z, x) * 3, y * 0.08, 1), 3);
const unter = relief(U(unterarm, auf(unterarm, 4, quer(-262, -224), 3)), (x, y, z) => FU(x, y, z) * ss(-262, -214, y), 9);
const FU = falten([[0, 56, 6.5], [-190, 46, 5], [-90, 60, 3]], { a: 2.6, f: 30, s: 47, k: 1.8 });
// Unterarm der Ego-Ansicht: gleicher Schnitt, schwerer Stoff mit runden Wülsten, Bündchen mit doppelter Kappnaht, Saum und Schlitzkante
const FE = wulst([[-206, 26, 2.6], [-150, 40, 1.6], [-20, 60, 3.2]], { a: 1.1, f: 25, s: 12 }), bund = und(quer(-263, -226));
const unterE = (() => { const arm = relief(unterarm, (x, y, z) => FE(x, y, z) * ss(-226, -192, y), 7), b = auf(unterarm, 2.4, bund, 2.1); return relief(SU(4, arm, b), (x, y, z) => 0.6 * noise(x * 0.07, y * 0.09, z * 0.07) * ss(-222, -232, y), 2.4); })();   // Nähte und Gewebe: handstoff.js
const lascheE = relief(auf(unterarm, 5.4, und(quer(-254, -236), (x, y, z) => abs(z + 2) - 25, (x) => 10 - x), 1.6), (x, y, z) => -0.6 * (ss(1, 0.3, abs(abs(y + 245) - 6.6)) + ss(1, 0.3, abs(z - 14))), 1.5);
const lasche = auf(unterarm, 7, und(quer(-256, -232), (x, y, z) => abs(z) - 24, (x) => 10 - x), 2);
const ellb = relief((auf(unterarm, 9, und((x, y, z) => sqrt((x / 40) ** 2 + ((y + 6) / 58) ** 2) * 40 - 40, (x, y, z) => 8 - z), 6)), () => 0, 2);
export { schaft, fuss, aussen, seite };
export default {
  hose: { f: hose, b: [-212, 212, -190, 126, -130, 138], g: 4.5, tol: 0.7, len: 90, ltol: 5, h: 3 },
  koppel: { f: koppel, b: [-196, 196, 60, 108, -132, 136], g: 3, tol: 0.35, len: 90, ltol: 4, h: 2, hide: becken, hideE: 4 },
  koppelzeug: { f: koppelzeug, b: [-180, 188, 20, 122, -174, 172], g: 2.8, tol: 0.4, len: 90, ltol: 4, h: 2, hide: becken, hideE: 2 },
  schloss: { f: schloss, b: [-98, 100, 58, 110, -140, -110], g: 1.8, tol: 0.25, len: 70, ltol: 3, h: 1.5, hide: koppel, hideE: 1 },
  bein: { f: bein, b: [-104, 132, -492, 98, -108, 118], g: 4.2, tol: 0.8, len: 90, ltol: 5, h: 3 },
  holster: { f: hol, b: [40, 140, -254, -74, -60, 60], g: 2.4, tol: 0.35, len: 80, ltol: 4, h: 2, hide: oberschenkel, hideE: 2 },
  holpist: { f: holpist, b: [100, 134, -100, -20, -30, 74], g: 1.8, tol: 0.25, len: 70, ltol: 3, h: 1.5, hide: hol, hideE: 1 },
  holriemen: { f: holriemen, b: [-100, 104, -226, -108, -102, 112], g: 2.4, tol: 0.35, len: 70, ltol: 3, h: 1.5, hide: U(oberschenkel, hol), hideE: 1.5 },
  wade: { f: wade, b: [-88, 88, -326, 84, -92, 110], g: 4, tol: 0.8, len: 80, ltol: 5, h: 3 },
  schuetzer: { f: schuetzer, b: [-70, 70, -98, 70, -108, -28], g: 2.4, tol: 0.35, len: 80, ltol: 4, h: 2, hide: unterschenkel, hideE: 3 },
  knieriemen: { f: knieriemen, b: [-82, 82, -70, 44, -50, 96], g: 2.4, tol: 0.35, len: 70, ltol: 3, h: 1.5, hide: unterschenkel, hideE: 1.5 },
  schaft: { f: schaft, b: [-68, 68, -476, -250, -72, 86], g: 3, tol: 0.6, len: 90, ltol: 4, h: 2.5 },
  schnuerS: { f: schnuerS, b: [-32, 32, -434, -278, -84, -40], g: 1.6, tol: 0.75, len: 60, ltol: 3, h: 1 },
  oesenS: { f: oesenS, b: [-28, 28, -434, -290, -72, -44], g: 1.4, tol: 0.6, len: 40, ltol: 3, h: 1, hide: schaft, hideE: 0.6 },
  fuss: { f: fuss, b: [-58, 58, -50, 86, -216, 92], g: 3, tol: 0.8, len: 90, ltol: 4, h: 2.5 },
  sohle: { f: sohle, b: [-58, 58, -64, -26, -216, 88], g: 2.4, tol: 0.35, len: 90, ltol: 4, h: 2, hide: ober, hideE: 1.5 },
  schnuerF: { f: schnuerF, b: [-28, 28, -10, 90, -130, -44], g: 1.6, tol: 0.7, len: 60, ltol: 3, h: 1, hide: fuss, hideE: 0.6 },
  aermel: { f: aermel, b: [-82, 88, -332, 80, -84, 84], g: 3.6, tol: 0.75, len: 80, ltol: 5, h: 3 },
  klett: { f: klett, b: [40, 80, -186, -116, -34, 34], g: 1.8, tol: 0.25, len: 80, ltol: 3, h: 1.5, hide: aermel, hideE: 1 },
  binde: { f: binde, b: [-80, 80, -70, -18, -82, 82], g: 2.4, tol: 0.35, len: 70, ltol: 3, h: 1.5, hide: oberarm, hideE: 2 },
  unterarm: { f: unter, b: [-68, 68, -268, 60, -68, 68], g: 3.2, tol: 0.7, len: 80, ltol: 5, h: 2.5 },
  unterarmN: { f: unter, b: [-68, 68, -268, 60, -68, 68], g: 2.2, tol: 0.28, len: 50, ltol: 3, h: 1.6 },
  unterarmE: { f: unterE, b: [-68, 68, -268, 60, -68, 68], g: 1.6, tol: 0.09, len: 14, ltol: 3, h: 1.6 },
  lascheE: { f: lascheE, b: [8, 56, -260, -228, -34, 30], g: 1.2, tol: 0.08, len: 30, ltol: 3, h: 1.5, hide: unterE, hideE: 1 },
  lasche: { f: lasche, b: [8, 56, -260, -228, -30, 30], g: 1.8, tol: 0.25, len: 70, ltol: 3, h: 1.5, hide: unter, hideE: 1 },
  ellbogen: { f: ellb, b: [-48, 48, -70, 60, 4, 72], g: 2.4, tol: 0.35, len: 70, ltol: 3, h: 2, hide: unterarm, hideE: 2 },
};
