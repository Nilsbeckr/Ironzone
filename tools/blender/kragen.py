"""Hemdkragen und Sakkokragen mit Revers als umgelegter Stoff, der auf Hemd und Sakko aufliegt:  python3.13 tools/blender/kragen.py <Zielordner>  -> kragenH.npz, kragenS.npz (danach stoffpack.py)"""
import sys, os, json, base64, subprocess, numpy as np
HIER = os.path.dirname(os.path.abspath(__file__)); JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'; ziel = sys.argv[1]; PI = np.pi
def feld(teil, h=5):
    z = subprocess.run([JSC, '-m', os.path.join(HIER, 'gitter.mjs'), '--', 'hemden', teil, str(h)], capture_output=True, text=True, check=True).stdout.split('\n'); K = json.loads(z[0]); return K, np.frombuffer(base64.b64decode(z[1]), '<f4').reshape(K['n'])
def lies(KF, x):
    K, F = KF; u = np.clip((x - K['o']) / K['s'], 0, np.array(K['n']) - 1.001); i = u.astype(int); f = u - i; d = 0
    for k in range(8): o = np.array([k & 1, k >> 1 & 1, k >> 2 & 1]); j = i + o; d = d + np.where(o, f, 1 - f).prod(-1) * F[j[..., 0], j[..., 1], j[..., 2]]
    return d
def grad(KF, x, e=4.0): g = np.stack([lies(KF, x + np.eye(3)[k] * e) - lies(KF, x - np.eye(3)[k] * e) for k in range(3)], -1); return g / np.maximum(1e-6, np.linalg.norm(g, axis=-1, keepdims=True))
def drueber(KF, x, ab):
    for _ in range(6): d = np.maximum(ab - lies(KF, x), 0); x = x + grad(KF, x) * d[..., None]
    return x
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); mix = lambda a, b, t: a + (b - a) * t
HALS = np.array([[440, 104, 84, 22], [470, 90, 72, 23], [494, 76, 66, 26], [516, 69, 62, 26], [552, 65, 59, 23]], float)
def ring(w, y, weit): a, b, c = (np.interp(y, HALS[:, 0], HALS[:, k]) for k in (1, 2, 3)); return np.stack([np.sin(w) * (a + weit), y + 80, c - np.cos(w) * (b + weit)], -1)   # w = 0 vorn, Bindehaltung (y + 80)
def flaeche(P):   # P [n, m, 3] -> Punkte, Dreiecke
    n, m = P.shape[:2]; i = np.arange(n * m).reshape(n, m); a, b, c, d = i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]; return P.reshape(-1, 3), np.concatenate([np.stack(t, -1).reshape(-1, 3) for t in ((a, b, c), (a, c, d))])
def zusammen(L, drehen):
    P, T, o = [], [], 0
    for (p, t), dr in zip(L, drehen): P.append(p); T.append((t[:, ::-1] if dr else t) + o); o += len(p)
    return np.concatenate(P), np.concatenate(T)
def normalen(P, T):
    a = P[T]; n = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); o = np.zeros_like(P)
    for i in range(3): np.add.at(o, T[:, i], n)
    q = np.round(P, 1); _, inv = np.unique(q, axis=0, return_inverse=True); s = np.zeros((inv.max() + 1, 3)); np.add.at(s, inv, o); o = s[inv]; return o / np.maximum(1e-9, np.linalg.norm(o, axis=1, keepdims=True))
def lege(KF, w0, oben, laenge, weit, dick, spreiz, ab, n, seg):
    """umgelegte Lage: innen hoch, über die Umbruchkante, außen hinunter bis zum Rand, unten wieder ein Stück zurück. oben(w), laenge(w) in mm"""
    u = np.linspace(-1, 1, n)[:, None]; t = np.concatenate([[-0.16, -0.05], np.linspace(0, 1, seg)])[None, :]; W0 = w0 + spreiz * np.clip(t, 0, 1); w = np.where(True, PI + u * (PI - W0), 0); h, l = oben(w[:, 2:3]), laenge(w[:, 2:3])
    P = np.zeros((n, seg + 2, 3)); P[:, 0] = ring(w[:, 0], h[:, 0] - 0.16 * l[:, 0], weit); P[:, 1] = ring(w[:, 1], h[:, 0] - 0.05 * l[:, 0], weit); x = ring(w[:, 2], h[:, 0], weit + dick * 0.8); P[:, 2] = x; K = 5; dl = l / (seg - 1) / K
    for j in range((seg - 1) * K):   # den Umschlag vom Umbruch aus abwickeln: er fällt, bis er aufliegt, und gleitet dann auf Schulter und Brust weiter (die Länge bleibt)
        q = j / ((seg - 1) * K); a = q * l; ww = w0 + spreiz * q; wi = PI + u[:, 0] * (PI - ww); r = np.stack([np.sin(wi), 0 * wi, -np.cos(wi)], -1); d = np.array([0, -1.0, 0]) + r * (0.22 + 2.4 * np.exp(-(a / 3.2) ** 2)); d /= np.linalg.norm(d, axis=-1, keepdims=True)
        g = grad(KF, x); e = lies(KF, x)[:, None]; an = ss(ab + 7, ab, e); v = (d * g).sum(-1, keepdims=True); d = d - g * np.minimum(v, 0) * an; d[:, 1] = np.minimum(d[:, 1], -0.02); d /= np.maximum(1e-6, np.linalg.norm(d, axis=-1, keepdims=True))
        x = x + d * dl; k = np.pad(x, ((1, 1), (0, 0)), 'edge'); x[1:-1] = x[1:-1] * 0.7 + (k[:-2] + k[2:])[1:-1] * 0.15; quer = np.stack([np.cos(wi), 0 * wi, np.sin(wi)], -1); x = x - quer * (u[:, :1] * spreiz / ((seg - 1) * K) * 70); x = drueber(KF, x, ab * ss(0, 0.3, q) + 0.2)
        if (j + 1) % K == 0: P[:, 2 + (j + 1) // K] = x
    N = np.zeros_like(P); N[:, 1:-1] = np.cross(P[:, 2:] - P[:, :-2], np.roll(P, -1, 0)[:, 1:-1] - np.roll(P, 1, 0)[:, 1:-1]); N[:, 0] = N[:, 1]; N[:, -1] = N[:, -2]; N[0] = N[1]; N[-1] = N[-2]; N /= np.maximum(1e-6, np.linalg.norm(N, axis=-1, keepdims=True))
    m = P.copy(); m[..., 0] = 0; m[..., 2] = 24; s = np.sign((N * (P - m)).sum(-1).mean()); U = P - N * s * dick; return P, U
def stueck(P, U, rueck=4):
    """Oberseite P, Unterseite U: außen, unten herum, Stirnkanten"""
    aussen = np.concatenate([P, U[:, ::-1][:, :rueck]], 1); L = [flaeche(aussen)]
    for i, dr in ((0, False), (-1, True)): L.append(flaeche(np.stack([P[i], U[i]], 0)))
    return L
def fertig(name, L, mitte, stufen):
    st = {}
    for k, (P, T) in stufen.items():
        N = normalen(P, T); a = P[T].mean(1); g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); st.update({k + '0': P, k + '1': N, k + '2': T, k + '3': np.zeros(len(P))})
    np.savez_compressed(os.path.join(ziel, name + '.npz'), **st); print(name, {k: len(T) for k, (P, T) in stufen.items()})
