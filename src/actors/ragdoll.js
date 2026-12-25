import * as THREE from 'three';
import { G } from '../core/context.js';
import { raySphere } from '../combat/ballistics.js';
import { rand } from '../core/utils.js';
import { addKit, setLod, lodFor, HAND_Y, REST_HAND, schnittflaeche } from './body.js';
import { WoundBody, woundProfile, headLevel, STUMP, GORE } from './wounds.js';
import { BodyBatch } from './batchbody.js';

// Verlet-Ragdoll: 21 Massepunkte, starre Baugruppen (Becken, Rumpf mit Rucksack, Kopf mit Blickrichtung), Gelenke mit echten Grenzen
// (Knie und Ellbogen knicken nur in eine Richtung, Hals, Hüfte, Wirbelsäule und Knöchel mit begrenztem Winkel), Selbstkollision, Reibung.
// Dargestellt wird der Körper mit demselben durchgehenden Netz wie der lebende Soldat (batchbody.js) – Wunden wandern mit (wounds.js).
const HEAD = 0, NECK = 1, PELV = 2, LSH = 3, RSH = 4, LEL = 5, REL = 6, LHA = 7, RHA = 8, LHI = 9, RHI = 10, LKN = 11, RKN = 12, LFT = 13, RFT = 14,
  WST = 15, FACE = 16, LTO = 17, RTO = 18, PACK = 19, FRNT = 20, N = 21;
const H = 1 / 90;
const MASS = [4, 5, 10, 4, 4, 2.2, 2.2, 1.4, 1.4, 6, 6, 4, 4, 2.2, 2.2, 10, 0.9, 1.1, 1.1, 4, 4];
const RAD = [0.105, 0.085, 0.11, 0.075, 0.075, 0.055, 0.055, 0.045, 0.045, 0.1, 0.1, 0.07, 0.07, 0.058, 0.058, 0.115, 0.055, 0.04, 0.04, 0.075, 0.06];
const LEGS = [11, 12, 13, 14, 17, 18], IW = MASS.map((m) => 1 / m), BODY = [HEAD, FACE, NECK, PELV, WST, LSH, RSH, PACK, FRNT, LHI, RHI, LEL, REL, LHA, RHA];
const LINKS = [
  // Rumpf (starr)
  [NECK, LSH], [NECK, RSH], [LSH, RSH], [WST, NECK], [WST, LSH], [WST, RSH], [PACK, WST], [PACK, NECK], [PACK, LSH], [PACK, RSH], [FRNT, WST], [FRNT, NECK], [FRNT, LSH], [FRNT, RSH], [FRNT, PACK],
  // Becken (starr), Kopf (starr)
  [LHI, RHI], [PELV, LHI], [PELV, RHI], [WST, PELV], [WST, LHI], [WST, RHI], [NECK, HEAD], [HEAD, FACE], [NECK, FACE],
  // Glieder
  [LSH, LEL], [LEL, LHA], [RSH, REL], [REL, RHA], [LHI, LKN], [LKN, LFT], [RHI, RKN], [RKN, RFT], [LFT, LTO], [RFT, RTO],
];
// Mindestabstände (Selbstkollision)
const MINS = [[LSH, LHA, 0.17], [RSH, RHA, 0.17], [LHI, LFT, 0.26], [RHI, RFT, 0.26], [LKN, RKN, 0.13], [LFT, RFT, 0.10], [LTO, RTO, 0.08], [HEAD, LHA, 0.15], [HEAD, RHA, 0.15], [HEAD, LEL, 0.16], [HEAD, REL, 0.16],
  [LHA, RHA, 0.08], [LKN, FRNT, 0.17], [RKN, FRNT, 0.17], [HEAD, LKN, 0.2], [HEAD, RKN, 0.2], [LEL, LHI, 0.15], [REL, RHI, 0.15], [FACE, FRNT, 0.17]];
// Glieder als Kapseln (Punkt a, Punkt b, Radius) und Paare, die sich nicht durchdringen dürfen (Arme, Beine, Rumpf, Becken, Kopf)
const SC = [[LSH, LEL, 0.055], [LEL, LHA, 0.045], [RSH, REL, 0.055], [REL, RHA, 0.045], [LHI, LKN, 0.075], [LKN, LFT, 0.055], [RHI, RKN, 0.075], [RKN, RFT, 0.055],
  [WST, NECK, 0.13], [PELV, WST, 0.13], [LHI, RHI, 0.09], [HEAD, FACE, 0.1]];
const SCP = [[0, 2], [0, 3], [1, 2], [1, 3], [4, 6], [4, 7], [5, 6], [5, 7], ...[0, 1, 2, 3].flatMap((a) => [4, 5, 6, 7].map((b) => [a, b])),
  [1, 8], [3, 8], [1, 9], [3, 9], [1, 10], [3, 10], [1, 11], [3, 11], [5, 8], [7, 8], [5, 9], [7, 9]];
const LIMBS = {
  armL: { joint: LSH, pts: [LEL, LHA], parts: ['armL', 'foreL'], host: 'chest' }, foreL: { joint: LEL, pts: [LHA], parts: ['foreL'], host: 'armL' },
  armR: { joint: RSH, pts: [REL, RHA], parts: ['armR', 'foreR'], host: 'chest' }, foreR: { joint: REL, pts: [RHA], parts: ['foreR'], host: 'armR' },
  legL: { joint: LHI, pts: [LKN, LFT, LTO], parts: ['thighL', 'shinL', 'footL'], host: 'hips' }, shinL: { joint: LKN, pts: [LFT, LTO], parts: ['shinL', 'footL'], host: 'thighL' },
  legR: { joint: RHI, pts: [RKN, RFT, RTO], parts: ['thighR', 'shinR', 'footR'], host: 'hips' }, shinR: { joint: RKN, pts: [RFT, RTO], parts: ['shinR', 'footR'], host: 'thighR' },
};
/** Körperpunkt -> Baugruppen, die dort getroffen werden können */
const NEAR = { [HEAD]: ['head'], [FACE]: ['head'], [NECK]: ['head', 'chest'], [PELV]: ['hips', 'chest'], [WST]: ['chest', 'hips'], [PACK]: ['chest'], [FRNT]: ['chest'], [LSH]: ['armL', 'chest'], [RSH]: ['armR', 'chest'], [LEL]: ['armL', 'foreL'], [REL]: ['armR', 'foreR'], [LHA]: ['foreL'], [RHA]: ['foreR'],
  [LHI]: ['thighL', 'hips'], [RHI]: ['thighR', 'hips'], [LKN]: ['thighL', 'shinL'], [RKN]: ['thighR', 'shinR'], [LFT]: ['shinL', 'footL'], [RFT]: ['shinR', 'footR'], [LTO]: ['footL'], [RTO]: ['footR'] };
const ZONE = (i) => (i === HEAD || i === FACE ? 'head' : [LEL, REL, LHA, RHA].includes(i) ? 'arm' : [LKN, RKN, LFT, RFT, LTO, RTO, LHI, RHI].includes(i) ? 'leg' : 'torso');

const V = () => new THREE.Vector3();
// Schusswucht je Körperpunkt (Anteil der Stoßgeschwindigkeit): oben stark, Füße haften am Boden – der Körper kippt nach hinten weg
const SH_BODY = new Float32Array(N), SH_HEAD = new Float32Array(N);
for (const [i, k, h] of [[HEAD, 0.95, 1.15], [FACE, 0.95, 1.15], [NECK, 1, 0.85], [LSH, 1, 0.55], [RSH, 1, 0.55], [PACK, 1, 0.5], [FRNT, 1, 0.5], [WST, 0.85, 0.32],
  [LEL, 0.85, 0.4], [REL, 0.85, 0.4], [LHA, 0.7, 0.3], [RHA, 0.7, 0.3], [PELV, 0.55, 0.15], [LHI, 0.55, 0.15], [RHI, 0.55, 0.15], [LKN, 0.22, 0], [RKN, 0.22, 0]]) { SH_BODY[i] = k; SH_HEAD[i] = h; }
const _sd = new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _n = V(), _d = V(), _e = V(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion();
/** Baugruppe ausrichten: Ursprung o, Achse u (nach oben), f (nach vorn, wird senkrecht gemacht) */
function place(g, o, u, f) {
  _d.copy(f).addScaledVector(u, -f.dot(u)); if (_d.lengthSq() < 1e-6) { _d.set(0, 0, 1).addScaledVector(u, -u.z); if (_d.lengthSq() < 1e-4) _d.set(1, 0, 0); } _d.normalize();
  _e.crossVectors(_d, u); _m.makeBasis(_e, u, _d.negate()); g.quaternion.setFromRotationMatrix(_m); g.position.copy(o);
}

/** Hüllpunkte je Baugruppe (in ihrem eigenen Koordinatensystem): die äußersten Ecken des sichtbaren Modells in 26 Richtungen */
const HULL_PTS = { hips: [PELV, LHI, RHI, WST], chest: [WST, NECK, LSH, RSH, PACK, FRNT], head: [HEAD, FACE, NECK], helmet: [HEAD, FACE, NECK],
  thighL: [LHI, LKN], thighR: [RHI, RKN], shinL: [LKN, LFT], shinR: [RKN, RFT], footL: [LFT, LTO], footR: [RFT, RTO], armL: [LSH, LEL], armR: [RSH, REL], foreL: [LEL, LHA], foreR: [REL, RHA] };
const DIRS = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) DIRS.push(new THREE.Vector3(x, y, z).normalize());
function buildHull(parts) {
  const out = [], inv = new THREE.Matrix4(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const name in HULL_PTS) {
    const g = parts[name]; if (!g) continue; g.updateMatrixWorld(true); inv.copy(g.matrixWorld).invert();
    const best = DIRS.map(() => ({ s: -Infinity, p: new THREE.Vector3() }));
    g.traverse((o) => {
      if (!o.isMesh || !o.geometry || o === g) return; const pos = o.geometry.attributes.position; if (!pos) return; m.multiplyMatrices(inv, o.matrixWorld);
      const st = Math.max(1, Math.floor(pos.count / 1500));
      for (let i = 0; i < pos.count; i += st) { v.fromBufferAttribute(pos, i).applyMatrix4(m); for (let k = 0; k < DIRS.length; k++) { const s = v.dot(DIRS[k]); if (s > best[k].s) { best[k].s = s; best[k].p.copy(v); } } }
    });
    const pts = []; for (const b of best) if (b.s > -Infinity && !pts.some((q) => q.distanceToSquared(b.p) < 1e-4)) pts.push(b.p.clone());
    if (!pts.length) continue;
    out.push({ part: name, v: pts, pts: HULL_PTS[name], ws: new Float32Array(HULL_PTS[name].length), R: Math.max(...pts.map((q) => q.length())) });
  }
  return out;
}

