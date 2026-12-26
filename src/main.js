import { gitterBauen } from './combat/halt.js';
import * as THREE from 'three';
import { G, FARBE, istEigen, teamFarbe } from './core/context.js';
import './core/shaderopt.js';
import './core/geteilt.js';
import { lichtLaden, lichtAn, raumSpiegel } from './world/lichtraum.js';   // globale Shader-Abkürzungen (vor dem ersten Kompilieren)
import { Input, ACTIONS } from './core/input.js';
import { Audio } from './core/audio.js';
import { Effects } from './combat/effects.js';
import { flashVorab } from './combat/muzzle.js';
import { caseMesh, CAL } from './combat/casings.js';
import { Ballistics } from './combat/ballistics.js';
import { Grenades } from './combat/grenades.js';
import { Rockets } from './combat/rockets.js';
import { Pickups } from './combat/pickups.js';
import { Destructibles } from './world/destructibles.js';
import { Bewegt } from './world/bewegt.js';
import { Gas } from './world/gas.js';
import { WEAPONS, PRIMARIES, SECONDARIES, HEAVIES, Weapon, buildGun } from './combat/weapons.js';
import { attKey } from './combat/attachments.js';
import { waffenBereit, waffenEtappe } from './combat/guns/index.js';
import { Ragdolls } from './actors/ragdoll.js';
import { Player } from './actors/player.js';
import { RADIUS } from './actors/soldier.js';
import { NavGrid } from './ai/navgrid.js';
import { Match } from './game/match.js';
import { MISSIONEN, missionVon } from './game/missionen.js';
import { zeitText } from './game/einsatzgut.js';
import { build as buildVision } from './ai/vision.js';
import { HUD } from './ui/hud.js';
import { MAPS } from './world/maps/index.js';
import { iconFor } from './ui/icons.js';
import { Showcase } from './ui/showcase.js';
import { Bild, QUALITY_NAMES, gerechnet, uebersetzt, vorab } from './core/bild.js';
import { Schatten } from './core/schatten.js';
import { Indirekt } from './core/indirekt.js';
import { Dunst } from './core/dunst.js';
import { Streu } from './world/streu.js';
import { umland } from './world/umland.js';
import { blickfeld } from './world/sicht.js';
import { Atmosphere, ladeHimmel } from './world/sky.js';
import { ladeFlaechen, setGroundMap, setMoos, setWeathering } from './world/surface.js';
import { ladeAusruestung } from './actors/ausruestung.js';
import { eile, luft, gezeichnet } from './core/laden.js';
import { BR_LOOKS, ladeStoffe } from './core/camo.js';
import { ladePflanzen } from './world/flora.js';
import { Grass, ladeGras } from './world/grass.js';
import { gesichterFertig } from './actors/gesicht.js';
import { ladeFeuer } from './combat/feuer.js';
import { ladeBlut } from './combat/blood.js';
import { setLod } from './actors/body.js';
import { renderLoadout, Hotbar, InventoryScreen } from './ui/inventory.js';
import { StartMenu, confirmButton } from './ui/startmenu.js';
import { Feldzug, stand as feldzugStand } from './ui/feldzug.js';
import { Gefecht, MODES, advOpts, kurz } from './ui/gefecht.js';
import { nightEnv, Flashlight, setLensGlow } from './game/night.js';
import { Absprung } from './game/absprung.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
window.G = G; // zum Debuggen in der Konsole
window.__errors = [];
{ const alt = console.error; console.error = (...a) => { const s = String(a[0]); if (s.includes('Shader Error')) window.__errors.push(s.replace(/[\s\S]*?(ERROR: )/, 'Shader: $1').slice(0, 500)); alt.apply(console, a); }; }   // Shaderfehler wirft three.js nicht, es schreibt sie nur in die Konsole
addEventListener('error', (e) => { window.__errors.push(String((e.error && e.error.stack) || e.message).slice(0, 500)); });
addEventListener('unhandledrejection', (e) => { window.__errors.push(String((e.reason && e.reason.stack) || e.reason).slice(0, 500)); });

// ---------------------------------------------------------------- Einstellungen
try { Object.assign(G.settings, JSON.parse(localStorage.getItem('stahlregen-settings') || '{}')); } catch (e) { /* egal */ }
const saveSettings = () => { try { localStorage.setItem('stahlregen-settings', JSON.stringify(G.settings)); } catch (e) { /* egal */ } };
Input.setBinds(G.settings.binds);

// ---------------------------------------------------------------- Renderer
// Kantenglättung der Leinwand selbst nur ohne Nachbearbeitung („Niedrig“); sonst glättet die Bildkette (core/bild.js)
const renderer = new THREE.WebGLRenderer({ antialias: G.settings.quality === 0, powerPreference: 'high-performance' });
renderer.debug.checkShaderErrors = params.has('test');   // sonst wartet der Prozessor bei jedem Shader auf den Treiber
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;
renderer.toneMapping = THREE.NeutralToneMapping;   // Menü/Waffenbilder; im Spiel filmische Abbildung (siehe render)
renderer.toneMappingExposure = 1.0;
$('app').prepend(renderer.domElement);
const post = G.post = new Bild(renderer), schatten = G.schatten = post.schatten = new Schatten(renderer), indirekt = G.indirekt = post.indirekt = new Indirekt(renderer, schatten), dunst = G.dunst = post.dunst = new Dunst(renderer, schatten, indirekt);
dunst.lampe = () => { const F = G.flashlight, L = F && F.light; return L ? { k: L.intensity, cos: Math.cos(L.angle), pos: F.pos, dir: F.dir, farbe: L.color } : null; };
G.renderer = renderer;
const camera = G.camera = new THREE.PerspectiveCamera(G.settings.fov, innerWidth / innerHeight, 0.05, 3000);
// Interne Auflösung je Qualitätsstufe. Ausgegeben wird immer in voller Bildschirmauflösung: die zeitliche Hochskalierung (bild.js) sammelt die fehlenden Punkte über mehrere Bilder ein
const DPR_CAP = [1, 1, 1.25, 1.5];
G.slowK = 1;
// Obergrenze: bei genug Reserve bis zur vollen Bildschirmauflösung (Retina), auch über die Grenze der Qualitätsstufe hinaus
const kMax = () => Math.max(1, Math.min(1.4, devicePixelRatio / (DPR_CAP[G.settings.quality] ?? 1.5)));
const dyn = G.dyn = { k: Math.max(0.8, Math.min(kMax(), +G.settings.dynK || 1)),   // gespeicherter Wert nie unter 0,8: ein einmal gedrosselter Lauf (Hintergrund, Stromsparen) soll nicht dauerhaft unscharf machen
  t: [], sum: 0, cool: 0, calm: 0, block: 0, from: 0, fails: 0, tries: 0, ups: 0, stuck: false };   // automatische Auflösung (siehe dynRes)
