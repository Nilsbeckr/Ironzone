import * as THREE from 'three';
import { G } from '../core/context.js';
import { Input } from '../core/input.js';
import { durchLinse } from '../core/geteilt.js';
import { clamp, rand, angleDiff } from '../core/utils.js';
import { Soldier } from '../actors/soldier.js';
import { Geisel } from '../actors/geisel.js';
import { Bot } from '../ai/bot.js';
import { explodeWarhead } from '../combat/rockets.js';
import { BODEN } from '../world/hubschrauber.js';
import { Abholung, ding, glatt, zeitText, ziffern } from './einsatzgut.js';

// Kampagne: eine Mission = Ausgangslage + Liste von Zielen, die nacheinander zu erfüllen sind (Daten in missionen.js).
// Wachen stehen auf Posten oder gehen Streife und wissen nichts vom Spieler, bis sie ihn sehen, hören, einen Toten finden oder Alarm ausgelöst wird.
// Nach jedem Ziel gibt es einen Kontrollpunkt: Wer fällt oder scheitert, macht dort weiter; besiegte Wachen bleiben besiegt.

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const weit = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const RUFE = ['Wache', 'Posten', 'Streife', 'Schütze'], WAFFEN = ['ak', 'ak', 'ak', 'mp', 'sturmgewehr', 'schrot'];
const LADUNG = { power: 2.3, radius: 13, dmg: 320, frags: 30, destr: [10.5, 150000], weapon: 'Sprengladung', umwurf: 22, baum: 5 };
const KEY = 'ironzone-kampagne';
/** gespeicherter Fortschritt: { missionsId: { sterne, zeit } } */
export const fortschritt = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
function merken(id, d) {
  if (G.testMode) return; const F = fortschritt(), a = F[id] || {}; F[id] = { sterne: Math.max(a.sterne || 0, d.sterne), zeit: Math.min(a.zeit || 1e9, d.zeit) };
  try { localStorage.setItem(KEY, JSON.stringify(F)); } catch (e) { /* ohne Speicher geht es auch */ }
}
const FUNKNAME = { zentrale: 'Zentrale', geisel: 'Geisel', falke: 'Falke 1', ziel: 'Abgehörter Funk', pilot: 'Pilot' };

export class Mission {
  constructor(match, def, o = {}) {
    this.match = match; this.def = def; this.o = o; this.t = 0; this.i = -1;
    this.wachen = []; this.leute = {}; this.trupp = []; this.dinge = []; this.nutz = []; this.bomben = [];
    this.alarm = false; this.alarmT = -99; this.alarme = 0; this.kontaktT = -99; this.kontakt0 = null; this.tote = []; this.tick = 0;
    this.vorbei = 0; this.versuche = 0; this.fehlt = null; this.funkL = []; this.funkT = 0; this.halt = 0; this.aktion = null; this.griff = 0; this.heli = null; this.punkt = null; this.punktI = 0; this.orte = [];
    this.el = Object.fromEntries(['mission', 'funk', 'aktion', 'marker'].map((k) => [k, document.getElementById(k)])); this.el.marker.innerHTML = ''; this.mk = []; this._html = {};
    for (const z of def.ziele) for (const k of ['t', 'uhr', 'gelegt', 'zuend', 'nach', 'k', 'stand', 'rest', 'fertig', 'liste', 'fort', 'mahn', 'obj']) delete z[k];   // Laufzeitwerte der letzten Partie
    G.mission = this;
  }

