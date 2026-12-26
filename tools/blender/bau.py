"""Baukasten für hochaufgelöste Modelle (Millimeter, x rechts, y oben, -z vorn): Gurte, Nähte, gepolsterte Flächen, genähte Taschen mit gerechnetem Stoff, Schnallen,
Schnüre, Reißverschlüsse. Aus den fertigen Teilen macht backen.py ein spielfertiges Netz mit gebackenem Relief.

Ein Teil ist ein Netz(P Punkte, T Dreiecke, C Farbe je Punkt: r g b + Anteil der Uniformfarbe, R Rauheit je Punkt). Farben linear 0…1."""
import math, os, json, struct, numpy as np, openvdb as vdb
from mathutils.bvhtree import BVHTree
from form import rausch, fbm, ss, ZIEL

lin = lambda h: tuple((((h >> s) & 255) / 255 / 12.92) if ((h >> s) & 255) < 11 else ((((h >> s) & 255) / 255 + 0.055) / 1.055) ** 2.4 for s in (16, 8, 0))
einheit = lambda v: v / np.maximum(1e-12, np.linalg.norm(v, axis=-1, keepdims=True))
A3 = lambda p: np.asarray(p, np.float64)

class Netz:
    def __init__(s, P, T, farbe=(1, 1, 1), tint=0.0, rau=0.85, C=None, R=None):
        s.P = np.asarray(P, np.float64).reshape(-1, 3); s.T = np.asarray(T, np.int64).reshape(-1, 3); n = len(s.P); f = lin(farbe) if isinstance(farbe, int) else farbe
        s.C = np.tile(np.array([*f, tint], np.float32), (n, 1)) if C is None else np.asarray(C, np.float32); s.R = np.full(n, rau, np.float32) if R is None else np.asarray(R, np.float32)
    def wende(s, f): s.P = np.asarray(f(s.P)); return s
    def lege(s, M, t=(0, 0, 0)): s.P = s.P @ np.asarray(M, float).T + np.asarray(t, float); return s
    def schieb(s, x=0, y=0, z=0): s.P = s.P + [x, y, z]; return s
    def spiegel(s, a=0): s.P = s.P.copy(); s.P[:, a] *= -1; s.T = s.T[:, ::-1]; return s
    def kopie(s): return Netz(s.P.copy(), s.T.copy(), C=s.C.copy(), R=s.R.copy())
    def normalen(s): return normalen(s.P, s.T)
    def baum(s): return BVHTree.FromPolygons(s.P.tolist(), s.T.tolist())
def lies(datei, teil, st='hi', ziel='figur', **o):
    """fertige Form aus dem Spiel (src/actors/forms/<datei>.bin) als Netz, Millimeter"""
    b = open(os.path.join(ZIEL[ziel], datei + '.bin'), 'rb').read(); l = struct.unpack('<I', b[:4])[0]; k = json.loads(b[4:4 + l])[teil]; k = k.get(st) or k['hi']; o2 = 4 + l + k['o']; n = k['n']; P = np.frombuffer(b, '<u2', n * 3, o2).reshape(-1, 3) * k['s'] + k['lo']; o2 += n * 10; return Netz(P, np.frombuffer(b, '<u4' if n > 65535 else '<u2', k['t'] * 3, o2).reshape(-1, 3), **o)
def dazu(*teile):
    L = [t for q in teile for t in (q if isinstance(q, (list, tuple)) else [q]) if t is not None and len(t.P)]; o = np.cumsum([0] + [len(t.P) for t in L[:-1]])
    return Netz(np.concatenate([t.P for t in L]), np.concatenate([t.T + k for t, k in zip(L, o)]), C=np.concatenate([t.C for t in L]), R=np.concatenate([t.R for t in L]))
def normalen(P, T):
    a = P[T]; n = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); o = np.zeros_like(P); [np.add.at(o, T[:, i], n) for i in range(3)]; return einheit(o)
def drei(Q): Q = np.asarray(Q); return Q if Q.shape[1] == 3 else np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])
def rx(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])

# ---------------------------------------------------------------- Linien
def teile(P, schritt, N=None):
    """Linie gleichmäßig unterteilen (Catmull-Rom vorher mit kurve())"""
    P = A3(P); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); n = max(2, int(round(l[-1] / schritt)) + 1); t = np.linspace(0, l[-1], n); Q = np.stack([np.interp(t, l, P[:, i]) for i in range(P.shape[1])], 1)
    return Q if N is None else (Q, einheit(np.stack([np.interp(t, l, A3(N)[:, i]) for i in range(3)], 1)))
