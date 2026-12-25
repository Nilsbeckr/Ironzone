"""Klangbank der Schüsse aus echten Aufnahmen schneiden: „The Free Firearm Sound Library“ (Ben Jaszczak, Brian Nelson, Kevin Heras, Matthew Nanney; CC0),
https://opengameart.org/content/the-free-firearm-sound-library .  Blenders Python:  python3.13 -I tools/klang/schuesse.py <Ordner „Prepared SFX Library“> <Arbeitsordner> assets/klang/schuesse.bin
Je Eintrag: Profil → Aufnahmen [Datei, Zeitpunkte], Tempo (kleiner = tiefer/größer), Länge, Aussteuerung, Bassanhebung. weit = Fassung aus mittlerer Entfernung für ferne Schützen.
Datei: uint32 Kopflänge, JSON {name:[Anfang,Länge]}, dann FLAC-Stücke (abtastgenau, kein Vorlauf wie bei AAC)."""
import sys, os, json, struct, subprocess, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from wav import wav
Q, T, Z = sys.argv[1:4]; SR = 44100; os.makedirs(T, exist_ok=True); C = {}
NAH = {   # Tempo, Sekunden, Aussteuerung, Bass dB, Höhen dB
  'rifle': ([('AR-15/D_32P', [0.7, 5.65])], 1.0, 0.9, 2.0, 3, 0), 'bullpup': ([('AR-15/D_32P', [5.65, 0.7])], 1.06, 0.8, 2.0, 2, 1), 'lmg': ([('AR-15/D_32P', [0.7, 5.65])], 0.93, 0.8, 2.2, 4, 0), 'minigun': ([('AR-15/D_32P', [0.7, 5.65])], 0.88, 0.4, 2.0, 4, -1),
  'ak': ([('AK-47/C_28P', [0.61, 3.26, 6.02, 9.16])], 1.0, 1.0, 2.1, 3, 0), 'battle': ([('Mosin Nagant/M_21P', [1.03, 5.02, 9.15, 14.14])], 1.03, 1.1, 2.2, 3, 0), 'dmr': ([('Arisaka/E_25P', [0.52, 4.03]), ('1917/B_24P', [1.31, 6.73])], 1.02, 1.2, 2.0, 3, 0),
  'smg': ([('Carl Gustav M45/G_31P', [0.31, 3.5, 6.73])], 1.05, 0.6, 1.9, 2, 0), 'pistol': ([('Walther PPQ/X_39P', [1.41, 6.44, 10.66])], 1.0, 0.75, 2.0, 2, 0), 'revolver': ([('Smith & Wesson 642/V_27P', [0.8, 6.22])], 0.88, 1.0, 2.3, 4, 0),
  'schwer': ([('1911/A_42P', [0.94, 5.0]), ('Smith & Wesson 642/V_27P', [0.8])], 0.76, 1.1, 2.5, 5, 1), 'sniper': ([('Tikka/W_29P', [0.58, 5.66]), ('1917/B_24P', [1.31, 6.73])], 0.92, 1.6, 2.3, 4, 0), 'amr': ([('Mosin Nagant/M_21P', [1.03, 5.02, 9.15]), ('Tikka/W_29P', [0.58])], 0.68, 2.2, 2.7, 6, 1),
  'shotgun': ([('Nova/O_21P', [0.43, 3.46]), ('CD/H_21P', [0.46, 3.07]), ('Model 12/K_22P', [0.84])], 0.92, 1.2, 2.4, 5, 0),
  'ex1': ([('Nova/O_21P', [0.43]), ('Mosin Nagant/M_21P', [5.02])], 0.36, 3.4, 3.6, 7, 2), 'ex2': ([('Model 12/K_22P', [0.84]), ('CD/H_21P', [3.07])], 0.22, 5.5, 4.2, 9, 3) }
WEIT = {
  'rifle': ([('AR-15/D_24P', [0.55, 3.91])], 1.0, 1.6), 'ak': ([('AK-47/C_31P', [0.34, 4.4])], 1.0, 1.7), 'battle': ([('Mosin Nagant/M_26P', [1.14, 6.1])], 1.0, 2.2), 'smg': ([('Carl Gustav M45/G_20P', [0.35, 2.26])], 1.0, 1.2),
  'pistol': ([('Walther PPQ/X_31P', [1.08, 5.24])], 1.0, 1.3), 'sniper': ([('Tikka/W_24P', [0.75, 5.38])], 0.92, 2.6), 'shotgun': ([('Nova/O_17P', [0.69, 3.71])], 0.92, 1.9), 'ex1': ([('Mossberg/N_26P', [0.79])], 0.36, 4.5), 'ex2': ([('Model 12/K_17P', [0.91])], 0.24, 6.5) }
def lade(n):
    if n not in C: C[n] = wav(f'{Q}/{n}.wav')[:2]
    return C[n]
