// Aufsätze: Visiere, Mündungsaufsätze, Griffe/Zweibein, Laser-Licht-Modul.
// Die Waffen kommen ohne Optik (nur Kimme und Korn bzw. Klappvisier). Was eine Waffe aufnehmen kann, folgt dem echten Vorbild:
// Schienen (M4, M110, AWM, M82, AUG A3, M249-Deckel), HK-Klauenmontage (G3, MP5), Seitenmontage (AK), Sattelschiene (870), Schlitten (Glock).

/** Werte je Aufsatz. fov = Bildwinkel-Faktor beim Zielen (≈ 1 / Vergrößerung), ads = Zusatzzeit Anschlag (s), mass = kg */
export const ATT = {
  optic: {
    rotpunkt: { name: 'Rotpunktvisier', short: 'Rotpunkt', desc: 'Röhren-Rotpunkt, 1-fach, Punkt 2 MOA', sight: 'dot', fov: 0.6, mass: 0.33, ads: 0.02 },
    holo: { name: 'Holo-Visier', short: 'Holo', desc: 'Holografisch, Ring 65 MOA mit Punkt, großes Fenster', sight: 'dot', fov: 0.6, mass: 0.32, ads: 0.02 },
    mikro: { name: 'Mikro-Rotpunkt', short: 'Mikro', desc: 'Sehr leicht, hohe Montage', sight: 'dot', fov: 0.62, mass: 0.11, ads: 0 },
    reflex: { name: 'Offenes Reflexvisier', short: 'Reflex', desc: 'Große offene Scheibe, federleicht: schneller im Anschlag', sight: 'dot', fov: 0.66, mass: 0.09, ads: -0.02 },
    kompakt: { name: 'Kompaktoptik 4×', short: '4×', desc: '4-fach, beleuchteter Winkel mit Fallmarken', sight: 'scope', fov: 0.29, reticle: 'chevron', mass: 0.45, ads: 0.05 },
    zf: { name: 'Zielfernrohr 3,5–10×', short: '8×', desc: '8-fach, Mil-Dot-Absehen', sight: 'scope', fov: 0.148, reticle: 'mil', mass: 0.75, ads: 0.08 },
    zf2: { name: 'Zielfernrohr 5–25×', short: '12×', desc: '12-fach, 56-mm-Objektiv, Mil-Absehen', sight: 'scope', fov: 0.1, reticle: 'mil2', mass: 1.0, ads: 0.1 },
    pistolenpunkt: { name: 'Pistolen-Rotpunkt', short: 'Rotpunkt', desc: 'Auf dem Schlitten, Punkt 3,25 MOA', sight: 'dot', fov: 0.7, mass: 0.05, ads: 0 },
  },
  muzzle: {
    sd: { name: 'Schalldämpfer', short: 'Dämpfer', desc: 'Leiser, kein Mündungsfeuer, schwerer zu orten', mass: 0.5, ads: 0.03, rise: 0.9 },
    komp: { name: 'Mündungsbremse', short: 'Bremse', desc: 'Weniger Hochschlag, lauter zur Seite', mass: 0.1, ads: 0, rise: 0.84 },
  },
  under: {
    griff: { name: 'Senkrechtgriff', short: 'Griff', desc: 'Weniger Rückstoß, ruhiger aus der Hüfte', mass: 0.15, ads: 0.01, rise: 0.88, hip: 0.88 },
    winkel: { name: 'Winkelgriff', short: 'Winkel', desc: 'Schneller im Anschlag, etwas weniger Rückstoß', mass: 0.1, ads: -0.03, rise: 0.94 },
    zweibein: { name: 'Zweibein', short: 'Zweibein', desc: 'Im Liegen kaum Rückstoß, schwerer', mass: 0.4, ads: 0.03, rise: 0.96, prone: 0.45 },
  },
  mag: {
    lang: { name: 'Verlängertes Magazin', short: 'Mag+', desc: 'Mehr Schuss, kaum schwerer', mass: 0.16, ads: 0.01, reload: 1, cap: { sturmgewehr: 40, ak: 45, bullpup: 42, mp: 40, pistole: 21 } },
    trommel: { name: 'Trommelmagazin', short: 'Trommel', desc: 'Sehr viel Munition, dafür schwer und etwas langsamer beim Wechseln', mass: 0.95, ads: 0.04, reload: 1.12, cap: { sturmgewehr: 60, polymergewehr: 60, ak: 75 } },
  },
  side: {
    laser: { name: 'Laser-Licht-Modul', short: 'Laser', desc: 'Sichtbarer Laser: präziser aus der Hüfte', mass: 0.2, ads: 0.01, hip: 0.74 },
  },
};
export const SLOT_NAMES = { optic: 'Visier', muzzle: 'Mündung', under: 'Unterlauf', side: 'Seite', mag: 'Magazin' };
export const SLOTS = ['optic', 'muzzle', 'under', 'side', 'mag'];

