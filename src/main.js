import * as THREE from 'three';
import { G } from './core/context.js';
import './core/shaderopt.js';   // globale Shader-Abkürzungen (vor dem ersten Kompilieren)
import { Input, ACTIONS } from './core/input.js';
import { Audio } from './core/audio.js';
import { Effects } from './combat/effects.js';
import { caseMesh, CAL } from './combat/casings.js';
import { Ballistics } from './combat/ballistics.js';
import { Grenades } from './combat/grenades.js';
import { Rockets } from './combat/rockets.js';
import { Pickups } from './combat/pickups.js';
import { Destructibles } from './world/destructibles.js';
import { WEAPONS, PRIMARIES, SECONDARIES, HEAVIES, Weapon, buildGun } from './combat/weapons.js';
import { botPresets } from './combat/attachments.js';
import { buildGunLOD } from './combat/guns/index.js';
import { Ragdolls } from './actors/ragdoll.js';
import { Player } from './actors/player.js';
import { RADIUS } from './actors/soldier.js';
import { NavGrid } from './ai/navgrid.js';
import { Match, BOT_LOADOUT } from './game/match.js';
import { build as buildVision } from './ai/vision.js';
import { AMMO } from './combat/ballistics.js';
import { BR_LOOKS } from './core/camo.js';
import { HUD } from './ui/hud.js';
import { MAPS } from './world/maps/index.js';
import { makeRng } from './core/utils.js';
import { renderIcons } from './ui/icons.js';
import { Showcase } from './ui/showcase.js';
import { Post, QUALITY_NAMES } from './core/post.js';
import { Grass } from './world/grass.js';
import { Atmosphere } from './world/sky.js';
import { preloadSurfaceImages, setGroundMap } from './world/surface.js';
import { preloadSkies } from './world/sky.js';
import { setLod } from './actors/body.js';
import { renderLoadout, Hotbar, InventoryScreen } from './ui/inventory.js';
import { StartMenu, confirmButton } from './ui/startmenu.js';
import { nightEnv, Flashlight, setLensGlow } from './game/night.js';

const $ = (id) => document.getElementById(id);
const surfacesReady = Promise.all([preloadSurfaceImages(), preloadSkies()]);
const params = new URLSearchParams(location.search);
window.G = G; // zum Debuggen in der Konsole
window.__errors = [];
addEventListener('error', (e) => { window.__errors.push(String((e.error && e.error.stack) || e.message).slice(0, 500)); });

// ---------------------------------------------------------------- Einstellungen
try { Object.assign(G.settings, JSON.parse(localStorage.getItem('stahlregen-settings') || '{}')); } catch (e) { /* egal */ }
const saveSettings = () => { try { localStorage.setItem('stahlregen-settings', JSON.stringify(G.settings)); } catch (e) { /* egal */ } };
Input.setBinds(G.settings.binds);

