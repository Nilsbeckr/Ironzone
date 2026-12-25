import * as THREE from 'three';
import { G } from '../core/context.js';
import { AMMO, ballisticTable, tableLookup } from '../combat/ballistics.js';
import { angleDiff, clamp, gauss, rand } from '../core/utils.js';
import { PRIMARIES } from '../combat/weapons.js';
import { WURF, angriff } from '../actors/nahkampf.js';
import { Learn } from './learn.js';
import { exposure, haze } from './vision.js';
import { MAT } from '../world/physics.js';
const PRIM = new Set(PRIMARIES);

/** Schwierigkeitsgrade: Reaktionszeit (s), Anfangs-Zielfehler (mrad), Einschwingrate (1/s), Drehrate (rad/s),
 *  sway = bleibendes Zittern/Nachführfehler (mrad, Standardabweichung) – ein Mensch hält nie perfekt still,
 *  head = Anteil der Gefechte, in denen bewusst auf den Kopf gezielt wird (sonst Körpermitte),
 *  fire = Feuerfreude: lange Feuerstöße und kurze Pausen (groß) oder wenige Schüsse und lange Pausen (klein),
 *  crowd = so viel mehr zittert er je weiterem Schützen auf dasselbe Ziel (höchstens drei zählen) – sonst wäre eine Gruppe sofort tödlich.
 *  Messen: tools/duell.js, danger() */
export const DIFF = {
  leicht: { react: 1.3, err: 90, settle: 0.8, turn: 2.6, lead: 0.3, drop: 0.5, nade: 0.03, spot: 0.6, sway: 34, head: 0, fire: 0.65, crowd: 0.5 },
  normal: { react: 0.9, err: 65, settle: 1.1, turn: 3.8, lead: 0.5, drop: 0.7, nade: 0.06, spot: 0.8, sway: 24, head: 0, fire: 0.8, crowd: 0.4 },
  schwer: { react: 0.6, err: 42, settle: 1.6, turn: 5.0, lead: 0.7, drop: 0.85, nade: 0.12, spot: 1.0, sway: 16, head: 0.02, fire: 0.9, crowd: 0.25 },
  elite: { react: 0.4, err: 28, settle: 2.2, turn: 6.5, lead: 0.9, drop: 1.0, nade: 0.2, spot: 1.3, sway: 9.5, head: 0.05, fire: 1.1, crowd: 0.1 },
};
const KEEP = 1.0;   // s: so lange bleibt ein Ziel nach dem Verlust der Sichtlinie „im Gefecht“ (kein Flackern zwischen Kampf und Suche)
export const RANGE = { pistol: 55, revolver: 70, smg: 70, shotgun: 32, rifle: 220, ak: 200, bullpup: 240, lmg: 220, battle: 300, dmr: 350, sniper: 650, amr: 800 };   // Reichweite der Waffen (Anzeige im Inventar)
/** m: weiter schießt kein Bot – Entfernungen, auf die ein Mensch mit dieser Waffe ein Ziel im Gefecht noch sicher erkennt und trifft */
export const ENGAGE = { pistol: 25, revolver: 30, smg: 40, shotgun: 20, rifle: 75, ak: 70, bullpup: 75, lmg: 80, battle: 90, dmr: 110, sniper: 150, amr: 150 };
/** m: so weit kann ein Bot jemanden überhaupt ausmachen (mit Zielfernrohrwaffen weiter); dazu kommt die Grenze der Karte (viewDist) */
const SIGHT = { dmr: 130, sniper: 160, amr: 160 }, SIGHT_DEF = 100;
const SEE_MIN = 0.08, FIRE_MIN = 0.2;             // Anteil des Körpers, der zu sehen sein muss: zum Bemerken bzw. um zu schießen
const SIZE = { stand: 1, crouch: 0.75, prone: 0.4 };   // wie groß jemand in dieser Haltung erscheint
const PRIO = { schuss: 1, ruf: 2, schritte: 3, pfiff: 3, treffer: 4, sicht: 4 };   // ein besserer Hinweis verdrängt den schlechteren
const _eye = new THREE.Vector3(), _t = new THREE.Vector3();

// Ablauf in drei Schritten (alles Weitere steht in README_AI.md):
//   1. wahrnehmen  perceive() sieht, hear() hört, onDamaged()/onNearMiss() spürt Beschuss
//   2. entscheiden decide(): kämpfen (Gegner im Blick) – nachsehen (nur ein Verdacht) – Auftrag erledigen
//   3. handeln     update(): laufen, umsehen, zielen; geschossen wird nur, wenn mayFire() zustimmt
const arrivedAt = (g, s) => g && Math.hypot(g.x - s.pos.x, g.z - s.pos.z) < (g.r || 3);

export class Bot {
  constructor(soldier, diff = 'normal') {
    this.s = soldier; soldier.brain = this;
    this.k = DIFF[diff] || DIFF.normal;
    this.aimErr = new THREE.Vector2(); this.sway = new THREE.Vector2(); this.lastSol = null;
    this.lastKnown = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.target = null; this.targetVisible = false; this.lastSeen = -99; this.reactAt = 0;
    this.path = null; this.pathIdx = 0; this.goal = null; this.goalT = 0; this.repathT = 0;
    this.thinkT = Math.random() * 0.3; this.mode = 'objective';
    this.cover = null; this.coverCheckT = 0; this.peekT = 0; this.peeking = false;
    this.burst = 0; this.burstPause = 0; this.nextShot = 0; this.strafe = 1; this.strafeT = 0;
    this.stuckT = 0; this.stuckPos = new THREE.Vector3(Infinity, 0, 0); this.stuckN = 0;
    this.nadeT = G.time + rand(8, 20); this.threat = null; this.aimHead = false; this.sway.set(0, 0); this.lastSol = null; this.glance = null; this.glanceNext = G.time + rand(2, 6);
    this.holdT = 0; this.stabAt = 0; this.direct = false;
    this.share = 0;                  // wie viele andere gerade auf dasselbe Ziel schießen
    this.aware = new Map();          // je Gegner: wie sicher ist er erkannt? 0 = nicht bemerkt, 1 = erkannt
    this.alert = null;               // Verdacht: ungefähre Stelle eines Gegners, den er gerade nicht sieht
    this.expo = 0; this.lookT = 0; this.aimAt = new THREE.Vector3(); this.seenAt = 0; this.because = 'offen'; this.lineT = 0; this.lineOk = false; this.report = null;
    this.moving = false; this.moveT = 0; this.runT = G.time + rand(4, 9); this.running = true; this.scan = 0; this.scanT = 0; this.idleYaw = null; this.haltT = G.time + rand(8, 20); this.haltEnd = 0; this.cower = 0; this.hurt = false;
  }

