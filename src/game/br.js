import { wasserHoehe, brueckeAn } from '../world/wasser.js';
import * as THREE from 'three';
import { G } from '../core/context.js';
import { Weapon, PRIMARIES } from '../combat/weapons.js';
import { ATT, FITS, SLOTS, botPresets } from '../combat/attachments.js';
import { choose, rand } from '../core/utils.js';

// Battle Royale: offen herumliegende Beute und schrumpfende Zone.

/** Beutetabelle (Gewichte = Häufigkeit) */
const LOOT = [['mp', 10], ['pdw', 6], ['schrot', 9], ['ak', 10], ['sturmgewehr', 9], ['polymergewehr', 7], ['modulgewehr', 5], ['leisegewehr', 5], ['autoflinte', 4], ['minigun', 1], ['vierfachwerfer', 1], ['kampfgewehr', 6], ['bullpup', 6], ['pistole', 7], ['revolver', 4], ['schwerepistole', 3], ['reihenpistole', 3], ['dmr', 4], ['mg', 3], ['sniper', 2], ['amr', 1]];
const PRIM = new Set(PRIMARIES), TASCHE = 5;
function pickLoot() {
  const tot = LOOT.reduce((a, l) => a + l[1], 0);
  let r = Math.random() * tot;
  for (const [id, w] of LOOT) if ((r -= w) < 0) return id;
  return 'ak';
}
/** Ein Aufsatz: meist passend zur Waffe daneben, sonst zu irgendeiner Waffe der Beutetabelle */
function pickAtt(id) {
  for (let n = 0; n < 12; n++) { const f = FITS[Math.random() < 0.55 ? id : pickLoot()] || {}, slots = SLOTS.filter((x) => f[x] && f[x].length); if (slots.length) { const slot = choose(slots); return { art: 'aufsatz', slot, id: choose(f[slot]) }; } }
  return { art: 'aufsatz', slot: 'optic', id: 'rotpunkt' };
}

/** Waffe, an die ein Aufsatz passt: zuerst die in der Hand, dann Primär- und Seitenwaffe */
export function passendeWaffe(s, slot, id) { for (const w of [s.weapon, ...s.weapons]) if (w && FITS[w.id]?.[slot]?.includes(id)) return w; return null; }
/** Hinweis an der Taste „Aufheben“ */
export function beuteText(s, p) {
  if (p.art === 'waffe') { const a = SLOTS.filter((x) => p.w.att[x]).map((x) => ATT[x][p.w.att[x]].short); return `${p.w.def.name} aufheben <small>${p.w.mag} / ${p.w.reserve}${a.length ? ' · ' + a.join(' · ') : ''}</small>`; }
  if (p.art === 'aufsatz') { const w = passendeWaffe(s, p.slot, p.id), n = ATT[p.slot][p.id].name; if (!w) return `${n} einstecken <small>passt an keine deiner Waffen</small>`; const alt = w.att[p.slot]; return `${n} anbringen <small>${w.def.name}${alt && alt !== p.id ? ', statt ' + ATT[p.slot][alt].short : ''}</small>`; }
  return { verband: 'Verbandtasche nehmen', weste: 'Schutzweste anziehen', munition: 'Munition nehmen' }[p.art];
}
/** Munition: je Waffe ein Magazin; liefert true, wenn etwas gebraucht wurde */
function auffuellen(s) { let n = 0; for (const w of s.weapons) if (w && !w.def.melee && !w.def.launcher && w.reserve < w.def.reserve) { w.reserve = Math.min(w.def.reserve, w.reserve + w.def.mag); n++; } return n > 0; }

/** Beute liegt offen herum: in Gebäuden, an den Orten der Karte und verstreut. Je Fundstelle eine Waffe, daneben Aufsätze, Munition, Verband, Weste. Granaten gibt es im Battle Royale nicht.
 *  Der Spieler hebt mit F auf, was er ansieht; Bots nehmen im Vorbeigehen Kleinteile und holen sich Waffen über Pickups.nearest. */
