"""Blutbilder berechnen (ohne Fotovorlage): Spritzer-Bildfolge und Fleckenatlas.
Aufruf: PY=/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13; nice -n 15 $PY tools/blut/blut.py spritzer|flecken <aus.pgm-Stamm>
Ausgabe: <stamm>_r.pgm (Dicke), <stamm>_g.pgm (Licht/Relief), <stamm>_a.pgm (Deckung); tools/blut/pack.sh macht daraus WebP.

Spritzer: Beim Austritt reißt Blut in dünne Häute und Fäden auf; die Fäden dehnen sich und zerfallen in Perlen (Rayleigh-Plateau). Jeder Faden ist hier eine Kette von Punkten
mit eigener Geschwindigkeit längs der Kette; die Einschnürungen wachsen mit der Zeit, bis nur noch Tropfen übrig sind. Dazu feiner Nebel, den die Luft schnell bremst."""
import sys
import numpy as np
rng = np.random.default_rng(4711)

def pgm(name, a):
    a = np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
    with open(name, 'wb') as f: f.write(b'P5\n%d %d\n255\n' % (a.shape[1], a.shape[0])); f.write(a.tobytes())

def weich(a, s):
    n, m = a.shape; fy = np.fft.fftfreq(n)[:, None]; fx = np.fft.rfftfreq(m)[None, :]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * np.pi ** 2 * s * s * (fx * fx + fy * fy)), s=a.shape)

def rausch1(n, k):
    """weiche Zufallskurve der Länge n mit k Stützstellen"""
    y = rng.normal(size=k + 3); x = np.linspace(0, k, n); i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f); return y[i] * (1 - f) + y[i + 1] * f

