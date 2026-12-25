import { G } from '../core/context.js';
import { Input } from '../core/input.js';
import { WEAPONS, PRIMARIES, SECONDARIES, HEAVIES } from '../combat/weapons.js';
import { AMMO, ballisticTable, tableLookup } from '../combat/ballistics.js';
import { RANGE } from '../ai/bot.js';
import { ICONS, attIcon, iconFor } from './icons.js';
import { ATT, FITS, SLOTS, SLOT_NAMES, effDef, normAtt, hasAtt } from '../combat/attachments.js';

const $ = (id) => document.getElementById(id);
const clamp01 = (x) => Math.max(0.04, Math.min(1, x));

/** Kennwerte einer Waffe (0..1) für die Balkenanzeige – aus echten Ballistikdaten berechnet */
export function weaponStats(id, att = null) {
  const d = effDef(WEAPONS[id], att), a = AMMO[d.ammo];
  const tab = ballisticTable(a, d.v0);
  const v50 = tableLookup(tab, tab.vel, 50), e50 = 0.5 * a.mass * v50 * v50;
  const dmg = 0.85 * Math.sqrt(e50) * (d.pellets ? Math.min(d.pellets, 6) : 1);
  return {
    dmg: Math.round(0.85 * Math.sqrt(e50) * (d.pellets || 1)),
    e0: Math.round(0.5 * a.mass * d.v0 * d.v0),
    bars: [
      ['Schaden', clamp01(dmg / 75)],
      ['Reichweite', clamp01(Math.sqrt((RANGE[d.model] || 100) / 650))],
      ['Feuerrate', clamp01(d.rpm / 950)],
      ['Präzision', clamp01(1 - d.spread / 2.4 + (d.sight === 'scope' ? 0.15 : 0))],
      ['Handhabung', clamp01(1 - (d.mass - 0.8) / 8 - d.adsTime * 0.6)],
      ['Kontrolle', clamp01(1 - d.kick / 14)],
    ],
  };
}

function bars(st) {
  return st.bars.map(([n, v]) => `<div class="bar"><span>${n}</span><i><b style="width:${Math.round(v * 100)}%"></b></i></div>`).join('');
}
function card(id, on, small = false, att = null) {
  if (WEAPONS[id].launcher) {
    const d = WEAPONS[id], src = iconFor(id);
    return `<div class="wcard ${on ? 'on' : ''} small" data-id="${id}"><div class="wimg">${src ? `<img src="${src}" alt="${d.name}">` : ''}</div>
      <div class="winfo"><b>${d.name}</b><small>${AMMO[d.ammo].name} · ${d.mag + d.reserve} ${d.mag + d.reserve > 1 ? 'Raketen' : 'Rakete'} · ${d.mass} kg</small><small>${d.desc || ''}</small></div></div>`;
  }
  const d = effDef(WEAPONS[id], att), st = weaponStats(id, att), src = iconFor(id, att), img = src ? `<img src="${src}" alt="${d.name}">` : '<div class="noimg"></div>';
  const fit = hasAtt(d.att) ? `<em class="wfit">${SLOTS.filter((x) => d.att[x]).map((x) => ATT[x][d.att[x]].short).join(' · ')}</em>` : '';
  return `<div class="wcard ${on ? 'on' : ''} ${small ? 'small' : ''}" data-id="${id}">
    <div class="wimg">${img}${fit}</div>
    <div class="winfo"><b>${d.name}</b><small>${AMMO[d.ammo].name} · ${d.v0} m/s · ${d.rpm} Schuss/min · ${d.mag} Schuss · ${d.mass} kg</small>
    <div class="bars">${bars(st)}</div></div></div>`;
}

