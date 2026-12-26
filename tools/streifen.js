// Filmstreifen: mehrere Bilder einer Bewegung nebeneinander in einem Foto (Schwenk, Laufen, Nachladen …). Im laufenden Spiel mit ?pruefung=warte in der Konsole:
//   const S = await import('/tools/streifen.js');
//   await S.streifen('schwenk', { nimm: [1, 2, 3, 5, 9, 20], vor: (i) => { G.player.yaw = y0 + Math.min(1, (i + 1) / 4) }, B: 640, spalten: 3 })
// nimm: nach welchen Schritten fotografiert wird; vor(i): vor jedem Schritt; nach(i): nach dem Rechnen, vor dem Foto (z. B. Kamera setzen); aus: Ausschnitt [x, y, b, h] in Anteilen
const pause = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
export async function streifen(name, { nimm = [1, 2, 3, 4, 6, 8, 12, 18], vor = null, dt = 1 / 60, B = 480, spalten = 4, aus = [0, 0, 1, 1], q = 0.9, schrift = null } = {}) {
  const g = window.G, s = g.renderer.domElement, H = Math.round(B * (aus[3] * s.height) / (aus[2] * s.width)), Z = Math.ceil(nimm.length / spalten), c = document.createElement('canvas'); c.width = B * spalten; c.height = H * Z; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; g.paused = false;
  const n = Math.max(...nimm); for (let i = 0; i < n; i++) {
    if (vor) vor(i); g.debugStep(1, dt); const k = nimm.indexOf(i + 1);
    if (k >= 0) { const X = (k % spalten) * B, Y = Math.floor(k / spalten) * H; x.drawImage(s, aus[0] * s.width, aus[1] * s.height, aus[2] * s.width, aus[3] * s.height, X, Y, B, H); x.font = '14px sans-serif'; const t = schrift ? schrift(i + 1) : String(i + 1); x.fillStyle = '#000a'; x.fillRect(X + 4, Y + 4, x.measureText(t).width + 10, 20); x.fillStyle = '#fff'; x.fillText(t, X + 9, Y + 19); }
    if (i % 6 === 5) await pause();
  }
  await fetch('/__pruefung/' + name + '.jpg', { method: 'POST', body: await new Promise((r) => c.toBlob(r, 'image/jpeg', q)) }); return { name, b: c.width, h: c.height };
}
