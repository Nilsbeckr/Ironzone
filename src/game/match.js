import * as THREE from 'three';
import { G, TEAM_NAMES, TEAM_CSS } from '../core/context.js';
import { BR_LOOKS } from '../core/camo.js';
import { Soldier } from '../actors/soldier.js';
import { Bot } from '../ai/bot.js';
import { PRIMARIES } from '../combat/weapons.js';
import { makePointFlag } from '../world/maps/common.js';
import { rand } from '../core/utils.js';
import { LootCrates, Zone } from './br.js';
import { Learn } from '../ai/learn.js';
import { Horde } from './horde.js';

const NAMES = ['Müller', 'Schmidt', 'Wagner', 'Becker', 'Hoffmann', 'Krüger', 'Weber', 'Fischer', 'Schulz', 'Koch', 'Richter', 'Klein', 'Wolf',
  'Neumann', 'Schwarz', 'Zimmermann', 'Braun', 'Hartmann', 'Lange', 'Werner', 'Krause', 'Lehmann', 'Köhler', 'Maier', 'Huber', 'Kaiser', 'Fuchs',
  'Peters', 'Scholz', 'Möller', 'Vogel', 'Jung', 'Otto', 'Sommer', 'Graf', 'Brandt', 'Haas', 'Schuster', 'Berger', 'Frank', 'Roth', 'Beck', 'Lorenz',
  'Baumann', 'Franke', 'Albrecht', 'Simon', 'Böhm', 'Winter', 'Kraus', 'Martin', 'Krämer', 'Vogt', 'Stein', 'Jäger', 'Ludwig', 'Busch', 'Kühn', 'Pohl', 'Arnold'];
export const BOT_LOADOUT = ['sturmgewehr', 'sturmgewehr', 'ak', 'ak', 'bullpup', 'mp', 'mp', 'mg', 'kampfgewehr', 'dmr', 'sniper', 'schrot', 'amr'];

/** Spielmodi: Eroberung (Punkte + Tickets), Team-Deathmatch, Schießstand */
export class Match {
  constructor(opts) {
    this.mode = opts.mode;            // 'conquest' | 'tdm' | 'ffa' | 'br' | 'range'
    this.opts = opts;
    this.tickets = [0, 0];
    this.over = false; this.winner = -1;
    this.friendlyFire = !!opts.friendlyFire;
    this.trackShots = opts.mode === 'range';
    this.time = 0;
    this.feedCb = null;
    this.respawnDelay = opts.respawnDelay ?? 6;
    this.respawns = [Infinity, Infinity];   // Team-Deathmatch: begrenzte Wiedereinstiege je Team (Eroberung nutzt die Tickets)
  }

