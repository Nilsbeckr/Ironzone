"""Bildfolgen aus feuer.py zu einem Atlas packen und als Vorschau einfärben. Blenders Python:  python3.13 feuerpack.py <Ordner> <art> [Ziel.webp]
Atlas 8×8: R Licht von oben, G Licht von links, B Glut (Wurzel, auf 1 begrenzt), A Deckung. Die Flamme wird zur nahtlosen Schleife überblendet."""
import sys, subprocess, zlib, struct, numpy as np
O, art = sys.argv[1], sys.argv[2]; b = np.load(f'{O}/{art}.npz')['b'].astype(np.float32)
if art == 'flamme':   # 80 Bilder -> 64 mit überblendetem Übergang
    n = 64; k = len(b) - n; u = np.linspace(0, 1, k)[:, None, None, None]; b = np.concatenate([b[n:] * (1 - u) + b[:k] * u, b[k:n]])
P = b.shape[1]; g = np.quantile(b[..., 2][b[..., 2] > 0.02], 0.985) if (b[..., 2] > 0.02).any() else 1; print('Glut-Maß', g, 'Kante', P)
rand = np.minimum(1, np.minimum(np.arange(P), np.arange(P)[::-1]) / (P * (0.2 if art == 'luft' else 0.07))); rand = rand * rand * (3 - 2 * rand)   # weicher Bildrand (unten offen; Luftexplosion: ringsum breit, die Fetzen fliegen über das Bild hinaus)
m = np.minimum(rand[None, :], np.where((np.arange(P) < P / 2) | (art == 'luft'), rand, 1)[:, None])[None]
b[..., 3] *= m; b[..., 2] = np.sqrt(np.clip(b[..., 2] / g, 0, 1) * m)
def png(p, a):
    a = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8); h, w, c = a.shape; roh = b''.join(b'\0' + a[y].tobytes() for y in range(h)); t = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
    open(p, 'wb').write(b'\x89PNG\r\n\x1a\n' + t(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, {3: 2, 4: 6}[c], 0, 0, 0)) + t(b'IDAT', zlib.compress(roh, 3)) + t(b'IEND', b''))
at = lambda q, n: np.concatenate([np.concatenate(list(q[i * n:i * n + n]), 1) for i in range(len(q) // n)], 0)
png(f'{O}/{art}_atlas.png', at(b, 8))
# Vorschau: jedes vierte Bild vor grauem Himmel
v = b[::4]; h = v[..., 2:3] ** 2; L = 0.16 + 0.5 * v[..., :1] + 0.3 * v[..., 1:2]; ruf = np.array([0.07, 0.065, 0.06] if art != 'staub' else [0.33, 0.27, 0.2]); f = np.concatenate([np.clip(h * 5, 0, 9), np.clip(h * 2.6 - 0.1, 0, 9), np.clip(h * 1.5 - 0.45, 0, 9)], -1); a = v[..., 3:]
c = np.array([0.42, 0.5, 0.6]) * (1 - a) + a * ruf * L * 2.2 + f; c = 1 - np.exp(-1.3 * c); png(f'{O}/{art}_schau.png', at(c ** (1 / 2.2), 4))
if len(sys.argv) > 3: subprocess.run(['magick', f'{O}/{art}_atlas.png', '-quality', '86', '-define', 'webp:alpha-quality=92', '-define', 'webp:method=6', '-define', 'webp:exact=true', sys.argv[3]], check=True)
