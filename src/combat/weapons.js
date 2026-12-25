import * as THREE from 'three';
import { flashKind } from './muzzle.js';
import { G } from '../core/context.js';
import { AMMO } from './ballistics.js';
import { gauss } from '../core/utils.js';
import { effDef } from './attachments.js';

/** Waffendaten (realistische Richtwerte). spread = Streukreis der Waffe in mrad (1σ), hip = Zusatzstreuung aus der Hüfte. */
export const WEAPONS = {
  sturmgewehr: {
    name: 'Sturmgewehr', cls: 'Sturmgewehr', ammo: '556', v0: 910, rpm: 780, mag: 30, reserve: 210, modes: ['AUTO', 'EINZEL'],
    reload: 1.1, reloadEmpty: 1.4, spread: 0.6, hip: 14, mass: 3.1, rise: 1.0, adsTime: 0.2, adsFov: 0.66, sight: 'iron', tracer: 5,
    model: 'rifle', sound: 'rifle', moveMul: 0.97, desc: 'Vielseitig, 780 Schuss/min, Schienen rundum',
  },
  mp: {
    name: 'Maschinenpistole', cls: 'MP', ammo: '9mm', v0: 400, rpm: 900, mag: 32, reserve: 224, modes: ['AUTO', 'EINZEL'],
    reload: 1.55, reloadEmpty: 1.6, spread: 1.6, hip: 9, mass: 2.9, rise: 0.75, adsTime: 0.16, adsFov: 0.68, sight: 'iron', tracer: 0,
    model: 'smg', sound: 'smg', moveMul: 1.04, desc: 'Schnell und wendig, schwach auf Distanz',
  },
  mg: {
    name: 'Maschinengewehr', cls: 'MG', ammo: '556', v0: 915, rpm: 750, mag: 100, reserve: 300, modes: ['AUTO'],
    reload: 2.6, reloadEmpty: 2.9, spread: 0.9, hip: 22, mass: 7.5, rise: 0.85, adsTime: 0.36, adsFov: 0.7, sight: 'iron', tracer: 3,
    model: 'lmg', sound: 'rifle', moveMul: 0.86, proneRecoil: 0.6, desc: 'Gurtgespeist, 100 Schuss, schwer',
  },
  minigun: {
    name: 'Sechsläufiges MG 7,62', cls: 'MG', ammo: '762', v0: 840, rpm: 2000, mag: 300, reserve: 600, modes: ['AUTO'], anlauf: 0.55,
    reload: 3.3, reloadEmpty: 3.3, spread: 3.4, hip: 13, mass: 22, rise: 0.85, adsTime: 0.34, adsFov: 0.78, sight: 'none', tracer: 5,
    model: 'minigun', sound: 'heavy', moveMul: 0.7, desc: 'Elektrisch gedrehte Läufe, 2000 Schuss je Minute: braucht eine halbe Sekunde Anlauf, Zielen hält die Läufe in Drehung',
  },
  dmr: {
    name: 'Präzisionsgewehr', cls: 'DMR', ammo: '762', v0: 830, rpm: 420, mag: 20, reserve: 100, modes: ['EINZEL'],
    reload: 1.3, reloadEmpty: 1.55, spread: 0.3, hip: 20, mass: 4.3, rise: 1.25, adsTime: 0.26, adsFov: 0.62, sight: 'iron', tracer: 0,
    model: 'dmr', sound: 'heavy', moveMul: 0.94, desc: 'Halbautomatisch, 7,62×51 mm, präzise',
  },
  sniper: {
    name: 'Scharfschützengewehr', cls: 'Sniper', ammo: '338', v0: 905, rpm: 40, mag: 5, reserve: 30, modes: ['REPETIER'], bolt: 1.15,
    reload: 1.7, reloadEmpty: 1.95, spread: 0.12, hip: 30, mass: 6.0, rise: 1.6, adsTime: 0.3, adsFov: 0.6, sight: 'iron', tracer: 0,
    model: 'sniper', sound: 'sniper', moveMul: 0.91, desc: 'Repetierer .338, durchschlägt Holz & Blech',
  },
  schrot: {
    name: 'Schrotflinte', cls: 'Schrot', ammo: 'slug', v0: 490, rpm: 70, mag: 7, reserve: 35, modes: ['PUMP'], pump: 0.75,
    shellReload: 0.26, reload: 0.3, reloadEmpty: 0.3, spread: 1.1, hip: 8, mass: 3.6, rise: 2.7, adsTime: 0.2, adsFov: 0.74, sight: 'iron', tracer: 0,
    model: 'shotgun', sound: 'shotgun', moveMul: 1.0, desc: 'Flintenlaufgeschosse: 28 g Blei je Schuss, ein Treffer in den Rumpf genügt',
  },
  autoflinte: {
    name: 'Automatikflinte', cls: 'Schrot', ammo: 'buck', v0: 400, rpm: 300, mag: 20, reserve: 60, modes: ['AUTO', 'EINZEL'], pellets: 9, pelletSpread: 13,
    reload: 1.5, reloadEmpty: 1.8, spread: 1.2, hip: 9, mass: 5.7, rise: 1.0, adsTime: 0.27, adsFov: 0.76, sight: 'iron', tracer: 0,
    model: 'battle', mesh: 'autoflinte', klang: 'shotgun', sound: 'shotgun', moveMul: 0.92, desc: '20 Schuss Posten aus der Trommel, vollautomatisch, erstaunlich ruhig – auf kurze Entfernung verheerend',
  },
  pistole: {
    name: 'Pistole', cls: 'Pistole', ammo: '9mm', v0: 360, rpm: 450, mag: 15, reserve: 75, modes: ['EINZEL'],
    reload: 0.8, reloadEmpty: 0.95, spread: 1.8, hip: 7, mass: 0.9, rise: 1.4, adsTime: 0.14, adsFov: 0.76, sight: 'iron', tracer: 0,
    model: 'pistol', sound: 'pistol', moveMul: 1.05, desc: 'Sekundärwaffe',
  },
  revolver: {
    name: 'Revolver', cls: 'Revolver', ammo: '357', v0: 410, rpm: 160, mag: 6, reserve: 36, modes: ['EINZEL'], revolver: true,
    reload: 1.55, reloadEmpty: 1.55, spread: 1.1, hip: 7, mass: 1.2, rise: 1.5, adsTime: 0.16, adsFov: 0.76, sight: 'iron', tracer: 0,
    model: 'revolver', sound: 'heavy', moveMul: 1.04, desc: '6 Schuss .357 Magnum, hohe Wucht',
  },
  ak: {
    name: 'Sturmgewehr 39', cls: 'Sturmgewehr', ammo: '762x39', v0: 715, rpm: 620, mag: 30, reserve: 180, modes: ['AUTO', 'EINZEL'],
    reload: 1.25, reloadEmpty: 1.55, spread: 0.9, hip: 15, mass: 3.9, rise: 1.15, adsTime: 0.24, adsFov: 0.66, sight: 'iron', tracer: 5,
    model: 'ak', sound: 'heavy', moveMul: 0.95, desc: '7,62×39 mm, Holzschaft, viel Wucht',
  },
  bullpup: {
    name: 'Bullpup-Gewehr', cls: 'Sturmgewehr', ammo: '556', v0: 940, rpm: 860, mag: 30, reserve: 210, modes: ['AUTO', 'EINZEL'],
    reload: 1.3, reloadEmpty: 1.55, spread: 0.5, hip: 12, mass: 3.3, rise: 0.9, adsTime: 0.2, adsFov: 0.66, sight: 'iron', tracer: 5,
    model: 'bullpup', sound: 'rifle', moveMul: 0.99, desc: 'Kompakt, langer Lauf, Schiene obenauf',
  },
  kampfgewehr: {
    name: 'Kampfgewehr', cls: 'Kampfgewehr', ammo: '762', v0: 800, rpm: 600, mag: 20, reserve: 120, modes: ['EINZEL', 'AUTO'],
    reload: 1.75, reloadEmpty: 1.8, spread: 0.45, hip: 18, mass: 4.5, rise: 1.3, adsTime: 0.28, adsFov: 0.62, sight: 'iron', tracer: 0,
    model: 'battle', sound: 'heavy', moveMul: 0.93, desc: '7,62×51 mm, durchschlagstark, harter Rückstoß',
  },
  amr: {
    name: 'Anti-Material-Gewehr', cls: 'Sniper', ammo: '127', v0: 860, rpm: 75, mag: 10, reserve: 30, modes: ['EINZEL'],
    reload: 2.1, reloadEmpty: 2.4, spread: 0.22, hip: 40, mass: 12.9, rise: 1.0, adsTime: 0.45, adsFov: 0.6, sight: 'iron', tracer: 0,
    model: 'amr', sound: 'sniper', moveMul: 0.79, proneRecoil: 0.6, desc: '12,7×99 mm, durchschlägt Mauern',
  },
  modulgewehr: {
    name: 'Modulgewehr 7,62', cls: 'Kampfgewehr', ammo: '762', v0: 790, rpm: 600, mag: 20, reserve: 120, modes: ['AUTO', 'EINZEL'],
    reload: 1.6, reloadEmpty: 1.85, spread: 0.42, hip: 17, mass: 3.9, rise: 1.25, adsTime: 0.26, adsFov: 0.62, sight: 'iron', tracer: 0,
    model: 'battle', mesh: 'modular', sound: 'heavy', moveMul: 0.94, desc: '7,62×51 mm, Schienen rundum, Klappschaft',
  },
  polymergewehr: {
    name: 'Leichtgewehr', cls: 'Sturmgewehr', ammo: '556', v0: 850, rpm: 750, mag: 30, reserve: 210, modes: ['AUTO', 'EINZEL'],
    reload: 1.1, reloadEmpty: 1.45, spread: 0.65, hip: 13, mass: 2.9, rise: 0.92, adsTime: 0.18, adsFov: 0.66, sight: 'iron', tracer: 5,
    model: 'rifle', mesh: 'polymer', sound: 'rifle', moveMul: 0.99, desc: 'Kunststoffgehäuse, Klappschaft, Schienengriff, durchsichtiges Magazin',
  },
  leisegewehr: {
    name: 'Schalldämpfergewehr', cls: 'Sturmgewehr', ammo: '9x39', v0: 295, rpm: 900, mag: 20, reserve: 160, modes: ['AUTO', 'EINZEL'], suppressed: true,
    reload: 1.35, reloadEmpty: 1.6, spread: 0.9, hip: 15, mass: 2.96, rise: 0.62, adsTime: 0.21, adsFov: 0.78, sight: 'iron', tracer: 0,
    model: 'ak', mesh: 'leise', sound: 'suppressed', moveMul: 1.0, desc: 'Schweres Unterschallgeschoss, fest eingebauter Schalldämpfer: kein Mündungsfeuer, kaum zu orten',
  },
  pdw: {
    name: 'Kompakt-MP 5,7', cls: 'MP', ammo: '57', v0: 715, rpm: 900, mag: 50, reserve: 200, modes: ['AUTO', 'EINZEL'],
    reload: 1.35, reloadEmpty: 1.65, spread: 1.2, hip: 8, mass: 2.8, rise: 0.8, adsTime: 0.15, adsFov: 0.68, sight: 'iron', tracer: 0,
    model: 'smg', mesh: 'pdw', auswurf: 'unten', sound: 'smg', moveMul: 1.05, desc: '50 Schuss im Obenmagazin, sehr handlich, durchschlägt Westen',
  },
  schwerepistole: {
    name: 'Schwere Pistole .50', cls: 'Pistole', ammo: '50ae', v0: 450, rpm: 170, mag: 7, reserve: 35, modes: ['EINZEL'],
    reload: 0.95, reloadEmpty: 1.1, spread: 1.3, hip: 8, mass: 2.0, rise: 2.0, adsTime: 0.18, adsFov: 0.76, sight: 'iron', tracer: 0,
    model: 'pistol', mesh: 'heavypistol', sound: 'heavy', moveMul: 1.03, desc: '7 Schuss .50, enorme Wucht, harter Rückstoß',
  },
  reihenpistole: {
    name: 'Reihenfeuerpistole', cls: 'Pistole', ammo: '9mm', v0: 375, rpm: 1100, mag: 33, reserve: 99, modes: ['AUTO', 'EINZEL'],
    reload: 0.95, reloadEmpty: 1.1, spread: 2.1, hip: 8, mass: 1.0, rise: 1.1, adsTime: 0.14, adsFov: 0.76, sight: 'iron', tracer: 0,
    model: 'pistol', mesh: 'autopistol', sound: 'pistol', moveMul: 1.05, desc: 'Dauerfeuer 1100 Schuss/min, 33er-Magazin',
  },
};
Object.assign(WEAPONS, {
  raketenwerfer: {
    name: 'Raketenwerfer 40', cls: 'Werfer', ammo: 'pg85', v0: 117, rpm: 40, mag: 1, reserve: 4, modes: ['EINZEL'], launcher: 'rpg',
    reload: 3.6, reloadEmpty: 3.6, spread: 1.4, hip: 26, mass: 6.3, rise: 0.6, adsTime: 0.42, adsFov: 0.62, sight: 'iron', tracer: 0,
    model: 'rpg', sound: 'launcher', moveMul: 0.88, kickOverride: 5, desc: '40-mm-Rohr, nachladbar: Überkaliber-Rakete 85 mm, das Marschtriebwerk zündet nach 11 m',
  },
  einwegwerfer: {
    name: 'Einwegwerfer 84', cls: 'Werfer', ammo: 'he84', v0: 255, rpm: 40, mag: 1, reserve: 1, modes: ['EINZEL'], launcher: 'law', disposable: true,
    reload: 2.8, reloadEmpty: 2.8, spread: 1.0, hip: 26, mass: 6.7, rise: 0.5, adsTime: 0.4, adsFov: 0.62, sight: 'iron', tracer: 0,
    model: 'law', sound: 'launcher', moveMul: 0.9, kickOverride: 4, desc: 'Rückstoßfreies 84-mm-Einwegrohr, flache Flugbahn: zwei Rohre am Mann, leere werden weggeworfen',
  },
  vierfachwerfer: {
    name: 'Vierfachwerfer 66', cls: 'Werfer', ammo: 'he66', v0: 135, rpm: 130, mag: 4, reserve: 8, modes: ['EINZEL', 'AUTO'], launcher: 'quad',
    reload: 3.4, reloadEmpty: 3.4, spread: 2.4, hip: 26, mass: 10.2, rise: 0.5, adsTime: 0.46, adsFov: 0.62, sight: 'iron', tracer: 0,
    model: 'quad', sound: 'launcher', moveMul: 0.82, kickOverride: 3.4, desc: 'Vier 66-mm-Raketen in einem Kasten: einzeln oder als Salve, nachgeladen wird das ganze Rohrpaket',
  },
  messer: {
    name: 'Kampfmesser', cls: 'Messer', ammo: 'knife', v0: 0, rpm: 100, mag: 1, reserve: 0, modes: ['STICH'], melee: true,
    reload: 0, reloadEmpty: 0, spread: 0, hip: 0, mass: 0.32, rise: 0, adsTime: 0.2, adsFov: 1, sight: 'none', tracer: 0,
    model: 'knife', sound: 'knife', moveMul: 1.08, kickOverride: 0, desc: 'Klinge 175 mm: lautlos, zwei Stiche oder einer von hinten',
  },
});
AMMO.pg85 = AMMO.pg85 || { name: 'Überkaliber-Rakete 85 mm', mass: 2.2, launcher: true };
AMMO.he84 = AMMO.he84 || { name: '84-mm-Hohlladung', mass: 1.8, launcher: true };
AMMO.he66 = AMMO.he66 || { name: '66-mm-Sprengrakete', mass: 1.3, launcher: true };
AMMO.knife = { name: 'Klinge', mass: 0.3, bc: 0.01, pen: 0.2, dia: 14, jl: 40, melee: true };
export const PRIMARIES = ['sturmgewehr', 'ak', 'bullpup', 'mp', 'pdw', 'mg', 'kampfgewehr', 'modulgewehr', 'polymergewehr', 'leisegewehr', 'dmr', 'sniper', 'amr', 'schrot', 'autoflinte'];
export const SECONDARIES = ['pistole', 'reihenpistole', 'schwerepistole', 'revolver'];
export const HEAVIES = ['raketenwerfer', 'einwegwerfer', 'vierfachwerfer', 'minigun'];   // dritter Waffenplatz

