// Prüfprogramm im Spiel: wird von tools/kartentest.py in die Seite eingehängt (index.html?test&map=…&pruefung=auto|warte).
//   auto  = Karte starten, eine Weile spielen lassen, Bilder von festen Standorten machen, Ergebnis abliefern, nächste Karte
//   warte = nur bereitstellen: window.PR.bild('name', ansicht), PR.alle('vorher_'), PR.messung() von Hand aufrufen
import { ANSICHTEN } from './ansichten.js';
const Q = new URLSearchParams(location.search), schick = (weg, koerper) => fetch('/__pruefung/' + weg, { method: 'POST', body: koerper });
const pause = (ms) => new Promise((r) => { const c = new MessageChannel(), t = performance.now(); c.port1.onmessage = () => (performance.now() - t < ms ? c.port2.postMessage(0) : r()); c.port2.postMessage(0); });   // (Zeitgeber laufen im verdeckten Fenster nur einmal je Sekunde)
const G = () => window.G;
export async function bereit(sek = 240) {
  const t0 = performance.now(); for (;;) { const g = G(); if (g && g.running && g.player && g.player.s.alive && document.getElementById('loading').classList.contains('hidden')) return true; if (performance.now() - t0 > sek * 1000 || document.getElementById('loading').classList.contains('fehler')) return false; await pause(100); }
}
const boden = (x, z) => G().world.groundHeight(x, z, G().world.heightAt(x, z) + 1.2);
let ruhe = false;
/** Gefecht anhalten: niemand denkt oder stirbt, die Gegner stehen beiseite */
export function still() { if (ruhe) return; ruhe = true; const g = G(); g.ruhe = true; for (const s of g.soldiers) { s.damage = () => {}; if (s !== g.player.s) s.brain = null; } if (g.horde) g.horde.update = () => {}; if (g.mission) g.mission.update = () => {}; g.settings.vol = 0; g.hud.show(false); document.getElementById('app').style.pointerEvents = 'none'; }
function leute(L) {
  const g = G(), frei = g.soldiers.filter((s) => s !== g.player.s && s.root); frei.forEach((s) => { s.root.visible = false; s.pos.set(600, -80, 600); });
  (L || []).forEach(([x, z, yaw, st = 'stand'], i) => { const s = frei[i]; if (!s) return; s.alive = true; s.stance = st; s.yaw = yaw; s.pitch = 0; s.ads = true; s.vel.set(0, 0, 0); s.pos.set(x, boden(x, z), z); s.root.visible = true; for (let k = 0; k < 40; k++) s.animate(1 / 60); s.updateHitboxes(); });
}
/** Kamera auf eine Ansicht stellen und das Bild ausrechnen (mehrere Bilder, damit Schatten, Gras und zeitliche Glättung eingeschwungen sind) */
export async function stelle(a, n = 24) {   // a: Ansicht oder ihr Name
  const [, von, nach, fov = 66, x = {}] = typeof a === 'string' ? ANSICHTEN[G().map.id].find((v) => v[0] === a) : a;
  still(); const g = G(), P = g.player, K = g.camera; g.paused = false; leute(x.bots);
  const p = [von[0], boden(von[0], von[1]) + von[2], von[1]], q = [nach[0], boden(nach[0], nach[1]) + nach[2], nach[1]];
  const setz = () => { K.position.set(...p); K.lookAt(...q); K.fov = fov; K.updateProjectionMatrix(); K.updateMatrixWorld(); P.vmRoot.visible = !!x.waffe; };
  if (!P.update0) P.update0 = P.update; const dx = q[0] - p[0], dz = q[2] - p[2];
  if (x.waffe) { P.s.pos.set(p[0], p[1] - 1.62, p[2]); P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(q[1] - p[1], Math.hypot(dx, dz)); P.vel?.set?.(0, 0, 0); P.s.drawT = 0; P.vm.holster = 0; for (let i = 0; i < 40; i++) P.update0.call(P, 1 / 60); } else P.s.pos.set(600, -90, 600);
  P.update = setz; setz(); if (g.indirekt && g.indirekt.an) { g.indirekt.sofort(K); } if (g.flora) g.flora.lodN = 0; if (g.req) g.req.n = 0; const ts = g.timeScale; g.timeScale = 0;
  for (let i = 0; i < n; i++) { if (i === (n >> 1) || i === n - 3) g.post.hellNeu = true; g.debugStep(1, 1 / 240); if (i % 4 === 3) await pause(1); }   // hellNeu: das Auge hat sich schon an den Ort gewöhnt
  g.timeScale = ts;
}
const leinwand = () => G().renderer.domElement;
/** Bild einer Ansicht abliefern; B = Breite (Standard: volle Ausgabe) */
export async function bild(name, a, { B = 0, aus = null, q = 0.92 } = {}) {
  await stelle(a); G().debugStep(1, 1 / 240); const s = leinwand(), [ax, ay, aw, ah] = aus || [0, 0, 1, 1], w = B || Math.round(s.width * aw), h = Math.round(w * (s.height * ah) / (s.width * aw)), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, ax * s.width, ay * s.height, aw * s.width, ah * s.height, 0, 0, w, h);
  const d = c.getContext('2d').getImageData(0, 0, w, h).data; let m = 0, v = 0, k = 0; const rgb = [0, 0, 0]; for (let i = 0; i < d.length; i += 4 * 97) { for (let e = 0; e < 3; e++) rgb[e] += d[i + e]; const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; m += l; v += l * l; k++; } m /= k; v = Math.sqrt(Math.max(0, v / k - m * m));
  await schick(name + '.jpg', await new Promise((r) => c.toBlob(r, 'image/jpeg', q))); return { name, licht: G().post.messwert ? +G().post.messwert().toFixed(2) : undefined, hell: +m.toFixed(1), streuung: +v.toFixed(1), rgb: rgb.map((e) => Math.round(e / k)), w, h };
}
/** laufendes Spiel fotografieren, so wie es gerade aussieht. vor(i) wird vor jedem der n Schritte gerufen (Tasten, Maus); hud: Anzeigen sind im Foto nicht dabei, sie liegen als HTML darüber */
export async function jetzt(name, { B = 1400, n = 1, dt = 1 / 60, vor = null, q = 0.92, aus = [0, 0, 1, 1] } = {}) {
  const g = G(); g.paused = false; for (let i = 0; i < n; i++) { if (i % 6 === 5) await pause(1); if (vor) vor(i); g.debugStep(1, dt); }   // nach dem letzten Schritt keine Pause: der Browser leert die Zeichenfläche
  const s = leinwand(), [ax, ay, ab, ah] = [aus[0] * s.width, aus[1] * s.height, aus[2] * s.width, aus[3] * s.height], w = B, h = Math.round(B * ah / ab), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, ax, ay, ab, ah, 0, 0, w, h); await schick(name + '.jpg', await new Promise((r) => c.toBlob(r, 'image/jpeg', q))); return name;
}
/** alle festen Ansichten der Karte; ohne Liste: Blick von den Punkten bzw. Startplätzen der Karte */
export function ansichten() {
  const g = G(), id = g.map.id; if (ANSICHTEN[id]) return ANSICHTEN[id]; const P = (g.map.points && g.map.points.length ? g.map.points : g.map.orte || g.map.bases || []).slice(0, 3), aus = [];
  for (const [i, p] of P.entries()) { let b = null; for (let k = 0; k < 24; k++) for (const d of [16, 11, 7]) { const w = k / 24 * 6.283, x = p.x + Math.cos(w) * d, z = p.z + Math.sin(w) * d; if (!g.nav.walkableAt(x, z) || !g.world.lineClear(x, boden(x, z) + 1.6, z, p.x, boden(p.x, p.z) + 1.6, p.z)) continue; const s = g.atmo.sunDir, licht = (Math.cos(w) * s.x + Math.sin(w) * s.z), g1 = d / 16 - Math.abs(licht - 0.3); if (!b || g1 > b.g1) b = { g1, x, z }; } if (b) aus.push([p.name || String(i), [b.x, b.z, 1.65], [p.x, p.z, 1.8], 68]); }
  if (!aus.length) { const s = g.player.s; aus.push(['start', [s.pos.x, s.pos.z, 1.65], [s.pos.x - Math.sin(g.player.yaw) * 10, s.pos.z - Math.cos(g.player.yaw) * 10, 1.5], 68]); }
  return aus;
}
export async function alle(vor = '', o = {}) { const L = []; for (const a of ansichten()) L.push(await bild(vor + G().map.id + '_' + a[0], a, o)); return L; }
/** Bildzeit in ms (Durchsatz: viele Bilder, am Ende auf die Grafikkarte warten), Zeichenaufrufe und Dreiecke am aktuellen Standort */
export function messung(n = 24, runden = 3) {
  const g = G(), r = g.renderer, gl = r.getContext(), px = new Uint8Array(4), sync = () => { r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, ts = g.timeScale; g.timeScale = 0;
  for (let i = 0; i < 6; i++) { g.frame++; g.debugStep(0, 1 / 60); } sync(); const z = []; for (let k = 0; k < runden; k++) { const a = performance.now(); for (let i = 0; i < n; i++) { g.frame++; g.debugStep(0, 1 / 60); } sync(); z.push((performance.now() - a) / n); }
  const a = r.info.autoReset; r.info.autoReset = false; r.info.reset(); g.frame += g.frame % 2; g.debugStep(0, 1 / 60); const i = { rufe: r.info.render.calls, dreiecke: r.info.render.triangles }; r.info.autoReset = a; g.timeScale = ts; z.sort((p, q) => p - q);
  return { ms: +z[z.length >> 1].toFixed(2), ...i, intern: `${Math.round(innerWidth * g.post.pr)}x${Math.round(innerHeight * g.post.pr)}`, aus: `${leinwand().width}x${leinwand().height}` };
}
window.PR = { bereit, still, stelle, bild, jetzt, alle, ansichten, messung, ANSICHTEN };

async function auto() {
  const t0 = performance.now(), erg = { karte: Q.get('map'), modus: Q.get('mode') || '', mission: Q.get('mission') || '' }; window.__fehlerliste = [];
  try {
    erg.gestartet = await bereit(+Q.get('frist') || 240); erg.ladezeit = +((performance.now() - t0) / 1000).toFixed(1);
    if (erg.gestartet) {
      const g = G(); for (let i = 0; i < 20; i++) { g.debugStep(15); await pause(1); }   // fünf Sekunden Gefecht
      erg.soldaten = g.soldiers.length; erg.lebend = g.soldiers.filter((s) => s.alive).length; erg.zeit = +g.time.toFixed(1); erg.bilder = await alle('', { B: +Q.get('breite') || 1280 }); erg.schwarz = erg.bilder.filter((b) => b.streuung < 2).map((b) => b.name); if (Q.has('messen')) erg.messung = messung(12, 3);
    } else erg.meldung = document.getElementById('load-text').textContent + ' ' + document.getElementById('load-tip').textContent;
  } catch (e) { erg.absturz = String(e.stack || e).slice(0, 800); }
  erg.fehler = window.__errors || []; erg.ok = !!erg.gestartet && !erg.absturz && !erg.fehler.length && !(erg.schwarz || []).length;
  const r = await (await schick('ergebnis', JSON.stringify(erg))).json(); if (r.weiter) location.href = r.weiter; else document.title = 'Prüfung fertig';
}
if (Q.get('pruefung') === 'auto') auto();
