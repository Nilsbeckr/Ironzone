import * as THREE from 'three';
import { CAMO, GEAR, GEARCOL, HAND_POSES, FF, assemble } from './body.js';
import { woundify } from './wounds.js';
import { gesicht, STRAEHNEN } from './gesicht.js';
import { clothNormal } from '../core/camo.js';
import { makeRng } from '../core/utils.js';
import { einmal, alsTex, leinwand, relief, fleck, rundum } from './zombiekoerper.js';

// Figuren ohne Helm für die Kampagne: Geiseln in Zivil, Anführer (Offizier mit Barett, Waffenhändler im Anzug, Milizführer) und Milizionäre mit Mütze und Bart.
// Dieselben Baugruppen wie bei Soldaten (bodyKit), deshalb gelten Wunden, Trefferzonen, Abtrennen und Ragdolls unverändert.
// Formen: tools/formen/figur/zivil.mjs (Köpfe), hemden.mjs (Hemd, Sakko, Krawatte), anzug.mjs (lange Hose), hand.mjs (bloße Hände).

const KRAGEN = { d: [0, -0.08, 0], weich: 1 };   // Kragen und Krawatte sind in der Bindehaltung geformt (Brust sitzt 8 cm über dem Becken)
// ---------------------------------------------------------------- Stoffe
const FARBEN = { weiss: '#d9d8d2', hellblau: '#a9bccb', oliv: '#54583f', sand: '#a8946c', grau: '#6e7275', anthrazit: '#2b2d31', marine: '#262d3c', chino: '#8a7a5c', braun: '#4c3d2f', schwarz: '#1c1c1e', khaki: '#6f6a4c' };
const faden = (x, n, r, hell, dunkel) => { for (let i = 0; i < 26000; i++) { x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${dunkel})` : `rgba(255,255,255,${hell})`; const q = r() < 0.5; x.fillRect(r() * n, r() * n, q ? 4 : 1, q ? 1 : 4); } };
const MUSTER = {
  karo: (x, n) => { x.fillStyle = '#cfcdc4'; x.fillRect(0, 0, n, n); const f = n / 10; for (let i = 0; i < 10; i++) { x.fillStyle = 'rgba(48,72,118,0.42)'; x.fillRect(i * f, 0, f * 0.45, n); x.fillRect(0, i * f, n, f * 0.45); x.fillStyle = 'rgba(140,44,40,0.4)'; x.fillRect(i * f + f * 0.72, 0, f * 0.05, n); x.fillRect(0, i * f + f * 0.72, n, f * 0.05); } },
  flanell: (x, n) => { x.fillStyle = '#6a2f2a'; x.fillRect(0, 0, n, n); const f = n / 7; for (let i = 0; i < 7; i++) { x.fillStyle = 'rgba(22,20,22,0.55)'; x.fillRect(i * f, 0, f * 0.45, n); x.fillRect(0, i * f, n, f * 0.45); x.fillStyle = 'rgba(196,180,140,0.32)'; x.fillRect(i * f + f * 0.7, 0, f * 0.045, n); x.fillRect(0, i * f + f * 0.7, n, f * 0.045); } },
  streifen: (x, n) => { x.fillStyle = '#c9ced2'; x.fillRect(0, 0, n, n); x.fillStyle = 'rgba(58,80,120,0.5)'; for (let i = 0; i < 48; i++) x.fillRect(i * n / 48, 0, n / 210, n); },
  jeans: (x, n, r) => { x.fillStyle = '#3c4c62'; x.fillRect(0, 0, n, n); x.lineWidth = 1; for (let i = -n; i < n; i += 4) { x.strokeStyle = i % 8 ? 'rgba(14,20,34,0.3)' : 'rgba(170,186,206,0.14)'; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + n, n); x.stroke(); } for (let i = 0; i < 26; i++) fleck(x, n, r() * n, r() * n, 50 + r() * 90, '150,164,180', 0.12); },
  fischgrat: (x, n) => { x.fillStyle = FARBEN.anthrazit; x.fillRect(0, 0, n, n); x.strokeStyle = 'rgba(150,152,160,0.16)'; x.lineWidth = 1; const w = n / 64; for (let i = 0; i < 64; i++) for (let y = -w; y < n + w; y += 4) { x.beginPath(); x.moveTo(i * w, y + (i & 1 ? w : 0)); x.lineTo((i + 1) * w, y + (i & 1 ? 0 : w)); x.stroke(); } },
};
/** sauberer Stoff als kachelnde Bahn (0,42 m): Gewebe, leichte Tragespuren, keine Löcher und Flecken */
const STOFF = (art, rau = 0.92, falten = 0.55) => einmal('ziv' + art, () => {
  const n = 512, [c, x] = leinwand(n), r = makeRng(400 + art.length * 37 + art.charCodeAt(0)); if (MUSTER[art]) MUSTER[art](x, n, r); else { x.fillStyle = FARBEN[art]; x.fillRect(0, 0, n, n); }
  faden(x, n, r, 0.05, 0.07); for (let i = 0; i < 40; i++) fleck(x, n, r() * n, r() * n, 30 + r() * 80, i & 1 ? '0,0,0' : '255,250,235', 0.03 + r() * 0.035);
  return woundify(new THREE.MeshStandardMaterial({ map: alsTex(c), normalMap: clothNormal(), normalScale: new THREE.Vector2(falten, falten), roughness: rau }), undefined, 'cloth');
});
// ---------------------------------------------------------------- Haut der Hände, Haare
const TON = [[202, 158, 130], [178, 130, 99], [104, 70, 50], [194, 148, 122], [206, 164, 138], [214, 172, 150], [150, 104, 78]];
const HAND = (ton) => einmal('zivhand' + ton, () => {
  const n = 512, [c, x] = leinwand(n), [, h] = leinwand(n), r = makeRng(88), T = TON[ton]; x.fillStyle = `rgb(${T})`; x.fillRect(0, 0, n, n); h.fillStyle = '#808080'; h.fillRect(0, 0, n, n);
  for (let i = 0; i < 260; i++) fleck(x, n, r() * n, r() * n, 8 + r() * 40, ['176,92,78', '240,206,180', '120,96,96', '196,120,96'][i & 3], 0.06 + r() * 0.1);
  for (let i = 0; i < 1500; i++) { const a = r() * 6.3, l = 3 + r() * 9; rundum(h, n, r() * n, r() * n, 14, () => { h.strokeStyle = `rgba(20,20,20,${0.1 + r() * 0.2})`; h.lineWidth = 0.8 + r(); h.beginPath(); h.moveTo(0, 0); h.lineTo(Math.cos(a) * l, Math.sin(a) * l); h.stroke(); }); }
  for (let i = 0; i < 9000; i++) { h.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.2})`; h.fillRect(r() * n, r() * n, 1.2, 1.2); }
  return woundify(new THREE.MeshStandardMaterial({ map: alsTex(c), normalMap: relief(h, n, 2.2), normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.6 }), undefined, 'skin');
});
const HAARE = { dunkel: '#3a2b20', schwarz: '#1d1815', braun: '#5b412c', blond: '#a5834f', grau: '#8b857b', rot: '#74412a' };