class Ragdoll {
  /** points = 21 Gelenkpunkte (Welt), vel = Geschwindigkeit, kit = Baugruppen, wounds = Wunden des lebenden Soldaten */
  constructor(points, vel, kit, wounds, live = null) {
    this.anzug = kit.anzug; this.live = live;   // lebender Soldat: nur Physik, gezeichnet wird er selbst
    this.p = points.map((v) => v.clone()); this.o = points.map((v) => v.clone().addScaledVector(vel, -H));
    this.links = LINKS.map(([i, j]) => [i, j, this.p[i].distanceTo(this.p[j])]); this.mins = MINS.slice(); this.cut = new Set(); this.broken = new Set();
    this.age = 0; this.sleep = false; this.still = 0; this.headDep = 0; this.limbDep = {}; this.helmetOff = false;
    this.fric = new Float32Array(N); this.nrm = this.p.map(() => V()); this.tmp = this.p.map(() => V());
    this.group = new THREE.Group(); this.parts = {}; this.body = new WoundBody(); this.lodM = []; this.lod = 0;
    for (const n of ['hips', 'chest', 'head', 'helmet', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'armL', 'armR', 'foreL', 'foreR']) {
      const g = new THREE.Group(); g.userData.teil = n; if (!live) { this.lodM.push(...addKit(g, kit[n] || kit[n.slice(0, -1)])); if (n.startsWith('fore') && kit['hand' + n[4]]) { const h = new THREE.Group(); h.userData.teil = 'hand' + n[4]; h.position.y = HAND_Y; h.quaternion.copy(REST_HAND[n[4] === 'L' ? 0 : 1]); this.lodM.push(...addKit(h, kit['hand' + n[4]])); g.add(h); } } this.group.add(g); this.parts[n] = g; this.body.frame(n, g);
    }
    G.scene.add(this.group); if (!live) { this.bb = new BodyBatch({ root: this.group, lodM: this.lodM }, this.body.extras); this.body.zeigen(this.bb); }
    this.holdT = new Float32Array(N); this.holdS = new Float32Array(N); this.events = []; this.reach = null; this.bleeds = false; this.pooled = 0;
    this.sync(); this.group.updateMatrixWorld(true);
    if (wounds && wounds.active) wounds.copyTo(this.body);
    this.pose = this.p.map((v) => v.clone().sub(this.p[PELV]));
    this.blastT = -9; this.yT = -9; this.yR = [0, 0]; this.yG = [0, 0]; this.legL = [0, 0];
    this.hull = live ? null : buildHull(this.parts);
  }

  vel(i, x, y, z) { this.o[i].x -= x * H; this.o[i].y -= y * H; this.o[i].z -= z * H; }
  /** Schusswucht: Der Treffer schiebt den Körper in Schussrichtung, oben stärker als unten. Stärke nach Geschossimpuls und abgegebener
   *  Energie – Pistole leicht, Gewehr deutlich, 12,7 mm wirft um. (Für die Lesbarkeit stärker als der reine Impulsübertrag, der kaum zu sehen wäre.) */
  shove(dir, W, zone) {
    if (!dir || !W) return 0; const d = _sd.set(dir.x, 0, dir.z); if (d.lengthSq() < 1e-6) return 0; d.normalize();
    const s = Math.min(3.4, (0.55 + 0.05 * W.p + 0.45 * Math.sqrt(W.dep / 1000)) * (W.stoss || 1)) * (zone === 'leg' || zone === 'arm' ? 0.45 : 1), F = zone === 'head' ? SH_HEAD : SH_BODY;
    for (let i = 0; i < N; i++) if (F[i] && !this.cut.has(i)) this.vel(i, d.x * s * F[i], 0, d.z * s * F[i]);
    this.sleep = false; this.still = 0; return s;
  }
  impulse(i, ix, iy, iz) { this.hitT = this.age; const k = H * IW[i]; this.o[i].x -= ix * k; this.o[i].y -= iy * k; this.o[i].z -= iz * k; this.sleep = false; this.still = 0; }
  /** Muskelspannung: hält die Punkte in der Ausgangshaltung relativ zum Becken. Bei Toten nie die Beine – sie tragen nicht mehr,
   *  sonst drückt die Haltung die Füße beim Einknicken in den Boden und der Körper wird hochgeschleudert. */
  hold(idx, until, str = 1) { for (const i of idx) { if (!this.live && LEGS.includes(i)) continue; this.holdT[i] = this.age + until; this.holdS[i] = str; } }
  at(t, fn) { this.events.push({ t: this.age + t, fn }); }

  /** Beine geben nach wie erschlaffende Muskeln: Sie werden je Sekunde höchstens um r (m/s) kürzer, g = Zunahme je Sekunde. Links und rechts
   *  verschieden – dadurch kippt und dreht sich der Körper über das festere Bein, statt senkrecht in die Hocke zu sacken. Reine Bremse, erzeugt keinen Schwung. */
  give(rl, rr, g, dauer) { this.yR[0] = rl; this.yR[1] = rr; this.yG[0] = this.yG[1] = g; this.y0 = this.age; this.yT = this.age + dauer; for (const s of [0, 1]) this.legL[s] = this.p[s ? RHI : LHI].distanceTo(this.p[s ? RFT : LFT]); }

  /** Todesreaktion – was im Körper ausfällt, bestimmt das Bild:
   *  Kopf: alle Muskeln sofort schlaff, der Körper fällt mit seinem Schwung in sich zusammen (selten: kurze Streckstarre der Arme).
   *  Rumpf, Wirbelsäule getroffen: Beine sofort schlaff, Oberkörper hält noch einen Moment.
   *  Rumpf sonst: kurzes Taumeln in Schussrichtung, Krümmen, Hand zur Wunde, dann geben die Knie nach. Hohe Energie verkürzt das Taumeln.
   *  Arm/Bein (verblutet): Einknicken auf der Trefferseite. Explosion: keine Spannung. */
  reaction(zone, hit, W) {
    const P = this.p, all = [...Array(N).keys()], upper = [HEAD, FACE, NECK, LSH, RSH, LEL, REL, LHA, RHA, WST, PACK, FRNT], legs = [LHI, RHI, LKN, RKN, LFT, RFT, LTO, RTO, PELV];
    const fwd = _a.subVectors(P[FRNT], P[PACK]).setY(0).normalize().clone(), d = hit && hit.dir ? new THREE.Vector3(hit.dir.x, 0, hit.dir.z).normalize() : fwd.clone().negate();
    const e = W ? Math.min(1.4, Math.sqrt(W.dep / 900)) : 0.5;
    const sh = hit && hit.dir && W ? this.shove(hit.dir, W, zone) : 0, curl = 1 - Math.min(0.8, Math.max(0, sh - 1) / 2.5);   // Wucht nach hinten; danach krümmt er sich weniger nach vorn
    // Einknickende Beine bremsen den Fall (Muskeln, Sehnen, Stiefel am Boden): kein freier Fall
    const sink = (k, t) => { this.sink = k; this.sinkT = this.age + t; };
    sink(zone === 'head' ? rand(0.1, 0.25) : rand(0.2, 0.35), zone === 'head' ? 0.5 : 0.9);
    const uneben = rand(0.55, 1.5), gib = (k, g, d) => this.give(k * uneben, k / uneben, g, d);
    const buckle = (k = 1, side = 0) => { this.vel(LKN, fwd.x * 0.9 * k * (1 - side * 0.5), -0.25 * k, fwd.z * 0.9 * k * (1 - side * 0.5)); this.vel(RKN, fwd.x * 0.9 * k * (1 + side * 0.5), -0.25 * k, fwd.z * 0.9 * k * (1 + side * 0.5)); this.vel(PELV, 0, -0.5 * k, 0); };
    if (zone === 'head') {
      buckle(rand(0.2, 0.5), rand(-1, 1)); gib(rand(0.35, 0.7), rand(1.8, 2.8), 0.9);
      if (W && W.level <= 2 && Math.random() < 0.28) this.hold([LEL, REL, LHA, RHA, LSH, RSH], rand(0.5, 1.3), 0.5);   // Streckstarre
      this.at(rand(0.05, 0.16), () => buckle(0.4, rand(-1, 1)));
      if (Math.random() < 0.2) this.at(rand(1.2, 2.2), () => this._twitch([LTO, RTO, LHA, RHA], 0.35));
    } else if (zone === 'torso') {
      const spine = W && W.rifle && hit.point && (() => { _b.subVectors(hit.point, P[WST]); _c.subVectors(P[RSH], P[LSH]).normalize(); return Math.abs(_b.dot(_c)) < 0.045; })();
      if (spine && Math.random() < 0.8) { buckle(0.25, rand(-1, 1)); gib(rand(0.3, 0.6), rand(1.6, 2.4), 0.9); this.hold(upper, rand(0.25, 0.6), 0.5); }
      else {
        const st = Math.max(0.22, rand(0.4, 1) * (1.25 - 0.75 * e)), sp = 0.25 + 0.5 * e;
        gib(rand(0.12, 0.26), rand(1.3, 2), st + 0.8); this.hold(all, st, 1); this.hold([HEAD, FACE, NECK, LSH, RSH, WST, PACK, FRNT], st + rand(0.25, 0.6), 0.7); this.hold([LEL, REL], st * 0.55, 0.45); this.hold([LHA, RHA], st * 0.35, 0.3);   // ohne Waffe sinken die Arme
        if (!sh) for (const i of all) this.vel(i, d.x * sp, 0, d.z * sp);
        if (hit.point && Math.random() < 0.75) { const h = P[LHA].distanceTo(hit.point) < P[RHA].distanceTo(hit.point) ? LHA : RHA; this.reach = { h, part: 'chest', local: this.parts.chest.worldToLocal(hit.point.clone()), from: 0.14, until: st + rand(0.5, 1.4) }; }
        this.at(st * 0.4, () => { for (const i of [HEAD, NECK, LSH, RSH, FACE]) this.vel(i, fwd.x * 0.55 * curl, -0.2, fwd.z * 0.55 * curl); });   // krümmt sich nach vorn
        this.at(st, () => buckle(0.45, rand(-1, 1)));
      }
      if (Math.random() < 0.25) this.at(rand(1.6, 3), () => this._twitch([LTO, RTO, LHA, RHA], 0.4));   // höchstens eine kleine letzte Bewegung – Hände oder Fußspitzen
    } else if (zone === 'leg') {
      const left = hit.point && P[LKN].distanceTo(hit.point) < P[RKN].distanceTo(hit.point), side = _b.subVectors(P[left ? LHI : RHI], P[left ? RHI : LHI]).normalize();
      this.hold([...upper, ...(left ? [RHI, RKN, RFT] : [LHI, LKN, LFT])], rand(0.35, 0.6), 0.8);
      this.vel(left ? LKN : RKN, fwd.x * 1.2, -0.8, fwd.z * 1.2); for (const i of [NECK, HEAD, LSH, RSH]) this.vel(i, side.x * 0.8, 0, side.z * 0.8);
      this.give(left ? 3 : 0.35, left ? 0.35 : 3, 2, 1.1);
    } else if (zone === 'arm') { this.hold(all, rand(0.3, 0.6), 0.9); gib(rand(0.3, 0.5), 2.2, 1.1); this.at(0.35, () => buckle(0.4, rand(-1, 1))); }
  }
  _twitch(idx, k) { const i = idx[Math.floor(Math.random() * idx.length)]; if (this.cut.has(i)) return; this.vel(i, rand(-k, k), rand(0, 0.4) * k, rand(-k, k)); this.sleep = false; this.still = 0; }

