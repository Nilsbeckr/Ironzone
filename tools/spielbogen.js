// Entwickler-Werkzeug: Kontaktbogen aus dem laufenden Spiel (Ego-Ansicht), auch bei verborgenem Fenster.  index.html?test&map=village&mode=tdm&bots=1, dann:
//   const S = await import('/tools/spielbogen.js'); S.ads(['ak','mp'])            – Blick durch Kimme und Korn
//   S.hip([...])                                                                    – Hüftanschlag
//   S.figur(['ak','mp'], -2.2)                                                      – Bot im Anschlag von außen (Blickwinkel in rad)
//   S.reload('ak')                                                                  – Nachladen in neun Schritten
const G = window.G;
export function sheet(L, fn, W = 400, H = 300, cols = 3) {
  const src = [...document.querySelectorAll('canvas')].filter((c) => c.id !== 'spielbogen').sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * cols; c.height = H * Math.ceil(L.length / cols);
  L.forEach((l, i) => {
    const t = String(fn(l, i) ?? l), k = Math.max(W / src.width, H / src.height), w = W / k, h = H / k, X = (i % cols) * W, Y = Math.floor(i / cols) * H;
    x.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, X, Y, W, H);
    x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 3; x.font = '18px sans-serif'; x.strokeText(t, X + 8, Y + 20); x.fillText(t, X + 8, Y + 20);
  });
  document.getElementById('spielbogen')?.remove(); c.id = 'spielbogen'; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#222;z-index:99999'; document.body.append(c);
  return [c.width, c.height];
}
/** Bots anhalten, Spieler unverwundbar, Spiel laufen lassen */
export function calm() { for (const s of G.soldiers) if (s !== G.player.s) s.brain = null; G.paused = false; G.player.s.damage = () => {}; }
const give = (id, aim) => { G.debugGive(id); G.player.adsToggle = aim; G.debugStep(80); };
export const ads = (L) => (calm(), sheet(L, (id) => give(id, true)));
export const hip = (L) => (calm(), sheet(L, (id) => give(id, false)));
export function reload(id, n = 9) {
  calm(); give(id, false); const w = G.player.s.weapon; w.mag = Math.max(1, w.mag - 5); w.startReload(); const T = w.reloadTotal;
  return sheet([...Array(n).keys()], (i) => { if (i) G.debugStep(Math.round(T / n * 60)); return `${id} ${(i / n * T).toFixed(1)} s`; });
}
/** Ein Bot im Anschlag, von außen */
export function figur(L, ang = -2.2, dist = 1.25) {
  calm(); const P = G.player, s = G.soldiers.find((x) => x !== P.s), c = G.camera, up = P.update;
  return sheet(L, (id) => {
    s.alive = true; s.root.visible = true; const x = P.s.pos.x + 3, z = P.s.pos.z - 6; s.pos.set(x, G.terrain.heightAt(x, z), z); s.vel.set(0, 0, 0); s.yaw = s.pitch = 0;
    s.weapons[0] = new P.s.weapons[0].constructor(id); s.wi = -1; s.setWeapon(0); s.drawT = 0;
    for (let i = 0; i < 80; i++) { s.ads = true; G.time += 1 / 60; s.update(1 / 60); s.animate(1 / 60); }
    s.updateHitboxes();
    P.update = () => { const h = s.pos.clone(); h.y += 1.35; c.position.set(h.x + Math.sin(ang) * dist, h.y + 0.12, h.z + Math.cos(ang) * dist); c.lookAt(h.x, h.y, h.z - 0.35); c.fov = 40; c.updateProjectionMatrix(); c.updateMatrixWorld(); P.vm.root.visible = false; };
    G.debugStep(2); P.update = up; P.vm.root.visible = true;
  });
}