  onDamaged(attacker) {
    if (attacker && attacker !== this.s && attacker.team !== this.s.team && attacker.alive) {
      this.suspect('treffer', attacker.pos, 0.12, 14);   // er spürt nur die Richtung, nicht die genaue Stelle
      if (attacker.isPlayer) Learn.playerHit(attacker.pos);
    }
    // getroffen: Zusammenzucken – Ziel verrissen, kurz kein Schuss
    this.aimErr.x += gauss() * 0.02; this.aimErr.y += gauss() * 0.015;
    this.reactAt = Math.max(this.reactAt, G.time + rand(0.12, 0.3));
  }
  onNearMiss(b) {
    const o = b.owner && b.owner.ref ? b.owner.ref : b.owner;
    if (o && o.alive && o.team !== this.s.team) this.suspect('pfiff', o.pos, 0.18, 11);
  }

  /** Verdacht: Ein Gegner könnte ungefähr dort sein. err = Ungenauigkeit (Anteil der Entfernung), ttl = wie lange er der Sache nachgeht.
   *  Ein Verdacht lässt ihn hinschauen, in Deckung gehen und suchen – geschossen wird darauf nie. */
  suspect(kind, pos, err, ttl) {
    if (this.targetVisible) return;
    const s = this.s, A = this.alert, now = G.time, pr = PRIO[kind]; if (A && now < A.until && (pr < A.prio || (pr === A.prio && now - A.t < 1.5))) return;
    const dx = pos.x - s.pos.x, dz = pos.z - s.pos.z, d = Math.hypot(dx, dz), a = gauss() * err, r = 1 + clamp(gauss(), -2, 2) * err * 1.5, c = Math.cos(a) * r, q = Math.sin(a) * r;
    const x = s.pos.x + dx * c - dz * q, z = s.pos.z + dx * q + dz * c;
    if (A && now < A.until && A.kind === kind && !A.arrived) {   // weiterer Hinweis derselben Art: Stelle verbessern, nicht von vorn anfangen
      if (Math.hypot(A.x - x, A.z - z) > 8) A.way = false; A.x = x; A.z = z; A.t = now; A.until = Math.max(A.until, now + ttl); this.lastKnown.set(x, pos.y, z); return;
    }
    // weit entfernte Schüsse und (im Battle Royale) alles, was ihn nicht selbst betrifft: nur kurz hinsehen
    const br = G.match.mode === 'br', shy = br && (s.id % 10 < 6 || G.match.time < 100);
    if ((kind === 'schuss' && (d > 45 || br)) || (shy && pr < 3)) { if (!this.glance || now > this.glance.until + 2) this.glance = { x, z, until: now + rand(0.9, 1.8) }; return; }
    this.alert = { kind, x, z, t: now, until: now + ttl, prio: pr, hold: now + (kind === 'sicht' ? rand(1.2, 2.8) : kind === 'ruf' || kind === 'schuss' ? rand(0.3, 1) : rand(0.8, 2)), arrived: 0 };
    this.lastKnown.set(x, pos.y, z);
  }

