"""Säcke aus der Stoffsimulation: Eine vernähte Hülle wird mit fester Füllmenge (Sand, Korn) aufgeblasen, sackt unter dem eigenen Gewicht zusammen, liegt auf den Nachbarn darunter
und wird von denen darüber flachgedrückt. Falten, Säume und Druckstellen entstehen dabei von selbst.
bash tools/blender/rechne.sh saecke.py <Schauordner> [nur=sand0,korn1] -> src/world/forms/saecke.bin (cm, y nach oben, Fußpunkt Mitte unten) und Schaubilder
Teile: sand0…3 Sandsack in der Mauer · oben0…1 Sandsack der obersten Lage · korn0…2 liegender Kornsack · steh0…1 stehender offener Sack, steh0f… sein Inhalt"""
import bpy, sys, os, math, time, json, pickle, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from form import schreibe, rausch
from mathutils.bvhtree import BVHTree
A = sys.argv[sys.argv.index('--') + 1:]; schau = A[0]; nur = A[1][4:].split(',') if len(A) > 1 else None; t0 = time.time(); LAGER = os.path.join(schau, 'saecke.pkl'); FERTIG = pickle.load(open(LAGER, 'rb')) if os.path.exists(LAGER) else {}
D = 0.1   # 1 Einheit in Blender = 1 dm: die Stoffsimulation rechnet in dieser Größe am ruhigsten

def huelle(L, B, nx, ny, saum=0.25, bauch=0.45, r=None):
    """zwei Lagen Stoff, ringsum vernäht; an den kurzen Seiten steht der Saum einlagig über. L, B: Maße der leeren, flachen Hülle"""
    v, f = [], []; X = np.linspace(-L / 2, L / 2, nx + 1); Y = np.linspace(-B / 2, B / 2, ny + 1); o = np.zeros((nx + 1, ny + 1), int); u = np.zeros((nx + 1, ny + 1), int)
    for i, x in enumerate(X):
        for j, y in enumerate(Y):
            k = (1 - (2 * x / L) ** 4) * (1 - (2 * y / B) ** 4); z = bauch * k; w = 0 if r is None else r.normal(0, 0.012); o[i, j] = u[i, j] = len(v); v.append((x + w, y, z))
            if 0 < i < nx and 0 < j < ny: u[i, j] = len(v); v.append((x, y + w, -z))
    for i in range(nx):
        for j in range(ny): f.append((o[i, j], o[i + 1, j], o[i + 1, j + 1], o[i, j + 1])); f.append((u[i, j], u[i, j + 1], u[i + 1, j + 1], u[i + 1, j]))
    if saum:
        for i, s in ((0, -1), (nx, 1)):
            vor = [o[i, j] for j in range(ny + 1)]
            for k in (1, 2):
                neu = []
                for j in range(ny + 1): neu.append(len(v)); v.append((s * (L / 2 + saum * k / 2), Y[j] * 0.995, 0))
                for j in range(ny): f.append((vor[j], neu[j], neu[j + 1], vor[j + 1]) if s > 0 else (vor[j], vor[j + 1], neu[j + 1], neu[j]))
                vor = neu
    return np.array(v, float), f

