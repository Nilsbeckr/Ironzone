"""Bergpanorama (360°): Gebirge aus Rauschen, von Regen und Schwerkraft abgetragen (numpy), mit Wald besetzt und in Cycles als Rundbild gerechnet.
Blender --background --factory-startup --python tools/blender/berge.py -- <alpen|wueste> <Zielordner> [Breite] [Proben]
Ergebnis: <art>_farbe.webp Farbe ohne Licht + Deckung; <art>_licht.webp drei Streifen übereinander: Sonnenlicht mit Schlagschatten, Himmelslicht (beide als Wurzel), Entfernung (Wurzel, 0…8 km), alle mit der Deckung malgenommen. Die Sonne steht bei u = 0,5; das Spiel dreht das Bild zur Sonne der Karte."""
import bpy, sys, os, math, time, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; art, ziel = A[0], A[1]; W = int(A[2]) if len(A) > 2 else 8192; SP = int(A[3]) if len(A) > 3 else 48; alp = art == 'alpen'; rng = np.random.default_rng(8 if alp else 21); t0 = time.time()
TIEF = float(os.environ.get('TIEF', 1)); SCHNELL = 'SCHNELL' in os.environ; SEITE = 12600.0; HOCH = 20.0; UNTEN = -1.5   # Meter; Bildhöhe in Grad
def rausch(n, zellen, seed):
    """Gradientenrauschen n×n"""
    r = np.random.default_rng(seed); w = r.random((zellen + 2, zellen + 2)) * 2 * math.pi; gx, gy = np.cos(w), np.sin(w); u = np.linspace(0, zellen, n, endpoint=False); i = u.astype(int); f = (u - i).astype(np.float32); s = f * f * f * (f * (f * 6 - 15) + 10); I, J = np.meshgrid(i, i, indexing='ij'); fx, fy = np.meshgrid(f, f, indexing='ij'); sx, sy = np.meshgrid(s, s, indexing='ij')
    d = lambda a, b: gx[I + a, J + b] * (fx - a) + gy[I + a, J + b] * (fy - b); return ((d(0, 0) * (1 - sx) + d(1, 0) * sx) * (1 - sy) + (d(0, 1) * (1 - sx) + d(1, 1) * sx) * sy).astype(np.float32) * 1.5
def fbm(n, z, o, seed, grat=False, g=0.5):
    y = np.zeros((n, n), np.float32); a, s, vor = 1.0, 0, 1.0
    for k in range(o):
        if z * 2 ** k * 2 > n: break
        r = rausch(n, z * 2 ** k, seed + k * 7)
        if grat: r = (1 - np.abs(r) * 1.5) ** 2 * vor; vor = np.clip(r * 1.6, 0, 1)
        y += r * a; s += a; a *= g
    return y / s
