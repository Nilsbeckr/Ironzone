import * as THREE from 'three';

// Nur zeichnen, was man sieht. Drei Bausteine:
//  kacheln()   teilt große Flächen (Gelände, Umland, Gebirge) in Stücke mit eigener Hüllkugel – three.js lässt Stücke außerhalb des Bildes dann weg
//  schnell()   gibt einem BatchedMesh eine schnelle Sichtprüfung je Stück: Hüllkugeln einmal berechnet, von vorn nach hinten gezeichnet
//  blickfeld() + wirft(): im Schattendurchgang zählen nur Dinge, deren Schatten überhaupt ins Bild fallen kann
const _M = new THREE.Matrix4(), _F = new THREE.Frustum(), _S = new THREE.Sphere(), _c = new THREE.PerspectiveCamera(), _k = new THREE.Vector3();

export function kacheln(geo, mat, key, name = '') {
  const I = geo.index.array, P = geo.attributes.position.array, M = new Map(), grp = new THREE.Group();
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, k = key((P[a] + P[b] + P[c]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3);
    let L = M.get(k); if (!L) M.set(k, (L = [])); L.push(I[t], I[t + 1], I[t + 2]);
  }
  for (const L of M.values()) {
    const g = new THREE.BufferGeometry(); for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]);   // Eckpunkte gemeinsam, nur die Dreiecksliste je Kachel eigen
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(L), 1));
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (const v of L) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 0.5);
    const k = new THREE.Mesh(g, mat); k.renderOrder = 5; grp.add(k);   // Boden nach Gras, Laub und Häusern zeichnen: verdeckte Bodenpixel werden dann gar nicht erst berechnet (0,6–1,1 ms je Bild)
  }
  grp.name = name; grp.geometry = geo; grp.material = mat; return grp;   // geometry/material: für alle, die das ganze Netz ansprechen (Randnormalen, Schattenumschaltung)
}

// ------------------------------------------------------------------ Blickfeld für den Schattendurchgang
const E = new Float32Array(20), D = [0, 1, 0], C = [0, 0, 0]; let an = false;
/** einmal je Bild vor dem Zeichnen: Kamera und Richtung zur Sonne. Etwas weiter als das Bild, weil die Schattenkarte nur jedes zweite Bild neu entsteht */
export function blickfeld(camera, dir) {
  an = !!dir; if (!an) return;
  _c.fov = Math.min(140, camera.fov * 1.2 + 8); _c.aspect = camera.aspect; _c.near = 0.1; _c.far = 220; _c.updateProjectionMatrix();
  camera.updateMatrixWorld(); _M.copy(camera.matrixWorld).invert().premultiply(_c.projectionMatrix); _F.setFromProjectionMatrix(_M);
  for (let i = 0; i < 5; i++) { const p = _F.planes[i]; E[i * 4] = p.normal.x; E[i * 4 + 1] = p.normal.y; E[i * 4 + 2] = p.normal.z; E[i * 4 + 3] = p.constant; }
  _k.copy(dir).normalize(); D[0] = _k.x; D[1] = Math.max(0.12, _k.y); D[2] = _k.z; _k.setFromMatrixPosition(camera.matrixWorld); C[0] = _k.x; C[1] = _k.y; C[2] = _k.z;
}
/** für die fernste Schattenstufe: sie bleibt lange stehen, deshalb zählt die Blickrichtung nicht */
let merk = false; export function alleZeigen(b) { if (b) { merk = an; an = false; } else an = merk; }
/** Kann der Schatten einer Kugel ins Bild fallen? unten = tiefste Stelle, auf die er fallen kann. Der Schatten ist die Kugel, entlang der Sonnenrichtung nach unten gezogen */
export function wirft(x, y, z, r, unten) {
  if (!an) return true; const L = Math.min(120, Math.max(0, y + r - unten) / D[1]);
  for (let i = 0; i < 20; i += 4) { const a = E[i] * x + E[i + 1] * y + E[i + 2] * z + E[i + 3], b = a - L * (E[i] * D[0] + E[i + 1] * D[1] + E[i + 2] * D[2]); if ((a > b ? a : b) < -r - 1) return false; }
  return true;
}

// ------------------------------------------------------------------ BatchedMesh
const EIMER = [12, 28, 60, Infinity].map((d) => ({ d2: d * d, L: [], F: [] })), ALLE = { L: [], F: [] };
/** Früher bekam jedes Stück einen eigenen Zeichenbefehl (in einem Dorf 1800 und mehr je Bild, dazu die Schatten) – für Windows-Rechner viel Arbeit. Jetzt malt ein Befehl alle sichtbaren Stücke
 *  gleicher Form: rund ein Zehntel der Befehle. Reihenfolge von vorn nach hinten bleibt in vier Entfernungsringen erhalten.
 *  b.nurSchatten[i] = 1: Stück i wirft Schatten, ist selbst aber nicht zu sehen (ferne Bäume, die als Bild gezeichnet werden, world/fernbaum.js).
 *  o.fern(id) = grobe Form zu einer Form-Nummer (für Schatten ab o.fernAb m); o.klein(i) = Schattenweite des Stücks i in m (Infinity = immer); o.boden(x, z) = Bodenhöhe */