def leere_szene(bilder):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, bilder; sc.render.fps = 25; sc.gravity = (0, 0, -30); return sc
def ding(name, v, f, sc):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], [tuple(int(i) for i in q) for q in f]); me.update(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o
def fest(o, dicke=0.03, reib=25):
    o.modifiers.new('c', 'COLLISION'); c = o.collision; c.thickness_outer = dicke; c.thickness_inner = 0.1; c.cloth_friction = reib; c.damping = 0.6; return o
def platte(sc, z, b=12, n=8, name='p'):
    X = np.linspace(-b, b, n + 1); v = [(x, y, 0) for x in X for y in X]; f = [(i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1) for i in range(n) for j in range(n)]; o = fest(ding(name, v, f, sc)); o.location.z = z; return o
def fahrt(o, *P, achse=2):   # P: (Bild, Höhe)
    for b, z in P: o.location[achse] = z; o.keyframe_insert('location', index=achse, frame=b)

def stoff(o, volumen, bilder, dichte=1.6, biege=0.5, fuell=12.0, steif=45):
    m = o.modifiers.new('stoff', 'CLOTH'); s, c = m.settings, m.collision_settings; s.quality = 6; s.mass = 0.35 * dichte; s.air_damping = 1.5; s.tension_stiffness = s.compression_stiffness = steif; s.shear_stiffness = steif * 0.4; s.bending_stiffness = biege
    s.tension_damping = s.compression_damping = 12; s.shear_damping = 8; s.bending_damping = 0.6; s.use_pressure = True; s.use_pressure_volume = True; s.target_volume = volumen; s.pressure_factor = fuell; s.uniform_pressure_force = 0; s.fluid_density = 0   # (Dichte der Füllung lässt die Simulation explodieren; ihr Gewicht steckt in der Masse des Stoffs)
    c.use_collision = True; c.collision_quality = 2; c.distance_min = 0.03; c.use_self_collision = True; c.self_distance_min = 0.03; c.self_friction = 12; m.point_cache.frame_start, m.point_cache.frame_end = 1, bilder; return m

def lauf(sc, o, bilder):
    t1 = time.time()
    for b in range(1, bilder + 1):
        sc.frame_set(b)
        if b % 12 == 0 or b == bilder:
            e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v); e.to_mesh_clear(); v = v.reshape(-1, 3); print('  Bild', b, '%.1fs' % (time.time() - t1), np.ptp(v, axis=0).round(2), flush=True)
            if not np.ptp(v) < 40: raise SystemExit('Simulation instabil')
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v); f = [tuple(p.vertices) for p in me.polygons]; e.to_mesh_clear(); return v.reshape(-1, 3), f
def umfang(v): return f'{np.ptp(v[:, 0]) * 10:.0f} x {np.ptp(v[:, 1]) * 10:.0f} x {np.ptp(v[:, 2]) * 10:.1f} cm'

def sandsack(seed, unter=None, oben=True, H=1.28):
    """unter: Netz eines fertigen Sacks – er liegt dann zweimal darunter (auf Lücke) und, wenn oben, zweimal darüber"""
    r = np.random.default_rng(seed); n = 78; sc = leere_szene(n); L, B = 6.75 + r.uniform(-.12, .12), 4.15 + r.uniform(-.1, .1); v, f = huelle(L, B, 46, 30, 0.3, r=r); zs = 1.25 if unter is not None else 0.0
    o = ding('sack', v, f, sc); o.location.z = zs + 0.62; o.rotation_euler.z = r.uniform(-.02, .02); bpy.context.view_layer.update(); stoff(o, 22.5 * r.uniform(0.95, 1.05), n); sc.gravity = (r.uniform(-2, 2), r.uniform(-1.5, 1.5), -30)
    platte(sc, 0 if unter is None else -0.1)
    if unter is not None:
        for s in (-1, 1): q = fest(ding('u', *unter, sc)); q.location = (s * 3.12 + r.uniform(-.12, .12), r.uniform(-.12, .12), 0); q.rotation_euler.z = r.uniform(-.05, .05)
    for s in (-1, 1): w = platte(sc, 1.2, 6, 4, 'w'); w.rotation_euler = (0, math.pi / 2, 0); w.location = (s * 4.3, 0, zs + 1.0); fahrt(w, (1, s * 4.3), (34, s * 3.2), (n, s * 3.2), achse=0)   # die Nachbarn in der Reihe rücken heran
    if oben:
        if unter is None: fahrt(platte(sc, 5), (1, 4), (22, 3), (56, H + 0.03), (n, H + 0.03))
        else:
            for s in (-1, 1): q = fest(ding('o', *unter, sc)); q.location = (s * 3.12 + r.uniform(-.12, .12), r.uniform(-.12, .12), 6); q.rotation_euler = (0, 0, r.uniform(-.05, .05) + math.pi); fahrt(q, (1, zs + 4), (22, zs + 3), (56, zs + H), (n, zs + H))
    v, f = lauf(sc, o, n); m = np.array(o.matrix_world); v = v @ m[:3, :3].T + m[:3, 3]; v[:, 2] -= zs; return v, f

def kornsack(seed):
    """Jutesack mit Korn, liegt auf Brettern, der Nachbar lehnt sich ein wenig an"""
    r = np.random.default_rng(seed + 50); n = 70; sc = leere_szene(n); L, B = 7.2 + r.uniform(-.3, .3), 4.6; v, f = huelle(L, B, 48, 32, 0.35, r=r); o = ding('sack', v, f, sc); o.location.z = 1.1; o.rotation_euler = (r.uniform(-.1, .1), r.uniform(-.12, .12), 0); stoff(o, 38 * r.uniform(0.9, 1.06), n, dichte=0.8, biege=0.7, fuell=9); platte(sc, 0)
    sc.gravity = (r.uniform(-3, 3), r.uniform(-4, 4), -30); v, f = lauf(sc, o, n); m = np.array(o.matrix_world); return v @ m[:3, :3].T + m[:3, 3], f

