"""Takes the site's pictures of the store build: what the first build asks, in order.

site_shots.py takes the prototype's pictures. These screens are the other build's (the production profile), so they come
from its own export, run in a browser against idp-mock on this computer.

  cd expo && EXPO_PUBLIC_LOGIN_SERVER=http://127.0.0.1:4383 EXPO_PUBLIC_LOGIN_ALLOW_LOCAL=1 npm run export:login
  uv run --with playwright --with pillow python expo/scripts/store_shots.py [out]

The walk opens the app with no account and comes in with a passport: the chip, a face, a Social Security number, a phone,
then a passkey. The passport, the face, the number and the phone are invented, and nothing leaves this computer. The
browser draws two lines that a phone never does, the sample person's and the choice of what the face check answers, and
they are hidden here so a picture shows what a phone would.
"""
import glob
import io
import json
import os
import signal
import subprocess
import sys
import threading
import time
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parents[2]
DIST = REPO / "expo" / "dist" / "login"
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO / "assets" / "screens"
APP, MOCK = "http://127.0.0.1:8397/", "http://127.0.0.1:4383"
NODE = os.environ.get("NODE") or (sorted(glob.glob(os.path.expanduser("~/.nvm/versions/node/v22*/bin/node"))) or ["node"])[-1]
# Lines only the browser draws. They keep their room, so nothing else on the screen moves.
ONLY_HERE = """() => {
  for (const e of document.querySelectorAll('[aria-label^="Browser harness"]')) e.style.visibility = 'hidden';
  for (const e of document.querySelectorAll('div, span')) if (!e.children.length && /^Browser harness/.test(e.textContent)) e.style.visibility = 'hidden';
}"""
problems, seen = [], []


class Spa(SimpleHTTPRequestHandler):
    def send_head(self):
        if not os.path.exists(self.translate_path(self.path.split("?")[0])):
            self.path = "/index.html"
        return super().send_head()

    def log_message(self, *a):
        pass


def walk(page):
    def heading(title):
        page.get_by_role("heading", name=title, exact=True).wait_for()
        seen.append(title)

    def press(name):
        page.get_by_role("button", name=name, exact=True).last.click()

    def shot(name):
        page.wait_for_timeout(900)
        page.evaluate(ONLY_HERE)
        page.wait_for_timeout(100)
        Image.open(io.BytesIO(page.screenshot())).convert("RGB").save(OUT / f"{name}.webp", quality=90, method=5)

    page.goto(APP)
    page.get_by_role("button", name="Sign in with a passkey", exact=True).wait_for()
    page.wait_for_timeout(1800)
    shot("store-welcome")
    press("Scan your passport")
    page.get_by_role("button", name="Read the test chip", exact=True).wait_for(timeout=60000)
    press("Read the test chip")
    heading("Now your face")
    shot("store-face")
    press("Start")
    heading("Your Social Security number")
    shot("store-number")
    # A number nobody has: it was printed on a sample card sold with wallets in 1938, and Social Security voided it.
    page.get_by_role("textbox", name="Social Security number", exact=True).fill("078051120")
    press("Continue")
    page.get_by_role("textbox", name="Phone number").wait_for()
    seen.append(page.get_by_role("heading").first.inner_text())
    page.get_by_role("textbox", name="Phone number").fill("202 555 0123")
    press("Send code") if page.get_by_role("button", name="Send code", exact=True).count() else press("Continue")
    page.get_by_role("textbox", name="One-time code").wait_for()
    with urllib.request.urlopen(MOCK + "/mock/inbox") as answer:
        code = next(m["code"] for m in json.load(answer)["messages"] if m["kind"] in ("phone", "sms") and m.get("code"))
    page.get_by_role("textbox", name="One-time code").fill(code)
    press("Continue")
    heading("Set up face or touch unlock")
    shot("store-passkey")


def main():
    if not (DIST / "index.html").exists():
        sys.exit("There is no export in expo/dist/login. The lines at the top of this file make one.")
    OUT.mkdir(parents=True, exist_ok=True)
    threading.Thread(target=ThreadingHTTPServer(("127.0.0.1", 8397), partial(Spa, directory=str(DIST))).serve_forever, daemon=True).start()
    env = dict(os.environ, IDP_PORT="4383", AGENCY_PORT="4393", IDP_ORIGINS=APP.rstrip("/"), LOGIN_APP_URL=APP, MOCK_FIXTURES="1", MOCK_DIGITAL_ID="1", MOCK_SELFIE="1", MOCK_CHIP_PORTRAIT="1", MOCK_PASSKEY="1")
    mock = subprocess.Popen([NODE, "idp-mock/server.mjs"], cwd=REPO, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(200):
            try:
                urllib.request.urlopen(MOCK + "/api/health")
                break
            except OSError:
                time.sleep(0.1)
        with sync_playwright() as p:
            browser = p.chromium.launch()
            page = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="en-US").new_page()
            page.set_default_timeout(60000)
            page.on("pageerror", lambda e: problems.append(f"page error: {e}"))
            try:
                walk(page)
            except Exception as e:
                problems.append(f"{str(e).splitlines()[0]} After {seen[-1:]}, the screen said: {page.locator('body').inner_text()[:400]!r}")
            browser.close()
    finally:
        mock.send_signal(signal.SIGTERM)
        mock.wait()
    print("passed:", ", ".join(seen))
    print("wrong:", problems or "nothing")
    sys.exit(1 if problems else 0)


main()
