import * as THREE from 'three';

// Prozedurale Animationsabläufe (Keyframes über normierte Zeit t = 0..1) für die Ego-Waffe.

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
  o.shell = null; o.loader = null; o.ejectAll = false;
  o.rocketVis = undefined; o.rocketOff = null; o.tubeThrow = false; o.lhR = 0; o.lhRw = 1;
  return o;
}

/** Magazinwechsel – je Waffenfamilie mit dem Handgriff des echten Vorbilds:
 *  AR (M4, M110): Magazin fällt frei, neues einsetzen und mit dem Handballen festklopfen; leer: Daumen auf den Verschlussfang links.
 *  AK: altes Magazin mit dem neuen nach vorn herausdrücken, neues vorn einhaken und nach hinten einrasten („rock in“); leer: linke Hand
 *      unter der Waffe durch an den Spannhebel rechts, durchziehen, loslassen.
 *  HK (G3, MP5): erst Spannhebel zurück und oben einrasten, Magazin wechseln, dann Hebel mit der flachen Hand herunterschlagen („HK-Slap“).
 *  Bullpup (AUG): Magazin hinter dem Griff, Waffe weit zur Seite gedreht; leer: Spannhebel links.
 *  Barrett (M82): schweres Magazin mit beiden Händen; leer: Spannhebel rechts mit Nachdruck durchziehen.
 *  Repetierer (AWM): Magazin tauschen, Repetieren übernimmt der Kammerstängel. */