  /** Geschosstreffer (Todesschuss oder Beschuss des Liegenden): Wunden, Impuls, Knochenbruch, Abriss, Kopfschaden – alles nach Energieabgabe */
  hitBullet(i, point, dir, W, kill = false) {
    const zone = W.zone; let names = NEAR[i] || ['chest']; if (zone === 'head') names = ['head'];
    const near = G.camera && G.camera.position.distanceTo(point) < 200, tr = near ? this.body.trace(names.map((n) => this.parts[n]).filter(Boolean), point, dir) : null;
    // Helm: eigene Löcher (Ein- und Ausschuss in der Schale); die Wunde selbst sitzt am Kopf darunter
    const ht = zone === 'head' && near && !this.helmetOff ? this.body.trace([this.parts.helmet], point, dir, true) : null;
    if (ht) { const hf = this.body.frames.get('helmet'); this.body.add(hf, ht.entry, { r: W.dia * 0.6, soak: 0.012, ring: 1.5 }); if (W.through && ht.exit) this.body.add(hf, ht.exit, { r: Math.max(W.dia * 0.85, Math.min(0.009, W.rOut * 0.4)), soak: 0.02 + W.rOut * 0.6, run: 0.05, ring: 1.35 }); }
    const entry = tr ? tr.entry : point.clone(), exit = W.through ? (tr && tr.exit ? tr.exit : point.clone().addScaledVector(dir, zone === 'head' ? 0.18 : zone === 'torso' ? 0.25 : 0.11)) : null;
    // Impuls: Anteil des Geschossimpulses, der im Körper bleibt, am nächsten Punkt (dreht Kopf und Glieder); für die Lesbarkeit leicht verstärkt
    const share = W.through ? 1 - Math.sqrt(Math.max(0, W.rest / W.E)) : 1, imp = zone === 'head' ? Math.min(9, W.p * Math.max(0.35, share) * (W.wucht ? 1.75 : 1.3)) : W.p * Math.max(0.35, share) * 2.2;   // Kopf gedeckelt: sonst reißt Großkaliber ihn sichtbar vom Hals
    let best = i, bd = Infinity; for (let k = 0; k < N; k++) { if (this.cut.has(k)) continue; const dd = this.p[k].distanceToSquared(entry); if (dd < bd) { bd = dd; best = k; } }
    this.impulse(best, dir.x * imp, dir.y * imp, dir.z * imp);
    if (G.effects) G.effects.gore.hit(entry, exit, dir, W);
    this.bleeds = true;
    // Kopf
    if (zone === 'head') {
      this.headDep += W.dep; const gross = W.level >= 4, lv = gross ? 4 : Math.min(3, Math.max(W.level, headLevel(this.headDep)));   // Großkaliber (einzelner Treffer) reißt sehr große Wunden, der Kopf selbst bleibt immer da
      const rOut = gross ? 0.074 : W.wucht ? 0.047 : lv >= 3 ? 0.022 + 0.014 * Math.min(1, Math.max(0, (this.headDep - 620) / 1100)) : lv === 2 ? Math.max(W.rOut, 0.0125) : Math.max(W.rOut, 0.0055);
      if (lv >= 2 || Math.random() < 0.3) this.dropHelmet(dir, lv);
      this._mark(tr, 'head', entry, exit, dir, W, { rIn: gross ? 0.024 : W.wucht ? 0.0105 : Math.max(W.vIn, 0.004), openIn: gross, rOut, open: lv >= 2, soak: 0.016 + 0.006 * lv, run: 0.16 });   // auf Haut breitet sich Blut kaum aus, es läuft
      if (W.wucht && !gross && tr) {   // schwere Pistole: ein zusätzlicher Riss oben, Knochensplitter und dichter Nebel
        const hf = this.body.frames.get('head'), m = entry.clone().lerp(exit || entry, 0.7), d = _a.crossVectors(dir, UP).normalize().multiplyScalar(Math.random() < 0.5 ? 0.5 : -0.5).add(UP).normalize().clone(), t = this.body.trace([this.parts.head], m.clone().addScaledVector(d, 0.2), d.clone().negate()); if (t && t.entry) this.body.add(hf, t.entry, { r: 0.022, soak: 0.04, run: 0.14, open: true, dir: d, depth: 0.026, ring: 1.5, seed: Math.random() * 40, rate: 5 });
        if (G.effects) { const c = exit || this.p[HEAD], B = G.effects.gore; for (let i = 0; i < 9; i++) { const v = rand(1.5, 5.5); B.bit(c.x, c.y, c.z, (dir.x + rand(-0.6, 0.6)) * v, (dir.y + rand(0, 0.9)) * v, (dir.z + rand(-0.6, 0.6)) * v, rand(0.005, 0.013), i % 3 === 0); } B.mist(c.x, c.y, c.z, dir.x, dir.y + 0.1, dir.z, 7, 4, 0.1, 0.4); }
      }
      if (gross && tr) {   // der Druck sprengt seitlich und oben weitere Stücke heraus
        const hd = this.parts.head, hf = this.body.frames.get('head'), s = _a.crossVectors(dir, UP).normalize().clone(), m = entry.clone().lerp(exit || entry, 0.72);
        for (const [q, h, r] of [[Math.random() < 0.5 ? 1 : -1, 0.035, 0.04], [0, 0.09, 0.034]]) { const d = s.clone().multiplyScalar(q).add(_c.set(0, q ? 0.35 : 1, 0)).normalize(), t = this.body.trace([hd], m.clone().addScaledVector(d, 0.2), d.clone().negate()); if (t && t.entry) this.body.add(hf, t.entry, { r, soak: 0.05, run: 0.16, open: true, dir: d, depth: r * 1.1, ring: 1.5, seed: Math.random() * 40, rate: 5 }); }
        if (G.effects) { const c = this.p[HEAD], B = G.effects.gore; for (let i = 0; i < 14; i++) { const v = rand(1.5, 6); B.bit(c.x, c.y, c.z, (dir.x + rand(-0.8, 0.8)) * v, (dir.y + rand(0, 1)) * v, (dir.z + rand(-0.8, 0.8)) * v, rand(0.007, 0.02), i % 3 === 0); } B.mist(c.x, c.y, c.z, dir.x, dir.y + 0.15, dir.z, 10, 4.5, 0.12, 0.4); }
      }
      if (exit && tr && tr.exit && G.effects) { const hd = this.parts.head; G.effects.gore.bleed(hd, hd.worldToLocal(exit.clone()), dir.clone().transformDirection(hd.matrixWorld.clone().invert()), 0.25 + 0.2 * lv, 2.2 + lv, 1.6); }
      return;
    }
    const part = tr ? this._name(tr.inObj) : names[0], limb = zone === 'arm' || zone === 'leg';
    this._mark(tr, part, entry, exit, dir, W, { rIn: W.vIn, rOut: Math.max(W.rOut, 0.005), open: W.rOut > 0.0125, soak: W.vSoak * 1.25, run: W.vRun });
    if (G.effects && this.parts[part] && W.dep > 120) { const g = this.parts[part], src = exit && tr && tr.exit ? exit : entry, od = exit ? dir : dir.clone().negate(); if (tr) G.effects.gore.bleed(g, g.worldToLocal(src.clone()), od.clone().transformDirection(g.matrixWorld.clone().invert()), Math.min(0.8, 0.12 + W.dep / 3200), rand(1.6, 3.4), kill ? 1.4 : 0); }
    if (!limb) return;
    // Glieder: Bruch (Gelenk verliert seinen Halt) oder Abriss
    const L = i === LEL || i === LHA ? 'foreL' : i === REL || i === RHA ? 'foreR' : i === LSH ? 'armL' : i === RSH ? 'armR' : i === LHI ? 'legL' : i === RHI ? 'legR' : i === LKN || i === LFT || i === LTO ? 'shinL' : 'shinR';
    this.limbDep[L] = (this.limbDep[L] || 0) + W.dep;
    // Abriss: ein einzelnes Großkaliber – oder sehr viele Treffer an derselben Stelle (Schrot aus der Nähe, Dauerfeuer)
    if (W.dep > 1080 || this.limbDep[L] > 2700) { const v = dir.clone().multiplyScalar(1.6 + Math.min(4.5, this.limbDep[L] / 900)); v.y += 0.9; this.sever(L, v); }
    else if (Math.random() < (this.limbDep[L] - 60) / 420) this.broken.add(L[L.length - 1] + (zone === 'arm' ? 'a' : 'l'));
  }
  _name(obj) { for (const n in this.parts) if (this.parts[n] === obj) return n; return 'chest'; }
  _mark(tr, part, entry, exit, dir, W, o) {
    if (!tr) return; const B = this.body, seed = rand(0, 40);
    B.add(B.frames.get(this._name(tr.inObj)), entry, { ...(o.openIn ? { open: true, dir: dir.clone().negate(), depth: o.rIn * 1.3 } : null), r: o.rIn, soak: o.soak * 0.9, run: o.run * 0.8, ring: 1.35, seed, rate: 5 });
    if (exit && tr.exit) B.add(B.frames.get(this._name(tr.outObj)), tr.exit, { r: o.rOut, soak: o.soak * 1.25 + o.rOut, run: o.run * 1.4, open: o.open, exit: true, gear: tr.outKind === 'gear' || tr.outKind === 'helm', dir, depth: o.rOut * (this._name(tr.outObj) === 'head' ? 1.25 : 1.6), ring: 1.5, seed: seed + 9, rate: 4 });
    else if (exit) void 0;
  }

  /** Helm löst sich und fällt als eigener Körper */
  dropHelmet(dir, lv = 1) {
    if (this.helmetOff) return; this.helmetOff = true;
    // ein Helm springt ab und fällt, er fliegt nicht davon: nur ein Teil der Kopfbewegung, kleiner Stoß, mäßiger Drall
    const g = this.parts.helmet, v = _a.subVectors(this.p[HEAD], this.o[HEAD]).divideScalar(H).multiplyScalar(0.7).clone(); if (dir) v.addScaledVector(dir, rand(0.5, 1.0) * (0.3 + lv * 0.22)); v.y += rand(0.25, 0.55) * (0.3 + lv * 0.18);
    G.ragdolls.addGib(new RigidPiece(g, this.body.loesen(['helmet']), nimm(this.lodM, [g]), v, 0.232, 0.1, 5));
  }
  _stump(part, pos, out, r, dur, gelenk) {
    const g = this.parts[part]; if (!g) return; g.updateWorldMatrix(true, false); const inv = g.matrixWorld.clone().invert(), o = out.clone().transformDirection(inv), m = stumpf(this.anzug && gelenk, part, r, inv && pos.clone().applyMatrix4(inv), o); g.add(m);
    this.body.add(this.body.frames.get(part), pos, { r: 0, soak: r * 2.3, run: 0.2, rate: 1.2 }); this.bleeds = true;
    if (G.effects) G.effects.gore.bleed(g, m.userData.mitte, o, 1, dur, 1.5);
  }

