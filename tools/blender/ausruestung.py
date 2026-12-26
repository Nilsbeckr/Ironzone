"""Ausrüstung der Soldaten, hochaufgelöst gebaut: Plattenträger mit Taschen und Funkgerät, Rucksack, Koppel, Helm, Schützer. Millimeter im Rumpfsystem (Ursprung Taille).
bash tools/blender/rechne.sh ausruestung.py <Arbeitsordner> [teile,…] [bild]      Arbeitsordner enthält jacke_voll.npz und hose.npz aus stoff.py; Ergebnis je Teil <Arbeitsordner>/<teil>.pkl für backen.py"""
import bpy, sys, os, time, math, pickle, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bau import *
from ansicht import bild
A = sys.argv[sys.argv.index('--') + 1:]; ORD = A[0]; TEILE = A[1].split(',') if len(A) > 1 else ['weste']; BILD = len(A) > 2; t0 = time.time(); sag = lambda *a: print(f'[{time.time() - t0:5.1f}s]', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
def lade(n, dy=0): d = np.load(os.path.join(ORD, n)); return Netz(d['hi0'] + [0, dy, 0], d['hi2'], (0.42, 0.40, 0.34), 0, 0.95)
JACKE = lade('jacke_voll.npz', -80); HOSE = lade('hose.npz', -80); JB = JACKE.baum()
S0 = (1.0, 1.0, 1.0); S1 = (0.82, 0.82, 0.80); S2 = (0.66, 0.66, 0.63); FADEN = (0.55, 0.55, 0.50)   # Stoff, dunkler Stoff, Gurtband – mit der Uniformfarbe malgenommen
G = dict(farbe=S1, tint=1.0); FD = dict(farbe=FADEN, tint=1.0)

# ---------------------------------------------------------------- Flächen, auf denen alles sitzt: (u waagerecht, v = Höhe, w nach außen) -> Raum
def flaeche(z0, R, s, wolb=0.0, ym=250.0, neig=0.0):
    """leicht gewölbte Platte: s = -1 Brust, +1 Rücken; u läuft auf beiden Seiten nach x"""
    def f(u, v, w):
        a = u / R; r = R + w; z = z0 + (r * np.cos(a) - R) - wolb * ((v - ym) / 170.0) ** 2 + neig * (v - ym); return np.stack([r * np.sin(a), v, s * z], -1)
    return f
BRUST = flaeche(133.0, 400.0, -1, 7.0, 235.0); RUECK = flaeche(127.0, 460.0, 1, 5.0, 250.0)
def auf(F, w): return lambda u, v, q: F(u, v, q + w)

# ---------------------------------------------------------------- Taschen aus gerechnetem Stoff: Rückseite z = 0, vorn z = -t, Mitte im Ursprung
import hashlib
def merke(name, f, *key):
    """gerechneten Stoff zwischenspeichern"""
    d = os.path.join(ORD, 'zwischen'); os.makedirs(d, exist_ok=True); p = os.path.join(d, name + '_' + hashlib.md5(repr((name, key, STOFFSTAND)).encode()).hexdigest()[:10] + '.npz')
    if os.path.exists(p): return np.load(p)['x']
    x = f(); np.savez_compressed(p, x=x); return x
STOFFSTAND = 2
def beutel(w, h, t, inhalt, offen=('oben',), s=3.0, mehr=1.035, biege=0.45, seed=1, runden=150, druck=0.0, dicke=1.0, farbe=S0, luft=1.0, fest_hinten=True, nach=None, schnitt=None):
    """genähte Tasche über einem Inhalt: Netz, dazu die Eckpunkte des Gitters (nr) für Nähte und Einfassungen"""
    P, Q, A, nr, N = kastennetz(w, h, t, s, offen); P = P if schnitt is None else schnitt(P); st = Stoff(P, Q, mehr, biege=biege, seed=seed); hin = np.array([k[2] == 0 for k in nr]) if fest_hinten else None
    X = merke('beutel', lambda: st.rechne(runden, inhalt, luft, druck, hin, seed=seed, nach=nach), w, h, t, offen, s, mehr, biege, seed, runden, druck, luft, fest_hinten, getattr(inhalt, 'name', ''), getattr(nach, 'name', ''), getattr(schnitt, 'name', ''))
    F, FQ = feiner(X, Q, 1); V, T = dicker(F, FQ, dicke); return Netz(V, T, farbe, 1.0, 0.92), X, nr, N
def kante(X, nr, F):
    """Linie im gerechneten Gitter: F = Liste von Gitterorten"""
    return X[[nr[k] for k in F]]
def randband(P, aussen, b=9.0, d=1.1, **o):
    """Einfassband über eine Stoffkante P; aussen = Richtung vom Stoff weg über den Rand"""
    P = glaette(teile(P, 2.5), 3); T = tangente(P); A = np.broadcast_to(A3(aussen), P.shape); A = einheit(A - T * (A * T).sum(1, keepdims=True)); N = np.cross(T, A); prof = [(-b, d), (-b * 0.5, d * 1.1), (0.0, d), (1.0, 0.3), (1.0, -1.3), (0.0, -d - 1), (-b * 0.5, -d * 1.1 - 1), (-b, -d - 1)]
    V = np.stack([P + A * a + N * q for a, q in prof], 1); n, m = V.shape[:2]; I2 = np.arange(n * m).reshape(n, m); a, c = I2[:-1], I2[1:]; return dazu(richtig(Netz(V.reshape(-1, 3), drei(np.stack([a, np.roll(a, -1, 1), np.roll(c, -1, 1), c], -1).reshape(-1, 4)), rau=0.9, **o)), stiche(P - A * b * 0.7 + N * d, N, **FD), stiche(P - A * b * 0.7 - N * (d + 1), -N, **FD))
def magazin(farbe=0x1f201f, h=60, w=63, t=22, seed=0):
    """Kunststoffmagazin, kopfüber gesteckt: Boden oben (y = 0 bis h sichtbar)"""
    k = D(kiste(0, h * 0.5 - 20, -t / 2, w / 2, h / 2 + 18, t / 2, 3.0), *[kiste(x, h * 0.5 - 20, 0, 2.2, h, 0.9, 0.6) for x in (-18, -6, 6, 18)], *[kiste(x, h * 0.5 - 20, -t, 2.2, h, 0.9, 0.6) for x in (-18, -6, 6, 18)])
    b = SU(1.5, kiste(0, h + 2, -t / 2, w / 2 + 2.2, 5.0, t / 2 + 2.0, 2.4), kiste(0, h - 5, -t / 2, w / 2 + 1.2, 3.0, t / 2 + 1.0, 1.6)); b = D(b, kiste(0, h + 7.5, -t / 2, 14, 1.6, 5, 0.8), *[kiste(x, h + 2, -t - 2.4, 1.0, 3.2, 1.0, 0.4) for x in np.linspace(-24, 24, 9)])
    return feld(U(k, b), (-w / 2 - 4, -40, -t - 4), (w / 2 + 4, h + 10, 4), 0.8, farbe=farbe, rau=0.5)
def magtasche(seed=1, w=80, h=122, t=29, farbe=0x1f201f, raus=52, kipp=0.0, mb=63, mt=22, baender=(22, 60), lasche=24):
    """offene Magazintasche mit Gummizug: Tasche, Bänder, Magazin"""
    inhalt = sdfkiste((0, 0, -t / 2 - 0.5), (mb / 2, h, mt / 2 + 0.5), 5.0); inhalt.name = 'mag' if mb == 63 else f'mag{mb},{mt}'; n, X, nr, (nx, ny, nz) = beutel(w, h, t, inhalt, seed=seed, mehr=1.045, luft=1.6); out = [n]; B = n.baum()
    oben = [(0, ny, k) for k in range(nz + 1)] + [(i, ny, nz) for i in range(1, nx + 1)] + [(nx, ny, k) for k in range(nz - 1, -1, -1)]; out.append(randband(kante(X, nr, oben) + [0, 0.5, 0], (0, 1, 0), 11, 1.2, farbe=S2, tint=1.0))
    for i in (0, nx): P = teile(kante(X, nr, [(i, j, nz) for j in range(ny + 1)]), 2.0); N = np.tile([0.35 * (1 if i else -1), 0, -1.0], (len(P), 1)); out += [stiche(P + N * 0.9 + [(-3.2 if i else 3.2), 0, 0], N, **FD)]
    for v in (-h / 2 + b for b in baender):   # Gurtband auf der Vorderseite
        x = np.linspace(-w / 2 + 3, w / 2 - 3, 41); P = np.stack([x, np.full(41, v) + 0.6 * np.sin(x * 0.07 + seed), np.full(41, -t)], 1); P, N = auflegen(B, P, (0, 0, -1), 40, 0.4); P = glaette(P, 4); u = (x + w / 2 - 3) / ((w - 6) / (2 if w > 50 else 1)); P[:, 2] -= 1.3 * np.abs(np.sin(u * math.pi)) ** 0.7; N = np.tile([0, 0, -1.0], (41, 1)); out.append(band(P, N, 25, 1.1, S2, 1.0, 0.88)); T, S, N2 = rahmen(P, N); out += [riegel(P[j], S[j], T[j], N2[j], 21, 2.4, 1.2, **FD) for j in (1, 20, 39)]
    m = magazin(farbe, raus + 20, mb, mt).lege(rz(kipp), (0, h / 2 - 20, -t / 2 + mt / 2 - 0.5)); out.append(m)
    # Gummikordel über den Magazinboden, vorn eine Lasche
    y0 = h / 2; yt = h / 2 + raus + 9.5
    for s in (-1, 1): out.append(kordel(kurve([[s * 9, y0 - 26, -t - 2.5], [s * 9.5, y0 - 4, -t - 3.2], [s * 9, y0 + raus * 0.55, -t - 1.0], [s * 8, yt - 2, -t + 0.5], [s * 7, yt + 1.6, -t / 2], [s * 7, yt - 3, 1.0], [s * 7, y0 + 6, 1.5]], 1.2), 1.7))
    P = kurve([[0, y0 + raus * 0.62, -t - 3.6], [0, y0 + raus * 0.30, -t - 5.2], [0, y0 + 2, -t - 5.0], [0, y0 - 12, -t - 6.5]], 1.5); out += [band(P, np.tile([0, 0.05, -1.0], (len(P), 1)), lasche, 1.6, S2, 1.0, 0.88), feld(kiste(0, y0 + raus * 0.62, -t - 3.6, lasche / 2 + 1.5, 3.0, 2.0, 1.2), (-15, y0 + raus * 0.62 - 5, -t - 7), (15, y0 + raus * 0.62 + 5, -t), 0.5, farbe=SCHWARZ, rau=0.5)]
    return dazu(out)
def biege(n, F, u0, v0, w0, dreh=0.0, k=1.0):
    """Teil auf eine Fläche setzen (biegt sich mit)"""
    q = n.kopie(); c, s = math.cos(dreh), math.sin(dreh); x, y = q.P[:, 0] * k, q.P[:, 1] * k; q.P = F(u0 + c * x - s * y, v0 + s * x + c * y, w0 - q.P[:, 2] * k); return richtig(q)
def huelle2(P, abst, runden=260, baum=None):
    """straff gespannte Linie um den Oberkörper: nicht durch die Jacke, sonst so kurz wie möglich"""
    JB = baum or globals()['JB']; P = A3(P).copy(); a, e = P[0].copy(), P[-1].copy()
    for r in range(runden):
        P[1:-1] = P[1:-1] * 0.4 + (P[:-2] + P[2:]) * 0.3
        for i in range(1, len(P) - 1):
            from mathutils import Vector
            q, n, _, d = JB.find_nearest(Vector(P[i])); n = np.array(n); h = (P[i] - np.array(q)) @ n
            if h < abst: P[i] += n * (abst - h)
        P[0], P[-1] = a, e
    return P
# Bauchgurt: Linie von der vorderen zur hinteren Plattentasche um die Seite, Fläche (u = Weg, v = Höhe, w = nach außen)
def _seite():
    P = merke('seite', lambda: huelle2(teile(kurve([[112, 165, -134], [165, 165, -100], [196, 165, 0], [170, 165, 95], [112, 165, 130]], 4), 7), 5.0), 1); P[:, 1] = 165; return glaette(teile(P, 4), 6)
SEITE = _seite(); SL = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(SEITE, axis=0), axis=1))]); SN = tangente(SEITE); SN = np.stack([-SN[:, 2], 0 * SN[:, 0], SN[:, 0]], 1); SN = SN if SN[len(SN) // 2, 0] > 0 else -SN; SLEN = SL[-1]
def bauch(s):
    def f(u, v, w):
        u = np.asarray(u, float); k = 1 + 0.00022 * (v - 165); P = [np.interp(u, SL, SEITE[:, i]) for i in (0, 2)]; N = [np.interp(u, SL, SN[:, i]) for i in (0, 2)]; return np.stack([s * (P[0] * k + N[0] * w), np.broadcast_to(np.asarray(v, float), np.shape(P[0])), P[1] * k + N[1] * w], -1)
    return f

def zugtasche(w, h, t, seed=1, voll=0.8, taille=None):
    """geschlossene Tasche mit umlaufendem Reißverschluss, vorn Klettfeld oder Gurtband kommt extra dazu"""
    inhalt = sdfkiste((0, -h * 0.03, -t * 0.5 * voll - 0.5), (w / 2 - 5, h / 2 - 6, t * 0.5 * voll), 9.0); inhalt.name = f'zug{voll}'; n, X, nr, (nx, ny, nz) = beutel(w, h, t, inhalt, offen=(), seed=seed, mehr=1.04, luft=1.4, druck=0.035, runden=170); out = [n]; k = nz // 2
    linie = [(0, j, k) for j in range(int(ny * 0.35), ny + 1)] + [(i, ny, k) for i in range(1, nx + 1)] + [(nx, j, k) for j in range(ny - 1, int(ny * 0.35) - 1, -1)]; P = glaette(kante(X, nr, linie), 3); M = np.stack([P[:, 0] / (w / 2), np.clip((P[:, 1] - h * 0.1) / (h / 2), 0, 1) * 1.2, 0 * P[:, 0]], 1); N = einheit(M); out += reissverschluss(P + N * 0.8, N, breite=16.0)
    out.append(setze(schieber(), P[len(P) // 3] + N[len(P) // 3] * 1.2, (0, 0, 1), (1, 0, 0), (0, 1, 0)))
    ecken = [(0, j, nz) for j in range(ny + 1)] + [(i, ny, nz) for i in range(1, nx + 1)] + [(nx, j, nz) for j in range(ny - 1, -1, -1)] + [(i, 0, nz) for i in range(nx - 1, 0, -1)]; P = glaette(kante(X, nr, ecken + ecken[:1]), 2); out.append(roehre(P[:-1] + [0, 0, -0.4], 1.7, 7, S2, 1.0, 0.9, zu=True))   # Keder
    return dazu(out), n.baum(), X
def funkgeraet(h=112):
    """Handfunkgerät: Gehäuse, Anzeige, Tasten, Knöpfe, Antennenfuß; steht in der Tasche, Oberkante bei y = 0"""
    g = D(SU(2.0, kiste(0, -h / 2, -17, 30, h / 2, 16, 4.0), kiste(-16, 3, -17, 8, 4, 8, 2)), kiste(0, -14, -33.6, 22, 7.5, 1.2, 1.0)); n = [feld(g, (-34, -h - 2, -36), (34, 9, 1), 0.9, farbe=0x202221, rau=0.55), quader((0, -14, -32.6), (21, 6.8, 0.6), 0.5, 0.5, farbe=0x39443c, rau=0.18)]
    n += [feld(D(walze(x, 9, -17, 6.5 if x > 0 else 5.5, 7, 'y', 1.2), *[kiste(x + 6.8 * math.cos(a), 9, -17 + 6.8 * math.sin(a), 0.8, 9, 0.8, 0.3) for a in np.arange(12) * math.pi / 6]), (x - 8, 0, -26), (x + 8, 17, -8), 0.5, farbe=0x181918, rau=0.5) for x in (4, 20)]; n += [quader((x, y, -33.2), (4.2, 2.6, 1.0), 0.8, 0.45, farbe=0x2c2e2d, rau=0.6) for x in (-14, -4.6, 4.6, 14) for y in (-30, -38, -46)]
    n += [feld(walze(-16, 10, -17, 5.0, 6.0, 'y', 0.8), (-22, 3, -23), (-10, 17, -11), 0.5, farbe=0x6b6350, rau=0.35)]; return dazu(n)
def spirale(A, B, r=4.6, wind=16, d=1.35, haeng=22, **o):
    """Spiralkabel, hängt zwischen A und B durch"""
    A, B = A3(A), A3(B); s = np.linspace(0, 1, wind * 14); P = A + (B - A) * s[:, None] - np.array([0, haeng, 0]) * (4 * s * (1 - s))[:, None]; T, S, N = rahmen(P, np.tile([0, 0, -1.0], (len(P), 1))); a = s * wind * 2 * math.pi; k = np.minimum(1, np.minimum(s, 1 - s) * 14)[:, None]; return roehre(P + (S * np.cos(a)[:, None] + N * np.sin(a)[:, None]) * r * k, d, 6, 0x171817, 0, 0.5)
def tourniquet():
    """Abbindegurt, zusammengelegt: Band, Knebel, Bügel, Zeitstreifen"""
    n = []
    for i in range(4): z = -2.0 - i * 3.4; n.append(band(kurve([[-58 + i * 2, 0, z], [0, 0.4, z - 0.4 * (i % 2)], [56 - i * 3, 0, z]], 3), np.tile([0, 0, -1.0], (len(kurve([[-58 + i * 2, 0, z], [0, 0.4, z - 0.4 * (i % 2)], [56 - i * 3, 0, z]], 3)), 1)), 37, 2.2, 0x1c1c1c, 0, 0.85))
    P = kurve([[56, 0, -2], [62, 0, -7], [55, 0, -13]], 1.2); n.append(band(P, einheit(P - [50, 0, -7.5]), 37, 1.6, 0x1c1c1c, 0, 0.85)); n += [roehre(teile([[-30, 3, -20], [42, -2, -20]], 2), 4.3, 12, 0x161616, 0, 0.42), feld(D(kiste(-12, 0, -18, 13, 21, 5, 2.5), kiste(-12, 0, -21, 8, 15, 5, 1.5)), (-27, -23, -25), (3, 23, -12), 0.7, farbe=0x181818, rau=0.45), quader((22, 0, -15.6), (8, 18.6, 0.8), 0.6, 0.5, farbe=0xb9b6aa, rau=0.7)]; return dazu(n)
def knicklicht(farbe): return dazu(feld(SU(1.0, walze(0, 0, -7, 6.6, 62, 'y', 2.0), kiste(0, 66, -7, 3.2, 6, 3.0, 1.5)), (-9, -66, -16), (9, 74, 2), 0.8, farbe=farbe, rau=0.3))
def abzeichen(w, h, art, farbe, rand=0x25261f):
    """Stoffabzeichen mit gesticktem Rand und erhabenem Zeichen"""
    P = umriss([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], 3, 1.4); E = lambda u, v, q: np.stack([u, v, -q], -1); n = [kissen(P, 1.6, E, 1.2, 1.5, 1.0, farbe=farbe, tint=0, rau=0.95), roehre(np.stack([P[:, 0], P[:, 1], np.full(len(P), -1.2)], 1), 1.2, 7, rand, 0, 0.8, zu=True)]
    if art == 'berg': Z = [[(-w * .34, -h * .26), (-w * .08, h * .27), (w * .02, h * .02), (w * .12, h * .16), (w * .34, -h * .26)]]
    elif art == 'streifen': Z = [[(-w * .42, h * (y - .06)), (w * .42, h * (y - .06)), (w * .42, h * (y + .06)), (-w * .42, h * (y + .06))] for y in (-.25, 0, .25)]
    elif art == 'name': r = np.random.default_rng(int(w * 7 + h)); x = -w * .40; Z = []
    else: Z = [[(-w * .3, -h * .3), (0, h * .36), (w * .3, -h * .3), (0, -h * .12)]]
    if art == 'name':
        while x < w * .38: b = r.uniform(2.2, 4.6); Z += [[(x, -h * .26), (x + 1.5, -h * .26), (x + 1.5, h * .26), (x, h * .26)], [(x, h * (.26 if r.random() < .6 else .04) - 1.5), (x + b, h * (.26 if r.random() < .6 else .04) - 1.5), (x + b, h * .26), (x, h * .26)]] + ([[(x + b - 1.4, -h * .26), (x + b, -h * .26), (x + b, h * .26), (x + b - 1.4, h * .26)]] if r.random() < .6 else []); x += b + 2.2
    for q in Z:
        try: n.append(kissen(umriss(q, 0.4, 0.8), 1.0, lambda u, v, k: E(u, v, k + 1.5), 0.5, 0.8, 0.6, farbe=rand, tint=0, rau=0.85))
        except Exception as e: print('Zeichen', e)
    return dazu(n)
def schultergurt(s):
    """gepolsterter Schultergurt von der vorderen zur hinteren Plattentasche, darauf Gurtband, Klettmanschette und vorn die Verstellschnalle"""
    A, E = BRUST(s * 84.0, 384.0, 14.0), RUECK(s * 88.0, 396.0, 14.0); P = merke('gurt', lambda: huelle2(teile(kurve([A, [s * 92, 440, -100], [s * 101, 492, -36], [s * 104, 512, 12], [s * 100, 486, 72], E], 4), 8), 4.0), s, 2); P = glaette(teile(P, 3), 8); L = np.linspace(0, 1, len(P)); N = np.cross(tangente(P), [1.0, 0, 0]); N = N if N[len(P) // 2, 1] > 0 else -N; N = einheit(N + np.array([s * 0.16, 0, 0]) * np.sin(L * math.pi)[:, None])
    T, S, N = rahmen(P, N); SGN = 1 if S[len(P) // 2, 0] > 0 else -1; LEN = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
    def F(u, v, w): i = np.clip(np.asarray(v, float) / LEN, 0, 1) * (len(P) - 1); f = lambda A: np.stack([np.interp(i, np.arange(len(P)), A[:, k]) for k in range(3)], -1); return f(P) + f(S) * (SGN * np.asarray(u, float))[..., None] + f(N) * np.asarray(w, float)[..., None]
    b = 30; Q = umriss([(-b, 30), (b, 30), (b, LEN - 14), (-b, LEN - 14)], 12, 2.0); n = [kissen(Q, 10.5, F, 2.0, 11, 3.0, lambda X, Y: 0.9 * fbm2(X + s * 90, Y, 0.03, 3, 4), farbe=S0, tint=1, rau=0.93), einfass(Q, F, 3.0, 9, farbe=S2, tint=1)]
    v = np.linspace(2, LEN - 2, 160); W = 10.8 * ss(18, 48, v) * ss(LEN - 6, LEN - 34, v); k = np.abs(np.sin((v - 40) / 38 * math.pi)); W = W + 1.2 * k ** 0.7 * ss(40, 60, v) * ss(LEN - 40, LEN - 60, v); C0 = F(0 * v, v, W); N0 = einheit(F(0 * v, v, W + 1) - C0); n.append(band(C0, N0, 25, 1.2, S2, 1.0, 0.88)); T2, S3, N3 = rahmen(C0, N0)
    for q in np.arange(60, LEN - 50, 38): j = int(np.abs(v - q).argmin()); n.append(riegel(C0[j], S3[j], T2[j], N3[j], 21, 2.4, 1.3, **FD))
    q = np.linspace(12, 100, 40); u = np.linspace(-37, 37, 3)   # Klettmanschette am oberen Rücken der Schulter
    vq = umriss([(-34, LEN * 0.56), (34, LEN * 0.56), (34, LEN * 0.56 + 62), (-34, LEN * 0.56 + 62)], 5, 2.0); n.append(kissen(vq, 13.6, F, 2.0, 7, 9.0, lambda X, Y: 0.5 * fbm2(X, Y, 0.05, 2, 8), farbe=S1, tint=1, rau=0.95)); n.append(steppe(schrumpf(vq, 6), F, 13.6, **FD))
    j = int(np.abs(v - 26).argmin()); n.append(setze(leiterschnalle(25, s=0.55), F(0.0, 26.0, 6.0), F(1.0, 26.0, 6.0) - F(0.0, 26.0, 6.0), F(0.0, 27.0, 6.0) - F(0.0, 25.0, 6.0), N3[j]))
    e = kurve([F(0.0, 24.0, 9.0), F(2.0, 2.0, 13.0) + [0, -4, 0], F(4.0, 0.0, 12.0) + [s * 1, -30, 2], F(5.0, 0.0, 11.0) + [s * 2, -58, 0]], 2.0); n.append(band(e, np.tile([0, 0.1, -1.0], (len(e), 1)), 25, 1.2, S2, 1.0, 0.88))   # loses Ende
    return n, F, LEN
def weste():
    n = []; sagen = lambda *a: sag('Weste', *a)
    # Plattentaschen: vorn mit schrägen oberen Ecken
    QV = umriss([(-136, 74), (136, 74), (136, 330), (92, 408), (-92, 408), (-136, 330)], [30, 30, 26, 16, 16, 26], 2.0); QR = umriss([(-140, 76), (140, 76), (140, 340), (98, 416), (-98, 416), (-140, 340)], [30, 30, 26, 16, 16, 26], 2.0)
    fv = lambda X, Y: 1.4 * fbm2(X, Y, 0.017, 3, 4) + 0.5 * fbm2(X, Y, 0.06, 2, 9); fr = lambda X, Y: 1.4 * fbm2(X, Y, 0.017, 3, 14) + 0.5 * fbm2(X, Y, 0.06, 2, 19)
    n += [kissen(QV, 27, BRUST, 2.0, 16, 9, fv, farbe=S0, tint=1, rau=0.93), einfass(QV, BRUST, 9, 10, farbe=S2, tint=1), kissen(QR, 27, RUECK, 2.0, 16, 9, fr, farbe=S0, tint=1, rau=0.93), einfass(QR, RUECK, 9, 10, farbe=S2, tint=1)]; sagen('Platten')
    # Bauchgurt links und rechts mit drei Reihen Gurtband
    QS = umriss([(-6, 100), (SLEN + 6, 100), (SLEN + 6, 232), (-6, 232)], 14, 2.0)
    for s in (-1, 1): F = bauch(s); n += [kissen(QS, 7.5, F, 2.0, 9, 3.4, lambda X, Y: 0.8 * fbm2(X + s * 300, Y, 0.022, 3, 6), farbe=S0, tint=1, rau=0.93), einfass(QS, F, 3.4, 9, farbe=S2, tint=1), pals(F, 26, SLEN - 26, 126, 3, w0=7.6, seed=5 + s, farbe=S2, tint=1.0)]
    sagen('Bauchgurt')
    # Vorderklappe mit drei Magazintaschen
    QK = umriss([(-128, 82), (128, 82), (128, 236), (-128, 236)], [22, 22, 10, 10], 2.0); BK = auf(BRUST, 26.5); n += [kissen(QK, 5.0, BK, 2.0, 7, 2.6, farbe=S0, tint=1, rau=0.93), einfass(QK, BK, 2.6, 9, farbe=S2, tint=1)]
    for i, (x, r, k) in enumerate(((-82, 50, 0.02), (0, 56, -0.015), (82, 47, 0.03))): n.append(biege(magtasche(3 + i, raus=r, kipp=k, farbe=(0x1f201f, 0x232423, 0x4a4334)[i]), BRUST, x, 146, 31))
    sagen('Magazintaschen')
    # Klettfeld oben, darauf Abzeichen; dazwischen eine Reihe Gurtband
    for s in (-1, 1): m, F, L = schultergurt(s); n += m; globals()['GURT' + ('L' if s < 0 else 'R')] = (F, L)
    sagen('Schultergurte')
    KL = umriss([(-104, 322), (104, 322), (88, 392), (-88, 392)], 6, 2.0); W = auf(BRUST, 26.6); n += [klettfeld(KL, W, 1.8, S0, 1.0, 0.74), pals(W, -124, 124, 304, 1, w0=0.4, seed=9, farbe=S2, tint=1.0)]
    n += [biege(abzeichen(78, 46, 'berg', 0x4a4a3c), W, 44, 358, 2.0, 0.02), biege(abzeichen(96, 25, 'name', 0x5a5848), W, -48, 341, 2.0, -0.01), biege(abzeichen(50, 24, 'streifen', 0x3a3b34, 0x6b675a), W, -56, 372, 2.0, 0.03)]
    # links (-x) Funkgerät in offener Tasche am Bauchgurt, rechts eine Reißverschlusstasche, dahinter Verbandtasche
    FL, FR = bauch(-1), bauch(1); inhalt = sdfkiste((0, 0, -18), (31, 90, 16.5), 5.0); inhalt.name = 'funk'; m, X, nr, (nx, ny, nz) = beutel(70, 104, 39, inhalt, seed=21, mehr=1.04, luft=1.4); oben = [(0, ny, k) for k in range(nz + 1)] + [(i, ny, nz) for i in range(1, nx + 1)] + [(nx, ny, k) for k in range(nz - 1, -1, -1)]
    f = [m, randband(kante(X, nr, oben) + [0, 0.5, 0], (0, 1, 0), 12, 1.2, farbe=S2, tint=1.0), funkgeraet().schieb(0, 92, -1)]; B = m.baum(); x = np.linspace(-33, 33, 31); P, N = auflegen(B, np.stack([x, 0 * x - 8, 0 * x - 40], 1), (0, 0, -1), 40, 0.4); f.append(band(glaette(P, 3), np.tile([0, 0, -1.0], (31, 1)), 25, 1.1, S2, 1.0, 0.88)); P = kurve([[0, 30, -42], [0, 62, -41], [0, 100, -26], [0, 98, 0], [0, 60, 2]], 2.0); f += [band(P, einheit(P - [0, 40, -18]), 22, 1.4, S2, 1.0, 0.88), setze(leiterschnalle(20, s=0.6), (0, 44, -43.5), (1, 0, 0), (0, 1, 0), (0, 0, -1))]
    n.append(biege(dazu(f), FL, 96, 158, 9.5)); ant = FL(np.array([96 + 16.0]), np.array([158 + 102.0]), np.array([27.0]))[0]; AP = kurve([ant, ant + [0, 40, 4], ant + [6, 110, 22], ant + [16, 180, 44], ant + [22, 262, 66]], 3.0); n += [roehre(AP, np.interp(np.linspace(0, 1, len(AP)), [0, 0.12, 0.16, 1], [5.2, 5.0, 3.0, 2.2]), 8, 0x181918, 0, 0.6)]
    z, B, X = zugtasche(104, 118, 44, seed=31); xx = np.linspace(-46, 46, 41); zb = []
    for v in (-22, 14): P, N = auflegen(B, np.stack([xx, 0 * xx + v, 0 * xx - 46], 1), (0, 0, -1), 40, 0.4); P = glaette(P, 4); P[:, 2] -= 1.4 * np.abs(np.sin((xx + 46) / 30.7 * math.pi)) ** 0.7; N = np.tile([0, 0, -1.0], (41, 1)); zb.append(band(P, N, 25, 1.1, S2, 1.0, 0.88)); T, S, N2 = rahmen(P, N); zb += [riegel(P[j], S[j], T[j], N2[j], 21, 2.4, 1.2, **FD) for j in (1, 13, 27, 39)]
    n.append(biege(dazu(z, zb), FR, 104, 164, 9.5)); sagen('Seitentaschen')
    n.append(biege(tourniquet(), BRUST, -76, 266, 28, 0.03, 0.92))
    for x in (-76 - 30, -76 + 34): P = np.stack([np.full(24, x), np.linspace(240, 292, 24), np.zeros(24)], 1); w = 28 + 22.5 * np.sqrt(np.clip(1 - ((P[:, 1] - 266) / 27) ** 4, 0, 1)); Q = BRUST(P[:, 0], P[:, 1], w); n.append(band(Q, einheit(BRUST(P[:, 0], P[:, 1], w + 1) - Q), 17, 1.3, 0x1b1c1a, 0, 0.95))
    n += [biege(knicklicht(0x6f7f5a).lege(rz(1.5708)), W, 62, 262, 1.6, 0.0, 0.86), biege(knicklicht(0x9a9a92).lege(rz(1.5708)), W, 64, 277, 1.4, 0.02, 0.86)]
    F, L = GURTL; ptt = dazu(feld(D(SU(1.5, kiste(0, 0, -8, 17, 26, 7.5, 5)), walze(0, 4, -16, 10.5, 2, 'z', 0.5)), (-19, -28, -18), (19, 28, 1), 0.7, farbe=0x1d1e1d, rau=0.5), feld(walze(0, 4, -15.2, 9.6, 2.4, 'z', 1.0), (-12, -8, -19), (12, 16, -11), 0.6, farbe=0x2b2d2b, rau=0.6), feld(kiste(0, 0, -1, 7, 32, 2.6, 1.5), (-9, -34, -5), (9, 34, 3), 0.7, farbe=0x1d1e1d, rau=0.5))
    p = F(0.0, 92.0, 12.5); n.append(setze(ptt, p, F(1.0, 92.0, 12.5) - p, F(0.0, 94.0, 12.5) - F(0.0, 90.0, 12.5), F(0.0, 92.0, 14.0) - p)); q = F(0.0, 66.0, 20.0); n.append(spirale(q, FL(np.array([84.0]), np.array([266.0]), np.array([24.0]))[0], 4.4, 17, 1.4, 34)); sagen('Kleinteile')
    # Rücken: Gurtbandreihen und Tragegriff
    WR = auf(RUECK, 26.6); hb = lambda v: (-(136 - max(0, (v - 340) * 0.55)) + 6, (136 - max(0, (v - 340) * 0.55)) - 6); n.append(pals(WR, 0, 0, 104, 8, w0=0.3, seed=12, rand=hb, farbe=S2, tint=1.0)); g = kurve([RUECK(-46.0, 392.0, 27.0), RUECK(-44.0, 414.0, 33.0), RUECK(-24.0, 432.0, 40.0), RUECK(0.0, 436.0, 42.0), RUECK(24.0, 432.0, 40.0), RUECK(44.0, 414.0, 33.0), RUECK(46.0, 392.0, 27.0)], 2.5); n.append(band(g, np.tile([0, 0.3, 1.0], (len(g), 1)), 27, 3.2, S2, 1.0, 0.9))
    return n
def gurtbaender(B, us, vs, b, tief, naeh=38.0, hoch=1.4, breit=25, R=(0, 0, -1), glatt=4):
    """Gurtbandreihen auf einer gerechneten Tasche: von us[0] bis us[1] in den Höhen vs"""
    n = []
    for i, v in enumerate(vs):
        x = np.linspace(us[0], us[1], int((us[1] - us[0]) / 2.6)); z = max(1, round((us[1] - us[0]) / naeh)); g = (us[1] - us[0]) / z; P, _ = auflegen(B, np.stack([x, 0 * x + v, 0 * x - tief], 1), R, 80, 0.4); P = glaette(P, glatt); P[:, 2] -= hoch * np.abs(np.sin((x - us[0]) / g * math.pi)) ** 0.7; N = np.tile(A3(R), (len(x), 1)); n.append(band(P, N, breit, 1.1, S2, 1.0, 0.88)); T, S, N2 = rahmen(P, N)
        n += [riegel(P[j], S[j], T[j], N2[j], breit * 0.86, 2.4, 1.2, **FD) for j in (min(len(x) - 2, max(1, int(k * g / (us[1] - us[0]) * (len(x) - 1)))) for k in range(z + 1))]
    return n
def rundschnitt(w, h, t, oben=60, unten=30, tiefe=1.0):
    """Zuschnitt mit runden Ecken (Ansicht von vorn) und nach oben schmaler werdender Tiefe"""
    def f(P):
        P = P.copy(); y = P[:, 1]; b = np.full(len(P), w / 2.0)
        for s, R in ((1, oben), (-1, unten)): d = np.clip(s * y - (h / 2 - R), 0, R * 0.985); b = np.minimum(b, w / 2 - R + np.sqrt(np.maximum(R * R - d * d, 0)))
        P[:, 0] *= b / (w / 2); P[:, 2] *= 1 - (1 - tiefe) * (y / h + 0.5); return P
    f.name = f'rund{oben},{unten},{tiefe}'; return f
def huelle(P):
    """konvexe Hülle von Punkten in der Ebene, gegen den Uhrzeigersinn"""
    P = P[np.lexsort((P[:, 1], P[:, 0]))]
    def halb(Q):
        L = []
        for p in Q:
            while len(L) > 1 and (L[-1][0] - L[-2][0]) * (p[1] - L[-2][1]) - (L[-1][1] - L[-2][1]) * (p[0] - L[-2][0]) <= 0: L.pop()
            L.append(p)
        return L[:-1]
    return np.array(halb(P) + halb(P[::-1]))
def riemen(teile_, y, za=-6.0, b=25, h=1.4, luft=0.8):
    """straffer Riemen in der Höhe y um eine Tasche herum, von links hinten über vorn nach rechts hinten: (Linie, Normalen)"""
    q = np.concatenate([n.P[np.abs(n.P[:, 1] - y) < b * 0.5][:, [0, 2]] for n in teile_]); H = huelle(q); H = H[H[:, 1] < za - 1]; a = np.arctan2(H[:, 0], -(H[:, 1] - za * 1.0)); H = H[np.argsort(a)]; xl, xr = H[0, 0], H[-1, 0]; H = np.concatenate([[[xl, za]], H, [[xr, za]]]); P = teile(np.stack([H[:, 0], np.full(len(H), float(y)), H[:, 1]], 1), 3.0); P = glaette(P, 6); T = tangente(P); N = np.stack([T[:, 2], 0 * T[:, 0], -T[:, 0]], 1); return P + N * luft, N
def rucksack():
    """Tagesrucksack, auf die Rückenplatte geschnallt: Hauptfach mit Reißverschluss, zwei Außentaschen, Kompressionsriemen, Griff"""
    w, h, t = 286, 432, 122; out = []; sagen = lambda *a: sag('Rucksack', *a); ys = (-96, 78)
    inhalt = vereint(sdfkiste((0, -120, -56), (122, 78, 50), 34), sdfkiste((-30, 30, -50), (96, 90, 43), 34), sdfkiste((48, 90, -46), (80, 92, 38), 32), sdfkiste((-10, 150, -40), (100, 44, 30), 24)); inhalt.name = 'ruck'
    def nach(x, r):
        for y in ys: k = np.exp(-((x[:, 1] - y) / 15) ** 4); z0 = -(t - 17); x[:, 2] = np.where(k > 0.02, np.maximum(x[:, 2], z0 * k + (1 - k) * -400), x[:, 2]); g = 134.0; x[:, 0] = np.where(k > 0.3, np.clip(x[:, 0], -g - 40 * (1 - k), g + 40 * (1 - k)), x[:, 0])
        return x
    nach.name = 'riemen2'; n, X, nr, (nx, ny, nz) = beutel(w, h, t, inhalt, offen=(), s=6.0, seed=41, mehr=1.06, luft=2.0, druck=0.10, runden=240, dicke=1.2, nach=nach, schnitt=rundschnitt(w, h, t, 74, 34, 0.76)); out.append(n); B = n.baum(); sagen('Hauptfach')
    k = int(nz * 0.45); j0 = int(ny * 0.18); linie = [(0, j, k) for j in range(j0, ny + 1)] + [(i, ny, k) for i in range(1, nx + 1)] + [(nx, j, k) for j in range(ny - 1, j0 - 1, -1)]; P = glaette(teile(kante(X, nr, linie), 4), 8); T = tangente(P); N = einheit(np.cross(T, [0, 0, 1.0])); N = N if N[len(N) // 2, 1] > 0 else -N; P, _ = auflegen(B, P, N, 40, 1.0); P = glaette(P, 6); out += reissverschluss(P + N * 1.4, N, breite=17, zahn=2.6)
    for f in (0.24, 0.29): i = int(f * len(P)); out.append(setze(schieber(), P[i] + N[i] * 2.4, np.cross(N[i], tangente(P)[i]), tangente(P)[i], N[i]))
    for e in ([(0, j, nz) for j in range(ny + 1)] + [(i, ny, nz) for i in range(1, nx + 1)] + [(nx, j, nz) for j in range(ny - 1, -1, -1)] + [(i, 0, nz) for i in range(nx - 1, 0, -1)],): P = glaette(teile(kante(X, nr, e + e[:1]), 3), 4); out.append(roehre(P[:-1] + [0, 0, -0.6], 2.6, 8, S2, 1.0, 0.9, zu=True))
    # Außentaschen: unten groß mit Gurtband, oben flach mit Klettfeld
    inh = vereint(sdfkiste((0, -8, -20), (98, 92, 17), 14), sdfkiste((-40, -30, -26), (44, 50, 18), 14)); inh.name = 'rucku'; m, X2, nr2, (ax, ay, az) = beutel(222, 214, 44, inh, offen=(), s=4.0, seed=43, mehr=1.05, druck=0.07, runden=190, schnitt=rundschnitt(222, 214, 44, 34, 18, 0.72)); m.schieb(0, -92, -t + 12); X2 = X2 + [0, -92, -t + 12]; B2 = m.baum(); U2 = m; out.append(m); e = [(0, j, az) for j in range(ay + 1)] + [(i, ay, az) for i in range(1, ax + 1)] + [(ax, j, az) for j in range(ay - 1, -1, -1)] + [(i, 0, az) for i in range(ax - 1, 0, -1)]; out.append(roehre(glaette(teile(kante(X2, nr2, e + e[:1]), 3), 4)[:-1] + [0, 0, -0.5], 2.0, 7, S2, 1.0, 0.9, zu=True))
    l = [(0, j, az // 2) for j in range(int(ay * 0.45), ay + 1)] + [(i, ay, az // 2) for i in range(1, ax + 1)] + [(ax, j, az // 2) for j in range(ay - 1, int(ay * 0.45) - 1, -1)]; P = glaette(teile(kante(X2, nr2, l), 3), 5); T = tangente(P); N = einheit(np.cross(T, [0, 0, 1.0])); N = N if N[len(N) // 2, 1] > 0 else -N; P, _ = auflegen(B2, P, N, 30, 0.8); P = glaette(P, 5); out += reissverschluss(P + N * 1.2, N, breite=13); i = int(0.62 * len(P)); out.append(setze(schieber(), P[i] + N[i] * 1.6, np.cross(N[i], tangente(P)[i]), -tangente(P)[i], N[i])); out += gurtbaender(B2, (-104, 104), (-150, -112, -74, -36), 0, t + 60, 34.7)
    inh = sdfkiste((0, -4, -11), (96, 48, 9), 8); inh.name = 'rucko'; m, X3, nr3, (ax, ay, az) = beutel(214, 116, 24, inh, offen=(), s=4.0, seed=44, mehr=1.04, druck=0.05, runden=170, schnitt=rundschnitt(214, 116, 24, 26, 10, 0.8)); V = [0, 98, -t + 26]; m.schieb(*V); X3 = X3 + V; out.append(m); B3 = m.baum(); e = [(0, j, az) for j in range(ay + 1)] + [(i, ay, az) for i in range(1, ax + 1)] + [(ax, j, az) for j in range(ay - 1, -1, -1)] + [(i, 0, az) for i in range(ax - 1, 0, -1)]; out.append(roehre(glaette(teile(kante(X3, nr3, e + e[:1]), 3), 4)[:-1] + [0, 0, -0.5], 1.9, 7, S2, 1.0, 0.9, zu=True))
    def KF(u, v, q): P, N = auflegen(B3, np.stack([np.ravel(u), np.ravel(v), np.full(np.size(u), -200.0)], 1), (0, 0, -1), 160, 0); return P + np.array([0, 0, -1.0]) * np.ravel(q)[:, None]
    def KG(u, v, q): return np.stack([u, v, -(t - 26 + 24 + 1.0) - np.asarray(q, float) - 1.6 * np.cos(np.asarray(u) / 70) - 1.2 * np.cos((np.asarray(v) - 98) / 34)], -1)
    out.append(klettfeld(umriss([(-84, 66), (84, 66), (84, 132), (-84, 132)], 5, 2.0), KG, 1.8, S0, 1.0, 0.74)); out += [biege(abzeichen(82, 50, 'winkel', 0x4b4a3b), KG, -34, 99, 2.0, 0.02), biege(abzeichen(58, 30, 'name', 0x5a5848), KG, 44, 106, 2.0, -0.03)]; sagen('Außentaschen')
    # Kompressionsriemen rundum mit Schnallen, Enden hängen herunter
    for y in ys:
        P, N = riemen([n, m if y > 0 else U2], y); out.append(band(P, N, 25, 1.4, S2, 1.0, 0.88)); T, S, N2 = rahmen(P, N)
        i = int(np.abs(P[:, 0] - (74 if y > 0 else -70)).argmin()); s = 1 if y > 0 else -1; out.append(setze(steckschnalle(25), P[i] + N2[i] * 0.8, (0, 1, 0), (s, 0, 0), N2[i])); q = P[i] + N2[i] * 4 + [-s * 14, 0, 0]; e = kurve([q, q + [-s * 6, -6, -5], q + [-s * 12, -38, -5], q + [-s * 9, -86, -3]], 2.2); out.append(band(e, np.tile([0, 0, -1.0], (len(e), 1)), 24, 1.3, S2, 1.0, 0.88)); out.append(band(kurve([e[-1], e[-1] + [0, -9, -0.6]], 2), np.tile([0, 0, -1.0], (len(kurve([e[-1], e[-1] + [0, -9, -0.6]], 2)), 1)), 25, 3.4, S1, 1.0, 0.88))
    g = kurve([[-40, h / 2 - 2, -14], [-38, h / 2 + 14, -16], [-20, h / 2 + 27, -18], [20, h / 2 + 27, -18], [38, h / 2 + 14, -16], [40, h / 2 - 2, -14]], 2.5); out.append(band(g, einheit(g - [0, h / 2 - 20, -16]), 26, 4.0, S2, 1.0, 0.9)); out.append(setze(karabiner(), (-150, 40, -30), (0, 0, 1), (0, 1, 0), (-1, 0, 0))); sagen('Riemen')
    F = lambda u, v, w: np.stack([np.asarray(u, float), np.asarray(v, float), 155.0 + np.asarray(w, float)], -1); return [biege(dazu(out), F, 0, 262, 0, 0.012)]
# ---------------------------------------------------------------- Lage der Baugruppen in der Bindehaltung (Rumpfsystem), wie src/actors/bindung.js
GRAD = math.pi / 180; _an = lambda P, t, R: (P[0] @ R, P[0] @ A3(t) + P[1]); LAGE = {'chest': (np.eye(3), np.zeros(3)), 'hips': (np.eye(3), A3([0, -80, 0])), 'head': (np.eye(3), A3([0, 525, 0]))}
for s_, S_ in ((-1, 'L'), (1, 'R')):
    LAGE['arm' + S_] = _an(LAGE['chest'], [s_ * 205, 440, 20], rz(s_ * 34 * GRAD) @ rx(18 * GRAD)); LAGE['fore' + S_] = _an(LAGE['arm' + S_], [0, -290, 0], rx(38 * GRAD)); LAGE['thigh' + S_] = _an(LAGE['hips'], [s_ * 100, -20, 0], rz(s_ * 3.5 * GRAD) @ rx(8 * GRAD)); LAGE['shin' + S_] = _an(LAGE['thigh' + S_], [0, -450, 0], rx(-16 * GRAD)); LAGE['foot' + S_] = _an(LAGE['shin' + S_], [0, -440, 0], rx(8 * GRAD))
def lokal(n, g): q = n.kopie(); q.P = (q.P - LAGE[g][1]) @ LAGE[g][0]; return q
def ausschnitt(n, f):
    """Dreiecke, deren Ecken alle f erfüllen"""
    k = f(n.P); T = n.T[k[n.T].all(1)]; u, i = np.unique(T, return_inverse=True); return Netz(n.P[u], i.reshape(-1, 3), C=n.C[u], R=n.R[u])
def ring(punkte, luft, schritt=3.0, glatt=6, start=(0, -1)):
    """geschlossene, straff um Punkte (x, z) gelegte Linie: Fläche F(u, v, w) mit u = Weg ab der Richtung start (positiv nach +x), v = Höhe, w nach außen; dazu die Länge"""
    H = huelle(punkte); H = teile(np.concatenate([H, H[:1]]), schritt)[:-1]
    for _ in range(glatt): H = (np.roll(H, 1, 0) + 2 * H + np.roll(H, -1, 0)) / 4
    m = H.mean(0); i = int(((H - m) @ np.array(start, float) / np.linalg.norm(H - m, axis=1)).argmax()); H = np.roll(H, -i, 0); H = H if H[3, 0] > H[-3, 0] else np.roll(H[::-1], 1, 0); T = np.roll(H, -1, 0) - np.roll(H, 1, 0); N = einheit(np.stack([T[:, 1], -T[:, 0]], 1)); N = N if ((H - m) * N).sum() > 0 else -N; H = H + N * luft
    l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.concatenate([H, H[:1]]), axis=0), axis=1))]); L = l[-1]; H2, N2 = np.concatenate([H, H[:1]]), np.concatenate([N, N[:1]])
    def F(u, v, w): u, v, w = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float), np.asarray(w, float)); q = u % L; g = lambda A, k: np.interp(q, l, A[:, k]); return np.stack([g(H2, 0) + g(N2, 0) * w, v, g(H2, 1) + g(N2, 1) * w], -1)
    return F, L
def klappe(w, h, t, lang, ueber=3.0, farbe=S0, bandb=25, schnalle=True, seed=0, zunge=0):
    """Taschendeckel über einer Tasche (w, h, t): von der Rückwand über die Oberkante nach vorn, Einfassung, Band mit Steckschnalle"""
    K = kurve([[0, h / 2 - 10, 1.0], [0, h / 2 + 1, -1.0], [0, h / 2 + ueber, -t * 0.45], [0, h / 2 - 1, -t - 2.0], [0, h / 2 - lang * 0.5, -t - 4.4], [0, h / 2 - lang, -t - 3.6]], 1.5); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(K, axis=0), axis=1))]); T = tangente(K); N = np.stack([0 * T[:, 0], -T[:, 2], T[:, 1]], 1); N = N if N[len(N) // 2, 1] > 0 else -N; LN = l[-1]
    def F(u, v, q): u, v, q = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float), np.asarray(q, float)); s = np.clip(LN - v, 0, LN); g = lambda A, k: np.interp(s, l, A[:, k]); return np.stack([u, g(K, 1) + g(N, 1) * q, g(K, 2) + g(N, 2) * q], -1)
    b = w / 2 + 2.5; Q = umriss([(-b, 0), (0, -zunge), (b, 0), (b, LN - 3), (-b, LN - 3)] if zunge else [(-b, 0), (b, 0), (b, LN - 3), (-b, LN - 3)], [13, 20, 13, 2, 2] if zunge else [13, 13, 2, 2], 2.0); n = [kissen(Q, 3.0, F, 2.0, 6, 2.0, lambda X, Y: 0.8 * fbm2(X, Y, 0.03, 3, seed + 3), farbe=farbe, tint=1, rau=0.93), einfass(Q, F, 2.0, 8, farbe=S2, tint=1)]
    if schnalle: v = np.linspace(LN - 6, -4, 60); P = F(0 * v, v, 0 * v + 3.4); NN = einheit(F(0 * v, v, 0 * v + 4.4) - P); n.append(band(P, NN, bandb, 1.4, S2, 1.0, 0.88)); T2, S3, N3 = rahmen(P, NN); n += [riegel(P[j], S3[j], T2[j], N3[j], bandb * 0.86, 2.4, 1.5, **FD) for j in (8, 34)]; n.append(setze(steckschnalle(bandb), F(0.0, 2.0, 4.0), (1, 0, 0), (0, 1, 0), (0, 0, -1)))
    return dazu(n)
