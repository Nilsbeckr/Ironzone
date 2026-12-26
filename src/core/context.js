// Gemeinsamer Spielzustand, auf den alle Module zugreifen.
export const G = {
  scene: null, camera: null, renderer: null,
  world: null,      // statische Kollisionswelt (PhysicsWorld)
  terrain: null,
  map: null,        // aktive Kartendefinition (Laufzeitdaten)
  nav: null,        // Navigationsraster für Bots
  soldiers: [],     // alle Soldaten (Spieler + Bots)
  player: null,
  effects: null, ballistics: null, grenades: null, ragdolls: null,
  audio: null, hud: null, match: null, targets: [],
  time: 0, dt: 0, frame: 0,
  paused: true, running: false,
  wind: { x: 0, z: 0 },
  settings: { sens: 1, fov: 78, kamera: 2, vol: 0.7, schuss: 'echt', quality: 2, rscale: 1, invert: false, aimAssist: true, fps: 60, showFps: false },
};

export const TEAM_NAMES = ['Team 1', 'Team 2'];
// Farbschema: fast alles in Weiß- und Grautönen, die einzige Signalfarbe ist Bernstein (Gegner, Treffer, Warnung).
// Farben gelten aus Sicht des Spielers: eigene Seite hell, Gegenseite bernstein. In style.css heißen sie --eigen und --feind.
export const FARBE = { eigen: '#eef1ef', feind: '#e0913f', neutral: '#8d9492', wahl: '#ffffff', dunkel: '#111413' };
export const istEigen = (t) => t === (G.eigen ?? 0);
export const teamFarbe = (t) => (t < 0 || t == null ? FARBE.neutral : istEigen(t) ? FARBE.eigen : FARBE.feind);
/** dieselbe Kennung für Stoff in der Spielwelt (Armbinden, Fahnen) */
export const teamStoff = (t) => (t < 0 || t == null ? 0x7d827f : istEigen(t) ? 0xd9dbd2 : 0xc06f24);
export const teamCss = (t) => (istEigen(t) ? 'e' : 'f');
