"""Haare und Bärte als Strähnenkarten auf den echten Köpfen: Blender --background --factory-startup --python tools/blender/frisur.py
Jede Karte folgt der Kämmrichtung über den Schädel; Bild der Strähnen: assets/figur/straehnen.webp (Helligkeit) und straehnenA.webp (Deckung).
Ergebnis: src/actors/forms/frisur.bin, Teile S0 (Seitenscheitel auf Kopf 0), K1 (kurz), U1 (unter Mützen), N5 (zusammengebunden), B1 (Vollbart), b1 (kurzer Bart)"""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils.bvhtree import BVHTree
import kopf as KO
from form import *
SPALTEN = 8
def straehnenbild(N=1024):
    """8 Streifen nebeneinander: 0–2 dicht mit ausgefranster Spitze, 3–5 locker, 6–7 Bart (kraus). v läuft von der Wurzel (0, unten) zur Spitze"""
    rng = np.random.default_rng(4); L = np.zeros((N, N)); A = np.zeros((N, N)); w = N // SPALTEN
    for s in range(SPALTEN):
        n = (30, 26, 24, 13, 11, 9, 13, 10)[s]; kraus = s >= 6
        for _ in range(n):
            x0 = rng.random() * .84 + .08; x1 = x0 + (rng.random() - .5) * (.34 if s > 2 else .16); x1 = min(.95, max(.05, x1)); b = (rng.random() - .5) * .16; l = (.55 + .45 * rng.random() ** .6) if s > 2 else (.7 + .3 * rng.random() ** .7); hell = .5 + .5 * rng.random(); d0 = (2.1 + rng.random() * 1.5) * N / 1024; ph = rng.random() * 6.3; anf = rng.random() * .05
            for i in range(int(N * anf), int(N * l)):
                t = i / N; q = t / l; x = (x0 + (x1 - x0) * q + b * np.sin(q * 3.1) + (.035 * np.sin(q * 11 + ph) * q if kraus else .006 * np.sin(q * 17 + ph))) * w; d = d0 * (1 - .72 * q ** 2.4); X = int(np.floor(x - d)); y = N - 1 - i
                for k in range(X, X + int(2 * d) + 3):
                    if 1 <= k < w - 1:
                        a = min(1, max(0, d - abs(k + .5 - x) + .5)); j = s * w + k; h = hell * (1 - .25 * abs(k + .5 - x) / d)
                        if a > 0: L[y, j] = L[y, j] * (1 - a) + h * a; A[y, j] = max(A[y, j], a)
    # Farbe unter die durchsichtigen Stellen ziehen
    B = rand(L[..., None].astype(np.float32), A > .02, 24)[..., 0]; B[B == 0] = .6; g = np.repeat(B[..., None], 3, 2) * 255; KO.bild('straehnen', g, 88); KO.bild('straehnenA', np.repeat(A[..., None], 3, 2) * 255, 88)

