"""Kachelbare Bodenbilder aus einzelnen Dingen: Jeder Stein, jede Nadel, jedes Blatt und jeder Halm wird mit Form, Lage und Farbe in ein Höhenfeld gelegt (das Höchste liegt oben).
Farbe, Normale und Rauheit kommen aus demselben Feld, deshalb passen Schatten, Fugen und Farben zusammen. Nur numpy, Blender liefert Python und speichert die Bilder.
bash tools/blender/rechne.sh boden.py <kies|erde|wald|wiese|schutt|fels|jute|ziegel|bruchstein|schotter|backstein|lack> <Zielordner> [Bildpunkte=1024]     (gerechnet wird in doppelter Auflösung)"""
import bpy, sys, os, math, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; art, ziel = A[0], A[1]; AUS = int(A[2]) if len(A) > 2 else 1024; N = AUS * 2
T = {'kies': 2.0, 'erde': 2.4, 'wald': 2.2, 'wiese': 2.0, 'schutt': 2.4, 'fels': 6.0, 'jute': 0.6, 'ziegel': 2.64, 'bruchstein': 2.6, 'schotter': 1.6, 'backstein': 3.0, 'lack': 2.4}[art]   # Kantenlänge der Kachel in m (wie SIZE in src/world/surface.js)
R = np.random.default_rng({'kies': 3, 'erde': 8, 'wald': 21, 'wiese': 34, 'schutt': 55, 'fels': 89, 'jute': 144, 'ziegel': 233, 'bruchstein': 377, 'schotter': 610, 'backstein': 987, 'lack': 1597}[art]); PX = T / N   # m je Bildpunkt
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

elif art == 'jute':   # Sackleinen: grob gewebte Fäden, jeder etwas anders dick und gefärbt, lose Fasern, alte Flecken
    n = 240; g1, g2 = np.meshgrid(np.arange(N) * PX, np.arange(N) * PX); u = (g1 + rausch(0.02, 0.3) * 0.0009) / T * n; v = (g2 + rausch(0.02, 0.3) * 0.0009) / T * n; i, j = np.floor(u).astype(int) % n, np.floor(v).astype(int) % n; fu, fv = u - np.floor(u) - 0.5, v - np.floor(v) - 0.5; oben = ((i + j) % 2 == 0) * 2.0 - 1
    fein = rausch(0.0008, 0.004, 0.3); lang = [weich(R.normal(size=(N, N)).astype(np.float32), 1.0) for _ in (0, 1)]; f1 = np.roll(np.fft.irfft2(np.fft.rfft2(R.normal(size=(N, N))) * np.exp(-2 * math.pi ** 2 * (0.7 * fx ** 2 + 90 * fy ** 2)), s=(N, N)), 0); f2 = np.fft.irfft2(np.fft.rfft2(R.normal(size=(N, N))) * np.exp(-2 * math.pi ** 2 * (90 * fx ** 2 + 0.7 * fy ** 2)), s=(N, N)); f1 /= f1.std(); f2 /= f2.std()
    def lage(q, k, welle, s):   # q: quer zum Faden, k: Nummer des Fadens
        w = R.uniform(0.62, 1.04, n)[k] * (1 + 0.10 * rausch(0.006, 0.05)); m = R.uniform(-0.09, 0.09, n)[k]; h = 1 - ((q - m) / (w * 0.5)) ** 2; ton = R.normal(1, 0.17, n)[k]; return np.where(h > 0, 0.00052 * np.sqrt(np.clip(h, 0, 1)) + 0.00030 * welle * s, -9), ton, h
    h1, t1, e1 = lage(fu, i, np.cos(fv * math.pi), oben); h2, t2, e2 = lage(fv, j, np.cos(fu * math.pi), -oben); k = h1 > h2; h = np.maximum(h1, h2); loch = h < -1; H[:] = np.where(loch, -0.0009, h + 0.00005 * np.where(k, f1, f2)); fl = rausch(0.05, 0.6, 1.2); fk = rausch(0.012, 0.09, 0.8)
    ton = np.where(k, t1 * (1 + 0.10 * f1), t2 * (1 + 0.10 * f2)) * (1 + 0.10 * fl + 0.05 * fk); C[:] = (np.array([0.300, 0.232, 0.142])[None, None] * ton[..., None] * (1 + 0.035 * fl[..., None] * f3(0.4, 0, -1.4))).clip(0.02, 0.6); C[loch] = f3(0.055, 0.040, 0.025); RA[:] = 0.93
    for _ in range(5200): x, y = ort(); faden(bahn(x, y, R.uniform(0.004, 0.016), 4, 0.5), R.uniform(0.00030, 0.00045), misch([(1, f3(0.37, 0.30, 0.19), 0.15)]), 0.0002, 0.9, 0.7)

