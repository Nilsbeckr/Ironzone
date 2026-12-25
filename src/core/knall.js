import { SHOT_PROFILES } from './sfx.js';
// Neuer Schuss- und Explosionsklang (Einstellung „Schussklang“). Der bisherige Klang aus sfx.js bleibt vollständig erhalten:
// Einstellung auf „Klassisch“ stellen – oder dieses Modul, knallwerker.js und die Zeilen mit „knall“ in audio.js löschen.
// Aufbau wie bei Spielaufnahmen in Schichten, stereo: Stoßfront, Gasfauchen, Körper (Rauschen, das in wenigen ms dumpf wird),
// tiefer Schlag in die Brust, Rückwürfe von Boden und Wänden, ausrollender Nachklang. Dazu je Klang eine Fassung für die Ferne.

/** f0→f1 = tiefer Schlag (Hz), p = seine Stärke, k = Dauer des Körpers (ms), n = Nachklang (s), na = seine Stärke, s = Schärfe der Stoßfront */
export const KNALL = {
  rifle: { f0: 150, f1: 54, p: 0.85, k: 52, n: 0.42, na: 0.13, s: 0.95 }, ak: { f0: 135, f1: 47, p: 1.0, k: 62, n: 0.48, na: 0.15, s: 0.82 }, bullpup: { f0: 160, f1: 57, p: 0.8, k: 48, n: 0.4, na: 0.12, s: 1 },
  battle: { f0: 124, f1: 43, p: 1.1, k: 78, n: 0.62, na: 0.17, s: 0.92 }, dmr: { f0: 128, f1: 44, p: 1.05, k: 74, n: 0.66, na: 0.17, s: 0.95, Tp: 1.4, gain: 1.05 }, lmg: { f0: 144, f1: 50, p: 0.92, k: 54, n: 0.42, na: 0.14, s: 0.88 },
  minigun: { f0: 132, f1: 50, p: 0.75, k: 34, n: 0.2, na: 0.09, s: 0.65 }, smg: { f0: 185, f1: 70, p: 0.6, k: 34, n: 0.28, na: 0.09, s: 0.85 }, pistol: { f0: 195, f1: 76, p: 0.62, k: 34, n: 0.3, na: 0.1, s: 0.95 },
  revolver: { f0: 160, f1: 54, p: 0.95, k: 60, n: 0.5, na: 0.15, s: 1 }, sniper: { f0: 114, f1: 39, p: 1.25, k: 108, n: 0.95, na: 0.2, s: 1 }, amr: { f0: 92, f1: 31, p: 1.6, k: 165, n: 1.35, na: 0.26, s: 0.95 },
  shotgun: { f0: 112, f1: 37, p: 1.4, k: 112, n: 0.72, na: 0.18, s: 0.7 }, sd: { f0: 125, f1: 62, p: 0.4, k: 26, n: 0.13, na: 0.035, s: 0.16, dumpf: 2600 }, sdu: { f0: 110, f1: 55, p: 0.42, k: 28, n: 0.1, na: 0.025, s: 0.04, dumpf: 1500 },
};
export const EXPLOSION = { ex1: { f0: 82, f1: 26, p: 1.7, k: 260, n: 1.9, na: 0.34, s: 0.8, Tp: 5, sch: 26 }, ex2: { f0: 62, f1: 19, p: 2.1, k: 620, n: 3.6, na: 0.5, s: 0.75, Tp: 9, sch: 44 } };   // Handgranate/Gefechtskopf, berstender Tank (sch = herabfallende Teile)

const zufall = (seed) => { let s = (seed * 2654435761) >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1; };
const hoch = (a, sr, fc) => { const k = 1 - Math.exp(-2 * Math.PI * fc / sr); let y = 0; for (let i = 0; i < a.length; i++) { y += k * (a[i] - y); a[i] -= y; } return a; };
/** Tiefpass, dessen Grenze über die Zeit wandert (zweimal einpolig) */
const wandernd = (a, sr, fc) => { let y = 0, z = 0, k = 0; for (let i = 0; i < a.length; i++) { if (!(i & 15)) k = 1 - Math.exp(-2 * Math.PI * Math.min(sr * 0.45, fc(i / sr)) / sr); y += k * (a[i] - y); z += k * (y - z); a[i] = z; } return a; };
const spitze = (a) => { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); return m || 1; };