def kurve(P, schritt=2.0, zu=False):
    """weiche Kurve durch die Punkte"""
    P = A3(P); n = len(P); Q = np.concatenate([P[-1:], P, P[:2]]) if zu else np.concatenate([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]]); m = n if zu else n - 1; out = []
    for i in range(m):
        a, b, c, d = Q[i], Q[i + 1], Q[i + 2], Q[i + 3]; k = max(2, int(np.linalg.norm(c - b) / schritt) + 1); t = np.linspace(0, 1, k, endpoint=False)[:, None]; out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[:1] if zu else P[-1:]); return teile(np.concatenate(out), schritt)
def tangente(P): d = np.gradient(P, axis=0); return einheit(d)
def rahmen(P, N):
    """Tangente, Querrichtung und dazu senkrechte Normale je Punkt"""
    T = tangente(P); N = einheit(N - T * (N * T).sum(1, keepdims=True)); return T, np.cross(T, N), N

def band(P, N, b, d, farbe=(1, 1, 1), tint=1.0, rau=0.9, kanten=True, enden=True, rippen=0.0):
    """Gurtband entlang P (Unterseite liegt auf P), N nach außen, b breit, d dick; Webkanten etwas dicker"""
    P, N = A3(P), A3(N); T, S, N = rahmen(P, N); b = np.broadcast_to(np.asarray(b, float), len(P)); h = 0.5; k = 0.12 if kanten else 0.0
    q = [(-0.5, 0), (-0.5 - 0.012, 0.35), (-0.5, 0.8), (-0.47, 1.0 + k), (-0.42, 1.0 + k), (-0.38, 1.0), (-0.2, 1.0), (0, 1.0), (0.2, 1.0), (0.38, 1.0), (0.42, 1.0 + k), (0.47, 1.0 + k), (0.5, 0.8), (0.5 + 0.012, 0.35), (0.5, 0)]
    m = len(q); n = len(P); V = np.stack([P + S * (b * x)[:, None] + N * (d * y) for x, y in q], 1)
    if rippen: V[:, 5:10] += (N * (rippen * np.cos(np.arange(n) * math.pi))[:, None])[:, None]
    I = np.arange(n * m).reshape(n, m); a, c = I[:-1, :], I[1:, :]; a2, c2 = np.roll(a, -1, 1), np.roll(c, -1, 1); Q = np.stack([a, a2, c2, c], -1).reshape(-1, 4); F = [drei(Q)]
    if enden: F += [np.array([[I[0, 0], I[0, j + 1], I[0, j]] for j in range(1, m - 1)]), np.array([[I[-1, 0], I[-1, j], I[-1, j + 1]] for j in range(1, m - 1)])]
    return richtig(Netz(V.reshape(-1, 3), np.concatenate(F), farbe, tint, rau))
def richtig(n):
    """Umlaufsinn so, dass das Volumen positiv ist (Normalen nach außen)"""
    a = n.P[n.T]; v = np.einsum('ij,ij->i', a[:, 0], np.cross(a[:, 1], a[:, 2])).sum()
    if v < 0: n.T = n.T[:, ::-1]
    return n
def roehre(P, r, k=8, farbe=(1, 1, 1), tint=0.0, rau=0.6, zu=False, spitz=False):
    """Rohr oder Schnur entlang P, r fest oder je Punkt"""
    P = A3(P); n = len(P); T = tangente(P)
    if zu: T = einheit(np.roll(P, -1, 0) - np.roll(P, 1, 0))
    u = np.cross(T[0], [0, 1, 0] if abs(T[0][1]) < 0.9 else [1, 0, 0]); u /= np.linalg.norm(u); U = [u]
    for i in range(1, n): u = u - T[i] * (u @ T[i]); u /= np.linalg.norm(u); U.append(u)
    U = np.array(U); W = np.cross(T, U); r = np.broadcast_to(np.asarray(r, float), n); a = np.arange(k) / k * 2 * math.pi; V = P[:, None] + (U[:, None] * np.cos(a)[None, :, None] + W[:, None] * np.sin(a)[None, :, None]) * r[:, None, None]
    I = np.arange(n * k).reshape(n, k); a, c = (I, np.roll(I, -1, 0)) if zu else (I[:-1], I[1:]); Q = np.stack([a, np.roll(a, -1, 1), np.roll(c, -1, 1), c], -1).reshape(-1, 4); V = V.reshape(-1, 3); F = [drei(Q)]
    if not zu:
        e = 0.0 if not spitz else 1.0; V = np.concatenate([V, P[:1] - T[:1] * r[0] * e, P[-1:] + T[-1:] * r[-1] * e]); m = n * k; F += [np.stack([np.full(k, m), np.roll(I[0], -1), I[0]], 1), np.stack([np.full(k, m + 1), I[-1], np.roll(I[-1], -1)], 1)]
    return richtig(Netz(V, np.concatenate(F), farbe, tint, rau))
