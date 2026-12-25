// Gefecht einrichten: Reiter Modus · Karte · Teams · Waffen · Regeln (je nach Modus), rechts immer die Übersicht des Gefechts mit Startknopf.
// Alles arbeitet auf dem gemeinsamen Zustand (menuState in main.js); Klicks laufen über data-a="aktion:wert", Regler über data-r="feld".
import { WEAPONS, PRIMARIES, SECONDARIES } from '../combat/weapons.js';
import { AMMO } from '../combat/ballistics.js';
import { BOT_LOADOUT } from '../game/match.js';
import { ICONS } from './icons.js';

export const DIFFS = [['leicht', 'Leicht'], ['normal', 'Normal'], ['schwer', 'Schwer'], ['elite', 'Elite']];
export const MODES = [
  { id: 'conquest', n: 'Eroberung', pic: 'village', k: '2 Teams', d: 'Haltet die fünf Flaggen. Wer die Mehrheit hat, lässt die Tickets des Gegners schmelzen.', i: '<path d="M10 36V6"/><path d="M10 7h20l-4 6 4 6H10"/>' },
  { id: 'tdm', n: 'Team-Deathmatch', pic: 'industrie', k: '2 Teams', d: 'Offenes Gefecht. Das Team, das zuerst das Abschusslimit erreicht, gewinnt.', i: '<path d="M8 32 30 10"/><path d="M26 8h6v6"/><path d="M32 32 10 10"/><path d="M8 14V8h6"/><path d="M6 34l6-6M34 34l-6-6"/>' },
  { id: 'ffa', n: 'Alle gegen alle', pic: 'desert', k: 'Jeder für sich', d: 'Keine Teams, volle Ausrüstung. Du steigst immer außer Sicht der Gegner ein.', i: '<circle cx="20" cy="20" r="5"/><circle cx="8" cy="9" r="3"/><circle cx="32" cy="9" r="3"/><circle cx="8" cy="31" r="3"/><circle cx="32" cy="31" r="3"/><path d="M11 12l5 5M29 12l-5 5M11 28l5-5M29 28l-5-5"/>' },
  { id: 'br', n: 'Battle Royale', pic: 'insel', k: 'Bis 100 Spieler', d: 'Drei große Karten, Start nur mit dem Messer. Waffen und Aufsätze liegen herum, die Zone schrumpft. Einer überlebt.', i: '<circle cx="20" cy="20" r="15" stroke-dasharray="4 3"/><circle cx="22" cy="18" r="7"/><path d="M22 18h.01"/>' },
  { id: 'monster', n: 'Monster', pic: 'horror', k: 'Nacht, Wellen', d: 'Nur deine Waffenlampe gibt Licht. Beschütze das Lagerfeuer vor Zombies und Monstern.', i: '<path d="M12 30c-2-6-1-13 8-16 9 3 10 10 8 16"/><path d="M15 21h.01M25 21h.01"/><path d="M16 27l2 2 2-2 2 2 2-2"/><path d="M8 8l5 6M32 8l-5 6M20 4v6"/>' },
  { id: 'range', n: 'Schießstand', pic: 'range', k: 'Training', d: 'Schießhalle mit elf Bahnen bis 300 m. Ein Monitor an jeder Bahn zeigt, wo du getroffen hast.', i: '<circle cx="20" cy="20" r="14"/><circle cx="20" cy="20" r="8"/><circle cx="20" cy="20" r="2"/><path d="M20 2v6M20 32v6M2 20h6M32 20h6"/>' },
];
/** Gefechtsentfernungen je Karte (nah, mittel, weit; 0…1) und Größe – reine Anzeige */
const ORT = { provinz: [0.5, 0.8, 1, 'sehr groß'], herbsttal: [0.7, 0.85, 0.9, 'sehr groß'], village: [0.55, 0.85, 0.6, 'mittel'], forest: [0.75, 0.7, 0.3, 'mittel'], harbor: [0.95, 0.65, 0.35, 'mittel'], desert: [0.7, 0.75, 0.75, 'mittel'], industrie: [0.8, 0.8, 0.5, 'mittel'], pass: [0.45, 0.8, 0.95, 'groß'],
  insel: [0.6, 0.85, 0.95, 'sehr groß'], horror: [0.95, 0.4, 0.1, 'mittel'], range: [0.2, 0.6, 1, 'klein'], buero: [1, 0.5, 0.1, 'klein'] };
