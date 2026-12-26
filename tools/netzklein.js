// Netze verkleinern (Entwickler-Werkzeug, läuft nicht im Spiel): Kanten werden der Reihe nach zusammengezogen, die unauffälligste zuerst (Quadrik-Fehlermaß nach Garland/Heckbert).
// Ecken wandern dabei nie an neue Stellen, sondern immer auf eine schon vorhandene Ecke. Normale, Farbe und Abnutzung bleiben also echt, und mehrere Stufen können sich dieselben Ecken teilen.
// Nähte (gleiche Stelle, andere Normale oder Farbe) werden erkannt: Sie dürfen nur der Länge nach schrumpfen, sonst verschwämmen harte Kanten.
//   const { I, fehler } = klein(P, I, { tol: 0.0003, ziel: 8000, werte: [[N, 3, 0.0006], [C, 3, 0.002]] })
//   P: Orte (Float32Array), I: Dreiecke, tol: größte erlaubte Abweichung in Einheiten von P, ziel: gewünschte Zahl der Dreiecke (es wird früher aufgehört, wenn tol erreicht ist)
//   werte: [Feld, Zahlen je Ecke, Gewicht als Länge]: ein Unterschied von 1 im Wert zählt wie eine Abweichung um diese Länge

const FREI = 0, RAND = 1, NAHT = 2, FEST = 3;

/** Ecken an derselben Stelle zusammenfassen: orte[i] = erste Ecke mit diesem Ort */
function gleicheOrte(P) {
  const n = P.length / 3, B = new Int32Array(P.buffer, P.byteOffset, P.length), g = new Int32Array(n), M = new Map();
  for (let i = 0; i < n; i++) {
    let h = Math.imul(B[i * 3] ^ 0x9e3779b9, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13) ^ B[i * 3 + 1], 0xc2b2ae35); h = Math.imul(h ^ (h >>> 16) ^ B[i * 3 + 2], 0x27d4eb2f); h ^= h >>> 15;
    let L = M.get(h); if (!L) { M.set(h, [i]); g[i] = i; continue; }
    let z = -1; for (const j of L) if (P[j * 3] === P[i * 3] && P[j * 3 + 1] === P[i * 3 + 1] && P[j * 3 + 2] === P[i * 3 + 2]) { z = j; break; } if (z < 0) { L.push(i); z = i; } g[i] = z;
  }
  return g;
}

