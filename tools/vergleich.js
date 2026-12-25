// Entwickler-Werkzeug: legt das Originalfoto (Wikimedia) und das eigene 3D-Modell im gleichen Maßstab übereinander.
// Aufruf im Browser: index.html?vergleich  (oder per Konsole: (await import('/tools/vergleich.js')).gallery())
import * as THREE from 'three';
import { platzhalter } from '../src/core/schatten.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildGunModel } from '../src/combat/guns/index.js';
import { WEAPONS } from '../src/combat/weapons.js';

// file = Wikimedia-Datei, flip = Mündung zeigt im Foto nach links, crop = Ausschnitt [x0,y0,x1,y1] (0..1), len = Originallänge (m)
export const REFS = {
  sturmgewehr: { file: 'PEO_M4_Carbine_RAS_M68_CCO.png', flip: false, len: 0.838, name: 'M4A1', level: [0.03, 0.16] },
  ak: { file: 'AKM_automatkarbin_Ryssland_-_7,62x39mm_-_Armémuseum_bothsides_noBG.png', flip: false, crop: [0, 0, 1, 0.5], len: 0.88, name: 'AKM', amin: 200 },
  bullpup: { file: 'Steyr-AUG-A3-SF.webp', flip: true, len: 0.79, name: 'Steyr AUG' },
  mp: { file: 'H&K MP5 silhouette.svg', flip: true, len: 0.55, name: 'MP5A3' },
  mg: { file: 'PEO_M249_Para_ACOG.jpg', flip: false, len: 0.914, name: 'M249 Para', level: [0.045, 0.11] },
  kampfgewehr: { file: 'Heckler_&_Koch_G3_Kunststoffschaft_Display_noBG.png', flip: false, crop: [0, 0, 1, 0.5], len: 1.025, name: 'G3A3', amin: 200 },
  dmr: { file: 'PEO_M110_SASS_Profile.jpg', flip: false, len: 1.181, name: 'M110 SASS', level: [0.03, 0.2] },
  sniper: { file: 'AWM-338-white.jpg', flip: false, len: 1.27, name: 'AWM .338', level: [0.12, 0.4] },
  amr: { file: 'Barrett-M82A1-Independence-Day-2017-IZE-048-white.jpg', flip: true, len: 1.448, name: 'Barrett M82A1', level: [0.15, 0.42] },
  schrot: { file: 'Remington 870.png', flip: true, len: 1.0, name: 'Remington 870 (Silhouette)' },
  pistole: { file: 'Glock 17 MOD 45154998 (Transparent).png', flip: false, len: 0.202, name: 'Glock 17', amin: 160, crop: [0.01, 0.01, 0.99, 0.99] },
  revolver: { file: 'Smith and Wesson 686.jpg', flip: false, len: 0.241, name: 'S&W 686', tol: 228 },
};

function loadImage(url) {
  return new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = url; });
}
/** Begrenzungsrahmen der Waffe im Foto (Hintergrund = transparent oder fast weiß) */
function bbox(ctx, w, h, bgTol = 232) {
  const d = ctx.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4;
    const bg = d[k + 3] < 25 || (d[k] > bgTol && d[k + 1] > bgTol && d[k + 2] > bgTol);
    if (!bg) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return [x0, y0, x1, y1];
}

let R = null;
function renderModel(id) {
  const W = 1600, H = 600;
  if (!R) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    R = platzhalter(new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true }));
    R.setPixelRatio(1); R.setSize(W, H, false); R.toneMapping = THREE.NeutralToneMapping; R.setClearColor(0, 0);
  }
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1)); const l = new THREE.DirectionalLight(0xffffff, 2.2); l.position.set(1, 3, 2); scene.add(l);
  const g = buildGunModel(WEAPONS[id].model, true); g.rotation.y = -Math.PI / 2; scene.add(g);
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g), s = new THREE.Vector3(), c = new THREE.Vector3(); b.getSize(s); b.getCenter(c);
  const cam = new THREE.OrthographicCamera(c.x - s.x / 2, c.x + s.x / 2, c.y + s.x / 2 * H / W, c.y - s.x / 2 * H / W, -10, 10);
  cam.position.set(0, 0, 5); R.render(scene, cam);
  return { canvas: R.domElement, length: s.x, height: s.y };
}