  // ---------------------------------------------------------------- Aufbau
  setup() {
    const D = this.def; let v = 0;
    for (const w of D.wachen || []) for (let k = 0; k < (w.n || 1); k++) this._wache({ ...w, k }, v++);
    for (const [id, p] of Object.entries(D.personen || {})) {
      if (p.geisel) {
        const s = new Geisel({ figur: p.figur, v: p.v, haltung: p.haltung || 'knien', gefesselt: p.gefesselt !== false && p.haltung !== 'kopf', name: p.name || 'Geisel' });
        s.anker = p; s.kid = id; G.soldiers.push(s); this.leute[id] = s; const q = this._platz(p.x, p.z); s.spawn(q.x, q.z, p.yaw || 0);
      } else { const s = this._wache({ ...p, haupt: true }, v++); s.kid = id; s.name = p.name || 'Zielperson'; this.leute[id] = s; }
    }
    for (const [k, p] of (D.trupp || []).entries()) {
      const s = new Soldier(0, `Falke ${k + 1}`); s.loadout = p.waffe || 'sturmgewehr'; s.secondary = 'pistole'; s.noPickup = true; s.freund = true; new Bot(s, 'normal'); G.soldiers.push(s);
      const q = this._platz(p.x, p.z); s.spawn(q.x, q.z, p.yaw || 0); this.trupp.push(s);
    }
    for (const z of D.ziele) if (z.art === 'daten') { const y = this._boden(z, 1.4); z.obj = ding(z.ding || 'laptop', z.x, y, z.z, z.yaw); this.dinge.push(z.obj); }
    const ab = D.ziele.find((z) => z.art === 'abholung'); if (ab) this.heli = new Abholung(ab.x, ab.z, ab.yaw || 0);   // schon jetzt bauen, damit beim Anflug nichts ruckelt
    for (const b of D.bomben || []) { const y = this._boden(b, 1), o = { p: new V3(b.x, y, b.z), aus: false, obj: ding('ladung', b.x, y, b.z, b.yaw || 0) }; this.bomben.push(o); this.dinge.push(o.obj); }
  }
  /** Höhe, auf der ein Gegenstand liegt: y fest, 'oben' = oberste Fläche, sonst die Fläche bis d über dem Gelände */
  _boden(o, d) { return typeof o.y === 'number' ? o.y : G.world.groundHeight(o.x, o.z, o.y === 'oben' ? 1e3 : G.world.heightAt(o.x, o.z) + d); }
  /** begehbarer Platz bei (x, z), auf Wunsch zufällig im Umkreis r */
  _platz(x, z, r = 0, roh = false) {
    let q = null; if (r) q = G.nav.randomNear(x, z, r); else if (G.nav.walkableAt(x, z)) q = { x, z };
    if (!q) { const n = G.nav.nearest(x, z, 14); q = n ? G.nav.center(n[0], n[1]) : { x, z }; }
    // Figuren nie in abgeschnittene Ecken stellen (enge Kammern, Felsbänke): nächster Platz, der zu Fuß erreichbar ist
    if (!roh && !G.nav.erreichbar(q.x, q.z)) for (let d = 1; d <= 10; d++) for (let k = 0; k < 6 * d; k++) { const w = k / (6 * d) * 6.283, ax = q.x + Math.cos(w) * d, az = q.z + Math.sin(w) * d; if (G.nav.walkableAt(ax, az) && G.nav.erreichbar(ax, az)) return { x: ax, z: az }; }
    return q;
  }
  _wache(o, i) {
    const s = new Soldier(1, o.name || `${RUFE[i % 4]} ${i + 1}`, false, o.figur === null ? null : { figur: o.figur || 'miliz', v: o.v ?? i });
    s.loadout = o.waffe === undefined ? WAFFEN[(i * 5 + 2) % WAFFEN.length] : o.waffe; s.secondary = 'pistole'; s.noPickup = true; if (o.att) s.att = { [s.loadout]: o.att };
    new Bot(s, this.o.difficulty); G.soldiers.push(s); this.wachen.push(s);
    s.wache = { x: o.x ?? o.weg[0][0], z: o.z ?? o.weg[0][1], yaw: o.yaw ?? 0, weg: o.weg || null, i: (o.k || 0) * 2, fest: !!o.fest, haupt: !!o.haupt, flucht: o.flucht || null, frist: o.frist ?? 3, r: o.r || 0, eifer: o.eifer ?? 75, k: o.k || 0, sturm: false };
    this._stelle(s); return s;
  }
  /** Wache auf ihren Posten setzen (Missionsbeginn und Kontrollpunkt) */
  _stelle(s) {
    const w = s.wache, W = w.weg, a = W ? W[w.i % W.length] : [w.x, w.z], q = this._platz(a[0], a[1], w.k || w.r ? Math.max(w.r, 2.5) : 0), n = W && W[(w.i + 1) % W.length];
    s.spawn(q.x, q.z, W ? Math.atan2(-(n[0] - q.x), -(n[1] - q.z)) : w.yaw + (w.k ? rand(-1.5, 1.5) : 0)); w.px = q.x; w.pz = q.z; s.sieht = 0; s.brain.reset(); s.brain.flieht = false; s.entk = 0;
  }
  startplatz() { const p = this.punkt || this.def.start; return { ...this._platz(p.x, p.z, 0, true), yaw: p.yaw || 0 }; }
  /** Ausrüstung: von der Mission vorgegeben, sonst aus der Waffenkammer */
  ausruesten(s, m) { const A = this.def.ausruestung || {}; s.loadout = A.waffe || m.loadout; s.secondary = A.seite || m.secondary; s.att = A.att ? { ...(m.att || {}), ...A.att } : m.att || {}; s.heavy = A.schwer || null; }
  einsatz(P) { const s = P.s; s.medkits = 3; s.armor = 60; if (this.i < 0) this.weiter(true); this._anzeigen(); }