// ---------------------------------------------------------------- Figuren
/** ton Hautton (body.js faceTexture: 3 älter/grau, 4 ohne Bartschatten), haar [Form, Farbe], bart, kopf Kopfbedeckung [Form, Farbe], brille, oben Hemdstoff, jacke Sakkostoff, hose, schuh */
export const FIGUREN = {
  geisel: [
    { ton: 0, haar: ['S', 'braun'], glatt: 1, brille: 'brille', oben: 'hellblau', hose: 'anthrazit', schuh: 0x231c17 },
    { ton: 5, haar: ['N', 'rot'], oben: 'karo', hose: 'jeans', schuh: 0x3b2d22 },
    { ton: 1, haar: ['K', 'schwarz'], bart: 'b', oben: 'weiss', hose: 'chino', schuh: 0x4a3423 },
    { ton: 3, haar: ['K', 'grau'], glatt: 1, brille: 'brille', oben: 'streifen', jacke: 'grau', hose: 'anthrazit', schuh: 0x1c1816 },
    { ton: 2, haar: ['K', 'schwarz'], oben: 'weiss', hose: 'marine', schuh: 0x201b18 },
    { ton: 6, haar: ['N', 'dunkel'], oben: 'streifen', hose: 'grau', schuh: 0x2a211b },
  ],
  offizier: [{ ton: 1, uniform: 7, oben: 'oliv', hose: 'oliv', haar: ['U', 'schwarz'], bart: 'B', kopf: ['barett', 0x5a1519], brille: 'sonnen' }, { ton: 3, uniform: 7, oben: 'khaki', hose: 'khaki', haar: ['U', 'grau'], bart: 'b', kopf: ['barett', 0x23282e] }],
  haendler: [{ ton: 0, haar: ['S', 'dunkel'], brille: 'sonnen', oben: 'weiss', jacke: 'fischgrat', krawatte: 0x5a1a20, hose: 'fischgrat', schuh: 0x131110 }, { ton: 3, haar: ['S', 'grau'], oben: 'hellblau', jacke: 'marine', hose: 'marine', schuh: 0x1c1512 }],
  miliz: [
    { ton: 1, haar: ['U', 'schwarz'], bart: 'B', kopf: ['muetze', 0x2c2e2a], uniform: 5, weste: 1 }, { ton: 0, haar: ['U', 'braun'], bart: 'b', kopf: ['kappe', 0x5a5138], uniform: 3, weste: 1 },
    { ton: 1, haar: ['K', 'schwarz'], bart: 'b', uniform: 7, weste: 1 }, { ton: 2, haar: ['U', 'schwarz'], kopf: ['kappe', 0x33352e], uniform: 2, weste: 1 },
    { ton: 3, haar: ['U', 'grau'], bart: 'B', kopf: ['muetze', 0x4a4030], uniform: 2, weste: 1 }, { ton: 0, haar: ['S', 'dunkel'], bart: 'b', brille: 'sonnen', uniform: 3, weste: 1 },
  ],
};
export const VARIANTEN = (art) => FIGUREN[art].length;
const kits = new Map();
/** Baugruppen einer Kampagnenfigur, wie bodyKit */
export function figurKit({ figur, v = 0 }) {
  v %= FIGUREN[figur].length; const key = figur + v; if (kits.has(key)) return kits.get(key);
  const F = FIGUREN[figur][v], K = 0x1d1e1d, C = F.uniform === undefined ? null : GEARCOL[F.uniform % 2], haut = gesicht(F.ton, { haar: F.haar ? HAARE[F.haar[1]] : undefined, kopfhaar: F.haar ? 1.5 : 1, bart: F.bart ? 1.2 : F.glatt ? 0.25 : 1 }), hand = HAND(F.ton), kit = {}, W = { weich: 1 }, uni = F.uniform !== undefined, hf = F.haar && HAARE[F.haar[1]];
  const g = (file, name, c, r = 0.88, o = {}) => [GEAR, file, name, { c, r, ...o }], strang = (n, o = {}) => [STRAEHNEN(), 'frisur', n + F.ton, { uv: 'eigen', c: hf, r: 0.6, w: 4.2, nah: true, ...o }];
  const oben = uni && F.weste ? CAMO(F.uniform, false) : STOFF(F.oben), unten = uni && F.weste ? CAMO(F.uniform, true) : STOFF(F.hose), sak = F.jacke && STOFF(F.jacke, 0.86, 0.35), hemd = (t, w = 1) => [uni ? [oben, 'anzug', F.weste ? 'jacke' : 'dienst', { teil: t }] : !(sak && t.startsWith('arm')) && [oben, 'hemden', sak && t === 'chest' ? 'einsatz' : 'oberhemd', { teil: t, weich: w }], sak && [sak, 'hemden', 'sakko', { teil: t, weich: w }]];
  const beine = uni ? 'hose' : 'hoseZ';
  kit.hips = assemble([[unten, 'anzug', beine, { teil: 'hips' }], ...(uni ? [g('glieder', 'koppel', C.belt, 0.88, W), F.weste && g('glieder', 'koppelzeug', C.pouch), g('glieder', 'schloss', 0x26272a, 0.5)] : [g('zivil', 'guertel', F.schuh, 0.62, W), g('zivil', 'schnalle', 0x8f8a7c, 0.35, W)])]);
  kit.chest = assemble([...hemd('chest'), uni && [oben, 'anzug', 'kragen', { teil: 'chest' }], !uni && [oben, 'stoff', 'kragenH', { uv: 'zyl', rep: 2, ...KRAGEN }], sak && [sak, 'stoff', 'kragenS', { uv: 'zyl', rep: 2, ...KRAGEN }], F.krawatte && g('hemden', 'krawatte', F.krawatte, 0.62, KRAGEN),
    ...(F.weste ? [g('rumpf', 'weste', C.vest), g('rumpf', 'taschen', C.pouch), g('rumpf', 'magazine', 0x2b2c2b, 0.55), g('rumpf', 'gurte', C.strap), g('rumpf', 'schnallen', K, 0.5)] : [])]);
  const kopf = [[haut, 'haupt', (F.weste ? 'k' : 'z') + F.ton, { uv: 'eigen', weich: 1 }], F.haar && strang(F.haar[0]), F.bart && strang(F.bart, W), F.brille && g('zivil', F.brille, 0x1a1a1b, 0.4), F.brille === 'sonnen' && g('zivil', 'sonnenG', 0x0c0d0f, 0.08, { w: 0 })];
  const huete = F.kopf ? [g('zivil', F.kopf[0], F.kopf[1], 0.95, { w: 0.5 }), F.kopf[0] === 'barett' && g('zivil', 'abzeichen', 0x9b8647, 0.35)] : [];
  kit.head = assemble(kopf); kit.helmet = assemble(huete); kit.headAll = assemble([...kopf, ...huete]);
  for (const s of [-1, 1]) {
    const S = s < 0 ? 'L' : 'R', mir = s < 0;
    kit['thigh' + S] = assemble([[unten, 'anzug', beine, { teil: 'thigh' + S }], uni && !mir && g('glieder', 'holster', K, 0.7), uni && !mir && g('glieder', 'holpist', 0x2a2b2d, 0.45), uni && !mir && g('glieder', 'holriemen', C.strap, 0.88, W)]);
    kit['arm' + S] = assemble(hemd('arm' + S)); kit['fore' + S] = assemble(hemd('fore' + S));
    for (const [pose, form] of HAND_POSES[S]) { const w = FF.meta('hand', form).w, o = { mz: mir, d: [-w[0] / 1000, -w[1] / 1000, (mir ? 1 : -1) * w[2] / 1000] }; kit['hand' + S + pose] = F.weste ? assemble([g('hand', form, C.glove, 0.86, o), g('hand', form + 'S', K, 0.62, o)]) : assemble([[hand, 'hand', form + 'H', o], g('hand', form + 'N', [0xc79a86, 0xb98a70, 0x8a6250, 0xbf9280, 0xcfa28e, 0xd8a896, 0x9c7259][F.ton], 0.42, { ...o, nah: true })]); }
    kit['hand' + S] = kit['hand' + S + 'locker'];
    kit['shin' + S] = assemble([[unten, 'anzug', beine, { teil: 'shin' + S }], uni && g('anzug', 'stiefel', C.boot, 0.8, { teil: 'shin' + S }), uni && g('glieder', 'schnuerS', 0x2b2620, 0.9, { nah: true, weich: 1 })]);
    kit['foot' + S] = assemble([g('anzug', 'stiefel', uni ? C.boot : F.schuh, uni ? 0.8 : 0.45, { teil: 'foot' + S }), g('glieder', 'sohle', uni ? C.sole : 0x14110f, 0.9, W), g('glieder', 'schnuerF', 0x241f1a, 0.9, { nah: true, weich: 1 })]);
  }
  kit.anzug = true; kits.set(key, kit); return kit;
}