def stiche(P, N, laenge=3.4, luecke=1.1, r=0.42, farbe=(1, 1, 1), tint=1.0, rau=0.7, versatz=0.0):
    """Naht: einzelne Stiche entlang P, halb in den Stoff gezogen"""
    P, N = A3(P), A3(N); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); per = laenge + luecke; n = int((l[-1] - versatz) / per)
    if n < 1: return None
    t0 = versatz + np.arange(n) * per; pos = lambda t, A: np.stack([np.interp(t, l, A[:, i]) for i in range(3)], 1); a, b = pos(t0, P), pos(t0 + laenge, P); m = einheit(pos(t0 + laenge / 2, N)); T = einheit(b - a); S = np.cross(T, m); k = 6; w = np.arange(k) / k * 2 * math.pi
    ring = lambda c, q, h: c[:, None] + (S[:, None] * np.cos(w)[None, :, None] + m[:, None] * np.sin(w)[None, :, None]) * (r * q) + m[:, None] * (r * h)
    V = np.concatenate([a[:, None] - m[:, None] * r * 0.4, ring(a + T * laenge * 0.14, 0.85, 0.15), ring((a + b) / 2, 1.0, 0.5), ring(b - T * laenge * 0.14, 0.85, 0.15), b[:, None] - m[:, None] * r * 0.4], 1); z = V.shape[1]
    F = [[0, 1 + (j + 1) % k, 1 + j] for j in range(k)] + [[z - 1, 1 + 2 * k + j, 1 + 2 * k + (j + 1) % k] for j in range(k)]
    for q in range(2): F += [[1 + q * k + j, 1 + q * k + (j + 1) % k, 1 + (q + 1) * k + (j + 1) % k] for j in range(k)] + [[1 + q * k + j, 1 + (q + 1) * k + (j + 1) % k, 1 + (q + 1) * k + j] for j in range(k)]
    F = np.array(F)[None] + (np.arange(n) * z)[:, None, None]; N2 = Netz(V.reshape(-1, 3), F.reshape(-1, 3), farbe, tint, rau); return N2
def riegel(p, S, T, N, b=22.0, w=2.4, h=0.7, farbe=(1, 1, 1), tint=1.0):
    """Riegelnaht (Zickzack quer über ein Gurtband): p Mitte, S Querrichtung, T Längsrichtung, N außen"""
    p, S, T, N = (A3(v) for v in (p, S, T, N)); n = max(4, int(b / 0.9)); t = np.linspace(-0.5, 0.5, n); q = p + S * (t * b)[:, None] + T * ((np.arange(n) % 2 - 0.5) * w)[:, None] + N * h; return roehre(q, 0.42, 5, farbe, tint, 0.75)

# ---------------------------------------------------------------- Körper aus Abstandsfeldern
def feld(f, lo, hi, s, farbe=(1, 1, 1), tint=0.0, rau=0.6, glatt=True):
    """Fläche f = 0 im Kasten lo…hi mit Rasterweite s; f nimmt (X, Y, Z) als Felder und gibt den Abstand (mm)"""
    lo, hi = A3(lo) - 2 * s, A3(hi) + 2 * s; n = np.ceil((hi - lo) / s).astype(int) + 1; X, Y, Z = np.meshgrid(*[lo[i] + np.arange(n[i]) * s for i in range(3)], indexing='ij'); F = np.asarray(f(X, Y, Z), np.float32); m = 3 * s; g = vdb.FloatGrid(m); g.copyFromArray(np.clip(F, -m, m)); p, t, q = g.convertToPolygons(isovalue=0.0, adaptivity=0.0)
    T = np.concatenate([drei(q)] + ([t] if len(t) else [])); return richtig(Netz(p * s + lo, T, farbe, tint, rau))
def kiste(cx, cy, cz, a, b, c, r=1.0):
    """Quader mit halben Kanten a b c und runden Kanten r (als Abstandsfeld)"""
    def f(X, Y, Z): x, y, z = np.abs(X - cx) - a + r, np.abs(Y - cy) - b + r, np.abs(Z - cz) - c + r; return np.sqrt(np.maximum(x, 0) ** 2 + np.maximum(y, 0) ** 2 + np.maximum(z, 0) ** 2) + np.minimum(np.maximum(np.maximum(x, y), z), 0) - r
    return f
def walze(cx, cy, cz, r, h, achse='y', e=0.6):
    def f(X, Y, Z): D = [X - cx, Y - cy, Z - cz]; i = 'xyz'.index(achse); a = D.pop(i); x, y = np.sqrt(D[0] ** 2 + D[1] ** 2) - r + e, np.abs(a) - h + e; return np.sqrt(np.maximum(x, 0) ** 2 + np.maximum(y, 0) ** 2) + np.minimum(np.maximum(x, y), 0) - e
    return f