  // ---------------------------------------------------------------- Ablauf
  get ziel() { return this.def.ziele[this.i]; }
  weiter(erst = false) {
    const P = G.player.s; this.nutz = []; this.i++; const Z = this.ziel; if (!erst && G.audio) G.audio.ui('capture'); if (!Z) { this.sieg(); return; }
    if (!erst && P.alive) {   // Kontrollpunkt: etwas Munition und Verband
      this.punkt = { x: P.pos.x, z: P.pos.z, yaw: G.player.yaw }; this.punktI = this.i; if (!Z.still) G.hud.notify('Kontrollpunkt erreicht', 'good');
      for (const w of P.weapons) if (w && !w.def.melee) w.reserve = Math.max(w.reserve, Math.round(w.def.reserve * 0.6)); P.medkits = Math.max(P.medkits, 2);
    }
    this._beginne(Z); if (erst) this.funk(this.def.funk);
  }
  _beginne(Z) {
    Z.t = 0; this.halt = 0; if (Z.funk) this.funk(Z.funk); const M = this.el.mission; M.classList.remove('neu'); void M.offsetWidth; M.classList.add('neu');
    switch (Z.art) {
      case 'befreien': for (const id of Z.wer) { const g = this.leute[id]; if (g.brain.mode === 'gefangen') this.nutz.push({ an: g.pos, h: 0.7, r: 1.9, dauer: 2.2, text: g.gefesselt ? 'Fesseln lösen' : 'Befreien', wenn: () => g.alive && g.brain.mode === 'gefangen', ok: () => { g.brain.befreien(); this.funk([['geisel', Z.danke || 'Danke! Ich bleibe dicht hinter dir.']]); } }); } break;
      case 'sprengen': Z.gelegt = Z.gelegt || []; Z.zuend = 0;
        Z.stellen.forEach((q, k) => {
          if (Z.gelegt[k]) return; const p = { x: q.x, z: q.z, y: this._boden(q, 0.8) }; q.py = p.y;
          this.nutz.push({ an: p, h: 0.3, r: 2.3, dauer: 2.6, text: 'Sprengladung anbringen', wenn: () => !Z.gelegt[k], ok: () => { Z.gelegt[k] = ding('ladung', p.x, p.y, p.z, q.yaw || 0); this.dinge.push(Z.gelegt[k]); } });
        }); break;
      case 'daten': Z.fertig = false; this.nutz.push({ an: Z.obj.position, h: 0.1, r: 2, dauer: Z.dauer || 3, text: Z.tun || 'Daten kopieren', wenn: () => !Z.fertig, ok: () => { Z.fertig = true; if (Z.ding === 'akte') Z.obj.visible = false; } }); break;
      case 'entschaerfen': Z.uhr = Z.zeit;
        for (const b of this.bomben) if (!b.aus) this.nutz.push({ an: b.p, h: 0.25, r: 2, dauer: 3.2, text: 'Bombe entschärfen', wenn: () => !b.aus, ok: () => { b.aus = true; b.obj.userData.zahl.userData.neu(ziffern('AUS')); b.obj.userData.licht.material.color.set(0x0b4a12); G.hud.notify('Bombe entschärft', 'good'); if (G.audio) G.audio.ui('capture'); } }); break;
      case 'gas': Z.liste = this._gas(Z.x, Z.z, Z.r); Z.nach = 0; break;
      case 'halten': Z.uhr = Z.zeit; Z.k = 0; Z.fort = 0; break;
      case 'abholung': if (!this.heli) this.heli = new Abholung(Z.x, Z.z, Z.yaw || 0); if (!Z.warte) this.heli.rufen(); break;
      case 'decken': Z.k = 0; Z.stand = 0; break;
    }
  }
  _gas(x, z, r) { return G.destruct.objs.filter((o) => o.kind === 'gas' && o.alive && Math.hypot(o.x - x, o.z - z) < r); }