export function schnell(b, o = {}) {
  const N = b.maxInstanceCount, nur = (b.nurSchatten = new Uint8Array(N)), S = new Float32Array(N * 5), info = b._instanceInfo, geo = b._geometryInfo;
  const kugel = (i) => { b.getMatrixAt(i, _M); b.getBoundingSphereAt(info[i].geometryIndex, _S).applyMatrix4(_M); S[i * 5] = _S.center.x; S[i * 5 + 1] = _S.center.y; S[i * 5 + 2] = _S.center.z; S[i * 5 + 3] = _S.radius; };
  const sm = b.setMatrixAt, sg = b.setGeometryIdAt; b.setMatrixAt = function (i, m) { sm.call(this, i, m); kugel(i); return this; }; b.setGeometryIdAt = function (i, g) { sg.call(this, i, g); kugel(i); return this; };
  for (let i = 0; i < info.length; i++) { kugel(i); S[i * 5 + 4] = (o.boden ? o.boden(S[i * 5], S[i * 5 + 2]) : S[i * 5 + 1] - S[i * 5 + 3]) - 7; }
  const ebenen = new Float32Array(24), fernAb = (o.fernAb ?? 9) ** 2;
  // Liste für die Grafikkarte: vorn je Zeichenbefehl der Anfang seiner Stücke (kopf Plätze), dahinter die Nummern der Stücke
  const kopf = Math.max(N, 1), breit = Math.ceil(Math.sqrt(kopf + N + 1)), zahl = new Int32Array(geo.length + 1), platz = new Int32Array(geo.length + 1), folge = new Int32Array(N + 1);
  b._indirectTexture.dispose(); b._indirectTexture = new THREE.DataTexture(new Uint32Array(breit * breit), breit, breit, THREE.RedIntegerFormat, THREE.UnsignedIntType); const einzeln = new Int32Array(N + 1); let n = 0, p = 0;
  const packe = (E, by) => {
    const st = b._multiDrawStarts, ct = b._multiDrawCounts, ia = b._indirectTexture.image.data, L = E.L, F = E.F, m = L.length, von = n; if (!m) return;
    if (!b._multiDrawInstances) { for (let j = 0; j < m; j++) { const g = geo[F[j]]; st[n] = g.start * by; ct[n] = g.count; ia[n++] = p; ia[p++] = L[j]; } return; }   // Browser ohne Mehrfachbefehle: jedes Stück einzeln
    for (let j = 0; j < m; j++) if (!zahl[F[j]]++) folge[n++] = F[j];
    for (let k = von; k < n; k++) { const f = folge[k], g = geo[f]; st[k] = g.start * by; ct[k] = g.count; einzeln[k] = zahl[f]; ia[k] = platz[f] = p; p += zahl[f]; zahl[f] = 0; }
    for (let j = 0; j < m; j++) ia[platz[F[j]]++] = L[j];
  };
  const lauf = (renderer, camera, geometry, schatten) => {
    _M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _F.setFromProjectionMatrix(_M, renderer.coordinateSystem);
    for (let i = 0; i < 6; i++) { const p = _F.planes[i]; ebenen[i * 4] = p.normal.x; ebenen[i * 4 + 1] = p.normal.y; ebenen[i * 4 + 2] = p.normal.z; ebenen[i * 4 + 3] = p.constant; }
    b._multiDrawInstances = renderer.extensions.has('WEBGL_multi_draw') ? einzeln : null; n = 0; p = kopf; const by = geometry.index.array.BYTES_PER_ELEMENT, sonne = schatten && camera.isOrthographicCamera, fein = sonne ? (camera.right - camera.left) / 2048 * 0.8 : 0;   // fein: was kleiner ist als ein Schattenpunkt, wirft keinen
    const kx = schatten ? C[0] : camera.matrixWorld.elements[12], ky = schatten ? C[1] : camera.matrixWorld.elements[13], kz = schatten ? C[2] : camera.matrixWorld.elements[14];
    if (schatten) ALLE.L.length = ALLE.F.length = 0; else for (const e of EIMER) e.L.length = e.F.length = 0;
    aussen: for (let i = 0, l = info.length; i < l; i++) {
      const I = info[i]; if (!I.visible || !I.active || (!schatten && nur[i])) continue; const q = i * 5, x = S[q], y = S[q + 1], z = S[q + 2], r = S[q + 3];
      for (let e = 0; e < 24; e += 4) if (ebenen[e] * x + ebenen[e + 1] * y + ebenen[e + 2] * z + ebenen[e + 3] < -r) continue aussen;
      const dx = x - kx, dy = y - ky, dz = z - kz, d2 = dx * dx + dy * dy + dz * dz;
      if (schatten) {
        if (r < fein) continue; if (o.klein) { const w = o.klein(i); if (d2 > w * w) continue; } if (sonne && !wirft(x, y, z, r, S[q + 4])) continue;
        ALLE.L.push(i); ALLE.F.push(o.fern && d2 > fernAb ? o.fern(I.geometryIndex) : I.geometryIndex);
      } else { for (const e of EIMER) if (d2 < e.d2) { e.L.push(i); e.F.push(I.geometryIndex); break; } }
    }
    if (schatten) packe(ALLE, by); else for (const e of EIMER) packe(e, by);   // von vorn nach hinten: Verdecktes kostet dann kaum etwas
    b._indirectTexture.needsUpdate = true; b._multiDrawCount = n; b._visibilityChanged = false;
  };
  b.onBeforeRender = (renderer, scene, camera, geometry) => lauf(renderer, camera, geometry, false);
  b.onBeforeShadow = (renderer, object, camera, shadowCamera, geometry) => lauf(renderer, shadowCamera, geometry, true);
  return b;
}
