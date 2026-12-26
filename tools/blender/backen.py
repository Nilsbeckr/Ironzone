"""Aus hochaufgelösten Modellen (bau.py) spielfertige Netze machen: Hülle legen, vereinfachen, abwickeln, Relief, Farbe, Verdeckung und Rauheit in gemeinsame Karten backen.
bash tools/blender/rechne.sh backen.py <Arbeitsordner> <Satz> [netze|abwickeln|karten|farben|alles] [teil,…]   (farben = nur die letzte Stufe, aus den schon gebackenen Rohkarten)
Arbeitsordner: <teil>.pkl aus ausruestung.py & Co. Ergebnis: src/…/forms/<satz>.bin (eigene Abwicklung) und <Karten>_f/_n/_m.webp
  _f  Farbe (sRGB; wo die Uniformfarbe gilt, ein neutraler Faktor)      _n  links Normale x, rechts Normale y (Grau, je volle Auflösung)
  _m  links Verdeckung, rechts Rauheit: 0 … 0.42 feste Farbe, 0.58 … 1 eingefärbt mit der Uniform
Die Normalen passen genau zu getTangentFrame() von three.js (Ableitungen im Pixel, kein MikkTSpace)."""
import bpy, sys, os, time, math, json, pickle, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bau import *
from form import schreibe, rand, HIER
A = sys.argv[sys.argv.index('--') + 1:]; ORD, SATZ = A[0], A[1]; WAS = A[2] if len(A) > 2 else 'alles'; NUR = A[3].split(',') if len(A) > 3 else None; t0 = time.time(); sag = lambda *a: print(f'[{time.time() - t0:5.1f}s]', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; ASSETS = os.path.join(HIER, '..', '..', 'assets')

# Teil: (Dreiecke nah, fern, Rasterweite mm, Anteil Texturdichte, Verschiebung ins System der Baugruppe)
SAETZE = {'ausr': dict(ordner='figur', karten=os.path.join(ASSETS, 'figur', 'ausr'), n=2048, fern=0.26, zu={'weste': 4.5, 'rucksack': 4.5, 'koppel': 4.5, 'helm': 3.0, 'holster': 3.0, 'kopfhoerer': 2.5, 'nachtsicht': 2.5, 'uhr': 1.4}, spalt={'rucksack': 64.0}, decke={'weste': ['jacke:chest'], 'rucksack': ['weste.pkl', 'jacke:chest'], 'koppel': ['jacke:chest', 'hose:chest'], 'haube': ['kopf'], 'kopfhoerer': ['kopf'], 'brille': ['kopf'], 'holster': ['hose:thighR'], 'holriemen': ['hose:thighR'], 'knie': ['hose:shinR'], 'knieriemen': ['hose:shinR'], 'armklett': ['jacke:armR'], 'uhr': ['jacke:foreL']}, teile={
    'weste': (12000, 950, 2.0, 1.0, (0, 0, 0)), 'rucksack': (5200, 420, 2.4, 0.86, (0, 0, -20)), 'koppel': (6200, 480, 1.9, 0.95, (0, 80, 0)), 'helm': (5200, 620, 1.5, 1.2, (0, 0, 0)), 'kopfhoerer': (1700, 160, 1.2, 1.1, (0, 0, 0)), 'brille': (1300, 160, 1.2, 1.15, (0, 0, 0)), 'nachtsicht': (1500, 170, 1.2, 1.0, (0, 0, 0)),
    'haube': (2300, 340, 1.8, 1.05, (0, 0, 0)), 'holster': (2100, 220, 1.4, 1.0, (0, 0, 0)), 'holriemen': (420, 60, 1.6, 0.8, (0, 0, 0)), 'knie': (900, 120, 1.6, 0.95, (0, 0, 0)), 'knieriemen': (520, 90, 1.6, 0.75, (0, 0, 0)), 'armklett': (260, 40, 1.4, 1.1, (0, 0, 0)), 'uhr': (460, 50, 0.9, 1.5, (0, 0, 0))})}
K = SAETZE[SATZ]; TEILE = K['teile']

def netz(P, T, name):
    m = bpy.data.meshes.new(name); m.vertices.add(len(P)); m.vertices.foreach_set('co', (P[:, [0, 2, 1]] * [1, -1, 1]).astype(np.float32).ravel()); T = T.astype(np.int32); m.loops.add(len(T) * 3); m.loops.foreach_set('vertex_index', T.ravel()); m.polygons.add(len(T)); m.polygons.foreach_set('loop_start', np.arange(len(T), dtype=np.int32) * 3); m.polygons.foreach_set('loop_total', np.full(len(T), 3, np.int32)); m.update(calc_edges=True); o = bpy.data.objects.new(name, m); sc.collection.objects.link(o); return o
def weg(o): m = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(m)
def lesen(m): P = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', P); P = P.reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1]; m.calc_loop_triangles(); T = np.empty(len(m.loop_triangles) * 3, np.int32); m.loop_triangles.foreach_get('vertices', T); return P.astype(float), T.reshape(-1, 3)
def einfacher(P, T, ziel):
    if len(T) <= ziel: return P, T
    o = netz(P, T, 'e'); k = o.modifiers.new('d', 'DECIMATE'); k.ratio = ziel / len(T); k.use_collapse_triangulate = True; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh(); r = lesen(m); e.to_mesh_clear(); weg(o); return r
def putz(P, T):
    """entartete Dreiecke und lose Punkte entfernen"""
    a = P[T]; f = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1); T = T[f > 1e-4]; u, i = np.unique(T, return_inverse=True); return P[u], i.reshape(-1, 3)