const OHNE = { optic: ['Kimme und Korn', '<path d="M8 30h32M24 30V14M14 30v-8h4M34 30v-8h-4"/>'], muzzle: ['ohne', ''], under: ['ohne', ''], side: ['ohne', ''], mag: ['Standardmagazin', '<path d="M18 7h13l-2 24-12 2z"/><path d="M18 12h12"/>'] };
/** Aufsatz-Auswahl für eine Waffe: links die Waffe mit allem, was dran ist, rechts je Montageplatz die passenden Teile als Bilder */
function attEditor(id, state) {
  const f = FITS[id] || {}, cur = normAtt(id, state.att && state.att[id]), W = WEAPONS[id];
  const slots = SLOTS.filter((x) => f[x] && f[x].length), bild = `<div class="att-w"><img src="${iconFor(id, cur)}" alt=""><b>${W.name}</b>`;
  if (!slots.length) return `<div class="att leer">${bild}<small>keine Montagemöglichkeit</small></div></div>`;
  const teil = (x, v) => { const on = (cur[x] || '') === v, a = v && ATT[x][v], o = OHNE[x] || ['ohne', ''];
    return `<button class="at ${on ? 'on' : ''}" data-slot="${x}" data-v="${v}" aria-pressed="${on}" title="${a ? `${a.desc} · ${a.mass} kg` : 'nichts angebaut'}"><i>${a ? `<img src="${attIcon(x, v)}" alt="">` : `<svg viewBox="0 0 48 40">${o[1] || '<path d="M14 10 34 30M34 10 14 30"/>'}</svg>`}</i><b>${a ? a.name : o[0]}</b></button>`; };
  return `<div class="att" data-id="${id}">${bild}<small>${SLOTS.filter((x) => cur[x]).map((x) => ATT[x][cur[x]].desc).join('<br>') || 'ohne Aufsätze'}</small></div><div class="att-s">` + slots.map((x) =>
    `<div class="att-row"><span>${SLOT_NAMES[x]}</span><div class="ats">${['', ...f[x]].map((v) => teil(x, v)).join('')}</div></div>`).join('') + '</div></div>';
}

/** Ausrüstungsauswahl im Einsatz-Bildschirm (Primär, Sekundär, Ausrüstung) mit Bildern */
export function renderLoadout(el, state, onChange) {
  const eq = (id, n) => `<div class="eq"><img src="${ICONS[id] || ''}" alt=""><span>${n}× ${id === 'frag' ? 'Handgranate' : 'Rauchgranate'}</span></div>`;
  const A = (id) => (state.att ? state.att[id] : null);
  el.innerHTML = `<h3 class="lo-h">Primärwaffe</h3><div class="wgrid">${PRIMARIES.map((id) => card(id, id === state.loadout, false, A(id))).join('')}</div>
    <h3 class="lo-h">Aufsätze</h3><div class="atts">${attEditor(state.loadout, state)}${attEditor(state.secondary, state)}</div>
    <h3 class="lo-h">Sekundärwaffe</h3><div class="wgrid two">${SECONDARIES.map((id) => card(id, id === state.secondary, true, A(id))).join('')}</div>
    <h3 class="lo-h">Raketenwerfer und Minigun</h3><div class="wgrid three">${HEAVIES.map((id) => card(id, id === state.heavy, true, null)).join('')}<button class="wcard none ${state.heavy ? '' : 'on'}" data-id="">ohne schwere Waffe<small>leichter, schneller</small></button></div>
    <h3 class="lo-h">Ausrüstung</h3><div class="eqrow">${eq('frag', 2)}${eq('smoke', 1)}<div class="eq"><img src="${ICONS.messer || ''}" alt=""><span>Kampfmesser <small>Taste ${Input.label('w4')}</small></span></div></div>`;
  el.querySelectorAll('.wcard').forEach((c) => {
    c.onclick = () => {
      const id = c.dataset.id;
      if (!id || HEAVIES.includes(id)) state.heavy = id || null; else if (PRIMARIES.includes(id)) state.loadout = id; else state.secondary = id;
      onChange && onChange(id);
    };
  });
  el.querySelectorAll('.att .at').forEach((c) => {
    c.onclick = () => {
      const id = c.closest('.att').dataset.id;
      state.att = state.att || {};
      const a = { ...(state.att[id] || {}) };
      if (c.dataset.v) a[c.dataset.slot] = c.dataset.v; else delete a[c.dataset.slot];
      state.att[id] = normAtt(id, a);
      onChange && onChange(id);
    };
  });
}

/** Inventarleiste im Spiel (unten rechts) */
export class Hotbar {
  constructor() { this.el = $('hotbar'); this.key = ''; }
  update() {
    const P = G.player; if (!P || !P.s.alive) { this.el.style.opacity = 0; return; }
    const s = P.s;
    const key = s.weapons.map((w) => (w ? w.id + (w.def.attKey || '') + w.mag + '/' + w.reserve : '-')).join('|') + s.wi + s.grenades.frag + s.grenades.smoke + (G.match ? G.match.mode : '');
    this.el.style.opacity = 1;
    if (key === this.key) return;
    this.key = key;
    let html = '';
    s.weapons.forEach((w, i) => {
      if (!w) { html += `<div class="slot empty"><em>${i + 1}</em></div>`; return; }
      html += `<div class="slot ${i === s.wi ? 'on' : ''}"><em>${i + 1}</em><img src="${iconFor(w.id, w.att)}" alt=""></div>`;
    });
    if (!(G.match && G.match.mode === 'br')) { html += `<div class="slot nade"><em>G</em><img src="${ICONS.frag || ''}" alt=""><span>${s.grenades.frag}</span></div>`;
    html += `<div class="slot nade"><em>H</em><img src="${ICONS.smoke || ''}" alt=""><span>${s.grenades.smoke}</span></div>`; }   // Battle Royale: keine Granaten, also auch keine Plätze dafür
    this.el.innerHTML = html;
  }
}