def lies(F, x, y): n = F.shape[0]; x, y = np.clip(x, 0, n - 1.001), np.clip(y, 0, n - 1.001); i, j = x.astype(int), y.astype(int); u, v = x - i, y - j; return ((F[i, j] * (1 - u) + F[i + 1, j] * u) * (1 - v) + (F[i, j + 1] * (1 - u) + F[i + 1, j + 1] * u) * v).astype(np.float32)
def groesser(F, n): u = np.linspace(0, F.shape[0] - 1, n); X, Y = np.meshgrid(u, u, indexing='ij'); return lies(F, X, Y)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def regen(h, zelle, runden, kc, ks, kd):
    """Wasser läuft über virtuelle Rohre in die Nachbarzellen, löst Gestein und lagert es ab; steile Halden rutschen nach"""
    h = h.copy(); d = np.zeros_like(h); s = np.zeros_like(h); f = np.zeros((4,) + h.shape, np.float32); dt = 0.02 * zelle / 6; g = 9.81; ver = lambda A, k: (np.roll(A, 1, 0), np.roll(A, -1, 0), np.roll(A, 1, 1), np.roll(A, -1, 1))[k]
    for r in range(runden):
        d += dt * 0.012 * zelle; H = h + d
        for k in range(4): f[k] = np.maximum(0, f[k] * 0.995 + dt * g * (H - ver(H, k)) * zelle * 0.8)
        K = np.minimum(1, d * zelle * zelle / (f.sum(0) * dt + 1e-6)); f *= K; ein = np.roll(f[1], 1, 0) + np.roll(f[0], -1, 0) + np.roll(f[3], 1, 1) + np.roll(f[2], -1, 1); d2 = np.maximum(0, d + dt * (ein - f.sum(0)) / zelle ** 2); m = np.maximum(0.02, (d + d2) * 0.5); d = d2
        u = (np.roll(f[1], 1, 0) - f[0] + f[1] - np.roll(f[0], -1, 0)) / (2 * zelle * m); v = (np.roll(f[3], 1, 1) - f[2] + f[3] - np.roll(f[2], -1, 1)) / (2 * zelle * m); u, v = np.clip(u, -9, 9), np.clip(v, -9, 9); gx, gy = np.gradient(h, zelle); st = np.sqrt(gx * gx + gy * gy); st = st / np.sqrt(1 + st * st)
        C = kc * np.maximum(0.03, st) * np.sqrt(u * u + v * v) * np.clip(d * 1.2, 0, 1); a = C - s; ab = np.where(a > 0, ks * a, kd * a); h -= ab; s += ab
        if r % 2 == 0:
            I, J = np.indices(h.shape, np.float32); s = lies(s, I - u * dt / zelle * 2, J - v * dt / zelle * 2)
        d *= 1 - 0.012
        if r % 4 == 0:   # Halden
            ta = zelle * (0.95 if alp else 1.25)
            for k in range(4): e = h - ver(h, k); q = np.clip(e - ta, 0, None) * 0.12; h -= q; h += np.roll(q, (-1, 1, -1, 1)[k], (0, 0, 1, 1)[k])
    return h
def runsen(h, zelle, weite, tiefe, okt, seed, stark=0.5):
    """Runsen und Grate entlang der Falllinie: je Stufe Wellen quer zum Gefälle, deren Richtung dem schon eingeschnittenen Hang folgt"""
    n = h.shape[0]; I, J = np.meshgrid(np.arange(n, dtype=np.float32), np.arange(n, dtype=np.float32), indexing='ij'); rr = np.random.default_rng(seed); o = np.zeros_like(h)
    for k in range(okt):
        gx, gy = np.gradient(h + o, zelle); l = np.sqrt(gx * gx + gy * gy) + 1e-5; qx, qy = -gy / l, gx / l; m = ss(0.12, 0.75, l); w = weite / 2 ** k; z = zelle / w; c = int(n * z) + 4; jx, jy = (rr.random((c, c)).astype(np.float32) * 0.8 + 0.1 for _ in range(2)); u, v = I * z, J * z; iu, iv = u.astype(int), v.astype(int); fu, fv = u - iu, v - iv; su = np.zeros_like(h); sw = np.zeros_like(h)
        for a in (-1, 0, 1):
            for b in (-1, 0, 1): dx, dy = fu - a - jx[iu + a, iv + b], fv - b - jy[iu + a, iv + b]; g = np.exp(-(dx * dx + dy * dy) * 2.2); su += np.cos((dx * qx + dy * qy) * 6.2832 * 1.25) * g; sw += g
        o += (1 - 2 * np.abs(su / sw)) * m * tiefe * stark ** k if k == 0 else (su / sw) * m * tiefe * stark ** k
    return h + o
# ---- Grundform: Ring aus Vorbergen und Hauptkämmen um ein weites Tal
n = 512; ko = lambda n: np.meshgrid(*(np.linspace(-SEITE / 2, SEITE / 2, n, dtype=np.float32),) * 2, indexing='ij'); X, Y = ko(n); R = np.hypot(X, Y); wx, wy = fbm(n, 5, 4, 3) * 60, fbm(n, 5, 4, 91) * 60; I, J = np.indices((n, n), np.float32); kamm = lies(fbm(n, 5, 7, 40, True), I + wx * 0.45, J + wy * 0.45); breit = fbm(n, 3, 3, 17) * 0.5 + 0.5
if alp: h = kamm ** 1.25 * (300 * ss(900, 2300, R) + 1150 * ss(1900, 4500, R) * (0.5 + 0.8 * breit)) + ss(800, 3200, R) * 190 * breit + fbm(n, 9, 5, 5) * 40
else:   # Tafelberge: Stufen aus harten und weichen Schichten
    h0 = kamm * 0.6 + breit * 0.75; h = 620 * ss(1000, 3600, R) * h0; st = 95.0; t = h / st + fbm(n, 7, 4, 66) * 0.35; h = (np.floor(t) + ss(0.52, 0.86, t - np.floor(t))) * st * 0.75 + h * 0.35 + fbm(n, 12, 5, 5) * 18