U = lambda *f: lambda X, Y, Z: np.minimum.reduce([g(X, Y, Z) for g in f])
I = lambda *f: lambda X, Y, Z: np.maximum.reduce([g(X, Y, Z) for g in f])
D = lambda f, *g: lambda X, Y, Z: np.maximum.reduce([f(X, Y, Z)] + [-h(X, Y, Z) for h in g])
def SU(k, *f):
    def g(X, Y, Z):
        a = f[0](X, Y, Z)
        for q in f[1:]: b = q(X, Y, Z); h = np.maximum(k - np.abs(a - b), 0) / k; a = np.minimum(a, b) - h * h * k * 0.25
        return a
    return g
quader = lambda c, h, r=1.0, s=None, **o: feld(kiste(*c, *h, r), A3(c) - h, A3(c) + h, s or max(0.35, min(h) / 5), **o)

def umriss(P, rund=0, schritt=2.0):
    """geschlossener Umriss (n,2) mit verrundeten Ecken, gegen den Uhrzeigersinn"""
    P = np.asarray(P, float); n = len(P); r = np.broadcast_to(np.asarray(rund, float), n); out = []
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        if r[i] <= 0: out.append(b[None]); continue
        u, v = einheit(a - b), einheit(c - b); w = math.acos(np.clip(u @ v, -1, 1)); t = min(r[i] / math.tan(w / 2), np.linalg.norm(a - b) * 0.49, np.linalg.norm(c - b) * 0.49); p, q = b + u * t, b + v * t; k = np.linspace(0, 1, 9)[:, None]; out.append((1 - k) ** 2 * p + 2 * k * (1 - k) * (b * 0.55 + (p + q) * 0.225) + k * k * q)
    Q = np.concatenate(out); Q = teile(np.concatenate([Q, Q[:1]]), schritt)[:-1]; f = (Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1]).sum(); return Q if f > 0 else Q[::-1]
def abstand2(X, Y, Q):
    """Abstand zum Umriss Q (negativ innen) für Felder X, Y"""
    s = X.shape; p = np.stack([X.ravel(), Y.ravel()], 1); A, B = Q, np.roll(Q, -1, 0); d = np.full(len(p), 1e9); innen = np.zeros(len(p), bool)
    for a, b in zip(A, B):
        e = b - a; w = p - a; t = np.clip((w @ e) / max(1e-9, e @ e), 0, 1); d = np.minimum(d, ((w - t[:, None] * e) ** 2).sum(1)); c = (a[1] <= p[:, 1]) != (b[1] <= p[:, 1])
        if e[1] != 0: innen ^= c & (p[:, 0] < a[0] + (p[:, 1] - a[1]) * e[0] / e[1])
    d = np.sqrt(d); return np.where(innen, -d, d).reshape(s)
def kissen(Q, dicke, F, s=2.0, rand=9.0, kante=2.2, falten=None, unten=0.0, **o):
    """gepolsterte Fläche mit Umriss Q in (u, v), nach außen gewölbt bis dicke, am Rand kante; F(u, v, w) legt sie in den Raum. falten(u, v) = Zusatzhöhe"""
    lo, hi = Q.min(0) - 3, Q.max(0) + 3; nx, ny = (np.ceil((hi - lo) / s).astype(int) + 1); X, Y = np.meshgrid(lo[0] + np.arange(nx) * s, lo[1] + np.arange(ny) * s, indexing='ij'); d = abstand2(X, Y, Q); t = np.clip(-d / rand, 0, 1); H = kante + (dicke - kante) * np.sqrt(1 - (1 - t) ** 2)
    if falten is not None: H = H + falten(X, Y) * np.clip(-d / 6, 0, 1)
    sz = min(s, max(0.5, kante / 2.5)); nz = int((H.max() + 4) / sz) + 5; Z = -2 * sz + np.arange(nz) * sz + unten; F3 = np.maximum(d[..., None], np.maximum(Z[None, None] - H[..., None], unten - Z[None, None])); g = vdb.FloatGrid(8.0); g.copyFromArray(np.clip(F3, -8, 8).astype(np.float32) / 1.0); p, t3, q = g.convertToPolygons(isovalue=0.0, adaptivity=0.0)
    T = np.concatenate([drei(q)] + ([t3] if len(t3) else [])); u, v, w = lo[0] + p[:, 0] * s, lo[1] + p[:, 1] * s, Z[0] + p[:, 2] * sz; return richtig(Netz(F(u, v, w), T, **o))