export class BodenBeute {
  constructor(count) {
    this.list = []; this.raster = new Map(); this.n = 0;
    const spots = [], M = G.map, W = G.world, T = G.terrain;
    // in Gebäuden (Grundriss aus den Deckungsdaten), an Kartenpunkten, sonst verstreut
    for (const c of M.cover) if (c.building && c.w) {
      const n = Math.random() < 0.5 ? 2 : 1;
      for (let i = 0; i < n; i++) for (let v = 0; v < 8; v++) {
        const lx = rand(-1, 1) * Math.max(0.2, c.w / 2 - 0.9), lz = rand(-1, 1) * Math.max(0.2, c.d / 2 - 0.9), cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), q = { x: c.x + lx * cs + lz * sn, z: c.z - lx * sn + lz * cs, innen: true };
        if (this._platz(q.x, q.z, 0.3)) { spots.push(q); break; }
      }
    }
    const gut = (q) => (T.heightAt(q.x, q.z) > wasserHoehe(q.x, q.z) + 0.3 || brueckeAn(q.x, q.z)) && G.nav.walkableAt(q.x, q.z) && G.nav.erreichbar(q.x, q.z) && this._platz(q.x, q.z, 0.3);
    for (const p of M.points || []) for (let i = 0; i < (p.loot ?? 3); i++) for (let v = 0; v < 5; v++) { const q = G.nav.randomNear(p.x, p.z, p.r); if (gut(q)) { spots.push({ x: q.x, z: q.z }); break; } }
    const B = M.bounds; let guard = 0;
    while (spots.length < count && guard++ < count * 8) { const q = G.nav.randomNear(rand(B.minX, B.maxX) * 0.94, rand(B.minZ, B.maxZ) * 0.94, 20); if (gut(q)) spots.push({ x: q.x, z: q.z }); }
    // zu dicht liegende Stellen aussortieren
    const sel = []; for (const s of spots.sort(() => Math.random() - 0.5)) { if (sel.length >= count) break; if (sel.every((o) => Math.hypot(o.x - s.x, o.z - s.z) > 3)) sel.push(s); }
    for (const s of sel) this._stelle(s);
  }

  /** Freie Stelle am Boden (oder auf einem Tisch)? -> { y, n } */
  _platz(x, z, r) {
    const T = G.terrain, W = G.world, br = brueckeAn(x, z), h = br ? br.y : T.heightAt(x, z), y = W.groundHeight(x, z, h + (br ? 0.6 : 1.4), 0.04), q = { x, y: y + 0.02, z }; if (!br && T.slopeAt(x, z) > 0.2 && y < h + 0.05) return null;
    if (W.pushOut(q, r, 0.3, 0.02) || Math.hypot(q.x - x, q.z - z) > 0.01) return null;
    if (y > h + 0.03) { for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (Math.abs(W.groundHeight(x + a * 0.7, z + b * 0.7, y + 0.3, 0.02) - y) > 0.05) return null; return { y, n: null }; }   // nichts halb über der Tischkante
    const n = T.normalAt(x, z); return { y: h, n: new THREE.Vector3(n.x, n.y, n.z) };
  }

  _stelle(s) {
    const w = new Weapon(pickLoot(), null), b = botPresets(w.id); if (Math.random() < 0.22 && b.length) { const a = choose(b); for (const x of SLOTS) if (a[x]) w.montiere(x, a[x]); }
    w.reserve = Math.round(w.def.mag * (1 + Math.random() * 1.5));
    const S = { x: s.x, z: s.z, yaw: rand(0, 6.28), dinge: [], claim: null, claimT: 0 }, lege = (p, x, z, r) => { const o = this._platz(x, z, r); if (!o || (S.y !== undefined && !G.world.lineClear(S.x, S.y + 0.35, S.z, x, o.y + 0.3, z))) return false; S.y ??= o.y; S.dinge.push(G.pickups.lege(p, x, o.y, z, rand(0, 6.28), o.n)); this._merke(x, z, r); return true; };
    if (!lege({ art: 'waffe', w }, s.x, s.z, 0.32)) return;
    const extra = []; if (Math.random() < 0.62) extra.push(pickAtt(w.id)); if (Math.random() < 0.25) extra.push(pickAtt(w.id));
    for (const [art, k] of [['munition', 0.5], ['verband', 0.42], ['weste', 0.2]]) if (Math.random() < k) extra.push({ art });
    let a = rand(0, 6.28); for (const p of extra) for (let v = 0; v < 6; v++) { a += rand(0.9, 1.5); const d = rand(0.55, 1.15) + v * 0.05; if (lege(p, s.x + Math.cos(a) * d, s.z + Math.sin(a) * d, p.art === 'weste' ? 0.28 : 0.1)) break; }
    this.list.push(S);
  }

  _merke(x, z, r) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = (Math.floor(x) + i) + ':' + (Math.floor(z) + j); let L = this.raster.get(k); if (!L) this.raster.set(k, (L = [])); L.push([x, z, r]); } }
  /** plattgetretenes Gras: rings um die Beute wächst nichts darüber */
  platt(x, z) { const L = this.raster.get(Math.floor(x) + ':' + Math.floor(z)); if (L) for (const [a, b, r] of L) if (Math.hypot(a - x, b - z) < r + 0.32) return true; return false; }

  /** Nächste Fundstelle, an der für diesen Bot noch etwas liegt */
  ziel(s, maxD, filter) {
    const w0 = s.weapons[0], brauch = (p) => !p.weg && (p.art === 'waffe' ? !w0 && PRIM.has(p.w.id) : w0 && ((p.art === 'verband' && s.medkits < 2) || (p.art === 'weste' && s.armor < 60) || (p.art === 'munition' && w0.reserve < w0.def.mag * 2)));
    let best = null, bd = maxD; for (const c of this.list) { const d = Math.hypot(c.x - s.pos.x, c.z - s.pos.z); if (d < bd && (!filter || filter(c)) && c.dinge.some(brauch)) { bd = d; best = c; } }
    return best ? { c: best, d: bd } : null;
  }

  /** Kleinteil nehmen (Waffen: Player.pickUp bzw. Bot). Liefert den Meldungstext oder null, wenn man es nicht brauchen kann */
  nimm(s, p) {
    if (p.art === 'verband') { s.medkits = (s.medkits || 0) + 1; G.pickups.remove(p); return 'Verbandtasche eingesteckt'; }
    if (p.art === 'weste') { if (s.armor >= 100) return null; s.armor = 100; G.pickups.remove(p); return 'Schutzweste angezogen'; }
    if (p.art === 'munition') { if (!auffuellen(s)) return null; G.pickups.remove(p); return 'Munition aufgefüllt'; }
    const w = passendeWaffe(s, p.slot, p.id), n = ATT[p.slot][p.id].name, T = s.tasche || (s.tasche = []);
    if (!w) { if (T.length >= TASCHE) return null; T.push({ slot: p.slot, id: p.id }); G.pickups.remove(p); return `${n} eingesteckt`; }
    const alt = w.montiere(p.slot, p.id), pos = p.pos.clone(), q = p.q; G.pickups.remove(p);
    if (alt) { if (T.length < TASCHE) T.push({ slot: p.slot, id: alt }); else { const o = G.pickups.lege({ art: 'aufsatz', slot: p.slot, id: alt }, pos.x, pos.y, pos.z, 0); o.q.copy(q); } }
    return `${n} angebracht (${w.def.name})`;
  }

  update() {
    // Bots nehmen Kleinteile im Vorbeigehen mit (jedes Bild ein Teil der Bots)
    const L = G.soldiers; for (let i = this.n++ % 8; i < L.length; i += 8) {
      const s = L[i]; if (!s.alive || s.isPlayer) continue;
      for (const c of this.list) { if (Math.abs(c.x - s.pos.x) > 2.6 || Math.abs(c.z - s.pos.z) > 2.6) continue; for (const p of c.dinge) if (!p.weg && p.art !== 'waffe' && p.art !== 'aufsatz' && Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z) < 1.5 && (p.art !== 'verband' || s.medkits < 3) && (p.art !== 'weste' || s.armor < 60)) this.nimm(s, p); }
    }
  }
}
/** Eingesteckte Aufsätze an freie Plätze der Waffe w setzen; liefert die Namen */
export function ausTasche(s, w) { const T = s.tasche || [], neu = []; for (let i = T.length - 1; i >= 0; i--) { const { slot, id } = T[i]; if (!w.att[slot] && FITS[w.id]?.[slot]?.includes(id)) { w.montiere(slot, id); T.splice(i, 1); neu.push(ATT[slot][id].name); } } return neu; }

