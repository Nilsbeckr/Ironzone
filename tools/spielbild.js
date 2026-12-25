// Entwickler-Werkzeug: Szenen, wie sie der Spieler sieht – Ego-Waffe und Soldaten in der Karte, volle Bildgröße. index.html?test&map=…&bots=5
//   const B = await import('/tools/spielbild.js');
//   await B.bild('a.jpg', { von: [x, z], nach: [x, z, Höhe?], waffe: 'ak', ads: false, bots: [[x, z, blick(rad), 'stand'|'crouch'|'prone', waffe?], …], W: 1600 })
//   await B.bogen('b.jpg', [ {…}, {…} ], 2, 1000)      – mehrere auf einem Blatt
import { to } from './waffenstudio.js';
const G = window.G;
const canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
let ruhe = false;
export async function wach() { for (let i = 0; i < 40 && G.soldiers.some((s) => !s.alive); i++) G.debugStep(20); }
function still() { if (ruhe) return; ruhe = true; for (const s of G.soldiers) if (s !== G.player.s) { s.brain = null; s.damage = () => {}; } G.player.s.damage = () => {}; G.paused = false; }
function szene(o) {
  still(); const P = G.player, S = P.s, [x, z] = o.von, [tx, tz, th = 1.5] = o.nach, H = (a, b) => G.world.groundHeight(a, b, G.terrain.heightAt(a, b) + 1.2);
  if (o.waffe) G.debugGive(o.waffe, o.att || null); P.adsToggle = !!o.ads;
  const frei = G.soldiers.filter((s) => s !== S); frei.forEach((s) => { s.root.visible = false; s.pos.set(500, -50, 500); s.pos0 = null; });
  const B = (o.bots || []).map(([bx, bz, yaw, st = 'stand', w], i) => { const s = frei[i]; if (!s) return null; s.alive = true; s.root.visible = true; if (w) { s.weapons[0] = new S.weapons[0].constructor(w); s.wi = -1; s.setWeapon(0); } s.drawT = 0; s.stance = st; return { s, bx, bz, yaw }; }).filter(Boolean);
  const setz = () => { S.pos.set(x, H(x, z), z); S.vel.set(0, 0, 0); const dx = tx - x, dz = tz - z, y = H(tx, tz) + th - (S.pos.y + 1.62); P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(y, Math.hypot(dx, dz)); S.yaw = P.yaw; S.pitch = P.pitch; for (const b of B) { b.s.pos.set(b.bx, H(b.bx, b.bz), b.bz); b.s.vel.set(0, 0, 0); b.s.yaw = b.yaw; b.s.pitch = 0; b.s.ads = true; b.s.root.visible = true; } };
  setz(); if (G.req) G.req.n = 0; if (G.flora) G.flora.lodN = 0; for (let i = 0; i < 12; i++) { setz(); G.frame = 0; if (G.grass?.update) G.grass.update(); G.debugStep(8); }   // 96 Rechenschritte, aber nur 12 Bilder
  setz(); G.debugStep(1); G.debugStep(0);
}
const schnitt = (x, src, X, Y, W, H, aus) => { if (aus) { x.drawImage(src, aus[0] * src.width, aus[1] * src.height, aus[2] * src.width, aus[3] * src.height, X, Y, W, H); return; } const k = Math.max(W / src.width, H / src.height), w = W / k, h = H / k; x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, X, Y, W, H); };
export async function bild(name, o) { return bogen(name, [o], 1, o.W || 1600); }
export async function bogen(name, L, cols = 2, W = 1000) {
  const H = Math.round(W * 9 / 16), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * cols; c.height = H * Math.ceil(L.length / cols); x.imageSmoothingQuality = 'high';
  L.forEach((o, i) => { szene(o); schnitt(x, canvas(), (i % cols) * W, Math.floor(i / cols) * H, W, H, o.aus); if (o.text) { x.font = '20px sans-serif'; x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 3; x.strokeText(o.text, (i % cols) * W + 8, Math.floor(i / cols) * H + 22); x.fillText(o.text, (i % cols) * W + 8, Math.floor(i / cols) * H + 22); } }); return to(name, c);
}