export function magReload(t, c, o) {
  const m = c.model, ud = c.ud, mw = ud.magWell, fore = ud.fore, P = ud.parts;
  if (m === 'ak') return akReload(t, c, o);
  if ((m === 'battle' || m === 'smg') && P.charge) return hkReload(t, c, o);
  const heavy = m === 'amr' ? 1 : 0, bull = m === 'bullpup' ? 1 : 0, k = m === 'sniper' ? 0.7 : heavy ? 0.6 : 1;
  // Waffe zur Seite kippen und anheben: Magazinschacht zeigt zum Schützen (beim Bullpup weiter nach hinten unten)
  const hold = (v, ks) => key(t, [[0, 0], [0.12, v], ...ks, [c.empty ? 0.9 : 0.84, v * 0.15], [1, 0]]);
  o.px = hold(-0.085 + bull * 0.02, [[0.8, -0.085 + bull * 0.02]]) * k;
  o.py = key(t, [[0, 0], [0.12, 0.075 - bull * 0.02], [0.6, 0.075 - bull * 0.02], [0.64, 0.09], [0.68, 0.075], [0.86, 0.04], [1, 0]]);
  o.pz = hold(0.05 - bull * 0.04, [[0.8, 0.05 - bull * 0.04]]);
  o.rx = hold(0.3 + bull * 0.1, [[0.8, 0.3 + bull * 0.1]]) * k;
  o.ry = hold(0.08 + bull * 0.2, [[0.8, 0.08 + bull * 0.2]]);
  o.rz = key(t, [[0, 0], [0.12, 0.36], [0.62, 0.36], [0.64, 0.4], [0.7, 0.36], [0.8, 0.36], [0.95, 0.03], [1, 0]]) * k;
  // altes Magazin fällt (Schwerkraft), neues kommt aus der Magazintasche
  o.magOut = t > 0.17 && t < 0.42;
  if (o.magOut) { const s = (t - 0.17) * c.dur; o.magDrop = 4.9 * s * s + 0.02; }
  o.newMag = t >= 0.42;
  o.magIn = key(t, [[0.42, -0.32], [0.58, -0.04], [0.62, -0.012], [0.64, 0.0], [1, 0]]);
  const bottom = V(mw.x, mw.y - 0.2, mw.z - 0.03), pouch = V(mw.x - 0.05, mw.y - 0.45, mw.z + 0.08);
  // Hand am Magazinboden, Festklopfen mit dem Handballen bei 0.64
  const keys = [[0, fore], [0.1, fore], [0.16, bottom], [0.3, pouch], [0.42, V(mw.x - 0.04, mw.y - 0.5, mw.z + 0.05)],
    [0.58, V(mw.x, mw.y - 0.25, mw.z - 0.03)], [0.61, V(mw.x, mw.y - 0.24, mw.z - 0.03)], [0.635, V(mw.x, mw.y - 0.2, mw.z - 0.03)], [0.66, V(mw.x - 0.01, mw.y - 0.235, mw.z - 0.03)]];
  if (c.empty && (m === 'rifle' || m === 'dmr') && P.bolt) {
    // Verschlussfang: Daumen der linken Hand drückt den Fanghebel links über dem Schacht, der Verschluss schnellt vor
    const bc = V(mw.x - 0.03, mw.y + 0.03, mw.z + 0.02);
    keys.push([0.72, bc], [0.75, V(bc.x + 0.004, bc.y - 0.006, bc.z)], [0.8, V(bc.x - 0.01, bc.y - 0.02, bc.z - 0.02)], [0.94, fore], [1, fore]);
    o.boltZ = key(t, [[0, 0.03], [0.745, 0.03], [0.76, 0], [1, 0]]);
    o.rz += key(t, [[0.745, 0], [0.76, -0.03], [0.82, 0], [1, 0]]); o.py += key(t, [[0.745, 0], [0.76, 0.006], [0.8, 0], [1, 0]]);
  } else if (c.empty && (bull || heavy) && (P.charge || P.bolt)) {
    // Spannhebel durchziehen: AUG links (Hand bleibt links), M82 rechts (Hand greift über die Waffe)
    const part = bull ? P.charge : P.bolt, h = part.userData.home, side = bull ? -0.025 : 0.03, pull = bull ? 0.075 : 0.11;
    const grab = V(h.x + side, h.y + 0.012, h.z + 0.01);
    keys.push([0.72, grab], [0.8, V(grab.x, grab.y, grab.z + pull)], [0.82, V(grab.x + side * 0.6, grab.y + 0.02, grab.z + pull)], [0.94, fore], [1, fore]);
    const pz = key(t, [[0.72, 0], [0.8, pull], [0.815, 0], [1, 0]]);
    if (bull) { o.charge = pz; o.boltZ = Math.max(pz * 0.95, key(t, [[0, 0.03], [0.72, 0.03], [0.8, 0], [1, 0]]) * (pz > 0 ? 0 : 1)); }
    else o.boltZ = Math.max(pz, t < 0.72 ? 0.03 : 0);
    o.rz += key(t, [[0.66, 0], [0.74, bull ? 0.05 : -0.5], [0.84, bull ? 0.05 : -0.5], [0.95, 0]]) * k;
    o.rx += key(t, [[0.8, 0], [0.815, -0.03], [0.86, 0]]);
  } else if (c.empty && m === 'sniper') {
    keys.push([0.8, fore], [1, fore]);
  } else if (c.empty && P.charge) {
    const ch = P.charge.userData.home;
    keys.push([0.72, V(ch.x - 0.02, ch.y + 0.01, ch.z + 0.02)], [0.8, V(ch.x - 0.02, ch.y + 0.01, ch.z + 0.07)], [0.86, V(ch.x - 0.02, ch.y + 0.015, ch.z + 0.03)], [0.96, fore], [1, fore]);
    o.charge = key(t, [[0.72, 0], [0.8, 0.055], [0.83, 0], [1, 0]]);
    o.boltZ = key(t, [[0, 0.03], [0.8, 0.035], [0.83, 0], [1, 0]]);
  } else keys.push([0.86, fore], [1, fore]);
  if (heavy) for (const q of keys) if (q[0] > 0.12 && q[0] < 0.7) q[1] = q[1].clone().add(V(0, 0.04, 0));   // schweres Magazin: Hand bleibt näher an der Waffe
  o.lh = lerpV(new THREE.Vector3(), keys, t);
}

