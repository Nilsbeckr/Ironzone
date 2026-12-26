"""Knitterfalten als nahtlos kachelbares Relief: ein quadratisches Stück Stoff mit geschlossenem Rand (rechts geht in links über, oben in unten) wird gestaucht, liegt auf
dem Körper auf und legt sich von selbst in Falten. Gerechnet wird von grob nach fein, jede Stufe bringt etwas mehr Überlänge und damit kleinere Falten.
bash tools/blender/rechne.sh knitter.py <Zielordner> [Bildpunkte=1024]
Ergebnis: knitter.webp  R G = Normale (xy), B = Verdeckung und Abrieb (0,5 = glatt, dunkler = Tal, heller = Faltenrücken); eine Kachel ist 0,42 m breit wie KACHEL in haut.js"""
import bpy, sys, os, time, math, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; ziel = A[0]; AUS = int(A[1]) if len(A) > 1 else 1024; T = 420.0; t0 = time.time(); R = np.random.default_rng(377); os.makedirs(ziel, exist_ok=True)
sag = lambda *a: print(f'[{time.time() - t0:5.1f}s]', *a, flush=True)
def rausch(n, lo, hi, p=1.0, dehn=(1, 1)):
    """kachelbares Rauschen: Wellenlängen lo…hi in mm, Mittel 0, Streuung 1"""
    f = np.fft.fftfreq(n, T / n); fx, fy = np.meshgrid(f[:n // 2 + 1] * dehn[0], f * dehn[1]); fx = np.abs(fx); r = np.hypot(fx, fy); s = np.fft.rfft2(R.normal(size=(n, n))); m = np.where((r > 1 / hi) & (r < 1 / lo), np.maximum(r, 1e-9) ** -p, 0); q = np.fft.irfft2(s * m, s=(n, n)); return (q / q.std()).astype(np.float32)
def groesser(X):
    """Gitter verdoppeln (glatt)"""
    n = X.shape[1]; Y = np.empty((3, n * 2, n * 2), np.float32); Y[:, ::2, ::2] = X; a = (9 * (X + np.roll(X, -1, 2)) - np.roll(X, 1, 2) - np.roll(X, -2, 2)) / 16; Y[:, ::2, 1::2] = a; Z = Y[:, ::2]; Y[:, 1::2] = (9 * (Z + np.roll(Z, -1, 1)) - np.roll(Z, 1, 1) - np.roll(Z, -2, 1)) / 16; return Y
WEITE = rausch(256, 60, 420, 1.6); WEITE2 = rausch(256, 50, 420, 1.4)   # wo der Stoff weit ist und wo straff
def feld(F, n): k = np.linspace(0, 256, n, endpoint=False); i = k.astype(int); f = (k - i).astype(np.float32); G = F[i] * (1 - f)[:, None] + F[(i + 1) % 256] * f[:, None]; return G[:, i] * (1 - f) + G[:, (i + 1) % 256] * f
def loese(X, laengs, quer, runden, biege, druck, hoch, grund):
    """X: Verschiebung (mm) gegenüber dem Gitter. laengs/quer = Überlänge der Fäden in y und x"""
    n = X.shape[1]; h = T / n; w1 = np.clip(1 + 0.75 * feld(WEITE, n), 0.1, 2.6); w2 = np.clip(1 + 0.75 * feld(WEITE2, n), 0.1, 2.6); ez, eq = laengs * w1, quer * w2
    F = [(0, 1, 1.0, 1 + eq, 1.0), (1, 0, 1.0, 1 + ez, 1.0), (1, 1, math.sqrt(2), 1 + (ez + eq) / 2, 0.35), (1, -1, math.sqrt(2), 1 + (ez + eq) / 2, 0.35), (0, 2, 2.0, 1 + eq, biege), (2, 0, 2.0, 1 + ez, biege), (0, 4, 4.0, 1 + eq, biege * 0.35), (4, 0, 4.0, 1 + ez, biege * 0.35)]
    summe = 2 * sum(f[4] for f in F); g = feld(grund, n)
    for r in range(runden):
        D = np.zeros_like(X); stark = min(1.0, (r + 1) / (runden * 0.5))
        for a, b, l, e, k in F:
            d = np.roll(X, (-a, -b), (1, 2)) - X; d[0] += b * h; d[1] += a * h; L = np.sqrt((d * d).sum(0)); c = L - l * h * (1 + (e - 1) * stark)
            if k < 0.35 or l >= 2: c = np.where(c > 0, c * 0.3, c)   # Biegung: nur gegen das Einknicken
            q = d * (0.5 * k * c / L); D += q; D -= np.roll(q, (a, b), (1, 2))
        X += D * (1.7 / summe * 2); X[2] -= druck; z = X[2] - g; X[2] += np.where(z < 0, -0.12 * z, np.where(z > hoch - np.minimum(g, 0) * (hoch < 1), 0.25 * (hoch - z), 0)); X[:2] *= 0.9995   # Untergrund und Gurte geben nach
    return X
def rechne(stufen, start, hoch, grund):
    n = stufen[0][0]; X = np.zeros((3, n, n), np.float32); X[2] = start(n)
    for n, la, qu, run, bi, dr in stufen:
        while X.shape[1] < n: X = groesser(X)
        X = loese(X, la, qu, run, bi, dr, hoch, grund); sag(n, 'Höhe Mittel %.2f, größte %.1f, Streuung %.2f mm' % (X[2].mean(), X[2].max(), X[2].std()))
    while X.shape[1] < AUS: X = groesser(X)
    if X.shape[1] != AUS: m = X.shape[1]; k = np.arange(AUS) * m / AUS; i = k.astype(int); f = (k - i).astype(np.float32); X = X[:, i] * (1 - f)[:, None] + X[:, (i + 1) % m] * f[:, None]; X = X[:, :, i] * (1 - f) + X[:, :, (i + 1) % m] * f
    return X
GRUND = 1.7 * rausch(256, 70, 420, 1.4)
G1 = rechne([(48, 0.030, 0.013, 1200, 0.9, 0.0025), (96, 0.036, 0.016, 1400, 1.1, 0.002), (192, 0.039, 0.0175, 1200, 1.4, 0.0012), (384, 0.040, 0.018, 700, 1.8, 0.0006)], lambda n: 1.0 + 1.5 * np.abs(rausch(n, 24, 130, 0.7, (1, 0.55))), 6.5, GRUND)
WEITE, WEITE2 = rausch(256, 40, 300, 1.2), rausch(256, 40, 300, 1.2)
G2 = rechne([(64, 0.0040, 0.0036, 700, 0.6, 0.0), (128, 0.0075, 0.0068, 900, 0.8, 0.0), (256, 0.0100, 0.0092, 700, 1.1, 0.0)], lambda n: 0.5 * rausch(n, 14, 70, 0.6), 0.9, GRUND * 0 - 0.9)   # Knicke vom Waschen und Tragen: nach oben und unten
def weich(H, s): f = np.fft.fftfreq(H.shape[0], T / H.shape[0]); fx, fy = np.meshgrid(f[:H.shape[0] // 2 + 1], f); return np.fft.irfft2(np.fft.rfft2(H) * np.exp(-2 * math.pi ** 2 * s * s * (fx * fx + fy * fy)), s=H.shape).astype(np.float32)
h = T / AUS
def normale(X, s):
    X = np.stack([weich(c, s) for c in X]); du = (np.roll(X, -1, 2) - np.roll(X, 1, 2)) / (2 * h); dv = (np.roll(X, -1, 1) - np.roll(X, 1, 1)) / (2 * h); du[0] += 1; dv[1] += 1
    N = np.stack([du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]); return N / (np.linalg.norm(N, axis=0) + 1e-9), X[2]
N, Z = normale(G1, 1.0); N2, Z2 = normale(G2, 0.6); N[:2] += N2[:2] / N2[2]; N /= np.linalg.norm(N, axis=0)
ao = sum(w * np.clip((weich(Z, s) - Z) / s, -1, 1) for s, w in ((3, 0.9), (8, 1.0), (20, 0.8))) + 0.7 * np.clip((weich(Z2, 3) - Z2) / 1.2, -1, 1); B = np.clip(0.5 - ao * 0.42, 0, 1)
def bild(name, A, q=90):
    im = bpy.data.images.new(name, A.shape[1], A.shape[0], alpha=True, float_buffer=False); im.colorspace_settings.name = 'Non-Color'; f = np.ones((*A.shape[:2], 4), np.float32); f[..., :3] = np.clip(A, 0, 1); im.pixels.foreach_set(f.ravel()); s = bpy.context.scene; s.view_settings.view_transform = 'Raw'; i = s.render.image_settings; i.file_format = 'WEBP'; i.color_mode = 'RGB'; i.quality = q; im.save_render(os.path.join(ziel, name + '.webp'), scene=s); i.file_format = 'JPEG'; return im
bild('knitter', np.stack([N[0] * 0.5 + 0.5, N[1] * 0.5 + 0.5, B], -1)); L = np.array([-0.55, 0.5, 0.67]); L /= np.linalg.norm(L); s = np.clip((N * L[:, None, None]).sum(0), 0, 1) * 0.8 + 0.2 * B; s = np.tile(s, (2, 2)); bild('knitter_schau', np.stack([s ** (1 / 2.2)] * 3, -1)[::2, ::2])
sag('fertig  Neigung', round(float(np.hypot(N[0], N[1]).mean()), 3), 'B', round(float(B.mean()), 3), round(float(B.std()), 3))