  /** ein Schritt je Zielart; true = erfüllt */
  _pruefe(Z, dt) {
    const P = G.player.s, L = (Z.wer || []).map((id) => this.leute[id]), nah = (s, r) => Math.hypot(s.pos.x - Z.x, s.pos.z - Z.z) < r; Z.t += dt;
    switch (Z.art) {
      case 'person': return L.every((s) => !s.alive);
      case 'erkennen': { const s = L[0]; if (!s.alive) return true; this.halt = clamp(this.halt + (this._imVisier(s, 0.012) ? dt : -dt * 0.7), 0, 1.4); return this.halt >= 1.4; }
      case 'ort': return nah(P, Z.r || 6);
      case 'befreien': return L.every((g) => g.brain.mode !== 'gefangen');
      case 'geleit': return [P, ...L].every((s) => nah(s, Z.r || 9));
      case 'daten': return Z.fertig;
      case 'bereinigen': return !this.wachen.some((s) => s.alive && Math.hypot(s.wache.x - Z.x, s.wache.z - Z.z) < Z.r);
      case 'gas': { Z.rest = Math.max(0, Math.ceil(Z.liste.length * (Z.anteil ?? 0.7)) - Z.liste.filter((o) => !o.alive).length); if (Z.rest) return false; Z.nach += dt; return Z.nach > 2.5; }
      case 'sprengen': return this._sprengen(Z, dt);
      case 'entschaerfen':
        if (this.bomben.every((b) => b.aus)) return true;
        if ((Z.uhr -= dt) <= 0) { for (const b of this.bomben) if (!b.aus) { explodeWarhead(b.p.x, b.p.y + 0.4, b.p.z, null, LADUNG); G.effects.grosseExplosion(b.p.x, b.p.y + 0.5, b.p.z, 2.4); b.obj.visible = false; } this.fehl('Die Bomben sind explodiert'); } return false;
      case 'halten': {
        Z.uhr -= dt; const W = Z.wellen || [], t = Z.zeit - Z.uhr; while (Z.k < W.length && t >= W[Z.k].t) this._welle(W[Z.k++], Z);
        if (Z.r && !nah(P, Z.r * 1.7)) { Z.fort += dt; if (Z.fort > 1 && !Z.mahn) { Z.mahn = true; G.hud.notify('Zurück zur Stellung!', 'bad'); } if (Z.fort > 18) this.fehl('Die Stellung wurde aufgegeben'); } else { Z.fort = 0; Z.mahn = false; }
        return Z.uhr <= 0;
      }
      case 'decken': return this._decken(Z, dt);
      case 'abholung': return this._abholen(Z);
      default: return true;
    }
  }
  _imVisier(s, winkel) {
    const p = G.player; if (!p.s.alive || p.s.adsT < 0.8) return false; p.viewDir(_a); _b.copy(s.pos).setY(s.pos.y + 1.1).sub(p.camPos); const d = _b.length(); _b.divideScalar(d);
    return Math.acos(clamp(_a.dot(_b), -1, 1)) < winkel + 0.6 / d && G.world.lineClear(p.camPos.x, p.camPos.y, p.camPos.z, s.pos.x, s.pos.y + 1.4, s.pos.z, 'sight');
  }
  /** alle Ladungen angebracht -> Countdown (kürzer, sobald man weit genug weg ist) -> eine nach der anderen */
  _sprengen(Z, dt) {
    const P = G.player.s, n = Z.stellen.length; if (Z.gelegt.filter(Boolean).length < n) return false;
    if (!Z.zuend) { Z.zuend = 1; Z.uhr = Z.frist || 20; Z.t = 0; this.funk([['zentrale', 'Alle Ladungen scharf. Weg da, sofort!']]); }
    if (Z.zuend === 1) {
      Z.uhr -= dt; const d = Math.min(...Z.stellen.map((q) => Math.hypot(P.pos.x - q.x, P.pos.z - q.z))); if (Z.uhr > 3 && d > 45 && Z.t > 6) Z.uhr = 3;
      if (Z.uhr <= 0) { Z.zuend = 2; Z.k = 0; Z.uhr = 0; Z.nach = 0; this.laut(Z.stellen[0].x, Z.stellen[0].z, 400); } return false;
    }
    if (Z.k < n && (Z.uhr -= dt) <= 0) {
      const q = Z.stellen[Z.k], o = Z.gelegt[Z.k]; Z.k++; Z.uhr = rand(0.35, 0.7); o.visible = false;
      explodeWarhead(q.x, q.py + 0.5, q.z, P, LADUNG); G.effects.grosseExplosion(q.x, q.py + 0.5, q.z, 2.6); for (const g of this._gas(q.x, q.z, q.r || 11)) { g.wer = P; G.gas._scharf(g, rand(0.15, 0.9)); }
    }
    if (Z.k >= n) { Z.nach += dt; return Z.nach > 3; } return false;
  }
  _abholen(Z) {
    const H = this.heli, P = G.player.s; if (Z.warte && Z.t > Z.warte) H.rufen();
    const mit = Object.values(this.leute).filter((s) => s.zivil && s.alive && s.brain.mode !== 'gefangen');
    if (H.unten) for (const s of mit) {
      if (s.brain.mode === 'folgen' && Math.hypot(s.pos.x - H.x, s.pos.z - H.z) < 26) s.brain.gehZu(...H.tuer(s.pos));
      if (s.brain.mode === 'gehen' && (s.brain.da || H.nah(s.pos, 2.9))) { s.root.visible = false; s.alive = false; s.gerettet = true; }
    }
    Z.rest = mit.filter((s) => s.alive).length; if (Z.rest || !H.nah(P.pos, 3.9)) return false; this._einsteigen(); return true;
  }
  /** Spieler sitzt in der offenen Tür, der Hubschrauber hebt ab */
  _einsteigen() {
    const H = this.heli, p = G.player, s = p.s, c = Math.cos(H.yaw), n = Math.sin(H.yaw), seite = (s.pos.x - H.x) * c - (s.pos.z - H.z) * n > 0 ? 1 : -1; H.ab = 0.001; this.vorbei = 1; this.match.safeUntil = G.time + 60;
    p.vmRoot.visible = false; s.root.visible = false; G.hud.show(false); this._weg(); const von = p.camera.position.clone(), q0 = p.camera.quaternion.clone(), qz = new THREE.Quaternion(); let t = 0;
    s.fall = { update: (dt) => {
      t += dt; const cam = p.camera, k = glatt(0, 1.1, t), R = H.h.root; R.updateMatrixWorld(); R.localToWorld(_c.set(0.72 * seite, BODEN + 1.12, 0.35)); cam.position.lerpVectors(von, _c, k);
      _e.set(-0.16 - 0.1 * glatt(1, 5, t) + Math.sin(t * 27) * 0.0022, H.yaw - seite * (1.45 - 0.3 * glatt(1, 6, t)), Math.sin(t * 1.3) * 0.012 + R.rotation.x * 0.4 * seite); qz.setFromEuler(_e); cam.quaternion.slerpQuaternions(q0, qz, k); cam.updateMatrixWorld();
      s.pos.copy(cam.position).y -= 1.5; p.camPos.copy(cam.position); if (t > 6 && this.vorbei === 1) this.fertig();
    } };
  }
  /** Trupp decken: er rückt von Punkt zu Punkt vor, sobald der nächste Abschnitt frei ist */
  _decken(Z, dt) {
    const T = this.trupp.filter((s) => s.alive), W = Z.weg, w = W[Z.k], n = W[Z.k + 1]; if (!T.length) { this.fehl('Der Trupp wurde ausgelöscht'); return false; }
    if (!T.every((s) => Math.hypot(s.pos.x - w[0], s.pos.z - w[1]) < 8)) { Z.stand = 0; return false; } Z.stand += dt; if (!n) return Z.stand > 2;
    const frei = !this.wachen.some((s) => s.alive && (Math.hypot(s.pos.x - n[0], s.pos.z - n[1]) < 24 || Math.hypot(s.pos.x - w[0], s.pos.z - w[1]) < 24));
    if ((frei && Z.stand > 2.5) || Z.stand > (Z.geduld || 45)) { Z.k++; Z.stand = 0; for (const s of T) { s.brain.goalT = 0; s.health = Math.max(s.health, 85); } if (Z.sagt && Z.sagt[Z.k]) this.funk([['falke', Z.sagt[Z.k]]]); } return false;
  }
  /** Nachschub: Gegner kommen außer Sicht aus einer Richtung; gefallene Wachen werden wieder eingesetzt */
  _welle(w, Z) {
    if (w.funk) this.funk(w.funk); const P = G.player.s, frei = this.wachen.filter((s) => !s.alive && !s.wache.haupt && G.time - (s.totT ?? -9) > 4);
    for (let k = 0; k < w.n; k++) {
      let s = frei.shift(); if (!s) { if (this.wachen.length > 26) return; s = this._wache({ x: w.x, z: w.z, r: 4 }, this.wachen.length); }
      let q = null; for (let j = 0; j < 14; j++) { const c = this._platz(w.x, w.z, 4 + j * 1.6), y = G.world.heightAt(c.x, c.z) + 1.4; if (weit(c, P.pos) > 24 && !G.world.lineClear(P.pos.x, P.pos.y + 1.5, P.pos.z, c.x, y, c.z, 'sight')) { q = c; break; } if (!q || weit(c, P.pos) > weit(q, P.pos)) q = c; }
      Object.assign(s.wache, { x: Z.x ?? P.pos.x, z: Z.z ?? P.pos.z, weg: null, sturm: true }); s.spawn(q.x, q.z, Math.atan2(-(s.wache.x - q.x), -(s.wache.z - q.z))); s.brain.reset();
    }
  }

