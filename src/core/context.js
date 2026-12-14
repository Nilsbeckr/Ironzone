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
  settings: { sens: 1, fov: 78, vol: 0.7, quality: 2, rscale: 1, invert: false, aimAssist: true, fps: 60, showFps: false },
};

export const TEAM_NAMES = ['Blau', 'Rot'];
export const TEAM_COLORS = [0x3b6fd8, 0xc8402f];
export const TEAM_CSS = ['b', 'r'];
