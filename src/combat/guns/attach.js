import * as THREE from 'three';
import { basic } from './kit.js';
import { bipod } from './rifles.js';
import { holo, aimpoint, micro, compactScope, rmr, reflex, riflescope } from './optics.js';
import { lensMaterial } from './sights.js';

// Aufsätze als 3D-Modelle, montiert an den Aufnahmen, die jedes Waffenmodell in userData.mounts angibt:
//   top    {p, y (Oberkante Schiene), z0, z1, kind: 'rail'|'side'|'claw'|'saddle'|'slide', x?}
//   muzzle {p?, y, z (Ende Lauf/Gewindeansatz), r (Laufradius), cal: '556'|'762'|'9'|'338'|'545'}
//   under  {p, y (Unterkante Schiene), z0, z1}
//   side   {p, x (Außenkante Schiene rechts), y, z0, z1}
// Die Körper sind verschmolzen modelliert: Optiken in optics.js (tools/formen/optik.mjs), alles Übrige hier (tools/formen/anbau.mjs).

/** Form aus tools/formen/anbau.mjs an die Stelle (x, y, z) setzen */
const A = (k, p) => (key, part, x, y, z) => k.form(p, key, 'anbau', part, x, y, z);

/** Klappvisier hinten (Lochblende zwischen zwei Wangen, Entfernungsrad rechts) und vorn (Pfosten zwischen Schutzohren).
 *  up = aufgeklappt (ohne Optik), sonst flach eingeklappt. sy = Visierlinie (Mitte Lochblende = Pfostenspitze). */
export function buis(k, p, zRear, zFront, railTop, sy, up = true, key = 'anod', frontTop = railTop) {
  const F = A(k, p), dy = sy - 0.029, blatt = (z, f) => { const g = new THREE.Group(); g.position.set(0, dy, z); if (!up) g.rotation.x = -Math.PI / 2 + 0.06; p.add(g); f(g); };
  F(key, 'visier_h', 0, railTop, zRear); F(key, 'visier_hr', 0, railTop, zRear);
  if (k.d) for (let i = 0; i < 5; i++) k.mark(p, String(6 - i), 'l', -0.01462, railTop + 0.0066 + Math.cos(i * 0.55 - 1.1) * 0.0053, zRear - 0.001 + Math.sin(i * 0.55 - 1.1) * 0.0053, 0.0013, 'light');
  blatt(zRear + 0.004, (g) => A(k, g)(key, 'visier_hb', 0, 0, 0));
  if (zFront == null || !up) return;   // mit Optik ist das vordere Klappvisier abgenommen (stünde sonst unten im Visierfenster)
  F(key, 'visier_v', 0, frontTop, zFront); F(key, 'visier_vs', 0, frontTop, zFront);
  blatt(zFront + 0.006, (g) => { A(k, g)(key, 'visier_vb', 0, 0, 0); A(k, g)('steel', 'visier_vk', 0, 0, 0); });
}

/** Schalldämpfer nach Kaliber [Radius, Länge, Überlappung mit dem Lauf]: gelocht (5,56), geflutet (7,62), gerippt (5,45), glatt (9 mm), zweiteilig (.338) */
const SD = { '556': [0.0192, 0.168, 0.05], '762': [0.0195, 0.195, 0.055], '545': [0.0175, 0.19, 0.04], '9': [0.0175, 0.19, 0.012], '338': [0.0225, 0.24, 0.09] };
function suppressor(k, p, m) {
  const cal = SD[m.cal] ? m.cal : '556', [R, L, over] = SD[cal], z0 = m.z + over - L, y = m.y;
  A(k, p)(cal === '9' ? 'blk' : 'nitride', 'sd' + cal, 0, y, z0);
  if (k.d) { k.cyl(p, 'dark', cal === '338' ? 0.0059 : 0.0049, 0.001, 0, y, z0 + 0.0112, 14);
    k.mark(p, { 556: 'KAL. 5,56 MM', 762: 'KAL. 7,62 MM', 545: 'KAL. 5,45 MM', 9: 'KAL. 9 MM', 338: 'KAL. .338' }[cal], 'l', -R - 0.0004, y + 0.001, z0 + L - 0.0475, 0.0024, 'light'); }
  return z0;
}

