"""Kachelbare Bodenbilder aus einzelnen Dingen: Jeder Stein, jede Nadel, jedes Blatt und jeder Halm wird mit Form, Lage und Farbe in ein Höhenfeld gelegt (das Höchste liegt oben).
Farbe, Normale und Rauheit kommen aus demselben Feld, deshalb passen Schatten, Fugen und Farben zusammen. Nur numpy, Blender liefert Python und speichert die Bilder.
bash tools/blender/rechne.sh boden.py <kies|erde|wald|wiese|schutt|fels> <Zielordner> [Bildpunkte=1024]     (gerechnet wird in doppelter Auflösung)"""
import bpy, sys, os, math, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; art, ziel = A[0], A[1]; AUS = int(A[2]) if len(A) > 2 else 1024; N = AUS * 2
T = {'kies': 2.0, 'erde': 2.4, 'wald': 2.2, 'wiese': 2.0, 'schutt': 2.4, 'fels': 6.0}[art]   # Kantenlänge der Kachel in m (wie SIZE in src/world/surface.js)
R = np.random.default_rng({'kies': 3, 'erde': 8, 'wald': 21, 'wiese': 34, 'schutt': 55, 'fels': 89}[art]); PX = T / N   # m je Bildpunkt
H = np.zeros((N, N), np.float32); C = np.zeros((N, N, 3), np.float32); RA = np.full((N, N), 0.95, np.float32)
fx = np.fft.fftfreq(N)[:, None]; fy = np.fft.rfftfreq(N)[None, :]; F2 = (fx * fx + fy * fy).astype(np.float32)
def weich(a, s): return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * math.pi ** 2 * s * s * F2), s=(N, N)).astype(np.float32)   # Gauß, läuft über den Rand
def rausch(g0, g1, b=1.0):
    """Rauschen mit Wellenlängen von g0 bis g1 Metern (b: wie viel stärker das Grobe ist), Mittel 0, Streuung 1"""
    f = np.sqrt(F2) / PX; f[0, 0] = 1; w = np.where((f >= 1 / g1) & (f <= 1 / g0), f ** (-1 - b * 0.5), 0); a = np.fft.irfft2(np.fft.rfft2(R.normal(size=(N, N))) * w, s=(N, N)); return (a / a.std()).astype(np.float32)
st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def fenster(x, y, r):
    """Ausschnitt um (x, y) in m mit Umlauf am Rand: Zeilen, Spalten, örtliche Koordinaten"""
    k = int(r / PX) + 2; i, j = int(math.floor(y / PX)), int(math.floor(x / PX)); z = np.arange(i - k, i + k + 1); s = np.arange(j - k, j + k + 1); return np.ix_(z % N, s % N), (s * PX - x)[None, :].astype(np.float32), (z * PX - y)[:, None].astype(np.float32)
def lege(ix, h, maske, c, rau=None):
    m = maske & (h > H[ix]); H[ix] = np.where(m, h, H[ix]); C[ix] = np.where(m[..., None], c, C[ix])
    if rau is not None: RA[ix] = np.where(m, rau, RA[ix])
    return m
def stein(x, y, r, farbe, versenkt=0.35, flach=0.62, staub=None, rau=0.85, ecken=9, rund=0.16):
    """kantig-runder Stein: Schnitt mehrerer schräger Ebenen, Kanten abgerundet"""
    ix, X, Y = fenster(x, y, r * 1.25); w = R.uniform(0, 6.283); cs, sn = math.cos(w), math.sin(w); a = R.uniform(0.62, 1.0); u = (X * cs + Y * sn) / r; v = (-X * sn + Y * cs) / (r * a); E = []
    for k in range(ecken): q = (k + R.uniform(-0.3, 0.3)) / ecken * 6.283; g = R.uniform(0.9, 2.6); E.append((R.uniform(0.82, 1.0) - (u * math.cos(q) + v * math.sin(q))) * g)
    for k in range(3): q = R.uniform(0, 6.283); n = R.uniform(0.05, 0.4); E.append(R.uniform(0.5, 0.95) + n * (u * math.cos(q) + v * math.sin(q)))
    E = np.stack(np.broadcast_arrays(*E)); h = -np.log(np.exp(-E / rund).sum(0)) * rund; o = h - versenkt; g0 = float(np.median(H[ix])); z = g0 + o * r * flach
    t = np.clip(o / 0.35, 0, 1)[..., None]; c = farbe * (0.86 + 0.2 * np.clip(h, 0, 1)[..., None]) * (1 + 0.10 * R.normal())
    if staub is not None: c = staub * (1 - t) + c * t
    return lege(ix, z.astype(np.float32), o > 0, c.astype(np.float32), rau)
