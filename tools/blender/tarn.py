"""Tarnmuster als Masken, nahtlos kachelbar (0,42 m breit, 0,84 m hoch): Welche Farbe wo gedruckt ist, die fünf Farbtöne kommen erst im Spiel dazu (src/core/camo.js).
bash tools/blender/rechne.sh tarn.py <Zielordner>
tarn0.webp  weiche Verläufe mit quer gestreckten Flecken, Zweigen und Lichtpunkten;  tarn1.webp  Fleckdruck aus Punkten
R = Verlauf von Ton 0 zu Ton 1, G = Flecken in Ton 2, B = 0,5 nichts, dunkler: Ton 3 (dunkel), heller: Ton 4 (hell)"""
import bpy, sys, os, time, math, numpy as np
ziel = sys.argv[sys.argv.index('--') + 1:][0]; os.makedirs(ziel, exist_ok=True); W, H, B = 1024, 2048, 420.0; PX = B / W; t0 = time.time()
fx, fy = np.meshgrid(np.fft.fftfreq(W, PX)[:W // 2 + 1], np.fft.fftfreq(H, PX)); fx = np.abs(fx)
def rausch(R, lo, hi, p=1.0, quer=1.0):
    """Wellenlängen lo…hi in mm, quer > 1 streckt waagerecht"""
    r = np.hypot(fx * quer, fy); m = np.where((r > 1 / hi) & (r < 1 / lo), np.maximum(r, 1e-9) ** -p, 0) * np.exp(-(r * lo * 0.6) ** 2); q = np.fft.irfft2(np.fft.rfft2(R.normal(size=(H, W))) * m, s=(H, W)); return (q / q.std()).astype(np.float32)
def weich(A, s): return np.fft.irfft2(np.fft.rfft2(A) * np.exp(-2 * math.pi ** 2 * s * s * (fx * fx + fy * fy)), s=(H, W)).astype(np.float32)
def zieh(A, dx, dy):
    """Bild um dx, dy (mm) je Punkt verzerren"""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); x = x + dx / PX; y = y + dy / PX; i, j = np.floor(y).astype(int), np.floor(x).astype(int); f, g = y - i, x - j; a = lambda p, q: A[(i + p) % H, (j + q) % W]; return a(0, 0) * (1 - f) * (1 - g) + a(0, 1) * (1 - f) * g + a(1, 0) * f * (1 - g) + a(1, 1) * f * g
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def rand(F, anteil, scharf=0.5):
    """Fläche, die den angegebenen Anteil bedeckt, mit scharfem Druckrand (Breite in mm)"""
    s = np.quantile(F[::4, ::4], 1 - anteil); g = np.hypot((np.roll(F, -1, 1) - np.roll(F, 1, 1)), (np.roll(F, -1, 0) - np.roll(F, 1, 0))) / (2 * PX); return ss(-0.5, 0.5, (F - s) / (np.maximum(g, 1e-4) * scharf))
def bild(name, A, q=88):
    im = bpy.data.images.new(name, A.shape[1], A.shape[0], alpha=True, float_buffer=False); im.colorspace_settings.name = 'Non-Color'; f = np.ones((*A.shape[:2], 4), np.float32); f[..., :3] = np.clip(A, 0, 1); im.pixels.foreach_set(f.ravel()); s = bpy.context.scene; s.view_settings.view_transform = 'Raw'; i = s.render.image_settings; i.file_format = 'WEBP'; i.color_mode = 'RGB'; i.quality = q; im.save_render(os.path.join(ziel, name + '.webp'), scene=s)
def schau(name, R_, G_, D, L, T):
    lin = lambda h: np.array([((c / 255 + 0.055) / 1.055) ** 2.4 if c > 10 else c / 3294.6 for c in ((h >> 16) & 255, (h >> 8) & 255, h & 255)]); t = [lin(h) for h in T]; c = t[0] + (t[1] - t[0]) * R_[..., None]; c = c + (t[2] - c) * G_[..., None]; c = c + (t[3] - c) * D[..., None]; c = c + (t[4] - c) * L[..., None]; bild(name, (c ** (1 / 2.2))[::2, ::2])
# ---- Verlaufsmuster
R = np.random.default_rng(41); wx, wy = rausch(R, 18, 160, 1.2) * 7, rausch(R, 18, 160, 1.2) * 4; fr = rausch(R, 1.6, 9, 0.6)
a = rausch(R, 60, 420, 1.3, 1.7) + 0.35 * rausch(R, 14, 60, 0.8, 1.6) + 0.22 * rausch(R, 0.9, 4, 0.2); V = ss(-0.75, 0.75, a)
b = zieh(rausch(R, 22, 170, 1.35, 2.1), wx, wy) + 0.055 * fr; G_ = rand(b, 0.27)
r1, r2 = zieh(rausch(R, 20, 120, 1.1, 1.8), wx, wy), rausch(R, 40, 200, 1.0); d = -np.abs(r1 - 0.25) * 1.6 + 0.55 * r2 + 0.07 * fr; D = rand(d, 0.085)
l = zieh(rausch(R, 9, 46, 0.8, 1.9), wx * 0.5, wy * 0.5) + 0.35 * rausch(R, 60, 300) + 0.10 * fr; L = rand(l, 0.055) * (1 - D)
bild('tarn0', np.stack([V, G_, 0.5 - 0.5 * D + 0.5 * L], -1)); schau('tarn0_schau', V, G_, D, L, (0x7d7252, 0x5d5a3e, 0x4c5a35, 0x3a2c20, 0xa8a183)); print('Verlauf %.1fs' % (time.time() - t0), flush=True)
# ---- Fleckdruck: Punkte von 3 bis 10 mm, dicht an dicht zu Flecken zusammengesetzt
def punkte(R, F, anteil, r0, r1, n):
    """Scheiben dort setzen, wo F groß ist; am Rand der Flecken einzelne Punkte"""
    s = np.quantile(F[::4, ::4], 1 - anteil); M = np.zeros((H, W), np.float32); y, x = R.uniform(0, H, n), R.uniform(0, W, n); r = R.uniform(r0, r1, n) * np.where(R.random(n) < 0.25, 0.6, 1.0); w = F[y.astype(int) % H, x.astype(int) % W] - s; k = R.random(n) < 1 / (1 + np.exp(-w * 9))
    for cx, cy, q in zip(x[k], y[k], r[k] / PX):
        m = int(q) + 3; iy = (np.arange(int(cy) - m, int(cy) + m + 1)); ix = (np.arange(int(cx) - m, int(cx) + m + 1)); d = np.hypot((iy - cy)[:, None], (ix - cx)[None]); np.maximum.at(M, np.ix_(iy % H, ix % W), np.clip(q - d + 0.5, 0, 1).astype(np.float32))
    return M
R = np.random.default_rng(97); G1 = punkte(R, rausch(R, 40, 200, 1.0, 1.3), 0.30, 2.0, 4.6, 15000); V1 = punkte(R, rausch(R, 40, 220, 1.0, 1.2), 0.34, 2.0, 5.0, 15000); D1 = punkte(R, rausch(R, 34, 160, 1.0, 1.2), 0.13, 1.7, 4.2, 13000); L1 = punkte(R, rausch(R, 34, 140, 0.9), 0.05, 1.5, 3.2, 9000) * (1 - D1)
bild('tarn1', np.stack([V1, G1, 0.5 - 0.5 * D1 + 0.5 * L1], -1)); schau('tarn1_schau', V1, G1, D1, L1, (0xb09a74, 0x8f7a56, 0x7d6a48, 0x54402c, 0xc7b491)); print('fertig %.1fs' % (time.time() - t0), [round(float(q.mean()), 2) for q in (G_, D, L, V1, G1, D1, L1)])