/** AK: Magazin „einrocken“, Spannhebel rechts */
function akReload(t, c, o) {
  const ud = c.ud, mw = ud.magWell, fore = ud.fore, b = ud.parts.bolt && ud.parts.bolt.userData.home;
  o.px = key(t, [[0, 0], [0.12, -0.07], [0.66, -0.07], [c.empty ? 0.72 : 0.84, c.empty ? -0.02 : -0.01], [1, 0]]);
  o.py = key(t, [[0, 0], [0.12, 0.07], [0.6, 0.07], [0.64, 0.078], [0.7, 0.07], [0.86, 0.035], [1, 0]]);
  o.pz = key(t, [[0, 0], [0.12, 0.05], [0.8, 0.05], [1, 0]]);
  o.rx = key(t, [[0, 0], [0.12, 0.26], [0.66, 0.26], [0.9, 0.04], [1, 0]]);
  o.ry = key(t, [[0, 0], [0.12, 0.06], [0.66, 0.06], [1, 0]]);
  // erst nach rechts gekippt (Schacht zum Schützen), bei leerer Waffe dann nach links gerollt: Spannhebel rechts liegt oben
  o.rz = key(t, [[0, 0], [0.12, 0.34], [0.64, 0.34], ...(c.empty ? [[0.72, -0.42], [0.86, -0.42], [0.96, 0]] : [[0.9, 0.03]]), [1, 0]]);
  // altes Magazin: mit dem neuen nach vorn herausgedrückt (dreht um die vordere Nase), dann fallen gelassen
  o.magOut = t > 0.2 && t < 0.44;
  if (o.magOut) { const s = (t - 0.2) * c.dur; o.magDrop = 4.9 * s * s + 0.01; }
  o.magRot = t < 0.2 ? key(t, [[0.12, 0], [0.19, 0.45]]) : t < 0.44 ? 0.45 : key(t, [[0.44, 0.55], [0.56, 0.5], [0.6, 0.42], [0.66, 0.0], [1, 0]]);
  o.newMag = t >= 0.44;
  o.magIn = key(t, [[0.44, -0.3], [0.56, -0.025], [0.6, -0.012], [0.66, 0.0], [1, 0]]);
  o.magZ = t >= 0.44 ? key(t, [[0.44, -0.03], [0.6, -0.012], [0.66, 0], [1, 0]]) : 0;
  const front = V(mw.x, mw.y - 0.12, mw.z - 0.06), back = V(mw.x - 0.005, mw.y - 0.13, mw.z + 0.02);
  const keys = [[0, fore], [0.1, fore], [0.15, front], [0.19, V(front.x, front.y - 0.02, front.z - 0.03)], [0.3, V(mw.x - 0.05, mw.y - 0.45, mw.z + 0.08)],
    [0.44, V(mw.x - 0.04, mw.y - 0.42, mw.z + 0.02)], [0.56, front], [0.6, V(back.x, back.y + 0.01, back.z - 0.02)], [0.66, back]];
  if (c.empty && b) {
    // unter dem Gehäuse durch an den Spannhebel (rechts), ganz zurückziehen und loslassen
    const knob = V(b.x + 0.035, b.y + 0.005, b.z + 0.012);
    keys.push([0.7, V(0.01, mw.y - 0.06, mw.z - 0.02)], [0.75, knob], [0.8, V(knob.x, knob.y, knob.z + 0.115)], [0.83, V(knob.x + 0.02, knob.y - 0.01, knob.z + 0.13)], [0.95, fore], [1, fore]);
    o.boltZ = key(t, [[0.75, 0], [0.8, 0.115], [0.815, 0], [1, 0]]);
    o.rx += key(t, [[0.81, 0], [0.825, -0.035], [0.88, 0]]);
  } else keys.push([0.84, fore], [1, fore]);
  o.lh = lerpV(new THREE.Vector3(), keys, t);
}

