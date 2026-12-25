// Entwickler-Werkzeug: Hand mit Fingern um einen Zylinder rendern (Ansichten zum Prüfen der Griffhaltung)
// const H = await import('/tools/handstudio.js'); H.render(r, side, view) -> Canvas
import * as THREE from 'three';
import { platzhalter } from '../src/core/schatten.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Hand, gloveMaterials } from '../src/actors/hands.js';
let R = null;
export function render(r = 0.018, side = 1, view = [0.25, 0.12, 0.22], opt = {}, W = 900, H = 700) {
  if (!R) { R = platzhalter(new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })); R.toneMapping = THREE.NeutralToneMapping; }
  R.setSize(W, H, false);
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0xb4bac4);
  const pm = new THREE.PMREMGenerator(R); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const l = new THREE.DirectionalLight(0xffffff, 2.2); l.position.set(1, 2, 1.5); sc.add(l);
  const h = new Hand(side, gloveMaterials(null)); h.pose(r, opt); h.place(new THREE.Vector3(), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)); sc.add(h.root);
  if (r < 0.1) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.16, 32), new THREE.MeshStandardMaterial({ color: 0x6a7078, roughness: 0.5 })); sc.add(c); }
  const w = h.wrist(new THREE.Vector3()); const ws = new THREE.Mesh(new THREE.SphereGeometry(0.006), new THREE.MeshBasicMaterial({ color: 0xff0000 })); ws.position.copy(w); sc.add(ws);
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.01, 10); cam.position.set(...view); cam.lookAt(0, 0, 0);
  R.render(sc, cam); return R.domElement;
}
