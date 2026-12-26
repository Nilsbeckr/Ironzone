#!/usr/bin/env python3
"""Vollständigkeit prüfen: Fehlt eine Datei, die das Spiel braucht? Dauert unter einer Sekunde, braucht nur Python.

    python3 tools/pruefen.py            Arbeitsordner prüfen
    python3 tools/pruefen.py --git      nur das prüfen, was in Git liegt (vor dem Hochladen: so sieht es auf GitHub aus)

Geprüft werden: eingebundene Module und die Namen, die daraus geholt werden, Kennungen aus index.html, Bilder und Daten in assets/.
Schreibfehler im Code findet zusätzlich tools/pruefen.sh (macOS), das Starten aller Karten prüft tools/kartentest.py.
"""
import os
import re
import subprocess
import sys

WURZEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(WURZEL)
fehler, hinweise = [], []

if '--git' in sys.argv:
    DATEIEN = set(subprocess.run(['git', 'ls-files', '-z'], capture_output=True, text=True, check=True).stdout.split('\0')) - {''}
else:
    DATEIEN = {os.path.normpath(os.path.join(d, f)) for d, o, fs in os.walk('.') if not o.sort() and '.git' not in d.split(os.sep) and '.venv' not in d.split(os.sep) for f in fs}


def da(p):
    return os.path.normpath(p) in DATEIEN