elif art == 'ziegel':   # Dach aus S-Pfannen: jede einzeln aufgelegt, eigener Brand, die untere Kante liegt auf der Pfanne darunter; Ruß, Flechten, Moos in den Rinnen. Bild oben = zum First
    SP, RE = 12, 8; cw, rh = T / SP, T / RE; g1, g2 = np.meshgrid(np.arange(N) * PX, np.arange(N) * PX); alt_ = rausch(0.5, 2.6, 1.2); fl = rausch(0.05, 0.5, 1.0); fk = rausch(0.006, 0.05, 0.5); korn = rausch(0.002, 0.008, 0.1); H[:] = -0.05; C[:] = f3(0.05, 0.035, 0.026)
    TON = [(5, f3(0.285, 0.128, 0.070), 0.12), (4.2, f3(0.225, 0.096, 0.054), 0.14), (1.8, f3(0.35, 0.190, 0.108), 0.1), (2.0, f3(0.150, 0.086, 0.060), 0.14), (1.6, f3(0.235, 0.180, 0.135), 0.1)]
    for r in range(RE):
        for c in range(SP):
            mx, my = (c + 0.5) * cw + R.normal(0, 0.0022), T - (r + 0.5) * rh; dreh, schub, dh, kipp = R.normal(0, 0.009), R.normal(0, 0.006) - (0.035 if R.random() < 0.02 else 0), R.normal(0, 0.0022), R.normal(0, 0.012); ix, X, Y = fenster(mx, my, rh * 0.72)
            u = (X - Y * dreh) / cw + 0.5; d = (-Y - X * dreh) / rh + 0.5 - schub / rh; ma = (u > -0.012) & (u < 1.02) & (d > -0.10) & (d < 1.16); ecke = np.minimum(np.minimum(u + 0.012, 1.02 - u) * cw, (d + 0.10) * rh); pr = 0.021 * np.cos((u - 0.3) * 6.2832) + 0.012 * np.cos((u - 0.3) * 12.5664)
            k = [f.take(ix[0].ravel(), 0).take(ix[1].ravel(), 1) for f in (alt_, fl, fk, korn)]; h = pr + 0.030 - 0.026 * np.clip(d + 0.1, 0, 1.3) + dh + kipp * (u - 0.5) * cw * 4 - 0.004 * np.exp(-(ecke / 0.004)) + 0.0004 * k[2] + 0.00012 * k[3]
            q = R.random(); farbe = misch(TON) * (1 - 0.16 * np.clip(alt_[int(my / PX) % N, int(mx / PX) % N], -1, 1.4)); g = np.asarray(farbe)[None, None] * (1 + 0.10 * k[2] + 0.05 * k[3] + 0.07 * k[1])[..., None] * (1 - 0.30 * st(0.55, 1.05, d) - 0.10 * R.random() * st(0.35, 0.0, d))[..., None]
            if q < 0.22: br_ = st(0.2, 1.1, k[1] + 0.6 * R.normal()); g = g * (1 - br_[..., None]) + g * f3(0.52, 0.50, 0.56) * br_[..., None]   # Brandflecken
            rinne = np.exp(-(((u - 0.82) % 1.0 - 0.0) / 0.16) ** 2) + np.exp(-(((u - 0.82) % 1.0 - 1.0) / 0.16) ** 2); lege(ix, h.astype(np.float32), ma, g.astype(np.float32), 0.88)
    d_ = ((T - g2) % rh) / rh; u_ = (g1 % cw) / cw; russ = st(0.1, 1.7, 0.7 * alt_ + 0.5 * fl + 0.25 * fk); C *= (1 - 0.40 * russ)[..., None]; C[:] = C * (1 - 0.12 * russ[..., None]) + f3(0.075, 0.066, 0.052) * 0.12 * russ[..., None]
    fe = st(1.75, 2.5, rausch(0.012, 0.05, 1.0) + 0.75 * rausch(0.3, 1.5) + 0.2 * korn); C[:] = C * (1 - 0.5 * fe[..., None]) + f3(0.235, 0.225, 0.150) * 0.5 * fe[..., None]; H += (fe * 0.0006).astype(np.float32)   # Flechten
    ri = np.exp(-((u_ - 0.82) / 0.13) ** 2); mo = st(1.0, 1.7, 1.1 * ri + 0.5 * np.exp(-((d_ - 0.93) / 0.07) ** 2) + 0.55 * rausch(0.3, 1.6) + 0.4 * rausch(0.01, 0.05)); C[:] = C * (1 - mo[..., None]) + f3(0.062, 0.070, 0.026) * (1 + 0.4 * fk[..., None]).clip(0.3, 2) * mo[..., None]; H += (mo * (0.0035 + 0.001 * fk)).astype(np.float32); RA[:] = 0.88 + 0.08 * mo