// ---------------------------------------------------------------- Renderer
// Kantenglättung der Leinwand selbst nur ohne Nachbearbeitung („Niedrig“); sonst glättet die Nachbearbeitung (post.js)
const renderer = new THREE.WebGLRenderer({ antialias: G.settings.quality === 0, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;
renderer.toneMapping = THREE.NeutralToneMapping;   // Menü/Waffenbilder; im Spiel filmische Abbildung (siehe render)
renderer.toneMappingExposure = 1.0;
$('app').prepend(renderer.domElement);
const post = G.post = new Post(renderer);
G.renderer = renderer;
const camera = G.camera = new THREE.PerspectiveCamera(G.settings.fov, innerWidth / innerHeight, 0.05, 1500);
// Interne Auflösung je Qualitätsstufe begrenzen (Retina-Displays: 4x Pixel kosten sonst sehr viel)
const DPR_CAP = [1, 1.25, 1.5, 2];
G.slowK = 1;
// Obergrenze: bei genug Reserve bis zur vollen Bildschirmauflösung (Retina), auch über die Grenze der Qualitätsstufe hinaus
const kMax = () => Math.max(1, Math.min(1.4, devicePixelRatio / (DPR_CAP[G.settings.quality] ?? 1.5)));
const dyn = G.dyn = { k: Math.max(0.8, Math.min(kMax(), +G.settings.dynK || 1)),   // gespeicherter Wert nie unter 0,8: ein einmal gedrosselter Lauf (Hintergrund, Stromsparen) soll nicht dauerhaft unscharf machen
  t: [], sum: 0, cool: 0, calm: 0, block: 0, from: 0, fails: 0, tries: 0, ups: 0, stuck: false };   // automatische Auflösung (siehe dynRes)
function resize() {
  // Szene intern in der (automatisch geregelten) Auflösung, Ausgabe immer in voller Bildschirmschärfe: der letzte Nachbearbeitungsschritt skaliert hoch (post.js)
  // (eigene Hochskalierung nur bei deutlichem Abstand: bis 80 % ist die Skalierung des Browsers gleich gut und kostet nichts extra)
  const ipr = Math.min(devicePixelRatio, DPR_CAP[G.settings.quality] ?? 1.5) * G.settings.rscale * (G.settings.dynres !== false ? dyn.k : 1), nat = Math.min(devicePixelRatio, 2), out = G.settings.quality > 0 && ipr < nat * 0.8 ? nat : ipr;
  post.ipr = Math.min(ipr, out); renderer.setPixelRatio(out);
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  if (G.player) { G.player.vmCam.aspect = camera.aspect; G.player.vmCam.updateProjectionMatrix(); }
  post.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize); resize();
Input.init(renderer.domElement);
G.audio = new Audio();
G.hud = new HUD();

// ---------------------------------------------------------------- Menü
const menuState = { mode: 'conquest', map: 'village', diff: 'normal', team: 0, bots: 12, brPlayers: 40, loadout: 'sturmgewehr', secondary: 'pistole', heavy: 'raketenwerfer' };
const MENU_KEY = 'stahlregen-menu';
if (!params.has('test')) try { Object.assign(menuState, JSON.parse(localStorage.getItem(MENU_KEY) || '{}')); } catch (e) { /* egal */ }
if (!PRIMARIES.includes(menuState.loadout)) menuState.loadout = 'sturmgewehr';
if (!SECONDARIES.includes(menuState.secondary)) menuState.secondary = 'pistole';
const saveMenu = () => { if (!params.has('test')) try { localStorage.setItem(MENU_KEY, JSON.stringify(menuState)); } catch (e) { /* egal */ } };
const MODES = [['conquest', 'Eroberung'], ['tdm', 'Team-Deathmatch'], ['ffa', 'Alle gegen alle'], ['br', 'Battle Royale'], ['monster', 'Monster'], ['range', 'Schießstand']];
const DIFFS = [['leicht', 'Leicht'], ['normal', 'Normal'], ['schwer', 'Schwer'], ['elite', 'Elite']];
function chips(el, list, key, extra) {
  el.innerHTML = '';
  for (const [id, label, cls] of list) {
    const c = document.createElement('button'); c.className = 'chip' + (cls ? ' ' + cls : ''); c.textContent = label;
    if (menuState[key] === id) c.classList.add('on');
    c.onclick = () => { menuState[key] = id; G.audio.init(); G.audio.ui(); renderMenu(); extra && extra(); };
    el.appendChild(c);
  }
}
// Spielmodi als Karten mit Symbol, Beschreibung und Kurzinfo
const MODE_INFO = {
  conquest: { d: 'Zwei Teams kämpfen um fünf Flaggenpunkte. Auf eigenen Punkten füllt sich die Munition auf.', m: '2 Teams · Tickets', i: '<path d="M10 36V6"/><path d="M10 7h20l-4 6 4 6H10"/>' },
  tdm: { d: 'Zwei Teams, offenes Gefecht: Wer zuerst das Abschusslimit erreicht, gewinnt.', m: '2 Teams · 15 Minuten', i: '<path d="M8 32 30 10"/><path d="M26 8h6v6"/><path d="M32 32 10 10"/><path d="M8 14V8h6"/><path d="M6 34l6-6M34 34l-6-6"/>' },
  br: { d: 'Bis zu 100 Spieler auf der Insel Sturmhaken. Waffen liegen in Kisten, die Zone schrumpft – nur einer überlebt.', m: 'Jeder gegen jeden', i: '<circle cx="20" cy="20" r="15" stroke-dasharray="4 3"/><circle cx="22" cy="18" r="7"/><path d="M22 18h.01"/>' },
  ffa: { d: 'Keine Teams, jeder kämpft für sich mit voller Ausrüstung. Du setzt immer weit weg und außer Sicht der Gegner ein. Wer zuerst das Abschusslimit erreicht, gewinnt.', m: 'Jeder gegen jeden · 10 Minuten', i: '<circle cx="20" cy="20" r="5"/><circle cx="8" cy="9" r="3"/><circle cx="32" cy="9" r="3"/><circle cx="8" cy="31" r="3"/><circle cx="32" cy="31" r="3"/><path d="M11 12l5 5M29 12l-5 5M11 28l5-5M29 28l-5-5"/>' },
  monster: { d: 'Nacht. Licht gibt nur die Lampe an deiner Waffe. Zombies schlurfen, rennen und kriechen in Wellen auf dich zu und beißen, dazwischen große, vielbeinige Monster, die ihr Opfer zerreißen. Überlebe alle Wellen.', m: 'Allein · Wellen · Nacht', i: '<path d="M12 30c-2-6-1-13 8-16 9 3 10 10 8 16"/><path d="M15 21h.01M25 21h.01"/><path d="M16 27l2 2 2-2 2 2 2-2"/><path d="M8 8l5 6M32 8l-5 6M20 4v6"/>' },
  range: { d: 'Ballistik ausprobieren: Ziele von 25 bis 500 m, Durchschuss-Station, Flugbahnen und Messwerte.', m: 'Training', i: '<circle cx="20" cy="20" r="14"/><circle cx="20" cy="20" r="8"/><circle cx="20" cy="20" r="2"/><path d="M20 2v6M20 32v6M2 20h6M32 20h6"/>' },
};
function modeCards() {
  const el = $('mode-cards'); el.innerHTML = '';
  for (const [id, label] of MODES) {
    const inf = MODE_INFO[id] || { d: '', m: '', i: '' };
    const c = document.createElement('button'); c.className = 'mode' + (menuState.mode === id ? ' on' : '');
    c.innerHTML = `<svg viewBox="0 0 40 40">${inf.i}</svg><div><b>${label}</b><span>${inf.d}</span><em>${inf.m}</em></div>`;
    c.onclick = () => { menuState.mode = id; G.audio.init(); G.audio.ui(); renderMenu(); };
    el.appendChild(c);
  }
}
let showcase = null;
function showcaseInfo(c) {
  const d = c.def, bar = (v) => `<i style="--v:${Math.round(Math.max(0.06, Math.min(1, v)) * 100)}%"></i>`;
  $('showcase-info').innerHTML = `<small>${d.cls}</small><b>${d.name}</b><p>${d.desc}${d.desc.includes(c.ammo) ? '' : ' · ' + c.ammo}</p>` +
    `<div class="st"><span>Feuerrate</span>${bar(d.rpm / 950)}<span>Mündungsgeschw.</span>${bar(d.v0 / 950)}<span>Präzision</span>${bar(1 - d.spread / 2.2)}<span>Gewicht</span>${bar(d.mass / 14)}</div>`;
}

let menu = null;
function renderMenu() {
  modeCards();
  chips($('diff-chips'), DIFFS, 'diff');
  chips($('team-chips'), [[0, 'Blau', 'blue'], [1, 'Rot', 'red']], 'team');
  $('team-chips').parentElement.style.display = menuState.mode === 'br' || menuState.mode === 'ffa' || menuState.mode === 'monster' ? 'none' : '';   // Battle Royale und Alle gegen alle: keine Teams
  const cards = $('map-cards'); cards.innerHTML = '';
  const avail = MAPS.filter((m) => m.modes.includes(menuState.mode));
  if (!avail.find((m) => m.id === menuState.map)) menuState.map = avail[0].id;
  for (const m of avail) {
    const c = document.createElement('button'); c.className = 'card' + (m.id === menuState.map ? ' on' : '');
    c.innerHTML = `<div class="thumb" style="background:url(assets/menu/${m.id}.webp) center/cover,${m.thumb}"></div><div class="ct"><b>${m.name}</b><span>${m.desc}</span></div>`;
    c.onclick = () => { menuState.map = m.id; G.audio.init(); G.audio.ui(); renderMenu(); };
    cards.appendChild(c);
  }
  const range = menuState.mode === 'range' || menuState.mode === 'monster';   // Monster-Modus: die Zahl der Gegner bestimmen die Wellen
  $('bots').disabled = range; $('bots').parentElement.style.opacity = range ? 0.4 : 1;
  botsLabel();
  renderAdvanced();
  if (menu && menu.page === 'play') menu.setPic(menuState.map);
  saveMenu();
}
/** Gefechtseinstellungen: Teamtabelle (Zeilen = Einstellung, Spalten = Blau / Rot) und allgemeine Regeln.
 *  Waffenlisten: [] = Standardausstattung, sonst die angehakten Waffen; ['-'] = nichts angehakt: das Team bekommt keine Waffe dieser Art
 *  (ohne Seitenwaffe trägt jeder Bot ein Messer, ganz ohne Auswahl nur das Messer). */
const ADV_DEF = { botsRed: null, reBlue: 'auto', reRed: 'auto', respawnDelay: 6, killLimit: 'auto', timeLimit: 'auto', ff: false, allyDiff: 'same', wBlue: [], wRed: [], sBlue: [], sRed: [], monLives: 3, monWaves: 10, monBig: 'normal' };
for (const [k, v] of Object.entries(ADV_DEF)) if (menuState[k] === undefined) menuState[k] = Array.isArray(v) ? [] : v;
for (const k of ['sBlue', 'sRed']) if (!Array.isArray(menuState[k])) menuState[k] = menuState[k] && menuState[k] !== 'mix' ? [menuState[k]] : [];   // ältere Speicherstände: eine Seitenwaffe oder 'mix'
const DEF_P = PRIMARIES.filter((id) => BOT_LOADOUT.includes(id)), DEF_S = ['pistole', 'revolver'];   // was die Bots ohne eigene Auswahl tragen
const WGROUP = { Sturmgewehr: 'Sturmgewehre', Kampfgewehr: 'Kampfgewehre', MP: 'Maschinenpistole und MG', MG: 'Maschinenpistole und MG', DMR: 'Präzisionsgewehre', Sniper: 'Präzisionsgewehre', Schrot: 'Schrotflinte' };
function advOpts(mode) {
  const m = menuState, blue = m.bots, red = m.botsRed ?? m.bots, team = [blue, red];
  const re = (v, n) => (v === 'auto' ? (mode === 'conquest' ? Math.max(80, n * 12) : -1) : v);
  const kl = m.killLimit === 'auto' ? Math.max(30, Math.max(blue, red) * 5) : m.killLimit;
  const tl = m.timeLimit === 'auto' ? (mode === 'ffa' ? 600 : 900) : m.timeLimit;
  const tk = [re(m.reBlue, blue), re(m.reRed, red)];
  const pick = (l, all) => { if (!l || !l.length) return null; if (l[0] === '-') return []; const c = l.filter((id) => all.includes(id)); return c.length ? c : null; };   // null = Standard, [] = keine
  return {
    teamSize: team, tickets: Math.max(80, blue * 12),
    ticketsTeam: tk.map((x) => (x < 0 ? Infinity : x)), respawnsTeam: tk,
    killLimit: kl, ffaKills: m.killLimit === 'auto' ? undefined : m.killLimit, timeLimit: tl || 0, respawnDelay: m.respawnDelay, friendlyFire: !!m.ff,
    allyDifficulty: m.allyDiff === 'same' ? null : m.allyDiff,
    botWeapons: [pick(m.wBlue, PRIMARIES), pick(m.wRed, PRIMARIES)], botSecondary: [pick(m.sBlue, SECONDARIES), pick(m.sRed, SECONDARIES)],
  };
}
/** angehakte Waffen einer Liste (leer = Standardausstattung) */
const ticked = (key, all, def) => { const l = menuState[key] || []; return l.length ? l.filter((id) => all.includes(id)) : def; };
function setTicked(key, ids, all, def) {
  const l = all.filter((id) => ids.includes(id));
  menuState[key] = !l.length ? ['-'] : l.length === def.length && def.every((id) => l.includes(id)) ? [] : l;
}
function advChips(el, list, key) {
  for (const [id, label, title] of list) {
    const c = document.createElement('button'); c.className = 'chip sm'; c.textContent = label; if (title) c.title = title;
    if (menuState[key] === id) c.classList.add('on');
    c.dataset.k = key + ':' + id; c.onclick = () => { menuState[key] = id; advChanged(); };
    el.appendChild(c);
  }
}
function advChanged() { G.audio.init(); G.audio.ui(); renderAdvanced(); saveMenu(); }
/** Auswahlfeld mit Pfeilen: ‹ Wert › (spart Platz in den Teamspalten) */
function stepper(list, key, k0) {
  const el = document.createElement('div'); el.className = 'step';
  const i = Math.max(0, list.findIndex(([id]) => id === menuState[key])), go = (d) => { menuState[key] = list[(i + d + list.length) % list.length][0]; advChanged(); };
  const L = document.createElement('button'), R = document.createElement('button'), V = document.createElement('span');
  L.textContent = '‹'; R.textContent = '›'; L.title = 'zurück'; R.title = 'weiter'; L.dataset.k = k0 + '<'; R.dataset.k = k0 + '>'; L.onclick = () => go(-1); R.onclick = () => go(1);
  V.textContent = list[i][1]; el.append(L, V, R); return el;
}
function checkbox(on, k, fn, title = '') { const b = document.createElement('button'); b.className = 'cb' + (on === true ? ' on' : on ? ' part' : ''); b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', on === true ? 'true' : on ? 'mixed' : 'false'); b.dataset.k = k; b.title = title; b.onclick = fn; return b; }
function renderAdvanced() {
  const box = $('adv'); if (!box) return;
  const sc = box.closest('.body'), top = sc ? sc.scrollTop : 0, fk = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  const m = menuState, mode = m.mode, team = mode === 'conquest' || mode === 'tdm', ffa = mode === 'ffa';
  box.parentElement.style.display = team || ffa || mode === 'monster' ? '' : 'none';
  $('play-row').style.display = team ? 'none' : '';   // Teamgrößen, Können und Teamwahl stehen bei Teamspielen in der Tabelle
  box.innerHTML = '';
  if (mode === 'monster') {   // Monster-Modus: nur Leben, Wellen und wie oft die großen Monster kommen (Stärke der Horde = Schwierigkeit)
    const rules = document.createElement('div'); rules.className = 'rules'; rules.innerHTML = '<h5>Monster-Modus</h5>'; box.appendChild(rules);
    const field = (title, list, key) => { const f = document.createElement('div'); f.className = 'afield'; f.innerHTML = `<h4>${title}</h4>`; const c = document.createElement('div'); c.className = 'chips'; f.appendChild(c); advChips(c, list, key); rules.appendChild(f); };
    field('Leben', [[1, '1'], [3, '3'], [5, '5'], [-1, 'unbegrenzt']], 'monLives');
    field('Wellen bis zum Sieg', [[5, '5'], [10, '10'], [20, '20'], [-1, 'endlos']], 'monWaves');
    field('Große Monster', [['wenig', 'selten'], ['normal', 'jede 2. Welle'], ['viel', 'jede Welle']], 'monBig');
    playSum(); requestAnimationFrame(() => { if (sc) sc.scrollTop = top; });
    if (fk) { const f = [...box.querySelectorAll('[data-k]')].find((e) => e.dataset.k === fk); if (f) f.focus({ preventScroll: true }); }
    return;
  }
  // ---- Teamtabelle: eine Spalte je Team (Alle gegen alle: eine Spalte für die Gegner)
  const cols = team ? [{ t: 0, n: 'Blau', c: 'blue', w: 'wBlue', s: 'sBlue', re: 'reBlue' }, { t: 1, n: 'Rot', c: 'red', w: 'wRed', s: 'sRed', re: 'reRed' }] : [{ t: 1, n: 'Gegner', c: 'red', w: 'wRed', s: 'sRed' }];
  const tt = document.createElement('div'); tt.className = 'tt'; tt.style.setProperty('--n', cols.length); box.appendChild(tt);
  const cell = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; if (html) d.innerHTML = html; tt.appendChild(d); return d; };
  const alone = team && (m.team ? m.botsRed ?? m.bots : m.bots) <= 1;   // du allein: Können und Waffen deines Teams spielen keine Rolle
  const row = (label, fill, cls = '', mute = false) => { cell('tl' + cls, label); for (const c of cols) { const d = cell('tc' + cls); if (mute && alone && c.t === m.team) { d.classList.add('na'); d.title = 'ohne Wirkung: du spielst allein'; } fill(d, c); } };
  cell('th0');
  for (const c of cols) {
    const h = cell('th ' + c.c, `<i></i>${c.n}`);
    if (!team) continue;
    if (m.team === c.t) {
      h.insertAdjacentHTML('beforeend', '<small>dein Team</small>');
      // allein gegen das ganze andere Team: eigenes Team = nur du (Regler zählen dich mit)
      const own = c.t === 0 ? m.bots : m.botsRed ?? m.bots, foe = c.t === 0 ? m.botsRed ?? m.bots : m.bots, b = document.createElement('button');
      b.className = 'lnk'; b.dataset.k = 'solo';
      if (own > 1) { b.textContent = 'allein kämpfen'; b.title = 'nur du gegen das ganze andere Team'; b.onclick = () => { if (c.t === 0) { m.botsRed = foe; m.bots = 1; } else { m.bots = foe; m.botsRed = 1; } advChanged(); }; }
      else { b.textContent = 'mit Team'; b.title = 'dein Team wieder so groß wie das andere'; b.onclick = () => { m.bots = foe > 1 ? foe : 12; m.botsRed = null; advChanged(); }; }
      h.appendChild(b);
    } else { const b = document.createElement('button'); b.className = 'lnk'; b.textContent = 'hier spielen'; b.dataset.k = 'team:' + c.t; b.onclick = () => { m.team = c.t; G.audio.init(); G.audio.ui(); renderMenu(); }; h.appendChild(b); }
  }
  if (team) {
    const linked = m.botsRed == null;
    row(`Soldaten<label class="lk"><input type="checkbox" ${linked ? 'checked' : ''} data-k="link"> gleich groß</label>`, (d, c) => {
      const r = document.createElement('input'); r.type = 'range'; r.min = 1; r.max = 40; if (c.t === m.team) r.title = 'Soldaten in deinem Team, du mitgezählt (1 = du allein)'; r.value = c.t === 0 ? m.bots : m.botsRed ?? m.bots; r.dataset.k = 'n' + c.t;
      const v = document.createElement('b'); v.className = 'val'; v.textContent = r.value;
      r.oninput = (e) => { const n = +e.target.value; if (c.t === 0) m.bots = n; else m.botsRed = n; if (linked) { m.bots = n; m.botsRed = null; tt.querySelectorAll('input[type=range]').forEach((x) => { x.value = n; x.nextSibling.textContent = n; }); } else v.textContent = n; playSum(); };
      r.onchange = () => saveMenu(); d.append(r, v);
    });
    tt.querySelector('[data-k=link]').onchange = (e) => { m.botsRed = e.target.checked ? null : m.botsRed ?? m.bots; if (e.target.checked) m.bots = Math.max(m.bots, 1); advChanged(); };
    const RE = [['auto', 'Standard'], [0, mode === 'conquest' ? '0 (1 Leben)' : 'keine (1 Leben)'], [10, '10'], [30, '30'], [60, '60'], [120, '120'], [250, '250'], [-1, 'unbegrenzt']];
    row(mode === 'conquest' ? 'Tickets <small>je Tod eins</small>' : 'Wiedereinstiege', (d, c) => d.appendChild(stepper(RE, c.re, 're' + c.t)));
    const SAME = [['same', 'wie Gegner'], ...DIFFS];
    row('Können', (d, c) => d.appendChild(c.t === m.team ? stepper(SAME, 'allyDiff', 'ad') : stepper(DIFFS, 'diff', 'df')), '', true);
  }
  // ---- Waffen: Zeilen = Waffen nach Gattung, je Team ein Haken; Gattungszeile hakt alle ihre Waffen an oder ab
  const weapons = (title, all, def, key, grouped) => {
    row(`<b>${title}</b>`, (d, c) => {
      const on = ticked(c[key], all, def);
      for (const [lb, ids] of [['alle', all], ['keine', []], ['Standard', def]]) { const b = document.createElement('button'); b.className = 'lnk'; b.textContent = lb; b.dataset.k = c[key] + ':' + lb; b.onclick = () => { setTicked(c[key], ids, all, def); advChanged(); }; d.appendChild(b); }
      if (!on.length) {   // nichts angehakt: diese Waffenart fehlt dem Team; ohne Seitenwaffe gibt es ein Messer
        const prim = key === 'w', other = prim ? ticked(c.s, SECONDARIES, DEF_S) : ticked(c.w, PRIMARIES, DEF_P);
        d.insertAdjacentHTML('beforeend', `<span class="warn">${!other.length ? 'nur Messer' : prim ? 'nur Seitenwaffen' : 'Messer statt Seitenwaffe'}</span>`);
      }
    }, ' hd', true);
    const groups = new Map(); for (const id of all) { const g = grouped ? WGROUP[WEAPONS[id].cls] || WEAPONS[id].cls : ''; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(id); }
    for (const [g, ids] of groups) {
      if (groups.size > 1 && ids.length > 1) row(g, (d, c) => { const on = ticked(c[key], all, def), n = ids.filter((id) => on.includes(id)).length;
        d.appendChild(checkbox(n === ids.length ? true : n ? 'part' : false, c[key] + ':g:' + g, () => { setTicked(c[key], n === ids.length ? on.filter((id) => !ids.includes(id)) : [...on, ...ids], all, def); advChanged(); }, `${g}: alle an oder aus`)); }, ' grp', true);
      for (const id of ids) {
        const W = WEAPONS[id], a = AMMO[W.ammo];
        row(`${W.name}<small>${a ? a.name : ''}</small>`, (d, c) => { const on = ticked(c[key], all, def);
          d.appendChild(checkbox(on.includes(id), c[key] + ':' + id, () => { setTicked(c[key], on.includes(id) ? on.filter((x) => x !== id) : [...on, id], all, def); advChanged(); }, W.name)); }, ' w' + (groups.size > 1 && ids.length > 1 ? ' in' : ''), true);
      }
    }
  };
  weapons('Hauptwaffen', PRIMARIES, DEF_P, 'w', true);
  weapons('Seitenwaffen', SECONDARIES, DEF_S, 's', false);
  // ---- Regeln (für alle gleich)
  const rules = document.createElement('div'); rules.className = 'rules'; rules.innerHTML = '<h5>Regeln</h5>'; box.appendChild(rules);
  const field = (title, fill) => { const f = document.createElement('div'); f.className = 'afield'; f.innerHTML = `<h4>${title}</h4>`; const c = document.createElement('div'); c.className = 'chips'; f.appendChild(c); fill(c); rules.appendChild(f); };
  field('Wartezeit bis Wiedereinstieg', (c) => advChips(c, [[2, '2 s'], [4, '4 s'], [6, '6 s'], [10, '10 s'], [15, '15 s'], [25, '25 s']], 'respawnDelay'));
  if (mode !== 'conquest') field('Abschusslimit', (c) => advChips(c, [['auto', 'Standard'], [15, '15'], [25, '25'], [50, '50'], [100, '100'], [200, '200']], 'killLimit'));
  field('Zeitlimit', (c) => advChips(c, [['auto', 'Standard'], [300, '5 min'], [600, '10 min'], [900, '15 min'], [1800, '30 min'], [0, 'ohne']], 'timeLimit'));
  if (team) field('Eigenbeschuss', (c) => advChips(c, [[false, 'aus'], [true, 'an']], 'ff'));
  const reset = document.createElement('button'); reset.className = 'chip sm reset'; reset.textContent = 'Alles zurücksetzen'; reset.dataset.k = 'reset';
  reset.onclick = () => { for (const [k, v] of Object.entries(ADV_DEF)) m[k] = Array.isArray(v) ? [] : v; advChanged(); };
  box.appendChild(reset);
  playSum();
  requestAnimationFrame(() => { if (sc) sc.scrollTop = top; });
  if (fk) { const f = [...box.querySelectorAll('[data-k]')].find((e) => e.dataset.k === fk); if (f) f.focus({ preventScroll: true }); }   // Tastatur: Fokus bleibt auf dem gedrückten Feld
}
/** Kurzinfo unten neben "Gefecht starten" */
function playSum() {
  const m = menuState, mode = MODES.find((q) => q[0] === m.mode), md = MAPS.find((q) => q.id === m.map), team = m.mode === 'conquest' || m.mode === 'tdm';
  $('quick-info').textContent = `${mode ? mode[1] : ''} · ${md ? md.name : ''}`;
  const n = [m.bots, m.botsRed ?? m.bots], own = n[m.team ? 1 : 0], foe = n[m.team ? 0 : 1];
  $('play-sum').textContent = $('quick-info').textContent + (team ? (own <= 1 ? ` · du allein gegen ${foe}` : ` · ${n[0]} gegen ${n[1]}`) : '');
}
/** Battle Royale kennt keine Teams: der Regler zeigt die Spielerzahl auf der Insel (du + Gegner) */
function botsLabel() {
  const br = menuState.mode === 'br', ffa = menuState.mode === 'ffa', sl = $('bots');
  if (!(menuState.ffaPlayers >= 4)) menuState.ffaPlayers = 10;
  $('bots-label').textContent = br ? 'Spieler auf der Insel' : ffa ? 'Spieler (du + Gegner)' : menuState.botsRed != null ? 'Soldaten Blau' : 'Soldaten pro Team';
  if (br) { sl.min = 10; sl.max = 100; sl.step = 1; sl.value = menuState.brPlayers; } else if (ffa) { sl.min = 4; sl.max = 24; sl.step = 1; sl.value = menuState.ffaPlayers; } else { sl.min = 1; sl.max = 40; sl.step = 1; sl.value = menuState.bots; }
  $('bots-val').textContent = br ? menuState.brPlayers : ffa ? menuState.ffaPlayers : menuState.bots;
}
$('bots').oninput = (e) => { if (menuState.mode === 'br') menuState.brPlayers = +e.target.value; else if (menuState.mode === 'ffa') menuState.ffaPlayers = +e.target.value; else menuState.bots = +e.target.value; $('bots-val').textContent = e.target.value; playSum(); };
$('btn-start').onclick = () => { G.audio.init(); startMatch(); };
$('btn-quick').onclick = () => { G.audio.init(); G.audio.ui(); startMatch(); };
/** Waffenkammer: Auswahl links, gewählte Waffe auf dem Drehteller */
function renderArms() {
  renderLoadout($('arms-list'), menuState, (id) => { G.audio.ui(); saveMenu(); if (showcase) showcase.show(id, menuState.att && menuState.att[id]); const t = $('arms-list').scrollTop; renderArms(); $('arms-list').scrollTop = t; });
}
menu = new StartMenu({
  click: () => { G.audio.init(); G.audio.ui(); },
  page: (p) => { if (p === 'arms') { renderArms(); if (showcase) showcase.show(menuState.loadout, menuState.att && menuState.att[menuState.loadout]); } else if (p === 'play') menu.setPic(menuState.map); },
});

// ---------------------------------------------------------------- Pause / Einstellungen
function syncSettingsUI() {
  const s = G.settings;
  $('sens').value = s.sens; $('sens-val').textContent = s.sens.toFixed(2);
  $('fov').value = s.fov; $('fov-val').textContent = s.fov + '°';
  $('vol').value = s.vol; $('vol-val').textContent = Math.round(s.vol * 100) + '%';
  $('quality').value = s.quality; $('rscale').value = s.rscale; $('invert').checked = s.invert; $('aimassist').checked = s.aimAssist !== false; $('dynres').checked = s.dynres !== false;
  $('fpst').value = String(s.fps || 60); $('showfps').checked = !!s.showFps; $('fpsbox').classList.toggle('hidden', !s.showFps);
}
$('sens').oninput = (e) => { G.settings.sens = +e.target.value; syncSettingsUI(); saveSettings(); };
$('fov').oninput = (e) => { G.settings.fov = +e.target.value; syncSettingsUI(); saveSettings(); };
$('vol').oninput = (e) => { G.settings.vol = +e.target.value; G.audio.setVolume(G.settings.vol); syncSettingsUI(); saveSettings(); };
$('quality').onchange = (e) => { G.settings.quality = +e.target.value; autoQ.manual = true; dyn.stuck = false; dyn.block = dyn.ups = dyn.from = 0; resize(); applyShadows(); setupPost(); saveSettings(); };
$('rscale').onchange = (e) => { G.settings.rscale = +e.target.value; resize(); saveSettings(); };
$('invert').onchange = (e) => { G.settings.invert = e.target.checked; saveSettings(); };
$('dynres').onchange = (e) => { G.settings.dynres = e.target.checked; dyn.k = 1; dyn.stuck = false; dyn.block = dyn.from = dyn.fails = dyn.ups = 0; resize(); saveSettings(); };
$('aimassist').onchange = (e) => { G.settings.aimAssist = e.target.checked; saveSettings(); };
$('fpst').onchange = (e) => { G.settings.fps = +e.target.value; dyn.stuck = false; dyn.block = dyn.from = dyn.fails = dyn.ups = 0; saveSettings(); };
$('showfps').onchange = (e) => { G.settings.showFps = e.target.checked; syncSettingsUI(); saveSettings(); };
/** Steuerung: jede Aktion mit zwei Belegungen; Klick auf ein Feld, dann Taste oder Maustaste drücken (Esc bricht ab, Entf löscht) */
function renderKeys() {
  const box = $('keys-list'); if (!box) return;
  let html = '', grp = '';
  for (const [id, name, , , g] of ACTIONS) {
    if (g !== grp) { grp = g; html += `<h4>${g}</h4>`; }
    const b = Input.binds[id];
    html += `<div class="krow"><span>${name}</span>${[0, 1].map((i) => `<button class="kb${b[i] ? '' : ' empty'}" data-bind="${id}" data-slot="${i}">${Input.name(b[i])}</button>`).join('')}</div>`;
  }
  box.innerHTML = html;
  box.querySelectorAll('[data-bind]').forEach((el) => {
    el.onclick = (e) => {
      e.preventDefault();
      if (Input.capture || performance.now() - (Input.capT || 0) < 400) return;   // der Klick, der gerade eine Maustaste belegt hat
      box.querySelectorAll('.kb.wait').forEach((x) => x.classList.remove('wait'));
      el.classList.add('wait'); el.textContent = 'Taste drücken …';
      setTimeout(() => {   // erst nach diesem Klick zuhören (sonst würde der Klick selbst belegt)
        Input.capture = (code) => {
          const id = el.dataset.bind, slot = +el.dataset.slot;
          if (code === 'Escape') { renderKeys(); return; }
          Input.assign(id, slot, code === 'Delete' || code === 'Backspace' ? '' : code);
          G.settings.binds = Input.diff(); saveSettings(); G.audio && G.audio.ui && G.audio.ui(); renderKeys();
        };
      }, 0);
    };
  });
}
$('keys-reset').onclick = () => { Input.capture = null; Input.setBinds(null); G.settings.binds = {}; saveSettings(); renderKeys(); };
renderKeys();
function openPause() {
  const mode = MODES.find((q) => q[0] === G.match.mode);
  $('pause-info').textContent = `${mode ? mode[1] : ''} · ${G.map.name || ''}`;
  syncSettingsUI(); $('pause').classList.remove('hidden'); $('btn-resume').focus({ preventScroll: true });
  G.paused = true;
}
$('btn-resume').onclick = () => { $('pause').classList.add('hidden'); G.paused = false; Input.lock(); };
confirmButton($('btn-restart'), 'Wirklich neu starten?', () => { $('pause').classList.add('hidden'); startMatch(); });
confirmButton($('btn-quit'), 'Gefecht wirklich verlassen?', () => { $('pause').classList.add('hidden'); quitToMenu(); });
Input.onUnlock = () => {
  if (G.running && !G.paused && $('deploy').classList.contains('hidden') && $('endscreen').classList.contains('hidden') && !G.testMode) openPause();
};
renderer.domElement.addEventListener('click', () => {
  if (G.running && !G.paused && !Input.locked && $('deploy').classList.contains('hidden')) Input.lock();
});

// ---------------------------------------------------------------- Umgebung
let sun = null, atmo = null, grass = null;
function setupEnv(env, map) {
  const scene = G.scene, T = G.terrain;
  // Land hinter dem Kartenrand: Ebene in der mittleren Geländefarbe (auf der Insel liegt sie unter dem Meer)
  const avg = new THREE.Color(0, 0, 0), c = new THREE.Color();
  if (T) { for (let i = 0; i < 60; i++) { const x = (Math.random() - 0.5) * T.size * 0.8, z = (Math.random() - 0.5) * T.size * 0.8; c.set(T.colorFn(x, z, T.heightAt(x, z), 0.05)); avg.add(c); } avg.multiplyScalar(1 / 60); }
  atmo = G.atmo = new Atmosphere(scene, renderer, env, { plainY: map && map.waterLevel !== undefined ? map.waterLevel - 40 : (T ? T.minH - 0.6 : -2), plainColor: T ? avg : undefined });
  sun = atmo.sun;
  G.exposure = env.exposure ?? 0.62; setGroundMap(T);
  applyShadows();
}
function applyShadows() {
  if (!sun) return;
  const q = G.settings.quality;
  renderer.shadowMap.enabled = q > 0;
  sun.castShadow = q > 0 && !G.night;   // nachts wirft nur die Waffenlampe Schatten
  const size = q >= 3 ? 4096 : q === 2 ? 3072 : 2048, ext = q >= 3 ? 72 : q === 2 ? 64 : 58;
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  sun.shadow.mapSize.set(size, size);
  const sc = sun.shadow.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix();
  G.scene && G.scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.needsUpdate = true; } });
}
function updateEnv(dt) {
  const p = camera.position;
  if (atmo) atmo.update(p, G.time, G.wind);
  if (sun) {
    // Schattenkamera folgt dem Spieler, auf Texel-Raster eingerastet (kein Flimmern)
    const ext = sun.shadow.camera.right, texel = ext * 2 / sun.shadow.mapSize.x;
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
    const cx = Math.round((p.x + fwd.x * ext * 0.4) / texel) * texel, cz = Math.round((p.z + fwd.z * ext * 0.4) / texel) * texel;
    sun.target.position.set(cx, 0, cz);
    sun.position.copy(sun.target.position).addScaledVector(sun.userData.dir, 300);
  }
}

