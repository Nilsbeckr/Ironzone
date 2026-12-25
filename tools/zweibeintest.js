// Entwickler-Werkzeug: Zweibein im Liegen – Ego-Ansicht (Hüfte, Anschlag, Blick nach oben und unten) und liegende Soldaten von der Seite.
// index.html?test&map=range&mode=range&bots=0   ·   const Z = await import('/tools/zweibeintest.js'); await Z.ego('a.jpg'); await Z.soldat('b.jpg');
import { to } from './waffenstudio.js';
const G = window.G, LISTE = [['mg', null], ['amr', null], ['sniper', { under: 'zweibein' }], ['sturmgewehr', { under: 'zweibein' }], ['kampfgewehr', { under: 'zweibein' }], ['dmr', { under: 'zweibein' }]];
const cv = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
export async function ego(name, L = LISTE, W = 700) {
  const P = G.player, S = P.s, H = Math.round(W * 9 / 16), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * 4; c.height = H * L.length; let i = 0; G.paused = false;
  for (const [id, att] of L) { G.debugGive(id, att); S.setStance('prone'); for (const [a, p] of [[false, -0.05], [false, 0.2], [false, -0.25], [true, -0.05]]) { P.adsToggle = a; P.pitch = p; G.debugStep(90, 1 / 60); G.debugStep(0); x.drawImage(cv(), (i % 4) * W, Math.floor(i / 4) * H, W, H); i++; } }
  P.adsToggle = false; return to(name, c);
}
/** Soldaten liegend: braucht Bots (z. B. map=village&bots=6) */
export async function soldat(name, L = LISTE, W = 900) {
  const B = await import('./spielbild.js?v=3'), p = G.player.s.pos, x0 = p.x, z0 = p.z, att = L.map((q) => q[1]);
  const bilder = L.map(([id, a], i) => ({ von: [x0 + 1.7, z0 + 0.7], nach: [x0, z0 - 0.1, 0.25], bots: [[x0, z0, 0, 'prone', id]], a })); const { Weapon } = await import('/src/combat/weapons.js');
  const H = Math.round(W * 9 / 16), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * 2; c.height = H * Math.ceil(L.length / 2);
  for (let i = 0; i < L.length; i++) { const o = bilder[i]; o.nachher = 1; await B.bild('_', o).catch(() => 0); const s = G.soldiers.find((q) => q !== G.player.s && q.root.visible); s.weapons[0] = new Weapon(L[i][0], att[i]); s.wi = -1; s.setWeapon(0); s.drawT = 0; for (let k = 0; k < 40; k++) { s.pos.set(x0, s.pos.y, z0); s.vel.set(0, 0, 0); G.debugStep(1); } G.debugStep(0); x.drawImage(cv(), cv().width * 0.1, cv().height * 0.2, cv().width * 0.8, cv().height * 0.8, (i % 2) * W, Math.floor(i / 2) * H, W, H); }
  return to(name, c);
}
