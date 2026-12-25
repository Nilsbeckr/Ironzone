// Entwickler-Werkzeug: Lichtraum einer Karte in Gebäuden berechnen (map.innen.raster), Ergebnis = assets/licht/<karte>.bin
//   index.html?test&map=range&mode=range   (Karte läuft)
//   const L = await import('/tools/lichtbacken.js'); L.starte({ runden: 4 }); L.stand();  … wenn fertig: await L.sende('range.bin')
// An jedem Rasterpunkt fotografiert die Grafikkarte den Raum in sechs Richtungen (Szene des Spiels, ohne Spiegelungen und Schattenlicht). Daraus wird das
// mittlere Licht und seine Hauptrichtung. Runde 1 sieht nur die Lampen, jede weitere Runde auch das Licht, das Wände und Boden in der vorigen zurückwarfen.
import * as THREE from 'three';
import { lichtNeu } from '../src/world/lichtraum.js';
const G = window.G, N = 40, SP = 8, ZE = 40, W = N * 6 * SP, H = N * ZE;
const TAB = new Float32Array(65536); for (let i = 0; i < 65536; i++) TAB[i] = THREE.DataUtils.fromHalfFloat(i);
let S = null; export const stand = () => S && { runde: S.runde, von: S.runden, punkt: S.p, punkte: S.orte.length, fertig: S.fertig, sek: Math.round((performance.now() - S.t0) / 1000), fehler: S.fehler };
export const daten = () => S;
const pause = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
export async function starte({ runden = 4, raeume = G.map.innen.raeume } = {}) {
  const Q = G.map.innen.raster, n = [0, 1, 2].map((k) => Math.max(2, Math.round((Q.max[k] - Q.min[k]) / Q.schritt[k]) + 1)), schritt = [0, 1, 2].map((k) => (Q.max[k] - Q.min[k]) / (n[k] - 1)), R = G.renderer, sc = G.scene;
  const orte = [], da = new Uint8Array(n[0] * n[1] * n[2]); for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) { const p = [Q.min[0] + x * schritt[0], Q.min[1] + y * schritt[1], Q.min[2] + z * schritt[2]]; if (raeume.some((r) => p[0] > r[0] && p[0] < r[1] && p[1] < r[2] && p[2] > r[3] && p[2] < r[4])) { const i = (z * n[1] + y) * n[0] + x; da[i] = 1; orte.push([i, ...p]); } }
  S = { n, schritt, orte, da, runde: 0, runden, p: 0, t0: performance.now(), F: new Float32Array(da.length * 6), falte: Q.falte, min: Q.min }; const s = S;
  // Szene vorbereiten: Spieler aus, Nahformen aus, keine Spiegelungen, Lampen des Spiels aus
  G.paused = true; const spieler = G.player.s.root.visible, uI = sc.environmentIntensity; G.player.s.root.visible = false; sc.environmentIntensity = 0; sc.updateMatrixWorld(true); const auto = sc.matrixWorldAutoUpdate; sc.matrixWorldAutoUpdate = false; R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = false;
  sc.traverse((o) => { if (o.userData.back) o.material.color.multiplyScalar(o.userData.back); });   // Lampen leuchten in der Rechnung stärker, als sie im Bild blenden
  if (G.req) G.req.update = () => {};
  if (G.req) for (const r of G.req.liste) if (r.da) { G.req.netz.setVisibleAt(r.id, true); G.req.netz.setGeometryIdAt(r.id, r.A.id[1]); }
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: true }); rt.scissorTest = true; const cam = [[1, 0, 0, 0, 1, 0], [-1, 0, 0, 0, 1, 0], [0, 1, 0, 0, 0, 1], [0, -1, 0, 0, 0, -1], [0, 0, 1, 0, 1, 0], [0, 0, -1, 0, 1, 0]].map((d) => { const c = new THREE.PerspectiveCamera(90, 1, G.map.innen.sonne ? 0.05 : 0.02, G.map.innen.sonne ? 1500 : 90); c.up.set(d[3], d[4], d[5]); c.lookAt(d[0], d[1], d[2]); c.updateMatrixWorld(); return c; });
  // Richtung und Raumwinkel je Bildpunkt
  const D = new Float32Array(6 * N * N * 4), v = new THREE.Vector3(); let ges = 0; for (let f = 0; f < 6; f++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = (i + 0.5) / N * 2 - 1, b = (j + 0.5) / N * 2 - 1, w = 1 / (1 + a * a + b * b) ** 1.5; v.set(a, b, -1).normalize().applyQuaternion(cam[f].quaternion); const o = ((f * N + j) * N + i) * 4; D[o] = v.x; D[o + 1] = v.y; D[o + 2] = v.z; D[o + 3] = w; ges += w; }
  const buf = new Uint16Array(W * H * 4), halb = THREE.DataUtils.toHalfFloat, d = new Uint16Array(da.length * 6), B = SP * ZE; lichtNeu(sc, { n, min: Q.min, schritt, falte: [0, 0], mittel: 1, d });
  const alt = R.toneMapping; R.toneMapping = THREE.NoToneMapping; const tm = R.autoClear; R.autoClear = true; const cc = new THREE.Color(); R.getClearColor(cc); const ca = R.getClearAlpha(); R.setClearColor(0, 1);
  try {
    for (s.runde = 1; s.runde <= runden; s.runde++) {
      for (s.p = 0; s.p < orte.length; s.p += B) {
        const m = Math.min(B, orte.length - s.p); let t = performance.now();
        for (let q = 0; q < m; q++) { const o = orte[s.p + q], x0 = (q % SP) * N * 6, y0 = Math.floor(q / SP) * N; for (let f = 0; f < 6; f++) { const c = cam[f]; c.position.set(o[1], o[2], o[3]); c.updateMatrixWorld(); rt.viewport.set(x0 + f * N, y0, N, N); rt.scissor.copy(rt.viewport); R.setRenderTarget(rt); R.render(sc, c); } if (performance.now() - t > 30) { await pause(); t = performance.now(); } }
        R.readRenderTargetPixels(rt, 0, 0, W, H, buf);
        for (let q = 0; q < m; q++) { const o = orte[s.p + q], x0 = (q % SP) * N * 6, y0 = Math.floor(q / SP) * N; let r = 0, g = 0, b = 0, x = 0, y = 0, z = 0; for (let f = 0; f < 6; f++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = ((y0 + j) * W + x0 + f * N + i) * 4, e = ((f * N + j) * N + i) * 4, w = D[e + 3], R1 = TAB[buf[k]] * w, G1 = TAB[buf[k + 1]] * w, B1 = TAB[buf[k + 2]] * w, l = R1 * 0.2126 + G1 * 0.7152 + B1 * 0.0722; r += R1; g += G1; b += B1; x += l * D[e]; y += l * D[e + 1]; z += l * D[e + 2]; }
          const l = Math.max(1e-6, r * 0.2126 + g * 0.7152 + b * 0.0722), O = o[0] * 6; s.F[O] = r / ges; s.F[O + 1] = g / ges; s.F[O + 2] = b / ges; s.F[O + 3] = x / l; s.F[O + 4] = y / l; s.F[O + 5] = z / l; }
        await pause();
      }
      // Punkte in Wänden: Mittel der Nachbarn, damit beim Überblenden kein Dunkel hereinzieht
      const F = s.F.slice(), voll = da.slice(); for (let k = 0; k < 4; k++) { const neu = []; for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) { const i = (z * n[1] + y) * n[0] + x; if (voll[i]) continue; const A = [0, 0, 0, 0, 0, 0]; let c = 0; for (const [a, b, e] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const X = x + a, Y = y + b, Z = z + e; if (X < 0 || Y < 0 || Z < 0 || X >= n[0] || Y >= n[1] || Z >= n[2]) continue; const j = (Z * n[1] + Y) * n[0] + X; if (!voll[j]) continue; c++; for (let q = 0; q < 6; q++) A[q] += F[j * 6 + q]; } if (c) neu.push([i, A.map((q) => q / c)]); } for (const [i, A] of neu) { voll[i] = 1; F.set(A, i * 6); } }
      for (let i = 0; i < d.length; i++) d[i] = halb(F[i]); const a = G.map.innen.auge, I = [0, 1, 2].map((k) => Math.max(0, Math.min(n[k] - 1, Math.round((a[k] - Q.min[k]) / schritt[k])))), O = ((I[2] * n[1] + I[1]) * n[0] + I[0]) * 6; s.mittel = F[O] * 0.2126 + F[O + 1] * 0.7152 + F[O + 2] * 0.0722; s.d = d;
      lichtNeu(sc, { n, min: Q.min, schritt, falte: Q.falte, mittel: s.mittel, d });
    }
    s.fertig = true;
  } catch (e) { s.fehler = String(e.stack || e); }
  sc.traverse((o) => { if (o.userData.back) o.material.color.multiplyScalar(1 / o.userData.back); });
  R.setRenderTarget(null); R.toneMapping = alt; R.autoClear = tm; R.setClearColor(cc, ca); rt.dispose(); sc.matrixWorldAutoUpdate = auto; sc.environmentIntensity = uI; G.player.s.root.visible = spieler; G.paused = false; return stand();
}
/** Helligkeit festlegen: das gesamte Licht ist proportional zu den Lampen, also genügt ein Faktor (ziel = mittleres Licht am Punkt map.innen.auge) */
export function helligkeit(ziel) { const k = ziel / S.mittel, h = THREE.DataUtils.toHalfFloat; for (let i = 0; i < S.d.length; i++) if (i % 6 < 3) S.d[i] = h(TAB[S.d[i]] * k); S.mittel = ziel; lichtNeu(G.scene, { n: S.n, min: S.min, schritt: S.schritt, falte: S.falte, mittel: ziel, d: S.d }); return k; }
export async function sende(name) { const s = S, b = new ArrayBuffer(64 + s.d.byteLength), k = new Float32Array(b, 0, 16); k.set([...s.n, ...s.min, ...s.schritt, ...s.falte, s.mittel]); new Uint16Array(b, 64).set(s.d); const r = await fetch('http://127.0.0.1:8799/' + name, { method: 'POST', body: b }); return r.status; }
