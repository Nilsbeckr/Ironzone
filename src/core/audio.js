import { G } from './context.js';
import { Knall, KNALL, Aufnahmen } from './knall.js';
import { mitAufnahmen } from './geraeusche.js';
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
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = this.ctx = new C({ latencyHint: 0.02 });   // 20 ms Puffer: unter Last kein Knacken und kein Abreißen, zu hören ist die Verzögerung nicht
    ctx.createPanner().panningModel = 'HRTF';   // lädt die Kopfübertragung schon jetzt, sonst wären die ersten Klänge stumm
    this.stimmen = 0; this.strahlen = 8; this.motoren = null; this.wT = 0; this.wZeit = -1; this.wStill = 0;
    this.master = ctx.createGain(); this.master.gain.value = G.settings.vol;
    // Begrenzer: schnelle Kompression, damit Feuerstöße laut, aber nicht übersteuert klingen
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 6; comp.ratio.value = 12; comp.attack.value = 0.0015; comp.release.value = 0.18;
    this.master.connect(comp); comp.connect(ctx.destination);
    this.pruef = ctx.createAnalyser(); this.pruef.fftSize = 1024; comp.connect(this.pruef); this.pruefD = new Float32Array(1024);   // Überwachung, siehe wache()
    // Faltungshall: Außen (je Karte) und Innenraum; Schüsse schicken einen Anteil hinein
    this.revOut = ctx.createConvolver(); this.revIn = ctx.createConvolver();
    this.sendOut = ctx.createGain(); this.sendIn = ctx.createGain(); this.sendIn.gain.value = 0;
    this.sendOut.connect(this.revOut); this.sendIn.connect(this.revIn);
    const rg = ctx.createGain(); rg.gain.value = 0.9; this.revOut.connect(rg); this.revIn.connect(rg); rg.connect(this.master);
    this.revIn.buffer = this._ir('indoor');
    this.setEnvironment(this.envName || 'open');
    this.indoorK = 0; this.indoorT = 0;
    this.shotBank = {}; this.mechBank = {}; if (!this.knall || this.knall.sr !== ctx.sampleRate) { this.knall = new Knall(ctx); this.aufnahmen = new Aufnahmen(ctx); }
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
  /** Überwachung (zweimal je Sekunde): Hält der Browser den Ton an (anderes Ausgabegerät, Überlast) oder kommt trotz Wind nur noch Stille
   *  oder ein ungültiges Signal heraus, wird er fortgesetzt bzw. neu aufgebaut. Ohne das bliebe es bis zum nächsten Menüklick still. */
  wache() {
    const ctx = this.ctx, jetzt = performance.now(); if (!ctx || jetzt - this.wT < 500) return; this.wT = jetzt;
    if (document.hidden) { this.wZeit = -1; this.wStill = 0; return; }
    if (ctx.state !== 'running') { ctx.resume().catch(() => {}); if (++this.wStill > 5) this.neu(); return; }
    const steht = ctx.currentTime === this.wZeit; this.wZeit = ctx.currentTime;
    let tot = steht; if (!tot && G.settings.vol > 0.01 && this.windGain.gain.value > 0.01) { const d = this.pruefD; this.pruef.getFloatTimeDomainData(d); let m = 0; for (const v of d) { if (!Number.isFinite(v)) { m = -1; break; } if (v > m) m = v; else if (-v > m) m = -v; } tot = m <= 0; }
    this.wStill = tot ? this.wStill + 1 : 0; if (this.wStill > 2) this.neu();
  }
  /** Ton von Grund auf neu aufbauen (Klangbänke werden bei Bedarf neu erzeugt) */
  neu() { const a = this.ctx; this.ctx = null; this.neustarts = (this.neustarts || 0) + 1; try { a.close(); } catch (e) { /* schon zu */ } console.warn('Ton neu gestartet'); this.init(); }
  /** Quelle an einen Signalweg hängen: Ist die letzte Quelle verklungen, wird der ganze Weg getrennt. dazu = eigene Knoten der Quelle */
  _bis(src, dest, dazu = []) {
    this.stimmen++; if (dest._weg) dest._n = (dest._n || 0) + 1;
    src.onended = () => { this.stimmen--; for (const k of dazu) k.disconnect(); if (dest._weg && --dest._n === 0) for (const k of dest._weg) k.disconnect(); };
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
    const pan = this._richtung(sp);
    inp.connect(lp); lp.connect(dry); dry.connect(pan); pan.connect(this.master);
    if (wet > 0) {
      const ko = ctx.createGain(), ki = ctx.createGain(), k = this.indoorK || 0;
      ko.gain.value = wet * (1 - k); ki.gain.value = wet * k * 1.6;
      lp.connect(ko); ko.connect(this.sendOut); lp.connect(ki); ki.connect(this.sendIn); inp._weg = [inp, lp, dry, pan, ko, ki]; return inp;
    }
    inp._weg = [inp, lp, dry, pan]; return inp;
  }
  /** Richtung: Quellen mit Ort laufen über einen Raumklang-Knoten (HRTF: vorn, hinten, oben und unten sind mit Kopfhörern zu unterscheiden). Er hängt an der Welt, dreht sich also mit dem Kopf mit.
   *  Weit entfernte Klänge, sehr viele auf einmal und niedrige Grafikstufen nehmen die billige Rechnung. Lautstärke über die Entfernung macht _spatial */
  _richtung(sp) {
    const ctx = this.ctx; if (!sp || !Number.isFinite(sp.x) || sp.d < 0.4) { const p = ctx.createStereoPanner(); p.pan.value = sp ? sp.pan : 0; return p; }
    const p = ctx.createPanner(); p.panningModel = sp.d < 160 && this.stimmen < 26 && G.settings.quality > 1 ? 'HRTF' : 'equalpower'; p.distanceModel = 'linear'; if (p.panningModel === 'HRTF') { p.refDistance = 0; p.maxDistance = 1; p.rolloffFactor = 0.2; } else p.rolloffFactor = 0;   // der Raumklang ist rund 2 dB lauter als das einfache Panorama: gleicht sich so ohne weiteren Knoten aus
    this._stelle(p, sp.x, sp.y, sp.z); return p;
  }
  _stelle(p, x, y, z) { if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); }
  /** Ohren an der Kamera */
  _ohren() {
    const L = this.ctx.listener, c = G.camera; if (!c || !Number.isFinite(c.position.x)) return; const e = c.matrixWorld.elements, p = c.position, fx = -e[8], fy = -e[9], fz = -e[10], ux = e[4], uy = e[5], uz = e[6]; if (!Number.isFinite(fx + ux)) return;
    if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = fx; L.forwardY.value = fy; L.forwardZ.value = fz; L.upX.value = ux; L.upY.value = uy; L.upZ.value = uz; } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(fx, fy, fz, ux, uy, uz); }
  }
  /** Was steht zwischen Ohr und Quelle? 0 = nichts, 0.4 = der Schall kommt noch oben herum, 1 = Wand oder Hügel. Wird kurz gemerkt, je Bild nur wenige Strahlen */
  _verdeckt(x, y, z, d) {
    const W = G.world, c = G.camera.position; if (!W || !W.schallFrei || d < 1.2) return 0; const M = this.dicht || (this.dicht = new Map()), k = Math.round(x / 1.5) + ',' + Math.round(y / 1.5) + ',' + Math.round(z / 1.5), m = M.get(k), t = G.time;
    if (m && Math.abs(t - m.t) < 0.3) return m.v; if (this.strahlen <= 0) return m ? m.v : 0; this.strahlen--; if (M.size > 300) M.clear();
    const s = 0.35 / d, X = x + (c.x - x) * s, Y = y + 0.25, Z = z + (c.z - z) * s; let v = 0;
    if (!W.schallFrei(c.x, c.y, c.z, X, Y, Z)) v = W.schallFrei(c.x, c.y + 1.1, c.z, X, Y + 1.6, Z) && W.schallFrei(c.x, c.y, c.z, c.x, c.y + 1.1, c.z) ? 0.4 : 1;
    M.set(k, { t, v }); return v;
  }
  _play(buf, dest, t, rate = 1) {
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; s.connect(dest); s.start(t); this._bis(s, dest, [s]);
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
    this.budget = this.stimmen > 110 ? 2 : this.stimmen > 70 ? 7 : 14;   // sehr viele Klänge gleichzeitig: leise Nebengeräusche weglassen statt den Ton zu überlasten
    this.wache(); this.strahlen = 8; if (this.ctx && G.running) this._ohren();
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
    const v = this._verdeckt(x, y, z, d);
    const g = 1 / (1 + d * 0.06) ** 1.3 * (1 - 0.5 * v);
    const lp = Math.max(420, 18000 / (1 + d * 0.05) * (1 - v) + v * 1500 / (1 + d * 0.012));
    return { g, pan, delay: d / SOUND_SPEED, lp, d, x, y, z, v };
  }

  _out(sp) {
    const ctx = this.ctx;
    if (sp && !(Number.isFinite(sp.g) && Number.isFinite(sp.pan) && Number.isFinite(sp.lp))) sp = null;
    const g = ctx.createGain(); g.gain.value = sp ? sp.g : 1;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = sp ? sp.lp : 20000;
    const p = this._richtung(sp);
    g.connect(f); f.connect(p); p.connect(this.master); g._weg = [g, f, p];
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
    src.start(t0, Math.random() * 1.5); src.stop(t0 + decay + 0.05); this._bis(src, dest, [src, f, g]);
  }
  _tone(dest, t0, f0, f1, gain, decay, type = 'sine') {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + decay);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
    o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + decay + 0.05); this._bis(o, dest, [o, g]);
  }
  _ok(cost = 1) { if (!this.ctx || this.budget <= 0) return false; this.budget -= cost; return true; }

  /** Schuss: vorberechnete Aufnahme je Waffenprofil (4 Varianten), Entfernung (Laufzeit, Luftdämpfung), Hall der Umgebung.
   *  Beim eigenen Schuss zusätzlich die Mechanik der Waffe (Verschluss, Feder, Schlitten). */
  shot(type, x, y, z, isPlayer, def = null) {
    if (!this.ctx) return;
    if (!isPlayer && !this._ok()) return;
    const prof = def && def.suppressed ? (def.v0 < 340 ? 'sdu' : 'sd') : def && def.klang ? def.klang : def && SHOT_PROFILES[def.model] ? def.model : (SOUND_TO_PROFILE[type] || 'rifle'), P = SHOT_PROFILES[prof];
    const sp = isPlayer ? null : this._spatial(x, y, z, def && def.suppressed ? 170 : 1400);
    if (!isPlayer && !sp) return;
    if (sp) { sp.g = 1 / (1 + sp.d * 0.045) ** 1.15; sp.lp = Math.max(320, 16000 / (1 + sp.d * 0.035)); }   // ferne Schüsse: dumpf, aber noch hörbar
    const t = this.ctx.currentTime + (sp ? sp.delay : 0);
    if (G.settings.schuss !== 'alt' && this._neuerSchuss(prof, P, sp, t, isPlayer, def)) { if (isPlayer && def) this._mechanik(def); return; }   // neuer Klang (knall.js)
    const out = this._route(sp, P.gain * 0.85, 0);   // Schüsse trocken, ohne Hall (Wunsch des Spielers)   // kurzer Impuls: höherer Pegel, Spitzen fängt der Begrenzer
    const bank = this._shots(prof);
    this._play(bank[(Math.random() * bank.length) | 0], out, t, 0.97 + Math.random() * 0.06);
    if (isPlayer && def) this._mechanik(def);
  }
  /** Neuer Schussklang (knall.js): eigene Schüsse stereo; der Nachklang des vorigen Schusses weicht dem nächsten, so rollt erst der letzte eines Feuerstoßes ganz aus.
   *  Fremde Schüsse gehen mit der Entfernung vom harten Knall in fernes Grollen über. Einstellung „hall“: dazu das Echo der Umgebung */
  _neuerSchuss(prof, P, sp, t, eigen, def) {
    if (def && def.mesh === 'heavypistol' && prof === 'pistol' && this._echt('schwer')) prof = 'schwer'; const K = this._echt(prof) || this.knall, nah = K && K.hol(prof); if (!nah) return false; const nass = G.settings.schuss === 'hall' ? 0.3 : 0, g = (prof === 'schwer' ? 1.15 : KNALL[prof].gain || P.gain) * 0.7, r = 0.975 + Math.random() * 0.05;
    if (eigen) { const v = this.vorher; if (v && t - v.t < 0.35) v.g.gain.setTargetAtTime(0, t, 0.03); const o = this._route(null, g, nass); this._play(nah, o, t, r); this.vorher = { g: o, t }; return true; }
    const d = sp.d || 0, u = Math.min(1, Math.max(0, (d - 35) / 130)), f = u > 0 && K.hol(prof, true);
    if (u < 1 || !f) this._play(nah, this._route(sp, g * (f ? Math.cos(u * 1.5708) : 1), nass), t, r); if (f) this._play(f, this._route({ ...sp, lp: Math.max(700, sp.lp) }, g * 1.15 * Math.sin(u * 1.5708), nass), t, r);
    return true;
  }
  /** Aufnahmen, wenn eingestellt, geladen und für diesen Klang vorhanden (Schalldämpferwaffen werden gerechnet) */
  _echt(prof) { const A = this.aufnahmen; return G.settings.schuss !== 'neu' && A && A.nah[prof] ? A : null; }
  /** Mechanik des eigenen Gewehrs kurz nach dem Knall */
  _mechanik(def) {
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

  /** Elektromotor der drehenden Läufe: Dauerton, dessen Höhe der Drehzahl folgt (key je Quelle, pos = null: eigene Waffe) */
  motor(key, pos, k) {
    if (!this.ctx) return; const M = this.motoren || (this.motoren = new Map()), ctx = this.ctx, t = ctx.currentTime; let m = M.get(key);
    if (k <= 0.004) { if (m && !m.aus) { m.aus = true; m.g.gain.setTargetAtTime(0, t, 0.05); for (const o of m.src) o.stop(t + 0.4); M.delete(key); } return; }
    const sp = pos ? this._spatial(pos.x, pos.y, pos.z, 90) : null; if (pos && !sp) return;
    if (!m) {
      const g = ctx.createGain(), lp = ctx.createBiquadFilter(), src = []; g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 2600; lp.connect(g); g.connect(this.master); m = { g, src, osc: [] };
      for (const [type, f, a] of [['sawtooth', 1, 0.10], ['triangle', 2.01, 0.16], ['sine', 6.03, 0.05], ['square', 0.25, 0.05]]) { const o = ctx.createOscillator(), h = ctx.createGain(); o.type = type; h.gain.value = a; o.connect(h); h.connect(lp); o.start(t); src.push(o); m.osc.push([o, f]); }
      const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = this.noise; n.loop = true; nf.type = 'bandpass'; nf.Q.value = 1.1; ng.gain.value = 0.34; n.connect(nf); nf.connect(ng); ng.connect(lp); n.start(t); src.push(n); m.nf = nf; M.set(key, m);
    }
    const f = 55 + 265 * k; for (const [o, q] of m.osc) o.frequency.setTargetAtTime(f * q, t, 0.03); m.nf.frequency.setTargetAtTime(500 + 1900 * k, t, 0.03);
    m.g.gain.setTargetAtTime((0.05 + 0.2 * k * k) * (sp ? sp.g : 1), t, 0.04);
  }

  /** Dauergeräusch (Rotor, Fahrtwind): g = Lautstärke (0 = aus), lp = Tiefpass. Muss jedes Bild gerufen werden; verklingt sonst von selbst */
  schleife(key, g, lp = 4000) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime, L = this.schleifen && this.schleifen.ctx === ctx ? this.schleifen : (this.schleifen = { ctx }); let s = L[key];
    if (g <= 0.0005) { if (s) { s.g.gain.cancelScheduledValues(t); s.g.gain.setTargetAtTime(0, t, 0.25); s.src.stop(t + 1.6); s.src.onended = () => { s.src.disconnect(); s.f.disconnect(); s.g.disconnect(); }; delete L[key]; } return; }
    if (!s) { const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain(); src.buffer = this._schleifenKlang(key); src.loop = true; f.type = 'lowpass'; f.frequency.value = lp; v.gain.value = 0; src.connect(f); f.connect(v); v.connect(this.master); src.start(t); s = L[key] = { src, f, g: v }; }
    s.f.frequency.setTargetAtTime(Math.min(16000, lp), t, 0.08); s.g.gain.cancelScheduledValues(t); s.g.gain.setTargetAtTime(g, t, 0.07); s.g.gain.setTargetAtTime(0, t + 0.6, 0.3);
  }
  _schleifenKlang(key) {
    const K = this.klangSchleifen || (this.klangSchleifen = {}); if (K[key] && K[key].sampleRate === this.ctx.sampleRate) return K[key];
    const sr = this.ctx.sampleRate, n = sr * 2, d = new Float32Array(n); let a = 0, b = 0, c = 0; const TAU = Math.PI * 2;
    for (let i = 0; i < n + 4000; i++) {
      const j = i % n, t = j / sr, w = Math.random() * 2 - 1; let v; a += (w - a) * 0.02; b += (w - b) * 0.16; c += (w - c) * 0.5;
      if (key === 'rotor') { const p = t * 17 % 1, blatt = Math.exp(-p * 7) * (1 - Math.exp(-p * 60)), k = Math.floor(t * 17) % 4; v = blatt * (0.9 + 0.1 * (k & 1)) * (Math.sin(TAU * 34 * p / 17 * 1.6) * 0.75 + a * 3.2 + b * 0.75) + b * 0.14 + (Math.sin(TAU * 412 * t) * 0.5 + Math.sin(TAU * 826 * t) * 0.3 + Math.sin(TAU * 1243 * t) * 0.22) * 0.035 + (w - c) * 0.05; }   // 17 Blattschläge je Sekunde, Turbinen, Luftrauschen
      else { const boe = 0.75 + 0.25 * Math.sin(TAU * t * 1.5) * Math.sin(TAU * t * 0.5 + 1); v = (a * 2.1 + b * 0.62 + (w - c) * 0.10) * boe; }
      if (i >= n) { const u = j / 4000; d[j] = d[j] * u + v * (1 - u); } else d[j] = v;   // Anfang und Ende überblenden: kein Knacken
    }
    let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) d[i] *= 0.7 / m; return (K[key] = this._buf(d));
  }
  /** Gleitschirm geht auf: Rauschen des Tuchs, dann der Schlag, mit dem sich die Kammern füllen */
  schirmAuf() {
    if (!this.ctx) return; const t = this.ctx.currentTime, o = this._route(null, 1, 0.12);
    this._noise(o, t, 0.5, 'bandpass', 700, 0.7, 0.5, 0.55, 2600); this._noise(o, t + 0.42, 0.25, 'lowpass', 900, 0.8, 1.1, 0.24, 160); this._tone(o, t + 0.42, 92, 38, 0.7, 0.26); this._noise(o, t + 0.5, 0.6, 'bandpass', 2400, 0.8, 0.22, 0.6, 1200);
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
    o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05); this._bis(o, out, [o, lfo, lg, bp, g]);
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
  explosion(x, y, z, gross = 1) {
    if (gross > 1.8) { this.grossexplosion(x, y, z, gross); return; }
    const sp = this._spatial(x, y, z, 1200); if (!sp || !this.ctx) return; if (this._neueExplosion('ex1', sp, 2.2)) return;
    const out = this._out({ ...sp, g: Math.min(1.6, sp.g * 2.2), lp: Math.max(300, sp.lp * 0.4) }), t = this.ctx.currentTime + sp.delay;
    { const w = this._route({ ...sp, lp: Math.max(300, sp.lp * 0.5) }, 0.8, 0.9); this._noise(w, t, 0.6, 'lowpass', 900, 0.7, 0.9, 0.7, 150); }
    this._noise(out, t, 1.6, 'lowpass', 1400, 0.7, 1.4, 1.8, 120);
    this._tone(out, t, 75, 25, 1.4, 1.2);
    this._noise(out, t + 0.05, 0.05, 'highpass', 2000, 0.5, 0.6, 0.08);
  }
  _neueExplosion(prof, sp, laut) {
    if (G.settings.schuss === 'alt') return false; const K = this._echt(prof) || this.knall, a = K && K.hol(prof), f = K && K.hol(prof, true); if (!a || !f) return false;
    const d = sp.d || 0, u = Math.min(1, Math.max(0, (d - 40) / 180)), g = Math.min(2.2, sp.g * laut), t = this.ctx.currentTime + sp.delay, nass = G.settings.schuss === 'hall' ? 0.45 : 0.18, r = 0.94 + Math.random() * 0.12;
    if (u < 1) this._play(a, this._route({ ...sp, g, lp: Math.max(1500, sp.lp) }, Math.cos(u * 1.5708), nass), t, r); if (u > 0) this._play(f, this._route({ ...sp, g, lp: Math.max(600, sp.lp * 0.7) }, 1.2 * Math.sin(u * 1.5708), nass), t, r); return true;
  }
  /** Berstender Tank: harter Knall, sehr tiefer Druckstoß, langes Rollen mit Widerhall, danach fallen Blechteile */
  grossexplosion(x, y, z, k = 2.5) {
    const sp = this._spatial(x, y, z, 2500); if (!sp || !this.ctx) return; const d = sp.d || 0, g = Math.min(2.4, sp.g * 4.2), t = this.ctx.currentTime + sp.delay, nah = Math.max(0, 1 - d / 60); if (this._neueExplosion('ex2', sp, 4.2)) return;
    const out = this._out({ ...sp, g, lp: Math.max(420, sp.lp * 0.6) }), weit = this._route({ ...sp, g, lp: Math.max(260, sp.lp * 0.4) }, 0.9, 1);
    this._noise(out, t, 0.09, 'highpass', 1400, 0.5, 1.1 * nah + 0.1, 0.12); this._noise(out, t, 0.5, 'lowpass', 2600, 0.7, 1.9, 0.55, 180);
    this._tone(out, t, 62, 21, 2.1, 1.9); this._tone(out, t + 0.03, 96, 30, 1.3, 0.8, 'triangle'); this._noise(out, t + 0.05, 3.2, 'lowpass', 420, 0.8, 1.7, 3.4, 60);
    this._noise(weit, t + 0.02, 1.4, 'lowpass', 800, 0.7, 1.5, 1.8, 90); this._noise(weit, t + 0.55, 2.6, 'lowpass', 260, 0.7, 0.9, 3.2, 70);
    if (d < 120) for (let i = 0; i < 9; i++) { const q = t + 1.1 + Math.random() * 2.4; this._noise(out, q, 0.05, 'bandpass', 900 + Math.random() * 2600, 6, 0.16, 0.16 + Math.random() * 0.2); }
  }
  /** Ohrenpfeifen nach naher Druckwelle: alles andere klingt kurz dumpf */
  pfeifen(k = 1) {
    if (!this.ctx) return; const t = this.ctx.currentTime, g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * k, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4 + 2.2 * k); g.connect(this.ctx.destination);
    for (const f of [4150, 4183]) { const o = this.ctx.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + 5); }
  }
  /** Baum bricht: Reißen der Fasern, Knarren beim Kippen (dauer), Aufschlag mit brechenden Ästen */
  baumBricht(x, y, z) { const sp = this._spatial(x, y, z, 260); if (!sp || !this._ok(0.5)) return; const out = this._out({ ...sp, g: Math.min(1.4, sp.g * 1.8) }), t = this.ctx.currentTime + sp.delay; for (let i = 0; i < 9; i++) this._noise(out, t + i * i * 0.012 + Math.random() * 0.03, 0.03, 'bandpass', 700 + Math.random() * 1500, 2.5, 0.5 * (1 - i / 12), 0.06); this._tone(out, t + 0.1, 150, 70, 0.12, 1.1, 'sawtooth'); }
  baumFaellt(x, y, z, k = 1) { const sp = this._spatial(x, y, z, 320); if (!sp || !this._ok(0.6)) return; const out = this._out({ ...sp, g: Math.min(1.5, sp.g * 2) }), t = this.ctx.currentTime + sp.delay; this._noise(out, t, 0.35, 'lowpass', 500, 0.8, 1.1 * k, 0.5, 90); this._tone(out, t, 70, 32, 0.9 * k, 0.5); this._noise(out, t, 0.7, 'highpass', 1800, 0.6, 0.3 * k, 0.9); for (let i = 0; i < 8; i++) this._noise(out, t + Math.random() * 0.4, 0.03, 'bandpass', 900 + Math.random() * 1800, 3, 0.3 * k, 0.05); }
  /** Gas schießt brennend aus einem Einschussloch: scharfes Zischen mit tiefem Fauchen */
  gasStrahl(x, y, z, k = 1) {
    const sp = this._spatial(x, y, z, 120); if (!sp || !this._ok(0.4)) return; const out = this._out(sp), t = this.ctx.currentTime + sp.delay;
    this._noise(out, t, 0.5, 'highpass', 2600, 0.7, 0.4 * k, 0.5); this._noise(out, t, 0.5, 'bandpass', 420, 0.8, 0.5 * k, 0.5);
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
    if (kind === 'ton') kind = 'glass';
    const sp = this._spatial(x, y, z, 90); if (!sp || !this.ctx) return;
    const out = this._out(sp), t = this.ctx.currentTime + sp.delay;
    if (kind === 'crack') { this._noise(out, t, 0.08, 'bandpass', 3500, 3, 0.4, 0.1); this._tone(out, t, 2600, 1800, 0.05, 0.15, 'triangle'); return; }
    if (kind === 'brocken') { this._noise(out, t, 0.35, 'lowpass', 1100, 0.7, 0.5, 0.4, 260); this._noise(out, t + 0.06, 0.18, 'bandpass', 2200, 1.6, 0.3, 0.2); this._tone(out, t, 120, 60, 0.18, 0.18); return; }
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
      const g = ctx.createGain(); g.gain.value = dt === 0 ? 0.5 : 0.35; osc.connect(g); g.connect(am); osc.start(t); osc.stop(end + 0.05); if (dt === 0) this._bis(osc, dest, [mix, outG, am]);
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
  reload(def, total = def.reload, empty = false, takt = null) {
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
    if (m === 'minigun') { this.mech('click', at(0.14), 0.24, 0.8); this.mech('thunk', at(0.2), 0.36, 0.6); this.mech('slide', at(0.5), 0.24, 0.7); this.mech('thunk', at(0.58), 0.44, 0.55); this.mech('slide', at(0.7), 0.24, 1.2); this.mech('clack', at(0.78), 0.36, 0.7); return; }
    if (m === 'lmg') {
      this.mech('click', at(0.1), 0.2); this.mech('clack', at(0.16), 0.28, 0.8); this.mech('thunk', at(0.3), 0.3, 0.8);
      this.mech('thunk', at(0.56), 0.32, 0.85); this.mech('slide', at(0.66), 0.2, 1.3); this.mech('clack', at(0.82), 0.34, 0.85);
      return;
    }
    const pol = m === 'pistol' ? 1.4 : m === 'smg' ? 1.2 : 1;
    if (takt) {   // auf die Kontakte der Handanimation gelegt (actors/nachladen.js)
      this.mech('click', at(takt.halter), 0.22, pol); this.mech('slide', at(takt.raus), 0.2, pol); this.mech('slide', at(takt.rein), 0.2, pol * 1.1); this.mech('thunk', at(takt.ein) - 0.012, 0.36, pol);
      if (takt.zug) this.mech('slide', at(takt.zug), 0.22, pol); if (takt.vor) this.mech('clack', at(takt.vor), 0.36, m === 'pistol' ? 1.5 : pol * 0.95); return;
    }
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
mitAufnahmen(Audio);   // echte Aufnahmen für Hülsen, Treffer, Schritte … (geraeusche.js)
