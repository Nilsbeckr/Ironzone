import { G } from '../core/context.js';
import { rand } from '../core/utils.js';
import { Zombie, ZombieBrain } from '../actors/zombie.js';
import { Monster } from '../actors/monster.js';
import { Campfire, campSpot } from './campfire.js';

// Monster-Modus: Wellen aus Zombies (Schlurfer, schnelle Geher, Renner, Kriecher) und ab der zweiten Welle vereinzelt große Monster.
// Gegner erscheinen außer Sicht in 25–55 m Entfernung (im Dunkeln), zu weit abgeschlagene werden wieder nach vorn geholt.
// Zwischen den Wellen: kurze Pause, Munition und Gesundheit werden aufgefüllt. Leben: nach dem letzten ist das Spiel vorbei.

const CAP_OBJ = 30;   // höchstens so viele Zombie-Objekte (werden wiederverwendet)
const DIFF = { leicht: 0.75, normal: 1, schwer: 1.3, elite: 1.6 };
export class Horde {
  constructor(match, o) {
    this.match = match;
    this.lives = o.lives > 0 ? o.lives : Infinity; this.waves = o.waves > 0 ? o.waves : Infinity;
    this.k = DIFF[o.difficulty] ?? 1; this.big = o.big === 'viel' ? 1.6 : o.big === 'wenig' ? 0.5 : 1;
    this.wave = 0; this.state = 'pre'; this.t = 7; this.toSpawn = 0; this.monToSpawn = 0; this.spawnT = 0; this.waveT = 0;
    this.zombies = []; this.monsters = []; this.zKills = 0; this.mKills = 0; this.heads = 0;
    this.horror = G.map && G.map.id === 'horror';
    // Lager in der Kartenmitte: das Feuer muss die ganze Nacht brennen
    const c = campSpot(G.map, match); this.camp = new Campfire(G.scene, c.x, c.z); this.fireOut = false; this.warnT = 0;
  }
  /** Einsatzort des Spielers: am Feuer, Blick nach außen */
  spawnPoint() {
    const C = this.camp.pos;
    for (let k = 0; k < 24; k++) { const a = Math.random() * Math.PI * 2, r = rand(2.4, 3.6), x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r; if (this.match.onLand(x, z) && G.nav.lineWalkable(C.x, C.z, x, z)) return { x, z, yaw: Math.atan2(-(x - C.x), -(z - C.z)) + Math.PI }; }
    return { x: C.x + 2.5, z: C.z, yaw: -Math.PI / 2 };
  }
  get zAlive() { let n = 0; for (const z of this.zombies) if (z.alive) n++; return n; }
  get mAlive() { let n = 0; for (const m of this.monsters) if (m.alive) n++; return n; }
  /** noch zu besiegende Gegner dieser Welle */
  get left() { return this.toSpawn + this.monToSpawn + this.zAlive + this.mAlive; }

