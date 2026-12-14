// Tastatur/Maus-Eingabe mit Pointer-Lock und frei belegbaren Aktionen.
// Jede Aktion hat bis zu zwei Belegungen (Tasten-Code wie 'KeyW' oder Maustaste 'Mouse0' … 'Mouse4').
// '#z' steht für die beschriftete Taste Z unabhängig von der Tastaturbelegung (nur für die Grundbelegung).

/** [id, Name, Grundbelegung 1, Grundbelegung 2, Gruppe] */
export const ACTIONS = [
  ['fwd', 'Vorwärts', 'KeyW', '', 'Bewegung'], ['back', 'Rückwärts', 'KeyS', '', 'Bewegung'],
  ['left', 'Links', 'KeyA', '', 'Bewegung'], ['right', 'Rechts', 'KeyD', '', 'Bewegung'],
  ['sprint', 'Sprinten / Atem anhalten', 'ShiftLeft', 'ShiftRight', 'Bewegung'], ['jump', 'Springen / Aufstehen', 'Space', '', 'Bewegung'],
  ['crouch', 'Ducken', 'KeyC', '', 'Bewegung'], ['prone', 'Hinlegen', 'KeyX', '', 'Bewegung'],
  ['leanL', 'Nach links lehnen', 'KeyQ', '', 'Bewegung'], ['leanR', 'Nach rechts lehnen', 'KeyE', '', 'Bewegung'],
  ['fire', 'Feuern', 'Mouse0', '', 'Kampf'], ['ads', 'Anvisieren (halten)', 'Mouse2', '', 'Kampf'], ['adsToggle', 'Anvisieren (umschalten)', 'KeyT', '', 'Kampf'],
  ['reload', 'Nachladen', 'KeyR', '', 'Kampf'], ['mode', 'Feuermodus', 'KeyB', '', 'Kampf'],
  ['frag', 'Handgranate', 'KeyG', '', 'Kampf'], ['smoke', 'Rauchgranate', 'KeyH', '', 'Kampf'],
  ['w1', 'Primärwaffe', 'Digit1', '', 'Kampf'], ['w2', 'Sekundärwaffe', 'Digit2', '', 'Kampf'],
  ['w3', 'Werfer', 'Digit3', '', 'Kampf'], ['w4', 'Messer', 'Digit4', '', 'Kampf'],
  ['use', 'Aufheben / Kiste öffnen', 'KeyF', '', 'Sonstiges'], ['light', 'Waffenlampe (Nacht)', 'KeyL', '', 'Sonstiges'], ['heal', 'Verband anlegen', 'KeyV', '', 'Sonstiges'],
  ['inv', 'Inventar', 'KeyI', '', 'Sonstiges'], ['score', 'Punktestand', 'Tab', '', 'Sonstiges'], ['slow', 'Zeitlupe an/aus', '#z', '', 'Sonstiges'],
];
export const DEFAULT_BINDS = Object.fromEntries(ACTIONS.map((a) => [a[0], [a[2], a[3]]]));

const NAMES = {
  Space: 'Leertaste', ShiftLeft: 'Shift links', ShiftRight: 'Shift rechts', ControlLeft: 'Strg links', ControlRight: 'Strg rechts', AltLeft: 'Alt', AltRight: 'Alt Gr',
  Tab: 'Tab', CapsLock: 'Feststell', Enter: 'Enter', Backspace: 'Rücktaste', Backquote: '^', Minus: 'ß', Equal: '´', BracketLeft: 'Ü', BracketRight: '+', Semicolon: 'Ö', Quote: 'Ä',
  Backslash: '#', IntlBackslash: '<', Comma: ',', Period: '.', Slash: '-', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Mouse0: 'Linke Maustaste', Mouse1: 'Mittlere Maustaste', Mouse2: 'Rechte Maustaste', Mouse3: 'Maustaste 4', Mouse4: 'Maustaste 5', '#z': 'Z',
};