/** Ein Knall als [links, rechts]; weit = Fassung für große Entfernung: keine Schärfe mehr, dafür Grollen und späte Rückwürfe */
export function synthKnall(sr, prof, nr, weit = false) {
  const Z = KNALL[prof] || EXPLOSION[prof], P = SHOT_PROFILES[prof] || { Tp: 2, drive: 2.4 }, boom = !!EXPLOSION[prof], R = zufall(nr * 101 + prof.length * 7 + prof.charCodeAt(0) + (weit ? 5000 : 1));
  const nach = Z.n * (weit ? 1.7 : 1), len = Math.floor(sr * Math.min(boom ? 7 : 2.6, 0.12 + Z.k / 250 + nach * 2.3)), kT = Z.k / 1000 * (1 + R() * 0.12), Tp = (Z.Tp || P.Tp) / 1000 * (1 + R() * 0.12), var1 = 1 + R() * 0.06, D = Z.dumpf || 7200;
  // tiefer Schlag: fallende Tonhöhe, aufgeraut, damit kein Ton zu hören ist
  const schlag = new Float32Array(len); { let ph = 0, rau = 0; for (let i = 0; i < len; i++) { const t = i / sr; ph += 2 * Math.PI * var1 * (Z.f1 + (Z.f0 - Z.f1) * Math.exp(-t / (kT * 0.42))) / sr; rau += (R() - rau) * 0.012; schlag[i] = Math.sin(ph) * (1 + rau * 5) * (1 - Math.exp(-t / 0.0012)) * Math.exp(-t / (kT * (boom ? 0.9 : 0.55))); if (t > kT * 9) break; } }
  const mitteK = new Float32Array(len); for (let i = 0; i < len; i++) mitteK[i] = R();
  const kan = [0, 1].map((c) => {
    const out = new Float32Array(len), versatz = Math.round(c * sr * 0.00018);
    if (!weit) {   // Stoßfront (Friedlander) und scharfes Gasfauchen
      for (let i = 0; i + versatz < len; i++) { const t = i / sr; if (t > Tp * 10) break; out[i + versatz] += 1.05 * Math.min(1, Z.s + 0.25) * (1 - t / Tp) * Math.exp(-t / Tp); }
      const n = Math.min(len, Math.floor(sr * 0.09)), a = new Float32Array(n), b = new Float32Array(n);
      for (let i = 0; i < n; i++) { const t = i / sr; a[i] = R() * Math.exp(-t / 0.0014); b[i] = R() * (1 - Math.exp(-t / 0.0002)) * Math.exp(-t / (0.006 + kT * 0.05)); }
      hoch(a, sr, 2600); hoch(wandernd(b, sr, () => Math.min(D, 6500)), sr, 700); const ka = 1.15 * Z.s / spitze(a), kb = 0.95 * (0.35 + 0.65 * Z.s) / spitze(b); for (let i = 0; i < n; i++) out[i] += a[i] * ka + b[i] * kb;
    }
    // Körper: Rauschen, das schnell dumpf wird (halb gemeinsam, halb je Ohr)
    const body = new Float32Array(len); for (let i = 0; i < len; i++) { const t = i / sr; body[i] = (mitteK[i] * 0.62 + R() * 0.5) * (1 - Math.exp(-t / (weit ? 0.006 : 0.0005))) * Math.exp(-t / (kT * (weit ? 1.7 : 1))); if (t > kT * 12) break; }
    const oben = weit ? 950 : D, unten = weit ? 220 : 420; hoch(hoch(wandernd(body, sr, (t) => unten + (oben - unten) * Math.exp(-t / (kT * 0.5))), sr, 90), sr, boom ? 40 : 110); { const k = (weit ? 0.8 : 0.95) / spitze(body); for (let i = 0; i < len; i++) out[i] += body[i] * k + schlag[i] * Z.p * (weit ? 0.4 : boom ? 0.5 : 0.34); }
    // Brustton (220–900 Hz): trägt die Wucht auch auf kleinen Lautsprechern, die den tiefen Schlag nicht wiedergeben
    { const n = Math.min(len, Math.floor(sr * kT * 5)), a = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / sr; a[i] = (mitteK[(i * 7 + 13) % len] * 0.75 + R() * 0.35) * (1 - Math.exp(-t / (weit ? 0.004 : 0.0007))) * Math.exp(-t / (kT * (weit ? 1 : 0.5))); } hoch(hoch(wandernd(a, sr, () => (weit ? 520 : 900)), sr, 230), sr, 230); const k = (weit ? 0.8 : 1.15) * (Z.dumpf ? 0.6 : 1) / spitze(a); for (let i = 0; i < n; i++) out[i] += a[i] * k; }
    // Rückwürfe: Boden, dann je Ohr verschieden Wände und Hang (dumpfer und leiser)
    const roh = wandernd(out.slice(), sr, () => (weit ? 700 : Math.min(D, 3200))), wuerfe = boom ? [[11, 0.4], [38, 0.24], [83, 0.18], [150, 0.13]] : [[6.5, 0.34], [19, 0.13], [37, 0.1], [64, 0.07]];
    for (const [ms, am] of wuerfe) { const d = Math.floor(sr * ms / 1000 * (1 + R() * (ms > 10 ? 0.28 : 0.1)) * (weit ? 2.3 : 1)), g = am * (1 + R() * 0.3) * (Z.dumpf ? 0.4 : 1) * (weit ? 1.5 : 1); for (let i = 0; i + d < len; i++) out[i + d] += roh[i] * g; }
    // Nachklang: rollt unregelmäßig aus und wird dabei immer dumpfer
    const na = new Float32Array(len); let w = 0, w2 = 0; for (let i = 0; i < len; i++) { const t = i / sr; if (!(i & 255)) w2 = R(); w += (w2 - w) * 0.0009; na[i] = R() * (0.72 + 1.5 * Math.max(-0.4, w)) * (1 - Math.exp(-t / (weit ? 0.05 : 0.014))) * Math.exp(-t / (nach * 0.45)); }
    wandernd(na, sr, (t) => (weit ? 150 : 210) + (weit ? 520 : Math.min(D, 2300)) * Math.exp(-t / (nach * 0.38))); hoch(hoch(na, sr, 60), sr, boom ? 40 : 110); { const k = Z.na * (weit ? 3.2 : 1) / spitze(na); for (let i = 0; i < len; i++) out[i] += na[i] * k; }
    if (Z.sch && !weit) for (let j = 0; j < Z.sch; j++) { const i0 = Math.floor(sr * (0.45 + Math.abs(R()) * (prof === 'ex2' ? 3 : 1.5))), q = 0.0015 + Math.abs(R()) * 0.004, g = 0.05 * Math.abs(R()) + 0.012, n = Math.floor(sr * q * 7), s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = R() * Math.exp(-i / (sr * q)); wandernd(s, sr, () => 900 + q * 3e5); const k = g / spitze(s); for (let i = 0; i < n && i0 + i < len; i++) out[i0 + i] += s[i] * k; }   // Erde, Steine und Splitter fallen herab
    return hoch(out, sr, boom ? 26 : 42);
  });
  // Sättigung wie bei einer kräftig ausgesteuerten Aufnahme: Spitze rund, Körper lauter; beide Ohren gemeinsam gepegelt
  const dr = (P.drive || 1.8) * (Z.dumpf ? 0.9 : 1.25), m0 = Math.max(spitze(kan[0]), spitze(kan[1])), aus = Math.floor(sr * 0.05); let m = 0;
  for (const a of kan) for (let i = 0; i < len; i++) { const x = a[i] / m0 * dr; a[i] = Math.tanh(x + 0.06 * x * x) * Math.min(1, (len - i) / aus); m = Math.max(m, Math.abs(a[i])); }
  for (const a of kan) for (let i = 0; i < len; i++) a[i] *= 0.95 / m;
  return kan;
}

