// Klangsynthese für Waffen (reine Rechnung auf Float32Arrays, einmal erzeugt und als AudioBuffer gespielt).
// Nach Messungen (Routh & Maher, AES 2016; Maher, IEEE SAFE 2007): Der Mündungsknall ist EIN impulsartiger Druckstoß
// (Friedlander-Welle: Anstieg in Mikrosekunden, Überdruckphase, dann Unterdruckphase), insgesamt nur ca. 0,5–3 ms lang –
// Pistolen am kürzesten, Gewehre und Schrotflinten länger, große Kaliber mit Mündungsbremse am längsten. Er hat KEINE Tonhöhe.
// Was man als "Bumm" hört, sind Reflexionen (Boden nach wenigen ms, Umgebung über Dutzende ms – hier per Faltungshall).
// Gewehrgeschosse erzeugen zusätzlich den Überschallknall (N-Welle, wenige 100 µs). Energie-Schwerpunkt 5,56 mm um 250–315 Hz,
// große Kaliber tiefer. Deshalb: Friedlander-Puls + Gasturbulenz (Rauschen) + tiefer Rausch-Stoß + Bodenreflexion, keine Sinustöne.

function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1; }

/** Profile je Waffenmodell. Tp = Dauer der Überdruckphase (ms), b = Formfaktor (Unterdruckphase), crack = N-Welle,
 *  noise/noiseT = Gasturbulenz (Amplitude, Abklingzeit ms, Band nLo–nHi), thump/thumpT/thumpF = tiefer Rausch-Stoß,
 *  refl/reflMs = Bodenreflexion, mech/mechF = Metallgeräusch des Verschlusses im Knall, blast = Pegel des Mündungsknalls */