def klapptasche(w, h, t, seed, lang=46, voll=0.85, baender=(), **o):
    inhalt = sdfkiste((0, -h * 0.03, -t * 0.5 * voll - 0.5), (w / 2 - 6, h / 2 - 6, t * 0.5 * voll), 10.0); inhalt.name = f'kl{voll}'; n, X, nr, (nx, ny, nz) = beutel(w, h, t, inhalt, offen=(), seed=seed, mehr=1.045, luft=1.4, druck=0.05, runden=170, schnitt=rundschnitt(w, h, t, 6, 10, 0.92)); B = n.baum(); e = [(0, j, nz) for j in range(ny + 1)] + [(i, ny, nz) for i in range(1, nx + 1)] + [(nx, j, nz) for j in range(ny - 1, -1, -1)] + [(i, 0, nz) for i in range(nx - 1, 0, -1)]
    return dazu(n, roehre(glaette(teile(kante(X, nr, e + e[:1]), 3), 3)[:-1] + [0, 0, -0.4], 1.6, 7, S2, 1.0, 0.9, zu=True), klappe(w, h, t, lang, seed=seed, **o), gurtbaender(B, (-w / 2 + 6, w / 2 - 6), baender, 0, t + 40, 36) if baender else None)
def koppelschloss():
    """Metallschnalle (Druckverschluss) des Kampfgürtels"""
    g = SU(1.2, kiste(0, 0, -5, 21, 25, 4.6, 3.5), kiste(-30, 0, -4.0, 13, 24, 3.4, 3), kiste(30, 0, -4.0, 13, 24, 3.4, 3)); g = D(g, kiste(-34, 0, -4, 3.0, 20, 9, 1.0), kiste(34, 0, -4, 3.0, 20, 9, 1.0), kiste(0, 0, -10.2, 12, 15, 0.9, 0.8), walze(0, 0, -9.4, 5.2, 3, 'z', 0.5)); h = U(kiste(0, 27, -5, 9, 4.2, 3.4, 1.8), kiste(0, -27, -5, 9, 4.2, 3.4, 1.8))
    return dazu(feld(D(U(g, h), *[kiste(x, y, -8.6, 0.6, 5, 0.6, 0.3) for x in (-6, -3, 0, 3, 6) for y in (-29, 29)]), (-46, -33, -12), (46, 33, 1), 0.6, farbe=0x2a2b2c, rau=0.36))