/** Mündungsbremse: zwei große Kammern und drei schräge Bohrungen (AK-Bauart), sonst drei schräge Kammern mit Gasbohrungen oben */
function brake(k, p, m) {
  const ak = m.cal === '545' || m.ak, z0 = m.z - (ak ? 0.082 : 0.057);
  A(k, p)('gun', ak ? 'bremse_ak' : 'bremse', 0, m.y, z0);
  if (!ak) k.cyl(p, 'gun', 0.0099, 0.003, 0, m.y, m.z - 0.0035, 24);   // Sicherungsscheibe auf dem Gewinde
  return z0;
}

/** Senkrechtgriff mit Profilfeldern; gibt die Handposition zurück */
function vgrip(k, p, z, y) {
  A(k, p)('blk', 'griff', 0, y, z); A(k, p)('gun', 'griff_b', 0, y, z);
  return new THREE.Vector3(-0.006, y - 0.05, z + 0.004);
}

/** Winkelgriff: geschwungener Keil an der Schiene; gibt die Handposition zurück */
function agrip(k, p, z, y) {
  A(k, p)('blk', 'winkel', 0, y, z);
  // gehalten wie der Handschutz: Handfläche unten am Handschutz, die Schräge des Keils liegt im Handballen
  return new THREE.Vector3(0, y + 0.004, z + 0.03);
}

/** Größere Magazine (tools/formen/magazine.mjs) an Stelle des Grundmagazins; liefert false, wenn keines gewählt ist.
 *  art: m4 | po | ak | mp | bu | pi, (dy, dz) = Verschiebung vom Waffenmaß in das Magazinteil */
export function magazin(k, mag, art, dy, dz) {
  const a = k.att.mag, F = (key, part, y = dy, z = dz) => k.form(mag, key, 'magazine', part, 0, y, z); if (!a) return false;
  if (a === 'lang') { const [k1, k2] = { m4: ['blk', 'blk'], ak: ['park', 'gun'], mp: ['gun', 'gun'], bu: ['smoke', 'blk'], pi: ['nitride', 'coyotep'] }[art]; F(k1, 'l_' + art); F(k2, 'l_' + art + 'b'); return true; }
  if (art === 'ak') { const [y, z] = [-0.1165, -0.003]; F('gun', 'kessel', y, z); F('park', 'turm_ak', y, z); F('patr', 'oben_ak', y, z); if (k.d) { F('steel', 'schluessel', y, z); F('park', 'riegel', y, z); } return true; }
  const p = art === 'po', y = p ? -0.089 : -0.113, z = p ? -0.002 : 0, t = p ? '_p' : ''; F('blk', 'trommel', y, z); F('blk', 'turm' + t, y, z); F('patr', 'oben' + t, y, z);
  if (k.d) { F('brass', 'patronen', y, z); F('steel', 'metall', y, z); F('gun', 'hebel', y, z); k.mark(mag, '60', 'h', 0.0, y - 0.004, z + 0.0333, 0.011, 'light'); }
  return true;
}

/** Leuchtende Laseröffnung und Lampe (Hohlspiegel, LED, Schutzglas) */
function strahler(k, p, lx, ly, lz, r, ax, ay, az) {
  k.lathe(p, 'refl', [[r, lz + 0.0006], [r * 0.82, lz + 0.0022], [r * 0.55, lz + 0.0044], [0.0016, lz + 0.0063], [0.0001, lz + 0.0063], [0.0001, lz + 0.0072], [r, lz + 0.0072], [r, lz + 0.0006]], lx, ly, 28);
  k.cyl(p, 'warn', 0.0016, 0.0012, lx, ly, lz + 0.0056, 10); k.cyl(p, 'white', 0.001, 0.0006, lx, ly, lz + 0.0047, 10);
  const gl = new THREE.Mesh(new THREE.CircleGeometry(r, 28), lensMaterial([200, 215, 235])); gl.position.set(lx, ly, lz + 0.0004); gl.rotation.y = Math.PI; p.add(gl);
  const e = new THREE.Mesh(new THREE.CircleGeometry(0.0012, 14), basic(0xff2010, 2.2)); e.position.set(ax, ay, az); e.rotation.y = Math.PI; p.add(e);
}