def schnitt(n, t, tempo, sek):
    """ab dem Einsatz (−1 ms) ausschneiden, Tempo/Abtastrate wandeln (gefiltert), sanft ausblenden"""
    x, sr = lade(n); i = int((t - 0.03) * sr); f = np.abs(x[i:i + int(0.06 * sr)]).max(1); i += int(np.argmax(f > f.max() * 0.12)) - int(0.0008 * sr); m = int(min(sek * tempo * sr, len(x) - i)); a = x[max(0, i):i + m]
    F = np.fft.rfft(a, axis=0); fr = np.fft.rfftfreq(len(a), 1 / sr); g = min(sr, SR * tempo) * 0.46; F *= (1 / (1 + (fr / g) ** 24))[:, None]; a = np.fft.irfft(F, len(a), axis=0); k = int(len(a) / sr / tempo * SR); p = np.arange(k) * sr * tempo / SR; a = np.stack([np.interp(p, np.arange(len(a)), a[:, c]) for c in (0, 1)], 1)
    u = np.arange(k) / k; return a * (1 - u ** 3)[:, None] ** 2
def farbe(a, bass, hoch):
    F = np.fft.rfft(a, axis=0, n=len(a) * 2); f = np.fft.rfftfreq(len(a) * 2, 1 / SR); g = 1 + (10 ** (bass / 20) - 1) * np.exp(-(np.log2(np.maximum(f, 1) / 130) / 1.1) ** 2) + (10 ** (hoch / 20) - 1) / (1 + (2800 / np.maximum(f, 1)) ** 2); g *= (f / 38) ** 2 / (1 + (f / 38) ** 2); return np.fft.irfft(F * g[:, None], axis=0)[:len(a)]
SCHLAG = {'rifle': (125, 52, 45), 'bullpup': (135, 56, 40), 'lmg': (120, 50, 48), 'minigun': (120, 50, 30), 'ak': (118, 47, 55), 'battle': (110, 43, 65), 'dmr': (112, 44, 65), 'smg': (150, 66, 32), 'pistol': (155, 70, 32), 'revolver': (135, 54, 55), 'schwer': (112, 42, 85), 'sniper': (102, 40, 90), 'amr': (86, 33, 150), 'shotgun': (100, 38, 100), 'ex1': (74, 27, 320), 'ex2': (56, 21, 700)}
def schlag(a, prof):
    """kurzer Tiefschlag unter die Aufnahme: Mikrofone im Freien geben den Druck in der Brust nicht wieder"""
    if prof not in SCHLAG: return a
    f0, f1, ms = SCHLAG[prof]; t = np.arange(len(a)) / SR; k = ms / 1000; f = f1 + (f0 - f1) * np.exp(-t / (k * 0.45)); s = np.sin(2 * np.pi * np.cumsum(f) / SR) * (1 - np.exp(-t / 0.0015)) * np.exp(-t / (k * 0.6)); return a / np.abs(a).max() + {'ex1': 0.13, 'ex2': 0.1, 'amr': 0.16, 'sniper': 0.2, 'battle': 0.22, 'dmr': 0.22}.get(prof, 0.26) * s[:, None]
def fertig(a, dr, prof=''):
    a = schlag(a, prof); a = a / np.abs(a).max(); a = np.tanh(a * dr) / np.tanh(dr); a *= 0.96 / np.abs(a).max(); return a
teile = []; bericht = []
def dazu(name, a):
    p = f'{T}/{name}'; w = (np.clip(a, -1, 1) * 32767).astype('<i2').tobytes(); open(p + '.wav', 'wb').write(b'RIFF' + struct.pack('<I', 36 + len(w)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 2, SR, SR * 4, 4, 16) + b'data' + struct.pack('<I', len(w)) + w)
    subprocess.run(['afconvert', '-f', 'flac', '-d', 'flac', p + '.wav', p + '.flac'], check=True); teile.append((name, open(p + '.flac', 'rb').read()))
    q = a[:int(SR * 0.1)]; F = np.abs(np.fft.rfft(a[:16384].mean(1))) ** 2; f = np.fft.rfftfreq(min(16384, len(a)), 1 / SR); s = F.sum(); bericht.append(f"{name:12s} {10 * np.log10((q ** 2).mean()):6.1f} dB  tief/mitte/hoch {F[f < 120].sum() / s * 100:3.0f}/{F[(f >= 120) & (f < 1000)].sum() / s * 100:3.0f}/{F[f >= 1000].sum() / s * 100:3.0f}  {len(a) / SR:.2f} s  {len(teile[-1][1]) // 1024} KB  Einsatz {np.argmax(np.abs(a).max(1) > 0.3) / SR * 1000:.1f} ms")
for prof, (l, tempo, sek, dr, bass, ho) in NAH.items():
    k = 0
    for n, ts in l:
        for t in ts: dazu(f'{prof}.n{k}', fertig(farbe(schnitt(n, t, tempo, sek), bass, ho), dr, prof)); k += 1
for prof, (l, tempo, sek) in WEIT.items():
    k = 0
    for n, ts in l:
        for t in ts: dazu(f'{prof}.w{k}', fertig(farbe(schnitt(n, t, tempo, sek), 4, -2), 1.5)); k += 1
kopf, o = {}, 0
for n, d in teile: kopf[n] = [o, len(d)]; o += len(d)
j = json.dumps(kopf, separators=(',', ':')).encode(); open(Z, 'wb').write(struct.pack('<I', len(j)) + j + b''.join(d for _, d in teile)); print('\n'.join(bericht)); print('gesamt', (o + len(j)) // 1024, 'KB', len(teile), 'Klänge')