let winzig = false;   // beim Vorwärmen: Bild von wenigen Punkten (einzeln)
function resize() {
  const ipr = Math.min(devicePixelRatio, DPR_CAP[G.settings.quality] ?? 1.5) * G.settings.rscale * (G.settings.dynres !== false ? dyn.k : 1), out = winzig ? 0.1 : G.settings.quality > 0 ? Math.min(devicePixelRatio, 2) : ipr;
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
if (menuState.loadout === 'minigun') menuState.heavy = 'minigun';   // früher Hauptwaffe, jetzt bei den Raketenwerfern
if (!PRIMARIES.includes(menuState.loadout)) menuState.loadout = 'sturmgewehr';
if (!SECONDARIES.includes(menuState.secondary)) menuState.secondary = 'pistole';
const saveMenu = () => { if (!params.has('test')) try { localStorage.setItem(MENU_KEY, JSON.stringify(menuState)); } catch (e) { /* egal */ } };
let showcase = null;
/** Drehteller der Waffenkammer: entsteht erst, wenn man sie öffnet */
function schau() { if (!showcase) try { showcase = new Showcase(renderer); showcase.onChange = showcaseInfo; } catch (e) { console.warn('Waffenschau nicht verfügbar', e); } if (showcase) showcase.show(menuState.loadout, menuState.att && menuState.att[menuState.loadout]); }
function showcaseInfo(c) {
  const d = c.def, bar = (v) => `<i style="--v:${Math.round(Math.max(0.06, Math.min(1, v)) * 100)}%"></i>`;
  $('showcase-info').innerHTML = `<small>${d.cls}</small><b>${d.name}</b><p>${d.desc}${d.desc.includes(c.ammo) ? '' : ' · ' + c.ammo}</p>` +
    `<div class="st"><span>Feuerrate</span>${bar(d.rpm / 950)}<span>Mündungsgeschw.</span>${bar(d.v0 / 950)}<span>Präzision</span>${bar(1 - d.spread / 2.2)}<span>Gewicht</span>${bar(d.mass / 14)}</div>`;
}

let menu = null;
const gefecht = new Gefecht({ maps: MAPS, state: menuState, save: () => { saveMenu(); startseite(); }, click: () => { G.audio.init(); G.audio.ui(); }, start: () => { G.audio.init(); startMatch(); }, map: (id) => { if (menu && menu.page === 'play') menu.setPic(id); } });
function renderMenu() { gefecht.render(); startseite(); saveMenu(); }
/** Startseite: Kacheln zeigen das zuletzt eingestellte Gefecht und die gewählte Waffe */
function startseite() {
  const m = menuState, mode = MODES.find((q) => q.id === m.mode), md = MAPS.find((q) => q.id === m.map) || MAPS[0], W = WEAPONS[m.loadout];
  $('quick-map').textContent = md.name; $('quick-info').textContent = `${mode ? mode.n : ''} · ${kurz(m)}`; const K = feldzugStand(), bild = (id, n) => { $(id).style.backgroundImage = `url(assets/menu/${n}.webp)`; };
  $('home-kstand').textContent = K.fertig ? `${K.fertig} von ${K.n} Missionen geschafft` : `${K.n} Missionen`; $('home-kinfo').textContent = K.fertig === K.n ? `${K.sterne} von ${K.n * 3} Sternen` : `Als Nächstes: ${K.naechste.n}`; $('home-kgo').textContent = K.fertig ? (K.fertig === K.n ? 'Öffnen' : 'Fortsetzen') : 'Beginnen';
  bild('home-gpic', md.modes.includes('conquest') ? md.id : 'village'); bild('home-bpic', md.modes.includes('br') ? md.id : 'insel'); $('home-kpic').style.backgroundImage = `url(assets/menu/kampagne.webp),url(assets/menu/${K.naechste.map}.webp)`;
  $('home-gun').src = iconFor(m.loadout, m.att && m.att[m.loadout]) || ''; $('home-gun-name').textContent = W ? W.name : '';
}
const feldzug = new Feldzug($('kz'), { click: () => { G.audio.init(); G.audio.ui(); }, start: (m) => { G.audio.init(); startMatch(false, m); }, pic: (n) => { if (menu && menu.page === 'kampagne') menu.setPic(n); }, karte: (id) => (MAPS.find((q) => q.id === id) || {}).name });
/** Kacheln der Startseite, die einen Modus vorwählen */
for (const b of document.querySelectorAll('[data-modus]')) b.onclick = () => {
  G.audio.init(); G.audio.ui(); const v = b.dataset.modus, team = ['conquest', 'tdm', 'ffa'];
  if (v !== 'gefecht') gefecht.tu('mode:' + v); else if (!team.includes(menuState.mode)) gefecht.tu('mode:conquest');
  gefecht.tab = v === 'range' || v === 'gefecht' ? 'modus' : 'karte'; menu.go('play');
};
$('btn-quick').onclick = () => { G.audio.init(); G.audio.ui(); startMatch(); };
/** Waffenkammer: Auswahl links, gewählte Waffe auf dem Drehteller */
function renderArms() {
  renderLoadout($('arms-list'), menuState, (id) => { G.audio.ui(); saveMenu(); if (showcase) showcase.show(id, menuState.att && menuState.att[id]); const t = $('arms-list').scrollTop; renderArms(); $('arms-list').scrollTop = t; });
}
menu = new StartMenu({
  click: () => { G.audio.init(); G.audio.ui(); },
  page: (p) => { if (p === 'arms') { renderArms(); schau(); } else if (p === 'play') { gefecht.render(); menu.setPic(menuState.map); } else if (p === 'home') startseite(); else if (p === 'kampagne') feldzug.oeffne(); },
  tab: (d) => { G.audio.ui(); gefecht.weiter(d); },
});

// ---------------------------------------------------------------- Pause / Einstellungen
function syncSettingsUI() {
  const s = G.settings;
  $('sens').value = s.sens; $('sens-val').textContent = s.sens.toFixed(2);
  $('fov').value = s.fov; $('fov-val').textContent = s.fov + '°'; $('kamera').value = String(s.kamera ?? 2);
  $('vol').value = s.vol; $('vol-val').textContent = Math.round(s.vol * 100) + '%';
  $('schuss').value = s.schuss || 'echt'; $('quality').value = s.quality; $('rscale').value = s.rscale; $('invert').checked = s.invert; $('aimassist').checked = s.aimAssist !== false; $('dynres').checked = s.dynres !== false;
  $('fpst').value = String(s.fps || 60); $('showfps').checked = !!s.showFps; $('fpsbox').classList.toggle('hidden', !s.showFps);
}
$('sens').oninput = (e) => { G.settings.sens = +e.target.value; syncSettingsUI(); saveSettings(); };
$('fov').oninput = (e) => { G.settings.fov = +e.target.value; syncSettingsUI(); saveSettings(); };
$('kamera').onchange = (e) => { G.settings.kamera = +e.target.value; bildLook(); saveSettings(); };
$('vol').oninput = (e) => { G.settings.vol = +e.target.value; G.audio.setVolume(G.settings.vol); syncSettingsUI(); saveSettings(); };
$('schuss').onchange = (e) => { G.settings.schuss = e.target.value; saveSettings(); };
$('schuss-probe').onclick = (e) => { e.preventDefault(); G.audio.init(); const w = G.player && G.player.weapon, d = w && w.def && !w.def.melee ? w.def : WEAPONS.sturmgewehr; for (let i = 0; i < 4; i++) setTimeout(() => G.audio.shot(d.sound, 0, 0, 0, true, d), i < 3 ? i * 95 : 1000); };   // kurzer Feuerstoß, dann ein Einzelschuss
$('quality').onchange = (e) => { G.settings.quality = +e.target.value; autoQ.manual = true; dyn.stuck = false; dyn.block = dyn.ups = dyn.from = 0; resize(); applyShadows(); applyIndirekt(); setupPost(); saveSettings(); };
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
  const mode = MODES.find((q) => q.id === G.match.mode);
  $('pause-info').textContent = `${mode ? mode.n : ''} · ${G.map.name || ''}`;
  syncSettingsUI(); $('pause').classList.remove('hidden'); $('btn-resume').focus({ preventScroll: true });
  G.paused = true;
}
$('btn-resume').onclick = () => { $('pause').classList.add('hidden'); G.paused = false; Input.lock(); };
confirmButton($('btn-restart'), 'Wirklich neu starten?', () => { $('pause').classList.add('hidden'); nochmal(); });
confirmButton($('btn-quit'), 'Gefecht wirklich verlassen?', () => { $('pause').classList.add('hidden'); quitToMenu(); });
Input.onUnlock = () => {
  if (G.running && !G.paused && $('deploy').classList.contains('hidden') && $('endscreen').classList.contains('hidden') && !G.testMode) openPause();
};
renderer.domElement.addEventListener('click', () => {
  if (G.running && !G.paused && !Input.locked && $('deploy').classList.contains('hidden')) Input.lock();
});