  /** Glied fehlte schon zu Lebzeiten (kriechender Zombie): Baugruppen ausblenden, Punkte lösen, alter Stumpf – kein neues Stück */
  amputate(name) {
    const L = LIMBS[name]; if (!L || L.pts.some((i) => this.cut.has(i))) return;
    for (const i of L.pts) this.cut.add(i);
    this.links = this.links.filter(([a, b]) => !this.cut.has(a) && !this.cut.has(b)); this.mins = this.mins.filter(([a, b]) => !this.cut.has(a) && !this.cut.has(b));
    for (const n of L.parts) if (this.parts[n]) { this.parts[n].visible = false; (this.weg ||= new Set()).add(n); }
  }
  /** Glied abtrennen: wird ein eigenes Stück mit denselben Baugruppen (und Wunden); beide Seiten bekommen einen Stumpf */
  sever(name, v) {
    const L = LIMBS[name]; if (!L || L.pts.some((i) => this.cut.has(i)) || this.cut.has(L.joint)) return false;
    const P = this.p, j = P[L.joint].clone(), out = new THREE.Vector3().subVectors(P[L.pts[0]], j).normalize();
    for (const i of L.pts) this.cut.add(i);
    this.links = this.links.filter(([a, b]) => !this.cut.has(a) && !this.cut.has(b)); this.mins = this.mins.filter(([a, b]) => !this.cut.has(a) && !this.cut.has(b));
    const gr = L.parts.map((n) => this.parts[n]), wb = this.body.loesen(L.parts), gelenk = { arm: 'schulter', fore: 'ellbogen', leg: 'huefte', shin: 'knie' }[name.slice(0, -1)] + name[name.length - 1], r = name.startsWith('leg') ? 0.085 : name.startsWith('shin') ? 0.062 : name.startsWith('arm') ? 0.056 : 0.044;
    for (const n of L.parts) delete this.parts[n];
    const g = new Limb([j.clone(), ...L.pts.map((i) => P[i].clone())], L.pts.map((i) => _a.subVectors(P[i], this.o[i]).divideScalar(H).clone()), v, gr, wb, nimm(this.lodM, gr), r, this.anzug && gelenk);
    G.ragdolls.addGib(g); this._stump(L.host, j, out, r, 4.5, gelenk); this.sleep = false; this.still = 0;
    if (G.effects) { const B = G.effects.gore; B.mist(j.x, j.y, j.z, v.x / 4, v.y / 4, v.z / 4, 6, 3, 0.08, 0.36); for (let i = 0; i < 26; i++) B.drop(j.x, j.y, j.z, v.x * rand(0.2, 1) + rand(-2, 2), v.y * rand(0.2, 1) + rand(-0.5, 2.2), v.z * rand(0.2, 1) + rand(-2, 2), rand(0.002, 0.009)); for (let i = 0; i < 5; i++) B.bit(j.x, j.y, j.z, v.x * rand(0.3, 1) + rand(-1.5, 1.5), rand(0.5, 3), v.z * rand(0.3, 1) + rand(-1.5, 1.5), rand(0.006, 0.014), i === 0); }
    return true;
  }

