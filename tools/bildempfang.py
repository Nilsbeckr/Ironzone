"""Entwickler-Werkzeug: nimmt die Testbilder der Browser-Werkzeuge entgegen (nur dieser Rechner).  python3 tools/bildempfang.py <Zielordner> [Port 8799]"""
import http.server, os, re, sys
ZIEL = os.path.abspath(sys.argv[1]); PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8799; os.makedirs(ZIEL, exist_ok=True)
class H(http.server.BaseHTTPRequestHandler):
    def kopf(self, code=200):
        self.send_response(code); self.send_header('Access-Control-Allow-Origin', 'http://localhost:8766'); self.send_header('Access-Control-Allow-Headers', '*'); self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS'); self.send_header('Access-Control-Allow-Private-Network', 'true'); self.end_headers()
    def do_OPTIONS(self): self.kopf()
    def do_GET(self): self.kopf(); self.wfile.write(b'bereit')
    def do_POST(self):
        name = re.sub(r'[^A-Za-z0-9_.-]', '_', self.path.strip('/')).lstrip('.'); n = int(self.headers.get('Content-Length', 0))
        if not name or n > 80_000_000: return self.kopf(400)
        with open(os.path.join(ZIEL, name), 'wb') as f: f.write(self.rfile.read(n))
        self.kopf(); self.wfile.write(b'ok')
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