def faden(P, dick, farbe, hoch=0.0, rau=0.9, spitz=0.6, wolb=1.0):
    """dünnes Ding entlang eines Streckenzugs (Nadel, Halm, Zweig): runder Querschnitt, liegt auf dem, was schon da ist"""
    P = np.asarray(P, np.float32); m = P.mean(0); r = float(np.abs(P[:, :2] - m[:2]).max()) + dick; ix, X, Y = fenster(m[0], m[1], r); Q = P[:, :2] - m[:2]; bd = np.full(np.broadcast(X, Y).shape, 9.0, np.float32); bt = np.zeros_like(bd); n = len(Q) - 1
    for k in range(n): d = Q[k + 1] - Q[k]; l = float(d @ d) + 1e-12; t = np.clip(((X - Q[k][0]) * d[0] + (Y - Q[k][1]) * d[1]) / l, 0, 1); q = np.hypot(X - Q[k][0] - t * d[0], Y - Q[k][1] - t * d[1]); b = q < bd; bd = np.where(b, q, bd); bt = np.where(b, (k + t) / n, bt)
    w = dick * 0.5 * (1 - spitz * np.abs(bt * 2 - 1) ** 3); ma = bd < np.maximum(w, PX * 0.55); g = H[ix][ma]
    if g.size == 0: return
    g0 = np.quantile(g, 0.8); zz = np.interp(bt, np.linspace(0, 1, n + 1), P[:, 2]) if P.shape[1] > 2 else 0; q = np.clip(bd / np.maximum(w, 1e-6), 0, 1); lege(ix, (np.maximum(g0, H[ix] - dick * 0.6) + zz + hoch + dick * wolb * np.sqrt(1 - q * q * 0.98)).astype(np.float32), ma, (farbe * (0.72 + 0.28 * np.sqrt(1 - q * q * 0.95)))[..., None] * np.ones(3, np.float32) if np.ndim(farbe) == 0 else (np.asarray(farbe) * (0.72 + 0.28 * np.sqrt(1 - q * q * 0.95))[..., None]).astype(np.float32), rau)
def blatt(x, y, l, farbe, breit=0.6, zahn=0.0, lappen=0, roll=0.25, rau=0.7, alt=0.4):
    """gefallenes Blatt: Umriss (glatt, gezähnt oder gelappt), Mittelrippe, Seitenadern, gewellt und gerollt, Rand dunkler"""
    ix, X, Y = fenster(x, y, l * 0.62); w = R.uniform(0, 6.283); cs, sn = math.cos(w), math.sin(w); u = (X * cs + Y * sn) / l + 0.5; v = (-X * sn + Y * cs) / l; b = breit * 0.5 * np.sin(np.clip(u, 0, 1) ** 0.8 * math.pi) ** 0.75
    if lappen: b = b * (0.68 + 0.32 * np.cos(u * lappen * 6.283)) + 0.03 * breit
    if zahn: b = b * (1 + zahn * np.sin(u * 90))
    k = np.abs(v + 0.04 * np.sin(u * 5 + w)); stiel = (u < 0.02) & (u > -0.1) & (k < 0.012); ma = ((u > 0) & (u < 1) & (k < b)) | stiel; e = np.clip(k / np.maximum(b, 1e-3), 0, 1)
    ader = np.exp(-(k / 0.012) ** 2) + 0.55 * np.exp(-(((((u - k * 0.8) * 9) % 1) - 0.5) / 0.09) ** 2) * (1 - e * 0.6); a1, a2 = R.uniform(-1, 1, 2); hoch = roll * l * (e * e * (0.35 + 0.65 * (a1 > 0)) * 0.5 + 0.16 * np.sin(u * (4 + 4 * abs(a2)) + a1 * 3) * (1 + v * 2) + 0.12 * a2 * (u - 0.5)) + ader * 0.0005
    g = H[ix][ma]
    if g.size == 0: return
    z = np.quantile(g, 0.75) + 0.0006 + hoch - min(0, float(hoch[ma].min())) * 0.8; fl = np.sin(u * 23 + v * 31 + w * 9) * np.sin(v * 41 - u * 17 + w * 5); c = np.asarray(farbe)[None, None] * (0.86 + 0.16 * fl - 0.25 * alt * st(0.6, 1.0, e))[..., None] * (1 - 0.18 * ader + 0.3 * np.exp(-(k / 0.008) ** 2))[..., None]; lege(ix, z.astype(np.float32), ma, c.astype(np.float32), rau)