/** Ein Vergleichsbild: oben Foto, darüber das Modell halbtransparent; Kontur rot */
export async function overlay(id, width = 1000) {
  const ref = REFS[id];
  // direkte Bild-URL (upload.wikimedia.org erlaubt CORS) über die Commons-API ermitteln
  const api = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url&iiurlwidth=1400&titles=File:' + encodeURIComponent(ref.file);
  const j = await (await fetch(api)).json();
  const info = Object.values(j.query.pages)[0].imageinfo[0];
  const img = await loadImage(info.thumburl || info.url);
  const c0 = document.createElement('canvas'); c0.width = img.width; c0.height = img.height;
  const x0c = c0.getContext('2d', { willReadFrequently: true }); x0c.drawImage(img, 0, 0);
  let [cx0, cy0, cx1, cy1] = ref.crop ? ref.crop.map((v, i) => Math.round(v * (i % 2 ? img.height : img.width))) : [0, 0, img.width, img.height];
  const sub = x0c.getImageData(cx0, cy0, cx1 - cx0, cy1 - cy0);
  const c1 = document.createElement('canvas'); c1.width = cx1 - cx0; c1.height = cy1 - cy0; const x1c = c1.getContext('2d', { willReadFrequently: true }); x1c.putImageData(sub, 0, 0);
  const [bx0, by0, bx1, by1] = bbox(x1c, c1.width, c1.height);
  const m = renderModel(id);
  const mc = m.canvas, mctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  mctx.canvas.width = mc.width; mctx.canvas.height = mc.height; mctx.drawImage(mc, 0, 0);
  const [mx0, my0, mx1, my1] = bbox(mctx, mc.width, mc.height, 300);
  const scale = width / (bx1 - bx0), mScale = width / (mx1 - mx0);
  const hRef = (by1 - by0) * scale, hMod = (my1 - my0) * mScale;
  const out = document.createElement('canvas'); out.width = width + 20; out.height = Math.max(hRef, hMod) + 60;
  const o = out.getContext('2d');
  o.fillStyle = '#fff'; o.fillRect(0, 0, out.width, out.height);
  o.save();
  if (ref.flip) { o.translate(out.width, 0); o.scale(-1, 1); }
  o.drawImage(c1, bx0, by0, bx1 - bx0, by1 - by0, 10, 40, width, hRef);
  o.restore();
  // Modell (unten bündig mit dem Foto ausgerichtet an der Laufachse ist nicht bekannt -> oben bündig)
  o.globalAlpha = 0.55; o.drawImage(mc, mx0, my0, mx1 - mx0, my1 - my0, 10, 40 + (hRef - hMod) * 0.5, width, hMod); o.globalAlpha = 1;
  o.fillStyle = '#111'; o.font = 'bold 18px sans-serif';
  o.fillText(`${WEAPONS[id].name} ↔ ${ref.name} · Modell ${(m.length).toFixed(3)} m / Original ${ref.len} m · Höhe Modell ${(m.height * 1000).toFixed(0)} mm`, 10, 24);
  return out;
}

export async function gallery(ids = Object.keys(REFS), width = 620) {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#ddd;overflow:auto;display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:6px';
  document.body.appendChild(d);
  for (const id of ids) { try { const c = await overlay(id, width); c.style.width = '100%'; d.appendChild(c); } catch (e) { const p = document.createElement('p'); p.textContent = id + ': ' + e; d.appendChild(p); } }
  return d;
}

