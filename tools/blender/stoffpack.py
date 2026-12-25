"""Alle berechneten Kleidungsstücke (stoff.py) in src/actors/forms/stoff.bin packen."""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from form import schreibe
z = sys.argv[1]; T = {}
for n in sorted(os.listdir(z)):
    if not n.endswith('.npz'): continue
    d = np.load(os.path.join(z, n)); st = {}
    for s in ('hi', 'lo'): p, nn, t, w = (d[f'{s}{i}'] for i in range(4)); st[s] = (p, nn, t, None, np.clip(0.5 + 0.5 * w, 0, 1))
    T[n[:-4]] = st
schreibe('figur', 'stoff', T)
