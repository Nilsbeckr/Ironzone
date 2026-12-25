// Abrissfläche eines Glieds: aus einem Ring von Randpunkten (Stoffkante) entsteht eine modellierte Wunde –
// gerissene Stofffetzen, Spalt, Hautrand, Fettschicht, Muskelbündel mit hellen Faszien, gesplitterter Röhrenknochen mit Mark, Sehnenstränge.
// Alles steckt in Scheitelfarben und Form (kein eigenes Bild); gebraucht von haut.js (bekleidete Figuren) und wounds.js (runder Stumpf).
const PI2 = Math.PI * 2, hz = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + 17.3) * 43758.5453; return s - Math.floor(s); }, mix = (a, b, t) => a + (b - a) * t, cl = (v) => Math.max(0, Math.min(1, v)), ss = (a, b, v) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** weiches Rauschen auf einem Ring (periodisch in a = 0…1) */
const ring = (a, f, k) => { const x = a * f, i = Math.floor(x), t = x - i, u = t * t * (3 - 2 * t); return mix(hz(i % f, k), hz((i + 1) % f, k), u); };
/** Muskelbündel: nächste Zelle in der Schnittebene -> [Abstand zur Grenze 0…1, Nummer] */
function buendel(x, y, S) { let d1 = 9, d2 = 9, n = 0; for (let i = 0; i < S.length; i++) { const d = Math.hypot((x - S[i][0]) * S[i][2], (y - S[i][1]) / S[i][2]); if (d < d1) { d2 = d1; d1 = d; n = i; } else if (d < d2) d2 = d; } return [cl((d2 - d1) / 0.24), n]; }

/** E = NB Randpunkte [x,y,z], C = Mitte, n = Normale aus der Wunde heraus, u/w = Achsen der Schnittebene, mr = mittlerer Radius (m)
 *  o: { knochen: Radius (m), zwei: zweiter Knochen (Unterarm/Unterschenkel), seed, fetzen: Stoffstreifen am Rand } -> { pos, col, idx } */