// ---------------------------------------------------------------- Umriss-Vermessung
// Liefert pro 2,5-mm-Spalte (Abstand von der Mündung) die senkrechten Abschnitte der Waffe in Metern relativ zur Laufachse.
export async function trace(id, step = 0.0025, rot = 0) {
  const ref = REFS[id];
  if (ref.level && !rot) { // Neigung aus der Oberkante eines zylindrischen Teils (Lauf/Dämpfer) bestimmen, dann gedreht neu vermessen
    const t0 = await trace(id, step, 1e-9), pts = t0.cols.filter((c) => c.d >= ref.level[0] && c.d <= ref.level[1] && c.r.length).map((c) => [c.d, c.r[0][0]]);
    const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
    const slope = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
    return trace(id, step, (ref.flip ? 1 : -1) * Math.atan(slope) * 180 / Math.PI);
  }
  const api = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url&iiurlwidth=2000&titles=File:' + encodeURIComponent(ref.file);
  const j = await (await fetch(api)).json();
  const info = Object.values(j.query.pages)[0].imageinfo[0];
  let img = await loadImage(info.thumburl || info.url);
  if (ref.crop) { // erst zuschneiden (vor dem Drehen)
    const [a0, b0, a1, b1] = ref.crop.map((v, i) => Math.round(v * (i % 2 ? img.height : img.width)));
    const cc = document.createElement('canvas'); cc.width = a1 - a0; cc.height = b1 - b0; cc.getContext('2d').drawImage(img, -a0, -b0); img = cc;
  }
  if (rot) { // schräg fotografierte Waffe waagerecht drehen
    const r = rot * Math.PI / 180, W2 = Math.ceil(Math.abs(img.width * Math.cos(r)) + Math.abs(img.height * Math.sin(r))), H2 = Math.ceil(Math.abs(img.width * Math.sin(r)) + Math.abs(img.height * Math.cos(r)));
    const cc = document.createElement('canvas'); cc.width = W2; cc.height = H2; const g = cc.getContext('2d');
    if (!(ref.amin > 25) && !/png|svg/i.test(ref.file)) { g.fillStyle = '#fff'; g.fillRect(0, 0, W2, H2); }
    g.translate(W2 / 2, H2 / 2); g.rotate(r); g.drawImage(img, -img.width / 2, -img.height / 2); img = cc;
  }
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  const [cx0, cy0, cx1, cy1] = [0, 0, img.width, img.height];
  const W = cx1 - cx0, H = cy1 - cy0, data = x.getImageData(cx0, cy0, W, H).data;
  const tol = ref.tol || 232, amin = ref.amin || 25;
  // Schatten ausblenden: halbtransparente Pixel (freigestellte PNGs) und sehr helle, ungesättigte Pixel (weißer Hintergrund)
  const isGun = (px, py) => { const k = (py * W + px) * 4; return !(data[k + 3] < amin || (data[k] > tol && data[k + 1] > tol && data[k + 2] > tol)); };
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) if (isGun(px, py)) { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
  const pxPerM = (x1 - x0) / ref.len;
  const col = (d) => Math.round(ref.flip ? x0 + d * pxPerM : x1 - d * pxPerM); // Abstand von der Mündung -> Pixelspalte
  const runsAt = (px) => {
    const out = []; let s = -1;
    for (let py = y0; py <= y1 + 1; py++) { const g = py <= y1 && isGun(px, py); if (g && s < 0) s = py; if (!g && s >= 0) { if (py - s >= 2) out.push([s, py - 1]); s = -1; } }
    return out;
  };
  // Laufachse: Mitte des obersten Abschnitts in den ersten 1,5 % (Mündung)
  const cs = [];
  for (let d = ref.boreD0 ?? 0.004; d < (ref.boreD1 ?? ref.len * 0.015); d += 0.001) { const r = runsAt(col(d)); if (r.length) cs.push((r[0][0] + r[0][1]) / 2); }
  cs.sort((a, b) => a - b);
  const boreY = cs.length ? cs[cs.length >> 1] : (y0 + y1) / 2;
  const cols = [];
  for (let d = 0; d <= ref.len + 1e-6; d += step) {
    const r = runsAt(col(d)).map(([a, b]) => [+((boreY - a) / pxPerM).toFixed(4), +((boreY - b) / pxPerM).toFixed(4)]);
    cols.push({ d: +d.toFixed(4), r });
  }
  return { id, len: ref.len, pxPerM, cols, img: c, crop: [cx0, cy0], x0, x1, boreY, flip: ref.flip, rot };
}

/** Ramer-Douglas-Peucker */
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  let dmax = 0, idx = 0; const [a, b] = [pts[0], pts[pts.length - 1]];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
  for (let i = 1; i < pts.length - 1; i++) { const p = pts[i]; const d = Math.abs((b[1] - a[1]) * p[0] - (b[0] - a[0]) * p[1] + b[0] * a[1] - b[1] * a[0]) / L; if (d > dmax) { dmax = d; idx = i; } }
  if (dmax > eps) return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)];
  return [a, b];
}