def koppel():
    n = []; q = np.concatenate([JACKE.P, HOSE.P]); q = q[(q[:, 1] > -30) & (q[:, 1] < 38) & (np.abs(q[:, 0]) < 192)][:, [0, 2]]; F, L = ring(q, 2.0); H = L / 2; sagen = lambda *a: sag('Koppel', *a)
    # Innengürtel mit Schloss vorn, darüber der gepolsterte Kampfgürtel mit einer Reihe Gurtband
    u = np.linspace(-90, 90, 70); P = F(u, 0 * u + 4, 0 * u + 1.5); n.append(band(P, einheit(F(u, 0 * u + 4, 0 * u + 2.5) - P), 45, 3.0, S2, 1.0, 0.88)); n.append(setze(koppelschloss(), F(0.0, 4.0, 4.5), (1, 0, 0), (0, 1, 0), (0, 0, -1)))
    for s in (-1, 1):
        a, b = (58, H + 2) if s > 0 else (-H - 2, -58); Q = umriss([(a, -25), (b, -25), (b, 33), (a, 33)], [1, 12, 12, 1] if s < 0 else [12, 1, 1, 12], 2.0); n += [kissen(Q, 9.0, F, 2.0, 9, 3.2, lambda X, Y: 0.7 * fbm2(X, Y, 0.025, 3, 16), farbe=S0, tint=1, rau=0.93), einfass(Q, F, 3.2, 8, farbe=S2, tint=1), pals(F, a + 12, b - 12, 4, 1, w0=9.0, seed=8 + s, farbe=S2, tint=1.0)]
    sagen('Gürtel', round(L))
    for i, x in enumerate((-104, -146)): n.append(biege(magtasche(51 + i, w=41, h=88, t=25, farbe=0x202120, raus=30, mb=32, mt=17, baender=(24,), lasche=18, kipp=0.02 * (1 - 2 * i)), F, x, -2, 11.5))   # zwei Pistolenmagazine
    n.append(biege(magtasche(53, w=78, h=104, t=30, raus=46, kipp=-0.02, baender=(20, 54)), F, -212, -12, 11.5)); sagen('Magazine')
    n.append(biege(klapptasche(112, 104, 46, 61, 50, baender=()), F, -330, -10, 11.0))
    n.append(biege(klapptasche(96, 92, 40, 62, 40, schnalle=False), F, 330, -4, 11.0))
    # Taschenlampe in der Schlaufe vorn rechts, Karabiner mit Handschuhhalter dahinter
    l = dazu(feld(D(SU(1.0, walze(0, 14, -16, 13.0, 34, 'y', 1.5), walze(0, 50, -16, 16.0, 12, 'y', 2.0)), *[kiste(15.6 * math.cos(a), 50, -16 + 15.6 * math.sin(a), 1.2, 14, 1.2, 0.4) for a in np.arange(10) * math.pi / 5]), (-18, -24, -34), (18, 64, 2), 0.7, farbe=0x232422, rau=0.45)); P = kurve([[-16, 12, 0], [-17, 12, -14], [-9, 12, -30.5], [9, 12, -30.5], [17, 12, -14], [16, 12, 0]], 2); l = dazu(l, band(P, einheit(P - [0, 12, -15]), 34, 1.6, S2, 1.0, 0.9)); n.append(biege(l, F, 100, -10, 10.5, 0.03)); P = F(142.0, 4.0, 11.0); n.append(setze(karabiner(58, 28), P + [0, -26, -2], (1, 0, 0), (0, 1, 0), (0, 0, -1))); sagen('Taschen'); return n
