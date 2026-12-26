// Entwickler-Werkzeug: Bilder der Karten, Gegenstände und Figuren aus dem laufenden Spiel (index.html?test&map=…&bots=0).
//   const K = await import('/tools/kartenstudio.js');
//   await K.sicht('dorf.jpg', [[[x, z, Höhe über Boden], [x, z, Höhe über Boden], Bildwinkel?], …])   – Standort, Blickpunkt
//   await K.finde('auto.jpg', 'car', 3)                       – Gegenstände einer Trefferart aus der Nähe (tag der Kollider)
//   await K.figuren('figur.jpg', [[look, band, tone, brille], …], Ansicht)   – Soldaten im Studiolicht
// Die Bilder gehen an einen Empfänger auf 127.0.0.1:8799 (siehe waffenstudio.js).
import * as THREE from 'three';
import { platzhalter } from '../src/core/schatten.js';
import { to } from './waffenstudio.js';
const G = window.G;
const canvas = () => [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
export function blick(p, q, fov = 62) {
  const T = (v) => new THREE.Vector3(v[0], (v[3] ?? G.world.groundHeight(v[0], v[1], G.terrain.heightAt(v[0], v[1]) + (v[4] ?? 0.5))) + v[2], v[1]);
  G.player.vmRoot.visible = false; const c = G.camera; c.position.copy(T(p)); c.fov = fov; c.updateProjectionMatrix(); c.lookAt(T(q)); c.updateMatrixWorld(); if (G.req) { G.req.n = 0; G.req.update(c.position, fov); } if (G.flora) { G.flora.lodN = 0; G.flora.update(c.position, G.time); } if (G.streu) G.streu.update(c.position); if (G.grass?.update) for (let i = 0; i < (G.grass.lazy ? 16 : 1); i++) G.grass.update(); G.frame = 0; G.debugStep(0); G.frame = 0; G.debugStep(0);
}
export async function sicht(name, list, W = 1200, H = 675, cols = 2) {
  const src = canvas(), out = document.createElement('canvas'), x = out.getContext('2d'); cols = Math.min(cols, list.length); out.width = W * cols; out.height = H * Math.ceil(list.length / cols); const p0 = G.paused; G.paused = true;
  list.forEach(([p, q, f], i) => {
    blick(p, q, f); const k = Math.max(W / src.width, H / src.height), w = W / k, h = H / k;
    x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, (i % cols) * W, Math.floor(i / cols) * H, W, H);
  });
  G.paused = p0; G.player.vmRoot.visible = true; return to(name, out);
}
/** Standorte aus einem Rundflug: n Blicke rund um (x, z) im Abstand r und in Höhe h auf Höhe hz */
export const rund = (x, z, r, h, n = 4, hz = 1, a0 = 0.6, f) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * Math.PI * 2; return [[x + Math.cos(a) * r, z + Math.sin(a) * r, h], [x, z, hz], f]; });

