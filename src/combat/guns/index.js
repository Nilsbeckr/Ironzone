import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, waffenNetz, vertexGunMaterial } from './kit.js';
import { G } from '../../core/context.js';
import { buildLMG, buildSniper, buildAMR, buildBullpup } from './long.js';
import { buildRifle, buildDMR } from './ar.js';
import { buildShotgun, buildPistol, buildRevolver, buildGrenade } from './others.js';
import { buildBattle, buildSMG } from './hk.js';
import { buildAK } from './extra.js';
import { buildHeavyPistol, buildAutoPistol, buildModular } from './newguns.js';
import { buildRPG, buildLAW, buildQuad, buildKnife } from './launchers.js';
import { buildPolymer, buildPDW, buildMinigun, buildLeise, buildAutoflinte } from './neu.js';
import { fitAttachments, magazin } from './attach.js';
import { attKey } from '../attachments.js';
import { stelleZweibein } from './rifles.js';
import { bakeAO } from './bake.js';

const BUILDERS = { rifle: buildRifle, dmr: buildDMR, lmg: buildLMG, sniper: buildSniper, smg: buildSMG, shotgun: buildShotgun, pistol: buildPistol, revolver: buildRevolver,
  ak: buildAK, bullpup: buildBullpup, battle: buildBattle, amr: buildAMR, heavypistol: buildHeavyPistol, autopistol: buildAutoPistol, modular: buildModular, rpg: buildRPG, law: buildLAW, quad: buildQuad, knife: buildKnife,
  polymer: buildPolymer, pdw: buildPDW, minigun: buildMinigun, leise: buildLeise, autoflinte: buildAutoflinte };

/** Detailliertes Modell (Ego-Ansicht, Inventarbilder) mit beweglichen Teilen */
export function buildGunModel(model, detailed = true, merge = true, att = null, bake = true) {
  const g = new THREE.Group();
  const k = new Kit(g, detailed);
  k.att = att || {};
  BUILDERS[model](k);
  fitAttachments(k, k.att);
  g.userData.model = model;
  if (detailed && merge) mergeStatic(g);
  const mgz = g.userData.parts?.mag, mgy = mgz ? mgz.position.y : 0, zl = g.userData.zellen ? [mgz, ...g.userData.zellen] : []; if (mgz) mgz.position.y -= 0.24; for (const p of zl) p.position.z += 1;   // ebenso das Magazin: herausgezogen, damit es beim Wechseln nicht schwarz in der Hand liegt
  const deckel = g.userData.parts?.cover; if (deckel) deckel.rotation.x = -1.15;   // Zuführdeckel für die Verdeckung aufgeklappt rechnen, sonst wäre seine Innenseite tiefschwarz
  if (detailed && typeof document !== 'undefined') bakeAO(g, model + ':' + attKey(k.att) + (merge ? '' : ':u'), 72, !bake);   // bake=false: nur vorhandenes Ergebnis übernehmen (Soldaten: kein Ruckler beim Erzeugen)
  if (deckel) deckel.rotation.x = 0;
  if (mgz) mgz.position.y = mgy; for (const p of zl) p.position.z -= 1;
  return g;
}

/** Fasst die festen Teile (direkte Meshes der Wurzel bzw. jeder beweglichen Baugruppe) pro Material zusammen:
 *  aus einigen hundert Einzelteilen werden wenige Draw-Calls, die beweglichen Baugruppen bleiben getrennt. */
function mergeStatic(root) {
  for (const grp of [root, ...Object.values(root.userData.parts)]) {
    const buckets = new Map();
    for (const m of grp.children) {
      if (!m.isMesh || (m.material.transparent && m.material.userData.key !== 'mark') || Array.isArray(m.material) || m.userData.retDot) continue;
      if (!buckets.has(m.material)) buckets.set(m.material, []);
      buckets.get(m.material).push(m);
    }
    for (const [mat, list] of buckets) {
      if (list.length < 2) continue;
      const geos = list.map((m) => {
        m.updateMatrix();
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const key of Object.keys(g.attributes)) if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'wear' && key !== 'ao') g.deleteAttribute(key);
        if (!g.attributes.wear) g.setAttribute('wear', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1));
        if (!g.attributes.ao) g.setAttribute('ao', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        g.clearGroups(); g.morphAttributes = {};
        g.applyMatrix4(m.matrix);
        return g;
      });
      const merged = mergeGeometries(geos);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const mm = new THREE.Mesh(merged, mat); mm.castShadow = list[0].castShadow; grp.add(mm);
      for (const m of list) { grp.remove(m); m.geometry.dispose(); }
    }
  }
}

