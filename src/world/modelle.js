import * as THREE from 'three';
import { loadForms } from '../core/forms.js';
import INDEX from './forms/index.js';
import { SURF } from './surface.js';
import { meshShape } from './physics.js';
import { maserung } from './maserung.js';
import { ORT } from './druck.js';

// Gemodelte Gegenstände der Karten (Autos, Barrikaden, Container, Hausteile, Büromöbel). Die Formen kommen aus tools/formen/welt/*.mjs (cm),
// hier stehen Farbe und Oberfläche der Einzelteile. Ein Modell ist eine Liste [Teil, Farbe, Oberfläche, { t: färbbar, m: Matrix, spiegel }].
export const WF = await loadForms(INDEX, new URL('./forms/', import.meta.url), 100);
const S = SURF, _c = new THREE.Color(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _n3 = new THREE.Matrix3();
const cache = new Map();

/** Teile zu einer Geometrie zusammenfassen (indiziert). Attribute: position, normal, color, surf, tint (1 = nimmt die Farbe des Exemplars an) */
export function bauen(key, parts, lod = false) {
  const id = key + (lod ? ':fern' : ''); if (cache.has(id)) return cache.get(id);
  let nv = 0, ni = 0; const L = parts.filter((p) => p && !(lod && p[4]?.nah)).map((p) => { const g = WF.raw(p[0], p[1], lod), n = g.attributes.position?.count || 0; nv += n; ni += g.index ? g.index.count : 0; return [g, p, n]; });
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), U = new Float32Array(nv), T = new Float32Array(nv), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v0 = 0, i0 = 0;
  for (const [g, p, n] of L) {
    if (!n) continue; const o = p[4] || {}, ort = o.ort && ORT[o.ort], hq = ort ? seiten(g.attributes.position) : null, A = g.attributes, M = o.m || null, flip = M && M.determinant() < 0; if (M) _n3.getNormalMatrix(M); _c.set(p[2]);
    for (let i = 0; i < n; i++) {
      _v.fromBufferAttribute(A.position, i); if (M) _v.applyMatrix4(M); _v.toArray(P, (v0 + i) * 3); _v.fromBufferAttribute(A.normal, i); if (M) _v.applyMatrix3(_n3).normalize(); _v.toArray(N, (v0 + i) * 3);
      const w = 1 + (o.w ?? 0.25) * A.wear.getX(i), k = (v0 + i) * 3; C[k] = _c.r * w; C[k + 1] = _c.g * w; C[k + 2] = _c.b * w; U[v0 + i] = p[3] ?? -1; T[v0 + i] = o.t ? 1 : o.starr ? -1 : 0;   // Kanten etwas abgegriffen
      if (ort) { const q = ort(A.position.getX(i), A.position.getY(i), A.position.getZ(i), A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i), hq); C[k] = q[0]; C[k + 1] = q[1]; C[k + 2] = q[2]; }   // bedruckt (SURF.druck): Ort statt Farbe
    }
    const X = g.index.array; for (let i = 0; i < X.length; i += 3) { I[i0 + i] = v0 + X[i]; I[i0 + i + 1] = v0 + X[i + (flip ? 2 : 1)]; I[i0 + i + 2] = v0 + X[i + (flip ? 1 : 2)]; }
    v0 += n; i0 += X.length;
  }
  maserung(P, I, U); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('surf', new THREE.BufferAttribute(U, 1)); g.setAttribute('tint', new THREE.BufferAttribute(T, 1));
  g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); cache.set(id, g); return g;
}
/** Hüllrechteck (x0, x1, y0, y1) der vorderen und hinteren Punkte eines Teils */
const seiten = (P) => { const L = { vorn: [1e9, -1e9, 1e9, -1e9], hinten: [1e9, -1e9, 1e9, -1e9] }; for (let i = 0; i < P.count; i++) { const b = P.getZ(i) > 0 ? L.vorn : L.hinten, x = P.getX(i), y = P.getY(i); b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y); } return L; };
const mat = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));