h = regen(h.astype(np.float32), SEITE / n, 170, 0.75, 0.35, 0.25); h = groesser(h, 1024) + fbm(1024, 40, 5, 71, True) * 26 * ss(1100, 2600, groesser(R, 1024)); h = regen(h, SEITE / 1024, 130, 0.42, 0.3, 0.25)
N = 2048; X, Y = ko(N); R = np.hypot(X, Y); h = groesser(h, N); sb = np.hypot(*np.gradient(h, SEITE / N)); h = runsen(h, SEITE / N, 640, (52 if alp else 16) * TIEF, 5, 4, 0.44);  gx, gy = np.gradient(h, SEITE / N); st = np.hypot(gx, gy); steil = ss(0.55, 1.15, st); h += (fbm(N, 130, 4, 12, True, 0.55) - 0.5) * (4 + 16 * steil) + fbm(N, 420, 2, 9) * 4 * steil; gx, gy = np.gradient(h, SEITE / N); st = np.hypot(gx, gy)
neig = X * 0.11 - Y * 0.07 + fbm(N, 8, 4, 201) * 120   # Lage der Gesteinsschichten: leicht gekippt und verbogen
if alp:   # Felsbänder: harte Schichten bilden Wände, weiche dazwischen Absätze, auf denen Schutt, Gras und Schnee liegen bleiben
    for lam, a, sd in ((190, 0.72, 1), (78, 0.68, 2), (35, 0.52, 3)):
        t = (h + neig) / lam + fbm(N, 20, 5, 210 + sd) * 0.95; q = t - np.floor(t); wo = ss(0.55, 0.95, st) * ss(-0.16, 0.24, fbm(N, 14, 4, 220 + sd)) * ss(950, 1500, R); h += wo * a * lam * (ss(0.34, 0.90, q) - q)
    gx, gy = np.gradient(h, SEITE / N); st = np.hypot(gx, gy); steil = ss(0.7, 1.3, st); h += (fbm(N, 90, 5, 231, True, 0.6) - 0.45) * 17 * steil * ss(950, 1500, R)
    for _ in range(3): h = np.minimum(h, sum(np.roll(h, (a, b), (0, 1)) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b) / 8 + 6.5)   # einzelne Zacken auf den Graten abbrechen
    gx, gy = np.gradient(h, SEITE / N); st = np.hypot(gx, gy)