def bestandteile(T, n):
    """zusammenhängende Stücke: Nummer je Punkt"""
    v = np.arange(n)
    while True:
        m = np.minimum.reduce([v[T[:, 0]], v[T[:, 1]], v[T[:, 2]]]); w = v.copy(); [np.minimum.at(w, T[:, k], m) for k in range(3)]; w = w[w]
        if (w == v).all(): return v
        v = w
def huelle_(g, vox, off, zu=2.0):
    """geschlossene Hülle im Abstand off; Spalten unter 2·zu Millimetern (hinter Riemen und Laschen) werden dabei verschlossen"""
    tr = vdb.createLinearTransform(voxelSize=vox); f = vdb.FloatGrid.createLevelSetFromPolygons(g.P.astype(np.float32), triangles=g.T.astype(np.uint32), transform=tr, halfWidth=(off + zu) / vox + 2.0); p, t, q = f.convertToPolygons(isovalue=off + zu, adaptivity=0.0)
    if zu: f = vdb.FloatGrid.createLevelSetFromPolygons(p, triangles=np.concatenate([drei(q)] + ([t] if len(t) else [])).astype(np.uint32), transform=tr, halfWidth=zu / vox + 2.0); p, t, q = f.convertToPolygons(isovalue=-zu, adaptivity=0.0)
    T = np.concatenate([drei(q)] + ([t] if len(t) else [])).astype(np.int64); a = p[T]; v = np.einsum('ij,ij->i', a[:, 0], np.cross(a[:, 1], a[:, 2])).sum(); return p.astype(float), (T if v > 0 else T[:, ::-1])
def koerper(was):
    """was unter der Ausrüstung liegt, im System ihrer Baugruppe"""
    if was == 'kopf': return lies('haupt', 'k0')
    if was.endswith('.pkl'): d = pickle.load(open(os.path.join(ORD, was), 'rb')); return Netz(d['P'], d['T'])
    from schnitt import ARM, BEIN, rx, rz, G
    name, teil = was.split(':'); e = np.load(os.path.join(ORD, 'jacke_voll.npz' if name == 'jacke' else 'hose.npz')); s = -1 if teil.endswith('L') else 1; A_, B_ = rz(s * 34 * G) @ rx(18 * G), rz(s * 3.5 * G) @ rx(8 * G)
    M, t = {'chest': (np.eye(3), np.array([0, 80.0, 0])), 'arm': (A_, ARM[s].P), 'fore': (A_ @ rx(38 * G), ARM[s].M), 'thigh': (B_, BEIN[s].P), 'shin': (B_ @ rx(-16 * G), BEIN[s].M)}[teil.rstrip('LR')]; return Netz((e['hi0'] - t) @ M, e['hi2'])
