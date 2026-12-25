import * as THREE from 'three';
import { AMMO } from '../src/combat/ballistics.js';
import { ROCKETS, explodeWarhead } from '../src/combat/rockets.js';
import { blick } from './kartenstudio.js';
import { to } from './waffenstudio.js';
// Schweben Einschusslöcher oder Blutflecken in der Luft? Schießt an vielen Stellen der Karte wild um sich, verspritzt Blut und prüft jeden Fleck mit der Grafikkarte:
// Eine kleine Kamera schaut senkrecht auf den Fleck; liegt hinter seinen sichtbaren Bildpunkten im Abstand von 2,5 cm keine gezeichnete Oberfläche, schwebt er.
//   const F = await import('/tools/fleckentest.js'); await F.lauf({ orte: 8, schuss: 40, blut: 6 })   → Zusammenfassung;   await F.bilder('x.jpg', 6) zeigt die schlimmsten Stellen
const G = window.G, R = () => G.renderer, canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
const N = 32, rt = () => (rt.t || (rt.t = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }))), buf = new Uint8Array(N * N * 4), buf2 = new Uint8Array(N * N * 4);
const tiefe = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), n = new THREE.Vector3();
export let liste = [];
function meshes() { const E = G.effects; return [['Loch', E.dMesh], ['Abplatzung', E.d2Mesh], ['Blut', E.gore.sMesh]]; }
/** alle Flecken im Umkreis r um (x, z) prüfen */
export function pruefe(x, z, r = 40, max = 400) {
  const ren = R(), sc = G.scene, M = meshes(), flecken = new Set(M.map((v) => v[1])), aus = [], lachen = G.effects.gore.pools.map((o) => o.m);
  sc.traverse((o) => { if (!o.isMesh && !o.isPoints && !o.isLine && !o.isSprite) return; const t = o.material; if (flecken.has(o) || (t && !Array.isArray(t) && (t.transparent || t.alphaTest > 0) && t.customProgramCacheKey() !== 'glas-v1')) { if (o.visible) { o.visible = false; aus.push(o); } } });
  for (const o of G.soldiers) if (o.root.visible) { o.root.visible = false; aus.push(o.root); }
  const alt = { rt: ren.getRenderTarget(), au: ren.shadowMap.autoUpdate, tm: ren.toneMapping, bg: sc.background, ov: sc.overrideMaterial, fog: sc.fog, cc: ren.getClearColor(new THREE.Color()), ca: ren.getClearAlpha() }, res = [];
  ren.shadowMap.autoUpdate = false; ren.shadowMap.needsUpdate = false; sc.background = null; ren.toneMapping = THREE.NoToneMapping; ren.setClearColor(0xffffff, 1);
  for (const o of G.req.liste) if (o.da && !o.nah && Math.hypot(o.x - x, o.z - z) < r + o.rad) { o.nah = true; G.req.netz.setGeometryIdAt(o.id, o.A.id[0]); }
  for (const w of G.req.lose) { w.hi.visible = true; w.lo.visible = false; }   // Nahform zeigen, wie der Spieler sie dort sähe
  let k = 0; for (const [art, me] of M) for (let i = 0; i < me.count && k < max; i++) {
    me.getMatrixAt(i, m); m.decompose(p, q, s); if (s.x < 1e-4 || s.y < 1e-4 || Math.hypot(p.x - x, p.z - z) > r) continue; k++;
    const h = Math.max(s.x, s.y) / 2; n.set(0, 0, 1).applyQuaternion(q); cam.left = cam.bottom = -h; cam.right = cam.top = h; cam.far = 0.6; cam.updateProjectionMatrix(); cam.position.copy(p).addScaledVector(n, 0.3); cam.quaternion.copy(q); cam.updateMatrixWorld(true);
    sc.overrideMaterial = tiefe; ren.setRenderTarget(rt()); ren.clear(); ren.render(sc, cam); ren.readRenderTargetPixels(rt(), 0, 0, N, N, buf);
    sc.overrideMaterial = null; const kids = sc.children; me.visible = true; const auch = aus.filter((o) => o !== me); const versteckt = []; for (const c of kids) if (c.visible && c !== me && !c.isLight) { c.visible = false; versteckt.push(c); } const eigen = me.count, off = me.material.depthTest;
    me.material.depthTest = false; ren.setClearColor(0x000000, 0); ren.clear(); ren.render(sc, cam); ren.readRenderTargetPixels(rt(), 0, 0, N, N, buf2); ren.setClearColor(0xffffff, 1); me.material.depthTest = off; for (const c of versteckt) c.visible = true; me.visible = false;
    let voll = 0, luft = 0; for (let j = 0; j < N * N; j++) { if (buf2[j * 4 + 3] < 60) continue; voll++; const d = (buf[j * 4] / 255 + buf[j * 4 + 1] / 255 / 256 + buf[j * 4 + 2] / 255 / 65536) * 0.6; if (d > 0.325) luft++; }
    if (voll) res.push({ art, i, x: p.x, y: p.y, z: p.z, n: n.toArray(), h, f: luft / voll, cm2: luft * (2 * h / N) ** 2 * 1e4, own: (art === 'Loch' ? G.effects.dOwn : art === 'Abplatzung' ? G.effects.d2Own : G.effects.gore.own || [])[i] });
  }
  sc.overrideMaterial = alt.ov; sc.background = alt.bg; ren.toneMapping = alt.tm; ren.shadowMap.autoUpdate = alt.au; ren.setClearColor(alt.cc, alt.ca); ren.setRenderTarget(alt.rt); for (const o of aus) o.visible = true;
  return res;
}
const W0 = { dep: 1200, rest: 300, through: true, jcm: 50, dia: 0.008, rIn: 0.004, rOut: 0.02, level: 3, rifle: true, p: 4, E: 1500, zone: 'torso' };
export function salve(x, z, schuss, blut, cals = ['556', '762', '9mm', 'slug', '127'].filter((c) => AMMO[c])) {
  const y = G.world.groundHeight(x, z, G.terrain.heightAt(x, z) + 1) + 1.4, D = new THREE.Vector3();
  for (let i = 0; i < schuss; i++) { D.set(Math.random() - 0.5, (Math.random() - 0.55) * 0.5, Math.random() - 0.5).normalize(); G.ballistics.spawn(G.player.s, x, y, z, D.x, D.y, D.z, 700, AMMO[cals[i % cals.length]], { weapon: 'Test' }); }
  for (let i = 0; i < blut; i++) { const a = i / blut * 6.28 + Math.random(), e = new THREE.Vector3(x + Math.cos(a) * 0.4, y - Math.random() * 0.5, z + Math.sin(a) * 0.4); D.set(Math.cos(a), (Math.random() - 0.6) * 0.4, Math.sin(a)).normalize(); G.effects.gore.hit(e, e.clone().addScaledVector(D, 0.2), D, i % 2 ? W0 : { ...W0, zone: 'head', dep: 2600 }); }
}
export async function lauf({ orte = 6, schuss = 40, blut = 6, sprengen = false, um = null, r = 45, cals } = {}) {
  liste = []; G.effects.clear(); G.player.s.damage = () => {}; const t0 = performance.now(); let ges = 0;
  for (let o = 0; o < orte; o++) {
    const b = G.map.bounds || { minX: -60, maxX: 60, minZ: -60, maxZ: 60 }, c = um ? { x: um[0] + (Math.random() - 0.5) * 6, z: um[1] + (Math.random() - 0.5) * 6 } : G.nav.randomNear ? G.nav.randomNear((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2, Math.min(b.maxX - b.minX, b.maxZ - b.minZ) * 0.45) : { x: 0, z: 0 };
    G.effects.clear(); G.player.s.pos.set(c.x, G.world.groundHeight(c.x, c.z, G.terrain.heightAt(c.x, c.z) + 1), c.z); salve(c.x, c.z, schuss, blut, cals); for (let i = 0; i < 50; i++) G.debugStep(i % 10 ? 1 : 1); 
    if (sprengen) { raketen(c); for (let i = 0; i < 90; i++) G.debugStep(1); }
    const pp = G.paused; G.paused = true; blick([c.x, c.z, 1.6], [c.x + 5, c.z, 1.6]); G.debugStep(0); const e = pruefe(c.x, c.z, r); G.paused = pp; ges += e.length; for (const f of e) if (f.f > 0.04 && f.cm2 > 0.3) liste.push({ ...f, ort: [c.x, c.z] }); if (performance.now() - t0 > 36000) break;
  }
  liste.sort((a, b) => b.cm2 - a.cm2); const j = {}; for (const f of liste) { const c = f.own && (f.own.tag || f.own.kind || (f.own.type === undefined ? '' : ['Prisma', 'Zylinder', 'Netz'][f.own.type])), k = f.art + (c ? '/' + c : ''); (j[k] || (j[k] = [0, 0]))[0]++; j[k][1] = Math.round(j[k][1] + f.cm2); }
  return { karte: G.map.id || G.map.name, geprueft: ges, schweben: liste.length, prozent: +(liste.length / ges * 100).toFixed(2), arten: j, s: Math.round((performance.now() - t0) / 1000) };
}
/** fünf Raketen im Umkreis: zerlegt Wände, Kisten, Autos, Bäume, auf denen schon Löcher und Blut sitzen */
export function raketen(c) {
  for (let i = 0; i < 5; i++) { const a = i * 1.3 + Math.random(), d = 2 + Math.random() * 7, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; explodeWarhead(x, G.world.groundHeight(x, z, G.terrain.heightAt(x, z) + 2) + 0.3, z, G.player.s, ROCKETS.rpg); for (let k = 0; k < 12; k++) G.debugStep(1); }
}
/** Blut und Schüsse auf Gegenstände aus der Nähe fotografieren: arten = Namen aus modelle.js */
export async function nah(name, arten, { cols = 3, W = 760, H = 480, dist = 2.6, schuss = 6, cal = '762' } = {}) {
  const out = document.createElement('canvas'), x = out.getContext('2d'), src = canvas(), L = []; for (const a of arten) { const r = G.req.liste.find((q) => q.art.startsWith(a) && q.da && !L.includes(q)); if (r) L.push(r); } out.width = W * cols; out.height = H * Math.ceil(L.length / cols); G.player.s.damage = () => {}; let ms = 0, n = 0, mx = 0;
  for (const [i, r] of L.entries()) {
    G.effects.clear(); let best = null; for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, d = dist + r.rad * 0.7, px = r.x + Math.cos(a) * d, pz = r.z + Math.sin(a) * d, y = Math.max(r.y + 0.9, G.terrain.heightAt(px, pz) + 1.4), h = G.world.raycast(px, y, pz, -Math.cos(a), (r.y + Math.min(0.6, r.rad * 0.4) - y) / d, -Math.sin(a), d + 1, 'bullet'); if (h && Math.hypot(h.x - r.x, h.z - r.z) < r.rad * 1.1 && (!best || Math.hypot(h.nx * Math.cos(a) + h.nz * Math.sin(a)) > best.g)) best = { g: Math.abs(h.nx * Math.cos(a) + h.nz * Math.sin(a)), px, y, pz, x: h.x, hy: h.y, z: h.z }; }
    if (!best) continue; const D = new THREE.Vector3(best.x - best.px, best.hy - best.y, best.z - best.pz).normalize(), e = new THREE.Vector3(best.x, best.hy, best.z).addScaledVector(D, -0.7); G.player.s.pos.set(best.px + 6, best.y - 1.4, best.pz + 6);
    const t0 = performance.now(); G.effects.gore.hit(e.clone().addScaledVector(D, -0.25), e, D, { ...W0, zone: 'head', dep: 2600 }); let mt = 0; for (let k = 0; k < 40; k++) { const t1 = performance.now(); G.effects.gore.update(1 / 60); mt = Math.max(mt, performance.now() - t1); } mx = Math.max(mx, mt); ms += performance.now() - t0; n++;
    for (let k = 0; k < schuss; k++) { const q = D.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.4)).normalize(); G.ballistics.spawn(G.player.s, best.px, best.y, best.pz, q.x, q.y, q.z, 700, AMMO[cal], { weapon: 'Test' }); }
    for (let k = 0; k < 110; k++) G.debugStep(1); if (!r.nah) { r.nah = true; G.req.netz.setGeometryIdAt(r.id, r.A.id[0]); } const pp = G.paused; G.paused = true; const s = new THREE.Vector3(-D.z, 0, D.x); blick([best.x - D.x * 1.5 + s.x * 0.8, best.z - D.z * 1.5 + s.z * 0.8, 0, best.hy + 0.5], [best.x, best.z, 0, best.hy], 60); G.debugStep(0); x.drawImage(src, (i % cols) * W, Math.floor(i / cols) * H, W, H); x.fillStyle = '#fff'; x.font = '18px sans-serif'; x.fillText(r.art, (i % cols) * W + 8, Math.floor(i / cols) * H + 22); G.paused = pp;
  }
  await to(name, out); return { ms: +(ms / n).toFixed(2), maxBild: +mx.toFixed(2), n };
}
/** die auffälligsten Stellen als Bilder, je einmal schräg von vorn */
export async function bilder(name, k = 6, { ab = 0, cols = 3, W = 640, H = 420 } = {}) {
  const out = document.createElement('canvas'), x = out.getContext('2d'), src = canvas(), L = liste.filter((f, i) => liste.findIndex((g) => Math.hypot(g.x - f.x, g.y - f.y, g.z - f.z) < 0.5) === i).slice(ab, ab + k); out.width = W * cols; out.height = H * Math.ceil(L.length / cols); const pp = G.paused; G.paused = true;
  L.forEach((f, i) => { const N3 = new THREE.Vector3(...f.n), t = new THREE.Vector3(0, 1, 0).cross(N3); if (t.lengthSq() < 0.01) t.set(1, 0, 0); t.normalize(); const c = new THREE.Vector3(f.x, f.y, f.z).addScaledVector(N3, 0.55 + f.h * 1.6).addScaledVector(t, 0.7 + f.h * 1.2); if (Math.abs(f.n[1]) < 0.5) c.y += 0.25; else c.y += 0.3; blick([c.x, c.z, 0, c.y], [f.x, f.z, 0, f.y], 55); x.drawImage(src, (i % cols) * W, Math.floor(i / cols) * H, W, H); x.fillStyle = '#fff'; x.font = '18px sans-serif'; x.fillText(`${f.art} ${f.cm2.toFixed(1)} cm² ${(f.f * 100).toFixed(0)} %`, (i % cols) * W + 8, Math.floor(i / cols) * H + 22); });
  G.paused = pp; await to(name, out); return L.map((f) => [f.art, +f.x.toFixed(1), +f.y.toFixed(1), +f.z.toFixed(1), f.n.map((v) => +v.toFixed(2)).join('/')]);
}
