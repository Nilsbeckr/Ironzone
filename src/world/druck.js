import * as THREE from 'three';

// Aufdrucke: ein Bild (2048², ein Kanal = Farbauftrag) mit Reedereinamen, Containernummern, Gewichtstafeln, Kennzeichen und Schablonenschrift.
// Bedruckte Teile (SURF.druck) tragen statt der Farbe ihren Ort auf dem Gegenstand: color = (u, v, Kennzahl). Der Oberflächen-Shader (surface.js) setzt damit
// die Schrift auf das Blech; Rost und Kratzer liegen darüber. Welches Feld ein Stück bekommt, folgt aus seiner Zufallszahl (Nachkommastellen der Kennzahl).
//   Kennzahl 1 Längsseite, 2 Tür, 3 Stirnwand eines Containers (u, v in m) · 4 Kennzeichen (0…1) · 5–8 Seiten einer Holzkiste (0…1) · 9 ohne Druck · 10 Fass (u = Umfang in m, v = Höhe in m)
const B = 2048, SCHR = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';
const zufall = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
let BILD = null;
export const DRUCK = { value: null };

function male() {
  const c = document.createElement('canvas'); c.width = c.height = B; const x = c.getContext('2d', { willReadFrequently: true }), R = zufall(97), pick = (L) => L[Math.floor(R() * L.length)]; x.fillStyle = '#000'; x.fillRect(0, 0, B, B); x.fillStyle = x.strokeStyle = '#fff'; x.lineJoin = 'round';
  /** Text genau in ein Feld einpassen (links oben x0, y0) */
  const text = (s, x0, y0, w, h, o = {}) => { x.save(); x.font = `${o.g ?? 800} 100px ${SCHR}`; x.textBaseline = 'alphabetic'; if (o.sp !== undefined && 'letterSpacing' in x) x.letterSpacing = o.sp + 'px'; const m = x.measureText(s), a = m.actualBoundingBoxAscent, b = m.actualBoundingBoxDescent, l = m.actualBoundingBoxLeft, r = m.actualBoundingBoxRight, sy = h / (a + b), sx = Math.min(w / (l + r), sy * (o.breit ?? 1.35)); x.translate(x0 + (o.mitte ? (w - (l + r) * sx) / 2 : 0), y0 + a * sy); x.scale(sx, sy); if (o.kontur) { x.lineWidth = o.kontur; x.strokeText(s, l, 0); } else x.fillText(s, l, 0); x.restore(); return (l + r) * sx; };
  const poly = (...P) => { x.beginPath(); P.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); x.fill(); }, aus = (f) => { x.save(); x.globalCompositeOperation = 'destination-out'; f(); x.restore(); x.fillStyle = '#fff'; };
  const kreis = (cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  // Reedereien (frei erfunden), je 1024×128: Zeichen und Name
  const Z = [
    (a, b) => { poly([a, b + 100], [a + 44, b + 10], [a + 74, b + 10], [a + 30, b + 100]); poly([a + 52, b + 100], [a + 96, b + 10], [a + 126, b + 10], [a + 82, b + 100]); },
    (a, b) => { kreis(a + 56, b + 56, 52); aus(() => { x.lineWidth = 11; for (const k of [40, 64]) { x.beginPath(); for (let i = 0; i <= 30; i++) x.lineTo(a + i * 4, b + k + Math.sin(i * 0.62) * 9); x.stroke(); } }); },
    (a, b) => poly(...Array.from({ length: 8 }, (_, i) => { const r = i % 2 ? 20 : 54, w = i * Math.PI / 4 - Math.PI / 2; return [a + 56 + Math.cos(w) * r, b + 56 + Math.sin(w) * r]; })),
    (a, b) => { for (let i = 0; i < 3; i++) x.fillRect(a + i * 14, b + 10 + i * 34, 112 - i * 28, 22); },
    (a, b) => { x.lineWidth = 15; x.strokeRect(a + 10, b + 12, 88, 88); x.fillRect(a + 34, b + 36, 40, 40); },
    (a, b) => { poly([a + 2, b + 100], [a + 56, b + 8], [a + 110, b + 100]); aus(() => poly([a + 40, b + 100], [a + 56, b + 62], [a + 72, b + 100])); },
    (a, b) => { x.lineWidth = 17; x.beginPath(); x.arc(a + 56, b + 56, 42, 0.6, 5.7); x.stroke(); kreis(a + 56, b + 56, 15); },
    (a, b) => { poly([a, b + 56], [a + 58, b + 8], [a + 58, b + 40], [a + 116, b + 40], [a + 116, b + 72], [a + 58, b + 72], [a + 58, b + 104]); },
  ], N = [['KONTIMAR', 900], ['NORDVIK', 900], ['VELTRANS', 700], ['TASMARIN', 900], ['ORKALINE', 700], ['HALBERGEN', 900], ['OSTRAKON', 700], ['LIBERTAN', 900]];
  N.forEach(([n, g], i) => { Z[i](14, i * 128 + 8); text(n, 154, i * 128 + 14, 856, 96, { g, breit: 1.9 }); });
  // Containernummern 512×64: Eigentümercode, sechsstellige Nummer, Prüfziffer im Kasten
  const code = ['KTMU', 'NVKU', 'VLTU', 'TSMU', 'ORKU', 'HBGU', 'OSKU', 'LBTU']; for (let i = 0; i < 16; i++) { const x0 = 1024 + (i % 2) * 512, y0 = (i >> 1) * 64, nr = String(100000 + Math.floor(R() * 899999)); text(code[i % 8], x0 + 10, y0 + 10, 126, 44, { g: 700 }); text(nr, x0 + 160, y0 + 10, 190, 44, { g: 700, breit: 1.2 }); x.lineWidth = 4; x.strokeRect(x0 + 372, y0 + 6, 42, 52); text(String(Math.floor(R() * 10)), x0 + 382, y0 + 12, 22, 40, { g: 700 }); }
  // Gewichtstafeln der Türen 256×256
  for (let i = 0; i < 8; i++) { const x0 = 1024 + (i % 4) * 256, y0 = 512 + (i >> 2) * 256, t = 2180 + Math.floor(R() * 16) * 10, br = pick([24000, 30480, 32500]), lb = (k) => String(Math.round(k * 2.20462 / 10) * 10); text(pick(['22G1', '22R1', '22U1']), x0 + 12, y0 + 10, 92, 30, { g: 700 }); [['MAX. GR.', br], ['TARE', t], ['NET', br - t]].forEach(([n, k], j) => { const y = y0 + 58 + j * 50; text(n, x0 + 12, y, 84, 17, { g: 600 }); text(k + ' KG', x0 + 116, y, 128, 17, { g: 600 }); text(lb(k) + ' LB', x0 + 116, y + 23, 128, 17, { g: 600 }); }); text('CU.CAP. 33,2 CU.M.', x0 + 12, y0 + 212, 230, 17, { g: 600 }); text('1172 CU.FT.', x0 + 116, y0 + 234, 128, 15, { g: 600 }); }
  // Kennzeichen 256×64: weiß ist hier die Schrift (im Shader schwarz auf weißem Schild), Rahmen
  const BU = 'ABCDEFHJKLMNPRSTUVWXYZ', bu = () => BU[Math.floor(R() * BU.length)]; for (let i = 0; i < 32; i++) { const x0 = (i % 4) * 256, y0 = 1024 + (i >> 2) * 64; x.lineWidth = 3; x.beginPath(); x.roundRect(x0 + 5, y0 + 5, 246, 54, 7); x.stroke(); text(`${bu()}${bu()} ${bu()}${R() < 0.6 ? bu() : ''} ${100 + Math.floor(R() * 8900)}`, x0 + 18, y0 + 13, 220, 38, { g: 700, breit: 1.15, mitte: true }); }
  // Schablonen für Holzkisten 256×256
  const stege = (x0, y0, w, h, n) => aus(() => { x.fillStyle = '#000'; for (let i = 1; i < n; i++) x.fillRect(x0 + i * w / n - 2, y0, 4, h); }), S = (i) => [1024 + (i % 4) * 256, 1024 + (i >> 2) * 256];
  const pfeile = (a, b) => { for (const k of [0, 92]) { poly([a + k + 36, b], [a + k + 72, b + 44], [a + k + 50, b + 44], [a + k + 50, b + 104], [a + k + 22, b + 104], [a + k + 22, b + 44], [a + k, b + 44]); } x.fillRect(a - 6, b + 116, 176, 13); }, glas = (a, b) => { poly([a, b], [a + 76, b], [a + 62, b + 52], [a + 44, b + 64], [a + 44, b + 104], [a + 66, b + 118], [a + 10, b + 118], [a + 32, b + 104], [a + 32, b + 64], [a + 14, b + 52]); aus(() => poly([a + 40, b], [a + 50, b], [a + 40, b + 24], [a + 50, b + 34], [a + 34, b + 56], [a + 40, b + 34], [a + 30, b + 24])); }, schirm = (a, b) => { x.beginPath(); x.arc(a + 50, b + 56, 50, Math.PI, 0); x.fill(); x.fillRect(a + 47, b + 50, 7, 62); x.lineWidth = 7; x.beginPath(); x.arc(a + 62, b + 108, 12, 0, Math.PI); x.stroke(); };
  const M = [
    (a, b) => { pfeile(a + 46, b + 26); text('OBEN', a + 56, b + 180, 144, 42, { g: 800, mitte: true }); stege(a + 56, b + 178, 144, 48, 8); },
    (a, b) => { glas(a + 20, b + 24); schirm(a + 134, b + 24); text('ZERBRECHLICH', a + 16, b + 178, 224, 34, { g: 800, mitte: true }); stege(a + 16, b + 176, 224, 40, 12); },
    (a, b) => { text('WERK II', a + 20, b + 30, 216, 50, { g: 800 }); text('LOS 47/3', a + 20, b + 100, 216, 44, { g: 800 }); text('NETTO 84 KG', a + 20, b + 166, 216, 36, { g: 800 }); stege(a + 20, b + 28, 216, 180, 9); },
    (a, b) => { x.lineWidth = 9; x.strokeRect(a + 14, b + 60, 228, 130); text('7,62', a + 34, b + 78, 90, 40, { g: 800 }); text('1200 STK', a + 34, b + 132, 188, 40, { g: 800 }); stege(a + 30, b + 74, 196, 104, 8); },
    (a, b) => { text('ERSATZTEILE', a + 14, b + 44, 228, 42, { g: 800 }); text('NR 5', a + 14, b + 112, 100, 60, { g: 800 }); text('22816', a + 134, b + 112, 108, 60, { g: 800 }); stege(a + 14, b + 42, 228, 134, 11); },
    (a, b) => { x.lineWidth = 12; x.beginPath(); x.arc(a + 128, b + 128, 84, 0, 7); x.stroke(); text('K 9', a + 72, b + 92, 112, 72, { g: 900, mitte: true }); aus(() => { x.fillStyle = '#000'; x.fillRect(a + 122, b + 30, 11, 30); x.fillRect(a + 122, b + 196, 11, 30); }); stege(a + 72, b + 90, 112, 76, 3); },
    (a, b) => { schirm(a + 78, b + 20); text('TROCKEN', a + 24, b + 152, 208, 36, { g: 800, mitte: true }); text('LAGERN', a + 40, b + 200, 176, 36, { g: 800, mitte: true }); stege(a + 24, b + 150, 208, 90, 7); },
    (a, b) => { text('HAFEN NORD', a + 14, b + 60, 228, 44, { g: 800 }); text('TOR 4', a + 14, b + 130, 160, 60, { g: 800 }); stege(a + 14, b + 58, 228, 136, 10); },
  ]; for (let i = 0; i < 16; i++) if (i < 8) M[i](...S(i)); else { const [a, b] = S(i); if (i % 2) M[i - 8](a, b); }   // die Hälfte der zweiten Reihe bleibt leer
  // Fassaufkleber 256×256
  const F = (i) => [(i % 4) * 256, 1536 + (i >> 2) * 256], raute = (a, b) => { x.lineWidth = 7; x.beginPath(); x.moveTo(a + 128, b + 10); x.lineTo(a + 246, b + 128); x.lineTo(a + 128, b + 246); x.lineTo(a + 10, b + 128); x.closePath(); x.stroke(); }, flamme = (a, b) => { x.beginPath(); x.moveTo(a + 128, b + 46); x.bezierCurveTo(a + 176, b + 96, a + 182, b + 128, a + 158, b + 160); x.bezierCurveTo(a + 156, b + 136, a + 146, b + 128, a + 138, b + 122); x.bezierCurveTo(a + 140, b + 148, a + 126, b + 152, a + 120, b + 166); x.bezierCurveTo(a + 84, b + 150, a + 86, b + 112, a + 112, b + 90); x.bezierCurveTo(a + 124, b + 78, a + 130, b + 64, a + 128, b + 46); x.fill(); x.fillRect(a + 88, b + 174, 80, 9); };
  { let q = F(0); raute(...q); flamme(...q); text('3', q[0] + 118, q[1] + 196, 20, 28, { g: 700 }); q = F(1); text('DIESEL', q[0] + 10, q[1] + 50, 236, 70); text('200 L', q[0] + 10, q[1] + 150, 150, 50); q = F(2); text('HYDRAULIKÖL', q[0] + 8, q[1] + 60, 240, 46); text('HLP 46', q[0] + 8, q[1] + 134, 150, 46); q = F(3); text('ALTÖL', q[0] + 20, q[1] + 80, 216, 84); q = F(4); x.lineWidth = 6; x.strokeRect(q[0] + 20, q[1] + 40, 216, 170); text('SCHMIERFETT', q[0] + 34, q[1] + 60, 188, 32); for (let i = 0; i < 4; i++) x.fillRect(q[0] + 34, q[1] + 112 + i * 22, 188 - i * 34, 7); q = F(5); raute(...q); text('8', q[0] + 112, q[1] + 90, 32, 70, { g: 700 }); }
  const d = x.getImageData(0, 0, B, B).data, a = new Uint8Array(B * B); for (let i = 0; i < a.length; i++) a[i] = d[i * 4] * d[i * 4 + 3] / 255; c.width = c.height = 1; return a;
}