def sichtbar(P, T, extra, strahlen=26, weit=600.0, spalt=32.0):
    """Dreiecke, von denen aus man ins Freie sieht; was auf dem Körper aufliegt oder in ihm steckt, sieht man nicht"""
    from mathutils import Vector
    Q, U_ = P, T; o = len(P)
    for n in extra: Q = np.concatenate([Q, n.P]); U_ = np.concatenate([U_, n.T + o]); o += len(n.P)
    B = BVHTree.FromPolygons(Q.tolist(), U_.tolist()); a = P[T]; M = a.mean(1); N = einheit(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0])); r = np.random.default_rng(3); i = np.arange(strahlen) + 0.5; z = 1 - i / strahlen * 0.97; w = i * 2.399963; D3 = np.stack([np.sqrt(1 - z * z) * np.cos(w), np.sqrt(1 - z * z) * np.sin(w), z], 1); ok = np.zeros(len(T), bool); KO = [(BVHTree.FromPolygons(n.P.tolist(), n.T.tolist())) for n in extra]
    for k in range(len(T)):
        n = N[k]; zu = False
        for b in KO:
            q, m, _, l = b.find_nearest(Vector(M[k]), max(60.0, spalt))
            if q is not None and (n @ np.array(m) < 0.35 if (M[k] - np.array(q)) @ np.array(m) < 1.2 else l < spalt and n @ np.array(m) < -0.25): zu = True; break   # im Körper, oder dicht davor und ihm zugewandt
        if zu: continue
        u = np.cross(n, [0, 1, 0] if abs(n[1]) < 0.9 else [1, 0, 0]); u /= max(1e-9, np.linalg.norm(u)); v = np.cross(n, u); d = D3 @ np.stack([u, v, n]); s = Vector(M[k] + n * 0.4)
        for q in d:
            if B.ray_cast(s, Vector(q), weit)[0] is None: ok[k] = True; break
    return ok
def niedrig(name):
    """nahe und ferne Fassung eines Teils"""
    ziel, fern, vox, _, _ = TEILE[name]; d = pickle.load(open(os.path.join(ORD, name + '.pkl'), 'rb')); g = Netz(d['P'], d['T'], C=d['C'], R=d['R']); off = 0.55 * vox; P, T = huelle_(g, vox, off, K.get('zu', {}).get(name, 2.0)); n0 = len(T)
    P, T = einfacher(P, T, ziel * 5); extra = [koerper(f) for f in K['decke'].get(name, [])]; k = sichtbar(P, T, extra, spalt=K.get('spalt', {}).get(name, 32.0))
    for _ in range(2): v = np.zeros(len(P), bool); v[T[k]] = True; k = k | (v[T].sum(1) >= 2)   # Löcher im sichtbaren Bereich schließen
    P, T = putz(P, T[k]); b = bestandteile(T, len(P)); u, z = np.unique(b[T[:, 0]], return_counts=True); klein = set(u[z < 14].tolist()); T = T[[q not in klein for q in b[T[:, 0]].tolist()]]; P, T = putz(P, T); P, T = putz(*einfacher(P, T, ziel)); N = normalen(P, T); P = P - N * off * 0.8; Pf, Tf = putz(*einfacher(P, T, fern)); sag(name, 'Hülle', n0, '-> sichtbar', int(k.sum()), 'von', len(k), '-> nah', len(T), 'fern', len(Tf)); return P, T, Pf, Tf
def cache(name): return os.path.join(ORD, 'tief_' + name + '.npz')
if WAS in ('netze', 'alles'):
    for name in (NUR or TEILE): P, T, Pf, Tf = niedrig(name); np.savez(cache(name), P=P, T=T, Pf=Pf, Tf=Tf)
if WAS == 'netze': sys.exit()
ROH = os.path.join(ORD, 'roh_' + SATZ + '.npz')