// ---------------------------------------------------------------- Spielstart
function disposeScene() {
  if (!G.scene) return;
  G.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  G.scene = null;
}

function startMatch(test = false) {
  $('menu').classList.add('hidden');
  { const q = MODES.find((x) => x[0] === menuState.mode); menu.loading(MAPS.find((x) => x.id === menuState.map) || MAPS[0], q && q[1]); }
  $('loading').classList.remove('hidden'); $('load-text').textContent = 'Karte wird aufgebaut…';
  // Foto-Texturen müssen geladen sein, bevor die Karte ihre Materialien baut
  surfacesReady.then(() => setTimeout(() => {
    disposeScene();
    G.scene = new THREE.Scene();
    G.soldiers = []; G.targets = []; G.time = 0; G.smokes = []; G.water = null; trails.length = 0;
    G.crates = null; G.zone = null; roam = false; endInfo = null; $('victory').classList.add('hidden');
    if (G.killcam) { G.killcam.stop(); G.killcam = null; } G.timeScale = 1; G.slowOn = false; G.slowK = 1;
    const def = MAPS.find((m) => m.id === menuState.map) || MAPS[0];
    G.destruct = new Destructibles();
    const map = def.build();
    G.map = map;
    G.wind = map.wind || { x: 0, z: 0 };
    G.night = menuState.mode === 'monster';   // Monster-Modus: immer Nacht, Licht nur aus der Waffenlampe
    setupEnv(G.night ? nightEnv(map.env, map) : map.env, map);
    G.flashlight = G.night ? new Flashlight(G.scene, G.settings.quality) : null; G.horde = null;
    G.audio.setEnvironment(map.id);
    const chunks = map.builder.finish(G.scene, map.env.fogFar * 1.3);
    // große Karten: weit entfernte Kacheln (im Nebel) gar nicht erst zeichnen; Kleinkram ohne Schatten früher ausblenden
    G.worldChunks = map.big ? chunks.map((m) => { m.geometry.computeBoundingSphere(); const bs = m.geometry.boundingSphere; return { m, c: bs.center, r: bs.radius, far: m.castShadow ? map.env.fogFar * 1.3 : 240 }; }) : null;
    G.destruct.finish(G.scene);
    G.nav = new NavGrid(G.world, map.bounds, 1, map.waterLevel ?? -99);
    G.nav.budget = 99;
    G.effects = new Effects(G.scene);
    G.ballistics = new Ballistics(G.scene);
    G.grenades = new Grenades(G.scene);
    G.rockets = new Rockets(G.scene);
    G.pickups = new Pickups(G.scene);
    G.ragdolls = new Ragdolls();
    // Waffenmodelle der 3. Person (alle Bot-Ausstattungen) jetzt bauen, damit im Spiel beim Erscheinen nichts ruckelt
    for (const id of Object.keys(WEAPONS)) { buildGun(id); for (const a of botPresets(id)) buildGunLOD(WEAPONS[id].mesh || WEAPONS[id].model, a); }
    const mode = menuState.mode;
    if (mode === 'ffa' && params.has('bots')) menuState.ffaPlayers = +params.get('bots');
    const A = advOpts(mode);
    G.match = new Match({ mode, brPlayers: menuState.brPlayers, ffaPlayers: menuState.ffaPlayers ?? 10, botsPerTeam: menuState.bots, difficulty: menuState.diff, playerTeam: menuState.team, ...A,
      lives: menuState.monLives ?? 3, waves: menuState.monWaves ?? 10, big: menuState.monBig || 'normal' });
    G.match.setup();
    if (map.setupMode) map.setupMode(G.match);
    const player = G.player = mode === 'br' || mode === 'ffa' ? new Player(0, 2 + Math.floor(Math.random() * BR_LOOKS)) : new Player(mode === 'monster' ? 0 : menuState.team);
    player.camera = camera;
    G.soldiers.push(player.s);
    if (mode === 'range') G.ballistics.onShotData = (b) => { if (b.owner === player.s) { G.hud.rangeData(b); addTrail(b.track); } };
    G.hud.buildMapImage();
    setupPost();
    grass = G.grass = new Grass(G.scene, G.terrain, G.world, map, G.settings.quality);
    buildVision();   // Sicht der Gegner: Laub und Gras der Karte
    G.hud.onEnd = endMatch;
    resize();
    // Kamera initial über die Karte
    const cb = map.bases ? map.bases[menuState.team] : { x: 0, z: 0 };
    camera.position.set(cb.x, 30, cb.z);
    camera.lookAt(0, 0, 0);
    G.running = true; G.paused = true;
    try { prewarm(); } catch (e) { console.warn('Vorwärmen der Shader fehlgeschlagen', e); }
    $('loading').classList.add('hidden');
    $('rangeinfo').classList.add('hidden');
    G.hud.show(true);
    const solo = mode === 'br' || mode === 'ffa' || mode === 'monster';
    G.hud.el.topbar.classList.toggle('hidden', solo); G.hud.el.alive.classList.toggle('hidden', !solo); G.hud.el.hud.classList.toggle('br', solo);
    if (test || mode === 'range') { deploy(G.match.spawnOptions(player.s.team)[0]); if (test) { G.paused = false; G.testMode = true; } }
    else openDeploy(false);
  }, 30));
}