/** Schrumpfende Zone: Wartezeit, dann Schrumpfen auf einen zufälligen Kreis innerhalb des alten; außerhalb Schaden pro Sekunde */
const PHASES = [{ wait: 80, shrink: 55, f: 0.6, dps: 1.5 }, { wait: 60, shrink: 45, f: 0.55, dps: 3 }, { wait: 50, shrink: 40, f: 0.5, dps: 5 },
  { wait: 40, shrink: 35, f: 0.45, dps: 8 }, { wait: 30, shrink: 30, f: 0.35, dps: 12 }, { wait: 25, shrink: 25, f: 0.0, dps: 20 }];

export class Zone {
  constructor(scene) {
    const size = G.terrain.size;
    this.cx = 0; this.cz = 0; this.r = G.map.zoneR ?? size * 0.72;
    this.ts = G.map.zoneTime ?? 1;   // Zeitfaktor: große Karten brauchen längere Phasen
    this.phase = 0; this.state = 'wait'; this.t = PHASES[0].wait * this.ts;
    this.from = { cx: this.cx, cz: this.cz, r: this.r };
    this.to = this._next(this.from, PHASES[0].f);
    this.acc = 0;
    // Zonenwand: unten kräftiger Schein, nach oben auslaufend; feine Schlieren ziehen aufwärts. Aus der Ferne zart, aus der Nähe deutlich
    this.zeit = { value: 0 }; this.boden = { value: 0 };
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 160, 1, true), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, uniforms: { t: this.zeit, b: this.boden },
      vertexShader: 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float t, b; varying vec3 vP; float h1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
        void main() { float d = distance(vP, cameraPosition), y = vP.y - b; vec2 q = vec2(vP.x * 0.35 + vP.z * 0.35, y * 0.11 - t * 0.55);
          float w = n1(q) * 0.6 + n1(q * vec2(2.7, 2.1) + 7.0) * 0.4, hoch = 1.0 - smoothstep(4.0, 74.0, y), nah = 1.0 - smoothstep(25.0, 160.0, d);
          float a = hoch * (0.05 + 0.13 * nah) * (0.55 + 0.9 * w) + exp(-max(y, 0.0) * 0.12) * 0.05 * nah; a *= smoothstep(0.4, 5.0, d) * 0.85 + 0.15;
          gl_FragColor = vec4(vec3(0.16, 0.36, 0.72) * (1.0 + 0.6 * w), clamp(a, 0.0, 0.5)); }` }));
    this.mesh.renderOrder = 3; scene.add(this.mesh);
    this._sync();
  }

  _next(c, f) {
    const r2 = c.r * f, half = G.terrain.size / 2 - 10;
    for (let i = 0; i < 40; i++) {
      const a = rand(0, 6.28), d = Math.sqrt(Math.random()) * (c.r - r2) * 0.9;
      const cx = THREE.MathUtils.clamp(c.cx + Math.cos(a) * d, -half + r2 * 0.5, half - r2 * 0.5), cz = THREE.MathUtils.clamp(c.cz + Math.sin(a) * d, -half + r2 * 0.5, half - r2 * 0.5);
      if (G.terrain.heightAt(cx, cz) > wasserHoehe(cx, cz) + 0.3 || r2 > 40) return { cx, cz, r: r2 };
    }
    return { cx: c.cx, cz: c.cz, r: r2 };
  }
  get dps() { return PHASES[Math.min(this.phase, PHASES.length - 1)].dps; }
  inside(x, z, m = 0) { return Math.hypot(x - this.cx, z - this.cz) < this.r - m; }

  update(dt) {
    this.t -= dt;
    if (this.state === 'wait' && this.t <= 0 && this.phase < PHASES.length) {
      this.state = 'shrink'; this.t = PHASES[this.phase].shrink * this.ts; this.from = { cx: this.cx, cz: this.cz, r: this.r };
      if (G.hud) G.hud.notify('Die Zone zieht sich zusammen!', 'bad');
    } else if (this.state === 'shrink') {
      const T = PHASES[this.phase].shrink * this.ts, k = 1 - Math.max(0, this.t) / T;
      this.cx = this.from.cx + (this.to.cx - this.from.cx) * k; this.cz = this.from.cz + (this.to.cz - this.from.cz) * k; this.r = this.from.r + (this.to.r - this.from.r) * k;
      if (this.t <= 0) {
        this.phase++;
        this.state = 'wait';
        const P = PHASES[Math.min(this.phase, PHASES.length - 1)];
        this.t = this.phase < PHASES.length ? P.wait * this.ts : 1e9;
        if (this.phase < PHASES.length) this.to = this._next({ cx: this.cx, cz: this.cz, r: this.r }, P.f);
      }
    }
    this.zeit.value = G.time; const c = G.camera.position, hb = Math.max(0, G.terrain.heightAt(c.x, c.z)); this.boden.value += (hb - this.boden.value) * Math.min(1, dt * 1.5);   // auf Bergen beginnt der Schein am Hang, nicht auf Meereshöhe
    this._sync();
    // Schaden außerhalb
    this.acc += dt;
    if (this.acc >= 1) {
      this.acc = 0;
      for (const s of G.soldiers) if (s.alive && !this.inside(s.pos.x, s.pos.z)) s.damage(this.dps, null, { weapon: 'Zone' });
    }
  }
  _sync() { this.mesh.position.set(this.cx, 40, this.cz); this.mesh.scale.set(Math.max(0.5, this.r), 220, Math.max(0.5, this.r)); }
  dispose() { this.mesh.parent && this.mesh.parent.remove(this.mesh); }
}