// ---------------------------------------------------------------- Umgebung
let sun = null, atmo = null, grass = null;
function setupEnv(env, map, himmel) {
  const scene = G.scene, T = G.terrain;
  // Land hinter dem Kartenrand: Ebene in der mittleren Geländefarbe (auf der Insel liegt sie unter dem Meer)
  const avg = new THREE.Color(0, 0, 0), c = new THREE.Color();
  if (T) { for (let i = 0; i < 60; i++) { const x = (Math.random() - 0.5) * T.size * 0.8, z = (Math.random() - 0.5) * T.size * 0.8; c.set(T.colorFn(x, z, T.heightAt(x, z), 0.05)); avg.add(c); } avg.multiplyScalar(1 / 60); }
  atmo = G.atmo = new Atmosphere(scene, renderer, env, { ...himmel, bergY: (map && map.waterLevel !== undefined ? map.waterLevel : (T ? T.minH : 0)) + 6, plainY: map && map.waterLevel !== undefined ? map.waterLevel - 40 : (T ? T.minH - 0.6 : -2), plainColor: T ? avg : undefined });
  sun = atmo.sun;
  G.exposure = env.exposure ?? 0.62; setGroundMap(T, map); setMoos(map?.id === 'desert' || map?.wueste ? 0 : 1); setWeathering(map?.innen ? 0 : 1);
  applyShadows();
}
function applyShadows() {
  if (!sun) return; const q = G.settings.quality, env = G.map.env, innen = !!G.map.innen;
  renderer.shadowMap.enabled = q > 0; sun.castShadow = false;   // die Sonne hat ihr eigenes Schattensystem (schatten.js); three.js zeichnet nur noch den Schatten der Lampe
  sun.position.copy(sun.userData.dir).multiplyScalar(300); sun.target.position.set(0, 0, 0); sun.target.updateMatrixWorld();   // beim Richtungslicht zählt nur die Richtung
  schatten.einrichten(G.scene, G.night ? null : sun.userData.dir, q, innen || G.night ? 0 : env.wolkenSchatten ?? 0.7, env.wolkenAnteil ?? 0.57);
}
const L_FIG = [], WAFFENMITTE = new THREE.Vector3(0.02, -0.16, -0.42);   // Figuren für die Bewegungstabelle; Mitte des Raums, in dem Waffe und Arme liegen
/** Indirektes Licht und Lichtschächte ab Stufe „Hoch“; Innenkarten bringen ihr eigenes indirektes Licht mit (lichtraum.js) */
function applyIndirekt() {
  if (!G.scene || !atmo) return; const env = G.map.env; dunst.einrichten({ atmo, q: G.settings.quality, staub: G.night ? [0.009, 0.009] : env.dunst || [0.0008, 0.014], innen: !!G.map.innen, boden: G.terrain ? G.terrain.minH : 0 }); if (post.an) dunst.groesse(post.W, post.H);
  if (G.settings.quality < 2 || G.map.innen || G.night) return indirekt.aus();
  if (!indirekt.an || indirekt.scene !== G.scene) indirekt.einrichten({ scene: G.scene, welt: G.world, gelaende: G.terrain, atmo, wasser: G.map.waterLevel }); indirekt.menge = G.settings.quality > 2 ? 2048 : 1024;
}
function updateEnv(dt) {
  const p = camera.position;
  if (atmo) atmo.update(p, G.time, G.wind);
  if (sun) { indirekt.folge(camera); schatten.folge(camera, G.time, G.wind, zielWeite()); blickfeld(camera, G.night ? null : sun.userData.dir); }
  const P = G.player, KC = G.killcam && G.killcam.active, da = P && P.s.alive && G.running && !KC; schatten.leib = da ? P.s.root : null; L_FIG.length = 0; for (const s of G.soldiers) if (s.alive && s.root.visible) L_FIG.push(s); post.figuren = L_FIG;
  if (da && P.vmRoot.visible && !G.night) schatten.waffe(P.vmScene, P.vm.sun.position, WAFFENMITTE); else schatten.egoAn = false;
}
/** Blick durchs Zielfernrohr: Entfernung des Ziels, dorthin wandern die scharfen Schattenstufen */
const _zd = new THREE.Vector3(); let zielM = 0;
function zielWeite() {
  if (camera.fov > 34 || !G.world) return (zielM = 0); if (G.frame % 6 && zielM) return zielM;
  camera.getWorldDirection(_zd); const p = camera.position, h = G.world.raycast(p.x, p.y, p.z, _zd.x, _zd.y, _zd.z, 400, 'sight'); return (zielM = h ? h.t : 250);
}

// ---------------------------------------------------------------- Spielstart
/** Bilder und Oberflächen, die jedes Gefecht braucht: laden schon im Menü nebenher, ein Gefecht wartet nur noch auf den Rest */
const vorladen = () => Promise.all([ladeFlaechen(G.settings.quality >= 2), ladeStoffe(), ladeAusruestung(), ladeFeuer(), ladeBlut(), ladePflanzen(['oak', 'bush', 'pine']), ladeGras()]);
/** altes Gefecht wegräumen: danach ist alles wie nach dem Programmstart, damit beim Laden nie zwei Karten im Speicher liegen */
function disposeScene() {
  if (!G.scene) return; if (G.mission) G.mission._weg(); if (G.absprung) G.absprung.ende(); if (G.killcam) G.killcam.stop();
  indirekt.aus(); dunst.weg(); G.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  for (const k of ['scene', 'mission', 'absprung', 'killcam', 'beute', 'zone', 'water', 'horde', 'worldChunks', 'map', 'world', 'terrain', 'nav', 'match', 'player', 'flora', 'grass', 'streu', 'req', 'effects', 'ballistics', 'grenades', 'gas', 'rockets', 'pickups', 'ragdolls', 'destruct', 'bewegt', 'flashlight', 'atmo']) G[k] = null; G.soldiers = []; G.targets = []; G.smokes = []; sun = atmo = grass = null;
}

