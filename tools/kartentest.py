#!/usr/bin/env python3
"""Alle Karten starten und nachsehen, ob sie laufen. Liefert Vergleichsbilder von festen Standorten.

    python3 tools/kartentest.py                          alle Karten und eine Mission, in Chrome/Chromium ohne Fenster
    python3 tools/kartentest.py village forest           nur diese Karten
    python3 tools/kartentest.py --ziel bilder/vorher     Ordner für die Bilder (Standard: bilder/pruefung, liegt nicht in Git)
    python3 tools/kartentest.py --browser keiner         Adresse selbst öffnen (z. B. in Safari); der Browser arbeitet alle Karten der Reihe nach ab
    python3 tools/kartentest.py --warte                  nur den Server starten, Bilder von Hand (window.PR in der Konsole)

Endet mit Fehlercode 1, wenn eine Karte nicht startet, Fehler meldet oder ein leeres Bild liefert. GitHub ruft das bei jedem Hochladen auf
(.github/workflows/pruefung.yml). Die Bilder rechnet dort der Prozessor – langsam, aber gleichbleibend.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time

WURZEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, WURZEL)
import start  # noqa: E402  (derselbe Webserver wie im Spiel)

KARTEN = ['village', 'forest', 'harbor', 'desert', 'industrie', 'pass', 'insel', 'provinz', 'herbsttal', 'horror', 'buero', 'range', 'mission:kontakt']
MODUS = {'insel': 'br', 'provinz': 'br', 'herbsttal': 'br', 'horror': 'monster', 'range': 'range'}
MISSION = {'kontakt': 'village', 'gaslager': 'industrie', 'geiselnahme': 'harbor', 'schuss': 'pass', 'raffinerie': 'provinz', 'schutzengel': 'desert', 'nacht': 'forest', 'staumauer': 'herbsttal', 'hochhaus': 'buero', 'burg': 'herbsttal'}
CHROME = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
# gleiche Zufallszahlen bei jedem Lauf, sonst stehen Gras, Blätter und Rauchfahnen jedes Mal anders
SAAT = '<script>{let s=20261225;Math.random=()=>((s=Math.imul(s^s>>>15,2246822519)+0x9e3779b9|0)>>>0)/4294967296}</script>'


def adresse(karte, a):
    mis = karte.split(':')[1] if karte.startswith('mission:') else ''
    k = MISSION.get(mis, karte)
    q = f'test&pruefung=auto&map={k}&bots={a.bots}&players=20&mode=' + ('kampagne&mission=' + mis if mis else MODUS.get(k, 'conquest'))
    return f'/index.html?{q}&frist={a.frist}&breite={a.breite}&guete={a.guete}' + ('&messen' if a.messen else '')


def main():
    ap = argparse.ArgumentParser(description='Alle Karten starten und prüfen')
    ap.add_argument('karten', nargs='*')
    ap.add_argument('--ziel', default=os.path.join(WURZEL, 'bilder', 'pruefung'))
    ap.add_argument('--browser', default='auto', help='Pfad, „auto“ oder „keiner“')
    ap.add_argument('--port', type=int, default=8771)
    ap.add_argument('--bots', type=int, default=6)
    ap.add_argument('--frist', type=int, default=240, help='Sekunden je Karte')
    ap.add_argument('--breite', type=int, default=1280)
    ap.add_argument('--guete', type=int, default=2, help='Grafikstufe 0 bis 3')
    ap.add_argument('--messen', action='store_true')
    ap.add_argument('--warte', action='store_true')
    a = ap.parse_args()
    liste, erg, fertig = a.karten or KARTEN, {}, threading.Event()
    os.makedirs(a.ziel, exist_ok=True)
    stand = [time.time()]

    class Pruefer(start.Handler):
        def antwort(self, daten, art='application/json', code=200, dazu=()):
            self.send_response(code)
            for k, v in dazu:
                self.send_header(k, v)
            self.send_header('Content-Type', art)
            self.send_header('Content-Length', str(len(daten)))
            self.end_headers()
            self.wfile.write(daten)

        def do_GET(self):
            weg, _, frage = self.path.partition('?')
            if weg == '/index.html' and 'pruefung=' in frage:
                with open(os.path.join(WURZEL, 'index.html'), encoding='utf-8') as f:
                    s = f.read()
                g = re.search(r'guete=(\d)', frage)
                vorab = SAAT + (f"<script>try{{localStorage.setItem('stahlregen-settings',JSON.stringify({{quality:{g.group(1)},dynres:false,vol:0}}))}}catch(e){{}}</script>" if g else '')
                if 'ladeprobe' in frage:
                    vorab += '<script src="tools/ladeprobe.js"></script>'
                s = s.replace('<head>', '<head>' + vorab, 1).replace('</body>', '<script type="module" src="tools/pruefung.js"></script></body>')
                # abgeschottete Seite: nur dann verrät der Browser, wie viel Speicher sie wirklich belegt
                return self.antwort(s.encode(), 'text/html; charset=utf-8', dazu=[('Cross-Origin-Opener-Policy', 'same-origin'), ('Cross-Origin-Embedder-Policy', 'credentialless'), ('Document-Policy', 'js-profiling')] if 'ladeprobe' in frage else ())
            return super().do_GET()

        def do_POST(self):
            n = int(self.headers.get('Content-Length', 0))
            if not self.path.startswith('/__pruefung/') or n > 80_000_000:
                return self.antwort(b'{}', code=400)
            daten, name = self.rfile.read(n), re.sub(r'[^\w.-]', '_', self.path[12:]).lstrip('.')
            stand[0] = time.time()
            if name != 'ergebnis':
                with open(os.path.join(a.ziel, name), 'wb') as f:
                    f.write(daten)
                return self.antwort(b'{}')
            e = json.loads(daten)
            k = 'mission:' + e['mission'] if e.get('mission') else e['karte']
            erg[k] = e
            print(('ok    ' if e['ok'] else 'FEHLER'), k, f"{e.get('ladezeit', '?')} s, {e.get('lebend', 0)}/{e.get('soldaten', 0)} Soldaten,", ', '.join(f"{b['name']} {b['hell']}/{b['streuung']}/{b.get('licht')}" for b in e.get('bilder', [])), json.dumps(e['messung']) if 'messung' in e else '', *e.get('fehler', [])[:3], e.get('absturz', ''), e.get('meldung', ''), flush=True)
            rest = [x for x in liste if x not in erg]
            self.antwort(json.dumps({'weiter': adresse(rest[0], a) if rest else None}).encode())
            if not rest:
                fertig.set()

    srv = start.Server(('127.0.0.1', a.port), Pruefer)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    if a.warte:
        print(f'http://127.0.0.1:{a.port}/index.html?test&pruefung=warte&map=village&bots=6  –  Bilder nach {a.ziel}', flush=True)
        try:
            threading.Event().wait()
        except KeyboardInterrupt:
            return 0
    url, chrome, profil = f'http://127.0.0.1:{a.port}' + adresse(liste[0], a), None, None
    if a.browser == 'keiner':
        print('Bitte öffnen:', url, flush=True)
    else:
        pfad = a.browser if a.browser != 'auto' else os.environ.get('CHROME') or next((p for p in CHROME if shutil.which(p)), None)
        if not pfad:
            print('Kein Chrome oder Chromium gefunden. Mit --browser keiner die Adresse in einem anderen Browser öffnen.')
            return 2
        profil = tempfile.mkdtemp(prefix='ironzone-pruefung-')

        def los(u):
            return subprocess.Popen([pfad, '--headless=new', '--no-sandbox', f'--user-data-dir={profil}', '--window-size=1280,720', '--mute-audio', '--no-first-run', '--disable-extensions', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--use-angle=' + ('metal' if sys.platform == 'darwin' else 'swiftshader'), '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', u], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        chrome = los(url)
    try:
        while not fertig.wait(2):
            if time.time() - stand[0] > a.frist * 1.5 + 60 and a.browser != 'keiner':   # hängt: diese Karte als Fehler werten und mit der nächsten weitermachen
                rest = [x for x in liste if x not in erg]
                erg[rest[0]] = {'ok': False, 'meldung': 'keine Antwort'}
                print('FEHLER', rest[0], 'keine Antwort in der Frist', flush=True)
                chrome.kill(); chrome.wait()
                stand[0] = time.time()
                if len(rest) < 2:
                    break
                chrome = los(f'http://127.0.0.1:{a.port}' + adresse(rest[1], a))
    except KeyboardInterrupt:
        pass
    finally:
        if chrome:
            chrome.kill(); chrome.wait()
        if profil:
            shutil.rmtree(profil, ignore_errors=True)
        srv.shutdown()
    with open(os.path.join(a.ziel, 'ergebnis.json'), 'w', encoding='utf-8') as f:
        json.dump(erg, f, ensure_ascii=False, indent=1)
    schlecht = [k for k in liste if not erg.get(k, {}).get('ok')]
    print(f'{len(liste) - len(schlecht)} von {len(liste)} in Ordnung' + (', Probleme: ' + ', '.join(schlecht) if schlecht else ''))
    return 1 if schlecht else 0


if __name__ == '__main__':
    sys.exit(main())
