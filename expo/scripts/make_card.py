"""Draws the picture a link to the site unfurls with: assets/og-america.jpg, 1200 by 630.

    uv run --with playwright --with pillow python expo/scripts/make_card.py

With `states` or `sedi` after it, it draws that page's picture instead: assets/og-states.jpg or assets/og-sedi.jpg,
the page's title on the same sky with whose it is and who has not reviewed it. Keep both on it.

It is a small page, drawn in a browser at twice the size and reduced: the sky of the site's hero, America's mark
(the flag, then the name in the serif), one line, the Login with America button as the app draws it, and the app's
wallet and home from assets/screens. The flag is the site's own drawing, read from index.html, and the fonts are the
site's. Run it after `site_shots.py` has retaken those two pictures, and after the mark or the hero changes.

The card says whose concept it is and that it is not an official product. Keep both lines on it, and keep the
`og:image:alt` in index.html and in the prototype's pages true to what it shows.
"""
import functools
import http.server
import io
import re
import sys
import threading
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent.parent
# What to draw (states, sedi, or nothing for the site's own), then where to, if not assets/.
ARGS = sys.argv[1:]
CARD = ARGS.pop(0) if ARGS and ARGS[0] in ("states", "sedi") else "america"
OUT = Path(ARGS[0]) if ARGS else ROOT / "assets" / f"og-{CARD}.jpg"
SIZE = (1200, 630)

PAGE = """<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
@font-face{font-family:"Public Sans";font-weight:500;src:url(/assets/fonts/public-sans-500.woff2) format("woff2")}
@font-face{font-family:"Public Sans";font-weight:600;src:url(/assets/fonts/public-sans-600.woff2) format("woff2")}
@font-face{font-family:"Newsreader Display";font-weight:400;src:url(/assets/fonts/newsreader-display.woff2) format("woff2")}
*{box-sizing:border-box;margin:0}
body{position:relative;width:1200px;height:630px;overflow:hidden;font-family:"Public Sans",system-ui,sans-serif;color:#0D1424;background:linear-gradient(180deg,#B7CCEE 0%,#D5DDF0 38%,#F3E6DA 74%,#FBE6C0 100%);-webkit-font-smoothing:antialiased}
.serif{position:relative;top:.128em;font-family:"Newsreader Display",Georgia,serif;font-weight:400;letter-spacing:-.016em}
.top{position:absolute;left:84px;top:62px;width:580px}
h1{display:flex;align-items:center;gap:35px;font-size:108px;line-height:1.05;font-weight:400}
h1 svg{flex:none;width:135px;height:90px;filter:drop-shadow(0 6px 14px rgba(13,20,36,.16))}
.sub{margin-top:26px;font-size:34px;line-height:1.3;font-weight:500;letter-spacing:-.01em;color:#2B3650}
.go{display:inline-flex;align-items:center;gap:18px;margin-top:34px;height:72px;padding:0 30px 0 32px;border-radius:36px;font-size:24px;line-height:1;font-weight:500;color:#FFFFFF;background:#002664;box-shadow:0 1px 2px rgba(0,38,100,.2),0 14px 30px rgba(0,38,100,.24)}
.go svg{flex:none;width:39px;height:26px}
.go .serif{font-size:31px;margin-left:-1px}
.foot{position:absolute;left:84px;bottom:52px;display:flex;flex-direction:column;align-items:flex-start;gap:14px}
.by{font-size:23px;font-weight:600}
.chip{margin-left:-2px;padding:8px 19px;border-radius:22px;font-size:20px;font-weight:500;color:#2B3650;background:rgba(255,255,255,.62);box-shadow:inset 0 0 0 1px rgba(255,255,255,.7),0 0 0 1px rgba(13,20,36,.07)}
.phone{position:absolute;width:300px;border-radius:40px;box-shadow:0 0 0 1px rgba(13,20,36,.10),0 30px 60px rgba(13,20,36,.24)}
.a{left:704px;top:40px}.b{left:872px;top:96px}
</style></head><body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">SYMBOL</svg>
<div class="top">
  <h1><svg viewBox="0 0 30 20"><use href="#flag"/></svg><span class="serif">America</span></h1>
  <p class="sub">One app for every agency.<br>Prove who you are, once.</p>
  <div class="go">Login with <svg viewBox="0 0 30 20"><use href="#flag"/></svg><span class="serif">America</span></div>
</div>
<div class="foot"><span class="by">A design concept by Sahil Lavingia</span><span class="chip">Not an official Login.gov or GSA product</span></div>
<img class="phone a" src="/assets/screens/america-wallet.webp" alt=""><img class="phone b" src="/assets/screens/america-home.webp" alt="">
</body></html>"""


PAPERS = {
    "states": ("Keep taking claims<br>when your system<br>is down", "A proposal for states", "A personal proposal by Sahil Lavingia", "No state or agency has reviewed or agreed to it"),
    "sedi": ("State-Endorsed<br>Digital Identity", "A technical whitepaper", "A working draft by Sahil Lavingia", "Not reviewed or adopted by GSA, the IRS or the State of Utah"),
}


def paper(name: str) -> bytes:
    title, sub, by, chip = PAPERS[name]
    head = PAGE[:PAGE.index("</style>")]
    return f"""{head}.paper{{position:absolute;left:84px;top:70px}}.paper h1{{display:block;font:400 88px/1.06 "Newsreader Display",Georgia,serif;letter-spacing:-.016em}}</style></head><body>
<div class="paper"><h1>{title}</h1><p class="sub">{sub}</p></div>
<div class="foot"><span class="by">{by}</span><span class="chip">{chip}</span></div>
</body></html>""".encode()


def page() -> bytes:
    if CARD in PAPERS:
        return paper(CARD)
    symbol = re.search(r'<symbol id="flag".*?</symbol>', (ROOT / "index.html").read_text(), re.S)
    if not symbol:
        sys.exit("index.html no longer holds the flag as <symbol id=\"flag\">")
    return PAGE.replace("SYMBOL", symbol[0]).encode()


class Site(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        if self.path != "/card":
            return super().do_GET()
        body = page()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main() -> None:
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Site, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    missing = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        tab = browser.new_page(viewport={"width": SIZE[0], "height": SIZE[1]}, device_scale_factor=2)
        tab.on("response", lambda r: missing.append(r.url) if r.status >= 400 else None)
        tab.goto(f"http://127.0.0.1:{server.server_port}/card")
        tab.evaluate("async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode())); }")
        drawn = tab.screenshot()
        browser.close()
    server.shutdown()
    if missing:
        sys.exit("not found: " + ", ".join(missing))
    Image.open(io.BytesIO(drawn)).convert("RGB").resize(SIZE, Image.LANCZOS).save(OUT, quality=90, optimize=True, progressive=True)
    print(OUT, OUT.stat().st_size)


if __name__ == "__main__":
    main()
