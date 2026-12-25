import * as THREE from 'three';
import { G } from '../core/context.js';
import { clamp, rand } from '../core/utils.js';
import { baueHubschrauber } from '../world/hubschrauber.js';
import { bauen } from '../world/modelle.js';
import { SURF } from '../world/surface.js';

// Gegenstände der Kampagne: Sprengladung mit laufender Anzeige, Laptop, Aktenmappe – und der Hubschrauber, der zum Abholen landet.

export const glatt = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const zeitText = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

const MI = 'mission', TEIL = {
  ladung: [[MI, 'block', 0x8d8a6a, -1, { w: 0.1 }], [MI, 'klebeband', 0x23241f, -1, {}], [MI, 'zuender', 0x2b2e2a, SURF.plastic, {}], [MI, 'schalter', 0xb8b4a6, -1, {}], [MI, 'kabelrot', 0x9a1c14, -1, {}], [MI, 'kabelschwarz', 0x161616, -1, {}], [MI, 'sprengkapsel', 0xa8a29a, SURF.steel, {}]],
  laptop: [[MI, 'laptop', 0x2c2f31, SURF.plastic, {}], [MI, 'tasten', 0x111213, -1, {}], [MI, 'tastfeld', 0x1c1e20, -1, {}], [MI, 'schirm', 0x05070a, -1, { w: 0 }]],
  akte: [[MI, 'mappe', 0x7d5b34, -1, {}], [MI, 'blaetter', 0xe6e2d6, -1, { w: 0 }], [MI, 'gummi', 0x1b1b1b, -1, {}], [MI, 'etikett', 0xe9e4d2, -1, { w: 0 }]],
};
let DMAT = null; const dingMat = () => DMAT || (DMAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 }));
/** leuchtende Anzeige (Bildschirm, Zeitzünder); userData.neu(f) zeichnet sie neu */
function schild(w, h, B, H, zeichne, hell = 1.5) {
  const c = document.createElement('canvas'); c.width = B; c.height = H; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; zeichne(x, B, H);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })); m.material.color.setScalar(hell); m.userData.neu = (f) => { f(x, B, H); t.needsUpdate = true; }; return m;
}
export const ziffern = (s) => (x, B, H) => { x.fillStyle = '#120402'; x.fillRect(0, 0, B, H); x.fillStyle = '#ff3a22'; x.font = `bold ${H * 0.8}px "Courier New", monospace`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, B / 2, H * 0.55); };
const bildschirm = (x, B, H) => {
  x.fillStyle = '#0a1622'; x.fillRect(0, 0, B, H); x.fillStyle = '#12304a'; x.fillRect(0, 0, B, 26); x.fillStyle = '#9fd0ee'; x.font = '600 17px sans-serif'; x.fillText('LAGEPLAN  /  VERSCHLÜSSELT', 12, 19);
  x.strokeStyle = '#2c6f96'; for (let i = 0; i < 9; i++) { x.beginPath(); for (let k = 0; k <= 24; k++) { const a = k / 24 * 6.283, r = 18 + i * 13 + Math.sin(a * 3 + i) * 7; x.lineTo(170 + Math.cos(a) * r * 1.25, 175 + Math.sin(a) * r); } x.stroke(); }
  x.fillStyle = '#e2543a'; for (const [a, b] of [[140, 150], [205, 190], [176, 220]]) { x.beginPath(); x.arc(a, b, 5, 0, 7); x.fill(); } x.fillStyle = '#7fb4d2'; for (let i = 0; i < 13; i++) x.fillRect(345, 48 + i * 19, 60 + (i * 53) % 90, 6);
};
/** Gegenstand der Mission aufstellen: 'ladung' | 'laptop' | 'akte' */
export function ding(art, x, y, z, yaw = 0) {
  const g = new THREE.Group(), m = new THREE.Mesh(bauen('mission-' + art, TEIL[art]), dingMat()); m.castShadow = m.receiveShadow = true; g.add(m); g.position.set(x, y, z); g.rotation.y = yaw;
  if (art === 'ladung') {
    const d = schild(0.044, 0.02, 88, 40, ziffern('--:--')); d.rotation.x = -Math.PI / 2; d.position.set(-0.014, 0.0856, -0.009); g.add(d); g.userData.zahl = d;
    const l = new THREE.Mesh(bauen('mission-leuchte', [[MI, 'leuchte', 0xffffff, -1, { w: 0 }]]), new THREE.MeshBasicMaterial({ color: 0x3a0604 })); g.add(l); g.userData.licht = l;
  }
  if (art === 'laptop') { const d = schild(0.306, 0.19, 512, 320, bildschirm, 1.15); d.rotation.x = -0.259; d.position.set(0, 0.1277, -0.1409); g.add(d); }
  G.scene.add(g); return g;
}