elif art == 'bruchstein':   # Mauer aus behauenen Bruchsteinen in unregelmäßigen Schichten, Kalkmörtel, Flechten und Regenspuren
    g1, g2 = np.meshgrid(np.arange(N) * PX, np.arange(N) * PX); wx, wy = rausch(0.05, 0.4, 1.2) * 0.0065 + rausch(0.012, 0.05, 0.6) * 0.0018, rausch(0.05, 0.4, 1.2) * 0.0065 + rausch(0.012, 0.05, 0.6) * 0.0018; fl = rausch(0.05, 0.6, 1.0); fk = rausch(0.01, 0.06, 0.6); korn = rausch(0.0022, 0.01, 0.2); rauh = rausch(0.02, 0.16, 1.0)
    H[:] = -0.016 + 0.0016 * rausch(0.02, 0.2) + 0.0012 * rausch(0.004, 0.02, 0.2); C[:] = np.array([0.335, 0.300, 0.245])[None, None] * (1 + 0.09 * fl + 0.10 * fk + 0.13 * korn)[..., None].clip(0.4, 1.6); RA[:] = 0.95
    KALK = [(5, f3(0.335, 0.298, 0.235), 0.11), (4, f3(0.285, 0.258, 0.212), 0.12), (2.2, f3(0.375, 0.345, 0.290), 0.08), (2, f3(0.240, 0.215, 0.178), 0.12), (1.2, f3(0.300, 0.240, 0.168), 0.1), (0.7, f3(0.215, 0.200, 0.175), 0.1)]
    hoehen = R.uniform(0.13, 0.27, 40); k = 1
    while hoehen[:k].sum() < T - 0.12: k += 1
    hoehen = hoehen[:k] * T / hoehen[:k].sum(); y0 = 0.0; TEILE = []
    for hh in hoehen:
        x0 = R.uniform(0, 0.4); L_ = []; s = 0.0
        while s < T - 0.14: w = min(hh * R.uniform(0.75, 2.5), 0.56); L_.append(w); s += w
        L_ = np.array(L_) * T / sum(L_)
        for w in L_:
            if hh > 0.19 and R.random() < 0.24: z = R.uniform(0.4, 0.6) * hh; TEILE += [(x0, y0, w, z), (x0, y0 + z, w, hh - z)]   # zwei flache Steine übereinander
            else: TEILE.append((x0, y0, w, hh))
            x0 += w
        y0 += hh
    for (x, y, w, h_) in TEILE:
        fu = R.uniform(0.005, 0.011); mx, my = x + w / 2, y + h_ / 2; ix, X, Y = fenster(mx, my, max(w, h_) * 0.5 + 0.03); a, b = ix[0].ravel(), ix[1].ravel(); hol = lambda f: f.take(a, 0).take(b, 1); X = X + hol(wx); Y = Y + hol(wy); schr = R.normal(0, 0.03, 4); hx, hy = w / 2 - fu, h_ / 2 - fu; r = min(hx, hy) * R.uniform(0.18, 0.5)
        qx = np.abs(X) - hx * (1 + np.where(X > 0, schr[0], schr[1]) * Y / h_ * 2) + r; qy = np.abs(Y) - hy * (1 + np.where(Y > 0, schr[2], schr[3]) * X / w * 2) + r; sd = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r; inn = np.clip(-sd / 0.03, 0, 1); kante = np.sqrt(1 - (1 - inn) ** 2); vor = R.uniform(-0.004, 0.009); nx, ny = R.normal(0, 0.03, 2)
        h = -0.018 + kante * (0.022 + vor) + (nx * X + ny * Y) * inn + inn * 0.0030 * hol(rauh) + 0.0007 * hol(fk) * inn + 0.00035 * hol(korn); f = misch(KALK); c = np.asarray(f)[None, None] * (1 + 0.08 * hol(fl) + 0.09 * hol(fk) + 0.07 * hol(korn) + 0.05 * hol(rauh))[..., None].clip(0.4, 1.6) * (0.80 + 0.20 * inn[..., None]); lege(ix, h.astype(np.float32), sd < 0, c.astype(np.float32), 0.9)
    ver = st(0.5, 1.5, rausch(0.2, 1.2) + 0.3 * fk) * 0.8; mh = -0.004 + 0.0022 * rausch(0.01, 0.09); ueber = (ver > 0.25) & (mh > H); H[ueber] = mh[ueber]; C[ueber] = (np.array([0.35, 0.318, 0.262])[None, None] * (1 + 0.10 * fk + 0.12 * korn)[..., None])[ueber].clip(0.05, 0.6)   # stellenweise ist der Mörtel über die Kanten verstrichen
    fe = st(1.05, 1.7, rausch(0.015, 0.09, 0.6) + 0.5 * rausch(0.3, 1.8)); C[:] = C * (1 - 0.5 * fe[..., None]) + f3(0.20, 0.195, 0.165) * 0.5 * fe[..., None]; gelb = st(1.5, 2.1, rausch(0.012, 0.05, 0.4) + 0.4 * rausch(0.3, 1.5)); C[:] = C * (1 - 0.6 * gelb[..., None]) + f3(0.36, 0.27, 0.10) * 0.6 * gelb[..., None]
    lauf = np.fft.irfft2(np.fft.rfft2(R.normal(size=(N, N))) * np.exp(-2 * math.pi ** 2 * (60 * fx ** 2 * 400 + 220 * fy ** 2)), s=(N, N)); lauf /= lauf.std(); C *= (1 - 0.16 * st(0.4, 2.0, lauf))[..., None]