def bahn(x, y, l, n, wirr, w=None):
    w = R.uniform(0, 6.283) if w is None else w; P = [(x, y)]
    for _ in range(n): w += R.normal(0, wirr); P.append((P[-1][0] + math.cos(w) * l / n, P[-1][1] + math.sin(w) * l / n))
    return np.array(P)
f3 = lambda *c: np.array(c, np.float32)
def misch(L):   # L: [(Gewicht, Farbe, Streuung)]
    g = np.array([k[0] for k in L], float); k = R.choice(len(L), p=g / g.sum()); return (L[k][1] * (1 + R.normal(0, L[k][2])) * (1 + R.normal(0, 0.017, 3))).astype(np.float32).clip(0.008, 0.85)
def groessen(n, a, b, e=2.2):   # viele kleine, wenige große
    q = R.random(n); return (a ** -e + q * (b ** -e - a ** -e)) ** (-1 / e)
ort = lambda: R.uniform(0, T, 2)

def grund(farbe, streu, amp, grob=(0.12, 0.9), korn=0.0008):
    """Erde: sanfte Wellen, Krümel, feines Korn"""
    global H, C
    a = rausch(*grob, 1.2); b = rausch(0.012, 0.09, 0.8); c = rausch(0.0025, 0.012, 0.2); H[:] = a * amp + b * amp * 0.35 + c * korn; t = rausch(0.03, 0.6, 1.0); C[:] = np.asarray(farbe)[None, None] * (1 + streu * (0.55 * t + 0.35 * b + 0.45 * c))[..., None].clip(0.35, 1.8) * (1 + 0.016 * rausch(0.05, 0.5)[..., None] * f3(1, 0, -1.2)); return a, b, c
STEINE = [(5, f3(0.235, 0.215, 0.185), 0.22), (4, f3(0.30, 0.285, 0.255), 0.18), (2, f3(0.19, 0.15, 0.115), 0.2), (1.2, f3(0.12, 0.118, 0.115), 0.2), (0.5, f3(0.36, 0.345, 0.31), 0.12), (0.5, f3(0.24, 0.155, 0.115), 0.15)]

if art == 'kies':   # Feldweg: verdichteter Splitt, dazwischen Sand, einzelne größere Steine, etwas trockenes Gras
    er = f3(0.215, 0.178, 0.135); a, b, c = grund(er, 0.2, 0.0042); dicht = st(-0.5, 0.9, a * 0.6 + rausch(0.15, 0.7) * 0.8)
    for r in groessen(30000, 0.0016, 0.0052, 1.6): x, y = ort(); stein(x, y, r, misch(STEINE), 0.2, 0.7, er, 0.88, 6, 0.2)
    for r in np.concatenate([np.sort(groessen(15000, 0.0042, 0.026, 1.5)), groessen(5000, 0.0035, 0.008, 1.0)]):
        x, y = ort()
        if R.random() > 0.30 + 0.70 * dicht[int(y / PX) % N, int(x / PX) % N]: continue
        stein(x, y, r, misch(STEINE), R.uniform(0.2, 0.62), R.uniform(0.5, 0.85), er * 1.05, R.uniform(0.72, 0.9), int(R.integers(5, 9)), R.uniform(0.035, 0.10))
    for _ in range(420): x, y = ort(); faden(bahn(x, y, R.uniform(0.02, 0.075), 3, 0.25), R.uniform(0.0012, 0.0022), misch([(3, f3(0.34, 0.28, 0.17), 0.15), (1, f3(0.17, 0.13, 0.08), 0.2)]))
