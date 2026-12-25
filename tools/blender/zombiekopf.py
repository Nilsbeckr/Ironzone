"""Zombieköpfe aus demselben Kopfnetz wie die Soldaten:  bash tools/blender/rechne.sh zombiekopf.py [form] [0 1 2 3]
Der Kiefer klappt um sein Gelenk auf (Mundhöhle aus der Quelle, Zähne, Zahnfleisch und Zunge gebaut), Wangen und Schläfen fallen ein, Wunden sind vertieft oder durchgehend.
Ergebnis: src/actors/forms/zkopf.bin (t0…t3 Köpfe, h0…h3 Haare) und assets/figur/zhaut<v>.webp, zrelief<v>.webp (2048×1024, linke Hälfte x < 0; in den freien Ecken links die Augen, rechts Mund und Zähne)"""
import sys, os, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils.bvhtree import BVHTree
import kopf as KO, frisur as FR
from form import *
N = 1024; T0 = time.time(); Q = KO.Q
KO.G.update(hoehle=((33, 144, -84), 21), oberlippe=((0, 86, -103), 17), unterlippe=((0, 64, -101), 17), backe=((41, 88, -68), 25))
MAGER = dict(schlaefe=(-5, 0, 0), joch=(2.4, 1, -2), hoehle=(0, 0, 4.5), backe=(-7, 0, 8), kiefer=(2, 0, 0), oberlippe=(0, 2.4, 3.2), unterlippe=(0, -2, 3), hals=(-4, 0, -2), braue=(0, -1, -2))
# wunden: (Mitte, Halbmesser, Art) – Mitte im unverformten Kopf (mm), x mit Vorzeichen; Art f = Fleisch, k = bis auf den Knochen, l = Loch
V = [
    dict(ton=(134, 128, 106), kiefer=.21, nase=0, auge=(0, 0), form=dict(MAGER, nasenruecken=(0, 1, -3), kinn=(0, -1, -2)), wunden=[((-52, 78, -66), 23, 'l'), ((38, 206, -66), 22, 'k'), ((20, 20, -46), 17, 'f')], blut=1.0, haar=.35, alt=.9),
    dict(ton=(128, 122, 112), kiefer=.29, nase=1, auge=(0, 1), form=dict(MAGER, kiefer=(0, 0, 0), joch=(3.2, 1, -2)), wunden=[((46, 122, -74), 19, 'f'), ((-30, 196, -78), 15, 'f'), ((-24, 14, -40), 20, 'f')], blut=1.25, haar=.6, alt=.5),
    dict(ton=(126, 122, 102), kiefer=.15, nase=0, auge=(0, 0), form=dict(MAGER, fluegel=(3, 0, 0), kinn=(0, -2, -3), ohr=(2, 0, 0)), wunden=[((-44, 222, -30), 30, 'k'), ((58, 96, -40), 20, 'f'), ((4, 58, -100), 11, 'f')], blut=.8, haar=.15, alt=1),
    dict(ton=(138, 124, 112), kiefer=.25, nase=0, auge=(1, 0), form=dict(MAGER, nasenruecken=(0, 0, -4), spitze=(0, -3, 1), backe=(-9, 0, 9)), wunden=[((52, 84, -60), 25, 'l'), ((-36, 142, -80), 17, 'f'), ((0, 238, -40), 20, 'k'), ((-40, 40, -40), 19, 'f')], blut=1.1, haar=.5, alt=.7),
]
GEL = np.array([112., -2.])   # Kiefergelenk (y, z)
def mundhoehe(ax): return np.interp(ax, *KO.LIPPEN['male']) + np.maximum(0, ax - 26) * .25
def kiefer(p0, p, w, a):
    """Unterkiefer aufklappen"""
    q = p.copy(); y, z = p[:, 1] - GEL[0], p[:, 2] - GEL[1]; b = a * w; c, s = np.cos(b), np.sin(b); q[:, 1] = GEL[0] + y * c + z * s; q[:, 2] = GEL[1] - y * s + z * c; return q
def kieferlast(p, innen):
    ax = np.abs(p[:, 0]); d = .5 + 26 * ss(17, 46, ax); tief = ss(-93, -62, p[:, 2]); d = np.where(innen, np.maximum(d, 20 * tief), d); w = ss(-d, d, mundhoehe(ax) - p[:, 1]); zf = np.interp(p[:, 1], [0, 30, 60, 112], [-88, -62, -30, -6]); return w * ss(zf + 24, zf - 18, p[:, 2])
def rand_(p, s): return .42 * fbm(p, .085, 3, s) + .16 * fbm(p, .4, 2, s + 4)
def wundtiefe(p, W, v):
    """je Wunde: Abstand vom Rand (1 = Rand, 0 = Mitte), ausgefranst"""
    return [np.linalg.norm(p - np.array(c, float), axis=1) / r + rand_(p, 70 + 9 * i + v) for i, (c, r, _) in enumerate(W)]
def ohnenase(p):
    q = p.copy(); ax = np.abs(p[:, 0]); w = ss(21, 12, ax) * ss(100, 108, p[:, 1]) * ss(154, 136, p[:, 1]) * (p[:, 2] < -84); ziel = -93 + .03 * ax ** 2 + .05 * np.maximum(0, p[:, 1] - 122); q[:, 2] += (np.maximum(p[:, 2], ziel) - p[:, 2]) * w; return q
