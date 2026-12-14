import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, mergeToVertexColors, vertexGunMaterial } from './kit.js';
import { buildLMG, buildSniper, buildAMR, buildBullpup } from './long.js';
import { buildRifle, buildDMR } from './ar.js';
import { buildShotgun, buildPistol, buildRevolver, buildGrenade } from './others.js';
import { buildBattle, buildSMG } from './hk.js';
import { buildAK } from './extra.js';
import { buildHeavyPistol, buildAutoPistol, buildModular } from './newguns.js';
import { buildRPG, buildLAW, buildKnife } from './launchers.js';
import { fitAttachments } from './attach.js';
import { bakeAO } from './bake.js';
import { weld } from '../../core/weld.js';

const BUILDERS = { rifle: buildRifle, dmr: buildDMR, lmg: buildLMG, sniper: buildSniper, smg: buildSMG, shotgun: buildShotgun, pistol: buildPistol, revolver: buildRevolver,
  ak: buildAK, bullpup: buildBullpup, battle: buildBattle, amr: buildAMR, heavypistol: buildHeavyPistol, autopistol: buildAutoPistol, modular: buildModular, rpg: buildRPG, law: buildLAW, knife: buildKnife };

/** Detailliertes Modell (Ego-Ansicht, Inventarbilder) mit beweglichen Teilen */
export function buildGunModel(model, detailed = true, merge = true, att = null, bake = true) {
  const g = new THREE.Group();
  const k = new Kit(g, detailed);
  k.att = att || {};
  BUILDERS[model](k);
  fitAttachments(k, k.att);
  g.userData.model = model;
  if (detailed && merge) mergeStatic(g);
  if (detailed && typeof document !== 'undefined') bakeAO(g, model + ':' + ['optic', 'muzzle', 'under', 'side'].map((s) => k.att[s] || '').join('.') + (merge ? '' : ':u'), 72, !bake);   // bake=false: nur vorhandenes Ergebnis übernehmen (Soldaten: kein Ruckler beim Erzeugen)
  return g;
}

/** Fasst die festen Teile (direkte Meshes der Wurzel bzw. jeder beweglichen Baugruppe) pro Material zusammen:
 *  aus einigen hundert Einzelteilen werden wenige Draw-Calls, die beweglichen Baugruppen bleiben getrennt. */
function mergeStatic(root) {
  for (const grp of [root, ...Object.values(root.userData.parts)]) {
    const buckets = new Map();
    for (const m of grp.children) {
      if (!m.isMesh || m.material.transparent || Array.isArray(m.material) || m.userData.retDot) continue;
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
let LOD_MAT = null;
export const GUN_LOD_DIST = 9;   // m: näher -> volles Detailmodell (mit gebackener Verdeckung), weiter -> geglättete grobe Stufe
/** Modell für Soldaten in der 3. Person und liegende Waffen: THREE.LOD aus Detailmodell (nah) und grober, geglätteter Stufe (fern),
 *  jeweils ein einziges Mesh mit Farbe/Rauheit/Metall/Verdeckung je Eckpunkt */
export function buildGunLOD(model, att = null) {
  const key = model + ':' + (att ? ['optic', 'muzzle', 'under', 'side'].map((s) => att[s] || '').join('.') : '');
  if (!lodCache.has(key)) {
    const far = buildGunModel(model, false, true, att), near = buildGunModel(model, true, true, att, false);
    lodCache.set(key, { near: weld(mergeToVertexColors(near)), far: weld(mergeToVertexColors(far, 0.6)), ud: far.userData });   // weld: nahe Stufe ~100k -> ~25k Ecken
  }
  if (!LOD_MAT) LOD_MAT = vertexGunMaterial();
  const { near, far, ud } = lodCache.get(key);
  const grp = new THREE.LOD();
  for (const [geo, d] of [[near, 0], [far, GUN_LOD_DIST]]) { const m = new THREE.Mesh(geo, LOD_MAT); m.castShadow = true; grp.addLevel(m, d, d ? 0.5 : 0); }
  const mz = new THREE.Object3D(); mz.position.copy(ud.muzzle.position); grp.add(mz);
  grp.userData = { muzzle: mz, grip: ud.grip, fore: ud.fore, sightY: ud.sightY, magWell: ud.magWell, ejectPort: ud.ejectPort, model, lod: true };
  return grp;
}
