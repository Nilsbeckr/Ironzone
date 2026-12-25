// Entwickler-Werkzeug: Griffhaltungen als Knochenbild zeichnen (vier Ansichten je Haltung) – prüft src/actors/griff.js ohne Handmodell.
//   const S = await import('/tools/griffstudio.js'); S.bogen([['name', r, opt], …]) -> Canvas
import { griff, neu, FINGER, DAUMEN } from '/src/actors/griff.js';
export function bogen(L, k = 1500) {
  const W = 330, H = 300, c = document.createElement('canvas'); c.width = W * 4; c.height = H * L.length; const x = c.getContext('2d'); x.fillStyle = '#ccd'; x.fillRect(0, 0, c.width, c.height);
  L.forEach(([n, r, o], j) => { const g = griff(neu(), r, o), tf = o.tief || 0;
    [['oben', (p) => [p[0], p[2]]], ['hinten', (p) => [p[0], -p[1]]], ['links', (p) => [p[2], -p[1]]], ['rechts', (p) => [-p[2], -p[1]]]].forEach(([t, f], i) => {
      x.save(); x.beginPath(); x.rect(i * W, j * H, W, H); x.clip(); x.translate(i * W + W / 2, j * H + H / 2 - (i ? 0 : 20)); x.scale(k, k);
      x.strokeStyle = '#888'; x.lineWidth = 0.001; x.beginPath(); if (!i) { const ex = tf < 0 ? -tf : 0, ez = tf > 0 ? tf : 0, R = r - ex; for (let a = 0; a <= 64; a++) { const u = a / 64 * 2 * Math.PI, C = Math.cos(u), S = Math.sin(u); x.lineTo(Math.sign(C) * ex + C * R, Math.sign(S) * ez + S * R); } } else { const b = i === 1 ? r : r + Math.max(0, tf); x.rect(-b, -0.09, b * 2, 0.18); } x.stroke();
      const ln = (A, B, w, col) => { x.strokeStyle = col; x.lineCap = 'round'; x.lineWidth = w * 2; x.beginPath(); x.moveTo(...f(A)); x.lineTo(...f(B)); x.stroke(); };
      g.F.forEach((P) => ln(g.W, P[0], 0.009, 'rgba(80,80,90,.35)')); ln(g.W, g.S, 0.022, 'rgba(80,80,90,.35)');
      g.F.forEach((P, a) => { const col = ['rgba(200,60,40,.55)', 'rgba(210,140,30,.55)', 'rgba(60,140,60,.55)', 'rgba(40,90,190,.55)'][a]; for (let b = 0; b < 3; b++) ln(P[b], P[b + 1], FINGER[a].q, col); });
      for (let b = 0; b < 3; b++) ln(g.T[b], g.T[b + 1], DAUMEN.q[b], 'rgba(150,40,150,.55)');
      x.restore(); x.fillStyle = '#000'; x.font = '14px sans-serif'; x.fillText(n + ' ' + t, i * W + 6, j * H + 16);
    }); });
  return c;
}
