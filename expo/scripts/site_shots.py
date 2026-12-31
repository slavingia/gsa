"""Takes the pictures the site shows, from the web build in prototype/.

Every picture on the page is a line in site_shots.txt: where to start, what to press, and the name to save under.
Run it after the app's look changes, so no picture on the page is left showing an old one.

    uv run --with playwright --with pillow python expo/scripts/site_shots.py            every picture
    uv run --with playwright --with pillow python expo/scripts/site_shots.py refund     the lines that save a name with "refund" in it
    ... --out /tmp/shots     somewhere other than assets/screens
    ... --try 'start=home; tab:Wallet; ?; >wallet'     one line, to work a new one out; "?" lists what can be pressed

A line is steps separated by semicolons. The first is the phone page's query, and it may begin with a size such as
[1280x800] for a picture of a computer, or with a time of day such as [7:30] for a picture at another hour than one
in the afternoon. A whole address in its place opens that page instead of the phone. After that:

    Words            press the button, link or text with those words, in the app in front
    Words ~200       the same, and wait 200 milliseconds after it in place of the usual 900, for a screen that passes
    >name            save the picture as name.webp
    ?                list what can be pressed
    w900             wait that many milliseconds
    tab:Wallet       a tab of the app, from a tab or from a screen under one
    @Label           press by accessible name
    in:Ask/Yes       press an answer in the group of choices whose name has “Ask” in it
    =Answer          press what reads exactly that, where the words alone would match something else too
    !Open            a button the phone itself draws: a banner
    ^Label           something on the page around the phone
    app:irs          open an app from its icon
    home             the phone's home screen
    type:words       type into the field that is showing
    key:Enter        a key
    scroll:400       scroll the screen that far
    at:x,y           press a place on the screen
    other:start=ask  a second phone in the same browser, so a code on one reaches the other's camera
    first, other     turn to the first phone, or back to the second

A line that names the sign-in service (seal= in its query, or an address on 127.0.0.1:4190) needs idp-mock, and this
starts it for the run.

The phone's clock is set to one o'clock on a fixed afternoon, so a picture comes out the same on any day.
"""
import argparse
import datetime
import functools
import http.server
import io
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
LINES = Path(__file__).with_name("site_shots.txt")
# One in the afternoon in Utah, where the sample people live.
NOON = datetime.datetime(2026, 12, 29, 20, 0, 0, tzinfo=datetime.timezone.utc)
# idp-mock, for the lines that need a sign-in service on this computer, and the invented agency's pages it serves.
SERVICE = "http://127.0.0.1:4180"
AGENCY = "http://127.0.0.1:4190"
NAMES = """() => [...document.querySelectorAll('button,[role=button],[role=tab],[role=link],a,[role=radio],[role=switch],[role=checkbox],input,textarea')]
  .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility != 'hidden' && !e.closest('[aria-hidden=true]') && !e.closest('[inert]'); })
  .map(e => (e.getAttribute('aria-label') || e.innerText || e.getAttribute('placeholder') || '').trim().replace(/\\s+/g, ' ').slice(0, 60))"""