export const SHOT_PROFILES = {
  rifle: { gain: 1.0, len: 0.25, blast: 1, Tp: 1.0, b: 1.0, crack: 0.55, crackMs: 0.3, noise: 0.45, noiseT: 4, nLo: 300, nHi: 9000, thump: 0.22, thumpT: 10, thumpF: 380, refl: 0.38, reflMs: 8, mech: 0.06, mechF: 1.0, drive: 1.8 },
  ak: { gain: 1.05, len: 0.28, blast: 1, Tp: 1.25, b: 1.0, crack: 0.5, crackMs: 0.35, noise: 0.5, noiseT: 5, nLo: 250, nHi: 7500, thump: 0.26, thumpT: 12, thumpF: 330, refl: 0.4, reflMs: 8, mech: 0.08, mechF: 0.85, drive: 1.9 },
  bullpup: { gain: 0.95, len: 0.25, blast: 1, Tp: 0.9, b: 1.0, crack: 0.6, crackMs: 0.3, noise: 0.4, noiseT: 3.5, nLo: 320, nHi: 9500, thump: 0.2, thumpT: 9, thumpF: 400, refl: 0.38, reflMs: 8, mech: 0.05, mechF: 1.1, drive: 1.8 },
  battle: { gain: 1.15, len: 0.3, blast: 1, Tp: 1.45, b: 1.0, crack: 0.65, crackMs: 0.4, noise: 0.55, noiseT: 6, nLo: 220, nHi: 7000, thump: 0.3, thumpT: 14, thumpF: 300, refl: 0.42, reflMs: 8, mech: 0.08, mechF: 0.9, drive: 2.0 },
  lmg: { gain: 1.0, len: 0.25, blast: 1, Tp: 1.05, b: 1.0, crack: 0.55, crackMs: 0.3, noise: 0.5, noiseT: 4.5, nLo: 280, nHi: 8500, thump: 0.24, thumpT: 10, thumpF: 360, refl: 0.4, reflMs: 8, mech: 0.1, mechF: 0.95, drive: 1.9 },
  minigun: { gain: 0.66, len: 0.17, blast: 1, Tp: 1.3, b: 1.0, crack: 0.5, crackMs: 0.35, noise: 0.5, noiseT: 5, nLo: 200, nHi: 6500, thump: 0.42, thumpT: 15, thumpF: 230, refl: 0.3, reflMs: 8, mech: 0.05, mechF: 0.9, drive: 2.1 },
  sd: { gain: 0.46, len: 0.16, blast: 0.24, Tp: 1.4, b: 1.0, crack: 0.34, crackMs: 0.3, noise: 0.34, noiseT: 9, nLo: 180, nHi: 2800, thump: 0.12, thumpT: 9, thumpF: 240, refl: 0.16, reflMs: 7, mech: 0.2, mechF: 1.0, drive: 1.3 },   // Schalldämpfer: nur der Überschallknall und das Rauschen bleiben
  sdu: { gain: 0.4, len: 0.15, blast: 0.16, Tp: 1.6, b: 1.0, crack: 0, crackMs: 0.3, noise: 0.36, noiseT: 10, nLo: 160, nHi: 2200, thump: 0.12, thumpT: 10, thumpF: 210, refl: 0.12, reflMs: 7, mech: 0.3, mechF: 0.9, drive: 1.2 },   // Unterschall: ein dumpfes Husten und der Verschluss
  smg: { gain: 0.8, len: 0.2, blast: 1, Tp: 0.7, b: 1.0, crack: 0.1, crackMs: 0.2, noise: 0.35, noiseT: 2.5, nLo: 400, nHi: 8000, thump: 0.18, thumpT: 7, thumpF: 450, refl: 0.35, reflMs: 8, mech: 0.12, mechF: 1.25, drive: 1.6 },
  dmr: { gain: 0.6, len: 0.25, blast: 0.3, Tp: 1.6, b: 1.0, crack: 0.75, crackMs: 0.4, noise: 0.15, noiseT: 6, nLo: 200, nHi: 3000, thump: 0.2, thumpT: 12, thumpF: 300, refl: 0.3, reflMs: 8, mech: 0.25, mechF: 1.0, drive: 1.4 },
  sniper: { gain: 1.3, len: 0.32, blast: 1, Tp: 1.9, b: 1.0, crack: 0.7, crackMs: 0.5, noise: 0.6, noiseT: 8, nLo: 180, nHi: 7000, thump: 0.32, thumpT: 18, thumpF: 260, refl: 0.42, reflMs: 8, mech: 0.03, mechF: 0.8, drive: 2.1 },
  amr: { gain: 1.5, len: 0.38, blast: 1, Tp: 3.0, b: 1.0, crack: 0.7, crackMs: 0.65, noise: 0.7, noiseT: 12, nLo: 120, nHi: 6000, thump: 0.38, thumpT: 25, thumpF: 200, refl: 0.45, reflMs: 8, mech: 0.03, mechF: 0.7, drive: 2.2 },
  shotgun: { gain: 1.42, len: 0.36, blast: 1, Tp: 2.8, b: 1.0, crack: 0.22, crackMs: 0.55, noise: 0.62, noiseT: 11, nLo: 120, nHi: 6000, thump: 0.44, thumpT: 26, thumpF: 185, refl: 0.45, reflMs: 8, mech: 0.03, mechF: 0.8, drive: 2.15 },
  pistol: { gain: 0.85, len: 0.18, blast: 1, Tp: 0.65, b: 1.0, crack: 0.08, crackMs: 0.2, noise: 0.4, noiseT: 2.5, nLo: 500, nHi: 10000, thump: 0.15, thumpT: 6, thumpF: 500, refl: 0.35, reflMs: 7, mech: 0.08, mechF: 1.5, drive: 1.7 },
  revolver: { gain: 1.05, len: 0.22, blast: 1, Tp: 0.9, b: 1.0, crack: 0.2, crackMs: 0.25, noise: 0.55, noiseT: 3.5, nLo: 400, nHi: 11000, thump: 0.2, thumpT: 8, thumpF: 420, refl: 0.38, reflMs: 7, mech: 0.02, mechF: 1.0, drive: 1.9 },
};
// Ältere Klangtypen (Waffendaten.sound) auf Profile abbilden
export const SOUND_TO_PROFILE = { rifle: 'rifle', smg: 'smg', heavy: 'battle', sniper: 'sniper', shotgun: 'shotgun', pistol: 'pistol', suppressed: 'dmr' };

/** Einpoliger Tiefpass/Hochpass auf ein Array (in place) */
function onePole(a, sr, fc, high = false) {
  const k = 1 - Math.exp(-2 * Math.PI * fc / sr); let y = 0;
  for (let i = 0; i < a.length; i++) { y += k * (a[i] - y); a[i] = high ? a[i] - y : y; }
  return a;
}
/** Resonator (Zweipol-Bandpass) für Metallklang ohne Klingeln: f Mittenfrequenz, Q Güte (klein = kurz, kein Ton) */
function resonate(x, sr, f, Q) {
  const w = 2 * Math.PI * f / sr, r = Math.exp(-Math.PI * (f / Q) / sr), c1 = 2 * r * Math.cos(w), c2 = -r * r, g = 1 - r;
  const out = new Float32Array(x.length); let y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const y = g * x[i] + c1 * y1 + c2 * y2; out[i] = y; y2 = y1; y1 = y; }
  return out;
}