def lies(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def ohne_kommentar(s):
    """Kommentare entfernen (Beispiele in Kommentaren sind keine Einbindungen); Zeichenketten bleiben stehen."""
    return re.sub(r"""("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|/\*.*?\*/|(?<![:\\\w/])//[^\n]*""", lambda m: m.group(1) or '', s, flags=re.S)


html = lies('index.html')
karte = dict(re.findall(r'"([^"]+)":\s*"(\./[^"]+)"', re.search(r'<script type="importmap">(.*?)</script>', html, re.S).group(1)))
for name, ziel in karte.items():
    if not ziel.endswith('/') and not da(ziel):
        fehler.append(f'index.html: {ziel} fehlt (Importmap „{name}“)')

js = sorted(f for f in DATEIEN if f.endswith(('.js', '.mjs')) and f.split(os.sep)[0] in ('src', 'tools', 'vendor'))
quelle = {f: ohne_kommentar(lies(f)) for f in js}


def aufloesen(von, was):
    was = was.split('?')[0]
    if was.startswith('.'):
        return os.path.normpath(os.path.join(os.path.dirname(von), was))
    if was.startswith('/'):
        return os.path.normpath(was[1:])
    if was in karte:
        return os.path.normpath(karte[was])
    for k, z in karte.items():
        if k.endswith('/') and was.startswith(k):
            return os.path.normpath(z + was[len(k):])
    return None


def deklarationen(s, i):
    """Namen in „const a = …, b = …;“ ab Stelle i: Kommas in Klammern und Zeichenketten zählen nicht"""
    aus, tief, name, vorlage = [], 0, True, []
    while i < len(s):
        c = s[i]
        if name and (m := re.compile(r'\s*([\w$]+)').match(s, i)):
            aus.append(m.group(1)); name = False; i = m.end(); continue
        if c in '"\'':
            i = re.compile(r'(?:\\.|[^\\' + c + r'])*').match(s, i + 1).end()
        elif c == '`' or (c == '}' and vorlage and vorlage[-1] == tief):
            if c == '}':
                vorlage.pop()
            i += 1
            while i < len(s) and s[i] != '`':
                if s[i] == '\\':
                    i += 1
                elif s.startswith('${', i):
                    vorlage.append(tief); i += 1; break
                i += 1
        elif c in '([{':
            tief += 1
        elif c in ')]}':
            tief -= 1
        elif tief == 0 and c == ',':
            name = True
        elif tief == 0 and c == ';':
            break
        i += 1
    return aus


def namen(f, gesehen=()):
    """alles, was ein Modul ausführt; None = unbekannt"""
    if f in gesehen or f not in quelle:
        return None
    s = quelle[f]
    n = set(re.findall(r'\bexport\s+(?:async\s+)?(?:function\s*\*?|class)\s*([\w$]+)', s))
    for m in re.finditer(r'\bexport\s+(?:const|let|var)\b(?!\s*[{\[])', s):
        n |= set(deklarationen(s, m.end()))
    for m in re.finditer(r'\bexport\s+(?:const|let|var)\s*\{([^}]*)\}', s):
        n |= {x.split(':')[-1].split('=')[0].strip() for x in m.group(1).split(',')}
    for m in re.finditer(r'\bexport\s*\{([^}]*)\}', s):
        n |= {x.split(' as ')[-1].strip() for x in m.group(1).split(',') if x.strip()}
    if re.search(r'\bexport\s+default\b', s):
        n.add('default')
    for m in re.findall(r"""\bexport\s*\*\s*from\s*['"]([^'"]+)['"]""", s):
        z = namen(aufloesen(f, m) or '', (*gesehen, f))
        if z is None:
            return None
        n |= z
    return n


for f in js:
    s, spiel = quelle[f], not f.startswith('tools')
    ziel_liste = fehler if spiel else hinweise
    for m in re.finditer(r"""(?:\bimport\s*(?P<was>[^'"();]*?)\s*(?:from\s*)?|\bexport\s*[^'"();]*?\sfrom\s*|\bimport\s*\(\s*)['"](?P<ort>[^'"\n]+)['"]""", s):
        ort, was = m.group('ort'), m.group('was') or ''
        z = aufloesen(f, ort)
        if z is None:
            if not re.match(r'(node:|https?:)', ort) and spiel:
                fehler.append(f'{f}: „{ort}“ steht nicht in der Importmap')
            continue
        if not da(z):
            ziel_liste.append(f'{f}: {z} fehlt')
            continue
        k = re.search(r'\{([^}]*)\}', was)
        if k and z in quelle:
            gibt = namen(z)
            for x in k.group(1).split(','):
                x = x.split(' as ')[0].strip()
                if x and gibt is not None and x not in gibt:
                    ziel_liste.append(f'{f}: „{x}“ gibt es in {z} nicht')
    if spiel and not f.startswith('vendor'):
        for m in re.findall(r"""new URL\(\s*['"](\.[^'"]+)['"]""", s):
            z = aufloesen(f, m)
            if not z.endswith(os.sep) and not da(z) and not any(d.startswith(z.rstrip(os.sep) + os.sep) for d in DATEIEN):
                fehler.append(f'{f}: {z} fehlt')

# Kennungen: was der Code über $('…') anspricht, muss in index.html stehen (oder im Code selbst erzeugt werden)
alles = '\n'.join(s for f, s in quelle.items() if f.startswith('src'))
ids = set(re.findall(r'\bid="([\w-]+)"', html + alles)) | set(re.findall(r"\.id\s*=\s*'([\w-]+)'", alles))
for f in js:
    if f.startswith('src') and re.search(r'const \$ = \(id\) =>', quelle[f]):
        for i in re.findall(r"""(?<![\w.])\$\('([\w-]+)'\)""", quelle[f]):
            if i not in ids:
                fehler.append(f'{f}: Kennung „{i}“ gibt es in index.html nicht')

# Bilder und Daten: fest genannte Pfade und die Listen, aus denen der Code Namen zusammensetzt
for f, s in list(quelle.items()) + [('index.html', html), ('style.css', lies('style.css'))]:
    if f.startswith(('tools', 'vendor')):
        continue
    for p in re.findall(r'\b(assets/[\w/.-]+\.(?:jpg|png|webp|bin|json|wasm|ktx2|woff2|mp3|ogg))\b', s):
        if not da(p):
            fehler.append(f'{f}: {p} fehlt')
for t in set(re.findall(r"\d+: '(\w+)'", re.search(r'const PHOTO = \{(.*?)\}', quelle['src/world/surface.js'], re.S).group(1))):
    for a in ('diff', 'nor', 'rough'):
        if not da(f'assets/textures/{t}_{a}.jpg'):
            fehler.append(f'src/world/surface.js: assets/textures/{t}_{a}.jpg fehlt')
karten = re.findall(r"\bid: '(\w+)', name:", quelle['src/world/maps/index.js'])
for k in karten:
    if not da(f'assets/menu/{k}.webp'):
        fehler.append(f'Karte „{k}“: assets/menu/{k}.webp fehlt')

for h in sorted(set(hinweise)):
    print('Hinweis:', h)
for x in sorted(set(fehler)):
    print('FEHLT:', x)
print(f'{len(js)} Module, {len(karten)} Karten, {len(DATEIEN)} Dateien geprüft: ' + (f'{len(set(fehler))} Fehler' if fehler else 'vollständig'))
sys.exit(1 if fehler else 0)
