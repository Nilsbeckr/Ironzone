// Faserrichtung: Die Holzbilder laufen waagerecht (Bretter) bzw. senkrecht (Rinde). Damit die Maserung an jedem Pfosten, Tischbein und Rundholz der LÄNGE nach läuft,
// wird je zusammenhängendem Stück die längste Achse gesucht und als Zehntelstelle an die Oberflächennummer gehängt: .1 = Achsen yxz, .2 = xzy, .3 = zyx (siehe surface.js).
const BRETT = 2, RINDE = 11;
/** Kennzahl für ein Stück mit den Ausmaßen dx, dy, dz (m); dick = ab dieser Breite gilt es als Fläche und bleibt, wie es ist */
export function faser(surf, dx, dy, dz, dick = 0.7) {
  if (surf !== BRETT && surf !== RINDE) return surf; const L = Math.max(dx, dy, dz), m = dx + dy + dz - L - Math.min(dx, dy, dz); if (L < 1.5 * m || m > dick) return surf;
  if (surf === BRETT) return dy === L ? 2.1 : dz === L ? 2.3 : 2; return dx === L ? 11.1 : dz === L ? 11.2 : 11;
}
/** P: Punkte (xyz), I: Dreiecke, S: Oberfläche je Punkt – trägt die Faserrichtung in S ein */
export function maserung(P, I, S) {
  const n = S.length; let da = false; for (let i = 0; i < n && !da; i++) da = S[i] === BRETT || S[i] === RINDE; if (!da) return;
  const U = new Int32Array(n), W = new Map(), wurzel = (i) => { while (U[i] !== i) i = U[i] = U[U[i]]; return i; };
  for (let i = 0; i < n; i++) { U[i] = i; if (S[i] !== BRETT && S[i] !== RINDE) continue; const k = S[i] + '|' + Math.round(P[i * 3] * 2000) + '|' + Math.round(P[i * 3 + 1] * 2000) + '|' + Math.round(P[i * 3 + 2] * 2000), j = W.get(k); if (j === undefined) W.set(k, i); else U[i] = wurzel(j); }
  for (let t = 0; t < I.length; t += 3) { const a = I[t]; if (S[a] !== BRETT && S[a] !== RINDE) continue; const r = wurzel(a); U[wurzel(I[t + 1])] = r; U[wurzel(I[t + 2])] = r; }
  const B = new Map(); for (let i = 0; i < n; i++) { if (S[i] !== BRETT && S[i] !== RINDE) continue; const r = wurzel(i); let b = B.get(r); if (!b) B.set(r, (b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])); for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; } }
  for (let i = 0; i < n; i++) if (S[i] === BRETT || S[i] === RINDE) { const b = B.get(wurzel(i)); b.s ??= faser(S[i], b[3] - b[0], b[4] - b[1], b[5] - b[2]); U[i] |= 0; }
  for (let i = 0; i < n; i++) if (S[i] === BRETT || S[i] === RINDE) S[i] = B.get(wurzel(i)).s;
}
