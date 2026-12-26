import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FF } from './body.js';
import { teil, HAUT, NASS, fb, ss, lin, mix } from './zombiekoerper.js';
import { weld } from '../core/weld.js';
import { G } from '../core/context.js';
import { angleDiff, clamp, lerp, rand, makeRng } from '../core/utils.js';
import { raySphere, rayCapsule } from '../combat/ballistics.js';
import { woundProfile } from './wounds.js';
import { exposure } from '../ai/vision.js';
import { bewegt } from '../core/geteilt.js';
const _see = new THREE.Vector3();

// Großes Monster: ausgezehrter, gut 3 m langer Leib auf sechs langen Beinen mit Knochenspitzen, zwei Fangarme mit Pranken und langen Krallen,
// augenloser Schädel mit gespaltenem Unterkiefer. An der Flanke liegen die Rippen frei, Dornen auf dem Rücken.
// Gang: Dreifußgang – drei Beine stehen fest, drei schwingen; der Körper folgt den Füßen (Hang, Höhe, Neigung).
// Verhalten: schleicht heran, bäumt sich brüllend auf, stürmt los, packt mit den Krallen zu und zerreißt sein Opfer.
// Schwachstelle Kopf; Beine lassen sich abschießen (es humpelt dann), Explosionen wirken voll.

const SID0 = 9000;
let MID = 0;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- Aussehen
// Formen: tools/formen/figur/monster.mjs. Farbe je Ecke mal Hauttextur der Zombies: graubraune, gespannte Haut; wo sie fehlt nasses, dunkles Fleisch; Knochen und Krallen vergilbt.
/** gebogene Kralle / Dorn / Zahn: Kegel, der sich zur Spitze hin krümmt (entlang -Y, Krümmung nach -Z) */
function hookGeo(len, r, bend, seg = 7, S = 8) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= S; j++) {
    const t = j / S, rr = r * (1 - t) ** 1.15 + 0.0015, cz = -bend * t * t * len, cy = -t * len * (1 - 0.3 * bend * t);
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; pos.push(Math.cos(a) * rr * 0.7, cy, cz + Math.sin(a) * rr); uv.push(i / seg, t); }
  }
  for (let j = 0; j < S; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const place = (g, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s)); return g.clone().applyMatrix4(m); };
const merge = (list) => { const l = list.map((g) => (g.index ? g.toNonIndexed() : g)); for (const g of l) { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); } return mergeGeometries(l); };