class Kopf:
    def __init__(s, v):
        F = KO.V[v]; a = F['art']; um = lambda q: KO.hals(KO.forme(KO.mund(q, a), F['form'])); s.p = um(KO.Q[a + '_fein_p'].astype(float)); t, uv = KO.saeubern(s.p, KO.Q[a + '_fein_t'], KO.Q[a + '_fein_uv']); c = uv.mean(1); t = t[~((c[:, 0] > .7) & (c[:, 1] > .7))]
        b = bmesh.new(); vs = [b.verts.new(q) for q in s.p.tolist()]; [b.faces.new([vs[i] for i in f]) for f in t.tolist()]; bmesh.ops.delete(b, geom=[w for w in b.verts if not w.link_faces], context='VERTS'); bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0); bmesh.ops.triangulate(b, faces=b.faces[:]); b.normal_update(); s.baum = BVHTree.FromBMesh(b); b.free()
        s.t = t; f = np.cross(s.p[t[:, 1]] - s.p[t[:, 0]], s.p[t[:, 2]] - s.p[t[:, 0]]); s.fl = np.linalg.norm(f, axis=1); s.n = KO.normalen(s.p, t)
    def nah(s, q): o, n, _, a = s.baum.find_nearest(q.tolist()); return np.array(o), np.array(n)
    def wurzeln(s, rng, zone, abstand, n=26000):
        """gleichmäßig verteilte Wurzeln, wo zone(p) > 0"""
        i = rng.choice(len(s.t), n, p=s.fl / s.fl.sum()); u, w = rng.random(n), rng.random(n); k = u + w > 1; u[k], w[k] = 1 - u[k], 1 - w[k]; T = s.t[i]; g = np.stack([1 - u - w, u, w], 1)[..., None]; P = (s.p[T] * g).sum(1); Nn = (s.n[T] * g).sum(1); z = zone(P); P, Nn, z = P[z > 0], Nn[z > 0], z[z > 0]; aus, gitter = [], {}
        for j, q in enumerate(P):
            r = abstand(q, z[j]) if callable(abstand) else abstand; c = tuple((q // 12).astype(int)); ok = True
            for a in range(-1, 2):
                for b in range(-1, 2):
                    for d in range(-1, 2):
                        for e in gitter.get((c[0] + a, c[1] + b, c[2] + d), ()):
                            if ((P[e] - q) ** 2).sum() < r * r: ok = False
            if ok: gitter.setdefault(c, []).append(j); aus.append(j)
        aus = np.array(aus); return P[aus], Nn[aus] / np.linalg.norm(Nn[aus], axis=1, keepdims=True), z[aus]

class Karten:
    def __init__(s): s.P, s.N, s.T, s.U, s.W = [], [], [], [], []
    def karte(s, bahn, normalen, breite, spalte, hell, rng, spitze=.45):
        """bahn = Punkte von der Wurzel zur Spitze; flach auf der Oberfläche liegend, zur Spitze schmaler"""
        n = len(bahn); o = len(s.P); d = np.gradient(bahn, axis=0); u0 = (spalte + .03) / SPALTEN; u1 = (spalte + .97) / SPALTEN; kipp = (rng.random() - .5) * .9
        if rng.random() < .5: u0, u1 = u1, u0
        for i in range(n):
            t = i / (n - 1); a = d[i] / (np.linalg.norm(d[i]) + 1e-9); m = normalen[i]; q = np.cross(m, a); q /= np.linalg.norm(q) + 1e-9; q = q * np.cos(kipp) + m * np.sin(kipp) * .8; b = breite * (1 - spitze * t ** 1.5) / 2
            for sx, u in ((-1, u0), (1, u1)): s.P.append(bahn[i] + q * sx * b); s.N.append(m + q * sx * .35 - a * .15); s.U.append((u, .01 + .98 * t)); s.W.append(hell * (.28 + .72 * min(1, t * 1.7)))
            if i: a, b, c, e = o + 2 * i - 2, o + 2 * i - 1, o + 2 * i, o + 2 * i + 1; s.T += [(a, c, b), (b, c, e)]
    def fertig(s):
        P, N_, T = np.array(s.P), np.array(s.N), np.array(s.T); return P, N_ / np.linalg.norm(N_, axis=1, keepdims=True), T, np.array(s.U), np.array(s.W)

def eins(v): return v / (np.linalg.norm(v) + 1e-9)
def bahn(K, p, n, richt, lang, heb, seg, rng, wirr):
    """Strähne wächst aus der Haut und legt sich in Kämmrichtung; heb(t) = Höhe über der Haut (mm)"""
    B, M = [p - n * .6], [n]; q, m = p.copy(), n; ab = np.array([rng.normal(), rng.normal(), rng.normal()]) * wirr
    for i in range(1, seg + 1):
        d = richt(q, m, i / seg) + ab; d = eins(d - m * (d @ m)); q = q + d * lang / seg; o, m2 = K.nah(q); m = eins(m2 * .7 + m * .3); q = o + m2 * heb(i / seg); B.append(q.copy()); M.append(m)
    return np.array(B), np.array(M)

def frisur(K, art, seed):
    rng = np.random.default_rng(seed); C = Karten(); H = KO.haaransatz; oben = lambda q: ss(186, 224, q[1])
    if art in 'SKU':
        def richt(q, m, t):
            o = oben(q); seite = np.array([0, -1, .42 if q[2] < 30 else .05])
            if art == 'S': s = 26; dr = np.array([(-1 if q[0] < s else 1.), .1, .42 + .5 * ss(-20, -80, q[2])]); return dr * o + seite * (1 - o)
            return np.array([.22 * np.sin(q[2] * .05 + seed), -.05, -1. if q[2] < 34 else -.2]) * o + seite * (1 - o) if q[1] > 150 or q[2] < 40 else np.array([-.25 * np.sign(q[0]), -1, 0.])
        zone = (lambda p: np.where(p[:, 1] < 226, H(p) + 1.5, -1)) if art == 'U' else (lambda p: H(p) + 1.5)
        P, N_, Z = K.wurzeln(rng, zone, lambda q, z: 3.6 if z < 9 else (4.9 if art != 'U' else 5.2))
        for p, n, z in zip(P, N_, Z):
            o = oben(p); r = rng.random(); kurz = ss(0, 26, z)
            if art == 'S': l = (15 + 6 * r) * (1 - o) + (50 + 16 * r) * o; h = (1.6 + 2.5 * r) * (1 - o) + (4 + 9 * r + 5 * ss(-20, -80, p[2])) * o
            elif art == 'K': l = (9 + 5 * r) * (1 - o) + (26 + 9 * r) * o; h = (1.2 + 1.6 * r) * (1 - o) + (3 + 6.5 * r) * o
            else: l = 9 + 6 * r; h = 1 + 1.6 * r
            l *= .55 + .45 * kurz; h *= .3 + .7 * kurz; f = lambda t, h=h: .35 + h * np.sin(min(1, t * 1.5) * 1.57) * (1 - .35 * t); seg = 4 if o > .5 and art != 'U' else 2
            B, M = bahn(K, p, n, richt, l, f, seg, rng, .2 if art == 'S' else .3); C.karte(B, M, 6.5 + 4 * rng.random() if z > 9 else 5, int(rng.integers(0, 3)) if z > 12 else int(rng.integers(3, 6)), .72 + .4 * rng.random(), rng)
        return C
    if art == 'N':   # nach hinten gebunden, tiefer Zopf
        kn = np.array([0, 138, 112.]); zone = lambda p: H(p) + 3 - 2.5 * ss(-20, -60, p[:, 2]); P, N_, Z = K.wurzeln(rng, zone, lambda q, z: 3.8 if z < 9 else 6.2)
        for p, n, z in zip(P, N_, Z):
            o = oben(p); richt = lambda q, m, t: kn - q + np.array([np.sign(q[0]) * 34 * (1 - t) * o, 46 * (1 - t) * o, 0]); L = np.linalg.norm(kn - p); r = rng.random(); l = min(L * 1.12, 58 + 46 * r) if z > 9 else min(L, 26 + 24 * r); f = lambda t, r=r: .3 + (1.5 + 5.5 * r) * np.sin(min(1, t * 1.6) * 1.57)
            B, M = bahn(K, p, n, richt, l, f, 5, rng, 3); C.karte(B, M, 9 + 4 * rng.random() if z > 9 else 5.5, int(rng.integers(0, 3)) if z > 9 else int(rng.integers(3, 6)), .72 + .4 * rng.random(), rng, .3)
        for i in range(64):   # Zopf
            a = rng.random() * 6.28; r = 11 * np.sqrt(rng.random()); L = 105 + 50 * rng.random(); s0 = kn + np.array([np.cos(a) * r * .7, np.sin(a) * r * .7, -6]); B = []; M = []
            for t in np.linspace(0, 1, 7): w = 1 + 1.1 * np.sin(t * 2.4) - .5 * t; B.append(kn + np.array([np.cos(a) * r * w * .9 + 5 * np.sin(t * 3 + 1), -L * t ** 1.25 + np.sin(a) * r * .5 * (1 - t), 14 * np.sin(min(1, t * 2.2) * 1.57) - 20 * t * t + np.sin(a) * r * w * .55])); M.append(eins(np.array([np.cos(a), .15, np.sin(a) + .5])))
            C.karte(np.array(B), np.array(M), 11, int(rng.integers(0, 4)), .7 + .4 * rng.random(), rng, .5)
        for i in range(16):   # Haargummi / Knotenansatz
            a = i / 16 * 6.28; m = np.array([np.cos(a), np.sin(a), 0]); B = np.array([kn + m * 12 + [0, 0, -12], kn + m * 11 + [0, 0, 0], kn + m * 12 + [0, -4, 10]]); C.karte(B, np.array([m] * 3), 8, 0, .5, rng, 0)
        return C
    lang = art == 'B'
    P, N_, Z = K.wurzeln(rng, lambda p: KO.bartzone(p) + (1.5 if lang else .5), 3.1 if lang else 3.0)
    for p, n, z in zip(P, N_, Z):
        r = rng.random(); lippe = p[1] > 79 and p[2] < -70 and abs(p[0]) < 34; k = ss(-1, 13, z); l = ((10 + 9 * r) if lang else (4.5 + 2.5 * r)) * (.45 + .55 * k)
        if lang and p[1] < 62 and p[2] < -60: l *= 1.45
        if lippe: l = min(l, max(3.5, (p[1] - 79) * .95 + abs(p[0]) * .25)) if lang else min(l, 5)
        d = eins(np.array([np.sign(p[0]) * (.75 if lippe else .12), -1, -.12]) + rng.normal(size=3) * .22); d = eins(d - n * (d @ n) * .85); ab = .42 if lang else .5; B, M = [p - n * .5], [n]
        for i in range(1, 4 if lang else 3): t = i / (3 if lang else 2); B.append(p + d * l * t + n * l * ab * np.sin(t * 1.9) * (.75 if lippe else 1)); M.append(n)
        C.karte(np.array(B), np.array(M), 5.2 + 2 * r, int(rng.integers(6, 8)), .6 + .5 * rng.random(), rng, .5)
    return C

if __name__ == '__main__':
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if 'bild' in arg or not arg: straehnenbild()
    teile = {}
    for v, arten in {0: 'SUb', 1: 'KUBb', 2: 'KU', 3: 'KSUBb', 5: 'N', 6: 'N'}.items():
        K = Kopf(v)
        for a in arten: q = frisur(K, a, 7 + v); p, n, t, u, w = q.fertig(); teile[f'{a}{v}'] = {'hi': (p, n, t, u, w / 1.15), 'lo': (p[:4], n[:4], t[:2], u[:4], w[:4])}
    schreibe('figur', 'frisur', teile)
