"""Kleidung mit echten Falten: die glatte Grundform (GRUND in tools/formen/figur/anzug.mjs, hemden.mjs) wird als Stoff mit etwas Überweite auf den Körper gelegt und von
Blender ausgerechnet: er staucht sich in den Beugen, hängt durch und bleibt dort liegen, wo Weste, Gurte, Bund und Manschetten ihn halten.
Blender --background --factory-startup --python tools/blender/stoff.py -- anzug jacke <Zielordner> [Schritt mm] [Bilder] [Dreiecke nah] [fern]      -> <Zielordner>/<Teil>.npz
danach: python3.13 tools/blender/stoffpack.py <Zielordner>   -> src/actors/forms/stoff.bin"""
import bpy, sys, os, json, base64, subprocess, time, tempfile, numpy as np, openvdb as vdb
HIER = os.path.dirname(os.path.abspath(__file__)); JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'
A = sys.argv[sys.argv.index('--') + 1:]; datei, teil, ziel = A[:3]; h = float(A[3]) if len(A) > 3 else 7; bilder = int(A[4]) if len(A) > 4 else 60; nah = int(A[5]) if len(A) > 5 else 9000; fern = int(A[6]) if len(A) > 6 else 850
V = {'biege': 0.35, 'g': 0.08, 'gleit': 13, 'mehr': 1.0, 'quer': 0.45, 'beuge': 0.3, 'ein': 6, 'runden': 14, 'wechsel': 1.5, **json.loads(os.environ.get('STOFF', '{}'))}
t0 = time.time(); sag = lambda *a: print(f'[{teil} {time.time() - t0:5.1f}s]', *a, flush=True)
z = subprocess.run([JSC, '-m', os.path.join(HIER, 'gitter.mjs'), '--', datei, teil, str(h)], capture_output=True, text=True, check=True).stdout.split('\n'); K = json.loads(z[0]); F = np.frombuffer(base64.b64decode(z[1]), '<f4').reshape(K['n'])
def werte(p):
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as f: json.dump([round(float(v), 2) for v in p.ravel()], f)
    try: return np.array(json.loads(subprocess.run([JSC, '-m', os.path.join(HIER, 'werte.mjs'), '--', datei, teil, f.name], capture_output=True, text=True, check=True).stdout), np.float32).reshape(-1, 9)
    finally: os.remove(f.name)
def flaeche(iso):
    g = vdb.FloatGrid(60.0); g.copyFromArray(F.astype(np.float32)); p, t, q = g.convertToPolygons(isovalue=iso, adaptivity=0); p = p * K['s'] + np.array(K['o']); return p, q
def objekt(name, p, q):
    m = bpy.data.meshes.new(name); m.from_pydata((p / 1000).tolist(), [], q.tolist()); m.update(); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o
def feld(o, art='co'):
    m = o.data; a = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get(art, a); return a.reshape(-1, 3)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
p, q = flaeche(0.0)
# größte zusammenhängende Fläche behalten
def wurzeln(n, q):
    r = np.arange(n)
    while True:
        m = r[q].min(1); s = r.copy(); np.minimum.at(s, q.ravel(), np.repeat(m, q.shape[1])); s = s[s]
        if (s == r).all(): return r
        r = s
