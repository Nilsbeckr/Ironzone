import * as THREE from 'three';
import { G } from '../core/context.js';
import { Input } from '../core/input.js';
import { clamp, lerp, rand, angleDiff } from '../core/utils.js';
import { Schirme } from '../world/fallschirm.js';
import { baueHubschrauber, BODEN } from '../world/hubschrauber.js';

// Einstieg in Battle Royale: Tür des Hubschraubers, Sprung, kurzer freier Fall, Gleitschirm bis zum gewählten Startpunkt. Die Bahn wird vorab
// Bild für Bild ausgerechnet und so gelegt, dass sie frei ist (Häuser, Hänge, Bäume). Die anderen Spieler landen in derselben Zeit an ihren Plätzen.
const T_TUER = 2.3, T_FALL = 2.1, T_SCHIRM = 6.6, T_AUF = 0.75, SCHULTER = 1.42, H = 1 / 60;
const FARBEN = [0x5b6442, 0x8a7f62, 0x6e2f28, 0x2f3d52, 0x77796f, 0x9a6a34, 0x46503a, 0xa39a80, 0x3a3f44, 0x5d3a46];
const V3 = THREE.Vector3, v3 = (...a) => new V3(...a), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _a = v3(), _b = v3(), _c = v3(), EINS = v3(1, 1, 1);
const glatt = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Bahn von hinten gerechnet: Punkte [vorwärts, Höhe] relativ zum Landepunkt, alle 1/60 s ab dem Sprung */
function profil(fall, schirm) {
  const P = [[0, 0]], n = Math.round((fall + schirm) / H); let vy = 0, vx = 27, x = 0, y = 0;
  for (let i = 1; i <= n; i++) {
    const t = i * H, s = t - fall; if (s < 0) { vy += 13.5 * H * (1 - vy / 34); vx -= vx * 0.28 * H; }
    else { const ende = schirm - s, ziel = ende < 1.25 ? lerp(1.4, 9.6, glatt(0.1, 1.25, ende)) : 9.6; vy += (ziel - vy) * (1 - Math.exp(-(s < 1.2 ? 4.2 : 9) * H)); const zx = ende < 1.1 ? lerp(2.2, 9.5, glatt(0, 1.1, ende)) : 9.5; vx += (zx - vx) * (1 - Math.exp(-3.4 * H)); }
    x += vx * H; y -= vy * H; P.push([x, y]);
  }
  for (const p of P) { p[0] -= x; p[1] -= y; } return P;
}
const PROFIL = profil(T_FALL, T_SCHIRM);