// Flugbahnen im Schießstand sichtbar machen
const trails = [];
const trailMat = new THREE.LineBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.85 });
function addTrail(pts) {
  if (!pts || pts.length < 2) return;
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), trailMat);
  G.scene.add(line); trails.push(line);
  while (trails.length > 10) { const o = trails.shift(); G.scene.remove(o); o.geometry.dispose(); }
}

// ---------------------------------------------------------------- Einsatz-Bildschirm
let deploySel = null;
function openDeploy(dead) {
  Input.unlock();
  G.paused = true; // Spieler pausiert, die Welt läuft im Einsatz-Zweig weiter
  $('deploy').classList.remove('hidden');
  $('deploy-title').textContent = dead ? 'Gefallen – neue Ausrüstung' : 'Ausrüstung wählen';
  const k = G.player.killer;
  const hz = G.match.mode === 'monster' && G.horde;
  $('deploy-killer').textContent = dead ? (hz ? `${k && k.monster ? 'Zerrissen von einem Monster' : k ? 'Von Zombies gefressen' : 'Gestorben'} · noch ${isFinite(hz.lives) ? hz.lives : '∞'} ${hz.lives === 1 ? 'Leben' : 'Leben'}` : k ? `Ausgeschaltet von ${k.name} (${k.weapon ? k.weapon.def.name : ''})` : 'Ausgeschaltet') : '';
  if (hz && dead) $('deploy-title').textContent = 'Erwischt – neue Ausrüstung';
  inventory.close();
  const br = G.match.mode === 'br', cv = $('deploy-map');
  $('deploy').classList.toggle('br', br);
  $('loadout-list').style.display = br ? 'none' : '';
  $('deploy-info').classList.toggle('hidden', !br);
  $('deploy-map-title').textContent = br ? 'Startpunkt' : 'Einsatzpunkt';
  $('deploy-hint').textContent = br ? 'Klicke auf die Karte, um deinen Startpunkt zu wählen' : G.match.mode === 'ffa' || G.match.mode === 'monster' ? 'Du setzt automatisch weit weg und außer Sicht aller Gegner ein' : 'Klicke auf einen eigenen Punkt (oder die Basis)';
  const res = br ? 840 : 420; if (cv.width !== res) cv.width = cv.height = res;
  if (br) {
    $('deploy-title').textContent = 'Wo wachst du auf?';
    $('deploy-info').innerHTML = `Jeder gegen jeden, keine Teams. Du wachst nur mit einer <b>Pistole</b> auf.<br><br>Waffen, Schutzwesten und Verbände liegen in <b>Kisten</b> (Taste F): vor allem in Gebäuden und an den Orten der Insel.<br><br>Die <b>Zone</b> zieht sich zusammen. Wer außerhalb bleibt, verliert Gesundheit.<br><br>Oben rechts siehst du, wie viele Spieler noch übrig sind. Wo sie sind, zeigt dir niemand.`;
    if (!deploySel || deploySel.type !== 'free') deploySel = { type: 'free', x: 0, z: 0, label: 'Start' };
    drawDeployMap([deploySel]); return;
  }
  renderLoadout($('loadout-list'), menuState, () => { G.audio.ui(); saveMenu(); openDeploy(dead); });
  const opts = G.match.spawnOptions(G.player.s.team);
  if (!deploySel || !opts.find((o) => o.label === deploySel.label)) deploySel = opts[opts.length > 1 ? 1 : 0];
  drawDeployMap(opts);
}
function drawDeployMap(opts) {
  const cv = $('deploy-map'), ctx = cv.getContext('2d'), N = cv.width;
  const img = G.hud.mapImg, half = G.terrain.size / 2, s = N / G.terrain.size;
  ctx.drawImage(img, 0, 0, N, N);
  if (G.match.mode === 'conquest') for (const p of G.map.points) {
    ctx.fillStyle = p.owner === 0 ? '#3b8cff' : p.owner === 1 ? '#ff4a3d' : '#ddd';
    ctx.beginPath(); ctx.arc((p.x + half) * s, (p.z + half) * s, 13, 0, 7); ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = 'bold 16px Rajdhani'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.name, (p.x + half) * s, (p.z + half) * s + 1);
  }
  if (!G.match.solo) for (let t = 0; t < 2; t++) { const b = G.map.bases[t]; ctx.fillStyle = t ? '#ff4a3d' : '#3b8cff'; ctx.fillRect((b.x + half) * s - 9, (b.z + half) * s - 9, 18, 18); }
  const u = N / 420;   // Strichstärken/Schrift an die Kartenauflösung anpassen
  if (G.match.mode === 'br') {   // Ortsnamen der Insel
    ctx.font = `600 ${Math.round(11.5 * u)}px Rajdhani`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3 * u; ctx.lineJoin = 'round';
    for (const p of G.map.points || []) { const px = (p.x + half) * s, pz = (p.z + half) * s - 9 * u; ctx.strokeStyle = 'rgba(10,14,18,.85)'; ctx.strokeText(p.name, px, pz); ctx.fillStyle = '#f1efe6'; ctx.fillText(p.name, px, pz); }
  }
  for (const o of opts) {
    if (o.type === 'safe') continue;   // Alle gegen alle: der Ort wird erst beim Einsetzen bestimmt
    const br = G.match.mode === 'br';
    ctx.strokeStyle = deploySel && o.label === deploySel.label ? '#ffc83d' : 'rgba(255,255,255,.8)'; ctx.lineWidth = (deploySel && o.label === deploySel.label ? 4 : 2) * (br ? u * 0.8 : 1);
    ctx.beginPath(); ctx.arc((o.x + half) * s, (o.z + half) * s, br ? 9 * u : 19, 0, 7); ctx.stroke();
    if (br) { ctx.fillStyle = '#ffc83d'; ctx.beginPath(); ctx.arc((o.x + half) * s, (o.z + half) * s, 2.2 * u, 0, 7); ctx.fill(); }
  }
  if (G.match.mode === 'br' && G.zone) { ctx.strokeStyle = 'rgba(120,180,255,.95)'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.arc((G.zone.cx + half) * s, (G.zone.cz + half) * s, G.zone.r * s, 0, 7); ctx.stroke(); }
  cv.onclick = (e) => {
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * N / s - half, z = (e.clientY - r.top) / r.height * N / s - half;
    if (G.match.mode === 'br') {   // nur an Land: ein Klick ins Wasser rastet auf das nächste Ufer ein
      const n = G.nav.nearest(x, z, 120); if (!n) return;
      const q = G.nav.center(n[0], n[1]); deploySel = { type: 'free', x: q.x, z: q.z, label: 'Start' }; G.audio.ui(); drawDeployMap([deploySel]); return;
    }
    let best = null, bd = 30;
    for (const o of opts) { const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; best = o; } }
    if (best) { deploySel = best; G.audio.ui(); drawDeployMap(opts); }
  };
}
$('btn-deploy').onclick = () => {
  const P = G.player;
  if (P.s.alive || G.time < P.s.respawnAt) return;
  if (G.match.mode === 'tdm' && P.s.deaths > 0) { if (!(G.match.respawns[P.s.team] > 0)) return; G.match.respawns[P.s.team]--; }
  if (G.match.mode === 'conquest' && P.s.deaths > 0 && G.match.tickets[P.s.team] <= 0) return;   // keine Tickets mehr: kein Wiedereinstieg
  if (G.match.mode === 'br') { deploy(deploySel && deploySel.type === 'free' ? deploySel : { type: 'free', x: 0, z: 0, label: 'Start' }); return; }
  const opts = G.match.spawnOptions(P.s.team);
  const sel = opts.find((o) => deploySel && o.label === deploySel.label) || opts[0];
  deploy(sel);
};
function deploy(opt) {
  const P = G.player;
  if (G.match.mode === 'br') { P.s.loadout = null; P.s.secondary = 'pistole'; P.s.att = {}; P.s.heavy = null; }
  else { P.s.loadout = menuState.loadout; P.s.secondary = menuState.secondary; P.s.att = menuState.att || {}; P.s.heavy = HEAVIES.includes(menuState.heavy) ? menuState.heavy : null; }
  G.match.spawnSoldier(P.s, opt);
  P.spawn(P.s.pos.x, P.s.pos.z, P.s.yaw);
  if (G.match.mode === 'br') { G.match.brKit(P.s); P.buildViewModel(); }
  $('deploy').classList.add('hidden');
  G.paused = false;
  Input.enabled = true;
  Input.lock();
  G.audio.init();
}