export function klein(P, I0, { tol = 0.001, ziel = 0, werte = [], randGewicht = 6 } = {}) {
  const n = P.length / 3, ort = gleicheOrte(P); let I = Uint32Array.from(I0), nt = I.length / 3;
  { let k = 0; for (let t = 0; t < nt; t++) { const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2]; if (ort[a] === ort[b] || ort[b] === ort[c] || ort[a] === ort[c]) continue; I[k++] = a; I[k++] = b; I[k++] = c; } I = I.slice(0, k); nt = k / 3; }
  // Ring der Ecken je Ort
  const ring = new Int32Array(n); for (let i = 0; i < n; i++) ring[i] = i; for (let i = 0; i < n; i++) if (ort[i] !== i) { ring[i] = ring[ort[i]]; ring[ort[i]] = i; }
  const benutzt = new Uint8Array(n); for (const i of I) benutzt[i] = 1;
  // Fehlermaße je Ort
  const Q = new Float64Array(n * 11), cross = (a, b, c) => { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
  const ebene = (q, x, y, z, d, w) => { const o = q * 11; Q[o] += x * x * w; Q[o + 1] += x * y * w; Q[o + 2] += x * z * w; Q[o + 3] += x * d * w; Q[o + 4] += y * y * w; Q[o + 5] += y * z * w; Q[o + 6] += y * d * w; Q[o + 7] += z * z * w; Q[o + 8] += z * d * w; Q[o + 9] += d * d * w; };
  const flaeche = new Float64Array(n);   // je Ecke (nicht je Ort): Gewicht für Farbe und Normale
  for (let t = 0; t < nt; t++) { const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2]; let [x, y, z] = cross(a, b, c); const l = Math.hypot(x, y, z); if (l < 1e-20) continue; x /= l; y /= l; z /= l; const d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]), w = l / 6; for (const e of [a, b, c]) { ebene(ort[e], x, y, z, d, w); Q[ort[e] * 11 + 10] += w; flaeche[e] += w; } }
  // offene Kanten je Ecke: vor[e] = Ziel der einzigen offenen Kante ab e, rueck[e] = Herkunft; -1 keine, -2 mehrere
  const kante = (a, b) => a * 4294967296 + b;
  let art, vor, rueck;
  const einordnen = () => {
    const K = new Map(); vor = new Int32Array(n).fill(-1); rueck = new Int32Array(n).fill(-1); art = new Uint8Array(n);
    for (let t = 0; t < nt; t++) for (let i = 0; i < 3; i++) { const a = I[t * 3 + i], b = I[t * 3 + (i + 1) % 3], k = kante(a, b); K.set(k, (K.get(k) || 0) + 1); }
    const mehrfach = new Uint8Array(n); for (const [k, z] of K) if (z > 1) { mehrfach[Math.floor(k / 4294967296)] = mehrfach[k % 4294967296] = 1; }
    for (let t = 0; t < nt; t++) for (let i = 0; i < 3; i++) { const a = I[t * 3 + i], b = I[t * 3 + (i + 1) % 3]; if (K.has(kante(b, a))) continue; vor[a] = vor[a] === -1 ? b : -2; rueck[b] = rueck[b] === -1 ? a : -2; }
    for (let o = 0; o < n; o++) {
      if (ort[o] !== o) continue; const L = []; let e = o, m = 0; do { if (benutzt[e]) L.push(e); m |= mehrfach[e]; e = ring[e]; } while (e !== o); let k = FEST;
      if (!m) {
        if (L.length === 1) k = vor[L[0]] === -1 && rueck[L[0]] === -1 ? FREI : vor[L[0]] >= 0 && rueck[L[0]] >= 0 ? RAND : FEST;
        else if (L.length === 2) { const [a, b] = L; if (vor[a] >= 0 && rueck[a] >= 0 && vor[b] >= 0 && rueck[b] >= 0 && ort[vor[a]] === ort[rueck[b]] && ort[rueck[a]] === ort[vor[b]]) k = NAHT; }
      }
      e = o; do { art[e] = k; e = ring[e]; } while (e !== o);
    }
  };
  einordnen();
  // Ränder und Nähte halten ihre Linie: senkrechte Hilfsebenen
  for (let t = 0; t < nt; t++) { const n0 = cross(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]), nl = Math.hypot(...n0); if (nl < 1e-20) continue;
    for (let i = 0; i < 3; i++) { const a = I[t * 3 + i], b = I[t * 3 + (i + 1) % 3]; if (vor[a] !== b) continue; const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2]; let x = ey * n0[2] - ez * n0[1], y = ez * n0[0] - ex * n0[2], z = ex * n0[1] - ey * n0[0]; const l = Math.hypot(x, y, z); if (l < 1e-20) continue; x /= l; y /= l; z /= l;
      const w = (ex * ex + ey * ey + ez * ez) * (art[a] === RAND || art[b] === RAND ? randGewicht : 1), d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]); ebene(ort[a], x, y, z, d, w); ebene(ort[b], x, y, z, d, w); } }
  const messe = (a, b) => { const o = ort[a] * 11, x = P[b * 3], y = P[b * 3 + 1], z = P[b * 3 + 2]; return Math.max(0, Q[o] * x * x + 2 * Q[o + 1] * x * y + 2 * Q[o + 2] * x * z + 2 * Q[o + 3] * x + Q[o + 4] * y * y + 2 * Q[o + 5] * y * z + 2 * Q[o + 6] * y + Q[o + 7] * z * z + 2 * Q[o + 8] * z + Q[o + 9]); };
  const wertFehler = (a, b) => { let s = 0; for (const [F, m, g] of werte) { let q = 0; for (let i = 0; i < m; i++) { const d = F[a * m + i] - F[b * m + i]; q += d * d; } s += q * g * g; } return s; };
  /** Partner der Ecke w (gleicher Ort wie a), wenn a nach b wandert: die Ecke am Ort von b auf derselben Seite der Naht */
  const partner = (a, b, w) => (vor[a] === b ? rueck[w] : vor[w]);
  const darf = (a, b) => { const A = art[a], B = art[b]; if (A === FEST) return false; if (A === FREI) return true; if (A === RAND) return (vor[a] === b || rueck[a] === b) && (B === RAND || B === FEST); return (vor[a] === b || rueck[a] === b) && (B === NAHT || B === FEST); };
  const fehler = (a, b) => { const g = Math.max(1e-18, Q[ort[a] * 11 + 10]); let e = messe(a, b), w = flaeche[a] * wertFehler(a, b); if (art[a] === NAHT) { let q = ring[a]; while (!benutzt[q] || q === a) q = ring[q]; const p = partner(a, b, q); if (p < 0 || ort[p] !== ort[b]) return Infinity; w += flaeche[q] * wertFehler(q, p); } return (e + w) / g; };
  let groesster = 0; const T2 = tol * tol;
  for (let runde = 0; runde < 200 && nt > ziel; runde++) {
    if (runde) einordnen();
    const von = new Int32Array(n + 1); for (const i of I) von[ort[i] + 1]++; for (let i = 0; i < n; i++) von[i + 1] += von[i]; const wo = von.slice(), an = new Int32Array(I.length); for (let i = 0; i < I.length; i++) an[wo[ort[I[i]]]++] = (i / 3) | 0;
    const KA = [], KB = [], KF = [];
    for (let t = 0; t < nt; t++) for (let i = 0; i < 3; i++) {
      const a = I[t * 3 + i], b = I[t * 3 + (i + 1) % 3]; if (ort[a] === ort[b]) continue; const offen = vor[a] === b; if (!offen && a > b) continue;   // innere Kanten kommen zweimal vor
      let f1 = darf(a, b) ? fehler(a, b) : Infinity, f2 = darf(b, a) ? fehler(b, a) : Infinity; if (f1 === Infinity && f2 === Infinity) continue; if (f1 <= f2) { KA.push(a); KB.push(b); KF.push(f1); } else { KA.push(b); KB.push(a); KF.push(f2); }
    }
    if (!KA.length) break; const R = Uint32Array.from(KA.keys()).sort((x, y) => KF[x] - KF[y]), sperre = new Uint8Array(n), zu = new Int32Array(n); for (let i = 0; i < n; i++) zu[i] = i;
    let weg = 0, getan = 0; const genug = nt - ziel, grenze = KF[R[Math.min(R.length - 1, Math.floor(R.length * 0.35))]] * 1.5 + 1e-30;   // je Runde nur die günstigsten, danach neu bewerten
    for (const k of R) {
      const f = KF[k]; if (f > T2 || (f > grenze && getan)) break; if (weg >= genug) break; const a = KA[k], b = KB[k], oa = ort[a], ob = ort[b]; if (sperre[oa] || sperre[ob]) continue;
      // Kippt dabei ein Dreieck um?
      let gut = true; for (let q = von[oa]; q < von[oa + 1] && gut; q++) { const t = an[q]; let x = I[t * 3], y = I[t * 3 + 1], z = I[t * 3 + 2]; if (ort[x] === ob || ort[y] === ob || ort[z] === ob) continue; const v = cross(x, y, z); if (ort[x] === oa) x = b; else if (ort[y] === oa) y = b; else z = b; const w = cross(x, y, z), lv = Math.hypot(...v), lw = Math.hypot(...w); if (v[0] * w[0] + v[1] * w[1] + v[2] * w[2] < 0.25 * lv * lw || lw < 1e-16) gut = false; }
      if (!gut) continue;
      if (art[a] === NAHT) { let q = ring[a]; while (!benutzt[q] || q === a) q = ring[q]; const p = partner(a, b, q); if (p < 0 || ort[p] !== ob) continue; zu[q] = p; flaeche[p] += flaeche[q]; }
      zu[a] = b; flaeche[b] += flaeche[a]; for (let i = 0; i < 11; i++) Q[ob * 11 + i] += Q[oa * 11 + i]; if (f > groesster) groesster = f; getan++; weg += art[a] === RAND ? 1 : 2;
      for (let q = von[oa]; q < von[oa + 1]; q++) { const t = an[q]; sperre[ort[I[t * 3]]] = sperre[ort[I[t * 3 + 1]]] = sperre[ort[I[t * 3 + 2]]] = 1; } sperre[ob] = 1;
    }
    if (!getan) break; let k = 0;
    for (let t = 0; t < nt; t++) { const a = zu[I[t * 3]], b = zu[I[t * 3 + 1]], c = zu[I[t * 3 + 2]]; if (ort[a] === ort[b] || ort[b] === ort[c] || ort[a] === ort[c]) continue; I[k++] = a; I[k++] = b; I[k++] = c; }
    I = I.slice(0, k); nt = k / 3; benutzt.fill(0); for (const i of I) benutzt[i] = 1;
  }
  return { I, fehler: Math.sqrt(groesster) };
}