# ---------------------------------------------------------------- Kopf (Kopfsystem: Ursprung Halsansatz, Augen bei y = 148, Nasenspitze z = -115)
KOPF = lies('haupt', 'k0', farbe=(0.5, 0.34, 0.26), rau=0.6); KB = KOPF.baum()
def ell(c, a, p=2.25):
    """Abstand (näherungsweise) zu einem Körper zwischen Kugel und Würfel"""
    c, a = A3(c), A3(a)
    def f(X, Y, Z):
        x, y, z = np.abs(X - c[0]) / a[0], np.abs(Y - c[1]) / a[1], np.abs(Z - c[2]) / a[2]; q = np.maximum((x ** p + y ** p + z ** p) ** (1 / p), 1e-3); g = np.sqrt(((x / q) ** (p - 1) / a[0]) ** 2 + ((y / q) ** (p - 1) / a[1]) ** 2 + ((z / q) ** (p - 1) / a[2]) ** 2); return (q - 1) / np.maximum(g, 1e-6)
    f.c, f.a, f.p = c, a, p; return f
HAUS, HINN = ell((0, 176, 12), (112, 103, 133)), ell((0, 174, 12), (102.5, 94, 123.5)); mixe = lambda a, b, k: a + (b - a) * k
def hkante(x, z): a = np.abs(x); v, h = ss(-72, -28, z), ss(36, 88, z); return mixe(mixe(208, 193, v), 132, h) + 6 * ss(66, 100, a) * v * (1 - h) - 5 * np.exp(-((z + 118) / 26) ** 2) * ss(70, 20, a)   # Unterkante der Schale: vorn über der Stirn, über den Ohren hochgeschnitten, hinten tief
def helmflaeche(ri, oben=(0, 1, 0), H=HAUS):
    """Fläche auf der Helmschale um die Richtung ri: u nach rechts, v nach oben (mm), w nach außen"""
    d = einheit(A3(ri)); e2 = einheit(A3(oben) - d * (A3(oben) @ d)); e1 = np.cross(e2, d); e1 = -e1 if (d[2] < -0.3 and e1[0] < 0) or (d[2] > 0.3 and e1[0] > 0) else e1; t0 = 1 / (np.abs(d / H.a) ** H.p).sum() ** (1 / H.p)
    def F(u, v, w):
        u, v, w = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float), np.asarray(w, float)); lu, r = np.sqrt(u * u + v * v), t0; k = np.where(lu > 1e-6, np.sin(lu / r) / np.maximum(lu, 1e-6), 1 / r); D3 = d * np.cos(lu / r)[..., None] + e1 * (u * k)[..., None] + e2 * (v * k)[..., None]; s = 1 / (np.abs(D3 / H.a) ** H.p).sum(-1) ** (1 / H.p); n = einheit(np.sign(D3) * (np.abs(D3 / H.a)) ** (H.p - 1) / H.a); return H.c + D3 * s[..., None] + n * w[..., None]
    return F