// Nach einem Sieg geht das Spiel weiter: frei bewegen, Auswertung erst auf Wunsch (Enter) – oder wenn man doch noch fällt
let endInfo = null, roam = false;
function endMatch(title, winner) {
  endInfo = { title, winner };
  const P = G.player;
  if (P && P.s.alive && winner === P.s.team) {
    roam = true;
    $('victory').innerHTML = `<b>${title}</b><span>Du kannst dich weiter frei bewegen · <kbd>Enter</kbd> Auswertung · <kbd>Esc</kbd> Menü</span>`;
    $('victory').classList.remove('hidden');
    G.audio && G.audio.ui('capture');
    return;
  }
  showEndScreen(title, winner);
}
function showEndScreen(title, winner) {
  roam = false; $('victory').classList.add('hidden');
  G.paused = true; Input.unlock();
  $('end-title').textContent = title;
  const pt = G.player.s.team;
  $('end-title').style.color = winner === -2 ? '#ff7a6b' : winner < 0 ? '#fff' : winner === pt ? '#7fc0ff' : '#ff7a6b';
  const s = G.player.s;
  $('end-sub').textContent = G.match.mode === 'conquest' ? `Tickets: Blau ${isFinite(G.match.tickets[0]) ? G.match.tickets[0] : '∞'} – Rot ${isFinite(G.match.tickets[1]) ? G.match.tickets[1] : '∞'}` : G.horde ? `Welle ${G.horde.wave} erreicht` : '';
  const best = [...G.soldiers].sort((a, b) => b.score - a.score)[0], H = G.horde;
  if (H) { $('end-stats').innerHTML = `Zombies: <b>${H.zKills}</b> (davon <b>${H.heads}</b> Kopftreffer) · Monster: <b>${H.mKills}</b> · Tode: <b>${s.deaths}</b> · Punkte: <b>${s.score}</b>`; $('endscreen').classList.remove('hidden'); return; }
  $('end-stats').innerHTML = `Deine Abschüsse: <b>${s.kills}</b> · Tode: <b>${s.deaths}</b> · Punkte: <b>${s.score}</b><br>Bester Soldat: <b>${best.name}</b> (${best.score} Punkte)`;
  $('endscreen').classList.remove('hidden');
}
$('btn-again').onclick = () => { $('endscreen').classList.add('hidden'); startMatch(); };
$('btn-menu').onclick = () => { $('endscreen').classList.add('hidden'); quitToMenu(); };
function quitToMenu() {
  G.running = false; G.paused = true; Input.enabled = false; Input.unlock();
  G.hud.show(false); $('deploy').classList.add('hidden'); $('scoreboard').classList.add('hidden');
  $('menu').classList.remove('hidden');
  renderMenu(); menu.go('home');
}