  // ---------------------------------------------------------------- Physik
  /** Punkt gegen Gelände (entlang der Flächennormale – am Hang kein Stoß hangaufwärts) und Hindernisse */
  _ground(i, W) {
    const p = this.p[i], r = RAD[i], T = G.terrain; let hit = false;
    if (T) { const g = T.heightAt(p.x, p.z); if (p.y < g + r * 3.5) { const n = T.normalAt(p.x, p.z), d = r - (p.y - g) * n.y; if (d > 0) { p.x += n.x * d; p.y += n.y * d; p.z += n.z * d; this.nrm[i].set(n.x, n.y, n.z); hit = true; } } }
    _pp.copy(p);
    if (W.pushPoint(p, r, _n)) { this.nrm[i].copy(_n); hit = true;   // steckt ein Punkt tief in einem Gegenstand, wird er hinausgeschoben, ohne Schwung zu bekommen (früher: Körper flogen weg)
      _pp.subVectors(p, _pp); const l = _pp.length(); if (l > 0.012) { if (l > 0.05) { p.addScaledVector(_pp, 0.05 / l - 1); _pp.multiplyScalar(0.05 / l); } this.o[i].addScaledVector(_pp, 1 - 0.012 / Math.min(l, 0.05)); } }
    return hit;
  }
  /** Hülle der Baugruppen gegen den Boden: tiefster eindringender Hüllpunkt je Baugruppe hebt deren Gelenkpunkte an (der nächste am stärksten) */
  _hullGround(W) {
    const H = this.hull; if (!H) return;
    this.sync(); const T = G.terrain, P = this.p, fr = this.fric;
    for (const h of H) {
      const g = this.parts[h.part]; if (!g || g.parent !== this.group) continue;
      if (h.part === 'helmet' && this.helmetOff) continue;
      let cut = false; for (const i of h.pts) if (this.cut.has(i)) cut = true; if (cut) continue;
      const gp = g.position; if (gp.y - W.groundHeight(gp.x, gp.z, gp.y + 0.3, 0) > h.R + 0.05) continue;
      g.updateMatrix(); const e = g.matrix.elements; let worst = 0.004, wx = 0, wy = 0, wz = 0, nx = 0, ny = 1, nz = 0;
      for (const v of h.v) {
        const x = e[0] * v.x + e[4] * v.y + e[8] * v.z + e[12], y = e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13], z = e[2] * v.x + e[6] * v.y + e[10] * v.z + e[14];
        const tg = T ? T.heightAt(x, z) : 0, gy = W.groundHeight(x, z, y + 0.14, 0);
        let d, n;
        if (gy > tg + 0.001) { d = Math.min(gy - y, 0.012); n = null; }   // auf Gegenstände gleitet der Körper, er springt nicht hinauf
         else { n = T.normalAt(x, z); d = (tg - y) * n.y; }
        if (d > worst) { worst = d; wx = x; wy = y; wz = z; if (n) { nx = n.x; ny = n.y; nz = n.z; } else { nx = 0; ny = 1; nz = 0; } }
      }
      if (worst <= 0.004) continue;
      // Anheben: Gewicht nach Nähe zum Hüllpunkt (Drehung um die aufliegende Seite), nächster Punkt um die volle Tiefe
      let wmax = 0; const ws = h.ws; for (let k = 0; k < h.pts.length; k++) { const q = P[h.pts[k]], dd = (q.x - wx) ** 2 + (q.y - wy) ** 2 + (q.z - wz) ** 2; ws[k] = 1 / (dd + 0.004); if (ws[k] > wmax) wmax = ws[k]; }
      const O = this.o;
      for (let k = 0; k < h.pts.length; k++) { const i = h.pts[k], f = ws[k] / wmax, d = worst * f, dx = nx * d, dy = ny * d, dz = nz * d;
        P[i].x += dx; P[i].y += dy; P[i].z += dz; O[i].x += dx; O[i].y += dy; O[i].z += dz;   // reine Lagekorrektur: erzeugt keinen Schwung (sonst springt der Körper vom Boden ab)
        if (f > 0.35) { fr[i] = 1; this.nrm[i].set(nx, ny, nz); } }
    }
  }
  _solve(i, j, rest, stiff) {
    const a = this.p[i], b = this.p[j]; _a.subVectors(b, a); const l = _a.length(); if (l < 1e-6) return;
    const wi = IW[i], wj = IW[j], diff = (l - rest) / (l * (wi + wj)) * stiff; a.addScaledVector(_a, diff * wi); b.addScaledVector(_a, -diff * wj);
  }
  /** Richtung Drehpunkt -> Punkt im Kegel der Elternbaugruppe halten: neutral u, vorwärts f, rechts r (Winkel in rad) */
  _cone(pv, j, u, f, r, p0, p1, s0, s1, k) {
    if (this.cut.has(j)) return; const P = this.p, a = P[pv], b = P[j]; _a.subVectors(b, a); const l = _a.length(); if (l < 1e-5) return; _a.divideScalar(l);
    const cu = _a.dot(u), cf = _a.dot(f), cr = Math.max(-1, Math.min(1, _a.dot(r))), pi = Math.atan2(cf, cu), si = Math.asin(cr), s = Math.max(s0, Math.min(s1, si)); let p = Math.max(p0, Math.min(p1, pi));
    if (pi < p0 && p0 - pi > pi + Math.PI * 2 - p1) p = p1; else if (pi > p1 && pi - p1 > p0 + Math.PI * 2 - pi) p = p0;   // über die Rückseite gedreht: zur näheren Grenze zurück
    if (p === pi && s === si) return;
    const cs = Math.cos(s); _b.copy(u).multiplyScalar(cs * Math.cos(p)).addScaledVector(f, cs * Math.sin(p)).addScaledVector(r, Math.sin(s)).sub(_a).multiplyScalar(l * k);
    const w = IW[j] / (IW[j] + IW[pv]); b.addScaledVector(_b, w); a.addScaledVector(_b, w - 1);
  }
  /** Glieder können sich nicht durchdringen: nächste Punkte zweier Kapseln suchen, bei Überlappung beide Glieder auseinanderschieben
   *  (verteilt auf die vier Endpunkte nach Lage und Masse – ein schwerer Oberschenkel weicht weniger als ein Unterarm) */
  _selfCol() {
    const P = this.p, cut = this.cut;
    for (const [ia, ib] of SCP) {
      const A = SC[ia], B = SC[ib], a0 = A[0], a1 = A[1], b0 = B[0], b1 = B[1];
      if (cut.has(a0) || cut.has(a1) || cut.has(b0) || cut.has(b1)) continue;
      const p1 = P[a0], q1 = P[a1], p2 = P[b0], q2 = P[b1], R = A[2] + B[2];
      const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = q1.z - p1.z, d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = q2.z - p2.z, rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z;
      const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z, f = d2x * rx + d2y * ry + d2z * rz, c = d1x * rx + d1y * ry + d1z * rz, b = d1x * d2x + d1y * d2y + d1z * d2z;
      let sp = 0, tp = 0; const den = a * e - b * b;
      if (a < 1e-9 || e < 1e-9) continue;
      sp = den > 1e-12 ? Math.max(0, Math.min(1, (b * f - c * e) / den)) : 0; tp = (b * sp + f) / e;
      if (tp < 0) { tp = 0; sp = Math.max(0, Math.min(1, -c / a)); } else if (tp > 1) { tp = 1; sp = Math.max(0, Math.min(1, (b - c) / a)); }
      let nx = p2.x + d2x * tp - p1.x - d1x * sp, ny = p2.y + d2y * tp - p1.y - d1y * sp, nz = p2.z + d2z * tp - p1.z - d1z * sp; const d = Math.hypot(nx, ny, nz);
      if (d >= R) continue;
      if (d > 1e-5) { nx /= d; ny /= d; nz /= d; } else { nx = d1y * d2z - d1z * d2y; ny = d1z * d2x - d1x * d2z; nz = d1x * d2y - d1y * d2x; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; }
      const fixB = ib >= 8 ? 0 : 1;   // Rumpf, Becken, Kopf geben nicht nach – sonst drückt ein Arm den Körper in den Boden
      const wa0 = (1 - sp) * IW[a0], wa1 = sp * IW[a1], wb0 = (1 - tp) * IW[b0] * fixB, wb1 = tp * IW[b1] * fixB, W = (1 - sp) * wa0 + sp * wa1 + (1 - tp) * wb0 + tp * wb1;
      if (W < 1e-9) continue;
      const L = (R - d) / W * 0.5;
      p1.x -= nx * L * wa0; p1.y -= ny * L * wa0; p1.z -= nz * L * wa0; q1.x -= nx * L * wa1; q1.y -= ny * L * wa1; q1.z -= nz * L * wa1;
      p2.x += nx * L * wb0; p2.y += ny * L * wb0; p2.z += nz * L * wb0; q2.x += nx * L * wb1; q2.y += ny * L * wb1; q2.z += nz * L * wb1;
    }
  }
  _basis(a, b, top, u, f, r) { const P = this.p; r.subVectors(P[b], P[a]).normalize(); _a.addVectors(P[a], P[b]).multiplyScalar(0.5); u.subVectors(P[top], _a); u.addScaledVector(r, -u.dot(r)).normalize(); f.crossVectors(u, r); }
  _limits() {
    const P = this.p, U1 = this.U1 ||= V(), F1 = this.F1 ||= V(), R1 = this.R1 ||= V(), U2 = this.U2 ||= V(), F2 = this.F2 ||= V(), R2 = this.R2 ||= V(), nU = this.nU ||= V(), Fk = this.Fk ||= V();
    this._basis(LHI, RHI, WST, U1, F1, R1);
    U2.subVectors(P[NECK], P[WST]).normalize(); F2.subVectors(P[FRNT], P[PACK]); F2.addScaledVector(U2, -F2.dot(U2)).normalize(); R2.crossVectors(F2, U2);
    this._cone(WST, NECK, U1, F1, R1, -0.35, 1.3, -0.5, 0.5, 0.8);   // Rumpf gegen Becken: 20° zurück, 75° vor, 29° zur Seite
    const tw = R2.dot(F1); if (Math.abs(tw) > 0.55) { const c = (Math.abs(tw) - 0.55) * 0.2 * Math.sign(tw); P[RSH].addScaledVector(F1, -c); P[LSH].addScaledVector(F1, c); P[RHI].addScaledVector(F1, c * 0.6); P[LHI].addScaledVector(F1, -c * 0.6); }
    if (!this.cut.has(HEAD)) {
      this._cone(NECK, HEAD, U2, F2, R2, -0.85, 1.0, -0.75, 0.75, 0.5);
      _a.subVectors(P[FACE], P[HEAD]).normalize(); const fd = _a.dot(F2); if (fd < 0.05) { P[FACE].addScaledVector(F2, (0.05 - fd) * 0.05); P[HEAD].addScaledVector(F2, -(0.05 - fd) * 0.012); }
    }
    nU.copy(U1).negate();
    for (const s of [0, 1]) {
      const hi = s ? RHI : LHI, kn = s ? RKN : LKN, ft = s ? RFT : LFT, to = s ? RTO : LTO, sh = s ? RSH : LSH, el = s ? REL : LEL, ha = s ? RHA : LHA, bl = this.broken.has((s ? 'R' : 'L') + 'l'), ba = this.broken.has((s ? 'R' : 'L') + 'a');
      const bg = Math.max(0, Math.min(1, _a.subVectors(P[kn], P[hi]).dot(F1) / 0.4)), au = 0.72 + 0.5 * bg;
      this._cone(hi, kn, nU, F1, R1, -0.3, 1.95, s ? -0.3 : -au, s ? au : 0.3, 0.8);   // Hüfte: 17° zurück, 112° vor, 41° abspreizen, 17° nach innen
      if (!this.cut.has(ft) && !this.cut.has(kn)) {
        _a.subVectors(P[ft], P[hi]).normalize(); Fk.crossVectors(R1, _a); if (Fk.lengthSq() > 0.01) Fk.normalize(); else Fk.copy(F1);
        _b.subVectors(P[kn], P[hi]); const off = _b.dot(Fk) - 0; if (!bl && off < 0.006) { const c = Math.min(0.03, (0.006 - off) * 0.5); P[kn].addScaledVector(Fk, c); P[hi].addScaledVector(Fk, -c * 0.3); P[ft].addScaledVector(Fk, -c * 0.7); }
        if (!bl) { _b.subVectors(P[kn], P[hi]); const sd = _b.dot(R1) - _a.dot(R1) * _b.dot(_a); if (Math.abs(sd) > 0.07) { const c = (Math.abs(sd) - 0.07) * 0.3 * Math.sign(sd); P[kn].addScaledVector(R1, -c); P[ft].addScaledVector(R1, c * 0.6); } }   // Knie weicht nicht zur Seite aus
        if (!this.cut.has(to)) {   // Knöchel: Fuß zwischen angezogen und gestreckt, Spitze nach vorn
          _b.subVectors(P[to], P[ft]); const fo = _b.dot(Fk), l = P[to].distanceTo(P[kn]); if (fo < 0.05) { const c = Math.min(0.006, (0.05 - fo) * 0.25); P[to].addScaledVector(Fk, c); P[ft].addScaledVector(Fk, -c * 0.5); }
          if (l < 0.385) this._solve(kn, to, 0.385, 0.2); else if (l > 0.585) this._solve(kn, to, 0.585, 0.2);
        }
      }
      if (!this.cut.has(el)) {
        _a.subVectors(P[el], P[sh]).normalize(); const bk = -_a.dot(F2), ac = _a.dot(R2) * (s ? -1 : 1);   // Arm nicht weit hinter den Rücken oder quer durch den Brustkorb
        if (bk > 0.72) P[el].addScaledVector(F2, (bk - 0.72) * 0.12); if (ac > 0.62) P[el].addScaledVector(R2, (ac - 0.62) * 0.12 * (s ? 1 : -1));
        if (!this.cut.has(ha)) { const l = P[sh].distanceTo(P[ha]); if (!ba && l > 0.552) this._solve(sh, ha, 0.552, 0.6); }
        for (const i of [el, ha]) { if (this.cut.has(i)) continue;   // Arme bleiben außerhalb des Rumpfs
          _b.subVectors(P[NECK], P[WST]); const L2 = _b.lengthSq(); _c.subVectors(P[i], P[WST]); const t = Math.max(-0.1, Math.min(1, _c.dot(_b) / L2)); _c.addScaledVector(_b, -t); const dl = _c.length(), R = 0.175; if (dl < R && dl > 1e-4) { P[i].addScaledVector(_c, (R - dl) / dl * 0.5); P[WST].addScaledVector(_c, -(R - dl) / dl * 0.04); } }
      }
    }
  }

  /** Muskelspannung als Formangleichung: Die gehaltenen Punkte samt Becken werden zu ihrer Ausgangsform hingezogen, gedreht und
   *  verschoben wie die Gruppe gerade liegt (beste Drehung über Polarzerlegung). Innere Kraft ohne Gesamtkraft – der Körper
   *  bleibt steif, kann sich aber nicht selbst überschlagen (früher: Zug zur Haltung im Beckenrahmen → Rolle rückwärts). */
  _holdFit() {
    const P = this.p, O = this.o, Q = this.pose, S = this._hs || (this._hs = []); S.length = 0;
    for (let i = 0; i < N; i++) if (this.holdT[i] > this.age && !this.cut.has(i)) S.push(i);
    const n0 = S.length; if (!n0) return;
    for (const a of [PELV, LHI, RHI, WST]) if (!S.includes(a) && !this.cut.has(a)) S.push(a);
    let M = 0, cx = 0, cy = 0, cz = 0, qx = 0, qy = 0, qz = 0;
    for (const i of S) { const m = MASS[i], p = P[i], q = Q[i]; M += m; cx += p.x * m; cy += p.y * m; cz += p.z * m; qx += q.x * m; qy += q.y * m; qz += q.z * m; }
    cx /= M; cy /= M; cz /= M; qx /= M; qy /= M; qz /= M;
    const A = _HA; A.fill(0);
    for (const i of S) { const m = MASS[i], p = P[i], q = Q[i], px = p.x - cx, py = p.y - cy, pz = p.z - cz, ux = q.x - qx, uy = q.y - qy, uz = q.z - qz;
      A[0] += m * px * ux; A[1] += m * px * uy; A[2] += m * px * uz; A[3] += m * py * ux; A[4] += m * py * uy; A[5] += m * py * uz; A[6] += m * pz * ux; A[7] += m * pz * uy; A[8] += m * pz * uz; }
    // Polarzerlegung A = R·S (Iteration R ← ½(R + R⁻ᵀ)); Spiegelung oder entartete Lage: diesen Schritt auslassen
    const R = _HR; for (let j = 0; j < 9; j++) R[j] = A[j];
    for (let it = 0; it < 7; it++) {
      const a = R[0], b = R[1], c = R[2], d = R[3], e = R[4], f = R[5], g = R[6], h = R[7], k = R[8], c0 = e * k - f * h, c1 = -(d * k - f * g), c2 = d * h - e * g, det = a * c0 + b * c1 + c * c2;
      if (!(det > 1e-14)) return;
      const id = 0.5 / det;
      R[0] = 0.5 * a + c0 * id; R[1] = 0.5 * b + c1 * id; R[2] = 0.5 * c + c2 * id;
      R[3] = 0.5 * d - (b * k - c * h) * id; R[4] = 0.5 * e + (a * k - c * g) * id; R[5] = 0.5 * f - (a * h - b * g) * id;
      R[6] = 0.5 * g + (b * f - c * e) * id; R[7] = 0.5 * h - (a * f - c * d) * id; R[8] = 0.5 * k + (a * e - b * d) * id;
    }
    let mx = 0, my = 0, mz = 0; const D = _HD;
    for (let n = 0; n < S.length; n++) { const i = S[n]; if (n >= n0) { D[n * 3] = D[n * 3 + 1] = D[n * 3 + 2] = 0; continue; }
      const T = this.holdT[i], f = Math.min(1, (T - this.age) / 0.25), kk = f * 0.055 * this.holdS[i], q = Q[i], p = P[i], ux = q.x - qx, uy = q.y - qy, uz = q.z - qz;
      const dx = (cx + R[0] * ux + R[1] * uy + R[2] * uz - p.x) * kk, dy = (cy + R[3] * ux + R[4] * uy + R[5] * uz - p.y) * kk, dz = (cz + R[6] * ux + R[7] * uy + R[8] * uz - p.z) * kk;
      D[n * 3] = dx; D[n * 3 + 1] = dy; D[n * 3 + 2] = dz; const m = MASS[i]; mx += dx * m; my += dy * m; mz += dz * m; }
    mx /= M; my /= M; mz /= M;   // Gesamtimpuls bleibt erhalten: die Gegenkraft verteilt sich auf die ganze Gruppe
    for (let n = 0; n < S.length; n++) { const i = S[n], p = P[i], o = O[i], dx = D[n * 3] - mx, dy = D[n * 3 + 1] - my, dz = D[n * 3 + 2] - mz;
      p.x += dx; p.y += dy; p.z += dz; o.x += dx * 0.55; o.y += dy * 0.55; o.z += dz * 0.55; }   // gedämpft: Spannung hält, schaukelt aber nichts auf
  }

  step(h) {
    const P = this.p, O = this.o, W = G.world, fr = this.fric, y0 = this.y0s || (this.y0s = new Float32Array(N)); let motion = 0; for (let i = 0; i < N; i++) y0[i] = P[i].y;
    const lag = this.layT0 === undefined ? 0 : this.age - this.layT0, calm = this.live ? Math.max(0, Math.min(1, (this.age - 1) / 1.2)) : Math.max(0, Math.min(1, (lag - 0.9) / 1.4)), slow = 0.6 * H;   // liegt der Körper, kommt er zur Ruhe (kein Zittern)
    // Sicherung gegen aufgeschaukelte Energie: nach dem ersten Moment fällt ein Körper nicht schneller als ein Sturz (außer bei Druckwellen)
    const cap = this.age > 0.25 && this.age - this.blastT > 0.6 ? 6.5 * H : Infinity;
    for (let i = 0; i < N; i++) { if (this.cut.has(i)) continue; const p = P[i], o = O[i]; let vx = (p.x - o.x) * 0.996, vy = (p.y - o.y) * 0.996, vz = (p.z - o.z) * 0.996; let l = Math.hypot(vx, vy, vz); if (l > cap) { const c = cap / l; vx *= c; vy *= c; vz *= c; l = cap; } if (calm && l < slow) { const k = 1 - calm * 0.45 * (1 - l / slow); vx *= k; vy *= k; vz *= k; } o.copy(p); p.x += vx; p.y += vy - 9.81 * h * h; p.z += vz; motion += vx * vx + vy * vy + vz * vz; fr[i] = 0; }
    this._holdFit();
    if (this.sinkT > this.age && (this.gnd || this.age < 0.1)) { const a = 9.81 * h * h * this.sink * Math.min(1, (this.sinkT - this.age) / 0.3) * Math.max(0, Math.min(1, (P[PELV].y - Math.min(P[LFT].y, P[RFT].y)) / 0.45)); for (const i of BODY) if (!this.cut.has(i)) P[i].y += a; }
    if (this.yT > this.age) for (const s of [0, 1]) {   // Bein bremst den Fall: der ganze Oberkörper wird entlang des Beins abgestützt
      const hi = s ? RHI : LHI, ft = s ? RFT : LFT, G2 = this.yF === 3 ? 0.62 : 1; if (this.cut.has(ft) || !(this.yF & (s + 1))) continue;
      _a.subVectors(P[hi], P[ft]); const l = _a.length(), min = this.legL[s] - (this.yR[s] + this.yG[s] * (this.age - this.y0)) * h; if (l >= min || l < 0.3 || _a.y < l * 0.35) continue; _a.multiplyScalar(Math.min(0.02, min - l) / l * G2);
      for (const i of BODY) if (!this.cut.has(i)) P[i].add(_a); }
    const R = this.reach; if (R && this.age > R.from) { if (this.age > R.until || this.cut.has(R.h)) this.reach = null; else { _a.copy(R.local); _a.z -= 0.06; _a.applyMatrix4(this.parts[R.part || 'chest'].matrixWorld).sub(P[R.h]); P[R.h].addScaledVector(_a, 0.06); O[R.h].addScaledVector(_a, 0.02); } }
    for (let it = 0; it < 7; it++) {
      for (const [i, j, r] of this.links) this._solve(i, j, r, 1);
      for (const [i, j, d] of this.mins) if (P[i].distanceToSquared(P[j]) < d * d) this._solve(i, j, d, 0.5);
      // Gelenkgrenzen sind unelastisch: die Korrektur darf kaum Geschwindigkeit erzeugen
      for (let i = 0; i < N; i++) this.tmp[i].copy(P[i]);
      this._limits(); if (it < 4) this._selfCol();   // Gliederkollision zuerst, Boden und Gelenke haben das letzte Wort
      for (let i = 0; i < N; i++) { const t = this.tmp[i], p = P[i], o = O[i]; o.x += (p.x - t.x) * 0.7; o.y += (p.y - t.y) * 0.7; o.z += (p.z - t.z) * 0.7; }
      for (let i = 0; i < N; i++) if (!this.cut.has(i) && this._ground(i, W)) fr[i] = 1;
      if (it === 4) this._hullGround(W);   // sichtbare Form (Weste, Rucksack, Helm, Glieder) liegt auf dem Boden, nicht nur die Gelenkpunkte
    }
    // Tote springen nicht: Nach dem Aufprall kommt kein Punkt schneller als 1,3 m/s nach oben, egal welche Korrektur (Gegenstand, Gelenkgrenze) ihn schiebt
    if (!this.live && this.layT0 !== undefined && this.age - (this.hitT ?? -9) > 0.35 && this.age - this.blastT > 0.8) { const cap = 1.3 * h; for (let i = 0; i < N; i++) { const d = P[i].y - y0[i] - cap; if (d > 0) { P[i].y -= d; O[i].y = Math.max(O[i].y - d, P[i].y - cap); } } }
    this.yF = (fr[LFT] || fr[LTO] ? 1 : 0) | (fr[RFT] || fr[RTO] ? 2 : 0); for (const s of [0, 1]) this.legL[s] = P[s ? RHI : LHI].distanceTo(P[s ? RFT : LFT]);
    this.gnd = fr[LFT] || fr[RFT] || fr[LTO] || fr[RTO];
    if (this.age > 0.3 && (fr[PELV] || fr[PACK] || fr[WST] || fr[FRNT] || fr[LSH] || fr[RSH] || fr[LHI] || fr[RHI])) { this.layT = this.age; this.layT0 ??= this.age; }   // Rumpf liegt (auch auf der Seite)
    this.lay = this.age - (this.layT ?? -9) < 0.3;
    // Liegt der Rumpf, heben sich tote Beine nicht mehr: Aufwärtsschwung der Beine stark gedämpft (sonst schwingen sie über den Rucksack hoch)
    if (!this.live && (fr[PELV] || fr[PACK] || fr[WST] || fr[FRNT])) for (const i of LEGS) { if (this.cut.has(i)) continue; const vy = P[i].y - O[i].y; if (vy > 0) O[i].y += vy * 0.3; }
    // Reibung einmal je Schritt (Körper rutscht mit seinem Schwung noch ein Stück), kein Abprallen
    for (let i = 0; i < N; i++) if (fr[i]) { const n = this.nrm[i]; _a.subVectors(P[i], O[i]); const vn = _a.dot(n); _a.addScaledVector(n, -vn); const l = _a.length(), mu = this.live || !this.lay || calm > 0.8 ? 1 : i >= LEL && i <= RHA || i >= LKN && i <= RTO ? 0.3 : 0.65, cut = (0.0012 + l * 0.14) * mu; _a.multiplyScalar(l > cut ? (l - cut) / l : 0); O[i].copy(P[i]).sub(_a).addScaledVector(n, -Math.min(0, vn) * 0.04); }
    // Schlaffe Beine: Steht im Liegen noch ein Knie hoch, fällt es zur Seite, zu der es schon neigt, und der Fuß rutscht weg
    if (!this.live && this.lay && calm < 0.8 && lag > 0.15) { for (const s of [0, 1]) { const kn = s ? RKN : LKN, ft = s ? RFT : LFT, hi = s ? RHI : LHI; if (this.cut.has(kn) || this.cut.has(ft)) continue; const up = P[kn].y - Math.max(P[ft].y, P[hi].y); if (up < 0.1 || fr[kn]) continue; _a.subVectors(P[hi], P[s ? LHI : RHI]).setY(0).normalize(); _b.subVectors(P[ft], P[hi]).setY(0).normalize(); const k = 2.6 * h * h; O[kn].addScaledVector(_a, -k); O[ft].addScaledVector(_b, -k * 1.2); } }
    // innere Dämpfung: benachbarte Punkte gleichen ihre Geschwindigkeit an (Gewebe, Kleidung) – kein Schlackern
    for (const [i, j] of this.links) { _a.subVectors(P[j], O[j]).sub(_b.subVectors(P[i], O[i])); const k = 0.035 / (IW[i] + IW[j]); O[i].addScaledVector(_a, -k * IW[i]); O[j].addScaledVector(_a, k * IW[j]); }
    // Ein liegender Toter hat keine eigene Kraft: schnellt ein Glied nach oben, ist das ein Rechenfehler (Knie zwischen Boden und
    // Gelenkgrenze eingeklemmt – Füße flogen mit bis zu 8 m/s hoch). Aufwärts höchstens 1 m/s, außer kurz nach Treffer oder Druckwelle.
    if (!this.live && this.lay && this.age - (this.hitT ?? -9) > 0.4 && this.age - this.blastT > 0.8) { const cap = 1.0 * h; for (let i = 0; i < N; i++) if (P[i].y - O[i].y > cap) O[i].y = P[i].y - cap; }
    // harter Aufschlag des Kopfs: Helm kann abfallen
    if (!this.live && !this.helmetOff && fr[HEAD] && this.age > 0.1 && this.age < 2.5 && Math.random() < 0.012) this.dropHelmet(null, 0.6);
    if (motion < (this.age > 2.2 ? 1.1e-5 : 2.2e-6) * N && this.age > 0.5) { if ((this.still += h) > 0.5) this.sleep = true; } else this.still = 0;
  }

  sync() {
    const P = this.p, q = this.parts, U1 = _su, F1 = _sf, R1 = _sr;
    this._basis(LHI, RHI, WST, U1, F1, R1); place(q.hips, P[PELV], U1, F1);
    const Uc = _uc.subVectors(P[NECK], P[WST]).normalize(), Fc = _fc.subVectors(P[FRNT], P[PACK]); place(q.chest, P[WST], Uc, Fc);
    { const Uh = _uh.subVectors(P[HEAD], P[NECK]).normalize(), Fh = _fh.subVectors(P[FACE], P[HEAD]); _o.copy(P[HEAD]).addScaledVector(Uh, -0.15); place(q.head, _o, Uh, Fh); if (!this.helmetOff) { q.helmet.position.copy(q.head.position); q.helmet.quaternion.copy(q.head.quaternion); } }
    for (const s of [0, 1]) {
      const S = s ? 'R' : 'L', hi = s ? RHI : LHI, kn = s ? RKN : LKN, ft = s ? RFT : LFT, to = s ? RTO : LTO, sh = s ? RSH : LSH, el = s ? REL : LEL, ha = s ? RHA : LHA;
      if (q['thigh' + S]) { const u = _uh.subVectors(P[hi], P[kn]).normalize(); if (q['shin' + S]) { _fh.subVectors(P[ft], P[hi]).normalize(); _o.crossVectors(R1, _fh); } else _o.crossVectors(u, R1).negate().negate(); if (_o.lengthSq() < 0.02) _o.copy(F1); this['fk' + S] = _o.clone(); place(q['thigh' + S], P[hi], u, _o); }
      if (q['shin' + S]) { const u = _uh.subVectors(P[kn], P[ft]).normalize(); _o.copy(this['fk' + S] || F1); place(q['shin' + S], P[kn], u, _o); }
      if (q['foot' + S]) { const f = _fh.subVectors(P[to], P[ft]).normalize(), u = _uh.subVectors(P[kn], P[ft]); u.addScaledVector(f, -u.dot(f)).normalize(); place(q['foot' + S], P[ft], u, f); }
      if (q['arm' + S]) { const u = _uh.subVectors(P[sh], P[el]).normalize(); if (q['fore' + S]) { _o.addVectors(P[sh], P[ha]).multiplyScalar(0.5).sub(P[el]); if (_o.lengthSq() < 4e-4) _o.copy(Fc); } else _o.copy(Fc); this['fa' + S] = _o.clone(); place(q['arm' + S], P[sh], u, _o); }
      if (q['fore' + S]) { const u = _uh.subVectors(P[el], P[ha]).normalize(); _o.copy(this['fa' + S] || Fc); place(q['fore' + S], P[el], u, _o); }
    }
  }
  dispose() { G.scene.remove(this.group); this.body.clear(); if (this.bb) this.bb.dispose(); }
}
const _pp = V(), _su = V(), _sf = V(), _sr = V(), _uc = V(), _fc = V(), _uh = V(), _fh = V(), _o = V(), _hq = V();
const _HA = new Float64Array(9), _HR = new Float64Array(9), _HD = new Float64Array(3 * 32);