/** Teil-Umriss: Spalten d0..d1 (ab Mündung), pro Spalte Abschnitte im Höhenband [lo, hi] (relativ zur Laufachse) vereinigt.
 *  Ausgabe in Modellkoordinaten: z = muzzleZ + d, y = boreY + h. */
export function part(tr, d0, d1, lo, hi, muzzleZ, boreY, eps = 0.0012, pick = 'all') {
  const top = [], bot = [];
  for (const c of tr.cols) {
    if (c.d < d0 || c.d > d1) continue;
    let t = -Infinity, b = Infinity;
    const runs = c.r.filter(([rt, rb]) => Math.min(rt, hi) > Math.max(rb, lo));
    const use = pick === 'low' ? runs.slice(-1) : pick === 'high' ? runs.slice(0, 1) : runs;
    for (const [rt, rb] of use) { const a = Math.min(rt, hi), z = Math.max(rb, lo); t = Math.max(t, a); b = Math.min(b, z); }
    if (t > b) { top.push([+(muzzleZ + c.d).toFixed(4), +(boreY + t).toFixed(4)]); bot.push([+(muzzleZ + c.d).toFixed(4), +(boreY + b).toFixed(4)]); }
  }
  if (top.length < 2) return null;
  return [...rdp(top, eps), ...rdp(bot.reverse(), eps)];
}

/** Visualisierung des vermessenen Umrisses mit Raster (5 cm in Länge, 1 cm in der Höhe) */
export function drawTrace(tr, scale = 1100) {
  const c = document.createElement('canvas'); const hMax = 0.2, hMin = -0.3;
  c.width = tr.len * scale + 60; c.height = (hMax - hMin) * scale + 40;
  const o = c.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, c.width, c.height);
  const X = (d) => 30 + d * scale, Y = (h) => 20 + (hMax - h) * scale;
  o.strokeStyle = '#ddd'; o.lineWidth = 1;
  for (let d = 0; d <= tr.len; d += 0.01) { o.beginPath(); o.moveTo(X(d), Y(hMax)); o.lineTo(X(d), Y(hMin)); o.strokeStyle = Math.round(d * 100) % 5 === 0 ? '#999' : '#eee'; o.stroke(); }
  for (let h = hMin; h <= hMax; h += 0.01) { o.beginPath(); o.moveTo(X(0), Y(h)); o.lineTo(X(tr.len), Y(h)); o.strokeStyle = Math.abs(h) < 1e-6 ? '#e33' : '#eee'; o.stroke(); }
  o.fillStyle = 'rgba(20,20,20,.8)';
  for (const col of tr.cols) for (const [t, b] of col.r) o.fillRect(X(col.d), Y(t), Math.max(1, 0.0025 * scale), (t - b) * scale);
  o.fillStyle = '#c00'; o.font = '12px sans-serif';
  for (let d = 0; d <= tr.len + 1e-6; d += 0.05) o.fillText((d * 100).toFixed(0), X(d) - 6, c.height - 4);
  for (let h = -0.3; h <= 0.2 + 1e-6; h += 0.05) o.fillText((h * 100).toFixed(0), 2, Y(h) + 4);
  return c;
}