/** Ladebildschirm: was gerade geschieht und wie weit es ist (0…1); danach hat der Browser einmal Zeit zum Zeichnen */
const schritt = (text, k) => { $('load-text').textContent = text; $('load-k').style.transform = `scaleX(${k})`; return gezeichnet(); };
/** Gefecht starten; mis = Mission der Kampagne (sonst gelten die Einstellungen aus dem Menü) */
async function startMatch(test = false, mis = null) {
  if (G.laedt) return; G.laedt = true;   // solange gebaut wird, zeichnet frame() nichts
  $('menu').classList.add('hidden');
  const mode = mis ? 'kampagne' : menuState.mode, karte = MAPS.find((x) => x.id === (mis ? mis.map : menuState.map)) || MAPS[0], nacht = mode === 'monster' || !!(mis && mis.nacht);   // Monster-Modus: immer Nacht, Licht nur aus der Waffenlampe
  { const q = MODES.find((x) => x.id === mode); menu.loading(karte, q && q.n, mis); }
  $('loading').classList.remove('hidden'); eile(true); await schritt('Oberflächen werden geladen…', 0.04);
  // Bilder und Oberflächen müssen da sein, bevor die Karte ihre Materialien baut
  const [himmel, lichtraum] = await Promise.all([ladeHimmel(karte, nacht), karte.innen ? lichtLaden(karte.id) : null, vorladen()]); performance.mark('iz:dateien');
  await schritt('Karte wird gebaut…', 0.16);
  disposeScene(); if (showcase) showcase.ruhe();
  G.scene = new THREE.Scene(); G.time = 0; roam = false; endInfo = null; $('victory').classList.add('hidden'); G.timeScale = 1; G.slowOn = false; G.slowK = 1;
  G.eigen = !mis && (mode === 'conquest' || mode === 'tdm') ? menuState.team || 0 : 0;
  G.destruct = new Destructibles(); G.bewegt = new Bewegt();
  const map = G.map = karte.build(); performance.mark('iz:bau');
  await schritt('Himmel und Licht…', 0.36);
  G.wind = map.wind || { x: 0, z: 0 }; G.night = nacht;
  if (mis) { if (mis.env) map.env = { ...map.env, ...mis.env }; if (mis.nacht) map.viewDist = Math.min(map.viewDist, 55); if (mis.bau) mis.bau(map.builder, map); }
  setupEnv(G.night ? nightEnv(map.env, map) : map.env, map, himmel);
  G.flashlight = G.night ? new Flashlight(G.scene, G.settings.quality) : null;
  lichtAn(G.scene, map, lichtraum); G.audio.setEnvironment(map.id); performance.mark('iz:umgebung');
  await schritt('Bäume und Häuser…', 0.42);
  if (!map.innen) umland(G.scene, G.terrain, map, map.builder.flora, [0.5, 0.75, 1, 1.15][G.settings.quality] ?? 1, G.night);
  await ladePflanzen(map.builder.flora.arten()); performance.mark('iz:umland');
  const chunks = map.builder.finish(G.scene, map.env.fogFar * 1.3); performance.mark('iz:netze');
  // große Karten: weit entfernte Kacheln (im Nebel) gar nicht erst zeichnen; Kleinkram ohne Schatten früher ausblenden
  G.worldChunks = map.big ? chunks.map((m) => { m.geometry.computeBoundingSphere(); const bs = m.geometry.boundingSphere; return { m, c: bs.center, r: bs.radius, far: m.castShadow ? map.env.fogFar * 1.3 : 240 }; }) : null;
  await schritt('Wege und Deckungen…', 0.55);
  G.destruct.finish(G.scene); if (G.req) G.req.innen(map.cover);
  G.nav = new NavGrid(G.world, map.bounds, 1, map.waterLevel ?? -99);
  G.nav.budget = 99;
  performance.mark('iz:wege'); G.effects = new Effects(G.scene);
  G.ballistics = new Ballistics(G.scene);
  G.grenades = new Grenades(G.scene); G.gas = new Gas(G.scene);
  G.rockets = new Rockets(G.scene);
  G.pickups = new Pickups(G.scene);
  G.ragdolls = new Ragdolls();
  setupPost(); renderer.toneMapping = THREE.AgXToneMapping; vorab(renderer, G.scene, camera, !post.an);   // Shader der Karte übersetzt der Treiber nebenher, während hier Figuren und Gras entstehen
  performance.mark('iz:wirkung');
  await schritt('Soldaten rüsten sich aus…', 0.62);
  if (mode === 'ffa' && params.has('bots')) menuState.ffaPlayers = +params.get('bots');
  const A = advOpts(menuState, mode);
  G.match = new Match({ mode, mission: mis, brPlayers: menuState.brPlayers, ffaPlayers: menuState.ffaPlayers ?? 10, botsPerTeam: menuState.bots, difficulty: menuState.diff, playerTeam: menuState.team, ...A,
    lives: menuState.monLives ?? 3, waves: menuState.monWaves ?? 10, big: menuState.monBig || 'normal' });
  G.match.onRunde = () => { inventory.close(); deploy(G.match.spawnOptions(G.player.s.team)[0]); };
  G.match.setup(); if (G.mission) G.mission.onEnde = missionEnde; G.absprung = mode === 'br' ? new Absprung(G.scene) : null;
  if (map.setupMode) map.setupMode(G.match);
  const player = G.player = mode === 'br' || mode === 'ffa' ? new Player(0, 2 + Math.floor(Math.random() * BR_LOOKS)) : new Player(mode === 'monster' || mis ? 0 : menuState.team);
  player.camera = camera;
  G.soldiers.push(player.s);
  if (mode === 'range') G.ballistics.onShotData = (b) => { if (b.owner === player.s && map.schuss) map.schuss(b); };
  performance.mark('iz:figuren');
  await schritt('Waffen werden geladen…', 0.74);
  // Waffenmodelle der 3. Person jetzt bauen, damit im Spiel beim Erscheinen nichts ruckelt – aber nur die, die in diesem Gefecht vorkommen (im Battle Royale: was zuerst herumliegt)
  { const L = new Map(), dazu = (id, a) => L.set(id + ':' + attKey(a), [WEAPONS[id].mesh || WEAPONS[id].model, a]); for (const s of G.soldiers) for (const [id, a] of s.ausruestung) dazu(id, a); for (const p of G.pickups.list) if (L.size < 40) dazu(p.w.id, p.w.att); waffenBereit([...L.values()], G.settings.quality > 0); }
  performance.mark('iz:waffen');
  await schritt('Gras wächst…', 0.8);
  G.hud.buildMapImage();
  grass = G.grass = new Grass(G.scene, G.terrain, G.world, map, G.settings.quality); G.streu = new Streu(G.scene, map, G.settings.quality);
  performance.mark('iz:gras'); buildVision();   // Sicht der Gegner: Laub und Gras der Karte
  G.hud.onEnd = endMatch;
  resize();
  // Kamera initial über die Karte
  const cb = map.bases ? map.bases[menuState.team] : { x: 0, z: 0 };
  camera.position.set(cb.x, 30, cb.z);
  camera.lookAt(0, 0, 0); applyIndirekt(); await gesichterFertig();
  performance.mark('iz:licht');
  await schritt('Letzte Vorbereitungen…', 0.9);
  G.running = true; G.paused = true;
  if (map.innen && G.lichtBacken !== true) raumSpiegel(renderer, G.scene, atmo, map.innen.auge);
  try { await prewarm(); } catch (e) { console.warn('Vorwärmen der Shader fehlgeschlagen', e); }
  performance.mark('iz:vorwaermen');
  eile(false); G.laedt = false; clock.getDelta();
  $('loading').classList.add('hidden');
  G.hud.show(true);
  const solo = G.match.solo;
  G.hud.el.topbar.classList.toggle('hidden', solo); G.hud.el.alive.classList.toggle('hidden', !solo); G.hud.el.hud.classList.toggle('br', solo);
  if (test || mode === 'range' || mis) { deploy(G.match.spawnOptions(player.s.team)[0]); if (test) { G.paused = false; G.testMode = true; } }
  else openDeploy(false);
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
  $('deploy-map-title').textContent = br ? 'Landepunkt' : 'Einsatzpunkt';
  $('deploy-hint').textContent = br ? 'Klicke auf die Karte, um deinen Landepunkt zu wählen' : G.match.mode === 'ffa' || G.match.mode === 'monster' ? 'Du setzt automatisch weit weg und außer Sicht aller Gegner ein' : 'Klicke auf einen eigenen Punkt (oder die Basis)';
  const res = br ? 840 : 420; if (cv.width !== res) cv.width = cv.height = res;
  if (br) {
    $('deploy-title').textContent = 'Wo springst du ab?';
    $('deploy-info').innerHTML = `Jeder gegen jeden, keine Teams. Du springst nur mit dem <b>Messer</b> ab, ohne Schusswaffe. Granaten gibt es hier nicht.<br><br>Waffen, Aufsätze, Schutzwesten und Verbandtaschen <b>liegen offen herum</b> (ansehen und mit F aufheben): vor allem in Gebäuden und an den benannten Orten. Aufsätze kommen gleich an die passende Waffe.<br><br>Die <b>Zone</b> zieht sich zusammen. Wer außerhalb bleibt, verliert Gesundheit.<br><br>Oben rechts siehst du, wie viele Spieler noch übrig sind. Wo sie sind, zeigt dir niemand.`;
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
    ctx.fillStyle = teamFarbe(p.owner);
    ctx.beginPath(); ctx.arc((p.x + half) * s, (p.z + half) * s, 13, 0, 7); ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = 'bold 16px Rajdhani'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.name, (p.x + half) * s, (p.z + half) * s + 1);
  }
  if (!G.match.solo) for (let t = 0; t < 2; t++) { const b = G.map.bases[t]; ctx.fillStyle = teamFarbe(t); ctx.fillRect((b.x + half) * s - 7, (b.z + half) * s - 7, 14, 14); }
  const u = N / 420;   // Strichstärken/Schrift an die Kartenauflösung anpassen
  if (G.match.mode === 'br') {   // Ortsnamen der Insel
    ctx.font = `600 ${Math.round(11.5 * u)}px Rajdhani`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3 * u; ctx.lineJoin = 'round';
    for (const p of G.map.points || []) { const px = (p.x + half) * s, pz = (p.z + half) * s - 9 * u; ctx.strokeStyle = 'rgba(10,14,18,.85)'; ctx.strokeText(p.name, px, pz); ctx.fillStyle = '#f1efe6'; ctx.fillText(p.name, px, pz); }
  }
  for (const o of opts) {
    if (o.type === 'safe') continue;   // Alle gegen alle: der Ort wird erst beim Einsetzen bestimmt
    const br = G.match.mode === 'br';
    ctx.strokeStyle = deploySel && o.label === deploySel.label ? '#ffffff' : 'rgba(255,255,255,.45)'; ctx.lineWidth = (deploySel && o.label === deploySel.label ? 4 : 2) * (br ? u * 0.8 : 1);
    ctx.beginPath(); ctx.arc((o.x + half) * s, (o.z + half) * s, br ? 9 * u : 19, 0, 7); ctx.stroke();
    if (br) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc((o.x + half) * s, (o.z + half) * s, 2.2 * u, 0, 7); ctx.fill(); }
  }
  if (G.match.mode === 'br' && G.zone) { ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.arc((G.zone.cx + half) * s, (G.zone.cz + half) * s, G.zone.r * s, 0, 7); ctx.stroke(); }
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
  if (!G.match.darf(P.s) || G.match.pause > 0) return;   // keine Leben, Tickets oder Wiedereinstiege mehr
  if (G.match.mode === 'tdm' && P.s.rd > 0) G.match.respawns[P.s.team]--;
  if (G.match.mode === 'br') { deploy(deploySel && deploySel.type === 'free' ? deploySel : { type: 'free', x: 0, z: 0, label: 'Start' }); return; }
  const opts = G.match.spawnOptions(P.s.team);
  const sel = opts.find((o) => deploySel && o.label === deploySel.label) || opts[0];
  deploy(sel);
};
function deploy(opt) {
  const P = G.player;
  if (G.match.mode === 'br') { P.s.loadout = null; P.s.secondary = 'keine'; P.s.att = {}; P.s.heavy = null; }
  else if (G.mission) G.mission.ausruesten(P.s, menuState);
  else { P.s.loadout = menuState.loadout; P.s.secondary = menuState.secondary; P.s.att = menuState.att || {}; P.s.heavy = HEAVIES.includes(menuState.heavy) ? menuState.heavy : null; }
  G.match.spawnSoldier(P.s, opt);
  P.spawn(P.s.pos.x, P.s.pos.z, P.s.yaw); grass.sofort(P.s.pos.x, P.s.pos.z); if (indirekt.an) { const p = camera.position.clone(); camera.position.copy(P.s.pos).add({ x: 0, y: 1.6, z: 0 }); indirekt.sofort(camera); camera.position.copy(p); }   // Licht rund um den Einsatzort fertig haben, bevor man ihn sieht
  if (G.match.mode === 'br') { G.match.brKit(P.s); P.buildViewModel(); if (G.absprung && (!params.has('test') || params.has('sprung'))) G.absprung.start(P); }
  if (G.mission) G.mission.einsatz(P);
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
  $('end-title').textContent = title; $('btn-again').textContent = 'Nochmal';
  const pt = G.player.s.team;
  $('end-title').style.color = winner === -2 || (winner >= 0 && winner !== pt) ? FARBE.feind : '';
  const s = G.player.s;
  $('end-sub').textContent = G.match.runden > 1 ? `Best of ${G.match.runden} · ${G.match.stand()}` : G.match.mode !== 'ffa' && (G.match.begrenzt(0) || G.match.begrenzt(1)) ? [0, 1].map((t) => `${istEigen(t) ? 'Dein Team' : 'Gegner'} ${G.match.begrenzt(t) ? G.match.uebrig(t) : '∞'}`).join(' – ') + ' Leben übrig' : G.match.mode === 'conquest' ? `Tickets: ${[pt, 1 - pt].map((t) => `${istEigen(t) ? 'Dein Team' : 'Gegner'} ${isFinite(G.match.tickets[t]) ? G.match.tickets[t] : '∞'}`).join(' – ')}` : G.horde ? `Welle ${G.horde.wave} erreicht` : '';
  const best = [...G.soldiers].sort((a, b) => b.score - a.score)[0], H = G.horde;
  if (H) { $('end-stats').innerHTML = `Zombies: <b>${H.zKills}</b> (davon <b>${H.heads}</b> Kopftreffer) · Monster: <b>${H.mKills}</b> · Tode: <b>${s.deaths}</b> · Punkte: <b>${s.score}</b>`; $('endscreen').classList.remove('hidden'); return; }
  $('end-stats').innerHTML = `Deine Abschüsse: <b>${s.kills}</b> · Tode: <b>${s.deaths}</b> · Punkte: <b>${s.score}</b><br>Bester Soldat: <b>${best.name}</b> (${best.score} Punkte)`;
  $('endscreen').classList.remove('hidden');
}
/** Mission erfüllt oder gescheitert */
function missionEnde(gut, M) {
  G.paused = true; Input.unlock(); const i = MISSIONEN.indexOf(M.def), next = gut ? MISSIONEN[i + 1] : null, s = G.player.s, e = M.ergebnis;
  $('end-title').textContent = gut ? 'Mission erfüllt' : 'Mission gescheitert'; $('end-title').style.color = gut ? '' : FARBE.feind; $('end-sub').textContent = gut ? M.def.n : M.fehlt;
  $('end-stats').innerHTML = gut ? `<span class="sterne">${'★'.repeat(e.sterne)}<i>${'★'.repeat(3 - e.sterne)}</i></span><br>Zeit: <b>${zeitText(e.zeit)}</b> · Ausgeschaltet: <b>${s.kills}</b><br>${M.alarme ? 'Alarm ausgelöst' : 'Kein Alarm'} · ${M.versuche ? `${M.versuche + 1} Anläufe` : 'Im ersten Anlauf'}` : `Ziel: <b>${M.ziel ? M.ziel.text : ''}</b>`;
  $('btn-again').textContent = gut ? (next ? 'Nächste Mission' : 'Noch einmal spielen') : 'Ab Kontrollpunkt'; missionWeiter = gut ? () => startMatch(false, next || M.def) : () => { s.fall = null; s.root.visible = true; M.zurueck(); deploy(G.match.spawnOptions(0)[0]); };
  $('endscreen').classList.remove('hidden');
}
let missionWeiter = null;
const nochmal = () => startMatch(false, G.mission ? G.mission.def : null);
$('btn-again').onclick = () => { $('endscreen').classList.add('hidden'); if (G.mission && missionWeiter) { const f = missionWeiter; missionWeiter = null; f(); return; } nochmal(); };
$('btn-menu').onclick = () => { $('endscreen').classList.add('hidden'); quitToMenu(); };
function quitToMenu() {
  G.running = false; G.paused = true; Input.enabled = false; Input.unlock(); if (G.absprung) G.absprung.ende();
  G.hud.show(false); $('deploy').classList.add('hidden'); $('scoreboard').classList.add('hidden');
  $('menu').classList.remove('hidden');
  const kam = !!G.mission; if (kam) { G.mission._weg(); G.mission = null; } renderMenu(); menu.go(kam ? 'kampagne' : 'home');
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

/** Beim ersten Zeichnen baut der Treiber aus jedem Shader das fertige Programm für die Grafikkarte, eins nach dem anderen (M3: je rund 60 ms, beim allerersten Start zusammen einige Sekunden).
 *  Deshalb kommt jeder Stoff einmal einzeln ins Bild, in kleinen Gruppen mit Pausen: Der Fortschritt bleibt sichtbar, und im Spiel stockt nichts, wenn etwas zum ersten Mal zu sehen ist. */
async function einzeln(melde) {
  const alle = [], L = new Map(), an = (o) => { while (o && o.visible) o = o.parent; return !o; };
  for (const sc of [G.scene, G.player.vmScene]) if (sc) sc.traverse((o) => {
    if (!o.material || !o.geometry) return; alle.push([o, o.layers.mask]); if (o.userData.nurTreffer || o.count === 0) return;
    const M = [].concat(o.material), k = M.map((m) => m.id).join() + (o.isSkinnedMesh ? 's' : o.isBatchedMesh ? 'b' : o.isInstancedMesh ? 'i' : '') + !!o.instanceColor, da = L.get(k); if (!da || (!da.an && an(o))) L.set(k, { o, an: an(o), p: renderer.properties.get(M[0]).currentProgram?.id ?? 0 }); });
  const R = [...L.values()].sort((a, b) => a.p - b.p); for (const [o] of alle) o.layers.mask = 0; winzig = true; resize();   // sehr kleines Bild: Es zählt nur, dass gezeichnet wird
  for (let i = 0, n = 0; i < R.length || !n;) {
    const teil = R.slice(i, i + n), zurueck = []; for (const { o } of teil) { o.layers.mask = 1; zurueck.push([o, o.frustumCulled]); o.frustumCulled = false; for (let q = o; q; q = q.parent) if (!q.visible) { q.visible = true; zurueck.push([q]); } }
    const t0 = performance.now(); render(0.016); await gerechnet(renderer); const ms = performance.now() - t0; (window.__einzeln = window.__einzeln || []).push([Math.round(ms), teil.length]);
    for (const [o, f] of zurueck) if (f === undefined) o.visible = false; else { o.frustumCulled = f; o.layers.mask = 0; }
    i += n; n = !n ? 4 : ms < 70 ? n * 2 : ms > 250 ? Math.max(1, n >> 1) : n; melde(Math.min(1, i / R.length));
  }
  for (const [o, m] of alle) o.layers.mask = m; winzig = false; resize();
}

/** Alles, was erst im Gefecht auftaucht (Blut, Wunden, Ragdoll, Explosion, Detailstufen), einmal hinter dem Ladebildschirm zeichnen.
 *  Sonst übersetzt die Grafikkarte die Shader beim ersten Treffer – das Bild steht dann über eine halbe Sekunde. */
async function prewarm() {
  gitterBauen();   // Oberflächen für Einschusslöcher und Blut (halt.js)
  const fl0 = new Set(G.effects.brand.flamme.list), gf0 = new Set(G.gas.fl);   // brannte schon vorher (Lagerfeuer)
  const E = G.effects, B = E.gore, V3 = THREE.Vector3, pos0 = camera.position.clone(), q0 = camera.quaternion.clone(), s = G.soldiers.find((x) => x !== G.player.s) || G.player.s;
  const x = pos0.x, z = pos0.z, y = G.terrain.heightAt(x, z), sp = s.pos.clone(), vis = s.root.visible;
  camera.position.set(x, y + 1.7, z + 4.5); camera.lookAt(x, y + 0.8, z); camera.updateMatrixWorld();
  s.pos.set(x, y, z); s.root.visible = true; s.root.position.copy(s.pos); s.updateHitboxes();
  const W = { dep: 1200, rest: 300, through: true, jcm: 50, dia: 0.008, rIn: 0.004, rOut: 0.02, level: 3, rifle: true, p: 4, E: 1500, zone: 'torso' }, d = new V3(0.3, 0, -1).normalize(), P = s.hb.pts;
  const r = G.ragdolls.spawn(P.map((v) => v.clone().add(new V3(1, 0, 0))), new V3(), s.kit, { zone: 'head', point: P[0].clone().add(new V3(1, 0, 0)), dir: d, W: { ...W, zone: 'head' } }, null); r.sever('armL', new V3(0, 1, 0));
  B.hit(P[1].clone(), P[1].clone(), d, W); B.pool(x - 1, y, z, 0.6); B.stain(x, y + 1, z, 0, 0, 1, 0.3, 0); B.bit(x, y + 1, z, 0, 0, 0, 0.01, true); B.run(x, y + 1, z, 0, 0, 1, 0.02, 0.2);
  E.explosion(x - 2, y, z, 0.2); E.brand.luftdetonation(x - 2, y + 2, z, 0.2); E.spark(x, y + 1, z, 0, 1, 0); E.glass.prewarm(x, y + 1.2, z); G.gas.prewarm(x, y, z); E.druckwelle(x, y + 1, z, 2); const baumWeg = G.flora && G.flora.fall ? G.flora.fall.vorwaermen(x, y, z) : null, flugWeg = G.absprung ? G.absprung.vorwaermen(x, y, z) : G.mission ? G.mission.vorwaermen(x, y, z) : null;   // Glas: Sprungbild, Krümel, Scherbe
  const rk = G.rockets ? Object.values(G.rockets.proto).map((m, i) => { const c = m.clone(); c.position.set(x + i, y + 1, z); G.scene.add(c); return c; }) : [];   // Raketen (eigene Materialien)
  for (const am of Object.keys(CAL)) E.casing(new V3(x, y + 1, z), new V3(), am); E.chunk(x, y + 1, z, 0, 0, 0, 0x888888, 0.05, 0.05, 0.05); E.decal(x, y + 0.5, z, 0, 0, 1, 0.1, 0x444444); E.muzzle(new V3(x, y + 1.2, z), d, 1, true);
  const vmc = G.player.vmScene ? Object.keys(CAL).map((am, i) => { const m = caseMesh(am); m.position.set(-0.1 + i * 0.03, 0, -0.5); G.player.vmScene.add(m); return m; }) : [];   // Hülsen der Ego-Ansicht (eigene Shader ohne Instanzen)
  E.update(0.016); r.sync(); r.body.update(0.016); s.root.updateMatrixWorld(true);
  vorab(renderer, G.scene, camera, !post.an); if (G.player.vmScene) vorab(renderer, G.player.vmScene, G.player.vmCam, !post.an);
  await uebersetzt(renderer, (k) => { $('load-k').style.transform = `scaleX(${0.9 + 0.1 * k})`; });   // beim ersten Start übersetzt der Treiber einige Sekunden; gezeichnet wird erst danach, sonst stünde die Seite still
  performance.mark('iz:uebersetzt');
  const f = G.frame; G.frame = 0; await einzeln((k) => { $('load-k').style.transform = `scaleX(${0.9 + 0.1 * k})`; }); performance.mark('iz:einzeln'); render(0.016); for (const l of [1, 2, 0]) { r.bb.setLod(l); s.lodM && setLod([...s.lodM, ...r.lodM], l); if (s.bb) s.bb.setLod(l); render(0.016); }
  if (s.bb) { s.wounds.binden(); render(0.016); s.wounds.clear(); }   // Stoffe verwundeter Figuren ebenfalls vorwärmen
  G.frame = f;
  for (const m of vmc) m.removeFromParent();
  for (const m of rk) m.removeFromParent(); if (baumWeg) baumWeg(); if (flugWeg) flugWeg();
  G.ragdolls.clear(); E.clear(); E.brand.flamme.list = E.brand.flamme.list.filter((q) => fl0.has(q)); G.gas.fl = G.gas.fl.filter((q) => gf0.has(q)); E.update(0); G.gas.update(0.1); for (const m of E.scorch) E.scene.remove(m.m || m); E.scorch.length = 0; for (const m of E.rings) E.scene.remove(m.m); E.rings.length = 0; for (const L of E.lights) { L.life = 0; L.l.intensity = 0; } G.flashFx = 0;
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
  const set = (q) => { G.settings.quality = q; dyn.from = 0; if (!dyn.stuck) dyn.block = dyn.ups = 0; resize(); applyShadows(); applyIndirekt(); setupPost(); };
  if (autoQ.from) {
    const gain = fps / autoQ.from; autoQ.from = 0;
    if (gain < 1.08) { autoQ.done = 2; set(G.settings.quality + 1); return; }
    saveSettings(); G.hud.notify(`Grafik automatisch auf „${QUALITY_NAMES[G.settings.quality]}“ gesenkt (Esc → Einstellungen)`);
    return;
  }
  autoQ.low = fps < 38 ? autoQ.low + 1 : 0;
  if (autoQ.low >= 4) { autoQ.low = 0; autoQ.done++; autoQ.from = fps; autoQ.wait = 2; set(G.settings.quality - 1); }
}
G.debugSetQuality = (q) => { G.settings.quality = q; resize(); applyShadows(); applyIndirekt(); setupPost(); };

const fpsM = { n: 0, t: 0 };   // Bildratenanzeige
/** Spielzeit = Echtzeit, auch wenn die Grafik langsam ist: ein langes Bild wird in mehrere Rechenschritte geteilt (früher lief das Spiel unter 20 Bildern je Sekunde in Zeitlupe).
 *  Dauert schon das Rechnen lange, bleibt es bei weniger Schritten, sonst schaukelt es sich hoch. Erst unter etwa 7 Bildern je Sekunde wird die Zeit gedehnt. */
let rechenzeit = 0;
function schritte(raw, tempo) {
  const roh = Math.min(raw, 0.15), n = Math.max(1, Math.min(roh > 0.036 ? Math.ceil(roh * 30) : 1, rechenzeit > 0 ? Math.floor(roh * 550 / rechenzeit) : 1)), dt = Math.min(roh / n, 0.05) * tempo, t0 = performance.now();
  for (let i = 0; i < n; i++) step(dt);
  rechenzeit += ((performance.now() - t0) / n - rechenzeit) * 0.15; return dt * n;
}
function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta(); if (G.ruhe || G.laedt) return;   // Prüfwerkzeuge rechnen ihre Bilder selbst (die Grafikkarte bleibt kühl)
  // Zeitlupe: Taste Z (weicher Übergang, Sicht und Zielen bleiben in Echtzeit) bzw. Killcam
  if (G.running && !G.paused && Input.actHit('slow')) { G.slowOn = !G.slowOn; }
  G.slowK += ((G.slowOn && G.running ? 0.25 : 1) - G.slowK) * (1 - Math.exp(-Math.min(raw, 0.05) * 9)); if (G.slowK > 0.995) G.slowK = 1;
  $('slowmo').classList.toggle('hidden', !(G.slowOn && G.running));
  const dt = schritte(raw, Math.min(G.timeScale ?? 1, G.slowK));
  render(dt);
  if (G.running) waffenEtappe();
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
    if (G.map.tick) G.map.tick(dt, P);
    const cp = camera.position;
    for (const s of G.soldiers) {
      if (!s.alive) continue;
      if (s.fall) { if (s.fall.L && s !== P.s) G.absprung.schwebe(s, dt); } else if (s.brain) s.brain.update(dt);
      s.update(dt);
      // Performance: weit entfernte Bots nur jedes zweite Bild animieren
      const far = s.brain && (s.pos.x - cp.x) ** 2 + (s.pos.z - cp.z) ** 2 > 90 * 90;
      if (!far || (G.frame + s.id) % 2 === 0) { s.animate(far ? dt * 2 : dt); s.updateHitboxes(); }
    }
    separate();
    G.ballistics.update(dt);
    G.grenades.update(dt);
    G.rockets.update(dt); G.gas.update(dt); G.bewegt.update(dt); if (P.s.alive) G.destruct.durchs(P.s.pos, P.s.vel);
    G.ragdolls.update(dt);
    G.pickups.update(dt); if (G.absprung) G.absprung.nach(dt);
    for (const t of G.targets) t.update(dt);
    G.effects.update(dt);
    G.match.update(dt);
    if (!P.s.alive && !G.match.over && P.deadT > 2.5 && (G.match.mode === 'br' || (G.match.mode === 'ffa' && G.match.runden < 2 && !G.match.darf(P.s)))) { G.match.over = true; G.hud.endMatch(-2); }
    else if (!P.s.alive && !G.mission && !G.match.over && P.deadT > 2.5 && $('deploy').classList.contains('hidden') && G.match.mode !== 'range' && !(G.horde && G.horde.noLives)) openDeploy(true);
    if (!P.s.alive && G.match.mode === 'range' && P.deadT > 1.5) deploy(G.match.spawnOptions(P.s.team)[0]);
    if (roam && endInfo && (Input.hit('Enter') || Input.hit('NumpadEnter') || (!P.s.alive && P.deadT > 2.5))) showEndScreen(endInfo.title, endInfo.winner);
    G.hud.update(dt);
    hotbar.update();
    if (inventory.open && P.s.tasche) for (let i = 0; i < 5; i++) if (Input.hit('Digit' + (i + 5))) { P.tausche(i); inventory.render(); }
    if (inventory.open && (G.frame % 20 === 0 || !P.s.alive)) { if (P.s.alive) inventory.render(); else inventory.close(); }
    Input.endFrame();
  } else if (G.running && !$('deploy').classList.contains('hidden')) {
    // Einsatzbildschirm: Welt läuft weiter (Bots kämpfen), Countdown
    G.time += dt; G.frame++; G.nav.budget = 3; G.audio.frame();   // ohne frame() wäre das Geräusch-Kontingent nach Sekundenbruchteilen leer und das Gefecht verstummte
    for (const s of G.soldiers) { if (!s.alive) continue; if (s.brain) s.brain.update(dt); s.update(dt); s.animate(dt); s.updateHitboxes(); }
    separate();
    G.ballistics.update(dt); G.grenades.update(dt); G.rockets.update(dt); G.gas.update(dt); G.ragdolls.update(dt); G.pickups.update(dt); G.effects.update(dt); G.match.update(dt);
    if (G.player.spawned) G.player.deadCam(dt);
    else { // Kameraflug über die Karte vor dem ersten Einsatz
      const a = G.time * 0.04, R = G.terrain.size * 0.42;
      camera.position.set(Math.cos(a) * R, 75, Math.sin(a) * R); camera.lookAt(0, 0, 0);
      camera.fov = G.settings.fov; camera.updateProjectionMatrix();
    }
    const left = G.player.s.respawnAt - G.time, M = G.match, me = G.player.s, noRe = !M.darf(me), L = M.lebenVon(me), rest = M.schluss ? Math.max(0, Math.ceil(M.schluss - M.time)) : 0;
    $('deploy-timer').textContent = M.pause > 0 ? `${M.stand()} · Runde ${M.runde + 1} beginnt in ${Math.ceil(M.pause)} s` : noRe ? (isFinite(L) ? (L === 1 ? 'Du bist raus' : 'Alle Leben verbraucht') : 'Keine Wiedereinstiege mehr') + (M.mode === 'ffa' ? ' – die Runde läuft weiter' : ' – dein Team kämpft ohne dich weiter') + (rest ? ` (höchstens noch ${rest} s)` : '') : isFinite(L) && !(left > 0) ? (M.runden > 1 ? `Bereit für Runde ${M.runde} · ${M.stand()}` : L === 1 ? 'Bereit · du hast nur ein Leben' : `Bereit · noch ${L - (me.rd || 0)} Leben`) : left > 0 ? `Einsatz möglich in ${left.toFixed(1)} s` : M.mode === 'tdm' && isFinite(M.respawns[G.player.s.team]) ? `Bereit · noch ${M.respawns[G.player.s.team]} Wiedereinstiege` : 'Bereit';
    $('btn-deploy').disabled = left > 0 || noRe || M.pause > 0;
    if (G.frame % 30 === 0) drawDeployMap(G.match.mode === 'br' && deploySel ? [deploySel] : G.match.spawnOptions(G.player.s.team));
    Input.endFrame();
  }
}
function setupPost() {
  if (!G.scene) return;
  post.setup(G.settings.quality, G.scene, camera, () => (G.killcam && G.killcam.active && G.running ? { scene: G.killcam.scene, cam: G.killcam.cam } : G.player && G.player.s.alive && G.player.vmRoot.visible && G.running ? { scene: G.player.vmScene, cam: G.player.vmCam, ego: true, halt: G.player.vm.gun } : null));
  bildLook();
}
/** Kameralook (Einstellungen): 0 klares Bild, 1 dezent, 2 Körperkamera (Weitwinkel, blasse Farben, ausbrennende Lichter, dunkle Bildecken). Nachts kühler, weniger gesättigt, stärkere Vignette */
const LOOK = [
  { woelbung: 0, wisch: 0, leuchten: 0.055, kam: [0, 0, 0, 0], vig: 0, mitte: -1.68, lokal: [0.32, 0.2], kurve: [1.7, 1.3] },
  { woelbung: 0.5, wisch: 1 / 130, leuchten: 0.065, kam: [0, 0.008, 0.004, 0.55], vig: 0.06, mitte: -1.55, lokal: [0.24, 0.14], kurve: [1.8, 1.4] },
  { woelbung: 0.75, wisch: 1 / 75, leuchten: 0.08, kam: [1, 0.02, 0.0085, 1], vig: 0.12, mitte: -1.35, lokal: [0.16, 0.06], kurve: [1.95, 1.5] }];
