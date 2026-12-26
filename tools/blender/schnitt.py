"""Schnittmuster für Kleidung: das fertige Netz an echten Nähten auftrennen (Seiten, Schultern, Ärmel innen, Schritt, Innenbein) und jede Bahn verzerrungsarm flach legen.
So läuft das Muster überall in wahrer Größe und bricht nur dort, wo auch beim echten Stück eine Naht sitzt.  Verwendet von stoffpack.py.
Alles in der Bindehaltung (bindung.js) in Millimetern: x rechts, y oben, −z vorn."""
import math, numpy as np
KACHEL, WEITE = 420.0, 8.0   # eine Musterkachel (mm); so viele Kacheln umfasst die gespeicherte Abwicklung
G = math.pi / 180
rx = lambda a: np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]); rz = lambda a: np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]]); ein = lambda v: v / max(1e-12, np.linalg.norm(v))
AB = np.array([0, -1.0, 0])
class Glied:
    """zwei Knochen mit einem Gelenk: Ärmel oder Hosenbein; f = 0 ist die Fläche, in der die Naht liegt, innen() die Seite, auf der sie läuft"""
    def __init__(s, P, R1, R2, l, innen): s.P, s.a1, s.a2 = P, R1 @ AB, R2 @ AB; s.M = P + s.a1 * l; b = R1 @ [1, 0, 0]; s.m1, s.m2, s.d, s.w = np.cross(b, s.a1), np.cross(b, s.a2), b * innen, s.a1 + s.a2
    def f(s, p): q = p - s.M; return np.where(q @ s.w < 0, q @ s.m1, q @ s.m2)
    def innen(s, p): return (p - s.M) @ s.d
    def hoch(s, p): q = p - s.M; return -np.where(q @ s.w < 0, q @ s.a1, q @ s.a2)
    def abstand(s, p): r = lambda o, a: np.linalg.norm((q := p - o) - np.maximum(q @ a, 0)[:, None] * a, axis=1); return np.minimum(r(s.P, s.a1), r(s.M, s.a2))
ARM, BEIN = {}, {}
for s in (-1, 1): R = rz(s * 34 * G) @ rx(18 * G); ARM[s] = Glied(np.array([s * 205.0, 520, 20]), R, R @ rx(38 * G), 290, -s); R = rz(s * 3.5 * G) @ rx(8 * G); BEIN[s] = Glied(np.array([s * 100.0, -20, 0]), R, R @ rx(-16 * G), 450, -s)
def schulter(s):
    A = ARM[s]; n = ein(np.array([A.a1[0] + s, A.a1[1] * 0.75, A.a1[2] * 0.75])); o = A.P - [s * 18, 0, 0]; return lambda p: np.minimum((p - o) @ n, (105 - A.abstand(p)) * 5)

def trenne(P, A, T, f, wo=None):
    """Dreiecke entlang f = 0 teilen (wo: nur diese Dreiecke), Zusatzwerte A je Punkt mitführen"""
    v = f(P); v[np.abs(v) < 0.35] = 0; s = np.sign(v)[T]; q = (s.min(1) < 0) & (s.max(1) > 0)
    if wo is not None: q &= wo
    P, A, neu, ecke = list(P), list(A), [], {}
    def m(a, b):
        k = (min(a, b), max(a, b))
        if k not in ecke: t = v[k[0]] / (v[k[0]] - v[k[1]]); ecke[k] = len(P); P.append(P[k[0]] + (P[k[1]] - P[k[0]]) * t); A.append(A[k[0]] + (A[k[1]] - A[k[0]]) * t)
        return ecke[k]
    for t in T[q].tolist():
        g = [np.sign(v[i]) for i in t]
        if 0 in g: i = g.index(0); a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; n = m(b, c); neu += [[a, b, n], [a, n, c]]; continue
        i = next(k for k in range(3) if g[k] != g[(k + 1) % 3] and g[k] != g[(k + 2) % 3]); a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; x, y = m(a, b), m(a, c); neu += [[a, x, y], [x, b, c], [x, c, y]]
    return np.array(P), np.array(A), np.concatenate([T[~q], np.array(neu, int).reshape(-1, 3)])