/** Ein Schuss (mono) als Float32Array: der direkte Schall an der Position des Schützen, ohne Raumhall */
export function synthShot(sr, P, seed) {
  const len = Math.floor(sr * P.len), out = new Float32Array(len), R = rng(seed + 1);
  const Tp = P.Tp / 1000 * (1 + R() * 0.12), b = P.b * (1 + R() * 0.05);   // Schuss-zu-Schuss-Streuung (gemessen: deutlich)
  // 1) Mündungsknall: Friedlander-Welle p(t) = (1 - t/Tp)·exp(-b·t/Tp), Anstieg in einem Abtastschritt
  const dry = new Float32Array(len);
  for (let i = 0; i < len; i++) { const t = i / sr; dry[i] = P.blast * (1 - t / Tp) * Math.exp(-b * t / Tp); if (t > Tp * 12) break; }
  // feine Schwankungen im Puls (Turbulenz an der Mündung, nur in den ersten ms)
  for (let i = 0; i < len; i++) { const t = i / sr; if (t > 0.004) break; dry[i] += P.blast * 0.18 * R() * Math.exp(-t / 0.0008); }
  // 2) Gasturbulenz: breitbandiges Rauschen, wenige ms
  const nz = new Float32Array(len);
  for (let i = 0; i < len; i++) { const t = i / sr; nz[i] = R() * (1 - Math.exp(-t / 0.00008)) * Math.exp(-t / (P.noiseT / 1000)); }
  onePole(nz, sr, P.nHi); onePole(nz, sr, P.nLo, true);
  // 3) tiefer Druckstoß als gefiltertes Rauschen (nicht periodisch -> keine Tonhöhe)
  const th = new Float32Array(len);
  for (let i = 0; i < len; i++) { const t = i / sr; th[i] = R() * (1 - Math.exp(-t / 0.0006)) * Math.exp(-t / (P.thumpT / 1000)); }
  onePole(th, sr, P.thumpF); onePole(th, sr, P.thumpF); onePole(th, sr, P.thumpF * 0.4, true); onePole(th, sr, P.thumpF * 0.4, true);   // Band um das gemessene Energiemaximum
  // 4) Metall des Verschlusses: kurzer Rauschimpuls durch breite Resonanzen
  const mk = new Float32Array(len), m0 = Math.floor(sr * (0.004 + Math.abs(R()) * 0.004));
  for (let i = 0; i < Math.floor(sr * 0.003) && m0 + i < len; i++) mk[m0 + i] = R() * Math.exp(-i / (sr * 0.0008));
  const mr = [resonate(mk, sr, 1700 * P.mechF, 5), resonate(mk, sr, 3100 * P.mechF, 6), resonate(mk, sr, 5200 * P.mechF, 7)];
  // Pegel der Schichten über ihren Effektivwert angleichen
  const norm = (a) => { let e = 0; for (const v of a) e = Math.max(e, Math.abs(v)); return e || 1; };
  const kn = P.noise / norm(nz), kt = P.thump / norm(th), km = P.mech / Math.max(norm(mr[0]), norm(mr[1]), norm(mr[2]));
  for (let i = 0; i < len; i++) out[i] = dry[i] + nz[i] * kn + th[i] * kt + (mr[0][i] + mr[1][i] * 0.7 + mr[2][i] * 0.5) * km;
  // 5) Überschallknall (N-Welle) des Geschosses
  const cl = Math.max(2, Math.floor(sr * P.crackMs / 1000));
  if (P.crack) for (let i = 0; i < cl; i++) out[i] += P.crack * (1 - 2 * i / cl);
  // 6) nur die Bodenreflexion (wenige ms später, etwas dumpfer) – keine weiteren Reflexionen, kein Hall
  const src = out.slice();
  for (const [ms, amp, fc] of [[P.reflMs * (1 + R() * 0.15), P.refl, 6000]]) {
    const d = Math.floor(sr * ms / 1000), tmp = onePole(src.slice(), sr, fc);
    for (let i = 0; i + d < len; i++) out[i + d] += tmp[i] * amp;
  }
  onePole(out, sr, 70, true);   // Fernfeld: Über- und Unterdruck gleichen sich aus (kein Gleichanteil)
  return finish(out, sr, P.drive);
}

/** Sättigung (wie übersteuerte Aufnahmen: Spitze wird rund, Pegel wirkt lauter), Normalisierung, Ausblenden */
function finish(out, sr, drive = 1.5) {
  let peak = 0; const td = Math.tanh(drive);
  for (let i = 0; i < out.length; i++) { out[i] = Math.tanh(out[i] * drive) / td; peak = Math.max(peak, Math.abs(out[i])); }
  const k = 0.95 / (peak || 1), fade = Math.floor(sr * 0.012);
  for (let i = 0; i < out.length; i++) out[i] *= k * (i > out.length - fade ? (out.length - i) / fade : 1);
  return out;
}

