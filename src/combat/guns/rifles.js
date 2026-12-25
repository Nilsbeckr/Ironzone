
// Gemeinsame Anbauteile der Gewehre: Zweibein (Formen in tools/formen/anbau.mjs).

/** Zweibein; Beine = bewegliche Teile 'bipodL'/'bipodR'. fwd = eingeklappt nach vorn zur Mündung, sonst nach hinten (Maschinengewehr).
 *  Die Ego-Ansicht klappt sie in Richtung leg.userData.fold aus. lager = Querlager mitbauen (beim Aufsatz übernimmt das der Kopf). */
export function bipod(k, R, x, y, z, key = 'gun', len = 0.19, fwd = false, lager = true) {
  const n = !fwd ? 'beinmg' : len > 0.23 ? 'beinamr' : 'bein', voll = { bein: 0.2, beinmg: 0.19, beinamr: 0.26 }[n], F = (p, key2, part, px = 0, py = 0, pz = 0) => k.form(p, key2, 'anbau', part, px, py, pz);
  if (lager) F(R, key, x > 0.018 ? 'zb_lager_amr' : 'zb_lager_mg', 0, y, z);
  for (const sx of [-1, 1]) {
    const leg = k.part(sx < 0 ? 'bipodL' : 'bipodR', sx * x, y, z); Object.assign(leg.userData, { fold: fwd ? -1 : 1, len });
    for (const [key2, t] of [[key, '_r'], ['steel', '_i'], ['rubber', '_s'], ...(k.d ? [['gun', '_d']] : [])]) { const m = F(leg, key2, n + t); m.scale.z = len / voll; if (t === '_i' || t === '_s') m.userData.aus = true; }   // Innenrohr und Fuß fahren aus
  }
}
const SPREIZ = 0.37, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), weich = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
/** Zweibein stellen. t: 0 = eingeklappt, 1 = steht; hoehe = Drehpunkt über dem Boden (m); neig = Neigung der Waffe (+ = Mündung oben).
 *  Die Beine schwenken herunter, spreizen sich, bleiben senkrecht zum Boden und fahren so weit aus, dass die Füße aufstehen. */
export function stelleZweibein(parts, t, hoehe, neig = 0) {
  const b = weich(0, 0.7, t), c = weich(0.55, 1, t), L = Math.max(0.05, hoehe) / Math.cos(SPREIZ);
  for (const [nm, sx] of [['bipodL', -1], ['bipodR', 1]]) {
    const p = parts[nm]; if (!p) continue; const { fold, len } = p.userData, aus = clamp(L - len, 0, 0.11), vor = Math.min(0.9, Math.acos(clamp(L / (len + aus), 0, 1)));
    p.rotation.order = 'ZYX'; p.rotation.set((fold * Math.PI / 2 + vor - clamp(neig, -0.5, 0.5)) * b, 0, sx * SPREIZ * b);   // erst herunterschwenken, dann spreizen
    for (const m of p.children) if (m.userData.aus) m.position.z = fold * aus * c;
  }
}