r = wurzeln(len(p), q); v, c = np.unique(r, return_counts=True); k = r == v[c.argmax()]; neu = np.cumsum(k) - 1; q = neu[q[k[q[:, 0]]]]; p = p[k]
tuch = objekt('tuch', p, q)
# Normalen müssen nach außen zeigen
tuch.data.update(); nn = feld(tuch, 'normal'); i = np.clip(np.round((p + nn * 6 - K['o']) / K['s']).astype(int), 0, np.array(K['n']) - 1)
if F[i[:, 0], i[:, 1], i[:, 2]].mean() < 0: q = q[:, ::-1]; bpy.data.objects.remove(tuch); tuch = objekt('tuch', p, q); nn = feld(tuch, 'normal')
W = werte(p); fest, aus, naht, weg, loch = W.T[:5]; sag('Netz', len(p), 'Punkte', 'fest', round(float((fest > 0.5).mean()), 2))
# sehr kleine Unregelmäßigkeit bricht die Symmetrie, damit nicht alles gleich knittert
sys.path.insert(0, HIER)
from form import rausch, fbm, schreibe
ruhe = p.copy(); start = p + nn * (1.6 * fbm(p.astype(np.float64), 0.022, 2, 5) + 1.2 * rausch(p.astype(np.float64), 0.05, 9))[:, None] * (1 - fest)[:, None]
# ---- Stoff rechnen: Fäden (längs, quer, schräg) und Biegung über zwei Maschen wollen ihre Zuschnittlänge, der Stoff bleibt zwischen Körper und größtem Abstand
achse, beuge = W[:, 5:8], W[:, 8]; n = len(p); rumpf = np.clip((achse[:, 1] - 0.93) / 0.05, 0, 1)
paare = np.unique(np.sort(np.concatenate([q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 3]], q[:, [3, 0]]]), 1), axis=0); diag = np.unique(np.sort(np.concatenate([q[:, [0, 2]], q[:, [1, 3]]]), 1), axis=0)
def gegenueber():
    """Punkte, die über einen gemeinsamen Nachbarn geradeaus verbunden sind"""
    N, aus = [[] for _ in range(n)], []; [(N[a].append(b), N[b].append(a)) for a, b in paare.tolist()]
    for m, L in enumerate(N):
        if len(L) < 3: continue
        v = p[L] - p[m]; v /= np.linalg.norm(v, axis=1, keepdims=True); c = v @ v.T
        for a in range(len(L)):
            b = int(c[a].argmin())
            if c[a, b] < -0.8 and (a < b or int(c[b].argmin()) != a): aus.append((L[a], L[b]))
    return np.array(aus)
bieg = gegenueber(); frei = 1 - np.clip(fest, 0, 1)
def soll(e):
    d = start[e[:, 1]] - start[e[:, 0]]; l = np.linalg.norm(d, axis=1); a = np.einsum('ij,ij->i', d, achse[e].mean(1)) ** 2 / np.maximum(l * l, 1e-9); f = frei[e].mean(1); w = K['weite'] * V['mehr'] * f * np.clip(1 + V['wechsel'] * fbm(start[e].mean(1).astype(np.float64), 0.007, 2, 23), 0.05, 2.6)   # mal straff, mal faltig
    return l, l * (1 + (w + V['beuge'] * beuge[e].mean(1) * f) * a + w * V['quer'] * (1 - a)) if 'rumpf' not in V else l * (1 + (w * (1 - (1 - V['rumpf']) * rumpf[e].mean(1)) + V['beuge'] * beuge[e].mean(1) * f) * a + w * V['quer'] * (1 - (1 - V['rumpf']) * rumpf[e].mean(1)) * (1 - a))
C3 = [(e, *soll(e), a, b) for e, a, b in ((paare, 1.0, 1.0), (diag, 0.45, 0.45), (bieg, 0.0, V['biege']))]; zahl = np.maximum(1, sum(np.bincount(e.ravel(), np.full(e.size, max(a, b)), n) for e, _, _, a, b in C3))[:, None]
GR = np.stack(np.gradient(F, K['s']), 3); NG = np.array(K['n'])
def abstand(x):
    u = np.clip((x - K['o']) / K['s'], 0, NG - 1.001); i = u.astype(int); f = u - i; d = 0; g = 0
    for k in range(8): o = np.array([k & 1, k >> 1 & 1, k >> 2 & 1]); w = np.where(o, f, 1 - f).prod(1); j = i + o; d = d + w * F[j[:, 0], j[:, 1], j[:, 2]]; g = g + w[:, None] * GR[j[:, 0], j[:, 1], j[:, 2]]
    return d, g / np.maximum(1e-6, np.linalg.norm(g, axis=1, keepdims=True))