// ---------------------------------------------------------------- Autos
const LACK = S.paint, KLAR = S.paint + 0.4, STAHL = S.steel, GUMMI = 0x17181a;   // KLAR: Autolack mit Klarlack (surface.js)
/** Ein Auto: { teile, rad, scheiben, lampen } – Karosserieteile nehmen den Lack an */
export function autoTeile(art, felge = 0xa4a8ac) {
  const M = WF.meta(art, 'karosse'), has = new Set(WF.names(art)), T = (n, c, s, o) => (has.has(n) ? [art, n, c, s, o] : null), R = M.rad, D = [];
  for (const [x, z] of [[1, R.v], [-1, R.v], [1, R.h], [-1, R.h]]) { const m = mat(x * R.x, R.y, z, 0, x * Math.PI / 2); D.push([art, 'reifen', GUMMI, -1, { m, w: 0.5, starr: true }], [art, 'felge', felge, STAHL, { m, starr: true }], [art, 'muttern', 0x6d7074, STAHL, { m, nah: true, starr: true }]); }
  if (M.ersatz) { const m = mat(...M.ersatz, 0, Math.PI, 0); D.push([art, 'reifen', GUMMI, -1, { m, w: 0.5, starr: true }], [art, 'felge', felge, STAHL, { m, starr: true }], [art, 'muttern', 0x6d7074, STAHL, { m, nah: true, starr: true }]); }
  return { meta: M, teile: [T('karosse', 0xffffff, KLAR, { t: true, w: 0.05 }), T('spiegel', 0xffffff, KLAR, { t: true, w: 0.05 }), T('anbau', 0xffffff, KLAR, { t: true, w: 0.05 }), T('unterboden', 0x141517, -1), T('fugen', 0x0b0b0c, -1), T('dichtung', 0x121314, -1), T('kunststoff', 0x26282b, S.cloth, { w: 0.6 }), T('chrom', 0xc4c8cc, STAHL), T('grill', 0x2a2c2f, STAHL), T('traeger', 0x1b1c1e, LACK + 0.2), T('dunkelglas', 0x0a0c0e, KLAR, { w: 0 }),
    T('reflektor', 0xd4d8db, STAHL, { w: 0 }), T('birne', 0xf4f0e2, -1, { nah: true }), T('rot', 0x7a0f0c, KLAR, { w: 0 }), T('orange', 0xb3560a, KLAR, { w: 0 }), T('weiss', 0xd6d6d0, KLAR, { w: 0 }), T('schild', 0xe9e9e4, S.druck + 0.1, { w: 0, ort: 'kennzeichen' }),
    T('innen', 0x26272a, S.cloth), T('sitze', 0x35363a, S.cloth), T('himmel', 0x8b867c, S.cloth), T('innenspiegel', 0x17181a, -1, { nah: true }), T('holz', 0x6b5233, S.planks), ...D].filter(Boolean) };
}
/** Trefferform aus Teilen eines Modells (Nahform, in Modellkoordinaten), geteilt */
const formen = new Map();
export function trefferform(key, parts) { if (!formen.has(key)) formen.set(key, meshShape(bauen(key + ':treffer', parts))); return formen.get(key); }