/** Stumpf als Mesh: bei Soldaten genau in der Trennlinie des Stoffs, sonst (Zombies) eine allgemeine Wundfläche am Punkt pos mit Richtung o */
function stumpf(gelenk, teil, r, pos, o) {
  if (gelenk) { const q = schnittflaeche(gelenk, teil), m = new THREE.Mesh(q.geo, GORE); m.userData.mitte = q.mitte; m.castShadow = true; return m; }
  const m = new THREE.Mesh(STUMP, GORE); m.position.copy(pos).addScaledVector(o, r * 0.35); m.quaternion.setFromUnitVectors(_c.set(0, -1, 0), o); m.scale.set(r * 1.12, r * 0.8, r * 1.12);   // etwas vor dem Gelenk: die Hautformen der Zombies enden dort rund
  m.userData.mitte = m.position; return m;
}
/** Teile aus der Liste lodM nehmen, die zu den Gruppen gr gehören */
const nimm = (lodM, gr) => { const L = []; for (let i = lodM.length - 1; i >= 0; i--) { let o = lodM[i]; while (o && !gr.includes(o)) o = o.parent; if (o) L.unshift(...lodM.splice(i, 1)); } return L; };

/** Kette aus abgetrennten Baugruppen (Arm, Bein, Unterschenkel …) */
class Limb {
  constructor(pts, vels, v, groups, body, lodM, r, gelenk) {
    this.p = pts; this.o = pts.map((q, i) => q.clone().addScaledVector(v, -H).addScaledVector(i ? vels[i - 1] : v, -H * 0.5)); this.r = r;
    const spin = new THREE.Vector3(rand(-1, 1), rand(-0.6, 1), rand(-1, 1)).multiplyScalar(1.9); this.o.forEach((o, i) => o.addScaledVector(spin, -H * (i - (pts.length - 1) / 2)));
    this.rest = []; for (let i = 0; i < pts.length - 1; i++) this.rest.push(pts[i].distanceTo(pts[i + 1])); this.foot = pts.length > 2 && this.rest[this.rest.length - 1] < 0.2;
    this.age = 0; this.sleep = false; this.still = 0; this.body = body; this.lodM = lodM; this.lod = 0; this.group = new THREE.Group(); this.groups = groups; this.f = groups.map((g) => new THREE.Vector3(0, 0, -1).applyQuaternion(g.quaternion));
    for (const g of groups) this.group.add(g); const erste = body.frames.get(groups[0].userData.teil); this.bb = new BodyBatch(this.fig = { root: this.group, lodM }, body.extras); body.zeigen(this.bb);
    const m = stumpf(gelenk, groups[0].userData.teil, r, _a.set(0, 0, 0), UP); groups[0].add(m);
    G.scene.add(this.group); this.sync(); if (erste) this.body.add(erste, pts[0], { r: 0, soak: r * 2.2, run: 0, rate: 1 }); if (G.effects) G.effects.gore.bleed(groups[0], m.userData.mitte, new THREE.Vector3(0, 1, 0), 0.5, 2.6, 0);
  }
  step(h) {
    const P = this.p, O = this.o, W = G.world; let motion = 0;
    for (let i = 0; i < P.length; i++) { const p = P[i], o = O[i], vx = (p.x - o.x) * 0.996, vy = (p.y - o.y) * 0.996, vz = (p.z - o.z) * 0.996; o.copy(p); p.x += vx; p.y += vy - 9.81 * h * h; p.z += vz; motion += vx * vx + vy * vy + vz * vz; }
    const pair = (a, b, r, s = 0.5) => { _a.subVectors(P[b], P[a]); const l = _a.length() || 1e-6, df = (l - r) / l * s; P[a].addScaledVector(_a, df); P[b].addScaledVector(_a, -df); };
    for (let it = 0; it < 5; it++) {
      for (let k = 0; k < this.rest.length; k++) pair(k, k + 1, this.rest[k]);
      for (let k = 0; k + 2 < P.length; k++) { const s = this.rest[k] + this.rest[k + 1], l = P[k].distanceTo(P[k + 2]), ankle = this.foot && k === P.length - 3, lo = ankle ? s * 0.62 : s * 0.45, hi = ankle ? s * 0.95 : s * 0.985; if (l < lo) pair(k, k + 2, lo, 0.3); else if (l > hi) pair(k, k + 2, hi, 0.3); }
      for (let i = 0; i < P.length; i++) if (W.pushPoint(P[i], this.r * 0.85, _n)) { const o = O[i]; _a.subVectors(P[i], o); const vn = _a.dot(_n); _a.addScaledVector(_n, -vn).multiplyScalar(0.8); o.copy(P[i]).sub(_a); }
    }
    if (motion < 2e-6 * P.length) { if ((this.still += h) > 0.5) this.sleep = true; } else this.still = 0;
  }
  sync() {
    this.groups.forEach((g, k) => {
      const a = this.p[k], b = this.p[k + 1]; if (!b) return;
      if (this.foot && k === this.groups.length - 1) { const f = _fh.subVectors(b, a).normalize(), u = _uh.subVectors(this.p[k - 1], a); u.addScaledVector(f, -u.dot(f)).normalize(); place(g, a, u, f); return; }
      const u = _uh.subVectors(a, b).normalize(), f = this.f[k]; f.addScaledVector(u, -f.dot(u)); if (f.lengthSq() < 1e-4) f.set(u.z, u.x, u.y); f.normalize(); place(g, a, u, f);
    });
  }
  dispose() { G.scene.remove(this.group); this.body.clear(); this.bb.dispose(); }
}