  // ---------------------------------------------------------------- Wachen und Alarm
  /** Auftrag für einen Bot (Match.assignGoal): Trupp, Flucht, Sturm, Suche, Streife oder Posten */
  auftrag(bot) {
    const s = bot.s, w = s.wache;
    if (s.freund) { const Z = this.def.ziele.find((z) => z.art === 'decken'), p = Z && Z.weg[Math.min(Z.k ?? 0, Z.weg.length - 1)]; if (!p) return { x: s.pos.x, z: s.pos.z, r: 3, ttl: 8, hold: true }; const q = this._platz(p[0], p[1], 3.5); return { x: q.x, z: q.z, r: 2.5, ttl: 20, hold: true, run: Z.k > 0 }; }
    if (!w) return null;
    if (this.alarm && w.flucht) { bot.flieht = true; return { x: w.flucht[0], z: w.flucht[1], r: 1.8, ttl: 60, run: true }; }
    if (w.sturm) { const q = this._platz(w.x, w.z, 9); return { x: q.x, z: q.z, r: 4, ttl: 18, run: Math.random() < 0.6 }; }
    if (this.alarm && this.kontakt0 && !w.fest && weit(this.kontakt0, s.pos) < w.eifer) { const q = this._platz(this.kontakt0.x, this.kontakt0.z, 13); return { x: q.x, z: q.z, r: 4, ttl: 14, run: true }; }
    if (w.weg) { w.i++; const p = w.weg[w.i % w.weg.length]; return { x: p[0] + (w.k ? 1.1 : 0), z: p[1] + (w.k ? 0.9 : 0), r: 1.6, ttl: 90, ruhig: true }; }
    return { x: w.px, z: w.pz, r: 1.5, ttl: 25, hold: true, ruhig: true };
  }
  /** Wachen brauchen länger, solange niemand Verdacht hat, vor allem auf Entfernung (Bot.perceive; D = gefühlte Entfernung in m). Nachts zählt, ob die Lampe an ist */
  aufmerksam(D) { return (this.alarm ? 1 : 0.5 / (1 + (D / 32) ** 2)) * (this.def.nacht && !(G.flashlight && G.flashlight.on) ? 0.45 : 1); }
  kontakt(team, x, z) { if (team === 1) { this.kontakt0 = { x, z }; this.kontaktT = G.time; } }
  /** lauter Knall: alle Wachen im Umkreis hören ihn */
  laut(x, z, r) { for (const s of this.wachen) if (s.alive && Math.hypot(s.pos.x - x, s.pos.z - z) < r) s.brain.suspect('schuss', _a.set(x, s.pos.y, z), 0.1, 12); if (r > 120) this.alarmieren(x, z); }
  alarmieren(x, z) {
    if (this.vorbei) return; this.kontakt0 = { x, z }; this.kontaktT = G.time; if (this.alarm) return; this.alarm = true; this.alarmT = G.time; this.alarme++;
    const Z = this.ziel; if (Z && Z.leise) { this.fehl(Z.leise === true ? 'Du wurdest entdeckt' : Z.leise); return; }
    G.hud.notify('Alarm: Sie wissen, dass du hier bist', 'bad'); if (G.audio) G.audio.ui('lost'); if (this.def.alarmFunk && this.alarme === 1) this.funk(this.def.alarmFunk);
    for (const s of this.wachen) if (s.alive) s.brain.goalT = Math.min(s.brain.goalT, G.time + rand(0.3, 2));
  }
  _wachsam(dt) {
    const P = G.player.s, n = this.wachen.length; if (!n) return; this.tick++;
    for (const s of this.wachen) {   // wer den Spieler gut eine Sekunde sieht, meldet ihn über Funk
      if (!s.alive) continue; const b = s.brain, g = b.goal; if (b.target && b.targetVisible) { s.sieht = (s.sieht || 0) + dt; if (s.sieht > 1.3) this.alarmieren(b.target.pos.x, b.target.pos.z); } else s.sieht = Math.max(0, (s.sieht || 0) - dt * 2);
      if (!this.alarm && !s.wache.weg && b.mode === 'objective' && g && g.ruhig && b.idleYaw !== null && Math.hypot(g.x - s.pos.x, g.z - s.pos.z) < 1.7) b.idleYaw = s.wache.yaw;   // auf Posten: in die befohlene Richtung sehen
    }
    const w = P.weapon; if (w && P.alive && w.lastShot > (this.ls ?? -1)) {
      this.ls = w.lastShot; const leise = !!w.def.suppressed || !!w.def.melee; if (!leise && this.wachen.some((s) => s.alive && weit(s.pos, P.pos) < 85)) this.alarmieren(P.pos.x + rand(-6, 6), P.pos.z + rand(-6, 6));
      for (const g of Object.values(this.leute)) if (g.zivil && g.alive) g.brain.knall(weit(g.pos, P.pos) * (leise ? 2.4 : 1), 1);
    }
    const s = this.wachen[this.tick % n]; if (s.alive && !s.brain.target) for (const d of this.tote) {   // Tote werden gefunden
      if (d.gemeldet) continue; const q = Math.hypot(d.x - s.pos.x, d.z - s.pos.z); if (q > 26 || (q > 3 && Math.cos(angleDiff(s.yaw, Math.atan2(-(d.x - s.pos.x), -(d.z - s.pos.z)))) < 0.45) || !G.world.lineClear(s.pos.x, s.pos.y + 1.6, s.pos.z, d.x, d.y + 0.35, d.z, 'sight')) continue;
      d.sicht = (d.sicht || 0) + dt * n; s.brain.suspect('ruf', _a.set(d.x, d.y, d.z), 0.02, 14); if (d.sicht > 4 || q < 6) { d.gemeldet = true; G.hud.notify('Ein Toter wurde gefunden', 'bad'); this.alarmieren(d.x, d.z); }
    }
    if (this.alarm && G.time - this.kontaktT > 45 && G.time - this.alarmT > 45 && !this.wachen.some((o) => o.alive && o.brain.target)) { this.alarm = false; G.hud.notify('Die Wachen beruhigen sich', 'good'); }
  }
  onKill(v, wer, info) {
    v.respawnAt = Infinity; if (v.isPlayer) return; const ich = !!(wer && wer.isPlayer);
    if (v.zivil) { this.fehl(ich ? 'Du hast eine Geisel getötet' : 'Eine Geisel ist gestorben'); return; }
    if (v.freund) { this.funk([['falke', 'Mann am Boden! Wir brauchen Deckung!']]); return; }
    v.totT = G.time; this.tote.push({ x: v.pos.x, y: v.pos.y, z: v.pos.z }); if (this.tote.length > 24) this.tote.shift(); const Z = this.ziel;
    if (Z && Z.nichtToeten && Z.nichtToeten.includes(v.kid)) { this.fehl('Die Zielperson wird lebend gebraucht'); return; } if (!ich) return;
    const d = weit(v.pos, wer.pos); wer.kills++; wer.score += info.zone === 'head' ? 150 : 100; if (G.audio) G.audio.ui('kill');
    G.hud.notify(`${v.wache.haupt ? 'Zielperson ausgeschaltet' : info.zone === 'head' ? 'Kopfschuss' : 'Ausgeschaltet'}${d > 60 ? `  ${Math.round(d)} m` : ''}`);
  }