elif art == 'erde':   # festgetretene Erde: Trockenrisse, Krümel, Steinchen, Wurzelreste, Halme
    er = f3(0.165, 0.122, 0.083); a, b, c = grund(er, 0.24, 0.0048); P = R.uniform(0, T, (330, 2)); d1 = np.full((N, N), 9.0, np.float32); d2 = d1.copy(); w1, w2 = rausch(0.02, 0.12) * 0.006, rausch(0.02, 0.12) * 0.006; gx = (np.arange(N) * PX)[None, :] + w1; gy = (np.arange(N) * PX)[:, None] + w2
    for p in P: dx = np.abs(gx - p[0]); dx = np.minimum(dx, T - dx); dy = np.abs(gy - p[1]); dy = np.minimum(dy, T - dy); d = np.sqrt(dx * dx + dy * dy).astype(np.float32); d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = np.minimum(d, d1)
    wo = st(-0.1, 1.1, rausch(0.25, 1.1) + 0.2 * b); br = 0.0016 + 0.0028 * wo; ris = np.exp(-((d2 - d1) / br) ** 2) * wo; H -= ris * 0.007; C *= (1 - 0.62 * ris)[..., None]; H += (wo * 0.0016 * st(0.0, 0.03, d2 - d1)).astype(np.float32)
    for r in groessen(20000, 0.0012, 0.0055, 1.9): x, y = ort(); k = R.random() < 0.62; stein(x, y, r, er * R.uniform(0.75, 1.3) if k else misch(STEINE), 0.1 if k else 0.3, 0.75, er, 0.95, 6, 0.24)
    for r in np.sort(groessen(720, 0.0055, 0.024, 2.3)): x, y = ort(); stein(x, y, r, misch(STEINE), R.uniform(0.3, 0.66), 0.62, er, 0.85)
    for _ in range(1500): x, y = ort(); faden(bahn(x, y, R.uniform(0.015, 0.085), 3, 0.3), R.uniform(0.0010, 0.0021), misch([(4, f3(0.31, 0.25, 0.15), 0.18), (2, f3(0.13, 0.095, 0.06), 0.2), (1, f3(0.12, 0.14, 0.05), 0.2)]))
    for _ in range(26): x, y = ort(); faden(bahn(x, y, R.uniform(0.05, 0.16), 6, 0.35), R.uniform(0.003, 0.006), misch([(1, f3(0.12, 0.088, 0.062), 0.2)]))