function bildLook() {
  const g = post.grade; if (!g) return; const u = g.material.uniforms, L = LOOK[G.settings.kamera ?? 2] || LOOK[2], n = G.night; post.woelbung = L.woelbung; post.wisch = L.wisch; post.leuchten = L.leuchten; u.uKam.value.set(...L.kam); u.uMitte.value = L.mitte;
  if (n) { u.uTint.value.set(0.94, 0.98, 1.07); u.uSat.value = 0.8; u.uVignette.value = 0.34 + L.vig; u.uKurve.value.set(1.2, 1.16); u.uBlende.value.set(-1.0, 0.15); u.uLokal.value.set(0, 0, 0.9, 1.6); } else { u.uTint.value.set(1.02, 1.0, 0.97); u.uSat.value = 1; u.uVignette.value = 0.24 + L.vig; u.uKurve.value.set(...L.kurve); u.uBlende.value.set(-1.8, 4.6); u.uLokal.value.set(L.lokal[0], L.lokal[1], 0.9, 1.6); }
}
function render(dt) {
  // Startbildschirm: 3D-Waffenschau hinter dem Menü
  if (!G.running && !$('menu').classList.contains('hidden')) { if (!showcase || menu.page !== 'arms') return;   // sonst zeigt das Menü Bilder, die Grafikkarte hat Pause
    renderer.shadowMap.autoUpdate = true; renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1; showcase.render(dt); return; }
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = (G.exposure ?? 0.62) * 2.37; post.sharp = Math.min(0.9, 0.55 + (1 - post.pr / renderer.getPixelRatio()) * 0.7);   // je stärker hochskaliert wird, desto mehr nachschärfen
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;   // nachts jedes Bild: die Lampe bewegt sich mit dem Blick (die Sonne regelt schatten.js)
  if (G.scene && post.an) {
    updateEnv(dt); post.sonne = sun && !G.night && !G.map.innen ? sun.userData.dir : null;
    if (grass) grass.update(); if (G.streu) G.streu.update(G.camera.position);
    if (G.flora) G.flora.update(camera.position, G.time);
    if (G.req) G.req.update(camera.position, camera.fov);
    if (G.water) G.water.userData.animate(G.time);
    if (G.worldChunks && G.frame % 8 === 0) { const cp = camera.position; for (const k of G.worldChunks) k.m.visible = cp.distanceTo(k.c) - k.r < k.far; }
    const P = G.player, s = P && P.s;
    const hurt = s && s.alive ? Math.max(0, (45 - s.health) / 45) : 0;
    post.setEffects(hurt * 0.8, s && s.alive ? s.suppression * 0.8 : 0, G.flashFx || 0);
    const st = P && P.scoped && s.alive ? P.scopeT : 0, e = 1 - (1 - st) ** 3;
    G.postScope = post.setScope(st, 0.33 * (0.8 + 0.2 * e), P && P.scopeOff ? P.scopeOff.x : 0, P && P.scopeOff ? P.scopeOff.y : 0);
    G.flashFx = Math.max(0, (G.flashFx || 0) - dt * 2.4);
    if (G.effects) flashVorab(renderer, G.effects.wf, camera, P && P.vm ? P.vm.vf : null, P && P.vmCam);
    post.render(dt);
  } else if (G.scene) {
    updateEnv(dt);
    if (G.flora) G.flora.update(camera.position, G.time);
    if (G.req) G.req.update(camera.position, camera.fov);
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
$('loading').classList.add('hidden');
renderMenu();
syncSettingsUI();
$('menu').classList.remove('hidden'); if (window.__gestartet) window.__gestartet();
if (params.has('test')) {
  if (params.get('map')) menuState.map = params.get('map');
  if (params.get('mode')) menuState.mode = params.get('mode');
  if (params.get('bots')) menuState.bots = +params.get('bots');
  if (params.get('players')) menuState.brPlayers = +params.get('players');
  if (params.get('w')) menuState.loadout = params.get('w');
  if (params.has('heavy')) menuState.heavy = params.get('heavy') || null;
  if (params.get('att')) { menuState.att = menuState.att || {}; menuState.att[menuState.loadout] = Object.fromEntries(params.get('att').split(',').map((x) => x.split(':'))); }   // z. B. att=optic:holo,muzzle:sd
  startMatch(true, menuState.mode === 'kampagne' ? missionVon(params.get('mission')) : null);
} else luft().then(vorladen).then(() => ladeHimmel(MAPS.find((q) => q.id === menuState.map) || MAPS[0], menuState.mode === 'monster'));
frame();