/** Laufkollision der Autos: [Breite, y0, y1, z0, z1] */
export const AUTOS = {
  limousine: { q: [[1.74, 0.16, 0.93, 0, 2.26], [1.74, 0.16, 0.93, -2.26, 0], [1.46, 0.93, 1.44, -1.5, 0.72]] },
  gelaende: { q: [[1.76, 0.3, 1.1, 0, 2.16], [1.76, 0.3, 1.1, -2.2, 0], [1.56, 1.1, 1.8, -2.05, 0.62]] },
  transporter: { q: [[1.86, 0.2, 1.06, 0, 2.42], [1.86, 0.2, 1.06, -2.56, 0], [1.74, 1.06, 1.97, -2.5, 1.62]] },
};
// ---------------------------------------------------------------- Barrikaden, Container, Kisten, Kleinkram
const B = 'barrikaden', K = 'kisten', CT = 'container', T1 = { t: true }, NAHT = { nah: true };
const HS = 'hubschrauber', H = 'haus', GS = 'gas', WARN = (n) => [[GS, n + 'weiss', 0xeceae4, S.paint, { w: 0 }], [GS, n + 'rot', 0xb3180f, S.paint, { w: 0 }]];
const BA = 'bahn', WARN2 = (n) => [[BA, n + 'weiss', 0xeceae4, S.paint, { w: 0 }], [BA, n + 'rot', 0xb3180f, S.paint, { w: 0 }]];
const FAHRWERK = [...[-400, 400].flatMap((x) => { const m = new THREE.Matrix4().makeTranslation(x / 100, 0, 0); return [[BA, 'radsatz', 0x6b6460, S.steel, { m }], [BA, 'drehgestell', 0x34302e, S.rust, { m, w: 0.5 }]]; }), [BA, 'untergestell', 0x2f2d2c, S.paint + 0.3, { w: 0.6 }]];
const LISTE = {
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => ['fels' + i, [['fels', 'fels' + i, 0xaaa59c, S.rock, { t: true, w: 0.18 }]]])),
  // Säcke aus der Stoffsimulation (tools/blender/saecke.py); w < 0: Falten und Fugen dunkler
  ...Object.fromEntries(['sand0', 'sand1', 'sand2', 'sand3', 'oben0', 'oben1', 'korn0', 'korn1', 'korn2'].map((n) => [n, [['saecke', n, 0xffffff, S.jute, { t: true, w: -0.62 }]]])),
  leitwand: [[B, 'leitwand', 0xb4b0a6, S.concrete], [B, 'leitwandeisen', 0x6b4632, S.rust]],
  block: [[B, 'block', 0xb0aca2, S.concrete]],
  igel: [[B, 'igel', 0x7a4a30, S.rust, { w: 0.5 }]],
  korb: [[B, 'korb', 0xb5a27c, S.cloth], [B, 'korberde', 0x7d6a4c, S.dirt], [B, 'korbdraht', 0x9a9c9c, S.steel]],
  holzbarrikade: [[B, 'bretter', 0x9a7a52, S.planks], [B, 'naegel', 0x5a5048, S.steel]],
  gitter: [[B, 'gitter', 0xb8bcbe, S.steel]],
  draht: [[B, 'draht', 0x9a9d9e, S.steel]], reiter: [[B, 'draht', 0x8c8a86, S.steel], [B, 'reiter', 0x7b6242, S.planks]],
  kegel: [[B, 'kegel', 0xc7431a, S.plastic], [B, 'kegelring', 0xe8e8e4, S.plastic]],
  container: [[CT, 'blech', 0xffffff, S.druck + 0.2, { t: true, ort: 'container' }], [CT, 'rahmen', 0xffffff, S.paint + 0.3, T1], [CT, 'ecken', 0xe8e4e0, S.paint + 0.3, T1], [CT, 'stangen', 0xf0ece8, S.paint + 0.3, T1], [CT, 'dichtung', 0x161718, S.plastic]],
  kiste: [[K, 'kiste', 0xffffff, S.druck + 0.1, { t: true, ort: 'kiste' }], [K, 'kistenrahmen', 0xe2d6c4, S.planks, T1], [K, 'kistennagel', 0x5a5550, S.steel, NAHT]],
  munikiste: [[K, 'munikiste', 0x4a5236, S.paint, { w: 0.9 }], [K, 'munigriff', 0x2a2c28, S.steel]],
  fass: [[K, 'fass', 0xffffff, S.druck + 0.2, { t: true, ort: 'fass' }]], rostfass: [[K, 'fass', 0x8a5236, S.rust]],
  palette: [[K, 'palette', 0xa88a5e, S.planks]], rohr: [[K, 'rohr', 0xb2aea4, S.concrete]], ballen: [[K, 'ballen', 0xb8a468, S.stroh]],
  bank: [[K, 'bank', 0x7d5a36, S.planks], [K, 'bankfuss', 0x24282a, S.paint]],
  laterne: [[K, 'laterne', 0x4b5254, S.paint], [K, 'laternenglas', 0xe8e6da, S.plastic]],
  tonne: [[K, 'tonne', 0xffffff, S.plastic, T1], [K, 'tonnenrad', 0x17181a, S.plastic]],
  flasche: [[K, 'flasche', 0xffffff, S.paint, T1]], kanister: [[K, 'kanister', 0x4a5236, S.paint, { w: 0.9 }]],
  klima: [[K, 'klima', 0xd6d4cc, S.paint], [K, 'klimaloch', 0x101214, S.plastic]],
  // Gasflaschen und -behälter (world/gas.js)
  propan: [[GS, 'propan', 0xffffff, S.paint + 0.2, { t: true, w: 0.8 }], [GS, 'ventil', 0xa8823a, S.steel, NAHT], [GS, 'handrad', 0x1c1d1f, S.plastic, NAHT], ...WARN('warn')],
  hochflasche: [[GS, 'hochflasche', 0xffffff, S.paint, { t: true, w: 0.6 }], [GS, 'hochschulter', 0x8c1d16, S.paint, { w: 0.4 }], [GS, 'hochkappe', 0x8f9498, S.paint, { w: 0.8 }], [GS, 'hochloch', 0x0b0b0c, -1, NAHT], ...WARN('hochwarn')],
  gastank: [[GS, 'gastank', 0xe6e5de, S.paint, { w: 0.15 }], [GS, 'haube', 0x3f6b46, S.paint, { w: 0.4 }], [GS, 'gasleitung', 0xc79a1c, S.paint], [GS, 'typenschild', 0xb4b8bb, S.steel, NAHT], [GS, 'sockel', 0xaaa69b, S.concrete], ...WARN('tankwarn')],
  lagertank: [[GS, 'lagertank', 0xffffff, S.paint + 0.2, { t: true, w: 0.4 }], [GS, 'lagerdach', 0xf2f0ea, S.paint + 0.2, { t: true }]],
  // Eisenbahn
  gueterwagen: [[BA, 'gbretter', 0xffffff, S.paint + 0.2, { t: true, w: 0.75 }], [BA, 'gstahl', 0x3a3634, S.paint + 0.3, { w: 0.6 }], [BA, 'gdach', 0x77756f, S.steel], ...FAHRWERK], kesselwagen: [[BA, 'kessel', 0xffffff, S.paint + 0.2, { t: true, w: 0.2 }], [BA, 'kesselband', 0xc8650e, S.paint, { w: 0 }], [BA, 'kesselstahl', 0x4a4c4d, S.paint + 0.3, { w: 0.6 }], [BA, 'kesseldom', 0xd8d6ce, S.paint], ...WARN2('kessel'), ...FAHRWERK],
  kesselwagenwrack: [[GS, 'tankwrack', 0x3a322c, S.paint + 0.3, { w: 1, m: new THREE.Matrix4().makeScale(5.1, 2.24, 2.24).setPosition(0, 0.6, 0) }], ...FAHRWERK], prellbock: [[BA, 'prellbock', 0x5a4a40, S.rust], [BA, 'prellbohle', 0xd8d4ca, S.paint + 0.3], [BA, 'prellrot', 0xa3231a, S.paint + 0.3]],
  gastankwrack: [[GS, 'tankwrack', 0x2b2725, S.rust, { w: 0.9 }], [GS, 'sockel', 0x5b5750, S.concrete]],
  gestell: [[GS, 'gestell', 0xffffff, S.paint + 0.2, T1], [GS, 'gestellgitter', 0xa4a8aa, S.steel, NAHT], [GS, 'gestellkette', 0x9a9d9f, S.steel, NAHT], [GS, 'gestellschild', 0xe9e9e4, S.paint], ...WARN('gestell')],
  benzinfass: [[K, 'fass', 0xffffff, S.paint + 0.2, T1], ...WARN('fass')],
  kasten: [[K, 'kasten', 0x8d958f, S.paint]], schuessel: [[K, 'schuessel', 0xcfcfca, S.paint]],
  // Hausteile (world/builder.js, house)
  fenster: [[H, 'fenster', 0xffffff, S.paint, { t: true, w: 0.7 }], [H, 'beschlag', 0x8f9498, S.steel, NAHT]], fensterrest: [[H, 'fensterrest', 0xffffff, S.paint, { t: true, w: 0.7 }]],
  fensterbank: [[H, 'bank', 0xffffff, S.concrete, T1]], sturz: [[H, 'sturz', 0xffffff, S.concrete, T1]], holzsturz: [[H, 'sturz', 0xffffff, S.planks, T1]],
  fasche: [[H, 'fasche', 0xffffff, S.plaster, T1]], brettfasche: [[H, 'fasche', 0xffffff, S.planks, T1]], tuerfasche: [[H, 'tuerfasche', 0xffffff, S.plaster, T1]], brettuerfasche: [[H, 'tuerfasche', 0xffffff, S.planks, T1]],
  laden: [[H, 'laden', 0xffffff, S.paint, { t: true, w: 0.8 }], [H, 'ladenband', 0x26282a, S.steel, NAHT]],
  tuerrahmen: [[H, 'tuerrahmen', 0xffffff, S.paint, { t: true, w: 0.7 }]], tuerblatt: [[H, 'tuerblatt', 0xffffff, S.paint, { t: true, w: 0.7 }], [H, 'tuergriff', 0xa0a4a6, S.steel, NAHT]],
  brettertuer: [[H, 'brettertuer', 0xffffff, S.planks, T1], [H, 'langband', 0x26282a, S.rust, NAHT]],
  lampe: [[H, 'lampe', 0x2e4a3e, S.paint], [H, 'birne', 0xf4eed8, S.plastic]], schornkopf: [[H, 'schornkopf', 0x9b968a, S.concrete], [H, 'schornrohr', 0x86604c, S.clay]],
  holz: [[K, 'scheite', 0x7a5c40, S.bark], [K, 'scheitenden', 0xc09a66, S.planks]],
  // abgestellter Transporthubschrauber (der fliegende steht in hubschrauber.js); Blätter hängen im Stand leicht durch
  heli: [[HS, 'zelle', 0xffffff, S.paint, { t: true, w: 0.18 }], [HS, 'tuer', 0xffffff, S.paint, { t: true, w: 0.3 }], [HS, 'fugen', 0x14150f, -1], [HS, 'dichtung', 0x0e0f0d, -1], [HS, 'scheiben', 0x0a0d0f, S.paint + 0.1, { w: 0 }], [HS, 'tuerglas', 0x0a0d0f, S.paint + 0.1, { w: 0 }], [HS, 'boden', 0x3a3c36, S.paint, { w: 0.9 }],
    [HS, 'himmel', 0x555a48, S.cloth], [HS, 'cockpit', 0x17181a, -1], [HS, 'sitztuch', 0x5a4a34, S.cloth], [HS, 'sitzrahmen', 0x8a8c88, S.steel], [HS, 'reifen', 0x131314, -1, { w: 0.5 }], [HS, 'fahrwerk', 0x33382a, S.paint, { w: 0.5 }], [HS, 'abgas', 0x4a3a2f, S.steel, { w: 0.6 }], [HS, 'schwarz', 0x030303, -1, { w: 0 }],
    [HS, 'anbau', 0x1c1e18, S.paint], [HS, 'kopf', 0x2c2e28, S.steel, { m: mat(0, 3.36, 0.2), w: 0.5 }], [HS, 'heckkopf', 0x2c2e28, S.steel, { m: mat(0.02, 3.92, 9.65), w: 0.5 }], ...[0.6, 2.171, 3.742, 5.312].map((a) => [HS, 'blatt', 0x1a1c18, S.paint, { m: mat(0, 3.36, 0.2, 0, a).multiply(new THREE.Matrix4().makeRotationZ(-0.035)) }]), ...[0.3, 1.871, 3.442, 5.012].map((a) => [HS, 'heckblatt', 0x1a1c18, S.paint, { m: mat(0.02, 3.92, 9.65, a) }])],
};
const NAHE = { heli: 34, sand0: 8, sand1: 8, sand2: 8, sand3: 8, oben0: 9, oben1: 9, korb: 16, draht: 16, reiter: 16, container: 26, ballen: 16, ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => ['fels' + i, 20])) };
const EIGEN = new Map();
/** Eigene, zur Laufzeit erzeugte Form anmelden (z. B. das Dach eines Hauses): geos = [nah, fern] mit position, normal, color, surf, tint und Index */
export function eigen(key, geos, o = {}) { cache.set(key, geos[0]); cache.set(key + ':fern', geos[1]); EIGEN.set(key, { teile: [], ...o }); return key; }
eigen.hat = (key) => EIGEN.has(key) && cache.has(key);

const M = {};
/** Modell nach Namen: { teile, nah } – teile wie in bauen() */
export function modell(art) {
  if (M[art]) return M[art];
  if (AUTOS[art]) { const a = autoTeile(art); return (M[art] = { ...a, nah: 13, treffer: a.teile.filter((t) => ['karosse', 'kunststoff', 'reifen', 'felge', 'spiegel', 'grill', 'reflektor', 'rot', 'orange', 'weiss', 'schild', 'traeger', 'dunkelglas'].includes(t[1])) }); }
  if (EIGEN.has(art)) return EIGEN.get(art);
  if (LISTE[art]) return (M[art] = { teile: LISTE[art], nah: NAHE[art] });
  console.error('Modell fehlt:', art); return (M[art] = { teile: [] });
}