const WSLOT_NAMES = ['Primär', 'Sekundär', 'Werfer', 'Nahkampf'];
/** Inventar-Bildschirm (Taste I): getragene Ausrüstung mit großen Bildern und Kennwerten */
export class InventoryScreen {
  constructor() { this.el = $('inventory'); this.open = false; }
  toggle() { this.open = !this.open; this.el.classList.toggle('hidden', !this.open); if (this.open) this.render(); }
  close() { if (this.open) this.toggle(); }
  render() {
    const P = G.player; if (!P) return;
    const s = P.s;
    let html = '<h2>Inventar</h2><div class="inv-grid">';
    s.weapons.forEach((w, i) => {
      const slotName = WSLOT_NAMES[i] || 'Waffe', key = Input.label(['w1', 'w2', 'w3', 'w4'][i] || 'w1');
      if (!w) { html += `<div class="inv-item"><div class="inv-slot">${slotName} · leer</div><p class="hint">${i === 2 ? 'Kein Werfer dabei – Werfer im Waffenmenü wählen oder mit F aufheben' : 'Waffe verloren – mit F eine herumliegende Waffe aufheben'}</p></div>`; return; }
      if (w.def.melee) { html += `<div class="inv-item ${i === s.wi ? 'on' : ''}"><div class="inv-slot">${slotName} · Taste ${key}</div><img src="${iconFor(w.id)}" alt=""><h3>${w.def.name}</h3>
        <div class="inv-facts"><span>Klinge 17,5 cm</span><span>Stich von hinten tödlich</span><span>${w.def.mass} kg</span></div></div>`; return; }
      const d = w.def, st = weaponStats(w.id, w.att);
      html += `<div class="inv-item ${i === s.wi ? 'on' : ''}"><div class="inv-slot">${slotName} · Taste ${key}</div>
        <img src="${iconFor(w.id, w.att)}" alt=""><h3>${d.name}</h3>${hasAtt(w.att) ? `<p class="inv-att">${SLOTS.filter((x) => w.att[x]).map((x) => ATT[x][w.att[x]].name).join(' · ')}</p>` : ''}
        <div class="inv-facts"><span>${AMMO[d.ammo].name}</span><span>${w.mag} / ${w.reserve} Schuss</span><span>${d.modes.join(' / ')}</span>
        <span>V₀ ${d.v0} m/s</span><span>${st.e0} J Mündungsenergie</span><span>${d.mass} kg</span></div>
        <div class="bars">${bars(st)}</div></div>`;
    });
    if (!(G.match && G.match.mode === 'br')) html += `<div class="inv-item eqbox"><div class="inv-slot">Ausrüstung</div>
      <div class="eqrow"><div class="eq"><img src="${ICONS.frag || ''}" alt=""><span>${s.grenades.frag}× Handgranate <small>Taste ${Input.label('frag')}</small></span></div>
      <div class="eq"><img src="${ICONS.smoke || ''}" alt=""><span>${s.grenades.smoke}× Rauchgranate <small>Taste ${Input.label('smoke')}</small></span></div></div>
      <p class="hint">Splittergranate: ~70 Splitter, Wirkradius ca. 7 m · Rauch blockiert die Sicht der Bots</p></div>`;
    if (s.tasche && s.tasche.length) html += `<div class="inv-item eqbox"><div class="inv-slot">Eingesteckte Aufsätze</div><div class="ats">${s.tasche.map((e, i) => `<div class="at"><kbd>${i + 5}</kbd><i><img src="${attIcon(e.slot, e.id)}" alt=""></i><b>${ATT[e.slot][e.id].name}</b></div>`).join('')}</div><p class="hint">Tasten 5–9: anbringen oder tauschen</p></div>`;
    html += '</div><p class="hint">I schließen · 1/2 Waffe wechseln</p>';
    this.el.innerHTML = html;
  }
}
