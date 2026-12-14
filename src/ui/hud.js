import * as THREE from 'three';
import { G, TEAM_NAMES, TEAM_CSS } from '../core/context.js';
import { Input } from '../core/input.js';
import { fmt1 } from '../core/utils.js';
import { AMMO } from '../combat/ballistics.js';

const $ = (id) => document.getElementById(id);
const DIRS = { 0: 'N', 45: 'NO', 90: 'O', 135: 'SO', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

export class HUD {
  constructor() {
    this.el = {};
    for (const id of ['hud', 'hp-fill', 'hp-num', 'w-name', 'w-mag', 'w-res', 'w-mode', 'w-nades', 'stance', 'tk-blue', 'tk-red', 'points', 'timer',
      'capture', 'cap-label', 'cap-fill', 'killfeed', 'minimap', 'compass-strip', 'crosshair', 'hitmarker', 'scope', 'vignette', 'dmg-ind', 'notify',
      'center-msg', 'scoreboard', 'rangeinfo', 'flash', 'pickhint', 'brinfo', 'topbar', 'alive', 'safe']) this.el[id] = $(id);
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
    const ctx = c.getContext('2d'), img = ctx.createImageData(N, N);
    const W = G.world, T = G.terrain, size = T.size, half = size / 2;
    const col = new THREE.Color();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -half + (i + 0.5) / N * size, z = -half + (j + 0.5) / N * size;
      const h = T.heightAt(x, z), n = T.normalAt(x, z);
      col.set(T.colorFn(x, z, h, 1 - n.y));
      const shade = 0.75 + 0.35 * (n.x * -0.5 + n.z * -0.5 + n.y * 0.7);
      const k = (j * N + i) * 4;
      let r = col.r * shade, g = col.g * shade, b = col.b * shade;
      if (G.map.waterLevel !== undefined && h < G.map.waterLevel) { r = 0.2; g = 0.4; b = 0.55; }
      img.data[k] = r * 255; img.data[k + 1] = g * 255; img.data[k + 2] = b * 255; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const s = N / size;
    for (const cl of W.colliders) {
      if (!cl.solid || cl.maxY - cl.minY < 0.6) continue;
      ctx.fillStyle = cl.mat.sound === 'soft' ? 'rgba(80,70,50,.8)' : cl.mat === undefined ? '#444' : 'rgba(40,40,44,.85)';
      if (cl.type === 1) { if (cl.r > 0.5) { ctx.beginPath(); ctx.arc((cl.x + half) * s, (cl.z + half) * s, cl.r * s, 0, 7); ctx.fill(); } continue; }
      ctx.beginPath();
      for (let k = 0; k < cl.n; k++) { const px = (cl.poly[k * 2] + half) * s, pz = (cl.poly[k * 2 + 1] + half) * s; k ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz); }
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
    const nm = (s) => `<span class="${br ? (s.isPlayer ? 'me-n' : 'n') : TEAM_CSS[s.team]}">${s.name}</span>`;
    const w = info.weapon || '';
    e.innerHTML = killer && killer !== victim ? `${nm(killer)}<span class="w">[${w}${info.zone === 'head' ? ' ✛' : ''}]</span>${nm(victim)}` : `${nm(victim)}<span class="w">[${w || 'Unfall'}]</span>`;
    if ((killer && killer.isPlayer) || victim.isPlayer) e.classList.add('me');
    const kf = this.el.killfeed; kf.prepend(e);
    while (kf.children.length > 6) kf.lastChild.remove();
    setTimeout(() => e.remove(), 7000);
  }

  notify(text, kind) {
    const e = document.createElement('div'); e.className = 'nt'; e.textContent = text;
    if (kind === 'bad') e.style.color = '#ff7a6b'; else if (kind === 'good') e.style.color = '#7fc0ff';
    this.el.notify.appendChild(e); setTimeout(() => e.remove(), 2300);
    while (this.el.notify.children.length > 4) this.el.notify.firstChild.remove();
  }

  center(html, dur = 2.5) {
    const c = this.el['center-msg']; c.innerHTML = html; c.style.opacity = 1;
    clearTimeout(this._ct); if (dur > 0) this._ct = setTimeout(() => { c.style.opacity = 0; }, dur * 1000);
  }

  endMatch(winner) {
    const pt = G.player ? G.player.s.team : 0;
    if (G.match && G.match.mode === 'ffa') { const r = G.match.ranking(), pl = G.player.s, i = r.indexOf(pl) + 1; this.onEnd && this.onEnd(winner === pt ? 'SIEG – MEISTE ABSCHÜSSE' : `PLATZ ${i} VON ${r.length}`, winner === pt ? pt : -2); return; }
    if (G.match && G.match.mode === 'monster') { const H = G.horde; this.onEnd && this.onEnd(winner === pt ? 'ÜBERLEBT – ALLE WELLEN ÜBERSTANDEN' : H && H.fireOut ? `FEUER ERLOSCHEN – WELLE ${H.wave}` : `GEFRESSEN – WELLE ${H ? H.wave : '?'}`, winner === pt ? pt : -2); return; }
    if (G.match && G.match.mode === 'br') { const pl = G.player.s; this.onEnd && this.onEnd(winner === pt ? 'SIEG – LETZTER ÜBERLEBENDER' : `PLATZ ${pl.place || '?'} VON ${G.soldiers.length}`, winner === pt ? pt : -2); return; }
    const t = winner < 0 ? 'UNENTSCHIEDEN' : winner === pt ? 'SIEG' : 'NIEDERLAGE';
    this.onEnd && this.onEnd(t, winner);
  }

  update(dt) {
    const P = G.player; if (!P) return;
    const s = P.s, w = s.weapon, E = this.el, M = G.match;
    // Gesundheit
    const hp = Math.max(0, Math.ceil(s.health));
    E['hp-fill'].style.width = hp + '%';
    E['hp-fill'].style.background = hp > 50 ? '' : hp > 25 ? 'linear-gradient(90deg,#f0c040,#f7dc6f)' : 'linear-gradient(90deg,#e04030,#ff7a5a)';
    E['hp-num'].textContent = hp;
    if (w) {
      E['w-name'].textContent = w.def.name.toUpperCase() + (w.def.melee ? '' : ' · ' + AMMO[w.def.ammo].name);
      E['w-mag'].textContent = w.def.melee ? '—' : w.mag; E['w-res'].textContent = w.def.melee ? '' : w.reserve;
      E['w-mag'].style.color = w.mag === 0 ? '#ff6b5b' : w.mag <= w.def.mag * 0.25 ? '#ffc83d' : '';
      E['w-mode'].textContent = w.reloading ? 'NACHLADEN…' : w.def.melee ? 'STICH' : w.def.modes[w.mode];
      E['w-nades'].textContent = `Granaten ${s.grenades.frag} · Rauch ${s.grenades.smoke}`;
    }
    E.stance.textContent = { stand: 'STEHEND', crouch: 'GEDUCKT', prone: 'LIEGEND' }[s.stance] + (P.adsToggle ? ' · ZIELEN (T)' : '') + (P.breathHold ? ' · ATEM ANGEHALTEN' : '') + (s.legWound > G.time ? ' · BEIN VERLETZT' : '') + (s.armWound > G.time ? ' · ARM VERLETZT' : '') + (G.time - (s.resupplyT ?? -9) < 0.6 && s.weapons.some((w) => w && w.reserve < w.def.reserve) ? ' · NACHSCHUB' : '');
    // Hinweis: Waffe aufheben
    const ph = s.alive && P.pickHint ? P.pickHint.p : null, crh = s.alive && P.crateHint;
    E.pickhint.classList.toggle('hidden', !ph && !crh);
    if (crh || ph) { const t = crh ? `<b>${Input.label('use')}</b> Kiste öffnen` : `<b>${Input.label('use')}</b> ${ph.w.def.name} aufheben <small>${ph.w.mag} / ${ph.w.reserve}</small>`; if (t !== this._ph) { E.pickhint.innerHTML = t; this._ph = t; } }
    // Battle Royale: Zahl der übrigen Spieler oben rechts (keine Positionen), darunter Zone, Weste, Verband
    const br = M.mode === 'br', ffa = M.mode === 'ffa', mon = M.mode === 'monster', solo = br || ffa || mon;
    E.brinfo.classList.toggle('hidden', !solo); E.alive.classList.toggle('hidden', !solo); E.topbar.classList.toggle('hidden', solo); E.hud.classList.toggle('br', solo);
    if (ffa) {   // Alle gegen alle: eigene Abschüsse / Limit, darunter Platz, Führender und Restzeit
      const r = M.ranking(), lead = r[0], place = r.indexOf(s) + 1;
      const a = `<b>${s.kills}</b><span>/ ${M.killLimit}</span>`; if (a !== this._alive) { E.alive.innerHTML = a; this._alive = a; }
      const left = Math.max(0, (M.opts.timeLimit || 0) - M.time), mm = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
      const txt = `Platz <b>${place}</b> von ${r.length}<br>${lead === s ? 'Du führst' : `Führung: ${lead.name} (${lead.kills})`}` + (M.opts.timeLimit ? `<br><small>noch ${mm}</small>` : '');
      if (txt !== this._br) { E.brinfo.innerHTML = txt; this._br = txt; }
    }
    if (mon && G.horde) {   // Monster-Modus: Welle, verbleibende Gegner, Leben, Hinweis zur Lampe
      const H = G.horde, a = H.wave ? `<b>${H.wave}</b><span>${isFinite(H.waves) ? '/ ' + H.waves : 'WELLE'}</span>` : '<b>–</b><span>WELLE</span>';
      if (a !== this._alive) { E.alive.innerHTML = a; this._alive = a; }
      const left = H.left, F = G.flashlight;
      const txt = (H.state === 'wave' ? `Noch <b>${left}</b> ${left === 1 ? 'Gegner' : 'Gegner'}${H.mAlive ? ' · <span class="bad">Monster in der Nähe</span>' : ''}` : `Nächste Welle in <b>${Math.max(0, Math.ceil(H.t))}</b> s`) +
        `<br>Feuer <b class="${H.camp.hp < 35 ? 'bad' : ''}">${Math.ceil(H.camp.hp)} %</b>` + `<br>Erledigt: ${H.zKills} Zombies · ${H.mKills} Monster<br>Leben ${isFinite(H.lives) ? H.lives : '∞'}` + (F && !F.on ? `<br><small>Lampe aus – [${Input.label('light')}]</small>` : '');
      if (txt !== this._br) { E.brinfo.innerHTML = txt; this._br = txt; }
    }
    const safe = M.safeUntil > G.time ? Math.ceil(M.safeUntil - G.time) : 0;
    E.safe.classList.toggle('hidden', !safe);
    if (safe && safe !== this._safe) { E.safe.innerHTML = `<b>SCHUTZPHASE ${safe}</b><span>Niemand kann verletzt werden – such dir Deckung und eine Waffe</span>`; this._safe = safe; }
    if (br && G.zone) {
      const Z = G.zone, alive = G.soldiers.filter((o) => o.alive).length, out = s.alive && !Z.inside(s.pos.x, s.pos.z);
      if (alive !== this._alive) { E.alive.innerHTML = `<b>${alive}</b><span>ÜBRIG</span>`; this._alive = alive; }
      const tt = Math.max(0, Math.ceil(Z.t)), mm = `${Math.floor(tt / 60)}:${String(tt % 60).padStart(2, '0')}`;
      const txt = `${s.kills} Abschüsse<br>${Z.phase >= 6 ? 'Letzte Zone' : Z.state === 'wait' ? 'Zone schrumpft in ' + mm : 'Zone schrumpft … ' + mm}` +
        `<br>Weste ${Math.round(s.armor)} · Verband ${s.medkits} <small>[V]</small>` + (out ? `<br><span class="bad">AUSSERHALB DER ZONE −${Z.dps}/s</span>` : '');
      if (txt !== this._br) { E.brinfo.innerHTML = txt; this._br = txt; }
    }
    // Tickets & Punkte
    const tkTxt = (t) => (M.mode === 'range' || M.mode === 'br' ? '–' : isFinite(M.tickets[t]) ? M.tickets[t] : '∞');
    E['tk-blue'].textContent = tkTxt(0);
    E['tk-red'].textContent = tkTxt(1);
    if (M.mode === 'conquest') {
      let html = '';
      for (const p of G.map.points) html += `<div class="pt ${p.owner === 0 ? 'b' : p.owner === 1 ? 'r' : ''} ${p.contest ? 'contest' : ''}">${p.name}</div>`;
      if (html !== this._ptHtml) { E.points.innerHTML = html; this._ptHtml = html; }
      // Eroberungsbalken
      let cur = null;
      for (const p of G.map.points) if (s.alive && Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < p.r) cur = p;
      E.capture.classList.toggle('hidden', !cur);
      if (cur) {
        const mine = s.team === 0 ? -cur.progress : cur.progress;
        E['cap-label'].textContent = `${cur.name} · ${cur.label}${cur.contest ? ' – UMKÄMPFT' : ''}`;
        E['cap-fill'].style.width = Math.abs(cur.progress) * 100 + '%';
        E['cap-fill'].style.background = cur.progress < 0 ? '#3b8cff' : cur.progress > 0 ? '#ff4a3d' : '#fff';
        void mine;
      }
      E.timer.textContent = '';
    } else if (M.mode === 'tdm') {
      E.points.innerHTML = ''; this._ptHtml = '';
      const left = Math.max(0, (M.opts.timeLimit || 0) - M.time);
      E.timer.textContent = M.opts.timeLimit ? `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} · noch ${M.tickets[0]} / ${M.tickets[1]} Abschüsse` : '';
    }
    // Fadenkreuz (Streuung -> Pixel)
    const cam = G.camera;
    const spread = s.alive && w ? s.spreadMrad(w) * 0.001 : 0;
    const px = Math.max(3, spread / Math.tan(cam.fov * Math.PI / 360) * innerHeight / 2);
    const ch = E.crosshair.children;
    ch[0].style.top = (-px - 5) + 'px'; ch[1].style.top = px + 'px'; ch[2].style.left = (-px - 5) + 'px'; ch[3].style.left = px + 'px';
    E.crosshair.style.opacity = s.alive && s.adsT < 0.6 && !s.sprinting ? 1 : 0;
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
    if (G.match.mode === 'ffa') { // alle gegen alle: eine Rangliste
      html += `<div class="sb-team neutral"><h3><span>Alle gegen alle</span><span>Ziel: ${G.match.killLimit} Abschüsse</span></h3><div class="sb-row head"><span>NAME</span><span>K</span><span>T</span><span>PUNKTE</span></div>`;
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
      html += `<div class="sb-team neutral"><h3><span>Battle Royale</span><span>${G.soldiers.filter((o) => o.alive).length} am Leben</span></h3><div class="sb-row head"><span>NAME</span><span>K</span><span>PLATZ</span><span></span></div>`;
      for (const s of list) html += `<div class="sb-row ${s.isPlayer ? 'me' : ''} ${s.alive ? '' : 'dead'}"><span>${s.name}</span><span>${s.kills}</span><span>${s.alive ? '–' : '#' + (s.place || '?')}</span><span></span></div>`;
      this.el.scoreboard.innerHTML = html + '</div>';
      return;
    }
    for (let t = 0; t < 2; t++) {
      const list = G.soldiers.filter((s) => s.team === t).sort((a, b) => b.score - a.score);
      html += `<div class="sb-team ${t ? 'red' : 'blue'}"><h3><span>Team ${TEAM_NAMES[t]}</span><span>${G.match.mode === 'range' ? '' : isFinite(G.match.tickets[t]) ? G.match.tickets[t] : '∞'}</span></h3>
        <div class="sb-row head"><span>NAME</span><span>K</span><span>T</span><span>PUNKTE</span></div>`;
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
    ctx.fillStyle = 'rgba(15,20,25,.65)'; ctx.fillRect(0, 0, 220, 220);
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
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(120,180,255,.95)'; ctx.beginPath(); ctx.arc(Z.cx * scale, Z.cz * scale, Z.r * scale, 0, 7); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(Z.to.cx * scale, Z.to.cz * scale, Z.to.r * scale, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    }
    if (G.match.mode === 'conquest') for (const p of G.map.points) {
      ctx.fillStyle = p.owner === 0 ? '#3b8cff' : p.owner === 1 ? '#ff4a3d' : '#ddd';
      ctx.beginPath(); ctx.arc(p.x * scale, p.z * scale, 9, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(p.x * scale, p.z * scale); ctx.rotate(-P.yaw);
      ctx.fillStyle = '#111'; ctx.font = 'bold 12px Rajdhani'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.name, 0, 1); ctx.restore();
    }
    if (G.horde && G.horde.camp) {   // Lagerfeuer
      const C = G.horde.camp.pos, f = G.horde.camp.out ? 0.25 : 0.7 + 0.3 * Math.sin(G.time * 6);
      ctx.fillStyle = `rgba(255,140,40,${0.35 * f})`; ctx.beginPath(); ctx.arc(C.x * scale, C.z * scale, 10, 0, 7); ctx.fill();
      ctx.fillStyle = G.horde.camp.out ? '#777' : '#ffb347'; ctx.beginPath(); ctx.arc(C.x * scale, C.z * scale, 4.5, 0, 7); ctx.fill();
    }
    // nur Teamkameraden; Gegner sind auf der Karte nie sichtbar (im Battle Royale also niemand)
    for (const o of G.soldiers) {
      if (!o.alive || o === s || o.team !== s.team) continue;
      ctx.fillStyle = '#58a6ff';
      ctx.beginPath(); ctx.arc(o.pos.x * scale, o.pos.z * scale, 3, 0, 7); ctx.fill();
    }
    ctx.restore();
    // Spielerpfeil
    ctx.fillStyle = '#ffc83d';
    ctx.beginPath(); ctx.moveTo(R, R - 8); ctx.lineTo(R + 5, R + 6); ctx.lineTo(R, R + 3); ctx.lineTo(R - 5, R + 6); ctx.closePath(); ctx.fill();
  }

  /** Schießstand: Messdaten des letzten Schusses */
  rangeData(b) {
    if (!b.hitPos) return;
    const E = this.el.rangeinfo; E.classList.remove('hidden');
    const dx = b.hitPos.x - b.start.x, dz = b.hitPos.z - b.start.z, dist = Math.hypot(dx, dz);
    const e0 = 0.5 * b.ammo.mass * b.v0 * b.v0, e1 = 0.5 * b.ammo.mass * b.hitVel * b.hitVel;
    // Abfall relativ zur Visierlinie (Startrichtung)
    const t0 = b.track[1] ? b.track[1].clone().sub(b.track[0]).normalize() : new THREE.Vector3(0, 0, -1);
    const along = b.hitPos.clone().sub(b.start);
    const proj = b.start.clone().addScaledVector(t0, along.dot(t0));
    const drop = proj.y - b.hitPos.y;
    E.innerHTML = `<h3>LETZTER SCHUSS</h3>
      <div><span class="k">Munition:</span> ${b.ammo.name}</div>
      <div><span class="k">Entfernung:</span> ${fmt1(dist)} m</div>
      <div><span class="k">V₀ / Vₑ:</span> ${Math.round(b.v0)} / ${Math.round(b.hitVel)} m/s</div>
      <div><span class="k">Energie:</span> ${Math.round(e0)} → ${Math.round(e1)} J</div>
      <div><span class="k">Flugzeit:</span> ${(b.age * 1000).toFixed(0)} ms</div>
      <div><span class="k">Geschossabfall:</span> ${fmt1(drop * 100)} cm</div>
      <div><span class="k">Wind:</span> ${fmt1(Math.hypot(G.wind.x, G.wind.z))} m/s</div>
      <div><span class="k">Durchschläge:</span> ${b.pens} · Abpraller: ${b.ricos}</div>`;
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
