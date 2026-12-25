// Entwickler-Werkzeug: Schießhalle prüfen (Karte range). const T = await import('/tools/hallentest.js'); await T.alles()
import { Input } from '../src/core/input.js';
import { to } from './waffenstudio.js';
const G = window.G, F = 140, schritt = (n) => G.debugStep(n, 1 / 60);
export function stelle(x, z, ziel, duck = 0) { const P = G.player, s = P.s; s.pos.set(x, 0, z); if (s.vel) s.vel.set(0, 0, 0); schritt(2); richte(ziel); }
export function richte(ziel) { const P = G.player; for (let i = 0; i < 3; i++) { const e = G.camera.position, dx = ziel[0] - e.x, dy = ziel[1] - e.y, dz = ziel[2] - e.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); P.recoilP = P.recoilY = 0; schritt(1); } }
const taste = (k, n = 2) => { Input.keys.add(k); Input.pressed.add(k); if (k.startsWith('Mouse')) Input.mouse.down[+k.slice(5)] = true; schritt(n); Input.keys.delete(k); if (k.startsWith('Mouse')) Input.mouse.down[+k.slice(5)] = false; };
export function schuesse(n, ziel, pause = 24) { Input.keys.add('Mouse2'); Input.mouse.down[2] = true; schritt(30); for (let i = 0; i < n; i++) { richte(ziel); taste('Mouse0', 1); schritt(pause); } Input.keys.delete('Mouse2'); Input.mouse.down[2] = false; schritt(20); }
const mitte = (b) => [b.x, b.my, b.z];
export async function alles() {
  const R = {}, B = G.map.bahnen, alt = G.timeScale; G.timeScale = 0; G.paused = false; const fertig = () => { G.timeScale = alt; };
  try {
    for (const i of [2, 4, 9]) { const b = B[i]; stelle(b.x, F + 0.25, mitte(b)); schuesse(5, mitte(b)); R['Bahn ' + b.nr] = b.treffer.map((t) => `${t.n}(${(t.u * 100).toFixed(1)}/${(t.v * 100).toFixed(1)})`).join(' ') + ' ' + JSON.stringify(b.mess); }
    // Berührfelder
    const b = B[2]; stelle(b.x - 0.1, F + 0.3, [b.schirm.position.x, 1.3, b.schirm.position.z]); const e = b.schirm.matrixWorld.elements, feld = (i) => [0, 1, 2].map((k) => b.schirm.position.getComponent(k) + e[k] * ((i + 0.5) / 4 - 0.5) * 0.46 + e[4 + k] * (0.5 - 0.9) * 0.325); const use = Input.binds.use[0], stand = () => `${b.i}/${b.art}/${b.treffer.length}`; R.vorher = stand();
    for (const i of [1, 2, 0, 3]) { richte(feld(i)); schritt(2); const h = G.map.hinweis; taste(use, 2); schritt(6); R['Feld ' + i] = h + ' → ' + stand(); }
    schritt(240); R.wagen = b.d.toFixed(2) + ' soll ' + b.dist[b.i];
    // Proben und Fallplatten
    const PX = [-18.9, -17.5, -16.1, -14.7, -13.3, -11.9], Z = G.map.zeugen; for (let i = 0; i < 6; i++) { stelle(PX[i] < -15 ? -15.2 : -11.2, F + 0.25, [PX[i], 1.2, F - 10]); schuesse(3, [PX[i], 1.2, F - 10], 30); } R.zeugen = Z.map((z) => z.treffer.length).join(' ');
    stelle(-9.5, F + 0.25, [G.map.platten.P[0].x, G.map.platten.y, G.map.platten.z]); taste(Input.binds.reload[0], 2); schritt(200); for (const p of G.map.platten.P) schuesse(1, [p.x, G.map.platten.y, G.map.platten.z], 12); R.platten = G.map.platten.P.map((p) => +p.um).join(''); schritt(200); R.wieder = G.map.platten.P.map((p) => +p.um).join('');
  } catch (e) { R.fehler = String(e.stack || e); } fertig(); return R;
}
/** Bilder aus Sicht des Spielers: Bahn beschießen, Anzeige, Proben */
export async function bilder(name) {
  const alt = G.timeScale; G.timeScale = 0; G.paused = false; const c = document.createElement('canvas'), x = c.getContext('2d'), W = 960, H = 540; c.width = W * 2; c.height = H * 2; const nimm = (i) => { G.debugStep(0); const s = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0]; x.drawImage(s, 0, 0, s.width, s.height, (i % 2) * W, (i >> 1) * H, W, H); };
  const B = G.map.bahnen, b = B[4]; stelle(b.x, F + 0.3, mitte(b)); schuesse(6, mitte(b)); schritt(20); richte([b.x - 0.3, 1.38, F - 1]); schritt(20); nimm(0); richte([b.schirm.position.x, 1.3, b.schirm.position.z]); schritt(10); nimm(1);
  Input.keys.add('Mouse2'); Input.mouse.down[2] = true; schritt(40); richte(mitte(b)); schritt(4); nimm(2); Input.keys.delete('Mouse2'); Input.mouse.down[2] = false; stelle(-18.9, F + 0.25, [-18.2, 1.0, F - 10]); schuesse(4, [-18.9, 1.2, F - 10]); schuesse(4, [-17.5, 1.2, F - 10]); schritt(20); G.player.s.pos.z = F - 7; richte([-18.2, 1.0, F - 10]); schritt(4); nimm(3); G.timeScale = alt; return to(name, c);
}