/** Was jede Waffe aufnehmen kann (Reihenfolge = Anzeige) */
export const FITS = {
  sturmgewehr: { optic: ['rotpunkt', 'holo', 'mikro', 'reflex', 'kompakt', 'zf'], muzzle: ['sd', 'komp'], under: ['griff', 'winkel', 'zweibein'], side: ['laser'], mag: ['lang', 'trommel'] },
  ak: { optic: ['rotpunkt', 'holo', 'mikro', 'reflex', 'kompakt'], muzzle: ['sd', 'komp'], mag: ['lang', 'trommel'] },
  bullpup: { optic: ['rotpunkt', 'holo', 'mikro', 'reflex', 'kompakt', 'zf'], muzzle: ['sd', 'komp'], side: ['laser'], mag: ['lang'] },
  leisegewehr: { optic: ['rotpunkt', 'holo', 'mikro', 'reflex', 'kompakt'] },
  autoflinte: { optic: ['rotpunkt', 'holo', 'mikro', 'reflex'] },
  mp: { optic: ['rotpunkt', 'holo', 'mikro', 'reflex'], muzzle: ['sd'], mag: ['lang'] },
  pdw: { optic: ['rotpunkt', 'holo', 'mikro', 'reflex'], muzzle: ['sd'], side: ['laser'] },
  mg: { optic: ['rotpunkt', 'holo', 'reflex', 'kompakt'], muzzle: ['sd'], under: ['griff', 'winkel'], side: ['laser'] },
  kampfgewehr: { optic: ['rotpunkt', 'holo', 'kompakt', 'zf'], muzzle: ['sd', 'komp'], under: ['zweibein'] },
  modulgewehr: { optic: ['rotpunkt', 'holo', 'mikro', 'reflex', 'kompakt', 'zf'], muzzle: ['sd', 'komp'], under: ['griff', 'winkel', 'zweibein'], side: ['laser'] },
  polymergewehr: { optic: ['rotpunkt', 'holo', 'mikro', 'reflex', 'kompakt', 'zf'], muzzle: ['sd', 'komp'], under: ['griff', 'winkel', 'zweibein'], side: ['laser'], mag: ['trommel'] },
  dmr: { optic: ['rotpunkt', 'holo', 'kompakt', 'zf', 'zf2'], muzzle: ['sd'], under: ['griff', 'zweibein'], side: ['laser'] },
  sniper: { optic: ['kompakt', 'zf', 'zf2'], muzzle: ['sd'], under: ['zweibein'] },
  amr: { optic: ['kompakt', 'zf', 'zf2'] },
  schrot: { optic: ['rotpunkt', 'holo', 'mikro', 'reflex'] },
  pistole: { optic: ['pistolenpunkt'], muzzle: ['sd'], side: ['laser'], mag: ['lang'] },
  reihenpistole: { optic: ['pistolenpunkt'], side: ['laser'] },
  schwerepistole: { optic: ['pistolenpunkt', 'mikro'], muzzle: ['sd'], side: ['laser'] },
  revolver: {},
};

/** Aufsatz-Konfiguration bereinigen (nur erlaubte Teile) */
export function normAtt(id, att) {
  const f = FITS[id] || {}, out = {};
  if (att) for (const s of SLOTS) if (att[s] && f[s] && f[s].includes(att[s])) out[s] = att[s];
  return out;
}
export const attKey = (att) => (att ? SLOTS.map((s) => att[s] || '').join('.') : '....');
export const hasAtt = (att) => !!att && SLOTS.some((s) => att[s]);