x = start.copy(); v = np.zeros_like(x); dt = 1 / 60; halt = np.clip(fest, 0, 1)[:, None] ** 2; ein = -V['ein'] * frei - 0.5; hoch = 0.6 + (np.maximum(aus, 1) - 0.6) * frei
for b in range(bilder):
    v = (v + np.array([0, -9810 * V['g'] * dt, 0])) * 0.8; alt = x.copy(); x = x + v * dt; t = min(1, (b + 1) / (bilder * 0.6)); f, g = abstand(x)
    for r in range(V['runden']):
        dx = np.zeros_like(x)
        for e, l0, l1, kz, kd in C3:
            d = x[e[:, 1]] - x[e[:, 0]]; ln = np.sqrt((d * d).sum(1)); c = ln - l0 - (l1 - l0) * t; w = (0.5 * np.where(c > 0, kz, kd) * c / np.maximum(ln, 1e-6))[:, None] * d
            for a in range(3): dx[:, a] += np.bincount(e[:, 0], w[:, a], n) - np.bincount(e[:, 1], w[:, a], n)
        x = x + dx / zahl * 1.5
        if r % 2: f, g = abstand(x); x = x + g * (np.maximum(ein - f, 0) - np.maximum(f - hoch, 0))[:, None]
        w = x - start; k = nn * np.einsum('ij,ij->i', w, nn)[:, None]; w = w - k; l = np.linalg.norm(w, axis=1); x = start + k + w * np.minimum(1, V['gleit'] / np.maximum(l, 1e-6))[:, None]   # Reibung: der Stoff rutscht nur wenig über den Körper
        x = x + (start - x) * halt
    v = (x - alt) / dt
wild = np.linalg.norm(x - ruhe, axis=1) > 45; x[wild] = ruhe[wild]
for _ in range(6):   # einzelne ausgerissene Maschen zwischen ihre Nachbarn zurückholen
    m = np.zeros_like(x); z = np.zeros(n); [np.add.at(m, paare[:, k], x[paare[:, 1 - k]]) for k in (0, 1)]; z = np.bincount(paare.ravel(), minlength=n); m /= np.maximum(z, 1)[:, None]; k = np.linalg.norm(x - m, axis=1) > 0.42 * h; x[k] = m[k]
tief = np.einsum('ij,ij->i', x - ruhe, nn); L0, L1 = (np.linalg.norm(P[paare[:, 0]] - P[paare[:, 1]], axis=1) for P in (ruhe, x)); fr = fest[paare].max(1) < 0.05
sag('Kanten länger um', round(float((L1[fr].sum() / L0[fr].sum() - 1) * 100), 1), '% Falten Mittel', round(float(np.abs(tief).mean()), 1), 'größte', round(float(tief.max()), 1), round(float(tief.min()), 1))
# verfeinern (Punkte der Ruheform laufen mit), Nähte und Öffnungen auftragen
def fein(P, q):
    o = objekt('f', P, q); mm = o.modifiers.new('s', 'SUBSURF'); mm.levels = mm.render_levels = 1; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); n = len(me.vertices); a = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', a); b = np.empty(len(me.polygons) * 4, np.int32); me.polygons.foreach_get('vertices', b); e.to_mesh_clear(); bpy.data.objects.remove(o); return a.reshape(-1, 3) * 1000, b.reshape(-1, 4)
X, Q = fein(x, q); R, _ = fein(ruhe, q); W = werte(R); T = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
def normalen(P, T): a = P[T]; n = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); o = np.zeros_like(P); [np.add.at(o, T[:, i], n) for i in range(3)]; return o / np.maximum(1e-9, np.linalg.norm(o, axis=1, keepdims=True))
N = normalen(X, T); X = X + N * W[:, 2:3] * (1 if K['steif'] == 1 else 1)
def schneide(P, L, T, f):
    """nur den Teil mit f < 0 behalten, Dreiecke an der Linie geteilt; L = weitere Spalten je Punkt"""
    P, L, f = list(P), list(L), list(f); neu, mitte = [], {}
    def m(a, b):
        k = (min(a, b), max(a, b))
        if k not in mitte: a, b = k; t = f[a] / (f[a] - f[b]); mitte[k] = len(P); P.append(P[a] + (P[b] - P[a]) * t); L.append(L[a] + (L[b] - L[a]) * t); f.append(0.0)
        return mitte[k]
    F0 = np.array(f); i = F0[T] < 0; s = i.sum(1); out = [T[s == 3]]
    for t, k in zip(T[(s == 1) | (s == 2)], i[(s == 1) | (s == 2)]):
        j = int(np.argmax(k)) if k.sum() == 1 else int(np.argmin(k)); a, b, c = t[j], t[(j + 1) % 3], t[(j + 2) % 3]; ab, ca = m(a, b), m(c, a)
        neu += [[a, ab, ca]] if k.sum() == 1 else [[ab, b, c], [ab, c, ca]]
    if neu: out.append(np.array(neu))
    T = np.concatenate(out); u, inv = np.unique(T, return_inverse=True); return np.array(P)[u], np.array(L)[u], inv.reshape(-1, 3)
