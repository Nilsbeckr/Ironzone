// Entwicklerwerkzeug: Ragdoll-Messung. Tötet Bots mit echten Treffern (Kopf/Rumpf/Bein) – auch an Hängen – und misst je Körper:
//  pen   = größte Eindringtiefe sichtbarer Körperteile in den Boden (m), ab 0,3 s nach dem Tod
//  hop   = größte Aufwärtsgeschwindigkeit eines Körperpunkts, nachdem der Rumpf schon am Boden lag (m/s)
//  hops  = Anzahl Aufwärtsstöße > 0,9 m/s nach dem Liegen, sleep = Zeitpunkt der Ruhe, wakes = Wiederaufwachen ohne Treffer
// Nutzung (Testkarte mit Bots): const T = await import('/tools/ragtest.js'); await T.run({ n: 12, slope: true })
import * as THREE from 'three';
import { G } from '../src/core/context.js';
import { AMMO } from '../src/combat/ballistics.js';

const H = 1 / 90;
function steepSpot(minSlope = 0.12, maxSlope = 0.5) {
  const T = G.terrain, half = (G.map.size || 200) / 2 - 20;
  for (let k = 0; k < 400; k++) {
    const x = (Math.random() * 2 - 1) * half, z = (Math.random() * 2 - 1) * half;
    if (T.slopeAt(x, z) > minSlope && T.slopeAt(x, z) < maxSlope && G.world.groundHeight(x, z, T.heightAt(x, z) + 2) - T.heightAt(x, z) < 0.05) return [x, z];
  }
  return null;
}
function penetration(r) {
  const T = G.terrain, v = new THREE.Vector3(); let worst = 0, part = '';
  r.group.updateMatrixWorld(true);
  for (const n in r.parts) { const g = r.parts[n]; if (g.parent !== r.group) continue; g.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry) return; const pos = o.geometry.attributes.position; if (!pos) return;
    const st = Math.max(1, Math.floor(pos.count / 60));
    for (let i = 0; i < pos.count; i += st) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); const d = T.heightAt(v.x, v.z) - v.y; if (d > worst) { worst = d; part = n; } }
  }); }
  return [worst, part];
}
export async function run({ n = 10, slope = true, smin = 0.12, smax = 0.5, zones = ['torso', 'head', 'leg', 'torso'], secs = 6, ammo = '556', speed = 880, keep = false } = {}) {
  const P = G.player, bots = G.soldiers.filter((s) => s !== P.s && s.alive).slice(0, n);
  G.paused = false; const res = [];
  const tracked = [];
  bots.forEach((s, k) => {
    if (slope) { const sp = steepSpot(smin, smax); if (sp) { s.pos.set(sp[0], G.terrain.heightAt(sp[0], sp[1]), sp[1]); s.vel.set(0, 0, 0); } }
  });
  G.debugStep(3);
  bots.forEach((s, k) => {
    s.updateHitboxes && s.updateHitboxes();
    const zone = zones[k % zones.length], pts = s.hb.pts;
    const tgt = zone === 'head' ? pts[0] : zone === 'leg' ? pts[11] : pts[15];
    const a = Math.random() * Math.PI * 2, dir = new THREE.Vector3(Math.cos(a), -0.05, Math.sin(a)).normalize();
    const am = AMMO[ammo], E = 0.5 * am.mass * speed * speed;
    const b = { ammo: am, vel: dir.clone().multiplyScalar(speed), owner: P.s, weapon: 'Test' };
    const before = G.ragdolls.list.length;
    for (let i = 0; i < 3 && s.alive; i++) s.onBulletHit(b, E, zone, tgt.x, tgt.y, tgt.z, dir.x, dir.y, dir.z);
    const r = G.ragdolls.list[G.ragdolls.list.length - 1];
    if (G.ragdolls.list.length > before && r) tracked.push({ r, zone, slope: G.terrain.slopeAt(s.pos.x, s.pos.z), pen: 0, hop: 0, hops: 0, lay: -1, sleep: -1, wakes: 0, wasSleep: false, maxV: 0 });
  });
  const frames = Math.round(secs * 60);
  for (let f = 0; f < frames; f++) {
    G.debugStep(1);
    for (const t of tracked) {
      const r = t.r; if (!G.ragdolls.list.includes(r)) continue;
      if (r.age > 0.3 && !r.sleep) { const [d, n] = penetration(r); if (d > t.pen) { t.pen = d; t.part = n; } }
      const fr = r.fric, torso = fr[2] || fr[15] || fr[19] || fr[20];
      if (torso && t.lay < 0) t.lay = r.age;
      let up = 0, ui = -1; for (let i = 0; i < r.p.length; i++) { const vy = (r.p[i].y - r.o[i].y) / H; if (vy > up) { up = vy; ui = i; } t.maxV = Math.max(t.maxV, r.p[i].distanceTo(r.o[i]) / H); }
      if (t.lay >= 0 && r.age > t.lay + 0.35) { if (up > t.hop) { t.hop = up; t.hopAt = [+r.age.toFixed(2), ui, +up.toFixed(1), r.events.length, r.reach ? 1 : 0, +(r.p[ui].y - G.terrain.heightAt(r.p[ui].x, r.p[ui].z)).toFixed(2)]; } if (up > 0.9) { if (!t.inHop) t.hops++; t.inHop = true; } else t.inHop = false; }
      if (r.sleep && t.sleep < 0) t.sleep = r.age;
      if (t.wasSleep && !r.sleep) t.wakes++; t.wasSleep = r.sleep;
    }
  }
  for (const t of tracked) t.fin = G.ragdolls.list.includes(t.r) ? penetration(t.r) : [0, ''];
  for (const t of tracked) res.push({ fin: +t.fin[0].toFixed(3), finPart: t.fin[1], zone: t.zone, slope: +t.slope.toFixed(2), pen: +t.pen.toFixed(3), part: t.part || '', hop: +t.hop.toFixed(2), hops: t.hops, lay: +t.lay.toFixed(2), sleep: +t.sleep.toFixed(2), wakes: t.wakes, hopAt: (t.hopAt || []).join('/'), maxV: +t.maxV.toFixed(1) });
  if (!keep) window.__ragTracked = tracked;
  return res;
}
export function summary(res) {
  const n = res.length, s = (f) => res.reduce((a, r) => a + f(r), 0);
  return { n, finMax: Math.max(...res.map((r) => r.fin)), finAvg: +(s((r) => r.fin) / n).toFixed(3), finOver3cm: res.filter((r) => r.fin > 0.03).length, penMax: Math.max(...res.map((r) => r.pen)), penAvg: +(s((r) => r.pen) / n).toFixed(3), penOver5cm: res.filter((r) => r.pen > 0.05).length,
    hopMax: Math.max(...res.map((r) => r.hop)), withHops: res.filter((r) => r.hops > 0).length, noSleep: res.filter((r) => r.sleep < 0).length, wakes: s((r) => r.wakes) };
}