const ADV_DEF = { botsRed: null, reBlue: 'auto', reRed: 'auto', reFfa: 'auto', runden: 1, respawnDelay: 6, killLimit: 'auto', timeLimit: 'auto', ff: false, allyDiff: 'same', wBlue: [], wRed: [], sBlue: [], sRed: [], monLives: 3, monWaves: 10, monBig: 'normal' };
// Waffenlisten: [] = Standardausstattung, sonst die gewählten Waffen; ['-'] = keine: Das Team bekommt keine Waffe dieser Art
// (ohne Seitenwaffe trägt jeder Bot ein Messer, ganz ohne Auswahl nur das Messer).
const DEF_P = PRIMARIES.filter((id) => BOT_LOADOUT.includes(id)), DEF_S = ['pistole', 'revolver'];
const GRUPPE = { Sturmgewehr: 'Sturmgewehre', Kampfgewehr: 'Kampfgewehre', MP: 'MP und MG', MG: 'MP und MG', DMR: 'Präzision', Sniper: 'Präzision', Schrot: 'Schrot' };
// Voreinstellungen für Teamspiele: ein Klick stellt mehrere Regeln zusammen um
const VOR = [
  { id: 'std', n: 'Standard', d: '12 gegen 12', f: { bots: 12, botsRed: null, reBlue: 'auto', reRed: 'auto', runden: 1, respawnDelay: 6, killLimit: 'auto', timeLimit: 'auto', ff: false } },
  { id: 'kurz', n: 'Schnell', d: '6 gegen 6, 5 min', f: { bots: 6, botsRed: null, reBlue: 'auto', reRed: 'auto', runden: 1, respawnDelay: 4, killLimit: 'auto', timeLimit: 300, ff: false } },
  { id: 'gross', n: 'Großgefecht', d: '30 gegen 30', f: { bots: 30, botsRed: null, reBlue: 'auto', reRed: 'auto', runden: 1, respawnDelay: 6, killLimit: 'auto', timeLimit: 1800, ff: false } },
  { id: 'allein', n: 'Einzelkämpfer', d: 'du gegen 12', solo: 12, f: { respawnDelay: 4, timeLimit: 'auto', ff: false } },
  { id: 'hart', n: 'Hart', d: 'ein Leben, Eigenbeschuss', f: { bots: 12, botsRed: null, reBlue: 0, reRed: 0, runden: 1, respawnDelay: 6, timeLimit: 'auto', ff: true } },
];

