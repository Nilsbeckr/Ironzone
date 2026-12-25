// Entwickler-Werkzeug: Stürze nach tödlichen Treffern Bild für Bild (Bilderbogen) und in Zahlen. index.html?test&map=village&mode=tdm&bots=16
//   const S = await import('/tools/sturzbogen.js');
//   await S.bogen('sturz.jpg', { zone: 'torso', ammo: '556', lauf: 0, n: 12, secs: 2.4 })      lauf = Laufgeschwindigkeit (m/s) beim Treffer, winkel = Schussrichtung zum Blick (0 von vorn)
//   await S.zahlen({ n: 40 })    – Hüpfer, Ruhezeit, Aufwärtstempo nach dem Liegen
import * as THREE from 'three';
import { to } from './waffenstudio.js';
import { AMMO } from '../src/combat/ballistics.js';
const G = window.G, V3 = THREE.Vector3;
const canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
export const TEMPO = { '9mm': 360, '357': 430, '50ae': 450, '556': 880, '762': 800, '127': 850, buck: 380, slug: 490 };
let platz = null;
export function wach() { G.paused = false; G.player.s.damage = () => {}; for (let i = 0; i < 60 && G.soldiers.filter((s) => s.alive).length < G.soldiers.length - 4; i++) G.debugStep(15, 1 / 30); }
/** flache freie Stelle suchen */
export function stelle() {
  if (platz) return platz; const T = G.terrain, P = G.player.s.pos;
  for (let r = 6; r < 90; r += 2) for (let a = 0; a < 6.28; a += 0.3) { const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; let ok = true;
    for (let i = -5; i <= 5 && ok; i++) for (let j = -5; j <= 5 && ok; j++) { const h = T.heightAt(x + i, z + j); if (Math.abs(h - T.heightAt(x, z)) > 0.25 || Math.abs(G.world.groundHeight(x + i, z + j, h + 3) - h) > 0.02) ok = false; }
    if (ok) return (platz = [x, z]); }
  return (platz = [P.x + 8, P.z]);
}
const bots = () => G.soldiers.filter((s) => s !== G.player.s && s.alive && !s.zombie && s.team !== G.player.s.team);
/** alle anderen aus dem Bild */
function weg(b) { for (const s of G.soldiers) if (s !== b && s !== G.player.s && s.alive) { s.brain = null; s.pos.set(G.map.bounds.minX + 3, 0, G.map.bounds.minZ + 3); s.root.visible = false; } if (G.match) G.match.safeUntil = 0; }
export function hin(b, x, z, yaw = 0, lauf = 0, lx = 0, frames = 70) {
  b.brain = null; b.pos.set(x, G.terrain.heightAt(x, z), z); b.vel.set(0, 0, 0); b.yaw = yaw; b.pitch = 0; b.health = 100; b.root.visible = true; b.lastThreatTime = G.time;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw), x0 = b.pos.x, z0 = b.pos.z;
  for (let i = 0; i < frames; i++) { b.vel.set(fx * lauf + sx * lx, 0, fz * lauf + sz * lx); b.sprinting = lauf > 5; b.pos.set(x0 + b.vel.x * (i - frames) / 60, 0, z0 + b.vel.z * (i - frames) / 60); b.pos.y = G.terrain.heightAt(b.pos.x, b.pos.z); b.onGround = true; G.time += 1 / 60; b.animate(1 / 60); }
  b.updateHitboxes();
}
export function schuss(b, { ammo = '556', zone = 'torso', winkel = 0, seite = 0, hoch = 0 } = {}) {
  const am = AMMO[ammo], v = TEMPO[ammo] || 800, E = 0.5 * am.mass * v * v, a = b.yaw + winkel, dir = new V3(Math.sin(a), -0.03, Math.cos(a)).normalize(), t = b.hb.pts[zone === 'head' ? 0 : zone === 'leg' ? 11 : zone === 'arm' ? 5 : 15];
  const p = new V3(t.x + Math.cos(a) * seite, t.y + hoch, t.z - Math.sin(a) * seite), B = { ammo: am, vel: dir.clone().multiplyScalar(v), owner: G.player.s, weapon: 'Test' }, n0 = G.ragdolls.list.length; b.health = 1;
  for (let i = 0; i < 6 && b.alive; i++) b.onBulletHit(B, E, zone, p.x - dir.x * 0.12, p.y, p.z - dir.z * 0.12, dir.x, dir.y, dir.z);
  return G.ragdolls.list.length > n0 ? G.ragdolls.list[G.ragdolls.list.length - 1] : null;
}
export async function bogen(name, o = {}) {
  const { n = 12, cols = 6, secs = 2.4, W = 400, H = 300, lauf = 0, lx = 0, blick = 1.35, dist = 4.6 } = o, src = canvas(), out = document.createElement('canvas'), x = out.getContext('2d'); out.width = W * cols; out.height = H * Math.ceil(n / cols);
  G.paused = false; G.player.s.damage = () => {}; const [px, pz] = stelle(), b = bots()[0]; weg(b); hin(b, px, pz, o.yaw ?? 0, lauf, lx); const r = schuss(b, o), c = G.camera, up = G.player.update; if (!r) return 'kein Ragdoll';
  const ziel = r.p[2].clone(); G.player.update = () => { ziel.lerp(r.p[2], 0.2); const yg = G.terrain.heightAt(ziel.x, ziel.z); c.position.set(ziel.x + Math.sin(blick) * dist, yg + 1.5, ziel.z + Math.cos(blick) * dist); c.lookAt(ziel.x, yg + 0.7, ziel.z); c.fov = 38; c.updateProjectionMatrix(); c.updateMatrixWorld(); G.player.vm.root.visible = false; };
  for (let i = 0; i < n; i++) { G.debugStep(i ? Math.max(1, Math.round(secs * 60 / (n - 1))) : 1); const k = Math.max(W / src.width, H / src.height), sw = W / k, sh = H / k, X = (i % cols) * W, Y = Math.floor(i / cols) * H; x.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, X, Y, W, H); x.font = '17px sans-serif'; x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 3; const s = `${o.zone || 'torso'} ${o.ammo || '556'} ${(secs * i / (n - 1)).toFixed(2)} s`; x.strokeText(s, X + 6, Y + 18); x.fillText(s, X + 6, Y + 18); }
  G.player.update = up; G.player.vm.root.visible = true; return to(name, out);
}
/** Laufbewegung als Bilderbogen: ein Bot läuft auf der Stelle mit */
export async function lauf(name, { v = 5, vx = 0, n = 12, cols = 6, W = 400, H = 400, blick = 1.57, dist = 4.4, schritt = 3, duck = false, dreh = 0 } = {}) {
  const src = canvas(), out = document.createElement('canvas'), x = out.getContext('2d'); out.width = W * cols; out.height = H * Math.ceil(n / cols); const [px, pz] = stelle(), b = bots()[0], c = G.camera; weg(b); G.paused = false; if (duck) b.stance = 'crouch'; hin(b, px, pz, 0, v, vx, 90);
  const up = G.player.update, off = G.soldiers.map((s) => s.update); G.player.update = () => {}; for (const s of G.soldiers) s.update = () => {};
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < schritt; k++) { b.vel.set(vx, 0, -v); G.time += 1 / 60; b.animate(1 / 60); }
    c.position.set(b.pos.x + Math.sin(blick) * dist, b.pos.y + 1.0, b.pos.z + Math.cos(blick) * dist); c.lookAt(b.pos.x, b.pos.y + 0.85, b.pos.z); c.fov = 32; c.updateProjectionMatrix(); c.updateMatrixWorld(); G.player.vm.root.visible = false; G.debugStep(0);
    const k = Math.max(W / src.width, H / src.height), sw = W / k, sh = H / k, X = (i % cols) * W, Y = Math.floor(i / cols) * H; x.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, X, Y, W, H); x.font = '17px sans-serif'; x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 3; const s = `v=${v}/${vx}  ${i}`; x.strokeText(s, X + 6, Y + 18); x.fillText(s, X + 6, Y + 18);
  }
  G.player.update = up; G.soldiers.forEach((s, i) => (s.update = off[i])); G.player.vm.root.visible = true; if (duck) b.stance = 'stand'; return to(name, out);
}
/** zufällige Stelle dicht an einem Hindernis */
function neben() { const T = G.terrain, B = G.map.bounds; for (let i = 0; i < 4000; i++) { const x = B.minX + Math.random() * (B.maxX - B.minX), z = B.minZ + Math.random() * (B.maxZ - B.minZ), h = T.heightAt(x, z); if (h < (G.map.waterLevel ?? -99) + 0.1 || G.world.groundHeight(x, z, h + 0.5) - h > 0.02) continue; const v = new V3(x, h, z); if (G.world.pushOut(v, 0.3, 1.8, 0.45)) continue; for (let a = 0; a < 6.28; a += 0.8) { const w = new V3(x + Math.cos(a) * 0.5, h, z + Math.sin(a) * 0.5); if (G.world.pushOut(w, 0.3, 1.8, 0.45)) return [x, z]; } } return stelle(); }
/** Kennzahlen über viele Stürze: up = größtes Tempo nach oben eines Punkts nachdem der Rumpf lag, hub = Anheben des Beckens danach (m), ruhe = Zeit bis zur Ruhe, zuck = Tempospitzen > 0,6 m/s nach dem Liegen */
export function zahlen({ n = 24, secs = 5, laufend = 0.5, nah = false } = {}) {
  G.paused = false; G.player.s.damage = () => {}; const [px, pz] = stelle(), res = [], B = bots().slice(0, n), Z = ['torso', 'head', 'torso', 'leg', 'torso', 'arm'], A = ['556', '9mm', '762', '127'], Hs = 1 / 90;
  const R = B.map((b, k) => { const L = Math.random() < laufend ? 2 + Math.random() * 4.5 : 0; const o = nah ? neben() : [px + (k % 6) * 1.8 - 4.5, pz + Math.floor(k / 6) * 1.8 - 4]; hin(b, o[0], o[1], Math.random() * 6.28, L, 0, 50); if (nah) { b.pos.y = G.world.groundHeight(b.pos.x, b.pos.z, b.pos.y + 0.6); G.world.pushOut(b.pos, 0.3, 1.8, 0.45); b.animate(0); b.updateHitboxes(); } const z = Z[k % 6], a = A[k % 4], r = schuss(b, { zone: z, ammo: a, winkel: Math.random() * 6.28, seite: (Math.random() - 0.5) * 0.2, hoch: (Math.random() - 0.4) * 0.25 }); return r && { r, z, a, L, lay: -1, up: 0, zuck: 0, on: false, min: 9, hub: 0, ruhe: -1, frei: 0 }; }).filter(Boolean);
  for (let f = 0; f < secs * 60; f++) { G.debugStep(1); for (const t of R) { const r = t.r, P = r.p, O = r.o; if (r.sleep) { if (t.ruhe < 0) t.ruhe = r.age; continue; } const g = G.terrain.heightAt(P[2].x, P[2].z), hp = P[2].y - g; if (t.lay < 0 && hp < 0.24) t.lay = r.age; if (t.lay < 0 || r.age < t.lay + 0.3) continue; t.min = Math.min(t.min, hp); t.hub = Math.max(t.hub, hp - t.min); if (t.py !== undefined && P[2].y - t.py > 0.04) { t.sprung = (t.sprung || 0) + 1; (t.log ||= []).push([r.age.toFixed(2), (P[2].y - t.py).toFixed(2), hp.toFixed(2), [...r.fric].map((x) => (x ? 1 : 0)).join(''), r.events.length, P[2].x.toFixed(1), P[2].z.toFixed(1), G.world.groundHeight(P[2].x, P[2].z, P[2].y + 0.2, 0).toFixed(2) - g].join('/')); } t.py = P[2].y; let up = 0, mv = 0; for (let i = 0; i < P.length; i++) { up = Math.max(up, (P[i].y - O[i].y) / Hs); mv = Math.max(mv, P[i].distanceTo(O[i]) / Hs); } t.up = Math.max(t.up, up); if (mv > 0.6 && r.age > t.lay + 0.8) { if (!t.on) t.zuck++; t.on = true; } else if (mv < 0.3) t.on = false; } }
  for (const t of R) res.push([t.z, t.a, 'v' + t.L.toFixed(1), 'lag ' + t.lay.toFixed(2), 'auf ' + t.up.toFixed(2), 'hub ' + t.hub.toFixed(3), 'zuck ' + t.zuck, 'sprung ' + (t.sprung || 0), (t.log || []).slice(0, 4).join(' ; '), 'ruhe ' + t.ruhe.toFixed(1)].join(' '));
  const m = (f) => +(R.reduce((a, t) => a + f(t), 0) / R.length).toFixed(3); return { n: R.length, aufMax: Math.max(...R.map((t) => t.up)).toFixed(2), spr: R.filter((t) => t.sprung).length, auf: m((t) => t.up), hubMax: Math.max(...R.map((t) => t.hub)).toFixed(3), zuck: m((t) => t.zuck), lag: m((t) => t.lay), nieRuhe: R.filter((t) => t.ruhe < 0).length, res };
}

