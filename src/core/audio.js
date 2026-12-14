import { G } from './context.js';
import { SHOT_PROFILES, SOUND_TO_PROFILE, synthShot, synthMech, synthIR, ENVIRONMENTS, MAP_ENV } from './sfx.js';

// Synthetisierte Geräusche (WebAudio) mit Entfernungsdämpfung, Stereo-Panorama
// und Schalllaufzeit (343 m/s) – ferne Schüsse hört man realistisch verzögert und dumpf.
const SOUND_SPEED = 343;

const SHOTS = {
  rifle: { gain: 0.9, f: 1700, q: 0.7, decay: 0.16, thump: 110, tg: 0.7, crack: 0.5 },
  smg: { gain: 0.65, f: 1500, q: 0.8, decay: 0.1, thump: 140, tg: 0.4, crack: 0.15 },
  heavy: { gain: 1.0, f: 1300, q: 0.6, decay: 0.24, thump: 90, tg: 0.9, crack: 0.6 },
  sniper: { gain: 1.15, f: 1000, q: 0.5, decay: 0.42, thump: 70, tg: 1.0, crack: 0.8 },
  shotgun: { gain: 1.05, f: 800, q: 0.5, decay: 0.32, thump: 75, tg: 1.0, crack: 0.1 },
  pistol: { gain: 0.6, f: 2000, q: 0.9, decay: 0.09, thump: 160, tg: 0.35, crack: 0.1 },
  suppressed: { gain: 0.38, f: 700, q: 0.7, decay: 0.12, thump: 110, tg: 0.45, crack: 0.35 },
};
const IMPACT = {
  hard: { f: 2600, q: 1.2, d: 0.05, g: 0.35 }, wood: { f: 700, q: 2.5, d: 0.07, g: 0.45 }, metal: { f: 3200, q: 8, d: 0.18, g: 0.35, ping: true },
  soft: { f: 350, q: 0.8, d: 0.06, g: 0.4 }, glass: { f: 5000, q: 1, d: 0.12, g: 0.3 }, flesh: { f: 220, q: 1.5, d: 0.08, g: 0.6 },
  water: { f: 900, q: 0.7, d: 0.14, g: 0.45 },
};

export class Audio {
  constructor() {
    this.ctx = null; this.budget = 0;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = G.settings.vol;
    // Begrenzer: schnelle Kompression, damit Feuerstöße laut, aber nicht übersteuert klingen
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 6; comp.ratio.value = 12; comp.attack.value = 0.0015; comp.release.value = 0.18;
    this.master.connect(comp); comp.connect(ctx.destination);
    // Faltungshall: Außen (je Karte) und Innenraum; Schüsse schicken einen Anteil hinein
    this.revOut = ctx.createConvolver(); this.revIn = ctx.createConvolver();
    this.sendOut = ctx.createGain(); this.sendIn = ctx.createGain(); this.sendIn.gain.value = 0;
    this.sendOut.connect(this.revOut); this.sendIn.connect(this.revIn);
    const rg = ctx.createGain(); rg.gain.value = 0.9; this.revOut.connect(rg); this.revIn.connect(rg); rg.connect(this.master);
    this.revIn.buffer = this._ir('indoor');
    this.setEnvironment(this.envName || 'open');
    this.indoorK = 0; this.indoorT = 0;
    this.shotBank = {}; this.mechBank = {};
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    // Wind-Atmosphäre
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.05;
    src.connect(lp); lp.connect(this.windGain); this.windGain.connect(this.master); src.start();
    this.windLP = lp;
  }
  setVolume(v) { if (this.master) this.master.gain.value = v; }