# ---------------------------------------------------------------- Stoff
class Stoff:
    """Stoff aus einem Netz von Vierecken: Fäden wollen ihre Zuschnittlänge behalten, Biegung wehrt sich gegen Knicke, innen liegt ein Körper"""
    def __init__(s, P, Q, mehr=1.03, quer=None, biege=0.35, seed=1):
        s.P = np.asarray(P, np.float64); s.Q = np.asarray(Q); n = len(s.P); q = s.Q; e = np.unique(np.sort(np.concatenate([q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 3]], q[:, [3, 0]]]), 1), axis=0); g = np.unique(np.sort(np.concatenate([q[:, [0, 2]], q[:, [1, 3]]]), 1), axis=0); e, g = e[e[:, 0] != e[:, 1]], g[g[:, 0] != g[:, 1]]
        N = [[] for _ in range(n)]; [(N[a].append(b), N[b].append(a)) for a, b in e.tolist()]; B = []
        for m, L in enumerate(N):
            if len(L) < 3: continue
            v = einheit(s.P[L] - s.P[m]); c = v @ v.T
            for a in range(len(L)):
                b = int(c[a].argmin())
                if c[a, b] < -0.8 and (a < b or int(c[b].argmin()) != a): B.append((L[a], L[b]))
        s.kanten = e; w = 1 + (mehr - 1) * (1 + 0.8 * rausch(s.P, 1 / 45, seed)).clip(0.1, 2.2); L = lambda k: np.linalg.norm(s.P[k[:, 1]] - s.P[k[:, 0]], axis=1); s.C = [(k, L(k) * w[k].mean(1), a, b) for k, a, b in ((e, 1.0, 0.9), (g, 0.4, 0.4), (np.array(B).reshape(-1, 2).astype(int), 0.0, biege))]
        s.z = np.maximum(1e-3, sum(np.bincount(k.ravel(), np.full(k.size, max(a, b)), n) for k, _, a, b in s.C))[:, None]; s.n = n
    def rechne(s, runden=160, koerper=None, luft=1.0, druck=0.0, fest=None, ziel=None, schwer=0.0, stoss=0.5, seed=2, nach=None, ueber=1.5):
        """koerper(P) -> (Abstand, Richtung nach außen): der Stoff bleibt mindestens luft davor; druck mm je Runde nach außen; fest = Punkte, die an ziel (oder am Anfang) bleiben"""
        x = s.P + np.random.default_rng(seed).normal(size=s.P.shape) * stoss; ort = s.P.copy() if ziel is None else np.asarray(ziel, float); T = drei(s.Q)
        for r in range(runden):
            d = np.zeros_like(x)
            for k, l, a, b in s.C:
                if not len(k): continue
                v = x[k[:, 1]] - x[k[:, 0]]; m = np.sqrt((v * v).sum(1)); c = m - l; w = (0.5 * np.where(c > 0, a, b) * c / np.maximum(m, 1e-6))[:, None] * v
                for i in range(3): d[:, i] += np.bincount(k[:, 0], w[:, i], s.n) - np.bincount(k[:, 1], w[:, i], s.n)
            x = x + d / s.z * ueber
            if druck: x = x + normalen(x, T) * druck
            if schwer: x[:, 1] -= schwer
            if koerper is not None: f, g = koerper(x); x = x + g * np.maximum(luft - f, 0)[:, None]
            if nach is not None: x = nach(x, r)
            if fest is not None: x[fest] = ort[fest]
        s.X = x; return x
def sdfkiste(c, h, r):
    """Quader als Körper für Stoff.rechne: Abstand und Richtung"""
    c, h = A3(c), A3(h)
    def f(P):
        q = np.abs(P - c) - (h - r); a = np.maximum(q, 0); l = np.linalg.norm(a, axis=1); i = q.argmax(1); innen = q.max(1) < 0; g = np.where(innen[:, None], np.eye(3)[i], a / np.maximum(l, 1e-9)[:, None]) * np.where(P - c < 0, -1, 1); return np.where(innen, q.max(1), l) - r, g
    return f
def vereint(*K):
    def f(P): D = [k(P) for k in K]; d = np.stack([q[0] for q in D]); i = d.argmin(0); G = np.stack([q[1] for q in D]); return d[i, np.arange(len(P))], G[i, np.arange(len(P))]
    return f
def kastennetz(w, h, t, s, offen=()):
    """Kasten aus Vierecken, Mitte im Ursprung (Rückseite z = 0, vorn z = -t); offen: Namen fehlender Seiten. -> Punkte, Vierecke, Seite je Viereck"""
    nx, ny, nz = (max(2, int(round(q / s))) for q in (w, h, t)); X, Y, Z = np.linspace(-w / 2, w / 2, nx + 1), np.linspace(-h / 2, h / 2, ny + 1), np.linspace(0, -t, nz + 1); nr = {}; P = []; Q = []; A = []
    def p(i, j, k):
        q = (i, j, k)
        if q not in nr: nr[q] = len(P); P.append((X[i], Y[j], Z[k]))
        return nr[q]
    def seite(n, a, b, f):
        if n in offen: return
        for i in range(a):
            for j in range(b): Q.append([p(*f(i, j)), p(*f(i + 1, j)), p(*f(i + 1, j + 1)), p(*f(i, j + 1))]); A.append(n)
    seite('vorn', nx, ny, lambda i, j: (nx - i, j, nz)); seite('hinten', nx, ny, lambda i, j: (i, j, 0)); seite('links', nz, ny, lambda i, j: (0, j, i)); seite('rechts', nz, ny, lambda i, j: (nx, j, nz - i)); seite('oben', nx, nz, lambda i, j: (i, ny, j)); seite('unten', nx, nz, lambda i, j: (i, 0, nz - j))
    P = np.array(P, float); Q = np.array(Q); a = P[drei(Q)]; v = np.einsum('ij,ij->i', a[:, 0], np.cross(a[:, 1], a[:, 2])).sum(); return P, (Q if v > 0 else Q[:, ::-1]), np.array(A), nr, (nx, ny, nz)