class Files(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def translate_path(self, path):
        path = path.split("?")[0]
        return super().translate_path(path[4:] if path.startswith("/gsa") else path)


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True


def serve():
    server = Server(("127.0.0.1", 0), functools.partial(Files, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{server.server_port}/gsa/prototype/"


def lines():
    out = []
    for raw in LINES.read_text().splitlines():
        line = raw.strip()
        if line and not line.startswith("#"):
            out.append(line)
    return out


def saves(line):
    return [step.strip()[1:] for step in line.split(";") if step.strip().startswith(">")]


def take(base, line, out, quiet=False):
    """Runs one line. Returns what went wrong, or nothing."""
    steps = [s.strip() for s in line.split(";") if s.strip()]
    query, steps = steps[0], steps[1:]
    hour = re.match(r"\[(\d{1,2}):(\d\d)\]\s*(.*)", query)
    query = hour[3] if hour else query
    # The sample people live in Utah, seven hours behind Greenwich in December.
    clock = NOON.replace(hour=(int(hour[1]) + 7) % 24, minute=int(hour[2])) if hour else NOON
    size = re.match(r"\[(\d+)x(\d+)(?:@(\d))?\]\s*(.*)", query)
    width, height, scale = (int(size[1]), int(size[2]), int(size[3] or 2)) if size else (390, 844, 2)
    query = size[4] if size else query
    said = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=scale, timezone_id="America/Denver", locale="en-US")
        # The invented agency's page checks when an answer runs out against the service's clock, which is the real one.
        # So its lines get the last one o'clock that has passed in place of the fixed afternoon.
        now = datetime.datetime.now(datetime.timezone.utc)
        last = now.replace(hour=NOON.hour, minute=0, second=0, microsecond=0)
        context.clock.install(time=(last if last <= now else last - datetime.timedelta(days=1)) if query.startswith(AGENCY) else clock)
        # No wallet answers a browser that a script runs, so a page that would ask one asks its sample wallet instead,
        # as it does in a browser that has none.
        context.add_init_script("delete window.DigitalCredential")
        phones = []

        def phone(query):
            page = context.new_page()
            page.set_default_timeout(9000)
            page.on("pageerror", lambda e: said.append(f"error: {str(e)[:200]}"))
            page.on("console", lambda m: said.append(f"console: {m.text[:200]}") if m.type == "error" else None)
            whole = query.startswith(("http://", "https://"))
            page.goto(query if whole else base + ("" if query.startswith(("?", "america/", "irs/", "/")) else "?") + query.lstrip("/"))
            page.wait_for_timeout(4300)
            phones.append(page)
            return page

        page = phone(query)

        def name():
            return page.evaluate("document.documentElement.dataset.front || ''")

        def front():
            app = name()
            return page.frame_locator(f'.app[data-app="{app}"] iframe') if app else page

        def frame():
            app = name()
            return page.query_selector(f'.app[data-app="{app}"] iframe').content_frame() if app else page

        for step in steps:
            try:
                if step.startswith(">"):
                    out.mkdir(parents=True, exist_ok=True)
                    Image.open(io.BytesIO(page.screenshot())).convert("RGB").save(out / f"{step[1:]}.webp", quality=90, method=5)
                    if not quiet:
                        print("saved", step[1:], flush=True)
                elif step == "?":
                    print("FRONT", name() or "(home)", "|", " ¦ ".join(frame().evaluate(NAMES))[:1800])
                    if name():
                        print("PHONE", " ¦ ".join(page.evaluate(NAMES))[:500])
                    print("PATH", frame().evaluate("location.pathname + location.search"), flush=True)
                elif re.fullmatch(r"w\d+", step):
                    page.wait_for_timeout(int(step[1:]))
                elif step.startswith("app:"):
                    page.evaluate("a => window.openApp(a)", step[4:])
                    page.wait_for_timeout(3500)
                elif step.startswith("other:"):
                    page = phone(step[6:])
                    page.bring_to_front()
                elif step in ("first", "other"):
                    page = phones[0 if step == "first" else -1]
                    page.bring_to_front()
                elif step == "home":
                    page.locator("#bar").click()
                    page.wait_for_timeout(1500)
                elif step.startswith("type:"):
                    frame().locator("input,textarea").locator("visible=true").last.fill(step[5:])
                elif step.startswith("key:"):
                    page.keyboard.press(step[4:])
                    page.wait_for_timeout(500)
                elif step.startswith("scroll:"):
                    page.mouse.move(width / 2, height / 2)
                    page.mouse.wheel(0, int(step[7:]))
                    page.wait_for_timeout(700)
                elif step.startswith("at:"):
                    x, y = (float(v) for v in step[3:].split(","))
                    page.mouse.click(x, y)
                    page.wait_for_timeout(700)
                else:
                    target = front()
                    after = re.match(r"(.*?)\s*~(\d+)$", step)
                    step, pause = (after[1], int(after[2])) if after else (step, 900)
                    if step.startswith("^"):
                        found = page.get_by_label(step[1:]).or_(page.get_by_role("button", name=step[1:])).or_(page.get_by_role("link", name=step[1:])).locator("visible=true").first
                    elif step.startswith("tab:"):
                        # On a screen under a tab the bar is buttons, the way back to a tab.
                        bar = target.get_by_role("navigation", name="Sections").get_by_role("button", name=step[4:])
                        found = target.get_by_role("tab", name=step[4:]).or_(bar).locator("visible=true").last
                    elif step.startswith("!"):
                        found = page.locator("#banners button, [role=dialog] button").filter(has_text=step[1:]).first
                    elif step.startswith("@"):
                        found = target.get_by_label(step[1:]).locator("visible=true").last
                    elif step.startswith("in:"):
                        group, answer = step[3:].split("/", 1)
                        found = target.get_by_role("radiogroup", name=group).get_by_role("radio", name=answer).first
                    elif step.startswith("="):
                        found = target.get_by_role("button", name=step[1:], exact=True).or_(target.get_by_text(step[1:], exact=True)).locator("visible=true").last
                    else:
                        found = target.get_by_role("button", name=step).or_(target.get_by_role("link", name=step)).or_(target.get_by_role("radio", name=step)).or_(target.get_by_role("switch", name=step)).or_(target.get_by_text(step, exact=True)).locator("visible=true").last
                    found.click()
                    page.wait_for_timeout(pause)
            except Exception as e:  # noqa: BLE001
                said.append(f"FAILED at “{step}”: {str(e)[:160]}".replace("\n", " "))
                try:
                    said.append("could press: " + " ¦ ".join(frame().evaluate(NAMES))[:900])
                except Exception:  # noqa: BLE001
                    pass
                break
        browser.close()
    # The sign-in API screens say so when their mock is not running; that is not this script's failure.
    said = [s for s in said if "ERR_CONNECTION_REFUSED" not in s and "/api/health" not in s]
    # The invented agency's page has a button that tries what the API refuses. The refusal is the picture.
    if line.startswith(AGENCY):
        said = [s for s in said if "CORS policy" not in s and "net::ERR_FAILED" not in s]
    return said


def needs_service(line):
    return "seal=" in line or AGENCY in line or SERVICE in line


def service(base):
    """Starts idp-mock and waits until it answers."""
    node = shutil.which("node") or sys.exit("Some lines need idp-mock, which needs node on the PATH.")
    env = {**os.environ, "IDP_PORT": SERVICE.rsplit(":", 1)[1], "AGENCY_PORT": AGENCY.rsplit(":", 1)[1], "IDP_FRONTEND": base + "america/", "IDP_ORIGINS": ""}
    mock = subprocess.Popen([node, str(ROOT / "idp-mock" / "server.mjs")], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(80):
        try:
            urllib.request.urlopen(SERVICE + "/api/sealed_facts/keys", timeout=2)
            break
        except OSError:
            time.sleep(0.1)
    return mock


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("only", nargs="*", help="take only the lines that save a name containing one of these")
    parser.add_argument("--out", type=Path, default=ROOT / "assets" / "screens")
    parser.add_argument("--try", dest="attempt", help="run one line given here instead of the file")
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    base = serve()
    if args.attempt:
        mock = service(base) if needs_service(args.attempt) else None
        try:
            for said in take(base, args.attempt, args.out):
                print(said)
        finally:
            if mock:
                mock.terminate()
        return 0
    todo = [line for line in lines() if not args.only or any(word in name for word in args.only for name in saves(line))]
    names = [name for line in todo for name in saves(line)]
    twice = sorted({name for name in names if names.count(name) > 1})
    if twice:
        print("saved by more than one line:", ", ".join(twice))
    failed = 0
    mock = service(base) if any(needs_service(line) for line in todo) else None
    try:
        with ThreadPoolExecutor(args.workers) as pool:
            for line, said in zip(todo, pool.map(lambda line: take(base, line, args.out, True), todo)):
                if said:
                    failed += 1
                    print(line[:110])
                    for s in said:
                        print("   ", s)
    finally:
        if mock:
            mock.terminate()
    print(f"{len(todo)} lines, {len(names)} pictures, {failed} with something to look at")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
