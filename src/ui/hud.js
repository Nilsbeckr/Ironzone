import { wasserHoehe } from '../world/wasser.js';
import * as THREE from 'three';
import { G, FARBE, istEigen, teamFarbe, teamCss } from '../core/context.js';
import { Input } from '../core/input.js';
import { TEIL, durchLinse } from '../core/geteilt.js';
import { beuteText } from '../game/br.js';

const $ = (id) => document.getElementById(id);
const DIRS = { 0: 'N', 45: 'NO', 90: 'O', 135: 'SO', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

export class HUD {
  constructor() {
    this.el = {};
    for (const id of ['hud', 'hp-fill', 'hp-num', 'w-name', 'w-mag', 'w-res', 'w-mode', 'stance', 'tk-eigen', 'tk-feind', 'health', 'points', 'timer',
      'capture', 'cap-label', 'cap-fill', 'killfeed', 'minimap', 'compass-strip', 'crosshair', 'hitmarker', 'scope', 'vignette', 'dmg-ind', 'notify',
      'center-msg', 'scoreboard', 'flash', 'pickhint', 'brinfo', 'topbar', 'alive', 'safe']) this.el[id] = $(id);
    this.mm = this.el.minimap.getContext('2d');
    // Kompass-Leiste
    let html = '';
    for (let d = -360; d <= 720; d += 15) { const n = ((d % 360) + 360) % 360; html += `<span class="${DIRS[n] ? 'c' : ''}">${DIRS[n] || '·'}</span>`; }
    this.el['compass-strip'].innerHTML = html;
    this.hitT = 0; this.vig = 0; this.dmgArcs = []; this.lastFeed = [];
    this.mapImg = null;
  }

  show(on) { this.el.hud.classList.toggle('hidden', !on); }

  /** Draufsicht der Karte für Minimap und Einsatzkarte vorberechnen */
  buildMapImage() {
    const N = G.terrain.size > 500 ? 1024 : 512, c = document.createElement('canvas'); c.width = c.height = N;
    const ctx = c.getContext('2d'), M = N / 2, klein = document.createElement('canvas'); klein.width = klein.height = M; const kx = klein.getContext('2d'), img = kx.createImageData(M, M);   // Gelände in halber Auflösung (weiche Farben), Gebäude darüber in voller
    const W = G.world, T = G.terrain, size = T.size, half = size / 2;
    const col = new THREE.Color();
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const x = -half + (i + 0.5) / M * size, z = -half + (j + 0.5) / M * size;
      const h = T.heightAt(x, z), n = T.normalAt(x, z);
      col.set(T.colorFn(x, z, h, 1 - n.y));
      const shade = 0.75 + 0.35 * (n.x * -0.5 + n.z * -0.5 + n.y * 0.7);
      const k = (j * M + i) * 4;
      let r = col.r * shade, g = col.g * shade, b = col.b * shade;
      const nass = h < wasserHoehe(x, z), l = (r * 0.3 + g * 0.59 + b * 0.11) * 0.85 + 0.03;   // entsättigt, damit die Zeichen darauf klar lesbar sind
      r = l + (r - l) * 0.16; g = l + (g - l) * 0.16; b = l + (b - l) * 0.16; if (nass) { r = 0.085; g = 0.11; b = 0.125; }
      img.data[k] = r * 255; img.data[k + 1] = g * 255; img.data[k + 2] = b * 255; img.data[k + 3] = 255;
    }
    kx.putImageData(img, 0, 0); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(klein, 0, 0, N, N);
    const s = N / size;
    for (const cl of W.colliders) {
      if (!cl.solid || (cl.di ? !cl.umriss : cl.maxY - cl.minY < 0.6)) continue;
      ctx.fillStyle = cl.mat.sound === 'soft' ? 'rgba(150,152,148,.35)' : 'rgba(196,200,198,.62)';
      if (cl.type === 1) { if (cl.r > 0.5) { ctx.beginPath(); ctx.arc((cl.x + half) * s, (cl.z + half) * s, cl.r * s, 0, 7); ctx.fill(); } continue; }
      ctx.beginPath();
      const U = cl.umriss, m = U ? U.length : cl.n; for (let k = 0; k < m; k++) { const px = ((U ? U[k][0] : cl.poly[k * 2]) + half) * s, pz = ((U ? U[k][1] : cl.poly[k * 2 + 1]) + half) * s; k ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz); }
      ctx.closePath(); ctx.fill();
    }
    this.mapImg = c; this.mapScale = s; this.mapHalf = half;
    return c;
  }

  hitmarker(kill, head) {
    const h = this.el.hitmarker;
    h.classList.toggle('kill', kill || head);
    this.hitT = kill ? 0.32 : 0.16; this.hitA = kill ? 0.75 : 0.5; h.style.opacity = this.hitA;
  }

  damaged(attacker, amount, info) {
    this.vig = Math.min(1, this.vig + amount / 60);
    if (G.player && G.player.flinch) G.player.flinch(Math.min(40, amount));
    if (attacker && attacker.pos && G.player) {
      const dx = attacker.pos.x - G.player.s.pos.x, dz = attacker.pos.z - G.player.s.pos.z;
      const ang = Math.atan2(dx, -dz) + G.player.yaw; // relativ zur Blickrichtung
      const el = document.createElement('div'); el.className = 'dmg-arc';
      el.style.transform = `rotate(${ang}rad)`;
      this.el['dmg-ind'].appendChild(el);
      setTimeout(() => { el.style.opacity = 0; }, 900); setTimeout(() => el.remove(), 1200);
    }
  }

  killfeed(killer, victim, info) {
    const e = document.createElement('div'); e.className = 'kf';
    const br = G.match && G.match.solo;   // Battle Royale und Alle gegen alle: keine Teamfarben, nur der eigene Name hervorgehoben
    const nm = (s) => `<span class="${br ? (s.isPlayer ? 'me-n' : 'n') : teamCss(s.team)}">${s.name}</span>`;
    const w = info.weapon || '';
    e.innerHTML = killer && killer !== victim ? `${nm(killer)}<span class="w">[${w}${info.zone === 'head' ? ' ✛' : ''}]</span>${nm(victim)}` : `${nm(victim)}<span class="w">[${w || 'Unfall'}]</span>`;
    if ((killer && killer.isPlayer) || victim.isPlayer) e.classList.add('me');
    const kf = this.el.killfeed; kf.prepend(e);
    while (kf.children.length > 6) kf.lastChild.remove();
    setTimeout(() => e.remove(), 7000);
  }

  notify(text, kind) {
    const e = document.createElement('div'); e.className = 'nt'; e.textContent = text;
    if (kind === 'bad') e.classList.add('bad');
    this.el.notify.appendChild(e); setTimeout(() => e.remove(), 2300);
    while (this.el.notify.children.length > 4) this.el.notify.firstChild.remove();
  }

  center(html, dur = 2.5) {
    const c = this.el['center-msg']; c.innerHTML = html; c.style.opacity = 1;
    clearTimeout(this._ct); if (dur > 0) this._ct = setTimeout(() => { c.style.opacity = 0; }, dur * 1000);
  }

  endMatch(winner) {
    const pt = G.player ? G.player.s.team : 0;
    if (G.match && G.match.mode === 'ffa') { const r = G.match.ranking(), pl = G.player.s, i = r.indexOf(pl) + 1; this.onEnd && this.onEnd(winner === pt ? (G.match.begrenzt() ? (G.match.runden > 1 ? 'Sieg – meiste Runden' : 'Sieg – letzter Überlebender') : 'Sieg – meiste Abschüsse') : G.match.runden > 1 ? 'Niederlage' : `PLATZ ${i} VON ${r.length}`, winner === pt ? pt : -2); return; }
    if (G.match && G.match.mode === 'monster') { const H = G.horde; this.onEnd && this.onEnd(winner === pt ? 'Überlebt – alle Wellen überstanden' : H && H.fireOut ? `Feuer erloschen – Welle ${H.wave}` : `Gefressen – Welle ${H ? H.wave : '?'}`, winner === pt ? pt : -2); return; }
    if (G.match && G.match.mode === 'br') { const pl = G.player.s; this.onEnd && this.onEnd(winner === pt ? 'Sieg – letzter Überlebender' : `Platz ${pl.place || '?'} von ${G.soldiers.length}`, winner === pt ? pt : -2); return; }
    const t = winner < 0 ? 'Unentschieden' : winner === pt ? 'Sieg' : 'Niederlage';
    this.onEnd && this.onEnd(t, winner);
  }

  update(dt) {
    const P = G.player; if (!P) return;
    const s = P.s, w = s.weapon, E = this.el, M = G.match;
    // Gesundheit
    const hp = Math.max(0, Math.ceil(s.health));
    E['hp-fill'].style.width = hp + '%';
    E.health.className = hp > 99 ? 'voll' : hp > 35 ? '' : 'knapp';
    E['hp-num'].textContent = hp;
    if (w) {
      E['w-name'].textContent = w.def.name;
      E['w-mag'].textContent = w.def.melee ? '—' : w.mag; E['w-res'].textContent = w.def.melee ? '' : w.reserve;
      E['w-mag'].style.color = w.mag <= w.def.mag * 0.25 ? FARBE.feind : '';
      E['w-mode'].textContent = w.reloading ? 'Nachladen' : w.def.melee ? '' : w.def.modes[w.mode][0] + w.def.modes[w.mode].slice(1).toLowerCase();
    }
    const lage = [{ crouch: 'Geduckt', prone: 'Liegend' }[s.stance], P.adsToggle && 'Zielen (T)', P.breathHold && 'Atem angehalten', s.legWound > G.time && 'Bein verletzt', s.armWound > G.time && 'Arm verletzt', G.time - (s.resupplyT ?? -9) < 0.6 && s.weapons.some((w) => w && w.reserve < w.def.reserve) && 'Nachschub'].filter(Boolean).join('  ·  ');
    if (lage !== this._lage) E.stance.textContent = this._lage = lage;
    // Hinweis: Waffe aufheben
    const ph = s.alive && P.pickHint ? P.pickHint.p : null;
    const hin = !ph && s.alive && G.map.hinweis; E.pickhint.classList.toggle('hidden', !ph && !hin); if (hin && hin !== this._ph) { E.pickhint.innerHTML = this._ph = hin; }
    if (ph) { const t = `<b>${Input.label('use')}</b> ${beuteText(s, ph)}`; if (t !== this._ph) { E.pickhint.innerHTML = t; this._ph = t; } }
    // Battle Royale: Zahl der übrigen Spieler oben rechts (keine Positionen), darunter Zone, Weste, Verband
    const br = M.mode === 'br', ffa = M.mode === 'ffa', mon = M.mode === 'monster', kam = !!G.mission, solo = br || ffa || mon || kam;
    E.brinfo.classList.toggle('hidden', !solo || kam); E.alive.classList.toggle('hidden', !solo || kam); E.topbar.classList.toggle('hidden', solo); E.hud.classList.toggle('br', solo);
    if (ffa) {   // Alle gegen alle: eigene Abschüsse / Limit, darunter Platz, Führender und Restzeit
      const r = M.ranking(), lead = r[0], place = r.indexOf(s) + 1;
      const fest = M.begrenzt(), a = fest ? `<b>${G.soldiers.filter((o) => o.alive || M.darf(o)).length}</b><span>übrig</span>` : `<b>${s.kills}</b><span>/ ${M.killLimit}</span>`; if (a !== this._alive) { E.alive.innerHTML = a; this._alive = a; }
      const left = Math.max(0, (M.opts.timeLimit || 0) - M.time), mm = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
      const txt = fest ? `${s.kills} Abschüsse<br>${M.leben[0] === 1 ? 'Nur ein Leben' : `Deine Leben: <b>${Math.max(0, M.leben[0] - (s.rd || 0))}</b>`}` + (M.runden > 1 ? `<br>Runde ${M.runde} von ${M.runden} · gewonnen: ${M.siege.get(s.team) || 0}` : '') + (M.opts.timeLimit ? `<br><small>noch ${mm}</small>` : '') : `Platz <b>${place}</b> von ${r.length}<br>${lead === s ? 'Du führst' : `Führung: ${lead.name} (${lead.kills})`}` + (M.opts.timeLimit ? `<br><small>noch ${mm}</small>` : '');
      if (txt !== this._br) { E.brinfo.innerHTML = txt; this._br = txt; }
    }
    if (mon && G.horde) {   // Monster-Modus: Welle, verbleibende Gegner, Leben, Hinweis zur Lampe
      const H = G.horde, a = H.wave ? `<b>${H.wave}</b><span>${isFinite(H.waves) ? '/ ' + H.waves : 'Welle'}</span>` : '<b>–</b><span>Welle</span>';
      if (a !== this._alive) { E.alive.innerHTML = a; this._alive = a; }
      const left = H.left, F = G.flashlight;
      const txt = (H.state === 'wave' ? `Noch <b>${left}</b> ${left === 1 ? 'Gegner' : 'Gegner'}${H.mAlive ? ' · <span class="bad">Monster in der Nähe</span>' : ''}` : `Nächste Welle in <b>${Math.max(0, Math.ceil(H.t))}</b> s`) +
        `<br>Feuer <b class="${H.camp.hp < 35 ? 'bad' : ''}">${Math.ceil(H.camp.hp)} %</b>` + `<br>Erledigt: ${H.zKills} Zombies · ${H.mKills} Monster<br>Leben ${isFinite(H.lives) ? H.lives : '∞'}` + (F && !F.on ? `<br><small>Lampe aus – [${Input.label('light')}]</small>` : '');
      if (txt !== this._br) { E.brinfo.innerHTML = txt; this._br = txt; }
    }
    const safe = M.safeUntil > G.time ? Math.ceil(M.safeUntil - G.time) : 0;
    E.safe.classList.toggle('hidden', !safe);
    if (safe && safe !== this._safe) { E.safe.innerHTML = `<b>Schutzphase ${safe}</b><span>Niemand kann verletzt werden – such dir Deckung und eine Waffe</span>`; this._safe = safe; }
    if (br && G.zone) {
      const Z = G.zone, alive = G.soldiers.filter((o) => o.alive).length, out = s.alive && !Z.inside(s.pos.x, s.pos.z);
      if (alive !== this._alive) { E.alive.innerHTML = `<b>${alive}</b><span>übrig</span>`; this._alive = alive; }
      const tt = Math.max(0, Math.ceil(Z.t)), mm = `${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, '0')}`;
      const txt = `${s.kills} Abschüsse<br>${Z.phase >= 6 ? 'Letzte Zone' : Z.state === 'wait' ? 'Zone schrumpft in ' + mm : 'Zone schrumpft … ' + mm}` +
        `<br>Weste ${Math.round(s.armor)} · Verband ${s.medkits} <small>[V]</small>` + (out ? `<br><span class="bad">Außerhalb der Zone −${Z.dps}/s</span>` : '');
      if (txt !== this._br) { E.brinfo.innerHTML = txt; this._br = txt; }
    }
    // Tickets & Punkte
    const tkTxt = (t) => (M.mode === 'range' || M.mode === 'br' ? '–' : M.begrenzt(t) ? M.uebrig(t) : isFinite(M.tickets[t]) ? M.tickets[t] : '∞');
    E['tk-eigen'].textContent = tkTxt(s.team === 1 ? 1 : 0); E['tk-feind'].textContent = tkTxt(s.team === 1 ? 0 : 1);
    if (M.mode === 'conquest') {
      let html = '';
      for (const p of G.map.points) html += `<div class="pt ${p.owner >= 0 ? teamCss(p.owner) : ''} ${p.contest ? 'contest' : ''}">${p.name}</div>`;
      if (html !== this._ptHtml) { E.points.innerHTML = html; this._ptHtml = html; }
      // Eroberungsbalken
      let cur = null;
      for (const p of G.map.points) if (s.alive && Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < p.r) cur = p;
      E.capture.classList.toggle('hidden', !cur);
      if (cur) {
        E['cap-label'].textContent = `${cur.name} · ${cur.label}${cur.contest ? ' – umkämpft' : ''}`;
        E['cap-fill'].style.width = Math.abs(cur.progress) * 100 + '%';
        E['cap-fill'].style.background = teamFarbe(cur.progress < 0 ? 0 : cur.progress > 0 ? 1 : -1);
      }
      E.timer.textContent = M.runden > 1 ? `Runde ${M.runde} von ${M.runden} · ${M.siege.get(0) || 0} : ${M.siege.get(1) || 0}` : M.begrenzt(0) || M.begrenzt(1) ? 'Leben im Team' : '';
    } else if (M.mode === 'tdm') {
      E.points.innerHTML = ''; this._ptHtml = '';
      const left = Math.max(0, (M.opts.timeLimit || 0) - M.time);
      const zeit = M.opts.timeLimit ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} · ` : '';
      E.timer.textContent = M.runden > 1 ? `${zeit}Runde ${M.runde} von ${M.runden} · ${M.siege.get(0) || 0} : ${M.siege.get(1) || 0}` : M.begrenzt(0) && M.begrenzt(1) ? `${zeit}${M.leben[0] === 1 && M.leben[1] === 1 ? 'Last Man Standing' : 'Leben im Team'}` : zeit ? `${zeit}noch ${M.tickets[0]} / ${M.tickets[1]} Abschüsse` : '';
    }
    // Fadenkreuz (Streuung -> Pixel)
    const cam = G.camera;
    const spread = s.alive && w ? s.spreadMrad(w) * 0.001 : 0;
    const ts = Math.tan(cam.fov * Math.PI / 360), LI = TEIL.uLinse, px = Math.max(3, spread / ts * innerHeight / 2 * (LI[0] > 0 ? LI[1] / LI[0] : 1)), N = P.nach, [zx, zy] = durchLinse(-Math.tan(N.vx) / ts / cam.aspect, Math.tan(N.vy) / ts);   // die Körperkamera zieht nach: das Fadenkreuz steht da, wohin die Waffe zeigt
    E.crosshair.style.transform = `translate(${(zx * innerWidth / 2).toFixed(1)}px,${(-zy * innerHeight / 2).toFixed(1)}px)`;
    const ch = E.crosshair.children;
    ch[0].style.top = (-px - 5) + 'px'; ch[1].style.top = px + 'px'; ch[2].style.left = (-px - 5) + 'px'; ch[3].style.left = px + 'px';
    E.crosshair.style.opacity = s.alive && (s.adsT < 0.6 || w && w.def.sight === 'none') && !s.sprinting ? 1 : 0;
    E.scope.classList.toggle('hidden', !P.scoped);
    E.scope.classList.toggle('post', !!G.postScope); if (P.scoped) E.scope.style.opacity = G.postScope ? Math.min(1, (P.scopeT || 0) * 1.6 - 0.2) : 1;
    if (P.scoped && w) { const k = (w.def.reticle || 'mil') + '|' + cam.fov.toFixed(2); if (k !== this._ret) { this._ret = k; E.scope.innerHTML = reticle(w.def.reticle || 'mil', cam.fov); } }
    // Treffermarker & Vignette
    if (this.hitT > 0) { this.hitT -= dt; E.hitmarker.style.opacity = this.hitA * Math.max(0, Math.min(1, this.hitT / 0.12)); }
    this.vig = Math.max(0, this.vig - dt * 0.6);
    const low = s.alive && s.health < 35 ? (35 - s.health) / 35 * 0.6 : 0;
    E.vignette.style.opacity = Math.min(1, this.vig + low + s.suppression * 0.15);
    // Kompass
    const hd = ((-P.yaw * 180 / Math.PI) % 360 + 360) % 360;
    E['compass-strip'].style.transform = `translateX(${180 - (hd + 360) / 15 * 30 - 15}px)`;
    // Scoreboard
    const tab = Input.act('score');
    E.scoreboard.classList.toggle('hidden', !tab);
    if (tab && (this._sbT = (this._sbT || 0) - dt) <= 0) { this._sbT = 0.4; this.renderScoreboard(); }
    if (G.frame % 3 === 0) this.drawMinimap();
  }

  renderScoreboard() {
    let html = '';
    if (G.mission) { const M = G.mission; this.el.scoreboard.innerHTML = `<div class="sb-team neutral"><h3><span>${M.def.n}</span><span>${M.def.art}</span></h3><p class="sb-text">${M.def.text}</p>${M.def.ziele.slice(0, M.i + 1).map((z, i) => `<div class="sb-ziel ${i < M.i ? 'ok' : ''}">${i < M.i ? '✓' : '▸'} ${z.text}</div>`).join('')}</div>`; return; }
    if (G.match.mode === 'ffa') { // alle gegen alle: eine Rangliste
      html += `<div class="sb-team neutral"><h3><span>Alle gegen alle</span><span>${G.match.begrenzt() ? (G.match.runden > 1 ? `Runde ${G.match.runde} von ${G.match.runden}` : 'Last Man Standing') : `Ziel: ${G.match.killLimit} Abschüsse`}</span></h3><div class="sb-row head"><span>Name</span><span>K</span><span>T</span><span>Punkte</span></div>`;
      for (const s of G.match.ranking()) html += `<div class="sb-row ${s.isPlayer ? 'me' : ''} ${s.alive ? '' : 'dead'}"><span>${s.name}</span><span>${s.kills}</span><span>${s.deaths}</span><span>${s.score}</span></div>`;
      this.el.scoreboard.innerHTML = html + '</div>';
      return;
    }
    if (G.match.mode === 'monster' && G.horde) {
      const H = G.horde, s = G.player.s;
      html += `<div class="sb-team neutral"><h3><span>Monster-Modus</span><span>Welle ${H.wave}${isFinite(H.waves) ? ' / ' + H.waves : ''}</span></h3><div class="sb-row head"><span></span><span></span><span></span><span></span></div>`;
      for (const [k, v] of [['Zombies erledigt', H.zKills], ['davon Kopftreffer', H.heads], ['Monster erlegt', H.mKills], ['Tode', s.deaths], ['Leben übrig', isFinite(H.lives) ? H.lives : '∞'], ['Punkte', s.score]]) html += `<div class="sb-row me"><span>${k}</span><span></span><span></span><span>${v}</span></div>`;
      this.el.scoreboard.innerHTML = html + '</div>';
      return;
    }
    if (G.match.mode === 'br') { // jeder gegen jeden: eine Liste nach Abschüssen
      const list = [...G.soldiers].sort((a, b) => (b.alive - a.alive) || (b.kills - a.kills) || ((a.place || 0) - (b.place || 0)));
      html += `<div class="sb-team neutral"><h3><span>Battle Royale</span><span>${G.soldiers.filter((o) => o.alive).length} am Leben</span></h3><div class="sb-row head"><span>Name</span><span>K</span><span>Platz</span><span></span></div>`;
      for (const s of list) html += `<div class="sb-row ${s.isPlayer ? 'me' : ''} ${s.alive ? '' : 'dead'}"><span>${s.name}</span><span>${s.kills}</span><span>${s.alive ? '–' : '#' + (s.place || '?')}</span><span></span></div>`;
      this.el.scoreboard.innerHTML = html + '</div>';
      return;
    }
    for (const t of G.eigen ? [1, 0] : [0, 1]) {
      const list = G.soldiers.filter((s) => s.team === t).sort((a, b) => b.score - a.score);
      html += `<div class="sb-team ${teamCss(t)}"><h3><span>${istEigen(t) ? 'Dein Team' : 'Gegner'}</span><span>${G.match.mode === 'range' ? '' : G.match.begrenzt(t) ? G.match.uebrig(t) + ' Leben' : isFinite(G.match.tickets[t]) ? G.match.tickets[t] : '∞'}</span></h3>
        <div class="sb-row head"><span>Name</span><span>K</span><span>T</span><span>Punkte</span></div>`;
      for (const s of list) html += `<div class="sb-row ${s.isPlayer ? 'me' : ''} ${s.alive ? '' : 'dead'}"><span>${s.name}</span><span>${s.kills}</span><span>${s.deaths}</span><span>${s.score}</span></div>`;
      html += '</div>';
    }
    this.el.scoreboard.innerHTML = html;
  }

  drawMinimap() {
    const ctx = this.mm, P = G.player, R = 110, scale = 1.4; // px pro Meter
    ctx.clearRect(0, 0, 220, 220);
    ctx.save();
    ctx.beginPath(); ctx.arc(R, R, R - 2, 0, 7); ctx.clip();
    ctx.fillStyle = 'rgba(14,17,17,.7)'; ctx.fillRect(0, 0, 220, 220);
    const s = P.s, cx = s.alive ? s.pos.x : P.camera.position.x, cz = s.alive ? s.pos.z : P.camera.position.z;
    ctx.translate(R, R); ctx.rotate(P.yaw); ctx.translate(-cx * scale, -cz * scale);
    if (this.mapImg) {
      ctx.globalAlpha = 0.85;
      const k = scale / this.mapScale;
      ctx.drawImage(this.mapImg, -this.mapHalf * scale, -this.mapHalf * scale, this.mapImg.width * k, this.mapImg.height * k);
      ctx.globalAlpha = 1;
    }
    if (G.match.mode === 'br' && G.zone) { // aktuelle Zone (weiß) und nächster Kreis (blau)
      const Z = G.zone;
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.arc(Z.cx * scale, Z.cz * scale, Z.r * scale, 0, 7); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.beginPath(); ctx.arc(Z.to.cx * scale, Z.to.cz * scale, Z.to.r * scale, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    }
    if (G.match.mode === 'conquest') for (const p of G.map.points) {
      ctx.fillStyle = teamFarbe(p.owner);
      ctx.beginPath(); ctx.arc(p.x * scale, p.z * scale, 9, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(p.x * scale, p.z * scale); ctx.rotate(-P.yaw);
      ctx.fillStyle = '#111'; ctx.font = 'bold 12px Rajdhani'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.name, 0, 1); ctx.restore();
    }
    if (G.horde && G.horde.camp) {   // Lagerfeuer
      const C = G.horde.camp.pos, f = G.horde.camp.out ? 0.25 : 0.7 + 0.3 * Math.sin(G.time * 6);
      ctx.fillStyle = `rgba(255,140,40,${0.35 * f})`; ctx.beginPath(); ctx.arc(C.x * scale, C.z * scale, 10, 0, 7); ctx.fill();
      ctx.fillStyle = G.horde.camp.out ? '#777' : '#ffb347'; ctx.beginPath(); ctx.arc(C.x * scale, C.z * scale, 4.5, 0, 7); ctx.fill();
    }
    if (G.mission) for (const o of G.mission.orte) if (o[3] !== 'f') {   // Ziele der Mission; außerhalb des Ausschnitts am Rand
      let dx = o[0] - cx, dz = o[2] - cz; const d = Math.hypot(dx, dz), m = 68; if (d > m) { dx *= m / d; dz *= m / d; }
      ctx.save(); ctx.translate((cx + dx) * scale, (cz + dz) * scale); ctx.rotate(Math.PI / 4 - P.yaw); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111413'; ctx.lineWidth = 1.5; ctx.fillRect(-5, -5, 10, 10); ctx.strokeRect(-5, -5, 10, 10); ctx.restore();
    }
    // nur Teamkameraden; Gegner sind auf der Karte nie sichtbar (im Battle Royale also niemand)
    for (const o of G.soldiers) {
      if (!o.alive || o === s || o.team !== s.team) continue;
      ctx.fillStyle = FARBE.eigen;
      ctx.beginPath(); ctx.arc(o.pos.x * scale, o.pos.z * scale, 3, 0, 7); ctx.fill();
    }
    ctx.restore();
    // Spielerpfeil
    ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 3;
    ctx.beginPath(); ctx.moveTo(R, R - 8); ctx.lineTo(R + 5, R + 6); ctx.lineTo(R, R + 3); ctx.lineTo(R - 5, R + 6); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
  }

}

/** Absehen der Zielfernrohre als SVG (Mil-Teilung maßstabsgetreu zum aktuellen Bildwinkel; der Sichtkreis hat 66 % der Bildhöhe = 200 Einheiten).
 *  chevron: beleuchteter Winkel mit Fallmarken (Kompaktoptik), mil: Mil-Dot mit dicken Außenbalken, mil2: feine Mil-Striche mit Halbmil-Teilung. */
function reticle(type, fovDeg) {
  const mil = 0.001 / (2 * Math.tan(fovDeg * Math.PI / 360)) * 200 / 0.66;   // SVG-Einheiten je Milliradiant
  const L = (x1, y1, x2, y2, w, c = '#050505') => `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${c}" stroke-width="${w}"/>`;
  let g = '';
  if (type === 'chevron') {
    const glow = "#ff6a00";
    // Lage der Haltepunkte maßstabsgetreu in Mil, Größe der Zeichen aber mindestens gut lesbar (der Sichtkreis zeigt mehr als ein echtes Glas)
    const cw = Math.max(1.1 * mil, 3.2), m = Math.max(mil, 1.6);
    g += L(-100, 0, -cw - 2.5, 0, 0.5) + L(cw + 2.5, 0, 100, 0, 0.5);
    const ch = `M ${-cw} ${cw * 1.1} L 0 0 L ${cw} ${cw * 1.1}`, sw = Math.max(0.9, mil * 0.2);
    g += `<path d="${ch}" fill="none" stroke="${glow}" stroke-opacity="0.35" stroke-width="${sw * 2.6}" stroke-linejoin="round"/><path d="${ch}" fill="none" stroke="#ff8a1c" stroke-width="${sw}" stroke-linejoin="miter"/>`;
    g += L(0, cw * 1.25, 0, 13 * m, 0.45);
    // Fallmarken (Haltepunkte für größere Entfernungen) mit kürzer werdenden Balken
    [[3.0, 1.4], [5.2, 1.1], [7.6, 0.85], [10.4, 0.65], [13, 0.5]].forEach(([y, w]) => { g += L(-w * m * 1.4, y * m, w * m * 1.4, y * m, 0.5); });
    g += L(0, -100, 0, -Math.max(6 * mil, 18), 1.8) + L(-100, 0, -Math.max(18 * mil, 34), 0, 1.8) + L(Math.max(18 * mil, 34), 0, 100, 0, 1.8);
  } else {
    const fine = type === 'mil2' ? 0.3 : 0.4, post = type === 'mil2' ? 2.2 : 3.2, inner = type === 'mil2' ? 10 : 5;   // klassischer Mil-Dot: 4 Punkte je Seite, dann Balken
    g += L(-inner * mil, 0, inner * mil, 0, fine) + L(0, -inner * mil, 0, inner * mil, fine);
    g += L(-100, 0, -inner * mil, 0, post) + L(inner * mil, 0, 100, 0, post) + L(0, inner * mil, 0, 100, post) + L(-100 * 0, -100, 0, -inner * mil, post);
    for (let i = 1; i < inner; i++) for (const sgn of [-1, 1]) {
      const v = i * mil * sgn;
      const dr = Math.min(Math.max(0.45, mil * 0.125), mil * 0.22).toFixed(2), a = Math.max(1.3, mil * 0.35), b = Math.max(0.7, mil * 0.18);
      if (type === 'mil') g += `<circle cx="${v.toFixed(2)}" cy="0" r="${dr}" fill="#050505"/><circle cx="0" cy="${v.toFixed(2)}" r="${dr}" fill="#050505"/>`;
      else { g += L(v, -a, v, a, 0.32) + L(-a, v, a, v, 0.32); const h = v - sgn * mil / 2; g += L(h, -b, h, b, 0.28) + L(-b, h, b, h, 0.28); }
    }
    if (type === 'mil2') g += `<circle cx="0" cy="0" r="${Math.max(0.8, mil * 0.2).toFixed(2)}" fill="#ff2a1a" fill-opacity="0.35"/><circle cx="0" cy="0" r="${Math.max(0.35, mil * 0.1).toFixed(2)}" fill="#ff3a22"/>`;
  }
  return `<div class="scope-ring"></div><svg class="scope-ret" viewBox="-100 -100 200 200">${g}</svg>`;
}