/** Laser-Licht-Modul rechts an der Schiene: flaches Gehäuse mit zwei Köpfen vorn (oben Laser, unten Lampe), Wahlschalter, Taste, Justierschrauben */
function laser(k, p, s) {
  const z = (s.z0 + s.z1) / 2 - 0.01, x = s.x, y = s.y, F = (key, part) => A(k, p)(key, part, x, y, z), out = new THREE.Vector3(x + 0.0093, y + 0.0086, z - 0.036);
  F('fde2', 'laser'); F('gun', 'laser_klaue'); F('fde2', 'laser_rohr'); F('fde2', 'laser_teile');
  if (!k.d) return out;
  F('blk', 'laser_taste'); F('brass', 'laser_schr');
  strahler(k, p, x + 0.0126, y - 0.0086, z - 0.0395, 0.0068, out.x, out.y, z - 0.0352); k.glass(p, 0.0022, x + 0.0159, y + 0.0086, z - 0.0354, -1, 0.0003);
  // Warnschild und Typenschild auf der Außenseite
  k.box(p, 'dark', 0.0002, 0.0088, 0.017, x + 0.0238, y + 0.0098, z + 0.0005); k.mark(p, 'LASER', 'r', x + 0.02395, y + 0.0114, z + 0.0005, 0.0028, 'white'); k.mark(p, 'KLASSE 3R', 'r', x + 0.02395, y + 0.0078, z + 0.0005, 0.0016, 'white');
  k.box(p, 'dark', 0.0002, 0.007, 0.017, x + 0.0238, y - 0.0102, z + 0.0005); k.mark(p, 'LLM-3', 'r', x + 0.02395, y - 0.009, z + 0.0005, 0.0022, 'white'); k.mark(p, 'NICHT IN DEN STRAHL BLICKEN', 'r', x + 0.02395, y - 0.0118, z + 0.0005, 0.0009, 'white');
  return out;
}
/** Pistolenlampe unter dem Staubschutz mit Laser darunter */
function lampe(k, p, s) {
  const z = (s.z0 + s.z1) / 2 - 0.004, y = s.y, F = (key, part) => A(k, p)(key, part, 0, y, z), out = new THREE.Vector3(0, y - 0.0264, z - 0.0218);
  F('blk', 'lampe'); F('gun', 'lampe_kopf'); F('blk', 'lampe_taste');
  if (k.d) { strahler(k, p, 0, y - 0.0126, z - 0.0385, 0.0109, out.x, out.y, out.z); k.mark(p, 'PL-2', 'l', -0.0134, y - 0.0126, z + 0.002, 0.0032, 'light'); k.mark(p, 'PL-2', 'r', 0.0134, y - 0.0126, z + 0.002, 0.0032, 'light'); }
  return out;
}

/** Seitenmontage der AK: Klemme an der linken Gehäuseschiene, Bogen über den Verschlussdeckel, Schiene obenauf */
function akMount(k, p, t) { A(k, p)('anod', 'ak_mont', 0, t.y, t.z0); A(k, p)('gun', 'ak_hebel', 0, t.y, t.z0); }
/** Klauenmontage der Rollenverschluss-Waffen: Brücke mit Durchbrüchen, Schiene obenauf, Spannhebel links */
function clawMount(k, p, t) { const n = t.z1 - t.z0 > 0.18 ? 'klaue_kg' : 'klaue_mp'; A(k, p)('anod', n, 0, t.y, t.z0); A(k, p)('gun', n + '_h', 0, t.y, t.z0); }
/** Sattelschiene der Flinte: Seitenplatten an den Gehäusestiften, Schiene obenauf */
function saddle(k, p, t) { A(k, p)('anod', 'sattel', 0, t.y, t.z0); A(k, p)('steel', 'sattel_s', 0, t.y, t.z0); }

/** Optik-Daten: Höhe der Visierlinie über der Schienen-Oberkante und Baulänge (für die Platzierung) */
const OPTIC_H = { rotpunkt: 0.037, holo: 0.036, mikro: 0.046, kompakt: 0.036, zf: 0.034, zf2: 0.041, pistolenpunkt: 0.0135, reflex: 0.031 };