/** Echte Aufnahmen (assets/klang/schuesse.bin, geschnitten mit tools/klang/schuesse.py aus „The Free Firearm Sound Library“, CC0) */
export class Aufnahmen {
  constructor(ctx) {
    this.sr = ctx.sampleRate; this.nah = {}; this.weit = {}; this.fertig = false;
    fetch(new URL('../../assets/klang/schuesse.bin', import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(async (d) => {
      const n = new DataView(d).getUint32(0, true), kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(d, 4, n)));
      for (const [k, [o, l]] of Object.entries(kopf)) { const [prof, art] = k.split('.'), b = await ctx.decodeAudioData(d.slice(4 + n + o, 4 + n + o + l)), z = art[0] === 'w' ? this.weit : this.nah; (z[prof] || (z[prof] = [])).push(b); }
      this.fertig = true;
    }).catch((e) => console.warn('Schussaufnahmen nicht geladen:', e.message));   // dann spielt der gerechnete Klang
  }
}
const FERN = { bullpup: 'rifle', lmg: 'rifle', minigun: 'rifle', dmr: 'battle', revolver: 'pistol', schwer: 'pistol', amr: 'sniper' };   // welche Fernaufnahme für welche Waffe steht
Aufnahmen.prototype.hol = function (prof, weit = false) { return Knall.prototype.hol.call(this, weit && !this.weit[prof] ? FERN[prof] : prof, weit); };

/** Vorrat der fertigen Klänge; gerechnet wird im Hintergrund (knallwerker.js), bis dahin spielt audio.js den klassischen Klang */
export class Knall {
  constructor(ctx) {
    this.sr = ctx.sampleRate; this.nah = {}; this.weit = {}; this.fertig = false;
    try { const w = new Worker(new URL('./knallwerker.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data: d }) => { if (d.ende) { this.fertig = true; w.terminate(); return; } const b = new AudioBuffer({ numberOfChannels: 2, length: d.L.length, sampleRate: this.sr }); b.copyToChannel(d.L, 0); b.copyToChannel(d.R, 1); const o = d.weit ? this.weit : this.nah; (o[d.prof] || (o[d.prof] = [])).push(b); };
      w.onerror = () => w.terminate(); w.postMessage({ sr: this.sr }); } catch (e) { /* ohne Nebenprozess bleibt es beim klassischen Klang */ }
  }
  /** zufällige Variante, nie zweimal dieselbe hintereinander */
  hol(prof, weit = false) { const l = (weit ? this.weit : this.nah)[prof]; if (!l) return null; let i = Math.floor(Math.random() * l.length); if (l.length > 1 && l._z === i) i = (i + 1) % l.length; l._z = i; return l[i]; }
}
