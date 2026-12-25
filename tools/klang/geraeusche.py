"""Klangbank aller Geräusche außer den lauten Schüssen (Hülsen, Treffer, Abpraller, Vorbeiflug, Glas, Bruch, Schritte, Mechanik, Kreaturen, gedämpfte Schüsse).
  python3.13 -I tools/klang/geraeusche.py <Ordner mit cc0/ und oculus/ als WAV> <„Prepared SFX Library“> <Arbeitsordner> assets/klang/geraeusche.bin
Quellen und Lizenzen: assets/klang/QUELLEN.md. Jeder Klang ist eine Mischung aus Schichten S(Datei, …); jede Schicht wird erst auf Vollpegel gebracht, dann um db abgesenkt.
Datei: uint32 Kopflänge, JSON {name:[Anfang,Länge,Lautheit]}, dann FLAC-Stücke (mono). Lautheit = Effektivwert der lautesten 60 ms; das Spiel rechnet damit alle Klänge auf die gewünschte Stärke um."""
import sys, os, glob, json, struct, subprocess, numpy as np
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from wav import wav
W, Q, T, Z = sys.argv[1:5]; SR = 44100; os.makedirs(T, exist_ok=True); C = {}; R = np.random.default_rng(7)
KURZ = {'A_': 'cc0/100-CC0-SFX/', 'B_': 'cc0/100-CC0-wood-metal-SFX/', 'C_': 'cc0/100-cc0-sfx-2/sfx100v2_', 'D_': 'cc0/75-cc0-breaking-falling-hit-sfx/bfh1_', 'W_': 'cc0/40-cc0-water-splash-slime-sfx/', 'K_': 'cc0/kenney_impactsounds/Audio/', 'G_': 'cc0/25-CC0-bang-sfx/'}
def lade(n):
    if n not in C:
        if n[:2] == 'L_': p = f'{Q}/{n[2:]}.wav'
        elif n[:2] in KURZ: p = f'{W}/{KURZ[n[:2]]}{n[2:]}.wav'
        else: a, _, k = n.rpartition('_'); p = glob.glob(f'{W}/oculus/*{a}_OS_{k}.wav')[0]
        x, sr, _ = wav(p); C[n] = (x.mean(1).astype(np.float64), sr)
    return C[n]
def band(a, lo=None, hi=None, o=4):
    n = len(a) + 4096; F = np.fft.rfft(a, n); f = np.fft.rfftfreq(n, 1 / SR); g = np.ones(len(f))
    if lo: g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** o)
    if hi: g *= 1 / np.sqrt(1 + (f / hi) ** o)
    return np.fft.irfft(F * g, n)[:len(a)]
def norm(a): return a / (np.abs(a).max() + 1e-9)
def tempo_(a, r):
    if abs(r - 1) < 1e-3: return a
    if r > 1: a = band(a, None, SR * 0.46 / r, 16)
    return np.interp(np.arange(int(len(a) / r)) * r, np.arange(len(a)), a)