// ---------------------------------------------------------------- Hauptschleife
const clock = new THREE.Clock();
let fpsAcc = 0, fpsN = 0;
function separate() {
  const S = G.soldiers;
  for (let i = 0; i < S.length; i++) {
    const a = S[i]; if (!a.alive) continue;
    for (let j = i + 1; j < S.length; j++) {
      const b = S[j]; if (!b.alive) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d2 = dx * dx + dz * dz, r = RADIUS * 2;
      if (d2 < r * r && d2 > 1e-6 && Math.abs(a.pos.y - b.pos.y) < 1.5) {
        const d = Math.sqrt(d2), push = (r - d) / 2 / d;
        a.pos.x -= dx * push; a.pos.z -= dz * push; b.pos.x += dx * push; b.pos.z += dz * push;
      }
    }
  }
}

/** Alles, was erst im Gefecht auftaucht (Blut, Wunden, Ragdoll, Explosion, Detailstufen), einmal hinter dem Ladebildschirm zeichnen.
 *  Sonst übersetzt die Grafikkarte die Shader beim ersten Treffer – das Bild steht dann über eine halbe Sekunde. */
function prewarm() {
  const E = G.effects, B = E.gore, V3 = THREE.Vector3, pos0 = camera.position.clone(), q0 = camera.quaternion.clone(), s = G.soldiers.find((x) => x !== G.player.s) || G.player.s;
  const x = pos0.x, z = pos0.z, y = G.terrain.heightAt(x, z), sp = s.pos.clone(), vis = s.root.visible;
  camera.position.set(x, y + 1.7, z + 4.5); camera.lookAt(x, y + 0.8, z); camera.updateMatrixWorld();
  s.pos.set(x, y, z); s.root.visible = true; s.root.position.copy(s.pos); s.updateHitboxes();
  const W = { dep: 1200, rest: 300, through: true, jcm: 50, dia: 0.008, rIn: 0.004, rOut: 0.02, level: 3, rifle: true, p: 4, E: 1500, zone: 'torso' }, d = new V3(0.3, 0, -1).normalize(), P = s.hb.pts;
  const r = G.ragdolls.spawn(P.map((v) => v.clone().add(new V3(1, 0, 0))), new V3(), s.kit, { zone: 'head', point: P[0].clone().add(new V3(1, 0, 0)), dir: d, W: { ...W, zone: 'head' } }, null); r.sever('armL', new V3(0, 1, 0));
  B.hit(P[1].clone(), P[1].clone(), d, W); B.pool(x - 1, y, z, 0.6); B.stain(x, y + 1, z, 0, 0, 1, 0.3, 0); B.bit(x, y + 1, z, 0, 0, 0, 0.01, true); B.run(x, y + 1, z, 0, 0, 1, 0.02, 0.2);
  E.explosion(x - 2, y, z, 0.2); E.spark(x, y + 1, z, 0, 1, 0); E.glass.prewarm(x, y + 1.2, z);   // Glas: Sprungbild, Krümel, Scherbe
  const rk = G.rockets ? Object.values(G.rockets.proto).map((m, i) => { const c = m.clone(); c.position.set(x + i, y + 1, z); G.scene.add(c); return c; }) : [];   // Raketen (eigene Materialien) for (const am of Object.keys(CAL)) E.casing(new V3(x, y + 1, z), new V3(), am); E.chunk(x, y + 1, z, 0, 0, 0, 0x888888, 0.05, 0.05, 0.05); E.decal(x, y + 0.5, z, 0, 0, 1, 0.1, 0x444444); E.muzzle(new V3(x, y + 1.2, z), d, 1, true);
  const vmc = G.player.vmScene ? Object.keys(CAL).map((am, i) => { const m = caseMesh(am); m.position.set(-0.1 + i * 0.03, 0, -0.5); G.player.vmScene.add(m); return m; }) : [];   // Hülsen der Ego-Ansicht (eigene Shader ohne Instanzen)
  E.update(0.016); r.sync(); r.body.update(0.016); s.root.updateMatrixWorld(true);
  const f = G.frame; G.frame = 0; render(0.016); r.bake(); render(0.016); r.unbake(); for (const l of [1, 2, 0]) { r.lod = l; s.lodM && l < 3 && setLod([...s.lodM, ...r.lodM], l); if (s.bb) s.bb.setLod(l); render(0.016); }
  if (s.bb) { s.bb.block('pre'); render(0.016); s.bb.unblock('pre'); }   // Einzelteile (verwundete Figuren) ebenfalls vorwärmen G.frame = f;
  for (const m of vmc) m.removeFromParent();
  for (const m of rk) m.removeFromParent();
  G.ragdolls.clear(); E.clear(); for (const m of E.scorch) E.scene.remove(m.m || m); E.scorch.length = 0; for (const m of E.rings) E.scene.remove(m.m); E.rings.length = 0; for (const L of E.lights) { L.life = 0; L.l.intensity = 0; } G.flashFx = 0;
  s.pos.copy(sp); s.root.visible = vis; s.root.position.copy(sp); camera.position.copy(pos0); camera.quaternion.copy(q0); camera.updateMatrixWorld();
}

