// Entwickler-Werkzeug: echte GPU-Zeit je Nachbearbeitungsschritt (Timer-Queries), unabhängig von Bildrate und Drosselung des Browsers.
// const P = await import('/tools/gpuprofil.js'); await P.profile({ pr: 2 })          -> { Schritt: ms, …, total }
// await P.profile({ pr: 2, hide: (o) => o.userData.isGrass })                         -> dasselbe mit ausgeblendeten Objekten
// shadows: false -> Szenendurchgang ohne Neuberechnung der Schattenkarte (Differenz = Schattenkosten)
const G = window.G;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function profile({ pr = null, frames = 24, hide = null, shadows = true } = {}) {
  const r = G.renderer, gl = r.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return 'keine Timer-Queries';
  const pr0 = r.getPixelRatio();
  if (pr) { r.setPixelRatio(pr); r.setSize(innerWidth, innerHeight); G.post.setSize(innerWidth, innerHeight); }
  const hidden = []; if (hide) G.scene.traverse((o) => { if (o.visible && hide(o)) { o.visible = false; hidden.push(o); } });
  const passes = G.post.composer.passes, orig = passes.map((p) => p.render), pending = [], sums = {}, cnt = {};
  const name = (p, i) => p.constructor.name + (p.constructor.name === 'ShaderPass' ? i : '');
  const sm = r.shadowMap;
  passes.forEach((p, i) => { p.render = function (...a) { if (!p.enabled) return; if (i === 0) sm.needsUpdate = shadows; const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); orig[i].apply(this, a); gl.endQuery(ext.TIME_ELAPSED_EXT); pending.push([name(p, i), q]); }; });
  const t0 = G.timeScale; G.timeScale = 0;
  try {
    for (let f = 0; f < frames; f++) {
      G.debugStep(0, 1 / 60);
      await wait(4);
      for (let i = pending.length - 1; i >= 0; i--) { const [n, q] = pending[i]; if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { if (f > 4 && !gl.getParameter(ext.GPU_DISJOINT_EXT)) { sums[n] = (sums[n] || 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; cnt[n] = (cnt[n] || 0) + 1; } gl.deleteQuery(q); pending.splice(i, 1); } }
    }
    await wait(60);
    for (const [n, q] of pending) { if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { sums[n] = (sums[n] || 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; cnt[n] = (cnt[n] || 0) + 1; } gl.deleteQuery(q); }
  } finally {
    passes.forEach((p, i) => { p.render = orig[i]; }); for (const o of hidden) o.visible = true; G.timeScale = t0;
    if (pr) { r.setPixelRatio(pr0); r.setSize(innerWidth, innerHeight); G.post.setSize(innerWidth, innerHeight); }
  }
  const out = {}; let tot = 0; for (const n in sums) { out[n] = +(sums[n] / cnt[n]).toFixed(2); tot += sums[n] / cnt[n]; }
  out.total = +tot.toFixed(2); out.px = Math.round(innerWidth * (pr || pr0)) + 'x' + Math.round(innerHeight * (pr || pr0));
  return out;
}

/** Kosten einzelner Objektgruppen im Szenendurchgang (Differenz bei ausgeblendeter Gruppe) */
export async function groups(sets, opt = {}) {
  const base = await profile(opt), out = { base: base.ScenePass };
  for (const [n, f] of Object.entries(sets)) { const p = await profile({ ...opt, hide: f }); out[n] = +(base.ScenePass - p.ScenePass).toFixed(2); }
  return out;
}

/** Durchsatz (verlässlicher als Timer-Queries unter ANGLE/Metal): n Bilder nur rendern, ein readPixels am Ende. ms je Bild. */
export function tp(n = 40, pr = null) {
  // pr = interne Pixeldichte der Szene (die Ausgabe bleibt in Bildschirmauflösung, siehe post.js/resize)
  const r = G.renderer, gl = r.getContext(), px = new Uint8Array(4), pr0 = G.post.ipr;
  if (pr) { G.post.ipr = Math.min(pr, r.getPixelRatio()); G.post.setSize(innerWidth, innerHeight); }
  const sync = () => { r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  const t0s = G.timeScale; G.timeScale = 0;
  // G.frame weiterzählen wie im echten Spiel (die Sonnenschatten werden nur jedes zweite Bild neu berechnet)
  for (let i = 0; i < 6; i++) { G.frame++; G.debugStep(0, 1 / 60); } sync();
  const res = []; for (let k = 0; k < 3; k++) { const a = performance.now(); for (let i = 0; i < n; i++) { G.frame++; G.debugStep(0, 1 / 60); } sync(); res.push((performance.now() - a) / n); }
  G.timeScale = t0s; if (pr) { G.post.ipr = pr0; G.post.setSize(innerWidth, innerHeight); }
  res.sort((a, b) => a - b); return +res[1].toFixed(2);
}
/** A/B: Kosten je Schalter (on/off-Funktionspaare) als Differenz zum Grundwert */
export function ab(toggles, pr = 2, n = 40) {
  const out = { base: tp(n, pr) };
  for (const [k, [off, on]] of Object.entries(toggles)) { off(); try { out[k] = +(out.base - tp(n, pr)).toFixed(2); } finally { on(); } }
  out.base2 = tp(n, pr); return out;
}