  /** Außenhall passend zur Karte (rollendes Echo im Tal, harte Echos im Hafen, trocken in der Wüste) */
  setEnvironment(mapId) {
    this.envName = ENVIRONMENTS[mapId] ? mapId : (MAP_ENV[mapId] || 'open');
    if (this.ctx) this.revOut.buffer = this._ir(this.envName);
  }
  _ir(name) {
    const ctx = this.ctx, [L, R] = synthIR(ctx.sampleRate, ENVIRONMENTS[name] || ENVIRONMENTS.open);
    const b = ctx.createBuffer(2, L.length, ctx.sampleRate); b.copyToChannel(L, 0); b.copyToChannel(R, 1); return b;
  }
  _buf(arr) { const b = this.ctx.createBuffer(1, arr.length, this.ctx.sampleRate); b.copyToChannel(arr, 0); return b; }
  /** vier Varianten je Waffenprofil (bei Bedarf erzeugt) */
  _shots(prof) {
    if (!this.shotBank[prof]) { const P = SHOT_PROFILES[prof] || SHOT_PROFILES.rifle; this.shotBank[prof] = [0, 1, 2, 3].map((k) => this._buf(synthShot(this.ctx.sampleRate, P, k * 17 + prof.length))); }
    return this.shotBank[prof];
  }
  _mech(kind, f = 1) {
    const key = kind + f;
    if (!this.mechBank[key]) this.mechBank[key] = [0, 1, 2].map((k) => this._buf(synthMech(this.ctx.sampleRate, kind, k * 31 + kind.length, f)));
    return this.mechBank[key];
  }
  /** Signalweg: Quelle -> Tiefpass (Entfernung) -> trocken (Panorama) + Hall-Anteil (außen/innen je nach Standort) */
  _route(sp, gain, wet) {
    const ctx = this.ctx;
    if (sp && !(Number.isFinite(sp.g) && Number.isFinite(sp.pan) && Number.isFinite(sp.lp))) sp = null;
    const inp = ctx.createGain(); inp.gain.value = gain;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = sp ? sp.lp : 20000; lp.Q.value = 0.5;
    const dry = ctx.createGain(); dry.gain.value = sp ? sp.g : 1;
    const pan = ctx.createStereoPanner(); pan.pan.value = sp ? sp.pan : 0;
    inp.connect(lp); lp.connect(dry); dry.connect(pan); pan.connect(this.master);
    if (wet > 0) {
      const ko = ctx.createGain(), ki = ctx.createGain(), k = this.indoorK || 0;
      ko.gain.value = wet * (1 - k); ki.gain.value = wet * k * 1.6;
      lp.connect(ko); ko.connect(this.sendOut); lp.connect(ki); ki.connect(this.sendIn);
    }
    return inp;
  }
  _play(buf, dest, t, rate = 1) {
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; s.connect(dest); s.start(t);
    return s;
  }
  /** Mechanisches Geräusch nahe am Spieler (oder an einer Position) */
  mech(kind, t, gain = 0.3, f = 1, pos = null) {
    if (!this.ctx) return;
    const sp = pos ? this._spatial(pos.x, pos.y, pos.z, 20) : null; if (pos && !sp) return;
    const bank = this._mech(kind, f), out = this._route(sp, gain, 0);
    this._play(bank[(Math.random() * bank.length) | 0], out, t + (sp ? sp.delay : 0), 0.96 + Math.random() * 0.08);
  }
  frame() {
    this.budget = 14;
    // Hörer im Gebäude? (Dach über dem Kopf und Wände ringsum) -> Innenraumhall
    if (this.ctx && G.running && G.world && G.camera && (this.indoorT -= G.dt || 0.016) <= 0) {
      this.indoorT = 0.35;
      const c = G.camera.position, W = G.world;
      let target = 0;
      if (W.raycast(c.x, c.y, c.z, 0, 1, 0, 9, 'bullet', null, false)) {
        let n = 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (W.raycast(c.x, c.y, c.z, dx, 0, dz, 12, 'bullet', null, false)) n++;
        target = n >= 3 ? 1 : n === 2 ? 0.5 : 0;
      }
      this.indoorTarget = target;
    }
    if (this.ctx && this.indoorTarget !== undefined) this.indoorK += (this.indoorTarget - this.indoorK) * 0.15;
    if (this.ctx && this.windLP) {
      const w = Math.hypot(G.wind.x, G.wind.z);
      this.windLP.frequency.value = 250 + w * 40 + Math.sin(G.time * 0.7) * 60;
      this.windGain.gain.value = G.running ? 0.025 + w * 0.006 : 0;
    }
  }