  // ---------------------------------------------------------------- Wahrnehmung
  /** Sehen. Jeder Gegner im Blickfeld füllt langsam eine „Erkannt“-Anzeige (aware): schnell, wenn er nah, groß und in Bewegung ist,
   *  langsam, wenn er fern, klein, geduckt oder halb verdeckt ist. Erst bei 1 hat der Bot ihn bemerkt. Verdecktes füllt nichts. */
  perceive(dt) {
    const s = this.s, eye = s.eyePos(_eye), model = s.weapon && s.weapon.def.model, far = Math.min(G.map.viewDist, SIGHT[model] || SIGHT_DEF), M = G.match;
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), grace = M.graceUntil && G.time < M.graceUntil, A = this.alert;
    let best = null, bestScore = Infinity, bv = 0, share = 0;
    for (const e of G.soldiers) {
      if (this.target && e !== s && e.alive && e.brain && e.brain.target === this.target && e.brain.targetVisible) share++;   // wer schießt noch auf mein Ziel?
      if (!e.alive || e.team === s.team || e.zivil) { this.aware.delete(e); continue; }
      if (grace && e !== s.lastThreat) continue;   // Battle Royale: Schonfrist beim Aufwachen (wer beschossen wird, wehrt sich)
      const dx = e.pos.x - s.pos.x, dz = e.pos.z - s.pos.z, d = Math.hypot(dx, dz), had = this.aware.get(e) || 0, held = had >= 1 && e === this.target && G.time - this.lastSeen < 1.5, facing = (dx * fx + dz * fz) / (d || 1);
      // Blickfeld: scharf nach vorn (±35°), aus dem Augenwinkel bis ±78° schwächer, dahinter nichts – außer er stößt fast mit ihm zusammen
      const view = held || facing > 0.82 || d < 1.8 ? 1 : facing > 0.2 ? 0.4 : 0;
      const v = view && d < far * (held ? 1.12 : 1) ? exposure(eye, e, true).v : 0;
      // „gefühlte“ Entfernung: halb verdeckt oder geduckt wirkt jemand so klein, als stünde er weiter weg
      const D = v > 0 ? d / Math.sqrt(v * SIZE[e.stance]) : Infinity;
      if (v < (held ? 0.05 : SEE_MIN) || (!held && D > far)) { if (had > 0 && !held) this.aware.set(e, Math.max(0, Math.min(1, had) - dt * 0.35)); continue; }
      if (!held) {
        const sp = Math.hypot(e.vel.x, e.vel.z), shot = e.weapon && G.time - e.weapon.lastShot < 1 && !e.weapon.def.suppressed, hint = A && Math.hypot(A.x - e.pos.x, A.z - e.pos.z) < 8 + d * 0.15;
        let rate = this.k.spot * view * haze(d) / (0.15 + 0.8 * (D / 50) ** 2);                    // 10 m: sofort · 50 m: knapp 1 s · 100 m: gut 3 s
        rate *= (sp > 5 ? 2.2 : sp > 1 ? 1.6 : 1) * (shot ? 2.5 : 1) * (hint ? 1.6 : 1);             // Bewegung und Mündungsfeuer fallen auf; wer sucht, sieht eher
        if (e.isPlayer) rate *= 1 + 0.4 * Learn.expect(e.pos.x, e.pos.z);                          // gelernt: „dort schießt er gern“
        if (G.mission && s.team === 1) rate *= G.mission.aufmerksam(D);                            // Kampagne: ahnungslose Wachen
        const now = had >= 1 ? had : Math.min(1, had + rate * dt); this.aware.set(e, now); if (now < 1) continue;
        this.because = shot ? 'schuss' : hint ? A.kind : sp > 5 ? 'rennen' : sp > 1 ? 'bewegung' : 'offen';
      }
      const score = d * (e === this.target ? 0.6 : 1) * (e === s.lastThreat ? 0.6 : 1);
      if (score < bestScore) { bestScore = score; best = e; bv = v; }
    }
    this.share = Math.min(3, share);
    if (best) {
      if (best !== this.target || !this.targetVisible) {
        const d = best.pos.distanceTo(s.pos), fresh = best !== this.target || G.time - this.lastSeen > KEEP;
        if (best !== this.target) this.aimHead = d < 60 && Math.random() < this.k.head;
        this.target = best;
        if (fresh) {   // nur bei neuem Ziel bzw. nach echtem Sichtverlust neu reagieren – kurzes Verdecken (Baum, Zaun) setzt nichts zurück
          const m = best.isPlayer ? Learn.skillMul() : 1;
          this.reactAt = G.time + this.k.react * m * rand(0.75, 1.35) * (1 + s.suppression); this.seenAt = G.time;
          this.aimErr.set(gauss(), gauss()).multiplyScalar(this.k.err * m * 0.001 * (1 + d / 120) * (1 + s.suppression) * (1.4 - 0.4 * bv));   // von wem wenig zu sehen ist, der ist schwerer anzuvisieren
          this.callOut(best);
        }
        this.lookT = 0; this.lineT = 0;
      }
      this.targetVisible = true; this.lastSeen = G.time; this.lastKnown.copy(best.pos); this.alert = null;
    } else {
      if (this.targetVisible) this.loseSight();
      if (this.target && (!this.target.alive || G.time - this.lastSeen > 7)) { if (this.target.alive) this.aware.delete(this.target); this.target = null; }
    }
    // gelernt: ohne Ziel ab und zu zur Stelle schauen, von der aus der Spieler zuletzt geschossen hat
    const P = G.player && G.player.s;
    if (!this.target && !this.alert && P && P.team !== s.team && G.time > this.glanceNext) {
      this.glanceNext = G.time + rand(4, 9);
      const sp = Learn.likelySpot(s.pos.x, s.pos.z);
      this.glance = sp && Math.random() < 0.6 ? { x: sp.x, z: sp.z, until: G.time + rand(1, 2.2) } : null;
    }
  }
  /** Sicht verloren: Er merkt sich, wo der Gegner zuletzt war und wohin er lief */
  loseSight() {
    this.targetVisible = false; this.burst = 0; const t = this.target; if (!t || !t.alive) return;
    _t.copy(t.pos).addScaledVector(t.vel, 0.5); _t.y = t.pos.y; this.suspect('sicht', _t, 0.01, 18); if (this.cover && this.alert) this.alert.hold = G.time + rand(3, 6);
  }
  /** Hören: Schüsse (gedämpfte nur nah), rennende und gehende Schritte. Wer schleicht oder liegt, ist nicht zu hören. Richtung und Entfernung bleiben ungenau. */
  hear() {
    if (this.targetVisible) return; const s = this.s, M = G.match;
    if (M.graceUntil && G.time < M.graceUntil) return;
    for (const e of G.soldiers) {
      if (!e.alive || e.team === s.team || e.zivil) continue;
      const d = Math.hypot(e.pos.x - s.pos.x, e.pos.z - s.pos.z); if (d > 110) continue;
      if (e.weapon && G.time - e.weapon.lastShot < 0.35 && d < (e.weapon.def.suppressed ? 25 : 110)) this.suspect('schuss', e.pos, 0.12, 9);
      const sp = Math.hypot(e.vel.x, e.vel.z); if (e.stance === 'stand' && d < (sp > 5 ? 15 : sp > 2.6 ? 7 : 0)) this.suspect('schritte', e.pos, 0.15, 8);
    }
  }
  /** Zuruf: Kameraden in der Nähe erfahren nach einem Moment ungefähr, wo der Gegner ist */
  callOut(e) {
    const s = this.s; if (G.match.contact) G.match.contact(s.team, e.pos.x, e.pos.z);
    for (const o of G.soldiers) if (o !== s && o.alive && o.team === s.team && o.brain && o.brain.suspect && o.pos.distanceTo(s.pos) < 30) o.brain.call = { at: G.time + rand(0.8, 1.8), x: e.pos.x + gauss() * 3, y: e.pos.y, z: e.pos.z + gauss() * 3 };
  }

  // ---------------------------------------------------------------- Entscheidungen
  decide() {
    const s = this.s, w = s.weapon;
    if (!this.targetVisible && !w.reloading && w.mag < w.def.mag * 0.4 && w.reserve > 0) w.startReload();
    if (w.mag === 0 && w.reserve === 0 && s.wi === 0 && s.weapons[1]) s.setWeapon(1);
    else if (w.mag === 0 && w.reserve === 0 && !w.def.melee && s.weapons[3]) s.setWeapon(3);   // leergeschossen und ohne Seitenwaffe: Messer ziehen
    if (s.wi === 1 && !this.targetVisible && s.weapons[0] && s.weapons[0].mag + s.weapons[0].reserve > 0) s.setWeapon(0);
    // Primärwaffe verloren (Armtreffer)? -> nächste herumliegende Waffe aufheben
    if (!s.weapons[0] && G.pickups && !s.noPickup) {
      const near = G.pickups.nearest(s.pos.x, s.pos.y, s.pos.z, 40, (p) => PRIM.has(p.w.id) && p !== this.meide && (!p.claimed || p.claimed === s || !p.claimed.alive));
      if (near) {
        if (near.d < 1.6) { s.weapons[0] = G.pickups.take(near.p); s.setWeapon(0); this.goal = null; this.path = null; }
        else if (!this.targetVisible || near.d < 10) {
          near.p.claimed = s; this.mode = 'objective'; this.cover = null;
          if (this.goal && this.goal.pickup === near.p && G.time - this.holT > 14) { this.meide = near.p; near.p.claimed = null; this.goal = null; return; }   // nicht zu erreichen: eine andere suchen
          if (!this.goal || this.goal.pickup !== near.p) {
            const m = near.p.pos; this.holT = G.time;
            this.goal = { x: m.x, z: m.z, r: 1.2, pickup: near.p }; this.goalT = G.time + 15; this.setPath(m.x, m.z);
          }
          return;
        }
      }
    }
    if (G.mission && s.wache && s.wache.flucht && G.mission.alarm) {   // Kampagne: die Zielperson läuft zum Fluchtpunkt, statt zu kämpfen
      this.mode = 'objective'; this.cover = null; if (s.stance !== 'stand') s.setStance('stand'); if (!this.flieht || !this.goal) { this.goal = G.mission.auftrag(this); this.path = null; }
      if ((!this.path || this.pathIdx >= this.path.length) && G.time > this.repathT) { this.setPath(this.goal.x, this.goal.z); this.repathT = G.time + 1.5; } return;
    }
    const t = this.target, br = G.match.mode === 'br';
    // Messer: Gegner direkt anlaufen (im Zickzack, ohne Deckung) und aus der Nähe zustechen
    if (s.weapon && s.weapon.def.melee) {
      if (t && t.alive && (this.targetVisible || G.time - this.lastSeen < 7) && (!br || t.pos.distanceTo(s.pos) < 8)) {   // Battle Royale: erst eine Waffe suchen, zustechen nur aus nächster Nähe
        this.mode = 'melee'; this.cover = null; this.engageR = Infinity;
        if (s.stance !== 'stand') s.setStance('stand');
        const to = this.targetVisible ? t.pos : this.lastKnown, d = to.distanceTo(s.pos);
        this.direct = this.targetVisible && d < 20 && G.world.lineClear(s.pos.x, s.pos.y + 0.5, s.pos.z, t.pos.x, t.pos.y + 0.5, t.pos.z);
        if (!this.direct && (!this.path || this.pathIdx >= this.path.length || G.time > this.repathT)) { this.setPath(to.x, to.z); this.repathT = G.time + 1; }
        return;
      }
      if (this.mode === 'melee') { this.mode = 'objective'; this.goal = null; this.path = null; this.direct = false; }
    }
    // Battle Royale: jeder ist auf sich gestellt -> Gefechte nur auf kürzere Distanz suchen (wer beschossen wird, wehrt sich immer)
    // Zurückhaltende Bots (60 %) und alle in der Anfangsphase (Aufwachen, Plündern) kämpfen nur auf kurze Distanz.
    const passive = br && (s.id % 10 < 6 || G.match.time < 100);
    let engageR = (ENGAGE[w.def.model] || 80) * (br && t !== s.lastThreat ? (passive ? 0.33 : 0.8) : 1);
    if (passive && t !== s.lastThreat) engageR = Math.min(engageR, G.match.time < 100 ? 12 : 30);   // Plünderphase: nur Nahbegegnungen
    this.engageR = engageR;
    const tDist = t ? t.pos.distanceTo(s.pos) : Infinity;
    // nur mit Messer oder Pistole gegen einen Bewaffneten: ausweichen und weiter nach Waffen suchen statt anzugreifen
    if (br && t && this.targetVisible && !s.weapons[0] && (t.weapons[0] || (w.def.melee && t.weapons[1])) && tDist > (w.def.melee ? 8 : 14) && G.time > (this.evadeT || 0)) {
      this.evadeT = G.time + 8; this.mode = 'objective'; this.cover = null; this.target = null; this.targetVisible = false;
      const dx = s.pos.x - t.pos.x, dz = s.pos.z - t.pos.z, l = Math.hypot(dx, dz) || 1, q = G.nav.randomNear(s.pos.x + dx / l * 45, s.pos.z + dz / l * 45, 12);
      this.goal = { x: q.x, z: q.z, r: 4 }; this.goalT = G.time + 12; this.setPath(q.x, q.z);
      return;
    }
    const seen = t && (this.targetVisible || G.time - this.lastSeen < KEEP) && t.alive && !(br && w.def.melee);
    if (seen && tDist < engageR) {
      this.mode = 'combat';
      const d = tDist;
      if (s.health < 35 && !this.hurt) { this.hurt = true; this.cower = G.time + rand(3, 6); this.coverCheckT = 0; } else if (s.health > 50) this.hurt = false;   // schwer getroffen: erst einmal weg vom Feuer
      if (!this.cover && d > 12 && (G.time > this.coverCheckT || (w.reloading && !this.reloadCover))) {   // nachladen: möglichst hinter Deckung
        this.coverCheckT = G.time + rand(3, 6); this.reloadCover = w.reloading;
        const c = this.findCover(t.pos.x, t.pos.y, t.pos.z, this.cower > G.time ? 26 : 16);
        if (c) { this.cover = c; this.setPath(c.x, c.z); }
      }
      if (!w.reloading) this.reloadCover = false;
      // Haltung auf Distanz
      if (!this.cover && !this.moving && G.time > this.holdT) {
        this.holdT = G.time + rand(2, 5);
        const def = w.def.model;
        const r = Math.random();
        if (d > 45 && (def === 'sniper' || def === 'lmg' || def === 'dmr') && r < 0.6) s.setStance('prone');
        else if (d > 25 && r < 0.55) s.setStance('crouch');
        else s.setStance('stand');
      }
      if (G.time > this.nadeT && s.grenades.frag > 0 && d > 12 && d < 32 && Math.random() < this.k.nade && this.mateFree(this.lastKnown.x, this.lastKnown.z)) {
        this.nadeT = G.time + rand(12, 25); this.throwGrenade(this.lastKnown.x, this.lastKnown.z);
      }
    } else if (seen && !br && t === s.lastThreat && G.time - s.lastThreatTime < 5 && this.duckAway(t)) {   // sieht ihn, ist aber zu weit weg, um zurückzuschießen: aus der Schusslinie
      this.mode = 'hunt';
    } else if (this.alert && G.time < this.alert.until) {
      this.mode = 'hunt'; this.investigate();
    } else {
      if (this.mode !== 'objective') { this.mode = 'objective'; this.cover = null; this.goal = null; this.alert = null; this.running = false; this.runT = G.time + rand(4, 8); }
      if (s.stance !== 'stand' && s.suppression < 0.3 && G.time > this.haltEnd && !(arrivedAt(this.goal, s) && this.goal.hold)) s.setStance('stand');
      const g = this.goal;
      const arrived = g && Math.hypot(g.x - s.pos.x, g.z - s.pos.z) < (g.r || 3);
      if (!g || G.time > this.goalT || (arrived && G.time > this.goalT - (g.hold ? 0 : 15))) {   // hold: am Ziel abwarten (Battle Royale: Stellung halten statt ständig weiterziehen)
        this.goal = G.match.assignGoal(this);
        this.goalT = G.time + (this.goal && this.goal.ttl ? this.goal.ttl : rand(25, 45));   // weite Wege (große Karte) bekommen mehr Zeit
        if (this.goal) this.setPath(this.goal.x, this.goal.z);
      } else if (!arrived && (!this.path || this.pathIdx >= this.path.length) && G.time > this.repathT) {
        this.setPath(g.x, g.z); this.repathT = G.time + 3;
      }
    }
    if (s.suppression > 0.7 && s.stance === 'stand' && this.mode !== 'objective') s.setStance('crouch');
  }

  duckAway(t) {
    if (!this.cover && G.time > this.coverCheckT) { this.coverCheckT = G.time + rand(2, 4); this.cover = this.findCover(t.pos.x, t.pos.y, t.pos.z, 26); if (this.cover) this.setPath(this.cover.x, this.cover.z); }
    return !!this.cover;
  }
  /** Einem Verdacht nachgehen: unter Beschuss in Deckung – kurz abwarten und hinzielen – vorsichtig hin – dort umsehen – aufgeben */
  investigate() {
    const s = this.s, A = this.alert, d = Math.hypot(A.x - s.pos.x, A.z - s.pos.z), hot = A.kind === 'treffer' || A.kind === 'pfiff';
    if (!this.cover && !A.arrived && G.time > this.coverCheckT && ((hot && G.time - A.t < 2) || s.health < 35)) {
      this.coverCheckT = G.time + rand(2, 4); const c = this.findCover(A.x, this.lastKnown.y, A.z, 22);
      if (c) { this.cover = c; this.path = null; this.setPath(c.x, c.z); A.hold = G.time + rand(4, 7); A.until = Math.max(A.until, A.hold + 9); } else if (Math.random() < 0.6) s.setStance('crouch');
    }
    if (this.cover) { if (G.time < A.hold || this.cower > G.time) return; this.cover = null; this.path = null; }
    if (G.time < A.hold) { this.path = null; if (d > 12 && s.stance === 'stand' && Math.random() < 0.15) s.setStance('crouch'); return; }
    if (G.time > this.nadeT && s.grenades.frag > 0 && A.kind === 'sicht' && d > 10 && d < 30 && Math.random() < this.k.nade * 2 && this.mateFree(A.x, A.z)) { this.nadeT = G.time + rand(12, 25); this.throwGrenade(A.x, A.z); }
    if (A.arrived) return;
    if (d < 2.5 || (A.way && (!this.path || this.pathIdx >= this.path.length))) { A.arrived = G.time; A.until = G.time + rand(3, 4.8); this.path = null; return; }
    if (!A.way && G.time > this.repathT) { const q = G.nav.randomNear(A.x, A.z, 2.5); if (this.setPath(q.x, q.z)) A.way = true; else if (G.nav.budget > 0) A.until = G.time; this.repathT = G.time + 0.4; }
    if (s.stance === 'prone' || (d > 16 && s.stance === 'crouch')) s.setStance('stand'); else if (d < 13 && s.stance === 'stand') s.setStance('crouch');   // das letzte Stück geduckt
  }
  /** steht kein Kamerad in der Nähe der Stelle, auf die eine Granate soll? */
  mateFree(x, z) { for (const o of G.soldiers) if (o !== this.s && o.alive && o.team === this.s.team && Math.hypot(o.pos.x - x, o.pos.z - z) < 8) return false; return true; }

  setPath(x, z) {
    if (G.nav.budget <= 0) { this.repathT = G.time + 0.3; return false; }
    G.nav.budget--;
    const p = G.nav.findPath(this.s.pos.x, this.s.pos.z, x, z);
    this.path = p; this.pathIdx = p && p.length > 1 && G.nav.lineWalkable(this.s.pos.x, this.s.pos.z, p[1].x, p[1].z) ? 1 : 0;   // dicht an einem Hindernis (Deckung): erst einen Schritt davon weg
    if (!p && this.mode === 'objective') { this.goal = null; this.repathT = G.time + 1; } // unerreichbar -> neues Ziel
    return !!p;
  }

  findCover(ex0, ey0, ez0, reach = 16) {
    const s = this.s; let best = null, bd = Infinity;
    for (const c of G.map.cover) {
      if (c.building || c.h > 1.75 || c.h < 0.75) continue;
      const d = Math.hypot(c.x - s.pos.x, c.z - s.pos.z);
      if (d > reach) continue;
      const ex = c.x - ex0, ez = c.z - ez0, el = Math.hypot(ex, ez) || 1;
      if (el < 8) continue;
      const off = c.wall ? 0.75 : c.r + 0.6;
      const px = c.x + ex / el * off, pz = c.z + ez / el * off;
      if (!G.nav.walkableAt(px, pz)) continue;
      const gy = G.world.groundHeight(px, pz, s.pos.y + 2);
      if (G.world.lineClear(ex0, ey0 + 1.5, ez0, px, gy + 0.85, pz, 'bullet')) continue;
      let score = d;
      for (const o of G.soldiers) if (o !== s && o.alive && o.team === s.team && Math.hypot(o.pos.x - px, o.pos.z - pz) < 1.5) score += 12;
      if (score < bd) { bd = score; best = { x: px, z: pz, h: c.h }; }
    }
    return best;
  }

  throwGrenade(tx, tz) {
    const s = this.s, w = s.weapon; if (s.grenades.frag <= 0 || this.wurf || !w || w.reloading) return;
    s.grenades.frag--; s.wurfT = G.time; this.wurf = { at: G.time + WURF.los, tx, tz }; w.cool = Math.max(w.cool, WURF.ende); this.ring = G.time + WURF.ring; this.burst = 0;   // erst die Bewegung (soldier.js _wurf), dann fliegt sie
  }
  /** Granate verlässt die Hand: Wurfbahn vom Ort der Hand zum Ziel */
  werfen() {
    const s = this.s, { tx, tz } = this.wurf; this.wurf = null;
    const eye = s.eyePos(new THREE.Vector3()), n = s.nade; let quat = null; if (n && n.visible) { n.updateWorldMatrix(true, false); _t.setFromMatrixPosition(n.matrixWorld); if (_t.distanceTo(eye) < 0.9 && G.world.lineClear(eye.x, eye.y, eye.z, _t.x, _t.y, _t.z, 'solid')) { eye.copy(_t); quat = n.getWorldQuaternion(new THREE.Quaternion()); n.visible = false; } }
    const ty = G.world.groundHeight(tx, tz, G.world.heightAt(tx, tz) + 1.0);
    const dx = tx - eye.x, dz = tz - eye.z, d = Math.hypot(dx, dz) * 1.06, dy = ty - eye.y;
    const v = 15.5, g = 9.81;
    const disc = v ** 4 - g * (g * d * d + 2 * dy * v * v);
    const th = disc >= 0 ? Math.atan((v * v - Math.sqrt(disc)) / (g * d)) : Math.PI / 4;
    const k = d / 1.06 || 1;
    const vel = new THREE.Vector3(dx / k * v * Math.cos(th), v * Math.sin(th), dz / k * v * Math.cos(th));
    vel.x += gauss() * 0.6; vel.z += gauss() * 0.6;
    if (!quat) eye.y += 0.2;
    G.grenades.throw(s, eye, vel, 'frag', undefined, quat);
  }

  // ---------------------------------------------------------------- Zielen
  aimSolution(e) {
    const s = this.s, eye = s.eyePos(_eye);
    if (s.weapon.def.melee) {   // Messer: auf die Brust, ohne Ballistik
      const ty = e.pos.y + (e.stance === 'prone' ? 0.3 : e.height() * 0.62), dx = e.pos.x - eye.x, dz = e.pos.z - eye.z, d = Math.hypot(dx, dz);
      return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(ty - eye.y, d), d };
    }
    const def = s.weapon.def, tab = ballisticTable(AMMO[def.ammo], def.v0);
    // auf das zielen, was zu sehen ist: Mitte des sichtbaren Körpers; nur selten bewusst der Kopf
    const ty = this.aimHead && e.stance !== 'prone' && this.headSeen ? e.pos.y + e.eyeY() + 0.05 : e.pos.y + this.aimAt.y;
    const ax = e.pos.x + this.aimAt.x, az = e.pos.z + this.aimAt.z, d0 = Math.hypot(ax - eye.x, az - eye.z);
    const tof = tableLookup(tab, tab.tof, d0);
    const tx = ax + e.vel.x * tof * this.k.lead, tz = az + e.vel.z * tof * this.k.lead;
    const drop = tableLookup(tab, tab.drop, d0) * this.k.drop;
    const dx = tx - eye.x, dz = tz - eye.z, dy = ty - eye.y + drop, d = Math.hypot(dx, dz);
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, d), d: d0 };
  }

  // ---------------------------------------------------------------- Handeln (jedes Frame)
  update(dt) {
    const s = this.s; if (!s.alive) return;
    this.thinkT -= dt;
    this.thinkDt = (this.thinkDt || 0) + dt;
    if (this.thinkT <= 0) {
      this.thinkT = 0.2 + Math.random() * 0.12; this.perceive(this.thinkDt); this.hear(); this.thinkDt = 0;
      if (this.call && G.time > this.call.at) { this.suspect('ruf', this.call, 0.03, 9); this.call = null; }
      this.decide();
    }
    this.watch(dt);
    if (this.stabAt && G.time >= this.stabAt) { this.stabAt = 0; this.stabHit(); }
    if (this.wurf) { if (this.ring && G.time >= this.ring) { this.ring = 0; G.audio && G.audio.pin(s.pos.x, s.pos.y + 1.3, s.pos.z); } if (G.time >= this.wurf.at) this.werfen(); }
    const w = s.weapon;
    let wx = 0, wz = 0, sprint = false, jump = false;
    // --- Bewegung
    const following = this.path && this.pathIdx < this.path.length;
    const inCombat = this.mode === 'combat';
    if ((inCombat || this.mode === 'hunt') && this.cover) {
      const dc = Math.hypot(this.cover.x - s.pos.x, this.cover.z - s.pos.z);
      if (dc > 0.6 && following) { [wx, wz] = this.follow(); if (dc > 3 && s.stance !== 'stand') s.setStance('stand'); sprint = dc > 4 && (!inCombat || this.cower > G.time || s.suppression > 0.25); }   // in Deckung hasten
      else {
        // in Deckung: abwechselnd ducken und auftauchen
        this.peekT -= dt;
        if (this.peekT <= 0) { this.peeking = !this.peeking; this.peekT = this.peeking ? rand(1.4, 3) : rand(0.9, 2.2) * (1 + s.suppression); }
        s.setStance(this.peeking && !w.reloading && G.time > this.cower ? 'stand' : 'crouch');
      }
    } else if (inCombat) {
      const t = this.target, close = t && t.pos.distanceTo(s.pos) < 14;
      // Nah: in Bewegung schießen. Sonst wie ein Schütze: anhalten, schießen, ein paar Schritte wechseln, wieder anhalten
      if (close) this.moving = true;
      else if ((this.moveT -= dt) <= 0) { this.moving = !this.moving && s.stance !== 'prone' && Math.random() < 0.45 + s.suppression * 0.5 + (w.reloading || this.expo < FIRE_MIN ? 0.4 : 0); this.moveT = this.moving ? rand(0.8, 1.7) : rand(1.6, 3.4); if (this.moving && s.stance === 'crouch') s.setStance('stand'); this.strafe = Math.random() < 0.5 ? -1 : 1; }
      if (close && (this.strafeT -= dt) <= 0) {
        // seitlich ausweichen: meist weiter in dieselbe Richtung oder kurz stehen bleiben, selten abrupt umkehren
        const r = Math.random(); this.strafeT = rand(1.0, 2.6);
        this.strafe = r < 0.25 ? 0 : r < 0.75 ? (this.strafe || (Math.random() < 0.5 ? -1 : 1)) : -(this.strafe || 1);
      }
      if (t && s.stance !== 'prone' && this.moving && this.strafe) {
        const dx = this.lastKnown.x - s.pos.x, dz = this.lastKnown.z - s.pos.z, d = Math.hypot(dx, dz) || 1;
        wx = -dz / d * this.strafe; wz = dx / d * this.strafe;
        if (!G.nav.walkableAt(s.pos.x + wx * 1.2, s.pos.z + wz * 1.2)) { this.strafe = -this.strafe; wx = -wx; wz = -wz; }
        if (d < 8 && w.def.model === 'shotgun') { wx += dx / d * 0.6; wz += dz / d * 0.6; }
      }
    } else if (this.mode === 'melee' && this.target) {
      const t = this.target, dx = t.pos.x - s.pos.x, dz = t.pos.z - s.pos.z, d = Math.hypot(dx, dz) || 1;
      if (this.direct || !following) { const k = clamp((d - 1.05) / 1.2, 0, 1); wx = dx / d * k; wz = dz / d * k; }   // vor dem Gegner abbremsen, nicht in ihn hineinlaufen
      else [wx, wz] = this.follow();
      if (this.direct && d > 7) { const k = Math.sin(G.time * 2.1 + s.id * 1.7) * 0.45; wx += -dz / d * k; wz += dx / d * k; }   // im Zickzack anlaufen
      sprint = d > 3.8 && s.suppression < 0.9;
    } else if (following) {
      const g = this.goal, far = g ? Math.hypot(g.x - s.pos.x, g.z - s.pos.z) : 0;
      // Tempo: außer Gefahr abwechselnd laufen und gehen; nach Feindkontakt und beim Nachsehen mit schussbereiter Waffe gehen
      if (G.time > this.runT) { this.running = !this.running; this.runT = G.time + (this.running ? rand(5, 9) : rand(4, 8)); }
      const calm = G.time - this.lastSeen > 9 && G.time - s.lastThreatTime > 9;
      const ruhig = this.mode === 'objective' && g && g.ruhig;   // Kampagne: Streife geht gemächlich ihre Runde
      if (this.mode === 'objective' && !(g && g.run) && !ruhig && !this.running && far > 10 && G.time > this.haltT) { this.haltT = G.time + rand(10, 24); this.haltEnd = G.time + rand(0.9, 2); if (Math.random() < 0.5) s.setStance('crouch'); }
      if (G.time > this.haltEnd) [wx, wz] = this.follow();   // sonst: kurz stehen bleiben, horchen, umsehen
      sprint = this.mode === 'objective' && far > 14 && s.suppression < 0.3 && ((g && g.run) || (this.running && calm && !ruhig));
      if (!sprint && s.stance === 'stand') { const k = ruhig ? 0.4 : this.mode === 'hunt' ? 0.8 : 0.72; wx *= k; wz *= k; }   // zügiges Gehen statt Dauerlauf
    }
    // Abstand zu Kameraden
    for (const o of G.soldiers) {
      if (o === s || !o.alive) continue;
      const dx = s.pos.x - o.pos.x, dz = s.pos.z - o.pos.z, d2 = dx * dx + dz * dz;
      if (d2 < 1.4 && d2 > 1e-4) { const d = Math.sqrt(d2); wx += dx / d * 0.6; wz += dz / d * 0.6; }
    }
    if (this.sideT > G.time && (wx || wz)) { const x = wx; wx = wx * 0.3 - wz * this.sideD; wz = wz * 0.3 + x * this.sideD; }
    const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
    // Festgefahren?
    if (wl > 0.3 && !s.down) this.stuckT += dt; else { this.stuckT = 0; this.stuckPos.copy(s.pos); }   // nur zählen, solange er wirklich laufen will
    if (this.stuckT > 1.5) {
      const moved = Math.hypot(s.pos.x - this.stuckPos.x, s.pos.z - this.stuckPos.z);
      if (wl > 0.3 && moved < 0.4) {
        this.stuckN++; jump = this.stuckN > 1; this.sideT = G.time + 0.6; this.sideD = Math.random() < 0.5 ? -1 : 1;   // erst einen Schritt zur Seite, dann springen, dann umplanen
        if (this.stuckN > 2) { this.stuckN = 0; this.path = null; this.goal = null; this.cover = null; this.repathT = 0; }
      } else this.stuckN = 0;
      this.stuckT = 0; this.stuckPos.copy(s.pos);
    }
    const A = this.mode === 'hunt' ? this.alert : null, holding = A && !A.arrived && G.time < A.hold && (!this.cover || this.peeking);   // Waffe im Anschlag auf die verdächtige Stelle
    s.ads = s.drawT <= 0 && !s.sprinting && !!((inCombat && this.target && (!this.moving || this.cover) && this.target.pos.distanceTo(s.pos) > 12) || (holding && wl < 0.1));
    s.move(dt, wx, wz, sprint, jump);
    // --- Zielen & Feuern
    const t = this.target;
    let wantYaw = s.yaw, wantPitch = 0;
    if (t && t.alive && !s.sprinting && (this.targetVisible || (G.time - this.lastSeen < KEEP && this.lastSol))) {
      // sichtbar: Lösung neu rechnen; kurz verdeckt: auf die letzte Stelle halten (kein Mitführen durch die Deckung)
      const sol = this.targetVisible ? (this.lastSol = this.aimSolution(t)) : this.lastSol;
      this.aimErr.multiplyScalar(Math.exp(-this.k.settle * dt));
      const lat = Math.hypot(t.vel.x, t.vel.z);
      if (lat > 2) this.aimErr.x += gauss() * 0.0006 * lat * dt * 10;
      // bleibendes Zittern und Nachführfehler (Ornstein-Uhlenbeck-Rauschen): größer in Bewegung, im Stehen, ohne Visier, unter Beschuss
      const own = Math.hypot(s.vel.x, s.vel.z), stF = s.stance === 'prone' ? 0.55 : s.stance === 'crouch' ? 0.8 : 1;
      let sig = this.k.sway * 0.00115 * (1 + own * 0.26) * stF * (1 + s.suppression * 1.5) * (s.ads ? 1 : 1.5) * (1 + lat * 0.12) * (1 + this.k.crowd * this.share);
      if (t.isPlayer) sig *= Learn.skillMul();
      const a = Math.exp(-1.8 * dt), q = sig * Math.sqrt(1 - a * a);
      this.sway.x = this.sway.x * a + gauss() * q; this.sway.y = this.sway.y * a + gauss() * q * 0.8;
      wantYaw = sol.yaw + this.aimErr.x + this.sway.x; wantPitch = sol.pitch + this.aimErr.y + this.sway.y;
      this.turn(dt, wantYaw, wantPitch);
      const err = Math.abs(angleDiff(s.yaw, wantYaw)) + Math.abs(s.pitch - wantPitch);
      if (w.def.melee) { if (this.targetVisible && G.time > this.reactAt && sol.d < 1.6 && err < 0.45 && s.drawT <= 0 && !this.stabAt) this.stab(w); }
      else if (err < 0.06 && this.mayFire(t, sol.d)) this.trigger(w, sol.d);
      else this.burst = 0;
    } else {
      // kein Ziel im Blick: wohin sieht er?
      const go = Math.hypot(s.vel.x, s.vel.z) > 0.6, dir = Math.atan2(-s.vel.x, -s.vel.z); let quick = 0.45;
      if ((this.scanT -= dt) <= 0) { const r = Math.random(); this.scanT = rand(1.2, 3.2); this.scan = (r < 0.35 ? 0 : (Math.random() < 0.5 ? -1 : 1) * rand(0.35, 1)); }   // Blick wandert
      if (A) {
        const to = Math.atan2(-(A.x - s.pos.x), -(A.z - s.pos.z)); quick = 0.8;
        if (A.arrived) { wantYaw = (A.base ?? (A.base = s.yaw)) + Math.sin((G.time - A.arrived) * 1.5) * 1.9; quick = 0.5; }   // am Ort: nach beiden Seiten absuchen
        else wantYaw = go && (s.sprinting || Math.abs(angleDiff(dir, to)) > 1.5) ? dir : to;
      } else if (this.mode === 'melee' && t) wantYaw = Math.atan2(-(this.lastKnown.x - s.pos.x), -(this.lastKnown.z - s.pos.z));
      else if (this.glance && G.time < this.glance.until && !s.sprinting) { wantYaw = Math.atan2(-(this.glance.x - s.pos.x), -(this.glance.z - s.pos.z)); quick = 0.7; }
      else if (go) { wantYaw = dir + (s.sprinting ? 0 : this.scan * 0.75); this.idleYaw = null; if (s.sprinting) quick = 0.8; }   // beim Gehen nach links und rechts sehen, beim Rennen nach vorn
      else { if (this.idleYaw === null) this.idleYaw = s.yaw; wantYaw = this.idleYaw + this.scan * 1.5; }                        // im Stehen die Umgebung absuchen
      // ohne Ziel weich drehen: Drehgeschwindigkeit baut sich auf und läuft aus
      const tm = this.k.turn * quick, want = clamp(angleDiff(s.yaw, wantYaw) * 4, -tm, tm); this.av = (this.av || 0) + clamp(want - (this.av || 0), -22 * dt, 22 * dt); s.yaw += this.av * dt;
      s.pitch += clamp((wantPitch - s.pitch) * 5, -3, 3) * dt; return;
    }
  }

  /** Blick auf das Ziel zwischen zwei Denkschritten (alle 0,08 s): Verschwindet es hinter einer Deckung, endet das Feuer sofort */
  watch(dt) {
    const t = this.target; if (!t || !t.alive || !this.targetVisible || (this.lookT -= dt) > 0) return;
    this.lookT = 0.08; const x = exposure(this.s.eyePos(_eye), t); this.expo = x.v; this.headSeen = x.head > 0.5;
    if (x.v < 0.05) { this.loseSight(); return; }
    const k = this.seenAt === this.aimSeen ? 0.35 : 1; this.aimSeen = this.seenAt;   // Zielpunkt gleitet, statt zu springen
    this.aimAt.x += (x.x - t.pos.x - this.aimAt.x) * k; this.aimAt.y += (x.y - t.pos.y - this.aimAt.y) * k; this.aimAt.z += (x.z - t.pos.z - this.aimAt.z) * k;
  }
  /** Darf er jetzt schießen? Alle Bedingungen müssen gelten. */
  mayFire(t, d) {
    const s = this.s;
    if (!this.targetVisible || this.expo < (this.burst > 0 ? FIRE_MIN * 0.6 : FIRE_MIN)) return false;       // sieht genug von ihm
    if (G.time < this.reactAt) return false;                                                               // hat schon reagiert
    if (d > (ENGAGE[s.weapon.def.model] || 80) || (d > this.engageR && t !== s.lastThreat)) return false;  // nah genug für diese Waffe
    if (s.drawT > 0 || s.sprinting || s.down) return false;                                                // Waffe bereit
    if (d > 14 && Math.hypot(s.vel.x, s.vel.z) > 1.8) return false;                                        // auf Entfernung nur im Stehen
    if (this.cover && !this.peeking && s.stance !== 'stand') return false;                                 // nicht durch die eigene Deckung
    if (G.time > this.lineT) { this.lineT = G.time + 0.12; this.lineOk = this.lineFree(d); }               // freie Schussbahn
    return this.lineOk;
  }
  /** Schussbahn: kein Hindernis davor, kein Kamerad in der Linie */
  lineFree(d) {
    const s = this.s, e = s.eyePos(_eye), a = s.aimDir(_t), m = s.muzzlePos(), n = Math.min(d * 0.85, d - 1);
    const hard = (p, l) => { const h = G.world.raycast(p.x, p.y, p.z, a.x, a.y, a.z, l, 'bullet'); return h && h.mat !== MAT.glass; };   // durch Glas wird geschossen
    if (n > 0.5 && hard(e, n)) return false;
    if (m && n > 2 && hard(m, Math.min(n, 6))) return false;   // Mündung steckt hinter der Kante
    for (const o of G.soldiers) {
      if (o === s || !o.alive || o.team !== s.team) continue;
      const x = o.pos.x - e.x, y = o.pos.y + o.height() * 0.6 - e.y, z = o.pos.z - e.z, k = x * a.x + y * a.y + z * a.z; if (k < 0.5 || k > d) continue;
      if (Math.hypot(x - a.x * k, z - a.z * k) < 0.45 && Math.abs(y - a.y * k) < 0.9) return false;
    }
    return true;
  }

  follow() {
    const s = this.s; let wp = this.path[this.pathIdx], dx = wp.x - s.pos.x, dz = wp.z - s.pos.z, d = Math.hypot(dx, dz); const nx = this.path[this.pathIdx + 1];
    if (d < (wp.eng ? 0.32 : nx && nx.eng ? 0.5 : 0.9)) { this.pathIdx++; if (!nx) return [0, 0]; dx = nx.x - s.pos.x; dz = nx.z - s.pos.z; d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d]; }
    dx /= d; dz /= d;
    if (nx && d < 2 && !wp.eng && !nx.eng) { const ex = nx.x - wp.x, ez = nx.z - wp.z, l = Math.hypot(ex, ez) || 1, k = (2 - d) * 0.3, qx = dx + ex / l * k, qz = dz + ez / l * k, q = Math.hypot(qx, qz) || 1; if (G.nav.walkableAt(s.pos.x + qx / q, s.pos.z + qz / q)) { dx = qx / q; dz = qz / q; } }   // Ecken ausrunden
    return [dx, dz];
  }

  /** Zielbewegung wie ein Mensch: Drehgeschwindigkeit baut sich auf und läuft beim Ziel aus (kein Einrasten mit fester Rate) */
  turn(dt, yaw, pitch) {
    const s = this.s, W = this.k.turn;
    const want = clamp(angleDiff(s.yaw, yaw) * 9, -W, W);
    this.av = (this.av || 0) + clamp(want - (this.av || 0), -W * 6 * dt, W * 6 * dt);
    s.yaw += this.av * dt;
    s.pitch += clamp((pitch - s.pitch) * 9, -W * 0.7, W * 0.7) * dt;
  }

  /** Messerstich: ausholen, zustechen; ob er trifft, entscheidet sich erst, wenn die Klinge vorn ist (stabHit) – wer ausweicht, entgeht ihm */
  stab(w) {
    const s = this.s;
    if (w.cool > 0 || G.match.safeUntil > G.time) return;
    w.cool = 60 / w.def.rpm * rand(1, 1.5); s.stabKind = ((s.stabKind ?? 2) + 1 + (Math.random() < 0.3 ? 1 : 0)) % 3; this.stabAt = G.time + angriff(s.stabKind).hit; s.stabT = G.time;   // lastShot bleibt: ein Messer ist lautlos
    G.audio && G.audio.knife && G.audio.knife('swing', s.pos.x, s.pos.y + 1.3, s.pos.z);
  }
  stabHit() {
    const s = this.s, t = this.target, w = s.weapon;
    if (!t || !t.alive || !w || !w.def.melee) return;
    const eye = s.eyePos(_eye), dx = t.pos.x - s.pos.x, dz = t.pos.z - s.pos.z, d = Math.hypot(dx, dz) || 1;
    if (d > 1.85 || (dx * -Math.sin(s.yaw) + dz * -Math.cos(s.yaw)) / d < 0.55 || Math.abs(t.pos.y - s.pos.y) > 1.1) return;   // zu weit oder ausgewichen: ins Leere
    const h = t.height(), prone = t.stance === 'prone', r = Math.random();
    const zone = prone ? 'torso' : r < 0.08 ? 'head' : r < 0.2 ? 'leg' : 'torso';
    const py = t.pos.y + (prone ? 0.25 : zone === 'head' ? h - 0.13 : zone === 'leg' ? h * 0.32 : h * 0.64);
    if (!G.world.lineClear(eye.x, eye.y, eye.z, t.pos.x, py, t.pos.z, 'bullet')) return;
    // wie beim Spieler: von hinten tödlich, Kopf schwer, sonst zwei Stiche
    const behind = (Math.sin(t.yaw) * dx + Math.cos(t.yaw) * dz) / d < -0.3;
    const dmg = behind ? 160 : zone === 'head' ? 130 : zone === 'leg' ? 34 : 56;
    const f = _t.set(t.pos.x - eye.x, py - eye.y, t.pos.z - eye.z).normalize();
    const b = { ammo: AMMO.knife, vel: f.clone().multiplyScalar(5), owner: s, weapon: 'Kampfmesser', frag: false, dmg };
    t.onBulletHit(b, 140, zone, t.pos.x - f.x * 0.12, py - f.y * 0.12, t.pos.z - f.z * 0.12, f.x, f.y, f.z);
    G.audio && G.audio.knife && G.audio.knife('flesh', t.pos.x, py, t.pos.z);
  }

  trigger(w, d) {
    const s = this.s, def = w.def;
    if (G.match.safeUntil > G.time) return;   // Battle Royale: in der Schutzphase schießt niemand
    if (w.mag === 0) { if (w.reserve > 0) w.startReload(); return; }
    if (G.time < this.burstPause) return;
    let fired = false;
    if (def.modes[w.mode] === 'AUTO') {
      if (this.burst <= 0) this.burst = Math.max(2, Math.round((d < 18 ? rand(3, 7) : d < 60 ? rand(3, 6) : rand(2, 4)) * this.k.fire));
      fired = w.fire(s, true);
      if (fired && --this.burst <= 0) this.burstPause = G.time + rand(0.4, 1) * (d / 40 + 0.6) / this.k.fire;
    } else {
      if (G.time < this.nextShot) return;
      if (def.model === 'sniper' && this.aimErr.length() > 0.0025) return;
      fired = w.fire(s, true);
      if (fired) this.nextShot = G.time + (def.model === 'sniper' ? rand(0.3, 0.8) : rand(0.3, 0.7) * (d / 50 + 0.6) / this.k.fire);
    }
    if (fired) {
      if (s.weapon.lastShot === G.time) this.report = { who: this.target, since: G.time - this.seenAt, v: this.expo, d, because: this.because };   // für die Killcam: warum er geschossen hat
      // Bots kämpfen ebenfalls mit dem Rückstoß
      const k = def.kick * 0.27 * Math.PI / 180 * (s.stance === 'prone' ? 0.5 : s.stance === 'crouch' ? 0.8 : 1);
      this.aimErr.y += k * rand(0.5, 1); this.aimErr.x += gauss() * k * 0.4;
    }
  }
}