wz = lambda f, n: sum(np.roll(f, k, 0) for k in range(-n, n + 1)) / (2 * n + 1); wz2 = lambda f, n: wz(wz(f, n).T, n).T; mulde = ss(3, 17, wz2(wz2(h, 5), 4) - h)   # Rinnen und Kare: hier sammeln sich Schutt und Schnee
print('Gelände %.0fs' % (time.time() - t0), h.min(), h.max())
# ---- Farbe
G = lambda c: np.array([(v / 255) ** 2.2 for v in c], np.float32); fl = fbm(N, 60, 5, 33) * 0.5 + 0.5; fein = fbm(N, 300, 3, 34) * 0.5 + 0.5; hs = lambda c, k: c[None, None] * k[..., None]
if alp:
    wiese = hs(G((118, 114, 78)), 0.75 + 0.5 * fl); la1 = lies(rausch(N, 512, 240)[:, :2] * 0.5 + 0.5, np.clip((h + neig) * 1.1 + 300, 0, N - 2), 0 * h); la2 = lies(rausch(N, 512, 241)[:, :2] * 0.5 + 0.5, np.clip((h + neig) * 0.45 + 300, 0, N - 2), 0 * h)
    fels = (G((133, 129, 122)) * (1 - ss(0.45, 0.75, la1))[..., None] + G((156, 146, 128)) * ss(0.45, 0.75, la1)[..., None]) * (0.50 + 0.42 * fein + 0.24 * fl + 0.34 * la2 + 0.16 * fbm(N, 26, 4, 251) - 0.22 * mulde)[..., None]; schutt = hs(G((150, 144, 132)), 0.8 + 0.3 * fein); boden = hs(G((66, 66, 46)), 0.8 + 0.4 * fl); grenze = 600 + (fl - 0.5) * 340; waldig = (1 - ss(grenze - 60, grenze + 120, h)) * (1 - ss(0.85, 1.25, sb)) * (1 - ss(1.7, 2.6, st)); c = wiese * 1; m = ss(0.7, 1.05, st + (fein - 0.5) * 0.35 + ss(700, 1150, h) * 0.4)[..., None]; c = c * (1 - m) + fels * m; m = (ss(0.42, 0.62, st) * (1 - ss(0.85, 1.05, st)) * ss(320, 620, h) * 0.85)[..., None]; c = c * (1 - m) + schutt * m; m = (mulde * (1 - ss(1.5, 2.3, st)) * ss(250, 480, h) * 0.75)[..., None]; c = c * (1 - m) + schutt * m; wald = waldig * ss(0.24, 0.4, fl + 0.18 * ss(900, 2200, R)) ; c = c * (1 - 0.88 * wald[..., None]) + boden * 0.88 * wald[..., None]
    sn = (ss(860, 1080, h + (fl - 0.5) * 260 + mulde * 330) * (1 - ss(0.95 + mulde * 0.7, 1.5 + mulde * 0.9, st)))[..., None]; c = c * (1 - sn) + G((236, 240, 245)) * sn
else:
    b = h / 13 + fbm(N, 14, 3, 8) * 1.6; ba = 0.5 + 0.5 * np.sin(b * 2.1) * np.sin(b * 0.77 + 1); sand = hs(G((196, 168, 126)), 0.8 + 0.35 * fl); fels = G((166, 122, 86)) * (1 - ba[..., None]) + G((128, 92, 68)) * ba[..., None]; fels = fels * (0.75 + 0.45 * fein)[..., None]; m = ss(0.35, 0.75, st + (fein - 0.5) * 0.2)[..., None]; c = sand * (1 - m) + fels * m; wald = 0 * h
np.save(os.path.join(ziel, art + '_h.npy'), h[::4, ::4])
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def netz(name, v, f):
    me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(len(f), dtype=np.int32) * f.shape[1]); me.polygons.foreach_set('loop_total', np.full(len(f), f.shape[1], np.int32)); me.update(); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); return me