// ---- Selbstdurchdringung und Gelenkwinkel (für die Kapsel-Kollision der Glieder)
// Kapseln: [Punkt a, Punkt b, Radius]; Paare = nicht benachbarte Körperteile, die sich nicht durchdringen dürfen
export const CAPS = { uaL: [3, 5, 0.055], faL: [5, 7, 0.045], uaR: [4, 6, 0.055], faR: [6, 8, 0.045], thL: [9, 11, 0.075], shL: [11, 13, 0.055], thR: [10, 12, 0.075], shR: [12, 14, 0.055],
  torso: [15, 1, 0.13], abdo: [2, 15, 0.13], hips: [9, 10, 0.09], head: [0, 16, 0.1] };
export const PAIRS = [['uaL', 'uaR'], ['uaL', 'faR'], ['faL', 'uaR'], ['faL', 'faR'], ['thL', 'thR'], ['thL', 'shR'], ['shL', 'thR'], ['shL', 'shR'],
  ...['uaL', 'faL', 'uaR', 'faR'].flatMap((a) => ['thL', 'shL', 'thR', 'shR'].map((b) => [a, b])),
  ['faL', 'torso'], ['faR', 'torso'], ['faL', 'abdo'], ['faR', 'abdo'], ['faL', 'hips'], ['faR', 'hips'], ['faL', 'head'], ['faR', 'head'], ['shL', 'torso'], ['shR', 'torso'], ['shL', 'abdo'], ['shR', 'abdo']];
function segDist(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2), a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), cl = (x) => Math.max(0, Math.min(1, x));
  let s = 0, t = 0;
  if (a > 1e-9 && e > 1e-9) { const c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b; s = den > 1e-12 ? cl((b * f - c * e) / den) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = cl(-c / a); } else if (t > 1) { t = 1; s = cl((b - c) / a); } }
  else if (a > 1e-9) s = cl(-d1.dot(r) / a); else if (e > 1e-9) t = cl(f / e);
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}
/** größte Durchdringung zweier Glieder (m) und welches Paar */
export function overlap(r) {
  let worst = 0, pair = '';
  for (const [A, B] of PAIRS) { const a = CAPS[A], b = CAPS[B]; if ([a[0], a[1], b[0], b[1]].some((i) => r.cut.has(i))) continue;
    const d = a[2] + b[2] - segDist(r.p[a[0]], r.p[a[1]], r.p[b[0]], r.p[b[1]]); if (d > worst) { worst = d; pair = A + '/' + B; } }
  return [worst, pair];
}
/** Hüft- und Rumpfwinkel (rad) im Beckenrahmen: Beugung (+vor), Abspreizen (+außen) */
export function angles(r) {
  const P = r.p, R1 = P[10].clone().sub(P[9]).normalize(), mid = P[9].clone().add(P[10]).multiplyScalar(0.5), U1 = P[15].clone().sub(mid); U1.addScaledVector(R1, -U1.dot(R1)).normalize();
  const F1 = new THREE.Vector3().crossVectors(U1, R1), out = {};
  for (const [nm, hi, kn, sg] of [['L', 9, 11, -1], ['R', 10, 12, 1]]) { const a = P[kn].clone().sub(P[hi]).normalize(); out['hipFlex' + nm] = Math.atan2(a.dot(F1), -a.dot(U1)); out['hipAbd' + nm] = Math.asin(Math.max(-1, Math.min(1, a.dot(R1) * sg))); }
  const s = P[1].clone().sub(P[15]).normalize(); out.spineFlex = Math.atan2(s.dot(F1), s.dot(U1)); out.spineSide = Math.asin(Math.max(-1, Math.min(1, s.dot(R1))));
  return out;
}
