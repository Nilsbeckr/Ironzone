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