/** Alle gewählten Aufsätze an das Modell bauen; passt Visierlinie, Mündung und Handposition an */
export function fitAttachments(k, att) {
  const R = k.root, ud = R.userData, M = ud.mounts || {};
  if (!att) return;
  const t = M.top;
  if (att.optic && t) {
    const p = t.p || R;
    let railTop = t.y;
    if (t.kind === 'side') akMount(k, p, t);
    else if (t.kind === 'claw') clawMount(k, p, t);
    else if (t.kind === 'saddle') saddle(k, p, t);
    const o = att.optic, cy = railTop + OPTIC_H[o], zEnd = t.z1, zr = t.zr ?? t.z1;
    // Optiken sitzen hinten auf der Schiene (vor einem Klappvisier), Zielfernrohre mit Augenabstand am Schienenende
    const RV = THREE.Vector3;
    if (o === 'rotpunkt') { const zc = Math.max(t.z0 + 0.04, zr - 0.07); aimpoint(k, p, zc, railTop, cy); ud.reticle = { kind: 'dot', p, c: new RV(0, cy, zc - 0.065), r: 0.0158 }; }
    else if (o === 'holo') { const zc = Math.max(t.z0 + 0.026, zr - 0.04); holo(k, p, zc, railTop, cy); ud.reticle = { kind: 'holo', p, c: new RV(0, cy, zc - 0.022), r: 0.0155 }; }
    else if (o === 'mikro') { const zc = Math.max(t.z0 + 0.022, zr - 0.024); micro(k, p, zc, railTop, cy); ud.reticle = { kind: 'dot', p, c: new RV(0, cy, zc - 0.031), r: 0.0098 }; }
    else if (o === 'reflex') { const zc = Math.max(t.z0 + 0.028, zr - 0.03); reflex(k, p, zc, railTop, cy); ud.reticle = { kind: 'dot', p, c: new RV(0, cy, zc - 0.018), r: 0.0128 }; }
    else if (o === 'kompakt') compactScope(k, p, Math.max(t.z0 + 0.052, zr - 0.079), railTop, cy);
    else if (o === 'zf' || o === 'zf2') {
      const big = o === 'zf2', L = big ? 0.42 : 0.33, zr = zEnd + (big ? 0.03 : 0.035), zo = zr - L;
      const ringA = Math.max(t.z0 + 0.012, zo + L * (big ? 0.345 : 0.305)), ringB = Math.min(zEnd - 0.012, zo + L * 0.575);   // Ringe nur auf dem schlanken Mittelrohr
      riflescope(k, p, zo, cy, railTop, [ringA, ringB], big);
    } else if (o === 'pistolenpunkt') { rmr(k, p, t.z0 + 0.03, railTop, cy); ud.reticle = { kind: 'rmr', p, c: new THREE.Vector3(0, cy, t.z0 + 0.007), r: 0.0088 }; }
    ud.sightY = cy + (p !== R ? p.position.y : 0);
    ud.optic = o;
  }
  const m = M.muzzle;
  if (att.muzzle && m) {
    const p = m.p || R;
    const zf = att.muzzle === 'sd' ? suppressor(k, p, m) : brake(k, p, m);
    if (ud.muzzle) ud.muzzle.position.z = zf + (m.p && m.p !== R ? m.p.position.z : 0);
  }
  const u = M.under;
  if (att.under && u) {
    const p = u.p || R, z = u.zGrip ?? (u.z0 + u.z1) / 2;
    ud.foreKind = att.under;
    if (att.under === 'griff') ud.fore = vgrip(k, p, z, u.y);
    else if (att.under === 'winkel') ud.fore = agrip(k, p, z, u.y);
    else if (att.under === 'zweibein') {
      const zb = u.z0 + 0.03;
      A(k, p)('blk', 'zb_kopf', 0, u.y - 0.019, zb); A(k, p)('gun', 'zb_knauf', 0, u.y - 0.019, zb);
      bipod(k, p, 0.0145, u.y - 0.019, zb, 'blk', u.len || 0.2, true, false);
    }
  }
  const s = M.side;
  if (att.side && s) {
    ud.laser = s.under ? lampe(k, s.p || R, s) : laser(k, s.p || R, s);
  }
}
