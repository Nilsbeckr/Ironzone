"""Zweigbilder aus echten 3D-Zweigen: jede Nadel und jedes Blatt ist Geometrie, Cycles rechnet Farbe mit Umgebungsverschattung und die Normalen.
Blender --background --factory-startup --python tools/blender/pflanzen.py -- <fichte|laub|busch|palme|wiese> <Zielordner> [Breite]
Aufteilung wie in src/world/flora.js (fichte 2:1 = 4×2 Zweige, die letzten beiden hängend; laub/busch 1:1 = 2×2 Zweige, Basis unten). Einheit: 1 = Bildhöhe eines großen Feldes"""
import bpy, sys, os, math, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; art, ziel = A[0], A[1]; W = int(A[2]) if len(A) > 2 else 2048; R = np.random.default_rng({'fichte': 5, 'laub': 11, 'busch': 47, 'palme': 7, 'wiese': 31}[art])
nrm = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))
V, F, C, U, n0 = [], [], [], [], 0
def dazu(v, f, c, uv=None):
    global n0
    v = np.asarray(v, float); V.append(v); F.append(np.asarray(f) + n0); C.append(np.broadcast_to(np.asarray(c, float), (len(v), 3))); U.append(np.full((len(v), 2), -1.0) if uv is None else uv); n0 += len(v)
def hsl(h, s, l):
    h, s, l = (np.asarray(k, float) for k in (h, s, l)); a = s * np.minimum(l, 1 - l); f = lambda n: l - a * np.clip(np.minimum((n + h / 30) % 12 - 3, 9 - (n + h / 30) % 12), -1, 1); return np.stack([f(0), f(8), f(4)], -1)
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def bahn(p, d, len_, n, wirr=0.09, zug=(0, 0, 0)):
    """Trieb: n Schritte in Richtung d, leicht unregelmäßig, mit Zug (Schwerkraft, Licht)"""
    P = [np.array(p, float)]; d = nrm(np.array(d, float))
    for _ in range(n): d = nrm(d + R.normal(0, wirr, 3) * [1, 1, 0.6] + np.array(zug)); P.append(P[-1] + d * len_ / n)
    return np.array(P)
def an(P, t): f = np.clip(t, 0, 0.9999) * (len(P) - 1); i = f.astype(int) if hasattr(f, 'astype') else int(f); u = np.asarray(f - i)[..., None]; return P[i] * (1 - u) + P[i + 1] * u, nrm(P[i + 1] - P[i])
def holz(P, r0, r1, c, seg=6):
    n = len(P); T = nrm(np.gradient(P, axis=0)); a = nrm(np.cross(T, [0.31, 0.2, 0.93])); b = np.cross(T, a); w = np.arange(seg) / seg * 2 * math.pi; r = np.linspace(r0, r1, n)[:, None, None]
    v = P[:, None] + (a[:, None] * np.cos(w)[None, :, None] + b[:, None] * np.sin(w)[None, :, None]) * r; i = np.arange(n * seg).reshape(n, seg); q = np.stack([i[:-1], np.roll(i[:-1], -1, 1), np.roll(i[1:], -1, 1), i[1:]], -1).reshape(-1, 4); dazu(v.reshape(-1, 3), np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), c)
def nadeln(P, len_, dichte, l, dick, hell, jung=0.0, oben=0.35):
    """Nadeln rundum am Trieb, nach vorn geneigt, oben dichter; jung = heller Austrieb an der Spitze"""
    n = max(10, int(len_ * dichte * (2.1 if dichte > 300 else 3.0))); t = (np.arange(n) + R.random(n)) / n; p, d = an(P, t); a = nrm(np.cross(d, R.normal(0, 1, (n, 3)))); a = nrm(a + np.array([0, 0, oben])); a = nrm(a - d * (a * d).sum(-1, keepdims=True)); auf = R.uniform(0.62, 1.12, n) * (1 - 0.35 * t); D = nrm(d * np.cos(auf)[:, None] + a * np.sin(auf)[:, None]); L = l * R.uniform(0.72, 1.15, n) * (1 - 0.3 * np.clip((t - 0.8) / 0.2, 0, 1)); s = nrm(np.cross(D, R.normal(0, 1, (n, 3)))); q = np.cross(D, s); e = D + a * 0.12
    k = p[:, None]; m = p + D * (L * 0.5)[:, None]; sp = p + nrm(e) * L[:, None]; r = dick * 0.5; ring = lambda c, f: np.stack([c + s * r * f, c + (-0.5 * s + 0.87 * q) * r * f, c + (-0.5 * s - 0.87 * q) * r * f], 1)
    v = np.concatenate([ring(p, 0.7), ring(m, 1.0), sp[:, None]], 1).reshape(-1, 3); o = np.arange(n)[:, None, None] * 7; f = np.array([[0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4], [2, 0, 3], [2, 3, 5], [3, 4, 6], [4, 5, 6], [5, 3, 6]])[None]
    j = jung * np.clip((t - 0.55) / 0.45, 0, 1); h = hsl(100 - j * 20 + R.normal(0, 5, n), 0.25 + 0.13 * j, hell * R.uniform(0.8, 1.2, n) + 0.1 * j); tot = R.random(n) < 0.012; h[tot] = hsl(32, 0.4, 0.3); dazu(v, (f + o).reshape(-1, 3), np.repeat(h, 7, 0))
