// Startbildschirm und Menüführung: Titel → Hauptmenü → Gefecht einrichten / Waffenkammer, dazu Einstellungen und Steuerung als Blatt,
// das auch das Pausenmenü benutzt. Bedienbar mit Maus, Pfeiltasten + Eingabe und Esc (zurück). Die Hintergründe sind Aufnahmen aus dem Spiel.

const $ = (id) => document.getElementById(id), vis = (id) => !$(id).classList.contains('hidden');
const PIC = (n) => `assets/menu/${n}.webp`;
const TIPS = [
  'Geschosse fallen und driften im Wind: auf weite Entfernung höher zielen.',
  'Umschalttaste beim Zielen hält den Atem an und beruhigt die Waffe.',
  'Holz und Blech halten kein Gewehrgeschoss auf. Beton und Fels schon.',
  'Treffer ins Bein bringen Gegner zu Fall. Sie stehen aber wieder auf.',
  'Z schaltet die Zeitlupe ein und aus.',
  'Mit Q und E um die Ecke lehnen: du zeigst weniger von dir.',
  'Rauch (H) nimmt den Gegnern die Sicht.',
];

export class StartMenu {
  /** on: { page(name) nach jedem Seitenwechsel, click() für den Klickton } */
  constructor(on) {
    this.on = on; this.page = 'title'; this.el = $('menu'); this.layers = [...this.el.querySelectorAll('.bg i')]; this.li = 0; this.pic = '';
    this.setPic('titel');
    $('btn-title').onclick = () => this.enter();
    this.el.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { on.click(); this.go(b.dataset.go); }; });
    document.querySelectorAll('[data-sheet]').forEach((b) => { b.onclick = () => { on.click(); this.sheet(b.dataset.sheet); }; });
    document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => { on.click(); this.sheet(null); }; });
    document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { on.click(); this.sheet(b.dataset.tab); }; });
    $('btn-full').onclick = () => { on.click(); if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); };
    document.addEventListener('fullscreenchange', () => { $('full-label').textContent = document.fullscreenElement ? 'Fenster' : 'Vollbild'; });
    addEventListener('keydown', (e) => this.key(e), true);
  }
  get open() { return vis('menu'); }
  enter() { this.on.click(); this.go('home'); }
  go(p) {
    this.page = p; this.el.dataset.page = p; this.on.page(p); if (p === 'title' || p === 'home') this.setPic('titel');
    if (p === 'kampagne') return; const f = this.el.querySelector(`.pg-${p} [data-first]`) || this.el.querySelector(`.pg-${p} button`); if (f && p !== 'title') f.focus({ preventScroll: true });
  }
  /** Hintergrundbild weich überblenden */
  setPic(n) {
    if (this.pic === n) return; this.pic = n; const im = new Image(); im.onload = () => { if (this.pic !== n) return; const a = this.layers[this.li ^= 1], b = this.layers[this.li ^ 1]; a.style.backgroundImage = `url(${im.src})`; a.classList.add('on'); b.classList.remove('on'); }; im.src = PIC(n);
  }
  /** Blatt mit Einstellungen oder Steuerung (null = schließen) */
  sheet(name) {
    $('sheet').classList.toggle('hidden', !name); if (!name) { const b = vis('pause') ? $('btn-resume') : this.el.querySelector('.pg-' + this.page + ' button'); b && b.focus({ preventScroll: true }); return; }
    for (const p of ['settings', 'keys']) { $('tab-' + p).classList.toggle('hidden', p !== name); }
    document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  }
  loading(map, mode, mis = null) {
    const L = $('loading'); L.style.backgroundImage = `linear-gradient(0deg,rgba(6,8,10,.92),rgba(6,8,10,.25) 55%,rgba(6,8,10,.55)),${mis ? `url(${PIC('m-' + mis.id)}),` : ''}url(${PIC(map ? map.id : 'titel')})`;
    if (mis) { $('load-map').textContent = mis.n; $('load-mode').textContent = `Kampagne · ${map.name}`; $('load-tip').textContent = mis.text; return; }
    $('load-map').textContent = map ? map.name : 'IRONZONE'; $('load-mode').textContent = mode || ''; $('load-tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
  }
  key(e) {
    const sh = vis('sheet'), pause = vis('pause'); if (!this.open && !pause && !sh || vis('loading')) return;
    if (e.target.tagName === 'SELECT') return;
    if (this.open && !sh && this.page === 'title') { if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key !== 'Tab') { e.preventDefault(); this.enter(); } return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (sh) this.sheet(null); else if (pause) return; else if (this.page !== 'home') { this.on.click(); this.go('home'); } else this.go('title'); return; }
    if (this.open && !sh && this.page === 'play' && (e.key === 'q' || e.key === 'e' || e.key === 'Q' || e.key === 'E') && !e.metaKey && !e.ctrlKey) { e.preventDefault(); this.on.tab(e.key.toLowerCase() === 'q' ? -1 : 1); return; }
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d || (e.target.type === 'range' && e.key.match(/Left|Right/))) return;
    const root = sh ? $('sheet') : pause ? $('pause') : this.el.querySelector('.pg-' + this.page), all = [...root.querySelectorAll('button,input,select,[tabindex="0"]')].filter((b) => !b.disabled && b.offsetParent);
    if (!all.length) return; e.preventDefault(); const i = all.indexOf(document.activeElement); all[(i + d + all.length) % all.length].focus();
  }
}

/** Knopf, der erst beim zweiten Klick auslöst (laufendes Gefecht verlassen) */
export function confirmButton(b, text, fn) {
  const label = b.textContent; let t = 0;
  const reset = () => { clearTimeout(t); t = 0; b.textContent = label; b.classList.remove('warn'); };
  b.onclick = () => { if (t) { reset(); fn(); return; } b.textContent = text; b.classList.add('warn'); t = setTimeout(reset, 3000); };
}