def saum(H, kante_, n=260):
    """geschlossene Linie auf dem Körper H, an der die Schale endet"""
    a = np.linspace(0, 2 * math.pi, n, endpoint=False); s, c = np.sin(a), -np.cos(a); lo, hi = np.full(n, -1.2), np.full(n, 1.5)
    def ort(e): D3 = np.stack([s * np.cos(e), np.sin(e), c * np.cos(e)], 1); return H.c + D3 / ((np.abs(D3 / H.a) ** H.p).sum(1) ** (1 / H.p))[:, None]
    for _ in range(40): m = (lo + hi) / 2; q = ort(m); u = q[:, 1] < kante_(q[:, 0], q[:, 2]); lo, hi = np.where(u, m, lo), np.where(u, hi, m)
    return ort((lo + hi) / 2)
def tarnspray(n, seed=3, f=0.021):
    """mit der Sprühdose aufgetragene Flecken in zwei Tönen, dazu Kratzer bis auf die dunkle Grundfarbe"""
    P = n.P; a, b = fbm(P + 40, f, 3, seed), fbm(P * [1, 1.6, 1] + 300, f * 1.3, 3, seed + 5); k = 1 - 0.42 * ss(0.10, 0.22, a) - 0.20 * ss(0.12, 0.25, b); kr = ss(0.33, 0.42, fbm(P * [1, 5, 1], 0.09, 3, seed + 9)) * 0.5; n.C[:, :3] *= (k * (1 - kr * 0.5))[:, None].astype(np.float32); n.R = np.clip(n.R - 0.12 * kr, 0, 1).astype(np.float32); return n
def helm():
    n = []; sagen = lambda *a: sag('Helm', *a)
    def schale(X, Y, Z):
        a = HAUS(X, Y, Z) - 0.8 * ss(46, 43, np.abs(X)) * ss(228, 240, Y) * 1.0; b = (hkante(X, Z) - Y) * 0.82; u, v = a + 4, b + 4; o = np.minimum(np.maximum(u, v), 0) + np.sqrt(np.maximum(u, 0) ** 2 + np.maximum(v, 0) ** 2) - 4; return np.maximum(o, -HINN(X, Y, Z))
    s = feld(schale, (-120, 118, -128), (120, 286, 152), 1.5, farbe=(0.95, 0.95, 0.92), tint=1, rau=0.86); innen = HINN(s.P[:, 0], s.P[:, 1], s.P[:, 2]) < 1.2; s = tarnspray(s); s.C[innen] = [*lin(0x202120), 0]; s.R[innen] = 0.95; n.append(s)
    K = saum(ell((0, 175, 12), (109.5, 100.5, 130.5)), lambda x, z: hkante(x, z) + 0.5); n.append(roehre(teile(np.concatenate([K, K[:1]]), 2.5)[:-1], 3.4, 9, 0x1c1d1c, 0, 0.7, zu=True)); sagen('Schale')
    # Schienen seitlich, mit Nuten, Schrauben und Gummizügen
    rl = lambda Z: 219 + 0.10 * (Z - 12) - 9 * ss(30, 92, Z)
    def schiene(X, Y, Z): h = HAUS(X, Y, Z); y = Y - rl(Z); g = np.maximum.reduce([h - 8.5, -h - 1, np.abs(y) - 10.5 + 2.5 * ss(56, 74, np.abs(Z - 2)), np.abs(Z - 2) - 76, 60 - X]) ; nut = np.maximum(np.abs(y) - 3.4, 4.2 - h); q = np.maximum(np.maximum(np.abs(np.mod(Z + 6, 19.0) - 9.5) - 2.2, 6.2 - h), np.abs(y) - 12); return np.maximum(np.maximum(g, -nut), -q)
    for v in (1, -1): b = feld(schiene, (58, 186, -80), (126, 236, 84), 0.7, farbe=0x232423, rau=0.55); n.append(b if v > 0 else b.spiegel())
    for v in (1, -1):
        for z in (-58, 62): y = rl(np.array(z)); F = helmflaeche((v, (y - 176) / 112, (z - 12) / 112)); P = F(0.0, 0.0, 8.0); N = einheit(F(0.0, 0.0, 9.0) - P); n.append(setze(feld(D(walze(0, 0, -1, 4.2, 1.8, 'z', 0.6), kiste(0, 0, -3.2, 2.8, 0.55, 1.2, 0.1)), (-5, -5, -4), (5, 5, 1), 0.4, farbe=0x3a3b3b, rau=0.35), P, (0, 0, 1), (0, 1, 0), N))
    # Halterung vorn für das Nachtsichtgerät
    F = helmflaeche((0, 0.42, -1)); hal = D(U(kiste(0, 0, -4, 20, 24, 4.0, 3), kiste(0, 20, -4, 12, 12, 3.6, 3)), kiste(0, -3, -7, 11, 13, 4.5, 1.2), kiste(0, -3, -7, 7.5, 18, 4.5, 1.0), walze(0, 25, -7, 2.4, 3, 'z', 0.2)); hal = dazu(feld(hal, (-22, -26, -10), (22, 34, 1), 0.6, farbe=0x262726, rau=0.45), [feld(D(walze(x, y, -8, 2.6, 1.0, 'z', 0.3), kiste(x, y, -9, 1.8, 0.4, 0.8, 0.1)), (x - 4, y - 4, -10), (x + 4, y + 4, -6), 0.4, farbe=0x404141, rau=0.32) for x, y in ((-15, -18), (15, -18), (0, 25))]); q = hal.kopie(); q.P = F(q.P[:, 0], q.P[:, 1], -q.P[:, 2]); n.append(richtig(q)); sagen('Schienen')
    # Klettflächen: oben zwei Streifen, seitlich, hinten; Leuchte oben, Akkutasche hinten, Schildchen
    FO = helmflaeche((0, 1, 0.05), (0, 0, -1)); kl = lambda P, F, r=6: klettfeld(umriss(P, r, 2.0), F, 1.6, (0.8, 0.8, 0.78), 1.0, 0.62, naehte=False)
    for v in (-1, 1): n.append(kl([(v * 34 - 17, -62), (v * 34 + 17, -62), (v * 34 + 17, 40), (v * 34 - 17, 40)], FO)); FS = helmflaeche((v, 0.62, 0.02)); n.append(kl([(-44, -10), (40, -10), (28, 30), (-34, 30)], FS))
    FH = helmflaeche((0, 0.30, 1)); n.append(kl([(-50, -34), (50, -34), (44, 26), (-44, 26)], FH, 9)); n.append(biege(klapptasche(82, 50, 24, 71, 26, schnalle=False), FH, 0, -2, 1.5)); n.append(biege(abzeichen(38, 19, 'name', 0x4f4e40), helmflaeche((1, 0.62, 0.02)), 2, 10, 1.6)); n.append(biege(abzeichen(38, 24, 'streifen', 0x393a33, 0x6b675a), helmflaeche((-1, 0.62, 0.02)), 0, 10, 1.6))
    bl = dazu(feld(D(SU(1.5, kiste(0, 0, -7, 13, 21, 6.5, 4), kiste(0, 4, -13, 9, 11, 3.0, 2.5)), kiste(0, -14, -14.5, 6, 3, 1.4, 0.6)), (-15, -23, -18), (15, 23, 1), 0.6, farbe=0x24261f, rau=0.5), feld(kiste(0, 4, -14.6, 7, 9, 2.4, 2.0), (-9, -7, -19), (9, 15, -11), 0.6, farbe=0x8d8f86, rau=0.12)); n.append(biege(bl, FO, 0, -28, 0.6)); sagen('Klett')
    for v in (1, -1):   # Gummizüge von der Schiene zum Bügel vorn
        P = [helmflaeche((v, 0.40, 0.42))(0.0, 0.0, 3.0), helmflaeche((v, 0.62, 0.20))(0.0, 0.0, 3.0), helmflaeche((v, 0.70, -0.35))(0.0, 0.0, 3.2), helmflaeche((v, 0.44, -0.62))(0.0, 0.0, 3.0)]; 
        L = kurve(P, 2.0); L = HAUS.c + (L - HAUS.c) * (1 / np.maximum(1e-6, (np.abs((L - HAUS.c) / HAUS.a) ** HAUS.p).sum(1) ** (1 / HAUS.p)))[:, None] * 1.022; n.append(kordel(L, 1.9, 0x2a2b26))
    # Kinnriemen: vier Bänder zum Knoten unter dem Ohr, Kinnschale, Drehrad im Nacken
    for v in (-1, 1):
        kn = [v * 71, 92, 2]
        for A, m in (([v * 97, 204, -46], [v * 80, 150, -26]), ([v * 93, 150, 70], [v * 80, 118, 40])): P = huelle2(teile(kurve([A, m, kn], 3), 5), 2.0, 60, KB); P = glaette(teile(P, 2.5), 4); _, N = auflegen(KB, P, (v, 0, 0), 60); N = glaette(np.where(N @ np.array([v, 0, 0.0])[:, None] > 0.1, N, [v, 0, 0.0]), 8); n.append(band(P, N, 15, 1.4, 0x23241f, 0, 0.9))
        P = huelle2(teile(kurve([kn, [v * 66, 66, -30], [v * 40, 44, -78], [0, 38, -92]], 3), 5), 2.4, 80, KB); P = glaette(teile(P, 2.5), 4); _, N = auflegen(KB, P, einheit(P - [0, 70, 0]), 60); n.append(band(P, glaette(N, 8), 17, 1.5, 0x23241f, 0, 0.9)); i = int(len(P) * 0.42); n.append(setze(steckschnalle(15, s=0.5).lege(np.eye(3) * 0.72), P[i] + N[i] * 1.6, np.cross(tangente(P)[i], N[i]), tangente(P)[i], N[i]))
        n.append(setze(feld(kiste(0, 0, -2, 10, 9, 2.0, 2), (-12, -11, -6), (12, 11, 1), 0.6, farbe=0x1f201e, rau=0.6), kn, (0, 0, 1), (0, 1, 0), (v, 0, 0)))
    KS = helmflaeche((0, -0.35, -1), H=ell((0, 66, -40), (60, 44, 64), 2.0)); q = umriss([(-34, -14), (34, -14), (27, 13), (-27, 13)], 11, 2.0); n.append(kissen(q, 6.5, KS, 2.0, 7, 3.0, farbe=0x262721, rau=0.9)); n.append(steppe(schrumpf(q, 4), KS, 6.0, farbe=0x3a3b33, tint=0))
    HB = helmflaeche((0, -0.12, 1), H=ell((0, 128, 6), (88, 92, 96), 2.1)); q = umriss([(-74, -12), (74, -12), (74, 10), (-74, 10)], 8, 2.0); n.append(kissen(q, 5, HB, 2.0, 5, 3.0, farbe=0x20211f, rau=0.75)); P = HB(0.0, -3.0, 4.0); n.append(setze(feld(D(U(walze(0, 0, -6, 14, 5.5, 'z', 1.5), walze(0, 0, -3, 17, 2.6, 'z', 1.0)), *[kiste(14 * math.cos(a), 14 * math.sin(a), -9, 1.3, 1.3, 4, 0.5) for a in np.arange(16) * math.pi / 8], walze(0, 0, -12, 5, 1.0, 'z', 0.3)), (-19, -19, -13), (19, 19, 1), 0.6, farbe=0x1d1e1d, rau=0.5), P, (1, 0, 0), (0, 1, 0), (0, 0, 1))); sagen('Riemen'); return n