HOLZ = np.array([0.33, 0.25, 0.17]); JUNG = np.array([0.46, 0.36, 0.21])
def fichtenzweig(cx, y0, S, haengt):
    """Zweig (Basis unten): ein Trieb, zu beiden Seiten dicht an dicht lange Seitentriebe wie Flaschenbürsten; nur nahe der Basis tragen sie selbst kurze Triebe. Alles ringsum fein benadelt"""
    st = bahn((cx, y0 + S * 0.004, 0), (R.normal(0, 0.05), 1, 0.05), S * 0.9, 14, 0.045, (0, 0, -0.02)); l, d = S * 0.036, S * 0.0027; holz(st, S * 0.0055, S * 0.0016, HOLZ); nadeln(st, S * 0.9, 330 / S, l, d, 0.24, 0.6); N = 17 if haengt else 19
    for i in range(N):
        for s in (-1, 1):
            t = (i + 0.3 + (0.45 if s > 0 else 0) + R.normal(0, 0.2)) / N
            if t > 0.97 or t < 0.03 or R.random() < 0.07: continue
            um = (0.62 + 0.3 * math.sin(t * 2.4 + 0.3)) * (1 - t) ** 0.35 if haengt else min(1, 0.5 + t * 1.9) * (1 - t) ** 0.7 * 1.3 + 0.06; L = S * (0.44 if haengt else 0.54) * um * R.uniform(0.6, 1.12)
            if L < S * 0.03: continue
            p, _ = an(st, np.array(t)); a = R.uniform(0.45, 0.75) if haengt else R.uniform(0.86, 1.2) - 0.35 * t; L = min(L, S * 0.455 / math.sin(a)); z = bahn(p, (s * math.sin(a), math.cos(a), R.normal(0.02, 0.2)), L, 9, 0.075, (0, 0.012, -0.03)); holz(z, S * 0.0026, S * 0.001, JUNG); nadeln(z, L, 340 / S, l * R.uniform(0.82, 1.02), d, 0.225 * R.uniform(0.88, 1.14), 0.85)
            if L > S * 0.16:
                for u in np.linspace(0.16, 0.62, int(R.integers(2, 5))) + R.normal(0, 0.03, 1):
                    q, _ = an(z, np.array(u)); b = a * s + (1 if R.random() < 0.5 else -1) * R.uniform(0.45, 0.8); l2 = L * R.uniform(0.18, 0.4) * (1.1 - u); y = bahn(q, (math.sin(b), math.cos(b), R.normal(0, 0.45)), l2, 5, 0.08, (0, 0.02, -0.03)); holz(y, S * 0.0018, S * 0.0008, JUNG); nadeln(y, l2, 340 / S, l * 0.84, d * 0.95, 0.23, 1.0)
