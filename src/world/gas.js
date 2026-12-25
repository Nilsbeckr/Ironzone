import * as THREE from 'three';
import { G } from '../core/context.js';
import { rand } from '../core/utils.js';
import { explodeWarhead } from '../combat/rockets.js';
import { WF } from './modelle.js';

// Gasflaschen, Flüssiggastanks und Kraftstofffässer. Ein Treffer reißt ein Loch, aus dem brennendes Gas schießt; kurz darauf zerreißt es den Behälter.
// Ein zweiter Treffer während der Stichflamme löst sofort aus. Explosionen in der Nähe zünden weitere Behälter leicht versetzt (Kettenreaktion).
// hp = Energie (J) bis zum Bersten, zuend = Sekunden vom Bersten bis zur Explosion, brand = spätestens so lange nach dem ersten Loch
export const GAS = {
  propan: { h: 0.6, r: 0.15, hp: 150, zuend: [0.12, 0.7], brand: 1.2, strahl: 1, K: { power: 1.2, radius: 7, dmg: 185, frags: 18, destr: [5.5, 34000], weapon: 'Gasflasche' }, feuer: 4, rest: 2 },
  hochflasche: { h: 1.64, r: 0.117, hp: 150, zuend: [0.15, 0.8], brand: 1.4, strahl: 1.25, K: { power: 1.35, radius: 7.5, dmg: 195, frags: 22, destr: [6, 40000], weapon: 'Gasflasche' }, feuer: 3, rest: 2 },
  benzinfass: { h: 0.88, r: 0.295, hp: 2300, zuend: [0.2, 0.9], brand: 7, strahl: 0.7, K: { power: 1.45, radius: 7.5, dmg: 180, frags: 12, destr: [6, 36000], weapon: 'Kraftstofffass' }, feuer: 6, rest: 1 },
  gastank: { h: 1.75, r: 1.3, hp: 8500, zuend: [0.5, 1.3], brand: 9, strahl: 1.9, K: { power: 2.6, radius: 17, dmg: 380, frags: 44, destr: [14, 170000], weapon: 'Gastank', umwurf: 27, baum: 8 }, feuer: 9, rest: 6, gross: true },
  kesselwagen: { h: 4, r: 1.4, hp: 11000, zuend: [0.6, 1.4], brand: 10, strahl: 1.9, K: { power: 3.2, radius: 21, dmg: 440, frags: 46, destr: [17, 220000], weapon: 'Kesselwagen', umwurf: 34, baum: 11 }, feuer: 12, rest: 8, hoch: 0.65, gross: true },
};
const _v = new THREE.Vector3(), FLAMMEN = 14, HELL = new THREE.Color(0xffc070).multiplyScalar(3.4), ROT = new THREE.Color(0xff7a22).multiplyScalar(3), BLAU = new THREE.Color(0x6aa0ff).multiplyScalar(2.2);

/** verbrannte Blechreste: ein Material je Farbton */
const restMaterial = () => { const M = new Map(); return (farbe) => { if (!M.has(farbe)) M.set(farbe, new THREE.MeshStandardMaterial({ color: new THREE.Color(farbe).multiplyScalar(0.45), roughness: 0.62, metalness: 0.35, side: THREE.DoubleSide })); return M.get(farbe); }; };

export class Gas {
  constructor(scene) {
    this.scene = scene; this.heiss = []; this.feuer = []; this.rauch = []; this.tick = 0;
    // Bodenfeuer: fester Vorrat zur Kamera gedrehter Flammenbilder
this.fl = [];
    this.restMat = restMaterial(); this.restGeo = {};
  }
  /** Vorwärmen: Flammen und Trümmer einmal zeigen */
  prewarm(x, y, z) { this._feuer(x, y, z, 0.6, 0.05); this._rest('propanrest', x, y, z, 0x555555); }