  // ---------------------------------------------------------------- Ende und Kontrollpunkt
  sieg() { if (this.vorbei) return; this.vorbei = 1; this.siegT = 1.2; }
  fertig() { this.vorbei = 2; this.ergebnis = { sterne: 1 + (this.alarme ? 0 : 1) + (this.versuche ? 0 : 1), zeit: Math.round(this.t) }; merken(this.def.id, this.ergebnis); this._weg(); if (this.heli) this.heli.ende(); this.match.over = true; this.match.winner = 0; if (this.onEnde) this.onEnde(true, this); }
  fehl(grund) { if (this.vorbei) return; this.vorbei = 1; this.fehlt = grund; this.endT = 2.4; G.hud.center(`<b style="color:var(--feind)">${grund}</b>`, 2.4); }
  _weg() { this.el.marker.innerHTML = ''; this.mk = []; this._html = {}; for (const k of ['mission', 'funk', 'aktion', 'marker']) this.el[k].classList.add('hidden'); }
  /** ab dem letzten Kontrollpunkt weiter: Wachen, die noch leben, gehen auf ihre Posten zurück */
  zurueck() {
    this.versuche++; this.vorbei = 0; this.fehlt = null; this.alarm = false; this.kontakt0 = null; this.tote = []; this.funkL = []; G.ragdolls.clear(); if (this.heli) { this.heli.ende(); this.heli = null; }
    this.i = this.punktI; const Z = this.ziel, P = this.startplatz(), vor = this.def.ziele.slice(0, this.i), schon = (id, art) => vor.some((z) => z.art === art && (z.wer || []).includes(id));
    for (const s of this.wachen) {
      const w = s.wache; if (w.sturm) { s.alive = false; s.root.visible = false; continue; }
      if (s.alive || (w.haupt && !schon(s.kid, 'person'))) this._stelle(s);
    }
    for (const s of Object.values(this.leute)) if (s.zivil && !s.gerettet) {
      const frei = schon(s.kid, 'befreien'), a = s.anker, q = frei ? this._platz(P.x, P.z, 3) : this._platz(a.x, a.z); s.haltung = frei ? 'stehen' : a.haltung || 'knien'; s.gefesselt = !frei && a.gefesselt !== false && a.haltung !== 'kopf';
      s.spawn(q.x, q.z, a.yaw || 0); s.brain.reset(); s.brain.mode = frei ? 'folgen' : 'gefangen'; s.brain.da = false; if (frei) s.setStance('stand');
    }
    (this.def.trupp || []).forEach((p, k) => { const s = this.trupp[k], q = this._platz(p.x, p.z); s.spawn(q.x, q.z, p.yaw || 0); s.brain.reset(); });
    if (Z.art === 'entschaerfen') for (const b of this.bomben) { b.aus = false; b.obj.visible = true; }
    if (Z.gelegt) { for (const g of Z.gelegt) if (g) g.removeFromParent(); Z.gelegt = null; } this.nutz = []; this._beginne(Z);
  }