def auftrennen(art, P, A, T):
    """-> Netz und je Dreieck Bahn (0…3) und Seite der Nahtfläche (0/1)"""
    mitte = lambda: P[T].mean(1)
    if art == 'hose': P, A, T = trenne(P, A, T, lambda p: p[:, 0].copy()); s = np.where(mitte()[:, 0] < 0, -1, 1); glied = {0: BEIN[-1], 1: BEIN[1]}; bahn = lambda: np.where(mitte()[:, 0] < 0, 0, 1)
    else:
        for s in (-1, 1): P, A, T = trenne(P, A, T, schulter(s))
        P, A, T = trenne(P, A, T, lambda p: p[:, 2] - 16.0, (np.maximum(schulter(-1)(mitte()), schulter(1)(mitte())) < 0)); glied = {2: ARM[-1], 3: ARM[1]}
        bahn = lambda: np.where(schulter(-1)(mitte()) > 0, 2, np.where(schulter(1)(mitte()) > 0, 3, np.where(mitte()[:, 2] < 16, 0, 1)))
    for k, g in glied.items(): P, A, T = trenne(P, A, T, g.f, bahn() == k)
    b = bahn(); seite = np.zeros(len(T), int); m = mitte(); hoch = P[:, 1].copy() * 1.0
    for k, g in glied.items(): i = b == k; seite[i] = g.f(m[i]) > 0
    return P, A, T, b, seite, glied

def flach(P, T, b, seite, glied, art):
    """Bahnen flach legen -> uv je Dreiecksecke in mm, v läuft den Körper hinauf"""
    import bpy
    e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); f = np.tile(np.arange(len(T)), 3); o = np.lexsort((e[:, 1], e[:, 0])); e, f = e[o], f[o]; g = np.nonzero((e[1:] == e[:-1]).all(1))[0]; i, j = f[g], f[g + 1]; mitte = P[e[g]].mean(1); naht = b[i] != b[j]
    for k, q in glied.items(): s = (b[i] == k) & (b[j] == k) & (seite[i] != seite[j]) & (q.innen(mitte) > 0); naht |= s & ((mitte[:, 1] < -60) if art == 'hose' else True)
    v = np.arange(len(T)); a_, b_ = i[~naht], j[~naht]
    while True:   # zusammenhängende Bahnen
        w = v.copy(); m = np.minimum(v[a_], v[b_]); np.minimum.at(w, a_, m); np.minimum.at(w, b_, m); w = w[w]
        if (w == v).all(): break
        v = w
    _, insel = np.unique(v, return_inverse=True); schluessel = {tuple(x) for x in e[g][naht].tolist()}
    m = bpy.data.meshes.new('s'); m.from_pydata((P * 0.001).tolist(), [], T.tolist()); o = bpy.data.objects.new('s', m); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True); m.uv_layers.new(name='uv'); n = np.empty(len(m.edges) * 2, np.int32); m.edges.foreach_get('vertices', n); m.edges.foreach_set('use_seam', [tuple(x) in schluessel for x in np.sort(n.reshape(-1, 2), 1).tolist()])
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', fill_holes=True, iterations=60, no_flip=True, margin=0.0, correct_aspect=True); bpy.ops.object.mode_set(mode='OBJECT'); uv = np.empty(len(T) * 6, np.float32); m.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2).astype(float); bpy.data.objects.remove(o)
    a = P[T]; F3 = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1); r = np.random.default_rng(7)
    for k in range(insel.max() + 1):
        s = insel == k; q = uv[s]; x, y = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; F2 = x[:, 0] * y[:, 1] - x[:, 1] * y[:, 0]
        if F2.sum() < 0: q = q * [-1, 1]; x, y, F2 = x * [-1, 1], y * [-1, 1], -F2
        z = math.sqrt(F3[s].sum() / max(1e-12, np.abs(F2).sum())); p = P[T[s]]; h = glied[b[s][0]].hoch(p.reshape(-1, 3)).reshape(-1, 3) if b[s][0] in glied and art != 'hose' else p[..., 1]; h1, h2 = h[:, 1] - h[:, 0], h[:, 2] - h[:, 0]; det = np.where(np.abs(F2) < 1e-14, 1e-14, F2); gr = np.stack([(h1 * y[:, 1] - h2 * x[:, 1]) / det, (h2 * x[:, 0] - h1 * y[:, 0]) / det], 1); gr = (gr * np.maximum(F2, 0)[:, None]).sum(0); gr /= max(1e-12, np.linalg.norm(gr))   # Richtung „nach oben“ in der Abwicklung
        q = np.stack([q @ [gr[1], -gr[0]], q @ gr], -1) * z; d = np.sqrt(np.abs(F2) * z * z / np.maximum(F3[s], 1e-9)); uv[s] = q - q.reshape(-1, 2).min(0) + r.random(2) * KACHEL * 2 + 5
        if s.sum() > 30: print('   Bahn', int(b[s][0]), int(s.sum()), 'Dreiecke, Größe', np.ptp(uv[s].reshape(-1, 2), 0).round().tolist(), 'mm, Dehnung 5/50/95 %', np.percentile(d, [5, 50, 95]).round(2).tolist())
    return uv, insel

