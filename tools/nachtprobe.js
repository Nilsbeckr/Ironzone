// Misst, wie lange altes Licht im Bild stehen bleibt. Im laufenden Spiel (Karte bei Nacht) in der Konsole:
//   const N = await import('/tools/nachtprobe.js'); await N.nachleuchten()          Lampe aus: wie viele Bilder leuchtet sie nach?
//   await N.nachleuchten({ art: 'schwenk', grad: 45 })                               schneller Schwenk: bleibt an der alten Stelle Licht stehen?
//   N.helligkeit()                                                                   Helligkeit des Bildes (0–255) ohne und mit Lampe
// Verglichen wird jedes Bild mit dem Bild, das sich nach langer Ruhe ergibt.
const B = 192, H = 108, C = document.createElement('canvas'); C.width = B; C.height = H; const X = C.getContext('2d', { willReadFrequently: true });
const G = () => window.G;
/** aktuelles Bild als Helligkeiten (0–255), verkleinert */
function lies() {
  X.imageSmoothingQuality = 'high'; X.drawImage(G().renderer.domElement, 0, 0, B, H); const d = X.getImageData(0, 0, B, H).data, L = new Float32Array(B * H); for (let i = 0; i < L.length; i++) L[i] = d[i * 4] * 0.2126 + d[i * 4 + 1] * 0.7152 + d[i * 4 + 2] * 0.0722; return L;
}
const mittel = (L) => L.reduce((a, b) => a + b, 0) / L.length, viel = (L, q) => Float32Array.from(L).sort()[Math.floor(L.length * q)];
const pause = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
async function lauf(n, dt, vor) { for (let i = 0; i < n; i++) { if (vor) vor(i); G().debugStep(1, dt); if (i % 6 === 5) await pause(); } }

export async function nachleuchten({ art = 'aus', dt = 1 / 60, n = 48, grad = 45, bilder = 3 } = {}) {
  const g = G(), P = g.player, F = g.flashlight; g.paused = false; if (F && !F.on) F.on = true; await lauf(90, dt); const y0 = P.yaw, licht = lies(), K = [];
  const los = (i) => { if (art === 'aus') { if (i === 0) F.on = false; } else P.yaw = y0 + Math.min(1, (i + 1) / bilder) * grad * Math.PI / 180; };
  for (let i = 0; i < n; i++) { los(i); g.debugStep(1, dt); K.push(lies()); }
  await lauf(150, dt); g.debugStep(1, dt); const ruhe = lies(); if (art === 'aus') F.on = true; else P.yaw = y0; await lauf(40, dt);
  const aus = K.map((L) => { let s = 0, m = 0, w = 0; for (let i = 0; i < L.length; i++) { const d = L[i] - ruhe[i]; if (d > 0) { s += d; if (d > m) m = d; } else w -= d; } return { hell: +(s / L.length).toFixed(2), spitze: +m.toFixed(0), dunkel: +(w / L.length).toFixed(2) }; });
  const zahl = [0, 1, 2, 3, 5, 8, 12, 18, 26, 36, 47].filter((i) => i < n); return { art, dt: +dt.toFixed(4), vorher: +mittel(licht).toFixed(1), ruhe: +mittel(ruhe).toFixed(1), folge: Object.fromEntries(zahl.map((i) => [i + 1, [aus[i].hell, aus[i].spitze, aus[i].dunkel]])) };   // je Bild: zu hell im Mittel, hellster Punkt darüber, zu dunkel im Mittel
}
export async function helligkeit() {
  const g = G(), F = g.flashlight, an = F && F.on, werte = (L) => ({ mittel: +mittel(L).toFixed(1), median: +viel(L, 0.5).toFixed(1), hell95: +viel(L, 0.95).toFixed(1), dunkel5: +viel(L, 0.05).toFixed(1) }); g.paused = false; const A = {};
  if (F) F.on = false; await lauf(120, 1 / 60); g.debugStep(1, 1 / 60); A.ohneLampe = werte(lies()); if (F) { F.on = true; await lauf(120, 1 / 60); g.debugStep(1, 1 / 60); A.mitLampe = werte(lies()); F.on = an; } return A;
}
