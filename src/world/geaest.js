// Geäst nach dem Raumbesiedlungs-Verfahren (space colonization): In der Krone liegen freie Lichtpunkte, die Triebe wachsen
// Schritt für Schritt auf die nächstgelegenen zu, erreichte Punkte verschwinden. So verzweigt sich der Baum wie ein echter
// und füllt seine Krone, statt aus Kugeln zusammengesetzt zu sein. Die Dicke folgt aus der Zahl der Spitzen, die an einem
// Ast hängen (Leonardos Regel). Alle Detailstufen eines Baums benutzen dasselbe Geäst – beim Umschalten springt nichts.

/** @param R Zufall 0..1
 *  @param start [{ von: Knoten oder -1, pts: [[x,y,z], …] }] Stamm und Leitachsen, die schon stehen
 *  @param krone (R) => [x,y,z] ein zufälliger Lichtpunkt
 *  @returns {{x,y,z,e,r,spitzen,rx,ry,rz,ketten}} Knoten: Ort, Elternknoten, Halbmesser, Zahl der Spitzen, Wuchsrichtung; ketten = durchgehende Äste */
export function geaest(R, { start, krone, punkte = 600, schritt = 0.2, nah = 0.4, weit = 1.6, traege = 0.6, hoch = 0.05, wirr = 0.22, spitze = 0.006, fuss = 0.19, grenze = 2400 }) {
  const x = [], y = [], z = [], e = [], rx = [], ry = [], rz = [], kinder = [];
  const neu = (px, py, pz, el, dx, dy, dz) => { const k = x.length; x.push(px); y.push(py); z.push(pz); e.push(el); const l = Math.hypot(dx, dy, dz) || 1; rx.push(dx / l); ry.push(dy / l); rz.push(dz / l); kinder.push([]); if (el >= 0) kinder[el].push(k); return k; };
  for (const s of start) { let el = s.von; for (const p of s.pts) el = neu(p[0], p[1], p[2], el, el >= 0 ? p[0] - x[el] : 0, el >= 0 ? p[1] - y[el] : 1, el >= 0 ? p[2] - z[el] : 0); }
  const n = punkte, L = new Float32Array(n * 3), nr = new Int32Array(n).fill(-1), nd = new Float32Array(n).fill(1e9), lebt = new Uint8Array(n).fill(1);
  for (let i = 0; i < n; i++) { const p = krone(R); L[i * 3] = p[0]; L[i * 3 + 1] = p[1]; L[i * 3 + 2] = p[2]; }
  let ab = 0, reich = weit;
  for (let runde = 0; runde < 160 && x.length < grenze; runde++) {
    let offen = 0; const zug = new Map(), bis = x.length;
    for (let i = 0; i < n; i++) {
      if (!lebt[i]) continue; const a = L[i * 3], b = L[i * 3 + 1], c = L[i * 3 + 2];
      for (let k = ab; k < bis; k++) { const d = (x[k] - a) ** 2 + (y[k] - b) ** 2 + (z[k] - c) ** 2; if (d < nd[i]) { nd[i] = d; nr[i] = k; } }   // nur die neuen Knoten vergleichen
      if (nd[i] < nah * nah) { lebt[i] = 0; continue; }
      offen++; if (nd[i] > reich * reich) continue;
      const k = nr[i], d = Math.sqrt(nd[i]); let g = zug.get(k); if (!g) zug.set(k, g = [0, 0, 0, []]); g[0] += (a - x[k]) / d; g[1] += (b - y[k]) / d; g[2] += (c - z[k]) / d; g[3].push(i);
    }
    ab = bis; if (!offen) break; if (!zug.size) { reich *= 1.35; if (reich > 40) break; continue; }
    for (const [k, g] of zug) {
      const l = Math.hypot(g[0], g[1], g[2]) || 1; let dx = g[0] / l + rx[k] * traege + (R() - 0.5) * wirr, dy = g[1] / l + ry[k] * traege + hoch + (R() - 0.5) * wirr, dz = g[2] / l + rz[k] * traege + (R() - 0.5) * wirr; const m = schritt * (0.85 + R() * 0.3) / (Math.hypot(dx, dy, dz) || 1); dx *= m; dy *= m; dz *= m;
      const px = x[k] + dx, py = y[k] + dy, pz = z[k] + dz;
      if (kinder[k].length > 2 || kinder[k].some((c) => (x[c] - px) ** 2 + (y[c] - py) ** 2 + (z[c] - pz) ** 2 < (schritt * 0.55) ** 2)) { for (const i of g[3]) lebt[i] = 0; continue; }   // hier wächst schon ein Trieb: diese Lichtpunkte hängen in der Zwickmühle
      neu(px, py, pz, k, dx, dy, dz);
    }
  }
  // Spitzen zählen (Kinder haben immer größere Nummern), daraus die Dicke
  const N = x.length, spitzen = new Float32Array(N); for (let k = N - 1; k >= 0; k--) { if (!kinder[k].length) spitzen[k] = 1; if (e[k] >= 0) spitzen[e[k]] += spitzen[k]; }
  const ex = Math.log(Math.max(2, spitzen[0])) / Math.log(fuss / spitze), r = Float32Array.from(spitzen, (s) => spitze * s ** (1 / ex));
  // durchgehende Äste: am dicksten Kind geht es weiter, jedes andere beginnt einen neuen Ast
  const ketten = [], offen = [[0, -1]];
  while (offen.length) { const [von, el] = offen.pop(), K = el >= 0 ? [el, von] : [von]; let k = von; for (;;) { const c = kinder[k]; if (!c.length) break; let b = c[0]; for (const q of c) if (spitzen[q] > spitzen[b]) b = q; for (const q of c) if (q !== b) offen.push([q, k]); K.push(b); k = b; } ketten.push(K); }
  // Zickzack glätten: jeder Knoten rückt zur Mitte seiner Nachbarn im Ast
  for (let g = 0; g < 2; g++) for (const K of ketten) for (let i = 1; i < K.length - 1; i++) { const a = K[i - 1], k = K[i], b = K[i + 1]; if (k < start[0].pts.length) continue; x[k] += (x[a] + x[b] - 2 * x[k]) * 0.24; y[k] += (y[a] + y[b] - 2 * y[k]) * 0.24; z[k] += (z[a] + z[b] - 2 * z[k]) * 0.24; }
  for (let k = 0; k < N; k++) if (e[k] >= 0) { const a = e[k], l = Math.hypot(x[k] - x[a], y[k] - y[a], z[k] - z[a]) || 1; rx[k] = (x[k] - x[a]) / l; ry[k] = (y[k] - y[a]) / l; rz[k] = (z[k] - z[a]) / l; }
  return { x, y, z, e, r, spitzen, rx, ry, rz, ketten, ende: kinder.map((c) => !c.length) };
}