elif art == 'wald':   # Waldboden: Humus, Moos, dichte Lage Fichtennadeln, Buchen- und Eichenblätter, Zweige, Schuppen
    er = f3(0.062, 0.043, 0.028); a, b, c = grund(er, 0.35, 0.007, (0.1, 0.7), 0.0012); mo = st(0.75, 1.5, rausch(0.12, 0.7, 1.4) + 0.35 * a); mh = rausch(0.004, 0.02, 0.1); H += mo * (0.009 + 0.0032 * mh); q = (np.array([0.048, 0.058, 0.017])[None, None] * (1 + 0.42 * mh + 0.2 * b)[..., None].clip(0.25, 2.2)); C[:] = C * (1 - mo[..., None]) + q * mo[..., None]
    NA = [(5, f3(0.150, 0.086, 0.045), 0.22), (4, f3(0.105, 0.072, 0.048), 0.25), (2, f3(0.20, 0.135, 0.075), 0.18), (0.6, f3(0.085, 0.10, 0.035), 0.2)]
    def nadelwurf(n):
        for _ in range(n):
            x, y = ort()
            if R.random() < 0.72 * mo[int(y / PX) % N, int(x / PX) % N]: continue
            faden(bahn(x, y, R.uniform(0.010, 0.021), 2, 0.12), R.uniform(0.0010, 0.0015), misch(NA), R.uniform(0, 0.0012), 0.8, 0.5)
    nadelwurf(26000)
    for _ in range(170): x, y = ort(); faden(bahn(x, y, R.uniform(0.03, 0.24), 7, 0.16), R.uniform(0.0018, 0.0065), misch([(3, f3(0.115, 0.088, 0.068), 0.2), (2, f3(0.175, 0.155, 0.13), 0.15)]), 0, 0.92, 0.35)
    BL = [(5, f3(0.155, 0.090, 0.050), 0.22), (3, f3(0.21, 0.142, 0.080), 0.16), (4, f3(0.098, 0.064, 0.042), 0.2), (0.35, f3(0.27, 0.195, 0.080), 0.12)]
    for i in range(620): x, y = ort(); e = R.random() < 0.3; blatt(x, y, R.uniform(0.045, 0.095), misch(BL), R.uniform(0.5, 0.66), 0.03 if not e else 0, 4 if e else 0, R.uniform(0.08, 0.3), R.uniform(0.55, 0.8), R.uniform(0.2, 0.8))
    nadelwurf(21000)
    for r in groessen(1500, 0.0022, 0.006, 1.6): x, y = ort(); stein(x, y, r, misch([(1, f3(0.13, 0.082, 0.05), 0.25)]), 0.1, 0.45, None, 0.85, 5, 0.2)
    for r in groessen(60, 0.008, 0.026, 2.0): x, y = ort(); stein(x, y, r, misch(STEINE) * 0.7, 0.45, 0.65, er * 1.6, 0.85)
elif art == 'wiese':   # Boden unter der Wiese: dunkle Erde, Filz aus altem Gras, kurze grüne Halme, Klee, Moos
    er = f3(0.088, 0.064, 0.041); a, b, c = grund(er, 0.3, 0.006, (0.1, 0.6)); mh = rausch(0.004, 0.018, 0.1); mo = st(0.9, 1.6, rausch(0.1, 0.5, 1.2)); H += mo * (0.005 + 0.0022 * mh); C[:] = C * (1 - mo[..., None]) + np.array([0.075, 0.092, 0.024])[None, None] * (1 + 0.4 * mh)[..., None].clip(0.3, 2) * mo[..., None]; gr = rausch(0.12, 0.8, 1.2)
    HA = [(5, f3(0.27, 0.215, 0.125), 0.2), (3, f3(0.35, 0.295, 0.185), 0.14), (2, f3(0.16, 0.125, 0.08), 0.2)]; GR = [(5, f3(0.098, 0.128, 0.036), 0.22), (2, f3(0.135, 0.150, 0.050), 0.2), (1.5, f3(0.068, 0.096, 0.028), 0.2)]
    for _ in range(11000): x, y = ort(); faden(bahn(x, y, R.uniform(0.03, 0.12), 4, 0.22), R.uniform(0.0016, 0.0034), misch(HA), 0, 0.85, 0.6, 0.35)
    for r in groessen(130, 0.006, 0.02, 2.2): x, y = ort(); stein(x, y, r, misch(STEINE) * 0.85, 0.5, 0.6, er * 1.5, 0.88)
    for _ in range(16000):
        x, y = ort()
        if R.random() > 0.25 + 0.75 * st(-0.9, 0.7, gr[int(y / PX) % N, int(x / PX) % N]): continue
        l = R.uniform(0.02, 0.075); P = bahn(x, y, l, 4, 0.18); z = np.linspace(0, 1, 5) * l * R.uniform(0.05, 0.35); faden(np.concatenate([P, z[:, None]], 1), R.uniform(0.0018, 0.0036), misch(GR), 0, 0.72, 0.75, 0.3)
    for _ in range(420):   # Klee: drei Blättchen
        x, y = ort()
        if gr[int(y / PX) % N, int(x / PX) % N] < 0.1: continue
        w = R.uniform(0, 6.28); r = R.uniform(0.005, 0.009); f = misch([(1, f3(0.062, 0.105, 0.030), 0.18)]); z0 = float(H[int(y / PX) % N, int(x / PX) % N]) + 0.006
        for k in range(3): ix, X, Y = fenster(x + math.cos(w + k * 2.094) * r, y + math.sin(w + k * 2.094) * r, r * 1.2); q = np.hypot(X, Y) / r; lege(ix, (z0 + 0.0016 * (1 - q * q)).astype(np.float32), q < 1, (f[None, None] * (0.85 + 0.35 * np.exp(-((q - 0.55) / 0.14) ** 2))[..., None]).astype(np.float32), 0.7)