# ---- Laub
NL, NB = 14, 7
def blaetter(P, D, len_, breit, hue, hell, form='ei', satt=(0.24, 0.37)):
    """gewölbte Blätter mit Mittelrippe, welligem Rand und Durchhang; P Ansatz, D Richtung; form eiche = gebuchtet"""
    NL_ = 27 if form == 'eiche' else NL; n = len(P); N = nrm(np.stack([R.normal(0, 0.42, n), R.normal(0, 0.42, n), np.ones(n)], -1)); S = nrm(np.cross(D, N)); N = np.cross(S, D); u = np.linspace(0, 1, NL_)[None, :, None]; b = np.linspace(-1, 1, NB)[None, None, :]
    if form == 'eiche': bucht = np.abs(np.sin((u * 4.7 + 0.12 + 0.13 * np.sign(b)) * math.pi)) ** 0.75; prof = np.sin(np.clip(u, 0, 1) ** 1.3 * math.pi) ** 0.7 * (0.56 + 0.44 * bucht) + 0.05 * (1 - u); vor = 0.07 * np.abs(b) ** 1.5 * bucht * np.sin(u * math.pi)
    else: prof = np.sin(np.clip(u, 0, 1) ** 0.72 * math.pi) ** 0.82 * (1 + 0.05 * np.sin(u * 60)); vor = 0
    w = prof * breit; L = len_[:, None, None]; durch = R.uniform(0.1, 0.55, n)[:, None, None]; falt = R.uniform(0.1, 0.5, n)[:, None, None]; well = R.uniform(0, 6.3, n)[:, None, None]; kr = R.normal(0, 0.14, n)[:, None, None]
    x = b * w * L * np.cos(falt) + kr * u * u * L; y = (u + vor) * L * (1 - 0.12 * durch * u); z = np.abs(b) * w * L * np.sin(falt) - durch * u * u * L * 0.45 + 0.045 * L * np.sin(u * 9 + well) * np.abs(b)
    x, y, z = np.broadcast_arrays(x, y, z); v = P[:, None, None] + S[:, None, None] * x[..., None] + D[:, None, None] * y[..., None] + N[:, None, None] * z[..., None]; i = np.arange(NL_ * NB).reshape(NL_, NB); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])[None] + np.arange(n)[:, None, None] * NL_ * NB
    uv = np.broadcast_to(np.stack(np.broadcast_arrays(b[0] * 0.5 + 0.5, u[0]), -1)[None], (n, NL_, NB, 2)); c = hsl(hue + R.normal(0, 6, n), R.uniform(*satt, n), hell * R.uniform(0.78, 1.25, n)); al = R.random(n); c[al < 0.006] = hsl(56, 0.4, 0.3); c[(al > 0.006) & (al < 0.009)] = hsl(34, 0.36, 0.23)
    if form == 'eiche': rueck = (al > 0.93); c[rueck] = hsl(hue + 4, 0.2, hell * 1.55)   # Blattunterseite: heller und grauer
    dazu(v.reshape(-1, 3), f.reshape(-1, 3), np.repeat(c, NL_ * NB, 0), uv.reshape(-1, 2)); st = P - D * (len_ * 0.17)[:, None]
    for a, e in zip(st, P): holz(np.stack([a, e]), 0.0011 * SK, 0.0009 * SK, np.array([0.38, 0.4, 0.18]), 4)
def laubzweig(cx, y0, S, hue, bl, breit, dicht, hell, form='ei', satt=(0.34, 0.5)):
    """Zweig mit drei Ordnungen: das alte Holz ist kahl, Blätter sitzen wechselständig an den jungen Trieben und gehäuft an deren Enden"""
    st = bahn((cx, y0 + S * 0.006, 0), (R.normal(0, 0.06), 1, 0), S * 0.84, 14, 0.075); holz(st, S * 0.0075, S * 0.0017, HOLZ); B = [(st, 0.55)]; n1 = int(13 * dicht)
    for i in range(n1):
        t = 0.09 + i / n1 * 0.88 + R.normal(0, 0.015); s = 1 if i % 2 else -1; a = R.uniform(0.62, 1.02) - 0.25 * t; L = min(S * 0.46 * min(1, (1 - t) * 1.35 + 0.15) ** 0.8 * R.uniform(0.62, 1.12), S * 0.42 / math.sin(a)); p, _ = an(st, np.array(t)); z = bahn(p, (s * math.sin(a), math.cos(a), R.normal(0, 0.32)), L, 9, 0.11, (0, 0.035, 0)); holz(z, S * 0.0038, S * 0.0013, HOLZ); B.append((z, 0.34)); m = int(L / (S * 0.066) * dicht)
        for k in range(1, m + 1):
            u = np.clip(k / (m + 1) + R.normal(0, 0.03), 0.08, 0.96); q, _ = an(z, np.array(u)); b = a * s + (1 if k % 2 else -1) * R.uniform(0.55, 1.1); l2 = max(S * 0.05, L * 0.4 * (1 - u * 0.5) * R.uniform(0.6, 1.25)); y = bahn(q, (math.sin(b), math.cos(b), R.normal(0, 0.55)), l2, 5, 0.13); holz(y, S * 0.0022, S * 0.001, JUNG); B.append((y, 0.22))
    P, D, Ln = [], [], []
    for z, ab in B:
        lang = np.linalg.norm(np.diff(z, axis=0), axis=1).sum(); n = max(2, int(lang * (1 - ab) / (S * 0.03) * dicht)); t = np.concatenate([ab + (1 - ab) * (np.arange(n) + 0.5) / n, np.full(3, 1.0)]); m = len(t); p, d = an(z, t); s = np.where(np.arange(m) % 2, 1, -1); w = s * R.uniform(0.55, 1.2, m); w[-3:] = [-0.7 + R.normal(0, .15), R.normal(0, .15), 0.7 + R.normal(0, .15)]
        q = nrm(np.stack([d[:, 0] * np.cos(w) + d[:, 1] * np.sin(w), -d[:, 0] * np.sin(w) + d[:, 1] * np.cos(w), R.normal(0.1, 0.34, m)], -1)); l = S * bl * R.uniform(0.66, 1.25, m); D.append(q); P.append(p + q * (l * 0.17)[:, None]); Ln.append(l)
    P, D, Ln = np.concatenate(P), np.concatenate(D), np.concatenate(Ln); e = P + D * Ln[:, None]; m = S * 0.006; gut = (np.abs(e[:, 0] - cx) < S / 2 - m - Ln * 0.1) & (e[:, 1] < y0 + S - m) & (e[:, 1] > y0 + m) & (np.abs(P[:, 0] - cx) < S / 2 - m - Ln * breit * 0.5); P, D, Ln = P[gut], D[gut], Ln[gut]; blaetter(P, D, Ln, breit, hue, hell, form, satt); print('Blätter', len(P))