/** HK (G3, MP5): Spannhebel zurück und einrasten, Magazin wechseln, Hebel herunterschlagen */
function hkReload(t, c, o) {
  const ud = c.ud, mw = ud.magWell, fore = ud.fore, ch = ud.parts.charge.userData.home;
  const tube = V(ch.x - 0.022, ch.y + 0.006, ch.z), pull = c.model === 'battle' ? 0.085 : 0.07;
  o.px = key(t, [[0, 0], [0.1, -0.03], [0.22, -0.08], [0.78, -0.08], [0.94, 0], [1, 0]]);
  o.py = key(t, [[0, 0], [0.1, 0.03], [0.22, 0.07], [0.62, 0.07], [0.655, 0.085], [0.69, 0.07], [0.8, 0.07], [0.82, 0.062], [0.92, 0.03], [1, 0]]);
  o.pz = key(t, [[0, 0], [0.22, 0.05], [0.84, 0.05], [1, 0]]);
  o.rx = key(t, [[0, 0], [0.1, 0.1], [0.22, 0.3], [0.78, 0.3], [0.8, 0.27], [0.83, 0.32], [0.95, 0], [1, 0]]);
  o.ry = key(t, [[0, 0], [0.1, -0.12], [0.2, 0.08], [0.72, 0.08], [0.78, -0.1], [0.84, -0.1], [0.95, 0], [1, 0]]);
  o.rz = key(t, [[0, 0], [0.1, -0.25], [0.18, 0.3], [0.7, 0.3], [0.78, -0.2], [0.86, -0.2], [0.97, 0], [1, 0]]);
  // Spannhebel: zurück (0.06–0.12), in die Raste gedreht (bleibt offen), beim Schlag (0.8) vor
  o.charge = key(t, [[0.05, 0], [0.12, pull], [0.15, pull - 0.008], [0.8, pull - 0.008], [0.805, 0], [1, 0]]);
  o.chargeRot = key(t, [[0.12, 0], [0.15, 0.5], [0.79, 0.5], [0.8, 0], [1, 0]]);
  o.boltZ = key(t, [[0.05, c.empty ? 0.03 : 0], [0.12, pull], [0.15, pull - 0.008], [0.8, pull - 0.008], [0.808, 0], [1, 0]]);
  o.magOut = t > 0.28 && t < 0.48;
  if (o.magOut) { const s = (t - 0.28) * c.dur; o.magDrop = 4.9 * s * s + 0.02; }
  o.newMag = t >= 0.48;
  o.magIn = key(t, [[0.48, -0.3], [0.62, -0.03], [0.65, 0.0], [1, 0]]);
  const bottom = V(mw.x, mw.y - 0.18, mw.z - 0.02);
  o.lh = lerpV(new THREE.Vector3(), [[0, fore], [0.05, tube], [0.12, V(tube.x, tube.y, tube.z + pull)], [0.15, V(tube.x - 0.005, tube.y + 0.02, tube.z + pull)],
    [0.22, bottom], [0.27, V(mw.x - 0.01, mw.y - 0.14, mw.z)], [0.36, V(mw.x - 0.05, mw.y - 0.45, mw.z + 0.08)], [0.48, V(mw.x - 0.04, mw.y - 0.48, mw.z + 0.05)],
    [0.62, V(mw.x, mw.y - 0.22, mw.z - 0.02)], [0.66, V(mw.x - 0.01, mw.y - 0.21, mw.z - 0.02)],
    // ausholen über dem Hebel, flach draufschlagen
    [0.76, V(tube.x - 0.035, tube.y + 0.07, tube.z + pull - 0.02)], [0.8, V(tube.x - 0.01, tube.y + 0.012, tube.z + pull * 0.4)], [0.84, V(tube.x - 0.02, tube.y + 0.01, tube.z - 0.04)],
    [0.95, fore], [1, fore]], t);
}

