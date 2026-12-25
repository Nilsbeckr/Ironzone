import * as THREE from 'three';

// Verschmolzene Körper (Waffen, Figuren, Autos, Häuserteile …), mit tools/formen.py aus den Definitionen in tools/formen/ gebaut.
// Aufbau der Dateien: siehe tools/formen.py. Jeder Ordner mit Formen hat ein eigenes Verzeichnis (index.js) und seinen eigenen Maßstab.
const dec = new TextDecoder();
/** Alle Formen eines Verzeichnisses laden. index = Name -> Prüfsumme, base = URL des Ordners, unit = Einheiten je Meter (1000 = mm, 100 = cm).
 *  Ergebnis: { geo(file, part, lod), meta(file, part), names(file) } – Geometrie in Metern mit position, normal, wear, uv */
export async function loadForms(index, base, unit = 1000) {
  const FILES = {}, cache = new Map();
  await Promise.all(Object.entries(index).map(async ([name, v]) => {
    try {
      const r = await fetch(new URL(`${name}.bin?${v}`, base)); if (!r.ok) throw new Error(r.status);
      const b = await r.arrayBuffer(), n = new Uint32Array(b, 0, 1)[0]; FILES[name] = { head: JSON.parse(dec.decode(new Uint8Array(b, 4, n))), b, o: 4 + n };
    } catch (e) { console.error('Form fehlt:', name, e); }
  }));
  const raw = (file, part, lod) => {
    const id = file + ':' + part + (lod ? ':l' : ''); if (cache.has(id)) return cache.get(id);
    const F = FILES[file]; if (!F || !F.head[part]) { console.error('Form fehlt:', file, part); return new THREE.BufferGeometry(); }
    const h = F.head[part][lod ? 'lo' : 'hi'], n = h.n; let o = F.o + h.o;
    const P = new Uint16Array(F.b, o, n * 3); o += n * 6; const N = new Int16Array(F.b, o, n * 2); o += n * 4;
    const big = n > 65535, I = big ? new Uint32Array(F.b.slice(o, o + h.t * 12)) : new Uint16Array(F.b, o, h.t * 3); o += h.t * (big ? 12 : 6); const W = new Uint8Array(F.b, o, n);
    const p = new Float32Array(n * 3), q = new Float32Array(n * 3), w = new Float32Array(n), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) p[i * 3 + k] = (h.lo[k] + P[i * 3 + k] * h.s) / unit;
      let x = N[i * 2] / 32767, y = N[i * 2 + 1] / 32767; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const a = (1 - Math.abs(y)) * (x < 0 ? -1 : 1), b = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = a; y = b; }
      const l = Math.hypot(x, y, z); q[i * 3] = x / l; q[i * 3 + 1] = y / l; q[i * 3 + 2] = z / l; w[i] = W[i] / 255;
      uv[i * 2] = p[i * 3 + 2]; uv[i * 2 + 1] = p[i * 3 + 1] + p[i * 3] * 0.45;   // Holzmaserung läuft längs, in echter Größe
    }
    if (h.uv) { o += n; o += (4 - (o - F.o) % 4) % 4; const U = new Uint16Array(F.b, o, n * 2); for (let i = 0; i < n * 2; i++) uv[i] = U[i] / 65535; }   // eigene Abwicklung (tools/blender)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('wear', new THREE.BufferAttribute(w, 1));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(big ? I : new Uint16Array(I), 1));
    cache.set(id, g); return g;
  };
  return { geo: (file, part, lod = false) => raw(file, part, lod).clone(), raw, meta: (file, part) => FILES[file]?.head[part]?.m, names: (file) => Object.keys(FILES[file]?.head || {}), tris: (file, part, lod = false) => FILES[file]?.head[part]?.[lod ? 'lo' : 'hi'].t };
}