/** Starres Einzelstück (Helm): vier Punkte, dreht und kullert frei */
class RigidPiece {
  constructor(g, body, lodM, v, cy, r, spin = 9) {
    this.g = g; this.r = r * 0.5; this.age = 0; this.sleep = false; this.still = 0; this.group = new THREE.Group(); this.cy = cy; g.updateWorldMatrix(true, false);
    const L = [[0, r, 0], [r * 0.94, -r * 0.33, 0], [-r * 0.47, -r * 0.33, r * 0.82], [-r * 0.47, -r * 0.33, -r * 0.82]].map((a) => new THREE.Vector3(...a)); this.L = L;
    this.p = L.map((l) => l.clone().setY(l.y + cy).applyMatrix4(g.matrixWorld)); const sp = new THREE.Vector3(rand(-spin, spin), rand(-spin, spin) * 0.55, rand(-spin, spin)), c = new THREE.Vector3(0, cy, 0).applyMatrix4(g.matrixWorld);
    this.o = this.p.map((p) => p.clone().addScaledVector(v, -H).addScaledVector(_a.subVectors(p, c).cross(sp).negate(), -H)); this.rest = []; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) this.rest.push([i, j, this.p[i].distanceTo(this.p[j])]);
    this.body = body; this.lodM = lodM; this.lod = 0; this.group.add(g); G.scene.add(this.group); this.bb = new BodyBatch({ root: this.group, lodM }, body.extras); body.zeigen(this.bb);
  }
  step(h) {
    const P = this.p, O = this.o; let motion = 0; for (let i = 0; i < 4; i++) { const p = P[i], o = O[i], vx = (p.x - o.x) * 0.997, vy = (p.y - o.y) * 0.997, vz = (p.z - o.z) * 0.997; o.copy(p); p.x += vx; p.y += vy - 9.81 * h * h; p.z += vz; motion += vx * vx + vy * vy + vz * vz; }
    for (let it = 0; it < 5; it++) { for (const [i, j, r] of this.rest) { _a.subVectors(P[j], P[i]); const l = _a.length() || 1e-6, d = (l - r) / l * 0.5; P[i].addScaledVector(_a, d); P[j].addScaledVector(_a, -d); } for (let i = 0; i < 4; i++) if (G.world.pushPoint(P[i], this.r, _n)) { _a.subVectors(P[i], O[i]); const vn = _a.dot(_n); _a.addScaledVector(_n, -vn).multiplyScalar(0.86); O[i].copy(P[i]).sub(_a).addScaledVector(_n, vn * 0.25 * (it === 4 ? 1 : 0)); } }
    if (motion < 4e-6) { if ((this.still += h) > 0.4) this.sleep = true; } else this.still = 0;
  }
  sync() {
    const [a, b, c, d] = this.p; _b.copy(b).add(c).add(d).divideScalar(3); const u = _uh.subVectors(a, _b).normalize(), x = _fh.subVectors(b, _b); x.addScaledVector(u, -x.dot(u)).normalize(); _d.crossVectors(x, u); _m.makeBasis(x, u, _d);
    this.g.quaternion.setFromRotationMatrix(_m); _c.copy(a).add(b).add(c).add(d).multiplyScalar(0.25); this.g.position.copy(_c).addScaledVector(u, -this.cy);
  }
  dispose() { G.scene.remove(this.group); this.body.clear(); this.bb.dispose(); }
}

export class Ragdolls {
  constructor() { this.list = []; this.gibs = []; this.acc = 0; this.max = 28; }
  clear() { for (const r of this.list) r.dispose(); this.list.length = 0; for (const g of this.gibs) g.dispose(); this.gibs.length = 0; }
  addGib(g) { if (this.gibs.length >= 40) this.gibs.shift().dispose(); this.gibs.push(g); }

