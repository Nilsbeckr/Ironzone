// Entwickler-Werkzeug: Rohformen (tools/formen.py) als graue Modelle ansehen, ohne Spielfigur. Läuft in jeder Seite des Spiels.
//   const S = await import('/tools/formschau.js'); await S.schau('f.jpg', '/src/actors/forms/', [['anzug','jacke'],['anzug','hose']], [{ um: 0.4, d: 2.4, y: 0.1, h: 0.2, fov: 40, lod, draht }], cols, W, H)
import * as THREE from 'three';
import { platzhalter } from '../src/core/schatten.js';
import { loadForms } from '../src/core/forms.js';
import { to } from './waffenstudio.js';
let R = null;
export async function schau(name, ordner, teile, L, cols = 4, W = 480, H = 600, farbe = {}) {
  const idx = (await import(ordner + 'index.js?' + Date.now())).default, need = {}; for (const [f] of teile) need[f] = idx[f];
  const FF = await loadForms(need, new URL(ordner, location.href), 1000), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * cols; c.height = H * Math.ceil(L.length / cols);
  R ||= platzhalter(new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })); R.setPixelRatio(1); R.setSize(W, H, false); R.toneMapping = THREE.ACESFilmicToneMapping; R.shadowMap.enabled = true;
  const S = new THREE.Scene(); S.background = new THREE.Color(0x8b9096); const sun = new THREE.DirectionalLight(0xfff2e0, 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 0.1, far: 9 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.004; S.add(sun, new THREE.HemisphereLight(0xcfdcf0, 0x6a6258, 1.1));
  for (const o of L) {
    const G = new THREE.Group(); for (const [f, t, p, spiegeln] of teile) { const g = FF.geo(f, t, !!o.lod), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: farbe[t] ?? 0x9a9486, roughness: 0.85, wireframe: !!o.draht, side: spiegeln ? THREE.DoubleSide : THREE.FrontSide })); m.castShadow = m.receiveShadow = true; if (p) m.position.set(...p); if (spiegeln) m.scale.x = -1; G.add(m); } S.add(G);
    const K = new THREE.PerspectiveCamera(o.fov ?? 40, W / H, 0.05, 30), a = Math.PI + (o.um ?? 0), d = o.d ?? 2.6; K.position.set(Math.sin(a) * d + (o.x || 0), o.h ?? 0.2, Math.cos(a) * d + (o.z || 0)); K.lookAt(o.x || 0, o.y ?? 0, o.z || 0); const l = a + (o.licht ?? 0.9); sun.position.set(Math.sin(l) * 4, 3.4, Math.cos(l) * 4);
    R.render(S, K); x.drawImage(R.domElement, (L.indexOf(o) % cols) * W, Math.floor(L.indexOf(o) / cols) * H); S.remove(G);
  }
  return to(name, c);
}