def huelle(a, ms=4): k = int(SR * ms / 1000); e = np.convolve(a * a, np.ones(k) / k, 'same'); return np.sqrt(np.maximum(e, 0))
def S(n, von=0, sek=None, tempo=1, db=0, bei=0, lo=None, hi=None, aus=0.25, ruhe=0, an=0.0005):
    """Schicht: Ausschnitt ab von, Tempo (größer = höher und kürzer), Pegel, Zeitpunkt bei, Hoch-/Tiefpass, Ausblenden, ruhe = Grundrauschen der Aufnahme wegdrücken"""
    x, sr = lade(n); a = x[int(von * sr):int((von + sek * 1) * sr) if sek else None].copy()
    if sr != SR: a = tempo_(a, sr / SR)
    a = tempo_(a, tempo)
    if lo or hi: a = band(a, lo, hi)
    if ruhe: e = huelle(a, 6); g = np.clip((e / e.max() / ruhe) ** 1.6, 0, 1); a *= np.convolve(g, np.ones(200) / 200, 'same')
    a = norm(a); m = len(a); k = max(1, int(m * aus)); a[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2; k = max(1, int(an * SR)); a[:k] *= np.linspace(0, 1, k); return a * 10 ** (db / 20), bei
def misch(*l, satt=0, hall=0):
    n = max(int(b * SR) + len(a) for a, b in l); o = np.zeros(n)
    for a, b in l: i = int(b * SR); o[i:i + len(a)] += a
    if satt: o = np.tanh(norm(o) * satt)
    return o
teile = []
def dazu(name, *varianten):
    for i, a in enumerate(varianten):
        a = norm(a); e = huelle(a, 0.8); th = np.nonzero(np.abs(a) > 0.02)[0]; tz = np.nonzero(np.abs(a) > 0.0035)[0]; a = a[max(0, th[0] - 20):min(len(a), tz[-1] + 300)].copy(); k = min(len(a) // 3, 900); a[-k:] *= np.linspace(1, 0, k)   # Stille vorn und hinten weg
        b = band(a, 180); k = int(SR * 0.06); b = np.pad(b, (0, max(0, k - len(b)))); laut = float(np.sqrt(np.convolve(b * b, np.ones(k) / k, 'valid').max())); teile.append([f'{name}.{i}', a * 0.94, laut])
nr = lambda n, l: [f'{n}{i:02d}' for i in l]

# ------------------------------------------------------------------ Hülsen (echte Aufnahmen: Messing schwingt um 9,5 kHz nach)
H = [('ShellCasingConcrete_01', 0), ('ShellCasingConcrete_02', 0), ('ShellCasingConcrete_03', 0), ('ShellCasingConcrete_01', .2), ('ShellCasingConcrete_02', .16)]
dazu('huelse.hart', *[misch(S(n, v)) for n, v in H]); dazu('huelse.blech', *[misch(S(f'ShellCasingMetal_0{i}'), S('B_metal_sheet_05', db=-17, tempo=1.3 + .1 * i)) for i in (1, 2, 3)]); dazu('huelse.weich', *[misch(S(f'ShellCasingGrass_0{i}')) for i in (1, 2, 3)])
dazu('huelse.holz', *[misch(S(n, v, hi=11000, db=-3), S(f'B_wood_hit_0{k}', sek=.09, tempo=1.7, db=-5, lo=250)) for (n, v), k in zip(H, (7, 3, 4))])
dazu('huelse.schrot', *[misch(S('PlasticObjDrop_01', tempo=t), S('ShellCasingConcrete_0%d' % k, db=-9, tempo=.8), S('PlasticBottleDrop_01', sek=.25, tempo=1.5, db=-10)) for t, k in ((1.1, 1), (.95, 2), (1.25, 3))])
# ------------------------------------------------------------------ Einschläge: harter Schlag des Geschosses + Werkstoff + was herunterfällt
KLATSCH = ['D_hit_05', 'D_hit_09', 'C_misc_18', 'C_misc_11', 'C_misc_29', 'D_misc_04']; ks = lambda i, db=0, **k: S(KLATSCH[i % 6], sek=.05, db=db, **k)
STEIN = ['D_rock_falling_04', 'D_rock_falling_06', 'D_rock_falling_07', 'D_rock_falling_08', 'C_stones_01', 'C_stones_03']
dazu('treffer.hart', *[misch(ks(i, 0, lo=500), S('D_rock_breaking_02', .1 * i, .16, db=-4, tempo=1.1), S('K_impactPunch_medium_00%d' % (i % 5), sek=.12, db=-7, tempo=1.5), S(STEIN[i], db=-13, bei=.05 + .015 * i, lo=900), satt=1.5) for i in range(6)])
dazu('treffer.holz', *[misch(ks(i, -4, lo=400), S(n, sek=.22, tempo=t), S('B_wood_cracking_0%d' % (i % 4 + 1), db=-7, bei=.004), S('K_impactPlank_medium_00%d' % i, sek=.14, db=-6, tempo=1.7), satt=1.5) for i, (n, t) in enumerate((('B_wood_hit_04', 1.1), ('C_wood_hit_03', 1.15), ('B_wood_hit_03', 1.25), ('D_wood_hit_03', 1.3), ('B_wood_hit_06', 1)))])
BLECH = ['MetalHitSurface_02', 'MetalHitSurface_03', 'MetalHitSurface_05', 'B_metal_sheet_01', 'B_metal_sheet_06', 'D_metal_hit_03', 'C_metal_hit_01']
dazu('treffer.metall', *[misch(ks(i, -2, lo=700), S(n, sek=.55, tempo=t, aus=.7), S('D_metal_hit_01', db=-6, tempo=.95 + .06 * i), satt=1.6) for i, (n, t) in enumerate(zip(BLECH, (1.5, 1.45, 1.6, 1.15, 1.3, 1.1, 1.5)))])
dazu('treffer.stahl', *[misch(ks(i, 0, lo=700), S(n, sek=1.2, tempo=t, aus=.8), satt=1.3) for i, (n, t) in enumerate((('HammerAnvil_01', 1.15), ('MetalHitSurface_04', 1.35), ('HammerAnvil_01', 1.0), ('MetalHitSurface_03', 1.2)))])   # dicke Platte, Schießstand-Ziele
dazu('treffer.weich', *[misch(S('ShoeDirtLand_0%d' % (i % 2 + 1), sek=.3, tempo=1.5 + .08 * i, lo=90), S('K_impactSoft_medium_00%d' % i, tempo=1.7, db=-2), S('C_stones_0%d' % (i % 3 + 1), db=-14, bei=.06, tempo=1.1), S('D_hit_04', sek=.07, db=-8, hi=2600), satt=1.4) for i in range(5)])
dazu('treffer.glas', *[misch(ks(i, -5, lo=1500), S(n, sek=.4, tempo=t), S('C_glass_04', db=-9, bei=.03, tempo=1.1)) for i, (n, t) in enumerate((('D_glass_hit_01', 1), ('D_glass_hit_02', 1.05), ('D_glass_breaking_05', 1.1), ('A_glass_03', 1.1)))])
dazu('treffer.fleisch', *[misch(S('PunchRegular_0%d' % (i + 1), sek=.25, tempo=1.35, hi=3500), S('BloodSquishSlimy_04', .4 + .6 * i, .13, db=-7, tempo=1.1), S('K_impactPunch_medium_00%d' % i, sek=.14, db=-3, tempo=1.4), satt=1.5) for i in range(5)])
dazu('treffer.wasser', *[misch(S(n, sek=.7, tempo=t), S('A_plop_02', db=-6, tempo=1.1, sek=.12)) for n, t in (('W_splash_03', 1.3), ('W_splash_05', 1.25), ('W_splash_12', 1.35), ('W_splash_14', 1.2), ('W_splash_07', 1.4))])
# ------------------------------------------------------------------ Abpraller (den Schlag spielt der Einschlag): das raue Schnurren des taumelnden Geschosses. Kein Ton: Luftrauschen,
# das im Takt des Taumelns zerhackt wird (unregelmäßig), rasch leiser und dumpfer, weil es davonfliegt
def schnurr(dauer, f0, f1, tau0, tau1, rau=.5, seed=0):
    r = np.random.default_rng(seed); n = int(dauer * SR); t = np.arange(n) / SR; u = t / dauer; w = np.cumsum(r.normal(size=n)); w = band(w - w.mean(), 1.5, 14, 2); w /= np.abs(w).max() + 1e-9
    f = tau0 * (tau1 / tau0) ** u ** .7 * (1 + .1 * w); ph = np.cumsum(f) / SR + .05 * np.cumsum(r.normal(size=n)) / np.sqrt(SR)
    puls = (.5 + .5 * np.cos(2 * np.pi * ph)) ** 3 * .7 + (.5 + .5 * np.cos(2 * np.pi * ph * .5 + 1)) ** 2 * .3   # zwei Flanken je Umdrehung, ungleich laut
    x = r.normal(size=n); o = np.zeros(n); g = f0 * (f1 / f0) ** u; st = 256
    for i in range(0, n, st):   # Bandmitte wandert mit der Fluggeschwindigkeit
        a = x[max(0, i - 1024):i + st + 1024]; F = np.fft.rfft(a); q = np.fft.rfftfreq(len(a), 1 / SR); c = g[min(n - 1, i)]; F *= np.exp(-(np.log2(np.maximum(q, 20) / c) / .75) ** 2); o[i:i + st] = np.fft.irfft(F, len(a))[min(i, 1024):][:min(st, n - i)]
    o = norm(o); return norm(o * ((1 - rau) + rau * 2 * puls)) * (1 - np.exp(-t / .008)) * np.exp(-u * 3.4) * (1 - u) ** .5
dazu('schnurren', *[misch((schnurr(d, f0, f1, a0, a1, .6, 80 + i), 0), S('Swoosh_0%d' % (i + 1), tempo=3, db=-9, lo=500)) for i, (d, f0, f1, a0, a1) in enumerate(((.5, 3000, 800, 170, 55), (.62, 2500, 650, 140, 45), (.4, 3500, 1000, 220, 80), (.68, 2300, 600, 130, 40), (.36, 4000, 1300, 250, 95), (.55, 2800, 750, 155, 60)))])
# ------------------------------------------------------------------ Vorbeiflug. Überschall: der Knall der Bugwelle (0,3 ms, hart wie ein Peitschenhieb), sein Rückwurf vom Boden und ein kurzes Zischen des Nachlaufs
def nwelle(ms): n = max(3, int(SR * ms / 1000)); o = np.zeros(int(SR * .02)); o[2:2 + n] = np.linspace(1, -1, n); return o
def knall(i):
    m, r = ((.30, .0032), (.36, .0045), (.27, .0024), (.42, .0058), (.33, .0038))[i]; q = ('L_AR-15/D_32P', 5.65) if i % 2 else ('L_Mosin Nagant/M_21P', 5.02)
    return misch((nwelle(m), 0), (band(nwelle(m), None, 7000) * -.55, r), S(KLATSCH[(i + 1) % 6], sek=.03, db=-5, lo=2200), S(q[0], q[1] + .004, .22, db=-13, lo=1500, bei=.002, aus=.9), S('WhooshSmall_0%d' % (i % 3 + 1), tempo=2.6, db=-15, bei=.004, lo=900), S('C_misc_18', sek=.04, db=-24, bei=.028 + .006 * i, lo=1500, hi=6000), satt=1.8)
dazu('vorbei.knall', *[knall(i) for i in range(5)])
def zisch(i):   # Unterschall: kein Knall, nur der Luftzug, sehr kurz
    n = int(SR * .16); t = (np.arange(n) / SR - .055) / .055; r = np.random.default_rng(120 + i); a = band(r.normal(size=n), 1300 + 200 * i, 6500, 4); b = band(r.normal(size=n), 500, 2300, 4); u = np.clip(t / 2 + .5, 0, 1); a = norm(norm(a) * (1 - u) + norm(b) * u) / (1 + (t * (2.6 + .3 * i)) ** 2) ** 1.3
    return misch((a, 0), S('WhooshSmall_0%d' % (i % 3 + 1), tempo=1.9 + .2 * i, db=-6, lo=500))
dazu('vorbei.zisch', *[zisch(i) for i in range(5)])
# ------------------------------------------------------------------ Glas
F = lambda i: ('D_glass_falling_0%d' % (i % 4 + 1))
dazu('glas.bruch', *[misch(S('WindowPaneSmallBreak_01', tempo=t), S('D_glass_breaking_0%d' % k, db=-3, bei=.012), S(F(i), db=-7, bei=.28 + .05 * i), S(F(i + 1), db=-11, bei=.62 + .07 * i, tempo=1.1), S('D_glass_breaking_0%d' % j, db=-9, bei=.13), satt=1.3) for i, (t, k, j) in enumerate(((1, 1, 3), (.9, 3, 4), (1.08, 4, 6), (.95, 6, 1)))])
dazu('glas.flasche', *[misch(S('GlassBottleBreak_01', tempo=t), S(F(i), db=-10, bei=.2)) for i, t in enumerate((1, 1.12, .9))]); dazu('glas.riss', *[misch(S(n, sek=.3, tempo=t), ks(i, -8, lo=2500)) for i, (n, t) in enumerate((('D_glass_hit_01', 1.1), ('D_glass_breaking_02', 1.1), ('A_glass_01', 1.05), ('D_glass_hit_02', 1.15)))])
dazu('glas.scherbe', *[misch(S(n, v, .3, tempo=t, lo=1200)) for n, v, t in (('A_glass_04', .09, 1.35), ('A_glass_05', .13, 1), ('C_glass_04', 0, 1.25), ('C_glass_06', .01, 1.3), ('A_glass_03', .05, 1.2), ('C_glass_05', 0, 1.5), ('D_glass_falling_03', .02, 1.1))])
dazu('ton.bruch', *[misch(S('CeramicSmallImpact_01', tempo=t), S('D_breaking_0%d' % k, db=-3, sek=.5), S('D_rock_falling_09', db=-10, bei=.12)) for t, k in ((1, 1), (.88, 2), (1.1, 3))])
# ------------------------------------------------------------------ Bruch
dazu('bruch.holz', *[misch(S(n, tempo=t), S('D_wood_breaking_0%d' % k, db=-3, bei=.03), S('B_wood_falling_0%d' % f, db=-9, bei=.22, lo=200), S('K_impactPlank_medium_00%d' % f, db=-5, sek=.2, tempo=1.2), satt=1.5) for n, t, k, f in (('B_wood_breaking_01', .85, 3, 1), ('B_wood_breaking_02', .8, 4, 2), ('B_wood_cracking_04', .7, 1, 4), ('B_wood_breaking_01', .72, 4, 3))])
dazu('bruch.brocken', *[misch(S('D_rock_breaking_0%d' % k, tempo=t), S('D_rock_falling_0%d' % f, db=-7, bei=.12), S('K_impactMining_00%d' % f if f < 5 else 'K_impactMining_001', sek=.3, db=-6, tempo=1.2), satt=1.4) for k, t, f in ((1, 1, 1), (2, .85, 3), (3, .75, 2), (1, 1.15, 4))])
dazu('bruch.wand', *[misch(S('D_rock_breaking_01', tempo=.6 + .07 * i, db=0), S('G_bang_10', db=-5, tempo=.8, hi=900), S('D_rock_breaking_02', db=-4, bei=.07, tempo=.7), S('D_rock_falling_01', db=-6, bei=.25, tempo=.8), S('D_falling_01', db=-8, bei=.35, tempo=.75), S('D_rock_falling_03', db=-8, bei=.55, tempo=.7), S('D_falling_02', db=-13, bei=.9, tempo=.9), satt=1.6) for i in range(3)])
def regen(seed, dauer, n, wurf, tief=1):   # herabfallende Brocken und Erde nach einer Explosion
    r = np.random.default_rng(seed); l = [S('ShoeDirtLand_01', tempo=.8, db=-8, bei=.3)]
    for _ in range(n): t = dauer * r.beta(1.6, 2.6); l.append(S(wurf[r.integers(len(wurf))], db=-4 - 14 * t / dauer - 6 * r.random(), bei=t, tempo=tief * (.75 + .6 * r.random())))
    return misch(*l, satt=1.2)
dazu('truemmer', *[regen(300 + i, 2.6, 26, STEIN + ['D_rock_falling_05', 'D_rock_falling_09', 'D_falling_03']) for i in range(3)]); dazu('blechregen', *[regen(320 + i, 2.6, 9, ['MetalObjDrop_02', 'MetalObjDrop_03', 'B_metal_falling_01', 'D_metal_falling_01', 'CanDrop_01'], .75) for i in range(2)])
dazu('baum.bricht', *[misch(*[S('B_wood_cracking_0%d' % (j % 4 + 1), tempo=.55 + .04 * j, db=-1.2 * (8 - j), bei=.012 * j * j + .02 * j) for j in range(9)], S('B_wood_breaking_01', tempo=.6, bei=1.05), S('CreaksCreepy_02', .3, 1.6, db=-12, tempo=.8, bei=.2), satt=1.5) for i in range(1)])
dazu('baum.faellt', misch(S('LargeWoodDrop_01', tempo=.8), S('MovementThroughBushes_01', .6, 1.3, db=-3), S('B_wood_breaking_02', db=-6, bei=.05, tempo=.8), S('B_wood_cracking_02', db=-9, bei=.3), S('B_wood_cracking_03', db=-11, bei=.5), satt=1.4), misch(S('LargeWoodDrop_01', tempo=.72), S('MovementThroughBushes_02', 1, 1.3, db=-3), S('B_wood_breaking_01', db=-6, bei=.08, tempo=.7), satt=1.4))
# ------------------------------------------------------------------ Schritte (Gehen g, Rennen r)
for art, n in (('beton', 'Concrete'), ('erde', 'Dirt'), ('gras', 'Grass'), ('metall', 'Metal'), ('holz', 'Wood')):
    for z, w in (('g', 'Walk'), ('r', 'Run')): dazu(f'schritt.{art}.{z}', *[misch(S(f'Shoe{n}{w}_0{i}', sek=.42, lo=45)) for i in range(1, 6)])
dazu('schritt.kies.g', *[misch(S(f'ShoeDirtWalk_0{i}', sek=.4, lo=60), S('C_stones_0%d' % (i % 3 + 1), sek=.2, db=-10, bei=.02, tempo=.9)) for i in range(1, 6)]); dazu('schritt.kies.r', *[misch(S(f'ShoeDirtRun_0{i}', lo=60), S('C_stones_0%d' % (i % 3 + 1), sek=.2, db=-7, bei=.01)) for i in range(1, 6)])
dazu('schritt.wasser.g', *[misch(S(n, sek=.45, db=0, tempo=.95), S(f'ShoeDirtWalk_0{i + 1}', sek=.3, db=-9)) for i, n in enumerate(('W_splash_08', 'W_splash_06', 'W_splash_15', 'W_splash_13'))]); dazu('schritt.landen', *[misch(S(f'Shoe{n}Land_0{i}', lo=40), S('K_impactSoft_heavy_001', db=-5, tempo=1.3)) for n in ('Dirt', 'Concrete') for i in (1, 2)]); dazu('ausruestung', *[misch(S(f'MovementWithGear_0{i}')) for i in range(1, 5)])
# ------------------------------------------------------------------ Waffenmechanik: das echte Durchladen aus den Pausen der Schussaufnahmen (Winchester 12, PPSch), ergänzt um Schlösser und Schalter
P1, P2 = 'L_Model 12/K_22P', 'L_Model 12/K_17P'; act = lambda n, v, s, **k: S(n, v, s, lo=420, ruhe=.16, **k)
dazu('pumpe.auf', misch(act(P1, 4.185, .19)), misch(act(P2, 3.07, .17))); dazu('pumpe.zu', misch(act(P1, 4.66, .28)), misch(act(P2, 3.88, .22))); dazu('mech.clack', *[misch(act(n, v, .085), S('D_metal_hit_01', db=-12, sek=.08)) for n, v in ((P1, 4.265), (P1, 4.815), (P2, 3.14), (P2, 3.985), (P1, 3.355))])
dazu('mech.slide', *[misch(act(P1, 4.68, .15, db=0, tempo=t), S('SwordScrape_01', .1, .13, db=-14, tempo=1.2, lo=1500)) for t in (.9, 1.05, 1.2)]); dazu('mech.click', *[misch(S(n, v, .07, tempo=t, lo=700)) for n, v, t in (('SwitchSmallOn_02', 0, 1), ('SwitchSmallOff_02', 0, 1.1), ('OfficeDoorLock_01', .03, 1), ('SwitchSmallOn_01', 0, 1.2))])
dazu('mech.thunk', *[misch(S('CarShiftStick_01', sek=.14, tempo=1.4, lo=120), act(P1, v, .07, db=-3), S('CaseClose_01', sek=.1, tempo=1.5, db=-6)) for v in (4.265, 4.815, 3.355)]); dazu('mech.shell', *[misch(S('LeverPull_06', sek=.16, tempo=1.8, lo=200), act(P1, v, .07, db=-4, bei=.055)) for v in (3.355, 4.265)])
dazu('mech.sicherung', misch(S('SwitchSmallOff_01', sek=.1, tempo=1.2, lo=500)))
dazu('nade.stift', misch(S('C_metal_06', tempo=1.15, lo=900), S('SwitchSmallOn_02', sek=.06, db=-4, bei=.05), S('D_metal_hit_01', db=-9, bei=.12))); dazu('nade.auf', *[misch(S('CanDrop_01', v, .22, tempo=t), S('K_impactTin_medium_00%d' % i, db=-6, tempo=1.2)) for i, (v, t) in enumerate(((0, 1), (.2, 1.1), (0, .9)))])
dazu('messer.zug', *[misch(S('WhooshSmall_0%d' % i, tempo=1.15)) for i in (1, 2, 3)]); dazu('messer.fleisch', *[misch(S('BloodSquishSlimy_0%d' % k, v, .28), S('PunchRegular_03', sek=.2, tempo=1.3, db=-3)) for k, v in ((1, .1), (2, .3), (4, 1.2))]); dazu('messer.hart', misch(S('KnifeScrape_01', sek=.4), S('B_metal_hit_02', db=-6, sek=.2)), misch(S('KnifeScrape_01', .05, .35, tempo=1.1), S('B_metal_hit_05', db=-5, sek=.2)))
# ------------------------------------------------------------------ Gas, Rauch, Tuch, Glut
dazu('zischen', misch(S('C_air_01', sek=2.4, aus=.6)), misch(S('C_air_02', sek=1.1, aus=.6))); dazu('schirm', misch(S('ClothingMovement_03', tempo=.8), S('PunchHarder_02', bei=.4, tempo=.8, db=-1), S('ClothingMovement_04', bei=.45, db=-4))); dazu('knistern', *[misch(S('B_wood_cracking_0%d' % k, v, .05, tempo=t, lo=1200)) for k, v, t in ((1, 0, 1.3), (1, .06, 1.6), (2, 0, 1.4), (3, .02, 1.5), (3, .12, 1.7), (4, .03, 1.5), (2, .08, 1.8), (1, .1, 1.1))]); dazu('harz', *[misch(S(n, sek=.09, tempo=t, lo=500)) for n, t in (('D_wood_breaking_01', .9), ('D_wood_breaking_02', .8))])
dazu('werfer', misch(S('G_bang_06', tempo=.75, sek=.9), S('L_Nova/O_21P', .43, .4, tempo=.5, db=-3), S('C_air_02', db=-7, bei=.03, tempo=.8), satt=2)); dazu('triebwerk', misch(S('C_air_01', sek=1.6, tempo=.75), S('A_noise_02', db=-8, tempo=.5), satt=1.6))
# ------------------------------------------------------------------ Kreaturen: Aufnahmen von Stimmen, tiefer gestimmt und angeraut
v = lambda n, t, von=0, sek=None, **k: S(n, von, sek, tempo=t, lo=60, an=.02, **k)
dazu('zombie.stoehnen', misch(v('GroanCreepy_01', .78, 0, 1.9), satt=1.8), *[misch(v(n, t), satt=2) for n, t in (('OgreHurt_02', .62), ('OgreHurt_01', .58), ('OgreEffort_01', .5), ('Male01Hurt_02', .52), ('Male02Hurt_03', .45))])
dazu('zombie.alarm', *[misch(v(n, t, 0, s), S('CreatureCreepy_01', 0, 1.1, db=-10, tempo=.8), satt=2.6) for n, t, s in (('OgreDeathScream_01', .85, 1.3), ('TrollDeathScream_01', .62, 1.1), ('Male02DeathScream_01', .62, 1.1), ('OgreDeath_02', .8, 1.2))])
dazu('zombie.jagd', *[misch(v(n, t), v(n, t * .92, bei=.38, db=-3), satt=2.2) for n, t in (('OgreEffort_01', .72), ('TrollEffort_01', .55), ('Male02Hurt_02', .5))]); dazu('zombie.angriff', *[misch(v(n, t), satt=2.8) for n, t in (('TrollHurt_02', .6), ('TrollHurt_03', .62), ('OgreHurt_03', .8), ('Male01Hurt_03', .5))])
KN = 'BonesBreaking_01', 'BonesBreaking_02', 'BonesBreaking_03'; dazu('biss', *[misch(S(KN[i], .05, .35, db=-5), S('BloodSquishSlimy_0%d' % (i + 1), .2, .6, tempo=.9), S('PunchRegular_03', sek=.2, db=-6), satt=1.6) for i in range(3)]); dazu('schnapp', *[misch(S(KN[i], v0, .09, tempo=1.1), S(KN[i], v0, .08, tempo=1.2, bei=.09, db=-4)) for i, v0 in ((0, 0), (1, 0), (2, 0))]); dazu('knochen', *[misch(S(f'SkullCracking_0{i}', sek=.8)) for i in (1, 2)])
dazu('monster.knurren', *[misch(v(n, t, 0, s), satt=2) for n, t, s in (('CreatureCreepy_02', .85, 1.9), ('CreatureCreepy_03', .8, 2), ('GiantEffort_01', .85, 2.2))]); dazu('monster.fauchen', *[misch(v('GiantHurt_0%d' % i, 1.05, 0, 1.3), S('CreatureCreepy_01', .2, 1, db=-8, tempo=.7), satt=2.6) for i in (1, 2, 3)])
dazu('monster.bruellen', misch(v('GiantDeathScream_01', .8, 0, 2.4), v('OgreDeathScream_01', .55, 0, 1.3, db=-5), satt=3), misch(v('GiantDeath_03', .85, 0, 2.2), v('TrollDeathScream_01', .42, 0, 1, db=-6), satt=3)); dazu('monster.schmerz', *[misch(v('OgreDeath_0%d' % i, .62, 0, .9), satt=2.8) for i in (1, 2, 3)]); dazu('monster.tod', *[misch(v('GiantDeath_0%d' % i, .78), satt=2.4) for i in (1, 2)])
dazu('monster.schritt', *[misch(S('K_impactSoft_heavy_00%d' % i, tempo=.8), S('ShoeDirtLand_0%d' % (i % 2 + 1), db=-4, tempo=.7, sek=.5), satt=1.6) for i in range(1, 5)]); dazu('reissen', *[misch(S('BloodSquishSlimy_0%d' % k, 0, 1.4, tempo=.85), S('PaperTear_01', db=-7, tempo=.55), S(KN[k % 3], .1, .9, db=-4, bei=.1), S('PunchHarder_01', sek=.3), satt=1.8) for k in (1, 2, 3)])
# ------------------------------------------------------------------ Schüsse mit Schalldämpfer, aus den Aufnahmen derselben Waffengattung: Der Knall ist weg, übrig bleiben
# ein dumpfer Stoß, kurzes Fauchen des Gases und bei Überschallmunition das Echo des Geschossknalls im Gelände
def leise(n, t0, tempo, dumpf, stoss, gas, echo, seed):
    x, sr = lade(n); a = x[int((t0 - .03) * sr):int((t0 + .9) * sr)]; i = int(np.argmax(np.abs(a) > np.abs(a).max() * .12)); a = tempo_(a[max(0, i - 30):], tempo * sr / SR); m = len(a); t = np.arange(m) / SR
    k = band(np.tanh(norm(a) * 3), 85, dumpf, 5) * (1 - np.exp(-t / .0011)) * np.exp(-t / stoss); g = band(a, 1400, 5200) * (1 - np.exp(-t / .003)) * np.exp(-t / .02); e = band(a, 650, 3600) * (1 - np.exp(-t / .03)) * np.exp(-t / .16)
    return misch((norm(k), 0), (norm(g) * 10 ** (gas / 20), 0), (norm(e) * 10 ** (echo / 20), 0), satt=1.4)
AR, BK, RU, PP, MO = 'L_AR-15/D_32P', 'L_Savage 10 .300 Blackout/T_27P', 'L_Ruger Mark III/R_35P', 'L_Walther PPQ/X_39P', 'L_Mosin Nagant/M_21P'
dazu('schuss.sd', leise(AR, .7, 1, 1500, .021, -11, -13, 1), leise(AR, 5.65, .97, 1400, .023, -12, -14, 2), leise(BK, 1.0, 1.05, 1500, .021, -11, -13, 3), leise(BK, 5.0, 1.02, 1400, .022, -11, -14, 4))
dazu('schuss.sdu', leise(BK, 1.0, .85, 950, .024, -13, -32, 5), leise(BK, 5.0, .82, 900, .026, -14, -32, 6), leise(RU, .5, .75, 1000, .024, -13, -34, 7)); dazu('schuss.sdp', leise(PP, 1.41, 1.05, 1250, .017, -10, -28, 8), leise(PP, 6.44, 1.02, 1200, .018, -10, -28, 9), leise(RU, 4.5, .95, 1300, .016, -10, -30, 10))
dazu('schuss.sdg', leise(MO, 1.03, .92, 1200, .034, -12, -11, 11), leise(MO, 5.02, .9, 1150, .036, -12, -12, 12), leise(MO, 9.15, .94, 1250, .033, -11, -11, 13))   # große Patronen

def kodiere(e):
    n, a, laut = e; p = f'{T}/{n}'; sr = SR; F = np.abs(np.fft.rfft(a)) ** 2; q = np.fft.rfftfreq(len(a), 1 / SR)
    if F[q > 9500].sum() < 2e-3 * F.sum(): a = band(a, None, 10200, 24)[::2]; sr = SR // 2   # dumpfe Klänge brauchen nur die halbe Abtastrate
    if len(a) < 5000: a = np.pad(a, (0, 5000 - len(a)))   # afconvert schreibt sonst leere Dateien (weniger als ein FLAC-Block)
    w = (np.round(np.clip(a, -1, 1) * 2047) * 16).astype('<i2').tobytes(); open(p + '.wav', 'wb').write(b'RIFF' + struct.pack('<I', 36 + len(w)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, sr, sr * 2, 2, 16) + b'data' + struct.pack('<I', len(w)) + w)
    subprocess.run(['afconvert', '-f', 'flac', '-d', 'flac', p + '.wav', p + '.flac'], check=True); d = open(p + '.flac', 'rb').read(); assert len(d) > 200, n; return d
with ThreadPoolExecutor(6) as X: D = list(X.map(kodiere, teile))
kopf, o = {}, 0
for (n, a, laut), d in zip(teile, D): assert np.isfinite(a).all(), n; kopf[n] = [o, len(d), round(laut, 3)]; o += len(d)
j = json.dumps(kopf, separators=(',', ':')).encode(); open(Z, 'wb').write(struct.pack('<I', len(j)) + j + b''.join(D)); print('gesamt', (o + len(j)) // 1024, 'KB', len(teile), 'Klänge', round(sum(len(a) for _, a, _ in teile) / SR), 's')