/** Kopftreffer aus der Nähe: je Munition eine Zeile mit Bildern rund um den Kopf (Einschuss, seitlich, Ausschuss, nach dem Zusammenfassen des ruhenden Körpers) */
export async function kopf(name, faelle = [['9mm', 1], ['556', 1], ['762', 1], ['127', 1], ['buck', 8], ['556', 6]], W = 330, H = 300) {
  const src = canvas(), cols = 5, out = document.createElement('canvas'), x = out.getContext('2d'); out.width = W * cols; out.height = H * faelle.length; G.paused = false; G.player.s.damage = () => {}; const [px, pz] = stelle(), info = [];
  const c = G.camera, up = G.player.update; let r = null, w = 0, dist = 0.95; G.player.update = () => { if (!r) return; const h = r.p[0]; c.position.set(h.x + Math.sin(w) * dist, h.y + 0.3, h.z + Math.cos(w) * dist); c.lookAt(h.x, h.y, h.z); c.fov = 32; c.updateProjectionMatrix(); c.updateMatrixWorld(); G.player.vm.root.visible = false; };
  for (let k = 0; k < faelle.length; k++) {
    const [am, n] = faelle[k], b = bots()[0]; weg(b); G.ragdolls.clear(); hin(b, px, pz, 0); r = schuss(b, { ammo: am, zone: 'head', hoch: 0.0 }); if (!r) { info.push('kein Ragdoll'); continue; }
    const A = AMMO[am], v = TEMPO[am], E = 0.5 * A.mass * v * v; for (let i = 1; i < n; i++) { const h = r.p[0], d = new V3((Math.random() - 0.5) * 0.1, 0, 1).normalize(), W0 = (await import('../src/actors/wounds.js')).woundProfile(A, E, v, 'head'); if (W0) r.hitBullet(0, new V3(h.x - d.x * 0.1 + (Math.random() - 0.5) * 0.07, h.y + (Math.random() - 0.5) * 0.08, h.z - 0.1), d, W0, true); }
    for (let i = 0; i < cols; i++) { w = [Math.PI, Math.PI * 1.5, 0, 0.6, 2.4][i]; G.debugStep(i === 3 ? 330 : i ? 1 : 2); if (i === 3) G.debugStep(1); const q = Math.max(W / src.width, H / src.height), sw = W / q, sh = H / q; x.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, i * W, k * H, W, H); }
    x.font = '17px sans-serif'; x.fillStyle = '#fff'; x.fillText(`${am} ×${n}`, 6, k * H + 18); info.push([am, n, Math.round(r.headDep), !!r.baked, r.parts.head.visible]);
  }
  G.player.update = up; G.player.vm.root.visible = true; return [await to(name, out), JSON.stringify(info)];
}
