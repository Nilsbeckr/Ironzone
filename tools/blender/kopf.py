"""Köpfe aus echter Anatomie: Blender --background --factory-startup --python tools/blender/kopf.py [-- 0,3]
Quelle: tools/blender/quelle/kopf.npz (CC0, Blender Studio). Je Fassung: Form verändern, vereinfachen, Haut malen, Relief aus dem feinen Netz.
Ergebnis: src/actors/forms/haupt.bin (Teile k0…, z0… = mit offenem Kragen) und assets/figur/haut<v>.webp (Farbe), relief<v>.webp (Normalen), haar<v>.webp (R Brauen und Wimpern, G Kopfhaar, B Bart)"""
import bpy, bmesh, sys, os, time, numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from form import *
Q = np.load(os.path.join(HIER, 'quelle', 'kopf.npz')); BILD = os.path.join(HIER, '..', '..', 'assets', 'figur'); os.makedirs(BILD, exist_ok=True); N = 1024
arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; T0 = time.time()

# ---- Fassungen: [Mitte (|x|, y, z), Reichweite, Verschiebung (x nach außen, y, z)] – jedes Gesicht bekommt eigene Knochen und Weichteile
G = {
    'kiefer': ((52, 62, -30), 30), 'kinn': ((0, 44, -94), 21), 'wange': ((44, 98, -66), 26), 'joch': ((56, 126, -52), 20), 'nasenruecken': ((0, 138, -100), 13), 'spitze': ((0, 112, -114), 13), 'fluegel': ((15, 108, -98), 10),
    'braue': ((26, 166, -84), 18), 'stirn': ((0, 196, -78), 34), 'lippeO': ((0, 83, -105), 11), 'lippeU': ((0, 70, -103), 10), 'schlaefe': ((66, 168, -26), 28), 'hals': ((34, 0, 10), 46), 'ohr': ((80, 134, 14), 26), 'mundwinkel': ((26, 74, -87), 11), 'traene': ((24, 134, -84), 11), 'scheitel': ((0, 250, 14), 60), 'lid': ((33, 153, -86), 9),
}
V = [
    dict(art='male', ton=(196, 146, 118), rot=1.0, alt=.25, bart=1, form=dict(kiefer=(3, 0, 0), nasenruecken=(0, 1, -2), braue=(0, -1, -1.5))),
    dict(art='male', ton=(170, 120, 88), rot=.7, alt=.35, bart=1.3, form=dict(nasenruecken=(0, 2, -4.5), spitze=(0, -2.5, -2), joch=(2.5, 0, -1), wange=(-2.5, 0, 1.5), lippeU=(0, 0, -1), braue=(0, -1.5, -2.5), kinn=(0, -1, -2))),
    dict(art='male', ton=(98, 64, 45), rot=.45, alt=.2, bart=.8, form=dict(fluegel=(3.6, 0, -.5), spitze=(0, -1, 1.5), nasenruecken=(0, 0, 2.5), lippeO=(0, 1.2, -3), lippeU=(0, -1, -3.4), joch=(1.5, 1, -2), mundwinkel=(1.5, 0, -1))),
    dict(art='male', ton=(190, 143, 118), rot=1.15, alt=1, bart=.9, form=dict(wange=(-3.2, -3, 3), kiefer=(3.5, -5, 0), traene=(0, -1, -1.6), lippeO=(0, 0, 2), lippeU=(0, 0, 1.4), spitze=(0, -3, -1.5), hals=(-2, 0, -3), ohr=(1.5, -2, 0), schlaefe=(-2.5, 0, 0), lid=(0, -1.6, 0), kinn=(0, -2, -1))),
    dict(art='male', ton=(205, 157, 131), rot=1.25, alt=.05, bart=.35, form=dict(kiefer=(-3.5, 2, 0), kinn=(0, 3, 1.5), wange=(2.2, 0, -1.6), nasenruecken=(0, 0, 1.5), spitze=(0, 1.5, 0), braue=(0, 1, 2), hals=(-4, 0, 0), joch=(-1.5, 0, 0))),
    dict(art='female', ton=(204, 154, 128), rot=1.0, alt=.1, bart=0, form=dict(kiefer=(-1, 0, 0))),
    dict(art='female', ton=(166, 114, 84), rot=.7, alt=.2, bart=0, form=dict(nasenruecken=(0, 1, -2.5), lippeU=(0, -.5, -1.6), lippeO=(0, .5, -1.4), joch=(2, 0, -1))),
]
def forme(p, F):
    q = p.copy(); ax = np.abs(p[:, 0]); s = np.tanh(p[:, 0] / 2.5)
    for k, v in F.items():
        (cx, cy, cz), r = G[k]; d2 = ((ax - cx) ** 2 + (p[:, 1] - cy) ** 2 + (p[:, 2] - cz) ** 2) / r ** 2; w = np.exp(-d2 * 1.4); q[:, 0] += s * v[0] * w; q[:, 1] += v[1] * w; q[:, 2] += v[2] * w
    return q