/** Pistole: Magazin raus/rein; leer: Schlitten von oben greifen, kurz zurückziehen und vorschnellen lassen („Überhandgriff“) */
export function pistolReload(t, c, o) {
  o.py = key(t, [[0, 0], [0.12, 0.04], [0.62, 0.04], [0.65, 0.05], [0.7, 0.04], [0.82, 0.04], [1, 0]]);
  o.rx = key(t, [[0, 0], [0.12, 0.32], [0.66, 0.32], [0.84, c.empty ? 0.12 : 0.32], [1, 0]]);
  o.rz = key(t, [[0, 0], [0.12, 0.35], [0.66, 0.35], [0.74, c.empty ? -0.25 : 0.35], [0.84, c.empty ? -0.25 : 0.3], [1, 0]]);
  o.px = key(t, [[0, 0], [0.12, -0.03], [0.8, -0.03], [1, 0]]);
  const mw = c.ud.magWell, fore = c.ud.fore, sl = c.ud.parts.slide;
  o.magOut = t > 0.14 && t < 0.4; if (o.magOut) { const s = (t - 0.14) * c.dur; o.magDrop = 4.9 * s * s + 0.02; }
  o.newMag = t >= 0.4; o.magIn = key(t, [[0.4, -0.3], [0.58, -0.02], [0.62, -0.006], [0.64, 0], [1, 0]]);
  const keys = [[0, fore], [0.12, V(-0.02, -0.12, 0.03)], [0.3, V(-0.06, -0.45, 0.1)], [0.42, V(-0.05, -0.45, 0.08)],
    [0.58, V(mw.x - 0.01, mw.y - 0.12, mw.z)], [0.62, V(mw.x - 0.01, mw.y - 0.115, mw.z)], [0.645, V(mw.x - 0.01, mw.y - 0.1, mw.z)]];
  if (c.empty && sl) {
    const h = sl.userData.home, grip = V(h.x - 0.005, h.y + 0.028, h.z + 0.045);
    keys.push([0.72, grip], [0.78, V(grip.x, grip.y, grip.z + 0.035)], [0.8, V(grip.x - 0.03, grip.y + 0.03, grip.z + 0.06)], [0.9, fore], [1, fore]);
    o.slide = key(t, [[0, 0.028], [0.72, 0.028], [0.78, 0.034], [0.79, 0], [1, 0]]);
    o.rx += key(t, [[0.785, 0], [0.8, -0.04], [0.86, 0]]);
  } else { keys.push([0.74, fore], [0.85, fore], [1, fore]); o.slide = 0; }
  o.lh = lerpV(new THREE.Vector3(), keys, t);
}

/** Gurtwechsel am Maschinengewehr: Deckel auf, Kasten tauschen, Gurt einlegen, Deckel zu */
export function lmgReload(t, c, o) {
  o.px = key(t, [[0, 0], [0.1, -0.03], [0.9, -0.03], [1, 0]]);
  o.py = key(t, [[0, 0], [0.1, 0.04], [0.9, 0.04], [1, 0]]);
  o.rx = key(t, [[0, 0], [0.1, 0.12], [0.9, 0.12], [1, 0]]);
  o.rz = key(t, [[0, 0], [0.1, 0.38], [0.9, 0.38], [1, 0]]);
  o.cover = key(t, [[0.08, 0], [0.2, -1.15], [0.74, -1.15], [0.84, 0], [1, 0]]);
  const mw = c.ud.magWell, fore = c.ud.fore;
  const cov = c.ud.parts.cover.userData.home;
  o.magOut = t > 0.24 && t < 0.42; if (o.magOut) { const s = (t - 0.24) * c.dur; o.magDrop = 4.9 * s * s + 0.02; }
  o.newMag = t >= 0.42; o.magIn = key(t, [[0.42, -0.35], [0.6, 0.0], [1, 0]]);
  o.lh = lerpV(new THREE.Vector3(), [[0, fore], [0.08, fore], [0.15, V(cov.x - 0.02, cov.y + 0.03, cov.z + 0.24)], [0.22, V(cov.x - 0.03, cov.y + 0.12, cov.z + 0.1)],
    [0.3, V(mw.x - 0.02, mw.y - 0.06, mw.z)], [0.42, V(mw.x - 0.05, mw.y - 0.5, mw.z + 0.08)], [0.6, V(mw.x - 0.02, mw.y - 0.07, mw.z)],
    [0.68, V(-0.02, 0.1, -0.12)], [0.76, V(cov.x - 0.03, cov.y + 0.12, cov.z + 0.1)], [0.84, V(cov.x - 0.02, cov.y + 0.03, cov.z + 0.22)], [0.95, fore], [1, fore]], t);
}