// Rückstoßimpuls ≈ Geschossimpuls + Pulvergase (Faustregel: Faktor 1.6), geteilt durch Waffenmasse
for (const [id, w] of Object.entries(WEAPONS)) {
  w.id = id;
  const a = AMMO[w.ammo];
  const imp = a.mass * w.v0 * (w.pellets || 1) * 1.6 + (w.pellets ? 0.012 * w.v0 * 0.4 : 0);
  w.recoilImpulse = imp;
  w.kick = (imp / w.mass) * w.rise; // m/s freie Rückstoßgeschwindigkeit * Hochschlag-Faktor
  if (w.kickOverride != null) { w.kick = w.kickOverride; w.recoilImpulse = w.kick * w.mass; }   // rückstoßfreie Werfer, Messer
}

export class Weapon {
  constructor(id, att = null) {
    this.def = effDef(WEAPONS[id], att);
    this.att = this.def.att || {};
    this.id = id;
    this.mag = this.def.mag;
    this.reserve = this.def.reserve;
    this.mode = 0;
    this.cool = 0;        // Zeit bis zum nächsten Schuss
    this.reloadT = 0;     // >0 = lädt
    this.reloadTotal = 0;
    this.cycleT = 0;      // Repetieren/Pumpen
    this.shots = 0;
    this.bloom = 0;       // Streuzunahme durch Dauerfeuer
    this.lastShot = -9;
    this.dreh = -9; this.spin = 0;   // drehende Läufe: Zeitpunkt der letzten Anforderung, Drehzahl 0…1
  }
  get auto() { return this.def.modes[this.mode] === 'AUTO'; }
  get reloading() { return this.reloadT > 0; }
  get busy() { return this.reloadT > 0 || this.cycleT > 0; }