export function buildGrenadeModel(type, detailed = true) {
  const g = new THREE.Group();
  buildGrenade(new Kit(g, detailed), type);
  return g;
}

const einzeln = new Map(), LIEGT = { griff: Math.PI / 2, winkel: Math.PI / 2, zweibein: Math.PI / 2 };   // Griffe und Zweibein liegen auf der Seite
/** Ein einzelner Aufsatz auf einer gedachten Montagestelle, mit echten Werkstoffen (Menübilder) */
export function buildAttachment(slot, id, d = true) {
  const g = new THREE.Group(), k = new Kit(g, d); k.att = { [slot]: id };
  g.userData.mounts = { top: { y: 0, z0: -0.12, z1: 0.1, zr: 0.1 }, muzzle: { y: 0, z: 0, r: 0.0085, cal: '556' }, under: { y: 0, z0: -0.1, z1: 0.1, zGrip: 0, len: 0.2 }, side: { x: 0, y: 0, z0: -0.04, z1: 0.04 } };
  if (slot === 'mag') { magazin(k, k.part('mag', 0, 0, 0), id === 'lang' ? 'm4' : 'po', id === 'lang' ? 0.11 : 0, id === 'lang' ? -0.47 : 0); return g; }
  fitAttachments(k, k.att); return g;
}
/** Ein einzelner Aufsatz ohne Waffe (liegt im Battle Royale offen herum): Mitte unten im Ursprung */
export function buildAttachmentLOD(slot, id) {
  const key = slot + ':' + id;
  if (!einzeln.has(key)) {
    const bau = (d) => {
      const g = buildAttachment(slot, id, d), p = new THREE.Group(); g.rotation.z = LIEGT[id] || 0; p.add(g); return waffenNetz(p, d ? 0 : 0.6);
    };
    const near = bau(true), far = bau(false); near.computeBoundingBox(); const b = near.boundingBox, x = -(b.min.x + b.max.x) / 2, y = -b.min.y, z = -(b.min.z + b.max.z) / 2;
    for (const g of [near, far]) { g.translate(x, y, z); g.computeBoundingSphere(); } einzeln.set(key, [near, far]);
  }
  if (!LOD_MAT) LOD_MAT = vertexGunMaterial();
  const L = new THREE.LOD(); einzeln.get(key).forEach((g, i) => { const m = new THREE.Mesh(g, LOD_MAT); m.castShadow = true; L.addLevel(m, i ? 5 : 0, i ? 0.5 : 0); }); return L;
}
let LOD_MAT = null;
const ZB_H = 0.265;   // so hoch liegt der Drehpunkt des Zweibeins bei einem liegenden Soldaten über dem Boden
export const GUN_LOD_DIST = 9;   // m: näher -> volles Detailmodell, weiter -> geglättete grobe Stufe