  update(dt) {
    const P = G.player; if (!P || !P.spawned) return;
    for (const m of this.monsters) if (!m.alive) m.deadUpdate(dt);
    // Feuer: wie viele Zombies treten es gerade aus?
    const C = this.camp; let threat = 0;
    for (const z of this.zombies) if (z.alive && (z.pos.x - C.pos.x) ** 2 + (z.pos.z - C.pos.z) ** 2 < 2.6 * 2.6) threat++;
    C.update(dt, threat);
    if (C.out && !this.fireOut) { this.fireOut = true; if (G.hud) G.hud.center('<b style="font-size:40px;letter-spacing:5px;color:#ff5a48">DAS FEUER IST AUS</b>', 3); this.endT = 3; }
    if (this.fireOut) { if ((this.endT -= dt) <= 0 && !this.ended) { this.ended = true; this.match.end(1); } return; }
    if ((this.warnT -= dt) <= 0 && threat > 0 && G.hud && G.time - C.hitT < 1) { this.warnT = 7; G.hud.notify(C.hp < 35 ? 'Das Feuer geht aus!' : 'Zombies am Feuer!', 'bad'); }
    if (this.noLives) { if (P.deadT > 3.2) this.match.end(1); return; }
    if (this.state === 'pre' || this.state === 'break') {
      this.t -= dt;
      if (this.t <= 0) this.startWave();
      return;
    }
    // Welle läuft
    this.waveT += dt;
    const cap = Math.round((this.horror ? 16 : 14) + Math.min(10, this.wave) * 0.8);
    if (this.toSpawn > 0 && (this.spawnT -= dt) <= 0 && this.zAlive < cap && P.s.alive) { this.spawnT = rand(0.35, 1.1) / Math.min(2, 0.8 + this.wave * 0.1); this.spawnZombie(); }
    if (this.monToSpawn > 0 && this.waveT > this.monAt && this.mAlive < 2 && P.s.alive) { this.monToSpawn--; this.monAt = this.waveT + rand(25, 45); this.spawnMonster(); }
    // abgehängte Zombies wieder nach vorn holen (sonst zieht sich eine Welle endlos)
    if ((this.relT = (this.relT || 0) - dt) <= 0) {
      this.relT = 2;
      for (const z of this.zombies) {
        if (!z.alive || z.down) continue;
        const d = Math.hypot(z.pos.x - P.s.pos.x, z.pos.z - P.s.pos.z);
        if (d > 75 && z.brain.state !== 'chase' && z.brain.goal !== 'fire') { const q = this.spot(28, 50); if (q) { z.pos.set(q.x, G.world.groundHeight(q.x, q.z, G.world.heightAt(q.x, q.z) + 1), q.z); z.vel.set(0, 0, 0); z.brain.path = null; } }
      }
    }
    if (this.left === 0) this.endWave();
  }
  startWave() {
    this.wave++; this.state = 'wave'; this.waveT = 0;
    const w = this.wave;
    this.toSpawn = Math.round((5 + w * 4 + (this.horror ? 3 : 0)) * this.k);
    const every = this.big >= 1.5 ? 1 : this.big <= 0.6 ? 3 : 2;
    this.monToSpawn = w >= 2 && (w - 2) % every === 0 ? Math.max(1, Math.round((1 + Math.floor((w - 2) / 5)) * Math.min(1.5, this.big))) : 0;
    this.monAt = rand(10, 22);
    if (G.hud) G.hud.center(`<b style="font-size:42px;letter-spacing:6px;color:#ff5a48">WELLE ${w}</b><br><span>${this.toSpawn} Zombies${this.monToSpawn ? ` · ${this.monToSpawn > 1 ? this.monToSpawn + ' Monster' : 'ein Monster'}` : ''}</span>`, 3.5);
    if (G.audio) G.audio.monster('growl', G.player.s.pos.x + 40, 1, G.player.s.pos.z);
  }
  endWave() {
    if (this.wave >= this.waves) { this.match.end(0); return; }
    this.state = 'break'; this.t = 14; this.camp.hp = 100;
    const s = G.player.s;
    for (const wpn of s.weapons) if (wpn && !wpn.def.melee) wpn.reserve = wpn.def.reserve;
    s.grenades.frag = Math.max(s.grenades.frag, 2); s.health = Math.max(s.health, 100);
    if (G.hud) G.hud.center(`<b style="font-size:30px;letter-spacing:4px">WELLE ${this.wave} ÜBERSTANDEN</b><br><span>Munition aufgefüllt · Feuer geschürt · nächste Welle in 14 s</span>`, 4);
    if (G.audio) G.audio.ui('capture');
  }