# ---------------------------------------------------------------- Abwicklung: jedes Teil für sich, dann alles gemeinsam packen
def flecken(P, T, winkel=58.0, klein=10):
    """Dreiecke zu großen Flächenstücken zusammenfassen, deren Normalen höchstens winkel vom Mittel abweichen: ergibt wenige, große Inseln"""
    import heapq
    a = P[T]; fn = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); fl = np.linalg.norm(fn, axis=1); N = einheit(fn); e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); f = np.tile(np.arange(len(T)), 3); o = np.lexsort((e[:, 1], e[:, 0])); e, f = e[o], f[o]; gleich = (e[1:] == e[:-1]).all(1); nb = [[] for _ in range(len(T))]; L = np.linalg.norm(P[e[:, 0]] - P[e[:, 1]], axis=1)
    for i in np.nonzero(gleich)[0]: nb[f[i]].append((f[i + 1], L[i])); nb[f[i + 1]].append((f[i], L[i]))
    gl = N.copy()
    for _ in range(3): gl = einheit(np.stack([(N[[q for q, _ in b]] * fl[[q for q, _ in b]][:, None]).sum(0) + gl[i] * fl[i] if b else gl[i] for i, b in enumerate(nb)]))   # geglättete Richtung: Falten teilen die Fläche nicht
    nr = np.full(len(T), -1); lim = math.cos(math.radians(winkel)); k = 0
    for s in np.argsort(-fl):
        if nr[s] >= 0: continue
        m = gl[s] * fl[s]; heap = [(0.0, int(s))]; nr[s] = -2
        while heap:
            _, i = heapq.heappop(heap); u = m / max(1e-9, np.linalg.norm(m))
            if i != s and (gl[i] @ u < lim or N[i] @ u < 0.12): nr[i] = -1; continue
            nr[i] = k; m = m + gl[i] * fl[i]
            for q, l in nb[i]:
                if nr[q] == -1 and N[q] @ N[i] > -0.1: nr[q] = -2; heapq.heappush(heap, (1 - gl[q] @ u, int(q)))
        nr[nr == -2] = -1; k += 1
    mitte = np.zeros((k, 3)); np.add.at(mitte, nr, gl * fl[:, None]); mitte = einheit(mitte)
    for runde in range(8):   # winzige Stücke dem Nachbarn mit der längsten gemeinsamen Kante geben, sofern sie dessen Richtung nicht den Rücken kehren
        z = np.bincount(nr, minlength=k); au = np.bincount(nr, fl, k); tausch = False
        for i in np.nonzero((z[nr] < klein) | (au[nr] < 60))[0]:
            g = {}
            for q, l in nb[i]:
                if nr[q] != nr[i] and z[nr[q]] >= z[nr[i]] and N[i] @ mitte[nr[q]] > 0.2: g[nr[q]] = g.get(nr[q], 0) + l
            if g: nr[i] = max(g, key=g.get); tausch = True
        if not tausch: break
    _, nr = np.unique(nr, return_inverse=True); k = nr.max() + 1; mitte = np.zeros((k, 3)); np.add.at(mitte, nr, N * fl[:, None]); return nr, nb, einheit(mitte)