def nasenloch(p): return np.sqrt((p[:, 0] / np.interp(p[:, 1], [104, 112, 128, 140], [8, 11.5, 7.5, 3])) ** 2 + ((p[:, 1] - 120) / 16.5) ** 2) + .10 * fbm(p, .3, 2, 5) + .5 * (np.abs(p[:, 0]) < .9) * (p[:, 1] < 111)
def verforme(F, v, p0, innen, n0=None):
    p = KO.forme(p0, F['form'])
    if F['nase']: p = ohnenase(p)
    if n0 is not None:
        for d, (c, r, art) in zip(wundtiefe(p0, F['wunden'], v), F['wunden']): p -= n0 * ((ss(1.02, .74, d) * (2.4 if art != 'k' else 3.0) - .8 * np.exp(-((d - 1.08) / .08) ** 2)) * ~innen)[:, None]
    p = kiefer(p0, p, kieferlast(p0, innen), F['kiefer']); p = KO.hals(p); y = p[:, 1]; k = np.exp(-((y + 8) / 17) ** 2) * ~innen; p[:, 2] -= 9 * k * ss(25, -20, p[:, 2]); p[:, 0] *= 1 + .07 * k; return p   # Halsansatz über den Rand der Brust

# ---- Mund: Zähne in zwei Bögen, Zahnfleisch, Zunge (unverformte Lage, der untere Teil klappt mit)
def bogen(a, r=1.0): return np.array([25.5 * r * np.sin(a), 0, -58.5 - 31.5 * r * np.cos(a)])
def mundteile(F, v):
    """-> Liste (P, T, UV, unten?)"""
    rng = np.random.default_rng(300 + v); L = []; aus = []; B = [8.3, 6.5, 7.3, 6.6, 6.6, 9.4]; wink = np.linspace(-1.5, 1.5, 400); P = np.array([bogen(a) for a in wink]); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); s -= s[200]
    for unten in (0, 1):
        for sx in (-1, 1):
            o = 0
            for k, b in enumerate(B):
                b = b * (.86 if unten and k < 2 else .97); m = sx * (o + b / 2); o += b
                if rng.random() < .13: continue
                a = np.interp(m, s, wink) + rng.normal() * .012; c = bogen(a); t = np.array([np.cos(a) * 25.5, 0, 31.5 * np.sin(a)]); t /= np.linalg.norm(t); n = np.array([t[2], 0, -t[0]]); h = (11.5, 10.2, 12.2, 9.2, 8.8, 7.6)[k] * (.93 if unten else 1) * (1 + rng.normal() * .05); brech = rng.random() < .16; h *= .62 if brech else 1; dick = 6.2 if k < 3 else 8.5; kipp = rng.normal() * .09; Z = 3; S = 8
                y0 = (86.0 if not unten else 60.5) + rng.normal() * .5; ri = -1 if not unten else 1; p = []; u = []; zu, zv = rng.integers(0, 4), 0
                for i in range(Z + 1):
                    q = i / Z; schneid = .34 if k < 3 else .8; wq = b * .5 * (.70 + .30 * np.sin(min(1, q * 1.5) * 1.57)) * (1 - .1 * q ** 6); dq = dick * .5 * (1 - (1 - schneid) * q ** 1.3)
                    for j in range(S):
                        f = j / S * 2 * np.pi; cx, cz = np.cos(f), np.sin(f); e = .62; X = np.sign(cx) * abs(cx) ** e * wq; Zz = np.sign(cz) * abs(cz) ** e * dq; yy = y0 + ri * h * (q - (.05 * (abs(cx) ** 4) if i == Z else 0)); zack = (rng.random() - .5) * 2.6 if brech and i == Z else 0
                        p.append(c + t * (X + kipp * ri * h * q) + n * (Zz + (.6 * q if not unten else -.3 * q)) + np.array([0, yy + zack, 0])); u.append((.895 + (zu + .1 + .8 * (cz * .5 + .5)) * .024, .012 + (.02 + .96 * q) * .29))
                p.append(np.mean(p[-S:], 0)); u.append((.895 + (zu + .5) * .024, .012 + .29)); T = []
                for i in range(Z):
                    for j in range(S): a1, b1 = i * S + j, i * S + (j + 1) % S; T += [(a1, b1, a1 + S), (b1, b1 + S, a1 + S)]
                T += [(Z * S + j, Z * S + (j + 1) % S, len(p) - 1) for j in range(S)]; aus.append((np.array(p), np.array(T), np.array(u), unten))
        # Zahnfleisch: Wulst um die Zahnhälse, zurückgewichen
        p, u = [], []; A = np.linspace(-1.5, 1.5, 40); S = 9; y0 = 87.5 if not unten else 59.
        for i, a in enumerate(A):
            c = bogen(a); t = np.array([np.cos(a) * 25.5, 0, 31.5 * np.sin(a)]); t /= np.linalg.norm(t); n = np.array([t[2], 0, -t[0]])
            for j in range(S): f = j / S * 2 * np.pi; p.append(c + n * np.cos(f) * 5.4 + np.array([0, y0 + np.sin(f) * (4.6 + .8 * np.sin(i * 2.1)), 0])); u.append((.775 + .1 * i / 39, .012 + .05 * j / S + .055 * unten))
        T = []
        for i in range(39):
            for j in range(S): a1, b1 = i * S + j, i * S + (j + 1) % S; T += [(a1, b1, a1 + S), (b1, b1 + S, a1 + S)]
        aus.append((np.array(p), np.array(T), np.array(u), unten))
    p, u, T = [], [], []; I, J = 12, 12   # Zunge
    for i in range(I + 1):
        q = i / I; z = -24 - 58 * q; b = 16 * np.sqrt(max(0, 1 - max(0, (q - .45) / .55) ** 2.4)) + .2; y = 62 + 5 * np.sin(q * 2.6) - 2 * q; h = 5.5 * (1 - .55 * q)
        for j in range(J): f = j / J * 2 * np.pi; p.append((b * np.cos(f), y + h * np.sin(f) - (1.6 * np.exp(-(b * np.cos(f) / 3) ** 2) if np.sin(f) > 0 else 0), z)); u.append((.775 + .1 * j / J, .125 + .06 * q))
    for i in range(I):
        for j in range(J): a1, b1 = i * J + j, i * J + (j + 1) % J; T += [(a1, b1, a1 + J), (b1, b1 + J, a1 + J)]
    aus.append((np.array(p), np.array(T), np.array(u), 1)); fertig = []
    for p, t, u, unten in aus:
        f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); aussen = (f * (p[t].mean(1) - p.mean(0))).sum()
        if len(p) < 200 and aussen < 0: t = t[:, ::-1]
        elif len(p) >= 200: m = p[t].mean(1); ax = np.array([[0, y0, 0]]) ; t = t if (f * (m - np.stack([p[(t[:, 0] // 9) * 9 + k] for k in range(9)], 0).mean(0))).sum() > 0 else t[:, ::-1]
        q = KO.forme(p, {k: F['form'][k] for k in ('kinn',) if k in F['form']}) if unten else p; fertig.append((kiefer(p, q, np.full(len(p), float(unten)), F['kiefer']), t, u))
    return fertig
AUGE2 = (.86, .085, .070)

def flaechen(F, v, stufe):
    """Punkte (roh, verformt), Dreiecke, Abwicklung im 2:1-Bild, innen?"""
    p0, t, uv = Q[f'male_{stufe}_p'].astype(float), Q[f'male_{stufe}_t'], Q[f'male_{stufe}_uv'].astype(float); c = uv.mean(1); k = np.floor(c); m = p0[t].mean(1); innen = (k[:, 0] == 1) & (m[:, 1] > 30) & (m[:, 2] < -4); brust = ((k[:, 0] != 0) | (k[:, 1] % 2 != 0)) & ~innen; uv = uv - k[:, None]; auge = ~innen & ~brust & (uv.mean(1)[:, 0] > .76) & (uv.mean(1)[:, 1] < .32)
    uv[brust] = (.16, .4); u = uv[innen]; uv[innen] = np.stack([.775 + (u[..., 0] - .0828) / .154 * .105, .195 + (u[..., 1] - .239) / .726 * .118], -1); t, uv, innen, m = t[~auge], uv[~auge], innen[~auge], m[~auge]; ecke = np.zeros(len(p0), bool); ecke[t[innen]] = True; haut = np.zeros(len(p0), bool); haut[t[~innen]] = True; ecke &= ~haut
    n0 = KO.normalen(p0, t); p = verforme(F, v, p0, ecke, n0); re = m[:, 0] > 0; bild_ = uv.copy(); bild_[..., 0] = uv[..., 0] * .5 + np.where(re | innen, .5, 0)[:, None]; return p0, p, t, uv, bild_, innen, re
def ausgeschnitten(F, v, p0, t, innen):
    m = p0[t].mean(1); weg = np.zeros(len(t), bool)
    for d, (c, r, art) in zip(wundtiefe(m, F['wunden'], v), F['wunden']):
        if art == 'l': weg |= (d < np.where(innen, 1.25, .70)) & (m[:, 2] < -22) & (np.sign(m[:, 0]) == np.sign(c[0]))
    if F['nase']: weg |= (nasenloch(m) < 1) & (m[:, 2] < -66) & ~innen | ((np.abs(m[:, 0]) < 13) & (m[:, 1] > 103) & (m[:, 1] < 128) & (m[:, 2] > -97) & (m[:, 2] < -62) & ~innen)
    return ~weg

def bemale(F, v, rechts, d0):
    """eine Bildhälfte: Farbe, Relief + Rauheit"""
    p0, p, t, uv, _, innen, re = d0['fein']; g0, g, gt, guv, _, gi, gre = d0['grob']; rng = np.random.default_rng(500 + v * 2 + rechts); n = KO.normalen(p, t); gn = d0['gn']; h = re == rechts; h &= ~innen | rechts; gh = (gre == rechts) & (~gi | rechts)
    B, M = raster(uv[h], np.concatenate([p0[t[h]], p[t[h]], n[t[h]]], 2), N); C, M2 = raster(guv[gh], np.concatenate([g[gt[gh]], gn[gt[gh]]], 2), N); M &= M2; q = B[M][:, :3].astype(float); nn = B[M][:, 6:9]; x, y, z = q.T; ax = np.abs(x); iy, ix = np.nonzero(M); mund = (ix > .76 * N) & (iy > .68 * N)
    gs = lambda c, r: np.exp(-(((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2)); ga = lambda c, r: np.exp(-(((ax - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2)); s = v * 23; mix = lambda c, f, k: c + (np.array(f, float) - c) * np.clip(k, 0, 1)[:, None]
    my, bx = np.interp(ax, *KO.LIPPEN['male']), 26.5; u = np.clip(ax / bx, 0, 1); lip = np.where(y > my, 10.5 * (1 - u ** 2.2) - (y - my), 10.5 * np.sqrt(np.clip(1 - u ** 2, 0, 1)) - (my - y)); lippe = ss(-1.5, 1.5, lip) * (z < -66) * (ax < bx)
    # Relief (mm): Poren, Pergamentfalten, Risse
    d1, _ = zellen(q, .85, v); warp = np.stack([rausch(q, .05, s + i) for i in range(3)], 1) * 7; f1 = fbm(q * [1, 1.9, 1] + warp, .11, 4, s + 3); falt = np.exp(-np.abs(f1) / .07); H = -.05 * ss(.38, .06, d1) + .05 * fbm(q, .55, 3, s) - .30 * F['alt'] * falt + .10 * fbm(q, .13, 3, s + 7)
    stirn = ga((0, 196, -84), (48, 24, 60)); H -= .5 * F['alt'] * sum(np.exp(-((y - c - 3.5 * np.cos(x * .06 + i) - 2.4 * rausch(q, .05, 40 + i)) / 1.7) ** 2) for i, c in enumerate((180, 189, 199, 209))) * stirn; H -= lippe * .28 * ss(.2, .8, np.abs(np.sin(x * 1.1 + 1.4 * rausch(q, .3, 5))))
    sehne = sum(np.exp(-((ax - (12 + k * 13 + (34 - y) * .16 * k)) / 3.2) ** 2) for k in range(3)) * ss(36, 8, y) * (z < 26); H += 1.1 * sehne
    # Farbe: fahl, Leichenflecken, Fäulnis, Adern
    a, b, e = fbm(q, .03, 4, s), fbm(q, .055, 4, s + 11), fbm(q, .14, 4, s + 21); c = np.repeat(np.array(F['ton'], float)[None], len(q), 0) * (1 + .16 * a + .10 * e)[:, None]; c = mix(c, (96, 74, 88), .62 * ss(.05, .5, a + .3 * e)); c = mix(c, (88, 94, 60), .55 * ss(.08, .5, b + .25 * e)); c = mix(c, (164, 152, 122), .5 * ss(.05, .5, -b + .3 * e)); c = mix(c, (112, 62, 56), .4 * ss(.15, .55, fbm(q, .045, 4, s + 31)))
    ader = np.zeros(len(q))
    for i, (fr, w) in enumerate(((.022, .010), (.036, .013), (.06, .017))): ader = np.maximum(ader, np.exp(-(np.abs(rausch(q + warp * (1.2 - .2 * i), fr, s + 50 + i)) / w) ** 1.5) * ss(-.1, .3, fbm(q, .02, 2, s + 60 + i)) * (1 - .22 * i))
    c = mix(c, (58, 54, 82), .55 * ader); H += .22 * ader; dreck = ss(-.05, .8, fbm(q, .04, 4, s + 80) + .5 * e); c = mix(c, (52, 43, 32), .55 * dreck); c *= 1 - .20 * falt[:, None] * F['alt']; c = mix(c, (46, 34, 24), .5 * ss(.42, .1, d1) * ga((0, 112, -104), (22, 22, 26)))
    c = mix(c, (52, 34, 44), .80 * ga((31, 143, -84), (19, 14, 18))); c = mix(c, (74, 30, 28), .75 * ga((33, 143, -84), (15, 5.5, 14))); c = mix(c, (62, 50, 46), .35 * ga((42, 90, -68), (16, 20, 26))); c = mix(c, (66, 40, 42), .8 * lippe); rau = .62 + .10 * e - .05 * ader + .12 * dreck
    # Blut: um den Mund, in Bahnen übers Kinn den Hals hinab
    bk = F['blut']; bahnen = ss(.05, .32, rausch(np.stack([x, y * .06, z * .35], 1), .17, s + 90) + .25 * rausch(np.stack([x, y * .15, z], 1), .5, s + 91)); fern = np.hypot(x * .8, (y - 72) * 1.05); bl = np.clip(ss(37 * bk, 15, fern + 9 * fbm(q, .1, 3, s + 95)) * (z < -52), 0, 1); bl = np.maximum(bl, bahnen * ss(80, 62, y) * ss(-34 * bk, 26, y + 10 * a) * ss(50 * bk, 20, ax) * (z < -6)); bl = np.maximum(bl, .7 * ss(.46, .56, fbm(q, .11, 3, s + 97)) * (z < -20) * bk)
    trocken = ss(-.1, .5, fbm(q, .3, 3, s + 98)); c = mix(c, (62, 11, 8), .93 * bl); c = mix(c, (34, 9, 7), .7 * bl * trocken); H += .10 * bl * (1 - .8 * ss(.12, .0, np.abs(fbm(q, .5, 2, s + 99)))); rau += (.34 + .26 * trocken - rau) * bl
    # Wunden
    for i, (d, (wc, r, art)) in enumerate(zip(wundtiefe(q, F['wunden'], v), F['wunden'])):
        hof = ss(1.75, 1.0, d); c = mix(c, (84, 30, 34), .65 * hof); rm = np.exp(-((d - 1.05) / .07) ** 2); c = mix(c, (142, 112, 92), .5 * rm); m = ss(1.03, .97, d) * ~mund; faser = rausch(q * [1, .25, 1] + warp, .9, s + 100 + i); kl = fbm(q, .35, 3, s + 110 + i); fl = np.array([92, 18, 14.]) * (1 + .35 * faser + .4 * kl)[:, None]; fl = fl + (np.array([150, 104, 62.]) - fl) * (.7 * ss(.72, .98, d) * ss(-.2, .3, kl))[:, None]; fl = fl + (np.array([30, 5, 5.]) - fl) * (.7 * ss(.1, .5, -kl))[:, None]; H += m * (.35 * faser + .5 * kl)
        if art == 'k': kn = ss(.70, .60, d); bo = np.array([150, 132, 100.]) * (1 + .18 * kl + .12 * e)[:, None]; bo = bo + (np.array([72, 24, 17.]) - bo) * np.clip(ss(.40, .7, d) + .6 * ss(.1, .5, kl), 0, .9)[:, None]; bo *= 1 - .6 * np.exp(-(np.abs(rausch(q + warp, .06, s + 120)) / .025) ** 2)[:, None]; fl = fl + (bo - fl) * kn[:, None]; H += m * kn * (1.0 - .4 * kl)
        c = c * (1 - m[:, None]) + fl * m[:, None]; rau += ((.26 + .16 * ss(-.2, .4, kl)) - rau) * m; lauf = ss(.0, .25, rausch(np.stack([x, y * .05, z * .5], 1), .2, s + 130 + i)) * ss(r * 1.0, r * .5, np.hypot(x - wc[0], (z - wc[2]) * .7)) * ss(wc[1] + 2, wc[1] - 6, y) * ss(wc[1] - r * 3.6, wc[1] - r * 1.2, y) * (1 - m); c = mix(c, (56, 10, 8), .9 * lauf); rau += (.4 - rau) * lauf
    if F['nase']: d = nasenloch(q); k = ss(1.5, 1.02, d) * (z < -70); c = mix(c, (70, 16, 13), .92 * k); rau += (.32 - rau) * k; H += .5 * k * fbm(q, .4, 3, 9)
    if mund.any():   # Mundhöhle: dunkles, nasses Fleisch
        k = mund; tief = ss(-98, -40, z[k]); c[k] = np.array([88, 26, 24.]) * (1 - .72 * tief)[:, None] * (1 + .25 * e[k])[:, None]; rau[k] = .62; H[k] = .5 * fbm(q[k], .25, 3, 6)
    # Haare: Stoppeln und Reste am Schädel, Brauen
    ha = KO.haaransatz(np.stack([ax, y, z], 1)); fl = ss(-.25, .25, fbm(q, .05, 3, s + 140)); c = mix(c, (44, 36, 28), F['haar'] * ss(-3, 14, ha + 6 * e) * fl * (.55 + .45 * ss(0, .5, rausch(q * [1, .3, .6], 1.4, s + 141))) * ~mund); br = ss(1.2, .5, np.hypot((ax - 31) / 21, (y - 164 + .010 * (ax - 34) ** 2) / 5.2) + .5 * rausch(q * [.5, 1.6, 1], .9, s + 142)) * (z < -56); c = mix(c, (40, 32, 26), .7 * br)
    # Verdeckung
    bvh = d0['bvh']; ri = rng.normal(size=(26, 3)); ri /= np.linalg.norm(ri, axis=1, keepdims=True); k = 4; Z = np.zeros((N // k + 1, N // k + 1)); Y = np.zeros_like(Z)
    for yy, xx in np.argwhere(M[k // 2::k, k // 2::k]):
        w6 = B[yy * k + k // 2, xx * k + k // 2]; m = w6[6:9]; o = w6[3:6] + m * .4; s_, w_ = 0, 0
        for r in ri:
            d = r @ m; e_ = bvh.ray_cast(o.tolist(), (r if d > 0 else -r).tolist(), 32); g_ = abs(d); w_ += g_; s_ += g_ * (1 if e_[0] is None else min(1, e_[3] / 32) ** .6)
        Z[yy, xx] = s_ / w_; Y[yy, xx] = 1
    A = rand(Z[..., None], Y > 0, 6)[..., 0]; fy, fx = (iy - k / 2) / k, (ix - k / 2) / k; a_, b_ = np.clip(np.floor(fy).astype(int), 0, A.shape[0] - 2), np.clip(np.floor(fx).astype(int), 0, A.shape[1] - 2); wy, wx = np.clip(fy - a_, 0, 1), np.clip(fx - b_, 0, 1); o = np.clip((A[a_, b_] * (1 - wy) * (1 - wx) + A[a_ + 1, b_] * wy * (1 - wx) + A[a_, b_ + 1] * (1 - wy) * wx + A[a_ + 1, b_ + 1] * wy * wx) * 1.06, .06, 1); c *= o[:, None] ** np.array([.75, 1, 1.0])
    farbe = np.zeros((N, N, 3), np.float32); farbe[M] = c; R = np.zeros((N, N), np.float32); R[M] = np.clip(rau, .18, .92); HB = np.zeros((N, N), np.float32); HB[M] = H; PB = C[..., :3]; du = lambda a: (np.roll(a, -1, 1) - np.roll(a, 1, 1)) / 2; dv = lambda a: (np.roll(a, 1, 0) - np.roll(a, -1, 0)) / 2
    I = M & np.roll(M, 1, 0) & np.roll(M, -1, 0) & np.roll(M, 1, 1) & np.roll(M, -1, 1); U_, V_ = du(PB)[I], dv(PB)[I]; n0 = C[I][:, 3:6]; n0 /= np.linalg.norm(n0, axis=1, keepdims=True) + 1e-9; lu, lv = np.linalg.norm(U_, axis=1) + 1e-3, np.linalg.norm(V_, axis=1) + 1e-3; Tu, Tv = U_ / lu[:, None], V_ / lv[:, None]; Tu -= n0 * (Tu * n0).sum(1)[:, None]; Tv -= n0 * (Tv * n0).sum(1)[:, None]; n1 = B[I][:, 6:9]; n1 /= np.linalg.norm(n1, axis=1, keepdims=True) + 1e-9; hu, hv = np.clip(du(HB)[I] / lu, -1.5, 1.5), np.clip(dv(HB)[I] / lv, -1.5, 1.5)
    w = np.stack([(n1 * Tu).sum(1) - hu, (n1 * Tv).sum(1) - hv, np.clip((n1 * n0).sum(1), .3, 1)], 1); w /= np.linalg.norm(w, axis=1, keepdims=True); rel = np.zeros((N, N, 3), np.float32); rel[I] = w
    Y_, X_ = np.mgrid[0:N, 0:N]; ux, uy = (X_ + .5) / N, 1 - (Y_ + .5) / N
    def ecke(E, f, r, nr=None): farbe[E] = f; R[E] = r; rel[E] = (0, 0, 1); M[E] = I[E] = True
    if not rechts:   # Augen: trüb und blutunterlaufen, das zweite Bild ausgelaufen
        for j, (cu, cv, cr) in enumerate((KO.AUG, AUGE2)):
            ex, ey = ux - cu, uy - cv; er = np.hypot(ex, ey) / cr; E = er < 1.03; er = er[E]; w = np.arctan2(ey, ex)[E]; mm = er * 15; pe = np.stack([np.cos(w) * mm, np.sin(w) * mm, np.full(len(mm), v * 9. + j * 40)], 1); f = np.array([150, 132, 98.]) * (1 + .12 * fbm(pe, .3, 3, 3))[:, None]; ad = np.exp(-(np.abs(rausch(np.stack([np.cos(w) * 6, np.sin(w) * 6, mm * .14], 1), 1.7, 3)) / .09) ** 1.2) * ss(5.5, 11, mm); f = mix(f, (120, 22, 16), .85 * ad); f = mix(f, (96, 30, 22), .75 * ss(8, 14, mm)); ki = ss(6.3, 5.4, mm); ir = np.array([118, 122, 108.]) * (1 + .25 * rausch(np.stack([np.cos(w) * 14, np.sin(w) * 14, mm * .25], 1), 1.3, 8))[:, None] * (1 - .5 * ss(4.4, 6, mm))[:, None]; pu = ss(2.4, 1.5, mm) * .72; ir = ir + (np.array([52, 54, 50.]) - ir) * pu[:, None]; f = f * (1 - ki[:, None]) + ir * ki[:, None]
            if j: kl = fbm(pe, .35, 4, 12); f = mix(np.repeat(np.array([[70, 14, 11.]]), len(mm), 0) * (1 + .5 * kl)[:, None], (18, 4, 4), ss(.0, .4, -kl) + ss(9, 2, mm) * .5)
            f = f * (1 - .5 * ss(1.5, 6, np.sin(w) * mm) - .2 * ss(-3, -6, np.sin(w) * mm))[:, None]; ecke(E, f, .14 if not j else .3)
    else:   # Zahnfleisch, Zunge, Zähne
        E = (ux > .768) & (uy < .188) & (ux < .882); pe = np.stack([ux[E] * 700, uy[E] * 700, np.zeros(E.sum())], 1); ecke(E, np.where((uy[E] > .12)[:, None], [[86, 48, 52.]], [[84, 26, 25.]]) * (1 + .4 * fbm(pe, .18, 4, v))[:, None], .48)
        E = (ux > .888) & (uy < .32); qv = (uy[E] - .012) / .29; pe = np.stack([ux[E] * 900, uy[E] * 260, np.full(E.sum(), v * 7.)], 1); kl = fbm(pe, .16, 4, 2); f = np.array([176, 154, 104.]) * (1 + .12 * kl)[:, None]; f = mix(f, (84, 50, 22), .9 * ss(.62, .1, qv + .35 * kl)); f = mix(f, (40, 20, 12), .85 * ss(.25, .6, kl)); f = mix(f, (74, 12, 9), .8 * ss(.05, .5, fbm(pe, .1, 3, 30 + v))); ecke(E, f, .42)
    F_ = rand(farbe, M, 12); F_[F_.sum(2) == 0] = F['ton']; RR = rand(rel, I, 12); RR[np.abs(RR).sum(2) == 0] = (0, 0, 1); RR /= np.maximum(1e-6, np.linalg.norm(RR, axis=2, keepdims=True)); rz = rand(R[..., None], M, 12)[..., 0]; return F_, np.stack([RR[..., 0] * 127.5 + 127.5, RR[..., 1] * 127.5 + 127.5, rz * 255], 2)

def vereinfache(p, t, uv, ziel):
    m = bpy.data.meshes.new('k'); m.from_pydata(p.tolist(), [], t.tolist()); u = m.uv_layers.new(name='u'); u.data.foreach_set('uv', uv.reshape(-1)); o = bpy.data.objects.new('k', m); bpy.context.scene.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, ziel / len(t)); d.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q = e.to_mesh(); q.calc_loop_triangles(); co = np.array([w.co for w in q.vertices]); tv = np.array([l.vertices for l in q.loop_triangles]); tl = np.array([l.loops for l in q.loop_triangles]).ravel(); U = np.empty(len(q.loops) * 2, np.float32); q.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2)[tl].reshape(-1, 3, 2); e.to_mesh_clear(); bpy.data.objects.remove(o); return co, tv, U

def haare(F, v, K):
    """verfilzte Strähnen: 0 Kranz und Büschel, 1 lang und strähnig, 2 einzelne Fäden, 3 halblang, verklebt"""
    rng = np.random.default_rng(40 + v); C = FR.Karten(); fl = lambda p: fbm(np.atleast_2d(p), .032, 3, 60 + v); ab = [4.8, 6.4, 9.5, 5.6][v]; grenze = [-.02, -.32, .02, -.18][v]
    def frei(p):
        d = np.min(np.stack([np.where(p[:, 0] * c[0] >= 0, np.linalg.norm(p - np.array(c, float), axis=1) / r, 9) for c, r, _ in F['wunden']]), 0); return d > 1.1
    zone = lambda p: np.where((fl(p) > grenze) & frei(p), KO.haaransatz(p) + 1 - (22 * ss(215, 250, p[:, 1]) if v == 0 else 0), -1); P, N_, Z = K.wurzeln(rng, zone, ab)
    for p, n, z in zip(P, N_, Z):
        r = rng.random(); o = ss(186, 224, p[1]); bueschel = np.array([rausch(p[None], .045, 200 + i)[0] for i in range(3)]) * [1.3, .4, .9]; seite = np.sign(p[0]) if abs(p[0]) > 4 else np.sign(rng.random() - .5); L = [16 + 26 * r, 120 + 90 * r, 40 + 70 * r, 46 + 46 * r][v] * (.55 + .45 * ss(0, 22, z)); seg = [3, 7, 5, 5][v]; heb = 1.2 + [3, 5, 2.5, 4.5][v] * rng.random()
        B, M = [p - n * .6], [n]; q, m = p.copy(), n; los = False
        for i in range(1, seg + 1):
            t = i / seg; d = np.array([seite * .85, -.15, .15 + .5 * ss(-30, 40, p[2])]) * o + np.array([0, -1, .22 if p[2] > -40 else .02]) * (1 - o) + bueschel * (1 - .4 * t) + rng.normal(size=3) * .12
            if not los: d = FR.eins(d - m * (d @ m)); q = q + d * L / seg; a, m2 = K.nah(q); m = FR.eins(m2 * .7 + m * .3); q = a + m2 * (.4 + heb * min(1, t * 1.6)); o = ss(186, 224, q[1]); los = m2[1] < .05 and q[1] < 168 and L * t > 26 or m2[1] < -.25
            else: d = FR.eins(np.array([bueschel[0] * .10, -1, bueschel[2] * .08]) + rng.normal(size=3) * .05); q = q + d * L / seg; a, m2 = K.nah(q); s = (q - a) @ m2; q = a + m2 * 2.0 if s < 2.0 else q
            B.append(q.copy()); M.append(m)
        C.karte(np.array(B), np.array(M), [7.5, 10.5, 5.5, 10][v] + 3 * rng.random(), int(rng.integers(3, 6)) if rng.random() < .6 or z < 8 else int(rng.integers(0, 3)), .5 + .5 * rng.random(), rng, .5)
    return C.fertig()

if __name__ == '__main__':
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    arg = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; malen = [int(a) for a in arg if a != 'form'] or ([] if 'form' in arg else range(len(V))); teile = {}
    for v, F in enumerate(V):
        D = {s: flaechen(F, v, s) for s in ('fein', 'grob')}; p0, p, t, uv, bu, innen, re = D['fein']; k = ausgeschnitten(F, v, p0, t, innen); ts, bs, inn = t[k], bu[k], innen[k]; n = KO.normalen(p, t); g0, g, gt = D['grob'][:3]; D['gn'] = KO.nahN(g, gt, p, t); am = Q['male_auge'].astype(float) + [0, 0, 4.0]
        Ku = FR.Kopf.__new__(FR.Kopf); c = uv.mean(1); th = t[~innen & ~((c[:, 0] > .7) & (c[:, 1] > .7))]; Ku.p, Ku.t = p, th; b = bmesh.new(); vs = [b.verts.new(q) for q in p.tolist()]; [b.faces.new([vs[i] for i in f]) for f in th.tolist()]; bmesh.ops.delete(b, geom=[w for w in b.verts if not w.link_faces], context='VERTS'); b.normal_update(); Ku.baum = BVHTree.FromBMesh(b); b.free(); f = np.cross(p[th[:, 1]] - p[th[:, 0]], p[th[:, 2]] - p[th[:, 0]]); Ku.fl = np.linalg.norm(f, axis=1); Ku.n = KO.normalen(p, th)
        q, m, i, u, w = haare(F, v, Ku); teile[f'h{v}'] = {'hi': (q, m, i, u, np.clip(w / 1.15, 0, 1)), 'lo': (q[:4], m[:4], i[:2], u[:4], w[:4])}
        for st, ziel, eye in (('hi', 7000, (6, 14)), ('lo', 900, (2, 8))):
            P, T, U = vereinfache(p, ts, bs, ziel); mm = P[T].mean(1); s = mm[:, 1] + 21 + .5 * (30 - mm[:, 2]) > -14; T, U = T[s], U[s]; Nn = KO.nahN(P, T, p, ts); tp, tu, tn = P[T], U, Nn[T]
            for sx, aus in zip((-1, 1), F['auge']):
                A = AUGE2 if aus else KO.AUG; ep, en, et, eu = KO.auge(sx * am[0], am[1], am[2] + (5 if aus else 0), *eye); eu = np.stack([(A[0] + (eu[:, 0] - KO.AUG[0]) * sx * A[2] / KO.AUG[2]) * .5, A[1] + (eu[:, 1] - KO.AUG[1]) * A[2] / KO.AUG[2]], 1); tp, tu, tn = np.concatenate([tp, ep[et]]), np.concatenate([tu, eu[et]]), np.concatenate([tn, en[et]])
            for q, i, u in mundteile(F, v) if st == 'hi' else []:
                nn = KO.normalen(q, i); u = np.stack([u[:, 0] * .5 + .5, u[:, 1]], 1); tp, tu, tn = np.concatenate([tp, q[i]]), np.concatenate([tu, u[i]]), np.concatenate([tn, nn[i]])
            if F['nase']:   # Nasenhöhle: Trichter vom Rand nach innen
                kk = {}
                for a_, b_, c_ in T.tolist():
                    for e in ((a_, b_), (b_, c_), (c_, a_)): kk[e] = 1
                E = [e for e in kk if (e[1], e[0]) not in kk and abs(P[e[0]][0]) < 24 and 98 < P[e[0]][1] < 152 and P[e[0]][2] < -62]
                for a_, b_ in E:
                    ring = lambda q, s, z: np.array([q[0] * s, 121 + (q[1] - 121) * s, min(q[2] + z, -58)]); R = [(P[a_], P[b_])] + [(ring(P[a_], s, z), ring(P[b_], s, z)) for s, z in ((.92, 5), (.7, 15), (.1, 24))]
                    for (a1, b1), (a2, b2) in zip(R, R[1:]):
                        dr = np.array([(b1, a1, a2), (b1, a2, b2)]); wi = lambda q: (np.arctan2(q[0], q[1] - 121) / 6.2832 + .5) * .09; j = [i for i, pr in enumerate(R) if pr[0] is a1][0]; nn = np.cross(dr[:, 1] - dr[:, 0], dr[:, 2] - dr[:, 0]); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-9; tp, tu, tn = np.concatenate([tp, dr]), np.concatenate([tu, np.array([[(.5 + .5 * (.785 + wi(q)), .215 + .02 * r) for q, r in tr] for tr in (((b1, j), (a1, j), (a2, j + 1)), ((b1, j), (a2, j + 1), (b2, j + 1)))])]), np.concatenate([tn, np.repeat(nn[:, None], 3, 1)])
            q, m, i, w = ecken(tp, tu, tn); teile.setdefault(f't{v}', {})[st] = (q, m, i, w, None)
        print('Form', v, round(time.time() - T0, 1), 's', flush=True)
        if v in malen:
            D['bvh'] = BVHTree.FromPolygons(p.tolist(), ts.tolist()); a, b = zip(*[bemale(F, v, r, D) for r in (False, True)]); KO.bild(f'zhaut{v}', np.concatenate(a, 1), 88); KO.bild(f'zrelief{v}', np.concatenate(b, 1), 90); print('Haut', v, round(time.time() - T0, 1), 's', flush=True)
    schreibe('figur', 'zkopf', teile)
