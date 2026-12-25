// Entwickler-Werkzeug: Bildrate messen. Auf einer Testkarte:  const F = await import('/tools/fpsmessung.js'); await F.measure(14, 10)
// leer = Bildrate derselben Seite, während das Spiel nicht zeichnet (Kontrolle: unter ~58 drosselt der Browser und die Messung ist wertlos)
const G = window.G;
const run = (ms) => new Promise((res) => { const t = []; let l = performance.now(); const e = l + ms, f = (n) => { t.push(n - l); l = n; n < e ? requestAnimationFrame(f) : res(t.slice(1)); }; requestAnimationFrame(f); });
const fps = (t) => +(1000 * t.length / t.reduce((a, b) => a + b, 0)).toFixed(1);
export async function empty() { const r = G.post.render; G.post.render = () => {}; G.paused = true; const t = await run(1500); G.post.render = r; return fps(t); }
export async function measure(settle = 14, sec = 10) {
  const merk = localStorage.getItem('stahlregen-settings'), leer = await empty(); G.testMode = false; G.settings.dynres = true;
  const iv = setInterval(() => { G.player.s.health = 100; G.paused = false; }, 100); await new Promise((r) => setTimeout(r, settle * 1000));
  const t = await run(sec * 1000); clearInterval(iv); G.paused = true; G.testMode = true; if (merk) localStorage.setItem('stahlregen-settings', merk);   // Messung darf die Einstellungen des Spielers nicht verändern
  const leer2 = await empty(); t.sort((a, b) => a - b);
  return JSON.stringify({ leer, leer2, fps: fps(t), p99: +t[Math.floor(t.length * 0.99)].toFixed(1), max: +t[t.length - 1].toFixed(1), k: +G.dyn.k.toFixed(2), q: G.settings.quality, vis: document.visibilityState, fehler: window.__errors.length });
}