/** Revolver: Trommel ausschwenken, Hülsen auswerfen, Schnelllader, Trommel schließen */
export function revolverReload(t, c, o) {
  o.rx = key(t, [[0, 0], [0.12, 0.55], [0.3, 0.75], [0.36, 0.2], [0.7, 0.2], [0.85, 0.05], [1, 0]]);
  o.py = key(t, [[0, 0], [0.12, 0.05], [0.8, 0.05], [1, 0]]);
  o.px = key(t, [[0, 0], [0.12, -0.04], [0.8, -0.04], [1, 0]]);
  o.rz = key(t, [[0, 0], [0.12, 0.3], [0.8, 0.3], [1, 0]]);
  o.drum = key(t, [[0.06, 0], [0.16, 1], [0.72, 1], [0.8, 0], [1, 0]]);
  o.ejectAll = t > 0.24 && t < 0.3;
  const mw = c.ud.magWell, fore = c.ud.fore;
  const loaderAt = V(mw.x - 0.03, mw.y - 0.012, mw.z + 0.0);
  o.loader = t > 0.36 && t < 0.66 ? lerpV(new THREE.Vector3(), [[0.36, V(-0.12, -0.35, 0.1)], [0.55, V(loaderAt.x, loaderAt.y, loaderAt.z - 0.06)], [0.62, V(loaderAt.x, loaderAt.y, loaderAt.z - 0.035)], [0.66, V(loaderAt.x, loaderAt.y, loaderAt.z - 0.035)]], t) : null;
  o.lh = lerpV(new THREE.Vector3(), [[0, fore], [0.08, V(-0.03, 0.0, -0.02)], [0.3, V(-0.04, 0.0, -0.02)], [0.36, V(-0.12, -0.38, 0.1)],
    [0.55, V(loaderAt.x - 0.01, loaderAt.y - 0.02, loaderAt.z + 0.0)], [0.66, V(loaderAt.x - 0.01, loaderAt.y - 0.02, loaderAt.z + 0.02)], [0.74, V(-0.035, 0.0, -0.02)], [0.85, fore], [1, fore]], t);
}