def kopfhoerer():
    """aktiver Gehörschutz an den Schienen: Muscheln mit Deckel, Dichtring, Haltearmen, Kabel, links Bügelmikrofon"""
    def ov(Y, Z, a, b, p=2.7): y, z = np.abs(Y - 134) / a, np.abs(Z - 12) / b; q = np.maximum((y ** p + z ** p) ** (1 / p), 1e-3); return (q - 1) * min(a, b)
    def muschel(X, Y, Z):
        X = X + 0.07 * (Y - 134) * -1; g = np.maximum(ov(Y, Z, 36, 27), np.abs(X - 92) - 11); g = SU(5.0, lambda *_: g, lambda *_: np.maximum(ov(Y, Z, 29.5, 20.5), np.abs(X - 102) - 11.5) - 1.0)(X, Y, Z); r_ = np.abs(ov(Y, Z, 24, 15)) - 1.2; g = np.maximum(g, -np.maximum(r_, 111.6 - X)); g = np.maximum(g, -np.maximum(np.abs(X - 94.5) - 0.7, -ov(Y, Z, 34.4, 25.4))); return np.maximum(g, -np.maximum(np.maximum(np.abs(Y - 134) - 9, np.abs(Z - 12) - 1.0), 112 - X)) - 0.4
    ring_ = lambda X, Y, Z: np.sqrt(np.maximum(np.abs(ov(Y, Z, 31, 22)) - 1.5, 0) ** 2 + np.maximum(np.abs(X - 77) - 3.0, 0) ** 2) - 5.0
    n = []
    for v in (1, -1):
        m = feld(muschel, (78, 94, -20), (118, 174, 44), 0.7, farbe=(0.72, 0.72, 0.68), tint=1, rau=0.62); d = feld(ring_, (66, 90, -22), (86, 178, 46), 0.9, farbe=0x1a1b1a, rau=0.55); a = dazu(roehre(kurve([[99, 158, 12], [105, 176, 12], [103, 196, 10], [101, 214, 6]], 1.5), 2.6, 9, 0x2b2c2c, 0, 0.35), feld(kiste(101, 214, 6, 6, 8, 11, 2), (93, 204, -7), (109, 224, 19), 0.6, farbe=0x202120, rau=0.5), feld(D(kiste(103, 158, 12, 5, 7, 7, 2), walze(107.6, 158, 12, 3, 1.2, 'x', 0.3)), (96, 149, 3), (110, 167, 21), 0.5, farbe=0x202120, rau=0.5)); g = dazu(m, d, a); n.append(g if v > 0 else g.spiegel())
        k = kurve([[v * 96, 100, 26], [v * 90, 78, 40], [v * 84, 40, 58], [v * 88, 0, 66], [v * 98, -34, 62]], 2.0); n.append(roehre(k, 1.7, 7, 0x191a19, 0, 0.55))
    P = kurve([[-108, 116, -4], [-107, 100, -26], [-96, 82, -62], [-74, 74, -92], [-52, 72, -108]], 1.5); n += [roehre(P, 1.9, 8, 0x1c1d1c, 0, 0.5), feld(SU(2, ell((-44, 72, -111), (13, 8.0, 7.0), 2.4), ell((-52, 72, -108), (5, 4, 4), 2)), (-60, 62, -120), (-29, 82, -101), 0.6, farbe=0x161716, rau=0.95), feld(walze(-108, 118, -3, 8, 5, 'x', 1.5), (-115, 108, -13), (-100, 128, 7), 0.6, farbe=0x202120, rau=0.5)]; return n
def brille():
    """Schutzbrille: weicher Rahmen mit Lüftungsschlitzen, getönte Scheibe, breites Gummiband mit Schiebern"""
    G = ell((0, 146, -8), (86, 72, 100), 2.3); form_ = lambda X, Y, r=0, ob=0: np.maximum(np.maximum(np.abs(X) - 72 + r, Y - 180 + r - ob), 116 + r + 13 * ss(26, 0, np.abs(X)) - Y)
    def rund(X, Y, r): x, y = np.abs(X), Y; a = np.maximum(x - (72 - r) + 16, 0); b = np.maximum(np.abs(y - 148.5) - (31.5 - r) + 16, 0); k = np.sqrt(a * a + b * b) - 16; return np.maximum(k, 118 + r + 15 * ss(24, 0, x) - y)
    ra = lambda X, Y, Z: np.maximum.reduce([np.abs(G(X, Y, Z) + 3) - 7.5, rund(X, Y, 0), Z + 24, -(rund(X, Y, 8.5))]) ; sl = lambda X, Y, Z: np.maximum(np.maximum(np.abs(np.mod(X + 6, 12.0) - 6) - 2.6, np.abs(G(X, Y, Z) + 1) - 2.2), np.abs(np.abs(Y - 147) - 31) - 4)
    n = [feld(lambda X, Y, Z: np.maximum(ra(X, Y, Z), -sl(X, Y, Z)) - 0.5, (-78, 110, -118), (78, 186, -20), 1.0, farbe=0x1b1c1b, rau=0.7), feld(lambda X, Y, Z: np.maximum(np.maximum(np.abs(G(X, Y, Z) - 1.4) - 1.2, rund(X, Y, 6.5)), Z + 26) - 0.3, (-72, 116, -116), (72, 182, -22), 1.0, farbe=0x101314, rau=0.07), feld(lambda X, Y, Z: np.maximum.reduce([np.abs(G(X, Y, Z) + 11) - 4.5, rund(X, Y, 2), Z + 22, -(rund(X, Y, 12))]) - 0.6, (-78, 110, -112), (78, 186, -18), 1.1, farbe=0x26271f, rau=0.98)]
    for v in (-1, 1):
        P = huelle2(teile(kurve([[v * 73, 150, -44], [v * 84, 156, -14], [v * 92, 162, 40], [v * 62, 168, 96], [0, 170, 116]], 3), 5), 3.0, 60, KB); P = glaette(teile(P, 2.5), 5); N = einheit((P - [0, 0, 10]) * [1, 0, 1]); n.append(band(P, N, 36, 1.8, (0.7, 0.7, 0.66), 1.0, 0.92)); T, S, N2 = rahmen(P, N)
        for o in (-11, 11): n.append(stiche(P + S * o + N2 * 1.8, N2, **FD))
        i = 10; n.append(setze(leiterschnalle(36, s=0.6), P[i] + N2[i] * 1.0, S[i], T[i], N2[i])); n.append(feld(kiste(v * 73, 149, -38, 5, 17, 9, 3), (v * 73 - 7, 130, -49), (v * 73 + 7, 168, -27), 0.7, farbe=0x1b1c1b, rau=0.65))
    return n
def nachtsicht():
    """hochgeklapptes Nachtsichtgerät mit zwei Röhren am Helm"""
    F = helmflaeche((0, 0.42, -1)); p = F(0.0, 8.0, 8.0); o, y, z = p; n = [feld(SU(2.0, kiste(0, 6, -10, 9, 14, 9, 3), kiste(0, 22, -20, 7, 9, 12, 3), walze(0, 26, -30, 7, 16, 'x', 1.5)), (-20, -12, -42), (20, 38, 2), 0.7, farbe=0x272827, rau=0.45)]
    for v in (-1, 1):
        rohr = U(walze(0, 0, 0, 17.5, 28, 'y', 2.0), walze(0, 34, 0, 19.0, 9, 'y', 1.5), walze(0, -34, 0, 15.5, 12, 'y', 2.0), walze(0, 46, 0, 16.0, 5, 'y', 1.0)); rohr = D(rohr, walze(0, 53, 0, 12.5, 6, 'y', 0.8), walze(0, -48, 0, 11.0, 6, 'y', 0.8), *[kiste(19.0 * math.cos(a), 34, 19.0 * math.sin(a), 1.1, 6, 1.1, 0.3) for a in np.arange(20) * math.pi / 10], *[kiste(15.6 * math.cos(a), -37, 15.6 * math.sin(a), 0.9, 6, 0.9, 0.3) for a in np.arange(16) * math.pi / 8])
        q = dazu(feld(rohr, (-20, -48, -20), (20, 52, 20), 0.8, farbe=0x222322, rau=0.5), feld(ell((0, 46, 0), (12.8, 3.5, 12.8), 2), (-13, 42, -13), (13, 50, 13), 0.8, farbe=0x0d1512, rau=0.05), feld(ell((0, -42, 0), (11.2, 3.0, 11.2), 2), (-12, -46, -12), (12, -38, 12), 0.8, farbe=0x101411, rau=0.06)); q.lege(rx(-1.05), (v * 33, 44, -46)); n.append(q); n.append(feld(kiste(v * 17, 30, -34, 9, 7, 8, 2.5), (v * 17 - 10, 21, -44), (v * 17 + 10, 39, -24), 0.7, farbe=0x272827, rau=0.45))
    return [dazu(n).lege(rx(0.10), (0, y - 4, z + 2))]