LIPPEN = {'male': ([0, 9, 18, 26.5], [75.8, 75.8, 75.1, 74.2]), 'female': ([0, 9, 16, 22.1], [79.1, 79.0, 78.6, 77.2])}   # Lippenspalt: |x| -> Höhe
def mund(p, art):
    """Lippen schließen (das Mundinnere fällt weg)"""
    q = p.copy(); ax = np.abs(p[:, 0]); my = np.interp(ax, *LIPPEN[art]); b = LIPPEN[art][0][3]; d = p[:, 1] - my; w = ss(b + 2.5, b - 3, ax) * ss(-80, -86, p[:, 2]); q[:, 1] -= np.sign(d) * np.minimum(np.abs(d) * .9, 1.75) * np.exp(-(d / 6) ** 2) * w; return q
def hals(p):
    """unterhalb des Halsansatzes auf die Weite des alten Halses ziehen, damit Kragen, Weste und Bindung passen"""
    q = p.copy(); y = p[:, 1]; k = ss(34, -14, y); R = np.interp(-y, [-40, 0, 40, 80], [60, 57, 61, 74]); Rz = np.interp(-y, [-40, 0, 40, 80], [60, 52, 53, 57]); cz = np.interp(-y, [-40, 0, 40, 80], [14, 21, 27, 31])
    a, b = q[:, 0] / R, (q[:, 2] - cz) / Rz; r = np.sqrt(a * a + b * b) + 1e-6; z = np.where(r > .82, .82 + .18 * np.tanh((r - .82) / .18), r); f = 1 + (z / r - 1) * k; q[:, 0] *= f; q[:, 2] = cz + (q[:, 2] - cz) * f; return q
def normalen(p, t):
    f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); n = np.zeros_like(p)
    for i in range(3): np.add.at(n, t[:, i], f)
    return n / np.maximum(1e-9, np.linalg.norm(n, axis=1, keepdims=True))
def nahN(p, t, f, ft):
    """Normalen der feinen Fläche an die grobe übertragen"""
    fn = normalen(f, ft); kd = KDTree(len(f)); [kd.insert(v, i) for i, v in enumerate(f.tolist())]; kd.balance(); return np.array([fn[[i for _, i, _ in kd.find_n(v, 5)]].mean(0) for v in p.tolist()])
def mesh(p, t, uv, ziel):
    """vereinfachen mit Blender (Nähte und Symmetrie bleiben)"""
    m = bpy.data.meshes.new('k'); m.from_pydata(p.tolist(), [], t.tolist()); u = m.uv_layers.new(name='u'); u.data.foreach_set('uv', uv.reshape(-1)); o = bpy.data.objects.new('k', m); bpy.context.scene.collection.objects.link(o)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, ziel / len(t)); d.use_symmetry = True; d.symmetry_axis = 'X'; d.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); q.calc_loop_triangles(); co = np.array([v.co for v in q.vertices]); tv = np.array([l.vertices for l in q.loop_triangles]); tl = np.array([l.loops for l in q.loop_triangles]).ravel()
    U = np.empty(len(q.loops) * 2, np.float32); q.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2)[tl].reshape(-1, 3, 2); e.to_mesh_clear(); bpy.data.objects.remove(o); return co, tv, U
AUG = (.86, .195, .072)   # Lage der Augen im Bild (Mitte u, v, Halbmesser) – dort lag das Mundinnere
def auge(mx, my, mz, ringe, seg):
    """Augapfel (nur vorn) mit Hornhautwölbung, uv flach von vorn"""
    P, U = [], []; r = 12.0
    for i in range(ringe + 1):
        a = i / ringe * 1.25
        for j in range(seg):
            b = j / seg * 2 * np.pi; R = r + .55 * np.exp(-(a / .42) ** 4); x, y, z = np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), -np.cos(a); P.append((mx + x * R, my + y * R, mz + z * R)); g = a / 1.25; U.append((AUG[0] + np.cos(b) * g * AUG[2], AUG[1] + np.sin(b) * g * AUG[2]))
    T = [];
    for i in range(ringe):
        for j in range(seg): a, b = i * seg + j, i * seg + (j + 1) % seg; T += [(a, a + seg, b), (b, a + seg, b + seg)]
    P, T, U = np.array(P), np.array(T), np.array(U); k = [len(set(map(tuple, np.round(P[t], 3).tolist()))) == 3 for t in T]; T = T[k]; f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); dreh = (f * (P[T[:, 0]] - [mx, my, mz])).sum(1) < 0; T[dreh] = T[dreh][:, ::-1]; n = P - [mx, my, mz]
    return P, n / np.linalg.norm(n, axis=1, keepdims=True), T, U