def fein(v, f):
    """Dreiecke, geglättete Normalen, Verschattung in Falten (0…1)"""
    t = np.array([d for q in f for d in ((q[0], q[1], q[2]), (q[0], q[2], q[3]))]); n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); N = np.zeros_like(v); [np.add.at(N, t[:, k], n) for k in range(3)]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    baum = BVHTree.FromPolygons([tuple(p) for p in v], [tuple(int(i) for i in q) for q in t]); r = np.random.default_rng(1); R = r.normal(size=(40, 3)); R /= np.linalg.norm(R, axis=1, keepdims=True); zu = np.zeros(len(v))
    from mathutils import Vector
    for i, (p, q) in enumerate(zip(v, N)):
        k = c = 0
        for d in R:
            w = d @ q
            if w < 0: d = -d; w = -w
            h = baum.ray_cast(Vector(p + q * 0.02), Vector(d), 0.9)[3]; c += w; k += w * (0 if h is None else 1 - h / 0.9)
        zu[i] = k / c
    return t, N, zu

def glatt(v, t, n=22):
    """Falten herausbügeln, Form und Größe behalten (Glätten nach Taubin): Grundlage der Fernform"""
    i = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); i = np.concatenate([i, i[:, ::-1]]); z = np.maximum(np.bincount(i[:, 0], minlength=len(v)), 1)[:, None]; v = np.array(v, float)
    for _ in range(n):
        for l in (0.5, -0.52): s = np.zeros_like(v); np.add.at(s, i[:, 0], v[i[:, 1]]); v = v + l * (s / z - v)
    g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); N = np.zeros_like(v); [np.add.at(N, t[:, k], g) for k in range(3)]; return v, N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)

def stufen(v, f, hi, lo, schmutz=0.0):
    """Nah- und Fernform: vereinfacht, Normalen und Schatten vom feinen Netz übernommen; Ausgabe in cm, y oben"""
    t, N, zu = fein(v, f); aus = {}; v_, N_, zu_ = v, N, zu
    for name, ziel in (('hi', hi), ('lo', lo)):
        v, N = (v_, N_) if name == 'hi' else glatt(v_, t); zu = zu_ if name == 'hi' else zu_ * 0.7; baum = BVHTree.FromPolygons([tuple(p) for p in v], [tuple(int(i) for i in q) for q in t])
        bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; o = ding('d', v, t, sc); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ziel / len(t); dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles()
        p = np.array([q.co[:] for q in me.vertices]); d = np.array([q.vertices[:] for q in me.loop_triangles]); e.to_mesh_clear(); n = np.zeros_like(p); w = np.zeros(len(p)); g = np.cross(p[d[:, 1]] - p[d[:, 0]], p[d[:, 2]] - p[d[:, 0]]); G = np.zeros_like(p); [np.add.at(G, d[:, k], g) for k in range(3)]
        for i, q in enumerate(p):
            for ort, no, idx, ab in sorted(baum.find_nearest_range(q, 0.12) or [baum.find_nearest(q)], key=lambda a: a[3]):   # an dünnen Stellen (Saum) die richtige Seite nehmen
                if idx is not None and np.array(no) @ G[i] > 0: break
            c = t[idx]; a, b, z = (v[k] for k in c); u1, u2, u3 = b - a, z - a, np.array(ort) - a; d11, d12, d22, d31, d32 = u1 @ u1, u1 @ u2, u2 @ u2, u3 @ u1, u3 @ u2; de = d11 * d22 - d12 * d12 or 1e-9; s1 = (d22 * d31 - d12 * d32) / de; s2 = (d11 * d32 - d12 * d31) / de; g3 = np.array([1 - s1 - s2, s1, s2]); n[i] = g3 @ N[c]; w[i] = g3 @ zu[c]
        w = np.clip(w * 1.5, 0, 1) * 0.8 + schmutz * np.clip(1 - p[:, 2] / 1.0, 0, 1) * 0.3; P = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1) * 10; Q = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1); aus[name] = (P, Q, d, None, np.clip(w, 0, 1))
    return aus