def abwickeln(P, T):
    """verzerrungsarm (SLIM); Inseln, die dabei misslingen, werden einfach in ihre Hauptrichtung projiziert"""
    nr, nb, mitte = flecken(P, T); o = netz(P, T, 'u'); m = o.data; bpy.context.view_layer.objects.active = o; o.select_set(True); m.uv_layers.new(name='uv'); ke = {}
    for i, b in enumerate(nb):
        for q, _ in b:
            if nr[q] != nr[i]: s = set(T[i]) & set(T[q]); ke[tuple(sorted(s))[:2]] = True
    n = np.empty(len(m.edges) * 2, np.int32); m.edges.foreach_get('vertices', n); n = np.sort(n.reshape(-1, 2), 1); m.edges.foreach_set('use_seam', [tuple(k) in ke for k in n.tolist()]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', fill_holes=True, iterations=30, no_flip=True, margin=0.0, correct_aspect=True); bpy.ops.object.mode_set(mode='OBJECT'); uv = np.empty(len(T) * 6, np.float32); m.uv_layers[0].data.foreach_get('uv', uv); weg(o); uv = uv.reshape(-1, 3, 2).astype(float)
    a = P[T]; F3 = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1); F2 = lambda uv: (uv[:, 1, 0] - uv[:, 0, 0]) * (uv[:, 2, 1] - uv[:, 0, 1]) - (uv[:, 1, 1] - uv[:, 0, 1]) * (uv[:, 2, 0] - uv[:, 0, 0]); ersatz = 0; x = 0.0
    for j in range(len(mitte)):
        s = nr == j; f = F2(uv[s]); vz = np.sign(f.sum()) or 1.0; k = math.sqrt(F3[s].sum() / max(np.abs(f).sum(), 1e-12)); d = np.sqrt(np.maximum(f * vz, 0) * k * k / np.maximum(F3[s], 1e-9)); w = F3[s] / F3[s].sum()
        if (w * (d < 0.35)).sum() > 0.04 or (w * (d > 2.6)).sum() > 0.02 or not np.isfinite(uv[s]).all():
            n_ = mitte[j]; u_ = np.cross([0, 1, 0] if abs(n_[1]) < 0.9 else [1, 0, 0], n_); u_ /= np.linalg.norm(u_); v_ = np.cross(n_, u_); q = np.stack([a[s] @ u_, a[s] @ v_], -1); ersatz += 1; k = 1.0
        else: q = uv[s] * k * [vz, 1]
        q = q - q.reshape(-1, 2).min(0); uv[s] = q + [x, 0]; x += q[..., 0].max() + 6
    f = F2(uv); d = np.sqrt(np.abs(f) / np.maximum(F3, 1e-9)); sag('  Inseln', len(mitte), 'projiziert', ersatz, 'umgeklappt', int((f < 0).sum()), 'von', len(T), 'Dehnung 5/50/95 %', np.percentile(d, [5, 50, 95]).round(2)); return uv