elif art == 'schotter':   # Gleisbett: gebrochener Granit und Basalt, 3 bis 7 cm, vom Bremsstaub braun
    H[:] = -0.03 + 0.004 * rausch(0.03, 0.2); C[:] = f3(0.060, 0.050, 0.042); staub = f3(0.150, 0.108, 0.078); GR = [(5, f3(0.235, 0.225, 0.215), 0.16), (3.5, f3(0.300, 0.288, 0.270), 0.12), (3, f3(0.165, 0.160, 0.158), 0.16), (2, f3(0.225, 0.180, 0.150), 0.14), (1.2, f3(0.110, 0.110, 0.115), 0.15), (0.6, f3(0.390, 0.375, 0.350), 0.08)]
    for anz, a, b, vs in [(1500, 0.013, 0.024, 0.15), (1250, 0.018, 0.033, 0.10), (700, 0.022, 0.036, 0.02)]:
        for rr in groessen(anz, a, b, 1.4): x, y = ort(); stein(x, y, rr, misch(GR), versenkt=vs, flach=0.95, staub=staub * R.uniform(0.7, 1.2), rau=0.88, ecken=7, rund=0.05)
    fk = rausch(0.002, 0.012, 0.3); C *= (1 + 0.10 * fk + 0.05 * rausch(0.0016, 0.004, 0.0))[..., None].clip(0.5, 1.5); H += 0.00035 * fk; ro = st(-0.6, 1.8, rausch(0.25, 1.4)); C[:] = C * (1 - 0.42 * ro[..., None]) + C.mean(-1, keepdims=True) * f3(1.32, 0.94, 0.70) * 0.42 * ro[..., None]