X, L, T = schneide(X, W, T, W[:, 4]) if K['tief'] else (X, W, T); weg = L[:, 3] - 6
if K['tief']:   # Saum: Rand 1. umlegen (Dicke des Stoffs) – ein Streifen nach innen
    k = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); u, z = np.unique(k, axis=0, return_counts=True); ein = {tuple(e) for e in u[z == 1]}; N = normalen(X, T); neu = {}; Z, ZL = [], []; TT = []
    for t in T:
        for i in range(3):
            a, b = int(t[i]), int(t[(i + 1) % 3])
            if (min(a, b), max(a, b)) in ein:
                for v in (a, b):
                    if v not in neu: neu[v] = len(X) + len(Z); Z.append(X[v] - N[v] * K['tief']); ZL.append(L[v])
                TT += [[b, a, neu[a]], [b, neu[a], neu[b]]]
    X = np.concatenate([X, np.array(Z)]); L = np.concatenate([L, np.array(ZL)]); T = np.concatenate([T, np.array(TT)])
k = (L[T, 3] > 0).all(1) & ('ganz' not in V); T = T[~k];   # 'ganz': nichts wegschneiden (Unterlage für ausruestung.py)
u, inv = np.unique(T, return_inverse=True); X, L, T = X[u], L[u], inv.reshape(-1, 3); sag('fein', len(T), 'Dreiecke')
N = normalen(X, T)
# Wölbung: Faltenrücken heller abgewetzt, Täler dunkler
def woelbung(P, N, T, n=3):
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); a, b = e.T; g = np.bincount(a, minlength=len(P)) + np.bincount(b, minlength=len(P)); w = None
    d = np.einsum('ij,ij->i', P[b] - P[a], N[a]); w = np.bincount(a, d, len(P)); d = np.einsum('ij,ij->i', P[a] - P[b], N[b]); w = (w + np.bincount(b, d, len(P))) / np.maximum(g, 1)
    for _ in range(n): w = (w + (np.bincount(a, w[b], len(P)) + np.bincount(b, w[a], len(P))) / np.maximum(g, 1)) / 2
    return -w
C = woelbung(X, N, T, 6); C = np.clip(C / max(1e-6, np.percentile(np.abs(C), 97)), -1, 1)
def stufe(anzahl):
    o = objekt('d', X, T); 
    if len(T) > anzahl: mm = o.modifiers.new('d', 'DECIMATE'); mm.ratio = anzahl / len(T); mm.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); me.calc_loop_triangles(); a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', a); P = a.reshape(-1, 3) * 1000; t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t); t = t.reshape(-1, 3); e.to_mesh_clear(); bpy.data.objects.remove(o)
    from mathutils.kdtree import KDTree
    kd = KDTree(len(X)); [kd.insert(v, i) for i, v in enumerate(X)]; kd.balance(); r = 3.0 if anzahl > 3000 else 12.0; NN = np.zeros_like(P); w = np.zeros(len(P)); n0 = normalen(P, t)
    for i, v in enumerate(P):
        T2 = kd.find_range(v, r) or [kd.find(v)]; j = np.array([q[1] for q in T2]); g = np.maximum(0.02, np.einsum('ij,j->i', N[j], n0[i])) * (1.05 - np.array([q[2] for q in T2]) / r).clip(0.05); NN[i] = (N[j] * g[:, None]).sum(0); w[i] = (C[j] * g).sum() / g.sum()
    return P, NN / np.maximum(1e-9, np.linalg.norm(NN, axis=1, keepdims=True)), t, w
H, G = stufe(nah), stufe(fern); os.makedirs(ziel, exist_ok=True); np.savez_compressed(os.path.join(ziel, teil + '.npz'), **{f'{n}{i}': v for n, S in (('hi', H), ('lo', G)) for i, v in enumerate(S)}); sag('fertig', len(H[2]), len(G[2]))