r = sc.render; N_ = K['n']
if WAS != 'farben':
    S = []; gesamt = 0
    for name in TEILE:
        d = np.load(cache(name)); dichte = TEILE[name][3]
        for st, P, T, k in (('hi', d['P'], d['T'], 1.0), ('lo', d['Pf'], d['Tf'], K['fern'])): S.append([name, st, P, T, abwickeln(P, T) * dichte * k])
    sag('abgewickelt', len(S))
    if WAS == 'abwickeln': sys.exit()
    AP = np.concatenate([s[2] + [i * 4000.0, 0, 0] for i, s in enumerate(S)]); o_ = np.cumsum([0] + [len(s[2]) for s in S[:-1]]); AT = np.concatenate([s[3] + k for s, k in zip(S, o_)]); AU = np.concatenate([s[4] for s in S]); x = 0.0; t_ = np.cumsum([0] + [len(s[3]) for s in S])
    for i in range(len(S)): u = AU[t_[i]:t_[i + 1]]; u += [x - u[..., 0].min(), -u[..., 1].min()]; x = u[..., 0].max() + 10
    o = netz(AP, AT, 'alle'); l = o.data.uv_layers.new(name='uv'); l.data.foreach_set('uv', (AU / 4000).astype(np.float32).ravel()); bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(udim_source='ACTIVE_UDIM', rotate=True, rotate_method='ANY', scale=True, merge_overlap=False, margin_method='FRACTION', margin=2.6 / K['n'], shape_method=os.environ.get('PACK', 'CONCAVE')); bpy.ops.object.mode_set(mode='OBJECT'); q = np.empty(len(AT) * 6, np.float32); o.data.uv_layers[0].data.foreach_get('uv', q); AU = q.reshape(-1, 3, 2).astype(float); weg(o); e, f = AU[:, 1] - AU[:, 0], AU[:, 2] - AU[:, 0]; fl = np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]) / 2; a = AP[AT]; F3 = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1) / 2
    hi_ = np.concatenate([np.full(len(s[3]), s[1] == 'hi') for s in S]); sag('gepackt: belegt', round(fl.sum() * 100, 1), '%, nah', round(math.sqrt(F3[hi_].sum() / fl[hi_].sum()) / K['n'], 2), 'mm je Bildpunkt')

    # ---------------------------------------------------------------- Backen
    r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; r.threads_mode = 'FIXED'; r.threads = 5; W = bpy.data.worlds.new('w'); sc.world = W; W.light_settings.distance = 34.0; b = r.bake; b.use_selected_to_active = True; b.use_cage = True; b.margin = 0; b.use_clear = False; b.max_ray_distance = 0.0; b.normal_space = 'OBJECT'; b.target = 'IMAGE_TEXTURES'; N_ = K['n']
    BILD = {}
    for k in ('nor', 'far', 'zus', 'ao'): im = bpy.data.images.new(k, N_, N_, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.zeros(N_ * N_ * 4, np.float32)); BILD[k] = im
    def material(name, attr=None):
        M = bpy.data.materials.new(name); M.use_nodes = True; n = M.node_tree
        if attr: n.nodes.clear(); a = n.nodes.new('ShaderNodeAttribute'); a.attribute_name = attr; e = n.nodes.new('ShaderNodeEmission'); u = n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(a.outputs['Color'], e.inputs['Color']); n.links.new(e.outputs[0], u.inputs['Surface'])
        return M
    MF, MZ, ML = material('f', 'col'), material('z', 'zus'), material('l'); BK = ML.node_tree.nodes.new('ShaderNodeTexImage'); ML.node_tree.nodes.active = BK
    for i in range(0, len(S), 2):
        name = S[i][0]; d = pickle.load(open(os.path.join(ORD, name + '.pkl'), 'rb')); g = Netz(d['P'], d['T'], C=d['C'], R=d['R']); h = netz(g.P, g.T, 'hoch'); h.data.polygons.foreach_set('use_smooth', [True] * len(g.T)); c = h.data.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.concatenate([g.C[:, :3], np.ones((len(g.P), 1))], 1).astype(np.float32).ravel()); c = h.data.color_attributes.new('zus', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.stack([g.C[:, 3], g.R, 0 * g.R, 0 * g.R + 1], 1).astype(np.float32).ravel()); h.data.materials.append(MF)
        for j, weit in ((i, 1.0), (i + 1, 1.0)):
            _, st, P, T, _ = S[j]; tief = netz(P, T, 'tief'); tief.data.polygons.foreach_set('use_smooth', [True] * len(T)); l = tief.data.uv_layers.new(name='uv'); l.data.foreach_set('uv', AU[t_[j]:t_[j + 1]].astype(np.float32).ravel()); tief.data.materials.append(ML); vox = TEILE[name][2]; ab = vox * 3.0 if st == 'hi' else vox * 9.0; kaef = netz(P + normalen(P, T) * ab, T, 'kaefig'); b.cage_object = kaef
            bpy.ops.object.select_all(action='DESELECT'); h.select_set(True); tief.select_set(True); bpy.context.view_layer.objects.active = tief
            for art, im, mat, n in (('NORMAL', 'nor', MF, 4), ('EMIT', 'far', MF, 4), ('EMIT', 'zus', MZ, 4), ('AO', 'ao', MF, 20 if st == 'hi' else 12)): h.data.materials[0] = mat; BK.image = BILD[im]; sc.cycles.samples = n; bpy.ops.object.bake(type=art)
            weg(tief); weg(kaef)
        weg(h); sag('gebacken', name)
    B = {}
    for k, im in BILD.items(): f = np.empty(N_ * N_ * 4, np.float32); im.pixels.foreach_get(f); B[k] = f.reshape(N_, N_, 4)[..., :3]; bpy.data.images.remove(im)
    np.savez(ROH, AP=AP, AT=AT, AU=AU, t_=t_, **{'B_' + k: v.astype(np.float16) for k, v in B.items()})
d = np.load(ROH); AP, AT, AU, t_ = d['AP'], d['AT'], d['AU'], d['t_']; B = {k: d['B_' + k].astype(np.float32) for k in ('nor', 'far', 'zus', 'ao')}; LISTE = [(n, s) for n in TEILE for s in ('hi', 'lo')]