# ---- Wiese: acht Felder nebeneinander wie in src/world/grass.js (0-2 feines Gras, 3 hohe Halme mit Rispen, 4 trocken, 5 Kräuter, 6 Farn, 7 lichtes Gras mit Blüten)
def halme(cx, n, h0, h1, gelb, b0=0.0042, b1=0.0088, weit=0.17, bieg=0.55, hell=1.0):
    """Grashalme: längs gefaltete, spitz zulaufende Bänder, im Bogen überhängend; unten bleich, einzelne vergilbt oder geknickt"""
    K = 11; t = np.linspace(0, 1, K)[None, :]; x0 = cx + np.clip(R.normal(0, weit, n), -0.36, 0.36); z0 = R.uniform(-0.12, 0.12, n); h = h0 + (h1 - h0) * R.random(n) ** 1.4; w0 = R.uniform(0, 2 * math.pi, n); w0 = np.where((x0 - cx) * np.cos(w0) > 0.12, math.pi - w0, w0); b = bieg * R.uniform(0.15, 1.0, n) ** 1.3; r = b * h * 0.62; kn = R.random(n) < 0.07; kt = R.uniform(0.45, 0.75, n)
    aus = r[:, None] * t ** 2.1; hoch = h[:, None] * (t - 0.16 * b[:, None] * t ** 3); k = np.clip((t - kt[:, None]) / (1 - kt[:, None]), 0, 1) * kn[:, None]; hoch = hoch - k * h[:, None] * 0.42 * (1 - kt[:, None]) * 2; aus = aus + k * h[:, None] * 0.22
    x = x0[:, None] + np.clip(aus * np.cos(w0)[:, None] + (x0[:, None] - cx) * 0.25 * t, -0.48 - (x0[:, None] - cx), 0.48 - (x0[:, None] - cx)); z = z0[:, None] + aus * np.sin(w0)[:, None]; P = np.stack([x, np.broadcast_to(hoch, x.shape), z], -1); T = nrm(np.gradient(P, axis=1)); dr = w0 + math.pi / 2 + R.normal(0, 0.5, n); q = np.stack([np.cos(dr), 0 * dr, np.sin(dr)], -1)[:, None] + 0.35 * t[..., None] * R.normal(0, 1, (n, 1, 3)); q = nrm(q - T * (q * T).sum(-1, keepdims=True)); N = np.cross(T, q)
    br = (R.uniform(b0, b1, n)[:, None] * (0.72 + 0.5 * np.minimum(1, t * 3)) * np.clip((1 - t) * 1.9, 0.03, 1) ** 0.8)[..., None]; v = np.stack([P - q * br * 0.5 + N * br * 0.16, P, P + q * br * 0.5 + N * br * 0.16], 2).reshape(-1, 3); g = np.arange(K * 3).reshape(K, 3); f = np.concatenate([np.stack([g[:-1, j], g[:-1, j + 1], g[1:, j + 1]], -1) for j in (0, 1)] + [np.stack([g[:-1, j], g[1:, j + 1], g[1:, j]], -1) for j in (0, 1)]); f = f[None] + np.arange(n)[:, None, None] * K * 3
    ge = np.where(R.random(n) < gelb, R.uniform(0.6, 1, n), R.uniform(0, 0.18, n))[:, None]; tt = np.clip(ge + 0.35 * np.clip(t - 0.82, 0, 1) * 5 * (R.random((n, 1)) < 0.4), 0, 1); c = hsl(82 - 36 * tt, 0.3 + 0.06 * tt, (0.52 + 0.1 * tt) * R.uniform(0.78, 1.18, (n, 1)) * hell); u = np.clip(1 - t / 0.22, 0, 1)[..., None]; c = c * (1 - u * 0.5) + np.array([0.5, 0.48, 0.36]) * u * 0.5; c = np.repeat(c[:, :, None], 3, 2) * np.array([0.92, 1.16, 1.0])[None, None, :, None]; dazu(v, f.reshape(-1, 3), np.clip(c, 0, 1).reshape(-1, 3))
