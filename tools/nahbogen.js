// Entwickler-Werkzeug: Messer und Granatwurf Bild für Bild als Bilderbogen (Ego-Ansicht im laufenden Spiel, auch bei verborgenem Fenster).
//   index.html?test&pruefung=warte&map=village&bots=2, dann:
//   const N = await import('/tools/nahbogen.js');
//   await N.wurf('wurf.jpg', 'sturmgewehr')          – Wurf über die ganze Dauer        await N.wurf('w.jpg', 'pistole', { von: 0.3, bis: 0.7, n: 12 })
//   await N.messer('messer.jpg')                     – Ruhe, Gehen, Sprint, beide Stiche
//   N.ruck(() => …)                                  – größte Sprünge der Hände je Bild (Meter), findet Risse in der Bewegung
import { still } from './pruefung.js';
import { ANSICHTEN } from './ansichten.js';
const G = () => window.G, DT = 1 / 60;
const pause = (ms) => new Promise((r) => { const c = new MessageChannel(), t = performance.now(); c.port1.onmessage = () => (performance.now() - t < ms ? c.port2.postMessage(0) : r()); c.port2.postMessage(0); });
/** Spieler auf eine Ansicht stellen, Gegner beiseite, Steuerung aus */
export function hin(name = 'strasse') {
  still(); const g = G(), P = g.player, a = typeof name === 'string' ? ANSICHTEN[g.map.id].find((v) => v[0] === name) : name, [, von, nach] = a;
  for (const s of g.soldiers) if (s !== P.s && s.root) { s.root.visible = false; s.pos.set(600, -80, 600); }
  if (P.update0) P.update = P.update0; P.s.pos.set(von[0], g.world.groundHeight(von[0], von[1], g.world.heightAt(von[0], von[1]) + 1.2), von[1]); P.s.vel.set(0, 0, 0); P.yaw = Math.atan2(-(nach[0] - von[0]), -(nach[1] - von[1])); P.pitch = 0; P.vmRoot.visible = true; g.paused = false; schritt(30);
}
/** n Bilder der Spielzeit weiter, gezeichnet wird nur das letzte */
export function schritt(n = 1, dt = DT) { const g = G(); for (let i = 0; i < n; i++) g.debugStep(1, dt); }
export function gib(id, att) { const g = G(), P = g.player; if (id === 'messer') { const i = P.s.weapons.findIndex((w) => w && w.id === 'messer'); P.s.wi = i; P.buildViewModel(); } else g.debugGive(id, att); P.vm.holster = 0; P.s.drawT = 0; schritt(40); }
const senden = (name, c, q = 0.9) => new Promise((r) => c.toBlob(async (b) => { await fetch('/__pruefung/' + name, { method: 'POST', body: b }); r(name); }, 'image/jpeg', q));
function bogen(n, cols, W, H) { const c = document.createElement('canvas'); c.width = W * Math.min(cols, n); c.height = H * Math.ceil(n / cols); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.font = '15px sans-serif'; x.lineWidth = 3; return { c, x, setz(i, t) { const s = G().renderer.domElement, k = Math.max(W / s.width, H / s.height), w = W / k, h = H / k, X = (i % cols) * W, Y = Math.floor(i / cols) * H; x.drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, X, Y, W, H); x.strokeStyle = '#000'; x.fillStyle = '#fff'; x.strokeText(t, X + 7, Y + 18); x.fillText(t, X + 7, Y + 18); } }; }
/** Ablauf mitschreiben: start() löst aus, dann n Bilder zwischen von und bis (Sekunden) */
export async function ablauf(name, start, { dauer = 1.6, von = 0, bis = dauer, n = 20, cols = 5, W = 480, H = 290, q } = {}) {
  const B = bogen(n, cols, W, H); start(); let t = 0, i = 0; const L = Array.from({ length: n }, (_, k) => von + (bis - von) * k / Math.max(1, n - 1));
  while (i < n) { while (t + DT / 2 < L[i]) { schritt(1); t += DT; } B.setz(i, t.toFixed(2) + ' s'); i++; if (i % 6 === 0) await pause(1); }
  while (t < dauer + 0.4) { schritt(1); t += DT; } return senden(name, B.c, q);
}
export async function wurf(name, id = 'sturmgewehr', o = {}) { if (id) gib(id); const P = G().player; return ablauf(name, () => { P.vm.halten = false; P.vm.throwGrenade(o.art || 'frag'); }, { dauer: 1.46, ...o }); }
/** ein einzelnes großes Bild: Zeitpunkt t im Wurf bzw. im Angriff art (0 Stich, 1 Schnitt, 2 Rückhand; -1 Ruhe) */
export async function eins(name, was, t, { aus = [0, 0, 1, 1], B = 1600 } = {}) { const P = G().player; if (was === 'wurf') P.vm.throwGrenade('frag'); else if (was >= 0) { P.vm.stabKind = (was + 2) % 3; P.vm.stab(); } schritt(Math.max(1, Math.round(t / DT))); const s = G().renderer.domElement, c = document.createElement('canvas'); c.width = B; c.height = Math.round(B * s.height * aus[3] / (s.width * aus[2])); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, aus[0] * s.width, aus[1] * s.height, aus[2] * s.width, aus[3] * s.height, 0, 0, c.width, c.height); await senden(name, c, 0.93); schritt(100); return name; }
export async function messer(name, o = {}) {
  gib('messer'); const P = G().player, B = bogen(35, 5, 480, 290); let i = 0; const zeig = (t) => { if (i < 35) B.setz(i++, t); };
  for (let k = 0; k < 5; k++) { schritt(k ? 40 : 1); zeig('Ruhe'); } schritt(1);
  for (const art of [0, 1, 2]) { P.vm.stabKind = (art + 2) % 3; P.vm.stab(); for (let k = 0; k < 10; k++) { schritt(k ? 3 : 2); zeig(['Stich ', 'Schnitt ', 'Rückhand '][art] + ((2 + k * 3) * DT).toFixed(2)); } schritt(40); await pause(1); }
  return senden(name, B.c);
}
/** größte Sprünge beider Handgelenke und der Waffe je Bild (cm) */
export function ruck(start, dauer = 1.6) { const vm = G().player.vm, W = () => [vm.arms.r, vm.arms.l].map((A) => A.hand.root.position.clone()); start(); let a = null, L = []; for (let t = 0; t < dauer; t += DT) { schritt(1); const b = W(); if (a) L.push([+t.toFixed(3), ...b.map((p, i) => +(p.distanceTo(a[i]) * 100).toFixed(1))]); a = b; } return { rechts: L.slice().sort((p, q) => q[1] - p[1]).slice(0, 5), links: L.slice().sort((p, q) => q[2] - p[2]).slice(0, 5) }; }
/** Varianten nebeneinander: liste = Funktionen, die Zahlen in nahkampf.T setzen; was/t wie bei eins(); aus = Ausschnitt des Bildes */
export async function varianten(name, liste, was, t, { aus = [0, 0, 1, 1], W = 640, cols = 3, waffe } = {}) {
  const K = await import('/src/actors/nahkampf.js'), P = G().player, s = G().renderer.domElement, H = Math.round(W * s.height * aus[3] / (s.width * aus[2])), c = document.createElement('canvas'); if (waffe) gib(waffe); c.width = W * cols; c.height = H * Math.ceil(liste.length / cols); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.font = '20px sans-serif'; x.lineWidth = 3;
  for (const [i, f] of liste.entries()) { f(K.T); K.baue(); P.vm.throwT = 0; P.vm.stabT = 0; schritt(2); if (was === 'wurf') P.vm.throwGrenade('frag'); else if (was >= 0) { P.vm.stabKind = (was + 2) % 3; P.vm.stab(); } schritt(Math.max(1, Math.round(t / DT))); const X = (i % cols) * W, Y = Math.floor(i / cols) * H; x.drawImage(s, aus[0] * s.width, aus[1] * s.height, aus[2] * s.width, aus[3] * s.height, X, Y, W, H); x.strokeStyle = '#000'; x.fillStyle = '#fff'; x.strokeText(String(i), X + 9, Y + 24); x.fillText(String(i), X + 9, Y + 24); P.vm.throwT = 0; P.vm.stabT = 0; await pause(1); }
  return senden(name, c, 0.92);
}