elif art == 'schutt':   # Trümmer: Staub, Putzkrümel, Ziegel- und Betonbrocken, Splitter
    er = f3(0.30, 0.275, 0.235); a, b, c = grund(er, 0.16, 0.0045, (0.1, 0.8)); PU = [(5, f3(0.42, 0.395, 0.345), 0.1), (3, f3(0.31, 0.295, 0.265), 0.14), (3, f3(0.27, 0.115, 0.066), 0.18), (1, f3(0.20, 0.19, 0.18), 0.15)]; dicht = st(-0.6, 1.2, rausch(0.2, 1.0) + 0.3 * a)
    for r in groessen(26000, 0.0014, 0.0055, 1.7): x, y = ort(); stein(x, y, r, misch(PU), 0.1, 0.8, er, 0.93, 5, 0.12)
    for r in np.sort(groessen(5200, 0.0055, 0.052, 2.1)):
        x, y = ort()
        if R.random() > 0.2 + 0.8 * dicht[int(y / PX) % N, int(x / PX) % N]: continue
        stein(x, y, r, misch(PU), R.uniform(0.1, 0.4), R.uniform(0.4, 0.75), er, 0.92, int(R.integers(4, 7)), R.uniform(0.03, 0.08))
    for _ in range(170): x, y = ort(); faden(bahn(x, y, R.uniform(0.02, 0.11), 2, 0.05), R.uniform(0.0025, 0.007), misch([(1, f3(0.25, 0.18, 0.11), 0.25)]), 0, 0.85, 0.7, 0.6)