/** Automatische Auflösung: hält das Spiel flüssig, indem die interne Auflösung in kleinen Schritten sinkt (höchstens bis 55 %) und bei Reserve wieder steigt.
 *  Bringt eine Senkung nichts (Prozessor ist der Engpass), wird sie zurückgenommen. */
function dynRes(raw) {
  if (G.settings.dynres === false || !G.running || G.paused || G.testMode || document.hidden || raw > 0.25) { dyn.t.length = dyn.sum = 0; return; }
  dyn.t.push(raw * 1000); dyn.sum += raw; dyn.cool -= raw; dyn.block -= raw;
  if (dyn.t.length < 50 && (dyn.sum < 1 || dyn.t.length < 15)) return;   // 50 Bilder oder (bei starkem Ruckeln) 1 Sekunde
  const a = dyn.t.sort((p, q) => p - q), med = a[a.length >> 1]; dyn.t = []; dyn.sum = 0;
  const p25 = a[a.length >> 2]; if (p25 >= 4) dyn.vs = Math.min(dyn.vs || 99, p25);   // kürzester regelmäßiger Bildabstand ≈ Bildwiederholrate des Monitors
  if (dyn.cool > 0) return;
  // Ziel-Bildrate aus den Einstellungen – aber nie schneller als der Monitor kann (sonst würde vergeblich unscharf geregelt);
  // der Monitorwert darf das Ziel höchstens bis 60 FPS anheben (ein langsamer Start täuscht sonst einen langsamen Monitor vor)
  const T = Math.max(1000 / (G.settings.fps || 60), Math.min((dyn.vs || 0) * 0.98, 1000 / 60)), hi = T * 1.05, aim = T * 0.95;
  const set = (k) => { dyn.k = Math.max(0.55, Math.min(kMax(), k)); dyn.cool = 1; dyn.calm = 0; resize(); };
  if (dyn.from) {   // hat die letzte Senkung etwas gebracht?
    const gain = dyn.from / med; dyn.from = 0;
    // bringt Senken nichts (Prozessor ist der Engpass): zurück auf die Schärfe von vor dem Senken – nicht pauschal auf die Grundstufe
    if (gain < 1.04 && ++dyn.fails >= 3) { dyn.fails = 0; dyn.stuck = true; dyn.block = [45, 180, 900][Math.min(dyn.tries++, 2)]; set(Math.max(1, dyn.kBefore || 1)); return; }
    if (gain >= 1.04) dyn.fails = dyn.tries = 0;
  }
  if (med > hi) {
    if (dyn.raised) { dyn.block = [60, 180, 600][Math.min(dyn.ups++, 2)]; dyn.raised = false; set(dyn.kPrev); return; }   // Anheben war zu viel: genau diesen Schritt zurück, immer seltener wieder versuchen
    if (dyn.stuck && dyn.block > 0) return;
    dyn.stuck = false;
    if (dyn.k > 0.56) { if (!dyn.fails) dyn.kBefore = dyn.k; dyn.from = med; set(dyn.k * Math.max(0.75, Math.sqrt(aim / med))); }
  } else {
    if (dyn.calm === 5 && G.settings.dynK !== +dyn.k.toFixed(2)) { G.settings.dynK = +dyn.k.toFixed(2); saveSettings(); }   // bewährter Wert gilt auch beim nächsten Start
    // flüssig: Auflösung schrittweise anheben – zügig (+10 % nach ~3 s), bis eine Anhebung einmal zu viel war, danach vorsichtig
    if (++dyn.calm >= (dyn.ups ? (dyn.k >= 1 ? 10 : 6) : 3)) { dyn.raised = false; if (dyn.k < kMax() - 0.005 && dyn.block <= 0) { dyn.kPrev = dyn.k; set(dyn.k + (dyn.ups ? (dyn.k >= 1 ? 0.05 : 0.07) : 0.1)); dyn.raised = true; } }
  }
}

// Automatische Grafikanpassung: reicht die automatische Auflösung nicht und läuft das Spiel dauerhaft unter ~38 FPS, sinkt die Qualität um eine Stufe.
// Bringt das nichts (z. B. Stromsparmodus mit fester 30-FPS-Grenze), kommt die alte Stufe zurück; gespeichert wird nur ein bestätigter Gewinn.
const autoQ = G.autoQ = { acc: 0, n: 0, maxDt: 0, low: 0, done: 0, manual: false, from: 0, wait: 0 };
function autoQuality(raw) {
  const resOk = G.settings.dynres === false || dyn.k <= 0.56 || dyn.stuck;   // erst die Auflösung ausreizen
  if (!G.running || G.paused || G.testMode || autoQ.manual || G.time < 6 || (!autoQ.from && (autoQ.done >= 2 || G.settings.quality <= 1 || !resOk))) { autoQ.acc = autoQ.n = autoQ.maxDt = autoQ.low = 0; return; }
  if (autoQ.wait > 0) { autoQ.wait -= raw; autoQ.acc = autoQ.n = autoQ.maxDt = 0; return; }
  autoQ.acc += raw; autoQ.n++; autoQ.maxDt = Math.max(autoQ.maxDt, raw);
  if (autoQ.acc < (autoQ.from ? 3 : 1)) return;
  const fps = autoQ.n / autoQ.acc, stall = autoQ.maxDt > 0.2; // Hintergrund-Drosselung nicht mitzählen
  autoQ.acc = autoQ.n = autoQ.maxDt = 0;
  if (stall) return;
  const set = (q) => { G.settings.quality = q; dyn.from = 0; if (!dyn.stuck) dyn.block = dyn.ups = 0; resize(); applyShadows(); setupPost(); };
  if (autoQ.from) {
    const gain = fps / autoQ.from; autoQ.from = 0;
    if (gain < 1.08) { autoQ.done = 2; set(G.settings.quality + 1); return; }
    saveSettings(); G.hud.notify(`Grafik automatisch auf „${QUALITY_NAMES[G.settings.quality]}“ gesenkt (Esc → Einstellungen)`);
    return;
  }
  autoQ.low = fps < 38 ? autoQ.low + 1 : 0;
  if (autoQ.low >= 4) { autoQ.low = 0; autoQ.done++; autoQ.from = fps; autoQ.wait = 2; set(G.settings.quality - 1); }
}
G.debugSetQuality = (q) => { G.settings.quality = q; resize(); applyShadows(); setupPost(); };