def nachaussen(P, N): return N * np.sign((N[:, [0, 2]] * (P[:, [0, 2]] - [0, 12])).sum(1).mean())
def strickfalten(P, Q, koerper):
    """Falten der Sturmhaube: am Hals schiebt sich der Strick zu ringförmigen, auslaufenden Wülsten zusammen, vom Kinn läuft eine Hängefalte hinter das Ohr, von der Nase Zugfalten zum Kiefer. Zum Schluss liegt der Stoff überall mindestens 1,8 mm über der Haut"""
    kamm = lambda f: np.sqrt(np.sin(math.pi * f) ** 2 + 0.05) - 0.22   # runder Rücken, schmales Tal
    x, y, z = P.T; a = np.arctan2(x, -(z - 14)); b = a * 86; N = nachaussen(P, normalen(P, drei(Q))); hinten = ss(0.9, 2.3, np.abs(a)); w = fbm(P / 62.0, 1.0, 2, 5); w = (w - w.mean()) / (w.std() + 1e-9); w2 = fbm(P / 48.0 + 9.0, 1.0, 2, 11); w2 = (w2 - w2.mean()) / (w2.std() + 1e-9)
    oben = 30 + 50 * hinten + 9 * w2; ph = y / 17.5 + 0.95 * np.sin(a + 0.6) + 0.5 * np.sin(2 * a + 2.1) + 0.62 * w; h = 4.0 * ss(oben, oben - 34, y) * (0.12 + 0.88 * ss(-0.6, 0.9, w2)) * kamm(ph)
    for s in (-1, 1):
        u, v = ((s * b - 15) * 81 - (y - 104) * 43) / 91.7, ((s * b - 15) * 43 + (y - 104) * 81) / 91.7; h = h + 1.3 * ss(8, 34, u) * ss(100, 58, u) * ss(27, 8, np.abs(v)) * kamm((v + 1.6 * w) / (9 + 0.12 * u) + 0.2 * s)   # Zug über die Wange
        u, v = ((s * b - 12) * 88 + (y - 30) * 56) / 104.3, (-(s * b - 12) * 56 + (y - 30) * 88) / 104.3; h = h + 3.0 * ss(12, 44, u) * ss(128, 78, u) * ss(24, 7, np.abs(v)) * kamm((v + 2.2 * w) / (15 + 0.05 * u) + 0.5)   # vom Kinn hinter das Ohr
    P = P + N * h[:, None]
    for _ in range(2):
        f, g = koerper(P); P = P + g * np.maximum(0, 1.8 - f)[:, None]
    return P
def haube():
    """Sturmhaube: gespannter Strickstoff, der Nase und Kinn überbrückt, mit Falten am Hals; Öffnung für die Augen"""
    na, ys = 150, np.concatenate([np.arange(-46, 238, 4.0), [241, 245, 249, 252, 255, 257]]); a = np.linspace(-math.pi, math.pi, na, endpoint=False); from mathutils import Vector
    R = np.zeros((len(ys), na)); mz = lambda y: 6 + 10 * ss(20, 90, y)
    for j, y in enumerate(ys):
        for i, w in enumerate(a): d = Vector((math.sin(w), 0, -math.cos(w))); o = Vector((0, y, mz(y))); q = KB.ray_cast(o + d * 200, -d, 200)[0]; R[j, i] = 0 if q is None else (q - o).length
    R[R < 5] = 6; H = R + 2.5 + (1.8 * ss(34, 56, ys) * ss(122, 104, ys))[:, None] * ss(1.5, 0.7, np.abs(a))[None]; X = H.copy()   # vor Mund und Nase steht der Stoff etwas ab
    for _ in range(260): g = (np.roll(X, 1, 1) + np.roll(X, -1, 1) + np.vstack([X[1:], X[-1:]]) + np.vstack([X[:1], X[:-1]])) / 4; X = np.where((ys > 214)[:, None], H, np.maximum(H, g * 0.6 + X * 0.4))
    X = np.where((ys < 8)[:, None], X + 5 * ss(8, -40, ys)[:, None], X); P = np.stack([X * np.sin(a), np.repeat(ys[:, None], na, 1), mz(ys)[:, None] - X * np.cos(a)], -1); I2 = np.arange(len(ys) * na).reshape(len(ys), na); b, c = I2[:-1], I2[1:]; Q = np.stack([b, np.roll(b, -1, 1), np.roll(c, -1, 1), c], -1).reshape(-1, 4); M = P.reshape(-1, 3)[Q].mean(1)
    auge = (M[:, 2] < -20) & ((np.abs(M[:, 0]) / 66) ** 3 + (np.abs(M[:, 1] - 150) / 21) ** 3 < 1); Q = Q[~auge]; P = P.reshape(-1, 3).copy()
    rand_, zahl = np.unique(np.sort(np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]), 1), axis=0, return_counts=True); rand_ = rand_[zahl == 1]; m = P[rand_].mean(1); rand_ = rand_[(m[:, 1] > 100) & (m[:, 1] < 200)]; nb = {}; [(nb.setdefault(p, []).append(q), nb.setdefault(q, []).append(p)) for p, q in rand_.tolist()]; ro = np.array(list(nb)); links, rechts = np.array([nb[k][0] for k in ro]), np.array([nb[k][-1] for k in ro])
    for _ in range(60): P[ro] = P[ro] * 0.5 + (P[links] + P[rechts]) * 0.25
    nahe = [set(ro.tolist())]; alle = np.unique(np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]]), axis=0); innen = np.unique(alle[np.isin(alle[:, 0], ro) | np.isin(alle[:, 1], ro)]); innen = np.unique(alle[np.isin(alle[:, 0], innen) | np.isin(alle[:, 1], innen)]); innen = np.setdiff1d(innen, ro)
    for _ in range(40): su, za = np.zeros_like(P), np.zeros(len(P)); [(np.add.at(su, alle[:, a], P[alle[:, b]]), np.add.at(za, alle[:, a], 1)) for a, b in ((0, 1), (1, 0))]; P[innen] = P[innen] * 0.5 + su[innen] / za[innen][:, None] * 0.5
    def koerper(x):
        f, g = np.empty(len(x)), np.empty_like(x)
        for i in range(len(x)): q, m, _, _ = KB.find_nearest(Vector(x[i])); m = np.array(m); d = x[i] - np.array(q); s = d @ m; f[i] = s if abs(s) < 14 else 14.0; g[i] = m
        return f, g
    P0, N0 = P.copy(), nachaussen(P, normalen(P, drei(Q))); fest = P[:, 1] > 206; st = Stoff(P, Q, 1.022, biege=0.75, seed=81); zug = 1 + 0.05 * ss(70, 10, P[:, 1]) ; st.C = [(k, l * zug[k].mean(1), a_, b_) for k, l, a_, b_ in st.C]; X = merke('haube', lambda: st.rechne(110, koerper, 1.8, 0.0, fest, seed=81, stoss=0.2), 8); X = X.copy(); innen2 = np.setdiff1d(np.unique(Q), ro); innen2 = innen2[P0[innen2, 1] < 204]
    for r_ in range(70):   # Strick ist glatt und gespannt: Er überbrückt Lippen und Nasenflügel wie ein Zelt, ohne in die Haut zu geraten
        su, za = np.zeros_like(X), np.zeros(len(X)); [(np.add.at(su, alle[:, a], X[alle[:, b]]), np.add.at(za, alle[:, a], 1)) for a, b in ((0, 1), (1, 0))]; X[innen2] = X[innen2] * 0.45 + su[innen2] / za[innen2][:, None] * 0.55
        if r_ < 63: X[innen2] += (N0 * np.maximum(0, -0.4 - ((X - P0) * N0).sum(1))[:, None])[innen2]
        if r_ % 3 == 2 and r_ < 66: f, g = koerper(X); X[innen2] += (g * np.maximum(0, 2.0 - f)[:, None])[innen2]
    F3, FQ = feiner(X, Q, 1); u, k = np.unique(FQ, return_inverse=True); F3, FQ = F3[u], k.reshape(-1, 4); F3 = strickfalten(F3, FQ, koerper); V, T = dicker(F3, FQ, 1.4); n = [Netz(V, T, (0.55, 0.55, 0.52), 1.0, 0.97)]
    o = P0[:, 1] > 256.5; r_ = X[o]; m_ = r_.mean(0); K_ = np.concatenate([r_] + [m_ + (r_ - m_) * k + [0, h, 0] for k, h in ((0.66, 1.8), (0.33, 2.8))] + [m_[None] + [0, 3.1, 0]]); w_ = len(r_); i_ = np.arange(w_); j_ = np.roll(i_, -1); n.append(richtig(Netz(K_, np.concatenate([np.stack([i_ + k * w_, j_ + k * w_, j_ + k * w_ + w_], 1) for k in range(2)] + [np.stack([i_ + k * w_, j_ + k * w_ + w_, i_ + k * w_ + w_], 1) for k in range(2)] + [np.stack([i_ + 2 * w_, j_ + 2 * w_, 0 * i_ + 3 * w_], 1)]), (0.55, 0.55, 0.52), 1.0, 0.97)))   # Scheitel schließen
    # Saum um die Öffnung
    e = np.sort(np.concatenate([FQ[:, [0, 1]], FQ[:, [1, 2]], FQ[:, [2, 3]], FQ[:, [3, 0]]]), 1); e, z = np.unique(e, axis=0, return_counts=True); e = e[z == 1]; m = F3[e].mean(1); e = e[(m[:, 1] > 100) & (m[:, 1] < 200)]; nb = {}; [(nb.setdefault(p, []).append(q), nb.setdefault(q, []).append(p)) for p, q in e.tolist()]; s0 = e[0, 0]; weg = [s0]; vor = None
    while True:
        w = [q for q in nb[weg[-1]] if q != vor]
        if not w or w[0] == s0: break
        vor = weg[-1]; weg.append(w[0])
    L = F3[weg]; L = glaette(teile(np.concatenate([L, L[:1]]), 2.0), 3)[:-1]; n.append(roehre(L, 2.1, 8, (0.45, 0.45, 0.42), 1.0, 0.97, zu=True)); return n
# ---------------------------------------------------------------- Arme und Beine (im System des jeweiligen Glieds)
def versetzt(f, M, t): M, t = np.asarray(M, float), A3(t); return lambda X, Y, Z: f(*[(X - t[0]) * M[0, i] + (Y - t[1]) * M[1, i] + (Z - t[2]) * M[2, i] for i in range(3)])
def schraube(r=3.4): return feld(D(walze(0, 0, -0.8, r, 1.5, 'z', 0.5), kiste(0, 0, -2.6, r * 0.62, 0.5, 1.0, 0.1), kiste(0, 0, -2.6, 0.5, r * 0.62, 1.0, 0.1)), (-r - 1, -r - 1, -3), (r + 1, r + 1, 1), 0.35, farbe=0x3c3d3d, rau=0.35)
def gliedring(n, y0, y1, luft=1.5, mitte=(0, 0), r=130, **o):
    q = n.P[(n.P[:, 1] > y0) & (n.P[:, 1] < y1)][:, [0, 2]]; return ring(q[np.linalg.norm(q - np.array(mitte), axis=1) < r], luft, **o)
def holster():
    """Pistole im Kunststoffholster auf der Beinplatte, am Gürtel aufgehängt"""
    B_ = lokal(HOSE, 'thighR'); F, L = gliedring(B_, -172, -78, 1.0, (0, 0), 125); u0 = L * 0.262; n = []; mx = F(u0, -120.0, 0.0)[0]; X0 = mx + 30.0
    Q = umriss([(u0 - 52, -196), (u0 + 48, -196), (u0 + 54, -60), (u0 + 26, 34), (u0 - 26, 34), (u0 - 56, -60)], [20, 20, 30, 14, 14, 30], 2.0); n += [kissen(Q, 6.0, F, 2.0, 8, 3.0, farbe=S1, tint=1, rau=0.93), einfass(Q, F, 3.0, 8, farbe=S2, tint=1)]
    for k in (-14, 14): v = np.linspace(-150, 60, 80); P = F(u0 + k, v, 0 * v + 6.5); n.append(band(P, einheit(F(u0 + k, v, 0 * v + 7.5) - P), 22, 1.5, S2, 1.0, 0.88))
    c = lambda y, z: (X0, y, z); halt = lambda X, Y, Z: SU(3, kiste(X0 - 20.5, -112, 4, 3.4, 44, 27, 2.5), kiste(X0 - 15, -100, 4, 6, 14, 14, 4))(X, Y, Z)
    innen = U(kiste(X0, -110, 1, 14.2, 100, 15.5, 3), kiste(X0, -110, 22, 13.0, 34, 14, 5)); huel = SU(6, kiste(X0, -138, 1, 17.6, 66, 19.4, 6), kiste(X0, -112, 26, 16.0, 34, 13, 7), kiste(X0, -186, 10, 19.0, 26, 20, 8)); huel = D(1 and huel, innen, kiste(X0, -60, 50, 30, 32, 26, 6)); rippe = lambda X, Y, Z: np.maximum(huel(X, Y, Z) - 1.8, np.minimum(np.abs(Y + 78) - 3.0, np.maximum(np.abs(Z + 17) - 2.4, Y + 90)))
    n.append(feld(lambda X, Y, Z: np.maximum(SU(1.5, huel, rippe, halt)(X, Y, Z), -innen(X, Y, Z)), (X0 - 26, -216, -28), (X0 + 26, -62, 46), 0.9, farbe=0x232523, rau=0.5))
    for y in (-100, -132, -164): n.append(setze(schraube(), (X0 + 17.0, y, -14), (0, 0, 1), (0, 1, 0), (1, 0, 0)))
    n.append(setze(schraube(4.2), (X0 + 16.5, -118, 26), (0, 0, 1), (0, 1, 0), (1, 0, 0))); n.append(feld(SU(2, kiste(X0, -52, -14, 18.5, 5, 7, 3), kiste(X0 + 17.5, -62, -6, 2.4, 14, 9, 2), kiste(X0 - 17.5, -62, -6, 2.4, 14, 9, 2)), (X0 - 24, -80, -26), (X0 + 24, -44, 8), 0.8, farbe=0x282a28, rau=0.5))
    # Pistole: Verschluss, Visier, Griff mit rauer Fläche, Magazinboden
    ver = D(kiste(X0, -88, 0, 12.6, 60, 13, 2.2), *[kiste(X0 + s * 12.8, y, -1, 1.0, 1.1, 10, 0.3) for s in (-1, 1) for y in np.arange(-60, -34, 4.4)]); vis = D(kiste(X0, -36, -15.5, 11, 3.6, 3.4, 1), kiste(X0, -36, -19, 2.0, 6, 3.4, 0.4)); rahm = SU(4, kiste(X0, -84, 19, 11.4, 52, 8, 3), kiste(X0, -36, 24, 10.5, 7, 9, 5)); M = rx(-0.31); g0 = (X0, -58, 62); griff = versetzt(kiste(0, 0, 0, 14.6, 25, 46, 9), M, g0); boden = versetzt(SU(1, kiste(0, 0, 47, 14.8, 27, 5, 3), kiste(0, -10, 50, 12, 14, 5, 3)), M, g0)
    def rauh(X, Y, Z): g = griff(X, Y, Z); m = np.abs(X - X0) - 11; return g - 0.5 * (np.sin(Y * 2.2 + Z * 0.8) * np.sin(Z * 2.2 - Y * 0.8) > 0.1) * ss(26, 32, Z) * ss(102, 96, Z) * (np.abs(g) < 3)
    n.append(feld(U(ver, vis), (X0 - 15, -92, -22), (X0 + 15, -26, 16), 0.6, farbe=0x1d1e20, rau=0.38)); n.append(feld(lambda X, Y, Z: SU(6, rahm, rauh)(X, Y, Z), (X0 - 17, -92, 8), (X0 + 17, -14, 116), 0.75, farbe=0x222324, rau=0.62)); n.append(feld(boden, (X0 - 17, -92, 92), (X0 + 17, -8, 128), 0.7, farbe=0x191a1b, rau=0.55)); n.append(feld(U(kiste(X0, -34, 12, 4.2, 6, 5, 1.5), kiste(X0 - 13.2, -66, 14, 1.4, 9, 2.6, 0.8)), (X0 - 17, -78, 4), (X0 + 7, -26, 20), 0.6, farbe=0x18191a, rau=0.45)); return n
