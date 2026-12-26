"""Gerechnete Kleidungsstücke (stoff.py) in src/actors/forms/stoff.bin einsetzen, die übrigen Teile bleiben wie sie sind.
bash tools/blender/rechne.sh stoffpack.py <Ordner mit <teil>.npz> [<Arbeitsordner der Ausrüstung>]
Mit Ausrüstung: Stoff, der ganz unter Weste, Rucksack oder Koppel verschwindet, fällt weg (dafür jacke mit STOFF='{"ganz":1}' rechnen)."""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from form import schreibe, lese
from schnitt import zuschneiden, WEITE
A = sys.argv[sys.argv.index('--') + 1:]; z = A[0]; ausr = A[1] if len(A) > 1 else None; T = lese('figur', 'stoff')
RUMPF = {'jacke': ['weste', 'rucksack', 'koppel'], 'hose': ['koppel', 'weste']}   # was darüber liegen kann; Ausrüstung steht im Rumpfsystem, 80 mm über dem Ursprung der Kleidung

def verdeckt(P, N, D, extra, strahlen=36, weit=400.0):
    """Dreiecke, von deren Oberfläche aus man auch durch Spalten nirgends ins Freie sieht"""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    Q = np.concatenate([e[0] for e in extra]); o = np.cumsum([0] + [len(e[0]) for e in extra[:-1]]); U = np.concatenate([e[1] + k for e, k in zip(extra, o)]); B = BVHTree.FromPolygons(Q.tolist(), U.tolist()); i = np.arange(strahlen) + 0.5; h = 1 - i / strahlen * 0.2; w = i * 2.399963; R = np.stack([np.sqrt(1 - h * h) * np.cos(w), np.sqrt(1 - h * h) * np.sin(w), h], 1); zu = np.zeros(len(P), bool)
    for k in range(len(P)):
        n = N[k]; u = np.cross(n, [0, 1, 0] if abs(n[1]) < 0.9 else [1, 0, 0]); u /= max(1e-9, np.linalg.norm(u)); v = np.cross(n, u); s = Vector(P[k] - n * 3.0)   # etwas darunter beginnen: eingesunkene Ausrüstung zählt mit
        zu[k] = all(B.ray_cast(s, Vector(q), weit)[0] is not None for q in R @ np.stack([u, v, n]))
    return zu

def einfacher(P, N, T, W, ziel):
    """auf ziel Dreiecke vereinfachen; Normalen und Abnutzung vom feinen Netz übernehmen"""
    import bpy
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    m = bpy.data.meshes.new('e'); m.from_pydata(P.tolist(), [], T.tolist()); o = bpy.data.objects.new('e', m); bpy.context.scene.collection.objects.link(o); k = o.modifiers.new('d', 'DECIMATE'); k.ratio = ziel / len(T); k.use_collapse_triangulate = True; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); q.calc_loop_triangles()
    p = np.array([v.co[:] for v in q.vertices]); t = np.array([l.vertices[:] for l in q.loop_triangles]); e.to_mesh_clear(); bpy.data.objects.remove(o); B = BVHTree.FromPolygons(P.tolist(), T.tolist()); a = p[t]; f = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); g = np.zeros_like(p); [np.add.at(g, t[:, i], f) for i in range(3)]; g /= np.maximum(1e-9, np.linalg.norm(g, axis=1, keepdims=True)); nn, w = np.zeros_like(p), np.zeros(len(p))
    for i, v in enumerate(p):
        c, _, j, _ = B.find_nearest(Vector(v)); A3 = P[T[j]]; u = np.linalg.solve(np.stack([A3[1] - A3[0], A3[2] - A3[0], np.cross(A3[1] - A3[0], A3[2] - A3[0]) + 1e-9], 1), np.array(c) - A3[0]); b = np.clip([1 - u[0] - u[1], u[0], u[1]], 0, 1); b /= b.sum(); nn[i] = b @ N[T[j]]; w[i] = b @ W[T[j]]
        if nn[i] @ g[i] < 0.2: nn[i] = g[i]
    return p, nn / np.maximum(1e-9, np.linalg.norm(nn, axis=1, keepdims=True)), t, w
ZIEL = {'hi': 14000, 'lo': 1100}

for n in sorted(os.listdir(z)):
    if not n.endswith('.npz'): continue
    d = np.load(os.path.join(z, n)); name = n[:-4]; st = {}
    for s in ('hi', 'lo'):
        p, nn, t, w = (d[f'{s}{i}'] for i in range(4)); weg = 0
        if ausr and name in RUMPF:
            extra = []
            for teil in RUMPF[name]: e = np.load(os.path.join(ausr, f'tief_{teil}.npz')); extra.append((e['P'] + [0, 80, 0], e['T']))
            zu = verdeckt(p, nn, t, extra); k = zu[t].all(1); e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
            for _ in range(3 if s == 'hi' else 1): rand = np.zeros(len(p), bool); rand[t[~k]] = True; k = k & ~rand[t].any(1)   # einige Reihen unter dem Rand stehen lassen
            weg = int(k.sum()); t = t[~k]; u, t = np.unique(t, return_inverse=True); t = t.reshape(-1, 3); p, nn, w = p[u], nn[u], w[u]
        if len(t) > ZIEL[s] * 1.02: p, nn, t, w = einfacher(p, nn, t, w, ZIEL[s])
        st[s] = (p, nn, t, None, np.clip(0.5 + 0.5 * w, 0, 1)); print(name, s, len(t), 'Dreiecke, verdeckt', weg)
    T[name] = st
SCHNITT = {'jacke': 'hemd', 'dienst': 'hemd', 'oberhemd': 'hemd', 'sakko': 'hemd', 'hose': 'hose', 'hoseZ': 'hose'}   # an den Nähten auftrennen und flach legen (schnitt.py)
for name, art in SCHNITT.items():
    if 'uv' in (T[name].get('m') or {}): continue
    print(name); hi, lo = zuschneiden(art, *((g[0], g[1], g[2], g[4]) for g in (T[name]['hi'], T[name]['lo']))); T[name] = {'hi': hi, 'lo': lo, 'm': {**(T[name].get('m') or {}), 'uv': WEITE}}
schreibe('figur', 'stoff', T)
