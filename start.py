"""Startet IRONZONE: lokaler Webserver + Browser.

In PyCharm einfach diese Datei ausführen (Rechtsklick -> Run 'start').
Internet ist nicht nötig: Three.js liegt in vendor/three.
"""
import argparse
import errno
import http.server
import os
import socketserver
import sys
import threading
import webbrowser

PORT = 8765
ROOT = os.path.dirname(os.path.abspath(__file__))


class Server(socketserver.ThreadingTCPServer):
    """Der Browser fragt beim Start über 200 Dateien fast gleichzeitig an. Mit der voreingestellten Warteschlange von 5 lehnt das
    Betriebssystem einen Teil davon ab (ERR_CONNECTION_RESET) – dann fehlt eine Datei und das Spiel blieb bei „Lade…“ stehen."""
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 256

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):   # Seite neu geladen, Fenster geschlossen: kein Fehler
            super().handle_error(request, client_address)


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"   # Verbindungen offen halten: eine Leitung für viele Dateien statt je Datei eine neue
    timeout = 60
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".webp": "image/webp",
        ".wasm": "application/wasm",
        ".woff2": "font/woff2",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        # Kein Caching, damit Änderungen am Code sofort sichtbar sind
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


def main():
    ap = argparse.ArgumentParser(description="IRONZONE starten")
    ap.add_argument("--port", type=int, default=PORT)
    ap.add_argument("--no-browser", action="store_true", help="Browser nicht automatisch öffnen")
    args = ap.parse_args()
    url = f"http://127.0.0.1:{args.port}/index.html"
    try:
        httpd = Server(("127.0.0.1", args.port), Handler)
    except OSError as e:
        if e.errno != errno.EADDRINUSE:
            raise
        print(f"Port {args.port} ist schon belegt. Läuft IRONZONE bereits? Dann einfach {url} öffnen,")
        print(f"sonst einen anderen Port nehmen: python3 start.py --port {args.port + 1}")
        return
    with httpd:
        print(f"IRONZONE läuft auf {url}")
        print("Zum Beenden: Strg+C (bzw. Stop in PyCharm)")
        if not args.no_browser:
            threading.Timer(0.6, lambda: webbrowser.open(url)).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer beendet.")


if __name__ == "__main__":
    main()