  // ---------------------------------------------------------------- je Bild
  update(dt) {
    const p = G.player; if (!p || !p.spawned || this.i < 0 || this.vorbei === 2) return; this.t += dt; if (this.heli) this.heli.update(dt); this._blinken();
    if (this.vorbei) { if (this.fehlt) { if ((this.endT -= dt) <= 0) this._aus(this.fehlt); } else if (this.siegT > 0 && (this.siegT -= dt) <= 0) this.fertig(); this._funk(dt); return; }
    if (!p.s.alive) { this._anzeigen(); if (p.deadT > 2.6) this._aus('Du bist gefallen'); return; }
    this._wachsam(dt); this._greifen(dt); const Z = this.ziel;
    for (const s of this.wachen) if (s.alive && s.brain.flieht && Math.hypot(s.pos.x - s.wache.flucht[0], s.pos.z - s.wache.flucht[1]) < 2.6) {   // am Fluchtpunkt: bis zum Ablauf der Frist kann man ihn noch erwischen
      if (!s.entk && s.wache.frist > 6) this.funk([`Er ist am Hubschrauber! Du hast noch ${Math.round(s.wache.frist)} Sekunden.`]);
      const v = s.entk; s.entk += dt; for (const r of [10, 5]) if (s.wache.frist > r + 2 && v < s.wache.frist - r && s.entk >= s.wache.frist - r) G.hud.notify(`Noch ${r} Sekunden`, 'bad'); if (s.entk > s.wache.frist) { this.fehl('Die Zielperson ist entkommen'); return; }
    }
    if (this.trupp.length && !this.trupp.some((s) => s.alive)) { this.fehl('Der Trupp wurde ausgelöscht'); return; }
    if (Z && !this.vorbei && this._pruefe(Z, dt)) { if (this.vorbei) return; this.weiter(); if (this.vorbei) return; }
    this._funk(dt); this._anzeigen();
  }
  _aus(grund) { this.vorbei = 2; this.fehlt = grund; this._weg(); if (this.onEnde) this.onEnde(false, this); }
  _blinken() {
    const an = (G.time * 1.6) % 1 < 0.18, Z = this.ziel, aus = (d) => this.bomben.some((b) => b.obj === d && b.aus); for (const d of this.dinge) if (d.userData.licht && !aus(d)) d.userData.licht.material.color.set(an ? 0xff5030 : 0x3a0604);
    if (!Z || Z.uhr == null || Math.floor(Z.uhr) === this._sek) return; this._sek = Math.floor(Z.uhr);
    if (Z.art !== 'halten') for (const d of this.dinge) if (d.userData.zahl && !aus(d)) d.userData.zahl.userData.neu(ziffern(zeitText(Z.uhr))); if (Z.uhr < 10 && Z.uhr > 0 && (Z.art === 'entschaerfen' || Z.zuend === 1) && G.audio) G.audio.ui('ok');
  }
  /** Benutzen-Taste halten: nächstgelegene Stelle in Blickrichtung */
  _greifen(dt) {
    const p = G.player, s = p.s; let best = null, bd = 9; p.viewDir(_a);
    for (const n of this.nutz) {
      if (!n.wenn()) continue; const d = Math.hypot(n.an.x - s.pos.x, n.an.z - s.pos.z); if (d > n.r || Math.abs(n.an.y - s.pos.y) > 2.2) continue;
      const w = _b.set(n.an.x, n.an.y + n.h, n.an.z).sub(p.camPos).normalize().dot(_a); if (w > 0.35 && d - w < bd) { bd = d - w; best = n; }
    }
    if (best !== this.aktion) { this.aktion = best; this.griff = 0; } if (!best) return;
    if (Input.act('use') || this.testUse) { if ((this.griff += dt / best.dauer) >= 1) { this.griff = 0; this.aktion = null; best.ok(); } } else this.griff = Math.max(0, this.griff - dt * 2.5);
  }
  funk(L) { if (L) for (const z of L) this.funkL.push(Array.isArray(z) ? z : ['zentrale', z]); }
  _funk(dt) {
    const E = this.el.funk; if (this.funkT > 0) { this.funkT -= dt; if (this.funkT <= 0) E.classList.add('hidden'); return; } const z = this.funkL.shift(); if (!z) return;
    E.innerHTML = `<b>${FUNKNAME[z[0]] || z[0]}</b> ${z[1]}`; E.classList.remove('hidden'); this.funkT = 1.8 + z[1].length * 0.055; if (G.audio) G.audio.ui('ok');
  }

