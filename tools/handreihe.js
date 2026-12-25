// Entwickler-Werkzeug: Stützhand mit verschiedenen Werten vergleichen (STUETZ in src/actors/griffe.js).
//   const R = await import('/tools/handreihe.js'); await R.reihe('r.jpg', [{ w: 0.8, roll: 1 }, …], ['sturmgewehr'], ['a','l','u','b'], W, H)
import { to } from './waffenstudio.js';
import * as GB from './griffbild.js';
import { STUETZ } from '../src/actors/griffe.js';
export { STUETZ };
export async function reihe(name, P, ids = ['sturmgewehr'], seiten = ['a', 'l', 'u', 'b'], W = 480, H = 300, cols = 1) {
  const c = document.createElement('canvas'), n = P.length * ids.length; c.width = W * seiten.length * cols; c.height = H * Math.ceil(n / cols); const x = c.getContext('2d'); let j = 0;
  for (const p of P) { Object.assign(STUETZ, p); for (const id of ids) { const X = (j % cols) * W * seiten.length, Y = Math.floor(j / cols) * H; seiten.forEach((s, i) => x.drawImage(GB.bild(id, s, 'l', W, H, {}), X + i * W, Y)); x.fillStyle = '#000'; x.font = '15px sans-serif'; x.fillText(id + ' ' + JSON.stringify(p), X + 6, Y + 16); j++; } }
  return to(name, c);
}