/** Mechanische Geräusche, alle aus Rauschimpulsen durch breite Resonanzen (Metall klackt, klingelt aber nicht):
 *  'clack' (Metall auf Metall), 'click', 'slide' (Metall gleitet), 'thunk' (Magazin sitzt), 'brass' (Hülse auf dem Boden),
 *  'shell' (Patrone in die Flinte), 'crack' (vorbeifliegendes Überschallgeschoss) */
export function synthMech(sr, kind, seed, f = 1) {
  const R = rng(seed + 7);
  const L = { clack: 0.08, click: 0.03, slide: 0.18, thunk: 0.1, brass: 0.25, shell: 0.14, crack: 0.04, spring: 0.05 }[kind] || 0.08;
  const len = Math.floor(sr * L), out = new Float32Array(len);
  const exc = (t0, dur, amp, dec = 0.3) => { const a = new Float32Array(len), i0 = Math.floor(t0 * sr), n = Math.floor(dur * sr); for (let i = 0; i < n && i0 + i < len; i++) a[i0 + i] = R() * amp * Math.exp(-i / (n * dec)); return a; };
  const add = (a, k = 1) => { for (let i = 0; i < len; i++) out[i] += a[i] * k; };
  if (kind === 'clack') {
    const e = exc(0, 0.004, 1);
    add(e, 0.5); add(resonate(e, sr, 1300 * f, 4), 2.2); add(resonate(e, sr, 2700 * f, 5), 1.8); add(resonate(e, sr, 4600 * f, 6), 1.2);
  } else if (kind === 'click') {
    const e = exc(0, 0.0015, 1); add(onePole(e.slice(), sr, 2500, true), 0.8); add(resonate(e, sr, 5800 * f, 6), 1.4);
  } else if (kind === 'slide') {
    const n = new Float32Array(len);
    for (let i = 0; i < len; i++) { const t = i / sr, rough = 0.55 + 0.45 * Math.abs(R()); n[i] = R() * rough * Math.sin(Math.PI * Math.min(1, t / (L * 0.9))); }
    add(onePole(onePole(n, sr, 5200 * f), sr, 1400 * f, true), 0.8);
    const e = exc(L * 0.86, 0.003, 0.8); add(resonate(e, sr, 2400 * f, 5), 1.5);
  } else if (kind === 'thunk') {
    const e = exc(0, 0.008, 1); add(onePole(e.slice(), sr, 900 * f), 1.2); add(resonate(e, sr, 420 * f, 3), 2.0); add(resonate(e, sr, 1900 * f, 4), 0.8);
  } else if (kind === 'brass') {   // Messinghülse: hell, aber kurz; zwei Aufpraller
    for (const [t0, a] of [[0, 1], [0.08 + Math.abs(R()) * 0.04, 0.45]]) { const e = exc(t0, 0.002, a); add(resonate(e, sr, 4300 * f, 14), 1.2); add(resonate(e, sr, 7600 * f, 12), 0.8); }
  } else if (kind === 'shell') {
    const e = exc(0, 0.01, 1); add(onePole(e.slice(), sr, 1200), 1.0); add(resonate(e, sr, 600, 3), 1.2);
    const e2 = exc(0.075, 0.002, 0.8); add(resonate(e2, sr, 3800, 6), 1.4);
  } else if (kind === 'crack') {   // N-Welle eines vorbeifliegenden Überschallgeschosses
    const cl = Math.floor(sr * 0.0004); for (let i = 0; i < cl; i++) out[i] += 1.6 * (1 - 2 * i / cl);
    add(onePole(exc(0.0004, 0.015, 0.3), sr, 3000, true), 1);
  } else if (kind === 'spring') {   // Pufferfeder: nur ein kurzes, leises Schnarren
    const e = exc(0, 0.03, 0.4, 0.5); add(onePole(e, sr, 1800, true), 0.6);
  }
  return finish(out, sr, 1.3);
}