export function wundflaeche(E, C, n, u, w, mr, { knochen = 0.0135, zwei = false, seed = 1, fetzen = true, maßstab = 1 } = {}) {
  const NB = E.length, pos = [], col = [], idx = [], S = [], K = zwei ? [[-0.23, 0.05, knochen * 0.92], [0.27, -0.08, knochen * 0.62]] : [[0.03, -0.02, knochen]], put = (p, c) => { pos.push(p[0], p[1], p[2]); col.push(Math.max(0.002, c[0]), Math.max(0.0006, c[1]), Math.max(0.0005, c[2])); return pos.length / 3 - 1; };
  for (let i = 0; i < 24; i++) { const a = i * 2.39996 + hz(i, seed) * 0.8, r = 0.86 * Math.sqrt((i + 0.6) / 24); S.push([Math.cos(a) * r, Math.sin(a) * r, 0.72 + hz(i, seed + 3) * 0.6]); }
  const m = maßstab, ort = (k, a, h) => { const j = a * NB, i = Math.floor(j) % NB, i2 = (i + 1) % NB, f = j - Math.floor(j); return [0, 1, 2].map((q) => C[q] + (mix(E[i][q], E[i2][q], f) - C[q]) * k + n[q] * h * m); };
  // Fläche: Ringe von außen nach innen. Der äußere Teil (Haut, Fett) hat feste Ringe, innen folgt die Höhe den Muskelbündeln
  const RI = [1, 0.955, 0.9, 0.872, 0.84, 0.81, 0.78, 0.745, 0.71, 0.675, 0.64, 0.605, 0.57, 0.53, 0.49, 0.45, 0.41, 0.37, 0.32, 0.27, 0.21, 0.14, 0.07], NA = 108;
  RI.forEach((k0, r) => {
    for (let j = 0; j < NA; j++) {
      const a = j / NA, wl = (ring(a, 9, seed) - 0.5) * 0.07 + (ring(a, 23, seed + 5) - 0.5) * 0.035, k = r < 2 ? k0 : k0 + wl * ss(0.0, 0.5, k0), x = Math.cos(a * PI2) * k, y = Math.sin(a * PI2) * k, z = hz(j * 3 + 1, r + seed), z2 = hz(j + 7, r * 5 + seed); let h, c;
      if (r === 0) { h = 0; c = [0.028, 0.004, 0.0035]; }
      else if (r === 1) { h = -0.012; c = [0.012, 0.0014, 0.0012]; }                                                                       // Spalt zwischen Stoff und Haut
      else if (r === 2) { h = -0.004 + ring(a, 17, seed + 9) * 0.010; c = [0.20 + 0.10 * z, 0.055 + 0.03 * z, 0.034]; }                      // Hautrand, blutig
      else if (r < 5) { const f = ring(a, 41, seed + r); h = 0.001 + f * 0.007 - (r - 2) * 0.0012; const b = ss(0.35, 0.7, ring(a, 13, seed + 31)); c = [mix(0.27, 0.13, b) * (0.7 + 0.5 * z), mix(0.165, 0.014, b) * (0.7 + 0.5 * z), mix(0.092, 0.011, b)]; }   // Fett: körnig, streckenweise blutig
      else {
        const [g, id] = buendel(x, y, S), lang = hz(id, seed + 11), faser = 0.5 + 0.5 * Math.sin((x * 31 + y * 23) * (1.6 + hz(id, 4)) + id * 2.3), fas = 1 - ss(0.05, 0.42, g);
        h = (0.003 + lang * 0.013) * ss(0, 1, g) - 0.004 * fas + (ring(a, 31, seed + r) - 0.5) * 0.004 + (z - 0.5) * 0.0014 + 0.009 * (1 - k); const t = (0.55 + 0.65 * hz(id, 2)) * (0.72 + 0.5 * faser * z2 + 0.15 * z);
        c = [mix(0.155 * t, 0.15, fas * 0.55), mix(0.0105 * t, 0.045, fas * 0.45), mix(0.0085 * t, 0.032, fas * 0.45)]; const nass = ss(0.55, 0.85, ring(a, 5, seed + 40) * 0.6 + hz(id, 8) * 0.4); c = c.map((v, i) => v * mix(1, i ? 0.45 : 0.42, nass));                         // Blut sammelt sich in Mulden
      }
      put(ort(k, a, h), c);
    }
  });
  const mitte = put(ort(0, 0, 0.008), [0.05, 0.004, 0.0035]);
  for (let r = 0; r < RI.length - 1; r++) for (let j = 0; j < NA; j++) { const a = r * NA + j, b = r * NA + (j + 1) % NA, c = a + NA, d = b + NA; idx.push(a, b, c, b, d, c); }
  for (let j = 0; j < NA; j++) { const q = (RI.length - 1) * NA; idx.push(q + j, q + (j + 1) % NA, mitte); }
  const lage = (x, y, h) => [0, 1, 2].map((q) => C[q] + (u[q] * x + w[q] * y + n[q] * h) * m);
  // Knochen: Rohr, ungleich hoch gesplittert, innen dunkles Mark
  K.forEach(([kx, ky, kr], q) => {
    const NK = 22, x0 = kx * mr, y0 = ky * mr, hoch = (0.017 + 0.016 * hz(q, seed + 50)), R = [[1.12, -0.006, 0], [1.02, 0.4, 1], [1, 0.72, 1], [0.97, 1, 2], [0.66, 0.96, 3], [0.6, 0.35, 4], [0.0, 0.28, 5]], b0 = pos.length / 3;
    R.forEach(([rr, t, art], r) => { for (let j = 0; j < NK; j++) { const a = j / NK, z = hz(j, r + q * 7 + seed), zack = 0.45 + 0.75 * Math.pow(hz(j >> 1, seed + 60 + q), 1.6) + 0.35 * ring(a, 3, seed + 70 + q), hh = t <= 0 ? t : hoch * t * (r > 0 && r < 5 ? mix(1, zack, ss(0.3, 1, t)) : 0.6), rk = kr * rr * (1 + 0.1 * (ring(a, 5, seed + q) - 0.5));
      const blut = ss(0.45, 0.85, ring(a, 4, seed + 80 + q) + 0.35 - t * 0.35); let c = art === 0 ? [0.09, 0.008, 0.006] : art < 3 ? [mix(0.50, 0.15, blut), mix(0.37, 0.02, blut), mix(0.23, 0.014, blut)] : art === 3 ? [0.42, 0.24, 0.15] : [0.075, 0.009, 0.006]; c = c.map((v) => v * (0.78 + 0.4 * z)); put(lage(x0 + Math.cos(a * PI2) * rk, y0 + Math.sin(a * PI2) * rk, hh), c); } });
    for (let r = 0; r < R.length - 1; r++) for (let j = 0; j < NK; j++) { const a = b0 + r * NK + j, b = b0 + r * NK + (j + 1) % NK, c = a + NK, d = b + NK; idx.push(a, b, c, b, d, c); }
  });
  // Sehnen- und Gewebestränge: dünne, gebogene Bänder, die aus der Fläche hängen
  const band = (p0, p1, p2, b0, b1, f0, f1, quer) => { const N = 5, s = pos.length / 3; for (let i = 0; i <= N; i++) { const t = i / N, q = [0, 1, 2].map((k) => (1 - t) * (1 - t) * p0[k] + 2 * t * (1 - t) * p1[k] + t * t * p2[k]), b = mix(b0, b1, t) * (0.7 + 0.6 * hz(i, s)) * m, c = f0.map((v, k) => mix(v, f1[k], t) * (0.75 + 0.5 * hz(i + 3, s))); put(q.map((v, k) => v - quer[k] * b), c); put(q.map((v, k) => v + quer[k] * b), c); } for (let i = 0; i < N; i++) { const a = s + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } };
  for (let i = 0; i < 9; i++) { const a = hz(i, seed + 90) * PI2, r = mr * (0.3 + 0.5 * hz(i, seed + 91)), x = Math.cos(a) * r, y = Math.sin(a) * r, l = 0.012 + 0.030 * hz(i, seed + 92) ** 2, a2 = a + (hz(i, seed + 93) - 0.5) * 2.4, dx = Math.cos(a2), dy = Math.sin(a2), sehne = i % 3 === 0, f = sehne ? [0.34, 0.20, 0.13] : [0.12, 0.009, 0.007]; band(lage(x, y, 0.006), lage(x + dx * l * 0.15, y + dy * l * 0.15, 0.006 + l), lage(x + dx * l * 0.75, y + dy * l * 0.75, 0.004 + l * 0.8), sehne ? 0.0016 : 0.0026, 0.0007, f, [0.09, 0.008, 0.006], [0, 1, 2].map((q) => -u[q] * dy + w[q] * dx)); }
  // Stofffetzen am Rand: ungleich lange, blutgetränkte Streifen, dazwischen kurze Fransen
  if (fetzen) for (let i = 0; i < 44; i++) { const a = (i + hz(i, seed + 100) * 0.7) / 44, lap = hz(i, seed + 101), l = lap > 0.8 ? 0.022 + 0.030 * hz(i, 3) : 0.004 + 0.012 * lap, p = ort(1.0, a, -0.002), aus = (hz(i, seed + 102) - 0.42) * 0.8, ra = [0, 1, 2].map((q) => u[q] * Math.cos(a * PI2) + w[q] * Math.sin(a * PI2)), ta = [0, 1, 2].map((q) => -u[q] * Math.sin(a * PI2) + w[q] * Math.cos(a * PI2)), k = p.map((v, q) => v + (n[q] * l * 0.6 + ra[q] * l * aus * 0.3) * m), e = p.map((v, q) => v + (n[q] * l * 0.9 + ra[q] * l * aus + ta[q] * l * (hz(i, 9) - 0.5) * 0.6) * m), b = lap > 0.8 ? 0.006 + 0.006 * hz(i, 5) : 0.0012 + 0.0035 * hz(i, 6); band(p, k, e, b, b * 0.25, [0.034, 0.0045, 0.004], [0.022, 0.0035, 0.003], ta); }
  return { pos, col, idx };
}