  // ---------------------------------------------------------------- Anzeige
  /** wo liegt das aktuelle Ziel? Liste von [x, y, z, Klasse] */
  _orte(Z) {
    const y = (x, z) => G.world.heightAt(x, z), L = (Z.wer || []).map((id) => this.leute[id]);
    if (Z.suche) return [[Z.suche[0], y(...Z.suche) + 2, Z.suche[1]]];
    switch (Z.art) {
      case 'person': return L.filter((s) => s.alive).map((s) => [s.pos.x, s.pos.y + 2.3, s.pos.z]);
      case 'befreien': return L.filter((s) => s.brain.mode === 'gefangen').map((s) => [s.pos.x, s.pos.y + 1.6, s.pos.z]);
      case 'sprengen': return Z.zuend ? [] : Z.stellen.filter((q, k) => !Z.gelegt[k]).map((q) => [q.x, q.py + 0.8, q.z]);
      case 'entschaerfen': return this.bomben.filter((b) => !b.aus).map((b) => [b.p.x, b.p.y + 0.8, b.p.z]);
      case 'daten': return [[Z.obj.position.x, Z.obj.position.y + 0.6, Z.obj.position.z]];
      case 'gas': return [[Z.x, y(Z.x, Z.z) + 4, Z.z]];
      case 'decken': return this.trupp.filter((s) => s.alive).map((s) => [s.pos.x, s.pos.y + 2.2, s.pos.z, 'f']);
      case 'abholung': return [[Z.x, y(Z.x, Z.z) + 3.4, Z.z]];
      default: return Z.x != null ? [[Z.x, y(Z.x, Z.z) + 2.2, Z.z]] : [];
    }
  }
  _text(Z) {
    const T = (Z.wer || []).map((id) => this.leute[id]), z = (f, n) => (n > 1 ? `${f} / ${n}` : ''); let t = Z.text, n = '';
    if (Z.art === 'sprengen') { n = z(Z.gelegt.filter(Boolean).length, Z.stellen.length); if (Z.zuend) { t = Z.zuend === 1 ? 'Bring dich in Sicherheit!' : 'Ladungen gezündet'; n = ''; } }
    else if (Z.art === 'entschaerfen') n = z(this.bomben.filter((b) => b.aus).length, this.bomben.length);
    else if (Z.art === 'befreien') n = z(T.filter((s) => s.brain.mode !== 'gefangen').length, T.length);
    else if (Z.art === 'person') n = z(T.filter((s) => !s.alive).length, T.length);
    else if (Z.art === 'gas' && Z.rest) n = `noch ${Z.rest}`;
    else if (Z.art === 'abholung' && this.heli && this.heli.unten) t = Z.rest ? 'Warte, bis alle an Bord sind' : 'Steig in den Hubschrauber';
    return [t, n];
  }
  _anzeigen() {
    const Z = this.ziel, E = this.el, H = this._html; if (!Z) return; const [t, n] = this._text(Z), uhr = Z.uhr > 0 && (Z.art !== 'sprengen' || Z.zuend === 1) ? zeitText(Z.uhr) : '', W = this.wachen;
    const lage = this.alarm ? (W.some((s) => s.alive && s.brain.target) ? 'Entdeckt' : 'Alarm – sie suchen dich') : W.some((s) => s.alive && s.brain.alert) ? 'Jemand ist misstrauisch' : 'Unbemerkt';
    let auge = 0; if (!this.alarm) for (const s of W) if (s.alive) auge = Math.max(auge, Math.min(1, s.brain.aware.get(G.player.s) || 0)); auge = Math.round(auge * 20) * 5;   // wie weit ist die aufmerksamste Wache?
    const h = `<small>${this.def.n}</small><b>${t}${n ? ` <i>${n}</i>` : ''}</b>${uhr ? `<em class="${Z.uhr < 20 && Z.art !== 'halten' ? 'bad' : ''}">${uhr}</em>` : ''}<span class="${this.alarm ? 'al' : ''}">${lage} · Verband ${G.player.s.medkits}</span>${auge > 0 ? `<u><i style="width:${auge}%"></i></u>` : ''}`;
    if (h !== H.m) { H.m = h; E.mission.innerHTML = h; } E.mission.classList.remove('hidden');
    const a = this.aktion, erk = Z.art === 'erkennen' && this.halt > 0.02, q = a ? `<kbd>${Input.label('use')}</kbd> <span>${a.text}</span>` : erk ? '<span>Zielperson wird bestätigt</span>' : ''; E.aktion.classList.toggle('hidden', !q);
    if (q) { if (q !== H.a) { H.a = q; E.aktion.innerHTML = `${q}<i></i>`; } E.aktion.lastChild.style.transform = `scaleX(${clamp(a ? this.griff : this.halt / 1.4, 0, 1)})`; }
    // Marken im Bild
    const O = this.orte = this._orte(Z), cam = G.camera; E.marker.classList.remove('hidden'); while (this.mk.length < O.length) { const d = document.createElement('div'); d.innerHTML = '<i></i><span></span>'; E.marker.appendChild(d); this.mk.push(d); }
    this.mk.forEach((d, k) => {
      const o = O[k]; if (!o) { d.style.display = 'none'; return; } _a.set(o[0], o[1], o[2]); const e = Math.hypot(o[0] - cam.position.x, o[2] - cam.position.z); _a.project(cam); let [x, y] = durchLinse(_a.x, _a.y); const hinten = _a.z > 1; if (hinten) { x = -x; y = -1; }
      const raus = hinten || Math.abs(x) > 0.93 || Math.abs(y) > 0.86; d.style.display = ''; d.className = (o[3] || '') + (raus ? ' rand' : ''); d.style.left = `${clamp(x, -0.93, 0.93) * 50 + 50}%`; d.style.top = `${50 - clamp(y, -0.7, 0.8) * 50}%`;
      d.style.opacity = G.player.s.adsT > 0.5 ? 0.4 : e < 4 ? 0.35 : 1; d.lastChild.textContent = e > 6 ? `${Math.round(e)} m` : '';
    });
  }
  /** alle Figurenarten einmal vor die Kamera stellen, damit im Spiel nichts nachgeladen wird (prewarm in main.js) */
  vorwaermen(x, y, z) {
    const L = [...Object.values(this.leute), ...this.trupp, ...this.wachen.slice(0, 7)], alt = L.map((s) => [s, s.pos.clone(), s.root.visible]);
    L.forEach((s, k) => { s.root.visible = true; s.pos.set(x + (k % 6) * 0.7 - 1.8, y, z - 1 - Math.floor(k / 6)); s.root.position.copy(s.pos); s.updateHitboxes(); s.root.updateMatrixWorld(true); });
    const H = this.heli && this.heli.h.root; if (H) { H.visible = true; H.position.set(x, y, z - 16); H.updateMatrixWorld(true); }
    return () => { if (H) H.visible = false; for (const [s, p, v] of alt) { s.pos.copy(p); s.root.position.copy(p); s.root.visible = v; s.updateHitboxes(); } };
  }
}