elif art == 'backstein':   # Backsteinwand im Kreuzverband: 12 Läufer × 36 Schichten, abwechselnd eine Schicht Köpfe. Jeder Stein einzeln; die Fugen liegen genau auf dem Raster, damit das Spiel Steine beliebig vertauschen kann
    g1, g2 = np.meshgrid(np.arange(N) * PX, np.arange(N) * PX); fl = rausch(0.06, 0.6, 1.0); fk = rausch(0.008, 0.05, 0.5); korn = rausch(0.0024, 0.009, 0.1); w1, w2 = rausch(0.008, 0.06, 0.8), rausch(0.008, 0.06, 0.8); falte = np.fft.irfft2(np.fft.rfft2(R.normal(size=(N, N))) * np.exp(-2 * math.pi ** 2 * (18 * fy ** 2 + 5 * fx ** 2) * 9), s=(N, N)); falte = (falte / falte.std()).astype(np.float32)
    H[:] = -0.0055 + 0.0014 * rausch(0.015, 0.2) + 0.0007 * korn - 0.004 * st(0.9, 1.9, rausch(0.05, 0.5)); C[:] = f3(0.345, 0.318, 0.270) * (1 + 0.08 * fl + 0.07 * fk + 0.13 * korn)[..., None].clip(0.4, 1.6); RA[:] = 0.96; sh = T / 36; fu = 0.0052
    ROT = [(5, f3(0.255, 0.098, 0.060), 0.10), (4, f3(0.215, 0.080, 0.050), 0.11), (3, f3(0.300, 0.132, 0.078), 0.09), (2, f3(0.165, 0.066, 0.046), 0.12), (1.3, f3(0.335, 0.175, 0.105), 0.08), (1.0, f3(0.100, 0.058, 0.052), 0.12)]
    for z in range(36):
        kopf = z % 2; w = T / (24 if kopf else 12); o = 0.5 * w if kopf else (z % 4) * 0.25 * w
        for i in range(24 if kopf else 12):
            mx, my = (i + 0.5) * w + o + R.normal(0, 0.0009), T - (z + 0.5) * sh + R.normal(0, 0.0007); hx, hy = w / 2 - fu + R.normal(0, 0.0007), sh / 2 - fu + R.normal(0, 0.0005); ix, X, Y = fenster(mx, my, w / 2 + 0.006); a, b = ix[0].ravel(), ix[1].ravel(); hol = lambda f: f.take(a, 0).take(b, 1); d = R.normal(0, 0.005); U, V = X + Y * d + 0.0009 * hol(w1), Y - X * d + 0.0009 * hol(w2); rr = R.uniform(0.0025, 0.007)
            qx, qy = np.abs(U) - hx + rr, np.abs(V) - hy + rr; sd = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rr
            for _ in range(R.poisson(0.9)): kx, ky = (hx * R.choice([-1, 1]), R.uniform(-hy, hy)) if R.random() < 0.4 else (R.uniform(-hx, hx), hy * R.choice([-1, 1])); sd = np.maximum(sd, R.uniform(0.003, 0.012) + 0.002 * hol(fk) - np.hypot(U - kx, (V - ky) * R.uniform(0.8, 1.5)))   # abgestoßene Kanten
            inn = np.clip(-sd / 0.006, 0, 1); vor = R.normal(0, 0.0011); nx, ny = R.normal(0, 0.010, 2); h = -0.0045 + np.sqrt(1 - (1 - inn) ** 2) * 0.0050 + vor + nx * X + ny * Y + (0.00055 * hol(falte) * R.uniform(0.3, 1.3) + 0.00030 * hol(fk) + 0.00016 * hol(korn)) * inn - 0.0016 * st(1.7, 2.4, hol(fk) + 0.3 * hol(korn)) * R.uniform(0, 1.2)
            f = misch(ROT); c = np.asarray(f)[None, None] * (1 + 0.07 * hol(fl) + 0.06 * hol(fk) + 0.08 * hol(korn) + 0.05 * hol(falte))[..., None].clip(0.4, 1.7) * (0.86 + 0.14 * inn[..., None])
            if R.random() < 0.3: e = np.clip(R.uniform(0.4, 0.9) - np.abs(U / hx - R.choice([-1, 1])) + 0.15 * hol(fk), 0, 1)[..., None]; c = c * (1 - e * 0.6) + c * f3(0.45, 0.50, 0.62) * e * 0.6   # beim Brand geschmaucht
            lege(ix, h.astype(np.float32), sd < 0, c.astype(np.float32), 0.88)
    au = st(0.9, 3.4, rausch(0.03, 0.25, 1.0) + 0.9 * rausch(0.4, 2.0) + 0.35 * korn); C[:] = C * (1 - 0.34 * au[..., None]) + f3(0.40, 0.375, 0.335) * 0.34 * au[..., None]; sm = st(1.3, 3.2, rausch(0.008, 0.05, 0.6) + 0.7 * rausch(0.3, 1.5) + 0.3 * korn) * (H < 0.0008); C[:] = C * (1 - 0.42 * sm[..., None]) + f3(0.33, 0.30, 0.255) * 0.42 * sm[..., None]   # Salzausblühungen; Mörtelschleier
    lauf = np.fft.irfft2(np.fft.rfft2(R.normal(size=(N, N))) * np.exp(-2 * math.pi ** 2 * (60 * fx ** 2 * 400 + 220 * fy ** 2)), s=(N, N)); lauf /= lauf.std(); C *= (1 - 0.14 * st(0.3, 2.0, lauf))[..., None]