const DEFS = new Map();
/** Wirksame Waffendaten mit Aufsätzen (Prototyp-Kette auf die Grunddaten, gecacht -> gleiche Identität für gleiche Konfiguration) */
export function effDef(base, att) {
  att = normAtt(base.id, att);
  if (!hasAtt(att)) return base;
  const k = base.id + ':' + attKey(att);
  if (DEFS.has(k)) return DEFS.get(k);
  const d = Object.create(base);
  d.att = att; d.attKey = attKey(att);
  let mass = base.mass, ads = base.adsTime, rise = base.rise, hip = base.hip;
  const o = att.optic && ATT.optic[att.optic];
  if (o) { d.sight = o.sight; d.adsFov = o.fov; d.reticle = o.reticle || null; mass += o.mass; ads += o.ads; }
  const m = att.muzzle && ATT.muzzle[att.muzzle];
  if (m) {
    mass += base.model === 'pistol' ? m.mass * 0.4 : m.mass; ads += m.ads; rise *= m.rise;
    if (att.muzzle === 'sd') { d.suppressed = true; d.sound = 'suppressed'; d.v0 = Math.round(base.v0 * 1.01); }
  }
  const u = att.under && ATT.under[att.under];
  if (u) { mass += u.mass; ads += u.ads; rise *= u.rise; if (u.hip) hip *= u.hip; if (u.prone) d.proneRecoil = u.prone; }
  const g = att.mag && ATT.mag[att.mag];
  if (g) { mass += base.model === 'pistol' ? g.mass * 0.4 : g.mass; ads += g.ads; d.mag = g.cap[base.id] || base.mag; d.reload = +(base.reload * g.reload).toFixed(2); d.reloadEmpty = +(base.reloadEmpty * g.reload).toFixed(2); }
  const s = att.side && ATT.side[att.side];
  if (s) { mass += s.mass; ads += s.ads; if (s.hip) hip *= s.hip; d.laser = true; }
  d.mass = +mass.toFixed(2); d.adsTime = +Math.max(0.1, ads).toFixed(3); d.rise = rise; d.hip = hip;
  d.moveMul = base.moveMul - Math.max(0, mass - base.mass) * 0.012;
  d.kick = (base.recoilImpulse / d.mass) * d.rise;
  d.desc = base.desc + ' · ' + SLOTS.filter((x) => att[x]).map((x) => ATT[x][att[x]].name).join(', ');
  DEFS.set(k, d);
  return d;
}

/** Zufällige, plausible Ausstattung (Scharfschützen fast immer mit Zielfernrohr) */
function rollAtt(id, rnd) {
  const f = FITS[id] || {}, a = {};
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  if (f.optic) {
    const scopes = f.optic.filter((o) => o.startsWith('zf')), dots = f.optic.filter((o) => !o.startsWith('zf') && o !== 'kompakt');
    if ((id === 'sniper' || id === 'amr' || id === 'dmr') && scopes.length) a.optic = pick(scopes);
    else if (rnd() < 0.65) a.optic = rnd() < 0.25 && f.optic.includes('kompakt') ? 'kompakt' : pick(dots.length ? dots : f.optic);
  }
  if (f.muzzle && rnd() < 0.3) a.muzzle = pick(f.muzzle);
  if (f.under && rnd() < 0.45) a.under = pick(f.under);
  if (f.side && rnd() < 0.25) a.side = pick(f.side);
  return normAtt(id, a);
}
/** Bots wählen aus wenigen festen Ausstattungen je Waffe – so sind alle Modelle beim Laden der Karte schon gebaut (kein Ruckeln im Spiel) */
const PRESETS = {};
export function botPresets(id) {
  if (!PRESETS[id]) {
    let h = 2166136261; for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
    const seen = new Set(), out = [];
    for (let i = 0; i < 12 && out.length < 3; i++) { const a = rollAtt(id, rnd), k = attKey(a); if (!seen.has(k)) { seen.add(k); out.push(a); } }
    PRESETS[id] = out;
  }
  return PRESETS[id];
}
export function randomAtt(id, rnd = Math.random) { const p = botPresets(id); return p[Math.floor(rnd() * p.length)]; }
