#!/usr/bin/env python3
"""Baut die verschmolzenen Körper: python3 tools/formen.py [name ...]   (ohne Namen: alle)
Definition: tools/formen/<name>.mjs         ->  Waffen (mm)     src/combat/guns/forms/<name>.bin
            tools/formen/figur/<name>.mjs   ->  Figuren (mm)    src/actors/forms/<name>.bin
            tools/formen/welt/<name>.mjs    ->  Karten (cm)     src/world/forms/<name>.bin        (+ je ein Verzeichnis index.js)
Nur einzelne Teile neu: tools/formen.py dienst:frame,slide (der Rest bleibt, wie er ist)
Aufruf z. B.: tools/formen.py akm figur/kopf welt/auto   oder  tools/formen.py welt/   (alles aus einem Ordner)
Aufbau der .bin-Datei: uint32 Länge des Kopfes, Kopf (JSON), danach je Form Punkte (3×uint16), Normalen (2×int16), Indizes (uint16/32), Abnutzung (uint8)."""
import base64, hashlib, json, os, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
HIER = os.path.dirname(os.path.abspath(__file__)); DEF = os.path.join(HIER, 'formen'); SRC = os.path.join(HIER, '..', 'src')
ZIEL = {'': os.path.join(SRC, 'combat', 'guns', 'forms'), 'figur': os.path.join(SRC, 'actors', 'forms'), 'welt': os.path.join(SRC, 'world', 'forms')}
JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'
TEILE = 6
WERKZEUG = ('sdf.mjs', 'bauen.mjs', 'teile.mjs', 'stoff.mjs', 'koerper.mjs', 'fahrzeug.mjs', 'leisten.mjs', 'raster.mjs', 'kopfnetz.mjs')

def alt(pfad):
    """Bestehende .bin-Datei in ihre Teile zerlegen: {Teil: {Stufe: (Angaben, Bytes), 'm': …}}"""
    b = open(pfad, 'rb').read(); l = struct.unpack('<I', b[:4])[0]; kopf, d = json.loads(b[4:4 + l]), b[4 + l:]; o = sorted({g['o'] for t in kopf.values() for k, g in t.items() if k != 'm'}) + [len(d)]
    return {t: {k: (g if k == 'm' else (g, d[g['o']:o[o.index(g['o']) + 1]])) for k, g in v.items()} for t, v in kopf.items()}

def rechne(name, i, n, nur=''):
    start = os.path.join(DEF, f'.start_{name.replace("/", "_")}_{i}.mjs')
    with open(start, 'w') as f: f.write(f"globalThis.ARGS = ['{name}', {i}, {n}, '{nur}']; await import('./bauen.mjs');\n")
    try: return subprocess.run([JSC, '-m', start], capture_output=True, text=True)
    finally: os.remove(start)

def baue(name, wenige=False):
    name, _, nur = name.partition(':')
    ordner, kurz = os.path.split(name); n = TEILE if ordner or wenige else 1   # große Modelle und einzelne Waffen: Teile gleichzeitig rechnen
    with ThreadPoolExecutor(n) as ex: R = list(ex.map(lambda i: rechne(name, i, n, nur), range(n)))
    for r in R:
        if not r.stdout.startswith('FORMEN'): return f'{name}: FEHLER\n{r.stdout[-800:]}{r.stderr[-1500:]}'
    alle = {}
    for r in R: alle.update(json.loads(r.stdout[6:]))
    reihe = alle.pop('_'); vorher = alt(os.path.join(ZIEL[ordner], kurz + '.bin')) if nur else {}; formen, kopf, daten = {k: alle.get(k) or vorher[k] for k in reihe}, {}, b''
    for teil, stufen in formen.items():
        kopf[teil] = {'m': stufen.pop('m')} if 'm' in stufen else {}
        for st, g in stufen.items():
            if isinstance(g, tuple): kopf[teil][st] = {**g[0], 'o': len(daten)}; daten += g[1]; continue
            kopf[teil][st] = {'n': g['n'], 't': g['t'], 'lo': g['lo'], 's': g['s'], 'o': len(daten)}; daten += base64.b64decode(g['d']); daten += b'\0' * (-len(daten) % 4)
    k = json.dumps(kopf, separators=(',', ':')).encode(); k += b' ' * (-len(k) % 4)
    with open(os.path.join(ZIEL[ordner], kurz + '.bin'), 'wb') as f: f.write(struct.pack('<I', len(k)) + k + daten)
    return '\n'.join(r.stderr.strip() for r in R) + f'\n  -> {name}.bin {(len(k) + len(daten)) // 1024} KB, {sum(s["hi"]["t"] for s in kopf.values())} Dreiecke'

def liste(ordner):
    d = os.path.join(DEF, ordner)
    return sorted(os.path.join(ordner, n[:-4]) for n in os.listdir(d) if n.endswith('.mjs') and n not in WERKZEUG and not n.startswith('.')) if os.path.isdir(d) else []

if __name__ == '__main__':
    namen = []
    for a in sys.argv[1:] or ZIEL: namen += liste(a.rstrip('/')) if a.endswith('/') or a in ZIEL else [a]
    for z in ZIEL.values(): os.makedirs(z, exist_ok=True)
    wenige = len(namen) <= 3
    with ThreadPoolExecutor(8 if len(namen) > 3 and not any('/' in n for n in namen) else 2) as ex:
        for zeile in ex.map(lambda n: baue(n, wenige), namen): print(zeile, flush=True)
    for z in ZIEL.values():
        alle = {n[:-4]: hashlib.md5(open(os.path.join(z, n), 'rb').read()).hexdigest()[:8] for n in sorted(os.listdir(z)) if n.endswith('.bin')}
        with open(os.path.join(z, 'index.js'), 'w') as f: f.write('// Erzeugt von tools/formen.py: Name -> Prüfsumme (hält den Browser-Cache aktuell)\nexport default ' + json.dumps(alle) + ';\n')