def korn(p, d, l, b, c):
    """kleine Spelzen/Blütenknospen als Spindeln"""
    n = len(p); a = nrm(np.cross(d, R.normal(0, 1, (n, 3)))); q = np.cross(d, a); m = p + d * (l * 0.42)[:, None]; e = p + d * l[:, None]; w = b[:, None]; v = np.stack([p, m + a * w, m + (-0.5 * a + 0.87 * q) * w, m + (-0.5 * a - 0.87 * q) * w, e], 1).reshape(-1, 3); f = np.array([[0, 2, 1], [0, 3, 2], [0, 1, 3], [4, 1, 2], [4, 2, 3], [4, 3, 1]])[None] + np.arange(n)[:, None, None] * 5; dazu(v, f.reshape(-1, 3), np.repeat(c, 5, 0))
def wiese():
    for k, (n, h0, h1, g) in enumerate([(210, 0.2, 0.72, 0.06), (180, 0.22, 0.86, 0.1), (150, 0.24, 0.97, 0.14)]): halme(k + 0.5, n, h0, h1, g)
    halme(3.5, 90, 0.2, 0.66, 0.16)
    for _ in range(13):   # Rispengräser
        x = 3.5 + R.uniform(-0.3, 0.3); L = R.uniform(0.74, 0.93); st = bahn((x, 0, R.uniform(-0.1, 0.1)), (R.normal(0, 0.06), 1, 0), L, 14, 0.02, (R.normal(0, 0.012), 0, 0)); st[:, 0] = np.clip(st[:, 0], 3.06, 3.94); c = hsl(R.uniform(38, 58), 0.32, R.uniform(0.5, 0.62)); holz(st, 0.0026, 0.0011, c, 4)
        for i in range(22):
            t = 0.7 + 0.3 * i / 22; p, d = an(st, np.array(t)); w = R.uniform(0, 6.28); l = 0.055 * (1 - (t - 0.7) / 0.3 * 0.75) * R.uniform(0.6, 1.1); z = bahn(p, d + np.array([math.cos(w), 0.1, math.sin(w)]) * 0.62, l, 4, 0.08, (0, -0.06, 0)); holz(z, 0.0008, 0.0005, c, 3); tt = R.uniform(0.25, 1, 7); q, dd = an(z, tt); dd = nrm(dd + R.normal(0, 0.35, (7, 3))); korn(q, dd, R.uniform(0.009, 0.015, 7), R.uniform(0.0016, 0.0026, 7), hsl(R.uniform(34, 52, 7), 0.3, R.uniform(0.5, 0.68, 7)))
    halme(4.5, 130, 0.16, 0.84, 1.0, 0.0036, 0.0072, 0.19, 0.8, 1.05)
    halme(5.5, 26, 0.12, 0.34, 0.1)
    for _ in range(15):   # Kräuter: Stängel mit gegenständigen Blättern
        x = 5.5 + R.uniform(-0.27, 0.27); L = R.uniform(0.34, 0.86); st = bahn((x, 0, R.uniform(-0.12, 0.12)), (R.normal(0, 0.16), 1, 0), L, 10, 0.05, (0, 0.03, 0)); holz(st, 0.0045, 0.0018, hsl(70, 0.3, 0.42), 5); m = int(L * 13); t = np.repeat(np.linspace(0.14, 0.99, m), 2); p, d = an(st, t); w = np.repeat(np.arange(m) * 1.57 + R.uniform(0, 6), 2) + np.tile([0, math.pi], m) + R.normal(0, 0.2, 2 * m); a = R.uniform(0.75, 1.2, 2 * m) * (1.15 - 0.6 * t); D = nrm(np.stack([np.cos(w) * np.sin(a), np.cos(a), np.sin(w) * np.sin(a)], -1)); ln = 0.115 * (1.12 - 0.72 * t) * R.uniform(0.75, 1.15, 2 * m); e = p[:, 0] + D[:, 0] * ln; gut = np.abs(e - 5.5) < 0.46; blaetter(p[gut], D[gut], ln[gut], 0.24, 84, 0.47)
    for i in range(9):   # Farn: Wedel aus der Mitte, doppelt gefiedert
        w = (i - 4) / 4 * 1.05 + R.normal(0, 0.05); L = R.uniform(0.84, 1.0) * (1.02 - 0.14 * abs(i - 4) / 4); tief = R.uniform(-0.5, 0.5); st = bahn((6.5 + w * 0.02, 0, 0), (math.sin(w * 0.55), math.cos(w * 0.55), tief), L, 22, 0.012, (math.sin(w) * 0.05, -0.012 - 0.03 * abs(w), 0)); st[:, 0] = np.clip(st[:, 0], 6.03, 6.97); st[:, 1] = np.clip(st[:, 1], 0, 0.99); gr = hsl(R.uniform(80, 92), 0.32, R.uniform(0.38, 0.5)); holz(st, 0.0042, 0.0012, hsl(46, 0.32, 0.4), 5); s0 = nrm(np.cross(nrm(st[-1] - st[0]), R.normal(0, 0.25, 3) + [0, 0, 1])); PP, DD, LL = [], [], []
        for t in np.linspace(0.13, 0.985, 40):
            for q in (-1, 1):
                p, d = an(st, np.array(t)); fl = 0.15 * min(1, 0.45 + t * 2.2) * max(0, 1.02 - t) ** 0.72 * 1.12 * R.uniform(0.88, 1.08) + 0.004; z = bahn(p, s0 * q + d * 0.32 + np.array([0, 0, 0.12]), fl, 7, 0.03, (0, -0.015, 0)); z[:, 0] = np.clip(z[:, 0], 6.02, 6.98); z[:, 1] = np.clip(z[:, 1], 0.004, 0.994); m = max(4, int(fl / 0.0066)); tt = np.repeat((np.arange(m) + 0.6) / m, 2); pp, dd = an(z, tt); sn = nrm(np.cross(dd, np.cross(s0, d))); D = nrm(sn * np.tile([-1, 1], m)[:, None] + dd * 0.55); PP.append(pp); DD.append(D); LL.append(0.021 * (1 - tt * 0.78) * (0.3 + 4.4 * fl) * R.uniform(0.9, 1.1, 2 * m))
        PP, DD, LL = np.concatenate(PP), np.concatenate(DD), np.concatenate(LL); n = len(PP); a = nrm(np.cross(DD, R.normal(0, 0.18, (n, 3)) + [0, 0, 1])); w_ = 0.0036; l = LL[:, None]; v = np.stack([PP - a * w_ * 0.7, PP + a * w_ * 0.7, PP + DD * l * 0.55 + a * w_ * 0.8, PP + DD * l - [0, 0, 0.002], PP + DD * l * 0.55 - a * w_ * 0.8], 1).reshape(-1, 3); v[:, 0] = np.clip(v[:, 0], 6.012, 6.988); f = np.array([[0, 1, 2], [0, 2, 4], [4, 2, 3]])[None] + np.arange(n)[:, None, None] * 5; dazu(v, f.reshape(-1, 3), np.repeat(gr[None] * R.uniform(0.86, 1.16, (n, 1)), 5, 0))
    halme(7.5, 120, 0.18, 0.7, 0.1)
    for i in range(12):   # Blüten: Margeriten, Hahnenfuß, Glockenblumen
        x = 7.5 + R.uniform(-0.34, 0.34); L = R.uniform(0.42, 0.82); st = bahn((x, 0, R.uniform(-0.1, 0.1)), (R.normal(0, 0.1), 1, 0), L, 9, 0.04); st[:, 0] = np.clip(st[:, 0], 7.07, 7.93); holz(st, 0.0022, 0.0014, hsl(76, 0.3, 0.42), 4); p, d = an(st, np.array(1.0)); ax = nrm(d * 0.6 + np.array([R.normal(0, 0.5), 0.35, 0.75])); a = nrm(np.cross(ax, [0.2, 1, 0.1])); b = np.cross(ax, a); art_ = i % 3; n = (15, 5, 5)[art_]; rr = (0.026, 0.017, 0.016)[art_]; w = np.arange(n) / n * 2 * math.pi; D = nrm(a * np.cos(w)[:, None] + b * np.sin(w)[:, None] + ax * (0.12, 0.45, 1.1)[art_]); s = nrm(np.cross(ax, D)); br = (0.0034, 0.0078, 0.0062)[art_]; pc = [np.array([0.95, 0.94, 0.9]), np.array([0.93, 0.76, 0.16]), np.array([0.55, 0.45, 0.8])][art_]; v = np.stack([p + D * rr * 0.1, p + D * rr * 0.6 - s * br, p + D * rr - s * br * 0.45, p + D * rr + s * br * 0.45, p + D * rr * 0.6 + s * br], 1).reshape(-1, 3); f = np.array([[0, 1, 4], [1, 2, 4], [2, 3, 4]])[None] + np.arange(n)[:, None, None] * 5; dazu(v, f.reshape(-1, 3), np.repeat(pc[None] * R.uniform(0.92, 1.0, (n, 1)), 5, 0)); m = 26; q = nrm(ax * 0.7 + a * R.normal(0, 0.6, (m, 1)) + b * R.normal(0, 0.6, (m, 1))); korn(p + q * 0.001, q, np.full(m, 0.0075), np.full(m, 0.0016), np.tile(np.array([0.9, 0.66, 0.12]), (m, 1)))
