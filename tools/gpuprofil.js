// Entwickler-Werkzeug: Was kostet wie viel? Gemessen wird der Durchsatz: viele Bilder rechnen, am Ende auf die Grafikkarte warten, einmal mit und einmal ohne den Teil.
// (Zeitmarken der Grafikkarte sind unter ANGLE/Metal unzuverlässig.)
// const P = await import('/tools/gpuprofil.js');
//   P.tp()                                                   -> ms je Bild
//   P.schritte()                                             -> { Schritt der Bildkette: ms, … }   (src/core/bild.js, Schattenstufen)
//   P.gruppen()                                              -> { Teil der Welt: ms, … }           (oder eigene Gruppen: { name: (o) => … })
const G = window.G;

/** Kosten je Schritt der Bildkette und der Schattenaufnahmen */
export function schritte(n = 24) {
  const P = G.post, S = G.schatten, T = {};
  for (const k of ['tiefPass', 'aoPass', 'aoGlatt', 'zeit', 'klein', 'gross', 'messen', 'dev']) if (P[k]) { let alt; T[k] = [() => { alt = P[k].rechne; P[k].rechne = () => {}; }, () => { P[k].rechne = alt; }]; }
  if (P.dunst) T.dunst = [() => { P.dunstAus = true; }, () => { P.dunstAus = false; }];
  if (S && S.an) { let alt; T.schattenkarten = [() => { alt = S.folge; S.folge = function (...a) { alt.apply(this, a); this.faellig.length = 0; }; }, () => { S.folge = alt; }]; T.schattenlesen = [() => { S.an = false; }, () => { S.an = true; }]; }
  return ab(T, null, n);
}

/** Kosten je Vollbildschritt, verlässlicher als Weglassen: jeden Schritt m-mal zusätzlich rechnen lassen und den Mehraufwand teilen (nichts wird ausgelassen, also wartet die Messung immer auf alles).
 *  schritt: { name: Schritt-Objekt } – ohne Angabe alle Schritte von Bildkette, indirektem Licht und Lichtschächten */
export async function mehrfach(n = 10, m = 6, L = null) {
  const T = {}; if (!L) { L = {}; for (const [w, o] of [['', G.post], ['gi_', G.indirekt], ['dunst_', G.post.dunst]]) for (const k in o || {}) if (o[k] && o[k].rechne && o[k].m) L[w + k] = o[k]; }
  const { Schritt } = await import('../src/core/bild.js'), THREE = await import('three'), zwei = new THREE.WebGLRenderTarget(1, 1), leer = new Schritt('void main() { aus = vec4( 0.0 ); }');
  const aus = { base: tp(n) }; for (const [k, s] of Object.entries(L)) { const alt = s.rechne; let r = 0; s.rechne = function (...a) { r++; for (let i = 0; i <= m; i++) { alt.apply(this, a); if (i < m) leer.rechne(a[0], zwei); } };   // dazwischen ein anderes Ziel: sonst zeichnet die Grafikkarte von übereinanderliegenden Vollbildern nur das letzte
    r = 0; const t = tp(n); delete s.rechne; if (r) aus[k] = +((t - aus.base) / m).toFixed(3); } aus.base2 = tp(n); return aus;
}

/** Kosten einzelner Objektgruppen (Differenz bei ausgeblendeter Gruppe, samt ihrem Schatten) */
export function gruppen(L = null, n = 24) {
  const stoff = (o) => (Array.isArray(o.material) ? o.material[0] : o.material), key = (o) => { try { return stoff(o)?.customProgramCacheKey?.() || ''; } catch { return ''; } };
  L = L || { gras: (o) => o.isInstancedMesh && key(o).startsWith('grass'), laub: (o) => o.isMesh && key(o).startsWith('flora-leaf'), rinde: (o) => o.isMesh && key(o).startsWith('flora-bark'), boden: (o) => o.isMesh && key(o).endsWith('-terrain'), bauten: (o) => o.isMesh && key(o).startsWith('surf') && !key(o).endsWith('-terrain'), figuren: (o) => o.isSkinnedMesh, himmel: (o) => o === G.atmo?.sky };
  const T = {}; for (const [k, f] of Object.entries(L)) { let weg = []; T[k] = [() => { weg = []; G.scene.traverse((o) => { if (o.isObject3D && (o.isMesh || o.isInstancedMesh) && f(o)) { weg.push([o, o.layers.mask]); o.layers.mask = 0; } }); }, () => { for (const [o, m] of weg) o.layers.mask = m; }]; }
  return ab(T, null, n);
}

/** Durchsatz (verlässlicher als Timer-Queries unter ANGLE/Metal): n Bilder nur rendern, ein readPixels am Ende. ms je Bild. */
export function tp(n = 40, pr = null) {
  // pr = interne Pixeldichte der Szene (die Ausgabe bleibt in Bildschirmauflösung, siehe bild.js/resize)
  const r = G.renderer, gl = r.getContext(), px = new Uint8Array(4), pr0 = G.post.ipr;
  if (pr) { G.post.ipr = Math.min(pr, r.getPixelRatio()); G.post.setSize(innerWidth, innerHeight); }
  const sync = () => { r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const t0s = G.timeScale; G.timeScale = 0;
  // G.frame weiterzählen wie im echten Spiel
  for (let i = 0; i < 6; i++) { G.frame++; G.debugStep(0, 1 / 60); } sync();
  const res = []; for (let k = 0; k < 3; k++) { const a = performance.now(); for (let i = 0; i < n; i++) { G.frame++; G.debugStep(0, 1 / 60); } sync(); res.push((performance.now() - a) / n); }
  G.timeScale = t0s; if (pr) { G.post.ipr = pr0; G.post.setSize(innerWidth, innerHeight); }
  res.sort((a, b) => a - b); return +res[1].toFixed(2);
}
/** A/B: Kosten je Schalter (on/off-Funktionspaare) als Differenz zum Grundwert */
export function ab(toggles, pr = null, n = 40) {
  const out = { base: tp(n, pr) };
  for (const [k, [off, on]] of Object.entries(toggles)) { off(); try { out[k] = +(out.base - tp(n, pr)).toFixed(2); } finally { on(); } }
  out.base2 = tp(n, pr); return out;
}