/** Raumimpulsantwort (Stereo) für den Faltungshall. E: Umgebungsbeschreibung */
export const ENVIRONMENTS = {
  // offenes Gelände mit Hügeln: rollendes Echo
  open: { len: 3.2, tau: 0.65, pre: 0.008, f0: 4200, f1: 550, dark: 0.12, diffuse: 0.4, early: [[6, 0.55], [14, 0.25], [23, 0.2], [38, 0.15], [61, 0.12], [95, 0.1]], echoes: [[0.32, 0.38, 0.25], [0.58, 0.3, 0.35], [0.95, 0.22, 0.5], [1.45, 0.15, 0.7], [2.1, 0.08, 0.8]] },
  // Wald: dunkler, diffuser, kurze Echos verschwimmen im Laub
  forest: { len: 2.6, tau: 0.5, pre: 0.006, f0: 3200, f1: 500, dark: 0.1, diffuse: 0.6, early: [[5, 0.4], [9, 0.3], [13, 0.28], [19, 0.24], [27, 0.2], [36, 0.18], [48, 0.15]], echoes: [[0.4, 0.25, 0.5], [0.9, 0.18, 0.7]] },
  // Hafen: Container und Hallen werfen viele harte Echos zurück
  harbor: { len: 3.0, tau: 0.65, pre: 0.006, f0: 5000, f1: 700, dark: 0.15, diffuse: 0.4, early: [[8, 0.45], [17, 0.4], [29, 0.35], [44, 0.3], [70, 0.28], [110, 0.25], [160, 0.2]], echoes: [[0.25, 0.35, 0.15], [0.5, 0.3, 0.25], [0.85, 0.2, 0.4]] },
  // Wüste: trocken, wenige ferne Reflexionen
  desert: { len: 2.4, tau: 0.4, pre: 0.008, f0: 5000, f1: 800, dark: 0.15, diffuse: 0.35, early: [[7, 0.5], [90, 0.18]], echoes: [[0.42, 0.25, 0.25], [1.1, 0.15, 0.5]] },
  // Innenraum: dichte, frühe Reflexionen, kurzer heller Hall
  indoor: { len: 1.2, tau: 0.28, pre: 0.002, f0: 7000, f1: 1800, dark: 0.12, diffuse: 0.9, early: [[2, 0.6], [4, 0.5], [6.5, 0.45], [9, 0.4], [12, 0.35], [15, 0.3], [19, 0.28], [24, 0.25], [31, 0.2]], echoes: [] },
};
export const MAP_ENV = { village: 'open', range: 'indoor', buero: 'indoor', insel: 'open', forest: 'forest', harbor: 'harbor', desert: 'desert', provinz: 'desert', herbsttal: 'open' };

export function synthIR(sr, E, seed = 3) {
  const len = Math.floor(sr * E.len), L = new Float32Array(len), Rr = new Float32Array(len), R = rng(seed);
  let l1 = 0, l2 = 0, r1 = 0, r2 = 0;
  for (let i = 0; i < len; i++) {   // diffuser Nachhall, hohe Frequenzen klingen schneller ab
    const t = i / sr, fc = E.f1 + (E.f0 - E.f1) * Math.exp(-t / E.dark), a = 1 - Math.exp(-2 * Math.PI * fc / sr);
    l1 += a * (R() - l1); l2 += a * (l1 - l2); r1 += a * (R() - r1); r2 += a * (r1 - r2);
    const env = Math.exp(-t / E.tau) * (1 - Math.exp(-t / E.pre)) * E.diffuse * 2.5;
    L[i] += l2 * env; Rr[i] += r2 * env;
  }
  for (const [ms, amp] of E.early) {   // frühe Reflexionen (Boden, Wände)
    const i = Math.floor(ms / 1000 * sr), pan = R() * 0.6, j = i + Math.floor(Math.abs(R()) * sr * 0.0006);
    if (j < len) { L[i] += amp * (1 - pan); Rr[j] += amp * (1 + pan); }
  }
  for (const [s, amp, w] of E.echoes) {   // ferne Echos (Hügel, Häuserfronten): verschmierte, dumpfe Wiederholungen
    const i0 = Math.floor(s * sr), n = Math.floor(w * sr), pan = R() * 0.7, a = 1 - Math.exp(-2 * Math.PI * 1300 / sr);
    let e1 = 0, e2 = 0;
    for (let i = 0; i < n && i0 + i < len; i++) { const t = i / n; e1 += a * (R() - e1); e2 += a * (e1 - e2); const v = e2 * 3.2 * amp * Math.sin(Math.PI * t) ** 2 * Math.exp(-t * 1.5); L[i0 + i] += v * (1 - pan); Rr[i0 + i] += v * (1 + pan); }
  }
  let en = 0; for (let i = 0; i < len; i++) en += L[i] * L[i] + Rr[i] * Rr[i];
  const k = 1 / Math.sqrt(en / 2 || 1) * 0.9;
  for (let i = 0; i < len; i++) { L[i] *= k; Rr[i] *= k; }
  return [L, Rr];
}