SK = 1.0
if art == 'wiese': wiese(); BR, HO = 8.0, 1.0
elif art == 'fichte':
    for k in range(8): fichtenzweig(0.25 + (k % 4) * 0.5, 0.5 if k < 4 else 0.0, 0.5, k > 5)
    BR, HO = 2.0, 1.0
elif art == 'palme':   # Wedel (Basis unten): Mittelrippe, zwei Reihen längs gefalteter Fiedern, die Spitzen hängen; einzelne trocken und zerschlissen
    BR, HO = 0.25, 1.0; cx = 0.125; st = bahn((cx, 0.002, 0), (0, 1, 0), 0.985, 24, 0.004); holz(st, 0.0075, 0.0014, hsl(62, 0.34, 0.42), 8)
    for i in range(150):
        for q in (-1, 1):
            t = 0.045 + 0.945 * (i + 0.5 * (q > 0) + R.uniform(-0.2, 0.2)) / 150; L = 0.119 * math.sin(min(1, t * 0.76 + 0.15) * math.pi) ** 0.5 * R.uniform(0.86, 1.06) / math.cos(0.42 - 0.2 * t); a = 1.14 - 0.62 * t + R.normal(0, 0.05); L = min(L, 0.121 / max(0.2, math.sin(a))); p, _ = an(st, np.array(t)); z = bahn(p, (q * math.sin(a), math.cos(a), R.uniform(0.0, 0.3)), L, 9, 0.035, (0, 0.012, -0.035)); w = 0.0033 * np.sin(np.clip(np.linspace(0.14, 1, 10), 0, 1) ** 0.8 * math.pi) ** 0.7 + 0.0002
            T = nrm(np.gradient(z, axis=0)); s = nrm(np.cross(T, (0, 0, 1))); v = np.stack([z - s * w[:, None] + [0, 0, 0.0016], z, z + s * w[:, None] + [0, 0, 0.0016]], 1).reshape(-1, 3); g = np.arange(30).reshape(10, 3); f = np.concatenate([np.stack([g[:-1, k], g[:-1, k + 1], g[1:, k + 1]], -1) for k in (0, 1)] + [np.stack([g[:-1, k], g[1:, k + 1], g[1:, k]], -1) for k in (0, 1)]); tot = R.random() < 0.05
            c = hsl(42 if tot else 78 + R.normal(0, 6), 0.36, (0.36 if tot else 0.27) * R.uniform(0.85, 1.2)); e = np.linspace(0, 1, 10)[:, None] ** 5; cc = np.repeat(c * (1 - e * 0.7) + np.array([0.5, 0.42, 0.25]) * e * 0.7, 3, 0) * np.tile([[0.92], [1.14], [1.0]], (10, 1)); dazu(v, f, cc)