  /** Ragdoll aus den Gelenkpunkten eines Soldaten. hit: { zone, point, dir, W (woundProfile) } oder { explosive, ix, iy, iz, blast } */
  spawn(points, vel, kit, hit, wounds) {
    if (this.list.length >= this.max) { const k = this.list.findIndex((r) => !r.live); if (k >= 0) this.list.splice(k, 1)[0].dispose(); }
    const r = new Ragdoll(points, vel, kit, wounds); this.list.push(r);
    if (wounds && wounds.active) r.bleeds = true;
    if (!hit) { r.reaction('torso', { point: null }, null); return r; }
    if (hit.explosive) {
      r.blastT = 0;
      for (let i = 0; i < N; i++) r.impulse(i, (hit.ix || 0) * MASS[i] / 20, (hit.iy || 0) * MASS[i] / 20, (hit.iz || 0) * MASS[i] / 20);
      r.bleeds = true; this.blastWounds(r, hit);
    } else {
      let best = 0, bd = Infinity; if (hit.point) for (let i = 0; i < N; i++) { const d = r.p[i].distanceToSquared(hit.point); if (ZONE(i) === hit.zone || !hit.zone) if (d < bd) { bd = d; best = i; } }
      r.reaction(hit.zone, hit, hit.W); if (hit.W && hit.point && hit.dir) r.hitBullet(best, hit.point, hit.dir, hit.W, true);
    }
    return r;
  }
  /** Sturz eines Lebenden (Beintreffer): Muskeln halten Kopf und Arme, die Hände fangen den Fall ab, danach greift eine Hand zur Wunde und er windet sich */
  live(points, vel, kit, soldier, { point, dir, W, s }) {
    const r = new Ragdoll(points, vel, kit, null, soldier), P = r.p, sp = Math.hypot(vel.x, vel.z), fwd = new THREE.Vector3().subVectors(P[FRNT], P[PACK]).setY(0).normalize(), mv = sp > 0.8 ? new THREE.Vector3(vel.x, 0, vel.z).normalize() : fwd; this.list.push(r); r.group.visible = false;
    const kn = s < 0 ? LKN : RKN, ft = s < 0 ? LFT : RFT, good = s < 0 ? [RHI, RKN, RFT] : [LHI, LKN, LFT], side = new THREE.Vector3().subVectors(P[s < 0 ? LHI : RHI], P[s < 0 ? RHI : LHI]).setY(0).normalize();
    r.sink = rand(0.45, 0.62); r.sinkT = 1.1; r.hold([HEAD, FACE, NECK, LSH, RSH, WST, PACK, FRNT, LEL, REL, LHA, RHA], rand(0.3, 0.45), 0.7); r.hold(good, rand(0.2, 0.4), 0.7);
    r.impulse(kn, dir.x * W.p * 1.8, dir.y * W.p, dir.z * W.p * 1.8); r.vel(kn, fwd.x * 1.1, -0.9, fwd.z * 1.1); r.vel(ft, -mv.x * sp * 0.35, 0, -mv.z * sp * 0.35);
    for (const i of [NECK, HEAD, FACE, LSH, RSH]) r.vel(i, side.x * 0.5 + mv.x * (0.35 + sp * 0.16), 0, side.z * 0.5 + mv.z * (0.35 + sp * 0.16));
    r.at(0.22, () => { for (const i of [LHA, RHA]) r.vel(i, mv.x * 1.9, -1.1, mv.z * 1.9); for (const i of [LEL, REL]) r.vel(i, mv.x * 0.9, -0.4, mv.z * 0.9); });   // Hände fangen den Sturz ab
    r.at(0.4, () => { for (const i of [HEAD, FACE]) r.vel(i, 0, 0.7, 0); });
    const part = (P[kn].distanceTo(point) < 0.2 || P[ft].distanceTo(point) < 0.25 ? 'shin' : 'thigh') + (s < 0 ? 'L' : 'R'); r.group.updateMatrixWorld(true);
    r.reach = { h: s < 0 ? LHA : RHA, part: part.startsWith('thigh') ? part : 'thigh' + part[4], local: new THREE.Vector3(0, -0.28, -0.06), from: 0.75, until: 9 };
    let t = 0.8; for (let k = 0; k < 6; k++) { t += rand(0.25, 0.6); r.at(t, () => { const u = _c.subVectors(P[NECK], P[PELV]).normalize(); r.vel(Math.random() < 0.7 ? kn : good[1], u.x * 0.6 + rand(-0.25, 0.25), 0.1, u.z * 0.6 + rand(-0.25, 0.25)); r.vel(HEAD, rand(-0.35, 0.35), 0.3, rand(-0.35, 0.35)); r.vel(WST, rand(-0.3, 0.3), 0, rand(-0.3, 0.3)); }); }
    return r;
  }
  /** Druckwelle trifft einen Lebenden: der Oberkörper wird stärker mitgerissen als die Beine, er fliegt ein Stück, schlägt auf und rappelt sich auf */
  druck(points, vel, kit, soldier, ux, uz, v, hoch) {
    const r = new Ragdoll(points, vel.clone(), kit, null, soldier), P = r.p, y0 = Math.min(P[LFT].y, P[RFT].y), H0 = Math.max(0.5, P[HEAD].y - y0); this.list.push(r); r.group.visible = false; r.sink = 0.3; r.sinkT = 0.5;
    r.hold([HEAD, FACE, NECK, LSH, RSH, WST, PACK, FRNT], 0.3, 0.5); const dreh = rand(-1, 1); 
    for (let i = 0; i < P.length; i++) { const h = Math.max(0, Math.min(1, (P[i].y - y0) / H0)), q = v * (0.45 + 0.7 * h); r.vel(i, ux * q - uz * dreh * h, hoch * (0.85 + rand(0, 0.25)), uz * q + ux * dreh * h); }
    r.at(0.12, () => { for (const i of [LHA, RHA]) r.vel(i, ux * -1.4, 1.2, uz * -1.4); });   // Arme rudern
    let t = 1; for (let k = 0; k < 4; k++) { t += rand(0.3, 0.6); r.at(t, () => { r.vel(HEAD, rand(-0.3, 0.3), 0.35, rand(-0.3, 0.3)); r.vel(Math.random() < 0.5 ? LKN : RKN, rand(-0.3, 0.3), 0.3, rand(-0.3, 0.3)); r.vel(Math.random() < 0.5 ? LHA : RHA, rand(-0.5, 0.5), 0.3, rand(-0.5, 0.5)); }); }
    return r;
  }
  release(r) { const i = this.list.indexOf(r); if (i >= 0) { this.list.splice(i, 1); r.dispose(); } }
  /** Handgranate: Splitterwunden auf der zugewandten Seite, sehr nah werden Glieder abgerissen */
  blastWounds(r, hit) {
    const B = hit.blast; if (!B) return; const c = new THREE.Vector3(B.x, B.y, B.z), P = r.p;
    for (let k = 0; k < Math.max(2, Math.round(11 - B.d * 2)); k++) {
      const i = [PELV, WST, NECK, LSH, RSH, LHI, RHI, LKN, RKN, HEAD][Math.floor(Math.random() * 10)], names = NEAR[i].filter((n) => r.parts[n]); if (!names.length) continue;
      const pt = P[i].clone().add(new THREE.Vector3(rand(-0.1, 0.1), rand(-0.1, 0.1), rand(-0.1, 0.1))), dir = pt.clone().sub(c).normalize(), tr = r.body.trace(names.map((n) => r.parts[n]), pt, dir);
      if (tr) r.body.add(r.body.frames.get(r._name(tr.inObj)), tr.entry, { r: rand(0.003, 0.009), soak: rand(0.03, 0.08), run: 0.06, ring: 1.9 });
    }
    if (B.d > 2.3) return;
    const n = B.d < 1.0 ? 2 + Math.floor(Math.random() * 3) : B.d < 1.6 ? 1 + Math.floor(Math.random() * 2) : (Math.random() < 0.55 ? 1 : 0);
    const cand = ['legL', 'legR', 'armL', 'armR', 'shinL', 'shinR', 'foreL', 'foreR'].map((nm) => { const L = LIMBS[nm]; return { nm, d: P[L.pts[0]].distanceTo(c) + (nm.length > 4 && B.d < 1.2 ? 0.25 : 0) + Math.random() * 0.3 }; }).sort((a, b) => a.d - b.d);
    let done = 0; for (const { nm } of cand) { if (done >= n) break; const L = LIMBS[nm], v = new THREE.Vector3().subVectors(P[L.pts[0]], c); v.y = Math.max(v.y, 0.2); v.normalize().multiplyScalar(4 + 5 * (1 - B.d / 2.3)); v.y += 1.8; if (r.sever(nm, v)) done++; }
  }
  /** Geschoss trifft einen Liegenden */
  bulletHit(h, b, E, v, point, dir) { const W = woundProfile(b.ammo, E, v, ZONE(h.i)); h.rag.hitBullet(h.i, point, dir, W); }

  /** Explosionsdruck auf alle Ragdolls: Impuls proportional zur Masse (gleichmäßige Geschwindigkeit, ca. 4 m/s bei 1 m, 1 m/s bei 3 m) */
  blast(x, y, z, power, radius) {
    for (const r of this.list) { const c = r.p[PELV]; if (Math.hypot(c.x - x, c.y - y, c.z - z) < radius + 1) r.blastT = r.age; }
    for (const r of this.list) for (let i = 0; i < N; i++) { const p = r.p[i], dx = p.x - x, dy = p.y - y + 0.5, dz = p.z - z, d = Math.hypot(dx, dy, dz); if (d > radius) continue; const k = power * (1 - d / radius) / (d + 0.3) * 0.045 / (d || 1); r.impulse(i, dx * k * MASS[i], (dy + 0.5) * k * MASS[i], dz * k * MASS[i]); }
    for (const g of this.gibs) for (let i = 0; i < g.p.length; i++) { const p = g.p[i], dx = p.x - x, dy = p.y - y + 0.5, dz = p.z - z, d = Math.hypot(dx, dy, dz); if (d > radius) continue; const k = power * (1 - d / radius) / (d + 0.3) * 0.045 / (d || 1) * H; g.o[i].x -= dx * k; g.o[i].y -= (dy + 0.5) * k; g.o[i].z -= dz * k; g.sleep = false; g.still = 0; }
  }
  raycast(ox, oy, oz, dx, dy, dz, maxT) {
    let best = null;
    for (const r of this.list) {
      if (r.live) continue;   // den Lebenden trifft die normale Trefferzone
      const c = r.p[PELV]; if ((c.x - ox) ** 2 + (c.z - oz) ** 2 > (maxT + 2) ** 2) continue;
      for (let i = 0; i < N; i++) { if (r.cut.has(i) || i === PACK || i === FRNT) continue; const p = r.p[i], t = raySphere(ox, oy, oz, dx, dy, dz, p.x, p.y, p.z, RAD[i] + 0.045); if (t >= 0 && t <= maxT && (!best || t < best.t)) best = { t, rag: r, i }; }
    }
    return best;
  }
  impulse(h, ix, iy, iz) { h.rag.impulse(h.i, ix, iy, iz); }

  /** Darstellung zwischen zwei Physikschritten interpolieren (ruckelfrei, auch in Zeitlupe) */
  _draw(o) { const k = Math.min(1, this.acc / H), p = o.p; o.rp = o.rp && o.rp.length === p.length ? o.rp : p.map(() => new THREE.Vector3()); for (let i = 0; i < p.length; i++) o.rp[i].lerpVectors(o.o[i], p[i], k); o.p = o.rp; o.sync(); o.p = p; }
  /** Detailstufe, Sichtkugel und Ruhe (die Knochen eines liegenden Körpers werden nicht mehr gerechnet) */
  _zeig(o, p, r) {
    if (!o.bb) return; if (G.camera) { const l = lodFor(G.camera.position.distanceTo(p), G.camera.fov); if (l !== o.lod) { o.lod = l; setLod(o.lodM, l); o.bb.setLod(l); } }
    o.bb.mitte(p, r); const k = o.bb.skel, still = o.sleep && o.age > 0.4; k.ruht = still ? k.ruht || 1 : 0;
  }
  update(dt) {
    this.acc = Math.min(this.acc + dt, 0.05);
    while (this.acc >= H) { this.acc -= H; for (const r of this.list) if (!r.sleep) r.step(H); for (const g of this.gibs) if (!g.sleep) g.step(H); }
    for (let i = this.gibs.length - 1; i >= 0; i--) { const g = this.gibs[i]; g.age += dt; if (!g.sleep || g.age < 0.2) this._draw(g); this._zeig(g, g.p[0], 1.3); g.body.update(dt, !g.sleep); if (g.age > 45) { g.dispose(); this.gibs.splice(i, 1); } }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i]; r.age += dt;
      if (r.events.length) for (let k = r.events.length - 1; k >= 0; k--) if (r.events[k].t <= r.age) { const e = r.events[k]; r.events.splice(k, 1); e.fn(); r.sleep = false; r.still = 0; }
      if (!r.sleep || r.age < 0.2) this._draw(r);
      if (r.live) { if (!r.live.alive) { r.dispose(); this.list.splice(i, 1); } continue; }
      r.body.update(dt, !r.sleep);
      this._zeig(r, r.p[PELV], 1.7);
      // Lache: unter der stärksten Blutung; am Kopf größer und schneller
      if (!r.pooled && r.bleeds && G.effects && G.world && (r.sleep || r.age > 2.2)) {
        r.pooled = 1; const head = r.headDep > 0, c = head ? r.p[HEAD] : _c.addVectors(r.p[PELV], r.p[NECK]).multiplyScalar(0.5);
        G.effects.gore.pool(c.x, G.world.groundHeight(c.x, c.z, c.y + 0.3, 0), c.z, (head ? 0.75 : 0.55) + Math.random() * 0.4, head ? 1.3 : 0.9);
        if (r.cut.size > 1) { const k = r.cut.has(LKN) ? LHI : r.cut.has(RKN) ? RHI : r.cut.has(LEL) ? LSH : r.cut.has(REL) ? RSH : PELV, q = r.p[k]; G.effects.gore.pool(q.x, G.world.groundHeight(q.x, q.z, q.y + 0.3, 0), q.z, 0.8 + Math.random() * 0.3, 1.6); }
      }
      if (r.age > 45) { r.dispose(); this.list.splice(i, 1); }
    }
  }
}
export const RAG = { HEAD, NECK, PELV, LSH, RSH, LEL, REL, LHA, RHA, LHI, RHI, LKN, RKN, LFT, RFT, N };