def bild(name, A, q=88):
    im = bpy.data.images.new(name, A.shape[1], A.shape[0]); im.colorspace_settings.name = 'Non-Color'; f = np.ones((*A.shape[:2], 4), np.float32); f[..., :3] = np.clip(A, 0, 255)[::-1] / 255; im.pixels.foreach_set(f.ravel()); s = bpy.context.scene; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'WEBP'; s.render.image_settings.quality = q; s.render.image_settings.color_mode = 'RGB'
    im.save_render(os.path.join(BILD, name + '.webp'), scene=s); bpy.data.images.remove(im)

def striche(B, kd, uvs, wurzeln, richt, lang, dicke, staerke, rng, biege=.25):
    """Härchen: Wurzel und Richtung im Raum (mm), gezeichnet in der Abwicklung"""
    for p, d, l in zip(wurzeln, richt, lang):
        P = []; d = d / (np.linalg.norm(d) + 1e-9)
        for i in range(6):
            _, j, a = kd.find(p)
            if a > 6: break
            P.append(uvs[j]); p = np.array(kd.find(p)[0]) + d * l / 5; d = d + (rng.random(3) - .5) * biege; d /= np.linalg.norm(d)
        for i in range(len(P) - 1):
            a, b = P[i], P[i + 1]; L = np.hypot(*(b - a))
            if L > 24: break
            for s in np.linspace(0, 1, int(L * 1.6) + 2):
                x, y = a + (b - a) * s; w = staerke * (1 - .75 * (i + s) / 5); X, Y = int(x), int(y)
                for yy in (Y, Y + 1):
                    for xx in (X, X + 1):
                        if 0 <= xx < N and 0 <= yy < N: g = max(0, 1 - np.hypot(xx - x, yy - y) / dicke) * w; B[yy, xx] = max(B[yy, xx], g)

def haaransatz(p):
    """> 0 = behaart (mm über dem Haaransatz), wie zivil.mjs"""
    a = np.abs(np.arctan2(p[:, 0], -(p[:, 2] - 8))) / np.pi; return p[:, 1] - np.interp(a, [0, .12, .25, .3, .36, .4, .46, .6, .68, .76, 1], [200, 201, 206, 190, 166, 122, 164, 166, 122, 74, 62])
def bartzone(p):
    a = np.abs(np.arctan2(p[:, 0], -(p[:, 2] - 8))) / np.pi; oben = np.interp(a, [0, .05, .1, .16, .22, .3, .36, .4], [99, 98, 92, 78, 84, 102, 130, 138]); unten = np.interp(a, [0, .1, .2, .3, .4], [16, 18, 28, 48, 76])
    m = np.minimum(oben - p[:, 1], (p[:, 1] - unten) * .7); m = np.minimum(m, (.405 - a) * 200); mund = (np.sqrt((p[:, 0] / 26) ** 2 + ((p[:, 1] - 75.5) / 11) ** 2) - 1) * 9; return np.where(p[:, 2] < -40, np.minimum(m, mund), m)

