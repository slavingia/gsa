from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BUILD = Path(__file__).resolve().parents[2] / "prototype"
# The income request goes to another repository's IRS app, which answers America opened on its own.
WALLET = BUILD / "america"
ENTRY = "/?start=income"


class WalletHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        cache = "private, max-age=3600" if self.path == "/favicon.ico" else "no-store"
        self.send_header("Cache-Control", cache)
        self.send_header("Referrer-Policy", "origin")
        super().end_headers()

    def send_head(self):
        if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}":
            self.send_error(403)
            return
        path = self.path.partition("?")[0]
        document = "text/html" in self.headers.get("Accept", "")
        if self.path == "/" or (document and path != "/" and not Path(path).suffix):
            self.send_response(302)
            self.send_header("Location", ENTRY + "#")
            self.end_headers()
            return
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)


class Server(ThreadingHTTPServer):
    # The app asks for some twenty sounds at once; the default queue of five waiting connections is too short.
    request_queue_size = 128


def wallet_server(port=4173):
    return Server(("127.0.0.1", port), partial(WalletHandler, directory=WALLET))


if __name__ == "__main__":
    with wallet_server() as server:
        print(f"Open http://127.0.0.1:{server.server_port}{ENTRY}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