  /** Position -> {gain, pan, delay, lp} relativ zur Kamera */
  _spatial(x, y, z, range = 400) {
    const cam = G.camera; if (!cam) return { g: 1, pan: 0, delay: 0, lp: 20000, d: 0 };
    const dx = x - cam.position.x, dy = y - cam.position.y, dz = z - cam.position.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > range) return null;
    const yaw = G.player && Number.isFinite(G.player.yaw) ? G.player.yaw : 0;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const pan = d > 0.5 ? Math.max(-1, Math.min(1, (dx * rx + dz * rz) / d)) * 0.85 : 0;
    const g = 1 / (1 + d * 0.06) ** 1.3;
    const lp = Math.max(500, 18000 / (1 + d * 0.05));
    return { g, pan, delay: d / SOUND_SPEED, lp, d };
  }

  _out(sp) {
    const ctx = this.ctx;
    if (sp && !(Number.isFinite(sp.g) && Number.isFinite(sp.pan) && Number.isFinite(sp.lp))) sp = null;
    const g = ctx.createGain(); g.gain.value = sp ? sp.g : 1;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = sp ? sp.lp : 20000;
    const p = ctx.createStereoPanner(); p.pan.value = sp ? sp.pan : 0;
    g.connect(f); f.connect(p); p.connect(this.master);
    return g;
  }

  _noise(dest, t0, dur, type, freq, q, gain, decay, sweepTo) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(gain, t0 + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + decay + 0.05);
  }
  _tone(dest, t0, f0, f1, gain, decay, type = 'sine') {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + decay);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
    o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + decay + 0.05);
  }
  _ok(cost = 1) { if (!this.ctx || this.budget <= 0) return false; this.budget -= cost; return true; }

  /** Schuss: vorberechnete Aufnahme je Waffenprofil (4 Varianten), Entfernung (Laufzeit, Luftdämpfung), Hall der Umgebung.
   *  Beim eigenen Schuss zusätzlich die Mechanik der Waffe (Verschluss, Feder, Schlitten). */
  shot(type, x, y, z, isPlayer, def = null) {
    if (!this.ctx) return;
    if (!isPlayer && !this._ok()) return;
    const prof = def && SHOT_PROFILES[def.model] ? def.model : (SOUND_TO_PROFILE[type] || 'rifle'), P = SHOT_PROFILES[prof];
    const sp = isPlayer ? null : this._spatial(x, y, z, 1400);
    if (!isPlayer && !sp) return;
    if (sp) { sp.g = 1 / (1 + sp.d * 0.045) ** 1.15; sp.lp = Math.max(320, 16000 / (1 + sp.d * 0.035)); }   // ferne Schüsse: dumpf, aber noch hörbar
    const t = this.ctx.currentTime + (sp ? sp.delay : 0);
    const out = this._route(sp, P.gain * 0.85, 0);   // Schüsse trocken, ohne Hall (Wunsch des Spielers)   // kurzer Impuls: höherer Pegel, Spitzen fängt der Begrenzer
    const bank = this._shots(prof);
    this._play(bank[(Math.random() * bank.length) | 0], out, t, 0.97 + Math.random() * 0.06);
    if (!isPlayer || !def) return;
    // Mechanik des eigenen Gewehrs kurz nach dem Knall
    const m = def.model, T = this.ctx.currentTime;
    if (m === 'pistol') this.mech('clack', T + 0.012, 0.22, 1.5);
    else if (m === 'revolver') this.mech('click', T + 0.004, 0.12, 0.8);
    else if (m === 'smg') { this.mech('clack', T + 0.014, 0.2, 1.25); this.mech('click', T + 0.03, 0.12); }
    else if (m === 'ak') this.mech('clack', T + 0.02, 0.28, 0.85);
    else if (m === 'battle') { this.mech('clack', T + 0.018, 0.3, 0.95); this.mech('click', T + 0.04, 0.1, 0.8); }
    else if (m === 'lmg') { this.mech('clack', T + 0.016, 0.24, 1.0); this.mech('click', T + 0.034, 0.12, 1.1); }
    else if (m === 'dmr') { this.mech('clack', T + 0.02, 0.32, 1.0); this.mech('spring', T + 0.025, 0.12, 1.0); }
    else if (m === 'rifle' || m === 'bullpup') { this.mech('clack', T + 0.016, 0.22, 1.15); this.mech('spring', T + 0.022, 0.07, 1.0); }
    else if (m === 'amr') this.mech('thunk', T + 0.03, 0.35, 0.8);
  }

  /** Repetieren (Kammerstängel) bzw. Pumpen – Zeitpunkte passend zur Animation */
  cycle(def) {
    if (!this.ctx) return;
    const T = this.ctx.currentTime;
    if (def.bolt) { const d = def.bolt; this.mech('click', T + d * 0.18, 0.2, 0.9); this.mech('slide', T + d * 0.28, 0.24, 0.9); this.mech('clack', T + d * 0.42, 0.22, 0.9); this.mech('slide', T + d * 0.58, 0.2, 1.0); this.mech('clack', T + d * 0.7, 0.26, 1.0); this.mech('click', T + d * 0.82, 0.2, 0.8); }
    if (def.pump) { const d = def.pump; this.mech('slide', T + d * 0.14, 0.24, 0.7); this.mech('clack', T + d * 0.42, 0.32, 0.75); this.mech('slide', T + d * 0.46, 0.2, 0.75); this.mech('clack', T + d * 0.72, 0.34, 0.85); }
  }

  impact(kind, x, y, z, energy) {
    const sp = this._spatial(x, y, z, 70); if (!sp || !this._ok(0.5)) return;
    const I = IMPACT[kind] || IMPACT.hard;
    const out = this._out(sp), t = this.ctx.currentTime + sp.delay;
    const k = Math.min(1.3, 0.4 + energy / 2000);
    this._noise(out, t, I.d, 'bandpass', I.f * (0.85 + Math.random() * 0.3), I.q, I.g * k, I.d);
    if (I.ping) this._tone(out, t, 2400 + Math.random() * 1800, 2000, 0.12 * k, 0.25, 'triangle');
  }
  /** Querschläger: Aufprall (Stahl: helles „Ping“) und das typische Jaulen des taumelnden Geschosses mit
   *  Tonhöhenabfall (Doppler, Abbremsen) und Flattern (Taumeln). kind: 0 weich, 1 hart, 2 Stahl */
  ricochet(x, y, z, kind = 1) {
    const sp = this._spatial(x, y, z, 160); if (!sp || !this._ok()) return;
    const ctx = this.ctx, out = this._out(sp), t = ctx.currentTime + sp.delay;
    if (kind === 2) this._tone(out, t, 3800 + Math.random() * 1600, 3000, 0.16, 0.22, 'triangle');
    else if (kind === 1) this._noise(out, t, 0.04, 'bandpass', 2800, 1.5, 0.3, 0.05);
    else this._noise(out, t, 0.05, 'lowpass', 600, 0.7, 0.35, 0.06);
    if (kind === 0 && Math.random() < 0.5) return;               // aus weichem Boden oft ohne Jaulen
    const dur = 0.35 + Math.random() * 0.45, f0 = 2600 + Math.random() * 2600, f1 = 500 + Math.random() * 500;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, t + 0.01); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 14 + Math.random() * 26; lg.gain.value = f0 * 0.05;
    lfo.connect(lg); lg.connect(o.frequency);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(f0 * 0.9, t); bp.frequency.exponentialRampToValueAtTime(f1 * 1.2, t + dur); bp.Q.value = 2.2;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(bp); bp.connect(g); g.connect(out);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }
  whiz(supersonic, dist, pos) {
    if (!this._ok()) return;
    const sp = this._spatial(pos.x, pos.y, pos.z, 50) || { g: 1, pan: 0, delay: 0, lp: 20000 };
    sp.delay = 0; sp.g = 1;
    const out = this._out(sp), t = this.ctx.currentTime, k = Math.max(0.2, 1 - dist / 2.5);
    if (supersonic) { const bank = this._mech('crack'); this._play(bank[(Math.random() * 3) | 0], out, t); this._noise(out, t, 0.08, 'bandpass', 1500, 1, 0.22 * k, 0.09); }
    else this._noise(out, t, 0.28, 'bandpass', 1800, 6, 0.6 * k, 0.28, 600);
  }
  fleshHit(x, y, z, byPlayer) {
    if (byPlayer && this.ctx) { const out = this._out(null), t = this.ctx.currentTime; this._tone(out, t, 1600, 900, 0.12, 0.06, 'square'); }
    this.impact('flesh', x, y, z, 1500);
  }
  explosion(x, y, z) {
    const sp = this._spatial(x, y, z, 1200); if (!sp || !this.ctx) return;
    const out = this._out({ ...sp, g: Math.min(1.6, sp.g * 2.2), lp: Math.max(300, sp.lp * 0.4) }), t = this.ctx.currentTime + sp.delay;
    { const w = this._route({ ...sp, lp: Math.max(300, sp.lp * 0.5) }, 0.8, 0.9); this._noise(w, t, 0.6, 'lowpass', 900, 0.7, 0.9, 0.7, 150); }
    this._noise(out, t, 1.6, 'lowpass', 1400, 0.7, 1.4, 1.8, 120);
    this._tone(out, t, 75, 25, 1.4, 1.2);
    this._noise(out, t + 0.05, 0.05, 'highpass', 2000, 0.5, 0.6, 0.08);
  }
  /** Abschuss eines Raketenwerfers: trockener, tiefer Ausstoßknall, Rückstrahl-Fauchen und (beim Werfer mit Marschtriebwerk) das Zischen der Treibladung */
  launcher(x, y, z, isPlayer, kind) {
    if (!this.ctx) return;
    const sp = isPlayer ? null : this._spatial(x, y, z, 900); if (!isPlayer && !sp) return;
    const t = this.ctx.currentTime + (sp ? sp.delay : 0), out = this._out(sp ? { ...sp, g: Math.min(1.5, sp.g * 1.8) } : null);
    this._noise(out, t, 0.12, 'lowpass', 2600, 0.7, 1.3, 0.14);                  // Ausstoßknall
    this._tone(out, t, 95, 38, 1.1, 0.35);                                        // Druckstoß
    this._noise(out, t + 0.01, 0.7, 'bandpass', 900, 0.6, 0.55, 0.75, 260);       // Rückstrahl
    { const w = this._route(sp || { g: 1, pan: 0, delay: 0, lp: 20000 }, 0.7, 0.95); this._noise(w, t, 0.5, 'lowpass', 700, 0.7, 0.6, 0.9, 120); }
    if (kind === 'rpg') this._noise(out, t + 0.06, 0.25, 'highpass', 2500, 0.7, 0.18, 0.3);
  }
  /** Zünden des Marschtriebwerks: kurzes Rauschen, das mit der Entfernung leiser wird */
  rocketMotor(x, y, z) {
    const sp = this._spatial(x, y, z, 500); if (!sp || !this._ok(0.5)) return;
    const out = this._out(sp), t = this.ctx.currentTime + sp.delay;
    this._noise(out, t, 0.05, 'lowpass', 1800, 0.7, 0.5, 0.06);
    this._noise(out, t + 0.02, 1.0, 'bandpass', 1400, 0.8, 0.35, 1.0, 700);
  }
  /** Messer: Luftzug beim Stich, dumpfer Treffer im Körper oder Klinge an harter Fläche */
  knife(kind, x, y, z) {   // ohne Ort: der Spieler selbst; mit Ort: ein Bot (leise, nur in der Nähe hörbar)
    if (!this.ctx) return; let sp = null;
    if (x !== undefined) { sp = this._spatial(x, y, z, kind === 'swing' ? 14 : 22); if (!sp || !this._ok(0.3)) return; }
    const out = this._out(sp), t = this.ctx.currentTime + (sp ? sp.delay : 0);
    if (kind === 'swing') { this._noise(out, t, 0.16, 'bandpass', 1300, 1.2, 0.12, 0.17, 3200); return; }
    if (kind === 'flesh') { this._noise(out, t, 0.09, 'lowpass', 700, 0.9, 0.45, 0.1); this._tone(out, t, 160, 70, 0.3, 0.09); return; }
    this._noise(out, t, 0.05, 'bandpass', 3800, 3, 0.25, 0.06); this._tone(out, t, 3100, 2700, 0.07, 0.18, 'triangle');
  }
  /** Scherbe schlägt auf: kurzes, helles Klirren (leise, nur in der Nähe) */
  glassTink(x, y, z) {
    const sp = this._spatial(x, y, z, 22); if (!sp || !this._ok(0.25)) return;
    const out = this._out(sp), t = this.ctx.currentTime + sp.delay, f = 3600 + Math.random() * 2600;
    this._tone(out, t, f, f * 0.94, 0.035, 0.09, 'triangle'); this._tone(out, t + 0.004, f * 1.47, f * 1.4, 0.02, 0.06, 'sine');
    this._noise(out, t, 0.025, 'bandpass', 7000, 3, 0.05, 0.03);
  }
  breakSound(kind, x, y, z) {
    const sp = this._spatial(x, y, z, 90); if (!sp || !this.ctx) return;
    const out = this._out(sp), t = this.ctx.currentTime + sp.delay;
    if (kind === 'crack') { this._noise(out, t, 0.08, 'bandpass', 3500, 3, 0.4, 0.1); this._tone(out, t, 2600, 1800, 0.05, 0.15, 'triangle'); return; }
    if (kind === 'wall') { this._noise(out, t, 0.9, 'lowpass', 900, 0.6, 0.9, 1.0, 200); this._noise(out, t + 0.05, 0.3, 'bandpass', 1800, 1.5, 0.45, 0.35); this._tone(out, t, 90, 40, 0.5, 0.5); return; }
    if (kind === 'glass') { for (let i = 0; i < 5; i++) this._noise(out, t + i * 0.035 + Math.random() * 0.02, 0.12, 'bandpass', 4500 + Math.random() * 3000, 4, 0.35, 0.18); this._tone(out, t, 3800, 2600, 0.08, 0.4, 'triangle'); }
    else { this._noise(out, t, 0.25, 'bandpass', 600, 1.5, 0.7, 0.3, 250); this._noise(out, t + 0.04, 0.1, 'bandpass', 1400, 3, 0.4, 0.12); this._tone(out, t, 180, 80, 0.3, 0.2); }
  }
  smokePop(x, y, z) { const sp = this._spatial(x, y, z, 80); if (!sp || !this.ctx) return; const out = this._out(sp), t = this.ctx.currentTime + sp.delay; this._noise(out, t, 2.5, 'bandpass', 900, 0.6, 0.35, 2.5, 400); }
  pin(x, y, z) { const sp = this._spatial(x, y, z, 25); if (!sp || !this._ok(0.3)) return; const out = this._out(sp), t = this.ctx.currentTime; this._tone(out, t, 3200, 2600, 0.12, 0.06, 'triangle'); }
  nadeBounce(x, y, z, v) { const sp = this._spatial(x, y, z, 30); if (!sp || !this._ok(0.3)) return; const out = this._out(sp), t = this.ctx.currentTime + sp.delay; this._tone(out, t, 900, 500, Math.min(0.3, v * 0.05), 0.08, 'triangle'); this._noise(out, t, 0.05, 'bandpass', 1200, 2, Math.min(0.2, v * 0.04), 0.05); }
  casing(x, y, z) { const sp = this._spatial(x, y, z, 12); if (!sp || !this._ok(0.2)) return; const out = this._route(sp, 0.09, 0), t = this.ctx.currentTime; const b = this._mech('brass', 0.9 + Math.random() * 0.25); this._play(b[(Math.random() * 3) | 0], out, t); }
  step(s, k = 1) {
    if (!this.ctx) return;
    const sp = s.isPlayer ? null : this._spatial(s.pos.x, s.pos.y, s.pos.z, 25);
    if (!s.isPlayer && (!sp || !this._ok(0.2))) return;
    const out = this._out(sp), t = this.ctx.currentTime;
    this._noise(out, t, 0.06, 'lowpass', 500 + Math.random() * 300, 0.7, 0.14 * k, 0.07);
  }
  // ---------------------------------------------------------------- Kreaturen (Monster-Modus)
  /** Stimme: Sägezahn (zwei leicht verstimmte) mit Zittern, rauem Knarren (Amplitudenmodulation) und Formantfiltern (Vokal), dazu Atemrauschen.
   *  o: { f0, f1, dur, att, gain, form: [[f, q, g]...], rough (0..1), rate (Hz des Knarrens), breath (0..1), dist (0..1 Verzerrung), detune } */
  _voice(dest, t, o) {
    const ctx = this.ctx, dur = o.dur, end = t + dur;
    const mix = ctx.createGain(); mix.gain.value = 1;
    // Formanten parallel
    const outG = ctx.createGain(); outG.gain.setValueAtTime(0.0001, t); outG.gain.linearRampToValueAtTime(o.gain, t + (o.att || 0.08)); outG.gain.setValueAtTime(o.gain, Math.max(t + (o.att || 0.08), end - dur * 0.45)); outG.gain.exponentialRampToValueAtTime(0.0001, end);
    let src = mix;
    if (o.dist) { const ws = ctx.createWaveShaper(); ws.curve = this._distCurve || (this._distCurve = (() => { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * 3.5) * 0.9; } return c; })()); const pre = ctx.createGain(); pre.gain.value = 1 + o.dist * 6; mix.connect(pre); pre.connect(ws); src = ws; }
    for (const [f, q, g] of o.form) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(f * (o.fs0 || 1), t); bp.frequency.linearRampToValueAtTime(f * (o.fs1 || 1), end); bp.Q.value = q; const gg = ctx.createGain(); gg.gain.value = g; src.connect(bp); bp.connect(gg); gg.connect(outG); }
    outG.connect(dest);
    // Quelle: Kehlkopf (Sägezahn), Knarren per Amplitudenmodulation
    const am = ctx.createGain(); am.gain.value = 1 - (o.rough || 0) * 0.5; am.connect(mix);
    for (const dt of [0, o.detune || 0]) {
      if (dt === 0 && o.detune === undefined && false) continue;
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.setValueAtTime(o.f0 * (1 + dt), t); osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1 * (1 + dt)), end);
      const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 4 + Math.random() * 3; vg.gain.value = o.f0 * 0.025; vib.connect(vg); vg.connect(osc.frequency); vib.start(t); vib.stop(end + 0.05);
      const g = ctx.createGain(); g.gain.value = dt === 0 ? 0.5 : 0.35; osc.connect(g); g.connect(am); osc.start(t); osc.stop(end + 0.05);
      if (!o.detune) break;
    }
    if (o.rough) { const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.type = 'square'; lfo.frequency.setValueAtTime(o.rate || 28, t); lfo.frequency.linearRampToValueAtTime((o.rate || 28) * (0.7 + Math.random() * 0.5), end); lg.gain.value = o.rough * 0.5; lfo.connect(lg); lg.connect(am.gain); lfo.start(t); lfo.stop(end + 0.05); }
    if (o.breath) { const nb = ctx.createBufferSource(); nb.buffer = this.noise; const ng = ctx.createGain(); ng.gain.value = o.breath * 0.9; nb.connect(ng); ng.connect(mix); nb.start(t, Math.random() * 1.5); nb.stop(end + 0.05); }
  }
  /** Zombie: Stöhnen, Aufschrei beim Entdecken, Hecheln auf der Jagd, Fauchen beim Angriff, Biss, Zähneklappern ins Leere. n: Stimmlage je Zombie */
  /** Lagerfeuer: Knistern (k = Stärke), Austreten (dumpfer Schlag, Zischen), Erlöschen */
  fire(kind, x, y, z, k = 1) {
    if (!this.ctx) return;
    const sp = this._spatial(x, y, z, kind === 'crackle' ? 32 : 60); if (!sp || !this._ok(kind === 'crackle' ? 0.25 : 1)) return;
    const t = this.ctx.currentTime + sp.delay, out = this._route(sp, 1, 0.2);
    if (kind === 'crackle') {
      const n = 1 + (Math.random() < 0.35 ? 1 + Math.floor(Math.random() * 3) : 0);
      for (let i = 0; i < n; i++) this._noise(out, t + i * (0.008 + Math.random() * 0.03), 0.006 + Math.random() * 0.02, 'bandpass', 1800 + Math.random() * 4200, 2 + Math.random() * 3, (0.06 + Math.random() * 0.14) * k, 0.012);
      if (Math.random() < 0.12) this._noise(out, t, 0.05, 'bandpass', 700 + Math.random() * 500, 3, 0.22 * k, 0.05);   // Knall eines Harzeinschlusses
    } else if (kind === 'douse') {
      this._noise(out, t, 0.12, 'lowpass', 380, 1, 0.5, 0.1);                       // Erde fällt hinein
      this._noise(out, t + 0.03, 0.7, 'highpass', 3400, 0.7, 0.22, 0.5, 1800);      // Zischen
    } else if (kind === 'out') {
      this._noise(out, t, 1.8, 'highpass', 3000, 0.7, 0.32, 1.5, 1200);
      this._noise(out, t, 0.5, 'lowpass', 220, 1, 0.4, 0.4);
    }
  }
  zombie(kind, x, y, z, n = 0) {
    if (!this.ctx) return;
    const range = kind === 'bite' ? 40 : kind === 'groan' ? 45 : 70, sp = this._spatial(x, y, z, range); if (!sp || !this._ok(kind === 'bite' ? 0.6 : 1)) return;
    const t = this.ctx.currentTime + sp.delay, out = this._route(sp, 1, 0.32), v = 0.82 + ((n * 37) % 11) / 25, r = () => 0.9 + Math.random() * 0.2;
    const VOW = [[[620, 5, 1], [1080, 6, 0.7], [2500, 8, 0.25]], [[480, 5, 1], [900, 6, 0.6], [2300, 8, 0.2]], [[700, 4, 1], [1250, 6, 0.6], [2650, 8, 0.3]], [[400, 5, 1], [780, 5, 0.7], [2400, 8, 0.2]]];
    const form = VOW[n % 4];
    if (kind === 'groan') this._voice(out, t, { f0: 95 * v * r(), f1: 70 * v, dur: 1.1 + Math.random() * 1.1, att: 0.25, gain: 0.32, form, rough: 0.75, rate: 22 + Math.random() * 14, breath: 0.25, fs0: 1, fs1: 0.85 });
    else if (kind === 'alert') this._voice(out, t, { f0: 210 * v * r(), f1: 120 * v, dur: 0.85, att: 0.04, gain: 0.42, form: form.map(([f, q, g]) => [f * 1.35, q, g]), rough: 0.6, rate: 34, breath: 0.5, dist: 0.5, fs0: 1.15, fs1: 0.9 });
    else if (kind === 'chase') { for (let i = 0; i < 3; i++) this._voice(out, t + i * 0.42, { f0: 120 * v * r(), f1: 95 * v, dur: 0.32, att: 0.03, gain: 0.26, form, rough: 0.9, rate: 30, breath: 0.8 }); }
    else if (kind === 'attack') this._voice(out, t, { f0: 150 * v, f1: 230 * v, dur: 0.5, att: 0.03, gain: 0.45, form: form.map(([f, q, g]) => [f * 1.25, q, g]), rough: 0.8, rate: 40, breath: 0.7, dist: 0.6, fs0: 0.9, fs1: 1.2 });
    else if (kind === 'snap') { this._noise(out, t, 0.03, 'bandpass', 3200, 4, 0.4, 0.04); this._noise(out, t + 0.09, 0.03, 'bandpass', 2900, 4, 0.3, 0.04); }
    else if (kind === 'bite') {
      this._noise(out, t, 0.04, 'bandpass', 2800, 3, 0.55, 0.05);                         // Zähne
      this._noise(out, t + 0.02, 0.18, 'lowpass', 900, 0.8, 0.8, 0.22);                    // Fleisch reißt
      this._noise(out, t + 0.05, 0.3, 'bandpass', 700, 2, 0.5, 0.35, 220);                 // nass, schmatzend
      this._tone(out, t, 140, 55, 0.35, 0.16);
      this._voice(out, t + 0.05, { f0: 110 * v, f1: 80 * v, dur: 0.5, att: 0.02, gain: 0.25, form, rough: 0.9, rate: 26, breath: 0.6 });
    }
  }
  /** Großes Monster: tiefes Knurren, Brüllen (verzerrt, mehrstimmig), Schmerzschrei, Todesröcheln, schwere Schritte, Zerreißen */
  monster(kind, x, y, z, k = 1) {
    if (!this.ctx) return;
    const range = kind === 'roar' || kind === 'death' ? 320 : kind === 'step' ? 60 : kind === 'growl' ? 70 : 140, sp = this._spatial(x, y, z, range); if (!sp || !this._ok(kind === 'step' ? 0.4 : 1.5)) return;
    const t = this.ctx.currentTime + sp.delay, loud = kind === 'roar' || kind === 'death' || kind === 'tear', out = this._route(loud ? { ...sp, g: Math.min(1.6, sp.g * 1.9) } : sp, 1, kind === 'step' ? 0.15 : 0.45);
    const F = [[320, 4, 1], [720, 5, 0.8], [1500, 6, 0.4], [2900, 8, 0.15]];
    if (kind === 'growl') this._voice(out, t, { f0: 52, f1: 44, dur: 1.4 + Math.random(), att: 0.3, gain: 0.5, form: F, rough: 0.85, rate: 16 + Math.random() * 8, breath: 0.4, detune: 0.03, dist: 0.3 });
    else if (kind === 'snarl') this._voice(out, t, { f0: 75, f1: 58, dur: 0.8, att: 0.05, gain: 0.55, form: F.map(([f, q, g]) => [f * 1.2, q, g]), rough: 0.9, rate: 24, breath: 0.7, detune: 0.04, dist: 0.6 });
    else if (kind === 'roar' || kind === 'attack') {
      const d = kind === 'roar' ? 1.9 : 0.75;
      this._voice(out, t, { f0: 105, f1: 62, dur: d, att: 0.08, gain: 0.85, form: F, rough: 0.7, rate: 31, breath: 0.6, detune: 0.045, dist: 0.9, fs0: 1.2, fs1: 0.8 });
      this._voice(out, t + 0.03, { f0: 210, f1: 140, dur: d * 0.9, att: 0.1, gain: 0.35, form: F.map(([f, q, g]) => [f * 1.6, q, g]), rough: 0.5, rate: 47, breath: 0.4, detune: 0.02, dist: 0.8 });
      this._noise(out, t, d, 'bandpass', 900, 0.9, 0.45, d, 380);
      { const w = this._route({ ...sp, lp: Math.max(300, sp.lp * 0.5) }, 0.6, 0.9); this._tone(w, t, 48, 32, 0.6, d); }
    }
    else if (kind === 'pain') this._voice(out, t, { f0: 330, f1: 170, dur: 0.7, att: 0.02, gain: 0.6, form: F.map(([f, q, g]) => [f * 1.9, q, g]), rough: 0.5, rate: 38, breath: 0.6, detune: 0.05, dist: 0.8 });
    else if (kind === 'death') { this._voice(out, t, { f0: 140, f1: 38, dur: 2.8, att: 0.05, gain: 0.8, form: F, rough: 0.8, rate: 20, breath: 0.6, detune: 0.05, dist: 0.8, fs0: 1.2, fs1: 0.6 }); this._voice(out, t + 2.2, { f0: 60, f1: 40, dur: 1.4, att: 0.2, gain: 0.3, form: F, rough: 1, rate: 12, breath: 0.9 }); }
    else if (kind === 'step') { this._tone(out, t, 70, 34, 0.55 * k, 0.22); this._noise(out, t, 0.12, 'lowpass', 320, 0.7, 0.45 * k, 0.16); this._noise(out, t + 0.01, 0.05, 'bandpass', 1800, 2, 0.12 * k, 0.06); }
    else if (kind === 'miss') this._noise(out, t, 0.25, 'bandpass', 1600, 1.2, 0.35, 0.26, 500);
    else if (kind === 'tear') {
      for (let i = 0; i < 6; i++) { const ti = t + i * 0.09 + Math.random() * 0.05; this._noise(out, ti, 0.14, 'bandpass', 1400 + Math.random() * 1600, 1.5, 0.6, 0.16, 400); this._noise(out, ti, 0.1, 'lowpass', 600, 0.8, 0.5, 0.14); }
      this._noise(out, t + 0.05, 0.06, 'bandpass', 3000, 3, 0.5, 0.07);   // Knochen knackt
      this._tone(out, t, 120, 40, 0.6, 0.4);
      this._voice(out, t + 0.1, { f0: 85, f1: 60, dur: 1.2, att: 0.05, gain: 0.6, form: F, rough: 0.9, rate: 22, breath: 0.6, detune: 0.04, dist: 0.7 });
    }
  }
  click() { if (!this.ctx) return; this.mech('click', this.ctx.currentTime, 0.28, 0.9); }
  dryFire(s) { if (s.isPlayer) this.click(); }
  /** Nachladegeräusche passend zum Ablauf der Animation (Anteile der Nachladezeit) */
  reload(def, total = def.reload, empty = false) {
    if (!this.ctx) return;
    const T = this.ctx.currentTime, d = total, m = def.model, at = (f) => T + d * f;
    if (def.shellReload) { this.mech('slide', T + 0.05, 0.12, 0.8); return; }
    if (m === 'rpg') { this.mech('slide', at(0.3), 0.16, 0.7); this.mech('slide', at(0.55), 0.22, 0.6); this.mech('thunk', at(0.68), 0.38, 0.6); this.mech('click', at(0.85), 0.2, 0.8); return; }
    if (m === 'law') { this.mech('thunk', at(0.35), 0.3, 0.55); this.mech('slide', at(0.6), 0.2, 0.6); this.mech('click', at(0.82), 0.24, 0.8); return; }
    if (m === 'revolver') {
      this.mech('click', at(0.08), 0.2, 0.9); this.mech('slide', at(0.12), 0.18, 1.1);
      for (let i = 0; i < 4; i++) this.mech('brass', at(0.25) + i * 0.02, 0.12, 1 + i * 0.05);
      this.mech('slide', at(0.55), 0.16, 1.2); this.mech('clack', at(0.62), 0.22, 1.2); this.mech('clack', at(0.77), 0.3, 1.0);
      return;
    }
    if (m === 'lmg') {
      this.mech('click', at(0.1), 0.2); this.mech('clack', at(0.16), 0.28, 0.8); this.mech('thunk', at(0.3), 0.3, 0.8);
      this.mech('thunk', at(0.56), 0.32, 0.85); this.mech('slide', at(0.66), 0.2, 1.3); this.mech('clack', at(0.82), 0.34, 0.85);
      return;
    }
    const pol = m === 'pistol' ? 1.4 : m === 'smg' ? 1.2 : 1;
    this.mech('click', at(0.13), 0.22, pol);                  // Magazinhalter
    this.mech('slide', at(0.17), 0.2, pol);                   // Magazin gleitet heraus
    this.mech('slide', at(0.55), 0.18, pol * 1.1);            // neues Magazin in den Schacht
    this.mech('thunk', at(0.62), 0.32, pol);                  // rastet ein
    if (empty) {
      if (m === 'pistol') this.mech('clack', at(0.79), 0.34, 1.5);                       // Schlitten schnellt vor
      else { this.mech('slide', at(0.74), 0.2, pol); this.mech('clack', at(0.81), 0.36, pol * 0.95); }   // Spannhebel / Verschluss vor
    }
  }
  reloadDone(r, def) { if (!this.ctx) return; if (def && def.shellReload && (r === 'shell' || r === 'done')) this.mech('shell', this.ctx.currentTime, 0.3); else if (r === 'done') this.mech('click', this.ctx.currentTime, 0.1); }
  ui(kind = 'ok') {
    if (!this.ctx) return; const out = this._out(null), t = this.ctx.currentTime;
    if (kind === 'capture') { this._tone(out, t, 660, 660, 0.12, 0.15, 'triangle'); this._tone(out, t + 0.15, 880, 880, 0.12, 0.25, 'triangle'); }
    else if (kind === 'lost') { this._tone(out, t, 520, 520, 0.12, 0.15, 'triangle'); this._tone(out, t + 0.15, 390, 390, 0.12, 0.3, 'triangle'); }
    else if (kind === 'kill') this._tone(out, t, 1200, 1500, 0.1, 0.08, 'triangle');
    else this._tone(out, t, 700, 700, 0.08, 0.06, 'triangle');
  }
}