def spritzer(stamm):
    Z, SS = 256, 2; N = Z * SS; R = np.zeros((8 * Z, 8 * Z)); A = R.copy(); L = R.copy(); BILDER = 32
    for art in (0, 1):   # 0 = von der Seite (Austritt links, Flug nach rechts), 1 = entlang der Schussbahn gesehen
        F = []
        for i in range(620 if art == 0 else 520):
            n = int(rng.integers(24, 70)); s = np.linspace(0, 1, n); v0 = min(1.2, float(np.exp(rng.normal(-0.25, 0.62))))
            if art == 0:
                a = rng.normal(0, 0.27) * (0.55 + 0.6 / (0.5 + v0)); d = np.array([np.cos(a), np.sin(a)])
            else:
                a = rng.uniform(0, 2 * np.pi); d = np.array([np.cos(a), np.sin(a)]) * (0.06 + abs(rng.normal(0.30, 0.30)))
            q = np.array([-d[1], d[0]]); st = 1 - rng.uniform(0.06, 0.42) * (1 - s)
            v = d[None] * (v0 * st)[:, None] + q[None] * (rausch1(n, 2) * 0.022 * v0)[:, None]
            w = np.exp(rng.normal(np.log(0.95), 0.62)) * (0.4 + 0.6 * np.sin(np.pi * np.clip(s, 0.03, 1))) * (1 if art == 0 else 0.9)
            k = int(rng.integers(2, 9)); F.append((v, w, np.clip(rausch1(n, k) * 0.8 + 0.35 * rausch1(n, k * 2 + 1), -1.6, 1.6), rng.uniform(0.0, 0.16), rng.uniform(1.2, 3.4)))
        M = 42000; mv = np.exp(rng.normal(-0.05, 0.7, M)); ma = rng.normal(0, 0.36, M) if art == 0 else rng.uniform(0, 2 * np.pi, M); mr = 1 if art == 0 else np.abs(rng.normal(0.4, 0.26, M))
        mv = np.stack([np.cos(ma) * mv * mr, np.sin(ma) * mv * mr], 1); mg = np.exp(rng.normal(-1.5, 0.85, M)); mdr = rng.uniform(2.5, 9, M)
        for b in range(BILDER):
            t = (b + 0.6) / BILDER; H = np.zeros((N, N)); ox, oy = (0.05 if art == 0 else 0.5), 0.5
            def punkte(p, g):
                x = (ox + p[:, 0]) * N; y = (oy + p[:, 1]) * N; i = np.floor(x).astype(int); j = np.floor(y).astype(int); ok = (i >= 2) & (j >= 2) & (i < N - 3) & (j < N - 3); i, j, x, y, g2 = i[ok], j[ok], x[ok], y[ok], g[ok]; u, w = x - i, y - j
                for a, c, k in ((0, 0, (1 - u) * (1 - w)), (1, 0, u * (1 - w)), (0, 1, (1 - u) * w), (1, 1, u * w)): np.add.at(H, (j + c, i + a), g2 * k)
            grob = [np.zeros((N, N)) for _ in range(3)]
            for v, w, ein, dt, dr in F:
                weg = (1 - np.exp(-dr * t)) / dr; p = v * weg * 1.05; g = np.gradient(p, axis=0); dehn = np.hypot(g[:, 0], g[:, 1]) * N
                reif = np.clip((t - dt) / 0.22, 0, 1); m = np.clip(1 + ein * (0.25 + 2.2 * reif), 0, None) ** (1 + 2 * reif); m = m / max(1e-6, m.mean()); gg = w * m * np.clip(1.35 - t, 0.25, 1) / np.sqrt(1 + dehn * 0.35)
                # zwischen die Kettenpunkte einfügen, damit gedehnte Fäden geschlossen bleiben
                f = max(1, int(np.ceil(dehn.max() / 0.8))); f = min(f, 8); si = np.arange(len(p)); sj = np.linspace(0, len(p) - 1, len(p) * f); pp = np.stack([np.interp(sj, si, p[:, 0]), np.interp(sj, si, p[:, 1])], 1); punkte(pp, np.interp(sj, si, gg) / f * np.maximum(1, np.interp(sj, si, dehn)))
            faden = weich(H, 1.25); H = np.zeros((N, N)); weg = (1 - np.exp(-mdr * t)) / mdr; punkte(mv * weg[:, None] * 1.3, mg * np.clip(1.15 - t, 0, 1) ** 0.7); nebel = weich(H, 0.85)
            dicht = weich(H, 9) ; h = faden * 1.15 + nebel * 0.75; aus = np.clip((1 - t) / 0.35, 0, 1) ** 0.8
            a = (1 - np.exp(-h * 1.6)) * aus + (1 - np.exp(-dicht * 2.2)) * 0.42 * aus * (1 - t) ; a = np.clip(a, 0, 1); d = 1 - np.exp(-h * 0.55)
            hh = weich(np.sqrt(np.clip(h, 0, 4)), 0.9); gy, gx = np.gradient(hh); licht = np.clip(0.5 - gy * 0.85 - gx * 0.35, 0, 1)
            f = lambda q: q.reshape(Z, SS, Z, SS).mean((1, 3)); k = art * 32 + b; y0, x0 = (k // 8) * Z, (k % 8) * Z
            r = np.ones(Z); r[:4] = r[-4:] = 0; r = np.minimum(1, weich(np.outer(r, r), 2.0) * 1.02); A[y0:y0 + Z, x0:x0 + Z] = f(a) * r; R[y0:y0 + Z, x0:x0 + Z] = f(d); L[y0:y0 + Z, x0:x0 + Z] = f(licht)
    pgm(stamm + '_r.pgm', R); pgm(stamm + '_g.pgm', L); pgm(stamm + '_a.pgm', A)

def rausch2(n, f, okt=4):
    yy, xx = np.mgrid[0:n, 0:n] / n; out = np.zeros((n, n)); amp = 0.5
    for _ in range(okt):
        g = rng.random((int(f) + 2, int(f) + 2)); x, y = xx * f, yy * f; i, j = x.astype(int), y.astype(int); u, v = x - i, y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
        out += amp * ((g[j, i] * (1 - u) + g[j, i + 1] * u) * (1 - v) + (g[j + 1, i] * (1 - u) + g[j + 1, i + 1] * u) * v); amp *= 0.5; f *= 2
    return out / (1 - 0.5 ** okt)

def flecken(stamm):
    N = 512; R = np.zeros((2 * N, 4 * N)); A = R.copy(); G = R.copy(); yy, xx = np.mgrid[0:N, 0:N].astype(float)
    class Feld:
        def __init__(s): s.d = np.full((N, N), 60.0)
        def tropfen(s, x, y, r, st=1.0, a=0.0, k=1.5):   # Ellipse, st = Streckung entlang a, k = Verschmelzung (px)
            x += N / 2; y += N / 2; q = int(r * st + 14 + k * 2); i0, i1, j0, j1 = max(0, int(x) - q), min(N, int(x) + q), max(0, int(y) - q), min(N, int(y) + q)
            if i1 <= i0 or j1 <= j0: return
            u, v = xx[j0:j1, i0:i1] - x, yy[j0:j1, i0:i1] - y; c, z = np.cos(a), np.sin(a); l = (u * c + v * z) / st; w = -u * z + v * c; e = np.hypot(l, w) - r; o = s.d[j0:j1, i0:i1]; h = np.clip(0.5 + 0.5 * (o - e) / k, 0, 1); s.d[j0:j1, i0:i1] = o * (1 - h) + e * h - k * h * (1 - h)
        def faden(s, x, y, a, l, r, tropf=1.0, biege=0.15):   # Ausläufer mit dünnem Hals und Tropfen am Ende
            n = max(4, int(l / 2)); b = rng.normal(0, biege)
            for i in range(n):
                t = i / (n - 1); s.tropfen(x, y, max(0.35, r * (1 - t) ** 1.6 + 0.35), 1, 0, 1.2); a2 = a + b * t; x += np.cos(a2) * l / n; y += np.sin(a2) * l / n
            if tropf: s.tropfen(x + np.cos(a) * r, y + np.sin(a) * r, r * rng.uniform(0.35, 0.8) * tropf, 1.3, a, 1)
        def fertig(s, zelle, rau=3.0, dick=1.0):
            n = rausch2(N, 14, 4) - 0.5; d = s.d + n * rau; a = np.clip(0.5 - d / 1.6, 0, 1); a[:6] = a[-6:] = 0; a[:, :6] = a[:, -6:] = 0
            t = weich(a, 5) * 0.45 + weich(a, 16) * 0.55; rand = np.clip(1 - np.abs(d + 3.2) / 2.6, 0, 1) * (a > 0.5); t = np.clip(t * dick * (0.75 + 0.5 * rausch2(N, 9, 3)) + rand * 0.16, 0, 1) * (a > 0.02)
            gy, gx = np.gradient(weich(np.sqrt(np.clip(-d, 0, 7)), 1.2)); j, i = zelle // 4 * N, zelle % 4 * N; A[j:j + N, i:i + N] = a; R[j:j + N, i:i + N] = t; G[j:j + N, i:i + N] = np.clip(0.5 - gy * 1.2, 0, 1)
    def satelliten(F, n, r0, r1, sig=0.75, g0=1.1, radial=1.6, rmax=9):
        for _ in range(n):
            a = rng.uniform(0, 2 * np.pi); q = r0 + (r1 - r0) * rng.random() ** 1.7; F.tropfen(np.cos(a) * q, np.sin(a) * q, min(rmax, np.exp(rng.normal(np.log(g0), sig))), 1 + rng.random() * (radial - 1), a, 0.8)
    for z in (0, 1):   # Aufprall: verschmolzener Kern, dünne Strahlen, viele kleine Begleiter
        F = Feld()
        for _ in range(26): a = rng.uniform(0, 7); q = abs(rng.normal(0, 34)); F.tropfen(np.cos(a) * q, np.sin(a) * q, rng.uniform(12, 34), rng.uniform(1, 1.5), a, 9)
        for _ in range(30): a = rng.uniform(0, 7); F.faden(np.cos(a) * 44, np.sin(a) * 44, a, 14 + 95 * rng.random() ** 2.2, rng.uniform(1.5, 5.5))
        satelliten(F, 420, 58, 235, 0.8, 1.3, 2.4); F.fertig(z, 9)
    for z in (2, 3):   # flacher Einschlag: gestreckte Tropfen mit Schweif nach oben
        F = Feld()
        for _ in range(44):
            x, y = rng.normal(0, 62), rng.uniform(-60, 215); r = min(13, np.exp(rng.normal(np.log(3.2), 0.65))); st = rng.uniform(1.8, 3.6); a = -np.pi / 2 + x * 0.0016 + rng.normal(0, 0.05); F.tropfen(x, y, r, st, a, 1); F.faden(x + np.cos(a) * r * st * 0.8, y + np.sin(a) * r * st * 0.8, a, r * rng.uniform(5, 14), r * 0.42, 0.7, 0.04)
        for _ in range(260): F.tropfen(rng.normal(0, 85), rng.uniform(-225, 235), min(4, np.exp(rng.normal(0, 0.6))), rng.uniform(1.3, 3), -np.pi / 2, 0.8)
        F.fertig(z, 2.2)
    for z in (4, 5):   # Sprühregen
        F = Feld()
        for _ in range(2100): a = rng.uniform(0, 7); q = 238 * rng.random() ** 0.72; F.tropfen(np.cos(a) * q, np.sin(a) * q, min(7, np.exp(rng.normal(np.log(0.95), 0.62))), rng.uniform(1, 1.9), a, 0.8)
        F.fertig(z, 1.2, 0.8)
    F = Feld(); F.tropfen(0, 0, 118, 1.04, 0.4, 2)   # einzelner Tropfen: gezackter Kranz, winzige Begleiter
    for i in range(46): a = i / 46 * 2 * np.pi + rng.normal(0, 0.05); F.tropfen(np.cos(a) * 118, np.sin(a) * 118, rng.uniform(2, 15), 1, 0, 6)
    for _ in range(15): a = rng.uniform(0, 7); F.faden(np.cos(a) * 116, np.sin(a) * 116, a, 10 + 46 * rng.random() ** 2, rng.uniform(2, 5), 0.9)
    satelliten(F, 70, 135, 238, 0.7, 1.6, 2.2, 6); F.fertig(6, 26)
    F = Feld(); x = 0.0   # Rinnsal: unruhige Bahn, unten ein dicker Tropfen
    b = np.cumsum(rausch1(236, 14)) * 0.12; b -= np.linspace(b[0], b[-1], 236)
    for i in range(236): t = i / 235; F.tropfen(b[i], -236 + 2 * i, 13 + 3 * rausch1(4, 2)[0] * 0.4 - 4 * np.sin(np.pi * t) , 1, 0, 3)
    F.tropfen(b[-1], 226, 19, 1.35, np.pi / 2, 9); F.fertig(7, 4)
    pgm(stamm + '_r.pgm', R); pgm(stamm + '_g.pgm', G); pgm(stamm + '_a.pgm', A)

{'spritzer': spritzer, 'flecken': flecken}[sys.argv[1]](sys.argv[2])
