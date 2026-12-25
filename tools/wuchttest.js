// Entwicklerwerkzeug: Wie weit drückt ein Treffer den Körper nach hinten? (je Kaliber, Zone, tödlich oder nicht)
// Aufruf auf einer Testkarte (index.html?test&map=village&mode=tdm&bots=6):
//   const S = await import('/tools/trefferstudio.js'); S.start(); const W = await import('/tools/wuchttest.js'); await W.table();
// Gemessen in Schussrichtung (waagerecht), der Soldat schaut zum Schützen:
//   v03   = Geschwindigkeit des Halses nach hinten in den ersten 0,3 s (m/s, Spitzenwert)
//   d06   = Weg des Halses nach hinten nach 0,6 s (m)
//   fall  = wo der Kopf am Ende liegt, relativ zum Becken beim Treffer (m, + = vom Schützen weg, also nach hinten gefallen)
//   live  = bei nicht tödlichen Treffern: Weg des Körpers nach 0,5 s (m) und größter Ausschlag der Trefferfeder
import * as THREE from 'three';
import * as S from './trefferstudio.js';
const G = window.G;
const rnd = (a, b) => a + Math.random() * (b - a);
export const SPEED = { '9mm': 360, '357': 430, '50ae': 450, '556': 880, '762x39': 700, '762': 800, '338': 850, '127': 850, 'buck': 380, 'slug': 490 };

export function one(ak, zone, hp = 1, secs = 2.5) {
  const b = S.bots[0], v = SPEED[ak] || 800;
  S.clean(); S.place(b, -40, 2, 0); for (let i = 0; i < 30; i++) b.animate(1 / 60); b.health = hp; b.updateHitboxes();
  const dir = [rnd(-0.08, 0.08), -0.03, 1], d = new THREE.Vector3(dir[0], 0, 1).normalize();
  const n0 = b.hb.pts[1].clone(), pel0 = b.hb.pts[2].clone(), x0 = b.pos.clone();
  S.shoot(b, ak, v, zone, [rnd(-0.05, 0.05), rnd(-0.06, 0.06), 0], dir);
  const out = { ak, zone, alive: b.alive };
  if (!b.alive) {
    const r = G.ragdolls.list[G.ragdolls.list.length - 1]; let vmax = 0, last = r.p[1].clone(), d06 = 0;
    for (let f = 1; f <= secs * 60; f++) {
      G.debugStep(1);
      const nk = r.p[1]; if (f <= 18) vmax = Math.max(vmax, (nk.clone().sub(last)).dot(d) * 60); last.copy(nk);
      if (f === 36) d06 = nk.clone().sub(n0).dot(d);
    }
    out.v03 = vmax; out.d06 = d06; out.fall = r.p[0].clone().sub(pel0).dot(d);
  } else {
    let hx = 0; for (let f = 1; f <= 30; f++) { b.move(1 / 60, 0, 0, false, false); G.debugStep(1); hx = Math.max(hx, Math.abs(b.hr.x)); }
    out.d05 = b.pos.clone().sub(x0).dot(d); out.spring = hx;
  }
  return out;
}

/** Mittelwerte je Kaliber: tödliche Rumpftreffer, Kopftreffer und nicht tödliche Rumpftreffer */
export async function table(cals = ['9mm', '357', '50ae', '556', '762x39', '762', '338', '127'], n = 5) {
  const rows = [];
  for (const ak of cals) {
    const avg = (arr, k) => arr.reduce((s, o) => s + (o[k] || 0), 0) / arr.length, T = [], Hd = [], L = [];
    for (let i = 0; i < n; i++) { T.push(one(ak, 'torso')); Hd.push(one(ak, 'head')); L.push(one(ak, 'torso', 1000, 0.5)); }
    rows.push({ ak, torso_v03: +avg(T, 'v03').toFixed(2), torso_d06: +avg(T, 'd06').toFixed(2), torso_fall: +avg(T, 'fall').toFixed(2), back: T.filter((o) => o.fall > 0.3).length + '/' + n,
      head_v03: +avg(Hd, 'v03').toFixed(2), head_fall: +avg(Hd, 'fall').toFixed(2), live_d05: +avg(L, 'd05').toFixed(2), live_spring: +avg(L, 'spring').toFixed(2) });
    await new Promise((r) => setTimeout(r, 0));
  }
  S.clean();
  return rows;
}
