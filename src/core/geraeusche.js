// Echte Aufnahmen für alles außer den lauten Schüssen (assets/klang/geraeusche.bin, geschnitten mit tools/klang/geraeusche.py, Quellen in assets/klang/QUELLEN.md):
// Hülsen, Einschläge, Abpraller, Vorbeiflug, Glas, Bruch, Schritte, Waffenmechanik, Kreaturen und Schüsse mit Schalldämpfer.
// Legt sich über die gerechneten Geräusche in audio.js; diese spielen weiter, solange die Aufnahmen laden, fehlen oder „Schussklang: Klassisch“ eingestellt ist.
// Wieder entfernen: diese Datei und die Zeile mit „mitAufnahmen“ in audio.js löschen.
import { Color } from 'three';
import { G } from './context.js';
import { MAT as MATS } from '../world/physics.js';
import { wasserHoehe } from '../world/wasser.js';
import { aufStrasse, boden } from '../world/bodenkarte.js';
import { CAL } from '../combat/casings.js';

class Bank {
  constructor(ctx) {
    this.sr = ctx.sampleRate; this.k = {}; this.da = false;
    fetch(new URL('../../assets/klang/geraeusche.bin', import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(async (d) => {
      const n = new DataView(d).getUint32(0, true), alle = Object.entries(JSON.parse(new TextDecoder().decode(new Uint8Array(d, 4, n))));
      for (let i = 0; i < alle.length; i += 12) await Promise.all(alle.slice(i, i + 12).map(async ([name, [o, l, laut]]) => { const b = await ctx.decodeAudioData(d.slice(4 + n + o, 4 + n + o + l)).catch(() => console.warn('Klang defekt:', name)), art = name.slice(0, name.lastIndexOf('.')); if (!b) return; b.laut = laut; (this.k[art] || (this.k[art] = [])).push(b); }));
      this.da = true;
    }).catch((e) => console.warn('Geräuschaufnahmen nicht geladen:', e.message));
  }
  /** zufällige Aufnahme, nie zweimal dieselbe hintereinander */
  hol(art) { const l = this.k[art]; if (!l) return null; let i = Math.floor(Math.random() * l.length); if (l.length > 1 && i === l._z) i = (i + 1) % l.length; l._z = i; return l[i]; }
}
const zf = (a, b) => a + Math.random() * (b - a), HART = { concrete: 1, brick: 1, adobe: 1, stone: 1, glass: 1 };

/** Worauf tritt bzw. fällt etwas? beton, holz, metall, erde, kies, gras oder wasser */
export function bodenArt(x, y, z) {
  const W = G.world; if (!W || !G.map) return 'beton'; if (wasserHoehe(x, z) > y + 0.04) return 'wasser';
  const h = W.raycast(x, y + 0.4, z, 0, -1, 0, 1, 'solid', null, true), M = h && h.col && h.mat;
  if (M) { for (const n of ['wood', 'metal', 'sheet']) if (M === MATS[n]) return n === 'wood' ? 'holz' : 'metall'; for (const n in HART) if (M === MATS[n]) return 'beton'; return 'erde'; }
  if (G.map.innen || aufStrasse(x, z)) return 'beton'; const D = G.map.id === 'desert' || G.map.wueste, T = G.terrain; if (boden(x, z)[2] > 0.45) return 'kies'; if (D) return 'erde';
  if (T && T.colorFn) { const c = T.colorFn(x, z, T.heightAt(x, z), 0); if (c !== undefined) { FARBE.set(c); if (FARBE.g > FARBE.r * 1.08 && FARBE.g > FARBE.b * 1.2) return 'gras'; } } return 'erde';
}
const FARBE = new Color();

export function mitAufnahmen(A) {
  const P = A.prototype, alt = {};
  /** f(this, …) spielt die Aufnahme und liefert true; sonst kommt das gerechnete Geräusch */
  const neu = (name, f) => { const a = alt[name] = P[name]; P[name] = function (...w) { if (this.ctx && this.bank && G.settings.schuss !== 'alt' && f.call(this, ...w)) return; return a.apply(this, w); }; };
  const init = P.init; P.init = function () { init.call(this); if (this.ctx && (!this.bank || this.bank.sr !== this.ctx.sampleRate)) this.bank = new Bank(this.ctx); };
  /** Aufnahme spielen. laut = gewünschter Effektivwert, sp = Ort (_spatial) oder null, o: { r Tempo, t Verzögerung, hall, lp } */
  P._auf = function (art, sp, laut, o = {}) {
    const b = this.bank.hol(art); if (!b) return null; const g = Math.min(4, laut / Math.max(0.02, b.laut)), s = sp && o.lp ? { ...sp, lp: Math.min(sp.lp, o.lp) } : sp || (o.lp ? { g: 1, pan: 0, lp: o.lp, delay: 0 } : null);
    const w = this._route(s, g, o.hall || 0); this._play(b, w, this.ctx.currentTime + (sp ? sp.delay : 0) + (o.t || 0), (o.r || 1) * zf(0.96, 1.04)); return w;
  };
  const ort = (T, x, y, z, weit, kosten = 0.5) => { if (!T.bank.da) return null; const sp = T._spatial(x, y, z, weit); return sp && T._ok(kosten) ? sp : 0; };   // null: noch nicht geladen, 0: zu weit weg oder zu viel los

  // ---------------------------------------------------------------- Geschosse
  const TREFFER = { hard: ['hart', 0.042], wood: ['holz', 0.042], metal: ['metall', 0.042], soft: ['weich', 0.03], glass: ['glas', 0.036], flesh: ['fleisch', 0.018], water: ['wasser', 0.034] };
  neu('impact', function (kind, x, y, z, E = 800) { const sp = ort(this, x, y, z, 90); if (sp === null) return false; if (!sp) return true; const [a, l] = kind === 'metal' && E > 2400 ? ['stahl', 0.06] : TREFFER[kind] || TREFFER.hard; this._auf('treffer.' + a, sp, l * Math.min(1.35, 0.42 + E / 1900), { r: E > 6000 ? 0.82 : E < 350 ? 1.18 : 1 }); return true; });
  /** Abpraller: Den Schlag spielt schon der Einschlag; hier nur das raue Schnurren des taumelnden Geschosses, das in Flugrichtung davonzieht. Längst nicht jeder ist zu hören */
  neu('ricochet', function (x, y, z, kind = 1, b = null) {
    if (!this.bank.da) return false; if (Math.random() > (kind === 0 ? 0.22 : 0.5)) return true; const sp = ort(this, x, y, z, 110); if (!sp) return true;
    const w = this._auf('schnurren', sp, 0.045 * zf(0.7, 1.15), { r: zf(0.86, 1.16), t: 0.006 }), v = b && b.vel, t = this.ctx.currentTime + sp.delay;
    if (w && v && w._weg[3].positionX) { const l = v.length() || 1, p = w._weg[3]; for (const [a, o, q] of [[p.positionX, x, v.x], [p.positionY, y, v.y], [p.positionZ, z, v.z]]) { a.setValueAtTime(o, t); a.linearRampToValueAtTime(o + q / l * 45, t + 0.35); } }
    else if (w && v && w._weg[3].pan) { const l = v.length() || 1, e = this._spatial(x + v.x / l * 45, y + v.y / l * 45, z + v.z / l * 45, 500); if (e) { const p = w._weg[3].pan; p.setValueAtTime(sp.pan, t); p.linearRampToValueAtTime(e.pan, t + 0.35); } } return true;
  });
  /** Geschoss zieht knapp vorbei: Überschall knallt hart wie eine Peitsche, langsamere zischen, taumelnde schnurren. dist = geringster Abstand zum Kopf (m) */
  neu('whiz', function (schnell, dist, pos, b = null) {
    if (!this.bank.da) return false; if (!this._ok(0.4)) return true; const s = this._spatial(pos.x, pos.y, pos.z, 60) || { pan: 0 }, nah = 1 / (1 + dist * 0.42), sp = { g: 1, pan: s.pan * Math.min(1, 0.35 + dist * 0.4), delay: Math.min(0.03, dist / 343), lp: 19000 - Math.min(9000, dist * 1100), ...(dist > 0.7 && s.d > 0.4 ? { x: s.x, y: s.y, z: s.z, d: s.d } : null) }, m = b && b.ammo ? Math.min(1.35, 0.72 + b.ammo.mass * 40) : 1;
    if (b && (b.tumble || b.frag)) this._auf('schnurren', sp, 0.075 * nah, { r: zf(1.05, 1.4) }); else if (schnell) { this._auf('vorbei.knall', sp, 0.17 * nah * m, { r: b && b.ammo && b.ammo.mass > 0.02 ? 0.78 : 1 }); if (dist < 2.5) this._auf('vorbei.zisch', sp, 0.05 * nah, { r: 1.5 }); } else this._auf('vorbei.zisch', sp, 0.06 * nah * m); return true;
  });
  neu('fleshHit', function (x, y, z, eigen) { if (!this.bank.da) return false; if (eigen) { const w = this._out(null); this._tone(w, this.ctx.currentTime, 1600, 900, 0.07, 0.05, 'square'); } this.impact('flesh', x, y, z, 1500); return true; });
  /** Hülse: erster Aufprall mit allen Hüpfern aus der Aufnahme, Tonhöhe nach Hülsengröße, Klang nach Boden */
  neu('casing', function (x, y, z, ammo = '556', n = 1) {
    const sp = ort(this, x, y, z, 14, 0.2); if (sp === null) return false; if (!sp || n > 1) return true; const C = CAL[ammo] || CAL['556'], a = bodenArt(x, y, z); if (a === 'wasser') return true;
    const r = Math.max(0.62, Math.min(1.24, (0.0447 / C.L) ** 0.3)), art = C.hull ? 'schrot' : a === 'metall' ? 'blech' : a === 'holz' ? 'holz' : a === 'beton' ? 'hart' : 'weich'; this._auf('huelse.' + art, sp, (art === 'weich' || art === 'schrot' ? 0.014 : 0.024) * (C.L > 0.09 ? 1.7 : 1), { r: C.hull ? 1 : r }); return true;
  });
  // ---------------------------------------------------------------- Schüsse mit Schalldämpfer
  neu('shot', function (type, x, y, z, eigen, def = null) {
    if (!def || !def.suppressed || G.settings.schuss === 'neu' || !this.bank.da) return false; const sp = eigen ? null : ort(this, x, y, z, 170, 1); if (!eigen && !sp) return true;
    const kurz = def.model === 'pistol' || def.model === 'smg' || def.model === 'revolver', gross = ['battle', 'dmr', 'sniper', 'amr'].includes(def.model), art = kurz ? 'sdp' : def.v0 < 340 ? 'sdu' : gross ? 'sdg' : 'sd', laut = { sdp: 0.025, sdu: 0.021, sd: 0.036, sdg: 0.048 }[art]; if (sp) { sp.g = 1 / (1 + sp.d * 0.07) ** 1.2; sp.lp = Math.max(500, 9000 / (1 + sp.d * 0.05)); }
    this._auf('schuss.' + art, sp, laut, { hall: G.settings.schuss === 'hall' ? 0.25 : 0 }); if (eigen && !def.bolt && !def.pump) this.mech('clack', this.ctx.currentTime + 0.015, 0.14, kurz ? 1.25 : gross ? 0.9 : 1); return true;
  });
  // ---------------------------------------------------------------- Mechanik
  const MECH = { clack: 0.085, click: 0.075, slide: 0.11, thunk: 0.06, shell: 0.1 };
  neu('mech', function (kind, t, gain = 0.3, f = 1, pos = null) {
    if (kind === 'brass') { if (!this.bank.da) return false; this._auf('huelse.hart', pos ? this._spatial(pos.x, pos.y, pos.z, 20) : null, gain * 0.1, { t: t - this.ctx.currentTime, r: f }); return true; } if (!MECH[kind] || !this.bank.da) return false;
    const sp = pos ? this._spatial(pos.x, pos.y, pos.z, 20) : null; if (pos && !sp) return true; this._auf('mech.' + kind, sp, gain * MECH[kind], { t: Math.max(0, t - this.ctx.currentTime), r: Math.max(0.7, Math.min(1.35, f ** 0.6)) }); return true;
  });
  neu('cycle', function (def) { if (!def.pump || !this.bank.da) return false; const d = def.pump; this._auf('pumpe.auf', null, 0.075, { t: Math.max(0, d * 0.42 - 0.09) }); this._auf('pumpe.zu', null, 0.08, { t: Math.max(0, d * 0.72 - 0.15) }); return true; });
  neu('knife', function (kind, x, y, z) { if (!this.bank.da) return false; const sp = x === undefined ? null : ort(this, x, y, z, kind === 'swing' ? 14 : 22, 0.3); if (x !== undefined && !sp) return true; this._auf(kind === 'swing' ? 'messer.zug' : kind === 'flesh' ? 'messer.fleisch' : 'messer.hart', sp, kind === 'swing' ? 0.02 : 0.03); return true; });
  neu('pin', function (x, y, z) { const sp = ort(this, x, y, z, 25, 0.3); if (sp === null) return false; if (sp) this._auf('nade.stift', sp, 0.045); return true; });
  neu('nadeBounce', function (x, y, z, v) { const sp = ort(this, x, y, z, 35, 0.3); if (sp === null) return false; if (!sp) return true; const a = bodenArt(x, y, z), w = a === 'erde' || a === 'gras' || a === 'kies'; this._auf(w ? 'treffer.weich' : 'nade.auf', sp, Math.min(0.045, v * 0.007), { r: w ? 0.8 : 1 }); return true; });
  // ---------------------------------------------------------------- Bruch
  neu('glassTink', function (x, y, z) { const sp = ort(this, x, y, z, 24, 0.25); if (sp === null) return false; if (sp) this._auf('glas.scherbe', sp, zf(0.012, 0.028), { r: zf(0.85, 1.3) }); return true; });
  const BRUCH = { crack: ['glas.riss', 0.045], glass: ['glas.bruch', 0.1], flasche: ['glas.flasche', 0.06], ton: ['ton.bruch', 0.06], brocken: ['bruch.brocken', 0.06], wall: ['bruch.wand', 0.17], wood: ['bruch.holz', 0.07] };
  neu('breakSound', function (kind, x, y, z) { const sp = ort(this, x, y, z, kind === 'wall' ? 160 : 100, 0.3); if (sp === null) return false; if (!sp) return true; const [a, l] = BRUCH[kind] || BRUCH.wood; this._auf(a, sp, l, { hall: 0.08 }); return true; });
  neu('baumBricht', function (x, y, z) { const sp = ort(this, x, y, z, 260); if (sp === null) return false; if (sp) this._auf('baum.bricht', { ...sp, g: Math.min(1.3, sp.g * 1.8) }, 0.13); return true; });
  neu('baumFaellt', function (x, y, z, k = 1) { const sp = ort(this, x, y, z, 320, 0.6); if (sp === null) return false; if (sp) this._auf('baum.faellt', { ...sp, g: Math.min(1.4, sp.g * 2) }, 0.2 * k); return true; });
  /** nach dem Knall prasselt herunter, was die Explosion hochgeworfen hat */
  for (const n of ['explosion', 'grossexplosion']) { const f = P[n]; P[n] = function (x, y, z, k = 1) { f.call(this, x, y, z, k); if (!this.ctx || !this.bank || !this.bank.da || G.settings.schuss === 'alt' || (n === 'explosion' && k > 1.8)) return; const sp = this._spatial(x, y, z, 80); if (!sp) return; const luft = G.world ? y - G.world.groundHeight(x, z, y + 0.3) : 0; if (luft < 2.5) this._auf('truemmer', sp, n === 'explosion' ? 0.05 : 0.08, { t: 0.45, r: n === 'explosion' ? 1 : 0.8 }); if (n === 'grossexplosion') this._auf('blechregen', sp, 0.07, { t: 0.9 }); }; }
  // ---------------------------------------------------------------- Schritte
  const STARK = { beton: 0.034, holz: 0.04, metall: 0.045, erde: 0.03, kies: 0.036, gras: 0.027, wasser: 0.045 };
  neu('step', function (s, k = 1) {
    if (!this.bank.da) return false; const sp = s.isPlayer ? null : ort(this, s.pos.x, s.pos.y, s.pos.z, 28, 0.2); if (!s.isPlayer && !sp) return true;
    const a = bodenArt(s.pos.x, s.pos.y, s.pos.z), lauf = s.sprinting || k > 1.1, L = STARK[a] * k * (s.isPlayer ? 0.5 : 0.62);
    this._auf('schritt.' + a + (lauf && a !== 'wasser' ? '.r' : '.g'), sp, L); if (k >= 1.45) this._auf('schritt.landen', sp, L * 1.1); if (lauf && Math.random() < 0.7) this._auf('ausruestung', sp, 0.007 * k); return true;
  });
  // ---------------------------------------------------------------- Feuer, Gas, Werfer, Schirm
  neu('fire', function (kind, x, y, z, k = 1) {
    if (kind !== 'crackle' || !this.bank.da) return false; const sp = ort(this, x, y, z, 32, 0.25); if (!sp) return true;
    const n = 1 + (Math.random() < 0.35 ? 1 + Math.floor(Math.random() * 3) : 0); for (let i = 0; i < n; i++) this._auf('knistern', sp, zf(0.006, 0.03) * k, { t: i * zf(0.01, 0.05), r: zf(0.7, 1.3) }); if (Math.random() < 0.1) this._auf('harz', sp, 0.05 * k, { r: zf(0.7, 1.1) }); return true;
  });
  neu('gasStrahl', function (x, y, z, k = 1) { const sp = ort(this, x, y, z, 120, 0.4); if (sp === null) return false; if (sp) this._auf('zischen', sp, 0.07 * k, { r: 1.1 }); return true; });
  neu('smokePop', function (x, y, z) { const sp = ort(this, x, y, z, 80, 0.5); if (sp === null) return false; if (sp) { this._auf('nade.auf', sp, 0.08, { r: 0.8 }); this._auf('zischen', sp, 0.07, { r: 0.72 }); } return true; });
  neu('launcher', function (x, y, z, eigen, kind) { if (!this.bank.da) return false; const sp = eigen ? null : this._spatial(x, y, z, 900); if (!eigen && !sp) return true; this._auf('werfer', sp && { ...sp, g: Math.min(1.5, sp.g * 1.8) }, 0.19); if (kind === 'rpg') this._auf('triebwerk', sp, 0.06, { t: 0.06, r: 1.3 }); return true; });
  neu('rocketMotor', function (x, y, z) { const sp = ort(this, x, y, z, 500); if (sp === null) return false; if (sp) this._auf('triebwerk', sp, 0.14); return true; });
  neu('schirmAuf', function () { if (!this.bank.da) return false; this._auf('schirm', null, 0.16); return true; });
  // ---------------------------------------------------------------- Kreaturen
  const ZOMBIE = { groan: ['stoehnen', 0.027, 45], alert: ['alarm', 0.08, 70], chase: ['jagd', 0.045, 70], attack: ['angriff', 0.1, 70] };
  neu('zombie', function (kind, x, y, z, n = 0) {
    const Z = ZOMBIE[kind], sp = ort(this, x, y, z, Z ? Z[2] : 40, kind === 'bite' ? 0.6 : 1); if (sp === null) return false; if (!sp) return true; const r = 0.88 + ((n * 37) % 11) / 44;
    if (Z) this._auf('zombie.' + Z[0], sp, Z[1], { r, hall: 0.12 }); else if (kind === 'snap') this._auf('schnapp', sp, 0.045); else { this._auf('biss', sp, 0.05); this._auf('zombie.jagd', sp, 0.04, { r, t: 0.05 }); } return true;
  });
  const MONSTER = { growl: ['knurren', 0.09, 70], snarl: ['fauchen', 0.12, 140], roar: ['bruellen', 0.2, 320], attack: ['fauchen', 0.17, 140], pain: ['schmerz', 0.15, 140], death: ['tod', 0.17, 320], step: ['schritt', 0.09, 60] };
  neu('monster', function (kind, x, y, z, k = 1) {
    const M = MONSTER[kind], sp = ort(this, x, y, z, M ? M[2] : 140, kind === 'step' ? 0.4 : 1.5); if (sp === null) return false; if (!sp) return true; const s = kind === 'roar' || kind === 'death' || kind === 'tear' ? { ...sp, g: Math.min(1.5, sp.g * 1.9) } : sp;
    if (M) this._auf('monster.' + M[0], s, M[1] * (kind === 'step' ? k : 1), { hall: kind === 'step' ? 0.05 : 0.2, r: zf(0.92, 1.05) }); else if (kind === 'miss') this._auf('messer.zug', s, 0.1, { r: 0.55 }); else { this._auf('reissen', s, 0.16); this._auf('knochen', s, 0.09, { t: 0.12 }); this._auf('monster.fauchen', s, 0.1, { t: 0.1 }); } return true;
  });
}
