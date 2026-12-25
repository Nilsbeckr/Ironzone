// Entwickler-Werkzeug: Hände an den Waffen im Spielbild, Hüfte und Anschlag nebeneinander.
//   const H = await import('/tools/handbogen.js'); await H.bogen('datei.jpg', ['pistole', 'ak'])
import * as B from './spielbild.js';
const G = window.G;
export async function bogen(name, ids, o = {}) {
  const q = G.map.points[1], von = o.von || [q.x + 14, q.z + 9], nach = o.nach || [q.x + 60, q.z + 60], L = [];
  for (const id of ids) { if (!o.nurAds) L.push({ von, nach, waffe: id, att: o.att, aus: o.aus1 || [0.42, 0.42, 0.45, 0.45], text: id }); if (!o.nurHuefte) L.push({ von, nach, waffe: id, att: o.att, ads: true, aus: o.aus2 || [0.25, 0.45, 0.5, 0.5], text: id }); }
  return B.bogen(name, L, o.cols || 4, o.W || 800);
}