let R = null, ENV = null;
/** Eine Szene (Group) im Studiolicht. view = Blickrichtung zur Mitte, box = [Mitte x,y,z, halbe Höhe] */
export function studio(obj, view, box, W = 700, H = 1000) {
  if (!R) { R = platzhalter(new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })); R.setPixelRatio(1); R.toneMapping = THREE.AgXToneMapping; R.toneMappingExposure = 1.25; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; ENV = new THREE.PMREMGenerator(R).fromEquirectangular(himmel()).texture; }
  R.setSize(W, H, false); R.setClearColor(0x8a8d90, 1);
  const s = new THREE.Scene(); s.environment = ENV; s.environmentIntensity = 0.75; s.add(obj);
  const l = new THREE.DirectionalLight(0xfff3e0, 3.2); l.position.set(box[0] - 2.2, box[1] + 3.4, box[2] - 2.6); l.target.position.set(box[0], box[1], box[2]); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); const e = box[3] * 1.8; Object.assign(l.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 0.1, far: 14 }); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.004; s.add(l, l.target);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(12, 40), new THREE.MeshStandardMaterial({ color: 0x77787a, roughness: 1 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; s.add(fl);
  const c = new THREE.PerspectiveCamera(20, W / H, 0.05, 60), d = new THREE.Vector3(...view).normalize(); c.position.set(box[0], box[1], box[2]).addScaledVector(d, box[3] / Math.tan(10 * Math.PI / 180)); c.lookAt(box[0], box[1], box[2]);
  obj.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); R.render(s, c); s.remove(obj); return R.domElement;
}
function himmel() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#9fc0e6'); g.addColorStop(0.48, '#e8eef2'); g.addColorStop(0.52, '#7c776c'); g.addColorStop(1, '#4c4840'); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  const s = x.createRadialGradient(150, 60, 4, 150, 60, 60); s.addColorStop(0, '#fff'); s.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = s; x.fillRect(0, 0, 512, 256); const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Soldaten aus dem Spiel im Studio: ein echter Bot in seiner Haltung (Waffe, Pose), views = Liste von Blickrichtungen */
export async function soldat(name, views = [[0, 0.1, -1], [-1, 0.1, -0.35], [0, 0.15, 1], [0.7, 0.25, -0.9]], box = [0, 0.93, 0, 0.98], o = {}) {
  const s = o.s || G.soldiers.find((q) => q !== G.player.s && q.alive), W = o.W || 620, H = o.H || 1000, out = document.createElement('canvas'), x = out.getContext('2d'); out.width = W * views.length; out.height = H;
  const root = s.root, par = root.parent, p = root.position.clone(), ry = root.rotation.y, vis = root.visible; if (s.bb && o.einzeln) s.bb.block('studio');
  const l0 = s.lod; s.lodM.forEach((m) => { if (m.userData.lod) m.geometry = m.userData.lod[o.lod ? 1 : 0]; }); s.bb.setLod(o.lod || 0);
  root.position.set(0, 0, 0); root.rotation.y = 0; root.visible = true; root.updateMatrixWorld(true); if (s.wounds.active) s.wounds.update(0, true);
  views.forEach((v, i) => x.drawImage(studio(root, v, box, W, H), i * W, 0));
  if (s.bb && o.einzeln) s.bb.unblock('studio'); par.add(root); root.position.copy(p); root.rotation.y = ry; root.visible = vis; root.updateMatrixWorld(true); s.lod = -1; return to(name, out);
}
/** Ein Modell aus world/modelle.js im Studio: M.auto('limousine') usw. teile = Liste wie in bauen() */
export async function modell(name, teile, views, box, o = {}) {
  const { bauen } = await import('/src/world/modelle.js'), W = o.W || 900, H = o.H || 600, cols = o.cols || 2, g = teile.length ? bauen('studio' + Math.random(), teile, !!o.fern) : bauen(o.key, teile, !!o.fern).clone(), n = g.attributes.color.array, t = g.attributes.tint.array, s = g.attributes.surf.array, c = new THREE.Color(o.farbe ?? 0x6d1f1c);
  const grp = new THREE.Group(), out = document.createElement('canvas'), x = out.getContext('2d'); out.width = W * cols; out.height = H * Math.ceil(views.length / cols);
  for (let i = 0; i < t.length; i++) if (t[i]) { n[i * 3] *= c.r; n[i * 3 + 1] *= c.g; n[i * 3 + 2] *= c.b; }
  const by = [[], [], []], I = g.index.array; for (let i = 0; i < I.length; i += 3) by[s[I[i]] === 19 ? 1 : s[I[i]] === 16 || s[I[i]] === 21 ? 2 : 0].push(I[i], I[i + 1], I[i + 2]);
  const M = [[0.85, 0], [0.28, 0.95], [0.25, 0.1]]; by.forEach((q, k) => { if (!q.length) return; const e = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'color']) e.setAttribute(a, g.attributes[a]); e.setIndex(q); grp.add(new THREE.Mesh(e, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: M[k][0], metalness: M[k][1] }))); });
  if (o.scheiben) for (const P of o.scheiben) { const v = P.map((p) => new THREE.Vector3(...p)), q = []; for (let i = 1; i < v.length - 1; i++) q.push(v[0], v[i], v[i + 1]); const e = new THREE.BufferGeometry().setFromPoints(q); e.computeVertexNormals(); grp.add(new THREE.Mesh(e, new THREE.MeshPhysicalMaterial({ color: 0x0c1413, transparent: true, opacity: 0.34, roughness: 0.02, side: THREE.DoubleSide }))); }
  views.forEach((v, i) => x.drawImage(studio(grp, v[0] instanceof Array ? v[0] : v, v[0] instanceof Array ? v[1] : box, W, H), (i % cols) * W, Math.floor(i / cols) * H)); if (name === '-') fang = out; else await to(name, out); return I.length / 3;
}
/** Übersicht: mehrere Modelle nebeneinander, je eine Ansicht. liste = [[name, farbe, [cx, cy, cz, halbe Höhe], ansicht?], …] */
export async function uebersicht(datei, liste, cols = 4, W = 480, H = 400) {
  const { modell: md } = await import('/src/world/modelle.js'), out = document.createElement('canvas'), x = out.getContext('2d'), T = []; out.width = W * cols; out.height = H * Math.ceil(liste.length / cols);
  for (let i = 0; i < liste.length; i++) { const [n, c, b, v] = liste[i]; fang = null; T.push([n, await modell('-', md(n).teile, [v || [0.8, 0.35, 1]], b, { farbe: c ?? 0xffffff, W, H, cols: 1, key: n })]); x.drawImage(fang, (i % cols) * W, Math.floor(i / cols) * H); } await to(datei, out); return T;
}
let fang = null;

