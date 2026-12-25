// Entwickler-Werkzeug: Mission der Kampagne automatisch durchspielen. index.html?test&mode=kampagne&mission=<id>
//   const T = await import('/tools/missionstest.js');
//   T.ruhe(60)      – 60 s zusehen, ohne einzugreifen: gehen die Streifen, bleibt alles ruhig?
//   T.lauf()        – alle Ziele nacheinander erfüllen (Spieler wird versetzt und ist unverwundbar), meldet je Ziel die Dauer
//   T.lage()        – Wachen, Geiseln, Ziel
const G = window.G, R = Math.round;
const M = () => G.mission, P = () => G.player.s;
export const lage = () => ({ ziel: M().ziel && M().ziel.text, alarm: M().alarm, vorbei: M().vorbei, fehlt: M().fehlt, wachen: M().wachen.filter((s) => s.alive).map((s) => [s.name, R(s.pos.x), R(s.pos.z), s.brain.mode, s.brain.alert ? s.brain.alert.kind : '']), leute: Object.entries(M().leute).map(([k, s]) => [k, s.alive, R(s.pos.x), R(s.pos.z), s.brain.mode]) });
function schritte(sek, ab = () => false) { const n = Math.ceil(sek * 6); for (let i = 0; i < n; i++) { if (M().vorbei === 2 || ab()) return i / 6; G.debugStep(5, 1 / 30); } return sek; }
const versetz = (x, z, y = null) => { const s = P(), q = M()._platz(x, z); s.pos.set(q.x, y ?? G.world.groundHeight(q.x, q.z, G.world.heightAt(q.x, q.z) + 1.2), q.z); s.vel.set(0, 0, 0); };
const schau = (x, y, z) => { const p = G.player; const dx = x - p.s.pos.x, dy = y - (p.s.pos.y + 1.6), dz = z - p.s.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); };
/** nur zusehen */
export function ruhe(sek = 60) {
  const a = M().wachen.map((s) => [s, s.pos.x, s.pos.z, 0, 0]); let vmax = 0; const n = sek * 5;
  for (let i = 0; i < n; i++) { G.debugStep(6, 1 / 30); for (const w of a) { const d = Math.hypot(w[0].pos.x - w[1], w[0].pos.z - w[2]); w[3] += d; w[1] = w[0].pos.x; w[2] = w[0].pos.z; w[4] = Math.max(w[4], d * 5); vmax = Math.max(vmax, d * 5); } }
  return { alarm: M().alarm, wege: a.map((w) => [w[0].name, w[0].wache.weg ? 'Streife' : 'Posten', R(w[3]), +w[4].toFixed(1)]), vmax: +vmax.toFixed(1) };
}
/** bis zum Ende spielen; unverwundbar, Ziele werden angelaufen (versetzt) und bedient */
export function lauf(max = 40) {
  const s = P(), alt = s.damage; s.damage = () => {}; const log = []; let i0 = -1;
  for (let k = 0; k < max && M().vorbei !== 2; k++) {
    const m = M(), Z = m.ziel; if (!Z || m.vorbei) { schritte(9); continue; } if (m.i === i0 && !['halten', 'decken', 'abholung', 'geleit', 'gas', 'sprengen', 'befreien', 'entschaerfen'].includes(Z.art)) { log.push('HÄNGT: ' + Z.text); break; } i0 = m.i; const t0 = G.time;
    const fertig = () => m.i !== i0 || m.vorbei === 2;
    if (Z.art === 'ort' || Z.art === 'geleit') { versetz(Z.x, Z.z); schritte(Z.art === 'ort' ? 2 : 40, fertig); }
    else if (Z.art === 'person' || Z.art === 'erkennen') { for (const id of Z.wer) { const q = m.leute[id]; if (q.alive) q.damage(500, s, { weapon: 'Test', zone: 'torso', point: q.pos.clone(), ix: 0, iy: 0, iz: 0 }); } schritte(1, fertig); }
    else if (Z.art === 'bereinigen') { for (const q of m.wachen) if (q.alive && Math.hypot(q.wache.x - Z.x, q.wache.z - Z.z) < Z.r) q.damage(500, s, { weapon: 'Test', zone: 'torso', point: q.pos.clone(), ix: 0, iy: 0, iz: 0 }); schritte(1, fertig); }
    else if (Z.art === 'gas') { for (const o of Z.liste) if (o.alive) { o.wer = s; G.gas.explodiere(o); } schritte(5, fertig); }
    else if (['befreien', 'sprengen', 'daten', 'entschaerfen'].includes(Z.art)) {
      for (const n of [...m.nutz]) { if (!n.wenn()) continue; let ok = false; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.8, 0.8], [-0.8, -0.8]]) { s.pos.set(n.an.x + dx, n.an.y, n.an.z + dz); G.world.pushOut && 0; m.testUse = true; schritte(n.dauer + 0.6, () => { schau(n.an.x, n.an.y + n.h, n.an.z); return !n.wenn(); }); m.testUse = false; if (!n.wenn()) { ok = true; break; } } if (!ok) log.push('nicht zu bedienen: ' + n.text + ' ' + R(n.an.x) + ',' + R(n.an.z)); }
      if (Z.art === 'sprengen') { versetz(m.punkt ? m.punkt.x : m.def.start.x, m.punkt ? m.punkt.z : m.def.start.z); schritte(32, fertig); } else schritte(1, fertig);
    } else if (Z.art === 'halten') { if (Z.r) versetz(Z.x, Z.z); schritte(Z.zeit + 2, fertig); }
    else if (Z.art === 'abholung') { versetz(Z.x + 6, Z.z + 1); schritte(Math.max(17, (Z.warte || 0) + 17), () => m.heli.unten); schritte(25, () => !Z.rest); s.pos.set(m.heli.x + Math.cos(m.heli.yaw) * 2, s.pos.y, m.heli.z - Math.sin(m.heli.yaw) * 2); schritte(12, () => m.vorbei === 2); }
    else if (Z.art === 'decken') { for (let j = 0; j < 20 && !fertig(); j++) { const n = Z.weg[Math.min(Z.k + 1, Z.weg.length - 1)]; for (const q of m.wachen) if (q.alive && Math.hypot(q.pos.x - n[0], q.pos.z - n[1]) < 26) q.damage(500, s, { weapon: 'Test', zone: 'torso', point: q.pos.clone(), ix: 0, iy: 0, iz: 0 }); schritte(15, fertig); } }
    log.push(`${Z.art}: ${Z.text} – ${R(G.time - t0)} s${m.i === i0 && m.vorbei !== 2 && !m.vorbei ? ' (offen)' : ''}`);
  }
  s.damage = alt; return { log, vorbei: M().vorbei, fehlt: M().fehlt, erg: M().ergebnis, alarme: M().alarme };
}
/** stehen alle dort, wo sie sollen, und sind alle Ziele zu Fuß erreichbar? */
export function pruef() {
  const N = G.nav, aus = [], soll = (n, x, z) => { const q = M()._platz(x, z), d = Math.hypot(q.x - x, q.z - z); if (d > 1.6 || !N.erreichbar(q.x, q.z)) aus.push([n, x, z, +d.toFixed(1), N.erreichbar(q.x, q.z)]); }, D = M().def;
  soll('Start', D.start.x, D.start.z); (D.wachen || []).forEach((w, i) => (w.weg || [[w.x, w.z]]).forEach((p) => soll('Wache ' + i, ...p))); for (const [k, p] of Object.entries(D.personen || {})) { (p.weg || [[p.x, p.z]]).forEach((q) => soll(k, ...q)); if (p.flucht) soll(k + ' Flucht', ...p.flucht); }
  (D.trupp || []).forEach((p, i) => soll('Falke ' + i, p.x, p.z)); for (const z of D.ziele) { if (z.x != null && z.art !== 'daten') soll(z.art, z.x, z.z); if (z.art === 'daten') soll('daten', z.x + 1, z.z); (z.stellen || []).forEach((q) => soll('Ladung', q.x, q.z)); (z.weg || []).forEach((q) => soll('Weg', ...q)); (z.wellen || []).forEach((w) => soll('Welle', w.x, w.z)); } (D.bomben || []).forEach((b) => soll('Bombe', b.x, b.z));
  const P0 = M().startplatz(), h = (y) => +y.toFixed(1); return { aus, start: [R(P0.x), R(P0.z)], naechste: R(Math.min(...M().wachen.map((s) => Math.hypot(s.pos.x - P0.x, s.pos.z - P0.z)))), dinge: M().dinge.map((d) => [h(d.position.x), h(d.position.y), h(d.position.z), h(d.position.y - G.world.heightAt(d.position.x, d.position.z))]) };
}
/** wartet, bis die Mission geladen ist, und hält das Spiel an (höchstens 28 s) */
export async function bereit() { for (let i = 0; i < 280 && !(window.G.nav && window.G.mission && window.G.player && window.G.player.spawned && window.G.mission.i >= 0); i++) await new Promise((r) => setTimeout(r, 100)); G.settings.vol = 0.02; G.timeScale = 0; return !!(G.mission && G.mission.i >= 0); }
/** Begehbarkeit als Text: . zu Fuß erreichbar, x abgeschnitten, # nicht begehbar */
export function karte(x0, x1, z0, z1) { const N = G.nav, o = ['x0=' + x0]; for (let z = z0; z <= z1; z++) { let r = ''; for (let x = x0; x <= x1; x++) { const [i, j] = N.cellOf(x + 0.5, z + 0.5), k = j * N.nx + i; r += !N.walk[k] ? '#' : N.gebiet[k] === N.haupt ? '.' : 'x'; } o.push(z + ' ' + r); } return o.join('\n'); }
/** alles auf einmal: Plätze, Ruhe, Durchlauf */
export async function alles(sek = 40) { await bereit(); const p = pruef(), s = P(), alt = s.damage, r = sek ? (s.damage = () => {}, ruhe(sek)) : null; s.damage = alt; const l = lauf(); return JSON.stringify({ p, ruhe: r && [r.alarm, r.vmax, r.wege.map((w) => w[1][0] + w[2]).join(' ')], l, trupp: M().trupp.map((q) => [q.alive, R(q.health)]), ende: document.getElementById('end-title').textContent + ' | ' + document.getElementById('end-stats').innerText }); }