  switchMode() { this.mode = (this.mode + 1) % this.def.modes.length; }

  /** Aufsatz anbringen (id) oder abnehmen (null); liefert den bisherigen Aufsatz dieses Platzes */
  montiere(slot, id) {
    const alt = this.att[slot] || null, a = { ...this.att }; if (id) a[slot] = id; else delete a[slot];
    this.def = effDef(WEAPONS[this.id], a); this.att = this.def.att || {};
    if (slot === 'mag') { this.reloadT = 0; const m = this.def.mag; if (this.mag > m) { this.reserve += this.mag - m; this.mag = m; } }   // neues Magazin: überzählige Patronen wandern in die Tasche, nachladen füllt es ganz
    return alt;
  }

  startReload() {
    const d = this.def;
    if (this.reloadT > 0 || this.reserve <= 0 || this.mag >= d.mag) return false;
    this.cycleT = 0;
    if (d.shellReload) { this.reloadT = this.reloadTotal = d.shellReload + 0.125; this.shellMode = true; }
    else { this.reloadT = this.reloadTotal = this.mag === 0 ? d.reloadEmpty : d.reload; this.shellMode = false; }
    return true;
  }
  cancelReload() { if (this.def.shellReload && this.reloadT > 0) this.reloadT = 0; }

  update(dt) {
    const d = this.def;
    this.cool = Math.max(this.cool - dt, -0.1);
    this.bloom = Math.max(0, this.bloom - dt * 6);
    if (this.cycleT > 0) this.cycleT -= dt;
    if (d.anlauf) this.spin = Math.min(1, Math.max(0, this.spin + (G.time - this.dreh < 0.09 && this.reloadT <= 0 ? dt / d.anlauf : -dt / 1.4)));
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        if (this.shellMode) {
          this.mag++; this.reserve--;
          if (this.mag < d.mag && this.reserve > 0) { this.reloadT = this.reloadTotal = d.shellReload; return 'shell'; }
          this.reloadT = 0; return 'done';
        }
        const need = d.mag - this.mag, take = Math.min(need, this.reserve);
        this.mag += take; this.reserve -= take; this.reloadT = 0;
        return 'done';
      }
    }
    return null;
  }

  /** Versucht zu feuern. shooter liefert muzzle(), aimDir(), spread(). Gibt true zurück, wenn geschossen wurde. */
  fire(shooter, pressed) {
    const d = this.def;
    if (d.melee) return false;   // Messer: Stich/Schnitt über Player.melee bzw. Bot
    if (this.cool > 0 || this.cycleT > 0 || shooter.helpless) return false;
    if (this.reloadT > 0) {
      if (this.shellMode && this.mag > 0 && pressed) this.reloadT = 0; // Nachladen der Flinte unterbrechen
      else return false;
    }
    if (!this.auto && !pressed) return false;
    if (this.mag <= 0) { if (pressed && G.audio) G.audio.dryFire(shooter); return false; }
    if (d.anlauf) { this.dreh = G.time; if (this.spin < 0.97) return false; }   // Läufe erst auf Drehzahl bringen
    this.mag--; this.shots++;
    this.cool = Math.max(this.cool, -0.05) + 60 / d.rpm;
    if (d.bolt) this.cycleT = d.bolt; if (d.pump) this.cycleT = d.pump;
    this.lastShot = G.time;
    const o = shooter.muzzlePos(), dir = shooter.aimDir();
    const extra = shooter.spreadMrad(this) * 0.001;
    const ammo = AMMO[d.ammo];
    if (d.launcher) {   // Werfer: Rakete bzw. rückstoßfreies Geschoss (rockets.js), Rückstrahl nach hinten
      const sx = gauss() * (extra * 0.5 + d.spread * 0.001), sy = gauss() * (extra * 0.5 + d.spread * 0.001);
      if (G.rockets) G.rockets.fire(shooter, o, deviate(dir, sx, sy).clone(), d);
      if (shooter.hr && !shooter.isPlayer) { shooter._shot = G.time; shooter.kick = (shooter.kick || 0) + 0.9; }
      return true;
    }
    const n = d.pellets || 1;
    // gemeinsame Zielabweichung (Schütze) + individuelle Streuung (Waffe/Posten)
    const ax = gauss() * extra, ay = gauss() * extra;
    for (let i = 0; i < n; i++) {
      const s = (d.pellets ? d.pelletSpread : d.spread) * 0.001;
      const ex = ax + gauss() * s, ey = ay + gauss() * s;
      const v = deviate(dir, ex, ey);
      G.ballistics.spawn(shooter, o.x, o.y, o.z, v.x, v.y, v.z, d.v0 * (1 + gauss() * 0.006), ammo,
        { tracer: d.tracer > 0 && this.shots % d.tracer === 0, weapon: d.name, track: shooter.isPlayer && G.match && G.match.trackShots });
    }
    this.bloom = Math.min(this.bloom + d.kick * 0.7, 9);
    if (d.anlauf && this.shots % 2) { /* bei 33 Schuss je Sekunde genügt jede zweite Feuererscheinung */ }
    else if (!d.suppressed) G.effects.muzzle(o, dir, d.model === 'pistol' ? 0.6 : d.model === 'revolver' ? 0.8 : d.model === 'sniper' ? 1.4 : d.model === 'amr' ? 1.9 : d.model === 'shotgun' || d.pellets ? 1.65 : 1, true, shooter.isPlayer, flashKind(d));
    else G.effects.muzzleGas(o, dir, shooter.isPlayer);
    if (G.audio) { G.audio.shot(d.sound, o.x, o.y, o.z, shooter.isPlayer, d); if (shooter.isPlayer && (d.bolt || d.pump)) G.audio.cycle(d); }
    if (shooter.hr && !shooter.isPlayer) { shooter._shot = G.time; shooter.kick = (shooter.kick || 0) + 0.5 + d.rise * 0.4; shooter.hr.vx += 0.12 + d.kick * 0.1; }   // sichtbarer Rückstoß am Soldaten
    if (!d.bolt && !d.pump && !d.revolver) shooter.ejectCasing && shooter.ejectCasing(d);
    return true;
  }
}

const _t = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _o = new THREE.Vector3();
/** Richtung um kleine Winkel (rad) seitlich/vertikal auslenken */
export function deviate(dir, ex, ey) {
  _u.set(0, 1, 0);
  _r.crossVectors(dir, _u); if (_r.lengthSq() < 1e-6) _r.set(1, 0, 0); _r.normalize();
  _u.crossVectors(_r, dir).normalize();
  _o.copy(dir).addScaledVector(_r, ex).addScaledVector(_u, ey).normalize();
  return _o;
}

// ---------------------------------------------------------------- Waffenmodelle
import { buildGunLOD } from './guns/index.js';
/** Modell für Soldaten (3. Person): detailliert, aber zu wenigen Meshes zusammengefasst; w = Weapon (mit Aufsätzen) oder ID */
export function buildGun(w) { const id = typeof w === 'string' ? w : w.id, att = typeof w === 'string' ? null : w.att; return buildGunLOD(WEAPONS[id].mesh || WEAPONS[id].model, att); }