/** Kontrolle: Foto (Mündung links) mit gemessener Kontur (rot) und Laufachse; d0..d1 Abstand ab Mündung (m) */
export function check(tr, d0 = 0, d1 = tr.len, W = 1260, hTop = 0.1, hBot = -0.22) {
  const sc = W / (d1 - d0), out = document.createElement('canvas'); out.width = W; out.height = Math.round((hTop - hBot) * sc);
  const o = out.getContext('2d'); o.fillStyle = '#fff'; o.fillRect(0, 0, W, out.height);
  const ppm = tr.pxPerM, srcW = (d1 - d0) * ppm, sx = tr.flip ? tr.x0 + d0 * ppm : tr.x1 - d1 * ppm;
  o.save(); if (!tr.flip) { o.translate(W, 0); o.scale(-1, 1); }
  o.drawImage(tr.img, tr.crop[0] + sx, tr.crop[1] + tr.boreY - hTop * ppm, srcW, (hTop - hBot) * ppm, 0, 0, W, out.height);
  o.restore();
  const X = (d) => (d - d0) * sc, Y = (h) => (hTop - h) * sc;
  o.lineWidth = 1;
  for (let d = Math.ceil(d0 * 100) / 100; d <= d1 + 1e-6; d += 0.01) { o.strokeStyle = Math.round(d * 100) % 5 ? 'rgba(0,120,255,.12)' : 'rgba(0,120,255,.45)'; o.beginPath(); o.moveTo(X(d), 0); o.lineTo(X(d), out.height); o.stroke(); }
  for (let h = Math.ceil(hBot * 100) / 100; h <= hTop + 1e-6; h += 0.01) { o.strokeStyle = Math.abs(h) < 1e-6 ? 'rgba(0,160,0,.9)' : (Math.round(h * 100) % 5 ? 'rgba(0,120,255,.12)' : 'rgba(0,120,255,.45)'); o.beginPath(); o.moveTo(0, Y(h)); o.lineTo(W, Y(h)); o.stroke(); }
  o.fillStyle = 'rgba(230,0,0,.9)';
  for (const c of tr.cols) { if (c.d < d0 || c.d > d1) continue; for (const [t, b] of c.r) { o.fillRect(X(c.d), Y(t) - 1, 2, 2); o.fillRect(X(c.d), Y(b) - 1, 2, 2); } }
  o.fillStyle = '#05a'; o.font = '12px sans-serif';
  for (let d = Math.ceil(d0 * 20) / 20; d <= d1 + 1e-6; d += 0.05) o.fillText((d * 100).toFixed(0), X(d) + 2, out.height - 3);
  for (let h = Math.ceil(hBot * 20) / 20; h <= hTop + 1e-6; h += 0.05) o.fillText((h * 100).toFixed(0), 2, Y(h) - 2);
  return out;
}

/** Studioansicht eines Modells: view = 'side' | 'fp' (schräg von hinten oben rechts) | 'top' | 'rear' | 'front34' */
let R2 = null;
export function studio(id, view = 'fp', W = 1260, H = 700, zoom = 1, att = null) {
  if (!R2) { const c = document.createElement('canvas'); R2 = platzhalter(new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true })); R2.setPixelRatio(1); R2.toneMapping = THREE.NeutralToneMapping; }
  R2.setSize(W, H, false); R2.setClearColor(0xb8bec6, 1);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(R2); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xdfe8f5, 0x3a3328, 0.8)); const l = new THREE.DirectionalLight(0xfff4e0, 2.4); l.position.set(1.5, 3, 1); scene.add(l);
  const g = buildGunModel(WEAPONS[id].model, true, true, att); scene.add(g); g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g), c = new THREE.Vector3(), s = new THREE.Vector3(); b.getCenter(c); b.getSize(s);
  const L = Math.max(s.x, s.y, s.z) / zoom;
  const cam = new THREE.PerspectiveCamera(view === 'side' ? 20 : 35, W / H, 0.005, 20);
  const dirs = { side: [1, 0, 0], fp: [0.55, 0.42, 1], top: [0, 1, 0.0001], rear: [0.12, 0.08, 1], front34: [0.7, 0.35, -0.8] };
  const d = new THREE.Vector3(...dirs[view]).normalize();
  const tf = Math.tan(cam.fov * Math.PI / 360), asp = W / H;
  const fit = view === 'side' || view === 'top' ? Math.max((L * 0.54) / (tf * asp), (s.y * 0.6) / tf) : (L * 0.5) / (tf * Math.min(asp, 1.6));
  const dist = view === 'rear' ? fit * 0.6 : fit;
  cam.position.copy(c).addScaledVector(d, dist); cam.lookAt(c);
  R2.render(scene, cam);
  return R2.domElement;
}

/** Modell-Seitenansicht (orthografisch, Mündung links, Laufachse waagerecht) mit der gemessenen Fotokontur (rot) darüber.
 *  Ausrichtung über Mündung und Laufachse des Modells (userData.muzzle). */