/** Plätze für Laubzweige: erst alle Spitzen, dann dünne Triebe; keine zwei näher als `abstand` beieinander */
export function laubplaetze(G, R, abstand, dick) {
  const K = [], S = []; for (let k = 0; k < G.x.length; k++) if (G.r[k] < dick) (G.ende[k] ? S : K).push(k);
  for (const A of [S, K]) for (let i = A.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), t = A[i]; A[i] = A[j]; A[j] = t; }
  const o = [], q = abstand * abstand; for (const k of [...S, ...K]) if (o.every((p) => (G.x[p] - G.x[k]) ** 2 + (G.y[p] - G.y[k]) ** 2 + (G.z[p] - G.z[k]) ** 2 > q)) o.push(k);
  return o;
}

/** Himmelslicht, das an jedem Platz ankommt: 1 = frei außen und oben, 0 = tief im Inneren (andere Zweige zwischen hier und dem Himmel zählen) */
export function kronenlicht(P, mitte) {
  const n = P.length, v = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = P[i]; let ox = a[0] - mitte[0], oy = a[1] - mitte[1], oz = a[2] - mitte[2]; const l = Math.hypot(ox, oy, oz) || 1; ox = ox / l * 0.7; oy = oy / l * 0.7 + 0.6; oz = oz / l * 0.7; let s = 0; for (let j = 0; j < n; j++) { if (j === i) continue; const dx = P[j][0] - a[0], dy = P[j][1] - a[1], dz = P[j][2] - a[2], d2 = dx * dx + dy * dy + dz * dz; if (d2 > 12) continue; const d = Math.sqrt(d2), c = (dx * ox + dy * oy + dz * oz) / d; if (c > 0) s += c / (d2 + 0.25); } v[i] = s; }
  const q = Float32Array.from(v).sort(), lo = q[Math.floor(n * 0.04)], hi = q[Math.floor(n * 0.94)];
  return v.map((s) => 1 - Math.min(1, Math.max(0, (s - lo) / (hi - lo + 1e-6))));
}