else:
    for k in range(4): laubzweig(0.25 + (k % 2) * 0.5, 0.5 if k < 2 else 0.0, 0.5, *((84, 0.074, 0.3, 1.0, 0.235, 'eiche') if art == 'laub' else (80, 0.062, 0.29, 1.12, 0.235)))
    BR, HO = 1.0, 1.0
v, f, c, uv = np.concatenate(V), np.concatenate(F), np.concatenate(C), np.concatenate(U)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; me = bpy.data.meshes.new('z'); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(len(f), dtype=np.int32) * 3); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
ca = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.concatenate([lin(np.clip(c, 0, 1)), np.ones((len(c), 1))], 1).astype(np.float32).ravel()); ua = me.attributes.new('bl', 'FLOAT_VECTOR', 'POINT'); ua.data.foreach_set('vector', np.concatenate([uv, np.zeros((len(uv), 1))], 1).astype(np.float32).ravel())
# Blattadern als Bild: Mittelrippe, Seitenadern, feine Flecken
bw, bh = 256, 512; X, Y = np.meshgrid((np.arange(bw) + 0.5) / bw * 2 - 1, (np.arange(bh) + 0.5) / bh); ab = np.abs(X); s = (Y - ab * 0.17) * 9.5; seiten = np.exp(-(((s % 1) - 0.5) / 0.09) ** 2) * (1 - 0.65 * ab); mitte = np.exp(-(X / 0.045) ** 2); r = R.random((33, 17)); from_ = lambda a, b: r[(Y * 32 * a).astype(int) % 33, ((X + 1) * 8 * b).astype(int) % 17]; fl = 0.5 * from_(1, 1) + 0.5 * from_(0.5, 0.5); k = 0.86 + 0.34 * mitte + 0.17 * seiten - 0.1 * ab ** 3; img = bpy.data.images.new('a', bw, bh, float_buffer=True); img.colorspace_settings.name = 'Non-Color'; img.pixels.foreach_set(np.stack([k * 1.02, k, k * (0.94 - 0.1 * mitte), 0 * k + 1], -1).astype(np.float32).ravel())
def stoff(normal):
    m = bpy.data.materials.new('m'); m.use_nodes = True; T = m.node_tree; T.nodes.clear(); o = T.nodes.new('ShaderNodeOutputMaterial'); N = lambda t: T.nodes.new(t); L = T.links.new
    a = N('ShaderNodeAttribute'); a.attribute_name = 'bl'; i = N('ShaderNodeTexImage'); i.image = img; L(a.outputs['Vector'], i.inputs[0]); sp = N('ShaderNodeSeparateXYZ'); L(a.outputs['Vector'], sp.inputs[0]); ge = N('ShaderNodeMath'); ge.operation = 'GREATER_THAN'; ge.inputs[1].default_value = -0.5; L(sp.outputs[0], ge.inputs[0])
    if normal:
        b = N('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.5; b.inputs['Distance'].default_value = 0.0012; bw_ = N('ShaderNodeMix'); bw_.inputs[2].default_value = 0.5; L(ge.outputs[0], bw_.inputs[0]); L(i.outputs[0], bw_.inputs[3]); L(bw_.outputs[0], b.inputs['Height']); g = N('ShaderNodeNewGeometry'); mu = N('ShaderNodeVectorMath'); mu.operation = 'SCALE'; sz = N('ShaderNodeSeparateXYZ'); L(b.outputs[0], sz.inputs[0]); sg = N('ShaderNodeMath'); sg.operation = 'SIGN'; L(sz.outputs[2], sg.inputs[0]); L(b.outputs[0], mu.inputs[0]); L(sg.outputs[0], mu.inputs[3]); ma = N('ShaderNodeVectorMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = (0.5,) * 3; ma.inputs[2].default_value = (0.5,) * 3; L(mu.outputs[0], ma.inputs[0]); e = N('ShaderNodeEmission'); L(ma.outputs[0], e.inputs[0]); L(e.outputs[0], o.inputs[0])
    else:
        ck = N('ShaderNodeAttribute'); ck.attribute_name = 'c'; mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; L(ge.outputs[0], mx.inputs[0]); L(ck.outputs[0], mx.inputs[6]); L(i.outputs[0], mx.inputs[7]); d = N('ShaderNodeBsdfDiffuse'); tl = N('ShaderNodeBsdfTranslucent'); L(mx.outputs[2], d.inputs[0]); L(mx.outputs[2], tl.inputs[0]); ms = N('ShaderNodeMixShader'); ms.inputs[0].default_value = 0.3; L(d.outputs[0], ms.inputs[1]); L(tl.outputs[0], ms.inputs[2]); L(ms.outputs[0], o.inputs[0])
    return m
ob = bpy.data.objects.new('z', me); sc.collection.objects.link(ob); k = bpy.data.cameras.new('k'); k.type = 'ORTHO'; k.ortho_scale = max(BR, HO); ko = bpy.data.objects.new('k', k); ko.location = (BR / 2, HO / 2, 5); sc.collection.objects.link(ko); sc.camera = ko; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
sc.render.engine = 'CYCLES'; sc.render.resolution_x = W; sc.render.resolution_y = int(W * HO / BR); sc.render.film_transparent = True; sc.cycles.filter_width = 1.0; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.dither_intensity = 0
sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 5   # nie auf der Grafikeinheit: das hat den Rechner zum Neustart gebracht (Bildausgabe blockiert)
for normal in (False, True):
    me.materials.clear(); me.materials.append(stoff(normal)); sc.cycles.samples = 24 if normal else 96; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'Raw' if normal else 'Standard'; w.node_tree.nodes['Background'].inputs[1].default_value = 0.0 if normal else {'fichte': 1.95, 'laub': 1.75, 'busch': 1.45, 'palme': 1.2, 'wiese': 1.5}[art]; sc.render.filepath = os.path.join(ziel, art + ('_n' if normal else '_f') + '.png'); bpy.ops.render.render(write_still=True)
for k in ('_f', '_n'):   # als WebP für assets/pflanzen
    im = bpy.data.images.load(os.path.join(ziel, art + k + '.png')); im.colorspace_settings.name = 'Non-Color' if k == '_n' else 'sRGB'; sc.view_settings.view_transform = 'Raw' if k == '_n' else 'Standard'; sc.render.image_settings.file_format = 'WEBP'; sc.render.image_settings.quality = 86; im.save_render(os.path.join(ziel, art + k + '.webp'), scene=sc)
print('fertig', art, len(v), 'Punkte', len(f), 'Dreiecke')