elif art == 'fels':   # Felswand: geklüftete Platten, Schichtung, Risse, Rinnen, Flechten
    g1, g2 = np.meshgrid(np.arange(N) * PX, np.arange(N) * PX); wx, wy = rausch(0.3, 3.0, 1.4) * 0.16 + rausch(0.03, 0.3, 1.0) * 0.022, rausch(0.3, 3.0, 1.4) * 0.12 + rausch(0.03, 0.3, 1.0) * 0.018; H[:] = rausch(0.5, 6.0, 1.6) * 0.055
    for n, tief, br in [(26, 0.085, 0.030), (120, 0.034, 0.014), (640, 0.011, 0.006)]:   # Klüfte in drei Größen: Zellen flacher als hoch, jede ein wenig gekippt
        P = R.uniform(0, T, (n, 2)); d1 = np.full((N, N), 9.0, np.float32); d2 = d1.copy(); idn = np.zeros((N, N), np.int32)
        for k, p in enumerate(P): dx = np.abs(g1 + wx - p[0]) % T; dx = np.minimum(dx, T - dx) * 0.62; dy = np.abs(g2 + wy - p[1]) % T; dy = np.minimum(dy, T - dy) * 1.25; d = (np.maximum(dx, dy) * 0.55 + np.hypot(dx, dy) * 0.45).astype(np.float32); b_ = d < d1; d2 = np.where(b_, d1, np.minimum(d2, d)); d1 = np.where(b_, d, d1); idn = np.where(b_, k, idn)
        ho = R.uniform(-1, 1, n)[idn]; kx, ky = R.normal(0, 0.55, n)[idn], R.normal(0, 0.55, n)[idn]; px = (g1 - P[idn, 0] + T / 2) % T - T / 2; py = (g2 - P[idn, 1] + T / 2) % T - T / 2; H += (ho * tief + (kx * px + ky * py) * tief * 1.6 - tief * 0.9 * np.exp(-((d2 - d1) / br) ** 2)).astype(np.float32)
    H += rausch(0.02, 0.25, 1.2) * 0.0075 + rausch(0.006, 0.03, 0.4) * 0.0018; sch = np.sin((g2 + wy * 2.2 + rausch(0.8, 6.0) * 0.12) * 6.283 / T * 14); H += (0.006 * sch).astype(np.float32); t = rausch(0.4, 5.0, 1.2); u = rausch(0.03, 0.4, 0.9); v = rausch(0.006, 0.03, 0.3)
    C[:] = np.array([0.235, 0.222, 0.200])[None, None] * (1 + 0.16 * t + 0.13 * u + 0.12 * v + 0.05 * sch)[..., None].clip(0.35, 1.7) * (1 + (0.022 * t[..., None] + 0.018 * rausch(0.2, 2.0)[..., None]) * f3(1, 0.1, -1.1)); fl = st(1.0, 1.7, rausch(0.02, 0.16, 0.9) + 0.45 * rausch(0.3, 2.0)); C[:] = C * (1 - 0.55 * fl[..., None]) + f3(0.31, 0.30, 0.235) * 0.55 * fl[..., None]; os_ = st(0.9, 1.8, rausch(0.15, 1.4, 1.2)); C[:] = C * (1 - 0.5 * os_[..., None]) + f3(0.215, 0.158, 0.108) * 0.5 * os_[..., None]

# Vertiefungen: weniger Licht (nur halb, den Rest macht das Spiel), feuchter und dunkler
ao = np.ones((N, N), np.float32); skal = 14 if art == 'fels' else 1
for s, k in [(1.6, 0.5), (4, 0.55), (11, 0.5), (28, 0.35)]: ao *= 1 - np.clip(k * (weich(H, s) - H) / (s * PX * 1.1), 0, 0.72)
C *= (0.30 + 0.70 * ao)[..., None]; RA = np.clip(RA + 0.05 * (1 - ao), 0.3, 1)
gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * PX); gz = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / (2 * PX); k2 = lambda a: a.reshape(AUS, 2, AUS, 2, *a.shape[2:]).mean((1, 3)); gx, gz, C2, R2, H2 = k2(gx), k2(gz), k2(C), k2(RA), k2(H); staerke = {'kies': 0.85, 'erde': 1.0, 'wald': 0.8, 'wiese': 0.8, 'schutt': 0.8, 'fels': 1.0}[art]
n = np.stack([-gx * staerke, gz * staerke, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)   # Bildzeile 0 ist oben, y der Normalen zeigt nach oben
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - 0.055)
def sichere(name, a):
    im = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=False, float_buffer=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([a[::-1].clip(0, 1), np.ones((*a.shape[:2], 1))], -1).astype(np.float32).ravel()); sc = bpy.context.scene; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 91; im.filepath_raw = os.path.join(ziel, name + '.jpg'); im.file_format = 'JPEG'; im.save()
os.makedirs(ziel, exist_ok=True); sichere(art + '_diff', srgb(C2)); sichere(art + '_nor', n * 0.5 + 0.5); sichere(art + '_rough', np.repeat(R2[..., None], 3, -1))
L = np.array([0.55, 0.45, 0.70]); L /= np.linalg.norm(L); sichere(art + '_schau', srgb(C2 * (2.6 * np.clip(n @ L, 0, 1) + 0.55)[..., None]))
print('fertig', art, 'Mittel', C2.mean((0, 1)).round(3), 'Höhe', float(H2.min()), float(H2.max()), 'Neigung', float(np.abs(gx).mean()))