export class Absprung {
  constructor(scene) { this.scene = scene; this.an = false; this.schirme = new Schirme(scene, 48); this.liegen = []; this.el = document.getElementById('absprung'); this.helis = null; }
  _helis() { if (!this.helis) { const L = [0x3b4230, 0x34382f, 0x42422f]; this.helis = L.map((c, i) => baueHubschrauber(i > 0, c)); for (const h of this.helis) { h.root.visible = false; this.scene.add(h.root); } } return this.helis; }
  /** Hände schließen sich um die Steuergriffe, die Waffe ist verstaut */
  _griffe(s) { if (s.gun) s.gun.visible = false; if (!s.kit.handL) return; let neu = false; for (const A of s.arms) neu = s._setHand(A, A.s < 0 ? 'senkrecht' : 'faust') || neu; if (neu && s.bb) s.bb.build(); }
  /** Bäume in der Nähe eines Punktes (für freie Landeplätze) */
  _baeume() { if (this.B) return this.B; const B = this.B = []; for (const b of (G.flora && G.flora.batches) || []) for (const t of b.list || []) if (t.kind !== 'bush' && t.x != null) B.push([t.x, t.z, t.y ?? 0]); return B; }
  _himmel(x, z) { const y = G.world.groundHeight(x, z, G.world.heightAt(x, z) + 1), t = G.world.raycast(x, y + 0.3, z, 0, 1, 0, 60, 'solid', null, false); return !t; }
  /** Abstand zur nächsten Wand oder zum nächsten Baum rund um einen Punkt (höchstens 9 m); 0 = überdacht */
  _frei(x, z) {
    if (!this._himmel(x, z)) return 0; const y = G.world.groundHeight(x, z, G.world.heightAt(x, z) + 1); let m = 9;
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, t = G.world.raycast(x, y + 1.6, z, Math.cos(a), 0, Math.sin(a), m, 'solid', null, false); if (t) m = Math.min(m, t.t); }
    for (const b of this._baeume()) { const d = Math.hypot(b[0] - x, b[1] - z) - 1.5; if (d < m) m = Math.max(0.1, d); } return m;
  }
  /** Landeplatz nahe (x, z): möglichst dort, wo der Schirm Platz hat, sonst der freieste gefundene */
  platz(x, z, r = 26) {
    let q = { x, z }, w = this._frei(x, z), best = q; if (w > 6) return q;
    for (let i = 1; i < 46; i++) { q = G.nav.randomNear(x, z, 3 + r * i / 46); if (!G.nav.erreichbar(q.x, q.z)) continue; const v = this._frei(q.x, q.z) - i * 0.03; if (v > w) { w = v; best = q; if (v > 6) break; } } return best;
  }
  /** Anflugrichtung mit freier Bahn: prüft Strecken zwischen Bahnpunkten auf drei Spuren */
  richtung(L, bevorzugt = null) {
    const W = G.world, n0 = Math.round(T_FALL / H); let best = null, bw = -1;
    for (let k = 0; k < 20; k++) {
      const a = (bevorzugt ?? 0) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) / 20 * Math.PI * 2, sx = -Math.sin(a), sz = -Math.cos(a); let w = 0, frei = true;
      for (let i = PROFIL.length - 1; i > n0 && frei; i -= 26) {
        const p = PROFIL[i], q = PROFIL[Math.max(n0, i - 26)];
        for (const s of [0, -2.6, 2.6]) { const hoch = s ? 6.5 : 0.7, ax = L.x + sx * p[0] - sz * s, az = L.z + sz * p[0] + sx * s, bx = L.x + sx * q[0] - sz * s, bz = L.z + sz * q[0] + sx * s, ay = L.y + p[1] + hoch, by = L.y + q[1] + hoch, dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); if (W.raycast(ax, ay, az, dx / l, dy / l, dz / l, l, 'solid', null, true)) { frei = false; break; } }
        if (frei) { for (const b of this._baeume()) { const x = L.x + sx * p[0], z = L.z + sz * p[0]; if ((b[0] - x) ** 2 + (b[1] - z) ** 2 < 20 && L.y + p[1] < b[2] + 13) { w -= 0.5; break; } } w++; }
      }
      if (frei) w += 50; const o = PROFIL[0]; if (W.heightAt(L.x + sx * o[0], L.z + sz * o[0]) > L.y + o[1] - 30) w -= 60; w -= k * 0.05;
      if (w > bw) { bw = w; best = a; }
    }
    return best ?? 0;
  }

  /** Spieler springt ab. P = Player (steht bereits am Landeplatz) */
  start(P) {
    const s = P.s, L = s.pos.clone(), q = this.platz(L.x, L.z); L.x = q.x; L.z = q.z; L.y = G.world.groundHeight(L.x, L.z, L.y + 1); this.L = L; this.a = this.richtung(L, rand(0, 6.28)); this.P = P; this.t = 0; this.an = true; this.gelandet = false; this.um = { x: 0, y: 0 };
    this.fx = -Math.sin(this.a); this.fz = -Math.cos(this.a); const p0 = PROFIL[0]; this.ab = v3(L.x + this.fx * p0[0], L.y + p0[1], L.z + this.fz * p0[0]);
    // Der Hubschrauber fliegt quer: der Springer verlässt ihn durch die rechte Tür in seine Flugrichtung, leicht mit dem Schwung nach vorn
    this.ha = this.a + Math.PI / 2 - 0.35; const hx = -Math.sin(this.ha), hz = -Math.cos(this.ha); this.hv = v3(hx, 0, hz).multiplyScalar(24);
    const HL = this._helis(); HL.forEach((h, i) => { h.root.visible = true; h.off = i ? v3(i === 1 ? -95 : 130, i === 1 ? 14 : -9, i === 1 ? 70 : 150) : v3(); });
    s.flug = { w: 1, fall: 1, auf: 0, roll: 0, nick: 0, bein: 0, land: 0 }; this._griffe(s); P.vmRoot.visible = false; s.fall = this;
    this.sch = this.schirme.neu(0x59633f); this.boden = this._boden(L); this.kam = v3(); this.kq = new THREE.Quaternion(); this.klang = null; this.gesch = v3();
    G.match.safeUntil = G.time + T_TUER + T_FALL + T_SCHIRM + 10; G.match.graceUntil = G.match.safeUntil + 2; G.hud.show(false); if (this.el) { this.el.classList.remove('hidden', 'weg'); this.el.querySelector('.ort').textContent = this._ort(L); }
    this.update(0, P);
  }
  _ort(L) { let n = '', d = 1e9; for (const p of G.map.points || []) { const q = Math.hypot(p.x - L.x, p.z - L.z); if (q < d && q < (p.r || 30) + 90) { d = q; n = p.name; } } return n || G.map.name || ''; }
  _boden(L) { const y = (x, z) => G.world.heightAt(x, z), e = 1.5, c = Math.cos(this.a), n = Math.sin(this.a), gx = (y(L.x + e, L.z) - y(L.x - e, L.z)) / (2 * e), gz = (y(L.x, L.z + e) - y(L.x, L.z - e)) / (2 * e); return [clamp(gx * c - gz * n, -0.6, 0.6), clamp(gx * n + gz * c, -0.6, 0.6), -SCHULTER]; }

  /** Punkt der Bahn zur Zeit t nach dem Absprung */
  _punkt(t, out) {
    const { L, fx, fz } = this;
    const i = clamp(t / H, 0, PROFIL.length - 1), k = Math.floor(i), p = PROFIL[k], q = PROFIL[Math.min(PROFIL.length - 1, k + 1)], u = i - k, w = lerp(p[0], q[0], u), T = T_FALL + T_SCHIRM, r = clamp((T - t) / T, 0, 1);
    const seit = Math.sin(r * 5.2) * 5.5 * r * glatt(0, 0.25, r) * glatt(0, 0.8, t);   // sanfte S-Kurve
    return out.set(L.x + fx * w - fz * seit, L.y + lerp(p[1], q[1], u), L.z + fz * w + fx * seit);
  }

  update(dt, P) {
    const s = P.s, cam = P.camera, W = T_TUER; this.t += dt; const t = this.t, j = t - W;
    for (const h of this.helis) { if (!h.root.visible) continue; h.update(dt); const o = h.off, hx = -Math.sin(this.ha), hz = -Math.cos(this.ha), y = Math.sin(t * 1.3 + o.x) * 0.25; h.root.position.set(this.ab.x + this.hv.x * j - hz * o.x + hx * o.z, this.ab.y - BODEN + y + o.y + Math.max(0, j) * 1.2, this.ab.z + this.hv.z * j + hx * o.x + hz * o.z); h.root.rotation.set(-0.05 + Math.sin(t * 0.9 + o.x) * 0.012, this.ha, Math.sin(t * 1.1 + o.z) * 0.02 + (j > 0.6 ? -0.10 * glatt(0.6, 2.2, j) : 0), 'YXZ'); h.root.updateMatrixWorld(true); }
    if (this.gelandet) return;
    const heli = this.helis[0].root, F = s.flug;
    if (dt > 0 && j < T_FALL + T_SCHIRM - 0.4 && t > 0.35 && (Input.actHit('jump') || Input.hit('Enter') || Input.actHit('use'))) { this.ueberspringen(); return; }
    this.um.x -= Input.mouse.dx * 0.0022 * G.settings.sens; this.um.y = clamp(this.um.y - Input.mouse.dy * 0.0022 * G.settings.sens * (G.settings.invert ? -1 : 1), -0.9, 0.7);
    this._ton(t, j, cam);
    if (j < 0) {   // in der Tür: gebückt nach vorn, Blick auf die Karte, dann Absprung
      const k = glatt(0.35, W - 0.25, t), ruck = Math.sin(t * 34) * 0.004 + Math.sin(t * 21) * 0.004; heli.localToWorld(_a.set(lerp(-0.25, 0.86, k), BODEN + lerp(1.36, 1.2, k) + ruck, lerp(0.42, 0.18, k)));
      cam.position.copy(_a); const zy = Math.atan2(-(this.L.x - _a.x), -(this.L.z - _a.z)), dy = angleDiff(this.ha - Math.PI / 2, zy), y = this.ha - Math.PI / 2 + clamp(dy, -0.5, 0.5) * k + this.um.x * 0.6; _e.set(lerp(-0.12, -0.52, k) + this.um.y * 0.5 + ruck, y, Math.sin(t * 1.1) * 0.02 - 0.03 * k); cam.quaternion.setFromEuler(_e);
      s.pos.copy(_a).y -= 1.2; s.root.visible = false; F.fall = 1; F.auf = 0;
    } else {
      const T = T_FALL + T_SCHIRM, c = j - T_FALL; this._punkt(j, _a); this._punkt(j + 0.05, _b).sub(_a).multiplyScalar(20); if (j >= T - 0.06) _b.copy(this.gesch); this.gesch.copy(_b); s.pos.copy(_a);
      const yaw = Math.atan2(-_b.x, -_b.z), roll = clamp(angleDiff(this._y0 ?? yaw, yaw) / Math.max(dt, 1e-3) * 0.55, -0.45, 0.45); this._y0 = yaw; s.yaw = yaw; s.vel.set(_b.x, _b.y, _b.z); s.onGround = false;
      F.fall = 1 - glatt(0, 0.7, c); F.auf = clamp(c / T_AUF + 0.02, 0, 1); F.roll += (roll - F.roll) * Math.min(1, dt * 3); const stoss = c > 0 ? Math.exp(-c * 1.7) * Math.sin(c * 5.2) : 0; F.nick = stoss * 0.55 - F.fall * 0.12; F.bein = stoss + Math.sin(t * 2.1) * 0.05 * (1 - F.fall); F.land = glatt(T - 1.0, T - 0.1, j);
      if (c > 0 && c - dt <= 0) { P.addShake(1.1); G.audio.schirmAuf && G.audio.schirmAuf(); }
      this._schirm(s, this.sch, F, glatt(T - 1.15, T - 0.15, j), 0);
      this._kamera(dt, j, T, cam, s, yaw); s.root.visible = cam.position.distanceTo(_c.copy(s.pos).setY(s.pos.y + 1.55)) > 0.95;
      if (this.el) { this.el.querySelector('.hoehe').textContent = `${Math.max(0, Math.round(s.pos.y - this.L.y))} m`; if (j > T - 0.7) this.el.classList.add('weg'); }
      if (j >= T) this.landen(true);
    }
    P.eyeSmooth = s.eyeHeight(); P.camPos.copy(cam.position); cam.fov = lerp(cam.fov, G.settings.fov, dt ? Math.min(1, dt * 6) : 1); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  /** erst durch die eigenen Augen hinaus, dann von schräg hinten oben, zur Landung wieder in den Kopf */
  _kamera(dt, j, T, cam, s, yaw) {
    const aus = glatt(0.35, 1.25, j), ein = glatt(T - 1.5, T - 0.55, j), k = aus * (1 - ein), c = j - T_FALL, weit = lerp(4.4, 9.2, glatt(-0.1, 1.6, c)), hoch = lerp(1.6, 2.0, glatt(0, 1.5, c)), um = this.um, y = yaw + um.x * k + (1 - k) * clamp(um.x, -1.2, 1.2) * 0.6, p = lerp(-0.62, -0.30, glatt(0, 2.2, c)) + um.y * 0.9;
    const aug = _a.copy(s.pos); aug.y += 1.62; const ap = lerp(lerp(-0.95, -0.7, glatt(0, 0.6, j)), -0.16, glatt(T - 1.1, T - 0.1, j)) + um.y * 0.5 * (1 - ein);
    _e.set(lerp(ap, p, k), y, s.flug.roll * -0.35 * (0.4 + 0.6 * k)); _q.setFromEuler(_e); _b.set(0, 0, 1).applyQuaternion(_q).multiplyScalar(weit * k); _b.y += hoch * k * 0.55; aug.add(_b);
    const bo = G.world.heightAt(aug.x, aug.z) + 0.6; if (aug.y < bo) aug.y = bo;
    const sh = (G.player.shake = Math.max(0, G.player.shake - dt * 2.2)) ** 2 * 0.03, w = (j < T_FALL ? 0.012 : 0.004) * (1 - ein); _e.x += Math.sin(j * 41) * (sh + w * 0.4); _e.z += Math.sin(j * 33 + 1) * (sh + w * 0.3); aug.y += Math.sin(j * 29) * w;
    cam.quaternion.setFromEuler(_e); cam.position.copy(aug);
  }
  /** Schirm über die Schultern setzen */
  _schirm(s, i, F, bremse, lieg, boden = this.boden) { _e.set(F.nick * 0.35, s.yaw, F.roll * 0.8); _q.setFromEuler(_e); _c.copy(s.pos); _c.y += SCHULTER; _m.compose(_c, _q, EINS); this.schirme.setze(i, _m, F.auf, lieg, bremse, 0, boden); }

  /** Aufsetzen: Knie federn, Staub, Schirm fällt hinter dem Springer zusammen; ab hier steuert der Spieler */
  landen(weich) {
    const P = this.P, s = P.s, yaw = s.yaw; this.gelandet = true; this.an = false; s.fall = null; s.pos.copy(this.L); s.pos.y = G.world.groundHeight(this.L.x, this.L.z, this.L.y + 0.6); s.vel.set(0, 0, 0); s.onGround = true; s._air = false; s.flug = null; s.root.rotation.set(0, s.yaw, 0);
    P.yaw = weich ? yaw + clamp(this.um.x, -1.2, 1.2) * 0.6 : this.a; P.pitch = -0.16; s.yaw = P.yaw; P.wasGround = true; P.eyeSmooth = s.eyeHeight() - (weich ? 0.42 : 0); if (weich) { P.punch.vp -= 0.9; P.addShake(0.5); } s.root.visible = false; s.attachGun();
    P.vmRoot.visible = true; P.buildViewModel(); P.vm.holster = 0; s.drawT = 0.6; G.hud.show(true); if (this.el) this.el.classList.add('weg'); setTimeout(() => this.el && !this.an && this.el.classList.add('hidden'), 700);
    G.match.safeUntil = G.time + 10; G.match.graceUntil = G.match.safeUntil + 2; G.match.safeOver = false; this.klang = null; if (G.audio.schleife) { G.audio.schleife('rotor', 0); G.audio.schleife('fahrtwind', 0); }
    if (weich) { this._staub(s.pos, 1); G.audio.step(s, 2.2); this.liegen.push({ i: this.sch, t: 0, M: this._ruhe(s, yaw), b: this.boden, ende: 40 }); } else this.schirme.weg(this.sch);
    this.heliT = 0;
  }
  _ruhe(s, yaw) { _e.set(0, yaw, 0); return new THREE.Matrix4().compose(_c.copy(s.pos).setY(s.pos.y + SCHULTER), _q.setFromEuler(_e), EINS); }
  _staub(p, k) { const E = G.effects; if (!E || !E.puff || p.distanceTo(G.camera.position) > 90) return; for (let i = 0; i < 9 * k; i++) { const a = rand(0, 6.28), r = rand(0.15, 0.5); E.puff(p.x + Math.cos(a) * r, p.y + 0.06, p.z + Math.sin(a) * r, 0x8a8069, 0.16, 1, 0.3, 1.1, 0.12); } }
  ueberspringen() { this.landen(false); this.helis[0].root.visible = this.helis[0].root.visible && this.t > T_TUER; }

  // ---------------------------------------------------------------- die anderen
  /** Bot schwebt an seinen Platz (er kämpft und denkt erst nach dem Aufsetzen) */
  bot(s) {
    const q = this.platz(s.pos.x, s.pos.z, 14); if (!this._himmel(q.x, q.z)) return; s.spawn(q.x, q.z, s.yaw); const L = s.pos.clone(), dauer = rand(3.5, T_TUER + T_FALL + T_SCHIRM + 5);
    this._griffe(s); s.fall = { L, a: s.yaw, t: -dauer, seed: rand(0, 6), kr: rand(-1, 1), i: this.schirme.neu(FARBEN[(s.id * 7) % FARBEN.length]) }; s.flug = { w: 1, fall: 0, auf: 1, roll: 0, nick: 0, bein: 0, land: 0 }; s.root.visible = true; this.schwebe(s, 0);
  }
  schwebe(s, dt) {
    const f = s.fall, F = s.flug; f.t += dt; const r = Math.max(0, -f.t), v = 7.2, h = r < 1 ? 1.3 * r + 2.6 * r * r : 3.9 + (r - 1) * v, d = r < 1 ? 2.4 * r + 2.6 * r * r : 5 + (r - 1) * 8, dreh = f.kr * 0.055 * r, a = f.a + dreh * 1.0;
    let x = f.L.x + Math.sin(f.a + dreh * 0.5) * d, z = f.L.z + Math.cos(f.a + dreh * 0.5) * d; s.pos.set(x, f.L.y + h, z); const g = G.world.heightAt(x, z); if (r > 0.3 && s.pos.y < g + 0.4) s.pos.y = g + 0.4;
    s.yaw = a; s.vel.set(-Math.sin(a) * 6, -v, -Math.cos(a) * 6); s.onGround = false; F.roll = -f.kr * 0.12 * glatt(0, 1, r) + Math.sin(G.time * 0.9 + f.seed) * 0.03; F.bein = Math.sin(G.time * 1.7 + f.seed) * 0.08; F.land = glatt(1.1, 0.15, r); F.nick = 0;
    const b = [0, 0, -SCHULTER]; if (r > 0) { this._schirm(s, f.i, F, glatt(1.2, 0.2, r), 0, b); return; }
    s.pos.copy(f.L); s.vel.set(0, 0, 0); s.onGround = true; s.flug = null; s.fall = null; s.root.rotation.set(0, s.yaw, 0); s.attachGun(); s.drawT = 0.8; if (s.brain) s.brain.reset(); this._staub(s.pos, 0.6);
    this.liegen.push({ i: f.i, t: 0, M: this._ruhe(s, s.yaw), b, ende: rand(14, 24) });
  }
  /** nach der Landung: Schirme sinken zusammen und verschwinden später außer Sicht; Hubschrauber fliegen weiter */
  nach(dt) {
    this.schirme.update();
    for (let k = this.liegen.length - 1; k >= 0; k--) { const l = this.liegen[k]; l.t += dt; if (l.t < 1.9 + dt) this.schirme.setze(l.i, l.M, 1, clamp(l.t / 1.8, 0, 1), Math.max(0, 1 - l.t * 1.5), 0, l.b); else if (l.t > l.ende) { _a.setFromMatrixPosition(l.M).sub(G.camera.position); if (_a.length() > 45 || _a.dot(G.camera.getWorldDirection(_b)) < 0) { this.schirme.weg(l.i); this.liegen.splice(k, 1); } } }
    if (!this.an && this.helis && this.helis.some((h) => h.root.visible)) { this.heliT += dt; for (const h of this.helis) if (h.root.visible) { h.update(dt); h.root.position.addScaledVector(this.hv, dt * (1 + Math.min(0.6, this.heliT * 0.1))); h.root.position.y += dt * 1.4; h.root.updateMatrixWorld(true); if (h.root.position.distanceTo(G.camera.position) > 900 || this.heliT > 45) h.root.visible = false; } }
  }
  _ton(t, j, cam) { const A = G.audio; if (!A.schleife || !A.ctx) return; const d = this.helis[0].root.position.distanceTo(cam.position), nah = j < 0 ? 1 : 1 / (1 + d * 0.045) ** 1.4; A.schleife('rotor', 0.62 * nah, j < 0 ? 5200 : Math.max(420, 5200 / (1 + d * 0.05))); const v = this.gesch.length(), c = j - T_FALL; A.schleife('fahrtwind', j < 0 ? 0.10 + 0.1 * glatt(0.5, T_TUER, t) : c < 0 ? 0.16 + 0.5 * glatt(0, 1.6, j) : lerp(0.13, 0.6, Math.exp(-c * 2.4)) * glatt(0, 1.2, T_SCHIRM - c + 0.2), 500 + v * 55); }
  /** alles einmal hinter dem Ladebildschirm zeichnen (Shader übersetzen); gibt die Aufräumfunktion zurück */
  vorwaermen(x, y, z) {
    const HL = this._helis(); HL.forEach((h, i) => { h.root.position.set(x + i * 3, y + 1, z - 14); h.root.visible = true; h.root.updateMatrixWorld(true); }); const i = this.schirme.neu(0xffffff); this.schirme.setze(i, _m.makeTranslation(x, y + 1.5, z - 3), 1);
    return () => { for (const h of HL) h.root.visible = false; this.schirme.weg(i); this.schirme.frei = 0; };
  }
  /** Rückkehr ins Menü oder neue Runde */
  ende() { this.an = false; if (G.audio.schleife) { G.audio.schleife('rotor', 0); G.audio.schleife('fahrtwind', 0); } if (this.el) this.el.classList.add('hidden'); }
}