export const Input = {
  keys: new Set(), pressed: new Set(), released: new Set(),
  mouse: { dx: 0, dy: 0, buttons: 0, down: [false, false, false, false, false], clicked: [false, false, false, false, false], wheel: 0 },
  locked: false, canvas: null, onUnlock: null, enabled: false,
  fallback: false, // ohne Pointer-Lock (z. B. eingebettete Vorschau): Maus bewegt die Sicht direkt
  binds: JSON.parse(JSON.stringify(DEFAULT_BINDS)),
  capture: null,   // Belegen in den Einstellungen: nächste Taste/Maustaste geht an diese Funktion
  layout: null,    // Beschriftung der Tasten auf der eigenen Tastatur (falls der Browser sie verrät)

  init(canvas) {
    this.canvas = canvas;
    if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then((m) => { this.layout = m; }).catch(() => {});
    addEventListener('keydown', (e) => {
      if (this.capture) { e.preventDefault(); e.stopImmediatePropagation(); const f = this.capture; this.capture = null; f(e.code, e); return; }
      if (this.enabled && ['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) { this.pressed.add(e.code); if (e.key) this.pressed.add('#' + e.key.toLowerCase()); }   // '#z' = beschriftete Taste, unabhängig von der Tastaturbelegung
      this.keys.add(e.code);
    }, true);
    addEventListener('keyup', (e) => { this.keys.delete(e.code); this.released.add(e.code); });
    addEventListener('blur', () => { this.keys.clear(); this.mouse.down.fill(false); });
    addEventListener('mousemove', (e) => {
      if (!this.locked && !(this.fallback && this.enabled)) return;
      // Ausreißer (Browser-Bug bei Pointer-Lock) abfangen
      if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
      this.mouse.dx += e.movementX; this.mouse.dy += e.movementY;
    });
    addEventListener('mousedown', (e) => {
      if (this.capture) {   // Belegen: Maustaste im Belegungsfeld übernehmen, Klick daneben bricht ab
        const inList = e.target && e.target.closest && e.target.closest('#keys-list');
        e.preventDefault(); const f = this.capture; this.capture = null; this.capT = performance.now(); f(inList ? 'Mouse' + e.button : 'Escape', e); return;
      }
      if (!this.locked && !(this.fallback && this.enabled && e.target === this.canvas)) return;
      if (e.button > 2) e.preventDefault();   // Seitentasten: nicht „Zurück“ im Browser
      this.mouse.down[e.button] = true; this.mouse.clicked[e.button] = true;
      const c = 'Mouse' + e.button; if (!this.keys.has(c)) this.pressed.add(c); this.keys.add(c);
    });
    addEventListener('mouseup', (e) => { this.mouse.down[e.button] = false; const c = 'Mouse' + e.button; this.keys.delete(c); this.released.add(c); });
    addEventListener('contextmenu', (e) => { if (this.enabled || this.capture) e.preventDefault(); });
    addEventListener('wheel', (e) => { if (this.locked || (this.fallback && this.enabled)) this.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.canvas;
      if (was && !this.locked) {
        this.mouse.down.fill(false); for (const k of [...this.keys]) if (k.startsWith('Mouse')) this.keys.delete(k);
        this.onUnlock && this.onUnlock();
      }
    });
  },
  lock() {
    if (!this.canvas || this.locked) return;
    const fail = () => { this.fallback = true; };
    const plain = () => {
      try { const q = this.canvas.requestPointerLock(); if (q && q.catch) q.catch(fail); } catch (e) { fail(); }
    };
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch(plain);
    } catch (e) { plain(); }
  },
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); },
  down(code) { return this.keys.has(code); },
  hit(code) { return this.pressed.has(code); },
  /** Aktion gehalten */
  act(a) { const b = this.binds[a]; return !!b && ((!!b[0] && this.keys.has(b[0])) || (!!b[1] && this.keys.has(b[1]))); },
  /** Aktion in diesem Bild ausgelöst */
  actHit(a) { const b = this.binds[a]; return !!b && ((!!b[0] && this.pressed.has(b[0])) || (!!b[1] && this.pressed.has(b[1]))); },
  /** eigene Belegung übernehmen (nur gültige Aktionen; fehlende bekommen die Grundbelegung) */
  setBinds(over) {
    this.binds = JSON.parse(JSON.stringify(DEFAULT_BINDS));
    if (over) for (const k in over) if (this.binds[k] && Array.isArray(over[k])) this.binds[k] = [String(over[k][0] || ''), String(over[k][1] || '')];
  },
  /** Belegung setzen; liegt der Code schon auf einer anderen Aktion, bekommt diese die bisherige Belegung (Tausch) */
  assign(a, slot, code) {
    const old = this.binds[a][slot];
    for (const k in this.binds) for (let i = 0; i < 2; i++) if ((k !== a || i !== slot) && code && this.binds[k][i] === code) this.binds[k][i] = k === a ? '' : old;
    this.binds[a][slot] = code;
  },
  /** nur die Abweichungen von der Grundbelegung (zum Speichern) */
  diff() { const o = {}; for (const k in this.binds) if (this.binds[k][0] !== DEFAULT_BINDS[k][0] || this.binds[k][1] !== DEFAULT_BINDS[k][1]) o[k] = this.binds[k].slice(); return o; },
  /** Beschriftung eines Codes */
  name(code) {
    if (!code) return '–';
    if (NAMES[code] && (code.startsWith('Mouse') || code.startsWith('#') || !this.layout)) return NAMES[code];
    if (this.layout && this.layout.get(code)) { const k = this.layout.get(code); return k === ' ' ? 'Leertaste' : k.length === 1 ? k.toUpperCase() : k; }
    if (NAMES[code]) return NAMES[code];
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
    return code;
  },
  /** Taste(n) einer Aktion als Text, z. B. für Hinweise */
  label(a) { const b = this.binds[a] || []; return b[0] ? this.name(b[0]) : b[1] ? this.name(b[1]) : '–'; },
  endFrame() {
    this.pressed.clear(); this.released.clear();
    this.mouse.dx = 0; this.mouse.dy = 0; this.mouse.wheel = 0;
    this.mouse.clicked.fill(false);
  },
};
