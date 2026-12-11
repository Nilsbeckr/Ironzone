// Entwickler-Werkzeug: Grafikzeit je Bild bei fester Auflösung und Kamera, unabhängig von der Bildrate des Browsers (erzwingt das Ende der GPU-Arbeit per readPixels).
// const Z = await import('/tools/gpuzeit.js'); Z.time([[x, z, Blick-x, Blick-z], …])
const G = window.G;
export function time(views, n = 40) {
  G.paused = true; G.testMode = true; const r = G.renderer, gl = r.getContext(), px = new Uint8Array(4), cam = G.camera, out = []; r.setPixelRatio(1.25); r.setSize(innerWidth, innerHeight); G.post.setSize(innerWidth, innerHeight); G.player.vmRoot.visible = false;
  const sync = () => { r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  for (const [x, z, lx, lz] of views) {
    const y = G.terrain.heightAt(x, z) + 1.7; const set = () => { cam.position.set(x, y, z); cam.lookAt(lx, y, lz); cam.updateMatrixWorld(); };
    const t = []; for (let i = 0; i < n + 15; i++) { set(); const a = performance.now(); G.debugStep(0, 1 / 60); sync(); if (i >= 15) t.push(performance.now() - a); }
    t.sort((a, b) => a - b); out.push(+t[n >> 1].toFixed(2));
  }
  return out;
}