const fpsM = { n: 0, t: 0 };   // Bildratenanzeige
function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta();
  // Zeitlupe: Taste Z (weicher Übergang, Sicht und Zielen bleiben in Echtzeit) bzw. Killcam
  if (G.running && !G.paused && Input.actHit('slow')) { G.slowOn = !G.slowOn; }
  G.slowK += ((G.slowOn && G.running ? 0.25 : 1) - G.slowK) * (1 - Math.exp(-Math.min(raw, 0.05) * 9)); if (G.slowK > 0.995) G.slowK = 1;
  $('slowmo').classList.toggle('hidden', !(G.slowOn && G.running));
  const dt = Math.min(raw, 0.05) * Math.min(G.timeScale ?? 1, G.slowK);
  step(dt);
  render(dt);
  dynRes(raw); autoQuality(raw);
  if (G.settings.showFps) {   // Anzeige: Bildrate, Bildzeit und interne Auflösung (Anteil der vollen Bildschirmschärfe)
    const f = fpsM; f.n++; f.t += raw;
    if (f.t >= 0.5) { $('fpsbox').textContent = `${Math.round(f.n / f.t)} FPS · ${(f.t * 1000 / f.n).toFixed(1)} ms · Auflösung ${Math.round(100 * post.pr / Math.min(devicePixelRatio, 2))} %`; f.n = f.t = 0; }
  }
}
/** Simulation unabhängig vom Rendern (auch zum Testen: G.debugStep(n)) */
G.debugStep = (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) step(dt); render(dt); };
/** Testhilfe: Waffe in Slot 0 geben und ausrüsten */
G.debugGive = (id, att = null) => { const P = G.player; P.s.weapons[0] = new Weapon(id, att); P.s.wi = -1; P.s.setWeapon(0); P.buildViewModel(); P.vm.holster = 0; P.s.drawT = 0; };
function step(dt) {
  G.dt = dt;
  if (G.running && !G.paused) {
    G.time += dt; G.frame++;
    G.nav.budget = 3;
    G.audio.frame();
    const P = G.player;
    if (Input.hit('Escape') && !Input.locked) { inventory.close(); openPause(); Input.endFrame(); return; }
    if (Input.actHit('inv')) inventory.toggle();
    P.update(dt);
    if (G.flashlight) { if (Input.actHit('light') && P.s.alive) G.flashlight.toggle(); G.flashlight.update(dt, P); setLensGlow(G.flashlight.k); }
    if (G.map.tick) G.map.tick(dt);
    const cp = camera.position;
    for (const s of G.soldiers) {
      if (!s.alive) continue;
      if (s.brain) s.brain.update(dt);
      s.update(dt);
      // Performance: weit entfernte Bots nur jedes zweite Bild animieren
      const far = s.brain && (s.pos.x - cp.x) ** 2 + (s.pos.z - cp.z) ** 2 > 90 * 90;
      if (!far || (G.frame + s.id) % 2 === 0) { s.animate(far ? dt * 2 : dt); s.updateHitboxes(); }
    }
    separate();
    G.ballistics.update(dt);
    G.grenades.update(dt);
    G.rockets.update(dt);
    G.ragdolls.update(dt);
    G.pickups.update(dt);
    for (const t of G.targets) t.update(dt);
    G.effects.update(dt);
    G.match.update(dt);
    if (!P.s.alive && !G.match.over && P.deadT > 2.5 && G.match.mode === 'br') { G.match.over = true; G.hud.endMatch(-2); }
    else if (!P.s.alive && !G.match.over && P.deadT > 2.5 && $('deploy').classList.contains('hidden') && G.match.mode !== 'range' && !(G.horde && G.horde.noLives)) openDeploy(true);
    if (!P.s.alive && G.match.mode === 'range' && P.deadT > 1.5) deploy(G.match.spawnOptions(P.s.team)[0]);
    if (roam && endInfo && (Input.hit('Enter') || Input.hit('NumpadEnter') || (!P.s.alive && P.deadT > 2.5))) showEndScreen(endInfo.title, endInfo.winner);
    G.hud.update(dt);
    hotbar.update();
    if (inventory.open && (G.frame % 20 === 0 || !P.s.alive)) { if (P.s.alive) inventory.render(); else inventory.close(); }
    Input.endFrame();
  } else if (G.running && !$('deploy').classList.contains('hidden')) {
    // Einsatzbildschirm: Welt läuft weiter (Bots kämpfen), Countdown
    G.time += dt; G.frame++; G.nav.budget = 3;
    for (const s of G.soldiers) { if (!s.alive) continue; if (s.brain) s.brain.update(dt); s.update(dt); s.animate(dt); s.updateHitboxes(); }
    separate();
    G.ballistics.update(dt); G.grenades.update(dt); G.rockets.update(dt); G.ragdolls.update(dt); G.pickups.update(dt); G.effects.update(dt); G.match.update(dt);
    if (G.player.spawned) G.player.deadCam(dt);
    else { // Kameraflug über die Karte vor dem ersten Einsatz
      const a = G.time * 0.04, R = G.terrain.size * 0.42;
      camera.position.set(Math.cos(a) * R, 75, Math.sin(a) * R); camera.lookAt(0, 0, 0);
      camera.fov = G.settings.fov; camera.updateProjectionMatrix();
    }
    const left = G.player.s.respawnAt - G.time, M = G.match, noRe = G.player.s.deaths > 0 && (M.mode === 'tdm' ? !(M.respawns[G.player.s.team] > 0) : M.mode === 'conquest' && M.tickets[G.player.s.team] <= 0);
    $('deploy-timer').textContent = noRe ? 'Keine Wiedereinstiege mehr – dein Team kämpft ohne dich weiter' : left > 0 ? `Einsatz möglich in ${left.toFixed(1)} s` : M.mode === 'tdm' && isFinite(M.respawns[G.player.s.team]) ? `Bereit · noch ${M.respawns[G.player.s.team]} Wiedereinstiege` : 'Bereit';
    $('btn-deploy').disabled = left > 0 || noRe;
    if (G.frame % 30 === 0) drawDeployMap(G.match.mode === 'br' && deploySel ? [deploySel] : G.match.spawnOptions(G.player.s.team));
    Input.endFrame();
  }
}
function setupPost() {
  if (!G.scene) return;
  post.setup(G.settings.quality, G.scene, camera, () => (G.killcam && G.killcam.active && G.running ? { scene: G.killcam.scene, cam: G.killcam.cam } : G.player && G.player.s.alive && G.player.vmRoot.visible && G.running ? { scene: G.player.vmScene, cam: G.player.vmCam } : null));
  nightGrade();
}
/** Nachtbild: kühler, weniger gesättigt, stärkere Vignette */
function nightGrade() { if (post.gtao) post.gtao.enabled = !G.night;   // nachts keine Umgebungsverdeckung: sie dunkelte auch das Lampenlicht ab und kostet einen ganzen Szenendurchgang
  const g = post.grade; if (!g) return; const u = g.material.uniforms; if (G.night) { u.uTint.value.set(0.94, 0.98, 1.07); u.uSat.value = 0.8; u.uVignette.value = 0.36; } else { u.uTint.value.set(1.02, 1.0, 0.97); u.uSat.value = 1; u.uVignette.value = 0.24; } }
function render(dt) {
  // Startbildschirm: 3D-Waffenschau hinter dem Menü
  if (!G.running && !$('menu').classList.contains('hidden')) { if (!showcase || menu.page !== 'arms') return;   // sonst zeigt das Menü Bilder, die Grafikkarte hat Pause
    renderer.shadowMap.autoUpdate = true; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1; showcase.render(dt); return; }
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = (G.exposure ?? 0.62) * 1.55; post.sharp = Math.min(0.75, Math.max(0.3, 0.35 + (1 - post.pr / renderer.getPixelRatio()) * 0.9));   // je stärker hochskaliert wird, desto mehr nachschärfen
  if (post.smaa) post.smaa.enabled = post.pr < 1.7;   // bei Retina-Pixeldichte ist Kantenglättung kaum sichtbar: die Zeit fließt lieber in Auflösung
  // Performance: Schattenkarte nur jedes zweite Bild neu berechnen
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = G.night || G.frame % 2 === 0 || !G.running || G.paused;   // nachts jedes Bild: die Lampe bewegt sich mit dem Blick
  if (G.scene && post.composer) {
    updateEnv(dt);
    if (grass) grass.update();
    if (G.flora) G.flora.update(camera.position, G.time);
    if (G.water) G.water.userData.animate(G.time);
    if (G.worldChunks && G.frame % 8 === 0) { const cp = camera.position; for (const k of G.worldChunks) k.m.visible = cp.distanceTo(k.c) - k.r < k.far; }
    const P = G.player, s = P && P.s;
    const hurt = s && s.alive ? Math.max(0, (45 - s.health) / 45) : 0;
    post.setEffects(hurt * 0.8, s && s.alive ? s.suppression * 0.8 : 0, G.flashFx || 0);
    const st = P && P.scoped && s.alive ? P.scopeT : 0, e = 1 - (1 - st) ** 3;
    G.postScope = post.setScope(st, 0.33 * (0.8 + 0.2 * e), P && P.scopeOff ? P.scopeOff.x : 0, P && P.scopeOff ? P.scopeOff.y : 0);
    G.flashFx = Math.max(0, (G.flashFx || 0) - dt * 2);
    post.render(dt);
  } else if (G.scene) {
    updateEnv(dt);
    if (G.flora) G.flora.update(camera.position, G.time);
    if (G.water) G.water.userData.animate(G.time);
    renderer.clear();
    renderer.render(G.scene, camera);
    if (G.player && G.player.s.alive && G.player.vmRoot.visible && G.running) {
      renderer.clearDepth();
      renderer.render(G.player.vmScene, G.player.vmCam);
    }
  }
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 1) { G.fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
}

// ---------------------------------------------------------------- Los geht's
const hotbar = new Hotbar(), inventory = new InventoryScreen();
$('load-text').textContent = 'Rendere Waffenbilder…';
try { renderIcons(); } catch (e) { console.warn('Waffenbilder konnten nicht erzeugt werden', e); }
$('loading').classList.add('hidden');
try { showcase = new Showcase(renderer); showcase.onChange = showcaseInfo; showcaseInfo(showcase.current); } catch (e) { console.warn('Waffenschau nicht verfügbar', e); }
renderMenu();
syncSettingsUI();
$('menu').classList.remove('hidden');
if (params.has('test')) {
  if (params.get('map')) menuState.map = params.get('map');
  if (params.get('mode')) menuState.mode = params.get('mode');
  if (params.get('bots')) menuState.bots = +params.get('bots');
  if (params.get('players')) menuState.brPlayers = +params.get('players');
  if (params.get('w')) menuState.loadout = params.get('w');
  if (params.has('heavy')) menuState.heavy = params.get('heavy') || null;
  if (params.get('att')) { menuState.att = menuState.att || {}; menuState.att[menuState.loadout] = Object.fromEntries(params.get('att').split(',').map((x) => x.split(':'))); }   // z. B. att=optic:holo,muzzle:sd
  startMatch(true);
}
frame();