/** Schrotflinte: eine Patrone pro Zyklus in die Ladeöffnung drücken */
export function shellReload(t, c, o) {
  o.rz = -0.55 * c.blend; o.rx = 0.12 * c.blend; o.py = 0.03 * c.blend; o.px = -0.03 * c.blend;
  const mw = c.ud.magWell;
  const port = V(mw.x, mw.y - 0.012, mw.z + 0.01);
  o.shell = t < 0.68 ? lerpV(new THREE.Vector3(), [[0, V(-0.1, -0.35, 0.05)], [0.3, V(port.x - 0.01, port.y - 0.05, port.z + 0.02)], [0.5, V(port.x, port.y - 0.012, port.z)], [0.68, V(port.x, port.y + 0.003, port.z - 0.045)]], t) : null;
  const grab = o.shell ? o.shell.clone().add(V(-0.012, -0.02, 0.03)) : V(-0.08, -0.33, 0.08);
  o.lh = t < 0.68 ? grab : lerpV(new THREE.Vector3(), [[0.68, grab], [1, V(-0.1, -0.35, 0.05)]], t);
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
  const ud = c.ud, fore = ud.fore, Y = ud.tubeY || 0.07;
  o.rx = key(t, [[0, 0], [0.12, 0.3], [0.4, 0.34], [0.56, 0.24], [0.76, 0.22], [0.9, 0.04], [1, 0]]);
  o.ry = key(t, [[0, 0], [0.12, 0.28], [0.8, 0.28], [1, 0]]);
  o.rz = key(t, [[0, 0], [0.12, -0.16], [0.78, -0.16], [0.95, 0], [1, 0]]);
  o.px = key(t, [[0, 0], [0.12, 0.03], [0.8, 0.03], [1, 0]]);
  o.py = key(t, [[0, 0], [0.12, -0.08], [0.78, -0.08], [0.92, -0.01], [1, 0]]);
  o.pz = key(t, [[0, 0], [0.12, 0.07], [0.8, 0.07], [1, 0]]);
  // Lage der Rakete gegenüber ihrem Sitz im Rohr; die Hand fasst den Gefechtskopf (0,80 m vor dem Heck) von unten
  const off = lerpV(new THREE.Vector3(), [[0.4, V(-0.32, -0.42, 0.95)], [0.54, V(-0.02, 0.05, -0.34)], [0.62, V(0, 0.004, -0.3)], [0.71, V(0, 0, -0.004)], [0.73, V(0, 0, 0)]], t);
  const hold = (v) => V(v.x, Y - 0.05 + v.y, -0.8 + v.z);
  o.rocketVis = t >= 0.4; o.rocketOff = t >= 0.4 ? off : null;
  const keys = [[0, fore], [0.12, fore], [0.24, V(-0.16, -0.16, 0.22)], [0.38, V(-0.32, -0.42, 0.18)], [0.4, hold(V(-0.32, -0.42, 0.95))]];
  for (const q of [0.47, 0.54, 0.58, 0.62, 0.66, 0.71, 0.73]) keys.push([q, hold(lerpV(new THREE.Vector3(), [[0.4, V(-0.32, -0.42, 0.95)], [0.54, V(-0.02, 0.05, -0.34)], [0.62, V(0, 0.004, -0.3)], [0.71, V(0, 0, -0.004)], [0.73, V(0, 0, 0)]], q))]);
  keys.push([0.86, fore], [1, fore]);
  o.lh = lerpV(new THREE.Vector3(), keys, t);
  o.lhR = 0.044; o.lhRw = key(t, [[0.36, 0], [0.42, 1], [0.72, 1], [0.78, 0]]);   // Hand um den dicken Gefechtskopf
}

/** Einwegrohr: das leere Rohr nach rechts unten wegwerfen, ein neues vom Rücken holen, anlegen und spannen */
export function tubeReload(t, c, o) {
  o.py = key(t, [[0, 0], [0.22, -0.5], [0.58, -0.5], [0.86, -0.01], [1, 0]]);
  o.rx = key(t, [[0, 0], [0.22, -0.8], [0.58, -0.8], [0.86, 0.03], [1, 0]]);
  o.rz = key(t, [[0, 0], [0.22, -0.6], [0.4, 0.4], [0.58, 0.4], [0.86, 0], [1, 0]]);
  o.px = key(t, [[0, 0], [0.22, 0.12], [0.4, -0.08], [0.58, -0.08], [0.86, 0], [1, 0]]);
  o.tubeThrow = t > 0.2 && t < 0.3;
  o.charge = key(t, [[0.84, 0], [0.9, 0.022], [0.94, 0], [1, 0]]);   // Spannhebel
}