/** Rundgang in Augenhöhe: an jedem Eroberungspunkt und an beiden Basen je ein Blick (für den Vergleich der Karten) */
export async function rundgang(name, extra = []) {
  const M = G.map, L = []; for (const p of M.points || []) { const w = Math.atan2(-p.x, -p.z) + 0.5, d = (p.r || 10) * 1.6; const x = p.x + Math.sin(w) * d, z = p.z + Math.cos(w) * d; L.push([[x, z, 1.9], [p.x, p.z, 1.3], 70]); }
  for (const b of M.bases || []) L.push([[b.x * 0.86, b.z * 0.86 + 6, 1.9], [b.x, b.z, 1.2], 70]); return sicht(name, [...L, ...extra], 900, 506, 3);
}

/** Schautafel der Möbel (moebel.js) in einem eigenen kleinen Studio: Namen, Dreiecke nah/fern */
export async function moebel(name, arten, { W = 480, H = 400, cols = 5, winkel = 0.6, hoch = 0.35, fern = false, farbe = 0xffffff, zoom = 1 } = {}) {
  const { MOEBEL } = await import('/src/world/moebel.js'), { modell, bauen } = await import('/src/world/modelle.js'), { applySurface } = await import('/src/world/surface.js');
  const L = arten || Object.keys(MOEBEL), out = document.createElement('canvas'), x = out.getContext('2d'); out.width = W * cols; out.height = H * Math.ceil(L.length / cols); const Z = {}, p0 = G.paused; G.paused = true; const S = G.scene, alt = S.children.map((c) => [c, c.visible]);
  const o = new THREE.Vector3(G.camera.position.x, 300, G.camera.position.z), mat = applySurface(new THREE.MeshStandardMaterial({ vertexColors: true }), 'attr'); for (const c of S.children) if (!c.isLight && !c.isCamera) c.visible = false; const boden = new THREE.Mesh(new THREE.CircleGeometry(12, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8c8c88, roughness: 0.95 })); boden.position.copy(o); boden.receiveShadow = true; S.add(boden);
  G.player.vmRoot.visible = false; const c = G.camera, src = canvas();
  for (let i = 0; i < L.length; i++) { const a = MOEBEL[L[i]](), g = [bauen(a.art, modell(a.art).teile, false), bauen(a.art, modell(a.art).teile, true)]; Z[L[i]] = g.map((q) => q.index.count / 3); const q = g[fern ? 1 : 0].clone(), n = q.attributes.position.count; const C = q.attributes.color, T = q.attributes.tint, f = new THREE.Color(farbe); for (let k = 0; k < n; k++) if (T.getX(k) > 0) C.setXYZ(k, C.getX(k) * f.r, C.getY(k) * f.g, C.getZ(k) * f.b); q.setAttribute('surfYaw', new THREE.BufferAttribute(new Float32Array(n), 1)); q.computeBoundingBox(); const m = new THREE.Mesh(q, mat); m.position.copy(o); m.position.y += Math.max(0, -q.boundingBox.min.y); m.castShadow = m.receiveShadow = true; S.add(m); const B = q.boundingBox, mid = B.getCenter(new THREE.Vector3()).add(m.position), r = B.getSize(new THREE.Vector3()).length() / 2;
    c.fov = 32; c.updateProjectionMatrix(); const d = r / Math.sin(16 * Math.PI / 180) * 1.02 / zoom; c.position.set(mid.x + Math.sin(winkel) * Math.cos(hoch) * d, mid.y + Math.sin(hoch) * d, mid.z + Math.cos(winkel) * Math.cos(hoch) * d); c.lookAt(mid); c.updateMatrixWorld(); G.debugStep(0); const sw = Math.min(src.width, src.height * W / H), sh = sw * H / W; x.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, (i % cols) * W, Math.floor(i / cols) * H, W, H); x.fillStyle = '#fff'; x.font = '15px sans-serif'; x.fillText(L[i] + ' ' + Z[L[i]].join('/'), (i % cols) * W + 8, Math.floor(i / cols) * H + 20); S.remove(m); q.dispose(); }
  S.remove(boden); for (const [q, v] of alt) q.visible = v; G.player.vmRoot.visible = true; G.paused = p0; await to(name, out); return Z;
}
/** Blicke in die Häuser: aus einer Raumecke in jedes n-te Haus */
export async function innen(name, n = 9, ab = 0, filter = null) {
  const L = G.map.builder.haeuser.filter((h) => (filter ? filter(h) : !h.doorW)).slice(ab, ab + n), B = [];
  for (const h of L) { const c = Math.cos(h.yaw), s = Math.sin(h.yaw), p = (x, z) => [h.cx + x * c + z * s, h.cz - x * s + z * c], y = h.y0 + 0.12 + 1.7, a = h.ix ?? h.w / 2 - 0.3, g = (q, hh) => [q[0], q[1], 0, y + hh]; B.push([g(p(-h.w / 2 + 0.55, h.d / 2 - 0.6), 0.1), g(p(a - 0.3, -h.d / 2 + 0.5), -0.75), 82]); if (h.ix !== null) B.push([g(p(h.w / 2 - 0.55, h.d / 2 - 0.6), 0.1), g(p(h.ix + 0.4, -h.d / 2 + 0.5), -0.75), 82]); }
  return sicht(name, B, 760, 460, 4);
}