elif art == 'lack':   # lackierter Stahl. Farbe: wo die Maske 0 ist, rot = Faktor für die Lackfarbe, 1 − grün/rot = Rostfahne, 1 − blau/rot = Schmutz (so bleibt die Fläche neutral grau und färbt beim Glätten nicht ab); sonst die echte Farbe von Rost, Grundierung oder blankem Blech. Maske: je höher, desto früher ist die Stelle beschädigt – das Spiel wählt die Schwelle
    g1, g2 = np.meshgrid(np.arange(N) * PX, np.arange(N) * PX); MA = np.zeros((N, N), np.float32); LA = np.zeros((N, N), np.float32); gr = rausch(0.4, 2.4, 1.2); mi = rausch(0.05, 0.5, 0.9); fk = rausch(0.006, 0.05, 0.6); korn = rausch(0.0024, 0.008, 0.1); w1, w2 = rausch(0.006, 0.05, 0.7), rausch(0.006, 0.05, 0.7)
    streif = lambda a, b: (lambda q: (q / q.std()).astype(np.float32))(np.fft.irfft2(np.fft.rfft2(R.normal(size=(N, N))) * np.exp(-2 * math.pi ** 2 * (a * a * fy ** 2 + b * b * fx ** 2)), s=(N, N))); s1, s2 = streif(5, 160), streif(1.6, 420)
    f = 0.86 + 0.030 * gr + 0.016 * mi + 0.008 * fk - 0.050 * st(0.4, 2.2, s1) - 0.018 * st(0.5, 2.5, s2); C[:] = f[..., None] * (1 + 0.012 * gr[..., None] * f3(0.6, 0.2, -1.0)); H[:] = 0.00003 * rausch(0.005, 0.014, 0.2); RA[:] = 0.46 + 0.05 * mi + 0.05 * st(0.3, 2, s1)
    ROST = [f3(0.115, 0.050, 0.027), f3(0.195, 0.085, 0.038), f3(0.300, 0.140, 0.058)]; rn = st(-1.6, 1.6, fk + 0.6 * korn + 0.3 * mi)[..., None]; rost = np.where(rn < 0.5, ROST[0] * (1 - rn * 2) + ROST[1] * rn * 2, ROST[1] * (2 - rn * 2) + ROST[2] * (rn * 2 - 1)).astype(np.float32) * (1 + 0.16 * korn[..., None])
    def setze(ix, m, farbe, h, ra):
        k = m > MA[ix]; MA[ix] = np.where(k, m, MA[ix]); C[ix] = np.where(k[..., None], farbe, C[ix]); H[ix] = np.where(k, h, H[ix]); RA[ix] = np.where(k, ra, RA[ix])
    FL = [(R.uniform(0, T), R.uniform(0, T), rr) for rr in groessen(620, 0.0022, 0.075, 1.55)]
    for _ in range(16):   # Rostnester: viele kleine Stellen um eine größere
        cx, cy = ort(); gr_ = R.uniform(0.02, 0.10); FL += [(cx + R.normal(0, gr_ * 1.5), cy + R.normal(0, gr_), rr) for rr in groessen(int(R.integers(14, 60)), 0.002, gr_ * 0.34, 1.3)]
    FL.sort(key=lambda q: -q[2])
    for (x, y, rr) in FL:   # Rostfahnen unter den größeren Stellen: mehrere dünne Fäden, nach unten auslaufend
        if rr < 0.007 or R.random() < 0.2: continue
        for _ in range(1 + R.poisson(1.3 + rr * 40)):
            la = min(R.uniform(0.05, 0.22) + rr * R.uniform(4, 18), 0.95); br = R.uniform(0.0035, 0.007) + rr * R.uniform(0.05, 0.35); ix, X, Y = fenster(x + R.normal(0, rr * 0.5), y + la / 2, la / 2 + br * 2); a, b = ix[0].ravel(), ix[1].ravel(); hol = lambda f: f.take(a, 0).take(b, 1); t_ = np.clip((Y + la / 2) / la, 0, 1)
            q = np.abs(X + 0.0025 * hol(mi) * t_) / (br * (1.15 - 0.5 * t_)); m = np.exp(-q * q * 1.6) * (1 - t_) ** 1.3 * st(0, 0.04, t_) * (0.78 + 0.22 * np.clip(hol(s2), -1.5, 1.5)) * R.uniform(0.35, 1.0); LA[ix] = np.maximum(LA[ix], np.clip(m, 0, 1).astype(np.float32))
    for (x, y, rr) in FL:   # Abplatzer: gezackter Rand, Reste der Grundierung, innen Rostnarben
        pr = R.uniform(0.30, 1.0) if rr < 0.02 else R.uniform(0.30, 0.9); ix, X, Y = fenster(x, y, rr * 1.7 + 0.004); a, b = ix[0].ravel(), ix[1].ravel(); hol = lambda f: f.take(a, 0).take(b, 1); s_ = min(1, rr / 0.02); w = R.uniform(0, 6.283); cs, sn = math.cos(w), math.sin(w); U = X + 0.45 * rr * hol(w1); V = Y + 0.45 * rr * hol(w2); d = np.hypot(U * cs + V * sn, (V * cs - U * sn) * R.uniform(1, 1.9)) / rr; m = np.where(d < 1, 0.34 + (pr - 0.30) * 0.94 * (0.55 + 0.45 * (1 - d)), 0); tief = np.clip((1 - d) * 4, 0, 1)
        g = f3(0.40, 0.385, 0.36) if R.random() < 0.45 else f3(0.265, 0.110, 0.080); k = st(0.80, 0.93, d)[..., None]; setze(ix, m.astype(np.float32), hol(rost) * (1 - k) + g * k, (-0.00035 * tief + 0.00045 * tief * np.maximum(hol(fk), 0) + 0.00015 * hol(korn) * tief), 0.92 - 0.25 * k[..., 0])
    for l in groessen(230, 0.02, 0.9, 1.3):   # Kratzer: gerade, oft mehrere nebeneinander; blankes Blech oder schon angerostet
        x, y = ort(); w = R.normal(0, 0.35) + (math.pi / 2 if R.random() < 0.35 else 0); pr = R.uniform(0.35, 0.98); hell = R.random() < 0.6; kr = R.normal(0, 0.5)
        for _ in range(1 + R.poisson(0.7)):
            x2, y2 = x + R.normal(0, 0.012), y + R.normal(0, 0.012); n_ = max(8, int(l / PX)); s_ = np.linspace(0, 1, n_); xs, ys = x2 + math.cos(w) * l * s_ - math.sin(w) * kr * l * 0.05 * s_ * s_, y2 + math.sin(w) * l * s_ + math.cos(w) * kr * l * 0.05 * s_ * s_; dr = np.sin(s_ * math.pi) ** 0.4 * (0.55 + 0.45 * np.abs(np.sin(s_ * R.uniform(5, 40) + w))); ii, jj = np.floor(ys / PX).astype(int) % N, np.floor(xs / PX).astype(int) % N; ma = (pr * dr).astype(np.float32); k = ma > np.maximum(MA[ii, jj], 0.22); ii, jj, ma = ii[k], jj[k], ma[k]; MA[ii, jj] = ma; H[ii, jj] = -0.0002; C[ii, jj] = (f3(0.46, 0.455, 0.44) if hell else f3(0.22, 0.105, 0.055)) * (1 + 0.15 * korn[ii, jj])[:, None]; RA[ii, jj] = 0.5 if hell else 0.85
    frei = MA < 0.31; C[frei] = np.stack([f, f * (1 - 0.7 * LA), f * (1 - 0.4 * st(0.6, 2.2, 0.7 * mi + 0.5 * s1 + 0.3 * fk))], -1)[frei]

