import * as THREE from 'three';

// Prozedurale Animationsabläufe (Keyframes über normierte Zeit t = 0..1) für die Ego-Waffe: Repetieren, Pumpen, Raketenwerfer.
// Magazinwechsel, Revolver, Flinte, Einwegrohr: nachladen.js

/** Interpolation zwischen Keyframes [[t, wert], ...] mit weicher Kurve */
export function key(t, ks) {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    if (t < ks[i][0]) {
      const a = ks[i - 1], b = ks[i], u = (t - a[0]) / (b[0] - a[0]), s = u * u * (3 - 2 * u);
      return a[1] + (b[1] - a[1]) * s;
    }
  }
  return ks[ks.length - 1][1];
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function lerpV(out, keys, t) {
  // keys: [[t, Vector3], ...]
  if (t <= keys[0][0]) return out.copy(keys[0][1]);
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const a = keys[i - 1], b = keys[i], u = (t - a[0]) / (b[0] - a[0]), s = u * u * (3 - 2 * u);
    return out.copy(a[1]).lerp(b[1], s);
  }
  return out.copy(keys[keys.length - 1][1]);
}

export function resetPose(o) {
  o.px = o.py = o.pz = o.rx = o.ry = o.rz = 0;
  o.lh = null; o.rh = null; o.lhGrab = null;
  o.magDrop = 0; o.magIn = 1; o.magOut = false; o.newMag = false; o.magRot = 0; o.magZ = 0; o.chargeRot = 0;
  o.cover = 0; o.pump = 0; o.boltZ = 0; o.boltRot = 0; o.slide = 0; o.drum = 0; o.charge = 0;
  o.shell = null; o.shellR = null; o.loader = null; o.ejectAll = false;
  o.hand = null; o.handR = null; o.mag = null; o.magVis = true; o.magAb = false;
  o.rocketVis = undefined; o.rocketOff = null; o.tubeThrow = false; o.lhR = 0; o.lhRw = 1;
  return o;
}

/** Repetieren: Kammerstengel hoch, zurück, vor, runter */
export function boltCycle(c, o, ud) {
  o.boltRot = key(c, [[0, 0], [0.1, 0], [0.25, 1.15], [0.7, 1.15], [0.84, 0], [1, 0]]);
  o.boltZ = key(c, [[0, 0], [0.25, 0], [0.42, 0.085], [0.55, 0.085], [0.7, 0], [1, 0]]);
  o.rz += key(c, [[0, 0], [0.15, 0.22], [0.8, 0.22], [1, 0]]);
  o.py += key(c, [[0, 0], [0.15, -0.015], [0.8, -0.015], [1, 0]]);
  const b = ud.parts.bolt.userData.home;
  const knob = V(b.x + 0.06, b.y - 0.02, b.z + 0.03);
  o.rh = key(c, [[0, 0], [0.1, 1], [0.85, 1], [1, 0]]) > 0.01 ? V(knob.x + Math.cos(o.boltRot) * 0.0, knob.y + o.boltRot * 0.035, knob.z + o.boltZ) : null;
  o.rhBlend = key(c, [[0, 0], [0.12, 1], [0.82, 1], [1, 0]]);
}

/** Pumpen nach dem Schuss */
export function pumpCycle(c, o) {
  o.pump = key(c, [[0, 0], [0.12, 0], [0.42, 0.095], [0.72, 0], [1, 0]]);
  o.rz += key(c, [[0, 0], [0.2, 0.08], [0.7, 0.08], [1, 0]]);
  o.py += key(c, [[0, 0], [0.4, -0.012], [1, 0]]);
}

/** Raketenwerfer nachladen (von vorn): Rohr von der Schulter nehmen, Mündung hoch und nach links, linke Hand holt die Rakete
 *  aus der Tragetasche auf dem Rücken, setzt das Heck vor der Mündung an und schiebt sie ein, dann zurück an den Vordergriff */
export function launcherReload(t, c, o) {
  const ud = c.ud, fore = ud.fore, Y = ud.tubeY || 0.07, HZ = ud.rocketHand ?? -0.43, ZT = 0.15 - HZ;   // HZ: Griffstelle am Gefechtskopf, ZT: Weg bis zur Tragetasche
  o.rx = key(t, [[0, 0], [0.12, 0.3], [0.4, 0.34], [0.56, 0.24], [0.76, 0.22], [0.9, 0.04], [1, 0]]);
  o.ry = key(t, [[0, 0], [0.12, 0.28], [0.8, 0.28], [1, 0]]);
  o.rz = key(t, [[0, 0], [0.12, -0.16], [0.78, -0.16], [0.95, 0], [1, 0]]);
  o.px = key(t, [[0, 0], [0.12, 0.03], [0.8, 0.03], [1, 0]]);
  o.py = key(t, [[0, 0], [0.12, -0.08], [0.78, -0.08], [0.92, -0.01], [1, 0]]);
  o.pz = key(t, [[0, 0], [0.12, 0.07], [0.8, 0.07], [1, 0]]);
  // Lage der Rakete gegenüber ihrem Sitz im Rohr; die Hand fasst den Gefechtskopf (ud.rocketHand) von unten
  const off = lerpV(new THREE.Vector3(), [[0.4, V(-0.32, -0.42, ZT)], [0.54, V(-0.02, 0.05, -0.34)], [0.62, V(0, 0.004, -0.3)], [0.71, V(0, 0, -0.004)], [0.73, V(0, 0, 0)]], t);
  const hold = (v) => V(v.x, Y - 0.05 + v.y, HZ + v.z);
  o.rocketVis = t >= 0.4; o.rocketOff = t >= 0.4 ? off : null;
  const keys = [[0, fore], [0.12, fore], [0.24, V(-0.16, -0.16, 0.22)], [0.38, V(-0.32, -0.42, 0.18)], [0.4, hold(V(-0.32, -0.42, ZT))]];
  for (const q of [0.47, 0.54, 0.58, 0.62, 0.66, 0.71, 0.73]) keys.push([q, hold(lerpV(new THREE.Vector3(), [[0.4, V(-0.32, -0.42, ZT)], [0.54, V(-0.02, 0.05, -0.34)], [0.62, V(0, 0.004, -0.3)], [0.71, V(0, 0, -0.004)], [0.73, V(0, 0, 0)]], q))]);
  keys.push([0.86, fore], [1, fore]);
  o.lh = lerpV(new THREE.Vector3(), keys, t);
  o.lhR = 0.044; o.lhRw = key(t, [[0.36, 0], [0.42, 1], [0.72, 1], [0.78, 0]]);   // Hand um den dicken Gefechtskopf
}