// Modelle der 3. Person, eins je Ausstattung (Waffe + Aufsätze). Die grobe Stufe entsteht sofort (~6 ms). Die feine (~20 ms, ~1,5 MB) nur dann, wenn sie wirklich
// gebraucht wird: beim Laden für alle, die gleich mit dieser Waffe im Spiel sind, sonst erst, wenn jemand näher als 9 m kommt – dann in Etappen, eine je Bild, damit nichts ruckelt.
// Auf der niedrigsten Grafikstufe gibt es nur die grobe.
const MODELLE = new Map(), RUF = [];
/** Netze einer Stufe: { steht, liegt (Zweibein ausgeklappt), rohre (drehendes Laufbündel), rohrAn } */
function* netze(g, glatt) {
  const T = g.userData.parts || {}, r = T.rohre, N = {};
  if (r) { g.remove(r); const h = new THREE.Group(); N.rohrAn = r.position.clone(); h.add(r); r.position.set(0, 0, 0); N.rohre = waffenNetz(h, glatt); yield; }
  N.steht = waffenNetz(g, glatt);
  if (T.bipodL) { yield; stelleZweibein(T, 1, ZB_H); N.liegt = waffenNetz(g, glatt); }
  return N;
}
const ganz = (lauf) => { for (;;) { const r = lauf.next(); if (r.done) return r.value; } };
function modell(model, att) {
  const key = model + ':' + attKey(att); let e = MODELLE.get(key); if (e) return e;
  const g = buildGunModel(model, false, false, att), u = g.userData;
  e = { model, att: att && { ...att }, ud: { grip: u.grip, fore: u.fore, foreKind: u.foreKind, sightY: u.sightY, magWell: u.magWell, ejectPort: u.ejectPort }, muzzle: u.muzzle.position.clone(), grob: null, fein: null, lauf: null };
  e.grob = ganz(netze(g, 0.6)); MODELLE.set(key, e); return e;
}
function* verfeinern(e) { const g = buildGunModel(e.model, true, false, e.att, false); yield; e.fein = yield* netze(g, 0); }
const rufe = (e) => { if (!e.fein && !e.lauf) { e.lauf = verfeinern(e); RUF.push(e); } };
/** Je Bild einmal: die nächste Etappe einer angeforderten feinen Stufe rechnen (höchstens eine) */
export function waffenEtappe() { const e = RUF[0]; if (e && e.lauf.next().done) { e.lauf = null; RUF.shift(); } }
/** Beim Laden: Modelle für alle Ausstattungen der Liste [[Modell, Aufsätze], …] fertig bauen; was aus früheren Gefechten übrig ist und nicht gebraucht wird, freigeben */
export function waffenBereit(liste, fein = true) {
  const da = new Set(liste.map(([m, a]) => m + ':' + attKey(a))); RUF.length = 0;
  for (const [k, e] of MODELLE) { e.lauf = null; if (!da.has(k)) MODELLE.delete(k); }
  for (const [m, a] of liste) { const e = modell(m, a); if (fein && !e.fein) ganz(verfeinern(e)); }
}
/** Modell für Soldaten und liegende Waffen: THREE.LOD aus feiner (nah) und grober, geglätteter Stufe (fern), je ein einziges Netz mit Farbe/Rauheit/Metall/Verdeckung je Ecke */
export function buildGunLOD(model, att = null) {
  const e = modell(model, att), grp = new THREE.LOD(); if (!LOD_MAT) LOD_MAT = vertexGunMaterial(); let auf = false;
  const netz = (geo) => { const m = new THREE.Mesh(geo, LOD_MAT); m.castShadow = true; return m; }, rohre = [], [nah, fern] = [0, GUN_LOD_DIST].map((d) => { const m = netz(e.grob.steht); grp.addLevel(m, d, d ? 0.5 : 0); if (e.grob.rohre) { const r = netz(e.grob.rohre); r.position.copy(e.grob.rohrAn); m.add(r); rohre.push(r); } return m; });
  const zeig = () => { const N = e.fein && G.settings.quality > 0 ? e.fein : e.grob; nah.geometry = auf && N.liegt ? N.liegt : N.steht; if (rohre.length) rohre[0].geometry = N.rohre; fern.geometry = auf && e.grob.liegt ? e.grob.liegt : e.grob.steht; };
  nah.onBeforeRender = () => { if (G.settings.quality > 0) { if (!e.fein) rufe(e); else if (nah.geometry === e.grob.steht || nah.geometry === e.grob.liegt) zeig(); } else if (nah.geometry !== e.grob.steht && nah.geometry !== e.grob.liegt) zeig(); }; zeig();
  const mz = new THREE.Object3D(); mz.position.copy(e.muzzle); grp.add(mz);
  grp.userData = { ...e.ud, muzzle: mz, model, lod: true }; if (rohre.length) grp.userData.rohre = rohre;
  if (e.grob.liegt) grp.userData.zweibein = (a) => { if (auf !== a) { auf = a; zeig(); } };
  return grp;
}