def will(n): return nur is None or n in nur or n not in FERTIG
def merke(n, *g): FERTIG[n] = g; os.makedirs(schau, exist_ok=True); pickle.dump(FERTIG, open(LAGER, 'wb')); print(n, umfang(g[0]), '%.0fs' % (time.time() - t0), flush=True)
if will('grund'): merke('grund', *sandsack(1))
def grob(v, f, ziel=520):
    """vereinfachtes Netz der Nachbarsäcke: zum Anstoßen reicht das, und es rechnet zehnmal so schnell"""
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; o = ding('g', v, f, sc); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ziel / (2 * len(f)); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); r = np.array([q.co[:] for q in me.vertices]), [tuple(q.vertices) for q in me.polygons]; e.to_mesh_clear(); return r
G = grob(*FERTIG['grund'])
for i in range(4):
    if will(f'sand{i}'): merke(f'sand{i}', *sandsack(10 + i, G))
for i in range(2):
    if will(f'oben{i}'): merke(f'oben{i}', *sandsack(30 + i, G, False))
for i in range(3):
    if will(f'korn{i}'): merke(f'korn{i}', *kornsack(i))
teile = {n: stufen(*g, 2200, 200, 1.0) for n, g in FERTIG.items() if n != 'grund'}
schreibe('welt', 'saecke', teile)

# ---- Schaubild: ein Stück Mauer und drei Kornsäcke
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; r = np.random.default_rng(3)
def stell(n, x, y, z, w, s, farbe):
    P, Q, d, _, ww = teile[n][s]; v = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1) / 100; o = ding(n, v, d, sc); o.data.polygons.foreach_set('use_smooth', np.ones(len(d), bool)); o.data.normals_split_custom_set_from_vertices(np.stack([Q[:, 0], -Q[:, 2], Q[:, 1]], 1).tolist()); o.location = (x, y, z); o.rotation_euler.z = w
    a = o.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); k = (1 - 0.6 * ww)[:, None] * np.array(farbe)[None]; a.data.foreach_set('color', np.concatenate([k, np.ones((len(k), 1))], 1).astype(np.float32).ravel()); m = bpy.data.materials.new('m'); m.use_nodes = True; T = m.node_tree; b = T.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.95; c = T.nodes.new('ShaderNodeAttribute'); c.attribute_name = 'c'; T.links.new(c.outputs[0], b.inputs['Base Color']); o.data.materials.append(m)
F = [(0.26, 0.22, 0.15), (0.30, 0.26, 0.18), (0.22, 0.19, 0.13), (0.33, 0.29, 0.21)]
for la in range(5):
    for i in range(4 - la % 2): stell(f'oben{i % 2}' if la == 4 else f'sand{int(r.integers(4))}', (i - 1.5 + (la % 2) * 0.5) * 0.625, r.uniform(-.015, .015), la * 0.125, r.uniform(-.05, .05) + (math.pi if r.random() < .5 else 0), 'hi', F[int(r.integers(4))])
for i in range(3): stell(f'korn{i}', 1.75 + i * 0.1, -0.75 + i * 0.55, 0, 0.3 + i * 0.4, 'hi', (0.36, 0.28, 0.17))
for i in range(3): stell(f'sand{i}', -2.2, -0.6 + i * 0.6, 0, 0.2, 'lo', F[i])
b = ding('boden', [(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [(0, 1, 2, 3)], sc); k = bpy.data.cameras.new('k'); k.lens = 42; ko = bpy.data.objects.new('k', k); ko.location = (0.5, -3.6, 1.35); ko.rotation_euler = (math.radians(74), 0, math.radians(3)); sc.collection.objects.link(ko); sc.camera = ko
l = bpy.data.lights.new('s', 'SUN'); l.energy = 4; l.angle = 0.01; lo = bpy.data.objects.new('s', l); lo.rotation_euler = (math.radians(52), 0, math.radians(38)); sc.collection.objects.link(lo); w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.62, 0.85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.7
q = sc.render; q.engine = 'CYCLES'; sc.cycles.device = 'CPU'; q.threads_mode = 'FIXED'; q.threads = 5; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.cycles.denoising_use_gpu = False; q.resolution_x, q.resolution_y = 1280, 720; q.image_settings.file_format = 'JPEG'; q.filepath = os.path.join(schau, 'saecke.jpg'); bpy.ops.render.render(write_still=True); print('fertig %.0fs' % (time.time() - t0))