# Vertiefungen: weniger Licht (nur halb, den Rest macht das Spiel), feuchter und dunkler
ao = np.ones((N, N), np.float32); skal = 14 if art == 'fels' else 1
for s, k in [(1.6, 0.5), (4, 0.55), (11, 0.5), (28, 0.35)]: ao *= 1 - np.clip(k * (weich(H, s) - H) / (s * PX * 1.1), 0, 0.72)
C *= (0.30 + 0.70 * ao)[..., None] if art != 'lack' else 1; RA = np.clip(RA + 0.05 * (1 - ao), 0.3, 1)
gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * PX); gz = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / (2 * PX); k2 = lambda a: a.reshape(AUS, 2, AUS, 2, *a.shape[2:]).mean((1, 3)); gx, gz, C2, R2, H2 = k2(gx), k2(gz), k2(C), k2(RA), k2(H); staerke = {'kies': 0.85, 'erde': 1.0, 'wald': 0.8, 'wiese': 0.8, 'schutt': 0.8, 'fels': 1.0, 'jute': 0.8, 'ziegel': 0.9, 'bruchstein': 1.0, 'schotter': 0.75, 'backstein': 1.0, 'lack': 1.0}[art]
n = np.stack([-gx * staerke, gz * staerke, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)   # Bildzeile 0 ist oben, y der Normalen zeigt nach oben
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - 0.055)
def sichere(name, a):
    im = bpy.data.images.new(name, a.shape[1], a.shape[0], alpha=False, float_buffer=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([a[::-1].clip(0, 1), np.ones((*a.shape[:2], 1))], -1).astype(np.float32).ravel()); sc = bpy.context.scene; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 91; im.filepath_raw = os.path.join(ziel, name + '.jpg'); im.file_format = 'JPEG'; im.save()
