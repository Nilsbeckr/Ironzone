// Entwickler-Werkzeug: misst, wie stark und wie ehrlich die Bots schießen.  index.html?test&map=forest&mode=tdm&bots=6, dann:
//   const D = await import('/tools/duell.js'); D.shots(60)            – ein Gefecht im Zeitraffer, jeder Schuss wird geprüft
//   D.duel({ d: 50, strafe: true, diff: 'normal' })                    – ein Bot gegen einen stehenden oder laufenden Spieler
import * as THREE from 'three';
const G = window.G, V = await import('/src/ai/vision.js'), B = await import(globalThis.BOTMOD || '/src/ai/bot.js');   // BOTMOD: andere Fassung zum Vergleich
const DT = 1 / 60, eye = new THREE.Vector3();
function tick(player) {
  G.dt = DT; G.time += DT; G.frame++; G.nav.budget = 3; const P = G.player.s;
  for (const s of G.soldiers) { if (!s.alive) continue; if (s.brain) s.brain.update(DT); else if (s === P && player) player(s, DT); s.update(DT); s.animate(DT); s.updateHitboxes(); }
  G.ballistics.update(DT); G.grenades.update(DT); G.ragdolls.update(DT); G.pickups.update(DT); G.match.update(DT);
}
/** Alle Schüsse der Bots mitschreiben: Entfernung, sichtbarer Anteil des Ziels, Bewegung */
function watchShots(log) {
  const org = B.Bot.prototype.trigger;
  B.Bot.prototype.trigger = function (w, d) {
    const was = w.lastShot, r = org.call(this, w, d);
    if (w.lastShot !== was && w.lastShot === G.time) { const s = this.s, t = this.target; log.push({ d: s.pos.distanceTo(t.pos), v: V.exposure(s.eyePos(eye), t).v, sp: Math.hypot(s.vel.x, s.vel.z), gun: w.def.model, st: s.stance, me: t.isPlayer }); }
    return r;
  };
  return () => { B.Bot.prototype.trigger = org; };
}
const pct = (a, b) => (b ? Math.round(100 * a / b) + ' %' : '–'), med = (L) => { const q = [...L].sort((a, b) => a - b); return q.length ? q[q.length >> 1] : 0; };
export function shots(sec = 60, o = {}) {
  const P = G.player.s, log = [], stop = watchShots(log), dmg = P.damage, snd = G.audio, modes = {}, sp = []; let kills = 0, still = 0, n = 0, t0 = performance.now(); const ok = G.match.onKill, end = G.match.end;
  P.damage = () => {}; G.paused = true; G.match.end = () => {}; G.match.onKill = function (...a) { kills++; return ok.apply(this, a); };
  if (o.hide) { P.alive = false; }
  try { for (let i = 0; i < sec / DT; i++) { tick(o.player); if (i % 30 === 0) for (const s of G.soldiers) if (s.alive && s.brain) { n++; modes[s.brain.mode] = (modes[s.brain.mode] || 0) + 1; const v = Math.hypot(s.vel.x, s.vel.z); sp.push(v); if (v < 0.3) still++; } if (performance.now() - t0 > 38000) { sec = i * DT; break; } } }
  finally { stop(); P.damage = dmg; G.match.onKill = ok; G.match.end = end; G.paused = false; void snd; }
  for (const k in modes) modes[k] = pct(modes[k], n);
  return { sekunden: Math.round(sec), schuesse: log.length, abschuesse: kills, blind: pct(log.filter((x) => x.v < 0.05).length, log.length), unter20Prozent: pct(log.filter((x) => x.v < 0.2).length, log.length),
    entfernung: { median: Math.round(med(log.map((x) => x.d))), max: Math.round(Math.max(0, ...log.map((x) => x.d))) }, imLaufenUeber14m: pct(log.filter((x) => x.d > 14 && x.sp > 2).length, log.length), aufMich: log.filter((x) => x.me).length,
    modi: modes, stehen: pct(still, n), tempoMedian: +med(sp.filter((v) => v > 0.3)).toFixed(1), echtMs: Math.round(performance.now() - t0) };
}
/** freie Stelle: zwei Punkte im Abstand d mit freier Sicht */
function field(d) {
  const b = G.map.bounds; for (let k = 0; k < 4000; k++) {
    const a = G.nav.randomNear((Math.random() - 0.5) * (b.maxX - b.minX) * 0.8, (Math.random() - 0.5) * (b.maxZ - b.minZ) * 0.8, 4), w = Math.random() * 6.283, t = { x: a.x + Math.cos(w) * d, z: a.z + Math.sin(w) * d };
    if (!G.nav.walkableAt(t.x, t.z)) continue; const ya = G.world.heightAt(a.x, a.z), yt = G.world.heightAt(t.x, t.z); let ok = true;
    for (const side of [-3, 0, 3]) { const ox = -Math.sin(w) * side, oz = Math.cos(w) * side; for (const h of [0.9, 1.6]) if (V.clearness(a.x, ya + 1.6, a.z, t.x + ox, yt + h, t.z + oz) < 0.8) ok = false; if (!G.nav.walkableAt(t.x + ox, t.z + oz)) ok = false; }
    if (ok) return { a, t, w };
  }
  return null;
}
/** Zeit bis zum Bemerken, bis zum ersten Schuss, bis 100 Schaden. Mittel über n Durchgänge */
export function duel({ d = 50, strafe = false, stance = 'stand', diff = 'normal', n = 14, max = 14, gun = null } = {}) {
  if (!G.soldiers.some((b) => b.brain && b.alive)) shots(3);   // direkt nach dem Laden ist noch niemand eingestiegen
  const P = G.player.s, bot = G.soldiers.find((s) => s.brain && s.brain.k && s.team !== P.team && s.weapons[0] && (gun ? s.weapons[0].def.model === gun : /rifle|ak|bullpup/.test(s.weapons[0].def.model))), others = G.soldiers.filter((s) => s !== P && s !== bot), res = [], K = bot && bot.brain.k; if (!bot) return 'kein Bot mit dieser Waffe'; const goalFn = G.match.assignGoal; G.match.assignGoal = (b) => ({ x: b.s.pos.x, z: b.s.pos.z, r: 4, hold: true, ttl: 99 });   // steht Wache
  bot.brain.k = B.DIFF[diff];
  const dmg = P.damage, upd = G.match.update, al = others.map((o) => o.alive); let hurt = 0, hits = 0, head = 0; P.damage = (a, b, i) => { hurt += a; hits++; if (i && i.zone === 'head') head++; };
  G.match.update = () => {}; G.paused = true; for (const o of others) o.alive = false; const log = [], stop = watchShots(log);
  try {
    for (let r = 0; r < n; r++) {
      const F = field(d); if (!F) break; hurt = 0; const hp = bot.health;
      P.alive = true; P.spawn(F.t.x, F.t.z, Math.atan2(F.t.x - F.a.x, F.t.z - F.a.z)); bot.alive = true; bot.spawn(F.a.x, F.a.z, Math.atan2(-(F.t.x - F.a.x), -(F.t.z - F.a.z))); bot.brain.reset(); bot.brain.cover = null; bot.health = 100; void hp;
      for (const w of bot.weapons) if (w) { w.mag = w.def.mag; w.reserve = w.def.reserve; } bot.setWeapon(0); P.stance = stance; bot.grenades.frag = 0;
      const t0 = G.time, l0 = log.length; let seen = null, first = null, dead = null;
      while (G.time - t0 < max) { const ph = Math.floor((G.time - t0) / 1.1) % 2 ? 1 : -1; tick((s, dt) => s.move(dt, strafe ? -Math.sin(F.w) * ph : 0, strafe ? Math.cos(F.w) * ph : 0, false, false)); if (seen === null && bot.brain.targetVisible) seen = G.time - t0; if (first === null && log.length > l0) first = G.time - t0; if (hurt >= 100) { dead = G.time - t0; break; } }
      res.push({ seen, first, dead });
    }
  } finally { stop(); P.damage = dmg; G.match.update = upd; G.match.assignGoal = goalFn; others.forEach((o, i) => { o.alive = al[i]; }); bot.brain.k = K; G.paused = false; }
  const m = (k) => { const L = res.map((x) => x[k]).filter((x) => x !== null); return L.length ? `${med(L).toFixed(1)} s (${L.length}/${res.length})` : '–'; };
  return { d, strafe, stance, diff, waffe: bot.weapons[0] && bot.weapons[0].def.model, bemerkt: m('seen'), ersterSchuss: m('first'), hundertSchaden: m('dead'), treffer: pct(hits, log.length), kopf: pct(head, hits) };
}
/** Gefecht laufen lassen, bis ein Bot im gewünschten Zustand ist (test(bot) → wahr), und die Kamera hinter ihn stellen (Spiel bleibt angehalten) */
export function watch(test, { max = 60, back = 3.2, side = 1.1, up = 1.9, run = 0 } = {}) {
  G.paused = true; let f = null; const t0 = G.time; while (!f && G.time - t0 < max) { tick(); f = G.soldiers.find((s) => s.alive && s.brain && test(s.brain, s)); }
  if (!f) return null; for (let i = 0; i < run / DT; i++) tick();
  const c = G.camera, sn = Math.sin(f.yaw), cs = Math.cos(f.yaw); c.position.set(f.pos.x + sn * back + cs * side, f.pos.y + up, f.pos.z + cs * back - sn * side); c.lookAt(f.pos.x - sn * 6, f.pos.y + 1.1, f.pos.z - cs * 6); c.fov = 65; c.updateProjectionMatrix();
  if (G.player.vmRoot) G.player.vmRoot.visible = false; const b = f.brain;
  return { name: f.name, modus: b.mode, verdacht: b.alert && b.alert.kind, deckung: !!b.cover, haltung: f.stance, sieht: b.targetVisible, anteil: +b.expo.toFixed(2), abstand: b.target && Math.round(b.target.pos.distanceTo(f.pos)), tempo: +Math.hypot(f.vel.x, f.vel.z).toFixed(1) };
}
/** Wie gefährlich sind die Bots?  k Bots gegen einen Spieler, der steht, seitlich ausweicht (strafe) oder rennt (run).
 *  Alle Zeiten ab dem ersten Bemerken.  D.danger({ d: 35, k: 3, strafe: true, diff: 'normal' }) */