def aussenrum(P, T, KF):
    """Umlaufsinn: Dreiecke zeigen vom Körper weg"""
    a = P[T]; g = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); return T if (g * grad(KF, a.mean(1))).sum() > 0 else T[:, ::-1]
HE, SA = feld('oberhemd'), feld('sakko')
def hemd(n, seg):
    w0 = 0.07; front = lambda w: ss(1.2, 0.1, np.abs(np.where(w > PI, 2 * PI - w, w))); oben = lambda w: mix(531, 517, front(w)); lang = lambda w: mix(43, 62, front(w))
    P, U = lege(HE, w0, oben, lang, 2.0, 1.5, 0.5, 2.4, n, seg); L = stueck(P, U); T = []
    for p, t in L: T.append((p, aussenrum(p, t, HE) if len(p) > 3 * n else t))
    u = np.linspace(-1, 1, n)[:, None]; w = PI + u * (PI - 0.0); y = np.linspace(0, 1, 4)[None, :]; S = ring(w, mix(478, oben(w) - 1, y), 2.2 - 0.6 * y); S[..., 2] -= 0.0; p, t = flaeche(S); T.append((p, aussenrum(p, t, HE)))   # Steg mit geschlossenem Knopf
    k = []; q = np.linspace(0, 2 * PI, 13)[:-1]; m = ring(np.array(0.0), np.array(500.0), 3.4)
    p = np.concatenate([[m + [0, 0, -1.4]], m + np.stack([np.cos(q) * 5, np.sin(q) * 5, 0 * q - 1.2], 1), m + np.stack([np.cos(q) * 5.4, np.sin(q) * 5.4, 0 * q + 1.5], 1)]); t = [[0, 1 + (i + 1) % 12, 1 + i] for i in range(12)] + [x for i in range(12) for x in ([1 + i, 1 + (i + 1) % 12, 13 + i], [1 + (i + 1) % 12, 13 + (i + 1) % 12, 13 + i])]; T.append((p, aussenrum(p, np.array(t), HE)))
    return zusammen(T, [0] * len(T))
front = lambda y: 26 + 40 * ss(150, 400, y) + 34 * ss(60, -110, y)
def sakko(n, seg):
    # Kragen: vom Spiegel des Revers um den Hals herum
    vorn = lambda w: ss(1.5, 0.62, np.abs(np.where(w > PI, 2 * PI - w, w))); P, U = lege(SA, 0.66, lambda w: mix(522, 484, vorn(w)), lambda w: mix(52, 64, vorn(w)), 7.5, 2.4, -0.04, 4.5, n, seg); T = [(p, aussenrum(p, t, SA) if len(p) > 3 * n else t) for p, t in stueck(P, U)]
    for s in (-1, 1):   # Revers: an der Vorderkante umgeschlagen, liegt mit runder Bruchkante auf der Brust
        v = np.linspace(0, 1, n // 2)[:, None]; q = np.linspace(0, 1, seg)[None, :]; y = 158 + v * 262; b = 86 * np.clip((y - 158) / (404 - 158), 0, 1) ** 0.82; x = front(y) - 2 + q * b; yy = y - q * v ** 3 * 26   # Spiegelnaht fällt nach außen ab
        G = np.stack([s * x, yy + 80, np.full_like(x + yy, -260.0)], -1)
        for _ in range(60): G[..., 2] += np.clip(lies(SA, G) - (1.2 + 5.6 * np.sin(np.clip(q * b / 16, 0, 1) * PI / 2) - 1.8 * ss(0.4, 1, q)), -4, 9)
        U = G.copy(); U[..., 2] += 2.4; L = stueck(G, U, 3); T += [(p, aussenrum(p, t, SA) if i == 0 else t) for i, (p, t) in enumerate(L)]
    return zusammen(T, [0] * len(T))
fertig('kragenH', None, None, {'hi': hemd(57, 9), 'lo': hemd(17, 4)}); fertig('kragenS', None, None, {'hi': sakko(49, 9), 'lo': sakko(17, 4)})
