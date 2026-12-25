import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, mergeToVertexColors, vertexGunMaterial } from './kit.js';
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
import { weld } from '../../core/weld.js';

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

const lodCache = new Map();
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
      const g = buildAttachment(slot, id, d), p = new THREE.Group(); g.rotation.z = LIEGT[id] || 0; p.add(g); return weld(mergeToVertexColors(p, d ? 0 : 0.6));
    };
    const near = bau(true), far = bau(false); near.computeBoundingBox(); const b = near.boundingBox, x = -(b.min.x + b.max.x) / 2, y = -b.min.y, z = -(b.min.z + b.max.z) / 2;
    for (const g of [near, far]) { g.translate(x, y, z); g.computeBoundingSphere(); } einzeln.set(key, [near, far]);
  }
  if (!LOD_MAT) LOD_MAT = vertexGunMaterial();
  const L = new THREE.LOD(); einzeln.get(key).forEach((g, i) => { const m = new THREE.Mesh(g, LOD_MAT); m.castShadow = true; L.addLevel(m, i ? 5 : 0, i ? 0.5 : 0); }); return L;
}
let LOD_MAT = null;
const ZB_H = 0.265;   // so hoch liegt der Drehpunkt des Zweibeins bei einem liegenden Soldaten über dem Boden
export const GUN_LOD_DIST = 9;   // m: näher -> volles Detailmodell (mit gebackener Verdeckung), weiter -> geglättete grobe Stufe
/** Modell für Soldaten in der 3. Person und liegende Waffen: THREE.LOD aus Detailmodell (nah) und grober, geglätteter Stufe (fern),
 *  jeweils ein einziges Mesh mit Farbe/Rauheit/Metall/Verdeckung je Eckpunkt */
export function buildGunLOD(model, att = null) {
  const key = model + ':' + (att ? attKey(att) : '');
  if (!lodCache.has(key)) {
    const far = buildGunModel(model, false, true, att), near = buildGunModel(model, true, true, att, false);
    const fr = far.userData.parts?.rohre, nr = near.userData.parts?.rohre; let rohre = null;   // drehendes Laufbündel: eigenes Mesh
    if (fr) { const eins = (g, r, s) => { g.remove(r); const h = new THREE.Group(), P = r.position.clone(); h.add(r); r.position.set(0, 0, 0); const o = weld(mergeToVertexColors(h, s)); h.remove(r); r.position.copy(P); return o; }; rohre = [eins(near, nr), eins(far, fr, 0.6), fr.position.clone()]; }
    const e = { near: weld(mergeToVertexColors(near)), far: weld(mergeToVertexColors(far, 0.6)), ud: far.userData };   // weld: nahe Stufe ~100k -> ~25k Ecken
    if (e.rohre = rohre) for (const [g, r] of [[near, nr], [far, fr]]) g.add(r);
    if (far.userData.parts?.bipodL) { for (const g of [near, far]) stelleZweibein(g.userData.parts, 1, ZB_H); e.zb = [weld(mergeToVertexColors(near)), weld(mergeToVertexColors(far, 0.6))]; }   // zweite Fassung mit ausgeklapptem Zweibein (Soldat liegt)
    lodCache.set(key, e);
  }
  if (!LOD_MAT) LOD_MAT = vertexGunMaterial();
  const { near, far, ud, zb, rohre } = lodCache.get(key);
  const grp = new THREE.LOD();
  for (const [geo, d] of [[near, 0], [far, GUN_LOD_DIST]]) { const m = new THREE.Mesh(geo, LOD_MAT); m.castShadow = true; grp.addLevel(m, d, d ? 0.5 : 0); }
  const mz = new THREE.Object3D(); mz.position.copy(ud.muzzle.position); grp.add(mz);
  grp.userData = { muzzle: mz, grip: ud.grip, fore: ud.fore, foreKind: ud.foreKind, sightY: ud.sightY, magWell: ud.magWell, ejectPort: ud.ejectPort, model, lod: true };
  if (rohre) { grp.userData.rohre = grp.levels.map((l, i) => { const m = new THREE.Mesh(rohre[i], LOD_MAT); m.castShadow = true; m.position.copy(rohre[2]); l.object.add(m); return m; }); }
  if (zb) grp.userData.zweibein = (auf) => { if (!!grp.userData.auf === auf) return; grp.userData.auf = auf; grp.levels[0].object.geometry = auf ? zb[0] : near; grp.levels[1].object.geometry = auf ? zb[1] : far; };
  return grp;
}
