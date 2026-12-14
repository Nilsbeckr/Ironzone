// Entwickler-Werkzeug: Sehen die Gegner nur, was auch ein Mensch sehen könnte?
// Rendert aus den Augen des Beobachters und zählt die sichtbaren Bildpunkte des Ziels (mit Laub, Gras, Wänden) – das ist die Wahrheit.
// Verglichen wird mit der Sichtprüfung der KI.  Testkarte öffnen (index.html?test&map=forest&mode=tdm&bots=6), dann:
//   const S = await import('/tools/sichttest.js'), V = await import('/src/ai/vision.js'); S.compare(150, V.rule)
// (ohne Regel wird die alte Sichtprüfung gemessen: S.run(200))
import * as THREE from 'three';
const G = window.G, RES = 128;
const rt = new THREE.WebGLRenderTarget(RES, RES), px = new Uint8Array(RES * RES * 4), cam = new THREE.PerspectiveCamera(10, 1, 0.15, 600);
const MAG = new THREE.MeshBasicMaterial({ color: 0xff00ff, fog: false, toneMapped: false });
const count = () => { let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 250 && px[i + 1] < 5 && px[i + 2] > 250) n++; return n; };

export function start() {
  const P = G.player; G.match.update = () => {}; P.s.damage = () => {}; G.timeScale = 0;
  for (const s of G.soldiers) if (s !== P.s) { s.brain = null; s.alive = false; s.root.visible = false; }
  return G.soldiers.filter((s) => s !== P.s);
}
/** Anteil des Körpers (0…1), der vom Auge aus wirklich zu sehen ist; null, wenn das Ziel gar nicht im Bild liegt */
export function truth(eye, B) {
  const R = G.renderer, S = G.scene, h = B.height(), c = new THREE.Vector3(B.pos.x, B.pos.y + h * 0.5, B.pos.z), d = eye.distanceTo(c);
  cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(c); cam.fov = Math.min(100, 2 * Math.atan(1.25 / d) * 180 / Math.PI); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const gv = B.gun && B.gun.visible; if (B.gun) B.gun.visible = false;
  const sw = []; B.root.traverse((o) => { if (o.isMesh) { sw.push([o, o.material]); o.material = MAG; } });
  const sh = R.shadowMap.enabled, au = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = false;
  const shot = () => { R.setRenderTarget(rt); R.clear(); R.render(S, cam); R.readRenderTargetPixels(rt, 0, 0, RES, RES, px); return count(); };
  const seen = shot(), hid = S.children.filter((o) => o !== B.root && o.visible); for (const o of hid) o.visible = false;
  const full = shot(); for (const o of hid) o.visible = true;
  for (const [o, m] of sw) o.material = m; if (B.gun) B.gun.visible = gv; R.setRenderTarget(null); R.shadowMap.enabled = sh; R.shadowMap.autoUpdate = au;
  return full > 20 ? seen / full : null;
}
/** alte Regel: ein Strahl zum Kopf oder zur Körpermitte genügt */
export function oldRule(eye, e) {
  return G.world.lineClear(eye.x, eye.y, eye.z, e.pos.x, e.pos.y + e.eyeY(), e.pos.z) || G.world.lineClear(eye.x, eye.y, eye.z, e.pos.x, e.pos.y + e.height() * 0.5, e.pos.z);
}
/** Spieler als Beobachter an zufälliger Stelle, ein Gegner 12–120 m entfernt. rule(eye, ziel) → Anteil oder wahr/falsch */
export function pairs(n, rule = oldRule, o = {}) {
  const P = G.player, bots = start(), B = bots[0], b = G.map.bounds, out = [], eye = new THREE.Vector3(), rnd = (a, c) => a + Math.random() * (c - a);
  B.alive = true; let guard = 0;
  while (out.length < n && guard++ < n * 12) {
    const a = G.nav.randomNear(rnd(b.minX, b.maxX) * 0.9, rnd(b.minZ, b.maxZ) * 0.9, 6), w = Math.random() * 6.283, r = rnd(o.min ?? 12, o.max ?? 120), t = G.nav.randomNear(a.x + Math.cos(w) * r, a.z + Math.sin(w) * r, 4);
    if (t.x < b.minX || t.x > b.maxX || t.z < b.minZ || t.z > b.maxZ) continue;
    const d = Math.hypot(t.x - a.x, t.z - a.z), st = o.stance || ['stand', 'stand', 'crouch', 'prone'][Math.floor(Math.random() * 4)];
    P.s.pos.set(a.x, G.world.groundHeight(a.x, a.z, G.world.heightAt(a.x, a.z) + 1), a.z); eye.set(a.x, P.s.pos.y + 1.62, a.z);
    B.spawn(t.x, t.z, Math.atan2(t.x - a.x, t.z - a.z)); B.stance = st; B.root.visible = true; for (let k = 0; k < 40; k++) B.animate(0.05); B.updateHitboxes();
    const says = +rule(eye, B);
    if (o.only === 'seen' && !says) continue;
    G.camera.position.copy(eye); if (G.grass) G.grass.update(); if (G.flora) for (let k = 0; k < 3; k++) G.flora.update(eye, G.time += 1);
    G.scene.updateMatrixWorld(); const v = truth(eye, B); if (v === null) continue; if (o.each) o.each(eye, B, v);
    out.push({ d: Math.round(d), st, says, v: +v.toFixed(3), a: [+a.x.toFixed(1), +a.z.toFixed(1)], t: [+t.x.toFixed(1), +t.z.toFixed(1)] });
  }
  return out;
}
/** Zusammenfassung: wie oft „sieht“ die KI etwas, das im Bild (fast) nicht zu sehen ist – und umgekehrt */
export function run(n = 150, rule = oldRule, o = {}) {
  const L = pairs(n, rule, o), yes = L.filter((x) => x.says > 0), no = L.filter((x) => !(x.says > 0)), pc = (a, b) => (b ? Math.round(100 * a / b) + ' %' : '–');
  return { n: L.length, kiSieht: yes.length, davonUnsichtbar: pc(yes.filter((x) => x.v < 0.02).length, yes.length), davonUnter10: pc(yes.filter((x) => x.v < 0.1).length, yes.length),
    kiSiehtNicht: no.length, obwohlUeber30: pc(no.filter((x) => x.v > 0.3).length, no.length), schlimmste: yes.filter((x) => x.v < 0.02).slice(0, 6) };
}
/** Wer verdeckt das Ziel? Blendet Gruppen einzeln aus und misst neu */
export function blockers(eye, B) {
  const groups = { gras: [], laub: [], staemme: [], welt: [] };
  G.scene.traverse((o) => {
    if (!o.isMesh || !o.visible) return; let p = o; while (p) { if (p === B.root) return; p = p.parent; }
    if (o.isBatchedMesh) groups[o.material.alphaTest > 0 ? 'laub' : 'staemme'].push(o); else if (o.isInstancedMesh && o.material.alphaTest > 0) groups.gras.push(o); else if (o.name !== 'terrain') groups.welt.push(o);
  });
  const v0 = truth(eye, B), out = { v: v0 };
  for (const [k, L] of Object.entries(groups)) { for (const o of L) o.visible = false; out[k] = +(truth(eye, B) - v0).toFixed(2); for (const o of L) o.visible = true; }
  return out;
}
/** Ursachen für Fälle, in denen die KI sieht, obwohl fast nichts zu sehen ist */
export function causes(n = 60, rule = oldRule, o = {}) {
  const sum = { faelle: 0, gras: 0, laub: 0, staemme: 0, welt: 0, gelaende: 0 }, ex = [];
  const L = pairs(n, rule, { ...o, only: 'seen', each: (eye, B, v) => { if (v < 0.05) { const b = blockers(eye, B), k = ['gras', 'laub', 'staemme', 'welt'].reduce((a, c) => (b[c] > b[a] ? c : a), 'gras'); sum.faelle++; sum[b[k] > 0.05 ? k : 'gelaende']++; ex.push({ k, d: Math.round(eye.distanceTo(B.pos)), st: B.stance }); } } });
  return { n: L.length, ...sum, ex: ex.slice(0, 12) };
}
/** Schätzung der KI gegen die gemessenen Bildpunkte: Korrelation und mittlerer wahrer Anteil je Schätzstufe */
export function compare(n, rule, o = {}) {
  const L = pairs(n, rule, o), m = (k) => L.reduce((a, x) => a + x[k], 0) / L.length, ms = m('says'), mv = m('v');
  const cov = L.reduce((a, x) => a + (x.says - ms) * (x.v - mv), 0), ss = L.reduce((a, x) => a + (x.says - ms) ** 2, 0), sv = L.reduce((a, x) => a + (x.v - mv) ** 2, 0);
  const bins = [0, 0.02, 0.1, 0.25, 0.5, 0.75, 1.01].map((lo, i, A) => { if (i === A.length - 1) return null; const B = L.filter((x) => x.says >= lo && x.says < A[i + 1]); return B.length ? `${lo}–${A[i + 1]}: n=${B.length} wahr ${(B.reduce((a, x) => a + x.v, 0) / B.length).toFixed(2)}` : null; }).filter(Boolean);
  return { n: L.length, korrelation: +(cov / Math.sqrt(ss * sv)).toFixed(3), mittelKI: +ms.toFixed(3), mittelWahr: +mv.toFixed(3), bins, ausreisser: L.filter((x) => Math.abs(x.says - x.v) > 0.45).slice(0, 8).map((x) => ({ ...x, says: +x.says.toFixed(2) })) };
}
/** Einen Fall nachstellen: wer verdeckt das Ziel? a, t = [x, z] aus pairs() */
export function replay(a, t, st, rule) {
  const P = G.player, B = G.soldiers.find((s) => s !== P.s), eye = new THREE.Vector3(a[0], G.world.groundHeight(a[0], a[1], G.world.heightAt(a[0], a[1]) + 1) + 1.62, a[1]);
  B.alive = true; B.spawn(t[0], t[1], Math.atan2(t[0] - a[0], t[1] - a[1])); B.stance = st; B.root.visible = true; for (let k = 0; k < 40; k++) B.animate(0.05); B.updateHitboxes();
  G.camera.position.copy(eye); if (G.grass) for (let k = 0; k < 9; k++) G.grass.update(); if (G.flora) for (let k = 0; k < 7; k++) G.flora.update(eye, G.time += 1); G.scene.updateMatrixWorld();
  const v = truth(eye, B), why = []; for (const o of G.scene.children) { if (!o.visible || o === B.root) continue; o.visible = false; const w = truth(eye, B) - v; o.visible = true; if (Math.abs(w) > 0.1) why.push([o.name || o.type, o.material && o.material.name, o.material && o.material.alphaTest, +w.toFixed(2)]); }
  const c = new THREE.Vector3(B.pos.x, B.pos.y + 1, B.pos.z).sub(eye), L = c.length(); c.normalize(); const rc = new THREE.Raycaster(eye, c, 0.15, L), hits = rc.intersectObjects(G.scene.children.filter((o) => o !== B.root), true).slice(0, 4).map((h) => [+h.distance.toFixed(1), h.object.type, h.object.name, h.object.material && h.object.material.color && h.object.material.color.getHexString()]);
  return { v, ki: rule ? +rule(eye, B).toFixed(2) : null, eyeY: +eye.y.toFixed(2), boden: +G.world.heightAt(a[0], a[1]).toFixed(2), why, hits };
}