export function vorbelegen(m) {
  for (const [k, v] of Object.entries(ADV_DEF)) if (m[k] === undefined) m[k] = Array.isArray(v) ? [] : v;
  for (const k of ['sBlue', 'sRed']) if (!Array.isArray(m[k])) m[k] = m[k] && m[k] !== 'mix' ? [m[k]] : [];   // ältere Speicherstände: eine Seitenwaffe oder 'mix'
  if (!(m.ffaPlayers >= 4)) m.ffaPlayers = 10;
}
/** Einstellungen in die Form bringen, die Match versteht */
export function advOpts(m, mode) {
  const blue = m.bots, red = m.botsRed ?? m.bots, team = [blue, red];
  const leben = (v) => (v === 0 ? 1 : v === 'l3' ? 3 : Infinity), feste = mode === 'ffa' ? [leben(m.reFfa), leben(m.reFfa)] : [leben(m.reBlue), leben(m.reRed)];
  const re = (v, n) => (v === 'auto' || v === 0 || v === 'l3' ? (mode === 'conquest' ? Math.max(80, n * 12) : -1) : v);
  const kl = m.killLimit === 'auto' ? Math.max(30, Math.max(blue, red) * 5) : m.killLimit;
  const tl = m.timeLimit === 'auto' ? (mode === 'ffa' ? 600 : 900) : m.timeLimit;
  const tk = [re(m.reBlue, blue), re(m.reRed, red)];
  const pick = (l, all) => { if (!l || !l.length) return null; if (l[0] === '-') return []; const c = l.filter((id) => all.includes(id)); return c.length ? c : null; };   // null = Standard, [] = keine
  return {
    leben: feste, runden: feste[0] === 1 && feste[1] === 1 ? m.runden || 1 : 1,
    teamSize: team, tickets: Math.max(80, blue * 12),
    ticketsTeam: tk.map((x) => (x < 0 ? Infinity : x)), respawnsTeam: tk,
    killLimit: kl, ffaKills: m.killLimit === 'auto' ? undefined : m.killLimit, timeLimit: tl || 0, respawnDelay: m.respawnDelay, friendlyFire: !!m.ff,
    allyDifficulty: m.allyDiff === 'same' ? null : m.allyDiff,
    botWeapons: [pick(m.wBlue, PRIMARIES), pick(m.wRed, PRIMARIES)], botSecondary: [pick(m.sBlue, SECONDARIES), pick(m.sRed, SECONDARIES)],
  };
}
const ticked = (l, all, def) => (l && l.length ? l.filter((id) => all.includes(id)) : def);
const istTeam = (mode) => mode === 'conquest' || mode === 'tdm';
const teams = (m) => [m.bots, m.botsRed ?? m.bots];
const label = (list, v) => (list.find(([id]) => id === v) || list[0])[1];
const symbol = (i, c = '') => `<svg class="sy ${c}" viewBox="0 0 40 40">${i}</svg>`;
const balken = (n) => `<span class="lv" data-n="${n}"><i></i><i></i><i></i><i></i></span>`;
const stufe = (d) => DIFFS.findIndex(([id]) => id === d) + 1;
/** kurze Zeile „12 gegen 12“, „du gegen 20“, „40 Spieler“ */
export function kurz(m) {
  if (istTeam(m.mode)) { const n = teams(m), own = n[m.team ? 1 : 0], foe = n[m.team ? 0 : 1]; return own <= 1 ? `Du allein gegen ${foe}` : `${n[0]} gegen ${n[1]}`; }
  return m.mode === 'br' ? `${m.brPlayers} Spieler` : m.mode === 'ffa' ? `${m.ffaPlayers} Spieler` : m.mode === 'monster' ? (m.monWaves < 0 ? 'Endlose Wellen' : `${m.monWaves} Wellen`) : 'Freies Üben';
}