def male(v, F, gp, gt, guv, fp, ft, fuv, am):
    """Haut, Relief und Haarmasken einer Fassung"""
    rng = np.random.default_rng(100 + v); halb = lambda p, t: p[t].mean(1)[:, 0] > 0
    fn, gn = normalen(fp, ft), nahN(gp, gt, fp, ft); h = halb(fp, ft); B, M = raster(fuv[h], np.concatenate([fp[ft[h]], fn[ft[h]]], 2), N); h = halb(gp, gt); C, M2 = raster(guv[h], np.concatenate([gp[gt[h]], gn[gt[h]]], 2), N); M &= M2
    p = B[M][:, :3].astype(float); p[:, 0] = np.abs(p[:, 0]); n = B[M][:, 3:6]; x, y, z = p.T
    g = lambda c, r: np.exp(-(((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2))
    alt = F['alt']; frau = F['art'] == 'female'
    # Lippen: Form in Mundhöhe, Ober- und Unterlippe getrennt gewölbt
    my, bx = np.interp(x, *LIPPEN[F['art']]), LIPPEN[F['art']][0][3]; u = np.clip(x / bx, 0, 1); ob = (10.2 if v != 2 else 11.6) * (1 - u ** 2.2) - 1.6 * np.exp(-(x / 3.2) ** 2); un = (10.2 if v != 2 else 11.4) * np.sqrt(np.clip(1 - u ** 2.0, 0, 1)); lip = np.where(y > my, ob - (y - my), un - (my - y)); lippe = ss(-1.2, 1.4, lip) * (z < -66) * (x < bx)
    # Relief (mm): Poren, Hautfelderung, Falten
    d1, r1 = zellen(p, .85, v); d2, _ = zellen(p, .42, v + 9); pz = 1 - .75 * lippe; tz = np.clip(g((0, 112, -108), (18, 20, 26)) + g((22, 112, -88), (20, 16, 26)) + .6 * g((0, 190, -84), (50, 26, 30)) + .5 * g((0, 46, -92), (22, 18, 20)), 0, 1.4)
    H = -.055 * ss(.38, .06, d1) * (.35 + tz) * pz - .02 * ss(.5, .1, d2) * pz + .035 * fbm(p, .55, 3, v) + .06 * fbm(p, .12, 3, v + 3)
    H -= lippe * .10 * ss(.25, .8, np.abs(np.sin(x * 1.15 + 1.2 * rausch(p, .35, 5)))) * (1 if frau else .8)
    f = lambda a: np.exp(-np.abs(a)); st = lambda q, w: np.exp(-(q / w) ** 2)
    stirn = g((0, 196, -84), (48, 24, 60)); W = sum(st(y - (c + 3.5 * np.cos(x * .06 + i) + 2 * rausch(p, .05, 40 + i)), 1.5) for i, c in enumerate((181, 191, 201, 210))) * stirn
    kraehe = g((56, 146, -62), (13, 14, 20)); W += .8 * sum(st((y - 146 - (x - 50) * k + 1.2 * rausch(p, .1, 60 + i)), 1.1) for i, k in enumerate((-.5, -.12, .25, .62))) * kraehe
    NL = np.interp(y, [56, 72, 92, 109], [32, 33, 27, 20]); W += 1.7 * st(x - NL, 2.6) * ss(58, 72, y) * ss(111, 101, y) * (z < -60) * (.5 + alt); W += .9 * st(x - 5.5, 1.3) * g((5, 160, -96), (6, 12, 30)) * (z < -80)
    HF = sum(st(y - c - 2 * np.cos(x * .05) - 2 * rausch(p, .06, 70 + i), 1.2) for i, c in enumerate((14, -6, -24))) * (z < 14); H -= (.03 + .5 * alt) * W * (.35 if frau else 1) + (.0 + .3 * max(0, alt - .2)) * HF
    H += .16 * alt * fbm(p, .25, 3, 21) * (kraehe + stirn * .6 + g((36, 130, -80), (18, 10, 20)))
    # Farbe
    t = np.array(F['ton'], float); rot = F['rot']; c = np.repeat(t[None], len(p), 0)
    c *= (1 + .045 * fbm(p, .035, 4, v))[:, None]; m1 = fbm(p, .16, 4, v + 5); c += m1[:, None] * np.array([5, -3, -4]) * rot; m2 = rausch(p, .9, v + 8); c *= (1 + .02 * m2)[:, None]
    fl = np.clip(.75 * g((40, 106, -72), (22, 20, 26)) + 1.0 * g((0, 112, -112), (13, 11, 16)) + .6 * g((16, 107, -96), (8, 8, 14)) + .9 * g((84, 136, 14), (14, 36, 28)) + .4 * g((0, 46, -94), (16, 13, 18)) + .3 * g((0, 164, -92), (16, 10, 20)), 0, 1)
    c += (fl * rot)[:, None] * np.array([12, -13, -12]); aug = g((30, 137, -84), (15, 8, 16)); c *= 1 - (aug * (.13 + .12 * alt))[:, None] * np.array([.75, 1, .8]); lid = g((33, 150, -88), (17, 8, 12)); c += (lid * rot)[:, None] * np.array([3, -9, -8])
    fett = ss(.42, .1, d1) * tz; c *= 1 - (.075 * fett * pz)[:, None]; W1 = np.clip(W, 0, 1.4) * (.12 + .8 * alt) * (.35 if frau else 1); c *= 1 - .16 * W1[:, None] * np.array([.7, 1, 1.05]); c *= 1 - (.12 * max(0, alt - .2)) * np.clip(HF, 0, 1)[:, None] * np.array([.7, 1, 1])
    lf = np.array([168, 92, 84], float) if v in (0, 3, 4) else np.array([150, 82, 68], float) if v == 1 else np.array([112, 62, 54], float) if v == 2 else np.array([176, 84, 80], float) if v == 5 else np.array([146, 72, 64], float)
    lk = lippe * (.72 if not frau else .85); c = c * (1 - lk[:, None]) + (lf * (1 + .1 * rausch(p, .8, 3))[:, None] * np.where(y > my, .86, 1.02)[:, None]) * lk[:, None]; spalt = st(y - my, .8) * (x < bx + 1) * (z < -66); c *= 1 - .62 * spalt[:, None]
    ds, zs = zellen(p, .075, v + 31); mal = (ds < .035 + .5 * (zs - .9)) & (zs > .9) & (lippe < .1); c[mal] = c[mal] * np.array([.72, .62, .58])
    if v in (0, 4, 5): sd, sz = zellen(p, .5, 77); c *= 1 - (ss(.34, .16, sd) * (sz > .55) * np.clip(g((26, 118, -90), (26, 14, 26)), 0, 1) * .16)[:, None] * np.array([.6, 1, 1.2])   # Sommersprossen
    if alt > .8: sd, sz = zellen(p + 3 * np.stack([rausch(p, .3, 90 + i) for i in range(3)], 1), .13, 5); c *= 1 - (ss(.42, .05, sd) * (sz > .86) * .10)[:, None] * np.array([.7, 1, 1.1])
    # Verdeckung (Ohrmuschel, Nasenlöcher, Augenwinkel, unter dem Kinn): in der Haut rötlich dunkel
    bvh = BVHTree.FromPolygons(fp.tolist(), ft.tolist()); ri = rng.normal(size=(28, 3)); ri /= np.linalg.norm(ri, axis=1, keepdims=True); ao = np.zeros((N, N), np.float32); L = np.argwhere(M)[::1]; k = 3; Z = np.zeros((N // k + 1, N // k + 1)); Y = np.zeros_like(Z)
    for yy, xx in L:
        if yy % k == 1 and xx % k == 1:
            q, m = B[yy, xx, :3], B[yy, xx, 3:6]; o = q + m * .35; s = 0; w = 0
            for r in ri:
                d = r @ m; r2 = r if d > 0 else -r; e = bvh.ray_cast(o.tolist(), r2.tolist(), 30); a = abs(d); w += a; s += a * (1 if e[0] is None else min(1, e[3] / 30) ** .6)
            Z[yy // k, xx // k] = s / w; Y[yy // k, xx // k] = 1
    A = rand(Z[..., None], Y > 0, 6)[..., 0]; iy, ix = np.nonzero(M); fy, fx = (iy - 1) / k, (ix - 1) / k; a, b = np.clip(np.floor(fy).astype(int), 0, A.shape[0] - 2), np.clip(np.floor(fx).astype(int), 0, A.shape[1] - 2); wy, wx = np.clip(fy - a, 0, 1), np.clip(fx - b, 0, 1)
    o = np.clip((A[a, b] * (1 - wy) * (1 - wx) + A[a + 1, b] * wy * (1 - wx) + A[a, b + 1] * (1 - wy) * wx + A[a + 1, b + 1] * wy * wx) * 1.06, .04, 1); c *= o[:, None] ** np.array([.62, .95, 1.0])
    farbe = np.zeros((N, N, 3), np.float32); farbe[M] = c; rau = np.zeros((N, N), np.float32); rau[M] = np.clip(.60 - .13 * tz - .16 * lippe + .05 * m1 + .10 * ss(.4, .1, d1), .3, .8)
    # Relief: Richtung der feinen Fläche und Höhen im Tangentenraum der groben
    HB = np.zeros((N, N), np.float32); HB[M] = H; PB = C[..., :3]; e = 1; du = lambda a: (np.roll(a, -e, 1) - np.roll(a, e, 1)) / 2; dv = lambda a: (np.roll(a, e, 0) - np.roll(a, -e, 0)) / 2
    innen = M & np.roll(M, 1, 0) & np.roll(M, -1, 0) & np.roll(M, 1, 1) & np.roll(M, -1, 1); U_, V_ = du(PB)[innen], dv(PB)[innen]; n0 = C[innen][:, 3:6]; n0 /= np.linalg.norm(n0, axis=1, keepdims=True); lu, lv = np.linalg.norm(U_, axis=1) + 1e-6, np.linalg.norm(V_, axis=1) + 1e-6
    Tu, Tv = U_ / lu[:, None], V_ / lv[:, None]; Tu -= n0 * (Tu * n0).sum(1)[:, None]; Tv -= n0 * (Tv * n0).sum(1)[:, None]; n1 = B[innen][:, 3:6]; n1 /= np.linalg.norm(n1, axis=1, keepdims=True); hu, hv = du(HB)[innen] / lu, dv(HB)[innen] / lv
    q = np.stack([(n1 * Tu).sum(1) - hu, (n1 * Tv).sum(1) - hv, np.clip((n1 * n0).sum(1), .3, 1)], 1); q /= np.linalg.norm(q, axis=1, keepdims=True); rel = np.zeros((N, N, 3), np.float32); rel[innen] = q
    # Haare: Brauen, Wimpern, Haaransatz, Bartstoppeln
    L = np.argwhere(M); s = L[(L.sum(1) % 2) == 0]; pp = B[s[:, 0], s[:, 1], :3].copy(); pp[:, 0] = np.abs(pp[:, 0]); kd = KDTree(len(pp)); [kd.insert(a, i) for i, a in enumerate(pp.tolist())]; kd.balance(); uvs = s[:, ::-1].astype(float); R = np.zeros((N, N)); K = np.zeros((N, N)); S = np.zeros((N, N))
    nb = 300 if not frau else 210; tt = rng.random(nb) ** 1.25 * .84; by = np.interp(tt, [0, .55, 1], [159.5, 166, 159.5]) + F['form'].get('braue', (0, 0, 0))[1]; dick = np.interp(tt, [0, .2, .6, 1], [4.6, 4.8, 3.6, 1.2]) * (.62 if frau else 1); wz = np.stack([10.5 + tt * 43, by + (rng.random(nb) - .5) * 2 * dick, np.interp(tt, [0, .5, 1], [-95, -88, -66])], 1)
    striche(R, kd, uvs, wz, np.stack([.55 + tt * .5, 1.0 - 1.5 * tt, tt * .8], 1), 6 + rng.random(nb) * 4.5, 1.25, .95, rng, .16)
    nw = 90; tt = rng.random(nw); a = np.pi * (.04 + .92 * tt); wz = np.stack([33 - np.cos(a) * 15.5, 146.8 + np.sin(a) * 5.0, np.full(nw, -86.)], 1); striche(R, kd, uvs, wz, np.stack([-np.cos(a), np.full(nw, .9), np.zeros(nw)], 1), 1.6 + rng.random(nw) * 1.6, 1.3, .85, rng, .05)
    ha, bz = haaransatz(p), bartzone(p); fleck = fbm(p, .09, 3, 51); hb = np.zeros((N, N)); hb[M] = ss(-2, 16, ha + 5 * fleck); alleP = p; cand = np.nonzero(ha > -5)[0]; nk = 9000; w = rng.choice(cand, nk); wz = alleP[w]; oben = ss(196, 226, wz[:, 1]); striche(K, kd, uvs, wz, np.stack([.15 * np.ones(nk), -1 + 1.0 * oben, .45 + .6 * oben], 1), 4 + rng.random(nk) * 6, 1.1, .9, rng, .2); K = np.maximum(K * np.clip(hb * 3, 0, 1), hb * .62)
    if F['bart'] > 0:
        cand = np.nonzero(bz > 0)[0]; ns = 11000; w = rng.choice(cand, ns); w = w[rng.random(ns) < ss(0, 12, bz[w]) * .85 + .15]; wz = alleP[w]; striche(S, kd, uvs, wz, np.stack([.3 * np.ones(len(w)), -np.ones(len(w)), np.zeros(len(w))], 1), .7 + rng.random(len(w)) * .8, 1.05, .8, rng, .1); sb = np.zeros((N, N)); sb[M] = ss(0, 16, bz) * (.8 + .4 * fleck); S = np.maximum(S * .9, 0) + .30 * sb
    # Auge: Lederhaut mit Äderchen, Regenbogenhaut, Pupille, Schatten des Oberlids
    Y_, X_ = np.mgrid[0:N, 0:N]; ex, ey = (X_ + .5) / N - AUG[0], 1 - (Y_ + .5) / N - AUG[1]; er = np.hypot(ex, ey) / AUG[2]; w = np.arctan2(ey, ex); E = er < 1.02; mm = er * 1.25 * 12; er_, w_, mm = er[E], w[E], mm[E]; pe = np.stack([np.cos(w_) * mm, np.sin(w_) * mm, np.full(len(mm), v * 9.)], 1)
    iris = [(92, 118, 134), (96, 66, 38), (52, 33, 20), (112, 122, 116), (92, 110, 80), (86, 104, 96), (74, 48, 28)][v]; weiss = np.array([214, 204, 194.]) - np.outer(ss(6, 14, mm), (22, 40, 40)); ad = ss(.06, .0, np.abs(rausch(np.stack([np.cos(w_) * 5, np.sin(w_) * 5, mm * .12], 1), 1.6, 3))) * ss(6.5, 11, mm); weiss -= ad[:, None] * np.array([10, 60, 56])
    fa = .72 + .34 * rausch(np.stack([np.cos(w_) * 14, np.sin(w_) * 14, mm * .25], 1), 1.3, 8) + .34 * ss(3.8, 2.2, mm); ir = np.array(iris) * fa[:, None] * (1 - .62 * ss(4.7, 5.9, mm))[:, None]; ki = ss(6.15, 5.6, mm)[:, None]; ec = weiss * (1 - ki) + ir * ki; pu = ss(2.15, 1.8, mm)[:, None]; ec = ec * (1 - pu) + 7 * pu
    hy = np.sin(w_) * mm; ec *= (1 - .42 * ss(2.2, 6, hy) - .12 * ss(-3.4, -6, hy))[:, None]; farbe[E] = ec; rau[E] = .08 + .12 * ss(5.5, 8, mm); rel[E] = (0, 0, 1); MM = M | E
    fu = rand(farbe, MM, 10); fu[fu.sum(2) == 0] = t; bild(f'haut{v}', fu, 90); RR = rand(rel, innen | E, 10); RR[~(innen | E) & (np.abs(RR).sum(2) == 0)] = (0, 0, 1); RR /= np.maximum(1e-6, np.linalg.norm(RR, axis=2, keepdims=True)); rz = rand(rau[..., None], MM, 10)[..., 0]; bild(f'relief{v}', np.stack([RR[..., 0] * 127.5 + 127.5, RR[..., 1] * 127.5 + 127.5, rz * 255], 2), 92); bild(f'haar{v}', rand(np.stack([R, K, np.clip(S, 0, 1)], 2).astype(np.float32), M, 10) * 255, 86)

def saeubern(p, t, uv):
    mund = (np.floor(uv.mean(1))[:, 0] == 1) & (p[t].mean(1)[:, 1] > 30) & (p[t].mean(1)[:, 2] < -4); t, uv = t[~mund], uv[~mund]
    """Mundinneres weg (die Lippen sind geschlossen), dort liegen später die Augen"""
    c = uv.mean(1); kach = np.floor(c).astype(int); brust = (kach[:, 0] != 0) | (kach[:, 1] % 2 != 0); uv = uv - np.floor(c)[:, None]; uv[brust] = (.16, .4); c = uv.mean(1); k = ~((c[:, 0] > .76) & (c[:, 1] < .32)); return t[k], uv[k]   # beide Hälften teilen sich ein Bild; was zur Brust gehört, liegt unter der Kleidung
def deckel(p, t, uv, n):
    """offenen Halsrand unten schließen"""
    k = {}; 
    for a, b, c in t.tolist():
        for e in ((a, b), (b, c), (c, a)): k[e] = 1
    R = [e for e in k if (e[1], e[0]) not in k and p[e[0]][1] < 10 and p[e[1]][1] < 10]; m = p[[e[0] for e in R]].mean(0); m[1] -= 2; i = len(p); return np.vstack([p, m]), np.vstack([t, [(b, a, i) for a, b in R]]), np.concatenate([uv, np.full((len(R), 3, 2), (.16, .4))]), np.vstack([n, [0, -1, 0]])

def feld(d=4):
    """Abstandsfeld des Männerkopfs für tools/formen/figur (Haare, Bart, Sturmhaube, Kinnriemen sitzen dadurch auf dem echten Kopf)"""
    p, t, uv = hals(mund(Q['male_fein_p'].astype(float), 'male')), Q['male_fein_t'], Q['male_fein_uv']; t, uv = saeubern(p, t, uv); c = uv.mean(1); X, Y, Z = np.arange(0, 113, d), np.arange(-84, 297, d), np.arange(-140, 165, d); aus = {}
    for nam, tt in (('mit', t), ('ohne', t[~((c[:, 0] > .7) & (c[:, 1] > .7))])):
        b = bmesh.new(); vs = [b.verts.new(q) for q in p.tolist()]; [b.faces.new([vs[i] for i in f]) for f in tt.tolist()]; bmesh.ops.delete(b, geom=[w for w in b.verts if not w.link_faces], context='VERTS'); bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0); bmesh.ops.triangulate(b, faces=b.faces[:]); b.normal_update(); tr = BVHTree.FromBMesh(b)
        W = np.empty((len(X), len(Y), len(Z)), np.int32)
        for i, x in enumerate(X):
            for j, y in enumerate(Y):
                for k, z in enumerate(Z):
                    o, n, _, a = tr.find_nearest((x, y, z)); s = (x - o[0]) * n[0] + (y - o[1]) * n[1] + (z - o[2]) * n[2]; e = min(a if s > 0 else -a, ((x - 32.9) ** 2 + (y - 146.6) ** 2 + (z + 72.8) ** 2) ** .5 - 12.4); W[i, j, k] = round(e * 20)
        b.free(); aus[nam] = W
    with open(os.path.join(HIER, '..', 'formen', 'figur', 'kopfnetz.mjs'), 'w') as f:
        f.write('// Erzeugt von tools/blender/kopf.py: Abstandsfeld des Kopfes (1/20 mm, Gitter alle 4 mm, Hälfte x >= 0; Netz: Human Base Meshes, Blender Studio, CC0)\n'); f.write(f'export const N = {list(map(len, (X, Y, Z)))}, O = [0, -84, -140], D = {d};\n'); [f.write(f'export const {n} = [{",".join(map(str, w.ravel().tolist()))}];\n') for n, w in aus.items()]

if __name__ == '__main__':
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    formen = not arg or 'form' in arg; welche = [int(a) for a in arg if a != 'form'] if arg else range(len(V)); teile = {}
    for v, F in enumerate(V):
        if not formen and v not in welche: continue
        a = F['art']; um = lambda q: hals(forme(mund(q, a), F['form'])); gp, gt, guv = um(Q[a + '_grob_p'].astype(float)), Q[a + '_grob_t'], Q[a + '_grob_uv']; fp, ft, fuv = um(Q[a + '_fein_p'].astype(float)), Q[a + '_fein_t'], Q[a + '_fein_uv']; gt, guv = saeubern(gp, gt, guv); ft, fuv = saeubern(fp, ft, fuv)
        u = np.unique(gt); idx = np.full(len(gp), -1); idx[u] = np.arange(len(u)); gp, gt = gp[u], idx[gt]; am = Q[a + '_auge'].astype(float)
        for st, ziel, eye in () if not formen else (('hi', 5200, (7, 16)), ('lo', 900, (2, 8))):
            p, t, uv = mesh(fp, ft, fuv, ziel); n = nahN(p, t, fp, ft)
            for nam in ('k', 'z'):
                P, T, U, Nn = p, t, uv, n
                if nam == 'z':   # zum offenen Kragen: Nacken und Hals enden im Hemd
                    c = P[T].mean(1); s = c[:, 1] + 21 + .5 * (30 - c[:, 2]) > 0; T, U = T[s], U[s]
                P, T, U, Nn = deckel(P, T, U, Nn); tp, tu, tn = P[T], U, Nn[T]
                for sx in (-1, 1): ep, en, et, eu = auge(sx * am[0], am[1], am[2], *eye); eu = eu if sx > 0 else np.stack([2 * AUG[0] - eu[:, 0], eu[:, 1]], 1); tp, tu, tn = np.concatenate([tp, ep[et]]), np.concatenate([tu, eu[et]]), np.concatenate([tn, en[et]])
                if True:   # dunkler Grund hinter dem Lippenspalt
                    b = LIPPEN[a][0][3]; X = np.linspace(-b - .5, b + .5, 9); zz = -95.5 + (X / b) ** 2 * (13 if b > 25 else 11); my = np.interp(np.abs(X), *LIPPEN[a]); o1, u1 = np.stack([X, my + 5, zz], 1), np.stack([X, my - 5, zz], 1); e = np.concatenate([[(o1[i], o1[i + 1], u1[i]), (o1[i + 1], u1[i + 1], u1[i])] for i in range(8)]); f = np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0])[:, 2] > 0; e[f] = e[f][:, ::-1]
                    tp, tu, tn = np.concatenate([tp, e]), np.concatenate([tu, np.full((len(e), 3, 2), AUG[:2])]), np.concatenate([tn, np.broadcast_to([0, 0, -1.], e.shape)])
                q, m, i, w = ecken(tp, tu, tn); teile.setdefault(f'{nam}{v}', {})[st] = (q, m, i, w, None)
        if v in welche: male(v, F, gp, gt, guv, fp, ft, fuv, am); print('Haut', v, round(time.time() - T0, 1), 's', flush=True)
    if formen: schreibe('figur', 'haupt', teile); feld()