def feiner(P, Q, n=1):
    """Catmull-Clark über Blender"""
    import bpy
    m = bpy.data.meshes.new('f'); m.from_pydata(P.tolist(), [], Q.tolist()); o = bpy.data.objects.new('f', m); bpy.context.scene.collection.objects.link(o); k = o.modifiers.new('s', 'SUBSURF'); k.levels = k.render_levels = n; k.boundary_smooth = 'PRESERVE_CORNERS'; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); a = np.empty(len(q.vertices) * 3, np.float32); q.vertices.foreach_get('co', a); b = np.empty(len(q.polygons) * 4, np.int32); q.polygons.foreach_get('vertices', b); e.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.meshes.remove(m); return a.reshape(-1, 3).astype(float), b.reshape(-1, 4)
def dicker(P, Q, d):
    """offene Fläche zu Stoff mit Dicke d machen (nach innen)"""
    T = drei(Q); N = normalen(P, T); n = len(P); k = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); u, z = np.unique(k, axis=0, return_counts=True); r = {tuple(e) for e in u[z == 1]}; F = [T, T[:, ::-1] + n]; R = []
    for t in T.tolist():
        for i in range(3):
            a, b = t[i], t[(i + 1) % 3]
            if (min(a, b), max(a, b)) in r: R += [[b, a, a + n], [b, a + n, b + n]]
    if R: F.append(np.array(R))
    return np.concatenate([P, P - N * d]), np.concatenate(F)
def auflegen(baum, P, R, weit=60.0, h=0.0):
    """Punkte P entgegen der Richtung R auf eine Fläche legen: (Punkte, Normalen der Fläche); wo nichts liegt, bleiben sie"""
    P, R = A3(P), np.broadcast_to(A3(R), np.shape(P)); O, N = P.copy(), np.array(R, float)
    for i in range(len(P)):
        q, n, _, _ = baum.ray_cast(P[i] + R[i] * weit, -R[i], weit * 2)
        if q is not None: n = np.array(n); n = n if n @ R[i] > 0 else -n; O[i], N[i] = np.array(q) + n * h, n
    return O, N
def glaette(A, n=2, zu=False):
    for _ in range(n): B = A.copy(); B[1:-1] = (A[:-2] + 2 * A[1:-1] + A[2:]) / 4; A = B
    return A

# ---------------------------------------------------------------- Kleinteile (liegen in der Ebene z = 0, zeigen nach -z, Mitte im Ursprung)
def setze(n, p, S, Y, N):
    """Kleinteil an Ort p setzen: S = seine x-Richtung, Y = seine y-Richtung, N = nach außen"""
    S, Y, N = einheit(A3(S)), einheit(A3(Y)), einheit(A3(N)); q = n.kopie(); q.P = A3(p) + q.P[:, :1] * S + q.P[:, 1:2] * Y - q.P[:, 2:] * N; return richtig(q)
SCHWARZ = 0x1b1c1b
def steckschnalle(b=25, farbe=SCHWARZ, s=0.6):
    """Steckschnalle: Gehäuse mit Fenstern, Federzungen, Stege für das Gurtband"""
    w = b / 2 + 5; g = SU(2.0, kiste(0, 7, -4.2, w, 14, 4.0, 2.4), kiste(0, 24, -3.0, w, 4, 2.6, 2)); g = D(g, kiste(0, 22.5, -3, b / 2 + 0.5, 2.2, 9, 0.8), kiste(w + 0.5, 9, -4, 4.5, 7.5, 9, 2.5), kiste(-w - 0.5, 9, -4, 4.5, 7.5, 9, 2.5), kiste(0, 8, -8.6, 5, 9, 1.0, 0.8))
    st = SU(1.5, kiste(0, -14, -3.6, w, 3.2, 2.8, 1.8), kiste(0, -9, -3.6, w - 2, 4, 2.6, 1.6), kiste(w - 4.4, 5, -3.8, 2.6, 13, 2.4, 1.4), kiste(-w + 4.4, 5, -3.8, 2.6, 13, 2.4, 1.4), kiste(w - 2.6, 9, -3.8, 2.6, 5.5, 2.8, 1.8), kiste(-w + 2.6, 9, -3.8, 2.6, 5.5, 2.8, 1.8)); st = D(st, kiste(0, -13.6, -3, b / 2 + 0.5, 1.6, 9, 0.6))
    return feld(U(g, st), (-w - 2, -20, -10), (w + 2, 30, 1), s, farbe=farbe, rau=0.42)