export function danger({ d = 35, k = 1, strafe = false, run = false, stance = 'stand', diff = 'normal', n = 16, max = 14, hp = 100, look = true, gun = null } = {}) {
  if (G.soldiers.filter((b) => b.brain && b.alive).length < k) shots(3);
  const P = G.player.s, W = P.weapons[0].constructor, crew = G.soldiers.filter((s) => s.brain && s.brain.k && s.team !== P.team).slice(0, k), others = G.soldiers.filter((s) => s !== P && !crew.includes(s)); if (crew.length < k) return 'zu wenige Gegner';
  const keep = crew.map((b) => [b.brain.k, b.weapons[0]]), goal = G.match.assignGoal, upd = G.match.update, dmg = P.damage, al = others.map((o) => o.alive), res = []; let hurt = 0, hits = 0, head = 0, first = null;
  P.damage = (a, b, i) => { if (first === null) first = G.time; hurt += a; hits++; if (i && i.zone === 'head') head++; };
  G.match.assignGoal = (b) => ({ x: b.s.pos.x, z: b.s.pos.z, r: 4, hold: true, ttl: 99 }); G.match.update = () => {}; G.paused = true; for (const o of others) o.alive = false;
  const log = [], stop = watchShots(log); let all = 0;
  try {
    for (let r = 0; r < n; r++) {
      const F = field(d); if (!F) break; hurt = 0; first = null; P.alive = true; P.spawn(F.t.x, F.t.z, Math.atan2(F.t.x - F.a.x, F.t.z - F.a.z)); P.stance = stance;
      crew.forEach((b, i) => {
        const o = (i - (k - 1) / 2) * 5, q = G.nav.randomNear(F.a.x - Math.sin(F.w) * o, F.a.z + Math.cos(F.w) * o, 1.5);
        b.alive = true; b.spawn(q.x, q.z, Math.atan2(-(F.t.x - q.x), -(F.t.z - q.z)) + (look ? 0 : Math.random() * 6)); b.brain.k = B.DIFF[diff]; b.brain.reset(); b.health = 100; b.grenades.frag = 0; b.weapons[0] = new W(gun || ['sturmgewehr', 'ak'][i % 2]); b.wi = -1; b.setWeapon(0); b.drawT = 0;   // spawn() gibt die eigene Ausrüstung zurück
      });
      const t0 = G.time, l0 = log.length; let seen = null, shot = null, dead = null;
      while (G.time - t0 < max) {
        const ph = Math.floor((G.time - t0) / (run ? 2.2 : 1.1)) % 2 ? 1 : -1, go = strafe || run; tick((s, dt) => s.move(dt, go ? -Math.sin(F.w) * ph : 0, go ? Math.cos(F.w) * ph : 0, run, false));
        if (seen === null && crew.some((b) => b.brain.targetVisible)) seen = G.time; if (shot === null && log.length > l0) shot = G.time; if (hurt >= hp) { dead = G.time; break; }
      }
      all += log.length - l0; const s = seen ?? t0; res.push({ shot: shot && shot - s, hit: first && first - s, dead: dead && dead - s });
    }
  } finally { stop(); P.damage = dmg; G.match.update = upd; G.match.assignGoal = goal; others.forEach((o, i) => { o.alive = al[i]; }); crew.forEach((b, i) => { b.brain.k = keep[i][0]; b.weapons[0] = keep[i][1]; b.setWeapon(0); }); G.paused = false; }
  const m = (q) => { const L = res.map((x) => x[q]).filter((x) => x != null); return L.length ? `${med(L).toFixed(1)} s (${L.length}/${res.length})` : '–'; };
  return { d, k, diff, spieler: run ? 'rennt' : strafe ? 'weicht aus' : 'steht', schuss: m('shot'), treffer: m('hit'), tot: m('dead'), quote: pct(hits, all), kopf: pct(head, hits) };
}