/** Hubschrauber zum Abholen: fliegt an, setzt auf, wartet; ab > 0 = hebt ab */
export class Abholung {
  constructor(x, z, yaw = 0) { this.x = x; this.z = z; this.yaw = yaw; const h = this.h = baueHubschrauber(false, 0x3b4230); h.root.visible = false; G.scene.add(h.root); this.y = G.world.groundHeight(x, z, G.world.heightAt(x, z) + 1); this.t = -1; this.ab = 0; this.staub = 0; }
  rufen() { if (this.t < 0) { this.t = 0; this.h.root.visible = true; } }
  get unten() { return this.t > 15 && !this.ab; }
  update(dt) {
    const h = this.h, r = h.root; if (this.t < 0 || dt <= 0) return; this.t += dt; h.update(dt); const t = this.t, ein = glatt(0, 15, t); if (this.ab) this.ab += dt; const w = this.ab, frei = Math.max(0, w - 1.6);
    const d = 240 * (1 - ein) ** 1.6 + 1.6 * frei ** 2.2, hoch = 46 * (1 - glatt(5, 15, t)) + 2.6 * glatt(0.2, 2.4, w) + 3 * frei ** 1.35, s = Math.sin(this.yaw), c = Math.cos(this.yaw), rk = this.ab ? 1 : -1;   // Nase zeigt nach −z
    const x0 = r.position.x, z0 = r.position.z; r.position.set(this.x - s * d * rk, this.y + hoch + Math.sin(t * 1.3) * 0.12 * Math.min(1, hoch), this.z - c * d * rk); const v = Math.min(60, Math.hypot(r.position.x - x0, r.position.z - z0) / dt);
    r.rotation.set(clamp((this.ab ? -0.012 : 0.007) * v, -0.24, 0.2), this.yaw, Math.sin(t * 0.7) * 0.02 * Math.min(1, hoch / 4), 'YXZ');
    if (G.audio && G.audio.schleife) { const e = G.camera.position.distanceTo(r.position); G.audio.schleife('rotor', clamp(1.25 - e / 230, 0, 1) * 0.55, clamp(9000 - e * 38, 500, 9000)); }
    if (hoch < 9 && G.effects && (this.staub -= dt) <= 0) { this.staub = 0.035; const a = rand(0, 6.28), q = rand(3, 8); G.effects.smoke.spawn({ x: this.x + Math.cos(a) * q, y: this.y + 0.15, z: this.z + Math.sin(a) * q, vx: Math.cos(a) * 8, vy: 0.5, vz: Math.sin(a) * 8, color: new THREE.Color(0x8d8169), size: 0.5, grow: 1.6, life: rand(0.6, 1.2), alpha: 0.16 * (1 - hoch / 9), drag: 1.4 }); }
  }
  /** steht hier jemand an der Kabine? */
  nah(p, r = 3.6) { return this.unten && Math.hypot(p.x - this.x, p.z - this.z) < r; }
  /** Platz neben der näher gelegenen Tür */
  tuer(p) { const c = Math.cos(this.yaw), n = Math.sin(this.yaw), k = (p.x - this.x) * c - (p.z - this.z) * n > 0 ? 2.1 : -2.1; return [this.x + c * k, this.z - n * k]; }
  ende() { this.h.root.removeFromParent(); if (G.audio && G.audio.schleife) G.audio.schleife('rotor', 0); }
}