def leiterschnalle(b=25, farbe=SCHWARZ, s=0.6):
    w = b / 2 + 3.6; f = D(kiste(0, 0, -2.6, w, 11, 2.4, 1.6), kiste(0, 5.4, -2, b / 2 + 0.4, 2.3, 9, 0.8), kiste(0, -5.2, -2, b / 2 + 0.4, 2.5, 9, 0.8)); return feld(f, (-w - 1, -12, -6), (w + 1, 12, 1), s, farbe=farbe, rau=0.42)
def dring(b=25, r=2.0, farbe=SCHWARZ):
    a = np.linspace(-0.15, math.pi + 0.15, 22); P = np.concatenate([np.stack([np.cos(a) * b * 0.55, np.sin(a) * b * 0.55, 0 * a], 1), [[-b * 0.55, -1, 0], [b * 0.55, -1, 0]]]); n = roehre(kurve(P[:-2], 1.0), r, 9, farbe, 0, 0.4); g = roehre(teile([[-b * 0.58, -2, 0], [b * 0.58, -2, 0]], 2), r, 9, farbe, 0, 0.4); return dazu(n, g).schieb(0, 0, -r)
def karabiner(l=62, b=30, r=3.2, farbe=0x2a2b2b):
    P = umriss([(-b / 2, -l / 2), (b / 2, -l / 2 + 6), (b / 2, l / 2 - 4), (-b / 2 + 4, l / 2)], [11, 11, 12, 11], 1.4); P = np.concatenate([P, P[:1]]); return roehre(np.stack([P[:, 0], P[:, 1], np.full(len(P), -r)], 1), r, 10, farbe, 0, 0.38)
def kordel(P, r=1.6, farbe=0x23241f, tint=0.0):
    """geflochtene Schnur"""
    P = teile(P, 1.1); n = len(P); return roehre(P, r * (1 + 0.10 * np.sin(np.arange(n) * 2.1)), 8, farbe, tint, 0.85)
def reissverschluss(P, N, farbe=0x1d1e1c, zahn=2.2, breite=20.0):
    """Zähne und Stoffstreifen entlang P, dazu ein Schieber mit Zugband in der Mitte"""
    P, N = teile(P, zahn, N); T, S, N = rahmen(P, N); st = band(P - N * 0.4, N, breite, 0.6, farbe, 0.0, 0.92, kanten=False); k = np.arange(len(P)); seite = np.where(k % 2 == 0, 1.0, -1.0)[:, None]; m = P + N * 0.9 + S * seite * 0.8
    E = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) * [2.0, 0.62, 0.75]; F = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
    V = m[:, None] + S[:, None] * E[None, :, :1] + T[:, None] * E[None, :, 1:2] + N[:, None] * E[None, :, 2:]; Z = Netz(V.reshape(-1, 3), (F[None] + (k * 8)[:, None, None]).reshape(-1, 3), 0x2a2b28, 0, 0.45); return [st, Z]
def schieber(farbe=0x26272a, band_=True, tint=0.0):
    f = SU(1.0, kiste(0, 0, -2.6, 4.6, 6.5, 2.0, 1.4), kiste(0, 1, -5.0, 1.3, 4, 1.4, 0.6)); n = [feld(f, (-7, -9, -8), (7, 9, 1), 0.45, farbe=farbe, rau=0.35)]
    if band_: n += [kordel(kurve([[0, -3, -5.4], [-3, -9, -4.6], [-3.4, -24, -3.4], [0, -31, -3.2], [3.4, -24, -3.2], [3, -9, -4.4], [0, -3, -5.4]], 1.0), 1.3), feld(kiste(0, -31, -3.2, 4.4, 5.5, 2.4, 1.8), (-6, -38, -7), (6, -24, 1), 0.5, farbe=SCHWARZ, rau=0.6)]
    return dazu(n)