  /** Ort für einen neuen Gegner: begehbar, an Land, in der Entfernung [a, b] vom Spieler und von ihm aus nicht zu sehen (oder sehr weit im Dunkeln) */
  spot(a, b, ctr = null) {
    const P = G.player.s, M = this.match, B = G.map.bounds, eye = P.pos.y + 1.6, O = ctr || P.pos;
    let fallback = null;
    for (let k = 0; k < 40; k++) {
      const ang = Math.random() * Math.PI * 2, r = rand(a, b), x = O.x + Math.cos(ang) * r, z = O.z + Math.sin(ang) * r;
      if (x < B.minX + 3 || x > B.maxX - 3 || z < B.minZ + 3 || z > B.maxZ - 3) continue;
      const c = G.nav.randomNear(x, z, 4); if (!c || !M.onLand(c.x, c.z)) continue;
      const d = Math.hypot(c.x - P.pos.x, c.z - P.pos.z); if (d < Math.min(a, 22) * 0.8 || Math.hypot(c.x - O.x, c.z - O.z) < a * 0.8) continue;
      const y = G.terrain.heightAt(c.x, c.z) + 1.5;
      if (!G.world.lineClear(P.pos.x, eye, P.pos.z, c.x, y, c.z, 'sight')) return c;
      if (!fallback && d > 38) fallback = c;
    }
    return fallback;
  }
  spawnZombie() {
    // ein Teil will zum Feuer (kommt aus der Dunkelheit rings um das Lager), die übrigen jagen den Spieler
    const toFire = Math.random() < Math.min(0.7, 0.42 + this.wave * 0.03);
    const q = toFire ? this.spot(30, 60, this.camp.pos) || this.spot(24, 55) : this.spot(24, 55); if (!q) return;
    let z = this.zombies.find((o) => !o.alive && (!o.deadT || G.time - o.deadT > 0.1));
    if (!z) { if (this.zombies.length >= CAP_OBJ) return; z = new Zombie(); new ZombieBrain(z); this.zombies.push(z); G.soldiers.push(z); }
    const w = this.wave, r = Math.random();
    const pRun = Math.min(0.32, Math.max(0, (w - 2) * 0.06)) * this.k, pCrawl = 0.2, pFast = 0.25 + Math.min(0.15, w * 0.02);
    const kind = r < pRun ? 'run' : r < pRun + pCrawl ? 'crawl' : r < pRun + pCrawl + pFast ? 'fast' : 'walk';
    const hp = { walk: 120, fast: 100, run: 85, crawl: 75 }[kind] * (1 + w * 0.04) * Math.sqrt(this.k);
    const amp = kind === 'crawl' && Math.random() < 0.55 ? 1 + Math.floor(Math.random() * 3) : 0;
    const B = z.brain; B.speed = { walk: rand(0.75, 1.25), fast: rand(1.6, 2.2), run: rand(3.8, 4.6), crawl: rand(0.5, 0.85) }[kind]; B.run = kind === 'run'; B.dmg = this.k; B.sense = this.horror ? 1.1 : 1;
    const P = G.player.s;
    z.spawnAs(q.x, q.z, Math.atan2(-(P.pos.x - q.x), -(P.pos.z - q.z)) + rand(-0.6, 0.6), kind, hp, amp);
    B.reset(); B.goal = toFire ? 'fire' : 'player'; z.deadT = 0; this.toSpawn--;
  }
  spawnMonster() {
    const q = this.spot(42, 70) || this.spot(30, 60); if (!q) { this.monToSpawn++; return; }
    let m = this.monsters.find((o) => !o.alive && !o.dead);
    if (!m) { m = new Monster(); this.monsters.push(m); G.soldiers.push(m); }
    const P = G.player.s;
    m.spawn(q.x, q.z, Math.atan2(-(P.pos.x - q.x), -(P.pos.z - q.z)), Math.round(1300 * (1 + (this.wave - 2) * 0.06) * Math.sqrt(this.k)));
    if (G.hud) G.hud.notify('Etwas Großes kommt durch den Wald …', 'bad');
  }
  onKill(victim, killer, info) {
    if (victim.isPlayer) {
      if (this.lives !== Infinity) this.lives--;
      if (this.lives <= 0) this.noLives = true;
      return;
    }
    victim.deadT = G.time;
    if (killer && killer.isPlayer) {
      if (victim.monster) { this.mKills++; killer.score += 1000; if (G.hud) G.hud.notify('MONSTER ERLEGT  +1000', 'good'); }
      else { this.zKills++; const hs = info.zone === 'head'; if (hs) this.heads++; killer.score += hs ? 150 : 100; if (G.hud) G.hud.notify(hs ? 'KOPFTREFFER  +150' : 'ZOMBIE  +100'); }
      if (G.audio) G.audio.ui('kill');
    }
  }
}