def holriemen():
    """breites Gummiband um den Oberschenkel mit Schnalle"""
    B_ = lokal(HOSE, 'thighR'); F, L = gliedring(B_, -152, -112, 1.2, (0, 0), 125); u = np.linspace(0, L, 200); P = F(u, 0 * u - 132, 0 * u); N = einheit(F(u, 0 * u - 132, 0 * u + 1) - P); n = [band(P, N, 38, 2.0, S2, 1.0, 0.92, enden=False)]
    for o in (-13, 0, 13): n.append(stiche(F(u, 0 * u - 132 + o, 0 * u + 2.0), N, **FD))
    k = 0.10 * L; n.append(setze(steckschnalle(38, s=0.7), F(k, -132.0, 2.2), F(k, -131.0, 2.2) - F(k, -133.0, 2.2), F(k + 1, -132.0, 2.2) - F(k - 1, -132.0, 2.2), F(k, -132.0, 3.2) - F(k, -132.0, 2.2))); return n
def knie():
    """Knieschützer: harte Kappe mit Rippen auf gepolstertem, eingefasstem Stoff"""
    K = ell((0, -14, -30), (62, 84, 62), 2.35); d2 = lambda X, Y, a, b, p=3.0: ((np.abs(X) / a) ** p + (np.abs(Y + 14) / b) ** p) ** (1 / p) * np.minimum(a, b) - np.minimum(a, b)
    def pol(X, Y, Z): g = d2(X, Y, 60 + 0 * Y, 84); return np.maximum(np.maximum(np.abs(K(X, Y, Z) - 2) - 7 * np.sqrt(np.clip(-g / 12, 0.05, 1)), g), Z + 20) - 0.8
    def kap(X, Y, Z):
        h = K(X, Y, Z) - 9; g = d2(X, Y - 0, 45 - 6 * ss(-30, -90, Y), 64); ho = 4.0 + 3.0 * ss(0, -14, g) + 1.8 * ss(-2, 2, np.minimum(np.abs(np.abs(Y + 14) - 27) - 10, 60)) * -1 * ss(28, 22, np.abs(X)) + 2.2 * np.maximum(0, 1 - np.abs(g + 6) / 3.2); k = np.mod(Y + X * 0 + 100, 9.0) - 4.5; ho = ho - 1.5 * ss(1.6, 0.8, np.abs(k)) * ss(20, 16, np.abs(X)) * ss(24, 20, np.abs(Y + 14)); return np.maximum(np.maximum(np.abs(h - ho / 2) - ho / 2, g), Z + 40) - 0.8
    n = [feld(pol, (-66, -104, -108), (66, 76, -14), 1.1, farbe=S1, tint=1, rau=0.95), feld(kap, (-52, -86, -120), (52, 58, -36), 0.8, farbe=0x2a2c28, rau=0.6)]; a = np.linspace(0, 2 * math.pi, 220, endpoint=False); X, Y = 60 * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / 3), -14 + 84 * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / 3); lo, hi = np.full(220, -130.0), np.full(220, -22.0)
    for _ in range(30): m = (lo + hi) / 2; q = K(X, Y, m) > 2; lo, hi = np.where(q, m, lo), np.where(q, hi, m)
    R_ = np.stack([X, Y, np.minimum((lo + hi) / 2, -24)], 1); R_ = glaette(teile(np.concatenate([R_, R_[:1]]), 2.5), 3)[:-1]; n.append(roehre(R_, 3.0, 9, S2, 1.0, 0.92, zu=True))
    for x, y in ((-34, 30), (34, 30), (-30, -60), (30, -60)):
        z = -130.0
        for _ in range(400):
            if K(np.array(float(x)), np.array(float(y)), np.array(z)) < 12: break
            z += 0.3
        n.append(setze(schraube(3.8), (x, y, z), (1, 0, 0), (0, 1, 0), einheit(A3([x * 0.9, (y + 14) * 0.5, -60]))))
    return n
def knieriemen():
    B_ = lokal(HOSE, 'shinR'); B_ = ausschnitt(B_, lambda P: (np.abs(P[:, 0]) < 100) & (np.abs(P[:, 2]) < 110)); n = []
    for y, h in ((26, 32), (-60, 32)):
        F, L = gliedring(B_, y - h / 2 - 3, y + h / 2 + 3, 1.4, (0, 0), 110); u = np.linspace(L * 0.13, L * 0.87, 150); P = F(u, 0 * u + y, 0 * u); N = einheit(F(u, 0 * u + y, 0 * u + 1) - P); n.append(band(P, N, h, 1.8, 0x23241f, 0, 0.93))
        for o in (-10, -3.3, 3.3, 10): n.append(stiche(F(u, 0 * u + y + o, 0 * u + 1.8), N, farbe=0x34352e, tint=0))
        k = 0.235 * L; n.append(setze(leiterschnalle(h, s=0.65), F(k, float(y), 2.0), F(k, y + 1.0, 2.0) - F(k, y - 1.0, 2.0), F(k + 1, float(y), 2.0) - F(k - 1, float(y), 2.0), F(k, float(y), 3.0) - F(k, float(y), 2.0)))
    return n
def armklett():
    """Klettfläche am Oberarm mit Flagge und Truppenzeichen, darüber die Naht der Ärmeltasche"""
    B_ = ausschnitt(lokal(JACKE, 'armR'), lambda P: (P[:, 1] < 10) & (P[:, 1] > -230) & (np.linalg.norm(P[:, [0, 2]], axis=1) < 100)); n = []; R_ = [gliedring(B_, y - 9, y + 9, 0.8, (0, 0), 95) for y in np.arange(-170, -30, 14.0)]; ys = np.arange(-170, -30, 14.0)
    def F(u, v, w): u, v, w = np.broadcast_arrays(np.asarray(u, float), np.asarray(v, float), np.asarray(w, float)); k = np.clip((v - ys[0]) / 14.0, 0, len(ys) - 1.001); i = k.astype(int); f = (k - i)[..., None]; A = np.stack([q[0](q[1] * 0.25 + u, v, w) for q in R_]); g = np.indices(u.shape); return A[(i, *g)] * (1 - f) + A[(i + 1, *g)] * f
    n.append(klettfeld(umriss([(-42, -158), (42, -158), (44, -50), (-44, -50)], 6, 2.0), F, 2.0, S0, 1.0, 0.72)); n.append(biege(abzeichen(72, 42, 'streifen', 0x3f4138, 0x8a8472), F, 0, -78, 2.2)); n.append(biege(abzeichen(52, 46, 'winkel', 0x4b4a3b), F, 0, -128, 2.2, 0.02)); return n
def uhr():
    """Uhr über der Manschette am linken Handgelenk"""
    B_ = ausschnitt(lokal(JACKE, 'foreL'), lambda P: (P[:, 1] < -190) & (P[:, 1] > -262) & (np.linalg.norm(P[:, [0, 2]], axis=1) < 70)); F, L = gliedring(B_, -240, -214, 1.0, (0, 0), 70); u = np.linspace(0, L, 120); P = F(u, 0 * u - 227, 0 * u); N = einheit(F(u, 0 * u - 227, 0 * u + 1) - P); k = L * 0.02; n = [band(P, N, 23, 2.4, 0x20211f, 0, 0.8, enden=False, rippen=0.25)]
    g = D(SU(2, kiste(0, 0, -7, 20, 22, 6.5, 6), kiste(0, 0, -10, 17, 18, 4.5, 6)), kiste(0, 0, -15, 14, 12.5, 1.8, 2.5), kiste(0, 16.4, -14.6, 10, 1.0, 0.8, 0.3), kiste(0, -16.4, -14.6, 10, 1.0, 0.8, 0.3)); g = U(g, *[kiste(s * 20.5, y, -7, 2.0, 3.2, 2.6, 1.0) for s in (-1, 1) for y in (-10, 0, 10)]); z = [quader((x, 0.0, -13.3), (2.6, 5.4, 0.35), 0.3, 0.4, farbe=0x8f9a86, rau=0.3) for x in (-9.6, -3.4, 3.4, 9.6)]
    n.append(setze(dazu(feld(g, (-24, -24, -17), (24, 24, 1), 0.6, farbe=0x232422, rau=0.5), quader((0, 0, -12.6), (13.8, 12.2, 0.8), 0.6, 0.5, farbe=0x10130f, rau=0.08), z), F(k, -227.0, 0.6), F(k + 1, -227.0, 0.6) - F(k - 1, -227.0, 0.6), F(k, -226.0, 0.6) - F(k, -228.0, 0.6), F(k, -227.0, 1.6) - F(k, -227.0, 0.6))); return n
GRUPPE = {'weste': 'chest', 'rucksack': 'chest', 'koppel': 'chest', 'helm': 'head', 'kopfhoerer': 'head', 'brille': 'head', 'nachtsicht': 'head', 'haube': 'head', 'holster': 'thighR', 'holriemen': 'thighR', 'knie': 'shinR', 'knieriemen': 'shinR', 'armklett': 'armR', 'uhr': 'foreL'}   # System, in dem das Teil gebaut ist
KOPFTEILE = ('helm', 'kopfhoerer', 'brille', 'nachtsicht', 'haube', 'kopf')
KOPFBILD = dict(winkel=(0, 55, 115, 180), hoch=300, mitte=(0, 150, 0), gross=(460, 520))
BAU = {'weste': weste, 'rucksack': rucksack, 'koppel': koppel, 'helm': helm, 'kopfhoerer': kopfhoerer, 'brille': brille, 'nachtsicht': nachtsicht, 'haube': haube, 'holster': holster, 'holriemen': holriemen, 'knie': knie, 'knieriemen': knieriemen, 'armklett': armklett, 'uhr': uhr}
ANSICHT = {'rucksack': dict(winkel=(180, 225, 90), hoch=560), 'koppel': dict(winkel=(0, -70, 180), hoch=330, mitte=(0, 0, 0), gross=(620, 420)), **{k: KOPFBILD for k in KOPFTEILE}, 'holster': dict(winkel=(90, 40, 180), hoch=420, mitte=(20, -90, 10), gross=(520, 620)), 'knie': dict(winkel=(0, 60, 150), hoch=330, mitte=(0, -20, -20), gross=(480, 520)), 'armklett': dict(winkel=(90, 40), hoch=300, mitte=(0, -110, 0), gross=(480, 520)), 'uhr': dict(winkel=(0, 60, -60), hoch=150, mitte=(0, -215, 0), gross=(480, 420))}
MIT = {'holster': ['holriemen'], 'knie': ['knieriemen']}
if TEILE[0].startswith('schau:'):   # fertige Teile zusammen ansehen: schau:helm+haube+…:Gruppe
    _, w, g_ = (TEILE[0] + ':chest').split(':')[:3]; L_ = [Netz(d['P'], d['T'], C=d['C'], R=d['R']) for d in (pickle.load(open(os.path.join(ORD, k + '.pkl'), 'rb')) for k in w.split('+'))]; kopf_ = w.split('+')[0] in KOPFTEILE; bild(([KOPF] if kopf_ else [JACKE, HOSE]) + L_, os.path.join(ORD, 'schau.jpg'), **(KOPFBILD if kopf_ else dict(winkel=(0, 50, 180), hoch=1000, mitte=(0, 180, 0), gross=(620, 820)))); TEILE = []
for t in TEILE:
    n = BAU[t](); g = dazu(n); sag(t, len(n), 'Stücke', len(g.T), 'Dreiecke', g.P.min(0).round(), g.P.max(0).round()); pickle.dump({k: getattr(g, k) for k in 'PTCR'}, open(os.path.join(ORD, t + '.pkl'), 'wb'))
    if BILD: bild([KOPF, g] if t in KOPFTEILE else [lokal(JACKE, GRUPPE[t]), lokal(HOSE, GRUPPE[t]), g] + [dazu(BAU[m]()) for m in MIT.get(t, [])], os.path.join(ORD, t + '.jpg'), **ANSICHT.get(t, {}))