/** Textur anlegen (einmal, beim ersten bedruckten Material) */
export function druckbild(aniso = 8) {
  if (BILD) return BILD; const t = BILD = new THREE.DataTexture(male(), B, B, THREE.RedFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.anisotropy = aniso; t.needsUpdate = true; t.onUpdate = () => { t.image = { data: null, width: B, height: B }; t.onUpdate = null; }; DRUCK.value = t; return t;
}

/** Ort auf dem Gegenstand für die Teile eines Modells: gibt (u, v, Kennzahl) für einen Punkt mit Normale zurück; q = Hüllquader des Teils */
export const ORT = {
  container: (x, y, z, nx, ny, nz) => (y > 2.555 && ny > 0.5 ? [0, 0, 9] : Math.abs(x) > 1.13 && Math.abs(z) < 2.93 ? [x > 0 ? -z : z, y, 1] : z > 2.9 ? [x, y, 2] : z < -2.9 ? [-x, y, 3] : [0, 0, 9]),
  kennzeichen: (x, y, z, nx, ny, nz, q) => { const f = z > 0 ? q.vorn : q.hinten; return [z > 0 ? (x - f[0]) / (f[1] - f[0]) : (f[1] - x) / (f[1] - f[0]), (y - f[2]) / (f[3] - f[2]), Math.abs(nz) > 0.5 ? 4 : 9]; },
  kiste: (x, y, z, nx, ny, nz) => (nx > 0.7 ? [0.5 - z, y, 5] : nx < -0.7 ? [0.5 + z, y, 6] : nz > 0.7 ? [0.5 + x, y, 7] : nz < -0.7 ? [0.5 - x, y, 8] : [0, 0, 9]),
  fass: (x, y, z, nx, ny, nz) => (Math.abs(ny) < 0.5 ? [Math.atan2(x, z) * 0.29, y, 10] : [0, 0, 9]),
};

/** GLSL: Farbauftrag des Drucks an der Stelle z.xy (Kennzahl und Zufallszahl in z.z); liefert auch, ob die Schrift hell oder dunkel ist */
export const DRUCK_GLSL = `
uniform sampler2D druckTex;
float druckFeld(vec4 f, vec2 p, vec2 dx, vec2 dy) { if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) return 0.0; vec2 s = vec2(f.z, -f.w); return textureGrad(druckTex, vec2(f.x, f.y + f.w) + p * s, dx * s, dy * s).r; }
float druckRect(vec4 f, vec2 o, vec4 r, vec2 dx, vec2 dy) { vec2 g = 1.0 / (r.zw - r.xy); return druckFeld(f, (o - r.xy) * g, dx * g, dy * g); }
float druck(vec3 z, vec2 dx, vec2 dy) {
  float k = floor(z.z), h = fract(z.z) * 1.02, h2 = fract(h * 37.31), h3 = fract(h * 91.73), a = 0.0; vec2 o = z.xy;
  if (k < 1.5) { if (h > 0.26) { float n = floor(h2 * 8.0), m = (h3 - 0.5) * 0.7; a = druckRect(vec4(0.0, n * 0.0625, 0.5, 0.0625), o, vec4(m - 2.1, 1.24, m + 2.1, 1.76), dx, dy); }
    float n = floor(h3 * 16.0); a = max(a, druckRect(vec4(0.5 + mod(n, 2.0) * 0.25, floor(n * 0.5) * 0.03125, 0.25, 0.03125), o, vec4(1.42, 2.14, 2.86, 2.32), dx, dy)); }
  else if (k < 2.5) { float n = floor(h3 * 16.0); a = druckRect(vec4(0.5 + mod(n, 2.0) * 0.25, floor(n * 0.5) * 0.03125, 0.25, 0.03125), o, vec4(0.16, 2.05, 1.08, 2.165), dx, dy); n = floor(h2 * 8.0); a = max(a, druckRect(vec4(0.5 + mod(n, 4.0) * 0.125, 0.25 + floor(n * 0.25) * 0.125, 0.125, 0.125), o, vec4(0.32, 1.38, 0.92, 1.98), dx, dy)); }
  else if (k < 3.5) { float n = floor(h3 * 16.0); a = druckRect(vec4(0.5 + mod(n, 2.0) * 0.25, floor(n * 0.5) * 0.03125, 0.25, 0.03125), o, vec4(0.02, 2.14, 1.06, 2.27), dx, dy); }
  else if (k < 4.5) { float n = floor(h * 32.0); a = druckFeld(vec4(mod(n, 4.0) * 0.125, 0.5 + floor(n * 0.25) * 0.03125, 0.125, 0.03125), o, dx, dy); }
  else if (k < 8.5) { float q = fract(h * 13.7 + k * 0.618), n = floor(q * 16.0); a = druckRect(vec4(0.5 + mod(n, 4.0) * 0.125, 0.5 + floor(n * 0.25) * 0.125, 0.125, 0.125), o, vec4(0.16, 0.20, 0.72, 0.76), dx, dy); }
  else if (k > 9.5) { float n = floor(h2 * 8.0); a = druckRect(vec4(mod(n, 4.0) * 0.125, 0.75 + floor(n * 0.25) * 0.125, 0.125, 0.125), o, vec4(-0.17, 0.30, 0.17, 0.64), dx, dy); }
  return a;
}
`;