const HF = lin('#6d5f50'), HD = lin('#2f2521'), HG = lin('#7f7360'), HR = lin('#5a2f27'), FL = lin('#4a100c'), FD = lin('#170403'), FS = lin('#8a5a44'), BL = lin('#2c0705'), KN = lin('#8f8061'), KD = lin('#3a2c1c');
/** Haut mit wunden Stellen; offen(p) 0 … 1 = hier liegt Fleisch frei, dunkel(p) = Schmutz/Schatten */
const leder = (offen = () => 0, dunkel = () => 0) => (p, n, w) => {
  const [x, y, z] = p, a = fb(x * 3.1, y * 3.1, z * 2.2), b = fb(x * 11, y * 11, z * 8), c = HF.slice(); mix(c, HG, ss(0.5, 0.8, b) * 0.7); mix(c, HR, ss(0.48, 0.72, a) * 0.75); mix(c, HD, ss(0.55, 0.25, fb(x * 5 + 9, y * 5, z * 4)) * 0.8);
  mix(c, HD, clamp(dunkel(p, n), 0, 1) * 0.85); c.forEach((v, i) => (c[i] = v * (0.82 + w * 0.7)));
  const o = clamp(offen(p, n) * 1.5 - 0.5 + (b - 0.5) * 1.1, 0, 1), f = FL.slice(); mix(f, FD, ss(0.6, 0.25, b)); mix(f, FS, ss(0.66, 0.85, fb(x * 26, y * 26, z * 6)) * 0.55); mix(c, f, o);
  const blut = ss(0.66, 0.8, fb(x * 4 + 3, y * 1.6, z * 4 + 5)) * 0.8; mix(c, BL, blut); return [...c, 0.72 - Math.max(o, blut) * 0.42];
};
const knochen = (rot = 0.5) => (p, n, w) => { const a = fb(p[0] * 16, p[1] * 16, p[2] * 16), c = KN.slice(); mix(c, KD, ss(0.35, 0.75, a) * 0.75); mix(c, BL, ss(0.72 - rot * 0.4, 0.95 - rot * 0.35, fb(p[0] * 7 + 4, p[1] * 7, p[2] * 7))); return [...c.map((v) => v * (0.85 + w * 0.5)), 0.42]; };
/** Krallen, Zähne, Dorne: vom Ansatz (dunkel, blutig) zur Spitze heller bzw. bei Krallen umgekehrt schwarz */
const horn = (spitze = '#19130e', len = 0.3, grund = '#6e5f45') => { const g = lin(grund), s = lin(spitze); return (p) => { const t = clamp(-p[1] / len, 0, 1), a = fb(p[0] * 60, p[1] * 9, p[2] * 60), c = g.slice(); mix(c, s, ss(0.25, 0.95, t)); mix(c, BL, ss(0.3, 0, t) * 0.7); return [...c.map((v) => v * (0.7 + a * 0.6)), 0.3]; }; };
const schleim = (hell, dunkel) => { const h = lin(hell), d = lin(dunkel); return (p, n, w) => { const c = h.slice(); mix(c, d, ss(0.65, 0.3, fb(p[0] * 20, p[1] * 20, p[2] * 14))); return [...c.map((v) => v * (0.75 + w * 0.8)), 0.24]; }; };
let GEO = null;
function geometries() {
  if (GEO) return GEO;
  const F = (n, male, o) => teil(FF.raw('monster', n, false), male, { T: 0.7, rep: 2, ...o }), zs = { achse: 'z' }, H = (g, male, o) => weld(teil(g, male, { T: 0.5, ...o })), D = (x, y, z, a, b, c, X, Y, Z) => Math.hypot((x - a) / X, (y - b) / Y, (z - c) / Z);
  const wund = ([x, y, z]) => Math.max(ss(1.22, 0.86, D(x, y, z, 0.425, 0.07, -0.39, 0.19, 0.2, 0.3)), ss(1.3, 0.86, D(x, y, z, -0.43, 0.11, 1.08, 0.13, 0.12, 0.17)), ss(0.68, 0.8, fb(x * 2.6 + 11, y * 2.6, z * 1.9)) * 0.85), bauch = ([x, y, z]) => ss(-0.1, -0.42, y) * 0.8;
  // Dornen auf den Wirbeln, dazu Zähne: ungleich lang, leicht verdreht
  const r = makeRng(4242), dorn = [], zahnO = [], zahnU = [];
  for (let i = 0; i < 15; i++) { const z = -0.8 + i * 0.185, y = z < 0 ? 0.37 : z < 0.5 ? 0.305 + z * 0.12 : 0.44 - Math.max(0, z - 1) * 0.2; dorn.push(place(hookGeo(0.13 + Math.sin(i / 14 * Math.PI) * 0.2 * (0.75 + r() * 0.5), 0.026 + r() * 0.008, 0.55, 9, 9), (r() - 0.5) * 0.02, y, z, Math.PI + 0.75 + (r() - 0.5) * 0.25, 0, (r() - 0.5) * 0.3)); }
  for (const s of [-1, 1]) for (let i = 0; i < 15; i++) { const z = -0.12 - i * 0.0355, t = i / 14, x = 0.112 - t * 0.072 - (i > 12 ? 0.012 : 0), lang = i > 9 && i < 13 ? 0.085 : 0.034 + r() * 0.03; zahnO.push(place(hookGeo(lang, 0.0075 + lang * 0.06, 0.35, 8, 7), s * x, -0.045, z, (r() - 0.5) * 0.3, 0, s * (0.16 + (r() - 0.5) * 0.3))); }
  for (let i = 0; i < 14; i++) { const t = i / 13, z = -0.13 - t * 0.47, x = 0.026 - t * 0.066, lang = i > 10 ? 0.075 : 0.03 + r() * 0.03; zahnU.push(place(hookGeo(lang, 0.007 + lang * 0.06, 0.3, 8, 7), x, 0.0, z, Math.PI + (r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35)); }
  const finger = [[-0.0776, -0.268, -0.096, 0.3], [0, -0.268, -0.096, 0], [0.0776, -0.268, -0.096, -0.3]].map(([x, y, z, rz], i) => place(hookGeo(i === 1 ? 0.46 : 0.4, 0.024, 0.75, 10, 14), x * 1.12, y, z, 0.35, 0, -rz * 0.6)); finger.push(place(hookGeo(0.24, 0.017, 0.7, 9, 10), 0.104, -0.14, -0.062, 0.5, 0, 0.2));
  const offenA = (p) => ss(0.64, 0.8, fb(p[0] * 7 + 2, p[1] * 2.2, p[2] * 7)), schwarz = (y0, y1) => (p) => ss(y0, y1, p[1]);
  const maul = (p) => ss(0.0, -0.05, p[1]) * 0.95, zahnf = horn('#b9aa84', 0.06, '#6b4f2c'), kralle = (base) => { const f = horn('#0f0c0a', 0.4, '#5a4c38'); return (p) => f([p[0], p[1] - base, p[2]]); };
  GEO = {
    rumpf: weld(F('rumpf', leder(wund, bauch), { ...zs, rep: 4 })), rippen: weld(F('rippen', knochen(0.7), zs)), dorn: H(merge(dorn), (p) => { const c = knochen(0.2)(p, null, 0); const t = ss(0.4, 0.62, p[1]); return [...mix([c[0], c[1], c[2]], KD, t * 0.8), 0.4]; }),
    hals: weld(F('hals', leder((p) => ss(0.55, 0.75, fb(p[0] * 6, p[1] * 6, p[2] * 3))), { ...zs, rep: 3 })), schaedel: weld(F('schaedel', (() => { const l = leder((p) => Math.max(maul(p), ss(0.055, 0.02, Math.hypot(Math.abs(p[0]) - 0.12, p[1] + 0.034, (p[2] + 0.33) * 0.4))), (p) => ss(0.07, 0.03, Math.hypot(Math.abs(p[0]) - 0.115, p[1] - 0.052, p[2] + 0.178))), k = knochen(0.25); return (p, n, w) => { const c = l(p, n, w), b = ss(0.5, 0.64, fb(p[0] * 9, p[1] * 9, p[2] * 6 + 2) * 0.6 + ss(0.1, 0.18, p[1]) * 0.34 + ss(-0.42, -0.6, p[2]) * 0.16); const q = k(p, n, w), o = mix(c.slice(0, 3), q, b); return [...o, c[3] + (0.45 - c[3]) * b]; }; })(), { ...zs, T: 0.4 })),
    gaumen: weld(F('gaumen', schleim('#4c1a18', '#1a0605'), zs)), zunge: weld(F('zunge', schleim('#5a2320', '#260a0a'), zs)), zahnO: H(merge(zahnO), (p) => zahnf([p[0], p[1] + 0.045, p[2]])), zahnU: H(merge(zahnU), (p) => zahnf([p[0], -p[1], p[2]])),
    kiefer: weld(F('kiefer', leder((p) => Math.max(ss(0.0, 0.03, p[1]), ss(0.6, 0.75, fb(p[0] * 9, p[1] * 9, p[2] * 5)))), { ...zs, T: 0.4 })), kieferL: weld(F('kiefer', leder((p) => Math.max(ss(0.0, 0.03, p[1]), ss(0.6, 0.75, fb(p[0] * 9, p[1] * 9, p[2] * 5)))), { ...zs, T: 0.4, mir: true })), zahnUL: H(merge(zahnU), (p) => zahnf([p[0], -p[1], p[2]]), { mir: true }),
    oberbein: weld(F('oberbein', leder(offenA, schwarz(-1.0, -1.3)))), strang: weld(F('strang', schleim('#7a4a3c', '#3a1410'))), knie: weld(F('knie', leder((p) => ss(0.62, 0.8, fb(p[0] * 14, p[1] * 14, p[2] * 14))))), unterbein: weld(F('unterbein', leder((p) => offenA(p) * 0.8, schwarz(-0.9, -1.6)))), kante: weld(F('kante', knochen(0.35))), dornF: H(hookGeo(0.32, 0.036, 0.15, 10, 10), kralle(0)),
    oberarm: weld(F('oberarm', leder(offenA))), unterarm: weld(F('unterarm', leder(offenA, schwarz(-0.4, -0.85)))), pranke: weld(F('pranke', leder((p) => ss(0.62, 0.8, fb(p[0] * 12, p[1] * 12, p[2] * 12)), () => 0.75))), krallen: H(merge(finger), kralle(-0.26)),
  };
  return GEO;
}

// ---------------------------------------------------------------- Monster
// Hüftpunkte der Beine im Körperraum (x seitlich, z längs, vorne = -Z), Ruhepunkte der Füße
const HIPS = [[-0.38, 0.05, -0.55], [0.38, 0.05, -0.55], [-0.45, 0.0, 0.05], [0.45, 0.0, 0.05], [-0.42, 0.02, 0.7], [0.42, 0.02, 0.7]];
const FEET = [[-1.55, -1.3], [1.55, -1.3], [-1.8, 0.1], [1.8, 0.1], [-1.5, 1.35], [1.5, 1.35]];
const GROUP = [0, 1, 1, 0, 0, 1];   // Dreifußgang: L0 R1 L2 | R0 L1 R2
const FEM = 1.3, TIB = 1.65 + 0.28;

export class Monster {
  constructor() {
    this.id = SID0 + MID++; this.n = MID;
    this.team = 1; this.name = 'Reißer'; this.isPlayer = false; this.monster = true;
    this.brain = null; this.kills = 0; this.deaths = 0; this.score = 0;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0;
    this.alive = false; this.health = 1300; this.maxHp = 1300; this.stance = 'stand'; this.weapons = []; this.wi = 0;
    this.hb = { pts: [] }; this.legHp = new Array(6).fill(260); this.lost = new Array(6).fill(false);
    this.build();
  }
  get weapon() { return null; }
  height() { return 2.3; }
  eyeY() { return 1.9; }
  eyePos(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + 1.9, this.pos.z); }

  build() {
    const HA = HAUT(), NA = NASS(), Gm = geometries(), root = this.root = new THREE.Group(), mesh = (g, m, p) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; p.add(o); return o; };
    const body = this.body = new THREE.Group(); root.add(body);
    mesh(Gm.rumpf, HA, body); mesh(Gm.rippen, NA, body); mesh(Gm.dorn, NA, body);
    // Hals und Kopf
    const neck = this.neck = new THREE.Group(); neck.position.set(0, 0.12, -1.0); body.add(neck); mesh(Gm.hals, HA, neck);
    const head = this.head = new THREE.Group(); head.position.set(0, 0.08, -0.32); neck.add(head);
    mesh(Gm.schaedel, HA, head); mesh(Gm.gaumen, NA, head); mesh(Gm.zahnO, NA, head); const zunge = this.zunge = mesh(Gm.zunge, NA, head);
    // Unterkiefer: zwei Hälften, hinten am Schädel angelenkt; öffnen nach unten und spreizen sich zur Seite
    this.flaps = [];
    for (const s of [-1, 1]) { const f = new THREE.Group(); f.position.set(s * 0.075, -0.1, 0.08); head.add(f); mesh(s < 0 ? Gm.kieferL : Gm.kiefer, HA, f); mesh(s < 0 ? Gm.zahnUL : Gm.zahnU, NA, f); this.flaps.push({ f, s }); }
    // Beine
    this.legs = [];
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1, hip = new THREE.Object3D(); hip.position.set(...HIPS[i]); body.add(hip);
      const fem = new THREE.Group(), tib = new THREE.Group(); root.add(fem, tib);
      mesh(Gm.oberbein, HA, fem); mesh(Gm.strang, NA, fem); mesh(Gm.knie, HA, tib);
      mesh(Gm.unterbein, HA, tib); mesh(Gm.kante, NA, tib); const tp = mesh(Gm.dornF, NA, tib); tp.position.y = -1.61;
      this.legs.push({ i, s, hip, fem, tib, foot: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, h: 0, planted: true, knee: new THREE.Vector3(), hipW: new THREE.Vector3() });
    }
    // Fangarme
    this.arms = [];
    for (const s of [-1, 1]) {
      const sh = new THREE.Object3D(); sh.position.set(s * 0.42, 0.0, -0.78); body.add(sh);
      const up = new THREE.Group(), fo = new THREE.Group(); root.add(up, fo);
      mesh(Gm.oberarm, HA, up); mesh(Gm.unterarm, HA, fo); const cl = mesh(Gm.pranke, HA, fo); mesh(Gm.krallen, NA, cl); cl.position.y = -0.8; cl.rotation.y = s * 0.3;
      this.arms.push({ s, sh, up, fo, cl, el: new THREE.Vector3(), hand: new THREE.Vector3(), shW: new THREE.Vector3() });
    }
    bewegt(root); root.visible = false; G.scene.add(root);
  }

  spawn(x, z, yaw, hp = 1300) {
    const y = G.world.groundHeight(x, z, G.world.heightAt(x, z) + 1.0);
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.alive = true; this.health = this.maxHp = hp;
    this.legHp.fill(260); this.lost.fill(false); this.dead = null;
    for (const L of this.legs) { L.fem.visible = L.tib.visible = true; }
    this.state = 'stalk'; this.stateT = 0; this.atkT = 0; this.roared = false; this.lastSeen = null; this.path = null; this.pathIdx = 0; this.repathT = 0; this.flinch = 0; this.dmgAcc = 0; this.stagger = 0;
    this.bodyH = 1.35; this.bodyY = y + this.bodyH; this.pitchB = 0; this.rollB = 0; this.mouth = 0; this.rear = 0; this.breathT = 0; this.stepSnd = 0; this.growlT = rand(2, 5); this.lungeDir = null; this.spawnTime = G.time;
    this.root.visible = true; this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0);
    // Füße an ihre Ruheplätze
    this._bodyMatrix();
    for (const L of this.legs) { this._rest(L, _a); L.foot.copy(_a); L.from.copy(_a); L.to.copy(_a); L.t = 1; L.planted = true; }
    this.animate(0); this.updateHitboxes();
  }

  // ---------------------------------------------------------------- Verhalten
  update(dt) {
    if (!this.alive) return;
    const P = G.player && G.player.s; this.stateT += dt; this.flinch = Math.max(0, this.flinch - dt * 2.5); this.dmgAcc = Math.max(0, this.dmgAcc - dt * 60);
    const lostL = this.lost.filter(Boolean).length, slow = 1 - lostL * 0.17;
    let want = 0, face = null, gx, gz;
    const dP = P ? Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z) : 1e9;
    let sees = false;
    if (P && P.alive && (this._seeT = (this._seeT || 0) - dt) <= 0) {
      this._seeT = 0.3;
      const F = G.flashlight, lit = F && F.k > 0.5;
      this._sees = dP < (lit ? 55 : 28) && exposure(_see.set(this.pos.x, this.pos.y + 1.8, this.pos.z), P, true).v > 0.12;
    }
    sees = P && P.alive && this._sees;
    if (sees) { this.lastSeen = P.pos.clone(); this.seenT = G.time; }
    // Knurren, Atmen
    if ((this.growlT -= dt) <= 0) { this.growlT = this.state === 'charge' ? rand(1.5, 3) : rand(3.5, 8); if (G.audio) G.audio.monster(this.state === 'stalk' ? 'growl' : 'snarl', this.pos.x, this.pos.y + 1.6, this.pos.z); }
    if (this.stagger > 0) { this.stagger -= dt; want = 0; }
    else switch (this.state) {
      case 'stalk': {   // zieht zur Kartenmitte (zum Lager) und streift dort umher; eine frische Spur des Spielers verfolgt es
        const C = G.horde && G.horde.camp ? G.horde.camp.pos : null;
        if (this.lastSeen && G.time - (this.seenT ?? -99) < 10) { gx = this.lastSeen.x; gz = this.lastSeen.z; if (Math.hypot(gx - this.pos.x, gz - this.pos.z) < 3) this.seenT = -99; }
        else if (C) {
          if (!this.patrol || Math.hypot(this.patrol.x - this.pos.x, this.patrol.z - this.pos.z) < 4 || G.time > this.patrolT) {
            const a = Math.random() * Math.PI * 2, r = rand(5, 16), q = G.nav.randomNear(C.x + Math.cos(a) * r, C.z + Math.sin(a) * r, 5);
            this.patrol = q || { x: C.x, z: C.z }; this.patrolT = G.time + rand(12, 25);
          }
          gx = this.patrol.x; gz = this.patrol.z;
        } else if (P && P.alive) { gx = P.pos.x; gz = P.pos.z; }
        want = 2.3;
        if (sees && dP < 30) { this.state = this.roared ? 'charge' : 'roar'; this.stateT = 0; if (!this.roared && G.audio) G.audio.monster('roar', this.pos.x, this.pos.y + 1.8, this.pos.z); }
        break;
      }
      case 'roar': {   // bäumt sich auf, reißt das Maul auf
        want = 0; if (P) face = P.pos; this.roared = true;
        if (this.stateT > 1.6) { this.state = 'charge'; this.stateT = 0; }
        break;
      }
      case 'charge': {
        if (!P || !P.alive) { this.state = 'stalk'; break; }
        gx = P.pos.x; gz = P.pos.z; want = 5.7; face = null;
        if (!sees && this.stateT > 2 && dP > 14) { this.state = 'stalk'; this.stateT = 0; }
        if (dP < 3.0 && Math.abs(P.pos.y - this.pos.y) < 2) { this.state = 'attack'; this.stateT = 0; this.atkT = 0; this.lungeDir = Math.atan2(-(P.pos.x - this.pos.x), -(P.pos.z - this.pos.z)); if (G.audio) G.audio.monster('attack', this.pos.x, this.pos.y + 1.8, this.pos.z); }
        break;
      }
      case 'attack': {   // ausholen (0,55 s), zupacken
        want = this.stateT < 0.55 ? 1.5 : 0; face = P && P.alive ? P.pos : null;
        if (this.stateT >= 0.55 && !this._struck) { this._struck = true; this._strike(P); }
        if (this.stateT > (this._tore ? 3.2 : 1.4)) { this.state = this._tore ? 'feed' : 'charge'; this.stateT = 0; this._struck = false; }
        break;
      }
      case 'feed': {   // über dem Opfer: reißt weiter, bis der Spieler wieder einsteigt
        want = 0; if (P && P.alive) { this.state = 'stalk'; this.stateT = 0; this._tore = false; this.roared = false; }
        break;
      }
    }
    // Bewegung: Weg über das Navigationsgitter, wenn die direkte Linie versperrt ist
    let tx = gx, tz = gz;
    if (gx !== undefined) {
      const direct = Math.hypot(gx - this.pos.x, gz - this.pos.z) < 26 && G.nav.lineWalkable(this.pos.x, this.pos.z, gx, gz);
      if (!direct) {
        const end = this.path && this.path[this.path.length - 1];
        if ((!this.path || this.pathIdx >= this.path.length || (end && Math.hypot(end.x - gx, end.z - gz) > 6)) && G.time > this.repathT && G.nav.budget > 0) { G.nav.budget--; this.path = G.nav.findPath(this.pos.x, this.pos.z, gx, gz, 5000, true); this.pathIdx = 1; this.repathT = G.time + 1.2; }
        const p = this.path && this.path[this.pathIdx]; if (p) { tx = p.x; tz = p.z; if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1.4) this.pathIdx++; }
      }
    }
    const fx = face ? face.x : tx, fz = face ? face.z : tz;
    if (fx !== undefined) { const wy = Math.atan2(-(fx - this.pos.x), -(fz - this.pos.z)), tr = (this.state === 'charge' ? 1.9 : this.state === 'attack' ? 2.6 : 1.4) * dt; this.yaw += clamp(angleDiff(this.yaw, wy), -tr, tr); }
    const da = fx !== undefined ? Math.abs(angleDiff(this.yaw, Math.atan2(-(fx - this.pos.x), -(fz - this.pos.z)))) : 0;
    const sp = want * slow * Math.max(0, Math.cos(Math.min(da, 1.5))) * (1 - this.flinch * 0.6);
    const vx = -Math.sin(this.yaw) * sp, vz = -Math.cos(this.yaw) * sp, acc = (this.state === 'charge' ? 6 : 4) * dt;
    this.vel.x += clamp(vx - this.vel.x, -acc, acc); this.vel.z += clamp(vz - this.vel.z, -acc, acc);
    const bx = this.pos.x, bz = this.pos.z;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    G.world.pushOut(this.pos, 0.6, 2.0, 0.6);
    if (dt > 0) { const v0 = Math.hypot(this.vel.x, this.vel.z), x = (this.pos.x - bx) / dt, z = (this.pos.z - bz) / dt, l = Math.hypot(x, z), k = l > v0 ? v0 / (l || 1) : 1; this.vel.x = x * k; this.vel.z = z * k; }   // aus einem Hindernis geschoben werden gibt keinen Schwung
    const B = G.map.bounds; this.pos.x = clamp(this.pos.x, B.minX, B.maxX); this.pos.z = clamp(this.pos.z, B.minZ, B.maxZ);
    this.pos.y = G.world.groundHeight(this.pos.x, this.pos.z, this.pos.y + 1.2);
    // Spieler wegschieben (der Körper ist groß)
    if (P && P.alive && dP < 1.5 && this.state !== 'attack') { const k = (1.5 - dP) / (dP || 1); P.pos.x += (P.pos.x - this.pos.x) * k * 0.5; P.pos.z += (P.pos.z - this.pos.z) * k * 0.5; }
  }
  /** Zupacken: trifft der Griff (Spieler noch nah und vorn), wird er zerrissen */
  _strike(P) {
    if (!P || !P.alive) return;
    const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz), off = Math.abs(angleDiff(this.yaw, Math.atan2(-dx, -dz)));
    if (d > 3.4 || off > 0.85 || Math.abs(P.pos.y - this.pos.y) > 2.2) { if (G.audio) G.audio.monster('miss', this.pos.x, this.pos.y + 1.5, this.pos.z); return; }
    this._tore = true;
    const at = new THREE.Vector3(P.pos.x, P.pos.y + 1.1, P.pos.z), dir = new THREE.Vector3(dx, 0, dz).normalize();
    // Ragdoll des Spielers zerreißen: Arme und Beine ab, Rumpf aufgerissen
    P.onRagdoll = (r) => {
      const fling = (n, side, up) => { const v = new THREE.Vector3(-dir.z * side, 0, dir.x * side).multiplyScalar(rand(2.5, 4.5)).addScaledVector(dir, rand(-1.5, 1.5)); v.y = up; r.sever(n, v); };
      fling(Math.random() < 0.5 ? 'armL' : 'foreL', -1, rand(2, 3.5)); fling(Math.random() < 0.5 ? 'armR' : 'foreR', 1, rand(2, 3.5));
      r.at(0.25, () => fling(Math.random() < 0.6 ? 'legL' : 'shinL', -1, rand(1.5, 2.5)));
      if (Math.random() < 0.6) r.at(0.45, () => fling(Math.random() < 0.6 ? 'legR' : 'shinR', 1, rand(1.5, 2.5)));
      for (let i = 0; i < 19; i++) r.impulse(i, dir.x * 6, 7, dir.z * 6);
      r.bleeds = true;
    };
    P.damage(9999, this, { weapon: 'Zerrissen', zone: 'torso' });
    delete P.onRagdoll;
    if (G.audio) { G.audio.monster('tear', at.x, at.y, at.z); G.audio.zombie('bite', at.x, at.y, at.z, 3); }
    const E = G.effects; if (E) {
      const B = E.gore;
      B.mist(at.x, at.y, at.z, dir.x, 1.2, dir.z, 18, 4, 0.12, 0.6);
      for (let i = 0; i < 70; i++) B.drop(at.x, at.y, at.z, rand(-3.5, 3.5) + dir.x * 2, rand(0.5, 4.5), rand(-3.5, 3.5) + dir.z * 2, rand(0.004, 0.012));
      for (let i = 0; i < 18; i++) B.bit(at.x, at.y, at.z, rand(-3, 3), rand(1, 4), rand(-3, 3), rand(0.02, 0.06), Math.random() < 0.2);
      for (let i = 0; i < 6; i++) { const gx = at.x + rand(-1.6, 1.6), gz = at.z + rand(-1.6, 1.6); B.stain(gx, G.world.groundHeight(gx, gz, at.y, 0), gz, 0, 1, 0, rand(0.25, 0.6), 0); }
      B.pool(P.pos.x, G.world.groundHeight(P.pos.x, P.pos.z, P.pos.y + 0.5, 0), P.pos.z, 1.4, 1.6);
    }
    if (G.player) G.player.addShake(1.4);
  }
  onDamaged() {}
  nearMiss() {}

  // ---------------------------------------------------------------- Treffer
  raycast(ox, oy, oz, dx, dy, dz, maxT) {
    const P = this.hb.pts; if (!P.length) return null;
    let best = maxT, zone = null, t;
    t = raySphere(ox, oy, oz, dx, dy, dz, P[0].x, P[0].y, P[0].z, 0.27); if (t >= 0 && t < best) { best = t; zone = 'head'; }
    t = rayCapsule(ox, oy, oz, dx, dy, dz, P[1].x, P[1].y, P[1].z, P[2].x, P[2].y, P[2].z, 0.5); if (t >= 0 && t < best) { best = t; zone = 'torso'; }
    t = rayCapsule(ox, oy, oz, dx, dy, dz, P[2].x, P[2].y, P[2].z, P[3].x, P[3].y, P[3].z, 0.56); if (t >= 0 && t < best) { best = t; zone = 'torso'; }
    t = rayCapsule(ox, oy, oz, dx, dy, dz, P[0].x, P[0].y, P[0].z, P[1].x, P[1].y, P[1].z, 0.16); if (t >= 0 && t < best) { best = t; zone = 'neck'; }
    for (let i = 0; i < 6; i++) {
      if (this.lost[i]) continue; const L = this.legs[i];
      t = rayCapsule(ox, oy, oz, dx, dy, dz, L.hipW.x, L.hipW.y, L.hipW.z, L.knee.x, L.knee.y, L.knee.z, 0.15); if (t >= 0 && t < best) { best = t; zone = 'leg' + i; }
      t = rayCapsule(ox, oy, oz, dx, dy, dz, L.knee.x, L.knee.y, L.knee.z, L.foot.x, L.foot.y, L.foot.z, 0.09); if (t >= 0 && t < best) { best = t; zone = 'leg' + i; }
    }
    for (const A of this.arms) { t = rayCapsule(ox, oy, oz, dx, dy, dz, A.shW.x, A.shW.y, A.shW.z, A.el.x, A.el.y, A.el.z, 0.12); if (t >= 0 && t < best) { best = t; zone = 'arm'; } t = rayCapsule(ox, oy, oz, dx, dy, dz, A.el.x, A.el.y, A.el.z, A.hand.x, A.hand.y, A.hand.z, 0.08); if (t >= 0 && t < best) { best = t; zone = 'arm'; } }
    return zone ? { t: best, zone } : null;
  }
  onBulletHit(b, E, zone, x, y, z, dx, dy, dz) {
    const leg = /^leg\d$/.test(zone) ? +zone[3] : -1, zn = zone.startsWith('leg') ? 'leg' : zone === 'neck' ? 'torso' : zone;
    const W = woundProfile(b.ammo, E, b.vel.length(), zn === 'head' ? 'torso' : zn); W.through = false;   // der massige Körper hält jedes Geschoss auf
    let dmg = b.dmg ?? 1.35 * Math.sqrt(E) * (zone === 'head' ? 2.6 : zone === 'neck' ? 1.6 : leg >= 0 ? 0.45 : zone === 'arm' ? 0.4 : 1);
    if (b.dmg != null && zone === 'head') dmg *= 2;
    const atk = b.owner && b.owner.ref ? b.owner.ref : b.owner;
    if (leg >= 0 && !this.lost[leg]) { this.legHp[leg] -= 1.35 * Math.sqrt(E) * (b.dmg != null ? 0.5 : 1); if (this.legHp[leg] <= 0) this._loseLeg(leg, dx, dz); }
    if (G.audio) G.audio.fleshHit(x, y, z, b.owner && b.owner.isPlayer);
    const Bl = G.effects && G.effects.gore;
    if (Bl) { Bl.mist(x, y, z, -dx * 0.6, 0.2, -dz * 0.6, 4, 1.8, 0.07, 0.45); for (let i = 0; i < 5; i++) Bl.drop(x, y, z, -dx * rand(0.5, 2) + rand(-0.8, 0.8), rand(0, 1.5), -dz * rand(0.5, 2) + rand(-0.8, 0.8), rand(0.003, 0.008)); }
    if (G.effects && G.effects.decal) { /* Einschüsse auf nassem Fleisch: nicht sichtbar, Blut genügt */ }
    this.damage(dmg, atk, { weapon: b.weapon, zone: zn, point: new THREE.Vector3(x, y, z), dir: new THREE.Vector3(dx, dy, dz) });
    if (b.owner && b.owner.isPlayer && G.hud) G.hud.hitmarker(!this.alive, zone === 'head');
    return W;
  }
  _loseLeg(i, dx, dz) {
    this.lost[i] = true; const L = this.legs[i]; L.fem.visible = L.tib.visible = false; this.stagger = Math.max(this.stagger, 0.9);
    if (G.audio) G.audio.monster('pain', this.pos.x, this.pos.y + 1.6, this.pos.z);
    // abgerissenes Bein fliegt als Stück davon (einfacher Wurf mit Drall), Stumpf blutet
    const piece = new THREE.Group(); for (const g of [L.fem, L.tib]) { const c = g.clone(); c.visible = true; c.position.sub(L.hipW); piece.add(c); }
    piece.position.copy(L.hipW); G.scene.add(piece);
    const v = new THREE.Vector3(dx * 2 + L.s * 2, 3, dz * 2), w = new THREE.Vector3(rand(-6, 6), rand(-6, 6), rand(-6, 6));
    this._debris = this._debris || []; this._debris.push({ o: piece, v, w, t: 0 });
    const B = G.effects && G.effects.gore; if (B) { const p = L.hipW; B.mist(p.x, p.y, p.z, L.s, 0.5, 0, 10, 3, 0.1, 0.5); for (let k = 0; k < 30; k++) B.drop(p.x, p.y, p.z, rand(-2.5, 2.5), rand(0, 3), rand(-2.5, 2.5), rand(0.004, 0.01)); }
  }
  damage(amount, attacker, info = {}) {
    if (!this.alive) return;
    if (info.explosive || info.weapon === 'Handgranate') amount *= 1.6;   // Druck und Splitter zerfetzen das weiche Fleisch
    this.health -= amount; this.dmgAcc += amount; this.flinch = Math.min(1, this.flinch + amount / 160);
    if (this.dmgAcc > 260 && this.stagger <= 0) { this.stagger = 0.7; this.dmgAcc = 0; if (G.audio) G.audio.monster('pain', this.pos.x, this.pos.y + 1.6, this.pos.z); }
    if (attacker && attacker.pos) { this.lastSeen = attacker.pos.clone(); this.seenT = G.time; if (this.state === 'stalk') { this.state = this.roared ? 'charge' : 'roar'; this.stateT = 0; if (!this.roared && G.audio) G.audio.monster('roar', this.pos.x, this.pos.y + 1.8, this.pos.z); } }
    if (this.health <= 0) this.die(attacker, info);
  }
  /** Druckwelle: zu schwer zum Umwerfen, taumelt aber und wird zurückgedrängt */
  umwerfen(x, y, z, k) { this.stagger = Math.max(this.stagger, 0.8 + k * 1.4); this.flinch = 1; }
  die(attacker, info) {
    this.alive = false; this.health = 0; this.deaths++;
    if (G.audio) G.audio.monster('death', this.pos.x, this.pos.y + 1.5, this.pos.z);
    this.dead = { t: 0, side: Math.random() < 0.5 ? -1 : 1, twitch: 0 };
    const B = G.effects && G.effects.gore; if (B) B.pool(this.pos.x, G.world.groundHeight(this.pos.x, this.pos.z, this.pos.y + 1, 0), this.pos.z, 2.2, 1.2);
    G.corpses = G.corpses || []; G.corpses.push(this);
    if (G.match) G.match.onKill(this, attacker, info);
  }
  /** nach dem Tod: Beine knicken ein, der Körper sackt zur Seite, zuckt noch; nach 40 s verschwindet er */
  deadUpdate(dt) {
    const D = this.dead; if (!D) return false; D.t += dt;
    this._debrisUpdate(dt);
    if (D.t > 40) { this.root.visible = false; this.dead = null; return false; }
    if (D.t > 4 && (D.t % 1 < dt)) return true;   // ruhig: kaum noch Arbeit
    this.animate(dt); return true;
  }
  _debrisUpdate(dt) {
    if (!this._debris) return;
    for (const d of this._debris) {
      if (d.t > 30) { if (d.o.parent) d.o.parent.remove(d.o); continue; }
      d.t += dt; if (d.rest) continue;
      d.v.y -= 9.81 * dt; d.o.position.addScaledVector(d.v, dt); d.o.rotation.x += d.w.x * dt; d.o.rotation.y += d.w.y * dt; d.o.rotation.z += d.w.z * dt;
      const g = G.world.groundHeight(d.o.position.x, d.o.position.z, d.o.position.y + 0.5) + 0.12;
      if (d.o.position.y < g) { d.o.position.y = g; d.v.multiplyScalar(0.35); d.v.y = Math.abs(d.v.y) * 0.3; d.w.multiplyScalar(0.5); if (d.v.length() < 0.4) d.rest = true; }
    }
    this._debris = this._debris.filter((d) => d.t <= 30 || d.o.parent);
  }

  // ---------------------------------------------------------------- Körper und Gang
  _bodyMatrix() {
    this.body.position.set(this.pos.x, this.bodyY ?? this.pos.y + 1.35, this.pos.z);
    this.body.rotation.set(this.pitchB || 0, this.yaw, this.rollB || 0, 'YXZ');
    this.body.updateMatrixWorld(true);
  }
  /** Ruhepunkt eines Fußes (Welt), vorgehalten in Laufrichtung */
  _rest(L, out, lead = 0) {
    const [fx, fz] = FEET[L.i], c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const x = this.pos.x + c * fx + s * fz + this.vel.x * lead, z = this.pos.z - s * fx + c * fz + this.vel.z * lead;
    return out.set(x, G.world.groundHeight(x, z, this.pos.y + 1.5), z);
  }
  animate(dt) {
    const D = this.dead, sp = Math.hypot(this.vel.x, this.vel.z), TAU = Math.PI * 2, t = G.time + this.n * 5;
    this.breathT += dt;
    // --- Füße: Dreifußgang (eine Gruppe schwingt, wenn die andere steht)
    if (!D) {
      const dur = clamp(0.42 - sp * 0.035, 0.2, 0.42), lead = dur, thr = Math.max(0.32, sp * dur * 0.95);
      let swing = [false, false]; for (const L of this.legs) if (!L.planted) swing[GROUP[L.i]] = true;
      for (const L of this.legs) {
        if (this.lost[L.i]) continue;
        if (!L.planted) {
          L.t = Math.min(1, L.t + dt / dur); const e = L.t * L.t * (3 - 2 * L.t);
          this._rest(L, L.to, lead);
          L.foot.lerpVectors(L.from, L.to, e); L.foot.y += Math.sin(Math.PI * L.t) * (0.3 + sp * 0.06);
          if (L.t >= 1) { L.planted = true; L.foot.copy(L.to); this._stepFx(L); }
          continue;
        }
        const g = GROUP[L.i]; if (swing[1 - g] || swing[g]) continue;
        this._rest(L, _a, lead);
        const err = Math.hypot(_a.x - L.foot.x, _a.z - L.foot.z);
        if (err > thr || (sp < 0.1 && err > 0.12 && this._idleStep(L))) {
          // ganze Gruppe hebt ab
          for (const K of this.legs) if (GROUP[K.i] === g && K.planted && !this.lost[K.i]) { K.planted = false; K.t = 0; K.from.copy(K.foot); }
          swing[g] = true;
        }
      }
    }
    // --- Körper: Höhe und Neigung aus den Fußpunkten, Atmen, Aufbäumen (Brüllen, Angriff), Taumeln bei Treffern
    const roar = this.state === 'roar' ? smooth(0, 0.4, this.stateT) * (1 - smooth(1.2, 1.6, this.stateT)) : 0;
    const atk = this.state === 'attack' ? (this.stateT < 0.55 ? smooth(0, 0.55, this.stateT) : 1 - smooth(0.7, 1.3, this.stateT)) : 0;
    const feed = this.state === 'feed' ? 1 : 0;
    this.rear = lerp(this.rear, Math.max(roar, atk * 0.8), 1 - Math.exp(-dt * 8));
    if (!D) {
      let fy = 0, n = 0, front = 0, back = 0, left = 0, right = 0, nf = 0, nb = 0, nl = 0, nr = 0;
      for (const L of this.legs) { if (this.lost[L.i]) continue; const y = L.planted ? L.foot.y : L.from.y; fy += y; n++; if (L.i < 2) { front += y; nf++; } if (L.i > 3) { back += y; nb++; } if (L.s < 0) { left += y; nl++; } else { right += y; nr++; } }
      const lostL = this.lost.filter(Boolean).length, sag = lostL * 0.12;
      const gy = n ? fy / n : this.pos.y, wantY = gy + 1.35 - sag + Math.sin(this.breathT * 1.6) * 0.025 + Math.sin(TAU * (this.gaitPh || 0)) * 0.03 * Math.min(1, sp / 3) - feed * 0.45 + this.rear * 0.35;
      this.bodyY = lerp(this.bodyY ?? wantY, wantY, 1 - Math.exp(-dt * 10));
      const pf = nf && nb ? Math.atan2(front / nf - back / nb, 2.6) : 0, rl = nl && nr ? Math.atan2(right / nr - left / nl, 3.2) : 0;
      // verlorene Beine: Körper hängt zur Seite
      let tiltL = 0; for (let i = 0; i < 6; i++) if (this.lost[i]) tiltL += i % 2 ? -0.09 : 0.09;
      this.pitchB = lerp(this.pitchB, pf + this.rear * 0.55 - feed * 0.25 - clamp(sp * 0.02, 0, 0.12) + this.flinch * 0.12, 1 - Math.exp(-dt * 7));
      this.rollB = lerp(this.rollB, rl + tiltL + Math.sin(t * 0.7) * 0.02, 1 - Math.exp(-dt * 6));
      this.gaitPh = ((this.gaitPh || 0) + dt * sp * 0.6) % 1;
    } else {
      D.k = smooth(0, 1.1, D.t);
      this.bodyY = lerp(this.bodyY, this.pos.y + 0.45, 1 - Math.exp(-dt * (D.t < 0.6 ? 3 : 6)));
      this.rollB = lerp(this.rollB, D.side * 0.55, 1 - Math.exp(-dt * 3)); this.pitchB = lerp(this.pitchB, 0.12, 1 - Math.exp(-dt * 3));
      if (D.t < 6 && Math.random() < dt * 3) D.twitch = 1; D.twitch *= Math.exp(-dt * 8);
    }
    this.root.position.set(0, 0, 0);
    this._bodyMatrix();
    // --- Kopf: sucht das Ziel, schlägt beim Brüllen hin und her, Maul klappt auf
    const P = G.player && G.player.s;
    let hy = 0, hp = 0;
    if (P && !D) { this.neck.updateWorldMatrix(true, false); this.neck.getWorldPosition(_a); _b.set(P.pos.x, P.pos.y + 1.3, P.pos.z).sub(_a); const ly = angleDiff(this.yaw, Math.atan2(-_b.x, -_b.z)); hy = clamp(ly, -0.8, 0.8); hp = clamp(Math.atan2(_b.y, Math.hypot(_b.x, _b.z)) - this.pitchB, -0.6, 0.6); }
    const shake = roar * Math.sin(t * 22) * 0.18 + (feed ? Math.sin(t * 9) * 0.25 : 0);
    this.neck.rotation.set(hp * 0.5 - this.rear * 0.3 + (D ? -0.4 * D.k : 0) + Math.sin(t * 0.9) * 0.05, hy * 0.6 + shake, shake * 0.6 + (D ? D.twitch * 0.3 : 0), 'YXZ');
    this.head.rotation.set(hp * 0.5 + (feed ? -0.5 : 0), hy * 0.4, shake * 0.4 + Math.sin(t * 1.3) * 0.05);
    const mouthW = D ? 0.4 * (1 - D.k * 0.5) : Math.max(roar, atk * 0.9, feed * (0.5 + 0.5 * Math.sin(t * 7)), this.state === 'charge' ? 0.35 + 0.15 * Math.sin(t * 5) : 0.08 + 0.06 * Math.sin(t * 1.7));
    this.mouth = lerp(this.mouth, mouthW, 1 - Math.exp(-dt * 12));
    this.zunge.rotation.x = -this.mouth * 0.42 + Math.sin(t * 6.3) * 0.04 * this.mouth;
    for (const F of this.flaps) F.f.rotation.set(-this.mouth * 0.95, F.s * this.mouth * 0.32, F.s * this.mouth * 0.25);
    // --- Beine: Zwei-Gelenk-IK von der Hüfte zum Fuß, Knie hoch über dem Körper und nach außen
    for (const L of this.legs) {
      if (this.lost[L.i]) continue;
      L.hip.getWorldPosition(L.hipW);
      if (D) { this._rest(L, _a, 0); _a.lerp(L.hipW, 0.25 * D.k); _a.y = Math.max(_a.y, G.world.groundHeight(_a.x, _a.z, _a.y + 1)); L.foot.lerp(_a, 1 - Math.exp(-dt * (2 + D.twitch * 20))); }
      this._leg(L, L.hipW, L.foot);
    }
    // --- Arme: hängen eingeklappt vor der Brust; beim Brüllen gespreizt, beim Angriff weit ausholen und zuschlagen
    for (const A of this.arms) {
      A.sh.getWorldPosition(A.shW);
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw), loc = (x, y, z) => _c.set(x, y, z).applyQuaternion(this.body.quaternion).add(A.shW);
      let h;
      if (D) h = loc(A.s * 0.6, -0.9, -0.4);
      else if (this.state === 'attack') {
        const u = this.stateT;
        h = u < 0.55 ? loc(A.s * (0.6 + u * 1.2), 0.4 + u * 1.2, -0.3 + u * 0.4) : loc(A.s * lerp(1.3, 0.15, smooth(0.55, 0.75, u)), lerp(1.06, -0.7, smooth(0.55, 0.75, u)), lerp(-0.08, -1.45, smooth(0.55, 0.75, u)));
      } else if (this.state === 'feed') h = loc(A.s * 0.35, -1.0 + Math.sin(t * 8 + A.s) * 0.15, -1.25);
      else { const r = roar; h = loc(A.s * lerp(0.32, 1.1, r), lerp(-0.55, 0.55, r) + Math.sin(t * 1.1 + A.s) * 0.04, lerp(-0.62, -0.5, r)); }
      A.hand.copy(h); this._arm(A);
    }
    this._debrisUpdate(dt);
  }
  /** Zwei-Gelenk-IK eines Beins: Knie liegt in der Ebene Hüfte–Fuß–(oben+außen) */
  _leg(L, hip, foot) {
    const d = _a.subVectors(foot, hip), len = clamp(d.length(), 0.3, (FEM + TIB) * 0.995); d.normalize();
    const cA = clamp((FEM * FEM + len * len - TIB * TIB) / (2 * FEM * len), -1, 1);
    // Biegerichtung: nach oben und vom Körper weg
    const out = _b.set(L.s * Math.cos(this.yaw), 0, -L.s * Math.sin(this.yaw)).multiplyScalar(0.6).add(UP); out.addScaledVector(d, -out.dot(d)).normalize();
    L.knee.copy(hip).addScaledVector(d, FEM * cA).addScaledVector(out, FEM * Math.sqrt(1 - cA * cA));
    const end = _c.copy(hip).addScaledVector(d, len);
    L.fem.position.copy(hip); L.fem.quaternion.setFromUnitVectors(DOWN, _d.subVectors(L.knee, hip).normalize());
    L.tib.position.copy(L.knee); L.tib.quaternion.setFromUnitVectors(DOWN, _d.subVectors(end, L.knee).normalize());
    L.footW = end;
  }
  _arm(A) {
    const a = 0.85, b = 0.8 + 0.45, sh = A.shW, d = _a.subVectors(A.hand, sh), len = clamp(d.length(), 0.25, (a + b) * 0.995); d.normalize();
    const cA = clamp((a * a + len * len - b * b) / (2 * a * len), -1, 1);
    const out = _b.set(A.s * Math.cos(this.yaw), 0, -A.s * Math.sin(this.yaw)).multiplyScalar(0.8); out.y = -0.5; out.addScaledVector(d, -out.dot(d)).normalize();
    A.el.copy(sh).addScaledVector(d, a * cA).addScaledVector(out, a * Math.sqrt(1 - cA * cA));
    const end = _c.copy(sh).addScaledVector(d, len);
    A.up.position.copy(sh); A.up.quaternion.setFromUnitVectors(DOWN, _d.subVectors(A.el, sh).normalize());
    A.fo.position.copy(A.el); A.fo.quaternion.setFromUnitVectors(DOWN, _d.subVectors(end, A.el).normalize());
    // Kralle zeigt nach vorn-unten (um die Unterarmachse gedreht, Krümmung zum Ziel)
    A.fo.rotateY(A.s * 0.4 + Math.PI);
    A.hand.copy(end);
  }
  _idleStep(L) { return Math.random() < 0.02; }
  _stepFx(L) {
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (G.audio && (this.stepSnd = (this.stepSnd + 1) % 2) === 0) G.audio.monster('step', L.foot.x, L.foot.y, L.foot.z, Math.min(1, 0.4 + sp / 6));
    if (G.player && sp > 3) { const d = G.player.s.pos.distanceTo(L.foot); if (d < 14) G.player.addShake(0.05 * (1 - d / 14)); }
    if (G.effects && sp > 2.5 && Math.random() < 0.4) G.effects.puff(L.foot.x, L.foot.y + 0.05, L.foot.z, 0x3a3428, 0.12, 2, 0.5, 0.9, 0.3);
  }
  updateHitboxes() {
    const P = this.hb.pts; while (P.length < 4) P.push(new THREE.Vector3());
    this.head.getWorldPosition(P[0]); P[0].addScaledVector(_a.set(0, 0, -1).applyQuaternion(this.head.getWorldQuaternion(_q)), 0.2);
    P[1].set(0, 0.05, -0.75).applyMatrix4(this.body.matrixWorld); P[2].set(0, 0.03, 0.1).applyMatrix4(this.body.matrixWorld); P[3].set(0, 0.05, 1.3).applyMatrix4(this.body.matrixWorld);
  }
  dispose() { G.scene.remove(this.root); if (this._debris) for (const d of this._debris) if (d.o.parent) d.o.parent.remove(d.o); }
}