/** Einzelne Splitter weglassen: zusammenhängende Teile, die kleiner als g sind (für Fernstufen) */
export function ohneSplitter(P, I, g) {
  const n = P.length / 3, ort = gleicheOrte(P), chef = new Int32Array(n); for (let i = 0; i < n; i++) chef[i] = ort[i]; const wurzel = (i) => { while (chef[i] !== i) { chef[i] = chef[chef[i]]; i = chef[i]; } return i; };
  for (let t = 0; t < I.length; t += 3) { const a = wurzel(ort[I[t]]), b = wurzel(ort[I[t + 1]]), c = wurzel(ort[I[t + 2]]); chef[b] = a; chef[wurzel(c)] = a; }
  const B = new Map(); for (const i of I) { const w = wurzel(ort[i]); let b = B.get(w); if (!b) B.set(w, (b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])); for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], P[i * 3 + k]); b[k + 3] = Math.max(b[k + 3], P[i * 3 + k]); } }
  const aus = []; for (let t = 0; t < I.length; t += 3) { const b = B.get(wurzel(ort[I[t]])); if (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) >= g) aus.push(I[t], I[t + 1], I[t + 2]); } return Uint32Array.from(aus);
}

/** Nur die benutzten Ecken behalten, in der Reihenfolge ihres ersten Auftretens. felder: [Feld, Zahlen je Ecke]. Ergebnis: { I, felder } */
export function packe(I, felder) {
  const n = Math.max(0, ...felder.map(([F, m]) => F.length / m)), neu = new Int32Array(n).fill(-1), alt = [], J = new Uint32Array(I.length); for (let i = 0; i < I.length; i++) { const v = I[i]; if (neu[v] < 0) { neu[v] = alt.length; alt.push(v); } J[i] = neu[v]; }
  return { I: J, felder: felder.map(([F, m]) => { const Z = new F.constructor(alt.length * m); for (let i = 0; i < alt.length; i++) for (let k = 0; k < m; k++) Z[i * m + k] = F[alt[i] * m + k]; return Z; }) };
}
