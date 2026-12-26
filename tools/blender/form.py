"""Gemeinsames für die Blender-Skripte: Formen im .bin-Format des Spiels schreiben (siehe tools/formen.py), dazu wahlweise eine eigene Abwicklung ('uv': 1)."""
import json, os, struct, hashlib, numpy as np
HIER = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HIER, '..', '..', 'src')
ZIEL = {'figur': os.path.join(SRC, 'actors', 'forms'), 'welt': os.path.join(SRC, 'world', 'forms'), '': os.path.join(SRC, 'combat', 'guns', 'forms')}

def okta(n):
    n = np.asarray(n, float); l = np.linalg.norm(n, axis=1, keepdims=True); n = np.where(l > 1e-9, n / np.maximum(1e-9, l), [[0.0, 1.0, 0.0]]); a = n / np.abs(n).sum(1, keepdims=True); x, y, z = a.T
    u, v = np.where(z < 0, (1 - np.abs(y)) * np.where(x < 0, -1, 1), x), np.where(z < 0, (1 - np.abs(x)) * np.where(y < 0, -1, 1), y); return np.round(np.stack([u, v], 1) * 32767).astype('<i2')

def stufe(p, n, t, uv=None, w=None, o=0):
    """p Punkte, n Normalen, t Dreiecke, uv je Punkt, w 0…1 je Punkt -> (Kopfangaben, Bytes)"""
    lo = p.min(0); s = float((p - lo).max()) / 65535; N = len(p); d = np.round((p - lo) / s).astype('<u2').tobytes() + okta(n).tobytes() + t.astype('<u4' if N > 65535 else '<u2').tobytes()
    d += (np.zeros(N, 'u1') if w is None else np.round(np.clip(w, 0, 1) * 255).astype('u1')).tobytes(); d += b'\0' * (-len(d) % 4); k = {'n': N, 't': len(t), 'lo': [round(float(v), 4) for v in lo], 's': s, 'o': o}
    if uv is not None: k['uv'] = 1; d += np.round(np.clip(uv, 0, 1) * 65535).astype('<u2').tobytes()
    return k, d

def schreibe(ordner, name, teile):
    """teile = {Teil: {'hi': (p, n, t, uv, w), 'lo': …, 'm': …}}"""
    kopf, daten = {}, b''
    for teil, st in teile.items():
        kopf[teil] = {}
        for k, g in st.items():
            if k == 'm': kopf[teil]['m'] = g; continue
            a, d = stufe(*g, o=len(daten)); kopf[teil][k] = a; daten += d
    k = json.dumps(kopf, separators=(',', ':')).encode(); k += b' ' * (-len(k) % 4); z = ZIEL[ordner]; pfad = os.path.join(z, name + '.bin')
    with open(pfad, 'wb') as f: f.write(struct.pack('<I', len(k)) + k + daten)
    alle = {n[:-4]: hashlib.md5(open(os.path.join(z, n), 'rb').read()).hexdigest()[:8] for n in sorted(os.listdir(z)) if n.endswith('.bin')}
    with open(os.path.join(z, 'index.js'), 'w') as f: f.write('// Erzeugt von tools/formen.py: Name -> Prüfsumme (hält den Browser-Cache aktuell)\nexport default ' + json.dumps(alle) + ';\n')
    print(f'{name}.bin {(len(k) + len(daten)) // 1024} KB', {t: tuple(kopf[t][s]['t'] for s in ('hi', 'lo') if s in kopf[t]) for t in kopf})

def lese(ordner, name):
    """fertige Formen wieder einlesen: {Teil: {'hi': (p, n, t, uv, w), 'lo': …, 'm': …}} – z. B. um einzelne Teile einer Datei zu ersetzen"""
    b = open(os.path.join(ZIEL[ordner], name + '.bin'), 'rb').read(); k, = struct.unpack_from('<I', b, 0); kopf = json.loads(b[4:4 + k]); aus = {}
    for teil, st in kopf.items():
        aus[teil] = {}
        for s, h in st.items():
            if s == 'm': aus[teil]['m'] = h; continue
            n, o0 = h['n'], 4 + k; o = o0 + h['o']; p = np.frombuffer(b, '<u2', n * 3, o).reshape(-1, 3) * h['s'] + h['lo']; o += n * 6; q = np.frombuffer(b, '<i2', n * 2, o).reshape(-1, 2) / 32767.0; o += n * 4; x, y = q.T; z = 1 - np.abs(x) - np.abs(y)
            x, y = np.where(z < 0, (1 - np.abs(y)) * np.where(x < 0, -1, 1), x), np.where(z < 0, (1 - np.abs(x)) * np.where(y < 0, -1, 1), y); N = np.stack([x, y, z], 1); N /= np.maximum(1e-9, np.linalg.norm(N, axis=1, keepdims=True)); gross = n > 65535
            t = np.frombuffer(b, '<u4' if gross else '<u2', h['t'] * 3, o).reshape(-1, 3).astype(np.int64); o += h['t'] * (12 if gross else 6); w = np.frombuffer(b, 'u1', n, o) / 255.0; o += n; uv = None
            if h.get('uv'): o += (4 - (o - o0) % 4) % 4; uv = np.frombuffer(b, '<u2', n * 2, o).reshape(-1, 2) / 65535.0
            aus[teil][s] = (p, N, t, uv, w)
    return aus