def klettfeld(Q, F, h=1.6, farbe=(1, 1, 1), tint=1.0, dunkel=0.8, w0=0.0, s=1.6, naehte=True, faden=None):
    """Klettfläche (Flausch): Umriss Q in (u, v) auf der Fläche F, rundum abgesteppt"""
    rauh = lambda X, Y: 0.30 * rausch(np.stack([X.ravel(), Y.ravel(), 0 * X.ravel()], 1), 0.75, 5).reshape(X.shape) + 0.35 * rausch(np.stack([X.ravel(), Y.ravel(), 0 * X.ravel()], 1), 0.25, 8).reshape(X.shape)
    f = lin(farbe) if isinstance(farbe, int) else farbe; f = tuple(c * dunkel for c in f); n = [kissen(Q, h, lambda u, v, w: F(u, v, w + w0), s, rand=1.6, kante=0.8, falten=rauh, farbe=f, tint=tint, rau=0.98)]
    if naehte: n.append(steppe(schrumpf(Q, 2.6), F, w0 + h, farbe=faden or f, tint=tint))
    return dazu(n)
def schrumpf(Q, d):
    """Umriss um d nach innen versetzen"""
    T = einheit(np.roll(Q, -1, 0) - np.roll(Q, 1, 0)); return Q + np.stack([-T[:, 1], T[:, 0]], 1) * d
def steppe(Q, F, w=0.0, zu=True, **o):
    """Naht entlang einer Linie in (u, v) auf der Fläche F"""
    Q = np.concatenate([Q, Q[:1]]) if zu else np.asarray(Q, float); Q = teile(Q, 2.0); P = F(Q[:, 0], Q[:, 1], np.full(len(Q), w)); N = einheit(F(Q[:, 0], Q[:, 1], np.full(len(Q), w + 1.0)) - P); return stiche(P, N, **o)
def einfass(Q, F, dicke, b=9.0, d=1.1, zu=True, **o):
    """Einfassband: umschließt den Rand (Umriss Q, Stoffdicke dicke) wie ein U, dazu die Naht"""
    Q2 = teile(np.concatenate([Q, Q[:1]]) if zu else Q, 2.5); T = tangente(Q2); T[0] = T[-1] = einheit(T[0] + T[-1]) if zu else T[0]; A = np.stack([T[:, 1], -T[:, 0]], 1); prof = [(-b, dicke + 0.2), (-b, dicke + d), (-b * 0.5, dicke + d * 1.05), (-1.0, dicke + d), (0.6, dicke * 0.75), (d, dicke * 0.4), (0.8, 0.0), (-1.0, -d * 0.6), (-b, -d * 0.6), (-b, 0.0)]
    V = np.stack([F(Q2[:, 0] + A[:, 0] * a, Q2[:, 1] + A[:, 1] * a, np.full(len(Q2), w)) for a, w in prof], 1); n, m = V.shape[:2]; I2 = np.arange(n * m).reshape(n, m); a, c = I2[:-1], I2[1:]; Q3 = np.stack([a, np.roll(a, -1, 1), np.roll(c, -1, 1), c], -1).reshape(-1, 4); f = {k: v for k, v in o.items() if k in ('farbe', 'tint')}
    return dazu(richtig(Netz(V.reshape(-1, 3), drei(Q3), **f, rau=0.9)), steppe(schrumpf(Q, b * 0.72), F, dicke + d, zu, **f) if zu else None)
def pals(F, u0, u1, v0, reihen, feld_=38.0, b=25.0, ab=38.0, h=1.1, w0=0.0, hoch=1.5, rand=None, saum=True, seed=0, **o):
    """Reihen aus Gurtband (MOLLE): alle feld_ mm mit einer Riegelnaht befestigt, dazwischen steht das Band leicht auf. v0 = Mitte der untersten Reihe; rand(v) -> (u0, u1) der Reihe"""
    R = np.random.default_rng(seed); n = []; f = {k: v for k, v in o.items() if k in ('farbe', 'tint')}
    for r in range(reihen):
        v = v0 + r * ab; a, e = rand(v) if rand else (u0, u1); z = max(1, int(round((e - a) / feld_))); g = (e - a) / z; u = np.linspace(a, e, z * 14 + 1); t = (u - a) / g; k = np.abs(np.sin(t * math.pi)); hub = (R.uniform(0.5, 1.4, z)[np.minimum(z - 1, t.astype(int))]) * hoch; w = w0 + 0.1 + hub * k ** 0.7; dv = 0.5 * np.sin(t * 2.1 + r) + R.normal() * 0.3
        P = F(u, v + dv, w); N = einheit(F(u, v + dv, w + 1) - P); n.append(band(P, N, b, h, rau=0.88, **f)); T, S, N2 = rahmen(P, N)
        for i in range(0, z + 1): j = min(len(u) - 1, i * 14); j2 = min(max(j, 1), len(u) - 2); n.append(riegel(P[j2], S[j2], T[j2], N2[j2], b * 0.86, 2.4, h + 0.15, **f))
    return dazu(n)
def fbm2(X, Y, f, n=3, seed=0): return fbm(np.stack([np.ravel(X), np.ravel(Y), 0 * np.ravel(X)], 1).astype(float), f, n, seed).reshape(np.shape(X))