export class Gefecht {
  /** o: { maps, state, save(), click(), start(), map(id) Hintergrund wechseln } */
  constructor(o) {
    Object.assign(this, o); this.tab = 'modus'; this.wt = null; this.el = document.getElementById('gf'); vorbelegen(this.state);
    this.el.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { this.click(); this.tu(b.dataset.a); } });
    this.el.addEventListener('input', (e) => { if (e.target.dataset.r) this.regler(e.target); });
    this.el.addEventListener('change', (e) => { if (e.target.dataset.r) this.render(); });
  }
  reiter() {
    const mode = this.state.mode, R = [['modus', 'Modus'], ['karte', 'Karte']];
    if (istTeam(mode)) R.push(['teams', 'Teams'], ['waffen', 'Waffen'], ['regeln', 'Regeln']); else if (mode === 'ffa') R.push(['gegner', 'Gegner'], ['waffen', 'Waffen'], ['regeln', 'Regeln']); else if (mode === 'br') R.push(['gegner', 'Gegner']); else if (mode === 'monster') R.push(['horde', 'Horde']);
    return R;
  }
  weiter(d) { const R = this.reiter(), i = R.findIndex(([id]) => id === this.tab); this.tab = R[Math.max(0, Math.min(R.length - 1, i + d))][0]; this.render(); }
  tu(a) {
    const m = this.state, i = a.indexOf(':'), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? '' : a.slice(i + 1);
    if (k === 'tab') this.tab = v; else if (k === 'next') return this.weiter(1); else if (k === 'start') return this.start();
    else if (k === 'mode') { m.mode = v; if (this.wt !== null && !istTeam(v)) this.wt = null; }
    else if (k === 'map') m.map = v;
    else if (k === 'team') m.team = +v;
    else if (k === 'set') { const [f, j] = [v.slice(0, v.indexOf('=')), v.slice(v.indexOf('=') + 1)]; m[f] = JSON.parse(j); if ((f === 'reBlue' || f === 'reRed') && m[f] !== 0) m.runden = 1; }
    else if (k === 'leben') { const w = v === '1' || v === 'bo3' ? 0 : v === '3' ? 'l3' : 'auto'; if (istTeam(m.mode)) m.reBlue = m.reRed = w; else m.reFfa = w; m.runden = v === 'bo3' ? 3 : 1; }
    else if (k === 'solo') this.solo(+v);
    else if (k === 'link') m.botsRed = m.botsRed == null ? m.bots : null;
    else if (k === 'pm') { const [f, d] = v.split(','), n = teams(m); this.zahl(f, (f === 'blau' ? n[0] : f === 'rot' ? n[1] : m[f]) + +d); }
    else if (k === 'vor') { const P = VOR.find((p) => p.id === v); Object.assign(m, P.f); if (P.solo) { m.reBlue = m.reRed = 'auto'; m.runden = 1; m.killLimit = 'auto'; this.solo(1, P.solo); } }
    else if (k === 'wt') this.wt = +v;
    else if (k === 'w' || k === 'wall' || k === 'wg') this.waffe(k, v);
    else if (k === 'reset') { for (const [f, d] of Object.entries(ADV_DEF)) m[f] = Array.isArray(d) ? [] : d; m.bots = 12; m.diff = 'normal'; }
    this.render(); this.save();
  }
  /** 1 = du allein gegen das ganze andere Team, 0 = dein Team wieder so groß wie das andere */
  solo(an, foe) { const m = this.state, n = teams(m), o = m.team ? 0 : 1, f = foe || Math.max(2, n[o]); if (!an) { m.bots = f > 1 ? f : 12; m.botsRed = null; } else if (m.team) { m.bots = f; m.botsRed = 1; } else { m.bots = 1; m.botsRed = f; } }
  zahl(f, v) {
    const m = this.state, g = f === 'brPlayers' ? [10, 100] : f === 'ffaPlayers' ? [4, 24] : [1, 40]; v = Math.max(g[0], Math.min(g[1], Math.round(v)));
    if (f === 'blau') { if (m.botsRed == null || m.bots === v) m.bots = v; else m.bots = v; } else if (f === 'rot') { if (m.botsRed == null) m.bots = v; else m.botsRed = v; } else m[f] = v;
  }
  /** Regler: nur Zahl, Figuren und Übersicht nachführen (kein Neuaufbau, sonst bricht das Ziehen ab) */
  regler(r) {
    this.zahl(r.dataset.r, +r.value); const m = this.state, n = teams(m), q = (s) => this.el.querySelector(s);
    if (istTeam(m.mode)) for (const t of [0, 1]) { const p = q(`.tp[data-t="${t}"]`); if (!p) continue; p.querySelector('.cnt b').textContent = n[t]; p.querySelector('.fig').innerHTML = this.figuren(n[t], t === m.team); const R = p.querySelector('input[type=range]'); if (R !== r) R.value = n[t]; R.style.setProperty('--p', (n[t] - 1) / 39); }
    else { const b = q('.cnt b'); if (b) b.textContent = r.value; const F = q('.fig'); if (F) F.innerHTML = this.figuren(+r.value, true); r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min)); }
    q('.gf-info').innerHTML = this.info(); this.save();
  }
  waffe(k, v) {
    const m = this.state, T = this.wspalten(), [art, id] = v.split(',');
    const def = art === 'w' ? DEF_P : DEF_S, all = art === 'w' ? PRIMARIES : SECONDARIES;
    const cur = ticked(m[T[0][art]], all, def); let neu;
    if (k === 'w') neu = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    else if (k === 'wg') { const g = PRIMARIES.filter((x) => GRUPPE[WEAPONS[x].cls] === id), voll = g.every((x) => cur.includes(x)); neu = voll ? cur.filter((x) => !g.includes(x)) : [...cur, ...g]; }
    else neu = id === 'alle' ? all : id === 'keine' ? [] : def;
    const l = all.filter((x) => neu.includes(x)); for (const c of T) m[c[art]] = !l.length ? ['-'] : l.length === def.length && def.every((x) => l.includes(x)) ? [] : l.slice();
  }
  /** für welche Teams gelten die Waffenkacheln gerade? wt: null/2 = beide, 0 = Blau, 1 = Rot */
  wspalten() { const B = { w: 'wBlue', s: 'sBlue' }, R = { w: 'wRed', s: 'sRed' }; return !istTeam(this.state.mode) ? [R] : this.wt === 0 ? [B] : this.wt === 1 ? [R] : [B, R]; }

  // ------------------------------------------------------------ Darstellung
  figuren(n, du) { let s = ''; for (let i = 0; i < n; i++) s += `<i${du && !i ? ' class="du"' : ''}></i>`; return s; }
  chips(list, f, big = false) { const m = this.state; return `<div class="ch${big ? ' big' : ''}">${list.map(([v, l, sub]) => `<button data-a='set:${f}=${JSON.stringify(v)}' class="${m[f] === v ? 'on' : ''}">${l}${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div>`; }
  koennen(f, list, na = false) { const m = this.state; return `<div class="kn${na ? ' na' : ''}">${list.map(([id, l]) => `<button data-a='set:${f}=${JSON.stringify(id)}' class="${m[f] === id ? 'on' : ''}">${id === 'same' ? '<span class="lv eq">=</span>' : balken(stufe(id))}${l}</button>`).join('')}</div>`; }
  anzahl(f, v, lo, hi) { return `<div class="zr"><button data-a="pm:${f},-1" aria-label="einer weniger">−</button><input type="range" data-r="${f}" min="${lo}" max="${hi}" value="${v}" style="--p:${(v - lo) / (hi - lo)}" aria-label="Anzahl"><button data-a="pm:${f},1" aria-label="einer mehr">+</button></div>`; }
  p_modus() { const m = this.state; return `<div class="mk">${MODES.map((q) => `<button data-a="mode:${q.id}" class="mo ${m.mode === q.id ? 'on' : ''}"><i class="pic" style="background-image:url(assets/menu/${q.pic}.webp)"></i>${symbol(q.i)}<span class="tx"><small>${q.k}</small><b>${q.n}</b><em>${q.d}</em></span></button>`).join('')}</div>`; }
  p_karte() {
    const m = this.state, av = this.maps.filter((x) => x.modes.includes(m.mode)), M = av.find((x) => x.id === m.map) || av[0], o = ORT[M.id] || [0.5, 0.5, 0.5, 'mittel'];
    const e = (n, v) => `<span>${n}</span><i style="--p:${v}"></i>`;
    return `<div class="kg"><div class="kh" style="background-image:url(assets/menu/${M.id}.webp),${M.thumb}"><div class="kt"><b>${M.name}</b><span>${M.desc}</span></div><div class="ke"><small>Gefechtsentfernung</small>${e('nah', o[0])}${e('mittel', o[1])}${e('weit', o[2])}<small>Größe: ${o[3]}</small></div></div>
      <div class="kl" style="--n:${av.length}">${av.map((x) => `<button data-a="map:${x.id}" class="${x.id === M.id ? 'on' : ''}"><i style="background-image:url(assets/menu/${x.id}.webp),${x.thumb}"></i><b>${x.name}</b></button>`).join('')}</div></div>`;
  }
  p_teams() {
    const m = this.state, n = teams(m), RE = [['auto', 'Standard'], [0, '1 Leben'], ['l3', '3 Leben'], [30, '30'], [120, '120'], [-1, '∞']], solo = n[m.team] <= 1;
    const panel = (t) => { const mein = m.team === t;
      return `<section class="tp ${mein ? 'eigen me' : 'feind'}" data-t="${t}"><header><b>${mein ? 'Dein Team' : 'Gegner'}</b>${mein ? '' : `<button class="bt" data-a="team:${t}">Seite wechseln</button>`}</header>
        <div class="cnt"><b>${n[t]}</b><span>${mein && solo ? 'nur du' : 'Soldaten'}</span></div><div class="fig">${this.figuren(n[t], mein)}</div>${this.anzahl(t ? 'rot' : 'blau', n[t], 1, 40)}
        <h4>Können</h4>${mein ? this.koennen('allyDiff', [['same', 'wie Gegner'], ...DIFFS], solo) : this.koennen('diff', DIFFS)}
        <h4>${m.mode === 'conquest' ? 'Tickets' : 'Wiedereinstiege'}</h4>${this.chips(RE, t ? 'reRed' : 'reBlue')}</section>`; };
    return `<div class="vor">${VOR.map((p) => `<button data-a="vor:${p.id}"><b>${p.n}</b><span>${p.d}</span></button>`).join('')}</div><div class="vs">${panel(0)}<div class="mid"><b>VS</b><button data-a="link" class="${m.botsRed == null ? 'on' : ''}" title="Beide Teams gleich groß halten">${symbol('<path d="M17 23l6-6"/><path d="M14 18l-4 4a6 6 0 0 0 8 8l4-4"/><path d="M26 22l4-4a6 6 0 0 0-8-8l-4 4"/>')}gleich groß</button><button data-a="solo:${solo ? 0 : 1}" class="${solo ? 'on' : ''}">${symbol('<circle cx="20" cy="12" r="5"/><path d="M10 34c0-8 4-13 10-13s10 5 10 13"/>')}allein</button></div>${panel(1)}</div>`;
  }
  p_gegner() {
    const m = this.state, br = m.mode === 'br', f = br ? 'brPlayers' : 'ffaPlayers', v = m[f];
    return `<section class="tp solo"><header><b>${br ? 'Spieler auf der Insel' : 'Spieler auf der Karte'}</b><span class="du">Du bist einer davon</span></header><div class="cnt"><b>${v}</b><span>Spieler</span></div><div class="fig">${this.figuren(v, true)}</div>${this.anzahl(f, v, br ? 10 : 4, br ? 100 : 24)}<h4>Können der Gegner</h4>${this.koennen('diff', DIFFS)}</section>`;
  }
  p_horde() {
    const m = this.state, herz = '<svg viewBox="0 0 24 24"><path d="M12 20S3.5 14.6 3.5 8.8A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 8.5 2.4C20.500 14.600 12 20 12 20z"/></svg>';
    const L = [[1, herz], [3, herz.repeat(3)], [5, herz.repeat(5)], [-1, herz + '∞']];
    return `<div class="rg"><section><h4>Deine Leben</h4><div class="ch big hz">${L.map(([v, l]) => `<button data-a="set:monLives=${v}" class="${m.monLives === v ? 'on' : ''}" aria-label="${v < 0 ? 'unbegrenzt' : v}">${l}</button>`).join('')}</div></section>
      <section><h4>Wellen bis zum Sieg</h4>${this.chips([[5, '5', 'kurz'], [10, '10', 'normal'], [20, '20', 'lang'], [-1, '∞', 'endlos']], 'monWaves', true)}</section>
      <section><h4>Große Monster</h4>${this.chips([['wenig', 'selten'], ['normal', 'jede 2. Welle'], ['viel', 'jede Welle']], 'monBig', true)}</section>
      <section><h4>Stärke der Horde</h4>${this.koennen('diff', DIFFS)}</section></div>`;
  }
  p_waffen() {
    const m = this.state, T = this.wspalten(), team = istTeam(m.mode), W = ticked(m[T[0].w], PRIMARIES, DEF_P), S = ticked(m[T[0].s], SECONDARIES, DEF_S);
    const gleich = T.length < 2 || (JSON.stringify(m.wBlue) === JSON.stringify(m.wRed) && JSON.stringify(m.sBlue) === JSON.stringify(m.sRed));
    const tile = (art, id, on) => `<button data-a="${'w:' + art + ',' + id}" class="wt ${on ? 'on' : ''}" role="checkbox" aria-checked="${on}"><img src="${ICONS[id] || ''}" alt=""><b>${WEAPONS[id].name}</b><small>${AMMO[WEAPONS[id].ammo] ? AMMO[WEAPONS[id].ammo].name : ''}</small></button>`;
    const kopf = (n, art, c, all) => `<header><b>${n}</b><span>${c.length} von ${all.length}</span><button class="bt" data-a="wall:${art},alle">alle</button><button class="bt" data-a="wall:${art},std">Standard</button><button class="bt" data-a="wall:${art},keine">keine</button></header>`;
    const warn = !W.length && !S.length ? 'Ohne Waffen kämpfen die Bots nur mit dem Messer.' : !W.length ? 'Ohne Hauptwaffe kämpfen die Bots nur mit der Seitenwaffe.' : !S.length ? 'Ohne Seitenwaffe tragen die Bots ein Messer als Zweitwaffe.' : '';
    return `<div class="wf">${team ? `<div class="ch wtm">${[[null, 'Beide Teams'], [m.team || 0, 'Dein Team'], [1 - (m.team || 0), 'Gegner']].map(([v, l]) => `<button data-a="wt:${v === null ? 2 : v}" class="${(this.wt === null || this.wt === 2 ? null : this.wt) === v ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
      <p class="hw">${gleich ? 'Damit rücken die Bots aus. Deine eigene Waffe wählst du in der Waffenkammer.' : 'Die Teams haben verschiedene Waffen. Hier siehst du die von einem Team, eine Änderung gilt für beide.'}${warn ? ` <b>${warn}</b>` : ''}</p>
      ${kopf('Hauptwaffen', 'w', W, PRIMARIES)}<div class="wg">${PRIMARIES.map((id) => tile('w', id, W.includes(id))).join('')}</div>${kopf('Seitenwaffen', 's', S, SECONDARIES)}<div class="wg">${SECONDARIES.map((id) => tile('s', id, S.includes(id))).join('')}</div></div>`;
  }
  p_regeln() {
    const m = this.state, team = istTeam(m.mode), std = m.mode === 'ffa' ? 600 : 900; if (m.timeLimit === std) m.timeLimit = 'auto';
    const O = advOpts(m, m.mode), L = O.leben, wert = O.runden > 1 ? 'bo3' : L[0] !== L[1] || (team && m.reBlue !== m.reRed) ? '' : isFinite(L[0]) ? String(L[0]) : (team ? m.reBlue : m.reFfa) === 'auto' ? '0' : '', fest = isFinite(L[0]) && isFinite(L[1]);
    const LB = [['0', '∞', m.mode === 'conquest' ? 'solange Tickets da sind' : 'immer wieder einsteigen'], ['1', '1 Leben', 'Last Man Standing'], ['3', '3 Leben', 'zweimal wiederkommen'], ['bo3', 'Best of 3', 'drei Runden mit 1 Leben']];
    return `<div class="rg"><section><h4>Leben je Soldat</h4><div class="ch big">${LB.map(([v, l, d]) => `<button data-a="leben:${v}" class="${wert === v ? 'on' : ''}">${l}<small>${d}</small></button>`).join('')}</div>${wert === '' ? '<p class="hw">Die Teams haben verschiedene Regeln, eingestellt unter „Teams“.</p>' : ''}</section>
      <section><h4>Zeitlimit${O.runden > 1 ? ' je Runde' : ''}</h4>${this.chips([300, 600, 900, 1800, 0].map((t) => [t === std ? 'auto' : t, t ? String(t / 60) : '∞', t ? 'Minuten' : 'ohne Limit']), 'timeLimit', true)}</section>
      ${m.mode !== 'conquest' && !fest ? `<section><h4>Abschusslimit</h4>${this.chips([['auto', 'Auto', 'nach Größe'], [15, '15'], [25, '25'], [50, '50'], [100, '100'], [200, '200']], 'killLimit', true)}</section>` : ''}
      ${L[0] === 1 && L[1] === 1 ? '' : `<section><h4>Wartezeit nach dem Tod</h4>${this.chips([[2, '2 s'], [4, '4 s'], [6, '6 s'], [10, '10 s'], [15, '15 s'], [25, '25 s']], 'respawnDelay', true)}</section>`}
      ${team ? `<section><h4>Eigenbeschuss</h4>${this.chips([[false, 'Aus', 'Kameraden sind geschützt'], [true, 'An', 'jeder Treffer zählt']], 'ff', true)}</section>` : ''}
      <button class="bt rs" data-a="reset">Teams, Waffen und Regeln zurücksetzen</button></div>`;
  }
  /** Übersicht rechts */
  info() {
    const m = this.state, z = [], O = advOpts(m, m.mode), team = istTeam(m.mode), min = O.timeLimit ? O.timeLimit / 60 + ' min' : 'ohne Limit';
    const wz = (a, b) => { const A = ticked(m[a], PRIMARIES, DEF_P).length, B = ticked(m[b], PRIMARIES, DEF_P).length; return A === B ? `${A} Hauptwaffen` : (m.team ? `Du ${B}, Gegner ${A}` : `Du ${A}, Gegner ${B}`); };
    if (team) {
      const n = teams(m), L = O.leben, l = (x) => (isFinite(x) ? x : '∞'); z.push(['Gegner', label(DIFFS, m.diff)]);
      if (isFinite(L[0]) || isFinite(L[1])) z.push(O.runden > 1 ? ['Regel', 'Best of 3'] : L[0] === 1 && L[1] === 1 ? ['Regel', 'Last Man Standing'] : ['Leben', L[0] === L[1] ? `${L[0]} je Soldat` : `${l(L[0])} : ${l(L[1])}`]);
      else if (m.mode === 'conquest') { const t = O.ticketsTeam.map((x) => (isFinite(x) ? Math.max(1, x) : '∞')); z.push(['Tickets', t[0] === t[1] ? t[0] : `${t[0]} : ${t[1]}`]); } else z.push(['Sieg bei', `${O.killLimit} Abschüssen`]);
      z.push(['Zeit', min], ['Waffen', wz('wBlue', 'wRed')], ['Eigenbeschuss', m.ff ? 'an' : 'aus']);
      return `<div class="bal"><b>${n[m.team || 0]}</b><i style="--p:${n[m.team || 0] / (n[0] + n[1])}"></i><b class="feind">${n[1 - (m.team || 0)]}</b></div>${n[m.team] <= 1 ? '<p class="al">Du kämpfst allein</p>' : '<p class="al"></p>'}<dl>${z.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
    }
    if (m.mode === 'ffa') z.push(['Spieler', m.ffaPlayers], ['Gegner', label(DIFFS, m.diff)], ...(isFinite(O.leben[0]) ? [['Regel', O.runden > 1 ? 'Best of 3' : O.leben[0] === 1 ? 'Last Man Standing' : '3 Leben']] : []), ['Zeit', min], ['Waffen', `${ticked(m.wRed, PRIMARIES, DEF_P).length} Hauptwaffen`]);
    if (m.mode === 'br') z.push(['Spieler', m.brPlayers], ['Gegner', label(DIFFS, m.diff)], ['Waffen', 'liegen herum']);
    if (m.mode === 'monster') z.push(['Leben', m.monLives < 0 ? '∞' : m.monLives], ['Wellen', m.monWaves < 0 ? 'endlos' : m.monWaves], ['Horde', label(DIFFS, m.diff)]);
    if (m.mode === 'range') z.push(['Bahnen', '5 bis 300 m'], ['Munition', 'unbegrenzt üben']);
    return `<dl>${z.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
  }
  render() {
    const m = this.state, av = this.maps.filter((x) => x.modes.includes(m.mode)); if (!av.find((x) => x.id === m.map)) m.map = av[0].id;
    const R = this.reiter(); if (!R.find(([id]) => id === this.tab)) this.tab = 'modus'; const M = av.find((x) => x.id === m.map), md = MODES.find((q) => q.id === m.mode), last = R[R.length - 1][0] === this.tab;
    const f = document.activeElement && this.el.contains(document.activeElement) ? document.activeElement.dataset : null, fa = f && (f.a || f.r), pane = this.el.querySelector('.gf-main'), top = pane && this._t === this.tab ? pane.scrollTop : 0; this._t = this.tab;
    this.el.innerHTML = `<nav class="gf-tabs"><kbd>Q</kbd>${R.map(([id, l], i) => `<button data-a="tab:${id}" class="${id === this.tab ? 'on' : ''}"><i>${i + 1}</i>${l}</button>`).join('')}<kbd>E</kbd></nav>
      <div class="gf-main t-${this.tab}">${this['p_' + this.tab]()}</div>
      <aside class="gf-side"><div class="gf-pic" style="background-image:url(assets/menu/${M.id}.webp),${M.thumb}">${symbol(md.i)}<div><small>${md.n}</small><b>${M.name}</b></div></div><div class="gf-info">${this.info()}</div>
      <div class="gf-go">${last ? '' : '<button class="btn" data-a="next">Weiter</button>'}<button class="btn primary" data-a="start" id="btn-start" data-first>Gefecht starten</button></div></aside>`;
    const p2 = this.el.querySelector('.gf-main'); p2.scrollTop = top;
    if (fa) { const b = [...this.el.querySelectorAll('[data-a],[data-r]')].find((x) => (x.dataset.a || x.dataset.r) === fa); if (b) b.focus({ preventScroll: true }); }   // Tastatur: der Fokus bleibt auf dem gedrückten Feld
    this.map && this.map(m.map);
  }
}