  /** Treffer durch Geschoss (energy in J) oder Druckwelle (blast) */
  treffer(o, energy, x, y, z, dx = 0, dz = 0, blast = false) {
    if (!o.alive) return; const A = o.gas; if (G.destruct.wer) o.wer = G.destruct.wer;
    o.hp -= energy;
    if (blast) {   // Druckwelle: starke zerreißen den Behälter leicht versetzt, schwache beulen ihn nur
      if (o.hp <= 0 || energy > A.hp * 0.7 + 1500) this._scharf(o, rand(0.1, 0.45)); return;
    }
    const n = Math.hypot(dx, dz) || 1; this._loch(o, x, y, z, -dx / n, -dz / n);
    if (o.zeit !== undefined && o.gebrochen) { o.zeit = Math.min(o.zeit, 0.04); return; }   // Treffer in die Stichflamme
    if (o.hp <= 0) { o.gebrochen = true; this._scharf(o, rand(...A.zuend)); } else this._scharf(o, A.brand * rand(0.8, 1.2));
  }
  _scharf(o, t) { if (o.zeit === undefined) { o.zeit = t; this.heiss.push(o); } else o.zeit = Math.min(o.zeit, t); }
  _loch(o, x, y, z, nx, nz) { (o.loecher || (o.loecher = [])).push([x, y, z, nx, rand(0, 0.35), nz]); if (o.loecher.length > 5) o.loecher.shift(); if (G.audio && G.audio.gasStrahl) G.audio.gasStrahl(x, y, z, o.gas.strahl); }

  /** Stichflamme an jedem Einschussloch: innen bläulich, außen gelb-orange, reißt Rauch mit */
  _strahl(o) {
    const E = G.effects, k = o.gas.strahl, cam = G.camera ? G.camera.position.distanceTo(_v.set(o.x, o.y, o.z)) : 0; if (cam > 160) return;
    for (const [x, y, z, nx, ny, nz] of o.loecher || []) {
      for (let i = 0; i < (cam < 50 ? 3 : 1); i++) { const s = rand(7, 12) * Math.sqrt(k), q = 0.12;
        E.fire.spawn({ x: x + nx * 0.03, y: y + ny * 0.03, z: z + nz * 0.03, vx: (nx + rand(-q, q)) * s, vy: (ny + rand(-q, q)) * s + 0.4, vz: (nz + rand(-q, q)) * s, color: i === 0 ? BLAU : i === 1 ? HELL : ROT, size: (i === 0 ? 0.06 : 0.12) * k, grow: (i === 0 ? 0.4 : 1.3) * k, life: i === 0 ? 0.1 : rand(0.15, 0.3), alpha: 0.95, fadeIn: 0.004, drag: 5, buoy: 0.8 }); }
      if (Math.random() < 0.13) E.smoke.spawn({ x: x + nx * k, y: y + 0.3, z: z + nz * k, vx: nx * 1.5, vy: rand(0.6, 1.4), vz: nz * 1.5, color: new THREE.Color(0x2c2a28), size: 0.2 * k, grow: 0.9 * k, life: rand(1, 2), alpha: 0.35, drag: 1.4, buoy: 0.5 });
    }
    const L = o.loecher && o.loecher[0]; if (L && this.tick % 4 === 0 && cam < 70) E.flash(L[0] + L[3] * 0.6, L[1] + 0.2, L[2] + L[5] * 0.6, 9 * k * rand(0.7, 1.2), 0.12, 0xff9a48, 12);
  }

