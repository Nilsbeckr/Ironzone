import * as THREE from 'three';

/** Gleiche Ecken zusammenlegen (die Teile liegen als lose Dreiecke vor: jede Ecke 3-6-mal): bitgenauer Vergleich über einen Zahlen-Hash,
 *  schnell genug für die Laufzeit (~3 ms je Körper statt ~80 ms mit mergeVertices). Ergebnis: indiziert, ~4× weniger Eckenberechnungen.
 *  Nur für statische Geometrie (Weltkacheln, Waffenstufen, Körper) – nie für Puffer, deren Ecken zur Laufzeit verändert werden (Autos, Effekte). */
export function weld(g) {
  const names = Object.keys(g.attributes), A = names.map((n) => g.attributes[n]), n = g.attributes.position.count;
  const views = A.map((a) => (a.array instanceof Float32Array ? new Int32Array(a.array.buffer, a.array.byteOffset, a.array.length) : a.array)), sizes = A.map((a) => a.itemSize);
  const same = (i, j) => { for (let k = 0; k < views.length; k++) { const v = views[k], s = sizes[k]; for (let c = 0; c < s; c++) if (v[i * s + c] !== v[j * s + c]) return false; } return true; };
  const table = new Map(), first = new Int32Array(n), remap = new Uint32Array(n); let u = 0;
  for (let i = 0; i < n; i++) {
    let h = 2166136261; for (let k = 0; k < views.length; k++) { const v = views[k], s = sizes[k]; for (let c = 0; c < s; c++) h = Math.imul(h ^ v[i * s + c], 16777619); }
    let e = table.get(h), hit = -1;
    if (e !== undefined) { if (typeof e === 'number') { if (same(e, i)) hit = e; } else for (const j of e) if (same(j, i)) { hit = j; break; } }
    if (hit >= 0) { remap[i] = remap[hit]; continue; }
    if (e === undefined) table.set(h, i); else if (typeof e === 'number') table.set(h, [e, i]); else e.push(i);
    first[u] = i; remap[i] = u++;
  }
  const out = new THREE.BufferGeometry();
  A.forEach((a, k) => { const s = a.itemSize, src = a.array, dst = new src.constructor(u * s); for (let i = 0; i < u; i++) { const f = first[i] * s; for (let c = 0; c < s; c++) dst[i * s + c] = src[f + c]; } out.setAttribute(names[k], new THREE.BufferAttribute(dst, s, a.normalized)); });
  const idx = g.index ? g.index.array : null, m = idx ? idx.length : n, I = u < 65536 ? new Uint16Array(m) : new Uint32Array(m);
  for (let i = 0; i < m; i++) I[i] = remap[idx ? idx[i] : i];
  out.setIndex(new THREE.BufferAttribute(I, 1));
  return out;
}