def farbe(me, c): a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([c.reshape(-1, 3), np.ones((c.size // 3, 1), np.float32)], 1).astype(np.float32).ravel())
ix = np.arange(N * N).reshape(N, N); q = np.stack([ix[:-1, :-1], ix[1:, :-1], ix[1:, 1:], ix[:-1, 1:]], -1)[(R[:-1, :-1] > 750) & (R[:-1, :-1] < 6250)]; hk = h - R * R / 1.7e7; me = netz('land', np.stack([X, Y, hk], -1).reshape(-1, 3), q); farbe(me, c); ka = me.attributes.new('k', 'FLOAT', 'POINT'); ka.data.foreach_set('value', np.ones(len(me.vertices), np.float32)); la = bpy.data.objects.new('land', me); sc.collection.objects.link(la)
if alp:   # Wald: Fichten und Laubbäume als Kopien an Punkten, vorn dicht, hinten größer und seltener
    def baum(name, laub, seed):
        r = np.random.default_rng(seed); v, f, cc = [], [], []; K = 9; o = 0
        for s in range(5 if not laub else 3):
            if laub: z0, z1, r0 = 2 + s * 2.4, 6.5 + s * 2.3, [3.6, 4.2, 2.6][s]; p = [[0, 0, z0]] + [[math.cos(a) * r0 * r.uniform(.8, 1.15), math.sin(a) * r0 * r.uniform(.8, 1.15), (z0 + z1) / 2 + r.uniform(-.8, .8)] for a in np.arange(K) / K * 6.283] + [[0, 0, z1]]; fs = [[0, 1 + (i + 1) % K, 1 + i] for i in range(K)] + [[K + 1, 1 + i, 1 + (i + 1) % K] for i in range(K)]
            else: z0, z1, r0 = 1.5 + s * 2.6, 7 + s * 2.7, 3.1 * (1 - s / 5.6); p = [[math.cos(a) * r0 * r.uniform(.62, 1.15), math.sin(a) * r0 * r.uniform(.62, 1.15), z0 + r.uniform(-.7, .5)] for a in np.arange(K) / K * 6.283] + [[0, 0, z1]]; fs = [[K, i, (i + 1) % K] for i in range(K)]
            v += p; f += [[a + o for a in t] for t in fs]; o += len(p)
        g = netz(name, np.array(v, float), np.array(f)); k = np.array(v)[:, 2] / max(1e-6, np.array(v)[:, 2].max()); farbe(g, (G((76, 86, 50)) if laub else G((46, 58, 42)))[None] * (0.55 + 0.75 * k)[:, None] * r.uniform(0.85, 1.15)); return g
    M = 1500000 if not SCHNELL else 500000; x, y = rng.uniform(-6200, 6200, M), rng.uniform(-6200, 6200, M); r = np.hypot(x, y); k = N / SEITE; w = lies(wald.astype(np.float32), (x + SEITE / 2) * k, (y + SEITE / 2) * k); z = lies(hk.astype(np.float32), (x + SEITE / 2) * k, (y + SEITE / 2) * k); fll = lies(fl, (x + SEITE / 2) * k, (y + SEITE / 2) * k); da = (r > 780) & (r < 5600) & (rng.random(M) < np.clip(w * 1.35 + 0.035 * (r < 2600), 0, 1) * np.clip(1.3 - r / 7500, 0.3, 1)); x, y, z, r, fll = x[da], y[da], z[da], r[da], fll[da]; laub = rng.random(len(x)) < np.clip(1.25 - z / 260 - fll * 0.8, 0.04, 0.75); print('Bäume', len(x))
    def gruppe(vorbild):
        ng = bpy.data.node_groups.new('w', 'GeometryNodeTree'); ng.interface.new_socket('G', in_out='INPUT', socket_type='NodeSocketGeometry'); ng.interface.new_socket('G', in_out='OUTPUT', socket_type='NodeSocketGeometry'); T = ng.nodes; L = ng.links.new; e, a = T.new('NodeGroupInput'), T.new('NodeGroupOutput'); mp = T.new('GeometryNodeMeshToPoints'); ip = T.new('GeometryNodeInstanceOnPoints'); oi = T.new('GeometryNodeObjectInfo'); na = T.new('GeometryNodeInputNamedAttribute'); na.data_type = 'FLOAT_VECTOR'; na.inputs[0].default_value = 'gr'; nr = T.new('GeometryNodeInputNamedAttribute'); nr.data_type = 'FLOAT_VECTOR'; nr.inputs[0].default_value = 'dr'; L(e.outputs[0], mp.inputs[0]); L(mp.outputs[0], ip.inputs['Points']); oi.inputs[0].default_value = vorbild; L(oi.outputs['Geometry'], ip.inputs['Instance']); L(na.outputs[0], ip.inputs['Scale']); L(nr.outputs[0], ip.inputs['Rotation']); L(ip.outputs[0], a.inputs[0]); return ng
    for i in range(6):
        l = i >= 4; sel = (laub == l) & (np.arange(len(x)) % (2 if l else 4) == i % (2 if l else 4)); vo = bpy.data.objects.new('b%d' % i, baum('b%d' % i, l, i)); sc.collection.objects.link(vo); vo.location = (0, 0, -9000); m = int(sel.sum()); pm = bpy.data.meshes.new('p'); pm.vertices.add(m); pm.vertices.foreach_set('co', np.stack([x[sel], y[sel], z[sel] - 0.6], -1).astype(np.float32).ravel()); s = rng.uniform(0.75, 1.5, m) * (1 + r[sel] / 9000); at = pm.attributes.new('gr', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', np.stack([s * 1.05, s * 1.05, s * rng.uniform(0.9, 1.25, m)], -1).astype(np.float32).ravel()); at = pm.attributes.new('dr', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', np.stack([0 * s, 0 * s, rng.random(m) * 6.28], -1).astype(np.float32).ravel()); po = bpy.data.objects.new('p%d' % i, pm); sc.collection.objects.link(po); md = po.modifiers.new('g', 'NODES'); md.node_group = gruppe(vo)
def stoff(art_):
    m = bpy.data.materials.new(art_); m.use_nodes = True; T = m.node_tree; T.nodes.clear(); o = T.nodes.new('ShaderNodeOutputMaterial'); L = T.links.new
    # Feinheiten, für die das Netz (6 m) zu grob ist: Körnung und Blöcke, an steilen Stellen Schichtung und Risse. Attribut k: 1 auf dem Gelände, 0 auf Bäumen
    N_ = T.nodes.new; ge = N_('ShaderNodeNewGeometry'); sz = N_('ShaderNodeSeparateXYZ'); L(ge.outputs['Normal'], sz.inputs[0]); la_ = N_('ShaderNodeAttribute'); la_.attribute_name = 'k'
    def mr(ein, a, b, c, d): q = N_('ShaderNodeMapRange'); q.interpolation_type = 'SMOOTHSTEP'; L(ein, q.inputs[0]); [setattr(q.inputs[i + 1], 'default_value', v) for i, v in enumerate((a, b, c, d))]; return q.outputs[0]
    def rechne(op, a, b): q = N_('ShaderNodeMath'); q.operation = op; [L(v, q.inputs[i]) if hasattr(v, 'links') else setattr(q.inputs[i], 'default_value', v) for i, v in enumerate((a, b))]; return q.outputs[0]
    def rau(sk, det, ro, vek=None):
        q = N_('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = 1.0; q.inputs['Detail'].default_value = det; q.inputs['Roughness'].default_value = ro; mp = N_('ShaderNodeMapping'); mp.inputs['Scale'].default_value = sk if isinstance(sk, tuple) else (sk, sk, sk); L(ge.outputs['Position'], mp.inputs[0]); L(mp.outputs[0], q.inputs['Vector']); return q.outputs[0]
    steil = mr(sz.outputs[2], 0.88, 0.60, 0, 1); korn = rau(0.075, 8, 0.66); band = rau((0.010, 0.010, 0.13), 7, 0.62); riss = rau((0.030, 0.030, 0.006), 8, 0.62)
    fels = rechne('ADD', rechne('MULTIPLY', korn, 0.45), rechne('ADD', rechne('MULTIPLY', band, 0.33), rechne('MULTIPLY', riss, 0.42))); hoehe = N_('ShaderNodeMix'); L(steil, hoehe.inputs[0]); L(korn, hoehe.inputs[2]); L(fels, hoehe.inputs[3])
    if art_ == 'licht':
        d = T.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (0.8, 0.8, 0.8, 1); L(d.outputs[0], o.inputs[0]); b = N_('ShaderNodeBump'); b.inputs['Distance'].default_value = 15.0; L(rechne('MULTIPLY', la_.outputs[2], mr(steil, 0, 1, 0.22, 1.0)), b.inputs['Strength']); L(hoehe.outputs[0], b.inputs['Height']); L(b.outputs[0], d.inputs['Normal']); return m
    e = T.nodes.new('ShaderNodeEmission'); L(e.outputs[0], o.inputs[0])
    if art_ == 'farbe': a = T.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'c'; mu = N_('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs[0].default_value = 1.0; L(a.outputs[0], mu.inputs[6]); g_ = N_('ShaderNodeCombineColor'); q_ = mr(hoehe.outputs[0], 0.30, 0.70, 0.52, 1.50); [L(q_, g_.inputs[i]) for i in range(3)]; L(g_.outputs[0], mu.inputs[7]); L(mu.outputs[2], e.inputs[0])
    else: g = T.nodes.new('ShaderNodeCameraData'); q = T.nodes.new('ShaderNodeMath'); q.operation = 'DIVIDE'; q.inputs[1].default_value = 8000; w = T.nodes.new('ShaderNodeMath'); w.operation = 'SQRT'; L(g.outputs['View Distance'], q.inputs[0]); L(q.outputs[0], w.inputs[0]); L(w.outputs[0], e.inputs[0])
    return m
k = bpy.data.cameras.new('k'); k.type = 'PANO'; k.panorama_type = 'EQUIRECTANGULAR'; k.latitude_min = math.radians(UNTEN); k.latitude_max = math.radians(UNTEN + HOCH); k.longitude_min = -math.pi; k.longitude_max = math.pi; k.clip_end = 30000; ko_ = bpy.data.objects.new('k', k); ko_.location = (0, 0, float(max(12, h[(R > 700) & (R < 1000)].mean() + 14))); ko_.rotation_euler = (math.pi / 2, 0, 0); sc.collection.objects.link(ko_); sc.camera = ko_   # Blick nach +Y = Bildmitte
s = bpy.data.lights.new('s', 'SUN'); s.energy = math.pi; s.angle = 0.012; so = bpy.data.objects.new('s', s); el = math.radians(40); so.rotation_euler = (math.pi / 2 - el, 0, math.pi); sc.collection.objects.link(so)   # Licht kommt aus +Y (Bildmitte), 40° hoch
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1)
r = sc.render; r.engine = 'CYCLES'; r.resolution_x = W; r.resolution_y = int(W * HOCH / 360); r.film_transparent = True; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '16'; r.dither_intensity = 0; sc.view_settings.view_transform = 'Raw'; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 2; sc.cycles.filter_width = 1.1
sc.cycles.device = 'CPU'; r.threads_mode = 'FIXED'; r.threads = 5; sc.cycles.use_auto_tile = True; sc.cycles.tile_size = 1024   # nie auf der Grafikeinheit: das hat den Rechner zum Neustart gebracht (Bildausgabe blockiert)
def lauf(name, mat, sonne, himmel, proben, view='Raw'):
    sc.cycles.use_denoising = mat == 'licht' and himmel > 0 and not SCHNELL; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.cycles.denoising_use_gpu = False
    m = stoff(mat); [(o.data.materials.clear(), o.data.materials.append(m)) for o in sc.objects if o.type == 'MESH']; so.hide_render = not sonne; bg.inputs[1].default_value = himmel; sc.cycles.samples = proben; sc.view_settings.view_transform = view; r.filepath = os.path.join(ziel, art + '_' + name + '.png'); bpy.ops.render.render(write_still=True); print(name, '%.0fs' % (time.time() - t0), flush=True)
lauf('a', 'farbe', False, 0, SP, 'Standard'); lauf('s', 'licht', True, 0, SP)
if not SCHNELL: lauf('h', 'licht', False, 1.0, SP); lauf('d', 'weit', False, 0, 8)
def hol(n): im = bpy.data.images.load(os.path.join(ziel, art + '_' + n + '.png')); im.colorspace_settings.name = 'Non-Color'; a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)
def sichere(name, a): im = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(a.astype(np.float32).ravel()); sc.view_settings.view_transform = 'Raw'; r.image_settings.file_format = 'WEBP'; r.image_settings.color_mode = 'RGBA'; r.image_settings.quality = 93; im.save_render(os.path.join(ziel, art + '_' + name + '.webp'), scene=sc)
if SCHNELL:   # Schaubild: Farbe mit Sonne und Himmel, wie es im Spiel ungefähr aussieht
    a, q = hol('a'), hol('s'); al = a[..., 3:4]; b = np.clip((a[..., :3] / np.maximum(al, 0.01)) ** 2.2 * (q[..., :1] / np.maximum(al, 0.01) * np.array([3.0, 2.8, 2.4]) + np.array([0.42, 0.5, 0.62])), 0, 1) ** (1 / 2.2); b = b * al + np.array([0.72, 0.8, 0.9]) * (1 - al); sichere('schau', np.concatenate([b, np.ones_like(al)], -1))
if not SCHNELL:
    a = hol('a'); al = a[..., 3]; sichere('farbe', a); st = [np.clip(hol('d')[..., 0], 0, 1), np.sqrt(np.clip(hol('h')[..., 0], 0, 1)), np.sqrt(np.clip(hol('s')[..., 0], 0, 1))]; g = np.concatenate([q * al for q in st], 0); sichere('licht', np.stack([g, g, g, np.ones_like(g)], -1))
print('fertig %.0fs' % (time.time() - t0), 'Höhe Bild', r.resolution_y)