  explodiere(o) {
    if (!o.alive) return; const A = o.gas, K = A.K, E = G.effects, y = o.y + o.sy * (A.hoch ?? 0.5), w = o.wer && (o.wer.ref || o.wer);
    o.alive = false; for (const c of o.cols) { G.world.removeCollider(c); E.removeDecals(c); } G.req.weg(o.req);
    if (o.wrack) { G.req.zeig(o.wrack.req); }
    explodeWarhead(o.x, y, o.z, w || null, K); if (o.wrack) o.wrack.form(G.world);   // erst danach steht das Wrack wieder als Hindernis
    // Feuerball: rollt auf, steigt und wird zu schwarzem Rauch
    if (A.gross) E.grosseExplosion(o.x, y, o.z, K.power);
    const p = K.power;
    if (!A.gross) { const B = E.brand, g = 4.6 * p; B.feuerball(o.x, y - 0.5, o.z, g, 2.1 + p * 0.5); B.feuerball(o.x + rand(-0.6, 0.6) * p, y + 0.5 * p, o.z + rand(-0.6, 0.6) * p, g * 0.7, 2.9, { warte: 0.08, vy: 2.6 * Math.sqrt(p), drag: 0.8, w: 0.5 }); for (let i = 0; i < 4; i++) B.wolke(o.x + rand(-0.5, 0.5) * p, y + rand(1, 2.4) * p, o.z + rand(-0.5, 0.5) * p, rand(1.8, 2.6) * p, rand(5, 8), [0.05, 0.047, 0.045], 0.85, rand(1.2, 2.4), 0.7 + i * 0.2); }   // kleinerer Behälter
    // glühende Blechstücke, aufgerissene Schale, Bodenfeuer
    for (let i = 0; i < 10 * p; i++) { const a = Math.random() * 6.28, s = rand(4, 14); E.chunk(o.x, y, o.z, Math.cos(a) * s, rand(3, 10), Math.sin(a) * s, i % 2 ? 0x3a3634 : o.farbe, rand(0.03, 0.09), rand(0.002, 0.004), rand(0.04, 0.14), 30); }
    for (let i = 0; i < A.rest; i++) this._rest(i || A.gross ? 'blechfetzen' : 'propanrest', o.x, y, o.z, i % 2 ? 0x3b3633 : o.farbe, A.gross ? rand(1.2, 2.4) : A === GAS.benzinfass ? 1.6 : 0.9);
    for (let i = 0; i < A.feuer; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * (0.6 + p * 1.1); this._feuer(o.x + Math.cos(a) * r, null, o.z + Math.sin(a) * r, rand(0.45, 1) * (A.gross ? 2.4 : Math.min(1.5, 0.6 + p * 0.4)), rand(5, 11) * Math.min(1.6, p)); }
    this.rauch.push({ x: o.x, y: o.y + (A.gross ? o.sy * 0.7 : 0.3), z: o.z, t: A.gross ? 45 : 12, p, g: !!A.gross });
    if (G.nav) G.nav.refresh(o.x - 2, o.z - 2, o.x + 2, o.z + 2);
  }
  _rest(teil, x, y, z, farbe, s = 1) {
    const g = this.restGeo[teil] || (this.restGeo[teil] = WF.raw('gas', teil).clone().translate(0, teil === 'propanrest' ? -0.14 : 0, 0)), m = new THREE.Mesh(g, this.restMat(farbe)); m.position.set(x + rand(-0.2, 0.2), y, z + rand(-0.2, 0.2)); m.scale.setScalar(s); m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
    const a = Math.random() * 6.28, v = rand(3, 9); G.effects.dropProp(m, _v.set(Math.cos(a) * v, rand(4, 11), Math.sin(a) * v));
  }
  _feuer(x, y, z, s, t) {
    if (this.fl.length >= FLAMMEN) { const a = this.fl.shift(); a.e.tot = true; }
    y = y ?? G.world.groundHeight(x, z, G.world.heightAt(x, z) + 1, 0); this.fl.push({ t, s, e: G.effects.brand.feuer(x, y, z, 1.9 * s) });
  }
  update(dt) {
    if (dt <= 0) return; this.tick++;
    for (let i = this.heiss.length - 1; i >= 0; i--) { const o = this.heiss[i]; if (!o.alive) { this.heiss.splice(i, 1); continue; } o.zeit -= dt; if (o.zeit <= 0) { this.heiss.splice(i, 1); this.explodiere(o); } else { this._strahl(o); if (G.audio && G.audio.gasStrahl && this.tick % 24 === 0 && o.loecher) G.audio.gasStrahl(o.x, o.y, o.z, o.gas.strahl); } }
    for (let i = this.fl.length - 1; i >= 0; i--) { const f = this.fl[i], k = Math.min(1, (f.t -= dt) / 1.8); f.e.b = 1.9 * f.s * (0.65 + 0.35 * k); f.e.h = 2.0 * f.s * (0.35 + 0.65 * k); f.e.deckung = Math.min(1, Math.max(0, k * 2.5)); if (f.t <= 0) { f.e.tot = true; this.fl.splice(i, 1); } }
    for (let i = this.rauch.length - 1; i >= 0; i--) { const r = this.rauch[i]; r.t -= dt; r.a = (r.a || 0) + dt; if (r.t <= 0) { this.rauch.splice(i, 1); continue; } if (r.a > 0.55) { r.a = 0; G.effects.brand.wolke(r.x + rand(-0.3, 0.3), r.y + 0.6 * r.p, r.z + rand(-0.3, 0.3), 1.3 * r.p, r.g ? rand(7, 10) : rand(4, 6), [0.055, 0.052, 0.048], 0.7 * Math.min(1, r.t / 5), r.g ? rand(2.4, 3.6) : rand(1, 1.7)); } }
  }
}
