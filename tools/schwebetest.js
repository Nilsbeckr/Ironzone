// Entwicklerwerkzeug: findet schwebende Objekte auf einer Karte.
// Gebrauch im Browser (Menü offen, noch keine Runde gestartet):
//   const S = await import('/tools/schwebetest.js'); S.arm(); document.getElementById('btn-quick').click();
//   … nach dem Laden: await S.report()
// Geprüft werden alle Bauteile des Kartenbaukastens, alle Kollisionskörper und die übrigen Szenenobjekte (ohne Soldaten,
// Instanzen und Aufnehmbares). Ein Teil gilt als getragen, wenn seine Unterkante den Boden berührt oder ein anderes Teil
// darunter bzw. seitlich bis an die Unterkante reicht oder es von oben hält – jeweils nur, wenn dieses selbst getragen ist\n// (Tragketten vom Boden aus; Achsenquader, 3 cm seitliches Spiel, 6 cm Höhenspiel).
import * as THREE from 'three';
import { G } from '../src/core/context.js';
import { Builder } from '../src/world/builder.js';

export function arm() {
  Error.stackTraceLimit = 40;
  if (!Builder.prototype.__schwebe) {
    const orig = Builder.prototype.add;
    Builder.prototype.__schwebe = true;
    Builder.prototype.add = function (geom, ...a) {
      const g = orig.call(this, geom, ...a);
      if (G.partLog) {
        const st = (new Error().stack || '').split('\n').slice(2, 16).map((l) => l.trim().replace(/^at /, '').replace(/\(?https?:\/\/[^/]+\/src\//, '').replace(/\)$/, ''))
          .filter((l) => !/^(Builder\.(add|box|_place|cyl)|Object\.box|put|bar) /.test(l)).slice(0, 3).join(' < ');
        G.partLog.push({ min: g.boundingBox.min.clone(), max: g.boundingBox.max.clone(), st });
      }
      return g;
    };
  }
  G.partLog = [];
}

/** Tragketten vom Boden aus: getragen ist, was den Boden berührt, im Wasser schwimmt oder an etwas Getragenem anliegt –
 *  darunter/seitlich bis an die Unterkante reichend, oder von oben an der Oberkante hängend (Seile, Lampen). Rest = schwebend. */
function floating(L, T, tolY = 0.06) {
  const cell = 4, grid = new Map(), key = (i, j) => i + ',' + j, out = [], e = 0.03, wl = G.map.waterLevel;
  L.forEach((b, idx) => { for (let i = Math.floor(b.min.x / cell); i <= Math.floor(b.max.x / cell); i++) for (let j = Math.floor(b.min.z / cell); j <= Math.floor(b.max.z / cell); j++) { const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(idx); } });
  const ok = new Uint8Array(L.length), gaps = new Float32Array(L.length);
  const queue = [];
  L.forEach((b, idx) => {
    let gmax = -1e9;
    for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) gmax = Math.max(gmax, T.heightAt(b.min.x + (b.max.x - b.min.x) * (0.1 + 0.4 * u), b.min.z + (b.max.z - b.min.z) * (0.1 + 0.4 * v)));
    gaps[idx] = b.min.y - gmax;
    if (b.min.y <= gmax + 0.05 || (wl != null && gmax < wl && b.min.y <= wl + 0.3)) { ok[idx] = 1; queue.push(idx); }
  });
  // vom Getragenen aus weiterreichen
  while (queue.length) {
    const c = L[queue.pop()], seen = new Set();
    for (let i = Math.floor(c.min.x / cell); i <= Math.floor(c.max.x / cell); i++) for (let j = Math.floor(c.min.z / cell); j <= Math.floor(c.max.z / cell); j++) for (const q of grid.get(key(i, j)) || []) {
      if (ok[q] || seen.has(q)) continue; seen.add(q); const b = L[q];
      if (c.max.x < b.min.x - e || c.min.x > b.max.x + e || c.max.z < b.min.z - e || c.min.z > b.max.z + e) continue;
      const below = c.min.y < b.min.y + 0.02 && c.max.y > b.min.y - tolY;       // trägt von unten oder seitlich
      const above = c.min.y < b.max.y + tolY && c.max.y > b.max.y - 0.02 && c.min.y > b.min.y;   // hält von oben
      if (below || above) { ok[q] = 1; queue.push(q); }
    }
  }
  L.forEach((b, idx) => {
    if (!b.test || ok[idx]) return;
    out.push({ gap: +gaps[idx].toFixed(2), x: +((b.min.x + b.max.x) / 2).toFixed(1), y: +b.min.y.toFixed(2), z: +((b.min.z + b.max.z) / 2).toFixed(1), size: [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].map((v) => +v.toFixed(2)), st: b.st });
  });
  return out;
}

export function collect() {
  const L = (G.partLog || []).map((p) => ({ ...p, test: true }));
  for (const c of G.world.colliders) if (!c.leaf && !c.dead) L.push({ min: { x: c.minX, y: c.minY, z: c.minZ }, max: { x: c.maxX, y: c.maxY, z: c.maxZ }, st: `Kollider ${['Prisma', 'Zylinder', 'Form'][c.type]} ${c.tag || ''}`, test: true });
  // übrige Szenenobjekte
  const skip = new Set();
  for (const s of G.soldiers) for (const k in s) { const v = s[k]; if (v && v.isObject3D && !v.isScene) skip.add(v); }
  if (G.pickups) for (const k in G.pickups) { const v = G.pickups[k]; if (v && v.isObject3D && !v.isScene) skip.add(v); }
  G.scene.updateMatrixWorld(true);
  const bb = new THREE.Box3();
  const walk = (o, sk) => {
    const s2 = sk || skip.has(o) || o.visible === false;   // Unsichtbares (Vorlagen, ausgeblendete Detailstufen) zählt nicht
    if (o.isMesh && !o.isInstancedMesh && !o.geometry.isInstancedBufferGeometry && !s2) {   // Partikel/Instanzen setzt der Shader
      bb.setFromObject(o); const sx = bb.max.x - bb.min.x, sz = bb.max.z - bb.min.z;
      if (isFinite(sx) && sx < 40 && sz < 40) { let path = [], p = o; while (p && p !== G.scene) { path.push(p.name || p.type); p = p.parent; } L.push({ min: bb.min.clone(), max: bb.max.clone(), st: 'Szene ' + path.slice(0, 3).join('<'), test: true }); }
    }
    for (const c of o.children) walk(c, s2);
  };
  walk(G.scene, false);
  return L;
}

export async function report(maxGroups = 14) {
  const f = floating(collect(), G.terrain), groups = {};
  for (const o of f) (groups[o.st] = groups[o.st] || []).push(o);
  return { map: G.map.id || G.map.name, floating: f.length, groups: Object.entries(groups).sort((a, b) => b[1].length - a[1].length).slice(0, maxGroups).map(([k, v]) => [k, v.length, v.slice(0, 2).map((o) => `Spalt ${o.gap} m @${o.x},${o.y},${o.z} Größe ${o.size}`)]) };
}

/** Runde auf einer Karte starten (über das gespeicherte Menü) und danach melden */
export function setMenu(map, mode = 'tdm') {
  const k = 'stahlregen-menu', m = JSON.parse(localStorage.getItem(k) || '{}');
  localStorage.setItem(k, JSON.stringify({ ...m, map, mode, bots: 2, brPlayers: 10 }));
}