  /** Bot-Bewaffnung: eigene Auswahl je Team aus dem Gefechtsmenü, sonst die gemischte Standardausstattung.
   *  Liste fehlt/null = Standard; leere Liste = im Menü nichts angehakt -> keine Waffe dieser Art (ohne Seitenwaffe trägt der Bot ein Messer) */
  botLoadout(team) {
    const w = this.opts.botWeapons, list = w && w[team >= 2 ? 1 : team];
    if (Array.isArray(list) && !list.length) return null;
    const pool = list && list.length ? list : BOT_LOADOUT;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  botSecondary(team) {
    const w = this.opts.botSecondary, l = w && w[team >= 2 ? 1 : team];
    if (Array.isArray(l) && l.length) return l[Math.floor(Math.random() * l.length)];
    if (Array.isArray(l)) return null;
    if (typeof l === 'string' && l !== 'mix') return l;
    return Math.random() < 0.3 ? 'revolver' : 'pistole';   // Standard: meist Pistole, manchmal Revolver
  }

  setup() {
    const M = G.map, o = this.opts;
    if (this.mode === 'conquest') {
      this.tickets = o.ticketsTeam ? [...o.ticketsTeam] : [o.tickets, o.tickets];
      for (const p of M.points) { p.owner = -1; p.progress = 0; p.capTeam = -1; makePointFlag(p); }
      // Startbesitz: jeweils der basisnächste Punkt
      for (let t = 0; t < 2; t++) {
        let best = null, bd = Infinity;
        for (const p of M.points) { const d = Math.hypot(p.x - M.bases[t].x, p.z - M.bases[t].z); if (d < bd && p.owner === -1) { bd = d; best = p; } }
        if (best) { best.owner = t; best.progress = t === 0 ? -1 : 1; }
      }
    } else if (this.mode === 'tdm') {
      this.tickets = [o.killLimit, o.killLimit];
      if (o.respawnsTeam) this.respawns = o.respawnsTeam.map((x) => (x < 0 ? Infinity : x));
    }
    if (this.mode === 'range') return;
    if (this.mode === 'monster') { this.horde = G.horde = new Horde(this, o); return; }   // Monster-Modus: Gegner kommen in Wellen (horde.js)
    if (this.mode === 'br') { this.setupBR(); return; }
    if (this.mode === 'ffa') { this.setupFFA(); return; }
    // Bots erzeugen
    const per = o.teamSize || [o.botsPerTeam, o.botsPerTeam];
    let ni = Math.floor(Math.random() * NAMES.length);
    for (let t = 0; t < 2; t++) {
      const n = per[t] - (t === o.playerTeam ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const s = new Soldier(t, NAMES[ni++ % NAMES.length]);
        s.loadout = this.botLoadout(t);
        s.secondary = this.botSecondary(t);
        s.noPickup = !s.loadout;   // im Menü ohne Hauptwaffe: hebt auch keine auf
        new Bot(s, t === o.playerTeam && o.allyDifficulty ? o.allyDifficulty : o.difficulty);
        G.soldiers.push(s);
        s.respawnAt = G.time + i * 0.25 + Math.random();
      }
    }
  }

  /** Alle gegen alle: jeder Bot ist sein eigenes Team (wie im Battle Royale), volle Ausrüstung, Wiedereinstieg; wer zuerst das Abschusslimit erreicht, gewinnt */
  get solo() { return this.mode === 'br' || this.mode === 'ffa' || this.mode === 'monster'; }
  setupFFA() {
    const o = this.opts, n = Math.max(3, Math.min(23, (o.ffaPlayers ?? 10) - 1));
    this.killLimit = o.ffaKills ?? Math.max(15, Math.min(30, (n + 1) * 2));
    let ni = Math.floor(Math.random() * NAMES.length);
    for (let i = 0; i < n; i++) {
      const s = new Soldier(2 + i, NAMES[ni++ % NAMES.length], false, 2 + Math.floor(Math.random() * BR_LOOKS));
      s.loadout = this.botLoadout(1);
      s.secondary = this.botSecondary(1);
      s.noPickup = !s.loadout;
      new Bot(s, o.difficulty);
      G.soldiers.push(s);
      s.respawnAt = G.time + i * 0.3 + Math.random();
    }
  }

  /** Alle gegen alle: Einsatzort weit weg von allen lebenden Gegnern und außer Sicht von ihnen.
   *  Viele Kandidaten über die ganze Karte, bewertet nach dem Abstand zum nächsten Gegner; die besten werden auf Sichtlinien geprüft. */
  ffaSpot(s) {
    const B = G.map.bounds, foes = G.soldiers.filter((o) => o !== s && o.alive), cand = [];
    for (let k = 0; k < 160; k++) {
      const c = G.nav.randomNear(rand(B.minX, B.maxX) * 0.9, rand(B.minZ, B.maxZ) * 0.9, 10);
      if (!this.onLand(c.x, c.z)) continue;
      let d = Infinity; for (const o of foes) d = Math.min(d, Math.hypot(o.pos.x - c.x, o.pos.z - c.z));
      cand.push({ c, d });
    }
    if (!cand.length) return this.landNear(0, 0);
    cand.sort((a, b) => b.d - a.d);
    // Sichtprüfung für alle brauchbaren Kandidaten: wer dich sehen könnte, zählt umso mehr, je näher er ist
    let best = cand[0], bs = -Infinity, bSeen = 0;
    for (const q of cand) {
      if (q.d < Math.min(18, cand[0].d * 0.6)) break;
      const y = G.terrain.heightAt(q.c.x, q.c.z) + 1.6; let pen = 0, seen = 0;
      for (const o of foes) {
        const d = Math.hypot(o.pos.x - q.c.x, o.pos.z - q.c.z);
        if (d < 170 && G.world.lineClear(q.c.x, y, q.c.z, o.pos.x, o.pos.y + 1.6, o.pos.z, 'sight')) { seen++; pen += 150 * (1.2 - d / 170); }
      }
      const sc = Math.min(q.d, 90) - pen;   // ab 90 m zählt nur noch, dass dich niemand sieht
      if (sc > bs) { bs = sc; best = q; bSeen = seen; }
      if (!seen && q.d >= 60) break;   // weit weg und von niemandem zu sehen: genügt
    }
    this.lastSpot = { d: best.d, seen: bSeen };
    return best.c;
  }

  /** Battle Royale: jeder gegen jeden, Start nur mit Pistole (ein Magazin), Waffen in Kisten, schrumpfende Zone */
  setupBR() {
    const o = this.opts, M = G.map, big = G.terrain.size > 500;
    const n = big ? Math.max(9, Math.min(99, (o.brPlayers ?? 40) - 1)) : Math.max(6, o.botsPerTeam * 2 - 1);
    const gap = big ? Math.max(28, Math.min(95, Math.sqrt(330000 / n) * 0.82)) : 22;   // Startabstand: so weit, wie die Spielerzahl auf der Insel erlaubt
    this.brGap = gap;
    let ni = Math.floor(Math.random() * NAMES.length);
    const B = M.bounds, starts = [];
    for (let i = 0; i < n; i++) {
      const s = new Soldier(2 + i, NAMES[ni++ % NAMES.length], false, 2 + Math.floor(Math.random() * BR_LOOKS));
      s.loadout = null; s.secondary = Math.random() < 0.25 ? 'revolver' : 'pistole';
      new Bot(s, o.difficulty);
      G.soldiers.push(s);
      // verteilte Startpunkte (mind. 22 m Abstand)
      let q = null, fallback = null;
      for (let k = 0; k < 60; k++) {
        const c = G.nav.randomNear(rand(B.minX, B.maxX) * 0.92, rand(B.minZ, B.maxZ) * 0.92, 15);
        if (!this.onLand(c.x, c.z)) continue;                      // nie im Wasser, auf Stegen oder in einem Hindernis
        fallback = c;
        if (starts.every((t) => Math.hypot(t.x - c.x, t.z - c.z) > gap * (1 - k / 120))) { q = c; break; }
      }
      q = q || fallback || this.landNear(0, 0);
      starts.push(q); s.brStart = q; s.respawnAt = 0;
    }
    G.crates = new LootCrates(G.scene, Math.round(big ? 70 + n * 3.2 : 28 + n * 2.6));
    G.zone = new Zone(G.scene);
    this.placed = [];
  }

  /** Battle Royale: Gegner, die nahe am gewählten Startpunkt des Spielers aufwachen würden, an andere Stellen der Insel verlegen */
  clearAround(px, pz) {
    const big = G.terrain.size > 500, R = big ? Math.max(70, Math.min(130, this.brGap * 1.45)) : 40, B = G.map.bounds;
    const others = () => G.soldiers.filter((o) => o.brStart && !o.isPlayer).map((o) => o.brStart);
    let moved = 0;
    for (const s of G.soldiers) {
      if (s.isPlayer || !s.brStart || s.alive || Math.hypot(s.brStart.x - px, s.brStart.z - pz) > R) continue;
      let best = null, bs = -1;
      for (let k = 0; k < 50; k++) {
        const c = G.nav.randomNear(rand(B.minX, B.maxX) * 0.92, rand(B.minZ, B.maxZ) * 0.92, 15);
        if (!this.onLand(c.x, c.z) || Math.hypot(c.x - px, c.z - pz) < R * 1.15) continue;
        const dmin = Math.min(...others().map((t) => (t === s.brStart ? Infinity : Math.hypot(t.x - c.x, t.z - c.z))));
        if (dmin > bs) { bs = dmin; best = c; } if (dmin > this.brGap * 0.8) break;
      }
      if (best) { s.brStart = best; moved++; }
    }
    return { R, moved };
  }

  /** Fester, begehbarer Boden über dem Wasserspiegel (kein Steg, kein Boot, kein Hindernis) */
  onLand(x, z) { return G.nav.walkableAt(x, z) && G.terrain.heightAt(x, z) > (G.map.waterLevel ?? -99) + 0.3; }
  landNear(x, z) {
    for (let r = 3; r < 400; r *= 1.6) for (let k = 0; k < 12; k++) { const q = G.nav.randomNear(x, z, r); if (this.onLand(q.x, q.z)) return q; }
    return { x, z };
  }

  /** Startausrüstung im Battle Royale: nur die Pistole mit einem Magazin */
  brKit(s) {
    for (const w of s.weapons) if (w) w.reserve = 0;
    s.grenades = { frag: 0, smoke: 0 }; s.medkits = 0; s.armor = 0;
  }

  /** Einsatzpunkte eines Teams (Basis + eigene Punkte) */
  spawnOptions(team) {
    const M = G.map;
    if (this.mode === 'br' || !M.bases) return [{ type: 'free', x: 0, z: 0, label: 'Start' }];   // Karten ohne Basen (Insel) auch im Testmodus
    if (this.mode === 'ffa' || this.mode === 'monster') return [{ type: 'safe', x: 0, z: 0, label: 'Sicherer Ort' }];
    const out = [{ type: 'base', x: M.bases[team].x, z: M.bases[team].z, label: 'Basis' }];
    if (this.mode === 'conquest') for (const p of M.points) if (p.owner === team && !this.contested(p)) out.push({ type: 'point', x: p.x, z: p.z, label: p.name, p });
    return out;
  }

  spawnSoldier(s, opt) {
    const M = G.map;
    if (this.mode === 'br') {
      const q = opt && opt.type === 'free' ? this.landNear(opt.x, opt.z) : s.brStart || this.landNear(0, 0);
      if (s.isPlayer) { this.clearAround(q.x, q.z); this.safeUntil = G.time + 10; this.graceUntil = this.safeUntil + 2; }   // niemand wacht neben dir auf; 10 s Schutzphase
      s.spawn(q.x, q.z, rand(0, 6.28));
      this.brKit(s);
      if (s.brain) s.brain.reset();
      return;
    }
    if (this.mode === 'monster') {   // erster Einsatz am Startplatz der Karte (falls vorhanden), danach weit weg und außer Sicht der Gegner
      const q = G.horde ? G.horde.spawnPoint() : !s.deaths && M.monsterStart ? M.monsterStart : this.ffaSpot(s);   // immer am Lagerfeuer
      s.spawn(q.x, q.z, q.yaw ?? Math.atan2(q.x, q.z));
      return;
    }
    if (this.mode === 'ffa') {
      const q = this.ffaSpot(s);
      s.spawn(q.x, q.z, Math.atan2(q.x, q.z));
      if (s.brain) s.brain.reset();
      return;
    }
    if (M.spawnFixed && s.isPlayer) { s.spawn(M.spawnFixed.x, M.spawnFixed.z, M.spawnFixed.yaw); return; }
    if (!opt) {
      const opts = this.spawnOptions(s.team);
      // Bots: bevorzugt Punkte nahe der Front, sonst Basis
      opt = opts.length > 1 && Math.random() < 0.65 ? opts[1 + Math.floor(Math.random() * (opts.length - 1))] : opts[0];
    }
    const r = opt.type === 'base' ? 9 : 6;
    const pos = G.nav.randomNear(opt.x, opt.z, r);
    // Blickrichtung zur Kartenmitte
    const yaw = Math.atan2(pos.x, pos.z);
    s.spawn(pos.x, pos.z, yaw);
    if (s.brain) s.brain.reset();
  }

  contested(p) { return p.contest; }

  onKill(victim, killer, info) {
    if (this.mode === 'monster') {   // keine Tickets, kein Lernen der Bots, keine Killcam (die Todeskamera zeigt, wer dich erwischt hat)
      if (killer && killer !== victim && killer.team !== victim.team) killer.kills++;
      victim.respawnAt = victim.isPlayer ? G.time : Infinity;
      if (G.hud && (victim.isPlayer || victim.monster)) G.hud.killfeed(killer, victim, info);
      if (this.horde) this.horde.onKill(victim, killer, info);
      if (victim.isPlayer && G.player) G.player.killer = killer && killer !== victim ? killer : null;
      return;
    }
    if (killer && killer !== victim) {
      if (killer.team !== victim.team) { killer.kills++; killer.score += info.zone === 'head' ? 150 : 100; }
      else killer.score -= 100;
    }
    if (this.mode === 'conquest' || this.mode === 'tdm') {
      if (this.mode === 'conquest') this.tickets[victim.team] = Math.max(0, this.tickets[victim.team] - 1);
      else if (killer && killer.team !== victim.team) this.tickets[killer.team] = Math.max(0, this.tickets[killer.team] - 1);
    }
    victim.respawnAt = this.mode === 'br' ? Infinity : victim.isPlayer ? G.time : G.time + this.respawnDelay;   // Spieler: keine Wartezeit beim Einsetzen, Bots warten weiter
    if (this.mode === 'br') { victim.place = G.soldiers.filter((o) => o.alive).length + 1; this.placed.push(victim); }
    if (G.hud) G.hud.killfeed(killer, victim, info);
    // begrenztes Lernen der Bots (siehe ai/learn.js)
    if (killer && killer.isPlayer && victim.brain && killer.team !== victim.team) Learn.playerHit(killer.pos, true);
    if (victim.isPlayer && killer && killer.brain) Learn.botKilledPlayer();
    if (victim.isPlayer && G.player) { G.player.killer = killer && killer !== victim ? killer : null; if (G.player.killer && !this.over) G.player.startKillcam(killer, info); }
    if (killer && killer.isPlayer && killer !== victim && killer.team !== victim.team) {
      G.hud && G.hud.notify(`${info.zone === 'head' ? 'KOPFSCHUSS' : 'AUSGESCHALTET'}  +${info.zone === 'head' ? 150 : 100}`);
      G.audio && G.audio.ui('kill');
    }
  }

  /** Ziel für einen Bot bestimmen */
  assignGoal(bot) {
    const s = bot.s, M = G.map;
    if (this.mode === 'br') {
      const Z = G.zone, nx = Z.to.cx, nz = Z.to.cz, nr = Z.to.r, big = G.terrain.size > 500;
      const dNext = Math.hypot(s.pos.x - nx, s.pos.z - nz), armed = !!s.weapons[0];
      // 1) außerhalb der aktuellen Zone, oder der Weg in den nächsten Kreis wird zeitlich knapp -> hinein
      const outNext = dNext > nr * 0.9, outNow = !Z.inside(s.pos.x, s.pos.z, 8), need = (dNext - nr * 0.9) / 4.2 + 20;
      if (outNow || (outNext && (Z.state === 'shrink' || Z.t < need))) { const q = G.nav.randomNear(nx, nz, Math.max(4, nr * 0.6)); return { x: q.x, z: q.z, r: 4, ttl: Math.max(25, need + 10), run: true }; }
      // 2) plündern: ohne Primärwaffe die nächste Kiste, mit Waffe gelegentlich eine nahe Kiste (Munition, Weste, Verband)
      // Kisten "reservieren": verschiedene Bots laufen verschiedene Kisten an (sonst treffen sich alle an derselben)
      const c = G.crates && G.crates.nearestClosed(s.pos.x, s.pos.z, armed ? 70 : 220, (k) => Z.inside(k.x, k.z, 5) && (!k.claim || k.claim === s || !k.claim.alive || G.time > k.claimT));
      if (c && (!armed || Math.random() < 0.5)) { c.c.claim = s; c.c.claimT = G.time + c.d / 3 + 20; return { x: c.c.x, z: c.c.z, r: 1.2, ttl: c.d / 4 + 15 }; }
      // 3) wahrgenommene Gegner: wer auf ihn geschossen hat; Schüsse in Hörweite locken nur bewaffnete, angriffslustige Bots an
      let tgt = armed && s.lastThreat && s.lastThreat.alive && G.time - s.lastThreatTime < 15 ? s.lastThreat : null, bd = 70;
      if (!tgt && armed && s.id % 10 >= 6) for (const o of G.soldiers) if (o !== s && o.alive && o.weapon && G.time - o.weapon.lastShot < 3) { const d = o.pos.distanceTo(s.pos); if (d < bd) { bd = d; tgt = o; } }
      if (tgt) { const q = G.nav.randomNear(tgt.pos.x, tgt.pos.z, 18); return { x: q.x, z: q.z, r: 4 }; }
      // 4) weiterziehen: zu einem Ort im nächsten Kreis (nahe bevorzugt) oder zu einem beliebigen Punkt darin – nicht alle zur Mitte
      const places = (M.points || []).filter((p) => Math.hypot(p.x - nx, p.z - nz) < nr * 0.9 && Math.hypot(p.x - s.pos.x, p.z - s.pos.z) > p.r + 10);
      if (big && places.length && Math.random() < 0.65) {
        let tot = 0; const w = places.map((p) => { const v = 1 / (Math.hypot(p.x - s.pos.x, p.z - s.pos.z) + 60); tot += v; return v; });
        let r = Math.random() * tot, pick = places[0];
        for (let i = 0; i < places.length; i++) if ((r -= w[i]) < 0) { pick = places[i]; break; }
        const q = G.nav.randomNear(pick.x, pick.z, pick.r);
        return { x: q.x, z: q.z, r: 5, hold: true, ttl: Math.hypot(q.x - s.pos.x, q.z - s.pos.z) / 4 + rand(25, 70) };
      }
      const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * nr * (big ? 0.85 : 0.4), q = G.nav.randomNear(nx + Math.cos(a) * d, nz + Math.sin(a) * d, 12);
      return { x: q.x, z: q.z, r: 4, hold: true, ttl: Math.hypot(q.x - s.pos.x, q.z - s.pos.z) / 4 + rand(20, 55) };
    }
    if (this.mode === 'conquest') {
      let best = null, bs = -Infinity;
      // wenig Munition -> eigenen Punkt zum Nachschub aufsuchen
      const w0 = s.weapons[0], lowAmmo = w0 && w0.reserve + w0.mag < w0.def.mag * 1.5;
      for (const p of M.points) {
        const d = Math.hypot(p.x - s.pos.x, p.z - s.pos.z);
        let score = -d * 0.02 + Math.random() * 1.2;
        if (lowAmmo && p.owner === s.team) score += 4;
        if (p.owner !== s.team) score += 2.2;
        if (p.owner === -1) score += 0.6;
        if (p.owner === s.team && p.contest) score += 2.6;
        // Überfüllung vermeiden
        let mates = 0; for (const o of G.soldiers) if (o.alive && o.team === s.team && o.brain && o.brain.goal && o.brain.goal.p === p) mates++;
        score -= mates * 0.35;
        if (score > bs) { bs = score; best = p; }
      }
      if (!best) return null;
      const t = G.nav.randomNear(best.x, best.z, best.r * 0.8);
      return { x: t.x, z: t.z, r: 2.5, p: best };
    }
    // TDM und „Alle gegen alle“: Niemand weiß, wo der Gegner steht. Letzte Meldung des Teams – sonst die Karte abschnittsweise absuchen
    const T = this.sweep || (this.sweep = { seen: new Map(), last: new Map(), cells: this._sectors() }), C = T.seen.get(s.team), now = G.time;
    if (C && now - C.t < 20 && Math.random() < 0.6) { const c = G.nav.randomNear(C.x + rand(-12, 12), C.z + rand(-12, 12), 10); return { x: c.x, z: c.z, r: 4 }; }
    if (!T.last.has(s.team)) T.last.set(s.team, new Map()); const V = T.last.get(s.team);
    // lange kein Kontakt: grober Funkspruch (45 m genau), damit die Runde nicht einschläft
    if (now - (C ? C.t : this.startT ?? (this.startT = now)) > 45 && Math.random() < 0.5) {
      const L = G.soldiers.filter((o) => o.alive && o.team !== s.team); if (L.length) { const o = L[Math.floor(Math.random() * L.length)], a = Math.random() * 6.283, q = G.nav.randomNear(o.pos.x + Math.cos(a) * rand(15, 45), o.pos.z + Math.sin(a) * rand(15, 45), 8); return { x: q.x, z: q.z, r: 4 }; }
    }
    let best = null, bs = -Infinity;
    for (const c of T.cells) { const d = Math.hypot(c.x - s.pos.x, c.z - s.pos.z); if (d < 12) continue; const v = Math.min(90, now - (V.get(c) ?? now - 90)) - d * 0.35 + Math.random() * 35; if (v > bs) { bs = v; best = c; } }
    if (!best) { const c = G.nav.randomNear(0, 0, 60); return { x: c.x, z: c.z, r: 4 }; }
    V.set(best, now); const c = G.nav.randomNear(best.x, best.z, 10); return { x: c.x, z: c.z, r: 4 };
  }
  /** Meldung eines Teams: hier wurde gerade ein Gegner gesehen */
  contact(team, x, z) { if (this.mode !== 'tdm' && this.mode !== 'ffa') return; const T = this.sweep || (this.sweep = { seen: new Map(), last: new Map(), cells: this._sectors() }); T.seen.set(team, { x, z, t: G.time }); }
  /** Karte in begehbare Abschnitte von etwa 36 m teilen (für die Suche nach Gegnern) */
  _sectors() {
    const b = G.map.bounds, out = [], S = 36;
    for (let z = b.minZ + S / 2; z < b.maxZ; z += S) for (let x = b.minX + S / 2; x < b.maxX; x += S) { const q = G.nav.randomNear(x, z, 10); if (G.nav.walkableAt(q.x, q.z) && Math.hypot(q.x - x, q.z - z) < S * 0.7) out.push({ x: q.x, z: q.z }); }
    return out;
  }

  update(dt) {
    if (this.over) return;
    this.time += dt;
    const M = G.map;
    if (this.mode === 'range' && G.player) for (const w of G.player.s.weapons) { if (w) w.reserve = w.def.reserve; }
    if (this.mode === 'range' && G.player) { const g = G.player.s.grenades; g.frag = Math.max(g.frag, 2); g.smoke = Math.max(g.smoke, 1); }
    if (this.mode === 'monster') { if (this.horde) this.horde.update(dt); return; }
    if (this.mode === 'br') {
      if (!(G.player && G.player.spawned)) return;   // alles startet, wenn der Spieler aufwacht
      // erste Platzierung der Bots, danach kein Respawn
      for (const s of G.soldiers) if (!s.alive && !s.isPlayer && s.respawnAt === 0) { s.respawnAt = Infinity; this.spawnSoldier(s); }   // alle wachen gleichzeitig auf (Schutzphase siehe spawnSoldier)
      // Ende der Schutzphase: niemand trägt Groll aus ihr mit (es konnte ja niemand verletzt werden)
      if (this.safeUntil && !this.safeOver && G.time >= this.safeUntil) { this.safeOver = true; for (const s of G.soldiers) { s.lastThreat = null; if (s.brain) { s.brain.target = null; s.brain.alert = null; s.brain.aware.clear(); s.brain.targetVisible = false; } } }
      G.zone.update(dt); G.crates.update(dt);
      const alive = G.soldiers.filter((s) => s.alive);
      if (G.player && G.player.spawned && alive.length <= 1) { const w = alive[0]; if (w) w.place = 1; this.end(w ? w.team : -1); }
      return;
    }
    // Respawn der Bots
    for (const s of G.soldiers) {
      if (s.alive || s.isPlayer || G.time < s.respawnAt) continue;
      // der erste Einsatz ist immer frei; Tickets bzw. Wiedereinstiege zählen erst danach ("keine" = jeder hat ein Leben)
      if (this.mode === 'conquest' && s.deaths > 0 && this.tickets[s.team] <= 0) continue;
      if (this.mode === 'tdm' && s.deaths > 0 && !(this.respawns[s.team] > 0)) continue;
      if (this.mode === 'tdm' && s.deaths > 0) this.respawns[s.team]--;
      this.spawnSoldier(s);
    }
    if (this.mode === 'conquest') this.updatePoints(dt);
    // Siegbedingungen
    if (this.mode === 'conquest') {
      for (let t = 0; t < 2; t++) {
        const alive = G.soldiers.some((s) => s.team === t && (s.alive || !s.deaths));   // wer noch nie im Einsatz war, kommt noch
        if (this.tickets[t] <= 0 && !alive) this.end(1 - t);
        const owned = M.points.filter((p) => p.owner === t).length;
        if (owned === M.points.length && !G.soldiers.some((s) => s.team === 1 - t && s.alive)) this.end(t);
      }
    } else if (this.mode === 'ffa') {
      const lead = this.leader();
      if (lead && lead.kills >= this.killLimit) this.end(lead.team);
      else if (this.opts.timeLimit && this.time > this.opts.timeLimit) this.end(lead ? lead.team : -1);
    } else if (this.mode === 'tdm') {
      for (let t = 0; t < 2; t++) if (this.tickets[t] <= 0) this.end(t);
      // begrenzte Wiedereinstiege: ein Team ohne Lebende und ohne Verstärkung hat verloren
      for (let t = 0; t < 2 && !this.over; t++) if (this.respawns[t] <= 0 && !G.soldiers.some((s) => s.team === t && (s.alive || !s.deaths))) this.end(1 - t);
      if (this.opts.timeLimit && this.time > this.opts.timeLimit) this.end(this.tickets[0] < this.tickets[1] ? 0 : this.tickets[1] < this.tickets[0] ? 1 : -1);
    }
  }

  /** Alle gegen alle: Rangliste nach Abschüssen (bei Gleichstand weniger Tode vorn) */
  ranking() { return [...G.soldiers].sort((a, b) => (b.kills - a.kills) || (a.deaths - b.deaths) || (b.score - a.score)); }
  leader() { return this.ranking()[0]; }

  updatePoints(dt) {
    const M = G.map;
    let bleed = [0, 0];
    for (const p of M.points) {
      const n = [0, 0];
      for (const s of G.soldiers) if (s.alive && Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < p.r && Math.abs(s.pos.y - p.flag.y) < 8) n[s.team]++;
      p.contest = n[0] > 0 && n[1] > 0;
      p.counts = n;
      const diff = n[1] - n[0]; // + = Rot
      if (diff !== 0) {
        const rate = Math.min(3, Math.abs(diff)) * 0.06 * dt * Math.sign(diff);
        const before = p.owner;
        p.progress = Math.max(-1, Math.min(1, p.progress + rate));
        if (p.progress <= -1 && p.owner !== 0) this.capture(p, 0);
        else if (p.progress >= 1 && p.owner !== 1) this.capture(p, 1);
        else if (p.owner === 0 && p.progress > 0) this.capture(p, -1, before);
        else if (p.owner === 1 && p.progress < 0) this.capture(p, -1, before);
      }
      if (p.owner >= 0) bleed[1 - p.owner]++;
      // Nachschub: wer sich auf einem Punkt des eigenen Teams aufhält, bekommt nach und nach Munition (und Granaten) zurück
      if (p.owner >= 0) for (const s of G.soldiers) {
        if (!s.alive || s.team !== p.owner || Math.hypot(s.pos.x - p.x, s.pos.z - p.z) > p.r || Math.abs(s.pos.y - p.flag.y) > 8) continue;
        s.resupplyT = G.time;
        s._resAcc = (s._resAcc || 0) + dt;
        if (s._resAcc < 0.5) continue;
        s._resAcc = 0;
        for (const w of s.weapons) if (w && w.reserve < w.def.reserve) w.reserve = Math.min(w.def.reserve, w.reserve + Math.max(1, Math.round(w.def.mag * 0.15)));
        s._nadeAcc = (s._nadeAcc || 0) + 0.5;
        if (s._nadeAcc >= 12) { s._nadeAcc = 0; const maxF = s.isPlayer ? 2 : 1; if (s.grenades.frag < maxF) s.grenades.frag++; else if (s.grenades.smoke < 1) s.grenades.smoke++; }
      }
      // Flaggenhöhe & Farbe
      const f = p.flag;
      const col = p.owner === 0 ? 0x3567c4 : p.owner === 1 ? 0xbf4430 : 0xdddddd;
      f.cloth.material.color.setHex(col); f.ring.material.color.setHex(col);
      f.cloth.position.y = 1.4 + Math.abs(p.progress) * 6;
      f.cloth.rotation.y = Math.sin(G.time * 2 + p.x) * 0.15 + Math.atan2(G.wind.z, -G.wind.x) * 0.0;
    }
    // Ticketverlust durch Punkt-Mehrheit
    const half = M.points.length / 2;
    this._bleedAcc = (this._bleedAcc || 0) + dt;
    if (this._bleedAcc > 3) {
      this._bleedAcc = 0;
      for (let t = 0; t < 2; t++) {
        const owned = M.points.filter((p) => p.owner === t).length;
        if (owned > half) this.tickets[1 - t] = Math.max(0, this.tickets[1 - t] - (owned === M.points.length ? 3 : 1));
      }
    }
  }

  capture(p, team, prev) {
    const was = p.owner;
    p.owner = team;
    const pl = G.player && G.player.s;
    if (!G.hud || !pl) return;
    if (team >= 0) {
      G.hud.notify(`${TEAM_NAMES[team].toUpperCase()} hat ${p.name} (${p.label}) eingenommen`, team === pl.team ? 'good' : 'bad');
      G.audio && G.audio.ui(team === pl.team ? 'capture' : 'lost');
      for (const s of G.soldiers) if (s.alive && s.team === team && Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < p.r) s.score += 50;
    } else if (was >= 0) G.hud.notify(`${p.name} wird neutralisiert`, was === pl.team ? 'bad' : 'good');
  }

  end(winner) {
    if (this.over) return;
    this.over = true; this.winner = winner;
    G.hud && G.hud.endMatch(winner);
  }
}
export { PRIMARIES, TEAM_CSS };