os.makedirs(ziel, exist_ok=True); sichere(art + '_diff', srgb(C2)); sichere(art + '_nor', n * 0.5 + 0.5); sichere(art + '_rough', np.repeat(R2[..., None], 3, -1))
if art == 'lack': M2 = k2(MA); sichere('lack_mask', np.repeat(M2[..., None], 3, -1)); d_ = st(0.44, 0.52, M2)[..., None]; fr_ = 1 - st(0.12, 0.30, M2)[..., None]; fa_ = (1 - C2[..., 1:2] / C2[..., :1].clip(0.05)).clip(0, 1) / 0.7 * fr_ * 0.75; la_ = (0.86 * (1 - fr_) + C2[..., :1] * fr_) * (1 - (1 - C2[..., 2:3] / C2[..., :1].clip(0.05)).clip(0, 1) * fr_) * f3(0.12, 0.22, 0.34); C2 = (la_ * (1 - fa_) + f3(0.17, 0.085, 0.042) * fa_) * (1 - d_) + C2 * d_; print('Schaden', [float((M2 > s).mean().round(4)) for s in (0.2, 0.4, 0.6, 0.8)])
L = np.array([0.55, 0.45, 0.70]); L /= np.linalg.norm(L); sichere(art + '_schau', srgb(C2 * (2.6 * np.clip(n @ L, 0, 1) + 0.55)[..., None]))
print('fertig', art, 'Mittel', C2.mean((0, 1)).round(3), 'Höhe', float(H2.min()), float(H2.max()), 'Neigung', float(np.abs(gx).mean()))