export function outline(tr, W = 1270, hTop = 0.14, hBot = -0.25) {
  if (!R2) { const c = document.createElement('canvas'); R2 = platzhalter(new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true })); R2.setPixelRatio(1); R2.toneMapping = THREE.NeutralToneMapping; }
  const len = tr.len, sc = W / (len + 0.04), H = Math.round((hTop - hBot) * sc);
  R2.setSize(W, H, false); R2.setClearColor(0xffffff, 1);
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(R2); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1)); const l = new THREE.DirectionalLight(0xffffff, 2); l.position.set(-1, 2, 1); scene.add(l);
  const g = buildGunModel(WEAPONS[tr.id].model, true); scene.add(g); g.updateMatrixWorld(true);
  const m = g.userData.muzzle.getWorldPosition(new THREE.Vector3());
  const cam = new THREE.OrthographicCamera(-0.02, len + 0.02, hTop, hBot, -5, 5);
  cam.position.set(-1, m.y, m.z); cam.up.set(0, 1, 0); cam.lookAt(0, m.y, m.z);
  // Kamera schaut von links (-x): Bildschirm-rechts = +z, also Mündung (min z) links
  cam.left = -0.02; cam.right = len + 0.02; cam.updateProjectionMatrix();
  R2.render(scene, cam);
  const out = document.createElement('canvas'); out.width = W; out.height = H; const o = out.getContext('2d');
  o.drawImage(R2.domElement, 0, 0);
  const X = (d) => (d + 0.02) * sc, Y = (h) => (hTop - h) * sc;
  o.strokeStyle = 'rgba(0,120,255,.25)'; for (let d = 0; d <= len; d += 0.05) { o.beginPath(); o.moveTo(X(d), 0); o.lineTo(X(d), H); o.stroke(); }
  for (let h = Math.ceil(hBot * 20) / 20; h <= hTop; h += 0.05) { o.beginPath(); o.moveTo(0, Y(h)); o.lineTo(W, Y(h)); o.stroke(); }
  o.fillStyle = 'rgba(230,0,0,.85)';
  for (const c of tr.cols) for (const [t, b] of c.r) { o.fillRect(X(c.d) - 1, Y(t) - 1, 2, 2); o.fillRect(X(c.d) - 1, Y(b) - 1, 2, 2); }
  o.fillStyle = '#05a'; o.font = '12px sans-serif';
  for (let d = 0; d <= len + 1e-6; d += 0.1) o.fillText((d * 100).toFixed(0), X(d) + 2, H - 3);
  return out;
}

/** Prüft alle Meshes eines Modells auf "innen nach außen" (negatives Volumen) und einzelne umgeklappte Seitenflächen.
 *  Rückgabe pro Waffe: { tris, inverted: [Geometrietyp, Größe], flipped } */
export function flipCheck(ids = Object.keys(WEAPONS)) {
  const out = {}, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), ctr = new THREE.Vector3(), m3 = new THREE.Vector3();
  for (const id of ids) {
    const W = WEAPONS[id]; if (!W) continue;
    const g = buildGunModel(W.model, true, false); let tris = 0, flipped = 0; const inverted = [];
    g.traverse((m) => {
      if (!m.isMesh) return;
      const geo = m.geometry, p = geo.attributes.position, idx = geo.index; geo.computeBoundingBox(); geo.boundingBox.getCenter(ctr);
      const ext = geo.boundingBox.max.clone().sub(geo.boundingBox.min), T = idx ? idx.count / 3 : p.count / 3;
      let vol = 0, f = 0;
      for (let t = 0; t < T; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        a.fromBufferAttribute(p, i0).sub(ctr); b.fromBufferAttribute(p, i1).sub(ctr); c.fromBufferAttribute(p, i2).sub(ctr);
        vol += a.dot(b.clone().cross(c)) / 6;
        n.subVectors(b, a).cross(c.clone().sub(a)); if (n.lengthSq() < 1e-16) continue; n.normalize();
        m3.copy(a).add(b).add(c).divideScalar(3);
        if (Math.abs(n.x) > 0.9 && Math.abs(m3.x / (ext.x || 1)) > 0.35 && Math.sign(m3.x) !== Math.sign(n.x)) f++;
      }
      tris += T;
      if (vol < -1e-12 && geo.type !== 'PlaneGeometry') inverted.push([geo.type, [ext.x, ext.y, ext.z].map((v) => +v.toFixed(3)), m.parent?.name || '']);
      else flipped += f;
    });
    out[id] = { tris, inverted, flipped };
  }
  return out;
}