def zuordnen(P, T, b, seite, Q, U, bq, sq, uq):
    """Abwicklung vom feinen Netz (Q, U, uq) auf das grobe (P, T) übertragen"""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    uv = np.zeros((len(T), 3, 2)); B = {}
    for k in {(int(x), int(y)) for x, y in zip(b, seite)}: i = np.nonzero((bq == k[0]) & (sq == k[1]))[0]; B[k] = (i, BVHTree.FromPolygons(Q.tolist(), U[i].tolist())) if len(i) else None
    for t in range(len(T)):
        q = B[(int(b[t]), int(seite[t]))]; q = q or next(v for v in B.values() if v)
        for c in range(3): h, _, j, _ = q[1].find_nearest(Vector(P[T[t, c]])); j = q[0][j]; A = Q[U[j]]; n = np.cross(A[1] - A[0], A[2] - A[0]); u = np.linalg.solve(np.stack([A[1] - A[0], A[2] - A[0], n + 1e-9], 1), np.array(h) - A[0]); w = np.clip([1 - u[0] - u[1], u[0], u[1]], 0, 1); uv[t, c] = (w / w.sum()) @ uq[j]
        e = uv[t]   # über eine Naht hinweg gefasst: lieber die Lage der ersten Ecke nehmen
        if np.ptp(e, 0).max() > np.linalg.norm(np.ptp(P[T[t]], 0)) * 2.5 + 40: uv[t] = e[0] + (e - e[0]) * 0.05
    return uv

def zuschneiden(art, hi, lo):
    """hi, lo = (P, N, T, w) -> dasselbe mit Abwicklung (P, N, T, uv 0…1, w)"""
    aus, fein = [], None
    for P, N, T, w in (hi, lo):
        P, A, T, b, seite, glied = auftrennen(art, np.asarray(P, float), np.concatenate([N, np.asarray(w, float)[:, None]], 1), np.asarray(T))
        if fein is None: uv, _ = flach(P, T, b, seite, glied, art); fein = (P, T, b, seite, uv)
        else: uv = zuordnen(P, T, b, seite, *fein)
        uv = np.clip(uv / (KACHEL * WEITE), 0, 1); z = np.concatenate([T.reshape(-1, 1), np.round(uv.reshape(-1, 2) * 65535)], 1); _, i, k = np.unique(z, axis=0, return_index=True, return_inverse=True); v = T.reshape(-1)[i]; n = A[v, :3]; aus.append((P[v], n / np.maximum(1e-9, np.linalg.norm(n, axis=1, keepdims=True)), k.reshape(-1, 3), uv.reshape(-1, 2)[i], A[v, 3]))
    return aus