def ecken(tp, tuv, tn=None):
    """Dreiecksecken (T,3,…) zu gemeinsamen Punkten verschmelzen, getrennt an Nähten der Abwicklung"""
    q = np.concatenate([np.round(tp.reshape(-1, 3), 3), np.round(tuv.reshape(-1, 2), 5)], 1); _, i, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    return tp.reshape(-1, 3)[i], None if tn is None else tn.reshape(-1, 3)[i], inv.reshape(-1, 3), tuv.reshape(-1, 2)[i]

# ---- Rauschen im Raum
def _h(i, s): x = (i[0] * 73856093) ^ (i[1] * 19349663) ^ (i[2] * 83492791) ^ (s * 2654435761); x &= 0xffffffff; x = ((x ^ (x >> 15)) * 2246822519) & 0xffffffff; x = ((x ^ (x >> 13)) * 3266489917) & 0xffffffff; return ((x ^ (x >> 16)) & 0xffffff) / 0xffffff
def rausch(p, f, s=0):
    q = p * f; b = np.floor(q).astype(np.int64); d = q - b; d = d * d * (3 - 2 * d); r = 0
    for k in range(8):
        e = np.array([k & 1, k >> 1 & 1, k >> 2 & 1]); w = np.prod(np.where(e, d, 1 - d), axis=1); r = r + w * _h((b + e).T, s)
    return r * 2 - 1
def fbm(p, f, n=4, s=0): return sum(rausch(p, f * 2 ** i, s + i * 17) / 2 ** i for i in range(n)) / 1.6
def zellen(p, f, s=0):
    """Abstand zum nächsten Zellpunkt (0 = Mitte) und Zufallszahl der Zelle"""
    q = p * f; b = np.floor(q).astype(np.int64); m = np.full(len(p), 9.0); z = np.zeros(len(p))
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for w in (-1, 0, 1):
                c = b + np.array([x, y, w]); o = np.stack([_h(c.T, s + j) for j in range(3)], 1); d = np.linalg.norm(c + 0.15 + 0.7 * o - q, axis=1); k = d < m; m = np.where(k, d, m); z = np.where(k, o[:, 0], z)
    return m, z
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def raster(uv, werte, N):
    """Dreiecke (T,3,2) mit Werten je Ecke (T,3,K) in ein Bild N×N zeichnen (Zeile 0 = oben) -> (Bild, Maske)"""
    K = werte.shape[2]; B = np.zeros((N, N, K), np.float32); M = np.zeros((N, N), bool); P = uv * [N, N] - 0.5
    for q, w in zip(P, werte):
        x0, y0 = np.floor(q.min(0)).astype(int); x1, y1 = np.ceil(q.max(0)).astype(int); x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, N - 1), min(y1, N - 1)
        if x1 < x0 or y1 < y0: continue
        a, b, c = q; det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / det; v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / det; e = 1e-3; k = (u >= -e) & (v >= -e) & (u + v <= 1 + e)
        if not k.any(): continue
        yy, xx, u, v = N - 1 - Y[k], X[k], u[k], v[k]; B[yy, xx] = (1 - u - v)[:, None] * w[0] + u[:, None] * w[1] + v[:, None] * w[2]; M[yy, xx] = True
    return B, M
def rand(B, M, n=8):
    """Ränder der Abwicklung nach außen fortsetzen (gegen Nähte in den Verkleinerungsstufen)"""
    B = B.copy(); M = M.copy()
    for _ in range(n):
        s = np.zeros_like(B); c = np.zeros(M.shape, np.float32)
        for a, b in ((0, 1), (0, -1), (1, 1), (1, -1)): m = np.roll(M, b, a); s += np.roll(B, b, a) * m[..., None]; c += m
        k = ~M & (c > 0); B[k] = s[k] / c[k][:, None]; M |= k
    return B
