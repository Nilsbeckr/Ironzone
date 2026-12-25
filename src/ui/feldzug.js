import { MISSIONEN } from '../game/missionen.js';
import { fortschritt } from '../game/kampagne.js';
import { zeitText } from '../game/einsatzgut.js';
import { WEAPONS } from '../combat/weapons.js';

// Menüseite der Kampagne: links die Missionsliste, rechts Bild, Lage und Startknopf der gewählten Mission.
// Eine Mission wird frei, sobald die davor geschafft ist. Fortschritt: localStorage (kampagne.js).

const PIC = (n) => `assets/menu/${n}.webp`;
export const sterne = (n) => `<span class="st3" aria-label="${n} von 3 Sternen">${[0, 1, 2].map((i) => `<i class="${i < n ? 'an' : ''}"></i>`).join('')}</span>`;
/** erste offene Mission (alles geschafft: die letzte) und Zahl der geschafften */
export function stand() {
  const F = fortschritt(), fertig = MISSIONEN.filter((m) => F[m.id]).length, k = MISSIONEN.findIndex((m) => !F[m.id]);
  return { F, fertig, n: MISSIONEN.length, naechste: MISSIONEN[k < 0 ? MISSIONEN.length - 1 : k], frei: k < 0 ? MISSIONEN.length : k + 1, sterne: Object.values(F).reduce((a, q) => a + (q.sterne || 0), 0) };
}

export class Feldzug {
  /** on: { click(), start(mission), pic(name), karte(id) → Kartenname } */
  constructor(el, on) {
    this.el = el; this.on = on; this.wahl = null;
    const nimm = (e, klick) => { const b = e.target.closest('[data-m]'); if (!b || b.classList.contains('zu')) return; if (this.wahl !== b.dataset.m) { this.wahl = b.dataset.m; if (klick) on.click(); this.zeige(); } };
    el.addEventListener('click', (e) => { if (e.target.closest('[data-los]')) { this.los(); return; } nimm(e, true); });
    el.addEventListener('focusin', (e) => nimm(e, false)); el.addEventListener('dblclick', (e) => { if (e.target.closest('[data-m]:not(.zu)')) this.los(); });
  }
  los() { this.on.click(); this.on.start(MISSIONEN.find((m) => m.id === this.wahl)); }
  /** Seite öffnen: nächste offene Mission vorwählen */
  oeffne() {
    const S = this.S = stand(); this.wahl = S.naechste.id;
    this.el.innerHTML = `<nav class="mz" aria-label="Missionen">${MISSIONEN.map((m, i) => { const zu = i >= S.frei; return `<button data-m="${m.id}" class="${zu ? 'zu' : ''}" ${zu ? 'aria-disabled="true"' : ''}><u>${i + 1}</u><span><b>${m.n}</b><small>${zu ? 'Noch gesperrt' : m.art}</small></span>${zu ? '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>' : S.F[m.id] ? sterne(S.F[m.id].sterne) : ''}</button>`; }).join('')}</nav><article class="mb"></article>`;
    this.zeige(); this.el.querySelector(`[data-m="${this.wahl}"]`).focus({ preventScroll: true });
  }
  zeige() {
    const m = MISSIONEN.find((q) => q.id === this.wahl), i = MISSIONEN.indexOf(m), F = this.S.F[m.id], A = m.ausruestung || {}, W = A.waffe && WEAPONS[A.waffe];
    for (const b of this.el.querySelectorAll('[data-m]')) { b.classList.toggle('on', b.dataset.m === m.id); b.setAttribute('aria-current', b.dataset.m === m.id); }
    this.el.querySelector('.mb').innerHTML = `<div class="mp" style="background-image:url(${PIC('m-' + m.id)}),url(${PIC(m.map)})"></div><div class="mt"><small>Mission ${i + 1} · ${m.art}</small><h3>${m.n}</h3><p>${m.text}</p>
      <ul>${m.ziele.map((z) => `<li>${z.text}</li>`).join('')}</ul>
      <dl><dt>Ort</dt><dd>${this.on.karte(m.map)}${m.nacht ? ', nachts' : ''}</dd><dt>Bewaffnung</dt><dd>${W ? W.name : 'Deine Waffe aus der Waffenkammer'}</dd>${F ? `<dt>Bestzeit</dt><dd>${zeitText(F.zeit)}</dd>` : ''}<dt>Sterne</dt><dd>Geschafft, ohne Alarm, im ersten Anlauf</dd></dl>
      <button class="btn primary" data-los>${F ? 'Noch einmal spielen' : 'Mission starten'}</button></div>`;
    this.on.pic(m.map);
  }
}