# ---------------------------------------------------------------- Normalen je Insel, Umrechnung in das System von three.js
ecke = np.concatenate([AT.reshape(-1, 1).astype(float), np.round(AU.reshape(-1, 2) * 65535)], 1); _, erst, inv = np.unique(ecke, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1, 3); a = AP[AT]; fn = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); fe = einheit(fn); NN = np.zeros((len(erst), 3))
for k in range(3): u, v = einheit(a[:, (k + 1) % 3] - a[:, k]), einheit(a[:, (k + 2) % 3] - a[:, k]); w = np.arccos(np.clip((u * v).sum(1), -1, 1)); np.add.at(NN, inv[:, k], fe * w[:, None])
NN = einheit(NN)
def zeichne(uv, n):
    """je Bildpunkt Nummer des Dreiecks und Lage darin (Zeile 0 = unten)"""
    D3 = np.full((n, n), -1, np.int32); L = np.zeros((n, n, 2), np.float32); P = uv * n - 0.5
    for t in range(len(P)):
        a, b, c = P[t]; x0, y0 = np.maximum(np.floor(P[t].min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(P[t].max(0)).astype(int), n - 1); det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if x1 < x0 or y1 < y0 or abs(det) < 1e-9: continue
        X = np.arange(x0, x1 + 1)[None]; Y = np.arange(y0, y1 + 1)[:, None]; u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / det; v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / det; e = 0.02; k = (u >= -e) & (v >= -e) & (u + v <= 1 + e); s = D3[y0:y1 + 1, x0:x1 + 1]; s[k] = t; q = L[y0:y1 + 1, x0:x1 + 1]; q[k] = np.stack([u[k], v[k]], 1)
    return D3, L
TR, LG = zeichne(AU, N_); M = TR >= 0; t = TR[M]; u, v = LG[M][:, 0:1], LG[M][:, 1:2]; Ni = einheit(NN[inv[t, 0]] * (1 - u - v) + NN[inv[t, 1]] * u + NN[inv[t, 2]] * v); q0, q1 = (a[t, 1] - a[t, 0]), (a[t, 2] - a[t, 0]); s0, s1 = AU[t, 1] - AU[t, 0], AU[t, 2] - AU[t, 0]; hand = np.sign((np.cross(q0, q1) * fn[t]).sum(1, keepdims=True)); q1p, q0p = np.cross(q1, Ni), np.cross(Ni, q0); TT = q1p * s0[:, :1] + q0p * s1[:, :1]; BB = q1p * s0[:, 1:] + q0p * s1[:, 1:]; sk = 1 / np.sqrt(np.maximum(np.maximum((TT * TT).sum(1), (BB * BB).sum(1)), 1e-30))[:, None]; TT, BB = TT * sk, BB * sk
z = B['nor'][M] * 2 - 1; z = np.stack([z[:, 0], z[:, 2], -z[:, 1]], 1); gut = np.linalg.norm(z, axis=1) > 0.3; z = einheit(np.where(gut[:, None], z, Ni)); z = np.where(((z * Ni).sum(1) < 0.02)[:, None], einheit(z - Ni * (z * Ni).sum(1, keepdims=True) + Ni * 0.05), z)
tt, bb, tb = (TT * TT).sum(1), (BB * BB).sum(1), (TT * BB).sum(1); x, y, w = (z * TT).sum(1), (z * BB).sum(1), (z * Ni).sum(1); det = np.maximum(tt * bb - tb * tb, 1e-9); nx, ny = (x * bb - y * tb) / det, (y * tt - x * tb) / det; l = np.sqrt(nx * nx + ny * ny + w * w); nx, ny = nx / l, ny / l   # T und B stehen nicht genau senkrecht: richtig auflösen
def feldbild(w, k=1): f = np.zeros((N_, N_, k), np.float32); f[M] = w.reshape(-1, k); return f
def fuellen(f, n=14): return rand(f, M, n)
NXY = fuellen(feldbild(np.stack([nx, ny], 1), 2)); ao = B['ao'][..., :1].copy(); far = B['far'].copy(); zus = B['zus'][..., :2].copy(); leer = M & (B['zus'][..., 1] < 0.01); sag('ohne Treffer', int(leer.sum()), 'von', int(M.sum())); M2 = M & ~leer; ao, far, zus = (rand(f, M2, 14) for f in (ao, far, zus))
# Kanten heller (abgewetzt), Kehlen dunkler (Staub, Schweiß): aus der Krümmung der Normalen
kr = lambda f, a, s: (np.roll(f, -s, a) - np.roll(f, s, a)) / (2 * s); hohl = sum((kr(NXY[..., 0], 1, s) + kr(NXY[..., 1], 0, s)) * g for s, g in ((1, 0.5), (2, 0.8), (5, 1.2))); hohl[~M] = 0; kante_ = ss(0.10, 0.62, hohl); kehle = ss(0.10, 0.7, -hohl); tint = zus[..., 0]; rau = zus[..., 1]
h_ = N_ // 4; PW = np.zeros((h_, h_, 3)); tk = TR[2::4, 2::4]; lk = LG[2::4, 2::4]; m4 = tk >= 0; p = a[tk[m4]]; PW[m4] = p[:, 0] * (1 - lk[m4].sum(1, keepdims=True)) + p[:, 1] * lk[m4][:, :1] + p[:, 2] * lk[m4][:, 1:]; fl_ = np.zeros((h_, h_)); fl_[m4] = 0.6 * fbm(PW[m4], 0.014, 3, 5) + 0.4 * fbm(PW[m4], 0.09, 2, 11); fl_ = np.repeat(np.repeat(fl_, 4, 0), 4, 1); fl_ = (fl_ + np.roll(fl_, 2, 0) + np.roll(fl_, 2, 1) + np.roll(fl_, (2, 2), (0, 1))) / 4
far = far * (1 + 0.16 * fl_)[..., None] * (1 + (0.30 * tint + 0.22 * (1 - tint)) * kante_)[..., None] * (1 - 0.30 * kehle)[..., None] * (0.46 + 0.54 * np.clip(ao[..., 0] * 1.12, 0, 1))[..., None]; rau = np.clip(rau - 0.06 * kante_ * (1 - tint) + 0.03 * kehle, 0.02, 1)
srgb = lambda c: np.where(c < 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0.0031308), 1 / 2.4) - 0.055)
def sichere(pfad, A, q):
    im = bpy.data.images.new('s', A.shape[1], A.shape[0], alpha=False, float_buffer=False); im.colorspace_settings.name = 'Non-Color'; f = np.ones((*A.shape[:2], 4), np.float32); f[..., :3] = np.clip(A, 0, 1); im.pixels.foreach_set(f.ravel()); sc.view_settings.view_transform = 'Raw'; sc.display_settings.display_device = 'sRGB'; r.image_settings.file_format = 'WEBP'; r.image_settings.color_mode = 'RGB'; r.image_settings.quality = q; r.dither_intensity = 0; im.save_render(pfad, scene=sc); bpy.data.images.remove(im); print(os.path.basename(pfad), os.path.getsize(pfad) // 1024, 'KB')
sichere(K['karten'] + '_f.webp', srgb(far), 88); sichere(K['karten'] + '_n.webp', np.repeat(np.concatenate([NXY[..., 0], NXY[..., 1]], 1)[..., None], 3, 2) * 0.5 + 0.5, 90); code = np.where(tint > 0.5, 0.58 + 0.42 * rau, 0.42 * rau); sichere(K['karten'] + '_m.webp', np.repeat(np.concatenate([ao[..., 0], code], 1)[..., None], 3, 2), 90)
aus = {}
for j, (name, st) in enumerate(LISTE): i = inv[t_[j]:t_[j + 1]]; u, k = np.unique(i, return_inverse=True); e = erst[u]; aus.setdefault(name, {})[st] = (AP[AT.reshape(-1)[e]] - [j * 4000.0, 0, 0] + TEILE[name][4], NN[u], k.reshape(-1, 3), AU.reshape(-1, 2)[e], None)
schreibe(K['ordner'], SATZ, aus); sag('fertig')
